const SLICE_BUDGET_MS = 8;
const CAUTIOUS_MS_PER_PIXEL = 0.002;
const MS_PER_PIXEL_EASE = 0.3;
const FEWEST_SLICE_PIXELS = 512;
const MOST_SLICE_PIXELS = 65536;
const NANOSECONDS_PER_MS = 1e6;

export function createSharpeningPace(gl) {
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let msPerPixel = CAUTIOUS_MS_PER_PIXEL;
  let timing = [];

  function learnFromFinishedSlices() {
    if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
      timing.forEach(({ query }) => gl.deleteQuery(query));
      timing = [];
      return;
    }
    while (timing.length && gl.getQueryParameter(timing[0].query, gl.QUERY_RESULT_AVAILABLE)) {
      const { query, pixels } = timing.shift();
      const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / NANOSECONDS_PER_MS;
      gl.deleteQuery(query);
      msPerPixel += (ms / pixels - msPerPixel) * MS_PER_PIXEL_EASE;
    }
  }

  return {
    slicePixels() {
      if (timer) learnFromFinishedSlices();
      return Math.min(MOST_SLICE_PIXELS, Math.max(FEWEST_SLICE_PIXELS, SLICE_BUDGET_MS / msPerPixel));
    },
    drawTimed(pixels, draw) {
      if (!timer) {
        draw();
        return;
      }
      const query = gl.createQuery();
      gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      draw();
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      timing.push({ query, pixels });
    },
  };
}
