// Builds the Halden Isles (JetVibe's world) from public/js/worlddata.js:
//   node tools/make-world.mjs [folder for pictures]
//   node tools/make-world.mjs <folder with the last world_color.png> --add=SPT,NHV
//     only puts these new airports (and new roads) into the world there is; the rest stays as it was
// Writes
//   public/world/height.bin   the terrain heights (2048 x 2048, 32 m apart), compressed
//   public/world/cover.bin    how many trees grow where, and which kind of land it is, compressed
//   <folder>/world_color.png  the ground's colours seen from above (4096 x 4096, 16 m apart):
//                             fields, forests, beaches, rock, snow, towns. the readme explains how
//                             it becomes public/world/color.webp
//   <folder>/world_preview.png  a small shaded map for checking
//
// Steps: island shapes (warped, with bays and headlands) -> hills, mountains, volcano, mesas ->
// fjords and the canyon -> half a million water droplets wearing the mountains down -> rivers,
// airports and towns levelled -> trees -> colours.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker, isMainThread, workerData } from 'node:worker_threads';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import * as W from '../public/js/worlddata.js';
import { rng, perlin, fbm, ridged, clamp, ss, mix, smin, smax } from '../public/js/worldnoise.js';
import { makePainter, alongLine, roadMap } from '../public/js/groundpaint.js';

const N = W.MAP_N, CELL = W.MAP_CELL, HALF = W.MAP_HALF, SEED = 7731;
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'world');
const PICS = process.argv[2] || '.';
const ADD = (process.argv.find((a) => a.startsWith('--add=')) || '').slice(6).split(',').filter(Boolean);
const FAST = process.argv.includes('--fast'); // fewer droplets, no colour picture: for trying things out
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);

const BIOME = { temperate: 0, arctic: 1, volcanic: 2, desert: 3, tropical: 4 };
// the maps are shared between threads, so the noise and the colours can use all the processor's cores
const shared = isMainThread ? {} : workerData.shared;
const grid = (name, Type) => new Type((shared[name] ||= new SharedArrayBuffer(N * N * Type.BYTES_PER_ELEMENT)));
const H = grid('H', Float32Array); // heights (m)
const SD = grid('SD', Float32Array); // meters inland (negative: out at sea)
const BIO = grid('BIO', Uint8Array);
const MTN = grid('MTN', Float32Array); // 0..1: how mountainous
const ROAD = grid('ROAD', Float32Array); // meters to the nearest road
const TREES = grid('TREES', Uint8Array);
const FARM = grid('FARM', Float32Array); // 0..1: farmland
const PAVED = grid('PAVED', Uint8Array); // airport ground
const ERO = grid('ERO', Float32Array); // the heights while the water works on them
const COLORS = 4096; // the size of the colour picture
const RGB = new Uint8Array((shared.RGB ||= new SharedArrayBuffer(FAST ? 4 : COLORS * COLORS * 3)));
async function onAllCores(job, rows) {
  const n = Math.max(1, Math.min(12, os.cpus().length - 3)), size = 32; // rows are dealt out in turns, so everyone has the same work
  await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { shared, job, rows, k, n, size }, argv: process.argv.slice(2) });
    w.on('error', no);
    w.on('exit', ok);
  })));
}
const at = (x, y) => (y < 0 ? 0 : y >= N ? N - 1 : y) * N + (x < 0 ? 0 : x >= N ? N - 1 : x);
const wx = (i) => i * CELL - HALF;

// ---------- 1. the islands and their hills ----------
const MOUNTAINS = [
  // [x, z, rx, rz (km), rot, height, base]
  [-4.6, -8.8, 12.2, 6.4, 0.05, 1500, 260],
  [-13.6, -3.8, 4.6, 4.4, 0.5, 720, 120],
  [10.2, -7.6, 3.6, 3.4, -0.3, 420, 70],
];
function islandRow(j) {
  for (let i = 0; i < N; i++) {
    const x = wx(i), z = wx(j), k = j * N + i;
    const qx = x + 4200 * fbm(x, z, 10500, 4, SEED + 1) + 1500 * fbm(x, z, 3400, 3, SEED + 9) + 260 * fbm(x, z, 1500, 3, SEED + 2);
    const qz = z + 4200 * fbm(x, z, 10500, 4, SEED + 3) + 1500 * fbm(x, z, 3400, 3, SEED + 7) + 260 * fbm(x, z, 1500, 3, SEED + 4);
    let sd = -1e9, bio = 0, isl = null;
    for (const s of W.ISLANDS) {
      const small = Math.min(1, (Math.min(s.rx, s.rz) / 15200) ** 0.8);
      const ux = mix(x, qx, small) + (1 - small) * 420 * fbm(x, z, 1700, 4, SEED + 5) - s.x, uz = mix(z, qz, small) + (1 - small) * 420 * fbm(x, z, 1700, 4, SEED + 6) - s.z;
      const c = Math.cos(s.rot), n = Math.sin(s.rot);
      const lx = (ux * c + uz * n) / s.rx, lz = (-ux * n + uz * c) / s.rz;
      const d = (1 - Math.hypot(lx, lz)) * Math.min(s.rx, s.rz);
      if (d > sd) (sd = d), (bio = BIOME[s.biome]), (isl = s);
    }
    BIO[k] = bio;
    let h;
    if (sd < 0) {
      const d = -sd;
      // shallow turquoise water by the beach, then down to the deep sea
      const g = bio === 4 ? 0.0075 : bio === 3 ? 0.03 : 0.045;
      h = -Math.min(d * g, 9 + d * 0.01) - ss(1200, 4500, d) * 190;
      if (bio === 4) h += ss(0.1, 0.5, fbm(x, z, 700, 3, SEED + 8)) * 2.2 * ss(1500, 300, d); // sandbanks
    } else if (bio === 0) {
      const roll = fbm(x, z, 3600, 5, SEED + 10) * 0.5 + 0.5, hill = ss(0.46, 0.75, fbm(x, z, 6500, 4, SEED + 11) * 0.5 + 0.5);
      h = 3.2 * ss(0, 110, sd) + ss(60, 1500, sd) * (6 + roll * 58 + hill * roll * 150);
      if (isl.rocky) h = 4 + ss(0, 260, sd) * 95 * (0.6 + roll * 0.8);
      let m = 0, mh = 0;
      if (isl.id === 'halden') {
        for (const [mx, mz, rx, rz, rot, height, base] of MOUNTAINS) {
          const ux = qx - mx * 1000, uz = qz - mz * 1000, c = Math.cos(rot), n = Math.sin(rot);
          const e = Math.hypot((ux * c + uz * n) / (rx * 1000), (-ux * n + uz * c) / (rz * 1000));
          const mm = ss(1.08, 0.45, e + 0.1 * fbm(x, z, 2600, 3, SEED + 13));
          if (mm <= 0) continue;
          const rx2 = x + 700 * fbm(x, z, 2800, 3, SEED + 14), rz2 = z + 700 * fbm(x, z, 2800, 3, SEED + 15);
          const r = ridged(rx2, rz2, height > 1000 ? 5200 : 3400, 7, SEED + 16);
          mh = Math.max(mh, mm * (base + height * Math.pow(clamp(r * 1.28 - 0.1), 1.25)));
          m = Math.max(m, mm);
        }
      }
      MTN[k] = m;
      h += mh * ss(0, 750, sd);
    } else if (bio === 1) {
      const roll = fbm(x, z, 2600, 5, SEED + 20) * 0.5 + 0.5;
      const ux = qx - -19400, uz = qz - -24000, e = Math.hypot(ux / 5600, uz / 3100);
      const mm = ss(1.05, 0.3, e + 0.08 * fbm(x, z, 1500, 3, SEED + 21));
      MTN[k] = mm;
      const r = ridged(x + 400 * fbm(x, z, 2000, 3, SEED + 22), z, 3600, 7, SEED + 23);
      h = 3 * ss(0, 110, sd) + ss(40, 900, sd) * (8 + roll * 34) + mm * ss(0, 600, sd) * (120 + 1050 * Math.pow(clamp(r * 1.25 - 0.08), 1.2));
    } else if (bio === 2) {
      // the volcano: a cone with a crater and gullies running down it
      const ux = x - 22000 + 120 * fbm(x, z, 900, 3, SEED + 30), uz = z + 16000 + 120 * fbm(x, z, 900, 3, SEED + 31);
      const d = Math.hypot(ux, uz), ang = Math.atan2(uz, ux), R = 4100;
      const t = clamp(1 - d / R);
      const gully = 1 - Math.abs(perlin(ang * 5.2 + 40, d / 2600, SEED + 32));
      let cone = 1420 * Math.pow(t, 1.75) * (0.86 + 0.14 * gully * gully);
      if (d < 620) cone = Math.min(cone, 700 + 420 * Math.pow(d / 620, 2.2)); // the crater
      MTN[k] = ss(0.12, 0.4, t);
      h = 3 * ss(0, 90, sd) + ss(40, 700, sd) * (5 + 26 * (fbm(x, z, 1500, 4, SEED + 33) * 0.5 + 0.5)) + cone;
    } else if (bio === 3) {
      // mesas: noise cut into steps, with cliffs between them
      const base = fbm(qx, qz, 5200, 4, SEED + 40) * 0.5 + 0.5, dune = fbm(x, z, 900, 4, SEED + 41);
      const up = ss(-2500, 3200, 20400 - z + 0.3 * (x + 21000)); // higher in the north (canyon country)
      const butte = ss(0.2, 0.34, fbm(x + 300 * dune, z, 1500, 3, SEED + 42)) * 0.55; // and single table mountains
      let p = clamp(Math.max((base * 1.5 + up * 0.5 - 0.72) * 1.25, butte * ss(700, 1500, sd))), lv = p * 4.0, st = Math.floor(lv), fr = lv - st;
      p = (st + ss(0.62, 0.92, fr) * 0.94 + fr * 0.06) / 4;
      MTN[k] = ss(0.05, 0.3, p);
      h = 3.5 * ss(0, 130, sd) + ss(60, 900, sd) * (14 + dune * 9 + p * 430);
    } else {
      const r = fbm(x, z, 900, 4, SEED + 50) * 0.5 + 0.5;
      h = 2.6 * ss(0, 90, sd) + ss(60, 520, sd) * (2 + r * 15);
      if (isl.id === 'keys') h += ss(700, 100, Math.hypot(x - 17000, z - 21600)) * 130 * ss(0, 300, sd);
    }
    SD[k] = sd;
    H[k] = h;
  }
}
const { groundColor, townDist, bil, mixc } = makePainter({ H, BIO, TREES, FARM, PAVED, ROAD });
function png(w, hgt, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * hgt);
  for (let y = 0; y < hgt; y++) rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4), crc = Buffer.alloc(4), td = Buffer.concat([Buffer.from(type), data]);
    len.writeUInt32BE(data.length);
    crc.writeUInt32BE(zlib.crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(hgt, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 4 })), chunk('IEND', Buffer.alloc(0))]);
}
function colorRow(j) {
  const step = W.MAP_SIZE / COLORS;
  for (let i = 0; i < COLORS; i++) {
    const c = groundColor((i + 0.5) * step - HALF, (j + 0.5) * step - HALF, false), o = (j * COLORS + i) * 3;
    for (let q = 0; q < 3; q++) RGB[o + q] = clamp(c[q], 0, 255);
  }
}

// ---------- water droplets that carry earth downhill (20,000 at a time) ----------
let high = null;
function erode(batch) {
  const SCALE = 1650, h = ERO, DROPS = 20000;
  const RAD = 3, BX = [], BY = [], BW = [];
  let ws = 0;
  for (let oy = -RAD; oy <= RAD; oy++) for (let ox = -RAD; ox <= RAD; ox++) {
    const d = Math.hypot(ox, oy);
    if (d < RAD) BX.push(ox), BY.push(oy), BW.push(1 - d / RAD), (ws += 1 - d / RAD);
  }
  for (let k = 0; k < BW.length; k++) BW[k] /= ws;
  const rand = rng(SEED + 999 + batch * 7919);
  let gH = 0, gX = 0, gY = 0;
  const sample = (px, py) => {
    const x = Math.floor(px), y = Math.floor(py), fx = px - x, fy = py - y;
    const a = h[at(x, y)], b = h[at(x + 1, y)], c = h[at(x, y + 1)], d = h[at(x + 1, y + 1)];
    gX = (b - a) * (1 - fy) + (d - c) * fy;
    gY = (c - a) * (1 - fx) + (d - b) * fx;
    gH = a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
  };
  if (!high) high = [];
  if (!high.length) for (let i = 0; i < N * N; i++) if (MTN[i] > 0.05 && H[i] > 30 && BIO[i] !== 3 && Math.hypot(wx(i % N) - 22000, wx((i / N) | 0) + 16000) > 760) high.push(i); // (not in the desert or the crater)
  for (let n = 0; n < DROPS; n++) {
    const s = high[(rand() * high.length) | 0];
    let px = (s % N) + rand(), py = ((s / N) | 0) + rand(), dx = 0, dy = 0, speed = 1, water = 1, sed = 0;
    for (let life = 0; life < 48; life++) {
      const nx = Math.floor(px), ny = Math.floor(py), fx = px - nx, fy = py - ny;
      if (nx < 4 || ny < 4 || nx > N - 6 || ny > N - 6) break;
      sample(px, py);
      const h0 = gH;
      dx = dx * 0.05 - gX * 0.95;
      dy = dy * 0.05 - gY * 0.95;
      const l = Math.hypot(dx, dy);
      if (l < 1e-9) break;
      px += dx /= l;
      py += dy /= l;
      sample(px, py);
      const dh = gH - h0;
      if (gH * SCALE < -4) break;
      const cap = Math.max(-dh * speed * water * 4, 0.01);
      if (sed > cap || dh > 0) {
        const drop = dh > 0 ? Math.min(dh, sed) : (sed - cap) * 0.3;
        sed -= drop;
        h[at(nx, ny)] += drop * (1 - fx) * (1 - fy);
        h[at(nx + 1, ny)] += drop * fx * (1 - fy);
        h[at(nx, ny + 1)] += drop * (1 - fx) * fy;
        h[at(nx + 1, ny + 1)] += drop * fx * fy;
      } else {
        const take = Math.min((cap - sed) * 0.3, -dh);
        for (let k = 0; k < BW.length; k++) h[at(nx + BX[k], ny + BY[k])] -= take * BW[k];
        sed += take;
      }
      speed = Math.sqrt(Math.max(0, speed * speed - dh * 4));
      water *= 0.99;
    }
  }
}

function cragRow(j) {
  for (let i = 1; i < N - 1; i++) {
    const k = j * N + i;
    if (MTN[k] < 0.05 || BIO[k] > 2 || H[k] < 4 || j < 1 || j > N - 2) continue;
    const s = Math.hypot(H[k + 1] - H[k - 1], H[k + N] - H[k - N]) / (2 * CELL), x = wx(i), z = wx(j);
    const st = ss(0.12, 0.7, s) * MTN[k] * ss(4, 90, H[k]) * (BIO[k] === 2 ? 0.35 : 1);
    ERO[k] = st * ((ridged(x + 90 * fbm(x, z, 500, 2, SEED + 101), z, 640, 5, SEED + 100) - 0.55) * 170 + fbm(x, z, 150, 2, SEED + 102) * 22);
  }
}

// ---------- a helper thread: do every n-th group of rows, then stop ----------
if (!isMainThread) {
  const { job, rows, k, n, size } = workerData, fn = { islandRow, colorRow, erode, cragRow }[job];
  for (let j = 0; j < rows; j++) if (Math.floor(j / (job === 'erode' ? 1 : size)) % n === k) fn(j);
  process.exit(0);
}

if (ADD.length) {
  addAirports(ADD);
  process.exit(0);
}
log('1/6 islands');
await onAllCores('islandRow', N);

// ---------- 2. fjords and the canyon ----------
log('2/6 fjords and canyon');
for (const f of W.FJORDS) {
  if (f.river) continue;
  const pts = W.smoothLine(W.lineMeters(f), 80);
  alongLine(pts, 2600, (i, d, w) => {
    const x = wx(i % N), z = wx((i / N) | 0);
    const wob = 130 * fbm(x, z, 900, 3, SEED + 60) + 45 * fbm(x, z, 260, 2, SEED + 61);
    const wall = Math.max(0, d - w + wob);
    const cap = -Math.min(230, 26 + Math.max(0, w - d) * 0.8) + wall * f.wall * (1 + 0.7 * fbm(x, z, 700, 3, SEED + 62)) + 110 * fbm(x, z, 420, 4, SEED + 63) * ss(0, 170, wall);
    H[i] = smin(H[i], cap, 60);
  });
}
// rocky headlands at the bridge, so its ends sit on cliffs
{
  const B = W.BRIDGE, [dx, dz] = W.hdgDir(B.hdg);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = wx(i) - B.x, z = wx(j) - B.z;
    const along = x * dx + z * dz, across = Math.abs(x * -dz + z * dx);
    if (Math.abs(along) > 2200 || across > 2600) continue;
    const near = Math.exp(-((along / 620) ** 2));
    if (near < 0.01) continue;
    const k = j * N + i, land = ss(B.half - 40, B.half + 260, across) * ss(2300, 1200, across) * near;
    H[k] = Math.max(H[k], mix(H[k], 210 + 90 * fbm(x, z, 500, 4, SEED + 64) + (across - B.half) * 0.18, land));
    const w = Math.max(0, across - (B.half - 90));
    if (across < B.half + 200) H[k] = mix(H[k], Math.min(H[k], -24 + w * 1.7 * (1 + 0.4 * fbm(x, z, 300, 3, SEED + 65))), near > 0.25 ? 1 : near * 4);
  }
}
{
  const pts = W.smoothLine(W.lineMeters(W.CANYON), 60);
  alongLine(pts, 1100, (i, d, w) => {
    const x = wx(i % N), z = wx((i / N) | 0);
    const r = Math.max(0, d - w + 40 * fbm(x, z, 420, 3, SEED + 66));
    const ledge = r * 2.3 + 26 * Math.sin(r / 26 + 4 * fbm(x, z, 500, 2, SEED + 67)) * ss(0, 40, r); // steps in the walls
    H[i] = Math.min(H[i], W.CANYON.floor + 5 * fbm(x, z, 300, 3, SEED + 68) + ledge);
  });
}

function levelAirports(rough, list = W.AIRPORTS) {
  for (const a of list) {
    const [dx, dz] = W.hdgDir(a.hdg), rx = -dz, rz = dx;
    const back = a.size === 3 ? 900 : a.size === 2 ? 520 : 300; // room for the buildings
    const L = a.len / 2 + 260;
    const s2 = a.second ? a.second.across + 220 : 0;
    const lo = a.side < 0 ? -back : -190, hi = a.side < 0 ? Math.max(190, s2) : back;
    if (a.elev === undefined) {
      let sum = 0, n = 0;
      for (let u = -L; u <= L; u += 100) for (let v = lo; v <= hi; v += 60) (sum += Math.max(0, H[at(Math.round((a.x + dx * u + rx * v + HALF) / CELL), Math.round((a.z + dz * u + rz * v + HALF) / CELL))])), n++;
      a.elev = Math.max(7, Math.round((sum / n) * 0.9));
    }
    const R = L + 2600;
    for (let j = Math.floor((a.z - R + HALF) / CELL); j <= (a.z + R + HALF) / CELL; j++) for (let i = Math.floor((a.x - R + HALF) / CELL); i <= (a.x + R + HALF) / CELL; i++) {
      if (i < 0 || j < 0 || i >= N || j >= N) continue;
      const x = wx(i) - a.x, z = wx(j) - a.z, u = x * dx + z * dz, v = x * rx + z * rz;
      const ou = Math.max(0, Math.abs(u) - L), ov = Math.max(0, lo - v, v - hi), d = Math.hypot(ou, ov);
      const k = j * N + i;
      // level ground, then blend into the land around (never too steep), and keep the approaches low
      if (d < 1) (H[k] = a.elev), (PAVED[k] = rough ? 0 : 1);
      else {
        const edge = H[k] < 0 || a.tight ? 170 : 620;
        if (d < edge) H[k] = mix(a.elev, H[k], ss(0, edge, d));
        const out = Math.abs(u) - L;
        if (out > 0) {
          // (rough: uneven valley sides, for the water to finish; after that only the way in is kept clear)
          const w = rough ? 260 * fbm(wx(i), wx(j), 1100, 4, SEED + 75) : 0, m = rough ? 0 : 45;
          H[k] = Math.min(H[k], Math.max(H[k] < 0 ? H[k] : 0, a.elev + 6 + out * 0.055 + Math.max(0, out - 1300 + w) * 0.9 + Math.max(0, Math.abs(v) - 160 - out * 0.12 + w - m * 2) * (rough ? 0.62 : 1.5)));
        }
      }
    }
  }
}
levelAirports(true);

// ---------- 3. water wears the mountains down ----------
{
  const DROPS = FAST ? 160000 : 560000;
  log(`3/6 erosion (${DROPS.toLocaleString()} droplets)`);
  const SCALE = 1650, h = ERO;
  // crags and gullies on the steep parts, for the water to work on
  await onAllCores('cragRow', N);
  for (let i = 0; i < N * N; i++) if (ERO[i]) H[i] = Math.max(2, H[i] + ERO[i]);
  for (let i = 0; i < N * N; i++) h[i] = H[i] / SCALE;
  await onAllCores('erode', DROPS / 20000);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    if (MTN[i] <= 0) continue;
    const avg = (h[at(x + 1, y)] + h[at(x - 1, y)] + h[at(x, y + 1)] + h[at(x, y - 1)]) / 4;
    H[i] = mix(H[i], (h[i] * 0.72 + avg * 0.28) * SCALE, Math.min(1, MTN[i] * 6));
  }
  // rock that's too steep to stand slides down (steeper is allowed in the desert's cliffs)
  const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  for (let it = 0; it < 400; it++) {
    let moved = 0;
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const i = y * N + x;
      if (MTN[i] <= 0) continue;
      const tan = BIO[i] === 3 ? 2.6 : 1.12;
      for (const [a, b] of NB) {
        const j = i + a + b * N, over = H[i] - H[j] - tan * CELL * (a && b ? 1.414 : 1);
        if (over > 0.05) (H[i] -= over * 0.5), (H[j] += over * 0.5), moved++;
      }
    }
    if (!moved) break;
  }
}

// ---------- 4. rivers, bays, airports, towns ----------
log('4/6 rivers, airports, towns');
for (const f of W.FJORDS) {
  const pts = W.smoothLine(W.lineMeters(f), 80);
  alongLine(pts, f.river ? 1500 : 1200, (i, d, w) => {
    const x = wx(i % N), z = wx((i / N) | 0);
    if (f.river) {
      const r = d - w + (f.id === 'bay' ? 620 * fbm(x, z, 2300, 4, SEED + 71) : 0) + 24 * fbm(x, z, 300, 3, SEED + 70);
      H[i] = Math.min(H[i], r < 0 ? Math.max(-14, r * 0.12 - 1.2) : r * f.wall * (0.6 + (r / 430) ** 2) - 0.5);
    } else if (d < w - 110) H[i] = Math.min(H[i], -20); // keep the fjords open
  });
}
levelAirports(false);
for (const t of W.TOWNS) {
  // towns sit on gentler ground
  const c = Math.max(6, H[at(Math.round((t.x + HALF) / CELL), Math.round((t.z + HALF) / CELL))]);
  t.elev = Math.round(c);
  const flat = t.kind === 'city' ? 0.85 : 0.5;
  for (let j = Math.floor((t.z - t.r * 1.5 + HALF) / CELL); j <= (t.z + t.r * 1.5 + HALF) / CELL; j++) for (let i = Math.floor((t.x - t.r * 1.5 + HALF) / CELL); i <= (t.x + t.r * 1.5 + HALF) / CELL; i++) {
    const k = j * N + i;
    if (H[k] < 1.5 || PAVED[k]) continue;
    const d = Math.hypot(wx(i) - t.x, wx(j) - t.z) / t.r;
    H[k] = Math.max(2, mix(H[k], c + (H[k] - c) * (1 - flat), ss(1.5, 0.7, d)));
  }
}

// ---------- 5. trees ----------
log('5/6 trees');
const slopeAt = (x, y) => Math.hypot(H[at(x + 1, y)] - H[at(x - 1, y)], H[at(x, y + 1)] - H[at(x, y - 1)]) / (2 * CELL);
roadMap(ROAD);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const k = j * N + i, h = H[k];
  if (h < 2.5) continue;
  const x = wx(i), z = wx(j), s = slopeAt(i, j), b = BIO[k];
  const n = fbm(x, z, 2300, 5, SEED + 80) * 0.5 + 0.5, patch = fbm(x, z, 520, 4, SEED + 81) * 0.5 + 0.5;
  let t = 0;
  if (b === 0) {
    FARM[k] = ss(0.35, 0.12, MTN[k]) * ss(0.2, 0.1, s) * ss(0.5, 0.42, n) * ss(200, 500, SD[k]) * ss(230, 150, h) * ss(6, 12, h);
    const forest = ss(0.49, 0.56, n + (patch - 0.5) * 0.22 + MTN[k] * 0.16);
    t = Math.max(forest, ss(0.66, 0.74, patch) * 0.7 * ss(0, 0.05, SD[k] - 150)) * ss(0.85, 0.6, s) * ss(820, 640, h + (patch - 0.5) * 240) * ss(4, 9, h);
    t = Math.max(t * (1 - FARM[k] * 0.95), FARM[k] > 0.3 ? 0 : 0.012);
  } else if (b === 1) t = ss(0.5, 0.6, n + (patch - 0.5) * 0.3) * ss(0.6, 0.4, s) * ss(260, 170, h) * ss(4, 10, h) * 0.55;
  else if (b === 2) t = ss(0.4, 0.52, n + (patch - 0.5) * 0.3 + 0.08) * ss(0.7, 0.5, s) * ss(520, 330, h) * ss(3, 7, h) * 0.95;
  else if (b === 3) t = ss(0.6, 0.72, patch) * ss(0.3, 0.15, s) * 0.09;
  else t = ss(0.4, 0.55, patch) * ss(3, 4.5, h) * 0.8;
  if (PAVED[k] || ROAD[k] < 34) t = 0;
  const td = townDist(x, z);
  if (td < 1.15) t *= td < 0.9 ? 0.1 : 0.4;
  if (W.AIRPORTS.some((a) => wayIn(a, x, z))) t = 0;
  TREES[k] = Math.round(clamp(t) * 255);
}

// ---------- save ----------
// nothing tall under the approaches
function wayIn(a, x, z) {
  const [dx, dz] = W.hdgDir(a.hdg), u = (x - a.x) * dx + (z - a.z) * dz, v = (x - a.x) * -dz + (z - a.z) * dx;
  return Math.abs(v) < 230 && Math.abs(u) < a.len / 2 + 900;
}
fs.mkdirSync(OUT, { recursive: true });
let lowest = Infinity, highest = -Infinity;
for (const v of H) (lowest = Math.min(lowest, v)), (highest = Math.max(highest, v));
save(lowest, highest);
function save(lo, hi) {
  // heights as 16-bit numbers; each one stored as the difference from the guess "left + up - up-left",
  // low bytes and high bytes apart: compresses to about a third
  const q = new Uint16Array(N * N), body = Buffer.alloc(N * N * 2);
  for (let i = 0; i < N * N; i++) q[i] = Math.round(((H[i] - lo) / (hi - lo)) * 65535);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, l = x ? q[i - 1] : 0, u = y ? q[i - N] : 0, d = x && y ? q[i - N - 1] : 0;
    const e = (q[i] - (l + u - d)) & 0xffff, zz = e < 32768 ? e * 2 : (65535 - e) * 2 + 1; // small numbers either way
    body[i] = zz & 255;
    body[N * N + i] = zz >> 8;
  }
  const head = Buffer.alloc(16);
  head.write('JVH2', 0, 'ascii');
  head.writeUInt32LE(N, 4);
  head.writeFloatLE(lo, 8);
  head.writeFloatLE(hi, 12);
  const f = Buffer.concat([head, zlib.deflateSync(body, { level: 9 })]);
  fs.writeFileSync(path.join(OUT, 'height.bin'), f);
  // what the tool decided (airport and town heights), for the game
  fs.writeFileSync(path.join(OUT, 'places.json'), JSON.stringify({ airports: Object.fromEntries(W.AIRPORTS.map((a) => [a.id, a.elev])), towns: Object.fromEntries(W.TOWNS.map((t) => [t.name, t.elev])) }));
  const cover = Buffer.alloc(N * N * 3); // trees; kind of land + 8 on airports; farmland
  for (let i = 0; i < N * N; i++) (cover[i] = TREES[i]), (cover[N * N + i] = BIO[i] | (PAVED[i] ? 8 : 0)), (cover[N * N * 2 + i] = Math.round(FARM[i] * 255));
  const c = zlib.deflateSync(cover, { level: 9 });
  fs.writeFileSync(path.join(OUT, 'cover.bin'), c);
  log(`heights ${lo.toFixed(0)}..${hi.toFixed(0)} m, ${(f.length / 1e6).toFixed(1)} MB; cover ${(c.length / 1e6).toFixed(1)} MB`);
  log('airport heights', JSON.stringify(Object.fromEntries(W.AIRPORTS.map((a) => [a.id, a.elev]))));
}

if (!FAST) {
  log('6/6 colours');
  await onAllCores('colorRow', COLORS);
  fs.writeFileSync(path.join(PICS, 'world_color.png'), png(COLORS, COLORS, Buffer.from(shared.RGB)));
}
preview();
function preview() {
  const M = 1024, step = W.MAP_SIZE / M, rgb = Buffer.alloc(M * M * 3);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const x = (i + 0.5) * step - HALF, z = (j + 0.5) * step - HALF, h = bil(H, x, z), o = (j * M + i) * 3;
    const nx = (bil(H, x - 40, z) - bil(H, x + 40, z)) / 80, nz = (bil(H, x, z - 40) - bil(H, x, z + 40)) / 80;
    const sh = h < 0 ? 1 : clamp(((nx * 0.6 + nz * 0.6 + 1) / Math.hypot(nx, nz, 1)) * 0.85, 0.3, 1.25);
    let c = groundColor(x, z, true).map((q) => q * sh);
    if (h < 0) c = mixc([70, 190, 200], [22, 74, 120], 1 - Math.exp(h / 14));
    for (let q = 0; q < 3; q++) rgb[o + q] = clamp(c[q], 0, 255);
  }
  // runways and the bridge
  const dot = (x, z, c) => {
    const i = Math.round((x + HALF) / step), j = Math.round((z + HALF) / step), o = (j * M + i) * 3;
    if (i >= 0 && j >= 0 && i < M && j < M) (rgb[o] = c[0]), (rgb[o + 1] = c[1]), (rgb[o + 2] = c[2]);
  };
  for (const a of W.AIRPORTS) for (const r of W.runways(a)) {
    const [dx, dz] = W.hdgDir(r.hdg);
    for (let u = -r.len / 2; u < r.len / 2; u += 20) dot(r.cx + dx * u, r.cz + dz * u, [30, 30, 34]);
  }
  const [bx, bz] = W.hdgDir(W.BRIDGE.hdg + 90);
  for (let u = -W.BRIDGE.half; u < W.BRIDGE.half; u += 20) dot(W.BRIDGE.x + bx * u, W.BRIDGE.z + bz * u, [230, 40, 20]);
  fs.writeFileSync(path.join(PICS, 'world_preview.png'), png(M, M, rgb));
}
log('done');

// ---------- new airports in the world there is ----------
function addAirports(ids) {
  const list = W.AIRPORTS.filter((a) => ids.includes(a.id)), old = JSON.parse(fs.readFileSync(path.join(OUT, 'places.json'), 'utf8'));
  // read the maps back (the other way round from save())
  const f = fs.readFileSync(path.join(OUT, 'height.bin')), lo = f.readFloatLE(8), hi = f.readFloatLE(12), body = zlib.inflateSync(f.subarray(16)), q = new Uint16Array(N * N);
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const zz = body[i] | (body[N * N + i] << 8), e = zz & 1 ? -((zz + 1) >> 1) : zz >> 1;
    q[i] = (x ? q[i - 1] : 0) + (y ? q[i - N] : 0) - (x && y ? q[i - N - 1] : 0) + e;
    H[i] = lo + (q[i] * (hi - lo)) / 65535;
  }
  const cover = zlib.inflateSync(fs.readFileSync(path.join(OUT, 'cover.bin')));
  for (let i = 0; i < N * N; i++) (TREES[i] = cover[i]), (BIO[i] = cover[N * N + i] & 7), (PAVED[i] = cover[N * N + i] >> 3), (FARM[i] = cover[N * N * 2 + i] / 255);
  for (const a of W.AIRPORTS) if (!list.includes(a)) a.elev = old.airports[a.id];
  for (const t of W.TOWNS) t.elev = old.towns[t.name];
  const was = H.slice(), paved = PAVED.slice();
  levelAirports(false, list);
  roadMap(ROAD);
  // what has to be painted again: everything that changed, and the roads
  const dirty = new Uint8Array(N * N);
  let hurt = 0;
  for (let j = 2; j < N - 2; j++) for (let i = 2; i < N - 2; i++) {
    const k = j * N + i, moved = Math.abs(H[k] - was[k]) > (hi - lo) / 65535, x = wx(i), z = wx(j);
    if (moved && paved[k]) hurt++;
    const cut = TREES[k] && (PAVED[k] || ROAD[k] < 34 || list.some((a) => wayIn(a, x, z)));
    if (cut) TREES[k] = 0;
    if (moved || cut || PAVED[k] !== paved[k] || ROAD[k] < 40) for (let b = -2; b <= 2; b++) for (let c = -2; c <= 2; c++) dirty[k + b * N + c] = 1;
  }
  if (hurt) log(`careful: ${hurt} points of the older airports moved`);
  save(lo, hi);
  // the colours: only the dirty parts of the last picture (written by png() above, so no row filters)
  const pic = path.join(PICS, 'world_color.png'), file = fs.readFileSync(pic), parts = [];
  for (let o = 8; o < file.length; o += file.readUInt32BE(o) + 12) if (file.toString('ascii', o + 4, o + 8) === 'IDAT') parts.push(file.subarray(o + 8, o + 8 + file.readUInt32BE(o)));
  const raw = zlib.inflateSync(Buffer.concat(parts)), step = W.MAP_SIZE / COLORS;
  if (raw.length !== (COLORS * 3 + 1) * COLORS) throw new Error('Not the picture this tool made');
  let dots = 0;
  for (let j = 0; j < COLORS; j++) {
    if (raw[j * (COLORS * 3 + 1)]) throw new Error('Not the picture this tool made');
    raw.copy(RGB, j * COLORS * 3, j * (COLORS * 3 + 1) + 1, (j + 1) * (COLORS * 3 + 1));
    for (let i = 0; i < COLORS; i++) if (dirty[(j >> 1) * N + (i >> 1)]) {
      const c = groundColor((i + 0.5) * step - HALF, (j + 0.5) * step - HALF, false);
      for (let b = 0; b < 3; b++) RGB[(j * COLORS + i) * 3 + b] = clamp(c[b], 0, 255);
      dots++;
    }
  }
  fs.writeFileSync(pic, png(COLORS, COLORS, Buffer.from(shared.RGB)));
  preview();
  log(`added ${list.map((a) => a.name).join(', ')}; painted ${((dots / COLORS / COLORS) * 100).toFixed(1)}% again`);
}
