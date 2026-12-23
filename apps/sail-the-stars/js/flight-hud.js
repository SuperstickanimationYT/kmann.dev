import { createNavball, headingDegrees, pitchDegrees } from './navball.js';
import { PART_NAMES } from './part-names.js';
import { paletteIcon } from './rocket-editor.js';
import { describeForwardStep, FORWARD_STEPS, forwardStep, paused, setForwardStep, togglePause } from './sim-clock.js';
import { touchScreen } from './touch-controls.js';

const FOLDS_STORAGE_KEY = 'sail-the-stars-flight-folds';
const THROTTLE_SLIDER_KEYS = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 };

function recallFolds() {
  const unfolded = { timeWarp: true, stages: !touchScreen.matches };
  try {
    return { ...unfolded, ...JSON.parse(localStorage.getItem(FOLDS_STORAGE_KEY) ?? '{}') };
  } catch {
    return unfolded;
  }
}

function keepFolds(folds) {
  try {
    localStorage.setItem(FOLDS_STORAGE_KEY, JSON.stringify(folds));
  } catch {}
}

const element = (tag, className, textContent = '') => Object.assign(document.createElement(tag), { className, textContent });

function partsByType(parts) {
  const counts = new Map();
  for (const { type, copies } of parts) counts.set(type, (counts.get(type) ?? 0) + copies);
  return [...counts];
}

function stageCard({ parts, burnAfter }, position) {
  const card = element('li', 'fh-stage-card');
  card.append(element('strong', 'fh-stage-card-name', position ? `Stage ${position + 1}` : 'Next'));
  const icons = element('span', 'fh-stage-card-parts');
  for (const [type, copies] of partsByType(parts)) {
    const part = element('span', 'fh-stage-card-part');
    part.title = PART_NAMES[type];
    part.append(paletteIcon(type), element('small', '', copies > 1 ? `×${copies}` : ''));
    icons.append(part);
  }
  card.append(icons, element('span', 'fh-stage-card-burn', burnAfter ? `then ${burnAfter}` : 'then no burn'));
  card.setAttribute('aria-label', `${position ? `Stage ${position + 1}` : 'Next stage'}: ${partsByType(parts).map(([type, copies]) => `${PART_NAMES[type]}${copies > 1 ? ` ×${copies}` : ''}`).join(', ')}, ${burnAfter ? `then ${burnAfter}` : 'then no burn'}`);
  return card;
}

export function createFlightHud(root, { fireNextStage, toggleEngines, toggleSas, setThrottle, stepThrottle, openTimePanel, runToDay, formatDate }) {
  const $ = (selector) => root.querySelector(selector);
  const navball = createNavball($('[data-navball]'));
  const timeWarp = { fold: $('[data-time-warp-fold]'), body: $('[data-time-warp-body]'), pause: $('[data-time-warp-pause]'), rate: $('[data-time-warp-rate]'), rateName: $('[data-time-warp-rate-name]'), date: $('[data-time-warp-date]'), toDay: $('[data-time-warp-day]') };
  const stages = { fold: $('[data-stages-fold]'), body: $('[data-stages-body]'), now: $('[data-stages-now]'), list: $('[data-stages-list]'), fire: $('[data-stages-fire]'), fireNow: $('[data-stage-now]') };
  const readouts = { altitude: $('[data-flight-altitude]'), speed: $('[data-flight-speed]'), speedFrame: $('[data-flight-speed-frame]'), deltaV: $('[data-flight-delta-v]'), power: $('[data-flight-power]'), rcs: $('[data-flight-rcs]'), notice: $('[data-flight-notice]'), attitude: $('[data-flight-attitude]') };
  const throttle = { slider: $('[data-throttle-slider]'), track: $('[data-throttle-slider] .fh-throttle-track'), fill: $('[data-throttle-fill]'), name: $('[data-throttle-name]'), lamp: $('[data-engines-lamp]') };
  const sasButton = $('[data-sas]');
  sasButton.addEventListener('click', toggleSas);
  throttle.lamp.addEventListener('click', toggleEngines);
  wireThrottle();
  const folds = recallFolds();
  let stagesShown = '';
  let draggingRate = false;

  timeWarp.rate.max = String(FORWARD_STEPS);

  function setText(target, text) {
    if (target.textContent !== text) target.textContent = text;
  }

  function showFold(button, body, open) {
    button.setAttribute('aria-expanded', String(open));
    body.hidden = !open;
  }

  function fold(name, button, body) {
    folds[name] = !folds[name];
    keepFolds(folds);
    showFold(button, body, folds[name]);
  }

  showFold(timeWarp.fold, timeWarp.body, folds.timeWarp);
  showFold(stages.fold, stages.body, folds.stages);
  timeWarp.fold.addEventListener('click', () => fold('timeWarp', timeWarp.fold, timeWarp.body));
  stages.fold.addEventListener('click', () => fold('stages', stages.fold, stages.body));
  timeWarp.pause.addEventListener('click', togglePause);
  timeWarp.rate.addEventListener('input', () => setForwardStep(Number(timeWarp.rate.value)));
  timeWarp.rate.addEventListener('pointerdown', () => (draggingRate = true));
  for (const type of ['pointerup', 'pointercancel', 'blur']) timeWarp.rate.addEventListener(type, () => (draggingRate = false));
  timeWarp.date.addEventListener('click', openTimePanel);
  timeWarp.toDay.addEventListener('click', runToDay);
  stages.fire.addEventListener('click', fireNextStage);
  stages.fireNow.addEventListener('click', fireNextStage);

  function showTimeWarp({ simMs, waitsForDay }) {
    const step = Math.max(0, forwardStep());
    if (!draggingRate && timeWarp.rate.value !== String(step)) timeWarp.rate.value = String(step);
    setText(timeWarp.rateName, describeForwardStep(step));
    setText(timeWarp.pause, paused() ? '▶' : '❚❚');
    timeWarp.pause.setAttribute('aria-label', paused() ? 'Play' : 'Pause');
    setText(timeWarp.date, formatDate(simMs));
    timeWarp.toDay.hidden = !waitsForDay;
  }

  function showStages({ ahead, nowBurn, dropsSpentEngines }) {
    const key = JSON.stringify(ahead);
    if (key !== stagesShown) {
      stagesShown = key;
      stages.list.replaceChildren(...ahead.map(stageCard));
    }
    const withoutBurn = dropsSpentEngines ? 'Next stage drops empty engines: fire it now' : 'No burn left before the next stage';
    setText(stages.now, nowBurn ? `This burn: ${nowBurn}` : withoutBurn);
    stages.fire.disabled = !ahead.length;
    stages.fireNow.disabled = !ahead.length;
  }

  function showReadouts({ altitude, speed, speedFrame, deltaV, power, rcs, notice, attitude, horizon, spin }) {
    setText(readouts.altitude, altitude);
    setText(readouts.speed, speed);
    setText(readouts.speedFrame, speedFrame);
    setText(readouts.deltaV, deltaV);
    setText(readouts.power, power);
    readouts.power.parentElement.hidden = !power;
    setText(readouts.rcs, rcs);
    readouts.rcs.parentElement.hidden = !rcs;
    setText(readouts.notice, notice);
    readouts.notice.hidden = !notice;
    const spinning = spin.degreesPerS >= 1 ? ` · spin ${Math.round(spin.degreesPerS)}°/s` : '';
    setText(readouts.attitude, `${Math.round(headingDegrees(attitude.forward, horizon)).toString().padStart(3, '0')}° · ${Math.round(pitchDegrees(attitude.forward, horizon))}° up${spinning}`);
    sasButton.setAttribute('aria-pressed', String(spin.sas));
  }

  function wireThrottle() {
    const shareAt = (clientY) => {
      const { top, height } = throttle.track.getBoundingClientRect();
      return (top + height - clientY) / height;
    };
    throttle.slider.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      setThrottle(shareAt(event.clientY));
      throttle.slider.setPointerCapture(event.pointerId);
    });
    throttle.slider.addEventListener('pointermove', (event) => {
      if (throttle.slider.hasPointerCapture(event.pointerId)) setThrottle(shareAt(event.clientY));
    });
    throttle.slider.addEventListener('keydown', (event) => {
      const steps = THROTTLE_SLIDER_KEYS[event.key];
      if (!steps) return;
      event.preventDefault();
      event.stopPropagation();
      stepThrottle(steps);
    });
  }

  function showThrottle({ share, enginesOn, firing }) {
    const percent = Math.round(share * 100);
    throttle.fill.style.height = `${percent}%`;
    setText(throttle.name, `${percent}%`);
    if (throttle.slider.getAttribute('aria-valuenow') !== String(percent)) throttle.slider.setAttribute('aria-valuenow', String(percent));
    throttle.lamp.classList.toggle('fh-engines-lit', firing);
    throttle.lamp.classList.toggle('fh-engines-armed', enginesOn && !firing);
    if (throttle.lamp.getAttribute('aria-pressed') !== String(enginesOn)) throttle.lamp.setAttribute('aria-pressed', String(enginesOn));
  }

  return {
    show(flight) {
      root.hidden = false;
      showTimeWarp(flight);
      showStages(flight.stages);
      showReadouts(flight);
      showThrottle(flight.throttle);
      navball.draw(flight.attitude, flight.horizon, flight.markers);
    },
    hide() {
      root.hidden = true;
    },
  };
}
