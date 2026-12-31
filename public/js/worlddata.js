// The map of the Halden Isles: where the islands, airports, towns, roads and landmarks are.
// Used by the game AND by tools/make-world.mjs (which builds the terrain from it), so run
// `node tools/make-world.mjs` again after moving anything here.
// Meters. +x = east, -z = north, (0, 0) = the middle of the map. Headings: degrees clockwise from north.

export const MAP_N = 2048; // heightmap points per side
export const MAP_CELL = 32; // meters between them
export const MAP_SIZE = MAP_N * MAP_CELL; // 65.5 km
export const MAP_HALF = MAP_SIZE / 2;

const km = (x) => x * 1000;

// ---------- islands ----------
export const ISLANDS = [
  { id: 'halden', name: 'Halden', x: km(-1), z: km(0.8), rx: km(18), rz: km(15.2), rot: 0.12, biome: 'temperate', label: [-3, 1.2] },
  { id: 'frostholm', name: 'Frostholm', x: km(-20.5), z: km(-22), rx: km(7.6), rz: km(5.6), rot: 0.35, biome: 'arctic', label: [-21, -24] },
  { id: 'ember', name: 'Mount Ember', x: km(22), z: km(-16), rx: km(4.9), rz: km(4.6), rot: 0, biome: 'volcanic', label: [22, -19.6] },
  { id: 'mesa', name: 'Red Mesa', x: km(-21), z: km(19.5), rx: km(8.6), rz: km(6.4), rot: -0.25, biome: 'desert', label: [-21.5, 15.8] },
  // the Coral Keys: a chain of low sandy islands with lagoons
  { id: 'keys', name: 'Coral Keys', x: km(18.5), z: km(20.5), rx: km(3.1), rz: km(1.5), rot: -0.5, biome: 'tropical', label: [20, 17] },
  { id: 'keys2', x: km(23.4), z: km(17.6), rx: km(1.9), rz: km(1.0), rot: -0.9, biome: 'tropical' },
  { id: 'keys3', x: km(14.6), z: km(23.8), rx: km(1.6), rz: km(0.9), rot: -0.3, biome: 'tropical' },
  { id: 'keys4', x: km(23.0), z: km(23.2), rx: km(1.3), rz: km(1.0), rot: 0.4, biome: 'tropical' },
  { id: 'keys5', x: km(26.6), z: km(20.4), rx: km(1.0), rz: km(0.7), rot: 0.2, biome: 'tropical' },
  { id: 'gannet', name: 'Gannet Rock', x: km(4), z: km(-21.5), rx: km(1.2), rz: km(0.8), rot: 0.5, biome: 'temperate', rocky: true, label: [4, -23.2] },
  { id: 'isle1', x: km(20.5), z: km(1.5), rx: km(1.7), rz: km(1.1), rot: 1.0, biome: 'temperate' },
  { id: 'isle2', x: km(-23.5), z: km(1.0), rx: km(1.8), rz: km(1.4), rot: 0.2, biome: 'temperate' },
];

// ---------- airports ----------
// rwy: runways as [x offset, z offset (along / across the first runway), heading, length, width]
// side: which side of the main runway the buildings are on (1 = right of the heading, -1 = left)
// elev: its height (m), if it shouldn't follow the land; tight: keep the cliffs or the beach close to it
export const AIRPORTS = [
  { id: 'HLD', name: 'Halden International', x: km(6.2), z: km(5.2), hdg: 70, len: 4000, wid: 60, side: -1, size: 3, second: { across: 620, along: 300, len: 2800, wid: 45 } },
  { id: 'SBY', name: 'Seabright City', x: km(14.15), z: km(-2.4), hdg: 5, len: 1700, wid: 45, side: 1, size: 2, tight: true },
  { id: 'KVL', name: 'Kestrel Valley', x: km(-6.4), z: km(-4.3), hdg: 100, len: 1300, wid: 30, side: 1, size: 1, elev: 420 },
  { id: 'WMR', name: 'Westmoor Field', x: km(-13.2), z: km(4.6), hdg: 40, len: 1200, wid: 30, side: -1, size: 1 },
  { id: 'RVN', name: 'Fort Raven Air Base', x: km(-22.6), z: km(21.2), hdg: 75, len: 3200, wid: 55, side: -1, size: 2, military: true },
  { id: 'FRO', name: 'Frostholm', x: km(-22.2), z: km(-20.6), hdg: 120, len: 2200, wid: 45, side: 1, size: 2 },
  { id: 'EMB', name: 'Ember Strip', x: km(20.6), z: km(-12.75), hdg: 95, len: 1100, wid: 28, side: 1, size: 1, tight: true },
  { id: 'COR', name: 'Coral Keys', x: km(18.5), z: km(20.6), hdg: 62, len: 1900, wid: 40, side: 1, size: 2, tight: true },
  { id: 'SPT', name: 'Southport International', x: km(-4.75), z: km(13), hdg: 70, len: 3600, wid: 60, side: -1, size: 3, elev: 34 },
  { id: 'NHV', name: 'Northaven', x: km(6.5), z: km(-8.5), hdg: 30, len: 2200, wid: 45, side: 1, size: 2, elev: 115 },
  { id: 'EGL', name: 'Eagle Ridge', x: km(-13), z: km(-4.5), hdg: 160, len: 900, wid: 26, side: 1, size: 1, elev: 547 },
  { id: 'TAB', name: 'Tabletop Mesa', x: km(-15.75), z: km(17.5), hdg: 80, len: 1700, wid: 40, side: 1, size: 2, elev: 342, tight: true },
  { id: 'GLB', name: 'Glacier Bay', x: km(-16.25), z: km(-19.75), hdg: 80, len: 1500, wid: 35, side: 1, size: 1, elev: 27 },
  { id: 'GAN', name: 'Gannet Rock', x: km(4), z: km(-21.3), hdg: 110, len: 900, wid: 26, side: -1, size: 1, elev: 93, tight: true },
  { id: 'SKU', name: 'Skua Island', x: km(-24.55), z: km(1.5), hdg: 130, len: 1000, wid: 28, side: -1, size: 1, elev: 7, tight: true },
  { id: 'TRN', name: 'Tern Island', x: km(20.6), z: km(2.35), hdg: 120, len: 1100, wid: 28, side: -1, size: 1, elev: 8, tight: true },
];

// ---------- the aircraft carrier ----------
// Its deck as [right, forward] in meters from the middle of the ship. The landing deck starts at
// `start` and is turned to the left, so a plane that misses the cables can fly on past the bow.
export const DECK = [[-23, -166], [24, -166], [28, -150], [37, -130], [38, -104], [38, 62], [34, 82], [25, 102], [20, 130], [17, 166], [-14, 166], [-17, 130], [-21, 100], [-41, 82], [-42, 36], [-40, -10], [-35, -44], [-26, -120]];
export const CARRIER = { id: 'SHIP', name: 'HVS Valiant', number: '90', ship: true, x: km(8), z: km(20.5), hdg: 12, elev: 19.6, len: 240, wid: 26, side: 1, size: 0, start: [8, -163], turn: 8.5 };
CARRIER.at = (u, v) => {
  // a spot on the ship: u forward, v to the right
  const h = (CARRIER.hdg * Math.PI) / 180, dx = Math.sin(h), dz = -Math.cos(h);
  return [CARRIER.x + dx * u - dz * v, CARRIER.z + dz * u + dx * v];
};
{
  const deg = CARRIER.hdg - CARRIER.turn, h = (deg * Math.PI) / 180, [x0, z0] = CARRIER.at(CARRIER.start[1], CARRIER.start[0]), L = CARRIER.len;
  CARRIER.runways = [{ cx: x0 + (Math.sin(h) * L) / 2, cz: z0 - (Math.cos(h) * L) / 2, x0, z0, hdg: deg, len: L, wid: CARRIER.wid, name1: 'deck', name2: 'deck' }];
}
// is this spot on the flight deck?
export function onShip(x, z) {
  x -= CARRIER.x;
  z -= CARRIER.z;
  if (x * x + z * z > 30000) return false;
  const h = (CARRIER.hdg * Math.PI) / 180, c = Math.cos(h), s = Math.sin(h), u = x * s - z * c, v = x * c + z * s;
  let is = false;
  for (let i = 0, j = DECK.length - 1; i < DECK.length; j = i++) {
    const [vi, ui] = DECK[i], [vj, uj] = DECK[j];
    if (ui > u !== uj > u && v < ((vj - vi) * (u - ui)) / (uj - ui) + vi) is = !is;
  }
  return is;
}
export const PLACES = [...AIRPORTS, CARRIER]; // everywhere you can land

// ---------- helipads ----------  small round places only a helicopter, the V-22 or the F-35B can land on (pads.js)
export const PADS = [
  { id: 'P-HOS', name: 'Seabright Hospital', sign: 'SEABRIGHT HOSPITAL', kind: 'hospital', x: km(9.5), z: km(-0.55), r: 11 },
  { id: 'P-RIG', name: 'Kraken Platform', sign: 'KRAKEN', kind: 'rig', x: km(24.8), z: km(8.2), r: 12 },
  { id: 'P-HUT', name: 'Eagle Hut', sign: 'EAGLE HUT', kind: 'hut', x: km(-6.22), z: km(-8.36), r: 9.5 },
  { id: 'P-SHD', name: 'South Head', sign: 'SOUTH HEAD', kind: 'light', x: km(5.585), z: km(10.468), r: 10 },
  { id: 'P-ICE', name: 'Glacier Camp', sign: 'GLACIER CAMP', kind: 'ice', x: km(-19.6), z: km(-23.6), r: 10 },
];
// the pad at this spot, if there is one
export function padAt(x, z) {
  for (const p of PADS) {
    const dx = x - p.x, dz = z - p.z;
    if (dx < 14 && dx > -14 && dz < 14 && dz > -14 && dx * dx + dz * dz < p.r * p.r) return p;
  }
  return null;
}

// ---------- docks ----------  a pier, a floating platform and a lane of orange buoys, for planes on floats (docks.js)
// hdg: straight out to sea; len: how long the pier is, until the water is deep enough
export const DOCKS = [
  { id: 'W-SBY', name: 'Seabright Harbour', x: 12700, z: 1020, hdg: 165, len: 30 },
  { id: 'W-TRN', name: 'Tern Bay', x: 19700, z: 2140, hdg: 240, len: 36 },
  { id: 'W-PAL', name: 'Palm Bay', x: 18840, z: 18460, hdg: 330, len: 92 },
  { id: 'W-ALD', name: 'South Beach', x: -540, z: 16160, hdg: 90, len: 30 },
  { id: 'W-WES', name: 'Westmoor Beach', x: -17160, z: 5800, hdg: 270, len: 62 },
  { id: 'W-SKU', name: 'Skua Cove', x: -24180, z: 2180, hdg: 240, len: 30 },
  { id: 'W-RED', name: 'Red Sands', x: -18080, z: 13440, hdg: 0, len: 86 },
  { id: 'W-RAV', name: 'Raven Fjord', x: -2540, z: -11040, hdg: 330, len: 30 },
  { id: 'W-FRO', name: 'Frost Bay', x: -19380, z: -16700, hdg: 165, len: 56 },
  { id: 'W-CIN', name: 'Cinder Bay', x: 22220, z: -11460, hdg: 240, len: 74 },
];
for (const d of DOCKS) {
  const h = (d.hdg * Math.PI) / 180, dx = Math.sin(h), dz = -Math.cos(h);
  d.at = (u, v) => [d.x + dx * u - dz * v, d.z + dz * u + dx * v]; // u meters out to sea, v to the right
  d.uv = (x, z) => [(x - d.x) * dx + (z - d.z) * dz, (z - d.z) * dx - (x - d.x) * dz];
  [d.ex, d.ez] = d.at(d.len + 4, 0); // the platform
}
// the dock you're at (r: how far from the platform still counts)
export const dockAt = (x, z, r = 65) => DOCKS.find((d) => Math.abs(x - d.ex) < r && Math.abs(z - d.ez) < r && Math.hypot(x - d.ex, z - d.ez) < r) || null;
// would a floating plane bump into the pier here?
export function dockBlocks(x, z) {
  const d = dockAt(x, z, 130);
  if (!d) return false;
  const [u, v] = d.uv(x, z);
  return u < d.len + 14.5 && Math.abs(v) < (u > d.len - 6 ? 15.5 : 8.5);
}

// ---------- towns ----------  r: radius (m); kind: what gets built
export const TOWNS = [
  { name: 'Seabright', x: km(11.6), z: km(-1.2), r: 1900, kind: 'city' },
  { name: 'Aldermouth', x: km(1.2), z: km(9.3), r: 900, kind: 'town' },
  { name: 'Westmoor', x: km(-11.3), z: km(6.3), r: 750, kind: 'town' },
  { name: 'Fernhollow', x: km(-5.2), z: km(3.6), r: 600, kind: 'town' },
  { name: 'Kestrel', x: km(-7.9), z: km(-3.5), r: 420, kind: 'alpine' },
  { name: 'Oakridge', x: km(3.6), z: km(1.2), r: 550, kind: 'town' },
  { name: 'Northaven', x: km(8.1), z: km(-8.2), r: 550, kind: 'town' },
  { name: 'Frostholm Harbour', x: km(-20.2), z: km(-19.0), r: 420, kind: 'arctic' },
  { name: 'Raven Junction', x: km(-19.3), z: km(20.3), r: 520, kind: 'desert' },
  { name: 'Palm Bay', x: km(19.8), z: km(19.55), r: 420, kind: 'tropical' },
  { name: 'Cinder Bay', x: km(22.2), z: km(-12.6), r: 330, kind: 'tropical' },
];

// ---------- roads (through these points, smoothly) ----------
export const ROADS = [
  { w: 16, pts: [[11.0, 0.3], [9.4, 2.2], [7.4, 3.6], [5.4, 4.2], [3.4, 5.6], [1.6, 8.4], [1.2, 9.3]] }, // Seabright - airport - Aldermouth
  { w: 12, pts: [[1.2, 9.3], [-1.6, 8.2], [-4.4, 6.4], [-7.6, 6.9], [-11.3, 6.3], [-13.8, 5.6]] }, // Aldermouth - Westmoor
  { w: 12, pts: [[5.4, 4.2], [4.4, 2.6], [3.6, 1.2], [0.6, 1.6], [-2.4, 2.8], [-5.2, 3.6], [-8.4, 4.6], [-11.3, 6.3]] }, // Oakridge - Fernhollow - Westmoor
  { w: 12, pts: [[11.2, -2.4], [10.2, -4.6], [9.0, -6.6], [8.1, -8.2]] }, // Seabright - Northaven
  { w: 10, pts: [[-5.2, 3.6], [-6.6, 1.4], [-8.6, -0.4], [-8.8, -2.2], [-7.9, -3.5]] }, // up to Kestrel
  { w: 12, pts: [[-19.3, 20.3], [-20.4, 21.9], [-22.0, 22.6], [-24.4, 21.8]] },
  { w: 12, pts: [[-19.3, 20.3], [-17.6, 19.2], [-16.0, 18.4]] },
  { w: 10, pts: [[-20.2, -19.0], [-21.4, -19.5], [-23.4, -19.2]] },
  { w: 12, pts: [[-4.4, 6.4], [-5.3, 8.2], [-5.5, 10.0], [-5.2, 11.6]] }, // to Southport International
  { w: 10, pts: [[8.1, -8.2], [7.6, -8.0], [7.08, -8.16]] }, // Northaven - its airport
];

// ---------- water inside the land: [x, z, half width] along a line, all at sea level ----------
export const FJORDS = [
  // Raven Fjord: from the north coast deep into the mountains (the red bridge is near its mouth)
  { id: 'main', wall: 1.15, pts: [[2.6, -17.5, 900], [2.0, -14.6, 620], [0.6, -12.4, 520], [0.9, -10.2, 470], [-0.9, -8.4, 440], [-0.6, -6.6, 400], [-2.4, -5.2, 330]] },
  { id: 'west', wall: 1.0, pts: [[-9.5, -16.5, 900], [-9.0, -13.4, 560], [-10.6, -11.2, 460], [-10.0, -9.2, 380], [-11.6, -7.6, 280]] },
  { id: 'arm', wall: 1.0, pts: [[0.7, -11.4, 480], [-2.0, -11.4, 400], [-4.0, -12.6, 340], [-5.6, -12.0, 260]] },
  // the river from the hills to the south coast, and the bay by the city
  { id: 'river', wall: 0.12, river: true, pts: [[-2.4, -5.2, 240], [-1.8, -3.0, 95], [-0.2, -0.8, 85], [-0.9, 1.8, 90], [0.4, 4.4, 95], [-0.3, 6.6, 110], [0.3, 9.0, 130], [0.0, 11.5, 190], [0.3, 13.6, 330], [0.2, 17.5, 1000]] },
  { id: 'bay', wall: 0.1, river: true, pts: [[17.6, 2.2, 1900], [15.5, 1.9, 1250], [13.2, 1.7, 700], [11.4, 1.6, 330]] },
];

// the big red suspension bridge over the mouth of the main fjord: middle, and the way you fly under it
export const BRIDGE = { x: km(1.42), z: km(-13.3), hdg: 212, half: 520 };

// a narrow canyon through the red mesas, deep enough to race through: middle line and half width
export const CANYON = { floor: 16, pts: [[-14.2, 16.4, 130], [-16.0, 16.9, 95], [-17.2, 15.9, 90], [-18.4, 16.6, 85], [-18.9, 17.9, 90], [-20.3, 17.6, 85], [-21.4, 16.4, 90], [-23.0, 16.9, 95], [-24.0, 18.2, 100], [-25.8, 18.0, 110], [-27.6, 17.0, 150]] };

// ---------- the launch site ----------  a rocket goes up every few minutes, and its first stage comes back (rocket.js)
// land: the round pad where it comes down; hall: where it's put together; down: which way it flies
export const LAUNCH = { x: km(-25.1), z: km(16.7), land: { x: km(-24.72), z: km(17.08), r: 32 }, hall: { x: km(-24.76), z: km(16.44) }, down: [-0.94, 0.341] };

// ---------- things to look for ----------
export const LANDMARKS = [
  { id: 'bridge', name: 'Raven Bridge', x: BRIDGE.x, z: BRIDGE.z },
  { id: 'volcano', name: 'Mount Ember crater', x: km(22), z: km(-16) },
  { id: 'canyon', name: 'Serpent Canyon', x: km(-18.6), z: km(17.2) },
  { id: 'peak', name: 'Halden Peak', x: km(-6), z: km(-9.3) },
  { id: 'light1', name: 'Gannet Light', x: km(4.2), z: km(-21.6), light: true },
  { id: 'light2', name: 'South Head Light', x: km(5.6), z: km(11.6), light: true },
  { id: 'windfarm', name: 'Westmoor wind farm', x: km(-14.8), z: km(1.2) },
  { id: 'arch', name: 'Coral lagoon', x: km(21.2), z: km(20.6) },
  { id: 'glacier', name: 'Frostholm glacier', x: km(-19.6), z: km(-23.6) },
  { id: 'launch', name: 'Red Mesa launch site', x: LAUNCH.x, z: LAUNCH.z },
];

export const rad = (deg) => (deg * Math.PI) / 180;
// unit vector for a heading, as [x, z]
export const hdgDir = (deg) => [Math.sin(rad(deg)), -Math.cos(rad(deg))];

// a smooth line through points [x, z, ...] (Catmull-Rom), as points about every `step` meters
export function smoothLine(pts, step = 60) {
  const out = [];
  const dim = pts[0].length;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const v = [];
      for (let c = 0; c < dim; c++) {
        v.push(0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t));
      }
      out.push(v);
    }
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}
// road / fjord points are in km: turn them into meters
export const lineMeters = (l) => l.pts.map((p) => [p[0] * 1000, p[1] * 1000, ...p.slice(2)]);

// every runway of an airport: { cx, cz, hdg, len, wid, name1, name2 }
export function runways(a) {
  const [dx, dz] = hdgDir(a.hdg);
  const rx = -dz, rz = dx; // to the right of the heading
  const num = (h) => String(Math.round((((h % 360) + 360) % 360) / 10) || 36).padStart(2, '0');
  const list = [{ cx: a.x, cz: a.z, hdg: a.hdg, len: a.len, wid: a.wid, name1: num(a.hdg), name2: num(a.hdg + 180) }];
  if (a.second) {
    const s = a.second;
    list.push({ cx: a.x + dx * s.along + rx * s.across, cz: a.z + dz * s.along + rz * s.across, hdg: a.hdg, len: s.len, wid: s.wid, name1: num(a.hdg) + 'R', name2: num(a.hdg + 180) + 'L' });
    list[0].name1 += 'L';
    list[0].name2 += 'R';
  }
  return list;
}

// the street grid of a town at a spot: which block (i, j), and is it a street?
export function townGrid(t, x, z) {
  const a = (t.name.length * 0.7) % 1.5, c = Math.cos(a), s = Math.sin(a), B = t.kind === 'city' ? 150 : 95, w = t.kind === 'city' ? 26 : 15;
  const u = (x - t.x) * c + (z - t.z) * s, v = -(x - t.x) * s + (z - t.z) * c;
  const i = Math.floor(u / B), j = Math.floor(v / B);
  return { i, j, a, B, w, street: u - i * B < w || v - j * B < w };
}

// The way in to a runway end: how far out it goes and how far to the side of it (x, z) is, or null
export function approach(x, z, far = 2600) {
  for (const a of AIRPORTS) {
    if (Math.abs(x - a.x) > far + 3000 || Math.abs(z - a.z) > far + 3000) continue;
    for (const r of runways(a)) {
      const [dx, dz] = hdgDir(r.hdg), u = (x - r.cx) * dx + (z - r.cz) * dz, v = Math.abs((x - r.cx) * -dz + (z - r.cz) * dx), out = Math.abs(u) - r.len / 2;
      if (out > 0 && out < far) return { a, r, end: Math.sign(u), out, side: v };
    }
  }
  return null;
}
