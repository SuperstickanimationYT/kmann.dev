import { ROAD_KINDS } from './road-network.js';
import { dot, normalize } from './vectors.js';

const LANES = {
  motorway: [
    { aside: 3.9, metresPerSecond: 34, metresApart: 70 },
    { aside: 7.6, metresPerSecond: 27, metresApart: 52 },
  ],
  road: [{ aside: 2, metresPerSecond: 23, metresApart: 75 }],
};
export const LANES_DRAWN = 4;
const CARS_COUNTED_ROUND = 65536;
const BUSY_BY_HOUR = [0.08, 0.05, 0.04, 0.05, 0.1, 0.25, 0.6, 0.95, 1, 0.75, 0.52, 0.5, 0.54, 0.52, 0.55, 0.7, 0.92, 1, 0.9, 0.58, 0.4, 0.3, 0.22, 0.14];
const LIGHTS_ON_BELOW_SUN = 0.12;
const ALL_LIGHTS_ON_BELOW_SUN = 0;
const QUIETEST_ROAD = 0.35;
const FIRST_CARS_YEAR = 1905;
const CARS_EVERYWHERE_YEAR = 1960;

const across = ([x, y], [u, v]) => x * v - y * u;

function hourAt(up, sun) {
  const turned = Math.atan2(across(sun, up), sun[0] * up[0] + sun[1] * up[1]);
  return (12 + (turned * 12) / Math.PI + 24) % 24;
}

function carsInvented({ name }, ms) {
  if (name !== 'Earth') return 1;
  const year = new Date(ms).getUTCFullYear();
  if (Number.isNaN(year)) return ms < 0 ? 0 : 1;
  return Math.min(1, Math.max(0, (year - FIRST_CARS_YEAR) / (CARS_EVERYWHERE_YEAR - FIRST_CARS_YEAR)));
}

function busyAt(hour) {
  const from = Math.floor(hour) % 24;
  const share = hour - Math.floor(hour);
  return BUSY_BY_HOUR[from] * (1 - share) + BUSY_BY_HOUR[(from + 1) % 24] * share;
}

export const wrapped = (value, most) => ((value % most) + most) % most;

function laneSeen({ road, first, last }, { aside, metresPerSecond, metresApart }, direction, ms) {
  const [low, high] = [first, last].map((step) => step * road.stepMetres);
  const from = direction > 0 ? low : road.length - high;
  const driven = wrapped((ms / 1000) * metresPerSecond, metresApart * CARS_COUNTED_ROUND);
  const number = Math.floor((from - driven) / metresApart) - 1;
  return { from, start: number * metresApart + driven - from, number: wrapped(number, CARS_COUNTED_ROUND), aside: aside * direction, metresApart, count: Math.ceil((high - low) / metresApart) + 2 };
}

export function conditionsAt({ body, frame }, { sun, ms }) {
  const up = normalize(frame.up);
  return {
    dark: Math.min(1, Math.max(0, (LIGHTS_ON_BELOW_SUN - dot(sun, up)) / (LIGHTS_ON_BELOW_SUN - ALL_LIGHTS_ON_BELOW_SUN))),
    busy: busyAt(hourAt(up, sun)) * carsInvented(body, ms),
  };
}

export function trafficOn(spans, ground, { sun, ms }) {
  const { dark, busy } = conditionsAt(ground, { sun, ms });
  if (!busy) return [];
  return spans.map((span) => {
    const { road, first, last } = span;
    const lanes = LANES[road.kind].flatMap((lane) => [1, -1].map((direction) => laneSeen(span, lane, direction, ms)));
    return { ...span, lanes, dark, busy: busy * Math.min(1, QUIETEST_ROAD + road.level), alongMetres: [first, last].map((step) => step * road.stepMetres), halfWidth: ROAD_KINDS[road.kind].halfWidth };
  });
}
