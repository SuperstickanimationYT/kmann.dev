export const FIELD = { across: 40, along: 32 };
export const CORE_SHARE = 0.33;
export const WIDTHS_SEEN = 3.4;
export const FLAME_ENDS_AT = 0.265;
const TAIL_SHARE = 1.8;
const SPREAD_IN = { thickAir: 0.1, thinAir: 0.26 };
const JET_RADII_PER_SCALE = 7.1;
const STEEPEST_SPREAD = 1.1;
const SPREAD_PER_DOUBLING = 0.22;
const EMPTY = -12;
const EMPTIEST = Math.exp(EMPTY);
const BELL_ENDS_AT_WIDTHS = 6;
const THINNEST_CELL_SHARE = 0.75;

const sum = (values) => values.reduce((total, value) => total + value, 0);

const spreadIn = (airShare) => SPREAD_IN.thinAir + (SPREAD_IN.thickAir - SPREAD_IN.thinAir) * airShare ** 0.35;
const flameLengths = (spread) => 1 / (spread * Math.sqrt(2 * Math.PI * FLAME_ENDS_AT));

function envelopeOf(radiusM, scaleM, spread) {
  const settledM = scaleM / JET_RADII_PER_SCALE;
  return { radiusM, growthM: settledM - radiusM, slope: Math.min(STEEPEST_SPREAD, 0.1 + SPREAD_PER_DOUBLING * Math.abs(Math.log2(settledM / radiusM))), spread };
}

export function halfWidthM({ radiusM, growthM, slope, spread }, alongM) {
  const settled = 1 - Math.exp((-alongM * slope) / Math.max(Math.abs(growthM), 0.01));
  return CORE_SHARE * (radiusM + growthM * settled) + spread * alongM;
}

const bell = (widths) => (Math.abs(widths) < BELL_ENDS_AT_WIDTHS ? Math.exp(-0.5 * widths * widths) : 0);

export const alongAt = (share, lengthM) => share * share * lengthM;

export function plumeShapeOf({ nozzles, confiningPa, airShare }) {
  const spread = spreadIn(airShare);
  const scaleOf = (thrustN) => Math.sqrt(thrustN / confiningPa);
  const thrustN = sum(nozzles.map((nozzle) => nozzle.thrustN));
  const scaleM = scaleOf(thrustN);
  const strongest = nozzles.reduce((most, nozzle) => (nozzle.thrustN > most.thrustN ? nozzle : most));
  const middle = [0, 1].map((axis) => sum(nozzles.map(({ place, thrustN: share }) => place[axis] * share)) / thrustN);
  const topZ = Math.max(...nozzles.map(({ place }) => place[2]));
  return {
    middle,
    topZ,
    scaleM,
    lengthM: flameLengths(spread) * TAIL_SHARE * scaleM + topZ - Math.min(...nozzles.map(({ place }) => place[2])),
    offsetM: Math.max(...nozzles.map(({ place }) => Math.hypot(place[0] - middle[0], place[1] - middle[1]))),
    envelope: envelopeOf(strongest.radiusM, scaleOf(strongest.thrustN), spread),
    jets: nozzles.map(({ place, radiusM, thrustN: own }) => ({ across: [place[0] - middle[0], place[1] - middle[1]], belowTopM: topZ - place[2], strength: own / confiningPa / FLAME_ENDS_AT, envelope: envelopeOf(radiusM, scaleOf(own), spread) })),
  };
}

export const reachAt = ({ offsetM, envelope }, alongM) => offsetM + WIDTHS_SEEN * halfWidthM(envelope, alongM);

export function plumeTexels(shape) {
  const { across, along } = FIELD;
  const texels = new Float32Array(across * across * along);
  const layer = new Float64Array(across * across);
  const columns = new Float64Array(across);
  const rows = new Float64Array(across);
  for (let k = 0; k < along; k++) {
    const alongM = alongAt(k / (along - 1), shape.lengthM);
    const reachM = reachAt(shape, alongM);
    const cellM = (2 * reachM) / (across - 1);
    const thinnestM = THINNEST_CELL_SHARE * cellM;
    layer.fill(0);
    for (const { across: [x, y], belowTopM, strength, envelope } of shape.jets) {
      if (alongM < belowTopM) continue;
      const widthM = Math.max(thinnestM, halfWidthM(envelope, alongM - belowTopM));
      for (let i = 0; i < across; i++) {
        columns[i] = bell((i * cellM - reachM - x) / widthM);
        rows[i] = bell((i * cellM - reachM - y) / widthM);
      }
      const peak = strength / (2 * Math.PI * widthM * widthM);
      for (let j = 0; j < across; j++) {
        const inRow = peak * rows[j];
        for (let i = 0; i < across; i++) layer[j * across + i] += inRow * columns[i];
      }
    }
    for (let index = 0; index < layer.length; index++) texels[k * layer.length + index] = layer[index] > EMPTIEST ? Math.log(layer[index]) : EMPTY;
  }
  return texels;
}
