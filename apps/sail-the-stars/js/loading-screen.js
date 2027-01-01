const screen = document.querySelector('[data-loading]');
const text = screen.querySelector('[data-loading-text]');
const graphicsNote = screen.querySelector('[data-loading-graphics-note]');
const reloadButton = screen.querySelector('[data-loading-reload]');
const OFFER_RELOAD_AFTER_MS = 10000;
let startedAt = performance.now();
let offeringReload = 0;

const lockBehind = (locked) => [...screen.parentElement.children].forEach((other) => {
  if (other !== screen) other.inert = locked;
});

function offerReload(offered) {
  clearTimeout(offeringReload);
  reloadButton.hidden = !offered;
}

export function showShadersReady(ready, total) {
  offerReload(false);
  const seconds = Math.round((performance.now() - startedAt) / 1000);
  text.textContent = `Preparing the graphics: ${ready} of ${total} parts, ${seconds} s so far`;
}

export function showGraphicsLost() {
  startedAt = performance.now();
  graphicsNote.hidden = false;
  text.textContent = 'The browser took the graphics away. Waiting to get them back. Your game is on hold.';
  screen.hidden = false;
  lockBehind(true);
  offerReload(false);
  offeringReload = setTimeout(offerReload, OFFER_RELOAD_AFTER_MS, true);
}

export function showGraphicsGone(problem) {
  text.textContent = problem;
  offerReload(true);
}

export function showGroundComing() {
  text.textContent = 'Building the ground';
  graphicsNote.hidden = true;
  screen.hidden = false;
  lockBehind(true);
}

export const loadingShown = () => !screen.hidden;

export function hideLoading() {
  offerReload(false);
  lockBehind(false);
  screen.hidden = true;
}

reloadButton.addEventListener('click', () => window.location.reload());
