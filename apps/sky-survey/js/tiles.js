import { compile } from './gl.js';
import { dot } from './sphere.js';

const MAX_IN_FLIGHT = 8;
const MAX_TEXTURES = 200;
const RETRY_MS = 20000;
const NEAREST_HIDDEN_DEPTH = -0.9;
const MOST_MESH_VERTICES = 17 * 17;
const SKY_FLOOR = 0.01;
const SKY_RAMP = 0.04;

const MESH_VERTEX = `#version 300 es
in vec2 a_clip;
in vec2 a_texture;
in vec2 a_image;
out vec2 v_texture;
out vec2 v_image;
void main() {
  v_texture = a_texture;
  v_image = a_image;
  gl_Position = vec4(a_clip, 0.0, 1.0);
}`;

const MESH_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D u_tile;
uniform float u_opacity;
uniform bool u_blendIntoSky;
uniform float u_footprintFeatherTexels;
uniform vec2 u_imageSize;
uniform float u_edgeFeatherPixels;
uniform float u_skyFloor;
uniform float u_skyRamp;
in vec2 v_texture;
in vec2 v_image;
out vec4 colour;
const int FEATHER_TAPS = 16;

float coverage(vec4 texel) {
  if (!u_blendIntoSky) return texel.a;
  return texel.a * smoothstep(u_skyFloor, u_skyFloor + u_skyRamp, max(texel.r, max(texel.g, texel.b)));
}

float footprintInterior() {
  vec2 texel = u_footprintFeatherTexels / vec2(textureSize(u_tile, 0));
  float sum = 0.0;
  for (int i = 0; i < FEATHER_TAPS; i++) {
    float angle = float(i) * 2.399963;
    float reach = sqrt((float(i) + 0.5) / float(FEATHER_TAPS));
    sum += coverage(texture(u_tile, v_texture + texel * reach * vec2(cos(angle), sin(angle))));
  }
  return smoothstep(0.3, 0.9, sum / float(FEATHER_TAPS));
}

void main() {
  vec4 texel = texture(u_tile, v_texture);
  float alpha = coverage(texel);
  if (u_footprintFeatherTexels > 0.0) alpha *= footprintInterior();
  if (u_edgeFeatherPixels > 0.0) {
    vec2 pixel = v_image * u_imageSize;
    vec2 fromEdge = min(pixel, u_imageSize - pixel);
    alpha *= smoothstep(0.0, u_edgeFeatherPixels, min(fromEdge.x, fromEdge.y));
  }
  colour = vec4(texel.rgb, alpha * u_opacity);
}`;

export function createTileStore(gl, onTileReady) {
  const tiles = new Map();
  let inFlight = 0;
  let frame = 0;
  let wanted = [];
  let inView = new Set();

  function upload(bitmap) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  async function fetchTile(key, url) {
    const entry = { state: 'loading', controller: new AbortController(), lastUsed: frame };
    tiles.set(key, entry);
    inFlight++;
    try {
      const response = await fetch(url, { signal: entry.controller.signal });
      if (response.status >= 400 && response.status < 500) {
        entry.state = 'missing';
      } else {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const bitmap = await createImageBitmap(await response.blob());
        entry.texture = upload(bitmap);
        bitmap.close();
        entry.state = 'ready';
      }
    } catch (error) {
      if (error.name === 'AbortError') tiles.delete(key);
      else Object.assign(entry, { state: 'failed', retryAt: performance.now() + RETRY_MS });
    } finally {
      inFlight--;
      onTileReady();
    }
  }

  function evictUnused() {
    const ready = [...tiles].filter(([, entry]) => entry.state === 'ready');
    const stale = ready.filter(([, entry]) => entry.lastUsed < frame).sort((a, b) => a[1].lastUsed - b[1].lastUsed);
    for (const [key, entry] of stale.slice(0, Math.max(0, ready.length - MAX_TEXTURES))) {
      gl.deleteTexture(entry.texture);
      tiles.delete(key);
    }
  }

  return {
    beginFrame() {
      frame++;
      wanted = [];
      inView = new Set();
    },
    state: (key) => tiles.get(key)?.state,
    want(key, url, priority, allowed = true) {
      inView.add(key);
      const entry = tiles.get(key);
      const due = !entry || (entry.state === 'failed' && performance.now() >= entry.retryAt);
      if (allowed && due) wanted.push({ key, url, priority });
    },
    readyTexture(key) {
      const entry = tiles.get(key);
      if (entry?.state !== 'ready') return null;
      entry.lastUsed = frame;
      return entry.texture;
    },
    endFrame() {
      for (const [key, entry] of tiles) if (entry.state === 'loading' && !inView.has(key)) entry.controller.abort();
      wanted.sort((a, b) => a.priority - b.priority);
      for (const want of wanted) {
        if (inFlight >= MAX_IN_FLIGHT) break;
        if (!tiles.has(want.key)) fetchTile(want.key, want.url);
      }
      evictUnused();
    },
    loading: () => inFlight,
  };
}

export function gridIndices(steps) {
  const indices = [];
  const row = steps + 1;
  for (let j = 0; j < steps; j++) {
    for (let i = 0; i < steps; i++) {
      const a = j * row + i;
      indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  return new Uint16Array(indices);
}

export function skyProjector(basis, scale, width, height) {
  const { forward, west, north } = basis;
  return (v) => {
    const z = dot(v, forward);
    if (z < NEAREST_HIDDEN_DEPTH) return null;
    const stretch = (2 / (1 + z)) * scale;
    return [(dot(v, west) * stretch) / (width / 2), (dot(v, north) * stretch) / (height / 2)];
  };
}

export function createMeshDrawer(gl) {
  const shader = compile(gl, MESH_VERTEX, MESH_FRAGMENT);
  const vao = gl.createVertexArray();
  const vertexBuffer = gl.createBuffer();
  const vertexData = new Float32Array(MOST_MESH_VERTICES * 6);
  const hidden = new Uint8Array(MOST_MESH_VERTICES);
  const partialIndexBuffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertexData.byteLength, gl.DYNAMIC_DRAW);
  for (const [name, offset] of [['a_clip', 0], ['a_texture', 8], ['a_image', 16]]) {
    const location = shader.attribute(name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 24, offset);
  }
  gl.bindVertexArray(null);
  const indexBuffers = new Map();

  function indicesFor(steps) {
    if (!indexBuffers.has(steps)) {
      const indices = gridIndices(steps);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      indexBuffers.set(steps, { buffer, count: indices.length, indices });
    }
    return indexBuffers.get(steps);
  }

  return {
    begin(opacity) {
      gl.useProgram(shader.program);
      gl.uniform1f(shader.uniforms.u_opacity, opacity);
      gl.uniform1f(shader.uniforms.u_skyFloor, SKY_FLOOR);
      gl.uniform1f(shader.uniforms.u_skyRamp, SKY_RAMP);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    },
    style({ blendIntoSky = false, footprintFeatherTexels = 0, imageSize = [1, 1], edgeFeatherPixels = 0 }) {
      gl.uniform1i(shader.uniforms.u_blendIntoSky, blendIntoSky);
      gl.uniform1f(shader.uniforms.u_footprintFeatherTexels, footprintFeatherTexels);
      gl.uniform2fv(shader.uniforms.u_imageSize, imageSize);
      gl.uniform1f(shader.uniforms.u_edgeFeatherPixels, edgeFeatherPixels);
    },
    draw(mesh, texture, project) {
      let k = 0;
      let hiddenCount = 0;
      for (let n = 0; n < mesh.points.length; n++) {
        const clip = project(mesh.points[n]);
        hidden[n] = clip ? 0 : 1;
        hiddenCount += hidden[n];
        vertexData[k++] = clip ? clip[0] : 0;
        vertexData[k++] = clip ? clip[1] : 0;
        vertexData[k++] = mesh.texture[2 * n];
        vertexData[k++] = mesh.texture[2 * n + 1];
        vertexData[k++] = mesh.image[2 * n];
        vertexData[k++] = mesh.image[2 * n + 1];
      }
      if (hiddenCount === mesh.points.length) return;
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertexData, 0, k);
      const grid = indicesFor(mesh.steps);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      if (hiddenCount === 0) {
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, grid.buffer);
        gl.drawElements(gl.TRIANGLES, grid.count, gl.UNSIGNED_SHORT, 0);
        return;
      }
      const shown = [];
      for (let t = 0; t < grid.count; t += 3) {
        const [a, b, c] = [grid.indices[t], grid.indices[t + 1], grid.indices[t + 2]];
        if (!hidden[a] && !hidden[b] && !hidden[c]) shown.push(a, b, c);
      }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, partialIndexBuffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(shown), gl.DYNAMIC_DRAW);
      gl.drawElements(gl.TRIANGLES, shown.length, gl.UNSIGNED_SHORT, 0);
    },
    end() {
      gl.bindVertexArray(null);
    },
  };
}
