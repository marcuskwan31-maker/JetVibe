// The logbook: badges for what you've done, and a new challenge every day (the same for everyone).
import { AIRPORTS, LANDMARKS, PADS, DOCKS } from './worlddata.js';
import { FLEET, byId } from './fleet.js';
import { save, store } from './save.js';
import { BALLOONS } from './balloons.js';
import { RACES, LANDINGS, STRIKES, FIRES, DROPS, SHOWS, airport, canUse, LandingTest } from './missions.js';
import { SITES } from './fires.js';
import { ZONES } from './drops.js';
import { TIMES } from './atmosphere.js';
import { SPECIALS, SPECIAL_KINDS } from './specials.js';
import { CHAPTERS } from './career.js';
import { PODS } from './life.js';

// ---------- badges ----------
export const places = () => save.found.filter((f) => !f.startsWith('ap-')).length;
export const airports = () => AIRPORTS.filter((a) => save.found.includes('ap-' + a.id)).length;
export const MEDALS_ALL = RACES.length + LANDINGS.length + STRIKES.length + FIRES.length + DROPS.length + SHOWS.length + SPECIALS.length;
const KNOWN = new Set([...RACES.map((d) => 'race-' + d.id), ...LANDINGS.map((d) => 'land-' + d.id), ...STRIKES.map((d) => 'strike-' + d.id), ...FIRES.map((d) => 'fire-' + d.id), ...DROPS.map((d) => 'drop-' + d.id), ...SHOWS.map((d) => 'show-' + d.id), ...SPECIALS.map((d) => 'spec-' + d.id)]);
// how many medals (best: only this kind; 0 is gold)
export const medals = (best) => Object.entries(save.medals).filter(([k, v]) => KNOWN.has(k) && (best === undefined || v === best)).length;
export const balloons = () => (save.balloons || []).filter((i) => i < BALLOONS.length).length;
const trick = (name) => (save.tricks || {})[name] || 0;
// [id, name, what to do, prize, how far you are, how far you have to get]
export const BADGES = [
  ['wheels', 'Wheels Down', 'Land a plane', 1000, () => save.landings, 1],
  ['regular', 'Regular', 'Land 25 times', 3000, () => save.landings, 25],
  ['captain', 'Old Hand', 'Land 100 times', 10000, () => save.landings, 100],
  ['feather', 'Feather Touch', 'Get 95 points for a landing', 5000, () => save.bestLanding, 95],
  ['school', 'Flying School', 'Finish the first part of the career', 3000, () => save.career || 0, 4],
  ['career', 'A Life in the Air', 'Finish the whole career', 50000, () => save.career || 0, CHAPTERS.length],
  ['courier', 'Courier', 'Finish 5 contracts', 3000, () => save.contracts, 5],
  ['hauler', 'On Schedule', 'Finish 25 contracts', 12000, () => save.contracts, 25],
  ['scout', 'Scout', 'Find 4 landmarks', 3000, places, 4],
  ['mapmaker', 'Map Maker', 'Find every landmark', 10000, places, LANDMARKS.length],
  ['hopper', 'Island Hopper', 'Land at 6 airports', 4000, airports, 6],
  ['everywhere', 'Every Runway', 'Land at every airport', 20000, airports, AIRPORTS.length],
  ['medal', 'On the Podium', 'Win a medal', 1000, () => medals(), 1],
  ['ten', 'Trophy Shelf', 'Win 10 medals', 8000, () => medals(), 10],
  ['gold', 'Golden Wings', 'Win 10 gold medals', 20000, () => medals(0), 10],
  ['bridge', 'Mind the Gap', 'Fly under the red bridge', 2000, () => trick('Under the bridge'), 1],
  ['roll', 'Corkscrew', 'Do 25 barrel rolls', 3000, () => trick('Barrel roll'), 25],
  ['loop', 'Head over Heels', 'Fly 10 loops', 3000, () => trick('Loop'), 10],
  ['target', 'Good Eye', 'Hit 25 practice targets', 4000, () => save.hits || 0, 25],
  ['fire', 'Fire Crew', 'Put out a whole forest fire', 3000, () => save.saved || 0, 1],
  ['forest', 'Forest Guardian', 'Put out 10 forest fires', 15000, () => save.saved || 0, 10],
  ['crate', 'Special Delivery', 'Drop 10 crates where they are needed', 4000, () => save.drops || 0, 10],
  ['bulls', 'X Marks the Spot', 'Drop a crate within 8 m of the middle', 4000, () => save.bulls || 0, 1],
  ['shepherd', 'Follow Me', 'Lead a lost plane home', 4000, () => save.led || 0, 1],
  ['fuel', 'Fill Her Up', 'Fill your tanks behind a tanker in the air', 5000, () => save.fueled || 0, 1],
  ['photo', 'Say Cheese', 'Take 10 pictures on photo flights', 4000, () => save.photos || 0, 10],
  ['raft', 'Lifesaver', 'Find a life raft and drop help', 5000, () => save.rescued || 0, 1],
  ['favour', 'Good Neighbour', 'Do 5 favours that people ask for on the radio', 5000, () => save.favours || 0, 5],
  ['soar', 'Like an Eagle', 'Climb 600 meters in a glider after the winch lets go', 6000, () => Math.round(save.soared || 0), 600],
  ['sparks', 'Best Seat in Town', 'Fly past the fireworks over Seabright bay at night', 4000, () => Math.min(3, save.sparks || 0), 3],
  ['rocket', 'Rocket Chaser', 'Fly right beside a rocket while it goes up or comes down', 8000, () => save.rockets || 0, 1],
  ['return', 'Front Row Seat', 'Watch a rocket stage land at Red Mesa from close by', 4000, () => save.returns || 0, 1],
  ['duel', 'Bragging Rights', 'Win a race against a friend', 5000, () => save.duels || 0, 1],
  ['pad', 'Rooftop', 'Land on a helipad', 3000, () => (save.pads || []).length, 1],
  ['pads', 'Pinpoint', 'Land on every helipad', 15000, () => (save.pads || []).length, PADS.length],
  ['splash', 'Wet Feet', 'Land on the sea in the Beaver', 3000, () => save.splashes || 0, 1],
  ['docks', 'The Mail Must Get Through', 'Tie up at every dock', 15000, () => (save.docks || []).length, DOCKS.length],
  ['sling', 'Heavy Lifter', 'Set down 4 loads that hang on a rope', 7000, () => save.slung || 0, 4],
  ['winch', 'Lifeline', 'Winch 5 people up into the helicopter', 6000, () => save.winched || 0, 5],
  ['whale', 'There She Blows', 'Find a family of whales', 2000, () => (save.pods || []).length, 1],
  ['whales', 'Friend of the Whales', 'Find every family of whales', 15000, () => (save.pods || []).length, PODS.length],
  ['weather', 'Weather Watcher', 'Bring back 10 lost weather balloons', 4000, balloons, 10],
  ['sky', 'Clear Skies', 'Bring back every weather balloon', 40000, balloons, BALLOONS.length],
  ['show', 'Crowd Pleaser', 'Win a medal in every airshow', 12000, () => SHOWS.filter((d) => save.medals['show-' + d.id] !== undefined).length, SHOWS.length],
  ['glider', 'Look, No Engine', 'Land without an engine and win a medal', 5000, () => +['stick', 'silent', 'orbit'].some((id) => save.medals['land-' + id] !== undefined), 1],
  ['shadow', 'Like a Shadow', 'Win a medal in both Follow the Leader flights', 8000, () => ['leader', 'canyon'].filter((id) => save.medals['spec-' + id] !== undefined).length, 2],
  ['orbit', 'Back from Space', 'Land the space shuttle Buran and win a medal', 12000, () => +(save.medals['land-orbit'] !== undefined), 1],
  ['hook', 'Tailhook', 'Land on the aircraft carrier', 5000, () => save.traps || 0, 1],
  ['deck', 'Deck Boss', 'Land on the aircraft carrier 20 times', 15000, () => save.traps || 0, 20],
  ['storm', 'Storm Pilot', 'Finish a contract or a landing challenge in a thunderstorm', 6000, () => save.storms || 0, 1],
  ['struck', 'Lightning Rod', 'Get struck by lightning', 3000, () => save.struck || 0, 1],
  ['mach', 'Sound Barrier', 'Reach 662 knots', 3000, () => Math.floor(save.topSpeed), 662],
  ['mach2', 'Faster than a Bullet', 'Reach 1,700 knots', 15000, () => Math.floor(save.topSpeed), 1700],
  ['far', 'Long Way Round', 'Fly 1,000 km', 4000, () => Math.floor(save.km), 1000],
  ['fleet', 'Collector', 'Own 5 planes', 8000, () => save.owned.length, 5],
  ['all', 'The Whole Hangar', 'Own every plane', 50000, () => save.owned.filter((id) => byId[id]).length, FLEET.length],
  ['three', 'Every Day', 'Win the daily challenge 3 days in a row', 6000, () => save.streakBest || 0, 3],
  ['week', 'Perfect Week', 'Win the daily challenge 7 days in a row', 25000, () => save.streakBest || 0, 7],
].map(([id, name, about, pay, now, goal]) => ({ id, name, about, pay, now, goal }));
export const hasBadge = (b) => !!(save.badges || {})[b.id];
export const badgeCount = () => BADGES.filter(hasBadge).length;
// the badges you've just earned (each only once); the caller pays for them
export function newBadges() {
  const list = BADGES.filter((b) => !hasBadge(b) && b.now() >= b.goal);
  if (list.length) {
    save.badges = { ...(save.badges || {}) };
    for (const b of list) save.badges[b.id] = today();
    store();
  }
  return list;
}

// ---------- the challenge of the day ----------
const pad = (n) => String(n).padStart(2, '0');
export const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const number = (day) => Math.round(Date.parse(day + 'T00:00:00Z') / 864e5); // (days are counted, so tomorrow is always one more)
function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const RACERS = { pylon: ['p51', 'spitfire', 'extra', 'stearman'], fleet: ['p51', 'f18', 'mig29', 'f35', 'f14'], glacier: ['mig29', 'p51', 'f16'], keys: ['c172', 'beaver', 'spitfire', 'extra', 'f16', 'cl415'], fjord: ['spitfire', 'f16', 'f22', 'mig29'], west: ['spitfire', 'f16', 'p51'], city: ['c172', 'spitfire', 'extra', 'stearman'], canyon: ['spitfire', 'a10', 'f16'], ember: ['spitfire', 'f16', 'f18'], peak: ['spitfire', 'f16', 'f22'], grand: ['f22', 'concorde', 'sr71'] };
const FROM = { f14: 5, v22: 4, dc3: 4.2, p51: 3.8, mig29: 5.4, g650: 6, c172: 2.6, stearman: 2.5, beaver: 2.8, extra: 3, f35: 5.2, a10: 4.4, beluga: 7, a380: 9, spitfire: 3.6, cl415: 3.6, c130: 4.4, f16: 5, f18: 5, f22: 5.5, b737: 6, b787: 7, b747: 8, b2: 7, b52: 8.5, concorde: 9, an225: 9, sr71: 12 }; // km out for a landing
const WEEK = ['drop', 'landing', 'fire', 'show', 'special', 'strike', 'race'];
let made = null;
// { day, kind, def, plane, time, title, goal, prize }: needs the land to be loaded
export function daily(day = today()) {
  if (made && made.day === day) return made;
  const n = number(day), r = rng(n), pick = (l) => l[Math.floor(r() * l.length)], kind = WEEK[((n % 7) + 7) % 7], time = pick(['day', 'morning', 'golden', 'day', 'night']);
  let def, plane;
  if (kind === 'race') {
    def = pick(RACES);
    plane = pick(RACERS[def.id]);
  } else if (kind === 'landing') {
    // (a runway that's long enough, with a clear way in)
    for (let i = 0; i < 40; i++) {
      plane = pick(Object.keys(FROM));
      const spec = byId[plane], a = pick(AIRPORTS.filter((q) => canUse(spec, q))), wind = r() < 0.5 ? 0 : Math.round(3 + r() * 6);
      def = { id: 'daily', name: `${a.name} in the ${spec.name}`, plane, at: a.id, time, km: FROM[plane], wind, stars: 2, pay: 3000 };
      if (new LandingTest(def).clear(spec)) break;
    }
  } else if (kind === 'strike') {
    const s = pick(STRIKES);
    plane = pick(['f16', 'a10', 'mig29', 'f22', 'b2', 'b52']);
    def = { ...s, id: 'daily', name: `${s.name}, ${TIMES[time].name.toLowerCase()}`, plane, time, pay: 3000, par: s.par.map((t) => t + 30) };
  } else if (kind === 'show') {
    const s = pick(SHOWS), a = pick(AIRPORTS.filter((q) => q.len >= 1500));
    plane = s.plane;
    def = { ...s, id: 'daily', name: `Airshow at ${a.name}`, at: a.id, time, pay: 3000 };
  } else if (kind === 'special') {
    const s = pick(SPECIALS);
    plane = s.plane;
    def = { ...s, id: 'daily', pay: 3000 };
  } else if (kind === 'drop') {
    const a = pick(ZONES), b = pick(ZONES.filter((z) => z !== a && Math.hypot(z.x - a.x, z.z - a.z) < 14000));
    plane = 'c130';
    def = { id: 'daily', name: `Supplies for ${a.name}`, plane, zones: b ? [a.id, b.id] : [a.id], each: 3, time, km: 4.5, h: 340, stars: 2, pay: 3000, par: [84, 64, 40] };
  } else {
    const s = pick(SITES), hot = 5 + Math.floor(r() * 4);
    plane = 'cl415';
    def = { id: 'daily', name: `Fire at ${s.name}`, plane, site: s.id, n: hot, time, from: Math.floor(r() * 360), km: 4.2, h: 300, tank: pick([0, 0.5, 1]), stars: 2, pay: 3000, par: [hot * 40 + 70, hot * 55 + 130, hot * 85 + 220] };
  }
  const spec = byId[plane];
  return (made = {
    day, kind, def, plane, time: kind === 'race' ? 'day' : def.time, prize: 8000,
    title: kind === 'race' ? `${def.name} in the ${spec.name}` : def.name,
    kindName: { race: 'Ring race', landing: 'Landing', strike: 'Target practice', fire: 'Firefighting', drop: 'Cargo drop', show: 'Airshow', special: SPECIAL_KINDS[def.kind] }[kind],
    about: kind === 'race' || kind === 'special' ? def.about : kind === 'landing' ? `Bring the ${spec.name} down on ${def.wind ? `a runway of ${airport(def.at).len.toLocaleString('en-US')} meters, with wind from the side` : `${airport(def.at).len.toLocaleString('en-US')} meters of runway`}.` : kind === 'strike' ? 'Hit every target as fast as you can.' : kind === 'drop' ? `Let the crates float down as close to the middle as you can${def.zones.length > 1 ? ', at two places' : ''}.` : kind === 'show' ? `You have ${def.secs} seconds to thrill the crowd in the ${spec.name}.` : `${def.n} hot spots in the woods${def.tank === 1 ? ', and a full tank' : def.tank ? ', and half a tank of water' : '. The tank is empty: touch the sea first'}.`,
  });
}
export const daysInRow = () => (save.streak && number(today()) - number(save.streak.day) <= 1 ? save.streak.n : 0);
export const doneToday = () => !!save.streak && save.streak.day === today();
export const prizeNow = (d) => d.prize + Math.min(6, doneToday() ? daysInRow() - 1 : daysInRow()) * 2000;
// won it: how much it pays (0: already done today)
export function winDaily(d) {
  // (one that was started before midnight still counts, for its own day)
  const day = number(d.day), last = save.streak ? number(save.streak.day) : -9, late = number(today()) - day;
  if (late < 0 || late > 1 || last >= day) return 0;
  const row = day - last <= 1 ? save.streak.n : 0, pay = d.prize + Math.min(6, row) * 2000, n = row + 1;
  save.streak = { day: d.day, n };
  save.streakBest = Math.max(save.streakBest || 0, n);
  store();
  return pay;
}
// yesterday's records don't count for today's challenge
export function newDay() {
  if (save.day === today()) return;
  for (const l of [save.medals, save.best]) for (const k in l) if (k.endsWith('-daily')) delete l[k];
  save.day = today();
  store();
}
