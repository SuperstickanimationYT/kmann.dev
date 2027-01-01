import { createByteTarget, setUniforms, startProgram } from './gl.js';
import { FULLSCREEN_VERTEX, INVENTED_COLOUR_WIDTH, INVENTED_GROUND_FRAGMENT } from './shaders.js';

const COLOUR_SIZE = [INVENTED_COLOUR_WIDTH, INVENTED_COLOUR_WIDTH / 2];
const SHAPE_SIZE = [2048, 1024];
const TILES = [8, 4];
const TILE_COUNT = TILES[0] * TILES[1];

const SEA_WORLD_CLOUDS = { mapped: true, baseKm: 1.5, topKm: 6.5, extinctionPerKm: 3, coverShift: 0 };
const EARTHLIKE_AIR = { tint: [0.28, 0.5, 1], scaleKm: 8, glow: [1, 0.95, 0.85], hazeKm: 80, sunset: [1, 0.45, 0.15] };
const SEA_WORLD = { roughness: 0.045, craters: 0, sea: true, rocks: { cover: [0.015, 0.012, 0.004, 0.0015], sharpness: 6, flatness: 0.75, tint: [1, 1, 1], greyness: 0.4 }, lowKm: -2, rangeKm: 10, clouds: SEA_WORLD_CLOUDS, air: EARTHLIKE_AIR };
const MAPPED_SEA_WORLD = { ...SEA_WORLD, lowKm: -4, rangeKm: 16 };
const ICE_WORLD = { roughness: 0.05, craters: 0.4, rocks: { cover: [0.015, 0.01, 0.004, 0.0015], sharpness: 12, flatness: 0.75, tint: [1.12, 1.12, 1.14] }, lowKm: -8, rangeKm: 16 };
const BARE_WORLD = { roughness: 0.06, craters: 1, rocks: { cover: [0.025, 0.018, 0.008, 0.003], sharpness: 10, flatness: 0.8, tint: [1, 1, 1] }, lowKm: -8, rangeKm: 16 };
const LAVA_WORLD = { roughness: 0.04, craters: 0, molten: true, lowKm: -8, rangeKm: 16 };
const HOT_THICK_AIR = { tint: [0.55, 0.68, 1], glow: [1, 0.92, 0.8], hazeKm: 30, sunset: [1, 0.5, 0.2] };

const kelvinOf = (body) => body.invented.kelvin ?? body.measured.kelvin;
const sameLook = (painted, body) => painted?.name === body.name && painted.version === body.invented.version;

function groundKind(body) {
  if (body.thickAir) return { ...LAVA_WORLD, air: { ...HOT_THICK_AIR, scaleKm: body.thickAir.scaleKm } };
  if (body.invented.terrain) return MAPPED_SEA_WORLD;
  if (body.invented.wet) return SEA_WORLD;
  const kelvin = kelvinOf(body);
  if (kelvin <= 175) return ICE_WORLD;
  return kelvin < 850 ? BARE_WORLD : LAVA_WORLD;
}

const twoChannels = (pixels, first) => Uint8Array.from({ length: pixels.length / 2 }, (_, k) => pixels[(k >> 1) * 4 + first + (k & 1)]);
const channel = (pixels, index) => Uint8Array.from({ length: pixels.length / 4 }, (_, texel) => pixels[texel * 4 + index]);

export function createInventedGround(gl, { emptyVao, latticeUnit, colourUnit, landUnit, heightUnit, heightLayerOf, heightRangeOf }) {
  const compiling = startProgram(gl, FULLSCREEN_VERTEX, INVENTED_GROUND_FRAGMENT);
  let colourBuffer = null;
  let program = null;
  let baking = null;
  let baked = null;

  function prepare() {
    program = compiling.finish();
    const colour = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + colourUnit);
    gl.bindTexture(gl.TEXTURE_2D, colour);
    gl.texStorage2D(gl.TEXTURE_2D, Math.log2(COLOUR_SIZE[0]) + 1, gl.RGBA8, ...COLOUR_SIZE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    gl.activeTexture(gl.TEXTURE0 + landUnit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texStorage2D(gl.TEXTURE_2D, Math.log2(SHAPE_SIZE[0]) + 1, gl.RG8, ...SHAPE_SIZE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    colourBuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, colourBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colour, 0);
  }

  function terrainUniforms(body) {
    const { terrain } = body.invented;
    if (!terrain) return { uMappedTerrain: [0, 0, 0, 0] };
    const layer = heightLayerOf(body.name);
    const range = heightRangeOf(layer);
    return { uMappedTerrain: [layer, terrain.seaLevelKm, range.lowKm, range.rangeKm], uGreenery: terrain.greenery };
  }

  function draw(framebuffer, [width, height], body, sunLocal, shape) {
    const { lowKm, rangeKm } = groundKind(body);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, width, height);
    gl.useProgram(program.program);
    gl.uniform1i(program.uniforms.uLattice, latticeUnit);
    setUniforms(gl, program, {
      uInventedTint: body.tint,
      uInventedSun: sunLocal,
      uInventedPlanet: [body.invented.seed, kelvinOf(body), body.tideLocked ? 1 : 0, body.invented.wet ? 1 : 0],
      uInventedShape: [shape ? 1 : 0, lowKm, rangeKm],
      uInventedOpenSea: body.invented.openSea ?? 0,
      uInventedAirKelvin: body.thickAir?.dayKelvin ?? 0,
      uInventedFootprint: (2 * Math.PI) / width,
      ...terrainUniforms(body),
    });
    gl.uniform1i(program.uniforms.uBodyHeight, heightUnit);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function drawColourTile(body, sunLocal, tile) {
    const [width, height] = COLOUR_SIZE.map((size, axis) => size / TILES[axis]);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor((tile % TILES[0]) * width, Math.floor(tile / TILES[0]) * height, width, height);
    draw(colourBuffer, COLOUR_SIZE, body, sunLocal, false);
    gl.disable(gl.SCISSOR_TEST);
  }

  function readShape(body, sunLocal) {
    const [width, height] = SHAPE_SIZE;
    const target = createByteTarget(gl, width, height);
    draw(target.framebuffer, SHAPE_SIZE, body, sunLocal, true);
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    target.destroy();
    const kind = groundKind(body);
    const land = channel(pixels, 1);
    gl.activeTexture(gl.TEXTURE0 + landUnit);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RG, gl.UNSIGNED_BYTE, twoChannels(pixels, 1));
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE0);
    return {
      ...kind,
      invented: true,
      heights: { width, height, values: channel(pixels, 0) },
      land: kind.sea ? { width, height, values: land } : null,
      ...(body.terraforming && { cityLights: { towns: { width, height, values: channel(pixels, 2) } } }),
      vegetation: body.invented.terrain ? { width, height, values: channel(pixels, 3).map((value) => Math.max(0, 2 * value - 255)) } : null,
      runny: kind.sea || kind.molten ? { width, height, values: channel(pixels, 3).map((value) => Math.min(255, 2 * value)) } : null,
    };
  }

  function groundOf(body, sunLocal) {
    if (sameLook(baked, body)) return baked.ground;
    if (baked?.name !== body.name) baked = null;
    if (body.invented.terrain && !heightRangeOf(heightLayerOf(body.name))) return null;
    if (!program) prepare();
    if (baking?.name !== body.name) baking = { name: body.name, body, tile: 0 };
    if (baking.tile < TILE_COUNT) {
      drawColourTile(baking.body, sunLocal, baking.tile);
      baking.tile += 1;
      return null;
    }
    gl.activeTexture(gl.TEXTURE0 + colourUnit);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE0);
    const { version, shapeVersion } = baking.body.invented;
    const shape = baked && baked.shapeVersion === shapeVersion ? baked.ground : readShape(baking.body, sunLocal);
    baked = { name: body.name, version, shapeVersion, ground: { ...shape, version, vegetationShare: body.invented.terrain?.greenery ?? 0 } };
    baking = null;
    return baked.ground;
  }

  const isPainted = (body) => body.name === baked?.name;

  function bind(target, shown) {
    if (target.uniforms.uInventedColour) gl.uniform1i(target.uniforms.uInventedColour, colourUnit);
    if (target.uniforms.uInventedLand) gl.uniform1i(target.uniforms.uInventedLand, landUnit);
    setUniforms(gl, target, { uInventedBody: { int: shown.findIndex(({ body }) => isPainted(body)) } });
  }

  return { groundOf, bind, isPainted };
}
