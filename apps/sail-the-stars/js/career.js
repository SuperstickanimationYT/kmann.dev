import { blueprintOf, formatMoney, launchPriceM, MADE_UP_UNLOCK_PRICES_M, toTenths } from './launch-cost.js';
import { PART_NAMES } from './part-names.js';
import { DEFAULT_DESIGN } from './rocket-stages.js';
import { openPanelWith } from './toggle-menu.js';

const STORAGE_KEY = 'sail-the-stars-career';
const KARMAN_LINE_KM = 100;
const MADE_UP_STARTING_FUND_M = 70;
const BASIC_ROCKET_PRICE_M = launchPriceM(DEFAULT_DESIGN.parts, false);
const MOST_BLUEPRINTS_KEPT = 50;

export const MISSIONS = [
  { key: 'space', rewardM: 10, name: 'Reach space', about: 'Climb past 100 km above Earth, the Kármán line.' },
  { key: 'orbitEarth', rewardM: 25, name: 'Orbit Earth', about: 'Coast on a path whose lowest point stays above the air.' },
  { key: 'comeHome', rewardM: 20, name: 'Come home', about: 'Land safely on Earth after reaching space.' },
  { key: 'photoMoon', rewardM: 20, name: 'Photograph the Moon', about: 'Launch, then take a LORRI picture with the Moon in it.' },
  { key: 'reachMoon', rewardM: 40, name: 'Reach the Moon', about: "Fly close enough that the Moon's gravity holds the rocket." },
  { key: 'orbitMoon', rewardM: 50, name: 'Orbit the Moon', about: 'Coast on a path whose lowest point clears the ground.' },
  { key: 'landMoon', rewardM: 80, name: 'Land on the Moon', about: 'Touch down slowly enough to survive.' },
  { key: 'moonAndBack', rewardM: 120, name: 'Moon and back', about: 'Land safely on Earth after landing on the Moon, in one flight.' },
  { key: 'orbitMars', rewardM: 120, name: 'Orbit Mars', about: 'Coast around Mars with the lowest point above its air.' },
  { key: 'landMars', rewardM: 160, name: 'Land on Mars', about: 'Touch down slowly enough to survive.' },
  { key: 'reachJupiter', rewardM: 200, name: 'Reach Jupiter', about: "Fly close enough that Jupiter's gravity holds the rocket." },
];

const ORBIT_MISSIONS = { Earth: 'orbitEarth', Moon: 'orbitMoon', Mars: 'orbitMars' };
const LANDING_MISSIONS = { Moon: 'landMoon', Mars: 'landMars' };
const ARRIVAL_MISSIONS = { Moon: 'reachMoon', Jupiter: 'reachJupiter' };

const rewardOf = (key) => MISSIONS.find((mission) => mission.key === key).rewardM;
const earnedBy = (keys) => keys.reduce((sum, key) => sum + rewardOf(key), 0);
const unlockCostM = (types) => types.reduce((sum, type) => sum + MADE_UP_UNLOCK_PRICES_M[type], 0);

function recallCareer() {
  let kept = {};
  try {
    kept = JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {};
  } catch {}
  const done = MISSIONS.map(({ key }) => key).filter((key) => kept.missions?.includes(key));
  const moneyM = Number.isFinite(kept.moneyM) ? kept.moneyM : MADE_UP_STARTING_FUND_M + earnedBy(done);
  const unlocked = Object.keys(MADE_UP_UNLOCK_PRICES_M).filter((type) => kept.unlocked?.includes(type));
  return { done: new Set(done), moneyM, flown: Array.isArray(kept.flown) ? kept.flown : [], unlocked: new Set(unlocked) };
}

function keepCareer({ done, moneyM, flown, unlocked }) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ missions: [...done], moneyM, flown, unlocked: [...unlocked] }));
  } catch {}
}

function missionItem({ key, name, about, rewardM }, done) {
  const item = document.createElement('li');
  item.classList.toggle('fh-mission-done', done.has(key));
  item.append(Object.assign(document.createElement('strong'), { textContent: name }), Object.assign(document.createElement('small'), { textContent: formatMoney(rewardM) }), Object.assign(document.createElement('span'), { textContent: about }));
  return item;
}

export function createCareer({ playing, openButton, panel, list, title, money, announce }) {
  const career = recallCareer();
  const { done, unlocked } = career;
  let flight = { fromPad: false, launched: false, marks: new Set() };

  const paying = () => playing() && flight.fromPad;
  const isLocked = (type) => type in MADE_UP_UNLOCK_PRICES_M && !unlocked.has(type);
  const lockedNames = (parts) => [...new Set(parts.map(({ type }) => type).filter(isLocked))].map((type) => PART_NAMES[type]).join(', ');

  function priceOfLaunch(parts) {
    const flownBefore = career.flown.includes(blueprintOf(parts));
    return { priceM: launchPriceM(parts, flownBefore), flownBefore };
  }

  const nextFlightFundM = () => (career.moneyM < BASIC_ROCKET_PRICE_M ? MADE_UP_STARTING_FUND_M : career.moneyM);
  const spendableOnPartsM = () => toTenths(Math.min(nextFlightFundM() - BASIC_ROCKET_PRICE_M, earnedBy([...done]) - unlockCostM([...unlocked])));

  function setMoney(moneyM) {
    career.moneyM = toTenths(moneyM);
    keepCareer(career);
    showMissions();
  }

  function refill() {
    const fundM = nextFlightFundM();
    if (fundM === career.moneyM) return '';
    setMoney(fundM);
    return `You had less than the default rocket's ${formatMoney(BASIC_ROCKET_PRICE_M)}, so your money is back up to ${formatMoney(fundM)}.`;
  }

  function describeUnlocks() {
    if (!Object.keys(MADE_UP_UNLOCK_PRICES_M).some(isLocked)) return '';
    const spareM = spendableOnPartsM();
    return spareM ? ` You can spend up to ${formatMoney(spareM)} on new parts where you build rockets.` : ' Money from missions also unlocks new parts.';
  }

  function showMissions() {
    title.textContent = `Missions: ${done.size} of ${MISSIONS.length} done`;
    money.textContent = `Money: ${formatMoney(career.moneyM)}. You pay when the rocket leaves the pad, half if you flew the same blueprint before.${describeUnlocks()}`;
    list.replaceChildren(...MISSIONS.map((mission) => missionItem(mission, done)));
  }

  const setOpen = openPanelWith(openButton, panel);

  function complete(keys) {
    const fresh = keys.filter((key) => playing() && flight.launched && !done.has(key));
    if (!fresh.length) return;
    for (const key of fresh) done.add(key);
    const rewardM = earnedBy(fresh);
    setMoney(career.moneyM + rewardM);
    const names = fresh.map((key) => MISSIONS.find((mission) => mission.key === key).name).join(', ');
    announce(`${fresh.length > 1 ? 'Missions' : 'Mission'} done: ${names}. You earned ${formatMoney(rewardM)}. ${done.size} of ${MISSIONS.length} missions done.`);
  }

  showMissions();

  return {
    close: () => setOpen(false),
    newFlight(fromPad) {
      flight = { fromPad, launched: false, marks: new Set() };
      return playing() && fromPad ? refill() : '';
    },
    flightToKeep: () => flight,
    resumeFlight(kept) {
      flight = kept;
    },
    costOf(parts) {
      if (!paying() || !parts.length) return null;
      const { priceM, flownBefore } = priceOfLaunch(parts);
      const fundM = nextFlightFundM();
      return { price: formatMoney(priceM), flownBefore, fund: formatMoney(fundM), refilled: fundM > career.moneyM, affordable: priceM <= fundM, locked: lockedNames(parts) };
    },
    lockOn(type) {
      if (!paying() || !isLocked(type)) return null;
      const priceM = MADE_UP_UNLOCK_PRICES_M[type];
      const missingM = priceM - spendableOnPartsM();
      return { price: formatMoney(priceM), affordable: missingM <= 0, missing: formatMoney(missingM) };
    },
    unlock(type) {
      const priceM = MADE_UP_UNLOCK_PRICES_M[type];
      const fundM = nextFlightFundM();
      unlocked.add(type);
      setMoney(fundM - priceM);
    },
    payForLaunch(parts) {
      if (!paying()) return { paid: true, news: '' };
      const locked = lockedNames(parts);
      if (locked) return { paid: false, news: `This rocket has locked parts: ${locked}. Unlock them or take them off where you build rockets.` };
      const { priceM } = priceOfLaunch(parts);
      if (priceM > career.moneyM) return { paid: false, news: `This rocket costs ${formatMoney(priceM)} to launch and you have ${formatMoney(career.moneyM)}. Build a cheaper one.` };
      flight.launched = true;
      const blueprint = blueprintOf(parts);
      career.flown = [...career.flown.filter((flown) => flown !== blueprint), blueprint].slice(-MOST_BLUEPRINTS_KEPT);
      setMoney(career.moneyM - priceM);
      return { paid: true, news: `Launch paid: ${formatMoney(priceM)}. ${formatMoney(career.moneyM)} left.` };
    },
    observe({ holder, altitudeKm, orbiting }) {
      const inSpace = holder === 'Earth' && altitudeKm >= KARMAN_LINE_KM;
      if (inSpace) flight.marks.add('space');
      complete([inSpace && 'space', ARRIVAL_MISSIONS[holder], orbiting && ORBIT_MISSIONS[holder]].filter(Boolean));
    },
    landed({ holder, survived }) {
      if (!survived) {
        flight.launched = false;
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
