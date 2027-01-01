import { GAS_PLACING, gasProgram } from './gas-view.js';
import { CLOUD_DARK_BASE_SHARE, CLOUD_LIT_ALBEDO, CLOUD_SKY_LIGHT, GROUND_DETAIL_PERIOD_CELLS } from './shaders.js';
import { lightNearGround } from './craft-view.js';
import { add, cross, dot, normalize, scale, subtract } from './vectors.js';

const COST = { pixels: 100000, steps: 26 };
const MOST_STEPS = 64;
const SUNK_METRES = 60;
const INTO_CLOUDS_METRES = 120;
const FLARE_RADII = 3.2;
const FLARE_METRES = 260;
const LEANS_METRES = 260;
const SNAKES_METRES = 45;
const ROPE_SNAKES_TIMES = 3;
const ROPE_WIDTH_SHARE = 0.3;
const DEBRIS_RADII = 2.6;
const DEBRIS_METRES = 60;
const WIND_METRES_PER_SECOND = 55;
const CLIMB_METRES_PER_SECOND = 22;
const CLIMB_CYCLE_CELLS = 100 * GROUND_DETAIL_PERIOD_CELLS;
const FINE_CLIMB_TIMES = 2.5;
const DEBRIS_CLIMB_TIMES = 1.25;
const FUNNEL_CELL_RADII = 2.2;
const FUNNEL_TURNS_AT_RADII = 2.2;
const DEBRIS_TURNS_AT_RADII = 2;
const JUMPED_SECONDS = 120;
const BLUR_EASE = 0.2;
const TIP_SHARE = 0.16;
const PREPARED_WITHIN_KM = 200;
const SEEN_WITHIN_KM = 70;
const FADES_FROM_SHARE = 0.7;
const HAZE_KM = 30;
const DUST = [0.58, 0.49, 0.38];
const SPRAY = [0.8, 0.84, 0.88];
const SUN_THROUGH_CLEARING = 0.08;
const SUN_THROUGH_STORM = 0.02;
const LIGHT_BETWEEN_CLOUDS = 1.25;
const CLOUD_BASE_ALBEDO = CLOUD_LIT_ALBEDO * CLOUD_DARK_BASE_SHARE;
const SKY_GREY_SHARES = [0.3, 0.5, 0.2];
const NIGHT_GLOW = 0.015;

const TORNADO_FRAGMENT = `#version 300 es
precision highp float;
layout(location = 0) out vec4 outColour;
${GAS_PLACING}
uniform vec4 uFunnel;
uniform vec4 uBends;
uniform vec3 uDebris;
uniform vec3 uTurned;
uniform vec2 uTurnedPerFrame;
uniform vec3 uDebrisAlbedo;
uniform vec3 uSunward;
uniform vec3 uSunlight;
uniform vec3 uSkylight;
uniform float uReach;
uniform float uSeenShare;
const float FLARES_FROM = 0.35;
const float EDGE = 1.35;
const float DENSEST_PER_RADIUS = 5.0;
const float HOLLOW = 0.03;
const float OPAQUE_CLEARNESS = 0.06;

float radiusAt(float share) {
  float flared = clamp((share - FLARES_FROM) / (1.0 - FLARES_FROM), 0.0, 1.0);
  float tapered = uFunnel.x * (0.5 + 0.75 * share + 0.9 * share * share);
  return tapered + uFunnel.w * flared * flared * flared;
}

vec2 middleAt(float share) {
  float free = share * (1.0 - share) * 4.0;
  return uBends.xy * (share * share - 1.0) + uBends.z * free * vec2(sin(share * 6.3 + uBends.w), cos(share * 4.7 + 1.7 * uBends.w));
}

vec2 crossedColumn(Sight sight) {
  vec2 heights = (vec2(-${SUNK_METRES}.0, uFunnel.y + ${INTO_CLOUDS_METRES}.0) - sight.from.z) / (abs(sight.toward.z) < 1e-5 ? 1e-5 : sight.toward.z);
  vec2 span = vec2(max(min(heights.x, heights.y), 0.0), min(max(heights.x, heights.y), sight.farthest));
  float a = dot(sight.toward.xy, sight.toward.xy);
  float b = dot(sight.from.xy, sight.toward.xy);
  float inside = b * b - a * (dot(sight.from.xy, sight.from.xy) - uReach * uReach);
  if (inside <= 0.0 || a < 1e-9) return inside > 0.0 ? span : vec2(0.0);
  return vec2(max(span.x, (-b - sqrt(inside)) / a), min(span.y, (-b + sqrt(inside)) / a));
}

float alongUntilWithin(float metresPast, float closingIn) {
  if (metresPast <= 0.0) return metresPast;
  return closingIn > 1e-4 ? metresPast / closingIn : 1e9;
}

vec4 blurredBillows(vec2 coarse, vec2 fine, float turnedPerFrame) {
  return 0.5 + (vec4(coarse, fine) - 0.5) * vec4(vec2(1.0 - smoothstep(0.4, 2.0, turnedPerFrame)), vec2(1.0 - smoothstep(0.13, 0.7, turnedPerFrame)));
}

vec2 spun(vec2 across, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return vec2(c * across.x + s * across.y, c * across.y - s * across.x);
}

void main() {
  outColour = vec4(0.0);
  Sight sight = sightHere();
  vec2 span = crossedColumn(sight);
  if (span.y <= span.x) return;
  vec2 foot = middleAt(0.0);
  vec3 greyerSky = mix(uSkylight, vec3(dot(uSkylight, vec3(${SKY_GREY_SHARES.join(', ')}))), 0.6);
  float along = span.x;
  float clear = 1.0;
  vec3 seen = vec3(0.0);
  for (int i = 0; i < ${MOST_STEPS} && float(i) < uSteps && along < span.y && clear > OPAQUE_CLEARNESS; i++) {
    vec3 place = sight.from + sight.toward * along;
    float share = clamp(place.z / uFunnel.y, 0.0, 1.0);
    float radius = radiusAt(share);
    vec2 across = place.xy - middleAt(share);
    float distance = length(across);
    float steepness = (3.0 * uFunnel.w / (1.0 - FLARES_FROM) * pow(max(share - FLARES_FROM, 0.0) / (1.0 - FLARES_FROM), 2.0) + 1.2 * uFunnel.x) / uFunnel.y;
    float toFunnel = max((distance - EDGE * radius) / (1.0 + steepness * abs(sight.toward.z)), alongUntilWithin(uFunnel.z * uFunnel.y - place.z, sight.toward.z));
    vec2 debrisAcross = place.xy - foot;
    float debrisDistance = length(debrisAcross);
    float toDebris = uDebris.z > 0.0 ? max(debrisDistance - EDGE * uDebris.x, alongUntilWithin(place.z - EDGE * uDebris.y, -sight.toward.z)) : 1e9;
    float outside = min(toFunnel, toDebris);
    if (outside > 0.0) {
      along += max(outside * 0.9, 0.1 * uFunnel.x);
      continue;
    }
    bool inFunnel = toFunnel <= 0.0;
    bool inDebris = toDebris <= 0.0;
    float stride = (inFunnel ? 0.17 * min(radius, 2.2 * uFunnel.x) : 0.14 * uDebris.x);
    if (!inFunnel) stride = min(stride, max(toFunnel, 0.17 * radius));
    stride = min(stride * (2.5 - 1.5 * clear), span.y - along + 1.0);
    float blocking = 0.0;
    vec3 shining = vec3(0.0);
    if (inFunnel) {
      vec2 drum = spun(across / radius, uTurned.x - 2.4 * log(distance / radius + 0.2) + 5.0 * share);
      vec2 swirls = swirlsAt(vec3(drum * 2.1, place.z / (1.6 * uFunnel.x + 0.6 * radius) - uTurned.z));
      vec2 fine = swirlsAt(vec3(drum * 6.3, place.z / (0.55 * uFunnel.x + 0.3 * radius) - ${FINE_CLIMB_TIMES} * uTurned.z) + swirls.r);
      float billows = dot(blurredBillows(swirls, fine, uTurnedPerFrame.x), vec4(0.5, 0.26, 0.16, 0.08));
      float ragged = mix(0.9, 0.3, smoothstep(0.7, 1.0, share));
      float wall = distance / radius + ragged * (billows - 0.5);
      float tip = smoothstep(0.0, ${TIP_SHARE}, place.z / uFunnel.y - uFunnel.z + 0.1 * (billows - 0.5));
      float thickness = (1.0 - smoothstep(0.72, 1.05, wall)) * mix(HOLLOW, 1.0, smoothstep(0.15, 0.6, distance / radius)) * tip;
      thickness *= 1.0 - smoothstep(0.75, 1.05, place.z / uFunnel.y + 0.25 * (billows - 0.5));
      float facing = 0.5 + 0.5 * dot(across / max(distance, 1.0), uSunward.xy);
      float intoCloud = smoothstep(0.2, 0.85, share);
      float relief = mix(0.6 + 0.8 * (1.0 - billows), 1.0, intoCloud);
      vec3 skyBelowCloud = mix(uSkylight, greyerSky, 1.0 - intoCloud) * mix(1.0 + 0.3 * facing, 1.0, intoCloud);
      float extinction = thickness * DENSEST_PER_RADIUS / radius;
      blocking += extinction;
      shining += extinction * ${CLOUD_BASE_ALBEDO} * relief * (uSunlight * facing * facing * (1.0 - intoCloud) + skyBelowCloud);
    }
    if (inDebris) {
      vec2 drum = spun(debrisAcross / uDebris.x, uTurned.y - 1.8 * log(debrisDistance / uDebris.x + 0.25));
      vec2 swirls = swirlsAt(vec3(drum * 2.7, place.z / (0.8 * uDebris.y) - ${DEBRIS_CLIMB_TIMES} * uTurned.z) + 7.0);
      float billows = dot(blurredBillows(swirls, swirls, uTurnedPerFrame.y).xy, vec2(0.6, 0.4));
      float height = max(place.z, 0.0) / uDebris.y;
      float skirt = (1.0 - smoothstep(0.3, 0.9, debrisDistance / uDebris.x + 0.9 * (billows - 0.5))) * (1.0 - smoothstep(0.1, 0.9, height + 0.9 * (billows - 0.5)));
      float facing = 0.5 + 0.5 * dot(debrisAcross / max(debrisDistance, 1.0), uSunward.xy);
      float extinction = uDebris.z * skirt * smoothstep(0.05, 0.4, debrisDistance / uDebris.x) * 4.5 / uDebris.x;
      blocking += extinction;
      shining += extinction * uDebrisAlbedo * (0.5 + billows) * (uSunlight * (0.3 + 0.7 * facing) + greyerSky);
    }
    if (blocking > 0.0) {
      float covered = 1.0 - exp(-blocking * stride);
      seen += clear * covered * shining / blocking;
      clear *= 1.0 - covered;
    }
    along += stride;
  }
  if (clear >= 1.0) return;
  float opacity = min((1.0 - clear) / (1.0 - OPAQUE_CLEARNESS), 1.0);
  outColour = vec4(min(seen / (1.0 - clear), 1.0), 1.0) * opacity * uSeenShare;
}`;

const fadeAfter = (distanceKm) => Math.min(1, Math.max(0, (SEEN_WITHIN_KM - distanceKm) / (SEEN_WITHIN_KM * (1 - FADES_FROM_SHARE))));

const smoothstep = (from, to, value) => {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};

function skylightUnderClouds(tint, sunHeight) {
  const grey = dot(tint, SKY_GREY_SHARES);
  return tint.map((value) => 0.5 * (grey + value) * CLOUD_SKY_LIGHT * smoothstep(-0.15, 0.1, sunHeight));
}

function sunThroughClouds({ sunLocal, upLocal, clearingLocal }) {
  const alongGround = subtract(sunLocal, scale(upLocal, dot(sunLocal, upLocal)));
  const throughClearing = Math.max(0, dot(alongGround, clearingLocal)) / Math.max(1e-3, Math.hypot(...alongGround));
  return SUN_THROUGH_STORM + (SUN_THROUGH_CLEARING - SUN_THROUGH_STORM) * throughClearing;
}

function shapeOf({ radiusM, heightM, reachedGround, thinned, shape, overWater }, seconds) {
  const radius = radiusM * (1 - (1 - ROPE_WIDTH_SHARE) * thinned);
  const leanAngle = 2 * Math.PI * shape;
  const lean = LEANS_METRES * (0.4 + thinned);
  const touched = Math.max(0, reachedGround - 0.75) * 4 * (1 - thinned);
  const debrisM = [DEBRIS_METRES + DEBRIS_RADII * radius, 0.45 * DEBRIS_METRES + 1.1 * radius].map((size) => size * (0.5 + 0.5 * touched));
  const flareM = FLARE_METRES + FLARE_RADII * radius;
  return {
    reachM: Math.max(flareM + 2.3 * radius, debrisM[0]) * 1.35 + lean,
    uniforms: {
      uFunnel: [radius, heightM, 1 - (1 + TIP_SHARE) * reachedGround, flareM],
      uBends: [lean * Math.cos(leanAngle), lean * Math.sin(leanAngle), SNAKES_METRES * (1 + (ROPE_SNAKES_TIMES - 1) * thinned) + 0.2 * radius, 20 * shape + 0.06 * seconds],
      uDebris: [...debrisM, touched],
      uDebrisAlbedo: overWater ? SPRAY : DUST,
    },
  };
}

export function createTornadoView(gl, gasView) {
  const program = gasProgram(gl, TORNADO_FRAGMENT);
  let seconds = 0;
  let turned = [0, 0, 0];
  let turnedPerFrame = [0, 0];
  let shownAtMs = null;

  function secondsSinceShown(atMs) {
    const passed = (atMs - (shownAtMs ?? atMs)) / 1000;
    shownAtMs = atMs;
    return Math.abs(passed) < JUMPED_SECONDS ? passed : 0;
  }

  function turnOn(passedSeconds, { southern }, { uFunnel: [radius], uDebris: [debrisM] }) {
    seconds += passedSeconds;
    const wind = (southern ? -1 : 1) * WIND_METRES_PER_SECOND * passedSeconds;
    const turns = [wind / (FUNNEL_TURNS_AT_RADII * radius), wind / (DEBRIS_TURNS_AT_RADII * debrisM)];
    turnedPerFrame = turnedPerFrame.map((eased, k) => eased + (Math.abs(turns[k]) - eased) * BLUR_EASE);
    turned = [
      (turned[0] + turns[0]) % (2 * Math.PI),
      (turned[1] + turns[1]) % (2 * Math.PI),
      (turned[2] + (CLIMB_METRES_PER_SECOND * passedSeconds) / (FUNNEL_CELL_RADII * radius)) % CLIMB_CYCLE_CELLS,
    ];
  }

  function gasOf(tornado, { ground, localBasis, light, still }) {
    const { footLocalKm, upLocal, sunLocal } = tornado;
    const east = normalize(cross([0, 0, 1], upLocal));
    const axes = [east, cross(upLocal, east), upLocal];
    const offsetLocalKm = subtract(footLocalKm, ground.cameraLocalKm);
    const distanceKm = Math.hypot(...offsetLocalKm);
    const seenAxes = [localBasis.uLocalRight, localBasis.uLocalUp, localBasis.uLocalForward];
    const toCamera = axes.flatMap((axis) => seenAxes.map((seen) => dot(axis, seen)));
    const inCamera = (vector) => [0, 1, 2].map((axis) => vector.reduce((sum, value, k) => sum + value * toCamera[k * 3 + axis], 0));
    const spot = seenAxes.map((seen) => 1000 * dot(offsetLocalKm, seen));
    const passedSeconds = secondsSinceShown(tornado.atMs);
    const { reachM, uniforms } = shapeOf(tornado, seconds);
    turnOn(still ? 0 : passedSeconds, tornado, uniforms);
    const sides = [-reachM, reachM];
    const heights = [-SUNK_METRES, tornado.heightM + INTO_CLOUDS_METRES];
    const { direct } = lightNearGround({ up: upLocal, sunward: sunLocal }, ground.body, ground);
    const underClouds = skylightUnderClouds(ground.settings.air.tint, dot(upLocal, sunLocal));
    const sunThrough = sunThroughClouds(tornado);
    return {
      program,
      cost: COST,
      offsetKm: tornado.offsetKm,
      corners: sides.flatMap((x) => sides.flatMap((y) => heights.map((z) => add(spot, inCamera([x, y, z]))))),
      uniforms: {
        ...uniforms,
        uOffset: spot,
        uToCamera: toCamera,
        uReach: reachM,
        uTurned: turned,
        uTurnedPerFrame: turnedPerFrame,
        uSunward: axes.map((axis) => dot(axis, sunLocal)),
        uSunlight: light.map((value) => value * sunThrough * direct),
        uSkylight: light.map((value, k) => value * (underClouds[k] * LIGHT_BETWEEN_CLOUDS + NIGHT_GLOW)),
        uSeenShare: Math.exp(-distanceKm / HAZE_KM) * fadeAfter(distanceKm),
      },
    };
  }

  function draw(tornado, { view, width, height, groundDepth, cloudsBefore, ...lit }) {
    const distanceKm = Math.hypot(...tornado.offsetKm);
    if (distanceKm > PREPARED_WITHIN_KM) return;
    gasView.prepare([program]);
    if (program.waiting() || !gasView.readyToLayOver() || distanceKm > SEEN_WITHIN_KM) return;
    gasView.draw(
      { fireballs: null, flames: [gasOf(tornado, lit)] },
      { view, width, height, groundDepth, drawInto: null, cloudsBefore, solids: [], planes: [1, 2] },
    );
  }

  return { draw };
}
