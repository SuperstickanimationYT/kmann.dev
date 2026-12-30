import { NOISE } from './noise.js';

export const GAS_ANGLES = 1536;
export const GAS_RINGS = 768;
const INNERMOST_KPC = 0.7;

export const GAS_GRID = `
const vec2 GAS_CELLS = vec2(${GAS_ANGLES}.0, ${GAS_RINGS}.0);
const float CELL_ANGLE = 6.2831853 / ${GAS_ANGLES}.0;
const float INNERMOST = ${INNERMOST_KPC};
`;

export const GAS_LOOKUP = `
${GAS_GRID}
vec2 gasPlaceAt(vec2 p) {
  float ring = log(max(length(p), INNERMOST) / INNERMOST) / CELL_ANGLE;
  return vec2(-atan(p.y, p.x) / 6.2831853, ring / GAS_CELLS.y);
}
`;

const SHARED = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;

out vec4 outState;

uniform sampler2D uState;
uniform uint uSeed;
uniform float uStep;
uniform float uArms;
uniform float uPitch;
uniform float uArmStart;
uniform float uArmForce;
uniform float uBarForce;
uniform float uBarLength;
uniform float uSelfGravity;
uniform float uBirthRate;

const float MEGAYEARS_PER_STEP = 1.0;
const float ROTATION_SPEED = 0.225;
const float PATTERN_SPEED = 0.018;
const float SOUND_SPEED = 0.008;
const float BLAST_SPEED = 0.02;
const float EPICYCLES = 1.4142136;

${GAS_GRID}
${NOISE}

float radiusAt(float ring) {
  return INNERMOST * exp(ring * CELL_ANGLE);
}

float angularSpeed(float radius) {
  return ROTATION_SPEED * (1.0 - exp(-radius / 0.9)) / radius;
}

float meanSurface(float radius) {
  return 1.15 * exp(-radius / 16.0) * smoothstep(0.5, 2.5, radius) * (1.0 - 0.75 * smoothstep(10.0, 15.0, radius));
}

vec4 stateAt(vec2 cell) {
  return texture(uState, vec2(cell.x, clamp(cell.y, 0.5, GAS_CELLS.y - 0.5)) / GAS_CELLS);
}
`;

export const GAS_START = `${SHARED}
void main() {
  float radius = radiusAt(gl_FragCoord.y);
  float angle = gl_FragCoord.x * CELL_ANGLE;
  vec2 p = radius * vec2(cos(angle), sin(angle));
  outState = vec4(1.5 * smoothstep(0.7, 4.0, radius) * fbm(p * 0.9, uSeed + 5u, 8), 0.012 * fbm(p * 0.6, uSeed + 6u, 5), 0.012 * fbm(p * 0.6, uSeed + 7u, 5), 0.0);
}
`;

export const GAS_PULL = `${SHARED}
float armPhase(float radius, float angle) {
  float wander = 0.8 * fbm(vec2(cos(angle), -sin(angle)) * radius * 0.12, uSeed + 31u, 3);
  return uArms * (angle + log(radius / uArmStart) / tan(uPitch)) + wander;
}

vec2 armPull(float radius, float angle) {
  float reach = smoothstep(1.0, 2.5, radius) * (1.0 - smoothstep(11.0, 15.0, radius)) * smoothstep(0.7 * uBarLength, 1.1 * uBarLength + 0.01, radius);
  float strength = uArmForce * ROTATION_SPEED * ROTATION_SPEED / radius * reach;
  return -sin(armPhase(radius, angle)) * strength * normalize(vec2(1.0 / tan(uPitch), 1.0));
}

vec2 barPull(float radius, float angle) {
  if (uBarLength <= 0.0) return vec2(0.0);
  float along = radius / uBarLength;
  float strength = uBarForce * ROTATION_SPEED * ROTATION_SPEED / radius * along * along * exp(1.0 - along * along);
  return strength * vec2(cos(2.0 * angle), -sin(2.0 * angle));
}

void main() {
  float radius = radiusAt(gl_FragCoord.y);
  float angle = gl_FragCoord.x * CELL_ANGLE;
  outState = vec4(armPull(radius, angle) + barPull(radius, angle), 0.0, 0.0);
}
`;

export const GAS_PUSH = `${SHARED}
uniform sampler2D uPull;

float smoothedSurface(vec2 cell, float level) {
  return min(exp(textureLod(uState, cell / GAS_CELLS, level).r), 12.0);
}

vec2 gasPull(vec2 cell, float cellSize, float surface) {
  vec2 pull = vec2(0.0);
  for (float level = 1.0; level < 6.5; level++) {
    float gap = exp2(level);
    float outward = smoothedSurface(cell + vec2(0.0, gap), level) - smoothedSurface(cell - vec2(0.0, gap), level);
    float around = smoothedSurface(cell + vec2(gap, 0.0), level) - smoothedSurface(cell - vec2(gap, 0.0), level);
    pull += 0.5 * vec2(outward, around);
  }
  float calmCentre = smoothstep(1.0, 4.5, radiusAt(cell.y));
  return uSelfGravity * surface * calmCentre * pull;
}

void main() {
  const float dt = MEGAYEARS_PER_STEP;
  vec2 cell = gl_FragCoord.xy;
  float radius = radiusAt(cell.y);
  float cellSize = radius * CELL_ANGLE;
  vec4 state = stateAt(cell);
  vec4 east = stateAt(cell + vec2(1.0, 0.0));
  vec4 west = stateAt(cell - vec2(1.0, 0.0));
  vec4 outer = stateAt(cell + vec2(0.0, 1.0));
  vec4 inner = stateAt(cell - vec2(0.0, 1.0));

  float squeeze = max(-((outer.y - inner.y) + (east.z - west.z)) * 0.5 - state.y * CELL_ANGLE, 0.0);
  vec2 spreading = outer.yz + inner.yz + east.yz + west.yz - 4.0 * state.yz;
  vec2 velocity = state.yz + (0.02 + min(1.2 * dt * squeeze / cellSize, 0.2)) * spreading;

  float stiffness = min(SOUND_SPEED * SOUND_SPEED, 0.45 * cellSize * cellSize / (dt * dt));
  vec2 push = -stiffness * vec2(outer.r - inner.r, east.r - west.r) / (2.0 * cellSize);
  push += texelFetch(uPull, ivec2(cell), 0).rg + gasPull(cell, cellSize, meanSurface(radius));

  float swing = EPICYCLES * angularSpeed(radius) * dt;
  velocity += 0.5 * dt * push;
  velocity = vec2(velocity.x * cos(swing) + velocity.y * EPICYCLES * sin(swing), velocity.y * cos(swing) - velocity.x * sin(swing) / EPICYCLES);
  velocity += 0.5 * dt * push;

  outState = vec4(state.r, velocity, state.a);
}
`;

export const GAS_SETTLE = `${SHARED}
uniform sampler2D uUnpushed;

const int NEIGHBOURS = 1;

struct Blasts {
  vec2 kick;
  float cleared;
  float starsBorn;
};

Blasts blastsNear(vec2 cell, float spacing, float smallestKpc, float rarity, uint salt) {
  Blasts blasts = Blasts(vec2(0.0), 0.0, 0.0);
  vec2 home = floor(cell / spacing);
  for (int j = -NEIGHBOURS; j <= NEIGHBOURS; j++) {
    for (int i = -NEIGHBOURS; i <= NEIGHBOURS; i++) {
      vec2 block = home + vec2(i, j);
      ivec2 key = ivec2(mod(block.x + GAS_CELLS.x / spacing, GAS_CELLS.x / spacing), block.y);
      vec2 centre = (block + vec2(hashCell1(key, salt), hashCell1(key, salt + 1u))) * spacing;
      if (centre.y < 4.0 || centre.y > GAS_CELLS.y - 4.0) continue;
      vec2 offset = cell - centre;
      float separation = length(offset);
      if (separation > spacing) continue;
      float radius = radiusAt(centre.y);
      float surface = exp(textureLod(uUnpushed, centre / GAS_CELLS, 0.6).r) * meanSurface(radius);
      float chance = uBirthRate * rarity * pow(max(1.6 * surface - 0.9, 0.0), 1.4) * smoothstep(1.2, 4.0, radius) * MEGAYEARS_PER_STEP;
      if (hashCell1(key, salt + 2u) > chance) continue;
      float energy = hashCell1(key, salt + 3u);
      float raggedness = exp(1.7 * fbm(cell * 0.06, salt, 5));
      float size = min(smallestKpc * exp(1.2 * energy) * raggedness / (radius * CELL_ANGLE), 0.9 * spacing);
      float reach = separation / size;
      blasts.kick += BLAST_SPEED * (0.6 + 0.8 * energy) * reach * exp(0.5 - 0.5 * reach * reach) * offset.yx / max(separation, 0.5);
      blasts.cleared += exp(-0.5 * reach * reach);
      blasts.starsBorn += exp(-reach * reach / 0.12);
    }
  }
  return blasts;
}

void main() {
  const float dt = MEGAYEARS_PER_STEP;
  vec2 cell = gl_FragCoord.xy;
  float radius = radiusAt(cell.y);
  float cellSize = radius * CELL_ANGLE;
  vec4 state = stateAt(cell);

  float outflow = (stateAt(cell + vec2(0.0, 1.0)).y - stateAt(cell - vec2(0.0, 1.0)).y + stateAt(cell + vec2(1.0, 0.0)).z - stateAt(cell - vec2(1.0, 0.0)).z) / (2.0 * cellSize) + state.y / radius;
  float surroundings = textureLod(uUnpushed, cell / GAS_CELLS, 6.6).r;

  uint salt = uSeed + uint(uStep) * 37u;
  Blasts small = blastsNear(cell, 24.0, 0.05, 1.0, salt);
  Blasts large = blastsNear(cell, 48.0, 0.12, 0.2, salt + 7001u);

  float surface = state.r * (1.0 - 0.004 * dt) - dt * (outflow + 0.02 * surroundings) - 0.9 * (small.cleared + large.cleared);
  vec2 velocity = (state.yz + small.kick + large.kick) * exp(-dt / 160.0);
  float rims = smoothstep(0.0, 18.0, cell.y) * (1.0 - smoothstep(GAS_CELLS.y - 18.0, GAS_CELLS.y, cell.y));
  float youngStars = state.a * exp(-dt / 14.0) + 2.2 * (small.starsBorn + large.starsBorn);

  outState = vec4(clamp(surface, -5.0, 3.6), clamp(velocity, -0.09, 0.09) * rims, min(youngStars, 30.0));
}
`;

export const GAS_MOVE = `${SHARED}
vec4 sharpStateAt(vec2 cell) {
  vec2 base = floor(cell - 0.5) + 0.5;
  vec2 f = cell - base;
  vec2 before = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 near = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 far = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 after = f * f * (-0.5 + 0.5 * f);
  vec2 middle = near + far;
  vec2 low = base - 1.0;
  vec2 mid = base + far / middle;
  vec2 high = base + 2.0;
  vec4 total = stateAt(mid) * middle.x * middle.y
    + stateAt(vec2(low.x, mid.y)) * before.x * middle.y
    + stateAt(vec2(high.x, mid.y)) * after.x * middle.y
    + stateAt(vec2(mid.x, low.y)) * middle.x * before.y
    + stateAt(vec2(mid.x, high.y)) * middle.x * after.y;
  return total / (middle.x * middle.y + (before.x + after.x) * middle.y + middle.x * (before.y + after.y));
}

vec2 cellsMoved(vec2 cell, vec2 velocity) {
  float radius = radiusAt(cell.y);
  float turning = (angularSpeed(radius) - PATTERN_SPEED) / CELL_ANGLE;
  return MEGAYEARS_PER_STEP * (vec2(turning, 0.0) + velocity.yx / (radius * CELL_ANGLE));
}

void main() {
  const float STARS_FOLLOW_GAS = 0.15;
  vec2 cell = gl_FragCoord.xy;
  vec2 velocity = stateAt(cell).yz;
  vec2 halfway = cell - 0.5 * cellsMoved(cell, velocity);
  vec3 gas = sharpStateAt(cell - cellsMoved(halfway, stateAt(halfway).yz)).rgb;
  float youngStars = sharpStateAt(cell - cellsMoved(cell, STARS_FOLLOW_GAS * velocity)).a;
  outState = vec4(gas, max(youngStars, 0.0));
}
`;
