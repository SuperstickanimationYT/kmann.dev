import { NEARER_DEPTH, SEEN_FROM_CAMERA } from './car-shaders.js';
import { setUniforms, startProgram } from './gl.js';
import { RUNWAY, SITE_UP } from './launch-site.js';
import { PATTERN, SITE_ATTRIBUTES, SITE_FLOATS } from './launch-site-model.js';
import { GROUND_SURFACE, SHADOW_FRAGMENT } from './shaders.js';

const LYING_NEARER_PIXELS = 2;
const RUNWAY_METRES = Math.hypot(RUNWAY.to[0] - RUNWAY.from[0], RUNWAY.to[1] - RUNWAY.from[1]);

const SITE_VERTEX = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aPlace;
layout(location = 3) in vec4 aLook;
${SEEN_FROM_CAMERA}
uniform vec3 uSiteFromCamera;
uniform vec3 uSiteUp;
uniform float uLying;
uniform float uPixelAngle;
out vec3 vFromCamera;
out float vAhead;
out vec3 vNormal;
out vec2 vPlace;
flat out vec4 vLook;
out float vShareOfWidth;

const float NARROWEST_HALF_PIXELS = 0.7;

void main() {
  vFromCamera = uSiteFromCamera + aPosition;
  vNormal = aNormal;
  vShareOfWidth = 1.0;
  if (uLying > 0.5) {
    float halfWidth = abs(aPlace.x);
    float shownHalfWidth = max(halfWidth, NARROWEST_HALF_PIXELS * uPixelAngle * length(vFromCamera));
    vFromCamera += aNormal * sign(aPlace.x) * (shownHalfWidth - halfWidth);
    vShareOfWidth = halfWidth / shownHalfWidth;
    vNormal = uSiteUp;
  }
  vec3 seen = seenFrom(vFromCamera);
  vAhead = seen.z;
  vPlace = aPlace;
  vLook = aLook;
  gl_Position = onScreen(seen);
}`;

const SITE_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
${GROUND_SURFACE}
${NEARER_DEPTH}
in vec3 vFromCamera;
in float vAhead;
in vec3 vNormal;
in vec2 vPlace;
flat in vec4 vLook;
in float vShareOfWidth;
layout(location = 0) out uvec4 outSurface;

const float SEEN_FROM_BEHIND = 0.1;
const float PAINT = 1.5;
const float NARROWEST_SHARE_SEEN = 0.15;
const float GROUND_AROUND_SHADE = 0.3;
const float FLOODLIT_METRES = 160.0;
const float SHADE_STEP = 0.1;
const float LIT_STEP = 1.0 / 15.0;
const float FINEST_GRAIN_METRES = 0.06;
const float SLAB_METRES = 6.0;
const float RIB_METRES = 9.0;
const float LOUVRE_METRES = 3.5;
const float OPENING_METRES = 4.3;
const float RUNWAY_HALF_WIDTH = ${RUNWAY.halfWidth.toFixed(1)};
const float RUNWAY_METRES = ${RUNWAY_METRES.toFixed(1)};

float covered(float fromMiddle, float halfWidth, float blur) {
  return clamp((min(fromMiddle + 0.5 * blur, halfWidth) - max(fromMiddle - 0.5 * blur, -halfWidth)) / blur, 0.0, 1.0);
}

float repeated(float at, float every, float halfWidth, float blur) {
  float sharp = covered(mod(at + 0.5 * every, every) - 0.5 * every, halfWidth, min(blur, every));
  return mix(sharp, 2.0 * halfWidth / every, smoothstep(0.4 * every, every, blur));
}

float between(float at, float from, float to, float blur) {
  return covered(at - 0.5 * (from + to), 0.5 * (to - from), blur);
}

float scattered(vec2 cell) {
  uvec2 at = uvec2(ivec2(cell));
  uint mixed = (at.x * 1597334677u) ^ (at.y * 3812015801u);
  mixed = (mixed ^ (mixed >> 15)) * 2246822519u;
  return float((mixed ^ (mixed >> 13)) >> 8) / 16777215.0;
}

float smoothed(vec2 at) {
  vec2 cell = floor(at);
  vec2 f = fract(at);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(scattered(cell), scattered(cell + vec2(1.0, 0.0)), f.x), mix(scattered(cell + vec2(0.0, 1.0)), scattered(cell + 1.0), f.x), f.y);
}

float runwayPaint(vec2 place, vec2 blur) {
  float across = abs(place.x);
  float fromEnd = min(place.y, RUNWAY_METRES - place.y);
  float centre = covered(place.x, 0.45, blur.x) * (1.0 - repeated(place.y, 61.0, 12.2, blur.y)) * step(70.0, fromEnd);
  float edges = covered(across - RUNWAY_HALF_WIDTH + 1.5, 0.45, blur.x);
  float threshold = between(fromEnd, 6.0, 51.7, blur.y) * between(across, 1.75, 43.0, blur.x) * repeated(across, 3.5, 0.88, blur.x);
  float aiming = between(fromEnd, 311.0, 356.7, blur.y) * between(across, 11.0, 20.1, blur.x);
  float touchdown = 0.0;
  for (int k = 1; k < 7; k++) {
    float bars = k == 1 ? 3.0 : k < 5 ? 2.0 : 1.0;
    touchdown += k == 2 ? 0.0 : between(fromEnd, 152.4 * float(k), 152.4 * float(k) + 22.9, blur.y) * between(across, 11.0, 11.0 + 3.3 * bars, blur.x) * repeated(across - 11.9, 3.3, 0.9, blur.x);
  }
  return min(centre + edges + threshold + aiming + touchdown, 1.0);
}

void main() {
  if (vShareOfWidth < NARROWEST_SHARE_SEEN) discard;
  gl_FragDepth = nearerDepth(vAhead);
  float distance = length(vFromCamera);
  vec3 normal = normalize(vNormal);
  if (dot(normal, vFromCamera) > SEEN_FROM_BEHIND * distance) normal = -normal;
  uint palette = uint(vLook.x + 0.5);
  float shade = vLook.y;
  int pattern = int(vLook.z + 0.5);
  float glass = 0.0;
  float lit = vLook.w;
  vec2 blur = max(fwidth(vPlace), vec2(1e-3));
  float coarsest = max(blur.x, blur.y);
  if (pattern == ${PATTERN.slabs}) {
    float joints = max(repeated(vPlace.x, SLAB_METRES, 0.06, blur.x), repeated(vPlace.y, SLAB_METRES, 0.06, blur.y));
    float unalike = (scattered(floor(vPlace / SLAB_METRES + 0.5)) - 0.5) * (1.0 - smoothstep(0.3, 1.0, coarsest / SLAB_METRES));
    shade *= (1.0 + 0.07 * unalike) * (1.0 - 0.35 * joints);
  } else if (pattern == ${PATTERN.siding}) {
    lit *= mix(1.1, 0.45, clamp(vPlace.y / FLOODLIT_METRES, 0.0, 1.0));
    shade *= 1.0 - 0.18 * repeated(vPlace.x, RIB_METRES, 1.2, blur.x) - 0.08 * repeated(vPlace.y, 0.5 * RIB_METRES, 0.15, blur.y);
  } else if (pattern == ${PATTERN.louvres}) {
    shade *= 1.0 - 0.45 * repeated(vPlace.y, LOUVRE_METRES, 0.35, blur.y);
  } else if (pattern == ${PATTERN.runway}) {
    float joints = max(repeated(vPlace.x, 7.6, 0.08, blur.x), repeated(vPlace.y, 15.0, 0.08, blur.y));
    float rubber = covered(vPlace.x, 14.0, max(blur.x, 9.0)) * smoothstep(150.0, 500.0, min(vPlace.y, RUNWAY_METRES - vPlace.y));
    shade = mix(shade * (1.0 - 0.3 * joints) * (1.0 - 0.2 * rubber), PAINT, runwayPaint(vPlace, blur));
  } else if (pattern == ${PATTERN.deck}) {
    vec2 fromMount = vPlace - vec2(0.0, 2.0);
    float away = length(fromMount);
    shade *= 1.0 - 0.4 * max(repeated(vPlace.x, 2.0, 0.05, blur.x), repeated(vPlace.y, 2.0, 0.05, blur.y));
    shade = mix(shade, 0.2, covered(away, OPENING_METRES, coarsest));
    shade = mix(shade, 1.4, covered(away - OPENING_METRES - 0.4, 0.3, coarsest));
  } else if (pattern == ${PATTERN.gravel}) {
    shade *= 1.0 + 0.24 * (smoothed(vPlace / 4.0) - 0.5) * (1.0 - smoothstep(0.8, 4.0, coarsest)) + 0.5 * (smoothed(vPlace * 7.0) - 0.5) * (1.0 - smoothstep(0.025, 0.07, coarsest));
  } else if (pattern == ${PATTERN.windows}) {
    float frames = repeated(vPlace.x, 2.4, 0.2, blur.x);
    glass = 0.8 * (1.0 - frames);
  }
  float grain = exp2(ceil(log2(max(coarsest, FINEST_GRAIN_METRES))));
  float speckle = scattered(floor(vPlace / grain)) - 0.5;
  lit *= shade / vLook.y;
  if (lit > 0.0) lit += LIT_STEP * speckle;
  shade = mix(GROUND_AROUND_SHADE, shade, vShareOfWidth) + SHADE_STEP * speckle;
  outSurface = packedSurface(distance, GRASS_KIND, normal, packedBuilding(palette, shade, glass, lit));
}`;

const SITE_SHADOW_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPosition;
uniform vec3 uSiteFromCamera;
uniform vec3 uShadowRight;
uniform vec3 uShadowUp;
uniform vec3 uShadowSun;
uniform vec4 uShadowCascade;
void main() {
  vec3 p = uSiteFromCamera + aPosition;
  gl_Position = vec4((vec2(dot(p, uShadowRight), dot(p, uShadowUp)) - uShadowCascade.xy) / uShadowCascade.z, -dot(p, uShadowSun) / uShadowCascade.w, 1.0);
}`;

const PROGRAMS = { surfaces: [SITE_VERTEX, SITE_FRAGMENT], shadows: [SITE_SHADOW_VERTEX, SHADOW_FRAGMENT] };

export function createLaunchSiteView(gl) {
  let compiling = null;
  let programs = null;
  let vao = null;

  function ready() {
    if (programs) return true;
    compiling ??= Object.entries(PROGRAMS).map(([name, sources]) => [name, startProgram(gl, ...sources)]);
    if (!compiling.every(([, program]) => program.ready())) return false;
    programs = Object.fromEntries(compiling.map(([name, program]) => [name, program.finish()]));
    return true;
  }

  function upload({ vertices, indices }) {
    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    let offset = 0;
    SITE_ATTRIBUTES.forEach(([, size], location) => {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, SITE_FLOATS * 4, offset * 4);
      offset += size;
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }

  function start(program, [{ model }], cameraKm, uniforms) {
    if (!vao) upload(model);
    gl.useProgram(program.program);
    setUniforms(gl, program, { ...uniforms, uSiteFromCamera: model.anchorKm.map((value, axis) => (value - cameraKm[axis]) * 1000) });
    gl.bindVertexArray(vao);
  }

  const drawChunk = ({ first, count }) => gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, first * Uint32Array.BYTES_PER_ELEMENT);

  function drawSurfaces(chunks, cameraKm, { pixelAngle, ...uniforms }) {
    if (!chunks.length || !ready()) return;
    start(programs.surfaces, chunks, cameraKm, uniforms);
    for (const lying of [false, true]) {
      setUniforms(gl, programs.surfaces, { uNearerShare: lying ? LYING_NEARER_PIXELS * pixelAngle : 0, uLying: lying ? 1 : 0, uPixelAngle: pixelAngle, uSiteUp: SITE_UP });
      chunks.filter(({ casts }) => casts !== lying).forEach(drawChunk);
    }
  }

  function drawShadows(casters, cameraKm, lightUniforms, cascade, layer) {
    const here = casters.filter(({ within }) => within[layer]);
    if (!here.length || !ready()) return;
    start(programs.shadows, here, cameraKm, { ...lightUniforms, uShadowCascade: cascade });
    here.forEach(drawChunk);
  }

  return { drawSurfaces, drawShadows, isReady: () => Boolean(programs) };
}
