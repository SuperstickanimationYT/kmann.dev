import { ASSEMBLY, CRAWLERWAY, LAUNCH_CONTROL, PAD, padHeight, PADS, PLAIN_METRES, rampFoot, RUNWAY, SITE_EAST, siteFromEarthCentre, siteUp, SITE_NORTH, SITE_UP, TOW_WAY } from './launch-site.js';
import { add, cross, normalize, scale, subtract } from './vectors.js';

export const SITE_ATTRIBUTES = [['aPosition', 3], ['aNormal', 3], ['aPlace', 2], ['aLook', 4]];
export const SITE_FLOATS = SITE_ATTRIBUTES.reduce((sum, [, size]) => sum + size, 0);
export const PATTERN = { plain: 0, slabs: 1, siding: 2, louvres: 3, runway: 4, deck: 5, gravel: 6, windows: 7 };

const [LIGHT, GREY, BLUE, DARK, RED] = [0, 3, 5, 6, 7];
const look = (palette, shade, pattern = PATTERN.plain, lit = 0) => [palette, shade, pattern, lit];
const LOOK = {
  hardstand: look(LIGHT, 0.9, PATTERN.slabs, 0.4),
  slope: look(LIGHT, 0.7, PATTERN.slabs, 0.2),
  trenchWall: look(GREY, 1.1, PATTERN.slabs, 0.2),
  trenchFloor: look(GREY, 0.8, PATTERN.slabs, 0.2),
  deflector: look(GREY, 0.6, PATTERN.plain, 0.2),
  deck: look(GREY, 0.7, PATTERN.deck, 0.4),
  underDeck: look(DARK, 0.5),
  lane: look(LIGHT, 1, PATTERN.gravel),
  laneOnPad: look(LIGHT, 1, PATTERN.gravel, 0.3),
  runway: look(LIGHT, 0.9, PATTERN.runway),
  towWay: look(GREY, 0.7),
  siding: look(LIGHT, 1.5, PATTERN.siding, 0.27),
  roof: look(GREY, 1.2),
  door: look(GREY, 1.3, PATTERN.louvres, 0.17),
  offices: look(LIGHT, 1.2, PATTERN.plain, 0.27),
  glass: look(BLUE, 0.6, PATTERN.windows, 0.5),
  white: look(LIGHT, 1.5, PATTERN.plain, 0.27),
  flagRed: look(RED, 1.5, PATTERN.plain, 0.13),
  flagBlue: look(BLUE, 1.2, PATTERN.plain, 0.07),
  logoBlue: look(BLUE, 1.5, PATTERN.plain, 0.07),
  steel: look(GREY, 1.1),
  tank: look(LIGHT, 1.5, PATTERN.plain, 0.2),
};

const LONGEST_FLAT_PIECE_METRES = 120;
const LYING_ABOVE_GROUND = 0.2;
const LYING_ABOVE_RAMP = 0.08;
const PAINT_PROUD_METRES = 0.35;
const ROUND_SIDES = 24;
const BALL_RINGS = 12;

const between = (a, b, share) => a.map((value, axis) => value + (b[axis] - value) * share);

function createSiteBuilder() {
  const anchor = siteFromEarthCentre(0);
  const anchorMetres = Math.hypot(...anchor);
  const floats = [];
  const indices = [];
  const chunks = [];

  const turned = ([east, north, up]) => normalize(add(add(scale(SITE_EAST, east), scale(SITE_NORTH, north)), scale(SITE_UP, up)));

  function vertex(at, normal, place, [palette, shade, pattern, lit]) {
    const up = siteUp(at);
    const radius = anchorMetres + PLAIN_METRES + at[2];
    const [x, y, z] = [up[0] * radius - anchor[0], up[1] * radius - anchor[1], up[2] * radius - anchor[2]];
    floats.push(x, y, z, normal[0], normal[1], normal[2], place[0], place[1], palette, shade, pattern, lit);
    return floats.length / SITE_FLOATS - 1;
  }

  const facing = (corners) => turned(cross(subtract(corners[2], corners[0]), subtract(corners[3], corners[1])));

  function face(corners, finish, places = corners.map(([east, north]) => [east, north]), normals = corners.map(() => facing(corners))) {
    const first = corners.map((corner, k) => vertex(corner, normals[k], places[k], finish))[0];
    for (let k = 2; k < corners.length; k++) indices.push(first, first + k - 1, first + k);
  }

  function wall(from, to, [bottom, top], finish) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    face([[...from, bottom], [...to, bottom], [...to, top], [...from, top]], finish, [[0, bottom], [length, bottom], [length, top], [0, top]]);
  }

  function box({ middle, across, width, depth }, [bottom, top], sides, roof) {
    const along = [-across[1], across[0]];
    const corner = (x, y) => [0, 1].map((axis) => middle[axis] + (across[axis] * x * width + along[axis] * y * depth) / 2);
    const corners = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    corners.forEach((from, k) => wall(from, corners[(k + 1) % 4], [bottom, top], sides));
    face(corners.map((at) => [...at, top]), roof);
  }

  function rounded(rings, finish) {
    const made = rings.map(({ middle, radius, lean }) => Array.from({ length: ROUND_SIDES + 1 }, (_, k) => {
      const angle = (2 * Math.PI * k) / ROUND_SIDES;
      const [x, y] = [Math.cos(angle), Math.sin(angle)];
      return vertex([middle[0] + x * radius, middle[1] + y * radius, middle[2]], turned([x * Math.cos(lean), y * Math.cos(lean), Math.sin(lean)]), [0, 0], finish);
    }));
    for (let ring = 0; ring + 1 < made.length; ring++) {
      for (let k = 0; k < ROUND_SIDES; k++) {
        const [a, b, c, d] = [made[ring][k], made[ring][k + 1], made[ring + 1][k + 1], made[ring + 1][k]];
        indices.push(a, b, c, a, c, d);
      }
    }
  }

  const column = ([x, y], [bottom, top], [wide, narrow], finish) => rounded([{ middle: [x, y, bottom], radius: wide, lean: Math.atan2(wide - narrow, top - bottom) }, { middle: [x, y, top], radius: narrow, lean: Math.atan2(wide - narrow, top - bottom) }], finish);

  const ball = ([x, y, z], radius, finish) => rounded(Array.from({ length: BALL_RINGS + 1 }, (_, ring) => {
    const lean = Math.PI * (ring / BALL_RINGS - 0.5);
    return { middle: [x, y, z + radius * Math.sin(lean)], radius: radius * Math.cos(lean), lean };
  }), finish);

  function beam(from, to, halfWidth, finish) {
    const along = normalize(subtract(to, from));
    const aside = normalize(cross(along, Math.abs(along[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]));
    const other = cross(along, aside);
    const rim = (at) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => add(at, scale(add(scale(aside, x), scale(other, y)), halfWidth)));
    const [low, high] = [rim(from), rim(to)];
    low.forEach((corner, k) => face([low[(k + 1) % 4], corner, high[k], high[(k + 1) % 4]], finish));
  }

  function strip(path, { halfWidth, aside = 0, finishAt, lift = () => LYING_ABOVE_GROUND }) {
    const points = path.flatMap((point, k) => {
      const next = path[k + 1];
      if (!next) return [point];
      const pieces = Math.max(1, Math.ceil(Math.hypot(...subtract(next, point)) / LONGEST_FLAT_PIECE_METRES));
      return Array.from({ length: pieces }, (_, piece) => between(point, next, piece / pieces));
    });
    let along = 0;
    const sections = points.map((point, k) => {
      const [before, after] = [points[Math.max(0, k - 1)], points[Math.min(points.length - 1, k + 1)]];
      const ahead = normalize(subtract(after, before));
      if (k) along += Math.hypot(...subtract(point, before));
      const edge = (side) => {
        const at = [point[0] + ahead[1] * (aside + side * halfWidth), point[1] - ahead[0] * (aside + side * halfWidth)];
        return { corner: [...at, lift(at)], place: [side * halfWidth, along], outward: turned([ahead[1], -ahead[0], 0]) };
      };
      return [edge(-1), edge(1)];
    });
    sections.slice(1).forEach(([left, right], k) => {
      const corners = [sections[k][0], sections[k][1], right, left];
      face(corners.map(({ corner }) => corner), finishAt(left.corner), corners.map(({ place }) => place), corners.map(({ outward }) => outward));
    });
  }

  function chunk(name, { casts }, build) {
    const [firstVertex, firstIndex] = [floats.length / SITE_FLOATS, indices.length];
    build();
    const eachPlace = (visit) => {
      for (let at = firstVertex * SITE_FLOATS; at < floats.length; at += SITE_FLOATS) visit(floats[at], floats[at + 1], floats[at + 2]);
    };
    const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    eachPlace((...place) => place.forEach((value, axis) => {
      low[axis] = Math.min(low[axis], value);
      high[axis] = Math.max(high[axis], value);
    }));
    const centre = between(low, high, 0.5);
    let bound = 0;
    eachPlace((x, y, z) => (bound = Math.max(bound, Math.hypot(x - centre[0], y - centre[1], z - centre[2]))));
    chunks.push({ key: `launch site ${name}`, casts, first: firstIndex, count: indices.length - firstIndex, centreKm: scale(add(centre, anchor), 0.001), boundKm: bound / 1000 });
  }

  const finished = () => ({ anchorKm: scale(anchor, 0.001), vertices: new Float32Array(floats), indices: new Uint32Array(indices), chunks });
  return { face, wall, box, column, ball, beam, strip, chunk, finished };
}

const DECK_THICK_METRES = 2;
const DEFLECTOR = [[-14, -2.5], [-4, -5], [6, -8], [16, -10.5], [30, -12.2]];
const FLARE_ENDS = [-46, 43];

function addPad({ face }, { at, height }) {
  const { top, foot, ramp, trench, base } = PAD;
  const [west, east] = [trench.middle - trench.halfWidth, trench.middle + trench.halfWidth];
  const put = (corners, finish) => face(corners.map(([x, y, z]) => [x + at[0], y + at[1], z]), finish, corners.map(([x, y, z]) => (finish === LOOK.trenchWall ? [y, z] : [x - trench.middle, y])));
  const level = ([fromX, toX], [fromY, toY], z, finish) => put([[fromX, fromY, z], [toX, fromY, z], [toX, toY, z], [fromX, toY, z]], finish);

  level([top.west, west], [top.south, top.north], height, LOOK.hardstand);
  level([east, top.east], [top.south, top.north], height, LOOK.hardstand);
  level([west, east], [top.south, trench.south], height, LOOK.hardstand);
  level([west, east], [trench.south, base.north], height, LOOK.deck);

  put([[foot.west, foot.south, 0], [foot.east, foot.south, 0], [top.east, top.south, height], [top.west, top.south, height]], LOOK.slope);
  put([[foot.west, foot.north, 0], [foot.west, foot.south, 0], [top.west, top.south, height], [top.west, top.north, height]], LOOK.slope);
  put([[foot.east, foot.south, 0], [foot.east, foot.north, 0], [top.east, top.north, height], [top.east, top.south, height]], LOOK.slope);
  put([[west, foot.north, 0], [foot.west, foot.north, 0], [top.west, top.north, height], [west, top.north, height]], LOOK.slope);
  put([[foot.east, foot.north, 0], [east, foot.north, 0], [east, top.north, height], [top.east, top.north, height]], LOOK.slope);

  put([[west, foot.north, 0], [west, top.north, height], [west, trench.south, height], [west, trench.south, 0]], LOOK.trenchWall);
  put([[east, trench.south, 0], [east, trench.south, height], [east, top.north, height], [east, foot.north, 0]], LOOK.trenchWall);
  put([[east, base.north, height - DECK_THICK_METRES], [west, base.north, height - DECK_THICK_METRES], [west, base.north, height], [east, base.north, height]], LOOK.steel);
  put([[west, trench.south, height - DECK_THICK_METRES], [west, base.north, height - DECK_THICK_METRES], [east, base.north, height - DECK_THICK_METRES], [east, trench.south, height - DECK_THICK_METRES]], LOOK.underDeck);
  DEFLECTOR.slice(1).forEach(([y, drop], k) => {
    const [fromY, fromDrop] = DEFLECTOR[k];
    const [fromZ, toZ] = [fromDrop, drop].map((fall) => Math.max(trench.floor, height + (fall * height) / 12.2));
    put([[west, fromY, fromZ], [east, fromY, fromZ], [east, y, toZ], [west, y, toZ]], LOOK.deflector);
  });
  level([west, east], [trench.south, foot.north], trench.floor, LOOK.trenchFloor);
  put([[west, foot.north, trench.floor], [east, foot.north, trench.floor], [FLARE_ENDS[1], trench.north, trench.floor], [FLARE_ENDS[0], trench.north, trench.floor]], LOOK.trenchFloor);

  const rampAt = (y) => Math.max(0, height - (top.south - y) * ramp.slope);
  const ends = [rampFoot(height), (rampFoot(height) + top.south) / 2, top.south];
  ends.slice(1).forEach((toY, k) => {
    const fromY = ends[k];
    const edge = (side, y, down) => [trench.middle + side * (ramp.halfWidth + (down ? rampAt(y) * ramp.sideRun : 0)), y, down ? 0 : rampAt(y)];
    put([edge(-1, fromY), edge(1, fromY), edge(1, toY), edge(-1, toY)], LOOK.slope);
    put([edge(1, fromY, true), edge(1, toY, true), edge(1, toY), edge(1, fromY)], LOOK.slope);
    put([edge(-1, toY, true), edge(-1, fromY, true), edge(-1, fromY), edge(-1, toY)], LOOK.slope);
  });
}

function addLanes({ strip }, path) {
  const padFor = (place) => PADS.find(({ at }) => Math.hypot(...subtract(place, at)) < 500);
  const lift = (place) => {
    const pad = padFor(place);
    const mound = pad ? padHeight(pad.height, PAD.trench.middle, Math.min(place[1] - pad.at[1], PAD.trench.south)) : 0;
    return mound > 0 ? mound + LYING_ABOVE_RAMP : LYING_ABOVE_GROUND;
  };
  const withPadEdges = path.flatMap((point, k) => {
    const next = path[k + 1];
    const foot = next && PADS.map(({ at, height }) => at[1] + rampFoot(height)).find((y) => padFor(next) && point[1] < y - 1 && next[1] > y + 1);
    return foot ? [point, between(point, next, (foot - point[1]) / (next[1] - point[1]))] : [point];
  });
  [-1, 1].forEach((side) => strip(withPadEdges, { halfWidth: CRAWLERWAY.laneHalfWidth, aside: side * CRAWLERWAY.laneFromMiddle, finishAt: ([, , height]) => (height > LYING_ABOVE_GROUND ? LOOK.laneOnPad : LOOK.lane), lift }));
}

const DOOR = { fromMiddle: 34, height: 139, width: 23.2, lowerHeight: 34.7, lowerWidth: 46.3, proud: 0.6 };
const FLAG = { fromMiddle: -42, bottom: 80, height: 63.7, width: 33.5, stripes: 13, cantonStripes: 7, cantonHeight: 25.5, starRows: 9, star: 0.9 };
const LOGO = { fromMiddle: 42, middle: 112, radius: 19 };
const LETTER_STROKES = { N: [[[0, 0], [0, 1]], [[0, 1], [0.7, 0]], [[0.7, 0], [0.7, 1]]], A: [[[0, 0], [0.38, 1]], [[0.38, 1], [0.76, 0]]], S: [[[0, 0], [0.6, 0]], [[0.6, 0], [0.6, 0.5]], [[0.6, 0.5], [0, 0.5]], [[0, 0.5], [0, 1]], [[0, 1], [0.6, 1]]] };

function addAssemblyBuilding({ box, face }) {
  const { middle, across, high, low } = ASSEMBLY;
  const along = [-across[1], across[0]];
  const at = (x, y) => [0, 1].map((axis) => middle[axis] + across[axis] * x + along[axis] * y);
  box({ middle, across, width: high.width, depth: high.depth }, [0, high.height], LOOK.siding, LOOK.roof);
  box({ middle: at(0, -(high.depth + low.depth) / 2), across, width: low.width, depth: low.depth }, [0, low.height], LOOK.siding, LOOK.roof);
  for (const side of [-1, 1]) {
    for (const bay of [-1, 1]) {
      const door = { across, width: 2 * DOOR.proud, middle: at((side * high.width) / 2, bay * DOOR.fromMiddle) };
      box({ ...door, depth: DOOR.width }, [0, DOOR.height], LOOK.door, LOOK.roof);
      box({ ...door, width: 4 * DOOR.proud, depth: DOOR.lowerWidth }, [0, DOOR.lowerHeight], LOOK.door, LOOK.roof);
    }
  }
  const painted = (outline, layer, finish) => face(outline.map(([x, z]) => [...at(x, -high.depth / 2 - PAINT_PROUD_METRES * layer), z]), finish);
  const oblong = (x, z, width, height, layer, finish) => painted([[x, z], [x + width, z], [x + width, z + height], [x, z + height]], layer, finish);
  addFlag(oblong);
  addLogo(painted);
}

function addFlag(oblong) {
  const left = FLAG.fromMiddle - FLAG.width / 2;
  const stripe = FLAG.width / FLAG.stripes;
  const top = FLAG.bottom + FLAG.height;
  for (let k = 0; k < FLAG.stripes; k++) oblong(left + k * stripe, FLAG.bottom, stripe, FLAG.height, 1, k % 2 ? LOOK.white : LOOK.flagRed);
  const cantonWidth = FLAG.cantonStripes * stripe;
  oblong(left, top - FLAG.cantonHeight, cantonWidth, FLAG.cantonHeight, 2, LOOK.flagBlue);
  for (let row = 0; row < 11; row++) {
    for (let k = row % 2; k < FLAG.starRows; k += 2) {
      oblong(left + ((k + 1) * cantonWidth) / 10 - FLAG.star / 2, top - ((row + 1) * FLAG.cantonHeight) / 12 - FLAG.star / 2, FLAG.star, FLAG.star, 3, LOOK.white);
    }
  }
}

function addLogo(painted) {
  const onDisc = (angle, share) => [LOGO.fromMiddle + Math.cos(angle) * LOGO.radius * share, LOGO.middle + Math.sin(angle) * LOGO.radius * share];
  const sides = 48;
  painted(Array.from({ length: sides }, (_, k) => onDisc((2 * Math.PI * k) / sides, 1)), 1, LOOK.logoBlue);
  const size = LOGO.radius * 0.5;
  const stroke = size * 0.13;
  let x = LOGO.fromMiddle - LOGO.radius * 0.83;
  for (const letter of 'NASA') {
    for (const [from, to] of LETTER_STROKES[letter]) {
      const ends = [from, to].map(([a, b]) => [x + a * size, LOGO.middle + (b - 0.5) * size]);
      const run = normalize(subtract(ends[1], ends[0]));
      const aside = [-run[1] * stroke, run[0] * stroke];
      const longer = ends.map((end, k) => add(end, scale(run, (k ? 1 : -1) * stroke)));
      painted([subtract(longer[0], aside), subtract(longer[1], aside), add(longer[1], aside), add(longer[0], aside)], 3, LOOK.white);
    }
    x += size * 0.9;
  }
  const swoosh = [[-0.95, -0.5], [0.12, 0.06], [0.95, 0.9], [0.2, 0.01]].map(([a, b]) => [LOGO.fromMiddle + a * LOGO.radius, LOGO.middle + b * LOGO.radius]);
  painted(swoosh, 2, LOOK.flagRed);
}

const CORRIDOR = { from: [-4500, -2572], to: [-4462, -2545], height: 12, halfWidth: 6 };

function addLaunchControl({ box, wall }) {
  const { middle, across, width, depth, height } = LAUNCH_CONTROL;
  const along = [-across[1], across[0]];
  const at = (x, y) => [0, 1].map((axis) => middle[axis] + across[axis] * x + along[axis] * y);
  box(LAUNCH_CONTROL, [0, height], LOOK.offices, LOOK.roof);
  wall(at(0.47 * width, depth / 2 + PAINT_PROUD_METRES), at(-0.47 * width, depth / 2 + PAINT_PROUD_METRES), [0.62 * height, 0.9 * height], LOOK.glass);
  const run = subtract(CORRIDOR.to, CORRIDOR.from);
  box({ middle: between(CORRIDOR.from, CORRIDOR.to, 0.5), across: normalize(run), width: Math.hypot(...run), depth: 2 * CORRIDOR.halfWidth }, [0, CORRIDOR.height], LOOK.offices, LOOK.roof);
}

const WATER_TOWERS = [[99.3, 117.8], [-1537.3, 2210.8]];
const WATER_TOWER = { height: 88.4, radius: 6.5, stem: 1.7, foot: 4.5, footHeight: 9 };
const TANKS = [[[-401, 248], [371, 233]], [[-2037.5, 2341], [-1266, 2324], [-1402, 2416]]];
const TANK = { radius: 11, clearance: 2.5, legs: 10, leg: 0.5 };
const LIGHTNING_TOWERS = [[-1741.9, 1978.1], [-1513.9, 2134.7], [-1783, 2163.3]];
const LIGHTNING_TOWER = { lattice: 146.4, height: 183, footHalf: 5.5, topHalf: 2, leg: 0.45, brace: 0.22, bays: 9, mast: 0.9 };

function addWaterTower({ column, ball }, place) {
  const { height, radius, stem, foot, footHeight } = WATER_TOWER;
  column(place, [0, footHeight], [foot, stem], LOOK.tank);
  column(place, [footHeight, height - 2 * radius + 1], [stem, stem], LOOK.tank);
  ball([...place, height - radius], radius, LOOK.tank);
}

function addTank({ ball, beam }, place) {
  const middle = TANK.clearance + TANK.radius;
  ball([...place, middle], TANK.radius, LOOK.tank);
  for (let k = 0; k < TANK.legs; k++) {
    const angle = (2 * Math.PI * k) / TANK.legs;
    const at = [place[0] + Math.cos(angle) * TANK.radius, place[1] + Math.sin(angle) * TANK.radius];
    beam([...at, 0], [...at, middle], TANK.leg, LOOK.tank);
  }
}

function addLightningTower({ beam, column }, [x, y]) {
  const { lattice, height, footHalf, topHalf, leg, brace, bays, mast } = LIGHTNING_TOWER;
  const corner = (k, share) => {
    const half = footHalf + (topHalf - footHalf) * share;
    return [x + [1, -1, -1, 1][k % 4] * half, y + [1, 1, -1, -1][k % 4] * half, lattice * share];
  };
  for (let k = 0; k < 4; k++) {
    beam(corner(k, 0), corner(k, 1), leg, LOOK.steel);
    for (let bay = 0; bay < bays; bay++) {
      beam(corner(k, bay / bays), corner(k + 1, (bay + 1) / bays), brace, LOOK.steel);
      beam(corner(k + 1, bay / bays), corner(k, (bay + 1) / bays), brace, LOOK.steel);
    }
  }
  column([x, y], [lattice, height], [mast, mast * 0.6], LOOK.white);
}

export function buildLaunchSite() {
  const site = createSiteBuilder();
  const { chunk, strip, finished } = site;
  ['A', 'B'].forEach((letter, k) => {
    chunk(`39${letter}`, { casts: true }, () => addPad(site, PADS[k]));
    chunk(`39${letter} tanks`, { casts: true }, () => {
      addWaterTower(site, WATER_TOWERS[k]);
      TANKS[k].forEach((place) => addTank(site, place));
    });
  });
  LIGHTNING_TOWERS.forEach((place, k) => chunk(`lightning tower ${k}`, { casts: true }, () => addLightningTower(site, place)));
  chunk('assembly building', { casts: true }, () => addAssemblyBuilding(site));
  chunk('launch control', { casts: true }, () => addLaunchControl(site));
  Object.entries({ A: CRAWLERWAY.toPadA, B: CRAWLERWAY.toPadB, VAB: CRAWLERWAY.aroundAssembly }).forEach(([name, path]) => chunk(`crawlerway ${name}`, { casts: false }, () => addLanes(site, path)));
  chunk('runway', { casts: false }, () => strip([RUNWAY.from, RUNWAY.to], { halfWidth: RUNWAY.halfWidth, finishAt: () => LOOK.runway }));
  chunk('tow way', { casts: false }, () => strip(TOW_WAY.path, { halfWidth: TOW_WAY.halfWidth, finishAt: () => LOOK.towWay }));
  return finished();
}
