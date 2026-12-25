import { afterBreaking, cornersOf, groundPatch, movedOnGround, patchReaches, startingStill } from './ground-contact.js';
import { slowedByCrushing } from './part-strength.js';
import { kgOfParts } from './rocket-pieces.js';
import { scale, subtract, add } from './vectors.js';
import { cornerStrengths, dryKgOf, partsAtCorners, spotOf } from './wreckage.js';

export const startingMotion = (motion = {}) => ({ ...startingStill(), patch: null, cushionJPerKg: 0, ...motion });

export function footingOf(solid, parts, bottomM, unbreakable) {
  const corners = cornersOf(solid);
  return { corners, strengthsMS: unbreakable ? null : cornerStrengths(corners, parts, bottomM) };
}

export function settledFor({ centreKm, basis, motion, footing, solid, kg, momentsKgM2 }, { pushMS2, pullMS2, surfaceKmAt }, seconds) {
  const patch = motion.patch && patchReaches(motion.patch, centreKm) ? motion.patch : groundPatch(centreKm, solid.reachM, surfaceKmAt);
  const start = { ...motion, basis, centreM: scale(subtract(centreKm, patch.originKm), 1000) };
  const thing = { ...footing, patch, centreInModelM: solid.centreM, reachM: solid.reachM, kg, momentsKgM2, cushionJPerKg: motion.cushionJPerKg };
  const { velocityMS, spin, stillSeconds, lastTouches, resisted, ...moved } = movedOnGround(start, thing, { pushMS2, pullMS2 }, seconds);
  return { ...moved, centreKm: add(patch.originKm, scale(moved.centreM, 0.001)), motion: { ...motion, velocityMS, spin, stillSeconds, lastTouches, resisted, patch } };
}

export function struckBy({ corners, hitMS, normal }, { parts, bottomM, motion }) {
  const struck = partsAtCorners(corners, parts, bottomM);
  const spots = new Set(struck.map(spotOf));
  const left = parts.filter((part) => !struck.includes(part));
  if (!left.length) return { spots, motion };
  const slowed = slowedByCrushing({ hitMS, cushionJPerKg: motion.cushionJPerKg, crushedKg: dryKgOf(struck), leftKg: kgOfParts(left) });
  return { spots, motion: { ...motion, ...afterBreaking(motion, { hitMS, normal }, slowed.hitMS), cushionJPerKg: slowed.cushionJPerKg } };
}
