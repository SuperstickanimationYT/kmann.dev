export function guardGraphics(canvas, onLost) {
  let losses = 0;
  const isLost = () => Boolean(canvas.getContext('webgl2')?.isContextLost());
  const givenBack = () => new Promise((resolve) => canvas.addEventListener('webglcontextrestored', resolve, { once: true }));

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    losses += 1;
    onLost();
  });

  async function build(make) {
    for (;;) {
      const lossesBefore = losses;
      const outcome = await make().then((made) => ({ made }), (error) => ({ error }));
      if (isLost()) await givenBack();
      else if (losses === lossesBefore) {
        if (outcome.error) throw outcome.error;
        return outcome.made;
      }
    }
  }

  return { isLost, givenBack, build };
}
