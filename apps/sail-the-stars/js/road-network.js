import { CITY_CELLS, cityDirection, cityPlaceOf, levelsAt } from './city-plan.js';
import { passesSite, siteRoadLinks } from './launch-site.js';
import { riversNear } from './rivers.js';
import { ANCHOR_METRES, groundHeightMetres, lattice } from './terrain.js';
import { add, cross, dot, normalize, scale, subtract } from './vectors.js';

export const ROAD_STEP_METRES = 20;
export const STEPS_PER_SPAN = 64;
export const ROAD_TEXTURE_WIDTH = 1024;
export const VIADUCT_FROM_METRES = 7;
export const EMBANKMENT_RUN = 1.7;
export const ROAD_KINDS = {
  motorway: { halfWidth: 12, steepest: 0.055, comfortable: 0.05, easings: 5 },
  road: { halfWidth: 5, steepest: 0.08, comfortable: 0.035, easings: 1 },
};
const TOWN_CELLS = 10;
const TOWN_SAMPLES = 6;
const SMALLEST_TOWN_LEVEL = 0.1;
const MOTORWAY_FROM_LEVEL = 0.5;
const LONGEST_LINK_METRES = 48000;
const SHORTEST_LINK_METRES = 2500;
const ROUTE_CELLS_ALONG = 80;
const SMALLEST_ROUTE_CELL_METRES = 250;
const ROUTE_MARGIN_ALONG = 0.12;
const ROUTE_MARGIN_ASIDE = 0.3;
const ROUTE_FOOTPRINT_SHARE = 0.3;
const WATER_COST = 14;
const COSTLIEST_SLOPE = 30;
const WHIM = 0.5;
const WHIM_CELLS = 5;
const WHIM_SALT = 7100;
const LONGEST_BRIDGE_METRES = 3000;
const SPLINE_SAMPLES = 24;
const SURFACE_FOOTPRINT_METRES = 4;
const RAISED_METRES = 0.35;
const BRIDGE_CLEARANCE_METRES = 7;
const LEVELLED_STEPS = 5;
const TEST_SQUARE_METRES = 64;
const TEST_SQUARES_ACROSS = 1e6;
const NEIGHBOURS = [[1, 0], [0, 1], [1, 1], [1, -1], [2, 1], [1, 2], [2, -1], [1, -2]].flatMap(([x, y]) => [[x, y], [-x, -y]]);

const clamped = (value, low, high) => Math.min(high, Math.max(low, value));

function placeAt(radiusMetres, up) {
  const surface = scale(up, radiusMetres);
  const anchor = surface.map((value) => Math.floor(value / ANCHOR_METRES));
  return { anchor, offset: surface.map((value, axis) => value - anchor[axis] * ANCHOR_METRES) };
}

export function groundAt(ground, radiusMetres, up, footprint, near) {
  const { anchor, offset } = placeAt(radiusMetres, up);
  return groundHeightMetres(ground, up, anchor, offset, footprint, near);
}

function townIn(lights, face, cx, cy) {
  let town = null;
  for (let j = 0; j < TOWN_SAMPLES; j++) {
    for (let i = 0; i < TOWN_SAMPLES; i++) {
      const up = cityDirection(face, (cx + (i + 0.5) / TOWN_SAMPLES) * TOWN_CELLS, (cy + (j + 0.5) / TOWN_SAMPLES) * TOWN_CELLS);
      const [fine, coarse] = levelsAt(lights, 1, up);
      const level = (fine + coarse) / 2;
      if (level > (town?.level ?? SMALLEST_TOWN_LEVEL)) town = { key: `${face} ${cx} ${cy}`, up, level };
    }
  }
  return town;
}

function townsNear(lights, radiusMetres, up, reachMetres) {
  const narrowestMetres = (TOWN_CELLS * (Math.PI / 2) * radiusMetres) / CITY_CELLS / Math.SQRT2;
  const steps = Math.ceil(reachMetres / narrowestMetres);
  const { face, x, y } = cityPlaceOf(up);
  const [column, row] = [x, y].map((value) => Math.floor(value / TOWN_CELLS));
  const towns = new Map();
  for (let j = row - steps; j <= row + steps; j++) {
    for (let i = column - steps; i <= column + steps; i++) {
      const middle = cityDirection(face, (i + 0.5) * TOWN_CELLS, (j + 0.5) * TOWN_CELLS);
      if (Math.hypot(...subtract(middle, up)) * radiusMetres > reachMetres) continue;
      const place = cityPlaceOf(middle);
      const town = townIn(lights, place.face, Math.floor(place.x / TOWN_CELLS), Math.floor(place.y / TOWN_CELLS));
      if (town) towns.set(town.key, town);
    }
  }
  return [...towns.values()];
}

export function linksNear(ground, lights, radiusMetres, up, reachMetres) {
  const links = townLinksNear(lights, radiusMetres, up, reachMetres);
  return ground.launchSite ? [...siteRoadLinks().filter(({ from }) => Math.hypot(...subtract(from, up)) * radiusMetres < reachMetres + LONGEST_LINK_METRES), ...links.filter(({ from, to }) => !passesSite(from, to))] : links;
}

function townLinksNear(lights, radiusMetres, up, reachMetres) {
  const towns = townsNear(lights, radiusMetres, up, reachMetres + 1.5 * LONGEST_LINK_METRES);
  const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * radiusMetres;
  const links = [];
  towns.forEach((a, index) => {
    for (const b of towns.slice(index + 1)) {
      const metres = apart(a.up, b.up);
      if (metres > LONGEST_LINK_METRES || metres < SHORTEST_LINK_METRES) continue;
      const middle = normalize(add(a.up, b.up));
      if (apart(middle, up) - metres / 2 > reachMetres) continue;
      if (towns.some((other) => other !== a && other !== b && apart(other.up, middle) < metres / 2)) continue;
      const [from, to] = a.key < b.key ? [a, b] : [b, a];
      const level = Math.min(a.level, b.level);
      links.push({ key: `${from.key} ${to.key}`, from: from.up, to: to.up, level, kind: level > MOTORWAY_FROM_LEVEL ? 'motorway' : 'road' });
    }
  });
  return links;
}

function createQueue() {
  const heap = [];
  const swap = (a, b) => ([heap[a], heap[b]] = [heap[b], heap[a]]);
  return {
    push(cost, value) {
      heap.push([cost, value]);
      for (let at = heap.length - 1; at > 0; ) {
        const parent = (at - 1) >> 1;
        if (heap[parent][0] <= heap[at][0]) break;
        swap(parent, at);
        at = parent;
      }
    },
    pop() {
      const [first] = heap;
      const last = heap.pop();
      if (!heap.length) return first[1];
      heap[0] = last;
      for (let at = 0; ; ) {
        const children = [2 * at + 1, 2 * at + 2].filter((child) => child < heap.length);
        const smallest = children.reduce((best, child) => (heap[child][0] < heap[best][0] ? child : best), at);
        if (smallest === at) return first[1];
        swap(smallest, at);
        at = smallest;
      }
    },
    size: () => heap.length,
  };
}

function whimAt(x, y, seed) {
  const [cx, cy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - cx, y - cy].map((f) => f * f * (3 - 2 * f));
  const at = (i, j) => lattice(cx + i, cy + j, seed, WHIM_SALT);
  return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
}

function routeBetween(ground, radiusMetres, { from, to, level, kind }) {
  const [start, end] = [from, to].map((up) => scale(up, radiusMetres));
  const metres = Math.hypot(...subtract(end, start));
  const middle = scale(add(start, end), 0.5);
  const along = normalize(subtract(end, start));
  const aside = normalize(cross(normalize(middle), along));
  const cellsAlong = Math.round(clamped(metres / SMALLEST_ROUTE_CELL_METRES, 4, ROUTE_CELLS_ALONG));
  const cell = metres / cellsAlong;
  const [marginAlong, marginAside] = [ROUTE_MARGIN_ALONG, ROUTE_MARGIN_ASIDE].map((share) => Math.ceil(share * cellsAlong) + 2);
  const [columns, rows] = [cellsAlong + 2 * marginAlong + 1, 2 * marginAside + 1];
  const footprint = cell * ROUTE_FOOTPRINT_SHARE;
  const near = riversNear(ground.rivers, radiusMetres, normalize(middle), metres * 0.75, footprint);
  const upAt = (i, j) => normalize(add(middle, add(scale(along, (i - marginAlong - cellsAlong / 2) * cell), scale(aside, (j - marginAside) * cell))));
  const seed = Math.round(level * 1e6) + cellsAlong;
  const lands = new Array(columns * rows);
  const landAt = (i, j) => (lands[j * columns + i] ??= groundAt(ground, radiusMetres, upAt(i, j), footprint, near));
  const indexOf = (i, j) => j * columns + i;
  const [first, goal] = [indexOf(marginAlong, marginAside), indexOf(marginAlong + cellsAlong, marginAside)];
  const cost = new Float64Array(columns * rows).fill(Infinity);
  const cameFrom = new Int32Array(columns * rows).fill(-1);
  const queue = createQueue();
  cost[first] = 0;
  queue.push(metres, first);
  while (queue.size()) {
    const here = queue.pop();
    if (here === goal) break;
    const [i, j] = [here % columns, Math.floor(here / columns)];
    const land = landAt(i, j);
    for (const [di, dj] of NEIGHBOURS) {
      const [ni, nj] = [i + di, j + dj];
      if (ni < 0 || nj < 0 || ni >= columns || nj >= rows) continue;
      const next = landAt(ni, nj);
      const length = Math.hypot(di, dj) * cell;
      const wet = next.height < next.waterLevel;
      const slope = wet ? 0 : Math.abs(next.height - land.height) / length;
      const perMetre = 1 + Math.min(COSTLIEST_SLOPE, (slope / ROAD_KINDS[kind].comfortable) ** 2) + (wet ? WATER_COST : 0) + WHIM * whimAt(ni / WHIM_CELLS, nj / WHIM_CELLS, seed);
      const there = indexOf(ni, nj);
      const total = cost[here] + length * perMetre;
      if (total >= cost[there]) continue;
      cost[there] = total;
      cameFrom[there] = here;
      queue.push(total + Math.hypot(ni - marginAlong - cellsAlong, nj - marginAside) * cell, there);
    }
  }
  if (cost[goal] === Infinity) return null;
  const ups = [];
  for (let at = goal; at >= 0; at = cameFrom[at]) ups.unshift(upAt(at % columns, Math.floor(at / columns)));
  return ups;
}

function eased(ups, times) {
  if (!times) return ups;
  const once = ups.map((up, k) => (k && k < ups.length - 1 ? normalize(add(scale(up, 2), add(ups[k - 1], ups[k + 1]))) : up));
  return eased(once, times - 1);
}

function smoothed(ups, radiusMetres) {
  const control = [ups[0], ups[0], ...ups, ups[ups.length - 1], ups[ups.length - 1]];
  const curve = [];
  for (let span = 0; span + 3 < control.length; span++) {
    for (let k = 0; k < SPLINE_SAMPLES; k++) {
      const t = k / SPLINE_SAMPLES;
      const weights = [(1 - t) ** 3, 3 * t ** 3 - 6 * t * t + 4, -3 * t ** 3 + 3 * t * t + 3 * t + 1, t ** 3];
      curve.push(normalize([0, 1, 2].map((axis) => weights.reduce((sum, weight, i) => sum + weight * control[span + i][axis], 0))));
    }
  }
  curve.push(ups[ups.length - 1]);
  const reached = [0];
  for (let k = 1; k < curve.length; k++) reached.push(reached[k - 1] + Math.hypot(...subtract(curve[k], curve[k - 1])) * radiusMetres);
  const length = reached[reached.length - 1];
  const steps = Math.max(2, Math.round(length / ROAD_STEP_METRES));
  const even = [];
  for (let step = 0, k = 0; step <= steps; step++) {
    const at = (length * step) / steps;
    while (k < curve.length - 2 && reached[k + 1] < at) k++;
    const share = clamped((at - reached[k]) / Math.max(1e-6, reached[k + 1] - reached[k]), 0, 1);
    even.push(normalize(add(scale(curve[k], 1 - share), scale(curve[k + 1], share))));
  }
  return { ups: even, length };
}

function windowed(values, reach, combine) {
  return values.map((_, at) => combine(values.slice(Math.max(0, at - reach), at + reach + 1)));
}

function roadHeights(lowest, steepest, stepMetres) {
  const rise = steepest * stepMetres;
  const heights = [...lowest];
  for (let k = 1; k < heights.length; k++) heights[k] = Math.max(heights[k], heights[k - 1] - rise);
  for (let k = heights.length - 2; k >= 0; k--) heights[k] = Math.max(heights[k], heights[k + 1] - rise);
  const held = windowed(heights, LEVELLED_STEPS, (near) => Math.max(...near));
  return windowed(held, LEVELLED_STEPS, (near) => near.reduce((sum, value) => sum + value, 0) / near.length);
}

function groundUnder(ground, radiusMetres, ups, halfWidth) {
  const under = [];
  for (let first = 0; first < ups.length; first += STEPS_PER_SPAN) {
    const span = ups.slice(first, first + STEPS_PER_SPAN);
    const near = riversNear(ground.rivers, radiusMetres, span[span.length >> 1], STEPS_PER_SPAN * ROAD_STEP_METRES, SURFACE_FOOTPRINT_METRES);
    span.forEach((up, k) => {
      const at = first + k;
      const forward = subtract(ups[Math.min(ups.length - 1, at + 1)], ups[Math.max(0, at - 1)]);
      const side = scale(normalize(cross(forward, up)), halfWidth / radiusMetres);
      const across = [subtract(up, side), up, add(up, side)].map((place) => groundAt(ground, radiusMetres, normalize(place), SURFACE_FOOTPRINT_METRES, near));
      const wet = across.some(({ height, waterLevel }) => height < waterLevel);
      under.push({
        wet,
        lowest: Math.max(...across.map(({ height, waterLevel }) => Math.max(height + RAISED_METRES, waterLevel + (wet ? BRIDGE_CLEARANCE_METRES : RAISED_METRES)))),
        bottom: Math.min(...across.map(({ height }) => height)),
      });
    });
  }
  return under;
}

function longestWetRun(under) {
  let [run, longest] = [0, 0];
  for (const { wet } of under) {
    run = wet ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  return longest * ROAD_STEP_METRES;
}

function spansOf(places) {
  const sphere = (first, last) => {
    const ends = [places[first], places[(first + last) >> 1], places[last]];
    const centre = scale(add(ends[0], ends[2]), 0.5);
    let bound = 0;
    for (let k = first; k <= last; k += Math.max(1, (last - first) >> 5)) bound = Math.max(bound, Math.hypot(...subtract(places[k], centre)));
    return { centreKm: scale(centre, 0.001), boundKm: (bound + 2 * ROAD_STEP_METRES) / 1000 };
  };
  const levels = [];
  for (let steps = STEPS_PER_SPAN; ; steps *= 2) {
    const spans = [];
    for (let first = 0; first < places.length - 1; first += steps) spans.push({ first, last: Math.min(places.length - 1, first + steps), ...sphere(first, Math.min(places.length - 1, first + steps)) });
    levels.push(spans);
    if (spans.length === 1) return levels;
  }
}

export function buildRoad(ground, radiusKm, link) {
  const radiusMetres = radiusKm * 1000;
  const { halfWidth, steepest, easings } = ROAD_KINDS[link.kind];
  const route = link.route ?? routeBetween(ground, radiusMetres, link);
  if (!route) return null;
  const { ups, length } = smoothed(eased(route, easings), radiusMetres);
  const under = groundUnder(ground, radiusMetres, ups, halfWidth);
  if (longestWetRun(under) > LONGEST_BRIDGE_METRES) return null;
  const stepMetres = length / (ups.length - 1);
  const heights = roadHeights(under.map(({ lowest }) => lowest), steepest, stepMetres);
  const places = ups.map((up, k) => scale(up, radiusMetres + heights[k]));
  const centre = places[places.length >> 1];
  const points = new Float32Array(Math.ceil(places.length / ROAD_TEXTURE_WIDTH) * ROAD_TEXTURE_WIDTH * 4);
  places.forEach((place, k) => points.set([...subtract(place, centre), heights[k] - under[k].bottom], k * 4));
  const levels = spansOf(places);
  const isViaduct = (at) => points[at * 4 + 3] > VIADUCT_FROM_METRES;
  for (const span of levels[0]) {
    for (let at = span.first; at <= span.last; at++) span.viaduct ||= isViaduct(at);
  }
  return { points, count: places.length, stepMetres, length, halfWidth, centreKm: scale(centre, 0.001), levels };
}

export const roadsWithin = (roads, centre, reach) => roads.filter(({ centreKm, length }) => Math.hypot(...centreKm.map((value, axis) => value * 1000 - centre[axis])) < reach + length);

const squaresAround = (low, high) => {
  const [from, to] = [low, high].map((corner) => corner.map((value) => Math.floor(value / TEST_SQUARE_METRES)));
  const keys = [];
  for (let x = from[0]; x <= to[0]; x++) for (let y = from[1]; y <= to[1]; y++) keys.push(x * TEST_SQUARES_ACROSS + y);
  return keys;
};

export function createRoadTest(roads, centre, reach) {
  const middle = normalize(centre);
  const aside = normalize(cross(middle, Math.abs(middle[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  const ahead = cross(middle, aside);
  const flat = (point) => [dot(point, aside), dot(point, ahead)];
  const squares = new Map();
  for (const { points, count, centreKm, halfWidth } of roads) {
    const from = centreKm.map((value, axis) => value * 1000 - centre[axis]);
    const placeOf = (step) => [0, 1, 2].map((axis) => points[step * 4 + axis] + from[axis]);
    for (let k = 0, a = placeOf(0); k + 1 < count; k++) {
      const b = placeOf(k + 1);
      if (Math.hypot(...a) < reach + halfWidth + 2 * ROAD_STEP_METRES) {
        const piece = { from: flat(a), run: flat(subtract(b, a)), halfWidth: halfWidth + EMBANKMENT_RUN * Math.min(points[k * 4 + 3], VIADUCT_FROM_METRES) };
        const ends = [piece.from, flat(b)];
        const edge = (most, side) => [0, 1].map((axis) => most(ends[0][axis], ends[1][axis]) + side * piece.halfWidth);
        for (const key of squaresAround(edge(Math.min, -1), edge(Math.max, 1))) {
          if (!squares.has(key)) squares.set(key, []);
          squares.get(key).push(piece);
        }
      }
      a = b;
    }
  }
  const touches = ({ from, run, halfWidth }, [x, y], clearance) => {
    const [dx, dy] = [x - from[0], y - from[1]];
    const share = clamped((dx * run[0] + dy * run[1]) / (run[0] * run[0] + run[1] * run[1]), 0, 1);
    return Math.hypot(dx - share * run[0], dy - share * run[1]) < halfWidth + clearance;
  };
  return (point, clearance) => {
    if (!squares.size) return false;
    const at = flat(point);
    return squaresAround(at.map((value) => value - clearance), at.map((value) => value + clearance)).some((key) => squares.get(key)?.some((piece) => touches(piece, at, clearance)));
  };
}
