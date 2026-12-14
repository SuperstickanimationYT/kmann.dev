import { compile } from './gl.js';
import { BASE_TILES, tileOnFace, tilePoint } from './healpix.js';
import { DEGREES, angleBetween, dot, pixelsPerStereoUnit, unproject, viewBasis } from './sphere.js';

const CDS = 'https://alasky.cds.unistra.fr';

export const WHOLE_SKY_SURVEYS = {
  dss2: { name: 'DSS2', url: `${CDS}/DSS/DSSColor`, maxOrder: 9, format: 'jpg' },
  panstarrs: { name: 'Pan-STARRS', url: `${CDS}/Pan-STARRS/DR1/color-i-r-g`, maxOrder: 11, format: 'jpg' },
  legacy: { name: 'DESI Legacy', url: `${CDS}/DESI-legacy-surveys/DR11/CDS_P_DESI-Legacy-Surveys_DR11_color`, maxOrder: 11, format: 'png' },
  twomass: { name: '2MASS', url: `${CDS}/2MASS/Color`, maxOrder: 9, format: 'jpg' },
};

export const CLOSE_UPS = {
  eso: { name: 'ESO', url: `${CDS}/ESO-outreach/CDS_P_ESO_EPO`, maxOrder: 12, format: 'png' },
  euclid: { name: 'Euclid', url: `${CDS}/Euclid/ERO/CDS_P_Euclid_ERO_color`, maxOrder: 12, format: 'png' },
  phat: { name: 'Hubble PHAT', url: `${CDS}/PHAT/color`, maxOrder: 14, format: 'png' },
  hubble: { name: 'Hubble', url: `${CDS}/HST-outreach/CDS_P_HST_EPO`, maxOrder: 14, format: 'png' },
  webb: { name: 'Webb', url: `${CDS}/JWST-outreach/CDS_P_JWST_EPO`, maxOrder: 14, format: 'png' },
};

const TILE_PIXELS = 512;
const BASE_TILE_DEGREES = Math.sqrt(Math.PI / 3) / DEGREES;
const COARSE_LEVELS_UP = 3;
const MAX_IN_FLIGHT = 8;
const MAX_TEXTURES = 160;
const MAX_SHAPES = 20000;
const RETRY_MS = 20000;
const NEAREST_HIDDEN_DEPTH = -0.5;
const CULL_MARGIN = 1.2;

const TILE_VERTEX = `#version 300 es
in vec2 a_clip;
in vec2 a_texture;
out vec2 v_texture;
void main() {
  v_texture = a_texture;
  gl_Position = vec4(a_clip, 0.0, 1.0);
}`;

const TILE_FRAGMENT = `#version 300 es
precision mediump float;
uniform sampler2D u_tile;
uniform float u_opacity;
in vec2 v_texture;
out vec4 colour;
void main() {
  vec4 texel = texture(u_tile, v_texture);
  colour = vec4(texel.rgb, texel.a * u_opacity);
}`;

export function tileOrderFor(field, width, maxOrder) {
  const screenPixelDegrees = field / DEGREES / width;
  const order = Math.ceil(Math.log2(BASE_TILE_DEGREES / TILE_PIXELS / screenPixelDegrees));
  return Math.max(0, Math.min(maxOrder, order));
}

function subdivisionsFor(order) {
  if (order <= 2) return 16;
  return order <= 5 ? 8 : 4;
}

function tileUrl(survey, order, pix) {
  return `${survey.url}/Norder${order}/Dir${Math.floor(pix / 10000) * 10000}/Npix${pix}.${survey.format}`;
}

const shapes = new Map();

function shapeOf(order, pix) {
  const key = `${order}/${pix}`;
  let shape = shapes.get(key);
  if (shape) return shape;
  if (shapes.size > MAX_SHAPES) shapes.clear();
  const tile = tileOnFace(order, pix);
  const steps = subdivisionsFor(order);
  const points = [];
  for (let j = 0; j <= steps; j++) for (let i = 0; i <= steps; i++) points.push(tilePoint(tile, i / steps, j / steps));
  const centre = tilePoint(tile, 0.5, 0.5);
  const corners = [points[0], points[steps], points[points.length - 1 - steps], points[points.length - 1]];
  shape = { order, pix, steps, points, centre, radius: CULL_MARGIN * Math.max(...corners.map((corner) => angleBetween(centre, corner))) };
  shapes.set(key, shape);
  return shape;
}

function viewRadius(view, width, height) {
  const forward = viewBasis(view).forward;
  return Math.max(...[[0, 0], [width, 0], [0, height], [width, height]].map(([x, y]) => angleBetween(forward, unproject(view, width, height, x, y))));
}

function visibleTiles(forward, radius, coarseOrder, targetOrder, isMissing) {
  const coarse = [];
  const target = [];
  const visit = (order, pix) => {
    const shape = shapeOf(order, pix);
    if (angleBetween(shape.centre, forward) > radius + shape.radius || isMissing(order, pix)) return;
    if (order === coarseOrder) coarse.push(shape);
    if (order === targetOrder) {
      if (coarseOrder !== targetOrder) target.push(shape);
      return;
    }
    for (let child = 0; child < 4; child++) visit(order + 1, pix * 4 + child);
  };
  for (let pix = 0; pix < BASE_TILES; pix++) visit(0, pix);
  return { coarse, target };
}

function triangleIndices(steps) {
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

export function createSurveyLayer(gl, onTileReady) {
  const shader = compile(gl, TILE_VERTEX, TILE_FRAGMENT);
  const vao = gl.createVertexArray();
  const vertexBuffer = gl.createBuffer();
  const vertexData = new Float32Array((subdivisionsFor(0) + 1) ** 2 * 4);
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertexData.byteLength, gl.DYNAMIC_DRAW);
  for (const [name, offset] of [['a_clip', 0], ['a_texture', 8]]) {
    const location = shader.attribute(name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 16, offset);
  }
  gl.bindVertexArray(null);
  const indexBuffers = new Map();

  const tiles = new Map();
  let inFlight = 0;
  let frame = 0;

  function indicesFor(steps) {
    if (!indexBuffers.has(steps)) {
      const indices = triangleIndices(steps);
      const buffer = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      indexBuffers.set(steps, { buffer, count: indices.length });
    }
    return indexBuffers.get(steps);
  }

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

  function keyOf(survey, order, pix) {
    return `${survey.url}|${order}|${pix}`;
  }

  function nearestReady(survey, shape) {
    for (let order = shape.order, pix = shape.pix; order >= 0; order--, pix = Math.floor(pix / 4)) {
      const entry = tiles.get(keyOf(survey, order, pix));
      if (entry?.state === 'ready') return { shape: shapeOf(order, pix), entry, key: keyOf(survey, order, pix) };
      if (entry?.state === 'missing') return null;
    }
    return null;
  }

  function needsFetch(key, now) {
    const entry = tiles.get(key);
    return !entry || (entry.state === 'failed' && now >= entry.retryAt);
  }

  function drawTile(shape, texture, project) {
    const row = shape.steps + 1;
    let k = 0;
    for (let n = 0; n < shape.points.length; n++) {
      const clip = project(shape.points[n]);
      if (!clip) return;
      vertexData[k++] = clip[0];
      vertexData[k++] = clip[1];
      vertexData[k++] = Math.floor(n / row) / shape.steps;
      vertexData[k++] = (n % row) / shape.steps;
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertexData, 0, k);
    const indices = indicesFor(shape.steps);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices.buffer);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.drawElements(gl.TRIANGLES, indices.count, gl.UNSIGNED_SHORT, 0);
  }

  function evictUnused() {
    const ready = [...tiles].filter(([, entry]) => entry.state === 'ready' && entry.lastUsed < frame);
    const surplus = [...tiles.values()].filter((entry) => entry.state === 'ready').length - MAX_TEXTURES;
    ready.sort((a, b) => a[1].lastUsed - b[1].lastUsed);
    for (const [key, entry] of ready.slice(0, Math.max(0, surplus))) {
      gl.deleteTexture(entry.texture);
      tiles.delete(key);
    }
  }

  function draw(view, width, height, surveys, opacity) {
    frame++;
    const now = performance.now();
    const { forward, west, north } = viewBasis(view);
    const scale = pixelsPerStereoUnit(view.field, width);
    const radius = viewRadius(view, width, height);
    const project = (v) => {
      const z = dot(v, forward);
      if (z < NEAREST_HIDDEN_DEPTH) return null;
      const stretch = (2 / (1 + z)) * scale;
      return [(dot(v, west) * stretch) / (width / 2), (dot(v, north) * stretch) / (height / 2)];
    };
    const wanted = [];
    const inView = new Set();

    gl.useProgram(shader.program);
    gl.uniform1f(shader.uniforms.u_opacity, opacity);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);

    for (const survey of surveys) {
      const targetOrder = tileOrderFor(view.field, width, survey.maxOrder);
      const coarseOrder = Math.max(0, targetOrder - COARSE_LEVELS_UP);
      const isMissing = (order, pix) => tiles.get(keyOf(survey, order, pix))?.state === 'missing';
      const { coarse, target } = visibleTiles(forward, radius, coarseOrder, targetOrder, isMissing);
      const byCentre = (shape) => angleBetween(shape.centre, forward);

      for (const shape of coarse) {
        const key = keyOf(survey, shape.order, shape.pix);
        inView.add(key);
        if (needsFetch(key, now)) wanted.push({ key, url: tileUrl(survey, shape.order, shape.pix), priority: byCentre(shape) });
      }
      for (const shape of target) {
        const key = keyOf(survey, shape.order, shape.pix);
        inView.add(key);
        const coarseAncestor = tiles.get(keyOf(survey, coarseOrder, Math.floor(shape.pix / 4 ** (targetOrder - coarseOrder))));
        if (coarseAncestor?.state === 'ready' && needsFetch(key, now)) wanted.push({ key, url: tileUrl(survey, shape.order, shape.pix), priority: Math.PI + byCentre(shape) });
      }

      const drawn = new Map();
      for (const shape of target.length ? target : coarse) {
        const found = nearestReady(survey, shape);
        if (found) drawn.set(found.key, found);
      }
      for (const { shape, entry } of [...drawn.values()].sort((a, b) => a.shape.order - b.shape.order)) {
        entry.lastUsed = frame;
        drawTile(shape, entry.texture, project);
      }
    }
    gl.bindVertexArray(null);

    for (const [key, entry] of tiles) if (entry.state === 'loading' && !inView.has(key)) entry.controller.abort();
    wanted.sort((a, b) => a.priority - b.priority);
    for (const want of wanted) {
      if (inFlight >= MAX_IN_FLIGHT) break;
      fetchTile(want.key, want.url);
    }
    evictUnused();
  }

  function loading() {
    return inFlight;
  }

  return { draw, loading };
}
