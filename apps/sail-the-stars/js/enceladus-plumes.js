import { createProgram, createTarget, setUniforms } from './gl.js';
import { DEGREES } from './milky-way.js';
import { FARTHEST_SEEN_METRES, FULLSCREEN_VERTEX, NEAREST_SEEN_METRES } from './shaders.js';
import { satelliteMeanAnomaly } from './solar-system.js';
import { mappedHeightKm } from './terrain.js';
import { cross, dot, scale } from './vectors.js';

const PORCO_2014_JETS = [
  [-75.82, 56.78, 28, 36, 0.57], [-75.93, 57.43, 3, 341, 0.64], [-76.25, 58.64, 10, 236, 0.4], [-76.81, 62.59, 12, 160, 0.5],
  [-77.56, 65.19, 33, 234, 0.64], [-78.44, 70.08, 20, 143, 0.23], [-80.24, 81.4, 7, 184, 0.31], [-81.08, 83.31, 2, 14, 0.15],
  [-81.98, 88.83, 1, 260, 0.46], [-83.08, 98.01, 47, 262, 0.15], [-83.07, 104.9, 10, 246, 0.36], [-83.2, 116.3, 20, 124, 0.64],
  [-82.85, 128.22, 29, 280, 0.55], [-82.55, 135.22, 38, 293, 0.73], [-82.17, 146.37, 29, 241, 0.18], [-81.29, 155.01, 15, 216, 0.18],
  [-80.62, 161.11, 13, 312, 0.45], [-79.04, 173.53, 20, 234, 0.75], [-77.51, 176.84, 15, 220, 0.71], [-76.72, 178.43, 4, 144, 0.57],
  [-76.17, 183.83, 10, 107, 1.0], [-72.59, 180.39, 8, 97, 0.33], [-72.81, 199.92, 3, 15, 0.38], [-71.51, 201.0, 8, 72, 0.38],
  [-75.3, 33.31, 6, 344, 0.55], [-75.99, 32.75, 8, 85, 0.36], [-77.18, 30.2, 12, 250, 0.13], [-77.95, 30.64, 10, 62, 0.35],
  [-78.76, 31.73, 8, 117, 0.26], [-79.18, 29.44, 30, 12, 0.35], [-80.38, 29.65, 6, 9, 0.39], [-81.16, 25.96, 3, 208, 0.5],
  [-82.83, 22.04, 11, 248, 0.42], [-84.42, 17.36, 8, 229, 0.5], [-84.4, 16.76, 31, 299, 0.21], [-85.15, 11.87, 13, 156, 0.48],
  [-86.19, 11.5, 4, 62, 0.42], [-86.98, 6.89, 3, 95, 0.21], [-88.25, 358.17, 3, 182, 0.27], [-88.72, 339.63, 4, 44, 0.41],
  [-89.21, 322.42, 62, 6, 0.15], [-88.8, 272.23, 4, 102, 0.25], [-87.85, 239.35, 24, 42, 0.11], [-86.14, 232.38, 21, 44, 0.26],
  [-84.0, 228.81, 10, 279, 0.31], [-82.98, 226.93, 5, 120, 0.21], [-80.76, 230.2, 14, 62, 0.15], [-79.02, 228.28, 14, 247, 0.33],
  [-77.64, 228.12, 23, 77, 0.6], [-75.69, 229.55, 12, 234, 0.4], [-72.45, 227.42, 17, 262, 0.5], [-71.42, 224.77, 13, 47, 0.5],
  [-70.92, 225.61, 21, 266, 1.0], [-77.7, 16.09, 6, 254, 0.25], [-78.54, 18.0, 5, 245, 0.21], [-79.52, 13.81, 2, 205, 0.71],
  [-80.46, 13.78, 10, 33, 0.33], [-81.72, 14.73, 12, 42, 0.48], [-82.69, 15.8, 8, 229, 0.44], [-76.11, 348.33, 11, 183, 0.11],
  [-76.56, 343.99, 12, 179, 0.19], [-77.5, 339.72, 11, 181, 0.22], [-77.96, 336.33, 7, 273, 0.09], [-77.94, 332.02, 6, 359, 0.26],
  [-78.88, 327.56, 54, 127, 0.09], [-78.56, 323.82, 24, 339, 0.55], [-78.82, 321.01, 7, 343, 0.68], [-79.69, 314.97, 4, 72, 0.62],
  [-79.86, 310.73, 7, 20, 0.71], [-80.25, 304.77, 5, 38, 0.81], [-80.31, 302.85, 35, 277, 0.1], [-79.9, 294.38, 56, 111, 0.4],
  [-80.32, 291.57, 23, 184, 0.5], [-80.49, 283.19, 6, 355, 0.89], [-79.97, 277.06, 8, 323, 0.58], [-79.82, 272.63, 19, 73, 0.68],
  [-77.95, 263.8, 22, 234, 0.88], [-76.99, 260.62, 31, 101, 0.81], [-76.39, 255.44, 4, 223, 0.31], [-75.14, 251.73, 11, 267, 0.5],
  [-73.14, 249.07, 9, 268, 0.64], [-72.43, 246.77, 27, 74, 0.29], [-71.97, 337.85, 13, 355, 0.22], [-72.87, 337.2, 7, 2, 0.22],
  [-73.6, 336.59, 10, 360, 0.44], [-74.64, 336.34, 13, 6, 0.36], [-75.55, 333.09, 12, 9, 0.5], [-76.55, 329.33, 12, 51, 0.25],
  [-75.07, 116.16, 7, 157, 0.43], [-74.56, 153.2, 14, 223, 0.5], [-73.17, 156.72, 20, 82, 0.5], [-70.56, 164.46, 23, 85, 0.4],
  [-69.58, 165.51, 21, 84, 0.75], [-74.1, 184.81, 0, 0, 0.17], [-74.07, 199.21, 0, 0, 0.14], [-72.99, 33.13, 0, 0, 0.05],
  [-74.04, 32.78, 0, 0, 0.05], [-75.95, 131.55, 5, 239, 0.22],
];
const GM_KM3_PER_S2 = 7.2085;
const GRAINS_ESCAPING_PER_SECOND = 1e13;
const MEAN_RISE_KM_PER_S = 0.06;
const GRAIN_CROSS_SECTION_M2 = 3.12e-12;
const FORWARD_SCATTERING = 0.6346;
const OUTPUT_AT_PERIAPSIS = 0.4;
const OUTPUT_AT_APOAPSIS = 1.6;
const JET_SPREAD = 8 * DEGREES;
const SPECKS_PER_JET = 160;
const CYCLE_SECONDS = 3000;
const CYCLES_KEPT = 1024;
const SPECK_SMALLEST_KM = 0.3;
const SPECK_GROWTH = 0.08;
const SPECK_SMALLEST_PIXELS = 0.7;
const SPECK_LARGEST_PIXELS = 128;
const SMALLEST_SHOWN_PIXELS = 2;
const SUMMED_SCALE = 1000;
const DISPLAY_GAMMA = 0.45;
const DISPLAY_GAIN = 4.5;

const strengthTotal = PORCO_2014_JETS.reduce((sum, jet) => sum + jet[4], 0);
const jetVectors = PORCO_2014_JETS.map(([latitude, westLongitude, tilt, tiltAzimuth, strength]) => {
  const [lat, lon, zenith, azimuth] = [latitude, -westLongitude, tilt, tiltAzimuth].map((angle) => angle * DEGREES);
  const up = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
  const north = [-Math.sin(lat) * Math.cos(lon), -Math.sin(lat) * Math.sin(lon), Math.cos(lat)];
  const east = [-Math.sin(lon), Math.cos(lon), 0];
  const aim = [0, 1, 2].map((k) => Math.cos(zenith) * up[k] + Math.sin(zenith) * (Math.cos(azimuth) * north[k] + Math.sin(azimuth) * east[k]));
  return { up, aim, share: (strength * PORCO_2014_JETS.length) / strengthTotal };
});
const glslVectors = (vectors) => vectors.map((vector) => `vec${vector.length}(${vector.map((value) => value.toFixed(5)).join(', ')})`).join(',\n  ');

const PLUME_VERTEX = `#version 300 es
precision highp float;
uniform mat3 uToCamera;
uniform vec3 uOffset;
uniform vec3 uSunward;
uniform vec3 uSunwardSeen;
uniform vec3 uLight;
uniform vec2 uTanHalf;
uniform float uPixelAngle;
uniform float uRadiusKm;
uniform float uLowestJetKm;
uniform float uEscapeKmPerS;
uniform float uCycles;
uniform float uGrainsPerSpeck;
out vec3 vColour;
out float vSeenZ;
out float vSigmaPixels;
out float vSizePixels;
const int JETS = ${jetVectors.length};
uniform float uJetGroundKm[JETS];
const int SPECKS_PER_JET = ${SPECKS_PER_JET};
const float CYCLE_SECONDS = ${CYCLE_SECONDS.toFixed(1)};
const float RISE_SCALE = ${(MEAN_RISE_KM_PER_S * Math.sqrt(Math.PI)).toFixed(6)};
const float SPREAD = ${JET_SPREAD.toFixed(5)};
const float G = ${FORWARD_SCATTERING.toFixed(4)};
const float CROSS_SECTION_M2 = ${GRAIN_CROSS_SECTION_M2.toExponential(3)};
const vec4 JET_UP[JETS] = vec4[](
  ${glslVectors(jetVectors.map(({ up, share }) => [...up, share]))}
);
const vec3 JET_AIM[JETS] = vec3[](
  ${glslVectors(jetVectors.map(({ aim }) => aim))}
);

uint mixed(uint h) {
  h ^= h >> 16;
  h *= 0x7feb352du;
  h ^= h >> 15;
  h *= 0x846ca68bu;
  return h ^ (h >> 16);
}

float unit(uint h) {
  return (float(mixed(h) >> 8) + 0.5) / 16777216.0;
}

vec3 spreadAround(vec3 axis, float u, float v) {
  vec3 side = normalize(cross(axis, abs(axis.z) < 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)));
  float tilt = SPREAD * sqrt(-2.0 * log(u));
  float turn = 6.2831853 * v;
  return axis * cos(tilt) + (side * cos(turn) + cross(axis, side) * sin(turn)) * sin(tilt);
}

bool behindBody(vec3 seen) {
  float distance = length(seen);
  float along = dot(uOffset, seen) / distance;
  float missSquared = dot(uOffset, uOffset) - along * along;
  float solidKm = uRadiusKm + uLowestJetKm;
  float radiusSquared = solidKm * solidKm;
  return missSquared < radiusSquared && along - sqrt(radiusSquared - missSquared) < distance;
}

bool inShadow(vec3 place) {
  float sunwardness = dot(place, uSunward);
  return sunwardness < 0.0 && length(place - uSunward * sunwardness) < uRadiusKm;
}

void main() {
  int jet = gl_VertexID / SPECKS_PER_JET;
  uint id = uint(gl_VertexID);
  float run = uCycles + unit(id * 4u);
  uint launch = id * 92821u + uint(run) * 6542989u;
  float age = fract(run) * CYCLE_SECONDS;
  float speed = RISE_SCALE * sqrt(-log(unit(launch)));
  vec3 up = JET_UP[jet].xyz;
  vec3 aim = spreadAround(JET_AIM[jet], unit(launch + 1u), unit(launch + 2u));
  float rise = speed * dot(aim, up);
  float pull = max(uEscapeKmPerS * uEscapeKmPerS - rise * rise, 0.0) / (2.0 * uRadiusKm);
  vec3 start = up * (uRadiusKm + uJetGroundKm[jet]);
  vec3 place = start + aim * speed * age - up * (0.5 * pull * age * age);
  vec3 seen = uOffset + uToCamera * place;
  bool aloft = rise > 0.0 && (pull <= 0.0 || age < 2.0 * rise / pull);
  if (!aloft || seen.z <= 0.0 || behindBody(seen) || inShadow(place)) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  float distanceKm = length(seen);
  float scatterCos = dot(uSunwardSeen, seen / distanceKm);
  float phase = (1.0 - G * G) / pow(1.0 + G * G - 2.0 * G * scatterCos, 1.5);
  float distanceMetres = 1000.0 * distanceKm;
  float brightnessArea = uGrainsPerSpeck * JET_UP[jet].w * CROSS_SECTION_M2 * phase / (4.0 * distanceMetres * distanceMetres);
  float sigma = max((${SPECK_SMALLEST_KM.toFixed(2)} + ${SPECK_GROWTH.toFixed(2)} * length(place - start)) / distanceKm, ${SPECK_SMALLEST_PIXELS.toFixed(2)} * uPixelAngle);
  vColour = ${SUMMED_SCALE.toFixed(1)} * uLight * brightnessArea / (6.2831853 * sigma * sigma);
  vSeenZ = 1000.0 * seen.z;
  vSigmaPixels = sigma / uPixelAngle;
  vSizePixels = min(6.0 * vSigmaPixels, ${SPECK_LARGEST_PIXELS.toFixed(1)});
  gl_Position = vec4(seen.xy / uTanHalf, 0.0, seen.z);
  gl_PointSize = vSizePixels;
}`;

const PLUME_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vColour;
in float vSeenZ;
in float vSigmaPixels;
in float vSizePixels;
uniform sampler2D uGroundDepth;
uniform float uGroundOn;
out vec4 outColour;

bool behindGround() {
  if (uGroundOn < 0.5) return false;
  float ground = texelFetch(uGroundDepth, ivec2(gl_FragCoord.xy), 0).r;
  float depth = log2(max(vSeenZ, ${NEAREST_SEEN_METRES} * 0.5) / ${NEAREST_SEEN_METRES}) / log2(${FARTHEST_SEEN_METRES.toFixed(1)} / ${NEAREST_SEEN_METRES});
  return ground < depth;
}

void main() {
  vec2 fromMiddle = (gl_PointCoord - 0.5) * vSizePixels;
  if (behindGround()) discard;
  outColour = vec4(vColour * exp(-0.5 * dot(fromMiddle, fromMiddle) / (vSigmaPixels * vSigmaPixels)), 0.0);
}`;

const SHOWN_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uSummed;
out vec4 outColour;
void main() {
  vec3 reflectance = max(texelFetch(uSummed, ivec2(gl_FragCoord.xy), 0).rgb / ${SUMMED_SCALE.toFixed(1)}, 0.0);
  outColour = vec4(1.0 - exp(-${DISPLAY_GAIN.toFixed(2)} * pow(reflectance, vec3(${DISPLAY_GAMMA.toFixed(2)}))), 0.0);
}`;

export function plumeClock(ms) {
  const anomaly = satelliteMeanAnomaly('Enceladus', ms);
  return {
    cycles: (ms / 1000 / CYCLE_SECONDS) % CYCLES_KEPT,
    output: OUTPUT_AT_PERIAPSIS + ((OUTPUT_AT_APOAPSIS - OUTPUT_AT_PERIAPSIS) * (1 - Math.cos(anomaly))) / 2,
  };
}

function launchedPerSecond(radiusKm) {
  const escapeKmPerS = Math.sqrt((2 * GM_KM3_PER_S2) / radiusKm);
  const riseScale = MEAN_RISE_KM_PER_S * Math.sqrt(Math.PI);
  return { escapeKmPerS, rate: GRAINS_ESCAPING_PER_SECOND / Math.exp(-((escapeKmPerS / riseScale) ** 2)) };
}

const jetGroundOf = (ground) => jetVectors.map(({ up }) => (ground ? mappedHeightKm(ground, up) : 0));

export function createPlumeView(gl, emptyVao) {
  let program = null;
  let shown = null;
  let summed = null;
  let standingOn = { ground: undefined, jetsKm: jetGroundOf() };
  const specks = jetVectors.length * SPECKS_PER_JET;

  function draw({ body, offsetKm }, { view, clock, light, ground, groundDepth, textureUnit }) {
    const { basis, tanHalf, pixelAngle } = view;
    if (body.radiusKm / Math.hypot(...offsetKm) / pixelAngle < SMALLEST_SHOWN_PIXELS) return;
    if (standingOn.ground !== ground) standingOn = { ground, jetsKm: jetGroundOf(ground) };
    program ??= createProgram(gl, PLUME_VERTEX, PLUME_FRAGMENT);
    shown ??= createProgram(gl, FULLSCREEN_VERTEX, SHOWN_FRAGMENT);
    const [width, height] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
    if (summed?.width !== width || summed?.height !== height) {
      summed?.destroy();
      summed = createTarget(gl, width, height);
    }
    const drawingInto = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.FRAMEBUFFER, summed.framebuffer);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const seenAxes = [basis.right, basis.up, basis.forward];
    const bodyAxes = [body.meridian, cross(body.north, body.meridian), body.north];
    const inAxes = (axes, vector) => axes.map((axis) => dot(axis, vector));
    const { escapeKmPerS, rate } = launchedPerSecond(body.radiusKm);
    gl.useProgram(program.program);
    setUniforms(gl, program, {
      uToCamera: bodyAxes.flatMap((axis) => inAxes(seenAxes, axis)),
      uOffset: inAxes(seenAxes, offsetKm),
      uSunward: inAxes(bodyAxes, body.sunward),
      uSunwardSeen: inAxes(seenAxes, body.sunward),
      uLight: scale(light, body.sunlitShare ?? 1),
      uTanHalf: tanHalf,
      uPixelAngle: pixelAngle,
      uRadiusKm: body.radiusKm,
      uJetGroundKm: { floats: standingOn.jetsKm },
      uLowestJetKm: Math.min(0, ...standingOn.jetsKm),
      uEscapeKmPerS: escapeKmPerS,
      uCycles: clock.cycles,
      uGrainsPerSpeck: (rate * clock.output * CYCLE_SECONDS) / specks,
      uGroundOn: groundDepth ? 1 : 0,
    });
    gl.activeTexture(gl.TEXTURE0 + textureUnit);
    gl.bindTexture(gl.TEXTURE_2D, groundDepth);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(program.uniforms.uGroundDepth, textureUnit);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.POINTS, 0, specks);
    gl.bindFramebuffer(gl.FRAMEBUFFER, drawingInto);
    gl.useProgram(shown.program);
    gl.activeTexture(gl.TEXTURE0 + textureUnit);
    gl.bindTexture(gl.TEXTURE_2D, summed.textures[0]);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(shown.uniforms.uSummed, textureUnit);
    gl.colorMask(true, true, true, false);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.colorMask(true, true, true, true);
    gl.disable(gl.BLEND);
  }

  return { draw };
}
