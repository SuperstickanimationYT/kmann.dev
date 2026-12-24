import { DEGREES } from './milky-way.js';
import { drawEdgeArrow } from './practice.js';
import { segmentPath } from './rocket-path.js';
import { coast, createMotions, forecastPath, rangeOf } from './rocket-forecast.js';
import { burnKmS, closestApproach, cutAtBurn, secondsToApsis, secondsToSpot, stateOnPath } from './rocket-burn.js';
import { cameraBasis, cameraPole, swungAround } from './rocket-camera.js';
import { modelNamed } from './spacecraft-models.js';
import { CANOPY_STEPS, canopyModel, canopyTopZ, FEET_BELOW_ORIGIN_M, modelOfParts, nozzlesOf, podsOf } from './rocket-model.js';
import { dropAway, originKm, SOLID_WITHIN_KM, stepDropped } from './dropped-stages.js';
import { exhaustOf } from './rocket-exhaust.js';
import { glowOf } from './reentry-glow.js';
import { airAround, airTorque, airVelocityKmS, densityAt, dynamicPressurePa, fallThroughAir, insideAir, seaLevelsOfPressure } from './air-drag.js';
import { assemble, attachedEntries, boilOff, burn, carriesRcs, DEFAULT_DESIGN, designFrom, DRACO, DRACOS_THRUST_N, engineAt, fireStage, firingEngines, isEngine, lowestOf, massKg, nextStageDropsSpentEngines, PARTS, rcsLeftKg, refuel, shapeOf, STANDARD_GRAVITY, stagesAhead, stagesLeft, stageSummaries, thrustOf, useRcs } from './rocket-stages.js';
import { aimingTorque, authorityOf, brakingTorque, canTurn, countering, inertiaOf, share, steeredTorque, turnsWithWheels, wheelPeakW } from './rocket-attitude.js';
import { createFlightHud } from './flight-hud.js';
import { batteryWattHours, carriesPower, freshPower, powered, spareShare, stepPower } from './rocket-power.js';
import { horizonOf } from './navball.js';
import { splashesOnWater, splashOf, sprayFlying, sprayOf, sprayReachM, stillSplashing } from './splash.js';
import { createRocketEditor } from './rocket-editor.js';
import { coldHeat, cooled, heated, SHIELD_TESTED_W_PER_M2, SKIN_MELTS_K } from './reentry-heating.js';
import { circularOrbit, FASTEST_BURN_RATE, flown, gravityWells, orbitalPlanePole, placesOf, pullKmS2, wellAround } from './rocket.js';
import { KM_PER_AU, KM_PER_PC, longestRadiusKm, sunShareVisible } from './solar-system.js';
import { SYSTEM_REACH_PC } from './planetary-systems.js';
import { drawRocketPath, rocketPathColour } from './orbits.js';
import { centreOffsetKm, collide, inBasis, lowestReachM } from './rigid-bodies.js';
import { cornersOf, groundPatch, movedOnGround, patchReaches, slides, startingStill } from './ground-contact.js';
import { rigidRocket } from './rocket-pieces.js';
import { rocketInSquares } from './rocket-in-squares.js';
import { nextDayMs } from './next-day.js';
import { createOrbitView } from './orbit-view.js';
import { planTransfer } from './transfer-planner.js';
import { capRate, capRateWithin, runningToStop, runsAt, runUntil, simNow } from './sim-clock.js';
import { EYE_HEIGHT_METRES } from './terrain.js';
import { touchScreen } from './touch-controls.js';
import { add, cross, dot, normalize, orthonormal, rotateBasis, scale, subtract } from './vectors.js';

const ROCKET_DESIGN_STORAGE_KEY = 'sail-the-stars-rocket-in-squares';
const DESIGN_BEFORE_SQUARES_STORAGE_KEY = 'sail-the-stars-rocket-design';
const GROUND_SPIN_SAMPLE_MS = 1000;
const RUN_TO_DAY_REAL_SECONDS = 8;
const TIMEWARP_TO_BURN_REAL_SECONDS = 8;
const BURN_LEAD_SECONDS = { autopilot: 20, byHand: 120 };
const LOW_START_SHARE_OF_RADIUS = 1.1;
const ROCKET_AU_FROM_KM = 1e7;
const THROTTLE_RANGE = [0.1, 1];
const THROTTLE_STEP = 0.1;
const CANOPY_OPENING_SECONDS = 8;
const TRAIL_SLOWEST_KM_S = 0.002;
const SAFE_LANDING_KM_S = { legs: 0.008, parachute: 0.01, bare: 0.003 };
const BUMP_WORTH_SAYING_M_S = 0.5;
const FASTEST_KEPT_ON_LANDING_M_S = 10;
const TIPPED_OVER_UPRIGHTNESS = Math.cos(60 * DEGREES);
const HOP_SECONDS = 2;
const FALLING_ROD_SPEED_SHARE = Math.sqrt(1 / 3);
const LAUNCH_PAD = { world: 'Earth', name: 'Launch Complex 39A at Kennedy Space Center, Florida', latitude: 28.6083 * DEGREES, longitude: -80.6041 * DEGREES };
const OUTSIDE_VIEW_PATH_SHARE = 3;
const OUTSIDE_VIEW_NEAREST_RADII = 1;
const OUTSIDE_VIEW_SYSTEM_SHARE = 0.3;
const CLOSEST_VIEW_RADII = 1.3;
const OUTSIDE_VIEW_TILT_RADIANS = (20 * Math.PI) / 180;
const ROCKET_NAME = 'Your rocket';
const DROPPED_NAME = 'Dropped stage';
const CANOPY_NAME = 'Parachute';
const SPLASH_NAME = 'Splash';
const EXHAUST_GROUND_CHECK_METRES = 60;
const CHASE_VIEW_KM = 0.045;
const CHASE_VIEW_LENGTHS = 2.2;
const CHASE_VIEW_RISE_RADIANS = (25 * Math.PI) / 180;
const LEVEL_ENOUGH = 0.3;
const CAMERA_ZOOM_RANGE = [0.2, 500];
const NEXT_ROCKET_VIEW = { chase: 'orbit', orbit: 'chase' };
const ROCKET_VIEW_NEWS = {
  chase: 'Chase view: drag to swing the camera, the wheel zooms. Space switches the engines on or off, Enter fires the next stage, G builds a rocket. More lists every key.',
  chaseByTouch: 'Chase view: drag to swing the camera, pinch to zoom. The stick steers the rocket; the bar on the right is the throttle.',
  orbit: 'Orbit view: the whole path, from above the orbit. Select a planet or moon to centre on it, and close its card to go back to the rocket.',
};
const FORECAST_EVERY_MS = { burning: 200, coasting: 2000 };
const TRANSFER_WORK_MS_PER_FRAME = 10;
const MOST_PATH_LEGS = 6;
const BURN_AXES = ['prograde', 'normal', 'radial'];
const BURN_DV_STEP_KMS = 0.001;
const BURN_DV_STEP_MOST_KMS = 0.2;
const BURN_TIME_STEP_SHARE = 1 / 720;
const BURN_TIME_STEP_MOST_SHARE = 1 / 12;
const NUDGE_GROWTH = 1.12;
const NUDGE_REPEAT_MS = { first: 350, then: 60 };
const FIRST_BURN_SECONDS = 600;
const BURN_WINDOW_PAD_SECONDS = 60;
const BURN_DONE_KMS = 0.0005;
const BURN_CLOSE_ENOUGH_KMS = 0.001;
const HELD_RADIANS_PER_S = 1e-6;
const HELD_RADIANS = 1e-7;
const LONGEST_TURN_STEP_SECONDS = FASTEST_BURN_RATE * 0.1;
const LARGEST_AIR_SWING_RADIANS = 0.2;
const MOST_AIR_TURN_STEPS = 64;
const NO_SPIN_KICK = [0, 0, 0];
const AUTOPILOT_ALIGNED_RADIANS = (2 * Math.PI) / 180;
const AUTOPILOT_LEAD_REAL_SECONDS = 4;
const BURN_RGB = '120, 200, 255';
const BURN_MARKER_PX = 9;
const BURN_KEYS = new Map([
  ['BracketLeft', ['time', -1]],
  ['BracketRight', ['time', 1]],
  ['Digit1', ['prograde', -1]],
  ['Digit2', ['prograde', 1]],
  ['Digit3', ['normal', -1]],
  ['Digit4', ['normal', 1]],
  ['Digit5', ['radial', -1]],
  ['Digit6', ['radial', 1]],
]);
const HEADING_RGB = '235, 215, 90';
const HEADING_MARKER_PX = 8;
const SPOT_REFINEMENTS = 3;
const SURFACE_SPEED_BELOW_RADII = 0.05;
const HEATING_SHOWN_W_PER_M2 = 1e4;
const W_PER_M2_PER_W_PER_CM2 = 1e4;
const KELVIN_AT_0_C = 273.15;

export function createSpaceAgency(host) {
  const { agencyRules, career, cheats, aboveDock, aimView, bodyNamed, clearGuides, edgeDirection, faceDirection, frameOffsetKm, fromBodyLocal, groundFor, groundUnderKm, guideScene, letGo, lowestDistanceKm, overWater, setRotatingWith, setTray, showStatus, spokenName, spotOnStage, toBodyLocal, GROUND_CHECK_KM, LANDER_MARK_RAISED_RADII, SELECTION_FONT, timeButton, timePanel, view } = host;

  const $ = (selector) => document.querySelector(selector);
  const rocketViewButton = $('[data-rocket-view]');
  const buildButton = $('[data-build]');
  const editorPanel = $('[data-editor]');
  const burnButton = $('[data-burn-open]');
  const burnPanel = $('[data-burn]');
  const burnPointButton = $('[data-burn-point]');
  const burnAutopilotButton = $('[data-burn-autopilot]');
  const transferButton = $('[data-pick-transfer]');
  const burnTimewarpButton = $('[data-burn-timewarp]');
  const transferNewsLine = $('[data-pick-transfer-news]');
  let rocketDesign = recallDesign();
  const editor = createRocketEditor(editorPanel, { costOf: career.costOf, lockOn: career.lockOn, unlock: career.unlock });
  const flightHud = createFlightHud($('[data-flight]'), { fireNextStage, toggleEngines, toggleSas, setThrottle: setThrottleNear, stepThrottle: (steps) => rocket && stepThrottle(steps), openTimePanel: () => timeButton.click(), runToDay, formatDate: host.formatSimDate });

  function recallDesign() {
    try {
      const stored = (key) => JSON.parse(localStorage.getItem(key));
      return designFrom(stored(ROCKET_DESIGN_STORAGE_KEY)) ?? designFrom(rocketInSquares(stored(DESIGN_BEFORE_SQUARES_STORAGE_KEY))) ?? DEFAULT_DESIGN;
    } catch {
      return DEFAULT_DESIGN;
    }
  }

  function keepDesign(design) {
    rocketDesign = design;
    try {
      localStorage.setItem(ROCKET_DESIGN_STORAGE_KEY, JSON.stringify(design));
    } catch {}
  }

  function cheatChanged(key) {
    if (!rocket?.vehicle) return;
    if (key === 'noGravity' || key === 'noDrag') rocket.path = null;
    if (!cheats[key]) return;
    if (key === 'unlimitedFuel') refuel(rocket.vehicle);
    if (key === 'noHeat') rocket.heat = coldHeat();
  }

  const feltWells = (wells) => (cheats.noGravity ? new Map([...wells].map(([name, well]) => [name, { ...well, gm: 0 }])) : wells);

  const leftGround = () => rocket.liftedOff || !rocket.state.landedKm;
  const rulesNews = () => (agencyRules().news ? ` ${agencyRules().news}` : '');
  const withoutDrag = (craft) => (cheats.noDrag ? { ...craft, noseDragAreaM2: 0, tailDragAreaM2: 0, sideAreaM2: 0, plates: [], canopyDragAreaM2: 0 } : craft);

  let rocket = null;
  const orbitView = createOrbitView();
  let centredFor = null;

  const rocketAboard = () => Boolean(rocket && host.solarFrame) && host.game.mode.solarSystem && !host.controlsTaken();
  const rocketOutside = () => rocketAboard() && rocket.view !== 'inside';
  const flownToHere = () => Boolean(rocket?.state) && rocket.camera === host.game.camera && rocket.system === host.system;
  const steerable = () => rocketAboard() && flownToHere();

  function setRocket(on) {
    if (rocket && rocket.view !== 'inside') backInsideRocket();
    editor.leave();
    rocket = on ? { state: null, ms: simNow(), stepSeconds: 0, camera: null, system: null, push: [0, 0, 0], firing: 0, jets: null, vehicle: null, partsBuilt: [], model: null, bottomM: 0, lengthM: 0, pods: [0, 0], dropped: [], splashes: [], parachutes: [], hasEngines: false, hasLegs: false, hasTelescope: false, power: null, aim: null, aimLeft: Infinity, chute: { state: 'packed', openedMs: 0 }, heat: coldHeat(), warnedHeat: false, trail: null, launch: null, liftedOff: false, corners: null, settling: null, leftGroundMs: -Infinity, throttle: 1, enginesOn: false, seaLevels: 0, warnedDry: false, place: null, path: null, plan: null, pointing: false, burnLeftKmS: null, view: 'inside', away: [0, 0, 1], outward: [0, 0, 1], zoom: 1, shipFromEyeKm: [0, 0, 0], shipFromSunKm: null, spin: [0, 0, 0], sas: rocket?.sas ?? true } : null;
    showBurnPanel(false);
    rocketViewButton.setAttribute('aria-pressed', 'false');
    document.body.classList.toggle('fh-rocket', on);
    clearGuides();
    if (on) showStatus(`Space Agency: gravity is real now. ${ROCKET_VIEW_NEWS[touchScreen.matches ? 'chaseByTouch' : 'chase']}${rulesNews()}`);
  }

  function idleEngines() {
    rocket.push = [0, 0, 0];
    rocket.firing = 0;
    rocket.jets = null;
  }

  const kmS2From = (newtons) => newtons / massKg(rocket.vehicle) / 1000;

  function fire(throttle, jets) {
    const engines = thrustOf(rocket.vehicle, rocket.seaLevels);
    rocket.firing = engines.thrustN ? throttle : 0;
    rocket.jets = jets && rcsLeftKg(rocket.vehicle) > 0 ? jets : null;
    if (jets && !rocket.jets) showStatus(carriesRcs(rocket.vehicle) ? "The capsule's RCS propellant is used up." : 'Only the capsule has RCS thrusters to push sideways.', 4);
    rocket.push = add(scale(host.game.ship.forward, kmS2From(engines.thrustN * rocket.firing)), rocket.jets ? scale(rocket.jets, kmS2From(DRACOS_THRUST_N)) : [0, 0, 0]);
    if (throttle && !rocket.firing && !rocket.warnedDry) showStatus(whyEnginesCannotFire(engines), 6);
    rocket.warnedDry = throttle > 0 && !rocket.firing;
  }

  function whyEnginesCannotFire({ engines }) {
    if (engines) return 'The air is too thick here for the engines to fire.';
    return stagesLeft(rocket.vehicle) ? 'No engine can fire: tanks empty or a part under the nozzle. Enter fires the next stage.' : 'Out of fuel.';
  }

  function aimRocket(move) {
    if (!steerable()) return;
    const main = Math.max(rocket.enginesOn ? 1 : 0, Math.min(1, Math.max(0, move[2])));
    const sideways = add(add(scale(host.game.ship.right, move[0]), scale(host.game.ship.up, move[1])), scale(host.game.ship.forward, Math.min(0, move[2])));
    if (!main && !sideways.some(Boolean)) return;
    if (capRate(FASTEST_BURN_RATE)) {
      showStatus(`Time slowed to ${FASTEST_BURN_RATE}× while the engine fires.`);
      return;
    }
    fire(main * rocket.throttle, sideways.some(Boolean) ? normalize(sideways) : null);
  }

  function toggleEngines() {
    if (!rocket.vehicle) return;
    if (!rocket.hasEngines) {
      showStatus('No engines on this rocket to switch on.');
      return;
    }
    rocket.enginesOn = !rocket.enginesOn;
    showStatus(rocket.enginesOn ? `Engines on at ${Math.round(rocket.throttle * 100)}% throttle. ${touchScreen.matches ? 'Tap Engines to shut them off' : 'Space shuts them off'}.` : 'Engines off.');
  }

  function setThrottle(throttle) {
    rocket.throttle = Math.min(THROTTLE_RANGE[1], Math.max(THROTTLE_RANGE[0], throttle));
  }

  function setThrottleNear(share) {
    if (rocket) setThrottle(Math.round(share / THROTTLE_STEP) * THROTTLE_STEP);
  }

  function stepThrottle(steps) {
    setThrottle(Math.round(rocket.throttle / THROTTLE_STEP + steps) * THROTTLE_STEP);
  }

  function rebuildRocket(design) {
    rocket.vehicle = assemble(design);
    rocket.partsBuilt = attachedEntries(rocket.vehicle);
    rocket.power = freshPower(rocket.vehicle, simNow());
    rocket.liftedOff = false;
    rocket.settling = null;
    rocket.chute = { state: 'packed', openedMs: 0 };
    rocket.heat = coldHeat();
    rocket.warnedHeat = false;
    settleRocket();
    refreshRocketLook();
  }

  function settleRocket() {
    rocket.attitude = { wheelNms: [0, 0, 0], wheelW: 0, steerToward: null, warnedStuck: false };
    rocket.enginesOn = false;
    rocket.trail = null;
    rocket.aim = null;
  }

  function arriveByWarp() {
    idleEngines();
    settleRocket();
    rocket.spin = [0, 0, 0];
    rocket.settling = null;
  }

  function refreshRocketLook() {
    const parts = attachedEntries(rocket.vehicle);
    rocket.bottomM = lowestOf(parts);
    rocket.corners = null;
    rocket.model = modelOfParts(parts, rocket.bottomM);
    rocket.pods = podsOf(rocket.vehicle.entries[rocket.vehicle.root], rocket.bottomM);
    ({ lengthM: rocket.lengthM, coreRadiusM: rocket.coreRadiusM } = shapeOf(rocket.vehicle));
    rocket.parachutes = parts.filter(({ type }) => type === 'parachute');
    rocket.hasEngines = parts.some(({ type }) => isEngine(type));
    rocket.hasLegs = parts.some(({ type }) => type === 'legs');
    rocket.hasTelescope = parts.some(({ type }) => type === 'telescope');
  }

  const canopies = () => rocket.parachutes.reduce((sum, { copies }) => sum + copies, 0);
  const canopyShare = () => (rocket.chute.state === 'open' ? Math.min(1, Math.max(0, (rocket.ms - rocket.chute.openedMs) / 1000 / CANOPY_OPENING_SECONDS)) : 0);
  const tearingKPa = () => PARTS.parachute.tearsAtPa / 1000;

  function openParachute() {
    if (rocket.chute.state !== 'packed' || !rocket.parachutes.length) return '';
    if (rocket.state.landedKm) return 'the parachute needs to be falling through air to open';
    rocket.chute = { state: 'open', openedMs: rocket.ms };
    const air = rocketAir(bodyNamed(rocket.state.holder));
    return insideAir(air, rocket.state.positionKm) ? 'parachute opening' : 'parachute out, but there is no air here for it to catch';
  }

  function watchParachute(body) {
    if (rocket.chute.state !== 'open') return;
    if (rocket.state.landedKm) {
      rocket.chute.state = 'spent';
      rocket.trail = null;
      return;
    }
    const air = rocketAir(body);
    const throughAirKmS = airVelocityKmS(air, rocket.state);
    const speedKmS = Math.hypot(...throughAirKmS);
    rocket.trail = speedKmS > TRAIL_SLOWEST_KM_S && insideAir(air, rocket.state.positionKm) ? scale(throughAirKmS, -1 / speedKmS) : null;
    const pushPa = dynamicPressurePa(air, rocket.state);
    if (pushPa <= PARTS.parachute.tearsAtPa) return;
    rocket.chute.state = 'torn';
    rocket.trail = null;
    showStatus(`Parachute torn away: the air pushed on it at ${Math.round(pushPa / 1000)} kPa. It holds ${tearingKPa()} kPa, about 130 m/s at sea level.`, 8);
  }

  function safeLanding() {
    if (rocket.hasLegs) return { kmS: SAFE_LANDING_KM_S.legs, what: 'landing legs' };
    if (canopyShare() >= 1) return { kmS: SAFE_LANDING_KM_S.parachute, what: 'a capsule under its parachute' };
    return { kmS: SAFE_LANDING_KM_S.bare, what: 'a rocket without legs' };
  }

  function fireNextStage() {
    if (!rocketAboard() || !rocket.vehicle) return;
    const before = massKg(rocket.vehicle);
    const bottomM = rocket.bottomM;
    const { fired, opensParachute, dropped } = fireStage(rocket.vehicle);
    if (!fired) {
      showStatus('No stages left.');
      return;
    }
    rocket.warnedDry = false;
    if (dropped.length) {
      refreshRocketLook();
      if (rocket.state.positionKm) {
        rocket.dropped.push(...dropAway(dropped, { state: rocket.state, basis: host.game.ship, bottomM, rocketCentreZ: rigidRocket(rocket.vehicle, bottomM).solid.centreM[2] }));
        rocket.state = { ...rocket.state, positionKm: add(rocket.state.positionKm, scale(host.game.ship.forward, (rocket.bottomM - bottomM) / 1000)) };
      } else {
        const body = bodyNamed(rocket.state.holder);
        rocket.state = seatedOnGround(body, add(fromBodyLocal(body, rocket.state.landedKm), scale(host.game.ship.forward, (rocket.bottomM - bottomM) / 1000)));
        rocket.settling = settlingFrom(startingStill());
      }
    }
    const lostLastEngine = rocket.enginesOn && !rocket.hasEngines;
    if (lostLastEngine) rocket.enginesOn = false;
    const left = stagesLeft(rocket.vehicle);
    const news = [dropped.length ? `${Math.round((before - massKg(rocket.vehicle)) / 1000)} t dropped` : '', lostLastEngine ? 'engines off, none left' : '', opensParachute ? openParachute() : '', left ? `${left} more to go` : 'no stages left'].filter(Boolean);
    showStatus(`Stage fired: ${news.join(', ')}.`);
  }

  const rocketCraft = () => withoutDrag({ noseward: host.game.ship.forward, ...shapeOf(rocket.vehicle), canopyDragAreaM2: canopyShare() * canopies() * PARTS.parachute.canopyDragAreaM2 });

  function groundVelocityKmS(body, offsetKm, ms) {
    const [then, later] = [ms, ms + GROUND_SPIN_SAMPLE_MS].map((when) => host.system.place(when).find(({ name }) => name === body.name));
    return scale(subtract(fromBodyLocal(later, toBodyLocal(then, offsetKm)), offsetKm), 1000 / GROUND_SPIN_SAMPLE_MS);
  }

  const spinRates = new WeakMap();

  function spinRadiansPerSecond(body) {
    if (!spinRates.has(host.system)) spinRates.set(host.system, new Map());
    const known = spinRates.get(host.system);
    if (!known.has(body.name)) {
      const east = cross(body.north, body.meridian);
      known.set(body.name, dot(groundVelocityKmS(body, scale(body.meridian, body.radiusKm), simNow()), east) / body.radiusKm);
    }
    return known.get(body.name);
  }

  const sunHeight = (body) => dot(normalize(fromBodyLocal(body, rocket.state.landedKm)), body.sunward);

  function noonSunHeight(body) {
    const [sinLatitude, sinSunLatitude] = [normalize(fromBodyLocal(body, rocket.state.landedKm)), body.sunward].map((direction) => dot(direction, body.north));
    return sinLatitude * sinSunLatitude + Math.sqrt(Math.max(0, (1 - sinLatitude ** 2) * (1 - sinSunLatitude ** 2)));
  }

  const waitsForDay = () => Boolean(rocket.state.landedKm) && !cheats.daylight && rocket.place.body.kind !== 'star' && sunHeight(rocket.place.body) <= 0;

  function runToDay() {
    const { body } = rocket.place;
    const bodyAt = (ms) => host.system.place(ms).find(({ name }) => name === body.name);
    const dayMs = nextDayMs({ sunHeightAt: (ms) => sunHeight(bodyAt(ms)), noonSunHeightAt: (ms) => noonSunHeight(bodyAt(ms)), turnMs: (2000 * Math.PI) / Math.abs(spinRadiansPerSecond(body)), fromMs: rocket.ms });
    if (dayMs === null) {
      showStatus('The sun never comes up here.');
      return;
    }
    runUntil(dayMs, RUN_TO_DAY_REAL_SECONDS, 'The sun is up. Time runs at normal speed again.');
    showStatus(`Running time to daylight, ${formatWait(dayMs - rocket.ms)} away.`);
  }

  const rocketAir = (body) => airAround(body, spinRadiansPerSecond);

  const groundMapPending = (body) => Boolean(body.ground) && !groundFor(body);

  function restingDistanceKm(body, offsetKm) {
    const lowestKm = lowestDistanceKm(body, offsetKm);
    const distanceKm = Math.hypot(...offsetKm);
    if (distanceKm - lowestKm > rocket.lengthM / 1000) return lowestKm;
    const { ship } = host.game;
    const { solid } = rigidRocket(rocket.vehicle, rocket.bottomM);
    const up = scale(offsetKm, 1 / distanceKm);
    return lowestKm + (lowestReachM(solid, ship, up) - dot(inBasis(ship, solid.centreM), up) - EYE_HEIGHT_METRES) / 1000;
  }

  function seatedOnGround(body, offsetKm) {
    const ground = restingDistanceKm(body, offsetKm);
    return { holder: body.name, landedKm: toBodyLocal(body, scale(offsetKm, ground / Math.hypot(...offsetKm))), beforeGroundMap: groundMapPending(body) };
  }

  function rocketStart(well, offsetKm, ms, wells) {
    const distance = Math.hypot(...offsetKm);
    if (distance <= lowestDistanceKm(well.body, offsetKm)) {
      faceDirection(scale(offsetKm, 1 / distance), well.body.north);
      return seatedOnGround(well.body, offsetKm);
    }
    if (distance > LOW_START_SHARE_OF_RADIUS * well.body.radiusKm) return circularOrbit(well, offsetKm, orbitalPlanePole(wells, well.body.name, host.system.place, ms));
    return { holder: well.body.name, positionKm: offsetKm, velocityKmS: groundVelocityKmS(well.body, offsetKm, ms) };
  }

  function padStart(wells, startWell, ms) {
    const earth = wells.get(LAUNCH_PAD.world);
    if (!earth || ![earth, wells.get(earth.parent)].includes(startWell)) return null;
    const { latitude, longitude } = LAUNCH_PAD;
    const up = fromBodyLocal(earth.body, [Math.cos(latitude) * Math.cos(longitude), Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude)]);
    faceDirection(up, earth.body.north);
    setRotatingWith(LAUNCH_PAD.world);
    showStatus(`Standing on ${LAUNCH_PAD.name}: gravity is real now. ${ROCKET_VIEW_NEWS[touchScreen.matches ? 'chaseByTouch' : 'chase']}${rulesNews()}`);
    return rocketStart(earth, up, ms, wells);
  }

  function liftOff(well, ms, seconds) {
    const offsetKm = fromBodyLocal(well.body, rocket.state.landedKm);
    const up = normalize(offsetKm);
    if (seconds <= 0 || dot(rocket.push, up) <= pullKmS2(well, Math.hypot(...offsetKm))) return;
    if (!rocket.liftedOff) {
      const { paid, news } = career.payForLaunch(rocket.partsBuilt);
      if (news) showStatus(news, 6);
      if (!paid) {
        rocket.enginesOn = false;
        return;
      }
    }
    rocket.liftedOff = true;
    leaveGround(well.body, ms, scale(rocket.push, seconds));
  }

  function leaveGround(body, ms, kickKmS) {
    const offsetKm = fromBodyLocal(body, rocket.state.landedKm);
    const { velocityMS, spin } = rocket.settling ?? startingStill();
    rocket.state = { holder: body.name, positionKm: offsetKm, velocityKmS: add(add(groundVelocityKmS(body, offsetKm, ms), scale(fromBodyLocal(body, velocityMS), 0.001)), kickKmS) };
    rocket.spin = fromBodyLocal(body, spin);
    rocket.settling = null;
    rocket.leftGroundMs = ms;
    setRotatingWith(null);
  }

  const leansOver = (body) => dot(host.game.ship.forward, normalize(fromBodyLocal(body, rocket.state.landedKm))) < TIPPED_OVER_UPRIGHTNESS;

  const settlingFrom = (motion) => ({ ...motion, patch: null, hardestHitMS: 0, alreadyOver: leansOver(bodyNamed(rocket.state.holder)) });

  function settleOnGround(well, seconds) {
    if (seconds <= 0) return false;
    const { body } = well;
    const offsetKm = fromBodyLocal(body, rocket.state.landedKm);
    const pullMS2 = 1000 * pullKmS2(well, Math.hypot(...offsetKm));
    if (!rocket.settling) {
      if (!rocket.firing || !slides(scale(rocket.push, 1000), pullMS2, normalize(offsetKm))) return false;
      rocket.settling = settlingFrom(startingStill());
    }
    if (capRate(FASTEST_BURN_RATE)) showStatus(`Time slowed to ${FASTEST_BURN_RATE}× while the rocket settles.`);
    const { ship } = host.game;
    const { kg, momentsKgM2, solid } = rigidRocket(rocket.vehicle, rocket.bottomM);
    rocket.corners ??= cornersOf(solid);
    const local = (vector) => toBodyLocal(body, vector);
    const centreKm = add(rocket.state.landedKm, local(centreOffsetKm(solid, ship)));
    const surfaceKmAt = (pointKm) => lowestDistanceKm(body, fromBodyLocal(body, pointKm)) - EYE_HEIGHT_METRES / 1000;
    const patch = rocket.settling.patch && patchReaches(rocket.settling.patch, centreKm) ? rocket.settling.patch : groundPatch(centreKm, solid.reachM, surfaceKmAt);
    const start = { ...rocket.settling, basis: { forward: local(ship.forward), right: local(ship.right), up: local(ship.up) }, centreM: scale(subtract(centreKm, patch.originKm), 1000) };
    const moved = movedOnGround(start, { patch, corners: rocket.corners, centreInModelM: solid.centreM, reachM: solid.reachM, kg, momentsKgM2 }, { pushMS2: scale(local(rocket.push), 1000), pullMS2 }, seconds);
    const { velocityMS, spin, stillSeconds, lastTouches, resisted, alreadyOver } = moved;
    host.game.ship = orthonormal(fromBodyLocal(body, moved.basis.forward), fromBodyLocal(body, moved.basis.up));
    rocket.state = { ...rocket.state, landedKm: subtract(add(patch.originKm, scale(moved.centreM, 0.001)), local(centreOffsetKm(solid, host.game.ship))) };
    const over = leansOver(body);
    const hardestHitMS = over ? Math.max(rocket.settling.hardestHitMS, moved.hitMS) : 0;
    rocket.settling = { velocityMS, spin, stillSeconds, lastTouches, resisted, patch, alreadyOver, hardestHitMS };
    const stillFalling = Math.hypot(...spin) * solid.reachM > hardestHitMS / 2;
    if (over && !alreadyOver && (moved.atRest || !stillFalling)) {
      tellOfFall(hardestHitMS);
      splash(well, { offsetKm: fromBodyLocal(body, centreKm), kg, speedMS: hardestHitMS * FALLING_ROD_SPEED_SHARE, ms: host.solarBodiesPlacedMs });
    }
    if (moved.atRest) rocket.settling = null;
    return moved.leftGround;
  }

  function splash(well, { offsetKm, kg, speedMS, ms }) {
    const { body } = well;
    if (!overWater(body, offsetKm)) return;
    const distanceKm = Math.hypot(...offsetKm);
    const surfaceKm = lowestDistanceKm(body, offsetKm) - EYE_HEIGHT_METRES / 1000;
    const made = splashOf({ body, localKm: toBodyLocal(body, scale(offsetKm, surfaceKm / distanceKm)), kg, speedMS, gravityMS2: (1000 * well.gm) / distanceKm ** 2, ms });
    if (made) rocket.splashes = [...rocket.splashes.filter((other) => stillSplashing(other, ms)), made];
  }

  function tellOfFall(hitMS) {
    rocket.settling.alreadyOver = true;
    const survived = cheats.indestructible || hitMS / 1000 <= SAFE_LANDING_KM_S.bare;
    showStatus(`The rocket tipped over${hitMS > BUMP_WORTH_SAYING_M_S ? ` and hit the ground at ${Math.round(hitMS)} m/s` : ''}.${survived ? '' : ' A real ship would not survive that.'} A wider base would keep it standing.`, 8);
  }

  function landingMotion(body, throughGroundKmS) {
    const speedMS = 1000 * Math.hypot(...throughGroundKmS);
    const kept = Math.min(1, FASTEST_KEPT_ON_LANDING_M_S / Math.max(speedMS, Math.hypot(...rocket.spin) * rocket.lengthM));
    return { ...startingStill(), velocityMS: toBodyLocal(body, scale(throughGroundKmS, 1000 * kept)), spin: toBodyLocal(body, scale(rocket.spin, kept)) };
  }

  function touchDown(well, ms) {
    const { positionKm, velocityKmS } = rocket.state;
    const offsetKm = scale(positionKm, restingDistanceKm(well.body, positionKm) / Math.hypot(...positionKm));
    const throughGroundKmS = subtract(velocityKmS, groundVelocityKmS(well.body, offsetKm, ms));
    const hitKmS = Math.hypot(...throughGroundKmS);
    rocket.state = { holder: well.body.name, landedKm: toBodyLocal(well.body, offsetKm), beforeGroundMap: groundMapPending(well.body) };
    rocket.settling = settlingFrom(landingMotion(well.body, throughGroundKmS));
    splash(well, { offsetKm, kg: massKg(rocket.vehicle), speedMS: 1000 * hitKmS, ms });
    if (well.body.kind !== 'star') setRotatingWith(well.body.name);
    const name = spokenName(well.body);
    const safe = safeLanding();
    const survived = cheats.indestructible || hitKmS <= safe.kmS;
    if (survived && ms - rocket.leftGroundMs < HOP_SECONDS * 1000) return;
    career.landed({ holder: well.body.name, survived });
    showStatus(survived ? `Touched down on ${name} at ${Math.round(hitKmS * 1000)} m/s.` : `Hit ${name} at ${formatRocketSpeed(hitKmS)}. A real ship would not survive that: ${safe.what} can take about ${Math.round(safe.kmS * 1000)} m/s.`, 6);
  }

  function flyRocket(bodiesBefore, framedFromSunKm) {
    const ms = host.solarBodiesPlacedMs;
    const { star, wells } = gravityWells(host.solarBodies);
    const felt = feltWells(wells);
    const stateBefore = rocket.state;
    const fresh = !flownToHere() || !wells.has(rocket.state.holder);
    if (fresh) {
      if (rocket.plan) endPlan();
      rocket.transferSearch = null;
      const firstStart = !rocket.state;
      if (firstStart) rebuildRocket(rocketDesign);
      else arriveByWarp();
      if (rocket.system !== host.system) {
        rocket.dropped = [];
        rocket.splashes = [];
      }
      const well = wellAround(wells, star, framedFromSunKm);
      const onPad = firstStart && padStart(wells, well, ms);
      rocket.state = onPad || rocketStart(well, subtract(framedFromSunKm, well.body.fromSunKm), ms, wells);
      if (firstStart) {
        rocket.fromPad = Boolean(onPad);
        const refillNews = career.newFlight(rocket.fromPad);
        if (refillNews) showStatus(refillNews, 8);
      }
      if (rocket.view === 'orbit') rocket.away = awayAboveOrbit() ?? rocket.away;
      rocket.launch = { state: rocket.state, ship: host.game.ship };
    } else if (rocket.state.landedKm) {
      const { body } = wells.get(rocket.state.holder);
      if (rocket.state.beforeGroundMap && !groundMapPending(body)) {
        rocket.state = seatedOnGround(body, fromBodyLocal(body, rocket.state.landedKm));
        if (rocket.settling) rocket.settling.patch = null;
      }
      const well = felt.get(rocket.state.holder);
      const seconds = (ms - rocket.ms) / 1000;
      if (settleOnGround(well, seconds)) leaveGround(body, ms, [0, 0, 0]);
      else liftOff(well, ms, seconds);
    } else {
      const heatBefore = rocket.heat;
      const craft = rocketCraft();
      const flight = flown(rocket.state, { wells: felt, before: bodiesBefore ?? host.solarBodies, now: host.solarBodies, fromMs: rocket.ms, toMs: ms, pushKmS2: rocket.push, placeAt: host.system.place, groundKm: restingDistanceKm, drag: { airOf: rocketAir, craft, throughAir: cheats.noHeat ? null : heatThroughAir(craft) } });
      rocket.state = flight.state;
      if (rocket.heat === heatBefore) rocket.heat = cooled(rocket.heat, (ms - rocket.ms) / 1000);
      warnOfHeat();
      if (flight.landed) touchDown(wells.get(flight.state.holder), flight.ms);
    }
    if (rocket.dropped.length) {
      const stagesBefore = rocket.dropped;
      stepDroppedStages(felt, fresh ? host.system.place(rocket.ms) : bodiesBefore, ms);
      if (!fresh) bumpStages(stateBefore, stagesBefore, (ms - rocket.ms) / 1000);
    }
    if (!fresh) watchParachute(wells.get(rocket.state.holder).body);
    rocket.stepSeconds = fresh ? 0 : (ms - rocket.ms) / 1000;
    if (rocket.firing && rocket.stepSeconds > 0 && !cheats.unlimitedFuel) burn(rocket.vehicle, rocket.stepSeconds, rocket.firing);
    if (rocket.jets && rocket.stepSeconds > 0 && !cheats.unlimitedFuel) useRcs(rocket.vehicle, (DRACOS_THRUST_N / (DRACO.ispS * STANDARD_GRAVITY)) * rocket.stepSeconds);
    if (agencyRules().boilOff && rocket.stepSeconds > 0 && leftGround()) boilOff(rocket.vehicle, rocket.stepSeconds);
    rocket.ms = ms;
    rocket.system = host.system;
    const well = wells.get(rocket.state.holder);
    const offsetKm = rocket.state.landedKm ? fromBodyLocal(well.body, rocket.state.landedKm) : rocket.state.positionKm;
    rocket.path = rocket.state.landedKm ? null : rocketForecast(wells, ms);
    rocket.target = rocketTarget(wells);
    if (rocket.transferSearch) workOnTransfer();
    if (rocket.plan) followPlan(wells, ms);
    rocket.place = { body: well.body, offsetKm };
    career.observe({ holder: well.body.name, altitudeKm: Math.hypot(...offsetKm) - well.body.radiusKm, orbiting: !rocket.state.landedKm && orbitClears(well) });
    const air = rocketAir(well.body);
    rocket.seaLevels = seaLevelsOfPressure(air, offsetKm);
    if (!rocket.state.landedKm && insideAir(air, offsetKm) && capRate(FASTEST_BURN_RATE)) showStatus(`Time slowed to ${FASTEST_BURN_RATE}× inside ${well.body.name}'s air.`);
    const fromSunKm = add(well.body.fromSunKm, offsetKm);
    stepPower(rocket.power, rocket.vehicle, { ms, seconds: rocket.stepSeconds, sunlight: sunlightAt(fromSunKm), wheelW: rocket.attitude.wheelW });
    return fromSunKm;
  }

  function orbitClears({ body, gm, reachKm }) {
    const { lowest, highest } = rangeOf(rocket.state, gm);
    return lowest > Math.max(airTopKm(body), body.radiusKm) && highest < reachKm;
  }

  function sunlightAt(fromSunKm) {
    const star = host.solarBodies.find(({ kind }) => kind === 'star');
    const towardSunKm = subtract(star.fromSunKm, fromSunKm);
    const sunward = normalize(towardSunKm);
    const { forward, up } = host.game.ship;
    return {
      sunInModel: [dot(sunward, up), dot(sunward, cross(forward, up)), dot(sunward, forward)],
      sunlitShare: sunShareVisible(host.solarBodies.map((other) => ({ body: other, offsetKm: subtract(other.fromSunKm, fromSunKm) })), ROCKET_NAME),
      sunDistanceKm: Math.hypot(...towardSunKm),
    };
  }

  function rcsReading() {
    if (!carriesRcs(rocket.vehicle)) return '';
    return cheats.unlimitedFuel ? 'unlimited' : `${Math.round(rcsLeftKg(rocket.vehicle)).toLocaleString('en-US')} kg`;
  }

  function powerReading() {
    if (!carriesPower(rocket.vehicle) && !rocket.power.drawnW) return '';
    const { generatedW, drawnW, storedWh } = rocket.power;
    const capacityWh = batteryWattHours(rocket.vehicle);
    const net = `${generatedW - drawnW >= 0 ? '+' : '−'}${formatWatts(Math.abs(generatedW - drawnW))}`;
    return capacityWh ? `${Math.round((100 * storedWh) / capacityWh)}% · ${net}` : net;
  }

  const formatWatts = (watts) => (watts < 1000 ? `${watts < 10 ? watts.toFixed(1) : Math.round(watts)} W` : `${(watts / 1000).toFixed(watts < 10000 ? 2 : 1)} kW`);

  const heatThroughAir = (craft) => (state, air, seconds) => {
    const throughAirKmS = airVelocityKmS(air, state);
    const speedKmS = Math.hypot(...throughAirKmS);
    if (!speedKmS) return;
    rocket.heat = heated(rocket.heat, { kgPerM3: densityAt(air, state.positionKm), speedMS: speedKmS * 1000, heading: scale(throughAirKmS, 1 / speedKmS), craft }, seconds);
  };

  const formatHeating = (wPerM2) => `${Math.round(wPerM2 / W_PER_M2_PER_W_PER_CM2).toLocaleString('en')} W/cm²`;
  const formatCelsius = (kelvin) => `${Math.round(kelvin - KELVIN_AT_0_C).toLocaleString('en')} °C`;

  function warnOfHeat() {
    const { failed, wPerM2, leading } = rocket.heat;
    if (!failed || rocket.warnedHeat) return;
    rocket.warnedHeat = true;
    if (failed === 'shield') showStatus(`The heat shield failed: the air heated it with ${formatHeating(wPerM2)}, more than PICA has been tested to (${formatHeating(SHIELD_TESTED_W_PER_M2)}). A real ship would not survive that.`, 8);
    else showStatus(`Burned up: with its ${leading} into the air, the rocket's aluminium skin passed ${formatCelsius(SKIN_MELTS_K)} and melted. A real ship would not survive that; a heat shield facing the air would have saved it.`, 8);
  }

  function heatNotice() {
    const { wPerM2, shielded, skinK } = rocket.heat;
    if (wPerM2 < HEATING_SHOWN_W_PER_M2) return '';
    return shielded ? `Heat shield taking ${formatHeating(wPerM2)}` : `Skin at ${formatCelsius(skinK)}`;
  }

  function burnNotice() {
    const { plan } = rocket;
    if (!plan) return '';
    return plan.ms > rocket.ms ? `Burn in ${formatWait(plan.ms - rocket.ms)}` : 'Burn now';
  }

  function relaunch(news = 'Relaunched: the whole rocket again, tanks full, back where it started.') {
    if (!rocketAboard() || !rocket.launch) return;
    if (rocket.plan) endPlan();
    idleEngines();
    rebuildRocket(rocketDesign);
    const refillNews = career.newFlight(rocket.fromPad);
    rocket.dropped = [];
    rocket.splashes = [];
    rocket.warnedDry = false;
    rocket.state = rocket.launch.state;
    host.game.ship = rocket.launch.ship;
    rocket.spin = [0, 0, 0];
    const { holder, landedKm } = rocket.state;
    if (landedKm) {
      faceDirection(fromBodyLocal(bodyNamed(holder), landedKm), bodyNamed(holder).north);
      setRotatingWith(holder);
    }
    showStatus([news, refillNews].filter(Boolean).join(' '), refillNews ? 8 : undefined);
  }

  function offsetOf(state) {
    return state.landedKm ? fromBodyLocal(bodyNamed(state.holder), state.landedKm) : state.positionKm;
  }

  function stepDroppedStages(wells, bodiesBefore, ms) {
    const solidGroundKm = (body, offsetKm) => lowestDistanceKm(body, offsetKm) - EYE_HEIGHT_METRES / 1000;
    const flight = { wells, before: bodiesBefore ?? host.solarBodies, now: host.solarBodies, fromMs: rocket.ms, toMs: ms, placeAt: host.system.place, solidGroundKm, airOf: cheats.noDrag ? () => null : rocketAir };
    rocket.dropped = rocket.dropped.map((stage) => stepDropped(stage, { ...flight, near: nearRocket(stage) }));
    for (const { landedMs, state, kg } of rocket.dropped) {
      if (landedMs === null) continue;
      const well = wells.get(state.holder);
      const speedMS = 1000 * Math.hypot(...subtract(state.velocityKmS, groundVelocityKmS(well.body, state.positionKm, landedMs)));
      splash(well, { offsetKm: state.positionKm, kg, speedMS, ms: landedMs });
    }
    rocket.dropped = rocket.dropped.filter(({ landedMs }) => landedMs === null);
  }

  const nearRocket = ({ state }) => state.holder === rocket.state.holder && Math.hypot(...subtract(state.positionKm, offsetOf(rocket.state))) < SOLID_WITHIN_KM;

  function rocketAsBody(stateBefore) {
    const { state, spin } = rocket;
    const { ship } = host.game;
    const body = bodyNamed(state.holder);
    const { kg, momentsKgM2, solid } = rigidRocket(rocket.vehicle, rocket.bottomM);
    const centreKm = centreOffsetKm(solid, ship);
    const nowKm = add(offsetOf(state), centreKm);
    const velocityKmS = state.velocityKmS ?? cross(scale(body.north, spinRadiansPerSecond(body)), nowKm);
    return { solid, basis: ship, kg, momentsKgM2, spin, fixed: Boolean(state.landedKm), beforeKm: add(offsetOf(stateBefore), centreKm), nowKm, velocityKmS };
  }

  function bumpStages(stateBefore, stagesBefore, seconds) {
    const { holder } = rocket.state;
    const before = new Map(stagesBefore.map(({ solid, state }) => [solid, state]));
    const near = rocket.dropped.filter((stage) => nearRocket(stage) && before.get(stage.solid).holder === holder);
    if (!near.length || stateBefore.holder !== holder) return;
    const solids = [rocketAsBody(stateBefore), ...near.map((stage) => ({ ...stage, beforeKm: before.get(stage.solid).positionKm, nowKm: stage.state.positionKm, velocityKmS: stage.state.velocityKmS }))];
    const [{ nowKm: aroundKm, velocityKmS: withKmS }] = solids;
    const metres = (vectorKm, fromKm) => scale(subtract(vectorKm, fromKm), 1000);
    const bumped = collide(solids.map((solid) => ({ ...solid, startM: metres(solid.beforeKm, aroundKm), endM: metres(solid.nowKm, aroundKm), velocityMS: metres(solid.velocityKmS, withKmS) })), seconds);
    if (!bumped) return;
    const [rocketMoved, ...stagesMoved] = bumped.moved;
    const carried = (state, { shiftM, kickMS }) => ({ ...state, positionKm: add(state.positionKm, scale(shiftM, 0.001)), velocityKmS: add(state.velocityKmS, scale(kickMS, 0.001)) });
    if (rocket.state.positionKm) {
      rocket.state = carried(rocket.state, rocketMoved);
      rocket.spin = add(rocket.spin, rocketMoved.spinKick);
    }
    const moves = new Map(near.map((stage, k) => [stage, stagesMoved[k]]));
    rocket.dropped = rocket.dropped.map((stage) => (moves.has(stage) ? { ...stage, state: carried(stage.state, moves.get(stage)), spin: add(stage.spin, moves.get(stage).spinKick) } : stage));
    tellOfBump(Math.max(0, ...bumped.hits.filter(({ between }) => between.includes(0)).map(({ closingMS }) => closingMS)));
  }

  function tellOfBump(speedMS) {
    if (speedMS < BUMP_WORTH_SAYING_M_S) return;
    const survived = cheats.indestructible || speedMS / 1000 <= SAFE_LANDING_KM_S.bare;
    showStatus(`${survived ? 'Bumped' : 'Hit'} a dropped stage at ${formatRocketSpeed(speedMS / 1000)}.${survived ? '' : ' A real ship would not survive that.'}`, 6);
  }

  const systemEdgeKm = () => SYSTEM_REACH_PC * KM_PER_PC;

  function rocketInView() {
    if (!rocketOutside() || !rocket.shipFromSunKm) return [];
    const here = rocket.shipFromSunKm;
    const eyeFromSunKm = subtract(here, rocket.shipFromEyeKm);
    const star = host.solarBodies.find(({ kind }) => kind === 'star');
    const craftBody = (name, model, fromSunKm, state, basis) => ({
      name,
      kind: 'craft',
      model,
      radiusKm: modelNamed(model).radiusMetres / 1000,
      parent: state.holder,
      landed: Boolean(state.landedKm),
      fromSunKm,
      north: basis.forward,
      meridian: basis.up,
      sunward: normalize(subtract(star.fromSunKm, fromSunKm)),
      sunlitShare: sunShareVisible(host.solarBodies.map((other) => ({ body: other, offsetKm: subtract(other.fromSunKm, fromSunKm) })), name),
    });
    const body = craftBody(ROCKET_NAME, rocket.model, here, rocket.state, host.game.ship);
    body.exhaust = rocketExhaust(body);
    body.glow = rocketGlow(body);
    const dropped = rocket.dropped.map((stage, k) => {
      const fromSunKm = add(bodyNamed(stage.state.holder).fromSunKm, originKm(stage));
      return { body: craftBody(`${DROPPED_NAME} ${k + 1}`, stage.model, fromSunKm, stage.state, stage.basis), offsetKm: subtract(fromSunKm, eyeFromSunKm) };
    });
    const { byRocket, elsewhere } = spraysInView(eyeFromSunKm, star);
    return [{ body, offsetKm: rocket.shipFromEyeKm, sprays: byRocket }, ...canopyInView(here, craftBody), ...dropped, ...elsewhere];
  }

  function spraysInView(eyeFromSunKm, star) {
    const byRocket = [];
    const elsewhere = [];
    for (const made of rocket.splashes.filter((splash) => stillSplashing(splash, rocket.ms) && sprayFlying(splash, rocket.ms))) {
      const holder = bodyNamed(made.holder);
      const fromCentreKm = fromBodyLocal(holder, made.localKm);
      const fromSunKm = add(holder.fromSunKm, fromCentreKm);
      const offsetKm = subtract(fromSunKm, eyeFromSunKm);
      const spray = sprayOf(made, { offsetKm, up: normalize(fromCentreKm), ms: rocket.ms });
      const reachKm = sprayReachM(made) / 1000;
      if (Math.hypot(...subtract(offsetKm, rocket.shipFromEyeKm)) < reachKm) byRocket.push(spray);
      else elsewhere.push({ body: { name: SPLASH_NAME, kind: 'craft', model: null, radiusKm: reachKm, parent: made.holder, landed: true, fromSunKm, north: holder.north, meridian: holder.meridian, sunward: normalize(subtract(star.fromSunKm, fromSunKm)), sunlitShare: 1 }, offsetKm, sprays: [spray] });
    }
    return { byRocket, elsewhere };
  }

  function canopyInView(here, craftBody) {
    if (rocket.chute.state !== 'open' || rocket.state.landedKm) return [];
    const trail = rocket.trail ?? host.game.ship.forward;
    const basis = orthonormal(trail, Math.abs(dot(trail, host.game.ship.up)) < 0.95 ? host.game.ship.up : host.game.ship.right);
    const attachKm = scale(host.game.ship.forward, canopyTopZ(rocket.parachutes, rocket.bottomM) / 1000);
    const model = canopyModel(canopies(), Math.max(1, Math.ceil(canopyShare() * CANOPY_STEPS)));
    return [{ body: craftBody(CANOPY_NAME, model, add(here, attachKm), rocket.state, basis), offsetKm: add(rocket.shipFromEyeKm, attachKm) }];
  }

  function rocketGlow(body) {
    if (rocket.state.landedKm) return null;
    const throughAirKmS = airVelocityKmS(rocketAir(bodyNamed(rocket.state.holder)), rocket.state);
    const speedKmS = Math.hypot(...throughAirKmS);
    if (!speedKmS) return null;
    const axes = [body.meridian, cross(body.north, body.meridian), body.north];
    const upstreamInModel = axes.map((axis) => dot(axis, throughAirKmS) / speedKmS);
    return glowOf({ heat: rocket.heat, upstreamInModel, shape: { bottomZ: -FEET_BELOW_ORIGIN_M, topZ: rocket.lengthM - FEET_BELOW_ORIGIN_M, coreRadiusM: rocket.coreRadiusM } });
  }

  function rocketExhaust(body) {
    if (!rocket.firing && !rocket.jets) return null;
    const axes = [body.meridian, cross(body.north, body.meridian), body.north];
    const inModel = (vector) => axes.map((axis) => dot(axis, vector));
    const holder = bodyNamed(rocket.state.holder);
    const offsetKm = offsetOf(rocket.state);
    const distanceKm = Math.hypot(...offsetKm);
    const nearGround = holder.kind !== 'craft' && distanceKm - holder.radiusKm < EXHAUST_GROUND_CHECK_METRES / 1000 + GROUND_CHECK_KM;
    const groundMetres = nearGround ? (distanceKm - lowestDistanceKm(holder, offsetKm)) * 1000 + EYE_HEIGHT_METRES : Infinity;
    const touching = groundMetres < EXHAUST_GROUND_CHECK_METRES;
    return exhaustOf({
      pushInModel: inModel(add(scale(host.game.ship.forward, rocket.firing), rocket.jets ?? [0, 0, 0])),
      groundUpInModel: touching ? inModel(normalize(offsetKm)) : null,
      groundMetres,
      nozzles: rocket.firing ? nozzlesOf(firingEngines(rocket.vehicle), rocket.bottomM) : [],
      pods: rocket.pods,
    });
  }

  function pathFramingKm() {
    const { state, path } = rocket;
    const nearestKm = OUTSIDE_VIEW_NEAREST_RADII * bodyNamed(state.holder).radiusKm;
    const farthestKm = path ? Math.max(...path.segments[0].pointsKm.map((pointKm) => Math.hypot(...subtract(pointKm, state.positionKm)))) : 0;
    return Math.min(Math.max(OUTSIDE_VIEW_PATH_SHARE * farthestKm, nearestKm), OUTSIDE_VIEW_SYSTEM_SHARE * systemEdgeKm());
  }

  const chaseViewKm = () => Math.max(CHASE_VIEW_KM, (CHASE_VIEW_LENGTHS * rocket.lengthM) / 1000);
  const rocketMiddleKm = () => (rocket.lengthM / 2 - FEET_BELOW_ORIGIN_M) / 1000;

  function awayAboveOrbit() {
    const { positionKm, velocityKmS } = rocket.state;
    if (!velocityKmS) return null;
    const momentum = cross(positionKm, velocityKmS);
    if (!Math.hypot(...momentum)) return null;
    return add(scale(normalize(momentum), Math.cos(OUTSIDE_VIEW_TILT_RADIANS)), scale(normalize(positionKm), Math.sin(OUTSIDE_VIEW_TILT_RADIANS)));
  }

  function awayBehindRocket() {
    const level = (direction) => subtract(direction, scale(rocket.outward, dot(direction, rocket.outward)));
    const behind = level(scale(host.game.ship.forward, -1));
    const across = Math.hypot(...behind) > LEVEL_ENOUGH ? behind : level(cross(host.game.ship.up, host.game.ship.forward));
    return add(scale(normalize(across), Math.cos(CHASE_VIEW_RISE_RADIANS)), scale(rocket.outward, Math.sin(CHASE_VIEW_RISE_RADIANS)));
  }

  const placeFrom = (shipFromSunKm) => (name) => (name ? bodyNamed(name)?.fromSunKm ?? shipFromSunKm : shipFromSunKm);

  function orbitZoomRangeKm(name) {
    const body = name && bodyNamed(name);
    return [body ? CLOSEST_VIEW_RADII * longestRadiusKm(body) : chaseViewKm(), OUTSIDE_VIEW_SYSTEM_SHARE * systemEdgeKm()];
  }

  const selectedWorld = () => {
    const subject = host.selection?.destination?.subject;
    const name = subject?.body?.name ?? (subject?.star?.sun ? 'Sun' : subject?.star?.host);
    return name && bodyNamed(name)?.name;
  };

  function centreOnNewSelection(placeOf) {
    if (host.selection === centredFor) return;
    centredFor = host.selection;
    const world = selectedWorld();
    if (world || !host.selection) orbitView.centreOn(world, performance.now(), placeOf, orbitZoomRangeKm);
  }

  function openOrbitView() {
    centredFor = host.selection;
    const world = selectedWorld();
    orbitView.open(world === rocket.state.holder ? world : null, pathFramingKm());
  }

  function rocketEyeFromSunKm(shipFromSunKm) {
    if (rocket.view === 'orbit') {
      const placeOf = placeFrom(shipFromSunKm);
      centreOnNewSelection(placeOf);
      return orbitView.eyeKm(rocket.away, performance.now(), placeOf);
    }
    const aimedAt = add(shipFromSunKm, scale(host.game.ship.forward, rocketMiddleKm()));
    return add(aimedAt, scale(rocket.away, chaseViewKm() * rocket.zoom));
  }

  function rocketCameraPole() {
    const { state } = rocket;
    if (!state || state.landedKm) return rocket.outward;
    const holder = bodyNamed(state.holder);
    return cameraPole(rocket.outward, state, Math.hypot(...state.positionKm) - holder.radiusKm, holder.north ?? [0, 0, 1]);
  }

  function zoomRocketCamera(factor) {
    if (rocket.view === 'orbit') {
      orbitView.zoom(factor, orbitZoomRangeKm);
      return;
    }
    rocket.zoom = Math.min(CAMERA_ZOOM_RANGE[1], Math.max(CAMERA_ZOOM_RANGE[0], rocket.zoom * factor));
  }

  function swingRocketCamera(across, down) {
    rocket.away = swungAround(rocket.away, rocketCameraPole(), across, down);
    aimView();
  }

  function backInsideRocket() {
    if (host.solarFrame) {
      const body = bodyNamed(host.solarFrame.holder) ?? host.solarFrame.body;
      const offsetKm = add(frameOffsetKm(body, host.solarFrame), rocket.shipFromEyeKm);
      host.solarFrame = { ...host.solarFrame, offsetKm, localKm: host.solarFrame.coRotating ? toBodyLocal(body, offsetKm) : null };
    }
    rocket.view = 'inside';
    rocketViewButton.setAttribute('aria-pressed', 'false');
    aimView();
    clearGuides();
  }

  function showRocketView(view) {
    rocket.away = view === 'chase' ? awayBehindRocket() : awayAboveOrbit() ?? rocket.away;
    rocket.zoom = 1;
    if (view === 'orbit') openOrbitView();
    rocket.view = view;
    rocketViewButton.setAttribute('aria-pressed', String(view === 'orbit'));
    aimView();
    clearGuides();
  }

  function nextRocketView() {
    if (!rocketAboard()) return;
    const view = NEXT_ROCKET_VIEW[rocket.view] ?? 'chase';
    showRocketView(view);
    showStatus(ROCKET_VIEW_NEWS[view === 'chase' && touchScreen.matches ? 'chaseByTouch' : view], 6);
  }

  function rocketTarget(wells) {
    const subject = host.selection?.destination?.subject;
    const name = subject?.kind === 'body' ? subject.body.name : null;
    return name && wells.get(name)?.parent ? name : null;
  }

  const latestBurnMs = (segments) => (['orbit', 'horizon'].includes(segments.at(-1).end) ? Infinity : segments.at(-1).toMs - 1000);
  const withPaths = (segments) => segments.map((segment) => (segment.pointsKm ? segment : { ...segment, ...segmentPath(segment, segment.groundKm) }));

  function airTopKm(body) {
    const air = rocketAir(body);
    return air ? air.radiusKm + air.topKm : 0;
  }

  function forecastFromAir(state, fromMs, met, options) {
    const legs = [];
    let current = state;
    let ms = fromMs;
    let currentMet = met;
    while (legs.length < MOST_PATH_LEGS) {
      const holder = options.wells.get(current.holder);
      const groundKm = Math.min(lowestDistanceKm(holder.body, current.positionKm), Math.hypot(...current.positionKm));
      const fall = fallThroughAir(current, { air: rocketAir(holder.body), gm: holder.gm, craft: rocketCraft(), groundKm });
      const toMs = ms + fall.seconds * 1000;
      legs.push({ holder: current.holder, fromMs: ms, toMs, start: current, finish: fall.state, end: fall.end, next: null, met: currentMet, gm: holder.gm, groundKm, wholeTurn: false, pointsKm: fall.pointsKm, marks: [] });
      if (fall.end !== 'out of air') break;
      const onward = forecastPath(fall.state, { ...options, fromMs: toMs });
      legs.push(...onward);
      const last = onward.at(-1);
      if (last.end !== 'air') break;
      current = { holder: last.holder, positionKm: last.finish.positionKm, velocityKmS: last.finish.velocityKmS };
      ms = last.toMs;
      currentMet = last.met;
    }
    return legs;
  }

  function throughAir(segments, options) {
    const last = segments.at(-1);
    if (last?.end !== 'air') return segments;
    return [...segments, ...forecastFromAir({ holder: last.holder, positionKm: last.finish.positionKm, velocityKmS: last.finish.velocityKmS }, last.toMs, last.met, options)];
  }

  function forecastOptions(wells) {
    if (rocket.motions?.system !== host.system || rocket.motions.count !== wells.size) {
      const { system } = host;
      rocket.motions = { system, count: wells.size, motions: createMotions(wells, system.placesKm ?? ((ms) => placesOf(system.place(ms)))) };
    }
    return { wells: feltWells(wells), motions: rocket.motions.motions, groundKm: (body) => body.radiusKm, airKm: airTopKm, edgeKm: systemEdgeKm() };
  }

  function keepBurnOnItsSpot(plan, forecast) {
    if (!plan.transfer || plan.started || forecast[0].end !== 'orbit') return;
    for (let k = 0; k < SPOT_REFINEMENTS; k++) plan.ms += secondsToSpot(stateOnPath(forecast, plan.ms).state, plan.transfer.spotKm) * 1000;
  }

  function rocketForecast(wells, ms) {
    const now = performance.now();
    const kept = rocket.path;
    const { plan } = rocket;
    const target = rocketTarget(wells);
    const inAir = insideAir(rocketAir(wells.get(rocket.state.holder).body), rocket.state.positionKm);
    const everyMs = rocket.push.some(Boolean) || inAir ? FORECAST_EVERY_MS.burning : FORECAST_EVERY_MS.coasting;
    const same = kept && kept.holder === rocket.state.holder && kept.system === host.system && kept.planVersion === plan?.version && kept.target === target;
    if (same && ms >= kept.fromMs && ms < kept.staleMs && now - kept.madeAt < everyMs) return kept;
    const options = forecastOptions(wells);
    const { motions } = options;
    const ahead = !inAir && Boolean(plan) && plan.ms > ms;
    const forecast = forecastPath(rocket.state, { ...options, fromMs: ms, atLeastMs: ahead ? plan.ms : ms });
    let segments = forecast;
    let planned = [];
    let burn = null;
    if (ahead) {
      plan.ms = Math.min(plan.ms, latestBurnMs(forecast));
      keepBurnOnItsSpot(plan, forecast);
      const node = stateOnPath(forecast, plan.ms);
      if (!plan.started) {
        plan.holder = node.holder;
        plan.kickKmS = burnKmS(node.state, plan.dvKmS);
        plan.targetKmS = add(node.state.velocityKmS, plan.kickKmS);
      }
      const afterKmS = plan.holder === node.holder ? plan.targetKmS : add(node.state.velocityKmS, plan.kickKmS);
      segments = cutAtBurn(forecast, node, plan.ms);
      planned = forecastPath({ holder: node.holder, positionKm: node.state.positionKm, velocityKmS: afterKmS }, { ...options, fromMs: plan.ms });
      burn = { index: node.index, pointKm: node.state.positionKm };
    }
    const approach = target && !inAir ? closestApproach([...segments, ...planned], target, motions) : null;
    const shown = inAir ? forecastFromAir(rocket.state, ms, null, options) : throughAir(segments, options);
    return { madeAt: now, holder: rocket.state.holder, system: host.system, fromMs: ms, staleMs: shown[0].toMs, planVersion: plan?.version, target, segments: withPaths(shown), planned: withPaths(throughAir(planned, options)), burn, approach };
  }

  let burnKeyStreak = 0;
  let burnPlansMade = 0;

  function burnSeconds(plan) {
    const { thrustN, flowKgS } = thrustOf(rocket.vehicle, rocket.seaLevels);
    if (!flowKgS) return 0;
    const exhaustKmS = thrustN / flowKgS / 1000;
    return (massKg(rocket.vehicle) * -Math.expm1(-Math.hypot(...plan.kickKmS) / exhaustKmS)) / flowKgS;
  }

  const burnWindowSeconds = (plan) => burnSeconds(plan) + BURN_WINDOW_PAD_SECONDS;

  const emptyPlan = (ms, holder) => ({ ms, dvKmS: [0, 0, 0], version: ++burnPlansMade, holder, kickKmS: [0, 0, 0], targetKmS: null, started: false, autopilot: false, transfer: null });

  function planBurn() {
    const first = rocket.path?.segments[0];
    if (!first) {
      showStatus('Take off first: a burn needs a path to sit on.');
      return false;
    }
    const lowest = secondsToApsis(rocket.state, first.gm, 'lowest');
    const quarter = rangeOf(rocket.state, first.gm).periodSeconds / 4;
    const pathSeconds = first.end === 'orbit' ? Infinity : (first.toMs - rocket.ms) / 2000;
    const seconds = Math.min(lowest ?? (Number.isFinite(quarter) ? quarter : FIRST_BURN_SECONDS), pathSeconds);
    rocket.plan = emptyPlan(rocket.ms + Math.max(1, seconds) * 1000, first.holder);
    return true;
  }

  const sayOfTransfer = (target, text) => (rocket.transferNews = { target, text });

  function startTransfer() {
    if (!rocketAboard() || !rocket.target) return;
    const { state, target, ms } = rocket;
    const holder = bodyNamed(state.holder);
    if (cheats.noGravity) {
      sayOfTransfer(target, 'No gravity, no transfer: with that cheat on, just point at it and burn.');
      return;
    }
    if (!rocket.path || insideAir(rocketAir(holder), state.positionKm)) {
      sayOfTransfer(target, 'Reach orbit first: a transfer starts there.');
      return;
    }
    const options = forecastOptions(gravityWells(host.solarBodies).wells);
    const segments = forecastPath(state, { ...options, fromMs: ms });
    rocket.transferSearch = { target, steps: planTransfer({ segments, target, fromMs: ms, ...options }) };
    rocket.transferNews = null;
  }

  function workOnTransfer() {
    const { target, steps } = rocket.transferSearch;
    const stopAt = performance.now() + TRANSFER_WORK_MS_PER_FRAME;
    let step = steps.next();
    while (!step.done && performance.now() < stopAt) step = steps.next();
    if (!step.done) return;
    rocket.transferSearch = null;
    if (rocket.state.landedKm) return;
    if (step.value.plan) takeTransfer(target, step.value.plan);
    else sayOfTransfer(target, transferProblem(step.value));
  }

  function transferProblem({ problem, holder, stop, arriveMs, passKm }) {
    const name = nameOfWell(bodyNamed(stop ?? holder));
    if (problem === 'no orbit') return `Your path runs into ${name}. Get into orbit first: a transfer starts there.`;
    if (problem === 'too late') return `Your path leaves ${name} too soon to fit a burn in. Try again after that.`;
    if (problem === 'already going') return `Your path already goes to ${name}: you get there in ${formatWait(arriveMs - rocket.ms)} and pass ${formatRocketDistance(passKm - bodyNamed(stop).radiusKm)} up.`;
    return `Found no single burn that takes you from here to ${name}.`;
  }

  function takeTransfer(target, { ms, dvKmS, holder, ...transfer }) {
    if (ms <= rocket.ms) {
      sayOfTransfer(target, 'Time ran past the burn while it was being worked out. Slow time down and try again.');
      return;
    }
    stopTimewarpToBurn();
    setBurnPointing(false);
    rocket.plan = { ...emptyPlan(ms, holder), dvKmS, transfer: { target, holder, ...transfer } };
    openBurnPanel();
  }

  const burnLeadMs = (plan) => plan.ms - (burnSeconds(plan) / 2 + BURN_LEAD_SECONDS[plan.autopilot ? 'autopilot' : 'byHand']) * 1000;

  function timewarpToBurn() {
    rocket.timewarpWaitsForTurn = false;
    const untilMs = burnLeadMs(rocket.plan);
    if (untilMs <= rocket.ms) return;
    runUntil(untilMs, TIMEWARP_TO_BURN_REAL_SECONDS, rocket.plan.autopilot ? 'Almost time to burn. The autopilot takes it from here.' : 'Almost time to burn. Time runs at normal speed again.');
    showStatus(`Running time to the burn, ${formatWait(rocket.plan.ms - rocket.ms)} away.`);
  }

  function stopTimewarpToBurn() {
    rocket.timewarpWaitsForTurn = false;
    if (runningToStop()) capRate(1);
  }

  function replanBurn() {
    stopTimewarpToBurn();
    rocket.plan.transfer = null;
    rocket.plan.version = ++burnPlansMade;
    rocket.plan.started = false;
  }

  function nudgeBurn(what, sign, streak) {
    const plan = rocket?.plan;
    if (!plan || !rocketAboard()) return;
    const growth = NUDGE_GROWTH ** streak;
    if (what === 'time') {
      const leg = rocket.path?.segments.at(-1);
      const periodSeconds = leg ? rangeOf(leg.start, leg.gm).periodSeconds : Infinity;
      const spanSeconds = Number.isFinite(periodSeconds) ? periodSeconds : Math.max(leg ? (leg.toMs - leg.fromMs) / 1000 : 0, FIRST_BURN_SECONDS);
      const stepSeconds = Math.min(spanSeconds * BURN_TIME_STEP_MOST_SHARE, Math.max(1, spanSeconds * BURN_TIME_STEP_SHARE * growth));
      plan.ms = Math.max(rocket.ms + 1000, plan.ms + sign * stepSeconds * 1000);
    } else {
      const axis = BURN_AXES.indexOf(what);
      const stepKmS = Math.min(BURN_DV_STEP_MOST_KMS, BURN_DV_STEP_KMS * growth);
      plan.dvKmS = plan.dvKmS.map((value, k) => (k === axis ? Math.round((value + sign * stepKmS) / BURN_DV_STEP_KMS) * BURN_DV_STEP_KMS : value));
    }
    replanBurn();
  }

  function burnAtApsis(kind) {
    const { plan, path } = rocket;
    const leg = path?.burn ? path.segments.at(-1) : null;
    const seconds = leg ? secondsToApsis(leg.finish, leg.gm, kind) : null;
    if (!(seconds >= 1)) {
      showStatus(kind === 'lowest' ? 'No lowest point ahead on this part of the path.' : 'No highest point: this part of the path never comes back.');
      return;
    }
    plan.ms += seconds * 1000;
    replanBurn();
  }

  function followPlan(wells, ms) {
    const { plan, state } = rocket;
    if (state.landedKm) {
      endPlan();
      return;
    }
    if (!plan.targetKmS) return;
    const left = plan.started && state.holder === plan.holder ? subtract(plan.targetKmS, coast(state, wells.get(plan.holder).gm, (plan.ms - ms) / 1000).velocityKmS) : plan.kickKmS;
    const leftKmS = Math.hypot(...left);
    rocket.burnLeftKmS = left;
    if (plan.started && (leftKmS < BURN_DONE_KMS || dot(left, plan.kickKmS) <= 0)) endPlan(`${leftKmS < BURN_CLOSE_ENOUGH_KMS ? 'Burn done.' : `Burn done, ${formatRocketSpeed(leftKmS)} off the plan.`}${plan.transfer ? ' Tap Transfer again on the way to correct your aim.' : ''}`);
    else if (!plan.started && (ms - plan.ms) / 1000 > burnWindowSeconds(plan)) endPlan('Missed the planned burn.');
  }

  function endPlan(news) {
    stopTimewarpToBurn();
    rocket.plan = null;
    rocket.burnLeftKmS = null;
    setBurnPointing(false);
    showBurnPanel(false);
    if (news) showStatus(news, 6);
  }

  function setBurnPointing(on) {
    if (rocket) rocket.pointing = on;
    if (rocket && on) rocket.aim = null;
    burnPointButton.setAttribute('aria-pressed', String(on));
  }

  function setAutopilot(on, news) {
    rocket.plan.autopilot = on;
    if (on) rocket.aim = null;
    burnAutopilotButton.setAttribute('aria-pressed', String(on));
    showStatus(news, 6);
  }

  const angleBetween = (a, b) => Math.acos(Math.min(1, Math.max(-1, dot(a, b))));

  function steerToBurn(seconds, thrusted, turned) {
    const { plan } = rocket;
    if ((thrusted || turned) && plan.autopilot) setAutopilot(false, 'Autopilot off: you have the controls.');
    if (turned && rocket.pointing) setBurnPointing(false);
    const left = rocket.burnLeftKmS;
    const leftKmS = left ? Math.hypot(...left) : 0;
    if (leftKmS && (plan.autopilot || rocket.pointing)) {
      const direction = scale(left, 1 / leftKmS);
      const angleOff = angleBetween(host.game.ship.forward, direction);
      const angleLeft = runningToStop() && angleOff < AUTOPILOT_ALIGNED_RADIANS ? angleOff : steerToward(direction);
      if (plan.autopilot) flyBurn(leftKmS, angleLeft);
    }
    if (!plan.started && rocket.push.some(Boolean) && Math.hypot(...plan.kickKmS) && Math.abs(rocket.ms - plan.ms) / 1000 < burnWindowSeconds(plan)) plan.started = true;
  }

  function flyBurn(leftKmS, angleLeft) {
    const { plan } = rocket;
    const startSeconds = (plan.ms - rocket.ms) / 1000 - burnSeconds(plan) / 2;
    if (startSeconds > 0) {
      if (!runningToStop() && capRateWithin(startSeconds, AUTOPILOT_LEAD_REAL_SECONDS, FASTEST_BURN_RATE)) showStatus('Autopilot slowed time for the burn.');
      return;
    }
    if (angleLeft > AUTOPILOT_ALIGNED_RADIANS) return;
    if (capRate(FASTEST_BURN_RATE)) {
      showStatus(`Time slowed to ${FASTEST_BURN_RATE}× while the engine fires.`);
      return;
    }
    const fullStepKmS = kmS2From(thrustOf(rocket.vehicle, rocket.seaLevels).thrustN) * Math.max(rocket.stepSeconds, Number.EPSILON);
    fire(fullStepKmS ? Math.min(1, leftKmS / fullStepKmS) : 1, null);
  }

  function showBurnPanel(open) {
    burnPanel.hidden = !open;
    burnButton.setAttribute('aria-pressed', String(open));
    if (open) refreshBurnPanel();
  }

  function toggleBurnPanel() {
    if (!rocketAboard()) return;
    setTray(false);
    if (!burnPanel.hidden) {
      showBurnPanel(false);
      return;
    }
    if (!rocket.plan && !planBurn()) return;
    openBurnPanel();
  }

  function openBurnPanel() {
    setTray(false);
    timePanel.hidden = true;
    timeButton.setAttribute('aria-pressed', 'false');
    showBurnPanel(true);
  }

  const writeText = (element, text) => element.textContent !== text && (element.textContent = text);
  const formatBurnSpeed = (kmS) => (kmS ? `${kmS > 0 ? '+' : '−'}${formatRocketSpeed(Math.abs(kmS))}` : '0 m/s');

  function approachNews(path) {
    if (!path?.target) return 'Select a planet or moon to see how close the path comes to it.';
    const { approach } = path;
    if (!approach) return '';
    const body = bodyNamed(path.target);
    const name = nameOfWell(body);
    const wait = formatWait(approach.ms - rocket.ms);
    const heightKm = approach.apartKm - body.radiusKm;
    if (heightKm <= 0) return `Hits ${name} in ${wait}.`;
    return `Closest to ${name}: ${formatRocketDistance(heightKm)} up, in ${wait}, passing at ${formatRocketSpeed(approach.speedKmS)}.`;
  }

  function transferNews({ transfer, ms, kickKmS }) {
    if (!transfer) return '';
    const { target, stop, holder, heightKm, arriveMs, passKm } = transfer;
    const [there, stopName] = [target, stop].map((name) => nameOfWell(bodyNamed(name)));
    const heading = target === stop ? `Transfer to ${there}` : `First ${stopName}, then plan again from there to reach ${there}`;
    const arrival = `You arrive ${host.formatSimDate(arriveMs)}, ${formatWait(arriveMs - ms)} after the burn, and pass ${formatRocketDistance(passKm - bodyNamed(stop).radiusKm)} up.`;
    const leftKmS = deltaVLeftKmS();
    const neededKmS = Math.hypot(...kickKmS);
    const short = !cheats.unlimitedFuel && neededKmS > leftKmS ? ` This rocket has only ${formatRocketSpeed(leftKmS)} left.` : '';
    return `${heading}. Burn at ${host.formatSimDate(ms)}, ${formatRocketDistance(heightKm)} above ${nameOfWell(bodyNamed(holder))}. ${arrival}${short}`;
  }

  function refreshBurnPanel() {
    const { plan } = rocket;
    if (!plan) return;
    const untilMs = plan.ms - rocket.ms;
    writeText(burnPanel.querySelector('[data-burn-value="time"]'), untilMs > 0 ? formatWait(untilMs) : 'now');
    BURN_AXES.forEach((axis, k) => writeText(burnPanel.querySelector(`[data-burn-value="${axis}"]`), formatBurnSpeed(plan.dvKmS[k])));
    const plannedKmS = Math.hypot(...plan.kickKmS);
    const total = plan.started ? `Left to burn: ${formatRocketSpeed(Math.hypot(...(rocket.burnLeftKmS ?? plan.kickKmS)))}` : plannedKmS ? `Total ${formatRocketSpeed(plannedKmS)}: ${formatWait(burnSeconds(plan) * 1000)} of engine.` : 'Add speed with + and − to shape the path after the burn.';
    writeText(burnPanel.querySelector('[data-burn-total]'), total);
    writeText(burnPanel.querySelector('[data-burn-transfer]'), transferNews(plan));
    writeText(burnPanel.querySelector('[data-burn-closest]'), approachNews(rocket.path));
    burnAutopilotButton.setAttribute('aria-pressed', String(plan.autopilot));
    burnTimewarpButton.disabled = plan.started || runningToStop() || rocket.timewarpWaitsForTurn || burnLeadMs(plan) <= rocket.ms;
  }

  function drawBurnMarker(context, width, height) {
    const left = rocket.burnLeftKmS;
    const leftKmS = left ? Math.hypot(...left) : 0;
    if (!leftKmS) return;
    const direction = scale(left, 1 / leftKmS);
    const label = `Burn ${formatRocketSpeed(leftKmS)}`;
    const spot = spotOnStage(direction);
    context.save();
    context.strokeStyle = `rgb(${BURN_RGB})`;
    context.fillStyle = `rgb(${BURN_RGB})`;
    context.font = SELECTION_FONT;
    context.lineWidth = 1.5;
    const bottom = aboveDock(height);
    if (!spot || spot.x < 0 || spot.x > width || spot.y < 0 || spot.y > bottom) drawEdgeArrow(context, { direction: edgeDirection(direction) }, width, height, label, bottom);
    else {
      context.beginPath();
      context.arc(spot.x, spot.y, BURN_MARKER_PX, 0, 2 * Math.PI);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        context.moveTo(spot.x + dx * BURN_MARKER_PX, spot.y + dy * BURN_MARKER_PX);
        context.lineTo(spot.x + dx * (BURN_MARKER_PX + 5), spot.y + dy * (BURN_MARKER_PX + 5));
      }
      context.stroke();
      context.textBaseline = 'middle';
      context.fillText(label, spot.x + BURN_MARKER_PX + 8, spot.y);
    }
    context.restore();
  }

  function headingOverGround() {
    const { state } = rocket;
    if (!state.velocityKmS) return null;
    const body = bodyNamed(state.holder);
    const altitudeKm = Math.hypot(...state.positionKm) - body.radiusKm;
    const surface = body.kind !== 'star' && altitudeKm < Math.max(airTopKm(body) - body.radiusKm, SURFACE_SPEED_BELOW_RADII * body.radiusKm);
    const velocityKmS = surface ? subtract(state.velocityKmS, cross(scale(body.north, spinRadiansPerSecond(body)), state.positionKm)) : state.velocityKmS;
    const speedKmS = Math.hypot(...velocityKmS);
    return speedKmS ? { direction: scale(velocityKmS, 1 / speedKmS), speedKmS, surface } : null;
  }

  function drawHeadingMarker(context, spot, label, crossed) {
    const r = HEADING_MARKER_PX;
    context.beginPath();
    context.arc(spot.x, spot.y, r, 0, 2 * Math.PI);
    for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0]]) {
      context.moveTo(spot.x + dx * r, spot.y + dy * r);
      context.lineTo(spot.x + dx * (r + 6), spot.y + dy * (r + 6));
    }
    if (crossed) {
      const d = r * 0.6;
      context.moveTo(spot.x - d, spot.y - d);
      context.lineTo(spot.x + d, spot.y + d);
      context.moveTo(spot.x + d, spot.y - d);
      context.lineTo(spot.x - d, spot.y + d);
    }
    context.stroke();
    if (!crossed) {
      context.beginPath();
      context.arc(spot.x, spot.y, 1.8, 0, 2 * Math.PI);
      context.fill();
    }
    context.fillText(label, spot.x + r + 10, spot.y);
  }

  function drawHeadingMarkers(context, width, height) {
    const heading = headingOverGround();
    if (!heading) return;
    const bottom = aboveDock(height);
    context.save();
    context.strokeStyle = `rgb(${HEADING_RGB})`;
    context.fillStyle = `rgb(${HEADING_RGB})`;
    context.font = SELECTION_FONT;
    context.lineWidth = 1.5;
    context.shadowColor = 'rgba(0, 0, 0, 0.9)';
    context.shadowBlur = 4;
    context.textBaseline = 'middle';
    const frame = heading.surface ? 'over the ground' : 'in orbit';
    for (const [sign, label, crossed] of [[1, `Prograde ${formatRocketSpeed(heading.speedKmS)} ${frame}`, false], [-1, 'Retrograde', true]]) {
      const spot = spotOnStage(scale(heading.direction, sign));
      if (spot && spot.x >= 0 && spot.x <= width && spot.y >= 0 && spot.y <= bottom) drawHeadingMarker(context, spot, label, crossed);
    }
    context.restore();
  }

  function formatWait(ms) {
    const seconds = ms / 1000;
    if (seconds < 90) return `${Math.max(1, Math.round(seconds))} s`;
    const hours = seconds / 3600;
    if (hours < 1) return `${Math.round(hours * 60)} min`;
    if (hours < 48) return `${Math.round(hours)} h`;
    const days = hours / 24;
    if (days < 730) return `${days < 10 ? days.toFixed(1) : Math.round(days)} days`;
    return `${Math.round(days / 365.25)} years`;
  }

  function pathMarkLabel(body, groundKm, { kind, distanceKm }, aside) {
    const over = aside ? ` over ${nameOfWell(body)}` : '';
    if (body.kind === 'star') return `${kind === 'lowest' ? 'Closest' : 'Farthest'} ${formatRocketDistance(distanceKm)}${aside ? ` from ${nameOfWell(body)}` : ''}`;
    return `${kind === 'lowest' ? 'Lowest' : 'Highest'} ${formatRocketDistance(Math.max(0, distanceKm - groundKm))}${over}`;
  }

  function segmentEndLabel({ end, holder, next, toMs }) {
    const wait = formatWait(toMs - rocket.ms);
    if (end === 'enters') return `Into ${nameOfWell(bodyNamed(next))}'s pull in ${wait}`;
    if (end === 'leaves') return `Out of ${nameOfWell(bodyNamed(holder))}'s pull in ${wait}`;
    if (end === 'ground') return `Hits ${nameOfWell(bodyNamed(holder))} in ${wait}`;
    if (end === 'air') return `Into ${nameOfWell(bodyNamed(holder))}'s air in ${wait}`;
    if (end === 'out of air') return `Out of ${nameOfWell(bodyNamed(holder))}'s air in ${wait}`;
    return null;
  }

  function drawRocketLine(context, width, height) {
    const scene = guideScene(width, height);
    if (!scene) return;
    const body = bodyNamed(rocket.state.holder);
    const up = normalize(subtract(rocket.shipFromEyeKm, scene.offsetOf(body.name)));
    const raisedKm = rocket.state.landedKm ? LANDER_MARK_RAISED_RADII * body.radiusKm : 0;
    const ships = rocket.view === 'orbit' ? [{ pointKm: add(rocket.shipFromEyeKm, scale(up, raisedKm)), label: 'Rocket', side: 'left', rgb: rocketPathColour(0) }] : [];
    if (!rocket.path) {
      drawRocketPath(context, { ...scene, lines: [], marks: ships });
      return;
    }
    const { segments, planned, burn, approach, target } = rocket.path;
    const takeoffGroundKm = segments[0]?.groundKm ?? body.radiusKm;
    const hiders = scene.bodies.map((seen) => (seen.name === body.name ? { ...seen, radiusKm: Math.min(seen.radiusKm, takeoffGroundKm) } : seen));
    const anchors = new Map([[rocket.state.holder, subtract(rocket.shipFromEyeKm, rocket.state.positionKm)]]);
    const legAnchors = [];
    const lines = [];
    const marks = [...ships];
    const drawLegs = (legs, plannedLegs) => legs.forEach((segment) => {
      const index = legAnchors.length;
      const anchorOf = (name) => anchors.get(name) ?? scene.offsetOf(name);
      const anchor = segment.met ? add(anchorOf(segment.met.parent), segment.met.offsetKm) : anchorOf(segment.holder);
      anchors.set(segment.holder, anchor);
      legAnchors.push(anchor);
      const rgb = rocketPathColour(index);
      const holder = bodyNamed(segment.holder);
      const fromEye = (pointKm) => add(anchor, pointKm);
      lines.push({ pointsKm: segment.pointsKm.map(fromEye), rgb, planned: plannedLegs });
      for (const mark of segment.marks) marks.push({ pointKm: fromEye(mark.pointKm), label: pathMarkLabel(holder, groundUnderKm(holder, mark.pointKm), mark, index > 0), rgb });
      if (segment.met) marks.push({ pointKm: anchor, label: `${holder.name} then`, rgb, hollow: true, side: 'left' });
      const label = segmentEndLabel(segment);
      if (label) marks.push({ pointKm: fromEye(segment.finish.positionKm), label, rgb });
    });
    drawLegs(segments, false);
    if (burn) marks.push({ pointKm: add(legAnchors[burn.index], burn.pointKm), label: rocket.plan && rocket.plan.ms > rocket.ms ? `Burn in ${formatWait(rocket.plan.ms - rocket.ms)}` : 'Burn now', rgb: BURN_RGB, hollow: true });
    drawLegs(planned, true);
    if (approach && approach.holder !== target) {
      const anchor = legAnchors[approach.index];
      const body = bodyNamed(target);
      const heightKm = approach.apartKm - body.radiusKm;
      const rgb = rocketPathColour(approach.index);
      marks.push({ pointKm: add(anchor, approach.pointKm), label: heightKm > 0 ? `Closest to ${nameOfWell(body)}: ${formatRocketDistance(heightKm)}` : `Hits ${nameOfWell(body)}`, rgb });
      marks.push({ pointKm: add(anchor, approach.targetKm), label: `${body.name} then`, rgb, hollow: true, side: 'left' });
    }
    drawRocketPath(context, { ...scene, bodies: hiders, lines, marks });
  }

  const nameOfWell = (body) => (body.kind === 'star' && body.name === 'Sun' ? 'the Sun' : spokenName(body));

  function formatRocketSpeed(kmS) {
    if (kmS < 1) return `${Math.round(kmS * 1000).toLocaleString('en')} m/s`;
    return `${kmS.toFixed(kmS < 100 ? 2 : 0)} km/s`;
  }

  function formatRocketDistance(km) {
    if (km < 1) return `${Math.round(km * 1000).toLocaleString('en')} m`;
    return km < ROCKET_AU_FROM_KM ? `${Math.round(km).toLocaleString('en')} km` : `${(km / KM_PER_AU).toFixed(2)} AU`;
  }

  function flightReadings(body, offsetKm, heading) {
    const name = nameOfWell(body);
    if (rocket.state.landedKm) return { altitude: `on ${name}`, speed: formatRocketSpeed(rocket.settling ? Math.hypot(...rocket.settling.velocityMS) / 1000 : 0), speedFrame: '' };
    const altitude = body.kind === 'star' ? `${formatRocketDistance(Math.hypot(...offsetKm))} out` : formatRocketDistance(Math.max(0, Math.hypot(...offsetKm) - groundUnderKm(body, offsetKm)));
    return { altitude, speed: formatRocketSpeed(heading?.speedKmS ?? 0), speedFrame: `${heading?.surface ? 'over' : 'around'} ${name}` };
  }

  function headingMarkers(heading) {
    const markers = heading ? [{ direction: heading.direction, kind: 'prograde' }, { direction: scale(heading.direction, -1), kind: 'retrograde' }] : [];
    const left = rocket.burnLeftKmS;
    const leftKmS = left ? Math.hypot(...left) : 0;
    return leftKmS ? [...markers, { direction: scale(left, 1 / leftKmS), kind: 'burn' }] : markers;
  }

  const describeBurnAfter = (summary) => (summary?.deltaVMS ? `${formatRocketSpeed(summary.deltaVMS / 1000)}` : '');

  const deltaVLeftKmS = (summaries = stageSummaries(rocket.vehicle)) => summaries.reduce((sum, { deltaVMS }) => sum + deltaVMS, 0) / 1000;

  function flightNow() {
    const { body, offsetKm } = rocket.place;
    const heading = rocket.state.landedKm ? null : headingOverGround();
    const summaries = stageSummaries(rocket.vehicle);
    return {
      simMs: simNow(),
      waitsForDay: waitsForDay(),
      attitude: host.game.ship,
      horizon: horizonOf(normalize(offsetKm), body.north ?? [0, 0, 1]),
      markers: headingMarkers(heading),
      ...flightReadings(body, offsetKm, heading),
      deltaV: cheats.unlimitedFuel ? 'unlimited' : formatRocketSpeed(deltaVLeftKmS(summaries)),
      power: powerReading(),
      rcs: rcsReading(),
      notice: [heatNotice(), burnNotice()].filter(Boolean).join(' · '),
      throttle: { share: rocket.throttle, enginesOn: rocket.enginesOn, firing: rocket.firing > 0 },
      spin: { sas: rocket.sas, degreesPerS: Math.hypot(...rocket.spin) / DEGREES },
      stages: {
        ahead: stagesAhead(rocket.vehicle).map(({ group, parts }) => ({ parts: parts.map(({ type, copies }) => ({ type, copies })), burnAfter: describeBurnAfter(summaries.find(({ afterGroup }) => afterGroup === group)) })),
        nowBurn: describeBurnAfter(summaries[0]),
        dropsSpentEngines: nextStageDropsSpentEngines(rocket.vehicle),
      },
    };
  }

  function openEditor() {
    if (!rocketAboard()) return;
    letGo();
    showBurnPanel(false);
    setTray(false);
    editor.open(rocketDesign);
  }

  function closeEditor() {
    editor.leave();
    view.focus();
  }

  function launchFromEditor() {
    const design = editor.launch();
    if (!design) return;
    keepDesign(design);
    view.focus();
    relaunch('New rocket rolled out where this flight started, tanks full.');
  }

  const STAGING_KEYS = new Set(['Enter', 'NumpadEnter']);
  const ROCKET_KEYS = new Map([
    ['KeyZ', () => stepThrottle(-1)],
    ['KeyX', () => stepThrottle(1)],
    ['Space', () => toggleEngines()],
    ['Enter', () => fireNextStage()],
    ['NumpadEnter', () => fireNextStage()],
    ['KeyV', () => nextRocketView()],
    ['KeyB', () => toggleBurnPanel()],
    ['KeyG', () => openEditor()],
    ['KeyN', () => relaunch()],
  ]);

  function pressKey(event) {
    if (BURN_KEYS.has(event.code) && rocket?.plan) {
      burnKeyStreak = event.repeat ? burnKeyStreak + 1 : 0;
      nudgeBurn(...BURN_KEYS.get(event.code), burnKeyStreak);
      return true;
    }
    if (!rocketAboard() || !ROCKET_KEYS.has(event.code)) return false;
    if (STAGING_KEYS.has(event.code) && event.target.closest?.('button, a, summary')) return false;
    if (event.code === 'Space' || STAGING_KEYS.has(event.code)) event.preventDefault();
    ROCKET_KEYS.get(event.code)();
    return true;
  }

  function idle() {
    if (rocket) idleEngines();
  }

  function spinRocket(push) {
    if (!steerable()) return false;
    rocket.attitude.wheelW = 0;
    if (standingOnGround()) {
      rocket.spin = [0, 0, 0];
      return false;
    }
    const { ship } = host.game;
    const axes = [ship.right, scale(ship.up, -1), ship.forward];
    const pushed = push.some(Boolean);
    const turnSeconds = Math.min(rocket.stepSeconds, LONGEST_TURN_STEP_SECONDS);
    const authority = turnSeconds > 0 ? turningAuthority() : null;
    const air = airTurning();
    const airNm = axes.map((axis) => (air ? dot(air.at(ship.forward).torqueNm, axis) : 0));
    const wanted = authority ? wantedTorque(push, axes, authority, turnSeconds, airNm) : null;
    warnIfStuck(pushed || Boolean(rocket.attitude.steerToward), authority);
    const turning = Boolean(wanted?.some(Boolean));
    const timewarping = runningToStop();
    if (rocket.timewarpWaitsForTurn && !turning) {
      if (rocket.plan && runsAt(FASTEST_BURN_RATE)) timewarpToBurn();
      else rocket.timewarpWaitsForTurn = false;
    }
    if (turning && capRate(FASTEST_BURN_RATE)) {
      rocket.timewarpWaitsForTurn = timewarping && Boolean(rocket.plan);
      showStatus(`Time slowed to ${FASTEST_BURN_RATE}× while the rocket turns.`);
      return false;
    }
    const kick = turning ? controlKick(wanted, axes, authority, turnSeconds) : NO_SPIN_KICK;
    return turnThroughAir(kick, air, turning ? turnSeconds : rocket.stepSeconds);
  }

  function airTurning() {
    const air = rocketAir(bodyNamed(rocket.state.holder));
    if (!insideAir(air, rocket.state.positionKm)) return null;
    const craft = rocketCraft();
    const { centreM, momentsKgM2 } = inertiaOf(rocket.vehicle);
    return { acrossKgM2: momentsKgM2[0], at: (noseward) => airTorque(air, rocket.state, { ...craft, noseward }, centreM) };
  }

  function turnThroughAir(kick, air, seconds) {
    if (!seconds) return false;
    const swingsPerSecond = air ? Math.sqrt(air.at(host.game.ship.forward).stiffnessNmPerRadian / air.acrossKgM2) : 0;
    const steps = Math.min(MOST_AIR_TURN_STEPS, Math.max(1, Math.ceil((seconds * swingsPerSecond) / LARGEST_AIR_SWING_RADIANS)));
    const stepSeconds = seconds / steps;
    let { ship } = host.game;
    let turned = false;
    for (let step = 0; step < steps; step++) {
      if (air) rocket.spin = swungByAir(rocket.spin, air.at(ship.forward), ship.forward, air.acrossKgM2, stepSeconds);
      rocket.spin = add(rocket.spin, scale(kick, stepSeconds));
      const rate = Math.hypot(...rocket.spin);
      if (!rate) continue;
      ship = rotateBasis(ship, scale(rocket.spin, 1 / rate), rate * stepSeconds);
      turned = true;
    }
    if (turned) turnAboutCentre(orthonormal(ship.forward, ship.up));
    return turned;
  }

  function turnAboutCentre(ship) {
    const centreKm = (inertiaOf(rocket.vehicle).centreM - rocket.bottomM - FEET_BELOW_ORIGIN_M) / 1000;
    rocket.state = { ...rocket.state, positionKm: add(rocket.state.positionKm, scale(subtract(host.game.ship.forward, ship.forward), centreKm)) };
    host.game.ship = ship;
  }

  function turningAuthority() {
    const { vehicle } = rocket;
    const engines = rocket.firing ? firingEngines(vehicle).map((engine) => ({ ...engine, thrustN: engineAt(engine.type, rocket.seaLevels).thrustN * rocket.firing })) : [];
    const wheelShare = turnsWithWheels(vehicle) ? spareShare(rocket.power, vehicle, wheelPeakW(vehicle)) : 0;
    return authorityOf(vehicle, { engines, wheelShare, wheelStrength: agencyRules().wheelStrength, rcsLeft: rcsLeftKg(vehicle) > 0 });
  }

  function wantedTorque(push, axes, authority, seconds, airNm) {
    const spin = axes.map((axis) => dot(rocket.spin, axis));
    if (push.some(Boolean)) return steeredTorque(push, authority);
    const toward = rocket.attitude.steerToward;
    const held = Math.hypot(...spin) < HELD_RADIANS_PER_S;
    if (toward) {
      const angle = angleBetween(host.game.ship.forward, toward);
      if (angle < HELD_RADIANS && held) return holdStill(airNm, authority);
      const across = cross(host.game.ship.forward, toward);
      const error = Math.hypot(...across) > Number.EPSILON ? scale(normalize(across), angle) : scale(host.game.ship.up, angle);
      return countering(airNm, aimingTorque(axes.map((axis, index) => (index === 2 ? 0 : dot(error, axis))), spin, authority, seconds), authority);
    }
    if (!rocket.sas) return null;
    return held ? holdStill(airNm, authority) : countering(airNm, brakingTorque(spin, authority, seconds), authority);
  }

  function holdStill(airNm, authority) {
    rocket.spin = [0, 0, 0];
    return airNm.some(Boolean) ? countering(airNm, NO_SPIN_KICK, authority) : null;
  }

  function controlKick(wanted, axes, authority, seconds) {
    const given = share(wanted, authority, rocket.attitude.wheelNms, seconds);
    rocket.attitude.wheelNms = given.wheelNms;
    rocket.attitude.wheelW = given.wheelW;
    if (!cheats.unlimitedFuel) useRcs(rocket.vehicle, given.rcsKg);
    return axes.reduce((sum, axis, index) => add(sum, scale(axis, given.torqueNm[index] / authority.momentsKgM2[index])), [0, 0, 0]);
  }

  function warnIfStuck(wantsToTurn, authority) {
    const stuck = wantsToTurn && authority && !canTurn(authority);
    if (stuck && !rocket.attitude.warnedStuck) showStatus("The rocket can't turn: it needs a firing engine, RCS propellant or a powered reaction wheel.", 6);
    rocket.attitude.warnedStuck = Boolean(stuck);
  }

  const standingOnGround = () => Boolean(rocket?.state?.landedKm);

  function swungByAir(spin, air, noseward, acrossKgM2, seconds) {
    const kicked = add(spin, scale(air.torqueNm, seconds / acrossKgM2));
    const roll = scale(noseward, dot(kicked, noseward));
    return add(roll, scale(subtract(kicked, roll), 1 / (1 + (air.dampingNmS * seconds) / acrossKgM2)));
  }

  function steerToward(direction) {
    rocket.attitude.steerToward = direction;
    return angleBetween(host.game.ship.forward, direction);
  }

  function toggleSas() {
    if (!rocketAboard()) return;
    rocket.sas = !rocket.sas;
    showStatus(rocket.sas ? 'SAS on: spin is cancelled when you let go.' : 'SAS off: the rocket keeps spinning until you push the other way.', 4);
  }

  const carriesTelescope = () => Boolean(rocket?.hasTelescope) && rocketAboard();
  const telescopePowered = () => Boolean(rocket?.power) && powered(rocket.power);

  function pointTelescope(towardOf) {
    if (!carriesTelescope()) return;
    if (rocket.plan?.autopilot) setAutopilot(false, 'Autopilot off: the telescope is turning the rocket.');
    setBurnPointing(false);
    rocket.aim = towardOf;
    rocket.aimLeft = Infinity;
  }

  function dropTelescopeAim() {
    if (rocket) rocket.aim = null;
  }

  function holdTelescopeAim(seconds, turned) {
    const toward = turned ? null : rocket.aim();
    if (!toward) {
      rocket.aim = null;
      if (turned) showStatus('Telescope pointing off: you have the controls.', 4);
      return;
    }
    rocket.aimLeft = standingOnGround() ? angleBetween(host.game.ship.forward, toward) : steerToward(toward);
  }

  function holdCourse(seconds, thrusting, turned) {
    if (rocket?.attitude) rocket.attitude.steerToward = null;
    if (!steerable()) return;
    if (rocket.aim) holdTelescopeAim(seconds, turned);
    else if (rocket.plan) steerToBurn(seconds, thrusting, turned);
  }

  function returnInsideWhenIdle() {
    if (rocket && rocket.view !== 'inside' && !rocketAboard()) backInsideRocket();
  }

  function fly(bodiesBefore, framedFromSunKm) {
    const shipFromSunKm = flyRocket(bodiesBefore, framedFromSunKm);
    rocket.outward = normalize(subtract(shipFromSunKm, bodyNamed(rocket.state.holder).fromSunKm));
    if (rocket.view === 'inside') showRocketView('chase');
    return shipFromSunKm;
  }

  const outsideBasis = () => cameraBasis(rocket.away, rocketCameraPole());

  function turnChaseCameraWith(carried) {
    if (rocket?.view === 'chase') rocket.away = carried(rocket.away);
  }

  function followCamera(shipFromSunKm, eyeFromSunKm) {
    if (!rocket) return;
    rocket.camera = rocketAboard() ? host.game.camera : null;
    rocket.shipFromEyeKm = subtract(shipFromSunKm, eyeFromSunKm);
    rocket.shipFromSunKm = shipFromSunKm;
    if (rocketOutside()) host.game.basis = outsideBasis();
  }

  const flying = () => Boolean(rocketAboard() && rocket.place);

  function showInstruments() {
    const shown = flying();
    document.body.classList.toggle('fh-flying', shown);
    if (rocket?.plan && !burnPanel.hidden) refreshBurnPanel();
    if (!shown) {
      flightHud.hide();
      return false;
    }
    flightHud.show(flightNow());
    return true;
  }

  function drawRocketGuides(context, width, height) {
    if (!host.solarFrame) return;
    if (rocketOutside() && rocket.view === 'orbit') drawRocketLine(context, width, height);
    if (rocket?.plan && rocketAboard()) drawBurnMarker(context, width, height);
    if (rocketOutside() && rocket.view === 'chase') drawHeadingMarkers(context, width, height);
  }

  function showTransferButton() {
    const body = rocketAboard() && rocket.target && rocket.target !== rocket.state?.holder ? bodyNamed(rocket.target) : null;
    transferButton.hidden = !body;
    if (body) writeText(transferButton, rocket.transferSearch ? 'Working out the burn…' : `Transfer to ${nameOfWell(body)}`);
    writeText(transferNewsLine, body && rocket.transferNews?.target === rocket.target ? rocket.transferNews.text : '');
    transferButton.disabled = Boolean(rocket?.transferSearch);
  }

  function showButtons() {
    rocketViewButton.hidden = !rocketAboard();
    timeButton.hidden = !host.game.mode.solarSystem || (flying() && !touchScreen.matches);
    burnButton.hidden = !rocketAboard();
    showTransferButton();
    if (burnButton.hidden && !burnPanel.hidden) showBurnPanel(false);
  }

  rocketViewButton.addEventListener('click', nextRocketView);
  buildButton.addEventListener('click', openEditor);
  editorPanel.querySelector('[data-editor-back]').addEventListener('click', closeEditor);
  editorPanel.querySelector('[data-editor-launch]').addEventListener('click', launchFromEditor);
  burnButton.addEventListener('click', toggleBurnPanel);
  transferButton.addEventListener('click', startTransfer);
  $('[data-burn-close]').addEventListener('click', () => showBurnPanel(false));
  $('[data-burn-delete]').addEventListener('click', () => rocket?.plan && endPlan('Burn plan deleted.'));
  burnTimewarpButton.addEventListener('click', () => rocket?.plan && timewarpToBurn());
  burnPointButton.addEventListener('click', () => rocket?.plan && setBurnPointing(!rocket.pointing));
  burnAutopilotButton.addEventListener('click', () => {
    if (!rocket?.plan) return;
    const on = !rocket.plan.autopilot;
    setAutopilot(on, on ? 'Autopilot on: it turns the rocket, slows time and fires the engine for the planned burn.' : 'Autopilot off.');
  });
  for (const button of burnPanel.querySelectorAll('[data-burn-apsis]')) button.addEventListener('click', () => rocket?.plan && burnAtApsis(button.dataset.burnApsis));
  for (const button of burnPanel.querySelectorAll('[data-burn-nudge]')) {
    const nudge = (streak) => nudgeBurn(button.dataset.burnNudge, Number(button.dataset.sign), streak);
    let repeating = null;
    const stop = () => clearTimeout(repeating);
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      let streak = 0;
      const again = () => {
        nudge(streak);
        repeating = setTimeout(again, streak++ ? NUDGE_REPEAT_MS.then : NUDGE_REPEAT_MS.first);
      };
      again();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, stop);
    button.addEventListener('click', (event) => event.detail === 0 && nudge(0));
  }
  return {
    rocketOn: () => Boolean(rocket),
    cheatChanged,
    aboard: rocketAboard,
    outside: rocketOutside,
    stickTurnsRocket: rocketAboard,
    editing: () => !editorPanel.hidden,
    setRocket,
    idle,
    aimRocket,
    spinRocket,
    toggleSas,
    carriesTelescope,
    telescopePowered,
    pointTelescope,
    telescopeAimLeft: () => (rocket?.aim ? rocket.aimLeft : null),
    standingOnGround,
    dropTelescopeAim,
    shipFromEyeKm: () => rocket?.shipFromEyeKm ?? [0, 0, 0],
    holdCourse,
    returnInsideWhenIdle,
    fly,
    eyeFromSunKm: rocketEyeFromSunKm,
    followCamera,
    outsideBasis,
    turnChaseCameraWith,
    inView: rocketInView,
    splashesOn: (body) => (rocket ? splashesOnWater(rocket.splashes, body.name, rocket.ms) : []),
    showInstruments,
    drawGuides: drawRocketGuides,
    showButtons,
    zoomCamera: zoomRocketCamera,
    swingCamera: swingRocketCamera,
    throttleBy: (factor) => setThrottle(rocket.throttle * factor),
    pressKey,
    closeEditor,
    closeBurnPanel: () => showBurnPanel(false),
  };
}
