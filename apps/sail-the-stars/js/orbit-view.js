import { add, scale, subtract } from './vectors.js';

const GLIDE_MS = 500;

const smoothly = (share) => share * share * (3 - 2 * share);
const within = ([least, most], value) => Math.min(most, Math.max(least, value));

export function createOrbitView() {
  let distanceKm = 1;
  let focus = null;
  let glide = null;

  function glideLeft(now) {
    if (!glide) return 0;
    const share = Math.min(1, (now - glide.startedAt) / GLIDE_MS);
    if (share === 1) glide = null;
    return 1 - smoothly(share);
  }

  return {
    open(centredOn, km) {
      distanceKm = km;
      focus = centredOn;
      glide = null;
    },
    centreOn(next, now, placeOf, rangeOf) {
      if (next === focus) return;
      glide = { startedAt: now, fromKm: subtract(placeOf(focus), placeOf(next)), distanceKm };
      focus = next;
      distanceKm = within(rangeOf(focus), distanceKm);
    },
    zoom(factor, rangeOf) {
      distanceKm = within(rangeOf(focus), distanceKm * factor);
    },
    eyeKm(away, now, placeOf) {
      const left = glideLeft(now);
      const shownKm = left ? glide.distanceKm ** left * distanceKm ** (1 - left) : distanceKm;
      const centreKm = left ? add(placeOf(focus), scale(glide.fromKm, left)) : placeOf(focus);
      return add(centreKm, scale(away, shownKm));
    },
  };
}
