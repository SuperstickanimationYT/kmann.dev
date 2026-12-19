export const OFF_BOARD = 255;
export const UNDECIDED = 255;
const DENSE_KEYS = 1 << 22;

export const mod = (value, size) => ((value % size) + size) % size;

export function stepWindows(padded, rule, length) {
  const { span, states, pow, dense } = rule;
  const next = new Uint8Array(length);
  let key = 0;
  for (let j = 0; j < span; j += 1) key = key * states + padded[j];
  for (let i = 0; i < length; i += 1) {
    if (i) key = (key - padded[i - 1] * pow) * states + padded[i + span - 1];
    const known = dense ? dense[key] : UNDECIDED;
    next[i] = known === UNDECIDED ? rule.next(key) : known;
  }
  return next;
}

export function stepLineCycle(cells, rule) {
  const size = cells.length;
  const reach = rule.radius;
  const padded = Uint8Array.from({ length: size + 2 * reach }, (_, i) => cells[mod(i - reach, size)]);
  return stepWindows(padded, rule, size);
}

export function stepPlaneTile(cells, width, height, rule) {
  const { offsets, weights, selfWeight } = rule;
  const next = new Uint8Array(cells.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let key = cells[y * width + x] * selfWeight;
      for (const [dx, dy] of offsets) key += weights[cells[mod(y + dy, height) * width + mod(x + dx, width)]];
      next[y * width + x] = rule.next(key);
    }
  }
  return next;
}

export function emptyBackground(rule) {
  const orbit = [0];
  let value = rule.next(rule.uniformKey(0));
  while (!orbit.includes(value)) {
    orbit.push(value);
    value = rule.next(rule.uniformKey(value));
  }
  return { width: 1, height: 1, phases: orbit.map((state) => Uint8Array.of(state)) };
}

export function lineWindow(period) {
  const width = period * Math.ceil(8 / period);
  return width > 16 ? period : width;
}

export function planeWindow(width, height) {
  const across = width * Math.ceil(3 / width);
  const down = height * Math.ceil(3 / height);
  return across * down > 20 ? [width, height] : [across, down];
}

class KeySet {
  constructor(size) {
    this.dense = size <= DENSE_KEYS ? new Uint8Array(size) : null;
    this.sparse = this.dense ? null : new Set();
  }

  add(key) {
    if (this.dense) this.dense[key] = 1;
    else this.sparse.add(key);
  }

  has(key) {
    return this.dense ? this.dense[key] === 1 : this.sparse.has(key);
  }
}

export function lineWindowTable({ width: period, phases }, base) {
  const span = lineWindow(period);
  const keys = new KeySet(base ** span);
  for (const phase of phases) {
    for (let start = 0; start < period; start += 1) {
      let key = 0;
      for (let offset = 0; offset < span; offset += 1) key = key * base + phase[(start + offset) % period];
      keys.add(key);
    }
  }
  return { span, base, keys };
}

export function planeWindowTable({ width, height, phases }, base) {
  const [across, down] = planeWindow(width, height);
  const keys = new KeySet(base ** (across * down));
  for (const phase of phases) {
    for (let oy = 0; oy < height; oy += 1) {
      for (let ox = 0; ox < width; ox += 1) {
        let key = 0;
        for (let dy = 0; dy < down; dy += 1) {
          for (let dx = 0; dx < across; dx += 1) {
            key = key * base + phase[((oy + dy) % height) * width + ((ox + dx) % width)];
          }
        }
        keys.add(key);
      }
    }
  }
  return { across, down, base, keys };
}
