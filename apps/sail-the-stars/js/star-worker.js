import { generateStars } from './stars.js';

let galaxy = null;

self.onmessage = ({ data }) => {
  if (data.armMap) {
    galaxy = data;
    return;
  }
  const stars = generateStars({ ...data, ...galaxy });
  self.postMessage({ request: data.request, stars }, [stars.values.buffer, stars.precise.buffer, stars.kinds.buffer]);
};
