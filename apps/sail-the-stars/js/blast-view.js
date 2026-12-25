import { createProgram, setUniforms } from './gl.js';
import { GAS_PLACING, startGasProgram } from './gas-view.js';
import { HIDDEN_BY_GROUND } from './glowing-points.js';
import { add, dot, normalize, scale } from './vectors.js';

const SPARKS = 260;
const QUAD_CORNERS = 4;
const COST = { pixels: 230000, steps: 22 };
const REACH_RADII = 1.5;
const BILLOWS_PER_RADIUS = 2.1;
const SUN_SHARE_OF_LIGHT_AIM = 0.6;

const inView = (vector, { basis }) => [basis.right, basis.up, basis.forward].map((axis) => dot(axis, vector));

const SPARKS_VERTEX = `#version 300 es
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
uniform float uGravity;
uniform float uSparks;
uniform float uOnGround;
uniform float uSeed;
out float vSeenZ;
out vec4 vColour;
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

void main() {
  float id = float(gl_InstanceID) * 1.618;
  vec3 direction = uToCamera * anyDirection(id);
  float along = dot(direction, uUp);
  direction += uUp * (uOnGround * (abs(along) - along));
  float left = 1.0 - uSeconds / (uBurnSeconds * (0.3 + 0.7 * hash(id + 3.1)));
  vec3 seen = uCentre + direction * uSparks * (0.3 + 0.7 * hash(id + 2.3)) * uSeconds - uUp * 0.5 * uGravity * uSeconds * uSeconds;
  vSeenZ = seen.z;
  float pixels = (0.3 + 0.006 * uRadius) / max(seen.z, 0.01) / uPixelAngle;
  vec3 colour = mix(vec3(0.55, 0.1, 0.02), vec3(1.0, 0.7, 0.35), clamp(left, 0.0, 1.0));
  vColour = vec4(colour, 1.0) * max(left, 0.0) * min(1.0, pixels * pixels / 2.25);
  vCorner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vec2 cornerAt = seen.xy + vCorner * 0.5 * max(pixels, 1.5) * uPixelAngle * seen.z;
  float depth = (uPlanes.y * (seen.z - uPlanes.x)) / (uPlanes.y - uPlanes.x);
  gl_Position = left > 0.0 && seen.z > 0.0 ? vec4(cornerAt / uTanHalf, 2.0 * depth - seen.z, seen.z) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

const SPARKS_FRAGMENT = `#version 300 es
precision highp float;
in float vSeenZ;
in vec4 vColour;
in vec2 vCorner;
out vec4 outColour;
${HIDDEN_BY_GROUND}
void main() {
  float soft = max(0.0, 1.0 - dot(vCorner, vCorner));
  if (soft <= 0.0 || behindGround()) discard;
  outColour = vColour * soft * vec4(1.0, 1.0, 1.0, 0.7);
}`;

const FIREBALL_FRAGMENT = `#version 300 es
precision highp float;
out vec4 outColour;
${GAS_PLACING}
uniform vec3 uUp;
uniform vec3 uLightAim;
uniform float uShare;
uniform float uRadius;
uniform float uFire;
uniform float uAir;
uniform float uSeed;
uniform vec3 uSmoke;

vec3 billowCells(vec3 place) {
  return place * ${BILLOWS_PER_RADIUS.toFixed(1)} + vec3(uSeed * 8.0, uSeed * 5.0, uSeed * 3.0) - uUp * uShare * 0.7;
}

float finerBillows(vec3 cells, vec2 large) {
  vec2 small = swirlsAt(cells * 3.7 + large.r * 1.3 - uUp * uShare * 1.1);
  vec2 fine = swirlsAt(cells * 11.3 + small.r - uUp * uShare * 1.7);
  return 0.14 * small.r + 0.07 * small.g + 0.04 * fine.r + 0.02 * fine.g;
}

float depthInside(vec3 place, float billows) {
  float up = dot(place, uUp);
  vec3 level = place - uUp * up;
  float flattened = up < 0.0 ? mix(1.0, 1.35, uAir * smoothstep(0.2, 1.4, uShare)) : 1.0;
  return 0.78 - length(level + uUp * up * flattened) + 1.5 * (billows - 0.5);
}

void main() {
  float grown = 1.0 - exp(-4.0 * uShare);
  float size = uRadius * grown * (1.0 + 0.3 * uShare * uAir);
  Sight sight = sightHere();
  sight.from -= uUp * uAir * uRadius * 0.5 * uShare;
  sight.from /= size;
  float farthest = sight.farthest / size;
  vec2 span = insideBall(sight, ${REACH_RADII.toFixed(1)});
  span = vec2(max(span.x, 0.0), min(span.y, farthest));
  if (span.y <= span.x) {
    outColour = vec4(0.0);
    return;
  }
  float stride = (span.y - span.x) / uSteps;
  float smokeLeft = uAir * (1.0 - smoothstep(0.9, 2.5, uShare));
  float gasLeft = 1.0 - smoothstep(0.2, 1.0, uShare);
  float thickness = 16.0 * max(smokeLeft, gasLeft * mix(0.35, 1.0, uAir)) * smoothstep(0.0, 0.04, uShare);
  float thinning = 0.75 * smoothstep(0.7, 2.5, uShare);
  vec3 seen = vec3(0.0);
  float clear = 1.0;
  float finer = 0.4 * stride;
  float along = span.x + sight.jitter * finer;
  for (int i = 0; i < 2 * int(uSteps) && along < span.y; i++) {
    vec3 place = sight.from + sight.toward * along;
    vec3 cells = billowCells(place);
    vec2 large = swirlsAt(cells);
    float billows = 0.47 * large.r + 0.26 * large.g + 0.135;
    float coarsely = depthInside(place, billows);
    along += coarsely < -0.17 - stride ? stride : finer;
    if (coarsely < -0.17) continue;
    billows += finerBillows(cells, large) - 0.135;
    float inside = depthInside(place, billows) - thinning * (1.0 - billows);
    if (inside <= 0.0) continue;
    float covered = 1.0 - exp(-thickness * smoothstep(0.0, 0.3, inside) * finer);
    float heat = uFire * (1.25 - 1.15 * uShare - 0.45 * length(place) + 1.3 * (0.5 - billows) + 0.35 * inside);
    float glow = smoothstep(-0.05, 0.25, heat);
    vec3 colour = fireColour(clamp(heat, 0.0, 1.0));
    if (glow < 1.0) {
      vec3 towardLight = place + uLightAim * 0.28;
      float shaded = max(0.0, depthInside(towardLight, swirlsAt(billowCells(towardLight)).r));
      float lit = (0.3 + 0.95 * exp(-3.2 * shaded)) * (0.45 + 1.1 * billows);
      vec3 smoke = uSmoke * mix(0.85, 0.45, uFire) * lit + uFire * vec3(0.5, 0.16, 0.04) * max(0.0, 1.0 - 1.3 * uShare);
      colour = mix(smoke, colour, glow);
    }
    seen += clear * covered * colour;
    clear *= 1.0 - covered;
    if (clear < 0.02) break;
  }
  outColour = vec4(seen, 1.0 - clear);
}`;

export function createBlastView(gl, emptyVao) {
  const fireball = startGasProgram(gl, FIREBALL_FRAGMENT);
  let sparks = null;

  function gasOf(blast, { toCamera, view, smoke, sunward }) {
    const { offsetKm, radiusM, air, seconds, burnSeconds } = blast;
    const axes = [0, 1, 2].map((axis) => toCamera.slice(axis * 3, axis * 3 + 3));
    const spot = scale(inView(offsetKm, view), 1000);
    const upInCamera = normalize(inView(blast.up, view));
    const inBody = (vector) => axes.map((axis) => dot(axis, vector));
    const share = seconds / burnSeconds;
    const reachM = radiusM * (REACH_RADII * (1 + 0.3 * share * air) + 0.5 * share * air);
    const sides = [-reachM, reachM];
    const lightAim = add(scale(normalize(inView(sunward, view)), SUN_SHARE_OF_LIGHT_AIM), scale(upInCamera, 1 - SUN_SHARE_OF_LIGHT_AIM));
    return {
      program: fireball,
      cost: COST,
      corners: sides.flatMap((x) => sides.flatMap((y) => sides.map((z) => add(spot, [x, y, z])))),
      uniforms: {
        uOffset: spot,
        uToCamera: toCamera,
        uUp: inBody(upInCamera),
        uLightAim: normalize(inBody(lightAim)),
        uShare: share,
        uRadius: radiusM,
        uFire: blast.fire,
        uAir: air,
        uSeed: blast.seed,
        uSmoke: smoke,
      },
    };
  }

  function drawSparks(blast, { toCamera, planes, view, groundOn, depthUnit }) {
    sparks ??= createProgram(gl, SPARKS_VERTEX, SPARKS_FRAGMENT);
    gl.useProgram(sparks.program);
    setUniforms(gl, sparks, {
      uCentre: scale(inView(blast.offsetKm, view), 1000),
      uUp: normalize(inView(blast.up, view)),
      uToCamera: toCamera,
      uTanHalf: view.tanHalf,
      uPlanes: planes,
      uPixelAngle: view.pixelAngle,
      uSeconds: blast.seconds,
      uBurnSeconds: blast.burnSeconds,
      uRadius: blast.radiusM,
      uGravity: blast.gravityMS2,
      uSparks: blast.sparksMS,
      uOnGround: blast.onGround ? 1 : 0,
      uSeed: blast.seed,
      uGroundOn: groundOn ? 1 : 0,
      uGroundDepth: { int: depthUnit },
    });
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(emptyVao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, QUAD_CORNERS, SPARKS);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }

  return { gasOf, drawSparks };
}
