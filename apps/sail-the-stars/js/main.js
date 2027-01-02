import { drawAtlas } from './atlas.js';
import { nameButton, showDockTips } from './dock-buttons.js';
import { CAMERA, imageFromRows, levelsFor, measureSignal, skyFillsPixels } from './camera.js';
import { bodiesInFrame, formatExposure, LORRI, TELESCOPE_SIGNAL_UNIT_NANOMAGGIES_PER_ARCSEC2, telescopeFrameSeconds } from './telescope.js';
import { createCutscene } from './cutscene.js';
import { bodyDestination, craftDestination, craftNow, galaxyDestination, isSpeculative, listDestinations, nebulaDestination, placedNow, plainStarDestination, speculativeBodiesNow, starDestination, SUN_DESTINATION } from './destinations.js';
import { GALAXIES, placeGalaxies } from './galaxies.js';
import { AU_PER_LY, buildArmMap, DEGREES, equatorialToFrame, LY_PER_PC, positionSeenAt, setStarYears, starYears, SUN_POSITION } from './milky-way.js';
import { describePick } from './picking.js';
import { recentSelections, rememberSelection } from './recent-selections.js';
import { pickMenuScene, turnedApart } from './menu-scene.js';
import { DEFAULT_MODE, MENU_SCENE, MODES, modeFromName } from './modes.js';
import { plumeClock } from './enceladus-plumes.js';
import { createLoadOnce } from './load-once.js';
import { approachedBodies, createMapSlots } from './map-slots.js';
import { canLineUp, LINEUP_FIELD_HEIGHT, lineUp, lineupInView, ORBIT_SAMPLE_MS } from './lineup.js';
import { KOTO_GARDEN } from './music/koto-garden.js';
import { createMusicPlayer } from './music/player.js';
import { NEBULAE } from './nebulae.js';
import { describeStar, drawEdgeArrow, drawGuides, formatDistance, formatVastLightYears } from './practice.js';
import { eased, planGlide } from './glide-path.js';
import { forgetFlight, keptFlight } from './kept-flight.js';
import { createRandom, randomSeed } from './random.js';
import { adaptEyes, glareForRow, loadWarpOptics, rowForSpeed, WARP_SECONDS, warpStage } from './warp.js';
import { guardGraphics } from './graphics-loss.js';
import { hideLoading, loadingShown, showGraphicsGone, showGraphicsLost, showGroundComing, showShadersReady } from './loading-screen.js';
import { createRenderer } from './renderer.js';
import { studioPanelOpen, toggleStudioPanel } from '../../../assets/js/studio.js';
import { forgetCloudMaps, loadCloudMapsOf } from './clouds.js';
import { loadStormTracks } from './hurricanes.js';
import { CLOUD_MAP_SIZE, SIMULATED_CLOUD_SIZE } from './shaders.js';
import { cityLightsPicture, fetchBodyMaps, holdingBody, KM_PER_PC, loadCityLights, loadCloudMap, lowestAltitudeKm, placeBodies, radiusBelowKm } from './solar-system.js';
import { loadMappedDust } from './mapped-dust.js';
import { loadRingProfile } from './ring-profile.js';
import { showSpeculation, speculationShown } from './speculation.js';
import { blackHolesWithin, KNOWN_BLACK_HOLES, nearestBlackHole } from './black-holes.js';
import { PULSAR_HOSTS, withExoplanetHosts } from './exoplanets.js';
import { beamReaches, visibleFlash } from './pulsars.js';
import { createPulsarSound } from './pulsar-sound.js';
import { createThunder } from './thunder.js';
import { createThunderstorms } from './thunderstorms.js';
import { createGiantLightning, GIANT_LIGHTNING_SEEN_WITHIN_KM, hasLightning } from './giant-lightning.js';
import { createTornadoes } from './tornadoes.js';
import { createDustDevils } from './dust-devils.js';
import { eastAndNorthAt, middleOfWhirlKm, placeWhirl } from './whirls.js';
import { createTitanShowers, middleOfShowerKm, placeShower, rainOnPlace, SHOWER_BASE_KM } from './titan-showers.js';
import { bodyWithoutAir, groundWithoutAir } from './without-air.js';
import { knowStarsNearSun, nearestCivilization, otherSystems, SOLAR_SYSTEM, SYSTEM_REACH_PC, systemAround, systemNamed, systemNear, systemOf, systemPullingHarder, withinSystem } from './planetary-systems.js';
import { drawCraftMarks, drawCraftPath, drawOrbits } from './orbits.js';
import { cruiseOf, cruisePoint, flightDates, isOut, loadSpacecraft, placeSpacecraft } from './spacecraft.js';
import { createPathTracer } from './craft-path-line.js';
import { offsetInStretch } from './spacecraft-paths.js';
import { backToNow, borrowClock, canUndoNow, describeRate, EARLIEST_MS, faster, fasterForward, hitTimeLimit, holdTime, jumpTo, keepForward, LATEST_MS, newsOfReachedStop, ownSimNow, passesSlowerThan, paused, playFrom, realTime, releaseTime, returnClock, simNow, simYearsSinceJ2000, slower, slowerForward, stopOwnClock, togglePause, undoNow } from './sim-clock.js';
import { nearestStar, sunDiscSeen } from './sun-sight.js';
import { builtHeightMetres } from './launch-site.js';
import { EYE_HEIGHT_METRES, groundFrame, groundHeightMetres, mappedHeightKm } from './terrain.js';
import { createGroundPatches } from './ground-patches.js';
import { createSpeedDial, createThumbStick, createTwoFingerGesture, touchScreen } from './touch-controls.js';
import { drainageOf } from './river-ribbons.js';
import { riversNear } from './rivers.js';
import { cockpitUniforms, OVERSHOOT_LY, SHIP, throughWindow, viewBasis } from './ship.js';
import { createStarGatherer } from './star-gatherer.js';
import { fieldStarSeenAt, galaxyStarSeenAt, gatherStars, KIND, loadNearbyStars, PHOTO_DEPTH_MAGNITUDES, placeNebulae, revivedStar, STAR_DISTANCE, STAR_FLOATS, starOffsetAt, starsOfBoth, starsWithin, SUN_ABSOLUTE } from './stars.js';
import { add, cross, dot, normalize, orthonormal, rotateAbout, rotateBasis, scale, subtract } from './vectors.js';
import { otherEnd, spokenHost, throughThroat, travel } from './wormholes.js';
import { createSpaceAgency } from './space-agency.js';
import { bodyShown, createVisibilityMenu, isMajorWorld, recallVisibility } from './visibility.js';
import { AGENCY_RULES, rulesNamed } from './agency-rules.js';
import { cheatsInForce, createCheatsMenu, recallCheats } from './cheats.js';
import { createCareer } from './career.js';
import { closeOtherPanels } from './toggle-menu.js';

const EYE_FIELD_HEIGHT = 50 * DEGREES;
const WIDEST_FIELD_HEIGHT = 90 * DEGREES;
const NARROWEST_FIELD_HEIGHT = 0.05 * DEGREES;
const ZOOM_STEP = 1.25;
const ZOOM_PER_WHEEL_PIXEL = 0.01;
const MOST_WHEEL_PIXELS_PER_EVENT = 25;
const MAX_PIXEL_RATIO = 1.25;
const EYE_LIMIT = 6.5;
const SKY_RESOLUTION_MOVING = 0.25;
const SKY_RESOLUTION_STILL = 0.5;
const SKY_RESOLUTION_PHOTO = 1;
const EYE_BUDGET = 60000;
const REGATHER_DISTANCE = 0.3;
const REGATHER_INTERVAL = 150;
const REGATHER_SHARE_OF_NEAREST_STAR = 0.5;
const SHORTEST_REGATHER_DISTANCE = 1e-9;
const REGATHER_YEARS = 2000;
const LOOK_RATE = 0.9;
const ROLL_RATE = 0.9;
const LANDING_REARM_KM = 1;
const TURN_SEEN_PIXELS = 1;
const TURN_FRAMES_TO_SHARPEN = 30;
const GROUND_CHECK_KM = 60;
const GROUND_VIEW_SHARE_OF_RADIUS = 0.12;
const GROUND_VIEW_HIGHEST_KM = 400;
const GROUND_VIEW_FULL_SHARE_OF_HIGHEST = 0.8;
const COLLISION_FOOTPRINT_METRES = 0.05;
const KM_PER_LY = KM_PER_PC / LY_PER_PC;
const EARTH_VIEW_RADII = 4;
const EARTH_VIEW_SUN_ANGLE = 60 * DEGREES;
const EARTH_VIEW_SPEED_KM_S = 1000;
const START_LATITUDE = [15, 70];
const START_CLEARANCE = 15000;

const WRONG_CLAIM_SECONDS = 3600;
const PICK_RADIUS_PX = { mouse: 10, touch: 22 };
const MOON_PICKABLE_ORBIT_PX = 30;
const TAP_DISTANCE = { mouse: 6, touch: 12 };
const ARCSEC_PER_RADIAN = 206264.8;
const GUIDE_FONT = 13;
const MOTION_BLUR_STORAGE_KEY = 'sail-the-stars-motion-blur';
const SHIP_TOOLS_STORAGE_KEY = 'sail-the-stars-ship-tools';
const PULSAR_SOUND_STORAGE_KEY = 'sail-the-stars-pulsar-sound';
const THUNDER_SOUND_STORAGE_KEY = 'sail-the-stars-thunder-sound';
const LIGHTNING_SEEN_WITHIN_KM = 60000;
const TORNADO_MATTERS_WITHIN_KM = 200;
const LOWEST_FUNNEL_KM = 0.3;
const DUST_DEVILS_SEEN_BELOW_KM = 60;
const DUST_DEVIL_STANDS_ON_SLOPE_WITHIN_KM = 5;
const LEVEL = [0, 0];
const WHIRLS_ARE_GONE_AT_RATE = 600;
const NO_CELLS = new Set();
const SHOWERS_MATTER_WITHIN_KM = 250;
const SHOWERS_ARE_GONE_AT_RATE = 5400;
const HILLS_SEEN_BEYOND_HORIZON_KM = 40;
const INTO_CLOUD_BASE_KM = 0.3;
const TRUE_SIZE_STORAGE_KEY = 'sail-the-stars-true-size';
const MUSIC_STORAGE_KEY = 'find-home-music';
const MENU_STEADY_PIXELS = 0.5;
const MUSIC_FADE_SECONDS = 1.5;
const MUSIC_TEMPO = { from: 72, to: 200 };

const $ = (selector) => document.querySelector(selector);
const view = $('[data-view]');
const stage = $('[data-stage]');
const photoFrame = $('[data-photo-frame]');
const photoCanvas = $('[data-photo]');
const photoCaption = $('[data-photo-caption]');
const atlasFrame = $('[data-atlas-frame]');
const status = $('[data-status]');
const ending = $('[data-ending]');
const exposureSelect = $('[data-exposure]');
const stretchInput = $('[data-stretch]');
const exposeButton = $('[data-expose]');
const telescopeButton = $('[data-telescope]');
const telescopeExposureSelect = $('[data-telescope-exposure]');
const jumpInput = $('[data-jump-distance]');
const guides = $('[data-guides]');
const crosshair = $('[data-crosshair]');
const modeSelect = $('[data-mode]');
const clockLabel = $('[data-clock-label]');
const giveUpButton = $('[data-give-up]');
const alignButton = $('.fh-dock [data-align]');
const energyField = $('[data-energy-field]');
const interstellarOnly = document.querySelectorAll('[data-interstellar]');
const labelsToggle = $('[data-labels]');
const labelsField = $('[data-labels-field]');
const introFrame = $('[data-intro]');
const introText = $('[data-intro-text]');
const musicToggle = $('[data-music]');
const restartButton = $('[data-restart]');
const selectField = $('[data-select-field]');
const longExposureField = $('[data-long-exposure-field]');
const motionBlurToggle = $('[data-motion-blur]');
const shipToolButtons = document.querySelectorAll('[data-ship-tool]');
const shipToolsField = $('[data-ship-tools-field]');
const shipToolsToggle = $('[data-ship-tools]');
shipToolsToggle.checked = shipToolsWanted();
const visibility = recallVisibility();
const chosenCheats = recallCheats();
let agencyRulesName = rulesNamed(new URL(window.location.href).searchParams.get('rules'));
const agencyRules = () => AGENCY_RULES[agencyRulesName];
const cheats = cheatsInForce(chosenCheats, () => agencyRules().cheats);
const pulsarSoundToggle = $('[data-pulsar-sound]');
const pulsarSound = createPulsarSound();
const thunderSoundToggle = $('[data-thunder-sound]');
const thunder = createThunder();
const thunderstorms = createThunderstorms();
const tornadoes = createTornadoes();
const titanShowers = createTitanShowers();
const dustDevils = createDustDevils();
const giantLightning = createGiantLightning();
const fieldOfViewInput = $('[data-field-of-view]');
const trueSizeToggle = $('[data-true-size]');
const screenWidthInput = $('[data-screen-width]');
const eyeDistanceInput = $('[data-eye-distance]');
const trueSizeUnitSelect = $('[data-true-size-unit]');
const speculationToggle = $('[data-speculation]');
const longExposureToggle = $('[data-long-exposure]');
const selectInput = $('[data-select]');
const selectList = $('[data-select-list]');
const exploreBrief = $('[data-explore-brief]');
const missionBrief = $('[data-mission-brief]');
const spaceAgencyBrief = $('[data-space-agency-brief]');
const menuFrame = $('[data-menu]');
const menuResume = $('[data-menu-resume]');
const menuFlight = $('[data-menu-flight]');
const menuModes = $('[data-menu-step="modes"]');
const menuRules = $('[data-menu-step="rules"]');

const armMap = buildArmMap();
const galaxies = placeGalaxies(GALAXIES);
let renderer = null;
let rendererProblem = '';
let drawing = false;
let nextFrame = 0;
const graphics = guardGraphics(view, () => drawing && renewPicture());

async function makeRenderer(furnish = () => {}) {
  rendererProblem = '';
  try {
    const made = await graphics.build(async () => {
      const fresh = await createRenderer(view, armMap, galaxies, showShadersReady);
      if (!fresh) return null;
      renderer = fresh;
      await furnish();
      return fresh;
    });
    if (!made) rendererProblem = 'This game needs WebGL 2 with float render targets.';
  } catch (error) {
    rendererProblem = `Your graphics chip could not run the sky shader: ${String(error.message).split('\n')[0]}`;
  }
}

await makeRenderer();
const visibilityMenu = createVisibilityMenu({ openButton: $('[data-visibility-open]'), panel: $('[data-visibility]'), layers: $('[data-visibility-layers]'), shown: visibility, changed: visibilityChanged });
const nebulae = placeNebulae(NEBULAE);
const starGatherer = createStarGatherer({ armMap, nebulae, galaxies });
let catalogue = [];
let nearby = [];

function turn(basis, axisName, angle) {
  const axis = basis[axisName];
  const next = { ...basis };
  for (const name of ['forward', 'right', 'up']) if (name !== axisName) next[name] = rotateAbout(basis[name], axis, angle);
  return orthonormal(next.forward, next.up);
}

let game;
let eyeStars = null;
let eyeAnchor = null;
let eyeNearestStarPc = Infinity;
let eyeGatheredAt = 0;
let eyeGatheredIn = null;
let starsShown = 0;
let eyeStarsChanged = false;
let photo = null;
let telescopeShot = null;
let statusTimer = 0;
let frameSeed = 1;

function startingPoint(random) {
  const distance = OVERSHOOT_LY / LY_PER_PC;
  const latitude = random.between(...START_LATITUDE) * DEGREES * (random.next() < 0.5 ? -1 : 1);
  const azimuth = random.between(0, 2 * Math.PI);
  const away = [Math.cos(latitude) * Math.sin(azimuth), Math.cos(latitude) * Math.cos(azimuth), Math.sin(latitude)];
  return add(SUN_POSITION, scale(away, distance));
}

function startNearEarth(modeName) {
  const earth = placeBodies(simNow()).find((body) => body.name === 'Earth');
  const acrossSun = cross(earth.north, earth.sunward);
  const outward = add(scale(earth.sunward, Math.cos(EARTH_VIEW_SUN_ANGLE)), scale(acrossSun, Math.sin(EARTH_VIEW_SUN_ANGLE) / Math.hypot(...acrossSun)));
  const fromSunKm = add(earth.fromSunKm, scale(outward, EARTH_VIEW_RADII * earth.radiusKm));
  game.startedNearEarth = true;
  game.camera = add(SUN_POSITION, scale(fromSunKm, 1 / KM_PER_PC));
  game.speed = EARTH_VIEW_SPEED_KM_S / KM_PER_LY;
  faceDirection(scale(outward, -1), earth.north);
  setMode(modeName);
}

function startAgency(kept) {
  if (kept) {
    try {
      resumeKeptFlight(kept);
      return;
    } catch {
      forgetFlight();
      changeTime(() => playFrom(Date.now()));
    }
  }
  newGame(randomSeed(), 'spaceAgency');
  startNearEarth('spaceAgency');
}

function resumeKeptFlight(kept) {
  agencyRulesName = kept.rules;
  changeTime(() => playFrom(kept.rocket.ms));
  newGame(randomSeed(), 'spaceAgency');
  game.startedNearEarth = true;
  game.camera = kept.camera;
  game.ship = kept.ship;
  solarFrame = null;
  setMode('spaceAgency');
  enterSystem(systemNear(game.camera));
  agency.resumeFlight(kept);
  aimView();
}

function newGame(seed = randomSeed(), modeName = modeSelect.value) {
  endIntro();
  warp = null;
  const random = createRandom(seed);
  let camera = startingPoint(random);
  while (galaxies.some((galaxy) => Math.hypot(...subtract(galaxy.centre, camera)) < START_CLEARANCE)) camera = startingPoint(random);
  const ship = orthonormal(scale(camera, -1), [0, 0, 1]);
  const head = { yaw: 0, pitch: 0 };
  const energy = SHIP.energyBudgetShare * Math.hypot(...subtract(SUN_POSITION, camera)) * LY_PER_PC;
  game = {
    seed,
    camera,
    ship,
    head,
    basis: viewBasis(ship, head),
    speed: 1,
    energy,
    clock: 0,
    wrongClaims: 0,
    exposures: 0,
    jumps: 0,
    over: false,
    mode: MODES.mission,
    helpUsed: false,
  };
  eyeStars = null;
  closePhoto();
  setField(normalFieldHeight());
  ending.hidden = true;
  setMode(modeName);
  if (game.mode === MODES.mission) playIntro();
}

let menu = null;
let lastMenuScene = null;
const VISITED_STORAGE_KEY = 'sail-the-stars-visited';

const menuView = () => menu.scene.frame(placeBodies(simNow()), view.width / view.height);

function isFirstVisit() {
  try {
    if (localStorage.getItem(VISITED_STORAGE_KEY)) return false;
    localStorage.setItem(VISITED_STORAGE_KEY, 'yes');
  } catch {}
  return true;
}

function chooseMenuScene() {
  const ownMs = ownSimNow();
  const scene = pickMenuScene(placeBodies(ownMs), lastMenuScene, { firstVisit: isFirstVisit() });
  lastMenuScene = scene;
  const clock = scene.clock?.(ownMs, placeBodies) ?? (agency.rocketOn() ? { simMs: ownMs, simPerReal: 1 } : null);
  if (clock) changeTime(() => borrowClock(clock.simMs, clock.simPerReal));
  return scene;
}

const modeNamed = (name) => menuFrame.querySelector(`[data-menu-mode="${name}"] strong`).textContent;

function parkedGame() {
  const modeName = modeNamed(modeSelect.value);
  return { game, system, solarFrame, fieldHeight, following, rotatingWith, modeLabel: game.mode.rocket ? `${modeName}: ${agencyRules().name}` : modeName };
}

function openMenu() {
  if (menu) return;
  if (warp) {
    showStatus('Wait until you drop out of warp.');
    return;
  }
  endIntro();
  closePhoto();
  agency.keepFlightForReload();
  atlasFrame.hidden = true;
  timePanel.hidden = true;
  timeButton.setAttribute('aria-pressed', 'false');
  aim = null;
  glide = null;
  letGo();
  clearSelection();
  hideStatus();
  menu = { parked: game ? parkedGame() : null, scene: chooseMenuScene() };
  const { holder, offsetKm, ship } = menuView();
  const head = { yaw: 0, pitch: 0 };
  game = { camera: add(SUN_POSITION, scale(add(holder.fromSunKm, offsetKm), 1 / KM_PER_PC)), ship, head, basis: viewBasis(ship, head), speed: 0, energy: 0, clock: 0, over: false, mode: MENU_SCENE };
  following = true;
  rotatingWith = null;
  holdMenuView();
  eyeStars = null;
  viewChanged();
  menuResume.hidden = !menu.parked;
  if (menu.parked) menuResume.firstElementChild.textContent = `Continue ${menu.parked.modeLabel}`;
  const kept = menu.parked?.game.mode.rocket ? null : keptFlight();
  menuFlight.hidden = !kept;
  if (kept) {
    menuFlight.firstElementChild.textContent = `Continue ${modeNamed('spaceAgency')}: ${AGENCY_RULES[kept.rules].name}`;
    menuFlight.lastElementChild.textContent = `Your flight on ${formatSimDate(kept.rocket.ms)}`;
  }
  showMenuStep(menuModes);
  menuFrame.hidden = false;
  document.body.classList.add('fh-menu-open');
}

function holdMenuView() {
  const { holder, offsetKm, ship, fieldHeight: field } = menuView();
  if (system !== SOLAR_SYSTEM) enterSystem(SOLAR_SYSTEM);
  solarFrame = { holder: holder.name, offsetKm, coRotating: false, localKm: null, camera: game.camera, landed: false, landingArmed: true, body: holder };
  if (field !== fieldHeight) setField(field);
  if (turnedApart(ship, game.ship) < MENU_STEADY_PIXELS * (fieldHeight / view.height)) return;
  game.ship = ship;
  aimView();
}

function closeMenu() {
  menu = null;
  changeTime(returnClock);
  menuFrame.hidden = true;
  document.body.classList.remove('fh-menu-open');
  solarFrame = null;
  setFollowing(true);
  view.focus({ preventScroll: true });
}

function resumeFromMenu() {
  const { parked } = menu;
  closeMenu();
  ({ game, solarFrame, following, rotatingWith } = parked);
  enterSystem(parked.system);
  eyeStars = null;
  setField(parked.fieldHeight);
  aimView();
  awaitGround();
}

function showMenuStep(step) {
  menuModes.hidden = step !== menuModes;
  menuRules.hidden = step !== menuRules;
  step.querySelector('button:not([hidden])')?.focus({ preventScroll: true });
}

function chooseFromMenu(modeName) {
  if (MODES[modeFromName(modeName)].rocket) showMenuStep(menuRules);
  else startFromMenu(modeName);
}

function resumeKeptFromMenu() {
  closeMenu();
  startAgency(keptFlight());
}

function startAgencyFromMenu(rulesName) {
  agencyRulesName = rulesNamed(rulesName);
  startFromMenu('spaceAgency');
}

function startFromMenu(modeName) {
  closeMenu();
  newGame(randomSeed(), modeName);
  if (game.mode.solarSystem) startNearEarth(modeName);
}

function startOver() {
  newGame();
  if (game.mode.rocket) startNearEarth(modeSelect.value);
}

function modeChosen() {
  const { rocket } = MODES[modeFromName(modeSelect.value)];
  if (leavingSolarSystem() || (rocket && !systemNear(game.camera))) startOver();
  else setMode(modeSelect.value);
}

let intro = null;
const music = createMusicPlayer();

function musicWanted() {
  try {
    return localStorage.getItem(MUSIC_STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

function unlockMusic() {
  if (musicToggle.checked) music.unlock();
}

function showCaption(text, black) {
  introFrame.classList.toggle('fh-revealed', !black);
  introText.textContent = text;
  introText.classList.remove('fh-fade');
  void introText.offsetWidth;
  introText.classList.add('fh-fade');
}

function playIntro() {
  const waiting = musicToggle.checked && !navigator.userActivation?.hasBeenActive;
  intro = { home: { camera: game.camera, ship: game.ship }, cutscene: null, startedAt: 0, caption: null, planet: null, music: null, waiting };
  introFrame.classList.remove('fh-revealed');
  introText.textContent = '';
  introFrame.hidden = false;
  if (waiting) showCaption('Tap or press any key to begin, with sound.', true);
}

function beginIntro() {
  unlockMusic();
  intro.waiting = false;
  showCaption('', true);
}

function startCutscene(now) {
  const alphaCentauri = nearby.find((star) => star.name === 'Alpha Centauri A').position;
  const distance = Math.hypot(...subtract(SUN_POSITION, intro.home.camera)) * LY_PER_PC;
  const cutscene = createCutscene({
    home: intro.home,
    alphaCentauri,
    odometer: formatLightYears(Math.round(distance / 1000) * 1000),
    warpLeft: formatWarpTime(game.energy),
  });
  intro.cutscene = cutscene;
  intro.startedAt = now;
  if (musicToggle.checked && music.unlocked) {
    const rise = MUSIC_TEMPO.to / MUSIC_TEMPO.from;
    intro.music = music.play(KOTO_GARDEN, { loops: Infinity, tempoAt: (seconds) => MUSIC_TEMPO.from * rise ** Math.min(1, seconds / cutscene.duration) });
  }
}

function advanceIntro(now) {
  if (!nearby.length || intro.waiting) return;
  if (!intro.cutscene) startCutscene(now);
  const elapsed = (now - intro.startedAt) / 1000;
  if (elapsed >= intro.cutscene.duration) {
    endIntro();
    return;
  }
  const { camera, ship, head, planet } = intro.cutscene.at(elapsed);
  game.camera = camera;
  game.ship = ship;
  game.head = head;
  intro.planet = planet;
  aimView();
  const caption = intro.cutscene.captionAt(elapsed);
  if (caption === intro.caption) return;
  intro.caption = caption;
  showCaption(caption.text, caption.black);
}

function endIntro() {
  if (!intro) return;
  intro.music?.fadeOut(MUSIC_FADE_SECONDS);
  game.camera = intro.home.camera;
  game.ship = intro.home.ship;
  game.head = { yaw: 0, pitch: 0 };
  intro = null;
  eyeStars = null;
  aimView();
  introFrame.hidden = true;
  view.focus();
}

function motionBlurWanted() {
  try {
    const saved = localStorage.getItem(MOTION_BLUR_STORAGE_KEY);
    if (saved) return saved === 'on';
  } catch {}
  return !prefersStillness.matches;
}

function shipToolsWanted() {
  try {
    return localStorage.getItem(SHIP_TOOLS_STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

function showShipTools(mode) {
  shipToolsField.hidden = !mode.shipToolsOptional;
  for (const button of shipToolButtons) button.hidden = !mode.interstellar || (mode.shipToolsOptional && !shipToolsToggle.checked);
}

function shipToolsChanged() {
  showShipTools(game.mode);
  try {
    localStorage.setItem(SHIP_TOOLS_STORAGE_KEY, shipToolsToggle.checked ? 'on' : 'off');
  } catch {}
}

function rememberMotionBlur() {
  try {
    localStorage.setItem(MOTION_BLUR_STORAGE_KEY, motionBlurToggle.checked ? 'on' : 'off');
  } catch {}
}

const showWarpCheat = () => document.body.classList.toggle('fh-warp-cheat', cheats.warp);

function cheatChanged(_, key) {
  agency.cheatChanged(key);
  showWarpCheat();
  viewChanged();
}

const solarFilterButton = $('[data-solar-filter]');
const solarFilterOn = () => solarFilterButton.getAttribute('aria-pressed') === 'true';
function setSolarFilter(on) {
  solarFilterButton.setAttribute('aria-pressed', String(on));
  renderer?.filterSunlight(on);
  viewChanged();
}

function visibilityChanged(_, key) {
  if (key === 'orbits') clearGuides();
  renderer?.hideLayers(hiddenLayers());
  viewChanged();
}

const hiddenLayers = () => ({ stars: !visibility.stars, airyDisks: !visibility.airyDisks, spikes: !visibility.spikes, nebulae: !visibility.nebulae, galaxies: !visibility.galaxies });
const kindOfBody = (name) => bodyNamed(name)?.kind;
const shownNow = ({ body }) => bodyShown(body, visibility, kindOfBody);

function recallPulsarSound() {
  try {
    pulsarSoundToggle.checked = localStorage.getItem(PULSAR_SOUND_STORAGE_KEY) === 'on';
  } catch {}
}

function pulsarSoundChanged() {
  if (pulsarSoundToggle.checked) pulsarSound.wake();
  try {
    localStorage.setItem(PULSAR_SOUND_STORAGE_KEY, pulsarSoundToggle.checked ? 'on' : 'off');
  } catch {}
}

function recallThunderSound() {
  try {
    thunderSoundToggle.checked = localStorage.getItem(THUNDER_SOUND_STORAGE_KEY) !== 'off';
  } catch {}
}

function thunderSoundChanged() {
  if (thunderSoundToggle.checked) thunder.wake();
  try {
    localStorage.setItem(THUNDER_SOUND_STORAGE_KEY, thunderSoundToggle.checked ? 'on' : 'off');
  } catch {}
}

function recallTrueSize() {
  try {
    const saved = JSON.parse(localStorage.getItem(TRUE_SIZE_STORAGE_KEY));
    if (!saved) return;
    trueSizeToggle.checked = saved.on;
    trueSizeUnitSelect.value = saved.centimetresPerUnit;
    screenWidthInput.value = saved.screenWidth;
    eyeDistanceInput.value = saved.eyeDistance;
  } catch {}
}

function rememberTrueSize() {
  try {
    localStorage.setItem(TRUE_SIZE_STORAGE_KEY, JSON.stringify({ on: trueSizeToggle.checked, centimetresPerUnit: trueSizeUnitSelect.value, screenWidth: screenWidthInput.value, eyeDistance: eyeDistanceInput.value }));
  } catch {}
}

function trueSizeChanged() {
  rememberTrueSize();
  showTrueSizeField();
  if (trueSizeToggle.checked || fieldFollowsTrueSize) resetZoom();
}

let centimetresPerUnitShown = 1;

function convertTrueSizeUnits() {
  const centimetresPerUnit = Number(trueSizeUnitSelect.value);
  for (const input of [screenWidthInput, eyeDistanceInput]) {
    if (input.value) input.value = Number((Number(input.value) * centimetresPerUnitShown / centimetresPerUnit).toFixed(1));
  }
  centimetresPerUnitShown = centimetresPerUnit;
  trueSizeChanged();
}

function setMusic(wanted) {
  try {
    localStorage.setItem(MUSIC_STORAGE_KEY, wanted ? 'on' : 'off');
  } catch {}
  if (wanted) unlockMusic();
  else if (intro?.music) {
    intro.music.fadeOut(MUSIC_FADE_SECONDS);
    intro.music = null;
  }
}

const labelsShown = () => game.mode.labels && labelsToggle.checked;
const timeButton = $('[data-time-open]');
const timePanel = $('[data-time]');
const simDateField = $('[data-sim-date-field]');
const simDateInput = $('[data-sim-date-input]');
const SIM_TIME_REFRESH_MS = 250;
let simTimeShownAt = -Infinity;

const twoDigits = (value) => String(value).padStart(2, '0');
function utcMinute(ms) {
  const date = new Date(ms);
  const day = [date.getUTCMonth() + 1, date.getUTCDate()].map(twoDigits).join('-');
  return `${String(date.getUTCFullYear()).padStart(4, '0')}-${day}T${twoDigits(date.getUTCHours())}:${twoDigits(date.getUTCMinutes())}`;
}
const LOCAL_MINUTE = /^(\d{4,6})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;
function parseUtcMinute(text) {
  const parts = LOCAL_MINUTE.exec(text);
  if (!parts) return NaN;
  const [year, month, day, hour, minute] = parts.slice(1).map(Number);
  return Date.UTC(year, month - 1, day, hour, minute);
}
const formatSimDate = (ms) => `${utcMinute(ms).replace('T', ' ')} UTC`;
const FIRST_FIVE_DIGIT_YEAR = 10000;
function spokenYear(ms) {
  const year = new Date(ms).getUTCFullYear();
  return year < FIRST_FIVE_DIGIT_YEAR ? String(year) : year.toLocaleString('en');
}

function showSimTime(now) {
  if (hitTimeLimit()) showStatus(`Time only runs from ${spokenYear(EARLIEST_MS)} to ${spokenYear(LATEST_MS)}, so it stopped there.`);
  const stopNews = newsOfReachedStop();
  if (stopNews) showStatus(stopNews);
  if (now - simTimeShownAt < SIM_TIME_REFRESH_MS) return;
  simTimeShownAt = now;
  const shown = formatSimDate(simNow());
  $('[data-sim-date]').textContent = describeRate() === 'real time' ? shown : `${shown} · ${describeRate()}`;
  $('[data-time-rate]').textContent = describeRate();
  $('[data-time-pause]').textContent = paused() ? 'Play' : 'Pause';
  $('[data-time-undo-now]').disabled = !canUndoNow();
  if (document.activeElement !== simDateInput) simDateInput.value = utcMinute(simNow());
}

function changeTime(change) {
  change();
  simTimeShownAt = -Infinity;
}
const orbitsShown = () => game.mode.solarSystem && visibility.orbits;
const mainOrbitsShown = () => game.mode.solarSystem && agency.showsWholeOrbit();
function isMainOrbit({ name }) {
  const world = bodyNamed(name);
  return Boolean(world) && (isMajorWorld(world, kindOfBody) || agency.worldsOnTheWay().includes(name));
}

const lineupButton = $('[data-lineup]');
let lineup = null;
let lineupSeen = null;

function setLineup(shown) {
  if (shown && !lineup) {
    const fieldBefore = fieldHeight;
    setField(LINEUP_FIELD_HEIGHT);
    lineup = { system, fieldBefore, room: lineupRoom(), ...lineUp(solarBodies, system.place(simNow() + ORBIT_SAMPLE_MS)) };
  } else if (!shown && lineup) {
    setField(lineup.fieldBefore);
    lineup = null;
    lineupSeen = null;
  }
  lineupButton.setAttribute('aria-pressed', String(Boolean(lineup)));
  clearGuides();
}

const hud = $('.fh-hud');
const touchControls = $('[data-touch]');

function lineupRoom() {
  const box = stage.getBoundingClientRect();
  const touchTop = touchControls.getClientRects().length ? touchControls.getBoundingClientRect().top : Infinity;
  const top = hud.getBoundingClientRect().bottom - box.top;
  const bottom = Math.min(dock.getBoundingClientRect().top, touchTop) - box.top;
  return { left: -1, right: 1, top: 1 - (2 * top) / box.height, bottom: 1 - (2 * bottom) / box.height };
}

const lineupLeftBehind = () => lineup && (lineup.system !== system || !solarFrame || warp || menu || intro);

function lineupShown() {
  lineupSeen = lineupInView(lineup, bodyNamed, { basis: game.basis, tanHalf: eyeTanHalf(), room: lineup.room });
  const shown = lineupSeen.seen.map(({ body, offsetKm }) => ({ body, offsetKm })).sort((a, b) => Math.hypot(...a.offsetKm) - Math.hypot(...b.offsetKm));
  return visibility.atmospheres ? shown : shown.map((entry) => ({ ...entry, body: bodyWithoutAir(entry.body) }));
}

function guideScene(width, height) {
  const seen = bodiesInView();
  if (!seen) return null;
  const offsets = new Map(seen.map(({ body, offsetKm }) => [body.name, offsetKm]));
  return { offsetOf: (name) => offsets.get(name), bodies: seen.map(({ body, offsetKm }) => ({ ...body, offsetKm })), basis: game.basis, tanHalf: eyeTanHalf(), width, height };
}

function drawOrbitLines(context, width, height) {
  const scene = guideScene(width, height);
  if (!scene) return;
  const paths = system.paths(simNow());
  drawOrbits(context, { ...scene, paths: orbitsShown() ? paths : paths.filter(isMainOrbit) });
  drawCraftMarks(context, { ...scene, craft: craftInView().filter(({ body, offsetKm }) => craftMarked(body, offsetKm)).map(raisedAboveGround) });
}

const LANDER_MARK_RAISED_RADII = 0.01;

function raisedAboveGround({ body, offsetKm }) {
  if (!body.landed) return { body, offsetKm };
  const parent = bodyNamed(body.parent);
  return { body, offsetKm: add(offsetKm, scale(subtract(body.fromSunKm, parent.fromSunKm), LANDER_MARK_RAISED_RADII)) };
}

const LANDERS_MARKED_WITHIN_RADII = 4;
const CRAFT_MARKED_WITHIN_ORBITS = 40;

function craftMarked(craft, offsetKm) {
  if (!orbitsShown()) return false;
  const distanceKm = Math.hypot(...offsetKm);
  const parent = bodyNamed(craft.parent);
  if (craft.landed) return distanceKm < LANDERS_MARKED_WITHIN_RADII * parent.radiusKm;
  return distanceKm < CRAFT_MARKED_WITHIN_ORBITS * Math.hypot(...subtract(craft.fromSunKm, parent.fromSunKm));
}

const tracePath = createPathTracer();
const PATH_HIDDEN_WITHIN_HALF_SIZES = 60;

function drawSelectedPath(context, width, height) {
  const scene = guideScene(width, height);
  if (!scene || system !== SOLAR_SYSTEM) return;
  const now = simNow();
  const craft = craftAt(selection.destination);
  if (craft?.landed) return;
  if (craft && Math.hypot(...seenFromCamera([craft])[0].offsetKm) < PATH_HIDDEN_WITHIN_HALF_SIZES * craft.radiusKm) return;
  const cruise = cruiseOf(selection.destination);
  for (const stretch of new Set([cruise, craft?.stretch])) {
    if (!stretch) continue;
    const centre = scene.offsetOf(stretch.centre);
    const pointAt = (when) => (stretch === cruise ? cruisePoint(selection.destination, when) : equatorialToFrame(offsetInStretch(stretch, when)));
    const line = tracePath(stretch, now, pointAt, stretch === craft?.stretch);
    drawCraftPath(context, { ...scene, past: line.past.map((point) => add(centre, point)), future: line.future.map((point) => add(centre, point)) });
  }
}
const followButton = $('[data-follow]');
const rotateButton = $('[data-rotate-with]');
let following = true;
let rotatingWith = null;

function setFollowing(on) {
  following = on;
  if (!on) rotatingWith = null;
}

function setRotatingWith(name) {
  rotatingWith = name;
  if (name) following = true;
}

function showCompanionButtons() {
  const holder = solarFrame ? bodyNamed(solarFrame.holder) : null;
  const near = Boolean(holder) && holder.kind !== 'star';
  followButton.hidden = !near || agency.aboard();
  agency.showButtons();
  telescopeButton.hidden = !photo?.telescope && !agency.carriesTelescope();
  rotateButton.hidden = !near || holder.kind === 'wormhole' || game.mode.rocket;
  const lineupHidden = !game.mode.solarSystem || !solarFrame || agency.aboard() || !canLineUp(solarBodies);
  if (lineupButton.hidden !== lineupHidden) lineupButton.hidden = lineupHidden;
  if (!near) return;
  const name = spokenName(holder);
  const label = (button, text, on) => {
    nameButton(button, text);
    if (button.getAttribute('aria-pressed') !== String(on)) button.setAttribute('aria-pressed', String(on));
  };
  label(followButton, `Follow ${name}`, following);
  label(rotateButton, `Rotate with ${name}`, rotatingWith === holder.name);
}

const outOfPlay = () => game.over && game.mode.scored;

const leavingSolarSystem = () => game.mode.solarSystem && !MODES[modeFromName(modeSelect.value)].solarSystem;

function setMode(name) {
  const mode = MODES[modeFromName(name)];
  game.mode = mode;
  if (!mode.scored) {
    endIntro();
    game.helpUsed = true;
    ending.hidden = true;
  }
  game.speed = Math.min(Math.max(game.speed, mode.slowestSpeed), mode.topSpeed);
  modeSelect.value = modeFromName(name);
  labelsField.hidden = !mode.labels;
  selectField.hidden = !mode.selecting;
  visibilityMenu.buttonFor('orbits').hidden = !mode.solarSystem;
  timeButton.hidden = !mode.solarSystem;
  simDateField.hidden = !mode.solarSystem;
  if (!mode.solarSystem) timePanel.hidden = true;
  longExposureField.hidden = !mode.longExposure;
  if (mode.rocket || agency.rocketOn()) agency.setRocket(mode.rocket);
  if (mode.rocket) {
    changeTime(keepForward);
    awaitGround();
  }
  showPanelAs(mode);
  exploreBrief.hidden = mode !== MODES.explore;
  spaceAgencyBrief.hidden = mode !== MODES.spaceAgency;
  missionBrief.hidden = mode.solarSystem;
  clockLabel.textContent = mode.rocket ? `${mode.clockLabel}: ${agencyRules().name}` : mode.clockLabel;
  document.body.classList.toggle('fh-realistic', !agencyRules().cheats);
  document.body.classList.toggle('fh-career', agencyRules().missions);
  showWarpCheat();
  alignButton.hidden = !mode.cockpit;
  energyField.hidden = !mode.interstellar || (touchScreen.matches && !mode.scored);
  for (const element of interstellarOnly) element.hidden = !mode.interstellar;
  showShipTools(mode);
  nameButton(giveUpButton, mode.sunButton, mode.sunIcon);
  giveUpButton.setAttribute('aria-description', mode.sunHint);
  restartButton.textContent = mode.restartButton;
  const url = new URL(window.location.href);
  if (game.startedNearEarth) url.searchParams.delete('seed');
  else url.searchParams.set('seed', game.seed);
  if (mode === MODES[DEFAULT_MODE]) url.searchParams.delete('mode');
  else url.searchParams.set('mode', modeSelect.value);
  if (mode.rocket) url.searchParams.set('rules', agencyRulesName);
  else url.searchParams.delete('rules');
  window.history.replaceState(null, '', url);
  clearSelection();
  aim = null;
  glide = null;
  clearGuides();
  if (photo) developPhoto();
  const greeting = mode.greeting(labelsShown());
  if (greeting) showStatus(greeting, 6);
}

function showPanelAs(mode) {
  if (!touchScreen.matches) setSheet(false);
  setHelp(false);
  panelTitle.textContent = mode.rocket ? 'Settings' : 'Instruments';
  nameButton(moreButton, mode.rocket ? 'Settings' : 'More');
  moreButton.setAttribute('aria-description', mode.rocket ? 'Options and help' : 'Mode, settings, camera, help');
  window.dispatchEvent(new Event('resize'));
}

function setLabels(shown) {
  labelsToggle.checked = shown;
  clearGuides();
  if (photo) developPhoto();
}

function hideStatus() {
  clearTimeout(statusTimer);
  status.hidden = true;
}

function showStatus(message, seconds = 4) {
  status.textContent = message;
  status.hidden = false;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (status.hidden = true), seconds * 1000);
}

function formatClock(seconds) {
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  return `${hours}:${String(minutes).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
}

function formatLightYears(lightYears) {
  if (lightYears >= 1e6) return formatVastLightYears(lightYears);
  if (lightYears >= 1000) return `${Math.round(lightYears).toLocaleString('en')} ly`;
  if (lightYears >= 1) return `${lightYears.toFixed(1)} ly`;
  if (lightYears * AU_PER_LY >= 0.1) return `${(lightYears * AU_PER_LY).toFixed(lightYears * AU_PER_LY < 10 ? 1 : 0)} AU`;
  const km = lightYears * KM_PER_LY;
  if (km >= 1) return `${Math.round(km).toLocaleString('en')} km`;
  return `${Math.round(km * 1000).toLocaleString('en')} m`;
}

function formatWarpTime(lightYears) {
  const seconds = Math.max(0, Math.round(lightYears / SHIP.warpLightYearsPerSecond));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

const count = (amount, noun) => `${amount} ${noun}${amount === 1 ? '' : 's'}`;

const formatSpeed = (lightYearsPerSecond) => `${formatLightYears(lightYearsPerSecond)}/s`;

function resize() {
  const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  view.width = Math.max(1, Math.round(stage.clientWidth * ratio));
  view.height = Math.max(1, Math.round(stage.clientHeight * ratio));
  skyStale = true;
  showTrueSizeField();
  if (fieldFollowsTrueSize) setField(trueFieldHeight());
}

let fieldHeight = EYE_FIELD_HEIGHT;
let fieldFollowsTrueSize = false;

function trueFieldHeight() {
  const centimetresPerUnit = Number(trueSizeUnitSelect.value);
  const screenWidthCm = Number(screenWidthInput.value) * centimetresPerUnit;
  const eyeDistanceCm = Number(eyeDistanceInput.value) * centimetresPerUnit;
  if (!(screenWidthCm > 0 && eyeDistanceCm > 0 && screen.width > 0)) return null;
  const viewHeightCm = stage.clientHeight * (screenWidthCm / screen.width);
  return 2 * Math.atan(viewHeightCm / 2 / eyeDistanceCm);
}

const normalFieldHeight = () => (trueSizeToggle.checked && trueFieldHeight()) || EYE_FIELD_HEIGHT;

function showTrueSizeField() {
  const height = trueFieldHeight();
  $('[data-true-size-field]').textContent = height ? formatField(height) : '—';
}

function formatField(radians) {
  const degrees = radians / DEGREES;
  if (degrees >= 10) return `${Math.round(degrees)}°`;
  if (degrees >= 1) return `${degrees.toFixed(1)}°`;
  return `${(degrees * 60).toFixed(degrees * 60 >= 10 ? 0 : 1)}′`;
}

function showFieldOfView() {
  fieldOfViewInput.value = String(Number((fieldHeight / DEGREES).toPrecision(3)));
}

function setField(height) {
  fieldHeight = Math.min(WIDEST_FIELD_HEIGHT, Math.max(NARROWEST_FIELD_HEIGHT, height));
  fieldFollowsTrueSize = trueSizeToggle.checked && height === trueFieldHeight();
  if (document.activeElement !== fieldOfViewInput) showFieldOfView();
  viewChanged();
}

function typeFieldOfView() {
  const degrees = Number(fieldOfViewInput.value);
  if (degrees > 0) zoomTo(degrees * DEGREES);
  showFieldOfView();
}

function zoomTo(height) {
  if (!intro && !photo?.running) setField(height);
}

const zoomBy = (factor) => zoomTo(fieldHeight / factor);
const resetZoom = () => zoomTo(normalFieldHeight());

function eyeTanHalf() {
  const tanY = Math.tan(fieldHeight / 2);
  return [tanY * (view.width / view.height), tanY];
}

const held = new Set();
const stick = createThumbStick($('[data-stick]'));

function letGo() {
  held.clear();
  stick.release();
}

function aimView() {
  game.basis = agency.outside() ? agency.outsideBasis() : viewBasis(game.ship, game.head);
  viewChanged();
}

function faceDirection(direction, up = game.ship.up) {
  game.ship = orthonormal(direction, up);
  game.head = { yaw: 0, pitch: 0 };
  aimView();
}

function pointShipWhereLooking() {
  if (!agency.aboard()) faceDirection(game.basis.forward);
}

function turnHead(yaw, pitch) {
  const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));
  game.head = { yaw: clamp(game.head.yaw + yaw, SHIP.headYawLimit), pitch: clamp(game.head.pitch + pitch, SHIP.headPitchLimit) };
  aimView();
}

let warp = null;
let warpOptics = null;
let adaptation = 0;
const CRUISE_TIMES_LIGHT = SHIP.warpLightYearsPerSecond * 365.25 * 86400;

function jump() {
  if (!warpReady()) return;
  const lightYears = Number(jumpInput.value);
  if (!(lightYears > 0)) return;
  if (game.mode.scored && lightYears > game.energy) {
    showStatus(`Not enough warp: ${formatWarpTime(game.energy)} left, enough for ${formatLightYears(game.energy)}.`);
    return;
  }
  if (game.mode.glideWarp) {
    const end = jumpLanding(lightYears);
    glideTo({ target: add(end, scale(game.ship.forward, lightYears / LY_PER_PC)), arrival: () => end }, `Jumped ${formatLightYears(lightYears)}.`);
    return;
  }
  startWarp(lightYears, null);
}

const warpReady = () => !intro && !photo?.running && !warp && !aim && !glide && warpOptics && eyeStars && !outOfPlay();

const AIM_SECONDS_PER_HALF_TURN = 0.8;
const QUICKEST_AIM_SECONDS = 0.2;
const ALREADY_AIMED_RADIANS = 1e-4;
let aim = null;

function aimThen(direction, done) {
  const target = normalize(direction);
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(game.ship.forward, target))));
  game.head = { yaw: 0, pitch: 0 };
  if (angle < ALREADY_AIMED_RADIANS) {
    done();
    return;
  }
  const sideways = Math.abs(angle - Math.PI) < ALREADY_AIMED_RADIANS ? game.ship.up : normalize(cross(game.ship.forward, target));
  const seconds = Math.max(QUICKEST_AIM_SECONDS, (AIM_SECONDS_PER_HALF_TURN * angle) / Math.PI);
  aim = { from: game.ship, axis: sideways, angle, seconds, startedAt: performance.now(), done };
}

function advanceAim(now) {
  const progress = Math.min(1, (now - aim.startedAt) / 1000 / aim.seconds);
  game.ship = rotateBasis(aim.from, aim.axis, aim.angle * eased(progress));
  aimView();
  if (progress < 1) return;
  const { done } = aim;
  aim = null;
  done();
}

const GLIDE_SWING_FROM = 0.37;
const GLIDE_CLEARANCE = 0.3;
const GLIDE_DEPARTURE_RADII = 1000;
const LONGEST_GLIDE_STEP_SECONDS = 1 / 30;
const STEEPEST_ROLL_SHARE = 1e-3;
let glide = null;

function departureRoomPc() {
  return solarFrame ? Math.hypot(...solarFrame.offsetKm) / KM_PER_PC : eyeNearestStarPc * REGATHER_SHARE_OF_NEAREST_STAR;
}

const isStandingObject = ({ craft, whirl, shower }) => Boolean(craft || whirl || shower);

function craftAt({ craft, whirl, shower }) {
  if (!solarBodies || system !== SOLAR_SYSTEM) return null;
  if (whirl) return placeWhirl(whirl, bodyNamed(whirl.on), solarBodiesPlacedMs, footOfWhirlKm(whirl));
  if (shower) return placeShower(shower, bodyNamed('Titan'), footOfShowerKm(shower));
  return solarCraft.find(({ name }) => name === craft?.name) ?? null;
}

function footOfWhirlKm(whirl) {
  const world = bodyNamed(whirl.on);
  return lowestDistanceKm(world, fromBodyLocal(world, scale(whirl.upAt(solarBodiesPlacedMs), world.radiusKm))) - EYE_HEIGHT_METRES / 1000;
}

function footOfShowerKm({ up }) {
  const titan = bodyNamed('Titan');
  return lowestDistanceKm(titan, fromBodyLocal(titan, scale(up, titan.radiusKm))) - EYE_HEIGHT_METRES / 1000;
}

function placedOffWorld({ craft, whirl, shower }) {
  if (whirl) return placeWhirl(whirl, placedNow({ name: whirl.on }), simNow());
  return shower ? placeShower(shower, placedNow({ name: 'Titan' })) : craftNow(craft);
}


function cameraFromSunKm() {
  const holder = bodyNamed(solarFrame.holder) ?? solarFrame.body;
  return add(holder.fromSunKm, frameOffsetKm(holder, solarFrame));
}

function awayFrom(destination) {
  const craft = solarFrame && craftAt(destination);
  return craft ? scale(subtract(cameraFromSunKm(), craft.fromSunKm), 1 / KM_PER_PC) : subtract(game.camera, destination.target);
}

function towardMiddle(destination) {
  const craft = craftAt(destination);
  const away = scale(awayFrom(destination), -1);
  return craft ? add(away, destination.middle(craft, bodyNamed(craft.parent))) : away;
}

function standoffAt(destination) {
  if (destination.beside) return destination.beside(game.camera);
  if (!isStandingObject(destination)) return subtract(destination.arrival(game.camera), destination.target);
  const craft = craftAt(destination) ?? placedOffWorld(destination);
  const parent = craft.parent === 'Sun' ? SUN_AS_PARENT : placedNow({ name: craft.parent });
  return destination.standoff({ craft, parent });
}

function departureFor(destination) {
  if (!solarFrame) return null;
  const left = bodyNamed(solarFrame.holder);
  const holder = left.kind === 'craft' ? bodyNamed(left.parent) : left;
  if (holder.kind === 'star' || holder.name === craftAt(destination)?.parent) return null;
  return { holder: holder.name, offsetKm: subtract(cameraFromSunKm(), holder.fromSunKm) };
}

function rocketWouldDrift(destination) {
  if (!game.mode.rocket || systemNear(add(destination.target, standoffAt(destination)))) return false;
  showStatus(`A rocket can't warp to ${destination.name}: it would stop with no star or planet near enough to orbit. Explore mode can take you there.`, 8);
  return true;
}

function glideTo(destination, announcement = `Arrived at ${destination.name}.`) {
  if (!warpReady() || absent(destination) || rocketWouldDrift(destination)) return;
  aimThen(towardMiddle(destination), () => {
    if (absent(destination)) return;
    const from = [...game.camera];
    const { target } = destination;
    if (destination.beside) starsBeyond(beyondMouth(destination.subject.body));
    const away = awayFrom(destination);
    const standoff = standoffAt(destination);
    const path = planGlide({
      distance: Math.hypot(...away),
      finalDistance: Math.hypot(...standoff),
      departureRoom: departureRoomPc(),
    });
    const departed = departureFor(destination);
    const stars = starsAlongGlide(from, add(target, standoff));
    if (stars) showStars(stars.departing);
    glide = { destination, announcement, from, away, standoff, path, departed, stars, pastHalfway: false, up: game.ship.up, roll: 0, seconds: 0, steppedAt: performance.now() };
  });
}

function starsAlongGlide(from, end) {
  if (Math.hypot(...subtract(from, end)) < regatherDistancePc()) return null;
  return starsOfBoth({ stars: eyeStars, anchor: eyeAnchor }, { stars: gatherEyeStars(end), anchor: end });
}

function showStars({ stars, anchor }) {
  starsShown++;
  eyeStars = stars;
  eyeAnchor = anchor;
  eyeStarsChanged = true;
  eyeGatheredIn = { system, position: system.position };
}

const carriedSinceGather = () => (eyeGatheredIn?.system === system ? subtract(system.position, eyeGatheredIn.position) : [0, 0, 0]);

function rollTo(up, level) {
  const sideways = dot(up, level.right);
  const upright = dot(up, level.up);
  if (Math.hypot(sideways, upright) < STEEPEST_ROLL_SHARE) return glide.roll;
  const roll = Math.atan2(sideways, upright);
  return roll + 2 * Math.PI * Math.round((glide.roll - roll) / (2 * Math.PI));
}

function upAt(destination) {
  const craft = craftAt(destination);
  return craft ? destination.upNear(craft, bodyNamed(craft.parent)) : destination.up;
}

function faceWhileRolling(direction, share) {
  const level = orthonormal(direction, glide.up);
  glide.up = level.up;
  const up = upAt(glide.destination);
  if (up) glide.roll = rollTo(up, level);
  const roll = glide.roll * share;
  faceDirection(direction, add(scale(level.up, Math.cos(roll)), scale(level.right, Math.sin(roll))));
}

function offsetFromTarget(progress) {
  const away = isStandingObject(glide.destination) ? glide.away : subtract(glide.from, glide.destination.target);
  const [start, finish] = [normalize(away), normalize(glide.standoff)];
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(start, finish))));
  const axis = angle < ALREADY_AIMED_RADIANS || Math.PI - angle < ALREADY_AIMED_RADIANS ? glide.up : normalize(cross(start, finish));
  const swing = eased(Math.max(0, (progress - GLIDE_SWING_FROM) / (1 - GLIDE_SWING_FROM)));
  return scale(rotateAbout(start, axis, angle * swing), glide.path.distanceAt(progress));
}

function clearOfDeparted(holder, offsetKm, travelledKm) {
  const distance = Math.hypot(...offsetKm);
  const clearance = holder.radiusKm * (1 + GLIDE_CLEARANCE * Math.min(1, travelledKm / holder.radiusKm));
  return distance < clearance ? scale(offsetKm, clearance / distance) : offsetKm;
}

function frameAround(holder, offsetKm) {
  game.camera = add(system.position, scale(add(holder.fromSunKm, offsetKm), 1 / KM_PER_PC));
  solarFrame = { holder: holder.name, offsetKm, coRotating: false, localKm: null, camera: game.camera, landed: false, landingArmed: true, body: holder };
}

const CRAFT_CLEARANCE = 1.005;
const CRAFT_CLIMB_SHARE = 0.2;

function frameAroundCraft(craft, offsetKm) {
  const parent = bodyNamed(craft.parent);
  if (parent.kind === 'star') {
    frameAround(craft, offsetKm);
    return;
  }
  const fromParentKm = subtract(craft.fromSunKm, parent.fromSunKm);
  const lowest = craft.landed ? Math.hypot(...fromParentKm) : CRAFT_CLEARANCE * parent.radiusKm;
  const floor = lowest + (craft.seenFromAboveKm ?? CRAFT_CLIMB_SHARE * Math.min(Math.hypot(...offsetKm), parent.radiusKm));
  const placeKm = add(fromParentKm, offsetKm);
  const height = Math.hypot(...placeKm);
  const clearKm = height < floor ? scale(placeKm, floor / height) : placeKm;
  if (craft.landed) {
    const aboveGroundKm = scale(clearKm, Math.max(1, (lowestDistanceKm(parent, clearKm) + (craft.seenFromAboveKm ?? 0)) / Math.hypot(...clearKm)));
    frameAround(parent, aboveGroundKm);
    solarFrame = { ...solarFrame, coRotating: true, localKm: toBodyLocal(parent, aboveGroundKm) };
  } else frameAround(craft, subtract(clearKm, fromParentKm));
}

function moveCameraAlongGlide(offset) {
  const { destination, departed, from, path } = glide;
  game.camera = add(destination.target, offset);
  if (!solarBodies || !withinSystem(system, game.camera)) return;
  const travelledKm = (path.distanceAt(0) - Math.hypot(...offset)) * KM_PER_PC;
  const holder = departed && bodyNamed(departed.holder);
  if (holder && travelledKm < GLIDE_DEPARTURE_RADII * holder.radiusKm && !glide.pastHalfway) {
    const heading = normalize(subtract(destination.target, from));
    frameAround(holder, clearOfDeparted(holder, add(departed.offsetKm, scale(heading, travelledKm)), travelledKm));
    return;
  }
  const craft = craftAt(destination);
  if (craft) {
    frameAroundCraft(craft, scale(offset, KM_PER_PC));
    return;
  }
  const body = destination.subject?.body;
  const targetBody = body && systemOf(body) === system && bodyNamed(body.name);
  if (targetBody) frameAround(targetBody, scale(offset, KM_PER_PC));
}

function advanceGlide(now) {
  glide.seconds += Math.min(LONGEST_GLIDE_STEP_SECONDS, Math.max(0, (now - glide.steppedAt) / 1000));
  glide.steppedAt = now;
  const progress = Math.min(1, glide.seconds / glide.path.seconds);
  const { destination, announcement, stars } = glide;
  if (progress >= GLIDE_SWING_FROM && !glide.pastHalfway) {
    glide.pastHalfway = true;
    if (stars) showStars(stars.arriving);
  }
  const offset = offsetFromTarget(progress);
  moveCameraAlongGlide(offset);
  faceWhileRolling(glide.pastHalfway && !isStandingObject(destination) ? scale(offset, -1) : towardMiddle(destination), eased(progress));
  if (progress < 1) return;
  glide = null;
  settleAt(destination);
  if (stars) {
    showStars(stars.landed);
    eyeNearestStarPc = nearestStarPc(eyeStars);
  }
  showStatus(announcement);
  viewChanged();
}

function startWarp(lightYears, destination) {
  renderer.captureSkyCube({ camera: game.camera, nebulae, stars: eyeStars });
  warp = { axis: [...game.ship.forward], lightYears, destination, startedAt: performance.now(), arrived: false };
  clearGuides();
}

function listedNamed(name) {
  const wanted = name.trim().toLowerCase();
  return destinations().find((listed) => [listed.name, listed.iauName].some((called) => called?.toLowerCase() === wanted));
}

function destinationNamed(name) {
  const place = listedNamed(name);
  return place?.now ? place.now() : place;
}

function selectNamed(name) {
  const destination = destinationNamed(name);
  if (!destination) {
    showStatus(listedNamed(name)?.notYet ?? `Nowhere called "${name}" on the list.`);
    return false;
  }
  choose(pickFor(destination));
  return true;
}

function choose(pick) {
  selection = pick;
  selectionShownAt = -Infinity;
}

const shortDate = (ms) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const isAbsent = ({ craft }) => Boolean(craft) && !isOut(craft, simNow());

function absent({ craft, name }) {
  if (!isAbsent({ craft })) return false;
  const dates = flightDates(craft);
  if (!dates) showStatus('Spacecraft paths are still loading.');
  else if (simNow() < dates.from) showStatus(`${name} had not ${craft.stops ? 'landed' : 'left Earth'} yet: that was on ${shortDate(dates.from)}.`);
  else showStatus(`${craft.ended ? `${name} is gone: it flew` : `The game shows ${name} only`} from ${shortDate(dates.from)} to ${shortDate(dates.to)}.`);
  return true;
}

function warpToSelection() {
  if (!selection && !(selectInput.value.trim() && selectNamed(selectInput.value))) {
    showStatus('Select something first: click it, or type its name under Select.');
    return;
  }
  glideTo(selection.destination);
}

let destinationList = null;
let listedSpeculative = '';
let listedSystems = 0;
let listedWithSpeculation = false;
function destinations() {
  const speculative = speculativeBodiesNow();
  const speculativeNames = speculative.map(({ name }) => name).join();
  if (nearby.length && (!destinationList || speculativeNames !== listedSpeculative || otherSystems().length !== listedSystems || speculationShown() !== listedWithSpeculation)) {
    listedSpeculative = speculativeNames;
    listedWithSpeculation = speculationShown();
    destinationList = listDestinations({
      nearby,
      nebulae,
      galaxies,
      speculative,
      nearestHole: (wanted) => nearestBlackHole(game.camera, armMap, (star) => !withinSystem(star, game.camera) && wanted(star)),
      nearestTornado,
      nearestDustDevil,
      nearestShower,
      nearestCivilization: () => nearestCivilization(game.camera, (reachPc) => starsWithin(game.camera, reachPc, { armMap, nearby })),
    });
    listedSystems = otherSystems().length;
    selectList.replaceChildren(...destinationList.flatMap((place) => [place.name, place.iauName].filter(Boolean).map((called) => new Option(place.group, called))));
  }
  return destinationList ?? [];
}

const timesLight = (speed) => (speed < 10 ? speed.toFixed(2) : Math.round(speed).toLocaleString('en'));

function warpCaption(stage) {
  if (stage.shutter >= 1) return `Shutters closed. Cruising at ${Math.round(CRUISE_TIMES_LIGHT / 1e9)} billion times light speed.`;
  if (stage.shutter > 0) return 'Blast shutters closing against the glare.';
  return `${warp.arrived ? 'Dropping out' : 'Bubble forming'}: ${timesLight(stage.speed)} times light speed.`;
}

function advanceWarp(now) {
  const elapsed = Math.min(WARP_SECONDS, (now - warp.startedAt) / 1000);
  const stage = warpStage(elapsed);
  if (stage.arrived && !warp.arrived) {
    warp.arrived = true;
    if (warp.destination) {
      arrive(warp.destination);
      warp.axis = [...game.ship.forward];
    } else land(warp.lightYears);
    refreshEyeStars(now);
    renderer.captureSkyCube({ camera: game.camera, nebulae, stars: eyeStars });
  }
  if (elapsed === WARP_SECONDS) {
    showStatus(warp.destination ? `Arrived at ${warp.destination.name}.` : `Dropped out of warp after ${formatLightYears(warp.lightYears)}.`);
    warp = null;
    viewChanged();
    return null;
  }
  status.textContent = warpCaption(stage);
  status.hidden = false;
  clearTimeout(statusTimer);
  const row = rowForSpeed(warpOptics, stage.speed);
  return { axis: warp.axis, row, shutter: stage.shutter, glareLux: glareForRow(warpOptics, row) * (1 - stage.shutter) };
}

function jumpLanding(lightYears) {
  const miss = (SHIP.jumpScatter * lightYears) / LY_PER_PC;
  const scatter = normalize([Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]).map((value) => value * miss * Math.cbrt(Math.random()));
  return add(add(game.camera, scale(game.ship.forward, lightYears / LY_PER_PC)), scatter);
}

function land(lightYears) {
  game.camera = jumpLanding(lightYears);
  if (game.mode.scored && !game.over) {
    game.energy -= lightYears;
    game.clock += lightYears / SHIP.warpLightYearsPerSecond;
  }
  game.jumps += 1;
  eyeStars = null;
}

const SETTLED_CAMERA_KM = 0.001;
let landingBeforeMap = null;

function settleLandingOnMap() {
  if (!landingBeforeMap) return;
  landingBeforeMap.localKm ??= solarFrame?.localKm;
  const { destination, localKm } = landingBeforeMap;
  if (!localKm) return;
  if (!solarFrame?.localKm || Math.hypot(...subtract(solarFrame.localKm, localKm)) > SETTLED_CAMERA_KM) {
    landingBeforeMap = null;
    return;
  }
  const craft = craftAt(destination);
  if (craft && groundFor(bodyNamed(craft.parent))) arrive(destination);
}

function arrive(destination) {
  const craft = craftAt(destination);
  if (craft) {
    const standoff = standoffAt(destination);
    frameAroundCraft(craft, scale(standoff, KM_PER_PC));
    faceDirection(towardMiddle(destination), upAt(destination) ?? undefined);
  } else if (destination.beside) {
    const { body } = destination.subject;
    const standoff = destination.beside(game.camera);
    enterSystem(systemOf(body));
    frameAround(placedNow(body), scale(standoff, KM_PER_PC));
    faceDirection(scale(standoff, -1), destination.up);
  } else {
    game.camera = destination.arrival(game.camera);
    faceDirection(subtract(destination.target, game.camera), destination.up);
  }
  eyeStars = null;
  settleAt(destination);
}

function settleAt(destination) {
  if (destination.speed) game.speed = Math.max(game.mode.slowestSpeed, destination.speed);
  game.jumps += 1;
  if (game.mode.solarSystem) setFollowing(true);
  const craft = craftAt(destination);
  if (craft?.landed) setRotatingWith(craft.parent);
  landingBeforeMap = craft?.landed && !groundFor(bodyNamed(craft.parent)) ? { destination, localKm: null } : null;
}

let thrusting = false;
const controlsTaken = () => Boolean(menu || intro || photo?.running || warp || aim || glide);
const cameraTravels = () => Boolean(warp || glide);
const rocketHeldStill = () => agency.rocketOn() && Boolean(menu || photo?.running || loadingShown());

function flightStep(seconds) {
  thrusting = false;
  agency.idle();
  if (controlsTaken()) return;
  const stickTurns = agency.stickTurnsRocket();
  const thrustStick = stickTurns ? { across: 0, along: 0 } : stick.push;
  const turnStick = stickTurns ? stick.push : { across: 0, along: 0 };
  const move = [
    (held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0) + thrustStick.across,
    (held.has('KeyR') ? 1 : 0) - (held.has('KeyF') ? 1 : 0),
    (held.has('KeyW') ? 1 : 0) - (held.has('KeyS') ? 1 : 0) + thrustStick.along,
  ];
  let moved = false;
  thrusting = move.some(Boolean);
  if (agency.aboard()) {
    agency.aimRocket(move);
  } else if (thrusting) {
    const pcPerSecond = game.speed / LY_PER_PC;
    const step = add(add(scale(game.ship.right, move[0]), scale(game.ship.up, move[1])), scale(game.ship.forward, move[2]));
    const shift = scale(step, pcPerSecond * seconds);
    if (solarFrame) moveInSolarFrame(scale(shift, KM_PER_PC));
    else game.camera = add(game.camera, shift);
    moved = true;
  }
  const yaw = (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0) + turnStick.across;
  const pitch = (held.has('ArrowUp') ? 1 : 0) - (held.has('ArrowDown') ? 1 : 0) + turnStick.along;
  const roll = (held.has('KeyE') ? 1 : 0) - (held.has('KeyQ') ? 1 : 0);
  const zoomShare = Math.min(1, fieldHeight / EYE_FIELD_HEIGHT);
  const spun = agency.aboard() && agency.spinRocket([pitch * zoomShare, yaw * zoomShare, roll]);
  if (!agency.aboard()) {
    if (yaw) game.ship = turn(game.ship, 'up', -yaw * LOOK_RATE * zoomShare * seconds);
    if (pitch) game.ship = turn(game.ship, 'right', pitch * LOOK_RATE * zoomShare * seconds);
    if (roll) game.ship = turn(game.ship, 'forward', roll * ROLL_RATE * seconds);
  }
  if (photo?.telescope && (thrusting || yaw || pitch || roll)) closePhoto();
  if (yaw || pitch || roll || spun) aimView();
  else if (moved) viewChanged();
  agency.holdCourse(seconds, thrusting, Boolean(yaw || pitch || roll));
}

let system = SOLAR_SYSTEM;
let solarBodies = null;
let solarBodiesPlacedMs = null;
let solarCraft = [];
let solarFrame = null;

const SUN_AS_PARENT = { name: 'Sun', kind: 'star', fromSunKm: [0, 0, 0] };
const groundMaps = new Map();
let mapSlots = null;

const bodyNamed = (name) => solarBodies.find((body) => body.name === name) ?? solarCraft.find((craft) => craft.name === name);
const bodyEast = (body) => [
  body.north[1] * body.meridian[2] - body.north[2] * body.meridian[1],
  body.north[2] * body.meridian[0] - body.north[0] * body.meridian[2],
  body.north[0] * body.meridian[1] - body.north[1] * body.meridian[0],
];
const toBodyLocal = (body, vector) => [dot(vector, body.meridian), dot(vector, bodyEast(body)), dot(vector, body.north)];
const fromBodyLocal = (body, [x, y, z]) => add(add(scale(body.meridian, x), scale(bodyEast(body), y)), scale(body.north, z));
const INVENT_GROUND_WITHIN_RADII = 8;
let inventedGround = null;

function groundFor(body) {
  if (body.invented) return inventedGround?.name === body.name ? inventedGround.settings : null;
  return body.ground ? groundMaps.get(body.name) ?? null : null;
}

let drained = null;

function withRivers(body, { runny, ...settings }) {
  if (!runny) return settings;
  const key = `${body.name} ${body.invented.shapeVersion}`;
  if (drained?.key !== key) {
    const asked = { key, rivers: null };
    drained = asked;
    const { heights, land, lowKm, rangeKm, molten } = settings;
    drainageOf({ heights, land, runny, lowKm, rangeKm, molten }).then((rivers) => {
      asked.rivers = rivers;
    });
  }
  return drained.rivers && { ...settings, rivers: drained.rivers };
}

function inventGroundBelow() {
  const body = solarFrame && bodyNamed(solarFrame.holder);
  if (!body?.invented || body.flattening || (inventedGround?.name === body.name && inventedGround.version === body.invented.version)) return;
  if (!body.invented.terrain && Math.hypot(...solarFrame.offsetKm) > INVENT_GROUND_WITHIN_RADII * body.radiusKm) return;
  const painted = renderer.inventGround(body, toBodyLocal(body, sunwardSeen(body)));
  const settings = painted && withRivers(body, painted);
  if (settings || inventedGround?.name !== body.name) inventedGround = settings && { name: body.name, version: settings.version, settings };
}

const spokenName = (body) => (body.name === 'Moon' ? 'the Moon' : body.iauName ?? body.name);
const frameOffsetKm = (body, frame) => (frame.coRotating ? fromBodyLocal(body, frame.localKm) : frame.offsetKm);

function enterSystem(entered) {
  system = entered;
  solarBodiesPlacedMs = simNow();
  solarBodies = system.place(solarBodiesPlacedMs);
  solarCraft = system === SOLAR_SYSTEM ? placeSpacecraft(solarBodiesPlacedMs, solarBodies) : [];
}

const holders = () => [...solarBodies, ...solarCraft.filter(({ landed }) => !landed)];

function enterSolarFrame() {
  if (!withinSystem(system, game.camera)) return null;
  const fromSunKm = scale(subtract(game.camera, system.position), KM_PER_PC);
  const holder = holdingBody(holders(), fromSunKm);
  return { holder: holder.name, offsetKm: subtract(fromSunKm, holder.fromSunKm), coRotating: false, localKm: null, camera: null, landed: false, landingArmed: true, body: holder };
}

const beyondMouth = (mouth) => otherEnd(mouth, systemNamed(mouth.leadsTo), simNow());

let farSide = null;

function starsBeyond(partner) {
  if (farSide?.host !== partner.host) farSide = { host: partner.host, stars: gatherEyeStars(partner.centre), anchor: partner.centre };
  return farSide;
}

const FRAME_AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

function seenThroughMouth() {
  const mouth = solarFrame && bodyNamed(solarFrame.holder);
  if (mouth?.kind !== 'wormhole') return null;
  const partner = beyondMouth(mouth);
  const { stars, anchor } = starsBeyond(partner);
  const seen = systemOf(partner).place(simNow()).filter(({ kind }) => kind !== 'wormhole').map((body) => ({ body, offsetKm: subtract(body.fromSunKm, partner.fromSunKm) }));
  const star = seen.find(({ body }) => body.kind === 'star');
  const starDistanceKm = Math.hypot(...star.offsetKm);
  return {
    mouth,
    camera: partner.centre,
    anchorShift: subtract(partner.centre, anchor),
    stars,
    planets: seen.filter((place) => place !== star),
    sun: { direction: scale(star.offsetKm, 1 / starDistanceKm), angularRadius: Math.asin(star.body.radiusKm / starDistanceKm), light: star.body.tint },
    nearToFar: FRAME_AXES.flatMap(throughThroat(mouth, partner)),
    farToNear: FRAME_AXES.flatMap(throughThroat(partner, mouth)),
  };
}

let wentThrough = false;

function turnShip(turned) {
  game.ship = orthonormal(turned(game.ship.forward), turned(game.ship.up));
  game.basis = viewBasis(game.ship, game.head);
}

function comeOutBeside(partner, offsetKm) {
  const left = { host: system.name, stars: eyeStars, anchor: eyeAnchor };
  const beyond = starsBeyond(partner);
  enterSystem(systemOf(partner));
  frameAround(partner, offsetKm);
  showStars(beyond);
  eyeNearestStarPc = nearestStarPc(eyeStars);
  farSide = left;
  wentThrough = true;
  showStatus(`Went through to ${spokenHost(partner.host)}.`);
}

function moveBesideMouth(mouth, shiftKm) {
  const partner = beyondMouth(mouth);
  const reached = travel({ mouth, partner, offsetKm: solarFrame.offsetKm, shiftKm });
  turnShip(reached.turn);
  if (reached.mouth === mouth) solarFrame.offsetKm = reached.offsetKm;
  else comeOutBeside(partner, reached.offsetKm);
}

function moveInSolarFrame(shiftKm) {
  const holder = bodyNamed(solarFrame.holder);
  if (holder.kind === 'wormhole') {
    moveBesideMouth(holder, shiftKm);
    return;
  }
  if (solarFrame.coRotating) solarFrame.localKm = add(solarFrame.localKm, toBodyLocal(holder, shiftKm));
  else solarFrame.offsetKm = add(solarFrame.offsetKm, shiftKm);
}

const RIVERS_KEPT_WITHIN_METRES = 400;
let riversBelow = null;

function riversUnder(holder, ground, up) {
  const radiusMetres = holder.radiusKm * 1000;
  if (riversBelow?.ground !== ground || Math.hypot(...subtract(up, riversBelow.up)) * radiusMetres > RIVERS_KEPT_WITHIN_METRES) {
    riversBelow = { ground, up, near: riversNear(ground.rivers, radiusMetres, up, RIVERS_KEPT_WITHIN_METRES, COLLISION_FOOTPRINT_METRES) };
  }
  return riversBelow.near;
}

const CRAFT_SOLID_SHARE = 0.05;
const CLOSEST_HORIZON_RADII = 1.2;
const CLOSEST_NEUTRON_STAR_RADII = 2;

function stopNews(holder) {
  if (holder.hole) return 'The ship goes no closer to the event horizon.';
  if (holder.pulsar) return 'The ship goes no closer to the neutron star.';
  return `Touched down on ${spokenName(holder)}.`;
}

function lowestDistanceKm(holder, offsetKm) {
  if (holder.kind === 'craft') return CRAFT_SOLID_SHARE * holder.radiusKm;
  if (holder.kind === 'wormhole') return 0;
  if (holder.hole) return CLOSEST_HORIZON_RADII * holder.radiusKm;
  if (holder.pulsar) return CLOSEST_NEUTRON_STAR_RADII * holder.radiusKm;
  const ground = groundFor(holder);
  if (!ground) return radiusBelowKm(holder, offsetKm) + (holder.ground ? EYE_HEIGHT_METRES / 1000 : lowestAltitudeKm(holder));
  const frame = groundFrame(toBodyLocal(holder, offsetKm), holder.radiusKm);
  if (frame.altitudeKm > GROUND_CHECK_KM) return holder.radiusKm;
  const { height, waterLevel } = groundHeightMetres(ground, frame.up, frame.anchor, frame.surfaceOffset, COLLISION_FOOTPRINT_METRES, riversUnder(holder, ground, frame.up));
  return holder.radiusKm + (Math.max(height, waterLevel, builtHeightMetres(ground, frame.up)) + EYE_HEIGHT_METRES) / 1000;
}

function overWater(body, offsetKm) {
  const ground = groundFor(body);
  if (!ground || ground.rivers?.molten) return false;
  const frame = groundFrame(toBodyLocal(body, offsetKm), body.radiusKm);
  const { height, waterLevel } = groundHeightMetres(ground, frame.up, frame.anchor, frame.surfaceOffset, COLLISION_FOOTPRINT_METRES, riversUnder(body, ground, frame.up));
  return waterLevel > Math.max(height, builtHeightMetres(ground, frame.up));
}

const groundUnderKm = (body, offsetKm) => (groundFor(body) ? lowestDistanceKm(body, offsetKm) : body.radiusKm);

function followSolarSystem() {
  if (!game.mode.solarSystem) {
    solarBodies = null;
    solarFrame = null;
    return;
  }
  if (solarFrame && game.camera !== solarFrame.camera) solarFrame = null;
  if (!menu) agency.returnInsideWhenIdle();
  const before = { bodies: solarBodies, placedMs: solarBodiesPlacedMs };
  enterSystem((!solarFrame && systemNear(game.camera)) || system);
  const pullingHarder = systemPullingHarder(system, solarBodies, game.camera);
  if (pullingHarder) {
    solarFrame = null;
    enterSystem(pullingHarder);
  }
  solarFrame ??= enterSolarFrame();
  if (!solarFrame) return;
  const previous = bodyNamed(solarFrame.holder) ?? solarFrame.body;
  if (solarFrame.coRotating && rotatingWith === solarFrame.holder) turnWithSpin(solarFrame.body, previous);
  const carriedFrom = following ? previous.fromSunKm : solarFrame.body.fromSunKm;
  const framedFromSunKm = add(carriedFrom, frameOffsetKm(previous, solarFrame));
  const shipFromSunKm = agency.aboard() ? agency.fly(before, framedFromSunKm) : framedFromSunKm;
  const fromSunKm = agency.outside() ? agency.eyeFromSunKm(shipFromSunKm) : shipFromSunKm;
  const holder = holdingBody(holders(), fromSunKm);
  if (rotatingWith && rotatingWith !== holder.name) setRotatingWith(null);
  let offsetKm = subtract(fromSunKm, holder.fromSunKm);
  const lowest = lowestDistanceKm(holder, offsetKm);
  const distance = Math.hypot(...offsetKm);
  const landed = distance <= lowest;
  if (landed) offsetKm = scale(offsetKm, lowest / distance);
  const landingArmed = solarFrame.landingArmed || distance - lowest > LANDING_REARM_KM;
  const touchedDown = landed && landingArmed && thrusting && holder.kind !== 'craft' && !agency.aboard();
  if (touchedDown) {
    showStatus(stopNews(holder));
    if (holder.kind !== 'star') setRotatingWith(holder.name);
  }
  game.camera = add(system.position, scale(add(holder.fromSunKm, offsetKm), 1 / KM_PER_PC));
  const coRotating = rotatingWith === holder.name;
  solarFrame = { holder: holder.name, offsetKm, coRotating, localKm: coRotating ? toBodyLocal(holder, offsetKm) : null, camera: game.camera, landed, landingArmed: landingArmed && !touchedDown, body: holder };
  if (!menu) agency.followCamera(shipFromSunKm, add(holder.fromSunKm, offsetKm));
  if (withinSystem(system, game.camera)) return;
  if (agency.aboard()) showStatus(`The rocket is ${(SYSTEM_REACH_PC * LY_PER_PC).toFixed(2)} light-years out, and the game doesn't fly rockets between stars. To start again, press Back to the launch pad in Settings.`, 15);
  solarFrame = null;
}

function turnWithSpin(before, after) {
  if (aim || glide || warp || photo?.running) return;
  const carried = (vector) => fromBodyLocal(after, toBodyLocal(before, vector));
  if (!subtract(after.meridian, before.meridian).some(Boolean)) return;
  game.ship = orthonormal(carried(game.ship.forward), carried(game.ship.up));
  agency.turnChaseCameraWith(carried);
  game.basis = agency.outside() ? agency.outsideBasis() : viewBasis(game.ship, game.head);
}

let groundPatches = null;
const STANDING_SHADOWS_WITHIN_KM = 0.5;

const whirlsLastAWhile = () => passesSlowerThan(WHIRLS_ARE_GONE_AT_RATE);

function tornadoNear({ body, settings, cameraLocalKm, frame }) {
  if (body.name !== 'Earth' || !settings.clouds || !whirlsLastAWhile()) return null;
  const ms = solarBodiesPlacedMs;
  const tornado = tornadoes.nearestTo(frame.up, ms);
  if (!tornado) return null;
  const upLocal = tornado.upAt(ms);
  const awayKm = Math.hypot(...subtract(scale(upLocal, body.radiusKm), cameraLocalKm));
  if (awayKm > TORNADO_MATTERS_WITHIN_KM) return null;
  const footRadiusKm = footOfWhirlKm(tornado);
  const footLocalKm = scale(upLocal, footRadiusKm);
  return {
    ...tornado,
    atMs: ms,
    upLocal,
    footLocalKm,
    offsetKm: fromBodyLocal(body, subtract(footLocalKm, cameraLocalKm)),
    inClouds: tornado.inCloudsAt(ms),
    clearingLocal: tornado.clearingAt(ms),
    heightM: Math.max(LOWEST_FUNNEL_KM, settings.clouds.baseKm + INTO_CLOUD_BASE_KM + body.radiusKm - footRadiusKm) * 1000,
    reachedGround: tornado.reachedGroundAt(ms),
    thinned: tornado.thinnedAt(ms),
    overWater: overWater(body, fromBodyLocal(body, footLocalKm)),
    sunLocal: toBodyLocal(body, sunwardSeen(body)),
  };
}

function showerNear({ body, cameraLocalKm, frame }) {
  if (!passesSlowerThan(SHOWERS_ARE_GONE_AT_RATE)) return null;
  const ms = solarBodiesPlacedMs;
  const shower = titanShowers.nearestTo(frame.up, ms);
  if (!shower) return null;
  const footLocalKm = scale(shower.up, footOfShowerKm(shower));
  if (Math.hypot(...subtract(footLocalKm, cameraLocalKm)) > SHOWERS_MATTER_WITHIN_KM) return null;
  const underCloud = Math.hypot(...cameraLocalKm) < Math.hypot(...footLocalKm) + SHOWER_BASE_KM;
  return { shower, ms, footLocalKm, sunLocal: toBodyLocal(body, sunwardSeen(body)), rainHere: underCloud ? rainOnPlace(shower, frame.up, ms) : 0 };
}

function titanWeather(seen) {
  if (seen.body.name !== 'Titan') return { shower: null, wetPatches: [] };
  const heightKm = Math.max(0, Math.hypot(...seen.cameraLocalKm) - seen.body.radiusKm);
  const reachKm = Math.min(SHOWERS_MATTER_WITHIN_KM, HILLS_SEEN_BEYOND_HORIZON_KM + Math.sqrt(2 * seen.body.radiusKm * heightKm));
  return { shower: seen.settings.air ? showerNear(seen) : null, wetPatches: titanShowers.wetPatchesNear(seen.frame.up, solarBodiesPlacedMs, reachKm) };
}

function groundSlopeUnder(body, up, reachKm) {
  const groundKm = (axis, toward) => lowestDistanceKm(body, fromBodyLocal(body, scale(normalize(add(up, scale(axis, (toward * reachKm) / body.radiusKm))), body.radiusKm)));
  return eastAndNorthAt(up).map((axis) => (groundKm(axis, 1) - groundKm(axis, -1)) / (2 * reachKm));
}

function dustDevilsNear({ body, settings, cameraLocalKm, frame }) {
  if (body.name !== 'Mars' || !settings.air || !whirlsLastAWhile() || frame.altitudeKm > DUST_DEVILS_SEEN_BELOW_KM) return null;
  const ms = solarBodiesPlacedMs;
  const { blowing, tracks } = dustDevils.around(frame.up, ms);
  return {
    atMs: ms,
    sunLocal: toBodyLocal(body, sunwardSeen(body)),
    blowing: blowing.map((devil) => {
      const upLocal = devil.upAt(ms);
      const footRadiusKm = footOfWhirlKm(devil);
      const footLocalKm = scale(upLocal, footRadiusKm);
      const near = Math.hypot(...subtract(footLocalKm, cameraLocalKm)) < DUST_DEVIL_STANDS_ON_SLOPE_WITHIN_KM;
      return { ...devil, upLocal, footLocalKm, groundSlope: near ? groundSlopeUnder(body, upLocal, (1.5 * devil.radiusM) / 1000) : LEVEL, alongLocal: devil.along, blows: devil.blowsAt(ms), offsetKm: fromBodyLocal(body, subtract(footLocalKm, cameraLocalKm)) };
    }),
    tracks: tracks.map((devil) => ({ ...devil, travelledM: devil.travelledM(ms), leftShare: devil.trackLeftAt(ms) })),
  };
}

function groundInView(bodies) {
  if (!solarFrame) return null;
  const holder = bodyNamed(solarFrame.holder);
  const body = holder.kind === 'craft' ? bodyNamed(holder.parent) : holder;
  const found = groundFor(body);
  if (!found || !shownNow({ body })) return null;
  const settings = visibility.atmospheres ? found : groundWithoutAir(found);
  const cameraLocalKm = solarFrame.coRotating && body === holder ? solarFrame.localKm : toBodyLocal(body, subtract(cameraFromSunKm(), body.fromSunKm));
  const frame = groundFrame(cameraLocalKm, body.radiusKm);
  const highest = settings.viewFromKm ?? Math.min(GROUND_VIEW_SHARE_OF_RADIUS * body.radiusKm, GROUND_VIEW_HIGHEST_KM);
  const altitudeKm = frame.altitudeKm - mappedHeightKm(settings, frame.up);
  if (altitudeKm > highest) return null;
  const fullyGround = highest * GROUND_VIEW_FULL_SHARE_OF_HIGHEST;
  const blend = Math.min(1, Math.max(0, (highest - altitudeKm) / (highest - fullyGround)));
  const aboveGroundKm = Math.max(0, Math.hypot(...cameraLocalKm) - lowestDistanceKm(body, fromBodyLocal(body, cameraLocalKm)));
  const seen = { body, settings, cameraLocalKm, frame, aboveGroundKm, blend: blend * blend * (3 - 2 * blend) };
  const { tanHalf, pixelAngle } = eyeView();
  const star = nearestStar(bodies);
  const disc = star && sunDiscSeen(star);
  const standing = solarCraft.filter((craft) => craft.landed && craft.parent === body.name && Math.hypot(...subtract(craft.localKm, cameraLocalKm)) < STANDING_SHADOWS_WITHIN_KM);
  return { ...seen, standing, tornado: tornadoNear(seen), dustDevils: dustDevilsNear(seen), ...titanWeather(seen), splashes: agency.splashesOn(body), ...groundPatches.visible(seen, { basis: { right: toBodyLocal(body, game.basis.right), up: toBodyLocal(body, game.basis.up), forward: toBodyLocal(body, game.basis.forward) }, tanHalf, pixelAngle, sun: toBodyLocal(body, sunwardSeen(body)), sunDisc: star && { ...disc, toward: toBodyLocal(body, disc.toward) }, ms: simNow() }) };
}

function bodiesInView() {
  if (!solarFrame) return null;
  return seenFromCamera(solarBodies)
    .map(withFlash)
    .sort((a, b) => Math.hypot(...a.offsetKm) - Math.hypot(...b.offsetKm));
}

const daylightEverywhere = () => cheats.daylight && agency.rocketOn();

const litTowardCamera = (entry) => (entry.body.kind === 'star' ? entry : { ...entry, body: { ...entry.body, sunward: normalize(scale(entry.offsetKm, -1)), eclipsers: [], sunlitShare: entry.body.lightShare ?? 1 } });

const SUN_DOWN_BELOW_SHARE = 0.5;

const litOppositeSunWhenDown = (entry) => {
  const { sunward, sunlitShare } = entry.body;
  return { ...entry, body: { ...entry.body, sunward: sunlitShare < SUN_DOWN_BELOW_SHARE ? scale(sunward, -1) : sunward, sunlitShare: 1 } };
};

const sunwardSeen = (body) => (daylightEverywhere() ? normalize(subtract(cameraFromSunKm(), body.fromSunKm)) : body.sunward);

const craftLit = (craft) => (daylightEverywhere() ? craft.map(litOppositeSunWhenDown) : craft);

function bodiesShown() {
  const seen = bodiesInView()?.filter(shownNow);
  const lit = daylightEverywhere() ? seen?.map(litTowardCamera) : seen;
  return visibility.atmospheres ? lit : lit?.map((entry) => ({ ...entry, body: bodyWithoutAir(entry.body) }));
}

const beamSweepsCamera = ({ body, offsetKm }) => beamHereFor(body.pulsar, systemOf(body), () => offsetKm)();
const FLASHING_PULSARS = PULSAR_HOSTS.filter(({ star }) => star.pulsar.visiblePulses);
const flashOf = (pulsar) => pulsar && flashesNow.find(({ system }) => system.star.pulsar === pulsar)?.flash;
const withFlash = (entry) => {
  const flash = flashOf(entry.body.pulsar);
  return flash ? { ...entry, flash } : entry;
};

let flashesNow = [];
let flashFromMs = simNow();
function refreshFlashes() {
  const [fromMs, toMs] = [flashFromMs, simNow()];
  flashFromMs = toMs;
  const sweptBy = (system) => beamHereFor(system.star.pulsar, system, () => subtract(system.position, game.camera))();
  flashesNow = longExposureShown() ? [] : FLASHING_PULSARS.filter(sweptBy).map((system) => ({ system, flash: visibleFlash(system.star.pulsar, fromMs, toMs) }));
}

function hostEyeStar() {
  if (!solarFrame) return null;
  const host = solarBodies.find((body) => body.kind === 'star' && !body.orbit);
  const star = host ? Array.prototype.indexOf.call(eyeStars.names, host.name) : -1;
  return star >= 0 ? { star, offsetPc: scale(seenFromCamera([host])[0].offsetKm, 1 / KM_PER_PC) } : null;
}

function hostBehindLineup() {
  const host = hostEyeStar();
  return host && { ...host, offsetPc: scale(lineupSeen.starOffsetKm, 1 / KM_PER_PC) };
}

function flashingEyeStar() {
  const [flashing] = flashesNow;
  const star = flashing && Array.prototype.indexOf.call(eyeStars.names, flashing.system.catalogueStar.name);
  return star >= 0 ? { star, ...flashing.flash } : null;
}

const soundHeard = (toggle) => toggle.checked && realTime() && solarFrame && !menu && document.visibilityState === 'visible';
const heardPulsars = () => (soundHeard(pulsarSoundToggle) ? seenFromCamera(solarBodies).filter((entry) => entry.body.pulsar && !entry.body.pulsar.radioQuiet && beamSweepsCamera(entry)).map(({ body }) => body.pulsar) : []);

function seenFromCamera(bodies) {
  const here = add(bodyNamed(solarFrame.holder).fromSunKm, solarFrame.offsetKm);
  return bodies.map((body) => ({ body, offsetKm: subtract(body.fromSunKm, here) }));
}

const craftInView = () => (solarFrame ? seenFromCamera(solarCraft) : []);

function lightningSeen(shown, passedSeconds) {
  if (!visibility.lightning || !visibility.atmospheres || lineup || !shown) return null;
  const earth = shown.find(({ body }) => body.name === 'Earth');
  if (!earth || Math.hypot(...earth.offsetKm) > LIGHTNING_SEEN_WITHIN_KM) return giantLightningSeen(shown, passedSeconds);
  const { body, offsetKm } = earth;
  const cameraLocalKm = toBodyLocal(body, scale(offsetKm, -1));
  const flashes = thunderstorms.flashesSeenFrom(cameraLocalKm, {
    ms: simNow(),
    passedSeconds,
    cloudTurn: body.cloudTurn,
    sunLocal: toBodyLocal(body, body.sunward),
    hurricanes: body.storms ?? [],
    land: groundMaps.get('Earth')?.land ?? null,
    stormCellsIn: whirlsLastAWhile() ? tornadoes.stormCellsIn : () => NO_CELLS,
  });
  return { body, offsetKm, cameraLocalKm, flashes };
}

function giantLightningSeen(shown, passedSeconds) {
  const giant = shown.find(({ body, offsetKm }) => hasLightning(body) && Math.hypot(...offsetKm) < GIANT_LIGHTNING_SEEN_WITHIN_KM);
  if (!giant) return null;
  const { body, offsetKm } = giant;
  const cameraLocalKm = toBodyLocal(body, scale(offsetKm, -1));
  const flashes = giantLightning.flashesSeenFrom(body, cameraLocalKm, { ms: simNow(), passedSeconds, sunLocal: toBodyLocal(body, body.sunward) });
  return { body, offsetKm, cameraLocalKm, flashes };
}

function hearThunder(lightning) {
  if (!soundHeard(thunderSoundToggle)) thunder.silence();
  else if (lightning?.body.name === 'Earth') thunder.hear(lightning.flashes, Math.max(0, Math.hypot(...lightning.cameraLocalKm) - lightning.body.radiusKm));
}

let skyStale = true;
let skySharp = false;
function viewChanged() {
  skyStale = true;
  skySharp = false;
  if (photo && !photo.running && !photo.telescope) closePhoto();
}

let basisLastFrame = null;
let turnSinceSharpSky = 0;

const turnBetween = (before, after) => Math.max(...['forward', 'up'].map((axis) => Math.hypot(...subtract(after[axis], before[axis]))));

function redrawTurnedSky() {
  const turn = basisLastFrame ? turnBetween(basisLastFrame, game.basis) : 0;
  basisLastFrame = game.basis;
  turnSinceSharpSky += turn;
  const seenTurn = TURN_SEEN_PIXELS * (fieldHeight / view.height);
  if (turn * TURN_FRAMES_TO_SHARPEN > seenTurn) skyStale = true;
  if (!skyStale && turnSinceSharpSky <= seenTurn) return;
  skySharp = false;
  turnSinceSharpSky = 0;
}

const longExposureShown = () => game.mode.longExposure && longExposureToggle.checked;

function setLongExposure(shown) {
  longExposureToggle.checked = shown;
  skySharp = false;
}

function nextSkyRedraw() {
  if (skyStale) {
    skyStale = false;
    return { skyResolution: SKY_RESOLUTION_MOVING, skySharpening: false };
  }
  if (!skySharp) {
    skySharp = true;
    return { skyResolution: longExposureShown() ? SKY_RESOLUTION_PHOTO : SKY_RESOLUTION_STILL, skySharpening: true };
  }
  return { skyResolution: 0, skySharpening: false };
}

function nearestStarPc(stars) {
  let nearest = Infinity;
  for (let i = STAR_DISTANCE; i < stars.precise.length; i += STAR_FLOATS) nearest = Math.min(nearest, stars.precise[i]);
  return nearest;
}

const deepestShown = () => EYE_LIMIT + (longExposureShown() ? PHOTO_DEPTH_MAGNITUDES : 0);
const eyeGathering = (camera, deepest = EYE_LIMIT) => ({ camera, limit: EYE_LIMIT, deepest, budget: EYE_BUDGET, armMap, nebulae, galaxies, nearby });
const gatherEyeStars = (camera) => gatherStars(eyeGathering(camera));
const regatherDistancePc = () => Math.min(REGATHER_DISTANCE, Math.max(SHORTEST_REGATHER_DISTANCE, REGATHER_SHARE_OF_NEAREST_STAR * eyeNearestStarPc));

function starFrom({ kind, key, position, absolute }) {
  if (kind === KIND.catalogue) return { ...key, kind };
  const star = (kind === KIND.field && fieldStarSeenAt(position, absolute, armMap)) || (kind === KIND.galaxy && galaxyStarSeenAt(position, absolute, galaxies));
  return star ? { ...star, kind } : null;
}

function meetStarsWithin(reachPc) {
  if (eyeNearestStarPc > reachPc) return;
  const { count, precise, kinds, keys } = eyeStars;
  for (let i = 0; i < count; i++) {
    const at = i * STAR_FLOATS;
    if (precise[at + STAR_DISTANCE] > reachPc) continue;
    const star = starFrom({ kind: kinds[i], key: keys[i], position: add(eyeAnchor, starOffsetAt(eyeStars, i)), absolute: precise[at + 3] });
    if (star) systemAround(star);
  }
}

function showGatheredStars(gathered) {
  showStars(gathered);
  eyeNearestStarPc = nearestStarPc(eyeStars);
  if (game.mode.solarSystem) {
    meetStarsWithin(SYSTEM_REACH_PC + regatherDistancePc());
    blackHolesWithin(game.camera, SYSTEM_REACH_PC + regatherDistancePc(), armMap).forEach(systemAround);
  }
}

function refreshEyeStars(now) {
  if (!nearby.length || glide || starGatherer.busy) return;
  const drift = eyeAnchor ? Math.hypot(...subtract(subtract(game.camera, eyeAnchor), carriedSinceGather())) : Infinity;
  const aged = eyeStars && Math.abs(starYears() - eyeStars.years) > REGATHER_YEARS;
  const redepth = eyeStars && eyeStars.deepest !== deepestShown();
  if (eyeStars && (now - eyeGatheredAt < REGATHER_INTERVAL || (!aged && !redepth && drift < regatherDistancePc()))) return;
  eyeGatheredAt = now;
  const anchor = [...game.camera];
  if (!eyeStars || aged) {
    showGatheredStars({ anchor, stars: gatherEyeStars(anchor) });
    return;
  }
  const gatheredIn = { system, position: system.position };
  const shownBefore = starsShown;
  starGatherer.gather(eyeGathering(anchor, deepestShown()), (stars) => {
    if (glide || starsShown !== shownBefore || system !== gatheredIn.system) return;
    showGatheredStars({ anchor, stars });
    eyeGatheredIn = gatheredIn;
  });
}

function eyeView() {
  return {
    camera: game.camera,
    basis: game.basis,
    tanHalf: eyeTanHalf(),
    pixelAngle: fieldHeight / view.height,
    anchorShift: subtract(game.camera, eyeAnchor),
  };
}

const warpPictures = createLoadOnce(() =>
  loadWarpOptics('data/warp-optics.bin')
    .then((optics) => {
      warpOptics = optics;
      renderer.loadWarpTable(optics);
    })
    .catch(() => showStatus('The view from a warp bubble failed to load; the ship cannot warp.')));

const spacecraftPaths = createLoadOnce(() =>
  loadSpacecraft(new URL('data/', window.location.href), groundFor).catch(() => showStatus('Spacecraft paths failed to load; only landers and rovers show.')));

const earthSky = createLoadOnce(() => {
  const planets = new URL('data/planets/', window.location.href);
  const stormTracks = loadStormTracks(planets).catch(() => showStatus('The storm tracks failed to load; Earth shows no hurricanes.'));
  return Promise.all([
    Promise.all([loadCloudMap(planets, CLOUD_MAP_SIZE), stormTracks])
      .then(([images]) => {
        renderer.loadCloudMap(images);
        thunderstorms.readClouds(images);
        tornadoes.readTowers(thunderstorms.towers());
      })
      .catch(() => showStatus("Earth's cloud map failed to load; Earth shows no clouds.")),
    loadCityLights(planets, renderer.widestTexture)
      .then((image) => renderer.loadCityLights(image))
      .catch(() => showStatus("Earth's city lights failed to load; its night side stays dark.")),
  ]);
});

function loadForSailing() {
  warpPictures.start();
  spacecraftPaths.start();
}

function loadForApproached(bodies) {
  const mapped = bodies.filter(({ map }) => map).map(({ name }) => name);
  mapSlots?.approach(mapped);
  if (mapped.includes('Earth')) earthSky.start();
  loadCloudMapsOf(bodies, SIMULATED_CLOUD_SIZE, (layer, image) => renderer.loadSimulatedClouds(layer, image), () => showStatus('A cloud map failed to load; some planets show no clouds.'));
}

function loadPictures() {
  return Promise.allSettled([
    loadMappedDust(new URL('data/dust/', window.location.href))
      .then((dust) => renderer.loadMappedDust(dust))
      .catch(() => showStatus('The 3D dust map failed to load; dust near the Sun is made up.')),
    loadRingProfile(new URL('data/rings/', window.location.href))
      .then((profile) => renderer.loadRingProfile(profile))
      .catch(() => showStatus("Saturn's ring profile failed to load; its rings are hidden.")),
  ]);
}

function refurnish() {
  renderer.hideLayers(hiddenLayers());
  renderer.filterSunlight(solarFilterOn());
  forgetCloudMaps();
  inventedGround = null;
  groundPatches.rebuild();
  return Promise.all([loadPictures(), warpPictures.repeat(), earthSky.repeat(), mapSlots.refill()]);
}

function putMovesOffBy(ms) {
  for (const timed of [warp, intro, aim]) if (timed) timed.startedAt += ms;
  if (glide) glide.steppedAt += ms;
}

async function renewPicture() {
  drawing = false;
  cancelAnimationFrame(nextFrame);
  holdTime(lastFrameDoneMs);
  const heldFrom = lastFrame;
  letGo();
  pulsarSound.hear([]);
  thunder.silence();
  const photoLost = Boolean(photo);
  closePhoto();
  mapSlots.ignoreFetching();
  showGraphicsLost();
  await makeRenderer(refurnish);
  if (rendererProblem) {
    showGraphicsGone(rendererProblem);
    return;
  }
  putMovesOffBy(performance.now() - heldFrom);
  if (warp) renderer.captureSkyCube({ camera: game.camera, nebulae, stars: eyeStars });
  eyeStarsChanged = true;
  viewChanged();
  if (photoLost) showStatus('The browser took the graphics away, and the photo with them.', 6);
  awaitGround();
  startDrawing();
  onceDrawn(releaseTime);
}

const onceDrawn = (then) => requestAnimationFrame(() => requestAnimationFrame(() => {
  if (!drawing) return;
  if (groundAwaited) {
    onceDrawn(then);
    return;
  }
  hideLoading();
  then?.();
}));

const GROUND_TAKES_AT_MOST_MS = 20000;
let groundAwaited = null;

function awaitGround() {
  groundAwaited = { since: null };
}

function groundComing(ground) {
  if (!agency.mayHitGround()) return false;
  if (ground) return !ground.finished;
  const body = bodyNamed(solarFrame.holder);
  return Boolean(body.ground || body.invented) && !groundFor(body) && !mapSlots.failedFor(body.name);
}

function coverComingGround(ground, now) {
  if (!groundAwaited) return;
  groundAwaited.since ??= now;
  if (!groundComing(ground) || now - groundAwaited.since > GROUND_TAKES_AT_MOST_MS) {
    groundAwaited = null;
    return;
  }
  if (!loadingShown()) onceDrawn();
  showGroundComing();
}

function startDrawing() {
  drawing = true;
  nextFrame = requestAnimationFrame(frame);
}

const prefersStillness = matchMedia('(prefers-reduced-motion: reduce)');
let lastFrame = performance.now();
let lastFrameDoneMs = Date.now();
function frame(now) {
  const seconds = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  stopOwnClock(rocketHeldStill());
  setStarYears(simYearsSinceJ2000());
  if (!intro && !game.over && game.mode.scored && !photo?.running && !warp && document.visibilityState === 'visible') game.clock += seconds;
  if (intro) advanceIntro(now);
  const warpView = warp ? advanceWarp(now) : null;
  if (aim) advanceAim(now);
  if (glide) advanceGlide(now);
  adaptation = adaptEyes(adaptation, warpView?.glareLux ?? 0, seconds);
  flightStep(seconds);
  if (menu) holdMenuView();
  followSolarSystem();
  settleLandingOnMap();
  inventGroundBelow();
  refreshEyeStars(now);
  refreshFlashes();
  if (telescopeShot && eyeStars) followTelescopeShot();
  if (lineupLeftBehind() || (lineup && lineupButton.hidden)) setLineup(false);
  if (eyeStars && !agency.editing()) {
    frameSeed = (frameSeed + 1) >>> 0;
    const view = eyeView();
    const shown = lineup ? lineupShown() : bodiesShown();
    const ground = lineup ? null : groundInView(shown);
    coverComingGround(ground, now);
    if (!menu) loadForSailing();
    loadForApproached(approachedBodies(shown, view.pixelAngle));
    const lightning = lightningSeen(shown, paused() ? 0 : seconds);
    hearThunder(lightning);
    redrawTurnedSky();
    renderer.renderEye({
      view,
      nebulae,
      stars: eyeStars,
      starsChanged: eyeStarsChanged,
      seed: frameSeed,
      ...nextSkyRedraw(),
      cockpit: { ...cockpitUniforms(game.ship), enabled: game.mode.cockpit && !agency.outside() },
      planet: intro?.planet ?? null,
      bodies: shown,
      atmospheres: visibility.atmospheres,
      flash: flashingEyeStar(),
      lightning,
      host: lineup ? hostBehindLineup() : hostEyeStar(),
      beyond: lineup ? null : seenThroughMouth(),
      craft: lineup ? [] : craftLit([...craftInView(), ...agency.inView()]),
      starlight: system.light,
      plumes: lineup ? null : plumeClock(simNow()),
      cloudSeconds: paused() || prefersStillness.matches ? 0 : seconds,
      rainFalls: !prefersStillness.matches,
      ground,
      warp: warpView,
      adaptation,
      longExposure: longExposureShown(),
      blurMotion: motionBlurToggle.checked && !warpView && !intro && !photo && !menu && !wentThrough,
    });
    eyeStarsChanged = false;
    wentThrough = false;
  }
  if (labelsShown() || selection || orbitsShown() || agency.rocketOn() || lineup) refreshGuides(now);
  pulsarSound.hear(heardPulsars());
  placeCrosshair();
  $('[data-clock]').textContent = game.mode.scored ? formatClock(game.clock) : '';
  if (!agency.showInstruments()) {
    $('[data-speed-label]').textContent = 'Thrusters';
    $('[data-speed]').textContent = formatSpeed(game.speed);
    if (touchScreen.matches) showSpeedOnDial(game.speed, { slowest: game.mode.slowestSpeed, top: game.mode.topSpeed, label: formatSpeed(game.speed) });
  }
  if (game.mode.solarSystem) showSimTime(now);
  showCompanionButtons();
  $('[data-energy]').textContent = !game.mode.scored ? 'unlimited' : `${formatWarpTime(game.energy)} (${formatLightYears(Math.max(0, game.energy))})`;
  lastFrameDoneMs = Date.now();
  nextFrame = requestAnimationFrame(frame);
}

function placeCrosshair() {
  const cannotFly = menu || intro || photo || warp || game.over || !atlasFrame.hidden || agency.editing();
  const spot = cannotFly ? null : spotOnStage(game.ship.forward);
  crosshair.hidden = !spot;
  if (spot) crosshair.style.transform = `translate(${spot.x}px, ${spot.y}px)`;
}

function clearGuides() {
  guides.getContext('2d').clearRect(0, 0, guides.width, guides.height);
}

function refreshGuides(now) {
  const ratio = window.devicePixelRatio || 1;
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  if (guides.width !== Math.round(width * ratio) || guides.height !== Math.round(height * ratio)) {
    guides.width = Math.round(width * ratio);
    guides.height = Math.round(height * ratio);
  }
  const context = guides.getContext('2d');
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  if (photo || warp || !atlasFrame.hidden) return;
  if (lineupSeen) return drawLineupNames(context);
  if (orbitsShown() || mainOrbitsShown()) drawOrbitLines(context, width, height);
  if (labelsShown()) drawGuides(context, { camera: game.camera, basis: game.basis, tanHalf: eyeTanHalf(), width, height, bottom: aboveDock(height), nebulae, galaxies });
  if (selection) followSelection(context, now);
  if (selection?.destination?.craft) drawSelectedPath(context, width, height);
  agency.drawGuides(context, width, height);
}

function photoSize() {
  const width = Math.min(view.width, CAMERA.maxWidth);
  return { width, height: Math.round((width * view.height) / view.width) };
}

function toggleExposure() {
  if (photo?.running) {
    stopExposure();
    return;
  }
  if (intro || warp || outOfPlay() || !eyeStars) return;
  const { width, height } = photoSize();
  startExposure({
    pointing: { camera: [...game.camera], basis: { ...game.basis }, tanHalf: eyeTanHalf() },
    width,
    height,
    pixelAngle: fieldHeight / height,
    detector: CAMERA,
    seconds: Number(exposureSelect.value),
  });
  if (skyFillsPixels(photo)) showStatus('Even a 10 s frame fills the pixels here. The bright parts will show as white.', 6);
}

function startExposure({ pointing, width, height, pixelAngle, detector, seconds, signalUnitNanomaggiesPerArcsec2 = 1, bodies = null, telescope = null }) {
  const electronsPerUnit = detector.electronsPerNanomaggy * (pixelAngle * ARCSEC_PER_RADIAN) ** 2 * signalUnitNanomaggiesPerArcsec2;
  const samples = renderer.exposeCamera({
    view: { ...pointing, pixelAngle, anchorShift: subtract(pointing.camera, eyeAnchor) },
    nebulae,
    stars: eyeStars,
    width,
    height,
    electronsPerNanomaggy: detector.electronsPerNanomaggy,
    electronsPerUnit,
    psfPixels: detector.psfPixels,
    bodies,
    cockpit: { ...cockpitUniforms(game.ship), enabled: false },
  });
  photo = {
    pointing,
    width,
    height,
    signal: measureSignal(samples),
    electronsPerUnit,
    detector,
    telescope,
    frames: 0,
    target: Math.round(seconds / detector.frameSeconds),
    running: true,
    timer: setInterval(exposeFrame, CAMERA.realSecondsPerFrame * 1000),
  };
  game.exposures += 1;
  nameExposureButtons(true);
  photoFrame.classList.toggle('fh-telescope', Boolean(telescope));
  atlasFrame.hidden = true;
  clearGuides();
  exposeFrame();
}

function nameExposureButtons(running) {
  nameButton(exposeButton, running ? 'Stop photo' : 'Photo', running ? 'stop' : 'photo');
  nameButton(telescopeButton, running && photo?.telescope ? 'Stop' : 'Telescope', running && photo?.telescope ? 'stop' : 'photo');
}

function exposeFrame() {
  photo.frames += 1;
  if (game.mode.scored && !game.over) game.clock += photo.detector.frameSeconds;
  developPhoto();
  photoFrame.hidden = false;
  if (photo.frames >= photo.target) stopExposure();
}

function stopExposure() {
  clearInterval(photo.timer);
  photo.running = false;
  nameExposureButtons(false);
  developPhoto();
}

function closePhoto() {
  if (photo) clearInterval(photo.timer);
  photo = null;
  photoFrame.hidden = true;
  nameExposureButtons(false);
}

const TELESCOPE_ALIGNED_RADIANS = LORRI.fieldRadians / LORRI.pixels;
const telescopeTanHalf = Math.tan(LORRI.fieldRadians / 2);

function telescopeDirection() {
  const offset = selection?.locate();
  return offset ? normalize(offsetFromShipKm(offset)) : null;
}

function useTelescope() {
  if (photo?.running) {
    stopExposure();
    return;
  }
  if (!agency.carriesTelescope()) return;
  if (!agency.telescopePowered()) {
    showStatus('LORRI needs 5.8 W and the rocket has none to give. Add a solar panel, battery or RTG in the assembly building.', 8);
    return;
  }
  if (!selection) {
    showStatus('Select a target for the telescope first: type its name under Select, or click it.', 6);
    return;
  }
  if (selection.kind === 'body' && selection.body.kind === 'star') {
    showStatus('LORRI never looked at the Sun: its light would burn out the camera.', 6);
    return;
  }
  const { title } = describePick(selection);
  telescopeShot = { title, seconds: Number(telescopeExposureSelect.value) };
  agency.pointTelescope(telescopeDirection);
  showStatus(`Turning the telescope to ${title}…`, 4);
}

function refuseGroundedTelescope() {
  telescopeShot = null;
  agency.dropTelescopeAim();
  showStatus('LORRI is fixed to the rocket, and a rocket standing on the ground can\'t turn. Launch first, or pick a target where the rocket already points.', 8);
}

function followTelescopeShot() {
  const left = agency.telescopeAimLeft();
  if (left === null || !agency.carriesTelescope()) {
    telescopeShot = null;
    return;
  }
  if (left > TELESCOPE_ALIGNED_RADIANS) {
    if (Number.isFinite(left) && agency.standingOnGround()) refuseGroundedTelescope();
    return;
  }
  const { title, seconds } = telescopeShot;
  telescopeShot = null;
  agency.dropTelescopeAim();
  const shipFromEyeKm = agency.shipFromEyeKm();
  const pointing = { camera: add(game.camera, scale(shipFromEyeKm, 1 / KM_PER_PC)), basis: { right: game.ship.right, up: game.ship.up, forward: game.ship.forward }, tanHalf: [telescopeTanHalf, telescopeTanHalf] };
  const pixelAngle = LORRI.fieldRadians / LORRI.pixels;
  const seen = (bodiesShown() ?? []).map((entry) => ({ ...entry, offsetKm: subtract(entry.offsetKm, shipFromEyeKm) }));
  const bodies = bodiesInFrame(seen, { ...pointing, pixelAngle });
  career.photographed(bodies.resolved.map(({ body }) => body.name));
  startExposure({
    pointing,
    width: LORRI.pixels,
    height: LORRI.pixels,
    pixelAngle,
    detector: { ...LORRI, frameSeconds: telescopeFrameSeconds(seconds) },
    seconds,
    signalUnitNanomaggiesPerArcsec2: TELESCOPE_SIGNAL_UNIT_NANOMAGGIES_PER_ARCSEC2,
    bodies,
    telescope: { title },
  });
}

function photoCaptionText(frames, seconds) {
  if (photo.telescope) {
    const shot = `${LORRI.name} · ${photo.telescope.title} · ${formatExposure(seconds)}${frames > 1 ? ` in ${count(frames, 'frame')}` : ''}`;
    return photo.running ? `Exposing… ${shot}.` : `${shot}. Turn or move to return to your eyes.`;
  }
  const progress = `${count(frames, 'frame')} × ${CAMERA.frameSeconds} s = ${formatClock(seconds)}`;
  return photo.running ? `Exposing… ${progress}. Ship frozen until it ends.` : `${progress}. Move or look to return to your eyes.`;
}

function developPhoto() {
  const { width, height, frames, signal, electronsPerUnit, detector } = photo;
  const seconds = frames * detector.frameSeconds;
  const pixels = renderer.developCamera({
    electronsPerUnit,
    seconds,
    frames,
    seed: (game.seed * 7919 + frames * 104729 + game.exposures) >>> 0,
    ...levelsFor({ signal, seconds, frames, electronsPerUnit }, detector),
    stretch: Number(stretchInput.value),
    readNoise: detector.readNoise,
    dark: detector.dark,
    fullWell: detector.fullWell,
  });
  photoCanvas.width = width;
  photoCanvas.height = height;
  const context = photoCanvas.getContext('2d');
  context.putImageData(imageFromRows(pixels, width, height), 0, 0);
  if (labelsShown()) {
    drawGuides(context, { ...photo.pointing, width, height, nebulae, galaxies, fontSize: (GUIDE_FONT * width) / stage.clientWidth });
  }
  photoCaption.textContent = photoCaptionText(frames, seconds);
  $('[data-stretch-value]').textContent = stretchInput.value;
}

function claim(star) {
  if (outOfPlay()) return;
  if (!star) {
    showStatus('No star there.');
    return;
  }
  if (labelsShown()) {
    showStatus(describeStar(star), 8);
    return;
  }
  if (!game.mode.scored) {
    showStatus(star.kind === KIND.sun ? 'Yes, that is the Sun.' : 'Not the Sun. Show labels to see what it is.', 6);
    return;
  }
  if (star.kind === KIND.sun) {
    finish(true);
    return;
  }
  game.wrongClaims += 1;
  game.clock += WRONG_CLAIM_SECONDS;
  showStatus('Not the Sun. One hour added to the clock.');
}

function spotOnStage(offset) {
  const [tanX, tanY] = eyeTanHalf();
  const depth = dot(offset, game.basis.forward);
  if (depth <= 0) return null;
  return {
    x: ((dot(offset, game.basis.right) / depth / tanX) * 0.5 + 0.5) * stage.clientWidth,
    y: (0.5 - (dot(offset, game.basis.up) / depth / tanY) * 0.5) * stage.clientHeight,
  };
}

function nearestStarAt([x, y], reachPx) {
  if (!eyeStars) return null;
  const shift = subtract(game.camera, eyeAnchor);
  let nearest = null;
  for (let i = 0; i < eyeStars.count; i++) {
    const offset = subtract(starOffsetAt(eyeStars, i), shift);
    const spot = spotOnStage(offset);
    if (!spot) continue;
    const distance = Math.hypot(...offset);
    if (game.mode.cockpit && !throughWindow(game.ship, scale(offset, 1 / distance))) continue;
    if (eyeStars.precise[i * STAR_FLOATS + 3] + 5 * Math.log10(distance / 10) > deepestShown()) continue;
    const miss = Math.hypot(spot.x - x, spot.y - y);
    if (miss <= reachPx && (!nearest || miss < nearest.miss)) {
      nearest = { kind: eyeStars.kinds[i], key: eyeStars.keys[i], name: eyeStars.names[i], absolute: eyeStars.precise[i * STAR_FLOATS + 3], colour: eyeStars.precise[i * STAR_FLOATS + 4], distance, miss, offset };
    }
  }
  return nearest;
}

function stagePoint(clientX, clientY) {
  const box = view.getBoundingClientRect();
  return [clientX - box.left, clientY - box.top];
}

function claimInView(clientX, clientY, reachPx) {
  claim(nearestStarAt(stagePoint(clientX, clientY), reachPx));
}

const SELECTION_RING_PX = 12;
const SELECTION_COLOUR = '#9fd4ff';
const SELECTION_REFRESH_MS = 250;
const SELECTION_FONT = '13px "Trebuchet MS", sans-serif';
const LINEUP_NAME_GAP_PX = 6;
const LINEUP_NAME_LINE_PX = 16;
const LINEUP_NAME_SPACING_PX = 8;

function drawLineupNames(context) {
  const { seen, upright } = lineupSeen;
  context.save();
  context.font = SELECTION_FONT;
  context.fillStyle = SELECTION_COLOUR;
  context.textAlign = upright ? 'left' : 'center';
  context.textBaseline = upright ? 'middle' : 'top';
  const placed = [];
  for (const { body, nameAtKm } of seen) {
    const spot = nameAtKm && spotOnStage(nameAtKm);
    if (!spot) continue;
    const text = body.iauName ?? body.name;
    const width = context.measureText(text).width;
    const box = upright ? { left: spot.x + LINEUP_NAME_GAP_PX, middle: spot.y, width } : { left: spot.x - width / 2, middle: spot.y + LINEUP_NAME_GAP_PX + LINEUP_NAME_LINE_PX / 2, width };
    const clashes = () => placed.some((other) => other.left < box.left + box.width + LINEUP_NAME_SPACING_PX && box.left < other.left + other.width + LINEUP_NAME_SPACING_PX && Math.abs(other.middle - box.middle) < LINEUP_NAME_LINE_PX);
    while (clashes()) {
      if (upright) box.left += LINEUP_NAME_SPACING_PX;
      else box.middle += LINEUP_NAME_LINE_PX;
    }
    placed.push(box);
    context.fillText(text, upright ? box.left : box.left + width / 2, upright ? box.middle : box.middle - LINEUP_NAME_LINE_PX / 2);
  }
  context.restore();
}
const SUN_COLOUR_INDEX = 0.65;
const pickPanel = $('[data-pick]');
let selection = null;
let selectionShownAt = -Infinity;
let selectionLabel = '';

function discPixels(pick, offset) {
  if (pick.kind !== 'body') return 0;
  return (pick.body.radiusKm / KM_PER_PC / Math.hypot(...offset)) * (stage.clientHeight / 2 / eyeTanHalf()[1]);
}

function bodyOffsetPc(wanted) {
  const seen = [...(bodiesInView() ?? []), ...craftInView()].find(({ body }) => body.name === wanted.name);
  if (seen) return scale(seen.offsetKm, 1 / KM_PER_PC);
  if (!game.mode.solarSystem) return null;
  const { centre } = (wanted.kind === 'craft' ? craftNow(wanted) : placedNow(wanted)) ?? {};
  return centre ? subtract(centre, game.camera) : null;
}

const nebulaOffsetPc = (nebula) => {
  const delay = Math.hypot(...subtract(nebula.present, game.camera)) * LY_PER_PC;
  return subtract(positionSeenAt(nebula.present, [0, 0, 0], delay), game.camera);
};

const placedAt = (position) => () => subtract(position, game.camera);
const placedWith = (star) => () => subtract(star.position, game.camera);

function bodyPick(body) {
  return {
    kind: 'body',
    get body() {
      return (solarBodies && bodyNamed(body.name)) ?? placedNow(body);
    },
    locate: () => bodyOffsetPc(body),
    beamHere: body.pulsar && beamHereFor(body.pulsar, systemOf(body), () => bodyOffsetPc(body)),
    destination: bodyDestination(body),
  };
}

const beamHereFor = (pulsar, { star, position }, offsetPc) => () => beamReaches(pulsar, star.north, normalize(subtract(SUN_POSITION, position)), scale(offsetPc(), -1), simNow());

const nebulaPick = (nebula) => ({ kind: 'nebula', name: nebula.name, remnant: nebula.remnant, locate: () => nebulaOffsetPc(nebula), destination: nebulaDestination(nebula) });
const galaxyPick = (galaxy) => ({ kind: 'galaxy', name: galaxy.name, locate: placedAt(galaxy.centre), destination: galaxyDestination(galaxy) });
const sunPick = () => ({ kind: KIND.sun, name: 'Sun', absolute: SUN_ABSOLUTE, colour: SUN_COLOUR_INDEX, locate: placedAt(SUN_POSITION), destination: SUN_DESTINATION });

function craftPick(listed) {
  return {
    kind: 'body',
    get body() {
      return (solarBodies && bodyNamed(listed.name)) ?? craftNow(listed) ?? { ...listed, kind: 'craft' };
    },
    locate: () => bodyOffsetPc({ ...listed, kind: 'craft' }),
    destination: craftDestination(listed),
  };
}

function pickFor(destination) {
  const { subject } = destination;
  if (destination.craft) return craftPick(destination.craft);
  if (destination.whirl) return whirlPick(destination);
  if (destination.shower) return showerPick(destination);
  if (subject.kind === 'body') return bodyPick(subject.body);
  if (subject.kind === 'nebula') return { ...nebulaPick(subject.nebula), destination };
  if (subject.kind === 'galaxy') return { ...galaxyPick(subject.galaxy), destination };
  return subject.star.sun ? sunPick() : hostPick(subject.star.host);
}

function hostPick(name) {
  const system = systemNamed(name);
  const { catalogueStar, data, star } = system;
  const locate = placedWith(catalogueStar);
  return {
    ...catalogueStar,
    kind: catalogueStar.kind ?? KIND.catalogue,
    hostData: data,
    radiusKm: star.radiusKm,
    locate,
    beamHere: data.pulsar && beamHereFor(data.pulsar, system, locate),
    destination: starDestination(catalogueStar),
  };
}

const starBodyPick = (body) => (body.orbit ? bodyPick(body) : body.host ? hostPick(body.host) : sunPick());

function clickedStarPick(star) {
  if (star.kind === KIND.sun) return sunPick();
  const position = add(game.camera, star.offset);
  const found = starFrom({ ...star, position });
  if (found) return hostPick(systemAround(found).name);
  return unnamedStarPick({ position, kind: star.kind, name: star.name, absolute: star.absolute, colour: star.colour, home: star.key?.home });
}

function unnamedStarPick(unnamed) {
  const { position, kind, name, absolute, colour, home } = unnamed;
  return { kind, name, absolute, colour, key: home && { home }, unnamed, locate: placedAt(position), destination: plainStarDestination({ name: 'an unnamed star', position }) };
}

function planetStandingInFor(body, pixelsPerKm) {
  const planet = body.parent && bodyNamed(body.parent);
  if (!planet) return body;
  const orbitPx = Math.hypot(...subtract(body.fromSunKm, planet.fromSunKm)) * pixelsPerKm;
  return orbitPx < MOON_PICKABLE_ORBIT_PX ? planet : body;
}
function nearestWhirlOn(name, whirls) {
  const world = (system === SOLAR_SYSTEM && solarBodies && bodyNamed(name)) || placedNow({ name });
  const fromWorld = solarFrame && system === SOLAR_SYSTEM ? subtract(cameraFromSunKm(), world.fromSunKm) : subtract(game.camera, world.centre);
  return whirls.worthVisitingFrom(normalize(toBodyLocal(world, fromWorld)), simNow());
}

const nearestDustDevil = () => nearestWhirlOn('Mars', dustDevils);

function nearestTornado() {
  const found = nearestWhirlOn('Earth', tornadoes);
  if (!found) {
    mapSlots.approach(['Earth']);
    earthSky.start();
  }
  return found;
}

function nearestShower() {
  const titan = (system === SOLAR_SYSTEM && solarBodies && bodyNamed('Titan')) || placedNow({ name: 'Titan' });
  const fromTitan = solarFrame && system === SOLAR_SYSTEM ? subtract(cameraFromSunKm(), titan.fromSunKm) : subtract(game.camera, titan.centre);
  return titanShowers.worthVisitingFrom(normalize(toBodyLocal(titan, fromTitan)), simNow(), toBodyLocal(titan, titan.sunward));
}

function weatherOffsetPc(destination, middleKm) {
  const placed = solarFrame && craftAt(destination);
  if (!placed) return subtract(destination.target, game.camera);
  return scale(add(subtract(placed.fromSunKm, cameraFromSunKm()), middleKm(placed)), 1 / KM_PER_PC);
}

function whirlPick(destination) {
  return {
    kind: destination.subject.kind,
    whirl: destination.whirl,
    get nowMs() {
      return simNow();
    },
    locate: () => weatherOffsetPc(destination, middleOfWhirlKm),
    destination,
  };
}

function showerPick(destination) {
  return {
    kind: 'shower',
    shower: destination.shower,
    get nowMs() {
      return simNow();
    },
    locate: () => weatherOffsetPc(destination, middleOfShowerKm),
    destination,
  };
}

const SMALLEST_PICKABLE_CRAFT_PX = 2;
const listedCraft = ({ name }) => destinations().find((place) => place.craft?.name === name).craft;

function pickableAt([x, y], reachPx) {
  const star = nearestStarAt([x, y], reachPx);
  const picks = [];
  if (star) picks.push({ ...clickedStarPick(star), miss: star.miss });
  const pixelsPerTan = stage.clientHeight / 2 / eyeTanHalf()[1];
  for (const { body, offsetKm } of bodiesInView() ?? []) {
    const offset = scale(offsetKm, 1 / KM_PER_PC);
    const spot = spotOnStage(offset);
    if (!spot) continue;
    const distanceKm = Math.hypot(...offsetKm);
    const pixelsPerKm = pixelsPerTan / distanceKm;
    const discPx = body.radiusKm * pixelsPerKm;
    const miss = Math.max(0, Math.hypot(spot.x - x, spot.y - y) - discPx);
    if (miss <= reachPx) picks.push(Object.assign(body.kind === 'star' ? starBodyPick(body) : bodyPick(planetStandingInFor(body, pixelsPerKm)), { miss }));
  }
  for (const { body, offsetKm } of craftInView()) {
    const spot = spotOnStage(scale(offsetKm, 1 / KM_PER_PC));
    const discPx = (body.radiusKm * pixelsPerTan) / Math.hypot(...offsetKm);
    if (!spot || (discPx < SMALLEST_PICKABLE_CRAFT_PX && !craftMarked(body, offsetKm))) continue;
    const miss = Math.max(0, Math.hypot(spot.x - x, spot.y - y) - discPx);
    if (miss <= reachPx) picks.push({ ...craftPick(listedCraft(body)), miss });
  }
  const deepSky = [
    ...nebulae.map(nebulaPick),
    ...galaxies.map(galaxyPick),
  ];
  for (const place of deepSky) {
    const spot = spotOnStage(place.locate());
    if (!spot) continue;
    const miss = Math.hypot(spot.x - x, spot.y - y);
    if (miss <= reachPx) picks.push({ ...place, miss });
  }
  return picks.sort((a, b) => a.miss - b.miss)[0] ?? null;
}

function selectInView(clientX, clientY, reachPx) {
  choose(pickableAt(stagePoint(clientX, clientY), reachPx));
  if (!selection) clearSelection();
}

function clearSelection() {
  selection = null;
  pickPanel.hidden = true;
  clearGuides();
}

const recentButton = $('[data-recent-open]');
const recentPanel = $('[data-recent]');
const recentList = $('[data-recent-list]');
let remembered = null;

const plainData = (value) => JSON.parse(JSON.stringify(value));

function hostStarOf({ subject }) {
  const host = subject.body?.host ?? subject.star?.host;
  return host && plainData(systemNamed(host).catalogueStar);
}

const recipeFor = (pick) => (pick.unnamed ? { unnamed: pick.unnamed } : { name: pick.destination.name, star: hostStarOf(pick.destination) });

function rememberPick(pick, { title, kind }) {
  remembered = pick;
  const recipe = recipeFor(pick);
  rememberSelection({ id: recipe.unnamed ? recipe.unnamed.position.join() : recipe.name, title, kind, recipe });
  recentButton.disabled = false;
}

function pickFromRecipe({ name, star, unnamed }) {
  if (unnamed) return unnamedStarPick(unnamed);
  if (star) systemAround(revivedStar(star));
  const destination = destinationNamed(name);
  return destination && pickFor(destination);
}

const closeRecent = () => setRecentOpen(false);

function setRecentOpen(open) {
  if (open) closeOtherPanels(closeRecent);
  recentPanel.hidden = !open;
  recentButton.setAttribute('aria-expanded', String(open));
}

function recentEntry(entry) {
  const button = Object.assign(document.createElement('button'), { type: 'button' });
  button.append(Object.assign(document.createElement('strong'), { textContent: entry.title }), Object.assign(document.createElement('span'), { textContent: entry.kind }));
  button.addEventListener('click', () => selectRecent(entry));
  const item = document.createElement('li');
  item.append(button);
  return item;
}

function toggleRecent() {
  const opening = recentPanel.hidden;
  if (opening) recentList.replaceChildren(...recentSelections().map(recentEntry));
  setRecentOpen(opening);
}

function selectRecent({ title, recipe }) {
  closeRecent();
  let pick = null;
  try {
    pick = pickFromRecipe(recipe);
  } catch {}
  if (pick) choose(pick);
  else showStatus(`Could not find ${title} again.`);
}

function togglePickDetails({ currentTarget }) {
  currentTarget.setAttribute('aria-expanded', currentTarget.getAttribute('aria-expanded') !== 'true');
}

function showSelectionFacts() {
  const { title, kind, facts, note } = describePick(selection);
  if (selection !== remembered) rememberPick(selection, { title, kind });
  $('[data-pick-title]').textContent = title;
  $('[data-pick-kind]').textContent = kind;
  $('[data-pick-facts]').replaceChildren(
    ...facts.flatMap(([label, value]) => [Object.assign(document.createElement('dt'), { textContent: label }), Object.assign(document.createElement('dd'), { textContent: value })]),
  );
  $('[data-pick-note]').textContent = note ?? '';
  showMissionStart(selection.destination);
  pickPanel.hidden = false;
}

const missionStartButton = $('[data-pick-mission-start]');

function showMissionStart(destination) {
  const { craft } = destination;
  missionStartButton.hidden = !craft || !flightDates(craft);
  missionStartButton.textContent = craft?.on ? 'Timewarp to landing' : 'Timewarp to start of mission';
  $('[data-pick-warp]').disabled = isAbsent(destination);
}

function timewarpToMissionStart() {
  changeTime(() => playFrom(flightDates(selection.destination.craft).from));
  selectionShownAt = -Infinity;
}

const stillShown = (body, name) => (body.speculative ? speculationShown() : speculativeBodiesNow().some((other) => other.name === name));
const dismantled = ({ kind, destination }) => kind === 'body' && isSpeculative(destination.subject.body) && !stillShown(destination.subject.body, destination.name);

const offsetFromShipKm = (offsetPc) => subtract(scale(offsetPc, KM_PER_PC), agency.aboard() ? agency.shipFromEyeKm() : [0, 0, 0]);

function followSelection(context, now) {
  if (dismantled(selection)) {
    clearSelection();
    return;
  }
  const offset = selection.locate();
  if (offset) {
    selection.distanceKm = Math.hypot(...offsetFromShipKm(offset));
    selection.distance = selection.distanceKm / KM_PER_PC;
  }
  if (now - selectionShownAt >= SELECTION_REFRESH_MS) {
    showSelectionFacts();
    selectionLabel = offset ? `${describePick(selection).title} · ${formatDistance(selection.distance)}` : '';
    selectionShownAt = now;
  }
  if (!offset) return;
  const spot = spotOnStage(offset);
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  const bottom = aboveDock(height);
  context.strokeStyle = SELECTION_COLOUR;
  context.fillStyle = SELECTION_COLOUR;
  if (!spot || spot.x < 0 || spot.x > width || spot.y < 0 || spot.y > bottom) {
    context.font = SELECTION_FONT;
    drawEdgeArrow(context, { direction: edgeDirection(offset) }, width, height, selectionLabel, bottom);
    return;
  }
  if (discPixels(selection, offset) > SELECTION_RING_PX) return;
  context.beginPath();
  context.arc(spot.x, spot.y, SELECTION_RING_PX, 0, 2 * Math.PI);
  context.stroke();
}

function edgeDirection(offset) {
  const [tanX, tanY] = eyeTanHalf();
  const depth = dot(offset, game.basis.forward);
  const away = Math.max(Math.abs(depth), Number.EPSILON);
  const side = Math.sign(depth) || 1;
  return [(dot(offset, game.basis.right) / away / tanX) * side, (-dot(offset, game.basis.up) / away / tanY) * side];
}

function finish(found) {
  warp = null;
  game.over = true;
  const distance = Math.hypot(...subtract(SUN_POSITION, game.camera)) * LY_PER_PC;
  if (!found) faceDirection(subtract(SUN_POSITION, game.camera));
  $('[data-ending-title]').textContent = found ? 'Home found' : 'Lost in space';
  $('[data-ending-text]').textContent = found
    ? `You found the Sun from ${formatLightYears(distance)} away in ${formatClock(game.clock)}, with ${count(game.jumps, 'jump')}, ${count(game.exposures, 'exposure')} and ${count(game.wrongClaims, 'wrong claim')}.`
    : `The Sun was ${formatLightYears(distance)} away, at the centre of your view now.`;
  if (game.helpUsed) $('[data-ending-text]').textContent += ' Practice or Explore mode was used during this mission.';
  ending.hidden = false;
}

const fingers = createTwoFingerGesture({
  zoomBy(factor) {
    if (agency.outside()) agency.zoomCamera(1 / factor);
    else zoomBy(factor);
  },
  rollBy(angle) {
    if (warp || aim || glide || intro || menu || agency.aboard()) return;
    game.ship = turn(game.ship, 'forward', -angle);
    aimView();
  },
});
const handOf = ({ pointerType }) => (pointerType === 'touch' ? 'touch' : 'mouse');

let drag = null;
view.addEventListener('pointerdown', (event) => {
  if (photo?.running) return;
  view.focus();
  view.setPointerCapture(event.pointerId);
  if (fingers.put(event) > 1) {
    drag = null;
    return;
  }
  drag = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY, tap: !closeTouchPanels() };
});
view.addEventListener('pointermove', (event) => {
  fingers.move(event);
  if (!drag) return;
  const perPixel = fieldHeight / stage.clientHeight;
  const across = (event.clientX - drag.x) * perPixel;
  const down = (event.clientY - drag.y) * perPixel;
  if (agency.outside()) agency.swingCamera(across, down);
  else if (game.mode.dragSteersShip && !aim && !glide) {
    game.ship = turn(turn(game.ship, 'up', across), 'right', down);
    aimView();
  } else turnHead(-across, down);
  drag.x = event.clientX;
  drag.y = event.clientY;
});
view.addEventListener('pointerup', (event) => {
  const staying = fingers.lift(event);
  const tapped = drag?.tap && !warp && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < TAP_DISTANCE[handOf(event)];
  if (tapped && game.mode.picking) selectInView(event.clientX, event.clientY, PICK_RADIUS_PX[handOf(event)]);
  else if (tapped) claimInView(event.clientX, event.clientY, PICK_RADIUS_PX[handOf(event)]);
  drag = staying && { x: staying.x, y: staying.y, tap: false };
});
view.addEventListener('pointercancel', (event) => {
  fingers.lift(event);
  drag = null;
});
view.addEventListener(
  'wheel',
  (event) => {
    event.preventDefault();
    if (event.ctrlKey) {
      const pixels = Math.max(-MOST_WHEEL_PIXELS_PER_EVENT, Math.min(MOST_WHEEL_PIXELS_PER_EVENT, event.deltaY));
      zoomBy(Math.exp(-pixels * ZOOM_PER_WHEEL_PIXEL));
    } else if (agency.outside()) agency.zoomCamera(event.deltaY < 0 ? 0.8 : 1.25);
    else changeSpeed(event.deltaY < 0 ? 1.25 : 0.8);
  },
  { passive: false },
);

function changeSpeed(factor) {
  if (agency.aboard()) agency.throttleBy(factor);
  else game.speed = Math.min(game.mode.topSpeed, Math.max(game.mode.slowestSpeed, game.speed * factor));
}

const ZOOM_IN_KEYS = new Set(['Equal', 'NumpadAdd']);
const ZOOM_OUT_KEYS = new Set(['Minus', 'NumpadSubtract']);
const ZOOM_RESET_KEYS = new Set(['Digit0', 'Numpad0']);

function zoomWithKey(event) {
  if (event.ctrlKey || event.metaKey) return;
  if (ZOOM_IN_KEYS.has(event.code)) zoomBy(ZOOM_STEP);
  else if (ZOOM_OUT_KEYS.has(event.code)) zoomBy(1 / ZOOM_STEP);
  else if (ZOOM_RESET_KEYS.has(event.code)) resetZoom();
}

const FLIGHT_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyF', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
window.addEventListener('keydown', (event) => {
  if (!drawing || loadingShown()) return;
  if (event.target.closest?.('select, input, textarea')) return;
  if (agency.editing()) {
    if (event.code === 'Escape') agency.closeEditor();
    return;
  }
  if (menu) {
    if (event.code !== 'Escape') return;
    if (!menuRules.hidden) showMenuStep(menuModes);
    else if (menu.parked) resumeFromMenu();
    return;
  }
  if (intro) {
    event.preventDefault();
    if (intro.waiting) beginIntro();
    else endIntro();
    return;
  }
  if (FLIGHT_KEYS.has(event.code)) {
    held.add(event.code);
    event.preventDefault();
  } else if (agency.pressKey(event)) return;
  else if (event.code === 'KeyZ') changeSpeed(0.5);
  else if (event.code === 'KeyX') changeSpeed(2);
  else if (event.code === 'KeyT' && game.mode.interstellar) toggleExposure();
  else if (event.code === 'KeyT' && game.mode.rocket) agency.toggleSas();
  else if (event.code === 'KeyK' && game.mode.rocket) useTelescope();
  else if (event.code === 'KeyJ' && game.mode.interstellar) jump();
  else if (event.code === 'KeyC') pointShipWhereLooking();
  else if (event.code === 'KeyM' && game.mode.interstellar) toggleAtlas();
  else if (event.code === 'Comma' && game.mode.solarSystem) changeTime(game.mode.rocket ? slowerForward : slower);
  else if (event.code === 'Period' && game.mode.solarSystem) changeTime(game.mode.rocket ? fasterForward : faster);
  else if (event.code === 'Slash' && game.mode.solarSystem) changeTime(togglePause);
  else if (event.code === 'KeyO' && game.mode.solarSystem) visibilityMenu.toggle('orbits');
  else if (event.code === 'KeyU' && !lineupButton.hidden) setLineup(!lineup);
  else if (event.code === 'KeyH') setSolarFilter(!solarFilterOn());
  else if (event.code === 'KeyL' && game.mode.labels) setLabels(!labelsToggle.checked);
  else if (event.code === 'KeyP' && game.mode.longExposure) setLongExposure(!longExposureToggle.checked);
  else if (event.code === 'Escape') {
    if (panelIsSheet()) setSheet(false);
    closePhoto();
    atlasFrame.hidden = true;
    clearSelection();
  } else zoomWithKey(event);
});
window.addEventListener('keyup', (event) => held.delete(event.code));
window.addEventListener('blur', letGo);

document.querySelectorAll('[data-hold]').forEach((button) => {
  const key = button.dataset.hold;
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    held.add(key);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, () => held.delete(key));
});
const showSpeedOnDial = createSpeedDial($('[data-speed-dial]'), changeSpeed);
fieldOfViewInput.addEventListener('change', typeFieldOfView);
$('[data-zoom-reset]').addEventListener('click', resetZoom);
document.querySelector('[data-touch]').addEventListener('contextmenu', (event) => event.preventDefault());

let atlasDrawn = false;
function toggleAtlas() {
  if (!atlasDrawn && nearby.length) {
    drawAtlas($('[data-atlas]'), nebulae, catalogue, galaxies);
    atlasDrawn = true;
  }
  atlasFrame.hidden = !atlasFrame.hidden;
  if (!atlasFrame.hidden && photo && !photo.running) closePhoto();
  setTray(false);
}

photoCanvas.addEventListener('click', (event) => !photo?.running && !photo?.telescope && claimInView(event.clientX, event.clientY, PICK_RADIUS_PX[handOf(event)]));
$('[data-photo-close]').addEventListener('click', closePhoto);
$('[data-intro-skip]').addEventListener('click', endIntro);
introFrame.addEventListener('pointerdown', (event) => intro?.waiting && !event.target.closest('[data-intro-skip]') && beginIntro());
for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, unlockMusic, { capture: true });
musicToggle.checked = musicWanted();
musicToggle.addEventListener('change', () => setMusic(musicToggle.checked));
$('[data-atlas-close]').addEventListener('click', () => (atlasFrame.hidden = true));
$('[data-atlas-open]').addEventListener('click', toggleAtlas);
exposeButton.addEventListener('click', toggleExposure);
telescopeButton.addEventListener('click', useTelescope);
stretchInput.addEventListener('input', () => photo && developPhoto());
giveUpButton.addEventListener('click', () => {
  if (game.over) return;
  endIntro();
  if (game.mode.scored) {
    finish(false);
    return;
  }
  faceDirection(subtract(SUN_POSITION, game.camera));
});
$('[data-jump]').addEventListener('click', jump);
lineupButton.addEventListener('click', () => setLineup(!lineup));
solarFilterButton.addEventListener('click', () => setSolarFilter(!solarFilterOn()));
window.addEventListener('resize', () => {
  if (lineup) lineup.room = lineupRoom();
});
followButton.addEventListener('click', () => setFollowing(!following));
rotateButton.addEventListener('click', () => setRotatingWith(rotatingWith ? null : solarFrame?.holder ?? null));
timeButton.addEventListener('click', () => {
  setTray(false);
  timePanel.hidden = !timePanel.hidden;
  timeButton.setAttribute('aria-pressed', String(!timePanel.hidden));
  if (!timePanel.hidden) agency.closeBurnPanel();
});
$('[data-time-close]').addEventListener('click', () => timeButton.click());
$('[data-time-slower]').addEventListener('click', () => changeTime(game.mode.rocket ? slowerForward : slower));
$('[data-time-faster]').addEventListener('click', () => changeTime(game.mode.rocket ? fasterForward : faster));
$('[data-time-pause]').addEventListener('click', () => changeTime(togglePause));
$('[data-time-now]').addEventListener('click', () => changeTime(backToNow));
$('[data-time-undo-now]').addEventListener('click', () => changeTime(undoNow));
simDateInput.addEventListener('change', () => {
  const chosen = parseUtcMinute(simDateInput.value);
  if (Number.isFinite(chosen)) changeTime(() => jumpTo(chosen));
});
const moreButton = $('[data-more]');
const dock = $('[data-dock]');
const aboveDock = (height) => height - dock.offsetHeight;
const trayButton = $('[data-tray]');
const fullscreenButton = $('[data-fullscreen]');
const trayOpen = () => dock.classList.contains('fh-tray-open');
const sheetOpen = () => document.body.classList.contains('fh-sheet-open');
const panelIsSheet = () => touchScreen.matches || Boolean(game?.mode.rocket);
const showPanelState = () => moreButton.setAttribute('aria-expanded', String(panelIsSheet() ? sheetOpen() : studioPanelOpen()));
const panelTitle = $('[data-panel-title]');
const helpToggle = $('[data-help-toggle]');
const career = createCareer({
  playing: () => game.mode.rocket && agencyRules().missions,
  openButton: $('[data-missions-open]'),
  panel: $('[data-missions]'),
  list: $('[data-missions-list]'),
  title: $('[data-missions-title]'),
  money: $('[data-missions-money]'),
  announce: (text) => showStatus(text, 8),
});
const agency = createSpaceAgency({
  agencyRules,
  career,
  cheats,
  get rulesName() {
    return agencyRulesName;
  },
  get game() {
    return game;
  },
  get system() {
    return system;
  },
  get solarBodies() {
    return solarBodies;
  },
  get solarBodiesPlacedMs() {
    return solarBodiesPlacedMs;
  },
  get solarFrame() {
    return solarFrame;
  },
  set solarFrame(frame) {
    solarFrame = frame;
  },
  get selection() {
    return selection;
  },
  controlsTaken,
  aboveDock,
  aimView,
  awaitGround,
  bodyNamed,
  cameraTravels,
  clearGuides,
  edgeDirection,
  faceDirection,
  frameOffsetKm,
  fromBodyLocal,
  groundFor,
  groundUnderKm,
  guideScene,
  letGo,
  lowestDistanceKm,
  overWater,
  setRotatingWith,
  setTray,
  showStatus,
  spokenName,
  spotOnStage,
  formatSimDate,
  toBodyLocal,
  GROUND_CHECK_KM,
  LANDER_MARK_RAISED_RADII,
  SELECTION_FONT,
  timeButton,
  timePanel,
  view,
});


function setTray(open) {
  dock.classList.toggle('fh-tray-open', open);
  trayButton.setAttribute('aria-expanded', String(open));
}

function setSheet(open) {
  document.body.classList.toggle('fh-sheet-open', open);
  showPanelState();
}

function setHelp(open) {
  document.body.classList.toggle('fh-help-open', open);
  helpToggle.setAttribute('aria-expanded', String(open));
  helpToggle.textContent = open ? 'Hide help' : 'Help';
}

function closeTouchPanels() {
  const anyOpen = panelIsSheet() && (trayOpen() || sheetOpen());
  setTray(false);
  setSheet(false);
  return anyOpen;
}

trayButton.addEventListener('click', () => setTray(!trayOpen()));
helpToggle.addEventListener('click', () => setHelp(!document.body.classList.contains('fh-help-open')));
moreButton.addEventListener('click', () => {
  if (panelIsSheet()) {
    setTray(false);
    setSheet(!sheetOpen());
    return;
  }
  toggleStudioPanel();
  showPanelState();
});
const sheetHandle = document.querySelector('[data-studio-handle]');
for (const type of ['pointerdown', 'click']) {
  sheetHandle.addEventListener(
    type,
    (event) => {
      if (!panelIsSheet()) return;
      event.stopImmediatePropagation();
      if (type === 'click') setSheet(false);
    },
    { capture: true },
  );
}
fullscreenButton.hidden = !document.fullscreenEnabled;
fullscreenButton.addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
});
document.addEventListener('fullscreenchange', () => {
  if (document.fullscreenElement) nameButton(fullscreenButton, 'Exit full screen', 'shrink');
  else nameButton(fullscreenButton, 'Full screen', 'expand');
});
window.addEventListener('resize', showPanelState);

function measureForStyles(element, { height, width }) {
  new ResizeObserver(() => {
    if (height) stage.style.setProperty(height, `${element.offsetHeight}px`);
    if (width) stage.style.setProperty(width, `${element.offsetWidth}px`);
  }).observe(element);
}

measureForStyles(dock, { height: '--dock-height' });
measureForStyles(hud, { height: '--hud-height' });
measureForStyles($('.fh-time-warp'), { height: '--time-warp-height', width: '--time-warp-width' });
measureForStyles($('.fh-cockpit'), { width: '--cockpit-width' });
measureForStyles(pickPanel, { height: '--pick-height' });
measureForStyles(timePanel, { height: '--time-height' });
measureForStyles(status, { height: '--status-height' });
showPanelState();
showDockTips(dock, $('[data-tip]'));
document.querySelectorAll('[data-align]').forEach((button) => button.addEventListener('click', pointShipWhereLooking));
modeSelect.addEventListener('change', modeChosen);
$('[data-select-form]').addEventListener('submit', (event) => {
  event.preventDefault();
  selectNamed(selectInput.value);
});
selectInput.addEventListener('focus', destinations);
selectInput.addEventListener('input', (event) => {
  const choseFromList = !(event instanceof InputEvent) || event.inputType === 'insertReplacementText';
  if (choseFromList && destinationNamed(selectInput.value)) selectNamed(selectInput.value);
});
$('[data-warp-selection]').addEventListener('click', warpToSelection);
recentButton.disabled = !recentSelections().length;
recentButton.addEventListener('click', toggleRecent);
$('[data-pick-warp]').addEventListener('click', warpToSelection);
missionStartButton.addEventListener('click', timewarpToMissionStart);
labelsToggle.addEventListener('change', () => setLabels(labelsToggle.checked));
$('[data-pick-close]').addEventListener('click', clearSelection);
$('[data-pick-fold]').addEventListener('click', togglePickDetails);
motionBlurToggle.checked = motionBlurWanted();
motionBlurToggle.addEventListener('change', rememberMotionBlur);
shipToolsToggle.addEventListener('change', shipToolsChanged);
renderer?.hideLayers(hiddenLayers());
createCheatsMenu({ openButton: $('[data-cheats-open]'), panel: $('[data-cheats]'), grid: $('[data-cheats-list]'), on: chosenCheats, changed: cheatChanged });
recallThunderSound();
thunderSoundToggle.addEventListener('change', thunderSoundChanged);
recallPulsarSound();
pulsarSoundToggle.addEventListener('change', pulsarSoundChanged);
for (const gesture of ['pointerdown', 'keydown']) addEventListener(gesture, () => {
  if (pulsarSoundToggle.checked) pulsarSound.wake();
  if (thunderSoundToggle.checked) thunder.wake();
}, { once: true });
recallTrueSize();
centimetresPerUnitShown = Number(trueSizeUnitSelect.value);
trueSizeToggle.addEventListener('change', trueSizeChanged);
for (const input of [screenWidthInput, eyeDistanceInput]) input.addEventListener('input', trueSizeChanged);
trueSizeUnitSelect.addEventListener('change', convertTrueSizeUnits);
speculationToggle.checked = speculationShown();
speculationToggle.addEventListener('change', () => showSpeculation(speculationToggle.checked));
longExposureToggle.addEventListener('change', () => setLongExposure(longExposureToggle.checked));
$('[data-menu-open]').addEventListener('click', openMenu);
menuResume.addEventListener('click', resumeFromMenu);
menuFlight.addEventListener('click', resumeKeptFromMenu);
menuFrame.querySelectorAll('[data-menu-mode]').forEach((button) => button.addEventListener('click', () => chooseFromMenu(button.dataset.menuMode)));
menuFrame.querySelectorAll('[data-menu-rules]').forEach((button) => button.addEventListener('click', () => startAgencyFromMenu(button.dataset.menuRules)));
$('[data-menu-back]').addEventListener('click', () => showMenuStep(menuModes));
restartButton.addEventListener('click', startOver);
$('[data-new-game]').addEventListener('click', () => newGame());
new ResizeObserver(resize).observe(stage);

if (rendererProblem) {
  hideLoading();
  showStatus(rendererProblem, 3600);
} else {
  const requested = Number(new URL(window.location.href).searchParams.get('seed'));
  const requestedMode = new URL(window.location.href).searchParams.get('mode');
  const seeded = Number.isInteger(requested) && requested > 0;
  if (MODES[modeFromName(requestedMode)].rocket) {
    const kept = keptFlight();
    startAgency(kept?.rules === agencyRulesName ? kept : null);
  } else if (seeded || requestedMode) {
    newGame(seeded ? requested : randomSeed(), modeFromName(requestedMode));
    if (!seeded && game.mode.solarSystem) startNearEarth(requestedMode);
  } else openMenu();
  window.addEventListener('pagehide', agency.keepFlightForReload);
  document.addEventListener('visibilitychange', () => document.hidden && agency.keepFlightForReload());
  resize();
  loadPictures();
  groundPatches = createGroundPatches(renderer.releasePatch, renderer.releaseDetails, renderer.releaseRibbon, { release: renderer.releaseCityTile, releaseRoad: renderer.releaseRoad, lightsPicture: cityLightsPicture(renderer.widestTexture) });
  mapSlots = createMapSlots({
    fetchMaps: (name) => fetchBodyMaps(new URL('data/planets/', window.location.href), name, renderer.widestTexture),
    upload: (slot, name, maps) => {
      renderer.loadBodyMap(slot, name, maps);
      if (maps.ground) groundMaps.set(name, maps.ground);
      if (name === 'Earth' && maps.ground) tornadoes.readHeights((up) => mappedHeightKm(maps.ground, up));
    },
    release: (name) => {
      renderer.releaseBodyMap(name);
      groundMaps.delete(name);
    },
    failed: (name) => showStatus(`${name}'s map failed to load; it shows a placeholder surface.`),
  });
  loadNearbyStars('data/nearby-stars.bin', 'data/nearby-star-names.json').then((stars) => {
    catalogue = stars;
    nearby = [...withExoplanetHosts(stars), ...PULSAR_HOSTS.map(({ catalogueStar }) => catalogueStar), ...KNOWN_BLACK_HOLES.map(({ name }) => systemNamed(name).catalogueStar)];
    knowStarsNearSun(nearby);
  }).finally(() => onceDrawn());
  startDrawing();
}
