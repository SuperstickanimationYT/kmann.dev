const MIN_PERCENT = 25;
const MAX_PERCENT = 75;
const KEY_STEP = 3;

export function enableSplitter({ handle, workspace, editorPane, outputPane }) {
  let percent = 50;

  function resizeTo(wanted) {
    percent = Math.min(MAX_PERCENT, Math.max(MIN_PERCENT, wanted));
    workspace.style.setProperty('--editor-share', `${percent}fr`);
    workspace.style.setProperty('--output-share', `${100 - percent}fr`);
    handle.setAttribute('aria-valuenow', Math.round(percent));
  }

  handle.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', (event) => {
    if (!handle.hasPointerCapture(event.pointerId)) return;
    const left = editorPane.getBoundingClientRect().left;
    const right = outputPane.getBoundingClientRect().right;
    resizeTo(((event.clientX - left) / (right - left)) * 100);
  });
  handle.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') resizeTo(percent - KEY_STEP);
    if (event.key === 'ArrowRight') resizeTo(percent + KEY_STEP);
  });
}
