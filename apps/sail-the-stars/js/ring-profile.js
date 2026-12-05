import { loadGreys } from './grey-image.js';

export const RING_PROFILE_LEVELS = 7;
export const RING_LEVEL_SHRINK = 4;
const LAST_CODE = 255;

const depthOfCode = (code, { logLowest, logSpan }) => (code === 0 ? 0 : Math.exp(logLowest + ((code - 1) / (LAST_CODE - 1)) * logSpan));

function coarser(depths) {
  return Float32Array.from({ length: Math.ceil(depths.length / RING_LEVEL_SHRINK) }, (_, k) => {
    const bin = depths.subarray(k * RING_LEVEL_SHRINK, (k + 1) * RING_LEVEL_SHRINK);
    return bin.reduce((sum, depth) => sum + depth, 0) / bin.length;
  });
}

function packedLevels(finest, width) {
  const levels = [finest];
  while (levels.length < RING_PROFILE_LEVELS) levels.push(coarser(levels.at(-1)));
  const rowsOf = (level) => Math.ceil(level.length / width);
  const rows = levels.reduce((sum, level) => sum + rowsOf(level), 0);
  const values = new Float32Array(width * rows);
  const placement = [];
  let row = 0;
  for (const level of levels) {
    values.set(level, row * width);
    placement.push(row, level.length);
    row += rowsOf(level);
  }
  return { values, rows, placement };
}

export async function loadRingProfile(folder) {
  const [shape, image] = await Promise.all([
    fetch(new URL('ring-profile.json', folder)).then((response) => response.json()),
    loadGreys(new URL('ring-profile.webp', folder)),
  ]);
  const finest = Float32Array.from(image.greys.subarray(0, shape.count), (code) => depthOfCode(code, shape));
  return { startKm: shape.startKm, kmPerValue: shape.kmPerValue, width: shape.width, ...packedLevels(finest, shape.width) };
}
