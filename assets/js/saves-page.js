import { appOwning, NOTICE_DISMISSED_KEY } from './saved-apps.js';
import { groupByApp, parseBackup, readSaves, restoreBackup, writeBackup } from './saves-backup.js';

const find = (selector) => document.querySelector(selector);
const list = find('[data-saved-apps]');
const empty = find('[data-no-saves]');
const backUpButton = find('[data-back-up]');
const fileInput = find('[data-restore-file]');
const confirmation = find('[data-confirm-restore]');
const backupDate = find('[data-backup-date]');
const backupApps = find('[data-backup-apps]');
const status = find('[data-saves-status]');

let chosen = null;

const say = (message) => (status.textContent = message);

function withoutNotice(saves) {
  const { [NOTICE_DISMISSED_KEY]: _, ...rest } = saves;
  return rest;
}

function listApps(element, saves) {
  const titles = [...groupByApp(saves, appOwning).keys()];
  element.replaceChildren(
    ...titles.sort((a, b) => a.localeCompare(b)).map((title) => {
      const item = document.createElement('li');
      item.textContent = title;
      return item;
    }),
  );
  return titles.length;
}

function showSaves() {
  const count = listApps(list, withoutNotice(readSaves(localStorage)));
  empty.hidden = count > 0;
  backUpButton.disabled = count === 0;
}

function forgetChoice() {
  chosen = null;
  fileInput.value = '';
  confirmation.hidden = true;
}

function backUp() {
  const now = new Date();
  const text = writeBackup(withoutNotice(readSaves(localStorage)), now.toISOString());
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = `kmann314-saves-${now.toLocaleDateString('sv')}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  say('Backup downloaded. Keep the file somewhere safe.');
}

async function chooseBackup() {
  const [file] = fileInput.files;
  confirmation.hidden = true;
  if (!file) return;
  chosen = parseBackup(await file.text());
  if (!chosen) {
    forgetChoice();
    say("That file isn't a backup from this site. Nothing was changed.");
    return;
  }
  say('');
  const date = new Date(chosen.savedAt);
  backupDate.textContent = Number.isNaN(date.getTime()) ? 'an unknown date' : date.toLocaleString();
  listApps(backupApps, chosen.saves);
  confirmation.hidden = false;
}

function restore() {
  const restored = restoreBackup(localStorage, chosen.saves, appOwning);
  forgetChoice();
  showSaves();
  say(restored ? 'Your saves are back. Open any app to carry on.' : "This browser doesn't have room for that backup. Nothing was changed.");
}

function start() {
  try {
    showSaves();
  } catch {
    say("This browser doesn't let sites save anything, so there is nothing to back up.");
    backUpButton.disabled = true;
    fileInput.disabled = true;
    return;
  }
  backUpButton.addEventListener('click', backUp);
  fileInput.addEventListener('change', chooseBackup);
  find('[data-restore]').addEventListener('click', restore);
  find('[data-cancel-restore]').addEventListener('click', forgetChoice);
  window.addEventListener('focus', showSaves);
}

start();
