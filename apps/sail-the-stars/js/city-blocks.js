import { BLOCK_KINDS, buildingsOn, chancesOf, CITY_CELLS, cellsOfFootprint, cityBlock, cityDirection, cityPlaceOf, districtOf, districtPlan, nextHash, planned, REACH_PER_METRE, ROOFS } from './city-plan.js';
import { riversNear } from './rivers.js';
import { createRoadTest, roadsWithin } from './road-network.js';
import { ANCHOR_METRES, groundHeightMetres } from './terrain.js';

export const BUILDING_BYTES = 44;
export const CITY_LAYERS = [
  { cellsAcross: 1 / 3, reachMetres: 1700, gabled: true, kinds: [BLOCK_KINDS.houses, BLOCK_KINDS.farm] },
  { cellsAcross: 1, reachMetres: 5000, gabled: false, kinds: [BLOCK_KINDS.midrise, BLOCK_KINDS.works] },
  { cellsAcross: 2, reachMetres: 22000, gabled: false, kinds: [BLOCK_KINDS.towers] },
];
export const WINDOW_STYLES = { home: 0, flats: 1, offices: 2, works: 3 };

const WALLS = { white: 0, cream: 1, brick: 2, concrete: 3, sand: 4, glass: 5 };
const HOME_WALLS = [WALLS.white, WALLS.cream, WALLS.brick, WALLS.sand, WALLS.brick, WALLS.white, WALLS.cream, WALLS.concrete];
const FLAT_WALLS = [WALLS.cream, WALLS.sand, WALLS.brick, WALLS.white, WALLS.concrete, WALLS.cream, WALLS.brick, WALLS.sand];
const TOWER_WALLS = [WALLS.glass, WALLS.glass, WALLS.concrete, WALLS.glass, WALLS.sand, WALLS.white, WALLS.glass, WALLS.brick];
export const DISTRICT_BEND_REACH = 0.36;
const FOOTPRINT_SEEN_METRES = 2;
const LOWEST_ABOVE_WATER_METRES = 1;
const STEEPEST_SLOPE = 0.45;
const STOREY_METRES = 3.1;
const TALLEST_TOWER_METRES = 260;
const CROWNED_FROM_METRES = 60;
const CLEAR_OF_ROADS_METRES = 2;

const between = (low, high, share) => low + (high - low) * share;
const pick = (from, chance) => from[Math.floor(chance * from.length)];

function shapeOf(kind, { hash, second }, block) {
  const roofChance = chancesOf(hash);
  const chance = chancesOf(nextHash(hash));
  const roofShade = 0.7 + 0.6 * roofChance[1];
  if (kind === BLOCK_KINDS.houses || kind === BLOCK_KINDS.farm) {
    const barn = kind === BLOCK_KINDS.farm && second === 1;
    const storeys = barn ? 1.6 : chance[0] < 0.45 ? 1 : 2;
    return { walls: storeys * 2.8, ridge: between(1.8, 3.2, chance[1]), wall: barn ? WALLS.brick : pick(HOME_WALLS, chance[2]), roof: roofChance[3] < 0.55 ? ROOFS.slate : ROOFS.tile, roofShade, style: barn ? WINDOW_STYLES.works : WINDOW_STYLES.home };
  }
  if (kind === BLOCK_KINDS.works) return { walls: between(5.5, 11, chance[0]), ridge: 0, wall: pick([WALLS.concrete, WALLS.white, WALLS.cream], chance[2]), roof: ROOFS.concrete, roofShade, style: WINDOW_STYLES.works };
  if (kind === BLOCK_KINDS.midrise) {
    const storeys = 3 + Math.round(4 * Math.min(1, Math.max(0, block.urban - 0.5)) * (0.5 + chance[0]));
    return { walls: storeys * STOREY_METRES, ridge: 0, wall: pick(FLAT_WALLS, chance[2]), roof: ROOFS.concrete, roofShade, style: WINDOW_STYLES.flats };
  }
  const tallness = Math.min(1, Math.max(0, (block.urban - 1.12) / 0.28)) * Math.min(1, Math.max(0, (block.quarter - 0.35) / 0.4));
  return { walls: Math.min(TALLEST_TOWER_METRES, 28 + 45 * chance[0] + 230 * tallness * chance[1] ** 2), ridge: 0, wall: pick(TOWER_WALLS, chance[2]), roof: ROOFS.concrete, roofShade, style: chance[3] < 0.3 ? WINDOW_STYLES.flats : WINDOW_STYLES.offices };
}

const lookOf = ({ wall, roof, roofShade, style }, hash) => wall | (roof << 3) | (Math.round((roofShade / 1.5) * 15) << 6) | (style << 10) | (((hash >>> 12) & 0xfffff) << 12);

function placeAt(radiusMetres, up) {
  const surface = up.map((value) => value * radiusMetres);
  const anchor = surface.map((value) => Math.floor(value / ANCHOR_METRES));
  return { anchor, offset: surface.map((value, axis) => value - anchor[axis] * ANCHOR_METRES) };
}

export function blocksAround(plan, low, high) {
  const corners = [0, 1, 2, 3].map((corner) => planned(plan, corner & 1 ? high[0] : low[0], corner >> 1 ? high[1] : low[1]));
  return [0, 1].map((axis) => {
    const values = corners.map((corner) => corner[axis]);
    return [Math.floor(Math.min(...values) / plan.size[axis]) - 1, Math.floor(Math.max(...values) / plan.size[axis]) + 1];
  });
}

export function buildCityTile(ground, lights, radiusKm, { layer, face, ix, iy, grown }, roads) {
  const { cellsAcross, kinds } = CITY_LAYERS[layer];
  const radiusMetres = radiusKm * 1000;
  const [low, high] = [0, 1].map((end) => [(ix + end) * cellsAcross, (iy + end) * cellsAcross]);
  const middle = cityDirection(face, (low[0] + high[0]) / 2, (low[1] + high[1]) / 2);
  const tileMetres = (cellsAcross * (Math.PI / 2) * radiusMetres) / CITY_CELLS;
  const near = riversNear(ground.rivers, radiusMetres, middle, tileMetres * 1.5, FOOTPRINT_SEEN_METRES);
  const heightAt = (up) => {
    const { anchor, offset } = placeAt(radiusMetres, up);
    return groundHeightMetres(ground, up, anchor, offset, FOOTPRINT_SEEN_METRES, near);
  };
  const acrossPole = Math.hypot(middle[0], middle[1]);
  const east = acrossPole > 1e-6 ? [-middle[1] / acrossPole, middle[0] / acrossPole, 0] : [0, 1, 0];
  const north = [middle[1] * east[2] - middle[2] * east[1], middle[2] * east[0] - middle[0] * east[2], middle[0] * east[1] - middle[1] * east[0]];
  const along = (axis, v) => axis[0] * v[0] + axis[1] * v[1] + axis[2] * v[2];
  const centreHeight = Math.max(0, heightAt(middle).height);
  const centre = middle.map((value) => value * (radiusMetres + centreHeight));
  const onRoad = createRoadTest(roadsWithin(roads, centre, tileMetres), centre, tileMetres);
  const placed = [];
  let farthest = 0;

  const raise = (plan, block, building) => {
    const { cells, corners } = cellsOfFootprint(plan, building);
    if (cells[0] < low[0] || cells[0] >= high[0] || cells[1] < low[1] || cells[1] >= high[1]) return;
    const [halfX, halfY] = building.half;
    const astray = (at) => districtOf(face, ...at).some((value, axis) => value !== [plan.dx, plan.dy][axis]);
    if (corners.some(astray)) return;
    const [up, ...cornerUps] = [cells, ...corners].map((at) => cityDirection(face, ...at));
    const { height, waterLevel } = heightAt(up);
    if (height < Math.max(waterLevel, ground.land ? 0 : -Infinity) + LOWEST_ABOVE_WATER_METRES) return;
    const heights = [cornerUps[0], cornerUps[3]].map(heightAt);
    if (heights.some((corner) => corner.height < corner.waterLevel + LOWEST_ABOVE_WATER_METRES)) return;
    const drop = Math.max(height, ...heights.map((corner) => corner.height)) - Math.min(height, ...heights.map((corner) => corner.height));
    if (drop > STEEPEST_SLOPE * 2 * Math.hypot(halfX, halfY)) return;
    const shape = shapeOf(block.kind, building, block);
    const point = up.map((value, axis) => value * (radiusMetres + height) - centre[axis]);
    if (onRoad(point, Math.hypot(halfX, halfY) + CLEAR_OF_ROADS_METRES)) return;
    const aside = cornerUps[1].map((value, axis) => value - cornerUps[0][axis]);
    const [x, y] = [along(east, aside), along(north, aside)];
    const length = Math.hypot(x, y);
    const size = Math.max(shape.walls + shape.ridge, halfX, halfY);
    const sunk = drop + 1.5;
    const add = (half, walls) => placed.push({ at: [along(east, point), along(north, point), along(middle, point)], axis: [(x / length) * half[0], (y / length) * half[0]], halfY: half[1], walls, ridge: shape.ridge, sunk, size, look: lookOf(shape, building.hash) });
    if (shape.walls > CROWNED_FROM_METRES && building.hash & 0x400) {
      add(building.half, shape.walls * 0.72);
      add(building.half.map((value) => value * 0.72), shape.walls);
    } else add(building.half, shape.walls);
    farthest = Math.max(farthest, Math.hypot(...point) + Math.hypot(halfX, halfY) + shape.walls + shape.ridge);
  };

  for (let dy = Math.floor(low[1] - DISTRICT_BEND_REACH); dy <= Math.floor(high[1] + DISTRICT_BEND_REACH); dy++) {
    for (let dx = Math.floor(low[0] - DISTRICT_BEND_REACH); dx <= Math.floor(high[0] + DISTRICT_BEND_REACH); dx++) {
      const plan = districtPlan(face, dx, dy, radiusKm);
      const reach = (axis, d) => [Math.max(low[axis], d - DISTRICT_BEND_REACH), Math.min(high[axis], d + 1 + DISTRICT_BEND_REACH)];
      const [acrossTile, alongTile] = [reach(0, dx), reach(1, dy)];
      if (acrossTile[0] >= acrossTile[1] || alongTile[0] >= alongTile[1]) continue;
      const [columns, rows] = blocksAround(plan, [acrossTile[0], alongTile[0]], [acrossTile[1], alongTile[1]]);
      for (let by = rows[0]; by <= rows[1]; by++) {
        for (let bx = columns[0]; bx <= columns[1]; bx++) {
          const block = cityBlock(plan, lights, grown, bx, by);
          if (kinds.includes(block.kind)) for (const building of buildingsOn(plan, block)) raise(plan, block, building);
        }
      }
    }
  }
  placed.sort((a, b) => b.size - a.size);
  const instances = new DataView(new ArrayBuffer(placed.length * BUILDING_BYTES));
  placed.forEach(({ at, axis, halfY, walls, ridge, size, sunk, look }, index) => {
    [...at, ...axis, halfY, walls, ridge, size, sunk].forEach((value, k) => instances.setFloat32(index * BUILDING_BYTES + k * 4, value, true));
    instances.setUint32(index * BUILDING_BYTES + 40, look >>> 0, true);
  });
  return { instances: instances.buffer, count: placed.length, sizes: new Float32Array(placed.map(({ size }) => size)), centreKm: centre.map((value) => value / 1000), boundKm: farthest / 1000, up: middle, east, north };
}

export function createPavedTest(lights, grown, radiusKm) {
  const plans = new Map();
  const blocks = new Map();
  const kept = (cache, key, make) => {
    if (!cache.has(key)) cache.set(key, make());
    return cache.get(key);
  };
  return (up) => {
    const { face, x, y } = cityPlaceOf(up);
    const [dx, dy] = districtOf(face, x, y);
    const key = `${face} ${dx} ${dy}`;
    const plan = kept(plans, key, () => districtPlan(face, dx, dy, radiusKm));
    const at = planned(plan, x, y);
    const [bx, by] = at.map((value, axis) => Math.floor(value / plan.size[axis]));
    const { block, buildings } = kept(blocks, `${key} ${bx} ${by}`, () => {
      const made = cityBlock(plan, lights, grown, bx, by);
      return { block: made, buildings: buildingsOn(plan, made) };
    });
    if (block.kind === BLOCK_KINDS.empty) return false;
    if (block.kind === BLOCK_KINDS.works || block.kind === BLOCK_KINDS.towers) return true;
    const [left, below] = [at[0] - bx * plan.size[0], at[1] - by * plan.size[1]];
    const { streets, size } = block;
    if (block.kind !== BLOCK_KINDS.farm && (left < streets[0] || size[0] - left < streets[1] || below < streets[2] || size[1] - below < streets[3])) return true;
    return buildings.some(({ centre, half }) => Math.abs(at[0] - centre[0]) < half[0] && Math.abs(at[1] - centre[1]) < half[1]);
  };
}
