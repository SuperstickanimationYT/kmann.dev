import { FINISH } from './model-builder.js';
import { anglesOf, FIN_SWEEP_SHARE, noseconeRadiusShare, PARTS, placesOf, specOf } from './rocket-stages.js';
import { addModel } from './spacecraft-models.js';

export const FEET_BELOW_ORIGIN_M = 2;

const { white, grey, dark, black, glass, steel, red, gold } = FINISH;
const BAND_M = 0.14;
const BAND_LIFT_M = 0.015;
const WITHIN_BAND_M = BAND_M / 2;
const CAPSULE_TOP_SHARE = 0.36;
const ENGINE_EXIT_SHARE = 0.5;
const GAS_WITHIN_NOZZLE_SHARE = 0.85;
const ENGINES = {
  engine: { mount: { fromShare: 0.7, radiusShare: 0.22 }, bell: [[0, ENGINE_EXIT_SHARE], [0.7, 0.2]] },
  vacuumEngine: { mount: { fromShare: 0.7, radiusShare: 0.13 }, bell: [[0, ENGINE_EXIT_SHARE], [0.22, 0.42], [0.42, 0.3], [0.56, 0.17], [0.64, 0.07], [0.7, 0.09]], extension: steel },
  heavyEngine: { mount: { fromShare: 0.68, radiusShare: 0.24 }, bell: [[0, ENGINE_EXIT_SHARE], [0.25, 0.42], [0.45, 0.3], [0.56, 0.19], [0.62, 0.13], [0.68, 0.17]], extension: grey },
  storableEngine: { mount: { fromShare: 0.74, radiusShare: 0.18 }, bell: [[0, ENGINE_EXIT_SHARE], [0.24, 0.43], [0.44, 0.33], [0.6, 0.21], [0.7, 0.11], [0.74, 0.14]], extension: gold },
};
const PARACHUTE = { radiusShare: 0.34, tipShare: 0.12, wallShare: 0.55 };
const SHROUD = { outsideBeyondSeparatorM: 0.02, wallM: 0.03 };
const POD_LIFT_SHARE = 0.3;
const TELESCOPE = { tubeShare: 0.3, shadeShare: 0.5, shadeFromShare: 0.4, mirrorDepthShare: 0.8 };
const ANTENNA = { mountShare: 0.22, mountRadiusShare: 0.08, dishDepthShare: 0.38, reflectorRadiusShare: 0.075, struts: 3, strutFootShare: 0.6, strutRadiusM: 0.025 };
const LEG = { strutRadiusM: 0.12, braceRadiusM: 0.07, footRadiusM: 0.4, braceShare: 0.45 };
const CANOPY = { depthShare: 0.45, linesShare: 1.3, lines: 16, lineRadiusM: 0.04, splayRadians: 0.3 };
export const CANOPY_STEPS = 4;

const engineShape = ({ mount, bell, extension = dark }) => (b, at, { widthM, heightM }) => {
  b.tube(at(heightM * mount.fromShare), at(heightM), widthM * mount.radiusShare, grey);
  bell.slice(1).forEach(([toShare, narrowShare], k) => {
    const [fromShare, wideShare] = bell[k];
    b.tube(at(heightM * toShare), at(heightM * fromShare), widthM * narrowShare, k ? dark : extension, { end: widthM * wideShare, open: true });
  });
};

const tankShape = (skin, endBands) => (b, at, { widthM, heightM }) => {
  const radius = widthM / 2;
  b.tube(at(WITHIN_BAND_M), at(heightM - WITHIN_BAND_M), radius, skin);
  b.tube(at(0), at(BAND_M), radius + BAND_LIFT_M, endBands);
  b.tube(at(heightM - BAND_M), at(heightM), radius + BAND_LIFT_M, endBands);
};

const SHAPES = {
  ...Object.fromEntries(Object.entries(ENGINES).map(([type, engine]) => [type, engineShape(engine)])),
  capsule(b, at, { widthM, heightM }) {
    const radius = widthM / 2;
    const radiusWithinBand = radius * (1 - ((1 - CAPSULE_TOP_SHARE) * WITHIN_BAND_M) / heightM);
    b.tube(at(WITHIN_BAND_M), at(heightM), radiusWithinBand, white, { end: radius * CAPSULE_TOP_SHARE });
    b.tube(at(0), at(BAND_M), radius + BAND_LIFT_M, dark);
    const windowRadius = radius * (1 - (1 - CAPSULE_TOP_SHARE) * 0.45);
    const [x, y, z] = at(heightM * 0.45);
    b.box([x + windowRadius, y, z], [0.08, 0.5, 0.4], glass);
  },
  parachute(b, at, { widthM, heightM }) {
    const radius = widthM * PARACHUTE.radiusShare;
    b.tube(at(0), at(heightM * PARACHUTE.wallShare), radius, grey);
    b.tube(at(heightM * PARACHUTE.wallShare), at(heightM), radius, grey, { end: widthM * PARACHUTE.tipShare });
  },
  heatShield(b, at, { widthM, heightM }) {
    b.tube(at(0), at(heightM), widthM * 0.47, dark, { end: widthM / 2 });
  },
  tank: tankShape(white, grey),
  storableTank: tankShape(steel, gold),
  nosecone(b, at, { widthM, heightM }) {
    b.ogive(at(0), [0, 0, 1], widthM / 2, heightM, noseconeRadiusShare, white);
    b.tube(at(0), at(BAND_M), widthM / 2 + BAND_LIFT_M, grey);
  },
  separator(b, at, { widthM, heightM }, { shroudM }) {
    b.tube(at(0), at(heightM), widthM / 2, black);
    if (!shroudM) return;
    const outerRadius = widthM / 2 + SHROUD.outsideBeyondSeparatorM;
    const [foot, rim] = [at(0), at(heightM + shroudM)];
    b.tube(foot, rim, outerRadius, black, { open: true });
    const radiusFacingInward = SHROUD.wallM - outerRadius;
    b.tube(foot, rim, radiusFacingInward, grey, { open: true });
  },
  sideSeparator(b, at, { widthM, heightM }) {
    b.box(at(heightM / 2), [widthM, widthM * 1.5, heightM], grey);
  },
  reactionWheel(b, at, { widthM, heightM }) {
    for (let k = 0; k < WHEELS_STACKED; k++) b.tube(at((k * heightM) / WHEELS_STACKED), at(((k + 1) * heightM) / WHEELS_STACKED), widthM / 2, k % 2 ? grey : steel);
  },
  battery(b, at, { widthM, heightM }) {
    b.box(at(heightM / 2), [widthM, widthM * 0.33, heightM], gold);
  },
  rtg(b, at, { widthM, heightM }) {
    b.tube(at(0), at(heightM), (widthM / 2) * RTG_FIN.coreShare, dark);
    for (const angle of anglesOf(RTG_FIN.count)) {
      const outward = [Math.cos(angle), Math.sin(angle), 0];
      const [x, y, z] = at(heightM / 2);
      b.box([x + (outward[0] * widthM) / 4, y + (outward[1] * widthM) / 4, z], [RTG_FIN.thicknessM, widthM / 2, heightM * 0.8], dark, { forward: [0, 0, 1], up: outward });
    }
  },
  telescope(b, at, { widthM, heightM }) {
    const shadeFrom = heightM * TELESCOPE.shadeFromShare;
    b.tube(at(0), at(shadeFrom), widthM * TELESCOPE.tubeShare, grey);
    b.tube(at(shadeFrom), at(heightM), widthM * TELESCOPE.shadeShare, white, { open: true });
    b.disc(at(heightM * TELESCOPE.mirrorDepthShare), [0, 0, 1], widthM * TELESCOPE.shadeShare, black);
  },
  antenna(b, at, { widthM, heightM }) {
    const { mountShare, mountRadiusShare, dishDepthShare, reflectorRadiusShare, struts, strutFootShare, strutRadiusM } = ANTENNA;
    const radius = widthM / 2;
    const dishFrom = heightM * mountShare;
    const depth = heightM * dishDepthShare;
    const reflectorRadius = widthM * reflectorRadiusShare;
    b.tube(at(0), at(dishFrom), widthM * mountRadiusShare, grey);
    b.dish(at(dishFrom), [0, 0, 1], radius, depth, white, grey);
    b.tube(at(heightM * 0.92), at(heightM), reflectorRadius, grey);
    for (const angle of anglesOf(struts)) {
      const beside = (lift, out) => at(lift).map((value, axis) => value + [Math.cos(angle), Math.sin(angle), 0][axis] * out);
      b.tube(beside(dishFrom + depth * strutFootShare ** 2, radius * strutFootShare), beside(heightM * 0.92, reflectorRadius), strutRadiusM, grey, { sides: 6 });
    }
  },
};

const WHEELS_STACKED = 3;
const RTG_FIN = { count: 8, thicknessM: 0.02, coreShare: 0.4 };

function solarPanelsAt(b, part, bottomZ) {
  const { widthM, heightM } = PARTS.solarPanel;
  for (const { place, facing } of placesOf(part)) {
    b.panel([...place, bottomZ + heightM / 2], [widthM, heightM], { across: [Math.cos(facing), Math.sin(facing), 0], normal: [-Math.sin(facing), Math.cos(facing), 0] });
  }
}

function legsAt(b, part, bottomZ) {
  const { widthM, heightM } = PARTS.legs;
  for (const { place: [x, y], facing } of placesOf(part)) {
    const out = (outwardM, lift) => [x + outwardM * Math.cos(facing), y + outwardM * Math.sin(facing), bottomZ + lift];
    const foot = out(widthM / 2, LEG.footRadiusM * 0.2);
    b.tube(out(-widthM / 2, heightM), foot, LEG.strutRadiusM, grey, { sides: 6 });
    b.tube(out(-widthM / 2, heightM * LEG.braceShare), out(widthM * 0.2, LEG.footRadiusM), LEG.braceRadiusM, grey, { sides: 6 });
    b.disc(foot, [0, 0, 1], LEG.footRadiusM, steel);
  }
}

function finsAt(b, part, bottomZ) {
  const { widthM, heightM, plate } = PARTS.fins;
  for (const { place: [x, y], facing } of placesOf(part)) {
    const corner = (outwardM, lift) => [x + outwardM * Math.cos(facing), y + outwardM * Math.sin(facing), bottomZ + lift];
    b.slab([corner(-widthM / 2, 0), corner(widthM / 2, 0), corner(widthM / 2, heightM * (1 - FIN_SWEEP_SHARE)), corner(-widthM / 2, heightM)], plate.thicknessM, grey);
  }
}

const BUILT_FACING_OUTWARD = { legs: legsAt, solarPanel: solarPanelsAt, fins: finsAt };

const zOf = (y, bottomM) => y - bottomM - FEET_BELOW_ORIGIN_M;

export function modelOfParts(parts, bottomM) {
  const name = `rocket ${bottomM} ${JSON.stringify(parts.map(({ type, x, y, copies, left, around, lengthM, shroudM, angle, facing }) => [type, x, y, copies, left, around, lengthM, shroudM, angle, facing]))}`;
  addModel(name, (b) => {
    for (const part of parts) {
      const facingOutward = BUILT_FACING_OUTWARD[part.type];
      if (facingOutward) facingOutward(b, part, zOf(part.y, bottomM));
      else for (const { place: [cx, cy] } of placesOf(part)) SHAPES[part.type](b, (lift) => [cx, cy, zOf(part.y, bottomM) + lift], specOf(part), part);
    }
  });
  return name;
}

export function nozzlesOf(engines, bottomM) {
  return engines.flatMap((engine) => {
    const { widthM, vacuumThrustN, propellant } = specOf(engine);
    return placesOf(engine).map(({ place: [x, y] }) => ({ place: [x, y, zOf(engine.y, bottomM)], radiusM: widthM * ENGINE_EXIT_SHARE * GAS_WITHIN_NOZZLE_SHARE, thrustN: vacuumThrustN, clearFlame: propellant === 'storable' }));
  });
}

export const canopyTopZ = (parachutes, bottomM) => Math.max(...parachutes.map(({ y }) => zOf(y + PARTS.parachute.heightM, bottomM)));

export function canopyModel(count, step) {
  const name = `canopy ${count} ${step}`;
  const radiusM = Math.sqrt(PARTS.parachute.canopyDragAreaM2 / Math.PI) * (step / CANOPY_STEPS);
  const linesM = 2 * Math.sqrt(PARTS.parachute.canopyDragAreaM2 / Math.PI) * CANOPY.linesShare;
  addModel(name, (b) => {
    for (const angle of anglesOf(count)) {
      const splay = count > 1 ? CANOPY.splayRadians : 0;
      const axis = [Math.sin(splay) * Math.cos(angle), Math.sin(splay) * Math.sin(angle), Math.cos(splay)];
      const top = axis.map((value) => value * linesM);
      b.dish(top, axis.map((value) => -value), radiusM, radiusM * CANOPY.depthShare, white, red);
      const rimAxes = [[Math.cos(splay) * Math.cos(angle), Math.cos(splay) * Math.sin(angle), -Math.sin(splay)], [-Math.sin(angle), Math.cos(angle), 0]];
      for (const line of anglesOf(CANOPY.lines)) {
        const rim = top.map((value, i) => value - axis[i] * radiusM * CANOPY.depthShare + radiusM * (Math.cos(line) * rimAxes[0][i] + Math.sin(line) * rimAxes[1][i]));
        b.tube([0, 0, 0], rim, CANOPY.lineRadiusM, white, { sides: 4, open: true });
      }
    }
  });
  return name;
}

export function podsOf(top, bottomM) {
  const { widthM, heightM } = specOf(top);
  return [widthM / 2 + 0.12, zOf(top.y, bottomM) + heightM * POD_LIFT_SHARE];
}
