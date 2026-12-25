import { createProgram, setUniforms } from './gl.js';
import { HIDDEN_BY_GROUND } from './rocket-exhaust.js';
import { dot, normalize, scale } from './vectors.js';

const BLAST_PARTICLES = 600;
const SPARKS = 260;
const SLABS_FROM_BACK = 16;
const SLABS_REACH_RADII = 1.7;
const QUAD_CORNERS = 4;
const USUAL_PUFF_WIDTH_RADII = 0.375;
const PUFF_PIXELS_DRAWN_AT_MOST = 1.2e7;
const FEWEST_PUFFS = 140;

const BLAST_VERTEX = `#version 300 es
precision highp float;
uniform vec3 uCentre;
uniform vec3 uUp;
uniform mat3 uToCamera;
uniform vec2 uTanHalf;
uniform vec2 uPlanes;
uniform float uPixelAngle;
uniform float uSeconds;
uniform float uBurnSeconds;
uniform float uRadius;
uniform float uFire;
uniform float uAir;
uniform float uGravity;
uniform float uSparks;
uniform float uOnGround;
uniform float uSeed;
uniform float uPuffs;
uniform vec3 uSmoke;
out float vSeenZ;
out float vCover;
out vec3 vColour;
out float vGlow;
out vec2 vCorner;
const float PI = 3.14159265;

float hash(float n) {
  return fract(sin(n * 12.9898 + uSeed * 78.233) * 43758.5453);
}

vec3 anyDirection(float id) {
  float height = 2.0 * hash(id + 0.7) - 1.0;
  float angle = 2.0 * PI * hash(id + 1.9);
  return vec3(sqrt(1.0 - height * height) * vec2(cos(angle), sin(angle)), height);
}

vec3 fireColour(float heat) {
  vec3 warm = mix(vec3(0.55, 0.1, 0.02), vec3(1.0, 0.5, 0.12), smoothstep(0.0, 0.45, heat));
  return mix(warm, vec3(1.0, 0.92, 0.7), smoothstep(0.45, 1.0, heat));
}

void main() {
  int particle = gl_InstanceID % ${SPARKS + BLAST_PARTICLES};
  bool spark = particle < ${SPARKS};
  float id = float(particle) * 1.618;
  float share = uSeconds / uBurnSeconds;
  vec3 direction = uToCamera * anyDirection(id);
  float along = dot(direction, uUp);
  direction += uUp * (uOnGround * (abs(along) - along));
  vec3 place;
  float sizeMetres;
  if (spark) {
    float lasts = uBurnSeconds * (0.3 + 0.7 * hash(id + 3.1));
    float left = 1.0 - uSeconds / lasts;
    place = direction * uSparks * (0.3 + 0.7 * hash(id + 2.3)) * uSeconds - uUp * 0.5 * uGravity * uSeconds * uSeconds;
    sizeMetres = 0.35 + 0.012 * uRadius;
    vColour = fireColour(clamp(left, 0.0, 1.0));
    vCover = step(0.0, left) * left;
    vGlow = 1.0;
  } else {
    float grown = 1.0 - exp(-4.0 * share);
    float depth = pow(hash(id + 4.7), 0.4);
    float curl = 0.12 * sin(6.0 * hash(id + 6.1) + 3.0 * share);
    float rises = uAir * uRadius * 0.55 * share * (0.6 + 0.4 * hash(id + 5.3));
    place = direction * uRadius * grown * (depth + curl) + uUp * rises;
    sizeMetres = uRadius * grown * (0.2 + 0.35 * hash(id + 7.9)) * (1.0 + 0.35 * share);
    float heat = uFire * (1.15 - 0.95 * share - 0.35 * depth * hash(id + 8.3));
    vGlow = smoothstep(-0.05, 0.25, heat);
    float lit = (0.45 + 0.75 * hash(id + 11.3)) * (0.75 + 0.45 * dot(direction, uUp) * depth);
    vColour = mix(uSmoke * mix(0.85, 0.42, uFire) * lit, fireColour(clamp(heat, 0.0, 1.0)), vGlow);
    float smokeLeft = uAir * (1.0 - smoothstep(0.9, 2.5, share + 0.4 * hash(id + 9.7)));
    float gasLeft = 1.0 - smoothstep(0.2, 1.0, share);
    vCover = 0.65 * max(smokeLeft, gasLeft) * smoothstep(0.0, 0.04, share);
    vCover *= clamp((uPuffs - float(particle - ${SPARKS})) / (0.2 * uPuffs), 0.0, 1.0);
  }
  vec3 seen = uCentre + place;
  vSeenZ = seen.z;
  float nearness = 0.5 - 0.5 * place.z / (uRadius * ${SLABS_REACH_RADII.toFixed(1)});
  int slab = int(clamp(nearness, 0.0, 0.999) * ${SLABS_FROM_BACK.toFixed(1)});
  float pixels = sizeMetres / max(seen.z, 0.01) / uPixelAngle;
  vCover *= min(1.0, pixels * pixels / 2.25) * smoothstep(0.0, 0.5, seen.z / sizeMetres);
  vCorner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec2 cornerAt = seen.xy + vCorner * 0.5 * max(pixels, 1.5) * uPixelAngle * seen.z;
  float depthInView = (uPlanes.y * (seen.z - uPlanes.x)) / (uPlanes.y - uPlanes.x);
  gl_Position = slab == gl_InstanceID / ${SPARKS + BLAST_PARTICLES} && vCover > 0.002 && seen.z > 0.0 ? vec4(cornerAt / uTanHalf, 2.0 * depthInView - seen.z, seen.z) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

const BLAST_FRAGMENT = `#version 300 es
precision highp float;
in float vSeenZ;
in float vCover;
in vec3 vColour;
in float vGlow;
in vec2 vCorner;
uniform vec3 uUp;
out vec4 outColour;
${HIDDEN_BY_GROUND}
void main() {
  float soft = max(0.0, 1.0 - dot(vCorner, vCorner));
  if (soft <= 0.0 || behindGround()) discard;
  float cover = vCover * soft;
  float puffed = mix(1.0 + 0.45 * dot(vCorner, uUp.xy), 1.0, vGlow);
  outColour = vec4(vColour * puffed * cover, cover * mix(1.0, 0.7, vGlow));
}`;

function puffsShown({ offsetKm, radiusM }, { pixelAngle }) {
  const distanceM = Math.max(radiusM, 1000 * Math.hypot(...offsetKm));
  const puffPixels = (USUAL_PUFF_WIDTH_RADII * radiusM) / distanceM / pixelAngle;
  return Math.min(BLAST_PARTICLES, Math.max(FEWEST_PUFFS, PUFF_PIXELS_DRAWN_AT_MOST / puffPixels ** 2));
}

export function createBlastView(gl, emptyVao) {
  let program = null;

  function draw(blast, smoke, { toCamera, planes, view, groundOn, depthUnit }) {
    program ??= createProgram(gl, BLAST_VERTEX, BLAST_FRAGMENT);
    const inView = (vector) => [view.basis.right, view.basis.up, view.basis.forward].map((axis) => dot(axis, vector));
    gl.useProgram(program.program);
    setUniforms(gl, program, {
      uCentre: scale(inView(blast.offsetKm), 1000),
      uUp: normalize(inView(blast.up)),
      uToCamera: toCamera,
      uTanHalf: view.tanHalf,
      uPlanes: planes,
      uPixelAngle: view.pixelAngle,
      uSeconds: blast.seconds,
      uBurnSeconds: blast.burnSeconds,
      uRadius: blast.radiusM,
      uFire: blast.fire,
      uAir: blast.air,
      uGravity: blast.gravityMS2,
      uSparks: blast.sparksMS,
      uOnGround: blast.onGround ? 1 : 0,
      uSeed: blast.seed,
      uPuffs: puffsShown(blast, view),
      uSmoke: smoke,
      uGroundOn: groundOn ? 1 : 0,
      uGroundDepth: { int: depthUnit },
    });
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(emptyVao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, QUAD_CORNERS, (SPARKS + BLAST_PARTICLES) * SLABS_FROM_BACK);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }

  return { draw };
}
