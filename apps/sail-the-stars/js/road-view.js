import { setUniforms } from './gl.js';
import { EMBANKMENT_RUN, ROAD_KINDS, ROAD_TEXTURE_WIDTH, STEPS_PER_SPAN, VIADUCT_FROM_METRES } from './road-network.js';
import { BRIGHTEST_ALBEDO, FARTHEST_SEEN_METRES, GROUND_SURFACE, NEAREST_SEEN_METRES } from './shaders.js';
import { paintedFromMetres } from './roads.js';
import { LANES_DRAWN } from './traffic.js';

const SECTION_CORNERS = 6;
const PILLAR_EVERY_STEPS = 2;
const PILLARS_SEEN_KM = 4;
const BOX_CORNERS = 24;
const LAMPS_APART_METRES = 1.3;
const WHOLE_CARS_KM = 1;
const ROAD_POINTS_UNIT = 0;

const ROAD_PLACES = `
uniform highp sampler2D uRoadPoints;
uniform vec3 uRoadFromCamera;
uniform vec3 uRoadCentreKm;
uniform vec3 uLocalRight;
uniform vec3 uLocalUp;
uniform vec3 uLocalForward;
uniform vec2 uTanHalf;
uniform int uRoadSteps;

vec4 roadPoint(int step) {
  int at = clamp(step, 0, uRoadSteps);
  return texelFetch(uRoadPoints, ivec2(at % ${ROAD_TEXTURE_WIDTH}, at / ${ROAD_TEXTURE_WIDTH}), 0);
}

vec3 upAt(vec3 onRoad) {
  return normalize(uRoadCentreKm + onRoad * 0.001);
}

vec3 seenFrom(vec3 fromCamera) {
  return vec3(dot(fromCamera, uLocalRight), dot(fromCamera, uLocalUp), dot(fromCamera, uLocalForward));
}

vec4 onScreen(vec3 seen) {
  return vec4(seen.xy / uTanHalf, 0.0, seen.z);
}`;

const ROAD_DEPTH = `
uniform float uNearerShare;
float roadDepth(float ahead) {
  return clamp(log2(max(ahead * (1.0 - uNearerShare), ${NEAREST_SEEN_METRES}) / ${NEAREST_SEEN_METRES}) / log2(${FARTHEST_SEEN_METRES.toFixed(1)} / ${NEAREST_SEEN_METRES}), 0.0, 1.0);
}`;

const TRAFFIC_PLACES = `
uniform vec4 uLanes[${LANES_DRAWN}];
uniform vec3 uLaneCars[${LANES_DRAWN}];
uniform int uLaneCount;
uniform vec2 uAlongMetres;
uniform float uStepMetres;
uniform float uBusy;

struct Car {
  bool present;
  uint hash;
  vec3 at;
  vec3 forward;
  vec3 up;
};

uint scrambled(uint x) {
  x ^= x >> 15;
  x *= 0x2c1b3c6du;
  x ^= x >> 12;
  x *= 0x297a2d39u;
  return x ^ (x >> 15);
}

Car carAt(int index) {
  int lane = index % uLaneCount;
  float k = float(index / uLaneCount);
  vec4 place = uLanes[lane];
  Car car;
  uint number = uint(mod(uLaneCars[lane].x + k, 65536.0));
  car.hash = scrambled(number * 2654435u + uint(lane) * 7919u + uint(uRoadSteps) * 104729u);
  float jitter = 0.6 * float(car.hash & 255u) / 255.0;
  float driven = uLaneCars[lane].y + place.x + (k + jitter) * place.y;
  float along = place.z > 0.0 ? driven : uStepMetres * float(uRoadSteps) - driven;
  car.present = k < uLaneCars[lane].z && along >= uAlongMetres.x && along < uAlongMetres.y && float((car.hash >> 8) & 1023u) < uBusy * 1024.0;
  if (!car.present) return car;
  float steps = along / uStepMetres;
  int from = min(int(steps), uRoadSteps - 1);
  vec3 a = roadPoint(from).xyz;
  vec3 b = roadPoint(from + 1).xyz;
  vec3 onRoad = mix(a, b, steps - float(from));
  vec3 ahead = normalize(b - a);
  car.up = upAt(onRoad);
  vec3 side = normalize(cross(ahead, car.up));
  car.up = cross(side, ahead);
  car.at = uRoadFromCamera + onRoad + side * place.w;
  car.forward = ahead * place.z;
  return car;
}`;

export const ROAD_VERTEX = `#version 300 es
precision highp float;
precision highp int;
${ROAD_PLACES}
uniform ivec2 uSpan;
uniform int uStride;
uniform float uHalfWidth;
uniform float uStepMetres;
out vec3 vFromCamera;
out float vAhead;
out vec3 vNormal;
out vec2 vOnDeck;
out float vDrop;
flat out int vPart;

const float VIADUCT_DEPTH = 1.5;
const float BURIED = 1.5;

void main() {
  int step = min(uSpan.x + uStride * (gl_VertexID / ${SECTION_CORNERS}), uSpan.y);
  int corner = gl_VertexID % ${SECTION_CORNERS};
  vec4 here = roadPoint(step);
  vec3 up = upAt(here.xyz);
  vec3 side = normalize(cross(roadPoint(step + 1).xyz - roadPoint(step - 1).xyz, up));
  float across = corner < 3 ? -1.0 : 1.0;
  bool foot = corner == 0 || corner == 5;
  bool viaduct = here.w > ${VIADUCT_FROM_METRES}.0;
  vec3 outward = side * across;
  vec3 place = here.xyz + outward * uHalfWidth;
  if (foot) place += viaduct ? -up * VIADUCT_DEPTH : outward * here.w * ${EMBANKMENT_RUN} - up * (here.w + BURIED);
  vPart = corner == 0 || corner == 1 ? -1 : corner > 3 ? 1 : 0;
  vNormal = vPart == 0 ? up : normalize(outward + (viaduct ? vec3(0.0) : up * ${EMBANKMENT_RUN}));
  vOnDeck = vec2(across * uHalfWidth, float(step - uSpan.x) * uStepMetres);
  vDrop = here.w;
  vFromCamera = uRoadFromCamera + place;
  vec3 seen = seenFrom(vFromCamera);
  vAhead = seen.z;
  gl_Position = onScreen(seen);
}`;

export const ROAD_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
${GROUND_SURFACE}
${ROAD_DEPTH}
in vec3 vFromCamera;
in float vAhead;
in vec3 vNormal;
in vec2 vOnDeck;
in float vDrop;
flat in int vPart;
uniform float uHalfWidth;
uniform float uPixelAngle;
uniform vec2 uLaneLines;
uniform float uPaintedFromMetres;
layout(location = 0) out uvec4 outSurface;

const float ASPHALT_SHADE = 0.3;
const float PAINT_SHADE = 1.5;
const float LINE_HALF = 0.09;
const float DASHES_METRES = 12.0;
const float MEDIAN_HALF = 1.3;
const uint CONCRETE = 3u;

float covered(float fromMiddle, float halfWidth, float blur) {
  return clamp((min(fromMiddle + 0.5 * blur, halfWidth) - max(fromMiddle - 0.5 * blur, -halfWidth)) / blur, 0.0, 1.0);
}

void main() {
  gl_FragDepth = roadDepth(vAhead);
  float distance = length(vFromCamera);
  if (distance > uPaintedFromMetres) discard;
  vec3 normal = normalize(vNormal);
  if (vPart != 0) {
    outSurface = vDrop > ${VIADUCT_FROM_METRES}.0 ? packedSurface(distance, GRASS_KIND, normal, packedBuilding(CONCRETE, 0.9, 0.0, 0.0)) : packedSurface(distance, GROUND_KIND, normal, packedMeshFineness(4.0, 1.0));
    return;
  }
  float off = abs(vOnDeck.x);
  float blur = max(fwidth(vOnDeck.x), 1e-3);
  float blurAlong = max(fwidth(vOnDeck.y), 1e-3);
  float dash = mix(covered(mod(vOnDeck.y, DASHES_METRES) - 0.5 * DASHES_METRES, 1.5, min(blurAlong, 3.0)), 0.25, smoothstep(3.0, DASHES_METRES, blurAlong));
  float paint = covered(off - uLaneLines.y, LINE_HALF, blur) + dash * covered(off - uLaneLines.x, LINE_HALF, blur);
  float shade = mix(ASPHALT_SHADE, PAINT_SHADE, min(paint, 1.0));
  if (uHalfWidth > 8.0) {
    paint = covered(off - MEDIAN_HALF - 0.5, LINE_HALF, blur);
    shade = mix(shade, PAINT_SHADE, paint);
    shade = mix(shade, 0.8, covered(vOnDeck.x, MEDIAN_HALF, blur));
  }
  float rail = vDrop > ${VIADUCT_FROM_METRES}.0 ? covered(off - uHalfWidth, 0.5, blur) : 0.0;
  outSurface = packedSurface(distance, GRASS_KIND, normal, packedBuilding(CONCRETE, mix(shade, 1.1, rail), 0.0, 0.0));
}`;

export const PILLAR_VERTEX = `#version 300 es
precision highp float;
precision highp int;
${ROAD_PLACES}
uniform ivec2 uSpan;
uniform float uHalfWidth;
out vec3 vFromCamera;
out float vAhead;
out vec3 vNormal;
out vec2 vOnDeck;
out float vDrop;
flat out int vPart;

void main() {
  int step = uSpan.x + gl_InstanceID * ${PILLAR_EVERY_STEPS};
  vec4 here = roadPoint(step);
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  if (here.w <= ${VIADUCT_FROM_METRES}.0 || step > uSpan.y) return;
  int face = gl_VertexID / 4;
  int corner = gl_VertexID % 4;
  vec3 up = upAt(here.xyz);
  vec3 ahead = normalize(roadPoint(step + 1).xyz - roadPoint(step - 1).xyz);
  vec3 side = normalize(cross(ahead, up));
  float turn = float(face & 1) * 2.0 - 1.0;
  float end = corner == 1 || corner == 2 ? 1.0 : -1.0;
  vec2 halves = vec2(uHalfWidth * 0.55, 0.9);
  vec2 foot = face < 2 ? vec2(turn, end) : vec2(end, turn);
  vNormal = face < 2 ? side * turn : ahead * turn;
  vPart = 1;
  vDrop = here.w;
  vOnDeck = vec2(0.0);
  vFromCamera = uRoadFromCamera + here.xyz + side * foot.x * halves.x + ahead * foot.y * halves.y - up * (corner > 1 ? 1.0 : here.w + 2.0);
  vec3 seen = seenFrom(vFromCamera);
  vAhead = seen.z;
  gl_Position = onScreen(seen);
}`;

export const PAINTED_ROAD_VERTEX = `#version 300 es
precision highp float;
precision highp int;
${ROAD_PLACES}
uniform ivec2 uSpan;
uniform int uStride;
uniform float uHalfWidth;
uniform vec2 uScreen;
out float vAhead;
out float vDistance;
out vec2 vAcross;

vec2 pixelsAt(vec3 seen) {
  return seen.xy / (uTanHalf * max(seen.z, 1.0)) * 0.5 * uScreen;
}

void main() {
  int step = min(uSpan.x + uStride * (gl_VertexID / 2), uSpan.y);
  float across = gl_VertexID % 2 == 0 ? -1.0 : 1.0;
  vec3 here = roadPoint(step).xyz;
  vec3 before = roadPoint(step - uStride).xyz;
  vec3 after = roadPoint(step + uStride).xyz;
  vec3 side = normalize(cross(after - before, upAt(here)));
  vec3 seen = seenFrom(uRoadFromCamera + here);
  vec2 along = pixelsAt(seenFrom(uRoadFromCamera + after)) - pixelsAt(seenFrom(uRoadFromCamera + before));
  vec2 aside = length(along) > 1e-3 ? normalize(vec2(-along.y, along.x)) : vec2(0.0, 1.0);
  float halfPixels = abs(dot(pixelsAt(seenFrom(uRoadFromCamera + here + side * uHalfWidth)) - pixelsAt(seen), aside));
  float reach = max(halfPixels, 0.5) + 0.5;
  vAcross = vec2(across * reach, halfPixels);
  vAhead = seen.z;
  vDistance = length(seen);
  gl_Position = onScreen(seen);
  gl_Position.xy += aside * across * reach * 2.0 / uScreen * seen.z;
}`;

export const PAINTED_ROAD_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
${ROAD_DEPTH}
in float vAhead;
in float vDistance;
in vec2 vAcross;
uniform sampler2D uMaterialAlbedo;
uniform float uSeenToMetres;
uniform float uPaintedFromMetres;
out vec4 outColour;

const vec3 ROAD_ALBEDO = vec3(0.24, 0.23, 0.21);
const vec3 AIR_METRES = vec3(80000.0, 40000.0, 16000.0);

void main() {
  gl_FragDepth = roadDepth(vAhead);
  if (vDistance <= uPaintedFromMetres) discard;
  float width = max(vAcross.y, 0.5);
  float coverage = clamp(width + 0.5 - abs(vAcross.x), 0.0, 1.0) * min(1.0, vAcross.y / 0.5);
  coverage *= (1.0 - smoothstep(0.7, 1.0, vDistance / uSeenToMetres));
  vec3 under = texelFetch(uMaterialAlbedo, ivec2(gl_FragCoord.xy), 0).rgb * ${BRIGHTEST_ALBEDO.toFixed(1)};
  outColour = vec4(mix(vec3(1.0), clamp(ROAD_ALBEDO / max(under, vec3(0.01)), 0.3, 4.0), coverage * exp(-vDistance / AIR_METRES)), 1.0);
}`;

export const CAR_VERTEX = `#version 300 es
precision highp float;
precision highp int;
${GROUND_SURFACE}
${ROAD_PLACES}
${TRAFFIC_PLACES}
out vec3 vFromCamera;
out float vAhead;
out vec3 vInBox;
flat out uint vFacing;
flat out uint vPalette;
flat out float vShade;
flat out int vCabin;

const vec3 BODIES[3] = vec3[3](vec3(0.9, 2.2, 0.8), vec3(1.0, 2.7, 1.1), vec3(1.25, 6.5, 1.2));
const vec3 CABINS[3] = vec3[3](vec3(0.78, 1.15, 1.45), vec3(0.95, 2.2, 2.2), vec3(1.25, 4.9, 3.8));
const float CABINS_BACK[3] = float[3](-0.25, -0.45, -1.5);
const uint PAINTS[8] = uint[8](0u, 0u, 6u, 6u, 3u, 7u, 5u, 1u);
const float PAINT_SHADES[8] = float[8](1.2, 0.8, 0.3, 0.7, 1.0, 0.8, 0.9, 0.9);
const float CLEARANCE = 0.25;

void main() {
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  Car car = carAt(gl_InstanceID);
  if (!car.present) return;
  uint lot = (car.hash >> 18) & 15u;
  int type = lot < 12u ? 0 : lot < 14u ? 1 : 2;
  vCabin = gl_VertexID / ${BOX_CORNERS};
  int face = (gl_VertexID / 4) % 6;
  int corner = gl_VertexID % 4;
  float turn = float(face & 1) * 2.0 - 1.0;
  float u = corner == 1 || corner == 2 ? 1.0 : -1.0;
  float v = corner > 1 ? 1.0 : -1.0;
  vec3 unit = face < 2 ? vec3(turn, u, v) : face < 4 ? vec3(u, turn, v) : vec3(u, v, turn);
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
  uint paint = (car.hash >> 22) & 7u;
  vPalette = type == 2 && vCabin == 1 ? 0u : PAINTS[paint];
  vShade = type == 2 && vCabin == 1 ? 1.1 : PAINT_SHADES[paint];
  if (vCabin == 1 && type != 2 && face < 4) vCabin = 2;
  if (type == 2 && face < 2 && vCabin == 0) vShade = 0.3;
  vFacing = packedFacing(normalize(side * facing.x + car.forward * facing.y + car.up * facing.z));
  vFromCamera = car.at + side * place.x + car.forward * place.y + car.up * place.z;
  vec3 seen = seenFrom(vFromCamera);
  vAhead = seen.z;
  gl_Position = onScreen(seen);
}`;

export const CAR_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
${GROUND_SURFACE}
${ROAD_DEPTH}
in vec3 vFromCamera;
in float vAhead;
in vec3 vInBox;
flat in uint vFacing;
flat in uint vPalette;
flat in float vShade;
flat in int vCabin;
layout(location = 0) out uvec4 outSurface;

const float WHEELS_BELOW = -0.45;
const uint GLASS_BLUE = 5u;

void main() {
  gl_FragDepth = roadDepth(vAhead);
  bool low = vCabin == 0 && vInBox.z < WHEELS_BELOW;
  bool glass = vCabin == 2 && vInBox.z < 0.75;
  outSurface = packedFacingSurface(length(vFromCamera), GRASS_KIND, vFacing, glass ? packedBuilding(GLASS_BLUE, 0.25, 0.8, 0.0) : packedBuilding(vPalette, low ? 0.15 : vShade, 0.0, 0.0));
}`;

export const CAR_LIGHT_VERTEX = `#version 300 es
precision highp float;
precision highp int;
${ROAD_PLACES}
${TRAFFIC_PLACES}
uniform float uPixelAngle;
uniform float uDark;
uniform float uSeenToMetres;
uniform int uLampsPerCar;
out float vAhead;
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
  vec3 place = car.at + side * lamp + car.forward * (front ? 2.25 : -2.25) + car.up * 0.75;
  float candelas = front ? SEEN_FROM_ABOVE_CANDELAS + HEADLIGHT_CANDELAS * pow(towardUs, 6.0) : TAIL_CANDELAS * mix(0.4, 1.0, -towardUs);
  candelas *= 2.0 / float(uLampsPerCar);
  float pixelMetres = away * uPixelAngle;
  vRadius = max(1.0, LAMP_METRES / pixelMetres);
  float light = candelas * CANDELAS_TO_LIGHT / (pixelMetres * pixelMetres * vRadius * vRadius);
  light = min(light, BRIGHTEST) * exp(-away / AIR_METRES) * uDark * (1.0 - smoothstep(0.8, 1.0, away / uSeenToMetres));
  vLight = (front ? HEADLIGHT : TAIL_LIGHT) * light;
  vec3 seen = seenFrom(place);
  vAhead = seen.z;
  gl_Position = onScreen(seen);
  gl_PointSize = 2.0 * ceil(vRadius) + 1.0;
}`;

export const CAR_LIGHT_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
${ROAD_DEPTH}
in float vAhead;
flat in vec3 vLight;
flat in float vRadius;
out vec4 outColour;

void main() {
  gl_FragDepth = roadDepth(vAhead);
  vec2 off = (gl_PointCoord - 0.5) * (2.0 * ceil(vRadius) + 1.0) / vRadius;
  outColour = vec4(vLight * exp(-2.0 * dot(off, off)) * 0.64, 0.0);
}`;

export const HEADLIGHT_POOL_VERTEX = `#version 300 es
precision highp float;
precision highp int;
${ROAD_PLACES}
${TRAFFIC_PLACES}
out float vAhead;
out vec2 vInPool;

const float POOL_LENGTH = 32.0;
const float POOL_HALF_WIDTH = 4.0;
const float ABOVE_ROAD = 0.05;

void main() {
  gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  Car car = carAt(gl_InstanceID);
  if (!car.present) return;
  vInPool = vec2(gl_VertexID == 1 || gl_VertexID == 2 ? 1.0 : -1.0, gl_VertexID > 1 ? 1.0 : 0.0);
  vec3 seen = seenFrom(car.at + cross(car.forward, car.up) * vInPool.x * POOL_HALF_WIDTH + car.forward * (2.2 + vInPool.y * POOL_LENGTH) + car.up * ABOVE_ROAD);
  vAhead = seen.z;
  gl_Position = onScreen(seen);
}`;

export const HEADLIGHT_POOL_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
${ROAD_DEPTH}
in float vAhead;
in vec2 vInPool;
uniform float uDark;
out vec4 outColour;

const vec3 POOL_LIGHT = vec3(1.0, 0.9, 0.72) * 0.9;

void main() {
  gl_FragDepth = roadDepth(vAhead);
  float spread = 0.3 + 0.7 * vInPool.y;
  float across = exp(-3.0 * vInPool.x * vInPool.x / (spread * spread)) * (1.0 - vInPool.x * vInPool.x);
  float along = smoothstep(0.0, 0.15, vInPool.y) * (1.0 - vInPool.y) * (1.0 - vInPool.y);
  outColour = vec4(POOL_LIGHT * uDark * across * along, 0.0);
}`;

const LANE_LINES = { motorway: [5.75, 9.5], road: [0, 4.5] };
const SOLID_NEARER_PIXELS = 3;
const PAINTED_NEARER_PIXELS = 12;

const quads = (count) => Array.from({ length: count }, (_, quad) => [0, 1, 2, 0, 2, 3].map((corner) => quad * 4 + corner)).flat();

function stripIndices(cornersPerSection, pairs) {
  return Array.from({ length: STEPS_PER_SPAN }, (_, section) => pairs.flatMap(([a, b]) => {
    const [near, far] = [section, section + 1].map((at) => at * cornersPerSection);
    return [near + a, near + b, far + a, far + a, near + b, far + b];
  })).flat();
}

const inMetres = (centreKm, cameraKm) => centreKm.map((value, axis) => (value - cameraKm[axis]) * 1000);

export function createRoadView(gl, { roadProgram, pillarProgram, paintedRoadProgram, carProgram, headlightPoolProgram, carLightProgram }) {
  let made = null;

  function indexed(indices) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: indices.length };
  }

  const ready = () => (made ??= {
    solid: indexed(stripIndices(SECTION_CORNERS, [[0, 1], [2, 3], [4, 5]])),
    painted: indexed(stripIndices(2, [[0, 1]])),
    boxes: indexed(quads((2 * BOX_CORNERS) / 4)),
    unindexed: gl.createVertexArray(),
  });

  function upload(road) {
    road.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, road.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, ROAD_TEXTURE_WIDTH, road.points.length / 4 / ROAD_TEXTURE_WIDTH, 0, gl.RGBA, gl.FLOAT, road.points);
    road.points = null;
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((filter) => gl.texParameteri(gl.TEXTURE_2D, filter, gl.NEAREST));
  }

  function release(road) {
    if (road.texture) gl.deleteTexture(road.texture);
    road.texture = null;
  }

  function useFor(program, mesh, uniforms) {
    gl.useProgram(program.program);
    gl.bindVertexArray(mesh.vao ?? mesh);
    setUniforms(gl, program, { ...uniforms, uRoadPoints: { int: ROAD_POINTS_UNIT } });
    gl.activeTexture(gl.TEXTURE0 + ROAD_POINTS_UNIT);
  }

  function eachSpan(program, spans, { cameraKm, pixelAngle }, draw) {
    let bound = null;
    for (const span of spans) {
      const { road, first, last, level } = span;
      if (bound !== road) {
        if (!road.texture) upload(road);
        gl.bindTexture(gl.TEXTURE_2D, road.texture);
        setUniforms(gl, program, {
          uRoadFromCamera: inMetres(road.centreKm, cameraKm),
          uRoadCentreKm: road.centreKm,
          uRoadSteps: { int: road.count - 1 },
          uHalfWidth: ROAD_KINDS[road.kind].halfWidth,
          uStepMetres: road.stepMetres,
          uLaneLines: LANE_LINES[road.kind],
          uPaintedFromMetres: paintedFromMetres(road, pixelAngle),
        });
        bound = road;
      }
      if (program.uniforms.uSpan) gl.uniform2i(program.uniforms.uSpan, first, last);
      if (program.uniforms.uStride) gl.uniform1i(program.uniforms.uStride, 2 ** level);
      draw(span);
    }
  }

  function sendLanes({ uniforms }, { lanes, alongMetres, busy }) {
    gl.uniform4fv(uniforms.uLanes, lanes.flatMap(({ start, metresApart, aside }) => [start, metresApart, Math.sign(aside), aside]));
    gl.uniform3fv(uniforms.uLaneCars, lanes.flatMap(({ number, from, count }) => [number, from, count]));
    gl.uniform1i(uniforms.uLaneCount, lanes.length);
    gl.uniform2fv(uniforms.uAlongMetres, alongMetres);
    gl.uniform1f(uniforms.uBusy, busy);
  }

  const carsIn = (lanes) => lanes.length * Math.max(...lanes.map(({ count }) => count));

  function drawSurfaces({ solid, cars }, cameraKm, { pixelAngle, ...uniforms }) {
    if (!solid.length && !cars.length) return;
    const { solid: strip, boxes } = ready();
    const seenFrom = { cameraKm, pixelAngle };
    const shared = { ...uniforms, uPixelAngle: pixelAngle, uNearerShare: SOLID_NEARER_PIXELS * pixelAngle };
    useFor(carProgram, boxes, { ...shared, uNearerShare: (SOLID_NEARER_PIXELS + 1) * pixelAngle });
    eachSpan(carProgram, cars, seenFrom, (span) => {
      sendLanes(carProgram, span);
      gl.drawElementsInstanced(gl.TRIANGLES, span.awayKm < WHOLE_CARS_KM ? boxes.count : boxes.count / 2, gl.UNSIGNED_SHORT, 0, carsIn(span.lanes));
    });
    useFor(roadProgram, strip, shared);
    eachSpan(roadProgram, solid, seenFrom, () => gl.drawElements(gl.TRIANGLES, strip.count, gl.UNSIGNED_SHORT, 0));
    useFor(pillarProgram, boxes, shared);
    eachSpan(pillarProgram, solid.filter(({ awayKm, viaduct }) => viaduct && awayKm < PILLARS_SEEN_KM), seenFrom, ({ first, last }) => {
      gl.drawElementsInstanced(gl.TRIANGLES, 4 * 6, gl.UNSIGNED_SHORT, 0, Math.ceil((last - first) / PILLAR_EVERY_STEPS));
    });
  }

  function drawOver({ painted, cars, lights, reachKm }, cameraKm, { pixelAngle, albedo, albedoUnit, screen, ...uniforms }) {
    if (!painted.length && !lights.length) return;
    const { painted: strip, boxes, unindexed } = ready();
    const seenFrom = { cameraKm, pixelAngle };
    const shared = { ...uniforms, uPixelAngle: pixelAngle, uScreen: screen, uSeenToMetres: reachKm * 1000, uNearerShare: PAINTED_NEARER_PIXELS * pixelAngle };
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
    gl.activeTexture(gl.TEXTURE0 + albedoUnit);
    gl.bindTexture(gl.TEXTURE_2D, albedo);
    useFor(paintedRoadProgram, strip, { ...shared, uMaterialAlbedo: { int: albedoUnit } });
    eachSpan(paintedRoadProgram, painted, seenFrom, () => gl.drawElements(gl.TRIANGLES, strip.count, gl.UNSIGNED_SHORT, 0));
    gl.blendFunc(gl.ONE, gl.ONE);
    useFor(headlightPoolProgram, boxes, shared);
    eachSpan(headlightPoolProgram, cars.filter(({ dark }) => dark > 0), seenFrom, (span) => {
      sendLanes(headlightPoolProgram, span);
      gl.uniform1f(headlightPoolProgram.uniforms.uDark, span.dark);
      gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, carsIn(span.lanes));
    });
    useFor(carLightProgram, unindexed, shared);
    eachSpan(carLightProgram, lights, seenFrom, (span) => {
      sendLanes(carLightProgram, span);
      gl.uniform1f(carLightProgram.uniforms.uDark, span.dark);
      const lampsPerCar = span.awayKm * 1000 * pixelAngle < LAMPS_APART_METRES ? 2 : 1;
      gl.uniform1i(carLightProgram.uniforms.uLampsPerCar, lampsPerCar);
      gl.drawArrays(gl.POINTS, 0, lampsPerCar * carsIn(span.lanes));
    });
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }

  return { drawSurfaces, drawOver, release };
}
