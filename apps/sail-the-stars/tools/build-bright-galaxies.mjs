import { writeFileSync } from 'node:fs';

const VIZIER = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv';
const OUTPUT = new URL('../js/bright-galaxy-catalogue.js', import.meta.url);
const RC3_SEARCH_ARCMIN = 1.5;

const HECATE_COLUMNS = ['RAJ2000', 'DEJ2000', 'MajAxis', 'MinAxis', 'PA', 't', 'i', 'D', 'Btmag', 'AG', 'AI'];
const STAR_FORMATION_COLUMNS = ['logSFRh', 'logSFRTIR', 'logSFRFIR', 'logSFR22um', 'logSFR60um', 'logSFR12um'];

const GEOMETRY_FROM_LITERATURE = {
  NGC4594: { positionAngle: 90, inclination: 84, source: 'Krause et al. 2006' },
  IC0342: { positionAngle: 37, inclination: 31, source: 'Hirota et al. 2014' },
  NGC6946: { positionAngle: 62, inclination: 38, source: 'Boomsma et al. 2008' },
};

const LEDA_NAMES = [
  'NGC0221', 'NGC0598', 'NGC4472', 'NGC5194', 'NGC5195', 'NGC4579', 'NGC4621', 'NGC4649', 'NGC4303', 'NGC5055',
  'NGC4826', 'NGC3623', 'NGC3627', 'NGC0628', 'NGC1068', 'NGC3031', 'NGC3034', 'NGC5236', 'NGC4374', 'NGC4382',
  'NGC4406', 'NGC4486', 'NGC4501', 'NGC4552', 'NGC4569', 'NGC4548', 'NGC4736', 'NGC3351', 'NGC3368', 'NGC4192',
  'NGC4254', 'NGC4321', 'NGC5457', 'NGC5866', 'NGC4594', 'NGC3379', 'NGC4258', 'NGC3556', 'NGC3992', 'NGC0205',
  'NGC4236', 'IC0342', 'NGC2403', 'NGC6946', 'NGC0147', 'NGC0185', 'NGC4449', 'NGC0891', 'NGC1275', 'NGC4244',
  'NGC5005', 'NGC7331', 'NGC4631', 'NGC4884', 'NGC4559', 'NGC4565', 'NGC3626', 'NGC7814', 'NGC7479', 'NGC5248',
  'NGC2775', 'IC1613', 'NGC4697', 'NGC3115', 'NGC6822', 'NGC4038', 'NGC4039', 'NGC0247', 'NGC0253', 'NGC1097',
  'NGC0300', 'NGC0055', 'NGC5128', 'NGC4945', 'NGC6744',
];

const spacedName = (ledaName) => ledaName.replace(/^(NGC|IC)0*(\d+)$/, '$1 $2');

const ATTEMPTS = 4;

async function fetchPatiently(url, attempt = 1) {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`VizieR answered ${response.status}`);
    return response;
  } catch (error) {
    if (attempt >= ATTEMPTS) throw error;
    return fetchPatiently(url, attempt + 1);
  }
}

async function vizier(parameters) {
  const response = await fetchPatiently(`${VIZIER}?${new URLSearchParams(parameters)}`);
  const lines = (await response.text()).split('\n').filter((line) => line.trim() && !line.startsWith('#'));
  if (!lines.length) return [];
  const [header, , , ...rows] = lines;
  const names = header.split('\t').map((name) => name.trim());
  return rows.map((row) => Object.fromEntries(row.split('\t').map((cell, i) => [names[i], cell.trim()])));
}

const numberOrNull = (text) => (text === '' || text === undefined ? null : Number(text));
const byName = (rows) => new Map(rows.map((row) => [row.Name, row]));

const s4gTypes = byName(await vizier({ '-source': 'J/ApJS/217/32/cvrhs', '-out': 'Name,P2T,AC', '-out.max': '5000' }));
const s4gOuterDisks = byName(await vizier({ '-source': 'J/ApJS/219/4/galaxies', '-out': 'Name,PA,Ell', '-out.max': '5000' }));

function geometry(ledaName, hecate) {
  const measured = GEOMETRY_FROM_LITERATURE[ledaName];
  if (measured) return measured;
  const inclination = numberOrNull(hecate.i);
  if (hecate.MajAxis !== hecate.MinAxis) return { positionAngle: numberOrNull(hecate.PA), inclination, source: 'HyperLEDA' };
  const outer = s4gOuterDisks.get(ledaName);
  if (!outer?.PA) return { positionAngle: null, inclination, source: null };
  return { positionAngle: Number(outer.PA), inclination, source: 'S4G outer isophote' };
}

const galaxies = [];
for (const ledaName of LEDA_NAMES) {
  const [hecate] = await vizier({ '-source': 'J/MNRAS/506/1896/hecate', '-out': [...HECATE_COLUMNS, ...STAR_FORMATION_COLUMNS].join(','), HyperLEDA: ledaName });
  if (!hecate) throw new Error(`HECATE has no ${ledaName}`);
  const [rc3] = await vizier({
    '-source': 'VII/155/rc3', '-out': 'type', '-out.add': '_r', '-sort': '_r',
    '-c': `${hecate.RAJ2000} ${hecate.DEJ2000}`, '-c.rm': String(RC3_SEARCH_ARCMIN),
  });
  const survey = s4gTypes.get(spacedName(ledaName));
  const starFormation = STAR_FORMATION_COLUMNS.map((column) => numberOrNull(hecate[column])).find((value) => value !== null) ?? null;
  const { positionAngle, inclination, source } = geometry(ledaName, hecate);
  galaxies.push({
    leda: ledaName,
    ra: Number(hecate.RAJ2000),
    dec: Number(hecate.DEJ2000),
    majorArcmin: numberOrNull(hecate.MajAxis),
    minorArcmin: numberOrNull(hecate.MinAxis),
    positionAngle,
    inclination,
    geometrySource: source,
    hubbleStage: numberOrNull(hecate.t),
    mpc: numberOrNull(hecate.D),
    blue: numberOrNull(hecate.Btmag),
    blueExtinction: numberOrNull(hecate.AG),
    blueInternalExtinction: numberOrNull(hecate.AI),
    logSolarMassesPerYear: starFormation,
    type: survey?.P2T || rc3?.type || null,
    armClass: survey?.AC || null,
  });
  console.log(ledaName, survey?.P2T || rc3?.type || '?', survey?.AC ?? '', source, starFormation);
}

writeFileSync(OUTPUT, `export const BRIGHT_GALAXY_CATALOGUE = ${JSON.stringify(galaxies)};\n`);
console.log(`${galaxies.length} galaxies written`);
