import { createRandom } from './random.js';

const MONTHS_PER_YEAR = 12;
const FIRST_COUNTED_CYCLE = 5;
const COUNTED_CYCLES = [
  { minimum: [1798, 4], maximum: [1805, 2], sunspotNumber: 82 },
  { minimum: [1810, 7], maximum: [1816, 5], sunspotNumber: 81.2 },
  { minimum: [1823, 5], maximum: [1829, 11], sunspotNumber: 119.2 },
  { minimum: [1833, 11], maximum: [1837, 3], sunspotNumber: 244.9 },
  { minimum: [1843, 7], maximum: [1848, 2], sunspotNumber: 219.9 },
  { minimum: [1855, 12], maximum: [1860, 2], sunspotNumber: 186.2 },
  { minimum: [1867, 3], maximum: [1870, 8], sunspotNumber: 234 },
  { minimum: [1878, 12], maximum: [1883, 12], sunspotNumber: 124.4 },
  { minimum: [1890, 3], maximum: [1894, 1], sunspotNumber: 146.5 },
  { minimum: [1902, 1], maximum: [1906, 2], sunspotNumber: 107.1 },
  { minimum: [1913, 7], maximum: [1917, 8], sunspotNumber: 175.7 },
  { minimum: [1923, 8], maximum: [1928, 4], sunspotNumber: 130.2 },
  { minimum: [1933, 9], maximum: [1937, 4], sunspotNumber: 198.6 },
  { minimum: [1944, 2], maximum: [1947, 5], sunspotNumber: 218.7 },
  { minimum: [1954, 4], maximum: [1958, 3], sunspotNumber: 285 },
  { minimum: [1964, 10], maximum: [1968, 11], sunspotNumber: 156.6 },
  { minimum: [1976, 3], maximum: [1979, 12], sunspotNumber: 232.9 },
  { minimum: [1986, 9], maximum: [1989, 11], sunspotNumber: 212.5 },
  { minimum: [1996, 8], maximum: [2001, 11], sunspotNumber: 180.3 },
  { minimum: [2008, 12], maximum: [2014, 4], sunspotNumber: 116.4 },
  { minimum: [2019, 12], maximum: [2024, 10], sunspotNumber: 160.9 },
];
const FIRST_INVENTED_CYCLE = FIRST_COUNTED_CYCLE + COUNTED_CYCLES.length;
const FIRST_INVENTED_MINIMUM = 2030.9;
const MEAN_CYCLE_YEARS = 11;
const INVENTED_START_WANDER_YEARS = 0.8;
const MEAN_PEAK = 179;
const PEAK_SPREAD = 57;
const WEAKEST_PEAK = 81;
const STRONGEST_PEAK = 285;
const MEAN_RISE_YEARS = 4.4;
const RISE_YEARS_LOST_PER_SPREAD = 0.7;

const NEW_CYCLE_HEAD_START_YEARS = 1;
const PEAK_AT = 1.0817;
const FADED_AT = 2.6;

const yearOf = ([year, month]) => year + (month - 0.5) / MONTHS_PER_YEAR;

function inventedCycle(number) {
  const random = createRandom(number);
  const wander = number === FIRST_INVENTED_CYCLE ? 0 : random.between(-INVENTED_START_WANDER_YEARS, INVENTED_START_WANDER_YEARS);
  const minimum = FIRST_INVENTED_MINIMUM + (number - FIRST_INVENTED_CYCLE) * MEAN_CYCLE_YEARS + wander;
  const sunspotNumber = Math.min(STRONGEST_PEAK, Math.max(WEAKEST_PEAK, MEAN_PEAK + PEAK_SPREAD * random.normal()));
  return { minimum, maximum: minimum + MEAN_RISE_YEARS - (RISE_YEARS_LOST_PER_SPREAD * (sunspotNumber - MEAN_PEAK)) / PEAK_SPREAD, sunspotNumber };
}

function cycleNumbered(number) {
  const counted = COUNTED_CYCLES[number - FIRST_COUNTED_CYCLE];
  return counted ? { minimum: yearOf(counted.minimum), maximum: yearOf(counted.maximum), sunspotNumber: counted.sunspotNumber } : inventedCycle(number);
}

const hathawayShape = (x) => (x > 0 ? x ** 3 / (Math.exp(x * x) - 0.71) : 0);

function sunspotNumberFrom({ minimum, maximum, sunspotNumber }, nextMinimum, year) {
  const start = minimum - NEW_CYCLE_HEAD_START_YEARS;
  const along = year <= maximum
    ? (PEAK_AT * (year - start)) / (maximum - start)
    : PEAK_AT + ((FADED_AT - PEAK_AT) * (year - maximum)) / (nextMinimum - maximum);
  return (sunspotNumber * hathawayShape(along)) / hathawayShape(PEAK_AT);
}

function cycleNumberAt(year) {
  if (year >= FIRST_INVENTED_MINIMUM) {
    const near = FIRST_INVENTED_CYCLE + Math.floor((year - FIRST_INVENTED_MINIMUM) / MEAN_CYCLE_YEARS);
    return [near + 1, near].find((number) => cycleNumbered(number).minimum <= year) ?? near - 1;
  }
  return FIRST_COUNTED_CYCLE + COUNTED_CYCLES.findLastIndex(({ minimum }) => yearOf(minimum) <= year);
}

export function activeCyclesAt(year) {
  const current = cycleNumberAt(year);
  return [current - 1, current, current + 1]
    .filter((number) => number >= FIRST_COUNTED_CYCLE)
    .map((number) => {
      const cycle = cycleNumbered(number);
      return { yearsIn: year - cycle.minimum, sunspotNumber: sunspotNumberFrom(cycle, cycleNumbered(number + 1).minimum, year) };
    });
}
