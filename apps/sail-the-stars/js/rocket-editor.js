import { createDeltaVMapView } from './delta-v-map-view.js';
import { paintPart, paintShroud, partBox } from './part-art.js';
import { formatMoney, MADE_UP_PRICES_M } from './launch-cost.js';
import { noTankNews, PART_NAMES } from './part-names.js';
import { activatedByStaging, assemble, centresRightOfAxis, copiesInRing, DEFAULT_DESIGN, engineAt, enginesWithoutTank, isEngine, partContents, PARTS, rectAt, rectOf, rectsOf, resizable, restingYOn, rounded, settled, shroudRectsOf, specOf, SQUARE_M, STANDARD_GRAVITY, stageSummaries, SYMMETRIES, tankLengthNear, touching, withShrouds } from './rocket-stages.js';

const PART_GROUPS = [
  { name: 'Command', types: ['capsule', 'reactionWheel'] },
  { name: 'Recovery', types: ['parachute', 'heatShield', 'legs'] },
  { name: 'Fuel tanks', types: ['tank', 'storableTank'] },
  { name: 'Engines', types: ['engine', 'vacuumEngine', 'heavyEngine', 'storableEngine'] },
  { name: 'Separators', types: ['separator', 'sideSeparator'] },
  { name: 'Aerodynamics', types: ['nosecone', 'fins'] },
  { name: 'Power', types: ['solarPanel', 'battery', 'rtg'] },
  { name: 'Communications', types: ['antenna'] },
  { name: 'Science', types: ['telescope'] },
];

const BLUEPRINT = {
  paper: '#0a2c52',
  minor: 'rgba(160, 205, 255, 0.1)',
  major: 'rgba(160, 205, 255, 0.26)',
  axis: 'rgba(160, 205, 255, 0.55)',
  line: '#e6f1ff',
  chosen: '#7cc4ff',
  loose: '#ffae8a',
  blocked: '#ff6b5c',
};

const SNAP_PIXELS = 14;
const SNAP_STEP_M = { across: SQUARE_M / 2, up: SQUARE_M };
const MAJOR_SQUARES = 5;
const SMALLEST_VIEW_M = 30;
const FEWEST_PIXELS_PER_M = 1;
const MOST_PIXELS_PER_M = 160;
const MINOR_LINES_FROM_PIXELS = 5;
const ZOOM_STEP = 1.4;
const WHEEL_ZOOM_RATE = 0.0015;
const GHOST_OPACITY = 0.7;
const SYMMETRY_ICON = { size: 32, rocketRadius: 6.5, ringRadius: 11.5, copyRadius: 3.2 };
const AXIS_ICON = { size: 32, ringRadius: 10, boosterRadius: 3, boosterRingRadius: 5.4 };
const MADE_UP_FIRST_BOOSTER_RING = 6;
const VIEW_MARGIN_M = 8;
const DRAG_START_PIXELS = 4;
const TOUCHING_M = 0.01;
const PALETTE_ICON_PX = 34;
const COPY_LABEL_GAP_PX = 4;
const COPY_LABEL_HEIGHT_PX = 14;
const HANDLE = { widthPx: 24, heightPx: 8, reachPx: 16 };
const DOUBLE_TAP_MS = 400;
const MOST_UNDO_STEPS = 200;

const overlapping = (p, q) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > TOUCHING_M && Math.min(p.top, q.top) - Math.max(p.bottom, q.bottom) > TOUCHING_M;

const copiesDrawn = (part) => centresRightOfAxis(part).flatMap((x, k) => (part.copies > 1 ? [{ x, mirrored: k === 1 }, { x: -x, mirrored: k === 0 }] : [{ x, mirrored: false }]));
const drawnRects = (part) => copiesDrawn(part).map(({ x }) => rectAt(part, x));
const aroundRocket = (part) => part.copies > 1 && !part.around;
const isBooster = (part) => aroundRocket(part) && specOf(part).widthM >= PARTS.tank.widthM;
const sharesColumn = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > TOUCHING_M;
const crossing = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

function problemWith(placed, others) {
  const { widthM } = specOf(placed);
  const { x, copies, around } = placed;
  const inRing = copiesInRing(placed);
  const gapBetween = (radiusM, count) => 2 * radiusM * Math.sin(Math.PI / count);
  if (copies > 1 && gapBetween(x, inRing) < widthM - TOUCHING_M) return `Too close to the middle for ${inRing} around.`;
  if (around && gapBetween(around.x, around.copies) < 2 * x + widthM - TOUCHING_M) return 'It would run into the next booster.';
  const hit = others.some((other) => drawnRects(other).some((rect) => rectsOf(placed).some((own) => overlapping(own, rect))));
  return hit ? 'It would overlap another part.' : null;
}

function nearest(value, options, reach, stepM) {
  const best = options.reduce((closest, option) => (Math.abs(option - value) < Math.abs(closest - value) ? option : closest), Infinity);
  return Math.abs(best - value) <= reach ? best : Math.round(value / stepM) * stepM;
}

function boosterNear(x, others) {
  const fromPointer = (part) => Math.abs(part.x - x);
  const closest = others.filter(isBooster).reduce((best, part) => (best && fromPointer(best) <= fromPointer(part) ? best : part), null);
  return closest && fromPointer(closest) < x ? { x: closest.x, copies: closest.copies } : null;
}

function ringAt(x, inRing, around) {
  if (!around) return { x, copies: x ? inRing : 1 };
  return x ? { x, copies: inRing * around.copies, around } : { x: around.x, copies: around.copies };
}

function snapped({ type, lengthM }, { copies, aroundBooster }, rawX, rawY, others, metresPerPixel) {
  const { widthM, heightM } = specOf({ type, lengthM });
  const around = aroundBooster ? boosterNear(Math.abs(rawX), others) : null;
  const axisX = around?.x ?? 0;
  const xs = [0];
  const ys = [0];
  for (const other of others) {
    for (const rect of rectsOf(other)) {
      for (const x of [(rect.left + rect.right) / 2, rect.right + widthM / 2, rect.left - widthM / 2]) xs.push(x - axisX, axisX - x);
      ys.push(rect.top, restingYOn(other, type), rect.bottom - heightM, rect.bottom, rect.top - heightM);
    }
  }
  const reach = SNAP_PIXELS * metresPerPixel;
  const across = nearest(Math.abs(Math.abs(rawX) - axisX), xs.filter((x) => x >= 0), reach, SNAP_STEP_M.across);
  const placed = { type, y: rounded(nearest(rawY, ys, reach, SNAP_STEP_M.up)), ...ringAt(across < widthM / 2 ? 0 : rounded(across), Math.max(2, copies), around), ...(lengthM === undefined ? {} : { lengthM }) };
  return { placed, problem: problemWith(placed, others) };
}

export function paletteIcon(type) {
  const canvas = document.createElement('canvas');
  const ratio = window.devicePixelRatio || 1;
  canvas.width = canvas.height = PALETTE_ICON_PX * ratio;
  const context = canvas.getContext('2d');
  const { widthM, heightM } = PARTS[type];
  const scale = (PALETTE_ICON_PX - 6) / Math.max(widthM, heightM);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  paintPart(context, type, partBox((PALETTE_ICON_PX - widthM * scale) / 2, (PALETTE_ICON_PX - heightM * scale) / 2, widthM * scale, heightM * scale));
  canvas.setAttribute('aria-hidden', 'true');
  return canvas;
}

const SVG = 'http://www.w3.org/2000/svg';

function circle(centreX, centreY, radius, className) {
  const shape = document.createElementNS(SVG, 'circle');
  for (const [name, value] of [['cx', centreX], ['cy', centreY], ['r', radius], ['class', className]]) shape.setAttribute(name, value);
  return shape;
}

function symmetryIcon(copies) {
  const { size, rocketRadius, ringRadius, copyRadius } = SYMMETRY_ICON;
  const middle = size / 2;
  const icon = document.createElementNS(SVG, 'svg');
  icon.setAttribute('viewBox', `0 0 ${size} ${size}`);
  icon.setAttribute('aria-hidden', 'true');
  icon.append(circle(middle, middle, ringRadius, 'fh-symmetry-ring'), circle(middle, middle, rocketRadius, 'fh-symmetry-rocket'));
  for (let k = 0; k < copies; k++) {
    const angle = (2 * Math.PI * k) / copies - Math.PI / 2;
    icon.append(circle(middle + ringRadius * Math.cos(angle), middle + ringRadius * Math.sin(angle), copyRadius, 'fh-symmetry-copy'));
  }
  return icon;
}

function axisIcon(aroundBooster) {
  const { size, ringRadius, boosterRadius, boosterRingRadius } = AXIS_ICON;
  const middle = size / 2;
  const icon = document.createElementNS(SVG, 'svg');
  icon.setAttribute('viewBox', `0 0 ${size} ${size}`);
  icon.setAttribute('aria-hidden', 'true');
  const boosters = [middle - ringRadius, middle + ringRadius];
  icon.append(circle(middle, middle, boosterRadius, aroundBooster ? 'fh-symmetry-rocket' : 'fh-symmetry-copy'));
  icon.append(...boosters.map((x) => circle(x, middle, boosterRadius, aroundBooster ? 'fh-symmetry-copy' : 'fh-symmetry-rocket')));
  icon.append(...(aroundBooster ? boosters.map((x) => circle(x, middle, boosterRingRadius, 'fh-symmetry-ring')) : [circle(middle, middle, boosterRingRadius, 'fh-symmetry-ring')]));
  return icon;
}

const formatSquares = (metres) => `${Math.round(metres / SQUARE_M)} ${Math.round(metres / SQUARE_M) === 1 ? 'square' : 'squares'} (${metres.toFixed(1)} m)`;
const formatKmS = (metresPerSecond) => `${(metresPerSecond / 1000).toFixed(2)} km/s`;
const formatThrust = (newtons) => (newtons < 1e5 ? `${Math.round(newtons / 1000)}\u00a0kN` : `${(newtons / 1e6).toFixed(2)}\u00a0MN`);

function engineNote(type, efficiency) {
  const strengthIn = (pressureShare) => {
    const { thrustN, ispS } = engineAt(type, pressureShare, efficiency);
    return thrustN ? `${formatThrust(thrustN)}, ${Math.round(ispS)}\u00a0s` : 'no push';
  };
  return `sea level ${strengthIn(1)}; vacuum ${strengthIn(0)}`;
}

const AIR_NOTES = { nosecone: 'cuts drag on top of a booster or rocket', fins: 'keeps the rocket pointing forward in air' };
const PROPELLANT_NOTES = { tank: 'kerosene and oxygen', storableTank: 'storable fuel, never boils off', storableEngine: 'burns storable fuel only' };

function powerNote({ widthM, heightM, wattsPerM2AtEarth, wattHours, wattsAtFueling, drawW, rcsKg, wheel }) {
  if (rcsKg) return `${formatTonnes(rcsKg)} RCS propellant`;
  if (wheel) return `${wheel.torqueNm} N·m, up to ${wheel.peakW * 3} W`;
  if (wattsPerM2AtEarth) return `${((widthM * heightM * wattsPerM2AtEarth) / 1000).toFixed(1)} kW in sunlight at Earth`;
  if (wattHours) return `stores ${(wattHours / 1000).toFixed(1)} kWh`;
  if (wattsAtFueling) return `${Math.round(wattsAtFueling)} W`;
  return drawW ? `uses ${drawW} W` : '';
}

const formatTonnes = (kg) => (kg < 100 ? `${Number(kg.toFixed(1))} kg` : `${(kg / 1000).toFixed(kg < 10000 ? 1 : 0)} t`);
const describeBurn = (stage, thrustN) => (stage.deltaVMS ? `${formatKmS(stage.deltaVMS)}, ${Math.round(stage.burnSeconds)} s, thrust ${(thrustN / (stage.startKg * STANDARD_GRAVITY)).toFixed(2)} × weight` : 'no engine fires');
const partLabel = ({ type, copies }) => `${PART_NAMES[type]}${copies > 1 ? ` ×${copies}` : ''}`;

function sameBuild(a, b) {
  const listed = ({ design, staging }) => JSON.stringify([design.parts, ...staging].map((parts) => parts.map(partContents).sort()));
  return listed(a) === listed(b);
}

export function createRocketEditor(panel, { costOf, lockOn, unlock, engineEfficiency, boilsOff }) {
  const grid = panel.querySelector('[data-editor-grid]');
  const partsList = panel.querySelector('[data-editor-parts]');
  const groupButton = panel.querySelector('[data-editor-group]');
  const groupMenu = panel.querySelector('[data-editor-groups]');
  const symmetryButton = panel.querySelector('[data-editor-symmetry]');
  const axisButton = panel.querySelector('[data-editor-axis]');
  const note = panel.querySelector('[data-editor-note]');
  const stagesList = panel.querySelector('[data-editor-stages]');
  const total = panel.querySelector('[data-editor-total]');
  const cost = panel.querySelector('[data-editor-cost]');
  const warnings = panel.querySelector('[data-editor-warnings]');
  const mapView = createDeltaVMapView({ openButton: panel.querySelector('[data-editor-map]'), panel: panel.querySelector('[data-editor-map-panel]') });
  const removeButton = panel.querySelector('[data-editor-remove]');
  const undoButton = panel.querySelector('[data-editor-undo]');
  const redoButton = panel.querySelector('[data-editor-redo]');
  let design = null;
  let staging = [];
  const undone = [];
  const done = [];
  const symmetry = { rocket: SYMMETRIES[0], booster: MADE_UP_FIRST_BOOSTER_RING };
  let aroundBooster = false;
  const ringWanted = () => ({ copies: aroundBooster ? symmetry.booster : symmetry.rocket, aroundBooster });
  const symmetryAfter = (copies) => SYMMETRIES[(SYMMETRIES.indexOf(copies) + 1) % SYMMETRIES.length];
  let selected = [];
  let lastTap = null;
  let drag = null;
  let resize = null;
  let view = null;
  let framing = null;
  let pan = null;
  let pinch = null;
  const pointersOnGrid = new Map();
  let loose = new Set();
  let groupShown = PART_GROUPS[0];

  const lone = () => (selected.length === 1 ? selected[0] : null);
  const isSelected = (part) => selected.includes(part);
  const followMoves = (replaced) => {
    selected = selected.map((part) => replaced.get(part) ?? part);
  };

  function frameView() {
    const width = grid.clientWidth;
    const height = grid.clientHeight;
    if (framing) {
      view = { width, height, ...framing };
      return;
    }
    if (drag && view) return;
    const rects = design.parts.flatMap(drawnRects);
    const top = Math.max(0, ...rects.map((rect) => rect.top));
    const bottom = Math.min(0, ...rects.map((rect) => rect.bottom));
    const reach = Math.max(0, ...rects.map((rect) => Math.abs(rect.right)));
    const scale = Math.min(height / Math.max(SMALLEST_VIEW_M, top - bottom + 2 * VIEW_MARGIN_M), width / (2 * (reach + VIEW_MARGIN_M)));
    view = { width, height, scale, originX: width / 2, originY: height / 2 + ((top + bottom) / 2) * scale };
  }

  const toMetres = (clientX, clientY) => {
    const box = grid.getBoundingClientRect();
    return { x: (clientX - box.left - view.originX) / view.scale, y: (view.originY - (clientY - box.top)) / view.scale, inside: clientX >= box.left && clientX <= box.right && clientY >= box.top && clientY <= box.bottom };
  };

  function partAt({ x, y }) {
    const hits = design.parts.filter((part) => drawnRects(part).some((rect) => x >= rect.left && x <= rect.right && y >= rect.bottom && y <= rect.top));
    return hits.at(-1) ?? null;
  }

  const grabbedCentreX = (part, { x }) => copiesDrawn(part).reduce((best, copy) => (Math.abs(copy.x - x) < Math.abs(best.x - x) ? copy : best)).x;

  function drawPart(context, part, outline) {
    const { widthM, heightM } = specOf(part);
    for (const { x, mirrored } of copiesDrawn(part)) {
      const left = view.originX + (x - widthM / 2) * view.scale;
      const top = view.originY - (part.y + heightM) * view.scale;
      paintPart(context, part.type, partBox(left, top, widthM * view.scale, heightM * view.scale, mirrored), outline ? { outline, outlineWidth: 2 } : undefined);
    }
  }

  function drawShrouds(context, parts) {
    for (const part of withShrouds(parts)) {
      for (const { left, right, top, bottom } of shroudRectsOf(part).map(onScreen)) {
        paintShroud(context, partBox(left, top, right - left, bottom - top));
        if (part.copies > 1) paintShroud(context, partBox(2 * view.originX - right, top, right - left, bottom - top));
      }
    }
  }

  function partsAfterDrop() {
    const moving = new Set(drag.group ?? [drag.from]);
    return [...design.parts.filter((part) => !moving.has(part)), ...drag.place.ghosts];
  }

  function zoomAbout(x, y, factor) {
    frameView();
    const scale = Math.min(MOST_PIXELS_PER_M, Math.max(FEWEST_PIXELS_PER_M, view.scale * factor));
    const kept = scale / view.scale;
    framing = { scale, originX: x - (x - view.originX) * kept, originY: y - (y - view.originY) * kept };
    draw();
  }

  function panBy(dx, dy) {
    frameView();
    framing = { scale: view.scale, originX: view.originX + dx, originY: view.originY + dy };
    draw();
  }

  function refit() {
    framing = null;
    draw();
  }

  function onScreen(rect) {
    return { left: view.originX + rect.left * view.scale, right: view.originX + rect.right * view.scale, top: view.originY - rect.top * view.scale, bottom: view.originY - rect.bottom * view.scale };
  }

  function copyLabelSpots(box, width) {
    const middleX = (box.left + box.right) / 2 - width / 2;
    const besideTop = (box.top + box.bottom) / 2 - COPY_LABEL_HEIGHT_PX / 2;
    return [
      { left: box.right + COPY_LABEL_GAP_PX, top: besideTop },
      { left: middleX, top: box.bottom + COPY_LABEL_GAP_PX },
      { left: middleX, top: box.top - COPY_LABEL_GAP_PX - COPY_LABEL_HEIGHT_PX },
    ].map((spot) => ({ ...spot, right: spot.left + width, bottom: spot.top + COPY_LABEL_HEIGHT_PX }));
  }

  function drawCopyLabels(context, shown) {
    const taken = shown.flatMap(({ part }) => drawnRects(part).map(onScreen));
    for (const { part, colour } of shown) {
      if (part.copies < 2) continue;
      const text = part.around ? `×${copiesInRing(part)} each` : `×${part.copies}`;
      const spots = copyLabelSpots(onScreen(rectOf(part)), context.measureText(text).width);
      const spot = spots.find((candidate) => !taken.some((box) => crossing(candidate, box))) ?? spots[0];
      taken.push(spot);
      context.fillStyle = colour;
      context.fillText(text, spot.left, spot.top + COPY_LABEL_HEIGHT_PX / 2);
    }
  }

  function drawGrid(context) {
    context.fillStyle = BLUEPRINT.paper;
    context.fillRect(0, 0, view.width, view.height);
    const squarePx = SQUARE_M * view.scale;
    const [left, right] = [-view.originX / squarePx, (view.width - view.originX) / squarePx];
    const [bottom, top] = [(view.originY - view.height) / squarePx, view.originY / squarePx];
    context.lineWidth = 1;
    const step = squarePx < MINOR_LINES_FROM_PIXELS ? MAJOR_SQUARES : 1;
    for (let x = Math.ceil(left / step) * step; x <= right; x += step) {
      context.strokeStyle = x === 0 ? BLUEPRINT.axis : x % MAJOR_SQUARES ? BLUEPRINT.minor : BLUEPRINT.major;
      const px = Math.round(view.originX + x * squarePx) + 0.5;
      context.beginPath();
      context.moveTo(px, 0);
      context.lineTo(px, view.height);
      context.stroke();
    }
    for (let y = Math.ceil(bottom / step) * step; y <= top; y += step) {
      context.strokeStyle = y % MAJOR_SQUARES ? BLUEPRINT.minor : BLUEPRINT.major;
      const py = Math.round(view.originY - y * squarePx) + 0.5;
      context.beginPath();
      context.moveTo(0, py);
      context.lineTo(view.width, py);
      context.stroke();
    }
  }

  function draw() {
    if (panel.hidden) return;
    const ratio = window.devicePixelRatio || 1;
    frameView();
    const [width, height] = [Math.round(view.width * ratio), Math.round(view.height * ratio)];
    if (grid.width !== width || grid.height !== height) [grid.width, grid.height] = [width, height];
    const context = grid.getContext('2d');
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawGrid(context);
    context.font = '12px system-ui, sans-serif';
    context.textBaseline = 'middle';
    const parts = resize?.preview?.parts ?? design.parts;
    const highlighted = new Set(selected.map((part) => resize?.preview?.replaced.get(part) ?? part));
    const outlineOf = (part) => (highlighted.has(part) ? (resize?.preview?.problem ? BLUEPRINT.blocked : BLUEPRINT.chosen) : loose.has(part) ? BLUEPRINT.loose : null);
    for (const part of parts) drawPart(context, part, outlineOf(part));
    const shown = parts.map((part) => ({ part, colour: outlineOf(part) ?? BLUEPRINT.line }));
    if (drag?.place) {
      const colour = drag.place.problem ? BLUEPRINT.blocked : BLUEPRINT.chosen;
      const ghosts = drag.place.ghosts.map((part) => ({ part, colour }));
      context.globalAlpha = GHOST_OPACITY;
      context.setLineDash([5, 4]);
      for (const ghost of ghosts) drawPart(context, ghost.part, colour);
      context.setLineDash([]);
      context.globalAlpha = 1;
      shown.push(...ghosts);
    }
    drawShrouds(context, drag?.place && !drag.place.problem ? partsAfterDrop() : parts);
    drawCopyLabels(context, shown);
    const tank = lone() && (resize?.preview?.replaced.get(lone()) ?? lone());
    if (tank && resizable(tank.type) && !drag?.place) drawHandle(context, handleOf(tank));
  }

  function handleOf(part) {
    const box = onScreen(rectOf(part));
    return { centreX: (box.left + box.right) / 2, centreY: box.top };
  }

  function drawHandle(context, { centreX, centreY }) {
    context.fillStyle = BLUEPRINT.chosen;
    context.beginPath();
    context.roundRect(centreX - HANDLE.widthPx / 2, centreY - HANDLE.heightPx / 2, HANDLE.widthPx, HANDLE.heightPx, HANDLE.heightPx / 2);
    context.fill();
    context.strokeStyle = BLUEPRINT.paper;
    context.lineWidth = 1;
    for (const offset of [-3, 3]) {
      context.beginPath();
      context.moveTo(centreX - HANDLE.widthPx / 4, centreY + offset / 3 + 0.5);
      context.lineTo(centreX + HANDLE.widthPx / 4, centreY + offset / 3 + 0.5);
      context.stroke();
    }
  }

  function onHandle(event) {
    const tank = lone();
    if (!tank || !resizable(tank.type) || drag) return false;
    const { centreX, centreY } = handleOf(tank);
    const { x, y } = onGrid(event);
    return Math.abs(x - centreX) <= HANDLE.widthPx / 2 + HANDLE.reachPx / 2 && Math.abs(y - centreY) <= HANDLE.reachPx;
  }

  function aboveTank(tank) {
    const below = rectsOf(tank);
    return (part) => {
      const rects = rectsOf(part);
      const inColumn = tank.x === 0 || rects.some((rect) => below.some((column) => sharesColumn(rect, column)));
      return rects[0].bottom >= below[0].top - TOUCHING_M && inColumn;
    };
  }

  function pushBetween(lower, upper, liftM) {
    const gaps = drawnRects(lower).flatMap((below) => drawnRects(upper).filter((rect) => rect.bottom >= below.top - TOUCHING_M && sharesColumn(rect, below)).map((rect) => rect.bottom - below.top));
    return liftM - Math.max(0, Math.min(...gaps));
  }

  function liftsAbove(tank, grow) {
    const isAbove = aboveTank(tank);
    const lifts = new Map(linkedTo(tank, isAbove).map((part) => [part, grow]));
    const moving = [...lifts.keys()];
    for (const mover of moving) {
      for (const part of design.parts.filter(isAbove)) {
        const pushM = pushBetween(mover, part, lifts.get(mover));
        if (pushM <= Math.max(0, lifts.get(part) ?? 0) + TOUCHING_M) continue;
        const pushed = linkedTo(part, isAbove);
        for (const each of pushed) lifts.set(each, pushM);
        moving.push(...pushed);
      }
    }
    lifts.delete(tank);
    return lifts;
  }

  function resizedDesign(tank, lengthM) {
    const grow = lengthM - specOf(tank).heightM;
    const replaced = new Map([[tank, { ...tank, lengthM }]]);
    for (const [part, liftM] of liftsAbove(tank, grow)) replaced.set(part, { ...part, y: rounded(part.y + liftM) });
    const parts = design.parts.map((part) => replaced.get(part) ?? part);
    const problem = [...replaced.values()].map((part) => problemWith(part, parts.filter((other) => other !== part))).find(Boolean) ?? null;
    return { parts, replaced, problem, grow };
  }

  function resizeTo(event) {
    const tank = resize.part;
    const lengthM = tankLengthNear(toMetres(event.clientX, event.clientY).y - tank.y);
    resize.preview = resizedDesign(tank, lengthM);
    const { kg, fuelKg } = specOf({ type: tank.type, lengthM });
    note.textContent = resize.preview.problem ?? `${PART_NAMES[tank.type]} ${formatSquares(lengthM)} long: ${formatTonnes(kg)} + ${formatTonnes(fuelKg)} fuel.`;
    draw();
  }

  function endResize() {
    const { preview } = resize;
    resize = null;
    if (!preview || preview.problem || !preview.grow) {
      if (preview?.problem) note.textContent = `${preview.problem} Length kept.`;
      update();
      return;
    }
    followMoves(preview.replaced);
    commit({ parts: preview.parts }, preview.replaced);
  }

  const stagingAsIndices = () => staging.map((group) => group.map((part) => design.parts.indexOf(part)));

  function autoStaging() {
    if (!design.parts.length) return [];
    return assemble({ parts: design.parts }).stages.map((group) => group.map((id) => design.parts[id]));
  }

  function tidied(groups) {
    const placed = new Set();
    const keeps = (part) => design.parts.includes(part) && activatedByStaging(part.type) && !placed.has(part) && placed.add(part);
    const kept = groups.map((group) => group.filter(keeps)).filter((group) => group.length);
    const unplaced = design.parts.filter((part) => activatedByStaging(part.type) && !placed.has(part));
    const parachutes = unplaced.filter(({ type }) => type === 'parachute');
    addWhereAutoStageWould(kept, unplaced.filter(({ type }) => PARTS[type].separates));
    if (!parachutes.length) return kept;
    if (kept.at(-1)?.some(({ type }) => type === 'parachute')) kept.at(-1).push(...parachutes);
    else kept.push(parachutes);
    return kept;
  }

  function addWhereAutoStageWould(groups, separators) {
    if (!separators.length) return;
    const auto = autoStaging();
    const autoStageOf = (part) => auto.findIndex((group) => group.includes(part));
    const hasSeparator = (group, passes = () => true) => group.some((part) => PARTS[part.type].separates && passes(autoStageOf(part)));
    for (const separator of [...separators].sort((a, b) => autoStageOf(a) - autoStageOf(b))) {
      const stage = autoStageOf(separator);
      const together = groups.find((group) => hasSeparator(group, (other) => other === stage));
      if (together) {
        together.push(separator);
        continue;
      }
      const earlier = groups.findLastIndex((group) => hasSeparator(group, (other) => other < stage));
      groups.splice(earlier < 0 ? Math.max(0, groups.findIndex((group) => hasSeparator(group))) : earlier + 1, 0, [separator]);
    }
  }

  function stagedByHand() {
    const listed = (groups) => JSON.stringify(groups.map((group) => group.map((part) => design.parts.indexOf(part)).sort((a, b) => a - b)));
    return listed(staging) !== listed(tidied([]));
  }

  const midGesture = () => Boolean(drag || resize || pinch);

  function showHistory() {
    undoButton.disabled = !done.length;
    redoButton.disabled = !undone.length;
  }

  function change(apply) {
    const before = { design, staging };
    apply();
    if (sameBuild(before, { design, staging })) return false;
    done.push(before);
    if (done.length > MOST_UNDO_STEPS) done.shift();
    undone.length = 0;
    showHistory();
    return true;
  }

  function stepThrough(from, to, news) {
    if (!from.length || midGesture()) return;
    to.push({ design, staging });
    ({ design, staging } = from.pop());
    selected = selected.filter((part) => design.parts.includes(part));
    note.textContent = news;
    showHistory();
    update();
  }

  const undo = () => stepThrough(done, undone, 'Undone.');
  const redo = () => stepThrough(undone, done, 'Redone.');

  function restage(next) {
    change(() => {
      staging = tidied(next);
    });
    update();
  }

  function moveInStaging(part, step) {
    const from = staging.findIndex((group) => group.includes(part));
    const rest = staging[from].filter((other) => other !== part);
    const next = staging.map((group) => [...group]);
    if (rest.length) {
      next[from] = rest;
      next.splice(step < 0 ? from : from + 1, 0, [part]);
    } else {
      next.splice(from, 1);
      next[step < 0 ? from - 1 : from].push(part);
    }
    restage(next);
  }

  function stagingButton(label, text, disabled, onClick) {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: text, disabled });
    button.setAttribute('aria-label', label);
    button.addEventListener('click', onClick);
    return button;
  }

  function stagingChip(part, k) {
    const alone = staging[k].length === 1;
    const chip = document.createElement('span');
    chip.className = 'fh-editor-chip';
    chip.classList.toggle('fh-editor-chip-chosen', isSelected(part));
    const name = partLabel(part);
    const choose = stagingButton(`Show the ${name} on the blueprint`, name, false, () => {
      selected = [part];
      update();
    });
    chip.append(
      stagingButton(`Fire the ${name} earlier`, '▲', alone && k === 0, () => moveInStaging(part, -1)),
      choose,
      stagingButton(`Fire the ${name} later`, '▼', alone && k === staging.length - 1, () => moveInStaging(part, 1)),
    );
    return chip;
  }

  function describeStaging(summaries) {
    const launch = summaries.find(({ afterGroup }) => afterGroup === null);
    stagesList.append(Object.assign(document.createElement('li'), { className: 'fh-editor-launch', textContent: `Launch: ${describeBurn(launch, launch.seaLevelThrustN)}` }));
    staging.forEach((group, k) => {
      const item = document.createElement('li');
      const chips = document.createElement('div');
      chips.className = 'fh-editor-chips';
      chips.append(...group.map((part) => stagingChip(part, k)));
      const burn = summaries.find(({ afterGroup }) => afterGroup === k);
      item.append(Object.assign(document.createElement('span'), { className: 'fh-editor-stage-name', textContent: `Stage ${k + 1}` }), chips);
      if (burn) item.append(Object.assign(document.createElement('span'), { textContent: `then ${describeBurn(burn, burn.vacuumThrustN)}` }));
      stagesList.append(item);
    });
  }

  const launchCost = ({ entries, attached }) => costOf(entries.filter(({ id }) => attached.has(id)));

  function describeCost(launch) {
    cost.hidden = !launch;
    if (!launch) return;
    const halved = launch.flownBefore ? ', half price because you flew this blueprint before' : '';
    const fund = launch.refilled ? `Your money goes back up to ${launch.fund} for it.` : `You have ${launch.fund}.`;
    cost.textContent = `Launch costs ${launch.price}${halved}. ${fund}`;
  }

  function describe() {
    stagesList.replaceChildren();
    warnings.replaceChildren();
    cost.hidden = true;
    removeButton.disabled = !selected.length;
    removeButton.textContent = selected.length > 1 ? `Remove ${selected.length} parts` : 'Remove part';
    if (!design.parts.length) {
      loose = new Set();
      total.textContent = 'Drag parts onto the grid, or click one to stack it on top.';
      mapView.show(null);
      return;
    }
    const vehicle = assemble({ parts: design.parts, stages: stagingAsIndices() }, { engineEfficiency: engineEfficiency() });
    loose = new Set(design.parts.filter((_, id) => !vehicle.attached.has(id)));
    const stages = stageSummaries(vehicle);
    describeStaging(stages);
    mapView.show(vehicle);
    const deltaVMS = stages.reduce((sum, { deltaVMS: part }) => sum + part, 0);
    const heights = design.parts.map(rectOf);
    total.textContent = `${formatKmS(deltaVMS)} in vacuum, ${formatTonnes(stages[0].startKg)}, ${Math.round(Math.max(...heights.map(({ top }) => top)) - Math.min(...heights.map(({ bottom }) => bottom)))} m tall.`;
    const warn = (text) => warnings.append(Object.assign(document.createElement('li'), { textContent: text }));
    const launch = launchCost(vehicle);
    describeCost(launch);
    if (launch?.locked) warn(`Locked: ${launch.locked}. Unlock or remove before launch.`);
    if (launch && !launch.affordable) warn('Too expensive to launch.');
    if (loose.size) warn(`${loose.size} ${loose.size === 1 ? 'part touches' : 'parts touch'} nothing that reaches the ${vehicle.entries[vehicle.root].type === 'capsule' ? 'capsule' : 'top part'}, so ${loose.size === 1 ? 'it stays' : 'they stay'} behind.`);
    for (const news of noTankNews(enginesWithoutTank(vehicle))) warn(news);
    if (!stages[0].seaLevelThrustN) warn(stages[0].vacuumThrustN ? 'Nothing pushes at sea level: these engines only work in thin air.' : 'Nothing fires at launch: an engine needs fuel in its stage and nothing under its nozzle.');
    else if (stages[0].seaLevelThrustN < stages[0].startKg * STANDARD_GRAVITY) warn('Too heavy to lift off Earth.');
  }

  function update() {
    describe();
    draw();
  }

  function commit(next, replaced = new Map()) {
    change(() => {
      const byHand = stagedByHand() ? staging.map((group) => group.map((part) => replaced.get(part) ?? part)) : [];
      design = next;
      staging = tidied(byHand);
    });
    update();
  }

  function stackOnTop(type) {
    const middle = design.parts.filter(({ x }) => x === 0);
    const highest = middle.reduce((best, part) => (best && rectOf(best).top >= rectOf(part).top ? best : part), null);
    const placed = { type, x: 0, y: highest ? Math.max(0, restingYOn(highest, type)) : 0, copies: 1 };
    const problem = problemWith(placed, design.parts);
    if (problem) {
      note.textContent = problem;
      return;
    }
    selected = [placed];
    note.textContent = '';
    commit({ parts: [...design.parts, placed] });
  }

  function moveDrag(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_START_PIXELS) return;
    drag.moved = true;
    const at = toMetres(event.clientX, event.clientY);
    drag.place = at.inside ? (drag.group ? movedGroup(at) : movedPart(at)) : null;
    note.textContent = drag.place?.problem ?? (at.inside || !drag.from ? '' : `Let go here to remove ${drag.group ? 'them' : 'it'}.`);
    draw();
  }

  function movedPart(at) {
    const others = design.parts.filter((part) => part !== drag.from);
    const place = snapped({ type: drag.type, lengthM: drag.lengthM }, drag.ring, at.x - drag.grabX, at.y - drag.grabY, others, 1 / view.scale);
    return { ...place, ghosts: [place.placed] };
  }

  function movedGroup(at) {
    const { group, grabM, outward } = drag;
    const others = design.parts.filter((part) => !group.includes(part));
    const reach = SNAP_PIXELS / view.scale;
    const rects = group.map(rectOf);
    const bottom = Math.min(...rects.map((rect) => rect.bottom));
    const top = Math.max(...rects.map((rect) => rect.top));
    const ys = [0, -bottom, ...others.map(rectOf).flatMap((rect) => [rect.top - bottom, rect.bottom - top, rect.bottom - bottom, rect.top - top])];
    const dy = rounded(nearest(at.y - grabM.y, ys, reach, SNAP_STEP_M.up));
    const sides = group.filter(aroundRocket);
    const xs = [0, ...sides.flatMap((part) => others.map((other) => rectOf(other).right + specOf(part).widthM / 2 - part.x))];
    const offMiddle = sides.length > 0 && group.every(({ x }) => x > 0);
    const dx = offMiddle ? rounded(nearest(outward * (at.x - grabM.x), xs, reach, SNAP_STEP_M.across)) : 0;
    const moved = new Map(group.map((part) => [part, { ...part, ...(part.around ? { around: { ...part.around, x: rounded(part.around.x + dx) } } : { x: rounded(part.x + dx) }), y: rounded(part.y + dy) }]));
    const problem = [...moved.values()].map((part) => problemWith(part, others)).find(Boolean) ?? null;
    return { moved, problem, ghosts: [...moved.values()] };
  }

  function linkedTo(start, joins = () => true) {
    const asBuilt = new Map(withShrouds(design.parts).map((built, k) => [design.parts[k], built]));
    const group = [start];
    for (let k = 0; k < group.length; k++) {
      for (const part of design.parts) if (joins(part) && !group.includes(part) && touching(asBuilt.get(part), asBuilt.get(group[k]))) group.push(part);
    }
    return group;
  }

  function selectionNote() {
    const one = lone();
    if (one && resizable(one.type)) return 'Drag the handle on top to change its length. Tap more parts to add them.';
    if (one) return 'Tap more parts to add them, or double-tap to select everything attached.';
    return selected.length > 1 ? `${selected.length} parts selected: drag one to move them all.` : '';
  }

  function tap(part) {
    const now = performance.now();
    const twice = lastTap?.part === part && now - lastTap.at < DOUBLE_TAP_MS;
    lastTap = twice ? null : { part, at: now };
    if (twice) selected = [...new Set([...selected, ...linkedTo(part)])];
    else selected = isSelected(part) ? selected.filter((other) => other !== part) : [...selected, part];
    note.textContent = selectionNote();
  }

  function dropGroup(place, released) {
    if (place && !place.problem) {
      followMoves(place.moved);
      commit({ parts: design.parts.map((part) => place.moved.get(part) ?? part) }, place.moved);
    } else if (!place && released) removeSelected();
    else update();
  }

  function endDrag(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const { from, place, moved, type, group } = drag;
    drag = null;
    if (event.type === 'pointercancel' && !moved) {
      update();
      return;
    }
    if (!moved) {
      if (from) tap(from);
      else stackOnTop(type);
      update();
      return;
    }
    if (group) {
      dropGroup(place, event.type === 'pointerup');
      return;
    }
    const others = design.parts.filter((part) => part !== from);
    if (place && !place.problem) {
      selected = [place.placed];
      commit({ parts: [...others, place.placed] }, new Map(from ? [[from, place.placed]] : []));
    } else if (from && !place && event.type === 'pointerup') {
      selected = [];
      note.textContent = `${PART_NAMES[from.type]} removed.`;
      commit({ parts: others });
    } else update();
  }

  function startDrag(event, fields) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false, place: null, grabX: 0, grabY: 0, ...fields };
  }

  const offered = (type) => PARTS[type].propellant !== 'storable' || boilsOff();
  const pricesShown = () => Boolean(costOf(DEFAULT_DESIGN.parts));

  function pressLocked(type) {
    const { price, affordable, missing } = lockOn(type);
    if (!affordable) {
      note.textContent = `${PART_NAMES[type]} costs ${price} to unlock. Earn ${missing} more from missions first.`;
      return;
    }
    unlock(type);
    note.textContent = `${PART_NAMES[type]} unlocked for ${price}.`;
    showGroup(groupShown);
    partsList.children[groupShown.types.filter(offered).indexOf(type)].focus();
    update();
  }

  function lockedPartButton(type, { price, affordable }) {
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'fh-editor-locked' });
    button.classList.toggle('fh-editor-too-dear', !affordable);
    const label = document.createElement('span');
    label.append(PART_NAMES[type], Object.assign(document.createElement('small'), { textContent: affordable ? `Unlock for ${price}` : `Locked: ${price}` }));
    button.append(paletteIcon(type), label);
    button.addEventListener('click', () => pressLocked(type));
    return button;
  }

  function partButton(type) {
    const lock = lockOn(type);
    if (lock) return lockedPartButton(type, lock);
    const button = document.createElement('button');
    button.type = 'button';
    const { kg, fuelKg = 0 } = PARTS[type];
    const label = document.createElement('span');
    const price = pricesShown() ? formatMoney(MADE_UP_PRICES_M[type]) : '';
    label.append(PART_NAMES[type], Object.assign(document.createElement('small'), { textContent: [price, fuelKg ? `${formatTonnes(kg)} + ${formatTonnes(fuelKg)} fuel` : formatTonnes(kg), isEngine(type) ? engineNote(type, engineEfficiency()) : (AIR_NOTES[type] ?? powerNote(PARTS[type])), PROPELLANT_NOTES[type]].filter(Boolean).join(', ') }));
    button.append(paletteIcon(type), label);
    button.addEventListener('pointerdown', (event) => startDrag(event, { type, ring: ringWanted(), from: null, grabY: PARTS[type].heightM / 2 }));
    button.addEventListener('keydown', (event) => (event.key === 'Enter' || event.key === ' ') && (event.preventDefault(), stackOnTop(type)));
    return button;
  }

  const groupItems = PART_GROUPS.map((group) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.setAttribute('role', 'menuitemradio');
    item.append(paletteIcon(group.types[0]), group.name);
    item.addEventListener('click', () => {
      showGroup(group);
      openGroupMenu(false);
      groupButton.focus();
    });
    groupMenu.append(item);
    return item;
  });

  function showGroup(group) {
    groupShown = group;
    partsList.replaceChildren(...group.types.filter(offered).map(partButton));
    partsList.setAttribute('aria-label', `${group.name}: drag onto the grid, or click to stack on top`);
    groupButton.replaceChildren(paletteIcon(group.types[0]), Object.assign(document.createElement('span'), { textContent: group.name }));
    groupButton.setAttribute('aria-label', `Part group: ${group.name}. Press to switch group.`);
    PART_GROUPS.forEach((other, k) => groupItems[k].setAttribute('aria-checked', String(other === group)));
  }

  function openGroupMenu(open) {
    groupMenu.hidden = !open;
    groupButton.setAttribute('aria-expanded', String(open));
    if (open) groupMenu.querySelector('[aria-checked="true"]').focus();
  }

  function moveMenuFocus(step) {
    const at = groupItems.indexOf(document.activeElement);
    groupItems[(at + step + groupItems.length) % groupItems.length].focus();
  }

  const MENU_KEYS = {
    Escape: () => (openGroupMenu(false), groupButton.focus()),
    ArrowDown: () => moveMenuFocus(1),
    ArrowUp: () => moveMenuFocus(-1),
    Home: () => groupItems[0].focus(),
    End: () => groupItems.at(-1).focus(),
  };

  groupButton.addEventListener('click', () => openGroupMenu(groupMenu.hidden));
  groupMenu.addEventListener('keydown', (event) => {
    if (!MENU_KEYS[event.key]) return;
    event.preventDefault();
    event.stopPropagation();
    MENU_KEYS[event.key]();
  });
  panel.addEventListener('pointerdown', (event) => {
    if (!groupMenu.hidden && !event.target.closest('[data-editor-group], [data-editor-groups]')) openGroupMenu(false);
  });
  partsList.addEventListener('pointermove', moveDrag);
  partsList.addEventListener('pointerup', endDrag);
  partsList.addEventListener('pointercancel', endDrag);

  const onGrid = (event) => {
    const box = grid.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  function pinchOf() {
    const [a, b] = [...pointersOnGrid.values()];
    return { spread: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  grid.addEventListener('pointerdown', (event) => {
    pointersOnGrid.set(event.pointerId, onGrid(event));
    if (pointersOnGrid.size === 2) {
      drag = null;
      pan = null;
      resize = null;
      note.textContent = '';
      pinch = pinchOf();
      grid.setPointerCapture(event.pointerId);
      draw();
      return;
    }
    if (pointersOnGrid.size > 2) return;
    if (onHandle(event)) {
      event.preventDefault();
      grid.setPointerCapture(event.pointerId);
      resize = { pointerId: event.pointerId, part: lone(), preview: null };
      return;
    }
    const at = toMetres(event.clientX, event.clientY);
    const part = partAt(at);
    if (!part) {
      event.preventDefault();
      grid.setPointerCapture(event.pointerId);
      pan = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false };
      return;
    }
    if (isSelected(part) && selected.length > 1) {
      startDrag(event, { group: selected, from: part, grabM: at, outward: at.x < 0 && part.copies > 1 ? -1 : 1 });
      return;
    }
    startDrag(event, { type: part.type, lengthM: part.lengthM, ring: part.copies > 1 ? { copies: copiesInRing(part), aroundBooster: Boolean(part.around) } : ringWanted(), from: part, grabX: at.x - grabbedCentreX(part, at), grabY: at.y - part.y });
  });

  grid.addEventListener('pointermove', (event) => {
    grid.style.cursor = resize || onHandle(event) ? 'ns-resize' : '';
    if (!pointersOnGrid.has(event.pointerId)) return moveDrag(event);
    const before = pointersOnGrid.get(event.pointerId);
    const now = onGrid(event);
    pointersOnGrid.set(event.pointerId, now);
    if (pinch) {
      const next = pinchOf();
      if (next.spread > 0 && pinch.spread > 0) zoomAbout(next.x, next.y, next.spread / pinch.spread);
      panBy(next.x - pinch.x, next.y - pinch.y);
      pinch = next;
      return;
    }
    if (resize?.pointerId === event.pointerId) {
      resizeTo(event);
      return;
    }
    if (pan?.pointerId === event.pointerId) {
      pan.moved ||= Math.hypot(event.clientX - pan.startX, event.clientY - pan.startY) >= DRAG_START_PIXELS;
      if (pan.moved) panBy(now.x - before.x, now.y - before.y);
      return;
    }
    moveDrag(event);
  });

  function releaseFromGrid(event) {
    pointersOnGrid.delete(event.pointerId);
    if (pinch) {
      if (pointersOnGrid.size < 2) pinch = null;
      return;
    }
    if (resize?.pointerId === event.pointerId) {
      endResize();
      return;
    }
    if (pan?.pointerId === event.pointerId) {
      if (!pan.moved) {
        selected = [];
        note.textContent = '';
        update();
      }
      pan = null;
      return;
    }
    endDrag(event);
  }

  grid.addEventListener('pointerup', releaseFromGrid);
  grid.addEventListener('pointercancel', releaseFromGrid);
  grid.addEventListener('wheel', (event) => {
    event.preventDefault();
    const { x, y } = onGrid(event);
    zoomAbout(x, y, Math.exp(-event.deltaY * WHEEL_ZOOM_RATE));
  }, { passive: false });

  const middleOfGrid = () => [grid.clientWidth / 2, grid.clientHeight / 2];
  panel.querySelector('[data-editor-zoom-in]').addEventListener('click', () => zoomAbout(...middleOfGrid(), ZOOM_STEP));
  panel.querySelector('[data-editor-zoom-out]').addEventListener('click', () => zoomAbout(...middleOfGrid(), 1 / ZOOM_STEP));
  panel.querySelector('[data-editor-fit]').addEventListener('click', refit);
  axisButton.addEventListener('click', switchAxis);
  symmetryButton.addEventListener('click', () => chooseSymmetry(symmetryAfter(ringWanted().copies)));

  function showSymmetry() {
    const { copies } = ringWanted();
    symmetryButton.replaceChildren(symmetryIcon(copies));
    const axis = aroundBooster ? 'each booster' : 'the rocket';
    symmetryButton.setAttribute('aria-label', `Side parts: ${copies} around ${axis}. Press for ${symmetryAfter(copies)}.`);
    symmetryButton.title = `Side parts: ${copies} around ${axis}`;
    axisButton.replaceChildren(axisIcon(aroundBooster));
    axisButton.setAttribute('aria-pressed', String(aroundBooster));
  }

  const onBoosters = (part, copies) => (part.around ? { ...part, copies: copiesInRing(part) * copies, around: { ...part.around, copies } } : { ...part, copies });

  function regroupedBy(copies) {
    if (aroundBooster) {
      const rings = selected.filter(({ around }) => around).flatMap((part) => linkedTo(part, ({ around }) => around?.x === part.around.x));
      return new Map(rings.map((part) => [part, { ...part, copies: copies * part.around.copies }]));
    }
    const sides = selected.filter((part) => part.copies > 1).flatMap((part) => linkedTo(part, (other) => other.copies > 1));
    return new Map(sides.map((part) => [part, onBoosters(part, copies)]));
  }

  function applyRegrouped(regrouped) {
    const parts = design.parts.map((part) => regrouped.get(part) ?? part);
    const problem = [...regrouped.values()].map((part) => problemWith(part, parts.filter((other) => other !== part))).find(Boolean);
    note.textContent = problem ?? '';
    if (problem) return;
    followMoves(regrouped);
    commit({ parts }, regrouped);
  }

  function switchAxis() {
    aroundBooster = !aroundBooster;
    showSymmetry();
    const boosterNote = design.parts.some(isBooster) ? 'Side parts you add near a booster now go around that booster.' : 'Add a side fuel tank first: parts near it will then go around it.';
    note.textContent = aroundBooster ? boosterNote : 'Side parts you add now go around the rocket.';
  }

  function chooseSymmetry(copies) {
    symmetry[aroundBooster ? 'booster' : 'rocket'] = copies;
    showSymmetry();
    const regrouped = regroupedBy(copies);
    if (regrouped.size) applyRegrouped(regrouped);
  }

  function removeSelected() {
    if (!selected.length) return;
    const gone = new Set(selected);
    note.textContent = gone.size > 1 ? `${gone.size} parts removed.` : `${PART_NAMES[selected[0].type]} removed.`;
    selected = [];
    commit({ parts: design.parts.filter((part) => !gone.has(part)) });
  }

  removeButton.addEventListener('click', removeSelected);
  panel.querySelector('[data-editor-default]').addEventListener('click', () => replace(DEFAULT_DESIGN, 'Default rocket loaded. Undo brings yours back.'));
  panel.querySelector('[data-editor-clear]').addEventListener('click', () => replace({ parts: [] }, 'Rocket cleared. Undo brings it back.'));
  undoButton.addEventListener('click', undo);
  redoButton.addEventListener('click', redo);
  panel.querySelector('[data-editor-auto-stage]').addEventListener('click', () => {
    note.textContent = 'Stages set automatically: separators deepest first, then the parachutes.';
    restage(autoStaging());
  });

  function pressEditorKey(event) {
    if (panel.hidden || midGesture()) return;
    const key = event.key.toLowerCase();
    if (key === 'delete' || key === 'backspace') removeSelected();
    if (!event.ctrlKey && !event.metaKey) return;
    if (key !== 'z' && key !== 'y') return;
    event.preventDefault();
    if (key === 'y' || event.shiftKey) redo();
    else undo();
  }

  window.addEventListener('keydown', pressEditorKey);
  grid.addEventListener('contextmenu', (event) => event.preventDefault());
  new ResizeObserver(draw).observe(grid);

  function useDesign(next) {
    design = { parts: next.parts.map((part) => ({ ...part })) };
    staging = tidied(next.stages ? next.stages.map((group) => group.map((index) => design.parts[index])) : []);
  }

  function replace(next, news) {
    selected = [];
    framing = null;
    note.textContent = change(() => useDesign(next)) ? news : '';
    update();
  }

  function leave() {
    panel.hidden = true;
    document.body.classList.remove('fh-building');
    openGroupMenu(false);
    mapView.close();
    drag = null;
    resize = null;
    pan = null;
    pinch = null;
    pointersOnGrid.clear();
  }

  return {
    open(current, map) {
      mapView.useMap(map);
      panel.hidden = false;
      document.body.classList.add('fh-building');
      if (design) change(() => useDesign(current));
      else useDesign(current);
      selected = [];
      framing = null;
      note.textContent = '';
      showSymmetry();
      showGroup(groupShown);
      update();
    },
    launch() {
      if (!design.parts.length) {
        note.textContent = 'Add at least one part first.';
        return null;
      }
      const launch = launchCost(assemble({ parts: design.parts }));
      if (launch?.locked) {
        note.textContent = `Locked: ${launch.locked}. Unlock or remove before launch.`;
        return null;
      }
      if (launch && !launch.affordable) {
        note.textContent = `Too expensive: it costs ${launch.price} and you have ${launch.fund}.`;
        return null;
      }
      leave();
      return settled({ parts: design.parts, stages: stagingAsIndices() });
    },
    leave,
    closeMap: mapView.close,
  };
}
