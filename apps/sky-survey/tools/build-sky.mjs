import { writeFileSync } from 'node:fs';

const MAGNITUDE_LIMIT = 9;
const TARGET_EPOCH = 2000;
const HIPPARCOS_EPOCH = 1991.25;
const BYTES_PER_STAR = 16;
const MISSING_COLOUR = -32768;
const BOUNDARY_STEP_DEGREES = 1;
const STARS_OUTPUT = new URL('../data/stars.bin', import.meta.url);
const SKY_OUTPUT = new URL('../data/sky.json', import.meta.url);

const VIZIER = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv';
const HIPPARCOS = new URLSearchParams({ '-source': 'I/311/hip2', '-out.max': '200000', '-out': 'HIP,RArad,DErad,pmRA,pmDE,Hpmag,B-V', Hpmag: `<${MAGNITUDE_LIMIT}` });
const CROSS_INDEX = new URLSearchParams({ '-source': 'IV/27A/catalog', '-out.max': '100000', '-out': 'HIP,Fl,Bayer,Cst', HIP: '>0' });
const IAU_STAR_NAMES = 'https://exopla.net/star-names/modern-iau-star-names/';
const OPENNGC_RELEASE = 'https://raw.githubusercontent.com/mattiaverga/OpenNGC/v20260501/database_files';
const OPENNGC_FILES = ['NGC.csv', 'addendum.csv'];
const OPENNGC_UNLISTED_TYPES = new Set(['Dup', 'NonEx']);
const STELLARIUM_WESTERN = 'https://raw.githubusercontent.com/Stellarium/stellarium-skycultures/master/western/index.json';

const GREEK = {
  alf: 'α', bet: 'β', gam: 'γ', del: 'δ', eps: 'ε', zet: 'ζ', eta: 'η', the: 'θ', iot: 'ι', kap: 'κ', lam: 'λ', mu: 'μ',
  nu: 'ν', ksi: 'ξ', xi: 'ξ', omi: 'ο', pi: 'π', rho: 'ρ', sig: 'σ', tau: 'τ', ups: 'υ', phi: 'φ', chi: 'χ', psi: 'ψ', ome: 'ω',
};
const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const JULIAN_CENTURY = 36525;
const J2000_JD = 2451545;
const B1875_JD = 2405889.258550475;
const ARCSEC = Math.PI / 180 / 3600;
const DEGREES = Math.PI / 180;

async function fetchText(url, attemptsLeft = 4) {
  const response = await fetch(url);
  if (response.ok) return response.text();
  if (attemptsLeft > 1 && response.status >= 500) return fetchText(url, attemptsLeft - 1);
  throw new Error(`${url}: HTTP ${response.status}`);
}

async function vizierRows(query, attemptsLeft = 4) {
  const tsv = await fetchText(`${VIZIER}?${query}`);
  const lines = tsv.split('\n').filter((line) => line.trim() && !line.startsWith('#'));
  if (lines.length < 4) {
    if (attemptsLeft > 1) return vizierRows(query, attemptsLeft - 1);
    throw new Error(`VizieR sent no rows for ${query}:\n${tsv.slice(0, 2000)}`);
  }
  const header = lines[0].split('\t').map((name) => name.trim());
  return lines.slice(3).map((line) => Object.fromEntries(line.split('\t').map((value, i) => [header[i], value.trim()])));
}

function propagatedPosition({ RArad, DErad, pmRA, pmDE }) {
  const years = TARGET_EPOCH - HIPPARCOS_EPOCH;
  const dec = Number(DErad) + (Number(pmDE) * years) / 3.6e6;
  const ra = Number(RArad) + (Number(pmRA) * years) / 3.6e6 / Math.cos(dec * DEGREES);
  return { ra: (ra + 360) % 360, dec };
}

async function stars() {
  const rows = (await vizierRows(HIPPARCOS)).filter((row) => row.HIP && row.Hpmag);
  rows.sort((a, b) => Number(a.Hpmag) - Number(b.Hpmag));
  const buffer = Buffer.alloc(rows.length * BYTES_PER_STAR);
  rows.forEach((row, i) => {
    const { ra, dec } = propagatedPosition(row);
    const offset = i * BYTES_PER_STAR;
    buffer.writeFloatLE(ra, offset);
    buffer.writeFloatLE(dec, offset + 4);
    buffer.writeInt16LE(Math.round(Number(row.Hpmag) * 1000), offset + 8);
    buffer.writeInt16LE(row['B-V'] === '' ? MISSING_COLOUR : Math.round(Number(row['B-V']) * 1000), offset + 10);
    buffer.writeUInt32LE(Number(row.HIP), offset + 12);
  });
  return { buffer, count: rows.length };
}

function bayerLetter(code) {
  const match = code.match(/^([A-Za-z]+)\.?(\d*)$/);
  if (!match) return code;
  const index = match[2] ? [...String(Number(match[2]))].map((digit) => SUPERSCRIPT[digit]).join('') : '';
  return (GREEK[match[1]] ?? match[1]) + index;
}

async function designations() {
  const result = {};
  for (const row of await vizierRows(CROSS_INDEX)) {
    if (!row.HIP || !row.Cst) continue;
    const letter = row.Bayer ? bayerLetter(row.Bayer) : row.Fl;
    if (letter) result[Number(row.HIP)] ??= `${letter} ${row.Cst}`;
  }
  return result;
}

function tableCells(row) {
  return [...row.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(([, cell]) =>
    cell.replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(code)).replace(/&amp;/g, '&').trim(),
  );
}

async function properNames() {
  const rows = [...(await fetchText(IAU_STAR_NAMES)).matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(([, row]) => tableCells(row));
  const header = rows[0];
  const nameColumn = header.indexOf('proper names');
  const hipColumn = header.indexOf('HIP');
  if (nameColumn < 0 || hipColumn < 0) throw new Error(`IAU star name table changed its columns: ${header.join(', ')}`);
  const result = {};
  for (const cells of rows.slice(1)) {
    const hip = Number(cells[hipColumn]);
    if (Number.isInteger(hip) && hip > 0) result[hip] ??= cells[nameColumn];
  }
  return result;
}

function precessionMatrix(fromJd, toJd) {
  const T = (fromJd - J2000_JD) / JULIAN_CENTURY;
  const t = (toJd - fromJd) / JULIAN_CENTURY;
  const zeta = ((2306.2181 + 1.39656 * T - 0.000139 * T * T) * t + (0.30188 - 0.000344 * T) * t * t + 0.017998 * t ** 3) * ARCSEC;
  const z = ((2306.2181 + 1.39656 * T - 0.000139 * T * T) * t + (1.09468 + 0.000066 * T) * t * t + 0.018203 * t ** 3) * ARCSEC;
  const theta = ((2004.3109 - 0.8533 * T - 0.000217 * T * T) * t - (0.42665 + 0.000217 * T) * t * t - 0.041833 * t ** 3) * ARCSEC;
  const [cz, sz, ct, st, cx, sx] = [Math.cos(z), Math.sin(z), Math.cos(theta), Math.sin(theta), Math.cos(zeta), Math.sin(zeta)];
  return [
    [cz * ct * cx - sz * sx, -cz * ct * sx - sz * cx, -cz * st],
    [sz * ct * cx + cz * sx, -sz * ct * sx + cz * cx, -sz * st],
    [st * cx, -st * sx, ct],
  ];
}

const B1875_TO_J2000 = precessionMatrix(B1875_JD, J2000_JD);

function precessed([raDeg, decDeg]) {
  const [ra, dec] = [raDeg * DEGREES, decDeg * DEGREES];
  const v = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
  const [x, y, z] = B1875_TO_J2000.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
  return [Number((((Math.atan2(y, x) / DEGREES) + 360) % 360).toFixed(4)), Number((Math.asin(z) / DEGREES).toFixed(4))];
}

function sexagesimal(text, scale) {
  const sign = text.startsWith('-') ? -1 : 1;
  const [a, b, c] = text.replace(/^[+-]/, '').split(':').map(Number);
  return sign * (a + b / 60 + c / 3600) * scale;
}

function boundarySegment(edge) {
  const [, , ra1, dec1, ra2, dec2] = edge.split(/\s+/);
  const start = [sexagesimal(ra1, 15), sexagesimal(dec1, 1)];
  const end = [sexagesimal(ra2, 15), sexagesimal(dec2, 1)];
  const raSpan = ((end[0] - start[0] + 540) % 360) - 180;
  const decSpan = end[1] - start[1];
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(raSpan), Math.abs(decSpan)) / BOUNDARY_STEP_DEGREES));
  const points = [];
  for (let i = 0; i <= steps; i++) points.push(precessed([start[0] + (raSpan * i) / steps, start[1] + (decSpan * i) / steps]));
  return points.flat();
}

async function constellations() {
  const culture = JSON.parse(await fetchText(STELLARIUM_WESTERN));
  if (culture.edges_epoch !== 'B1875') throw new Error(`Stellarium boundaries moved to epoch ${culture.edges_epoch}`);
  return {
    figures: culture.constellations.map((constellation) => ({
      abbreviation: constellation.iau,
      name: constellation.common_name.native,
      english: constellation.common_name.english,
      lines: constellation.lines.map((line) => line.filter(Number.isInteger)).filter((line) => line.length > 1),
    })),
    boundaries: culture.edges.map(boundarySegment),
  };
}

function spacedDesignation(name) {
  const [, prefix, number] = name.match(/^([A-Za-z]+)0*(\d.*)$/);
  return `${prefix} ${number}`;
}

async function deepSkyObjects() {
  const objects = [];
  for (const file of OPENNGC_FILES) {
    const [header, ...lines] = (await fetchText(`${OPENNGC_RELEASE}/${file}`)).trim().split('\n');
    const columns = header.split(';');
    for (const line of lines) {
      const row = Object.fromEntries(line.split(';').map((value, i) => [columns[i], value.trim()]));
      if (OPENNGC_UNLISTED_TYPES.has(row.Type) || !(row.M || row['Common names']) || !row.RA) continue;
      objects.push({
        designation: spacedDesignation(row.Name),
        messier: row.M ? Number(row.M) : null,
        names: row['Common names'] ? row['Common names'].split(',').map((name) => name.trim()) : [],
        ra: Number(sexagesimal(row.RA, 15).toFixed(4)),
        dec: Number(sexagesimal(row.Dec, 1).toFixed(4)),
        sizeArcmin: Number(row.MajAx) || 0,
      });
    }
  }
  return objects.sort((a, b) => (a.messier ?? 1e9) - (b.messier ?? 1e9));
}

const [{ buffer, count }, bayer, names, { figures, boundaries }, deepSky] = await Promise.all([stars(), designations(), properNames(), constellations(), deepSkyObjects()]);
writeFileSync(STARS_OUTPUT, buffer);
writeFileSync(SKY_OUTPUT, JSON.stringify({ epoch: TARGET_EPOCH, magnitudeLimit: MAGNITUDE_LIMIT, names, bayer, figures, boundaries, deepSky }));
console.log(`${count} stars, ${Object.keys(names).length} proper names, ${Object.keys(bayer).length} designations, ${figures.length} figures, ${boundaries.length} boundary edges, ${deepSky.length} deep-sky objects`);
