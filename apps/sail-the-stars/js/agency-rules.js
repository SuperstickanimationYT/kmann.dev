const MADE_UP_SANDBOX_WHEEL_STRENGTH = 10000;

export const AGENCY_RULES = {
  sandbox: { name: 'Sandbox', cheats: true, boilOff: false, wheelStrength: MADE_UP_SANDBOX_WHEEL_STRENGTH },
  realistic: { name: 'Realistic', cheats: false, boilOff: true, wheelStrength: 1 },
};

export const DEFAULT_RULES = 'sandbox';

export const rulesNamed = (name) => (Object.hasOwn(AGENCY_RULES, name) ? name : DEFAULT_RULES);
