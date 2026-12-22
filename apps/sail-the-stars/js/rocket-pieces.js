import { inertiaOf } from './rocket-attitude.js';
import { copyAngles, FEET_BELOW_ORIGIN_M } from './rocket-model.js';
import { attachedEntries, massKg, shapeOf, specOf, touching } from './rocket-stages.js';
import { solidOf } from './rigid-bodies.js';

const SAME_M = 0.01;
const PANEL_COLUMNS = 5;

const loose = (entries) => {
  const numbered = entries.map((entry, id) => ({ ...entry, id }));
  return { entries: numbered, attached: new Set(numbered.map(({ id }) => id)) };
};

const placeOf = ({ x, angle }) => [x * Math.cos(angle), x * Math.sin(angle)];

function singles(entry) {
  const share = 1 / entry.copies;
  return copyAngles(entry).map((angle) => ({ ...entry, copies: 1, angle, fuelKg: entry.fuelKg * share, strandedKg: entry.strandedKg * share, rcsKg: entry.rcsKg * share, whole: entry }));
}

function angleApart(a, b) {
  const turn = Math.abs(a.angle - b.angle) % (2 * Math.PI);
  return Math.min(turn, 2 * Math.PI - turn);
}

const sameSide = (a, b) => !a.x || !b.x || angleApart(a, b) < Math.PI / Math.max(a.whole.copies, b.whole.copies);

export function connectedPieces(entries) {
  const left = new Set(entries.flatMap(singles));
  const pieces = [];
  while (left.size) {
    const piece = [left.values().next().value];
    left.delete(piece[0]);
    for (const part of piece) {
      for (const other of left) {
        if (!sameSide(part, other) || !touching(part.whole, other.whole)) continue;
        left.delete(other);
        piece.push(other);
      }
    }
    pieces.push(piece);
  }
  return pieces;
}

function columnsOf(part) {
  const { widthM } = specOf(part);
  if (part.type !== 'solarPanel') return [{ x: part.x, radiusM: widthM / 2 }];
  const radiusM = widthM / PANEL_COLUMNS / 2;
  return Array.from({ length: PANEL_COLUMNS }, (_, k) => ({ x: part.x - widthM / 2 + (2 * k + 1) * radiusM, radiusM }));
}

function cylindersOf(parts, bottomM) {
  const cylinders = parts.flatMap((part) => columnsOf(part).map(({ x, radiusM }) => {
    const [cx, cy] = placeOf({ x, angle: part.angle });
    const bottomZ = part.y - bottomM - FEET_BELOW_ORIGIN_M;
    return { x: cx, y: cy, radiusM, bottomZ, topZ: bottomZ + specOf(part).heightM };
  }));
  const merged = [];
  for (const cylinder of cylinders.sort((a, b) => a.bottomZ - b.bottomZ)) {
    const below = merged.find((other) => Math.abs(other.topZ - cylinder.bottomZ) < SAME_M && Math.abs(other.radiusM - cylinder.radiusM) < SAME_M && Math.hypot(other.x - cylinder.x, other.y - cylinder.y) < SAME_M);
    if (below) below.topZ = cylinder.topZ;
    else merged.push(cylinder);
  }
  return merged;
}

function sidewaysCentre(parts) {
  const kgOf = (part) => massKg(loose([part]));
  const kg = parts.reduce((sum, part) => sum + kgOf(part), 0);
  return parts.reduce(([x, y], part) => {
    const [px, py] = placeOf(part);
    const share = kgOf(part) / kg;
    return [x + share * px, y + share * py];
  }, [0, 0]);
}

export function rigidOf(parts, bottomM) {
  const [x, y] = sidewaysCentre(parts);
  const ownAxis = loose(parts.map((part) => ({ ...part, x: Math.hypot(placeOf(part)[0] - x, placeOf(part)[1] - y) })));
  const { centreM, momentsKgM2 } = inertiaOf(ownAxis);
  return { kg: massKg(ownAxis), momentsKgM2, ownAxis, solid: solidOf(cylindersOf(parts, bottomM), [x, y, centreM - bottomM - FEET_BELOW_ORIGIN_M]) };
}

export const rigidRocket = (vehicle, bottomM) => rigidOf(attachedEntries(vehicle).flatMap(singles), bottomM);

export function dragShapeOf(parts, ownAxis) {
  const wholes = [...new Set(parts.map(({ whole }) => whole))];
  const complete = wholes.reduce((sum, { copies }) => sum + copies, 0) === parts.length;
  return shapeOf(complete ? loose(wholes) : ownAxis);
}
