export const MAP_SLOTS = 6;
export const APPROACH_PIXELS = 4;

const EMPTY = { name: null, seenAt: -Infinity };

export const approachedMapped = (shown, pixelAngle) =>
  (shown ?? [])
    .filter(({ body }) => body.map)
    .map(({ body, offsetKm }) => ({ name: body.name, pixels: (2 * body.radiusKm) / Math.hypot(...offsetKm) / pixelAngle }))
    .filter(({ pixels }) => pixels >= APPROACH_PIXELS)
    .sort((a, b) => b.pixels - a.pixels)
    .map(({ name }) => name);

export function createMapSlots({ count = MAP_SLOTS, fetchMaps, upload, release, failed }) {
  const slots = Array.from({ length: count }, () => EMPTY);
  const unavailable = new Set();
  let frame = 0;

  const slotNamed = (name) => slots.findIndex((slot) => slot.name === name);
  const leastRecentlySeen = () => slots.reduce((oldest, slot, index) => (slot.seenAt < slots[oldest].seenAt ? index : oldest), 0);

  function claim(index, name) {
    if (slots[index].name) release(slots[index].name);
    return fill(index, name);
  }

  function fill(index, name) {
    const slot = { name, seenAt: frame };
    slots[index] = slot;
    return fetchMaps(name)
      .then((maps) => {
        if (slots[index] === slot) upload(index, name, maps);
      })
      .catch(() => {
        if (slots[index] !== slot) return;
        slots[index] = EMPTY;
        unavailable.add(name);
        failed(name);
      });
  }

  function approach(names) {
    frame += 1;
    for (const name of names) {
      if (unavailable.has(name)) continue;
      const held = slotNamed(name);
      if (held >= 0) {
        slots[held].seenAt = frame;
        continue;
      }
      const free = leastRecentlySeen();
      if (slots[free].seenAt === frame) return;
      claim(free, name);
    }
  }

  function ignoreFetching() {
    slots.forEach((slot, index) => {
      slots[index] = { ...slot };
    });
  }

  const refill = () => Promise.all(slots.map(({ name }, index) => name && fill(index, name)));

  return { approach, ignoreFetching, refill, failedFor: (name) => unavailable.has(name) };
}
