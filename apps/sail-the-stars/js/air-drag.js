import { coastedState } from './kepler.js';
import { add, cross, dot, scale, subtract } from './vectors.js';

export const MEASURED_AIR = {
  Venus: { kgPerM3: 65, scaleKm: 15.9, surfaceKPa: 9200 },
  Earth: { kgPerM3: 1.217, scaleKm: 8.5, surfaceKPa: 101.325 },
  Mars: { kgPerM3: 0.02, scaleKm: 11.1, surfaceKPa: 0.636 },
  Titan: { kgPerM3: 5.3, scaleKm: 21, surfaceKPa: 146.7 },
  Jupiter: { kgPerM3: 0.16, scaleKm: 27, surfaceKPa: 100 },
  Saturn: { kgPerM3: 0.19, scaleKm: 59.5, surfaceKPa: 100 },
  Uranus: { kgPerM3: 0.42, scaleKm: 27.7, surfaceKPa: 100 },
  Neptune: { kgPerM3: 0.45, scaleKm: 19.7, surfaceKPa: 100 },
};
const SEA_LEVEL_KPA = 101.325;
const THINNEST_KG_PER_M3 = 1e-9;
const DEEPEST_SCALE_HEIGHTS = 5;

export const DRAG_COEFFICIENT = { pointed: 0.295, blunt: 0.5, flat: 0.82, tailFirst: 1.2, sideways: 1.2 };

const LARGEST_SLOWING_PER_STEP = 0.1;
const LARGEST_CLIMB_PER_STEP_SCALE_HEIGHTS = 0.2;

export function airOf(body) {
  if (body.thickAir) return body.thickAir;
  if (body.invented) return body.invented.wet ? MEASURED_AIR.Earth : null;
  return MEASURED_AIR[body.name] ?? null;
}

export function airAround(body, spinRadiansPerSecondOf) {
  const air = airOf(body);
  if (!air) return null;
  return { ...air, radiusKm: body.radiusKm, topKm: air.scaleKm * Math.log(air.kgPerM3 / THINNEST_KG_PER_M3), spin: scale(body.north, spinRadiansPerSecondOf(body)) };
}

export const insideAir = (air, positionKm) => Boolean(air) && Math.hypot(...positionKm) - air.radiusKm < air.topKm;

const scaleHeightsDown = (air, positionKm) => Math.min(DEEPEST_SCALE_HEIGHTS, (air.radiusKm - Math.hypot(...positionKm)) / air.scaleKm);

export const densityAt = (air, positionKm) => air.kgPerM3 * Math.exp(scaleHeightsDown(air, positionKm));

export const seaLevelsOfPressure = (air, positionKm) => (air ? (air.surfaceKPa * Math.exp(scaleHeightsDown(air, positionKm))) / SEA_LEVEL_KPA : 0);

const windAt = (air, positionKm) => cross(air.spin, positionKm);

export const airVelocityKmS = (air, state) => (air ? subtract(state.velocityKmS, windAt(air, state.positionKm)) : state.velocityKmS);

export const dynamicPressurePa = (air, state) => (insideAir(air, state.positionKm) ? 0.5 * densityAt(air, state.positionKm) * (1000 * Math.hypot(...airVelocityKmS(air, state))) ** 2 : 0);

const endDragM2 = (craft, along) => (along > 0 ? craft.noseDragAreaM2 : craft.tailDragAreaM2) * Math.abs(along);
const acrossOf = (along) => Math.sqrt(Math.max(0, 1 - along * along));
const sum = (values) => values.reduce((total, value) => total + value, 0);

function dragAreaM2(craft, heading) {
  const along = dot(craft.noseward, heading);
  const sideM2 = craft.sideAreaM2 + sum(craft.plates.map(({ areaM2 }) => areaM2));
  return endDragM2(craft, along) + DRAG_COEFFICIENT.sideways * sideM2 * acrossOf(along) + (craft.canopyDragAreaM2 ?? 0);
}

function slowingPerKm(air, state, craft) {
  const throughAirKmS = subtract(state.velocityKmS, windAt(air, state.positionKm));
  const speedKmS = Math.hypot(...throughAirKmS);
  if (!speedKmS) return { throughAirKmS, speedKmS, perKm: 0 };
  const areaM2 = dragAreaM2(craft, scale(throughAirKmS, 1 / speedKmS));
  return { throughAirKmS, speedKmS, perKm: (1000 * densityAt(air, state.positionKm) * areaM2) / (2 * craft.kg) };
}

const NO_AIR_TORQUE = { torqueNm: [0, 0, 0], stiffnessNmPerRadian: 0, dampingNmS: 0 };

export function airTorque(air, state, craft, centreM) {
  if (!insideAir(air, state.positionKm)) return NO_AIR_TORQUE;
  const throughAirKmS = airVelocityKmS(air, state);
  const speedMS = 1000 * Math.hypot(...throughAirKmS);
  if (!speedMS) return NO_AIR_TORQUE;
  const pushPa = 0.5 * densityAt(air, state.positionKm) * speedMS ** 2;
  const sidewaysM2 = DRAG_COEFFICIENT.sideways * craft.sideAreaM2;
  const canopyM2 = craft.canopyDragAreaM2 ?? 0;
  const canopyLeverM = (craft.canopyAtM ?? centreM) - centreM;
  const heading = scale(throughAirKmS, 1000 / speedMS);
  const along = dot(craft.noseward, heading);
  const shieldCentreM = craft.shieldCurveCentresM?.[along > 0 ? 'nose' : 'tail'] ?? centreM;
  const plates = craft.plates.map(({ centreM: plateM, areaM2, liftAreaM2 }) => ({ leverM: plateM - centreM, pushM2: liftAreaM2 * Math.abs(along) + DRAG_COEFFICIENT.sideways * areaM2 * acrossOf(along) }));
  const leverAreaM3 = (craft.sideCentreM - centreM) * sidewaysM2 + canopyLeverM * canopyM2 + (shieldCentreM - centreM) * endDragM2(craft, along) + sum(plates.map(({ leverM, pushM2 }) => leverM * pushM2));
  return {
    torqueNm: scale(cross(craft.noseward, heading), -pushPa * leverAreaM3),
    stiffnessNmPerRadian: pushPa * Math.abs(leverAreaM3),
    dampingNmS: (pushPa / speedMS) * ((sidewaysM2 * craft.lengthM ** 2) / 12 + canopyM2 * canopyLeverM ** 2 + sum(plates.map(({ leverM, pushM2 }) => pushM2 * leverM ** 2))),
  };
}

export function dragged(state, air, craft, seconds) {
  if (!insideAir(air, state.positionKm)) return state;
  const { throughAirKmS, speedKmS, perKm } = slowingPerKm(air, state, craft);
  const kept = 1 / (1 + perKm * speedKmS * seconds);
  return { ...state, velocityKmS: add(windAt(air, state.positionKm), scale(throughAirKmS, kept)) };
}

export function airStepSeconds(state, air, craft) {
  const { speedKmS, perKm } = slowingPerKm(air, state, craft);
  const speed = Math.max(speedKmS, Math.hypot(...state.velocityKmS), 1e-9);
  return Math.min(LARGEST_SLOWING_PER_STEP / Math.max(perKm * speedKmS, 1e-12), (LARGEST_CLIMB_PER_STEP_SCALE_HEIGHTS * air.scaleKm) / speed);
}

function coasted(state, gm, seconds) {
  const { position, velocity } = coastedState({ position: state.positionKm, velocity: state.velocityKmS }, gm, seconds);
  return { ...state, positionKm: position, velocityKmS: velocity };
}

const FALL_MOST_STEPS = 20000;
const FALL_STEP_SECONDS = [0.05, 20];
const FALL_LONGEST_SECONDS = 6 * 3600;
const FALL_PATH_POINTS = 256;

export function fallThroughAir(start, { air, gm, craft, groundKm, untilSlowerThanKmS = 0 }) {
  let state = start;
  let seconds = 0;
  const pointsKm = [start.positionKm];
  let end = 'unfinished';
  for (let step = 0; step < FALL_MOST_STEPS && seconds < FALL_LONGEST_SECONDS; step++) {
    const stepSeconds = Math.min(FALL_STEP_SECONDS[1], Math.max(FALL_STEP_SECONDS[0], airStepSeconds(state, air, craft)));
    state = dragged(coasted(dragged(state, air, craft, stepSeconds / 2), gm, stepSeconds), air, craft, stepSeconds / 2);
    seconds += stepSeconds;
    pointsKm.push(state.positionKm);
    const distanceKm = Math.hypot(...state.positionKm);
    if (distanceKm < groundKm) {
      end = 'ground';
      break;
    }
    if (Math.hypot(...state.velocityKmS) < untilSlowerThanKmS) {
      end = 'slow enough';
      break;
    }
    if (!insideAir(air, state.positionKm) && dot(state.positionKm, state.velocityKmS) > 0) {
      end = 'out of air';
      break;
    }
  }
  const every = Math.max(1, Math.ceil(pointsKm.length / FALL_PATH_POINTS));
  const kept = pointsKm.filter((_, k) => k % every === 0 || k === pointsKm.length - 1);
  return { state, seconds, end, pointsKm: kept };
}
