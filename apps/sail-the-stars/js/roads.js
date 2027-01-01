import { ROAD_KINDS, STEPS_PER_SPAN } from './road-network.js';
import { trafficOn, trafficShare } from './traffic.js';
import { dot, normalize, subtract } from './vectors.js';

const NEAREST_REACH_KM = 15;
const FARTHEST_REACH_KM = 42;
const REACH_PER_ALTITUDE = 4;
export const ROADS_SEEN_BELOW_KM = 40;
const LINKS_AGAIN_AFTER_KM = 5;
const KEPT_BEYOND_REACH = 1.5;
const COARSENED_PER_METRE_AWAY = 0.012;
const PAINTED_BELOW_PIXELS = 3;
const LIGHTS_SPAN_PER_KM_AWAY = 0.7;
const NEAREST_AGAIN_AFTER_KM = 1;
const CARS_SEEN_KM = 5;
export const NO_ROADS = { solid: [], painted: [], cars: [], lights: [] };

const apartKm = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export const paintedFromMetres = ({ kind }, pixelAngle) => (2 * ROAD_KINDS[kind].halfWidth) / (PAINTED_BELOW_PIXELS * pixelAngle);

export function kmFromRoad({ centreKm, boundKm }, { levels }) {
  return Math.min(...levels[0].map((span) => apartKm(span.centreKm, centreKm) - span.boundKm - boundKm));
}

export function createRoads({ ask, release, onBuilt, onForgotten }) {
  const roads = new Map();
  let links = [];
  let linksAt = null;
  let asked = false;
  let building = null;
  let unbuilt = [];
  let unbuiltSortedAt = null;

  function forget() {
    onForgotten();
    roads.forEach((road) => road && release(road));
    roads.clear();
    links = [];
    linksAt = null;
    asked = false;
    building = null;
    unbuilt = [];
    unbuiltSortedAt = null;
  }

  function receive({ links: found, road, key }) {
    if (found) {
      links = found;
      asked = false;
      unbuiltSortedAt = null;
      return;
    }
    building = null;
    const link = links.find((other) => other.key === key);
    roads.set(key, road && link ? { ...road, key, level: link.level, kind: link.kind } : null);
    if (road) onBuilt(roads.get(key) ?? road);
  }

  const reachOf = (aboveGroundKm) => Math.min(FARTHEST_REACH_KM, NEAREST_REACH_KM + REACH_PER_ALTITUDE * aboveGroundKm);

  function request(ground, reachKm) {
    const { radiusKm } = ground.body;
    const { up } = ground.frame;
    if (!asked && (!linksAt || apartKm(linksAt.up, up) * radiusKm > LINKS_AGAIN_AFTER_KM || linksAt.reachKm < reachKm)) {
      asked = true;
      linksAt = { up: [...up], reachKm };
      ask({ linksNear: { up, reachMetres: (reachKm + LINKS_AGAIN_AFTER_KM) * 1000 }, radiusKm });
    }
    if (building) return;
    if (!unbuiltSortedAt || apartKm(unbuiltSortedAt, up) * radiusKm > NEAREST_AGAIN_AFTER_KM) {
      unbuilt = nearestUnbuilt(up, radiusKm);
      unbuiltSortedAt = [...up];
    }
    if (!unbuilt.length || unbuilt[0].km > reachKm) return;
    const { link } = unbuilt.shift();
    building = link.key;
    ask({ road: link, radiusKm });
  }

  function nearestUnbuilt(up, radiusKm) {
    const away = ({ from, to }) => {
      const run = subtract(to, from);
      const share = Math.min(1, Math.max(0, dot(subtract(up, from), run) / dot(run, run)));
      return apartKm(up, from.map((value, axis) => value + run[axis] * share)) * radiusKm;
    };
    return links.filter(({ key }) => !roads.has(key)).map((link) => ({ link, km: away(link) })).sort((a, b) => a.km - b.km);
  }

  function forgetFar(camera, reachKm) {
    roads.forEach((road, key) => {
      if (!road || apartKm(road.centreKm, camera) - road.length / 2000 < KEPT_BEYOND_REACH * reachKm) return;
      release(road);
      roads.delete(key);
    });
  }

  function spansSeen(road, camera, withinView, fineEnough) {
    const seen = [];
    const visit = (level, index) => {
      const span = road.levels[level][index];
      if (!span || !withinView(span)) return;
      const awayKm = Math.max(0, apartKm(span.centreKm, camera) - span.boundKm);
      if (level === 0 || fineEnough(level, awayKm)) {
        seen.push({ road, level, awayKm, ...span });
        return;
      }
      visit(level - 1, 2 * index);
      visit(level - 1, 2 * index + 1);
    };
    visit(road.levels.length - 1, 0);
    return seen;
  }

  function visible(ground, { withinView, pixelAngle, grown, sun, ms }) {
    const camera = ground.cameraLocalKm;
    const reachKm = reachOf(ground.aboveGroundKm);
    request(ground, reachKm);
    forgetFar(camera, reachKm);
    const seen = { solid: [], painted: [], cars: [], lights: [], reachKm };
    const lit = [];
    for (const road of roads.values()) {
      if (!road || road.level * grown < 0.1 || apartKm(road.centreKm, camera) - road.length / 2000 > reachKm) continue;
      const paintedFromKm = paintedFromMetres(road, pixelAngle) / 1000;
      const fine = spansSeen(road, camera, withinView, (level, awayKm) => road.stepMetres * 2 ** level <= awayKm * 1000 * COARSENED_PER_METRE_AWAY);
      seen.solid.push(...fine.filter(({ awayKm }) => awayKm < paintedFromKm));
      seen.painted.push(...fine.filter(({ awayKm, boundKm }) => awayKm < reachKm && awayKm + 2 * boundKm > paintedFromKm));
      lit.push(...spansSeen(road, camera, withinView, (level, awayKm) => (road.stepMetres * STEPS_PER_SPAN * 2 ** level) / 1000 <= awayKm * LIGHTS_SPAN_PER_KM_AWAY).filter(({ awayKm }) => awayKm < reachKm));
    }
    const traffic = trafficOn(lit, { sun, ms, up: normalize(ground.frame.up), share: trafficShare(ground.body, ms) });
    seen.cars = traffic.filter(({ awayKm }) => awayKm < CARS_SEEN_KM);
    seen.lights = traffic.filter(({ dark }) => dark > 0);
    seen.solid.sort((a, b) => a.awayKm - b.awayKm);
    return seen;
  }

  return { visible, receive, forget };
}
