import { SUN_RADIUS_KM } from './solar-system.js';

const SUN_LOG_GRAVITY = 4.438;
const SECONDS_PER_YEAR = 365.25 * 86400;
const SOLAR_GRANULE_SECONDS = 8 * 60;
const SOLAR_GRANULE_KM = 1350;
const KM_PER_MEGAMETRE = 1000;
const TURN_WRAP = 2 ** 20;
const DWARF_ABOVE_LOG_GRAVITY = 4;
const GIANT_BELOW_LOG_GRAVITY = 3;
const FAINTEST_CONTRAST_PERCENT = 2;
const INTENSITY_POWER_OF_KELVIN = 4;
const MADE_UP_CONVECTIVE_SURFACE_KELVIN = { full: 6500, none: 8500 };

const RESOLVED_PIXELS = { none: 1.5, whole: 4 };

const clampShare = (share) => Math.min(1, Math.max(0, share));

function convectiveShare(kelvin) {
  const { full, none } = MADE_UP_CONVECTIVE_SURFACE_KELVIN;
  const share = clampShare((none - kelvin) / (none - full));
  return share * share * (3 - 2 * share);
}

const granuleKm = (logKelvin, logGravity) => KM_PER_MEGAMETRE * 10 ** (1.321 * logKelvin - 1.097 * logGravity + 0.0306);

function contrastPercent(logKelvin, logGravity) {
  const dwarf = 54.98 * logKelvin - 4.8 * logGravity - 169;
  const giant = 20.81 * logKelvin - 1.11 * logGravity - 55.46;
  const dwarfShare = clampShare((logGravity - GIANT_BELOW_LOG_GRAVITY) / (DWARF_ABOVE_LOG_GRAVITY - GIANT_BELOW_LOG_GRAVITY));
  return Math.max(FAINTEST_CONTRAST_PERCENT, giant + (dwarf - giant) * dwarfShare);
}

export function granulesOf({ kelvin, radiusKm, solarMasses, giantCells, pulsar }) {
  if (!kelvin || !solarMasses || giantCells || pulsar) return null;
  const strength = convectiveShare(kelvin);
  if (!strength) return null;
  const logKelvin = Math.log10(kelvin);
  const logGravity = SUN_LOG_GRAVITY + Math.log10(solarMasses) - 2 * Math.log10(radiusKm / SUN_RADIUS_KM);
  const sizeKm = granuleKm(logKelvin, logGravity);
  return {
    perRadius: radiusKm / sizeKm,
    years: (SOLAR_GRANULE_SECONDS * sizeKm) / SOLAR_GRANULE_KM / SECONDS_PER_YEAR,
    kelvinShare: (strength * contrastPercent(logKelvin, logGravity)) / 100 / INTENSITY_POWER_OF_KELVIN,
  };
}

export const granulesResolved = ({ perRadius }, nearestFootprint) => perRadius * nearestFootprint * RESOLVED_PIXELS.none < 1;

export function granuleUniforms(granules, years, yearsSinceLastFrame) {
  if (!granules) return { uGranuleKelvinShare: 0 };
  const lives = years / granules.years;
  const turn = Math.floor(lives);
  const livesInFrame = Math.abs(yearsSinceLastFrame) / granules.years;
  return {
    uGranulesPerRadius: granules.perRadius,
    uGranulesAcrossFace: Math.max(1, Math.round((Math.PI / 2) * granules.perRadius)),
    uGranuleKelvinShare: granules.kelvinShare / Math.sqrt(1 + livesInFrame),
    uGranuleTurn: { int: turn - TURN_WRAP * Math.floor(turn / TURN_WRAP) },
    uGranulePhase: lives - turn,
  };
}

export const GRANULES_GLSL = `
uniform float uGranulesPerRadius;
uniform float uGranulesAcrossFace;
uniform float uGranuleKelvinShare;
uniform int uGranuleTurn;
uniform float uGranulePhase;

const vec2 GRANULE_RESOLVED_PIXELS = vec2(${RESOLVED_PIXELS.none.toFixed(1)}, ${RESOLVED_PIXELS.whole.toFixed(1)});
const float GRANULE_REACH = 0.45;
const float GRANULE_LANE_WIDTH = 0.3;
const float GRANULE_RIM_WIDTH = 0.5;
const float GRANULE_SHRINK = 1.1;
const float GRANULE_BRIGHTNESS_MEAN = 0.492;
const float GRANULE_BRIGHTNESS_SPREAD = 0.271;
const float EIGHTH_TURN = 0.7853982;
const float NARROWEST_CELL = 0.7;
const int CELLS_SEARCHED_ACROSS = 5;

uint granuleKey(vec3 cell) {
  uvec3 key = uvec3(ivec3(cell));
  return hashUint(key.x * 73856093u ^ key.y * 19349663u ^ key.z * 83492791u);
}

vec3 granulePlace(uint life) {
  return vec3(life & 1023u, (life >> 10) & 1023u, (life >> 20) & 1023u) / 1023.0;
}

int faceAxis(vec3 point) {
  vec3 size = abs(point);
  return size.x >= size.y && size.x >= size.z ? 0 : size.y >= size.z ? 1 : 2;
}

vec3 faceFirst(vec3 point, int axis) {
  return axis == 0 ? point : axis == 1 ? point.yzx : point.zxy;
}

vec3 faceRestored(vec3 point, int axis) {
  return axis == 0 ? point : axis == 1 ? point.zxy : point.yzx;
}

vec2 nearSideFirst(vec2 count) {
  return ceil(0.5 * count) * (2.0 * mod(count, 2.0) - 1.0);
}

vec3 granuleCentre(vec3 cell, uint life) {
  vec3 onFace = step(uGranulesAcrossFace + 0.5, abs(cell));
  vec3 angle = (cell + 2.0 * GRANULE_REACH * (2.0 * granulePlace(life) - 1.0)) * EIGHTH_TURN / uGranulesAcrossFace;
  return normalize(mix(tan(angle), sign(cell), onFace));
}

vec3 granuleWarp(vec3 point) {
  return vec3(smoothNoise(point), smoothNoise(point + 19.3), smoothNoise(point + 41.7)) - 0.5;
}

float granuleMottling(vec3 point, float footprint) {
  float total = 0.12 * (smoothNoise(6.0 * point) - 0.5);
  float amplitude = 0.14;
  float perGranule = 13.0;
  for (int i = 0; i < 4; i++) {
    float resolved = smoothstep(GRANULE_RESOLVED_PIXELS.x, GRANULE_RESOLVED_PIXELS.y, 1.0 / (perGranule * footprint));
    if (resolved <= 0.0) break;
    total += resolved * amplitude * (smoothNoise(perGranule * point + 7.3 * float(i)) - 0.5);
    perGranule *= 2.3;
    amplitude *= 0.75;
  }
  return total;
}

float granuleBrightness(vec3 straight, float footprint) {
  vec3 point = straight + 0.35 * granuleWarp(1.7 * straight) + 0.12 * granuleWarp(4.1 * straight);
  vec3 toward = normalize(point);
  int axis = faceAxis(toward);
  vec3 onFace = faceFirst(toward, axis);
  float faceSign = onFace.x < 0.0 ? -1.0 : 1.0;
  vec2 across = atan(onFace.yz / abs(onFace.x)) * uGranulesAcrossFace / EIGHTH_TURN;
  float lastCell = uGranulesAcrossFace - 1.0;
  vec2 home = clamp(2.0 * floor(0.5 * (across + uGranulesAcrossFace)) - lastCell, -lastCell, lastCell);
  vec2 nearSide = 2.0 * step(home, across) - 1.0;
  float nearest = 9.0;
  float second = 9.0;
  float grownHere = 0.0;
  uint lifeHere = 0u;
  for (int n = 0; n < CELLS_SEARCHED_ACROSS * CELLS_SEARCHED_ACROSS; n++) {
    vec2 cellAcross = home + 2.0 * nearSide * nearSideFirst(vec2(n % CELLS_SEARCHED_ACROSS, n / CELLS_SEARCHED_ACROSS));
    vec2 pastEdge = max(abs(cellAcross) - uGranulesAcrossFace, vec2(0.0));
    if (min(pastEdge.x, pastEdge.y) > 0.0) continue;
    vec2 gap = NARROWEST_CELL * max(0.5 * abs(across - cellAcross) - GRANULE_REACH, vec2(0.0));
    float reach = min(second, nearest + GRANULE_RIM_WIDTH);
    if (dot(gap, gap) >= reach * reach) continue;
    float past = pastEdge.x + pastEdge.y;
    float outward = faceSign * (past > 0.0 ? uGranulesAcrossFace - past : uGranulesAcrossFace + 1.0);
    vec3 cell = faceRestored(vec3(outward, cellAcross), axis);
    uint key = granuleKey(cell);
    float age = uGranulePhase + float(key >> 8) / 16777216.0;
    uint life = hashUint(key + uint(uGranuleTurn + int(age)));
    float fromMidlife = 2.0 * fract(age) - 1.0;
    float grown = 1.0 - fromMidlife * fromMidlife * fromMidlife * fromMidlife;
    float apart = uGranulesPerRadius * distance(granuleCentre(cell, life), toward) + GRANULE_SHRINK * (1.0 - grown);
    if (apart < nearest) {
      second = nearest;
      nearest = apart;
      grownHere = grown;
      lifeHere = life;
    } else second = min(second, apart);
  }
  float fromLane = second - nearest;
  float own = 0.62 + 0.38 * float(lifeHere >> 24) / 255.0;
  float brightRim = 1.0 - 0.18 * smoothstep(0.15, GRANULE_RIM_WIDTH, fromLane);
  return smoothstep(0.0, GRANULE_LANE_WIDTH, fromLane) * own * brightRim * (0.7 + 0.3 * grownHere) + granuleMottling(point, footprint);
}

float granuleKelvinShare(vec3 local, float mu, float footprint) {
  if (uGranuleKelvinShare <= 0.0) return 1.0;
  float granuleFootprint = uGranulesPerRadius * footprint;
  float resolved = smoothstep(GRANULE_RESOLVED_PIXELS.x, GRANULE_RESOLVED_PIXELS.y, 1.0 / granuleFootprint);
  if (resolved <= 0.0) return 1.0;
  float pattern = (granuleBrightness(local * uGranulesPerRadius, granuleFootprint) - GRANULE_BRIGHTNESS_MEAN) / GRANULE_BRIGHTNESS_SPREAD;
  return 1.0 + uGranuleKelvinShare * resolved * sqrt(mu) * pattern;
}
`;
