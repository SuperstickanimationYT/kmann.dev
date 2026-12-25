import { add, scale, subtract } from './vectors.js';

const KG_PER_POUND = 0.45359237;
const METRES_PER_FOOT = 0.3048;
const KEROSENE_AND_OXYGEN_FIREBALL = { feet: 10.05, feetPower: 0.316, seconds: 0.196, secondsPower: 0.349 };
const MADE_UP_WIDEST_IN_THIN_AIR = 3;
const MADE_UP_DUST_CLOUD = { radiusPerPartM: 0.9, seconds: 0.9 };
const MADE_UP_SMOKE_LASTS_FIREBALLS = 2.6;
const MADE_UP_AIR_STOPS_WITHIN = { seconds: 0.6, atKgPerM3: 1.2 };
const MADE_UP_SPARKS_M_S = { slowest: 12, shareOfHit: 0.4, fastest: 120 };
const REACH_RADII = 2.6;
export const MOST_BLASTS = 6;
const JOINED_WITHIN = { ms: 60, shareOfBurn: 0.05 };

const fireballM = (fuelKg) => 0.5 * METRES_PER_FOOT * KEROSENE_AND_OXYGEN_FIREBALL.feet * (fuelKg / KG_PER_POUND) ** KEROSENE_AND_OXYGEN_FIREBALL.feetPower;
const fireballSeconds = (fuelKg) => KEROSENE_AND_OXYGEN_FIREBALL.seconds * (fuelKg / KG_PER_POUND) ** KEROSENE_AND_OXYGEN_FIREBALL.secondsPower;
const secondsSince = ({ ms }, now) => (now - ms) / 1000;
const lastingSeconds = ({ burnSeconds }) => MADE_UP_SMOKE_LASTS_FIREBALLS * burnSeconds;

export function blastOf({ holder, localKm, velocityMS, fuelKg, partM, hitMS, kgPerM3, seaLevels, gravityMS2, onGround, ms }) {
  const wider = Math.min(MADE_UP_WIDEST_IN_THIN_AIR, Math.max(seaLevels, Number.EPSILON) ** (-1 / 3));
  const dustM = MADE_UP_DUST_CLOUD.radiusPerPartM * partM;
  return {
    holder,
    localKm,
    velocityMS,
    ms,
    onGround,
    gravityMS2,
    fuelKg,
    partM,
    hitMS,
    kgPerM3,
    seaLevels,
    fire: fuelKg > 0 ? 1 : 0,
    air: Math.min(1, kgPerM3 / MADE_UP_AIR_STOPS_WITHIN.atKgPerM3),
    radiusM: Math.max(dustM, fuelKg > 0 ? fireballM(fuelKg) * wider : 0),
    burnSeconds: Math.max(MADE_UP_DUST_CLOUD.seconds, fuelKg > 0 ? fireballSeconds(fuelKg) : 0),
    sparksMS: Math.min(MADE_UP_SPARKS_M_S.fastest, MADE_UP_SPARKS_M_S.slowest + MADE_UP_SPARKS_M_S.shareOfHit * hitMS),
    seed: Math.random(),
  };
}

export const stillBlasting = (blast, ms) => secondsSince(blast, ms) >= 0 && secondsSince(blast, ms) < lastingSeconds(blast);

const goesOffWith = (blast) => (other) => other.holder === blast.holder && Math.abs(other.ms - blast.ms) < Math.max(JOINED_WITHIN.ms, 1000 * JOINED_WITHIN.shareOfBurn * other.burnSeconds) && 1000 * Math.hypot(...subtract(other.localKm, blast.localKm)) < other.radiusM + blast.radiusM;

function joinedBlast(first, second) {
  const larger = first.radiusM > second.radiusM ? first : second;
  return { ...blastOf({ ...larger, fuelKg: first.fuelKg + second.fuelKg, partM: Math.max(first.partM, second.partM), hitMS: Math.max(first.hitMS, second.hitMS) }), ms: first.ms, seed: first.seed };
}

export function withBlast(blasts, blast) {
  const joined = blasts.find(goesOffWith(blast));
  const going = blasts.filter((other) => other !== joined && stillBlasting(other, blast.ms));
  const newest = joined ? joinedBlast(joined, blast) : blast;
  const largest = going.sort((a, b) => b.radiusM - a.radiusM).slice(0, MOST_BLASTS - 1);
  return [...largest, newest];
}

function driftSeconds({ air }, seconds) {
  if (!air) return seconds;
  const stopping = MADE_UP_AIR_STOPS_WITHIN.seconds / air;
  return stopping * -Math.expm1(-seconds / stopping);
}

export const blastPlaceKm = (blast, ms) => add(blast.localKm, scale(blast.velocityMS, driftSeconds(blast, secondsSince(blast, ms)) / 1000));

export function blastSeen(blast, { offsetKm, up, fixedTo, ms }) {
  const seconds = secondsSince(blast, ms);
  return { ...blast, offsetKm, up, fixedTo, seconds, reachM: Math.max(REACH_RADII * blast.radiusM, blast.sparksMS * Math.min(seconds, blast.burnSeconds)) };
}
