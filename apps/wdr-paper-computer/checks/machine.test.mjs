import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseProgram } from '../js/language.js';
import { createBrentLoopDetector, createMachine } from '../js/machine.js';
import { restoreState } from '../js/store.js';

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

for (const { version, source, starts } of restoreState(null).programs) {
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

test('isz skips one line only when the register holds exactly 0', () => {
  const source = 'isz 1\ninc 2\ninc 3\nstp';
  assert.deepEqual(finish(source, 'original', [0]).registers, [0, 0, 1, 0]);
  assert.deepEqual(finish(source, 'original', [1]).registers, [1, 1, 1, 0]);
  assert.deepEqual(finish(source, 'original', [-1]).registers, [-1, 1, 1, 0]);
});

test('isn skips one line only when the register is negative', () => {
  const source = 'isn 1\ninc 2\ninc 3\nstp';
  assert.deepEqual(finish(source, 'kmann314', [-1]).registers, [-1, 0, 1, 0]);
  assert.deepEqual(finish(source, 'kmann314', [0]).registers, [0, 1, 1, 0]);
  assert.deepEqual(finish(source, 'kmann314', [1]).registers, [1, 1, 1, 0]);
});

test('isn belongs to kmann314 only', () => {
  assert.deepEqual(parseProgram('isn 1\nstp', 'original').problems, [{ index: 0, message: 'isn only works in the kmann314 version.' }]);
  assert.match(parseProgram('add 1', 'original').problems[0].message, /Use inc, dec, isz, jmp or stp\.$/);
  assert.match(parseProgram('add 1', 'kmann314').problems[0].message, /Use inc, dec, isz, isn, jmp or stp\.$/);
});

const MOVE_POSITIVE_ONLY = 'isz 1\njmp 2\nstp\ndec 1\ninc 2\njmp -5';
const MOVE_ANY_SIGN = `isn 1
jmp 7
#negative
isz 1
jmp 2
stp
inc 1
dec 2
jmp -5
#positive
isz 1
jmp 2
stp
dec 1
inc 2
jmp -5`;
const MOVE_ANY_SIGN_FASTER = `isn 1
jmp 6
#negative
inc 1
dec 2
isz 1
jmp -3
stp
#zero or positive
jmp 3
dec 1
inc 2
isz 1
jmp -3
stp`;

test('moving a negative register without isn runs away from 0', () => {
  assert.deepEqual(finish(MOVE_POSITIVE_ONLY, 'kmann314', [3, 4]).registers, [0, 7, 0, 0]);
  const { outcome, registers } = finish(MOVE_POSITIVE_ONLY, 'kmann314', [-3, 4]);
  assert.equal(outcome, null);
  assert.ok(registers[0] < -1000);
});

for (const [name, source] of Object.entries({ MOVE_ANY_SIGN, MOVE_ANY_SIGN_FASTER })) {
  test(`${name} moves every count from -9 to 9`, () => {
    for (let moved = -9; moved <= 9; moved += 1) {
      for (const already of [-4, 0, 4]) {
        const { registers, outcome } = finish(source, 'kmann314', [moved, already]);
        assert.equal(outcome.kind, 'stopped');
        assert.equal(registers[0], 0);
        assert.equal(registers[1], moved + already);
      }
    }
  });
}

test('dec takes a register below 0 and inc brings it back', () => {
  const { outcome, registers } = finish('dec 3\ndec 3\ninc 3\ninc 4\nstp', 'original', [0, 0, 0, -1]);
  assert.equal(outcome.kind, 'stopped');
  assert.deepEqual(registers, [0, 0, -1, 0]);
});

test('a loop that keeps shrinking is not called a repeat', () => {
  assert.equal(finish('dec 1\njmp 1', 'original').repeats, false);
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
