import { CITY_LAYERS } from './city-blocks.js';
import { CITY_CELLS, cityPlaceOf, REACH_PER_METRE } from './city-plan.js';
import { createRoads, kmFromRoad, NO_ROADS, ROADS_SEEN_BELOW_KM } from './roads.js';
import { NO_STREETS, STREETS, streetsSeen } from './streets.js';

const BUILDS_QUEUED = 3;
const KEPT_TILES = 700;
const GROWTH_STEPS = 64;
const RISING_MS = 1200;
const BUILT_BEFORE_LIT = 0.25;
const NOTHING = { drawn: [], beforeSun: [], casters: [], roads: NO_ROADS, streets: NO_STREETS };
const LAYERS = { ...CITY_LAYERS, streets: STREETS };
const HIGHEST_KM = Math.max(ROADS_SEEN_BELOW_KM, ...CITY_LAYERS.map(({ reachMetres }) => reachMetres / 1000));
const LIGHTS_URL = new URL('../data/planets/earth-lights.webp', import.meta.url).href;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const between = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

function tilesAround(radiusKm, layer, { face, x, y }) {
  const { cellsAcross, reachMetres } = LAYERS[layer];
  const narrowestMetres = (cellsAcross * (Math.PI / 2) * radiusKm * 1000) / CITY_CELLS / Math.SQRT2;
  const steps = Math.ceil(reachMetres / narrowestMetres);
  const perFace = CITY_CELLS / cellsAcross;
  const [column, row] = [x / cellsAcross, y / cellsAcross];
  const tiles = [];
  for (let iy = Math.max(0, Math.floor(row) - steps); iy <= Math.min(perFace - 1, row + steps); iy++) {
    for (let ix = Math.max(0, Math.floor(column) - steps); ix <= Math.min(perFace - 1, column + steps); ix++) {
      const reachShare = (Math.max(0, Math.hypot(ix + 0.5 - column, iy + 0.5 - row) - Math.SQRT1_2) * narrowestMetres) / reachMetres;
      if (reachShare < 1) tiles.push({ key: `${layer} ${face} ${ix} ${iy}`, layer, face, ix, iy, reachShare });
    }
  }
  return tiles;
}

export function buildingsAbove({ sizes, count }, smallest) {
  let [seen, unseen] = [0, count];
  while (seen < unseen) {
    const middle = (seen + unseen) >> 1;
    if (sizes[middle] >= smallest) seen = middle + 1;
    else unseen = middle;
  }
  return seen;
}

export const cityGrowth = ({ name, terraforming, cityLights }) => (name === 'Earth' || terraforming ? Math.round((cityLights ?? 0) ** BUILT_BEFORE_LIT * GROWTH_STEPS) / GROWTH_STEPS : 0);

export function createCityTiles(release, { lightsPicture, onLights, releaseRoad, onRoad, onRoadsForgotten }) {
  let builder = null;
  let lit = false;
  let settings = null;
  let groundNumber = 0;
  let seenFrame = 0;
  const tiles = new Map();
  const building = new Set();
  const roads = createRoads({
    ask: (wanted) => builder.postMessage({ ...wanted, groundNumber }),
    release: releaseRoad,
    onBuilt(road) {
      tiles.forEach((tile) => {
        if (tile.count && kmFromRoad(tile, road) < 0) tile.grown = null;
      });
      onRoad(road);
    },
    onForgotten: onRoadsForgotten,
  });

  function start() {
    builder = new Worker(new URL('./city-worker.js', import.meta.url), { type: 'module' });
    builder.onmessage = ({ data }) => {
      if (data.lights) {
        lit = true;
        onLights(data.lights);
        return;
      }
      if (data.groundNumber !== groundNumber) return;
      if (data.links || 'road' in data) {
        roads.receive(data);
        return;
      }
      building.delete(data.key);
      const replaced = tiles.get(data.key);
      if (replaced) release(replaced);
      tiles.set(data.key, { ...data, seenFrame, arrivedAt: replaced?.arrivedAt ?? performance.now() });
    };
    builder.postMessage({ lightsUrl: LIGHTS_URL, lightsPicture });
  }

  function forget() {
    tiles.forEach(release);
    tiles.clear();
    building.clear();
    roads.forget();
    groundNumber++;
  }

  function switchTo(ground) {
    forget();
    settings = ground.settings;
    const { vegetation, ...needed } = settings;
    builder.postMessage({ ground: needed });
  }

  function evictUnseen() {
    if (tiles.size <= KEPT_TILES) return;
    const oldest = [...tiles.values()].filter((tile) => tile.seenFrame < seenFrame).sort((a, b) => a.seenFrame - b.seenFrame);
    for (const tile of oldest.slice(0, tiles.size - KEPT_TILES)) {
      tiles.delete(tile.key);
      release(tile);
    }
  }

  function tilesInReach(ground, grown) {
    const camera = ground.cameraLocalKm;
    const place = cityPlaceOf(ground.frame.up);
    const [wanted, ready, streets] = [[], [], []];
    for (const tile of Object.entries(LAYERS).flatMap(([layer, { reachMetres }]) => (ground.aboveGroundKm * 1000 < reachMetres ? tilesAround(ground.body.radiusKm, layer, place) : []))) {
      const built = tiles.get(tile.key);
      if (built?.grown !== grown && !building.has(tile.key)) wanted.push(tile);
      if (!built) continue;
      built.seenFrame = seenFrame;
      if (tile.layer === 'streets') {
        streets.push(built);
        continue;
      }
      const nearestKm = Math.max(0, Math.hypot(...between(built.centreKm, camera)) - built.boundKm);
      const shown = built.count && nearestKm * 1000 < CITY_LAYERS[tile.layer].reachMetres ? buildingsAbove(built, (nearestKm * 1000) / REACH_PER_METRE) : 0;
      if (shown) ready.push(Object.assign(built, { layer: tile.layer, nearestKm, shown, risen: Math.min(1, (performance.now() - built.arrivedAt) / RISING_MS) }));
    }
    wanted.sort((a, b) => a.reachShare - b.reachShare);
    for (const tile of wanted.slice(0, Math.max(0, BUILDS_QUEUED - building.size))) {
      building.add(tile.key);
      builder.postMessage({ ...tile, grown, groundNumber, radiusKm: ground.body.radiusKm });
    }
    return { ready, streets };
  }

  function visible(ground, { withinView, beforeSun, light, pixelAngle, sun, ms }) {
    const grown = cityGrowth(ground.body);
    if (!grown || !ground.settings.land) return NOTHING;
    if (!builder) start();
    if (!(lit || ground.settings.cityLights) || ground.aboveGroundKm > HIGHEST_KM) return NOTHING;
    if (ground.settings !== settings) switchTo(ground);
    seenFrame++;
    const { ready: inReach, streets } = tilesInReach(ground, grown);
    evictUnseen();
    const casts = (tile) => {
      const offset = between(tile.centreKm, ground.cameraLocalKm);
      const along = dot(offset, light.sun);
      const aside = Math.sqrt(Math.max(0, dot(offset, offset) - along * along)) - tile.boundKm;
      return { tile, within: light.halvesKm.map((halfKm) => aside < halfKm * Math.SQRT2) };
    };
    return {
      drawn: inReach.filter(withinView).sort((a, b) => a.nearestKm - b.nearestKm),
      beforeSun: inReach.filter(beforeSun),
      casters: light ? inReach.filter(({ risen }) => risen === 1).map(casts).filter(({ within }) => within.some(Boolean)) : [],
      roads: ground.aboveGroundKm < ROADS_SEEN_BELOW_KM ? roads.visible(ground, { withinView, pixelAngle, grown, sun, ms }) : NO_ROADS,
      streets: streetsSeen(streets, ground, { withinView, sun, ms }),
    };
  }

  function rebuild() {
    settings = null;
  }

  return { visible, rebuild };
}
