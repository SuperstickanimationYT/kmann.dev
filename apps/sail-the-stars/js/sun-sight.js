import { createTarget, setUniforms, withStencil } from './gl.js';
import { cross, dot, normalize, scale } from './vectors.js';

const SIGHT_PIXELS = 8;
const HALVINGS_TO_ONE_PIXEL = Math.log2(SIGHT_PIXELS);
const SQUARE_AS_LARGE_AS_DISC = Math.sqrt(Math.PI) / 2;
const NOTHING_HIDES = [0, 0, 0, 0];
const ALL_HIDDEN = [0, 0, 0, 1];

export const SUN_SIGHT = `
uniform sampler2D uSunSight;

float sunShareInSight() {
  return 1.0 - textureLod(uSunSight, vec2(0.5), ${HALVINGS_TO_ONE_PIXEL}.0).a;
}`;

export const CLEAR_SIGHT_FRAGMENT = `#version 300 es
precision highp float;
layout(location = 0) out vec4 outColour;
layout(location = 1) out vec4 outCloudDepth;
void main() {
  outColour = vec4(0.0);
  outCloudDepth = vec4(0.0);
}`;

export const nearestStar = (bodies) => bodies?.find(({ body }) => body.kind === 'star') ?? null;

export function sunDiscSeen({ body, offsetKm }) {
  const distance = Math.hypot(...offsetKm);
  return { toward: scale(offsetKm, 1 / distance), radius: Math.tan(Math.asin(Math.min(0.99, body.radiusKm / distance))) };
}

export function mayHideSun({ toward, radius }, offset, reach) {
  const along = dot(offset, toward);
  if (along < -reach) return false;
  return Math.sqrt(Math.max(0, dot(offset, offset) - along * along)) < reach + radius * Math.max(0, along + reach);
}

function aimedAt({ toward, radius }, view) {
  const right = normalize(cross(toward, Math.abs(toward[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  const halfWidth = SQUARE_AS_LARGE_AS_DISC * radius;
  return { ...view, basis: { right, up: cross(right, toward), forward: toward }, tanHalf: [halfWidth, halfWidth] };
}

export function createSunSight(gl, { outputs }) {
  const target = withStencil(gl, createTarget(gl, SIGHT_PIXELS, SIGHT_PIXELS, outputs));
  const [texture] = target.textures;
  const allOutputs = target.textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i);
  let clear = false;

  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
  leaveClear();

  function averageOver() {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  function leaveClear() {
    if (clear) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.clearBufferfv(gl.COLOR, 0, NOTHING_HIDES);
    averageOver();
    clear = true;
  }

  function look({ star, view, drawSolids, drawVeils }) {
    const aim = aimedAt(sunDiscSeen(star), view);
    clear = false;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, SIGHT_PIXELS, SIGHT_PIXELS);
    gl.clearBufferfv(gl.COLOR, 0, ALL_HIDDEN);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.drawBuffers([gl.NONE]);
    drawSolids(aim);
    gl.drawBuffers(allOutputs);
    drawVeils(aim);
    averageOver();
  }

  function bind(program, unit) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.activeTexture(gl.TEXTURE0);
    setUniforms(gl, program, { uSunSight: { int: unit } });
  }

  return { look, leaveClear, bind };
}
