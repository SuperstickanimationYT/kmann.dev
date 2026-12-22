const DEGREES = Math.PI / 180;
const MS_PER_YEAR = 365.25 * 86400e3;
const SUN_WELL_UP = Math.sin(10 * DEGREES);
const NOON_ABOVE_HORIZON = Math.sin(1 * DEGREES);
const STEPS_PER_TURN = 48;
const FINE_STEPS_PER_STEP = 4;
const MOST_TURNS_SEARCHED = 3.5;
const POLAR_NIGHT_STEP_SHARE = 0.1;
const LONGEST_POLAR_NIGHT_MS = 100 * MS_PER_YEAR;

function endOfPolarNight({ noonSunHeightAt, turnMs, fromMs }) {
  let dark = fromMs;
  let lit = fromMs;
  while (noonSunHeightAt(lit) <= NOON_ABOVE_HORIZON) {
    dark = lit;
    lit += Math.max(turnMs, (lit - fromMs) * POLAR_NIGHT_STEP_SHARE);
    if (lit - fromMs > LONGEST_POLAR_NIGHT_MS) return null;
  }
  while (lit - dark > turnMs) {
    const middle = (dark + lit) / 2;
    if (noonSunHeightAt(middle) <= NOON_ABOVE_HORIZON) dark = middle;
    else lit = middle;
  }
  return lit;
}

function firstSunUp({ sunHeightAt, turnMs, fromMs }) {
  const stepMs = turnMs / STEPS_PER_TURN;
  for (let ms = fromMs; ms <= fromMs + MOST_TURNS_SEARCHED * turnMs; ms += stepMs) if (sunHeightAt(ms) > 0) return ms;
  return null;
}

function brightestSoon({ sunHeightAt, turnMs, fromMs }) {
  const stepMs = turnMs / STEPS_PER_TURN / FINE_STEPS_PER_STEP;
  let best = { ms: fromMs, height: sunHeightAt(fromMs) };
  for (let ms = fromMs; best.height < SUN_WELL_UP && ms < fromMs + turnMs / 2; ms += stepMs) {
    const height = sunHeightAt(ms);
    if (height > best.height) best = { ms, height };
  }
  return best.ms;
}

export function nextDayMs({ sunHeightAt, noonSunHeightAt, turnMs, fromMs }) {
  if (!Number.isFinite(turnMs)) return null;
  const nightEndsMs = endOfPolarNight({ noonSunHeightAt, turnMs, fromMs });
  if (nightEndsMs === null) return null;
  const sunUpMs = firstSunUp({ sunHeightAt, turnMs, fromMs: nightEndsMs });
  return sunUpMs === null ? null : brightestSoon({ sunHeightAt, turnMs, fromMs: sunUpMs });
}
