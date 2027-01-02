import { siteGround } from './launch-site.js';
import { carvedHeight, riverAt, riversNear } from './rivers.js';

export const ANCHOR_METRES = 32768;
export const GROUND_OCTAVES = 15;
export const COARSEST_CRATER_OCTAVE = -3;
export const CRATER_LAST_OCTAVE = 10;
export const COARSEST_CRATER_MAP_TEXELS = 4;
export const MAP_TEXELS_AROUND = 1024;
export const CRATER_CELLS_PER_FOOTPRINT_SEEN = 8;
export const CRATER_CELLS_PER_MESH_SPACING = 64;
export const CRATER_CHANCE = 0.35;
export const CRATER_SHAPE = { centreMargin: 0.3, centreSpread: 0.4, smallestRadius: 0.06, radiusSpread: 0.14, rimHeight: 0.35, rimWidth: 0.22, depthPerRadius: 0.2 };
export const CRATER_SALTS = { chance: 100, x: 200, y: 300, z: 400, radius: 500 };
export const CRATER_GENERATIONS = { count: 3, salt: 1000, depthKept: 0.55 };
export const NOISE_TRADED_FOR_CRATERS = 0.6;
export const COAST_DROP_METRES = 300;
export const COAST_ROUGHNESS = 1.2;
export const COAST_OCTAVES = 8;
const FIRST_MAPPED_COAST_OCTAVE = 2;
const BEACH_RISE_METRES = 25;
export const EYE_HEIGHT_METRES = 2;
const SHARPEST_COAST = 0.002;

const UINT_SCALE = 4294967295;

function hashUint(value) {
  let x = value >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  x = Math.imul(x, 0x7feb352d) >>> 0;
  x = (x ^ (x >>> 15)) >>> 0;
  x = Math.imul(x, 0x846ca68b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

export function lattice(x, y, z, seed) {
  const mixed = Math.imul(x >>> 0, 73856093) ^ Math.imul(y >>> 0, 19349663) ^ Math.imul(z >>> 0, 83492791) ^ Math.imul(seed, 2654435761 | 0);
  return hashUint(mixed) / UINT_SCALE;
}

const smooth = (f) => f * f * (3 - 2 * f);
const quintic = (f) => f * f * f * (f * (f * 6 - 15) + 10);
export const CRATER_CELL_SHIFT_STEPS = [0.618034, 0.414214, 0.732051];
const SHIFTS = Array.from({ length: 1024 }, (_, seed) => CRATER_CELL_SHIFT_STEPS.map((step) => ((seed + 1) * step) % 1));
const mix = (a, b, t) => a + (b - a) * t;

function octaveCells(anchor, octave) {
  const perAnchor = 2 << octave;
  return [anchor[0] * perAnchor, anchor[1] * perAnchor, anchor[2] * perAnchor];
}

function octaveNoise(cells, offset, cell, seed) {
  const shift = SHIFTS[seed];
  const sx = offset[0] / cell + shift[0];
  const sy = offset[1] / cell + shift[1];
  const sz = offset[2] / cell + shift[2];
  const wx = Math.floor(sx);
  const wy = Math.floor(sy);
  const wz = Math.floor(sz);
  const fx = quintic(sx - wx);
  const fy = quintic(sy - wy);
  const fz = quintic(sz - wz);
  const x = cells[0] + wx;
  const y = cells[1] + wy;
  const z = cells[2] + wz;
  return mix(
    mix(mix(lattice(x, y, z, seed), lattice(x + 1, y, z, seed), fx), mix(lattice(x, y + 1, z, seed), lattice(x + 1, y + 1, z, seed), fx), fy),
    mix(mix(lattice(x, y, z + 1, seed), lattice(x + 1, y, z + 1, seed), fx), mix(lattice(x, y + 1, z + 1, seed), lattice(x + 1, y + 1, z + 1, seed), fx), fy),
    fz,
  );
}

export function groundNoise(anchor, offset, octave, seed) {
  return octaveNoise(octaveCells(anchor, octave), offset, ANCHOR_METRES / (2 << octave), seed);
}

export const craterCellMetres = (octave) => ANCHOR_METRES / 2 ** (octave + 1);

export function firstCraterOctave(radiusKm) {
  const texelMetres = (2 * Math.PI * radiusKm * 1000) / MAP_TEXELS_AROUND;
  return Math.max(COARSEST_CRATER_OCTAVE, Math.ceil(Math.log2(craterCellMetres(0) / (COARSEST_CRATER_MAP_TEXELS * texelMetres))));
}

const craterShift = (octave) => CRATER_CELL_SHIFT_STEPS.map((step) => ((((octave + 1) * step) % 1) + 1) % 1);

function craterDepth(anchor, offset, cell, octave, salt) {
  const shift = craterShift(octave);
  const [sx, sy, sz] = offset.map((value, axis) => (anchor[axis] * ANCHOR_METRES + value) / cell + shift[axis]);
  const x = Math.floor(sx);
  const y = Math.floor(sy);
  const z = Math.floor(sz);
  if (lattice(x, y, z, CRATER_SALTS.chance + salt) > CRATER_CHANCE) return 0;
  const { centreMargin, centreSpread, smallestRadius, radiusSpread, rimHeight, rimWidth, depthPerRadius } = CRATER_SHAPE;
  const cx = x + centreMargin + centreSpread * lattice(x, y, z, CRATER_SALTS.x + salt);
  const cy = y + centreMargin + centreSpread * lattice(x, y, z, CRATER_SALTS.y + salt);
  const cz = z + centreMargin + centreSpread * lattice(x, y, z, CRATER_SALTS.z + salt);
  const radius = smallestRadius + radiusSpread * lattice(x, y, z, CRATER_SALTS.radius + salt);
  const distance = Math.sqrt((sx - cx) ** 2 + (sy - cy) ** 2 + (sz - cz) ** 2) / radius;
  const bowl = distance < 1 ? distance * distance - 1 : 0;
  const rim = rimHeight * Math.exp(-(((distance - 1) / rimWidth) ** 2));
  return depthPerRadius * radius * cell * (bowl + rim);
}

function cratersDepth(anchor, offset, cell, octave) {
  let depth = 0;
  for (let generation = 0; generation < CRATER_GENERATIONS.count; generation++) {
    depth += CRATER_GENERATIONS.depthKept ** generation * craterDepth(anchor, offset, cell, octave, octave + CRATER_GENERATIONS.salt * generation);
  }
  return depth;
}

const octaveFade = (cell, footprint) => Math.min(1, Math.max(0, Math.log2(cell / footprint) - 1));
const craterFade = (cell, spacing) => Math.min(1, Math.max(0, Math.log2(cell / (CRATER_CELLS_PER_MESH_SPACING * spacing)) + 1));

export function groundDetailMetres(anchor, offset, footprint, { roughness, craters = 0, firstCraterOctave: first = 0 }) {
  const noiseRoughness = roughness * (1 - NOISE_TRADED_FOR_CRATERS * craters);
  let height = 0;
  for (let octave = 0; octave < GROUND_OCTAVES; octave++) {
    const cell = ANCHOR_METRES / (2 << octave);
    const fade = octaveFade(cell, footprint);
    if (fade <= 0) break;
    height += fade * noiseRoughness * cell * (octaveNoise(octaveCells(anchor, octave), offset, cell, octave) - 0.5);
  }
  for (let octave = first; craters > 0 && octave <= CRATER_LAST_OCTAVE; octave++) {
    const cell = craterCellMetres(octave);
    const fade = craterFade(cell, footprint);
    if (fade <= 0) break;
    height += fade * craters * cratersDepth(anchor, offset, cell, octave);
  }
  return height;
}

export function coastNoise(anchor, offset, footprint, firstOctave = 0) {
  let total = 0;
  let amplitude = 0.5;
  for (let octave = firstOctave; octave < COAST_OCTAVES; octave++) {
    const cell = ANCHOR_METRES / (2 << octave);
    const fade = octaveFade(cell, footprint);
    if (fade <= 0) break;
    total += fade * amplitude * (octaveNoise(octaveCells(anchor, octave), offset, cell, 700 + octave) - 0.5);
    amplitude *= 0.5;
  }
  return total;
}

export function mapCoordinates([x, y, z]) {
  return [Math.atan2(y, x) / (2 * Math.PI) + 0.5, 0.5 - Math.asin(Math.max(-1, Math.min(1, z))) / Math.PI];
}

function texelOf({ width, values, tiles }, x, y) {
  if (!tiles) return values[y * width + x];
  const { starts, across, texels } = tiles;
  return values[starts[Math.floor(y / texels) * across + Math.floor(x / texels)] + (y % texels) * texels + (x % texels)];
}

export function sampleMap(map, [u, v]) {
  const fx = u * map.width - 0.5;
  const fy = Math.min(map.height - 1, Math.max(0, v * map.height - 0.5));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const column = (x) => ((x % map.width) + map.width) % map.width;
  const row = (y) => Math.min(map.height - 1, y);
  const at = (x, y) => texelOf(map, column(x), row(y)) / 255;
  return mix(mix(at(x0, y0), at(x0 + 1, y0), tx), mix(at(x0, y0 + 1), at(x0 + 1, y0 + 1), tx), ty);
}

const cubicBSplineWeights = (t) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6];

export function sampleMapSmoothly(map, [u, v]) {
  const fx = u * map.width - 0.5;
  const fy = v * map.height - 0.5;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const across = cubicBSplineWeights(fx - x0);
  const down = cubicBSplineWeights(fy - y0);
  const column = (x) => ((x % map.width) + map.width) % map.width;
  const row = (y) => Math.min(map.height - 1, Math.max(0, y));
  let total = 0;
  for (let j = 0; j < 4; j++) {
    const start = row(y0 + j - 1) * map.width;
    for (let i = 0; i < 4; i++) total += down[j] * across[i] * map.values[start + column(x0 + i - 1)];
  }
  return total / 255;
}

function shorePlace(land, uv, anchor, offset, footprint) {
  const alpha = sampleMap(land, uv);
  const nearCoast = 4 * alpha * (1 - alpha);
  return alpha + (nearCoast && COAST_ROUGHNESS * nearCoast * coastNoise(anchor, offset, footprint, land.tiles ? FIRST_MAPPED_COAST_OCTAVE : 0));
}

const landShare = (shore) => smooth(Math.min(1, Math.max(0, (shore - (0.5 - SHARPEST_COAST)) / (2 * SHARPEST_COAST))));

function slopingShoreMetres(shore, inlandMetres) {
  const inland = Math.min(1, Math.max(-1, 2 * shore - 1));
  const awayFromShore = inland > 0 ? inlandMetres + COAST_DROP_METRES / 2 : -COAST_DROP_METRES / 2;
  return mix(BEACH_RISE_METRES * inland, awayFromShore, smooth(Math.abs(inland)));
}

const RIVERSIDE_TEXTURE = [[9, 1.4], [11, 0.5]];
const RIVERSIDE_SEED = 940;
const COARSEST_RIVERSIDE_TEXTURE_METRES = 16;

function riversideTexture(anchor, offset, footprint) {
  if (footprint > COARSEST_RIVERSIDE_TEXTURE_METRES) return 0;
  return RIVERSIDE_TEXTURE.reduce((sum, [octave, metres], k) => sum + metres * (groundNoise(anchor, offset, octave, RIVERSIDE_SEED + k) - 0.5), 0);
}

export const mappedHeightKm = (ground, up) => ground.lowKm + sampleMapSmoothly(ground.heights, mapCoordinates(up)) * ground.rangeKm;

export function groundHeightMetres(ground, up, anchor, offset, footprint, near = null) {
  const site = ground.launchSite ? siteGround(up) : null;
  if (site?.share === 1) return { height: site.height, seaLevel: 0, waterLevel: 0 };
  const natural = naturalGround(ground, up, anchor, offset, footprint, near);
  return site ? { ...natural, height: mix(natural.height, site.height, site.share) } : natural;
}

function naturalGround(ground, up, anchor, offset, footprint, near) {
  const uv = mapCoordinates(up);
  const mapped = mappedHeightKm(ground, up) * 1000;
  const shore = ground.land ? shorePlace(ground.land, uv, anchor, offset, footprint) : 1;
  const land = ground.land ? landShare(shore) : 1;
  const detail = groundDetailMetres(anchor, offset, footprint, ground);
  const coast = ground.land ? (land - 0.5) * COAST_DROP_METRES : 0;
  const natural = ground.land?.tiles ? slopingShoreMetres(shore, mapped + detail) : mapped + detail * land + coast;
  const seaLevel = ground.land ? 0 : -Infinity;
  const river = riverAt(near, up);
  if (river.distance === Infinity) return { height: natural, seaLevel, waterLevel: seaLevel };
  const height = natural + (carvedHeight(river, natural, riversideTexture(anchor, offset, footprint)) - natural) * land;
  return { height, seaLevel, waterLevel: river.distance < river.halfWidth && height < river.level ? Math.max(seaLevel, river.level) : seaLevel };
}

export const detailReachKm = (ground) => (ground.roughness * ANCHOR_METRES) / 1000 + (ground.land ? COAST_DROP_METRES / 2000 : 0);

export function groundFrame(localKm, radiusKm) {
  const localMetres = localKm.map((value) => value * 1000);
  const anchor = localMetres.map((value) => Math.floor(value / ANCHOR_METRES));
  const fromAnchor = localMetres.map((value, axis) => value - anchor[axis] * ANCHOR_METRES);
  const distance = Math.hypot(...localKm);
  const excess = localKm.reduce((sum, value) => sum + value * value, 0) - radiusKm * radiusKm;
  const altitudeKm = excess / (distance + radiusKm);
  const up = localKm.map((value) => value / distance);
  const surfaceOffset = fromAnchor.map((value, axis) => value - up[axis] * altitudeKm * 1000);
  return { anchor, fromAnchor, excess, altitudeKm, up, surfaceOffset };
}

export const PATCH_CELLS = 32;
export const PATCH_SIDE = PATCH_CELLS + 1;
export const PATCH_FLOATS = 13;
const PATCH_RING = PATCH_SIDE + 2;
const SKIRT_SHARE_OF_EDGE = 0.02;
const SHALLOWEST_SKIRT_METRES = 2;

export const CUBE_FACES = [
  { normal: [1, 0, 0], across: [0, 1, 0], along: [0, 0, 1] },
  { normal: [-1, 0, 0], across: [0, -1, 0], along: [0, 0, 1] },
  { normal: [0, 1, 0], across: [-1, 0, 0], along: [0, 0, 1] },
  { normal: [0, -1, 0], across: [1, 0, 0], along: [0, 0, 1] },
  { normal: [0, 0, 1], across: [0, 1, 0], along: [-1, 0, 0] },
  { normal: [0, 0, -1], across: [0, 1, 0], along: [1, 0, 0] },
];

export const patchEdgeMetres = (radiusKm, level) => ((Math.PI / 2) * radiusKm * 1000) / 2 ** level;

export function faceDirection(face, s, t) {
  const { normal, across, along } = CUBE_FACES[face];
  const a = Math.tan((s * Math.PI) / 4);
  const b = Math.tan((t * Math.PI) / 4);
  const point = normal.map((value, axis) => value + a * across[axis] + b * along[axis]);
  const length = Math.hypot(...point);
  return point.map((value) => value / length);
}

export function patchCorners({ level, ix, iy }) {
  const span = 2 / 2 ** level;
  return { s: -1 + ix * span, t: -1 + iy * span, span };
}

const wetness = (depthMetres) => Math.min(1, Math.max(0, 0.5 + depthMetres / COAST_DROP_METRES));

function surfacePoints(ground, radiusKm, face, corner, step, side, footprint) {
  const radius = radiusKm * 1000;
  const near = riversNear(ground.rivers, radius, faceDirection(face, corner.s + (step * (side - 1)) / 2, corner.t + (step * (side - 1)) / 2), footprint * side, footprint);
  const points = new Float64Array(side * side * 3);
  const wet = new Float32Array(side * side);
  let lowest = Infinity;
  let highest = -Infinity;
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const up = faceDirection(face, corner.s + i * step, corner.t + j * step);
      const surface = up.map((value) => value * radius);
      const anchor = surface.map((value) => Math.floor(value / ANCHOR_METRES));
      const offset = surface.map((value, axis) => value - anchor[axis] * ANCHOR_METRES);
      const { height, seaLevel } = groundHeightMetres(ground, up, anchor, offset, footprint, near);
      const top = Math.max(height, seaLevel);
      const index = j * side + i;
      wet[index] = wetness(seaLevel - height);
      up.forEach((value, axis) => (points[index * 3 + axis] = value * (radius + top)));
      lowest = Math.min(lowest, top);
      highest = Math.max(highest, top);
    }
  }
  return { points, wet, lowest, highest, side };
}

function outwardNormal({ points, side }, i, j) {
  const at = (x, y, axis) => points[(y * side + x) * 3 + axis];
  const east = [0, 1, 2].map((axis) => at(i + 1, j, axis) - at(i - 1, j, axis));
  const north = [0, 1, 2].map((axis) => at(i, j + 1, axis) - at(i, j - 1, axis));
  const normal = [east[1] * north[2] - east[2] * north[1], east[2] * north[0] - east[0] * north[2], east[0] * north[1] - east[1] * north[0]];
  const outward = normal[0] * at(i, j, 0) + normal[1] * at(i, j, 1) + normal[2] * at(i, j, 2) < 0 ? -1 : 1;
  const length = Math.hypot(...normal) * outward;
  return normal.map((value) => value / length);
}

const PATCH_EDGES = [
  (k) => [k, 0],
  (k) => [k, PATCH_CELLS],
  (k) => [0, k],
  (k) => [PATCH_CELLS, k],
];

const PARENT_RING = PATCH_CELLS / 2 + 3;

function parentSurface(ground, radiusKm, face, corner, step, footprint) {
  const parent = surfacePoints(ground, radiusKm, face, { s: corner.s - 2 * step, t: corner.t - 2 * step }, 2 * step, PARENT_RING, footprint * 2);
  const pointAt = (q, r) => [0, 1, 2].map((axis) => parent.points[(r * PARENT_RING + q) * 3 + axis]);
  const normalAt = (q, r) => outwardNormal(parent, q, r);
  const blend = (sample, i, j) => {
    const q = (i >> 1) + 1;
    const r = (j >> 1) + 1;
    const [a, b] = i & 1 ? (j & 1 ? [sample(q, r), sample(q + 1, r + 1)] : [sample(q, r), sample(q + 1, r)]) : j & 1 ? [sample(q, r), sample(q, r + 1)] : [sample(q, r), sample(q, r)];
    return a.map((value, axis) => (value + b[axis]) / 2);
  };
  return { point: (i, j) => blend(pointAt, i, j), normal: (i, j) => blend(normalAt, i, j) };
}

export function buildPatch(ground, radiusKm, patch) {
  const { s, t, span } = patchCorners(patch);
  const step = span / PATCH_CELLS;
  const footprint = patchEdgeMetres(radiusKm, patch.level) / PATCH_CELLS;
  const own = surfacePoints(ground, radiusKm, patch.face, { s: s - step, t: t - step }, step, PATCH_RING, footprint);
  const parent = patch.level > 0 ? parentSurface(ground, radiusKm, patch.face, { s, t }, step, footprint) : null;
  const centre = faceDirection(patch.face, s + span / 2, t + span / 2).map((value) => value * (radiusKm * 1000 + (own.lowest + own.highest) / 2));
  const skirt = Math.max(SHALLOWEST_SKIRT_METRES, patchEdgeMetres(radiusKm, patch.level) * SKIRT_SHARE_OF_EDGE);
  const vertices = new Float32Array((PATCH_SIDE * PATCH_SIDE + PATCH_EDGES.length * PATCH_SIDE) * PATCH_FLOATS);
  let farthest = 0;
  const write = (vertex, i, j, drop) => {
    const ring = (j + 1) * PATCH_RING + i + 1;
    const point = [0, 1, 2].map((axis) => own.points[ring * 3 + axis]);
    const fromCentre = Math.hypot(...point);
    const placed = point.map((value, axis) => value - (value / fromCentre) * drop - centre[axis]);
    const normal = outwardNormal(own, i + 1, j + 1);
    const towardParent = parent ? parent.point(i, j).map((value, axis) => value - point[axis]) : [0, 0, 0];
    farthest = Math.max(farthest, Math.hypot(...placed), Math.hypot(...placed.map((value, axis) => value + towardParent[axis])));
    vertices.set([...placed, ...normal, own.wet[ring], ...towardParent, ...(parent ? parent.normal(i, j) : normal)], vertex * PATCH_FLOATS);
  };
  for (let j = 0; j < PATCH_SIDE; j++) for (let i = 0; i < PATCH_SIDE; i++) write(j * PATCH_SIDE + i, i, j, 0);
  PATCH_EDGES.forEach((edgeVertex, edge) => {
    for (let k = 0; k < PATCH_SIDE; k++) write(PATCH_SIDE * PATCH_SIDE + edge * PATCH_SIDE + k, ...edgeVertex(k), skirt);
  });
  return { vertices, centreKm: centre.map((value) => value / 1000), boundKm: farthest / 1000, spacingMetres: footprint };
}

export function patchIndices() {
  const indices = [];
  const at = (i, j) => j * PATCH_SIDE + i;
  for (let j = 0; j < PATCH_CELLS; j++) {
    for (let i = 0; i < PATCH_CELLS; i++) indices.push(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1));
  }
  PATCH_EDGES.forEach((edgeVertex, edge) => {
    const skirtAt = (k) => PATCH_SIDE * PATCH_SIDE + edge * PATCH_SIDE + k;
    for (let k = 0; k < PATCH_CELLS; k++) {
      const top = at(...edgeVertex(k));
      const nextTop = at(...edgeVertex(k + 1));
      indices.push(top, nextTop, skirtAt(k + 1), top, skirtAt(k + 1), skirtAt(k));
    }
  });
  return new Uint16Array(indices);
}
