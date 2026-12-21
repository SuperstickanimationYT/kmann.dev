import { STANDARD_GRAVITY } from './rocket-stages.js';
import { cross, normalize, scale } from './vectors.js';

export const SEA_WAVES_DRAWN = 8;

const MADE_UP_WIND_M_S = 5;
const MADE_UP_WIND_TOWARD = normalize([0.62, -0.48, 0.3]);
const MADE_UP_SPREAD_RADIANS = [0, 0.35, -0.3, 0.6, -0.55, 0.15, -0.8, 0.45];
const COX_MUNK_CLEAN_SEA = { calmSlopeVariance: 0.003, slopeVariancePerWindMS: 0.00512 };
const PIERSON_MOSKOWITZ_PEAK_SHARE = 0.877;
const GRAVITY_CAPILLARY_WAVELENGTH_M = 0.017;
const BAND_WAVELENGTH_RATIO = 1.7;
const TAU = 2 * Math.PI;

const slopeVariance = COX_MUNK_CLEAN_SEA.calmSlopeVariance + COX_MUNK_CLEAN_SEA.slopeVariancePerWindMS * MADE_UP_WIND_M_S;
const peakWavelengthM = (TAU * STANDARD_GRAVITY) / ((PIERSON_MOSKOWITZ_PEAK_SHARE * STANDARD_GRAVITY) / MADE_UP_WIND_M_S) ** 2;
const bands = Math.log(peakWavelengthM / GRAVITY_CAPILLARY_WAVELENGTH_M) / Math.log(BAND_WAVELENGTH_RATIO);
const slopeVariancePerBand = slopeVariance / bands;

const across = normalize(cross(MADE_UP_WIND_TOWARD, [0, 0, 1]));
const waves = MADE_UP_SPREAD_RADIANS.map((spread, k) => {
  const wavenumber = TAU / (peakWavelengthM / BAND_WAVELENGTH_RATIO ** k);
  const heading = normalize([0, 1, 2].map((axis) => Math.cos(spread) * MADE_UP_WIND_TOWARD[axis] + Math.sin(spread) * across[axis]));
  return { perMetre: scale(heading, wavenumber), radiansPerSecond: Math.sqrt(STANDARD_GRAVITY * wavenumber) };
});

const wrapped = (radians) => radians - TAU * Math.floor(radians / TAU);

export function seaUniforms(cameraLocalKm, seconds) {
  const cameraMetres = cameraLocalKm.map((km) => km * 1000);
  const values = new Float32Array(4 * SEA_WAVES_DRAWN);
  waves.forEach(({ perMetre, radiansPerSecond }, k) => {
    const phase = perMetre.reduce((sum, value, axis) => sum + value * cameraMetres[axis], 0) - radiansPerSecond * seconds;
    values.set([...perMetre, wrapped(phase)], 4 * k);
  });
  return { waves: values, uSea: [Math.sqrt(2 * slopeVariancePerBand), slopeVariancePerBand, bands - SEA_WAVES_DRAWN] };
}
