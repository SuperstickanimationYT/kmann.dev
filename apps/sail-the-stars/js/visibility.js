const STORAGE_KEY = 'sail-the-stars-visibility';
const ATMOSPHERES_STORAGE_KEY = 'sail-the-stars-atmospheres';

export const VISIBILITY_LAYERS = [
  { key: 'atmospheres', name: 'Atmospheres', icon: 'icon-atmospheres', about: 'Air, haze and clouds. Off shows each world bare; rockets still feel the air.' },
  { key: 'stars', name: 'Stars', icon: 'icon-stars', about: 'Every star, the Sun included, and the Milky Way glow of stars too faint to see one by one. A hidden sun still lights its planets.' },
  { key: 'airyDisks', name: 'Airy disks', icon: 'icon-airy-disks', about: 'Stars, planets and moons too far away to show a disk: the eye sees each one only as a blur of light called an Airy disk. Off hides every one you are not close to.' },
  { key: 'spikes', name: 'Diffraction spikes', icon: 'icon-spikes', about: 'The rays the eye sees around bright stars and planets.' },
  { key: 'nebulae', name: 'Nebulae', icon: 'icon-nebulae', about: 'Glowing clouds of gas.' },
  { key: 'galaxies', name: 'Galaxies', icon: 'icon-galaxies', about: 'Galaxies beyond the Milky Way.' },
  { key: 'planets', name: 'Planets', icon: 'icon-planets', about: 'Planets, dwarf planets and other worlds circling a star.' },
  { key: 'moons', name: 'Moons', icon: 'icon-moons', about: 'Worlds circling a planet.' },
];

const allShown = () => Object.fromEntries(VISIBILITY_LAYERS.map(({ key }) => [key, true]));

export function recallVisibility() {
  const shown = allShown();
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

export function bodyShown(body, shown, kindOfParent) {
  if (!WORLD_KINDS.has(body.kind) || body.hole || body.pulsar) return true;
  const circlesStar = !body.parent || kindOfParent(body.parent) === 'star';
  return circlesStar ? shown.planets : shown.moons;
}

function layerButton({ key, name, icon, about }, shown, toggle) {
  const button = Object.assign(document.createElement('button'), { type: 'button' });
  button.dataset.tipName = name;
  button.setAttribute('aria-pressed', String(shown[key]));
  button.setAttribute('aria-description', about);
  button.innerHTML = `<svg class="fh-icon" aria-hidden="true"><use href="#${icon}"/></svg>`;
  button.append(Object.assign(document.createElement('span'), { textContent: name }));
  button.addEventListener('click', () => {
    toggle(key);
    button.setAttribute('aria-pressed', String(shown[key]));
  });
  return button;
}

export function createVisibilityMenu({ openButton, panel, layers, shown, changed }) {
  function toggle(key) {
    shown[key] = !shown[key];
    keepVisibility(shown);
    changed(shown);
  }
  layers.replaceChildren(...VISIBILITY_LAYERS.map((layer) => layerButton(layer, shown, toggle)));
  function setOpen(open) {
    panel.hidden = !open;
    openButton.setAttribute('aria-expanded', String(open));
  }
  openButton.addEventListener('click', () => setOpen(panel.hidden));
  return { close: () => setOpen(false) };
}
