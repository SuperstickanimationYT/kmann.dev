const SIMULATED_STAR_RADII = 832;
const LARGE_CELL_RADII = 450;
const SMALL_CELL_RADII = 75;
const SHARE_OF_SPACING = 0.75;

const cellsPerRadius = (acrossRadii) => (SHARE_OF_SPACING * SIMULATED_STAR_RADII) / acrossRadii;

export const GIANT_CELLS_FROM_RADIUS = 200;
export const MADE_UP_COLOUR_KELVIN_SHARE = 0.84;

const LARGE = { perRadius: cellsPerRadius(LARGE_CELL_RADII), years: 4 };
const SMALL = { perRadius: cellsPerRadius(SMALL_CELL_RADII), years: 0.6 };
const FASTEST_YEARS_PER_SECOND = 0.4;
const MADE_UP_NEAR_GLOW = 1.35;
const PLAIN_BELOW_PIXELS = 6;
const WHOLE_FROM_PIXELS = 40;

export const GIANT_CELLS = `
uniform float uCellSeed;
uniform float uCellKelvin;
uniform vec3 uCellLook;
uniform ivec2 uCellTurn;
uniform vec2 uCellPhase;

const float LARGE_PER_RADIUS = ${LARGE.perRadius.toFixed(3)};
const float SMALL_PER_RADIUS = ${SMALL.perRadius.toFixed(3)};
const float LARGE_WARP = 0.24;
const float SMALL_WARP = 0.03;
const float LARGE_KELVIN = 0.36;
const float SMALL_KELVIN = 0.22;
const float BILLOW_KELVIN = 0.17;
const float DISPLAY_CONTRAST = 0.45;
const float BILLOWS_PER_RADIUS = 40.0;
const mat3 BILLOW_TURN = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);
const int MOST_BILLOW_OCTAVES = 6;
const float BILLOW_PERSISTENCE = 0.8;
const float BILLOW_MEAN = 0.3;
const vec2 RESOLVED_PIXELS = vec2(1.0, 3.0);
const float LANE_WIDTH = 0.45;
const float CENTRE_REACH = 0.4;
const float SMALL_SHARE_IN_LANES = 0.35;

uint cellKey(vec3 cell, uint salt) {
  uvec3 key = uvec3(ivec3(cell) + 4096);
  return hashUint(key.x * 73856093u ^ key.y * 19349663u ^ key.z * 83492791u ^ salt * 2654435761u);
}

vec3 unitVector(uint key) {
  return vec3(key & 1023u, (key >> 10) & 1023u, (key >> 20) & 1023u) / 1023.0;
}

float risingGas(vec3 point, int turn, float phase, uint salt) {
  vec3 home = floor(point);
  vec3 nearSide = 2.0 * step(0.5, point - home) - 1.0;
  vec3 sides[3] = vec3[3](vec3(0.0), nearSide, -nearSide);
  float nearest = 9.0;
  float second = 9.0;
  float strength = 0.0;
  for (int n = 0; n < 27; n++) {
    vec3 cell = home + vec3(sides[n % 3].x, sides[(n / 3) % 3].y, sides[n / 9].z);
    vec3 gap = max(abs(point - cell - 0.5) - CENTRE_REACH, vec3(0.0));
    float reach = min(second, nearest + LANE_WIDTH);
    if (dot(gap, gap) > reach * reach) continue;
    uint key = cellKey(cell, salt);
    float age = phase + float(key >> 8) / 16777216.0;
    uint life = hashUint(key + uint(turn + int(floor(age)) + 1000000));
    float share = fract(age);
    float grown = 4.0 * share * (1.0 - share);
    float apart = distance(cell + 0.5 + CENTRE_REACH * (2.0 * unitVector(life) - 1.0), point) + 0.7 * (1.0 - grown);
    if (apart < nearest) {
      second = nearest;
      nearest = apart;
      strength = grown * (0.6 + 0.4 * float(life >> 24) / 255.0);
    } else second = min(second, apart);
  }
  float inside = smoothstep(0.0, LANE_WIDTH, second - nearest);
  return inside * strength;
}

vec3 warpedBy(vec3 point, float scale, float amount) {
  vec3 at = point * scale + uCellSeed * 17.0;
  return point + amount * (vec3(smoothNoise(at), smoothNoise(at + 19.3), smoothNoise(at + 41.7)) - 0.5);
}

float resolvedShare(float perRadius, float footprint) {
  return smoothstep(RESOLVED_PIXELS.x, RESOLVED_PIXELS.y, 1.0 / (perRadius * footprint));
}

float billows(vec3 local, float footprint) {
  float total = 0.0;
  float amplitude = 1.0;
  float perRadius = BILLOWS_PER_RADIUS;
  vec3 point = BILLOW_TURN * local * perRadius;
  for (int i = 0; i < MOST_BILLOW_OCTAVES; i++) {
    float resolved = resolvedShare(perRadius, footprint);
    if (resolved <= 0.0) break;
    total += resolved * amplitude * (abs(2.0 * smoothNoise(point) - 1.0) - BILLOW_MEAN);
    point = BILLOW_TURN * point * 2.03 + vec3(7.1, 2.9, 5.3);
    perRadius *= 2.03;
    amplitude *= BILLOW_PERSISTENCE;
  }
  return total;
}

vec3 giantCells(vec3 local, float mu, float footprint) {
  uint salt = uint(uCellSeed * 65535.0);
  vec3 bent = warpedBy(warpedBy(local, 2.3, LARGE_WARP), 6.0, 0.45 * LARGE_WARP);
  float large = risingGas(bent * LARGE_PER_RADIUS, uCellTurn.x, uCellPhase.x, salt);
  float kelvinShare = LARGE_KELVIN * (large - 0.5);
  float resolved = resolvedShare(SMALL_PER_RADIUS, footprint);
  if (resolved > 0.0) {
    vec3 rough = warpedBy(warpedBy(local, 11.0, 2.0 * SMALL_WARP), 27.0, SMALL_WARP);
    float small = risingGas(rough * SMALL_PER_RADIUS, uCellTurn.y, uCellPhase.y, salt + 1u);
    kelvinShare += resolved * (SMALL_SHARE_IN_LANES + large) * (SMALL_KELVIN * (small - 0.45) + BILLOW_KELVIN * billows(local, footprint));
  }
  float quiet = eddingtonKelvin(uCellKelvin, mu);
  vec3 contrast = pow(planckShape(quiet * (1.0 + kelvinShare)) / planckShape(quiet), vec3(DISPLAY_CONTRAST));
  return uCellLook * LINEAR_LIMB_MEAN * limbShare(uCellKelvin, mu) / discMeanOfLimbShare(uCellKelvin) * contrast;
}
`;

const turnAndPhase = (years) => {
  const turn = Math.floor(years);
  return [turn, years - turn];
};

export function createCellClock() {
  let years = null;
  let seenAt = 0;
  return {
    advance(simYears, seconds) {
      const reach = FASTEST_YEARS_PER_SECOND * seconds;
      years = years === null ? simYears : years + Math.min(reach, Math.max(-reach, simYears - seenAt));
      seenAt = simYears;
    },
    uniforms() {
      const layers = [LARGE, SMALL].map((cells) => turnAndPhase(years / cells.years));
      return { turns: layers.map(([turn]) => turn), phases: layers.map(([, phase]) => phase) };
    },
  };
}

export function glowSeenFrom(radiusPixels, plainGlow) {
  const near = Math.min(1, Math.max(0, (radiusPixels - PLAIN_BELOW_PIXELS) / (WHOLE_FROM_PIXELS - PLAIN_BELOW_PIXELS)));
  return plainGlow + (MADE_UP_NEAR_GLOW - plainGlow) * near;
}
