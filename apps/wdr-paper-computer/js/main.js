import { createEditor } from './editor.js';
import { parseProgram } from './language.js';
import { createBrentLoopDetector, createMachine } from './machine.js';
import { createProgramMenu } from './program-menu.js';
import { createRegisterTable } from './registers.js';
import { enableSplitter } from './splitter.js';
import { adoptPrograms, loadState, onSavedElsewhere, openProgram, saveState } from './store.js';

const RUN_SLICE_MS = 10;
const STEPS_PER_CLOCK_CHECK = 1000;

const find = (name) => document.querySelector(`[data-${name}]`);
const runButton = find('run');
const visualizeButton = find('visualize');
const resetButton = find('reset');
const speedInput = find('speed');
const message = find('message');
const stepCount = find('step-count');

const state = loadState();
let program;
let machine;
let started = false;
let activity = null;
let cancelActivity = () => {};

const current = () => openProgram(state);
const lineLabel = (index) => `line ${index + 1}`;
const stepsPerSecond = () => 2 ** Number(speedInput.value);

function save() {
  find('save-warning').hidden = saveState(state);
}

const programMenu = createProgramMenu({ menu: find('programs'), state, onOpen: showProgram, onSave: save });

const editor = createEditor({
  scroller: find('scroller'),
  rowList: find('rows'),
  input: find('source'),
  onEdit(source) {
    current().source = source;
    save();
    loadProgram();
  },
});

const registers = createRegisterTable({
  body: find('registers'),
  onStartChange(register, count) {
    const { starts } = current();
    while (starts.length < register) starts.push(0);
    starts[register] = count;
    save();
    reset();
  },
});

function say(text, tone = 'plain') {
  message.textContent = text;
  message.dataset.tone = tone;
}

function describeOutcome() {
  const { outcome, next } = machine;
  if (outcome.kind === 'stopped') say(`Stopped at ${lineLabel(next)}.`, 'good');
  if (outcome.kind === 'ran-off') say('Ended by running past the last line, with no stp.', 'warning');
  if (outcome.kind === 'empty-register') {
    say(`Error on ${lineLabel(next)}: register ${outcome.register} has no matches to remove.`, 'bad');
    editor.markProblems([next]);
  }
}

function showMachine({ flagChanges = false } = {}) {
  registers.showCounts(machine.registers, { flagChanges });
  editor.markNext(machine.next, { started });
  stepCount.textContent = started ? `${machine.steps.toLocaleString('en-US')} ${machine.steps === 1 ? 'step' : 'steps'}` : '';
  resetButton.disabled = !started;
}

function setActivity(name) {
  activity = name;
  runButton.dataset.active = activity === 'run';
  runButton.firstElementChild.textContent = activity === 'run' ? 'Stop' : 'Run';
  visualizeButton.textContent = activity === 'visualize' ? 'Pause' : 'Visualize';
}

function halt() {
  cancelActivity();
  cancelActivity = () => {};
  setActivity(null);
}

function pause() {
  halt();
  say(`Paused before ${lineLabel(machine.next)}.`);
}

function reset() {
  halt();
  started = false;
  machine = createMachine(program, current().starts);
  registers.showStarts(current().starts, program.registerCount);
  editor.markProblems([]);
  showMachine();
  say('Ready.');
}

function loadProgram() {
  program = parseProgram(current().source, state.version);
  editor.show(current().source, program, { showJumpTargets: state.version === 'kmann314' });
  reset();
}

function canStart() {
  if (!program.instructions.length) {
    say('Write some instructions first.', 'bad');
    return false;
  }
  if (!program.problems.length) return true;
  editor.markProblems(program.problems.map(({ index }) => index));
  say(program.problems.map(({ index, message: problem }) => `Error on ${lineLabel(index)}: ${problem}`).join('\n'), 'bad');
  return false;
}

function continueOrRestart() {
  if (machine.outcome) reset();
  if (!canStart()) return false;
  started = true;
  return true;
}

function stepOnce() {
  machine.step();
  showMachine({ flagChanges: true });
  if (!machine.outcome) return;
  halt();
  describeOutcome();
}

function step() {
  halt();
  if (!continueOrRestart()) return;
  stepOnce();
  if (!machine.outcome) say(`Next is ${lineLabel(machine.next)}.`);
}

function visualize() {
  if (activity === 'visualize') {
    pause();
    return;
  }
  halt();
  if (!continueOrRestart()) return;
  setActivity('visualize');
  say('Running step by step.');
  showMachine();
  scheduleVisualStep();
}

function scheduleVisualStep() {
  const timer = setTimeout(() => {
    stepOnce();
    if (activity === 'visualize') scheduleVisualStep();
  }, 1000 / stepsPerSecond());
  cancelActivity = () => clearTimeout(timer);
}

function run() {
  if (activity === 'run') {
    pause();
    return;
  }
  reset();
  if (!canStart()) return;
  started = true;
  setActivity('run');
  say('Running.');
  runSlice(createBrentLoopDetector(machine));
}

function runSlice(hasRepeated) {
  const deadline = performance.now() + RUN_SLICE_MS;
  do {
    for (let count = 0; count < STEPS_PER_CLOCK_CHECK; count += 1) {
      machine.step();
      if (machine.outcome) {
        halt();
        showMachine();
        describeOutcome();
        return;
      }
      if (hasRepeated()) {
        halt();
        showMachine();
        say(`Never halts: the program came back to ${lineLabel(machine.next)} with the same matches as before, so it repeats forever.`, 'warning');
        return;
      }
    }
  } while (performance.now() < deadline);
  showMachine();
  const frame = requestAnimationFrame(() => runSlice(hasRepeated));
  cancelActivity = () => cancelAnimationFrame(frame);
}

function showProgram() {
  for (const button of document.querySelectorAll('[data-version]')) {
    const chosen = button.dataset.version === state.version;
    button.setAttribute('aria-pressed', chosen);
  }
  for (const part of document.querySelectorAll('[data-only]')) part.hidden = part.dataset.only !== state.version;
  programMenu.show();
  loadProgram();
}

function showTab(name) {
  for (const tab of document.querySelectorAll('[data-tab]')) {
    const chosen = tab.dataset.tab === name;
    tab.setAttribute('aria-selected', chosen);
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !chosen;
  }
}

function startAndShowOutput(action) {
  return () => {
    showTab('output');
    action();
  };
}

runButton.addEventListener('click', startAndShowOutput(run));
visualizeButton.addEventListener('click', startAndShowOutput(visualize));
find('step').addEventListener('click', startAndShowOutput(step));
resetButton.addEventListener('click', reset);
speedInput.addEventListener('input', showSpeed);
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return;
  event.preventDefault();
  runButton.click();
});
for (const tab of document.querySelectorAll('[data-tab]')) tab.addEventListener('click', () => showTab(tab.dataset.tab));
for (const button of document.querySelectorAll('[data-version]')) {
  button.addEventListener('click', () => {
    state.version = button.dataset.version;
    save();
    showProgram();
  });
}

function showSpeed() {
  find('speed-value').textContent = `${stepsPerSecond()} ${stepsPerSecond() === 1 ? 'step' : 'steps'} per second`;
}

onSavedElsewhere((saved) => {
  const before = JSON.stringify(current());
  adoptPrograms(state, saved);
  if (JSON.stringify(current()) === before) programMenu.show();
  else showProgram();
});

enableSplitter({ handle: find('splitter'), workspace: find('workspace'), editorPane: find('editor-pane'), outputPane: find('output-pane') });
showSpeed();
showProgram();
