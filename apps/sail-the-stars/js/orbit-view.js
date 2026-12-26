import { add, cross, dot, normalize, rotateAbout, scale, subtract } from './vectors.js';

const GLIDE_MS = 500;

const smoothly = (share) => share * share * (3 - 2 * share);
const within = ([least, most], value) => Math.min(most, Math.max(least, value));

const flattened = (pole, away) => subtract(pole, scale(away, dot(pole, away)));
const rollBetween = (from, to, away) => Math.atan2(dot(cross(from, to), away), dot(from, to));

export function createOrbitView() {
  let distanceKm = 1;
  let focus = null;
  let glide = null;
  let uprightBy = null;
  let turn = null;
  let shownPole = null;

  const leftOf = (move, now) => (move ? 1 - smoothly(Math.min(1, (now - move.startedAt) / GLIDE_MS)) : 0);

  function shownAt(now, placeOf) {
    const left = leftOf(glide, now);
    if (!left) return { centreKm: placeOf(focus), shownKm: distanceKm };
    return { centreKm: add(placeOf(focus), scale(glide.fromKm, left)), shownKm: glide.distanceKm ** left * distanceKm ** (1 - left) };
  }

  return {
    open(centredOn, km) {
      distanceKm = km;
      focus = centredOn;
      glide = null;
      uprightBy = null;
      turn = null;
    },
    centreOn(next, now, placeOf, rangeOf, framingKm = () => 0) {
      if (next === focus) return;
      const { centreKm, shownKm } = shownAt(now, placeOf);
      glide = { startedAt: now, fromKm: subtract(centreKm, placeOf(next)), distanceKm: shownKm };
      focus = next;
      distanceKm = within(rangeOf(focus), Math.max(distanceKm, framingKm()));
    },
    distanceKm: () => distanceKm,
    zoom(factor, rangeOf) {
      distanceKm = within(rangeOf(focus), distanceKm * factor);
    },
    eyeKm(away, now, placeOf) {
      const { centreKm, shownKm } = shownAt(now, placeOf);
      return add(centreKm, scale(away, shownKm));
    },
    poleTowards(pole, reference, away, now) {
      const level = flattened(pole, away);
      if (reference !== uprightBy) {
        turn = uprightBy && { startedAt: now, roll: rollBetween(level, flattened(shownPole, away), away) };
        uprightBy = reference;
      }
      const left = leftOf(turn, now);
      shownPole = left && level.some(Boolean) ? rotateAbout(normalize(level), away, left * turn.roll) : pole;
      return shownPole;
    },
  };
}
