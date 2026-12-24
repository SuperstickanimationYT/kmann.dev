import { createRandom } from './random.js';

export const ARM_MAP_SIZE = 256;

const LOOKS = {
  G: { wanderShare: 0.04, clumpSpread: 0.35, spurChance: 0.3, branchChance: 0.2, fragmentsPerArea: 1, armStrength: 1 },
  M: { wanderShare: 0.07, clumpSpread: 0.5, spurChance: 0.6, branchChance: 0.5, fragmentsPerArea: 4, armStrength: 1 },
  F: { wanderShare: 0.1, clumpSpread: 0.7, spurChance: 0.7, branchChance: 0.3, fragmentsPerArea: 12, armStrength: 0.5 },
};
const ARM_STARTS = [0.4, 1.1];
const ARM_ENDS = [3.4, 5];
const PHASE_JITTER_DEGREES = 15;
const PITCH_JITTER = [0.8, 1.25];
const ARM_TAPER_SCALE_LENGTHS = 0.6;
const MEASURED_ARM_TAPER_SCALE_LENGTHS = 0.25;
const WIDTH_BASE_SCALE_LENGTHS = 0.05;
const WIDTH_PER_RADIUS = 0.05;
const WIDTH_SPREAD = 0.3;
const WANDER_SPACING_RADIANS = 0.35;
const CLUMP_SPACING_RADIANS = 0.12;
const SPUR_GAPS_RADIANS = [0.17, 0.5];
const SPUR_PITCH_FACTORS = [2.2, 3.5];
const SPUR_LENGTHS = [0.3, 1];
const SPUR_STRENGTHS = [0.3, 0.7];
const SPUR_WIDTH_SHARE = 0.5;
const SPUR_OLD_SHARE = 0.3;
const BRANCH_RADII = [1.3, 2.8];
const BRANCH_PITCH_FACTORS = [0.8, 1.4];
const BRANCH_LENGTHS = [1.5, 4];
const BRANCH_STRENGTHS = [0.4, 0.8];
const FRAGMENT_RADII = [0.5, 5];
const FRAGMENT_PITCH_FACTORS = [1, 2.2];
const FRAGMENT_LENGTHS = [0.2, 0.8];
const FRAGMENT_WIDTHS = [0.07, 0.14];
const FRAGMENT_STRENGTHS = [0.15, 0.5];
const OLD_WIDTH_FACTOR = 1.6;
const STEP_WIDTHS = 0.5;
const SPLAT_SIGMAS = 3;
const FLOOR = 0.1;
const RADIAL_BINS = 128;
const MOST_PITCH_DEGREES = 60;

export const narrowestArmFeature = (scaleLength) => FRAGMENT_WIDTHS[0] * scaleLength;

function smoothNoise(random, spacing) {
  const knots = [];
  const knot = (index) => {
    while (knots.length <= index) knots.push(random.normal());
    return knots[index];
  };
  return (along) => {
    const at = Math.max(0, along) / spacing;
    const index = Math.floor(at);
    const blend = (at - index) * (at - index) * (3 - 2 * (at - index));
    return knot(index) * (1 - blend) + knot(index + 1) * blend;
  };
}

const openPitch = (degrees) => Math.tan(Math.min(degrees, MOST_PITCH_DEGREES) * (Math.PI / 180));

function streak({ radius, azimuth, pitchDegrees, length, width, strength, oldStrength = 0 }) {
  const tanPitch = openPitch(pitchDegrees);
  const sinPitch = Math.sin(Math.atan(tanPitch));
  const points = [];
  let r = radius;
  for (let along = 0; along <= length; along += STEP_WIDTHS * width) {
    const left = 1 - along / length;
    const theta = azimuth - Math.log(r / radius) / tanPitch;
    points.push({ radius: r, azimuth: theta, width, strength: strength * left, oldStrength: oldStrength * left });
    r += STEP_WIDTHS * width * sinPitch;
  }
  return points;
}

function clumpyWidths(look, scaleLength, random) {
  const clumps = smoothNoise(random, CLUMP_SPACING_RADIANS);
  const widths = smoothNoise(random, WANDER_SPACING_RADIANS);
  return (radius, turned) => ({
    width: (WIDTH_BASE_SCALE_LENGTHS * scaleLength + WIDTH_PER_RADIUS * radius) * Math.exp(WIDTH_SPREAD * widths(turned)),
    clumping: Math.exp(look.clumpSpread * clumps(turned) - 0.5 * look.clumpSpread ** 2),
  });
}

const armPoint = ({ radius, azimuth, width, clumping, fade }, look) => ({
  radius,
  azimuth,
  width,
  strength: look.armStrength * fade * clumping,
  oldStrength: fade * Math.sqrt(clumping),
});

function traceMeasuredArm(path, look, scaleLength, random) {
  const widthAndClumping = clumpyWidths(look, scaleLength, random);
  const taper = MEASURED_ARM_TAPER_SCALE_LENGTHS * scaleLength;
  const lengthOf = (from, to) => Math.hypot(to.radius - from.radius, 0.5 * (from.radius + to.radius) * (to.azimuth - from.azimuth));
  const pathLength = path.slice(1).reduce((sum, to, i) => sum + lengthOf(path[i], to), 0);
  const first = path[0];
  const last = path[path.length - 1];
  const points = [];
  let before = 0;
  let along = 0;
  path.slice(1).forEach((to, i) => {
    const from = path[i];
    const length = lengthOf(from, to);
    while (along <= before + length) {
      const share = (along - before) / length;
      const radius = from.radius * (to.radius / from.radius) ** share;
      const azimuth = from.azimuth + share * (to.azimuth - from.azimuth);
      const { width, clumping } = widthAndClumping(radius, first.azimuth - azimuth);
      points.push(armPoint({ radius, azimuth, width, clumping, fade: Math.min(1, along / taper, (pathLength - along) / taper) }, look));
      along += STEP_WIDTHS * width;
    }
    before += length;
  });
  return { points, pitchDegrees: Math.atan(Math.log(last.radius / first.radius) / (first.azimuth - last.azimuth)) * (180 / Math.PI) };
}

function traceMadeUpArm(index, arms, look, scaleLength, random) {
  const start = random.between(...ARM_STARTS) * scaleLength;
  const end = random.between(...ARM_ENDS) * scaleLength;
  const pitchDegrees = arms.pitchDegrees * random.between(...PITCH_JITTER);
  const tanPitch = openPitch(pitchDegrees);
  const sinPitch = Math.sin(Math.atan(tanPitch));
  const startAzimuth = (arms.phaseDegrees + (360 * index) / arms.count + random.between(-1, 1) * PHASE_JITTER_DEGREES) * (Math.PI / 180)
    - Math.log(start / scaleLength) / tanPitch;
  const wander = smoothNoise(random, WANDER_SPACING_RADIANS);
  const widthAndClumping = clumpyWidths(look, scaleLength, random);
  const taper = ARM_TAPER_SCALE_LENGTHS * scaleLength;
  const points = [];
  for (let r = start; r <= end;) {
    const turned = Math.log(r / start) / tanPitch;
    const { width, clumping } = widthAndClumping(r, turned);
    const fade = Math.min(1, (r - start) / taper, (end - r) / taper);
    points.push(armPoint({ radius: r * (1 + look.wanderShare * wander(turned)), azimuth: startAzimuth - turned, width, clumping, fade }, look));
    r += STEP_WIDTHS * width * sinPitch;
  }
  return { points, pitchDegrees };
}

function offshoots(arm, look, scaleLength, random) {
  const pieces = [];
  let sinceSpur = random.between(...SPUR_GAPS_RADIANS);
  const first = arm.points[0];
  arm.points.forEach((point) => {
    if (first.azimuth - point.azimuth < sinceSpur) return;
    sinceSpur += random.between(...SPUR_GAPS_RADIANS);
    if (random.next() >= look.spurChance) return;
    const strength = point.strength * random.between(...SPUR_STRENGTHS);
    pieces.push(streak({
      ...point,
      pitchDegrees: arm.pitchDegrees * random.between(...SPUR_PITCH_FACTORS),
      length: random.between(...SPUR_LENGTHS) * scaleLength,
      width: point.width * SPUR_WIDTH_SHARE,
      strength,
      oldStrength: strength * SPUR_OLD_SHARE,
    }));
  });
  if (random.next() < look.branchChance) {
    const wanted = random.between(...BRANCH_RADII) * scaleLength;
    const from = arm.points.find((point) => point.radius >= wanted);
    if (from) {
      pieces.push(streak({
        ...from,
        pitchDegrees: arm.pitchDegrees * random.between(...BRANCH_PITCH_FACTORS),
        length: random.between(...BRANCH_LENGTHS) * scaleLength,
        strength: from.strength * random.between(...BRANCH_STRENGTHS),
        oldStrength: from.oldStrength * SPUR_OLD_SHARE,
      }));
    }
  }
  return pieces;
}

function fragments(arms, look, scaleLength, random, outer) {
  const inner = FRAGMENT_RADII[0] * scaleLength;
  const count = Math.round(look.fragmentsPerArea * Math.PI * (outer * outer - inner * inner) / (scaleLength * scaleLength));
  return Array.from({ length: count }, () => streak({
    radius: Math.sqrt(random.between(inner * inner, outer * outer)),
    azimuth: random.between(0, 2 * Math.PI),
    pitchDegrees: arms.pitchDegrees * random.between(...FRAGMENT_PITCH_FACTORS),
    length: random.between(...FRAGMENT_LENGTHS) * scaleLength,
    width: random.between(...FRAGMENT_WIDTHS) * scaleLength,
    strength: random.between(...FRAGMENT_STRENGTHS),
  }));
}

const SCRATCH = Array.from({ length: 4 }, () => new Float32Array(ARM_MAP_SIZE));

function gaussianAlong(into, first, last, middle, falloff) {
  for (let i = first; i <= last; i++) into[i - first] = Math.exp(falloff * (i - middle) * (i - middle));
  return into;
}

function splatMax(map, size, pixelPc, reach, { radius, azimuth, width, strength, oldStrength }) {
  if (strength <= 0 && oldStrength <= 0) return;
  const column = (radius * Math.cos(azimuth) + reach) / pixelPc - 0.5;
  const row = (radius * Math.sin(azimuth) + reach) / pixelPc - 0.5;
  const youngSigma = width / pixelPc;
  const oldSigma = OLD_WIDTH_FACTOR * youngSigma;
  const extent = Math.ceil(SPLAT_SIGMAS * (oldStrength > 0 ? oldSigma : youngSigma));
  const [x0, x1] = [Math.max(0, Math.floor(column) - extent), Math.min(size - 1, Math.ceil(column) + extent)];
  const [y0, y1] = [Math.max(0, Math.floor(row) - extent), Math.min(size - 1, Math.ceil(row) + extent)];
  if (x0 > x1 || y0 > y1) return;
  const youngFalloff = -0.5 / (youngSigma * youngSigma);
  const oldFalloff = -0.5 / (oldSigma * oldSigma);
  const youngAcross = gaussianAlong(SCRATCH[0], x0, x1, column, youngFalloff);
  const youngDown = gaussianAlong(SCRATCH[1], y0, y1, row, youngFalloff);
  const oldAcross = gaussianAlong(SCRATCH[2], x0, x1, column, oldFalloff);
  const oldDown = gaussianAlong(SCRATCH[3], y0, y1, row, oldFalloff);
  for (let y = y0; y <= y1; y++) {
    const young = strength * youngDown[y - y0];
    const old = oldStrength * oldDown[y - y0];
    for (let x = x0; x <= x1; x++) {
      const at = 2 * (y * size + x);
      const youngHere = young * youngAcross[x - x0];
      if (youngHere > map[at]) map[at] = youngHere;
      const oldHere = old * oldAcross[x - x0];
      if (oldHere > map[at + 1]) map[at + 1] = oldHere;
    }
  }
}

function evenedAroundEachRadius(map, size, pixelPc, reach) {
  const binOf = (x, y) => {
    const radius = Math.hypot((x + 0.5) * pixelPc - reach, (y + 0.5) * pixelPc - reach);
    return radius < reach ? Math.floor((radius / reach) * RADIAL_BINS) : -1;
  };
  const sums = new Float64Array(2 * RADIAL_BINS);
  const counts = new Float64Array(RADIAL_BINS);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const bin = binOf(x, y);
      if (bin < 0) continue;
      const at = 2 * (y * size + x);
      sums[2 * bin] += FLOOR + map[at];
      sums[2 * bin + 1] += FLOOR + map[at + 1];
      counts[bin]++;
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const bin = binOf(x, y);
      const at = 2 * (y * size + x);
      for (let channel = 0; channel < 2; channel++) {
        map[at + channel] = bin < 0 || !counts[bin] ? 1 : (FLOOR + map[at + channel]) / (sums[2 * bin + channel] / counts[bin]);
      }
    }
  }
  return map;
}

export function traceArmMap(arms, { scaleLength, reach, seed, measuredPaths }) {
  const look = LOOKS[arms.style];
  const random = createRandom(seed);
  const size = ARM_MAP_SIZE;
  const pixelPc = (2 * reach) / size;
  const traced = measuredPaths?.map((path) => traceMeasuredArm(path, look, scaleLength, random))
    ?? Array.from({ length: arms.count }, (_, index) => traceMadeUpArm(index, arms, look, scaleLength, random));
  const outermostFragment = measuredPaths ? Math.max(...measuredPaths.flat().map(({ radius }) => radius)) : FRAGMENT_RADII[1] * scaleLength;
  const pieces = [
    ...traced.map(({ points }) => points),
    ...traced.flatMap((arm) => offshoots(arm, look, scaleLength, random)),
    ...fragments(arms, look, scaleLength, random, outermostFragment),
  ];
  const map = new Float32Array(2 * size * size);
  pieces.forEach((points) => points.forEach((point) => splatMax(map, size, pixelPc, reach, point)));
  return { reach, size, pixelPc, values: evenedAroundEachRadius(map, size, pixelPc, reach) };
}
