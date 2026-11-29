import { createFullFloatTarget, setUniforms } from './gl.js';
import { PHOTO_BLACK, PHOTO_STRETCH, PHOTO_WHITE, SKY_TO_CANDELAS } from './shaders.js';

const METER_COLUMNS = 32;
const METER_ROWS = 24;
const FRAMES_PER_READING = 6;
const BRIGHT_CELLS_IGNORED = 2;
const WIDEST_RANGE = 200;
const RANGE_FOLLOWING = 0.5;

const FAINT_RESPONSE = PHOTO_STRETCH / Math.asinh(PHOTO_STRETCH);
const STRETCH_SEARCH_STEPS = 40;

function stretchKeepingFaintResponse(range) {
  let low = Math.log(PHOTO_STRETCH / range);
  let high = Math.log(PHOTO_STRETCH * range);
  for (let step = 0; step < STRETCH_SEARCH_STEPS; step++) {
    const middle = 0.5 * (low + high);
    const stretch = Math.exp(middle);
    if (stretch / Math.asinh(stretch * range) < FAINT_RESPONSE) low = middle;
    else high = middle;
  }
  return Math.exp(0.5 * (low + high));
}

const toPhotoRange = (sky) => Math.min(WIDEST_RANGE, Math.max(1, (SKY_TO_CANDELAS * sky - PHOTO_BLACK) / (PHOTO_WHITE - PHOTO_BLACK)));

export function createPhotoMeter(gl, emptyVao, program) {
  const target = createFullFloatTarget(gl, METER_COLUMNS, METER_ROWS);
  const cells = new Float32Array(METER_COLUMNS * METER_ROWS * 4);
  const brightness = new Float32Array(METER_COLUMNS * METER_ROWS);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
  gl.bufferData(gl.PIXEL_PACK_BUFFER, cells.byteLength, gl.STREAM_READ);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  let reading = null;
  let frame = 0;
  let range = 1;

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
    return toPhotoRange(brightestCell());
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
    toneFor(sky, whiteBalance, metering) {
      const wanted = collect();
      if (!metering) range = 1;
      else {
        if (wanted !== null) range = Math.exp(Math.log(range) + RANGE_FOLLOWING * (Math.log(wanted) - Math.log(range)));
        frame = (frame + 1) % FRAMES_PER_READING;
        if (!reading && frame === 0) startReading(sky, whiteBalance);
      }
      return { uPhotoRange: range, uPhotoStretch: range === 1 ? PHOTO_STRETCH : stretchKeepingFaintResponse(range) };
    },
  };
}
