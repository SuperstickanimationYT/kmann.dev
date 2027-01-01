import { lattice } from './terrain.js';

export const LATTICE_PERIOD = 64;
export const DETAIL_PERSISTENCE = 0.42;
export const DETAIL_FREQUENCY = 2.03;
export const DETAIL_SHIFT = [7.1, 2.9, 5.3];
const LATTICE_ORIGIN = 4096;

const nearestToZero = (index) => (index < LATTICE_PERIOD / 2 ? index : index - LATTICE_PERIOD) + LATTICE_ORIGIN;

function latticeByte(_, index) {
  const x = nearestToZero(index % LATTICE_PERIOD);
  const y = nearestToZero(Math.floor(index / LATTICE_PERIOD) % LATTICE_PERIOD);
  const z = nearestToZero(Math.floor(index / LATTICE_PERIOD ** 2));
  return Math.floor(255 * lattice(x, y, z, 0) + 0.5);
}

export const latticeBytes = () => new Uint8Array(LATTICE_PERIOD ** 3).map(latticeByte);

let bytes = null;
const wrapped = (value) => ((value % LATTICE_PERIOD) + LATTICE_PERIOD) % LATTICE_PERIOD;
const mix = (a, b, t) => a + (b - a) * t;

function smoothNoise(point) {
  const cell = point.map(Math.floor);
  const [x, y, z] = point.map((value, axis) => value - cell[axis]).map((f) => f * f * (3 - 2 * f));
  const at = (i, j, k) => bytes[(wrapped(cell[2] + k) * LATTICE_PERIOD + wrapped(cell[1] + j)) * LATTICE_PERIOD + wrapped(cell[0] + i)];
  const row = (j, k) => mix(at(0, j, k), at(1, j, k), x);
  return mix(mix(row(0, 0), row(1, 0), y), mix(row(0, 1), row(1, 1), y), z) / 255;
}

export function detailNoise(point, octaves) {
  bytes ??= latticeBytes();
  let [at, amplitude, total] = [point, 0.5, 0];
  for (let octave = 0; octave < octaves; octave++) {
    total += amplitude * (smoothNoise(at) - 0.5);
    at = at.map((value, axis) => value * DETAIL_FREQUENCY + DETAIL_SHIFT[axis]);
    amplitude *= DETAIL_PERSISTENCE;
  }
  return total;
}
