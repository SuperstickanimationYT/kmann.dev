import { BUILDING_BYTES, CITY_LAYERS, WINDOW_STYLES } from './city-blocks.js';
import { REACH_PER_METRE } from './city-plan.js';
import { buildingsAbove } from './city-tiles.js';
import { setUniforms } from './gl.js';
import { SHADOW_MAP_SIZE } from './ground-patches.js';
import { FARTHEST_SEEN_METRES, GROUND_SURFACE, NEAREST_SEEN_METRES } from './shaders.js';

const MESH_FLOATS = 6;
const INSTANCE_ATTRIBUTES = [[2, 3, 0], [3, 3, 12], [4, 4, 24]];
const LOOK_LOCATION = 5;
const LOOK_OFFSET = 40;
const WINDOW_LOOKS = { home: [4.2, 0.27, 0.42, 0.45], flats: [3.3, 0.42, 0.5, 0.42], offices: [2.4, 0.86, 0.68, 0.3], works: [7, 0.45, 0.25, 0.12] };
const SMALLEST_CASTER_TEXELS = 2;

const PLACING = `
layout(location = 0) in vec3 aCorner;
layout(location = 1) in vec3 aFacing;
layout(location = 2) in vec3 aAt;
layout(location = 3) in vec3 aSides;
layout(location = 4) in vec4 aHeights;
layout(location = 5) in uint aLook;
uniform vec3 uTileFromCamera;
uniform vec3 uTileEast;
uniform vec3 uTileNorth;
uniform vec3 uTileUp;
uniform float uTileRisen;

vec3 footOfBuilding();

float roofHeight() {
  float away = length(footOfBuilding());
  float reach = aHeights.z * ${REACH_PER_METRE}.0;
  return uTileRisen * (1.0 - smoothstep(0.8 * reach, reach, away));
}

vec2 along() {
  return normalize(aSides.xy);
}

vec3 footOfBuilding() {
  return uTileFromCamera + uTileEast * aAt.x + uTileNorth * aAt.y + uTileUp * aAt.z;
}

vec2 turnedToward(vec3 viewer) {
  vec2 level = vec2(dot(viewer, uTileEast), dot(viewer, uTileNorth));
  return vec2(dot(level, along()) < 0.0 ? -1.0 : 1.0, dot(level, vec2(-along().y, along().x)) < 0.0 ? -1.0 : 1.0);
}

vec3 standing(float risen, vec2 turned) {
  vec2 corner = along() * aCorner.x * turned.x * length(aSides.xy) + vec2(-along().y, along().x) * aCorner.y * turned.y * aSides.z;
  float top = aCorner.z > 0.0 ? risen * (aHeights.x + (aCorner.z > 1.5 ? aHeights.y : 0.0)) - (1.0 - risen) * aHeights.w : -aHeights.w;
  return footOfBuilding() + uTileEast * corner.x + uTileNorth * corner.y + uTileUp * top;
}`;

export const BUILDING_VERTEX = `#version 300 es
precision highp float;
precision highp int;
${GROUND_SURFACE}
${PLACING}
uniform vec3 uLocalRight;
uniform vec3 uLocalUp;
uniform vec3 uLocalForward;
uniform vec2 uTanHalf;
out vec3 vFromCamera;
out vec2 vWindowCells;
out float vAboveStreet;
flat out uint vFacing;
flat out uint vPalette;
flat out float vShade;
flat out float vStoreys;
flat out vec3 vWindowLook;
flat out uint vRooms;

const float STOREY_METRES = 3.1;
const vec4 WINDOW_LOOKS[4] = vec4[4](${Object.keys(WINDOW_STYLES).map((style) => `vec4(${WINDOW_LOOKS[style].map((value) => value.toFixed(2)).join(', ')})`).join(', ')});

void main() {
  vec2 turned = turnedToward(-footOfBuilding());
  vFromCamera = standing(roofHeight(), turned);
  float halfX = length(aSides.xy);
  bool roof = aFacing.z > 0.5;
  vec3 facing = (roof ? normalize(vec3(aFacing.x * aHeights.y / halfX, 0.0, 1.0)) : aFacing) * vec3(turned, 1.0);
  vec2 level = along() * facing.x + vec2(-along().y, along().x) * facing.y;
  vFacing = packedFacing(normalize(uTileEast * level.x + uTileNorth * level.y + uTileUp * facing.z));
  vPalette = roof ? (aLook >> 3) & 7u : aLook & 7u;
  vShade = roof ? float((aLook >> 6) & 15u) * 0.1 : 0.85 + 0.3 * float(aLook >> 12) / 1048575.0;
  bool gable = abs(aFacing.y) > 0.5;
  float wall = 2.0 * (gable ? halfX : aSides.z);
  vAboveStreet = aCorner.z > 0.0 ? aHeights.x + (aCorner.z > 1.5 ? aHeights.y : 0.0) : -aHeights.w;
  vec4 look = WINDOW_LOOKS[(aLook >> 10) & 3u];
  vec2 windows = max(floor(vec2(wall / look.x, aHeights.x / STOREY_METRES) + 0.5), 1.0);
  vWindowCells = vec2(0.5 + 0.5 * (gable ? aCorner.x * turned.x : aCorner.y * turned.y), vAboveStreet / aHeights.x) * windows;
  vWindowLook = look.yzw;
  vStoreys = roof ? 0.0 : windows.y;
  vRooms = (aLook >> 12) ^ ((gable ? turned.y > 0.0 ? 2u : 3u : turned.x > 0.0 ? 0u : 1u) * 1299709u);
  vec3 seen = vec3(dot(vFromCamera, uLocalRight), dot(vFromCamera, uLocalUp), dot(vFromCamera, uLocalForward));
  float depth = log2(max(seen.z, ${NEAREST_SEEN_METRES} * 0.5) / ${NEAREST_SEEN_METRES}) / log2(${FARTHEST_SEEN_METRES.toFixed(1)} / ${NEAREST_SEEN_METRES});
  gl_Position = vec4(seen.x / uTanHalf.x, seen.y / uTanHalf.y, (2.0 * depth - 1.0) * seen.z, seen.z);
}`;

export const BUILDING_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
${GROUND_SURFACE}
in vec3 vFromCamera;
in vec2 vWindowCells;
in float vAboveStreet;
flat in uint vFacing;
flat in uint vPalette;
flat in float vShade;
flat in float vStoreys;
flat in vec3 vWindowLook;
flat in uint vRooms;
layout(location = 0) out uvec4 outSurface;

const float WALL_SHADE_LOWEST = 0.8;
const vec2 WINDOWS_MERGE = vec2(0.5, 1.1);
const float LIT_ROOM_MEAN = 0.75;

uint scrambled(uint x) {
  x ^= x >> 15;
  x *= 0x2c1b3c6du;
  x ^= x >> 12;
  x *= 0x297a2d39u;
  return x ^ (x >> 15);
}

vec2 covered(vec2 inCell, vec2 share, vec2 blur) {
  vec2 sharp = clamp((0.5 * share - abs(inCell - 0.5)) / blur + 0.5, 0.0, 1.0);
  return mix(sharp, share, smoothstep(WINDOWS_MERGE.x, WINDOWS_MERGE.y, blur));
}

vec2 windowsSeen(vec2 blur) {
  float merged = vWindowLook.x * vWindowLook.y;
  if (min(blur.x, blur.y) > WINDOWS_MERGE.y) return merged * vec2(1.0, LIT_ROOM_MEAN * vWindowLook.z);
  vec2 cell = floor(vWindowCells);
  vec2 panes = covered(vWindowCells - cell, vWindowLook.xy, blur);
  uint room = scrambled(vRooms ^ (uint(cell.x) * 7919u + uint(cell.y) * 104729u));
  float someoneHome = step(float(room & 1023u) / 1023.0, vWindowLook.z) * (0.55 + 0.45 * float((room >> 10) & 255u) / 255.0);
  return panes.x * panes.y * vec2(1.0, mix(someoneHome, LIT_ROOM_MEAN * vWindowLook.z, smoothstep(WINDOWS_MERGE.x, WINDOWS_MERGE.y, max(blur.x, blur.y))));
}

void main() {
  vec2 blur = max(fwidth(vWindowCells), vec2(1e-3));
  vec2 windows = vWindowCells.y > 0.0 && vWindowCells.y < vStoreys ? windowsSeen(blur) : vec2(0.0);
  float shade = vStoreys > 0.0 ? vShade * mix(WALL_SHADE_LOWEST, 1.0, smoothstep(0.0, 4.0, vAboveStreet)) : vShade;
  outSurface = packedFacingSurface(length(vFromCamera), GRASS_KIND, vFacing, packedBuilding(vPalette, shade, windows.x, windows.y));
}`;

export const BUILDING_SHADOW_VERTEX = `#version 300 es
precision highp float;
${PLACING}
uniform vec3 uShadowRight;
uniform vec3 uShadowUp;
uniform vec3 uShadowSun;
uniform vec4 uShadowCascade;
void main() {
  vec3 p = standing(roofHeight(), turnedToward(uShadowSun));
  gl_Position = vec4((vec2(dot(p, uShadowRight), dot(p, uShadowUp)) - uShadowCascade.xy) / uShadowCascade.z, -dot(p, uShadowSun) / uShadowCascade.w, 1.0);
}`;

function buildingMesh() {
  const vertices = [];
  const indices = [];
  const face = (facing, corners) => {
    const first = vertices.length / MESH_FLOATS;
    corners.forEach((corner) => vertices.push(...corner, ...facing));
    for (let k = 2; k < corners.length; k++) indices.push(first, first + k - 1, first + k);
  };
  const gableEnd = (peak) => face([0, 1, 0], [[1, 1, 0], [-1, 1, 0], [-1, 1, 1], ...peak, [1, 1, 1]]);
  face([0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]);
  gableEnd([]);
  const gabledFrom = indices.length;
  face([1, 0, 0], [[1, -1, 0], [1, 1, 0], [1, 1, 1], [1, -1, 1]]);
  const flatTo = indices.length;
  gableEnd([[0, 1, 2]]);
  face([1, 0, 1], [[1, -1, 1], [1, 1, 1], [0, 1, 2], [0, -1, 2]]);
  face([-1, 0, 1], [[-1, 1, 1], [-1, -1, 1], [0, -1, 2], [0, 1, 2]]);
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices), flatRoofed: { first: 0, count: flatTo }, gabled: { first: gabledFrom, count: indices.length - gabledFrom } };
}

const inMetres = (centreKm, cameraKm) => centreKm.map((value, axis) => (value - cameraKm[axis]) * 1000);

export function createBuildingView(gl, { surfaceProgram, shadowProgram }) {
  let made = null;

  function ready() {
    if (made) return made;
    const { vertices, indices, flatRoofed, gabled } = buildingMesh();
    const [vertexBuffer, indexBuffer] = [gl.createBuffer(), gl.createBuffer()];
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    made = { vertexBuffer, indexBuffer, flatRoofed, gabled };
    return made;
  }

  function upload(tile) {
    const { vertexBuffer, indexBuffer } = ready();
    const buffer = gl.createBuffer();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    [[0, 3, 0], [1, 3, 12]].forEach(([location, size, offset]) => {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, MESH_FLOATS * 4, offset);
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, tile.instances, gl.STATIC_DRAW);
    INSTANCE_ATTRIBUTES.forEach(([location, size, offset]) => {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, BUILDING_BYTES, offset);
      gl.vertexAttribDivisor(location, 1);
    });
    gl.enableVertexAttribArray(LOOK_LOCATION);
    gl.vertexAttribIPointer(LOOK_LOCATION, 1, gl.UNSIGNED_INT, BUILDING_BYTES, LOOK_OFFSET);
    gl.vertexAttribDivisor(LOOK_LOCATION, 1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bindVertexArray(null);
    tile.gpu = { buffer, vao };
    tile.instances = null;
  }

  function release(tile) {
    if (!tile.gpu) return;
    gl.deleteBuffer(tile.gpu.buffer);
    gl.deleteVertexArray(tile.gpu.vao);
    tile.gpu = null;
  }

  function drawTiles(program, tiles, cameraKm, countOf = ({ shown }) => shown) {
    const { flatRoofed, gabled } = ready();
    for (const tile of tiles) {
      const count = countOf(tile);
      if (!count) continue;
      if (!tile.gpu) upload(tile);
      setUniforms(gl, program, { uTileFromCamera: inMetres(tile.centreKm, cameraKm), uTileEast: tile.east, uTileNorth: tile.north, uTileUp: tile.up, uTileRisen: tile.risen });
      gl.bindVertexArray(tile.gpu.vao);
      const mesh = CITY_LAYERS[tile.layer].gabled ? gabled : flatRoofed;
      gl.drawElementsInstanced(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, mesh.first * Uint16Array.BYTES_PER_ELEMENT, count);
    }
  }

  function drawSurfaces(tiles, cameraKm, uniforms) {
    if (!tiles.length) return;
    gl.useProgram(surfaceProgram.program);
    setUniforms(gl, surfaceProgram, uniforms);
    drawTiles(surfaceProgram, tiles, cameraKm);
  }

  function drawShadows(casters, cameraKm, lightUniforms, cascade, layer) {
    if (!casters.length) return;
    gl.useProgram(shadowProgram.program);
    setUniforms(gl, shadowProgram, { ...lightUniforms, uShadowCascade: cascade });
    const texelMetres = (2 * cascade[2]) / SHADOW_MAP_SIZE;
    const bigEnough = (tile) => Math.min(tile.shown, buildingsAbove(tile, SMALLEST_CASTER_TEXELS * texelMetres));
    drawTiles(shadowProgram, casters.filter(({ within }) => within[layer]).map(({ tile }) => tile), cameraKm, bigEnough);
  }

  return { drawSurfaces, drawShadows, release };
}
