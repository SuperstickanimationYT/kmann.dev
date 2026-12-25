import { inertiaOf } from './rocket-attitude.js';
import { FEET_BELOW_ORIGIN_M } from './rocket-model.js';
import { attachedEntries, copiesAroundRocket, inMiddle, isPlate, massKg, placesOf, shapeOf, specOf, touching } from './rocket-stages.js';
import { solidOf } from './rigid-bodies.js';

const SAME_M = 0.01;
const PLATE_COLUMNS = 5;

const loose = (entries) => {
  const numbered = entries.map((entry, id) => ({ ...entry, id }));
  return { entries: numbered, attached: new Set(numbered.map(({ id }) => id)) };
};

const placeOf = ({ x, angle }) => [x * Math.cos(angle), x * Math.sin(angle)];

export function singles(entry) {
  const share = 1 / entry.copies;
  return placesOf(entry).map(({ place, facing, side }, k) => ({ ...entry, copies: 1, left: undefined, placeIndex: entry.left?.places[k] ?? k, around: undefined, x: Math.hypot(...place), angle: Math.atan2(place[1], place[0]), facing, side, fuelKg: entry.fuelKg * share, strandedKg: entry.strandedKg * share, rcsKg: entry.rcsKg * share, whole: entry }));
}

function sidesApart(a, b) {
  const turn = Math.abs(a.side - b.side) % (2 * Math.PI);
  return Math.min(turn, 2 * Math.PI - turn);
}

const sameSide = (a, b) => inMiddle(a.whole) || inMiddle(b.whole) || sidesApart(a, b) < Math.PI / Math.max(copiesAroundRocket(a.whole), copiesAroundRocket(b.whole));

export const connectedPieces = (entries) => piecesOf(entries.flatMap(singles));

export const kgOfParts = (parts) => massKg(loose(parts));

export const heaviestOf = (pieces) => pieces.reduce((heaviest, piece) => (kgOfParts(piece) > kgOfParts(heaviest) ? piece : heaviest));

export function piecesOf(parts) {
  const left = new Set(parts);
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
  if (!isPlate(part.type)) return [{ outwardM: 0, radiusM: widthM / 2 }];
  const radiusM = widthM / PLATE_COLUMNS / 2;
  return Array.from({ length: PLATE_COLUMNS }, (_, k) => ({ outwardM: (2 * k + 1) * radiusM - widthM / 2, radiusM }));
}

export function cylindersOf(parts, bottomM) {
  const cylinders = parts.flatMap((part) => columnsOf(part).map(({ outwardM, radiusM }) => {
    const [x, y] = placeOf(part);
    const bottomZ = part.y - bottomM - FEET_BELOW_ORIGIN_M;
    return { x: x + outwardM * Math.cos(part.facing), y: y + outwardM * Math.sin(part.facing), radiusM, bottomZ, topZ: bottomZ + specOf(part).heightM };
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
