import { FIN_SWEEP_SHARE, noseconeRadiusShare } from './rocket-stages.js';

const NOSECONE_STEPS = 12;
const noseconeSide = (side) => Array.from({ length: NOSECONE_STEPS + 1 }, (_, k) => {
  const down = k / NOSECONE_STEPS;
  return [0.5 + (side * noseconeRadiusShare(1 - down)) / 2, down];
});

export const OUTLINES = {
  capsule: [[0, 1], [0.32, 0], [0.68, 0], [1, 1]],
  parachute: [[0.1, 1], [0.1, 0.4], [0.5, 0], [0.9, 0.4], [0.9, 1]],
  heatShield: [[0, 0], [1, 0], [0.94, 1], [0.06, 1]],
  tank: [[0, 0], [1, 0], [1, 1], [0, 1]],
  storableTank: [[0, 0], [1, 0], [1, 1], [0, 1]],
  engine: [[0.28, 0], [0.72, 0], [0.72, 0.3], [1, 1], [0, 1], [0.28, 0.3]],
  vacuumEngine: [[0.36, 0], [0.64, 0], [0.64, 0.24], [0.57, 0.3], [0.57, 0.36], [0.72, 0.46], [0.86, 0.6], [0.95, 0.78], [1, 1], [0, 1], [0.05, 0.78], [0.14, 0.6], [0.28, 0.46], [0.43, 0.36], [0.43, 0.3], [0.36, 0.24]],
  heavyEngine: [[0.2, 0], [0.8, 0], [0.8, 0.22], [0.66, 0.32], [0.63, 0.38], [0.7, 0.46], [0.82, 0.58], [0.93, 0.76], [1, 1], [0, 1], [0.07, 0.76], [0.18, 0.58], [0.3, 0.46], [0.37, 0.38], [0.34, 0.32], [0.2, 0.22]],
  storableEngine: [[0.4, 0], [0.6, 0], [0.64, 0.04], [0.64, 0.18], [0.57, 0.23], [0.57, 0.27], [0.7, 0.38], [0.83, 0.56], [0.93, 0.78], [1, 1], [0, 1], [0.07, 0.78], [0.17, 0.56], [0.3, 0.38], [0.43, 0.27], [0.43, 0.23], [0.36, 0.18], [0.36, 0.04]],
  separator: [[0, 0], [1, 0], [1, 1], [0, 1]],
  sideSeparator: [[0, 0], [1, 0], [1, 1], [0, 1]],
  legs: [[0, 0], [0.3, 0], [1, 0.9], [1, 1], [0.6, 1], [0.6, 0.9], [0, 0.2]],
  nosecone: [...noseconeSide(1), ...noseconeSide(-1).reverse()],
  fins: [[0, 0], [1, FIN_SWEEP_SHARE], [1, 1], [0, 1]],
  telescope: [[0, 0], [1, 0], [1, 0.4], [0.8, 0.5], [0.8, 1], [0.2, 1], [0.2, 0.5], [0, 0.4]],
  solarPanel: [[0, 0], [1, 0], [1, 1], [0, 1]],
  battery: [[0, 0], [1, 0], [1, 1], [0, 1]],
  reactionWheel: [[0, 0], [1, 0], [1, 1], [0, 1]],
  rtg: [[0.3, 0], [0.7, 0], [0.7, 0.1], [1, 0.1], [1, 0.9], [0.7, 0.9], [0.7, 1], [0.3, 1], [0.3, 0.9], [0, 0.9], [0, 0.1], [0.3, 0.1]],
  antenna: [[0.42, 0], [0.58, 0], [0.58, 0.08], [0.52, 0.08], [0.52, 0.4], [1, 0.4], [0.9, 0.56], [0.76, 0.69], [0.58, 0.78], [0.58, 1], [0.42, 1], [0.42, 0.78], [0.24, 0.69], [0.1, 0.56], [0, 0.4], [0.48, 0.4], [0.48, 0.08], [0.42, 0.08]],
};

const PAINT = {
  capsule: [214, 219, 224],
  parachute: [200, 205, 211],
  heatShield: [96, 64, 44],
  tank: [232, 235, 238],
  storableTank: [170, 178, 188],
  engine: [92, 95, 102],
  vacuumEngine: [84, 80, 82],
  heavyEngine: [104, 100, 96],
  storableEngine: [150, 112, 78],
  separator: [148, 154, 162],
  sideSeparator: [148, 154, 162],
  legs: [112, 118, 126],
  nosecone: [226, 230, 234],
  fins: [112, 118, 126],
  telescope: [224, 200, 120],
  solarPanel: [34, 52, 110],
  battery: [180, 186, 194],
  rtg: [70, 74, 80],
  reactionWheel: [150, 156, 164],
  antenna: [222, 226, 230],
};
const CHUTE_ORANGE = [232, 118, 44];
const STEEL = [150, 156, 163];
const GOLD = [214, 168, 72];
const PUMP_GREY = [126, 132, 140];
const WINDOW = '#16212d';
const SEAM = 'rgba(0, 0, 0, 0.18)';
const CELL_GAP = 'rgba(190, 200, 220, 0.35)';
const STRINGER = 'rgba(0, 0, 0, 0.06)';
const BOLT = 'rgba(20, 24, 30, 0.7)';
const EDGE = 'rgba(4, 12, 24, 0.85)';
const CHAR_SPOTS = 40;
const SHROUD_OPACITY = 0.6;

const tone = (rgb, light) => `rgb(${rgb.map((value) => Math.round(Math.min(255, value * light))).join(', ')})`;

function litRound(context, left, width, rgb) {
  const gradient = context.createLinearGradient(left, 0, left + width, 0);
  gradient.addColorStop(0, tone(rgb, 0.5));
  gradient.addColorStop(0.3, tone(rgb, 1.16));
  gradient.addColorStop(0.55, tone(rgb, 1));
  gradient.addColorStop(1, tone(rgb, 0.4));
  return gradient;
}

const spread = (k, salt) => {
  const value = Math.sin(k * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

function band(context, box, rgb, fromV, toV) {
  context.fillStyle = litRound(context, box.left, box.width, rgb);
  context.fillRect(box.left, box.top + fromV * box.height, box.width, (toV - fromV) * box.height);
}

function line(context, box, from, to, style, width = 1) {
  context.strokeStyle = style;
  context.lineWidth = width;
  context.beginPath();
  context.moveTo(...box.at(from));
  context.lineTo(...box.at(to));
  context.stroke();
}

function bolts(context, box, spots) {
  const radius = Math.max(0.8, Math.min(box.width, box.height) * 0.12);
  context.fillStyle = BOLT;
  for (const spot of spots) {
    context.beginPath();
    context.arc(...box.at(spot), radius, 0, 2 * Math.PI);
    context.fill();
  }
}

const DETAILS = {
  capsule(context, box) {
    context.fillStyle = WINDOW;
    context.fillRect(box.left + 0.43 * box.width, box.top + 0.32 * box.height, 0.14 * box.width, 0.16 * box.height);
    for (const v of [0.62, 0.84]) line(context, box, [0, v], [1, v], SEAM);
  },
  parachute(context, box) {
    band(context, box, CHUTE_ORANGE, 0.55, 0.8);
  },
  heatShield(context, box) {
    context.fillStyle = 'rgba(0, 0, 0, 0.28)';
    const radius = Math.max(0.6, box.width * 0.008);
    for (let k = 0; k < CHAR_SPOTS; k++) {
      context.beginPath();
      context.arc(...box.at([spread(k, 1), spread(k, 2)]), radius * (1 + spread(k, 3)), 0, 2 * Math.PI);
      context.fill();
    }
  },
  tank(context, box) {
    for (let u = 0.1; u < 1; u += 0.1) line(context, box, [u, 0], [u, 1], STRINGER);
    band(context, box, STEEL, 0, 0.06);
    band(context, box, STEEL, 0.94, 1);
  },
  storableTank(context, box) {
    for (const [from, to] of [[0, 0.1], [0.46, 0.54], [0.9, 1]]) band(context, box, GOLD, from, to);
  },
  storableEngine(context, box) {
    band(context, box, PUMP_GREY, 0, 0.23);
    for (const v of [0.46, 0.7]) line(context, box, [0, v], [1, v], 'rgba(255, 255, 255, 0.2)');
    line(context, box, [0, 0.985], [1, 0.985], 'rgba(255, 255, 255, 0.35)', 1.5);
  },
  engine(context, box) {
    band(context, box, PUMP_GREY, 0, 0.3);
    for (let v = 0.38; v < 1; v += 0.08) line(context, box, [0, v], [1, v], 'rgba(255, 255, 255, 0.07)');
    line(context, box, [0, 0.985], [1, 0.985], 'rgba(255, 255, 255, 0.35)', 1.5);
  },
  vacuumEngine(context, box) {
    band(context, box, PUMP_GREY, 0, 0.3);
    line(context, box, [0, 0.6], [1, 0.6], 'rgba(255, 255, 255, 0.3)');
    line(context, box, [0, 0.985], [1, 0.985], 'rgba(255, 255, 255, 0.35)', 1.5);
  },
  heavyEngine(context, box) {
    band(context, box, PUMP_GREY, 0, 0.32);
    band(context, box, STEEL, 0.72, 0.76);
    for (let v = 0.42; v < 0.72; v += 0.06) line(context, box, [0, v], [1, v], 'rgba(255, 255, 255, 0.08)');
    line(context, box, [0, 0.985], [1, 0.985], 'rgba(255, 255, 255, 0.35)', 1.5);
  },
  separator(context, box) {
    bolts(context, box, [0.1, 0.3, 0.5, 0.7, 0.9].map((u) => [u, 0.5]));
  },
  sideSeparator(context, box) {
    bolts(context, box, [0.2, 0.5, 0.8].map((v) => [0.5, v]));
  },
  nosecone(context, box) {
    band(context, box, STEEL, 0.95, 1);
    line(context, box, [0, 0.6], [1, 0.6], SEAM);
  },
  fins(context, box) {
    line(context, box, [0, 0.18], [0.82, FIN_SWEEP_SHARE + 0.1], SEAM);
    line(context, box, [0.82, FIN_SWEEP_SHARE + 0.1], [0.82, 1], SEAM);
  },
  telescope(context, box) {
    context.fillStyle = WINDOW;
    context.fillRect(box.left + 0.1 * box.width, box.top, 0.8 * box.width, 0.08 * box.height);
    line(context, box, [0, 0.4], [1, 0.4], SEAM);
  },
  solarPanel(context, box) {
    for (let u = 1 / 6; u < 1; u += 1 / 6) line(context, box, [u, 0], [u, 1], CELL_GAP);
    for (let v = 0.25; v < 1; v += 0.25) line(context, box, [0, v], [1, v], CELL_GAP);
  },
  battery(context, box) {
    for (let u = 1 / 8; u < 1; u += 1 / 8) line(context, box, [u, 0], [u, 1], SEAM);
  },
  rtg(context, box) {
    for (let v = 0.2; v < 0.9; v += 0.1) line(context, box, [0, v], [1, v], 'rgba(255, 255, 255, 0.12)');
  },
  reactionWheel(context, box) {
    for (const v of [1 / 3, 2 / 3]) line(context, box, [0, v], [1, v], SEAM);
  },
  antenna(context, box) {
    band(context, box, PUMP_GREY, 0, 0.4);
    band(context, box, PUMP_GREY, 0.78, 1);
  },
};

export function tracePart(context, type, box) {
  context.beginPath();
  OUTLINES[type].forEach((corner, k) => context[k ? 'lineTo' : 'moveTo'](...box.at(corner)));
  context.closePath();
}

export function partBox(left, top, width, height, mirrored = false) {
  return { left, top, width, height, at: ([u, v]) => [left + (mirrored ? 1 - u : u) * width, top + v * height] };
}

export function paintShroud(context, box) {
  context.save();
  context.globalAlpha *= SHROUD_OPACITY;
  band(context, box, PAINT.separator, 0, 1);
  context.restore();
  context.strokeStyle = EDGE;
  context.lineWidth = 1;
  context.strokeRect(box.left, box.top, box.width, box.height);
}

export function paintPart(context, type, box, { outline = EDGE, outlineWidth = 1 } = {}) {
  context.save();
  tracePart(context, type, box);
  context.fillStyle = litRound(context, box.left, box.width, PAINT[type]);
  context.fill();
  context.clip();
  DETAILS[type]?.(context, box);
  context.restore();
  tracePart(context, type, box);
  context.strokeStyle = outline;
  context.lineWidth = outlineWidth;
  context.stroke();
}
