import { WET_PATCHES_SHOWN } from './rain-shader.js';
import { directionAt } from './rivers.js';
import { sunLatitudeOn } from './solar-system.js';
import { lattice } from './terrain.js';
import { add, cross, dot, normalize, scale, subtract } from './vectors.js';

const DEGREES = Math.PI / 180;
const TITAN_RADIUS_KM = 2574.76;
const MS_PER_HOUR = 3600000;
const MS_PER_DAY = 24 * MS_PER_HOUR;
const TURN_MS = 8 * MS_PER_HOUR;
const LASTS_HOURS = [5, 8];
const CLOUD_GATHERS_HOURS = 0.7;
const RAIN_LANDS_HOURS = [0.6, 1.4];
const RAIN_ENDS_BEFORE_CLOUD_HOURS = [0.3, 1.1];
const GROUND_SOAKS_HOURS = [0.9, 2.4];
const GROUND_DRIES_DAYS = 60;
const WORTH_VISITING_HOURS = 2;
const CLOUD_TOPS_KM = [14, 30];
const SMALL_ONES_COMMONER = 1.5;
const MOST_TURNS_KEPT = 8000;
const SMALLEST_FADE_KM = 1;
const LIT_ABOVE = 0.1;
const FULLEST_RAIN_WITHIN = [0.6, 1];
const AXIS_TILT = 26.7 * DEGREES;
const POLES_RAIN_FROM_SEASON = [0.25, 0.75];
const POLAR_SHARE = 0.8;
const MIDDLE_LATITUDES_SHARE = 0.15;
const POLAR_BELT = [70, 88];
const MIDDLE_BELT = [35, 55];
const EQUATORIAL_BELT = [-20, 20];
const SEEDS = { starts: 6510, lasts: 6511, belt: 6512, latitude: 6513, longitude: 6514, radius: 6515, top: 6516, shape: 6517 };
export const SHOWER_BASE_KM = 5;

const SHOWERS = [
  { atOnce: 5, radiiKm: [5, 12] },
  { atOnce: 3, radiiKm: [12, 30], from: Date.UTC(2010, 8, 27), until: Date.UTC(2010, 9, 14), around: { latitudes: [-25, -15], longitudes: [99, 139] } },
];

export const eased = ([from, to], value) => {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};
const between = ([from, to], share) => from + (to - from) * share;

function latitudeInSeason(beltRoll, place, ms) {
  const sunLatitude = sunLatitudeOn('Titan', ms);
  const summerSide = Math.sign(sunLatitude) || 1;
  const polar = POLAR_SHARE * eased(POLES_RAIN_FROM_SEASON, Math.abs(sunLatitude) / AXIS_TILT);
  if (beltRoll < polar) return summerSide * between(POLAR_BELT, place);
  if (beltRoll < polar + MIDDLE_LATITUDES_SHARE) return summerSide * between(MIDDLE_BELT, place);
  return between(EQUATORIAL_BELT, place);
}

function createShower(key, track, turn) {
  const { atOnce, radiiKm, around } = SHOWERS[key];
  const roll = (seed) => lattice(turn, track, key, seed);
  const lastsMs = between(LASTS_HOURS, roll(SEEDS.lasts)) * MS_PER_HOUR;
  const startsMs = (turn + track / atOnce) * TURN_MS + roll(SEEDS.starts) * (TURN_MS - lastsMs);
  const endsMs = startsMs + lastsMs;
  const latitude = around ? between(around.latitudes, roll(SEEDS.latitude)) : latitudeInSeason(roll(SEEDS.belt), roll(SEEDS.latitude), startsMs);
  const longitude = between(around?.longitudes ?? [-180, 180], roll(SEEDS.longitude));
  const hoursIn = (ms) => (ms - startsMs) / MS_PER_HOUR;
  const hoursLeft = (ms) => (endsMs - ms) / MS_PER_HOUR;
  return {
    startsMs,
    endsMs,
    up: directionAt(longitude * DEGREES, latitude * DEGREES),
    radiusKm: between(radiiKm, roll(SEEDS.radius) ** SMALL_ONES_COMMONER),
    topKm: between(CLOUD_TOPS_KM, roll(SEEDS.top)),
    shape: roll(SEEDS.shape),
    cloudAt: (ms) => eased([0, CLOUD_GATHERS_HOURS], hoursIn(ms)) * eased([0, CLOUD_GATHERS_HOURS], hoursLeft(ms)),
    rainAt: (ms) => eased(RAIN_LANDS_HOURS, hoursIn(ms)) * eased(RAIN_ENDS_BEFORE_CLOUD_HOURS, hoursLeft(ms)),
    wetnessAt: (ms) => eased(GROUND_SOAKS_HOURS, hoursIn(ms)) * (1 - eased([0, GROUND_DRIES_DAYS * MS_PER_DAY], ms - endsMs)),
  };
}

const apartKm = (a, b) => TITAN_RADIUS_KM * Math.hypot(...subtract(a, b));

export const rainOnPlace = (shower, up, ms) => shower.rainAt(ms) * (1 - eased(FULLEST_RAIN_WITHIN, apartKm(shower.up, up) / shower.radiusKm));

export function createTitanShowers() {
  const kept = new Map();
  let recent = { turn: null, showers: [] };

  function showerOf(key, track, turn) {
    const id = `${key} ${track} ${turn}`;
    if (!kept.has(id)) kept.set(id, createShower(key, track, turn));
    return kept.get(id);
  }

  function startingBetween(fromMs, toMs) {
    if (kept.size > MOST_TURNS_KEPT) kept.clear();
    return SHOWERS.flatMap(({ atOnce, from = -Infinity, until = Infinity }, key) => {
      const [first, last] = [Math.max(fromMs, from), Math.min(toMs, until)].map((ms) => Math.floor(ms / TURN_MS));
      return Array.from({ length: Math.max(0, last - first + 1) }, (_, k) => first + k).flatMap((turn) => Array.from({ length: atOnce }, (_, track) => showerOf(key, track, turn)));
    });
  }

  function notYetDry(ms) {
    const turn = Math.floor(ms / TURN_MS);
    if (recent.turn !== turn) recent = { turn, showers: startingBetween(ms - GROUND_DRIES_DAYS * MS_PER_DAY - 2 * TURN_MS, ms) };
    return recent.showers;
  }

  const cloudyAt = (ms) => startingBetween(ms - 2 * TURN_MS, ms).filter(({ startsMs, endsMs }) => ms >= startsMs && ms < endsMs);
  const nearestOf = (showers, up) => showers.reduce((best, one) => (!best || dot(one.up, up) > dot(best.up, up) ? one : best), null);

  return {
    nearestTo: (up, ms) => nearestOf(cloudyAt(ms), up),
    worthVisitingFrom(up, ms, sunLocal) {
      const lasting = startingBetween(ms - 2 * TURN_MS, ms + TURN_MS).filter(({ startsMs, endsMs }) => startsMs + RAIN_LANDS_HOURS[1] * MS_PER_HOUR < ms && endsMs - ms > WORTH_VISITING_HOURS * MS_PER_HOUR);
      const underway = cloudyAt(ms);
      const lit = (showers) => showers.filter((shower) => dot(shower.up, sunLocal) > LIT_ABOVE);
      return nearestOf([lit(lasting), lit(underway), lasting, underway].find(({ length }) => length) ?? startingBetween(ms, ms + TURN_MS).filter(({ endsMs }) => endsMs > ms), up);
    },
    wetPatchesNear(up, ms, reachKm) {
      const near = notYetDry(ms)
        .map((shower) => ({ shower, gapKm: Math.max(0, apartKm(shower.up, up) - shower.radiusKm) }))
        .filter(({ shower, gapKm }) => gapKm < reachKm && shower.wetnessAt(ms) > 0)
        .sort((a, b) => a.gapKm - b.gapKm);
      const unseenFromKm = Math.max(SMALLEST_FADE_KM, near[WET_PATCHES_SHOWN]?.gapKm ?? reachKm);
      return near.slice(0, WET_PATCHES_SHOWN).map(({ shower, gapKm }) => ({ up: shower.up, radiusKm: shower.radiusKm, wetness: shower.wetnessAt(ms) * (1 - eased([0.75 * unseenFromKm, unseenFromKm], gapKm)) }));
    },
  };
}

const LOOKED_AT_HEIGHT_KM = 2.6;
const SEEN_FROM_OUTSIDE_KM = 3;
const SEEN_FROM_ABOVE_KM = 0.6;
const SEEN_FROM_ASIDE = 1.5;

export function placeShower({ up: [x, y, z], radiusKm }, { name, meridian, north, fromSunKm, sunward, radiusKm: titanRadiusKm }, footRadiusKm = titanRadiusKm) {
  const up = add(add(scale(meridian, x), scale(cross(north, meridian), y)), scale(north, z));
  return { parent: name, landed: true, seenFromAboveKm: SEEN_FROM_ABOVE_KM, radiusKm, up, fromSunKm: add(fromSunKm, scale(up, footRadiusKm)), sunward };
}

export const middleOfShowerKm = ({ up }) => scale(up, LOOKED_AT_HEIGHT_KM);

export function besideShowerKm({ sunward, up, radiusKm }) {
  const across = subtract(sunward, scale(up, dot(sunward, up)));
  const lit = normalize(Math.hypot(...across) > 1e-3 ? across : cross(up, [1, 0, 0]));
  return scale(normalize(add(lit, scale(cross(up, lit), SEEN_FROM_ASIDE))), radiusKm + SEEN_FROM_OUTSIDE_KM);
}
