const KM_PER_AU = 149597870.7;
const EARTH_RADIUS_KM = 6371;
const EARTH_GM = 398600.4418;
const EARTH_MASSES_PER_SUN = 332946;
const EARTH_DENSITY = 5.51;
const SECONDS_PER_DAY = 86400;
const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

export const PROGRADE_HILL_SHARE = 0.5;
export const RETROGRADE_HILL_SHARE = 0.7;
const FLUID_ROCHE = 2.44;
const CLEAR_OF_PLANET_RADII = 2;
const ICY_BELOW_KELVIN = 170;
const MOON_DENSITY = { icy: 1.9, rocky: 3.3 };
const GIANT_EARTH_MASSES = 10;
const MOONS_PER_LOG_WIDTH = { giant: 1.4, small: 0.15 };
const LOG_WIDTH_WITHOUT_MOONS = 2;
const MOST_MOONS = NUMERALS.length;
const RETROGRADE_CHANCE = 0.2;
const PLACEMENT_TRIES = 30;
const MUTUAL_HILL_SPACING = 8;
const GIANT_SATELLITE_MASS = { share: 1e-4, logSpread: 0.5 };
const SMALL_PLANET_MOON_SHARE = [1e-5, 0.02];
const ECCENTRICITY = { prograde: { sigma: 0.01, most: 0.1 }, retrograde: { sigma: 0.1, most: 0.4 } };
const TILT_DEGREES = { prograde: { sigma: 1, most: 5 }, retrograde: { sigma: 15, most: 35 } };

const logBetween = (random, low, high) => low * (high / low) ** random.next();
const rayleigh = (random, sigma) => sigma * Math.sqrt(-2 * Math.log(Math.max(1e-9, 1 - random.next())));
const cappedRayleigh = (random, { sigma, most }) => Math.min(most, rayleigh(random, sigma));

function poisson(random, mean) {
  const threshold = Math.exp(-mean);
  let count = 0;
  for (let product = random.next(); product > threshold; product *= random.next()) count++;
  return count;
}

export const hillRadiusKm = ({ a, e, earthMasses }, starSuns) => a * KM_PER_AU * (1 - e) * Math.cbrt(earthMasses / (3 * starSuns * EARTH_MASSES_PER_SUN));

const moonDensity = ({ kelvin }) => (kelvin < ICY_BELOW_KELVIN ? MOON_DENSITY.icy : MOON_DENSITY.rocky);

function innerLimitKm(planet) {
  const planetDensity = (EARTH_DENSITY * planet.earthMasses) / planet.earthRadii ** 3;
  const rocheRadii = FLUID_ROCHE * Math.cbrt(planetDensity / moonDensity(planet));
  return Math.max(rocheRadii, CLEAR_OF_PLANET_RADII) * planet.earthRadii * EARTH_RADIUS_KM;
}

const isGiant = ({ earthMasses }) => earthMasses >= GIANT_EARTH_MASSES;

function moonCount(planet, innerKm, hillKm, random) {
  const logWidth = Math.log((PROGRADE_HILL_SHARE * hillKm) / innerKm) - LOG_WIDTH_WITHOUT_MOONS;
  const perLogWidth = isGiant(planet) ? MOONS_PER_LOG_WIDTH.giant : MOONS_PER_LOG_WIDTH.small;
  return Math.min(MOST_MOONS, poisson(random, perLogWidth * Math.max(0, logWidth)));
}

function moonMasses(planet, count, random) {
  if (!isGiant(planet)) return Array.from({ length: count }, () => planet.earthMasses * logBetween(random, ...SMALL_PLANET_MOON_SHARE));
  const total = planet.earthMasses * GIANT_SATELLITE_MASS.share * Math.exp(GIANT_SATELLITE_MASS.logSpread * random.normal());
  const weights = Array.from({ length: count }, () => Math.exp(random.normal()));
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map((weight) => (total * weight) / weightSum);
}

const apoapsisKm = ({ aKm, e }) => aKm * (1 + e);
const periapsisKm = ({ aKm, e }) => aKm * (1 - e);

function clearOfEachOther(moon, placed, planetEarthMasses) {
  return placed.every((other) => {
    const [inner, outer] = moon.aKm < other.aKm ? [moon, other] : [other, moon];
    const mutualHillKm = ((inner.aKm + outer.aKm) / 2) * Math.cbrt((inner.earthMasses + outer.earthMasses) / (3 * planetEarthMasses));
    return outer.aKm - inner.aKm >= MUTUAL_HILL_SPACING * mutualHillKm && periapsisKm(outer) > apoapsisKm(inner);
  });
}

function drawnOrbit(earthMasses, innerKm, hillKm, random) {
  const retrograde = random.next() < RETROGRADE_CHANCE;
  const sense = retrograde ? 'retrograde' : 'prograde';
  const e = cappedRayleigh(random, ECCENTRICITY[sense]);
  const outerKm = ((retrograde ? RETROGRADE_HILL_SHARE : PROGRADE_HILL_SHARE) * hillKm) / (1 + e);
  const lowestKm = innerKm / (1 - e);
  if (outerKm <= lowestKm) return null;
  const tilt = cappedRayleigh(random, TILT_DEGREES[sense]);
  return {
    earthMasses,
    aKm: logBetween(random, lowestKm, outerKm),
    e,
    retrograde,
    inclination: retrograde ? 180 - tilt : tilt,
    node: 360 * random.next(),
    periapsis: 360 * random.next(),
    startAnomaly: 2 * Math.PI * random.next(),
    lookSeed: Math.floor(random.next() * 2 ** 32),
  };
}

function placed(masses, innerKm, hillKm, planetEarthMasses, random) {
  return masses.reduce((moons, earthMasses) => {
    for (let attempt = 0; attempt < PLACEMENT_TRIES; attempt++) {
      const orbit = drawnOrbit(earthMasses, innerKm, hillKm, random);
      if (orbit && clearOfEachOther(orbit, moons, planetEarthMasses)) return [...moons, orbit];
    }
    return moons;
  }, []);
}

function described(moon, k, planet) {
  const earthRadii = Math.cbrt((moon.earthMasses * EARTH_DENSITY) / moonDensity(planet));
  const seconds = 2 * Math.PI * Math.sqrt(moon.aKm ** 3 / (EARTH_GM * (planet.earthMasses + moon.earthMasses)));
  return { ...moon, numeral: NUMERALS[k], earthRadii, periodDays: seconds / SECONDS_PER_DAY, kelvin: planet.kelvin, bare: true };
}

export function generateMoons(planet, starSuns, random) {
  const hillKm = hillRadiusKm(planet, starSuns);
  const innerKm = innerLimitKm(planet);
  const count = moonCount(planet, innerKm, hillKm, random);
  if (!count) return [];
  const moons = placed(moonMasses(planet, count, random), innerKm, hillKm, planet.earthMasses, random);
  return moons.sort((one, other) => one.aKm - other.aKm).map((moon, k) => described(moon, k, planet));
}
