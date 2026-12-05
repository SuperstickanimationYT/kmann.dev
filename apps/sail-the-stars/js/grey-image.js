export async function loadGreys(url) {
  const blob = await fetch(url).then((response) => response.blob());
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0);
  const rgba = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
  const greys = new Uint8Array(bitmap.width * bitmap.height);
  for (let k = 0; k < greys.length; k++) greys[k] = rgba[4 * k];
  return { width: bitmap.width, height: bitmap.height, greys };
}
