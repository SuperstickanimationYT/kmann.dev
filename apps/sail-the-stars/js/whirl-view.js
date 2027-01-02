import { GROUND_DETAIL_PERIOD_CELLS } from './shaders.js';
import { add, dot, scale, subtract } from './vectors.js';
import { eastAndNorthAt } from './whirls.js';

const TURN = 2 * Math.PI;
const CLIMB_CYCLE_CELLS = 100 * GROUND_DETAIL_PERIOD_CELLS;
const JUMPED_SECONDS = 120;
const BLUR_EASE = 0.2;

export const WHIRL_MARCHING = `
vec2 crossedColumn(Sight sight, float lowest, float highest, float reach) {
  vec2 heights = (vec2(lowest, highest) - sight.from.z) / (abs(sight.toward.z) < 1e-5 ? 1e-5 : sight.toward.z);
  vec2 span = vec2(max(min(heights.x, heights.y), 0.0), min(max(heights.x, heights.y), sight.farthest));
  float a = dot(sight.toward.xy, sight.toward.xy);
  float b = dot(sight.from.xy, sight.toward.xy);
  float inside = b * b - a * (dot(sight.from.xy, sight.from.xy) - reach * reach);
  if (inside <= 0.0 || a < 1e-9) return inside > 0.0 ? span : vec2(0.0);
  return vec2(max(span.x, (-b - sqrt(inside)) / a), min(span.y, (-b + sqrt(inside)) / a));
}

vec4 blurredBillows(vec2 coarse, vec2 fine, float turnedPerFrame) {
  return 0.5 + (vec4(coarse, fine) - 0.5) * vec4(vec2(1.0 - smoothstep(0.4, 2.0, turnedPerFrame)), vec2(1.0 - smoothstep(0.13, 0.7, turnedPerFrame)));
}

vec2 spun(vec2 across, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return vec2(c * across.x + s * across.y, c * across.y - s * across.x);
}`;

export function createWhirlClock() {
  let shownAtMs = null;
  return {
    secondsSinceShown(atMs) {
      const passed = (atMs - (shownAtMs ?? atMs)) / 1000;
      shownAtMs = atMs;
      return Math.abs(passed) < JUMPED_SECONDS ? passed : 0;
    },
  };
}

export function createSpin() {
  let turned = [0, 0, 0];
  let turnedPerFrame = [0, 0];
  return {
    turnBy(turns, climbedCells) {
      turnedPerFrame = turnedPerFrame.map((eased, k) => eased + (Math.abs(turns[k]) - eased) * BLUR_EASE);
      turned = [(turned[0] + turns[0]) % TURN, (turned[1] + turns[1]) % TURN, (turned[2] + climbedCells) % CLIMB_CYCLE_CELLS];
      return { uTurned: turned, uTurnedPerFrame: turnedPerFrame };
    },
  };
}

export function seenInCamera({ footLocalKm, upLocal }, { ground, localBasis }) {
  const axes = [...eastAndNorthAt(upLocal), upLocal];
  const offsetLocalKm = subtract(footLocalKm, ground.cameraLocalKm);
  const seenAxes = [localBasis.uLocalRight, localBasis.uLocalUp, localBasis.uLocalForward];
  const axesSeen = axes.map((axis) => seenAxes.map((seen) => dot(axis, seen)));
  const spot = seenAxes.map((seen) => 1000 * dot(offsetLocalKm, seen));
  const inCamera = (metres) => metres.reduce((sum, value, k) => add(sum, scale(axesSeen[k], value)), [0, 0, 0]);
  return {
    axes,
    axesSeen,
    toCamera: axesSeen.flat(),
    offsetLocalKm,
    distanceKm: Math.hypot(...offsetLocalKm),
    spot,
    cornersAround: (reachM, heights, [east, north] = [0, 0]) => [-reachM, reachM].flatMap((x) => [-reachM, reachM].flatMap((y) => heights.map((z) => add(spot, inCamera([east + x, north + y, z]))))),
  };
}
