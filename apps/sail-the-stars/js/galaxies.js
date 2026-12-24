import { DEGREES, directionFromEquatorial, fromHeliocentric, velocityFromHeliocentric } from './milky-way.js';
import { BULGE_BINS, bandFluxes, GAS_SHARE_OF_YOUNG_LIGHT, IONIZED_GAS_COLOUR, luminosityOf, OLD_BINS, YOUNG_BINS } from './population.js';
import { CATALOGUE_GALAXIES } from './bright-galaxies.js';
import { narrowestArmFeature, traceArmMap } from './galaxy-arms.js';
import { M31_STAR_FORMING_REGIONS } from './m31-star-forming-regions.js';

export const GALAXIES = [
  {
    name: 'Andromeda Galaxy',
    shortName: 'M31',
    ra: 10.6847, dec: 41.269, kpc: 765,
    absolute: -21.5, colour: 0.92,
    diskShare: 0.7, scaleLength: 5300, scaleHeight: 770, solarMassesPerYear: 0.28,
    inclination: 77, positionAngle: 38,
    bulge: { sersicIndex: 4.3, effectiveRadius: 1220, flattening: 0.25 },
    bar: { shareOfCentre: 0.62, halfMassRadius: 1300, angleInDisk: 54.7, skyPositionAngle: 55.7 },
    structure: {
      turnsAgainstNormal: true,
      arms: { count: 2, pitchDegrees: 8.9, contrast: 0.7, phaseDegrees: 0 },
      rings: [
        { radius: 5600, width: 800, strength: 0.35 },
        { radius: 11200, width: 1500, strength: 1, centreOffsetPc: [-1220, 0], split: { azimuthDegrees: 150, spanDegrees: 90 } },
        { radius: 15100, width: 1500, strength: 0.3 },
      ],
      smoothShareOfMainRing: 0.6,
      dustFaceOnMagnitudes: 0.2,
      starFormingRegions: { catalogue: M31_STAR_FORMING_REGIONS, shareOfYoung: 0.35 },
    },
  },
  {
    name: 'Large Magellanic Cloud',
    shortName: 'LMC',
    ra: 80.894, dec: -69.756, kpc: 49.6,
    absolute: -18.1, colour: 0.5,
    diskShare: 0.75, scaleLength: 1500, scaleHeight: 800, solarMassesPerYear: 0.2,
    bulge: { sersicIndex: 0.5, effectiveRadius: 824, flattening: 0 },
    inclination: 35, positionAngle: 170,
  },
  {
    name: 'Small Magellanic Cloud',
    shortName: 'SMC',
    ra: 13.187, dec: -72.829, kpc: 62.4,
    absolute: -16.8, colour: 0.45,
    diskShare: 0.5, scaleLength: 900, scaleHeight: 820, solarMassesPerYear: 0.037,
    bulge: { sersicIndex: 0.5, effectiveRadius: 824, flattening: 0 },
    inclination: 65, positionAngle: 45,
  },
  ...CATALOGUE_GALAXIES,
];

const CELESTIAL_POLE = directionFromEquatorial(0, 90);

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalize = (a) => a.map((value) => value / Math.hypot(...a));

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function skyAxes(sightline) {
  const east = normalize(cross(CELESTIAL_POLE, sightline));
  return { east, north: cross(sightline, east) };
}

const towardPositionAngle = ({ east, north }, degrees) => north.map((n, i) => Math.cos(degrees * DEGREES) * n + Math.sin(degrees * DEGREES) * east[i]);

function inDiskAxes(sightline, skyNormal, positionAngle) {
  const axes = skyAxes(sightline);
  const major = towardPositionAngle(axes, positionAngle);
  const across = cross(skyNormal, major);
  return { major, minor: dot(across, towardPositionAngle(axes, positionAngle + 90)) >= 0 ? across : across.map((value) => -value) };
}

const alongDisk = ({ major, minor }, [alongMajor, alongMinor]) => major.map((value, i) => value * alongMajor + minor[i] * alongMinor);

function diskPointToward(direction, centre, skyNormal) {
  const reach = dot(centre, skyNormal) / dot(direction, skyNormal);
  return direction.map((value, i) => value * reach - centre[i]);
}

function diskNormal(sightline, inclination, positionAngle) {
  const minorAxis = towardPositionAngle(skyAxes(sightline), positionAngle + 90);
  const tilt = inclination * DEGREES;
  return sightline.map((s, i) => -Math.cos(tilt) * s + Math.sin(tilt) * minorAxis[i]);
}

function skyPositionAngle({ east, north }, direction) {
  return (((Math.atan2(dot(direction, east), dot(direction, north)) / DEGREES) % 180) + 180) % 180;
}

const halfTurnApart = (a, b) => Math.min(Math.abs(a - b), 180 - Math.abs(a - b));

function barAxis(sightline, normal, positionAngle, { angleInDisk, skyPositionAngle: wanted }) {
  const axes = skyAxes(sightline);
  const nodes = towardPositionAngle(axes, positionAngle);
  const across = cross(normal, nodes);
  const turned = (sign) => nodes.map((value, i) => Math.cos(angleInDisk * DEGREES) * value + sign * Math.sin(angleInDisk * DEGREES) * across[i]);
  const [first, second] = [turned(1), turned(-1)];
  return halfTurnApart(skyPositionAngle(axes, first), wanted) <= halfTurnApart(skyPositionAngle(axes, second), wanted) ? first : second;
}

const sumLight = (bins, band) => bins.reduce((sum, bin) => sum + bin.light[band], 0);
const OLD_LOCAL_LIGHT = sumLight(OLD_BINS, 1);
const YOUNG_LOCAL_LIGHT = sumLight(YOUNG_BINS, 1);
const MILKY_WAY_MODEL_YOUNG_LIGHT = 2.880e8;
const MILKY_WAY_SOLAR_MASSES_PER_YEAR = 1.65;
const YOUNG_LIGHT_PER_SOLAR_MASS_PER_YEAR = MILKY_WAY_MODEL_YOUNG_LIGHT / MILKY_WAY_SOLAR_MASSES_PER_YEAR;
const YOUNG_THICKNESS_SHARE = 0.2;
const DISK_EXTENT_SCALE_LENGTHS = 6;
const BULGE_EXTENT_EFFECTIVE_RADII = 8;

const youngShareOfDisk = (solarMassesPerYear, diskLight) => Math.min(1, (solarMassesPerYear * YOUNG_LIGHT_PER_SOLAR_MASS_PER_YEAR) / diskLight);

export const MAX_RINGS = 3;
export const SPLIT_EDGE_DEGREES = 15;
export const SPLIT_GAP_WIDTHS = 1;
export const YOUNG_MAP_SIZE = 1024;
const YOUNG_MAP_REACH_PC = 26000;
const NUV_EXTINCTION_PER_REDDENING = 8.2;
const ARCSEC = DEGREES / 3600;
const SPLAT_SIGMAS = 3;
export const ARM_SHARPNESS = 4;
export const CLUMP_CONTRAST = 1.4;
export const DUST_LANE_INSET_SCALE_LENGTHS = 315 / 2600;
const AVERAGING_SAMPLES = 720;
const PROFILE_STEPS = 4000;
const DUST_THICKNESS_SHARE = 95 / 300;
const NEGLIGIBLE_DENSITY = 1e-7;
const SMOOTH_STRUCTURE = { turnsAgainstNormal: false, arms: { count: 0, pitchDegrees: 90, contrast: 0, phaseDegrees: 0 }, rings: [], dustFaceOnMagnitudes: 0 };

const armWave = (phase) => (0.5 + 0.5 * Math.cos(phase)) ** ARM_SHARPNESS;
export const ARM_WAVE_MEAN = Array.from({ length: AVERAGING_SAMPLES }, (_, i) => armWave((2 * Math.PI * i) / AVERAGING_SAMPLES)).reduce((sum, value) => sum + value, 0) / AVERAGING_SAMPLES;

const ARM_WIDTH_SHARE = 0.25;
const armWidthAt = ({ count, pitchDegrees }, radius) => (count ? (ARM_WIDTH_SHARE * 2 * Math.PI * radius * Math.tan(pitchDegrees * DEGREES)) / count : Infinity);

const ringProfile = (rings, radius) => rings.reduce((sum, { radius: middle, width, strength }) => sum + strength * Math.exp(-0.5 * ((radius - middle) / width) ** 2), 0);
const areaIntegral = (profile, reach) => {
  const step = reach / PROFILE_STEPS;
  let total = 0;
  for (let i = 0; i < PROFILE_STEPS; i++) total += profile((i + 0.5) * step) * 2 * Math.PI * (i + 0.5) * step * step;
  return total;
};

function smoothStrengthFor(structure, scaleLength, reach) {
  if (!structure.rings.length) return 1;
  const main = structure.rings.reduce((best, ring) => (ring.strength > best.strength ? ring : best));
  const ringsOnly = areaIntegral((radius) => ringProfile(structure.rings, radius), reach);
  const mainOnly = areaIntegral((radius) => ringProfile([main], radius), reach);
  const smoothUnit = areaIntegral((radius) => Math.exp(-radius / scaleLength), reach);
  return Math.max(0, (mainOnly / structure.smoothShareOfMainRing - ringsOnly) / smoothUnit);
}

function placeRing(ring, diskAxes) {
  const placed = {
    radius: ring.radius,
    width: ring.width,
    strength: ring.strength,
    centre: velocityFromHeliocentric(alongDisk(diskAxes, ring.centreOffsetPc ?? [0, 0])),
    splitToward: [0, 0, 0],
    splitHalfSpan: 0,
  };
  if (!ring.split) return placed;
  const turn = ring.split.azimuthDegrees * DEGREES;
  return { ...placed, splitToward: velocityFromHeliocentric(alongDisk(diskAxes, [Math.cos(turn), Math.sin(turn)])), splitHalfSpan: (ring.split.spanDegrees / 2) * DEGREES };
}

function splat(surface, size, column, row, sigma, weight) {
  const reach = Math.ceil(SPLAT_SIGMAS * sigma);
  const cells = [];
  let total = 0;
  for (let y = Math.max(0, Math.floor(row) - reach); y <= Math.min(size - 1, Math.ceil(row) + reach); y++) {
    for (let x = Math.max(0, Math.floor(column) - reach); x <= Math.min(size - 1, Math.ceil(column) + reach); x++) {
      const share = Math.exp(-0.5 * ((x - column) ** 2 + (y - row) ** 2) / (sigma * sigma));
      cells.push(y * size + x, share);
      total += share;
    }
  }
  for (let i = 0; i < cells.length; i += 2) surface[cells[i]] += (weight * cells[i + 1]) / total;
}

function placeYoungMap({ catalogue, shareOfYoung }, { axisU, axisV }, { sightline, skyNormal, distancePc, inclination }) {
  const size = YOUNG_MAP_SIZE;
  const pixelPc = (2 * YOUNG_MAP_REACH_PC) / size;
  const surface = new Float32Array(size * size);
  const centre = sightline.map((s) => s * distancePc);
  let totalWeight = 0;
  catalogue.forEach(([ra, dec, nuvMagnitude, reddening, areaArcsec2]) => {
    const offset = velocityFromHeliocentric(diskPointToward(directionFromEquatorial(ra, dec), centre, skyNormal));
    const diskAreaPc2 = (areaArcsec2 * (distancePc * ARCSEC) ** 2) / Math.cos(inclination * DEGREES);
    const sigmaPixels = Math.hypot(Math.sqrt(diskAreaPc2 / (2 * Math.PI)), 0.5 * pixelPc) / pixelPc;
    const weight = 10 ** (-0.4 * (nuvMagnitude - NUV_EXTINCTION_PER_REDDENING * reddening));
    splat(surface, size, (dot(offset, axisU) + YOUNG_MAP_REACH_PC) / pixelPc - 0.5, (dot(offset, axisV) + YOUNG_MAP_REACH_PC) / pixelPc - 0.5, sigmaPixels, weight);
    totalWeight += weight;
  });
  const peak = surface.reduce((most, value) => Math.max(most, value), 0);
  for (let i = 0; i < surface.length; i++) surface[i] /= peak;
  return { reach: YOUNG_MAP_REACH_PC, size, pixelPc, values: surface, share: shareOfYoung, unit: (shareOfYoung * peak) / (totalWeight * pixelPc * pixelPc) };
}

function armPathInDisk(skyOffsetsArcsec, { axisU, axisV }, { sightline, skyNormal, distancePc }) {
  const { east, north } = skyAxes(sightline);
  const centre = sightline.map((s) => s * distancePc);
  let turned = 0;
  let before = null;
  return skyOffsetsArcsec.map(([eastward, northward]) => {
    const direction = normalize(sightline.map((s, i) => s + (eastward * east[i] + northward * north[i]) * ARCSEC));
    const offset = velocityFromHeliocentric(diskPointToward(direction, centre, skyNormal));
    const azimuth = Math.atan2(dot(offset, axisV), dot(offset, axisU));
    if (before !== null) turned += Math.round((before - azimuth) / (2 * Math.PI));
    before = azimuth;
    return { radius: Math.hypot(...offset), azimuth: azimuth + 2 * Math.PI * turned };
  });
}

function placeStructure(structure, { normal, scaleLength, scaleHeight, reach, diskAxes, regionSetting }) {
  const spin = normal.map((value) => (structure.turnsAgainstNormal ? -value : value));
  const across = Math.abs(spin[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const axisU = normalize(cross(spin, across));
  const axisV = cross(spin, axisU);
  const smooth = smoothStrengthFor(structure, scaleLength, reach);
  const gasProfile = (radius) => smooth * Math.exp(-radius / scaleLength) + ringProfile(structure.rings, radius);
  const step = reach / PROFILE_STEPS;
  const densest = Math.max(...Array.from({ length: PROFILE_STEPS }, (_, i) => gasProfile((i + 0.5) * step)));
  const rings = structure.rings.map((ring) => placeRing(ring, diskAxes));
  const youngMap = structure.starFormingRegions ? placeYoungMap(structure.starFormingRegions, { axisU, axisV }, regionSetting) : null;
  const measuredPaths = structure.arms.measuredArcsec?.map((path) => armPathInDisk(path, { axisU, axisV }, regionSetting));
  const armMap = structure.arms.style ? traceArmMap(structure.arms, { scaleLength, reach, seed: structure.arms.seed, measuredPaths }) : null;
  return {
    axisU,
    axisV,
    armCount: structure.arms.count,
    windingPerLog: 1 / Math.tan(structure.arms.pitchDegrees * DEGREES),
    armContrast: structure.arms.contrast,
    oldArmContrast: structure.arms.oldStarContrast ?? 0,
    armPhase: structure.arms.phaseDegrees * DEGREES,
    rings,
    youngMap,
    armMap,
    smooth,
    youngPerGas: (1 - (youngMap?.share ?? 0)) / areaIntegral(gasProfile, reach),
    dustPerGas: structure.dustFaceOnMagnitudes / densest,
    dustScaleHeight: DUST_THICKNESS_SHARE * scaleHeight,
    oldClumpContrast: structure === SMOOTH_STRUCTURE ? CLUMP_CONTRAST : 0,
    finestPc: Math.min(armMap ? narrowestArmFeature(scaleLength) : armWidthAt(structure.arms, scaleLength), ...rings.map(({ width, splitHalfSpan }) => (splitHalfSpan ? width / 2 : width))),
  };
}

export const BAR_BOXINESS = 3;
export const BAR_AXIS_RATIOS = [1, 290 / 700, 250 / 700];
const BAR_GRID_CELLS = 64;
const BAR_GRID_REACH = 16;
const SERSIC_LOG_STEPS = 2000;
const SERSIC_INNERMOST = 1e-3;

function sersicShape(sersicIndex) {
  return {
    inverseIndex: 1 / sersicIndex,
    falloff: 2 * sersicIndex - 1 / 3 + 0.009876 / sersicIndex,
    cusp: 1 - 0.6097 / sersicIndex + 0.05463 / sersicIndex ** 2,
  };
}

const sersicProfile = ({ inverseIndex, falloff, cusp }, scaled) => {
  const kept = Math.max(scaled, SERSIC_INNERMOST);
  return kept ** -cusp * Math.exp(-falloff * kept ** inverseIndex);
};

function sersicVolume(shape) {
  let total = 0;
  const logStep = Math.log(1e6) / SERSIC_LOG_STEPS;
  for (let i = 0; i < SERSIC_LOG_STEPS; i++) {
    const scaled = 1e-4 * Math.exp((i + 0.5) * logStep);
    total += sersicProfile(shape, scaled) * 4 * Math.PI * scaled ** 3 * logStep;
  }
  return total;
}

const boxyDistance = (along, across, height) =>
  (Math.abs(along / BAR_AXIS_RATIOS[0]) ** BAR_BOXINESS + Math.abs(across / BAR_AXIS_RATIOS[1]) ** BAR_BOXINESS + Math.abs(height / BAR_AXIS_RATIOS[2]) ** BAR_BOXINESS) ** (1 / BAR_BOXINESS);

const UNIT_BAR = (() => {
  const cell = (2 * BAR_GRID_REACH) / BAR_GRID_CELLS;
  const shells = [];
  let volume = 0;
  for (let i = 0; i < BAR_GRID_CELLS; i++) {
    for (let j = 0; j < BAR_GRID_CELLS; j++) {
      for (let k = 0; k < BAR_GRID_CELLS; k++) {
        const [x, y, z] = [i, j, k].map((index) => -BAR_GRID_REACH + (index + 0.5) * cell);
        const mass = Math.exp(-boxyDistance(x, y, z)) * cell ** 3;
        volume += mass;
        shells.push([Math.hypot(x, y, z), mass]);
      }
    }
  }
  shells.sort((a, b) => a[0] - b[0]);
  let enclosed = 0;
  const halfMassRadius = shells.find(([, mass]) => (enclosed += mass) >= volume / 2)[0];
  return { volume, halfMassRadius };
})();

function placeCentre(galaxy, sightline, skyNormal, centreLight) {
  const { sersicIndex, effectiveRadius, flattening } = galaxy.bulge;
  const barShare = galaxy.bar?.shareOfCentre ?? 0;
  const shape = sersicShape(sersicIndex);
  const thickness = 1 - flattening;
  const centre = {
    ...shape,
    bulgeDensity: (centreLight * (1 - barShare)) / (sersicVolume(shape) * thickness * effectiveRadius ** 3),
    effectiveRadius,
    thickness,
    barDensity: 0,
    barScale: 1,
    barAlong: [1, 0, 0],
  };
  if (!galaxy.bar) return centre;
  const barScale = galaxy.bar.halfMassRadius / UNIT_BAR.halfMassRadius;
  return {
    ...centre,
    barDensity: (centreLight * barShare) / (UNIT_BAR.volume * barScale ** 3),
    barScale,
    barAlong: velocityFromHeliocentric(barAxis(sightline, skyNormal, galaxy.positionAngle, galaxy.bar)),
  };
}

const colourOf = (bins) => {
  const total = [0, 1, 2].map((band) => bins.reduce((sum, bin) => sum + bin.light[band], 0));
  return total.map((value) => value / total[1]);
};
const OLD_COLOUR = colourOf(OLD_BINS);
const YOUNG_WITH_GAS_COLOUR = colourOf(YOUNG_BINS).map((value, band) => value + GAS_SHARE_OF_YOUNG_LIGHT * IONIZED_GAS_COLOUR[band]);
const BULGE_COLOUR = colourOf(BULGE_BINS);

const STELLAR_MASS_PER_LIGHT_V = { logIntercept: -0.628, logPerColour: 1.305 };
const MILKY_WAY_LOG_STELLAR_MASS = 10.7;
const LOCAL_METALLICITY = -0.05;
const METALLICITY_PER_DEX_OF_MASS = 0.3;

function meanMetallicity(luminosity, colour) {
  const logMass = Math.log10(luminosity) + STELLAR_MASS_PER_LIGHT_V.logIntercept + STELLAR_MASS_PER_LIGHT_V.logPerColour * colour;
  return LOCAL_METALLICITY + METALLICITY_PER_DEX_OF_MASS * (logMass - MILKY_WAY_LOG_STELLAR_MASS);
}

function colourBalance(measured, { oldLight, youngLight, centreLight }) {
  const modelled = [0, 1, 2].map((band) => oldLight * OLD_COLOUR[band] + youngLight * YOUNG_WITH_GAS_COLOUR[band] + centreLight * BULGE_COLOUR[band]);
  return measured.map((value, band) => (value * modelled[1]) / modelled[band]);
}

export function placeGalaxies(galaxies) {
  return galaxies.map((galaxy) => {
    const sightline = directionFromEquatorial(galaxy.ra, galaxy.dec);
    const luminosity = luminosityOf(galaxy.absolute);
    const diskLight = luminosity * galaxy.diskShare;
    const reach = Math.max(DISK_EXTENT_SCALE_LENGTHS * galaxy.scaleLength, BULGE_EXTENT_EFFECTIVE_RADII * galaxy.bulge.effectiveRadius);
    const skyNormal = diskNormal(sightline, galaxy.inclination, galaxy.positionAngle);
    const normal = velocityFromHeliocentric(skyNormal);
    const youngShare = youngShareOfDisk(galaxy.solarMassesPerYear, diskLight);
    const tint = bandFluxes(galaxy.colour);
    return {
      ...galaxy,
      centre: fromHeliocentric(sightline.map((s) => s * galaxy.kpc * 1000)),
      normal,
      layout: placeStructure(galaxy.structure ?? SMOOTH_STRUCTURE, {
        normal,
        scaleLength: galaxy.scaleLength,
        scaleHeight: galaxy.scaleHeight,
        reach,
        diskAxes: inDiskAxes(sightline, skyNormal, galaxy.positionAngle),
        regionSetting: { sightline, skyNormal, distancePc: galaxy.kpc * 1000, inclination: galaxy.inclination },
      }),
      luminosity,
      diskLight,
      centrePlan: placeCentre(galaxy, sightline, skyNormal, luminosity * (1 - galaxy.diskShare)),
      centreExtent: BULGE_EXTENT_EFFECTIVE_RADII * galaxy.bulge.effectiveRadius * (1 - galaxy.bulge.flattening),
      youngShare,
      youngScaleHeight: YOUNG_THICKNESS_SHARE * galaxy.scaleHeight,
      reach,
      tint,
      metallicity: meanMetallicity(luminosity, galaxy.colour),
      balance: colourBalance(tint, { oldLight: diskLight * (1 - youngShare), youngLight: diskLight * youngShare, centreLight: luminosity - diskLight }),
    };
  });
}

const exponentialDisk = (radius, height, scaleLength, scaleHeight) =>
  (Math.exp(-radius / scaleLength) / (2 * Math.PI * scaleLength * scaleLength)) * (Math.exp(-Math.abs(height) / scaleHeight) / (2 * scaleHeight));

function centreLightAt({ centrePlan: plan, normal }, offset, height, radius) {
  const scaled = Math.hypot(radius, height / plan.thickness) / plan.effectiveRadius;
  const bulge = plan.bulgeDensity * sersicProfile(plan, scaled);
  if (!plan.barDensity) return bulge;
  const along = dot(offset, plan.barAlong);
  const across = dot(offset, cross(normal, plan.barAlong));
  return bulge + plan.barDensity * Math.exp(-boxyDistance(along / plan.barScale, across / plan.barScale, height / plan.barScale));
}

function galaxyFrame(galaxy, point) {
  const offset = point.map((value, axis) => value - galaxy.centre[axis]);
  const height = dot(offset, galaxy.normal);
  const distance = Math.hypot(...offset);
  return { offset, height, distance, radius: Math.sqrt(Math.max(0, distance * distance - height * height)) };
}

function splitShare({ splitToward, splitHalfSpan }, fromCentre, radius) {
  if (!splitHalfSpan) return 0;
  const angle = Math.acos(Math.min(1, Math.max(-1, dot(fromCentre, splitToward) / Math.max(radius, 1))));
  const edge = SPLIT_EDGE_DEGREES * DEGREES;
  const t = Math.min(1, Math.max(0, (splitHalfSpan + edge - angle) / (2 * edge)));
  return t * t * (3 - 2 * t);
}

function ringGasAt(ring, inPlane) {
  const fromCentre = inPlane.map((value, axis) => value - ring.centre[axis]);
  const radius = Math.hypot(...fromCentre);
  const ringBand = (middle, width) => Math.exp(-0.5 * ((radius - middle) / width) ** 2);
  const split = splitShare(ring, fromCentre, radius);
  const gap = SPLIT_GAP_WIDTHS * ring.width;
  return ring.strength * ((1 - split) * ringBand(ring.radius, ring.width) + split * (ringBand(ring.radius - gap, ring.width / 2) + ringBand(ring.radius + gap, ring.width / 2)));
}

function youngMapAt({ youngMap, axisU, axisV }, inPlane) {
  if (!youngMap) return 0;
  const { reach, size, pixelPc, values, unit } = youngMap;
  const x = (dot(inPlane, axisU) + reach) / pixelPc - 0.5;
  const y = (dot(inPlane, axisV) + reach) / pixelPc - 0.5;
  const left = Math.floor(x);
  const bottom = Math.floor(y);
  if (left < 0 || bottom < 0 || left + 1 >= size || bottom + 1 >= size) return 0;
  const [fx, fy] = [x - left, y - bottom];
  const at = (column, row) => values[row * size + column];
  const lower = at(left, bottom) * (1 - fx) + at(left + 1, bottom) * fx;
  const upper = at(left, bottom + 1) * (1 - fx) + at(left + 1, bottom + 1) * fx;
  return unit * (lower * (1 - fy) + upper * fy);
}

function armMapAt({ reach, size, pixelPc, values }, u, v) {
  const x = (u + reach) / pixelPc - 0.5;
  const y = (v + reach) / pixelPc - 0.5;
  const left = Math.floor(x);
  const bottom = Math.floor(y);
  if (left < 0 || bottom < 0 || left + 1 >= size || bottom + 1 >= size) return [1, 1];
  const [fx, fy] = [x - left, y - bottom];
  const at = (column, row, channel) => values[2 * (row * size + column) + channel];
  return [0, 1].map((channel) => {
    const lower = at(left, bottom, channel) * (1 - fx) + at(left + 1, bottom, channel) * fx;
    const upper = at(left, bottom + 1, channel) * (1 - fx) + at(left + 1, bottom + 1, channel) * fx;
    return lower * (1 - fy) + upper * fy;
  });
}

function armSwingsAt({ scaleLength, layout }, offset, radius) {
  const u = dot(offset, layout.axisU);
  const v = dot(offset, layout.axisV);
  if (layout.armMap) return armMapAt(layout.armMap, u, v).map((value) => value - 1);
  const phase = layout.armCount * (Math.atan2(v, u) + layout.windingPerLog * Math.log(Math.max(radius, 1) / scaleLength) - layout.armPhase);
  const swing = armWave(phase) / ARM_WAVE_MEAN - 1;
  return [swing, swing];
}

function gasAt(galaxy, inPlane, radius) {
  const { scaleLength, layout } = galaxy;
  const profile = layout.smooth * Math.exp(-radius / scaleLength) + layout.rings.reduce((sum, ring) => sum + ringGasAt(ring, inPlane), 0);
  return profile * (1 + layout.armContrast * armSwingsAt(galaxy, inPlane, radius)[0]);
}

export function oldGalaxyDensity(galaxy, point) {
  const { offset, height, radius } = galaxyFrame(galaxy, point);
  const { layout } = galaxy;
  const armed = layout.oldArmContrast ? 1 + layout.oldArmContrast * armSwingsAt(galaxy, offset, radius)[1] : 1;
  const disk = (1 - galaxy.youngShare) * galaxy.diskLight * exponentialDisk(radius, height, galaxy.scaleLength, galaxy.scaleHeight) * armed;
  return (disk + centreLightAt(galaxy, offset, height, radius)) / OLD_LOCAL_LIGHT;
}

const SLAB_SAFETY = 1.01;

export function youngSlabHalfHeight(galaxy) {
  const thinnest = YOUNG_LOCAL_LIGHT * NEGLIGIBLE_DENSITY * 2 * galaxy.youngScaleHeight;
  return SLAB_SAFETY * galaxy.youngScaleHeight * Math.max(0, Math.log((galaxy.layout.youngPerGas * galaxy.youngShare * galaxy.diskLight) / thinnest));
}

export function youngGalaxyDensity(galaxy, point) {
  const { offset, height, radius } = galaxyFrame(galaxy, point);
  const vertical = Math.exp(-Math.abs(height) / galaxy.youngScaleHeight) / (2 * galaxy.youngScaleHeight);
  if (vertical * galaxy.layout.youngPerGas * galaxy.youngShare * galaxy.diskLight < YOUNG_LOCAL_LIGHT * NEGLIGIBLE_DENSITY) return 0;
  const inPlane = offset.map((value, axis) => value - galaxy.normal[axis] * height);
  const surface = gasAt(galaxy, inPlane, radius) * galaxy.layout.youngPerGas + youngMapAt(galaxy.layout, inPlane);
  return (galaxy.youngShare * galaxy.diskLight * surface * vertical) / YOUNG_LOCAL_LIGHT;
}
