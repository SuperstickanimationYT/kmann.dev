import { loadGreys } from './grey-image.js';

export async function loadMappedDust(folder) {
  const [shape, atlas] = await Promise.all([
    fetch(new URL('mapped-dust.json', folder)).then((response) => response.json()),
    loadGreys(new URL('mapped-dust.webp', folder)),
  ]);
  const [across, down, layers] = shape.cells;
  const values = new Uint8Array(across * down * layers);
  for (let layer = 0; layer < layers; layer++) {
    const left = (layer % shape.atlasColumns) * across;
    const top = Math.floor(layer / shape.atlasColumns) * down;
    for (let y = 0; y < down; y++) {
      for (let x = 0; x < across; x++) values[(layer * down + y) * across + x] = atlas.greys[(top + y) * atlas.width + left + x];
    }
  }
  return { ...shape, values };
}
