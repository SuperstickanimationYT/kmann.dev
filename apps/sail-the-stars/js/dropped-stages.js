import { flown } from './rocket.js';
import { modelOfParts } from './rocket-model.js';
import { connectedPieces, dragShapeOf, piecesOf, rigidOf } from './rocket-pieces.js';
import { spotOf } from './wreckage.js';
import { centreOffsetKm, inBasis, lowestReachM } from './rigid-bodies.js';
import { add, cross, dot, normalize, rotateBasis, scale, subtract } from './vectors.js';

export const SOLID_WITHIN_KM = 5;
const PUSHED_AWAY_KM_S = 0.0015;
const TUMBLE_RADIANS_PER_SECOND = [0.02, 0.1];
const TUMBLE_SHARE_OF_PUSH = 0.5;
const BESIDE_AXIS_M = 0.1;
const NO_PUSH = [0, 0, 0];

const slidesOutOfShroud = (parts) => parts.some(({ shroudM }) => shroudM) && !parts.some(({ type }) => type === 'sideSeparator');

function awayFromRocket(parts, [x, y, z], rocketCentreZ, basis) {
  if (Math.hypot(x, y) > BESIDE_AXIS_M && !slidesOutOfShroud(parts)) return normalize(add(scale(basis.up, x), scale(basis.right, y)));
  return scale(basis.forward, z < rocketCentreZ ? -1 : 1);
}

function tumbleOf(away, basis, reachM) {
  const angle = Math.random() * 2 * Math.PI;
  const across = Math.abs(dot(away, basis.forward)) > 0.5 ? basis.right : basis.forward;
  const axis = add(scale(across, Math.cos(angle)), scale(cross(away, across), Math.sin(angle)));
  const [slowest, fastest] = TUMBLE_RADIANS_PER_SECOND;
  return scale(axis, Math.min(slowest + Math.random() * (fastest - slowest), (TUMBLE_SHARE_OF_PUSH * PUSHED_AWAY_KM_S * 1000) / reachM));
}

function builtOf(parts, bottomM) {
  const { kg, momentsKgM2, ownAxis, solid } = rigidOf(parts, bottomM);
  return { parts, bottomM, model: modelOfParts(parts, bottomM), shape: dragShapeOf(parts, ownAxis), kg, momentsKgM2, solid };
}

function pieceOf(parts, { state, basis, bottomM }) {
  const built = builtOf(parts, bottomM);
  return {
    ...built,
    state: { ...state, positionKm: add(state.positionKm, centreOffsetKm(built.solid, basis)) },
    basis: { ...basis },
    spin: [0, 0, 0],
    grounded: null,
  };
}

export function stageToKeep({ parts, bottomM, state, basis, spin, cushionJPerKg, grounded }) {
  const wholes = [...new Set(parts.map(({ whole }) => whole))];
  const numbered = parts.map((part) => ({ ...part, whole: wholes.indexOf(part.whole) }));
  const lying = grounded && { centreKm: grounded.centreKm, basis: grounded.basis, motion: grounded.motion && { ...grounded.motion, patch: null } };
  return { wholes, parts: numbered, bottomM, state, basis, spin, cushionJPerKg, grounded: lying };
}

export function stageFromKept({ wholes, parts, bottomM, grounded, ...moving }, footingOn) {
  const built = builtOf(parts.map((part) => ({ ...part, whole: wholes[part.whole] })), bottomM);
  return { ...built, ...moving, grounded: grounded && { ...grounded, footing: footingOn(built) } };
}

export function dropAway(entries, { rocketCentreZ, ...from }) {
  return connectedPieces(entries).map((parts) => {
    const piece = pieceOf(parts, from);
    const away = awayFromRocket(parts, piece.solid.centreM, rocketCentreZ, from.basis);
    return { ...piece, state: { ...piece.state, velocityKmS: add(piece.state.velocityKmS, scale(away, PUSHED_AWAY_KM_S)) }, spin: tumbleOf(away, from.basis, piece.solid.reachM) };
  });
}

export function breakAway(pieces, { spin, centreM, ...from }) {
  return pieces.map((parts) => {
    const piece = pieceOf(parts, from);
    const leverKm = scale(inBasis(from.basis, subtract(piece.solid.centreM, centreM)), 0.001);
    return { ...piece, state: { ...piece.state, velocityKmS: add(piece.state.velocityKmS, cross(spin, leverKm)) }, spin };
  });
}

function turned({ basis, spin }, seconds) {
  const rate = Math.hypot(...spin);
  return rate ? rotateBasis(basis, scale(spin, 1 / rate), rate * seconds) : basis;
}

export function stepDropped(stage, { near, airOf, solidGroundKm, ...flight }) {
  const basis = turned(stage, (flight.toMs - flight.fromMs) / 1000);
  const touchKm = (body, positionKm) => solidGroundKm(body, positionKm) + lowestReachM(stage.solid, basis, normalize(positionKm)) / 1000;
  const rules = near ? { groundKm: touchKm, drag: { airOf, craft: { noseward: basis.forward, ...stage.shape } } } : { groundKm: ({ radiusKm }) => radiusKm, groundWatchShare: 1 };
  const moved = flown(stage.state, { ...flight, ...rules, pushKmS2: NO_PUSH });
  return { ...stage, basis, state: moved.state, landedMs: moved.landed ? moved.ms : null };
}

export function brokenUp(stage, lostSpots) {
  const isLost = (part) => lostSpots.has(spotOf(part));
  const { basis, bottomM, spin, solid } = stage;
  const left = breakAway(piecesOf(stage.parts.filter((part) => !isLost(part))), { state: { ...stage.state, positionKm: originKm(stage) }, basis, bottomM, spin, centreM: solid.centreM });
  return { lost: stage.parts.filter(isLost), left };
}

export const originKm = ({ state, solid, basis }) => add(state.positionKm, scale(centreOffsetKm(solid, basis), -1));
