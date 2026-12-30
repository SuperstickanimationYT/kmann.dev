import { createToggleMenu } from './toggle-menu.js';

const STORAGE_KEY = 'sail-the-stars-visibility';
const ATMOSPHERES_STORAGE_KEY = 'sail-the-stars-atmospheres';

export const VISIBILITY_LAYERS = [
  { key: 'atmospheres', name: 'Atmospheres', icon: 'icon-atmospheres', about: 'Air, haze, clouds and auroras. Off shows each world bare; rockets still feel the air.' },
  { key: 'lightning', name: 'Lightning', icon: 'icon-lightning', about: 'Flashes and thunder from thunderstorms on Earth. Off at first if your device asks for less motion.', flashes: true },
  { key: 'stars', name: 'Stars', icon: 'icon-stars', about: 'Every star, the Sun included, and the Milky Way glow of stars too faint to see one by one. A hidden sun still lights its planets.' },
  { key: 'airyDisks', name: 'Airy disks', icon: 'icon-airy-disks', about: 'Stars, planets and moons too far away to show a disk: the eye sees each one only as a blur of light called an Airy disk. Off hides every one you are not close to.' },
  { key: 'spikes', name: 'Diffraction spikes', icon: 'icon-spikes', about: 'The rays the eye sees around bright stars and planets.' },
  { key: 'nebulae', name: 'Nebulae', icon: 'icon-nebulae', about: 'Glowing clouds of gas.' },
  { key: 'galaxies', name: 'Galaxies', icon: 'icon-galaxies', about: 'The Milky Way\'s glow and every galaxy beyond it. Stars and nebulae stay.' },
  { key: 'planets', name: 'Planets', icon: 'icon-planets', about: 'Planets, dwarf planets and other worlds circling a star.' },
  { key: 'moons', name: 'Moons', icon: 'icon-moons', about: 'Worlds circling a planet.' },
  { key: 'orbits', name: 'Orbits', icon: 'icon-orbits', about: 'The paths of planets and moons, and where spacecraft are. A rocket\'s whole-orbit view always shows those of the planets and larger moons.', hiddenAtFirst: true },
];

const prefersStillness = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const shownAtFirst = () => Object.fromEntries(VISIBILITY_LAYERS.map(({ key, hiddenAtFirst, flashes }) => [key, !hiddenAtFirst && !(flashes && prefersStillness())]));

export function recallVisibility() {
  const shown = shownAtFirst();
  try {
    if (localStorage.getItem(ATMOSPHERES_STORAGE_KEY) === 'off') shown.atmospheres = false;
    const kept = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    for (const key of Object.keys(shown)) if (typeof kept[key] === 'boolean') shown[key] = kept[key];
  } catch {}
  return shown;
}

export function keepVisibility(shown) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(shown));
    localStorage.removeItem(ATMOSPHERES_STORAGE_KEY);
  } catch {}
}

const WORLD_KINDS = new Set(['rocky', 'giant', 'clouded', 'hazy', 'ocean']);

const SMALLEST_ROUND_MOON_KM = 198;

const circlesStar = (body, kindOfParent) => !body.parent || kindOfParent(body.parent) === 'star';

export function bodyShown(body, shown, kindOfParent) {
  if (!WORLD_KINDS.has(body.kind) || body.hole || body.pulsar) return true;
  return circlesStar(body, kindOfParent) ? shown.planets : shown.moons;
}

export const isMajorWorld = (body, kindOfParent) => (circlesStar(body, kindOfParent) ? !body.dwarf : body.radiusKm >= SMALLEST_ROUND_MOON_KM);

export function createVisibilityMenu({ openButton, panel, layers, shown, changed }) {
  return createToggleMenu({
    openButton,
    panel,
    grid: layers,
    items: VISIBILITY_LAYERS,
    shown,
    changed: (layersShown, key) => {
      keepVisibility(layersShown);
      changed(layersShown, key);
    },
  });
}
