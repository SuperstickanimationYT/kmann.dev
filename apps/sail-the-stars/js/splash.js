import { scale, subtract } from './vectors.js';

export const SPLASHES_DRAWN = 4;

const WATER_KG_PER_M3 = 1000;
const MADE_UP_CRATER_ENERGY_SHARE = 0.5;
const SMALLEST_CRATER_M = 0.3;
const RINGS_FADE_BETWEEN = [80, 160];
const MADE_UP_FOAM_SECONDS_PER_ROOT_M = 12;
export const MADE_UP_CROWN_CRATERS = 1.6;
export const MADE_UP_JET_CRATERS = 2.4;
export const JET_STARTS_AFTER = 1.2;
const REACH_CRATERS = 5;

const craterSeconds = ({ craterM, gravityMS2 }) => Math.sqrt(craterM / gravityMS2);
const secondsSince = (splash, ms) => (ms - splash.ms) / 1000;
const ringsLeft = (splash, ms) => {
  const [from, to] = RINGS_FADE_BETWEEN;
  return Math.min(1, Math.max(0, (to - secondsSince(splash, ms) / craterSeconds(splash)) / (to - from)));
};

export function splashOf({ body, localKm, kg, speedMS, gravityMS2, ms }) {
  if (gravityMS2 <= 0) return null;
  const joules = 0.5 * kg * speedMS ** 2;
  const craterM = ((4 * MADE_UP_CRATER_ENERGY_SHARE * joules) / (Math.PI * WATER_KG_PER_M3 * gravityMS2)) ** 0.25;
  return craterM >= SMALLEST_CRATER_M ? { holder: body.name, localKm, craterM, gravityMS2, ms, seed: (ms % 1000) / 1000 } : null;
}

export const stillSplashing = (splash, ms) => secondsSince(splash, ms) >= 0 && ringsLeft(splash, ms) > 0;

export const sprayReachM = ({ craterM }) => REACH_CRATERS * craterM;

export function sprayFlying(splash, ms) {
  const { craterM, gravityMS2 } = splash;
  const jetSeconds = JET_STARTS_AFTER * craterSeconds(splash) + 2 * Math.sqrt((2 * MADE_UP_JET_CRATERS * craterM) / gravityMS2);
  return secondsSince(splash, ms) < jetSeconds;
}

export function splashesOnWater(splashes, bodyName, ms) {
  return splashes.filter((splash) => splash.holder === bodyName && stillSplashing(splash, ms)).slice(-SPLASHES_DRAWN).map((splash) => ({
    localKm: splash.localKm,
    craterM: splash.craterM,
    waves: [secondsSince(splash, ms), splash.gravityMS2, ringsLeft(splash, ms), secondsSince(splash, ms) / (MADE_UP_FOAM_SECONDS_PER_ROOT_M * Math.sqrt(splash.craterM))],
  }));
}

export function splashUniforms(splashes = [], cameraLocalKm) {
  const places = new Float32Array(4 * SPLASHES_DRAWN);
  const waves = new Float32Array(4 * SPLASHES_DRAWN);
  splashes.forEach((splash, k) => {
    places.set([...scale(subtract(splash.localKm, cameraLocalKm), 1000), splash.craterM], 4 * k);
    waves.set(splash.waves, 4 * k);
  });
  return { count: splashes.length, places, waves };
}

export const sprayOf = (splash, { offsetKm, up, fixedTo, ms }) => ({ offsetKm, up, fixedTo, seconds: secondsSince(splash, ms), craterM: splash.craterM, gravityMS2: splash.gravityMS2, seed: splash.seed, reachM: sprayReachM(splash) });
