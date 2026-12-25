import { createProgram, setUniforms } from './gl.js';
import { HIDDEN_BY_GROUND } from './rocket-exhaust.js';
import { JET_STARTS_AFTER, MADE_UP_CROWN_CRATERS, MADE_UP_JET_CRATERS } from './splash.js';
import { dot, normalize, scale } from './vectors.js';

const SPRAY_PARTICLES = 5000;
const FINGERS = 28;

const SPRAY_VERTEX = `#version 300 es
precision highp float;
uniform vec3 uCentre;
uniform vec3 uUp;
uniform mat3 uToCamera;
uniform vec2 uTanHalf;
uniform vec2 uPlanes;
uniform float uPixelAngle;
uniform float uSeconds;
uniform float uCrater;
uniform float uGravity;
uniform float uSeed;
out float vSeenZ;
out float vCover;
const float PI = 3.14159265;

float hash(float n) {
  return fract(sin(n * 12.9898 + uSeed * 78.233) * 43758.5453);
}

void main() {
  float id = float(gl_VertexID) * 1.618;
  bool jet = hash(id) < 0.22;
  float craterSeconds = sqrt(uCrater / uGravity);
  float finger = floor(hash(id + 1.1) * ${FINGERS}.0);
  float strays = hash(id + 8.3) < 0.35 ? 4.0 : 0.5;
  float angle = (finger + 0.8 * hash(finger + 91.7) + strays * (hash(id + 2.3) - 0.5)) * 2.0 * PI / ${FINGERS}.0;
  float quick = hash(id + 3.7);
  float starts = craterSeconds * (jet ? ${JET_STARTS_AFTER.toFixed(2)} : 0.25 * hash(id + 4.9));
  float height = uCrater * (jet ? ${MADE_UP_JET_CRATERS.toFixed(2)} : ${MADE_UP_CROWN_CRATERS.toFixed(2)} * (0.6 + 0.4 * hash(finger + 17.3)));
  float upward = sqrt(2.0 * uGravity * height) * (jet ? 0.25 + 0.75 * quick : 0.2 + 0.8 * sqrt(quick));
  float outward = upward * (jet ? 0.06 * hash(id + 5.3) : 0.35 + 0.3 * hash(finger + 41.9));
  float flown = uSeconds - starts;
  float lasts = 2.0 * upward / uGravity;
  float along = (jet ? 0.12 * uCrater * hash(id + 6.1) : uCrater * (0.75 + 0.25 * hash(id + 6.7))) + outward * flown;
  vec3 side = normalize(cross(uUp, abs(dot(uUp, uToCamera[2])) < 0.9 ? uToCamera[2] : uToCamera[0]));
  vec3 around = side * cos(angle) + cross(uUp, side) * sin(angle);
  vec3 seen = uCentre + around * along + uUp * (upward - 0.5 * uGravity * flown) * flown;
  vSeenZ = seen.z;
  float share = flown / lasts;
  bool flying = share > 0.0 && share < 1.0 && seen.z > 0.0;
  float sizeMetres = uCrater * (0.03 + 0.1 * hash(id + 7.9)) * (0.7 + 1.3 * share);
  float pixels = sizeMetres / max(seen.z, 0.01) / uPixelAngle;
  vCover = 0.5 * (1.0 - share * share) * smoothstep(0.0, 0.08, share) * min(1.0, pixels * pixels / 2.25);
  float depth = (uPlanes.y * (seen.z - uPlanes.x)) / (uPlanes.y - uPlanes.x);
  gl_Position = flying ? vec4(seen.xy / uTanHalf, 2.0 * depth - seen.z, seen.z) : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = clamp(pixels, 1.5, 64.0);
}`;

const SPRAY_FRAGMENT = `#version 300 es
precision highp float;
in float vSeenZ;
in float vCover;
uniform vec3 uColour;
out vec4 outColour;
${HIDDEN_BY_GROUND}
void main() {
  vec2 fromMiddle = gl_PointCoord * 2.0 - 1.0;
  float soft = max(0.0, 1.0 - dot(fromMiddle, fromMiddle));
  if (soft <= 0.0 || behindGround()) discard;
  float cover = vCover * soft;
  outColour = vec4(uColour * cover, cover);
}`;

export function createSprayView(gl, emptyVao) {
  let program = null;

  function draw(splash, colour, { toCamera, planes, view, groundOn, depthUnit }) {
    program ??= createProgram(gl, SPRAY_VERTEX, SPRAY_FRAGMENT);
    const inView = (vector) => [view.basis.right, view.basis.up, view.basis.forward].map((axis) => dot(axis, vector));
    gl.useProgram(program.program);
    setUniforms(gl, program, {
      uCentre: scale(inView(splash.offsetKm), 1000),
      uUp: normalize(inView(splash.up)),
      uToCamera: toCamera,
      uTanHalf: view.tanHalf,
      uPlanes: planes,
      uPixelAngle: view.pixelAngle,
      uSeconds: splash.seconds,
      uCrater: splash.craterM,
      uGravity: splash.gravityMS2,
      uSeed: splash.seed,
      uColour: colour,
      uGroundOn: groundOn ? 1 : 0,
      uGroundDepth: { int: depthUnit },
    });
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.POINTS, 0, SPRAY_PARTICLES);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }

  return { draw };
}
