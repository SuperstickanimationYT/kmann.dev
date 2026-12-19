import { emptyBackground } from './background.js';
import { classicLineRule, classicPlaneRule, compileCustom } from './engine.js';
import { LineWorld } from './line.js';
import {
  LINE_PATTERNS, PLANE_PATTERNS, flip, parseClipboardText, rotate, toRle,
} from './patterns.js';
import { PlaneWorld } from './plane.js';
import { stateColour } from './palette.js';
import { RuleEditor } from './rule-editor.js';
import {
  LINE_CUSTOM_PRESETS, LINE_PRESETS, PLANE_CUSTOM_PRESETS, PLANE_PRESETS, formatPlaneRule, lineRuleAsLines,
  lineRuleTable, parseLineRule, parsePlaneRule, planeRuleAsLines, planeRuleTable,
} from './rules.js';
import { View } from './view.js';

const LIMITS = { 1: { width: 20000 }, 2: { width: 2000, height: 2000 } };
const DEFAULT_SIZES = { 1: { width: 400, patch: 40 }, 2: { width: 200, height: 150, patch: 24 } };
const MAX_SPEED = 2000;
const FRAME_BUDGET_MS = 14;
const READOUT_EVERY_MS = 200;

const form = document.querySelector('[data-controls]');
const presets = document.querySelector('[data-presets]');
const etherSelect = document.querySelector('[data-ether]');
const etherHint = document.querySelector('[data-ether-hint]');
const ruleHint = document.querySelector('[data-rule-hint]');
const readout = document.querySelector('[data-readout]');
const runButton = document.querySelector('[data-run]');
const toolButtons = document.querySelectorAll('[data-tool]');
const selectionBar = document.querySelector('[data-selection-bar]');
const pasteBar = document.querySelector('[data-paste-bar]');
const pasteButton = document.querySelector('[data-paste]');
const patternSelect = document.querySelector('[data-pattern]');
const patternHint = document.querySelector('[data-pattern-hint]');
const paintField = document.querySelector('[data-paint-field]');
const paintSelect = document.querySelector('[data-paint]');
const field = (name) => form.elements[name];
const copyOf = (definition) => structuredClone(definition);
const customDefinitions = { 1: copyOf(LINE_CUSTOM_PRESETS[0].definition), 2: copyOf(PLANE_CUSTOM_PRESETS[0].definition) };
const editor = new RuleEditor(document.querySelector('[data-rule-editor]'), {
  onChange: () => ruleChanged(),
  onCopyClassic: copyClassicRule,
});

const view = new View(document.querySelector('[data-board]'), {
  onDraw: drawCell,
  onCameraMove: () => { needsRender = true; },
  onSelect: () => {
    showEditBars();
    needsRender = true;
    updateReadout(true);
  },
  onPaste: stamp,
});

const etherCache = new Map();
const searching = new Set();
const etherWaiters = new Map();
const worker = new Worker(new URL('./ether-worker.js', import.meta.url), { type: 'module' });

let world = null;
let running = false;
let needsRender = true;
let stepDebt = 0;
let lastFrame = performance.now();
let lastReadout = 0;
let paintValue = 1;
let lastPainted = null;
let clipboard = null;
let lastCopiedText = '';
let compiled = null;

const dimensions = () => Number(form.elements.dimensions.value);
const ruleKind = () => form.elements.kind.value;

function remembered(key, build) {
  if (compiled?.key !== key) compiled = { key, ...build() };
  return compiled;
}

function classicRule() {
  if (dimensions() === 1) {
    const number = parseLineRule(field('lineRule').value);
    if (number === null) return null;
    const table = lineRuleTable(number);
    return remembered(`1:${number}`, () => ({ label: `Rule ${number}`, number, table, engine: classicLineRule(table) }));
  }
  const rule = parsePlaneRule(field('planeRule').value);
  if (!rule) return null;
  const table = planeRuleTable(rule);
  return remembered(`2:${formatPlaneRule(rule)}`, () => ({ label: formatPlaneRule(rule), table, engine: classicPlaneRule(table) }));
}

function customAttempt() {
  const definition = customDefinitions[dimensions()];
  return remembered(`${dimensions()}:custom:${JSON.stringify(definition)}`, () => {
    const { rule, coverage, problems, invalid } = compileCustom(definition, dimensions());
    return {
      label: `Custom, ${definition.states} states`, custom: true, engine: rule, coverage, problems, invalid,
    };
  });
}

function currentRule() {
  if (ruleKind() === 'classic') return classicRule();
  const attempt = customAttempt();
  return attempt.problems ? null : attempt;
}

function showFor(attribute, value) {
  for (const element of document.querySelectorAll(`[data-for-${attribute}]`)) {
    element.hidden = element.dataset[`for${attribute[0].toUpperCase()}${attribute.slice(1)}`] !== value;
  }
}

function syncVisibility() {
  showFor('dimensions', String(dimensions()));
  showFor('kind', ruleKind());
  showFor('size', form.elements.size.value);
  showFor('start', field('start').value);
}

function customPresets() {
  return dimensions() === 1 ? LINE_CUSTOM_PRESETS : PLANE_CUSTOM_PRESETS;
}

function fillPresets() {
  const options = ruleKind() === 'custom'
    ? customPresets().map(({ name }, index) => new Option(name, String(index)))
    : (dimensions() === 1 ? LINE_PRESETS : PLANE_PRESETS).map(({ rule, name }) => new Option(dimensions() === 1 ? name : `${name} (${rule})`, rule));
  presets.replaceChildren(new Option('Pick a preset…', ''), ...options);
}

function speed() {
  return Math.round(MAX_SPEED ** Number(field('speed').value));
}

function ethersFor(rule) {
  return etherCache.get(rule.key);
}

function requestEthers(rule) {
  if (rule.custom || etherCache.has(rule.key) || searching.has(rule.key)) return;
  searching.add(rule.key);
  worker.postMessage({ key: rule.key, dimensions: dimensions(), table: rule.table });
}

worker.addEventListener('message', ({ data: { key, ethers } }) => {
  searching.delete(key);
  etherCache.set(key, ethers);
  etherWaiters.get(key)?.forEach((resolve) => resolve(ethers));
  etherWaiters.delete(key);
  if (currentRule()?.key === key) fillEthers();
});

function ethersReady(rule) {
  if (etherCache.has(rule.key)) return Promise.resolve(etherCache.get(rule.key));
  return new Promise((resolve) => {
    if (!etherWaiters.has(rule.key)) etherWaiters.set(rule.key, []);
    etherWaiters.get(rule.key).push(resolve);
  });
}

function etherPeriod({ time, dx, dy, width, height }) {
  let repeats = 1;
  while ((repeats * dx) % width || (repeats * dy) % height) repeats += 1;
  return time * repeats;
}

function etherLabel(ether) {
  const size = dimensions() === 1 ? `${ether.width} cells` : `${ether.width}×${ether.height} tile`;
  const share = ether.share >= 0.005 ? ` · ${Math.round(ether.share * 100)}% of random starts` : '';
  return `${size}, period ${etherPeriod(ether)}${share}`;
}

function fillEthers() {
  const rule = currentRule();
  const previous = etherSelect.value;
  const options = [new Option('Empty (all cells off)', '0')];
  const searchable = rule && !rule.custom;
  const ethers = searchable ? ethersFor(rule) : null;
  if (searchable && !ethers) {
    const searching = new Option('Searching for ethers…', '');
    searching.disabled = true;
    options.push(searching);
  }
  ethers?.forEach((ether, index) => options.push(new Option(etherLabel(ether), String(index + 1))));
  etherSelect.replaceChildren(...options);
  etherSelect.value = options.some((option) => option.value === previous && !option.disabled) ? previous : '0';
  describeEther();
}

function chosenEther() {
  const rule = currentRule();
  const index = Number(etherSelect.value);
  return rule && index ? ethersFor(rule)?.[index - 1] ?? null : null;
}

function describeEther() {
  const ether = chosenEther();
  etherHint.classList.remove('ca-warn');
  if (!ether) {
    const rule = currentRule();
    if (rule?.custom) {
      etherHint.textContent = describeEmptyBoard(rule);
      return;
    }
    const ethers = rule && ethersFor(rule);
    etherHint.textContent = !ethers ? 'Looking for repeating backgrounds this rule can hold…'
      : ethers.length ? `Found ${ethers.length} other background${ethers.length > 1 ? 's' : ''} that repeat forever under this rule.`
        : 'No small repeating background survives this rule.';
    return;
  }
  const period = etherPeriod(ether);
  const pattern = dimensions() === 1 ? `a strip of ${ether.width} cells` : `a ${ether.width}×${ether.height} tile`;
  const share = ether.share >= 0.005
    ? `${Math.round(ether.share * 100)}% of a random board settles into it, so gliders on it tend to appear by themselves.`
    : 'Random boards don’t settle into it, so it only shows up when you place it.';
  let text = `It repeats ${pattern} and comes back to the same state every ${period} generation${period > 1 ? 's' : ''}. ${share}`;
  if (form.elements.size.value === 'board' && field('edges').value === 'cut') {
    text += ' Cut-off edges are not part of the pattern, so the background wears away from the edges inward.';
    etherHint.classList.add('ca-warn');
  }
  if (form.elements.size.value === 'board' && field('edges').value === 'wrap') {
    const size = boardSize();
    const fixes = [];
    if (size.width % ether.width) fixes.push(`a width divisible by ${ether.width}`);
    if (dimensions() === 2 && size.height % ether.height) fixes.push(`a height divisible by ${ether.height}`);
    if (fixes.length) {
      text += ` The board isn't a whole number of tiles, so a seam runs along the wrap. Try ${fixes.join(' and ')}.`;
      etherHint.classList.add('ca-warn');
    }
  }
  etherHint.textContent = text;
}

function describeEmptyBoard(rule) {
  const { phases } = emptyBackground(rule.engine);
  const cycle = phases.map(([state]) => state).join(' → ');
  const note = 'The ether search only runs for classic rules.';
  return phases.length > 1 ? `${note} Under this rule an empty board flashes ${cycle} and round again.` : `${note} Custom rules start from an empty board of state 0.`;
}

function boardSize() {
  const limits = LIMITS[dimensions()];
  const clampTo = (value, max) => Math.max(4, Math.min(max, Math.round(Number(value) || 4)));
  return { width: clampTo(field('width').value, limits.width), height: clampTo(field('height').value, limits.height ?? 1) };
}

function backgroundFor(rule) {
  const ether = chosenEther();
  if (ether) return { width: ether.width, height: ether.height, phases: ether.phases };
  return emptyBackground(rule.engine);
}

function restart() {
  const rule = currentRule();
  if (!rule) return;
  const size = boardSize();
  const board = form.elements.size.value === 'board' ? { ...size, wrap: field('edges').value === 'wrap' } : null;
  const settings = { rule: rule.engine, board, background: backgroundFor(rule) };
  world = dimensions() === 1 ? new LineWorld(settings) : new PlaneWorld(settings);
  view.selection = null;
  view.pasting = null;
  showEditBars();
  seed(board);
  view.setWorld(world, dimensions());
  view.fit();
  needsRender = true;
  updateReadout(true);
}

function seed(board) {
  const start = field('start').value;
  const density = Number(field('density').value);
  const patch = Math.max(1, Math.round(Number(field('patch').value) || 1));
  const live = world.rule.states - 1;
  const random = () => (Math.random() < density ? 1 + Math.floor(Math.random() * live) : 0);
  if (dimensions() === 1) {
    const middle = board ? Math.floor(board.width / 2) : 0;
    if (start === 'cell') world.fill(middle, middle + 1, () => (world.valueAt(world.latest, middle) ? 0 : 1));
    if (start === 'patch') world.fill(middle - Math.floor(patch / 2), middle + Math.ceil(patch / 2), random);
    return;
  }
  const middleX = board ? Math.floor(board.width / 2) : 0;
  const middleY = board ? Math.floor(board.height / 2) : 0;
  if (start === 'cell') world.set(middleX, middleY, world.get(middleX, middleY) ? 0 : 1);
  if (start === 'patch') {
    const from = (middle) => middle - Math.floor(patch / 2);
    for (let y = from(middleY); y < from(middleY) + patch; y += 1) {
      for (let x = from(middleX); x < from(middleX) + patch; x += 1) world.set(x, y, random());
    }
  }
  if (!board) world.dropBackgroundChunks();
}

function drawCell(x, y, first) {
  if (!world) return;
  const cellY = dimensions() === 1 ? 0 : y;
  if (!first && lastPainted && lastPainted.x === x && lastPainted.y === cellY) return;
  lastPainted = { x, y: cellY };
  const paint = paintState();
  const current = dimensions() === 1 ? world.valueAt(world.latest, x) : world.get(x, y);
  if (first) paintValue = current === paint ? 0 : paint;
  if (dimensions() === 1) world.fill(x, x + 1, () => paintValue);
  else world.set(x, y, paintValue);
  needsRender = true;
  updateReadout(true);
}

function stepOnce() {
  world.step();
  needsRender = true;
}

function setRunning(next) {
  running = next;
  runButton.textContent = running ? 'Pause' : 'Play';
  stepDebt = 0;
}

function updateReadout(force = false) {
  const now = performance.now();
  if (!force && now - lastReadout < READOUT_EVERY_MS) return;
  lastReadout = now;
  const rule = currentRule();
  const emptyBackground = !chosenEther();
  const rows = [
    ['Rule', rule?.label ?? '—'],
    ['Generation', world.generation.toLocaleString()],
    [emptyBackground ? 'Live cells' : 'Off-ether cells', world.offBackground().toLocaleString()],
    ['Speed', `${speed()} gen/s`],
  ];
  if (view.selection) {
    const { left, right, top, bottom } = view.selection;
    rows.push(['Selection', dimensions() === 1 ? `${right - left} cells` : `${right - left}×${bottom - top}`]);
  }
  readout.replaceChildren(...rows.flatMap(([term, value]) => {
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = term;
    dd.textContent = value;
    return [dt, dd];
  }));
}

function frame(now) {
  const elapsed = Math.min(now - lastFrame, 250);
  lastFrame = now;
  if (running && world) {
    stepDebt += (elapsed / 1000) * speed();
    const started = performance.now();
    while (stepDebt >= 1 && performance.now() - started < FRAME_BUDGET_MS) {
      stepOnce();
      stepDebt -= 1;
    }
    stepDebt = Math.min(stepDebt, 1);
    updateReadout();
  }
  if (needsRender && world) {
    view.render();
    needsRender = false;
  }
  requestAnimationFrame(frame);
}

function paintState() {
  return paintField.hidden ? 1 : Number(paintSelect.value);
}

function fillPaint(rule) {
  const states = rule?.engine.states ?? 2;
  const previous = paintSelect.value;
  paintSelect.replaceChildren(...Array.from({ length: states - 1 }, (_, index) => new Option(`State ${index + 1}`, String(index + 1))));
  paintSelect.value = Number(previous) >= 1 && Number(previous) < states ? previous : '1';
  paintField.hidden = states <= 2;
  showPaintColour();
}

function showPaintColour() {
  paintField.style.setProperty('--swatch', stateColour(Number(paintSelect.value)));
}

paintSelect.addEventListener('change', showPaintColour);

function reportCoverage(attempt) {
  if (attempt.problems) {
    editor.showReport(attempt.problems.join(' '), true, attempt.invalid);
    return;
  }
  const { total, exact, covered, share, unused } = attempt.coverage();
  const lines = customDefinitions[dimensions()].lines.length;
  const sees = `Each cell sees ${editor.neighbours()} neighbours, which makes ${total.toLocaleString()} cases.`;
  let text;
  if (!lines) text = `${sees} With no lines, Every other case decides all of them.`;
  else if (exact) text = `${sees} Your lines decide ${covered.toLocaleString()} and Every other case decides the other ${(total - covered).toLocaleString()}.`;
  else text = `${sees} That's too many to check one by one, but a sample says your lines decide about ${percent(share)} and Every other case the rest.`;
  if (unused.length) {
    const names = unused.map((index) => index + 1).join(', ');
    text += ` Line${unused.length > 1 ? 's' : ''} ${names} never ${unused.length > 1 ? 'get' : 'gets'} a turn: earlier lines take all ${unused.length > 1 ? 'their' : 'its'} cases, or no case fits.`;
  }
  editor.showReport(text, unused.length > 0);
}

function percent(share) {
  if (share > 0 && share < 0.01) return 'under 1%';
  return `${Math.round(share * 100)}%`;
}

function validateRule() {
  if (ruleKind() === 'custom') {
    const attempt = customAttempt();
    ruleHint.textContent = '';
    ruleHint.classList.remove('ca-warn');
    reportCoverage(attempt);
    return attempt.problems ? null : attempt;
  }
  const rule = currentRule();
  const input = field(dimensions() === 1 ? 'lineRule' : 'planeRule');
  input.setAttribute('aria-invalid', String(!rule));
  ruleHint.classList.toggle('ca-warn', !rule);
  ruleHint.textContent = !rule
    ? (dimensions() === 1 ? 'Enter a whole number from 0 to 255.' : 'Write it like B3/S23: digits 0 to 8 after B and after S.')
    : dimensions() === 1 ? `${rule.label} in binary: ${rule.number.toString(2).padStart(8, '0')} (cases 111 to 000).` : '';
  return rule;
}

function ruleChanged() {
  const rule = validateRule();
  if (!rule) return;
  fillPaint(rule);
  etherSelect.value = '0';
  requestEthers(rule);
  fillEthers();
  restart();
}

function dimensionsChanged() {
  const defaults = DEFAULT_SIZES[dimensions()];
  field('width').value = defaults.width;
  if (defaults.height) field('height').value = defaults.height;
  field('patch').value = defaults.patch;
  clipboard = null;
  editor.load(customDefinitions[dimensions()], dimensions());
  syncVisibility();
  fillPresets();
  fillPatterns();
  ruleChanged();
}

function kindChanged() {
  syncVisibility();
  fillPresets();
  ruleChanged();
  describePattern();
}

function copyClassicRule() {
  const rule = classicRule();
  if (!rule) return;
  customDefinitions[dimensions()] = dimensions() === 1 ? lineRuleAsLines(rule.number) : planeRuleAsLines(parsePlaneRule(rule.label));
  editor.load(customDefinitions[dimensions()], dimensions());
  ruleChanged();
  describePattern();
}

const insideEditor = (event) => Boolean(event.target.closest('[data-rule-editor]'));

form.addEventListener('change', (event) => {
  if (insideEditor(event)) return;
  const name = event.target.name;
  if (name === 'dimensions') dimensionsChanged();
  else if (name === 'kind') kindChanged();
  else if (name === 'lineRule' || name === 'planeRule') {
    ruleChanged();
    describePattern();
  }
  else if (name === 'dimEther') {
    view.dimEther = event.target.checked;
    needsRender = true;
  } else if (name === 'speed' || name === 'density') {
    return;
  } else {
    syncVisibility();
    describeEther();
    if (name !== 'patch' && name !== 'start') restart();
  }
});

form.addEventListener('input', (event) => {
  if (insideEditor(event)) return;
  if (event.target.name === 'speed') {
    document.querySelector('[data-speed]').textContent = `${speed()} gen/s`;
    if (world) updateReadout(true);
  }
  if (event.target.name === 'density') document.querySelector('[data-density]').textContent = `${Math.round(Number(event.target.value) * 100)}%`;
  if (event.target.name === 'planeRule' || event.target.name === 'lineRule') validateRule();
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  restart();
});

presets.addEventListener('change', () => {
  if (!presets.value) return;
  if (ruleKind() === 'custom') {
    customDefinitions[dimensions()] = copyOf(customPresets()[Number(presets.value)].definition);
    editor.load(customDefinitions[dimensions()], dimensions());
  } else {
    field(dimensions() === 1 ? 'lineRule' : 'planeRule').value = presets.value;
  }
  presets.value = '';
  ruleChanged();
  describePattern();
});

runButton.addEventListener('click', () => setRunning(!running));
document.querySelector('[data-step]').addEventListener('click', () => {
  setRunning(false);
  stepOnce();
  updateReadout(true);
});
document.querySelector('[data-fit]').addEventListener('click', () => {
  view.fit();
  needsRender = true;
});

function setTool(tool) {
  view.tool = tool;
  stopPasting();
  document.body.classList.toggle('ca-drawing', tool === 'draw');
  document.body.classList.toggle('ca-selecting', tool === 'select');
  toolButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.tool === tool)));
}
toolButtons.forEach((button) => button.addEventListener('click', () => setTool(button.dataset.tool)));

document.addEventListener('keydown', (event) => {
  if (event.target.closest('input, select, textarea') || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === ' ' && !event.target.closest('button')) {
    event.preventDefault();
    setRunning(!running);
  } else if (event.key === 'n' || event.key === 'N') {
    setRunning(false);
    stepOnce();
    updateReadout(true);
  } else if (event.key === 'f' || event.key === 'F') {
    view.fit();
    needsRender = true;
  } else if (event.key === 'Escape') {
    if (view.pasting) stopPasting();
    else deselect();
  } else if (event.key === 'Delete' || event.key === 'Backspace') {
    clearSelection();
  } else if ((event.key === 'r' || event.key === 'R') && view.pasting && dimensions() === 2) {
    turnPasting(rotate);
  } else if ((event.key === 'h' || event.key === 'H') && view.pasting && dimensions() === 2) {
    turnPasting(flip);
  }
});

function showEditBars() {
  selectionBar.hidden = !view.selection || Boolean(view.pasting);
  pasteBar.hidden = !view.pasting;
  pasteButton.disabled = !clipboard;
}

function edited() {
  needsRender = true;
  updateReadout(true);
}

function copySelection() {
  if (!view.selection) return null;
  clipboard = { ...world.readRegion(view.selection), opaque: true };
  lastCopiedText = toRle(clipboard);
  showEditBars();
  return clipboard;
}

function clearSelection() {
  if (!view.selection) return;
  world.clearRegion(view.selection);
  edited();
}

function deselect() {
  view.selection = null;
  showEditBars();
  edited();
}

function startPasting(pattern) {
  view.pasting = pattern;
  view.selection = null;
  showEditBars();
  edited();
}

function stopPasting() {
  if (!view.pasting) return;
  view.pasting = null;
  showEditBars();
  needsRender = true;
}

function turnPasting(turn) {
  view.pasting = turn(view.pasting);
  needsRender = true;
}

function stamp(left, top) {
  const { pattern, shift } = matchEtherPhase(view.pasting);
  world.writeRegion(left + shift, top, pattern);
  edited();
}

function matchEtherPhase(pattern) {
  if (!pattern.ether) return { pattern, shift: 0 };
  const rule = currentRule();
  const steps = world.generation % etherPeriod(chosenEther());
  const scratch = new LineWorld({ rule: rule.engine, board: null, background: backgroundFor(rule) });
  scratch.fill(0, pattern.width, (x) => pattern.cells[x]);
  for (let step = 0; step < steps; step += 1) scratch.step();
  return { pattern: { ...scratch.readRegion({ left: -steps, right: pattern.width + steps }), opaque: true }, shift: -steps };
}

function asLinePattern(pattern) {
  return dimensions() === 1 ? { ...pattern, height: 1, cells: pattern.cells.slice(0, pattern.width) } : pattern;
}

const typingInField = (event) => event.target.closest?.('input, select, textarea');

document.addEventListener('copy', (event) => {
  if (typingInField(event) || !copySelection()) return;
  event.preventDefault();
  event.clipboardData.setData('text/plain', lastCopiedText);
});

document.addEventListener('cut', (event) => {
  if (typingInField(event) || !copySelection()) return;
  event.preventDefault();
  event.clipboardData.setData('text/plain', lastCopiedText);
  clearSelection();
});

document.addEventListener('paste', (event) => {
  if (typingInField(event)) return;
  const text = event.clipboardData.getData('text/plain');
  const outside = text && text !== lastCopiedText ? parseClipboardText(text) : null;
  if (outside) clipboard = asLinePattern({ ...outside, opaque: false });
  if (!clipboard) return;
  event.preventDefault();
  startPasting(clipboard);
});

function copyToSystemClipboard() {
  if (copySelection()) navigator.clipboard?.writeText(lastCopiedText).catch(() => {});
}

document.querySelector('[data-copy]').addEventListener('click', copyToSystemClipboard);
document.querySelector('[data-cut]').addEventListener('click', () => {
  copyToSystemClipboard();
  clearSelection();
});
document.querySelector('[data-clear]').addEventListener('click', clearSelection);
document.querySelector('[data-deselect]').addEventListener('click', deselect);
pasteButton.addEventListener('click', () => clipboard && startPasting(clipboard));
document.querySelector('[data-rotate]').addEventListener('click', () => turnPasting(rotate));
document.querySelector('[data-flip]').addEventListener('click', () => turnPasting(flip));
document.querySelector('[data-paste-done]').addEventListener('click', stopPasting);

const patternList = () => (dimensions() === 1 ? LINE_PATTERNS : PLANE_PATTERNS);

function fillPatterns() {
  patternSelect.replaceChildren(...patternList().map((pattern, index) => new Option(pattern.name, String(index))));
  describePattern();
}

function chosenPattern() {
  return patternList()[Number(patternSelect.value)];
}

function lineEtherMatches(pattern) {
  const ether = chosenEther();
  return currentRule()?.number === pattern.rule && ether && ether.phases[0].join('') === pattern.ether;
}

function describePattern() {
  const pattern = chosenPattern();
  if (!pattern) return;
  if (dimensions() === 1) {
    patternHint.textContent = lineEtherMatches(pattern)
      ? `Snaps to the ether's ${pattern.ether.length}-cell grid when you place it.`
      : `A Rule 110 glider, so it only works inside the ${pattern.ether.length}-cell ether. Placing it switches to Rule 110 with that ether and restarts.`;
    return;
  }
  const rule = currentRule();
  const preset = PLANE_PRESETS.find((entry) => entry.rule === pattern.rule);
  const madeFor = `Made for ${preset ? `${preset.name} (${pattern.rule})` : pattern.rule}`;
  patternHint.textContent = rule && rule.label !== pattern.rule ? `${madeFor}. Under ${rule.label} it will act differently.` : `${madeFor}.`;
}

async function placePattern() {
  const pattern = chosenPattern();
  if (dimensions() === 1 && !lineEtherMatches(pattern)) await switchToEther(pattern);
  startPasting(pattern.ether ? { ...pattern, snap: pattern.ether.length } : pattern);
}

async function switchToEther(pattern) {
  field('lineRule').value = String(pattern.rule);
  form.elements.kind.value = 'classic';
  syncVisibility();
  fillPresets();
  ruleChanged();
  const ethers = await ethersReady(currentRule());
  const index = ethers.findIndex((ether) => ether.phases[0].join('') === pattern.ether);
  etherSelect.value = String(index + 1);
  field('start').value = 'background';
  syncVisibility();
  describeEther();
  restart();
  describePattern();
}

patternSelect.addEventListener('change', describePattern);
document.querySelector('[data-place-pattern]').addEventListener('click', placePattern);


window.addEventListener('resize', () => {
  view.resize();
  needsRender = true;
});

view.resize();
document.querySelector('[data-speed]').textContent = `${speed()} gen/s`;
document.querySelector('[data-density]').textContent = `${Math.round(Number(field('density').value) * 100)}%`;
editor.load(customDefinitions[dimensions()], dimensions());
syncVisibility();
fillPresets();
fillPatterns();
ruleChanged();
requestAnimationFrame(frame);
