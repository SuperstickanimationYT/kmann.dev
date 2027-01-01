import { createPavedTest } from './city-blocks.js';
import { drainedBy } from './drainage.js';
import { createRoadTest, roadsWithin } from './road-network.js';
import { buildRibbon } from './rivers.js';
import { buildScatter } from './surface-scatter.js';
import { buildPatch } from './terrain.js';

const KEPT_ROADS = 300;
const grounds = new Map();
let cityLights = null;
let roads = [];
let roadsKnown = 0;

self.onmessage = ({ data }) => {
  if (data.ground) {
    grounds.set(data.body, data.ground);
    return;
  }
  if (data.forgetRoads) {
    roads = [];
    roadsKnown = 0;
    return;
  }
  if (data.road) {
    roads = [...roads, data.road].slice(-KEPT_ROADS);
    roadsKnown++;
    return;
  }
  if (data.cityLights) {
    cityLights = data.cityLights;
    return;
  }
  if (data.drain) {
    self.postMessage({ rivers: drainedBy(data.drain) });
    return;
  }
  if (data.ribbon) {
    const ribbon = buildRibbon(grounds.get(data.body).rivers, data.radiusKm, data);
    self.postMessage({ chunk: data.chunk, spacing: data.spacing, riversCount: data.riversCount, ...ribbon }, [ribbon.vertices.buffer, ribbon.indices.buffer]);
    return;
  }
  if (data.scatter) {
    const ground = grounds.get(data.body);
    const isPaved = data.grown ? createPavedTest(ground.cityLights ?? cityLights, data.grown, data.radiusKm) : undefined;
    const tile = buildScatter(ground, data.radiusKm, data, isPaved, (centre, reach) => createRoadTest(roadsWithin(roads, centre, reach), centre, reach));
    self.postMessage({ key: data.key, settingsCount: data.settingsCount, grown: data.grown, roadsKnown, ...tile }, [tile.instances.buffer]);
    return;
  }
  const patch = buildPatch(grounds.get(data.body), data.radiusKm, data);
  self.postMessage({ key: data.key, ...patch }, [patch.vertices.buffer]);
};
