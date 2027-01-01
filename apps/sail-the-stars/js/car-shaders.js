import { FARTHEST_SEEN_METRES, GROUND_SURFACE, NEAREST_SEEN_METRES } from './shaders.js';

const BOX_CORNERS = 8;
const FACE_OF_CORNER = [0, 2, 3, 1, 5, 5, 5, 5];
const FACES_ENDING_AT_THEIR_CORNER = [[2, 6, 4, 0], [1, 5, 7, 3], [0, 4, 5, 1], [3, 7, 6, 2], [5, 7, 6, 4]];
export const BOX_INDICES = 6 * FACES_ENDING_AT_THEIR_CORNER.length;
export const WHOLE_CAR_INDICES = 2 * BOX_INDICES;
const LAMPS_APART_METRES = 1.3;
const LAMPS_TOLD_APART_PIXELS = 2.5;

export const lampsSeen = (awayKm, pixelAngle) => (LAMPS_APART_METRES / (awayKm * 1000 * pixelAngle) > LAMPS_TOLD_APART_PIXELS ? 2 : 1);

export function carIndices() {
  const box = FACES_ENDING_AT_THEIR_CORNER.flatMap(([a, b, c, last]) => [a, b, last, b, c, last]);
  return new Uint16Array([...box, ...box.map((corner) => corner + BOX_CORNERS)]);
}

export const SEEN_FROM_CAMERA = `
uniform vec3 uLocalRight;
uniform vec3 uLocalUp;
uniform vec3 uLocalForward;
uniform vec2 uTanHalf;

vec3 seenFrom(vec3 fromCamera) {
  return vec3(dot(fromCamera, uLocalRight), dot(fromCamera, uLocalUp), dot(fromCamera, uLocalForward));
}

vec4 onScreen(vec3 seen) {
  return vec4(seen.xy / uTanHalf, 0.0, seen.z);
}`;

export const NEARER_DEPTH = `
uniform float uNearerShare;
float nearerDepth(float ahead) {
  return clamp(log2(max(ahead * (1.0 - uNearerShare), ${NEAREST_SEEN_METRES}) / ${NEAREST_SEEN_METRES}) / log2(${FARTHEST_SEEN_METRES.toFixed(1)} / ${NEAREST_SEEN_METRES}), 0.0, 1.0);
}`;

export const DEPTH_ON_SCREEN = `
${NEARER_DEPTH}
vec4 onScreenWithDepth(vec3 seen, float nearer) {
  vec4 at = onScreen(seen);
  at.z = (2.0 * nearerDepth(seen.z * nearer) - 1.0) * seen.z;
  return at;
}

const float MOST_DEPTH_BENT = 1.4;

float depthBendUndone(float nearest, float farthest) {
  float bent = min(abs(log(max(farthest, 1.0) / max(nearest, 1.0))), MOST_DEPTH_BENT);
  return exp(-0.125 * bent * bent);
}`;

export const CAR = `
struct Car {
  bool present;
  int type;
  uint hash;
  vec3 at;
  vec3 forward;
  vec3 up;
};

const uint VANS_IN_256 = 32u;
const float HALF_LENGTHS[3] = float[3](2.2, 2.7, 5.2);
const uint PAINTS[8] = uint[8](0u, 0u, 6u, 6u, 3u, 7u, 5u, 1u);
const float PAINT_SHADES[8] = float[8](1.2, 0.8, 0.3, 0.7, 1.0, 0.8, 0.9, 0.9);

int carType(uint hash, uint trucksIn256) {
  uint lot = hash >> 24;
  return lot < trucksIn256 ? 2 : lot < trucksIn256 + VANS_IN_256 ? 1 : 0;
}

uint paintOf(Car car) {
  return (car.hash >> 18) & 7u;
}`;

export const carVertex = (places) => `#version 300 es
precision highp float;
precision highp int;
${GROUND_SURFACE}
${places}
${DEPTH_ON_SCREEN}
out vec3 vFromCamera;
out vec3 vInBox;
flat out uint vFacing;
flat out uint vPalette;
flat out float vShade;
flat out int vCabin;

const vec3 BODIES[3] = vec3[3](vec3(0.9, HALF_LENGTHS[0], 0.8), vec3(1.0, HALF_LENGTHS[1], 1.1), vec3(1.25, HALF_LENGTHS[2], 1.3));
const vec3 CABINS[3] = vec3[3](vec3(0.78, 1.15, 1.45), vec3(0.95, 2.2, 2.2), vec3(1.25, 4.5, 3.6));
const float CABINS_BACK[3] = float[3](-0.25, -0.45, -0.7);
const int FACE_OF_CORNER[${BOX_CORNERS}] = int[${BOX_CORNERS}](${FACE_OF_CORNER.join(', ')});
const float CLEARANCE = 0.25;

void main() {
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  Car car = carAt(gl_InstanceID);
  if (!car.present) return;
  int type = car.type;
  vCabin = gl_VertexID / ${BOX_CORNERS};
  int corner = gl_VertexID % ${BOX_CORNERS};
  int face = FACE_OF_CORNER[corner];
  float turn = float(face & 1) * 2.0 - 1.0;
  vec3 unit = vec3(ivec3(corner, corner >> 1, corner >> 2) & 1) * 2.0 - 1.0;
  vec3 facing = face < 2 ? vec3(turn, 0.0, 0.0) : face < 4 ? vec3(0.0, turn, 0.0) : vec3(0.0, 0.0, turn);
  vec3 halves = vCabin == 1 ? CABINS[type] : BODIES[type];
  float low = vCabin == 1 ? BODIES[type].z : CLEARANCE;
  vec3 place = vec3(unit.xy * halves.xy, unit.z > 0.0 ? halves.z : low);
  if (vCabin == 1) {
    if (type == 0 && unit.z > 0.0) place.y *= 0.68;
    place.y += CABINS_BACK[type];
  }
  vec3 side = cross(car.forward, car.up);
  vInBox = unit;
  uint paint = paintOf(car);
  vPalette = type == 2 && vCabin == 1 ? 0u : PAINTS[paint];
  vShade = type == 2 && vCabin == 1 ? 1.1 : PAINT_SHADES[paint];
  if (vCabin == 1 && type != 2 && face < 4) vCabin = 2;
  if (type == 2 && face < 2 && vCabin == 0) vShade = 0.3;
  vFacing = packedFacing(normalize(side * facing.x + car.forward * facing.y + car.up * facing.z));
  vFromCamera = car.at + side * place.x + car.forward * place.y + car.up * place.z;
  float reach = HALF_LENGTHS[car.type];
  float ahead = dot(car.at, uLocalForward);
  gl_Position = onScreenWithDepth(seenFrom(vFromCamera), depthBendUndone(ahead - reach, ahead + reach));
}`;

export const CAR_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
${GROUND_SURFACE}
in vec3 vFromCamera;
in vec3 vInBox;
flat in uint vFacing;
flat in uint vPalette;
flat in float vShade;
flat in int vCabin;
layout(location = 0) out uvec4 outSurface;

const float WHEELS_BELOW = -0.45;
const uint GLASS_BLUE = 5u;

void main() {
  bool low = vCabin == 0 && vInBox.z < WHEELS_BELOW;
  bool glass = vCabin == 2 && vInBox.z < 0.75;
  outSurface = packedFacingSurface(length(vFromCamera), GRASS_KIND, vFacing, glass ? packedBuilding(GLASS_BLUE, 0.25, 0.8, 0.0) : packedBuilding(vPalette, low ? 0.15 : vShade, 0.0, 0.0));
}`;

export const distantCarVertex = (places) => `#version 300 es
precision highp float;
precision highp int;
${GROUND_SURFACE}
${places}
${DEPTH_ON_SCREEN}
uniform float uPixelAngle;
flat out float vAway;
flat out uint vFacing;
flat out uint vPalette;
flat out float vShade;

const float SEEN_WIDTH_METRES[3] = float[3](2.6, 3.2, 4.6);

void main() {
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  gl_PointSize = 1.0;
  Car car = carAt(gl_InstanceID);
  if (!car.present) return;
  uint paint = paintOf(car);
  vPalette = car.type == 2 ? 0u : PAINTS[paint];
  vShade = car.type == 2 ? 1.1 : PAINT_SHADES[paint];
  vFacing = packedFacing(car.up);
  vAway = length(car.at);
  gl_Position = onScreenWithDepth(seenFrom(car.at + car.up), 1.0);
  gl_PointSize = max(1.0, SEEN_WIDTH_METRES[car.type] / (vAway * uPixelAngle));
}`;

export const DISTANT_CAR_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
${GROUND_SURFACE}
flat in float vAway;
flat in uint vFacing;
flat in uint vPalette;
flat in float vShade;
layout(location = 0) out uvec4 outSurface;

void main() {
  outSurface = packedFacingSurface(vAway, GRASS_KIND, vFacing, packedBuilding(vPalette, vShade, 0.0, 0.0));
}`;

export const carLightVertex = (places) => `#version 300 es
precision highp float;
precision highp int;
${places}
uniform float uPixelAngle;
uniform float uDark;
uniform float uSeenToMetres;
uniform int uLampsPerCar;
uniform float uCarsPerLight;
${DEPTH_ON_SCREEN}
flat out vec3 vLight;
flat out float vRadius;

const vec3 HEADLIGHT = vec3(1.0, 0.9, 0.72);
const vec3 TAIL_LIGHT = vec3(1.0, 0.05, 0.02);
const float HEADLIGHT_CANDELAS = 4000.0;
const float SEEN_FROM_ABOVE_CANDELAS = 900.0;
const float TAIL_CANDELAS = 1000.0;
const float CANDELAS_TO_LIGHT = 0.12;
const float AIR_METRES = 40000.0;
const float LAMP_METRES = 0.12;
const float BRIGHTEST = 30.0;

void main() {
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  gl_PointSize = 1.0;
  Car car = carAt(gl_VertexID / uLampsPerCar);
  if (!car.present) return;
  vec3 side = cross(car.forward, car.up);
  float away = length(car.at);
  float towardUs = -dot(car.at, car.forward) / away;
  bool front = towardUs > 0.0;
  float lamp = uLampsPerCar == 1 ? 0.0 : (float(gl_VertexID % 2) - 0.5) * ${LAMPS_APART_METRES};
  vec3 place = car.at + side * lamp + car.forward * (front ? 1.0 : -1.0) * (HALF_LENGTHS[car.type] + 0.05) + car.up * 0.75;
  float candelas = front ? SEEN_FROM_ABOVE_CANDELAS + HEADLIGHT_CANDELAS * pow(towardUs, 6.0) : TAIL_CANDELAS * mix(0.4, 1.0, -towardUs);
  candelas *= 2.0 * uCarsPerLight / float(uLampsPerCar);
  float pixelMetres = away * uPixelAngle;
  vRadius = max(1.0, LAMP_METRES / pixelMetres);
  float light = candelas * CANDELAS_TO_LIGHT / (pixelMetres * pixelMetres * vRadius * vRadius);
  light = min(light, BRIGHTEST) * exp(-away / AIR_METRES) * uDark * (1.0 - smoothstep(0.8, 1.0, away / uSeenToMetres));
  vLight = (front ? HEADLIGHT : TAIL_LIGHT) * light;
  gl_Position = onScreenWithDepth(seenFrom(place), 1.0);
  gl_PointSize = 2.0 * ceil(vRadius) + 1.0;
}`;

export const CAR_LIGHT_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
flat in vec3 vLight;
flat in float vRadius;
out vec4 outColour;

void main() {
  vec2 off = (gl_PointCoord - 0.5) * (2.0 * ceil(vRadius) + 1.0) / vRadius;
  outColour = vec4(vLight * exp(-2.0 * dot(off, off)) * 0.64, 0.0);
}`;

export const headlightPoolVertex = (places) => `#version 300 es
precision highp float;
precision highp int;
${places}
${DEPTH_ON_SCREEN}
out vec2 vInPool;

const float POOL_LENGTH = 32.0;
const float POOL_HALF_WIDTH = 4.0;
const float ABOVE_ROAD = 0.05;

void main() {
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  Car car = carAt(gl_InstanceID);
  if (!car.present) return;
  vInPool = vec2(float(gl_VertexID & 1) * 2.0 - 1.0, float(gl_VertexID >> 1));
  vec3 from = seenFrom(car.at + cross(car.forward, car.up) * vInPool.x * POOL_HALF_WIDTH + car.forward * HALF_LENGTHS[car.type] + car.up * ABOVE_ROAD);
  vec3 to = from + seenFrom(car.forward) * POOL_LENGTH;
  gl_Position = onScreenWithDepth(vInPool.y > 0.5 ? to : from, depthBendUndone(from.z, to.z));
}`;

export const HEADLIGHT_POOL_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in vec2 vInPool;
uniform float uDark;
out vec4 outColour;

const vec3 POOL_LIGHT = vec3(1.0, 0.9, 0.72) * 0.9;

void main() {
  float spread = 0.3 + 0.7 * vInPool.y;
  float across = exp(-3.0 * vInPool.x * vInPool.x / (spread * spread)) * (1.0 - vInPool.x * vInPool.x);
  float along = smoothstep(0.0, 0.15, vInPool.y) * (1.0 - vInPool.y) * (1.0 - vInPool.y);
  outColour = vec4(POOL_LIGHT * uDark * across * along, 0.0);
}`;
