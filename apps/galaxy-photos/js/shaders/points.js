import { NOISE } from './noise.js';

const SPIKE_SPREAD = '25.0';

const QUAD_CORNER = `
vec2 quadCorner() {
  return vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
}

vec4 toClip(vec2 pixel) {
  return vec4(pixel / uResolution * 2.0 - 1.0, 0.0, 1.0);
}
`;

const PSF = `
uniform float uPsfSigma;
uniform float uHaloRadius;
uniform float uHaloFraction;
uniform float uWingRadius;
uniform float uWingFraction;

const vec3 WAVELENGTH = vec3(1.22, 1.0, 0.8);

vec3 psfCore(vec2 offset) {
  vec3 sigma = uPsfSigma * mix(vec3(1.0), WAVELENGTH, 0.35);
  vec3 core = exp(-dot(offset, offset) / (2.0 * sigma * sigma)) / (6.2831853 * sigma * sigma);
  vec3 haloRadius = uHaloRadius * mix(vec3(1.0), WAVELENGTH, 0.3);
  vec3 haloSpread = 1.0 + dot(offset, offset) / (haloRadius * haloRadius);
  vec3 halo = 1.0 / (haloSpread * haloSpread * 3.1415927 * haloRadius * haloRadius);
  vec3 wingRadius = uWingRadius * mix(vec3(1.0), WAVELENGTH, 0.3);
  vec3 wingSpread = 1.0 + dot(offset, offset) / (wingRadius * wingRadius);
  vec3 wing = 0.5 / (wingSpread * sqrt(wingSpread) * 3.1415927 * wingRadius * wingRadius);
  return (1.0 - uHaloFraction - uWingFraction) * core + uHaloFraction * halo + uWingFraction * wing;
}
`;

export const STAR_VERTEX = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aPlace;
layout(location = 1) in float aFlux;
layout(location = 2) in vec3 aColour;

uniform vec2 uResolution;
uniform float uPsfSigma;
uniform float uHaloRadius;
uniform float uHaloFraction;
uniform float uWingRadius;
uniform float uWingFraction;
uniform float uSpikeLength;
uniform float uSpikeWidth;
uniform float uSpikeStrength;
uniform float uFluxScale;

out vec2 vOffset;
out float vFlux;
out vec3 vColour;

${QUAD_CORNER}

void main() {
  const float faintest = 0.002;
  float flux = aFlux * uFluxScale;
  float spikeReach = uSpikeStrength > 0.0 ? uSpikeLength * pow(flux * uSpikeStrength / (faintest * uSpikeLength * uSpikeWidth * ${SPIKE_SPREAD}), 2.0 / 3.0) : 0.0;
  float haloReach = uHaloRadius * pow(flux * uHaloFraction / (faintest * 3.1415927 * uHaloRadius * uHaloRadius), 0.25);
  float wingReach = uWingRadius * pow(0.5 * flux * uWingFraction / (faintest * 3.1415927 * uWingRadius * uWingRadius), 1.0 / 3.0);
  float extent = min(max(max(5.0 * uPsfSigma, spikeReach), max(haloReach, wingReach)) * 1.3, 0.7 * uResolution.y);
  vec2 centre = (aPlace * uResolution.y) + 0.5 * uResolution;
  vOffset = quadCorner() * extent;
  vFlux = flux;
  vColour = aColour;
  gl_Position = toClip(centre + vOffset);
}
`;

export const STAR_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;

in vec2 vOffset;
in float vFlux;
in vec3 vColour;
out vec4 outColour;

uniform float uSpikeLength;
uniform float uSpikeWidth;
uniform float uSpikeStrength;
uniform float uSpikeDirections;
uniform float uSpikeRoll;
uniform float uCrossbarStrength;

${PSF}
${NOISE}

const float FRINGE_SPACING = 11.0;
const float FILTER_WIDTH = 0.09;

vec3 fringes(float distanceAlong) {
  vec3 seen = vec3(0.0);
  for (float i = -1.0; i <= 1.0; i++) {
    vec3 wavelength = WAVELENGTH * (1.0 + FILTER_WIDTH * i);
    vec3 wave = sin(3.1415927 * distanceAlong / (wavelength * FRINGE_SPACING * uSpikeLength) + 0.9);
    seen += wave * wave;
  }
  return 0.55 + 0.3 * seen;
}

vec3 haloRays(vec2 offset) {
  float radius = max(length(offset), 1e-3);
  vec2 direction = offset / radius;
  float outward = radius / uWingRadius;
  vec3 rays = vec3(0.0);
  for (int channel = 0; channel < 3; channel++) {
    float scaled = outward / mix(1.0, WAVELENGTH[channel], 0.35);
    float ray = gradientNoise(direction * (9.0 + 0.10 * scaled), 71u) + 0.8 * gradientNoise(direction * (23.0 + 0.25 * scaled), 73u);
    rays[channel] = exp(0.75 * ray * smoothstep(0.3, 2.0, outward));
  }
  return rays;
}

vec3 spike(vec2 offset, float angle) {
  vec2 along = vec2(cos(angle), sin(angle));
  float distanceAlong = abs(dot(offset, along));
  float distanceAcross = dot(offset, vec2(-along.y, along.x));
  float width = uSpikeWidth;
  vec3 reach = uSpikeLength * WAVELENGTH;
  vec3 falloff = 1.0 / pow(1.0 + distanceAlong / reach, vec3(1.5)) * exp(-distanceAlong / (14.0 * reach));
  return exp(-distanceAcross * distanceAcross / (2.0 * width * width)) * falloff * fringes(distanceAlong) / (reach * width * ${SPIKE_SPREAD});
}

void main() {
  vec3 light = psfCore(vOffset) * (uSpikeStrength > 0.0 ? haloRays(vOffset) : vec3(1.0));
  if (uSpikeStrength > 0.0) {
    vec3 spikes = vec3(0.0);
    for (float i = 0.0; i < 3.0; i++) {
      if (i >= uSpikeDirections) break;
      spikes += spike(vOffset, uSpikeRoll + i * 3.1415927 / uSpikeDirections);
    }
    spikes += uCrossbarStrength * spike(vOffset, uSpikeRoll + 3.1415927 / 2.0);
    light += uSpikeStrength * spikes;
  }
  outColour = vec4(vColour * vFlux * light, 1.0);
}
`;

export const SPECKLE_VERTEX = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 uResolution;
uniform sampler2D uLight;
uniform uint uSeed;
uniform float uSpeckleCount;
uniform float uYoungShare;
uniform float uOldShare;
uniform float uPsfSigma;

out vec2 vOffset;
out float vFlux;
out vec3 vColour;

${NOISE}
${QUAD_CORNER}

void main() {
  uint id = uint(gl_InstanceID);
  uint h = hashUint(id + hashUint(uSeed));
  vec2 place = vec2(unitFrom(h), unitFrom(hashUint(h + 1u)));
  bool young = (h & 1u) == 1u;
  float rank = max(unitFrom(hashUint(h + 2u)), 1e-4);
  float tail = young ? pow(rank, -0.715) * 0.23 : pow(rank, -0.35) * 0.518;
  vec4 light = texture(uLight, place);
  float pixelsPerStar = uResolution.x * uResolution.y / (uSpeckleCount * 0.5);
  float oldLight = max(dot(light.rgb, vec3(0.333)) - light.a, 0.0);
  vFlux = young
    ? uYoungShare * light.a * pixelsPerStar * tail
    : uOldShare * oldLight * pixelsPerStar * tail;
  vColour = young ? vec3(0.5, 0.72, 1.0) : vec3(1.0, 0.86, 0.7);
  float extent = vFlux > 0.0 ? 4.0 * uPsfSigma : 0.0;
  vOffset = quadCorner() * extent;
  gl_Position = toClip(place * uResolution + vOffset);
}
`;

export const SPECKLE_FRAGMENT = `#version 300 es
precision highp float;

in vec2 vOffset;
in float vFlux;
in vec3 vColour;
out vec4 outColour;

${PSF}

void main() {
  outColour = vec4(vColour * vFlux * psfCore(vOffset), 1.0);
}
`;

export const BLOB_VERTEX = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aPlace;
layout(location = 1) in float aFlux;
layout(location = 2) in vec3 aColour;
layout(location = 3) in vec4 aShape;
layout(location = 4) in vec4 aDetail;

uniform vec2 uResolution;
uniform float uFluxScale;
uniform float uPsfSigma;

out vec2 vOffset;
out float vFlux;
out vec3 vColour;
out vec4 vShape;
out vec4 vDetail;
out vec2 vCorner;

${QUAD_CORNER}

void main() {
  float index = aShape.w;
  float concentration = pow(2.0 * index - 0.327, index);
  float halfLight = aShape.x * uResolution.y * concentration;
  float psfHalfLight = 1.18 * uPsfSigma;
  float seenHalfLight = sqrt(halfLight * halfLight + psfHalfLight * psfHalfLight);
  float minorHalfLight = halfLight * aShape.y;
  float seenAxisRatio = sqrt(minorHalfLight * minorHalfLight + psfHalfLight * psfHalfLight) / seenHalfLight;
  float scale = seenHalfLight / concentration;
  float extent = scale * pow(9.0, index) + 2.0;
  vec2 centre = aPlace * uResolution.y + 0.5 * uResolution;
  vCorner = quadCorner();
  vOffset = vCorner * extent;
  vFlux = aFlux * uFluxScale;
  vColour = aColour;
  vShape = vec4(scale, seenAxisRatio, aShape.z, index);
  vDetail = vec4(aDetail.x * smoothstep(3.0, 8.0, seenHalfLight), aDetail.yzw);
  gl_Position = toClip(centre + vOffset);
}
`;

export const BLOB_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;

in vec2 vOffset;
in float vFlux;
in vec3 vColour;
in vec4 vShape;
in vec4 vDetail;
in vec2 vCorner;
out vec4 outColour;

uniform float uPsfSigma;

const vec3 BULGE_COLOUR = vec3(1.0, 0.8, 0.58);

${NOISE}

void main() {
  float scale = vShape.x;
  float axisRatio = vShape.y;
  float angle = vShape.z;
  float index = vShape.w;
  float armAmount = vDetail.x;
  float bulgeShare = vDetail.y;
  float twist = vDetail.z;
  float armAngle = vDetail.w;

  vec2 along = vec2(cos(angle), sin(angle));
  vec2 local = vec2(dot(vOffset, along), dot(vOffset, vec2(-along.y, along.x)) / axisRatio);
  float radius = length(local) / scale;
  float gammaTwoN = index < 1.5 ? 1.0 : index < 3.0 ? 6.0 : 5040.0;
  float diskTotal = 6.2831853 * axisRatio * scale * scale * index * gammaTwoN;
  float disk = exp(-pow(radius, 1.0 / index)) / diskTotal;

  float arms = 1.0 + armAmount * cos(2.0 * atan(local.y, local.x) - twist * log(radius + 0.3) + armAngle) * smoothstep(0.3, 1.2, radius);
  float patchiness = smoothstep(2.0, 6.0, scale) * step(index, 1.5);
  arms *= exp(1.1 * patchiness * fbm(local / scale * 0.9 + armAngle * 37.0, 5u, 4));
  float bulgeSigma = max(0.45 * scale, uPsfSigma);
  float bulge = exp(-dot(local, local) / (2.0 * bulgeSigma * bulgeSigma)) / (6.2831853 * axisRatio * bulgeSigma * bulgeSigma);

  vec3 light = vColour * (1.0 - bulgeShare) * disk * max(arms, 0.0) + BULGE_COLOUR * bulgeShare * bulge;
  float fade = 1.0 - smoothstep(0.35, 1.0, length(vCorner));
  outColour = vec4(vFlux * light * fade, 1.0);
}
`;
