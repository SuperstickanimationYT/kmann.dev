import { createRandom } from './random.js';
import { add, cross, normalize, scale, subtract } from './vectors.js';

export const BOLT_PIECE_FLOATS = 7;
const TRUNK_HALVINGS = 6;
const BRANCH_HALVINGS = 4;
const BRANCHES = 7;
const JAGGEDNESS = 0.24;
const WANDERING = 0.1;
const EMERGES_OVER_SHARE = 0.18;
const LEAN_SHARE = 0.35;
const BRANCH_FROM_SHARES = [0.35, 0.9];
const BRANCH_LENGTHS_KM = [0.7, 2.2];
const BRANCH_STRENGTHS = [0.3, 0.6];
const BELOW_SEA_KM = 0.05;

function jagged(from, to, halvings, random, sides) {
  let points = [from, to];
  for (let i = 0; i < halvings; i++) {
    points = points.flatMap((point, k) => {
      if (k === points.length - 1) return [point];
      const next = points[k + 1];
      const sway = (i ? JAGGEDNESS : WANDERING) * Math.hypot(...subtract(next, point));
      const middle = scale(add(point, next), 0.5);
      return [point, sides.reduce((moved, side) => add(moved, scale(side, sway * (2 * random.next() - 1))), middle)];
    });
  }
  return points;
}

export function boltPieces({ seed, up, radiusKm }, groundRadiusKm) {
  const random = createRandom(seed);
  const between = ([low, high]) => low + (high - low) * random.next();
  const east = normalize(cross(up, Math.abs(up[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  const sides = [east, cross(up, east)];
  const height = radiusKm - groundRadiusKm;
  const sideways = (reach) => sides.reduce((sum, side) => add(sum, scale(side, reach * (2 * random.next() - 1))), [0, 0, 0]);
  const top = add(scale(up, height), sideways(LEAN_SHARE * height));
  const trunk = jagged(top, scale(up, -BELOW_SEA_KM), TRUNK_HALVINGS, random, sides);
  const pieces = [];
  const addPath = (points, strengthAt) => points.slice(1).forEach((to, k) => pieces.push(...points[k], ...to, strengthAt((k + 1) / points.length)));
  addPath(trunk, (share) => Math.min(1, share / EMERGES_OVER_SHARE));
  for (let i = 0; i < BRANCHES; i++) {
    const from = trunk[Math.floor(between(BRANCH_FROM_SHARES) * (trunk.length - 1))];
    const length = between(BRANCH_LENGTHS_KM);
    const strength = between(BRANCH_STRENGTHS);
    const to = add(add(from, scale(up, -length * between([0.4, 0.9]))), sideways(length));
    addPath(jagged(from, to, BRANCH_HALVINGS, random, sides), (share) => strength * (1 - 0.8 * share));
  }
  return new Float32Array(pieces);
}
