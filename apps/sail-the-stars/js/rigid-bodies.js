import { add, cross, dot, normalize, scale, subtract } from './vectors.js';

const BOUNCE = 0.2;
const SLOWEST_BOUNCE_MS = 0.3;
export const FRICTION = 0.4;
const SOLVER_ROUNDS = 6;
const ALLOWED_OVERLAP_M = 0.01;
const PUSHED_APART_PER_STEP = 0.3;
const TRAVEL_PER_STEP_M = 0.25;
const MOST_STEPS = 240;
const LONGEST_FRAME_SECONDS = 10;
const DIRECTION_REFINEMENTS = 14;
const REFINED_DIRECTIONS = 4;
const FIRST_TURN = 0.3;
const PATCH_ROUNDS = 4;
const TINY = 1e-9;

const lengthOf = (vector) => Math.hypot(...vector);
export const inBasis = ({ up, right, forward }, [x, y, z]) => add(add(scale(up, x), scale(right, y)), scale(forward, z));
export const spinFrom = ([across, , around], axis, torque) => add(scale(torque, 1 / across), scale(axis, dot(axis, torque) * (1 / around - 1 / across)));
const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));

export function farthestAlong({ axis, halfLengthM, radiusM }, direction) {
  const along = dot(axis, direction);
  const outward = subtract(direction, scale(axis, along));
  const across = lengthOf(outward);
  return add(scale(axis, Math.sign(along) * halfLengthM), across > TINY ? scale(outward, radiusM / across) : [0, 0, 0]);
}

function reachAlong({ axis, halfLengthM, radiusM }, direction) {
  const along = dot(axis, direction);
  return halfLengthM * Math.abs(along) + radiusM * Math.sqrt(Math.max(0, 1 - along * along));
}

function betweenAxes(a, b, apart) {
  const lean = dot(a.axis, b.axis);
  const [alongA, alongB] = [dot(apart, a.axis), dot(apart, b.axis)];
  const skew = 1 - lean * lean;
  let onA = skew > TINY ? clamp((alongA - lean * alongB) / skew, a.halfLengthM) : 0;
  const onB = clamp(lean * onA - alongB, b.halfLengthM);
  onA = clamp(lean * onB + alongA, a.halfLengthM);
  return subtract(add(apart, scale(b.axis, onB)), scale(a.axis, onA));
}

function shallowestDirection(a, b, apart) {
  const gapAlong = (direction) => dot(apart, direction) - reachAlong(a, direction) - reachAlong(b, direction);
  const across = betweenAxes(a, b, apart);
  const facing = (direction) => (dot(direction, apart) < 0 ? scale(direction, -1) : direction);
  const squareTo = (axis) => subtract(across, scale(axis, dot(across, axis)));
  const candidates = [across, squareTo(a.axis), squareTo(b.axis), cross(a.axis, b.axis), a.axis, b.axis].filter((direction) => lengthOf(direction) > TINY).map((direction) => facing(normalize(direction)));
  const starts = candidates.map((direction) => ({ gapM: gapAlong(direction), direction })).sort((p, q) => q.gapM - p.gapM);
  if (starts[0].gapM > 0) return null;
  let best = starts[0];
  for (const start of starts.slice(0, REFINED_DIRECTIONS)) {
    const refined = climbed(start, { a, b, apart, gapAlong });
    if (refined.gapM > 0) return null;
    if (refined.gapM > best.gapM + TINY) best = refined;
  }
  return best;
}

function climbed(start, { a, b, apart, gapAlong }) {
  let best = start;
  let stepSize = FIRST_TURN;
  for (let k = 0; k < DIRECTION_REFINEMENTS && best.gapM <= 0; k++) {
    const uphill = subtract(apart, add(farthestAlong(a, best.direction), farthestAlong(b, best.direction)));
    const sideways = subtract(uphill, scale(best.direction, dot(uphill, best.direction)));
    const steepness = lengthOf(sideways);
    if (steepness < TINY) break;
    const direction = normalize(add(best.direction, scale(sideways, stepSize / steepness)));
    const gapM = gapAlong(direction);
    if (gapM > best.gapM) best = { gapM, direction };
    else stepSize /= 2;
  }
  return best;
}

function nearestInside({ centreM, axis, halfLengthM, radiusM }, pointM) {
  const offset = subtract(pointM, centreM);
  const along = dot(offset, axis);
  const outward = subtract(offset, scale(axis, along));
  const across = lengthOf(outward);
  return add(centreM, add(scale(axis, clamp(along, halfLengthM)), scale(outward, across > radiusM ? radiusM / across : 1)));
}

function middleOfTouch(a, b) {
  let onA = nearestInside(a, scale(add(a.centreM, b.centreM), 0.5));
  let onB = nearestInside(b, onA);
  for (let k = 0; k < PATCH_ROUNDS; k++) {
    onA = nearestInside(a, onB);
    onB = nearestInside(b, onA);
  }
  return scale(add(onA, onB), 0.5);
}

export function touchOf(a, b) {
  const apart = subtract(b.centreM, a.centreM);
  if (lengthOf(apart) > a.reachM + b.reachM) return null;
  const shallowest = shallowestDirection(a, b, apart);
  return shallowest && { direction: shallowest.direction, overlapM: -shallowest.gapM, pointM: middleOfTouch(a, b) };
}

export function solidOf(cylinders, centreM) {
  const around = cylinders.map(({ x, y, bottomZ, topZ, radiusM }) => ({ offsetM: subtract([x, y, (bottomZ + topZ) / 2], centreM), halfLengthM: (topZ - bottomZ) / 2, radiusM, reachM: Math.hypot((topZ - bottomZ) / 2, radiusM) }));
  return { cylinders: around, centreM, reachM: Math.max(...around.map(({ offsetM, reachM }) => lengthOf(offsetM) + reachM)) };
}

export const lowestReachM = ({ cylinders }, basis, up) => Math.max(...cylinders.map((cylinder) => reachAlong({ ...cylinder, axis: basis.forward }, up) - dot(inBasis(basis, cylinder.offsetM), up)));

export const centreOffsetKm = ({ centreM }, basis) => scale(inBasis(basis, centreM), 0.001);

function movingBody({ solid, basis, startM, endM, velocityMS, spin, kg, momentsKgM2, fixed }) {
  const travelM = subtract(endM, startM);
  const cylinders = solid.cylinders.map((cylinder) => ({ ...cylinder, axis: basis.forward, turnedM: inBasis(basis, cylinder.offsetM) }));
  const perKg = fixed ? 0 : 1 / kg;
  const spinFromTorque = (torque) => (fixed ? [0, 0, 0] : spinFrom(momentsKgM2, basis.forward, torque));
  return { startM, travelM, cylinders, reachM: solid.reachM, perKg, spinFrom: spinFromTorque, atM: startM, shiftM: [0, 0, 0], kickMS: [0, 0, 0], velocityMS, spin, spinKick: [0, 0, 0] };
}

const speedAt = (body, leverM) => add(add(body.velocityMS, body.kickMS), cross(add(body.spin, body.spinKick), leverM));

function pushed(body, leverM, impulse) {
  body.kickMS = add(body.kickMS, scale(impulse, body.perKg));
  body.spinKick = add(body.spinKick, body.spinFrom(cross(leverM, impulse)));
}

function placedAt(body, share, seconds) {
  body.shiftM = add(body.shiftM, scale(body.kickMS, seconds));
  body.atM = add(add(body.startM, scale(body.travelM, share)), body.shiftM);
}

function stepsFor([a, b], seconds) {
  const apart = subtract(b.startM, a.startM);
  const travel = subtract(b.travelM, a.travelM);
  const travelled = lengthOf(travel);
  const closestShare = travelled > TINY ? Math.min(1, Math.max(0, -dot(apart, travel) / travelled ** 2)) : 0;
  if (lengthOf(add(apart, scale(travel, closestShare))) > a.reachM + b.reachM) return 0;
  const swungM = (lengthOf(a.spin) * a.reachM + lengthOf(b.spin) * b.reachM) * seconds;
  return Math.min(MOST_STEPS, Math.max(1, Math.ceil((travelled + swungM) / TRAVEL_PER_STEP_M)));
}

function touchesBetween([a, b]) {
  if (lengthOf(subtract(b.atM, a.atM)) > a.reachM + b.reachM) return [];
  const placed = (body) => body.cylinders.map((cylinder) => ({ ...cylinder, centreM: add(body.atM, cylinder.turnedM) }));
  const others = placed(b);
  return placed(a).flatMap((cylinder) => others.map((other) => touchOf(cylinder, other)).filter(Boolean)).map((touch) => contactOf(a, b, touch));
}

function contactOf(a, b, { direction, overlapM, pointM }) {
  const levers = [subtract(pointM, a.atM), subtract(pointM, b.atM)];
  const givesAlong = (way) => [a, b].reduce((sum, body, k) => sum + body.perKg + dot(cross(body.spinFrom(cross(levers[k], way)), levers[k]), way), 0);
  const closingMS = -dot(subtract(speedAt(b, levers[1]), speedAt(a, levers[0])), direction);
  return { a, b, levers, direction, overlapM, givesAlong, gives: givesAlong(direction), closingMS, wantedMS: closingMS > SLOWEST_BOUNCE_MS ? BOUNCE * closingMS : 0, impulse: 0 };
}

function pushApart(contact) {
  const { a, b, levers, direction, givesAlong, gives, wantedMS } = contact;
  const passing = subtract(speedAt(b, levers[1]), speedAt(a, levers[0]));
  const along = dot(passing, direction);
  const before = contact.impulse;
  contact.impulse = Math.max(0, before + (wantedMS - along) / gives);
  const given = scale(direction, contact.impulse - before);
  pushed(b, levers[1], given);
  pushed(a, levers[0], scale(given, -1));
  const sliding = subtract(passing, scale(direction, along));
  const slidingMS = lengthOf(sliding);
  if (slidingMS < TINY || !contact.impulse) return;
  const way = scale(sliding, 1 / slidingMS);
  const rubbed = scale(way, -Math.min(slidingMS / givesAlong(way), (FRICTION * contact.impulse) / SOLVER_ROUNDS));
  pushed(b, levers[1], rubbed);
  pushed(a, levers[0], scale(rubbed, -1));
}

function easeOverlap({ a, b, direction, overlapM }) {
  const excess = overlapM - ALLOWED_OVERLAP_M;
  if (excess <= 0) return;
  const move = scale(direction, (PUSHED_APART_PER_STEP * excess) / (a.perKg + b.perKg));
  a.shiftM = subtract(a.shiftM, scale(move, a.perKg));
  b.shiftM = add(b.shiftM, scale(move, b.perKg));
}

export function collide(descriptions, seconds) {
  if (seconds <= 0 || seconds > LONGEST_FRAME_SECONDS) return null;
  const bodies = descriptions.map(movingBody);
  const pairs = bodies.flatMap((a, k) => bodies.slice(k + 1).map((b) => [a, b])).filter(([a, b]) => a.perKg + b.perKg > 0);
  const steps = Math.max(0, ...pairs.map((pair) => stepsFor(pair, seconds)));
  const hits = [];
  for (let step = 1; step <= steps; step++) {
    bodies.forEach((body) => placedAt(body, step / steps, seconds / steps));
    const contacts = pairs.flatMap(touchesBetween);
    for (let round = 0; round < SOLVER_ROUNDS; round++) contacts.forEach(pushApart);
    contacts.forEach(easeOverlap);
    for (const { a, b, levers, closingMS } of contacts) if (closingMS > 0) hits.push({ between: [bodies.indexOf(a), bodies.indexOf(b)], leversM: levers, closingMS });
  }
  return hits.length || bodies.some(({ shiftM }) => shiftM.some(Boolean)) ? { moved: bodies.map(({ shiftM, kickMS, spinKick }) => ({ shiftM, kickMS, spinKick })), hits } : null;
}
