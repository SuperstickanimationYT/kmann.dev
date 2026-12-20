import { SUN_KELVIN, SUN_RADIUS_KM } from './solar-system.js';
import { mainSequenceMass } from './stellar-properties.js';

export const STAR_CHANNEL_MICRONS = [0.61, 0.55, 0.46];
export const PLANCK_MICRON_KELVIN = 14387.77;
export const MADE_UP_GRANULE_PATTERN = { laneWidth: 0.22, laneDepth: 0.55, ownBrightness: 0.25, mean: 0.426, spread: 0.2785 };
export const GRANULE_KELVIN_SHARE = 0.0322;
export const GRANULE_PHASE_WRAP = 1024;

const SOLAR_GRANULE_KM = 1300;
const SOLAR_GRANULE_SECONDS = 8 * 60;
const MADE_UP_CONVECTIVE_SURFACE_KELVIN = { full: 6500, none: 8500 };

const NO_GRANULES = { sizeShare: 0, seconds: Infinity, strength: 0 };

function convectiveShare(kelvin) {
  const { full, none } = MADE_UP_CONVECTIVE_SURFACE_KELVIN;
  const t = Math.min(1, Math.max(0, (none - kelvin) / (none - full)));
  return t * t * (3 - 2 * t);
}

export function granulationOf({ kelvin, radiusKm, solarMasses, pulsar }) {
  if (!kelvin || pulsar) return NO_GRANULES;
  const gravityInSuns = (solarMasses ?? mainSequenceMass(kelvin)) / (radiusKm / SUN_RADIUS_KM) ** 2;
  const sizeKm = (SOLAR_GRANULE_KM * (kelvin / SUN_KELVIN)) / gravityInSuns;
  return { sizeShare: sizeKm / radiusKm, seconds: (SOLAR_GRANULE_SECONDS * sizeKm) / SOLAR_GRANULE_KM, strength: convectiveShare(kelvin) };
}
