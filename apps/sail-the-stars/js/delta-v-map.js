import { DRAG_COEFFICIENT, fallThroughAir } from './air-drag.js';
import { elementsOf } from './kepler.js';
import { engineAt, PARTS } from './rocket-stages.js';
import { aimedDistanceKm, lineage } from './transfer-planner.js';
import { cross, dot, normalize } from './vectors.js';

const MADE_UP_GRAVITY_LOSS_SHARE = 0.15;
const MADE_UP_ROCKET_KG_PER_DRAG_M2 = 60000;
const SEA_LEVEL_KPA = 101.325;
export const PARACHUTES_OPEN_BELOW_KM_S = 0.5;
export const AIR_BRAKING_PARTS = ['heatShield', 'parachute'];
const LANDING_STACK = {
  kg: ['capsule', ...AIR_BRAKING_PARTS].reduce((sum, type) => sum + PARTS[type].kg, PARTS.capsule.rcsKg),
  noseward: [0, 0, 1],
  noseDragAreaM2: 0,
  tailDragAreaM2: 0,
  sideAreaM2: 0,
  plates: [],
  canopyDragAreaM2: DRAG_COEFFICIENT.tailFirst * Math.PI * (PARTS.heatShield.widthM / 2) ** 2,
};
const WITHOUT_GROUND = new Set(['giant', 'star']);

const circularKmS = (gm, distanceKm) => Math.sqrt(gm / distanceKm);
const fallenToKmS = (gm, distanceKm, farAwayKmS) => Math.sqrt(farAwayKmS ** 2 + (2 * gm) / distanceKm);
const changeBetween = (a, b, tilt) => Math.sqrt(Math.max(0, a * a + b * b - 2 * a * b * Math.cos(tilt)));
const gravityKmS2 = ({ gm, body }) => gm / body.radiusKm ** 2;
const fallSpeedKmS = (kgPerM2, well, air) => Math.sqrt((2 * kgPerM2 * 1000 * gravityKmS2(well)) / air.kgPerM3) / 1000;

function transfer(gm, fromKm, toKm, tilt = 0) {
  const leavingKmS = Math.sqrt(gm * (2 / fromKm - 2 / (fromKm + toKm)));
  const arrivingKmS = (leavingKmS * fromKm) / toKm;
  const [tiltAtStart, tiltAtEnd] = toKm > fromKm ? [0, tilt] : [tilt, 0];
  return { leaveKmS: changeBetween(leavingKmS, circularKmS(gm, fromKm), tiltAtStart), arriveKmS: changeBetween(arrivingKmS, circularKmS(gm, toKm), tiltAtEnd) };
}

function betweenGroundAndOrbitKmS(well, orbitKm) {
  const atGroundKmS = circularKmS(well.gm, well.body.radiusKm);
  const { leaveKmS, arriveKmS } = transfer(well.gm, well.body.radiusKm, orbitKm);
  return atGroundKmS * (1 + MADE_UP_GRAVITY_LOSS_SHARE) + leaveKmS + arriveKmS;
}

function lostToDragKmS(well, air) {
  if (!air) return 0;
  const secondsInThickAir = (2 * air.scaleKm) / fallSpeedKmS(MADE_UP_ROCKET_KG_PER_DRAG_M2, well, air);
  return gravityKmS2(well) * secondsInThickAir;
}

function behindShieldKmS(well, enteringFromKm, outOfOrbitKmS, air) {
  const start = { positionKm: [enteringFromKm, 0, 0], velocityKmS: [0, circularKmS(well.gm, enteringFromKm) - outOfOrbitKmS, 0] };
  const stillAir = { ...air, spin: [0, 0, 0] };
  return Math.hypot(...fallThroughAir(start, { air: stillAir, gm: well.gm, craft: LANDING_STACK, groundKm: well.body.radiusKm, untilSlowerThanKmS: PARACHUTES_OPEN_BELOW_KM_S }).state.velocityKmS);
}

function brakedByAirKmS(well, orbitKm, air) {
  const outOfOrbitKmS = transfer(well.gm, orbitKm, well.body.radiusKm).leaveKmS;
  const reachedKmS = behindShieldKmS(well, orbitKm, outOfOrbitKmS, air);
  const slowedForParachuteKmS = reachedKmS >= PARACHUTES_OPEN_BELOW_KM_S ? reachedKmS * (1 + MADE_UP_GRAVITY_LOSS_SHARE) : 0;
  return outOfOrbitKmS + slowedForParachuteKmS + fallSpeedKmS(LANDING_STACK.kg / PARTS.parachute.canopyDragAreaM2, well, air);
}

const enginesFireIn = (air) => !air || engineAt('engine', air.surfaceKPa / SEA_LEVEL_KPA).thrustN > 0;

function landingCosts(well, orbitKm, air) {
  if (WITHOUT_GROUND.has(well.body.kind)) return null;
  const onEnginesKmS = enginesFireIn(air) ? betweenGroundAndOrbitKmS(well, orbitKm) : Infinity;
  return { onEnginesKmS, throughAirKmS: air ? Math.min(onEnginesKmS, brakedByAirKmS(well, orbitKm, air)) : onEnginesKmS };
}

export function deltaVMap({ wells, start, stateAt, ms, airKm, airOf }) {
  const orbitOf = (name) => {
    const { positionKm, velocityKmS } = stateAt(name, ms);
    return { aKm: elementsOf({ position: positionKm, velocity: velocityKmS }, wells.get(wells.get(name).parent).gm).a, pole: normalize(cross(positionKm, velocityKmS)) };
  };
  const orbits = new Map([...wells].filter(([, { parent }]) => parent).map(([name]) => [name, orbitOf(name)]));
  const tiltBetween = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(orbits.get(a).pole, orbits.get(b).pole))));
  const lowOrbitKm = (well) => aimedDistanceKm(well, airKm(well.body));
  const home = wells.get(start.holder);
  const homeLineage = lineage(wells, start.holder);
  const homeOrbitKm = start.orbitKm ?? lowOrbitKm(home);

  const sunkKmS = (wellsInward, farAwayKmS) =>
    wellsInward.slice(1).reduce((speedKmS, name, k) => {
      const { gm } = wells.get(wellsInward[k]);
      const { aKm } = orbits.get(name);
      return Math.abs(fallenToKmS(gm, aKm, speedKmS) - circularKmS(gm, aKm));
    }, farAwayKmS);
  const caughtKmS = (well, orbitKm, farAwayKmS) => fallenToKmS(well.gm, orbitKm, farAwayKmS) - circularKmS(well.gm, orbitKm);
  const inwardFrom = (names, ancestor) => names.slice(0, names.indexOf(ancestor)).reverse();
  const leavingHomeKmS = (ancestor, farAwayKmS) => caughtKmS(home, homeOrbitKm, sunkKmS(inwardFrom(homeLineage, ancestor), farAwayKmS));

  function legsTo(name) {
    const well = wells.get(name);
    const orbitKm = lowOrbitKm(well);
    const targetLineage = lineage(wells, name);
    const shared = homeLineage.find((ancestor) => targetLineage.includes(ancestor));
    const { gm } = wells.get(shared);
    const [ownBranch, targetBranch] = [homeLineage, targetLineage].map((names) => inwardFrom(names, shared));
    const tilt = ownBranch.length && targetBranch.length ? tiltBetween(ownBranch[0], targetBranch[0]) : 0;
    const fromKm = ownBranch.length ? orbits.get(ownBranch[0]).aKm : homeOrbitKm;
    const toKm = targetBranch.length ? orbits.get(targetBranch[0]).aKm : orbitKm;
    const { leaveKmS, arriveKmS } = transfer(gm, fromKm, toKm, tilt);
    return {
      passKmS: ownBranch.length ? leavingHomeKmS(shared, leaveKmS) : leaveKmS,
      orbitKmS: targetBranch.length ? caughtKmS(well, orbitKm, sunkKmS(targetBranch, arriveKmS)) : arriveKmS,
      landing: landingCosts(well, orbitKm, airOf(well.body)),
    };
  }

  const star = homeLineage.at(-1);
  const escapeKmS = circularKmS(wells.get(star).gm, homeLineage.length > 1 ? orbits.get(homeLineage.at(-2)).aKm : homeOrbitKm) * (Math.SQRT2 - 1);
  const childrenOf = (parent) =>
    [...orbits.keys()]
      .filter((name) => wells.get(name).parent === parent)
      .sort((a, b) => orbits.get(a).aKm - orbits.get(b).aKm)
      .map((name) => ({ body: wells.get(name).body, legs: name === start.holder ? null : legsTo(name), moons: childrenOf(name) }));

  return {
    home: home.body,
    star: wells.get(star).body,
    ascentKmS: start.orbitKm ? null : betweenGroundAndOrbitKmS(home, homeOrbitKm) + lostToDragKmS(home, airOf(home.body)) - start.spinKmS,
    worlds: childrenOf(star),
    escapeKmS: homeLineage.length > 1 ? leavingHomeKmS(star, escapeKmS) : escapeKmS,
  };
}

export function stopsOf({ legs, brakesInAir, ascentKmS }) {
  const { passKmS, orbitKmS, landing } = legs;
  const landKmS = landing && (brakesInAir ? landing.throughAirKmS : landing.onEnginesKmS);
  const totals = [];
  for (const legKmS of [passKmS, orbitKmS, landKmS]) totals.push(legKmS === null ? null : { legKmS, totalKmS: (totals.at(-1)?.totalKmS ?? ascentKmS ?? 0) + legKmS });
  return totals;
}
