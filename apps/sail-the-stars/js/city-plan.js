import { detailNoise } from './lattice-noise.js';
import { CUBE_FACES, mapCoordinates, sampleMap } from './terrain.js';

export const CITY_CELLS = 6000;
export const BLOCK_KINDS = { empty: 0, houses: 1, midrise: 2, works: 3, towers: 4, park: 5, farm: 6 };
export const ROOFS = { concrete: 3, slate: 6, tile: 7 };
export const CITY_PALETTE = [[0.62, 0.6, 0.56], [0.58, 0.49, 0.36], [0.29, 0.165, 0.115], [0.36, 0.35, 0.33], [0.46, 0.37, 0.26], [0.13, 0.18, 0.23], [0.12, 0.115, 0.115], [0.29, 0.145, 0.1]];
export const CITY_LIGHTS_NORTH = 75;
export const CITY_LIGHTS_SPAN = 135;
const DISTRICT_BEND = 0.7;
const BLOCK_ACROSS = [84, 42];
const BLOCK_ALONG = [115, 120];
const WOBBLE_METRES = 420;
const MOST_WOBBLE = 55;
const WOBBLE_ORIGIN = 32;
const STREET_HALF_METRES = 5.5;
export const ARTERIAL_HALF_METRES = 11;
export const COARSE_LIGHTS = 8;
export const TOWN_OCTAVES = 4;
export const TOWN_CONTRAST = 4.5;
export const CITY_SALTS = { bendX: 11, bendY: 12, district: 13, neighbourhood: 14, quarter: 15, block: 16, lot: 17, wobbleX: 18, wobbleY: 19, lamps: 20 };
const LAUNCH_SITE = { direction: [0.143324, -0.866135, 0.478819], cosine: 0.9999972 };
const LOT_METRES = { house: 19, midrise: 31, tower: 52 };
const FARM_HALF = [[5, 7.5], [7, 14]];

export const CITY_PLAN_GLSL = `
const int CITY_CELLS = ${CITY_CELLS};
const float CITY_DISTRICT_BEND = ${DISTRICT_BEND};
const vec2 CITY_BLOCK_ACROSS = vec2(${BLOCK_ACROSS.join(', ')});
const vec2 CITY_BLOCK_ALONG = vec2(${BLOCK_ALONG.join(', ')});
const float CITY_WOBBLE_METRES = ${WOBBLE_METRES}.0;
const float CITY_MOST_WOBBLE = ${MOST_WOBBLE}.0;
const float CITY_STREET_HALF = ${STREET_HALF_METRES};
const float CITY_ARTERIAL_HALF = ${ARTERIAL_HALF_METRES}.0;
const vec3 CITY_FACE_NORMAL[6] = vec3[6](${CUBE_FACES.map(({ normal }) => `vec3(${normal.map((value) => value.toFixed(1)).join(', ')})`).join(', ')});
const vec3 CITY_FACE_ACROSS[6] = vec3[6](${CUBE_FACES.map(({ across }) => `vec3(${across.map((value) => value.toFixed(1)).join(', ')})`).join(', ')});
const vec3 CITY_FACE_ALONG[6] = vec3[6](${CUBE_FACES.map(({ along }) => `vec3(${along.map((value) => value.toFixed(1)).join(', ')})`).join(', ')});
const vec3 CITY_PALETTE[${CITY_PALETTE.length}] = vec3[${CITY_PALETTE.length}](${CITY_PALETTE.map((colour) => `vec3(${colour.join(', ')})`).join(', ')});

uniform ivec3 uCityCell;
uniform vec2 uCityPlace;
uniform float uCitiesGrown;

struct CityPlace {
  int face;
  ivec2 cell;
  vec2 within;
};

struct CityBlock {
  int kind;
  ivec2 number;
  ivec2 district;
  vec2 size;
  vec2 at;
  vec4 streets;
  float urban;
  float built;
};

uint cityHash(ivec2 cell, int salt) {
  return hashUint(uint(cell.x) * 73856093u ^ uint(cell.y) * 19349663u ^ uint(salt) * 83492791u);
}

vec4 cityChances(uint hash) {
  return vec4(hash & 255u, (hash >> 8) & 255u, (hash >> 16) & 255u, hash >> 24) / 256.0;
}

float cityNoise(ivec2 cell, vec2 within, int salt) {
  vec2 whole = floor(within);
  vec2 f = within - whole;
  f = f * f * (3.0 - 2.0 * f);
  ivec2 corner = cell + ivec2(whole);
  vec4 heights = vec4(cityHash(corner, salt) >> 16, cityHash(corner + ivec2(1, 0), salt) >> 16, cityHash(corner + ivec2(0, 1), salt) >> 16, cityHash(corner + ivec2(1, 1), salt) >> 16) / 65535.0;
  return mix(mix(heights.x, heights.y, f.x), mix(heights.z, heights.w, f.x), f.y);
}

vec2 onCityFace(vec2 cells) {
  return tan((cells / float(CITY_CELLS) * 2.0 - 1.0) * 0.78539816);
}

CityPlace cityPlaceSeen(vec3 up, vec3 fromCamera) {
  vec3 size = abs(up);
  int face = size.x >= size.y && size.x >= size.z ? (up.x > 0.0 ? 0 : 1) : size.y >= size.z ? (up.y > 0.0 ? 2 : 3) : (up.z > 0.0 ? 4 : 5);
  vec3 normal = CITY_FACE_NORMAL[face];
  vec3 across = CITY_FACE_ACROSS[face];
  vec3 along = CITY_FACE_ALONG[face];
  if (face != uCityCell.z) {
    vec2 cells = (atan(vec2(dot(up, across), dot(up, along)) / dot(up, normal)) * 1.2732395 + 1.0) * 0.5 * float(CITY_CELLS);
    return CityPlace(face, ivec2(floor(cells)), fract(cells));
  }
  vec3 camera = uGroundCamera * 1000.0;
  float ahead = dot(camera, normal);
  float farther = ahead + dot(fromCamera, normal);
  vec2 aside = vec2(dot(camera, across), dot(camera, along));
  vec2 moved = vec2(dot(fromCamera, across), dot(fromCamera, along));
  vec2 from = aside / ahead;
  vec2 to = (aside + moved) / farther;
  vec2 apart = (moved * ahead - aside * dot(fromCamera, normal)) / (farther * ahead);
  return CityPlace(face, uCityCell.xy, uCityPlace + atan(apart / (1.0 + from * to)) * 0.63661977 * float(CITY_CELLS));
}

vec3 cityDirection(int face, vec2 cells) {
  vec2 on = onCityFace(cells);
  return normalize(CITY_FACE_NORMAL[face] + CITY_FACE_ACROSS[face] * on.x + CITY_FACE_ALONG[face] * on.y);
}

vec2 inventedCityLevels(vec3 up) {
  vec2 uv = vec2(atan(up.y, up.x) * 0.15915494 + 0.5, 0.5 - asin(clamp(up.z, -1.0, 1.0)) * 0.31830989);
  float level = textureLod(uInventedLand, uv, 0.0).g;
  if (level <= 0.0) return vec2(0.0);
  return vec2(withTowns(level, up * float(textureSize(uInventedLand, 0).x) * 0.15915494, TOWN_OCTAVES), level) * uCitiesGrown;
}

vec2 cityLevels(vec3 up) {
  if (uCitiesInvented > 0.5) return inventedCityLevels(up);
  if (dot(up, vec3(${LAUNCH_SITE.direction.join(', ')})) > ${LAUNCH_SITE.cosine}) return vec2(0.0);
  vec2 uv = vec2(atan(up.y, up.x) * 0.15915494 + 0.5, (90.0 - ${CITY_LIGHTS_NORTH}.0) / ${CITY_LIGHTS_SPAN}.0);
  uv.y = (90.0 - degrees(asin(clamp(up.z, -1.0, 1.0))) - (90.0 - ${CITY_LIGHTS_NORTH}.0)) / ${CITY_LIGHTS_SPAN}.0;
  if (uv.y <= 0.0 || uv.y >= 1.0) return vec2(0.0);
  return vec2(textureLod(uCityLights, uv, 0.0).r, textureLod(uCityLights, uv, ${Math.log2(COARSE_LIGHTS)}.0).r) * uCitiesGrown;
}

float builtShare(float level) {
  return level <= 0.0 ? 0.0 : min(1.05 * pow(level, 0.8), 1.0);
}

float urbanity(vec2 levels, float neighbourhood, float quarter) {
  return 0.55 * levels.x + 0.6 * levels.y + 0.5 * (neighbourhood - 0.5) + 0.3 * (quarter - 0.5);
}

int blockKind(vec2 levels, float neighbourhood, float quarter, vec4 chance, float urban) {
  float settled = smoothstep(0.2, 0.8, 0.6 * neighbourhood + 0.4 * quarter);
  if (levels.x <= 0.004) return ${BLOCK_KINDS.empty};
  if (settled > builtShare(levels.x)) return chance.x < 0.25 * levels.x + 0.01 ? ${BLOCK_KINDS.farm} : ${BLOCK_KINDS.empty};
  if (chance.x < 0.05) return ${BLOCK_KINDS.park};
  if (urban > 1.15 && quarter + 0.25 * chance.y > 0.62) return ${BLOCK_KINDS.towers};
  if (urban + 0.3 * (chance.y - 0.5) > 0.78) return ${BLOCK_KINDS.midrise};
  return chance.z < 0.03 + 0.1 * smoothstep(0.35, 0.75, urban) ? ${BLOCK_KINDS.works} : ${BLOCK_KINDS.houses};
}

CityBlock cityBlockAt(CityPlace place) {
  vec2 bend = vec2(cityNoise(place.cell, place.within, ${CITY_SALTS.bendX} + 32 * place.face), cityNoise(place.cell, place.within, ${CITY_SALTS.bendY} + 32 * place.face)) - 0.5;
  vec2 whole = floor(place.within + CITY_DISTRICT_BEND * bend);
  ivec2 district = place.cell + ivec2(whole);
  vec2 centre = whole + 0.5;
  vec2 on = onCityFace(vec2(district) + 0.5);
  vec2 squares = 1.0 + on * on;
  float r = squares.x + on.y * on.y;
  float e = squares.y * squares.x * squares.x / (r * r);
  float f = -on.x * on.y * squares.x * squares.y / (r * r);
  float g = squares.x * squares.y * squares.y / (r * r);
  float cellMetres = 1.5707963 * uGroundRadius * 1000.0 / float(CITY_CELLS);
  vec3 stretch = vec3(sqrt(e), f / sqrt(e), sqrt(g - f * f / e)) * cellMetres;
  vec2 cells = place.within - centre;
  vec2 metres = vec2(stretch.x * cells.x + stretch.y * cells.y, stretch.z * cells.y);
  uint hash = cityHash(district, ${CITY_SALTS.district} + 32 * place.face);
  vec4 chance = cityChances(hash);
  vec4 more = cityChances(hashUint(hash + 1u));
  float turn = 1.5707963 * chance.x;
  float c = cos(turn);
  float s = sin(turn);
  vec2 turned = vec2(c * metres.x + s * metres.y, c * metres.y - s * metres.x);
  ivec2 wobbleCell = (district & 1023) * 64 + ${WOBBLE_ORIGIN};
  vec2 wobble = vec2(cityNoise(wobbleCell, turned / CITY_WOBBLE_METRES, ${CITY_SALTS.wobbleX}), cityNoise(wobbleCell, turned / CITY_WOBBLE_METRES, ${CITY_SALTS.wobbleY})) - 0.5;
  turned += 2.0 * CITY_MOST_WOBBLE * chance.w * wobble;
  vec2 size = vec2(CITY_BLOCK_ACROSS.x + CITY_BLOCK_ACROSS.y * chance.y, CITY_BLOCK_ALONG.x + CITY_BLOCK_ALONG.y * chance.z);
  vec2 row = floor(turned / size);
  ivec2 number = ivec2(row);
  ivec2 every = 3 + ivec2(more.xy * 4.0);
  ivec2 lines = number + 1000 * every;
  vec4 streets = mix(vec4(CITY_STREET_HALF), vec4(CITY_ARTERIAL_HALF), vec4(equal(ivec4(lines.x % every.x, (lines.x + 1) % every.x, lines.y % every.y, (lines.y + 1) % every.y), ivec4(0))));
  vec2 middle = (row + 0.5) * size;
  vec2 back = vec2(c * middle.x - s * middle.y, s * middle.x + c * middle.y);
  vec2 blockWithin = centre + vec2((back.x - stretch.y * back.y / stretch.z) / stretch.x, back.y / stretch.z);
  float neighbourhood = cityNoise(place.cell, blockWithin, ${CITY_SALTS.neighbourhood} + 32 * place.face);
  float quarter = cityNoise(place.cell * 4, blockWithin * 4.0, ${CITY_SALTS.quarter} + 32 * place.face);
  vec2 levels = cityLevels(cityDirection(place.face, vec2(place.cell) + blockWithin));
  float urban = urbanity(levels, neighbourhood, quarter);
  int kind = blockKind(levels, neighbourhood, quarter, cityChances(hashUint(cityHash(number, ${CITY_SALTS.block}) ^ hash)), urban);
  return CityBlock(kind, number, district, size, turned - row * size, streets, urban, builtShare(levels.x));
}

struct CityLot {
  vec2 from;
  vec2 halfSize;
  vec4 chance;
  float pitch;
};

CityLot cityLotAt(CityBlock block, int face) {
  vec2 inner = block.size - vec2(block.streets.x + block.streets.y, block.streets.z + block.streets.w);
  vec2 at = block.at - block.streets.xz;
  vec2 count = block.kind == ${BLOCK_KINDS.houses} ? vec2(2.0, max(floor(inner.y / ${LOT_METRES.house}.0), 1.0))
    : block.kind == ${BLOCK_KINDS.midrise} ? vec2(2.0, max(floor(inner.y / ${LOT_METRES.midrise}.0), 1.0))
    : block.kind == ${BLOCK_KINDS.towers} ? vec2(2.0, max(floor(inner.y / ${LOT_METRES.tower}.0), 1.0)) : vec2(1.0, 2.0);
  vec2 lotSize = inner / count;
  vec2 lot = clamp(floor(at / lotSize), vec2(0.0), count - 1.0);
  ivec2 number = ivec2(lot) + block.number * ivec2(8, 32) + (block.district & 1023) * 4096;
  vec4 chance = cityChances(cityHash(number, ${CITY_SALTS.lot} + 32 * face));
  float side = lot.x > 0.5 ? 1.0 : -1.0;
  vec2 halfSize = vec2(0.0);
  vec2 centre = vec2(0.0);
  if (block.kind == ${BLOCK_KINDS.houses}) {
    if (chance.x >= 0.08) halfSize = vec2(4.5 + 2.0 * chance.y, 4.2 + 2.3 * chance.z);
    centre = vec2(side * (0.5 * lotSize.x - 6.0 - halfSize.x), (chance.w - 0.5) * (lotSize.y - 2.0 * halfSize.y - 2.0));
  } else if (block.kind == ${BLOCK_KINDS.midrise}) {
    if (chance.x >= 0.06) halfSize = vec2(6.5 + 2.0 * chance.y, 0.5 * lotSize.y - (chance.z > 0.7 ? 2.5 : 0.15));
    centre = vec2(side * (0.5 * lotSize.x - halfSize.x - 1.0), 0.0);
  } else if (block.kind == ${BLOCK_KINDS.works}) {
    halfSize = 0.5 * lotSize * (0.5 + 0.35 * chance.yz);
    centre = (chance.xw - 0.5) * (lotSize - 2.0 * halfSize - 4.0);
  } else if (block.kind == ${BLOCK_KINDS.towers}) {
    if (chance.x >= 0.1) halfSize = min(0.5 * lotSize - 3.0, 10.0 + 10.0 * chance.yz);
  } else if (block.kind == ${BLOCK_KINDS.farm}) {
    halfSize = lot.y > 0.5 ? vec2(${FARM_HALF[1].map((v) => v.toFixed(1)).join(', ')}) : vec2(${FARM_HALF[0].map((v) => v.toFixed(1)).join(', ')});
    centre = vec2((chance.x - 0.5) * 20.0, (0.5 - lot.y) * (lotSize.y - 2.0 * halfSize.y - 20.0 * (0.5 + chance.y)));
  }
  return CityLot(at - (lot + 0.5) * lotSize - centre, halfSize, chance, lotSize.y);
}`;

const UINT = 4294967296;

function hashUint(value) {
  let x = value >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  x = Math.imul(x, 0x7feb352d) >>> 0;
  x = (x ^ (x >>> 15)) >>> 0;
  x = Math.imul(x, 0x846ca68b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

const cityHash = (x, y, salt) => hashUint(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(salt, 83492791));
export const chancesOf = (hash) => [hash & 255, (hash >>> 8) & 255, (hash >>> 16) & 255, hash >>> 24].map((byte) => byte / 256);
export const nextHash = (hash) => hashUint((hash + 1) % UINT);
const mix = (a, b, t) => a + (b - a) * t;

const smoothstep = (low, high, value) => {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

const eased = (f) => f * f * (3 - 2 * f);

function cityNoise(x, y, salt) {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  const fx = eased(x - cx);
  const fy = eased(y - cy);
  const low = mix(cityHash(cx, cy, salt) >>> 16, cityHash(cx + 1, cy, salt) >>> 16, fx);
  const high = mix(cityHash(cx, cy + 1, salt) >>> 16, cityHash(cx + 1, cy + 1, salt) >>> 16, fx);
  return mix(low, high, fy) / 65535;
}

const onFace = (cells) => Math.tan(((cells / CITY_CELLS) * 2 - 1) * (Math.PI / 4));

export function cityDirection(face, x, y) {
  const { normal, across, along } = CUBE_FACES[face];
  const [a, b] = [onFace(x), onFace(y)];
  const point = normal.map((value, axis) => value + a * across[axis] + b * along[axis]);
  const length = Math.hypot(...point);
  return point.map((value) => value / length);
}

export function cityPlaceOf(up) {
  const dot = (axis) => axis[0] * up[0] + axis[1] * up[1] + axis[2] * up[2];
  const [x, y, z] = up.map(Math.abs);
  const face = x >= y && x >= z ? (up[0] > 0 ? 0 : 1) : y >= z ? (up[1] > 0 ? 2 : 3) : up[2] > 0 ? 4 : 5;
  const { normal, across, along } = CUBE_FACES[face];
  const cells = [across, along].map((axis) => (((Math.atan(dot(axis) / dot(normal)) * 4) / Math.PI + 1) / 2) * CITY_CELLS);
  return { face, x: cells[0], y: cells[1] };
}

function lightAt({ width, height, tiles, values, texels }, u, v) {
  const fx = u * width - 0.5;
  const fy = Math.min(height - 1, Math.max(0, v * height - 0.5));
  const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
  const across = width / texels;
  const at = (x, y) => {
    const [column, row] = [((x % width) + width) % width, Math.min(height - 1, y)];
    return values[tiles[Math.floor(row / texels) * across + Math.floor(column / texels)] + (row % texels) * texels + (column % texels)];
  };
  return mix(mix(at(x0, y0), at(x0 + 1, y0), fx - x0), mix(at(x0, y0 + 1), at(x0 + 1, y0 + 1), fx - x0), fy - y0) / 255;
}

export const REACH_PER_METRE = 180;

function inventedLevelsAt(towns, grown, up) {
  const level = sampleMap(towns, mapCoordinates(up));
  if (level <= 0) return [0, 0];
  const inTexels = up.map((value) => (value * towns.width) / (2 * Math.PI));
  const withTowns = Math.min(1, Math.max(0, level * (1 + TOWN_CONTRAST * detailNoise(inTexels, TOWN_OCTAVES))));
  return [withTowns * grown, level * grown];
}

export function levelsAt({ fine, coarse, towns }, grown, up) {
  if (towns) return inventedLevelsAt(towns, grown, up);
  const { direction, cosine } = LAUNCH_SITE;
  if (up[0] * direction[0] + up[1] * direction[1] + up[2] * direction[2] > cosine) return [0, 0];
  const u = Math.atan2(up[1], up[0]) / (2 * Math.PI) + 0.5;
  const v = (CITY_LIGHTS_NORTH - (Math.asin(up[2]) * 180) / Math.PI) / CITY_LIGHTS_SPAN;
  return v <= 0 || v >= 1 ? [0, 0] : [lightAt(fine, u, v) * grown, lightAt(coarse, u, v) * grown];
}

const builtShare = (level) => (level <= 0 ? 0 : Math.min(1.05 * level ** 0.8, 1));

function blockKind([level], neighbourhood, quarter, chance, urban) {
  const settled = smoothstep(0.2, 0.8, 0.6 * neighbourhood + 0.4 * quarter);
  if (level <= 0.004) return BLOCK_KINDS.empty;
  if (settled > builtShare(level)) return chance[0] < 0.25 * level + 0.01 ? BLOCK_KINDS.farm : BLOCK_KINDS.empty;
  if (chance[0] < 0.05) return BLOCK_KINDS.park;
  if (urban > 1.15 && quarter + 0.25 * chance[1] > 0.62) return BLOCK_KINDS.towers;
  if (urban + 0.3 * (chance[1] - 0.5) > 0.78) return BLOCK_KINDS.midrise;
  return chance[2] < 0.03 + 0.1 * smoothstep(0.35, 0.75, urban) ? BLOCK_KINDS.works : BLOCK_KINDS.houses;
}

export function districtOf(face, x, y) {
  const bend = [CITY_SALTS.bendX, CITY_SALTS.bendY].map((salt) => cityNoise(x, y, salt + 32 * face) - 0.5);
  return [Math.floor(x + DISTRICT_BEND * bend[0]), Math.floor(y + DISTRICT_BEND * bend[1])];
}

export function districtPlan(face, dx, dy, radiusKm) {
  const [a, b] = [onFace(dx + 0.5), onFace(dy + 0.5)];
  const [sx, sy, r] = [1 + a * a, 1 + b * b, 1 + a * a + b * b];
  const e = (sy * sx * sx) / (r * r);
  const f = (-a * b * sx * sy) / (r * r);
  const g = (sx * sy * sy) / (r * r);
  const cellMetres = ((Math.PI / 2) * radiusKm * 1000) / CITY_CELLS;
  const stretch = [Math.sqrt(e), f / Math.sqrt(e), Math.sqrt(g - (f * f) / e)].map((value) => value * cellMetres);
  const hash = cityHash(dx, dy, CITY_SALTS.district + 32 * face);
  const chance = chancesOf(hash);
  const more = chancesOf(nextHash(hash));
  const [c, s] = [Math.cos((Math.PI / 2) * chance[0]), Math.sin((Math.PI / 2) * chance[0])];
  return {
    face,
    dx,
    dy,
    hash,
    stretch,
    turn: [c, s],
    wobble: 2 * MOST_WOBBLE * chance[3],
    size: [BLOCK_ACROSS[0] + BLOCK_ACROSS[1] * chance[1], BLOCK_ALONG[0] + BLOCK_ALONG[1] * chance[2]],
    every: [3 + Math.floor(more[0] * 4), 3 + Math.floor(more[1] * 4)],
  };
}

function wobbled({ dx, dy, wobble }, [x, y]) {
  const [cx, cy] = [(dx & 1023) * 64 + WOBBLE_ORIGIN, (dy & 1023) * 64 + WOBBLE_ORIGIN];
  return [CITY_SALTS.wobbleX, CITY_SALTS.wobbleY].map((salt) => wobble * (cityNoise(cx + x / WOBBLE_METRES, cy + y / WOBBLE_METRES, salt) - 0.5));
}

function cellsFromTurned({ dx, dy, stretch, turn: [c, s] }, [x, y]) {
  const back = [c * x - s * y, s * x + c * y];
  return [dx + 0.5 + (back[0] - (stretch[1] * back[1]) / stretch[2]) / stretch[0], dy + 0.5 + back[1] / stretch[2]];
}

export function planned(plan, x, y) {
  const { dx, dy, stretch, turn: [c, s] } = plan;
  const cells = [x - dx - 0.5, y - dy - 0.5];
  const metres = [stretch[0] * cells[0] + stretch[1] * cells[1], stretch[2] * cells[1]];
  const turned = [c * metres[0] + s * metres[1], c * metres[1] - s * metres[0]];
  const wobble = wobbled(plan, turned);
  return turned.map((value, axis) => value + wobble[axis]);
}

const WOBBLE_UNDOING_STEPS = 5;
const WOBBLE_UNDOING_STEPS_NEARBY = 2;

function withoutWobble(plan, at, guess, steps) {
  let turned = guess;
  for (let step = 0; step < steps; step++) {
    const wobble = wobbled(plan, turned);
    turned = [at[0] - wobble[0], at[1] - wobble[1]];
  }
  return turned;
}

export const cellsOfPlanned = (plan, at) => cellsFromTurned(plan, withoutWobble(plan, at, at, WOBBLE_UNDOING_STEPS));

export function cellsOfFootprint(plan, { centre, half: [halfX, halfY] }) {
  const middle = withoutWobble(plan, centre, centre, WOBBLE_UNDOING_STEPS);
  const cellsAt = (x, y) => cellsFromTurned(plan, withoutWobble(plan, [centre[0] + x, centre[1] + y], [middle[0] + x, middle[1] + y], WOBBLE_UNDOING_STEPS_NEARBY));
  const cells = cellsFromTurned(plan, middle);
  const near = [cellsAt(-halfX, -halfY), cellsAt(halfX, -halfY)];
  const opposite = near.map((corner) => [2 * cells[0] - corner[0], 2 * cells[1] - corner[1]]);
  return { cells, corners: [near[0], near[1], opposite[1], opposite[0]] };
}

export function cityBlock(plan, lights, grown, bx, by) {
  const { face, size, every, hash } = plan;
  const streetHalf = (line, k) => ((((line % every[k]) + every[k]) % every[k]) === 0 ? ARTERIAL_HALF_METRES : STREET_HALF_METRES);
  const [x, y] = cellsFromTurned(plan, [(bx + 0.5) * size[0], (by + 0.5) * size[1]]);
  const neighbourhood = cityNoise(x, y, CITY_SALTS.neighbourhood + 32 * face);
  const quarter = cityNoise(x * 4, y * 4, CITY_SALTS.quarter + 32 * face);
  const levels = levelsAt(lights, grown, cityDirection(face, x, y));
  const urban = 0.55 * levels[0] + 0.6 * levels[1] + 0.5 * (neighbourhood - 0.5) + 0.3 * (quarter - 0.5);
  const kind = blockKind(levels, neighbourhood, quarter, chancesOf(hashUint((cityHash(bx, by, CITY_SALTS.block) ^ hash) >>> 0)), urban);
  return { kind, bx, by, urban, quarter, size, streets: [streetHalf(bx, 0), streetHalf(bx + 1, 0), streetHalf(by, 1), streetHalf(by + 1, 1)] };
}

function lotsAcross(kind, along) {
  if (kind === BLOCK_KINDS.houses) return [2, Math.max(1, Math.floor(along / LOT_METRES.house))];
  if (kind === BLOCK_KINDS.midrise) return [2, Math.max(1, Math.floor(along / LOT_METRES.midrise))];
  if (kind === BLOCK_KINDS.towers) return [2, Math.max(1, Math.floor(along / LOT_METRES.tower))];
  return [1, 2];
}

function footprintOn(kind, lot, lotSize, chance) {
  const side = lot[0] ? 1 : -1;
  if (kind === BLOCK_KINDS.houses) {
    if (chance[0] < 0.08) return null;
    const half = [4.5 + 2 * chance[1], 4.2 + 2.3 * chance[2]];
    return { half, centre: [side * (lotSize[0] / 2 - 6 - half[0]), (chance[3] - 0.5) * (lotSize[1] - 2 * half[1] - 2)] };
  }
  if (kind === BLOCK_KINDS.midrise) {
    if (chance[0] < 0.06) return null;
    const half = [6.5 + 2 * chance[1], lotSize[1] / 2 - (chance[2] > 0.7 ? 2.5 : 0.15)];
    return { half, centre: [side * (lotSize[0] / 2 - half[0] - 1), 0] };
  }
  if (kind === BLOCK_KINDS.works) {
    const half = [1, 2].map((k) => (lotSize[k - 1] / 2) * (0.5 + 0.35 * chance[k]));
    return { half, centre: [chance[0], chance[3]].map((value, axis) => (value - 0.5) * (lotSize[axis] - 2 * half[axis] - 4)) };
  }
  if (kind === BLOCK_KINDS.towers) {
    if (chance[0] < 0.1) return null;
    return { half: [1, 2].map((k) => Math.min(lotSize[k - 1] / 2 - 3, 10 + 10 * chance[k])), centre: [0, 0] };
  }
  const half = FARM_HALF[lot[1]];
  return { half, centre: [(chance[0] - 0.5) * 20, (0.5 - lot[1]) * (lotSize[1] - 2 * half[1] - 20 * (0.5 + chance[1]))] };
}

export function buildingsOn({ dx, dy, face }, { kind, bx, by, size, streets }) {
  if (kind === BLOCK_KINDS.empty || kind === BLOCK_KINDS.park) return [];
  const inner = [size[0] - streets[0] - streets[1], size[1] - streets[2] - streets[3]];
  const count = lotsAcross(kind, inner[1]);
  const lotSize = inner.map((value, axis) => value / count[axis]);
  const corner = [bx * size[0] + streets[0], by * size[1] + streets[2]];
  const buildings = [];
  for (let j = 0; j < count[1]; j++) {
    for (let i = 0; i < count[0]; i++) {
      const hash = cityHash(i + bx * 8 + (dx & 1023) * 4096, j + by * 32 + (dy & 1023) * 4096, CITY_SALTS.lot + 32 * face);
      const chance = chancesOf(hash);
      const footprint = footprintOn(kind, [i, j], lotSize, chance);
      if (!footprint) continue;
      const centre = [i, j].map((lot, axis) => corner[axis] + (lot + 0.5) * lotSize[axis] + footprint.centre[axis]);
      buildings.push({ centre, half: footprint.half, hash, second: j });
    }
  }
  return buildings;
}
