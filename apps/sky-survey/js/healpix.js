const RING_OF_FACE = [2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4];
const LONGITUDE_OF_FACE = [1, 3, 5, 7, 0, 2, 4, 6, 1, 3, 5, 7];
export const BASE_TILES = 12;

export function tileOnFace(order, pix) {
  const sideCount = 2 ** order;
  const perFace = sideCount * sideCount;
  const face = Math.floor(pix / perFace);
  let rest = pix - face * perFace;
  let ix = 0;
  let iy = 0;
  for (let bit = 1; rest > 0; bit *= 2) {
    ix += (rest % 2) * bit;
    rest = Math.floor(rest / 2);
    iy += (rest % 2) * bit;
    rest = Math.floor(rest / 2);
  }
  return { face, ix, iy, sideCount };
}

export function facePoint(face, x, y) {
  const ring = RING_OF_FACE[face] - x - y;
  let nr;
  let z;
  let sinTheta;
  if (ring < 1 || ring > 3) {
    nr = ring < 1 ? ring : 4 - ring;
    const cap = (nr * nr) / 3;
    z = ring < 1 ? 1 - cap : cap - 1;
    sinTheta = Math.sqrt(cap * (2 - cap));
  } else {
    nr = 1;
    z = ((2 - ring) * 2) / 3;
    sinTheta = Math.sqrt(1 - z * z);
  }
  const turns = (((LONGITUDE_OF_FACE[face] * nr + x - y) % 8) + 8) % 8;
  const phi = nr < 1e-15 ? 0 : ((Math.PI / 4) * turns) / nr;
  return [sinTheta * Math.cos(phi), sinTheta * Math.sin(phi), z];
}

export function tilePoint(tile, u, v) {
  return facePoint(tile.face, (tile.ix + u) / tile.sideCount, (tile.iy + v) / tile.sideCount);
}
