import { LAP_CLOCK_SECONDS } from './lanes.js';
import { conditionsAt, wrapped } from './traffic.js';

const WHOLE_DISTRICTS_FROM_KM = 0.8;
const SOLID_CARS_KM = 0.35;
const CARS_SEEN_KM = { day: 2, night: 0.6 };
const EVERY_CAR_KM = 0.7;
const LIGHTS_SEEN_KM = 6.5;
const LIGHTS_SEEN_FROM_STREET_KM = 2.5;
const LIGHTS_REACH_PER_ALTITUDE = 5;
const EVERY_LIGHT_KM = 0.45;
export const STREETS = { cellsAcross: 1, reachMetres: LIGHTS_SEEN_KM * 1000 };
export const NO_STREETS = { cars: [], distantCars: [], lights: [] };

const apartKm = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function streetsSeen(tiles, ground, { withinView, sun, ms }) {
  const { dark, busy } = conditionsAt(ground, { sun, ms });
  if (!busy) return NO_STREETS;
  const camera = ground.cameraLocalKm;
  const carsSeenKm = CARS_SEEN_KM.day + (CARS_SEEN_KM.night - CARS_SEEN_KM.day) * dark;
  const lightsReachKm = Math.min(LIGHTS_SEEN_KM, LIGHTS_SEEN_FROM_STREET_KM + LIGHTS_REACH_PER_ALTITUDE * ground.aboveGroundKm);
  const reachKm = dark ? lightsReachKm : carsSeenKm;
  const awayFrom = ({ centreKm, boundKm }) => Math.max(0, apartKm(centreKm, camera) - boundKm);
  const seen = [];
  const see = (tile, part, awayKm) => {
    if (awayKm > reachKm || !withinView(part)) return;
    const carsOut = part.count * busy;
    const carsPerLight = Math.max(1, awayKm / EVERY_LIGHT_KM);
    seen.push({ tile, first: part.first, awayKm, carsPerLight, out: Math.round(carsOut / Math.max(1, awayKm / EVERY_CAR_KM)), lit: Math.round(carsOut / carsPerLight) });
  };
  for (const tile of tiles) {
    if (!tile.count) continue;
    const awayKm = awayFrom(tile);
    if (awayKm > WHOLE_DISTRICTS_FROM_KM) see(tile, tile, awayKm);
    else for (const part of tile.parts) see(tile, part, awayFrom(part));
  }
  return {
    cars: seen.filter(({ awayKm }) => awayKm < SOLID_CARS_KM),
    distantCars: seen.filter(({ awayKm }) => awayKm >= SOLID_CARS_KM && awayKm < carsSeenKm),
    lights: dark ? seen : [],
    dark,
    lapClock: wrapped(ms / 1000, LAP_CLOCK_SECONDS) / LAP_CLOCK_SECONDS,
    lightsReachKm,
  };
}
