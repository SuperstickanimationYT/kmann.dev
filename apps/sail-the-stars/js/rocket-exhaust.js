import { GAS_PLACING, GAS_UNITS, gasProgram } from './gas-view.js';
import { CORE_SHARE, FIELD, FLAME_ENDS_AT, WIDTHS_SEEN, plumeShapeOf, plumeTexels, reachAt } from './plume-field.js';
import { add, cross, dot, normalize, scale } from './vectors.js';

const SEA_LEVEL_PA = 101325;
const MADE_UP_THINNEST_AIR_PA = 700;
const MADE_UP_JET = { thrustN: 4000, confiningPa: 5000, radiusM: 0.12, density: 1.2 };
const POD_FIRST_ANGLE = Math.PI / 4;
const PODS = 4;
const JET_AIM_STEPS = 12;
const CONFINING_STEPS_PER_DOUBLING = 10;
const COST = { pixels: 520000, steps: 28 };
const WALL = { spread: 0.09, reachScales: 5.2, risesM: 0.28 };
const SECONDS_WRAP = 1000;
const EDDIES_PER_SECOND = 14;
const EDDIES_PASSED_PER_SECOND = 38;
const PAST = { seconds: 0.04, count: 26 };
const PAST_KEPT_SECONDS = PAST.seconds * PAST.count;
const FEWEST_PIXELS_LONG = 6;
const FAINTEST_FLOW = 0.004;
const SECONDS_TO_CHANGE = { plume: { rise: 0.35, fall: 0.35 }, jets: { rise: 0.08, fall: 0.08 } };

const PLUME_FRAGMENT = `#version 300 es
precision highp float;
out vec4 outColour;
${GAS_PLACING}
uniform highp sampler3D uField;
uniform vec2 uMiddle;
uniform float uTop;
uniform float uLength;
uniform float uOffsetReach;
uniform vec4 uEnvelope;
uniform float uScale;
uniform float uPast[${PAST.count}];
uniform float uShown;
uniform float uDensity;
uniform float uSoot;
uniform float uSeconds;
uniform vec4 uGround;
uniform vec3 uHit;
uniform float uHitAfter;
uniform float uWallReach;
uniform vec3 uSmoke;
uniform float uSmokiness;

float halfWidth(float along) {
  float settled = 1.0 - exp(-along * uEnvelope.z / max(abs(uEnvelope.y), 0.01));
  return ${CORE_SHARE} * (uEnvelope.x + uEnvelope.y * settled) + uEnvelope.w * along;
}

vec2 insideColumn(Sight sight) {
  vec2 from = sight.from.xy - uMiddle;
  float across = dot(sight.toward.xy, sight.toward.xy);
  float middle = dot(from, sight.toward.xy);
  float nearest = clamp(uTop - sight.from.z + sight.toward.z * middle / max(across, 1e-8), 0.0, uLength);
  float further = 0.02 * uLength;
  float widthThere = halfWidth(nearest);
  float widens = ${WIDTHS_SEEN} * (halfWidth(nearest + further) - widthThere) / further * 1.3;
  float widening = -widens * sight.toward.z;
  if (across <= widening * widening * 1.5) widening = 0.0;
  float reach = uOffsetReach + ${WIDTHS_SEEN} * (widening == 0.0 ? halfWidth(uLength) : widthThere * 1.05) + (widening == 0.0 ? 0.0 : widens * (uTop - sight.from.z - nearest));
  across -= widening * widening;
  middle -= reach * widening;
  float halfway = middle * middle - across * (dot(from, from) - reach * reach);
  if (halfway < 0.0) return vec2(0.0, -1.0);
  vec2 round = across < 1e-8 ? vec2(-1e9, 1e9) : (-middle + vec2(-1.0, 1.0) * sqrt(halfway)) / across;
  float steep = abs(sight.toward.z) < 1e-6 ? 1e-6 : sight.toward.z;
  vec2 ends = (vec2(uTop, uTop - uLength) - sight.from.z) / steep;
  return vec2(max(round.x, min(ends.x, ends.y)), min(round.y, max(ends.x, ends.y)));
}

vec2 insideWall(Sight sight) {
  float steep = dot(sight.toward, uGround.xyz);
  if (uWallReach <= 0.0) return vec2(0.0, -1.0);
  if (abs(steep) < 1e-6) steep = 1e-6;
  float height = uGround.w + dot(sight.from, uGround.xyz);
  vec2 level = (vec2(0.0, uWallReach * ${WALL.risesM}) - height) / steep;
  vec3 from = sight.from - uHit;
  float middle = -dot(from, sight.toward);
  float halfway = uWallReach * uWallReach - dot(from, from) + middle * middle;
  if (halfway < 0.0) return vec2(0.0, -1.0);
  return vec2(max(middle - sqrt(halfway), min(level.x, level.y)), min(middle + sqrt(halfway), max(level.x, level.y)));
}

float eddiesAlong(float along) {
  float core = ${CORE_SHARE} * max(uEnvelope.x, uEnvelope.x + uEnvelope.y);
  return log(1.0 + uEnvelope.w * along / core) * 0.55 / uEnvelope.w;
}

float flowedAgo(float seconds) {
  float at = clamp(seconds / ${PAST.seconds.toFixed(2)}, 0.0, ${(PAST.count - 1.001).toFixed(3)});
  int before = int(at);
  return mix(uPast[before], uPast[before + 1], fract(at));
}

float inColumn(vec3 place, out vec3 eddy, out float ragged, out float fades) {
  float along = uTop - place.z;
  if (along <= 0.0) return -12.0;
  float width = halfWidth(along);
  vec2 across = place.xy - uMiddle;
  float reach = uOffsetReach + ${WIDTHS_SEEN} * width;
  if (dot(across, across) > reach * reach) return -12.0;
  vec2 inLayer = 0.5 + 0.5 * across / reach;
  vec3 cells = vec3(${FIELD.across}, ${FIELD.across}, ${FIELD.along});
  eddy = vec3(across / (width + 0.4 * uOffsetReach) * 0.8, eddiesAlong(along));
  float nearEnd = 1.0 - smoothstep(0.4, 1.0, along / uLength);
  fades = nearEnd * nearEnd * (1.0 - smoothstep(0.8, 1.0, length(across) / reach));
  ragged = smoothstep(0.0, 0.25, along / uLength);
  return texture(uField, (vec3(inLayer, sqrt(along / uLength)) * (cells - 1.0) + 0.5) / cells).r;
}

float alongWall(vec3 place, out vec3 eddy) {
  float height = max(0.0, uGround.w + dot(place, uGround.xyz));
  vec3 from = place - uHit;
  from -= uGround.xyz * dot(from, uGround.xyz);
  float outward = length(from);
  vec3 away = from / max(outward, 1e-3);
  float landing = uOffsetReach + halfWidth(uHitAfter);
  float thick = ${WALL.spread} * (uHitAfter + outward) + 0.3 * landing;
  float spread = max(outward, landing);
  eddy = vec3(away.xy * 4.0 + away.z, eddiesAlong(uHitAfter) + log(1.0 + outward / landing) * 5.0 + 0.7 * height / thick);
  eddy.xy += 0.6 * height / thick;
  return log(uScale * uScale / (${(2 * Math.PI * 1.25 * FLAME_ENDS_AT).toFixed(3)} * spread * thick)) - 0.5 * height * height / (thick * thick) - 0.4 * smoothstep(0.0, landing, landing - outward) - 4.0 * smoothstep(0.55, 1.0, outward / uWallReach);
}

void main() {
  Sight sight = sightHere();
  vec2 column = insideColumn(sight);
  vec2 wall = insideWall(sight);
  vec2 span = column.y <= column.x ? wall : wall.y <= wall.x ? column : vec2(min(column.x, wall.x), max(column.y, wall.y));
  span = vec2(max(span.x, 0.0), min(span.y, sight.farthest));
  if (span.y <= span.x) {
    outColour = vec4(0.0);
    return;
  }
  float stride = (span.y - span.x) / uSteps;
  float flowed = uSeconds * ${EDDIES_PER_SECOND.toFixed(1)};
  vec3 seen = vec3(0.0);
  float clear = 1.0;
  for (int i = 0; i < int(uSteps); i++) {
    vec3 place = sight.from + sight.toward * (span.x + (float(i) + sight.jitter) * stride);
    if (uGround.w + dot(place, uGround.xyz) < -0.3) continue;
    vec3 eddy;
    float ragged;
    float fades;
    float gas = inColumn(place, eddy, ragged, fades);
    if (uWallReach > 0.0) {
      vec3 wallEddy;
      float spreading = alongWall(place, wallEddy);
      if (spreading > gas) {
        gas = spreading;
        eddy = wallEddy;
        ragged = 1.0;
        fades = 1.0;
      }
    }
    float flow = flowedAgo(eddy.z / ${EDDIES_PASSED_PER_SECOND.toFixed(1)});
    if (flow < ${FAINTEST_FLOW}) continue;
    gas += log(flow);
    if (gas < -3.5) continue;
    vec2 swirl = swirlsAt(eddy - vec3(0.0, 0.0, flowed));
    gas += ragged * 3.4 * (swirl.r * 0.65 + swirl.g * 0.35 - 0.5);
    float flame = smoothstep(-0.6, 1.6, gas);
    float smoke = uSoot * (1.0 - flame) * smoothstep(-2.4, -0.6, gas);
    float thickness = uShown * uDensity * fades * smoothstep(0.0, 0.3, flow) * (flame * exp(0.5 * clamp(gas, 0.0, 9.0)) + uSmokiness * smoke);
    float covered = 1.0 - exp(-thickness * stride);
    float heat = 0.42 + 0.25 * gas + 0.35 * ragged * (swirl.g - 0.5);
    vec3 hot = mix(vec3(0.74, 0.83, 1.0) * (0.35 + 0.5 * clamp(heat, 0.0, 1.0)), mix(fireColour(clamp(heat, 0.0, 1.0)), vec3(1.0, 0.985, 0.93), smoothstep(1.0, 1.75, heat)), uSoot);
    vec3 colour = mix(uSmoke * 0.8 + vec3(0.42, 0.17, 0.05) * uSoot * smoothstep(-2.4, 0.0, gas), hot, clamp(flame / max(flame + uSmokiness * smoke, 1e-3), 0.0, 1.0));
    seen += clear * covered * colour;
    clear *= 1.0 - covered;
    if (clear < 0.02) break;
  }
  outColour = vec4(seen, (1.0 - clear) * mix(0.25, 1.0, uSoot));
}`;

function sidewaysOf(axis) {
  const side = normalize(cross(axis, Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
  return [side, cross(axis, side), axis];
}

const inFrame = (frame, vector) => frame.map((axis) => dot(axis, vector));
const stepped = (value, steps) => Math.round(value * steps) / steps;

const airShareOf = (confiningPa) => Math.min(1, confiningPa / SEA_LEVEL_PA);

function mainPlume(nozzles, seaLevels) {
  const confiningPa = 2 ** stepped(Math.log2(seaLevels * SEA_LEVEL_PA + MADE_UP_THINNEST_AIR_PA), CONFINING_STEPS_PER_DOUBLING);
  return { kind: 'plume', frame: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], confiningPa, nozzles };
}

function sidewaysJets(push, [podsOutM, podsZ]) {
  const length = Math.hypot(...push);
  const toward = normalize(push.map((value) => stepped(value / length, JET_AIM_STEPS)));
  const frame = sidewaysOf(scale(toward, -1));
  const nozzles = Array.from({ length: PODS }, (_, pod) => {
    const angle = POD_FIRST_ANGLE + (pod * Math.PI) / 2;
    const outward = [Math.cos(angle), Math.sin(angle), 0];
    const share = Math.min(1, Math.max(0, dot(outward, toward)) + Math.max(0, toward[2]));
    return { place: inFrame(frame, add(scale(outward, podsOutM), [0, 0, podsZ])), radiusM: MADE_UP_JET.radiusM, thrustN: MADE_UP_JET.thrustN * share };
  }).filter(({ thrustN }) => thrustN > 0.05 * MADE_UP_JET.thrustN);
  return { kind: 'jets', frame, confiningPa: MADE_UP_JET.confiningPa, nozzles };
}

const strengthAt = (past, seconds) => {
  const after = past.findIndex((one) => one.seconds >= seconds);
  if (after === -1) return past[past.length - 1].strength;
  if (after === 0) return past[0].seconds === seconds ? past[0].strength : 0;
  const [from, to] = [past[after - 1], past[after]];
  return from.strength + ((to.strength - from.strength) * (seconds - from.seconds)) / Math.max(1e-6, to.seconds - from.seconds);
};

function createFlow({ rise, fall }) {
  let past = [];

  function flowOn(wanted, seconds) {
    const last = past[past.length - 1] ?? { seconds, strength: 0 };
    const passed = Math.max(0, seconds - last.seconds);
    const strength = wanted > last.strength ? Math.min(wanted, last.strength + passed / rise) : Math.max(wanted, last.strength - passed / fall);
    past = [...past.filter((one) => one.seconds > seconds - PAST_KEPT_SECONDS - PAST.seconds), { seconds, strength }];
    if (past.every((one) => one.strength < FAINTEST_FLOW)) {
      if (!wanted) past = [];
      return null;
    }
    return Float32Array.from({ length: PAST.count }, (_, k) => strengthAt(past, seconds - k * PAST.seconds));
  }

  return { flowOn, stop: () => (past = []), stopped: () => !past.length };
}

export function createExhaust() {
  const flows = { plume: createFlow(SECONDS_TO_CHANGE.plume), jets: createFlow(SECONDS_TO_CHANGE.jets) };
  let engines = [];
  let sideways = null;

  function enginesFlowing(firing, attached) {
    const stillThere = engines.filter((engine) => attached.includes(engine));
    if (!firing.length) return stillThere;
    if (!firing.some((engine) => stillThere.includes(engine))) flows.plume.stop();
    return firing;
  }

  function flowing({ pushInModel, groundUpInModel, groundMetres, firing, attached, nozzlesOf, pods, seaLevels }) {
    const seconds = performance.now() / 1000;
    const [x, y, z] = pushInModel;
    engines = enginesFlowing(firing, attached);
    const jetsPush = [-x, -y, -Math.min(0, z)];
    const jetsWanted = Math.min(1, Math.hypot(...jetsPush));
    if (jetsWanted > 1e-3) sideways = jetsPush;
    const plumePast = engines.length ? flows.plume.flowOn(firing.length ? Math.min(1, Math.max(0, z)) : 0, seconds) : null;
    const jetsPast = sideways ? flows.jets.flowOn(jetsWanted, seconds) : null;
    const shown = [];
    if (plumePast) shown.push({ ...mainPlume(nozzlesOf(engines), seaLevels), past: plumePast });
    if (jetsPast) shown.push({ ...sidewaysJets(sideways, pods), past: jetsPast });
    if (!shown.length) return null;
    return { flows: shown, ground: groundUpInModel ? { up: groundUpInModel, metres: groundMetres } : null, seconds: seconds % SECONDS_WRAP };
  }

  return { flowing, stopped: () => Object.values(flows).every((flow) => flow.stopped()) };
}

function wallOf(shape, flow, ground) {
  if (!ground || flow.kind !== 'plume') return null;
  const towardGround = ground.up[2];
  if (towardGround < 0.15) return null;
  const start = [...shape.middle, shape.topZ];
  const after = Math.max(0, (ground.metres + dot(start, ground.up)) / towardGround);
  const reachM = WALL.reachScales * shape.scaleM * Math.sqrt(Math.max(...flow.past)) - 0.5 * after;
  return reachM > 0 ? { after, hit: add(start, [0, 0, -after]), reachM } : null;
}

function cornersOf({ middle, topZ, lengthM, ...shape }, wall, ground) {
  const reachM = reachAt(shape, lengthM);
  const sides = [-1, 1];
  const column = sides.flatMap((x) => sides.flatMap((y) => [topZ, topZ - lengthM].map((z) => [middle[0] + x * reachM, middle[1] + y * reachM, z])));
  if (!wall) return column;
  const [side, other, up] = sidewaysOf(ground.up);
  const spread = sides.flatMap((x) => sides.flatMap((y) => [0, WALL.risesM].map((rise) => add(wall.hit, scale(add(add(scale(side, x), scale(other, y)), scale(up, rise)), wall.reachM)))));
  return [...column, ...spread];
}

export function createExhaustView(gl) {
  const program = gasProgram(gl, PLUME_FRAGMENT);
  const fields = new Map();

  function fieldOf({ kind, nozzles, confiningPa }) {
    const key = JSON.stringify([confiningPa, nozzles]);
    const kept = fields.get(kind);
    if (kept?.key === key) return kept;
    const shape = plumeShapeOf({ nozzles, confiningPa, airShare: airShareOf(confiningPa) });
    const texture = kept?.texture ?? gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + GAS_UNITS.field);
    gl.bindTexture(gl.TEXTURE_3D, texture);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R16F, FIELD.across, FIELD.across, FIELD.along, 0, gl.RED, gl.FLOAT, plumeTexels(shape));
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, filter, gl.LINEAR);
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, wrap, gl.CLAMP_TO_EDGE);
    fields.set(kind, { key, shape, texture });
    return fields.get(kind);
  }

  function gasesOf({ flows, ground, seconds }, { toCamera, spot, smoke, pixelAngle }) {
    const cameraAxes = [0, 1, 2].map((axis) => toCamera.slice(axis * 3, axis * 3 + 3));
    const inCamera = (vector) => vector.map((value, axis) => scale(cameraAxes[axis], value)).reduce(add);
    return flows.map((flow) => {
      const { shape, texture } = fieldOf(flow);
      const { frame, past, confiningPa, kind } = flow;
      const nearby = ground && { ...ground, up: inFrame(frame, ground.up) };
      const wall = wallOf(shape, flow, nearby);
      const frameInCamera = frame.map(inCamera);
      const placeInCamera = (place) => add(spot, place.map((value, axis) => scale(frameInCamera[axis], value)).reduce(add));
      const air = airShareOf(confiningPa);
      const clear = flow.nozzles.every(({ clearFlame }) => clearFlame);
      return {
        program,
        field: texture,
        cost: COST,
        corners: cornersOf(shape, wall, nearby).map(placeInCamera),
        uniforms: {
          uOffset: spot,
          uToCamera: frameInCamera.flat(),
          uMiddle: shape.middle,
          uTop: shape.topZ,
          uLength: shape.lengthM,
          uOffsetReach: shape.offsetM,
          uEnvelope: [shape.envelope.radiusM, shape.envelope.growthM, shape.envelope.slope, shape.envelope.spread],
          uScale: shape.scaleM,
          uPast: { floats: past },
          uShown: Math.min(1, shape.lengthM / Math.hypot(...spot) / pixelAngle / FEWEST_PIXELS_LONG),
          uDensity: kind === 'jets' ? MADE_UP_JET.density : 0.45 * air ** 1.2,
          uSoot: kind === 'jets' || clear ? 0 : Math.min(1, 0.12 + air ** 0.35),
          uSeconds: seconds,
          uGround: nearby ? [...nearby.up, nearby.metres] : [0, 0, 1, 1e6],
          uHit: wall?.hit ?? [0, 0, 0],
          uHitAfter: wall?.after ?? 0,
          uWallReach: wall?.reachM ?? 0,
          uSmoke: smoke,
          uSmokiness: wall ? 0.12 : 0.02,
        },
      };
    });
  }

  return { gasesOf, programs: [program] };
}
