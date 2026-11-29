import { createFullFloatTarget, setUniforms } from './gl.js';
import { armedShape, oldShape, sampleArmMap, SUN_POSITION, youngShape } from './milky-way.js';
import { ARMED_BINS, OLD_BINS, YOUNG_BINS } from './population.js';
import { PHOTO_BLACK, PHOTO_STRETCH, PHOTO_WHITE, SKY_TO_CANDELAS } from './shaders.js';

const METER_COLUMNS = 32;
const METER_ROWS = 24;
const FRAMES_PER_READING = 6;
const BRIGHT_CELLS_IGNORED = 2;
const WIDEST_RANGE = 200;
const RANGE_FOLLOWING = 0.5;
const STRETCH_SEARCH_STEPS = 40;

const DEEPEST_BLACK_SHARE = 1 / 30;
const AWAY_FROM_DISK = [[0, 0, 1], [0, 0, -1]];
const NEAREST_STEP_PC = 5;
const STEP_GROWTH = 0.05;
const FARTHEST_GLOW_PC = 40000;
const CAMERA_MOVE_BEFORE_REMEASURE_PC = 50;

const visualLight = (bins) => bins.reduce((sum, bin) => sum + bin.light[1], 0);
const OLD_LIGHT = visualLight(OLD_BINS);
const ARMED_LIGHT = visualLight(ARMED_BINS);
const YOUNG_LIGHT = visualLight(YOUNG_BINS);

function glowAlong(armMap, camera, direction) {
  let total = 0;
  for (let distance = 0; distance < FARTHEST_GLOW_PC;) {
    const step = Math.max(NEAREST_STEP_PC, STEP_GROWTH * distance);
    const point = camera.map((value, axis) => value + direction[axis] * (distance + 0.5 * step));
    const arms = sampleArmMap(armMap, point[0], point[1]);
    total += (oldShape(point, arms) * OLD_LIGHT + armedShape(point, arms) * ARMED_LIGHT + youngShape(point, arms) * YOUNG_LIGHT) * step;
    distance += step;
  }
  return total;
}

const faintestGlow = (armMap, camera) => Math.min(...AWAY_FROM_DISK.map((direction) => glowAlong(armMap, camera, direction)));

function stretchKeepingFaintResponse(baseStretch, range) {
  const faintResponse = baseStretch / Math.asinh(baseStretch);
  let low = Math.log(baseStretch / range);
  let high = Math.log(baseStretch * range);
  for (let step = 0; step < STRETCH_SEARCH_STEPS; step++) {
    const middle = 0.5 * (low + high);
    const stretch = Math.exp(middle);
    if (stretch / Math.asinh(stretch * range) < faintResponse) low = middle;
    else high = middle;
  }
  return Math.exp(0.5 * (low + high));
}

const KNEE_FOLLOWS_BLACK = 0.25;
const stretchForBlack = (black) => (PHOTO_STRETCH * (PHOTO_WHITE - black) * (PHOTO_BLACK / black) ** KNEE_FOLLOWS_BLACK) / (PHOTO_WHITE - PHOTO_BLACK);

export function createPhotoMeter(gl, emptyVao, program, armMap) {
  const target = createFullFloatTarget(gl, METER_COLUMNS, METER_ROWS);
  const cells = new Float32Array(METER_COLUMNS * METER_ROWS * 4);
  const brightness = new Float32Array(METER_COLUMNS * METER_ROWS);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
  gl.bufferData(gl.PIXEL_PACK_BUFFER, cells.byteLength, gl.STREAM_READ);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  const homeGlow = faintestGlow(armMap, SUN_POSITION);
  let reading = null;
  let frame = 0;
  let range = 1;
  let black = PHOTO_BLACK;
  let blackMeasuredAt = null;

  function blackFor(camera) {
    if (!blackMeasuredAt || Math.hypot(...camera.map((value, axis) => value - blackMeasuredAt[axis])) > CAMERA_MOVE_BEFORE_REMEASURE_PC) {
      black = PHOTO_BLACK * Math.min(1, Math.max(DEEPEST_BLACK_SHARE, faintestGlow(armMap, camera) / homeGlow));
      blackMeasuredAt = [...camera];
    }
    return black;
  }

  function brightestCell() {
    for (let i = 0; i < brightness.length; i++) brightness[i] = cells[i * 4];
    return brightness.sort().at(-1 - BRIGHT_CELLS_IGNORED);
  }

  function collect() {
    if (!reading || gl.getSyncParameter(reading, gl.SYNC_STATUS) !== gl.SIGNALED) return null;
    gl.deleteSync(reading);
    reading = null;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, cells);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    return brightestCell();
  }

  function startReading(sky, whiteBalance) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, METER_COLUMNS, METER_ROWS);
    gl.useProgram(program.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sky);
    gl.uniform1i(program.uniforms.uSky, 0);
    setUniforms(gl, program, { uWhiteBalance: whiteBalance, uCells: [METER_COLUMNS, METER_ROWS] });
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.readPixels(0, 0, METER_COLUMNS, METER_ROWS, gl.RGBA, gl.FLOAT, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    reading = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  }

  return {
    toneFor(sky, whiteBalance, camera, metering) {
      const brightest = collect();
      if (!metering) return { uPhotoBlack: PHOTO_BLACK, uPhotoRange: 1, uPhotoStretch: PHOTO_STRETCH };
      const photoBlack = blackFor(camera);
      if (brightest !== null) {
        const wanted = Math.min(WIDEST_RANGE, Math.max(1, (SKY_TO_CANDELAS * brightest - photoBlack) / (PHOTO_WHITE - photoBlack)));
        range = Math.exp(Math.log(range) + RANGE_FOLLOWING * (Math.log(wanted) - Math.log(range)));
      }
      frame = (frame + 1) % FRAMES_PER_READING;
      if (!reading && frame === 0) startReading(sky, whiteBalance);
      const baseStretch = stretchForBlack(photoBlack);
      return { uPhotoBlack: photoBlack, uPhotoRange: range, uPhotoStretch: range === 1 ? baseStretch : stretchKeepingFaintResponse(baseStretch, range) };
    },
  };
}
