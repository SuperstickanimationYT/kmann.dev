import { buildCityTile } from './city-blocks.js';
import { readCityLights } from './city-lights.js';
import { buildLanes } from './lanes.js';
import { buildRoad, linksNear } from './road-network.js';

const KEPT_ROADS = 300;
const roads = new Map();
let ground = null;
let lights = null;

self.onmessage = async ({ data }) => {
  if (data.lightsUrl) {
    lights = await readCityLights(data.lightsUrl, data.lightsPicture);
    self.postMessage({ lights });
    return;
  }
  if (data.ground) {
    ground = data.ground;
    roads.clear();
    return;
  }
  const shown = ground.cityLights ?? lights;
  const { groundNumber, radiusKm } = data;
  if (data.linksNear) {
    const { up, reachMetres } = data.linksNear;
    self.postMessage({ groundNumber, links: linksNear(ground, shown, radiusKm * 1000, up, reachMetres) });
    return;
  }
  if (data.road) {
    const { key } = data.road;
    const road = buildRoad(ground, radiusKm, data.road);
    if (road) roads.set(key, road);
    if (roads.size > KEPT_ROADS) roads.delete(roads.keys().next().value);
    self.postMessage({ groundNumber, key, road });
    return;
  }
  if (data.layer === 'streets') {
    const lanes = buildLanes(ground, shown, radiusKm, data, [...roads.values()]);
    self.postMessage({ key: data.key, grown: data.grown, groundNumber, ...lanes }, [lanes.lanePoints.buffer, lanes.cars.buffer]);
    return;
  }
  const tile = buildCityTile(ground, shown, radiusKm, data, [...roads.values()]);
  self.postMessage({ key: data.key, grown: data.grown, groundNumber, ...tile }, [tile.instances, tile.sizes.buffer]);
};
self.onunhandledrejection = ({ reason }) => {
  throw reason;
};
