import { add, cross, dot, scale, subtract } from './vectors.js';

const CLOSE_ENOUGH = 1e-11;
const MOST_STEPS = 35;
const SERIES_WINDOW = [Math.sqrt(0.6), Math.sqrt(1.4)];
const MOST_SERIES_TERMS = 1000;
const SMALLEST_SERIES_TERM = 1e-16;
const IN_LINE = 1e-12;

const yFromX = (x, lambda) => Math.sqrt(1 - lambda * lambda * (1 - x * x));

function hypergeometric(z) {
  let sum = 1;
  let term = 1;
  for (let n = 0; n < MOST_SERIES_TERMS && Math.abs(term) >= SMALLEST_SERIES_TERM; n++) {
    term *= (((3 + n) * (1 + n)) / (2.5 + n)) * (z / (n + 1));
    sum += term;
  }
  return sum;
}

const anomalyPsi = (x, y, lambda) => (x < 1 ? Math.acos(x * y + lambda * (1 - x * x)) : Math.asinh((y - x * lambda) * Math.sqrt(x * x - 1)));

function timeFromX(x, y, lambda) {
  if (x > SERIES_WINDOW[0] && x < SERIES_WINDOW[1]) {
    const eta = y - lambda * x;
    return (eta ** 3 * (4 / 3) * hypergeometric((1 - lambda - x * eta) / 2) + 4 * lambda * eta) / 2;
  }
  const curve = 1 - x * x;
  return (anomalyPsi(x, y, lambda) / Math.sqrt(Math.abs(curve)) - x + lambda * y) / curve;
}

function firstGuess(lambda, wantedTime) {
  const parabolicTime = (2 / 3) * (1 - lambda ** 3);
  const leastEnergyTime = Math.acos(lambda) + lambda * Math.sqrt(1 - lambda * lambda);
  if (wantedTime >= leastEnergyTime) return (leastEnergyTime / wantedTime) ** (2 / 3) - 1;
  if (wantedTime < parabolicTime) return ((5 / 2) * parabolicTime * (parabolicTime - wantedTime)) / (wantedTime * (1 - lambda ** 5)) + 1;
  return Math.exp((Math.LN2 * Math.log(wantedTime / leastEnergyTime)) / Math.log(parabolicTime / leastEnergyTime)) - 1;
}

function solveX(lambda, wantedTime) {
  let x = firstGuess(lambda, wantedTime);
  for (let step = 0; step < MOST_STEPS; step++) {
    const y = yFromX(x, lambda);
    const time = timeFromX(x, y, lambda);
    const miss = time - wantedTime;
    const curve = 1 - x * x;
    const flat = 1 - lambda * lambda;
    const d1 = (3 * time * x - 2 + (2 * lambda ** 3 * x) / y) / curve;
    const d2 = (3 * time + 5 * x * d1 + (2 * flat * lambda ** 3) / y ** 3) / curve;
    const d3 = (7 * x * d2 + 8 * d1 - (6 * flat * lambda ** 5 * x) / y ** 5) / curve;
    const change = (miss * (d1 * d1 - (miss * d2) / 2)) / (d1 * (d1 * d1 - miss * d2) + (d3 * miss * miss) / 6);
    x -= change;
    if (Math.abs(change) < CLOSE_ENOUGH) return x;
  }
  return NaN;
}

export function lambert(fromKm, toKm, seconds, gm, pole) {
  if (!(seconds > 0)) return null;
  const from = Math.hypot(...fromKm);
  const to = Math.hypot(...toKm);
  const chord = Math.hypot(...subtract(toKm, fromKm));
  const half = (from + to + chord) / 2;
  const outwardFrom = scale(fromKm, 1 / from);
  const outwardTo = scale(toKm, 1 / to);
  const turn = cross(outwardFrom, outwardTo);
  const turned = Math.hypot(...turn);
  if (turned < IN_LINE) return null;
  const way = dot(turn, pole) < 0 ? -1 : 1;
  const normal = scale(turn, way / turned);
  const lambda = way * Math.sqrt(Math.max(0, 1 - chord / half));
  const x = solveX(lambda, Math.sqrt((2 * gm) / half ** 3) * seconds);
  if (!Number.isFinite(x)) return null;
  const y = yFromX(x, lambda);
  const gamma = Math.sqrt((gm * half) / 2);
  const rho = (from - to) / chord;
  const sideways = gamma * Math.sqrt(1 - rho * rho) * (y + lambda * x);
  const outward = (gamma * (lambda * y - x - rho * (lambda * y + x))) / from;
  const arriving = (-gamma * (lambda * y - x + rho * (lambda * y + x))) / to;
  return {
    departKmS: add(scale(outwardFrom, outward), scale(cross(normal, outwardFrom), sideways / from)),
    arriveKmS: add(scale(outwardTo, arriving), scale(cross(normal, outwardTo), sideways / to)),
  };
}
