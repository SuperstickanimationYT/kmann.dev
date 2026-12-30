export function createContext(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, premultipliedAlpha: false });
  if (!gl) return null;
  if (!gl.getExtension('EXT_color_buffer_float')) return null;
  return gl;
}

function startCompiling(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

function isLinked(gl, program) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  return !parallel || gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR);
}

export function startProgram(gl, vertexSource, fragmentSource) {
  const program = gl.createProgram();
  const shaders = [startCompiling(gl, gl.VERTEX_SHADER, vertexSource), startCompiling(gl, gl.FRAGMENT_SHADER, fragmentSource)];
  shaders.forEach((shader) => gl.attachShader(program, shader));
  gl.linkProgram(program);
  return {
    ready: () => isLinked(gl, program),
    finish: () => finishProgram(gl, program, shaders),
  };
}

function finishProgram(gl, program, shaders) {
  for (const shader of shaders) if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));

  const uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const { name } = gl.getActiveUniform(program, i);
    uniforms[name.replace(/\[0\]$/, '')] = gl.getUniformLocation(program, name);
  }
  return { program, uniforms };
}

export function createProgram(gl, vertexSource, fragmentSource) {
  return startProgram(gl, vertexSource, fragmentSource).finish();
}

const PROGRAM_POLL_MS = 50;
const nextPoll = () => new Promise((resolve) => setTimeout(resolve, PROGRAM_POLL_MS));

export async function createPrograms(gl, sources, showProgress, onLinked = {}) {
  const linking = new Map(Object.entries(sources).map(([name, source]) => [name, startProgram(gl, ...source)]));
  const linked = {};
  while (linking.size > 0) {
    await nextPoll();
    for (const [name, program] of linking) {
      if (!program.ready()) continue;
      linking.delete(name);
      linked[name] = program.finish();
      onLinked[name]?.(linked[name]);
    }
    showProgress(Object.keys(linked).length, Object.keys(sources).length);
  }
  await nextPoll();
  return linked;
}

export function setUniforms(gl, { uniforms }, values) {
  for (const [name, value] of Object.entries(values)) {
    const location = uniforms[name];
    if (location === undefined) continue;
    if (typeof value === 'number') gl.uniform1f(location, value);
    else if (value.int !== undefined) gl.uniform1i(location, value.int);
    else if (value.uint !== undefined) gl.uniform1ui(location, value.uint);
    else if (value.floats) gl.uniform1fv(location, value.floats);
    else if (value.vec3s) gl.uniform3fv(location, value.vec3s.flat());
    else if (value.vec4s) gl.uniform4fv(location, value.vec4s.flat());
    else if (value.length === 2) gl.uniform2fv(location, value);
    else if (value.length === 3) gl.uniform3fv(location, value);
    else if (value.length === 4) gl.uniform4fv(location, value);
    else if (value.length === 9) gl.uniformMatrix3fv(location, false, value);
  }
}

export function createFloatTexture(gl, width, height) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

function createColourTexture(gl, width, height) {
  const texture = createFloatTexture(gl, width, height);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  return texture;
}

function createLightTexture(gl, width, height) {
  const texture = createFloatTexture(gl, width, height);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R11F_G11F_B10F, width, height, 0, gl.RGB, gl.HALF_FLOAT, null);
  return texture;
}

export const createLightTarget = (gl, width, height) => createTargetOf(gl, width, height, [createLightTexture(gl, width, height)]);

export const createMaterialTarget = (gl, width, height) => createTargetOf(gl, width, height, [createFloatTexture(gl, width, height), createColourTexture(gl, width, height)]);

export const createTarget = (gl, width, height, layers = 1) => createTargetOf(gl, width, height, Array.from({ length: layers }, () => createFloatTexture(gl, width, height)));

function createTargetOf(gl, width, height, textures) {
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  textures.forEach((texture, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, texture, 0));
  gl.drawBuffers(textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const destroy = () => {
    textures.forEach((texture) => gl.deleteTexture(texture));
    gl.deleteFramebuffer(framebuffer);
  };
  return { framebuffer, textures, width, height, destroy };
}

export function withStencil(gl, target) {
  const stencil = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, stencil);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, target.width, target.height);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, stencil);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const destroy = () => {
    gl.deleteRenderbuffer(stencil);
    target.destroy();
  };
  return { ...target, destroy };
}

function samplerLocations(gl, program) {
  const samplerTypes = new Set([
    gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_CUBE, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_2D_ARRAY_SHADOW, gl.SAMPLER_CUBE_SHADOW,
    gl.INT_SAMPLER_2D, gl.INT_SAMPLER_3D, gl.INT_SAMPLER_CUBE, gl.INT_SAMPLER_2D_ARRAY,
    gl.UNSIGNED_INT_SAMPLER_2D, gl.UNSIGNED_INT_SAMPLER_3D, gl.UNSIGNED_INT_SAMPLER_CUBE, gl.UNSIGNED_INT_SAMPLER_2D_ARRAY,
  ]);
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  return Array.from({ length: count }, (_, i) => gl.getActiveUniform(program, i))
    .filter(({ type }) => samplerTypes.has(type))
    .flatMap(({ name, size }) => Array.from({ length: size }, (_, k) => gl.getUniformLocation(program, size > 1 ? name.replace(/\[0\]$/, `[${k}]`) : name)));
}

export function compileVariantForTarget(gl, { program }, target, vao) {
  gl.bindTexture(gl.TEXTURE_2D, null);
  const viewport = gl.getParameter(gl.VIEWPORT);
  const samplers = samplerLocations(gl, program);
  gl.useProgram(program);
  const units = samplers.map((location) => gl.getUniform(program, location));
  samplers.forEach((location, unit) => gl.uniform1i(location, unit));
  gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
  gl.viewport(0, 0, 1, 1);
  gl.bindVertexArray(vao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindVertexArray(null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(...viewport);
  samplers.forEach((location, i) => gl.uniform1i(location, units[i]));
  target.destroy();
}

export function createFullFloatTarget(gl, width, height) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, width, height);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const destroy = () => {
    gl.deleteTexture(texture);
    gl.deleteFramebuffer(framebuffer);
  };
  return { framebuffer, texture, width, height, destroy };
}

export function createSurfaceTarget(gl, width, height, depth) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16UI, width, height);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  const destroy = () => {
    gl.deleteTexture(texture);
    gl.deleteFramebuffer(framebuffer);
  };
  return { framebuffer, texture, destroy };
}

export function createByteTarget(gl, width, height) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const destroy = () => {
    gl.deleteTexture(texture);
    gl.deleteFramebuffer(framebuffer);
  };
  return { framebuffer, texture, width, height, destroy };
}

export function bindTextures(gl, program, textures) {
  Object.entries(textures).forEach(([name, texture], unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(program.uniforms[name], unit);
  });
}

export function withTexturesBound(gl, bindings, drawing) {
  const used = bindings.filter(([, texture]) => texture);
  const before = used.map(([unit]) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    return gl.getParameter(gl.TEXTURE_BINDING_2D);
  });
  for (const [unit, texture] of used) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }
  drawing();
  used.forEach(([unit], k) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, before[k]);
  });
  gl.activeTexture(gl.TEXTURE0);
}
