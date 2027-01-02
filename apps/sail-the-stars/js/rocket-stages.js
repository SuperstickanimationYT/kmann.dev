import { DRAG_COEFFICIENT, MEASURED_AIR } from './air-drag.js';

export const STANDARD_GRAVITY = 9.80665;
const MERLIN_OXIDIZER_TO_FUEL = 2.36;
const OXYGEN_SHARE = MERLIN_OXIDIZER_TO_FUEL / (MERLIN_OXIDIZER_TO_FUEL + 1);
const CENTAUR_OXYGEN_BOIL_OFF_PER_DAY = 0.019;
const SECONDS_PER_DAY = 86400;
const FALCON_9_WIDTH_M = 3.7;
const TANK_SQUARES = 4;
export const SQUARE_M = FALCON_9_WIDTH_M / TANK_SQUARES;
const APPLIED_SOLAR_PANEL = { wattsPerM2: 230, wattsPerKg: 105 };
const POSITION_DECIMALS = 10000;
export const rounded = (metres) => Math.round(metres * POSITION_DECIMALS) / POSITION_DECIMALS;
const squares = (wide, tall) => ({ widthM: rounded(wide * SQUARE_M), heightM: rounded(tall * SQUARE_M) });
const SOLAR_PANEL_SIZE_M = squares(3, 2);
const KG_PER_TANK_METRE = { empty: 500, fuel: 11000 };
const STORABLE_KG_PER_TANK_METRE = { ...KG_PER_TANK_METRE, fuel: 12600 };
export const PROPELLANTS = ['kerolox', 'storable'];
const GS_YUASA_LSE134_CELL = { kg: 3.53, ampHours: 134, volts: 3.7 };
const BATTERY_CELLS = 8;
export const DRACO = { thrustN: 400, ispS: 300 };
const DRAGON_2 = { dracos: 16, propellantKg: 2562 };
const CREW_DRAGON_TOUCHDOWN_M_S = 25 * 0.3048;
export const DRACOS_THRUST_N = DRAGON_2.dracos * DRACO.thrustN;
const HONEYWELL_HR16_100 = { kg: 12, momentumNms: 100, torqueNm: 0.4, peakW: 195 };
const WHEELS_PER_ASSEMBLY = 3;
const MRO_X_BAND = { reflectorKg: 19.1, feedKg: 1.6, transpondersKg: 5.8, amplifiersKg: 1.9, amplifierConvertersKg: 3, transponderW: 16, amplifierW: 172 };
const SEA_LEVEL_PASCALS = 101325;
const MERLIN_VACUUM = { thrustN: 981e3, ispS: 348, nozzleExitM2: 4.9 };
const APOLLO_AJ10_137 = { kg: 295, thrustN: 91.2e3, ispS: 314.5, nozzleExitM2: 4.9 };
const seaLevelIspS = ({ thrustN, ispS, nozzleExitM2 }) => ispS * (1 - (SEA_LEVEL_PASCALS * nozzleExitM2) / thrustN);
const TOUCHING_M = 0.01;
export const FIN_SWEEP_SHARE = 0.55;
const MADE_UP_FIN_THICKNESS_M = 0.1;
const NOSECONE_SQUARES = { wide: 4, tall: 5 };
const SOLAR_PANEL_THICKNESS_M = 0.03;
const SIDE_COPIES_SEEN = 2;
const APOLLO_SHIELD = { sphereRadiusM: 4.694, diameterM: 3.912 };
export const SYMMETRIES = [2, 3, 4, 6, 8];

const CAPSULE = { ...squares(4, 4), kg: 6000, rcsKg: DRAGON_2.propellantKg, noseDrag: DRAG_COEFFICIENT.blunt };
const HEAT_SHIELD = { ...squares(4, 0.5), kg: 1000 };
const PARACHUTE_KG = 600;
const CAPSULE_STACK_KG = CAPSULE.kg + CAPSULE.rcsKg + HEAT_SHIELD.kg + PARACHUTE_KG;
const dragAreaToFallAt = (kg, mPerS) => (2 * kg * STANDARD_GRAVITY) / (MEASURED_AIR.Earth.kgPerM3 * mPerS ** 2);
const tankOfKind = (propellant, perMetre) => ({ ...squares(TANK_SQUARES, 4), kg: perMetre.empty * 4 * SQUARE_M, fuelKg: perMetre.fuel * 4 * SQUARE_M, propellant });

export const PARTS = {
  capsule: CAPSULE,
  tank: tankOfKind('kerolox', KG_PER_TANK_METRE),
  storableTank: tankOfKind('storable', STORABLE_KG_PER_TANK_METRE),
  engine: { ...squares(1, 3), kg: 470, vacuumThrustN: 914e3, ispS: { sea: 282, vacuum: 311 }, propellant: 'kerolox' },
  vacuumEngine: { ...squares(3, 4), kg: 470, vacuumThrustN: MERLIN_VACUUM.thrustN, ispS: { sea: seaLevelIspS(MERLIN_VACUUM), vacuum: MERLIN_VACUUM.ispS }, propellant: 'kerolox' },
  heavyEngine: { ...squares(4, 6), kg: 8400, vacuumThrustN: 7770e3, ispS: { sea: 263, vacuum: 304 }, propellant: 'kerolox' },
  storableEngine: { ...squares(3, 4), kg: APOLLO_AJ10_137.kg, vacuumThrustN: APOLLO_AJ10_137.thrustN, ispS: { sea: seaLevelIspS(APOLLO_AJ10_137), vacuum: APOLLO_AJ10_137.ispS }, propellant: 'storable' },
  separator: { ...squares(4, 1), kg: 300, separates: true },
  sideSeparator: { ...squares(1, 2), kg: 100, separates: true },
  heatShield: HEAT_SHIELD,
  parachute: { ...squares(2, 1), kg: PARACHUTE_KG, noseDrag: DRAG_COEFFICIENT.blunt, canopyDragAreaM2: dragAreaToFallAt(CAPSULE_STACK_KG, CREW_DRAGON_TOUCHDOWN_M_S), tearsAtPa: 10000 },
  legs: { ...squares(1, 3), kg: 300 },
  nosecone: { ...squares(NOSECONE_SQUARES.wide, NOSECONE_SQUARES.tall), kg: 300, noseDrag: DRAG_COEFFICIENT.pointed },
  fins: { ...squares(2, 3), kg: 100, plate: { thicknessM: MADE_UP_FIN_THICKNESS_M, coversShare: 1 - FIN_SWEEP_SHARE / 2 } },
  telescope: { ...squares(1, 2), kg: 8.8, drawW: 5.8 },
  solarPanel: { ...SOLAR_PANEL_SIZE_M, kg: (SOLAR_PANEL_SIZE_M.widthM * SOLAR_PANEL_SIZE_M.heightM * APPLIED_SOLAR_PANEL.wattsPerM2) / APPLIED_SOLAR_PANEL.wattsPerKg, wattsPerM2AtEarth: APPLIED_SOLAR_PANEL.wattsPerM2, plate: { thicknessM: SOLAR_PANEL_THICKNESS_M, coversShare: 1 } },
  battery: { ...squares(1, 2), kg: BATTERY_CELLS * GS_YUASA_LSE134_CELL.kg, wattHours: BATTERY_CELLS * GS_YUASA_LSE134_CELL.ampHours * GS_YUASA_LSE134_CELL.volts },
  rtg: { ...squares(1, 2), kg: 55.9, wattsAtFueling: 245.7 },
  reactionWheel: { ...squares(2, 1), kg: WHEELS_PER_ASSEMBLY * HONEYWELL_HR16_100.kg, wheel: HONEYWELL_HR16_100 },
  antenna: { ...squares(3, 2), kg: MRO_X_BAND.reflectorKg + MRO_X_BAND.feedKg + MRO_X_BAND.transpondersKg + MRO_X_BAND.amplifiersKg + MRO_X_BAND.amplifierConvertersKg, drawW: MRO_X_BAND.transponderW + MRO_X_BAND.amplifierW },
};

export function noseconeRadiusShare(upShare) {
  const heightInRadii = (2 * NOSECONE_SQUARES.tall) / NOSECONE_SQUARES.wide;
  const arcRadius = (1 + heightInRadii ** 2) / 2;
  return Math.max(0, Math.sqrt(arcRadius ** 2 - (heightInRadii * upShare) ** 2) + 1 - arcRadius);
}

export const MADE_UP_TANK_LENGTHS = { shortest: 1, longest: 17 };

export const isEngine = (type) => Boolean(PARTS[type].vacuumThrustN);

export const resizable = (type) => Boolean(PARTS[type].fuelKg);

export const isPlate = (type) => Boolean(PARTS[type].plate);

export function tankLengthNear(lengthM) {
  const { shortest, longest } = MADE_UP_TANK_LENGTHS;
  return rounded(Math.min(longest, Math.max(shortest, Math.round(lengthM / SQUARE_M))) * SQUARE_M);
}

export function specOf({ type, lengthM }) {
  const part = PARTS[type];
  if (lengthM === undefined || lengthM === part.heightM) return part;
  const share = lengthM / part.heightM;
  return { ...part, heightM: lengthM, kg: part.kg * share, fuelKg: part.fuelKg * share };
}

const stack = (parts) => {
  const placed = [];
  for (const part of parts) placed.push({ x: 0, y: placed.length ? restingYOn(placed.at(-1), part.type) : 0, copies: 1, ...part });
  return placed;
};

const SEES_OUT = new Set(['solarPanel', 'antenna', 'telescope']);
const shortOfWholeSquaresM = (heightM) => rounded(Math.ceil((heightM - TOUCHING_M) / SQUARE_M) * SQUARE_M - heightM);
export const restingYOn = (below, type) => rounded(below.y + specOf(below).heightM + (below.type === 'separator' ? shortOfWholeSquaresM(PARTS[type].heightM) : 0));

const tankOf = (tall) => ({ type: 'tank', lengthM: rounded(tall * SQUARE_M) });

const firstStage = [{ type: 'engine' }, tankOf(13), tankOf(13), { type: 'separator' }];
const secondStage = [{ type: 'engine' }, tankOf(5), { type: 'separator' }, { type: 'heatShield' }, { type: 'capsule' }, { type: 'parachute' }];

export const DEFAULT_DESIGN = {
  parts: [...stack([...firstStage, ...secondStage]), { type: 'engine', x: SQUARE_M, y: 0, copies: 6 }],
};

export const anglesOf = (copies) => Array.from({ length: copies }, (_, k) => (2 * Math.PI * k) / copies);
const polar = (radius, angle) => [radius * Math.cos(angle), radius * Math.sin(angle)];

export const copiesBuilt = ({ copies, left }) => left?.of ?? copies;
export const copiesAroundRocket = (entry) => entry.around?.copies ?? copiesBuilt(entry);
export const inMiddle = ({ copies, left }) => copies === 1 && !left;
export const copiesInRing = ({ copies, around }) => copies / (around?.copies ?? 1);

export function placesOf(entry) {
  const built = placesBuilt({ ...entry, copies: copiesBuilt(entry) });
  return entry.left ? entry.left.places.map((k) => built[k]) : built;
}

function placesBuilt({ x, copies, around, angle = 0, facing = angle }) {
  if (!around) return anglesOf(copies).map((turn) => ({ place: polar(x, turn + angle), facing: turn + facing, side: turn + angle }));
  return anglesOf(around.copies).flatMap((side) => {
    const [centreX, centreY] = polar(around.x, side);
    return anglesOf(copies / around.copies).map((turn) => {
      const [outX, outY] = polar(x, side + turn);
      return { place: [centreX + outX, centreY + outY], facing: side + turn, side };
    });
  });
}

export const meanSquareFromAxisM2 = ({ x, around }) => (around?.x ?? 0) ** 2 + x ** 2;

export const centresRightOfAxis = ({ x, around }) => (around ? [around.x + x, around.x - x] : [x]);

export const rectAt = (entry, centreX) => {
  const { widthM, heightM } = specOf(entry);
  return { left: centreX - widthM / 2, right: centreX + widthM / 2, bottom: entry.y, top: entry.y + heightM };
};

export const rectsOf = (entry) => centresRightOfAxis(entry).map((centreX) => rectAt(entry, centreX));
export const rectOf = (entry) => rectsOf(entry)[0];

const overlap = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > TOUCHING_M;

const anyPair = (rectsA, rectsB, passes) => rectsA.some((p) => rectsB.some((q) => passes(p, q)));
const isThin = (gapM) => gapM < SQUARE_M - TOUCHING_M;
const sameAxis = (a, b) => a.x === b.x && a.copies === b.copies && a.around?.x === b.around?.x && a.around?.copies === b.around?.copies;
const crosses = (p, q) => overlap(p.left, p.right, q.left, q.right) && overlap(p.bottom, p.top, q.bottom, q.top);
const fitsAcross = (inner, outer) => inner.left > outer.left - TOUCHING_M && inner.right < outer.right + TOUCHING_M;

const asWideAs = (separator, part) => specOf(part).widthM > specOf(separator).widthM - TOUCHING_M;

function shroudHeightM(separator, parts) {
  const above = parts.filter((part) => sameAxis(part, separator) && part.y > rectOf(separator).top - TOUCHING_M && !isEngine(part.type) && asWideAs(separator, part));
  const shields = above.filter(({ type }) => type === 'heatShield');
  const pastShields = above.filter((part) => !shields.includes(part));
  return shroudHeightUpToM(lowestOf(pastShields), separator, parts) || shroudHeightUpToM(lowestOf(shields), separator, parts);
}

function shroudHeightUpToM(top, separator, parts) {
  if (!Number.isFinite(top)) return 0;
  const { left, right, top: bottom } = rectOf(separator);
  const shroud = { left, right, bottom, top };
  const contents = parts.flatMap((part) => rectsOf(part).filter((rect) => crosses(rect, shroud)).map((rect) => ({ type: part.type, ...rect })));
  if (contents.some((rect) => !fitsAcross(rect, shroud) || SEES_OUT.has(rect.type))) return 0;
  let filledToM = bottom;
  for (const rect of contents.sort((a, b) => a.bottom - b.bottom)) {
    if (!isThin(rect.bottom - filledToM)) return 0;
    filledToM = Math.max(filledToM, rect.top);
  }
  return isThin(shroud.top - filledToM) && shroud.top - bottom > TOUCHING_M ? rounded(shroud.top - bottom) : 0;
}

export function withShrouds(parts) {
  return parts.map((part) => {
    const shroudM = part.type === 'separator' ? shroudHeightM(part, parts) : 0;
    return shroudM ? { ...part, shroudM } : part;
  });
}

export const shroudRectsOf = (entry) => (entry.shroudM ? rectsOf(entry).map((rect) => ({ ...rect, bottom: rect.top, top: rect.top + entry.shroudM })) : []);
const inShroudOf = (separator, entry) => anyPair(rectsOf(entry), shroudRectsOf(separator), (rect, shroud) => crosses(rect, shroud) && fitsAcross(rect, shroud));

function rectsTouch(p, q) {
  const stacked = (Math.abs(p.top - q.bottom) < TOUCHING_M || Math.abs(q.top - p.bottom) < TOUCHING_M) && overlap(p.left, p.right, q.left, q.right);
  const beside = (Math.abs(p.right - q.left) < TOUCHING_M || Math.abs(q.right - p.left) < TOUCHING_M) && overlap(p.bottom, p.top, q.bottom, q.top);
  return stacked || beside;
}

export const partContents = (part) => JSON.stringify([part.type, part.x, part.y, part.copies, part.around?.x, part.around?.copies, specOf(part).heightM]);

const surfacesOf = (entry) => [...rectsOf(entry), ...shroudRectsOf(entry)];

export const touching = (a, b) => anyPair(surfacesOf(a), surfacesOf(b), rectsTouch);

const rests = (upper, lower) => anyPair(rectsOf(upper), rectsOf(lower), (p, q) => Math.abs(p.bottom - q.top) < TOUCHING_M && overlap(p.left, p.right, q.left, q.right));

export const isParachute = ({ type }) => type === 'parachute';
export const activatedByStaging = (type) => Boolean(PARTS[type].separates) || isParachute({ type });

function stagesFrom(stages, parts) {
  if (!Array.isArray(stages)) return null;
  const seen = new Set();
  const fits = (index) => Number.isInteger(index) && parts[index] && activatedByStaging(parts[index].type) && !seen.has(index) && seen.add(index);
  return stages.every((group) => Array.isArray(group) && group.length && group.every(fits)) ? stages.map((group) => [...group]) : null;
}

function wellPlaced({ x, y, copies, around }) {
  if (!Number.isFinite(x) || x < 0 || !Number.isFinite(y)) return false;
  if (!around) return copies === 1 || SYMMETRIES.includes(copies);
  return Number.isFinite(around.x) && around.x > 0 && x > 0 && SYMMETRIES.includes(around.copies) && SYMMETRIES.includes(copies / around.copies);
}

export function designFrom(value) {
  const parts = value?.parts;
  if (!Array.isArray(parts) || !parts.length) return null;
  const valid = parts.every((part) => Object.hasOwn(PARTS, part.type) && wellPlaced(part));
  if (!valid) return null;
  const kept = parts.map(({ type, x, y, copies, around, lengthM }) => ({
    type,
    x,
    y,
    copies,
    ...(around ? { around: { x: around.x, copies: around.copies } } : {}),
    ...(resizable(type) && Number.isFinite(lengthM) ? { lengthM: tankLengthNear(lengthM) } : {}),
  }));
  const stages = stagesFrom(value.stages, kept);
  return stages ? { parts: kept, stages } : { parts: kept };
}

export function settled(design) {
  const lowest = Math.min(...design.parts.map(({ y }) => y));
  return { ...design, parts: design.parts.map((part) => ({ ...part, y: rounded(part.y - lowest) })) };
}

export function assemble(design, { engineEfficiency = 1 } = {}) {
  const entries = withShrouds(design.parts).map((part, id) => ({ ...part, id, fuelKg: (specOf(part).fuelKg ?? 0) * part.copies, strandedKg: 0, rcsKg: fullRcsKg(part) }));
  const links = entries.map((entry) => entries.filter((other) => other !== entry && touching(entry, other)).map(({ id }) => id));
  const shroudedBy = entries.map((entry) => entries.filter((other) => inShroudOf(other, entry)).map(({ id }) => id));
  const capsule = entries.find(({ type }) => type === 'capsule');
  const root = capsule ? capsule.id : entries.reduce((top, entry) => (rectOf(entry).top > rectOf(top).top ? entry : top)).id;
  const vehicle = { entries, engineEfficiency, links, shroudedBy, root, attached: new Set(entries.map(({ id }) => id)), stages: [], nextStage: 0 };
  vehicle.attached = reachable(vehicle, root, () => true);
  vehicle.stages = stagesFrom(design.stages, design.parts) ?? autoStages(vehicle);
  return vehicle;
}

function reachable(vehicle, from, passes) {
  const seen = new Set([from]);
  const queue = [from];
  while (queue.length) {
    const id = queue.shift();
    for (const next of vehicle.links[id]) {
      if (seen.has(next) || !vehicle.attached.has(next) || !passes(vehicle.entries[next])) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return seen;
}

export const attachedEntries = (vehicle) => vehicle.entries.filter(({ id }) => vehicle.attached.has(id));

export const lowestOf = (entries) => Math.min(...entries.map(({ y }) => y));

function sections(vehicle) {
  const found = [];
  const placed = new Set();
  for (const entry of attachedEntries(vehicle)) {
    if (placed.has(entry.id) || PARTS[entry.type].separates) continue;
    const members = reachable(vehicle, entry.id, (other) => !PARTS[other.type].separates);
    members.forEach((id) => placed.add(id));
    found.push([...members].map((id) => vehicle.entries[id]));
  }
  return found;
}

const shrouded = (vehicle, { id }) => vehicle.shroudedBy[id].some((separator) => vehicle.attached.has(separator));
const nozzleFree = (vehicle, engine) => !shrouded(vehicle, engine) && !vehicle.links[engine.id].some((id) => vehicle.attached.has(id) && rests(engine, vehicle.entries[id]));

export const massKg = (vehicle) => attachedEntries(vehicle).reduce((sum, entry) => sum + specOf(entry).kg * entry.copies + entry.fuelKg + entry.strandedKg + entry.rcsKg, 0);

const fullFuelKg = (entry) => (specOf(entry).fuelKg ?? 0) * entry.copies;
const fullRcsKg = (entry) => (PARTS[entry.type].rcsKg ?? 0) * entry.copies;

export const rcsLeftKg = (vehicle) => attachedEntries(vehicle).reduce((sum, entry) => sum + entry.rcsKg, 0);
export const carriesRcs = (vehicle) => attachedEntries(vehicle).some((entry) => fullRcsKg(entry) > 0);

export function useRcs(vehicle, kg) {
  let wanted = kg;
  for (const entry of attachedEntries(vehicle)) {
    const used = Math.min(entry.rcsKg, wanted);
    entry.rcsKg -= used;
    wanted -= used;
  }
}

export function refuel(vehicle) {
  for (const entry of attachedEntries(vehicle)) {
    entry.fuelKg = fullFuelKg(entry);
    entry.strandedKg = 0;
    entry.rcsKg = fullRcsKg(entry);
  }
}

export function boilOff(vehicle, seconds) {
  for (const tank of attachedEntries(vehicle).filter(({ type }) => PARTS[type].propellant === 'kerolox')) {
    const boiledOxygenKg = Math.min(tank.fuelKg * OXYGEN_SHARE, (fullFuelKg(tank) * OXYGEN_SHARE * CENTAUR_OXYGEN_BOIL_OFF_PER_DAY * seconds) / SECONDS_PER_DAY);
    if (!(boiledOxygenKg > 0)) continue;
    tank.fuelKg -= boiledOxygenKg / OXYGEN_SHARE;
    tank.strandedKg += boiledOxygenKg / MERLIN_OXIDIZER_TO_FUEL;
  }
}

export function engineAt(type, pressureShare, efficiency = 1) {
  const { vacuumThrustN, ispS } = PARTS[type];
  const flowKgS = vacuumThrustN / (efficiency * ispS.vacuum * STANDARD_GRAVITY);
  const isp = efficiency * Math.max(0, ispS.vacuum - (ispS.vacuum - ispS.sea) * pressureShare);
  return { ispS: isp, flowKgS, thrustN: flowKgS * isp * STANDARD_GRAVITY };
}

function feedsOfSections(vehicle) {
  return sections(vehicle).flatMap((members) =>
    PROPELLANTS.map((propellant) => {
      const using = members.filter(({ type }) => PARTS[type].propellant === propellant);
      return { members, engines: using.filter(({ type }) => isEngine(type)), tanks: using.filter((entry) => fullFuelKg(entry) > 0) };
    }),
  );
}

const pushes = (type, pressureShare) => engineAt(type, pressureShare).thrustN > 0;

function firingFeeds(vehicle, pressureShare = 0) {
  return feedsOfSections(vehicle)
    .map(({ members, engines, tanks }) => ({ members, engines: engines.filter((engine) => nozzleFree(vehicle, engine) && pushes(engine.type, pressureShare)), tanks: tanks.filter((tank) => tank.fuelKg > 0) }))
    .filter(({ engines, tanks }) => engines.length && tanks.length);
}

export const firingEngines = (vehicle, pressureShare) => firingFeeds(vehicle, pressureShare).flatMap(({ engines }) => engines);

export const enginesWithoutTank = (vehicle) => feedsOfSections(vehicle).filter(({ tanks }) => !tanks.length).flatMap(({ engines }) => engines);

export const openEnginesWithoutTank = (vehicle) => enginesWithoutTank(vehicle).filter((engine) => nozzleFree(vehicle, engine));

const summedOver = (engines, read) => engines.reduce((sum, engine) => sum + engine.copies * read(engine), 0);
const flowOf = ({ engineEfficiency }, engines) => summedOver(engines, ({ type }) => engineAt(type, 0, engineEfficiency).flowKgS);

export function thrustOf(vehicle, pressureShare) {
  const engines = firingEngines(vehicle, pressureShare);
  return { thrustN: summedOver(engines, ({ type }) => engineAt(type, pressureShare).thrustN), flowKgS: flowOf(vehicle, engines) };
}

export function burn(vehicle, seconds, throttle, pressureShare) {
  for (const feed of firingFeeds(vehicle, pressureShare)) {
    let wanted = flowOf(vehicle, feed.engines) * throttle * seconds;
    const tanks = [...feed.tanks].sort((a, b) => a.fuelKg - b.fuelKg);
    tanks.forEach((tank, k) => {
      const share = Math.min(tank.fuelKg, wanted / (tanks.length - k));
      tank.fuelKg -= share;
      wanted -= share;
    });
  }
}

function graphDepths(vehicle) {
  const depth = new Map([[vehicle.root, 0]]);
  const queue = [vehicle.root];
  while (queue.length) {
    const id = queue.shift();
    for (const next of vehicle.links[id]) {
      if (depth.has(next) || !vehicle.attached.has(next)) continue;
      depth.set(next, depth.get(id) + 1);
      queue.push(next);
    }
  }
  return depth;
}

function nextSeparators(vehicle) {
  const depth = graphDepths(vehicle);
  const separators = attachedEntries(vehicle).filter((entry) => PARTS[entry.type].separates && depth.has(entry.id));
  if (!separators.length) return [];
  const mostDepth = Math.max(...separators.map(({ id }) => depth.get(id)));
  const deepest = separators.filter(({ id }) => depth.get(id) === mostDepth);
  const underStages = deepest.filter(({ shroudM }) => shroudM);
  return underStages.length ? underStages : deepest;
}

function fireSeparators(vehicle, separators) {
  separators.forEach(({ id }) => vehicle.attached.delete(id));
  const kept = reachable(vehicle, vehicle.root, () => true);
  const dropped = attachedEntries(vehicle).filter(({ id }) => !kept.has(id));
  dropped.forEach(({ id }) => vehicle.attached.delete(id));
  return [...separators, ...dropped];
}

export function autoStages(vehicle) {
  const copy = { ...vehicle, attached: new Set(vehicle.attached) };
  const stages = [];
  for (let firing = nextSeparators(copy); firing.length; firing = nextSeparators(copy)) {
    stages.push(firing.map(({ id }) => id));
    fireSeparators(copy, firing);
  }
  const parachutes = attachedEntries(vehicle).filter(isParachute);
  if (parachutes.length) stages.push(parachutes.map(({ id }) => id));
  return stages;
}

const stillAttached = (vehicle, group) => group.filter((id) => vehicle.attached.has(id)).map((id) => vehicle.entries[id]);

export const stagesAhead = (vehicle) =>
  vehicle.stages
    .slice(vehicle.nextStage)
    .map((group, k) => ({ group: vehicle.nextStage + k, parts: stillAttached(vehicle, group) }))
    .filter(({ parts }) => parts.length);

export const stagesLeft = (vehicle) => stagesAhead(vehicle).length;

function keepAsNextStage(vehicle, parts) {
  const kept = vehicle.nextStage - 1;
  vehicle.stages = vehicle.stages.map((group, k) => (k === kept ? parts.map(({ id }) => id) : group));
  vehicle.nextStage = kept;
}

export function fireStage(vehicle, { keepsParachutes = false } = {}) {
  while (vehicle.nextStage < vehicle.stages.length) {
    const group = stillAttached(vehicle, vehicle.stages[vehicle.nextStage++]);
    if (!group.length) continue;
    const parachutes = group.filter(isParachute);
    if (keepsParachutes) keepAsNextStage(vehicle, parachutes);
    return { fired: true, opensParachute: parachutes.length > 0 && !keepsParachutes, dropped: fireSeparators(vehicle, group.filter(({ type }) => PARTS[type].separates)) };
  }
  return { fired: false, opensParachute: false, dropped: [] };
}

const ranDry = ({ engines, tanks }) => engines.length > 0 && tanks.length > 0 && tanks.every(({ fuelKg }) => !fuelKg);

export function nextStageDropsSpentEngines(vehicle) {
  const dropped = new Set(fireStage({ ...vehicle, attached: new Set(vehicle.attached) }).dropped);
  const droppedAmong = (feeds) => feeds.some(({ members }) => members.some((entry) => dropped.has(entry)));
  return droppedAmong(feedsOfSections(vehicle).filter(ranDry)) && !droppedAmong(firingFeeds(vehicle));
}

export const copyOf = (vehicle) => ({ ...vehicle, entries: vehicle.entries.map((entry) => ({ ...entry })), attached: new Set(vehicle.attached) });

export function stageSummaries(vehicle) {
  const copy = copyOf(vehicle);
  const stages = [];
  const begin = (afterGroup) => stages.push({ afterGroup, startKg: massKg(copy), seaLevelThrustN: thrustOf(copy, 1).thrustN, vacuumThrustN: thrustOf(copy, 0).thrustN, deltaVMS: 0, burnSeconds: 0 });
  begin(null);
  for (let guard = 0; guard < 100; guard++) {
    const firing = firingFeeds(copy);
    if (!firing.length || nextStageDropsSpentEngines(copy)) {
      const group = copy.nextStage;
      const { fired, dropped } = fireStage(copy);
      if (!fired) break;
      if (dropped.length) begin(group);
      continue;
    }
    const seconds = Math.min(...firing.map(({ engines, tanks }) => tanks.reduce((sum, tank) => sum + tank.fuelKg, 0) / flowOf(copy, engines)));
    const before = massKg(copy);
    const { thrustN, flowKgS } = thrustOf(copy, 0);
    burn(copy, seconds, 1);
    stages.at(-1).deltaVMS += (thrustN / flowKgS) * Math.log(before / massKg(copy));
    stages.at(-1).burnSeconds += seconds;
  }
  return stages;
}

export const deltaVLeftMS = (vehicle) => stageSummaries(vehicle).reduce((sum, { deltaVMS }) => sum + deltaVMS, 0);

const discM2 = (radiusM) => Math.PI * radiusM ** 2;

function columnDragAreas(column) {
  let coveredM2 = 0;
  let noseM2 = 0;
  for (const { entry } of [...column].sort((a, b) => b.top - a.top)) {
    const { widthM, noseDrag = DRAG_COEFFICIENT.flat } = specOf(entry);
    const exposedM2 = Math.max(0, discM2(widthM / 2) - coveredM2);
    noseM2 += noseDrag * exposedM2;
    coveredM2 += exposedM2;
  }
  return { noseM2, tailM2: DRAG_COEFFICIENT.tailFirst * coveredM2 };
}

function plateOf({ entry, top, bottom }) {
  const { widthM: spanM, heightM, plate } = specOf(entry);
  const eachM2 = spanM * heightM * plate.coversShare;
  const aspect = (2 * spanM ** 2) / eachM2;
  const liftSlope = (2 * Math.PI * aspect) / (2 + Math.sqrt(4 + aspect ** 2));
  const facingWindM2 = (entry.copies / 2) * eachM2;
  return { areaM2: facingWindM2, liftAreaM2: liftSlope * facingWindM2, edgeDragM2: DRAG_COEFFICIENT.flat * entry.copies * spanM * plate.thicknessM, centreM: (top + bottom) / 2 };
}

function endDragAreas(rects, coreRadiusM, plates) {
  const columns = new Map([['core', rects.filter(({ entry }) => inMiddle(entry))]]);
  for (const rect of rects) {
    const { entry, left } = rect;
    if (inMiddle(entry) || entry.around || left < coreRadiusM - TOUCHING_M) continue;
    const key = `${entry.x} ${entry.copies}`;
    columns.set(key, [...(columns.get(key) ?? []), rect]);
  }
  const edgesM2 = plates.reduce((sum, { edgeDragM2 }) => sum + edgeDragM2, 0);
  return [...columns.values()].reduce((sum, column) => {
    const { noseM2, tailM2 } = columnDragAreas(column);
    const { copies } = column[0]?.entry ?? { copies: 0 };
    return { noseDragAreaM2: sum.noseDragAreaM2 + copies * noseM2, tailDragAreaM2: sum.tailDragAreaM2 + copies * tailM2 };
  }, { noseDragAreaM2: edgesM2, tailDragAreaM2: edgesM2 });
}

const withShroudOn = ({ shroudM = 0 }, rect) => ({ ...rect, top: rect.top + shroudM });
const outsideShrouds = (rects) => rects.filter(({ entry }) => !rects.some(({ entry: other }) => inShroudOf(other, entry)));

export function shapeOf(vehicle) {
  const everyRect = attachedEntries(vehicle).map((entry) => ({ entry, ...withShroudOn(entry, rectOf(entry)) }));
  const plates = everyRect.filter(({ entry }) => isPlate(entry.type)).map(plateOf);
  const solids = everyRect.filter(({ entry }) => !isPlate(entry.type));
  const rects = solids.length ? solids : everyRect;
  const lengthM = Math.max(...rects.map(({ top }) => top)) - Math.min(...rects.map(({ bottom }) => bottom));
  const coreRadiusM = Math.max(...rects.filter(({ entry }) => inMiddle(entry)).map(({ right }) => right), 0.5);
  const outerM = Math.max(coreRadiusM, ...rects.map(({ right }) => right));
  return { kg: massKg(vehicle), ...endDragAreas(solids, coreRadiusM, plates), plates, sideAreaM2: solids.length ? lengthM * 2 * outerM : 0, lengthM, coreRadiusM, sideCentreM: sideCentreOf(outsideShrouds(rects)), canopyAtM: canopyAttachOf(rects), shieldedEnds: shieldedEnds(rects), exposed: exposedParts(everyRect), shieldCurveCentresM: shieldCurveCentresM(rects) };
}

const copiesSeen = (entry) => Math.min(copiesInRing(entry), SIDE_COPIES_SEEN) * Math.min(entry.around?.copies ?? 1, SIDE_COPIES_SEEN);
const sideAreaOf = ({ entry, top, bottom, left, right }) => (top - bottom) * (right - left) * copiesSeen(entry);

const sideCentreOf = (rects) => rects.reduce((sum, rect) => sum + (sideAreaOf(rect) * (rect.top + rect.bottom)) / 2, 0) / rects.reduce((sum, rect) => sum + sideAreaOf(rect), 0);

function canopyAttachOf(rects) {
  const chutes = rects.filter(({ entry }) => entry.type === 'parachute');
  return chutes.length ? Math.max(...chutes.map(({ top }) => top)) : null;
}

function coreEnds(rects) {
  const core = rects.filter(({ entry }) => inMiddle(entry));
  if (!core.length) return {};
  return { tail: core.reduce((lowest, rect) => (rect.bottom < lowest.bottom ? rect : lowest)), nose: core.reduce((highest, rect) => (rect.top > highest.top ? rect : highest)) };
}

const isShield = (rect) => rect?.entry.type === 'heatShield';

function shieldedEnds(rects) {
  const ends = coreEnds(rects);
  return ['tail', 'nose'].filter((end) => isShield(ends[end]));
}

const spans = (outer, inner) => outer.left < inner.left + TOUCHING_M && outer.right > inner.right - TOUCHING_M;
const idsOf = (rects) => rects.map(({ entry }) => entry.id);

function exposedParts(rects) {
  const ends = coreEnds(rects);
  const uncovered = (end, isBeyond) => (isShield(ends[end]) ? [ends[end]] : rects.filter((rect) => !rects.some((other) => isBeyond(other, rect) && spans(other, rect))));
  return {
    tail: idsOf(uncovered('tail', (other, rect) => other.bottom < rect.bottom - TOUCHING_M)),
    nose: idsOf(uncovered('nose', (other, rect) => other.top > rect.top + TOUCHING_M)),
    side: idsOf(outsideShrouds(rects)),
  };
}

function shieldCurveCentresM(rects) {
  const { tail, nose } = coreEnds(rects);
  const sphereRadiusM = (rect) => (APOLLO_SHIELD.sphereRadiusM / APOLLO_SHIELD.diameterM) * (rect.right - rect.left);
  return { tail: isShield(tail) ? tail.bottom + sphereRadiusM(tail) : null, nose: isShield(nose) ? nose.top - sphereRadiusM(nose) : null };
}
