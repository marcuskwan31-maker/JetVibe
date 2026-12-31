// What the game remembers between visits (in this browser): money, planes, records, settings.
const KEY = 'jetvibe_save_v2';
export const GHOSTS = 'jetvibe_ghosts'; // (the best race runs, see ghost.js)
const FRESH = () => ({
  v: 2, money: 4000, earned: 0, plane: 'f16', owned: ['f16', 'c172'], paint: {}, paints: [], home: 'HLD',
  flights: 0, landings: 0, best: {}, medals: {}, found: [], km: 0, crashes: 0, bestLanding: 0, contracts: 0, topSpeed: 0, seen: {}, day: '',
  settings: { quality: 0, invert: false, volume: 0.8, music: 0.5, voice: true, radio: true, guide: true, assist: true, ghost: true, time: 'day', weather: 'clear', camera: 0, name: '' },
});

export const save = load();
function load() {
  const d = FRESH();
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && typeof s === 'object') Object.assign(d, s, { settings: { ...d.settings, ...(s.settings || {}) } });
    else {
      // settings from the first version of the game
      d.settings.quality = Number(localStorage.getItem('jetvibe_quality')) || 0;
      d.settings.invert = localStorage.getItem('jetvibe_invert') === '1';
      if (localStorage.getItem('jetvibe_muted') === '1') d.settings.volume = 0;
    }
  } catch (e) {}
  return d;
}
let timer = 0;
export function store(now = false) {
  clearTimeout(timer);
  const write = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(save));
    } catch (e) {}
  };
  if (now) write();
  else timer = setTimeout(write, 300);
}
addEventListener('pagehide', () => store(true));

const listeners = [];
export const onMoney = (fn) => listeners.push(fn);
export function earn(n, why = '') {
  n = Math.round(n);
  if (!n) return 0;
  save.money += n;
  if (n > 0) save.earned += n;
  store();
  for (const f of listeners) f(n, why);
  return n;
}
export function spend(n) {
  if (save.money < n) return false;
  save.money -= n;
  store();
  for (const f of listeners) f(-n, '');
  return true;
}

// pilot ranks, by everything you've ever earned
export const RANKS = [
  [0, 'Cadet'], [15000, 'Second Officer'], [60000, 'First Officer'], [160000, 'Senior First Officer'], [350000, 'Captain'],
  [700000, 'Senior Captain'], [1300000, 'Chief Pilot'], [2500000, 'Commander'], [5000000, 'Legend of Halden'],
];
export function rank() {
  let i = 0;
  while (i < RANKS.length - 1 && save.earned >= RANKS[i + 1][0]) i++;
  const next = RANKS[i + 1];
  return { i, name: RANKS[i][1], next: next && next[1], part: next ? (save.earned - RANKS[i][0]) / (next[0] - RANKS[i][0]) : 1, need: next ? next[0] - save.earned : 0 };
}
export function resetSave() {
  const keep = save.settings;
  for (const k in save) delete save[k];
  Object.assign(save, FRESH(), { settings: keep });
  try {
    localStorage.removeItem(GHOSTS);
  } catch (e) {}
  store(true);
}
