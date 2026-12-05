const atlasImage = (url) => fetch(url).then((response) => response.blob()).then((blob) => createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }));

function atlasGreys(bitmap) {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0);
  return context.getImageData(0, 0, bitmap.width, bitmap.height).data;
}

export async function loadMappedDust(folder) {
  const [shape, bitmap] = await Promise.all([
    fetch(new URL('mapped-dust.json', folder)).then((response) => response.json()),
    atlasImage(new URL('mapped-dust.webp', folder)),
  ]);
  const rgba = atlasGreys(bitmap);
  const [across, down, layers] = shape.cells;
  const values = new Uint8Array(across * down * layers);
  for (let layer = 0; layer < layers; layer++) {
    const left = (layer % shape.atlasColumns) * across;
    const top = Math.floor(layer / shape.atlasColumns) * down;
    for (let y = 0; y < down; y++) {
      for (let x = 0; x < across; x++) values[(layer * down + y) * across + x] = rgba[((top + y) * bitmap.width + left + x) * 4];
    }
  }
  return { ...shape, values };
}
