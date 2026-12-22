import { attachedEntries, DRACO, meanSquareFromAxisM2, PARTS, specOf, STANDARD_GRAVITY } from './rocket-stages.js';

const MADE_UP_GIMBAL_RADIANS = (5 * Math.PI) / 180;
const MADE_UP_DRACOS_FIRING = { pitchOrYaw: 2, roll: 4 };
const AXES = [0, 1, 2];
const ROLL = 2;
const AIM_BRAKING_SHARE = 0.5;
const NO_TORQUE = [0, 0, 0];
const DRACO_FLOW_KG_PER_N_S = 1 / (DRACO.ispS * STANDARD_GRAVITY);

const entryKg = (entry) => specOf(entry).kg * entry.copies + entry.fuelKg + entry.strandedKg + entry.rcsKg;
const middleM = (entry) => entry.y + specOf(entry).heightM / 2;
const radiusM = (entry) => specOf(entry).widthM / 2;

export function inertiaOf(vehicle) {
  const entries = attachedEntries(vehicle);
  const kg = entries.reduce((sum, entry) => sum + entryKg(entry), 0);
  const centreM = entries.reduce((sum, entry) => sum + entryKg(entry) * middleM(entry), 0) / kg;
  let acrossKgM2 = 0;
  let aroundKgM2 = 0;
  for (const entry of entries) {
    const partKg = entryKg(entry);
    const { heightM } = specOf(entry);
    const lever = middleM(entry) - centreM;
    acrossKgM2 += partKg * ((3 * radiusM(entry) ** 2 + heightM ** 2) / 12 + lever ** 2 + meanSquareFromAxisM2(entry) / 2);
    aroundKgM2 += partKg * (radiusM(entry) ** 2 / 2 + meanSquareFromAxisM2(entry));
  }
  return { centreM, momentsKgM2: [acrossKgM2, acrossKgM2, aroundKgM2] };
}

function gimbalTorques(engines, thrustPerEngineN, centreM) {
  const torques = [0, 0, 0];
  for (const engine of engines) {
    const sidewaysN = thrustPerEngineN * Math.sin(MADE_UP_GIMBAL_RADIANS) * engine.copies;
    const lever = Math.abs(centreM - (engine.y + PARTS.engine.heightM));
    torques[0] += sidewaysN * lever;
    torques[1] += sidewaysN * lever;
    torques[ROLL] += sidewaysN * Math.sqrt(meanSquareFromAxisM2(engine));
  }
  return torques;
}

const farEndM = (entry, centreM) => Math.max(Math.abs(entry.y - centreM), Math.abs(entry.y + specOf(entry).heightM - centreM));

function dracoTorques(vehicle, centreM) {
  const capsules = attachedEntries(vehicle).filter((entry) => entry.rcsKg > 0);
  const acrossNm = capsules.reduce((sum, capsule) => sum + farEndM(capsule, centreM) * capsule.copies, 0) * MADE_UP_DRACOS_FIRING.pitchOrYaw * DRACO.thrustN;
  const aroundNm = capsules.reduce((sum, capsule) => sum + (radiusM(capsule) + Math.sqrt(meanSquareFromAxisM2(capsule))) * capsule.copies, 0) * MADE_UP_DRACOS_FIRING.roll * DRACO.thrustN;
  const copies = capsules.reduce((sum, capsule) => sum + capsule.copies, 0);
  const thrustN = (count) => copies * count * DRACO.thrustN;
  return { torquesNm: [acrossNm, acrossNm, aroundNm], thrustsN: [thrustN(MADE_UP_DRACOS_FIRING.pitchOrYaw), thrustN(MADE_UP_DRACOS_FIRING.pitchOrYaw), thrustN(MADE_UP_DRACOS_FIRING.roll)] };
}

const NO_DRACOS = { torquesNm: NO_TORQUE, thrustsN: NO_TORQUE };

const wheelCount = (vehicle) => attachedEntries(vehicle).filter(({ type }) => type === 'reactionWheel').reduce((sum, { copies }) => sum + copies, 0);

export const turnsWithWheels = (vehicle) => wheelCount(vehicle) > 0;

export function authorityOf(vehicle, { engines, thrustPerEngineN, wheelShare, wheelStrength, rcsLeft }) {
  const { centreM, momentsKgM2 } = inertiaOf(vehicle);
  const dracos = rcsLeft ? dracoTorques(vehicle, centreM) : NO_DRACOS;
  const { torqueNm, momentumNms } = PARTS.reactionWheel.wheel;
  return {
    momentsKgM2,
    gimbal: engines.length ? gimbalTorques(engines, thrustPerEngineN, centreM) : NO_TORQUE,
    wheel: AXES.map(() => wheelCount(vehicle) * torqueNm * wheelStrength * wheelShare),
    wheelHoldsNms: wheelCount(vehicle) * momentumNms * wheelStrength,
    wheelStrength,
    rcs: dracos.torquesNm,
    rcsThrustsN: dracos.thrustsN,
  };
}

export const mostTorque = (authority) => AXES.map((axis) => authority.gimbal[axis] + authority.wheel[axis] + authority.rcs[axis]);

export const canTurn = (authority) => mostTorque(authority).some((torque) => torque > 0);

const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));

export function share(wanted, authority, wheelNms, seconds) {
  const given = [0, 0, 0];
  const wheelAfter = [...wheelNms];
  let rcsNewtonSeconds = 0;
  let wheelNmUsed = 0;
  for (const axis of AXES) {
    let left = wanted[axis];
    const fromGimbal = clamp(left, authority.gimbal[axis]);
    left -= fromGimbal;
    const room = [(wheelNms[axis] - authority.wheelHoldsNms) / seconds, (wheelNms[axis] + authority.wheelHoldsNms) / seconds];
    const fromWheel = Math.max(Math.max(-authority.wheel[axis], room[0]), Math.min(Math.min(authority.wheel[axis], room[1]), left));
    left -= fromWheel;
    wheelAfter[axis] -= fromWheel * seconds;
    const fromRcs = clamp(left, authority.rcs[axis]);
    given[axis] = fromGimbal + fromWheel + fromRcs;
    wheelNmUsed += Math.abs(fromWheel);
    if (fromRcs) rcsNewtonSeconds += (Math.abs(fromRcs) / authority.rcs[axis]) * authority.rcsThrustsN[axis] * seconds;
  }
  const { torqueNm, peakW } = PARTS.reactionWheel.wheel;
  return { torqueNm: given, wheelNms: wheelAfter, rcsKg: rcsNewtonSeconds * DRACO_FLOW_KG_PER_N_S, wheelW: (wheelNmUsed / (torqueNm * authority.wheelStrength)) * peakW };
}

export const countering = (outsideNm, wanted, authority) => mostTorque(authority).map((most, axis) => clamp(wanted[axis] - outsideNm[axis], most));

export const steeredTorque = (push, authority) => mostTorque(authority).map((most, axis) => push[axis] * most);

export const brakingTorque = (spin, authority, seconds) => mostTorque(authority).map((most, axis) => clamp((-authority.momentsKgM2[axis] * spin[axis]) / seconds, most));

export function aimingTorque(error, spin, authority, seconds) {
  return mostTorque(authority).map((most, axis) => {
    const moment = authority.momentsKgM2[axis];
    const fastest = Math.sqrt((2 * AIM_BRAKING_SHARE * most * Math.abs(error[axis])) / moment);
    const wantedSpin = Math.sign(error[axis]) * Math.min(fastest, Math.abs(error[axis]) / seconds);
    return clamp((moment * (wantedSpin - spin[axis])) / seconds, most);
  });
}

export const wheelPeakW = (vehicle) => wheelCount(vehicle) * PARTS.reactionWheel.wheel.peakW * AXES.length;
