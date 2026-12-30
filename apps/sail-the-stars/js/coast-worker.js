const HEADER_COUNTS = 3;
const LONG_STEP = -128;
const UNITS_AROUND = 64800;
const BAND_ROWS = 512;
const TILE_TEXELS = 64;
const TILE_AREA = TILE_TEXELS ** 2;
const DRY = 255;

async function unzipped(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return new DataView(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

function outlinePaths(packed, scale) {
  const [landOutlines, iceOutlines, correctedOutlines] = [0, 4, 8].map((place) => packed.getUint32(place, true));
  const outlines = landOutlines + iceOutlines + correctedOutlines;
  let at = 4 * (HEADER_COUNTS + outlines);
  const pathOf = (first, count) => {
    const path = new Path2D();
    for (let outline = first; outline < first + count; outline++) {
      const points = packed.getUint32(4 * (HEADER_COUNTS + outline), true);
      let [east, north] = [UNITS_AROUND / 2, UNITS_AROUND / 4];
      for (let point = 0; point < points; point++) {
        const long = packed.getInt8(at) === LONG_STEP;
        east += long ? packed.getInt16(at + 2, true) : packed.getInt8(at);
        north -= long ? packed.getInt16(at + 4, true) : packed.getInt8(at + 1);
        at += long ? 6 : 2;
        if (point === 0) path.moveTo(east * scale, north * scale);
        else path.lineTo(east * scale, north * scale);
      }
      path.closePath();
    }
    return path;
  };
  return { land: pathOf(0, landOutlines), ice: pathOf(landOutlines, iceOutlines), corrected: pathOf(landOutlines + iceOutlines, correctedOutlines) };
}

function drawnMask({ land, ice, corrected }, width, height) {
  const context = new OffscreenCanvas(width, BAND_ROWS).getContext('2d', { willReadFrequently: true });
  context.fillStyle = context.strokeStyle = '#fff';
  const values = new Uint8Array(width * height);
  for (let top = 0; top < height; top += BAND_ROWS) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, BAND_ROWS);
    context.setTransform(1, 0, 0, 1, 0, -top);
    context.fill(land, 'evenodd');
    context.fill(ice);
    context.stroke(ice);
    context.fill(corrected);
    const { data } = context.getImageData(0, 0, width, BAND_ROWS);
    for (let texel = 0; texel < width * BAND_ROWS; texel++) values[top * width + texel] = data[texel * 4 + 3];
  }
  return values;
}

function tiled(values, width, height) {
  const [across, down] = [width / TILE_TEXELS, height / TILE_TEXELS];
  const starts = new Int32Array(across * down);
  const kept = [new Uint8Array(TILE_AREA).fill(0), new Uint8Array(TILE_AREA).fill(DRY)];
  for (let tile = 0; tile < starts.length; tile++) {
    const corner = (Math.floor(tile / across) * width + (tile % across)) * TILE_TEXELS;
    const texels = new Uint8Array(TILE_AREA);
    for (let row = 0; row < TILE_TEXELS; row++) texels.set(values.subarray(corner + row * width, corner + row * width + TILE_TEXELS), row * TILE_TEXELS);
    const same = texels.every((value) => value === texels[0]) && [0, DRY].indexOf(texels[0]);
    starts[tile] = TILE_AREA * (same === 0 || same === 1 ? same : kept.push(texels) - 1);
  }
  const packed = new Uint8Array(kept.length * TILE_AREA);
  kept.forEach((texels, index) => packed.set(texels, index * TILE_AREA));
  return { width, height, values: packed, tiles: { starts, across, texels: TILE_TEXELS } };
}

self.onmessage = async ({ data: { url, width } }) => {
  const height = width / 2;
  const mask = drawnMask(outlinePaths(await unzipped(url), width / UNITS_AROUND), width, height);
  const land = tiled(mask, width, height);
  self.postMessage({ mask, land }, [mask.buffer, land.values.buffer, land.tiles.starts.buffer]);
};
self.onunhandledrejection = ({ reason }) => {
  throw reason;
};
