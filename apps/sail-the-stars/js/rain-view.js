import { createProgram, setUniforms } from './gl.js';
import { HIDDEN_BY_GROUND } from './glowing-points.js';
import { CLOUD_NEARBY_PLACE, SNOWFALL } from './rain-shader.js';
import { add, cross, dot, normalize, scale, subtract } from './vectors.js';

const DROPS = 3500;
const BOX_METRES = 14;
export const METHANE_FALLS_METRES_PER_SECOND = 1.6;
const SNOW = { fallsMetresPerSecond: 1.2, windMetresPerSecond: 1 };
export const WATER_RAIN = { fallsMetresPerSecond: 8, windMetresPerSecond: 2.4, dropMetres: 0.004, cover: 0.45, colour: [0.7, 0.75, 0.8] };
export const METHANE_RAIN = { fallsMetresPerSecond: METHANE_FALLS_METRES_PER_SECOND, windMetresPerSecond: 0.3, dropMetres: 0.0095, cover: 0.6, colour: [0.62, 0.43, 0.23] };
const FROM_CLOUD_MAP = -1;
const EYE_EXPOSURE_SECONDS = 1 / 40;
const LONGEST_STREAK_METRES = 1.5;
const FLURRY_CYCLE_SECONDS = 1000;
const DAYLIGHT_SUN_HEIGHTS = [-0.15, 0.1];
const TEXTURE_UNITS = { groundDepth: 0 };

const DROP_VERTEX = `#version 300 es
precision highp float;
uniform sampler2D uCloudNearby;
uniform vec2 uAcrossKm;
uniform float uSineLatitude;
uniform float uSineSunLatitude;
uniform float uHeightKm;
uniform float uRainHere;
uniform float uDropMetres;
uniform float uDropCover;
uniform mat3 uToCamera;
uniform vec3 uRainShift;
uniform vec3 uSnowShift;
uniform vec3 uRainStreak;
uniform vec3 uSnowStreak;
uniform float uFlurrySeconds;
uniform vec2 uTanHalf;
uniform float uPixelAngle;
out float vSeenZ;
out vec2 vPlace;
out float vCover;
flat out float vFlake;
${CLOUD_NEARBY_PLACE}
${SNOWFALL}

const float FLAKE_METRES = 0.014;
const float FLAKE_COVER = 0.9;
const float NARROWEST_PIXELS = 1.2;
const float NEAREST_METRES = 0.25;
const float SLOW_DROP_ROUNDNESS = 0.85;
const float FLURRY_METRES = 0.25;
const float FEWEST_DROPS_SHARE = 0.15;
const vec4 OFF_SCREEN = vec4(2.0, 2.0, 2.0, 1.0);

vec3 hash(uint n) {
  uvec3 mixed = uvec3(n, n + 7919u, n + 104729u) * uvec3(1597334677u, 3812015801u, 2798796415u);
  mixed = (mixed.x ^ mixed.y ^ mixed.z) * uvec3(1597334677u, 3812015801u, 2798796415u);
  return vec3(mixed >> 8) / 16777216.0;
}

void main() {
  gl_Position = OFF_SCREEN;
  vSeenZ = 0.0;
  vPlace = vec2(0.0);
  vCover = 0.0;
  vFlake = 0.0;
  bool fromCloudMap = uRainHere < 0.0;
  float rain = fromCloudMap ? textureLod(uCloudNearby, cloudNearbyPlace(uAcrossKm), 0.0).a : uRainHere;
  float share = (float(gl_InstanceID) + 0.5) / ${DROPS}.0;
  if (rain <= 0.0 || share > mix(FEWEST_DROPS_SHARE, 1.0, rain) * smoothstep(0.0, 0.05, rain)) return;
  vec3 seed = hash(uint(gl_InstanceID) + 1u);
  vec3 chance = hash(uint(gl_InstanceID) + 500009u);
  bool flake = fromCloudMap && chance.x < snowShare(seaLevelCelsius(uSineLatitude, uSineSunLatitude), uHeightKm);
  vec3 place = (fract(seed + (flake ? uSnowShift : uRainShift)) - 0.5) * ${BOX_METRES.toFixed(1)};
  float inBox = 1.0 - smoothstep(0.35, 0.5, length(place) / ${BOX_METRES.toFixed(1)});
  if (flake) place += FLURRY_METRES * sin(uFlurrySeconds * floor(1.0 + 3.0 * chance) * 0.6283185 + 6.2831853 * seed);
  vec3 middle = uToCamera * place;
  vec3 halfStreak = 0.5 * (uToCamera * (flake ? uSnowStreak : uRainStreak));
  vec3 from = middle - halfStreak;
  vec3 to = middle + halfStreak;
  if (min(from.z, to.z) < NEAREST_METRES || inBox <= 0.0) return;
  float metres = flake ? FLAKE_METRES * (0.6 + 0.8 * chance.y) : uDropMetres;
  float pixels = metres / middle.z / uPixelAngle;
  float drawnPixels = max(pixels, NARROWEST_PIXELS);
  vec2 fromSeen = from.xy / from.z;
  vec2 toSeen = to.xy / to.z;
  vec2 along = toSeen - fromSeen;
  float lengthSeen = length(along);
  along = lengthSeen > 1e-7 ? along / lengthSeen : vec2(0.0, 1.0);
  vec2 side = vec2(-along.y, along.x);
  float reach = drawnPixels * uPixelAngle;
  vPlace = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float smear = flake ? reach / (reach + lengthSeen) : 1.0;
  vec2 seen = mix(fromSeen, toSeen, 0.5 + 0.5 * vPlace.y) + (side * vPlace.x + along * vPlace.y) * reach;
  vCover = (flake ? FLAKE_COVER : uDropCover) * smear * min(pixels / NARROWEST_PIXELS, 1.0) * inBox * smoothstep(NEAREST_METRES, 3.0 * NEAREST_METRES, middle.z);
  vSeenZ = middle.z;
  vFlake = flake ? 1.0 : fromCloudMap ? 0.0 : SLOW_DROP_ROUNDNESS;
  gl_Position = vec4(seen / uTanHalf, 0.0, 1.0);
}`;

const DROP_FRAGMENT = `#version 300 es
precision highp float;
in float vSeenZ;
in vec2 vPlace;
in float vCover;
flat in float vFlake;
uniform vec3 uColour;
out vec4 outColour;
${HIDDEN_BY_GROUND}

void main() {
  if (behindGround()) discard;
  vec2 fade = 1.0 - vPlace * vPlace;
  float streak = fade.x * min(1.0, 2.0 * fade.y);
  float round = smoothstep(0.0, 0.8, 1.0 - dot(vPlace, vPlace));
  float cover = vCover * mix(streak, round, vFlake);
  outColour = vec4(uColour * cover, cover);
}`;

const wrapped = (metres) => metres.map((value) => (((value / BOX_METRES) % 1) + 1) % 1);
const shortened = (streak) => scale(streak, Math.min(1, LONGEST_STREAK_METRES / Math.max(Math.hypot(...streak), 1e-9)));
const smoothstep = ([from, to], value) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export function createRainView(gl, emptyVao, { cloudNearbyUnit }) {
  let program = null;
  let cameraBefore = null;
  let fallenSeconds = 0;

  function cameraVelocity({ body, cameraLocalKm }, seconds) {
    const before = cameraBefore?.body === body.name ? cameraBefore.localKm : cameraLocalKm;
    cameraBefore = { body: body.name, localKm: [...cameraLocalKm] };
    return seconds > 0 ? scale(subtract(cameraLocalKm, before), 1000 / seconds) : [0, 0, 0];
  }

  function draw({ ground, view, seconds, sunLocal, acrossKm = [0, 0], rainHere = FROM_CLOUD_MAP, rain = WATER_RAIN, toCamera, groundDepth, light }) {
    const cameraMoves = cameraVelocity(ground, seconds);
    fallenSeconds = (fallenSeconds + seconds) % FLURRY_CYCLE_SECONDS;
    program ??= createProgram(gl, DROP_VERTEX, DROP_FRAGMENT);
    const { up } = ground.frame;
    const leeward = normalize(cross([0, 0, 1], up));
    const cameraMetres = scale(ground.cameraLocalKm, 1000);
    const falling = ({ fallsMetresPerSecond, windMetresPerSecond }) => {
      const velocity = add(scale(up, -fallsMetresPerSecond), scale(leeward, windMetresPerSecond));
      return { shift: wrapped(subtract(scale(velocity, fallenSeconds), cameraMetres)), streak: shortened(scale(subtract(velocity, cameraMoves), EYE_EXPOSURE_SECONDS)) };
    };
    const drops = falling(rain);
    const flakes = falling(SNOW);
    const daylight = smoothstep(DAYLIGHT_SUN_HEIGHTS, dot(sunLocal, up));
    gl.useProgram(program.program);
    setUniforms(gl, program, {
      uCloudNearby: { int: cloudNearbyUnit },
      uAcrossKm: acrossKm,
      uSineLatitude: up[2],
      uSineSunLatitude: sunLocal[2],
      uHeightKm: Math.hypot(...ground.cameraLocalKm) - ground.body.radiusKm,
      uToCamera: toCamera,
      uRainHere: rainHere,
      uDropMetres: rain.dropMetres,
      uDropCover: rain.cover,
      uRainShift: drops.shift,
      uSnowShift: flakes.shift,
      uRainStreak: drops.streak,
      uSnowStreak: flakes.streak,
      uFlurrySeconds: fallenSeconds,
      uTanHalf: view.tanHalf,
      uPixelAngle: view.pixelAngle,
      uColour: rain.colour.map((value, i) => value * daylight * Math.min(1, light[i])),
      uGroundOn: 1,
      uGroundDepth: { int: TEXTURE_UNITS.groundDepth },
    });
    gl.activeTexture(gl.TEXTURE0 + TEXTURE_UNITS.groundDepth);
    gl.bindTexture(gl.TEXTURE_2D, groundDepth);
    gl.bindVertexArray(emptyVao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.colorMask(true, true, true, false);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, DROPS);
    gl.colorMask(true, true, true, true);
    gl.disable(gl.BLEND);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  return { draw };
}
