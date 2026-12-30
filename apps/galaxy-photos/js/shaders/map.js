import { GAS_LOOKUP } from './gas-disc.js';
import { NOISE } from './noise.js';

export const FULLSCREEN_VERTEX = `#version 300 es
out vec2 vUv;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = corner;
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const MAP_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;

in vec2 vUv;
layout(location = 0) out vec4 outDisk;
layout(location = 1) out vec4 outDetail;

uniform float uRmax;
uniform uint uSeed;
uniform float uArms;
uniform float uPitch;
uniform float uArmContrast;
uniform float uFlocculence;
uniform float uBarLength;
uniform float uDiskScale;
uniform float uYoung;
uniform float uGas;
uniform float uDust;
uniform float uDisorder;
uniform float uArmStart;
uniform sampler2D uGasDisc;

${NOISE}

${GAS_LOOKUP}
mat2 turn(float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return mat2(c, s, -s, c);
}

float armProfile(float phase, float centre, float sharpness) {
  return pow(0.5 + 0.5 * cos(phase - centre), sharpness);
}

const int CLOUD_OCTAVES = 8;

struct Clouds {
  float density;
  float web;
};

Clouds cloudsAt(vec2 p, uint seed) {
  float logRadius = log(max(length(p), 0.3) / uDiskScale);
  float largestShear = min(0.85 / tan(uPitch), 3.2) * (1.0 - 0.45 * uDisorder);
  vec2 warped = p + 0.5 * vec2(fbm(p * 0.8, seed + 3u, 6), fbm(p * 0.8, seed + 5u, 6));
  float frequency = 0.339;
  float amplitude = 0.56;
  float webGate = 1.0;
  Clouds clouds = Clouds(0.0, 0.0);
  for (int octave = 0; octave < CLOUD_OCTAVES; octave++) {
    float shear = mix(largestShear, -0.0855, min(float(octave) / 4.0, 1.0));
    vec2 sheared = turn(-shear * logRadius) * warped * frequency + float(octave) * 7.3;
    float noise = gradientNoise(sheared, seed + uint(octave) * 101u);
    clouds.density += amplitude * noise;
    if (octave > 0) {
      float thinness = mix(9.0, 2.6, min(float(octave) / 5.0, 1.0));
      float thread = pow(max(1.0 - thinness * abs(noise), 0.0), 2.0);
      clouds.web += amplitude * thread * webGate;
      webGate = mix(0.55, 1.0, thread);
    }
    frequency *= 1.92;
    amplitude *= 0.786;
  }
  return clouds;
}

float barLanes(vec2 p) {
  if (uBarLength <= 0.0) return 0.0;
  vec2 along = p / uBarLength;
  float reach = abs(along.x);
  float leadingEdge = -sign(along.x) * (0.1 + 0.3 * pow(reach, 1.2));
  float offset = along.y - leadingEdge + 0.2 * fbm(p * 0.8, uSeed + 85u, 5);
  float width = 0.05 + 0.05 * reach;
  float envelope = exp(-offset * offset / (2.0 * width * width));
  vec2 laneFrame = vec2(along.x * 2.2, offset * 9.0);
  float threads = pow(ridged(laneFrame + 0.6 * vec2(fbm(p * 1.7, uSeed + 86u, 4)), uSeed + 87u, 5), 3.0);
  float patchiness = smoothstep(-0.4, 0.3, fbm(p * 1.3, uSeed + 88u, 3));
  return envelope * threads * patchiness * smoothstep(0.02, 0.25, reach) * (1.0 - smoothstep(0.7, 1.2, reach));
}

vec2 disturbed(vec2 place) {
  float radius = length(place);
  float heavySide = 6.2831853 * hashCell1(ivec2(3, 7), uSeed);
  float lopsidedness = 0.4 * uDisorder * smoothstep(0.4 * uDiskScale, 3.0 * uDiskScale, radius);
  float stretch = 1.0 + lopsidedness * dot(place / max(radius, 1e-3), vec2(cos(heavySide), sin(heavySide)));
  vec2 bend = vec2(fbm(place * 0.17, uSeed + 91u, 3), fbm(place * 0.17, uSeed + 92u, 3));
  return place * stretch + 0.57 * uDisorder * smoothstep(0.3 * uDiskScale, 2.0 * uDiskScale, radius) * bend;
}

void main() {
  vec2 place = (vUv * 2.0 - 1.0) * uRmax;
  vec2 p = disturbed(place);
  float r = max(length(p), 1e-3);
  float theta = atan(p.y, p.x);
  vec2 gasPlace = gasPlaceAt(p);
  float centralBlur = 3.0 * (1.0 - smoothstep(1.2, 5.5, r));
  vec4 gasNearby = textureLod(uGasDisc, gasPlace, 2.1);
  float starbirth = 1.0 - exp(-4.0 * max(gasNearby.a, 0.0));
  float gasPiled = smoothstep(0.7, 2.2, exp(gasNearby.r));

  float logRadius = log(max(r, 0.15) / uArmStart);
  float pitchDrift = 0.4 * fbm(vec2(logRadius * 1.2, 3.1), uSeed + 17u, 3);
  float winding = logRadius / tan(uPitch) + pitchDrift;
  vec2 unwound = turn(-winding) * p;

  vec2 warpedP = p + 1.2 * vec2(fbm(p * 0.09, uSeed + 11u, 3), fbm(p * 0.09, uSeed + 12u, 3));
  float armWobble = 0.55 * fbm(warpedP * 0.07, uSeed + 13u, 3) * (0.4 + uFlocculence) + 0.4 * fbm(warpedP * 0.17, uSeed + 18u, 3) + 0.2 * fbm(warpedP * 0.35, uSeed + 14u, 3) * (0.5 + uFlocculence);
  float phase = uArms * (theta - log(max(r, 0.15) / uArmStart) / tan(uPitch)) + 0.8 * fbm(p * 0.12, uSeed + 31u, 3);
  float armStrength = smoothstep(-0.45, 0.3, fbm(unwound * 0.16, uSeed + 21u, 4));
  float sharpness = mix(1.2, 5.0, uArmContrast);
  float branchPhase = uArms * (theta - winding * 1.3 + armWobble) + 1.7;
  float branchStrength = smoothstep(0.1, 0.5, fbm(unwound * 0.2, uSeed + 23u, 3)) * 0.6;

  float grandDesign = 1.0 - 0.8 * uFlocculence;
  float starArm = grandDesign * max(armProfile(phase, -0.4, sharpness) * armStrength, armProfile(branchPhase, -0.4, sharpness) * branchStrength);

  Clouds clouds = cloudsAt(p, uSeed + 200u);
  float downstream = 0.16 / max(r / uDiskScale, 0.4);
  Clouds birthClouds = cloudsAt(turn(downstream) * p, uSeed + 200u);

  float outerEdge = (1.0 - smoothstep(uRmax * 0.62, uRmax * 0.95, r)) * (1.0 - smoothstep(uRmax * 0.6, uRmax * 0.97, length(place)));
  float pastCentre = smoothstep(uArmStart * 0.35, uArmStart * 1.4, r);

  float oldModulation = 1.0 + 1.01 * uArmContrast * (armProfile(phase, -0.1, 1.5) - 0.45) * grandDesign * pastCentre;
  float restless = min(1.0, 2.0 * uYoung);
  float mottling = exp(0.145 * restless * fbm(place * 0.75, uSeed + 97u, 7));
  float oldDisk = 1.1 * mottling * exp(-r / (0.659 * uDiskScale)) * oldModulation * outerEdge;

  float birthNeeded = 0.12 - 0.1 * uFlocculence;
  float birth = starbirth + 0.3 * gasPiled + 0.5 * birthClouds.density + 0.25 * birthClouds.web + 0.5 * uArmContrast * (starArm - 0.35 * grandDesign) + 0.6 * uDisorder * fbm(p * 0.3, uSeed + 95u, 4) - birthNeeded;
  vec2 raggedP = p + 0.12 * vec2(fbm(p * 4.0, uSeed + 63u, 4), fbm(p * 4.0, uSeed + 65u, 4));
  float patches = pow(smoothstep(-0.15, 0.95, birth), 1.4);
  float associations = clumps(p, 0.24, 0.45, 2.5, uSeed + 51u) + 2.2 * clumps(raggedP, 0.8, 0.3, 5.0, uSeed + 55u) + 9.0 * clumps(raggedP, 1.5, 0.13, 12.0, uSeed + 56u);
  float diffuseYoung = 0.028 * exp(1.6 * birthClouds.density + 2.0 * fbm(place * 1.1, uSeed + 99u, 6)) * (0.5 + starArm);
  float youngProfile = uYoung * exp(-r / (uDiskScale * 1.33)) * pastCentre * outerEdge;
  float young = youngProfile * (1.6 * diffuseYoung + 0.95 * patches * (0.25 + 0.6 * associations));

  float nurseries = 1.6 * clumps(raggedP, 0.5, 0.16, 11.0, uSeed + 53u) + 1.2 * clumps(raggedP, 0.2, 0.17, 10.0, uSeed + 57u) + 0.8 * clumps(p, 0.08, 0.26, 9.0, uSeed + 59u);
  float glow = 0.03 * smoothstep(0.2, 0.9, birth);
  float gas = uGas * exp(-r / (uDiskScale * 1.9)) * pastCentre * outerEdge * smoothstep(0.05, 0.6, birth) * (0.4 + 0.9 * gasPiled) * (nurseries + glow) * 2.6;

  float clusters = uYoung * clumps(p, 0.09, 0.22, 7.0, uSeed + 61u) * smoothstep(0.02, 0.5, patches) * pastCentre * outerEdge * exp(-r / (uDiskScale * 1.6));

  float laneShare = 0.25 + 1.1 * smoothstep(0.9, 1.9, exp(textureLod(uGasDisc, gasPlace, 4.1).r));
  vec2 torn = p + 0.45 * vec2(fbm(p * 1.6, uSeed + 101u, 7), fbm(p * 1.6, uSeed + 102u, 7));
  float tornSurface = exp(textureLod(uGasDisc, gasPlaceAt(torn), max(centralBlur, 0.4)).r);
  float dustFlow = 0.6 * tornSurface * laneShare * exp(0.7 * clouds.density);
  float dustWeb = 0.25 + 1.3 * clouds.web;
  float dustProfile = exp(-r / (uDiskScale * 1.34)) * outerEdge * mix(0.3, 1.0, pastCentre) * (0.1 + 0.9 * smoothstep(0.7, 2.4, r));
  float insideBar = uBarLength > 0.0 ? exp(-pow(length(p / vec2(uBarLength, 0.55 * uBarLength)), 4.0)) : 0.0;
  float dustColumn = dustProfile * dustFlow * dustWeb * (1.0 - 0.8 * insideBar) + 1.1 * barLanes(p);
  float fineTexture = exp(1.5 * fbm(torn * 3.1, uSeed + 103u, 7));
  float dust = uDust * dustColumn / (1.0 + 1.6 * dustColumn) * fineTexture;

  float extraplanarDust = pow(ridged(warpedP * 0.9, uSeed + 81u, 4), 3.0) * smoothstep(-0.2, 0.3, fbm(p * 0.6, uSeed + 83u, 3));

  outDisk = vec4(oldDisk, young, gas, dust);
  outDetail = vec4(clusters, extraplanarDust, 0.0, 0.0);
}
`;
