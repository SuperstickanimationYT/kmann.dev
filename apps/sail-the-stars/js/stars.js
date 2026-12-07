import {
  armedShape, driftReachPc, fromGalactic, fromHeliocentric, GALAXY_HALF_HEIGHT, GALAXY_RADIUS, LY_PER_PC, movingWithTime, oldShape, PC_PER_YEAR_PER_KM_S,
  positionSeenAt, sampleArmMap, starYears, SUN_POSITION, SUN_VELOCITY, velocityFromHeliocentric, youngShape,
} from './milky-way.js';
import { oldGalaxyDensity, youngGalaxyDensity, youngSlabHalfHeight } from './galaxies.js';
import { ALL_BINS, ARMED_BINS, colourIndex, luminosityOf, YOUNG_BINS } from './population.js';
import { createRandom } from './random.js';

export const STAR_FLOATS = 9;
export const STAR_DISTANCE = 5;
const STAR_DRIFT = 6;
export const KIND = { field: 0, cluster: 1, catalogue: 2, sun: 3, galaxy: 4 };
export const MILKY_WAY_TAG = 'MW';
const NAME_SALT = 15485863;

const NEARBY_BYTES = 24;
const NEARBY_REACH = 1000;
const NEARBY_LIMIT = 6.5;
const CLUSTER_LIGHT_PER_IONIZING = 2e5 / 1e50;
const MAX_POISSON_EXACT = 30;
const NEAREST_SPRITE_PC = 1e-16;
const CROWDING_SAMPLES = 160;
const BUDGET_OVERSHOOT = 1.5;
const EUCLIDEAN_COUNT_GROWTH_PER_MAGNITUDE = 0.6;
const DEPTH_STEP = 0.5;

export const PHOTO_DEPTH_MAGNITUDES = 5;

export const SUN_ABSOLUTE = 4.83;

const YOUNG_LOCAL_LIGHT = YOUNG_BINS.reduce((sum, bin) => sum + bin.density * luminosityOf(bin.absolute), 0);

export function nebulaRadius(nebula) {
  return nebula.radius ?? 5 * Math.cbrt(nebula.ionizing / 1e49);
}

const LIGHT_PER_IONIZING = 3700 / 1e49;

export const nebulaLight = (nebula) => nebula.light ?? LIGHT_PER_IONIZING * nebula.ionizing;

export async function loadNearbyStars(url, namesUrl) {
  const [buffer, names] = await Promise.all([fetch(url).then((r) => r.arrayBuffer()), fetch(namesUrl).then((r) => r.json())]);
  const packed = new DataView(buffer);
  const stars = [];
  for (let at = 0; at < buffer.byteLength; at += NEARBY_BYTES) {
    const float = (offset) => packed.getFloat32(at + offset, true);
    const short = (offset) => packed.getInt16(at + offset, true);
    stars.push(movingWithTime({
      position: fromHeliocentric([float(0), float(4), float(8)]),
      velocity: velocityFromHeliocentric([short(12) / 10, short(14) / 10, short(16) / 10]),
      absolute: short(18) / 1000,
      colour: short(20) / 1000,
      name: names[at / NEARBY_BYTES] ?? null,
    }));
  }
  return stars;
}

export function hashCell(x, y, z, salt) {
  let h = Math.imul(salt ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (x | 0) ^ (h >>> 13), 0xc2b2ae35);
  h = Math.imul(h ^ (y | 0) ^ (h >>> 16), 0x27d4eb2f);
  h = Math.imul(h ^ (z | 0) ^ (h >>> 15), 0x165667b1);
  return (h ^ (h >>> 16)) >>> 0;
}

export const simulatedCode = (seed) => seed.toString(16).toUpperCase().padStart(8, '0');
export const simulatedStarName = (galaxyTag, seed) => `SIM ${galaxyTag}-${simulatedCode(seed)}`;

export function poisson(random, mean) {
  if (mean > MAX_POISSON_EXACT) return Math.max(0, Math.round(mean + Math.sqrt(mean) * random.normal()));
  const threshold = Math.exp(-mean);
  let count = 0;
  let product = random.next();
  while (product > threshold) {
    count++;
    product *= random.next();
  }
  return count;
}

const MILKY_WAY_BOX = { low: [-GALAXY_RADIUS, -GALAXY_RADIUS, -GALAXY_HALF_HEIGHT], high: [GALAXY_RADIUS, GALAXY_RADIUS, GALAXY_HALF_HEIGHT] };

const galaxyBox = ({ centre, reach }) => ({ low: centre.map((value) => value - reach), high: centre.map((value) => value + reach) });

function boxRange(origin, reach, { low, high }) {
  return origin.map((value, axis) => [Math.max(low[axis], value - reach), Math.min(high[axis], value + reach)]);
}

export function forEachCellInSphere(centre, radius, size, visit, box = MILKY_WAY_BOX) {
  const range = boxRange(centre, radius, box);
  if (range.some(([low, high]) => low > high)) return;
  const [[x0, x1], [y0, y1], [z0, z1]] = range.map(([low, high]) => [Math.floor(low / size), Math.floor(high / size)]);
  const reach = radius + 0.87 * size;
  for (let ix = x0; ix <= x1; ix++) {
    const dx = (ix + 0.5) * size - centre[0];
    for (let iy = y0; iy <= y1; iy++) {
      const dy = (iy + 0.5) * size - centre[1];
      for (let iz = z0; iz <= z1; iz++) {
        const dz = (iz + 0.5) * size - centre[2];
        if (dx * dx + dy * dy + dz * dz <= reach * reach) visit(ix, iy, iz);
      }
    }
  }
}

function forEachCellInSlab(centre, radius, size, visit, { middle, normal, halfThickness, box }) {
  const range = boxRange(centre, radius, box);
  if (range.some(([low, high]) => low > high)) return;
  const main = [0, 1, 2].reduce((best, i) => (Math.abs(normal[i]) > Math.abs(normal[best]) ? i : best), 0);
  const [side, other] = [0, 1, 2].filter((i) => i !== main);
  const [[s0, s1], [o0, o1], [m0, m1]] = [side, other, main].map((axis) => range[axis].map((value) => Math.floor(value / size)));
  const halfAlongMain = halfThickness / Math.abs(normal[main]);
  const reach = radius + 0.87 * size;
  const cell = [0, 0, 0];
  for (let a = s0; a <= s1; a++) {
    cell[side] = a;
    const ds = (a + 0.5) * size - middle[side];
    for (let b = o0; b <= o1; b++) {
      cell[other] = b;
      const plane = middle[main] - (normal[side] * ds + normal[other] * ((b + 0.5) * size - middle[other])) / normal[main];
      const first = Math.max(m0, Math.ceil((plane - halfAlongMain) / size - 0.5));
      const last = Math.min(m1, Math.floor((plane + halfAlongMain) / size - 0.5));
      for (let m = first; m <= last; m++) {
        cell[main] = m;
        const dx = (cell[0] + 0.5) * size - centre[0];
        const dy = (cell[1] + 0.5) * size - centre[1];
        const dz = (cell[2] + 0.5) * size - centre[2];
        if (dx * dx + dy * dy + dz * dz <= reach * reach) visit(cell[0], cell[1], cell[2]);
      }
    }
  }
}

function forEachGalaxyCell(galaxy, camera, reach, bin, visit) {
  if (bin.population !== 'young') {
    forEachCellInSphere(camera, reach, bin.cell, visit, galaxyBox(galaxy));
    return;
  }
  forEachCellInSlab(camera, reach, bin.cell, visit, { middle: galaxy.centre, normal: galaxy.normal, halfThickness: youngSlabHalfHeight(galaxy), box: galaxyBox(galaxy) });
}

function axisSpanInGalaxy(apex, axis, reach, margin) {
  let near = 0;
  let far = reach;
  const half = [GALAXY_RADIUS + margin, GALAXY_RADIUS + margin, GALAXY_HALF_HEIGHT + margin];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(axis[i]) < 1e-12) {
      if (Math.abs(apex[i]) > half[i]) return null;
      continue;
    }
    let t0 = (-half[i] - apex[i]) / axis[i];
    let t1 = (half[i] - apex[i]) / axis[i];
    if (t0 > t1) [t0, t1] = [t1, t0];
    near = Math.max(near, t0);
    far = Math.min(far, t1);
  }
  return near < far ? [near, far] : null;
}

function forEachCellInCone(apex, axis, tanHalf, reach, size, visit) {
  const span = axisSpanInGalaxy(apex, axis, reach, reach * tanHalf + size);
  if (!span) return;
  const [near, far] = span;
  const main = [0, 1, 2].reduce((best, i) => (Math.abs(axis[i]) > Math.abs(axis[best]) ? i : best), 0);
  const [side, other] = [0, 1, 2].filter((i) => i !== main);
  const slope = Math.abs(axis[main]);
  const ends = [apex[main] + axis[main] * near, apex[main] + axis[main] * far];
  const firstLayer = Math.floor((Math.min(...ends) - size) / size);
  const lastLayer = Math.floor((Math.max(...ends) + size) / size);
  const cell = [0, 0, 0];
  for (let layer = firstLayer; layer <= lastLayer; layer++) {
    const along = ((layer + 0.5) * size - apex[main]) / axis[main];
    const spread = (Math.max(0, along) * tanHalf + 0.87 * size) / slope + size;
    const centreSide = apex[side] + axis[side] * along;
    const centreOther = apex[other] + axis[other] * along;
    const side0 = Math.floor((centreSide - spread) / size);
    const side1 = Math.floor((centreSide + spread) / size);
    const other0 = Math.floor((centreOther - spread) / size);
    const other1 = Math.floor((centreOther + spread) / size);
    cell[main] = layer;
    for (let a = side0; a <= side1; a++) {
      cell[side] = a;
      for (let b = other0; b <= other1; b++) {
        cell[other] = b;
        const dx = (cell[0] + 0.5) * size - apex[0];
        const dy = (cell[1] + 0.5) * size - apex[1];
        const dz = (cell[2] + 0.5) * size - apex[2];
        const t = dx * axis[0] + dy * axis[1] + dz * axis[2];
        if (t < near - size || t > far + size) continue;
        const across2 = dx * dx + dy * dy + dz * dz - t * t;
        const allowed = Math.max(0, t) * tanHalf + 0.87 * size;
        if (across2 <= allowed * allowed) visit(cell[0], cell[1], cell[2]);
      }
    }
  }
}

function brightEnoughForCatalogue(present, absolute) {
  const fromSun = Math.hypot(present[0] - SUN_POSITION[0], present[1] - SUN_POSITION[1], present[2] - SUN_POSITION[2]);
  return fromSun < NEARBY_REACH && absolute + 5 * Math.log10(Math.max(fromSun, 0.1) / 10) < NEARBY_LIMIT;
}

function createCollector({ camera, axis, tanHalf, limit, nearbyActive, years }) {
  const values = [];
  const kinds = [];
  const names = [];
  const keys = [];
  const cosHalf = axis ? 1 / Math.sqrt(1 + tanHalf * tanHalf) : -2;

  const lightYearsFromCamera = ([x, y, z]) => Math.hypot(x - camera[0], y - camera[1], z - camera[2]) * LY_PER_PC;

  const add = (present, velocity, absolute, colour, kind, key, name = null, seenAt = positionSeenAt) => {
    const delay = lightYearsFromCamera(seenAt(present, velocity, 0, years));
    const seen = seenAt(present, velocity, delay, years);
    const rx = seen[0] - camera[0];
    const ry = seen[1] - camera[1];
    const rz = seen[2] - camera[2];
    const distance = Math.hypot(rx, ry, rz);
    if (distance < NEAREST_SPRITE_PC) return;
    if (absolute + 5 * Math.log10(distance / 10) > limit) return;
    if (axis && (rx * axis[0] + ry * axis[1] + rz * axis[2]) / distance < cosHalf) return;
    const yearOn = seenAt(present, velocity, delay, years + 1);
    values.push(rx, ry, rz, absolute, colour, distance, yearOn[0] - seen[0], yearOn[1] - seen[1], yearOn[2] - seen[2]);
    kinds.push(kind);
    names.push(name);
    keys.push(key);
  };

  const shadowedByCatalogue = (present, absolute) => nearbyActive && brightEnoughForCatalogue(present, absolute);

  return { add, shadowedByCatalogue, count: () => kinds.length, values, kinds, names, keys };
}

function addFieldStars(collector, bin, binIndex, cell, density, ix, iy, iz) {
  const random = createRandom(hashCell(ix, iy, iz, binIndex * 7919 + 13));
  const count = poisson(random, density * bin.density * cell ** 3);
  for (let i = 0; i < count; i++) {
    const present = [(ix + random.next()) * cell, (iy + random.next()) * cell, (iz + random.next()) * cell];
    const absolute = bin.absolute + random.next() - 0.5;
    const colour = colourIndex(absolute, random.next());
    const velocity = [random.normal() * bin.speedSpread, random.normal() * bin.speedSpread, random.normal() * bin.speedSpread * 0.6];
    if (collector.shadowedByCatalogue(present, absolute)) continue;
    collector.add(present, velocity, absolute, colour, KIND.field, absolute);
  }
}

const driftingInPlace = (present, velocity, delayYears, years) => present.map((value, axis) => value + velocity[axis] * PC_PER_YEAR_PER_KM_S * (years - delayYears));

const GALAXY_SALT = 6151;

function addGalaxyStars(collector, galaxy, galaxyIndex, home, bin, binIndex, density, ix, iy, iz) {
  const cellSeed = hashCell(ix, iy, iz, (galaxyIndex + 1) * GALAXY_SALT + binIndex * 7919 + 13);
  const random = createRandom(cellSeed);
  const count = poisson(random, density * bin.density * bin.cell ** 3);
  for (let i = 0; i < count; i++) {
    const present = [(ix + random.next()) * bin.cell, (iy + random.next()) * bin.cell, (iz + random.next()) * bin.cell];
    const absolute = bin.absolute + random.next() - 0.5;
    const colour = colourIndex(absolute, random.next());
    const velocity = [random.normal() * bin.speedSpread, random.normal() * bin.speedSpread, random.normal() * bin.speedSpread];
    const name = simulatedStarName(galaxy.shortName, hashCell(cellSeed, i, galaxyIndex, NAME_SALT));
    collector.add(present, velocity, absolute, colour, KIND.galaxy, home, name, driftingInPlace);
  }
}

const galaxyDensityFor = (bin) => (bin.population === 'young' ? youngGalaxyDensity : oldGalaxyDensity);

function expectedGalaxyStars(galaxies, camera, reach, bin) {
  const density = galaxyDensityFor(bin);
  let expected = 0;
  galaxies.forEach((galaxy) => {
    forEachGalaxyCell(galaxy, camera, reach, bin, (ix, iy, iz) => {
      expected += density(galaxy, [(ix + 0.5) * bin.cell, (iy + 0.5) * bin.cell, (iz + 0.5) * bin.cell]);
    });
  });
  return expected * bin.density * bin.cell ** 3;
}

function addStarsOfGalaxy(collector, galaxy, galaxyIndex, camera, reach, bin, binIndex) {
  const density = galaxyDensityFor(bin);
  const home = { home: galaxy.name };
  forEachGalaxyCell(galaxy, camera, reach, bin, (ix, iy, iz) => {
    const middle = [(ix + 0.5) * bin.cell, (iy + 0.5) * bin.cell, (iz + 0.5) * bin.cell];
    const here = density(galaxy, middle);
    if (here >= 1e-6) addGalaxyStars(collector, galaxy, galaxyIndex, home, bin, binIndex, here, ix, iy, iz);
  });
}

function addStarsOfGalaxies(collector, galaxies, camera, reach, bin, binIndex) {
  galaxies.forEach((galaxy, galaxyIndex) => addStarsOfGalaxy(collector, galaxy, galaxyIndex, camera, reach, bin, binIndex));
}

const driftingNow = (present, velocity) => driftingInPlace(present, velocity, 0, starYears());
export const revivedStar = (saved) => (saved.kind === KIND.galaxy ? { ...saved, placeAt: driftingNow } : saved);

export function galaxyStarSeenAt(seen, absolute, galaxies) {
  const binIndex = nearestBinIndex(absolute);
  const reach = FARTHEST_LIGHT_DELAY_DRIFT_PC + driftReachPc();
  const found = [];
  galaxies.forEach((galaxy, galaxyIndex) => {
    const add = (present, velocity, shone, colour, kind, key, name) => {
      if (shone === absolute) found.push({ present, velocity, absolute, colour, name, home: galaxy.name, meanMetallicity: galaxy.metallicity, placeAt: driftingNow });
    };
    addStarsOfGalaxy({ add }, galaxy, galaxyIndex, seen, reach, ALL_BINS[binIndex], binIndex);
  });
  return found[0] ?? null;
}

function forEachFieldStarNear(centre, reachPc, binIndex, armMap, collector) {
  const bin = ALL_BINS[binIndex];
  forEachCellInSphere(centre, reachPc, bin.cell, (ix, iy, iz) => {
    const middle = [(ix + 0.5) * bin.cell, (iy + 0.5) * bin.cell, (iz + 0.5) * bin.cell];
    const density = BIN_SHAPES[binIndex](middle, sampleArmMap(armMap, middle[0], middle[1]));
    addFieldStars(collector, bin, binIndex, bin.cell, density, ix, iy, iz);
  });
}

function fieldStarsWithin(centre, reachPc, armMap) {
  const found = [];
  const add = (position, velocity, absolute, colour, kind) => found.push(movingWithTime({ position, velocity, absolute, colour, kind }));
  ALL_BINS.forEach((_, binIndex) => forEachFieldStarNear(centre, reachPc + driftReachPc(), binIndex, armMap, { add, shadowedByCatalogue: brightEnoughForCatalogue }));
  return found;
}

export function starsWithin(centre, reachPc, { armMap, nearby }) {
  return [...nearby, ...fieldStarsWithin(centre, reachPc, armMap)]
    .map((star) => ({ star, distance: Math.hypot(...star.position.map((value, axis) => value - centre[axis])) }))
    .filter(({ distance }) => distance <= reachPc)
    .sort((a, b) => a.distance - b.distance)
    .map(({ star }) => star);
}

const FARTHEST_LIGHT_DELAY_DRIFT_PC = 2;

export function fieldStarSeenAt(seen, absolute, armMap) {
  const found = [];
  const add = (position, velocity, shone, colour) => {
    if (shone === absolute) found.push(movingWithTime({ position, velocity, absolute, colour }));
  };
  forEachFieldStarNear(seen, FARTHEST_LIGHT_DELAY_DRIFT_PC + driftReachPc(), nearestBinIndex(absolute), armMap, { add, shadowedByCatalogue: () => false });
  return found[0] ?? null;
}

function addClusterStars(collector, nebulae, binIndex, bin) {
  nebulae.forEach((nebula, nebulaIndex) => {
    const sigma = nebulaRadius(nebula);
    const random = createRandom(hashCell(nebulaIndex, binIndex, 0, 104729));
    const clusterLight = CLUSTER_LIGHT_PER_IONIZING * nebula.ionizing;
    const home = { home: nebula.name };
    const count = poisson(random, (clusterLight / YOUNG_LOCAL_LIGHT) * bin.density);
    for (let i = 0; i < count; i++) {
      const present = nebula.present.map((value) => value + sigma * 0.6 * random.normal());
      const absolute = bin.absolute + random.next() - 0.5;
      const velocity = [random.normal() * 3, random.normal() * 3, random.normal() * 2];
      const name = simulatedStarName(MILKY_WAY_TAG, hashCell(nebulaIndex, binIndex, i, NAME_SALT));
      collector.add(present, velocity, absolute, colourIndex(absolute, random.next()), KIND.cluster, home, name);
    }
  });
}

function nearestBinIndex(absolute) {
  let best = 0;
  ALL_BINS.forEach((bin, index) => {
    if (Math.abs(bin.absolute - absolute) < Math.abs(ALL_BINS[best].absolute - absolute)) best = index;
  });
  return best;
}

export function placeNebulae(nebulae) {
  return nebulae.map((nebula) => ({ ...nebula, present: fromGalactic(nebula.l, nebula.b, nebula.kpc * 1000) }));
}

const armShareOf = (bin) => ARMED_BINS.find((armed) => armed.absolute === bin.absolute && bin.population === 'old')?.armShare ?? 0;

function shapeFor(bin) {
  if (bin.population === 'young') return youngShape;
  const share = armShareOf(bin);
  if (!share) return oldShape;
  return (point, arms) => (1 - share) * oldShape(point, arms) + share * armedShape(point, arms);
}

const BIN_SHAPES = ALL_BINS.map(shapeFor);

function expectedConeCounts(camera, axis, tanHalf, limit, armMap) {
  const span = axisSpanInGalaxy(camera, axis, 1e7, 0);
  if (!span) return ALL_BINS.map(() => 0);
  const [near, far] = span;
  const counts = ALL_BINS.map(() => 0);
  const start = Math.max(near, 1);
  const ratio = (far / start) ** (1 / CROWDING_SAMPLES);
  for (let i = 0; i < CROWDING_SAMPLES; i++) {
    const t0 = start * ratio ** i;
    const t = t0 * Math.sqrt(ratio);
    const length = t0 * (ratio - 1);
    const point = camera.map((value, axisIndex) => value + axis[axisIndex] * t);
    const arm = sampleArmMap(armMap, point[0], point[1]);
    const volume = Math.PI * (t * tanHalf) ** 2 * length;
    ALL_BINS.forEach((bin, binIndex) => {
      if (bin.absolute + 5 * Math.log10(t / 10) > limit) return;
      counts[binIndex] += bin.density * volume * BIN_SHAPES[binIndex](point, arm);
    });
  }
  return counts;
}

function binsWithinBudget(expected, budget) {
  let total = 0;
  return expected.map((count) => {
    total += count;
    return total <= budget;
  });
}

const firstDepth = (shallowCount, limit, deepest, budget) =>
  shallowCount ? Math.min(deepest, limit + Math.log10(budget / shallowCount) / EUCLIDEAN_COUNT_GROWTH_PER_MAGNITUDE) : deepest;

export function generateStars(options) {
  const { limit, deepest = limit, budget } = options;
  const shallow = { ...generateStarsTo(options, limit), deepest };
  for (let depth = firstDepth(shallow.count, limit, deepest, budget); depth > limit; depth -= DEPTH_STEP) {
    const deep = generateStarsTo(options, depth);
    if (deep.reaches.every((reach) => reach > 0)) return { ...deep, deepest };
  }
  return shallow;
}

function generateStarsTo({ camera, axis = null, tanHalf = 0, budget, armMap, nebulae, galaxies = [], nearbyActive, years }, limit) {
  const collector = createCollector({ camera, axis, tanHalf, limit, nearbyActive, years });
  const affordable = axis ? binsWithinBudget(expectedConeCounts(camera, axis, tanHalf, limit, armMap), budget) : ALL_BINS.map(() => true);
  const reaches = [];

  ALL_BINS.forEach((bin, binIndex) => {
    const reach = 10 ** ((limit - bin.absolute) / 5 + 1);
    if (!affordable[binIndex] || collector.count() > budget * BUDGET_OVERSHOOT) {
      reaches.push(0);
      return;
    }
    const shape = BIN_SHAPES[binIndex];
    const visit = (ix, iy, iz) => {
      const centre = [(ix + 0.5) * bin.cell, (iy + 0.5) * bin.cell, (iz + 0.5) * bin.cell];
      const density = shape(centre, sampleArmMap(armMap, centre[0], centre[1]));
      if (density < 1e-6) return;
      addFieldStars(collector, bin, binIndex, bin.cell, density, ix, iy, iz);
    };
    if (axis) forEachCellInCone(camera, axis, tanHalf, reach, bin.cell, visit);
    else if (expectedGalaxyStars(galaxies, camera, reach, bin) > budget) {
      reaches.push(0);
      return;
    } else {
      forEachCellInSphere(camera, reach, bin.cell, visit);
      addStarsOfGalaxies(collector, galaxies, camera, reach, bin, binIndex);
    }
    if (bin.population === 'young') addClusterStars(collector, nebulae, binIndex, bin);
    reaches.push(reach);
  });

  return { ...packed(collector, reaches, years), limit };
}

function packed(collector, reaches, years) {
  return {
    count: collector.count(),
    values: Float32Array.from(collector.values),
    precise: Float64Array.from(collector.values),
    kinds: Uint8Array.from(collector.kinds),
    names: collector.names,
    keys: collector.keys,
    reaches,
    years,
  };
}

function joined(first, second) {
  const join = (Type, a, b) => {
    const both = new Type(a.length + b.length);
    both.set(a);
    both.set(b, a.length);
    return both;
  };
  return {
    count: first.count + second.count,
    values: join(Float32Array, first.values, second.values),
    precise: join(Float64Array, first.precise, second.precise),
    kinds: join(Uint8Array, first.kinds, second.kinds),
    names: first.names.concat(second.names),
    keys: first.keys.concat(second.keys),
    reaches: first.reaches,
    years: first.years,
    limit: first.limit,
    deepest: first.deepest,
  };
}

export function withCatalogueStars(generated, { camera, axis = null, tanHalf = 0, nearby }) {
  const { reaches, years, limit } = generated;
  const catalogue = createCollector({ camera, axis, tanHalf, limit, nearbyActive: true, years });
  const resolved = (absolute) => reaches[nearestBinIndex(absolute)] > 0;
  nearby.forEach((star) => {
    if (star.hole || star.pulsar || resolved(star.absolute)) catalogue.add(star.present ?? star.position, star.velocity, star.absolute, star.colour, KIND.catalogue, star, star.name);
  });
  if (resolved(SUN_ABSOLUTE)) catalogue.add(SUN_POSITION, SUN_VELOCITY, SUN_ABSOLUTE, 0.65, KIND.sun, 'Sun', 'Sun');
  return joined(generated, packed(catalogue, reaches, years));
}

export function gatherStars(options) {
  return withCatalogueStars(generateStars({ ...options, nearbyActive: options.nearby.length > 0, years: starYears() }), options);
}

export function starOffsetAt(stars, index, years = starYears()) {
  const at = index * STAR_FLOATS;
  const since = years - stars.years;
  return [0, 1, 2].map((axis) => stars.precise[at + axis] + stars.precise[at + STAR_DRIFT + axis] * since);
}

function nearestSightings(lists) {
  const sightings = new Map();
  lists.forEach(({ stars, anchor }) => stars.keys.forEach((key, index) => {
    const distance = stars.precise[index * STAR_FLOATS + STAR_DISTANCE];
    if (!(sightings.get(key)?.distance <= distance)) sightings.set(key, { stars, anchor, index, distance });
  }));
  return [...sightings.values()];
}

export function starsOfBoth(departure, arrival) {
  const sightings = nearestSightings([departure, arrival]);
  const kinds = Uint8Array.from(sightings, ({ stars, index }) => stars.kinds[index]);
  const names = sightings.map(({ stars, index }) => stars.names[index]);
  const keys = sightings.map(({ stars, index }) => stars.keys[index]);
  const { years } = arrival.stars;
  const measuredFrom = (anchor) => {
    const precise = [];
    sightings.forEach(({ stars, anchor: seenFrom, index }) => {
      const at = index * STAR_FLOATS;
      const [absolute, colour] = stars.precise.slice(at + 3, at + 5);
      const offset = starOffsetAt(stars, index, years).map((value, axis) => value + (seenFrom[axis] - anchor[axis]));
      precise.push(...offset, absolute, colour, Math.hypot(...offset), ...stars.precise.slice(at + STAR_DRIFT, at + STAR_FLOATS));
    });
    return { anchor, stars: { count: sightings.length, values: Float32Array.from(precise), precise, kinds, names, keys, reaches: arrival.stars.reaches, years } };
  };
  return { departing: measuredFrom(departure.anchor), arriving: measuredFrom(arrival.anchor), landed: arrival };
}
