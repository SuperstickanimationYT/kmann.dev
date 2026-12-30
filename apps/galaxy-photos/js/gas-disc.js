import { bindTextures, createProgram, createTarget, setUniforms } from './gl.js';
import { GAS_ANGLES, GAS_MOVE, GAS_PULL, GAS_PUSH, GAS_RINGS, GAS_SETTLE, GAS_START } from './shaders/gas-disc.js';
import { FULLSCREEN_VERTEX } from './shaders/map.js';

const STEPS = 280;
const STEPS_PER_YIELD = 8;

export function createGasDisc(gl) {
  const [start, pull, push, settle, move] = [GAS_START, GAS_PULL, GAS_PUSH, GAS_SETTLE, GAS_MOVE].map((source) => createProgram(gl, FULLSCREEN_VERTEX, source));
  const vao = gl.createVertexArray();
  const [gas, pulls, pushed, settled] = Array.from({ length: 4 }, () => {
    const target = createTarget(gl, GAS_ANGLES, GAS_RINGS);
    gl.bindTexture(gl.TEXTURE_2D, target.textures[0]);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    return { ...target, texture: target.textures[0] };
  });
  gl.bindTexture(gl.TEXTURE_2D, gas.texture);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  let builtKey = '';

  function draw(program, target, uniforms, textures = {}) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, GAS_ANGLES, GAS_RINGS);
    gl.useProgram(program.program);
    bindTextures(gl, program, textures);
    setUniforms(gl, program, uniforms);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function refreshMipmap() {
    gl.bindTexture(gl.TEXTURE_2D, gas.texture);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  function* build(galaxy) {
    const key = JSON.stringify(galaxy);
    if (key === builtKey) return;
    builtKey = '';
    draw(pull, pulls, galaxy);
    draw(start, gas, galaxy);
    refreshMipmap();
    for (let step = 0; step < STEPS; step++) {
      const uniforms = { ...galaxy, uStep: step };
      draw(push, pushed, uniforms, { uState: gas.texture, uPull: pulls.texture });
      draw(settle, settled, uniforms, { uState: pushed.texture, uUnpushed: gas.texture });
      draw(move, gas, uniforms, { uState: settled.texture });
      refreshMipmap();
      if (step % STEPS_PER_YIELD === STEPS_PER_YIELD - 1) yield (step + 1) / STEPS;
    }
    builtKey = key;
  }

  return { build, texture: () => gas.texture };
}
