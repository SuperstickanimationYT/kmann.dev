import { DEGREES, directionFromEquatorial, fromHeliocentric, velocityFromHeliocentric } from './milky-way.js';
import { bandFluxes, luminosityOf, OLD_BINS, YOUNG_BINS } from './population.js';

export const GALAXIES = [
  {
    name: 'Andromeda Galaxy',
    shortName: 'M31',
    ra: 10.6847, dec: 41.269, kpc: 765,
    absolute: -21.5, colour: 0.92,
    diskShare: 0.7, scaleLength: 5300, scaleHeight: 770, coreSigma: 1000, solarMassesPerYear: 0.28,
    inclination: 77, positionAngle: 38,
    structure: {
      turnsAgainstNormal: true,
      arms: { count: 2, pitchDegrees: 8.9, contrast: 0.7, phaseDegrees: 0 },
      rings: [
        { radius: 5600, width: 800, strength: 0.35 },
        { radius: 11200, width: 1500, strength: 1 },
        { radius: 15100, width: 1500, strength: 0.3 },
      ],
      smoothShareOfMainRing: 0.6,
      dustFaceOnMagnitudes: 0.2,
    },
  },
  {
    name: 'Large Magellanic Cloud',
    shortName: 'LMC',
    ra: 80.894, dec: -69.756, kpc: 49.6,
    absolute: -18.1, colour: 0.5,
    diskShare: 0.75, scaleLength: 1500, scaleHeight: 800, coreSigma: 700, solarMassesPerYear: 0.2,
    inclination: 35, positionAngle: 170,
  },
  {
    name: 'Small Magellanic Cloud',
    shortName: 'SMC',
    ra: 13.187, dec: -72.829, kpc: 62.4,
    absolute: -16.8, colour: 0.45,
    diskShare: 0.5, scaleLength: 900, scaleHeight: 820, coreSigma: 700, solarMassesPerYear: 0.037,
    inclination: 65, positionAngle: 45,
  },
];

const CELESTIAL_POLE = directionFromEquatorial(0, 90);

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normalize = (a) => a.map((value) => value / Math.hypot(...a));

function diskNormal(sightline, inclination, positionAngle) {
  const east = normalize(cross(CELESTIAL_POLE, sightline));
  const north = cross(sightline, east);
  const angle = positionAngle * DEGREES;
  const minorAxis = north.map((n, i) => -Math.sin(angle) * n + Math.cos(angle) * east[i]);
  const tilt = inclination * DEGREES;
  return sightline.map((s, i) => -Math.cos(tilt) * s + Math.sin(tilt) * minorAxis[i]);
}

const sumLight = (bins, band) => bins.reduce((sum, bin) => sum + bin.light[band], 0);
const OLD_LOCAL_LIGHT = sumLight(OLD_BINS, 1);
const YOUNG_LOCAL_LIGHT = sumLight(YOUNG_BINS, 1);
const MILKY_WAY_MODEL_YOUNG_LIGHT = 2.880e8;
const MILKY_WAY_SOLAR_MASSES_PER_YEAR = 1.65;
const YOUNG_LIGHT_PER_SOLAR_MASS_PER_YEAR = MILKY_WAY_MODEL_YOUNG_LIGHT / MILKY_WAY_SOLAR_MASSES_PER_YEAR;
const YOUNG_THICKNESS_SHARE = 0.2;
const DISK_EXTENT_SCALE_LENGTHS = 6;
const CORE_EXTENT_SIGMAS = 4;

const youngShareOfDisk = (solarMassesPerYear, diskLight) => Math.min(1, (solarMassesPerYear * YOUNG_LIGHT_PER_SOLAR_MASS_PER_YEAR) / diskLight);

export const MAX_RINGS = 3;
export const ARM_SHARPNESS = 4;
export const CLUMP_CONTRAST = 1.4;
const AVERAGING_SAMPLES = 720;
const PROFILE_STEPS = 4000;
const DUST_THICKNESS_SHARE = 95 / 300;
const NEGLIGIBLE_DENSITY = 1e-7;
const SMOOTH_STRUCTURE = { turnsAgainstNormal: false, arms: { count: 0, pitchDegrees: 90, contrast: 0, phaseDegrees: 0 }, rings: [], dustFaceOnMagnitudes: 0 };

const armWave = (phase) => (0.5 + 0.5 * Math.cos(phase)) ** ARM_SHARPNESS;
export const ARM_WAVE_MEAN = Array.from({ length: AVERAGING_SAMPLES }, (_, i) => armWave((2 * Math.PI * i) / AVERAGING_SAMPLES)).reduce((sum, value) => sum + value, 0) / AVERAGING_SAMPLES;
const armFactor = (phase, contrast) => 1 + contrast * (armWave(phase) / ARM_WAVE_MEAN - 1);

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

function placeStructure(structure, { normal, scaleLength, scaleHeight, reach }) {
  const spin = normal.map((value) => (structure.turnsAgainstNormal ? -value : value));
  const across = Math.abs(spin[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const axisU = normalize(cross(spin, across));
  const axisV = cross(spin, axisU);
  const smooth = smoothStrengthFor(structure, scaleLength, reach);
  const gasProfile = (radius) => smooth * Math.exp(-radius / scaleLength) + ringProfile(structure.rings, radius);
  const step = reach / PROFILE_STEPS;
  const densest = Math.max(...Array.from({ length: PROFILE_STEPS }, (_, i) => gasProfile((i + 0.5) * step)));
  return {
    axisU,
    axisV,
    armCount: structure.arms.count,
    windingPerLog: 1 / Math.tan(structure.arms.pitchDegrees * DEGREES),
    armContrast: structure.arms.contrast,
    armPhase: structure.arms.phaseDegrees * DEGREES,
    rings: structure.rings,
    smooth,
    youngPerGas: 1 / areaIntegral(gasProfile, reach),
    dustPerGas: structure.dustFaceOnMagnitudes / densest,
    dustScaleHeight: DUST_THICKNESS_SHARE * scaleHeight,
    oldClumpContrast: structure === SMOOTH_STRUCTURE ? CLUMP_CONTRAST : 0,
    finestPc: Math.min(armWidthAt(structure.arms, scaleLength), ...structure.rings.map(({ width }) => width)),
  };
}

export function placeGalaxies(galaxies) {
  return galaxies.map((galaxy) => {
    const sightline = directionFromEquatorial(galaxy.ra, galaxy.dec);
    const luminosity = luminosityOf(galaxy.absolute);
    const diskLight = luminosity * galaxy.diskShare;
    const reach = Math.max(DISK_EXTENT_SCALE_LENGTHS * galaxy.scaleLength, CORE_EXTENT_SIGMAS * galaxy.coreSigma);
    const normal = velocityFromHeliocentric(diskNormal(sightline, galaxy.inclination, galaxy.positionAngle));
    return {
      ...galaxy,
      centre: fromHeliocentric(sightline.map((s) => s * galaxy.kpc * 1000)),
      normal,
      layout: placeStructure(galaxy.structure ?? SMOOTH_STRUCTURE, { normal, scaleLength: galaxy.scaleLength, scaleHeight: galaxy.scaleHeight, reach }),
      diskLight,
      coreLight: luminosity * (1 - galaxy.diskShare),
      youngShare: youngShareOfDisk(galaxy.solarMassesPerYear, diskLight),
      youngScaleHeight: YOUNG_THICKNESS_SHARE * galaxy.scaleHeight,
      reach,
      tint: bandFluxes(galaxy.colour),
    };
  });
}

const exponentialDisk = (radius, height, scaleLength, scaleHeight) =>
  (Math.exp(-radius / scaleLength) / (2 * Math.PI * scaleLength * scaleLength)) * (Math.exp(-Math.abs(height) / scaleHeight) / (2 * scaleHeight));

const gaussianCore = (distance, sigma) => Math.exp(-0.5 * (distance / sigma) ** 2) / ((2 * Math.PI) ** 1.5 * sigma ** 3);

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function galaxyFrame(galaxy, point) {
  const offset = point.map((value, axis) => value - galaxy.centre[axis]);
  const height = dot(offset, galaxy.normal);
  const distance = Math.hypot(...offset);
  return { offset, height, distance, radius: Math.sqrt(Math.max(0, distance * distance - height * height)) };
}

function gasAt({ scaleLength, layout }, radius, azimuth) {
  const profile = layout.smooth * Math.exp(-radius / scaleLength) + ringProfile(layout.rings, radius);
  const phase = layout.armCount * (azimuth + layout.windingPerLog * Math.log(Math.max(radius, 1) / scaleLength) - layout.armPhase);
  return profile * armFactor(phase, layout.armContrast);
}

export function oldGalaxyDensity(galaxy, point) {
  const { height, distance, radius } = galaxyFrame(galaxy, point);
  const disk = (1 - galaxy.youngShare) * galaxy.diskLight * exponentialDisk(radius, height, galaxy.scaleLength, galaxy.scaleHeight);
  return (disk + galaxy.coreLight * gaussianCore(distance, galaxy.coreSigma)) / OLD_LOCAL_LIGHT;
}

export function youngGalaxyDensity(galaxy, point) {
  const { offset, height, radius } = galaxyFrame(galaxy, point);
  const vertical = Math.exp(-Math.abs(height) / galaxy.youngScaleHeight) / (2 * galaxy.youngScaleHeight);
  if (vertical * galaxy.layout.youngPerGas * galaxy.youngShare * galaxy.diskLight < YOUNG_LOCAL_LIGHT * NEGLIGIBLE_DENSITY) return 0;
  const azimuth = Math.atan2(dot(offset, galaxy.layout.axisV), dot(offset, galaxy.layout.axisU));
  const surface = gasAt(galaxy, radius, azimuth) * galaxy.layout.youngPerGas;
  return (galaxy.youngShare * galaxy.diskLight * surface * vertical) / YOUNG_LOCAL_LIGHT;
}
