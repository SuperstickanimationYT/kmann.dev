export const DEGREES = Math.PI / 180;
export const MIN_FIELD = DEGREES / 60;
export const MAX_FIELD = 180 * DEGREES;
const POLE_MARGIN = 1e-4;

export function fromRaDec(ra, dec) {
  return [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
}

export function toRaDec([x, y, z]) {
  const ra = Math.atan2(y, x);
  return { ra: ra < 0 ? ra + 2 * Math.PI : ra, dec: Math.asin(Math.max(-1, Math.min(1, z))) };
}

export function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function normalized(v) {
  const length = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / length, v[1] / length, v[2] / length];
}

export function angleBetween(a, b) {
  return Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
}

export function slerp(a, b, t) {
  const angle = angleBetween(a, b);
  if (angle < 1e-9) return a;
  const wa = Math.sin((1 - t) * angle) / Math.sin(angle);
  const wb = Math.sin(t * angle) / Math.sin(angle);
  return [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb];
}

export function eastAndNorth(ra, dec) {
  return {
    east: [-Math.sin(ra), Math.cos(ra), 0],
    north: [-Math.sin(dec) * Math.cos(ra), -Math.sin(dec) * Math.sin(ra), Math.cos(dec)],
  };
}

export function viewBasis({ ra, dec }) {
  const { east, north } = eastAndNorth(ra, dec);
  return { forward: fromRaDec(ra, dec), west: [-east[0], -east[1], 0], north };
}

export function pixelsPerStereoUnit(field, width) {
  return width / 2 / (2 * Math.tan(field / 4));
}

export function projector(view, width, height) {
  const { forward, west, north } = viewBasis(view);
  const scale = pixelsPerStereoUnit(view.field, width);
  return (v) => {
    const z = dot(v, forward);
    const stretch = 2 / Math.max(1 + z, 1e-6);
    return { x: width / 2 + dot(v, west) * stretch * scale, y: height / 2 - dot(v, north) * stretch * scale, z };
  };
}

function screenToLocal(view, width, height, px, py) {
  const scale = pixelsPerStereoUnit(view.field, width);
  const X = (px - width / 2) / scale;
  const Y = (height / 2 - py) / scale;
  const z = (4 - X * X - Y * Y) / (4 + X * X + Y * Y);
  return [(X * (1 + z)) / 2, (Y * (1 + z)) / 2, z];
}

export function unproject(view, width, height, px, py) {
  const [x, y, z] = screenToLocal(view, width, height, px, py);
  const { forward, west, north } = viewBasis(view);
  return [0, 1, 2].map((i) => x * west[i] + y * north[i] + z * forward[i]);
}

export function viewRadius(view, width, height) {
  const { forward } = viewBasis(view);
  return Math.max(...[[0, 0], [width, 0], [0, height], [width, height]].map(([x, y]) => angleBetween(forward, unproject(view, width, height, x, y))));
}

export function clampedDec(dec) {
  return Math.max(-Math.PI / 2 + POLE_MARGIN, Math.min(Math.PI / 2 - POLE_MARGIN, dec));
}

export function viewHoldingPointAt(view, width, height, target, px, py) {
  const [x, y, z] = screenToLocal(view, width, height, px, py);
  const reach = Math.hypot(y, z);
  const phase = Math.atan2(z, y);
  const offset = Math.acos(Math.max(-1, Math.min(1, target[2] / reach)));
  const candidates = [phase + offset, phase - offset].map((dec) => Math.atan2(Math.sin(dec), Math.cos(dec)));
  const dec = clampedDec(candidates.reduce((best, d) => (Math.abs(d - view.dec) < Math.abs(best - view.dec) ? d : best)));
  const qx = -y * Math.sin(dec) + z * Math.cos(dec);
  const qy = -x;
  const ra = Math.atan2(target[1], target[0]) - Math.atan2(qy, qx);
  return { ...view, ra: (ra + 4 * Math.PI) % (2 * Math.PI), dec };
}

export function clampedField(field) {
  return Math.max(MIN_FIELD, Math.min(MAX_FIELD, field));
}
