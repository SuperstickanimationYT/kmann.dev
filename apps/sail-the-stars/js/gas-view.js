import { startProgram, createByteTarget, setUniforms } from './gl.js';
import { FARTHEST_SEEN_METRES, FULLSCREEN_VERTEX, GROUND_DETAIL_PERIOD_CELLS, NEAREST_SEEN_METRES } from './shaders.js';

export const GAS_UNITS = { groundDepth: 0, noise: 9, field: 10, craftDepth: 13 };
const STEPS_WHEN_SMALL_SHARE = 2.2;
const NEAREST_CORNER_METRES = 0.5;

export const GAS_PLACING = `
uniform vec2 uBoxCorner;
uniform float uCoarseness;
uniform float uSteps;
uniform vec2 uScreen;
uniform vec2 uTanHalf;
uniform vec3 uOffset;
uniform mat3 uToCamera;
uniform vec2 uPlanes;
uniform sampler2D uGroundDepth;
uniform float uGroundOn;
uniform sampler2D uCraftDepth;
uniform float uCraftOn;
uniform highp sampler3D uNoise;

struct Sight {
  vec3 from;
  vec3 toward;
  float farthest;
  float jitter;
};

Sight sightHere() {
  vec2 pixel = uBoxCorner + gl_FragCoord.xy * uCoarseness;
  vec3 seen = vec3((pixel / uScreen * 2.0 - 1.0) * uTanHalf, 1.0);
  float perDepth = length(seen);
  float farthest = 1e9;
  if (uGroundOn > 0.5) farthest = ${NEAREST_SEEN_METRES} * exp2(texelFetch(uGroundDepth, ivec2(pixel), 0).r * log2(${FARTHEST_SEEN_METRES.toFixed(1)} / ${NEAREST_SEEN_METRES}));
  if (uCraftOn > 0.5) {
    float depth = texelFetch(uCraftDepth, ivec2(gl_FragCoord.xy), 0).r;
    if (depth < 1.0) farthest = min(farthest, uPlanes.x * uPlanes.y / (uPlanes.y - depth * (uPlanes.y - uPlanes.x)));
  }
  float jitter = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
  return Sight(-uOffset * uToCamera, seen * uToCamera / perDepth, farthest * perDepth, jitter);
}

const mat3 OFF_NOISE_GRID = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6);

vec2 swirlsAt(vec3 cells) {
  return textureLod(uNoise, OFF_NOISE_GRID * cells / ${GROUND_DETAIL_PERIOD_CELLS}.0, 0.0).rg;
}

vec2 insideBall(Sight sight, float radius) {
  float middle = -dot(sight.from, sight.toward);
  float halfway = radius * radius - dot(sight.from, sight.from) + middle * middle;
  return halfway < 0.0 ? vec2(0.0, -1.0) : middle + vec2(-1.0, 1.0) * sqrt(halfway);
}

vec3 fireColour(float heat) {
  vec3 warm = mix(vec3(0.55, 0.1, 0.02), vec3(1.0, 0.5, 0.12), smoothstep(0.0, 0.45, heat));
  return mix(warm, vec3(1.0, 0.92, 0.7), smoothstep(0.45, 1.0, heat));
}`;

const LAID_OVER_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uGas;
uniform vec2 uBoxCorner;
uniform float uCoarseness;
uniform vec2 uFilled;
out vec4 outColour;
void main() {
  vec2 texel = clamp((gl_FragCoord.xy - uBoxCorner) / uCoarseness, vec2(0.5), uFilled - 0.5);
  outColour = texture(uGas, texel / vec2(textureSize(uGas, 0)));
}`;

function boxAround(corners, { tanHalf }, width, height) {
  if (corners.some(([, , z]) => z < NEAREST_CORNER_METRES)) return [0, 0, width, height];
  const [across, up] = [[0, width], [1, height]].map(([axis, size]) => {
    const places = corners.map((corner) => (corner[axis] / corner[2] / tanHalf[axis] / 2 + 0.5) * size);
    return [Math.max(0, Math.floor(Math.min(...places)) - 2), Math.min(size, Math.ceil(Math.max(...places)) + 2)];
  });
  return [across[0], up[0], Math.max(0, across[1] - across[0]), Math.max(0, up[1] - up[0])];
}

function sharedBox(first, second) {
  const corner = [0, 1].map((axis) => Math.max(first[axis], second[axis]));
  const size = [0, 1].map((axis) => Math.max(0, Math.min(first[axis] + first[axis + 2], second[axis] + second[axis + 2]) - corner[axis]));
  return [...corner, ...size];
}

export function boxHoldingBoth(first, second) {
  const corner = [0, 1].map((axis) => Math.min(first[axis], second[axis]));
  return [...corner, ...[0, 1].map((axis) => Math.max(first[axis] + first[axis + 2], second[axis] + second[axis + 2]) - corner[axis])];
}

function affordable(boxPixels, { pixels, steps }) {
  const coarseness = Math.max(1, Math.ceil(Math.sqrt(boxPixels / pixels)));
  return { coarseness, steps: Math.round(steps * Math.min(STEPS_WHEN_SMALL_SHARE, (pixels * coarseness * coarseness) / boxPixels)) };
}

export const gasBox = (gases, view, width, height) => gases.map(({ corners }) => boxAround(corners, view, width, height)).reduce(boxHoldingBoth);

export function startGasProgram(gl, fragment) {
  const starting = startProgram(gl, FULLSCREEN_VERTEX, fragment);
  let finished = null;
  return () => (finished ??= starting.finish());
}

export function createGasView(gl, emptyVao, noise) {
  const laidOver = startGasProgram(gl, LAID_OVER_FRAGMENT);
  let target = null;

  function targetFitting(width, height) {
    if (target?.width === width && target.height === height) return target;
    if (target) {
      gl.deleteTexture(target.craftDepth);
      gl.deleteFramebuffer(target.craftFramebuffer);
      target.destroy();
    }
    const craftDepth = gl.createTexture();
    bindTo(GAS_UNITS.craftDepth, gl.TEXTURE_2D, craftDepth);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, width, height);
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.NEAREST);
    const craftFramebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, craftFramebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, craftDepth, 0);
    target = { ...createByteTarget(gl, width, height), craftDepth, craftFramebuffer };
    return target;
  }

  function bindTo(unit, kind, texture) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(kind, texture);
  }

  function draw(gases, { framebuffer, box: whole, width, height, view, planes, groundDepth, drawCraftDepth }) {
    const shown = gases.map((gas) => ({ ...gas, box: sharedBox(whole, boxAround(gas.corners, view, width, height)) })).filter(({ box }) => box[2] > 0 && box[3] > 0);
    if (!shown.length) return;
    gl.disable(gl.DEPTH_TEST);
    const { framebuffer: coarse, texture, craftDepth, craftFramebuffer } = targetFitting(width, height);
    for (const { program: gasProgram, uniforms, field, box, cost } of shown) {
      const [x, y, w, h] = box;
      const { coarseness, steps } = affordable(w * h, cost);
      const filled = [Math.ceil(w / coarseness), Math.ceil(h / coarseness)];
      const program = gasProgram();
      gl.scissor(0, 0, ...filled);
      if (drawCraftDepth) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, craftFramebuffer);
        gl.viewport(...[-x, -y, width, height].map((pixels) => Math.round(pixels / coarseness)));
        gl.enable(gl.DEPTH_TEST);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        drawCraftDepth();
        gl.disable(gl.DEPTH_TEST);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, coarse);
      gl.viewport(0, 0, width, height);
      gl.useProgram(program.program);
      bindTo(GAS_UNITS.noise, gl.TEXTURE_3D, noise);
      if (field) bindTo(GAS_UNITS.field, gl.TEXTURE_3D, field);
      if (drawCraftDepth) bindTo(GAS_UNITS.craftDepth, gl.TEXTURE_2D, craftDepth);
      bindTo(GAS_UNITS.groundDepth, gl.TEXTURE_2D, groundDepth);
      setUniforms(gl, program, {
        uBoxCorner: [x, y],
        uCoarseness: coarseness,
        uSteps: steps,
        uScreen: [width, height],
        uTanHalf: view.tanHalf,
        uPlanes: planes,
        uGroundOn: groundDepth ? 1 : 0,
        uCraftOn: drawCraftDepth ? 1 : 0,
        uGroundDepth: { int: GAS_UNITS.groundDepth },
        uCraftDepth: { int: GAS_UNITS.craftDepth },
        uNoise: { int: GAS_UNITS.noise },
        uField: { int: GAS_UNITS.field },
        ...uniforms,
      });
      gl.bindVertexArray(emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      layOver(texture, { framebuffer, box, coarseness, filled, width, height });
    }
    gl.scissor(...whole);
    gl.enable(gl.DEPTH_TEST);
    bindTo(GAS_UNITS.groundDepth, gl.TEXTURE_2D, groundDepth);
  }

  function layOver(texture, { framebuffer, box, coarseness, filled, width, height }) {
    const program = laidOver();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, width, height);
    gl.scissor(...box);
    gl.useProgram(program.program);
    bindTo(GAS_UNITS.groundDepth, gl.TEXTURE_2D, texture);
    setUniforms(gl, program, { uGas: { int: GAS_UNITS.groundDepth }, uBoxCorner: box.slice(0, 2), uCoarseness: coarseness, uFilled: filled });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND);
  }

  return { draw };
}
