import { compileVariantForTarget, createByteTarget, setUniforms, startProgram } from './gl.js';
import { FARTHEST_SEEN_METRES, FULLSCREEN_VERTEX, GROUND_DETAIL_PERIOD_CELLS, NEAREST_SEEN_METRES } from './shaders.js';

export const GAS_UNITS = { groundDepth: 0, noise: 9, field: 10, veil: 11, craftDepth: 13 };
const STEPS_WHEN_SMALL_SHARE = 2.2;
const NEAREST_CORNER_METRES = 0.5;

export const GROUND_SEEN = `
uniform sampler2D uGroundDepth;

float groundMetresAt(vec2 pixel) {
  return ${NEAREST_SEEN_METRES} * exp2(texelFetch(uGroundDepth, ivec2(pixel), 0).r * log2(${FARTHEST_SEEN_METRES.toFixed(1)} / ${NEAREST_SEEN_METRES}));
}`;

export const HIDING = `
${GROUND_SEEN}
uniform vec2 uPlanes;
uniform float uGroundOn;
uniform sampler2D uCraftDepth;
uniform float uCraftOn;
uniform highp sampler2D uVeil;
uniform float uVeilOn;
uniform vec2 uVeilCorner;
uniform float uVeilCoarseness;
uniform vec2 uVeilFilled;

float hiddenBeyond(vec2 pixel) {
  float farthest = 1e9;
  if (uGroundOn > 0.5) farthest = groundMetresAt(pixel);
  if (uCraftOn > 0.5) {
    float depth = texelFetch(uCraftDepth, ivec2(pixel), 0).r;
    if (depth < 1.0) farthest = min(farthest, uPlanes.x * uPlanes.y / (uPlanes.y - depth * (uPlanes.y - uPlanes.x)));
  }
  vec2 inVeil = (pixel - uVeilCorner) / uVeilCoarseness;
  if (uVeilOn > 0.5 && all(greaterThanEqual(inVeil, vec2(0.0))) && all(lessThan(inVeil, uVeilFilled))) farthest = min(farthest, texelFetch(uVeil, ivec2(inVeil), 0).r);
  return farthest;
}`;

export const GAS_PLACING = `
${HIDING}
uniform vec2 uBoxCorner;
uniform float uCoarseness;
uniform float uSteps;
uniform vec2 uScreen;
uniform vec2 uTanHalf;
uniform vec3 uOffset;
uniform mat3 uToCamera;
uniform highp sampler3D uNoise;

struct Sight {
  vec3 from;
  vec3 toward;
  float farthest;
  float perDepth;
  float jitter;
};

Sight sightHere() {
  vec2 pixel = uBoxCorner + gl_FragCoord.xy * uCoarseness;
  vec3 seen = vec3((pixel / uScreen * 2.0 - 1.0) * uTanHalf, 1.0);
  float perDepth = length(seen);
  float jitter = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
  return Sight(-uOffset * uToCamera, seen * uToCamera / perDepth, hiddenBeyond(pixel) * perDepth, perDepth, jitter);
}

const mat3 OFF_NOISE_GRID = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6);

vec2 swirlsAt(vec3 cells) {
  return textureLod(uNoise, OFF_NOISE_GRID * cells / ${GROUND_DETAIL_PERIOD_CELLS}.0, 0.0).rg;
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
uniform sampler2D uClearToGas;
uniform float uCloudsBefore;
uniform sampler2D uCraftDepth;
uniform float uCraftOn;
uniform sampler2D uGroundDepth;
uniform float uGroundOn;
uniform vec2 uGasDepths;
in vec2 vUv;
out vec4 outColour;
const float KEPT_TO_SAME_DEPTH = 12.0;

bool onSolid(vec2 pixel) {
  return texelFetch(uCraftDepth, ivec2(pixel), 0).r < 1.0;
}

vec4 besideSameSolid(vec2 texel, vec4 blended) {
  vec2 lowest = floor(texel - 0.5);
  vec2 across = texel - 0.5 - lowest;
  bool here = onSolid(gl_FragCoord.xy);
  vec4 total = vec4(0.0);
  float weights = 0.0;
  bool mixed = false;
  for (int k = 0; k < 4; k++) {
    vec2 toward = vec2(k & 1, k >> 1);
    vec2 place = clamp(lowest + toward, vec2(0.0), uFilled - 1.0);
    if (onSolid(uBoxCorner + (place + 0.5) * uCoarseness) != here) {
      mixed = true;
      continue;
    }
    vec2 share = mix(1.0 - across, across, toward);
    float weight = share.x * share.y + 1e-3;
    total += weight * texelFetch(uGas, ivec2(place), 0);
    weights += weight;
  }
  return mixed && weights > 0.0 ? total / weights : blended;
}

float shareOfGasInFront(vec2 pixel) {
  return clamp((texelFetch(uGroundDepth, ivec2(pixel), 0).r - uGasDepths.x) / (uGasDepths.y - uGasDepths.x), 0.0, 1.0);
}

vec4 smoothingShares(float across) {
  float left = 1.0 - across;
  vec2 inner = vec2(4.0 - 6.0 * across * across + 3.0 * across * across * across, 4.0 - 6.0 * left * left + 3.0 * left * left * left);
  return vec4(left * left * left, inner, across * across * across) / 6.0;
}

vec4 smoothed(vec2 lowest, vec4 columns, vec4 rows) {
  vec4 places = vec4(lowest - 0.5 + vec2(columns.y, rows.y) / vec2(columns.x + columns.y, rows.x + rows.y), lowest + 1.5 + vec2(columns.w, rows.w) / vec2(columns.z + columns.w, rows.z + rows.w));
  places = clamp(places, vec4(0.5), uFilled.xyxy - 0.5) / vec2(textureSize(uGas, 0)).xyxy;
  float left = columns.x + columns.y;
  return mix(mix(texture(uGas, places.zw), texture(uGas, places.xw), left), mix(texture(uGas, places.zy), texture(uGas, places.xy), left), rows.x + rows.y);
}

bool clearOfGround(vec2 lowest) {
  float nearest = 1.0;
  for (int k = 0; k < 8; k++) {
    vec2 corner = vec2(k & 1, (k >> 1) & 1);
    nearest = min(nearest, shareOfGasInFront(uBoxCorner + (clamp(lowest + (k < 4 ? corner : 3.0 * corner - 1.0), vec2(0.0), uFilled - 1.0) + 0.5) * uCoarseness));
  }
  return nearest >= 1.0;
}

vec4 besideSameGround(vec2 texel) {
  float here = shareOfGasInFront(gl_FragCoord.xy);
  if (here <= 0.0) return vec4(0.0);
  vec2 lowest = floor(texel - 0.5);
  vec2 across = texel - 0.5 - lowest;
  vec4 columns = smoothingShares(across.x);
  vec4 rows = smoothingShares(across.y);
  vec4 everywhere = smoothed(lowest, columns, rows);
  if (everywhere.a <= 0.0 || (here >= 1.0 && clearOfGround(lowest))) return everywhere;
  vec4 total = vec4(0.0);
  float weights = 0.0;
  for (int k = 0; k < 16; k++) {
    ivec2 toward = ivec2(k & 3, k >> 2);
    vec2 place = clamp(lowest + vec2(toward) - 1.0, vec2(0.0), uFilled - 1.0);
    float apart = abs(shareOfGasInFront(uBoxCorner + (place + 0.5) * uCoarseness) - here);
    float weight = columns[toward.x] * rows[toward.y] * exp(-KEPT_TO_SAME_DEPTH * apart) + 1e-9;
    total += weight * texelFetch(uGas, ivec2(place), 0);
    weights += weight;
  }
  return total / weights;
}

void main() {
  vec2 texel = clamp((gl_FragCoord.xy - uBoxCorner) / uCoarseness, vec2(0.5), uFilled - 0.5);
  vec4 gas = texture(uGas, texel / vec2(textureSize(uGas, 0)));
  if (uCraftOn > 0.5) gas = besideSameSolid(texel, gas);
  else if (uGroundOn > 0.5) gas = besideSameGround(texel);
  outColour = gas * mix(1.0, texture(uClearToGas, vUv).r, uCloudsBefore);
}`;

function boxAround(corners, { tanHalf }, width, height) {
  if (corners.some(([, , z]) => z < NEAREST_CORNER_METRES)) return [0, 0, width, height];
  const [across, up] = [[0, width], [1, height]].map(([axis, size]) => {
    const places = corners.map((corner) => (corner[axis] / corner[2] / tanHalf[axis] / 2 + 0.5) * size);
    return [Math.max(0, Math.floor(Math.min(...places)) - 2), Math.min(size, Math.ceil(Math.max(...places)) + 2)];
  });
  return [across[0], up[0], Math.max(0, across[1] - across[0]), Math.max(0, up[1] - up[0])];
}

const groundDepthAt = (metres) => Math.max(0, Math.log2(metres / NEAREST_SEEN_METRES) / Math.log2(FARTHEST_SEEN_METRES / NEAREST_SEEN_METRES));

function depthsSpanned(corners) {
  const metres = corners.map(([, , z]) => Math.max(NEAREST_SEEN_METRES, z));
  return [Math.min(...metres), Math.max(...metres)].map(groundDepthAt);
}

const boxHolding = (boxes) => {
  const corner = [0, 1].map((axis) => Math.min(...boxes.map((box) => box[axis])));
  return [...corner, ...[0, 1].map((axis) => Math.max(...boxes.map((box) => box[axis] + box[axis + 2])) - corner[axis])];
};

function affordable(boxPixels, { pixels, steps }) {
  const coarseness = Math.max(1, Math.ceil(Math.sqrt(boxPixels / pixels)));
  return { coarseness, steps: Math.round(steps * Math.min(STEPS_WHEN_SMALL_SHARE, (pixels * coarseness * coarseness) / boxPixels)) };
}

export function gasProgram(gl, fragment, { vertex = FULLSCREEN_VERTEX, veils = false } = {}) {
  let starting = null;
  let finished = null;
  const start = () => (starting ??= startProgram(gl, vertex, fragment));
  return { veils, start, finish: () => (finished ??= start().finish()), waiting: () => !finished, ready: () => !finished && start().ready() };
}

export function createGasView(gl, emptyVao, noise) {
  const laidOver = gasProgram(gl, LAID_OVER_FRAGMENT);
  let target = null;

  function bindTo(unit, texture, kind = gl.TEXTURE_2D) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(kind, texture);
  }

  function pointwiseTexture(format, width, height) {
    const texture = gl.createTexture();
    bindTo(GAS_UNITS.craftDepth, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.NEAREST);
    return texture;
  }

  function framebufferWith(attachments) {
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    for (const [point, texture] of attachments) gl.framebufferTexture2D(gl.FRAMEBUFFER, point, gl.TEXTURE_2D, texture, 0);
    return framebuffer;
  }

  function createTarget(width, height) {
    const colour = createByteTarget(gl, width, height);
    const craftDepth = pointwiseTexture(gl.DEPTH_COMPONENT24, width, height);
    const craftFramebuffer = framebufferWith([[gl.DEPTH_ATTACHMENT, craftDepth]]);
    const veil = pointwiseTexture(gl.R32F, width, height);
    const veiling = framebufferWith([[gl.COLOR_ATTACHMENT0, colour.texture], [gl.COLOR_ATTACHMENT1, veil]]);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    const destroy = () => {
      [craftDepth, veil].forEach((texture) => gl.deleteTexture(texture));
      [craftFramebuffer, veiling].forEach((framebuffer) => gl.deleteFramebuffer(framebuffer));
      colour.destroy();
    };
    return { ...colour, craftDepth, craftFramebuffer, veil, veiling, destroy };
  }

  function targetFitting(width, height) {
    if (target?.width === width && target.height === height) return target;
    target?.destroy();
    target = createTarget(width, height);
    return target;
  }

  function prepare(programs) {
    const waiting = [laidOver, ...programs].filter((program) => program.waiting());
    waiting.forEach((program) => program.start());
    const next = waiting.find((program) => program.ready());
    if (!next) return;
    const trial = createTarget(1, 1);
    Object.values(GAS_UNITS).forEach((unit) => bindTo(unit, null));
    compileVariantForTarget(gl, next.finish(), { framebuffer: next.veils ? trial.veiling : trial.framebuffer, destroy: trial.destroy }, emptyVao);
  }

  function drawSolidDepth(solids, { craftFramebuffer }, box, planes) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, craftFramebuffer);
    gl.scissor(...box);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    for (const drawDepth of solids) drawDepth(planes);
    gl.disable(gl.DEPTH_TEST);
  }

  function hidingUniforms({ craftDepth, veil }, { planes, groundDepth, solids }, veiled) {
    bindTo(GAS_UNITS.craftDepth, craftDepth);
    bindTo(GAS_UNITS.groundDepth, groundDepth);
    bindTo(GAS_UNITS.veil, veiled ? veil : null);
    return {
      uPlanes: planes,
      uGroundOn: groundDepth ? 1 : 0,
      uCraftOn: solids.length ? 1 : 0,
      uVeilOn: veiled ? 1 : 0,
      uVeilCorner: veiled?.box.slice(0, 2) ?? [0, 0],
      uVeilCoarseness: veiled?.coarseness ?? 1,
      uVeilFilled: veiled?.filled ?? [0, 0],
      uGroundDepth: { int: GAS_UNITS.groundDepth },
      uCraftDepth: { int: GAS_UNITS.craftDepth },
      uVeil: { int: GAS_UNITS.veil },
    };
  }

  function draw({ fireballs, flames, drawSparks }, scene) {
    const { view, width, height, solids, planes, drawInto, cloudsBefore } = scene;
    const shown = [fireballs, ...flames].filter(Boolean).map((gas) => ({ ...gas, box: boxAround(gas.corners, view, width, height) })).filter(({ box }) => box[2] > 0 && box[3] > 0);
    if (!shown.length) return;
    const fitted = targetFitting(width, height);
    gl.enable(gl.SCISSOR_TEST);
    gl.viewport(0, 0, width, height);
    if (solids.length) drawSolidDepth(solids, fitted, boxHolding(shown.map(({ box }) => box)), planes);
    let veiled = null;
    for (const gas of shown) {
      const { program: made, uniforms, field, box, cost, laidOverWith } = gas;
      const { veils } = made;
      const clearToGas = cloudsBefore(gas);
      const { coarseness, steps } = affordable(box[2] * box[3], cost);
      const filled = [Math.ceil(box[2] / coarseness), Math.ceil(box[3] / coarseness)];
      const program = made.finish();
      gl.bindFramebuffer(gl.FRAMEBUFFER, veils ? fitted.veiling : fitted.framebuffer);
      gl.viewport(0, 0, width, height);
      gl.scissor(0, 0, ...filled);
      gl.useProgram(program.program);
      bindTo(GAS_UNITS.noise, noise, gl.TEXTURE_3D);
      if (field) bindTo(GAS_UNITS.field, field, gl.TEXTURE_3D);
      setUniforms(gl, program, {
        uBoxCorner: box.slice(0, 2),
        uCoarseness: coarseness,
        uSteps: steps,
        uScreen: [width, height],
        uTanHalf: view.tanHalf,
        uNoise: { int: GAS_UNITS.noise },
        uField: { int: GAS_UNITS.field },
        ...hidingUniforms(fitted, scene, veiled),
        ...uniforms,
      });
      gl.bindVertexArray(emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      layOver(fitted, { overlay: made.laidOver ?? laidOver, overlayUniforms: uniforms, craftOn: solids.length && coarseness > 1, groundDepth: coarseness > 1 ? scene.groundDepth : null, depths: depthsSpanned(gas.corners), drawInto, box, coarseness, filled, clearToGas, ...laidOverWith });
      if (veils) {
        veiled = { box, coarseness, filled };
        gl.scissor(0, 0, width, height);
        drawSparks(hidingUniforms(fitted, scene, veiled));
      }
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.activeTexture(gl.TEXTURE0);
  }

  function layOver({ texture, craftDepth }, { craftOn, groundDepth, depths, drawInto, box, coarseness, filled, clearToGas, overlay, overlayUniforms }) {
    const program = overlay.finish();
    gl.bindFramebuffer(gl.FRAMEBUFFER, drawInto);
    gl.scissor(...box);
    gl.useProgram(program.program);
    bindTo(GAS_UNITS.groundDepth, texture);
    bindTo(GAS_UNITS.veil, clearToGas);
    bindTo(GAS_UNITS.craftDepth, craftDepth);
    bindTo(GAS_UNITS.field, groundDepth);
    setUniforms(gl, program, { uGas: { int: GAS_UNITS.groundDepth }, uGroundDepth: { int: GAS_UNITS.field }, uGroundOn: groundDepth ? 1 : 0, uGasDepths: depths, uClearToGas: { int: GAS_UNITS.veil }, uCraftDepth: { int: GAS_UNITS.craftDepth }, uCraftOn: craftOn ? 1 : 0, uCloudsBefore: clearToGas ? 1 : 0, uBoxCorner: box.slice(0, 2), uCoarseness: coarseness, uFilled: filled, ...overlayUniforms });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND);
  }

  return { draw, prepare, readyToLayOver: () => !laidOver.waiting() };
}
