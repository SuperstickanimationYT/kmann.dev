import { STANDARD_GRAVITY } from './rocket-stages.js';
import { add, cross, dot, normalize, scale, subtract } from './vectors.js';

export const SEA_WAVES_DRAWN = 28;

const MADE_UP_WIND_M_S = 5;
const MADE_UP_SPREAD_RADIANS = { longest: 0.5, shortest: 1.4 };
const COX_MUNK_CLEAN_SEA = { calmSlopeVariance: 0.003, slopeVariancePerWindMS: 0.00512 };
const PIERSON_MOSKOWITZ_PEAK_SHARE = 0.877;
const GRAVITY_CAPILLARY_WAVELENGTH_M = 0.017;
const BAND_WAVELENGTH_RATIO = 1.08;
const HEADINGS_KEPT_WITHIN_KM = 50;
const NEAR_POLE = 0.99;
const GOLDEN_SHARE = 0.618034;
const TAU = 2 * Math.PI;

const slopeVariance = COX_MUNK_CLEAN_SEA.calmSlopeVariance + COX_MUNK_CLEAN_SEA.slopeVariancePerWindMS * MADE_UP_WIND_M_S;
const peakWavelengthM = (TAU * STANDARD_GRAVITY) / ((PIERSON_MOSKOWITZ_PEAK_SHARE * STANDARD_GRAVITY) / MADE_UP_WIND_M_S) ** 2;
const bands = Math.log(peakWavelengthM / GRAVITY_CAPILLARY_WAVELENGTH_M) / Math.log(BAND_WAVELENGTH_RATIO);
const slopeVariancePerBand = slopeVariance / bands;
const uSea = [Math.sqrt(2 * slopeVariancePerBand), slopeVariancePerBand, bands - SEA_WAVES_DRAWN];

const waves = Array.from({ length: SEA_WAVES_DRAWN }, (_, k) => {
  const wavenumber = (TAU / peakWavelengthM) * BAND_WAVELENGTH_RATIO ** k;
  const { longest, shortest } = MADE_UP_SPREAD_RADIANS;
  const widestTurn = longest + ((shortest - longest) * k) / (SEA_WAVES_DRAWN - 1);
  const fromWind = widestTurn * (2 * ((0.5 + k * GOLDEN_SHARE) % 1) - 1);
  return { wavenumber, fromWind, radiansPerSecond: Math.sqrt(STANDARD_GRAVITY * wavenumber) };
});

const wrapped = (radians) => radians - TAU * Math.floor(radians / TAU);

function wavesPerMetreAt(placeKm) {
  const up = normalize(placeKm);
  const downwind = normalize(cross(Math.abs(up[2]) > NEAR_POLE ? [1, 0, 0] : [0, 0, 1], up));
  const acrossWind = cross(up, downwind);
  return waves.map(({ wavenumber, fromWind }) => scale(add(scale(downwind, Math.cos(fromWind)), scale(acrossWind, Math.sin(fromWind))), wavenumber));
}

export function createSea() {
  let headingsFromKm = null;
  let perMetre = null;

  return {
    uniforms(cameraLocalKm, seconds) {
      if (!headingsFromKm || Math.hypot(...subtract(cameraLocalKm, headingsFromKm)) > HEADINGS_KEPT_WITHIN_KM) {
        headingsFromKm = cameraLocalKm;
        perMetre = wavesPerMetreAt(cameraLocalKm);
      }
      const cameraMetres = scale(cameraLocalKm, 1000);
      const values = new Float32Array(4 * SEA_WAVES_DRAWN);
      waves.forEach(({ radiansPerSecond }, k) => {
        values.set([...perMetre[k], wrapped(dot(perMetre[k], cameraMetres) - radiansPerSecond * seconds)], 4 * k);
      });
      return { waves: values, uSea };
    },
  };
}
