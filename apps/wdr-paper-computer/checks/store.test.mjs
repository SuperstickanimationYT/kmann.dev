import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backupText, createProgram, deleteProgram, openProgram, restoreBackup, restoreState, selectProgram } from '../js/store.js';

const summary = ({ programs }) => programs.map(({ version, name, source }) => [version, name, source]);

function stateWith(...programs) {
  return restoreState({ version: 'original', programs });
}

test('a first visit opens an example in each version', () => {
  assert.deepEqual(restoreState(null).programs.map(({ version, name }) => [version, name]), [['original', 'Addition'], ['kmann314', 'Addition']]);
});

test('saved programs come back unchanged', () => {
  const state = restoreState(null);
  createProgram(state);
  Object.assign(openProgram(state), { name: 'Double', source: 'inc 1\nstp', starts: [3] });
  assert.deepEqual(restoreState(JSON.parse(JSON.stringify(state))), state);
});

test('damaged entries are dropped without losing the rest', () => {
  const state = stateWith(null, { version: 'basic', source: '' }, { version: 'original', name: 'Good', source: 'stp', starts: [1, -2, 'x', 1.5] });
  const [good] = state.programs;
  assert.equal(good.name, 'Good');
  assert.deepEqual(good.starts, [1, -2, 0, 0]);
  assert.equal(state.programs.length, 2);
});

test('new programs get names that are not taken', () => {
  const state = restoreState(null);
  createProgram(state);
  createProgram(state);
  assert.deepEqual(state.programs.slice(2).map(({ name }) => name), ['New program', 'New program 2']);
});

test('deleting the open program opens another of the same version', () => {
  const state = stateWith({ version: 'original', name: 'A', source: 'stp' }, { version: 'original', name: 'B', source: 'inc 1' });
  selectProgram(state, state.programs[1]);
  deleteProgram(state, openProgram(state));
  assert.equal(openProgram(state).name, 'A');
  deleteProgram(state, openProgram(state));
  assert.equal(openProgram(state).name, 'Addition');
});

test('a backup restores everything into an empty browser', () => {
  const original = stateWith({ version: 'original', name: 'A', source: 'stp' }, { version: 'kmann314', name: 'B', source: 'jmp 0' });
  const fresh = restoreState(null);
  assert.deepEqual(restoreBackup(fresh, backupText(original)), { added: 2, skipped: 0 });
  assert.deepEqual(summary(fresh).slice(2), summary(original));
});

test('restoring twice adds nothing the second time', () => {
  const state = stateWith({ version: 'original', name: 'A', source: 'stp' });
  assert.deepEqual(restoreBackup(state, backupText(state)), { added: 0, skipped: 2 });
});

test('restoring an older copy keeps the edited program', () => {
  const state = stateWith({ version: 'original', name: 'A', source: 'stp' });
  const backup = backupText(state);
  state.programs[0].source = 'inc 1\nstp';
  restoreBackup(state, backup);
  assert.deepEqual(summary(state).filter(([version]) => version === 'original'), [['original', 'A', 'inc 1\nstp'], ['original', 'A 2', 'stp']]);
});

test('files that are not backups are refused', () => {
  const state = restoreState(null);
  for (const text of ['hello', '{}', 'null', '[]']) assert.throws(() => restoreBackup(state, text));
  assert.equal(state.programs.length, 2);
});
