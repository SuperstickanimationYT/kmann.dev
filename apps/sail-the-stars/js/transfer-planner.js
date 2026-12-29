import { lambert } from './lambert.js';
import { burnAxes, closestApproach, secondsToApsis } from './rocket-burn.js';
import { coast, forecastPath, rangeOf } from './rocket-forecast.js';
import { add, cross, dot, normalize, rotateAbout, scale, subtract } from './vectors.js';

const DAY_MS = 86400000;
const SOONEST_BURN_MS = 5 * 60000;
const MOST_ORBITS_WAITED = 5;
const LONGEST_WAIT_FOR_TILT_MS = 730 * DAY_MS;
const DEPARTURES = 40;
const FLIGHTS = 22;
const FLIGHT_RANGE = [0.25, 1.35];
const TURNS_ON_ORBIT = 24;
const FINE_TURNS_ON_ORBIT = 24;
const NARROWINGS = 14;
const GOLDEN_SHARE = (Math.sqrt(5) - 1) / 2;
const SLIDES = 70;
const WORTH_REFINING = 1.15;
const MOST_REFINED = 5;
const GOOD_ENOUGH_SHARE = 1.05;
const GOOD_ENOUGH_KMS = 0.01;
const AIM_ABOVE_AIR = 1.01;
const AIM_ABOVE_GROUND = 1.05;
const AIM_SHARE_OF_REACH = 0.5;
const AIM_TOLERANCE = 0.002;
const ALREADY_THERE_RADII = 3;
const NEWTON_STEPS = 12;
const LARGEST_NUDGE_KMS = 1e-6;
const NUDGE_SHARE_OF_PASS = 0.02;
const AIM_HIT_KM = 1;
const PASS_STEPS = 12;
const LONGEST_PASS_CHANGE_KMS = 0.02;
const RETURN_CLIMBS = [-0.4, -0.2, 0, 0.2, 0.4];
const RETURN_TILTS = 8;
const CORRECTION_NEAR_SHARE = 0.3;

const lengthOf = (vector) => Math.hypot(...vector);
const evenly = (count, from, to) => Array.from({ length: count }, (_, k) => from + ((to - from) * k) / (count - 1));
export const lineage = (wells, name) => (name ? [name, ...lineage(wells, wells.get(name).parent)] : []);

export function nextStop(wells, holder, target) {
  const upFromTarget = lineage(wells, target);
  const { parent } = wells.get(holder);
  if (upFromTarget.includes(holder)) return { way: 'inward', stop: upFromTarget[upFromTarget.indexOf(holder) - 1] };
  if (upFromTarget.includes(parent) && parent !== target) return { way: 'across', stop: upFromTarget[upFromTarget.indexOf(parent) - 1] };
  return { way: 'outward', stop: parent };
}

export function aimedDistanceKm(well, airTopKm) {
  const { radiusKm } = well.body;
  const wanted = airTopKm > 0 ? airTopKm * AIM_ABOVE_AIR : radiusKm * AIM_ABOVE_GROUND;
  return Math.min(wanted, radiusKm + AIM_SHARE_OF_REACH * (well.reachKm - radiusKm));
}

const catchingKmS = (speedKmS, gm, distanceKm) => Math.sqrt(speedKmS ** 2 + (2 * gm) / distanceKm) - Math.sqrt((2 * gm) / distanceKm);

function escapeVelocityKmS(positionKm, leavingKmS, gm, lowestKm) {
  const distance = lengthOf(positionKm);
  const speed = lengthOf(leavingKmS);
  const outward = scale(positionKm, 1 / distance);
  const leaving = scale(leavingKmS, 1 / speed);
  const share = Math.sqrt(1 + (4 * gm) / (distance * speed * speed * Math.max(1e-9, 1 + dot(outward, leaving))));
  const velocity = add(scale(leaving, ((share + 1) * speed) / 2), scale(outward, ((share - 1) * speed) / 2));
  if (dot(velocity, positionKm) < 0 && rangeOf({ positionKm, velocityKmS: velocity }, gm).lowest < lowestKm) return null;
  return velocity;
}

function narrowed(costAt, low, high) {
  let [from, to] = [low, high];
  for (let k = 0; k < NARROWINGS; k++) {
    const early = to - GOLDEN_SHARE * (to - from);
    const late = from + GOLDEN_SHARE * (to - from);
    if (costAt(early) < costAt(late)) to = late;
    else from = early;
  }
  return (from + to) / 2;
}

function slideDown(costAt, start, sizes) {
  const corner = (values) => ({ values, cost: costAt(values) });
  const corners = [corner(start), ...sizes.map((size, axis) => corner(start.map((value, k) => (k === axis ? value + size : value))))];
  for (let step = 0; step < SLIDES; step++) {
    corners.sort((a, b) => a.cost - b.cost);
    const worst = corners.at(-1);
    const middle = start.map((_, axis) => corners.slice(0, -1).reduce((sum, { values }) => sum + values[axis], 0) / start.length);
    const along = (share) => corner(middle.map((value, axis) => value + share * (worst.values[axis] - value)));
    const mirrored = along(-1);
    if (mirrored.cost < corners[0].cost) {
      const farther = along(-2);
      corners[corners.length - 1] = farther.cost < mirrored.cost ? farther : mirrored;
    } else if (mirrored.cost < corners.at(-2).cost) corners[corners.length - 1] = mirrored;
    else {
      const nearer = along(0.5);
      if (nearer.cost < worst.cost) corners[corners.length - 1] = nearer;
      else for (let k = 1; k < corners.length; k++) corners[k] = corner(corners[k].values.map((value, axis) => (value + corners[0].values[axis]) / 2));
    }
  }
  return corners.sort((a, b) => a.cost - b.cost)[0];
}

function solved3(rows, wanted) {
  const [a, b, c] = [0, 1, 2].map((k) => rows.map((row) => row[k]));
  const size = dot(a, cross(b, c));
  return size ? [dot(wanted, cross(b, c)) / size, dot(a, cross(wanted, c)) / size, dot(a, cross(b, wanted)) / size] : null;
}

const nudged = (velocity, axis, nudgeKmS) => velocity.map((value, k) => (k === axis ? value + nudgeKmS : value));

function velocityThrough(missAt, guess, nudgeKmS) {
  let velocity = guess;
  let miss = missAt(velocity);
  for (let step = 0; miss && step < NEWTON_STEPS && lengthOf(miss) > AIM_HIT_KM; step++) {
    const columns = [0, 1, 2].map((axis) => missAt(nudged(velocity, axis, nudgeKmS)));
    if (columns.some((column) => !column)) return null;
    const rows = [0, 1, 2].map((k) => columns.map((column) => (column[k] - miss[k]) / nudgeKmS));
    const change = solved3(rows, miss);
    if (!change) return null;
    let share = 1;
    let next = null;
    for (; share > 1e-3; share /= 2) {
      const tried = subtract(velocity, scale(change, share));
      const triedMiss = missAt(tried);
      if (triedMiss && lengthOf(triedMiss) < lengthOf(miss)) {
        next = { velocity: tried, miss: triedMiss };
        break;
      }
    }
    if (!next) break;
    ({ velocity, miss } = next);
  }
  return miss ? velocity : null;
}

function velocityPassing(lowestAt, guess, wantedKm, nudgeKmS) {
  let velocity = guess;
  for (let step = 0; step < PASS_STEPS; step++) {
    const lowest = lowestAt(velocity);
    if (lowest === null) return null;
    if (Math.abs(lowest - wantedKm) < AIM_TOLERANCE * wantedKm) return velocity;
    const slope = [0, 1, 2].map((axis) => ((lowestAt(nudged(velocity, axis, nudgeKmS)) ?? lowest) - lowest) / nudgeKmS);
    const steepness = dot(slope, slope);
    if (!steepness) return null;
    const change = scale(slope, (wantedKm - lowest) / steepness);
    velocity = add(velocity, scale(change, Math.min(1, LONGEST_PASS_CHANGE_KMS / lengthOf(change))));
  }
  return null;
}

function velocityAimed(arrivalAt, guess, { passKm, stopWell }, side, nudgeKmS) {
  const missOf = (arrival) => {
    const { positionKm, velocityKmS } = arrival.start;
    const speed = lengthOf(velocityKmS);
    const farSpeed = Math.sqrt(Math.max(0, speed ** 2 - (2 * stopWell.gm) / lengthOf(positionKm)));
    if (!farSpeed) return null;
    const along = scale(velocityKmS, 1 / speed);
    const passingKm = scale(subtract(positionKm, scale(along, dot(positionKm, along))), speed / farSpeed);
    return subtract(passingKm, scale(side, passKm * Math.sqrt(1 + (2 * stopWell.gm) / (passKm * farSpeed ** 2))));
  };
  let velocity = guess;
  let axes = null;
  const missAt = (tried) => {
    const arrival = arrivalAt(tried);
    const miss = arrival && missOf(arrival);
    return miss && axes.map((axis) => dot(miss, axis));
  };
  for (let step = 0; step < PASS_STEPS; step++) {
    const arrival = arrivalAt(velocity);
    if (!arrival) return null;
    if (Math.abs(arrival.lowestKm - passKm) < AIM_TOLERANCE * passKm) return velocity;
    const forward = normalize(arrival.start.velocityKmS);
    const up = normalize(cross(forward, side));
    axes = [cross(up, forward), up];
    const miss = missAt(velocity);
    const moved = [0, 1, 2].map((axis) => missAt(nudged(velocity, axis, nudgeKmS)));
    if (!miss || moved.some((value) => !value)) return null;
    const rows = [0, 1].map((k) => moved.map((value) => (value[k] - miss[k]) / nudgeKmS));
    const change = solved3([...rows, cross(...rows.map(normalize))], [...miss, 0]);
    if (!change) return null;
    velocity = subtract(velocity, change);
  }
  return null;
}

function createSearch(leg, { way, stop }, { wells, motions, airKm }) {
  const holder = wells.get(leg.holder);
  const centre = way === 'inward' ? holder : wells.get(holder.parent);
  const stopWell = wells.get(stop);
  const passKm = aimedDistanceKm(stopWell, airKm(stopWell.body));
  const holderAirKm = airKm(holder.body);
  const lowestLeavingKm = Math.min(rangeOf(leg.start, leg.gm).lowest, Math.max(holder.body.radiusKm, holderAirKm));
  const orbitMs = rangeOf(leg.start, leg.gm).periodSeconds * 1000;
  const rocketAt = (ms) => coast(leg.start, leg.gm, (ms - leg.fromMs) / 1000);
  const turnMs = Math.min(orbitMs, leg.untilMs - leg.fromMs);
  const onOrbit = evenly(TURNS_ON_ORBIT, leg.fromMs, leg.fromMs + turnMs).map((ms) => ({ ms, ...rocketAt(ms) }));

  function escapeFrom({ positionKm, velocityKmS }, leavingKmS) {
    const wanted = escapeVelocityKmS(positionKm, leavingKmS, holder.gm, lowestLeavingKm);
    return wanted ? { costKmS: lengthOf(subtract(wanted, velocityKmS)), velocityKmS: wanted } : { costKmS: Infinity };
  }

  const roughEscapeKmS = (leavingKmS) => onOrbit.reduce((least, spot) => Math.min(least, escapeFrom(spot, leavingKmS).costKmS), Infinity);

  function bestEscape(aroundMs, leavingKmS) {
    const from = Math.max(leg.fromMs, Math.min(aroundMs, leg.untilMs - turnMs));
    const costAt = (ms) => escapeFrom(rocketAt(ms), leavingKmS).costKmS;
    const stepMs = turnMs / FINE_TURNS_ON_ORBIT;
    const spots = Array.from({ length: FINE_TURNS_ON_ORBIT + 1 }, (_, k) => from + k * stepMs);
    const costs = spots.map(costAt);
    const nearest = spots[costs.indexOf(Math.min(...costs))];
    const ms = narrowed(costAt, Math.max(leg.fromMs, nearest - stepMs), Math.min(leg.untilMs, nearest + stepMs));
    return { ms, ...escapeFrom(rocketAt(ms), leavingKmS) };
  }

  const priceOf = (burnKmS, arriveKmS) => burnKmS + catchingKmS(arriveKmS, stopWell.gm, passKm);
  const beyondAt = (ms) => motions.stateAt(leg.holder, ms);
  return { leg, way, stop, holder, centre, stopWell, passKm, orbitMs, rocketAt, escapeFrom, roughEscapeKmS, bestEscape, priceOf, beyondAt, motions };
}

function windowOf(orbitMs, stopMs, { fromMs, untilMs }, tiltMatters) {
  const meetingMs = Math.min(1 / Math.abs(1 / orbitMs - 1 / stopMs), MOST_ORBITS_WAITED * Math.min(orbitMs, stopMs));
  const tiltMs = tiltMatters ? Math.min(stopMs / 2, LONGEST_WAIT_FOR_TILT_MS) : 0;
  return { fromMs, toMs: Math.max(fromMs + 1000, Math.min(untilMs, fromMs + Math.max(meetingMs, tiltMs))) };
}

const halfwayRoundMs = (from, to, gm) => Math.PI * Math.sqrt(((from + to) / 2) ** 3 / gm) * 1000;

function* mapSlowly(values, work) {
  const worked = [];
  for (const value of values) {
    worked.push(work(value));
    yield;
  }
  return worked;
}

const arrivalOf = ({ arriveMs, departMs }) => arriveMs ?? departMs;

function* cheapestSoon(columns, refine) {
  const rough = Math.min(...columns.map(({ price }) => price));
  if (!Number.isFinite(rough)) return [];
  const refined = [];
  const refinedAt = (column) => (column.refined ??= refine(column));
  const keep = (column) => {
    const found = refinedAt(column);
    if (!refined.includes(found)) refined.push(found);
  };
  keep(columns.find(({ price }) => price === rough));
  for (const column of columns.filter(({ price }) => price < rough * WORTH_REFINING + GOOD_ENOUGH_KMS).slice(0, MOST_REFINED)) {
    yield;
    keep(column);
  }
  const least = Math.min(...refined.map(({ price }) => price));
  const worthIt = ({ price }) => price <= least * GOOD_ENOUGH_SHARE + GOOD_ENOUGH_KMS;
  return [...refined.filter(worthIt).sort((a, b) => arrivalOf(a) - arrivalOf(b)), ...refined.filter((found) => !worthIt(found)).sort((a, b) => a.price - b.price)];
}

function* acrossTransfers(search) {
  const { leg, stop, centre, motions, beyondAt, roughEscapeKmS, bestEscape, priceOf } = search;
  const here = beyondAt(leg.fromMs);
  const there = motions.stateAt(stop, leg.fromMs);
  const pole = normalize(cross(here.positionKm, here.velocityKmS));
  const [hereMs, thereMs] = [here, there].map((state) => rangeOf(state, centre.gm).periodSeconds * 1000);
  const window = windowOf(hereMs, thereMs, leg, false);
  const [hereKm, thereKm] = [here, there].map((state) => rangeOf(state, centre.gm)).map(({ lowest, highest }) => (lowest + highest) / 2);
  const flightMs = halfwayRoundMs(hereKm, thereKm, centre.gm);
  const flights = evenly(FLIGHTS, ...FLIGHT_RANGE.map((share) => share * flightMs));
  const legTo = (departMs, arriveMs, from = beyondAt(departMs)) => {
    const to = motions.stateAt(stop, arriveMs);
    const path = lambert(from.positionKm, to.positionKm, (arriveMs - departMs) / 1000, centre.gm, pole);
    return path && { leavingKmS: subtract(path.departKmS, from.velocityKmS), arrivingKmS: subtract(path.arriveKmS, to.velocityKmS) };
  };
  const columns = yield* mapSlowly(evenly(DEPARTURES, window.fromMs, window.toMs), (departMs) => {
    const from = beyondAt(departMs);
    return flights.reduce((best, flight) => {
      const path = legTo(departMs, departMs + flight, from);
      const price = path ? priceOf(roughEscapeKmS(path.leavingKmS), lengthOf(path.arrivingKmS)) : Infinity;
      return price < best.price ? { departMs, flight, price } : best;
    }, { departMs, flight: flightMs, price: Infinity });
  });
  const transferAt = ([departMs, flight]) => {
    if (departMs < leg.fromMs || departMs > leg.untilMs || flight < flights[0] || flight > flights.at(-1)) return null;
    const path = legTo(departMs, departMs + flight);
    if (!path) return null;
    const escape = bestEscape(departMs, path.leavingKmS);
    return { departMs: escape.ms, arriveMs: departMs + flight, velocityKmS: escape.velocityKmS, arrivingKmS: path.arrivingKmS, price: priceOf(escape.costKmS, lengthOf(path.arrivingKmS)) };
  };
  return yield* cheapestSoon(columns, ({ departMs, flight, price }) => {
    const sizes = [(window.toMs - window.fromMs) / DEPARTURES / 2, flightMs / FLIGHTS];
    const found = slideDown((values) => transferAt(values)?.price ?? Infinity, [departMs, flight], sizes);
    return transferAt(found.values) ?? { departMs, price: Math.max(price, 1e6) };
  });
}

function* inwardTransfers(search, approach) {
  const { leg, stop, holder, motions, rocketAt, orbitMs, priceOf } = search;
  const there = motions.stateAt(stop, leg.fromMs);
  const here = leg.start;
  const pole = normalize(cross(here.positionKm, here.velocityKmS));
  const range = rangeOf(here, leg.gm);
  const thereRange = rangeOf(there, leg.gm);
  const wholeOrbit = Number.isFinite(orbitMs);
  const window = wholeOrbit ? windowOf(orbitMs, thereRange.periodSeconds * 1000, leg, true) : { fromMs: leg.fromMs, toMs: leg.untilMs };
  const hereKm = wholeOrbit ? (range.lowest + range.highest) / 2 : lengthOf(here.positionKm);
  const flightMs = halfwayRoundMs(hereKm, (thereRange.lowest + thereRange.highest) / 2, holder.gm);
  const flights = evenly(FLIGHTS, ...FLIGHT_RANGE.map((share) => share * flightMs));
  const orbitsInWindow = (window.toMs - window.fromMs) / orbitMs;
  const turning = orbitsInWindow > DEPARTURES / TURNS_ON_ORBIT;
  const turnStepMs = Math.min(orbitMs, window.toMs - window.fromMs) / TURNS_ON_ORBIT;
  const transferAt = ([departMs, flight], from = rocketAt(departMs), to = motions.stateAt(stop, departMs + flight)) => {
    if (departMs < leg.fromMs || departMs > leg.untilMs || flight <= 0) return null;
    const path = lambert(from.positionKm, to.positionKm, flight / 1000, holder.gm, pole);
    if (!path) return null;
    const arrivingKmS = subtract(path.arriveKmS, to.velocityKmS);
    const price = priceOf(lengthOf(subtract(path.departKmS, from.velocityKmS)), lengthOf(arrivingKmS));
    return { departMs, arriveMs: departMs + flight, velocityKmS: path.departKmS, arrivingKmS, price };
  };
  const departuresFrom = (ms) => (turning ? Array.from({ length: TURNS_ON_ORBIT }, (_, k) => ms + k * turnStepMs) : [ms]).map((departMs) => ({ departMs, from: rocketAt(departMs) }));
  const columns = yield* mapSlowly(evenly(turning ? DEPARTURES : DEPARTURES * 2, window.fromMs, window.toMs), (firstMs) => {
    const departures = departuresFrom(firstMs);
    return flights.reduce((best, flight) => {
      const to = turning && orbitMs < flight / 100 ? motions.stateAt(stop, firstMs + flight) : undefined;
      return departures.reduce((least, { departMs, from }) => {
        const price = transferAt([departMs, flight], from, to)?.price ?? Infinity;
        return price < least.price ? { departMs, flight, price } : least;
      }, best);
    }, { departMs: firstMs, flight: flightMs, price: Infinity });
  });
  if (approach && approach.ms > leg.fromMs) {
    const flight = approach.ms - leg.fromMs;
    columns.unshift({ departMs: leg.fromMs, flight, price: transferAt([leg.fromMs, flight])?.price ?? Infinity });
  }
  const stepMs = turning ? turnStepMs : (window.toMs - window.fromMs) / DEPARTURES / 2;
  return yield* cheapestSoon(columns, ({ departMs, flight, price }) => {
    const found = slideDown((values) => transferAt(values)?.price ?? Infinity, [departMs, flight], [stepMs, Math.min(flight / 4, flightMs / FLIGHTS)]);
    return transferAt(found.values) ?? { departMs, price: Math.max(price, 1e6) };
  });
}

function returnVelocityKmS(home, climbKmS, tilt, gm, passKm) {
  const distance = lengthOf(home.positionKm);
  const outward = scale(home.positionKm, 1 / distance);
  const around = normalize(subtract(home.velocityKmS, scale(outward, dot(home.velocityKmS, outward))));
  const acrossSquared = ((2 * gm) / passKm - (2 * gm) / distance + climbKmS ** 2) / ((distance / passKm) ** 2 - 1);
  return add(scale(outward, climbKmS), scale(rotateAbout(around, outward, tilt), Math.sqrt(Math.max(0, acrossSquared))));
}

function* outwardTransfers(search) {
  const { leg, centre, passKm, rocketAt, beyondAt, escapeFrom, roughEscapeKmS, bestEscape } = search;
  const home = beyondAt(leg.fromMs);
  const homeOrbitMs = rangeOf(home, centre.gm).periodSeconds * 1000;
  const speed = lengthOf(home.velocityKmS);
  const toMs = Math.min(leg.untilMs, leg.fromMs + Math.min(homeOrbitMs / 2, LONGEST_WAIT_FOR_TILT_MS));
  const leavingAt = (home, climb, tilt) => subtract(returnVelocityKmS(home, climb * speed, tilt, centre.gm, passKm), home.velocityKmS);
  const tilts = Array.from({ length: RETURN_TILTS }, (_, k) => (2 * Math.PI * k) / RETURN_TILTS);
  const columns = yield* mapSlowly(evenly(DEPARTURES, leg.fromMs, toMs), (departMs) => {
    const homeThen = beyondAt(departMs);
    return RETURN_CLIMBS.flatMap((climb) => tilts.map((tilt) => ({ departMs, climb, tilt, price: roughEscapeKmS(leavingAt(homeThen, climb, tilt)) }))).reduce((best, tried) => (tried.price < best.price ? tried : best));
  });
  const transferAt = ([departMs, climb, tilt]) => {
    if (departMs < leg.fromMs || departMs > leg.untilMs) return null;
    const escape = bestEscape(departMs, leavingAt(beyondAt(departMs), climb, tilt));
    const settled = escapeFrom(rocketAt(escape.ms), leavingAt(beyondAt(escape.ms), climb, tilt));
    return { departMs: escape.ms, velocityKmS: settled.velocityKmS, price: settled.costKmS };
  };
  return yield* cheapestSoon(columns, ({ departMs, climb, tilt, price }) => {
    const found = slideDown((values) => transferAt(values)?.price ?? Infinity, [departMs, climb, tilt], [(toMs - leg.fromMs) / DEPARTURES, 0.1, Math.PI / RETURN_TILTS]);
    return transferAt(found.values) ?? { departMs, price: Math.max(price, 1e6) };
  });
}

function secondsToReach(state, gm, reachKm) {
  let [near, far] = [0, reachKm / lengthOf(state.velocityKmS)];
  const outside = (seconds) => lengthOf(coast(state, gm, seconds).positionKm) > reachKm;
  if (rangeOf(state, gm).highest <= reachKm) return null;
  for (let k = 0; k < 60 && !outside(far); k++) [near, far] = [far, far * 2];
  for (let k = 0; k < 50; k++) {
    const middle = (near + far) / 2;
    if (outside(middle)) far = middle;
    else near = middle;
  }
  return far;
}

const sideOf = (arrivingKmS, north) => {
  const side = cross(arrivingKmS, north);
  return normalize(lengthOf(side) > 1e-9 * lengthOf(arrivingKmS) ? side : cross(arrivingKmS, [1, 0, 0]));
};

function aimKm({ stopWell, passKm }, arrivingKmS) {
  const speed = lengthOf(arrivingKmS);
  return scale(sideOf(arrivingKmS, stopWell.body.north ?? [0, 0, 1]), passKm * Math.sqrt(1 + (2 * stopWell.gm) / (passKm * speed * speed)));
}

const nudgeFor = ({ passKm }, { departMs, arriveMs }) => Math.min(LARGEST_NUDGE_KMS, arriveMs ? (NUDGE_SHARE_OF_PASS * passKm * 1000) / (arriveMs - departMs) : Infinity);

function steered(search, transfer) {
  const { leg, way, stop, holder, centre, motions, rocketAt, beyondAt } = search;
  if (!transfer.velocityKmS) return null;
  if (way === 'outward') return transfer.velocityKmS;
  const { positionKm } = rocketAt(transfer.departMs);
  const spotKm = add(motions.stateAt(stop, transfer.arriveMs).positionKm, aimKm(search, transfer.arrivingKmS));
  const missAt = (velocityKmS) => {
    const start = { positionKm, velocityKmS };
    if (way === 'inward') return subtract(coast(start, leg.gm, (transfer.arriveMs - transfer.departMs) / 1000).positionKm, spotKm);
    const seconds = secondsToReach(start, holder.gm, holder.reachKm);
    if (seconds === null) return null;
    const outMs = transfer.departMs + seconds * 1000;
    const [edge, home] = [coast(start, holder.gm, seconds), beyondAt(outMs)];
    const outside = { positionKm: add(edge.positionKm, home.positionKm), velocityKmS: add(edge.velocityKmS, home.velocityKmS) };
    return subtract(coast(outside, centre.gm, (transfer.arriveMs - outMs) / 1000).positionKm, spotKm);
  };
  return velocityThrough(missAt, transfer.velocityKmS, nudgeFor(search, transfer));
}

function arrivalOn(segments, stop, first = 1) {
  const index = segments.findIndex(({ holder }, k) => k >= first && holder === stop);
  if (index < 0) return null;
  const { fromMs, start, gm } = segments[index];
  return { ms: fromMs + (secondsToApsis(start, gm, 'lowest') ?? 0) * 1000, start, lowestKm: rangeOf(start, gm).lowest };
}

function finished(search, transfer, options) {
  const { leg, way, stop, stopWell, passKm, rocketAt } = search;
  const guess = steered(search, transfer);
  if (!guess) return null;
  const node = rocketAt(transfer.departMs);
  const pathAfter = (velocityKmS) => forecastPath({ holder: leg.holder, positionKm: node.positionKm, velocityKmS }, { ...options, fromMs: transfer.departMs, onlyTo: stop });
  const arrivalAt = (velocityKmS) => arrivalOn(pathAfter(velocityKmS), stop);
  const nudgeKmS = nudgeFor(search, transfer);
  const aimed = way === 'outward' ? null : velocityAimed(arrivalAt, guess, search, sideOf(transfer.arrivingKmS, stopWell.body.north ?? [0, 0, 1]), nudgeKmS);
  const velocityKmS = aimed ?? velocityPassing((velocity) => arrivalAt(velocity)?.lowestKm ?? null, guess, passKm, nudgeKmS);
  if (!velocityKmS) return null;
  const arrival = arrivalAt(velocityKmS);
  const axes = burnAxes(node);
  const kick = subtract(velocityKmS, node.velocityKmS);
  return {
    ms: transfer.departMs,
    dvKmS: [axes.prograde, axes.normal, axes.radial].map((axis) => dot(kick, axis)),
    holder: leg.holder,
    spotKm: node.positionKm,
    heightKm: lengthOf(node.positionKm) - options.wells.get(leg.holder).body.radiusKm,
    stop,
    arriveMs: arrival.ms,
    passKm: arrival.lowestKm,
  };
}

function legToBurnOn(segments, target, wells, soonestMs) {
  const [first, second] = segments;
  const stop = nextStop(wells, first.holder, target);
  const onward = first.end === 'leaves' && stop.way === 'across' && second;
  const chosen = onward ? second : first;
  const endless = chosen.end === 'orbit' || chosen.end === 'horizon';
  const fromMs = Math.max(chosen.fromMs, soonestMs) + (onward ? 1000 : 0);
  const untilMs = endless ? Infinity : chosen.toMs - 1000;
  const start = coast(chosen.start, chosen.gm, (fromMs - chosen.fromMs) / 1000);
  return { holder: chosen.holder, gm: chosen.gm, start, fromMs, untilMs, end: chosen.end, stop: onward ? nextStop(wells, second.holder, target) : stop };
}

function nearbyPass(segments, { holder }, stop, motions) {
  const pass = closestApproach(segments.filter((segment) => segment.holder === holder), stop, motions);
  return pass && pass.apartKm < CORRECTION_NEAR_SHARE * lengthOf(motions.stateAt(stop, pass.ms).positionKm) ? pass : null;
}

const TRANSFERS = { inward: inwardTransfers, across: acrossTransfers, outward: outwardTransfers };

export function* planTransfer({ segments, target, fromMs, ...options }) {
  const { wells, airKm } = options;
  const { stop: route, end, ...leg } = legToBurnOn(segments, target, wells, fromMs + SOONEST_BURN_MS);
  const there = arrivalOn(segments, route.stop);
  const safeKm = Math.max(wells.get(route.stop).body.radiusKm, airKm(wells.get(route.stop).body));
  if (there && there.lowestKm > safeKm && there.lowestKm < Math.max(ALREADY_THERE_RADII * safeKm, wells.get(route.stop).reachKm / 4)) return { problem: 'already going', stop: route.stop, arriveMs: there.ms, passKm: there.lowestKm };
  if (end === 'ground' || end === 'air') return { problem: 'no orbit', holder: leg.holder };
  if (leg.untilMs <= leg.fromMs) return { problem: 'too late', holder: leg.holder };
  const search = createSearch(leg, route, options);
  for (const transfer of yield* TRANSFERS[route.way](search, route.way === 'inward' ? nearbyPass(segments, leg, route.stop, options.motions) : null)) {
    yield;
    const plan = finished(search, transfer, options);
    if (plan) return { plan };
  }
  return { problem: 'not found', stop: route.stop };
}
