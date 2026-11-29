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

export function placeGalaxies(galaxies) {
  return galaxies.map((galaxy) => {
    const sightline = directionFromEquatorial(galaxy.ra, galaxy.dec);
    const luminosity = luminosityOf(galaxy.absolute);
    const diskLight = luminosity * galaxy.diskShare;
    const reach = Math.max(DISK_EXTENT_SCALE_LENGTHS * galaxy.scaleLength, CORE_EXTENT_SIGMAS * galaxy.coreSigma);
    return {
      ...galaxy,
      centre: fromHeliocentric(sightline.map((s) => s * galaxy.kpc * 1000)),
      normal: velocityFromHeliocentric(diskNormal(sightline, galaxy.inclination, galaxy.positionAngle)),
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

function galaxyFrame(galaxy, point) {
  const offset = point.map((value, axis) => value - galaxy.centre[axis]);
  const height = offset[0] * galaxy.normal[0] + offset[1] * galaxy.normal[1] + offset[2] * galaxy.normal[2];
  const distance = Math.hypot(...offset);
  return { height, distance, radius: Math.sqrt(Math.max(0, distance * distance - height * height)) };
}

export function oldGalaxyDensity(galaxy, point) {
  const { height, distance, radius } = galaxyFrame(galaxy, point);
  const disk = (1 - galaxy.youngShare) * galaxy.diskLight * exponentialDisk(radius, height, galaxy.scaleLength, galaxy.scaleHeight);
  return (disk + galaxy.coreLight * gaussianCore(distance, galaxy.coreSigma)) / OLD_LOCAL_LIGHT;
}

export function youngGalaxyDensity(galaxy, point) {
  const { height, radius } = galaxyFrame(galaxy, point);
  return (galaxy.youngShare * galaxy.diskLight * exponentialDisk(radius, height, galaxy.scaleLength, galaxy.youngScaleHeight)) / YOUNG_LOCAL_LIGHT;
}
