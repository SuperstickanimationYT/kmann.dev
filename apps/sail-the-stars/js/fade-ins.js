const FADE_IN_MS = 1500;

export function createFadeIns(now = () => performance.now()) {
  const arrivedAt = new Map();

  function share(name) {
    if (!arrivedAt.has(name)) return 0;
    const along = Math.min(1, (now() - arrivedAt.get(name)) / FADE_IN_MS);
    return along * along * (3 - 2 * along);
  }

  return { arrive: (name) => arrivedAt.set(name, now()), leave: (name) => arrivedAt.delete(name), share };
}
