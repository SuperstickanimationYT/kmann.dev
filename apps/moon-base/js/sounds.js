const FILES = {};
const sounds = Object.fromEntries(Object.entries(FILES).map(([name, file]) => [name, new Audio(`sounds/${file}`)]));
const { walk } = sounds;
if (walk) {
  walk.loop = true;
  walk.volume = 0.35;
}

export function playSound(name) {
  const sound = sounds[name]?.cloneNode();
  if (!sound) return;
  sound.volume = 0.6;
  sound.play().catch(() => {});
}

export function setWalking(walking) {
  if (!walk) return;
  if (walking && walk.paused) walk.play().catch(() => {});
  if (!walking && !walk.paused) walk.pause();
}
