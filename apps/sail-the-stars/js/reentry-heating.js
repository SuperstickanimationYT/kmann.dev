import { meltsK } from './part-strength.js';
import { dot } from './vectors.js';

const SUTTON_GRAVES_EARTH_AIR = 1.7415e-4;
const MADE_UP_EVERY_AIR_HEATS_LIKE_EARTH_AIR = SUTTON_GRAVES_EARTH_AIR;
const STEFAN_BOLTZMANN = 5.670374e-8;
const ALUMINIUM = { kgPerM3: 2700, jPerKgK: 897 };
const MADE_UP_SKIN_M = 0.005;
const MADE_UP_SKIN_EMISSIVITY = 0.85;
const MADE_UP_COLDEST_SKIN_K = 290;
const MADE_UP_NOSE_RADII_PER_END_WIDTH = 1;
const PICA_ARC_JET_TESTED_W_PER_M2 = 1.6e7;
const END_FIRST_FROM = Math.SQRT1_2;
const SKIN_J_PER_M2_K = ALUMINIUM.kgPerM3 * ALUMINIUM.jPerKgK * MADE_UP_SKIN_M;
const radiatedWPerM2 = (kelvin) => MADE_UP_SKIN_EMISSIVITY * STEFAN_BOLTZMANN * kelvin ** 4;

export const SHIELD_TESTED_W_PER_M2 = PICA_ARC_JET_TESTED_W_PER_M2;
export const coldHeat = () => ({ skinsK: new Map(), skinK: MADE_UP_COLDEST_SKIN_K, wPerM2: 0, leading: 'nose', shielded: false, failed: [] });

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
  const exposed = craft.exposed[leading];
  const skinsK = cooledSkins(heat.skinsK, seconds, exposed);
  if (!shielded) for (const id of exposed) skinsK.set(id, skinAfter(heat.skinsK.get(id) ?? MADE_UP_COLDEST_SKIN_K, wPerM2, seconds));
  const failing = exposed.filter((id) => (shielded ? wPerM2 > SHIELD_TESTED_W_PER_M2 : skinsK.get(id) >= meltsK(craft.typeOf(id))));
  return { skinsK, skinK: hottest(skinsK), wPerM2, leading, shielded, failed: heat.failed.length ? heat.failed : failing };
}

const hottest = (skinsK) => Math.max(MADE_UP_COLDEST_SKIN_K, ...skinsK.values());

const cooledSkins = (skinsK, seconds, exposed = []) => new Map([...skinsK].filter(([id]) => !exposed.includes(id)).map(([id, kelvin]) => [id, skinAfter(kelvin, 0, seconds)]));

export function cooled(heat, seconds) {
  const skinsK = cooledSkins(heat.skinsK, seconds);
  return { ...heat, skinsK, skinK: hottest(skinsK), wPerM2: 0 };
}

export function withoutSkins(heat, ids) {
  const skinsK = new Map([...heat.skinsK].filter(([id]) => !ids.includes(id)));
  return { ...heat, skinsK, skinK: hottest(skinsK), failed: [] };
}
