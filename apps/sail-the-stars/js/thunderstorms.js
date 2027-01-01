import { lattice, sampleMap } from './terrain.js';
import { directionAt } from './rivers.js';

const DEGREES = Math.PI / 180;
const EARTH_RADIUS_KM = 6371;
const CELL_DEGREES = 0.5;
const COLUMNS = 360 / CELL_DEGREES;
const ROWS = 180 / CELL_DEGREES;
const TALL_CLOUD_TOPS = [0.25, 0.6];
const LEAST_TOWERING = 0.08;
const THICK_CLOUD_COVER = [0.6, 0.95];
const FLASHES_PER_SECOND_ON_EARTH = 44;
const SEA_SHARE_OF_LAND_FLASHES = 0.1;
const STORMY_BELT_FOLLOWS_SUN = 0.7;
const STORMY_BELT_WIDTH = 27 * DEGREES;
const STORMIEST_LAND_HOUR = 16.5;
const LAND_HOUR_SWING = 0.75;
const HOUR_ANGLE = 15 * DEGREES;
const MS_PER_HOUR = 3600000;
const GATHERED_EVERY_SECONDS = 1;
const STORMS_ON_EARTH = 900;
const CALMEST_STORM = 0.3;
const SLOT_SECONDS = 6;
const RISE_SECONDS = 0.08;
const HOLD_SECONDS = 0.1;
const FADE_SECONDS = 0.18;
export const FLASH_SECONDS = 0.65;
const STORM_SPREAD_DEGREES = 0.45 * CELL_DEGREES;
const FLASH_HEIGHTS_KM = [4, 7];
const DIMMEST_FLASH = 0.35;
const GROUND_FLASH_SHARE = 0.35;
const NEARBY_KM = 120;
const ALWAYS_CHECKED_WITHIN_KM = 1000;
export const DAYLIGHT_SUN_HEIGHTS = [-0.12, 0.1];
const SEEDS = { gathers: 6398, liveliness: 6399, happens: 6400, starts: 6401, east: 6402, north: 6403, height: 6404, brightness: 6405, strikes: 6406 };
export const MOST_FLASHES_SHOWN = 12;

export const smoothstep = ([from, to], value) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const turned = ([x, y, z], angle) => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle), z];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const apartKm = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function shrunkGreys(image) {
  const context = new OffscreenCanvas(COLUMNS, ROWS).getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, COLUMNS, ROWS);
  const { data } = context.getImageData(0, 0, COLUMNS, ROWS);
  return (cell) => data[cell * 4] / 255;
}

function toweringCells([cover, tops]) {
  const [coverAt, topsAt] = [cover, tops].map(shrunkGreys);
  return Array.from({ length: COLUMNS * ROWS }, (_, cell) => {
    const latitude = (90 - (Math.floor(cell / COLUMNS) + 0.5) * CELL_DEGREES) * DEGREES;
    const longitude = (((cell % COLUMNS) + 0.5) * CELL_DEGREES - 180) * DEGREES;
    const towering = smoothstep(TALL_CLOUD_TOPS, topsAt(cell)) * smoothstep(THICK_CLOUD_COVER, coverAt(cell)) * Math.cos(latitude);
    return { cell, latitude, longitude, towering };
  }).filter(({ towering }) => towering > LEAST_TOWERING);
}

export function flashStrength(age) {
  if (age < 0 || age > FLASH_SECONDS) return 0;
  const leaving = 1 - smoothstep([0.7 * FLASH_SECONDS, FLASH_SECONDS], age);
  return smoothstep([0, RISE_SECONDS], age) * Math.exp(-Math.max(0, age - HOLD_SECONDS) / FADE_SECONDS) * leaving;
}

export function createThunderstorms() {
  let towers = [];
  let storms = [];
  let gathered = { hour: null, seconds: -Infinity, land: undefined };
  let seconds = 0;
  let scheduled = [];
  let lastSlot = null;
  const nearbyStarts = new Map();

  function stormChances({ sunLocal, cloudTurn, land }) {
    const beltLatitude = STORMY_BELT_FOLLOWS_SUN * Math.asin(sunLocal[2]);
    const sunLongitude = Math.atan2(sunLocal[1], sunLocal[0]);
    const weights = towers.map(({ latitude, longitude, towering }) => {
      const overGround = longitude + cloudTurn;
      const landShare = land ? sampleMap(land, [overGround / (2 * Math.PI) + 0.5, 0.5 - latitude / Math.PI]) : 0;
      const overLand = 1 + LAND_HOUR_SWING * Math.cos(overGround - sunLongitude + Math.PI - STORMIEST_LAND_HOUR * HOUR_ANGLE);
      const belt = Math.exp(-(((latitude - beltLatitude) / STORMY_BELT_WIDTH) ** 2));
      return towering * belt * (SEA_SHARE_OF_LAND_FLASHES + (overLand - SEA_SHARE_OF_LAND_FLASHES) * landShare);
    });
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    return weights.map((weight) => (STORMS_ON_EARTH * weight) / total);
  }

  function gatherStorms(hour, sky, surelyIn) {
    const chances = stormChances(sky);
    const roll = (cell, seed) => lattice(cell, hour, 0, seed);
    storms = towers.filter(({ cell }, i) => surelyIn.has(cell) || roll(cell, SEEDS.gathers) < chances[i]).map((tower) => ({ ...tower, liveliness: CALMEST_STORM + (1 - CALMEST_STORM) * roll(tower.cell, SEEDS.liveliness) }));
    const total = storms.reduce((sum, { liveliness }) => sum + liveliness, 0);
    for (const storm of storms) storm.chance = (SLOT_SECONDS * FLASHES_PER_SECOND_ON_EARTH * storm.liveliness) / total;
    gathered = { hour, seconds, land: sky.land };
  }

  const outOfDate = (hour, land) => land !== gathered.land || (hour !== gathered.hour && seconds - gathered.seconds > GATHERED_EVERY_SECONDS);

  function flashesStartingIn(slot) {
    return storms.flatMap(({ cell, latitude, longitude, chance }) => {
      const roll = (seed) => lattice(cell, slot, 0, seed);
      if (roll(SEEDS.happens) >= chance) return [];
      const spread = (seed) => (2 * roll(seed) - 1) * STORM_SPREAD_DEGREES * DEGREES;
      return {
        id: `${cell} ${slot}`,
        seed: cell * 7919 + slot,
        startsAt: (slot + roll(SEEDS.starts)) * SLOT_SECONDS,
        inClouds: directionAt(longitude + spread(SEEDS.east) / Math.cos(latitude), latitude + spread(SEEDS.north)),
        radiusKm: EARTH_RADIUS_KM + FLASH_HEIGHTS_KM[0] + (FLASH_HEIGHTS_KM[1] - FLASH_HEIGHTS_KM[0]) * roll(SEEDS.height),
        peak: DIMMEST_FLASH + (1 - DIMMEST_FLASH) * roll(SEEDS.brightness),
        strikesGround: roll(SEEDS.strikes) < GROUND_FLASH_SHARE,
      };
    });
  }

  function scheduleUntil(slot) {
    if (slot === lastSlot) return;
    if (slot !== lastSlot + 1) scheduled = [];
    lastSlot = slot;
    scheduled = [...scheduled.filter(({ startsAt }) => startsAt + FLASH_SECONDS > seconds), ...flashesStartingIn(slot)];
  }

  function keptApartNearby(flashes) {
    for (const [id, startsAt] of nearbyStarts) if (seconds - startsAt > SLOT_SECONDS) nearbyStarts.delete(id);
    return flashes.filter(({ id, startsAt, distanceKm }) => {
      if (distanceKm > NEARBY_KM || nearbyStarts.has(id)) return true;
      if ([...nearbyStarts.values()].some((other) => Math.abs(startsAt - other) < FLASH_SECONDS)) return false;
      nearbyStarts.set(id, startsAt);
      return true;
    });
  }

  function flashesSeenFrom(cameraLocalKm, { ms, passedSeconds, cloudTurn, sunLocal, hurricanes, land, stormCellsIn }) {
    seconds += passedSeconds;
    if (!towers.length) return [];
    const hour = Math.floor(ms / MS_PER_HOUR);
    if (outOfDate(hour, land)) gatherStorms(hour, { sunLocal, cloudTurn, land }, stormCellsIn(hour));
    scheduleUntil(Math.floor(seconds / SLOT_SECONDS));
    const inHurricane = (up) => hurricanes.some(({ centre, reach }) => dot(centre, up) > Math.cos(reach));
    const aboveHorizon = ({ placeKm, distanceKm }) => distanceKm < ALWAYS_CHECKED_WITHIN_KM || dot(cameraLocalKm, placeKm) > EARTH_RADIUS_KM * EARTH_RADIUS_KM;
    const flashes = scheduled
      .map((flash) => ({ ...flash, age: seconds - flash.startsAt }))
      .filter(({ age }) => age >= 0 && age < FLASH_SECONDS)
      .map((flash) => {
        const up = turned(flash.inClouds, cloudTurn);
        const placeKm = up.map((value) => value * flash.radiusKm);
        const night = 1 - smoothstep(DAYLIGHT_SUN_HEIGHTS, dot(up, sunLocal));
        return { ...flash, up, placeKm, distanceKm: apartKm(cameraLocalKm, placeKm), night, strength: flashStrength(flash.age) * flash.peak };
      })
      .filter((flash) => aboveHorizon(flash) && !inHurricane(flash.up));
    return keptApartNearby(flashes)
      .sort((a, b) => b.strength / b.distanceKm - a.strength / a.distanceKm)
      .slice(0, MOST_FLASHES_SHOWN);
  }

  return {
    readClouds: (images) => {
      towers = toweringCells(images);
      gathered.land = undefined;
    },
    towers: () => towers,
    flashesSeenFrom,
  };
}
