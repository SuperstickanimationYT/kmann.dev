import { DEGREES, angleBetween, fromRaDec, normalized, slerp } from './sphere.js';

const BYTES_PER_STAR = 16;
const MISSING_COLOUR = -32768;
const SUN_LIKE_COLOUR_INDEX = 0.65;
const ARC_STEP = 1 * DEGREES;

function temperatureFromColourIndex(bv) {
  return 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
}

function blackbodyRgb(kelvin) {
  const t = kelvin / 100;
  const red = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const green = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492;
  const blue = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return [red, green, blue].map((channel) => Math.max(0, Math.min(255, channel)) / 255);
}

export function starColour(bv) {
  const rgb = blackbodyRgb(temperatureFromColourIndex(Math.max(-0.4, Math.min(2, bv))));
  const brightest = Math.max(...rgb);
  return rgb.map((channel) => 0.45 + 0.55 * (channel / brightest));
}

function arcPoints(a, b) {
  const steps = Math.max(1, Math.ceil(angleBetween(a, b) / ARC_STEP));
  return Array.from({ length: steps + 1 }, (_, i) => slerp(a, b, i / steps));
}

function segmentsAlong(points, out) {
  for (let i = 1; i < points.length; i++) out.push(...points[i - 1], ...points[i]);
}

function readStars(buffer) {
  const data = new DataView(buffer);
  const count = buffer.byteLength / BYTES_PER_STAR;
  const positions = new Float32Array(count * 3);
  const magnitudes = new Float32Array(count);
  const colours = new Float32Array(count * 3);
  const hips = new Uint32Array(count);
  for (let i = 0; i < count; i++) {
    const offset = i * BYTES_PER_STAR;
    positions.set(fromRaDec(data.getFloat32(offset, true) * DEGREES, data.getFloat32(offset + 4, true) * DEGREES), i * 3);
    magnitudes[i] = data.getInt16(offset + 8, true) / 1000;
    const bv = data.getInt16(offset + 10, true);
    colours.set(starColour(bv === MISSING_COLOUR ? SUN_LIKE_COLOUR_INDEX : bv / 1000), i * 3);
    hips[i] = data.getUint32(offset + 12, true);
  }
  return { count, positions, magnitudes, colours, hips };
}

function figureGeometry(figures, positionOf) {
  const segments = [];
  const constellations = figures.map((figure) => {
    const stars = new Map();
    for (const line of figure.lines) {
      const points = line.map(positionOf).filter(Boolean);
      for (let i = 1; i < points.length; i++) segmentsAlong(arcPoints(points[i - 1], points[i]), segments);
      line.forEach((hip, i) => points[i] && stars.set(hip, points[i]));
    }
    const members = [...stars.values()];
    const centre = normalized(members.reduce((sum, v) => sum.map((component, i) => component + v[i]), [0, 0, 0]));
    const radius = Math.max(...members.map((v) => angleBetween(v, centre)));
    return { ...figure, centre, radius };
  });
  return { segments: new Float32Array(segments), constellations };
}

function boundaryGeometry(boundaries) {
  const segments = [];
  for (const flat of boundaries) {
    const points = [];
    for (let i = 0; i < flat.length; i += 2) points.push(fromRaDec(flat[i] * DEGREES, flat[i + 1] * DEGREES));
    segmentsAlong(points, segments);
  }
  return new Float32Array(segments);
}

export async function loadCatalog() {
  const [buffer, sky] = await Promise.all([
    fetch('data/stars.bin').then((response) => response.arrayBuffer()),
    fetch('data/sky.json').then((response) => response.json()),
  ]);
  const stars = readStars(buffer);
  const indexOfHip = new Map();
  stars.hips.forEach((hip, i) => indexOfHip.set(hip, i));
  const positionOf = (hip) => {
    const i = indexOfHip.get(hip);
    return i === undefined ? null : Array.from(stars.positions.subarray(i * 3, i * 3 + 3));
  };
  const { segments: figureSegments, constellations } = figureGeometry(sky.figures, positionOf);
  return {
    stars,
    epoch: sky.epoch,
    magnitudeLimit: sky.magnitudeLimit,
    indexOfHip,
    positionOf,
    nameOf: (hip) => sky.names[hip],
    designationOf: (hip) => sky.bayer[hip],
    namedHips: Object.keys(sky.names).map(Number).filter((hip) => indexOfHip.has(hip)).sort((a, b) => indexOfHip.get(a) - indexOfHip.get(b)),
    designatedHips: Object.keys(sky.bayer).map(Number).filter((hip) => indexOfHip.has(hip)).sort((a, b) => indexOfHip.get(a) - indexOfHip.get(b)),
    constellations,
    deepSky: sky.deepSky.map((object) => ({ ...object, position: fromRaDec(object.ra * DEGREES, object.dec * DEGREES) })),
    figureSegments,
    boundarySegments: boundaryGeometry(sky.boundaries),
  };
}
