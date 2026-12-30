import { createRandom } from './random.js';

export const MAX_STORMS = 8;
export const STORM_PATTERNS = 4;

const MS_PER_DAY = 86400000;
const MS_PER_STEP = MS_PER_DAY / 2;
const TRACKS_START_MS = Date.UTC(1980, 0, 1);
const STORM_HEADER_BYTES = 8;
const STORM_PLACE_BYTES = 3;
const GALE_RADIUS_UNIT_KM = 4;
const WIND_UNIT_KNOTS = 5;

const FIRST_SEASON = 1980;
const SEASON_START_MONTH = 4;
const SEASON_HASH = 7919;

const GALE_RADII_KM = [110, 300];
const USUAL_GALE_RADII_KM = [130, 220];
const CLOUDS_OVER_GALE_RADIUS = 3.4;
const YOUNG_STORM_SIZE = 0.7;
const FADING_KNOTS = [20, 60];
const EYE_OPENS_KNOTS = [70, 100];
const EYE_RADII_KM = [14, 26];
const TURNS_PER_DAY = 2;
const STEPS_TO_FORM = 2;
const TURNING_CLOUDS_REACH = 0.4;
const EARTH_RADIUS_KM = 6371;

let seasons = null;
let lastRecordedMs = 0;

const share = ([low, high], value) => {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

const seasonStartMs = (season) => new Date(0).setUTCFullYear(season, SEASON_START_MONTH, 1);

function seasonOf(ms) {
  const year = new Date(ms).getUTCFullYear();
  return ms < seasonStartMs(year) ? year - 1 : year;
}

function readStorms(buffer) {
  const view = new DataView(buffer);
  const count = view.getUint16(0, true);
  let placeAt = 2 + count * STORM_HEADER_BYTES;
  return Array.from({ length: count }, (_, i) => {
    const header = 2 + i * STORM_HEADER_BYTES;
    let latitude = view.getInt16(header + 2, true);
    let longitude = view.getInt16(header + 4, true);
    const galeKm = view.getUint8(header + 6) * GALE_RADIUS_UNIT_KM;
    const places = Array.from({ length: view.getUint8(header + 7) }, () => {
      latitude += view.getInt8(placeAt);
      longitude += view.getInt8(placeAt + 1);
      const knots = view.getUint8(placeAt + 2) * WIND_UNIT_KNOTS;
      placeAt += STORM_PLACE_BYTES;
      return { latitude: latitude / 10, longitude: longitude / 10, knots };
    });
    const random = createRandom(i + 1);
    return {
      startMs: TRACKS_START_MS + view.getUint16(header, true) * MS_PER_STEP,
      places,
      galeKm: galeKm ? Math.min(GALE_RADII_KM[1], Math.max(GALE_RADII_KM[0], galeKm)) : random.between(...USUAL_GALE_RADII_KM),
      eyeKm: random.between(...EYE_RADII_KM),
      pattern: random.integer(0, STORM_PATTERNS - 1),
      firstAngle: random.between(0, 2 * Math.PI),
    };
  });
}

export async function loadStormTracks(folder) {
  const response = await fetch(new URL('storm-tracks.bin', folder));
  const storms = readStorms(await response.arrayBuffer());
  lastRecordedMs = Math.max(...storms.map(({ startMs, places }) => startMs + (places.length - 1) * MS_PER_STEP));
  seasons = new Map();
  for (const storm of storms) {
    const season = seasonOf(storm.startMs);
    seasons.set(season, [...(seasons.get(season) ?? []), storm]);
  }
}

function seasonToRepeat(season) {
  const wholeSeasons = seasonOf(lastRecordedMs) - FIRST_SEASON;
  return FIRST_SEASON + createRandom(season * SEASON_HASH).integer(0, wholeSeasons - 1);
}

function stormsOfSeason(season) {
  const recorded = season >= FIRST_SEASON ? seasons.get(season) ?? [] : [];
  if (season >= FIRST_SEASON && seasonStartMs(season + 1) <= lastRecordedMs) return recorded.map((storm) => ({ storm, shiftMs: 0 }));
  const repeated = seasonToRepeat(season);
  const shiftMs = seasonStartMs(season) - seasonStartMs(repeated);
  return [
    ...recorded.map((storm) => ({ storm, shiftMs: 0 })),
    ...seasons.get(repeated).map((storm) => ({ storm, shiftMs })).filter(({ storm }) => season < FIRST_SEASON || storm.startMs + shiftMs > lastRecordedMs),
  ];
}

const between = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

function placeAtStep({ places }, step) {
  const i = Math.min(Math.floor(step), places.length - 2);
  const around = [-1, 0, 1, 2].map((offset) => places[Math.min(places.length - 1, Math.max(0, i + offset))]);
  const smoothly = (key) => between(...around.map((place) => place[key]), step - i);
  return { latitude: smoothly('latitude'), longitude: smoothly('longitude'), knots: around[1].knots + (around[2].knots - around[1].knots) * (step - i) };
}

const localDirection = (latitude, longitude) => {
  const [up, east] = [latitude, longitude].map((degrees) => (degrees * Math.PI) / 180);
  return [Math.cos(up) * Math.cos(east), Math.cos(up) * Math.sin(east), Math.sin(up)];
};

function stormAt(storm, step) {
  const { latitude, longitude, knots } = placeAtStep(storm, step);
  const formed = share([0, STEPS_TO_FORM], Math.min(step, storm.places.length - 1 - step));
  const strength = share(FADING_KNOTS, knots) * formed;
  return {
    storm,
    centre: localDirection(latitude, longitude),
    southern: latitude < 0,
    reach: (storm.galeKm * CLOUDS_OVER_GALE_RADIUS * (YOUNG_STORM_SIZE + (1 - YOUNG_STORM_SIZE) * strength)) / EARTH_RADIUS_KM,
    turned: (storm.firstAngle + (2 * Math.PI * TURNS_PER_DAY * step * MS_PER_STEP) / MS_PER_DAY) % (2 * Math.PI),
    strength,
    eyeOpen: share(EYE_OPENS_KNOTS, knots) * formed,
    eye: storm.eyeKm / EARTH_RADIUS_KM,
    pattern: storm.pattern,
    knots,
  };
}

const angleBetween = (a, b) => Math.acos(Math.min(1, a.reduce((sum, value, axis) => sum + value * b[axis], 0)));

function keptApart(storms) {
  return storms.map((storm) => {
    const nearest = Math.min(...storms.filter((other) => other !== storm).map((other) =>
      (angleBetween(storm.centre, other.centre) * storm.reach) / (storm.reach + other.reach)));
    return { ...storm, reach: Math.min(storm.reach, nearest) };
  });
}

function movedKm(now, before) {
  if (!before) return Infinity;
  const turned = Math.abs(Math.sin((now.turned - before.turned) / 2)) * 2 * TURNING_CLOUDS_REACH * now.reach;
  const grown = Math.abs(now.strength - before.strength) * now.reach;
  return Math.max(angleBetween(now.centre, before.centre), turned, grown) * EARTH_RADIUS_KM;
}

export function stormsMovedKm(now, before, up, withinKm) {
  const near = ({ centre, reach }) => angleBetween(centre, up) < reach + withinKm / EARTH_RADIUS_KM;
  const nearNow = now.filter(near);
  if (before.filter(near).length !== nearNow.length) return Infinity;
  return Math.max(0, ...nearNow.map((one) => movedKm(one, before.find(({ storm }) => storm === one.storm))));
}

let latest = { ms: null, storms: [] };

export function stormsAt(ms) {
  if (!seasons) return [];
  if (latest.ms === ms) return latest.storms;
  const season = seasonOf(ms);
  const blowing = [season - 1, season]
    .flatMap(stormsOfSeason)
    .map(({ storm, shiftMs }) => ({ storm, step: (ms - storm.startMs - shiftMs) / MS_PER_STEP }))
    .filter(({ storm, step }) => step > 0 && step < storm.places.length - 1)
    .map(({ storm, step }) => stormAt(storm, step))
    .sort((a, b) => b.strength - a.strength)
    .slice(0, MAX_STORMS);
  latest = { ms, storms: keptApart(blowing) };
  return latest.storms;
}
