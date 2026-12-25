import { toleratesMS } from './part-strength.js';
import { cylindersOf, heaviestOf, piecesOf, singles } from './rocket-pieces.js';
import { attachedEntries, copiesBuilt, specOf } from './rocket-stages.js';
import { add, scale } from './vectors.js';

const TOUCHING_M = 0.05;

export const spotOf = ({ id, placeIndex }) => `${id} ${placeIndex}`;

function metresOutside({ x, y, radiusM, bottomZ, topZ }, [px, py, pz]) {
  return Math.hypot(Math.max(0, Math.hypot(px - x, py - y) - radiusM), Math.max(0, bottomZ - pz, pz - topZ));
}

const metresFrom = (part, bottomM, point) => Math.min(...cylindersOf([part], bottomM).map((cylinder) => metresOutside(cylinder, point)));

export const partNearest = (parts, bottomM, point) => parts.reduce((best, part) => (metresFrom(part, bottomM, point) < metresFrom(best, bottomM, point) ? part : best));

function partsAtCorner(corner, parts, bottomM) {
  const touching = parts.filter((part) => metresFrom(part, bottomM, corner) < TOUCHING_M);
  return touching.length ? touching : [partNearest(parts, bottomM, corner)];
}

export const partsAtCorners = (corners, parts, bottomM) => [...new Set(corners.flatMap((corner) => partsAtCorner(corner, parts, bottomM)))];

export const cornerStrengths = (corners, parts, bottomM) => new Map(corners.map((corner) => [corner, Math.max(...partsAtCorner(corner, parts, bottomM).map(({ type }) => toleratesMS(type)))]));

export function middleOf(parts, bottomM) {
  const cylinders = cylindersOf(parts, bottomM);
  return cylinders.reduce((sum, { x, y, bottomZ, topZ }) => add(sum, scale([x, y, (bottomZ + topZ) / 2], 1 / cylinders.length)), [0, 0, 0]);
}

export const widestOf = (parts) => Math.max(...parts.flatMap((part) => [specOf(part).widthM, specOf(part).heightM]));

export const propellantOf = (parts) => parts.reduce((sum, { fuelKg, strandedKg, rcsKg }) => sum + fuelKg + strandedKg + rcsKg, 0);

export const dryKgOf = (parts) => parts.reduce((sum, part) => sum + specOf(part).kg, 0);

function keepOnly(vehicle, kept) {
  for (const entry of attachedEntries(vehicle)) {
    const mine = kept.filter(({ id }) => id === entry.id);
    if (!mine.length) vehicle.attached.delete(entry.id);
    if (!mine.length || mine.length === entry.copies) continue;
    const share = mine.length / entry.copies;
    vehicle.entries[entry.id] = { ...entry, copies: mine.length, left: { of: copiesBuilt(entry), places: mine.map(({ placeIndex }) => placeIndex) }, fuelKg: entry.fuelKg * share, strandedKg: entry.strandedKg * share, rcsKg: entry.rcsKg * share };
  }
}

export const partsOf = (vehicle) => attachedEntries(vehicle).flatMap(singles);

const topOf = (part) => part.y + specOf(part).heightM;

export function breakOff(vehicle, lostSpots) {
  const parts = partsOf(vehicle);
  const lost = parts.filter((part) => lostSpots.has(spotOf(part)));
  const pieces = piecesOf(parts.filter((part) => !lost.includes(part)));
  if (!pieces.length) return { lost, loose: [], gone: true };
  const kept = pieces.find((piece) => piece.some(({ id, type }) => id === vehicle.root && type === 'capsule')) ?? heaviestOf(pieces);
  keepOnly(vehicle, kept);
  if (!kept.some(({ id }) => id === vehicle.root)) vehicle.root = kept.reduce((highest, part) => (topOf(part) > topOf(highest) ? part : highest)).id;
  return { lost, loose: pieces.filter((piece) => piece !== kept), gone: false };
}

