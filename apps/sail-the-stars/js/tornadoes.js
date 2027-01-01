import { cloudTurn } from './clouds.js';
import { directionAt } from './rivers.js';
import { lattice } from './terrain.js';
import { add, cross, dot, normalize, scale, subtract } from './vectors.js';

const DEGREES = Math.PI / 180;
const EARTH_RADIUS_KM = 6371;
const MS_PER_MINUTE = 60000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;
const DAYS_PER_YEAR = 365.25;
const MOST_HOURS_KEPT = 4;
const PER_HOUR = 4;
const MINUTES_APART = MS_PER_HOUR / MS_PER_MINUTE / PER_HOUR;
const LATEST_START_MINUTES = 2;
const LIVES_MINUTES = [17, 28];
const FORMS_MINUTES = 2.5;
const THINS_OUT_MINUTES = 5;
const WORTH_VISITING_MINUTES = 6;
const NARROWEST_RADIUS_M = 35;
const WIDEST_TIMES = 7;
const WIDE_ONES_RARENESS = 1.8;
const WANDERS_KM = 0.9;
const WANDER_MINUTES = [11, 17];
const SEASON_DAYS = 48;
const OUT_OF_SEASON = 0.04;
const STORMIEST_HOUR = 17.5;
const STORMY_HOURS = 2.6;
const CALM_HOUR = 0.01;
const ANYWHERE_ELSE = 1e-4;
const PRONE_REACH = 3;
const GROUND_COLUMNS = 360;
const GROUND_ROWS = 180;
const TOO_HIGH_KM = [0.6, 1.1];
const SEEDS = { place: 6410, starts: 6411, lives: 6412, width: 6413, east: 6414, north: 6415, shape: 6416 };

const SUN_FOLLOWED = { degrees: 6, fromDay: 110 };
const PRONE_PLACES = [
  { latitude: 37, longitude: -96, tall: 5, wide: 7, peakDay: 140, yearly: 1100, followsSun: true },
  { latitude: 27, longitude: -81, tall: 2, wide: 2, peakDay: 200, yearly: 70 },
  { latitude: 51, longitude: -104, tall: 3, wide: 9, peakDay: 195, yearly: 80 },
  { latitude: 50, longitude: 12, tall: 5, wide: 12, peakDay: 195, yearly: 250 },
  { latitude: 24, longitude: 90, tall: 2, wide: 3, peakDay: 105, yearly: 30 },
  { latitude: -32, longitude: -59, tall: 5, wide: 5, peakDay: 345, yearly: 100 },
  { latitude: -28, longitude: 29, tall: 3, wide: 4, peakDay: 345, yearly: 20 },
  { latitude: -31, longitude: 150, tall: 5, wide: 4, peakDay: 345, yearly: 50 },
  { latitude: 33, longitude: 118, tall: 4, wide: 4, peakDay: 195, yearly: 60 },
  { latitude: 35, longitude: 138, tall: 3, wide: 4, peakDay: 250, yearly: 25 },
];

const aroundHalf = (value, whole) => value - whole * Math.round(value / whole);
const bell = (value, width) => Math.exp(-((value / width) ** 2));
const eased = (share) => {
  const held = Math.min(1, Math.max(0, share));
  return held * held * (3 - 2 * held);
};
const turned = ([x, y, z], angle) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle), z];
const eastAndNorthAt = (up) => {
  const east = normalize(cross([0, 0, 1], up));
  return [east, cross(up, east)];
};

function proneness(ms) {
  const day = (ms / MS_PER_DAY) % DAYS_PER_YEAR;
  const hourUtc = (ms / MS_PER_HOUR) % 24;
  const places = PRONE_PLACES.map(({ latitude, peakDay, yearly, followsSun, ...place }) => ({
    ...place,
    latitude: latitude + (followsSun ? SUN_FOLLOWED.degrees * Math.sin((2 * Math.PI * (day - SUN_FOLLOWED.fromDay)) / DAYS_PER_YEAR) : 0),
    weight: (yearly / (place.tall * place.wide)) * (OUT_OF_SEASON + bell(aroundHalf(day - peakDay, DAYS_PER_YEAR), SEASON_DAYS)),
  }));
  return (latitude, longitude) => {
    const hour = bell(aroundHalf(hourUtc + longitude / 15 - STORMIEST_HOUR, 24), STORMY_HOURS) + CALM_HOUR;
    return hour * places.reduce((sum, place) => {
      const north = latitude - place.latitude;
      if (Math.abs(north) > PRONE_REACH * place.tall) return sum;
      return sum + place.weight * bell(north, place.tall) * bell(aroundHalf(longitude - place.longitude, 360), place.wide);
    }, ANYWHERE_ELSE);
  };
}

function groundGrid(heightKmAt) {
  const heights = new Float32Array(GROUND_COLUMNS * GROUND_ROWS).fill(NaN);
  return (latitude, longitude) => {
    const column = Math.floor((((longitude + 180) % 360) + 360) % 360);
    const row = Math.min(GROUND_ROWS - 1, Math.max(0, Math.floor(latitude + 90)));
    const cell = row * GROUND_COLUMNS + column;
    if (Number.isNaN(heights[cell])) heights[cell] = heightKmAt(directionAt((column + 0.5) * DEGREES - Math.PI, (row + 0.5) * DEGREES - Math.PI / 2));
    return heights[cell];
  };
}

const lowEnough = (heightKm) => 1 - eased((heightKm - TOO_HIGH_KM[0]) / (TOO_HIGH_KM[1] - TOO_HIGH_KM[0]));

function pickerOf(towers, groundKm, ms) {
  const pronenessAt = proneness(ms);
  const turn = cloudTurn(ms) / DEGREES;
  let total = 0;
  const reached = towers.map(({ latitude, longitude, towering }) => {
    const overGround = [latitude / DEGREES, longitude / DEGREES + turn];
    const low = lowEnough(groundKm(...overGround));
    return low > 0 ? (total += towering * low * pronenessAt(...overGround)) : total;
  });
  return (share) => towers[Math.max(0, reached.findIndex((sum) => sum > share * total))];
}

function createTornado(hour, turn, pickTower) {
  const roll = (seed) => lattice(hour, turn, 0, seed);
  const { cell, latitude, longitude } = pickTower(roll(SEEDS.place));
  const startsMs = hour * MS_PER_HOUR + (turn * MINUTES_APART + LATEST_START_MINUTES * roll(SEEDS.starts)) * MS_PER_MINUTE;
  const livesMs = (LIVES_MINUTES[0] + (LIVES_MINUTES[1] - LIVES_MINUTES[0]) * roll(SEEDS.lives)) * MS_PER_MINUTE;
  const inClouds = directionAt(longitude, latitude);
  const [east, north] = eastAndNorthAt(inClouds);
  const clearingInClouds = normalize(subtract(scale(north, latitude < 0 ? 0.5 : -0.5), east));
  const phases = [roll(SEEDS.east), roll(SEEDS.north)].map((share) => 2 * Math.PI * share);
  return {
    id: `${hour} ${turn}`,
    cell,
    shape: roll(SEEDS.shape),
    startsMs,
    endsMs: startsMs + livesMs,
    radiusM: NARROWEST_RADIUS_M * WIDEST_TIMES ** (roll(SEEDS.width) ** WIDE_ONES_RARENESS),
    southern: latitude < 0,
    clearingInClouds,
    clearingAt: (ms) => turned(clearingInClouds, cloudTurn(ms)),
    inCloudsAt(ms) {
      const minutes = (Math.min(Math.max(ms, startsMs), startsMs + livesMs) - startsMs) / MS_PER_MINUTE;
      const [alongEast, alongNorth] = WANDER_MINUTES.map((period, axis) => (WANDERS_KM / EARTH_RADIUS_KM) * Math.sin((2 * Math.PI * minutes) / period + phases[axis]));
      return normalize(add(inClouds, add(scale(east, alongEast), scale(north, alongNorth))));
    },
    upAt(ms) {
      return turned(this.inCloudsAt(ms), cloudTurn(ms));
    },
    reachedGroundAt: (ms) => eased((ms - startsMs) / MS_PER_MINUTE / FORMS_MINUTES),
    thinnedAt: (ms) => 1 - eased((startsMs + livesMs - ms) / MS_PER_MINUTE / THINS_OUT_MINUTES),
  };
}

export function createTornadoes() {
  let towers = [];
  let groundKm = null;
  const hours = new Map();

  function startingIn(hour) {
    if (!towers.length || !groundKm) return [];
    if (!hours.has(hour)) {
      const pickTower = pickerOf(towers, groundKm, (hour + 0.5) * MS_PER_HOUR);
      hours.set(hour, Array.from({ length: PER_HOUR }, (_, turn) => createTornado(hour, turn, pickTower)));
      if (hours.size > MOST_HOURS_KEPT) hours.delete(hours.keys().next().value);
    }
    return hours.get(hour);
  }

  const aroundNow = (ms) => [-1, 0].flatMap((earlier) => startingIn(Math.floor(ms / MS_PER_HOUR) + earlier));
  const blowingAt = (ms) => aroundNow(ms).filter(({ startsMs, endsMs }) => ms >= startsMs && ms < endsMs);
  const nearestOf = (tornadoes, up, ms) => tornadoes.reduce((best, one) => (!best || dot(one.upAt(ms), up) > dot(best.upAt(ms), up) ? one : best), null);

  return {
    readTowers: (found) => {
      towers = found;
      hours.clear();
    },
    readHeights: (heightKmAt) => {
      groundKm ??= groundGrid(heightKmAt);
    },
    stormCellsIn: (hour) => new Set([hour - 1, hour].flatMap(startingIn).map(({ cell }) => cell)),
    nearestTo: (up, ms) => nearestOf(blowingAt(ms), up, ms),
    worthVisitingFrom(up, ms) {
      const lasting = blowingAt(ms).filter(({ endsMs }) => endsMs - ms > WORTH_VISITING_MINUTES * MS_PER_MINUTE);
      return nearestOf(lasting.length ? lasting : blowingAt(ms), up, ms) ?? startingIn(Math.floor(ms / MS_PER_HOUR) + 1)[0] ?? null;
    },
  };
}

const LOOKED_AT_HEIGHT_KM = 0.4;
const SEEN_FROM_KM = 3;
const SEEN_FROM_ASIDE = 0.8;
const SEEN_FROM_ABOVE_KM = 0.15;
const REACH_KM = 0.6;

export function placeTornado(tornado, earth, ms, footRadiusKm = earth.radiusKm) {
  const { meridian, north, fromSunKm, sunward } = earth;
  const [x, y, z] = tornado.upAt(ms);
  const up = add(add(scale(meridian, x), scale(cross(north, meridian), y)), scale(north, z));
  return { parent: earth.name, landed: true, seenFromAboveKm: SEEN_FROM_ABOVE_KM, radiusKm: REACH_KM, up, fromSunKm: add(fromSunKm, scale(up, footRadiusKm)), sunward };
}

export const middleOfTornadoKm = ({ up }) => scale(up, LOOKED_AT_HEIGHT_KM);

export function besideTornadoKm({ sunward, up }) {
  const across = subtract(sunward, scale(up, dot(sunward, up)));
  const lit = normalize(Math.hypot(...across) > 1e-3 ? across : cross(up, [1, 0, 0]));
  return scale(normalize(add(lit, scale(cross(up, lit), SEEN_FROM_ASIDE))), SEEN_FROM_KM);
}
