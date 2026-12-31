// Things to do: contracts between airports, ring races, landing challenges, and the stunts and
// discoveries that pay while you just fly around.
import * as THREE from 'three';
import { padAt, DOCKS, dockAt, AIRPORTS, PLACES, CARRIER, FJORDS, CANYON, BRIDGE, LANDMARKS, hdgDir, rad, smoothLine, lineMeters } from './worlddata.js';
import { FLEET, byId, money } from './fleet.js';
import { save, store, earn } from './save.js';
import { surfaceAt, heightAt } from './ground.js';
import { KTS } from './flight.js';
import { SLOPE, aim } from './landing.js';
import { RANGES } from './weapons.js';
import { SITES } from './fires.js';
import { ZONES, zone } from './drops.js';

export const airport = (id) => PLACES.find((a) => a.id === id);
const km = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) / 1000;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- runways ----------
// both ends of every runway: { a: airport, r: runway, name, hdg (radians), x, z (where it starts), len }
export function ends(a) {
  const list = [];
  for (const r of a.runways || []) for (const k of a.ship ? [0] : [0, 1]) {
    const deg = r.hdg + k * 180, [dx, dz] = hdgDir(deg);
    list.push({ a, r, name: k ? r.name2 : r.name1, hdg: rad(deg), x: r.cx - (dx * r.len) / 2, z: r.cz - (dz * r.len) / 2, dx, dz, len: r.len, wid: r.wid, y: a.elev });
  }
  return list;
}
// the end that's easiest to land on from here (straightest in)
export function bestEnd(a, x, z, need = 0) {
  let best = null, bs = 1e9;
  for (const e of ends(a)) {
    if (e.len < need) continue;
    const tx = e.x - e.dx * 3500, tz = e.z - e.dz * 3500; // a point 3.5 km out
    const s = Math.hypot(tx - x, tz - z) + (heightAt(tx, tz) > a.elev + 220 ? 6000 : 0);
    if (s < bs) (bs = s), (best = e);
  }
  return best || ends(a)[0];
}
export const canUse = (spec, a) => (a.ship ? !!spec.deck : a.len >= spec.runway);

// how good was that landing? e: the touchdown event from flight.js
export function gradeLanding(e, near = null) {
  if (e.water) {
    // (on the sea: only how soft and how level)
    const soft = clamp(1 - (e.fpm - 90) / 1000, 0, 1), score = Math.round((soft * 0.75 + clamp(1 - e.bank / 0.3, 0, 1) * 0.25) * 100);
    return { score, soft, water: true, name: score >= 90 ? 'Like a swan' : score >= 75 ? 'Smooth splashdown' : score >= 50 ? 'Splashdown' : 'Big splash', fpm: Math.round(e.fpm), off: null, along: null, airport: null };
  }
  let hit = null;
  for (const a of near ? [near] : PLACES) for (const end of ends(a)) {
    if (Math.cos(wrap(end.hdg - e.hdg)) < 0) continue;
    const along = (e.x - end.x) * end.dx + (e.z - end.z) * end.dz, across = (e.x - end.x) * -end.dz + (e.z - end.z) * end.dx;
    if (along > -80 && along < end.len + 40 && Math.abs(across) < end.wid / 2 + 12) hit = { end, along, across };
  }
  const soft = clamp(1 - (e.fpm - 90) / 1000, 0, 1), pad = e.hover && padAt(e.x, e.z);
  if (pad) {
    const d = Math.hypot(e.x - pad.x, e.z - pad.z), score = Math.round((clamp(1.15 - d / pad.r, 0, 1) * 0.65 + soft * 0.35) * 100);
    return { score, soft, pad, name: d < 1.6 ? 'Right on the H' : score >= 80 ? 'Neat landing' : score >= 55 ? 'On the pad' : 'Just about', fpm: Math.round(e.fpm), off: d, along: null, airport: null };
  }
  if (!hit && e.hover) {
    // (a helicopter may come down anywhere; at an airport that's as good as the runway)
    const a = PLACES.find((q) => Math.hypot(q.x - e.x, q.z - e.z) < (q.ship ? 170 : q.len * 0.6 + 500));
    return { score: Math.round(soft * (a ? 88 : 62) + 8), soft, name: soft > 0.7 ? 'Soft landing' : 'Firm landing', fpm: Math.round(e.fpm), off: 0, along: null, airport: a || null };
  }
  if (!hit) return { score: Math.round(soft * 45), soft, name: 'Off the runway', fpm: Math.round(e.fpm), off: null, airport: null };
  if (hit.end.a.ship) return gradeTrap(e, hit, soft);
  const center = clamp(1 - (Math.abs(hit.across) - 2) / (hit.end.wid / 2), 0, 1);
  const zone = hit.along < 60 ? clamp(hit.along / 60, 0, 1) : clamp(1 - (hit.along - 550) / (hit.end.len * 0.5), 0, 1);
  const straight = clamp(1 - Math.abs(wrap(hit.end.hdg - e.hdg)) / 0.35, 0, 1);
  const score = Math.round((soft * 0.5 + center * 0.2 + zone * 0.2 + straight * 0.1) * 100);
  const name = score >= 93 ? 'Perfect touchdown' : score >= 82 ? 'Smooth landing' : score >= 66 ? 'Good landing' : score >= 45 ? 'Firm landing' : 'Rough landing';
  return { score, soft, center, zone, name, fpm: Math.round(e.fpm), off: Math.abs(hit.across), along: hit.along, airport: hit.end.a, runway: hit.end.name };
}

// on the carrier: which cable will the hook take? The third is the best, softness hardly counts
const CABLES = [62, 74, 86, 98];
function gradeTrap(e, hit, soft) {
  const wire = CABLES.findIndex((d) => hit.along - 4 < d) + 1, center = clamp(1 - (Math.abs(hit.across) - 1) / 10, 0, 1), straight = clamp(1 - Math.abs(wrap(hit.end.hdg - e.hdg)) / 0.3, 0, 1);
  const score = wire ? Math.round(([0, 0.76, 0.92, 1, 0.88][wire] * 0.55 + center * 0.3 + straight * 0.15) * 100) : 20;
  const name = !wire ? 'Missed the cables' : score >= 93 ? 'Perfect trap' : score >= 82 ? 'Clean trap' : score >= 66 ? 'Good trap' : 'Rough trap';
  return { score, soft, center, wire, name, fpm: Math.round(e.fpm), off: Math.abs(hit.across), along: hit.along, airport: hit.end.a, runway: hit.end.name };
}

// ---------- contracts ----------
const PEOPLE = ['holidaymakers', 'commuters', 'conference guests', 'football fans', 'ski tourists', 'students going home', 'a choir and its luggage'];
const GOODS = ['machine parts', 'fresh fish', 'medical supplies', 'mail and parcels', 'wind turbine parts', 'coffee beans', 'racing cars', 'concert equipment', 'seedlings', 'server racks'];
const BIG = ['a pair of airliner wings', 'a gas turbine', 'two mining trucks', 'a railway engine', 'a ship propeller', 'transformer sections', 'relief supplies'];
const SMALL = ['a vet and her bag', 'a film crew', 'a surveyor', 'spare parts for the lighthouse', 'two hikers', 'the weekly mail', 'a wedding cake'];
const FAST = ['a transplant organ', 'signed treaties', 'film from last night\'s final', 'a replacement satellite part', 'test samples'];

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9), (s ^= s >>> 13), (s >>> 0) / 4294967296);
}
// the board at an airport for a plane; it changes after every flight
export function contracts(fromId, spec) {
  const from = airport(fromId), r = rng(fromId.charCodeAt(0) * 7919 + fromId.charCodeAt(2) * 131 + spec.id.length * 17 + spec.id.charCodeAt(1) * 977 + save.flights * 7717);
  const pick = (l) => l[Math.floor(r() * l.length)];
  const places = AIRPORTS.filter((a) => a !== from && canUse(spec, a)).sort(() => r() - 0.5);
  const out = [];
  for (let i = 0; i < Math.min(5, Math.max(places.length, 3)); i++) {
    const to = places[i % places.length];
    if (!to) break;
    const d = km(from, to), kinds = [];
    if (spec.pax >= 28) kinds.push('pax', 'pax', 'vip');
    if (spec.floats) kinds.push('small', 'dock', 'dock', 'vip');
    if (spec.cls === 'light' || spec.cls === 'stunt' || spec.heli) kinds.push('small', 'small', 'vip');
    if (spec.cls === 'heavy' || spec.cargo >= 20 || spec.id === 'dc3' || spec.tilt) kinds.push('cargo');
    if (spec.heli && spec.cargo > 5) kinds.push('cargo', 'cargo', 'cargo');
    if (spec.cargo >= 200 || spec.big) kinds.push('big', 'big');
    if (['fighter', 'warbird', 'supersonic', 'attack', 'stunt'].includes(spec.cls)) kinds.push('fast', 'fast', 'patrol');
    if (spec.cls === 'bizjet') kinds.push('vip', 'vip', 'fast');
    if (spec.tilt) kinds.push('small', 'pax', 'drop', 'fast');
    if (spec.cls === 'bomber') kinds.push('patrol', 'cargo', 'fast');
    if (spec.arms) kinds.push('range');
    if (spec.cls === 'fire') kinds.push('small', 'cargo', 'fire', 'fire');
    if (spec.cls === 'cargo') kinds.push('drop', 'drop', 'drop');
    const kind = i === 0 && spec.floats ? 'dock' : i === 1 && spec.crates ? 'drop' : i === 1 && spec.arms ? 'range' : i === 1 && spec.tank ? 'fire' : i === 0 && kinds.includes('fast') ? 'fast' : pick(kinds);
    const time = pick(['day', 'day', 'day', 'morning', 'golden', 'golden', 'night']);
    let pay = 120 * d * spec.pay + 950 * Math.pow(spec.pay, 0.75), what = '', rule = '', limit = 0;
    const n = Math.round(spec.pax * (0.62 + r() * 0.38));
    if (kind === 'pax') what = `${n} ${pick(PEOPLE)}`;
    if (kind === 'small') what = pick(SMALL);
    if (kind === 'cargo') what = `${Math.max(1, Math.round(spec.cargo * (0.5 + r() * 0.5)))} t of ${pick(GOODS)}`;
    if (kind === 'big') what = pick(BIG);
    if (kind === 'vip') (what = spec.pax >= 50 ? 'a government delegation' : spec.cls === 'bizjet' ? pick(STARS) : 'a nervous millionaire'), (rule = 'Keep it smooth: no hard turns'), (pay *= 1.45);
    if (kind === 'fast') {
      what = pick(FAST);
      limit = Math.round((d * 1000) / (spec.fast * KTS * 0.6) + 115);
      rule = `Land within ${fmtTime(limit)}`;
      pay *= 1.4;
    }
    if (kind === 'patrol') (what = 'low-level photo run'), (rule = 'Fly over the marked place on the way'), (pay *= 1.25);
    if (time === 'night') pay *= 1.2;
    const sky = r(), bad = ['patrol', 'range', 'fire', 'drop'].includes(kind), weather = sky < 0.13 ? 'rain' : !bad && sky < 0.21 ? 'storm' : !bad && sky < 0.27 ? 'fog' : 'clear'; // (you have to see what you're looking for)
    pay *= EXTRA[weather];
    const need = kind === 'range' ? 3 + Math.floor(r() * 3) : kind === 'fire' ? 3 + Math.floor(r() * 4) : kind === 'drop' ? (spec.cls === 'light' || spec.floats ? 1 : 2) + Math.floor(r() * 2) : 0;
    const via = kind === 'dock' ? DOCKS.filter((q) => km(q, from) > 2.5 && km(q, to) > 2).sort((a, b) => km(a, from) + km(a, to) - km(b, from) - km(b, to))[Math.floor(r() * 3)] : kind === 'drop' ? ZONES.slice().sort((a, b) => km(a, from) + km(a, to) - km(b, from) - km(b, to))[Math.floor(r() * 3)] : kind === 'fire' ? SITES.slice().sort((a, b) => km(a, from) + km(a, to) - km(b, from) - km(b, to))[Math.floor(r() * 2)] : kind === 'range' ? RANGES.slice().sort((a, b) => km(a, from) + km(a, to) - km(b, from) - km(b, to))[0] : kind === 'patrol' ? pick(LANDMARKS.filter((l) => km(l, from) + km(l, to) < d * 2.4 + 12)) || LANDMARKS[0] : null;
    if (kind === 'dock') (what = pick(MAIL)), (rule = `Stop at the dock at ${via.name} on the way`), (pay = pay * 1.15 + 900);
    else if (kind === 'drop') (what = `${need} ${need > 1 ? 'crates' : 'crate'} of ${pick(SUPPLIES)} for ${via.who}`), (rule = 'Drop them off on the way'), (pay += need * 380 * spec.pay);
    else if (kind === 'fire') (what = `a forest fire, ${need} hot spots`), (rule = 'Put out the fire on the way'), (pay += need * 900);
    else if (need) (what = need + ' practice targets'), (rule = 'Hit ' + need + ' targets on the way'), (pay += need * 420);
    if (via) pay += 60 * (km(from, via) + km(via, to) - d) * spec.pay;
    out.push({ id: `${fromId}-${to.id}-${save.flights}-${i}`, from: fromId, to: to.id, km: d, kind, what, rule, limit, time, weather, via, need, pay: Math.round(pay / 50) * 50 });
  }
  // planes with a hook also fly for the carrier
  if (spec.deck && from !== CARRIER) {
    const d = km(from, CARRIER), time = pick(['day', 'golden', 'morning', 'night']);
    out.pop();
    out.push({ id: `${fromId}-SHIP-${save.flights}`, from: fromId, to: 'SHIP', km: d, kind: 'deck', what: pick(DECK_LOADS), rule: '', limit: 0, time, via: null, need: 0, pay: Math.round(((120 * d * spec.pay + 950 * Math.pow(spec.pay, 0.75)) * 1.2 + 2500) * (time === 'night' ? 1.3 : 1) / 50) * 50 });
  }
  return out.sort((a, b) => a.pay - b.pay);
}
const STARS = ['a film star and three suitcases of hats', 'a pianist who counts every bump', 'a tennis champion, half asleep', 'a prime minister with a cold', 'a chef and a very tall cake', 'a rock band after the concert', 'a prince and his nervous dog', 'a chess champion, thinking'];
const MAIL = ['two bags of letters', 'the newspapers, only a day old', 'a doctor on her rounds', 'fishing nets and coffee', 'school books and one tuba', 'seeds, nails and a kitten', 'a teacher and forty exams'];
const SUPPLIES = ['food and blankets', 'medicine', 'tools', 'tents', 'fuel cans', 'drinking water', 'radio parts'];
const DECK_LOADS = ['the crew\'s mail', 'a replacement pilot', 'spare parts for the catapult', 'fresh fruit for 3,000 people', 'the admiral\'s new hat', 'a radio engineer'];
const EXTRA = { clear: 1, rain: 1.1, storm: 1.4, fog: 1.3 }; // bad weather pays better
export const KINDS = { pax: 'Passengers', small: 'Charter', cargo: 'Freight', big: 'Oversize freight', vip: 'VIP', fast: 'Express', deck: 'Carrier delivery', patrol: 'Recon', range: 'Target practice', fire: 'Firefighting', drop: 'Cargo drop', dock: 'Island mail' };
export const fmtTime = (s, d = 0) => (s === Infinity || s == null ? '--:--' : `${Math.floor(s / 60)}:${(s % 60).toFixed(d).padStart(d ? 3 + d : 2, '0')}`);

// ---------- races ----------
const line = (id, a = 0, b = 99) => lineMeters(FJORDS.find((f) => f.id === id)).slice(a, b);
const circle = (cx, cz, r, n, from = 0, turn = 1) => Array.from({ length: n }, (_, i) => [cx + Math.sin(from + (turn * i * Math.PI * 2) / n) * r, cz - Math.cos(from + (turn * i * Math.PI * 2) / n) * r]);
// pts: [x, z, height] in meters; height: above sea level if abs, otherwise above the ground.
// top: the fastest anyone can sensibly go here (kts), for the medal times; gap: meters between gates
export const RACES = [
  { id: 'keys', name: 'Lagoon Hop', place: 'Coral Keys', stars: 1, pay: 5000, r: 48, gap: 1100, top: 430, h: 45, pts: () => [[13100, 24400], [14600, 23700], [16600, 22300], [18500, 21200], [20600, 19900], [23000, 17900], [25000, 18000], [26500, 20100], [24900, 22300], [23000, 23300], [21000, 21900]], about: 'From island to island over turquoise water. A good first race.' },
  { id: 'fjord', name: 'Raven Run', place: 'Raven Fjord', stars: 2, pay: 8000, r: 45, gap: 950, top: 520, h: 70, abs: true, pts: () => [[3000, -19200], ...line('main', 0, 6), [-1500, -5900], [-2300, -5000]], low: [[BRIDGE.x, BRIDGE.z, 42]], about: 'In from the open sea, under the red bridge, then up the fjord between the cliffs.' },
  { id: 'west', name: 'Westfall Dash', place: 'West Fjord', stars: 2, pay: 8000, r: 42, gap: 850, top: 500, h: 60, abs: true, pts: () => [[-9400, -18400], ...line('west')], about: 'Short and steep-sided. The way out is straight up.' },
  { id: 'city', name: 'Tower Slalom', place: 'Seabright', stars: 3, pay: 11000, r: 40, gap: 620, top: 330, h: 105, city: true, pts: () => [[13600, -4200], [12700, -3000], [12100, -2100], [11200, -1900], [10700, -1100], [11200, -300], [12100, -250], [12700, -1000], [12000, -1500], [11300, -1000], [10300, -200], [9300, 900]], about: 'Between the glass towers of Seabright, twice.' },
  { id: 'canyon', name: 'Serpent Canyon', place: 'Red Mesa', stars: 4, pay: 16000, r: 34, gap: 620, top: 420, h: 62, abs: true, pts: () => CANYON.pts.map((p) => [p[0] * 1000, p[1] * 1000]), about: 'Red walls on both sides for thirteen kilometers. Never look at the scenery.' },
  { id: 'ember', name: 'Ring of Fire', place: 'Mount Ember', stars: 3, pay: 12000, r: 48, gap: 900, top: 480, h: 110, pts: () => [...circle(22000, -16000, 2700, 9, 2.2, 1), [23700, -14900], [22900, -15600], [22000, -16000]], last: 160, about: 'Once around the volcano, then over the rim and down into the crater.' },
  { id: 'peak', name: 'Summit Fever', place: 'Halden Peak', stars: 3, pay: 11000, r: 50, gap: 1000, top: 470, h: 130, pts: () => [[-1000, -1200], [-2600, -3000], [-3600, -5200], [-4600, -7000], [-6100, -7400], [-7600, -8200], [-7900, -9800], [-6700, -10700], [-5300, -10300], [-6000, -9300]], about: 'From the valley floor to the roof of the islands.' },
  { id: 'pylon', name: 'Desert Pylons', place: 'Red Mesa', stars: 2, pay: 9000, r: 36, gap: 640, top: 400, h: 50, pts: () => [...circle(-21600, 22900, 2200, 12, 1.6, 1), ...circle(-21600, 22900, 2120, 12, 1.6, 1), [-19480, 22960]], about: 'Two laps, always on one wing tip, as low as you dare. Made for the old propeller planes.' },
  { id: 'fleet', name: 'Valiant Circuit', place: 'HVS Valiant', stars: 2, pay: 8500, r: 44, gap: 800, top: 540, h: 40, abs: true, pts: () => [[3600, 24200], [5200, 22600], [6600, 22400], [7300, 21200], [8000, 20500], [9300, 19700], [10900, 20300], [11500, 21900], [10300, 23300], [8600, 23000], [7300, 23900], [5600, 25200]], low: [[8000, 20500, 74]], about: 'Low over the open sea, then straight over the deck of the aircraft carrier. The crew waves.' },
  { id: 'glacier', name: 'Cold Front', place: 'Frostholm', stars: 3, pay: 12500, r: 46, gap: 850, top: 500, h: 85, pts: () => [[-14600, -20300], [-16300, -19700], [-18200, -20300], [-19600, -21800], [-20700, -23300], [-22400, -23900], [-23900, -22900], [-24100, -21200], [-22600, -20300], [-20600, -19600], [-19000, -18400], [-17200, -17900]], about: 'Over the ice, around the white peaks and out past the bay. Bring gloves.' },
  { id: 'grand', name: 'Grand Tour', place: 'All islands', stars: 4, pay: 24000, r: 95, gap: 5200, top: 1400, h: 260, pts: () => [[8000, 9000], [16000, 15000], [22000, 20000], [23500, 9000], [21000, -4000], [22000, -14000], [12000, -20000], [4000, -20500], [-9000, -21000], [-20000, -21500], [-24500, -9000], [-22000, 4000], [-19000, 17500], [-9000, 14500], [2000, 11500]], about: 'Every island, one lap, no limits. Bring something fast.' },
];
export function buildRace(def, top = () => -1e3) {
  const pts = def.pts(), path = smoothLine(pts, 60), out = [];
  let run = 0, next = 0;
  const heights = path.map(([x, z]) => {
    // look around the gate, so nobody has to fly through a hill to reach it
    let g = 0;
    for (const [dx, dz] of [[0, 0], [70, 0], [-70, 0], [0, 70], [0, -70]]) g = Math.max(g, surfaceAt(x + dx, z + dz), def.city ? top(x + dx, z + dz) * 0.8 : 0);
    return def.abs ? Math.max(def.h, surfaceAt(x, z) + 38) : g + def.h;
  });
  for (let pass = 0; pass < 14; pass++) for (let i = 1; i < heights.length - 1; i++) heights[i] = Math.max(heights[i], (heights[i - 1] + heights[i + 1]) / 2); // (no sudden steps)
  for (let i = 1; i < path.length; i++) {
    run += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    if (run < next && i !== path.length - 1) continue;
    next += def.gap;
    const a = path[Math.max(0, i - 3)], b = path[Math.min(path.length - 1, i + 3)];
    out.push({ x: path[i][0], y: heights[i], z: path[i][1], hdg: Math.atan2(b[0] - a[0], -(b[1] - a[1])), r: def.r });
  }
  // the straight line between two gates has to stay clear of the hills
  const free = def.gap > 2000 ? 110 : 32;
  if (!def.abs && !def.city) for (let pass = 0; pass < 6; pass++) for (let i = 1; i < out.length; i++) {
    const a = out[i - 1], b = out[i];
    let up = 0;
    for (let k = 1; k < 24; k++) up = Math.max(up, surfaceAt(a.x + ((b.x - a.x) * k) / 24, a.z + ((b.z - a.z) * k) / 24) + free - (a.y + ((b.y - a.y) * k) / 24));
    if (up > 0) (a.y += up * 0.6), (b.y += up * 0.6);
  }
  for (const [x, z, y] of def.low || []) {
    // a gate that has to be exactly here (under the bridge): replaces the nearest one
    let k = 0;
    out.forEach((g, i) => Math.hypot(g.x - x, g.z - z) < Math.hypot(out[k].x - x, out[k].z - z) && (k = i));
    Object.assign(out[k], { x, y, z });
  }
  if (def.last) out[out.length - 1].y = surfaceAt(out[out.length - 1].x, out[out.length - 1].z) + def.last;
  let len = 0;
  for (let i = 1; i < out.length; i++) len += Math.hypot(out[i].x - out[i - 1].x, out[i].y - out[i - 1].y, out[i].z - out[i - 1].z);
  return { gates: out, len };
}
export function raceTimes(def, len, spec) {
  const v = Math.min(spec.fast * 0.86, def.top) * KTS, par = len / v + 4;
  return [par, par * 1.2, par * 1.55]; // gold, silver, bronze
}

// ---------- landing challenges ----------  (the plane is lent to you)
export const LANDINGS = [
  { id: 'solo', name: 'First Solo', plane: 'c172', at: 'HLD', time: 'day', km: 2.6, stars: 1, pay: 3000, about: 'A long, wide runway and a friendly plane. Get used to the view.' },
  { id: 'hush', name: 'Quiet Evening', plane: 'ask21', at: 'WMR', time: 'golden', km: 2.8, dead: true, stars: 2, pay: 6000, about: 'Bring the glider home in the last light. Hold Ctrl for the air brakes when you are too high, and there is nothing at all for too low.' },
  { id: 'barn', name: 'Barnstormer', plane: 'stearman', at: 'KVL', time: 'golden', km: 2.3, wind: 4, stars: 2, pay: 6000, about: 'The whole valley has come to see the biplane. Two wings catch a lot of wind, so keep your feet busy.' },
  { id: 'harbour', name: 'Harbour Approach', plane: 'b737', at: 'SBY', time: 'golden', km: 6, stars: 2, pay: 6000, about: 'Evening rush into Seabright City, with the sun in your eyes.' },
  { id: 'valley', name: 'Valley Strip', plane: 'spitfire', at: 'KVL', time: 'day', km: 3.6, stars: 3, pay: 7500, wind: 7, about: 'Mountains left and right, a crosswind, and 1300 meters of runway.' },
  { id: 'yacht', name: 'Late for Dinner', plane: 'g650', at: 'COR', time: 'golden', km: 6, wind: 6, stars: 2, pay: 7000, about: 'A film star, a white beach and a table for two. The champagne is already open, so no bumps.' },
  { id: 'mustang', name: 'Mountain Pony', plane: 'p51', at: 'EGL', time: 'morning', km: 3.4, stars: 3, pay: 8500, about: '900 meters of runway on a mountain ridge. The long nose hides it at the very end.' },
  { id: 'mail', name: 'The Morning Mail', plane: 'dc3', at: 'GAN', time: 'morning', km: 3.8, wind: 5, stars: 3, pay: 8500, about: 'Gannet Rock has waited a week for its letters. A cliff, 900 meters of runway, and a plane from 1936.' },
  { id: 'cinder', name: 'Cinder Strip', plane: 'f16', at: 'EMB', time: 'morning', km: 5, stars: 3, pay: 8000, about: 'The shortest strip on the map, at the foot of a volcano.' },
  { id: 'queen', name: 'Queen of the Night', plane: 'b747', at: 'HLD', time: 'night', km: 8, stars: 3, pay: 10000, about: '400 people asleep behind you. Follow the lights.' },
  { id: 'whale', name: 'Whale Landing', plane: 'beluga', at: 'SPT', time: 'morning', km: 7, stars: 3, pay: 10500, about: 'Two airliner wings on your back, and the whole harbour has come to look at the whale.' },
  { id: 'double', name: 'Double Decker', plane: 'a380', at: 'HLD', time: 'golden', km: 9, wind: 7, stars: 4, pay: 15000, about: '525 passengers, 20 wheels and a wind from the side. Touch down like a feather.' },
  { id: 'arctic', name: 'Arctic Front', plane: 'b787', at: 'FRO', time: 'morning', km: 7, stars: 4, pay: 13000, wind: 13, about: 'Mist, ice and a strong wind from the side.' },
  { id: 'dream', name: 'The Dream Comes Home', plane: 'an225', at: 'HLD', time: 'golden', km: 9, stars: 4, pay: 15000, about: 'Set the biggest plane ever built down gently.' },
  { id: 'stick', name: 'Dead Stick', plane: 'c172', at: 'WMR', time: 'day', km: 2.3, dead: true, stars: 3, pay: 9000, about: 'The engine has quit. No throttle, no second try: glide down to the field.' },
  { id: 'silent', name: 'Silent Giant', plane: 'b787', at: 'SPT', time: 'golden', km: 9, dead: true, stars: 5, pay: 22000, about: 'Both engines are out of fuel, and 296 people are very quiet. Make the runway.' },
  { id: 'squall', name: 'Storm Front', plane: 'b737', at: 'HLD', time: 'golden', weather: 'storm', km: 7, wind: 5, stars: 4, pay: 14000, about: 'Rain on the windows, lightning ahead, and 160 people who would like to be on the ground.' },
  { id: 'crab', name: 'Sideways', plane: 'b52', at: 'RVN', time: 'golden', km: 9, wind: 13, stars: 4, pay: 17000, about: 'A strong wind from the side, and wings that reach far over the edges of the runway. Keep the nose in the wind and the wings level.' },
  { id: 'soup', name: 'Pea Soup', plane: 'b787', at: 'SBY', time: 'morning', weather: 'fog', km: 7, stars: 4, pay: 13000, about: 'Fog down to the ground. You only see the runway at the very end, so trust the blue frames.' },
  { id: 'deck', name: 'First Trap', plane: 'f16', at: 'SHIP', time: 'day', km: 4.5, stars: 4, pay: 14000, about: 'A runway of 240 meters with water all around it. Fly the blue frames all the way down and let a cable catch you.' },
  { id: 'tomcat', name: 'Evening Recovery', plane: 'f14', at: 'SHIP', time: 'golden', km: 5, wind: 3, stars: 4, pay: 16000, about: 'Twenty tonnes of Tomcat with its wings wide open, a low sun and a wet deck. The third cable is yours.' },
  { id: 'pitch', name: 'Black Water', plane: 'f18', at: 'SHIP', time: 'night', km: 6, wind: 4, stars: 5, pay: 24000, about: 'The same small deck, at night. Pilots say nothing in flying is harder.' },
  { id: 'orbit', name: 'Back from Space', plane: 'buran', at: 'RVN', time: 'morning', km: 14, dead: true, stars: 5, pay: 26000, about: 'A space shuttle has no engines for landing. It falls more than it flies, and there is only one try.' },
  { id: 'black', name: 'Blackbird Recovery', plane: 'sr71', at: 'RVN', time: 'night', km: 12, stars: 5, pay: 20000, about: 'Very little fuel, very little wing, and 185 knots over the fence.' },
];

// ============ the missions themselves ============
// Every mission has: title, lines() for the HUD, target {x, y, z, label}, update(dt, g), event(e, g)
// g: the game (main.js): flight, spec, toast(), finish(result), voice()
export class Contract {
  constructor(offer) {
    Object.assign(this, offer);
    this.kindName = KINDS[offer.kind];
    this.title = `${airport(offer.from).name} to ${airport(offer.to).name}`;
    this.dest = airport(offer.to);
    this.t = 0;
    this.stage = 'takeoff';
    this.comfort = 100;
    this.overflown = !offer.via;
    this.hits = 0;
    this.type = 'contract';
  }
  begin(g) {
    this.start = ends(airport(this.from)).filter((e) => e.len >= g.spec.runway);
    if (this.kind === 'fire') this.fires = g.fires.light(this.via, this.need);
    if (this.kind === 'drop') this.drops = g.drops.call([this.via], this.need);
  }
  lines(g) {
    const l = [];
    if (this.stage === 'takeoff') l.push(['Take off', `Full throttle, nose up at ${g.spec.rotate} kts`]);
    else if (this.fires && !this.overflown) l.push(['Still burning', `${this.fires.left} of ${this.need}`], ['Water', `${Math.round(this.fires.water * 100)}%`, this.fires.water < 0.12 ? 'warn' : '']);
    else if (this.drops && !this.overflown) l.push(['Crates delivered', this.hits + ' / ' + this.need], ['At', this.via.name]);
    else if (!this.overflown && this.need) l.push(['Targets hit', this.hits + ' / ' + this.need], ['At', this.via.name]);
    else if (!this.overflown && this.kind === 'dock') l.push(['Stop at', `the dock, ${this.via.name}`]);
    else if (!this.overflown) l.push(['Overfly', `${this.via.name}, below 600 m`]);
    else if (this.stage === 'fly') l.push(['Fly to', this.dest.name]);
    else l.push(['Landed', this.dest.ship ? 'Let the cable stop you' : 'Throttle to 0, let it stop']);
    if (this.limit) l.push(['Time left', fmtTime(Math.max(0, this.limit - this.t)), this.limit - this.t < 30 ? 'warn' : '']);
    if (this.kind === 'vip') l.push(['Comfort', `${Math.round(this.comfort)}%`, this.comfort < 60 ? 'warn' : '']);
    return l;
  }
  get target() {
    if (this.fires && !this.overflown) return this.fires.goal();
    if (this.drops && !this.overflown) return this.drops.goal();
    if (!this.overflown && this.kind === 'dock') return { x: this.via.ex, z: this.via.ez, y: 2, label: this.via.name };
    if (!this.overflown) return { x: this.via.x, z: this.via.z, y: surfaceAt(this.via.x, this.via.z) + 60, label: this.via.name };
    return { x: this.dest.x, z: this.dest.z, y: this.dest.elev, label: this.dest.id, airport: this.dest };
  }
  update(dt, g) {
    const f = g.flight;
    this.t += dt;
    if (this.kind === 'vip' && !f.onGround) this.comfort = Math.max(0, this.comfort - Math.max(0, Math.abs(f.bank) - 0.62) * 14 * dt - Math.max(0, Math.abs(f.g - 1) - 0.75) * 9 * dt);
    if (!this.overflown && this.kind === 'dock') {
      if (!f.afloat || f.speed > 5 || dockAt(f.pos.x, f.pos.z) !== this.via) return;
      this.overflown = true;
      save.docks ||= [];
      if (!save.docks.includes(this.via.id)) save.docks.push(this.via.id);
      g.sound.chime(4);
      g.toast('Handed over', `Now on to ${this.dest.name}`, 'find');
    }
    if (!this.overflown && !this.need && Math.hypot(f.pos.x - this.via.x, f.pos.z - this.via.z) < 900 && f.pos.y - surfaceAt(this.via.x, this.via.z) < 700) {
      this.overflown = true;
      g.toast('Photos taken', `Now on to ${this.dest.name}`);
    }
    if (this.stage === 'landed' && f.onGround && f.speed < 28) this.complete(g);
  }
  doused(left, g) {
    if (left) return g.toast('Fire out', `${left} still burning`);
    this.overflown = true;
    save.saved = (save.saved || 0) + 1;
    g.toast(`${this.via.name} is safe`, `Now on to ${this.dest.name}`, 'find');
    g.sound.chime(5);
  }
  // a crate is down (drops.js)
  crate(c, g) {
    if (!c.ok || this.overflown) return g.toast(c.word, c.what);
    this.hits++;
    if (this.hits < this.need) return g.toast(c.word, `${c.what}. ${this.need - this.hits} to go`);
    this.overflown = true;
    g.drops.near = [];
    g.drops.at = 9;
    save.supplied = (save.supplied || 0) + 1;
    g.toast(`${this.via.name} has everything it needs`, 'Now on to ' + this.dest.name, 'find');
  }
  hit(t, g) {
    this.hits++;
    if (this.hits === this.need) (this.overflown = true), g.toast('Targets done', 'Now on to ' + this.dest.name, 'find');
    else g.toast(t.name, this.hits < this.need ? 'Hit ' + this.hits + ' of ' + this.need : 'Direct hit');
  }
  event(e, g) {
    if (e.type === 'liftoff' && this.stage === 'takeoff') this.stage = 'fly';
    if (e.type === 'liftoff' && this.stage === 'landed') this.stage = 'fly';
    if (e.type === 'touchdown') {
      this.grade = gradeLanding(e);
      if (this.overflown && !e.water && Math.hypot(e.x - this.dest.x, e.z - this.dest.z) < this.dest.len * 0.75 + 900) this.stage = 'landed';
    }
  }
  complete(g) {
    const rows = [['Contract', this.pay]], score = this.grade ? this.grade.score : 50;
    let total = this.pay;
    const add = (name, n) => ((n = Math.round(n / 10) * 10), n && rows.push([name, n]), (total += n));
    add(`${this.grade.name} (${this.grade.fpm} ft/min)`, this.pay * (score >= 93 ? 0.3 : score >= 82 ? 0.2 : score >= 66 ? 0.1 : score >= 45 ? 0 : -0.1));
    if (this.limit) {
      if (this.t > this.limit) add('Late delivery', -this.pay * 0.45);
      else add('Early', this.pay * 0.15 * clamp((this.limit - this.t) / this.limit * 2, 0, 1));
    }
    if (this.kind === 'vip') add(this.comfort > 85 ? 'Delighted guests' : this.comfort > 55 ? 'Content guests' : 'Airsick guests', this.pay * (this.comfort > 85 ? 0.2 : this.comfort > 55 ? 0 : -0.3));
    save.home = this.to;
    save.contracts++;
    if (this.weather === 'storm') save.storms = (save.storms || 0) + 1;
    save.flights++;
    g.finish({ ok: true, title: 'Contract complete', sub: this.title, rows, total, score, scoreName: this.grade.name, time: this.t, again: false });
  }
}

export class Race {
  constructor(def, spec, top) {
    this.def = def;
    this.type = 'race';
    this.title = def.name;
    Object.assign(this, buildRace(def, top));
    this.times = raceTimes(def, this.len, spec);
    this.i = 0;
    this.t = 0;
    this.running = false;
    this.missed = 0;
    this.splits = []; // (the time at each gate)
    this.ghost = null; // (your best run: ghost.js)
    this.gap = null;
    this.prev = new THREE.Vector3();
  }
  lines() {
    const left = this.times.find((t) => this.t < t), k = this.times.indexOf(left);
    return [['Time', fmtTime(this.t, 1)], ['Gate', `${this.i} / ${this.gates.length}`], [['Gold', 'Silver', 'Bronze'][k] || 'No medal', left ? fmtTime(left, 1) : '', ['gold', 'silver', 'bronze'][k] || 'warn'], ...(this.ghost ? [['Your best', this.gap === null ? fmtTime(this.ghost.t, 1) : `${Math.abs(this.gap).toFixed(1)} s ${this.gap <= 0 ? 'ahead' : 'behind'}`, this.gap === null ? '' : this.gap <= 0 ? 'ahead' : 'warn']] : []), ...(this.missed ? [['Missed', `${this.missed} (+${this.missed * 4} s)`, 'warn']] : [])];
  }
  get target() {
    const g = this.gates[Math.min(this.i, this.gates.length - 1)];
    return { x: g.x, y: g.y, z: g.z, label: this.i === this.gates.length - 1 ? 'Finish' : `Gate ${this.i + 1}` };
  }
  update(dt, g) {
    const p = g.flight.pos, q = this.gates[this.i];
    if (this.running) this.t += dt;
    if (!q) return;
    const nx = Math.sin(q.hdg), nz = -Math.cos(q.hdg);
    const a = (this.prev.x - q.x) * nx + (this.prev.z - q.z) * nz, b = (p.x - q.x) * nx + (p.z - q.z) * nz;
    if (this.prev.lengthSq() && a < 0 && b >= 0 && this.prev.distanceTo(p) < 400) {
      const k = a / (a - b), x = this.prev.x + (p.x - this.prev.x) * k, y = this.prev.y + (p.y - this.prev.y) * k, z = this.prev.z + (p.z - this.prev.z) * k;
      const miss = Math.hypot(x - q.x, y - q.y, z - q.z);
      if (miss < q.r + 12 + g.model.kit.span * 0.15) this.pass(g, true);
      else if (this.i > 0 && miss < 900) this.pass(g, false);
    }
    this.prev.copy(p);
  }
  pass(g, hit) {
    if (!this.running) this.running = true;
    if (!hit) this.missed++, (this.t += 4), g.toast('Missed a gate', '+4 seconds');
    else g.sound.chime(this.i);
    this.splits.push(this.t);
    if (this.ghost && this.i) this.gap = this.t - this.ghost.s[this.i];
    this.i++;
    if (this.i >= this.gates.length) this.complete(g);
  }
  event() {}
  complete(g) {
    const t = this.t, k = this.times.findIndex((x) => t <= x), id = 'race-' + this.def.id, had = save.medals[id] ?? 9;
    const best = save.best[id + '-' + g.spec.id], record = !best || t < best;
    if (record) save.best[id + '-' + g.spec.id] = t;
    g.ghost.done(this);
    const worth = [1, 0.6, 0.35][k] || 0, before = [1, 0.6, 0.35][had] || 0;
    const rows = [], names = ['Gold', 'Silver', 'Bronze'];
    let total = 0;
    if (k >= 0) {
      const first = Math.round((this.def.pay * Math.max(0, worth - before)) / 50) * 50, rep = Math.round((this.def.pay * worth * 0.16) / 50) * 50;
      if (first) rows.push([`${names[k]} medal`, first]);
      rows.push(['Prize money', rep]);
      total = first + rep;
      if (k < had) save.medals[id] = k;
    } else rows.push(['No medal this time', 0]);
    save.flights++;
    g.finish({ ok: k >= 0, title: k >= 0 ? `${names[k]} medal` : 'Finished', sub: `${this.def.name} in the ${g.spec.name}`, rows, total, medal: k, time: t, record, times: this.times, again: true });
  }
}

export class LandingTest {
  constructor(def) {
    this.def = def;
    this.type = 'landing';
    this.title = def.name;
    this.a = airport(def.at);
    this.stage = 'fly';
    this.t = 0;
  }
  // which runway end: the one with the clearest way in
  end(spec) {
    const list = ends(this.a).filter((e) => e.len >= Math.min(spec.runway, this.a.len));
    return list.sort((p, q) => this.rough(p) - this.rough(q))[0];
  }
  // how far the ground sticks out into the way down
  rough(e) {
    let m = 0;
    for (let d = 200; d < this.def.km * 1000 + 800; d += 200) m = Math.max(m, surfaceAt(e.x - e.dx * d, e.z - e.dz * d) - (this.a.elev + d * 0.0524));
    return m;
  }
  clear(spec) {
    return this.rough(this.end(spec)) <= 0;
  }
  lines(g) {
    const f = g.flight;
    return [['Land at', `${this.a.name}`], ...(this.stage === 'landed' ? [['Landed', this.a.ship ? 'Let the cable stop you' : 'Throttle to 0, let it stop']] : this.def.dead ? this.glide(g) : [['Speed', `aim for ${g.spec.approach} kts`, f.speed > g.spec.approach * 1.35 ? 'warn' : '']]), ...(this.def.wind ? [['Crosswind', `${Math.round(this.def.wind * 1.94)} kts`]] : [])];
  }
  // without an engine: will you make it?
  glide(g) {
    const f = g.flight, t = this.target, d = Math.hypot(t.x - f.pos.x, t.z - f.pos.z), k = ((d + 250) / Math.max(1, f.pos.y - f.wheels - t.y)) * (g.spec.glide || 1), good = Math.round((g.spec.approach * 1.2) / 5) * 5, v = f.speed / good;
    const how = d < 900 || k < 1 ? ['Glide', 'Line up, then flare'] : k > 12.2 ? ['Glide', 'Too low, fly straight there', 'warn'] : k < 8 ? ['Glide', 'High: make a few turns', 'warn'] : ['Glide', 'You can make it'];
    return [how, ['Speed', v < 0.85 ? `nose down, ${good} kts` : v > 1.3 ? `nose up a bit, ${good} kts` : `good, about ${good} kts`, v < 0.85 || v > 1.3 ? 'warn' : '']];
  }
  get target() {
    const e = this.def.dead && this.e;
    if (e) return { x: e.x + e.dx * 200, z: e.z + e.dz * 200, y: e.y, label: 'Touch down here' };
    return { x: this.a.x, z: this.a.z, y: this.a.elev, label: this.a.id, airport: this.a };
  }
  update(dt, g) {
    this.t += dt;
    if (this.stage === 'landed' && g.flight.onGround && g.flight.speed < 28) this.complete(g);
  }
  event(e) {
    if (e.type === 'touchdown') (this.grade = gradeLanding(e, this.a)), (this.stage = 'landed'), (this.bounce = (this.bounce || 0) + 1);
    if (e.type === 'liftoff') this.stage = 'fly';
  }
  complete(g) {
    const s = this.grade.score, k = s >= 90 ? 0 : s >= 75 ? 1 : s >= 55 ? 2 : -1, id = 'land-' + this.def.id, had = save.medals[id] ?? 9;
    const rows = [], names = ['Gold', 'Silver', 'Bronze'], W = [1, 0.6, 0.35];
    let total = 0;
    if (k >= 0) {
      const first = Math.round((this.def.pay * Math.max(0, W[k] - (W[had] || 0))) / 50) * 50, rep = Math.round((this.def.pay * W[k] * 0.12) / 50) * 50;
      if (this.def.weather === 'storm') save.storms = (save.storms || 0) + 1;
      if (first) rows.push([`${names[k]} medal`, first]);
      rows.push(['Landing fee', rep]);
      total = first + rep;
      if (k < had) save.medals[id] = k;
    } else rows.push(['No medal this time', 0]);
    const record = s > (save.best[id] || 0);
    if (record) save.best[id] = s;
    save.flights++;
    const G = this.grade;
    g.finish({ ok: k >= 0, title: G.name, sub: this.def.name, rows, total, medal: k, score: s, record, detail: [G.wire !== undefined ? ['Cable', `${G.wire} of 4`] : ['Touchdown', `${G.fpm} ft/min`], ['Off the centerline', G.off == null ? 'missed the runway' : `${G.off.toFixed(1)} m`], ['Past the threshold', G.along == null || G.wire !== undefined ? '' : `${Math.round(G.along)} m`]], again: true });
  }
}

// ---------- target practice ----------  (the plane is lent to you)
// what: which targets count; from: the side you come from (heading); par: gold, silver, bronze in seconds
export const STRIKES = [
  { id: 'first', name: 'First Shots', plane: 'f16', range: 'raven', what: ['stack', 'truck'], time: 'day', from: 60, km: 7, h: 650, stars: 1, pay: 4000, par: [150, 220, 330], about: 'Old containers and trucks in the desert, and four practice bombs on board.' },
  { id: 'row', name: 'Barge Row', plane: 'f16', range: 'sound', what: ['barge', 'hulk'], time: 'golden', from: 300, km: 8, h: 700, stars: 2, pay: 7000, par: [130, 190, 290], about: 'Empty barges and a rusty old ship, out on the evening sea.' },
  { id: 'hog', name: 'Warthog Works', plane: 'a10', range: 'raven', what: ['stack', 'truck', 'tower'], time: 'morning', from: 230, km: 5, h: 380, stars: 2, pay: 8500, par: [240, 340, 500], about: 'Ten bombs, straight wings and all the time in the world. Turn tight and stay low.' },
  { id: 'spirit', name: 'Night Spirit', plane: 'b2', range: 'raven', what: ['stack', 'truck', 'tower', 'dish'], time: 'night', from: 80, km: 9, h: 900, stars: 4, pay: 14000, par: [240, 330, 480], about: 'One flying wing, sixteen bombs, and a whole range to clear in the dark.' },
  { id: 'dozen', name: 'Two Dozen', plane: 'b52', range: 'raven', what: ['stack', 'truck'], time: 'golden', from: 60, km: 10, h: 800, stars: 3, pay: 15000, par: [250, 350, 520], about: 'Twenty-four bombs, eight engines, and a turning circle the size of a town. Plan ahead.' },
];
export class Strike {
  constructor(def, weapons) {
    this.def = def;
    this.type = 'strike';
    this.title = def.name;
    this.range = RANGES.find((r) => r.id === def.range);
    this.t = 0;
    weapons.reset(true);
    weapons.only = (t) => t.range === this.range && def.what.includes(t.kind);
    this.list = weapons.list.filter(weapons.only);
    this.hits = 0;
  }
  lines() {
    const k = this.def.par.findIndex((t) => this.t < t);
    return [['Time', fmtTime(this.t, 1)], ['Targets', this.hits + ' / ' + this.list.length], [['Gold', 'Silver', 'Bronze'][k] || 'No medal', k < 0 ? '' : fmtTime(this.def.par[k], 0), ['gold', 'silver', 'bronze'][k] || 'warn']];
  }
  get target() {
    return { x: this.range.x, y: surfaceAt(this.range.x, this.range.z) + 60, z: this.range.z, label: this.range.name };
  }
  update(dt) {
    this.t += dt;
  }
  event() {}
  hit(t, g) {
    this.hits++;
    if (this.hits < this.list.length) return g.toast(t.name, this.hits + ' of ' + this.list.length);
    const s = this.t, k = this.def.par.findIndex((x) => s <= x), id = 'strike-' + this.def.id, had = save.medals[id] ?? 9, W = [1, 0.6, 0.35], names = ['Gold', 'Silver', 'Bronze'], rows = [];
    const record = !save.best[id] || s < save.best[id];
    if (record) save.best[id] = s;
    let total = 0;
    if (k >= 0) {
      const first = Math.round((this.def.pay * Math.max(0, W[k] - (W[had] || 0))) / 50) * 50, rep = Math.round((this.def.pay * W[k] * 0.14) / 50) * 50;
      if (first) rows.push([names[k] + ' medal', first]);
      rows.push(['Range money', rep]);
      total = first + rep;
      if (k < had) save.medals[id] = k;
    } else rows.push(['No medal this time', 0]);
    save.flights++;
    g.finish({ ok: k >= 0, title: k >= 0 ? names[k] + ' medal' : 'Range clear', sub: this.def.name, rows, total, medal: k, time: s, record, times: this.def.par, again: true });
  }
}

// ---------- firefighting ----------  (the plane is lent to you)
// site: where it burns (fires.js); n: burning spots; spread: a new one every so many seconds;
// from, km, h: where you start; tank: how full; par: gold, silver, bronze in seconds
export const FIRES = [
  { id: 'smoke', name: 'First Smoke', plane: 'cl415', site: 'pine', n: 4, time: 'day', from: 200, km: 3.4, h: 230, tank: 1, stars: 1, pay: 4500, par: [140, 230, 400], about: 'A small fire close to the sea, and a full tank. Come in low and hold the button over the flames.' },
  { id: 'woods', name: 'Westmoor Woods', plane: 'cl415', site: 'west', n: 8, time: 'golden', from: 250, km: 4, h: 260, tank: 0, stars: 2, pay: 8500, par: [320, 470, 760], about: 'The tank is empty and the sea is right in front of you. Touch the water, fill up, and save the woods.' },
  { id: 'volcano', name: 'Under the Volcano', plane: 'cl415', site: 'ember', n: 7, spread: 70, time: 'morning', from: 290, km: 4.5, h: 280, tank: 0.5, stars: 3, pay: 13000, par: [350, 520, 850], about: 'Mount Ember has set the forest alight, and the fire is spreading.' },
  { id: 'inferno', name: 'Fjord Inferno', plane: 'cl415', site: 'fjord', n: 10, spread: 60, time: 'night', from: 25, km: 5, h: 330, tank: 0, stars: 4, pay: 20000, par: [420, 640, 1000], about: 'Night, steep cliffs, and a whole hillside burning above the water.' },
];
export class FireFight {
  constructor(def, fires) {
    this.def = def;
    this.type = 'fire';
    this.title = def.name;
    this.site = SITES.find((s) => s.id === def.site);
    this.t = 0;
    this.fires = fires.light(this.site, def.n, { spread: def.spread });
    fires.water = def.tank;
  }
  lines() {
    const k = this.def.par.findIndex((t) => this.t < t), F = this.fires;
    return [['Time', fmtTime(this.t, 1)], ['Still burning', String(F.left)], ['Water', `${Math.round(F.water * 100)}%`, F.water < 0.12 ? 'warn' : ''], [['Gold', 'Silver', 'Bronze'][k] || 'No medal', k < 0 ? '' : fmtTime(this.def.par[k], 0), ['gold', 'silver', 'bronze'][k] || 'warn']];
  }
  get target() {
    return this.fires.goal();
  }
  update(dt) {
    this.t += dt;
  }
  event() {}
  doused(left, g) {
    if (left) return g.toast('Fire out', `${left} still burning`);
    const s = this.t, k = this.def.par.findIndex((x) => s <= x), id = 'fire-' + this.def.id, had = save.medals[id] ?? 9, W = [1, 0.6, 0.35], names = ['Gold', 'Silver', 'Bronze'], rows = [];
    const record = !save.best[id] || s < save.best[id];
    if (record) save.best[id] = s;
    let total = 0;
    if (k >= 0) {
      const first = Math.round((this.def.pay * Math.max(0, W[k] - (W[had] || 0))) / 50) * 50, rep = Math.round((this.def.pay * W[k] * 0.14) / 50) * 50;
      if (first) rows.push([names[k] + ' medal', first]);
      rows.push(['Fire service pay', rep]);
      total = first + rep;
      if (k < had) save.medals[id] = k;
    } else rows.push(['Fire service pay', (total = 500)]);
    save.flights++;
    save.saved = (save.saved || 0) + 1;
    g.finish({ ok: true, title: k >= 0 ? names[k] + ' medal' : 'The fire is out', sub: this.def.name, rows, total, medal: k, time: s, record, times: this.def.par, again: true });
  }
}

// ---------- cargo drops ----------  (the plane is lent to you)
// zones: the places (drops.js), one after the other; each: crates for each of them; km, h: how far
// away and how high you start (on the side with the lowest hills); par: gold, silver, bronze in points (out of 100, all the crates together)
export const DROPS = [
  { id: 'mail', name: 'Country Mail', plane: 'c172', zones: ['moor', 'oak'], each: 2, time: 'day', km: 2.4, h: 190, stars: 1, pay: 4000, par: [82, 60, 35], about: 'Small parcels, a small plane and no hurry. Throw one out when the ring is over the cross.' },
  { id: 'rally', name: 'Desert Rally', plane: 'c130', zones: ['lake', 'mesa'], each: 3, time: 'golden', km: 4.5, h: 330, stars: 2, pay: 8500, par: [84, 64, 40], about: 'Spare parts for a rally camp and water for the fossil hunters. The ramp opens by itself on the way in.' },
  { id: 'polar', name: 'Polar Night', plane: 'c130', zones: ['frost', 'ice'], each: 3, time: 'night', km: 5, h: 340, stars: 3, pay: 12500, par: [85, 66, 42], about: 'Two camps on the ice, in the dark. Look for the red flares.' },
  { id: 'chain', name: 'Island Lifeline', plane: 'c130', zones: ['spt', 'south', 'oak', 'meadow'], each: 2, time: 'morning', weather: 'rain', km: 4.5, h: 330, stars: 4, pay: 19000, par: [86, 68, 45], about: 'Four places in one flight, in the rain, and the last one lies high up between the mountains.' },
];
export class Airdrop {
  constructor(def, drops) {
    this.def = def;
    this.type = 'drop';
    this.title = def.name;
    this.t = 0;
    this.drops = drops.call(def.zones.map(zone), def.each);
    this.list = []; // (points of every crate that's down)
    this.away = 0; // (crates let go)
    this.all = def.zones.length * def.each;
    drops.n = drops.max = this.all;
    drops.limited = true;
  }
  get points() {
    return this.list.reduce((a, b) => a + b, 0) / Math.max(1, this.list.length);
  }
  lines() {
    const z = this.drops.zone, p = Math.round(this.points), k = this.def.par.findIndex((x) => p >= x);
    return [z ? ['Drop at', z.name] : ['Wait', 'for the last crates'], ['Crates for here', z ? String(this.def.each * (this.drops.at + 1) - this.away) : '0'], this.list.length ? ['Points', `${p} (gold ${this.def.par[0]})`, ['gold', 'silver', 'bronze'][k] || 'warn'] : ['Gold', this.def.par[0] + ' points', 'gold']];
  }
  get target() {
    return this.drops.goal();
  }
  update(dt) {
    this.t += dt;
  }
  event() {}
  dropped(g) {
    if (++this.away % this.def.each) return;
    this.drops.at++; // (on to the next place while the crates still fall)
    const z = this.drops.zone;
    if (z) g.hint(`Next: ${z.name}`, 4);
    else g.hint('All crates are out. Watch them land', 6);
  }
  crate(c, g) {
    this.list.push(c.points);
    g.toast(c.word, `${c.what}, ${c.points} points`);
    if (this.list.length < this.all) return;
    const s = Math.round(this.points), k = this.def.par.findIndex((x) => s >= x), id = 'drop-' + this.def.id, had = save.medals[id] ?? 9, W = [1, 0.6, 0.35], names = ['Gold', 'Silver', 'Bronze'], rows = [];
    const record = s > (save.best[id] || 0);
    if (record) save.best[id] = s;
    let total = 0;
    if (k >= 0) {
      const first = Math.round((this.def.pay * Math.max(0, W[k] - (W[had] || 0))) / 50) * 50, rep = Math.round((this.def.pay * W[k] * 0.14) / 50) * 50;
      if (first) rows.push([names[k] + ' medal', first]);
      rows.push(['Delivery money', rep]);
      total = first + rep;
      if (k < had) save.medals[id] = k;
    } else rows.push(['No medal this time', 0]);
    save.flights++;
    g.finish({ ok: k >= 0, title: k >= 0 ? names[k] + ' medal' : 'Delivered', sub: this.def.name, rows, total, medal: k, record, detail: [['Points', `${s} of 100`], ['Gold', `${this.def.par[0]} points`], ['Best crate', Math.max(...this.list) + ' points']], again: true });
  }
}

// ---------- airshows ----------  (the plane is lent to you)
// at: the airport with the crowd; secs: how long the show is; par: gold, silver, bronze in points
export const SHOWS = [
  { id: 'circus', name: 'Flying Circus', plane: 'stearman', at: 'KVL', time: 'golden', secs: 80, stars: 1, pay: 5500, par: [3000, 1700, 800], about: 'A biplane, a brass band and lemonade. Loop, roll and wave, just like a hundred years ago.' },
  { id: 'field', name: 'Westmoor Air Day', plane: 'spitfire', at: 'WMR', time: 'day', secs: 75, stars: 1, pay: 6000, par: [3500, 2000, 900], about: 'A grass field, a warm afternoon and a Merlin engine. Roll, loop and fly low past the crowd.' },
  { id: 'bay', name: 'Seabright Sunset Show', plane: 'f16', at: 'SBY', time: 'golden', secs: 80, stars: 2, pay: 9000, par: [4000, 2400, 1100], about: 'The whole city is watching from the waterfront, with the towers right next to the runway.' },
  { id: 'cup', name: 'Aerobatic Cup', plane: 'extra', at: 'KVL', time: 'day', secs: 70, stars: 2, pay: 9500, par: [5000, 3000, 1300], about: 'A tiny plane that can do anything. Mix your tricks: the same one twice in a row is worth less.' },
  { id: 'heavy', name: 'Big Bird Display', plane: 'b747', at: 'HLD', time: 'morning', secs: 110, stars: 3, pay: 12000, par: [2500, 1400, 600], about: 'Nobody expects a jumbo jet to do this. Low, slow and very loud.' },
  { id: 'demo', name: 'Raptor Demo', plane: 'f22', at: 'RVN', time: 'day', secs: 90, stars: 4, pay: 16000, par: [5500, 3300, 1500], about: 'The best display jet there is, in front of people who fly them for a living.' },
];
export const SHOW_R = 3600, SHOW_H = 1200, SHOW_SMOKE = 1.25; // how close to stay, how low, what smoke is worth
export class Airshow {
  constructor(def, stunts) {
    this.def = def;
    this.type = 'show';
    this.title = def.name;
    this.a = airport(def.at);
    this.t = def.secs;
    this.points = 0;
    this.started = this.inside = false;
    stunts.show = this;
  }
  lines(g) {
    const k = this.def.par.findIndex((p) => this.points >= p), next = this.def.par[k < 0 ? 2 : Math.max(0, k - 1)], name = ['gold', 'silver', 'bronze'][k < 0 ? 2 : Math.max(0, k - 1)];
    return [['Time left', fmtTime(Math.ceil(this.t)), this.t < 15 ? 'warn' : ''], ['Points', this.points.toLocaleString('en-US')], [k === 0 ? 'Gold, keep going' : name[0].toUpperCase() + name.slice(1), next.toLocaleString('en-US'), name],
      this.started && !this.inside ? ['Crowd', g.flight.pos.y - this.a.elev > SHOW_H ? 'too high to see you' : 'come back closer', 'warn'] : ['Smoke', g.smoke ? 'on, +25%' : 'off', g.smoke ? 'ahead' : 'warn']];
  }
  get target() {
    return { x: this.a.x, y: this.a.elev + 20, z: this.a.z, label: 'Crowd' };
  }
  update(dt, g) {
    const p = g.flight.pos, was = this.inside;
    this.inside = Math.hypot(p.x - this.a.x, p.z - this.a.z) < SHOW_R && p.y - this.a.elev < SHOW_H;
    if (this.inside) this.started = true;
    if (was && !this.inside) g.stunts.pay(g); // (what you did in front of them still counts)
    if (!this.started) return;
    if ((this.t -= dt) > 0) return;
    this.t = 0;
    g.stunts.pay(g);
    const n = this.points, k = this.def.par.findIndex((x) => n >= x), id = 'show-' + this.def.id, had = save.medals[id] ?? 9, W = [1, 0.6, 0.35], names = ['Gold', 'Silver', 'Bronze'], rows = [];
    const record = n > (save.best[id] || 0);
    if (record) save.best[id] = n;
    let total = 0;
    if (k >= 0) {
      const first = Math.round((this.def.pay * Math.max(0, W[k] - (W[had] || 0))) / 50) * 50, rep = Math.round((this.def.pay * W[k] * 0.14) / 50) * 50;
      if (first) rows.push([names[k] + ' medal', first]);
      rows.push(['Display fee', rep]);
      total = first + rep;
      if (k < had) save.medals[id] = k;
    } else rows.push(['No medal this time', 0]);
    save.flights++;
    g.finish({ ok: k >= 0, title: k >= 0 ? names[k] + ' medal' : 'The show is over', sub: this.def.name, rows, total, medal: k, record, detail: [['Points', n.toLocaleString('en-US')], ['Gold', this.def.par[0].toLocaleString('en-US')], ['Best trick', this.best ? `${this.best.name}, ${this.best.n.toLocaleString('en-US')}` : '']], again: true });
  }
  event() {}
  // a row of tricks is done
  score(n, names) {
    this.points += n;
    if (!this.best || n > this.best.n) this.best = { n, name: names[0] || 'Low pass' };
  }
}

// ---------- stunts ----------
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
// Everything daring adds to a pot with a multiplier; it's paid out when things calm down.
export class Stunts {
  constructor() {
    this.reset();
  }
  reset() {
    this.pot = 0;
    this.mult = 1;
    this.quiet = 0;
    this.names = {};
    this.last = '';
    this.spin = this.loop = 0;
    this.was = false;
    this.lowT = 0;
    this.stale = {};
    this.knife = this.close = this.under = this.fastT = this.side = 0;
    this.lowOn = false;
    this.bd = undefined;
    this.show = null; // (in an airshow the tricks earn points instead of money)
  }
  add(name, value, g, once = true) {
    // the same trick over and over pays less and less (until you do something else for a while)
    if (once) (value *= 0.55 ** (this.stale[name] || 0)), (this.stale[name] = (this.stale[name] || 0) + 1);
    this.pot += value;
    this.quiet = 0;
    if (once) {
      this.mult = Math.min(5, this.mult + 0.5);
      this.names[name] = (this.names[name] || 0) + 1;
      (save.tricks ||= {})[name] = (save.tricks[name] || 0) + 1;
      g.sound.tick();
    }
    this.last = name;
  }
  update(dt, g) {
    const f = g.flight, p = f.pos, big = 1 + Math.min(1.5, g.model.kit.length / 50);
    if (f.onGround || g.crashed) {
      if (this.pot) this.bank(g);
      return;
    }
    for (const k in this.stale) this.stale[k] = Math.max(0, this.stale[k] - dt / 40);
    const agl = f.height, v = f.speed / g.spec.fast;
    // low and fast
    if (agl < 45 && f.speed > g.spec.approach * 1.35 && f.gear < 0.5 + (g.spec.fixedGear ? 1 : 0)) {
      this.lowT += dt;
      if (this.lowT > 1.2) this.add('Low pass', 34 * big * dt * (agl < 18 ? 1.9 : 1), g, false);
      if (this.lowT > 1.2 && !this.lowOn) (this.lowOn = true), (this.mult = Math.min(5, this.mult + 0.5));
    } else (this.lowT = 0), (this.lowOn = false);
    // rolls and loops (added up from how you turn)
    const right = A.set(1, 0, 0).applyQuaternion(f.quat), over = B.set(0, 1, 0).applyQuaternion(f.quat), ang = Math.atan2(right.y, over.y);
    if (this.was) {
      const turn = wrap(ang - this.ang);
      this.spin = Math.abs(f.roll) > 0.3 && Math.abs(turn) < 0.6 && Math.sign(turn) !== Math.sign(f.roll) ? this.spin + Math.abs(turn) : Math.max(0, this.spin - dt * 3);
      const up = Math.asin(clamp(f.forward(C).dot(this.over), -1, 1));
      this.loop = f.pitch > 0.4 && Math.abs(f.roll) < 0.35 ? this.loop + up : Math.max(0, this.loop - dt * 4);
    }
    (this.over ||= new THREE.Vector3()).copy(over);
    this.ang = ang;
    this.was = true;
    if (this.spin > 6.1) (this.spin = 0), this.add('Barrel roll', 130 * big, g);
    if (this.loop > 6.1) (this.loop = 0), this.add('Loop', 260 * big, g);
    // knife edge: on the side, low
    this.knife = Math.abs(f.bank) > 1.15 && agl < 160 ? (this.knife || 0) + dt : 0;
    if (this.knife > 1.4) (this.knife = -3), this.add('Knife edge', 160 * big, g);
    // close to something tall
    this.close = Math.max(0, (this.close || 0) - dt);
    if (!this.close && f.speed > g.spec.approach) {
      for (const o of g.scenery.solids.near(p.x, p.z)) {
        if (o.top - surfaceAt(o.x, o.z) < 22 || p.y > o.top) continue;
        const dx = p.x - o.x, dz = p.z - o.z, d = Math.max(Math.abs(dx * o.c - dz * o.s) - o.w, Math.abs(dx * o.s + dz * o.c) - o.d);
        if (d > 0 && d < 26 + g.model.kit.span / 2) {
          this.close = 1.6;
          this.add('Near miss', 110 * big, g);
          break;
        }
      }
    }
    // under the red bridge
    const bd = g.bridge.distance(p.x, p.z);
    if (this.bd !== undefined && Math.hypot(p.x - BRIDGE.x, p.z - BRIDGE.z) < 480 && p.y < 62) {
      const [nx, nz] = hdgDir(BRIDGE.hdg), side = Math.sign((p.x - BRIDGE.x) * nx + (p.z - BRIDGE.z) * nz);
      if (this.side && side !== this.side && !this.under) (this.under = 8), this.add('Under the bridge', 600 * big, g);
      this.side = side;
    } else this.side = 0;
    this.bd = bd;
    this.under = Math.max(0, (this.under || 0) - dt);
    if (v > 0.97 && !this.fastT) (this.fastT = 45), this.add('Flat out', 60 * big, g);
    this.fastT = Math.max(0, (this.fastT || 0) - dt);

    this.quiet += dt;
    if (this.pot && this.quiet > 3.2) this.bank(g);
  }
  // (now, even if it isn't quiet yet)
  pay(g) {
    if (this.pot) this.bank(g);
  }
  bank(g) {
    const n = Math.round(Math.min(this.pot * this.mult, 3500) / 5) * 5;
    if (this.show) {
      const p = Math.round((this.pot * this.mult * (g.smoke ? SHOW_SMOKE : 1)) / 10) * 10, list = Object.entries(this.names);
      if (p >= 50) {
        this.show.score(p, list.length ? [list.map(([k]) => k).slice(0, 2).join(' + ')] : []);
        g.toast(`+${p.toLocaleString('en-US')} points`, list.map(([k, c]) => (c > 1 ? `${k} ×${c}` : k)).join('  ·  ') || this.last, 'pay');
      }
    } else if (n >= 60) {
      earn(n);
      g.toast(`+${money(n)}`, Object.entries(this.names).map(([k, c]) => (c > 1 ? `${k} ×${c}` : k)).join('  ·  ') || this.last, 'pay');
      g.sound.cash();
    }
    this.pot = 0;
    this.mult = 1;
    this.names = {};
  }
}

// ---------- finding places ----------
export function discover(g) {
  const p = g.flight.pos;
  for (const l of LANDMARKS) {
    if (save.found.includes(l.id) || Math.hypot(p.x - l.x, p.z - l.z) > 1100 || p.y - surfaceAt(l.x, l.z) > 900) continue;
    save.found.push(l.id);
    earn(2500);
    g.toast(l.name, `Discovered: ${save.found.filter((f) => !f.startsWith('ap-')).length} of ${LANDMARKS.length} landmarks   +$2,500`, 'find');
    g.sound.cash();
  }
}
export function firstVisit(a, g) {
  const id = 'ap-' + a.id;
  if (save.found.includes(id)) return;
  save.found.push(id);
  store();
  if (a.id === 'HLD') return;
  earn(1500);
  g.toast(a.name, 'First landing here   +$1,500', 'find');
}

// ---------- the rings, the landing guide and the beam over the target ----------
export class Markers {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    const ring = new THREE.TorusGeometry(1, 0.035, 8, 48);
    const mat = (c, k, o = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), transparent: o < 1, opacity: o, fog: false });
    this.rings = [mat(0xffa53c, 5), mat(0xffffff, 1.6, 0.75), mat(0xffffff, 1.0, 0.4)].map((m) => {
      const r = new THREE.Mesh(ring, m);
      r.visible = false;
      this.group.add(r);
      return r;
    });
    // the way down to the runway: a row of frames on a 3 degree slope
    const f = new THREE.BufferGeometry(), v = [], q = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d);
    const W = 1, H = 0.62, t = 0.035;
    const P = (x, y) => [x, y, 0];
    q(P(-W, -H), P(-W + t, -H), P(-W + t, -H + 0.3), P(-W, -H + 0.3)); q(P(-W, -H), P(-W + 0.3, -H), P(-W + 0.3, -H + t), P(-W, -H + t));
    q(P(W - t, -H), P(W, -H), P(W, -H + 0.3), P(W - t, -H + 0.3)); q(P(W - 0.3, -H), P(W, -H), P(W, -H + t), P(W - 0.3, -H + t));
    q(P(-W, H - 0.3), P(-W + t, H - 0.3), P(-W + t, H), P(-W, H)); q(P(-W, H - t), P(-W + 0.3, H - t), P(-W + 0.3, H), P(-W, H));
    q(P(W - t, H - 0.3), P(W, H - 0.3), P(W, H), P(W - t, H)); q(P(W - 0.3, H - t), P(W, H - t), P(W, H), P(W - 0.3, H));
    f.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    this.path = new THREE.InstancedMesh(f, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.5, 1.9), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }), 14);
    this.path.frustumCulled = false;
    this.path.visible = false;
    this.group.add(this.path);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16, 1, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: 'varying float vY; void main(){ gl_FragColor = vec4( vec3( 1.0, 0.55, 0.2 ) * 0.7 * pow( 1.0 - vY, 2.0 ), 1.0 ); }',
    }));
    this.beam.visible = false;
    this.group.add(this.beam);
    this.t = 0;
  }
  hide() {
    for (const r of this.rings) r.visible = false;
    this.path.visible = this.beam.visible = false;
  }
  // e: the runway end the landing helper picked (landing.js), or null
  update(dt, g, mission, target, e) {
    this.t += dt;
    const p = g.flight.pos;
    if (mission && mission.type === 'race') {
      this.rings.forEach((r, k) => {
        const q = mission.gates[mission.i + k];
        r.visible = !!q;
        if (!q) return;
        r.position.set(q.x, q.y, q.z);
        r.rotation.set(0, -q.hdg, 0);
        const d = r.position.distanceTo(g.camera.position), s = q.r * (k ? 1 : 1 + 0.03 * Math.sin(this.t * 5));
        r.scale.set(s, s, s * Math.max(1, d / 2500));
      });
    } else for (const r of this.rings) r.visible = false;
    const d = target ? Math.hypot(target.x - p.x, target.z - p.z) : 0;
    this.beam.visible = !!target && !(mission && mission.type === 'race') && d > 2600;
    if (this.beam.visible) {
      this.beam.position.set(target.x, target.y, target.z);
      const w = Math.max(8, d * 0.0032);
      this.beam.scale.set(w, 1700 + d * 0.05, w);
    }
    this.path.visible = !!e && !g.flight.onGround && Math.hypot(e.x - p.x, e.z - p.z) < 14000;
    if (!this.path.visible) return;
    const m = new THREE.Matrix4(), rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -e.hdg);
    for (let k = 0; k < 14; k++) {
      const u = 500 + k * 480, y = e.y + (u + aim(e)) * SLOPE + 4, s = 34 + k * 1.6;
      const x = e.x - e.dx * u, z = e.z - e.dz * u, near = Math.hypot(x - p.x, y - p.y, z - p.z);
      const past = (p.x - x) * e.dx + (p.z - z) * e.dz > 0, hide = past || near < 60 || surfaceAt(x, z) > y - 20;
      m.compose(new THREE.Vector3(x, y, z), rot, new THREE.Vector3(s, s, s).multiplyScalar(hide ? 0.0001 : 1));
      this.path.setMatrixAt(k, m);
    }
    this.path.instanceMatrix.needsUpdate = true;
  }
}
export { FLEET, byId };
