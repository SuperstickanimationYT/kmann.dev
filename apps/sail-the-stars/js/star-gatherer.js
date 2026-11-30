import { starYears } from './milky-way.js';
import { withCatalogueStars } from './stars.js';

export function createStarGatherer({ armMap, nebulae, galaxies }) {
  const worker = new Worker(new URL('./star-worker.js', import.meta.url), { type: 'module' });
  worker.postMessage({ armMap, nebulae, galaxies });
  let requests = 0;
  let waiting = null;

  worker.onmessage = ({ data }) => {
    if (data.request !== waiting?.request) return;
    const { options, finish } = waiting;
    waiting = null;
    finish(withCatalogueStars(data.stars, options));
  };

  return {
    get busy() {
      return waiting !== null;
    },
    gather(options, finish) {
      const { camera, limit, deepest, budget, nearby } = options;
      waiting = { request: ++requests, options, finish };
      worker.postMessage({ request: requests, camera, limit, deepest, budget, nearbyActive: nearby.length > 0, years: starYears() });
    },
  };
}
