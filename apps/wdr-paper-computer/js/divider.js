const MIN_WIDTH = 250;
const MAX_SHARE = 0.6;
const KEY_STEP = 24;

export function enableDivider({ handle, workspace, sidePane }) {
  function widenTo(wanted) {
    const width = Math.round(Math.max(MIN_WIDTH, Math.min(wanted, workspace.clientWidth * MAX_SHARE)));
    workspace.style.setProperty('--side-width', `${width}px`);
    handle.setAttribute('aria-valuetext', `Registers ${width} pixels wide`);
  }

  handle.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', (event) => {
    if (handle.hasPointerCapture(event.pointerId)) widenTo(workspace.getBoundingClientRect().right - event.clientX);
  });
  handle.addEventListener('keydown', (event) => {
    const direction = { ArrowLeft: 1, ArrowRight: -1 }[event.key];
    if (direction) widenTo(sidePane.offsetWidth + direction * KEY_STEP);
  });
}
