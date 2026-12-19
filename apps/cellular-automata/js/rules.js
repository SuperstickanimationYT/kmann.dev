export const LINE_PRESETS = [
  { rule: 30, name: 'Rule 30 (chaos)' },
  { rule: 54, name: 'Rule 54 (particles)' },
  { rule: 90, name: 'Rule 90 (Sierpinski triangle)' },
  { rule: 110, name: 'Rule 110 (Turing complete)' },
  { rule: 184, name: 'Rule 184 (traffic)' },
];

export const PLANE_PRESETS = [
  { rule: 'B3/S23', name: "Conway's Life" },
  { rule: 'B36/S23', name: 'HighLife' },
  { rule: 'B3678/S34678', name: 'Day & Night' },
  { rule: 'B2/S', name: 'Seeds' },
  { rule: 'B3/S012345678', name: 'Life without Death' },
  { rule: 'B1357/S1357', name: 'Replicator' },
  { rule: 'B35678/S5678', name: 'Diamoeba' },
  { rule: 'B36/S125', name: '2x2' },
  { rule: 'B368/S245', name: 'Morley' },
  { rule: 'B3/S45678', name: 'Coral' },
];

export function parseLineRule(text) {
  const match = String(text).trim().match(/^(?:rule\s*)?(\d{1,3})$/i);
  if (!match) return null;
  const number = Number(match[1]);
  return number <= 255 ? number : null;
}

export function lineRuleTable(rule) {
  return Uint8Array.from({ length: 8 }, (_, index) => (rule >> index) & 1);
}

export function parsePlaneRule(text) {
  const match = String(text).replace(/\s+/g, '').match(/^B([0-8]*)\/S([0-8]*)$/i);
  if (!match) return null;
  const birth = new Uint8Array(9);
  const survive = new Uint8Array(9);
  for (const digit of match[1]) birth[digit] = 1;
  for (const digit of match[2]) survive[digit] = 1;
  return { birth, survive };
}

export function formatPlaneRule({ birth, survive }) {
  const digits = (table) => [...table.keys()].filter((count) => table[count]).join('');
  return `B${digits(birth)}/S${digits(survive)}`;
}

export function planeRuleTable({ birth, survive }) {
  const table = new Uint8Array(18);
  for (let count = 0; count < 9; count += 1) {
    table[count] = birth[count];
    table[9 + count] = survive[count];
  }
  return table;
}

const when = (what, state, values) => ({ what, state, values });
const count = (state, values) => when('count', state, values);
const line = (from, conditions, to) => ({ from, when: conditions, to });

const custom = (name, definition) => ({
  name,
  definition: {
    shape: 'moore', reach: 1, otherwise: 'same', seed: 1, ...definition,
  },
});

export const LINE_CUSTOM_PRESETS = [
  custom('3-colour totalistic code 1599', {
    states: 3,
    lines: [line('any', [when('total', 1, '1,3,6')], 2), line('any', [when('total', 1, '4')], 1)],
    otherwise: 0,
  }),
  custom('Rule 110 as patterns, rest from the fallback', {
    states: 2,
    lines: [line('any', [when('pattern', 1, '111')], 0), line('any', [when('pattern', 1, '100')], 0), line('any', [when('pattern', 1, '000')], 0)],
    otherwise: 1,
  }),
  custom('Cyclic, 4 states', {
    states: 4,
    lines: [line('any', [count('next', '1+')], 'next')],
  }),
  custom('Odd parity, reach 3 (fractal)', {
    states: 2,
    reach: 3,
    lines: [line('any', [when('total', 1, '1,3,5,7')], 1)],
    otherwise: 0,
  }),
  custom('Random 3-state rule, reach 2 (243 cases)', {
    states: 3,
    reach: 2,
    lines: [],
    otherwise: 'random',
  }),
];

export const PLANE_CUSTOM_PRESETS = [
  custom("Brian's Brain", {
    states: 3,
    lines: [line(0, [count(1, '2')], 1), line(1, [], 2), line(2, [], 0)],
  }),
  custom('Star Wars (B2/S345/C4)', {
    states: 4,
    lines: [line(0, [count(1, '2')], 1), line(1, [count(1, '3-5')], 1), line(0, [], 0)],
    otherwise: 'next',
  }),
  custom('Rock, paper, scissors', {
    states: 3,
    lines: [line('any', [count('next', '3+')], 'next')],
  }),
  custom('Cyclic spirals (14 states)', {
    states: 14,
    shape: 'vonNeumann',
    lines: [line('any', [count('next', '1+')], 'next')],
  }),
  custom('Wireworld', {
    states: 4,
    lines: [line(1, [], 2), line(2, [], 3), line(3, [count(1, '1-2')], 1)],
  }),
  custom('Larger than Life, reach 2 (B8-10/S7-12)', {
    states: 2,
    reach: 2,
    lines: [line(0, [count(1, '8-10')], 1), line(1, [count(1, '7-12')], 1)],
    otherwise: 0,
  }),
  custom('Random 3-state rule (135 cases)', {
    states: 3,
    lines: [],
    otherwise: 'random',
  }),
];

const countList = (table) => [...table.keys()].filter((index) => table[index]).join(',');

export function lineRuleAsLines(number) {
  const table = lineRuleTable(number);
  const cases = [...table.keys()].reverse().filter((index) => table[index]);
  return {
    states: 2,
    reach: 1,
    shape: 'moore',
    lines: cases.map((index) => line('any', [when('pattern', 1, index.toString(2).padStart(3, '0'))], 1)),
    otherwise: 0,
    seed: 1,
  };
}

export function planeRuleAsLines({ birth, survive }) {
  const lines = [];
  if (birth.some(Boolean)) lines.push(line(0, [count(1, countList(birth))], 1));
  if (survive.some(Boolean)) lines.push(line(1, [count(1, countList(survive))], 1));
  return {
    states: 2, reach: 1, shape: 'moore', lines, otherwise: 0, seed: 1,
  };
}
