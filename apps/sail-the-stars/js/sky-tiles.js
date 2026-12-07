import { createProgram, createTarget, setUniforms } from './gl.js';
import { FULLSCREEN_VERTEX } from './shaders.js';

export const SKY_CUBE_FACES = [
  { forward: [1, 0, 0], right: [0, 0, -1], up: [0, -1, 0] },
  { forward: [-1, 0, 0], right: [0, 0, 1], up: [0, -1, 0] },
  { forward: [0, 1, 0], right: [1, 0, 0], up: [0, 0, 1] },
  { forward: [0, -1, 0], right: [1, 0, 0], up: [0, 0, -1] },
  { forward: [0, 0, 1], right: [1, 0, 0], up: [0, -1, 0] },
  { forward: [0, 0, -1], right: [-1, 0, 0], up: [0, -1, 0] },
];

const TILE_TEXELS = 64;
const TILE_GUTTER = 1;
const SLOT_TEXELS = TILE_TEXELS + 2 * TILE_GUTTER;
const SLOT_PIXELS = SLOT_TEXELS ** 2;
const ATLAS_TEXELS = 1024;
const SLOTS_ACROSS = Math.floor(ATLAS_TEXELS / SLOT_TEXELS);
const SLOT_COUNT = SLOTS_ACROSS ** 2;
const COARSEST_FACE_TEXELS = 1024;
const FINEST_FACE_TEXELS = 8192;
const PREFETCH_REACH = 1.3;
const SAMPLES_PER_TILE = 3;
const MOST_SAMPLES_ACROSS = 64;
const EMPTY = -1;
const ATLAS_UNITS = [20, 21];
const PAGES_UNIT = 0;

const glslFaces = (axis) => `vec3[6](${SKY_CUBE_FACES.map((face) => `vec3(${face[axis].map((value) => value.toFixed(1)).join(', ')})`).join(', ')})`;

const SKY_FROM_TILES_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTileColour;
uniform sampler2D uTileLightDistanceAndGas;
uniform sampler2D uTilePages;
uniform samplerCube uSkyCube;
uniform samplerCube uLightDistanceAndGasCube;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uForward;
uniform vec2 uTanHalf;
uniform float uFaceTexels;
uniform int uTilesAcross;
uniform int uPageRow;
layout(location = 0) out vec4 outColour;
layout(location = 1) out vec4 outLightDistanceAndGas;

const vec3 FACE_FORWARD[6] = ${glslFaces('forward')};
const vec3 FACE_RIGHT[6] = ${glslFaces('right')};
const vec3 FACE_UP[6] = ${glslFaces('up')};
const float TILE_TEXELS = ${TILE_TEXELS.toFixed(1)};
const float TILE_GUTTER = ${TILE_GUTTER.toFixed(1)};
const float SLOT_TEXELS = ${SLOT_TEXELS.toFixed(1)};
const float SLOTS_ACROSS = ${SLOTS_ACROSS.toFixed(1)};
const float ATLAS_TEXELS = ${ATLAS_TEXELS.toFixed(1)};

int faceOf(vec3 direction) {
  vec3 size = abs(direction);
  if (size.x >= size.y && size.x >= size.z) return direction.x > 0.0 ? 0 : 1;
  if (size.y >= size.z) return direction.y > 0.0 ? 2 : 3;
  return direction.z > 0.0 ? 4 : 5;
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 direction = uForward + uRight * ndc.x * uTanHalf.x + uUp * ndc.y * uTanHalf.y;
  int face = faceOf(direction);
  vec2 onFace = vec2(dot(direction, FACE_RIGHT[face]), dot(direction, FACE_UP[face])) / dot(direction, FACE_FORWARD[face]);
  vec2 texel = (onFace * 0.5 + 0.5) * uFaceTexels;
  ivec2 tile = clamp(ivec2(texel / TILE_TEXELS), ivec2(0), ivec2(uTilesAcross - 1));
  float slot = texelFetch(uTilePages, ivec2(tile.x, uPageRow + face * uTilesAcross + tile.y), 0).r;
  if (slot < 0.0) {
    outColour = texture(uSkyCube, direction);
    outLightDistanceAndGas = texture(uLightDistanceAndGasCube, direction);
    return;
  }
  vec2 slotCorner = vec2(mod(slot, SLOTS_ACROSS), floor(slot / SLOTS_ACROSS)) * SLOT_TEXELS;
  vec2 uv = (slotCorner + TILE_GUTTER + texel - vec2(tile) * TILE_TEXELS) / ATLAS_TEXELS;
  outColour = texture(uTileColour, uv);
  outLightDistanceAndGas = texture(uTileLightDistanceAndGas, uv);
}`;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function faceOf([x, y, z]) {
  const [ax, ay, az] = [Math.abs(x), Math.abs(y), Math.abs(z)];
  if (ax >= ay && ax >= az) return x > 0 ? 0 : 1;
  if (ay >= az) return y > 0 ? 2 : 3;
  return z > 0 ? 4 : 5;
}

function levelsUpTo(finestFaceTexels) {
  const levels = [];
  let pageRow = 0;
  for (let faceTexels = COARSEST_FACE_TEXELS; faceTexels <= finestFaceTexels; faceTexels *= 2) {
    const tilesAcross = faceTexels / TILE_TEXELS;
    levels.push({ index: levels.length, faceTexels, tilesAcross, pageRow });
    pageRow += SKY_CUBE_FACES.length * tilesAcross;
  }
  return { levels, pageRows: pageRow };
}

export function createSkyTiles(gl, emptyVao, { drawFace, pace }) {
  const program = createProgram(gl, FULLSCREEN_VERTEX, SKY_FROM_TILES_FRAGMENT);
  const atlas = createTarget(gl, ATLAS_TEXELS, ATLAS_TEXELS, ATLAS_UNITS.length);
  const finest = Math.min(FINEST_FACE_TEXELS, ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
  const { levels, pageRows } = levelsUpTo(finest);
  const pagesWide = levels.at(-1).tilesAcross;
  const emptyPages = new Float32Array(pagesWide * pageRows).fill(EMPTY);
  const pages = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, pages);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, pagesWide, pageRows, 0, gl.RED, gl.FLOAT, emptyPages);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

  let tiles = new Map();
  let freeSlots = [];
  let frame = 0;

  function forget() {
    gl.bindTexture(gl.TEXTURE_2D, pages);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, pagesWide, pageRows, gl.RED, gl.FLOAT, emptyPages);
    tiles = new Map();
    freeSlots = Array.from({ length: SLOT_COUNT }, (_, slot) => slot);
  }

  function levelFor(skyPixelAngle, coarsestTexelsPerPixel) {
    const wantedFaceTexels = Math.PI / 2 / (coarsestTexelsPerPixel * skyPixelAngle);
    return levels.find(({ faceTexels }) => faceTexels >= wantedFaceTexels) ?? levels.at(-1);
  }

  function tileAt(direction, level) {
    const face = faceOf(direction);
    const { forward, right, up } = SKY_CUBE_FACES[face];
    const ahead = dot(direction, forward);
    const across = (dot(direction, right) / ahead) * 0.5 + 0.5;
    const along = (dot(direction, up) / ahead) * 0.5 + 0.5;
    const clampTile = (share) => Math.min(level.tilesAcross - 1, Math.max(0, Math.floor((share * level.faceTexels) / TILE_TEXELS)));
    return { face, column: clampTile(across), row: clampTile(along) };
  }

  function tilesAround({ basis, tanHalf }, level) {
    const tileRadians = ((Math.PI / 2) / level.faceTexels) * TILE_TEXELS;
    const samplesAcross = (tan) => Math.min(MOST_SAMPLES_ACROSS, Math.max(2, Math.ceil((2 * PREFETCH_REACH * tan * SAMPLES_PER_TILE) / tileRadians)));
    const [columns, rows] = tanHalf.map(samplesAcross);
    const found = new Map();
    for (let i = 0; i < columns; i++) {
      for (let j = 0; j < rows; j++) {
        const x = PREFETCH_REACH * (-1 + (2 * i) / (columns - 1));
        const y = PREFETCH_REACH * (-1 + (2 * j) / (rows - 1));
        const direction = basis.forward.map((value, axis) => value + basis.right[axis] * x * tanHalf[0] + basis.up[axis] * y * tanHalf[1]);
        const tile = tileAt(direction, level);
        const key = `${level.index}/${tile.face}/${tile.column}/${tile.row}`;
        const nearness = x * x + y * y;
        if (!found.has(key) || found.get(key).nearness > nearness) found.set(key, { ...tile, key, nearness });
      }
    }
    return [...found.values()].sort((one, other) => one.nearness - other.nearness);
  }

  function slotForNewTile() {
    if (freeSlots.length) return freeSlots.pop();
    let oldest = null;
    for (const tile of tiles.values()) if (tile.seen < frame && (!oldest || tile.seen < oldest.seen)) oldest = tile;
    if (!oldest) return null;
    tiles.delete(oldest.key);
    writePage(oldest, EMPTY);
    return oldest.slot;
  }

  function writePage({ level, face, column, row }, slot) {
    gl.bindTexture(gl.TEXTURE_2D, pages);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, column, level.pageRow + face * level.tilesAcross + row, 1, 1, gl.RED, gl.FLOAT, new Float32Array([slot]));
  }

  function renderTile(tile, slot) {
    const slotX = (slot % SLOTS_ACROSS) * SLOT_TEXELS;
    const slotY = Math.floor(slot / SLOTS_ACROSS) * SLOT_TEXELS;
    gl.bindFramebuffer(gl.FRAMEBUFFER, atlas.framebuffer);
    gl.viewport(slotX + TILE_GUTTER - tile.column * TILE_TEXELS, slotY + TILE_GUTTER - tile.row * TILE_TEXELS, tile.level.faceTexels, tile.level.faceTexels);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(slotX, slotY, SLOT_TEXELS, SLOT_TEXELS);
    pace.drawTimed(SLOT_PIXELS, () => drawFace(tile.face, tile.level.faceTexels));
    gl.disable(gl.SCISSOR_TEST);
  }

  function fill(view, level) {
    frame++;
    const wanted = tilesAround(view, level);
    wanted.forEach(({ key }) => tiles.has(key) && (tiles.get(key).seen = frame));
    let budget = pace.slicePixels();
    const framebuffer = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    const viewport = gl.getParameter(gl.VIEWPORT);
    for (const found of wanted) {
      if (tiles.has(found.key)) continue;
      if (budget <= 0) break;
      const slot = slotForNewTile();
      if (slot === null) break;
      const tile = { ...found, level, slot, seen: frame };
      renderTile(tile, slot);
      writePage(tile, slot);
      tiles.set(tile.key, tile);
      budget -= SLOT_PIXELS;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(...viewport);
  }

  function draw({ basis, tanHalf }, level, fallback) {
    gl.useProgram(program.program);
    [atlas.textures[0], atlas.textures[1]].forEach((texture, i) => {
      gl.activeTexture(gl.TEXTURE0 + ATLAS_UNITS[i]);
      gl.bindTexture(gl.TEXTURE_2D, texture);
    });
    gl.activeTexture(gl.TEXTURE0 + PAGES_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, pages);
    gl.activeTexture(gl.TEXTURE0 + fallback.distanceAndGasUnit);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, fallback.distanceAndGasCube);
    gl.activeTexture(gl.TEXTURE0);
    setUniforms(gl, program, {
      uTileColour: { int: ATLAS_UNITS[0] },
      uTileLightDistanceAndGas: { int: ATLAS_UNITS[1] },
      uTilePages: { int: PAGES_UNIT },
      uSkyCube: { int: fallback.cubeUnit },
      uLightDistanceAndGasCube: { int: fallback.distanceAndGasUnit },
      uRight: basis.right,
      uUp: basis.up,
      uForward: basis.forward,
      uTanHalf: tanHalf,
      uFaceTexels: level.faceTexels,
      uTilesAcross: { int: level.tilesAcross },
      uPageRow: { int: level.pageRow },
    });
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  forget();
  return { forget, levelFor, fill, draw };
}
