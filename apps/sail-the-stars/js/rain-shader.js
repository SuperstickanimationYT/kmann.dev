export const RAIN_CLOUD_COVER = [0.6, 0.95];
export const RAIN_CLOUD_TOPS = [0.15, 0.5];
export const RAIN_FROM_SLAB_SHARE = 0.12;

export const CLOUD_NEARBY_REACH_KM = 800;
export const WET_PATCHES_SHOWN = 6;

export const CLOUD_NEARBY_PLACE = `
const float CLOUD_NEARBY_FINE_KM = 40.0;
const float CLOUD_NEARBY_REACH_KM = ${CLOUD_NEARBY_REACH_KM.toFixed(1)};
const float CLOUD_NEARBY_WARP = asinh(CLOUD_NEARBY_REACH_KM / CLOUD_NEARBY_FINE_KM);

vec2 cloudNearbyPlace(vec2 acrossKm) {
  float distanceKm = length(acrossKm);
  return 0.5 + 0.5 * acrossKm / max(distanceKm, 1e-6) * asinh(distanceKm / CLOUD_NEARBY_FINE_KM) / CLOUD_NEARBY_WARP;
}`;

export const SNOWFALL = `
const float WARMEST_CELSIUS = 28.0;
const float COLDER_AWAY_FROM_SUN = 45.0;
const float WARMTH_FOLLOWS_SUN = 0.6;
const float COLDER_PER_KM = 6.5;
const vec2 SNOW_MELTS_CELSIUS = vec2(0.0, 2.5);

float seaLevelCelsius(float sineLatitude, float sineSunLatitude) {
  float sineFromWarmest = sin(asin(clamp(sineLatitude, -1.0, 1.0)) - WARMTH_FOLLOWS_SUN * asin(clamp(sineSunLatitude, -1.0, 1.0)));
  return WARMEST_CELSIUS - COLDER_AWAY_FROM_SUN * sineFromWarmest * sineFromWarmest;
}

float snowShare(float celsiusAtSeaLevel, float heightKm) {
  return 1.0 - smoothstep(SNOW_MELTS_CELSIUS.x, SNOW_MELTS_CELSIUS.y, celsiusAtSeaLevel - COLDER_PER_KM * heightKm);
}`;

export const RAIN_UNDER_CLOUDS = `
const vec2 RAIN_CLOUD_COVER = vec2(${RAIN_CLOUD_COVER.join(', ')});
const vec2 RAIN_CLOUD_TOPS = vec2(${RAIN_CLOUD_TOPS.join(', ')});
const float SHOWER_KM = 5.0;
const float SHOWER_OCTAVES = 3.0;
const float SHOWER_CONTRAST = 1.4;
const float SHOWER_GAPS = 0.7;
const float SHOWER_SOFTNESS = 0.5;

float rainUnder(vec3 drifted, vec2 sheet, float footprint) {
  if (cloudsSimulated()) return 0.0;
  float thickness = smoothstep(RAIN_CLOUD_COVER.x, RAIN_CLOUD_COVER.y, sheet.x) * smoothstep(RAIN_CLOUD_TOPS.x, RAIN_CLOUD_TOPS.y, sheet.y);
  if (thickness <= 0.0) return 0.0;
  float cell = SHOWER_KM / uGroundRadius;
  float gaps = SHOWER_GAPS * (0.5 + SHOWER_CONTRAST * detailNoise(drifted / cell, clamp(log2(cell / footprint), 0.0, SHOWER_OCTAVES)));
  return smoothstep(gaps, gaps + SHOWER_SOFTNESS, thickness);
}`;

export const RAIN_CURTAINS = `
const int RAIN_STEPS = 8;
const vec4 NEAR_RAIN_STEPS = vec4(0.0, 1.0, 2.0, 3.0);
const vec4 FAR_RAIN_STEPS = vec4(4.0, 5.0, 6.0, 7.0);
const float RAIN_FARTHEST_KM = 60.0;
const float RAIN_EXTINCTION_PER_KM = 1.2;
const float SNOW_EXTINCTION_PER_KM = 1.8;
const float RAIN_STEP_BLUR_SHARE = 0.6;
const int RAIN_STREAK_OCTAVE = 5;
const float RAIN_SLANT = 0.3;
const float RAIN_SKYLIGHT = 0.7;
const float RAIN_BLUENESS = 0.35;
const float RAIN_SUNLIGHT = 0.16;
const float SNOW_BRIGHTER = 1.6;
const float AIRLIGHT_UNDER_CLOUDS = 0.3;
const float LEAST_RAIN = 0.004;
const float LEAST_RAIN_AHEAD = 1e-4;
const float HEAVIEST_RAIN_DEPTH = 5.0;
const float RAIN_HIDES_CLOUDS = 0.985;

struct Rain {
  float clear;
  float km;
  float snow;
  vec2 spanKm;
  vec4 nearDepths;
  vec4 farDepths;
};
const Rain NO_RAIN = Rain(1.0, -1.0, 0.0, vec2(0.0), vec4(0.0), vec4(0.0));

float rainTopKm() {
  return mix(uGroundClouds.x, uGroundClouds.y, ${RAIN_FROM_SLAB_SHARE});
}

bool belowRainTop() {
  return cameraAltitudeKm() < rainTopKm();
}

bool rainsHere() {
  return uGroundCloudsMapped > 0.5 && !cloudsSimulated();
}

float rainStreaks(vec3 up, vec3 fromCamera, float heightKm, float footprintMetres) {
  vec3 leeward = normalize(vec3(-up.y, up.x, 1e-4));
  vec3 landsAt = uGroundFromAnchor + 1000.0 * (fromCamera - (up + RAIN_SLANT * leeward) * heightKm);
  float cell = ANCHOR_METRES / float(2 << RAIN_STREAK_OCTAVE);
  vec2 streaks = noiseWithNextFiner(RAIN_STREAK_OCTAVE, landsAt, cell, 980) - 0.5;
  return 1.0 + 1.3 * octaveFade(cell, footprintMetres) * (0.6 * streaks.x + 0.4 * streaks.y);
}

float rainClearBefore(Rain rain, float km) {
  if (rain.km <= 0.0) return 1.0;
  float along = clamp((km - rain.spanKm.x) / (rain.spanKm.y - rain.spanKm.x), 0.0, 1.0);
  float stepsBefore = float(RAIN_STEPS) * (belowRainTop() ? sqrt(along) : along);
  return exp(-dot(rain.nearDepths, clamp(stepsBefore - NEAR_RAIN_STEPS, 0.0, 1.0)) - dot(rain.farDepths, clamp(stepsBefore - FAR_RAIN_STEPS, 0.0, 1.0)));
}

Rain rainAlong(vec3 ray, vec3 sun, float nearestSolidKm, float jitter) {
  Rain rain = NO_RAIN;
  if (!rainsHere()) return rain;
  float topKm = rainTopKm();
  vec2 crossings = shellCrossings(topKm, ray);
  bool under = belowRainTop();
  float from = under ? 0.0 : crossings.x;
  float to = min(min(crossings.y, nearestSolidKm), from + RAIN_FARTHEST_KM);
  if (from < 0.0 || to <= from) return rain;
  vec3 upBetween = normalize(uGroundCamera + ray * 0.5 * (from + to));
  if (cloudNearby(upBetween, 1000.0 * (to - from)).w < LEAST_RAIN_AHEAD) return rain;
  float celsiusAtSeaLevel = seaLevelCelsius(upBetween.z, sun.z);
  float depth = 0.0;
  float weightedKm = 0.0;
  float weightedSnow = 0.0;
  for (int i = 0; i < RAIN_STEPS && depth < HEAVIEST_RAIN_DEPTH; i++) {
    float along = (float(i) + jitter) / float(RAIN_STEPS);
    float t = from + (to - from) * (under ? along * along : along);
    float stepKm = (to - from) * (under ? 2.0 * along : 1.0) / float(RAIN_STEPS);
    vec3 place = uGroundCamera + ray * t;
    float fromCentreKm = length(place);
    vec3 up = place / fromCentreKm;
    float blurMetres = 1000.0 * max(uPixelAngle * t, RAIN_STEP_BLUR_SHARE * stepKm);
    float falling = cloudNearby(up, blurMetres).w;
    if (falling < LEAST_RAIN) continue;
    float heightKm = fromCentreKm - uGroundRadius;
    float snow = snowShare(celsiusAtSeaLevel, heightKm);
    float seen = stepKm * falling * mix(RAIN_EXTINCTION_PER_KM, SNOW_EXTINCTION_PER_KM, snow)
      * (1.0 - smoothstep(uGroundClouds.x, topKm, heightKm)) * rainStreaks(up, ray * t, heightKm, blurMetres);
    float weight = seen * exp(-depth);
    depth += seen;
    rain.nearDepths += seen * vec4(equal(NEAR_RAIN_STEPS, vec4(i)));
    rain.farDepths += seen * vec4(equal(FAR_RAIN_STEPS, vec4(i)));
    weightedKm += weight * t;
    weightedSnow += weight * snow;
  }
  if (depth < LEAST_RAIN) return rain;
  float weights = max(1.0 - exp(-depth), 1e-4);
  rain.clear = exp(-depth);
  rain.km = clamp(weightedKm / weights, from, to);
  rain.snow = min(weightedSnow / weights, 1.0);
  rain.spanKm = vec2(from, to);
  return rain;
}`;

export const RAIN_SEEN = `
vec3 rainLight(vec3 up, vec3 sun) {
  float sunHeight = dot(sun, up);
  vec3 skylight = cloudSkylight(sunHeight);
  return CLOUD_LIT_ALBEDO * (RAIN_SKYLIGHT * mix(vec3(dot(skylight, vec3(0.3, 0.5, 0.2))), skylight, RAIN_BLUENESS)
    + RAIN_SUNLIGHT * sunlightThroughAir(sun, up) * uSunVisible * max(sunHeight, 0.0));
}

vec4 rainSeenFrom(vec3 ray, vec3 sun, Rain rain) {
  vec3 up = normalize(uGroundCamera + ray * rain.km);
  vec3 light = rainLight(up, sun) * mix(1.0, SNOW_BRIGHTER, rain.snow);
  if (uGroundAir.w > 0.0) {
    float airDensity = airDensityAlong(ray, rain.km);
    float haze = (1.0 - exp(-rain.km * airDensity / uGroundGlow.w)) * (1.0 - hazeSeenFromAbove());
    light = mix(light, skyThrough(airDensity, ray, sun, normalize(uGroundCamera)), AIRLIGHT_UNDER_CLOUDS * haze);
  }
  float opacity = 1.0 - rain.clear;
  return vec4(light * uStarlight * opacity, opacity);
}`;

export const WET_GROUND = `
const vec2 GROUND_WET_FROM = vec2(0.02, 0.3);
const vec2 GROUND_SNOWY_FROM = vec2(0.0, 0.25);
const float WET_GROUND_BRIGHTNESS = 0.65;
const float FRESH_SNOW_ALBEDO = 0.8;
const float GROUND_WETTED_AROUND_METRES = 1500.0;
const vec2 SKY_GREY_FROM = vec2(0.0, 0.4);

float rainOverhead(vec3 up, vec3 sun, float footprint) {
  if (uGroundCloudsMapped < 0.5) return 0.0;
  useClouds(uGround, sun);
  return cloudsSimulated() ? 0.0 : cloudNearby(up, max(footprint, GROUND_WETTED_AROUND_METRES)).w;
}

vec4 greySkyUnderRain(vec3 up, vec3 sun, float footprint) {
  float rain = rainOverhead(up, sun, footprint);
  return rain > 0.0 ? vec4(rainLight(up, sun), smoothstep(SKY_GREY_FROM.x, SKY_GREY_FROM.y, rain)) : vec4(0.0);
}

vec3 rainedOn(vec3 albedo, vec3 up, vec3 offset, vec3 sun, float footprint) {
  float rain = rainOverhead(up, sun, footprint);
  if (rain <= 0.0) return albedo;
  float heightKm = length(vec3(uGroundAnchor) * ANCHOR_METRES + offset) / 1000.0 - uGroundRadius;
  float snow = snowShare(seaLevelCelsius(up.z, sun.z), heightKm);
  vec3 wet = albedo * mix(1.0, WET_GROUND_BRIGHTNESS, smoothstep(GROUND_WET_FROM.x, GROUND_WET_FROM.y, rain) * (1.0 - snow));
  return mix(wet, vec3(FRESH_SNOW_ALBEDO), snow * smoothstep(GROUND_SNOWY_FROM.x, GROUND_SNOWY_FROM.y, rain));
}`;

export const METHANE_WET_GROUND = `
uniform int uWetPatches;
uniform vec4 uWetPatch[${WET_PATCHES_SHOWN}];
const float METHANE_DARKENS = 0.5;
const ivec2 WET_EDGE_OCTAVES = ivec2(2, 5);
const vec2 WET_EDGE_WEIGHTS = vec2(0.48, 0.27);
const float WET_EDGE_MOST_UNEVEN = 0.25;
const ivec2 PUDDLE_OCTAVES = ivec2(12, 14);
const vec2 PUDDLE_WEIGHTS = vec2(0.43, 0.3);
const vec2 PUDDLES_FILL_ABOVE = vec2(0.56, 0.575);
const float PUDDLES_DARKEN = 0.65;
const float PUDDLES_FROM_AFAR = 0.25;
const float METHANE_FRESNEL_HEAD_ON = 0.04;
const float SKY_IN_PUDDLES = 0.55;
const float DAMP_GROUND_SHINE = 0.2;

float unevennessOf(ivec2 octaves, vec2 weights, int seed, vec3 offset, float footprint) {
  float total = 0.0;
  for (int k = 0; k < 2; k++) {
    float cell = ANCHOR_METRES / float(2 << octaves[k]);
    float shown = octaveFade(cell, footprint);
    if (shown > 0.0) total += weights[k] * shown * (valueOnTurnedLattice(GRAIN_LATTICE_TURNS[k], octaves[k], offset, cell, seed + k) - 0.5);
  }
  return total;
}

float wetnessOfPatches(vec3 up, float unevenness) {
  float wetness = 0.0;
  for (int k = 0; k < uWetPatches; k++) {
    float radiusKm = length(uWetPatch[k].xyz);
    float apart = distance(up, uWetPatch[k].xyz / radiusKm) * uGroundRadius / radiusKm;
    wetness = max(wetness, uWetPatch[k].w * (1.0 - smoothstep(0.65, 1.1, apart + 1.7 * unevenness)));
  }
  return wetness;
}

float methaneWetness(vec3 up, vec3 offset, float footprint) {
  if (wetnessOfPatches(up, -WET_EDGE_MOST_UNEVEN) <= 0.0) return 0.0;
  if (wetnessOfPatches(up, WET_EDGE_MOST_UNEVEN) >= 1.0) return 1.0;
  float unevenness = unevennessOf(WET_EDGE_OCTAVES, WET_EDGE_WEIGHTS, 990, offset, footprint);
  float wetness = wetnessOfPatches(up, unevenness);
  float stillDamp = smoothstep(0.05, 0.7, wetness + 1.2 * unevenness * (1.0 - wetness));
  return stillDamp * mix(0.5, 1.0, wetness) * smoothstep(0.0, 0.1, wetness);
}

float puddles(vec3 offset, float footprint) {
  float shown = octaveFade(ANCHOR_METRES / float(4 << PUDDLE_OCTAVES.x), footprint);
  if (shown <= 0.0) return PUDDLES_FROM_AFAR;
  float level = 0.5 + unevennessOf(PUDDLE_OCTAVES, PUDDLE_WEIGHTS, 995, offset, footprint);
  return mix(PUDDLES_FROM_AFAR, smoothstep(PUDDLES_FILL_ABOVE.x, PUDDLES_FILL_ABOVE.y, level), shown);
}

vec3 wetWithMethane(vec3 lit, vec3 up, vec3 normal, vec3 offset, vec3 ray, vec3 sun, float footprint) {
  float wetness = wetnessOfPatches(up, 0.0);
  if (wetness <= 0.0) return lit;
  float settles = openGround ? smoothstep(0.5, 0.9, wetness) * smoothstep(0.88, 0.95, dot(normal, up)) : 0.0;
  float puddle = settles > 0.0 ? settles * puddles(offset, footprint) : 0.0;
  vec3 surface = normalize(mix(normal, up, puddle));
  float fresnel = METHANE_FRESNEL_HEAD_ON + (1.0 - METHANE_FRESNEL_HEAD_ON) * pow(1.0 - clamp(dot(-ray, surface), 0.0, 1.0), 5.0);
  return mix(lit * (1.0 - PUDDLES_DARKEN * puddle), uGroundAir.rgb * SKY_IN_PUDDLES * smoothstep(-0.15, 0.05, dot(sun, up)) * skylightLeft(), fresnel * wetness * mix(DAMP_GROUND_SHINE, 1.0, puddle));
}`;
