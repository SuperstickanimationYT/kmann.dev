import { VERSIONS, backupText, createProgram, deleteProgram, openProgram, restoreBackup, selectProgram } from './store.js';

const VERSION_NAMES = { original: 'Original', kmann314: 'kmann314' };
const GAP_FROM_EDGE = 8;

function download(filename, text) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

const counted = (count) => `${count} ${count === 1 ? 'program' : 'programs'}`;

function askBrowserToKeepStorage() {
  navigator.storage?.persist?.().catch(() => {});
}

export function createProgramMenu({ menu, state, onOpen, onSave }) {
  const find = (name) => document.querySelector(`[data-${name}]`);
  const button = find('programs-button');
  const nameInput = find('program-name');
  const list = find('program-list');
  const notice = find('backup-notice');
  const fileInput = find('backup-file');

  function programButton(program) {
    const entry = document.createElement('button');
    entry.type = 'button';
    entry.textContent = program.name;
    if (program === openProgram(state)) entry.setAttribute('aria-current', 'true');
    entry.addEventListener('click', () => {
      selectProgram(state, program);
      onSave();
      onOpen();
      menu.hidePopover();
    });
    return entry;
  }

  function show() {
    const { name } = openProgram(state);
    find('open-program').textContent = name;
    if (document.activeElement !== nameInput) nameInput.value = name;
    list.replaceChildren(...VERSIONS.flatMap((version) => {
      const heading = document.createElement('h3');
      heading.textContent = VERSION_NAMES[version];
      return [heading, ...state.programs.filter((program) => program.version === version).map(programButton)];
    }));
  }

  function placeUnderButton() {
    const { left, bottom } = button.getBoundingClientRect();
    menu.style.left = `${Math.max(GAP_FROM_EDGE, Math.min(left, window.innerWidth - menu.offsetWidth - GAP_FROM_EDGE))}px`;
    menu.style.top = `${bottom}px`;
    menu.style.maxHeight = `${Math.max(240, window.innerHeight - bottom - GAP_FROM_EDGE)}px`;
  }

  menu.addEventListener('toggle', ({ newState }) => {
    if (newState !== 'open') return;
    notice.textContent = '';
    placeUnderButton();
  });

  nameInput.addEventListener('input', () => {
    openProgram(state).name = nameInput.value.trim() || 'Untitled';
    onSave();
    show();
  });
  nameInput.addEventListener('blur', show);
  nameInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    menu.hidePopover();
  });

  find('new-program').addEventListener('click', () => {
    createProgram(state);
    onSave();
    onOpen();
    askBrowserToKeepStorage();
    nameInput.focus();
    nameInput.select();
  });

  find('delete-program').addEventListener('click', () => {
    const program = openProgram(state);
    if (!window.confirm(`Delete "${program.name}"? You can't undo this.`)) return;
    deleteProgram(state, program);
    onSave();
    onOpen();
  });

  find('back-up').addEventListener('click', () => {
    download(`paper-computer-programs-${new Date().toLocaleDateString('sv')}.json`, backupText(state));
    askBrowserToKeepStorage();
    notice.textContent = `Backed up ${counted(state.programs.length)}.`;
  });

  find('restore').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const [file] = fileInput.files;
    if (!file) return;
    try {
      const { added, skipped } = restoreBackup(state, await file.text());
      onSave();
      show();
      notice.textContent = `Added ${counted(added)}.${skipped ? ` ${counted(skipped)} already here.` : ''}`;
    } catch {
      notice.textContent = "That file isn't a backup from this app.";
    }
    fileInput.value = '';
  });

  return { show };
}
