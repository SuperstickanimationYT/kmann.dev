import { COARSE_LIGHTS } from './city-plan.js';

const TILE_TEXELS = 16;
const BAND_ROWS = 512;

function decoded(image) {
  const { width, height } = image;
  const context = new OffscreenCanvas(width, BAND_ROWS).getContext('2d', { willReadFrequently: true });
  const values = new Uint8Array(width * height);
  for (let top = 0; top < height; top += BAND_ROWS) {
    const rows = Math.min(BAND_ROWS, height - top);
    context.drawImage(image, 0, -top);
    const { data } = context.getImageData(0, 0, width, rows);
    for (let texel = 0; texel < width * rows; texel++) values[top * width + texel] = data[texel * 4];
  }
  return { width, height, values };
}

function tiled({ width, height, values }) {
  const across = width / TILE_TEXELS;
  const tiles = new Int32Array(across * Math.ceil(height / TILE_TEXELS));
  const kept = [new Uint8Array(TILE_TEXELS ** 2)];
  for (let tile = 0; tile < tiles.length; tile++) {
    const texels = new Uint8Array(TILE_TEXELS ** 2);
    const corner = (Math.floor(tile / across) * width + (tile % across)) * TILE_TEXELS;
    for (let row = 0; row < TILE_TEXELS; row++) texels.set(values.subarray(corner + row * width, corner + row * width + TILE_TEXELS), row * TILE_TEXELS);
    tiles[tile] = texels.some(Boolean) ? (kept.push(texels) - 1) * TILE_TEXELS ** 2 : 0;
  }
  const packed = new Uint8Array(kept.length * TILE_TEXELS ** 2);
  kept.forEach((texels, index) => packed.set(texels, index * TILE_TEXELS ** 2));
  return { width, height, texels: TILE_TEXELS, tiles, values: packed };
}

function averaged({ width, height, values }) {
  const small = { width: width / COARSE_LIGHTS, height: height / COARSE_LIGHTS, values: new Uint8Array((width * height) / COARSE_LIGHTS ** 2) };
  for (let y = 0; y < small.height; y++) {
    for (let x = 0; x < small.width; x++) {
      let sum = 0;
      for (let j = 0; j < COARSE_LIGHTS; j++) for (let i = 0; i < COARSE_LIGHTS; i++) sum += values[(y * COARSE_LIGHTS + j) * width + x * COARSE_LIGHTS + i];
      small.values[y * small.width + x] = Math.round(sum / COARSE_LIGHTS ** 2);
    }
  }
  return small;
}

export async function readCityLights(url, picture) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  const image = await createImageBitmap(await response.blob(), picture);
  const whole = decoded(image);
  image.close();
  return { fine: tiled(whole), coarse: tiled(averaged(whole)) };
}
