import { compile } from './gl.js';
import { coarsestFirst, drawRelease, prepareRelease } from './releases.js';
import { DEGREES, eastAndNorth, fromRaDec, pixelsPerStereoUnit, viewBasis, viewRadius } from './sphere.js';
import { drawSurvey } from './survey.js';
import { createMeshDrawer, createTileStore, skyProjector } from './tiles.js';

const PROJECTION = `
uniform vec3 u_west;
uniform vec3 u_north;
uniform vec3 u_forward;
uniform vec2 u_halfViewport;
uniform float u_scale;

vec3 local(vec3 v) {
  return vec3(dot(v, u_west), dot(v, u_north), dot(v, u_forward));
}

vec4 clipPosition(vec3 l) {
  return vec4(l.xy * (2.0 / max(1.0 + l.z, 1e-4)) * u_scale / u_halfViewport, 0.0, 1.0);
}`;

const SKY_DIRECTION = `
uniform vec3 u_west;
uniform vec3 u_north;
uniform vec3 u_forward;
uniform vec2 u_halfDevice;
uniform float u_deviceScale;

vec3 skyDirection() {
  vec2 X = (gl_FragCoord.xy - u_halfDevice) / u_deviceScale;
  float r2 = dot(X, X);
  float z = (4.0 - r2) / (4.0 + r2);
  vec2 xy = X * (1.0 + z) * 0.5;
  return xy.x * u_west + xy.y * u_north + z * u_forward;
}`;

const FULL_SCREEN_VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const GRID_FRAGMENT = `#version 300 es
precision highp float;
${SKY_DIRECTION}
uniform float u_raStep;
uniform float u_decStep;
uniform vec4 u_colour;
uniform vec4 u_equatorColour;
out vec4 colour;

float lineStrength(float value, float step, float width) {
  float pixels = abs(fract(value / step + 0.5) - 0.5) * step / max(width, 1e-7);
  float spacingPixels = step / max(width, 1e-7);
  return (1.0 - smoothstep(0.4, 1.3, pixels)) * smoothstep(8.0, 24.0, spacingPixels);
}

void main() {
  vec3 v = skyDirection();
  float ra = mod(degrees(atan(v.y, v.x)) + 360.0, 360.0);
  float dec = degrees(asin(clamp(v.z, -1.0, 1.0)));
  float raWidth = min(fwidth(ra), fwidth(mod(ra + 180.0, 360.0)));
  float decWidth = fwidth(dec);
  float grid = max(lineStrength(ra, u_raStep, raWidth), lineStrength(dec, u_decStep, decWidth));
  float equator = lineStrength(dec, 1000.0, decWidth);
  colour = mix(u_colour * grid, u_equatorColour, equator);
}`;

const PHOTO_FRAGMENT = `#version 300 es
precision highp float;
${SKY_DIRECTION}
uniform vec3 u_tangentPoint;
uniform vec3 u_tangentEast;
uniform vec3 u_tangentNorth;
uniform float u_minimumAlong;
uniform float u_pixelX[10];
uniform float u_pixelY[10];
uniform vec2 u_photoSize;
uniform float u_opacity;
uniform float u_feather;
uniform sampler2D u_photo;
out vec4 colour;

void main() {
  vec3 v = skyDirection();
  float along = dot(v, u_tangentPoint);
  if (along < u_minimumAlong) discard;
  vec2 s = degrees(vec2(dot(v, u_tangentEast), dot(v, u_tangentNorth)) / along);
  float terms[10] = float[10](1.0, s.x, s.y, s.x * s.x, s.x * s.y, s.y * s.y, s.x * s.x * s.x, s.x * s.x * s.y, s.x * s.y * s.y, s.y * s.y * s.y);
  vec2 pixel = vec2(0.0);
  for (int i = 0; i < 10; i++) pixel += terms[i] * vec2(u_pixelX[i], u_pixelY[i]);
  vec2 uv = pixel / u_photoSize;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) discard;
  float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
  vec4 texel = texture(u_photo, uv);
  colour = vec4(texel.rgb, texel.a * u_opacity * smoothstep(0.0, u_feather, edge));
}`;

const LINE_VERTEX = `#version 300 es
${PROJECTION}
in vec3 a_position;
out float v_depth;
void main() {
  vec3 l = local(a_position);
  v_depth = l.z;
  gl_Position = clipPosition(l);
}`;

const LINE_FRAGMENT = `#version 300 es
precision mediump float;
uniform vec4 u_colour;
in float v_depth;
out vec4 colour;
void main() {
  if (v_depth < -0.9) discard;
  colour = u_colour;
}`;

const STAR_VERTEX = `#version 300 es
${PROJECTION}
uniform float u_limit;
uniform float u_pixelRatio;
uniform float u_brightness;
in vec3 a_position;
in float a_magnitude;
in vec3 a_colour;
out vec3 v_colour;
const float SPRITE_PER_RADIUS = 2.6;
void main() {
  vec3 l = local(a_position);
  float radius = 0.9 * pow(10.0, 0.15 * (u_limit - a_magnitude));
  float glow = clamp((radius - 0.3) / 1.2, 0.0, 1.0);
  radius = clamp(radius, 1.2, 14.0);
  v_colour = a_colour * glow * u_brightness;
  gl_PointSize = radius * SPRITE_PER_RADIUS * u_pixelRatio;
  gl_Position = l.z < -0.9 || a_magnitude > u_limit + 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : clipPosition(l);
}`;

const STAR_FRAGMENT = `#version 300 es
precision mediump float;
in vec3 v_colour;
out vec4 colour;
const float SPRITE_PER_RADIUS = 2.6;
void main() {
  float rho = length(gl_PointCoord - 0.5) * SPRITE_PER_RADIUS;
  float core = exp(-rho * rho * 2.5);
  float halo = 0.12 * exp(-rho * 1.6);
  colour = vec4(v_colour * (core + halo), 1.0);
}`;

const DEC_STEPS = [30, 15, 10, 5, 2, 1, 1 / 2, 1 / 6, 1 / 12, 1 / 30, 1 / 60, 1 / 120, 1 / 360];
const RA_STEPS = [2, 1, 1 / 2, 1 / 3, 1 / 6, 1 / 12, 1 / 30, 1 / 60, 1 / 120, 1 / 180, 1 / 360, 1 / 720, 1 / 3600].map((hours) => hours * 15);
const GRID_LINES_ACROSS = 5;
const PHOTO_FEATHER = 0.06;

function vertexArray(gl, shader, attributes) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  for (const [name, data, size] of attributes) {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const location = shader.attribute(name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
  }
  gl.bindVertexArray(null);
  return vao;
}

function coarsestStepBelow(steps, target) {
  return steps.find((step) => step <= target) ?? steps[steps.length - 1];
}

export function limitingMagnitude(field, depth) {
  return Math.min(9.5, depth + 1.6 * Math.log10(60 / (field / DEGREES)));
}

function degreesPerPixel(entry) {
  return entry.radiusDegrees / (Math.hypot(...entry.size) / 2);
}

function coarsestPhotoFirst(a, b) {
  return degreesPerPixel(b.entry) - degreesPerPixel(a.entry);
}

export function createRenderer(canvas, catalog, onTileReady) {
  const gl = canvas.getContext('webgl2', { antialias: true, premultipliedAlpha: false });
  if (!gl) throw new Error('This browser has no WebGL 2.');
  const maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE);

  const grid = compile(gl, FULL_SCREEN_VERTEX, GRID_FRAGMENT);
  const photo = compile(gl, FULL_SCREEN_VERTEX, PHOTO_FRAGMENT);
  const lines = compile(gl, LINE_VERTEX, LINE_FRAGMENT);
  const stars = compile(gl, STAR_VERTEX, STAR_FRAGMENT);

  const starVao = vertexArray(gl, stars, [
    ['a_position', catalog.stars.positions, 3],
    ['a_magnitude', catalog.stars.magnitudes, 1],
    ['a_colour', catalog.stars.colours, 3],
  ]);
  const figureVao = vertexArray(gl, lines, [['a_position', catalog.figureSegments, 3]]);
  const boundaryVao = vertexArray(gl, lines, [['a_position', catalog.boundarySegments, 3]]);
  const emptyVao = gl.createVertexArray();
  const tileStore = createTileStore(gl, onTileReady);
  const tileMesh = createMeshDrawer(gl);
  let releases = [];
  const photos = [];

  function setView(shader, basis, width, height, ratio, scale) {
    gl.useProgram(shader.program);
    gl.uniform3fv(shader.uniforms.u_west, basis.west);
    gl.uniform3fv(shader.uniforms.u_north, basis.north);
    gl.uniform3fv(shader.uniforms.u_forward, basis.forward);
    gl.uniform2f(shader.uniforms.u_halfViewport, width / 2, height / 2);
    gl.uniform1f(shader.uniforms.u_scale, scale);
    gl.uniform2f(shader.uniforms.u_halfDevice, canvas.width / 2, canvas.height / 2);
    gl.uniform1f(shader.uniforms.u_deviceScale, scale * ratio);
  }

  function drawLines(vao, segments, colour) {
    gl.uniform4fv(lines.uniforms.u_colour, colour);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.LINES, 0, segments.length / 3);
  }

  async function addPhoto(entry) {
    const image = await createImageBitmap(await (await fetch(entry.src)).blob());
    const shrink = Math.min(1, maxTexture / Math.max(image.width, image.height));
    const bitmap = shrink < 1 ? await createImageBitmap(image, { resizeWidth: Math.floor(image.width * shrink), resizeHeight: Math.floor(image.height * shrink), resizeQuality: 'high' }) : image;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const [ra, dec] = entry.tangentPoint.map((degrees) => degrees * DEGREES);
    const { east, north } = eastAndNorth(ra, dec);
    photos.push({ entry, texture, tangentPoint: fromRaDec(ra, dec), east, north, minimumAlong: Math.cos(entry.radiusDegrees * DEGREES) });
    photos.sort(coarsestPhotoFirst);
  }

  function draw(view, layers) {
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0.004, 0.008, 0.02, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    const basis = viewBasis(view);
    const scale = pixelsPerStereoUnit(view.field, width);
    const fieldDegrees = view.field / DEGREES;

    tileStore.beginFrame();
    const shownReleases = releases.filter((release) => layers.releaseMissions.has(release.mission));
    if (layers.surveys.length || shownReleases.length) {
      const tiles = { store: tileStore, mesh: tileMesh, view, width, height, forward: basis.forward, radius: viewRadius(view, width, height), project: skyProjector(basis, scale, width, height) };
      tileMesh.begin(layers.surveyOpacity);
      for (const survey of layers.surveys) drawSurvey(survey, tiles);
      for (const release of shownReleases) drawRelease(release, tiles);
      tileMesh.end();
    }
    tileStore.endFrame();

    if (layers.shownPhotos.size) {
      setView(photo, basis, width, height, ratio, scale);
      gl.bindVertexArray(emptyVao);
      gl.uniform1f(photo.uniforms.u_opacity, layers.photoOpacity);
      gl.uniform1f(photo.uniforms.u_feather, PHOTO_FEATHER);
      for (const shown of photos.filter((p) => layers.shownPhotos.has(p.entry.id))) {
        gl.uniform3fv(photo.uniforms.u_tangentPoint, shown.tangentPoint);
        gl.uniform3fv(photo.uniforms.u_tangentEast, shown.east);
        gl.uniform3fv(photo.uniforms.u_tangentNorth, shown.north);
        gl.uniform1f(photo.uniforms.u_minimumAlong, shown.minimumAlong);
        gl.uniform1fv(photo.uniforms['u_pixelX[0]'], shown.entry.pixelFromStandard.x);
        gl.uniform1fv(photo.uniforms['u_pixelY[0]'], shown.entry.pixelFromStandard.y);
        gl.uniform2fv(photo.uniforms.u_photoSize, shown.entry.size);
        gl.bindTexture(gl.TEXTURE_2D, shown.texture);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }

    if (layers.grid) {
      setView(grid, basis, width, height, ratio, scale);
      const decStep = coarsestStepBelow(DEC_STEPS, fieldDegrees / GRID_LINES_ACROSS);
      const raStep = coarsestStepBelow(RA_STEPS, decStep / Math.max(Math.cos(view.dec), 0.1));
      gl.uniform1f(grid.uniforms.u_raStep, raStep);
      gl.uniform1f(grid.uniforms.u_decStep, decStep);
      gl.uniform4f(grid.uniforms.u_colour, 0.3, 0.55, 0.85, 0.32);
      gl.uniform4f(grid.uniforms.u_equatorColour, 0.45, 0.7, 1, 0.55);
      gl.bindVertexArray(emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    setView(lines, basis, width, height, ratio, scale);
    if (layers.boundaries) drawLines(boundaryVao, catalog.boundarySegments, [0.75, 0.5, 0.3, 0.35]);
    if (layers.figures) drawLines(figureVao, catalog.figureSegments, [0.35, 0.65, 0.95, 0.5]);

    if (layers.stars) {
      setView(stars, basis, width, height, ratio, scale);
      gl.uniform1f(stars.uniforms.u_limit, limitingMagnitude(view.field, layers.depth));
      gl.uniform1f(stars.uniforms.u_pixelRatio, ratio);
      gl.uniform1f(stars.uniforms.u_brightness, layers.starBrightness);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(starVao);
      gl.drawArrays(gl.POINTS, 0, catalog.stars.count);
    }
    gl.bindVertexArray(null);
  }

  function setReleases(entries) {
    releases = entries.map(prepareRelease).sort(coarsestFirst);
  }

  return { draw, addPhoto, setReleases, tilesLoading: tileStore.loading };
}
