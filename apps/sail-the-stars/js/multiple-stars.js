import { dwarfOfMass, stellarProperties } from './stellar-properties.js';

const BY_PRIMARY_MASS = [
  { mass: 0.1, multipleShare: 0.22, logAu: 0.74, logPeriodSpread: 0.45, ratioPower: 4.2, higherOrderShare: 0.21 },
  { mass: 0.3, multipleShare: 0.26, logAu: 0.72, logPeriodSpread: 1.3, ratioPower: 0.39, higherOrderShare: 0.21 },
  { mass: 1, multipleShare: 0.44, logAu: 1.65, logPeriodSpread: 2.3, ratioPower: 0.28, higherOrderShare: 0.25 },
  { mass: 2.5, multipleShare: 0.5, logAu: 1.65, logPeriodSpread: 2.3, ratioPower: -0.45, higherOrderShare: 0.25 },
];
const LIGHTEST_STAR = 0.08;
const SMALLEST_RATIO = 0.1;
const CIRCULAR_BELOW_DAYS = 12;
const MOST_ECCENTRIC = 0.6;
const CLOSEST_RADII_APART = 2.5;
const SOLAR_RADII_PER_AU = 215.03;
const DAYS_PER_YEAR = 365.25;
const STABLE_TRIPLE_TRIES = 10;
const MARDLING_AARSETH = 2.8;
const AU_PER_PC = 206265;

export const WIDEST_COMPANION_AU = 0.02 * AU_PER_PC;
export const CIRCUMBINARY_WIDEST_AU = 1;
export const PLANETS_SUPPRESSED_WITHIN_AU = 47;
export const PLANETS_KEPT_IN_CLOSE_BINARIES = 0.34;

const logOf = (mass) => Math.log10(Math.max(mass, 1e-3));

function forPrimary(mass) {
  const rows = BY_PRIMARY_MASS;
  if (mass <= rows[0].mass) return rows[0];
  if (mass >= rows.at(-1).mass) return rows.at(-1);
  const next = rows.findIndex((row) => row.mass >= mass);
  const [from, to] = [rows[next - 1], rows[next]];
  const share = (logOf(mass) - logOf(from.mass)) / (logOf(to.mass) - logOf(from.mass));
  return Object.fromEntries(Object.keys(from).map((key) => [key, from[key] + (to[key] - from[key]) * share]));
}

function drawnRatio(random, power, smallest) {
  const exponent = power + 1;
  return (smallest ** exponent + random.next() * (1 - smallest ** exponent)) ** (1 / exponent);
}

const periodDaysOf = (au, totalMass) => DAYS_PER_YEAR * Math.sqrt(au ** 3 / totalMass);

function drawnOrbit(random, rates, totalMass) {
  const a = 10 ** (rates.logAu + ((2 / 3) * rates.logPeriodSpread) * random.normal());
  const periodDays = periodDaysOf(a, totalMass);
  return {
    a,
    e: periodDays < CIRCULAR_BELOW_DAYS ? 0 : MOST_ECCENTRIC * random.next(),
    periodDays,
    inclination: (Math.acos(2 * random.next() - 1) * 180) / Math.PI,
    node: 360 * random.next(),
    periapsis: 360 * random.next(),
  };
}

function drawnStar(random, rates, primaryMass) {
  const ratio = drawnRatio(random, rates.ratioPower, Math.max(SMALLEST_RATIO, LIGHTEST_STAR / primaryMass));
  const mass = Math.max(LIGHTEST_STAR, ratio * primaryMass);
  const look = dwarfOfMass(mass);
  return { ...look, ...stellarProperties(look), mass };
}

const radiiInAu = (...stars) => stars.reduce((sum, star) => sum + star.radius, 0) / SOLAR_RADII_PER_AU;
const fits = (orbit, ...stars) => orbit.a * (1 + orbit.e) <= WIDEST_COMPANION_AU && orbit.a * (1 - orbit.e) > CLOSEST_RADII_APART * radiiInAu(...stars);

const stableTriple = (inner, outer, outerRatio) =>
  outer.a * (1 - outer.e) >= MARDLING_AARSETH * inner.a * ((1 + outerRatio) * (1 + outer.e)) ** 0.4 * (1 - outer.e) ** -0.2;

export function drawCompanions(primary, random) {
  const rates = forPrimary(primary.mass);
  if (random.next() >= rates.multipleShare) return [];
  const second = drawnStar(random, rates, primary.mass);
  const pairMass = primary.mass + second.mass;
  const inner = drawnOrbit(random, rates, pairMass);
  if (!fits(inner, primary, second)) return [];
  const companions = [{ label: 'B', around: 'A', ...second, orbit: inner }];
  if (random.next() >= rates.higherOrderShare) return companions;
  const third = drawnStar(random, rates, primary.mass);
  for (let attempt = 0; attempt < STABLE_TRIPLE_TRIES; attempt++) {
    const outer = drawnOrbit(random, rates, pairMass + third.mass);
    if (outer.a > inner.a && fits(outer, primary, second, third) && stableTriple(inner, outer, third.mass / pairMass)) {
      return [...companions, { label: 'C', around: 'AB', ...third, orbit: outer }];
    }
  }
  return companions;
}

export function sTypeLimitAu({ a, e }, otherShare) {
  const m = otherShare;
  return a * (0.464 - 0.38 * m - 0.631 * e + 0.586 * m * e + 0.15 * e * e - 0.198 * m * e * e);
}

export function pTypeLimitAu({ a, e }, secondShare) {
  const m = secondShare;
  return a * (1.6 + 5.1 * e - 2.22 * e * e + 4.12 * m - 4.27 * e * m - 5.09 * m * m + 4.61 * e * e * m * m);
}

export function planetHosts(primary, companions) {
  const [second, third] = companions;
  if (!second) return [{ label: 'A', properties: primary, zone: {}, closeAu: Infinity }];
  const pair = primary.mass + second.mass;
  const total = pair + (third?.mass ?? 0);
  const clearOfThird = third ? sTypeLimitAu(third.orbit, third.mass / total) : Infinity;
  const hosts = [
    { label: 'A', properties: primary, zone: { outermostAu: Math.min(sTypeLimitAu(second.orbit, second.mass / pair), clearOfThird) }, closeAu: second.orbit.a },
    { label: 'B', properties: second, zone: { outermostAu: Math.min(sTypeLimitAu(second.orbit, primary.mass / pair), clearOfThird) }, closeAu: second.orbit.a },
  ];
  if (second.orbit.a < CIRCUMBINARY_WIDEST_AU) {
    const pairAsOne = { ...primary, mass: pair, luminosity: primary.luminosity + second.luminosity };
    hosts.push({ label: 'AB', properties: pairAsOne, zone: { innermostAu: pTypeLimitAu(second.orbit, second.mass / pair), outermostAu: clearOfThird }, closeAu: Infinity });
  }
  if (third) hosts.push({ label: 'C', properties: third, zone: { outermostAu: sTypeLimitAu(third.orbit, pair / total) }, closeAu: third.orbit.a });
  return hosts;
}
