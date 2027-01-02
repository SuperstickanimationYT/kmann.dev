const SAVING_APPS = [
  { title: '4D Platformer', keys: /^4d-platformer-/ },
  { title: 'Conlang Studio', keys: /^conlang-studio/, progress: /^conlang-studio$/ },
  { title: 'Fractal Explorer', keys: /^(animations|help|library|movie|palette|plane|saved-fractals)$/, progress: /^(animations|library|saved-fractals)$/ },
  { title: 'GlaBo', keys: /^glabo/, progress: /^glabo$/ },
  { title: 'Logic Circuits', keys: /^logic-circuits:/ },
  { title: 'PangPlanet', keys: /^pangplanet-/, progress: /^pangplanet-(save|world)/ },
  { title: 'Real or Generated?', keys: /^galaxy-real-or-fake-/ },
  { title: 'Robot Workshop', keys: /^robot-workshop:/ },
  { title: 'Rocket Workshop', keys: /^rocket-workshop:/, progress: /^rocket-workshop:v1$/ },
  { title: 'Sail the Stars', keys: /^(sail-the-stars|find-home)-/, progress: /^sail-the-stars-(career$|flight$|rocket-)/ },
  { title: 'Song Studio', keys: /^song-studio$/ },
  { title: 'System Builder', keys: /^system-builder:/ },
  { title: 'WDR Paper Computer', keys: /^wdr-paper-computer:/ },
];

export const appOwning = (key) => SAVING_APPS.find(({ keys }) => keys.test(key))?.title ?? null;

export const holdsProgress = (key) => SAVING_APPS.some(({ keys, progress = keys }) => progress.test(key));

export const NOTICE_DISMISSED_KEY = 'saves-notice-dismissed';
