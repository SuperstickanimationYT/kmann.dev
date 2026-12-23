import { DEGREES } from './milky-way.js';
import { createRandom } from './random.js';
import { activeCyclesAt } from './solar-cycle.js';

const DAYS_PER_YEAR = 365.25;
const J2000_YEAR = 2000;

const BIRTH_SLOTS_PER_DAY = 8;
const SLOTS_SHARING_A_CYCLE_DATE = 30 * BIRTH_SLOTS_PER_DAY;
const SUNSPOT_NUMBER_PER_GROUP_IN_VIEW = 20.1;
const MEAN_LIFE_DAYS = 6.5;
const BIRTHS_PER_DAY_PER_SUNSPOT_NUMBER = 2 / SUNSPOT_NUMBER_PER_GROUP_IN_VIEW / MEAN_LIFE_DAYS;

const MEDIAN_AREA = 30;
const AREA_LOG_SPREAD = 1.3;
const SMALLEST_AREA = 5;
const LARGEST_AREA = 3500;
const AREA_PER_DAY_OF_LIFE = 10;
const LONGEST_LIFE_DAYS = 120;
const GROWING_SHARE_OF_LIFE = 0.3;
const LONGEST_GROWTH_DAYS = 9;

const FIRST_LATITUDE_DEGREES = 28;
const LATITUDE_FALL_YEARS = 7.5;
const LATITUDE_SPREAD_DEGREES = { quiet: 2, busy: 6, busyFrom: 150 };
const TILT_PER_LATITUDE = 0.5;
const TILT_SCATTER_DEGREES = 12;
const CARRINGTON_DEGREES_PER_DAY = 14.1844;
const EQUATOR_DEGREES_PER_DAY = 14.522;
const SLOWING_TOWARD_POLES = 2.84;
const LENGTH_DEGREES_PER_ROOT_AREA = 0.6;
const LENGTH_SHARE_AT_BIRTH = 0.35;

const HEMISPHERE_MILLIONTH = 2e-6;
const SMALLEST_DRAWN_AREA = 0.4;

const SPOTS = [
  { along: 1, share: 0.5, wander: 0.08, fading: 1 },
  { along: -0.85, share: 0.22, wander: 0.2, fading: 1.6 },
  { along: -0.5, share: 0.1, wander: 0.3, fading: 2 },
  { along: 0.62, share: 0.08, wander: 0.22, fading: 2 },
  { along: -1.1, share: 0.04, wander: 0.35, fading: 2.6 },
  { along: 0.15, share: 0.03, wander: 0.4, fading: 3 },
  { along: -0.2, share: 0.02, wander: 0.4, fading: 3 },
  { along: 0.4, share: 0.01, wander: 0.4, fading: 3 },
];

const MOST_GROUPS = 32;
const TEXELS_PER_GROUP = 2 + SPOTS.length;
const FARTHEST_WARPED_RADII = 1.6;
const GROUP_REACH_PAST_LIMB = 0.35;
const SMALLEST_SUN_PIXELS = 12;
const SEED_SPAN = 64;
const MOST_BLOCKS_KEPT = 64;

const smoothRise = (share) => {
  const held = Math.min(1, Math.max(0, share));
  return held * held * (3 - 2 * held);
};

const onSphere = (latitude, longitude) => [Math.cos(latitude) * Math.cos(longitude), Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude)];

function cycleOfBirth(cycles, random) {
  let roll = random.next() * (BIRTH_SLOTS_PER_DAY / BIRTHS_PER_DAY_PER_SUNSPOT_NUMBER);
  for (const cycle of cycles) {
    roll -= cycle.sunspotNumber;
    if (roll < 0) return cycle;
  }
  return null;
}

function latitudeAtBirth({ yearsIn, sunspotNumber }, random) {
  const { quiet, busy, busyFrom } = LATITUDE_SPREAD_DEGREES;
  const spread = quiet + (busy - quiet) * Math.min(1, sunspotNumber / busyFrom);
  const fromEquator = FIRST_LATITUDE_DEGREES * Math.exp(-yearsIn / LATITUDE_FALL_YEARS) + spread * random.normal();
  return (random.next() < 0.5 ? -1 : 1) * fromEquator * DEGREES;
}

const cyclesByBlock = new Map();

function cyclesAtBirth(slot) {
  const block = Math.floor(slot / SLOTS_SHARING_A_CYCLE_DATE);
  if (!cyclesByBlock.has(block)) {
    if (cyclesByBlock.size >= MOST_BLOCKS_KEPT) cyclesByBlock.clear();
    const day = ((block + 0.5) * SLOTS_SHARING_A_CYCLE_DATE) / BIRTH_SLOTS_PER_DAY;
    cyclesByBlock.set(block, activeCyclesAt(J2000_YEAR + day / DAYS_PER_YEAR));
  }
  return cyclesByBlock.get(block);
}

function groupBornIn(slot, day) {
  const random = createRandom(slot);
  const cycle = cycleOfBirth(cyclesAtBirth(slot), random);
  if (!cycle) return null;
  const age = day - (slot + random.next()) / BIRTH_SLOTS_PER_DAY;
  const largestArea = Math.min(LARGEST_AREA, Math.max(SMALLEST_AREA, MEDIAN_AREA * Math.exp(AREA_LOG_SPREAD * random.normal())));
  const life = Math.min(LONGEST_LIFE_DAYS, largestArea / AREA_PER_DAY_OF_LIFE);
  if (age < 0 || age >= life) return null;
  const latitude = latitudeAtBirth(cycle, random);
  const degreesPerDay = EQUATOR_DEGREES_PER_DAY - SLOWING_TOWARD_POLES * Math.sin(latitude) ** 2 - CARRINGTON_DEGREES_PER_DAY;
  const longitude = 2 * Math.PI * random.next() + degreesPerDay * age * DEGREES;
  const growthDays = Math.min(LONGEST_GROWTH_DAYS, GROWING_SHARE_OF_LIFE * life);
  const grown = smoothRise(age / growthDays);
  const faded = Math.max(0, (age - growthDays) / (life - growthDays));
  const halfLength = 0.5 * LENGTH_DEGREES_PER_ROOT_AREA * Math.sqrt(largestArea) * (LENGTH_SHARE_AT_BIRTH + (1 - LENGTH_SHARE_AT_BIRTH) * grown) * DEGREES;
  const seed = SEED_SPAN * random.next();
  const tilt = -TILT_PER_LATITUDE * latitude + TILT_SCATTER_DEGREES * random.normal() * DEGREES;
  const spots = SPOTS.map(({ along, share, wander, fading }) => {
    const east = halfLength * (along + wander * random.between(-1, 1));
    const north = halfLength * wander * random.between(-1, 1);
    const area = largestArea * share * grown * Math.max(0, 1 - fading * faded);
    return {
      area,
      radius: Math.sqrt(HEMISPHERE_MILLIONTH * area),
      at: onSphere(latitude + east * Math.sin(tilt) + north * Math.cos(tilt), longitude + (east * Math.cos(tilt) - north * Math.sin(tilt)) / Math.cos(latitude)),
    };
  }).filter(({ area }) => area >= SMALLEST_DRAWN_AREA);
  return spots.length ? { spots, latitude, seed, area: spots.reduce((sum, spot) => sum + spot.area, 0), centre: onSphere(latitude, longitude) } : null;
}

export function sunspotGroupsAt(yearsSinceJ2000) {
  const day = yearsSinceJ2000 * DAYS_PER_YEAR;
  const latest = Math.floor(day * BIRTH_SLOTS_PER_DAY);
  const groups = [];
  for (let slot = latest; slot > latest - LONGEST_LIFE_DAYS * BIRTH_SLOTS_PER_DAY; slot--) {
    const group = groupBornIn(slot, day);
    if (group) groups.push(group);
  }
  return groups;
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function reachCosine({ centre, spots }) {
  return Math.cos(Math.max(...spots.map(({ at, radius }) => Math.acos(Math.min(1, dot(centre, at))) + FARTHEST_WARPED_RADII * radius)));
}

export function createSunspotTexture(gl) {
  const texture = gl.createTexture();
  const texels = new Float32Array(MOST_GROUPS * TEXELS_PER_GROUP * 4);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, TEXELS_PER_GROUP, MOST_GROUPS);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

  function fill(yearsSinceJ2000, towardEye, eyeRadii) {
    const shown = sunspotGroupsAt(yearsSinceJ2000)
      .filter(({ centre }) => dot(centre, towardEye) > 1 / eyeRadii - GROUP_REACH_PAST_LIMB)
      .sort((a, b) => b.area - a.area)
      .slice(0, MOST_GROUPS);
    texels.fill(0);
    shown.forEach((group, row) => {
      const from = row * TEXELS_PER_GROUP * 4;
      texels.set([...group.centre, reachCosine(group), group.seed], from);
      group.spots.forEach(({ at, radius }, k) => texels.set([...at, radius], from + (k + 2) * 4));
    });
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TEXELS_PER_GROUP, MOST_GROUPS, gl.RGBA, gl.FLOAT, texels);
    return shown.length;
  }

  return { fill };
}

export const largeEnoughForSpots = (radiusPixels) => radiusPixels >= SMALLEST_SUN_PIXELS;

export const SUNSPOTS_GLSL = `
uniform highp sampler2D uSunspots;
uniform int uSunspotGroups;

const int SPOTS_PER_GROUP = ${SPOTS.length};
const float FARTHEST_WARPED_RADII = ${FARTHEST_WARPED_RADII};
const vec2 PENUMBRA_GROWS_RADII = vec2(0.0028, 0.0055);
const float UMBRA_SHARE = 0.44;
const float PORE_UMBRA_SHARE = 0.85;
const float PENUMBRA_KELVIN_SHARE = 0.935;
const float FILAMENT_KELVIN_SHARE = 0.075;
const vec2 UMBRA_KELVIN_SHARES = vec2(0.8, 0.67);
const vec2 DARKEST_UMBRA_RADII = vec2(0.003, 0.03);
const float RAGGEDNESS = 0.8;
const float UMBRA_RAGGEDNESS = 0.5;
const float LONGEST_STRETCH = 0.28;
const float FILAMENTS_PER_RADIUS = 1900.0;
const float FINER_FILAMENTS = 2.7;
const float FILAMENT_BEND = 0.35;
const float FEWEST_FILAMENT_PIXELS = 0.9;
const float UMBRA_MOTTLING = 0.05;

float raggedness(vec2 at, float seed) {
  return 0.5 * smoothNoise(vec3(1.3 * at + 40.0, seed)) + 0.27 * smoothNoise(vec3(3.1 * at + 40.0, seed + 5.3)) + 0.15 * smoothNoise(vec3(7.7 * at + 80.0, seed + 9.1)) + 0.08 * smoothNoise(vec3(19.0 * at + 120.0, seed + 12.7)) - 0.5;
}

vec2 stretchedOneWay(vec2 at, float seed) {
  vec2 way = vec2(cos(seed), sin(seed));
  float stretch = 1.0 + LONGEST_STRETCH * fract(seed * 1.7);
  return at + way * dot(at, way) * (1.0 / stretch - 1.0) + vec2(-way.y, way.x) * dot(at, vec2(-way.y, way.x)) * (stretch - 1.0);
}

float filamentLayer(vec2 toward, float outward, float across, float blur, float seed) {
  float resolved = smoothstep(1.0, 0.4, blur * across * FEWEST_FILAMENT_PIXELS);
  return resolved > 0.0 ? resolved * (smoothNoise(vec3(across * toward + 140.0, outward + seed)) - 0.5) : 0.0;
}

float spotKelvinShare(vec3 point, vec4 spot, float seed, float footprint) {
  float radius = max(spot.w, 0.7 * footprint);
  vec3 offset = point - spot.xyz;
  if (dot(offset, offset) > FARTHEST_WARPED_RADII * FARTHEST_WARPED_RADII * radius * radius) return 1.0;
  vec3 east = normalize(vec3(-spot.y, spot.x, 0.0));
  vec2 at = stretchedOneWay(vec2(dot(offset, east), dot(offset, cross(spot.xyz, east))) / radius, seed);
  float blur = footprint / radius;
  float outward = length(at);
  float edge = outward * (1.0 + RAGGEDNESS * raggedness(at, seed));
  float umbraRagged = outward + UMBRA_RAGGEDNESS * raggedness(1.6 * at, seed + 21.0);
  float bend = FILAMENT_BEND * (smoothNoise(vec3(2.1 * at + 40.0, seed + 31.0)) - 0.5);
  vec2 toward = mat2(cos(bend), sin(bend), -sin(bend), cos(bend)) * at / max(outward, 1e-4);
  float across = FILAMENTS_PER_RADIUS * spot.w;
  float filaments = 1.3 * filamentLayer(toward, 3.0 * outward, across, blur, seed) + 0.9 * filamentLayer(toward, 6.0 * outward, FINER_FILAMENTS * across, blur, seed + 7.7);
  float penumbraGrown = smoothstep(PENUMBRA_GROWS_RADII.x, PENUMBRA_GROWS_RADII.y, spot.w);
  float umbraEdge = mix(PORE_UMBRA_SHARE, UMBRA_SHARE, penumbraGrown) + 0.1 * filaments;
  float softness = 0.03 + blur;
  float penumbra = 1.0 - smoothstep(-1.0, 1.0, (edge - 1.0 - 0.12 * filaments) / softness);
  float umbra = 1.0 - smoothstep(-1.0, 1.0, (umbraRagged - umbraEdge) / softness);
  float penumbraShare = PENUMBRA_KELVIN_SHARE + FILAMENT_KELVIN_SHARE * filaments;
  float umbraShare = mix(UMBRA_KELVIN_SHARES.x, UMBRA_KELVIN_SHARES.y, smoothstep(DARKEST_UMBRA_RADII.x, DARKEST_UMBRA_RADII.y, spot.w)) + UMBRA_MOTTLING * (smoothNoise(vec3(6.0 * at + 40.0, seed + 41.0)) - 0.3);
  float share = mix(mix(1.0, penumbraShare, penumbra * penumbraGrown), umbraShare, umbra);
  float filled = spot.w / radius;
  return mix(1.0, share, filled * filled);
}

float sunspotKelvinShare(vec3 point, float footprint) {
  float coolest = 1.0;
  for (int group = 0; group < uSunspotGroups; group++) {
    vec4 around = texelFetch(uSunspots, ivec2(0, group), 0);
    if (dot(point, around.xyz) < around.w - 2.0 * footprint) continue;
    float seed = texelFetch(uSunspots, ivec2(1, group), 0).x;
    for (int k = 0; k < SPOTS_PER_GROUP; k++) {
      vec4 spot = texelFetch(uSunspots, ivec2(k + 2, group), 0);
      if (spot.w > 0.0) coolest = min(coolest, spotKelvinShare(point, spot, seed + 3.7 * float(k), footprint));
    }
  }
  return coolest;
}
`;
