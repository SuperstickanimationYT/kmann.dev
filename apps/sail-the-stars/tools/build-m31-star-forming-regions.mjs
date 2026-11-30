import { writeFileSync } from 'node:fs';

const VIZIER = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv';
const KANG_2009_REGIONS = new URLSearchParams({ '-source': 'J/ApJ/703/614/table2', '-out.max': '2000', '-out': 'RAJ2000,DEJ2000,NUVmag,E(B-V),Area' });
const OUTPUT = new URL('../js/m31-star-forming-regions.js', import.meta.url);
const EXPECTED_REGIONS = 894;

const response = await fetch(`${VIZIER}?${KANG_2009_REGIONS}`);
const rows = (await response.text())
  .split('\n')
  .filter((line) => line && !line.startsWith('#'))
  .slice(3)
  .map((line) => line.split('\t').map((cell) => cell.trim()))
  .filter((cells) => cells.length === 5 && cells.every((cell) => cell !== ''))
  .map(([ra, dec, nuv, reddening, area]) => [Number(Number(ra).toFixed(5)), Number(Number(dec).toFixed(5)), Number(nuv), Number(reddening), Number(area)]);
if (rows.length !== EXPECTED_REGIONS) throw new Error(`VizieR returned ${rows.length} regions, expected ${EXPECTED_REGIONS}`);

writeFileSync(OUTPUT, `export const M31_STAR_FORMING_REGIONS = ${JSON.stringify(rows)};\n`);
console.log(`${rows.length} star-forming regions written`);
