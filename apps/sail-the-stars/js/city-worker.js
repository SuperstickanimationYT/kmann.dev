import { buildCityTile } from './city-blocks.js';
import { readCityLights } from './city-lights.js';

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
    return;
  }
  const tile = buildCityTile(ground, ground.cityLights ?? lights, data.radiusKm, data);
  self.postMessage({ key: data.key, grown: data.grown, groundNumber: data.groundNumber, ...tile }, [tile.instances, tile.sizes.buffer]);
};
self.onunhandledrejection = ({ reason }) => {
  throw reason;
};
