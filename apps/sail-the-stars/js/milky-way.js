import { createRandom } from './random.js';

export const DEGREES = Math.PI / 180;
export const LY_PER_PC = 3.26156;
export const AU_PER_LY = 63241;
export const PC_PER_YEAR_PER_KM_S = 1.02271e-6;

export const SUN_RADIUS = 8150;
export const SUN_HEIGHT = 5.5;
export const SUN_POSITION = [0, SUN_RADIUS, SUN_HEIGHT];
export const SUN_PECULIAR = [11.1, 12.24, 7.25];
const FASTEST_STAR_DRIFT_KM_S = 100;
const STILL = [0, 0, 0];

const FLAT_SPEED = 236;
const RISE_SCALE = 900;
export const BAR_ANGLE = 28 * DEGREES;
const BAR_PATTERN_SPEED = 39;

export const MAP_HALF_WIDTH = 26000;
export const MAP_SIZE = 1024;
export const GALAXY_RADIUS = 28000;
export const GALAXY_HALF_HEIGHT = 6000;

export const DISK = {
  midplane: 1,
  scaleLength: 2600,
  scaleHeight: 300,
  thick: 0.078,
  thickScaleLength: 2000,
  thickScaleHeight: 900,
  youngPerArm: 2,
  youngScaleHeight: 60,
  bulge: 78,
  bulgeScales: [700, 290, 250],
  longBar: 5.5,
  longBarScales: [4300, 500, 180],
  dustPerPc: 0.0011,
  dustScaleLength: 3500,
  dustScaleHeight: 95,
  dustArmFloor: 0.3,
  dustArmGain: 1.7,
  dustLaneInset: 315,
  armedFloor: 0.15,
  holeRadius: 2900,
  holePower: 1.71,
};

export const fromGalactic = (l, b, distance) => {
  const along = distance * Math.cos(b * DEGREES);
  return [along * Math.sin(l * DEGREES), SUN_RADIUS - along * Math.cos(l * DEGREES), SUN_HEIGHT + distance * Math.sin(b * DEGREES)];
};

const EQUATORIAL_TO_GALACTIC = [
  [-0.0548755604, -0.873437090, -0.4838350155],
  [0.4941094279, -0.44482963, 0.7469822445],
  [-0.867666149, -0.1980763734, 0.4559837762],
];

export function directionFromEquatorial(ra, dec) {
  const along = [Math.cos(dec * DEGREES) * Math.cos(ra * DEGREES), Math.cos(dec * DEGREES) * Math.sin(ra * DEGREES), Math.sin(dec * DEGREES)];
  return EQUATORIAL_TO_GALACTIC.map((row) => row[0] * along[0] + row[1] * along[1] + row[2] * along[2]);
}

export const equatorialToFrame = (vector) => velocityFromHeliocentric(EQUATORIAL_TO_GALACTIC.map((row) => row[0] * vector[0] + row[1] * vector[1] + row[2] * vector[2]));

export function frameToEquatorial([x, y, z]) {
  const galactic = [-y, x, z];
  return [0, 1, 2].map((axis) => EQUATORIAL_TO_GALACTIC.reduce((sum, row, k) => sum + row[axis] * galactic[k], 0));
}

export const fromHeliocentric = ([towardCentre, towardRotation, north]) => [towardRotation, SUN_RADIUS - towardCentre, SUN_HEIGHT + north];

export const velocityFromHeliocentric = ([towardCentre, towardRotation, north]) => [towardRotation, -towardCentre, north];
export const SUN_VELOCITY = velocityFromHeliocentric(SUN_PECULIAR);

export const circularSpeed = (radius) => FLAT_SPEED * (1 - Math.exp(-radius / RISE_SCALE));

export const angularSpeed = (radius) => (circularSpeed(radius) * PC_PER_YEAR_PER_KM_S) / Math.max(radius, 50);

export const BAR_ANGULAR_SPEED = (BAR_PATTERN_SPEED * PC_PER_YEAR_PER_KM_S) / 1000;

export function turnAzimuth([x, y, z], angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [x * cos + y * sin, -x * sin + y * cos, z];
}

let yearsSinceEpoch = 0;
export const setStarYears = (years) => {
  yearsSinceEpoch = years;
};
export const starYears = () => yearsSinceEpoch;
export const driftReachPc = () => Math.abs(yearsSinceEpoch) * FASTEST_STAR_DRIFT_KM_S * PC_PER_YEAR_PER_KM_S;

function travelled(present, peculiar, years) {
  const [x, y, z] = turnAzimuth(present, angularSpeed(Math.hypot(present[0], present[1])) * years);
  const drift = PC_PER_YEAR_PER_KM_S * years;
  return [x + peculiar[0] * drift, y + peculiar[1] * drift, z + peculiar[2] * drift];
}

const sunShifts = new Map();
function sunShift(years) {
  if (!sunShifts.has(years)) {
    if (sunShifts.size > 8) sunShifts.clear();
    const [x, y, z] = travelled(SUN_POSITION, SUN_VELOCITY, years);
    sunShifts.set(years, [x - SUN_POSITION[0], y - SUN_POSITION[1], z - SUN_POSITION[2]]);
  }
  return sunShifts.get(years);
}

export function positionSeenAt(present, peculiar, delayYears, years = yearsSinceEpoch) {
  const [x, y, z] = travelled(present, peculiar, years - delayYears);
  const [sunX, sunY, sunZ] = sunShift(years);
  return [x - sunX, y - sunY, z - sunZ];
}

export const placeNow = (present, peculiar = STILL) => positionSeenAt(present, peculiar, 0);

export function movingWithTime(star) {
  const present = star.present ?? star.position;
  let placedFor = NaN;
  let placed = present;
  return Object.defineProperties(star, {
    present: { value: present, enumerable: true, configurable: true },
    position: {
      get() {
        if (placedFor !== yearsSinceEpoch) {
          placed = (star.placeAt ?? placeNow)(present, star.velocity);
          placedFor = yearsSinceEpoch;
        }
        return placed;
      },
      enumerable: true,
      configurable: true,
    },
  });
}

const ARMS = [
  { name: '3-kpc near', kinkAzimuth: 15, kinkRadius: 3520, pitchBefore: -4.2, pitchAfter: -4.2, pitchBeyond: -4.2, width: 180, from: -40, to: 60, strength: 0.5, oldStrength: 0.2 },
  { name: '3-kpc far', kinkAzimuth: 195, kinkRadius: 3520, pitchBefore: -4.2, pitchAfter: -4.2, pitchBeyond: -4.2, width: 180, from: 140, to: 240, strength: 0.4, oldStrength: 0.2 },
  { name: 'Norma', kinkAzimuth: 18, kinkRadius: 4460, pitchBefore: -1, pitchAfter: 19.5, width: 140, from: -60, to: 140, strength: 0.9, oldStrength: 0.3 },
  { name: 'Scutum-Centaurus', kinkAzimuth: 23, kinkRadius: 4910, pitchBefore: 14.1, pitchAfter: 12.1, width: 230, from: -90, to: 240, strength: 1, oldStrength: 1 },
  { name: 'Sagittarius-Carina', kinkAzimuth: 24, kinkRadius: 6040, pitchBefore: 17.1, pitchAfter: 1, width: 270, from: -110, to: 150, strength: 1, oldStrength: 0.3 },
  { name: 'Local', kinkAzimuth: 9, kinkRadius: 8260, pitchBefore: 11.4, pitchAfter: 11.4, width: 310, from: -40, to: 70, strength: 0.6, oldStrength: 0.2 },
  { name: 'Perseus', kinkAzimuth: 40, kinkRadius: 8870, pitchBefore: 10.3, pitchAfter: 8.7, width: 350, from: -120, to: 200, strength: 1, oldStrength: 1 },
  { name: 'Outer', kinkAzimuth: 18, kinkRadius: 12240, pitchBefore: 3, pitchAfter: 9.4, width: 650, from: -90, to: 180, strength: 0.7, oldStrength: 0.3 },
];
const FITTED_AZIMUTHS = {
  '3-kpc near': [15, 18], '3-kpc far': [195, 198], Norma: [5, 54], 'Scutum-Centaurus': [0, 104],
  'Sagittarius-Carina': [2, 97], Local: [-8, 34], Perseus: [-23, 115], Outer: [-16, 71],
};
const WIDTH_GROWTH = 0.042;
const EXTRAPOLATED_PITCH = 12;
const ARM_TAPER = 35;
const FAR_SIDE_REACH = 200;
const UNMEASURED_STRENGTH = 0.6;
const ARM_SEED = 6744;
const WANDER_SPACING = 18;
const MEASURED_WANDER_PC = 120;
const GUESSED_WANDER_PC = 450;
const CLUMP_SPACING = 6;
const CLUMP_SPREAD = 1.2;
const WIDTH_SPREAD = 0.3;
const SPUR_GAPS = [10, 28];
const SPUR_CHANCE = 0.7;
const SPUR_PITCHES = [35, 55];
const SPUR_LENGTHS_PC = [700, 2500];
const SPUR_STRENGTHS = [0.3, 0.7];
const SPUR_WIDTH_SHARE = 0.5;
const SPUR_OLD_SHARE = 0.3;
const SPUR_STEP_PC = 40;
const FRAGMENT_COUNT = 520;
const FRAGMENT_RADII = [3000, 15000];
const FRAGMENT_PITCHES = [10, 35];
const FRAGMENT_LENGTHS_PC = [500, 2000];
const FRAGMENT_WIDTHS_PC = [120, 320];
const FRAGMENT_STRENGTHS = [0.2, 0.7];
const MEASURED_NEIGHBOURHOOD_PC = [1000, 3000];
const GUESSED_ARM_RADII = [2500, 17000];
const GUESSED_ARM_EDGE_PC = 1500;
const WANDER_RADIUS_SHARE = 0.05;

function insideGuessedRadii(radius) {
  const [inner, outer] = GUESSED_ARM_RADII;
  return Math.min(1, Math.max(0, (radius - inner) / GUESSED_ARM_EDGE_PC, 0), Math.max(0, (outer - radius) / GUESSED_ARM_EDGE_PC));
}

function madeUpShare(x, y) {
  const [calm, free] = MEASURED_NEIGHBOURHOOD_PC;
  const t = Math.min(1, Math.max(0, (Math.hypot(x - SUN_POSITION[0], y - SUN_POSITION[1]) - calm) / (free - calm)));
  return t * t * (3 - 2 * t);
}

function measuredRadius(arm, azimuth) {
  const pitch = (azimuth <= arm.kinkAzimuth ? arm.pitchBefore : arm.pitchAfter) * DEGREES;
  return arm.kinkRadius * Math.exp(-(azimuth - arm.kinkAzimuth) * DEGREES * Math.tan(pitch));
}

function armRadius(arm, azimuth) {
  const [fittedFrom, fittedTo] = FITTED_AZIMUTHS[arm.name];
  const edge = Math.min(fittedTo, Math.max(fittedFrom, azimuth));
  const pitch = (arm.pitchBeyond ?? EXTRAPOLATED_PITCH) * DEGREES;
  return measuredRadius(arm, edge) * Math.exp(-(azimuth - edge) * DEGREES * Math.tan(pitch));
}

function smoothNoise(seed, spacing) {
  const knots = new Map();
  const knot = (index) => {
    if (!knots.has(index)) knots.set(index, createRandom(seed ^ Math.imul(index, 0x9e3779b1)).normal());
    return knots.get(index);
  };
  return (azimuth) => {
    const at = azimuth / spacing;
    const index = Math.floor(at);
    const blend = (at - index) * (at - index) * (3 - 2 * (at - index));
    return knot(index) * (1 - blend) + knot(index + 1) * blend;
  };
}

const extendsAround = (arm) => arm.pitchBeyond === undefined;
const reachOf = (arm) => (extendsAround(arm) ? [arm.from - FAR_SIDE_REACH, arm.to + FAR_SIDE_REACH] : [arm.from, arm.to]);

const ARM_LOOKS = ARMS.map((arm, index) => {
  const seed = ARM_SEED + 7919 * index;
  return { wander: smoothNoise(seed, WANDER_SPACING), clumps: smoothNoise(seed + 1, CLUMP_SPACING), widths: smoothNoise(seed + 2, WANDER_SPACING) };
});

function armPoint(arm, look, azimuth) {
  const [fittedFrom, fittedTo] = FITTED_AZIMUTHS[arm.name];
  const [from, to] = reachOf(arm);
  const outside = Math.max(fittedFrom - azimuth, azimuth - fittedTo, 0);
  const guessed = Math.min(1, outside / ARM_TAPER);
  const traced = armRadius(arm, azimuth);
  const madeUp = madeUpShare(traced * Math.sin(azimuth * DEGREES), traced * Math.cos(azimuth * DEGREES));
  const wander = Math.min(MEASURED_WANDER_PC + (GUESSED_WANDER_PC - MEASURED_WANDER_PC) * guessed, WANDER_RADIUS_SHARE * traced);
  const radius = traced + madeUp * look.wander(azimuth) * wander;
  const kept = outside === 0 ? 1 : insideGuessedRadii(traced);
  const fade = Math.max(UNMEASURED_STRENGTH, 1 - guessed) * kept * Math.min(1, (azimuth - from) / ARM_TAPER, (to - azimuth) / ARM_TAPER);
  const clumpSpread = CLUMP_SPREAD * madeUp;
  const clumping = Math.exp(clumpSpread * look.clumps(azimuth) - 0.5 * clumpSpread * clumpSpread);
  return {
    x: radius * Math.sin(azimuth * DEGREES),
    y: radius * Math.cos(azimuth * DEGREES),
    radius,
    width: (arm.width + WIDTH_GROWTH * (radius - arm.kinkRadius)) * Math.exp(WIDTH_SPREAD * madeUp * look.widths(azimuth)),
    strength: arm.strength * Math.max(0, fade) * clumping,
    oldStrength: arm.oldStrength * Math.max(0, fade),
    fitted: outside === 0,
  };
}

export function armTraces(stepDegrees = 1) {
  return ARMS.map((arm, index) => {
    const [from, to] = reachOf(arm);
    const points = [];
    for (let azimuth = from; azimuth <= to; azimuth += stepDegrees) points.push(armPoint(arm, ARM_LOOKS[index], azimuth));
    return { name: arm.name, points };
  });
}

function spurFrom(start, azimuth, random) {
  return trailingStreak(start.radius, azimuth, {
    pitch: random.between(...SPUR_PITCHES),
    length: random.between(...SPUR_LENGTHS_PC),
    width: start.width * SPUR_WIDTH_SHARE,
    strength: start.strength * random.between(...SPUR_STRENGTHS),
  });
}

function trailingStreak(startRadius, azimuth, { pitch: pitchDegrees, length, width, strength }) {
  const pitch = Math.tan(pitchDegrees * DEGREES);
  const points = [];
  let along = 0;
  let turned = azimuth;
  while (along <= length) {
    const radius = startRadius * Math.exp((azimuth - turned) * DEGREES * pitch);
    const x = radius * Math.sin(turned * DEGREES);
    const y = radius * Math.cos(turned * DEGREES);
    const left = (1 - along / length) * madeUpShare(x, y);
    points.push({
      x,
      y,
      width,
      strength: strength * left,
      oldStrength: strength * SPUR_OLD_SHARE * left,
    });
    turned -= (SPUR_STEP_PC * Math.cos(Math.atan(pitch))) / radius / DEGREES;
    along += SPUR_STEP_PC;
  }
  return points;
}

const SPURS = ARMS.flatMap((arm, index) => {
  if (!extendsAround(arm)) return [];
  const random = createRandom(ARM_SEED + 104729 * (index + 1));
  const [from, to] = reachOf(arm);
  const spurs = [];
  for (let azimuth = from + random.between(...SPUR_GAPS); azimuth < to; azimuth += random.between(...SPUR_GAPS)) {
    if (random.next() < SPUR_CHANCE) spurs.push(spurFrom(armPoint(arm, ARM_LOOKS[index], azimuth), azimuth, random));
  }
  return spurs;
});

const FRAGMENTS = (() => {
  const random = createRandom(ARM_SEED + 1);
  const [inner, outer] = FRAGMENT_RADII;
  return Array.from({ length: FRAGMENT_COUNT }, () => trailingStreak(Math.sqrt(random.between(inner * inner, outer * outer)), random.between(0, 360), {
    pitch: random.between(...FRAGMENT_PITCHES),
    length: random.between(...FRAGMENT_LENGTHS_PC),
    width: random.between(...FRAGMENT_WIDTHS_PC),
    strength: random.between(...FRAGMENT_STRENGTHS),
  }));
})();

function galaxyTraces(stepDegrees) {
  return [...armTraces(stepDegrees).map(({ points }) => points), ...SPURS, ...FRAGMENTS];
}

export function buildArmMap() {
  const map = new Float32Array(2 * MAP_SIZE * MAP_SIZE);
  const texel = (2 * MAP_HALF_WIDTH) / MAP_SIZE;
  for (const points of galaxyTraces(1)) {
    for (const point of points) {
      if (point.strength <= 0) continue;
      const reach = 3 * point.width;
      const column0 = Math.max(0, Math.floor((point.x - reach + MAP_HALF_WIDTH) / texel));
      const column1 = Math.min(MAP_SIZE - 1, Math.ceil((point.x + reach + MAP_HALF_WIDTH) / texel));
      const row0 = Math.max(0, Math.floor((point.y - reach + MAP_HALF_WIDTH) / texel));
      const row1 = Math.min(MAP_SIZE - 1, Math.ceil((point.y + reach + MAP_HALF_WIDTH) / texel));
      const spread = 2 * point.width * point.width;
      for (let row = row0; row <= row1; row++) {
        const dy = (row + 0.5) * texel - MAP_HALF_WIDTH - point.y;
        for (let column = column0; column <= column1; column++) {
          const dx = (column + 0.5) * texel - MAP_HALF_WIDTH - point.x;
          const falloff = Math.exp(-(dx * dx + dy * dy) / spread);
          const index = 2 * (row * MAP_SIZE + column);
          map[index] = Math.max(map[index], point.strength * falloff);
          map[index + 1] = Math.max(map[index + 1], point.oldStrength * falloff);
        }
      }
    }
  }
  return map;
}

const NO_ARMS = { young: 0, old: 0 };

export function sampleArmMap(map, x, y) {
  const column = ((x + MAP_HALF_WIDTH) / (2 * MAP_HALF_WIDTH)) * MAP_SIZE - 0.5;
  const row = ((y + MAP_HALF_WIDTH) / (2 * MAP_HALF_WIDTH)) * MAP_SIZE - 0.5;
  const c = Math.floor(column);
  const r = Math.floor(row);
  if (c < 0 || r < 0 || c >= MAP_SIZE - 1 || r >= MAP_SIZE - 1) return NO_ARMS;
  const fx = column - c;
  const fy = row - r;
  const blend = (channel) => {
    const at = 2 * (r * MAP_SIZE + c) + channel;
    const below = map[at] * (1 - fx) + map[at + 2] * fx;
    const above = map[at + 2 * MAP_SIZE] * (1 - fx) + map[at + 2 * MAP_SIZE + 2] * fx;
    return below * (1 - fy) + above * fy;
  };
  return { young: blend(0), old: blend(1) };
}

const sech2 = (value) => {
  const c = Math.cosh(Math.min(Math.abs(value), 40));
  return 1 / (c * c);
};

export function youngRadialTaper(radius) {
  const inner = 1 / (1 + Math.exp(-(radius - 3000) / 400));
  const outer = 1 / (1 + Math.exp((radius - 15000) / 1200));
  return inner * outer;
}

export const STAR_FORMATION_GAS_POWER = 1.4;
const starFormationPerYoungFalloff = (radius) => Math.exp(-STAR_FORMATION_GAS_POWER * (radius - SUN_RADIUS) / DISK.dustScaleLength);
const RADIAL_SAMPLES = Array.from({ length: 600 }, (_, i) => (i + 0.5) * 50);
const youngWeighted = (value) => RADIAL_SAMPLES.reduce((sum, radius) => sum + youngRadialTaper(radius) * radius * value(radius), 0);
export const STAR_FORMATION_PER_YOUNG_AT_SUN = youngWeighted(() => 1) / youngWeighted(starFormationPerYoungFalloff);

function bulgeShape(x, y, z, [a, b, c]) {
  const cos = Math.cos(BAR_ANGLE);
  const sin = Math.sin(BAR_ANGLE);
  const along = x * sin + y * cos;
  const across = x * cos - y * sin;
  return Math.hypot(along / a, across / b, z / c);
}

const BAR_FACE_ON_RATIO = DISK.bulgeScales[1] / DISK.bulgeScales[0];
const diskKept = (radius) => 1 - Math.exp(-((radius / DISK.holeRadius) ** DISK.holePower));
const thinColumn = (radius, z) => DISK.midplane * Math.exp(-(radius - SUN_RADIUS) / DISK.scaleLength) * sech2(z / DISK.scaleHeight);

const thickColumn = (radius, z) => DISK.thick * Math.exp(-(radius - SUN_RADIUS) / DISK.thickScaleLength) * Math.exp(-Math.abs(z) / DISK.thickScaleHeight);

function diskInBar(x, y, z) {
  const barRadius = bulgeShape(x, y, 0, [1, BAR_FACE_ON_RATIO, 1]);
  return ((thinColumn(barRadius, z) + thickColumn(barRadius, z)) * (1 - diskKept(barRadius))) / BAR_FACE_ON_RATIO;
}

export function oldShape([x, y, z], arms) {
  const radius = Math.hypot(x, y);
  const disk = (thinColumn(radius, z) * (0.85 + 0.3 * arms.old) + thickColumn(radius, z)) * diskKept(radius);
  const bulge = DISK.bulge * Math.exp(-bulgeShape(x, y, z, DISK.bulgeScales));
  const longBar = DISK.longBar * Math.exp(-(bulgeShape(x, y, z, DISK.longBarScales) ** 4));
  const outerEdge = 1 / (1 + Math.exp((radius - 16000) / 1500));
  return disk * outerEdge + diskInBar(x, y, z) + bulge + longBar;
}

function armsFromTraces(x, y) {
  let young = 0;
  for (const points of galaxyTraces(1)) {
    for (const point of points) {
      young = Math.max(young, point.strength * Math.exp(-((point.x - x) ** 2 + (point.y - y) ** 2) / (2 * point.width * point.width)));
    }
  }
  return young;
}

export const ARMED_NORMAL = 1 / (DISK.armedFloor + armsFromTraces(SUN_POSITION[0], SUN_POSITION[1]));

const dustArmFactor = (arm) => DISK.dustArmFloor + DISK.dustArmGain * arm;
const outwardBy = ([x, y], distance) => {
  const stretch = 1 + distance / Math.max(Math.hypot(x, y), 1);
  return [x * stretch, y * stretch];
};
export const DUST_AT_SUN = (DISK.dustPerPc * dustArmFactor(armsFromTraces(SUN_POSITION[0], SUN_POSITION[1])))
  / dustArmFactor(armsFromTraces(...outwardBy(SUN_POSITION, DISK.dustLaneInset)));

export function armedShape([x, y, z], arms) {
  const radius = Math.hypot(x, y);
  const outerEdge = 1 / (1 + Math.exp((radius - 16000) / 1500));
  const thin = thinColumn(radius, z) * diskKept(radius);
  return thin * outerEdge * (DISK.armedFloor + arms.young) * ARMED_NORMAL;
}

export function youngShape([x, y, z], arms) {
  const arm = arms.young;
  if (arm <= 0 || Math.abs(z) > 20 * DISK.youngScaleHeight) return 0;
  const radius = Math.hypot(x, y);
  return DISK.youngPerArm * arm * youngRadialTaper(radius) * Math.exp(-Math.abs(z) / DISK.youngScaleHeight);
}

export const toLightYears = (parsecs) => parsecs * LY_PER_PC;
