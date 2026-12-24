import { BRIGHT_GALAXY_CATALOGUE } from './bright-galaxy-catalogue.js';
import { createRandom } from './random.js';

const M51_ARMS = {
  turnsAgainstNormal: false,
  eastAndNorthArcsec: [
    [[36, 46], [16, 60], [-9, 67], [-36, 63], [-64, 49], [-86, 23], [-99, -13], [-96, -55], [-78, -101], [-37, -137], [19, -152], [78, -137], [121, -94], [145, -40], [157, 20], [164, 93], [145, 187], [79, 287]],
    [[-29, -49], [-10, -60], [14, -64], [41, -61], [65, -45], [85, -20], [105, 16], [108, 63], [86, 110], [41, 138], [-12, 135], [-60, 118], [-104, 92], [-136, 49], [-154, -5], [-164, -71], [-159, -159], [-103, -238]],
  ],
};

const BRIGHT_GALAXIES = [
  { leda: 'NGC0221', label: 'M32', kind: 'elliptical' },
  { leda: 'NGC0598', label: 'M33', common: 'Triangulum Galaxy', kind: 'spiral', arms: 2, armStyle: 'F' },
  { leda: 'NGC4472', label: 'M49', kind: 'elliptical' },
  { leda: 'NGC5194', label: 'M51', common: 'Whirlpool Galaxy', kind: 'spiral', arms: 2, measuredArms: M51_ARMS },
  { leda: 'NGC5195', label: 'M51b', kind: 'lenticular', companionOf: { leda: 'NGC5194', kpcCloser: 1.7 } },
  { leda: 'NGC4579', label: 'M58', kind: 'spiral', arms: 2 },
  { leda: 'NGC4621', label: 'M59', kind: 'elliptical' },
  { leda: 'NGC4649', label: 'M60', kind: 'elliptical' },
  { leda: 'NGC4303', label: 'M61', kind: 'spiral', arms: 2 },
  { leda: 'NGC5055', label: 'M63', common: 'Sunflower Galaxy', kind: 'spiral', arms: 2, armStyle: 'F' },
  { leda: 'NGC4826', label: 'M64', common: 'Black Eye Galaxy', kind: 'spiral', arms: 2 },
  { leda: 'NGC3623', label: 'M65', kind: 'spiral', arms: 2 },
  { leda: 'NGC3627', label: 'M66', kind: 'spiral', arms: 2 },
  { leda: 'NGC0628', label: 'M74', common: 'Phantom Galaxy', kind: 'spiral', arms: 2 },
  { leda: 'NGC1068', label: 'M77', common: 'Cetus A', kind: 'spiral', arms: 2 },
  { leda: 'NGC3031', label: 'M81', common: "Bode's Galaxy", kind: 'spiral', arms: 2 },
  { leda: 'NGC3034', label: 'M82', common: 'Cigar Galaxy', kind: 'spiral', arms: 2, armStyle: 'F' },
  { leda: 'NGC5236', label: 'M83', common: 'Southern Pinwheel Galaxy', kind: 'spiral', arms: 2 },
  { leda: 'NGC4374', label: 'M84', kind: 'elliptical' },
  { leda: 'NGC4382', label: 'M85', kind: 'lenticular' },
  { leda: 'NGC4406', label: 'M86', kind: 'elliptical' },
  { leda: 'NGC4486', label: 'M87', common: 'Virgo A', kind: 'elliptical' },
  { leda: 'NGC4501', label: 'M88', kind: 'spiral', arms: 2 },
  { leda: 'NGC4552', label: 'M89', kind: 'elliptical' },
  { leda: 'NGC4569', label: 'M90', kind: 'spiral', arms: 2 },
  { leda: 'NGC4548', label: 'M91', kind: 'spiral', arms: 2 },
  { leda: 'NGC4736', label: 'M94', kind: 'spiral', arms: 2, armStyle: 'F' },
  { leda: 'NGC3351', label: 'M95', kind: 'spiral', arms: 2 },
  { leda: 'NGC3368', label: 'M96', kind: 'spiral', arms: 2 },
  { leda: 'NGC4192', label: 'M98', kind: 'spiral', arms: 2 },
  { leda: 'NGC4254', label: 'M99', kind: 'spiral', arms: 3 },
  { leda: 'NGC4321', label: 'M100', kind: 'spiral', arms: 2 },
  { leda: 'NGC5457', label: 'M101', common: 'Pinwheel Galaxy', kind: 'spiral', arms: 2 },
  { leda: 'NGC5866', label: 'M102', common: 'Spindle Galaxy', kind: 'lenticular' },
  { leda: 'NGC4594', label: 'M104', common: 'Sombrero Galaxy', kind: 'spiral', arms: 2 },
  { leda: 'NGC3379', label: 'M105', kind: 'elliptical' },
  { leda: 'NGC4258', label: 'M106', kind: 'spiral', arms: 2 },
  { leda: 'NGC3556', label: 'M108', kind: 'spiral', arms: 2, armStyle: 'F' },
  { leda: 'NGC3992', label: 'M109', kind: 'spiral', arms: 2 },
  { leda: 'NGC0205', label: 'M110', kind: 'elliptical' },
  { leda: 'NGC4236', label: 'Caldwell 3', kind: 'spiral', arms: 2, armStyle: 'F' },
  { leda: 'IC0342', label: 'Caldwell 5', common: 'Hidden Galaxy', kind: 'spiral', arms: 2, armStyle: 'M' },
  { leda: 'NGC2403', label: 'Caldwell 7', kind: 'spiral', arms: 2, armStyle: 'F' },
  { leda: 'NGC6946', label: 'Caldwell 12', common: 'Fireworks Galaxy', kind: 'spiral', arms: 4, armStyle: 'M' },
  { leda: 'NGC0147', label: 'Caldwell 17', kind: 'elliptical' },
  { leda: 'NGC0185', label: 'Caldwell 18', kind: 'elliptical' },
  { leda: 'NGC4449', label: 'Caldwell 21', kind: 'irregular' },
  { leda: 'NGC0891', label: 'Caldwell 23', kind: 'spiral', arms: 2 },
  { leda: 'NGC1275', label: 'Caldwell 24', common: 'Perseus A', kind: 'lenticular' },
  { leda: 'NGC4244', label: 'Caldwell 26', kind: 'spiral', arms: 2, armStyle: 'F' },
  { leda: 'NGC5005', label: 'Caldwell 29', kind: 'spiral', arms: 2 },
  { leda: 'NGC7331', label: 'Caldwell 30', kind: 'spiral', arms: 2, armStyle: 'M' },
  { leda: 'NGC4631', label: 'Caldwell 32', common: 'Whale Galaxy', kind: 'spiral', arms: 2, armStyle: 'F' },
  { leda: 'NGC4884', label: 'Caldwell 35', catalogueName: 'NGC 4889', kind: 'elliptical' },
  { leda: 'NGC4559', label: 'Caldwell 36', kind: 'spiral', arms: 2 },
  { leda: 'NGC4565', label: 'Caldwell 38', common: 'Needle Galaxy', kind: 'spiral', arms: 2 },
  { leda: 'NGC3626', label: 'Caldwell 40', kind: 'lenticular' },
  { leda: 'NGC7814', label: 'Caldwell 43', kind: 'spiral', arms: 2 },
  { leda: 'NGC7479', label: 'Caldwell 44', kind: 'spiral', arms: 2 },
  { leda: 'NGC5248', label: 'Caldwell 45', kind: 'spiral', arms: 2 },
  { leda: 'NGC2775', label: 'Caldwell 48', kind: 'spiral', arms: 2, armStyle: 'F' },
  { leda: 'IC1613', label: 'Caldwell 51', kind: 'irregular' },
  { leda: 'NGC4697', label: 'Caldwell 52', kind: 'elliptical' },
  { leda: 'NGC3115', label: 'Caldwell 53', common: 'Spindle Galaxy', kind: 'lenticular' },
  { leda: 'NGC6822', label: 'Caldwell 57', common: "Barnard's Galaxy", kind: 'irregular' },
  { leda: 'NGC4038', label: 'Caldwell 60', common: 'Antennae Galaxies', kind: 'irregular' },
  { leda: 'NGC4039', label: 'Caldwell 61', common: 'Antennae Galaxies', kind: 'irregular' },
  { leda: 'NGC0247', label: 'Caldwell 62', kind: 'spiral', arms: 2 },
  { leda: 'NGC0253', label: 'Caldwell 65', common: 'Sculptor Galaxy', kind: 'spiral', arms: 2 },
  { leda: 'NGC1097', label: 'Caldwell 67', kind: 'spiral', arms: 2 },
  { leda: 'NGC0300', label: 'Caldwell 70', kind: 'spiral', arms: 2 },
  { leda: 'NGC0055', label: 'Caldwell 72', kind: 'irregular' },
  { leda: 'NGC5128', label: 'Caldwell 77', common: 'Centaurus A', kind: 'lenticular' },
  { leda: 'NGC4945', label: 'Caldwell 83', kind: 'spiral', arms: 2 },
  { leda: 'NGC6744', label: 'Caldwell 101', kind: 'spiral', arms: 2, armStyle: 'M' },
];

const ARM_CONTRAST_BY_STYLE = { G: 1, M: 0.9, F: 0.8 };
const OLD_STAR_ARM_CONTRAST_BY_STYLE = { G: 0.7, M: 0.45, F: 0.2 };
const UNKNOWN_ARM_STYLE = 'M';
const ISOPHOTAL_RADIUS_IN_SCALE_LENGTHS = 3.1;
const BULGE_RADIUS_PER_SCALE_LENGTH = 0.22;
const ELLIPTICAL_RADIUS_PER_ISOPHOTAL_RADIUS = 0.35;
const BULGE_FLATTENING = 0.3;
const THICKNESS_PER_SCALE_LENGTH = { spiral: 1 / 7, lenticular: 1 / 4, irregular: 1 / 3, elliptical: 1 / 2 };
const DISK_SHARE = { lenticular: 0.6, irregular: 0.8, elliptical: 0 };
const IRREGULAR_SERSIC_INDEX = 0.5;
const IRREGULAR_CORE_PER_SCALE_LENGTH = 0.5;
const ELLIPTICAL_SERSIC_INDEX = 4;
const LENTICULAR_SERSIC_INDEX = 3;
const MOST_ELLIPTICAL_FLATTENING = 0.7;
const STRONG_BAR_SHARE = 0.5;
const WEAK_BAR_SHARE = 0.25;
const BAR_HALF_MASS_PER_SCALE_LENGTH = 0.6;
const BAR_ANGLE_IN_DISK_DEGREES = [15, 75];
const HALF_TURN_DEGREES = 180;
const FULL_TURN_DEGREES = 360;
const INNER_RING_PER_BAR_HALF_MASS = 2.4;
const INNER_RING_WITHOUT_BAR_PER_SCALE_LENGTH = 1.2;
const OUTER_RING_PER_INNER_RING = 2.2;
const RING_WIDTH_SHARE = 0.15;
const INNER_RING_STRENGTH = 0.4;
const OUTER_RING_STRENGTH = 0.3;
const SMOOTH_SHARE_OF_MAIN_RING = 0.3;
const MPC_TO_KPC = 1000;
const ARCMIN = Math.PI / 10800;
const SOLAR_BLUE_ABSOLUTE = 5.44;
const LIGHT_UNIT = 1e10;

const byHubbleStage = (table) => (stage) => {
  const points = Object.entries(table).map(([key, value]) => [Number(key), value]).sort((a, b) => a[0] - b[0]);
  if (stage <= points[0][0]) return points[0][1];
  const above = points.findIndex(([key]) => key >= stage);
  if (above < 0) return points[points.length - 1][1];
  const [[lowKey, lowValue], [highKey, highValue]] = [points[above - 1], points[above]];
  return lowValue + ((stage - lowKey) / (highKey - lowKey)) * (highValue - lowValue);
};

const bulgeShareOfSpiral = byHubbleStage({ 0: 0.45, 1: 0.4, 2: 0.3, 3: 0.22, 4: 0.15, 5: 0.1, 6: 0.06, 7: 0.04, 8: 0.03, 9: 0.02 });
const bulgeSersicIndex = byHubbleStage({ 0: 3, 2: 2.5, 4: 1.8, 6: 1.2, 8: 1 });
const armPitchDegrees = byHubbleStage({ 0: 8, 2: 11, 4: 16, 6: 22, 8: 26 });
const blueMinusVisual = byHubbleStage({ '-5': 0.96, '-2': 0.9, 0: 0.86, 2: 0.78, 4: 0.65, 6: 0.52, 8: 0.46, 10: 0.42 });
const dustFaceOnMagnitudes = byHubbleStage({ '-2': 0.05, 0: 0.15, 2: 0.3, 4: 0.3, 6: 0.2, 8: 0.12, 10: 0.08 });
const starFormationPerLightUnit = byHubbleStage({ '-5': 0.003, '-2': 0.02, 0: 0.05, 2: 0.12, 4: 0.3, 6: 0.5, 8: 0.6, 10: 0.6 });

const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;
const seedFrom = (text) => [...text].reduce((hash, letter) => Math.imul(hash ^ letter.charCodeAt(0), FNV_PRIME) >>> 0, FNV_OFFSET);

const spacedCatalogueName = (leda) => leda.replace(/^(NGC|IC)0*(\d+)$/, '$1 $2');
const shortLabel = (label) => label.replace(/^Caldwell /, 'C');

function barStrength(type) {
  if (!type) return 0;
  const flat = type.replace(/\\underline\{(.)\}/g, '$1');
  if (/SB|^\.?[SL]B/.test(flat) && !/SAB/.test(flat)) return STRONG_BAR_SHARE;
  if (/SAB|^\.?[SL]X/.test(flat)) return WEAK_BAR_SHARE;
  return 0;
}

const INNER_RING_TOKENS = ['r', 'rl', '\\underline{r}s'];

function ringsIn(type) {
  if (!type) return { inner: false, outer: false };
  if (type.startsWith('.')) return { inner: /^\.[SL][ABX]R/.test(type), outer: false };
  const groups = [...type.matchAll(/\(([^()]*)\)/g)].map(([, inside]) => inside);
  const variety = groups.filter((inside) => !inside.startsWith('R')).at(-1) ?? '';
  return {
    inner: variety.split(',').some((token) => INNER_RING_TOKENS.includes(token.trim())),
    outer: groups.some((inside) => inside.startsWith('R')),
  };
}

function structureFor(entry, row, scaleLength, random) {
  const hubbleStage = row.hubbleStage;
  const barred = barStrength(row.type) > 0;
  const barHalfMass = BAR_HALF_MASS_PER_SCALE_LENGTH * scaleLength;
  const { inner, outer } = ringsIn(row.type);
  const innerRadius = barred ? INNER_RING_PER_BAR_HALF_MASS * barHalfMass : INNER_RING_WITHOUT_BAR_PER_SCALE_LENGTH * scaleLength;
  const ring = (radius, ringStrength) => ({ radius, width: RING_WIDTH_SHARE * radius, strength: ringStrength });
  const rings = [...(inner ? [ring(innerRadius, INNER_RING_STRENGTH)] : []), ...(outer ? [ring(OUTER_RING_PER_INNER_RING * innerRadius, OUTER_RING_STRENGTH)] : [])];
  const style = entry.armStyle ?? row.armClass ?? UNKNOWN_ARM_STYLE;
  const madeUpTurn = random.next() < 0.5;
  return {
    turnsAgainstNormal: entry.measuredArms?.turnsAgainstNormal ?? madeUpTurn,
    arms: entry.kind === 'spiral'
      ? { count: entry.arms, pitchDegrees: armPitchDegrees(hubbleStage), contrast: ARM_CONTRAST_BY_STYLE[style], oldStarContrast: OLD_STAR_ARM_CONTRAST_BY_STYLE[style], phaseDegrees: random.between(0, FULL_TURN_DEGREES), style, seed: seedFrom(`${entry.leda} arms`), measuredArcsec: entry.measuredArms?.eastAndNorthArcsec }
      : { count: 0, pitchDegrees: 90, contrast: 0, phaseDegrees: 0 },
    rings,
    smoothShareOfMainRing: SMOOTH_SHARE_OF_MAIN_RING,
    dustFaceOnMagnitudes: entry.kind === 'elliptical' ? 0 : dustFaceOnMagnitudes(hubbleStage),
  };
}

function barFor(row, scaleLength, random) {
  const strength = barStrength(row.type);
  if (!strength) return null;
  return {
    shareOfCentre: strength,
    halfMassRadius: BAR_HALF_MASS_PER_SCALE_LENGTH * scaleLength,
    angleInDisk: random.between(...BAR_ANGLE_IN_DISK_DEGREES),
    skyPositionAngle: (row.positionAngle ?? 0) + random.between(0, HALF_TURN_DEGREES),
  };
}

const catalogueRow = (leda) => BRIGHT_GALAXY_CATALOGUE.find((row) => row.leda === leda);

const distanceKpc = ({ leda, companionOf }) => (companionOf ? distanceKpc(companionOf) - companionOf.kpcCloser : catalogueRow(leda).mpc * MPC_TO_KPC);

function galaxyFrom(entry) {
  const row = catalogueRow(entry.leda);
  const random = createRandom(seedFrom(entry.leda));
  const kpc = distanceKpc(entry);
  const isophotalRadius = row.majorArcmin * ARCMIN * kpc * 1000;
  const bar = barFor(row, isophotalRadius / ISOPHOTAL_RADIUS_IN_SCALE_LENGTHS, createRandom(seedFrom(`${entry.leda} bar`)));
  const colour = blueMinusVisual(row.hubbleStage);
  const blueAbsolute = row.blue - row.blueExtinction - (row.blueInternalExtinction ?? 0) - 5 * Math.log10(kpc * 100);
  const absolute = blueAbsolute - colour;
  const blueLight = 10 ** (-0.4 * (blueAbsolute - SOLAR_BLUE_ABSOLUTE));
  const solarMassesPerYear = row.logSolarMassesPerYear === null ? starFormationPerLightUnit(row.hubbleStage) * (blueLight / LIGHT_UNIT) : 10 ** row.logSolarMassesPerYear;
  const catalogueName = entry.catalogueName ?? spacedCatalogueName(entry.leda);
  const shared = {
    name: [entry.common, entry.label, catalogueName].filter(Boolean).join(', '),
    shortName: shortLabel(entry.label),
    ra: row.ra,
    dec: row.dec,
    kpc,
    absolute,
    colour,
    solarMassesPerYear,
    positionAngle: row.positionAngle ?? 0,
  };
  if (entry.kind === 'elliptical') {
    const effectiveRadius = ELLIPTICAL_RADIUS_PER_ISOPHOTAL_RADIUS * isophotalRadius;
    return {
      ...shared,
      diskShare: DISK_SHARE.elliptical,
      scaleLength: effectiveRadius,
      scaleHeight: THICKNESS_PER_SCALE_LENGTH.elliptical * effectiveRadius,
      inclination: 90,
      bulge: { sersicIndex: ELLIPTICAL_SERSIC_INDEX, effectiveRadius, flattening: Math.min(MOST_ELLIPTICAL_FLATTENING, 1 - row.minorArcmin / row.majorArcmin) },
    };
  }
  const scaleLength = isophotalRadius / ISOPHOTAL_RADIUS_IN_SCALE_LENGTHS;
  const disk = {
    ...shared,
    scaleLength,
    scaleHeight: THICKNESS_PER_SCALE_LENGTH[entry.kind] * scaleLength,
    inclination: row.inclination,
  };
  if (entry.kind === 'irregular') {
    return {
      ...disk,
      diskShare: DISK_SHARE.irregular,
      bulge: { sersicIndex: IRREGULAR_SERSIC_INDEX, effectiveRadius: IRREGULAR_CORE_PER_SCALE_LENGTH * scaleLength, flattening: 0 },
    };
  }
  const lenticular = entry.kind === 'lenticular';
  return {
    ...disk,
    diskShare: lenticular ? DISK_SHARE.lenticular : 1 - bulgeShareOfSpiral(row.hubbleStage),
    bulge: { sersicIndex: lenticular ? LENTICULAR_SERSIC_INDEX : bulgeSersicIndex(row.hubbleStage), effectiveRadius: BULGE_RADIUS_PER_SCALE_LENGTH * scaleLength, flattening: BULGE_FLATTENING },
    ...(bar ? { bar } : {}),
    structure: structureFor(entry, row, scaleLength, random),
  };
}

export const CATALOGUE_GALAXIES = BRIGHT_GALAXIES.map(galaxyFrom);
