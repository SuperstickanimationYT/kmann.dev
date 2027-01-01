import { BOX_INDICES, CAR, carIndices, carLightVertex, carVertex, DEPTH_ON_SCREEN, headlightPoolVertex, lampsSeen, NEARER_DEPTH, SEEN_FROM_CAMERA, WHOLE_CAR_INDICES } from './car-shaders.js';
import { setUniforms } from './gl.js';
import { EMBANKMENT_RUN, ROAD_KINDS, ROAD_TEXTURE_WIDTH, STEPS_PER_SPAN, VIADUCT_FROM_METRES } from './road-network.js';
import { BRIGHTEST_ALBEDO, GROUND_SURFACE } from './shaders.js';
import { paintedFromMetres } from './roads.js';
import { LANES_DRAWN } from './traffic.js';

const SECTION_CORNERS = 6;
const PILLAR_EVERY_STEPS = 2;
const PILLARS_SEEN_KM = 4;
const PILLAR_FACES = 4;
const WHOLE_CARS_KM = 1;
const ROAD_POINTS_UNIT = 0;

const ROAD_PLACES = `
${SEEN_FROM_CAMERA}
uniform highp sampler2D uRoadPoints;
uniform vec3 uRoadFromCamera;
uniform vec3 uRoadCentreKm;
uniform int uRoadSteps;

vec4 roadPoint(int step) {
  int at = clamp(step, 0, uRoadSteps);
  return texelFetch(uRoadPoints, ivec2(at % ${ROAD_TEXTURE_WIDTH}, at / ${ROAD_TEXTURE_WIDTH}), 0);
}

vec3 upAt(vec3 onRoad) {
  return normalize(uRoadCentreKm + onRoad * 0.001);
}`;

const TRAFFIC_PLACES = `
uniform vec4 uLanes[${LANES_DRAWN}];
uniform vec3 uLaneCars[${LANES_DRAWN}];
uniform int uLaneCount;
uniform vec2 uAlongMetres;
uniform float uStepMetres;
uniform float uBusy;

${CAR}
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
  car.type = carType(car.hash, 32u);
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
${NEARER_DEPTH}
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
  gl_FragDepth = nearerDepth(vAhead);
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
${DEPTH_ON_SCREEN}
uniform ivec2 uSpan;
uniform int uStride;
uniform float uHalfWidth;
uniform vec2 uScreen;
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
  vDistance = length(seen);
  gl_Position = onScreenWithDepth(seen, 1.0);
  gl_Position.xy += aside * across * reach * 2.0 / uScreen * seen.z;
}`;

export const PAINTED_ROAD_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in float vDistance;
in vec2 vAcross;
uniform sampler2D uMaterialAlbedo;
uniform float uSeenToMetres;
uniform float uPaintedFromMetres;
out vec4 outColour;

const vec3 ROAD_ALBEDO = vec3(0.24, 0.23, 0.21);
const vec3 AIR_METRES = vec3(80000.0, 40000.0, 16000.0);

void main() {
  if (vDistance <= uPaintedFromMetres) discard;
  float width = max(vAcross.y, 0.5);
  float coverage = clamp(width + 0.5 - abs(vAcross.x), 0.0, 1.0) * min(1.0, vAcross.y / 0.5);
  coverage *= (1.0 - smoothstep(0.7, 1.0, vDistance / uSeenToMetres));
  vec3 under = texelFetch(uMaterialAlbedo, ivec2(gl_FragCoord.xy), 0).rgb * ${BRIGHTEST_ALBEDO.toFixed(1)};
  outColour = vec4(mix(vec3(1.0), clamp(ROAD_ALBEDO / max(under, vec3(0.01)), 0.3, 4.0), coverage * exp(-vDistance / AIR_METRES)), 1.0);
}`;

const ROAD_CARS = `${ROAD_PLACES}${TRAFFIC_PLACES}`;
export const CAR_VERTEX = carVertex(ROAD_CARS);
export const CAR_LIGHT_VERTEX = carLightVertex(ROAD_CARS);
export const HEADLIGHT_POOL_VERTEX = headlightPoolVertex(ROAD_CARS);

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
    cars: indexed(carIndices()),
    pillars: indexed(quads(PILLAR_FACES)),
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
    const { solid: strip, cars: carMesh, pillars } = ready();
    const seenFrom = { cameraKm, pixelAngle };
    const shared = { ...uniforms, uPixelAngle: pixelAngle, uNearerShare: SOLID_NEARER_PIXELS * pixelAngle };
    useFor(carProgram, carMesh, { ...shared, uNearerShare: (SOLID_NEARER_PIXELS + 1) * pixelAngle });
    eachSpan(carProgram, cars, seenFrom, (span) => {
      sendLanes(carProgram, span);
      gl.drawElementsInstanced(gl.TRIANGLES, span.awayKm < WHOLE_CARS_KM ? WHOLE_CAR_INDICES : BOX_INDICES, gl.UNSIGNED_SHORT, 0, carsIn(span.lanes));
    });
    useFor(roadProgram, strip, shared);
    eachSpan(roadProgram, solid, seenFrom, () => gl.drawElements(gl.TRIANGLES, strip.count, gl.UNSIGNED_SHORT, 0));
    useFor(pillarProgram, pillars, shared);
    eachSpan(pillarProgram, solid.filter(({ awayKm, viaduct }) => viaduct && awayKm < PILLARS_SEEN_KM), seenFrom, ({ first, last }) => {
      gl.drawElementsInstanced(gl.TRIANGLES, pillars.count, gl.UNSIGNED_SHORT, 0, Math.ceil((last - first) / PILLAR_EVERY_STEPS));
    });
  }

  function drawOver({ painted, cars, lights, reachKm }, cameraKm, { pixelAngle, albedo, albedoUnit, screen, ...uniforms }) {
    if (!painted.length && !lights.length) return;
    const { painted: strip, unindexed } = ready();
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
    useFor(headlightPoolProgram, unindexed, shared);
    eachSpan(headlightPoolProgram, cars.filter(({ dark }) => dark > 0), seenFrom, (span) => {
      sendLanes(headlightPoolProgram, span);
      gl.uniform1f(headlightPoolProgram.uniforms.uDark, span.dark);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, carsIn(span.lanes));
    });
    useFor(carLightProgram, unindexed, { ...shared, uCarsPerLight: 1 });
    eachSpan(carLightProgram, lights, seenFrom, (span) => {
      sendLanes(carLightProgram, span);
      gl.uniform1f(carLightProgram.uniforms.uDark, span.dark);
      const lampsPerCar = lampsSeen(span.awayKm, pixelAngle);
      gl.uniform1i(carLightProgram.uniforms.uLampsPerCar, lampsPerCar);
      gl.drawArrays(gl.POINTS, 0, lampsPerCar * carsIn(span.lanes));
    });
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }

  return { drawSurfaces, drawOver, release };
}
