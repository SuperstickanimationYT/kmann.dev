const FORMAT = 'kmann314-saves';
const VERSION = 1;
const OTHER_SETTINGS = 'Other settings';

export function readSaves(storage) {
  return Object.fromEntries(Object.keys(storage).map((key) => [key, storage.getItem(key)]));
}

export function groupByApp(saves, appOwning) {
  const groups = new Map();
  for (const key of Object.keys(saves)) {
    const title = appOwning(key) ?? OTHER_SETTINGS;
    groups.set(title, [...(groups.get(title) ?? []), key]);
  }
  return groups;
}

export function writeBackup(saves, savedAt) {
  return JSON.stringify({ format: FORMAT, version: VERSION, savedAt, saves });
}

export function parseBackup(text) {
  let backup = null;
  try {
    backup = JSON.parse(text);
  } catch {
    return null;
  }
  if (backup?.format !== FORMAT || backup.version !== VERSION || Array.isArray(backup.saves)) return null;
  if (!backup.saves || !Object.values(backup.saves).every((value) => typeof value === 'string')) return null;
  return { savedAt: backup.savedAt, saves: backup.saves };
}

function replaceAll(storage, saves) {
  storage.clear();
  for (const [key, value] of Object.entries(saves)) storage.setItem(key, value);
}

export function restoreBackup(storage, saves, appOwning) {
  const before = readSaves(storage);
  const restored = new Set(Object.keys(saves).map(appOwning).filter(Boolean));
  const kept = Object.entries(before).filter(([key]) => !restored.has(appOwning(key)));
  try {
    replaceAll(storage, { ...Object.fromEntries(kept), ...saves });
    return true;
  } catch {
    replaceAll(storage, before);
    return false;
  }
}
