const KEPT_SPACING_SHARE = 0.1;

const distanceBetween = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const FLOAT_EXACT_STEPS = 2 ** 24;

export function createFillStarTrail({ points, nearestPc, coarseStepPc }) {
  const farthestBackPc = nearestPc * 2 ** (points - 1);
  let travelledPc = 0;
  let lastCamera = null;
  let samples = [];

  function thinned() {
    const newest = samples[samples.length - 1];
    const firstNeeded = samples.findLastIndex((sample) => travelledPc - sample.at >= farthestBackPc);
    const kept = [samples[Math.max(firstNeeded, 0)]];
    for (const sample of samples.slice(Math.max(firstNeeded, 0) + 1, -1)) {
      if (sample.at - kept[kept.length - 1].at >= KEPT_SPACING_SHARE * (travelledPc - sample.at)) kept.push(sample);
    }
    if (newest !== kept[0]) kept.push(newest);
    return kept;
  }

  function follow(camera) {
    if (lastCamera) travelledPc += distanceBetween(camera, lastCamera);
    lastCamera = [...camera];
    if (samples.length && samples[samples.length - 1].at === travelledPc) return;
    samples.push({ at: travelledPc, place: lastCamera });
    samples = thinned();
  }

  function placeBack(backPc) {
    const at = travelledPc - backPc;
    if (at <= samples[0].at) return samples[0].place;
    for (let i = samples.length - 1; i > 0; i--) {
      const [older, newer] = [samples[i - 1], samples[i]];
      if (older.at > at) continue;
      const share = (at - older.at) / Math.max(newer.at - older.at, 1e-12);
      return older.place.map((value, axis) => value + (newer.place[axis] - value) * share);
    }
    return samples[samples.length - 1].place;
  }

  function offsets(camera) {
    const values = new Float32Array(points * 4);
    if (!samples.length) return values;
    for (let point = 0; point < points; point++) {
      const place = placeBack(nearestPc * 2 ** point);
      values.set([place[0] - camera[0], place[1] - camera[1], place[2] - camera[2], 0], point * 4);
    }
    return values;
  }

  function travelledCoarseAndFinePc() {
    const coarseSteps = Math.floor(travelledPc / coarseStepPc);
    return [(coarseSteps % FLOAT_EXACT_STEPS) * coarseStepPc, travelledPc - coarseSteps * coarseStepPc];
  }

  return { follow, offsets, travelledCoarseAndFinePc };
}
