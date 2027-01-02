import { PARTS } from './rocket-stages.js';

export const PART_NAMES = {
  capsule: 'Capsule',
  parachute: 'Parachute',
  heatShield: 'Heat shield',
  tank: 'Fuel tank',
  storableTank: 'Storable fuel tank',
  engine: 'Engine (Merlin)',
  vacuumEngine: 'Vacuum engine (Merlin Vacuum)',
  heavyEngine: 'Heavy engine (F-1)',
  storableEngine: 'Storable engine (AJ10)',
  separator: 'Separator',
  sideSeparator: 'Side separator',
  legs: 'Landing legs',
  nosecone: 'Nose cone',
  fins: 'Fin',
  telescope: 'Telescope (LORRI)',
  solarPanel: 'Solar panel',
  battery: 'Battery',
  rtg: 'RTG (New Horizons)',
  reactionWheel: 'Reaction wheels (3 × HR16)',
  antenna: 'Antenna (MRO)',
};

const TANK_WANTED = { kerolox: 'kerosene and oxygen tank', storable: 'storable fuel tank' };

export const noTankNews = (engines) => [...new Set(engines.map(({ type }) => type))].map((type) => `${PART_NAMES[type]} can't fire: its stage has no ${TANK_WANTED[PARTS[type].propellant]}.`);
