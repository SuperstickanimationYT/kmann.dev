import { createProgram, setUniforms } from './gl.js';
import { DEGREES } from './milky-way.js';
import { FARTHEST_SEEN_METRES, FULLSCREEN_VERTEX, NEAREST_SEEN_METRES, RING_DEPTHS } from './shaders.js';
import { longestRadiusKm, SATURN_RING_OUTER_KM } from './solar-system.js';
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
const MAX_OCCLUDERS = 8;
const RING_FLATTEST_VIEW = 1e-3;
const POLAR_RINGS_CHECKED = 8;
const POLAR_AZIMUTHS_CHECKED = 48;
const CHECKED_SPACING = 0.08;
const WIDEST_MARCH_BLUR = 0.2;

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
uniform float uFlattening;
uniform float uRingKmPerKm;
uniform vec4 uOccluders[${MAX_OCCLUDERS}];
uniform int uOccluderCount;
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
${RING_DEPTHS}

const int LOWER_STEPS = ${LOWER_STEPS};
const int UPPER_STEPS = ${UPPER_STEPS};
const float LOWER_FADES = ${LOWER_FADES.toFixed(1)};
const float PI = 3.14159265;
const float TAU = 6.2831853;
const float FARTHEST_FOLD = 1.12;
const float DIFFUSE_SPREADS_SEEN = 3.9;
const float CURTAIN_WIDTHS_SEEN = 5.2;
const float FOLD_PERIOD = ${FOLD_PERIOD_SECONDS.toFixed(1)};
const float SHIMMER_PERIOD = ${SHIMMER_PERIOD_SECONDS.toFixed(1)};
const float ACTIVITY_PERIOD = ${ACTIVITY_PERIOD_SECONDS.toFixed(1)};
const float DISPLAY_GAIN = ${DISPLAY_GAIN.toFixed(3)};
const float DIFFUSE_SHARE = ${DIFFUSE_SHARE.toFixed(3)};
const vec3 ARC_OFFSETS = vec3(-0.7, 0.0, 0.6);
const vec3 ARC_STRENGTHS = ${ARC_BRIGHTNESS.toFixed(1)} * vec3(0.5, 1.0, 0.35);
const int MAX_OCCLUDERS = ${MAX_OCCLUDERS};
const float RING_FLATTEST_VIEW = ${RING_FLATTEST_VIEW};
const vec2 NO_RING_CROSSING = vec2(1e30, 1.0);

struct Sight {
  vec3 eye;
  vec3 ray;
  float realPerStretched;
  float limit;
  vec2 ringCrossing;
};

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

float nearestOccluderKm(vec3 ray) {
  float nearest = 1e30;
  for (int i = 0; i < MAX_OCCLUDERS; i++) {
    if (i >= uOccluderCount) break;
    vec3 centre = uOccluders[i].xyz;
    float radius = uOccluders[i].w;
    float along = dot(centre, ray);
    vec3 miss = centre - ray * along;
    float missSquared = dot(miss, miss);
    if (along > 0.0 && missSquared < radius * radius && dot(centre, centre) > radius * radius) nearest = min(nearest, along - sqrt(radius * radius - missSquared));
  }
  return nearest;
}

vec2 ringCrossing(vec3 eye, vec3 ray) {
  if (uRingKmPerKm <= 0.0 || abs(ray.z) < 1e-6) return NO_RING_CROSSING;
  float hit = -eye.z / ray.z;
  if (hit <= 0.0) return NO_RING_CROSSING;
  float slant = max(abs(ray.z), RING_FLATTEST_VIEW);
  float rKm = length((eye + ray * hit).xy) * uRingKmPerKm;
  float footprint = max(uPixelAngle * hit * uRingKmPerKm / slant, 1.0);
  if (rKm + footprint < RING_INNER_KM || rKm - footprint > RING_OUTER_KM) return NO_RING_CROSSING;
  vec2 depths = ringDepths(rKm, footprint);
  float depth = depths.x + depths.y + F_RING_DEPTH * band(rKm, footprint, F_RING_KM.x, F_RING_KM.y);
  return vec2(hit, exp(-depth / slant));
}

float heightKm(vec3 up, float stretchedRadius) {
  return (stretchedRadius - uRadiusKm) * length(vec3(up.xy, up.z * (1.0 - uFlattening)));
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

float farthestColatitude(float blurKm) {
  float curtain = max(uCurtainAndRayKm.x, blurKm) / uRadiusKm;
  return uOval.x + uOval.z + 0.8 * FARTHEST_FOLD * uOval.y + max(DIFFUSE_SPREADS_SEEN * uOval.y, 0.7 * uOval.y + CURTAIN_WIDTHS_SEEN * curtain);
}

vec3 lowerGlow(float heightKm, Footing footing) {
  float risen = smoothstep(footing.lowestKm - 0.05 * uHeightsKm.y, footing.lowestKm + 0.15 * uHeightsKm.y, heightKm);
  return uLow * risen * exp(-max(heightKm - footing.lowestKm, 0.0) / uHeightsKm.y) / uHeightsKm.y;
}

vec3 upperGlow(float heightKm) {
  float rising = smoothstep(uHeightsKm.z * 0.8, uHeightsKm.z, heightKm) * (1.0 - smoothstep(uHeightsKm.z, uHeightsKm.w, heightKm));
  return uHigh.rgb * uHigh.a * rising / (uHeightsKm.w - 0.8 * uHeightsKm.z);
}

vec3 marchShell(Sight sight, vec2 radii, int steps, bool upper, float jitter) {
  vec2 outer = sphereSpan(sight.eye, sight.ray, radii.y);
  if (outer.y <= 0.0) return vec3(0.0);
  vec2 inner = sphereSpan(sight.eye, sight.ray, radii.x);
  float start = max(outer.x, 0.0);
  float end = min(outer.y, sight.limit);
  bool crossesInner = inner.x < inner.y && inner.y > start;
  vec2 first = crossesInner ? vec2(start, clamp(inner.x, start, end)) : vec2(start, end);
  vec2 second = crossesInner ? vec2(max(inner.y, start), end) : vec2(0.0);
  float firstKm = max(first.y - first.x, 0.0);
  float secondKm = max(second.y - second.x, 0.0);
  float totalKm = firstKm + secondKm;
  if (totalKm <= 0.0) return vec3(0.0);
  float stepKm = totalKm / float(steps);
  float coarsestBlurKm = max(0.5 * stepKm, end * uPixelAngle) * sight.realPerStretched;
  float leastPoleward = radii.x * cos(min(farthestColatitude(coarsestBlurKm), 0.5 * PI));
  vec2 sunwardAtEnds = vec2(dot(sight.eye + sight.ray * start, uSunward), dot(sight.eye + sight.ray * end, uSunward));
  vec2 polewardAtEnds = vec2(dot(sight.eye + sight.ray * start, uPole), dot(sight.eye + sight.ray * end, uPole));
  if (min(sunwardAtEnds.x, sunwardAtEnds.y) >= 0.0 || max(abs(polewardAtEnds.x), abs(polewardAtEnds.y)) < leastPoleward) return vec3(0.0);
  vec3 light = vec3(0.0);
  for (int n = 0; n < steps; n++) {
    float travelled = (float(n) + jitter) * stepKm;
    float along = travelled < firstKm ? first.x + travelled : second.x + travelled - firstKm;
    vec3 place = sight.eye + sight.ray * along;
    if (dot(place, uSunward) >= 0.0 || abs(dot(place, uPole)) < leastPoleward) continue;
    float r = length(place);
    vec3 up = place / r;
    Footing footing = footingAt(up, max(0.5 * stepKm, along * uPixelAngle) * sight.realPerStretched);
    if (footing.curtains <= 0.0) continue;
    float height = heightKm(up, r);
    float throughRings = along > sight.ringCrossing.x ? sight.ringCrossing.y : 1.0;
    light += throughRings * footing.curtains * (upper ? upperGlow(height) : lowerGlow(height, footing)) * stepKm;
  }
  return light * sight.realPerStretched;
}

void main() {
  vec3 seenRay = normalize(vec3((vUv * 2.0 - 1.0) * uTanHalf, 1.0));
  mat3 toBody = transpose(uToCamera);
  vec3 ray = toBody * seenRay;
  vec3 eye = toBody * -uOffset;
  vec3 stretch = vec3(1.0, 1.0, 1.0 / (1.0 - uFlattening));
  float stretchedPerReal = length(ray * stretch);
  Sight sight = Sight(eye * stretch, ray * stretch / stretchedPerReal, 1.0 / stretchedPerReal, 0.0, NO_RING_CROSSING);
  if (sphereSpan(sight.eye, sight.ray, uRadiusKm + uHeightsKm.w * stretch.z).y <= 0.0) discard;
  vec2 planet = sphereSpan(sight.eye, sight.ray, uRadiusKm);
  sight.limit = min(groundDistanceKm(seenRay), nearestOccluderKm(ray)) * stretchedPerReal;
  if (planet.x > 0.0 && planet.x < planet.y) sight.limit = min(sight.limit, planet.x);
  sight.ringCrossing = ringCrossing(eye, ray) * vec2(stretchedPerReal, 1.0);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec2 lowerRadii = uRadiusKm + vec2(0.9 * uHeightsKm.x, (uHeightsKm.x + LOWER_FADES * uHeightsKm.y) * stretch.z);
  vec2 upperRadii = uRadiusKm + vec2(0.8 * uHeightsKm.z, uHeightsKm.w * stretch.z);
  vec3 light = marchShell(sight, lowerRadii, LOWER_STEPS, false, jitter) + marchShell(sight, upperRadii, UPPER_STEPS, true, jitter);
  float clouds = uCloudsInFront > 0.5 ? texture(uCloudView, vUv).a : 0.0;
  outColour = vec4((1.0 - exp(-DISPLAY_GAIN * light)) * (1.0 - clouds), 0.0);
}`;

function polarDirections(pole, widest) {
  const side = cross(pole, Math.abs(pole[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]);
  const across = side.map((value) => value / Math.hypot(...side));
  const along = cross(pole, across);
  return Array.from({ length: (POLAR_RINGS_CHECKED + 1) * POLAR_AZIMUTHS_CHECKED }, (_, k) => {
    const colatitude = widest * Math.floor(k / POLAR_AZIMUTHS_CHECKED) / POLAR_RINGS_CHECKED;
    const azimuth = 2 * Math.PI * (k % POLAR_AZIMUTHS_CHECKED) / POLAR_AZIMUTHS_CHECKED;
    const north = pole.map((value, axis) => value * Math.cos(colatitude) + Math.sin(colatitude) * (across[axis] * Math.cos(azimuth) + along[axis] * Math.sin(azimuth)));
    return [north, north.map((value) => -value)];
  }).flat();
}

export function createAuroraView(gl, emptyVao, { bindRingProfile }) {
  let program = null;
  const occluderValues = new Float32Array(4 * MAX_OCCLUDERS);

  function seenLargeEnough({ body, offsetKm }, aurora, pixelAngle) {
    const distanceKm = Math.hypot(...offsetKm);
    const shellKm = longestRadiusKm(body) + aurora.topKm;
    return distanceKm < shellKm || shellKm / distanceKm / pixelAngle > SMALLEST_SHOWN_PIXELS;
  }

  function nightOvalInSight({ body, offsetKm }, aurora, bodyAxes, pixelAngle) {
    const radiusKm = longestRadiusKm(body);
    const distanceKm = Math.hypot(...offsetKm);
    const polarRadiusKm = radiusKm * (1 - (body.flattening ?? 0));
    if (distanceKm <= polarRadiusKm) return true;
    const seenAcross = Math.acos(polarRadiusKm / distanceKm) + Math.acos(polarRadiusKm / (radiusKm + aurora.topKm)) + CHECKED_SPACING;
    if (seenAcross >= Math.PI) return true;
    const towardCamera = bodyAxes.map((axis) => -dot(axis, offsetKm) / distanceKm);
    const sunward = bodyAxes.map((axis) => dot(axis, body.sunward));
    const seenAbove = Math.cos(seenAcross);
    const widest = Math.min(Math.PI / 2, aurora.ovalColatitude + aurora.nightwardShift + 5 * aurora.ovalSpread + WIDEST_MARCH_BLUR + 6 * pixelAngle * distanceKm / radiusKm);
    return polarDirections(aurora.pole, widest).some((up) => dot(up, sunward) < CHECKED_SPACING && dot(up, towardCamera) > seenAbove);
  }

  function occludersInFront(entry, others, bodyAxes, pixelAngle) {
    const behindKm = Math.hypot(...entry.offsetKm) + longestRadiusKm(entry.body) + AURORAE[entry.body.name].topKm;
    const seen = others
      .filter((other) => other !== entry)
      .map(({ body, offsetKm }) => ({ offsetKm, radiusKm: body.radiusKm, distanceKm: Math.hypot(...offsetKm) }))
      .filter(({ radiusKm, distanceKm }) => distanceKm - radiusKm < behindKm && radiusKm / distanceKm > 0.5 * pixelAngle)
      .sort((a, b) => b.radiusKm / b.distanceKm - a.radiusKm / a.distanceKm)
      .slice(0, MAX_OCCLUDERS);
    seen.forEach(({ offsetKm, radiusKm }, k) => occluderValues.set([...bodyAxes.map((axis) => dot(axis, offsetKm)), radiusKm], 4 * k));
    return seen.length;
  }

  function draw(entry, { view, seconds, groundDepth, cloudView, cameraAboveGroundKm, occluders, units }) {
    const aurora = AURORAE[entry.body.name];
    if (!aurora || !seenLargeEnough(entry, aurora, view.pixelAngle)) return;
    const { body, offsetKm } = entry;
    const { basis, tanHalf, pixelAngle } = view;
    program ??= createProgram(gl, FULLSCREEN_VERTEX, AURORA_FRAGMENT);
    const seenAxes = [basis.right, basis.up, basis.forward];
    const bodyAxes = [body.meridian, cross(body.north, body.meridian), body.north];
    if (!nightOvalInSight(entry, aurora, bodyAxes, pixelAngle)) return;
    const inAxes = (axes, vector) => axes.map((axis) => dot(axis, vector));
    gl.useProgram(program.program);
    setUniforms(gl, program, {
      uToCamera: bodyAxes.flatMap((axis) => inAxes(seenAxes, axis)),
      uOffset: inAxes(seenAxes, offsetKm),
      uTanHalf: tanHalf,
      uPixelAngle: pixelAngle,
      uSunward: inAxes(bodyAxes, body.sunward),
      uPole: aurora.pole,
      uRadiusKm: longestRadiusKm(body),
      uFlattening: body.flattening ?? 0,
      uRingKmPerKm: body.rings ? SATURN_RING_OUTER_KM / body.ringOuterKm : 0,
      uOccluderCount: { int: occludersInFront(entry, occluders, bodyAxes, pixelAngle) },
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
    gl.uniform4fv(program.uniforms.uOccluders, occluderValues);
    bindRingProfile(program);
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
