const STORAGE_KEY = 'sail-the-stars-career';
const KARMAN_LINE_KM = 100;

export const MISSIONS = [
  { key: 'space', name: 'Reach space', about: 'Climb past 100 km above Earth, the Kármán line.' },
  { key: 'orbitEarth', name: 'Orbit Earth', about: 'Coast on a path whose lowest point stays above the air.' },
  { key: 'comeHome', name: 'Come home', about: 'Land safely on Earth after reaching space.' },
  { key: 'photoMoon', name: 'Photograph the Moon', about: 'Take a LORRI picture with the Moon in it.' },
  { key: 'reachMoon', name: 'Reach the Moon', about: "Fly close enough that the Moon's gravity holds the rocket." },
  { key: 'orbitMoon', name: 'Orbit the Moon', about: 'Coast on a path whose lowest point clears the ground.' },
  { key: 'landMoon', name: 'Land on the Moon', about: 'Touch down slowly enough to survive.' },
  { key: 'moonAndBack', name: 'Moon and back', about: 'Land safely on Earth after landing on the Moon, in one flight.' },
  { key: 'orbitMars', name: 'Orbit Mars', about: 'Coast around Mars with the lowest point above its air.' },
  { key: 'landMars', name: 'Land on Mars', about: 'Touch down slowly enough to survive.' },
  { key: 'reachJupiter', name: 'Reach Jupiter', about: "Fly close enough that Jupiter's gravity holds the rocket." },
];

const ORBIT_MISSIONS = { Earth: 'orbitEarth', Moon: 'orbitMoon', Mars: 'orbitMars' };
const LANDING_MISSIONS = { Moon: 'landMoon', Mars: 'landMars' };
const ARRIVAL_MISSIONS = { Moon: 'reachMoon', Jupiter: 'reachJupiter' };

function recallDone() {
  try {
    const kept = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').missions;
    return new Set(MISSIONS.map(({ key }) => key).filter((key) => kept?.includes(key)));
  } catch {
    return new Set();
  }
}

function keepDone(done) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ missions: [...done] }));
  } catch {}
}

function missionItem({ key, name, about }, done) {
  const item = document.createElement('li');
  item.classList.toggle('fh-mission-done', done.has(key));
  item.append(Object.assign(document.createElement('strong'), { textContent: name }), Object.assign(document.createElement('span'), { textContent: about }));
  return item;
}

export function createCareer({ playing, openButton, panel, list, title, announce }) {
  const done = recallDone();
  let flight = { counts: false, marks: new Set() };

  function showMissions() {
    title.textContent = `Missions: ${done.size} of ${MISSIONS.length} done`;
    list.replaceChildren(...MISSIONS.map((mission) => missionItem(mission, done)));
  }

  function setOpen(open) {
    panel.hidden = !open;
    openButton.setAttribute('aria-expanded', String(open));
  }

  function complete(keys) {
    const fresh = keys.filter((key) => playing() && flight.counts && !done.has(key));
    if (!fresh.length) return;
    for (const key of fresh) done.add(key);
    keepDone(done);
    showMissions();
    const names = fresh.map((key) => MISSIONS.find((mission) => mission.key === key).name).join(', ');
    announce(`${fresh.length > 1 ? 'Missions' : 'Mission'} done: ${names}. ${done.size} of ${MISSIONS.length}.`);
  }

  openButton.addEventListener('click', () => setOpen(panel.hidden));
  showMissions();

  return {
    close: () => setOpen(false),
    newFlight(fromPad) {
      flight = { counts: fromPad, marks: new Set() };
    },
    observe({ holder, altitudeKm, orbiting }) {
      const inSpace = holder === 'Earth' && altitudeKm >= KARMAN_LINE_KM;
      if (inSpace) flight.marks.add('space');
      complete([inSpace && 'space', ARRIVAL_MISSIONS[holder], orbiting && ORBIT_MISSIONS[holder]].filter(Boolean));
    },
    landed({ holder, survived }) {
      if (!survived) {
        flight.counts = false;
        return;
      }
      if (LANDING_MISSIONS[holder]) flight.marks.add(LANDING_MISSIONS[holder]);
      const home = holder === 'Earth';
      complete([LANDING_MISSIONS[holder], home && flight.marks.has('space') && 'comeHome', home && flight.marks.has('landMoon') && 'moonAndBack'].filter(Boolean));
    },
    photographed(names) {
      if (names.includes('Moon')) complete(['photoMoon']);
    },
  };
}
