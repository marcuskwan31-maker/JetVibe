// Makes JetVibe's terrain once and saves it as public/terrain/heightmap.bin.
//   node tools/make-terrain.js [previewFolder]
//
// Steps:
//   1. ridged multifractal noise with domain warping (sharp mountain ridges that bend naturally)
//   2. gullies that follow the slope (stripes that run downhill, deeper where it's steep)
//   3. hydraulic erosion: water droplets that pick up sediment (up to their capacity),
//      carry it downhill and drop it where they slow down
//   4. thermal erosion: no slope is steeper than TALUS_DEG
//   5. the start flight path is kept low and free of rock (a long lake between the mountains)
//
// The map tiles seamlessly (it wraps around), so the game world never ends.
// File: "JVH1" | uint32 size | float32 minH | float32 maxH | size*size uint16 heights (row = z).
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const N = 1024; // cells per side (must be a power of two)
const CELL = 30; // meters per cell (the game's terrain mesh uses the same spacing)
const SIZE = N * CELL; // 30.72 km
const DROPLETS = 1200000;
const TALUS_DEG = 40;
const SEED = 20261228;

const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);

// ---------- seeded random + periodic gradient noise ----------
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(x, y, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
const GX = new Float64Array(16), GY = new Float64Array(16);
for (let i = 0; i < 16; i++) {
  GX[i] = Math.cos((i / 16) * Math.PI * 2);
  GY[i] = Math.sin((i / 16) * Math.PI * 2);
}
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const mod = (a, p) => ((a % p) + p) % p;
// Perlin noise that repeats every `period` units (period = a whole number)
function perlin(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const x0 = mod(xi, period), x1 = mod(xi + 1, period), y0 = mod(yi, period), y1 = mod(yi + 1, period);
  const g = (ix, iy, dx, dy) => {
    const h = hash2(ix, iy, seed) & 15;
    return GX[h] * dx + GY[h] * dy;
  };
  const u = fade(xf), v = fade(yf);
  const a = g(x0, y0, xf, yf), b = g(x1, y0, xf - 1, yf);
  const c = g(x0, y1, xf, yf - 1), d = g(x1, y1, xf - 1, yf - 1);
  return 1.4 * (a + (b - a) * u + (c - a + (a - b - c + d) * u) * v); // about -1..1
}
// fractal noise over the tile (u, v in 0..1), repeating every 1
function fbm(u, v, freq, octaves, seed) {
  let sum = 0, amp = 1, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += perlin(u * freq, v * freq, freq, seed + o * 101) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}
// ridged multifractal: sharp ridges, and the small ridges grow on the big ones
function ridged(u, v, freq, octaves, seed) {
  let sum = 0, amp = 1, norm = 0, weight = 1;
  for (let o = 0; o < octaves; o++) {
    let s = 1 - Math.abs(perlin(u * freq, v * freq, freq, seed + o * 131));
    s *= s;
    s *= weight;
    weight = Math.min(1, Math.max(0, s * 2));
    sum += s * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}
const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const H = new Float32Array(N * N); // meters
const idx = (x, y) => (y & (N - 1)) * N + (x & (N - 1));

// ---------- 1. ridged noise with domain warping ----------
log('1/5 ridged noise + domain warping');
let rMin = Infinity, rMax = -Infinity;
const R = new Float32Array(N * N);
const MASK = new Float32Array(N * N);
for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N;
    // warp: push the sample point around with two more noises (bendy, natural shapes)
    const wu = u + 0.045 * fbm(u, v, 3, 4, SEED + 11) + 0.012 * fbm(u, v, 12, 3, SEED + 12);
    const wv = v + 0.045 * fbm(u, v, 3, 4, SEED + 13) + 0.012 * fbm(u, v, 12, 3, SEED + 14);
    const r = ridged(wu, wv, 6, 7, SEED + 21);
    R[y * N + x] = r;
    if (r < rMin) rMin = r;
    if (r > rMax) rMax = r;
    MASK[y * N + x] = fbm(wu, wv, 3, 4, SEED + 31) * 0.5 + 0.5; // where the mountain ranges are
  }
}
for (let i = 0; i < N * N; i++) {
  const r = (R[i] - rMin) / (rMax - rMin); // 0..1
  const m = smoothstep(0.44, 0.66, MASK[i]);
  const low = -160 + MASK[i] * 330; // lowlands and lakes
  H[i] = low + r * 170 * (1 - m) + m * Math.pow(r, 1.35) * 1650;
}

// ---------- the start flight path (also used in step 5) ----------
// The jet starts at (0, 0) heading north-west, flying 160 m up. Along that line the ground
// stays a lake with gentle banks, so there's never rock in the way.
const DIR = [-Math.SQRT1_2, -Math.SQRT1_2];
const PATH_FROM = -3000, PATH_TO = 14000;
const HALF = 260; // always clear this far each side of the line (m)
function pathCap(wx, wz) {
  let best = Infinity, bestT = 0;
  for (let ox = -1; ox <= 1; ox++) {
    for (let oz = -1; oz <= 1; oz++) {
      const px = wx + ox * SIZE, pz = wz + oz * SIZE;
      const t = Math.max(PATH_FROM, Math.min(PATH_TO, px * DIR[0] + pz * DIR[1]));
      const d = Math.hypot(px - DIR[0] * t, pz - DIR[1] * t);
      if (d < best) (best = d), (bestT = t);
    }
  }
  // a natural lake: it gets wider and narrower, and the shore wiggles (but never comes
  // closer than HALF to the line)
  const u = wx / SIZE, v = wz / SIZE;
  const width = 380 + 800 * (0.5 + 0.5 * Math.sin(bestT / 1700 + 1.3) * Math.cos(bestT / 2900));
  const wiggle = 360 * Math.max(-1, Math.min(1, 1.6 * fbm(u, v, 10, 3, SEED + 77)));
  return -22 + Math.max(0, best - HALF - width + wiggle) * 0.42; // banks rise at about 23 degrees
}
const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
const CAP = new Float32Array(N * N);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) CAP[y * N + x] = pathCap(x * CELL, y * CELL);
for (let i = 0; i < N * N; i++) H[i] = smin(H[i], CAP[i] + 40, 80); // rough valley first; erosion shapes it

// ---------- 2. gullies that follow the slope ----------
log('2/5 gullies');
{
  const base = H.slice();
  const GULLY = [
    [14, 0.16], // [stripe spacing in cells, depth as a share of the spacing]
    [6, 0.11],
  ];
  const jitter = (cx, cy, s, k) => (hash2(cx, cy, SEED + 400 + s * 7 + k) / 4294967296);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      // downhill direction of the terrain before any gullies
      const gx = (base[idx(x + 1, y)] - base[idx(x - 1, y)]) / (2 * CELL);
      const gy = (base[idx(x, y + 1)] - base[idx(x, y - 1)]) / (2 * CELL);
      const slope = Math.hypot(gx, gy);
      if (slope < 0.05 || base[i] < 2) continue;
      const px = -gy / slope, py = gx / slope; // across the slope
      const steep = Math.min(1, slope / 0.7);
      let add = 0;
      GULLY.forEach(([L, depth], s) => {
        // a few wave sources around this point, blended; each wave changes only ACROSS the
        // slope, so the stripes run downhill like gullies
        const cx0 = Math.floor(x / L), cy0 = Math.floor(y / L);
        let sum = 0, wsum = 0;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const cx = cx0 + ox, cy = cy0 + oy;
            const kx = (cx + jitter(cx, cy, s, 0)) * L, ky = (cy + jitter(cx, cy, s, 1)) * L;
            const dx = x - kx, dy = y - ky;
            const w = Math.exp(-(dx * dx + dy * dy) / (L * L * 0.6));
            sum += Math.cos(((dx * px + dy * py) / L) * Math.PI * 2 + jitter(cx, cy, s, 2) * 6.283) * w;
            wsum += w;
          }
        }
        add += (sum / wsum) * L * CELL * depth;
      });
      H[i] = base[i] + add * steep;
    }
  }
}

// ---------- 3. hydraulic erosion ----------
log(`3/5 hydraulic erosion (${DROPLETS.toLocaleString()} droplets)`);
{
  // works on heights scaled to about 0..1 (like the classic droplet method)
  const SCALE = 1650;
  const h = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) h[i] = H[i] / SCALE;
  const INERTIA = 0.05, CAPACITY = 4, MIN_CAPACITY = 0.01, ERODE = 0.3, DEPOSIT = 0.3;
  const EVAPORATE = 0.01, GRAVITY = 4, LIFETIME = 45, RADIUS = 3;
  // erosion brush: the cells around a droplet, closer ones count more
  const bOff = [], bW = [];
  let wsum = 0;
  for (let oy = -RADIUS; oy <= RADIUS; oy++) {
    for (let ox = -RADIUS; ox <= RADIUS; ox++) {
      const d = Math.hypot(ox, oy);
      if (d < RADIUS) {
        bOff.push([ox, oy]);
        bW.push(1 - d / RADIUS);
        wsum += 1 - d / RADIUS;
      }
    }
  }
  for (let k = 0; k < bW.length; k++) bW[k] /= wsum;
  const BX = Int32Array.from(bOff.map((o) => o[0])), BY = Int32Array.from(bOff.map((o) => o[1])), BWt = Float64Array.from(bW);
  const wrapP = (p) => p - N * Math.floor(p / N);
  // height and slope at a point between cells
  let gH = 0, gGX = 0, gGY = 0;
  function sample(px, py) {
    const x = Math.floor(px), y = Math.floor(py);
    const fx = px - x, fy = py - y;
    const a = h[idx(x, y)], b = h[idx(x + 1, y)], c = h[idx(x, y + 1)], d = h[idx(x + 1, y + 1)];
    gGX = (b - a) * (1 - fy) + (d - c) * fy;
    gGY = (c - a) * (1 - fx) + (d - b) * fx;
    gH = a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
  }
  const rand = rng(SEED + 999);
  let simulated = 0, eroded = 0, deposited = 0;
  while (simulated < DROPLETS) {
    let px = rand() * N, py = rand() * N;
    if (h[idx(Math.floor(px), Math.floor(py))] * SCALE < 3) continue; // rain on lakes doesn't erode
    simulated++;
    let dx = 0, dy = 0, speed = 1, water = 1, sediment = 0;
    for (let life = 0; life < LIFETIME; life++) {
      const nx = Math.floor(px), ny = Math.floor(py);
      const fx = px - nx, fy = py - ny;
      sample(px, py);
      const height = gH;
      dx = dx * INERTIA - gGX * (1 - INERTIA);
      dy = dy * INERTIA - gGY * (1 - INERTIA);
      const len = Math.hypot(dx, dy);
      if (len < 1e-9) break;
      dx /= len;
      dy /= len;
      px = wrapP(px + dx);
      py = wrapP(py + dy);
      sample(px, py);
      const dh = gH - height;
      const capacity = Math.max(-dh * speed * water * CAPACITY, MIN_CAPACITY);
      if (sediment > capacity || dh > 0) {
        // drop sediment: fill the hole it went into, or what it can't carry any more
        const drop = dh > 0 ? Math.min(dh, sediment) : (sediment - capacity) * DEPOSIT;
        sediment -= drop;
        deposited += drop;
        h[idx(nx, ny)] += drop * (1 - fx) * (1 - fy);
        h[idx(nx + 1, ny)] += drop * fx * (1 - fy);
        h[idx(nx, ny + 1)] += drop * (1 - fx) * fy;
        h[idx(nx + 1, ny + 1)] += drop * fx * fy;
      } else {
        // pick up sediment (never more than the drop in height, so it doesn't dig holes)
        const take = Math.min((capacity - sediment) * ERODE, -dh);
        for (let k = 0; k < BWt.length; k++) h[idx(nx + BX[k], ny + BY[k])] -= take * BWt[k];
        sediment += take;
        eroded += take;
      }
      speed = Math.sqrt(Math.max(0, speed * speed - dh * GRAVITY));
      water *= 1 - EVAPORATE;
    }
    if (simulated % 200000 === 0) log(`   ${simulated.toLocaleString()} droplets`);
  }
  // one gentle smoothing pass: removes the 1-cell bumps droplets leave (gullies are wider)
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const avg = (h[idx(x + 1, y)] + h[idx(x - 1, y)] + h[idx(x, y + 1)] + h[idx(x, y - 1)]) / 4;
      H[y * N + x] = (h[y * N + x] * 0.55 + avg * 0.45) * SCALE;
    }
  }
  log(`   eroded ${(eroded * SCALE).toFixed(0)} m total, deposited ${(deposited * SCALE).toFixed(0)} m total`);
}

// ---------- 4. thermal erosion: limit slopes that are too steep ----------
log(`4/5 limiting slopes to ${TALUS_DEG} degrees`);
{
  const tan = Math.tan((TALUS_DEG * Math.PI) / 180);
  const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  const LIM = NB.map(([a, b]) => tan * CELL * Math.hypot(a, b));
  for (let it = 0; it < 2000; it++) {
    let moved = 0;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const i = y * N + x;
        for (let k = 0; k < 8; k++) {
          const j = idx(x + NB[k][0], y + NB[k][1]);
          const over = H[i] - H[j] - LIM[k];
          if (over > 0.01) {
            const m = over * 0.5; // half each way meets in the middle
            H[i] -= m;
            H[j] += m;
            moved++;
          }
        }
      }
    }
    if (moved === 0) break;
    if (it % 100 === 0) log(`   pass ${it}: ${moved.toLocaleString()} too-steep spots fixed`);
  }
}

// ---------- 5. keep the start flight path free of rock ----------
log('5/5 flight path');
for (let i = 0; i < N * N; i++) H[i] = smin(H[i], CAP[i], 40);

// ---------- stats ----------
let minH = Infinity, maxH = -Infinity, water = 0, steep = 0, maxSlope = 0;
const tanLimit = Math.tan(((TALUS_DEG + 0.5) * Math.PI) / 180);
for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    const v = H[y * N + x];
    if (v < minH) minH = v;
    if (v > maxH) maxH = v;
    if (v < 0) water++;
    const s = Math.max(Math.abs(H[idx(x + 1, y)] - v), Math.abs(H[idx(x, y + 1)] - v)) / CELL;
    if (s > maxSlope) maxSlope = s;
    if (s > tanLimit) steep++;
  }
}
log(`height ${minH.toFixed(0)} m .. ${maxH.toFixed(0)} m, water ${((water / (N * N)) * 100).toFixed(0)}%, steepest ${((Math.atan(maxSlope) * 180) / Math.PI).toFixed(1)} deg, cells over the limit: ${steep}`);
let pathMax = -Infinity;
for (let t = PATH_FROM; t <= PATH_TO; t += 15) {
  for (let o = -HALF; o <= HALF; o += 15) {
    const wx = DIR[0] * t - DIR[1] * o, wz = DIR[1] * t + DIR[0] * o;
    const x = Math.round(wx / CELL), y = Math.round(wz / CELL);
    pathMax = Math.max(pathMax, H[idx(x, y)]);
  }
}
log(`highest ground on the start flight path: ${pathMax.toFixed(1)} m (the jet flies at ~160 m)`);

// ---------- save ----------
const out = Buffer.alloc(16 + N * N * 2);
out.write('JVH1', 0, 'ascii');
out.writeUInt32LE(N, 4);
out.writeFloatLE(minH, 8);
out.writeFloatLE(maxH, 12);
for (let i = 0; i < N * N; i++) out.writeUInt16LE(Math.round(((H[i] - minH) / (maxH - minH)) * 65535), 16 + i * 2);
const file = path.join(__dirname, '..', 'public', 'terrain', 'heightmap.bin');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, out);
log(`saved ${file} (${(out.length / 1048576).toFixed(1)} MB)`);

// ---------- preview pictures (for checking how it looks) ----------
const previewDir = process.argv[2];
if (previewDir) {
  const png = (w, hgt, rgb) => {
    const raw = Buffer.alloc((w * 3 + 1) * hgt);
    for (let y = 0; y < hgt; y++) {
      raw[y * (w * 3 + 1)] = 0;
      rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
    }
    const chunk = (type, data) => {
      const len = Buffer.alloc(4);
      len.writeUInt32BE(data.length);
      const td = Buffer.concat([Buffer.from(type), data]);
      const crc = Buffer.alloc(4);
      crc.writeUInt32BE(zlib.crc32 ? zlib.crc32(td) >>> 0 : crc32(td));
      return Buffer.concat([len, td, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(w, 0);
    ihdr.writeUInt32BE(hgt, 4);
    ihdr[8] = 8;
    ihdr[9] = 2;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  };
  function crc32(buf) {
    let c = ~0;
    for (const b of buf) {
      c ^= b;
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return ~c >>> 0;
  }
  const rgb = Buffer.alloc(N * N * 3);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const v = H[y * N + x];
      const nx = (H[idx(x - 1, y)] - H[idx(x + 1, y)]) / (2 * CELL), ny = (H[idx(x, y - 1)] - H[idx(x, y + 1)]) / (2 * CELL);
      const shade = Math.max(0.25, Math.min(1.2, (nx * -0.6 + ny * -0.6 + 1) / Math.hypot(nx, ny, 1) * 0.9));
      let c = v < 0 ? [56, 178, 232] : v < 5 ? [233, 217, 161] : v > 760 ? [244, 248, 252] : v > 480 ? [140, 145, 141] : [80, 175, 70];
      if (v >= 0) c = c.map((k) => Math.min(255, k * shade));
      rgb[(y * N + x) * 3] = c[0];
      rgb[(y * N + x) * 3 + 1] = c[1];
      rgb[(y * N + x) * 3 + 2] = c[2];
    }
  }
  fs.writeFileSync(path.join(previewDir, 'terrain_preview.png'), png(N, N, rgb));
  log('preview saved');
}
