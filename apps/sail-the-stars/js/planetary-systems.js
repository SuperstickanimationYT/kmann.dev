import { KNOWN_BLACK_HOLES } from './black-holes.js';
import { blackHoleSystem, EXOPLANET_HOSTS, hasMadeUpCivilization, madeUpSystem, PULSAR_HOSTS } from './exoplanets.js';
import { DEGREES, frameToEquatorial, SUN_POSITION } from './milky-way.js';
import { KM_PER_PC, orbitPaths, placeBodies, placesFromSunKm, planetFromSunKm } from './solar-system.js';
import { hashCell, KIND, MILKY_WAY_TAG, simulatedStarName } from './stars.js';
import { dot, scale, subtract } from './vectors.js';
import { withWormholes } from './wormholes.js';

export const SYSTEM_REACH_PC = 0.05;
const AU_PER_PC = 206265;
const FARTHEST_COMPANION_PC = 0.05;
const POSITION_STEPS_PER_PC = 4096;
const NEAREST_SEARCH_PC = 8;
const FARTHEST_SEARCH_PC = 128;
const HANDOVER_PULL_RATIO = 2;

export const SOLAR_SYSTEM = withWormholes({ name: 'Sun', position: SUN_POSITION, light: [1, 1, 1], place: placeBodies, placesKm: placesFromSunKm, planetFromStarKm: planetFromSunKm, paths: orbitPaths });

const epochPosition = (star) => star.present ?? star.position;
const seedOf = (star) => hashCell(...epochPosition(star).map((value) => Math.round(value * POSITION_STEPS_PER_PC)), 60013);
const systemOfHole = (star) => blackHoleSystem(star, seedOf(star));

const others = [...EXOPLANET_HOSTS.map(withWormholes), ...PULSAR_HOSTS, ...KNOWN_BLACK_HOLES.map(systemOfHole)];
const byName = new Map([SOLAR_SYSTEM, ...others].map((system) => [system.name, system]));

const distanceBetween = (a, b) => Math.hypot(...subtract(a, b));
export const withinSystem = (system, camera) => distanceBetween(camera, system.position) <= SYSTEM_REACH_PC;

export function systemNear(camera) {
  let nearest = null;
  for (const system of byName.values()) {
    if (withinSystem(system, camera) && (!nearest || distanceBetween(camera, system.position) < distanceBetween(camera, nearest.position))) nearest = system;
  }
  return nearest;
}

const sunsIn = ({ hole, pulsar, solarMasses }) => hole?.suns ?? pulsar?.suns ?? solarMasses;
const pullOf = (body, offsetPc) => sunsIn(body) / dot(offsetPc, offsetPc);

function pullOfStars(system, bodies, camera) {
  const fromPrimary = subtract(camera, system.position);
  const stars = bodies.filter(({ kind }) => kind === 'star');
  return stars.reduce((sum, star) => sum + pullOf(star, subtract(fromPrimary, scale(star.fromSunKm, 1 / KM_PER_PC))), 0);
}

export function systemPullingHarder(current, bodies, camera) {
  let strongest = HANDOVER_PULL_RATIO * pullOfStars(current, bodies, camera);
  let puller = null;
  for (const system of others) {
    if (system === current || !withinSystem(system, camera)) continue;
    const pull = pullOf(system.star, subtract(camera, system.position));
    if (pull > strongest) [strongest, puller] = [pull, system];
  }
  return puller;
}

export const systemNamed = (name) => byName.get(name);
export const systemOf = (body) => (body.host ? systemNamed(body.host) : SOLAR_SYSTEM);
export const otherSystems = () => others;

let starsNearSun = [];
export function knowStarsNearSun(stars) {
  starsNearSun = stars;
}

function companionAu(star) {
  const position = epochPosition(star);
  const alongside = starsNearSun.filter((other) => Math.abs(other.present[0] - position[0]) < FARTHEST_COMPANION_PC);
  let nearest = Infinity;
  for (const other of alongside) {
    const distance = distanceBetween(other.present, position);
    if (distance > 0 && distance < Math.min(nearest, FARTHEST_COMPANION_PC)) nearest = distance;
  }
  return nearest * AU_PER_PC;
}

const padded = (value) => String(Math.floor(value)).padStart(2, '0');
const sexagesimal = (seconds) => padded(seconds / 3600) + padded((seconds / 60) % 60) + padded(seconds % 60);

function skyName(star) {
  const [x, y, z] = frameToEquatorial(subtract(epochPosition(star), SUN_POSITION));
  const ra = (Math.atan2(y, x) / DEGREES + 360) % 360;
  const dec = Math.atan2(z, Math.hypot(x, y)) / DEGREES;
  return `Star J${sexagesimal((ra / 15) * 3600)}${dec < 0 ? '−' : '+'}${sexagesimal(Math.abs(dec) * 3600)}`;
}

const simulatedName = (star) => simulatedStarName(MILKY_WAY_TAG, seedOf(star));

const nameOf = (star) => star.host ?? star.name ?? (star.kind === KIND.field ? simulatedName(star) : skyName(star));
const SIMULATED_KINDS = [KIND.field, KIND.galaxy];
const drawnFor = (star) => ({ seed: seedOf(star), companionAu: companionAu(star), simulated: SIMULATED_KINDS.includes(star.kind) });

export const civilizedPlanet = (system) => system.planets.find(({ civilization }) => civilization);
const hasCivilization = (star) => {
  const known = systemNamed(nameOf(star));
  return known ? Boolean(civilizedPlanet(known)) : !star.hole && hasMadeUpCivilization(star, drawnFor(star));
};

export function nearestCivilization(camera, starsWithin) {
  const elsewhere = (system) => !withinSystem(system, camera);
  for (let reach = NEAREST_SEARCH_PC; reach <= FARTHEST_SEARCH_PC; reach *= 2) {
    const found = starsWithin(reach).filter(elsewhere).find(hasCivilization);
    if (found) return systemAround(found);
  }
  const known = others.filter((system) => civilizedPlanet(system) && elsewhere(system));
  return known.reduce((nearest, system) => (distanceBetween(system.position, camera) < distanceBetween(nearest.position, camera) ? system : nearest));
}

export function systemAround(star) {
  const name = nameOf(star);
  const known = systemNamed(name);
  if (known) return known;
  const made = star.hole ? systemOfHole(star) : madeUpSystem({ ...star, name }, drawnFor(star));
  others.push(made);
  byName.set(name, made);
  return made;
}
