import { AU, SUN_MASS, SUN_RADIUS } from './units.js';

const SUN_TEMPERATURE_K = 5772;
const SNOW_LINE_AROUND_SUN = 2.7 * AU;
const MAIN_SEQUENCE_RADIUS_TOLERANCE = 2;

const DWARF_TEMPERATURES_K = [
  ['O', 3, 44900], ['O', 5, 41400], ['O', 7, 36500], ['O', 9, 31900],
  ['B', 0, 31400], ['B', 1, 26000], ['B', 2, 20600], ['B', 3, 17000], ['B', 5, 15700], ['B', 8, 12300], ['B', 9, 10700],
  ['A', 0, 9700], ['A', 2, 8800], ['A', 5, 8180], ['A', 7, 7800],
  ['F', 0, 7220], ['F', 2, 6810], ['F', 5, 6550], ['F', 8, 6170],
  ['G', 0, 5920], ['G', 2, 5770], ['G', 5, 5660], ['G', 8, 5490],
  ['K', 0, 5280], ['K', 2, 5040], ['K', 5, 4440], ['K', 7, 4050],
  ['M', 0, 3850], ['M', 2, 3560], ['M', 4, 3210], ['M', 5, 3060], ['M', 6, 2810], ['M', 8, 2500], ['M', 9, 2380],
];

const HABITABLE_EDGES = {
  recentVenus: [1.776, 2.136e-4, 2.533e-8, -1.332e-11, -3.097e-15],
  runawayGreenhouse: [1.107, 1.332e-4, 1.58e-8, -8.308e-12, -1.931e-15],
  maximumGreenhouse: [0.356, 6.171e-5, 1.698e-9, -3.198e-12, -5.575e-16],
  earlyMars: [0.32, 5.547e-5, 1.526e-9, -2.874e-12, -5.011e-16],
};
const HABITABLE_FIT_COOLEST_K = 2600;
const HABITABLE_FIT_HOTTEST_K = 7200;

function mainSequenceLuminositySun(massSun) {
  if (massSun < 0.43) return 0.23 * massSun ** 2.3;
  if (massSun < 2) return massSun ** 4;
  if (massSun < 55) return 1.4 * massSun ** 3.5;
  return 32000 * massSun;
}

const mainSequenceRadiusSun = (massSun) => (massSun < 1 ? massSun ** 0.8 : massSun ** 0.57);

export function stellarProperties(star) {
  const massSun = star.massKg / SUN_MASS;
  const radiusSun = star.radiusM / SUN_RADIUS;
  const luminositySun = mainSequenceLuminositySun(massSun);
  const temperatureK = SUN_TEMPERATURE_K * (luminositySun / radiusSun ** 2) ** 0.25;
  const radiusOverMainSequence = radiusSun / mainSequenceRadiusSun(massSun);
  return {
    luminositySun,
    temperatureK,
    spectralType: spectralType(temperatureK),
    onMainSequence: radiusOverMainSequence < MAIN_SEQUENCE_RADIUS_TOLERANCE && radiusOverMainSequence > 1 / MAIN_SEQUENCE_RADIUS_TOLERANCE,
    mainSequenceRadiusM: mainSequenceRadiusSun(massSun) * SUN_RADIUS,
  };
}

function subtypeNumber(letter, subtype) {
  return 'OBAFGKM'.indexOf(letter) * 10 + subtype;
}

function spectralType(temperatureK) {
  const hottest = DWARF_TEMPERATURES_K[0];
  const coolest = DWARF_TEMPERATURES_K[DWARF_TEMPERATURES_K.length - 1];
  if (temperatureK >= hottest[2]) return `${hottest[0]}${hottest[1]}`;
  if (temperatureK <= coolest[2]) return `${coolest[0]}${coolest[1]}`;
  const cooler = DWARF_TEMPERATURES_K.findIndex(([, , anchorK]) => anchorK <= temperatureK);
  const [hotLetter, hotSubtype, hotK] = DWARF_TEMPERATURES_K[cooler - 1];
  const [coolLetter, coolSubtype, coolK] = DWARF_TEMPERATURES_K[cooler];
  const hotNumber = subtypeNumber(hotLetter, hotSubtype);
  const coolNumber = subtypeNumber(coolLetter, coolSubtype);
  const along = Math.log(hotK / temperatureK) / Math.log(hotK / coolK);
  const number = Math.round(hotNumber + along * (coolNumber - hotNumber));
  return `${'OBAFGKM'[Math.floor(number / 10)]}${number % 10}`;
}

function habitableEdge({ luminositySun, temperatureK }, coefficients) {
  const offset = Math.min(HABITABLE_FIT_HOTTEST_K, Math.max(HABITABLE_FIT_COOLEST_K, temperatureK)) - SUN_TEMPERATURE_K;
  const [base, ...powers] = coefficients;
  const effectiveFlux = powers.reduce((sum, coefficient, index) => sum + coefficient * offset ** (index + 1), base);
  return Math.sqrt(luminositySun / effectiveFlux) * AU;
}

export function habitableZone(properties) {
  return {
    optimisticInner: habitableEdge(properties, HABITABLE_EDGES.recentVenus),
    inner: habitableEdge(properties, HABITABLE_EDGES.runawayGreenhouse),
    outer: habitableEdge(properties, HABITABLE_EDGES.maximumGreenhouse),
    optimisticOuter: habitableEdge(properties, HABITABLE_EDGES.earlyMars),
    extrapolated: properties.temperatureK < HABITABLE_FIT_COOLEST_K || properties.temperatureK > HABITABLE_FIT_HOTTEST_K,
  };
}

export const snowLine = ({ luminositySun }) => SNOW_LINE_AROUND_SUN * Math.sqrt(luminositySun);

export function habitableVerdict(zone, distanceM) {
  if (distanceM >= zone.inner && distanceM <= zone.outer) return 'inside';
  if (distanceM >= zone.optimisticInner && distanceM <= zone.optimisticOuter) return 'edge';
  return distanceM < zone.optimisticInner ? 'too-hot' : 'too-cold';
}
