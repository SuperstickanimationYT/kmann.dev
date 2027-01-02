import { compileVariantForTarget, createByteTarget, createContext, createFloatTexture, createFullFloatTarget, createPrograms, createMaterialTarget, createSurfaceTarget, createTarget, setUniforms, startProgram, withStencil } from './gl.js';
import { createInventedGround } from './invented-ground.js';
import { SIMULATED_CLOUD_MAPS } from './clouds.js';
import { createFadeIns } from './fade-ins.js';
import { MAX_STORMS, stormsMovedKm } from './hurricanes.js';
import {
  ARMED_NORMAL, BAR_ANGLE, BAR_ANGULAR_SPEED, DISK, DUST_AT_SUN, LY_PER_PC, MAP_HALF_WIDTH, MAP_SIZE, PC_PER_YEAR_PER_KM_S,
  positionSeenAt, starYears, SUN_RADIUS,
} from './milky-way.js';
import { ARMED_BINS, BULGE_BINS, GAS_SHARE_OF_YOUNG_LIGHT, IONIZED_GAS_COLOUR, luminosityOf, SMOOTH_OLD_BINS, WHITE_BALANCE, YOUNG_BINS } from './population.js';
import { MAX_RINGS, YOUNG_MAP_SIZE } from './galaxies.js';
import { ARM_MAP_SIZE } from './galaxy-arms.js';
import { createRandom } from './random.js';
import { planckNanomaggies } from './warp.js';
import {
  BODIES_FRAGMENT, CAMERA_BODIES_FRAGMENT, CAMERA_STAR_FRAGMENT, CAMERA_STAR_VERTEX, CLOUD_BAKED_OCTAVES, STORM_PATTERN_LAYER, STORM_PATTERNS_FRAGMENT, CLOUD_BILLOWS_FRAGMENT, CLOUD_FRAGMENT, CLOUD_HIGH_KM, CLOUD_KEPT_FRAGMENT, CLOUDS_BEFORE_CRAFT_FRAGMENT, HAZE_FRAGMENT, HAZE_LOWEST_SCALES, CLOUD_MAP_SIZE, CLOUD_NEARBY_FRAGMENT, CLOUD_NEARBY_WIDTH, DEVELOP_FRAGMENT, EARTH_CLOUDS, LAYERS_PER_MAP,
  EYE_FRAGMENT, EYE_STAR_FRAGMENT, EYE_STAR_VERTEX, FULLSCREEN_VERTEX,
  FINER_NOISE_SHIFT_CELLS, GROUND_DETAIL_PERIOD_CELLS, GROUND_DETAIL_SLOPE_RANGE, GIANT_CELLS_FRAGMENT, GROUND_SKY_FRAGMENT, FILL_STAR_TRAIL, DISK_FADE_RADIUS_PIXELS, MAX_BODIES, MAX_HAZY, MAX_GALAXIES, MAX_NEBULAE, NOISE_SIZE, OTHER_SUNS_PER_BODY,
  GROUND_HIDDEN_FRAGMENT, GROUND_HIDDEN_VERTEX, HIDDEN_TILE_PIXELS, GROUND_KEPT_FRAGMENT, GROUND_LIGHT_FRAGMENT, GROUND_MATERIAL_FRAGMENT, PATCH_FRAGMENT, PATCH_VERTEX, RIVER_FRAGMENT, RIVER_VERTEX, SAMPLE_FRAGMENT, SAMPLE_LOG_FLOOR, SAMPLE_LOG_SPAN, ROCK_SHADOW_LAYER, SHADOW_CASCADES, SHADOW_FRAGMENT, SHADOW_VERTEX,
  SKY_FRAGMENT, SKY_FROM_CUBE_FRAGMENT, STAR_FACE_FRAGMENT, SURFACES_FRAGMENT, INVENTED_SURFACES_FRAGMENT, TABLE_HEIGHT, TABLE_ROWS, TABLE_WIDTH,
  FAINTEST_PHOTO_STAR, METER_FRAGMENT, UNRESOLVED_FARTHEST, UNRESOLVED_NEAREST, UNRESOLVED_STEPS,
  SIMULATED_CLOUD_SIZE, DUST_CLOUD_PC, DUST_OCTAVE_SHRINK,
} from './shaders.js';
import { createFillStarTrail } from './fill-star-trail.js';
import { BUILDING_FRAGMENT, BUILDING_SHADOW_VERTEX, BUILDING_VERTEX, createBuildingView } from './building-view.js';
import { CAR_FRAGMENT, CAR_LIGHT_FRAGMENT, DISTANT_CAR_FRAGMENT, HEADLIGHT_POOL_FRAGMENT } from './car-shaders.js';
import { createLaunchSiteView } from './launch-site-view.js';
import { createStreetView, DISTANT_STREET_CAR_VERTEX, STREET_CAR_VERTEX, STREET_LIGHT_VERTEX, STREET_POOL_VERTEX } from './street-view.js';
import { CAR_LIGHT_VERTEX, CAR_VERTEX, createRoadView, HEADLIGHT_POOL_VERTEX, PAINTED_ROAD_FRAGMENT, PAINTED_ROAD_VERTEX, PILLAR_VERTEX, ROAD_FRAGMENT, ROAD_VERTEX } from './road-view.js';
import { cityPlaceOf } from './city-plan.js';
import { cityGrowth } from './city-tiles.js';
import { createSettlementPainter, settlementShown } from './settlements.js';
import { speculationShown } from './speculation.js';
import { createCraftView } from './craft-view.js';
import { createAuroraView } from './auroras.js';
import { createLightningView } from './lightning-view.js';
import { CLOUD_NEARBY_REACH_KM, RAIN_FROM_SLAB_SHARE } from './rain-shader.js';
import { createRainView, METHANE_RAIN } from './rain-view.js';
import { createShowerView } from './shower-view.js';
import { createGasView } from './gas-view.js';
import { createTornadoView } from './tornado-view.js';
import { createDustDevilView } from './dust-devil-view.js';
import { createSea } from './sea-waves.js';
import { splashUniforms } from './splash.js';
import { createPlumeView } from './enceladus-plumes.js';
import { MAP_SLOTS } from './map-slots.js';
import { createMotionBlur } from './motion-blur.js';
import { createPhotoMeter } from './photo-meter.js';
import { cellsAt, cellsShownAt, glowWith } from './giant-cells.js';
import { createSunspotTexture, largeEnoughForSpots } from './sunspots.js';
import { granulesOf, granulesResolved, granuleUniforms } from './granules.js';
import { createGiantPainter } from './giant-painter.js';
import { createSharpeningPace } from './sharpening-pace.js';
import { createSkyTiles, SKY_CUBE_FACES } from './sky-tiles.js';
import { grassMesh, MESH_FLOATS, ROCK_SHAPES, rockMesh } from './detail-meshes.js';
import { createBlackHoleView } from './black-hole-view.js';
import { SHADOW_MAP_SIZE } from './ground-patches.js';
import { createMapEdges } from './map-edges.js';
import { RIBBON_FLOATS } from './rivers.js';
import { rocksSeen, SCATTER_FLOATS, SCATTER_LAYERS } from './surface-scatter.js';
import { RING_PROFILE_LEVELS } from './ring-profile.js';
import { apparentMagnitude, KM_PER_PC, longestRadiusKm, narrowAxis, SATURN_RING_OUTER_KM, sunShareVisible } from './solar-system.js';
import { latticeBytes, LATTICE_PERIOD } from './lattice-noise.js';
import { mapCoordinates, PATCH_FLOATS, patchIndices } from './terrain.js';
import { nebulaLight, nebulaRadius, STAR_FLOATS } from './stars.js';
import { DISPLAY_GAMMA } from './exoplanets.js';
import { CLEAR_SIGHT_FRAGMENT, createSunSight, nearestStar, sunDiscSeen } from './sun-sight.js';
import { cross, dot, normalize, scale, subtract } from './vectors.js';

const NANOMAGGIES_PER_LIGHT_AT_PC = 1.169e9;
const NOISE_SEED = 1;
const SAMPLE_WIDTH = 256;
const SAMPLE_HEIGHT = 192;
const YOUNG_LOCAL_LIGHT = YOUNG_BINS.reduce((sum, bin) => sum + bin.density * luminosityOf(bin.absolute), 0);

function modelUniforms() {
  return {
    uMapHalfWidth: MAP_HALF_WIDTH,
    uSunRadius: SUN_RADIUS,
    uBarAngle: BAR_ANGLE,
    uBarSpin: BAR_ANGULAR_SPEED,
    uFlatSpeed: 236,
    uRiseScale: 900,
    uSpeedToPcPerYear: PC_PER_YEAR_PER_KM_S,
    uYearsPerPc: LY_PER_PC,
    uBulgeScales: DISK.bulgeScales,
    uLongBarScales: DISK.longBarScales,
    uThin: DISK.midplane,
    uThinLength: DISK.scaleLength,
    uThinHeight: DISK.scaleHeight,
    uThick: DISK.thick,
    uThickLength: DISK.thickScaleLength,
    uThickHeight: DISK.thickScaleHeight,
    uBulge: DISK.bulge,
    uLongBar: DISK.longBar,
    uYoungPerArm: DISK.youngPerArm,
    uArmedFloor: DISK.armedFloor,
    uHoleRadius: DISK.holeRadius,
    uHolePower: DISK.holePower,
    uArmedNormal: ARMED_NORMAL,
    uYoungHeight: DISK.youngScaleHeight,
    uDustPerPc: DUST_AT_SUN,
    uDustArmFloor: DISK.dustArmFloor,
    uDustArmGain: DISK.dustArmGain,
    uDustLaneInset: DISK.dustLaneInset,
    uDustLength: DISK.dustScaleLength,
    uDustHeight: DISK.dustScaleHeight,
    uGasColour: IONIZED_GAS_COLOUR,
    uGasPerYoung: GAS_SHARE_OF_YOUNG_LIGHT * YOUNG_LOCAL_LIGHT,
  };
}

const UNRESOLVED_LOG_NEAR = Math.log(UNRESOLVED_NEAREST);
const UNRESOLVED_LOG_STEP = (Math.log(UNRESOLVED_FARTHEST) - UNRESOLVED_LOG_NEAR) / (UNRESOLVED_STEPS - 1);

const fadeIn = (logRatio) => Math.min(1, Math.max(0, 5 * logRatio + 0.5));
const photoReach = (absolute) => 10 * 10 ** ((FAINTEST_PHOTO_STAR - absolute) / 5);

const tableRow = (tables, row) => tables.subarray(row * TABLE_WIDTH * 4, (row + 1) * TABLE_WIDTH * 4);

function writeUnresolved(row, bins, reaches) {
  row.fill(0);
  for (let step = 0; step < UNRESOLVED_STEPS; step++) {
    const distance = Math.exp(UNRESOLVED_LOG_NEAR + step * UNRESOLVED_LOG_STEP);
    bins.forEach((bin, i) => {
      const reach = reaches[i];
      const hidden = reach <= 0 ? 1 : fadeIn(Math.log10(distance / reach));
      for (let band = 0; band < 3; band++) row[step * 4 + band] += hidden * bin.light[band];
      row[step * 4 + 3] += hidden * fadeIn(Math.log10(photoReach(bin.absolute) / distance)) * bin.light[1];
    });
  }
}

const ROUND_AXIS = [0, 0, 1];

function writeNebulae(place, glow, shape, nebulae, camera) {
  nebulae.slice(0, MAX_NEBULAE).forEach((nebula, i) => {
    const firstGuess = Math.hypot(...nebula.present.map((value, axis) => value - camera[axis]));
    const seen = positionSeenAt(nebula.present, [0, 0, 0], firstGuess * LY_PER_PC);
    const offset = seen.map((value, axis) => value - camera[axis]);
    const distance = Math.hypot(...offset);
    const toward = distance > 0 ? offset.map((value) => value / distance) : ROUND_AXIS;
    const widthRadius = nebula.widthRadius ?? nebulaRadius(nebula);
    place.set([...toward, distance], i * 4);
    glow.set([nebulaLight(nebula) * NANOMAGGIES_PER_LIGHT_AT_PC, widthRadius, nebula.remnant ? 1 : 0, i * 0.618], i * 4);
    shape.set(nebula.remnant ? [...nebula.axis, nebula.radius] : [...ROUND_AXIS, widthRadius], i * 4);
  });
  return Math.min(nebulae.length, MAX_NEBULAE);
}

const FINEST_UNSTRUCTURED_PC = 1e6;

function writeGalaxies(tables, galaxies, camera) {
  const row = (name, k = 0) => tableRow(tables, TABLE_ROWS[name] + k);
  let youngMapLayer = 0;
  let armMapLayer = 0;
  galaxies.slice(0, MAX_GALAXIES).forEach((galaxy, i) => {
    const at = i * 4;
    const plan = galaxy.centrePlan;
    const { layout } = galaxy;
    row('galaxyPlace').set([...galaxy.centre.map((value, axis) => value - camera[axis]), galaxy.reach], at);
    row('galaxyNormal').set([...galaxy.normal, galaxy.youngShare], at);
    row('galaxyDisk').set([galaxy.diskLight, galaxy.scaleLength, galaxy.scaleHeight, galaxy.youngScaleHeight], at);
    row('galaxyBulge').set([plan.bulgeDensity, plan.effectiveRadius, plan.thickness, galaxy.centreExtent], at);
    row('galaxySersic').set([plan.inverseIndex, plan.falloff, plan.cusp, Math.min(layout.finestPc, FINEST_UNSTRUCTURED_PC)], at);
    row('galaxyBar').set([plan.barDensity, plan.barScale, layout.oldClumpContrast, layout.oldArmContrast], at);
    row('galaxyBarAlong').set([...plan.barAlong, 0], at);
    row('galaxyTint').set([...galaxy.tint, galaxy.luminosity], at);
    row('galaxyBalance').set([...galaxy.balance, 0], at);
    row('galaxyAxisU').set([...layout.axisU, 0], at);
    row('galaxyAxisV').set([...layout.axisV, 0], at);
    row('galaxyArms').set([layout.armCount, layout.windingPerLog, layout.armContrast, layout.armPhase], at);
    row('galaxyGas').set([layout.smooth, layout.youngPerGas, layout.dustPerGas, layout.dustScaleHeight], at);
    row('galaxyYoungMap').set(layout.youngMap ? [youngMapLayer++, layout.youngMap.reach, layout.youngMap.unit, layout.youngMap.pixelPc] : [0, 0, 0, 0], at);
    row('galaxyArmMap').set(layout.armMap ? [armMapLayer++, layout.armMap.reach, layout.armMap.pixelPc, 0] : [0, 0, 0, 0], at);
    for (let k = 0; k < MAX_RINGS; k++) {
      const ring = layout.rings[k];
      row('galaxyRings', k).set(ring ? [ring.radius, ring.width, ring.strength, 0] : [0, 0, 0, 0], at);
      row('galaxyRingCentres', k).set(ring ? [...ring.centre, 0] : [0, 0, 0, 0], at);
      row('galaxyRingSplits', k).set(ring ? [...ring.splitToward, ring.splitHalfSpan] : [0, 0, 0, 0], at);
    }
  });
  return Math.min(galaxies.length, MAX_GALAXIES);
}

const GALAXY_YOUNG_MAP_UNIT = 21;
const GALAXY_ARM_MAP_UNIT = 20;

function halvedMap(values, size, channels) {
  const half = size / 2;
  const halved = new Float32Array(half * half * channels);
  for (let y = 0; y < half; y++) {
    for (let x = 0; x < half; x++) {
      for (let channel = 0; channel < channels; channel++) {
        const at = (column, row) => values[(row * size + column) * channels + channel];
        halved[(y * half + x) * channels + channel] = 0.25 * (at(2 * x, 2 * y) + at(2 * x + 1, 2 * y) + at(2 * x, 2 * y + 1) + at(2 * x + 1, 2 * y + 1));
      }
    }
  }
  return halved;
}

const MAP_FORMATS = { 1: ['R16F', 'RED'], 2: ['RG16F', 'RG'] };

function createMapArrayTexture(gl, unit, maps, mapSize, channels) {
  let layers = maps.length ? maps : [new Float32Array(channels)];
  let size = maps.length ? mapSize : 1;
  const [internalFormat, format] = MAP_FORMATS[channels];
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
  for (let level = 0; size >= 1; level++) {
    const stacked = new Float32Array(size * size * channels * layers.length);
    layers.forEach((values, layer) => stacked.set(values, layer * size * size * channels));
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, level, gl[internalFormat], size, size, layers.length, 0, gl[format], gl.FLOAT, stacked);
    if (size === 1) break;
    layers = layers.map((values) => halvedMap(values, size, channels));
    size /= 2;
  }
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0);
  return texture;
}

const createYoungMapTexture = (gl, galaxies) =>
  createMapArrayTexture(gl, GALAXY_YOUNG_MAP_UNIT, galaxies.slice(0, MAX_GALAXIES).map(({ layout }) => layout.youngMap?.values).filter(Boolean), YOUNG_MAP_SIZE, 1);

const createArmMapTexture = (gl, galaxies) =>
  createMapArrayTexture(gl, GALAXY_ARM_MAP_UNIT, galaxies.slice(0, MAX_GALAXIES).map(({ layout }) => layout.armMap?.values).filter(Boolean), ARM_MAP_SIZE, 2);

function setArray(gl, program, name, values, size) {
  const location = program.uniforms[name];
  if (!location) return;
  if (size === 1) gl.uniform1fv(location, values);
  else if (size === 2) gl.uniform2fv(location, values);
  else if (size === 3) gl.uniform3fv(location, values);
  else gl.uniform4fv(location, values);
}

function viewUniforms({ camera, basis, tanHalf, pixelAngle }) {
  return {
    uCamera: camera,
    uRight: basis.right,
    uUp: basis.up,
    uForward: basis.forward,
    uTanHalf: tanHalf,
    uPixelAngle: pixelAngle,
  };
}

const NO_PLANET = { uPlanet: [0, 0, 1, 0] };
const SKY_CUBE_SIZE = 256;
const KEPT_SKY_UNITS = [19, 31];
const KEPT_SKY_SIZE = 512;
const KEPT_SKY_TILE = 128;
const KEPT_SKY_TILES_ACROSS = KEPT_SKY_SIZE / KEPT_SKY_TILE;
const KEPT_SKY_TILE_COUNT = 6 * KEPT_SKY_TILES_ACROSS ** 2;
const KEPT_SKY_DRIFT_PC = 0.01;
const KEPT_SKY_REACH_CHANGE = 0.02;
const KEPT_SKY_COARSEST = 1.5;
const SKY_CUBE_UNIT = 3;
const SKY_DISTANCE_AND_GAS_UNIT = 22;
const SKY_LAYERS = 2;
const WARP_TABLE_UNIT = 4;
const SUN_KELVIN = 5772;
const BAND_MICRONS = [0.658, 0.551, 0.445];
const SUN_BANDS = BAND_MICRONS.map((microns) => planckNanomaggies(microns, SUN_KELVIN));
const BAND_TO_PHYSICAL = SUN_BANDS.map((flux, band) => flux / SUN_BANDS[1] / WHITE_BALANCE[band]);
const BODY_COLOUR_UNIT = 5;
const BODY_HEIGHT_UNIT = 6;
const BODY_MAP_SIZE = [1024, 512];
const GROUND_VIEW_UNIT = 7;
const GROUND_SURFACES_UNIT = 7;
const GROUND_MATERIAL_UNITS = { detail: 11, albedo: 12 };
const KEPT_STENCIL = 1;
const HIDDEN_STENCIL = 2;
const EVERY_STENCIL_BIT = 0xff;
const HAZE_UNITS = { light: 12, clear: 13 };
const HAZE_SCREEN_SHARE = 1 / 4;
const HAZE_PASS_OUTPUTS = 2;
const CLOUDS_BEFORE_CRAFT_SCREEN_SHARE = 1 / 4;
const RAIN_HIDES_CRAFT_FROM_KM = 0.2;
const EDGE_PIXELS_AROUND_BODY = 2;
const WIDEST_BOXED_ANGLE = 1.4;
const REFRESHED_TILE_ORDER = [0, 3, 1, 2];
const SUN_TURN_KEEPING_MATERIAL = 0.002;
const SHORTEST_JUMP_KM = 5;
const TERRAIN_ARRIVES_WITHIN_MS = 2500;
const CLOUD_DRIFT_KEEPING_KM = 0.02;
const SHADOW_MAP_UNIT = 8;
const NO_MORPH = [0, 0, 1];
const GROUND_DETAIL_UNIT = 9;
const CLOUD_BILLOWS_UNIT = 10;
const LIGHTNING_UNIT = 14;
const CLOUD_MAP_UNIT = 16;
const CLOUD_MAP_LAYERS = STORM_PATTERN_LAYER + 1;
const SIMULATED_CLOUDS_UNIT = 27;
const SUN_SIGHT_UNIT = 8;
const CLOUD_NEARBY_UNIT = 17;
const CLOUD_NEARBY_DRIFT_KM = 12;
const TORNADO_CLOUD_DRIFT_KM = 0.6;
const STORM_NEARBY_DRIFT_KM = 0.3;
const STORM_NEARBY_FRAMES_KEPT = 8;
const CLOUD_VIEW_UNIT = 11;
const COAST_UNIT = 11;
const CLOUD_HISTORY_UNIT = 12;
const MAPPED_DUST_UNIT = 12;
const RING_PROFILE_UNIT = 1;
const CLOUD_HISTORY_DEPTH_UNIT = 13;
const PLUME_UNIT = 0;
const AURORA_UNITS = { groundDepth: 0, cloudView: 2 };
const CLOUD_PASS_OUTPUTS = 2;
const CLOUD_RESOLUTION_SHARE = 0.5;
const CLOUD_BILLOWS_WIDTH = 1024 * 2 ** (CLOUD_BAKED_OCTAVES - 1);
const GROUND_DETAIL_TEXELS_PER_CELL = 4;
const GROUND_DETAIL_SEED = 2;
const SHADOW_SLOPE_BIAS = 3;
const SHADOW_CONSTANT_BIAS = 4;
const ROCK_SHADOW_SLOPE_BIAS = 1.5;
const NO_ROCK_SHADOW = [0, 0, 0, 1];
const NO_SHADOWS = { uShadowsOn: 0, uRockShadow: NO_ROCK_SHADOW };
const PLACED_LOCATION = 5;
const SEED_LOCATION = 6;
const ROCK_SUBDIVISIONS_WITHIN = [[0.08, 2], [0.35, 1], [Infinity, 0]];
const SHADOWS_COARSENED_BY = 0.15;
const TUFTS_THINNED_AT_REACH_SHARE = 0.7;
const FEWEST_TUFTS_SHARE = 0.15;
const GRASS_TINT = [1.05, 1.15, 0.85];
const NO_TINT = [1, 1, 1];
const NO_DETAIL = [0, 0, 0, 0];
const RIVER_CYCLE_SECONDS = 1024;
const BODY_KIND_CODES = { rocky: 0, clouded: 1, giant: 2, star: 3, ocean: 4, hazy: 5, mirror: 7 };
const MIRROR_OCCLUDES_FROM_COSINE = 0.5;
const INVENTED_ROCKY_CODE = 6;
const NO_GLOW = [0, 0, 0];
const MIRROR_GLOW = [1, 0.97, 0.9];
const UNLIT_LAMP = [1, 1, 1];
const SUNLIGHT = [1, 1, 1];
const SUN_DISK_GLOW = 2;
const MADE_UP_FILTERED_DISK_GLOW = 0.68;
const ECLIPSERS_PER_BODY = 2;
const REDDENING_ECLIPSER_SIGN = -1;
const CORONA_FADE_SHARE = 0.004;
const HIDDEN_BEHIND_FOREGROUND = true;
const STANDING_SHADOW_HALF_KM = 0.03;
const LATTICE_UNIT = 18;
const SURFACES_SEEN_UNIT = 19;
const INVENTED_SURFACES_SEEN_UNIT = 22;
const BODIES_SEEN_UNIT = 31;
const SUNSPOTS_UNIT = 2;
const INVENTED_COLOUR_UNIT = 23;
const INVENTED_LAND_UNIT = 24;
const CITY_LIGHTS_UNIT = 25;
const CITY_LIGHTS = 'city lights';
const SETTLEMENTS_UNIT = 26;
const EARTH_LAMPS = { dim: [1, 0.58, 0.24], bright: [1, 0.84, 0.6] };
const NO_GROUND = { uGround: { int: -1 } };
const NO_CLOUDS = [0, 0, 0, 0];
const CLOUD_SETTING_ORDER = ['baseKm', 'topKm', 'extinctionPerKm', 'coverShift'];
const AIRLESS = { tint: [0, 0, 0], scaleKm: 0, glow: [0, 0, 0], hazeKm: 1, sunset: [0, 0, 0] };

function groundUniforms(ground, shown) {
  if (!ground) return NO_GROUND;
  const index = shown.findIndex(({ body }) => body.name === ground.body.name);
  if (index < 0) return NO_GROUND;
  const air = ground.settings.air ?? AIRLESS;
  return {
    uGround: { int: index },
    uGroundCamera: ground.cameraLocalKm,
    uGroundRadius: ground.body.radiusKm,
    uGroundExcess: ground.frame.excess,
    uGroundFromAnchor: ground.frame.fromAnchor,
    uGroundClouds: ground.settings.clouds ? CLOUD_SETTING_ORDER.map((name) => ground.settings.clouds[name]) : NO_CLOUDS,
    uGroundAir: [...air.tint, air.scaleKm],
    uGroundGlow: [...air.glow, air.hazeKm],
    uGroundSunset: air.sunset,
    uGroundOvercast: air.overcast ?? 0,
    uGroundRoughness: ground.settings.roughness,
    uGroundCraters: ground.settings.craters ?? 0,
    uGroundMeridian: ground.body.meridian,
    uGroundCameraUp: ground.frame.up,
    uGroundCameraUv: mapCoordinates(ground.frame.up),
    uGroundBlend: ground.blend,
    uWetPatches: { int: ground.wetPatches.length },
    ...(ground.wetPatches.length && { uWetPatch: { vec4s: ground.wetPatches.map(({ up, radiusKm, wetness }) => [...scale(up, radiusKm), wetness]) } }),
  };
}

const NO_HAZY_BODY = -1;

function hazeUniforms(shown) {
  const hazy = shown.flatMap(({ body }, index) => (body.haze ? [{ index, ...body.haze, radiusKm: body.radiusKm }] : [])).slice(0, MAX_HAZY);
  const rows = (row) => {
    const values = new Float32Array(MAX_HAZY * 4);
    hazy.forEach((haze, k) => values.set(row(haze), k * 4));
    return values;
  };
  return {
    bodies: Array.from({ length: MAX_HAZY }, (_, k) => hazy[k]?.index ?? NO_HAZY_BODY),
    arrays: {
      uHazeGas: rows(({ gas, radiusKm }) => [...gas.depth, gas.scaleKm / radiusKm]),
      uHazeDust: rows(({ dust, radiusKm }) => [...dust.depth, dust.scaleKm / radiusKm]),
      uHazeDustLight: rows(({ dust }) => [...dust.light, dust.forwardness]),
      uHazeLayer: rows(({ layer, radiusKm }) => (layer ? [...layer.light, layer.heightKm / radiusKm] : [0, 0, 0, 0])),
      uHazeLayerShape: rows(({ dust, layer, radiusKm }) => [(layer?.thicknessKm ?? 0) / radiusKm, dust.sunDimming, 0, 0]),
    },
  };
}

const toBodyLocal = ({ meridian, north }, vector) => [dot(vector, meridian), dot(vector, cross(north, meridian)), dot(vector, north)];

function bodyLocalBasis(body, { right, up, forward }) {
  return { uLocalRight: toBodyLocal(body, right), uLocalUp: toBodyLocal(body, up), uLocalForward: toBodyLocal(body, forward) };
}

function groundDetailTexels() {
  const period = GROUND_DETAIL_PERIOD_CELLS;
  const size = period * GROUND_DETAIL_TEXELS_PER_CELL;
  const random = createRandom(GROUND_DETAIL_SEED);
  const lattice = Float32Array.from({ length: period ** 3 }, () => random.next());
  const at = (x, y, z) => lattice[((z % period) * period + (y % period)) * period + (x % period)];
  const texels = new Uint8Array(size ** 3 * 4);
  const byte = (value) => Math.round(Math.min(1, Math.max(0, value)) * 255);
  for (let k = 0; k < size; k++) for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const p = [i, j, k].map((texel) => (texel + 0.5) / GROUND_DETAIL_TEXELS_PER_CELL);
    const [x, y, z] = p.map(Math.floor);
    const f = p.map((value, axis) => value - [x, y, z][axis]);
    const u = f.map((t) => t * t * t * (t * (t * 6 - 15) + 10));
    const du = f.map((t) => 30 * t * t * (t * (t - 2) + 1));
    const a = at(x, y, z), b = at(x + 1, y, z), d = at(x, y + 1, z), e = at(x + 1, y + 1, z);
    const g = at(x, y, z + 1), h = at(x + 1, y, z + 1), m = at(x, y + 1, z + 1), n = at(x + 1, y + 1, z + 1);
    const xy = a - b - d + e, yz = a - d - g + m, zx = a - b - g + h, xyz = -a + b + d - e + g - h - m + n;
    const value = a + (b - a) * u[0] + (d - a) * u[1] + (g - a) * u[2] + xy * u[0] * u[1] + yz * u[1] * u[2] + zx * u[2] * u[0] + xyz * u[0] * u[1] * u[2];
    const slope = [
      du[0] * (b - a + xy * u[1] + zx * u[2] + xyz * u[1] * u[2]),
      du[1] * (d - a + yz * u[2] + xy * u[0] + xyz * u[2] * u[0]),
      du[2] * (g - a + zx * u[0] + yz * u[1] + xyz * u[0] * u[1]),
    ];
    const index = ((k * size + j) * size + i) * 4;
    slope.forEach((value, axis) => (texels[index + axis] = byte(0.5 + value / (2 * GROUND_DETAIL_SLOPE_RANGE))));
    texels[index + 3] = byte(value);
  }
  return { size, texels };
}

function firstAxisDoubledAndMovedLast(values, length) {
  const rows = values.length / length;
  const doubled = new Float32Array(values.length * 2);
  for (let row = 0; row < rows; row++) for (let texel = 0; texel < length; texel++) {
    const here = values[row * length + texel];
    const step = values[row * length + ((texel + 1) % length)] - here;
    doubled[(2 * texel + 1) * rows + row] = here + 0.25 * step;
    doubled[((2 * texel + 2) % (2 * length)) * rows + row] = here + 0.75 * step;
  }
  return doubled;
}

function cloudNoiseTexels({ size, texels }) {
  const values = Float32Array.from({ length: size ** 3 }, (_, index) => texels[index * 4 + 3]);
  const [shiftX, shiftY, shiftZ] = FINER_NOISE_SHIFT_CELLS.map((cells) => cells * GROUND_DETAIL_TEXELS_PER_CELL);
  let coarse = values;
  for (let axis = 0; axis < 3; axis++) coarse = firstAxisDoubledAndMovedLast(coarse, size);
  const doubledSize = 2 * size;
  const paired = new Uint8Array(doubledSize ** 3 * 2);
  for (let k = 0; k < doubledSize; k++) for (let j = 0; j < doubledSize; j++) for (let i = 0; i < doubledSize; i++) {
    const index = (k * doubledSize + j) * doubledSize + i;
    paired[index * 2] = Math.round(coarse[index]);
    paired[index * 2 + 1] = values[(((k + shiftZ) % size) * size + ((j + shiftY) % size)) * size + ((i + shiftX) % size)];
  }
  return { size: doubledSize, texels: paired };
}

const NO_WARP = { uWarpAxis: [0, 0, 1, 0], uGlareLux: 0, uShutter: 0 };
const NO_FLASH = { uFlashingStar: { int: -1 }, uFlash: [1, 1] };
const flashUniforms = (flash) => (flash ? { uFlashingStar: { int: flash.star }, uFlash: [flash.share, flash.peak] } : NO_FLASH);
const NO_HOST = { uHostStar: { int: -1 }, uHostOffset: [0, 0, 0], uOnlyHostStar: { int: 0 }, uHostShown: 1 };
const hostUniforms = (host, { drawn, hostShown }) => (host ? { uHostStar: { int: host.star }, uHostOffset: host.offsetPc, uOnlyHostStar: { int: drawn === 'host' ? 1 : 0 }, uHostShown: hostShown } : NO_HOST);
const smoothstep = (low, high, x) => {
  const t = Math.min(1, Math.max(0, (x - low) / (high - low)));
  return t * t * (3 - 2 * t);
};
const hostDiskShown = (bodies, pixelAngle) =>
  Math.max(0, ...(bodies ?? []).filter(({ body }) => body.kind === 'star' && !body.orbit).map(({ body, offsetKm }) => smoothstep(DISK_FADE_RADIUS_PIXELS.gone, DISK_FADE_RADIUS_PIXELS.whole, body.radiusKm / Math.hypot(...offsetKm) / pixelAngle)));
const NO_EYE_STARS = { drawn: 'none', hostShown: 0 };

const STAR_POINT_SLOPE = 0.16;
const STAR_POINT_POWER = 2.5 * STAR_POINT_SLOPE;
const starPointBrightness = (magnitude) => (magnitude < 6.8 ? Math.min(2.5, 0.2 * 10 ** (STAR_POINT_SLOPE * (6.5 - magnitude))) : 0);
const flashingBrightness = (magnitude, flash) => (flash ? starPointBrightness(magnitude - 2.5 * Math.log10(flash.peak)) * (flash.share / flash.peak) ** STAR_POINT_POWER : starPointBrightness(magnitude));

const bendsLight = ({ hole, kind }) => hole || kind === 'wormhole';
const ABSOLUTE_MAGNITUDE_PC = 10;
const nearest = (entries) => entries.reduce((best, entry) => (!best || Math.hypot(...entry.offsetKm) < Math.hypot(...best.offsetKm) ? entry : best), null);
const shownAsPoint = (body) => body.kind !== 'star' || body.pulsar;
const pointMagnitude = (body, offsetKm) => (body.pulsar ? body.magnitude + 5 * Math.log10(Math.hypot(...offsetKm) / KM_PER_PC / ABSOLUTE_MAGNITUDE_PC) : apparentMagnitude(body, offsetKm));

function companionStarPoints(entries) {
  const values = (entries ?? []).filter(({ body }) => body.companion).flatMap(({ body, offsetKm }) => {
    const offset = offsetKm.map((value) => value / KM_PER_PC);
    return [...offset, body.magnitude, body.colour, Math.hypot(...offset), 0, 0, 0];
  });
  return { values: Float32Array.from(values), count: values.length / STAR_FLOATS };
}

function pointsOf(planets, faintest = FAINTEST_FAR_PLANET) {
  const values = planets.flatMap(({ body, offsetKm }) => {
    const apparent = apparentMagnitude(body, offsetKm);
    const offset = offsetKm.map((value) => value / KM_PER_PC);
    return apparent > faintest ? [] : [...offset, apparent - 5 * Math.log10(Math.hypot(...offset) / 10), FAR_PLANET_COLOUR, 0, 0, 0, 0];
  });
  return { values: Float32Array.from(values), count: values.length / STAR_FLOATS };
}

const CALIBRATION_PIXELS = 256;
const CALIBRATION_MARGIN = 1.3;
const CALIBRATION_WIDEST_HALF_ANGLE = Math.PI / 3;
const nanomaggiesOf = (magnitude) => 10 ** (-0.4 * (magnitude - 22.5));
const nearestToCentre = ({ basis }, entries) => entries.reduce((best, entry) => (dot(normalize(entry.offsetKm), basis.forward) > dot(normalize(best.offsetKm), basis.forward) ? entry : best));

const DRAWN_HOWEVER_DARK_RADIUS = 3e-4;
const drawnHoweverDark = ({ body, offsetKm }) => body.kind === 'star' || body.kind === 'mirror' || body.radiusKm / Math.hypot(...offsetKm) > DRAWN_HOWEVER_DARK_RADIUS;
const brightnessRank = (entry) => (drawnHoweverDark(entry) ? -Infinity : apparentMagnitude(entry.body, entry.offsetKm));

function brightestInDistanceOrder(seen) {
  if (seen.length <= MAX_BODIES) return seen;
  const ranks = new Map(seen.map((entry) => [entry, brightnessRank(entry)]));
  const kept = new Set([...seen].sort((a, b) => ranks.get(a) - ranks.get(b)).slice(0, MAX_BODIES));
  return seen.filter((entry) => kept.has(entry));
}

const VALUES_PER_BODY = { uBodyNorth: 3, uBodyFlattening: 1 };
const ROUND = [0, 0];
const shapeGrownBy = ({ lowestShare, rangeShare }, share) => [1 + (lowestShare - 1) * share, rangeShare * share];
const NO_STAR_SHIFT = [0, 0, 0];
const NO_HOLE = [0, 0, 0, 0];
const ONE_STAR_IMAGE = [0];
const FAINTEST_FAR_PLANET = 6.8;
const FAR_PLANET_COLOUR = 0.65;
const SEEN_RADII = 1.5;
const RINGS_SEEN_MARGIN = 1.04;
const GLOW_SEEN_PIXELS = 200;
const SMALLEST_GLOW_ANGLE = 0.01;

function bodyReaches(shown, pixelAngle, coronaShown) {
  const reaches = new Float32Array(MAX_BODIES).fill(1);
  shown.forEach(({ body, offsetKm }, i) => {
    const share = (body.rings ? body.ringOuterKm * RINGS_SEEN_MARGIN : body.radiusKm * SEEN_RADII) / Math.hypot(...offsetKm);
    const everywhere = share >= 1 || (body.kind === 'star' && coronaShown > 0);
    reaches[i] = everywhere ? -1 : Math.cos(Math.min(Math.PI, Math.asin(share) + Math.max(SMALLEST_GLOW_ANGLE, GLOW_SEEN_PIXELS * pixelAngle)));
  });
  return reaches;
}

function angularRadiusOf(body, distanceKm) {
  const sine = body.radiusKm / distanceKm;
  const nearerThanMeanRadius = body.flattening && sine > 1;
  return nearerThanMeanRadius ? sine * (Math.PI / 2) : Math.asin(Math.min(1, sine));
}

const edgeOn = (body, direction) => body.kind === 'mirror' && Math.abs(body.north[0] * direction[0] + body.north[1] * direction[1] + body.north[2] * direction[2]) < MIRROR_OCCLUDES_FROM_COSINE;

const SURROUNDINGS_BINDING = 0;
const SURROUNDINGS_LAYOUT = { eclipsers: MAX_BODIES * ECLIPSERS_PER_BODY, otherSuns: MAX_BODIES * OTHER_SUNS_PER_BODY, stormPlaces: MAX_STORMS, stormLooks: MAX_STORMS, stormEyes: MAX_STORMS };

function bodySurroundings() {
  const values = new Float32Array(4 * Object.values(SURROUNDINGS_LAYOUT).reduce((sum, count) => sum + count, 0));
  let start = 0;
  const parts = Object.entries(SURROUNDINGS_LAYOUT).map(([name, count]) => [name, values.subarray(start, (start += 4 * count))]);
  return { values, ...Object.fromEntries(parts) };
}

function bodyArrays(shown, { slotOf, reliefs, shapes, shareShown }, giants, { starGlow }) {
  const arrays = {
    uBodyPlace: new Float32Array(MAX_BODIES * 4),
    uBodyOccluder: new Float32Array(MAX_BODIES * 4),
    uBodySun: new Float32Array(MAX_BODIES * 4),
    uBodyNorth: new Float32Array(MAX_BODIES * 3),
    uBodyFlattening: new Float32Array(MAX_BODIES),
    uBodyNarrowing: new Float32Array(MAX_BODIES * 4),
    uBodyFigure: new Float32Array(MAX_BODIES * 4),
    uBodyMeridian: new Float32Array(MAX_BODIES * 4),
    uBodyLook: new Float32Array(MAX_BODIES * 4),
    uBodyMap: new Float32Array(MAX_BODIES * 4),
    uBodyGlow: new Float32Array(MAX_BODIES * 4),
    uBodyLamp: new Float32Array(MAX_BODIES * 4),
    uBodyClouds: new Float32Array(MAX_BODIES * 4),
    uBodySurface: new Float32Array(MAX_BODIES * 4),
  };
  const surroundings = bodySurroundings();
  const ringed = shown.findIndex(({ body }) => body.rings);
  const ringedBody = shown[ringed]?.body;
  const rings = { uRingedBody: { int: ringed }, uRingedBodyKm: ringedBody ? (ringedBody.radiusKm * SATURN_RING_OUTER_KM) / ringedBody.ringOuterKm : 0 };
  shown.forEach(({ body, offsetKm, flash }, i) => {
    const distance = Math.hypot(...offsetKm);
    const angularRadius = angularRadiusOf(body, distance);
    const direction = offsetKm.map((value) => value / distance);
    const star = body.kind === 'star';
    const slot = body.map && !body.invented ? slotOf(body.name) : -1;
    const mapped = slot >= 0;
    const mapShown = mapped ? shareShown(body.name) : 0;
    const shape = mapped ? shapes[slot] : null;
    const relief = mapped && !shape ? reliefs[slot] : 0;
    const giantFaces = body.kind === 'giant' ? giants.facesOf(body.name) : null;
    arrays.uBodyPlace.set([...direction, angularRadius], i * 4);
    arrays.uBodyOccluder.set([...direction, star || body.shades || edgeOn(body, direction) ? 0 : angularRadius], i * 4);
    arrays.uBodySun.set([...body.sunward, body.sunAngularRadius], i * 4);
    body.eclipsers.forEach(({ offsetKm: eclipserKm, radiusKm, reddens }, k) =>
      surroundings.eclipsers.set([...eclipserKm.map((value) => value / body.radiusKm), ((reddens ? REDDENING_ECLIPSER_SIGN : 1) * radiusKm) / body.radiusKm], (i * ECLIPSERS_PER_BODY + k) * 4));
    arrays.uBodyNorth.set(body.north, i * 3);
    arrays.uBodyFlattening[i] = body.flattening ?? 0;
    arrays.uBodySurface.set([body.invented?.wet ? 1 : 0, body.invented?.openSea ?? (mapped ? body.ground?.craters ?? 0 : 0), body.thickAir?.dayKelvin ?? 0, body.radiusKm], i * 4);
    arrays.uBodyNarrowing.set([...narrowAxis(body).map((value) => value * Math.sqrt(1 / (1 - (body.narrowing ?? 0)) - 1)), longestRadiusKm(body) / body.radiusKm], i * 4);
    arrays.uBodyFigure.set([body.flattening ?? 0, ...(shape ? shapeGrownBy(shape, mapShown) : ROUND), body.lunarLambert ? 1 : 0], i * 4);
    arrays.uBodyMeridian.set([...(body.cloudMeridian || body.meridian), mapShown], i * 4);
    arrays.uBodyLook.set([...body.tint.map((value) => (star ? value * starGlow : value)), body.invented ? INVENTED_ROCKY_CODE : BODY_KIND_CODES[body.kind]], i * 4);
    arrays.uBodyGlow.set([...(body.shines ? MIRROR_GLOW : body.glow ?? NO_GLOW), 1 - (body.lightShare ?? 1)], i * 4);
    arrays.uBodyLamp.set([...(body.lamp ?? UNLIT_LAMP), body.tideLocked ? 1 : 0], i * 4);
    (body.otherSuns ?? []).slice(0, OTHER_SUNS_PER_BODY).forEach(({ toward, visualShare, kelvin }, k) =>
      surroundings.otherSuns.set([...toward.map((value) => value * visualShare), kelvin], (i * OTHER_SUNS_PER_BODY + k) * 4));
    const cloudMap = body.invented?.cloudMap ?? EARTH_CLOUDS;
    const cloudiness = body.invented?.cloudiness ?? body.invented?.terrain?.cloudiness ?? 1;
    arrays.uBodyClouds.set([cloudMap, body.cloudTurn ?? 0, cloudMap === EARTH_CLOUDS ? cloudiness : cloudiness * shareShown(cloudMap), body.tideLocked ? 1 : 0], i * 4);
    arrays.uBodyMap.set([
      slot,
      giantFaces ? giantFaces.now : body.invented?.seed ?? relief,
      star ? body.kelvin ?? 0 : giantFaces ? giantFaces.next : body.invented?.kelvin ?? body.measured?.kelvin ?? body.roughness ?? 0,
      shownAsPoint(body) ? flashingBrightness(pointMagnitude(body, offsetKm), flash) : 0,
    ], i * 4);
  });
  const stormCount = placeStorms(shown, surroundings);
  return { arrays, count: shown.length, rings, surroundings: surroundings.values, stormCount };
}

const inCloudFrame = ([x, y, z], turn) => [x * Math.cos(turn) + y * Math.sin(turn), y * Math.cos(turn) - x * Math.sin(turn), z];

function placeStorms(shown, { stormPlaces, stormLooks, stormEyes }) {
  const { storms = [], cloudTurn } = shown.find(({ body }) => body.storms?.length)?.body ?? {};
  storms.forEach(({ centre, reach, southern, turned, pattern, strength, eye, eyeOpen }, i) => {
    stormPlaces.set([...inCloudFrame(centre, cloudTurn), reach], i * 4);
    stormLooks.set([Math.cos(reach), southern ? -1 : 1, Math.cos(turned), Math.sin(turned)], i * 4);
    stormEyes.set([pattern, strength, eye, eyeOpen], i * 4);
  });
  return storms.length;
}

function planetUniforms(planet, camera) {
  if (!planet) return NO_PLANET;
  const offset = planet.centre.map((value, axis) => value - camera[axis]);
  const distance = Math.hypot(...offset);
  return {
    uPlanet: [...offset.map((value) => value / distance), Math.asin(Math.min(1, planet.radius / distance))],
    uPlanetSun: planet.sunward,
    uPlanetNorth: planet.north,
    uPlanetSpin: planet.spin,
  };
}

const PROGRAM_SOURCES = {
  eyeProgram: [FULLSCREEN_VERTEX, EYE_FRAGMENT],
  surfacesProgram: [FULLSCREEN_VERTEX, SURFACES_FRAGMENT],
  inventedSurfacesProgram: [FULLSCREEN_VERTEX, INVENTED_SURFACES_FRAGMENT],
  bodiesProgram: [FULLSCREEN_VERTEX, BODIES_FRAGMENT],
  skyProgram: [FULLSCREEN_VERTEX, SKY_FRAGMENT],
  skyFromCubeProgram: [FULLSCREEN_VERTEX, SKY_FROM_CUBE_FRAGMENT],
  groundSkyProgram: [FULLSCREEN_VERTEX, GROUND_SKY_FRAGMENT],
  cloudKeptProgram: [FULLSCREEN_VERTEX, CLOUD_KEPT_FRAGMENT],
  cloudProgram: [FULLSCREEN_VERTEX, CLOUD_FRAGMENT],
  clearSightProgram: [FULLSCREEN_VERTEX, CLEAR_SIGHT_FRAGMENT],
  hazeProgram: [FULLSCREEN_VERTEX, HAZE_FRAGMENT],
  cloudsBeforeCraftProgram: [FULLSCREEN_VERTEX, CLOUDS_BEFORE_CRAFT_FRAGMENT],
  cloudNearbyProgram: [FULLSCREEN_VERTEX, CLOUD_NEARBY_FRAGMENT],
  cloudBillowsProgram: [FULLSCREEN_VERTEX, CLOUD_BILLOWS_FRAGMENT],
  stormPatternsProgram: [FULLSCREEN_VERTEX, STORM_PATTERNS_FRAGMENT],
  patchProgram: [PATCH_VERTEX, PATCH_FRAGMENT],
  groundHiddenProgram: [GROUND_HIDDEN_VERTEX, GROUND_HIDDEN_FRAGMENT],
  groundKeptProgram: [FULLSCREEN_VERTEX, GROUND_KEPT_FRAGMENT],
  groundMaterialProgram: [FULLSCREEN_VERTEX, GROUND_MATERIAL_FRAGMENT],
  groundLightProgram: [FULLSCREEN_VERTEX, GROUND_LIGHT_FRAGMENT],
  riverProgram: [RIVER_VERTEX, RIVER_FRAGMENT],
  shadowProgram: [SHADOW_VERTEX, SHADOW_FRAGMENT],
  buildingProgram: [BUILDING_VERTEX, BUILDING_FRAGMENT],
  buildingShadowProgram: [BUILDING_SHADOW_VERTEX, SHADOW_FRAGMENT],
  roadProgram: [ROAD_VERTEX, ROAD_FRAGMENT],
  pillarProgram: [PILLAR_VERTEX, ROAD_FRAGMENT],
  paintedRoadProgram: [PAINTED_ROAD_VERTEX, PAINTED_ROAD_FRAGMENT],
  carProgram: [CAR_VERTEX, CAR_FRAGMENT],
  headlightPoolProgram: [HEADLIGHT_POOL_VERTEX, HEADLIGHT_POOL_FRAGMENT],
  carLightProgram: [CAR_LIGHT_VERTEX, CAR_LIGHT_FRAGMENT],
  streetCarProgram: [STREET_CAR_VERTEX, CAR_FRAGMENT],
  distantStreetCarProgram: [DISTANT_STREET_CAR_VERTEX, DISTANT_CAR_FRAGMENT],
  streetPoolProgram: [STREET_POOL_VERTEX, HEADLIGHT_POOL_FRAGMENT],
  streetLightProgram: [STREET_LIGHT_VERTEX, CAR_LIGHT_FRAGMENT],
  eyeStarProgram: [EYE_STAR_VERTEX, EYE_STAR_FRAGMENT],
  cameraStarProgram: [CAMERA_STAR_VERTEX, CAMERA_STAR_FRAGMENT],
  cameraBodiesProgram: [FULLSCREEN_VERTEX, CAMERA_BODIES_FRAGMENT],
  developProgram: [FULLSCREEN_VERTEX, DEVELOP_FRAGMENT],
  sampleProgram: [FULLSCREEN_VERTEX, SAMPLE_FRAGMENT],
  meterProgram: [FULLSCREEN_VERTEX, METER_FRAGMENT],
};

export async function createRenderer(canvas, armMap, galaxies, showProgress) {
  const gl = createContext(canvas);
  if (!gl) return null;

  const emptyVao = gl.createVertexArray();
  gl.bindBufferBase(gl.UNIFORM_BUFFER, SURROUNDINGS_BINDING, gl.createBuffer());
  gl.bufferData(gl.UNIFORM_BUFFER, bodySurroundings().values, gl.DYNAMIC_DRAW);
  let surroundingsSent = null;

  function sendSurroundings(values) {
    if (values === surroundingsSent) return;
    gl.bufferData(gl.UNIFORM_BUFFER, values, gl.DYNAMIC_DRAW);
    surroundingsSent = values;
  }

  const bakeMapEdges = createMapEdges(gl, emptyVao, BODY_MAP_SIZE);
  const giants = createGiantPainter(gl, emptyVao);
  const blackHoleView = createBlackHoleView(gl, emptyVao, { latticeUnit: LATTICE_UNIT });
  const inventedGround = createInventedGround(gl, { emptyVao, latticeUnit: LATTICE_UNIT, colourUnit: INVENTED_COLOUR_UNIT, landUnit: INVENTED_LAND_UNIT, heightUnit: BODY_HEIGHT_UNIT, heightLayerOf: (name) => mapSlotOf(name), heightRangeOf: (slot) => mapRanges[slot] });
  const {
    skyProgram, skyFromCubeProgram, eyeProgram, surfacesProgram, inventedSurfacesProgram, bodiesProgram, groundSkyProgram, cloudKeptProgram, cloudProgram, clearSightProgram, hazeProgram, cloudsBeforeCraftProgram, cloudNearbyProgram, stormPatternsProgram, cloudBillowsProgram, patchProgram, groundHiddenProgram, groundKeptProgram, groundMaterialProgram, groundLightProgram, riverProgram, shadowProgram, buildingProgram, buildingShadowProgram, roadProgram, pillarProgram, paintedRoadProgram, carProgram, headlightPoolProgram, carLightProgram, streetCarProgram, distantStreetCarProgram, streetPoolProgram, streetLightProgram,
    eyeStarProgram, cameraStarProgram, cameraBodiesProgram, developProgram, sampleProgram, meterProgram,
  } = await createPrograms(gl, PROGRAM_SOURCES, showProgress, {
    cloudProgram: (program) => compileVariantForTarget(gl, program, createTarget(gl, 1, 1, CLOUD_PASS_OUTPUTS), emptyVao),
    groundMaterialProgram: (program) => compileVariantForTarget(gl, program, createMaterialTarget(gl, 1, 1), emptyVao),
  });
  let shadowMaps = null;
  const repeatingNoise = ({ size, texels }, stored, channels) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + GROUND_DETAIL_UNIT);
    gl.bindTexture(gl.TEXTURE_3D, texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(gl.TEXTURE_3D, 0, stored, size, size, size, 0, channels, gl.UNSIGNED_BYTE, texels);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, wrap, gl.REPEAT);
    gl.activeTexture(gl.TEXTURE0);
    return texture;
  };
  const groundDetail = groundDetailTexels();
  const groundDetailTexture = repeatingNoise(groundDetail, gl.RGBA8, gl.RGBA);
  const cloudNoiseTexture = repeatingNoise(cloudNoiseTexels(groundDetail), gl.RG8, gl.RG);
  const patchIndexBuffer = gl.createBuffer();
  const patchIndexCount = (() => {
    const indices = patchIndices();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, patchIndexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    return indices.length;
  })();
  const COVERED_BY_GROUND = gl.GREATER;
  const CLEAR_OF_GROUND = gl.EQUAL;
  let groundTarget = null;
  let bodiesSeenTargets = null;
  let inventedSurfacesTarget = null;
  let cloudBillows = null;
  let cloudTargets = [];
  let hazeTarget = null;
  const sunSight = createSunSight(gl, { outputs: CLOUD_PASS_OUTPUTS });
  const noGroundView = createFloatTexture(gl, 1, 1);
  let cloudsBeforeCraftTarget = null;
  let cloudFrame = 0;
  let previousCloudView = null;
  let materialFrame = 0;
  let previousMaterialView = null;
  let arrivedAt = -Infinity;
  let riverSeconds = 0;
  const seaView = createSea();
  let seaSeconds = 0;
  let auroraSeconds = 0;
  const sampleTarget = createByteTarget(gl, SAMPLE_WIDTH, SAMPLE_HEIGHT);
  const photoMeter = createPhotoMeter(gl, emptyVao, meterProgram, armMap);

  const armTexture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, armTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, MAP_SIZE, MAP_SIZE, 0, gl.RG, gl.FLOAT, armMap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const createNoiseTexture = (unit, size, noise) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_3D, texture);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, size, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, noise);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, wrap, gl.REPEAT);
    gl.activeTexture(gl.TEXTURE0);
    return texture;
  };
  const random = createRandom(NOISE_SEED);
  const noiseTexture = createNoiseTexture(0, NOISE_SIZE, new Uint8Array(NOISE_SIZE ** 3).map(() => Math.floor(random.next() * 256)));
  createNoiseTexture(LATTICE_UNIT, LATTICE_PERIOD, latticeBytes());
  const mappedDustTexture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + MAPPED_DUST_UNIT);
  gl.bindTexture(gl.TEXTURE_3D, mappedDustTexture);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, 1, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(1));
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, wrap, gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0);
  let mappedDustShape = { uMappedDustReach: 0, uMappedDustHalfSize: [1, 1, 1], uMappedDustLog: [0, 0], uMappedDustFirstOctave: 0 };
  const ringProfileTexture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + RING_PROFILE_UNIT);
  gl.bindTexture(gl.TEXTURE_2D, ringProfileTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 1, 1, 0, gl.RED, gl.FLOAT, new Float32Array(1));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.activeTexture(gl.TEXTURE0);
  let ringProfileShape = { uRingProfileStartKm: 0, uRingProfileKmPerValue: 1 };
  let ringProfilePlacement = new Int32Array(2 * RING_PROFILE_LEVELS);
  const youngMapTexture = createYoungMapTexture(gl, galaxies);
  const armMapTexture = createArmMapTexture(gl, galaxies);

  const createBodyMaps = (unit, format, layersPerMap = 1) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, format, ...BODY_MAP_SIZE, layersPerMap * MAP_SLOTS);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    return texture;
  };
  const bodyColourMaps = createBodyMaps(BODY_COLOUR_UNIT, gl.RGBA8, LAYERS_PER_MAP);
  const bodyHeightMaps = createBodyMaps(BODY_HEIGHT_UNIT, gl.R16F);
  const mapRelief = [];
  const mapRanges = [];
  const mapShapes = [];
  const mapSlots = new Map();
  const fadeIns = createFadeIns();

  let coastTexture = null;

  function loadCoasts({ width, height, values }) {
    gl.deleteTexture(coastTexture);
    coastTexture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + COAST_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, coastTexture);
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(width)) + 1, gl.R8, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RED, gl.UNSIGNED_BYTE, values);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE0);
  }

  function loadBodyMap(slot, name, { colour, heights, coastMask, relief, shape, ground }) {
    if (coastMask) loadCoasts(coastMask);
    gl.activeTexture(gl.TEXTURE0 + BODY_HEIGHT_UNIT);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, bodyHeightMaps);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, slot, ...BODY_MAP_SIZE, 1, gl.RED, gl.FLOAT, Float32Array.from(heights.values, (value) => value / 255));
    gl.activeTexture(gl.TEXTURE0);
    bakeMapEdges(bodyColourMaps, slot, MAP_SLOTS, colour);
    mapRelief[slot] = relief;
    mapRanges[slot] = ground;
    mapShapes[slot] = shape;
    mapSlots.set(name, slot);
    fadeIns.arrive(name);
  }

  function releaseBodyMap(name) {
    const slot = mapSlots.get(name);
    if (slot === undefined) return;
    mapSlots.delete(name);
    fadeIns.leave(name);
    delete mapRelief[slot];
    delete mapRanges[slot];
    delete mapShapes[slot];
  }

  const mapSlotOf = (name) => mapSlots.get(name) ?? -1;

  const cloudMap = gl.createTexture();
  let cloudMapOn = false;
  let cloudNearby = null;
  const cloudNearbyTarget = createTarget(gl, CLOUD_NEARBY_WIDTH, CLOUD_NEARBY_WIDTH);
  gl.activeTexture(gl.TEXTURE0 + CLOUD_NEARBY_UNIT);
  gl.bindTexture(gl.TEXTURE_2D, cloudNearbyTarget.textures[0]);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.activeTexture(gl.TEXTURE0);
  gl.activeTexture(gl.TEXTURE0 + CLOUD_MAP_UNIT);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, cloudMap);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(CLOUD_MAP_SIZE[0])) + 1, gl.R8, ...CLOUD_MAP_SIZE, CLOUD_MAP_LAYERS);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0);

  function drawStormPatterns() {
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, cloudMap, 0, STORM_PATTERN_LAYER);
    gl.viewport(0, 0, ...CLOUD_MAP_SIZE);
    gl.useProgram(stormPatternsProgram.program);
    gl.uniform1i(stormPatternsProgram.uniforms.uLattice, LATTICE_UNIT);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.deleteFramebuffer(framebuffer);
  }

  function loadCloudMap(images) {
    gl.activeTexture(gl.TEXTURE0 + CLOUD_MAP_UNIT);
    images.forEach((image, layer) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, ...CLOUD_MAP_SIZE, 1, gl.RED, gl.UNSIGNED_BYTE, image));
    drawStormPatterns();
    gl.activeTexture(gl.TEXTURE0 + CLOUD_MAP_UNIT);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.activeTexture(gl.TEXTURE0);
    cloudMapOn = true;
    fadeIns.arrive(EARTH_CLOUDS);
    cloudNearby = null;
  }

  let simulatedClouds = null;
  let cloudsShown = true;

  function prepareSimulatedClouds() {
    simulatedClouds = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, simulatedClouds);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(SIMULATED_CLOUD_SIZE[0])) + 1, gl.RG8, ...SIMULATED_CLOUD_SIZE, SIMULATED_CLOUD_MAPS);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  function loadSimulatedClouds(layer, image) {
    gl.activeTexture(gl.TEXTURE0 + SIMULATED_CLOUDS_UNIT);
    if (!simulatedClouds) prepareSimulatedClouds();
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, ...SIMULATED_CLOUD_SIZE, 1, gl.RG, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.activeTexture(gl.TEXTURE0);
    fadeIns.arrive(layer);
    cloudNearby = null;
  }

  let cityLightsOn = false;

  function loadCityLights(image) {
    gl.activeTexture(gl.TEXTURE0 + CITY_LIGHTS_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(image.width)) + 1, gl.R8, image.width, image.height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RED, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE0);
    image.close();
    cityLightsOn = true;
    fadeIns.arrive(CITY_LIGHTS);
  }

  function litAtNight(body) {
    if (body.civilization) return speculationShown() && inventedGround.isPainted(body);
    return body.settlement ? settlementShown(body) : cityLightsOn && body.cityLights > 0;
  }

  function largestLit(shown) {
    const sizes = shown.map(({ body, offsetKm }) => (litAtNight(body) ? body.radiusKm / Math.hypot(...offsetKm) : 0));
    const largest = Math.max(0, ...sizes);
    return largest > 0 ? sizes.indexOf(largest) : -1;
  }

  function useCityLights(program, shown) {
    const lit = largestLit(shown);
    if (lit < 0) return setUniforms(gl, program, { uLitBody: { int: lit } });
    const { radiusKm, cityLights, civilization, settlement } = shown[lit].body;
    if (settlement) {
      settlements.paint(shown[lit].body);
      gl.uniform1i(program.uniforms.uInventedLand, SETTLEMENTS_UNIT);
    }
    const { dim, bright } = (civilization ?? settlement)?.lamps ?? EARTH_LAMPS;
    const madeUp = civilization || settlement;
    setUniforms(gl, program, { uLitBody: { int: lit }, uLitBodyKm: radiusKm, uCityLightsOn: madeUp ? cityLights ?? 1 : cityLights * fadeIns.share(CITY_LIGHTS), uCitiesInvented: madeUp ? 1 : 0, uCityChannel: settlement ? [1, 0] : [0, 1], uLampDim: dim, uLampBright: bright });
  }

  let giantCellsProgram = null;
  let compilingGiantCells = null;

  function giantCellsReady() {
    compilingGiantCells ??= startProgram(gl, FULLSCREEN_VERTEX, GIANT_CELLS_FRAGMENT);
    if (!giantCellsProgram && compilingGiantCells.ready()) giantCellsProgram = compilingGiantCells.finish();
    return Boolean(giantCellsProgram);
  }

  function drawGiantCells(bodies, view, useEyeView) {
    const { shown } = packedBodies(bodies);
    const index = shown.findIndex(({ body }) => body.giantCells);
    if (index < 0) return;
    const { body, offsetKm } = shown[index];
    const cellsShown = cellsShownAt(body.radiusKm / Math.hypot(...offsetKm) / view.pixelAngle);
    if (!giantCellsReady() || !cellsShown) return;
    const glow = solarFilter ? MADE_UP_FILTERED_DISK_GLOW : glowWith(cellsShown, SUN_DISK_GLOW);
    useEyeView(giantCellsProgram);
    const { turns, phases, lumpDrift } = cellsAt(starYears(), LATTICE_PERIOD);
    gl.uniform2iv(giantCellsProgram.uniforms.uCellTurn, turns);
    setUniforms(gl, giantCellsProgram, { uCellBody: { int: index }, uCellSeed: body.giantCells.seed, uCellKelvin: body.kelvin, uCellLook: body.tint.map((value) => value * glow), uCellPhase: phases, uCellsShown: cellsShown, uLumpDrift: lumpDrift });
    drawFullscreen();
  }

  let starFace = null;

  function starFaceReady() {
    starFace ??= { compiling: startProgram(gl, FULLSCREEN_VERTEX, STAR_FACE_FRAGMENT), program: null, sunspots: null };
    if (!starFace.program && starFace.compiling.ready()) {
      starFace.program = starFace.compiling.finish();
      gl.activeTexture(gl.TEXTURE0 + SUNSPOTS_UNIT);
      starFace.sunspots = createSunspotTexture(gl);
      gl.activeTexture(gl.TEXTURE0);
    }
    return Boolean(starFace.program);
  }

  function fillSunspots({ body, offsetKm }, distanceKm) {
    const towardEye = [body.meridian, narrowAxis(body), body.north].map((axis) => -dot(axis, offsetKm) / distanceKm);
    gl.activeTexture(gl.TEXTURE0 + SUNSPOTS_UNIT);
    const groups = starFace.sunspots.fill(starYears(), towardEye, distanceKm / body.radiusKm);
    gl.activeTexture(gl.TEXTURE0);
    return groups;
  }

  function starFaceDetail({ body, offsetKm }, view) {
    if (body.kind !== 'star') return null;
    const distanceKm = Math.hypot(...offsetKm);
    const spotted = solarFilter && body.sunspots && largeEnoughForSpots(body.radiusKm / distanceKm / view.pixelAngle);
    const granules = granulesOf(body);
    const nearestFootprint = (view.pixelAngle * (distanceKm - body.radiusKm)) / body.radiusKm;
    const granulated = granules && granulesResolved(granules, nearestFootprint);
    return spotted || granulated ? { distanceKm, spotted, granules: granulated ? granules : null } : null;
  }

  let starFacesDrawnAtYears = 0;

  function drawStarFaces(bodies, view, useView) {
    const years = starYears();
    packedBodies(bodies).shown.forEach((shown, index) => {
      const detail = starFaceDetail(shown, view);
      if (!detail || !starFaceReady()) return;
      useView(starFace.program);
      const groups = detail.spotted ? fillSunspots(shown, detail.distanceKm) : 0;
      setUniforms(gl, starFace.program, { uSunspots: { int: SUNSPOTS_UNIT }, uSunspotGroups: { int: groups }, uStarBody: { int: index }, ...granuleUniforms(detail.granules, years, years - starFacesDrawnAtYears) });
      drawFullscreen();
    });
    starFacesDrawnAtYears = years;
  }

  let motionBlur = null;
  let systemLight = SUNLIGHT;
  let solarFilter = false;
  const gasView = createGasView(gl, emptyVao, cloudNoiseTexture);
  const craftView = createCraftView(gl, emptyVao, gasView);
  const tornadoView = createTornadoView(gl, gasView);
  const dustDevilView = createDustDevilView(gl, { emptyVao, gasView });
  const showerView = createShowerView(gl, gasView);
  const plumeView = createPlumeView(gl, emptyVao);
  const buildingView = createBuildingView(gl, { surfaceProgram: buildingProgram, shadowProgram: buildingShadowProgram });
  const launchSiteView = createLaunchSiteView(gl);
  const roadView = createRoadView(gl, { roadProgram, pillarProgram, paintedRoadProgram, carProgram, headlightPoolProgram, carLightProgram });
  const streetView = createStreetView(gl, { streetCarProgram, distantStreetCarProgram, streetPoolProgram, streetLightProgram });

  function releaseCityTile(tile) {
    buildingView.release(tile);
    streetView.release(tile);
  }

  const auroraView = createAuroraView(gl, emptyVao, { bindRingProfile });
  const lightningView = createLightningView(gl, emptyVao, { cloudMapUnit: CLOUD_MAP_UNIT, latticeUnit: LATTICE_UNIT, glowUnit: LIGHTNING_UNIT });
  const rainView = createRainView(gl, emptyVao, { cloudNearbyUnit: CLOUD_NEARBY_UNIT });
  const settlements = createSettlementPainter(gl, SETTLEMENTS_UNIT);

  function placeCities(program, ground) {
    const grown = ground && litAtNight(ground.body) ? cityGrowth(ground.body) : 0;
    if (!grown) return setUniforms(gl, program, { uCitiesGrown: 0 });
    const { face, x, y } = cityPlaceOf(ground.frame.up);
    const cell = [Math.floor(x), Math.floor(y)];
    gl.uniform3iv(program.uniforms.uCityCell, [...cell, face]);
    setUniforms(gl, program, { uCitiesGrown: grown, uCityPlace: [x - cell[0], y - cell[1]] });
  }

  let packed = null;

  function packedBodies(seen) {
    const starGlow = solarFilter ? MADE_UP_FILTERED_DISK_GLOW : SUN_DISK_GLOW;
    if (packed?.seen === seen && packed.starGlow === starGlow) return packed;
    const shown = brightestInDistanceOrder(seen ?? []);
    packed = { seen, starGlow, shown, haze: hazeUniforms(shown), ...bodyArrays(shown, { slotOf: mapSlotOf, reliefs: mapRelief, shapes: mapShapes, shareShown: fadeIns.share }, giants, { starGlow }) };
    return packed;
  }

  function setBodies(program, seen, ground, pixelAngle = 0, standingOn = ground?.body) {
    if (program.uniforms.uCloudNearby) gl.uniform1i(program.uniforms.uCloudNearby, CLOUD_NEARBY_UNIT);
    if (cloudNearby) setUniforms(gl, program, { uCloudNearbyUp: cloudNearby.up, uCloudNearbyEast: cloudNearby.east });
    if (program.uniforms.uLattice) gl.uniform1i(program.uniforms.uLattice, LATTICE_UNIT);
    if (program.uniforms.uCloudMap) gl.uniform1i(program.uniforms.uCloudMap, CLOUD_MAP_UNIT);
    if (program.uniforms.uSimulatedClouds) gl.uniform1i(program.uniforms.uSimulatedClouds, SIMULATED_CLOUDS_UNIT);
    setUniforms(gl, program, { uSimulatedCloudsOn: simulatedClouds && cloudsShown ? 1 : 0, uCloudMapOn: cloudsShown ? fadeIns.share(EARTH_CLOUDS) : 0, uGroundCloudsMapped: ground?.settings.clouds?.mapped ? 1 : 0 });
    const { shown, arrays, count, rings, haze, surroundings, stormCount } = packedBodies(seen);
    sendSurroundings(surroundings);
    inventedGround.bind(program, shown);
    if (program.uniforms.uCityLights) {
      gl.uniform1i(program.uniforms.uCityLights, CITY_LIGHTS_UNIT);
      useCityLights(program, shown);
    }
    const groundValues = groundUniforms(ground, shown);
    setUniforms(gl, program, groundValues);
    if (program.uniforms.uCitiesGrown) placeCities(program, ground);
    if (groundValues.uGround.int >= 0 && program.uniforms.uGroundAnchor) gl.uniform3iv(program.uniforms.uGroundAnchor, ground.frame.anchor);
    setUniforms(gl, program, { uHazeBody: haze.bodies });
    setUniforms(gl, program, { uStormCount: { int: stormCount } });
    for (const [name, values] of Object.entries({ ...arrays, ...haze.arrays })) setArray(gl, program, name, values, VALUES_PER_BODY[name] ?? 4);
    const sunUneclipsed = sunShareVisible(seen ?? [], standingOn?.name);
    const sunVisible = standingOn?.lightShare ?? sunUneclipsed;
    const sunSeen = sunUneclipsed * (standingOn?.sunThroughShade ?? 1);
    const coronaShown = Math.max(0, 1 - sunUneclipsed / CORONA_FADE_SHARE) ** 2;
    const sunShown = layersHidden.stars ? 0 : 1;
    setUniforms(gl, program, { uStarlight: systemLight, uBodyCount: { int: count }, ...rings, uSunVisible: sunVisible, uSunSeen: sunShown * sunSeen, uCoronaShown: sunShown * coronaShown });
    if (program.uniforms.uRingProfile) bindRingProfile(program);
    if (program.uniforms.uBodyReach) gl.uniform1fv(program.uniforms.uBodyReach, bodyReaches(shown, pixelAngle, coronaShown));
    if (program.uniforms.uBodyHeight) {
      gl.activeTexture(gl.TEXTURE0 + BODY_HEIGHT_UNIT);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, bodyHeightMaps);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(program.uniforms.uBodyHeight, BODY_HEIGHT_UNIT);
    }
    if (program.uniforms.uCoasts) {
      gl.activeTexture(gl.TEXTURE0 + COAST_UNIT);
      gl.bindTexture(gl.TEXTURE_2D, coastTexture);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(program.uniforms.uCoasts, COAST_UNIT);
    }
    if (program.uniforms.uBodyColour) {
      gl.activeTexture(gl.TEXTURE0 + BODY_COLOUR_UNIT);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, bodyColourMaps);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(program.uniforms.uBodyColour, BODY_COLOUR_UNIT);
      giants.bind(program);
    }
  }

  const model = modelUniforms();
  [skyProgram, eyeStarProgram, cameraStarProgram].forEach((program) => {
    gl.useProgram(program.program);
    setUniforms(gl, program, model);
  });

  function makeStarBuffer() {
    const buffer = gl.createBuffer();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STAR_FLOATS * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, STAR_FLOATS * 4, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, STAR_FLOATS * 4, 24);
    gl.bindVertexArray(null);
    return { buffer, vao, count: 0, years: 0 };
  }
  const eyeStars = makeStarBuffer();
  const companionStars = makeStarBuffer();
  const cameraStars = makeStarBuffer();
  const cameraBodyPoints = makeStarBuffer();
  const farStars = makeStarBuffer();
  const farPlanets = makeStarBuffer();
  let farStarsShown = null;

  function uploadStars(target, stars) {
    gl.bindBuffer(gl.ARRAY_BUFFER, target.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, stars.values, gl.STATIC_DRAW);
    target.count = stars.count;
    target.years = stars.years ?? starYears();
  }

  const tables = new Float32Array(TABLE_WIDTH * TABLE_HEIGHT * 4);
  const tableTexture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tableTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

  let cameraSignal = null;
  let cameraPicture = null;

  const createSkyCube = (unit, size, format = gl.RGBA16F) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, texture);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 1, format, size, size);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    return texture;
  };
  const skyCube = createSkyCube(SKY_CUBE_UNIT, SKY_CUBE_SIZE);
  let layersHidden = { stars: false, airyDisks: false, spikes: false, nebulae: false, galaxies: false };
  const pointStarsHidden = () => layersHidden.stars || layersHidden.airyDisks;
  const hiddenLayerUniforms = () => ({ uSpikesHidden: layersHidden.spikes ? 1 : 0, uAiryDisksHidden: pointStarsHidden() ? 1 : 0, uStarsHidden: layersHidden.stars ? 1 : 0 });
  const eyeStarsDrawn = (host, bodies, pixelAngle) => {
    if (layersHidden.stars) return NO_EYE_STARS;
    if (!layersHidden.airyDisks) return { drawn: 'all', hostShown: 1 };
    const hostShown = host ? hostDiskShown(bodies, pixelAngle) : 0;
    return hostShown > 0 ? { drawn: 'host', hostShown } : NO_EYE_STARS;
  };

  function hideLayers(hidden) {
    const skyChanged = ['stars', 'nebulae', 'galaxies'].some((key) => hidden[key] !== layersHidden[key]);
    layersHidden = { ...hidden };
    if (!skyChanged) return;
    keptSky.place = null;
    farSky.place = null;
    tiledSky.place = null;
  }

  let [keptSky, farSky] = KEPT_SKY_UNITS.map((unit) => ({ unit, cube: createSkyCube(unit, KEPT_SKY_SIZE), distanceAndGasCube: createSkyCube(SKY_DISTANCE_AND_GAS_UNIT, KEPT_SKY_SIZE, gl.RG16F), place: null, ready: false }));
  const skyCubeFramebuffer = gl.createFramebuffer();

  const warpTable = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + WARP_TABLE_UNIT);
  gl.bindTexture(gl.TEXTURE_2D, warpTable);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, 1, 1, 0, gl.RG, gl.FLOAT, new Float32Array([0, 0]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.activeTexture(gl.TEXTURE0);
  let warpShape = { uWarpAngleMin: 1, uWarpAngleCount: { int: 2 }, uWarpSpeedCount: { int: 1 } };

  function loadWarpTable(optics) {
    gl.activeTexture(gl.TEXTURE0 + WARP_TABLE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, warpTable);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, optics.angleCount, optics.speedCount, 0, gl.RG, gl.FLOAT, optics.table);
    gl.activeTexture(gl.TEXTURE0);
    warpShape = { uWarpAngleMin: optics.smallestAngle, uWarpAngleCount: { int: optics.angleCount }, uWarpSpeedCount: { int: optics.speedCount } };
  }

  function bindWarp(program, warp, adaptation) {
    gl.activeTexture(gl.TEXTURE0 + SKY_CUBE_UNIT);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyCube);
    gl.activeTexture(gl.TEXTURE0 + WARP_TABLE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, warpTable);
    gl.activeTexture(gl.TEXTURE0);
    if (program.uniforms.uSkyCube) gl.uniform1i(program.uniforms.uSkyCube, SKY_CUBE_UNIT);
    if (program.uniforms.uWarpTable) gl.uniform1i(program.uniforms.uWarpTable, WARP_TABLE_UNIT);
    const values = warp ? { uWarpAxis: [...warp.axis, 1], uWarpRow: warp.row, uGlareLux: warp.glareLux, uShutter: warp.shutter } : NO_WARP;
    setUniforms(gl, program, { ...warpShape, ...values, uBandToPhysical: BAND_TO_PHYSICAL, uAdaptation: adaptation });
  }

  function drawSkyCubeFace(cube, size, face, { camera, nebulae, stars }, distanceAndGasCube = null) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, skyCubeFramebuffer);
    gl.viewport(0, 0, size, size);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, cube, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, distanceAndGasCube, 0);
    gl.drawBuffers(distanceAndGasCube ? [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1] : [gl.COLOR_ATTACHMENT0]);
    drawSky({ camera, basis: SKY_CUBE_FACES[face], tanHalf: [1, 1], pixelAngle: Math.PI / 2 / size }, nebulae, stars.reaches, 1, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function captureSkyCube(place) {
    SKY_CUBE_FACES.forEach((_, face) => drawSkyCubeFace(skyCube, SKY_CUBE_SIZE, face, place));
  }

  const skyStillMatches = ({ place: kept }, { camera, stars }) =>
    kept
    && Math.hypot(...camera.map((value, axis) => value - kept.camera[axis])) < KEPT_SKY_DRIFT_PC
    && stars.reaches.every((reach, bin) => Math.abs(reach - kept.reaches[bin]) <= KEPT_SKY_REACH_CHANGE * Math.max(reach, kept.reaches[bin]));

  function scissored(x, y, width, height, draw) {
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(x, y, width, height);
    draw();
    gl.disable(gl.SCISSOR_TEST);
  }

  function growSky(sky, place) {
    if (!skyStillMatches(sky, place)) {
      Object.assign(sky, { place: { camera: [...place.camera], reaches: [...place.stars.reaches] }, tiles: 0, ready: false });
      return;
    }
    if (sky.ready) return;
    const tile = sky.tiles++;
    const withinFace = tile % KEPT_SKY_TILES_ACROSS ** 2;
    const column = withinFace % KEPT_SKY_TILES_ACROSS;
    const row = Math.floor(withinFace / KEPT_SKY_TILES_ACROSS);
    scissored(column * KEPT_SKY_TILE, row * KEPT_SKY_TILE, KEPT_SKY_TILE, KEPT_SKY_TILE, () =>
      drawSkyCubeFace(sky.cube, KEPT_SKY_SIZE, Math.floor(tile / KEPT_SKY_TILES_ACROSS ** 2), place, sky.distanceAndGasCube));
    sky.ready = sky.tiles >= KEPT_SKY_TILE_COUNT;
  }

  function growKeptSky(place) {
    if (!skyStillMatches(keptSky, place) && skyStillMatches(farSky, place)) [keptSky, farSky] = [farSky, keptSky];
    growSky(keptSky, place);
  }

  const keptSkyFineEnough = (skyPixelAngle) => keptSky.ready && Math.PI / 2 / KEPT_SKY_SIZE < KEPT_SKY_COARSEST * skyPixelAngle;

  function drawKeptSky(view) {
    gl.useProgram(skyFromCubeProgram.program);
    setUniforms(gl, skyFromCubeProgram, viewUniforms(view));
    gl.uniform1i(skyFromCubeProgram.uniforms.uSkyCube, keptSky.unit);
    gl.activeTexture(gl.TEXTURE0 + SKY_DISTANCE_AND_GAS_UNIT);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, keptSky.distanceAndGasCube);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(skyFromCubeProgram.uniforms.uLightDistanceAndGasCube, SKY_DISTANCE_AND_GAS_UNIT);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function bindGalaxyTextures(program) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, armTexture);
    gl.uniform1i(program.uniforms.uArmMap, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_3D, noiseTexture);
    gl.uniform1i(program.uniforms.uNoise, 1);
    gl.activeTexture(gl.TEXTURE0 + MAPPED_DUST_UNIT);
    gl.bindTexture(gl.TEXTURE_3D, mappedDustTexture);
    gl.activeTexture(gl.TEXTURE0);
    if (program.uniforms.uMappedDust) gl.uniform1i(program.uniforms.uMappedDust, MAPPED_DUST_UNIT);
    setUniforms(gl, program, mappedDustShape);
  }

  function bindRingProfile(program) {
    gl.activeTexture(gl.TEXTURE0 + RING_PROFILE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, ringProfileTexture);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(program.uniforms.uRingProfile, RING_PROFILE_UNIT);
    gl.uniform2iv(program.uniforms.uRingProfileLevel, ringProfilePlacement);
    setUniforms(gl, program, ringProfileShape);
  }

  function loadRingProfile({ startKm, kmPerValue, width, rows, values, placement }) {
    gl.activeTexture(gl.TEXTURE0 + RING_PROFILE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, ringProfileTexture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, width, rows, 0, gl.RED, gl.FLOAT, values);
    gl.activeTexture(gl.TEXTURE0);
    ringProfileShape = { uRingProfileStartKm: startKm, uRingProfileKmPerValue: kmPerValue };
    ringProfilePlacement = Int32Array.from(placement);
  }

  function loadMappedDust({ values, cells, cellPc, reachPc, logLowest, logSpan }) {
    gl.activeTexture(gl.TEXTURE0 + MAPPED_DUST_UNIT);
    gl.bindTexture(gl.TEXTURE_3D, mappedDustTexture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, ...cells, 0, gl.RED, gl.UNSIGNED_BYTE, values);
    gl.activeTexture(gl.TEXTURE0);
    mappedDustShape = {
      uMappedDustReach: reachPc,
      uMappedDustHalfSize: cells.map((count) => (count * cellPc) / 2),
      uMappedDustLog: [logLowest, logSpan],
      uMappedDustFirstOctave: Math.ceil(Math.log(DUST_CLOUD_PC / cellPc) / Math.log(DUST_OCTAVE_SHRINK)),
    };
    keptSky.place = null;
    farSky.place = null;
    tiledSky.place = null;
  }

  function drawSky(view, nebulae, reaches, outputScale, seed) {
    gl.useProgram(skyProgram.program);
    bindGalaxyTextures(skyProgram);
    setUniforms(gl, skyProgram, { ...viewUniforms(view), uOutputScale: outputScale, uFrameSeed: { uint: seed }, uStarGlowHidden: layersHidden.stars || layersHidden.galaxies ? 1 : 0, uGasGlowHidden: layersHidden.nebulae || layersHidden.galaxies ? 1 : 0 });
    writeUnresolved(tableRow(tables, TABLE_ROWS.oldUnresolved), SMOOTH_OLD_BINS, reaches.slice(YOUNG_BINS.length));
    writeUnresolved(tableRow(tables, TABLE_ROWS.armedUnresolved), ARMED_BINS, reaches.slice(YOUNG_BINS.length));
    writeUnresolved(tableRow(tables, TABLE_ROWS.youngUnresolved), YOUNG_BINS, reaches.slice(0, YOUNG_BINS.length));
    writeUnresolved(tableRow(tables, TABLE_ROWS.bulgeUnresolved), BULGE_BINS, reaches.slice(YOUNG_BINS.length));
    const nebulaCount = writeNebulae(tableRow(tables, TABLE_ROWS.nebulaPlace), tableRow(tables, TABLE_ROWS.nebulaGlow), tableRow(tables, TABLE_ROWS.nebulaShape), nebulae, view.camera);
    const galaxyCount = writeGalaxies(tables, galaxies, view.camera);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, tableTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, TABLE_WIDTH, TABLE_HEIGHT, 0, gl.RGBA, gl.FLOAT, tables);
    gl.uniform1i(skyProgram.uniforms.uTables, 2);
    gl.activeTexture(gl.TEXTURE0);
    setUniforms(gl, skyProgram, { uUnresolvedLogNear: UNRESOLVED_LOG_NEAR, uUnresolvedLogStep: UNRESOLVED_LOG_STEP });
    gl.uniform1i(skyProgram.uniforms.uNebulaCount, layersHidden.nebulae ? 0 : nebulaCount);
    gl.activeTexture(gl.TEXTURE0 + GALAXY_YOUNG_MAP_UNIT);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, youngMapTexture);
    gl.uniform1i(skyProgram.uniforms.uGalaxyYoungMaps, GALAXY_YOUNG_MAP_UNIT);
    gl.activeTexture(gl.TEXTURE0 + GALAXY_ARM_MAP_UNIT);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, armMapTexture);
    gl.uniform1i(skyProgram.uniforms.uGalaxyArmMaps, GALAXY_ARM_MAP_UNIT);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(skyProgram.uniforms.uGalaxyCount, layersHidden.galaxies ? 0 : galaxyCount);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function drawStars(program, target, view, extra, hiddenBehindForeground = false) {
    gl.useProgram(program.program);
    bindGalaxyTextures(program);
    setUniforms(gl, program, { ...viewUniforms(view), uDriftYears: starYears() - target.years, ...extra });
    gl.enable(gl.BLEND);
    if (hiddenBehindForeground) gl.blendFuncSeparate(gl.ONE_MINUS_DST_ALPHA, gl.ONE, gl.ZERO, gl.ONE);
    else gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(target.vao);
    gl.drawArrays(gl.POINTS, 0, target.count);
    gl.disable(gl.BLEND);
  }

  const fillStarTrail = createFillStarTrail(FILL_STAR_TRAIL);
  const skyTargets = new Map();
  let shownSky = null;

  function skyTargetFor(resolution) {
    const width = Math.max(1, Math.round(canvas.width * resolution));
    const height = Math.max(1, Math.round(canvas.height * resolution));
    let target = skyTargets.get(resolution);
    if (!target || target.width !== width || target.height !== height) {
      target?.destroy();
      target = createTarget(gl, width, height, SKY_LAYERS);
      skyTargets.set(resolution, target);
    }
    return target;
  }

  let sharpening = null;

  function startSky(view, place, resolution, sharpenGradually, seed) {
    const previous = shownSky;
    shownSky = skyTargetFor(resolution);
    const pixelAngle = view.pixelAngle / resolution;
    sharpening = null;
    if (sharpenGradually && previous) {
      if (previous !== shownSky) copySky(previous, shownSky);
      sharpening = { resolution, seed, rows: 0 };
      return;
    }
    movingResolution = resolution;
    const tileLevel = tileLevelFor(pixelAngle);
    if (tileLevel) skyTiles.fill(view, tileLevel);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shownSky.framebuffer);
    gl.viewport(0, 0, shownSky.width, shownSky.height);
    if (keptSkyFineEnough(pixelAngle)) drawKeptSky(view);
    else if (tileLevel) skyTiles.draw(view, tileLevel, { cubeUnit: keptSky.unit, distanceAndGasCube: keptSky.distanceAndGasCube, distanceAndGasUnit: SKY_DISTANCE_AND_GAS_UNIT });
    else drawSky({ ...view, pixelAngle }, place.nebulae, place.stars.reaches, 1, seed);
  }

  const tileLevelFor = (skyPixelAngle) => (keptSky.ready && !keptSkyFineEnough(skyPixelAngle) ? skyTiles.levelFor(skyPixelAngle, KEPT_SKY_COARSEST) : null);

  function prefetchSkyTiles(view) {
    const tileLevel = tileLevelFor(view.pixelAngle / movingResolution);
    if (tileLevel) skyTiles.fill(view, tileLevel);
  }

  function followTiledSky(place) {
    tiledSky.drawnFrom = place;
    if (skyStillMatches(tiledSky, place)) return;
    skyTiles.forget();
    tiledSky.place = { camera: [...place.camera], reaches: [...place.stars.reaches] };
  }

  function copySky(from, to) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.framebuffer);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.framebuffer);
    for (let layer = 0; layer < SKY_LAYERS; layer++) {
      gl.readBuffer(gl.COLOR_ATTACHMENT0 + layer);
      gl.drawBuffers(Array.from({ length: SKY_LAYERS }, (_, i) => (i === layer ? gl.COLOR_ATTACHMENT0 + layer : gl.NONE)));
      gl.blitFramebuffer(0, 0, from.width, from.height, 0, 0, to.width, to.height, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    }
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.drawBuffers(Array.from({ length: SKY_LAYERS }, (_, i) => gl.COLOR_ATTACHMENT0 + i));
  }

  const sharpeningPace = createSharpeningPace(gl);
  const tiledSky = { place: null, drawnFrom: null };
  let movingResolution = 1;
  const skyTiles = createSkyTiles(gl, emptyVao, {
    pace: sharpeningPace,
    drawFace: (face, faceTexels) => {
      const { camera, nebulae, stars } = tiledSky.drawnFrom;
      drawSky({ camera, basis: SKY_CUBE_FACES[face], tanHalf: [1, 1], pixelAngle: Math.PI / 2 / faceTexels }, nebulae, stars.reaches, 1, 1);
    },
  });

  function sharpenSky(view, place) {
    if (!sharpening) return;
    const { resolution, seed, rows } = sharpening;
    const rowsNow = Math.min(shownSky.height - rows, Math.max(1, Math.round(sharpeningPace.slicePixels() / shownSky.width)));
    gl.bindFramebuffer(gl.FRAMEBUFFER, shownSky.framebuffer);
    gl.viewport(0, 0, shownSky.width, shownSky.height);
    sharpeningPace.drawTimed(rowsNow * shownSky.width, () =>
      scissored(0, rows, shownSky.width, rowsNow, () => drawSky({ ...view, pixelAngle: view.pixelAngle / resolution }, place.nebulae, place.stars.reaches, 1, seed)));
    sharpening.rows += rowsNow;
    if (sharpening.rows >= shownSky.height) sharpening = null;
  }

  function bodiesSeenTargetsFitting() {
    const { width, height } = canvas;
    if (bodiesSeenTargets?.surfaces.width === width && bodiesSeenTargets.surfaces.height === height) return bodiesSeenTargets;
    bodiesSeenTargets?.surfaces.destroy();
    bodiesSeenTargets?.bodies.destroy();
    bodiesSeenTargets = { surfaces: createFullFloatTarget(gl, width, height), bodies: createFullFloatTarget(gl, width, height) };
    return bodiesSeenTargets;
  }

  function screenBoxAround({ body, offsetKm }, { basis, tanHalf, pixelAngle }) {
    const distance = Math.hypot(...offsetKm);
    const reach = Math.asin(Math.min(1, longestRadiusKm(body) / distance)) + EDGE_PIXELS_AROUND_BODY * pixelAngle;
    const ahead = dot(offsetKm, basis.forward) / distance;
    const offAxis = Math.acos(Math.max(-1, Math.min(1, ahead)));
    if (offAxis - reach > Math.atan(Math.hypot(...tanHalf))) return null;
    const { width, height } = canvas;
    if (offAxis + reach > WIDEST_BOXED_ANGLE) return [0, 0, width, height];
    const spread = Math.tan(offAxis + reach) - Math.tan(offAxis);
    const spanOn = (axis, tan, size) => {
      const middle = dot(offsetKm, axis) / (ahead * distance);
      const [from, to] = [middle - spread, middle + spread].map((edge) => Math.max(0, Math.min(size, (edge / tan * 0.5 + 0.5) * size)));
      return [Math.floor(from), Math.ceil(to)];
    };
    const [left, right] = spanOn(basis.right, tanHalf[0], width);
    const [bottom, top] = spanOn(basis.up, tanHalf[1], height);
    return right > left && top > bottom ? [left, bottom, right - left, top - bottom] : null;
  }

  function drawOnlyAround(bodies, view) {
    gl.enable(gl.SCISSOR_TEST);
    for (const box of bodies.map((entry) => screenBoxAround(entry, view)).filter(Boolean)) {
      gl.scissor(...box);
      drawFullscreen();
    }
    gl.disable(gl.SCISSOR_TEST);
  }

  function inventedSurfacesTargetFitting() {
    const { width, height } = canvas;
    if (inventedSurfacesTarget?.width === width && inventedSurfacesTarget.height === height) return inventedSurfacesTarget;
    inventedSurfacesTarget?.destroy();
    inventedSurfacesTarget = createFullFloatTarget(gl, width, height);
    return inventedSurfacesTarget;
  }

  function groundTargetFitting() {
    const { width, height } = canvas;
    if (groundTarget?.width === width && groundTarget.height === height) return groundTarget;
    groundTarget?.destroy();
    const target = createTarget(gl, width, height);
    const depth = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH32F_STENCIL8, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    const surfaces = createSurfaceTarget(gl, width, height, depth);
    const materials = [0, 1].map(() => {
      const material = createMaterialTarget(gl, width, height);
      startAroundGround(material, depth);
      return material;
    });
    previousMaterialView = null;
    groundTarget = { ...target, depth, surfaces, materials, destroy: () => {
      target.destroy();
      surfaces.destroy();
      materials.forEach((material) => material.destroy());
      gl.deleteTexture(depth);
    } };
    return groundTarget;
  }

  function uploadPatch(patch) {
    const buffer = gl.createBuffer();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, patch.vertices, gl.STATIC_DRAW);
    const stride = PATCH_FLOATS * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 3, gl.FLOAT, false, stride, 28);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 3, gl.FLOAT, false, stride, 40);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, patchIndexBuffer);
    gl.bindVertexArray(null);
    patch.gpu = { buffer, vao };
    patch.vertices = null;
  }

  const detailMeshes = new Map();

  function detailMesh(key, build) {
    if (detailMeshes.has(key)) return detailMeshes.get(key);
    const { vertices, indices } = build();
    const mesh = { key, vertexBuffer: gl.createBuffer(), indexBuffer: gl.createBuffer(), indexCount: indices.length };
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    detailMeshes.set(key, mesh);
    return mesh;
  }

  function meshOf(tile, sharpness, reachShare) {
    if (SCATTER_LAYERS[tile.layer].kind === 'grass') return detailMesh('grass', grassMesh);
    const subdivisions = ROCK_SUBDIVISIONS_WITHIN.find(([share]) => reachShare < share)[1];
    const shape = Math.floor(tile.instances[SCATTER_FLOATS - 1] * ROCK_SHAPES);
    return detailMesh(`rock ${shape} ${subdivisions} ${sharpness}`, () => rockMesh(shape, subdivisions, sharpness));
  }

  function detailVao(tile, mesh) {
    tile.gpu ??= { buffer: null, vaos: new Map() };
    if (!tile.gpu.buffer) {
      tile.gpu.buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, tile.gpu.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, tile.instances, gl.STATIC_DRAW);
    }
    if (tile.gpu.vaos.has(mesh.key)) return tile.gpu.vaos.get(mesh.key);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vertexBuffer);
    [0, 1].forEach((location) => {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 3, gl.FLOAT, false, MESH_FLOATS * 4, location * 12);
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, tile.gpu.buffer);
    [[PLACED_LOCATION, 4, 0], [SEED_LOCATION, 1, 16]].forEach(([location, size, offset]) => {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, SCATTER_FLOATS * 4, offset);
      gl.vertexAttribDivisor(location, 1);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indexBuffer);
    tile.gpu.vaos.set(mesh.key, vao);
    return vao;
  }

  function releaseDetails(tile) {
    if (!tile.gpu) return;
    gl.deleteBuffer(tile.gpu.buffer);
    tile.gpu.vaos.forEach((vao) => gl.deleteVertexArray(vao));
    tile.gpu = null;
  }

  function drawDetails(program, tiles, ground, pixelAngle, coarsened = 0) {
    const { rocks } = ground.settings;
    for (const tile of tiles) {
      const { kind, reachMetres, sizes } = SCATTER_LAYERS[tile.layer];
      const grass = kind === 'grass';
      const reachShare = (tile.nearestKm * 1000) / reachMetres;
      const mesh = meshOf(tile, rocks?.sharpness, reachShare + coarsened);
      const shown = grass ? Math.ceil(tile.count * Math.max(FEWEST_TUFTS_SHARE, 1 - reachShare / TUFTS_THINNED_AT_REACH_SHARE)) : rocksSeen(tile, tile.nearestKm * 1000, pixelAngle);
      if (!shown) continue;
      const vao = detailVao(tile, mesh);
      setUniforms(gl, program, {
        uPatchFromCamera: tile.centreKm.map((value, axis) => (value - ground.cameraLocalKm[axis]) * 1000),
        uPatchSpacing: sizes[0],
        uMorph: NO_MORPH,
        uPixelAngle: pixelAngle,
        uDetailShape: [grass ? 2 : 1, reachMetres, grass ? 1 : rocks.flatness, 0],
        uDetailUp: tile.up,
      });
      gl.bindVertexArray(vao);
      gl.drawElementsInstanced(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0, shown);
    }
    setUniforms(gl, program, { uDetailShape: NO_DETAIL });
  }

  function uploadRibbon(ribbon) {
    const [vertexBuffer, indexBuffer, vao] = [gl.createBuffer(), gl.createBuffer(), gl.createVertexArray()];
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, ribbon.vertices, gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 1, 24], [3, 3, 28]].forEach(([location, size, offset]) => {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, RIBBON_FLOATS * 4, offset);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ribbon.indices, gl.STATIC_DRAW);
    ribbon.gpu = { vertexBuffer, indexBuffer, vao, indexCount: ribbon.indices.length };
    ribbon.vertices = null;
    ribbon.indices = null;
  }

  function releaseRibbon(ribbon) {
    if (!ribbon.gpu) return;
    gl.deleteBuffer(ribbon.gpu.vertexBuffer);
    gl.deleteBuffer(ribbon.gpu.indexBuffer);
    gl.deleteVertexArray(ribbon.gpu.vao);
    ribbon.gpu = null;
  }

  function useOnGround(program, view, bodies, ground, shadows) {
    gl.useProgram(program.program);
    setUniforms(gl, program, { ...viewUniforms(view), ...bodyLocalBasis(ground.body, view.basis), ...shadows });
    if (shadows.cascades) setArray(gl, program, 'uShadowCascades', shadows.cascades, 4);
    gl.uniform1i(program.uniforms.uShadowMaps, SHADOW_MAP_UNIT);
    gl.uniform1i(program.uniforms.uGroundDetail, GROUND_DETAIL_UNIT);
    gl.uniform1i(program.uniforms.uCloudBillows, CLOUD_BILLOWS_UNIT);
    setBodies(program, bodies, ground);
  }

  function drawRivers(ribbons, ground, pixelAngle) {
    setUniforms(gl, riverProgram, { uPixelAngle: pixelAngle, uRiverSeconds: riverSeconds, uMolten: ground.settings.rivers.molten ? 1 : 0 });
    for (const ribbon of ribbons) {
      if (!ribbon.gpu) uploadRibbon(ribbon);
      setUniforms(gl, riverProgram, { uPatchFromCamera: ribbon.centreKm.map((value, axis) => (value - ground.cameraLocalKm[axis]) * 1000), uPatchCentreKm: ribbon.centreKm });
      gl.bindVertexArray(ribbon.gpu.vao);
      gl.drawElements(gl.TRIANGLES, ribbon.gpu.indexCount, gl.UNSIGNED_INT, 0);
    }
  }

  function releasePatch(patch) {
    if (!patch.gpu) return;
    gl.deleteBuffer(patch.gpu.buffer);
    gl.deleteVertexArray(patch.gpu.vao);
    patch.gpu = null;
  }

  function drawPatches({ uniforms: { uPatchFromCamera, uPatchSpacing, uMorph } }, patches, camera) {
    for (const patch of patches) {
      if (!patch.gpu) uploadPatch(patch);
      const [x, y, z] = patch.centreKm;
      gl.uniform3f(uPatchFromCamera, (x - camera[0]) * 1000, (y - camera[1]) * 1000, (z - camera[2]) * 1000);
      if (uPatchSpacing) gl.uniform1f(uPatchSpacing, patch.spacingMetres);
      if (uMorph) gl.uniform3fv(uMorph, patch.morph ?? NO_MORPH);
      gl.bindVertexArray(patch.gpu.vao);
      gl.drawElements(gl.TRIANGLES, patchIndexCount, gl.UNSIGNED_SHORT, 0);
    }
  }

  function shadowMapsReady() {
    if (shadowMaps) return shadowMaps;
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + SHADOW_MAP_UNIT);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT32F, SHADOW_MAP_SIZE, SHADOW_MAP_SIZE, SHADOW_CASCADES + 1);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.activeTexture(gl.TEXTURE0);
    const framebuffers = Array.from({ length: SHADOW_CASCADES + 1 }, (_, layer) => {
      const framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, texture, 0, layer);
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
      return framebuffer;
    });
    shadowMaps = { texture, framebuffers };
    return shadowMaps;
  }

  function drawShadows(ground, pixelAngle) {
    const { light, casters, cameraLocalKm, details, standing } = ground;
    if (!light) return NO_SHADOWS;
    const { texture, framebuffers } = shadowMapsReady();
    const cameraMetres = cameraLocalKm.map((value) => value * 1000);
    const along = (axis) => cameraMetres[0] * axis[0] + cameraMetres[1] * axis[1] + cameraMetres[2] * axis[2];
    const rocksCast = details.casters.length > 0 || standing.length > 0;
    const halvesKm = rocksCast ? [...light.halvesKm, details.shadowHalfKm || STANDING_SHADOW_HALF_KM] : light.halvesKm;
    const centres = halvesKm.map((halfKm) => [light.right, light.up].map((axis) => Math.round(along(axis) / ((2 * halfKm * 1000) / SHADOW_MAP_SIZE))));
    const cascades = halvesKm.map((halfKm, layer) => {
      const half = halfKm * 1000;
      const texel = (2 * half) / SHADOW_MAP_SIZE;
      const shift = [light.right, light.up].map((axis, i) => centres[layer][i] * texel - along(axis));
      return [...shift, half, light.depthKm * 1000];
    });
    const lightUniforms = { uShadowRight: light.right, uShadowUp: light.up, uShadowSun: light.sun };
    const drawnFor = JSON.stringify([centres, halvesKm, light.sun, standing.map(({ localKm }) => localKm), ...[casters, details.casters, details.largeCasters, ground.cities.casters.map(({ tile }) => tile), launchSiteView.isReady() ? ground.launchSite.casters : []].map((drawn) => drawn.map(({ key }) => key))]);
    if (drawnFor !== shadowMaps.drawnFor) {
      shadowMaps.drawnFor = drawnFor;
      renderShadowMaps(framebuffers, cascades, lightUniforms, ground, pixelAngle);
    }
    gl.activeTexture(gl.TEXTURE0 + SHADOW_MAP_UNIT);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.activeTexture(gl.TEXTURE0);
    return { ...lightUniforms, uShadowsOn: 1, uRockShadow: rocksCast ? cascades[ROCK_SHADOW_LAYER] : NO_ROCK_SHADOW, cascades: new Float32Array(cascades.slice(0, SHADOW_CASCADES).flat()) };
  }

  function renderShadowMaps(framebuffers, cascades, lightUniforms, ground, pixelAngle) {
    const { casters, details, cameraLocalKm, standing } = ground;
    gl.useProgram(shadowProgram.program);
    setUniforms(gl, shadowProgram, lightUniforms);
    gl.viewport(0, 0, SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.clearDepth(1);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(SHADOW_SLOPE_BIAS, SHADOW_CONSTANT_BIAS);
    cascades.forEach((cascade, layer) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffers[layer]);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      setUniforms(gl, shadowProgram, { uShadowCascade: cascade });
      if (layer === ROCK_SHADOW_LAYER) {
        gl.polygonOffset(ROCK_SHADOW_SLOPE_BIAS, SHADOW_CONSTANT_BIAS);
        drawDetails(shadowProgram, details.casters, ground, pixelAngle, SHADOWS_COARSENED_BY);
        if (standing.length) craftView.drawShadows(standing, ground, lightUniforms, cascade);
        return;
      }
      drawPatches(shadowProgram, casters, cameraLocalKm);
      if (layer === 0) drawDetails(shadowProgram, details.largeCasters, ground, pixelAngle, SHADOWS_COARSENED_BY);
      buildingView.drawShadows(ground.cities.casters, cameraLocalKm, lightUniforms, cascade, layer);
      launchSiteView.drawShadows(ground.launchSite.casters, cameraLocalKm, lightUniforms, cascade, layer);
      gl.useProgram(shadowProgram.program);
    });
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.disable(gl.DEPTH_TEST);
  }

  function bakedCloudBillows() {
    if (cloudBillows) return cloudBillows;
    const target = createTarget(gl, CLOUD_BILLOWS_WIDTH, CLOUD_BILLOWS_WIDTH / 2);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, target.width, target.height);
    gl.useProgram(cloudBillowsProgram.program);
    gl.uniform1i(cloudBillowsProgram.uniforms.uLattice, LATTICE_UNIT);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.deleteProgram(cloudBillowsProgram.program);
    [cloudBillows] = target.textures;
    gl.bindTexture(gl.TEXTURE_2D, cloudBillows);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.deleteFramebuffer(target.framebuffer);
    return cloudBillows;
  }

  function stormCloudLeftBehind(under, radiusKm) {
    const { tornado } = cloudNearby;
    if (!under || !tornado) return under !== tornado;
    return Math.hypot(...subtract(under, tornado)) * radiusKm > TORNADO_CLOUD_DRIFT_KM;
  }

  function bakeNearbyClouds(bodies, ground) {
    const { name, radiusKm, cloudTurn = 0, storms = [] } = ground.body;
    const up = inCloudFrame(ground.frame.up, cloudTurn);
    const { inClouds: under = null, clearingInClouds = [0, 0, 0] } = ground.tornado ?? {};
    const shareShown = fadeIns.share(EARTH_CLOUDS);
    if (cloudNearby?.body === name && cloudNearby.shareShown === shareShown && !stormCloudLeftBehind(under, radiusKm) && Math.hypot(...up.map((value, axis) => value - cloudNearby.up[axis])) * radiusKm < CLOUD_NEARBY_DRIFT_KM) {
      cloudNearby.framesKept += 1;
      if (cloudNearby.framesKept < STORM_NEARBY_FRAMES_KEPT || stormsMovedKm(storms, cloudNearby.storms, ground.frame.up, CLOUD_NEARBY_REACH_KM) < STORM_NEARBY_DRIFT_KM) return;
    }
    const acrossPole = Math.hypot(up[0], up[1]);
    cloudNearby = { body: name, shareShown, storms, tornado: under, framesKept: 0, up: [...up], east: acrossPole > 0 ? [-up[1] / acrossPole, up[0] / acrossPole, 0] : [0, 1, 0] };
    gl.bindFramebuffer(gl.FRAMEBUFFER, cloudNearbyTarget.framebuffer);
    gl.viewport(0, 0, CLOUD_NEARBY_WIDTH, CLOUD_NEARBY_WIDTH);
    gl.useProgram(cloudNearbyProgram.program);
    setBodies(cloudNearbyProgram, bodies, ground);
    setUniforms(gl, cloudNearbyProgram, { uTornadoInClouds: under ?? [0, 0, 0], uTornadoClearing: clearingInClouds, uTornadoOn: under ? 1 : 0 });
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0 + CLOUD_NEARBY_UNIT);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE0);
  }

  function cloudTargetsFitting(width, height) {
    const wanted = [width, height].map((size) => Math.ceil(size * CLOUD_RESOLUTION_SHARE));
    if (cloudTargets[0]?.width === wanted[0] && cloudTargets[0].height === wanted[1]) return cloudTargets;
    cloudTargets.forEach((target) => target.destroy());
    cloudTargets = [0, 1].map(() => withStencil(gl, createTarget(gl, ...wanted, CLOUD_PASS_OUTPUTS)));
    previousCloudView = null;
    return cloudTargets;
  }

  function cloudHistoryUniforms(ground) {
    const previous = previousCloudView?.body === ground.body.name ? previousCloudView : null;
    if (!previous) return null;
    return {
      uCloudHistoryOn: 1,
      uPreviousLocalRight: previous.local.uLocalRight,
      uPreviousLocalUp: previous.local.uLocalUp,
      uPreviousLocalForward: previous.local.uLocalForward,
      uPreviousShiftKm: subtract(ground.cameraLocalKm, previous.camera),
      uPreviousTanHalf: previous.tanHalf,
    };
  }

  function bindCloudHistory(program, history, groundView) {
    gl.useProgram(program.program);
    bindSeen(program, 'uGroundDepth', GROUND_VIEW_UNIT, groundView.depth);
    bindSeen(program, 'uCloudHistory', CLOUD_HISTORY_UNIT, history.textures[0]);
    bindSeen(program, 'uCloudHistoryDepth', CLOUD_HISTORY_DEPTH_UNIT, history.textures[1]);
  }

  function cloudsHeldStill({ body }) {
    const { cloudTurn, sunLocal } = previousCloudView;
    const drift = Math.abs((body.cloudTurn ?? 0) - cloudTurn) * body.radiusKm;
    return drift < CLOUD_DRIFT_KEEPING_KM && Math.hypot(...subtract(toBodyLocal(body, body.sunward), sunLocal)) < SUN_TURN_KEEPING_MATERIAL;
  }

  function keepPastClouds(history, historyUniforms, view, ground, groundView) {
    bindCloudHistory(cloudKeptProgram, history, groundView);
    setUniforms(gl, cloudKeptProgram, { ...viewUniforms(view), ...bodyLocalBasis(ground.body, view.basis), ...historyUniforms, uRefreshedTile: { int: REFRESHED_TILE_ORDER[cloudFrame % REFRESHED_TILE_ORDER.length] }, uRefreshedHalf: { int: Math.floor(cloudFrame / REFRESHED_TILE_ORDER.length) % 2 } });
    gl.stencilFunc(gl.ALWAYS, KEPT_STENCIL, KEPT_STENCIL);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    drawFullscreen();
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
  }

  function drawClouds(view, bodies, ground, groundView) {
    const targets = cloudTargetsFitting(groundView.width, groundView.height);
    cloudFrame += 1;
    const target = targets[cloudFrame % 2];
    const history = targets[(cloudFrame + 1) % 2];
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, target.width, target.height);
    gl.clearStencil(0);
    gl.clear(gl.STENCIL_BUFFER_BIT);
    gl.enable(gl.STENCIL_TEST);
    const historyUniforms = cloudHistoryUniforms(ground);
    if (historyUniforms && cloudsHeldStill(ground)) keepPastClouds(history, historyUniforms, view, ground, groundView);
    bindCloudHistory(cloudProgram, history, groundView);
    setUniforms(gl, cloudProgram, { ...viewUniforms(view), uCloudHistoryOn: 0, ...historyUniforms, uCloudFrame: cloudFrame });
    gl.uniform1i(cloudProgram.uniforms.uGroundDetail, GROUND_DETAIL_UNIT);
    gl.activeTexture(gl.TEXTURE0 + GROUND_DETAIL_UNIT);
    gl.bindTexture(gl.TEXTURE_3D, cloudNoiseTexture);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(cloudProgram.uniforms.uCloudBillows, CLOUD_BILLOWS_UNIT);
    setBodies(cloudProgram, bodies, ground);
    gl.stencilFunc(gl.NOTEQUAL, KEPT_STENCIL, KEPT_STENCIL);
    drawFullscreen();
    gl.disable(gl.STENCIL_TEST);
    previousCloudView = { body: ground.body.name, cloudTurn: ground.body.cloudTurn ?? 0, sunLocal: toBodyLocal(ground.body, ground.body.sunward), local: bodyLocalBasis(ground.body, view.basis), camera: [...ground.cameraLocalKm], tanHalf: [...view.tanHalf] };
    return target;
  }

  function whereDepthIs(comparedToFarthest, draw) {
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.depthRange(1, 1);
    gl.depthFunc(comparedToFarthest);
    draw();
    gl.depthRange(0, 1);
    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);
  }

  function startAroundGround({ framebuffer }, groundDepth) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.TEXTURE_2D, groundDepth, 0);
  }

  const aroundGround = (groundDepth, draw) => (groundDepth ? whereDepthIs(CLEAR_OF_GROUND, draw) : draw());

  function drawGroundSurfaces(surfaces, view, ground) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, surfaces.framebuffer);
    gl.clearDepth(1);
    gl.clearStencil(0);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.depthFunc(gl.LESS);
    gl.useProgram(patchProgram.program);
    setUniforms(gl, patchProgram, { ...viewUniforms(view), ...bodyLocalBasis(ground.body, view.basis), uGroundDetail: { int: GROUND_DETAIL_UNIT } });
    launchSiteView.drawSurfaces(ground.launchSite.drawn, ground.cameraLocalKm, { pixelAngle: view.pixelAngle, uTanHalf: view.tanHalf, ...bodyLocalBasis(ground.body, view.basis) });
    buildingView.drawSurfaces(ground.cities.drawn, ground.cameraLocalKm, { uTanHalf: view.tanHalf, ...bodyLocalBasis(ground.body, view.basis) });
    streetView.drawSurfaces(ground.cities.streets, ground.cameraLocalKm, { pixelAngle: view.pixelAngle, uTanHalf: view.tanHalf, ...bodyLocalBasis(ground.body, view.basis) });
    roadView.drawSurfaces(ground.cities.roads, ground.cameraLocalKm, { pixelAngle: view.pixelAngle, uTanHalf: view.tanHalf, ...bodyLocalBasis(ground.body, view.basis) });
    gl.useProgram(patchProgram.program);
    drawDetails(patchProgram, ground.details.drawn, ground, view.pixelAngle);
    drawPatches(patchProgram, ground.drawn, ground.cameraLocalKm);
  }

  function hideGroundUnderClouds({ framebuffer, width, height }, view, ground) {
    const historyUniforms = ground.settings.clouds ? cloudHistoryUniforms(ground) : null;
    if (!historyUniforms || !cloudsHeldStill(ground)) return;
    const history = cloudTargets[cloudFrame % 2];
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.colorMask(false, false, false, false);
    gl.useProgram(groundHiddenProgram.program);
    setUniforms(gl, groundHiddenProgram, { ...viewUniforms(view), ...bodyLocalBasis(ground.body, view.basis), ...historyUniforms, uScreen: [width, height] });
    bindSeen(groundHiddenProgram, 'uCloudHistory', CLOUD_HISTORY_UNIT, history.textures[0]);
    bindSeen(groundHiddenProgram, 'uCloudHistoryDepth', CLOUD_HISTORY_DEPTH_UNIT, history.textures[1]);
    gl.stencilFunc(gl.ALWAYS, HIDDEN_STENCIL, HIDDEN_STENCIL);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    gl.bindVertexArray(emptyVao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.ceil(width / HIDDEN_TILE_PIXELS) * Math.ceil(height / HIDDEN_TILE_PIXELS));
    gl.colorMask(true, true, true, true);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
  }

  function keepPastMaterial(past, surfaces, view, ground, sunLocal) {
    const { body, local, camera, tanHalf, sunLocal: pastSunLocal } = previousMaterialView ?? {};
    if (body !== ground.body.name || Math.hypot(...subtract(ground.cameraLocalKm, camera)) > SHORTEST_JUMP_KM + ground.aboveGroundKm) arrivedAt = performance.now();
    if (performance.now() - arrivedAt < TERRAIN_ARRIVES_WITHIN_MS || Math.hypot(...subtract(sunLocal, pastSunLocal)) > SUN_TURN_KEEPING_MATERIAL) return;
    gl.useProgram(groundKeptProgram.program);
    setUniforms(gl, groundKeptProgram, {
      ...viewUniforms(view),
      ...bodyLocalBasis(ground.body, view.basis),
      uPastShiftMetres: scale(subtract(ground.cameraLocalKm, camera), 1000),
      uPastLocalRight: local.uLocalRight,
      uPastLocalUp: local.uLocalUp,
      uPastLocalForward: local.uLocalForward,
      uPastTanHalf: tanHalf,
      uRefreshedTile: { int: REFRESHED_TILE_ORDER[materialFrame % REFRESHED_TILE_ORDER.length] },
    });
    bindSeen(groundKeptProgram, 'uGroundSurfaces', GROUND_SURFACES_UNIT, surfaces.texture);
    bindSeen(groundKeptProgram, 'uPastDetail', GROUND_MATERIAL_UNITS.detail, past.textures[0]);
    bindSeen(groundKeptProgram, 'uPastAlbedo', GROUND_MATERIAL_UNITS.albedo, past.textures[1]);
    gl.stencilFunc(gl.NOTEQUAL, HIDDEN_STENCIL | KEPT_STENCIL, HIDDEN_STENCIL);
    gl.stencilMask(KEPT_STENCIL);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    drawFullscreen();
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
    gl.stencilMask(EVERY_STENCIL_BIT);
  }

  function layMaterial({ surfaces, materials }, view, bodies, ground) {
    materialFrame += 1;
    const [material, past] = materialFrame % 2 ? materials : [materials[1], materials[0]];
    const sunLocal = toBodyLocal(ground.body, ground.body.sunward);
    gl.bindFramebuffer(gl.FRAMEBUFFER, material.framebuffer);
    keepPastMaterial(past, surfaces, view, ground, sunLocal);
    useOnGround(groundMaterialProgram, view, bodies, ground, NO_SHADOWS);
    bindSeen(groundMaterialProgram, 'uGroundSurfaces', GROUND_SURFACES_UNIT, surfaces.texture);
    gl.stencilFunc(gl.EQUAL, 0, HIDDEN_STENCIL | KEPT_STENCIL);
    drawFullscreen();
    previousMaterialView = { body: ground.body.name, sunLocal, local: bodyLocalBasis(ground.body, view.basis), camera: [...ground.cameraLocalKm], tanHalf: [...view.tanHalf] };
    return material;
  }

  function lightGround(surfaces, material, view, bodies, ground, shadows) {
    useOnGround(groundLightProgram, view, bodies, ground, shadows);
    bindSeen(groundLightProgram, 'uMaterialDetail', GROUND_MATERIAL_UNITS.detail, material.textures[0]);
    bindSeen(groundLightProgram, 'uMaterialAlbedo', GROUND_MATERIAL_UNITS.albedo, material.textures[1]);
    const sea = seaView.uniforms(ground.cameraLocalKm, seaSeconds);
    setUniforms(gl, groundLightProgram, { uSea: sea.uSea, uGrassTint: GRASS_TINT, uRockTint: ground.settings.rocks?.tint ?? NO_TINT, uRockGreyness: ground.settings.rocks?.greyness ?? 0 });
    setArray(gl, groundLightProgram, 'uSeaWaves', sea.waves, 4);
    const splashes = splashUniforms(ground.splashes, ground.cameraLocalKm);
    setUniforms(gl, groundLightProgram, { uSplashes: { int: splashes.count } });
    setArray(gl, groundLightProgram, 'uSplashPlaces', splashes.places, 4);
    setArray(gl, groundLightProgram, 'uSplashWaves', splashes.waves, 4);
    bindSeen(groundLightProgram, 'uGroundSurfaces', GROUND_SURFACES_UNIT, surfaces.texture);
    drawFullscreen();
  }

  function drawSkyAroundGround(view, bodies, ground) {
    gl.useProgram(groundSkyProgram.program);
    setUniforms(gl, groundSkyProgram, viewUniforms(view));
    setBodies(groundSkyProgram, bodies, ground);
    drawFullscreen();
  }

  function drawGround(view, bodies, ground) {
    const shadows = drawShadows(ground, view.pixelAngle);
    const billows = ground.settings.clouds && !ground.settings.invented ? bakedCloudBillows() : null;
    if (ground.settings.clouds?.mapped) bakeNearbyClouds(bodies, ground);
    const target = groundTargetFitting();
    gl.viewport(0, 0, target.width, target.height);
    gl.activeTexture(gl.TEXTURE0 + GROUND_DETAIL_UNIT);
    gl.bindTexture(gl.TEXTURE_3D, groundDetailTexture);
    gl.activeTexture(gl.TEXTURE0 + CLOUD_BILLOWS_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, billows);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST);
    drawGroundSurfaces(target.surfaces, view, ground);
    let material = null;
    whereDepthIs(COVERED_BY_GROUND, () => {
      gl.enable(gl.STENCIL_TEST);
      hideGroundUnderClouds(target, view, ground);
      material = layMaterial(target, view, bodies, ground);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
      gl.stencilFunc(gl.EQUAL, 0, HIDDEN_STENCIL);
      lightGround(target.surfaces, material, view, bodies, ground, shadows);
      gl.disable(gl.STENCIL_TEST);
    });
    whereDepthIs(CLEAR_OF_GROUND, () => drawSkyAroundGround(view, bodies, ground));
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    if (ground.rivers.length) {
      useOnGround(riverProgram, view, bodies, ground, shadows);
      drawRivers(ground.rivers, ground, view.pixelAngle);
    }
    streetView.drawOver(ground.cities.streets, ground.cameraLocalKm, { pixelAngle: view.pixelAngle, uTanHalf: view.tanHalf, ...bodyLocalBasis(ground.body, view.basis) });
    roadView.drawOver(ground.cities.roads, ground.cameraLocalKm, { pixelAngle: view.pixelAngle, albedo: material.textures[1], albedoUnit: GROUND_MATERIAL_UNITS.albedo, screen: [target.width, target.height], uTanHalf: view.tanHalf, ...bodyLocalBasis(ground.body, view.basis) });
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(null);
    const clouds = ground.settings.clouds ? drawClouds(view, bodies, ground, target) : null;
    return { ground: target.textures[0], depth: target.depth, clouds: clouds?.textures[0] ?? null, cloudDepth: clouds?.textures[1] ?? null };
  }

  function drawGroundBeforeSun(aim, ground) {
    gl.useProgram(patchProgram.program);
    setUniforms(gl, patchProgram, { ...viewUniforms(aim), ...bodyLocalBasis(ground.body, aim.basis) });
    drawDetails(patchProgram, ground.details.beforeSun, ground, aim.pixelAngle);
    drawPatches(patchProgram, ground.beforeSun, ground.cameraLocalKm);
    launchSiteView.drawSurfaces(ground.launchSite.beforeSun, ground.cameraLocalKm, { pixelAngle: aim.pixelAngle, uTanHalf: aim.tanHalf, ...bodyLocalBasis(ground.body, aim.basis) });
    buildingView.drawSurfaces(ground.cities.beforeSun, ground.cameraLocalKm, { uTanHalf: aim.tanHalf, ...bodyLocalBasis(ground.body, aim.basis) });
  }

  function drawCloudsBeforeSun(aim) {
    gl.useProgram(cloudProgram.program);
    bindSeen(cloudProgram, 'uGroundDepth', GROUND_VIEW_UNIT, noGroundView);
    setUniforms(gl, cloudProgram, { ...viewUniforms(aim), uCloudHistoryOn: 0 });
    drawFullscreen();
  }

  function lookAtSun(view, bodies, ground, craft) {
    const star = nearestStar(bodies);
    const craftBefore = star ? craftView.beforeSun(craft, sunDiscSeen(star)) : [];
    if (!star || !(ground || craftBefore.length)) {
      sunSight.leaveClear();
      return;
    }
    const veiled = Boolean(ground?.settings.clouds);
    sunSight.look({
      star,
      view,
      drawSolids: (aim) => {
        if (ground) drawGroundBeforeSun(aim, ground);
        craftView.drawBeforeSun(craftBefore, aim);
      },
      drawVeils: (aim) => whereDepthIs(CLEAR_OF_GROUND, () => {
        if (veiled) drawCloudsBeforeSun(aim);
        else {
          gl.useProgram(clearSightProgram.program);
          drawFullscreen();
        }
      }),
    });
  }

  function hazeTargetFitting() {
    const wanted = [canvas.width, canvas.height].map((size) => Math.ceil(size * HAZE_SCREEN_SHARE));
    if (hazeTarget?.width === wanted[0] && hazeTarget.height === wanted[1]) return hazeTarget;
    hazeTarget?.destroy();
    hazeTarget = createTarget(gl, ...wanted, HAZE_PASS_OUTPUTS);
    return hazeTarget;
  }

  function hazeSeenAround({ body, settings, cameraLocalKm, blend }) {
    const { scaleKm } = settings.air ?? { scaleKm: 0 };
    return scaleKm > 0 && (blend < 1 || Math.hypot(...cameraLocalKm) - body.radiusKm > HAZE_LOWEST_SCALES * scaleKm);
  }

  function drawHaze(view, bodies, ground) {
    const target = hazeTargetFitting();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, target.width, target.height);
    gl.useProgram(hazeProgram.program);
    setUniforms(gl, hazeProgram, viewUniforms(view));
    setBodies(hazeProgram, bodies, ground, view.pixelAngle);
    drawFullscreen();
    return target;
  }

  function cloudsBeforeCraftTargetFitting() {
    const wanted = [canvas.width, canvas.height].map((size) => Math.ceil(size * CLOUDS_BEFORE_CRAFT_SCREEN_SHARE));
    if (cloudsBeforeCraftTarget?.width === wanted[0] && cloudsBeforeCraftTarget.height === wanted[1]) return cloudsBeforeCraftTarget;
    cloudsBeforeCraftTarget?.destroy();
    cloudsBeforeCraftTarget = createByteTarget(gl, ...wanted);
    return cloudsBeforeCraftTarget;
  }

  function cloudsReachBetween({ body, settings, cameraLocalKm }, bodies, offsetKm) {
    const middle = bodies.find((entry) => entry.body.name === body.name).offsetKm;
    const altitudes = [Math.hypot(...cameraLocalKm), Math.hypot(...subtract(offsetKm, middle))].map((distance) => distance - body.radiusKm);
    const { baseKm, topKm, mapped } = settings.clouds;
    const throughRain = mapped && Math.hypot(...offsetKm) > RAIN_HIDES_CRAFT_FROM_KM;
    return (throughRain || Math.max(...altitudes) > baseKm) && Math.min(...altitudes) < (mapped ? Math.max(topKm, CLOUD_HIGH_KM) : topKm);
  }

  function acrossNearbyCloudsKm({ body, frame }) {
    const drifted = inCloudFrame(frame.up, body.cloudTurn ?? 0);
    return [cloudNearby.east, cross(cloudNearby.up, cloudNearby.east)].map((axis) => dot(drifted, axis) * body.radiusKm);
  }

  function underRainClouds({ body, settings, cameraLocalKm }) {
    if (!settings.clouds?.mapped || settings.invented || cloudNearby?.body !== body.name) return false;
    const { baseKm, topKm } = settings.clouds;
    return Math.hypot(...cameraLocalKm) - body.radiusKm < baseKm + RAIN_FROM_SLAB_SHARE * (topKm - baseKm);
  }

  const fallingOn = (ground) => {
    if (underRainClouds(ground)) return { acrossKm: acrossNearbyCloudsKm(ground) };
    return ground.shower?.rainHere > 0 ? { rain: METHANE_RAIN, rainHere: ground.shower.rainHere } : null;
  };

  function drawFallingRain(falling, view, ground, groundDepth, seconds) {
    const { uLocalRight, uLocalUp, uLocalForward } = bodyLocalBasis(ground.body, view.basis);
    rainView.draw({
      ground, view, seconds, groundDepth,
      sunLocal: toBodyLocal(ground.body, ground.body.sunward),
      ...falling,
      toCamera: [0, 1, 2].flatMap((axis) => [uLocalRight, uLocalUp, uLocalForward].map((seen) => seen[axis])),
      light: systemLight,
    });
  }

  function drawCloudsBefore({ offsetKm, box }, view, bodies, ground, cloudView) {
    if (!cloudView || !cloudsReachBetween(ground, bodies, offsetKm)) return null;
    const target = cloudsBeforeCraftTargetFitting();
    const [left, bottom] = box.map((pixels) => Math.floor(pixels * CLOUDS_BEFORE_CRAFT_SCREEN_SHARE) - 1);
    const [right, top] = [box[0] + box[2], box[1] + box[3]].map((pixels) => Math.ceil(pixels * CLOUDS_BEFORE_CRAFT_SCREEN_SHARE) + 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, target.width, target.height);
    gl.useProgram(cloudsBeforeCraftProgram.program);
    setUniforms(gl, cloudsBeforeCraftProgram, { ...viewUniforms(view), uCraftKm: Math.hypot(...offsetKm) });
    gl.uniform1i(cloudsBeforeCraftProgram.uniforms.uGroundDetail, GROUND_DETAIL_UNIT);
    gl.uniform1i(cloudsBeforeCraftProgram.uniforms.uCloudBillows, CLOUD_BILLOWS_UNIT);
    bindSeen(cloudsBeforeCraftProgram, 'uCloudView', CLOUD_VIEW_UNIT, cloudView);
    setBodies(cloudsBeforeCraftProgram, bodies, ground, view.pixelAngle);
    scissored(left, bottom, right - left, top - bottom, drawFullscreen);
    gl.enable(gl.SCISSOR_TEST);
    return target.texture;
  }

  function motionSeen({ view, cockpit, bodies, ground }) {
    const { uLocalRight, uLocalUp, uLocalForward } = ground ? bodyLocalBasis(ground.body, view.basis) : {};
    return {
      view,
      ship: { right: cockpit.uShipRight, up: cockpit.uShipUp, forward: cockpit.uShipForward },
      bodies,
      ground: ground && { name: ground.body.name, cameraLocalKm: [...ground.cameraLocalKm], aboveGroundKm: ground.aboveGroundKm, local: { right: uLocalRight, up: uLocalUp, forward: uLocalForward } },
    };
  }

  function setCockpit(program, cockpit) {
    setUniforms(gl, program, { uShipRight: cockpit.uShipRight, uShipUp: cockpit.uShipUp, uShipForward: cockpit.uShipForward, uCockpit: cockpit.enabled ? 1 : 0 });
    gl.uniform4fv(program.uniforms.uWindows, cockpit.windows);
    gl.uniform2fv(program.uniforms.uStruts, cockpit.struts);
  }

  function drawFarStars(view, beyond, { farStarImages, farStarUniforms }) {
    if (farStarsShown !== beyond.stars) uploadStars(farStars, beyond.stars);
    farStarsShown = beyond.stars;
    uploadStars(farPlanets, pointsOf(beyond.planets));
    const farView = { ...view, camera: beyond.camera };
    for (const [target, anchorShift] of [[farStars, beyond.anchorShift], [farPlanets, NO_STAR_SHIFT]]) {
      for (const image of farStarImages) {
        drawStars(eyeStarProgram, target, farView, { uWhiteBalance: WHITE_BALANCE, uAnchorShift: anchorShift, uStarShift: NO_STAR_SHIFT, ...farStarUniforms, uHoleImage: { int: image }, ...NO_FLASH, ...NO_HOST }, HIDDEN_BEHIND_FOREGROUND);
      }
    }
  }

  const drawFullscreen = () => {
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const bindSeen = (program, uniform, unit, texture) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(program.uniforms[uniform], unit);
  };

  function renderEye({ view, nebulae, stars, starsChanged, seed, skyResolution, skySharpening, cockpit, planet, bodies: placedBodies, beyond, craft = [], cloudSeconds, ground, warp, plumes, adaptation, longExposure, blurMotion, starlight, flash, host, atmospheres = true, lightning = null, rainFalls = true }) {
    cloudsShown = atmospheres;
    systemLight = starlight ?? SUNLIGHT;
    const hole = nearest(placedBodies?.filter(({ body }) => body.hole || body.pulsar || body === beyond?.mouth) ?? []);
    const holeInFront = Boolean(hole) && nearest(placedBodies) === hole;
    const bodies = placedBodies?.filter((entry) => entry !== hole && !bendsLight(entry.body)) ?? null;
    if (blurMotion) motionBlur ??= createMotionBlur(gl, emptyVao);
    const motion = motionBlur?.planFor(blurMotion ? motionSeen({ view, cockpit, bodies, ground }) : null);
    const planetValues = planetUniforms(planet, view.camera);
    if (starsChanged) uploadStars(eyeStars, stars);
    if (!warp || !shownSky) {
      const place = { camera: view.camera, nebulae, stars };
      fillStarTrail.follow(view.camera);
      growKeptSky(place);
      followTiledSky(place);
      if (beyond) growSky(farSky, { camera: beyond.camera, nebulae, stars: beyond.stars });
      if (skyResolution) startSky(view, place, skyResolution, skySharpening, seed);
      sharpenSky(view, place);
      if (!skyResolution && !sharpening) prefetchSkyTiles(view);
    }

    giants.advance(bodies ?? [], view.pixelAngle, cloudSeconds);
    packed = null;
    riverSeconds = (riverSeconds + cloudSeconds) % RIVER_CYCLE_SECONDS;
    seaSeconds += cloudSeconds;
    auroraSeconds += cloudSeconds;
    const groundView = ground && !warp ? drawGround(view, bodies, ground) : null;
    lookAtSun(view, bodies, groundView && ground, warp ? [] : craft);
    const lens = warp ? null : blackHoleView.lensed(hole && { ...hole, beyond }, { view, sky: shownSky.textures[0], keptSky, farSky, width: canvas.width, height: canvas.height });
    const photoTone = photoMeter.toneFor(lens?.sky ?? shownSky.textures[0], WHITE_BALANCE, view.camera, longExposure && !warp);
    const useEyeView = (program) => {
      gl.useProgram(program.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, lens?.sky ?? shownSky.textures[0]);
      gl.uniform1i(program.uniforms.uSky, 0);
      if (program.uniforms.uSkyDistanceAndGas) {
        gl.activeTexture(gl.TEXTURE0 + SKY_DISTANCE_AND_GAS_UNIT);
        gl.bindTexture(gl.TEXTURE_2D, shownSky.textures[1]);
        gl.activeTexture(gl.TEXTURE0);
        gl.uniform1i(program.uniforms.uSkyDistanceAndGas, SKY_DISTANCE_AND_GAS_UNIT);
        setArray(gl, program, 'uTrail', fillStarTrail.offsets(view.camera), 4);
        setUniforms(gl, program, { uTravelledCoarseAndFinePc: fillStarTrail.travelledCoarseAndFinePc() });
      }
      setUniforms(gl, program, { ...viewUniforms(view), uWhiteBalance: WHITE_BALANCE, uFrameSeed: { uint: seed }, uLongExposure: longExposure ? 1 : 0, ...photoTone, uFlowOn: lens?.glowing ? 1 : 0, uResolvableInSky: lens?.sky ? 0 : 1, uDazzle: lens?.dazzle ?? 0, uSolarFilter: solarFilter ? 1 : 0, ...hiddenLayerUniforms() });
      blackHoleView.bindDeflections(program, lens, holeInFront);
      setCockpit(program, cockpit);
      setUniforms(gl, program, planetValues);
      setBodies(program, bodies, ground, view.pixelAngle);
      bindWarp(program, warp, adaptation);
    };
    const bodiesSeen = bodiesSeenTargetsFitting();
    const coveringGround = groundView && ground.blend >= 1 ? groundView.depth : null;
    gl.viewport(0, 0, canvas.width, canvas.height);
    const inventedShown = bodies?.some(({ body }) => body.invented);
    const inventedSurfaces = inventedShown ? inventedSurfacesTargetFitting() : bodiesSeen.surfaces;
    aroundGround(coveringGround, () => {
      startAroundGround(bodiesSeen.surfaces, coveringGround);
      useEyeView(surfacesProgram);
      drawFullscreen();
      drawStarFaces(bodies, view, useEyeView);
      if (inventedShown) {
        startAroundGround(inventedSurfaces, coveringGround);
        useEyeView(inventedSurfacesProgram);
        if (warp || lens) drawFullscreen();
        else drawOnlyAround(bodies.filter(({ body }) => body.invented), view);
      }
      startAroundGround(bodiesSeen.bodies, coveringGround);
      useEyeView(bodiesProgram);
      bindSeen(bodiesProgram, 'uSurfacesSeen', SURFACES_SEEN_UNIT, bodiesSeen.surfaces.texture);
      bindSeen(bodiesProgram, 'uInventedSurfacesSeen', INVENTED_SURFACES_SEEN_UNIT, inventedSurfaces.texture);
      drawFullscreen();
      drawGiantCells(bodies, view, useEyeView);
    });
    const flashing = lightningView.follow((cloudMapOn || lightning?.body.kind === 'giant') && !warp && !solarFilter ? lightning : null, { view, groundView: lightning?.body.name === ground?.body.name ? groundView : null, blend: ground?.blend ?? 0, occluders: bodies });
    const haze = groundView && hazeSeenAround(ground) ? drawHaze(view, bodies, ground) : null;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, motion?.needed ? motionBlur.pictureFitting(canvas.width, canvas.height).framebuffer : null);
    useEyeView(eyeProgram);
    bindSeen(eyeProgram, 'uBodiesSeen', BODIES_SEEN_UNIT, bodiesSeen.bodies.texture);
    sunSight.bind(eyeProgram, SUN_SIGHT_UNIT);
    setUniforms(gl, eyeProgram, { uHazeSeen: haze ? 1 : 0, uLightningOn: flashing.glow ? 1 : 0, uLightning: { int: LIGHTNING_UNIT } });
    if (haze) {
      bindSeen(eyeProgram, 'uHazeLight', HAZE_UNITS.light, haze.textures[0]);
      bindSeen(eyeProgram, 'uHazeClear', HAZE_UNITS.clear, haze.textures[1]);
    }
    if (flashing.glow) bindSeen(eyeProgram, 'uLightning', LIGHTNING_UNIT, flashing.glow);
    if (groundView) {
      gl.activeTexture(gl.TEXTURE0 + GROUND_VIEW_UNIT);
      gl.bindTexture(gl.TEXTURE_2D, groundView.ground);
      gl.activeTexture(gl.TEXTURE0 + CLOUD_VIEW_UNIT);
      gl.bindTexture(gl.TEXTURE_2D, groundView.clouds);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(eyeProgram.uniforms.uGroundView, GROUND_VIEW_UNIT);
      gl.uniform1i(eyeProgram.uniforms.uCloudView, CLOUD_VIEW_UNIT);
      setUniforms(gl, eyeProgram, { uCloudsOn: groundView.clouds ? 1 : 0 });
    }
    drawFullscreen();
    if (motion?.needed) motionBlur.apply(motion, groundView, cockpit, canvas);
    gl.useProgram(eyeStarProgram.program);
    setCockpit(eyeStarProgram, cockpit);
    setUniforms(gl, eyeStarProgram, { ...planetValues, uLongExposure: longExposure ? 1 : 0, ...hiddenLayerUniforms() });
    setBodies(eyeStarProgram, bodies, null, 0, ground?.body);
    bindWarp(eyeStarProgram, warp, adaptation);
    sunSight.bind(eyeStarProgram, SUN_SIGHT_UNIT);
    blackHoleView.bindStarImages(eyeStarProgram);
    uploadStars(companionStars, companionStarPoints(bodies));
    const starsDrawn = eyeStarsDrawn(host, bodies, view.pixelAngle);
    for (const image of starsDrawn.drawn === 'none' ? [] : lens?.starImages ?? ONE_STAR_IMAGE) {
      const shared = { uWhiteBalance: WHITE_BALANCE, uStarShift: motion?.starShiftPc ?? NO_STAR_SHIFT, uHole: NO_HOLE, ...lens?.starUniforms, uHoleImage: { int: image } };
      drawStars(eyeStarProgram, eyeStars, view, { ...shared, uAnchorShift: view.anchorShift, ...flashUniforms(flash), ...hostUniforms(host, starsDrawn) }, HIDDEN_BEHIND_FOREGROUND);
      if (starsDrawn.drawn === 'all' && companionStars.count) drawStars(eyeStarProgram, companionStars, view, { ...shared, uAnchorShift: NO_STAR_SHIFT, ...NO_FLASH, ...NO_HOST }, HIDDEN_BEHIND_FOREGROUND);
    }
    if (lens?.farStarImages && !pointStarsHidden()) drawFarStars(view, beyond, lens);
    if (atmospheres && !warp && !solarFilter) {
      for (const entry of bodies ?? []) {
        const onThisGround = ground?.body?.name === entry.body.name;
        auroraView.draw(entry, { view, seconds: auroraSeconds, groundDepth: ground ? groundView?.depth : null, cloudView: onThisGround ? groundView?.clouds : null, cameraAboveGroundKm: onThisGround ? ground.aboveGroundKm : Infinity, occluders: bodies, units: AURORA_UNITS });
      }
    }
    flashing.drawBolts();
    const plumed = plumes && !warp && !solarFilter && bodies?.find(({ body }) => body.plumes);
    if (plumed) plumeView.draw(plumed, { view, clock: plumes, light: systemLight, ground: mapRanges[mapSlotOf(plumed.body.name)], groundDepth: ground?.body?.plumes ? groundView?.depth : null, textureUnit: PLUME_UNIT });
    for (const [whirls, whirlView] of [[ground?.tornado, tornadoView], [ground?.dustDevils, dustDevilView]]) {
      if (groundView && whirls && !solarFilter) whirlView.draw(whirls, { view, still: cloudSeconds === 0, width: canvas.width, height: canvas.height, groundDepth: groundView.depth, cloudsBefore: (seen) => drawCloudsBefore(seen, view, bodies, ground, groundView.clouds), ground, localBasis: bodyLocalBasis(ground.body, view.basis), light: systemLight });
    }
    if (groundView && ground.shower && !solarFilter) showerView.draw(ground.shower, { view, width: canvas.width, height: canvas.height, groundDepth: groundView.depth, ground, localBasis: bodyLocalBasis(ground.body, view.basis), light: systemLight });
    if (craft.length && !warp) craftView.draw({ craft, bodies, ground, groundDepth: groundView?.depth ?? null, view, width: canvas.width, height: canvas.height, light: systemLight, solarFilter, drawInto: null, cloudsBefore: (seen) => drawCloudsBefore(seen, view, bodies, ground, groundView?.clouds) });
    const falling = rainFalls && !solarFilter && groundView && fallingOn(ground);
    if (falling) drawFallingRain(falling, view, ground, groundView.depth, cloudSeconds);
    gl.colorMask(false, false, false, true);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.colorMask(true, true, true, true);
  }

  const photographedTargets = new Map();

  function photographedTargetsFitting(width, height) {
    const key = `${width}x${height}`;
    if (!photographedTargets.has(key)) {
      const [surfaces, invented, bodies] = [0, 1, 2].map(() => createFullFloatTarget(gl, width, height));
      photographedTargets.set(key, { surfaces, invented, bodies });
    }
    return photographedTargets.get(key);
  }

  function photographBodies(view, entries, cockpit, width, height) {
    const targets = photographedTargetsFitting(width, height);
    const bind = (program) => {
      gl.useProgram(program.program);
      setUniforms(gl, program, { ...viewUniforms(view), uLongExposure: 0, ...hiddenLayerUniforms() });
      blackHoleView.bindDeflections(program, null, false);
      setCockpit(program, cockpit);
      setUniforms(gl, program, NO_PLANET);
      setBodies(program, entries, null, view.pixelAngle);
      bindWarp(program, null, 0);
    };
    gl.viewport(0, 0, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets.surfaces.framebuffer);
    bind(surfacesProgram);
    drawFullscreen();
    const inventedShown = entries.some(({ body }) => body.invented);
    if (inventedShown) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets.invented.framebuffer);
      bind(inventedSurfacesProgram);
      drawFullscreen();
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets.bodies.framebuffer);
    bind(bodiesProgram);
    bindSeen(bodiesProgram, 'uSurfacesSeen', SURFACES_SEEN_UNIT, targets.surfaces.texture);
    bindSeen(bodiesProgram, 'uInventedSurfacesSeen', INVENTED_SURFACES_SEEN_UNIT, (inventedShown ? targets.invented : targets.surfaces).texture);
    drawFullscreen();
    return targets.bodies;
  }

  function linearGreenSum(target) {
    const { width, height } = target;
    const values = new Float32Array(width * height * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, values);
    let sum = 0;
    for (let i = 1; i < values.length; i += 4) sum += Math.max(0, values[i]) ** (1 / DISPLAY_GAMMA);
    return sum;
  }

  function calibrationView(view, { body, offsetKm }) {
    const distance = Math.hypot(...offsetKm);
    const forward = offsetKm.map((value) => value / distance);
    const reach = Math.asin(Math.min(1, (body.rings ? body.ringOuterKm : body.radiusKm) / distance)) * CALIBRATION_MARGIN;
    const right = normalize(cross(forward, view.basis.up));
    const tanHalf = Math.tan(Math.min(reach, CALIBRATION_WIDEST_HALF_ANGLE));
    return { ...view, basis: { right, up: cross(right, forward), forward }, tanHalf: [tanHalf, tanHalf], pixelAngle: (2 * Math.atan(tanHalf)) / CALIBRATION_PIXELS };
  }

  function bandScaleOf(view, reference, cockpit, electronsPerNanomaggy, electronsPerUnit) {
    const calibration = calibrationView(view, reference);
    const greenSum = linearGreenSum(photographBodies(calibration, [reference], cockpit, CALIBRATION_PIXELS, CALIBRATION_PIXELS)) * (calibration.pixelAngle / view.pixelAngle) ** 2;
    if (!greenSum) return [0, 0, 0];
    const signal = (nanomaggiesOf(apparentMagnitude(reference.body, reference.offsetKm)) * electronsPerNanomaggy) / electronsPerUnit;
    return WHITE_BALANCE.map((share) => ((share / WHITE_BALANCE[1]) * signal) / greenSum);
  }

  function addBodyPoints(view, entries, camera) {
    const shown = layersHidden.stars ? entries.filter(({ body }) => body.kind !== 'star') : entries;
    uploadStars(cameraBodyPoints, pointsOf(layersHidden.airyDisks ? [] : shown, Infinity));
    if (cameraBodyPoints.count) drawStars(cameraStarProgram, cameraBodyPoints, view, { ...camera, uAnchorShift: NO_STAR_SHIFT });
  }

  function addPhotographedBodies(view, { resolved, unresolved }, cockpit, camera, width, height) {
    const reference = resolved.length ? nearestToCentre(view, resolved) : null;
    const nearestResolvedKm = Math.min(...resolved.map(({ offsetKm }) => Math.hypot(...offsetKm)));
    const behind = unresolved.filter(({ offsetKm }) => Math.hypot(...offsetKm) >= nearestResolvedKm);
    const before = unresolved.filter(({ offsetKm }) => Math.hypot(...offsetKm) < nearestResolvedKm);
    gl.bindFramebuffer(gl.FRAMEBUFFER, cameraSignal.framebuffer);
    gl.viewport(0, 0, width, height);
    addBodyPoints(view, behind, camera);
    if (reference) {
      const bandScale = bandScaleOf(view, reference, cockpit, camera.uElectronsPerNanomaggy, camera.uElectronsPerUnit);
      const seen = photographBodies(view, resolved, cockpit, width, height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, cameraSignal.framebuffer);
      gl.viewport(0, 0, width, height);
      gl.useProgram(cameraBodiesProgram.program);
      bindSeen(cameraBodiesProgram, 'uBodiesSeen', BODIES_SEEN_UNIT, seen.texture);
      setUniforms(gl, cameraBodiesProgram, { uBandScale: bandScale });
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      drawFullscreen();
      gl.disable(gl.BLEND);
    }
    addBodyPoints(view, before, camera);
  }

  function exposeCamera({ view, nebulae, stars, width, height, electronsPerNanomaggy, electronsPerUnit, psfPixels, bodies = null, cockpit = null }) {
    if (!cameraSignal || cameraSignal.width !== width || cameraSignal.height !== height) {
      cameraSignal?.destroy();
      cameraPicture?.destroy();
      cameraSignal = createTarget(gl, width, height);
      cameraPicture = createByteTarget(gl, width, height);
    }
    uploadStars(cameraStars, stars);
    gl.bindFramebuffer(gl.FRAMEBUFFER, cameraSignal.framebuffer);
    gl.viewport(0, 0, width, height);
    const pixelArcsec2 = (view.pixelAngle * 206264.8) ** 2;
    drawSky(view, nebulae, stars.reaches, (pixelArcsec2 * electronsPerNanomaggy) / electronsPerUnit, 1);
    const camera = { uElectronsPerNanomaggy: electronsPerNanomaggy, uElectronsPerUnit: electronsPerUnit, uPsfPixels: psfPixels };
    if (!pointStarsHidden()) drawStars(cameraStarProgram, cameraStars, view, { ...camera, uAnchorShift: view.anchorShift });
    if (bodies) addPhotographedBodies(view, bodies, cockpit, camera, width, height);
    return sampleSignal(width, height);
  }

  function sampleSignal(width, height) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, sampleTarget.framebuffer);
    gl.viewport(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
    gl.useProgram(sampleProgram.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, cameraSignal.textures[0]);
    gl.uniform1i(sampleProgram.uniforms.uSignal, 0);
    gl.uniform2f(sampleProgram.uniforms.uStride, width / SAMPLE_WIDTH, height / SAMPLE_HEIGHT);
    gl.bindVertexArray(emptyVao);
    const bytes = new Uint8Array(SAMPLE_WIDTH * SAMPLE_HEIGHT * 4);
    const bands = [0, 1, 2].map((band) => {
      gl.uniform1i(sampleProgram.uniforms.uBand, band);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      const values = new Float32Array(SAMPLE_WIDTH * SAMPLE_HEIGHT);
      for (let i = 0; i < values.length; i++) {
        const level = (bytes[i * 4] * 256 + bytes[i * 4 + 1]) / 65535;
        values[i] = level <= 0 ? 0 : 2 ** (SAMPLE_LOG_FLOOR + level * SAMPLE_LOG_SPAN);
      }
      return values;
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return bands;
  }

  function developCamera({ electronsPerUnit, seconds, frames, seed, black, white, stretch, readNoise, dark, fullWell }) {
    const { width, height } = cameraSignal;
    gl.bindFramebuffer(gl.FRAMEBUFFER, cameraPicture.framebuffer);
    gl.viewport(0, 0, width, height);
    gl.useProgram(developProgram.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, cameraSignal.textures[0]);
    gl.uniform1i(developProgram.uniforms.uSignal, 0);
    setUniforms(gl, developProgram, {
      uSize: [width, height],
      uElectronsPerUnit: electronsPerUnit,
      uSeconds: seconds,
      uFrames: frames,
      uSeed: { uint: seed },
      uReadNoise: readNoise,
      uDark: dark,
      uFullWell: fullWell,
      uBlack: black,
      uWhite: white,
      uStretch: stretch,
    });
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const pixels = new Uint8ClampedArray(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return pixels;
  }

  const filterSunlight = (on) => {
    solarFilter = on;
  };

  return { renderEye, exposeCamera, hideLayers, filterSunlight, developCamera, captureSkyCube, loadWarpTable, loadMappedDust, loadRingProfile, loadBodyMap, releaseBodyMap, loadCloudMap, loadSimulatedClouds, loadCityLights, widestTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE), inventGround: inventedGround.groundOf, releaseCityTile, releaseRoad: roadView.release, releasePatch, releaseDetails, releaseRibbon };
}
