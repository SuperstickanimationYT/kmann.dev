import { createProgram, setUniforms } from './gl.js';
import { DEGREES } from './milky-way.js';
import { FARTHEST_SEEN_METRES, FULLSCREEN_VERTEX, NEAREST_SEEN_METRES } from './shaders.js';
import { cross, dot } from './vectors.js';

const IGRF_2025_NORTH_GEOMAGNETIC_POLE = { latitude: 80.8, westLongitude: 72.7 };
const JRM09_DIPOLE = { tiltFromNorth: 10.31, towardWestLongitude: 196.61 };
const OXYGEN_GREEN_557_NM = [0.3, 1, 0.45];
const OXYGEN_RED_630_NM = [1, 0.12, 0.18];
const HYDROGEN_BALMER_PINK = [1, 0.35, 0.62];
const LOWER_STEPS = 40;
const UPPER_STEPS = 12;
const LOWER_FADES = 5;
const SMALLEST_SHOWN_PIXELS = 3;
const DISPLAY_GAIN = 0.8;
const DIFFUSE_SHARE = 0.05;
const ARC_BRIGHTNESS = 12;
const FOLD_PERIOD_SECONDS = 240;
const SHIMMER_PERIOD_SECONDS = 12;
const ACTIVITY_PERIOD_SECONDS = 5400;
const SECONDS_KEPT = 1e6;

function poleAt(latitude, westLongitude) {
  const [lat, lon] = [latitude * DEGREES, -westLongitude * DEGREES];
  return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
}

export const AURORAE = {
  Earth: {
    pole: poleAt(IGRF_2025_NORTH_GEOMAGNETIC_POLE.latitude, IGRF_2025_NORTH_GEOMAGNETIC_POLE.westLongitude),
    ovalColatitude: 18 * DEGREES,
    ovalSpread: 1.6 * DEGREES,
    nightwardShift: 5 * DEGREES,
    lowestKm: 100,
    fadeKm: 35,
    upperFromKm: 200,
    topKm: 500,
    curtainKm: 4,
    rayKm: 20,
    low: OXYGEN_GREEN_557_NM,
    high: OXYGEN_RED_630_NM,
    highShare: 0.15,
    brightness: 1,
  },
  Jupiter: {
    pole: poleAt(90 - JRM09_DIPOLE.tiltFromNorth, JRM09_DIPOLE.towardWestLongitude),
    ovalColatitude: 15 * DEGREES,
    ovalSpread: 1 * DEGREES,
    nightwardShift: 0,
    lowestKm: 250,
    fadeKm: 400,
    upperFromKm: 1000,
    topKm: 2500,
    curtainKm: 150,
    rayKm: 300,
    low: HYDROGEN_BALMER_PINK,
    high: HYDROGEN_BALMER_PINK,
    highShare: 0.3,
    brightness: 0.5,
  },
  Saturn: {
    pole: [0, 0, 1],
    ovalColatitude: 15 * DEGREES,
    ovalSpread: 1.2 * DEGREES,
    nightwardShift: 2 * DEGREES,
    lowestKm: 800,
    fadeKm: 500,
    upperFromKm: 1500,
    topKm: 3500,
    curtainKm: 150,
    rayKm: 300,
    low: HYDROGEN_BALMER_PINK,
    high: HYDROGEN_BALMER_PINK,
    highShare: 0.3,
    brightness: 0.35,
  },
};

const AURORA_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
uniform mat3 uToCamera;
uniform vec3 uOffset;
uniform vec2 uTanHalf;
uniform float uPixelAngle;
uniform vec3 uSunward;
uniform vec3 uPole;
uniform float uRadiusKm;
uniform vec3 uOval;
uniform vec4 uHeightsKm;
uniform vec2 uCurtainAndRayKm;
uniform vec3 uLow;
uniform vec4 uHigh;
uniform float uSeconds;
uniform sampler2D uGroundDepth;
uniform float uGroundOn;
uniform sampler2D uCloudView;
uniform float uCloudsInFront;
out vec4 outColour;

const int LOWER_STEPS = ${LOWER_STEPS};
const int UPPER_STEPS = ${UPPER_STEPS};
const float LOWER_FADES = ${LOWER_FADES.toFixed(1)};
const float TAU = 6.2831853;
const float FOLD_PERIOD = ${FOLD_PERIOD_SECONDS.toFixed(1)};
const float SHIMMER_PERIOD = ${SHIMMER_PERIOD_SECONDS.toFixed(1)};
const float ACTIVITY_PERIOD = ${ACTIVITY_PERIOD_SECONDS.toFixed(1)};
const float DISPLAY_GAIN = ${DISPLAY_GAIN.toFixed(3)};
const float DIFFUSE_SHARE = ${DIFFUSE_SHARE.toFixed(3)};
const vec3 ARC_OFFSETS = vec3(-0.7, 0.0, 0.6);
const vec3 ARC_STRENGTHS = ${ARC_BRIGHTNESS.toFixed(1)} * vec3(0.5, 1.0, 0.35);

vec2 sphereSpan(vec3 from, vec3 ray, float radius) {
  float b = dot(from, ray);
  float c = dot(from, from) - radius * radius;
  float disc = b * b - c;
  if (disc < 0.0) return vec2(1.0, -1.0);
  float root = sqrt(disc);
  return vec2(-b - root, -b + root);
}

float hashed(float cell) {
  return fract(sin(cell * 127.1 + 311.7) * 43758.5453);
}

float wrappedNoise(float x, float cells) {
  float cell = floor(x);
  float share = smoothstep(0.0, 1.0, x - cell);
  return mix(hashed(mod(cell, cells)), hashed(mod(cell + 1.0, cells)), share);
}

float folds(float aroundPole, float seconds) {
  float t = seconds / FOLD_PERIOD;
  return 0.5 * sin(2.0 * aroundPole + 0.7 * t) + 0.3 * sin(3.0 * aroundPole - 1.1 * t + 1.3) + 0.2 * sin(5.0 * aroundPole + 1.7 * t + 4.1) + 0.12 * sin(11.0 * aroundPole - 2.3 * t + 2.2);
}

float groundDistanceKm(vec3 seenRay) {
  if (uGroundOn < 0.5) return 1e30;
  float depth = texelFetch(uGroundDepth, ivec2(gl_FragCoord.xy), 0).r;
  if (depth >= 1.0) return 1e30;
  float seenZ = ${NEAREST_SEEN_METRES} * exp2(depth * log2(${FARTHEST_SEEN_METRES.toFixed(1)} / ${NEAREST_SEEN_METRES}));
  return seenZ / seenRay.z / 1000.0;
}

struct Footing {
  float curtains;
  float lowestKm;
};

Footing footingAt(vec3 up, float blurKm) {
  float night = 1.0 - smoothstep(-0.2, 0.0, dot(up, uSunward));
  if (night <= 0.0) return Footing(0.0, 0.0);
  vec3 axis = dot(up, uPole) >= 0.0 ? uPole : -uPole;
  vec3 nightward = -(uSunward - axis * dot(uSunward, axis));
  vec3 midnight = length(nightward) > 1e-4 ? normalize(nightward) : normalize(cross(axis, abs(axis.z) < 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)));
  float aroundPole = atan(dot(up, cross(axis, midnight)), dot(up, midnight));
  float colatitude = acos(clamp(dot(up, axis), -1.0, 1.0));
  float spread = uOval.y;
  float fromOval = colatitude - uOval.x - uOval.z * cos(aroundPole) - 0.8 * spread * folds(aroundPole, uSeconds);
  float curtain = max(uCurtainAndRayKm.x, blurKm) / uRadiusKm;
  float kept = uCurtainAndRayKm.x / uRadiusKm / curtain;
  vec3 across = (fromOval - ARC_OFFSETS * spread) / curtain;
  float diffuse = DIFFUSE_SHARE * exp(-0.5 * fromOval * fromOval / (spread * spread));
  float arcs = kept * dot(ARC_STRENGTHS, exp(-0.5 * across * across)) + diffuse;
  if (arcs < 1e-4) return Footing(0.0, 0.0);
  float rayCells = floor(TAU * uRadiusKm * sin(uOval.x) / uCurtainAndRayKm.y);
  float rayContrast = 1.0 - smoothstep(0.5, 2.0, blurKm / uCurtainAndRayKm.y);
  float rays = mix(0.55, 0.2 + 0.8 * wrappedNoise((aroundPole / TAU + 0.5) * rayCells + uSeconds / SHIMMER_PERIOD, rayCells), rayContrast);
  float activity = (0.35 + 0.65 * (0.5 + 0.5 * cos(aroundPole))) * (0.65 + 0.35 * sin(uSeconds / ACTIVITY_PERIOD + aroundPole));
  return Footing(night * arcs * rays * activity, uHeightsKm.x * (1.0 + 0.08 * folds(aroundPole + 1.9, uSeconds)));
}

vec3 lowerGlow(float heightKm, Footing footing) {
  float risen = smoothstep(footing.lowestKm - 0.05 * uHeightsKm.y, footing.lowestKm + 0.15 * uHeightsKm.y, heightKm);
  return uLow * risen * exp(-max(heightKm - footing.lowestKm, 0.0) / uHeightsKm.y) / uHeightsKm.y;
}

vec3 upperGlow(float heightKm) {
  float rising = smoothstep(uHeightsKm.z * 0.8, uHeightsKm.z, heightKm) * (1.0 - smoothstep(uHeightsKm.z, uHeightsKm.w, heightKm));
  return uHigh.rgb * uHigh.a * rising / (uHeightsKm.w - 0.8 * uHeightsKm.z);
}

vec3 marchShell(vec3 eye, vec3 ray, vec2 radii, float limitKm, int steps, bool upper, float jitter) {
  vec2 outer = sphereSpan(eye, ray, radii.y);
  if (outer.y <= 0.0) return vec3(0.0);
  vec2 inner = sphereSpan(eye, ray, radii.x);
  float start = max(outer.x, 0.0);
  float end = min(outer.y, limitKm);
  bool crossesInner = inner.x < inner.y && inner.y > start;
  vec2 first = crossesInner ? vec2(start, clamp(inner.x, start, end)) : vec2(start, end);
  vec2 second = crossesInner ? vec2(max(inner.y, start), end) : vec2(0.0);
  float firstKm = max(first.y - first.x, 0.0);
  float secondKm = max(second.y - second.x, 0.0);
  float totalKm = firstKm + secondKm;
  if (totalKm <= 0.0) return vec3(0.0);
  float stepKm = totalKm / float(steps);
  vec3 light = vec3(0.0);
  for (int n = 0; n < steps; n++) {
    float travelled = (float(n) + jitter) * stepKm;
    float along = travelled < firstKm ? first.x + travelled : second.x + travelled - firstKm;
    vec3 place = eye + ray * along;
    float r = length(place);
    Footing footing = footingAt(place / r, max(0.5 * stepKm, along * uPixelAngle));
    if (footing.curtains <= 0.0) continue;
    light += footing.curtains * (upper ? upperGlow(r - uRadiusKm) : lowerGlow(r - uRadiusKm, footing)) * stepKm;
  }
  return light;
}

void main() {
  vec3 seenRay = normalize(vec3((vUv * 2.0 - 1.0) * uTanHalf, 1.0));
  mat3 toBody = transpose(uToCamera);
  vec3 ray = toBody * seenRay;
  vec3 eye = toBody * -uOffset;
  if (sphereSpan(eye, ray, uRadiusKm + uHeightsKm.w).y <= 0.0) discard;
  vec2 planet = sphereSpan(eye, ray, uRadiusKm);
  float limitKm = groundDistanceKm(seenRay);
  if (planet.x > 0.0 && planet.x < planet.y) limitKm = min(limitKm, planet.x);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec2 lowerRadii = uRadiusKm + vec2(0.9 * uHeightsKm.x, uHeightsKm.x + LOWER_FADES * uHeightsKm.y);
  vec2 upperRadii = uRadiusKm + vec2(0.8 * uHeightsKm.z, uHeightsKm.w);
  vec3 light = marchShell(eye, ray, lowerRadii, limitKm, LOWER_STEPS, false, jitter) + marchShell(eye, ray, upperRadii, limitKm, UPPER_STEPS, true, jitter);
  float clouds = uCloudsInFront > 0.5 ? texture(uCloudView, vUv).a : 0.0;
  outColour = vec4((1.0 - exp(-DISPLAY_GAIN * light)) * (1.0 - clouds), 0.0);
}`;

export function createAuroraView(gl, emptyVao) {
  let program = null;

  function seenLargeEnough({ body, offsetKm }, aurora, pixelAngle) {
    const distanceKm = Math.hypot(...offsetKm);
    const shellKm = body.radiusKm + aurora.topKm;
    return distanceKm < shellKm || shellKm / distanceKm / pixelAngle > SMALLEST_SHOWN_PIXELS;
  }

  function draw(entry, { view, seconds, groundDepth, cloudView, cameraAboveGroundKm, units }) {
    const aurora = AURORAE[entry.body.name];
    if (!aurora || !seenLargeEnough(entry, aurora, view.pixelAngle)) return;
    const { body, offsetKm } = entry;
    const { basis, tanHalf, pixelAngle } = view;
    program ??= createProgram(gl, FULLSCREEN_VERTEX, AURORA_FRAGMENT);
    const seenAxes = [basis.right, basis.up, basis.forward];
    const bodyAxes = [body.meridian, cross(body.north, body.meridian), body.north];
    const inAxes = (axes, vector) => axes.map((axis) => dot(axis, vector));
    gl.useProgram(program.program);
    setUniforms(gl, program, {
      uToCamera: bodyAxes.flatMap((axis) => inAxes(seenAxes, axis)),
      uOffset: inAxes(seenAxes, offsetKm),
      uTanHalf: tanHalf,
      uPixelAngle: pixelAngle,
      uSunward: inAxes(bodyAxes, body.sunward),
      uPole: aurora.pole,
      uRadiusKm: body.radiusKm,
      uOval: [aurora.ovalColatitude, aurora.ovalSpread, aurora.nightwardShift],
      uHeightsKm: [aurora.lowestKm, aurora.fadeKm, aurora.upperFromKm, aurora.topKm],
      uCurtainAndRayKm: [aurora.curtainKm, aurora.rayKm],
      uLow: aurora.low.map((value) => value * aurora.brightness),
      uHigh: [...aurora.high.map((value) => value * aurora.brightness), aurora.highShare],
      uSeconds: seconds % SECONDS_KEPT,
      uGroundOn: groundDepth ? 1 : 0,
      uCloudsInFront: cloudView && cameraAboveGroundKm < aurora.lowestKm ? 1 : 0,
    });
    gl.uniform1i(program.uniforms.uGroundDepth, units.groundDepth);
    gl.uniform1i(program.uniforms.uCloudView, units.cloudView);
    withTexturesBound([[units.groundDepth, groundDepth], [units.cloudView, cloudView]], () => {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.colorMask(true, true, true, false);
      gl.bindVertexArray(emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.colorMask(true, true, true, true);
      gl.disable(gl.BLEND);
    });
  }

  function withTexturesBound(bindings, drawing) {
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

  return { draw };
}
