import { createRandom } from './random.js';
import { galaxyExtent, projectToFrame } from './galaxy.js';

const ASPECT = 4 / 3;
const MOST_FIELD_STARS = 1630;
const MOST_BACKGROUND_GALAXIES = 7550;
const STAR_COUNT_SLOPE = 0.32;
const FAINTEST_STAR = 0.0000004;
const MOST_MAGNITUDES_BRIGHTER = 10.6;
const DETECTOR_WHITE_SHARE = 0.15;
const FIELD_CROWDING_SPREAD = 0.5;

function blackbodyColour(kelvin) {
  const t = kelvin / 100;
  const red = t <= 66 ? 1 : Math.min(1, 1.29 * (t - 60) ** -0.1332);
  const green = t <= 66 ? Math.min(1, Math.max(0, 0.39 * Math.log(t) - 0.631)) : Math.min(1, 1.13 * (t - 60) ** -0.0755);
  const blue = t >= 66 ? 1 : t <= 19 ? 0 : Math.min(1, Math.max(0, 0.543 * Math.log(t - 10) - 1.196));
  const brightest = Math.max(red, green, blue);
  return [red / brightest, green / brightest, blue / brightest];
}

const starColour = (kelvin) => blackbodyColour(kelvin).map((channel) => DETECTOR_WHITE_SHARE + (1 - DETECTOR_WHITE_SHARE) * channel);

function fieldStars(random, amount) {
  const crowding = Math.exp(FIELD_CROWDING_SPREAD * random.normal());
  const count = Math.round(MOST_FIELD_STARS * amount ** 1.5 * crowding);
  const stars = [];
  for (let i = 0; i < count; i++) {
    const magnitudesBrighter = Math.min(MOST_MAGNITUDES_BRIGHTER, -Math.log10(Math.max(random.next(), 1e-9)) / STAR_COUNT_SLOPE);
    const flux = FAINTEST_STAR * 10 ** (0.4 * magnitudesBrighter);
    const kelvin = random.pick([[3400, 2], [4300, 4], [5200, 5], [6000, 4], [7500, 2], [11000, 1]]) * random.between(0.9, 1.1);
    stars.push({
      place: [random.between(-0.5, 0.5) * ASPECT, random.between(-0.5, 0.5)],
      flux,
      colour: starColour(kelvin),
    });
  }
  const foreground = random.next() < 0.4 ? random.integer(1, 3) : 0;
  for (let i = 0; i < foreground; i++) {
    stars.push({
      place: [random.between(-0.5, 0.5) * ASPECT, random.between(-0.5, 0.5)],
      flux: 10 ** random.between(-2.9, -1.3),
      colour: starColour(random.pick([[3900, 2], [5800, 2], [7500, 3], [10000, 4], [16000, 3]])),
    });
  }
  return stars;
}

function backgroundGalaxy(random, place, kind) {
  const nearness = random.next() ** 18;
  const halfLight = 0.000541 + 0.0011 * random.next() ** 2 + 0.0133 * nearness * random.between(0.5, 1.2);
  const index = kind === 'elliptical' ? 4 : random.pick([[1, 4], [2, 1]]);
  const axisRatio = kind === 'elliptical' ? random.between(0.55, 1) : Math.max(0.12, Math.abs(Math.cos(random.between(0, Math.PI / 2))));
  const scale = halfLight / (2 * index - 0.327) ** index;
  const surfaceBrightness = 0.0681 * 10 ** random.between(0, 1.15) * (1 + 0.6 * nearness);
  const reddening = 0.631 * random.next() ** 2;
  const colour = {
    elliptical: [1, random.between(0.7, 0.85) - 0.3 * reddening, random.between(0.5, 0.65) - 0.4 * reddening],
    spiral: [1, random.between(0.84, 0.96) - 0.2 * reddening, random.between(0.72, 1) - 0.4 * reddening],
    starburst: [random.between(0.72, 0.92), random.between(0.82, 0.92), 1],
  }[kind];
  const spiralDetail = kind === 'spiral' && halfLight > 0.004;
  return {
    place,
    flux: surfaceBrightness * 2 * Math.PI * axisRatio * (halfLight / 1.68) ** 2,
    colour: colour.map((channel) => Math.max(0.141, channel)),
    shape: [scale, axisRatio, random.between(0, Math.PI), index],
    detail: [
      spiralDetail ? random.between(0.1, 0.45) : 0,
      kind === 'elliptical' ? 0 : random.between(0.05, kind === 'starburst' ? 0.1 : 0.35),
      random.between(2, 4.5) * (random.next() < 0.5 ? -1 : 1),
      random.between(0, 2 * Math.PI),
    ],
  };
}

function backgroundGalaxies(random, amount) {
  const crowding = Math.exp(FIELD_CROWDING_SPREAD * random.normal());
  const count = Math.round(MOST_BACKGROUND_GALAXIES * amount ** 1.4 * crowding);
  const groups = Array.from({ length: random.integer(0, 3) }, () => [random.between(-0.5, 0.5) * ASPECT, random.between(-0.5, 0.5)]);
  const galaxies = [];
  for (let i = 0; i < count; i++) {
    const grouped = groups.length && random.next() < 0.12;
    const centre = grouped ? groups[random.integer(0, groups.length - 1)] : null;
    const place = centre
      ? [centre[0] + random.normal() * 0.035, centre[1] + random.normal() * 0.035]
      : [random.between(-0.5, 0.5) * ASPECT, random.between(-0.5, 0.5)];
    const kind = grouped ? random.pick([['elliptical', 3], ['spiral', 1]]) : random.pick([['spiral', 5], ['elliptical', 2], ['starburst', 2]]);
    galaxies.push(backgroundGalaxy(random, place, kind));
  }
  return galaxies;
}

function globularClusters(random, settings) {
  const bulge = settings.bulge / 100;
  const count = Math.round(15 + 160 * bulge ** 2);
  const { diskScale } = galaxyExtent();
  const coreRadius = diskScale;
  const clusters = [];
  for (let i = 0; i < count; i++) {
    const radius = coreRadius * ((1 - random.next() * 0.985) ** (-1 / 1.6) - 1);
    if (radius > diskScale * 9) continue;
    const z = random.between(-1, 1);
    const angle = random.between(0, 2 * Math.PI);
    const ring = Math.sqrt(1 - z * z);
    const point = [radius * ring * Math.cos(angle), radius * ring * Math.sin(angle), radius * z];
    const magnitudeSpread = random.normal() * 1.2;
    clusters.push({
      place: projectToFrame(point, settings),
      flux: 0.0000015 * 10 ** (-0.4 * magnitudeSpread) * (settings.size / 60) ** 2,
      colour: blackbodyColour(random.between(4600, 5600)),
      shape: [0.00008, 1, 0, 1],
      detail: [0, 0, 0, 0],
    });
  }
  return clusters;
}

const packStars = (stars) => new Float32Array(stars.flatMap(({ place, flux, colour }) => [...place, flux, ...colour]));
const packBlobs = (blobs) => new Float32Array(blobs.flatMap(({ place, flux, colour, shape, detail }) => [...place, flux, ...colour, ...shape, ...detail]));

export function buildSky(settings) {
  const random = createRandom(settings.seed * 7 + 3);
  const stars = fieldStars(random, settings.stars / 100);
  const behind = [...backgroundGalaxies(random, settings.background / 100), ...globularClusters(random, settings)];
  return {
    stars: packStars(stars),
    starCount: stars.length,
    behind: packBlobs(behind),
    behindCount: behind.length,
    spikeRoll: random.between(0, Math.PI),
  };
}
