import { lightNearGround } from './craft-view.js';
import { WANDERS, wanderedMetres } from './dust-devils.js';
import { GAS_PLACING, GAS_UNITS, GROUND_SEEN, gasProgram } from './gas-view.js';
import { createByteTarget, setUniforms } from './gl.js';
import { CLEAR_SKY_LIGHT, SKY_BRIGHTNESS } from './shaders.js';
import { add, dot, normalize, scale, subtract } from './vectors.js';
import { createSpin, createWhirlClock, seenInCamera, WHIRL_MARCHING } from './whirl-view.js';

const COST = { nearest: { pixels: 30000, steps: 22 }, others: { pixels: 14000, steps: 18 } };
const MOST_STEPS = 48;
const MOST_DRAWN = 5;
const MOST_SHADOWS = 3;
const SHADOW_MAP = [384, 64];
const MOST_TRACKS = 5;
const SMALLEST_PIXELS = 4;
const SHADOWED_PIXELS = 10;
const SHADOWS_FROM_SUN_HEIGHT = 0.12;
const COMES_INTO_VIEW_TIMES = 1.6;
const SEEN_WITHIN_KM = 30;
const FADES_FROM_KM = 22;
const TRACKS_FADE_KM = [3, 9];
const SUNK_METRES = 1;
const SUNK_RADII = 0.25;
const WIND_METRES_PER_SECOND = 13;
const CLIMB_METRES_PER_SECOND = 4;
const CELL_RADII = 3.4;
const WIDEST_RADII = 2.3;
const FOOT_RADII = 1.75;
const LEANS_SHARE = 0.16;
const LEANS_WITH_DRIFT = 0.012;
const SNAKES_RADII = 0.9;
const DUST = [0.93, 0.7, 0.42];
const TRACK_DARKENS = 0.13;
const SHADOW_DARKNESS = 0.8;
const UNEVEN_METRES = 30;
const UNEVEN_SHARE = 0.08;
const SPREADS_WITH_DISTANCE = 0.01;
const BOX_STRIP_CORNERS = 14;
const SKY_GLOW_SHARE = 0.3;

const SHAPE = `
float radiusAt(float z, vec4 column) {
  float share = clamp(z / column.y, 0.0, 1.0);
  float skirt = exp(-max(z, 0.0) / (0.55 * column.x));
  return column.x * (0.55 + 0.35 * share + 0.9 * share * share + 1.1 * skirt);
}

vec2 middleAt(float z, vec4 column, vec4 bends) {
  float share = clamp(z / column.y, 0.0, 1.0);
  return bends.xy * share * share + bends.z * share * vec2(sin(share * 5.3 + bends.w), cos(share * 4.1 + 1.7 * bends.w));
}

float opticalDepthAt(float share, vec4 column) {
  return column.z * mix(1.0, 0.4, smoothstep(0.0, 0.5, share)) * (1.0 - smoothstep(0.45, 1.0, share));
}`;

const COLUMN_FRAGMENT = `#version 300 es
precision highp float;
layout(location = 0) out vec4 outColour;
${GAS_PLACING}
${WHIRL_MARCHING}
${SHAPE}
uniform vec2 uGroundSlope;
uniform float uSunk;
uniform vec4 uColumn;
uniform vec4 uBends;
uniform vec3 uTurned;
uniform vec2 uTurnedPerFrame;
uniform vec3 uSunward;
uniform vec3 uSunlight;
uniform vec3 uSkylight;
uniform vec3 uGroundlight;
uniform vec3 uAirLight;
uniform float uAirClear;
uniform float uReach;
uniform float uSlope;
uniform float uSeenShare;
const float EDGE = 1.3;
const float SKIRT_SLOPE = 2.2;
const float HOLLOW = 0.45;
const float OPAQUE_CLEARNESS = 0.03;

float sunThroughDust(vec2 across, float radius, float extinction, float heightLeft) {
  float level = max(length(uSunward.xy), 0.02);
  float toward = dot(across, uSunward.xy) / level;
  float chord = -toward + sqrt(max(toward * toward + radius * radius - dot(across, across), 0.0));
  return exp(-0.9 * extinction * min(chord / level, 0.5 * heightLeft / max(uSunward.z, 0.05)));
}

void main() {
  outColour = vec4(0.0);
  Sight sight = sightHere();
  vec2 span = crossedColumn(sight, -uColumn.x, uColumn.y, uReach);
  if (span.y <= span.x) return;
  float sideways = length(sight.toward.xy);
  float skirtTop = 2.5 * uColumn.x;
  float forward = pow(max(dot(sight.toward, uSunward), 0.0), 4.0);
  vec3 sunlight = uSunlight * (0.82 + 0.75 * forward);
  float along = span.x;
  float clear = 1.0;
  vec3 seen = vec3(0.0);
  float entering = 0.5 + 0.5 * sight.jitter;
  for (int i = 0; i < ${MOST_STEPS} && float(i) < 1.5 * uSteps && along < span.y && clear > OPAQUE_CLEARNESS; i++) {
    vec3 place = sight.from + sight.toward * along;
    float share = clamp(place.z / uColumn.y, 0.0, 1.0);
    float radius = radiusAt(place.z, uColumn);
    vec2 across = place.xy - middleAt(place.z, uColumn, uBends);
    float distance = length(across);
    float outside = distance - EDGE * radius;
    if (outside > 0.0) {
      bool low = place.z < skirtTop;
      float stride = outside / (sideways + (low ? uSlope + SKIRT_SLOPE : uSlope) * abs(sight.toward.z));
      if (!low && sight.toward.z < 0.0) stride = min(stride, (place.z - 0.9 * skirtTop) / -sight.toward.z);
      along += max(stride, 0.15 * uColumn.x);
      continue;
    }
    float stride = min(0.16 * radius * (1.0 + 0.04 * float(i)) * entering, span.y - along);
    entering = 1.0;
    vec2 drum = spun(across / radius, uTurned.x - 2.2 * log(distance / radius + 0.25) + 4.0 * share);
    float climbed = place.z / (${CELL_RADII.toFixed(1)} * uColumn.x) - uTurned.z;
    vec2 swirls = swirlsAt(vec3(drum * 1.9, climbed));
    vec2 fine = swirlsAt(vec3(drum * 5.2, 2.0 * climbed) + swirls.r);
    float billows = dot(blurredBillows(swirls, fine, uTurnedPerFrame.x), vec4(0.4, 0.25, 0.22, 0.13));
    float wall = distance / radius + 1.5 * (billows - 0.5);
    float dusty = (1.0 - smoothstep(0.5, 1.08, wall)) * mix(HOLLOW, 1.0, smoothstep(0.05, 0.6, distance / radius));
    dusty *= clamp(7.0 * billows - 2.5, 0.06, 3.0);
    dusty *= 1.0 - smoothstep(0.5, 1.0, share + 0.5 * (billows - 0.5));
    dusty *= smoothstep(-uSunk, 0.0, place.z - dot(uGroundSlope, place.xy));
    float evenly = opticalDepthAt(share, uColumn) / (1.3 * radius);
    float extinction = evenly * dusty;
    if (extinction > 0.0) {
      float lit = sunThroughDust(across, radius, evenly, uColumn.y - place.z) * (1.3 - 0.6 * billows);
      vec3 shining = sunlight * lit + uSkylight + uGroundlight * (1.0 - share);
      float covered = 1.0 - exp(-extinction * stride);
      seen += clear * covered * shining;
      clear *= 1.0 - covered;
    }
    along += stride + 1e-3;
  }
  if (clear >= 1.0) return;
  float opacity = min((1.0 - clear) / (1.0 - OPAQUE_CLEARNESS), 1.0);
  vec3 colour = mix(uAirLight, seen / (1.0 - clear), uAirClear);
  float brightest = max(max(colour.r, colour.g), max(colour.b, 1.0));
  outColour = vec4(colour / brightest, 1.0) * opacity * uSeenShare;
}`;

const COLUMN_LAID_OVER_FRAGMENT = `#version 300 es
precision highp float;
out vec4 outColour;
in vec2 vUv;
uniform sampler2D uGas;
uniform vec2 uBoxCorner;
uniform float uCoarseness;
uniform vec2 uFilled;
uniform sampler2D uClearToGas;
uniform float uCloudsBefore;
uniform vec2 uScreen;
uniform vec2 uTanHalf;
uniform vec3 uFrom;
uniform float uPastColumn;
uniform mat3 uToCamera;
uniform float uFootRadius;
${GROUND_SEEN}
const float SMOOTHED_TEXELS = 0.5;
uniform vec2 uGroundSlope;
uniform float uSunk;

float alongUntilSunk(vec3 from, vec3 toward) {
  float above = from.z - dot(uGroundSlope, from.xy) + uSunk;
  float sinking = dot(uGroundSlope, toward.xy) - toward.z;
  return sinking > 1e-5 ? max(above, 0.0) / sinking : 1e9;
}

float shareBeforeGround(float ahead) {
  vec3 seen = vec3((gl_FragCoord.xy / uScreen * 2.0 - 1.0) * uTanHalf, 1.0);
  float stretched = length(seen);
  float metres = ahead * stretched;
  vec3 from = uFrom;
  vec3 toward = seen / stretched * uToCamera;
  float a = max(dot(toward.xy, toward.xy), 1e-6);
  float closest = -dot(from.xy, toward.xy) / a;
  vec2 missing = from.xy + toward.xy * closest;
  float missed = dot(missing, missing);
  float halfway = sqrt(max(uFootRadius * uFootRadius - missed, 0.01 * uFootRadius * uFootRadius) / a);
  float enters = max(closest - halfway, 0.0);
  float leaves = max(min(closest + halfway, enters + alongUntilSunk(from + toward * enters, toward)), enters + 0.1);
  return clamp((metres - enters) / (leaves - enters), 0.0, 1.0);
}

void main() {
  vec2 texel = (gl_FragCoord.xy - uBoxCorner) / uCoarseness;
  vec4 pair = clamp(texel.xyxy + SMOOTHED_TEXELS * vec4(1.0, -1.0, -1.0, 1.0), vec4(0.5), uFilled.xyxy - 0.5) / uScreen.xyxy;
  vec4 gas = 0.5 * (textureLod(uGas, pair.xy, 0.0) + textureLod(uGas, pair.zw, 0.0));
  if (gas.a <= 0.0) discard;
  float ahead = groundMetresAt(gl_FragCoord.xy);
  if (ahead < uPastColumn) gas *= (1.0 - pow(max(1.0 - gas.a, 1e-3), shareBeforeGround(ahead))) / gas.a;
  if (uCloudsBefore > 0.0) gas *= mix(1.0, textureLod(uClearToGas, vUv, 0.0).r, uCloudsBefore);
  outColour = gas;
}`;

const MARK_VERTEX = `#version 300 es
precision highp float;
uniform vec2 uTanHalf;
uniform vec3 uBoxMiddle;
uniform mat3 uBoxHalves;

void main() {
  int corner = 1 << gl_VertexID;
  vec3 side = vec3((0x287a & corner) != 0, (0x02af & corner) != 0, (0x31e3 & corner) != 0) * 2.0 - 1.0;
  vec3 seen = uBoxMiddle + uBoxHalves * side;
  gl_Position = vec4(seen.xy / uTanHalf, 0.0, seen.z);
}`;

const markFragment = (darkness) => `#version 300 es
precision highp float;
out vec4 outColour;
${GROUND_SEEN}
uniform vec2 uScreen;
uniform vec2 uTanHalf;
uniform vec3 uAirLight;
uniform float uHazePerMetre;
const float FARTHEST_MARKED_METRES = 60000.0;
${darkness}

void main() {
  float ahead = groundMetresAt(gl_FragCoord.xy);
  if (ahead > FARTHEST_MARKED_METRES) discard;
  vec3 ground = vec3((gl_FragCoord.xy / uScreen * 2.0 - 1.0) * uTanHalf, 1.0) * ahead;
  float metres = length(ground);
  float darkened = darknessOver(ground, metres);
  if (darkened <= 0.001) discard;
  outColour = vec4(uAirLight * darkened * (1.0 - exp(-metres * uHazePerMetre)), darkened);
}`;

const TRACK_FRAGMENT = markFragment(`
uniform float uPixelAngle;
uniform vec3 uUpSeen;
uniform vec4 uTrack;
uniform vec4 uTrackPath;
uniform vec3 uTrackAlong;
uniform vec3 uTrackAside;
const float TRACK_FORMS_OVER_RADII = 2.0;
const vec2 WANDERS_METRES = vec2(${WANDERS.metres.map((value) => value.toFixed(1)).join(', ')});
const vec2 WANDERS_PER_METRE = vec2(${WANDERS.perMetre.map((value) => value.toFixed(8)).join(', ')});

float darknessOver(vec3 ground, float metres) {
  float along = uTrack.x + dot(ground, uTrackAlong);
  if (along < 0.0 || along > uTrackPath.w) return 0.0;
  float aside = uTrack.y + dot(ground, uTrackAside);
  vec2 waves = WANDERS_PER_METRE * along + uTrackPath.xy;
  float bent = uTrackPath.z * dot(WANDERS_METRES, sin(waves));
  float steepness = uTrackPath.z * dot(WANDERS_METRES * WANDERS_PER_METRE, cos(waves));
  float from = abs(aside - bent) / sqrt(1.0 + steepness * steepness);
  vec3 toward = ground / metres;
  float grazing = dot(toward, uTrackAside) / max(abs(dot(toward, uUpSeen)), 0.01);
  float footprint = 0.7 * metres * uPixelAngle * sqrt(1.0 + grazing * grazing);
  float halfWidth = uTrack.z * (1.0 + 0.2 * sin(9.0 * waves.x + 2.0 * sin(5.0 * waves.y)));
  float halfSeen = max(halfWidth, footprint);
  float faded = 1.0 - smoothstep(${(0.6 * TRACKS_FADE_KM[1] * 1000).toFixed(1)}, ${(TRACKS_FADE_KM[1] * 1000).toFixed(1)}, abs(along - uTrack.x));
  return uTrack.w * faded * (1.0 - smoothstep(0.45, 1.25, from / halfSeen)) * halfWidth / halfSeen * smoothstep(0.0, 5.0 * uTrack.z, along) * smoothstep(0.0, TRACK_FORMS_OVER_RADII * uTrack.z, uTrackPath.w - along);
}`);

const SHADOW_MAP_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColour;
${SHAPE}
uniform vec4 uColumn;
uniform vec4 uBends;
uniform vec4 uShadowCast;
uniform vec2 uShadowAlong;
uniform vec4 uShadowSpans;
const int DUST_SAMPLES = 12;
const float DUST_SPREAD = 1.6;
const float WIDTH_PER_RADIUS = 1.4;
const float GAP_COVERED = 0.35;

void main() {
  vec2 perHeight = uShadowCast.xy;
  float level = max(length(perHeight), 1e-3);
  vec2 downSun = uShadowAlong;
  vec2 spot = mix(uShadowSpans.xz, uShadowSpans.yw, vUv);
  vec2 atFootLevel = downSun * spot.x + vec2(-downSun.y, downSun.x) * spot.y;
  float shading = clamp(dot(atFootLevel, downSun) / level, 0.0, uColumn.y);
  for (int i = 0; i < 2; i++) shading = clamp(dot(atFootLevel - middleAt(shading, uColumn, uBends), downSun) / level, 0.0, uColumn.y);
  float lowest = max(shading - uShadowCast.w, 0.0);
  float span = min(shading + uShadowCast.w, uColumn.y) - lowest;
  vec2 before = perHeight * lowest + middleAt(lowest, uColumn, uBends);
  float dust = 0.0;
  for (int i = 0; i < DUST_SAMPLES; i++) {
    float share = (float(i) + 0.5) / float(DUST_SAMPLES);
    float height = lowest + span * share * share;
    float radius = radiusAt(height, uColumn);
    vec2 middle = perHeight * height + middleAt(height, uColumn, uBends);
    vec2 gap = (i == 0 ? 2.0 : 1.0) * (middle - before);
    before = middle;
    vec2 across = atFootLevel - middle;
    float alongGap = dot(across, gap);
    float stretched = radius * radius + GAP_COVERED * dot(gap, gap);
    float apart = dot(across, across) - GAP_COVERED * alongGap * alongGap / stretched;
    dust += share * opticalDepthAt(height / uColumn.y, uColumn) / sqrt(stretched) * exp(-DUST_SPREAD * apart / (radius * radius));
  }
  dust *= 2.0 * span / float(DUST_SAMPLES) * uShadowCast.z / WIDTH_PER_RADIUS;
  outColour = vec4(1.0 - exp(-dust));
}`;

const SHADOW_FRAGMENT = markFragment(`
uniform sampler2D uShadowMap;
uniform vec3 uFoot;
uniform mat3 uToCamera;
uniform vec4 uShadowCast;
uniform vec2 uShadowAlong;
uniform vec4 uShadowSpans;
uniform float uShadowMapRow;
uniform float uSunShare;

float darknessOver(vec3 ground, float metres) {
  vec3 place = (ground - uFoot) * uToCamera;
  vec2 atFootLevel = place.xy + uShadowCast.xy * place.z;
  vec2 spot = vec2(dot(atFootLevel, uShadowAlong), dot(atFootLevel, vec2(-uShadowAlong.y, uShadowAlong.x)));
  vec2 share = (spot - uShadowSpans.xz) / (uShadowSpans.yw - uShadowSpans.xz);
  if (any(lessThan(share, vec2(0.0))) || any(greaterThan(share, vec2(1.0)))) return 0.0;
  float acrossMap = clamp(share.y, ${(0.5 / SHADOW_MAP[1]).toFixed(7)}, ${(1 - 0.5 / SHADOW_MAP[1]).toFixed(7)});
  return uSunShare * textureLod(uShadowMap, vec2(share.x, (uShadowMapRow + acrossMap) / ${MOST_SHADOWS.toFixed(1)}), 0.0).r;
}`);

const held = (value) => Math.min(1, Math.max(0, value));
const smoothstep = (from, to, value) => {
  const share = held((value - from) / (to - from));
  return share * share * (3 - 2 * share);
};
const mixed = (a, b, share) => a.map((value, k) => value + (b[k] - value) * share);

function airAlong({ settings: { air }, frame }, { offsetLocalKm, distanceKm }, sunLocal) {
  const ray = normalize(add(scale(offsetLocalKm, 1 / distanceKm), scale(frame.up, 0.02)));
  const sunHeight = dot(sunLocal, frame.up);
  const density = Math.exp(-Math.max(frame.altitudeKm, 0) / 2 / air.scaleKm);
  const level = Math.max(dot(ray, frame.up), 0);
  const lowSun = 1 - smoothstep(0, 0.35, sunHeight);
  const day = smoothstep(-0.15, 0.05, sunHeight);
  const towardSun = Math.max(dot(ray, sunLocal), 0);
  const spread = (1 - Math.exp((-0.35 * density) / (level + 0.05))) * day * SKY_BRIGHTNESS;
  const glow = density * day * (0.5 * towardSun ** 12 + 0.15 * towardSun ** 3);
  const tint = mixed(air.tint, air.sunset, lowSun * (1 - level) ** 3);
  const glowing = mixed(air.glow, air.sunset, lowSun);
  const hazePerKm = density / air.hazeKm;
  return { light: tint.map((value, k) => value * spread + glowing[k] * glow), clear: Math.exp(-distanceKm * hazePerKm), hazePerMetre: hazePerKm / 1000 };
}

function sunlightAt(upLocal, sunLocal, { tint }) {
  const airmass = 1 / (Math.max(dot(sunLocal, upLocal), 0) + 0.04);
  return tint.map((value) => Math.exp(-airmass * 0.06 * (1 - 0.8 * value)));
}

function shapeOf({ radiusM, heightM, opticalDepth, blows, metresPerSecond, alongLocal, shape }, axes) {
  const height = heightM * (0.45 + 0.55 * blows);
  const lean = height * (LEANS_SHARE * (0.3 + shape) + LEANS_WITH_DRIFT * metresPerSecond);
  const snake = SNAKES_RADII * radiusM * (0.6 + shape);
  const column = [radiusM, height, opticalDepth * blows, 0];
  const bends = [lean * dot(alongLocal, axes[0]), lean * dot(alongLocal, axes[1]), snake, 20 * shape];
  return { column, bends, leansPerHeight: (2 * lean + 5 * snake) / height, halfM: 2.2 * radiusM + snake, reachM: lean + 1.5 * snake + WIDEST_RADII * radiusM, slope: (2 * lean + 7 * snake + 2.5 * radiusM) / height };
}

function shadowCastBy({ seen, column: [radiusM, heightM], leansPerHeight }, sunLocal) {
  const [east, north, up] = seen.axes.map((axis) => dot(axis, sunLocal));
  const crossingPerHeight = Math.hypot(east, north) / up - leansPerHeight;
  const shadesOverM = crossingPerHeight > 0 ? Math.min((WIDEST_RADII * radiusM) / crossingPerHeight, heightM) : heightM;
  return [-east / up, -north / up, 1 / up, shadesOverM];
}

const unevenWithin = (metres) => UNEVEN_METRES + UNEVEN_SHARE * metres;

function boxSpanning(from, axes, spans) {
  const halves = axes.map((axis, k) => scale(axis, (spans[k][1] - spans[k][0]) / 2));
  const uBoxMiddle = axes.reduce((middle, axis, k) => add(middle, scale(axis, (spans[k][0] + spans[k][1]) / 2)), from);
  return { uBoxMiddle, uBoxHalves: halves.flat() };
}

const rankedBy = (size) => (a, b) => size(b) - size(a);

function aboveTheRest(entries, size, most, smallest) {
  const ranked = [...entries].sort(rankedBy(size));
  const least = Math.max(smallest, ranked[most] ? size(ranked[most]) : 0);
  return ranked.slice(0, most).filter((entry) => size(entry) > least).map((entry) => ({ ...entry, above: least, size: size(entry) }));
}

export function createDustDevilView(gl, { emptyVao, gasView }) {
  const columnProgram = gasProgram(gl, COLUMN_FRAGMENT);
  const columnLaidOver = gasProgram(gl, COLUMN_LAID_OVER_FRAGMENT);
  const trackProgram = gasProgram(gl, TRACK_FRAGMENT, { vertex: MARK_VERTEX });
  const shadowMapProgram = gasProgram(gl, SHADOW_MAP_FRAGMENT);
  const shadowProgram = gasProgram(gl, SHADOW_FRAGMENT, { vertex: MARK_VERTEX });
  const programs = [columnProgram, columnLaidOver, trackProgram, shadowMapProgram, shadowProgram];
  let shadowMap = null;
  const clock = createWhirlClock();
  const spins = new Map();

  function turnAll(devils, passedSeconds) {
    const blowing = new Set(devils.map(({ id }) => id));
    for (const id of spins.keys()) if (!blowing.has(id)) spins.delete(id);
    return new Map(devils.map(({ id, radiusM, turnsLeft }) => {
      if (!spins.has(id)) spins.set(id, createSpin());
      const turn = ((turnsLeft ? 1 : -1) * WIND_METRES_PER_SECOND * passedSeconds) / radiusM;
      return [id, spins.get(id).turnBy([turn, turn], (CLIMB_METRES_PER_SECOND * passedSeconds) / (CELL_RADII * radiusM))];
    }));
  }

  function seenDevils(devils, scene) {
    const placed = devils.map((devil) => {
      const seen = seenInCamera(devil, scene);
      return { devil, seen, ...shapeOf(devil, seen.axes) };
    }).filter(({ seen }) => seen.distanceKm < SEEN_WITHIN_KM);
    const pixelsTall = ({ column, seen }) => column[1] / 1000 / seen.distanceKm / scene.view.pixelAngle;
    return aboveTheRest(placed, pixelsTall, MOST_DRAWN, SMALLEST_PIXELS);
  }

  function gasOf({ devil, seen, column, bends, halfM, reachM, slope, size, above }, nearest, turning, { ground, sunLocal, light, view, width, height, groundDepth }) {
    const { axes, toCamera, spot, distanceKm, cornersAround } = seen;
    const { upLocal, groundSlope } = devil;
    const sunk = SUNK_METRES + SUNK_RADII * column[0];
    const placing = { uOffset: spot, uToCamera: toCamera, uGroundSlope: groundSlope, uSunk: sunk };
    const sunHeight = dot(upLocal, sunLocal);
    const { air } = ground.settings;
    const { direct, belowColour } = lightNearGround({ up: upLocal, sunward: sunLocal }, ground.body, ground);
    const sunlight = sunlightAt(upLocal, sunLocal, air);
    const lit = (values) => values.map((value, k) => value * DUST[k] * light[k]);
    const around = airAlong(ground, seen, sunLocal);
    return {
      program: columnProgram,
      cost: nearest ? COST.nearest : COST.others,
      offsetKm: devil.offsetKm,
      corners: [...cornersAround(halfM, [-column[0]]), ...cornersAround(halfM, [column[1]], bends)],
      uniforms: {
        ...turning,
        ...placing,
        uGroundOn: 0,
        uColumn: column,
        uBends: bends,
        uReach: reachM,
        uSlope: slope,
        uSunward: axes.map((axis) => dot(axis, sunLocal)),
        uSunlight: lit(sunlight.map((value) => value * direct * smoothstep(0, 0.3, sunHeight))),
        uSkylight: lit(air.tint.map((value) => value * (CLEAR_SKY_LIGHT + SKY_GLOW_SHARE * SKY_BRIGHTNESS) * 0.5 * smoothstep(-0.15, 0.1, sunHeight))),
        uGroundlight: lit(belowColour),
        uAirLight: around.light.map((value, k) => value * light[k]),
        uAirClear: around.clear,
        uSeenShare: smoothstep(above, above * COMES_INTO_VIEW_TIMES, size) * (1 - smoothstep(FADES_FROM_KM, SEEN_WITHIN_KM, distanceKm)),
      },
      laidOverWith: { overlay: columnLaidOver, groundDepth, overlayUniforms: { ...placing, uFrom: seen.axesSeen.map((axis) => -dot(axis, spot)), uPastColumn: 1000 * distanceKm + 4 * FOOT_RADII * column[0], uFootRadius: FOOT_RADII * column[0], uScreen: [width, height], uTanHalf: view.tanHalf } },
    };
  }

  function trackOf({ startUp, along, aside, path, radiusM, trackDarkness, leftShare, travelledM }, { ground, localBasis }, groundRadiusKm) {
    const metresPerMetre = ground.body.radiusKm / groundRadiusKm;
    const fromStart = scale(subtract(ground.cameraLocalKm, scale(startUp, groundRadiusKm)), 1000 * metresPerMetre);
    const [alongHere, asideHere, aboveHere] = [along, aside, startUp].map((axis) => dot(fromStart, axis));
    const nearestAlong = Math.min(Math.max(alongHere, 0), travelledM);
    const awayM = Math.hypot(alongHere - nearestAlong, asideHere - wanderedMetres(nearestAlong, path));
    const inCamera = (axis) => [localBasis.uLocalRight, localBasis.uLocalUp, localBasis.uLocalForward].map((seen) => dot(axis, seen) * metresPerMetre);
    const reachM = 1000 * TRACKS_FADE_KM[1];
    const stretch = [Math.max(-alongHere, -reachM), Math.min(travelledM - alongHere, reachM)];
    const sideways = path.bends * WANDERS.metres.reduce((sum, metres) => sum + metres, 0) + 2 * radiusM + SPREADS_WITH_DISTANCE * (awayM + stretch[1] - stretch[0]);
    const uneven = unevenWithin(awayM + Math.max(...stretch.map(Math.abs)));
    const groundHere = -1000 * ground.aboveGroundKm;
    const [alongSeen, asideSeen, upSeen] = [along, aside, startUp].map(inCamera);
    return {
      darkens: TRACK_DARKENS * trackDarkness * leftShare * (1 - smoothstep(...TRACKS_FADE_KM, awayM / 1000)),
      from: [alongHere, asideHere, 0.9 * radiusM],
      uniforms: {
        uTrackPath: [...path.phases, path.bends, travelledM],
        uTrackAlong: alongSeen,
        uTrackAside: asideSeen,
        ...boxSpanning([0, 0, 0], [alongSeen, asideSeen, upSeen], [stretch, [-asideHere - sideways, -asideHere + sideways], [groundHere - uneven, groundHere + uneven]]),
      },
    };
  }

  function shadowOf({ seen, column, bends, leansPerHeight, reachM, size, above }, row, sunLocal, sunShare) {
    const [eastSeen, northSeen, upSeen] = seen.axesSeen;
    const cast = shadowCastBy({ seen, column, leansPerHeight }, sunLocal);
    const perHeight = Math.hypot(cast[0], cast[1]);
    const [x, y] = perHeight > 0 ? [cast[0] / perHeight, cast[1] / perHeight] : [1, 0];
    const longM = perHeight * column[1];
    const besideM = 1.5 * bends[2] + WIDEST_RADII * column[0];
    const spanned = (leansM, castM) => [Math.min(leansM, 0) - besideM, castM + Math.max(leansM, 0) + besideM];
    const uneven = unevenWithin(longM + reachM);
    const alongSeen = add(scale(eastSeen, x), scale(northSeen, y));
    const acrossSeen = subtract(scale(northSeen, x), scale(eastSeen, y));
    return {
      uFoot: seen.spot,
      uToCamera: seen.toCamera,
      uColumn: column,
      uBends: bends,
      uShadowCast: cast,
      uShadowAlong: [x, y],
      uShadowSpans: [...spanned(bends[0] * x + bends[1] * y, longM), ...spanned(bends[1] * x - bends[0] * y, 0)],
      uShadowMapRow: row,
      uSunShare: sunShare * smoothstep(above, above * COMES_INTO_VIEW_TIMES, size),
      ...boxSpanning(seen.spot, [alongSeen, acrossSeen, upSeen], [[-reachM, longM + reachM], [-reachM, reachM], [-uneven, uneven]]),
    };
  }

  function mapShadows(shadows) {
    if (!shadows.length) return;
    const [width, height] = SHADOW_MAP;
    shadowMap ??= createByteTarget(gl, width, height * MOST_SHADOWS);
    const program = shadowMapProgram.finish();
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowMap.framebuffer);
    gl.useProgram(program.program);
    for (const shadow of shadows) {
      gl.viewport(0, height * shadow.uShadowMapRow, width, height);
      setUniforms(gl, program, shadow);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
  }

  function drawEach(made, shared, marks) {
    if (!marks.length) return;
    const program = made.finish();
    gl.useProgram(program.program);
    setUniforms(gl, program, shared);
    for (const mark of marks) {
      setUniforms(gl, program, mark);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, BOX_STRIP_CORNERS);
    }
  }

  function drawMarks(devils, tracks, { view, width, height, groundDepth, ground, localBasis, sunLocal, light }) {
    const { up } = ground.frame;
    const sunHeight = dot(up, sunLocal);
    const shadowed = sunHeight > SHADOWS_FROM_SUN_HEIGHT ? aboveTheRest(devils, ({ size }) => size, MOST_SHADOWS, SHADOWED_PIXELS) : [];
    const groundRadiusKm = Math.hypot(...ground.cameraLocalKm) - ground.aboveGroundKm;
    const darkest = aboveTheRest(tracks.map((track) => trackOf(track, { ground, localBasis }, groundRadiusKm)), ({ darkens }) => darkens, MOST_TRACKS, 0.002);
    const { air } = ground.settings;
    const { light: airLight, hazePerMetre } = airAlong(ground, { offsetLocalKm: localBasis.uLocalForward, distanceKm: 1 }, sunLocal);
    const sunlight = sunlightAt(up, sunLocal, air)[1] * sunHeight;
    const sunShare = (SHADOW_DARKNESS * sunlight) / (sunlight + air.tint[1] * CLEAR_SKY_LIGHT);
    const shared = {
      uGroundDepth: { int: GAS_UNITS.groundDepth },
      uScreen: [width, height],
      uTanHalf: view.tanHalf,
      uPixelAngle: view.pixelAngle,
      uUpSeen: [localBasis.uLocalRight, localBasis.uLocalUp, localBasis.uLocalForward].map((seen) => dot(up, seen)),
      uAirLight: airLight.map((value, k) => value * light[k]),
      uHazePerMetre: hazePerMetre,
    };
    const shadows = shadowed.map((entry, row) => shadowOf(entry, row, sunLocal, sunShare));
    gl.bindVertexArray(emptyVao);
    gl.activeTexture(gl.TEXTURE0 + GAS_UNITS.field);
    mapShadows(shadows);
    gl.bindTexture(gl.TEXTURE_2D, shadowMap?.texture ?? null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.activeTexture(gl.TEXTURE0 + GAS_UNITS.groundDepth);
    gl.bindTexture(gl.TEXTURE_2D, groundDepth);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT);
    drawEach(trackProgram, shared, darkest.map(({ from, uniforms, size, above }) => ({ ...uniforms, uTrack: [...from, size * smoothstep(above, above * COMES_INTO_VIEW_TIMES, size)] })));
    drawEach(shadowProgram, { ...shared, uShadowMap: { int: GAS_UNITS.field } }, shadows);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
  }

  function draw({ atMs, sunLocal, blowing, tracks }, { view, still, width, height, groundDepth, cloudsBefore, ground, localBasis, light }) {
    gasView.prepare(programs);
    const passedSeconds = clock.secondsSinceShown(atMs);
    if (programs.some((program) => program.waiting()) || !gasView.readyToLayOver()) return;
    const turnings = turnAll(blowing, still ? 0 : passedSeconds);
    const scene = { view, width, height, groundDepth, ground, localBasis, sunLocal, light };
    const shown = seenDevils(blowing, scene);
    drawMarks(shown, tracks, scene);
    if (!shown.length) return;
    const flames = shown.map((entry, k) => gasOf(entry, k === 0, turnings.get(entry.devil.id), scene)).sort((a, b) => Math.hypot(...b.offsetKm) - Math.hypot(...a.offsetKm));
    gasView.draw({ fireballs: null, flames }, { view, width, height, groundDepth, drawInto: null, cloudsBefore, solids: [], planes: [1, 2] });
  }

  return { draw };
}
