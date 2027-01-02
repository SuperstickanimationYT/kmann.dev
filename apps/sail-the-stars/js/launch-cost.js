import { lowestOf, partContents, PARTS, rounded, specOf } from './rocket-stages.js';

export const MADE_UP_PRICES_M = {
  capsule: 12,
  tank: 1.2,
  storableTank: 1.5,
  engine: 1,
  vacuumEngine: 1.5,
  heavyEngine: 9,
  storableEngine: 1,
  separator: 0.5,
  sideSeparator: 0.2,
  heatShield: 1,
  parachute: 0.5,
  legs: 0.4,
  nosecone: 0.3,
  fins: 0.1,
  telescope: 4,
  solarPanel: 1,
  battery: 0.3,
  rtg: 30,
  reactionWheel: 1,
  antenna: 2,
};

export const MADE_UP_UNLOCK_PRICES_M = {
  sideSeparator: 5,
  legs: 5,
  nosecone: 5,
  fins: 5,
  battery: 5,
  telescope: 10,
  solarPanel: 10,
  reactionWheel: 10,
  antenna: 10,
  vacuumEngine: 15,
  heavyEngine: 40,
  rtg: 60,
};

const FLOWN_BLUEPRINT_SHARE = 0.5;
export const toTenths = (millions) => Math.round(millions * 10) / 10;

export const formatMoney = (millions) => `$${toTenths(millions)}\u00a0M`;

const priceOf = (part) => (MADE_UP_PRICES_M[part.type] * part.copies * specOf(part).heightM) / PARTS[part.type].heightM;

export function launchPriceM(parts, flownBefore) {
  const newPriceM = parts.reduce((sum, part) => sum + priceOf(part), 0);
  return toTenths(newPriceM * (flownBefore ? FLOWN_BLUEPRINT_SHARE : 1));
}

export function blueprintOf(parts) {
  const lowestM = lowestOf(parts);
  return parts.map((part) => partContents({ ...part, y: rounded(part.y - lowestM) })).sort().join('');
}
