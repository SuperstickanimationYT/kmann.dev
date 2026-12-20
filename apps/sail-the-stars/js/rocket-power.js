import { attachedEntries, PARTS } from './rocket-stages.js';
import { KM_PER_AU } from './solar-system.js';
import { dot } from './vectors.js';

const PLUTONIUM_238_HALF_LIFE_YEARS = 87.7;
const MS_PER_YEAR = 365.25 * 86400e3;
const SECONDS_PER_HOUR = 3600;

const partsOfType = (vehicle, type) => attachedEntries(vehicle).filter((entry) => entry.type === type);
const summed = (vehicle, type, read) => partsOfType(vehicle, type).reduce((sum, entry) => sum + read(PARTS[entry.type]) * entry.copies, 0);

export const batteryWattHours = (vehicle) => summed(vehicle, 'battery', ({ wattHours }) => wattHours);
export const drawWatts = (vehicle) => attachedEntries(vehicle).reduce((sum, entry) => sum + (PARTS[entry.type].drawW ?? 0) * entry.copies, 0);
export const carriesPower = (vehicle) => attachedEntries(vehicle).some(({ type }) => PARTS[type].wattsPerM2AtEarth || PARTS[type].wattsAtFueling || PARTS[type].wattHours);

export const freshPower = (vehicle, ms) => ({ storedWh: batteryWattHours(vehicle), fueledMs: ms, generatedW: 0, drawnW: drawWatts(vehicle) });

const tangentAt = (angle) => [-Math.sin(angle), Math.cos(angle), 0];
const anglesOf = (copies) => Array.from({ length: copies }, (_, k) => (2 * Math.PI * k) / copies);

function panelWatts(vehicle, { sunInModel, sunlitShare, sunDistanceKm }) {
  const { widthM, heightM, wattsPerM2AtEarth } = PARTS.solarPanel;
  const perPanelW = widthM * heightM * wattsPerM2AtEarth * (KM_PER_AU / sunDistanceKm) ** 2 * sunlitShare;
  return partsOfType(vehicle, 'solarPanel').reduce((sum, { copies }) => sum + anglesOf(copies).reduce((facing, angle) => facing + Math.max(0, dot(tangentAt(angle), sunInModel)), 0) * perPanelW, 0);
}

const rtgWatts = (vehicle, ms, fueledMs) => summed(vehicle, 'rtg', ({ wattsAtFueling }) => wattsAtFueling) * 0.5 ** (Math.max(0, ms - fueledMs) / MS_PER_YEAR / PLUTONIUM_238_HALF_LIFE_YEARS);

export function stepPower(power, vehicle, { ms, seconds, sunlight, wheelW }) {
  power.generatedW = panelWatts(vehicle, sunlight) + rtgWatts(vehicle, ms, power.fueledMs);
  power.drawnW = drawWatts(vehicle) + wheelW;
  power.storedWh = Math.min(batteryWattHours(vehicle), Math.max(0, power.storedWh + ((power.generatedW - power.drawnW) * seconds) / SECONDS_PER_HOUR));
}

export const powered = (power) => power.generatedW >= power.drawnW || power.storedWh > 0;

export const spareShare = (power, vehicle, wantedW) => (power.storedWh > 0 ? 1 : Math.max(0, Math.min(1, (power.generatedW - drawWatts(vehicle)) / wantedW)));
