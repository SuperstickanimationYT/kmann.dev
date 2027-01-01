const SECONDS_PER_DAY = 86400;
const SECONDS_PER_YEAR = 365.25 * SECONDS_PER_DAY;
const MS_PER_YEAR = SECONDS_PER_YEAR * 1000;
const J2000_MS = Date.UTC(2000, 0, 1, 12);
export const EARLIEST_MS = Date.UTC(1800, 0, 1);
export const LATEST_MS = Date.UTC(100000, 0, 1);

const RATES = [
  [1000 * SECONDS_PER_YEAR, '1,000 years'],
  [100 * SECONDS_PER_YEAR, '100 years'],
  [10 * SECONDS_PER_YEAR, '10 years'],
  [SECONDS_PER_YEAR, '1 year'],
  [SECONDS_PER_YEAR / 4, '3 months'],
  [SECONDS_PER_YEAR / 12, '1 month'],
  [7 * SECONDS_PER_DAY, '1 week'],
  [3 * SECONDS_PER_DAY, '3 days'],
  [SECONDS_PER_DAY, '1 day'],
  [5 * 3600, '5 hours'],
  [3600, '1 hour'],
  [15 * 60, '15 minutes'],
  [5 * 60, '5 minutes'],
  [60, '1 minute'],
  [15, '15 seconds'],
  [5, '5 seconds'],
  [1, 'real time'],
];
const LADDER = [...RATES.map(([rate, label]) => [-rate, label]), [0, 'paused'], ...[...RATES].reverse()];
const REAL_TIME_STEP = LADDER.findIndex(([rate]) => rate === 1);
const PAUSED_STEP = LADDER.findIndex(([rate]) => rate === 0);
const FASTEST_FORWARD_STEP = LADDER.findIndex(([rate]) => rate === SECONDS_PER_YEAR);

let heldSinceMs = null;
let heldForMs = 0;
const realNow = () => (heldSinceMs ?? Date.now()) - heldForMs;

export function holdTime(sinceRealMs) {
  const clockLastSetMs = Math.max(anchorRealMs, borrowed?.realMs ?? -Infinity) + heldForMs;
  heldSinceMs ??= Math.max(sinceRealMs, clockLastSetMs);
}

export function releaseTime() {
  heldForMs += Date.now() - (heldSinceMs ?? Date.now());
  heldSinceMs = null;
}

let anchorRealMs = realNow();
let anchorSimMs = anchorRealMs;
let step = REAL_TIME_STEP;
let stepBeforePause = REAL_TIME_STEP;
let borrowed = null;
let stopAtMs = null;
let stopNews = '';

let ownStoppedAtMs = null;
const ownRealNow = () => ownStoppedAtMs ?? realNow();

export function stopOwnClock(stopped) {
  if (stopped) {
    ownStoppedAtMs ??= realNow();
    return;
  }
  anchorRealMs += realNow() - ownRealNow();
  ownStoppedAtMs = null;
}

const rate = () => LADDER[step][0];
const runMs = () => anchorSimMs + (ownRealNow() - anchorRealMs) * rate();
const ownMs = () => (stopAtMs === null ? runMs() : Math.min(stopAtMs, runMs()));
const unclamped = () => (borrowed ? borrowed.simMs + (realNow() - borrowed.realMs) * borrowed.rate : ownMs());

function reanchor(simMs) {
  anchorSimMs = Math.min(LATEST_MS, Math.max(EARLIEST_MS, simMs));
  anchorRealMs = ownRealNow();
  stopAtMs = null;
}

function setStep(next) {
  reanchor(ownMs());
  step = Math.max(0, Math.min(LADDER.length - 1, next));
}

export const simNow = () => Math.min(LATEST_MS, Math.max(EARLIEST_MS, unclamped()));
export const simYearsSinceJ2000 = () => (simNow() - J2000_MS) / MS_PER_YEAR;

export function hitTimeLimit() {
  const now = unclamped();
  if (rate() === 0 || (now > EARLIEST_MS && now < LATEST_MS)) return false;
  setStep(PAUSED_STEP);
  return true;
}

export function runUntil(simMs, mostRealSeconds, news) {
  const wantedRate = (simMs - ownMs()) / 1000 / mostRealSeconds;
  const slowestInTime = LADDER.findIndex(([value]) => value >= Math.max(1, wantedRate));
  setStep(slowestInTime < 0 ? FASTEST_FORWARD_STEP : Math.min(FASTEST_FORWARD_STEP, slowestInTime));
  stopAtMs = simMs;
  stopNews = news;
}

export const runningToStop = () => stopAtMs !== null;

export function newsOfReachedStop() {
  if (stopAtMs === null || runMs() < stopAtMs) return null;
  playFrom(stopAtMs);
  return stopNews;
}

export function capRate(fastest) {
  if (rate() >= 0 && rate() <= fastest) return false;
  setStep(rate() < 0 ? REAL_TIME_STEP : LADDER.findIndex(([value]) => value === fastest));
  return true;
}

export function capRateWithin(simSeconds, realSeconds, slowest) {
  const fitting = RATES.find(([value]) => value <= Math.max(slowest, simSeconds / realSeconds));
  return capRate(fitting ? fitting[0] : slowest);
}

export const slower = () => setStep(step - 1);
export const faster = () => setStep(step + 1);

export const FORWARD_STEPS = FASTEST_FORWARD_STEP - PAUSED_STEP;
export const forwardStep = () => step - PAUSED_STEP;
export const setForwardStep = (steps) => setStep(PAUSED_STEP + Math.max(0, Math.min(FORWARD_STEPS, steps)));
export const slowerForward = () => setForwardStep(forwardStep() - 1);
export const fasterForward = () => setForwardStep(forwardStep() + 1);
export const keepForward = () => setForwardStep(rate() < 0 ? REAL_TIME_STEP - PAUSED_STEP : forwardStep());
export const describeForwardStep = (steps) => describeStep(PAUSED_STEP + steps);
export const runsAt = (value) => rate() === value;
export const passesWithin = (simSeconds, realSeconds) => simSeconds < realSeconds * rate();
export const passesSlowerThan = (simSecondsPerSecond) => Math.abs(borrowed?.rate ?? rate()) < simSecondsPerSecond;
export const paused = () => rate() === 0;
export const realTime = () => rate() === 1;

export function togglePause() {
  if (paused()) {
    setStep(stepBeforePause === PAUSED_STEP ? REAL_TIME_STEP : stepBeforePause);
    return;
  }
  stepBeforePause = stopAtMs === null ? step : REAL_TIME_STEP;
  setStep(PAUSED_STEP);
}

export const ownSimNow = () => Math.min(LATEST_MS, Math.max(EARLIEST_MS, ownMs()));

export function borrowClock(simMs, simPerReal) {
  borrowed = { simMs, realMs: realNow(), rate: simPerReal };
}

export function returnClock() {
  borrowed = null;
}

export function jumpTo(simMs) {
  reanchor(simMs);
}

export function playFrom(simMs) {
  reanchor(simMs);
  step = REAL_TIME_STEP;
}

const PRESENT_WITHIN_MS = 60000;
const atPresent = () => realTime() && Math.abs(ownMs() - Date.now()) < PRESENT_WITHIN_MS;
let leftForNow = null;

export function backToNow() {
  if (!atPresent()) leftForNow = { simMs: ownMs(), step };
  playFrom(Date.now());
}

export const canUndoNow = () => leftForNow !== null;

export function undoNow() {
  if (!leftForNow) return;
  reanchor(leftForNow.simMs);
  step = leftForNow.step;
  leftForNow = null;
}

export const describeRate = () => describeStep(step);

function describeStep(at) {
  const [value, label] = LADDER[at];
  const backward = value < 0 ? ', backward' : '';
  if (Math.abs(value) <= 1) return `${label}${backward}`;
  return `${label} per second${backward}`;
}
