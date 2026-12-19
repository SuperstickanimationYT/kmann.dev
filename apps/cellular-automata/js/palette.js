const EMPTY = '#06121f';
const EMPTY_DISTURBED = '#12304f';
const OUTSIDE = '#000000';
const GOLDEN_ANGLE = 137.508;

function hsl(hue, saturation, lightness) {
  const s = saturation / 100;
  const l = lightness / 100;
  const channel = (n) => {
    const k = (n + hue / 30) % 12;
    const value = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255).toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

const hueOf = (state) => (190 + (state - 1) * GOLDEN_ANGLE) % 360;

export function stateColour(state) {
  if (state === 0) return EMPTY;
  return state === 1 ? '#5fe3ff' : hsl(hueOf(state), 88, 64);
}

export function faintStateColour(state) {
  if (state === 0) return EMPTY;
  return state === 1 ? '#194a75' : hsl(hueOf(state), 50, 24);
}

export { EMPTY_DISTURBED, OUTSIDE };
