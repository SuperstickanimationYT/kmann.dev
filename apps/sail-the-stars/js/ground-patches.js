import { CUBE_FACES, detailReachKm, PATCH_CELLS, patchEdgeMetres } from './terrain.js';
import { createLaunchSiteParts } from './launch-site-parts.js';
import { createRiverRibbons } from './river-ribbons.js';
import { createCityTiles } from './city-tiles.js';
import { createSurfaceDetails } from './surface-details.js';
import { mayHideSun } from './sun-sight.js';

const BUILDERS = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
const BUILDS_QUEUED_PER_BUILDER = 2;
const CELL_PIXELS = 8;
const MOST_GRAZING_SHARE = 0.1;
const FINEST_VERTEX_SPACING_METRES = 0.25;
const KEPT_PATCHES = 2500;
const MORPH_SHARE_OF_REACH = 0.4;
const PREFETCH_SHARE_OF_REACH = 1.5;
const LATE_SPLIT_FADE_MS = 400;
export const SHADOW_MAP_SIZE = 1024;
const MOST_OVERCAST_WITH_SHADOWS = 0.8;
const LOWEST_SUN_WITH_SHADOWS = -0.05;
const NEAREST_SHADOW_HALF_KM = 0.3;
const SHADOW_HALF_PER_ALTITUDE = 4;
const FAR_SHADOW_SHARE_OF_NEAR = 10;
const SHADOW_DEPTH_PER_HALF = 2;
const CASTER_SPACING_IN_TEXELS = 6;
const SUN_DISC_RADIANS = 0.0093;
const SUN_DIRECTION_STEP = 1e-4;

const keyOf = (body, face, level, ix, iy) => `${body} ${face} ${level} ${ix} ${iy}`;
const fromCentreKm = (patch) => (patch.fromCentreKm ??= Math.hypot(...patch.centreKm));
const distanceBetween = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);

export function createGroundPatches(release, releaseDetails, releaseRibbon, { release: releaseCityTile, releaseRoad, lightsPicture }) {
  const details = createSurfaceDetails(releaseDetails);
  const cities = createCityTiles(releaseCityTile, { lightsPicture, onLights: details.keepOffStreets, releaseRoad, onRoad: details.keepOffRoad, onRoadsForgotten: details.forgetRoads });
  const ribbons = createRiverRibbons(releaseRibbon);
  const launchSite = createLaunchSiteParts();
  const builders = Array.from({ length: BUILDERS }, () => new Worker(new URL('./terrain-worker.js', import.meta.url), { type: 'module' }));
  const patches = new Map();
  const building = new Set();
  let body = null;
  let settings = null;
  let seenFrame = 0;
  let nextBuilder = 0;

  builders.forEach((builder) => {
    builder.onmessage = ({ data }) => {
      if (!building.delete(data.key)) return;
      patches.set(data.key, { ...data, seenFrame });
    };
  });

  function switchTo(ground) {
    patches.forEach(release);
    patches.clear();
    building.clear();
    body = ground.body.name;
    settings = ground.settings;
    const { cityLights, ...needed } = settings;
    builders.forEach((builder) => builder.postMessage({ body, ground: needed }));
  }

  function evictUnseen() {
    if (patches.size <= KEPT_PATCHES) return;
    const oldest = [...patches.values()].filter((patch) => patch.seenFrame < seenFrame).sort((a, b) => a.seenFrame - b.seenFrame);
    for (const patch of oldest.slice(0, patches.size - KEPT_PATCHES)) {
      patches.delete(patch.key);
      release(patch);
    }
  }

  function lightFrame(ground, exactSun) {
    const steppedSun = exactSun.map((value) => Math.round(value / SUN_DIRECTION_STEP) * SUN_DIRECTION_STEP);
    const sun = steppedSun.map((value) => value / Math.hypot(...steppedSun));
    const sunHeight = sun[0] * ground.frame.up[0] + sun[1] * ground.frame.up[1] + sun[2] * ground.frame.up[2];
    if ((ground.settings.air?.overcast ?? 0) > MOST_OVERCAST_WITH_SHADOWS || sunHeight < LOWEST_SUN_WITH_SHADOWS) return null;
    const across = Math.hypot(sun[0], sun[1]) > 1e-3 ? [sun[1], -sun[0], 0] : [1, 0, 0];
    const acrossLength = Math.hypot(...across);
    const right = across.map((value) => value / acrossLength);
    const up = [right[1] * sun[2] - right[2] * sun[1], right[2] * sun[0] - right[0] * sun[2], right[0] * sun[1] - right[1] * sun[0]];
    const nearHalfKm = Math.max(NEAREST_SHADOW_HALF_KM, ground.aboveGroundKm * SHADOW_HALF_PER_ALTITUDE);
    const halvesKm = [nearHalfKm, nearHalfKm * FAR_SHADOW_SHARE_OF_NEAR];
    return { right, up, sun, halvesKm, depthKm: halvesKm[1] * SHADOW_DEPTH_PER_HALF };
  }

  function visible(ground, { basis, tanHalf, pixelAngle, sun, sunDisc, ms }) {
    if (ground.body.name !== body || ground.settings !== settings) switchTo(ground);
    seenFrame++;
    const { radiusKm } = ground.body;
    const camera = ground.cameraLocalKm;
    const cameraFromCentre = Math.hypot(...camera);
    const lowestKm = radiusKm + ground.settings.lowKm - detailReachKm(ground.settings);
    const cameraHorizonKm = cameraFromCentre > lowestKm ? Math.sqrt(cameraFromCentre ** 2 - lowestKm ** 2) : Infinity;
    const { right, up, forward } = basis;
    const sidePlane = (side, tan) => {
      const length = Math.hypot(1, tan);
      return [0, 1, 2].map((axis) => (side[axis] - forward[axis] * tan) / length);
    };
    const [tanX, tanY] = tanHalf;
    const frustum = [sidePlane(right, tanX), sidePlane(right.map((value) => -value), tanX), sidePlane(up, tanY), sidePlane(up.map((value) => -value), tanY)];
    const finestLevel = Math.ceil(Math.log2(patchEdgeMetres(radiusKm, 0) / PATCH_CELLS / FINEST_VERTEX_SPACING_METRES));
    const spacingKm = (level) => patchEdgeMetres(radiusKm, level) / PATCH_CELLS / 1000;
    const wanted = [];

    const childrenOf = (face, level, ix, iy) => [0, 1, 2, 3].map((child) => {
      const at = { face, level: level + 1, ix: ix * 2 + (child & 1), iy: iy * 2 + (child >> 1) };
      return { ...at, key: keyOf(body, face, at.level, at.ix, at.iy) };
    });

    const gather = (judge, { unbuiltLeavesGap = false } = {}) => {
      const chosen = [];
      const visit = ({ face, level, ix, iy }, patch, parent) => {
        patch.seenFrame = seenFrame;
        const verdict = judge(patch, level);
        if (!verdict) return;
        if (level < finestLevel && (verdict.finer || verdict.soon)) {
          patch.children ??= childrenOf(face, level, ix, iy);
          const ready = patch.children.map(({ key }) => patches.get(key));
          if (verdict.finer && (unbuiltLeavesGap || ready.every(Boolean))) {
            patch.children.forEach((child, i) =>
              ready[i] ? visit(child, ready[i], { patch, reachKm: verdict.reachKm }) : wanted.push({ ...child, distance: verdict.distance, early: false }),
            );
            return;
          }
          ready.forEach((child) => child && (child.seenFrame = seenFrame));
          patch.children.forEach((child, i) => !ready[i] && wanted.push({ ...child, distance: verdict.distance, early: !verdict.finer }));
        }
        if (verdict.reachKm !== undefined) morphFromParent(patch, parent);
        chosen.push(patch);
      };
      CUBE_FACES.forEach((_, face) => {
        const whole = { key: keyOf(body, face, 0, 0, 0), face, level: 0, ix: 0, iy: 0 };
        const patch = patches.get(whole.key);
        if (patch) visit(whole, patch);
        else wanted.push({ ...whole, distance: 0, early: false });
      });
      return chosen;
    };

    const now = performance.now();
    const morphFromParent = (patch, parent) => {
      if (patch.drawnFrame !== seenFrame - 1) patch.splitAt = parent?.patch.drawnFrame === seenFrame - 1 ? now : -Infinity;
      patch.drawnFrame = seenFrame;
      const reachMetres = (parent?.reachKm ?? 0) * 1000;
      patch.morph = [reachMetres, reachMetres * (1 - MORPH_SHARE_OF_REACH), Math.min(1, (now - patch.splitAt) / LATE_SPLIT_FADE_MS)];
    };

    const fromCamera = ({ centreKm: [x, y, z] }) => [x - camera[0], y - camera[1], z - camera[2]];
    const aboveHorizon = (patch) => {
      const farSideKm = Math.sqrt(Math.max(0, (fromCentreKm(patch) + patch.boundKm) ** 2 - lowestKm ** 2));
      return distanceBetween(patch.centreKm, camera) - patch.boundKm <= cameraHorizonKm + farSideKm;
    };
    const withinFrustum = (patch) => {
      const [offsetX, offsetY, offsetZ] = fromCamera(patch);
      return frustum.every((plane) => plane[0] * offsetX + plane[1] * offsetY + plane[2] * offsetZ <= patch.boundKm);
    };
    const aroundCamera = (patch) => distanceBetween(patch.centreKm, camera) <= patch.boundKm;
    const withinView = (patch) => aroundCamera(patch) || (aboveHorizon(patch) && withinFrustum(patch));
    const beforeSun = (patch) => sunDisc !== null && mayHideSun(sunDisc, fromCamera(patch), patch.boundKm) && aboveHorizon(patch);

    const seenFromCamera = (patch, level) => {
      if (!withinView(patch) && !beforeSun(patch)) return null;
      const distance = distanceBetween(patch.centreKm, camera);
      const [x, y, z] = patch.centreKm;
      const facing = Math.abs(x * (camera[0] - x) + y * (camera[1] - y) + z * (camera[2] - z)) / (fromCentreKm(patch) * Math.max(distance, 1e-9));
      const foreshortening = Math.sqrt(Math.max(MOST_GRAZING_SHARE, Math.min(1, facing)));
      const reachKm = (spacingKm(level) * foreshortening) / (pixelAngle * CELL_PIXELS);
      const nearestKm = distance - patch.boundKm;
      patch.nearestKm = nearestKm;
      return { distance, reachKm, finer: nearestKm < reachKm, soon: nearestKm < reachKm * PREFETCH_SHARE_OF_REACH };
    };

    const light = lightFrame(ground, sun);
    const castingShadow = (patch, level) => {
      const [x, y, z] = patch.centreKm;
      const [offsetX, offsetY, offsetZ] = [x - camera[0], y - camera[1], z - camera[2]];
      const along = offsetX * light.sun[0] + offsetY * light.sun[1] + offsetZ * light.sun[2];
      const awaySquared = offsetX ** 2 + offsetY ** 2 + offsetZ ** 2;
      const lateral = Math.sqrt(Math.max(0, awaySquared - along * along)) - patch.boundKm;
      if (lateral > light.halvesKm[1] * Math.SQRT2 || Math.abs(along) - patch.boundKm > light.depthKm) return null;
      const cascade = lateral < light.halvesKm[0] * Math.SQRT2 ? 0 : 1;
      const texelKm = (2 * light.halvesKm[cascade]) / SHADOW_MAP_SIZE;
      const penumbraKm = Math.max(0, Math.sqrt(awaySquared) - patch.boundKm) * SUN_DISC_RADIANS;
      return { distance: lateral, finer: spacingKm(level) > CASTER_SPACING_IN_TEXELS * Math.max(texelKm, penumbraKm) };
    };

    const seen = gather(seenFromCamera).sort((a, b) => a.nearestKm - b.nearestKm);
    const casters = light ? gather(castingShadow, { unbuiltLeavesGap: true }) : [];
    wanted.sort((a, b) => a.early - b.early || a.level - b.level || a.distance - b.distance);
    for (const request of wanted) {
      if (building.size >= BUILDERS * BUILDS_QUEUED_PER_BUILDER) break;
      if (building.has(request.key)) continue;
      building.add(request.key);
      builders[nextBuilder].postMessage({ ...request, body, radiusKm });
      nextBuilder = (nextBuilder + 1) % BUILDERS;
    }
    evictUnseen();
    return { finished: wanted.every(({ early }) => early), drawn: seen.filter(withinView), beforeSun: seen.filter(beforeSun), casters, light, details: details.visible(ground, { withinView, beforeSun, light }), rivers: ribbons.visible(ground, { withinView, pixelAngle }), launchSite: launchSite.visible(ground, { withinView, beforeSun, light }), cities: cities.visible(ground, { withinView, beforeSun, light, pixelAngle, sun, ms }) };
  }

  function rebuild() {
    settings = null;
    details.rebuild();
    ribbons.rebuild();
    cities.rebuild();
  }

  return { visible, rebuild };
}
