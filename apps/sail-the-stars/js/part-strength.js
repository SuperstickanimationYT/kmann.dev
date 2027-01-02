const MADE_UP_TOLERATES_M_S = {
  capsule: 10,
  parachute: 5,
  heatShield: 10,
  tank: 3,
  storableTank: 3,
  engine: 3,
  vacuumEngine: 3,
  heavyEngine: 3,
  storableEngine: 3,
  separator: 3,
  sideSeparator: 3,
  legs: 8,
  nosecone: 3,
  fins: 3,
  telescope: 2,
  solarPanel: 2,
  battery: 5,
  rtg: 10,
  reactionWheel: 5,
  antenna: 2,
};
const ALUMINIUM_MELTS_K = 933;
const INCONEL_718_MELTS_K = 1533;
const TITANIUM_MELTS_K = 1941;
const CARBON_SUBLIMES_K = 3900;
const MELTS_K = { engine: INCONEL_718_MELTS_K, vacuumEngine: INCONEL_718_MELTS_K, heavyEngine: INCONEL_718_MELTS_K, storableEngine: INCONEL_718_MELTS_K, fins: TITANIUM_MELTS_K, rtg: CARBON_SUBLIMES_K };
const MADE_UP_CRUSHING_TAKES_J_PER_KG = 10000;

export const toleratesMS = (type) => MADE_UP_TOLERATES_M_S[type];
export const meltsK = (type) => MELTS_K[type] ?? ALUMINIUM_MELTS_K;

export const speedLeftMS = (hitMS, cushionJPerKg) => Math.sqrt(Math.max(0, hitMS ** 2 - 2 * cushionJPerKg));

export function slowedByCrushing({ hitMS, cushionJPerKg, crushedKg, leftKg }) {
  const takenJPerKg = cushionJPerKg + (MADE_UP_CRUSHING_TAKES_J_PER_KG * crushedKg) / leftKg;
  return { hitMS: speedLeftMS(hitMS, takenJPerKg), cushionJPerKg: Math.max(0, takenJPerKg - hitMS ** 2 / 2) };
}
