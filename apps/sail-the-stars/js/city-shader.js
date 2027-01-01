import { BLOCK_KINDS, CITY_PLAN_GLSL, CITY_SALTS, REACH_PER_METRE, ROOFS } from './city-plan.js';

export const CITY_GROUND = `
${CITY_PLAN_GLSL}
const float CITY_LEVEL_SEEN = 0.004;
const float CITY_STEEPEST_GRAZE = 0.02;
const vec2 CITY_BLOCKS_BLUR_METRES = vec2(45.0, 220.0);
const vec2 CITY_FADES_INTO_MAP_METRES = vec2(600.0, 2600.0);
const float SIDEWALK_METRES = 1.8;
const float LANE_LINE_HALF_METRES = 0.08;
const float LANE_DASH_METRES = 6.0;
const vec3 ASPHALT = vec3(0.075, 0.075, 0.078);
const vec3 PAVEMENT = vec3(0.25, 0.24, 0.225);
const vec3 LANE_PAINT = vec3(0.5);
const vec3 LAWN = vec3(0.052, 0.088, 0.03);
const vec3 COURTYARD = vec3(0.19, 0.18, 0.155);
const vec3 CITY_FROM_AFAR = vec3(0.17, 0.163, 0.155);
const float CITY_LAMP_SPACING_METRES = 32.0;
const float CITY_LAMP_POOL_METRES = 8.0;
const float CITY_LAMP_LIGHT_UP_CLOSE = 0.08;
const vec2 CITY_LAMPS_MERGE_METRES = vec2(1.5, 45.0);
const vec3 SODIUM_LAMPS = vec3(1.05, 0.92, 0.74);
const vec3 LED_LAMPS = vec3(0.95, 1.0, 1.08);
const vec2 LAMPS_DIMMEST_BRIGHTEST = vec2(0.8, 1.2);
const float SPARSEST_LIT_SHARE = 0.3;
const vec2 ROOF_PAINT_FROM_REACH = vec2(0.6, 0.8);
bool openGround = false;
float pavedShare = 0.0;

float within(vec2 inside, float footprint) {
  vec2 share = clamp(inside / footprint + 0.5, 0.0, 1.0);
  return share.x * share.y;
}

float settledAround(CityPlace place, float level, float footprint) {
  float neighbourhood = cityNoise(place.cell, place.within, ${CITY_SALTS.neighbourhood} + 32 * place.face);
  float quarter = cityNoise(place.cell * 4, place.within * 4.0, ${CITY_SALTS.quarter} + 32 * place.face);
  float settled = smoothstep(0.2, 0.8, 0.6 * neighbourhood + 0.4 * quarter);
  float softness = 0.06 + footprint / 1500.0;
  return smoothstep(-softness, softness, builtShare(level) - settled);
}

vec3 roofColour(int kind, vec4 chance) {
  int roof = kind == ${BLOCK_KINDS.houses} || kind == ${BLOCK_KINDS.farm} ? (chance.w < 0.55 ? ${ROOFS.slate} : ${ROOFS.tile}) : ${ROOFS.concrete};
  return CITY_PALETTE[roof] * (0.7 + 0.6 * chance.y);
}

vec3 yardColour(int kind, vec3 albedo) {
  vec3 lawn = mix(albedo, LAWN, 0.65 * smoothstep(0.85, 1.1, albedo.g / max(albedo.r, 1e-3)));
  if (kind == ${BLOCK_KINDS.midrise}) return mix(COURTYARD, lawn, 0.35);
  if (kind == ${BLOCK_KINDS.works}) return ASPHALT * 1.7;
  if (kind == ${BLOCK_KINDS.towers}) return PAVEMENT;
  return lawn;
}

float leastReach(int kind) {
  float smallest = kind == ${BLOCK_KINDS.houses} || kind == ${BLOCK_KINDS.farm} ? 5.0 : kind == ${BLOCK_KINDS.midrise} ? 9.5 : kind == ${BLOCK_KINDS.towers} ? 28.0 : 14.0;
  return smallest * ${REACH_PER_METRE}.0;
}

vec3 cityBlockPaint(CityBlock block, int face, vec3 albedo, float footprint, float away) {
  if (block.kind == ${BLOCK_KINDS.empty}) return albedo;
  vec3 colour = yardColour(block.kind, albedo);
  CityLot lot = cityLotAt(block, face);
  vec2 inside = lot.halfSize - abs(lot.from);
  float roofed = lot.halfSize.x > 0.0 ? within(inside, max(footprint, 0.05)) * min(1.0, 4.0 * lot.halfSize.x * lot.halfSize.y / (footprint * footprint)) : 0.0;
  vec2 raisedWithin = ROOF_PAINT_FROM_REACH * leastReach(block.kind);
  roofed *= smoothstep(raisedWithin.x, raisedWithin.y, away);
  colour = mix(colour, roofColour(block.kind, lot.chance), roofed);
  pavedShare = roofed;
  if (block.kind == ${BLOCK_KINDS.farm}) return colour;
  vec4 fromStreet = vec4(block.at.x, block.size.x - block.at.x, block.at.y, block.size.y - block.at.y) - block.streets;
  float nearest = min(min(fromStreet.x, fromStreet.y), min(fromStreet.z, fromStreet.w));
  float sharp = max(footprint, 0.05);
  float walked = clamp(0.5 - nearest / sharp, 0.0, 1.0);
  float driven = clamp(0.5 - (nearest + SIDEWALK_METRES) / sharp, 0.0, 1.0);
  vec2 toMiddle = min(block.at, block.size - block.at);
  bool alongY = toMiddle.x < toMiddle.y;
  float dash = step(0.5, fract((alongY ? block.at.y : block.at.x) / LANE_DASH_METRES));
  float lines = dash * clamp(0.5 - (min(toMiddle.x, toMiddle.y) - LANE_LINE_HALF_METRES) / sharp, 0.0, 1.0) * min(1.0, 2.0 * LANE_LINE_HALF_METRES / sharp);
  pavedShare = max(pavedShare, walked);
  return mix(mix(colour, PAVEMENT, walked), mix(ASPHALT, LANE_PAINT, lines), driven);
}

vec3 cityPainted(vec3 albedo, vec3 up, vec3 fromCamera, float footprint) {
  if (!openGround || uCitiesGrown <= 0.0) return albedo;
  float facing = abs(dot(normalize(fromCamera), up));
  float blur = footprint / sqrt(max(facing, CITY_STEEPEST_GRAZE));
  float shown = 1.0 - smoothstep(CITY_FADES_INTO_MAP_METRES.x, CITY_FADES_INTO_MAP_METRES.y, blur);
  float level = cityLevels(up).x;
  if (shown <= 0.0 || level <= CITY_LEVEL_SEEN) return albedo;
  CityPlace place = cityPlaceSeen(up, fromCamera);
  float merged = smoothstep(CITY_BLOCKS_BLUR_METRES.x, CITY_BLOCKS_BLUR_METRES.y, blur);
  vec3 painted = albedo;
  if (merged < 1.0) painted = cityBlockPaint(cityBlockAt(place), place.face, albedo, blur, length(fromCamera));
  if (merged > 0.0) painted = mix(painted, mix(albedo, CITY_FROM_AFAR, 0.75 * settledAround(place, level, blur)), merged);
  return mix(albedo, painted, shown);
}

float lampRow(float aside, float along, float pitch, float blur, float seed) {
  float across = CITY_LAMP_POOL_METRES + 0.5 * blur;
  float line = pitch / (across * 1.7724539) * exp(-aside * aside / (across * across));
  float apart = (fract(along / CITY_LAMP_SPACING_METRES + seed) - 0.5) * CITY_LAMP_SPACING_METRES;
  float lamps = CITY_LAMP_SPACING_METRES / (CITY_LAMP_POOL_METRES * 1.7724539) * exp(-apart * apart / (CITY_LAMP_POOL_METRES * CITY_LAMP_POOL_METRES));
  return line * mix(lamps, 1.0, smoothstep(0.25, 0.7, blur / CITY_LAMP_SPACING_METRES));
}

vec3 districtLamps(CityBlock block) {
  vec4 chance = cityChances(cityHash(block.district, ${CITY_SALTS.lamps}));
  return mix(SODIUM_LAMPS, LED_LAMPS, smoothstep(0.35, 0.8, chance.x)) * mix(LAMPS_DIMMEST_BRIGHTEST.x, LAMPS_DIMMEST_BRIGHTEST.y, chance.y);
}

vec3 cityLampsShare(vec3 up, vec3 fromCamera, float footprint, float facing) {
  float blur = footprint / sqrt(max(facing, CITY_STEEPEST_GRAZE));
  float level = cityLevels(up).x;
  if (level <= CITY_LEVEL_SEEN) return vec3(0.0);
  CityPlace place = cityPlaceSeen(up, fromCamera);
  float perBuilt = 1.0 / max(builtShare(level), SPARSEST_LIT_SHARE);
  float merged = smoothstep(CITY_BLOCKS_BLUR_METRES.x, CITY_BLOCKS_BLUR_METRES.y, blur);
  vec3 share = vec3(0.0);
  if (merged < 1.0) {
    CityBlock block = cityBlockAt(place);
    if (block.kind != ${BLOCK_KINDS.empty} && block.kind != ${BLOCK_KINDS.farm}) {
      vec2 toMiddle = min(block.at, block.size - block.at);
      vec2 main = vec2(block.at.x < 0.5 * block.size.x ? block.streets.x : block.streets.y, block.at.y < 0.5 * block.size.y ? block.streets.z : block.streets.w);
      vec2 bright = mix(vec2(0.8), vec2(1.7), step(vec2(CITY_ARTERIAL_HALF - 1.0), main));
      share = 0.5 * districtLamps(block) * (bright.x * lampRow(toMiddle.x, block.at.y, block.size.x, blur, 0.0) + bright.y * lampRow(toMiddle.y, block.at.x, block.size.y, blur, 0.5));
    }
  }
  if (merged > 0.0) share = mix(share, vec3(settledAround(place, level, blur)), merged);
  return share * perBuilt * mix(CITY_LAMP_LIGHT_UP_CLOSE, 1.0, smoothstep(CITY_LAMPS_MERGE_METRES.x, CITY_LAMPS_MERGE_METRES.y, footprint));
}`;
