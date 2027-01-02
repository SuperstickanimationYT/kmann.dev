import { siteGround } from './launch-site.js';
import { normalize } from './vectors.js';

const STORAGE_KEY = 'sail-the-stars-flight';
const SHAPE_VERSION = 1;

const onLaunchSite = (holder, localKm) => holder === 'Earth' && Boolean(localKm) && siteGround(normalize(localKm)) !== null;
const seatedAgain = (state) => (onLaunchSite(state.holder, state.landedKm) ? { ...state, beforeGroundMap: true } : state);

function movedToBuiltSite({ rocket, ...flight }) {
  const { state, launch, dropped } = rocket;
  return {
    ...flight,
    rocket: {
      ...rocket,
      state: seatedAgain(state),
      launch: launch && { ...launch, state: seatedAgain(launch.state) },
      dropped: dropped.filter((stage) => !onLaunchSite(stage.state.holder, stage.grounded?.centreKm)),
    },
  };
}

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
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: SHAPE_VERSION, launchSiteBuilt: true, flight }, packed));
  } catch {}
}

export function forgetFlight() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {}
}

export function keptFlight() {
  try {
    const { version, launchSiteBuilt, flight } = JSON.parse(localStorage.getItem(STORAGE_KEY), unpacked);
    if (version !== SHAPE_VERSION) return null;
    return launchSiteBuilt ? flight : movedToBuiltSite(flight);
  } catch {
    return null;
  }
}
