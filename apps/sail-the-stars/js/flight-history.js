const KEPT_EVERY_MS = 1000;
const KEPT_FOR_MS = 10 * 60 * 1000;
const LONGEST_FRAME_MS = 1000;

export function createFlightHistory() {
  let playedMs = 0;
  let lastFrameMs = -Infinity;
  let kept = [];

  return {
    clear() {
      playedMs = 0;
      kept = [];
    },
    play(frameMs, running, flightToKeep) {
      const frameTookMs = Math.min(LONGEST_FRAME_MS, frameMs - lastFrameMs);
      lastFrameMs = frameMs;
      if (!running) return;
      playedMs += frameTookMs;
      if (kept.length && playedMs - kept.at(-1).playedMs < KEPT_EVERY_MS) return;
      kept = [...kept.filter((moment) => playedMs - moment.playedMs < KEPT_FOR_MS), { playedMs, flight: flightToKeep() }];
    },
    goBack(ms) {
      if (!kept.length) return null;
      const at = Math.max(0, kept.findLastIndex((moment) => moment.playedMs <= playedMs - ms));
      const { flight, playedMs: thenMs } = kept[at];
      const wentBackMs = playedMs - thenMs;
      playedMs = thenMs;
      kept = kept.slice(0, at + 1);
      return { flight, wentBackMs, furthest: at === 0 };
    },
  };
}
