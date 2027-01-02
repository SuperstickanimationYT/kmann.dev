import { DEGREES } from './milky-way.js';
import { narrowAxis, radiusBelowKm } from './solar-system.js';
import { add, cross, dot, normalize, orthonormal, scale, subtract } from './vectors.js';

const HIDDEN_PAST_LIMB_SUN_RADII = 1.01;
const EARTH_NIGHT = {
  distanceRadii: 45,
  landscape: { fieldHeight: 1.35 * DEGREES, sunAt: [0.22, 0.12], limbward: [0.86, 0.51] },
  portrait: { fieldHeight: 2 * DEGREES, sunAt: [0.25, 0.42], limbward: [0.42, 0.91] },
};
const MARS_DAY = { distanceRadii: 20, fromSunward: 35 * DEGREES, aboveEquator: 15 * DEGREES, halfWidth: 6 * DEGREES, halfHeight: 4.5 * DEGREES, realSecondsPerSpin: 20, spinHours: 24.6229 };
const SATURN_CRESCENT = { distanceRadii: 20, pastShadow: 60 * DEGREES, aboveRings: 20 * DEGREES, halfWidth: 7.5 * DEGREES, halfHeight: 4.5 * DEGREES };
const EARTHRISE = { altitudeKm: 2000, earthRadiiAboveHorizon: 1.6, halfWidth: 3 * DEGREES, halfHeight: 2 * DEGREES, leastLitShare: 0.3 };
const SUBJECT_AT = { landscape: [0.42, 0], portrait: [0, 0.38] };
const TOTAL_ECLIPSE_2027 = { latitude: 25.687 * DEGREES, longitude: 32.64 * DEGREES, altitudeKm: 0.3, aroundMs: Date.UTC(2027, 7, 2, 10, 5), searchMs: 45 * 60000, halfWidth: 1 * DEGREES, halfHeight: 1 * DEGREES };
const GOLDEN = (Math.sqrt(5) - 1) / 2;
const SEARCH_STEPS = 40;

const named = (bodies, name) => bodies.find((body) => body.name === name);
const angleBetween = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(normalize(a), normalize(b)))));

function framed(toSubject, up, { halfWidth, halfHeight }, aspect) {
  const [x, y] = aspect < 1 ? SUBJECT_AT.portrait : SUBJECT_AT.landscape;
  const tanY = Math.max(Math.tan(halfHeight) / (1 - Math.abs(y)), Math.tan(halfWidth) / ((1 - Math.abs(x)) * aspect));
  const centred = orthonormal(toSubject, up);
  const forward = subtract(centred.forward, add(scale(centred.right, x * tanY * aspect), scale(centred.up, y * tanY)));
  return { ship: orthonormal(forward, up), fieldHeight: 2 * Math.atan(tanY) };
}

function sunBehindLimb(body, sun, { distanceRadii, limbward: [across, upward] }) {
  const toSunKm = subtract(sun.fromSunKm, body.fromSunKm);
  const sunDistanceKm = Math.hypot(...toSunKm);
  const sunward = scale(toSunKm, 1 / sunDistanceKm);
  const right = normalize(cross(sunward, body.north));
  const up = cross(right, sunward);
  const limbward = normalize(add(scale(right, across), scale(up, upward)));
  const distanceKm = distanceRadii * body.radiusKm;
  const bodyRadius = Math.asin(1 / distanceRadii);
  const sunRadius = Math.asin(sun.radiusKm / (sunDistanceKm + distanceKm));
  const apart = (bodyRadius - HIDDEN_PAST_LIMB_SUN_RADII * sunRadius) / (1 - distanceKm / sunDistanceKm);
  const offsetKm = scale(add(scale(sunward, -Math.cos(apart)), scale(limbward, Math.sin(apart))), distanceKm);
  return { offsetKm, toSun: normalize(subtract(toSunKm, offsetKm)), right, up };
}

function earthNight(bodies, aspect) {
  const earth = named(bodies, 'Earth');
  const layout = aspect < 1 ? EARTH_NIGHT.portrait : EARTH_NIGHT.landscape;
  const { offsetKm, toSun, right, up } = sunBehindLimb(earth, named(bodies, 'Sun'), { distanceRadii: EARTH_NIGHT.distanceRadii, limbward: layout.limbward });
  const tanY = Math.tan(layout.fieldHeight / 2);
  const aside = add(scale(right, layout.sunAt[0] * tanY * aspect), scale(up, layout.sunAt[1] * tanY));
  return { holder: earth, offsetKm, ship: orthonormal(subtract(toSun, aside), up), fieldHeight: layout.fieldHeight };
}

function marsDay(bodies, aspect) {
  const mars = named(bodies, 'Mars');
  const across = normalize(cross(mars.sunward, mars.north));
  const level = add(scale(mars.sunward, Math.cos(MARS_DAY.fromSunward)), scale(across, Math.sin(MARS_DAY.fromSunward)));
  const outward = normalize(add(scale(level, Math.cos(MARS_DAY.aboveEquator)), scale(mars.north, Math.sin(MARS_DAY.aboveEquator))));
  const offsetKm = scale(outward, MARS_DAY.distanceRadii * mars.radiusKm);
  return { holder: mars, offsetKm, ...framed(scale(outward, -1), mars.north, MARS_DAY, aspect) };
}

function saturnCrescent(bodies, aspect) {
  const saturn = named(bodies, 'Saturn');
  const sunUp = dot(saturn.sunward, saturn.north);
  const sunwardInRings = normalize(subtract(saturn.sunward, scale(saturn.north, sunUp)));
  const along = normalize(cross(saturn.north, sunwardInRings));
  const inRings = add(scale(sunwardInRings, -Math.cos(SATURN_CRESCENT.pastShadow)), scale(along, Math.sin(SATURN_CRESCENT.pastShadow)));
  const unlitSide = sunUp > 0 ? -1 : 1;
  const outward = add(scale(inRings, Math.cos(SATURN_CRESCENT.aboveRings)), scale(saturn.north, unlitSide * Math.sin(SATURN_CRESCENT.aboveRings)));
  return { holder: saturn, offsetKm: scale(outward, SATURN_CRESCENT.distanceRadii * saturn.radiusKm), ...framed(scale(outward, -1), saturn.north, SATURN_CRESCENT, aspect) };
}

function earthLitShareFromMoon(bodies) {
  const earth = named(bodies, 'Earth');
  const phase = angleBetween(earth.sunward, subtract(named(bodies, 'Moon').fromSunKm, earth.fromSunKm));
  return (1 + Math.cos(phase)) / 2;
}

function earthrise(bodies, aspect) {
  const moon = named(bodies, 'Moon');
  const earth = named(bodies, 'Earth');
  const toEarthKm = subtract(earth.fromSunKm, moon.fromSunKm);
  const toEarth = normalize(toEarthKm);
  const reachKm = moon.radiusKm + EARTHRISE.altitudeKm;
  const horizonDip = Math.acos(moon.radiusKm / reachKm);
  const earthElevation = EARTHRISE.earthRadiiAboveHorizon * Math.asin(earth.radiusKm / Math.hypot(...toEarthKm)) - horizonDip;
  const level = normalize(cross(toEarth, moon.north));
  const overhead = add(scale(toEarth, Math.sin(earthElevation)), scale(level, Math.cos(earthElevation)));
  const offsetKm = scale(overhead, reachKm);
  return { holder: moon, offsetKm, ...framed(subtract(toEarthKm, offsetKm), overhead, EARTHRISE, aspect) };
}

function groundOffsetKm(body, { latitude, longitude, altitudeKm }) {
  const up = add(add(scale(body.meridian, Math.cos(latitude) * Math.cos(longitude)), scale(narrowAxis(body), Math.cos(latitude) * Math.sin(longitude))), scale(body.north, Math.sin(latitude)));
  return scale(up, radiusBelowKm(body, up) + altitudeKm);
}

function sunMoonApartFromGround(bodies) {
  const earth = named(bodies, 'Earth');
  const here = add(earth.fromSunKm, groundOffsetKm(earth, TOTAL_ECLIPSE_2027));
  return angleBetween(subtract(named(bodies, 'Sun').fromSunKm, here), subtract(named(bodies, 'Moon').fromSunKm, here));
}

function closest(apartAt, fromMs, toMs) {
  let [low, high] = [fromMs, toMs];
  for (let step = 0; step < SEARCH_STEPS; step++) {
    const [early, late] = [high - GOLDEN * (high - low), low + GOLDEN * (high - low)];
    if (apartAt(early) < apartAt(late)) high = late;
    else low = early;
  }
  return (low + high) / 2;
}

let midTotalityMs = null;

function midTotality(placeAt) {
  const { aroundMs, searchMs } = TOTAL_ECLIPSE_2027;
  midTotalityMs ??= closest((ms) => sunMoonApartFromGround(placeAt(ms)), aroundMs - searchMs, aroundMs + searchMs);
  return midTotalityMs;
}

function totalEclipse(bodies, aspect) {
  const earth = named(bodies, 'Earth');
  const offsetKm = groundOffsetKm(earth, TOTAL_ECLIPSE_2027);
  const toSun = subtract(named(bodies, 'Sun').fromSunKm, add(earth.fromSunKm, offsetKm));
  return { holder: earth, offsetKm, ...framed(toSun, offsetKm, TOTAL_ECLIPSE_2027, aspect) };
}

const MARS_SPIN_PER_REAL_SECOND = (MARS_DAY.spinHours * 3600) / MARS_DAY.realSecondsPerSpin;

const MENU_SCENES = [
  { frame: earthNight },
  { frame: marsDay, downloadsLittle: true, clock: (ownMs) => ({ simMs: ownMs, simPerReal: MARS_SPIN_PER_REAL_SECOND }) },
  { frame: totalEclipse, clock: (ownMs, placeAt) => ({ simMs: midTotality(placeAt), simPerReal: 0 }) },
  { frame: saturnCrescent, downloadsLittle: true },
  { frame: earthrise, suits: (bodies) => earthLitShareFromMoon(bodies) >= EARTHRISE.leastLitShare },
];

export function pickMenuScene(bodies, last, { firstVisit = false, random = Math.random } = {}) {
  const fitting = MENU_SCENES.filter((scene) => scene !== last && (scene.downloadsLittle || !firstVisit) && (scene.suits?.(bodies) ?? true));
  return fitting[Math.floor(random() * fitting.length)];
}

export const turnedApart = (a, b) => Math.hypot(...subtract(a.forward, b.forward));
