import { createToggleMenu } from './toggle-menu.js';

const STORAGE_KEY = 'sail-the-stars-cheats';
const UNLIMITED_FUEL_STORAGE_KEY = 'sail-the-stars-unlimited-fuel';

export const CHEATS = [
  { key: 'noGravity', name: 'No gravity', icon: 'icon-no-gravity', about: 'Nothing pulls on the rocket or its dropped stages, so they coast in straight lines. Worlds still circle as usual.' },
  { key: 'indestructible', name: 'Indestructible', icon: 'icon-indestructible', about: 'Nothing on the rocket breaks: not from hitting the ground or a dropped stage, nor from reentry heat.' },
  { key: 'noDrag', name: 'No drag', icon: 'icon-no-drag', about: 'Air no longer slows the rocket, its parachute or its dropped stages.' },
  { key: 'noHeat', name: 'No reentry heat', icon: 'icon-no-heat', about: 'Air no longer heats the rocket, however fast it flies through.' },
  { key: 'daylight', name: '24/7 daylight', icon: 'icon-daylight', about: 'Every planet and moon is lit on the side you see, and wherever you land the sun stands overhead.' },
  { key: 'unlimitedFuel', name: 'Unlimited fuel', icon: 'icon-fuel', about: 'Tanks never empty. Stages still drop.' },
  { key: 'warp', name: 'Warp', icon: 'icon-warp', about: 'The Warp button carries the rocket, as it is, to whatever you select. Fuel used and stages dropped stay that way.' },
];

export function recallCheats() {
  const on = Object.fromEntries(CHEATS.map(({ key }) => [key, false]));
  try {
    if (localStorage.getItem(UNLIMITED_FUEL_STORAGE_KEY) === 'on') on.unlimitedFuel = true;
    const kept = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    for (const key of Object.keys(on)) if (typeof kept[key] === 'boolean') on[key] = kept[key];
  } catch {}
  return on;
}

function keepCheats(on) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(on));
    localStorage.removeItem(UNLIMITED_FUEL_STORAGE_KEY);
  } catch {}
}

export function cheatsInForce(chosen, allowed) {
  return Object.defineProperties({}, Object.fromEntries(CHEATS.map(({ key }) => [key, { enumerable: true, get: () => allowed() && chosen[key] }])));
}

export function createCheatsMenu({ openButton, panel, grid, on, changed }) {
  return createToggleMenu({
    openButton,
    panel,
    grid,
    items: CHEATS,
    shown: on,
    changed: (cheatsOn, key) => {
      keepCheats(cheatsOn);
      changed(cheatsOn, key);
    },
  });
}
