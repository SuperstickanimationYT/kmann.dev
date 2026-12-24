import { MAX_REGISTERS } from './language.js';

const STORAGE_KEY = 'wdr-paper-computer:v1';
const BACKUP_LABEL = 'wdr-paper-computer';

const ADDITION_STARTS = [5, 4];

const EXAMPLES = {
  original: {
    name: 'Addition',
    source: `# Adds register 2 to register 1.
# Set the matches under Start, then press Run.

jmp 4
inc 1    # move one match over
dec 2
isz 2    # register 2 empty? skip the jump back
jmp 2
stp`,
    starts: ADDITION_STARTS,
  },
  kmann314: {
    name: 'Addition',
    source: `# Adds register 2 to register 1.
# Set the matches under Start, then press Run.

jmp 3
inc 1    # move one match over
dec 2
isz 2    # register 2 empty? skip the jump back
jmp -3
stp`,
    starts: ADDITION_STARTS,
  },
};

export const VERSIONS = Object.keys(EXAMPLES);

const uid = () => Math.random().toString(36).slice(2, 10);
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
const contentOf = ({ version, source, starts }) => JSON.stringify([version, source, starts]);

function readProgram(saved) {
  if (!VERSIONS.includes(saved?.version) || typeof saved.source !== 'string') return null;
  const starts = Array.isArray(saved.starts) ? saved.starts.slice(0, MAX_REGISTERS) : [];
  return {
    id: typeof saved.id === 'string' ? saved.id : uid(),
    version: saved.version,
    name: typeof saved.name === 'string' && saved.name.trim() ? saved.name : 'Untitled',
    source: saved.source.replace(/\r\n?/g, '\n'),
    starts: Array.from(starts, (value) => (isCount(value) ? value : 0)),
  };
}

const readPrograms = (saved) => (Array.isArray(saved) ? saved.map(readProgram).filter(Boolean) : []);

function unusedName(programs, version, wanted) {
  const taken = new Set(programs.filter((program) => program.version === version).map(({ name }) => name));
  if (!taken.has(wanted)) return wanted;
  let number = 2;
  while (taken.has(`${wanted} ${number}`)) number += 1;
  return `${wanted} ${number}`;
}

function openSomethingInEveryVersion(state) {
  for (const version of VERSIONS) {
    const candidates = state.programs.filter((program) => program.version === version);
    if (candidates.some(({ id }) => id === state.openIds[version])) continue;
    if (!candidates.length) {
      const example = { id: uid(), version, ...EXAMPLES[version], starts: [...EXAMPLES[version].starts] };
      state.programs.push(example);
      candidates.push(example);
    }
    state.openIds[version] = candidates[0].id;
  }
}

export function restoreState(saved) {
  const state = {
    version: VERSIONS.includes(saved?.version) ? saved.version : VERSIONS[0],
    openIds: { ...saved?.openIds },
    programs: readPrograms(saved?.programs),
  };
  openSomethingInEveryVersion(state);
  return state;
}

export function loadState() {
  try {
    return restoreState(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return restoreState(null);
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function onSavedElsewhere(listener) {
  window.addEventListener('storage', ({ key, newValue }) => {
    if (key === STORAGE_KEY && newValue) listener(restoreState(JSON.parse(newValue)));
  });
}

export function adoptPrograms(state, { programs }) {
  state.programs = programs;
  openSomethingInEveryVersion(state);
}

export const openProgram = (state) => state.programs.find(({ id }) => id === state.openIds[state.version]);

export function selectProgram(state, { id, version }) {
  state.version = version;
  state.openIds[version] = id;
}

export function createProgram(state) {
  const { programs, version } = state;
  const program = { id: uid(), version, name: unusedName(programs, version, 'New program'), source: '', starts: [] };
  programs.push(program);
  selectProgram(state, program);
}

export function deleteProgram(state, { id }) {
  state.programs = state.programs.filter((program) => program.id !== id);
  openSomethingInEveryVersion(state);
}

export function backupText({ programs }) {
  return JSON.stringify({ app: BACKUP_LABEL, programs: programs.map(({ id, ...program }) => program) }, null, 2);
}

export function restoreBackup(state, text) {
  const backup = JSON.parse(text);
  if (backup?.app !== BACKUP_LABEL) throw new Error('Not a WDR Paper Computer backup');
  const alreadyHere = new Set(state.programs.map(contentOf));
  const found = readPrograms(backup.programs);
  const missing = found.filter((program) => !alreadyHere.has(contentOf(program)));
  for (const program of missing) {
    state.programs.push({ ...program, id: uid(), name: unusedName(state.programs, program.version, program.name) });
  }
  return { added: missing.length, skipped: found.length - missing.length };
}
