export const AGENCY_RULES = {
  sandbox: { name: 'Sandbox', cheats: true, boilOff: false },
  realistic: { name: 'Realistic', cheats: false, boilOff: true },
};

export const DEFAULT_RULES = 'sandbox';

export const rulesNamed = (name) => (Object.hasOwn(AGENCY_RULES, name) ? name : DEFAULT_RULES);
