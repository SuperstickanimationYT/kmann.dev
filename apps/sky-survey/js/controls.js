import { clampedField, unproject, viewHoldingPointAt } from './sphere.js';

const WHEEL_ZOOM_PER_PIXEL = 0.0015;
const WHEEL_LINE_PIXELS = 16;
const KEY_PAN_FRACTION = 0.1;
const KEY_ZOOM = 1.25;
const CLICK_SLOP = 4;

export function attachControls(surface, { getView, setView, onHover, onClick, onGesture }) {
  const pointers = new Map();
  let grabbed = null;
  let pressedAt = null;
  const size = () => [surface.clientWidth, surface.clientHeight];
  const local = (event) => {
    const box = surface.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };

  function zoomAbout(factor, px, py) {
    const view = getView();
    const [width, height] = size();
    const target = unproject(view, width, height, px, py);
    const zoomed = { ...view, field: clampedField(view.field * factor) };
    setView(viewHoldingPointAt(zoomed, width, height, target, px, py));
  }

  function midpoint() {
    const points = [...pointers.values()];
    return [(points[0][0] + points[1][0]) / 2, (points[0][1] + points[1][1]) / 2, Math.hypot(points[0][0] - points[1][0], points[0][1] - points[1][1])];
  }

  function regrab() {
    const [width, height] = size();
    const at = pointers.size === 2 ? midpoint() : [...pointers.values()][0];
    grabbed = at && { target: unproject(getView(), width, height, at[0], at[1]), spread: at[2] };
  }

  surface.addEventListener('pointerdown', (event) => {
    surface.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, local(event));
    pressedAt = pointers.size === 1 ? local(event) : null;
    regrab();
    onGesture(true);
  });

  surface.addEventListener('pointermove', (event) => {
    const point = local(event);
    if (!pointers.has(event.pointerId)) {
      onHover(point[0], point[1]);
      return;
    }
    pointers.set(event.pointerId, point);
    if (pressedAt && Math.hypot(point[0] - pressedAt[0], point[1] - pressedAt[1]) > CLICK_SLOP) pressedAt = null;
    const [width, height] = size();
    if (pointers.size === 2) {
      const [mx, my, spread] = midpoint();
      const view = getView();
      const zoomed = { ...view, field: clampedField(view.field * (grabbed.spread / spread)) };
      setView(viewHoldingPointAt(zoomed, width, height, grabbed.target, mx, my));
      grabbed.spread = spread;
    } else if (pointers.size === 1 && grabbed) {
      setView(viewHoldingPointAt(getView(), width, height, grabbed.target, point[0], point[1]));
    }
  });

  const release = (event) => {
    if (!pointers.delete(event.pointerId)) return;
    if (pressedAt && pointers.size === 0) onClick(pressedAt[0], pressedAt[1]);
    pressedAt = null;
    regrab();
    if (pointers.size === 0) onGesture(false);
  };
  surface.addEventListener('pointerup', release);
  surface.addEventListener('pointercancel', release);
  surface.addEventListener('pointerleave', () => pointers.size === 0 && onHover(null, null));

  surface.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const pixels = event.deltaY * (event.deltaMode === 1 ? WHEEL_LINE_PIXELS : 1);
      const [px, py] = local(event);
      zoomAbout(Math.exp(pixels * WHEEL_ZOOM_PER_PIXEL), px, py);
    },
    { passive: false },
  );

  window.addEventListener('keydown', (event) => {
    if (event.target.closest?.('input, select, textarea')) return;
    const [width, height] = size();
    const pan = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (pan) {
      event.preventDefault();
      const view = getView();
      const centre = unproject(view, width, height, width / 2, height / 2);
      const step = KEY_PAN_FRACTION * width;
      setView(viewHoldingPointAt(view, width, height, centre, width / 2 - pan[0] * step, height / 2 - pan[1] * step));
    } else if (event.key === '+' || event.key === '=') {
      zoomAbout(1 / KEY_ZOOM, width / 2, height / 2);
    } else if (event.key === '-' || event.key === '_') {
      zoomAbout(KEY_ZOOM, width / 2, height / 2);
    }
  });
}
