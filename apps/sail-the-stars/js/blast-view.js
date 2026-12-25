import { setUniforms } from './gl.js';
import { MOST_BLASTS } from './blasts.js';
import { GAS_PLACING, HIDING, gasProgram } from './gas-view.js';
import { add, dot, normalize, scale } from './vectors.js';

const SPARKS = 260;
const QUAD_CORNERS = 4;
const COST = { pixels: 130000, steps: 18 };
const FINER_SHARE = 0.4;
const MOST_STEPS = 110;
const REACH_RADII = 1.35;
const SMALLEST_BALL_M = 0.01;
const BILLOWS_PER_RADIUS = 2.1;
const SUN_SHARE_OF_LIGHT_AIM = 0.6;

const inView = (vector, { basis }) => [basis.right, basis.up, basis.forward].map((axis) => dot(axis, vector));

const SPARKS_VERTEX = `#version 300 es
precision highp float;
uniform vec3 uCentre;
uniform vec3 uUp;
uniform mat3 uToCamera;
uniform vec2 uTanHalf;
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
  gl_Position = left > 0.0 && seen.z > 0.0 ? vec4(cornerAt / uTanHalf, 0.0, seen.z) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

const SPARKS_FRAGMENT = `#version 300 es
precision highp float;
in float vSeenZ;
in vec4 vColour;
in vec2 vCorner;
out vec4 outColour;
${HIDING}
void main() {
  float soft = max(0.0, 1.0 - dot(vCorner, vCorner));
  if (soft <= 0.0 || vSeenZ > hiddenBeyond(gl_FragCoord.xy)) discard;
  outColour = vColour * soft * vec4(1.0, 1.0, 1.0, 0.7);
}`;

const FIREBALL_FRAGMENT = `#version 300 es
precision highp float;
layout(location = 0) out vec4 outColour;
layout(location = 1) out float outVeil;
${GAS_PLACING}
uniform int uBalls;
uniform vec4 uPlace[${MOST_BLASTS}];
uniform vec4 uBurning[${MOST_BLASTS}];
uniform vec4 uKind[${MOST_BLASTS}];
uniform vec3 uUp[${MOST_BLASTS}];
uniform vec3 uLightAim[${MOST_BLASTS}];
uniform vec3 uSmoke[${MOST_BLASTS}];

vec2 insideBall(Sight sight, vec4 ball) {
  vec3 toMiddle = ball.xyz - sight.from;
  float middle = dot(toMiddle, sight.toward);
  float radius = ball.w * ${REACH_RADII.toFixed(2)};
  float halfway = radius * radius - dot(toMiddle, toMiddle) + middle * middle;
  if (halfway < 0.0) return vec2(1e9, -1e9);
  vec2 span = middle + vec2(-1.0, 1.0) * sqrt(halfway);
  span = vec2(max(span.x, 0.0), min(span.y, sight.farthest));
  return span.y > span.x ? span : vec2(1e9, -1e9);
}

vec3 billowCells(int ball, vec3 place) {
  return place * ${BILLOWS_PER_RADIUS.toFixed(1)} + uKind[ball].x * vec3(8.0, 5.0, 3.0) - uUp[ball] * uBurning[ball].x * 0.7;
}

float finerBillows(int ball, vec3 cells, vec2 large) {
  vec3 rolling = uUp[ball] * uBurning[ball].x;
  vec2 small = swirlsAt(cells * 3.7 + large.r * 1.3 - rolling * 1.1);
  vec2 fine = swirlsAt(cells * 11.3 + small.r - rolling * 1.7);
  return 0.14 * small.r + 0.07 * small.g + 0.04 * fine.r + 0.02 * fine.g;
}

float depthInside(int ball, vec3 place, float billows) {
  float up = dot(place, uUp[ball]);
  float flattened = up < 0.0 ? uKind[ball].z : 1.0;
  return 0.78 - length(place + uUp[ball] * up * (flattened - 1.0)) + 1.5 * (billows - 0.5);
}

vec3 colourAt(int ball, vec3 place, float billows, float inside) {
  float share = uBurning[ball].x;
  float fire = uBurning[ball].y;
  float heat = fire * (1.25 - 1.15 * share - 0.45 * length(place) + 1.3 * (0.5 - billows) + 0.35 * inside);
  float glow = smoothstep(-0.05, 0.25, heat);
  vec3 burning = fireColour(clamp(heat, 0.0, 1.0));
  if (glow >= 1.0) return burning;
  vec3 towardLight = place + uLightAim[ball] * 0.28;
  float shaded = max(0.0, depthInside(ball, towardLight, swirlsAt(billowCells(ball, towardLight)).r));
  float lit = (0.3 + 0.95 * exp(-3.2 * shaded)) * (0.45 + 1.1 * billows);
  vec3 smoke = uSmoke[ball] * mix(0.85, 0.45, fire) * lit + fire * vec3(0.5, 0.16, 0.04) * max(0.0, 1.0 - 1.3 * share);
  return mix(smoke, burning, glow);
}

void main() {
  Sight sight = sightHere();
  vec2 spans[${MOST_BLASTS}];
  int crossed = 0;
  for (int ball = 0; ball < uBalls; ball++) {
    spans[ball] = insideBall(sight, uPlace[ball]);
    if (spans[ball].y > spans[ball].x) crossed++;
  }
  float finer = max(${FINER_SHARE} / uSteps, float(crossed) / float(${MOST_STEPS}));
  float along = 1e9;
  float ends = -1e9;
  for (int ball = 0; ball < uBalls; ball++) {
    vec2 span = spans[ball];
    if (span.y < span.x) continue;
    span.x += sight.jitter * finer * (span.y - span.x);
    spans[ball] = span;
    along = min(along, span.x);
    ends = max(ends, span.y);
  }
  outVeil = 1e9;
  vec3 seen = vec3(0.0);
  float clear = 1.0;
  int stepsTaken = 0;
  while (stepsTaken < ${MOST_STEPS + MOST_BLASTS} && along < ends) {
    stepsTaken++;
    float stride = 1e9;
    float blocking = 0.0;
    vec3 shining = vec3(0.0);
    for (int ball = 0; ball < uBalls; ball++) {
      vec2 span = spans[ball];
      if (along >= span.y) continue;
      if (along < span.x) {
        stride = min(stride, span.x - along + 1e-3 * uPlace[ball].w);
        continue;
      }
      float size = uPlace[ball].w;
      float coarser = (span.y - span.x) * max(finer, 1.0 / uSteps);
      vec3 place = (sight.from + sight.toward * along - uPlace[ball].xyz) / size;
      vec3 cells = billowCells(ball, place);
      vec2 large = swirlsAt(cells);
      float billows = 0.47 * large.r + 0.26 * large.g + 0.135;
      float roughly = depthInside(ball, place, billows);
      stride = min(stride, roughly < -0.17 - coarser / size ? coarser : finer * (span.y - span.x));
      if (roughly < -0.17) continue;
      billows += finerBillows(ball, cells, large) - 0.135;
      float inside = depthInside(ball, place, billows) - uBurning[ball].w * (1.0 - billows);
      if (inside <= 0.0) continue;
      float thickness = uBurning[ball].z * smoothstep(0.0, 0.3, inside) / size;
      blocking += thickness;
      shining += thickness * colourAt(ball, place, billows, inside);
    }
    if (blocking > 0.0) {
      float covered = 1.0 - exp(-blocking * stride);
      seen += clear * covered * shining / blocking;
      clear *= 1.0 - covered;
      if (clear < 0.5) outVeil = min(outVeil, along / sight.perDepth);
      if (clear < 0.02) break;
    }
    along += stride;
  }
  outColour = vec4(seen, 1.0 - clear);
}`;

const smoothStep = (from, to, value) => {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};

function ballOf({ blast, smoke, sunward }, view, inFrame) {
  const { offsetKm, up, radiusM, air, fire, seed, seconds, burnSeconds } = blast;
  const share = seconds / burnSeconds;
  const sizeM = Math.max(SMALLEST_BALL_M, radiusM * (1 - Math.exp(-4 * share)) * (1 + 0.3 * share * air));
  const upInCamera = normalize(inView(up, view));
  const spot = add(scale(inView(offsetKm, view), 1000), scale(upInCamera, 0.5 * radiusM * share * air));
  const lightAim = add(scale(normalize(inView(sunward, view)), SUN_SHARE_OF_LIGHT_AIM), scale(upInCamera, 1 - SUN_SHARE_OF_LIGHT_AIM));
  const smokeLeft = air * (1 - smoothStep(0.9, 2.5, share));
  const gasLeft = (1 - smoothStep(0.2, 1, share)) * (0.35 + 0.65 * air);
  const reachM = REACH_RADII * sizeM;
  const sides = [-reachM, reachM];
  return {
    corners: sides.flatMap((x) => sides.flatMap((y) => sides.map((z) => add(spot, [x, y, z])))),
    place: [...inFrame(spot), sizeM],
    burning: [share, fire, 16 * Math.max(smokeLeft, gasLeft) * smoothStep(0, 0.04, share), 0.75 * smoothStep(0.7, 2.5, share)],
    kind: [seed, air, 1 + 0.35 * air * smoothStep(0.2, 1.4, share), 0],
    up: inFrame(upInCamera),
    lightAim: normalize(inFrame(lightAim)),
    smoke,
  };
}

export function createBlastView(gl, emptyVao) {
  const fireball = gasProgram(gl, FIREBALL_FRAGMENT, { veils: true });
  const sparksProgram = gasProgram(gl, SPARKS_FRAGMENT, { vertex: SPARKS_VERTEX });

  function gasOf(flung, view, toCameraFrom) {
    const nearest = flung.reduce((best, one) => (Math.hypot(...one.blast.offsetKm) < Math.hypot(...best.blast.offsetKm) ? one : best));
    const toCamera = toCameraFrom(nearest.blast.fixedTo);
    const axes = [0, 1, 2].map((axis) => toCamera.slice(axis * 3, axis * 3 + 3));
    const balls = flung.slice(-MOST_BLASTS).map((one) => ballOf(one, view, (vector) => axes.map((axis) => dot(axis, vector))));
    const each = (read) => balls.map(read);
    return {
      program: fireball,
      cost: COST,
      offsetKm: nearest.blast.offsetKm,
      corners: balls.flatMap(({ corners }) => corners),
      uniforms: {
        uOffset: [0, 0, 0],
        uToCamera: toCamera,
        uBalls: { int: balls.length },
        uPlace: { vec4s: each(({ place }) => place) },
        uBurning: { vec4s: each(({ burning }) => burning) },
        uKind: { vec4s: each(({ kind }) => kind) },
        uUp: { vec3s: each(({ up }) => up) },
        uLightAim: { vec3s: each(({ lightAim }) => lightAim) },
        uSmoke: { vec3s: each(({ smoke }) => smoke) },
      },
    };
  }

  function drawSparks(flung, view, toCameraFrom, hiding) {
    const sparks = sparksProgram.finish();
    gl.useProgram(sparks.program);
    setUniforms(gl, sparks, { ...hiding, uTanHalf: view.tanHalf, uPixelAngle: view.pixelAngle });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(emptyVao);
    for (const { blast } of flung) {
      setUniforms(gl, sparks, {
        uCentre: scale(inView(blast.offsetKm, view), 1000),
        uUp: normalize(inView(blast.up, view)),
        uToCamera: toCameraFrom(blast.fixedTo),
        uSeconds: blast.seconds,
        uBurnSeconds: blast.burnSeconds,
        uRadius: blast.radiusM,
        uGravity: blast.gravityMS2,
        uSparks: blast.sparksMS,
        uOnGround: blast.onGround ? 1 : 0,
        uSeed: blast.seed,
      });
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, QUAD_CORNERS, SPARKS);
    }
    gl.disable(gl.BLEND);
  }

  return { gasOf, drawSparks, programs: [fireball, sparksProgram] };
}
