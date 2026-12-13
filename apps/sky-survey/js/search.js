import { DEGREES, fromRaDec } from './sphere.js';

const GREEK_NAMES = {
  α: ['alpha', 'alf'], β: ['beta', 'bet'], γ: ['gamma', 'gam'], δ: ['delta', 'del'], ε: ['epsilon', 'eps'], ζ: ['zeta', 'zet'],
  η: ['eta'], θ: ['theta', 'the'], ι: ['iota', 'iot'], κ: ['kappa', 'kap'], λ: ['lambda', 'lam'], μ: ['mu'], ν: ['nu'],
  ξ: ['xi', 'ksi'], ο: ['omicron', 'omi'], π: ['pi'], ρ: ['rho'], σ: ['sigma', 'sig'], τ: ['tau'], υ: ['upsilon', 'ups'],
  φ: ['phi'], χ: ['chi'], ψ: ['psi'], ω: ['omega', 'ome'],
};
const SUPERSCRIPT_DIGITS = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };
const STAR_FIELD = 12 * DEGREES;
const SMALLEST_OBJECT_FIELD = 2 * DEGREES;
const PLANET_FIELD = 12 * DEGREES;
const ARCMIN = DEGREES / 60;
const NUMBER = /[+\-−]?\d+(?:\.\d+)?/g;

function simplified(text) {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[⁰-⁹¹²³]/g, (digit) => SUPERSCRIPT_DIGITS[digit])
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function designationSpellings(designation) {
  const plain = simplified(designation);
  const letter = designation[0];
  if (!GREEK_NAMES[letter]) return [plain];
  const rest = simplified(designation.slice(1));
  const separator = /^\d/.test(rest) ? '' : ' ';
  return [plain, ...GREEK_NAMES[letter].map((name) => `${name}${separator}${rest}`)];
}

export function deepSkyLabel(object) {
  const name = [...object.names].sort((a, b) => a.length - b.length)[0];
  const messier = object.messier && `M${object.messier}`;
  if (name) return messier ? `${name} (${messier})` : name;
  return messier ?? object.designation;
}

function deepSkySpellings(object) {
  const keys = [deepSkyLabel(object), ...object.names, object.designation, object.designation.replace(' ', '')];
  if (object.messier) keys.push(`M${object.messier}`, `M ${object.messier}`, `Messier ${object.messier}`);
  return keys;
}

export function buildSearchIndex(catalog, photos) {
  const entries = new Map();
  const add = (key, entry) => entries.has(simplified(key)) || entries.set(simplified(key), entry);
  for (const photo of photos) add(photo.title, { label: photo.title, position: photo.centre, field: photo.field });
  for (const planet of photos.flatMap((photo) => photo.planets)) add(planet.name, { label: planet.label, position: planet.position, field: PLANET_FIELD });
  for (const hip of catalog.namedHips) {
    add(catalog.nameOf(hip), { label: catalog.nameOf(hip), position: catalog.positionOf(hip), field: STAR_FIELD, hip });
  }
  for (const constellation of catalog.constellations) {
    const entry = { label: constellation.name, position: constellation.centre, field: Math.min(constellation.radius * 2.6, 140 * DEGREES) };
    for (const key of [constellation.name, constellation.english, constellation.abbreviation]) add(key, entry);
  }
  for (const object of catalog.deepSky) {
    const entry = { label: deepSkyLabel(object), position: object.position, field: Math.max(SMALLEST_OBJECT_FIELD, object.sizeArcmin * 3 * ARCMIN) };
    for (const key of deepSkySpellings(object)) add(key, entry);
  }
  for (const hip of catalog.designatedHips) {
    const designation = catalog.designationOf(hip);
    for (const key of designationSpellings(designation)) add(key, { label: designation, position: catalog.positionOf(hip), field: STAR_FIELD, hip });
  }
  const suggestions = [
    ...new Set([
      ...photos.map((p) => p.title),
      ...catalog.deepSky.map(deepSkyLabel),
      ...catalog.namedHips.map(catalog.nameOf),
      ...catalog.constellations.map((c) => c.name),
    ]),
  ];
  return { entries, suggestions, catalog };
}

function coordinates(text) {
  const numbers = (text.match(NUMBER) ?? []).map((n) => n.replace('−', '-'));
  const values = numbers.map(Number);
  const decSign = (token) => (token.startsWith('-') ? -1 : 1);
  const inHours = /[h:]|\d\s+\d/.test(text) && numbers.length > 2;
  if (numbers.length === 2) {
    const ra = /h/i.test(text) ? values[0] * 15 : values[0];
    return { ra, dec: values[1] };
  }
  if (numbers.length === 4 && inHours) {
    return { ra: (values[0] + values[1] / 60) * 15, dec: decSign(numbers[2]) * (Math.abs(values[2]) + values[3] / 60) };
  }
  if (numbers.length === 6) {
    return {
      ra: (values[0] + values[1] / 60 + values[2] / 3600) * 15,
      dec: decSign(numbers[3]) * (Math.abs(values[3]) + values[4] / 60 + values[5] / 3600),
    };
  }
  return null;
}

export function findTarget(index, query) {
  const key = simplified(query);
  if (!key) return null;
  const hip = key.match(/^hip ?(\d+)$/);
  if (hip) {
    const position = index.catalog.positionOf(Number(hip[1]));
    return position && { label: `HIP ${hip[1]}`, position, field: STAR_FIELD, hip: Number(hip[1]) };
  }
  if (index.entries.has(key)) return index.entries.get(key);
  const sky = coordinates(query);
  if (sky && sky.ra >= 0 && sky.ra < 360 && Math.abs(sky.dec) <= 90) {
    return { label: query.trim(), position: fromRaDec(sky.ra * DEGREES, sky.dec * DEGREES), field: null };
  }
  const partial = [...index.entries.keys()].find((name) => name.startsWith(key));
  return partial ? index.entries.get(partial) : null;
}
