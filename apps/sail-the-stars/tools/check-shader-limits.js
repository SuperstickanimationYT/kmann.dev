import * as shaders from '../js/shaders.js';

const MOST_UNIFORM_VECTORS = 224;

const gl = document.createElement('canvas').getContext('webgl2');
const vectorsOf = Object.fromEntries(
  Object.getOwnPropertyNames(WebGL2RenderingContext).flatMap((name) => {
    const numeric = name.match(/^(?:FLOAT|INT|UNSIGNED_INT|BOOL)(?:_VEC[234]|_MAT([234])(?:x[234])?)?$/);
    return numeric ? [[WebGL2RenderingContext[name], Number(numeric[1] ?? 1)]] : [];
  }),
);

function startLinking(name) {
  const program = gl.createProgram();
  const sources = { [gl.VERTEX_SHADER]: shaders[name.replace('_FRAGMENT', '_VERTEX')] ?? shaders.FULLSCREEN_VERTEX, [gl.FRAGMENT_SHADER]: shaders[name] };
  for (const [type, source] of Object.entries(sources)) {
    const shader = gl.createShader(Number(type));
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return { name, program };
}

function uniformVectors(program) {
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  const uniforms = Array.from({ length: count }, (_, i) => gl.getActiveUniform(program, i));
  return uniforms
    .filter(({ name }) => gl.getUniformLocation(program, name))
    .reduce((sum, { type, size }) => sum + (vectorsOf[type] ?? 0) * size, 0);
}

export const results = Object.keys(shaders)
  .filter((name) => name.endsWith('_FRAGMENT'))
  .map(startLinking)
  .map(({ name, program }) => {
    const linked = gl.getProgramParameter(program, gl.LINK_STATUS);
    const vectors = linked ? uniformVectors(program) : null;
    return { name, vectors, verdict: !linked ? `did not link: ${gl.getProgramInfoLog(program)}` : vectors > MOST_UNIFORM_VECTORS ? 'TOO MANY' : 'ok' };
  })
  .sort((a, b) => (b.vectors ?? Infinity) - (a.vectors ?? Infinity));

console.table(results);
