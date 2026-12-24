import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseProgram } from '../js/language.js';
import { createBrentLoopDetector, createMachine } from '../js/machine.js';
import { loadState } from '../js/store.js';

const STEP_LIMIT = 10_000;

function finish(source, version, starts) {
  const program = parseProgram(source, version);
  assert.deepEqual(program.problems, []);
  const machine = createMachine(program, starts);
  const hasRepeated = createBrentLoopDetector(machine);
  while (!machine.outcome && machine.steps < STEP_LIMIT) {
    machine.step();
    if (!machine.outcome && hasRepeated()) return { ...machine, repeats: true };
  }
  return { ...machine, repeats: false };
}

const problemsIn = (source, version = 'original') => parseProgram(source, version).problems.map(({ index }) => index + 1);

for (const [version, { source, starts }] of Object.entries(loadState().programs)) {
  test(`the ${version} example adds 5 and 4 in 19 steps`, () => {
    const { registers, steps, outcome } = finish(source, version, starts);
    assert.deepEqual(registers, [9, 0, 0, 0]);
    assert.equal(steps, 19);
    assert.equal(outcome.kind, 'stopped');
  });

  test(`the ${version} example adds nothing when register 2 is empty`, () => {
    assert.deepEqual(finish(source, version, [7, 0]).registers, [7, 0, 0, 0]);
  });
}

test('jmp counts from line 1 in the original and from itself in kmann314', () => {
  const source = 'jmp 2\ninc 1\ninc 2\nstp';
  assert.deepEqual(finish(source, 'original').registers, [1, 1, 0, 0]);
  assert.deepEqual(finish(source, 'kmann314').registers, [0, 1, 0, 0]);
});

test('relative jmp 1 goes to the next line and jmp -1 to the one before', () => {
  assert.deepEqual(finish('jmp 1\ninc 1\nstp', 'kmann314').registers, [1, 0, 0, 0]);
  assert.deepEqual(finish('jmp 2\nstp\njmp -1', 'kmann314').outcome, { kind: 'stopped' });
});

test('relative jmp 0 never halts', () => {
  assert.equal(finish('jmp 0', 'kmann314').repeats, true);
});

test('a loop that keeps growing is not called a repeat', () => {
  const { repeats, steps } = finish('inc 1\njmp 1', 'original');
  assert.equal(repeats, false);
  assert.equal(steps, STEP_LIMIT);
});

test('a repeat is found after a run-up and across several lines', () => {
  assert.equal(finish('inc 1\ninc 1\ninc 2\ndec 2\njmp 3', 'original').repeats, true);
});

test('isz skips one line only when the register is empty', () => {
  const source = 'isz 1\ninc 2\ninc 3\nstp';
  assert.deepEqual(finish(source, 'original', [0]).registers, [0, 0, 1, 0]);
  assert.deepEqual(finish(source, 'original', [1]).registers, [1, 1, 1, 0]);
});

test('dec on an empty register ends with an error and leaves it at 0', () => {
  const { outcome, registers } = finish('dec 3\nstp', 'original');
  assert.deepEqual(outcome, { kind: 'empty-register', register: 3 });
  assert.deepEqual(registers, [0, 0, 0, 0]);
});

test('running past the last line ends the program', () => {
  assert.equal(finish('inc 1', 'original').outcome.kind, 'ran-off');
  assert.equal(finish('inc 1\nisz 2', 'original').outcome.kind, 'ran-off');
  assert.equal(finish('jmp 1', 'kmann314').outcome.kind, 'ran-off');
});

test('blank lines and comments get no line number', () => {
  const { rows } = parseProgram('# note\n\ninc 1 # more\n   \nSTOP', 'original');
  assert.deepEqual(rows.map(({ index }) => index), [null, null, 0, null, 1]);
});

test('there are 4 registers, or more when the program names a higher one', () => {
  assert.equal(parseProgram('stp', 'original').registerCount, 4);
  assert.equal(parseProgram('inc 7\nstp', 'original').registerCount, 7);
});

test('mistakes are reported on their own line', () => {
  assert.deepEqual(problemsIn('add 1\ninc\ninc x\ninc 0\ninc 65\nstp 1\ninc 1 2\nstp'), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(problemsIn('constructor 1'), [1]);
  assert.deepEqual(problemsIn('jmp 0\njmp 4\njmp 5'), [1, 3]);
  assert.deepEqual(problemsIn('jmp -1\njmp 2\njmp 2', 'kmann314'), [1, 3]);
});
