import { dot } from './vectors.js';

const SUTTON_GRAVES_EARTH_AIR = 1.7415e-4;
const MADE_UP_EVERY_AIR_HEATS_LIKE_EARTH_AIR = SUTTON_GRAVES_EARTH_AIR;
const STEFAN_BOLTZMANN = 5.670374e-8;
const ALUMINIUM = { kgPerM3: 2700, jPerKgK: 897, meltsK: 933 };
const MADE_UP_SKIN_M = 0.005;
const MADE_UP_SKIN_EMISSIVITY = 0.85;
const MADE_UP_COLDEST_SKIN_K = 290;
const MADE_UP_NOSE_RADII_PER_END_WIDTH = 1;
const PICA_ARC_JET_TESTED_W_PER_M2 = 1.6e7;
const END_FIRST_FROM = Math.SQRT1_2;
const SKIN_J_PER_M2_K = ALUMINIUM.kgPerM3 * ALUMINIUM.jPerKgK * MADE_UP_SKIN_M;
const radiatedWPerM2 = (kelvin) => MADE_UP_SKIN_EMISSIVITY * STEFAN_BOLTZMANN * kelvin ** 4;

export const SKIN_MELTS_K = ALUMINIUM.meltsK;
export const SHIELD_TESTED_W_PER_M2 = PICA_ARC_JET_TESTED_W_PER_M2;
export const coldHeat = () => ({ skinK: MADE_UP_COLDEST_SKIN_K, wPerM2: 0, leading: 'nose', shielded: false, failed: null });

export function leadingPart(noseward, heading) {
  const along = dot(noseward, heading);
  if (Math.abs(along) < END_FIRST_FROM) return 'side';
  return along > 0 ? 'nose' : 'tail';
}

const noseRadiusM = (leading, coreRadiusM) => (leading === 'side' ? coreRadiusM : MADE_UP_NOSE_RADII_PER_END_WIDTH * 2 * coreRadiusM);

export const stagnationWPerM2 = (kgPerM3, speedMS, radiusM) => MADE_UP_EVERY_AIR_HEATS_LIKE_EARTH_AIR * Math.sqrt(kgPerM3 / radiusM) * speedMS ** 3;

function skinAfter(skinK, wPerM2, seconds) {
  const settlesK = Math.max(MADE_UP_COLDEST_SKIN_K, (wPerM2 / (MADE_UP_SKIN_EMISSIVITY * STEFAN_BOLTZMANN)) ** 0.25);
  const settlingSeconds = SKIN_J_PER_M2_K / (4 * radiatedWPerM2(Math.max(skinK, settlesK)) / Math.max(skinK, settlesK));
  return settlesK + (skinK - settlesK) * Math.exp(-seconds / settlingSeconds);
}

export function heated(heat, { kgPerM3, speedMS, heading, craft }, seconds) {
  const leading = leadingPart(craft.noseward, heading);
  const wPerM2 = stagnationWPerM2(kgPerM3, speedMS, noseRadiusM(leading, craft.coreRadiusM));
  const shielded = craft.shieldedEnds.includes(leading);
  const skinK = shielded ? heat.skinK : skinAfter(heat.skinK, wPerM2, seconds);
  const failed = heat.failed ?? (shielded && wPerM2 > SHIELD_TESTED_W_PER_M2 ? 'shield' : skinK >= SKIN_MELTS_K ? 'skin' : null);
  return { skinK, wPerM2, leading, shielded, failed };
}

export const cooled = (heat, seconds) => ({ ...heat, skinK: skinAfter(heat.skinK, 0, seconds), wPerM2: 0 });
