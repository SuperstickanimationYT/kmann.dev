import { AIR_BRAKING_PARTS, stopsOf } from './delta-v-map.js';
import { attachedEntries, massKg, STANDARD_GRAVITY, thrustOf } from './rocket-stages.js';

const MADE_UP_SPARE_SHARE = 0.15;
const STOP_NAMES = ['Fly past', 'Orbit', 'Land'];
const REACH_WORDS = { within: 'in reach', tight: 'just in reach', beyond: 'out of reach' };

const formatKmS = (kmS) => (kmS < 0.005 ? '0' : kmS.toFixed(kmS < 0.095 ? 2 : 1));
const element = (tag, className, textContent = '') => Object.assign(document.createElement(tag), { className, textContent });
const everyWorld = (worlds) => worlds.flatMap((world) => [world, ...everyWorld(world.moons)]);

function reachOf(totalKmS, deltaVKmS) {
  if (!(totalKmS <= deltaVKmS)) return 'beyond';
  return totalKmS * (1 + MADE_UP_SPARE_SHARE) <= deltaVKmS ? 'within' : 'tight';
}

function liftsOff(vehicle, { ground }) {
  if (!ground) return true;
  return thrustOf(vehicle, ground.seaLevels).thrustN > massKg(vehicle) * STANDARD_GRAVITY * ground.gravities;
}

function stopCell(name, stop, deltaVKmS) {
  if (!stop) return element('span', 'fh-map-no-stop');
  if (!Number.isFinite(stop.totalKmS)) {
    const blocked = element('span', 'fh-map-no-stop', 'needs heat shield and parachute');
    blocked.setAttribute('aria-label', `${name}: needs a heat shield and a parachute`);
    return blocked;
  }
  const reach = reachOf(stop.totalKmS, deltaVKmS);
  const cell = element('span', 'fh-map-stop');
  cell.dataset.reach = reach;
  cell.setAttribute('role', 'img');
  cell.setAttribute('aria-label', `${name}: ${formatKmS(stop.legKmS)} km/s more, ${formatKmS(stop.totalKmS)} km/s in all, ${REACH_WORDS[reach]}`);
  cell.append(element('span', 'fh-map-leg', `+${formatKmS(stop.legKmS)}`), element('span', 'fh-map-total', formatKmS(stop.totalKmS)));
  return cell;
}

export function createDeltaVMapView({ openButton, panel }) {
  const startRows = panel.querySelector('[data-map-start]');
  const rows = panel.querySelector('[data-map-rows]');
  const summary = panel.querySelector('[data-map-summary]');
  const closeButton = panel.querySelector('[data-map-close]');
  let map = null;

  function setOpen(open) {
    panel.hidden = !open;
    openButton.setAttribute('aria-expanded', String(open));
    if (open) closeButton.focus();
  }

  function row(name, cells, depth = 0) {
    const item = element('li', 'fh-map-row');
    item.style.setProperty('--depth', depth);
    item.append(element('span', 'fh-map-name', name), ...cells);
    return item;
  }

  function worldRows(world, rocket, depth) {
    const name = world.body.iauName ?? world.body.name;
    const cells = world.legs
      ? stopsOf({ legs: world.legs, brakesInAir: rocket.brakesInAir, ascentKmS: map.ascentKmS }).map((stop, k) => stopCell(STOP_NAMES[k], stop, rocket.deltaVKmS))
      : [element('span', 'fh-map-here', 'You start here')];
    return [row(name, cells, depth), ...world.moons.flatMap((moon) => worldRows(moon, rocket, depth + 1))];
  }

  function show(vehicle) {
    openButton.hidden = !map;
    if (!map) return;
    const types = new Set(vehicle ? attachedEntries(vehicle).map(({ type }) => type) : []);
    const flies = Boolean(vehicle) && liftsOff(vehicle, map);
    const rocket = { deltaVKmS: flies ? map.deltaVOf(vehicle) : 0, brakesInAir: AIR_BRAKING_PARTS.every((type) => types.has(type)) };
    const home = map.home.iauName ?? map.home.name;
    const star = map.star.name === 'Sun' ? 'Solar' : map.star.iauName ?? map.star.name;
    const toOrbit = map.ascentKmS === null ? [] : [row(`Low orbit around ${home}`, [stopCell('Reach orbit', { legKmS: map.ascentKmS, totalKmS: map.ascentKmS }, rocket.deltaVKmS)])];
    const away = (map.ascentKmS ?? 0) + map.escapeKmS;
    startRows.replaceChildren(...toOrbit);
    rows.replaceChildren(...map.worlds.flatMap((world) => worldRows(world, rocket, 0)), row(`Out of the ${star} System`, [stopCell('Leave', { legKmS: map.escapeKmS, totalKmS: away }, rocket.deltaVKmS)]));

    const reached = everyWorld(map.worlds).filter(({ legs }) => legs && (map.ascentKmS ?? 0) + legs.passKmS <= rocket.deltaVKmS).length;
    const inOrbit = map.ascentKmS !== null && map.ascentKmS <= rocket.deltaVKmS;
    const found = reached ? `${reached} ${reached === 1 ? 'world' : 'worlds'} in reach` : inOrbit ? 'low orbit in reach' : 'nothing in reach';
    openButton.textContent = `Delta-V map: ${found}`;
    summary.textContent = !vehicle ? 'Add parts to see how far they go.' : flies ? `Your rocket has ${Number.isFinite(rocket.deltaVKmS) ? `${rocket.deltaVKmS.toFixed(2)} km/s` : 'unlimited fuel'}: ${found}.` : "This rocket can't lift off, so nothing is in reach.";
  }

  openButton.addEventListener('click', () => setOpen(panel.hidden));
  closeButton.addEventListener('click', () => {
    setOpen(false);
    openButton.focus();
  });

  return {
    show,
    useMap(next) {
      map = next;
    },
    close() {
      const wasOpen = !panel.hidden;
      setOpen(false);
      return wasOpen;
    },
  };
}
