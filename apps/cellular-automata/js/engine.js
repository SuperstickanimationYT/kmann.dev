import { UNDECIDED } from './background.js';

const DENSE_CASES = 1 << 21;
const REMEMBERED_CASES = 1 << 21;
const EXACT_KEY_LIMIT = 2 ** 53;
const COUNTED_EXACTLY = 60_000;
const SAMPLED = 20_000;

export const MAX_STATES = 16;
export const MAX_LINE_REACH = 6;
export const MAX_PLANE_REACH = 3;

class Rule {
  constructor(states, caseSpace, decide, table) {
    this.states = states;
    this.decide = decide;
    if (table) this.dense = table;
    else if (caseSpace <= DENSE_CASES) this.dense = new Uint8Array(caseSpace).fill(UNDECIDED);
    else this.remembered = new Map();
  }

  next(key) {
    const dense = this.dense;
    if (dense) {
      const known = dense[key];
      return known !== UNDECIDED ? known : (dense[key] = this.decide(key));
    }
    let known = this.remembered.get(key);
    if (known === undefined) {
      if (this.remembered.size >= REMEMBERED_CASES) this.remembered.clear();
      known = this.decide(key);
      this.remembered.set(key, known);
    }
    return known;
  }
}

export class LineRule extends Rule {
  constructor({ states, radius, decide, table }) {
    const span = 2 * radius + 1;
    super(states, states ** span, decide, table);
    this.radius = radius;
    this.span = span;
    this.pow = states ** (span - 1);
    this.neighbours = span - 1;
  }

  uniformKey(value) {
    let key = 0;
    for (let j = 0; j < this.span; j += 1) key = key * this.states + value;
    return key;
  }

  caseOf(key) {
    const window = new Uint8Array(this.span);
    let rest = key;
    for (let j = this.span - 1; j >= 0; j -= 1) {
      window[j] = rest % this.states;
      rest = Math.floor(rest / this.states);
    }
    const self = window[this.radius];
    const counts = new Int32Array(this.states);
    window.forEach((value, j) => { if (j !== this.radius) counts[value] += 1; });
    return { key, self, counts, window };
  }
}

export class PlaneRule extends Rule {
  constructor({ states, offsets, decide, table }) {
    const base = offsets.length + 1;
    const selfWeight = base ** (states - 1);
    super(states, states * selfWeight, decide, table);
    this.offsets = offsets;
    this.reach = Math.max(...offsets.flat().map(Math.abs));
    this.neighbours = offsets.length;
    this.mooreOne = this.reach === 1 && offsets.length === 8;
    this.base = base;
    this.selfWeight = selfWeight;
    this.weights = Float64Array.from({ length: states }, (_, state) => (state ? base ** (state - 1) : 0));
    this.deltas = new Map();
  }

  deltasFor(stride) {
    let deltas = this.deltas.get(stride);
    if (!deltas) {
      deltas = Int32Array.from(this.offsets, ([dx, dy]) => dy * stride + dx);
      this.deltas.set(stride, deltas);
    }
    return deltas;
  }

  uniformKey(value) {
    return value * this.selfWeight + this.neighbours * this.weights[value];
  }

  keyOf(self, counts) {
    let key = self * this.selfWeight;
    for (let state = 1; state < this.states; state += 1) key += counts[state] * this.weights[state];
    return key;
  }

  caseOf(key) {
    const self = Math.floor(key / this.selfWeight);
    let rest = key % this.selfWeight;
    const counts = new Int32Array(this.states);
    let placed = 0;
    for (let state = 1; state < this.states; state += 1) {
      counts[state] = rest % this.base;
      rest = Math.floor(rest / this.base);
      placed += counts[state];
    }
    counts[0] = this.neighbours - placed;
    return { key, self, counts };
  }
}

export function neighbourhood(shape, reach) {
  const offsets = [];
  for (let dy = -reach; dy <= reach; dy += 1) {
    for (let dx = -reach; dx <= reach; dx += 1) {
      if (!dx && !dy) continue;
      if (shape === 'vonNeumann' && Math.abs(dx) + Math.abs(dy) > reach) continue;
      offsets.push([dx, dy]);
    }
  }
  return offsets;
}

export function maxPlaneStates(neighbours) {
  let states = 2;
  while (states < MAX_STATES && (states + 1) * (neighbours + 1) ** states < EXACT_KEY_LIMIT) states += 1;
  return states;
}

export function classicLineRule(table) {
  return new LineRule({ states: 2, radius: 1, table: Uint8Array.from(table) });
}

export function classicPlaneRule(table) {
  return new PlaneRule({ states: 2, offsets: neighbourhood('moore', 1), table: Uint8Array.from(table) });
}

export function parseCounts(text) {
  const ranges = [];
  for (const part of String(text).split(',').map((piece) => piece.trim()).filter(Boolean)) {
    const single = part.match(/^(\d+)$/);
    const span = part.match(/^(\d+)\s*(?:-|–|\.\.)\s*(\d+)$/);
    const atLeast = part.match(/^(\d+)\s*\+$/);
    if (single) ranges.push([Number(single[1]), Number(single[1])]);
    else if (span) ranges.push([Math.min(span[1], span[2]), Math.max(span[1], span[2])].map(Number));
    else if (atLeast) ranges.push([Number(atLeast[1]), Infinity]);
    else return null;
  }
  return ranges.length ? ranges : null;
}

const WILDCARD = /[?.*_]/;

function parsePattern(text, span, states) {
  const pattern = String(text).replace(/\s+/g, '');
  if (pattern.length !== span) return null;
  const cells = [];
  for (const char of pattern) {
    if (WILDCARD.test(char)) {
      cells.push(-1);
      continue;
    }
    const value = parseInt(char, 16);
    if (Number.isNaN(value) || value >= states) return null;
    cells.push(value);
  }
  return cells;
}

const stateAfter = (self, states) => (self + 1) % states;

function measureFor(condition, states) {
  if (condition.what === 'sum') return (c) => c.counts.reduce((total, count, state) => total + count * state, 0);
  if (condition.what === 'total') return (c) => c.counts.reduce((total, count, state) => total + count * state, c.self);
  if (condition.state === 'next') return (c) => c.counts[stateAfter(c.self, states)];
  return (c) => c.counts[condition.state];
}

function compileCondition(condition, { states, span, dimensions }, problem) {
  if (condition.what === 'pattern') {
    if (dimensions !== 1) return problem('patterns only work in 1D');
    const cells = parsePattern(condition.values, span, states);
    if (!cells) return problem(`the pattern needs exactly ${span} characters, each a state from 0 to ${(states - 1).toString(16)} or ? for any`);
    return (c) => cells.every((value, j) => value < 0 || c.window[j] === value);
  }
  if (condition.what === 'count' && condition.state !== 'next' && condition.state >= states) {
    return problem(`it counts state ${condition.state}, but the states only go up to ${states - 1}`);
  }
  const ranges = parseCounts(condition.values);
  if (!ranges) return problem('write the numbers like 2,3 or 2-4 or 5+');
  const measure = measureFor(condition, states);
  return (c) => {
    const value = measure(c);
    return ranges.some(([low, high]) => value >= low && value <= high);
  };
}

function outcomeFor(target, states, seed) {
  if (target === 'same') return (c) => c.self;
  if (target === 'next') return (c) => stateAfter(c.self, states);
  if (target === 'random') return (c) => scramble(seed, c.key) % states;
  return () => target;
}

function scramble(seed, key) {
  let hash = Math.imul((seed | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ (key % 4294967296);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b) ^ Math.floor(key / 4294967296);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

export function compileCustom(definition, dimensions) {
  const { states, reach, lines, otherwise, seed } = definition;
  const problems = [];
  const invalid = new Set();
  const offsets = dimensions === 2 ? neighbourhood(definition.shape, reach) : null;
  const limit = dimensions === 2 ? maxPlaneStates(offsets.length) : MAX_STATES;
  if (states > limit) problems.push(`This neighbourhood allows at most ${limit} states.`);
  const context = { states, span: 2 * reach + 1, dimensions };
  const compiled = lines.map((line, index) => {
    const problem = (text, position) => {
      problems.push(`Line ${index + 1}: ${text}.`);
      if (position !== undefined) invalid.add(`${index}:${position}`);
      return () => false;
    };
    if (line.from !== 'any' && line.from >= states) problem(`it starts from state ${line.from}, but the states only go up to ${states - 1}`);
    if (typeof line.to === 'number' && line.to >= states) problem(`it turns cells into state ${line.to}, but the states only go up to ${states - 1}`);
    return {
      from: line.from,
      tests: line.when.map((condition, position) => compileCondition(condition, context, (text) => problem(text, position))),
      outcome: outcomeFor(line.to, states, seed),
    };
  });
  if (typeof otherwise === 'number' && otherwise >= states) problems.push(`Every other case: state ${otherwise} doesn't exist with ${states} states.`);
  if (problems.length) return { problems, invalid };

  const firstMatch = (c) => compiled.findIndex((line) => (line.from === 'any' || line.from === c.self) && line.tests.every((test) => test(c)));
  const fallback = outcomeFor(otherwise, states, seed);
  const decideCase = (c) => {
    const index = firstMatch(c);
    return index < 0 ? fallback(c) : compiled[index].outcome(c);
  };
  const rule = dimensions === 1
    ? new LineRule({ states, radius: reach, decide: (key) => decideCase(rule.caseOf(key)) })
    : new PlaneRule({ states, offsets, decide: (key) => decideCase(rule.caseOf(key)) });
  return { rule, coverage: () => coverage(rule, firstMatch, compiled.length) };
}

function choose(n, k) {
  let result = 1;
  for (let i = 1; i <= k; i += 1) result = (result * (n - k + i)) / i;
  return Math.round(result);
}

function caseCount(rule) {
  if (rule instanceof LineRule) return rule.states ** rule.span;
  return rule.states * choose(rule.neighbours + rule.states - 1, rule.states - 1);
}

function* everyCase(rule) {
  if (rule instanceof LineRule) {
    for (let key = 0; key < rule.states ** rule.span; key += 1) yield rule.caseOf(key);
    return;
  }
  const counts = new Int32Array(rule.states);
  function* spread(state, left) {
    if (state === rule.states) {
      counts[0] = left;
      for (let self = 0; self < rule.states; self += 1) yield rule.caseOf(rule.keyOf(self, counts));
      return;
    }
    for (let count = 0; count <= left; count += 1) {
      counts[state] = count;
      yield* spread(state + 1, left - count);
    }
  }
  yield* spread(1, rule.neighbours);
}

function randomCase(rule) {
  if (rule instanceof LineRule) return rule.caseOf(Math.floor(Math.random() * rule.states ** rule.span));
  const slots = Array.from({ length: rule.neighbours + rule.states - 1 }, (_, i) => i);
  for (let i = 0; i < rule.states - 1; i += 1) {
    const j = i + Math.floor(Math.random() * (slots.length - i));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  const bars = slots.slice(0, rule.states - 1).sort((a, b) => a - b);
  const counts = new Int32Array(rule.states);
  let previous = -1;
  bars.forEach((bar, i) => {
    counts[i + 1] = bar - previous - 1;
    previous = bar;
  });
  counts[0] = slots.length - previous - 1;
  return rule.caseOf(rule.keyOf(Math.floor(Math.random() * rule.states), counts));
}

function coverage(rule, firstMatch, lineCount) {
  const total = caseCount(rule);
  const exact = total <= COUNTED_EXACTLY;
  const hits = new Int32Array(lineCount);
  let checked = 0;
  let covered = 0;
  const tally = (c) => {
    checked += 1;
    const index = firstMatch(c);
    if (index < 0) return;
    covered += 1;
    hits[index] += 1;
  };
  if (exact) for (const c of everyCase(rule)) tally(c);
  else for (let i = 0; i < SAMPLED; i += 1) tally(randomCase(rule));
  return {
    total,
    exact,
    share: covered / checked,
    covered: exact ? covered : Math.round((covered / checked) * total),
    unused: exact ? [...hits.keys()].filter((index) => !hits[index]) : [],
  };
}
