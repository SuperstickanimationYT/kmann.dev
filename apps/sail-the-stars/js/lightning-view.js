import { createLightTarget, createProgram, setUniforms, withTexturesBound } from './gl.js';
import { boltPieces, BOLT_PIECE_FLOATS } from './lightning-bolt.js';
import { cross, dot, scale, subtract } from './vectors.js';
import { LATTICE_PERIOD } from './lattice-noise.js';
import { FARTHEST_SEEN_METRES, NEAREST_SEEN_METRES } from './shaders.js';
import { MOST_FLASHES_SHOWN } from './thunderstorms.js';

const BOLT_SEEN_WITHIN_KM = 60;
const SEEN_UNITS = { groundDepth: 0, cloudView: 1, cloudDepth: 2 };
const GLOW_REACH_KM = 30;
const NEAR_GLOW_RESOLUTION_SHARE = 1 / 8;
const SHEET_GLOW_RESOLUTION_SHARE = 1 / 3;
const GLOW_SHARE_BY_DAY = 0.12;
const BOLT_SHARE_BY_DAY = 0.85;
const WHOLE_VIEW = [0, 0, 1, 1];
const SIGMAS_PER_HALF_WIDTH = 1 / Math.sqrt(2 * Math.log(2));
const DEEP_GLOW_RESOLUTION_SHARE = 1 / 2;
const CLOSE_DEEP_GLOW_RESOLUTION_SHARE = 1 / 4;
const DEEP_GLOW_CLOSE_WITHIN_KM = 500;
const DEEP_GLOW_REACH_SIGMAS = 3.5;
const DEEP_GLOW_MARGIN_PIXELS = 3;
const DEEP_BILLOWS_KM = 60;

const seenAgainstDay = (night, shareByDay) => shareByDay + (1 - shareByDay) * night;

const SEEN_DEPTH = `
uniform sampler2D uGroundDepth;
uniform sampler2D uCloudView;
uniform sampler2D uCloudDepth;
uniform float uGroundOn;
uniform float uCloudsOn;

float groundZKm(vec2 uv) {
  if (uGroundOn < 0.5) return 1e30;
  float depth = textureLod(uGroundDepth, uv, 0.0).r;
  if (depth >= 1.0) return 1e30;
  return ${NEAREST_SEEN_METRES} * exp2(depth * log2(${FARTHEST_SEEN_METRES.toFixed(1)} / ${NEAREST_SEEN_METRES})) / 1000.0;
}`;

const GLOW_VERTEX = `#version 300 es
precision highp float;
uniform vec4 uFlashes[${MOST_FLASHES_SHOWN}];
uniform vec4 uRects[${MOST_FLASHES_SHOWN}];
out vec2 vUv;
flat out vec4 vFlash;

void main() {
  vec4 rect = uRects[gl_InstanceID];
  vUv = mix(rect.xy, rect.zw, vec2(gl_VertexID & 1, gl_VertexID >> 1));
  vFlash = uFlashes[gl_InstanceID];
  gl_Position = vec4(vUv * 2.0 - 1.0, 0.0, 1.0);
}`;

const GLOW_FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DArray;
in vec2 vUv;
flat in vec4 vFlash;
uniform vec2 uTanHalf;
uniform float uPixelAngle;
uniform mat3 uToClouds;
uniform vec3 uCentre;
uniform float uRadiusKm;
uniform float uBlend;
uniform sampler2DArray uCloudMap;
uniform highp sampler3D uLattice;
out vec4 outColour;
${SEEN_DEPTH}

const float PI = 3.14159265;
const float CORE_KM = 4.5;
const float LOBE_KM = 8.0;
const float HALO_KM = 11.0;
const float CORE_SHARE = 0.65;
const float SHEET_GLOW = 3.2;
const float CLOUD_GLOW = 0.9;
const float GROUND_GLOW = 0.08;
const int DEPTH_TAP_SPACING = 2;

float noise(vec3 place) {
  vec3 f = fract(place);
  return textureLod(uLattice, (floor(place) + f * f * (3.0 - 2.0 * f) + 0.5) / ${LATTICE_PERIOD}.0, 0.0).r;
}

float billows(vec3 onAxes, float pixelKm) {
  float shown = smoothstep(3.0, 1.0, pixelKm);
  return mix(0.6, 0.15 + 0.9 * noise(onAxes / 5.0 + 17.0) * (0.55 + 0.9 * noise(onAxes / 1.7 + 43.0)) + 0.1, shown);
}

float lobes(vec3 onAxes, float pixelKm) {
  return mix(1.0, 0.45 + 1.2 * noise(onAxes / LOBE_KM + 71.0), smoothstep(6.0, 2.0, pixelKm));
}

float spread(float squaredKm, float sigmaKm, float pixelKm) {
  float seenSquared = sigmaKm * sigmaKm + pixelKm * pixelKm;
  return sigmaKm * sigmaKm / seenSquared * exp(-0.5 * squaredKm / seenSquared);
}

float falloff(float squaredKm, float pixelKm) {
  return CORE_SHARE * spread(squaredKm, CORE_KM, pixelKm) + (1.0 - CORE_SHARE) * spread(squaredKm, HALO_KM, pixelKm);
}

float squaredKmTo(vec3 place) {
  vec3 fromFlash = place - vFlash.xyz;
  return dot(fromFlash, fromFlash);
}

float glowOnCloudSheet(vec3 ray) {
  float along = dot(uCentre, ray);
  vec3 miss = uCentre - ray * along;
  float across = uRadiusKm * uRadiusKm - dot(miss, miss);
  if (across < 0.0) return 0.0;
  float distanceKm = along - sqrt(across);
  vec3 place = ray * distanceKm;
  vec3 up = normalize(uToClouds * (place - uCentre));
  vec2 uv = vec2(atan(up.y, up.x) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(up.z, -1.0, 1.0)) / PI);
  float pixelKm = distanceKm * uPixelAngle;
  float lod = max(0.0, log2(pixelKm / (2.0 * PI * uRadiusKm / float(textureSize(uCloudMap, 0).x))));
  float cover = textureLod(uCloudMap, vec3(uv, 0.0), lod).r;
  float tops = textureLod(uCloudMap, vec3(uv, 1.0), lod).r;
  vec3 onAxes = uToClouds * (place - vFlash.xyz);
  return SHEET_GLOW * cover * (0.45 + tops) * falloff(squaredKmTo(place) * lobes(onAxes, pixelKm), pixelKm) * billows(onAxes, pixelKm);
}

float glowOnClouds(vec3 ray) {
  float nearestKm = max(0.0, dot(vFlash.xyz, ray));
  float pixelKm = nearestKm * uPixelAngle;
  vec3 onAxes = uToClouds * (ray * nearestKm - vFlash.xyz);
  float lobe = lobes(onAxes, pixelKm);
  ivec2 last = textureSize(uCloudDepth, 0) - 1;
  ivec2 corner = ivec2(vUv * vec2(last + 1) - 0.5);
  vec4 cover = vec4(0.0);
  vec4 squaredKm = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    ivec2 texel = min(corner + ivec2(i & 1, i >> 1) * DEPTH_TAP_SPACING, last);
    float km = texelFetch(uCloudDepth, texel, 0).r;
    cover[i] = km > 0.0 ? min(texelFetch(uCloudView, texel, 0).a, 1.0) + 1e-3 : 0.0;
    squaredKm[i] = squaredKmTo(ray * km) * lobe;
  }
  vec4 glow = CORE_SHARE * exp(-0.5 * squaredKm / (CORE_KM * CORE_KM)) + (1.0 - CORE_SHARE) * exp(-0.5 * squaredKm / (HALO_KM * HALO_KM));
  return CLOUD_GLOW * dot(cover, glow) / (dot(cover, vec4(1.0)) + 1e-4) * billows(onAxes, pixelKm);
}

float glowOnGround(vec3 ray, float forward) {
  float groundKm = groundZKm(vUv) / forward;
  return groundKm < 1e6 ? GROUND_GLOW * falloff(squaredKmTo(ray * groundKm), 0.0) : 0.0;
}

void main() {
  vec3 seen = vec3((vUv * 2.0 - 1.0) * uTanHalf, 1.0);
  float forward = 1.0 / length(seen);
  vec3 ray = seen * forward;
  vec3 glow = vec3(0.0);
  if (uBlend > 0.0 && uCloudsOn > 0.5) glow.r = uBlend * glowOnClouds(ray);
  if (uBlend > 0.0) glow.g = uBlend * glowOnGround(ray, forward);
  if (uBlend < 1.0) glow.b = (1.0 - uBlend) * glowOnCloudSheet(ray);
  outColour = vec4(glow * vFlash.w, 0.0);
}`;

const DEEP_GLOW_VERTEX = `#version 300 es
precision highp float;
uniform vec4 uFlashes[${MOST_FLASHES_SHOWN}];
uniform vec4 uRects[${MOST_FLASHES_SHOWN}];
uniform vec4 uUpAndSigma[${MOST_FLASHES_SHOWN}];
uniform vec3 uBillowPlaces[${MOST_FLASHES_SHOWN}];
out vec2 vUv;
flat out vec4 vFlash;
flat out vec4 vUpAndSigma;
flat out vec3 vBillowPlace;

void main() {
  vec4 rect = uRects[gl_InstanceID];
  vUv = mix(rect.xy, rect.zw, vec2(gl_VertexID & 1, gl_VertexID >> 1));
  vFlash = uFlashes[gl_InstanceID];
  vUpAndSigma = uUpAndSigma[gl_InstanceID];
  vBillowPlace = uBillowPlaces[gl_InstanceID];
  gl_Position = vec4(vUv * 2.0 - 1.0, 0.0, 1.0);
}`;

const DEEP_GLOW_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
flat in vec4 vFlash;
flat in vec4 vUpAndSigma;
flat in vec3 vBillowPlace;
uniform vec2 uTanHalf;
uniform float uPixelAngle;
uniform mat3 uToClouds;
uniform highp sampler3D uLattice;
out vec4 outColour;

const float DEEP_GLOW = 1.5;
const float PIXEL_SPREAD = 0.6;
const float DIMS_WITH_SHARE_OF_PIXEL = 0.12;
const float FINE_BILLOWS_PIXEL_KM = 2.0;

float noise(vec3 place) {
  vec3 f = fract(place);
  return textureLod(uLattice, (floor(place) + f * f * (3.0 - 2.0 * f) + 0.5) / ${LATTICE_PERIOD}.0, 0.0).r;
}

void main() {
  vec3 ray = normalize(vec3((vUv * 2.0 - 1.0) * uTanHalf, 1.0));
  vec3 up = vUpAndSigma.xyz;
  float sinking = -dot(ray, up);
  float alongKm = -dot(vFlash.xyz, up) / max(sinking, 1e-6);
  if (sinking <= 0.0 || alongKm <= 0.0) discard;
  vec3 fromFlash = ray * alongKm - vFlash.xyz;
  float sigmaKm = vUpAndSigma.w;
  float pixelKm = PIXEL_SPREAD * alongKm * uPixelAngle;
  float seenSquared = sigmaKm * sigmaKm + pixelKm * pixelKm;
  vec3 billows = vBillowPlace + uToClouds * fromFlash / ${DEEP_BILLOWS_KM}.0;
  float uneven = 0.55 + 0.45 * noise(billows) + 0.3 * noise(billows * 4.0);
  if (pixelKm < FINE_BILLOWS_PIXEL_KM) uneven += 0.3 * (noise(billows * 15.0) - 0.5) * smoothstep(FINE_BILLOWS_PIXEL_KM, 0.5 * FINE_BILLOWS_PIXEL_KM, pixelKm);
  float shown = smoothstep(0.5, 0.1, pixelKm / sigmaKm);
  float glow = DEEP_GLOW * vFlash.w * pow(sigmaKm * sigmaKm / seenSquared, DIMS_WITH_SHARE_OF_PIXEL) * exp(-0.5 * dot(fromFlash, fromFlash) / seenSquared);
  outColour = vec4(0.0, 0.0, glow * mix(1.0, uneven, shown), 0.0);
}`;

const BOLT_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aFrom;
layout(location = 1) in vec3 aTo;
layout(location = 2) in float aStrength;
uniform mat3 uToCamera;
uniform vec3 uFootKm;
uniform vec2 uTanHalf;
uniform float uPixelAngle;
out vec2 vUv;
out float vZKm;
out float vAcrossPixels;
out float vClear;
flat out float vStrength;
flat out float vWidthPixels;
${SEEN_DEPTH}

const float HALO_PIXELS = 7.0;
const float CHANNEL_KM = 0.012;
const float NEAREST_Z_KM = 0.001;

float clearOfClouds(vec2 uv, float distanceKm) {
  if (uCloudsOn < 0.5) return 1.0;
  ivec2 size = textureSize(uCloudDepth, 0);
  ivec2 texel = clamp(ivec2(uv * vec2(size)), ivec2(0), size - 1);
  float km = texelFetch(uCloudDepth, texel, 0).r;
  return km > distanceKm ? 1.0 : 1.0 - min(texelFetch(uCloudView, texel, 0).a, 1.0);
}

void main() {
  vec3 from = uFootKm + uToCamera * aFrom;
  vec3 to = uFootKm + uToCamera * aTo;
  bool behind = min(from.z, to.z) < NEAREST_Z_KM;
  vec2 fromSeen = from.xy / max(from.z, NEAREST_Z_KM);
  vec2 toSeen = to.xy / max(to.z, NEAREST_Z_KM);
  vec2 along = toSeen - fromSeen;
  along = length(along) > 1e-9 ? normalize(along) : vec2(0.0, 1.0);
  float side = float(gl_VertexID & 1) * 2.0 - 1.0;
  float end = float(gl_VertexID >> 1);
  vec3 place = mix(from, to, end);
  float width = max(CHANNEL_KM / max(place.z, NEAREST_Z_KM) / uPixelAngle, 1.0);
  float reach = HALO_PIXELS + 2.0 * width;
  vec2 seen = mix(fromSeen, toSeen, end) + (vec2(-along.y, along.x) * side + along * (end * 2.0 - 1.0) * 0.1) * reach * uPixelAngle;
  vec2 clip = seen / uTanHalf;
  vUv = clip * 0.5 + 0.5;
  vZKm = place.z;
  vClear = clearOfClouds(mix(fromSeen, toSeen, end) / uTanHalf * 0.5 + 0.5, length(place));
  vAcrossPixels = side * reach;
  vWidthPixels = width;
  vStrength = aStrength;
  gl_Position = behind ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(clip, 0.0, 1.0);
}`;

const BOLT_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
in float vZKm;
in float vAcrossPixels;
in float vClear;
flat in float vStrength;
flat in float vWidthPixels;
uniform float uBrightness;
out vec4 outColour;
${SEEN_DEPTH}

const vec3 CORE_COLOUR = vec3(0.95, 0.96, 1.0);
const vec3 HALO_COLOUR = vec3(0.5, 0.6, 1.0);

void main() {
  if (groundZKm(vUv) < vZKm) discard;
  float across = abs(vAcrossPixels);
  float core = exp(-0.5 * pow(across / vWidthPixels, 2.0));
  float halo = 0.22 * exp(-across / 3.0) * smoothstep(7.0, 3.0, across - 2.0 * vWidthPixels);
  outColour = vec4((CORE_COLOUR * core + HALO_COLOUR * halo) * vStrength * uBrightness * vClear, 0.0);
}`;

export function createLightningView(gl, emptyVao, { cloudMapUnit, latticeUnit, glowUnit }) {
  let glow = null;
  let deepGlow = null;
  let glowTarget = null;
  let bolt = null;
  const flashValues = new Float32Array(4 * MOST_FLASHES_SHOWN);
  const rectValues = new Float32Array(4 * MOST_FLASHES_SHOWN);

  function createBolt() {
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    [[3, 0], [3, 3], [1, 6]].forEach(([size, start], location) => {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, BOLT_PIECE_FLOATS * 4, start * 4);
      gl.vertexAttribDivisor(location, 1);
    });
    return { ...createProgram(gl, BOLT_VERTEX, BOLT_FRAGMENT), vao, buffer, shown: null, count: 0 };
  }

  function bindSeen(program, { groundDepth, clouds, cloudDepth }) {
    setUniforms(gl, program, {
      uGroundOn: groundDepth ? 1 : 0,
      uCloudsOn: clouds ? 1 : 0,
      uGroundDepth: { int: SEEN_UNITS.groundDepth },
      uCloudView: { int: SEEN_UNITS.cloudView },
      uCloudDepth: { int: SEEN_UNITS.cloudDepth },
    });
  }

  function glowTargetFitting({ width, height }, share) {
    const wanted = [width, height].map((size) => Math.ceil(size * share));
    if (glowTarget?.width === wanted[0] && glowTarget.height === wanted[1]) return glowTarget;
    glowTarget?.destroy();
    gl.activeTexture(gl.TEXTURE0 + glowUnit);
    glowTarget = createLightTarget(gl, ...wanted);
    gl.activeTexture(gl.TEXTURE0);
    return glowTarget;
  }

  function startGlow(target) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, target.width, target.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  function drawDeepGlow({ flashes, view, inCamera, toCamera, cameraLocalKm, body }) {
    const close = Math.hypot(...cameraLocalKm) < body.radiusKm + DEEP_GLOW_CLOSE_WITHIN_KM;
    const resolutionShare = close ? CLOSE_DEEP_GLOW_RESOLUTION_SHARE : DEEP_GLOW_RESOLUTION_SHARE;
    const pixelAngle = view.pixelAngle / resolutionShare;
    const placed = flashes
      .map((flash) => {
        const seenKm = inCamera(subtract(flash.placeKm, cameraLocalKm));
        const sigmaKm = SIGMAS_PER_HALF_WIDTH * flash.halfWidthKm;
        const reachKm = DEEP_GLOW_REACH_SIGMAS * sigmaKm + DEEP_GLOW_MARGIN_PIXELS * pixelAngle * Math.hypot(...seenKm);
        return { ...flash, seenKm, sigmaKm, rect: glowRect(seenKm, view.tanHalf, reachKm) };
      })
      .filter(({ rect }) => rect);
    if (!placed.length) return null;
    deepGlow ??= createProgram(gl, DEEP_GLOW_VERTEX, DEEP_GLOW_FRAGMENT);
    const target = glowTargetFitting(gl.canvas, resolutionShare);
    startGlow(target);
    gl.useProgram(deepGlow.program);
    setUniforms(gl, deepGlow, { uTanHalf: view.tanHalf, uPixelAngle: pixelAngle, uToClouds: cloudAxesFrom(toCamera, 0), uLattice: { int: latticeUnit } });
    gl.uniform4fv(deepGlow.uniforms.uFlashes, placed.flatMap(({ seenKm, strength }) => [...seenKm, strength]));
    gl.uniform4fv(deepGlow.uniforms.uRects, placed.flatMap(({ rect }) => rect));
    gl.uniform4fv(deepGlow.uniforms.uUpAndSigma, placed.flatMap(({ up, sigmaKm }) => [...inCamera(up), sigmaKm]));
    gl.uniform3fv(deepGlow.uniforms.uBillowPlaces, placed.flatMap(({ placeKm }) => placeKm.map((km) => (km / DEEP_BILLOWS_KM) % LATTICE_PERIOD)));
    gl.bindVertexArray(emptyVao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, placed.length);
    return target.textures[0];
  }

  function drawGlow({ flashes, seen, view, inCamera, toCamera, centreKm, cameraLocalKm, body, blend }) {
    const placed = flashes
      .map(({ placeKm, strength, night }) => ({ seenKm: inCamera(subtract(placeKm, cameraLocalKm)), brightness: strength * seenAgainstDay(night, GLOW_SHARE_BY_DAY) }))
      .map((flash) => ({ ...flash, rect: glowRect(flash.seenKm, view.tanHalf, GLOW_REACH_KM) }))
      .filter(({ rect }) => rect);
    if (!placed.length) return null;
    const nearBlend = seen.groundDepth ? blend : 0;
    glow ??= createProgram(gl, GLOW_VERTEX, GLOW_FRAGMENT);
    placed.forEach(({ seenKm, brightness, rect }, i) => {
      flashValues.set([...seenKm, brightness], 4 * i);
      rectValues.set(rect, 4 * i);
    });
    const target = glowTargetFitting(gl.canvas, nearBlend > 0 ? NEAR_GLOW_RESOLUTION_SHARE : SHEET_GLOW_RESOLUTION_SHARE);
    startGlow(target);
    gl.useProgram(glow.program);
    bindSeen(glow, seen);
    setUniforms(gl, glow, {
      uTanHalf: view.tanHalf,
      uPixelAngle: view.pixelAngle,
      uToClouds: cloudAxesFrom(toCamera, body.cloudTurn ?? 0),
      uCentre: centreKm,
      uRadiusKm: body.radiusKm,
      uBlend: nearBlend,
      uCloudMap: { int: cloudMapUnit },
      uLattice: { int: latticeUnit },
    });
    gl.uniform4fv(glow.uniforms.uFlashes, flashValues);
    gl.uniform4fv(glow.uniforms.uRects, rectValues);
    gl.bindVertexArray(emptyVao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, placed.length);
    return target.textures[0];
  }

  function drawBolt(flash, { seen, view, inCamera, toCamera, cameraLocalKm, body }) {
    bolt ??= createBolt();
    gl.useProgram(bolt.program);
    gl.bindVertexArray(bolt.vao);
    if (bolt.shown !== flash.id) {
      const pieces = boltPieces(flash, body.radiusKm);
      gl.bindBuffer(gl.ARRAY_BUFFER, bolt.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, pieces, gl.DYNAMIC_DRAW);
      bolt.shown = flash.id;
      bolt.count = pieces.length / BOLT_PIECE_FLOATS;
    }
    bindSeen(bolt, seen);
    setUniforms(gl, bolt, {
      uToCamera: toCamera,
      uFootKm: inCamera(subtract(scale(flash.up, body.radiusKm), cameraLocalKm)),
      uTanHalf: view.tanHalf,
      uPixelAngle: view.pixelAngle,
      uBrightness: Math.min(1, 1.3 * flash.strength) * seenAgainstDay(flash.night, BOLT_SHARE_BY_DAY),
    });
    gl.blendEquation(gl.MAX);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, bolt.count);
    gl.blendEquation(gl.FUNC_ADD);
  }

  function placing({ body, offsetKm, cameraLocalKm, flashes }, { view, groundView, blend, occluders }) {
    const cameraAxes = [view.basis.right, view.basis.up, view.basis.forward];
    const bodyAxes = [body.meridian, cross(body.north, body.meridian), body.north];
    const toCamera = bodyAxes.flatMap((axis) => cameraAxes.map((cameraAxis) => dot(cameraAxis, axis)));
    const inFront = occluders.filter((entry) => entry.body.name !== body.name).map((entry) => ({ centre: bodyAxes.map((axis) => dot(axis, entry.offsetKm)), radiusKm: entry.body.radiusKm }));
    return {
      view, toCamera, cameraLocalKm, body, blend,
      inCamera: (local) => cameraAxes.map((_, row) => toCamera[row] * local[0] + toCamera[3 + row] * local[1] + toCamera[6 + row] * local[2]),
      centreKm: cameraAxes.map((axis) => dot(axis, offsetKm)),
      flashes: flashes.filter(({ placeKm }) => !inFront.some((occluder) => hides(occluder, subtract(placeKm, cameraLocalKm)))),
      seen: { groundDepth: groundView?.depth, clouds: groundView?.clouds, cloudDepth: groundView?.cloudDepth },
    };
  }

  function blended({ seen }, drawing) {
    withTexturesBound(gl, [[SEEN_UNITS.groundDepth, seen.groundDepth], [SEEN_UNITS.cloudView, seen.clouds], [SEEN_UNITS.cloudDepth, seen.cloudDepth]], () => {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      drawing();
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    });
  }

  function follow(lightning, around) {
    const placed = lightning && placing(lightning, around);
    let glowing = null;
    if (placed?.flashes.length) blended(placed, () => { glowing = placed.body.kind === 'giant' ? drawDeepGlow(placed) : drawGlow(placed); });
    const bolts = placed?.seen.groundDepth && placed.blend >= 1 ? placed.flashes.filter(({ strikesGround, distanceKm }) => strikesGround && distanceKm < BOLT_SEEN_WITHIN_KM) : [];
    return {
      glow: glowing,
      drawBolts() {
        if (!bolts.length) return;
        blended(placed, () => {
          gl.colorMask(true, true, true, false);
          for (const flash of bolts) drawBolt(flash, placed);
          gl.colorMask(true, true, true, true);
        });
      },
    };
  }

  return { follow };
}

function glowRect([x, y, z], tanHalf, reachKm) {
  const nearestZ = z - reachKm;
  const surrounded = Math.hypot(x, y, z) < 1.5 * reachKm;
  if (!surrounded && z < -reachKm) return null;
  if (surrounded || nearestZ < 0.5 * reachKm) return WHOLE_VIEW;
  const middle = [x / z, y / z];
  const reach = (reachKm / nearestZ) * (1 + Math.hypot(...middle));
  const uv = (side) => middle.map((value, axis) => Math.min(1, Math.max(0, ((value + side * reach) / tanHalf[axis]) * 0.5 + 0.5)));
  const [[left, bottom], [right, top]] = [uv(-1), uv(1)];
  return left < right && bottom < top ? [left, bottom, right, top] : null;
}

function hides({ centre, radiusKm }, toward) {
  const along = dot(centre, toward) / dot(toward, toward);
  return along > 0 && along < 1 && Math.hypot(...subtract(centre, scale(toward, along))) < radiusKm;
}

function cloudAxesFrom(toCamera, cloudTurn) {
  const [cos, sin] = [Math.cos(cloudTurn), Math.sin(cloudTurn)];
  return [0, 1, 2].flatMap((axis) => {
    const [x, y, z] = [toCamera[axis], toCamera[3 + axis], toCamera[6 + axis]];
    return [x * cos + y * sin, y * cos - x * sin, z];
  });
}
