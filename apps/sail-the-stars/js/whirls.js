import { add, cross, dot, normalize, scale, subtract } from './vectors.js';

const SEEN_FROM_ASIDE = 0.8;

export const eastAndNorthAt = (up) => {
  const east = normalize(cross([0, 0, 1], up));
  return [east, cross(up, east)];
};

export function placeWhirl(whirl, world, ms, footRadiusKm = world.radiusKm) {
  const { meridian, north, fromSunKm, sunward } = world;
  const [x, y, z] = whirl.upAt(ms);
  const up = add(add(scale(meridian, x), scale(cross(north, meridian), y)), scale(north, z));
  const { seenFromAboveKm, reachKm, lookedAtHeightKm, seenFromKm } = whirl.sight;
  return { parent: world.name, landed: true, seenFromAboveKm, radiusKm: reachKm, lookedAtHeightKm, seenFromKm, up, fromSunKm: add(fromSunKm, scale(up, footRadiusKm)), sunward };
}

export const middleOfWhirlKm = ({ up, lookedAtHeightKm }) => scale(up, lookedAtHeightKm);

export function besideWhirlKm({ sunward, up, seenFromKm }) {
  const across = subtract(sunward, scale(up, dot(sunward, up)));
  const lit = normalize(Math.hypot(...across) > 1e-3 ? across : cross(up, [1, 0, 0]));
  return scale(normalize(add(lit, scale(cross(up, lit), SEEN_FROM_ASIDE))), seenFromKm);
}
