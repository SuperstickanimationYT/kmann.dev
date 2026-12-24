const STORAGE_KEY = 'wdr-paper-computer:v1';

const ADDITION_STARTS = [5, 4];

const EXAMPLES = {
  original: {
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

function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

function restoredProgram(saved, example) {
  return {
    source: typeof saved?.source === 'string' ? saved.source : example.source,
    starts: Array.isArray(saved?.starts) ? Array.from(saved.starts, (value) => (isCount(value) ? value : 0)) : [...example.starts],
  };
}

export function loadState() {
  const saved = readSaved();
  return {
    version: VERSIONS.includes(saved.version) ? saved.version : VERSIONS[0],
    programs: Object.fromEntries(VERSIONS.map((version) => [version, restoredProgram(saved.programs?.[version], EXAMPLES[version])])),
  };
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}
