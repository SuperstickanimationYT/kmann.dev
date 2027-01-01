import { longestRadiusKm } from './solar-system.js';
import { lattice } from './terrain.js';
import { DAYLIGHT_SUN_HEIGHTS, FLASH_SECONDS, flashStrength, MOST_FLASHES_SHOWN, smoothstep } from './thunderstorms.js';
import { dot, normalize, subtract } from './vectors.js';

const DEGREES = Math.PI / 180;
const MS_PER_DAY = 86400000;
const SLOT_SECONDS = 6;
const DIMMEST_FLASH = 0.35;
const CALMEST_STORM = 0.6;
const FADES_FROM_KM = 400000;
export const GIANT_LIGHTNING_SEEN_WITHIN_KM = 600000;
const DENSE_RINGS_FROM_KM = 91975;
const SEEDS = { longitude: 6490, latitude: 6491, liveliness: 6492, happens: 6493, starts: 6494, east: 6495, north: 6496, brightness: 6497, spread: 6498 };

const STORMY_GIANTS = {
  Jupiter: [
    { storms: 60, lastDays: 4, reachKm: 700, flashesPerSecond: 8, halfWidthsKm: [45, 80], belts: [[0.36, 50, 7], [0.24, -50, 7], [0.16, 68, 7], [0.1, -66, 6], [0.09, 14, 3], [0.05, -15, 3]] },
  ],
  Saturn: [
    { storms: 1, lastDays: 120, reachKm: 1000, flashesPerSecond: 1.5 / 60, halfWidthsKm: [85, 130], belts: [[1, -35, 1]] },
    { storms: 32, lastDays: 400, reachKm: 400, flashesPerSecond: 5, halfWidthsKm: [85, 130], belts: [[1, 35, 2]], within: { longitude: 120, degrees: 12 }, from: Date.UTC(2010, 11, 5), until: Date.UTC(2011, 7, 28) },
  ],
};

export const hasLightning = ({ name }) => name in STORMY_GIANTS;

function latitudeIn(belts, roll, place) {
  let left = roll;
  const [, middle, halfWidth] = belts.find(([share]) => (left -= share) <= 0) ?? belts.at(-1);
  return (middle + halfWidth * (2 * place - 1)) * DEGREES;
}

function surfaceAt(body, latitude, longitude) {
  const equatorKm = longestRadiusKm(body);
  const poleShare = 1 - body.flattening;
  const up = [Math.cos(latitude) * Math.cos(longitude), Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude)];
  const along = equatorKm / Math.hypot(up[0], up[1], poleShare * up[2]);
  return { up, placeKm: [along * up[0], along * up[1], along * poleShare * poleShare * up[2]] };
}

function behindRings({ rings, ringOuterKm }, cameraLocalKm, placeKm) {
  if (!rings || cameraLocalKm[2] * placeKm[2] >= 0) return false;
  const share = cameraLocalKm[2] / (cameraLocalKm[2] - placeKm[2]);
  const crossedKm = Math.hypot(...[0, 1].map((axis) => cameraLocalKm[axis] + share * (placeKm[axis] - cameraLocalKm[axis])));
  return crossedKm > DENSE_RINGS_FROM_KM && crossedKm < ringOuterKm;
}

export function createGiantLightning() {
  let seconds = 0;

  function stormOf(group, key, ms) {
    const life = Math.floor(ms / (group.lastDays * MS_PER_DAY) + key / group.storms);
    const roll = (seed) => lattice(key, life, 0, seed);
    const { longitude, degrees } = group.within ?? { longitude: 0, degrees: 180 };
    return {
      latitude: latitudeIn(group.belts, lattice(key, life, 1, SEEDS.latitude), roll(SEEDS.latitude)),
      longitude: (longitude + degrees * (2 * roll(SEEDS.longitude) - 1)) * DEGREES,
      liveliness: CALMEST_STORM + (1 - CALMEST_STORM) * 2 * roll(SEEDS.liveliness),
    };
  }

  function flashOf(body, group, key, ms) {
    const slot = Math.floor(seconds / SLOT_SECONDS);
    const roll = (seed) => lattice(key, slot, group.storms, seed);
    const age = seconds - slot * SLOT_SECONDS - roll(SEEDS.starts) * (SLOT_SECONDS - FLASH_SECONDS);
    if (age < 0 || age >= FLASH_SECONDS) return null;
    const storm = stormOf(group, key, ms);
    if (roll(SEEDS.happens) >= ((SLOT_SECONDS * group.flashesPerSecond) / group.storms) * storm.liveliness) return null;
    const reach = group.reachKm / body.radiusKm;
    const latitude = storm.latitude + reach * (2 * roll(SEEDS.north) - 1);
    const longitude = storm.longitude + (reach * (2 * roll(SEEDS.east) - 1)) / Math.cos(latitude);
    const [narrowest, widest] = group.halfWidthsKm;
    return {
      ...surfaceAt(body, latitude, longitude),
      halfWidthKm: narrowest + (widest - narrowest) * roll(SEEDS.spread),
      strength: flashStrength(age) * (DIMMEST_FLASH + (1 - DIMMEST_FLASH) * roll(SEEDS.brightness)),
    };
  }

  function flashesSeenFrom(body, cameraLocalKm, { ms, passedSeconds, sunLocal }) {
    seconds += passedSeconds;
    const shownShare = 1 - smoothstep([FADES_FROM_KM, GIANT_LIGHTNING_SEEN_WITHIN_KM], Math.hypot(...cameraLocalKm));
    const facing = ({ up, placeKm }) => dot(up, normalize(subtract(cameraLocalKm, placeKm))) > 0;
    return STORMY_GIANTS[body.name]
      .filter(({ from = -Infinity, until = Infinity }) => ms >= from && ms < until)
      .flatMap((group) => Array.from({ length: group.storms }, (_, key) => flashOf(body, group, key, ms)))
      .filter((flash) => flash && facing(flash) && !behindRings(body, cameraLocalKm, flash.placeKm))
      .map((flash) => ({ ...flash, strength: flash.strength * shownShare * (1 - smoothstep(DAYLIGHT_SUN_HEIGHTS, dot(flash.up, sunLocal))) }))
      .filter(({ strength }) => strength > 0)
      .sort((a, b) => b.strength - a.strength)
      .slice(0, MOST_FLASHES_SHOWN);
  }

  return { flashesSeenFrom };
}
