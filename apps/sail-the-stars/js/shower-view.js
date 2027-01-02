import { GAS_PLACING, gasProgram } from './gas-view.js';
import { METHANE_FALLS_METRES_PER_SECOND } from './rain-view.js';
import { GROUND_DETAIL_PERIOD_CELLS, HAZE_LOWEST_SCALES } from './shaders.js';
import { eased, SHOWER_BASE_KM } from './titan-showers.js';
import { cross, dot, normalize, subtract } from './vectors.js';

const COST = { pixels: 30000, steps: 18 };
const MOST_STEPS = 20;
const BRIGHTEST_LIGHT = 2.5;
const SUNK_METRES = 1500;
const REACH_RADII = 1.5;
const STREAK_FALL_CELL_METRES = 6000;
const FALL_CYCLE_CELLS = 100 * GROUND_DETAIL_PERIOD_CELLS;
const DAY_SUN_HEIGHTS = [-0.15, 0.05];
const SKY_BRIGHTNESS = 0.6;
const HAZE_FULL_SCALES = 2.8;
const HIGH_HAZE_CLEARNESS = 0.3;

const SHOWER_FRAGMENT = `#version 300 es
precision highp float;
layout(location = 0) out vec4 outColour;
${GAS_PLACING}
uniform vec3 uShape;
uniform vec2 uShown;
uniform vec3 uCells;
uniform vec2 uHaze;
const float RAIN_BLOCKS_PER_METRE = 0.0009;
const float CLOUD_BLOCKS_PER_METRE = 0.0012;
const float OPAQUE_CLEARNESS = 0.03;
const float RAIN_LIGHT = 0.22;
const vec2 CLOUD_LIGHT = vec2(0.14, 1.7);
const float SAME_GROUND_WITHIN = 0.02;
const float JITTER_KEPT = 0.35;

vec2 crossedColumn(Sight sight, float reach, float top) {
  vec2 heights = (vec2(-${SUNK_METRES}.0, top) - sight.from.z) / (abs(sight.toward.z) < 1e-5 ? 1e-5 : sight.toward.z);
  vec2 span = vec2(max(min(heights.x, heights.y), 0.0), min(max(heights.x, heights.y), sight.farthest));
  float a = max(dot(sight.toward.xy, sight.toward.xy), 1e-9);
  float b = dot(sight.from.xy, sight.toward.xy);
  float inside = b * b - a * (dot(sight.from.xy, sight.from.xy) - reach * reach);
  if (inside <= 0.0) return vec2(0.0);
  return vec2(max(span.x, (-b - sqrt(inside)) / a), min(span.y, (-b + sqrt(inside)) / a));
}

float clearOfHaze(float fromHeight, float height, float metres) {
  float from = exp(-max(fromHeight, 0.0) / uHaze.x);
  float climb = (max(height, 0.0) - max(fromHeight, 0.0)) / uHaze.x;
  float density = abs(climb) < 1e-3 ? from : (from - exp(-max(height, 0.0) / uHaze.x)) / climb;
  return exp(-metres * density / uHaze.y);
}

float rainAt(vec3 place, float across, float height) {
  vec2 broad = swirlsAt(vec3(place.xy / 2600.0, (place.z + 0.35 * place.x) / ${STREAK_FALL_CELL_METRES}.0 + uCells.z) + uCells.x);
  vec2 narrow = swirlsAt(vec3(place.xy / 700.0, (place.z + 0.35 * place.x) / ${STREAK_FALL_CELL_METRES}.0 + uCells.z) + uCells.y);
  float streaks = 0.6 * broad.x + 0.4 * narrow.x;
  float within = 1.0 - smoothstep(0.6, 1.0, across + 0.9 * (streaks - 0.5));
  return uShown.y * within * smoothstep(0.4, 0.66, streaks + 0.1 * within) * (1.0 - smoothstep(0.0, 0.1, height));
}

float cloudAt(vec3 place, float across, float height, out float lumps) {
  lumps = 0.65 * swirlsAt(place / 7000.0 + uCells.x).x + 0.35 * swirlsAt(place / 2100.0 + uCells.y).x;
  float bulge = mix(1.05, 0.8, smoothstep(0.0, 0.4, height)) + 0.4 * smoothstep(0.65, 1.0, height);
  float within = 1.0 - smoothstep(0.75, 1.0, across / bulge + 0.6 * (lumps - 0.5));
  return uShown.x * within * smoothstep(0.0, 0.05, height + 0.08 * (lumps - 0.5)) * (1.0 - smoothstep(0.8, 1.0, height + 0.3 * (lumps - 0.5)));
}

float groundDepthBeside(vec2 texelsAway) {
  vec2 pixel = uBoxCorner + (gl_FragCoord.xy + texelsAway) * uCoarseness;
  return texelFetch(uGroundDepth, ivec2(clamp(pixel, vec2(0.0), vec2(textureSize(uGroundDepth, 0) - 1))), 0).r;
}

float groundBreaksNear(float depth) {
  float apart = 0.0;
  for (int k = 0; k < 9; k++) apart = max(apart, abs(groundDepthBeside(vec2(k % 3, k / 3) - 1.0) - depth));
  return apart > SAME_GROUND_WITHIN ? 1.0 : 0.0;
}

void main() {
  float depth = groundDepthBeside(vec2(0.0));
  float breaks = groundBreaksNear(depth);
  outColour = vec4(0.0, depth, breaks, 0.0);
  Sight sight = sightHere();
  vec2 span = crossedColumn(sight, ${REACH_RADII} * uShape.x, uShape.z);
  if (span.y <= span.x) return;
  bool within = span.x <= 0.0;
  float steps = min(uSteps, ${MOST_STEPS}.0);
  float clear = 1.0;
  vec2 seen = vec2(0.0);
  for (int i = 0; i < ${MOST_STEPS} && float(i) < steps && clear > OPAQUE_CLEARNESS; i++) {
    float share = (float(i) + mix(0.5, sight.jitter, JITTER_KEPT)) / steps;
    float along = span.x + (span.y - span.x) * (within ? share * share : share);
    float stride = (span.y - span.x) * (within ? 2.0 * share : 1.0) / steps;
    vec3 place = sight.from + sight.toward * along;
    float across = length(place.xy) / uShape.x;
    float height = (place.z - uShape.y) / (uShape.z - uShape.y);
    float rain = height < 0.1 ? RAIN_BLOCKS_PER_METRE * rainAt(place, across, height) : 0.0;
    float lumps = 0.0;
    float cloud = height > -0.05 ? CLOUD_BLOCKS_PER_METRE * cloudAt(place, across, height, lumps) : 0.0;
    float blocking = rain + cloud;
    if (blocking <= 0.0) continue;
    float covered = 1.0 - exp(-blocking * stride);
    float light = (rain * RAIN_LIGHT + cloud * mix(CLOUD_LIGHT.x, CLOUD_LIGHT.y, smoothstep(0.0, 0.9, height)) * (0.6 + 0.8 * lumps)) / blocking;
    seen += clear * covered * clearOfHaze(sight.from.z, place.z, along) * vec2(light, 1.0);
    clear *= 1.0 - covered;
  }
  outColour = vec4(seen.x / ${BRIGHTEST_LIGHT}, depth, breaks, seen.y);
}`;

const LAID_OVER_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uGas;
uniform sampler2D uGroundDepth;
uniform float uGroundOn;
uniform vec2 uBoxCorner;
uniform float uCoarseness;
uniform vec2 uFilled;
uniform vec3 uSkylight;
uniform float uSeenShare;
out vec4 outColour;
const float KEPT_TO_SAME_DEPTH = 120.0;

vec4 besideSameGround(vec2 texel, float here) {
  vec2 lowest = floor(texel - 0.5);
  vec2 across = texel - 0.5 - lowest;
  vec4 total = vec4(0.0);
  float weights = 0.0;
  for (int k = 0; k < 4; k++) {
    vec2 toward = vec2(k & 1, k >> 1);
    vec4 gas = texelFetch(uGas, ivec2(clamp(lowest + toward, vec2(0.0), uFilled - 1.0)), 0);
    vec2 share = mix(1.0 - across, across, toward);
    float weight = share.x * share.y * exp(-KEPT_TO_SAME_DEPTH * abs(gas.g - here)) + 1e-9;
    total += weight * gas;
    weights += weight;
  }
  return total / weights;
}

void main() {
  vec2 texel = clamp((gl_FragCoord.xy - uBoxCorner) / uCoarseness, vec2(0.5), uFilled - 0.5);
  vec4 gas = texture(uGas, texel / vec2(textureSize(uGas, 0)));
  if (uGroundOn > 0.5 && gas.b > 0.0) gas = besideSameGround(texel, texelFetch(uGroundDepth, ivec2(gl_FragCoord.xy), 0).r);
  outColour = vec4(uSkylight * gas.r * ${BRIGHTEST_LIGHT}, gas.a) * uSeenShare;
}`;

export function createShowerView(gl, gasView) {
  const laidOver = gasProgram(gl, LAID_OVER_FRAGMENT);
  const program = { ...gasProgram(gl, SHOWER_FRAGMENT), laidOver };

  function seenShare({ blend, frame, settings }) {
    const highHaze = eased([HAZE_LOWEST_SCALES, HAZE_FULL_SCALES], frame.altitudeKm / settings.air.scaleKm);
    return blend * (1 + (HIGH_HAZE_CLEARNESS - 1) * highHaze);
  }

  function gasOf({ shower, footLocalKm, sunLocal, ms }, { ground, localBasis, light }) {
    const { up } = shower;
    const east = normalize(cross([0, 0, 1], up));
    const axes = [east, cross(up, east), up];
    const seenAxes = [localBasis.uLocalRight, localBasis.uLocalUp, localBasis.uLocalForward];
    const toCamera = axes.flatMap((axis) => seenAxes.map((seen) => dot(axis, seen)));
    const offsetLocalKm = subtract(footLocalKm, ground.cameraLocalKm);
    const spot = seenAxes.map((seen) => 1000 * dot(offsetLocalKm, seen));
    const [radiusM, baseM, topM] = [shower.radiusKm, SHOWER_BASE_KM, shower.topKm].map((km) => 1000 * km);
    const reachM = REACH_RADII * radiusM;
    const inCamera = (corner) => spot.map((value, axis) => value + corner.reduce((sum, metres, k) => sum + metres * toCamera[k * 3 + axis], 0));
    const sides = [-reachM, reachM];
    const { tint, scaleKm, hazeKm } = ground.settings.air;
    const daylight = eased(DAY_SUN_HEIGHTS, dot(up, sunLocal));
    return {
      program,
      cost: COST,
      corners: sides.flatMap((x) => sides.flatMap((y) => [-SUNK_METRES, topM].map((z) => inCamera([x, y, z])))),
      uniforms: {
        uOffset: spot,
        uToCamera: toCamera,
        uShape: [radiusM, baseM, topM],
        uSeenShare: seenShare(ground),
        uShown: [shower.cloudAt(ms), shower.rainAt(ms)],
        uCells: [GROUND_DETAIL_PERIOD_CELLS * shower.shape, 3 * GROUND_DETAIL_PERIOD_CELLS * shower.shape, (((ms / 1000) * METHANE_FALLS_METRES_PER_SECOND) / STREAK_FALL_CELL_METRES) % FALL_CYCLE_CELLS],
        uHaze: [1000 * scaleKm, 1000 * hazeKm],
        uSkylight: tint.map((value, k) => value * light[k] * SKY_BRIGHTNESS * daylight),
      },
    };
  }

  function draw(seen, { view, width, height, groundDepth, ...lit }) {
    gasView.prepare([laidOver, program]);
    if (program.waiting() || laidOver.waiting() || !gasView.readyToLayOver()) return;
    gasView.draw({ fireballs: null, flames: [gasOf(seen, lit)] }, { view, width, height, groundDepth, drawInto: null, cloudsBefore: () => null, solids: [], planes: [1, 2] });
  }

  return { draw };
}
