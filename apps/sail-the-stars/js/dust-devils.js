import { directionAt } from './rivers.js';
import { lattice } from './terrain.js';
import { add, cross, dot, normalize, scale } from './vectors.js';
import { eastAndNorthAt } from './whirls.js';

const DEGREES = Math.PI / 180;
const TURN = 2 * Math.PI;
const MARS_RADIUS_M = 3389500;
const MS_PER_DAY = 86400000;
const MS_PER_MINUTE = 60000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const J2000_MS = Date.UTC(2000, 0, 1, 12);
const MARS_SOLAR_DAY_DAYS = 1.0274912517;
const SOL_COUNT_STARTS_DAYS_AFTER_J2000 = 4.5;
const SOLS_BEFORE_J2000 = 44796;
const AIRY_OFFSET_SOLS = 0.0009626;
const ORBIT_ECCENTRICITY = 0.0934;
const TILT_SINE = 0.42565;

const SLOT_MINUTES = 15;
const SLOT_MS = SLOT_MINUTES * MS_PER_MINUTE;
const CELL_DEGREES = 0.1;
const ROWS = Math.round(180 / CELL_DEGREES);
const CELL_KM = (MARS_RADIUS_M / 1000) * CELL_DEGREES * DEGREES;
const MOST_CELLS_KEPT = 60000;

const BUSIEST_CHANCE = 0.32;
const ANYWHERE = 0.4;
const WARMEST_HOURS_AFTER_NOON = 0.9;
const SUN_TOO_WEAK = 0.5;
const SUN_STRONG = 1;

const LOWEST_M = 100;
const TALLEST_M = 4500;
const TALL_ONES_COMMONNESS = 0.75;
const HEIGHT_PER_WIDTH = [5, 11];
const NARROWEST_RADIUS_M = 7;
const SECONDS_PER_WIDTH = 40;
const LASTING_WITH_WIDTH = 2 / 3;
const LIVES_MINUTES = [6, 20];
const FORMS_MINUTES = 0.8;
const THINS_OUT_MINUTES = 1.6;
const DRIFT_METRES_PER_SECOND = [2, 13];
const DRIFT_SCATTER = 0.35;
const OPTICAL_DEPTHS = [0.45, 1.5];
const SHARE_LEAVING_TRACKS = 0.6;
const TRACKS_LAST_HOURS = 3;
const WORTH_VISITING_MINUTES = 3;
const WORTH_VISITING_METRES = 180;

export const WANDERS = { metres: [55, 14], perMetre: [TURN / 1100, TURN / 290] };

const SEEN_REACH_CELLS = Math.ceil(30 / CELL_KM);
const TRACK_REACH_CELLS = Math.ceil(18 / CELL_KM);
const SEARCH_CELLS = 14;
const SEARCH_STEP = 1.2 * DEGREES;
const SEARCH_STEP_CELLS = 5;
const LATEST_LIVING_SLOTS = Math.ceil(LIVES_MINUTES[1] / SLOT_MINUTES);
const SEEDS = { chance: 7210, latitude: 7211, longitude: 7212, starts: 7213, height: 7214, width: 7215, drift: 7216, speed: 7217, dust: 7218, track: 7219, shape: 7220, spin: 7221 };

const DUSTY_PLAINS = [
  { latitude: 36, longitude: -160, tall: 16, wide: 18, share: 1 },
  { latitude: -14.6, longitude: 175.5, tall: 5, wide: 5, share: 1 },
  { latitude: 18.4, longitude: 77.4, tall: 6, wide: 8, share: 0.9 },
  { latitude: -12, longitude: -105, tall: 10, wide: 14, share: 0.9 },
  { latitude: 47, longitude: 130, tall: 10, wide: 20, share: 0.8 },
  { latitude: -45, longitude: 65, tall: 14, wide: 20, share: 0.8 },
  { latitude: -50, longitude: -42, tall: 9, wide: 12, share: 0.8 },
  { latitude: 22, longitude: -45, tall: 10, wide: 14, share: 0.7 },
  { latitude: -58, longitude: 170, tall: 10, wide: 40, share: 0.8 },
  { latitude: -4.7, longitude: 137.4, tall: 2, wide: 2, share: 0.7 },
];

const aroundHalf = (value, whole) => value - whole * Math.round(value / whole);
const bell = (value, width) => Math.exp(-((value / width) ** 2));
const between = ([from, to], share) => from + (to - from) * share;
const eased = (share) => {
  const held = Math.min(1, Math.max(0, share));
  return held * held * (3 - 2 * held);
};

export function sunOverMars(ms) {
  const days = (ms - J2000_MS) / MS_PER_DAY;
  const anomaly = (19.3871 + 0.52402073 * days) * DEGREES;
  const centre = 10.691 * Math.sin(anomaly) + 0.623 * Math.sin(2 * anomaly) + 0.05 * Math.sin(3 * anomaly) + 0.005 * Math.sin(4 * anomaly);
  const season = (270.3871 + 0.524038496 * days + centre) * DEGREES;
  const sunSlowBy = 2.861 * Math.sin(2 * season) - 0.071 * Math.sin(4 * season) + 0.002 * Math.sin(6 * season) - centre;
  const sols = (days - SOL_COUNT_STARTS_DAYS_AFTER_J2000) / MARS_SOLAR_DAY_DAYS + SOLS_BEFORE_J2000 - AIRY_OFFSET_SOLS;
  const trueAnomaly = anomaly + centre * DEGREES;
  return {
    latitude: Math.asin(TILT_SINE * Math.sin(season)),
    longitude: aroundHalf(180 - 360 * (sols % 1) - sunSlowBy, 360) * DEGREES,
    strength: ((1 + ORBIT_ECCENTRICITY * Math.cos(trueAnomaly)) / (1 - ORBIT_ECCENTRICITY ** 2)) ** 2,
  };
}

const warmestPlace = ({ latitude, longitude }) => directionAt(longitude - WARMEST_HOURS_AFTER_NOON * 15 * DEGREES, latitude);
const warmthAt = (sun, up) => eased((dot(up, warmestPlace(sun)) * sun.strength - SUN_TOO_WEAK) / (SUN_STRONG - SUN_TOO_WEAK));

function dustinessAt(latitude, longitude) {
  const plains = DUSTY_PLAINS.map((place) => place.share * bell(latitude - place.latitude, place.tall) * bell(aroundHalf(longitude - place.longitude, 360), place.wide));
  return ANYWHERE + (1 - ANYWHERE) * Math.max(...plains);
}

const windTowardAt = (latitude, longitude, slot) => 2.1 * Math.sin(2 * longitude + slot * 0.021) + 1.7 * Math.sin(3 * latitude + slot * 0.013) + 1.3 * Math.cos(longitude - slot * 0.008);

const columnsIn = (row) => Math.max(1, Math.round((360 / CELL_DEGREES) * Math.cos(((row + 0.5) * CELL_DEGREES - 90) * DEGREES)));
const rowOf = ([, , z]) => Math.min(ROWS - 1, Math.floor((Math.asin(Math.min(1, Math.max(-1, z))) / DEGREES + 90) / CELL_DEGREES));
const columnOf = ([x, y], row) => Math.floor((((Math.atan2(y, x) / TURN) % 1) + 1) % 1 * columnsIn(row));
const slotOf = (ms) => Math.floor(ms / SLOT_MS);
const wrapped = (value, whole) => ((value % whole) + whole) % whole;

export const wanderedMetres = (along, { phases, bends }) => WANDERS.metres.reduce((sum, metres, k) => sum + bends * metres * Math.sin(WANDERS.perMetre[k] * along + phases[k]), 0);

function createDustDevil(row, column, slot, roll) {
  const latitude = ((row + roll(SEEDS.latitude)) * CELL_DEGREES - 90) * DEGREES;
  const longitude = ((column + roll(SEEDS.longitude)) / columnsIn(row)) * TURN;
  const heightM = Math.min(TALLEST_M, LOWEST_M * (1 - roll(SEEDS.height)) ** -TALL_ONES_COMMONNESS);
  const radiusM = Math.max(NARROWEST_RADIUS_M, heightM / between(HEIGHT_PER_WIDTH, roll(SEEDS.width)) / 2);
  const livesMs = Math.min(LIVES_MINUTES[1], Math.max(LIVES_MINUTES[0], (SECONDS_PER_WIDTH * (2 * radiusM) ** LASTING_WITH_WIDTH) / 60)) * MS_PER_MINUTE;
  const startsMs = (slot + roll(SEEDS.starts)) * SLOT_MS;
  const endsMs = startsMs + livesMs;
  const toward = windTowardAt(latitude, longitude, slot) + DRIFT_SCATTER * (2 * roll(SEEDS.drift) - 1);
  const metresPerSecond = between(DRIFT_METRES_PER_SECOND, roll(SEEDS.speed) ** 1.5);
  const startUp = directionAt(longitude, latitude);
  const [east, north] = eastAndNorthAt(startUp);
  const along = add(scale(east, Math.cos(toward)), scale(north, Math.sin(toward)));
  const aside = cross(startUp, along);
  const shape = roll(SEEDS.shape);
  const path = { phases: [TURN * shape, TURN * ((7 * shape) % 1)], bends: 0.5 + roll(SEEDS.drift) };
  const trackRoll = roll(SEEDS.track);
  const travelledM = (ms) => (metresPerSecond * (Math.min(Math.max(ms, startsMs), endsMs) - startsMs)) / 1000;
  const blowsAt = (ms) => eased((ms - startsMs) / MS_PER_MINUTE / FORMS_MINUTES) * eased((endsMs - ms) / MS_PER_MINUTE / THINS_OUT_MINUTES);
  return {
    id: `${row} ${column} ${slot}`,
    on: 'Mars',
    sight: { lookedAtHeightKm: 0.0004 * heightM, seenFromKm: Math.min(5, Math.max(0.45, 0.0019 * heightM)), seenFromAboveKm: 0.012 + 0.00006 * heightM, reachKm: 0.0005 * heightM },
    shape,
    startsMs,
    endsMs,
    heightM,
    radiusM,
    metresPerSecond,
    opticalDepth: between(OPTICAL_DEPTHS, roll(SEEDS.dust)),
    turnsLeft: roll(SEEDS.spin) < 0.5,
    startUp,
    along,
    aside,
    path,
    trackDarkness: trackRoll < SHARE_LEAVING_TRACKS ? 1 - 0.5 * (trackRoll / SHARE_LEAVING_TRACKS) : 0,
    travelledM,
    blowsAt,
    trackLeftAt: (ms) => eased((ms - startsMs) / MS_PER_MINUTE) * (1 - eased((ms - endsMs) / MS_PER_HOUR / TRACKS_LAST_HOURS)),
    upAt(ms) {
      const metres = travelledM(ms);
      return normalize(add(startUp, add(scale(along, metres / MARS_RADIUS_M), scale(aside, wanderedMetres(metres, path) / MARS_RADIUS_M))));
    },
  };
}

export function createDustDevils() {
  const suns = new Map();
  const cells = new Map();
  let around = null;

  function sunIn(slot) {
    if (!suns.has(slot)) {
      if (suns.size > 100) suns.clear();
      suns.set(slot, sunOverMars((slot + 0.5) * SLOT_MS));
    }
    return suns.get(slot);
  }

  function rolled(row, column, slot) {
    const roll = (seed) => lattice(row, column, slot, seed);
    const chance = roll(SEEDS.chance);
    if (chance >= BUSIEST_CHANCE) return null;
    const latitude = (row + 0.5) * CELL_DEGREES - 90;
    const longitude = ((column + 0.5) / columnsIn(row)) * 360;
    const warmth = warmthAt(sunIn(slot), directionAt(longitude * DEGREES, latitude * DEGREES));
    return chance < BUSIEST_CHANCE * warmth * dustinessAt(latitude, longitude) ? createDustDevil(row, column, slot, roll) : null;
  }

  function startingIn(row, column, slot) {
    const key = `${row} ${column} ${slot}`;
    if (!cells.has(key)) {
      if (cells.size > MOST_CELLS_KEPT) cells.clear();
      cells.set(key, rolled(row, column, slot));
    }
    return cells.get(key);
  }

  function startingAround(up, reachCells, slots) {
    const middle = rowOf(up);
    const found = [];
    for (let row = Math.max(0, middle - reachCells); row <= Math.min(ROWS - 1, middle + reachCells); row++) {
      const columns = columnsIn(row);
      const column = columnOf(up, row);
      const reach = Math.min(reachCells, Math.floor((columns - 1) / 2));
      for (let aside = -reach; aside <= reach; aside++) {
        for (const slot of slots) {
          const devil = startingIn(row, wrapped(column + aside, columns), slot);
          if (devil) found.push(devil);
        }
      }
    }
    return found;
  }

  const lastSlots = (ms, count) => Array.from({ length: count + 1 }, (_, earlier) => slotOf(ms) - earlier);
  const blowing = (devils, ms) => devils.filter(({ startsMs, endsMs }) => ms >= startsMs && ms < endsMs);

  function worthVisitingAround(up, reachCells, ms) {
    return blowing(startingAround(up, reachCells, lastSlots(ms, LATEST_LIVING_SLOTS)), ms)
      .filter(({ endsMs, heightM }) => endsMs - ms > WORTH_VISITING_MINUTES * MS_PER_MINUTE && heightM > WORTH_VISITING_METRES)
      .reduce((best, one) => (!best || dot(one.upAt(ms), up) > dot(best.upAt(ms), up) ? one : best), null);
  }

  function towardWarmth(up, ms) {
    const warmest = warmestPlace(sunOverMars(ms));
    const apart = Math.acos(Math.min(1, Math.max(-1, dot(up, warmest))));
    const sideways = normalize(add(warmest, scale(up, -dot(up, warmest) + 1e-9)));
    const steps = Math.ceil(apart / SEARCH_STEP);
    return Array.from({ length: steps }, (_, k) => ((k + 1) / steps) * apart).map((angle) => add(scale(up, Math.cos(angle)), scale(sideways, Math.sin(angle))));
  }

  return {
    around(up, ms) {
      const key = `${rowOf(up)} ${columnOf(up, rowOf(up))} ${slotOf(ms)}`;
      if (around?.key !== key) {
        around = {
          key,
          living: startingAround(up, SEEN_REACH_CELLS, lastSlots(ms, LATEST_LIVING_SLOTS)),
          leavingTracks: startingAround(up, TRACK_REACH_CELLS, lastSlots(ms, Math.ceil((TRACKS_LAST_HOURS * 60 + LIVES_MINUTES[1]) / SLOT_MINUTES))).filter(({ trackDarkness }) => trackDarkness > 0),
        };
      }
      return { blowing: blowing(around.living, ms), tracks: around.leavingTracks.filter((devil) => devil.startsMs <= ms && devil.trackLeftAt(ms) > 0) };
    },
    worthVisitingFrom(up, ms) {
      const nearby = worthVisitingAround(up, SEARCH_CELLS, ms);
      if (nearby) return nearby;
      for (const place of towardWarmth(up, ms)) {
        const found = worthVisitingAround(place, SEARCH_STEP_CELLS, ms);
        if (found) return found;
      }
      return null;
    },
  };
}
