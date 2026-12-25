import { add, cross, dot, normalize, rotateBasis, scale, subtract } from './vectors.js';
import { farthestAlong, FRICTION, inBasis, spinFrom } from './rigid-bodies.js';
import { speedLeftMS } from './part-strength.js';

const CORNER_LEANS_DEGREES = [2, 10, 25, 45, 65, 80, 88, 92, 100, 115, 135, 155, 170, 178];
const CORNERS_AROUND = 16;
const SAME_CORNER_M = 0.01;
const PATCH_SAMPLES = 13;
const PATCH_MARGIN_M = 2;
const STEP_SECONDS = 1 / 120;
const MOST_STEPS = 60;
const SOLVER_ROUNDS = 50;
const TOUCHING_WITHIN_M = 0.005;
const SUNK_ALLOWED_M = 0.005;
const RAISED_PER_STEP = 0.2;
const REST_SPEED_PER_PULL_SECONDS = 0.005;
const REST_SPEED_RANGE_MS = [1e-4, 0.05];
const REST_AFTER_SECONDS = 1;
const LEFT_GROUND_ABOVE_M = 0.5;
const ROLLING_RESISTANCE_M = 0.15;
const SHARES_HIT_FROM = 0.5;
const MADE_UP_SCRAPING_HITS_LIKE = 0.1;
const TINY = 1e-12;

export function cornersOf({ cylinders, centreM }) {
  const upright = { axis: [0, 0, 1] };
  const corners = new Map();
  for (const degrees of CORNER_LEANS_DEGREES) {
    const lean = (degrees * Math.PI) / 180;
    for (let k = 0; k < CORNERS_AROUND; k++) {
      const around = (2 * Math.PI * k) / CORNERS_AROUND;
      const direction = [Math.sin(lean) * Math.cos(around), Math.sin(lean) * Math.sin(around), -Math.cos(lean)];
      const reached = cylinders.map((cylinder) => add(cylinder.offsetM, farthestAlong({ ...cylinder, ...upright }, direction)));
      const farthest = reached.reduce((best, point) => (dot(point, direction) > dot(best, direction) ? point : best));
      const corner = add(centreM, farthest);
      corners.set(corner.map((value) => Math.round(value / SAME_CORNER_M)).join(), corner);
    }
  }
  return [...corners.values()];
}

export function groundPatch(centreKm, reachM, surfaceKmAt) {
  const up = normalize(centreKm);
  const east = normalize(cross(Math.abs(up[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], up));
  const north = cross(up, east);
  const originKm = scale(up, surfaceKmAt(centreKm));
  const halfM = reachM + PATCH_MARGIN_M;
  const spacingM = (2 * halfM) / (PATCH_SAMPLES - 1);
  const heightsM = Array.from({ length: PATCH_SAMPLES ** 2 }, (_, k) => {
    const [x, y] = [(k % PATCH_SAMPLES) * spacingM - halfM, Math.floor(k / PATCH_SAMPLES) * spacingM - halfM];
    const point = add(originKm, scale(add(scale(east, x), scale(north, y)), 0.001));
    const surface = scale(point, surfaceKmAt(point) / Math.hypot(...point));
    return 1000 * dot(subtract(surface, originKm), up);
  });
  return { originKm, up, east, north, halfM, spacingM, heightsM };
}

export function patchReaches({ originKm, up }, centreKm) {
  const apart = subtract(centreKm, originKm);
  return 1000 * Math.hypot(...subtract(apart, scale(up, dot(apart, up)))) < PATCH_MARGIN_M;
}

function groundUnder({ up, east, north, halfM, spacingM, heightsM }, pointM) {
  const cellOf = (along) => {
    const cells = Math.min(PATCH_SAMPLES - 1, Math.max(0, (along + halfM) / spacingM));
    const cell = Math.min(PATCH_SAMPLES - 2, Math.floor(cells));
    return [cell, cells - cell];
  };
  const [[column, x], [row, y]] = [cellOf(dot(pointM, east)), cellOf(dot(pointM, north))];
  const at = (across, along) => heightsM[(row + along) * PATCH_SAMPLES + column + across];
  const [near, far] = [at(0, 0) * (1 - x) + at(1, 0) * x, at(0, 1) * (1 - x) + at(1, 1) * x];
  const slopeEast = ((at(1, 0) - at(0, 0)) * (1 - y) + (at(1, 1) - at(0, 1)) * y) / spacingM;
  const slopeNorth = (far - near) / spacingM;
  const normal = normalize(subtract(up, add(scale(east, slopeEast), scale(north, slopeNorth))));
  return { normal, gapM: (dot(pointM, up) - near * (1 - y) - far * y) * dot(normal, up) };
}

const speedAt = ({ velocityMS, spin }, leverM) => add(velocityMS, cross(spin, leverM));

function pushAlong(way, leverM, { kg, momentsKgM2 }, axis) {
  const turn = cross(leverM, way);
  const spinPer = spinFrom(momentsKgM2, axis, turn);
  return { way, turn, spinPer, perKg: 1 / kg, gives: 1 / kg + dot(spinPer, turn), impulse: 0 };
}

const speedAlong = ({ velocityMS, spin }, { way, turn }) => dot(velocityMS, way) + dot(spin, turn);

function pushedBy({ velocityMS, spin }, { way, spinPer, perKg }, impulse) {
  for (let i = 0; i < 3; i++) {
    velocityMS[i] += way[i] * perKg * impulse;
    spin[i] += spinPer[i] * impulse;
  }
}

function touchesOf(body, rocket, seconds) {
  const { patch, corners, centreInModelM, cushionJPerKg = 0 } = rocket;
  const axis = body.basis.forward;
  const touches = [];
  for (const corner of corners) {
    const leverM = inBasis(body.basis, subtract(corner, centreInModelM));
    const { normal, gapM } = groundUnder(patch, add(body.centreM, leverM));
    const movingMS = speedAt(body, leverM);
    const closingMS = -dot(movingMS, normal);
    if (gapM > TOUCHING_WITHIN_M + Math.max(0, closingMS) * seconds) continue;
    const across = normalize(cross(normal, patch.north));
    const [press, rubEast, rubNorth] = [normal, across, cross(normal, across)].map((way) => pushAlong(way, leverM, rocket, axis));
    const scrapingMS = Math.hypot(...add(movingMS, scale(normal, closingMS)));
    touches.push({ corner, normal, gapM, closingMS, hittingMS: Math.hypot(speedLeftMS(Math.max(0, closingMS), cushionJPerKg), MADE_UP_SCRAPING_HITS_LIKE * scrapingMS), press, rubEast, rubNorth });
  }
  return touches;
}

function keepPressing(body, touches, { momentsKgM2 }) {
  body.spin = add(body.spin, spinFrom(momentsKgM2, body.basis.forward, body.resisted));
  for (const { corner, press, rubEast, rubNorth } of touches) {
    const last = body.lastTouches.get(corner);
    if (!last) continue;
    [press, rubEast, rubNorth].forEach((row, k) => {
      row.impulse = last[k];
      pushedBy(body, row, row.impulse);
    });
  }
}

function resistRolling(body, touches, { momentsKgM2 }) {
  const [across, , around] = momentsKgM2;
  const { forward } = body.basis;
  const turningKgM2S = add(scale(body.spin, across), scale(forward, dot(body.spin, forward) * (around - across)));
  const stopping = subtract(body.resisted, turningKgM2S);
  const most = ROLLING_RESISTANCE_M * touches.reduce((sum, { press }) => sum + press.impulse, 0);
  const asked = Math.hypot(...stopping);
  const resisted = asked > most ? scale(stopping, most / asked) : stopping;
  body.spin = add(body.spin, spinFrom(momentsKgM2, forward, subtract(resisted, body.resisted)));
  body.resisted = resisted;
}

function pressAndRub(body, { gapM, press, rubEast, rubNorth }, seconds) {
  const pressed = Math.max(0, press.impulse - (speedAlong(body, press) + Math.max(0, gapM) / seconds) / press.gives);
  pushedBy(body, press, pressed - press.impulse);
  press.impulse = pressed;
  const east = rubEast.impulse - speedAlong(body, rubEast) / rubEast.gives;
  const north = rubNorth.impulse - speedAlong(body, rubNorth) / rubNorth.gives;
  const asked = Math.hypot(east, north);
  const held = asked > FRICTION * pressed ? (FRICTION * pressed) / asked : 1;
  pushedBy(body, rubEast, east * held - rubEast.impulse);
  pushedBy(body, rubNorth, north * held - rubNorth.impulse);
  rubEast.impulse = east * held;
  rubNorth.impulse = north * held;
}

function breakingHit(touches, { strengthsMS }) {
  if (!strengthsMS || !touches.length) return null;
  const hardest = touches.reduce((worst, touch) => (touch.hittingMS > worst.hittingMS ? touch : worst));
  const sharing = touches.filter(({ hittingMS }) => hittingMS > SHARES_HIT_FROM * hardest.hittingMS).map(({ corner }) => corner);
  return hardest.hittingMS > Math.max(...sharing.map((corner) => strengthsMS.get(corner))) ? { corners: sharing, hitMS: hardest.hittingMS, normal: hardest.normal } : null;
}

export function afterBreaking({ velocityMS, spin }, { hitMS, normal }, leftMS) {
  const kept = leftMS / hitMS;
  const sinking = scale(normal, Math.min(0, dot(velocityMS, normal)));
  const sliding = subtract(velocityMS, sinking);
  const slidingMS = Math.hypot(...sliding);
  const rubbed = slidingMS > TINY ? Math.max(0, 1 - (FRICTION * (1 - kept) * Math.hypot(...velocityMS)) / slidingMS) : 0;
  return { velocityMS: add(scale(sinking, kept), scale(sliding, rubbed)), spin: scale(spin, kept) };
}

export function movedOnGround(start, rocket, { pushMS2, pullMS2 }, seconds) {
  const steps = Math.min(MOST_STEPS, Math.ceil(seconds / STEP_SECONDS));
  const stepSeconds = Math.min(STEP_SECONDS, seconds / steps);
  const body = { ...start };
  const { up } = rocket.patch;
  const kick = scale(subtract(pushMS2, scale(up, pullMS2)), stepSeconds);
  let hitMS = 0;
  let clearanceM = Infinity;
  let broke = null;
  let stepped = 0;
  for (let step = 0; step < steps; step++) {
    body.velocityMS = add(body.velocityMS, kick);
    const touches = touchesOf(body, rocket, stepSeconds);
    broke = breakingHit(touches, rocket);
    if (broke) break;
    hitMS = Math.max(hitMS, ...touches.map(({ closingMS }) => closingMS));
    keepPressing(body, touches, rocket);
    for (let round = 0; round < SOLVER_ROUNDS; round++) {
      for (const touch of touches.reverse()) pressAndRub(body, touch, stepSeconds);
      resistRolling(body, touches, rocket);
    }
    body.lastTouches = new Map(touches.map(({ corner, press, rubEast, rubNorth }) => [corner, [press, rubEast, rubNorth].map(({ impulse }) => impulse)]));
    body.centreM = add(body.centreM, scale(body.velocityMS, stepSeconds));
    const turning = Math.hypot(...body.spin);
    if (turning > TINY) body.basis = rotateBasis(body.basis, scale(body.spin, 1 / turning), turning * stepSeconds);
    const sunkM = -Math.min(0, ...touches.map(({ gapM }) => gapM)) - SUNK_ALLOWED_M;
    if (sunkM > 0) body.centreM = add(body.centreM, scale(up, RAISED_PER_STEP * sunkM));
    clearanceM = touches.length ? 0 : Infinity;
    stepped++;
  }
  if (broke) return { ...body, hitMS: broke.hitMS, broke, secondsLeft: seconds * (1 - stepped / steps), atRest: false, leftGround: false };
  if (clearanceM) clearanceM = Math.min(...rocket.corners.map((corner) => groundUnder(rocket.patch, add(body.centreM, inBasis(body.basis, subtract(corner, rocket.centreInModelM)))).gapM));
  const [slowest, fastest] = REST_SPEED_RANGE_MS;
  const still = Math.hypot(...body.velocityMS) + Math.hypot(...body.spin) * rocket.reachM < Math.min(fastest, Math.max(slowest, REST_SPEED_PER_PULL_SECONDS * pullMS2));
  body.stillSeconds = still ? start.stillSeconds + steps * stepSeconds : 0;
  return { ...body, hitMS, broke: null, secondsLeft: 0, atRest: body.stillSeconds >= REST_AFTER_SECONDS, leftGround: clearanceM > LEFT_GROUND_ABOVE_M };
}

export const startingStill = () => ({ velocityMS: [0, 0, 0], spin: [0, 0, 0], stillSeconds: 0, lastTouches: new Map(), resisted: [0, 0, 0] });

export const slides = (pushMS2, pullMS2, up) => {
  const lifted = dot(pushMS2, up);
  return Math.hypot(...subtract(pushMS2, scale(up, lifted))) > FRICTION * Math.max(0, pullMS2 - lifted);
};
