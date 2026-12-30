import { createRandom } from './random.js';

const DISK_SCALE = 3;
const RMAX = DISK_SCALE * 5.4;
const VISIBLE_RADIUS = DISK_SCALE * 4.2;
const DEGREES = Math.PI / 180;

const share = (value) => value / 100;

export const TELESCOPES = {
  hubble: {
    psfSigma: 0.000519, haloRadius: 0.0065, haloFraction: 0.26, wingRadius: 0.009, wingFraction: 0.12,
    spikeLength: 0.0035, spikeWidth: 0.0007, spikeStrength: 0.6, spikeDirections: 2, crossbar: 0,
    seeing: 0.0002, sky: 0.01, noise: 1,
  },
  jwst: {
    psfSigma: 0.0005, haloRadius: 0.0035, haloFraction: 0.1, wingRadius: 0.008, wingFraction: 0.14,
    spikeLength: 0.004, spikeWidth: 0.0007, spikeStrength: 0.9, spikeDirections: 3, crossbar: 0.35,
    seeing: 0.0002, sky: 0.008, noise: 0.8,
  },
  roman: {
    psfSigma: 0.0013, haloRadius: 0.004, haloFraction: 0.07, wingRadius: 0.009, wingFraction: 0.14,
    spikeLength: 0.003, spikeWidth: 0.0008, spikeStrength: 0.5, spikeDirections: 3, crossbar: 0,
    seeing: 0.0009, sky: 0.01, noise: 1,
  },
  ground: {
    psfSigma: 0.0032, haloRadius: 0.012, haloFraction: 0.16, wingRadius: 0.02, wingFraction: 0.06,
    spikeLength: 0, spikeWidth: 0, spikeStrength: 0, spikeDirections: 0, crossbar: 0,
    seeing: 0.0028, sky: 0.03, noise: 1.9,
  },
};

export function whiteBalanceOf(seed) {
  const random = createRandom(seed * 13 + 5);
  const warmth = -0.0146 + 0.045 * random.normal();
  const greenness = 0.007 * random.normal() - 0.004;
  return [Math.exp(warmth), Math.exp(greenness), Math.exp(-warmth)];
}

export function blackLevelOf(seed) {
  const random = createRandom(seed * 17 + 11);
  const level = 0.0168 * Math.exp(0.45 * random.normal());
  const warmth = 0.16 * random.normal();
  const greenness = 0.05 * random.normal();
  return [level * Math.exp(warmth), level * Math.exp(greenness), level * Math.exp(-warmth)];
}

function disorderOf({ seed, young }) {
  const restlessness = 0.3 + 0.7 * createRandom(seed * 19 + 1).next();
  return restlessness * (0.2 + 0.8 * starFormingOf({ young }));
}

export function noiseLevelOf(seed) {
  return Math.exp(0.35 * createRandom(seed * 23 + 9).normal());
}

export function morphologyOf(settings) {
  const barShare = share(settings.bar);
  return {
    uRmax: RMAX,
    uSeed: { uint: settings.seed },
    uArms: settings.arms,
    uPitch: settings.pitch * DEGREES,
    uArmContrast: share(settings.armContrast),
    uFlocculence: share(settings.flocculence),
    uBarLength: barShare > 0.04 ? DISK_SCALE * (0.45 + 0.85 * barShare) : 0,
    uDiskScale: DISK_SCALE,
    uYoung: share(settings.young),
    uGas: share(settings.gas),
    uDust: share(settings.dust),
    uDisorder: disorderOf(settings),
    uArmStart: armStartOf(barShare > 0.04 ? DISK_SCALE * (0.45 + 0.85 * barShare) : 0),
  };
}

export function gasDiscOf(settings) {
  const { uSeed, uArms, uPitch, uBarLength } = morphologyOf(settings);
  const patchy = share(settings.flocculence);
  return {
    uSeed, uArms, uPitch, uBarLength,
    uArmStart: armStartOf(uBarLength),
    uArmForce: 0.07 * share(settings.armContrast) * (1 - 0.8 * patchy),
    uBarForce: 0.12 * share(settings.bar),
    uSelfGravity: 0.00012 + 0.00016 * patchy,
    uBirthRate: 0.008 * (0.2 + share(settings.young)),
  };
}

const armStartOf = (barLength) => Math.max(barLength, 0.3 * DISK_SCALE);
const starFormingOf = ({ young }) => Math.min(1, share(young) / 0.5);

export function resolvedSharesOf({ resolved, young }) {
  const starForming = starFormingOf({ young });
  return { young: 0.9 * share(resolved), old: 0.27 * share(resolved) * (0.2 + 0.8 * starForming) };
}

function bulgeLightOf(bulge) {
  const crowding = 1 + 10 * bulge ** 6;
  return 0.02 + (1.05 * bulge * bulge) / crowding;
}

export function lightingOf(settings) {
  const bulge = share(settings.bulge);
  const barShare = share(settings.bar);
  const thickness = 0.12 + 0.55 * share(settings.thickness);
  const bulgeRadius = 0.35 + 2.4 * bulge;
  const bulgeFlattening = 1 - 0.68 * share(settings.flattening);
  const fieldHeight = (2 * VISIBLE_RADIUS) / (0.15 + 0.95 * share(settings.size));
  return {
    uRmax: RMAX,
    uZmax: Math.min(RMAX, Math.max(14 * thickness, 12 * bulgeRadius * bulgeFlattening)),
    uFieldHeight: fieldHeight,
    uCentre: [(settings.offsetX ?? 0) * fieldHeight, (settings.offsetY ?? 0) * fieldHeight],
    uInclination: settings.inclination * DEGREES,
    uPositionAngle: settings.angle * DEGREES,
    uDiskLight: 0.932 * share(settings.disk),
    uYoungLight: 2.94 * (1 - 0.7 * share(settings.resolved)),
    uAgedShare: 1 - starFormingOf(settings),
    uGasLight: 4,
    uClusterLight: 4,
    uThickness: thickness,
    uDustOpacity: 17,
    uBulgeLight: bulgeLightOf(bulge),
    uBulgeRadius: bulgeRadius,
    uBulgeFlattening: bulgeFlattening,
    uBulgeIndex: 1.4 + 2.6 * bulge,
    uBarLight: barShare > 0.04 ? 1.6 * barShare : 0,
    uBarLength: barShare > 0.04 ? DISK_SCALE * (0.45 + 0.85 * barShare) : 0,
    uNucleusLight: 0.4 * bulge,
    uCoreA: [0, 0],
    uCoreB: [0, 0],
    uFrameTurnA: 0,
    uFrameTurnB: 0,
  };
}

export function projectToFrame(point, settings) {
  const { uInclination, uPositionAngle, uFieldHeight } = lightingOf(settings);
  const [x, y, z] = point;
  const viewY = y * Math.cos(uInclination) + z * Math.sin(uInclination);
  const cosAngle = Math.cos(uPositionAngle);
  const sinAngle = Math.sin(uPositionAngle);
  const screenX = cosAngle * x + sinAngle * viewY;
  const screenY = -sinAngle * x + cosAngle * viewY;
  return [screenX / uFieldHeight + (settings.offsetX ?? 0), screenY / uFieldHeight + (settings.offsetY ?? 0)];
}

export const galaxyExtent = () => ({ diskScale: DISK_SCALE, visibleRadius: VISIBLE_RADIUS });
