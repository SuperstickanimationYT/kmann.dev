import { loadCatalog } from './catalog.js';
import { attachControls } from './controls.js';
import { drawLabels, starNear } from './labels.js';
import { createRenderer } from './renderer.js';
import { buildSearchIndex, findTarget } from './search.js';
import { SURVEY_CLOSE_UPS, wholeSkyLayers } from './survey.js';
import { DEGREES, angleBetween, clampedDec, clampedField, fromRaDec, slerp, toRaDec, unproject } from './sphere.js';

const ORION = { ra: 83.8 * DEGREES, dec: -1 * DEGREES, field: 70 * DEGREES };
const FLIGHT_MS = 1100;
const HASH_DELAY_MS = 300;

const skyCanvas = document.querySelector('[data-sky]');
const labelCanvas = document.querySelector('[data-labels]');
const form = document.querySelector('[data-controls]');
const status = document.querySelector('[data-status]');
const readout = { centre: document.querySelector('[data-centre]'), cursor: document.querySelector('[data-cursor]'), star: document.querySelector('[data-star]'), tiles: document.querySelector('[data-tiles]') };

function sexagesimal(value, unitMarks, signed) {
  const sign = value < 0 ? '−' : signed ? '+' : '';
  let rest = Math.abs(value);
  const whole = Math.floor(rest);
  rest = (rest - whole) * 60;
  const minutes = Math.floor(rest);
  const seconds = Math.floor((rest - minutes) * 60);
  return `${sign}${String(whole).padStart(2, '0')}${unitMarks[0]} ${String(minutes).padStart(2, '0')}${unitMarks[1]} ${String(seconds).padStart(2, '0')}${unitMarks[2]}`;
}

function formatSky({ ra, dec }) {
  return `${sexagesimal(ra / DEGREES / 15, 'hms', false)}  ${sexagesimal(dec / DEGREES, '°′″', true)}`;
}

function formatField(field) {
  const degrees = field / DEGREES;
  return degrees >= 2 ? `${degrees.toFixed(degrees < 10 ? 1 : 0)}°` : `${(degrees * 60).toFixed(degrees * 60 < 10 ? 1 : 0)}′`;
}

function viewFromHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const [ra, dec, field] = ['ra', 'dec', 'field'].map((key) => Number(params.get(key)));
  if (![ra, dec, field].every(Number.isFinite) || !params.has('ra')) return ORION;
  return { ra: (ra * DEGREES) % (2 * Math.PI), dec: clampedDec(dec * DEGREES), field: clampedField(field * DEGREES) };
}

const OUTPUT_FORMATS = {
  depth: (value) => `mag ${Number(value).toFixed(1)} at 60°`,
  starBrightness: (value) => `${value}%`,
  photoOpacity: (value) => `${value}%`,
  surveyOpacity: (value) => `${value}%`,
};

function photoLayerOf(photo) {
  return photo.layer ?? 'photos';
}

function layerSettings(photos) {
  const data = new FormData(form);
  for (const list of form.querySelectorAll('[data-photo-list]')) list.hidden = !data.has(list.dataset.photoList);
  for (const output of form.querySelectorAll('output[data-for]')) output.textContent = OUTPUT_FORMATS[output.dataset.for](data.get(output.dataset.for));
  return {
    photoNames: data.has('photoNames'),
    planets: data.has('planets'),
    stars: data.has('stars'),
    starNames: data.has('starNames'),
    figures: data.has('figures'),
    constellationNames: data.has('constellationNames'),
    boundaries: data.has('boundaries'),
    grid: data.has('grid'),
    depth: Number(data.get('depth')),
    starBrightness: Number(data.get('starBrightness')) / 100,
    photoOpacity: Number(data.get('photoOpacity')) / 100,
    surveys: [...wholeSkyLayers(data.get('survey')), ...Object.keys(SURVEY_CLOSE_UPS).filter((id) => data.has(`closeUp-${id}`)).map((id) => SURVEY_CLOSE_UPS[id])],
    releaseMissions: new Set(['Hubble', 'Webb', 'ESO'].filter((mission) => data.has(`release-${mission}`))),
    surveyOpacity: Number(data.get('surveyOpacity')) / 100,
    shownPhotos: new Set(photos.filter((photo) => data.has(photoLayerOf(photo)) && data.has(`photo-${photo.id}`)).map((photo) => photo.id)),
  };
}

function photoSummary(entry) {
  const [ra, dec] = entry.centre.map((degrees) => degrees * DEGREES);
  const planets = (entry.planets ?? []).map((planet) => ({
    label: entry.date ? `${planet.name} · ${entry.date}` : planet.name,
    name: planet.name,
    position: fromRaDec(planet.position[0] * DEGREES, planet.position[1] * DEGREES),
  }));
  return { ...entry, planets, centre: fromRaDec(ra, dec), field: Math.min(2.3 * entry.radiusDegrees, 170) * DEGREES };
}

function listPhotos(photos, onGo) {
  document.querySelector('[data-no-photos]').hidden = photos.length > 0;
  for (const photo of photos) {
    const row = document.createElement('div');
    row.className = 'sv-photo';
    const toggle = document.createElement('label');
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', name: `photo-${photo.id}`, checked: true });
    toggle.append(box, ` ${photo.title}`, Object.assign(document.createElement('small'), { textContent: photo.date ?? '' }));
    const go = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Go' });
    go.addEventListener('click', () => onGo(photo));
    row.append(toggle, go);
    document.querySelector(`[data-photo-list="${photoLayerOf(photo)}"]`).append(row);
  }
}

function listReleases(releases, onGo) {
  const list = document.querySelector('[data-release-list]');
  for (const release of releases) {
    const row = document.createElement('div');
    row.className = 'sv-photo sv-release';
    const about = document.createElement('div');
    const link = Object.assign(document.createElement('a'), { href: release.link, textContent: release.title, target: '_blank', rel: 'noopener' });
    about.append(link, Object.assign(document.createElement('small'), { textContent: ` ${release.mission} · ${release.credit}` }));
    const go = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Go' });
    go.addEventListener('click', () => onGo(release));
    row.append(about, go);
    list.append(row);
  }
}

async function start() {
  status.textContent = 'Loading the star catalogue…';
  status.hidden = false;
  const [catalog, entries, releases] = await Promise.all([loadCatalog(), fetch('data/photos.json').then((response) => response.json()), fetch('data/releases.json').then((response) => response.json())]);
  const renderer = createRenderer(skyCanvas, catalog, requestRender);
  const photos = entries.map(photoSummary);
  const index = buildSearchIndex(catalog, photos);

  listPhotos(photos, (photo) => flyTo(photo.centre, photo.field));
  renderer.setReleases(releases);
  listReleases(releases, (release) => flyTo(fromRaDec(release.centre[0] * DEGREES, release.centre[1] * DEGREES), 2.3 * release.radiusDegrees * DEGREES));
  let view = viewFromHash();
  let layers = layerSettings(photos);
  let highlight = null;
  let flight = null;
  let frameQueued = false;
  let hashTimer = 0;

  function render() {
    frameQueued = false;
    renderer.draw(view, layers);
    drawLabels(labelCanvas, view, layers, catalog, photos, highlight);
    readout.centre.textContent = `${formatSky(view)}  ·  ${formatField(view.field)} wide`;
    const loading = renderer.tilesLoading();
    readout.tiles.textContent = loading ? `Fetching ${loading} telescope tile${loading === 1 ? '' : 's'}…` : '';
  }

  function requestRender() {
    if (!frameQueued) {
      frameQueued = true;
      requestAnimationFrame(render);
    }
  }

  function setView(next) {
    view = next;
    requestRender();
    clearTimeout(hashTimer);
    hashTimer = setTimeout(() => {
      const params = new URLSearchParams({ ra: (view.ra / DEGREES).toFixed(4), dec: (view.dec / DEGREES).toFixed(4), field: (view.field / DEGREES).toFixed(4) });
      history.replaceState(null, '', `#${params}`);
    }, HASH_DELAY_MS);
  }

  function flyTo(position, field) {
    const from = { centre: fromRaDec(view.ra, view.dec), field: view.field };
    const to = { centre: position, field: field ?? view.field };
    const travel = angleBetween(from.centre, to.centre);
    const outward = Math.max(1, Math.min(travel * 1.2, 120 * DEGREES) / Math.max(from.field, to.field));
    const started = performance.now();
    const step = (now) => {
      if (flight !== step) return;
      const t = Math.min(1, (now - started) / FLIGHT_MS);
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      const { ra, dec } = toRaDec(slerp(from.centre, to.centre, eased));
      const field = Math.exp(Math.log(from.field) + (Math.log(to.field) - Math.log(from.field)) * eased) * outward ** Math.sin(Math.PI * eased);
      setView({ ra, dec: clampedDec(dec), field: clampedField(field) });
      if (t < 1) requestAnimationFrame(step);
    };
    flight = step;
    requestAnimationFrame(step);
  }

  function describeStar(i) {
    const hip = catalog.stars.hips[i];
    const parts = [catalog.nameOf(hip), catalog.designationOf(hip), `HIP ${hip}`, `mag ${catalog.stars.magnitudes[i].toFixed(2)}`].filter(Boolean);
    return parts.join(' · ');
  }

  attachControls(labelCanvas, {
    getView: () => view,
    setView,
    onGesture: (active) => {
      if (active) flight = null;
      labelCanvas.classList.toggle('sv-grabbing', active);
    },
    onHover: (px, py) => {
      if (px === null) {
        readout.cursor.textContent = '';
        readout.star.textContent = '';
        return;
      }
      const width = labelCanvas.clientWidth;
      const height = labelCanvas.clientHeight;
      readout.cursor.textContent = `Pointer ${formatSky(toRaDec(unproject(view, width, height, px, py)))}`;
      const star = layers.stars ? starNear(catalog, view, width, height, layers, px, py) : null;
      readout.star.textContent = star === null ? '' : describeStar(star);
    },
    onClick: (px, py) => {
      const star = layers.stars ? starNear(catalog, view, labelCanvas.clientWidth, labelCanvas.clientHeight, layers, px, py) : null;
      highlight = star === null ? null : { position: catalog.stars.positions.slice(star * 3, star * 3 + 3) };
      readout.star.textContent = star === null ? '' : describeStar(star);
      requestRender();
    },
  });

  form.addEventListener('input', () => {
    layers = layerSettings(photos);
    requestRender();
  });
  window.addEventListener('resize', requestRender);
  window.addEventListener('hashchange', () => setView(viewFromHash()));

  const searchForm = document.querySelector('[data-search]');
  const searchBox = searchForm.elements.query;
  document.querySelector('#sv-suggestions').append(...index.suggestions.map((value) => Object.assign(document.createElement('option'), { value })));
  searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const target = findTarget(index, searchBox.value);
    searchBox.setCustomValidity(target ? '' : 'Nothing by that name. Try a star, a constellation, HIP 27989 or 05h35m −05°23′.');
    searchBox.reportValidity();
    if (!target) return;
    highlight = target.hip ? { position: target.position } : null;
    flyTo(target.position, target.field);
  });
  searchBox.addEventListener('input', () => searchBox.setCustomValidity(''));

  status.hidden = true;
  render();
  await Promise.all(entries.map((entry) => renderer.addPhoto(entry).then(requestRender)));
}

start().catch((error) => {
  status.textContent = error.message;
  status.hidden = false;
  throw error;
});
