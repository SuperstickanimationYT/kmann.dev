import { MADE_UP_TANK_LENGTHS, PARTS, rounded, SQUARE_M } from './rocket-stages.js';

const SIZES_BEFORE_SQUARES = {
  capsule: [3.7, 3.5],
  tank: [3.7, 4],
  engine: [1.2, 2.4],
  separator: [3.7, 0.4],
  sideSeparator: [0.4, 1.2],
  heatShield: [3.7, 0.5],
  parachute: [1.2, 0.8],
  legs: [1, 3],
  telescope: [0.4, 0.9],
  solarPanel: [3, 2],
  battery: [0.4, 0.3],
  rtg: [0.42, 1.14],
  reactionWheel: [0.5, 0.6],
  antenna: [3, 1.4],
};
const TOUCHING_M = 0.01;

const shared = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > TOUCHING_M;
const same = (a, b) => Math.abs(a - b) < TOUCHING_M;

const inSquares = (metres) => Math.round(metres / SQUARE_M);
const tankTallM = ({ lengthM }) => lengthM ?? SIZES_BEFORE_SQUARES.tank[1];
const halfSquares = (squares) => Math.round(squares * 2) / 2;

const wholeSquaresFrom = (start, height) => start + Math.round(height - start);

function tankSquares(tank, parts) {
  let belowM = 0;
  let lowest = tank;
  const under = () => parts.find((part) => part.type === 'tank' && part.x === tank.x && part.copies === tank.copies && same(part.y + tankTallM(part), lowest.y));
  for (let next = under(); next; next = under()) {
    lowest = next;
    belowM += tankTallM(next);
  }
  const { shortest, longest } = MADE_UP_TANK_LENGTHS;
  return Math.min(longest, Math.max(shortest, inSquares(belowM + tankTallM(tank)) - inSquares(belowM)));
}

function measured(part, _, parts) {
  const [widthM, heightM] = SIZES_BEFORE_SQUARES[part.type];
  const tallM = part.type === 'tank' ? tankTallM(part) : heightM;
  const { widthM: wideNowM, heightM: tallNowM } = PARTS[part.type];
  return {
    part,
    old: { left: part.x - widthM / 2, right: part.x + widthM / 2, bottom: part.y, top: part.y + tallM, wide: widthM },
    wide: inSquares(wideNowM),
    tall: part.type === 'tank' ? tankSquares(part, parts) : halfSquares(tallNowM / SQUARE_M),
    x: null,
    y: null,
  };
}


function joint({ old: from }, { old: to }) {
  if (shared(from.left, from.right, to.left, to.right)) {
    if (same(to.bottom, from.top)) return 'above';
    if (same(to.top, from.bottom)) return 'below';
  }
  if (!shared(from.bottom, from.top, to.bottom, to.top)) return null;
  if (same(to.left, from.right)) return 'outside';
  return same(to.right, from.left) ? 'inside' : null;
}

const narrowestRing = ({ part, wide }) => (part.copies > 1 ? Math.ceil((wide / Math.sin(Math.PI / part.copies)) - TOUCHING_M) / 2 : 0);

function stackedAcross(from, to) {
  const apart = to.part.x - from.part.x;
  if (same(apart, 0)) return from.x;
  const narrower = to.old.wide < from.old.wide ? to : from;
  return Math.max(narrowestRing(to), halfSquares(from.x + (apart * narrower.wide) / narrower.old.wide));
}

function heightOnCore(core, oldY) {
  const marks = core.flatMap(({ old, y, tall }) => [[old.bottom, y], [old.top, y + tall]]).sort((a, b) => a[0] - b[0]);
  if (!marks.length) return oldY / SQUARE_M;
  const above = marks.findIndex(([was]) => was >= oldY - TOUCHING_M);
  if (above === 0) return marks[0][1] + (oldY - marks[0][0]) / SQUARE_M;
  if (above < 0) return marks.at(-1)[1] + (oldY - marks.at(-1)[0]) / SQUARE_M;
  const [[wasLow, low], [wasHigh, high]] = [marks[above - 1], marks[above]];
  return wasHigh - wasLow < TOUCHING_M ? high : low + ((oldY - wasLow) / (wasHigh - wasLow)) * (high - low);
}

function placeBeside(from, to, how, core) {
  if (how === 'above' || how === 'below') {
    to.x = stackedAcross(from, to);
    to.y = how === 'above' ? from.y + from.tall : from.y - to.tall;
    return;
  }
  const reach = (from.wide + to.wide) / 2;
  to.x = Math.max(narrowestRing(to), from.x + (how === 'outside' ? reach : -reach));
  const level = wholeSquaresFrom(from.y, heightOnCore(core, to.old.bottom));
  to.y = Math.min(from.y + from.tall - 1, Math.max(from.y - to.tall + 1, level));
}

function spreadFrom(placed, all, core, allowed) {
  for (const from of placed) {
    for (const to of all) {
      const how = to.x === null ? joint(from, to) : null;
      if (!how || !allowed(to, how)) continue;
      placeBeside(from, to, how, core);
      placed.push(to);
    }
  }
}

export function rocketInSquares(design) {
  if (!Array.isArray(design?.parts) || !design.parts.every((part) => SIZES_BEFORE_SQUARES[part?.type])) return null;
  const all = design.parts.map(measured);
  const root = all.find(({ part }) => part.type === 'capsule') ?? all.reduce((top, one) => (one.old.top > top.old.top ? one : top), all[0]);
  if (!root) return null;
  root.x = halfSquares(root.part.x / SQUARE_M);
  root.y = 0;
  const core = [root];
  spreadFrom(core, all, core, (to, how) => to.part.x === 0 && (how === 'above' || how === 'below'));
  spreadFrom([...core], all, core, () => true);
  for (const loose of all.filter(({ x }) => x === null)) {
    loose.x = Math.max(narrowestRing(loose), halfSquares(loose.part.x / SQUARE_M));
    loose.y = wholeSquaresFrom(core.at(-1).y, heightOnCore(core, loose.old.bottom));
  }
  const lowest = Math.min(...all.map(({ y }) => y));
  const parts = all.map(({ part, x, y, tall }) => {
    const { lengthM, ...kept } = part;
    const placed = { ...kept, x: rounded(x * SQUARE_M), y: rounded((y - lowest) * SQUARE_M) };
    return part.type === 'tank' ? { ...placed, lengthM: rounded(tall * SQUARE_M) } : placed;
  });
  return { ...design, parts };
}
