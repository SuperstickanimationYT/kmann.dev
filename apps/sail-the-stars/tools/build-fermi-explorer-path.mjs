/*
 * Make up a path for the Fermi Explorer, a planned probe to Alpha Centauri, and add it to the
 * spacecraft paths built by build-spacecraft-paths.mjs.
 *
 * Usage: node tools/build-fermi-explorer-path.mjs
 *
 * No flown or published trajectory exists, so the path follows the plan announced in 2026: solar
 * electric thrust dives the probe to 0.42 AU, perihelion passes pump it for about twelve years,
 * and it leaves at about 24 km/s toward where Alpha Centauri will be 79,500 years later. The probe
 * starts already clear of Earth; the climb out of Earth orbit is left out.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { frameToEquatorial } from '../js/milky-way.js';
import { KM_PER_AU, KM_PER_PC, planetFromSunKm } from '../js/solar-system.js';
import { betweenStates, GRAVITY, J2000_MS, MINUTE_MS } from '../js/spacecraft-paths.js';
import { add, cross, dot, normalize, scale, subtract } from '../js/vectors.js';

const NAME = 'Fermi Explorer';
const DATA = new URL('../data/', import.meta.url);
const MU = GRAVITY.Sun;
const DAY_S = 86400;
const YEAR_S = 365.25 * DAY_S;
const DEGREES = Math.PI / 180;
const BYTES_PER_ROW = 28;
const ROWS_TOLERANCE = 1e-5;
const LEAST_TOLERANCE_KM = 3;
const LONGEST_REACH = 600;

const LAUNCH_MS = Date.UTC(2029, 11, 1);
const CLEAR_OF_EARTH_KM = 1.5e6;
const THRUST_AT_1_AU_KM_S2 = 5e-7;
const LOWEST_AU = 0.42;
const PUMPED_FARTHEST_AU = [2, 3, 4, 5.5];
const AIMED_WITHIN_KM_S = 0.005;
const AIMING_GIVES_UP_AU = 40;
const TILTING_BEYOND_FARTHEST = 0.7;
const DIVING_BEYOND_FARTHEST = 0.85;
const TILTED_WITHIN = 0.02 * Math.PI / 180;
const STEP_AT_LOWEST_S = 0.2 * DAY_S;
const LONGEST_STEP_S = 4 * DAY_S;
const SAMPLE_EVERY_S = DAY_S;
const GIVE_UP_S = 25 * YEAR_S;

const ALPHA_CENTAURI = { ra: 219.9021, dec: -60.834, parsecs: 1 / 0.7471, motion: [-3679.25, 473.67], radialKmS: -22.4 };
const TRAVEL_YEARS = 79500;

function alphaCentauriLater({ ra, dec, parsecs, motion: [pmRa, pmDec], radialKmS }, years) {
  const KM_S_PER_AU_YEAR = 4.74047;
  const outward = [Math.cos(dec * DEGREES) * Math.cos(ra * DEGREES), Math.cos(dec * DEGREES) * Math.sin(ra * DEGREES), Math.sin(dec * DEGREES)];
  const east = normalize(cross([0, 0, 1], outward));
  const north = cross(outward, east);
  const across = (milliarcseconds) => (milliarcseconds / 1000) * KM_S_PER_AU_YEAR * parsecs;
  const velocity = add(scale(outward, radialKmS), add(scale(east, across(pmRa)), scale(north, across(pmDec))));
  const place = add(scale(outward, parsecs * KM_PER_PC), scale(velocity, years * YEAR_S));
  return { direction: normalize(place), kmPerSecond: Math.hypot(...place) / (years * YEAR_S) };
}

const TARGET = alphaCentauriLater(ALPHA_CENTAURI, TRAVEL_YEARS);
const WANTED_KM_S = scale(TARGET.direction, TARGET.kmPerSecond);

function earthState(ms) {
  const at = (when) => frameToEquatorial(planetFromSunKm('Earth', when));
  const stepMs = 3600000;
  const velocity = scale(subtract(at(ms + stepMs), at(ms - stepMs)), 1000 / (2 * stepMs));
  return { position: at(ms), velocity };
}

function leaving({ position, velocity }) {
  const speedSquared = dot(velocity, velocity) - (2 * MU) / Math.hypot(...position);
  if (speedSquared <= 0) return null;
  const momentum = cross(position, velocity);
  const eccentricity = subtract(scale(cross(velocity, momentum), 1 / MU), normalize(position));
  const e = Math.hypot(...eccentricity);
  const toward = normalize(eccentricity);
  const sideways = normalize(cross(momentum, toward));
  const along = add(scale(toward, -1 / e), scale(sideways, Math.sqrt(1 - 1 / (e * e))));
  return scale(along, Math.sqrt(speedSquared));
}

function apsesAu({ position, velocity }) {
  const momentum = cross(position, velocity);
  const e = Math.hypot(...subtract(scale(cross(velocity, momentum), 1 / MU), normalize(position)));
  const semiLatus = dot(momentum, momentum) / MU / KM_PER_AU;
  return { lowest: semiLatus / (1 + e), farthest: e < 1 ? semiLatus / (1 - e) : Infinity };
}

const nearing = ({ position, velocity }) => dot(position, velocity) < 0;
const thrustAt = (km) => THRUST_AT_1_AU_KM_S2 / (km / KM_PER_AU) ** 2;

function secondsToLowest({ position, velocity }) {
  const distance = Math.hypot(...position);
  const a = 1 / (2 / distance - dot(velocity, velocity) / MU);
  const e = Math.hypot(...subtract(scale(cross(velocity, cross(position, velocity)), 1 / MU), normalize(position)));
  const eccentricAnomaly = Math.atan2(dot(position, velocity) / Math.sqrt(MU * a), 1 - distance / a);
  return -(eccentricAnomaly - e * Math.sin(eccentricAnomaly)) / Math.sqrt(MU / a ** 3);
}

function speedAtLowestFor(lowestKm, farthestAu) {
  if (farthestAu === undefined) return Math.sqrt((2 * MU) / lowestKm + TARGET.kmPerSecond ** 2);
  const farthestKm = farthestAu * KM_PER_AU;
  return Math.sqrt((2 * MU * farthestKm) / (lowestKm * (lowestKm + farthestKm)));
}

const pumpedEnough = (state, farthestAu) => (farthestAu === undefined ? Math.hypot(...(leaving(state) ?? [0, 0, 0])) >= TARGET.kmPerSecond : apsesAu(state).farthest >= farthestAu);

function burnDue(state, farthestAu) {
  if (!nearing(state)) return false;
  const lowestKm = apsesAu(state).lowest * KM_PER_AU;
  const speedAtLowest = Math.hypot(...cross(state.position, state.velocity)) / lowestKm;
  const burnSeconds = (speedAtLowestFor(lowestKm, farthestAu) - speedAtLowest) / thrustAt(lowestKm);
  return secondsToLowest(state) <= burnSeconds / 2;
}

function lowestDirection({ position, velocity }) {
  return normalize(subtract(scale(cross(velocity, cross(position, velocity)), 1 / MU), normalize(position)));
}

function tiltLeft(state) {
  const spin = normalize(cross(state.position, state.velocity));
  const wanted = normalize(cross(lowestDirection(state), TARGET.direction));
  return { spin, wanted, angle: Math.acos(Math.min(1, dot(spin, wanted))) };
}

function tilting(state, strength) {
  const { spin, wanted, angle } = tiltLeft(state);
  if (angle < TILTED_WITHIN || Math.hypot(...state.position) / KM_PER_AU < TILTING_BEYOND_FARTHEST * apsesAu(state).farthest) return [0, 0, 0];
  return scale(spin, dot(cross(state.position, spin), wanted) > 0 ? strength : -strength);
}

function thrustFor(state, phase) {
  const strength = thrustAt(Math.hypot(...state.position));
  const ahead = normalize(state.velocity);
  if (phase.name === 'diving') return Math.hypot(...state.position) / KM_PER_AU > DIVING_BEYOND_FARTHEST * apsesAu(state).farthest ? scale(ahead, -strength) : [0, 0, 0];
  if (phase.name === 'pumping') return phase.burning ? scale(ahead, strength) : phase.pass === PUMPED_FARTHEST_AU.length ? tilting(state, strength) : [0, 0, 0];
  if (phase.name === 'aiming') return scale(normalize(subtract(WANTED_KM_S, leaving(state))), strength);
  return [0, 0, 0];
}

function nextPhase(state, phase) {
  if (phase.name === 'diving' && apsesAu(state).lowest <= LOWEST_AU) return { name: 'pumping', pass: 0, burning: false };
  if (phase.name === 'pumping') {
    const farthestAu = PUMPED_FARTHEST_AU[phase.pass];
    if (!phase.burning) return burnDue(state, farthestAu) ? { ...phase, burning: true } : phase;
    if (!pumpedEnough(state, farthestAu)) return phase;
    return farthestAu === undefined ? { name: 'aiming' } : { name: 'pumping', pass: phase.pass + 1, burning: false };
  }
  if (phase.name === 'aiming') {
    const aimed = Math.hypot(...subtract(WANTED_KM_S, leaving(state))) < AIMED_WITHIN_KM_S;
    return aimed || Math.hypot(...state.position) > AIMING_GIVES_UP_AU * KM_PER_AU ? { name: 'coasting' } : phase;
  }
  return phase;
}

function pulled(state, phase) {
  const distance = Math.hypot(...state.position);
  return { position: state.velocity, velocity: add(scale(state.position, -MU / distance ** 3), thrustFor(state, phase)) };
}

function stepped(state, phase, seconds) {
  const moved = (from, rate, share) => ({ position: add(from.position, scale(rate.position, share)), velocity: add(from.velocity, scale(rate.velocity, share)) });
  const k1 = pulled(state, phase);
  const k2 = pulled(moved(state, k1, seconds / 2), phase);
  const k3 = pulled(moved(state, k2, seconds / 2), phase);
  const k4 = pulled(moved(state, k3, seconds), phase);
  const sum = (key) => add(add(k1[key], scale(k2[key], 2)), add(scale(k3[key], 2), k4[key]));
  return { position: add(state.position, scale(sum('position'), seconds / 6)), velocity: add(state.velocity, scale(sum('velocity'), seconds / 6)) };
}

function fly(coastDays) {
  const earth = earthState(LAUNCH_MS);
  let state = { position: add(earth.position, scale(normalize(earth.velocity), CLEAR_OF_EARTH_KM)), velocity: earth.velocity };
  let seconds = 0;
  let phase = { name: 'leaving Earth' };
  let pushed = 0;
  const samples = [];
  const phaseStarts = [];
  let sinceSample = Infinity;
  while (phase.name !== 'coasting' && seconds < GIVE_UP_S) {
    if (sinceSample >= SAMPLE_EVERY_S) {
      samples.push({ ms: LAUNCH_MS + seconds * 1000, ...state });
      sinceSample = 0;
    }
    const [was, wasBurning] = [phase.name, phase.burning];
    if (phase.name === 'leaving Earth' && seconds >= coastDays * DAY_S) phase = { name: 'diving' };
    phase = nextPhase(state, phase);
    if (phase.name !== was || phase.burning !== wasBurning || !phaseStarts.length) phaseStarts.push({ name: phase.burning ? `burn ${phase.pass}` : phase.name, ms: LAUNCH_MS + seconds * 1000, pushed });
    const au = Math.hypot(...state.position) / KM_PER_AU;
    const step = Math.min(LONGEST_STEP_S, STEP_AT_LOWEST_S * (au / LOWEST_AU) ** 1.5);
    pushed += Math.hypot(...thrustFor(state, phase)) * step;
    state = stepped(state, phase, step);
    seconds += step;
    sinceSample += step;
  }
  samples.push({ ms: LAUNCH_MS + seconds * 1000, ...state });
  return { samples, phaseStarts, pushed, done: phase.name === 'coasting', leavingKmS: leaving(state) };
}

const apart = (a, b) => Math.hypot(...subtract(a, b));

function keptRows(samples) {
  const kept = [samples[0]];
  let start = 0;
  const reaches = (end) => {
    for (let k = start + 1; k < end; k++) {
      const { ms, position } = samples[k];
      const miss = apart(betweenStates(samples[start], samples[end], MU, ms), position);
      if (!(miss < Math.max(LEAST_TOLERANCE_KM, ROWS_TOLERANCE * Math.hypot(...position)))) return false;
    }
    return true;
  };
  while (start < samples.length - 1) {
    let good = start + 1;
    let step = 1;
    while (good + step < samples.length && good + step - start < LONGEST_REACH && reaches(good + step)) {
      good += step;
      step *= 2;
    }
    for (; step >= 1; step = Math.floor(step / 2)) if (good + step < samples.length && reaches(good + step)) good += step;
    kept.push(samples[good]);
    start = good;
  }
  return kept;
}

const missBeforeAiming = (coastDays) => {
  const { samples, phaseStarts } = fly(coastDays);
  const aimingAt = phaseStarts.find(({ name }) => name === 'aiming')?.ms;
  const before = samples.findLast(({ ms }) => ms <= aimingAt);
  const outward = normalize(leaving(before));
  const spin = normalize(cross(before.position, before.velocity));
  return Math.atan2(dot(spin, cross(TARGET.direction, outward)), dot(TARGET.direction, outward));
};

const SCAN_DAYS = 10;
const scanned = Array.from({ length: 37 }, (_, k) => ({ days: k * SCAN_DAYS, miss: missBeforeAiming(k * SCAN_DAYS) }));
const crossing = scanned.findIndex(({ miss }, k) => k > 0 && Math.sign(miss) !== Math.sign(scanned[k - 1].miss) && Math.abs(miss - scanned[k - 1].miss) < Math.PI);
let [low, high] = [scanned[crossing - 1], scanned[crossing]];
while (high.days - low.days > 0.01) {
  const middle = { days: (low.days + high.days) / 2 };
  middle.miss = missBeforeAiming(middle.days);
  if (Math.sign(middle.miss) === Math.sign(low.miss)) low = middle;
  else high = middle;
}
const flight = fly(high.days);
if (!flight.done) throw new Error('the probe never reached its leaving speed');

const listed = JSON.parse(readFileSync(new URL('spacecraft-paths.json', DATA), 'utf8'));
const packed = readFileSync(new URL('spacecraft-paths.bin', DATA));
const rowsBefore = (entries) => entries.reduce((sum, [, { stretches }]) => sum + stretches.reduce((own, [, , count]) => own + count, 0), 0);
const entries = Object.entries(listed);
const earlier = entries.findIndex(([name]) => name === NAME);
const kept = earlier < 0 ? entries : entries.filter(([name]) => name !== NAME);
const keptBytes = earlier < 0 ? packed : Buffer.concat([packed.subarray(0, rowsBefore(entries.slice(0, earlier)) * BYTES_PER_ROW), packed.subarray(rowsBefore(entries.slice(0, earlier + 1)) * BYTES_PER_ROW)]);

const rows = keptRows(flight.samples);
const added = Buffer.alloc(rows.length * BYTES_PER_ROW);
rows.forEach(({ ms, position, velocity }, index) => {
  added.writeInt32LE(Math.round((ms - J2000_MS) / MINUTE_MS), index * BYTES_PER_ROW);
  [...position, ...velocity].forEach((value, k) => added.writeFloatLE(value, index * BYTES_PER_ROW + 4 + 4 * k));
});
const { ms: lastMs } = rows.at(-1);
const own = { from: LAUNCH_MS, to: Math.round((lastMs - J2000_MS) / MINUTE_MS) * MINUTE_MS + J2000_MS, stretches: [['Sun', 'states', rows.length]] };
writeFileSync(new URL('spacecraft-paths.json', DATA), JSON.stringify(Object.fromEntries([...kept, [NAME, own]])));
writeFileSync(new URL('spacecraft-paths.bin', DATA), Buffer.concat([keptBytes, added]));

const date = (ms) => new Date(ms).toISOString().slice(0, 10);
console.log('coast', high.days.toFixed(2), 'days; phases', flight.phaseStarts.map(({ name, ms, pushed }) => `${name} ${date(ms)} at ${pushed.toFixed(1)}`).join(', '));
console.log('pushed', (flight.pushed).toFixed(1), 'km/s; leaving', Math.hypot(...flight.leavingKmS).toFixed(2), 'km/s, off target', (Math.acos(Math.min(1, dot(normalize(flight.leavingKmS), TARGET.direction))) / DEGREES).toFixed(4), 'degrees');
console.log(rows.length, 'rows,', added.length, 'bytes added');
