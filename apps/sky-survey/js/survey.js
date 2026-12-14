import { BASE_TILES, tileOnFace, tilePoint } from './healpix.js';
import { DEGREES, angleBetween } from './sphere.js';

const CDS = 'https://alasky.cds.unistra.fr';

export const WHOLE_SKY_SURVEYS = {
  dss2: { url: `${CDS}/DSS/DSSColor`, maxOrder: 9, format: 'jpg' },
  panstarrs: { url: `${CDS}/Pan-STARRS/DR1/color-i-r-g`, maxOrder: 11, format: 'jpg', overlay: true },
  legacy: { url: `${CDS}/DESI-legacy-surveys/DR11/CDS_P_DESI-Legacy-Surveys_DR11_color`, maxOrder: 11, format: 'png', overlay: true },
  twomass: { url: `${CDS}/2MASS/Color`, maxOrder: 9, format: 'jpg' },
};

export function wholeSkyLayers(chosen) {
  const survey = WHOLE_SKY_SURVEYS[chosen];
  if (!survey) return [];
  return survey.overlay ? [WHOLE_SKY_SURVEYS.dss2, survey] : [survey];
}

export const SURVEY_CLOSE_UPS = {
  euclid: { url: `${CDS}/Euclid/ERO/CDS_P_Euclid_ERO_color`, maxOrder: 12, format: 'png', overlay: true },
  phat: { url: `${CDS}/PHAT/color`, maxOrder: 14, format: 'png', overlay: true },
};

const TILE_PIXELS = 512;
const BASE_TILE_DEGREES = Math.sqrt(Math.PI / 3) / DEGREES;
const COARSE_LEVELS_UP = 3;
const MAX_SHAPES = 20000;
const CULL_MARGIN = 1.2;
const FOOTPRINT_FEATHER_TEXELS = 24;

export function tileOrderFor(field, width, maxOrder) {
  const screenPixelDegrees = field / DEGREES / width;
  const order = Math.ceil(Math.log2(BASE_TILE_DEGREES / TILE_PIXELS / screenPixelDegrees));
  return Math.max(0, Math.min(maxOrder, order));
}

function subdivisionsFor(order) {
  if (order <= 2) return 16;
  return order <= 5 ? 8 : 4;
}

function tileUrl(survey, order, pix) {
  return `${survey.url}/Norder${order}/Dir${Math.floor(pix / 10000) * 10000}/Npix${pix}.${survey.format}`;
}

function keyOf(survey, order, pix) {
  return `${survey.url}|${order}|${pix}`;
}

const shapes = new Map();

function shapeOf(order, pix) {
  const key = `${order}/${pix}`;
  let shape = shapes.get(key);
  if (shape) return shape;
  if (shapes.size > MAX_SHAPES) shapes.clear();
  const tile = tileOnFace(order, pix);
  const steps = subdivisionsFor(order);
  const points = [];
  const texture = [];
  for (let j = 0; j <= steps; j++) {
    for (let i = 0; i <= steps; i++) {
      points.push(tilePoint(tile, i / steps, j / steps));
      texture.push(j / steps, i / steps);
    }
  }
  const centre = tilePoint(tile, 0.5, 0.5);
  const corners = [points[0], points[steps], points[points.length - 1 - steps], points[points.length - 1]];
  shape = {
    order, pix, steps, points, centre,
    texture: new Float32Array(texture),
    image: new Float32Array(texture.length),
    radius: CULL_MARGIN * Math.max(...corners.map((corner) => angleBetween(centre, corner))),
  };
  shapes.set(key, shape);
  return shape;
}

function visibleTiles(forward, radius, coarseOrder, targetOrder, isMissing) {
  const coarse = [];
  const target = [];
  const visit = (order, pix) => {
    const shape = shapeOf(order, pix);
    if (angleBetween(shape.centre, forward) > radius + shape.radius || isMissing(order, pix)) return;
    if (order === coarseOrder) coarse.push(shape);
    if (order === targetOrder) {
      if (coarseOrder !== targetOrder) target.push(shape);
      return;
    }
    for (let child = 0; child < 4; child++) visit(order + 1, pix * 4 + child);
  };
  for (let pix = 0; pix < BASE_TILES; pix++) visit(0, pix);
  return { coarse, target };
}

function nearestReady(store, survey, shape) {
  for (let order = shape.order, pix = shape.pix; order >= 0; order--, pix = Math.floor(pix / 4)) {
    const key = keyOf(survey, order, pix);
    const texture = store.readyTexture(key);
    if (texture) return { key, texture, shape: shapeOf(order, pix) };
    if (store.state(key) === 'missing') return null;
  }
  return null;
}

export function drawSurvey(survey, { store, mesh, view, width, forward, radius, project }) {
  const targetOrder = tileOrderFor(view.field, width, survey.maxOrder);
  const coarseOrder = Math.max(0, targetOrder - COARSE_LEVELS_UP);
  const isMissing = (order, pix) => store.state(keyOf(survey, order, pix)) === 'missing';
  const { coarse, target } = visibleTiles(forward, radius, coarseOrder, targetOrder, isMissing);
  const fromCentre = (shape) => angleBetween(shape.centre, forward);

  for (const shape of coarse) store.want(keyOf(survey, shape.order, shape.pix), tileUrl(survey, shape.order, shape.pix), fromCentre(shape));
  for (const shape of target) {
    const coarseAncestor = Math.floor(shape.pix / 4 ** (targetOrder - coarseOrder));
    const coarseReady = store.state(keyOf(survey, coarseOrder, coarseAncestor)) === 'ready';
    store.want(keyOf(survey, shape.order, shape.pix), tileUrl(survey, shape.order, shape.pix), Math.PI + fromCentre(shape), coarseReady);
  }

  const drawn = new Map();
  for (const shape of target.length ? target : coarse) {
    const found = nearestReady(store, survey, shape);
    if (found) drawn.set(found.key, found);
  }
  mesh.style({ blendIntoSky: Boolean(survey.overlay), footprintFeatherTexels: survey.overlay ? FOOTPRINT_FEATHER_TEXELS : 0 });
  for (const { shape, texture } of [...drawn.values()].sort((a, b) => a.shape.order - b.shape.order)) mesh.draw(shape, texture, project);
}
