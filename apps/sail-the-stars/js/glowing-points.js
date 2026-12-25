import { FARTHEST_SEEN_METRES, NEAREST_SEEN_METRES } from './shaders.js';

export const HIDDEN_BY_GROUND = `
uniform sampler2D uGroundDepth;
uniform float uGroundOn;

bool behindGround() {
  if (uGroundOn < 0.5) return false;
  float ground = texelFetch(uGroundDepth, ivec2(gl_FragCoord.xy), 0).r;
  float depth = log2(max(vSeenZ, ${NEAREST_SEEN_METRES} * 0.5) / ${NEAREST_SEEN_METRES}) / log2(${FARTHEST_SEEN_METRES.toFixed(1)} / ${NEAREST_SEEN_METRES});
  return ground < depth;
}`;

export const GLOWING_POINTS_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vColour;
in float vSeenZ;
out vec4 outColour;
${HIDDEN_BY_GROUND}

void main() {
  vec2 fromMiddle = gl_PointCoord * 2.0 - 1.0;
  float soft = max(0.0, 1.0 - dot(fromMiddle, fromMiddle));
  if (soft <= 0.0 || behindGround()) discard;
  outColour = vec4(vColour * soft * soft, 0.0);
}`;
