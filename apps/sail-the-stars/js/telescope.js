import { CAMERA, ELECTRONS_PER_NANOMAGGY_PER_SQUARE_METRE_OF_OPENING } from './camera.js';
import { DEGREES } from './milky-way.js';
import { dot } from './vectors.js';

const LORRI_OPENING_M = 0.208;
const LORRI_GAIN_ELECTRONS_PER_DN = 21;
const LORRI_READ_NOISE_DN = 1.1;
const LONGEST_FRAME_SECONDS = 10;
const RESOLVED_RADIUS_PIXELS = 2;
export const TELESCOPE_SIGNAL_UNIT_NANOMAGGIES_PER_ARCSEC2 = 1e4;

export const LORRI = {
  name: 'LORRI',
  fieldRadians: 0.291 * DEGREES,
  pixels: 1024,
  electronsPerNanomaggy: ELECTRONS_PER_NANOMAGGY_PER_SQUARE_METRE_OF_OPENING * LORRI_OPENING_M ** 2,
  readNoise: LORRI_READ_NOISE_DN * LORRI_GAIN_ELECTRONS_PER_DN,
  fullWell: 80000,
  dark: CAMERA.dark,
  psfPixels: CAMERA.psfPixels,
};

export const telescopeFrameSeconds = (exposureSeconds) => Math.min(exposureSeconds, LONGEST_FRAME_SECONDS);

export function formatExposure(seconds) {
  if (seconds < 1) return `${Math.round(seconds * 1000)} ms`;
  if (seconds < 60) return `${seconds} s`;
  return `${seconds / 60} min`;
}

const photographable = ({ body }) => body.kind !== 'star' && body.kind !== 'wormhole' && !body.hole && !body.pulsar;
const distanceOf = ({ offsetKm }) => Math.hypot(...offsetKm);
const discRadius = (entry) => Math.asin(Math.min(1, entry.body.radiusKm / distanceOf(entry)));
const reachRadius = (entry) => Math.asin(Math.min(1, (entry.body.rings ? entry.body.ringOuterKm : entry.body.radiusKm) / distanceOf(entry)));
const angleOff = (entry, forward) => Math.acos(Math.min(1, Math.max(-1, dot(entry.offsetKm, forward) / distanceOf(entry))));

export function bodiesInFrame(entries, { basis, tanHalf, pixelAngle }) {
  const halfDiagonal = Math.atan(Math.hypot(...tanHalf));
  const framed = entries.filter((entry) => photographable(entry) && angleOff(entry, basis.forward) < halfDiagonal + reachRadius(entry));
  const resolved = framed.filter((entry) => discRadius(entry) >= RESOLVED_RADIUS_PIXELS * pixelAngle);
  return { resolved, unresolved: framed.filter((entry) => !resolved.includes(entry)) };
}
