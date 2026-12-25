import { createProgram, setUniforms } from './gl.js';
import { HIDDEN_BY_GROUND } from './rocket-exhaust.js';
import { dot, normalize, scale } from './vectors.js';

const BLAST_PARTICLES = 1100;
const SPARKS = 260;
const LARGEST_POINT_PIXELS = 128;

const BLAST_VERTEX = `#version 300 es
precision highp float;
uniform vec3 uCentre;
uniform vec3 uUp;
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
uniform vec3 uSmoke;
out float vSeenZ;
out float vCover;
out vec3 vColour;
out float vGlow;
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
  bool spark = gl_VertexID < ${SPARKS};
  float id = float(gl_VertexID) * 1.618;
  float share = uSeconds / uBurnSeconds;
  vec3 direction = anyDirection(id);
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
    vCover = 0.55 * max(smokeLeft, gasLeft) * smoothstep(0.0, 0.04, share);
  }
  vec3 seen = uCentre + place;
  vSeenZ = seen.z;
  float pixels = sizeMetres / max(seen.z, 0.01) / uPixelAngle;
  vCover *= min(1.0, pixels * pixels / 2.25);
  float depthInView = (uPlanes.y * (seen.z - uPlanes.x)) / (uPlanes.y - uPlanes.x);
  gl_Position = vCover > 0.002 && seen.z > 0.0 ? vec4(seen.xy / uTanHalf, 2.0 * depthInView - seen.z, seen.z) : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = clamp(pixels, 1.5, ${LARGEST_POINT_PIXELS.toFixed(1)});
}`;

const BLAST_FRAGMENT = `#version 300 es
precision highp float;
in float vSeenZ;
in float vCover;
in vec3 vColour;
in float vGlow;
out vec4 outColour;
${HIDDEN_BY_GROUND}
void main() {
  vec2 fromMiddle = gl_PointCoord * 2.0 - 1.0;
  float soft = max(0.0, 1.0 - dot(fromMiddle, fromMiddle));
  if (soft <= 0.0 || behindGround()) discard;
  float cover = vCover * soft;
  float puffed = mix(1.0 - 0.45 * fromMiddle.y, 1.0, vGlow);
  outColour = vec4(vColour * puffed * cover, cover * mix(1.0, 0.7, vGlow));
}`;

export function createBlastView(gl, emptyVao) {
  let program = null;

  function draw(blast, smoke, { planes, view, groundOn, depthUnit }) {
    program ??= createProgram(gl, BLAST_VERTEX, BLAST_FRAGMENT);
    const inView = (vector) => [view.basis.right, view.basis.up, view.basis.forward].map((axis) => dot(axis, vector));
    gl.useProgram(program.program);
    setUniforms(gl, program, {
      uCentre: scale(inView(blast.offsetKm), 1000),
      uUp: normalize(inView(blast.up)),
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
      uSmoke: smoke,
      uGroundOn: groundOn ? 1 : 0,
      uGroundDepth: { int: depthUnit },
    });
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.POINTS, 0, SPARKS + BLAST_PARTICLES);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }

  return { draw };
}
