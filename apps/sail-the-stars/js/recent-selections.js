const STORAGE_KEY = 'sail-the-stars-recent-selections';
const KEPT = 10;

export function recentSelections() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export function rememberSelection(entry) {
  const kept = [entry, ...recentSelections().filter(({ id }) => id !== entry.id)].slice(0, KEPT);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(kept));
  } catch {}
  return kept;
}
