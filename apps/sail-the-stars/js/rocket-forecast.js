import { coastedState, elementsOf } from './kepler.js';
import { add, scale, subtract } from './vectors.js';

const MOST_SEGMENTS = 6;
const MOST_STEPS = 4000;
const SHORTEST_STEP_SECONDS = 1;
const MARGIN_SHARE_PER_STEP = 0.5;
const CROSSING_BISECTIONS = 40;
const LONGEST_FORECAST_SECONDS = 200 * 365.25 * 86400;
const ANCHORS_PER_ORBIT = 32;
const ANCHORS_PER_HEAVY_MOON_ORBIT = 16;
const HEAVY_MOON_SHARE = 0.01;
const LONGEST_ANCHOR_SPACING_MS = 3.65e10;
const MOST_ANCHORS = 4000;
const SPEED_SAMPLE_MS = 10000;

export const coast = (state, gm, seconds) => {
  if (!seconds) return state;
  const { position, velocity } = coastedState({ position: state.positionKm, velocity: state.velocityKmS }, gm, seconds);
  return { positionKm: position, velocityKmS: velocity };
};

export function rangeOf(state, gm) {
  if (gm <= 0) return { lowest: 0, highest: Infinity, periodSeconds: Infinity };
  const { a, e } = elementsOf({ position: state.positionKm, velocity: state.velocityKmS }, gm);
  const lowest = a * (1 - e);
  return { lowest: Number.isFinite(lowest) ? lowest : 0, highest: e < 1 && a > 0 ? a * (1 + e) : Infinity, periodSeconds: e < 1 && a > 0 ? 2 * Math.PI * Math.sqrt(a ** 3 / gm) : Infinity };
}

const mixedState = (a, b, share) => ({
  positionKm: add(scale(a.positionKm, 1 - share), scale(b.positionKm, share)),
  velocityKmS: add(scale(a.velocityKmS, 1 - share), scale(b.velocityKmS, share)),
});

export function createMotions(wells, placesAt) {
  const anchors = new Map();
  const spacings = new Map();
  const measured = (name, ms) => {
    const { parent } = wells.get(name);
    const [before, after] = [ms - SPEED_SAMPLE_MS, ms + SPEED_SAMPLE_MS].map((when) => placesAt(when, [name, parent])).map((places) => subtract(places.get(name), places.get(parent)));
    return { positionKm: scale(add(before, after), 0.5), velocityKmS: scale(subtract(after, before), 1000 / (2 * SPEED_SAMPLE_MS)) };
  };
  const periodMs = (name, ms) => rangeOf(measured(name, ms), wells.get(wells.get(name).parent).gm).periodSeconds * 1000;
  const spacingOf = (name, ms) => {
    if (!spacings.has(name)) {
      const heavyMoons = [...wells.values()].filter(({ parent, gm }) => parent === name && gm > HEAVY_MOON_SHARE * wells.get(name).gm);
      spacings.set(name, Math.min(LONGEST_ANCHOR_SPACING_MS, periodMs(name, ms) / ANCHORS_PER_ORBIT, ...heavyMoons.map(({ body }) => periodMs(body.name, ms) / ANCHORS_PER_HEAVY_MOON_ORBIT)));
    }
    return spacings.get(name);
  };
  const anchorAt = (name, index, spacingMs) => {
    const key = `${name} ${index}`;
    if (!anchors.has(key)) {
      if (anchors.size >= MOST_ANCHORS) anchors.clear();
      anchors.set(key, measured(name, index * spacingMs));
    }
    return anchors.get(key);
  };
  const stateAt = (name, ms) => {
    const spacingMs = spacingOf(name, ms);
    const index = Math.floor(ms / spacingMs);
    const { gm } = wells.get(wells.get(name).parent);
    const from = (anchor) => coast(anchorAt(name, anchor, spacingMs), gm, (ms - anchor * spacingMs) / 1000);
    return mixedState(from(index), from(index + 1), ms / spacingMs - index);
  };
  const lineage = (name) => (name ? [name, ...lineage(wells.get(name).parent)] : []);
  const upTo = (name, ancestor, ms) => {
    let positionKm = [0, 0, 0];
    let velocityKmS = [0, 0, 0];
    for (const step of lineage(name).slice(0, lineage(name).indexOf(ancestor))) {
      const own = stateAt(step, ms);
      positionKm = add(positionKm, own.positionKm);
      velocityKmS = add(velocityKmS, own.velocityKmS);
    }
    return { positionKm, velocityKmS };
  };
  const between = (from, to, ms) => {
    const ancestor = lineage(from).find((name) => lineage(to).includes(name));
    const [there, here] = [upTo(to, ancestor, ms), upTo(from, ancestor, ms)];
    return { positionKm: subtract(there.positionKm, here.positionKm), velocityKmS: subtract(there.velocityKmS, here.velocityKmS) };
  };
  return { stateAt, between };
}

function watchedChildren(wells, holderName, range, motions, ms) {
  return [...wells.values()]
    .filter(({ parent }) => parent === holderName)
    .filter((child) => {
      const orbit = rangeOf(motions.stateAt(child.body.name, ms), wells.get(holderName).gm);
      return range.highest > orbit.lowest - child.reachKm && range.lowest < orbit.highest + child.reachKm;
    });
}

function firstEvent(start, holder, children, { range, motions, fromMs, untilMs, groundKm, airKm, edgeKm }) {
  const reachKm = Math.min(holder.reachKm, edgeKm);
  const at = (seconds) => coast(start, holder.gm, seconds);
  const childFrom = (child, state, ms) => subtract(state.positionKm, motions.stateAt(child.body.name, ms).positionKm);
  const happening = (state, ms) => {
    const distance = Math.hypot(...state.positionKm);
    if (distance < groundKm) return { end: 'ground' };
    if (distance < airKm) return { end: 'air' };
    if (distance > reachKm) return { end: holder.reachKm <= edgeKm ? 'leaves' : 'edge' };
    const entered = children.find((child) => Math.hypot(...childFrom(child, state, ms)) < child.reachKm);
    return entered ? { end: 'enters', next: entered.body.name } : null;
  };
  const marginSeconds = (state, ms) => {
    const distance = Math.hypot(...state.positionKm);
    const speed = Math.hypot(...state.velocityKmS);
    const margins = [];
    if (groundKm > 0 && range.lowest < groundKm) margins.push((distance - groundKm) / speed);
    if (airKm > 0 && range.lowest < airKm) margins.push((distance - airKm) / speed);
    if (range.highest > reachKm) margins.push((reachKm - distance) / speed);
    for (const child of children) {
      const motion = motions.stateAt(child.body.name, ms);
      const closing = Math.hypot(...subtract(state.velocityKmS, motion.velocityKmS));
      margins.push((Math.hypot(...subtract(state.positionKm, motion.positionKm)) - child.reachKm) / closing);
    }
    return margins.length ? MARGIN_SHARE_PER_STEP * Math.min(...margins) : Infinity;
  };
  let seconds = 0;
  let state = start;
  const limit = (untilMs - fromMs) / 1000;
  for (let step = 0; step < MOST_STEPS && seconds < limit; step++) {
    const next = Math.min(limit, seconds + Math.max(SHORTEST_STEP_SECONDS, marginSeconds(state, fromMs + seconds * 1000)));
    const nextState = at(next);
    const event = happening(nextState, fromMs + next * 1000);
    if (!event) {
      seconds = next;
      state = nextState;
      continue;
    }
    let [before, after] = [seconds, next];
    for (let k = 0; k < CROSSING_BISECTIONS; k++) {
      const middle = (before + after) / 2;
      if (happening(at(middle), fromMs + middle * 1000)) after = middle;
      else before = middle;
    }
    const found = happening(at(after), fromMs + after * 1000);
    return { ...found, seconds: after, state: at(after) };
  }
  const bound = rangeOf(start, holder.gm).periodSeconds <= limit + SHORTEST_STEP_SECONDS;
  return { end: seconds < limit ? 'unfinished' : bound ? 'orbit' : 'horizon', seconds, state };
}

export function forecastPath(state, { wells, motions, fromMs, atLeastMs = fromMs, groundKm, airKm = () => 0, edgeKm, onlyTo = null }) {
  const met = new Map();
  const segments = [];
  let current = { holder: state.holder, positionKm: state.positionKm, velocityKmS: state.velocityKmS };
  let ms = fromMs;
  const lastMs = fromMs + LONGEST_FORECAST_SECONDS * 1000;
  while (segments.length < MOST_SEGMENTS) {
    const holder = wells.get(current.holder);
    const range = rangeOf(current, holder.gm);
    const untilMs = Math.min(lastMs, Math.max(atLeastMs, ms + range.periodSeconds * 1000));
    const children = watchedChildren(wells, current.holder, range, motions, ms);
    const ground = segments.length ? groundKm(holder.body) : Math.min(groundKm(holder.body), Math.hypot(...current.positionKm));
    const air = segments.length ? airKm(holder.body) : Math.min(airKm(holder.body), Math.hypot(...current.positionKm));
    const event = firstEvent(current, holder, children, { range, motions, fromMs: ms, untilMs, groundKm: ground, airKm: air, edgeKm });
    const toMs = ms + event.seconds * 1000;
    segments.push({ holder: current.holder, fromMs: ms, toMs, start: current, finish: event.state, end: event.end, next: event.next ?? holder.parent, met: met.get(current.holder) ?? null, gm: holder.gm, groundKm: ground, wholeTurn: event.end === 'orbit' && Number.isFinite(range.periodSeconds) });
    if (event.end === 'enters') {
      const motion = motions.stateAt(event.next, toMs);
      met.set(event.next, { parent: current.holder, offsetKm: motion.positionKm });
      current = { holder: event.next, positionKm: subtract(event.state.positionKm, motion.positionKm), velocityKmS: subtract(event.state.velocityKmS, motion.velocityKmS) };
    } else if (event.end === 'leaves') {
      const motion = motions.stateAt(current.holder, toMs);
      current = { holder: holder.parent, positionKm: add(event.state.positionKm, motion.positionKm), velocityKmS: add(event.state.velocityKmS, motion.velocityKmS) };
    } else break;
    ms = toMs;
    if (current.holder === onlyTo) {
      segments.push({ holder: onlyTo, fromMs: ms, toMs: ms, start: current, finish: current, end: 'reached', gm: wells.get(onlyTo).gm });
      break;
    }
  }
  return segments;
}
