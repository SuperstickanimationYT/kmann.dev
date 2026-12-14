import { DEGREES, angleBetween, dot, eastAndNorth, fromRaDec, normalized, unproject } from './sphere.js';

const ZOOMIFY_TILE = 256;
const TILES_PER_GROUP = 256;
const COARSE_LEVELS_UP = 3;
const EDGE_FEATHER_FRACTION = 0.25;
const FOOTPRINT_FEATHER_TEXELS = 24;
const SCREEN_SAMPLES_ACROSS = 7;
const NEAREST_TANGENT_PLANE_REACH = 0.2;
const WHOLE_IMAGE_FIELD = 60 * DEGREES;
const NEWTON_STEPS = 8;
const MAX_MESHES = 4000;

function cubicTerms(xi, eta) {
  return [1, xi, eta, xi * xi, xi * eta, eta * eta, xi * xi * xi, xi * xi * eta, xi * eta * eta, eta * eta * eta];
}

function cubicSlopes(xi, eta) {
  return {
    alongXi: [0, 1, 0, 2 * xi, eta, 0, 3 * xi * xi, 2 * xi * eta, eta * eta, 0],
    alongEta: [0, 0, 1, 0, xi, 2 * eta, 0, xi * xi, 2 * xi * eta, 3 * eta * eta],
  };
}

function weighted(terms, coefficients) {
  let sum = 0;
  for (let i = 0; i < terms.length; i++) sum += terms[i] * coefficients[i];
  return sum;
}

function zoomifyLevels(width, height) {
  const sizes = [[width, height]];
  while (sizes[sizes.length - 1][0] > ZOOMIFY_TILE || sizes[sizes.length - 1][1] > ZOOMIFY_TILE) {
    const [w, h] = sizes[sizes.length - 1];
    sizes.push([Math.floor(w / 2), Math.floor(h / 2)]);
  }
  sizes.reverse();
  let first = 0;
  return sizes.map(([w, h]) => {
    const level = { width: w, height: h, columns: Math.ceil(w / ZOOMIFY_TILE), rows: Math.ceil(h / ZOOMIFY_TILE), first };
    first += level.columns * level.rows;
    return level;
  });
}

export function prepareRelease(entry) {
  const [ra, dec] = entry.tangentPoint.map((degrees) => degrees * DEGREES);
  const { east, north } = eastAndNorth(ra, dec);
  const { x, y } = entry.pixelFromStandard;
  return {
    ...entry,
    east,
    north,
    forward: fromRaDec(ra, dec),
    centreVector: fromRaDec(entry.centre[0] * DEGREES, entry.centre[1] * DEGREES),
    levels: zoomifyLevels(...entry.size),
    degreesPerPixel: 1 / Math.sqrt(Math.abs(x[1] * y[2] - x[2] * y[1])),
    meshes: new Map(),
  };
}

function pixelAt(release, v) {
  const along = dot(v, release.forward);
  if (along < NEAREST_TANGENT_PLANE_REACH) return null;
  const terms = cubicTerms(dot(v, release.east) / along / DEGREES, dot(v, release.north) / along / DEGREES);
  return [weighted(terms, release.pixelFromStandard.x), weighted(terms, release.pixelFromStandard.y)];
}

function skyAt(release, px, py) {
  const { x, y } = release.pixelFromStandard;
  let xi = 0;
  let eta = 0;
  for (let step = 0; step < NEWTON_STEPS; step++) {
    const terms = cubicTerms(xi, eta);
    const missX = weighted(terms, x) - px;
    const missY = weighted(terms, y) - py;
    const { alongXi, alongEta } = cubicSlopes(xi, eta);
    const a = weighted(alongXi, x);
    const b = weighted(alongEta, x);
    const c = weighted(alongXi, y);
    const d = weighted(alongEta, y);
    const determinant = a * d - b * c;
    xi -= (d * missX - b * missY) / determinant;
    eta -= (a * missY - c * missX) / determinant;
  }
  const [xr, er] = [xi * DEGREES, eta * DEGREES];
  return normalized([0, 1, 2].map((i) => release.forward[i] + xr * release.east[i] + er * release.north[i]));
}

function levelFor(release, screenPixelDegrees) {
  const [fullWidth] = release.size;
  const index = release.levels.findIndex((level) => (release.degreesPerPixel * fullWidth) / level.width <= screenPixelDegrees);
  return index < 0 ? release.levels.length - 1 : index;
}

function visiblePixels(release, view, width, height) {
  const whole = [0, 0, ...release.size];
  if (view.field > WHOLE_IMAGE_FIELD) return whole;
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let j = 0; j < SCREEN_SAMPLES_ACROSS; j++) {
    for (let i = 0; i < SCREEN_SAMPLES_ACROSS; i++) {
      const pixel = pixelAt(release, unproject(view, width, height, (i / (SCREEN_SAMPLES_ACROSS - 1)) * width, (j / (SCREEN_SAMPLES_ACROSS - 1)) * height));
      if (!pixel) return whole;
      [left, top, right, bottom] = [Math.min(left, pixel[0]), Math.min(top, pixel[1]), Math.max(right, pixel[0]), Math.max(bottom, pixel[1])];
    }
  }
  return [left, top, right, bottom];
}

function tilesCovering(release, levelIndex, [left, top, right, bottom]) {
  const level = release.levels[levelIndex];
  const [fullWidth, fullHeight] = release.size;
  const toColumn = (px) => Math.floor(((px / fullWidth) * level.width) / ZOOMIFY_TILE);
  const toRow = (py) => Math.floor(((py / fullHeight) * level.height) / ZOOMIFY_TILE);
  const tiles = [];
  for (let row = Math.max(0, toRow(top) - 1); row <= Math.min(level.rows - 1, toRow(bottom) + 1); row++) {
    for (let column = Math.max(0, toColumn(left) - 1); column <= Math.min(level.columns - 1, toColumn(right) + 1); column++) tiles.push([levelIndex, column, row]);
  }
  return tiles;
}

function tileKey(release, [levelIndex, column, row]) {
  return `${release.tiles}|${levelIndex}|${column}|${row}`;
}

function tileUrl(release, [levelIndex, column, row]) {
  const level = release.levels[levelIndex];
  const group = Math.floor((level.first + row * level.columns + column) / TILES_PER_GROUP);
  return `${release.tiles}TileGroup${group}/${levelIndex}-${column}-${row}.jpg`;
}

function meshOf(release, tile) {
  const key = tileKey(release, tile);
  if (release.meshes.has(key)) return release.meshes.get(key);
  if (release.meshes.size > MAX_MESHES) release.meshes.clear();
  const [levelIndex, column, row] = tile;
  const level = release.levels[levelIndex];
  const [fullWidth, fullHeight] = release.size;
  const x0 = column * ZOOMIFY_TILE;
  const y0 = row * ZOOMIFY_TILE;
  const x1 = Math.min(x0 + ZOOMIFY_TILE, level.width);
  const y1 = Math.min(y0 + ZOOMIFY_TILE, level.height);
  const steps = levelIndex <= 1 ? 8 : 4;
  const points = [];
  const texture = [];
  const image = [];
  for (let j = 0; j <= steps; j++) {
    for (let i = 0; i <= steps; i++) {
      const u = (x0 + ((x1 - x0) * i) / steps) / level.width;
      const v = (y0 + ((y1 - y0) * j) / steps) / level.height;
      points.push(skyAt(release, u * fullWidth, v * fullHeight));
      texture.push(i / steps, j / steps);
      image.push(u, v);
    }
  }
  const mesh = { steps, points, texture: new Float32Array(texture), image: new Float32Array(image) };
  release.meshes.set(key, mesh);
  return mesh;
}

function nearestReady(store, release, [levelIndex, column, row]) {
  for (let level = levelIndex, c = column, r = row; level >= 0; level--, c >>= 1, r >>= 1) {
    const texture = store.readyTexture(tileKey(release, [level, c, r]));
    if (texture) return { tile: [level, c, r], texture };
  }
  return null;
}

export function drawRelease(release, { store, mesh, view, width, height, forward, radius, project }) {
  const offCentre = angleBetween(release.centreVector, forward);
  if (offCentre > radius + release.radiusDegrees * DEGREES) return;
  const levelIndex = levelFor(release, view.field / DEGREES / width);
  const coarseIndex = Math.max(0, levelIndex - COARSE_LEVELS_UP);
  const region = visiblePixels(release, view, width, height);
  const coarse = tilesCovering(release, coarseIndex, region);
  const fine = levelIndex === coarseIndex ? [] : tilesCovering(release, levelIndex, region);

  for (const tile of coarse) store.want(tileKey(release, tile), tileUrl(release, tile), offCentre);
  for (const tile of fine) {
    const shift = levelIndex - coarseIndex;
    const coarseReady = store.state(tileKey(release, [coarseIndex, tile[1] >> shift, tile[2] >> shift])) === 'ready';
    store.want(tileKey(release, tile), tileUrl(release, tile), Math.PI + offCentre, coarseReady);
  }

  const drawn = new Map();
  for (const tile of fine.length ? fine : coarse) {
    const found = nearestReady(store, release, tile);
    if (found) drawn.set(tileKey(release, found.tile), found);
  }
  mesh.style({ blendIntoSky: true, footprintFeatherTexels: FOOTPRINT_FEATHER_TEXELS, imageSize: release.size, edgeFeatherPixels: EDGE_FEATHER_FRACTION * Math.min(...release.size) });
  for (const { tile, texture } of [...drawn.values()].sort((a, b) => a.tile[0] - b.tile[0])) mesh.draw(meshOf(release, tile), texture, project);
}

export function coarsestFirst(a, b) {
  return b.degreesPerPixel - a.degreesPerPixel;
}
