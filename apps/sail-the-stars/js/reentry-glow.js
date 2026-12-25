import { createProgram, setUniforms } from './gl.js';
import { GLOWING_POINTS_FRAGMENT } from './glowing-points.js';

const FAINTEST_GLOW_W_PER_M2 = 1e4;
const MADE_UP_FULL_GLOW_W_PER_M2 = 3e6;
const MADE_UP_TRAIL_METRES = 60;
export const GLOW_REACH_METRES = MADE_UP_TRAIL_METRES * 1.3;

const SHOCK_PARTICLES = 900;
const TRAIL_PARTICLES = 700;
const PARTICLES = SHOCK_PARTICLES + TRAIL_PARTICLES;
const CROSSINGS_PER_SECOND = { shock: 14, trail: 4 };
const SECONDS_WRAP = 1000;
const SHOCK_STANDOFF_RADII = 0.18;
const SHOCK_WIDTH_RADII = 1.25;
const END_ON_FROM = [0.3, 0.8];

const HOT_AIR_COLOURS = [
  [1.0, 0.22, 0.08],
  [1.0, 0.5, 0.18],
  [1.0, 0.86, 0.72],
];
const ABLATING_SHIELD_COLOUR = [1.0, 0.58, 0.22];
const ABLATING_SHIELD_SHARE = 0.45;

const GLOW_VERTEX = `#version 300 es
precision highp float;
uniform mat3 uToCamera;
uniform vec3 uOffset;
uniform vec2 uTanHalf;
uniform vec2 uPlanes;
uniform float uPixelAngle;
uniform float uSeconds;
uniform vec3 uUpstream;
uniform vec3 uLead;
uniform float uRadius;
uniform float uStrength;
uniform vec3 uColour;
out vec3 vColour;
out float vSeenZ;
const float PI = 3.14159265;

float hash(float n) {
  return fract(sin(n * 12.9898) * 43758.5453);
}

void main() {
  int id = gl_VertexID;
  bool shock = id < ${SHOCK_PARTICLES};
  float seed = float(id) * 1.618;
  float rate = (shock ? ${CROSSINGS_PER_SECOND.shock.toFixed(1)} : ${CROSSINGS_PER_SECOND.trail.toFixed(1)}) * (0.8 + 0.4 * hash(seed + 0.3));
  float run = uSeconds * rate + hash(seed);
  float age = fract(run);
  float cycle = floor(run);
  vec2 r = vec2(hash(seed + cycle * 7.13), hash(seed * 3.7 + cycle * 1.91));
  vec3 side = normalize(abs(uUpstream.z) < 0.9 ? cross(uUpstream, vec3(0.0, 0.0, 1.0)) : cross(uUpstream, vec3(1.0, 0.0, 0.0)));
  vec3 around = side * cos(2.0 * PI * r.x) + cross(uUpstream, side) * sin(2.0 * PI * r.x);
  float across = sqrt(r.y);
  vec3 place;
  float brightness;
  float sizeMetres;
  if (shock) {
    float spread = across * ${SHOCK_WIDTH_RADII.toFixed(2)} * uRadius;
    place = uLead + uUpstream * uRadius * (${SHOCK_STANDOFF_RADII.toFixed(2)} * (1.0 - across * across) - age * across * 0.6) + around * spread;
    brightness = (1.0 - 0.6 * across * across) * (1.0 - age);
    sizeMetres = (0.35 + 0.5 * age) * uRadius;
  } else {
    float trail = ${MADE_UP_TRAIL_METRES.toFixed(1)} * sqrt(uStrength);
    place = uLead - uUpstream * age * trail + around * across * uRadius * (${SHOCK_WIDTH_RADII.toFixed(2)} + age * 1.2);
    brightness = 0.55 * (1.0 - age) * (1.0 - age);
    sizeMetres = (0.5 + 1.5 * age) * uRadius;
  }
  bool lit = hash(seed * 1.3 + cycle * 2.7) < uStrength;
  vec3 seen = uOffset + uToCamera * place;
  vSeenZ = seen.z;
  vec3 cooling = shock ? uColour : mix(uColour, vec3(1.0, 0.3, 0.1), age);
  vColour = cooling * brightness * (0.15 + 0.35 * uStrength);
  float depth = (uPlanes.y * (seen.z - uPlanes.x)) / (uPlanes.y - uPlanes.x);
  gl_Position = lit && seen.z > 0.0 ? vec4(seen.xy / uTanHalf, 2.0 * depth - seen.z, seen.z) : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = clamp(sizeMetres / max(seen.z, 0.01) / uPixelAngle, 1.5, 96.0);
}`;

const mixed = (a, b, share) => a.map((value, k) => value + (b[k] - value) * share);

function hotAirColour(strength) {
  const along = strength * (HOT_AIR_COLOURS.length - 1);
  const k = Math.min(HOT_AIR_COLOURS.length - 2, Math.floor(along));
  return mixed(HOT_AIR_COLOURS[k], HOT_AIR_COLOURS[k + 1], along - k);
}

const smoothstep = (from, to, value) => {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};

function stagnationOf(upstream, { bottomZ, topZ, coreRadiusM }) {
  const endOn = smoothstep(...END_ON_FROM, Math.abs(upstream[2]));
  const middleZ = (bottomZ + topZ) / 2;
  const halfLength = (topZ - bottomZ) / 2;
  const leadZ = middleZ + Math.sign(upstream[2]) * halfLength * endOn;
  return { lead: [upstream[0] * coreRadiusM, upstream[1] * coreRadiusM, leadZ], radiusM: coreRadiusM + (halfLength - coreRadiusM) * (1 - endOn) };
}

export function glowOf({ heat, upstreamInModel, shape }) {
  if (heat.wPerM2 < FAINTEST_GLOW_W_PER_M2) return null;
  const strength = Math.min(1, Math.log(heat.wPerM2 / FAINTEST_GLOW_W_PER_M2) / Math.log(MADE_UP_FULL_GLOW_W_PER_M2 / FAINTEST_GLOW_W_PER_M2));
  const { lead, radiusM } = stagnationOf(upstreamInModel, shape);
  const airColour = hotAirColour(strength);
  return {
    upstream: upstreamInModel,
    lead,
    radiusM,
    strength,
    colour: heat.shielded ? mixed(airColour, ABLATING_SHIELD_COLOUR, ABLATING_SHIELD_SHARE) : airColour,
    seconds: (performance.now() / 1000) % SECONDS_WRAP,
  };
}

export function createGlowView(gl, emptyVao) {
  let program = null;

  function draw(glow, { toCamera, offset, planes, view, groundOn, depthUnit }) {
    program ??= createProgram(gl, GLOW_VERTEX, GLOWING_POINTS_FRAGMENT);
    gl.useProgram(program.program);
    gl.uniformMatrix3fv(program.uniforms.uToCamera, false, toCamera);
    setUniforms(gl, program, {
      uOffset: offset,
      uTanHalf: view.tanHalf,
      uPlanes: planes,
      uPixelAngle: view.pixelAngle,
      uSeconds: glow.seconds,
      uUpstream: glow.upstream,
      uLead: glow.lead,
      uRadius: glow.radiusM,
      uStrength: glow.strength,
      uColour: glow.colour,
      uGroundOn: groundOn ? 1 : 0,
    });
    gl.uniform1i(program.uniforms.uGroundDepth, depthUnit);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.POINTS, 0, PARTICLES);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }

  return { draw };
}
