const MADE_UP_SANDBOX_WHEEL_STRENGTH = 10000;
const MADE_UP_GAME_ENGINE_EFFICIENCY = 1.5;

export const AGENCY_RULES = {
  sandbox: { name: 'Sandbox', cheats: true, goesBack: true, boilOff: false, missions: false, wheelStrength: MADE_UP_SANDBOX_WHEEL_STRENGTH, engineEfficiency: MADE_UP_GAME_ENGINE_EFFICIENCY, news: '' },
  realistic: { name: 'Realistic', cheats: false, goesBack: false, boilOff: true, missions: false, wheelStrength: 1, engineEfficiency: 1, news: 'Realistic: no cheats, engines only as efficient as real ones, and liquid oxygen boils off once you leave the pad.' },
  career: { name: 'Career', cheats: false, goesBack: false, boilOff: false, missions: true, wheelStrength: 1, engineEfficiency: MADE_UP_GAME_ENGINE_EFFICIENCY, news: 'Career: no cheats. Missions earn money. Launches from this pad and new parts cost it. See the Missions button.' },
};

export const DEFAULT_RULES = 'sandbox';

export const rulesNamed = (name) => (Object.hasOwn(AGENCY_RULES, name) ? name : DEFAULT_RULES);
