import { blocksAround, DISTRICT_BEND_REACH } from './city-blocks.js';
import { ARTERIAL_HALF_METRES, BLOCK_KINDS, CITY_CELLS, cellsOfPlanned, chancesOf, cityBlock, cityDirection, districtOf, districtPlan, nextHash } from './city-plan.js';
import { riversNear } from './rivers.js';
import { createRoadTest, groundAt, roadsWithin } from './road-network.js';
import { cross, dot, normalize, subtract } from './vectors.js';

export const LAP_CLOCK_SECONDS = 1024;
export const LANE_TEXTURE_WIDTH = 1024;
export const CAR_INTS = 4;
const POINT_METRES = 8;
const HEIGHT_EVERY_POINTS = 3;
const SEEN_METRES = 2;
const ABOVE_WATER_METRES = 0.5;
const CLEAR_OF_ROADS_METRES = 1;
const STREET_LANE_METRES = 1.9;
const ARTERIAL_LANE_METRES = { outer: 6.4, inner: 2.7 };
const METRES_PER_SECOND = { block: 9, avenue: 13 };
const METRES_APART = { [BLOCK_KINDS.towers]: 17, [BLOCK_KINDS.midrise]: 25, [BLOCK_KINDS.works]: 42, [BLOCK_KINDS.park]: 36, [BLOCK_KINDS.houses]: 42 };
const LEAST_URBAN_SHARE = 0.3;
const MOST_JITTER = 0.35;
const BLOCKS_IN_PART = 2;
const LANE_SEED = 0x9e3779b9;

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

function carsPerMetre({ kind, urban }) {
  const crowded = kind === BLOCK_KINDS.towers ? 1 : Math.min(1, Math.max(LEAST_URBAN_SHARE, urban));
  return crowded / METRES_APART[kind];
}

function pointsRound([left, right], [bottom, top], clockwise) {
  const corners = [[left, bottom], [left, top], [right, top], [right, bottom]];
  if (!clockwise) corners.reverse();
  const sides = corners.map((corner, k) => subtract([...corners[(k + 1) % 4], 0], [...corner, 0]).slice(0, 2));
  const lengths = sides.map((side) => Math.hypot(...side));
  const length = lengths.reduce((sum, side) => sum + side, 0);
  const count = Math.max(4, Math.round(length / POINT_METRES));
  const points = [];
  for (let k = 0, side = 0, passed = 0; k < count; k++) {
    const at = (length * k) / count;
    while (side < 3 && at >= passed + lengths[side]) passed += lengths[side++];
    points.push(corners[side].map((value, axis) => value + (sides[side][axis] * (at - passed)) / lengths[side]));
  }
  return { points, length };
}

const isPaved = ({ kind }) => kind !== BLOCK_KINDS.empty && kind !== BLOCK_KINDS.farm;

function lanesOf({ size, every }, blockAt, [columns, rows], clockwise) {
  const lanes = [];
  const add = (part, xs, ys, perMetre, metresPerSecond) => lanes.push({ part, perMetre, metresPerSecond, ...pointsRound(xs, ys, clockwise) });
  const partOf = (bx, by) => `${Math.floor(bx / BLOCKS_IN_PART)} ${Math.floor(by / BLOCKS_IN_PART)}`;
  const laneFrom = (streetHalf) => (streetHalf === ARTERIAL_HALF_METRES ? ARTERIAL_LANE_METRES.outer : STREET_LANE_METRES);
  const avenues = new Map();
  for (let by = rows[0]; by <= rows[1]; by++) {
    for (let bx = columns[0]; bx <= columns[1]; bx++) {
      const block = blockAt(bx, by);
      if (!isPaved(block)) continue;
      const [left, right, bottom, top] = block.streets.map(laneFrom);
      add(partOf(bx, by), [bx * size[0] + left, (bx + 1) * size[0] - right], [by * size[1] + bottom, (by + 1) * size[1] - top], carsPerMetre(block), METRES_PER_SECOND.block);
      if (!block.streets.includes(ARTERIAL_HALF_METRES)) continue;
      const around = [bx, by].map((number, axis) => Math.floor(number / every[axis]));
      const key = around.join(' ');
      if (!avenues.has(key)) avenues.set(key, { around, blocks: [] });
      avenues.get(key).blocks.push(block);
    }
  }
  avenues.forEach(({ around, blocks }, key) => {
    const [low, high] = [0, 1].map((end) => around.map((number, axis) => (number + end) * every[axis] * size[axis] + (end ? -1 : 1) * ARTERIAL_LANE_METRES.inner));
    add(`avenues ${key}`, [low[0], high[0]], [low[1], high[1]], mean(blocks.map(carsPerMetre)), METRES_PER_SECOND.avenue);
  });
  return lanes;
}

function carsIn({ length, perMetre, metresPerSecond }, first, count, seed) {
  const slots = Math.max(1, Math.round(length * perMetre));
  const laps = Math.max(1, Math.round((LAP_CLOCK_SECONDS * metresPerSecond) / length));
  const cars = [];
  for (let slot = 0, hash = seed; slot < slots; slot++) {
    hash = nextHash(hash);
    const [jitter, outAt] = chancesOf(nextHash(hash ^ LANE_SEED));
    cars.push({ outAt, ints: [first, (count | (laps << 16)) >>> 0, Math.round(((slot + MOST_JITTER * jitter) / slots) * 0xffffffff), hash] });
  }
  return cars;
}

function sphereAround(places) {
  const [low, high] = [Math.min, Math.max].map((most) => [0, 1, 2].map((axis) => places.reduce((best, place) => most(best, place[axis]), places[0][axis])));
  return { centre: low.map((value, axis) => (value + high[axis]) / 2), bound: Math.hypot(...subtract(high, low)) / 2 };
}

export function buildLanes(ground, lights, radiusKm, { face, ix, iy, grown }, roads) {
  const radiusMetres = radiusKm * 1000;
  const plan = districtPlan(face, ix, iy, radiusKm);
  const up = cityDirection(face, ix + 0.5, iy + 0.5);
  const reachMetres = ((Math.PI / 2) * radiusMetres * (1 + 2 * DISTRICT_BEND_REACH)) / CITY_CELLS;
  const near = riversNear(ground.rivers, radiusMetres, up, reachMetres, SEEN_METRES);
  const heightAt = (at) => groundAt(ground, radiusMetres, at, SEEN_METRES, near);
  const centre = up.map((value) => value * (radiusMetres + Math.max(0, heightAt(up).height)));
  const acrossPole = Math.hypot(up[0], up[1]);
  const east = acrossPole > 1e-6 ? [-up[1] / acrossPole, up[0] / acrossPole, 0] : [0, 1, 0];
  const north = cross(up, east);
  const onRoad = createRoadTest(roadsWithin(roads, centre, reachMetres), centre, reachMetres);

  const blocks = new Map();
  const blockAt = (bx, by) => {
    const key = `${bx} ${by}`;
    if (!blocks.has(key)) blocks.set(key, cityBlock(plan, lights, grown, bx, by));
    return blocks.get(key);
  };
  const blockUnder = (at) => blockAt(...at.map((value, axis) => Math.floor(value / plan.size[axis])));
  const upAt = (at) => cityDirection(face, ...cellsOfPlanned(plan, at));
  const middle = upAt([0, 0]);
  const clockwise = dot(cross(subtract(upAt([10, 0]), middle), subtract(upAt([0, 10]), middle)), middle) > 0;
  const range = blocksAround(plan, [ix - DISTRICT_BEND_REACH, iy - DISTRICT_BEND_REACH], [ix + 1 + DISTRICT_BEND_REACH, iy + 1 + DISTRICT_BEND_REACH]);

  function placed(points) {
    const ups = points.map((at) => {
      if (!isPaved(blockUnder(at))) return null;
      const cells = cellsOfPlanned(plan, at);
      const [dx, dy] = districtOf(face, ...cells);
      return dx === ix && dy === iy ? cityDirection(face, ...cells) : null;
    });
    if (!ups.some(Boolean)) return null;
    const heights = new Map();
    const landAt = (k) => {
      if (!heights.has(k)) {
        const land = heightAt(ups[k] ?? upAt(points[k]));
        heights.set(k, { height: land.height, dry: land.height > Math.max(land.waterLevel, ground.land ? 0 : -Infinity) + ABOVE_WATER_METRES });
      }
      return heights.get(k);
    };
    const places = ups.map((here, k) => {
      if (!here) return null;
      const before = k - (k % HEIGHT_EVERY_POINTS);
      const after = before + HEIGHT_EVERY_POINTS < points.length ? before + HEIGHT_EVERY_POINTS : 0;
      const [low, high] = [landAt(before), landAt(after)];
      if (!low.dry || !high.dry) return null;
      const height = low.height + ((high.height - low.height) * (k - before)) / ((after || points.length) - before);
      const place = here.map((value, axis) => value * (radiusMetres + height) - centre[axis]);
      return onRoad(place, CLEAR_OF_ROADS_METRES) ? null : [dot(place, east), dot(place, north), dot(place, up)];
    });
    return places.some(Boolean) ? places : null;
  }

  const partsMade = new Map();
  const points = [];
  lanesOf(plan, blockAt, range, clockwise).forEach((lane, index) => {
    const places = placed(lane.points);
    if (!places) return;
    if (!partsMade.has(lane.part)) partsMade.set(lane.part, { places: [], cars: [] });
    const part = partsMade.get(lane.part);
    part.cars.push(...carsIn(lane, points.length, places.length, nextHash((plan.hash ^ Math.imul(index, LANE_SEED)) >>> 0)));
    for (const place of places) {
      points.push(place);
      if (place) part.places.push(place);
    }
  });

  const unitMetres = points.reduce((most, place) => (place ? Math.max(most, ...place.map(Math.abs)) : most), 1) / 32767;
  const packed = new Int16Array(Math.ceil(points.length / LANE_TEXTURE_WIDTH) * LANE_TEXTURE_WIDTH * 4);
  points.forEach((place, k) => place && packed.set([...place.map((value) => Math.round(value / unitMetres)), 1], k * 4));
  const cars = [];
  const inLocal = ([x, y, z]) => centre.map((value, axis) => (value + east[axis] * x + north[axis] * y + up[axis] * z) / 1000);
  const parts = [...partsMade.values()].map((part) => {
    const first = cars.length;
    cars.push(...part.cars.sort((a, b) => a.outAt - b.outAt));
    const { centre: at, bound } = sphereAround(part.places);
    return { first, count: part.cars.length, centreKm: inLocal(at), boundKm: bound / 1000 };
  });
  const count = cars.length;
  cars.push(...[...cars].sort((a, b) => a.outAt - b.outAt));
  const instances = new Uint32Array(cars.length * CAR_INTS);
  cars.forEach(({ ints }, k) => instances.set(ints, k * CAR_INTS));
  const whole = points.some(Boolean) ? sphereAround(points.filter(Boolean)) : { centre: [0, 0, 0], bound: 0 };
  return { lanePoints: packed, unitMetres, cars: instances, count, parts, first: count, centreKm: inLocal(whole.centre), boundKm: whole.bound / 1000, originKm: centre.map((value) => value / 1000), up, east, north };
}
