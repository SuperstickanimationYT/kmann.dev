const STORAGE_KEY = 'sail-the-stars-flight';
const SHAPE_VERSION = 1;

const packed = (key, value) => {
  if (value instanceof Map) return { $map: [...value] };
  return value instanceof Set ? { $set: [...value] } : value;
};

const unpacked = (key, value) => {
  if (value?.$map) return new Map(value.$map);
  return value?.$set ? new Set(value.$set) : value;
};

export function keepFlight(flight) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: SHAPE_VERSION, flight }, packed));
  } catch {}
}

export function forgetFlight() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {}
}

export function keptFlight() {
  try {
    const { version, flight } = JSON.parse(localStorage.getItem(STORAGE_KEY), unpacked);
    return version === SHAPE_VERSION ? flight : null;
  } catch {
    return null;
  }
}
