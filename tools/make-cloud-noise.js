// Makes the 3D cloud noise once and saves it as public/clouds/noise3d.bin.
//   R = Perlin-Worley (billowy Perlin noise shaped by Worley cells): the clouds' big shapes
//   G, B, A = Worley noise at 3 sizes (small, smaller, smallest): to erode the edges
// Everything tiles seamlessly in all three directions.
// Run: node tools/make-cloud-noise.js
// File: "JVC1" | uint32 N | N*N*N * RGBA bytes (x fastest, then y, then z)
const fs = require('fs');
const path = require('path');

const N = 64;
let seed = 1234567;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---- tileable Perlin noise (gradient noise on a lattice that repeats every 'per' cells) ----
const PERM = [];
for (let i = 0; i < 256; i++) PERM.push(i);
for (let i = 255; i > 0; i--) {
  const j = Math.floor(rnd() * (i + 1));
  [PERM[i], PERM[j]] = [PERM[j], PERM[i]];
}
const GRAD = [];
for (let i = 0; i < 256; i++) {
  const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z);
  GRAD.push([r * Math.cos(a), r * Math.sin(a), z]);
}
const hash = (x, y, z) => PERM[(PERM[(PERM[x & 255] + y) & 255] + z) & 255];
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function perlin(x, y, z, per) {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  const fx = x - x0, fy = y - y0, fz = z - z0;
  let out = 0;
  const u = fade(fx), v = fade(fy), w = fade(fz);
  for (let c = 0; c < 8; c++) {
    const dx = c & 1, dy = (c >> 1) & 1, dz = (c >> 2) & 1;
    const g = GRAD[hash((x0 + dx) % per, (y0 + dy) % per, (z0 + dz) % per)];
    const dot = g[0] * (fx - dx) + g[1] * (fy - dy) + g[2] * (fz - dz);
    out += dot * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
  }
  return out; // about -1..1
}
function perlinFbm(x, y, z, freq, oct) {
  let s = 0, a = 1, n = 0;
  for (let o = 0; o < oct; o++) {
    s += perlin(x * freq, y * freq, z * freq, freq) * a;
    n += a;
    a *= 0.5;
    freq *= 2;
  }
  return s / n;
}

// ---- tileable Worley noise: 1 - distance to the nearest random point (cells repeat) ----
const worleyGrids = new Map();
function grid(cells) {
  if (!worleyGrids.has(cells)) {
    const pts = new Float32Array(cells * cells * cells * 3);
    for (let i = 0; i < pts.length; i++) pts[i] = rnd();
    worleyGrids.set(cells, pts);
  }
  return worleyGrids.get(cells);
}
function worley(x, y, z, cells) {
  const pts = grid(cells);
  const px = x * cells, py = y * cells, pz = z * cells;
  const cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz);
  let best = 9;
  for (let k = -1; k <= 1; k++) {
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const gx = cx + i, gy = cy + j, gz = cz + k;
        const wx = ((gx % cells) + cells) % cells, wy = ((gy % cells) + cells) % cells, wz = ((gz % cells) + cells) % cells;
        const o = ((wz * cells + wy) * cells + wx) * 3;
        const dx = gx + pts[o] - px, dy = gy + pts[o + 1] - py, dz = gz + pts[o + 2] - pz;
        const d = dx * dx + dy * dy + dz * dz;
        if (d < best) best = d;
      }
    }
  }
  return 1 - Math.min(1, Math.sqrt(best));
}
const worleyFbm = (x, y, z, cells) => worley(x, y, z, cells) * 0.625 + worley(x, y, z, cells * 2) * 0.25 + worley(x, y, z, cells * 4) * 0.125;

const remap = (v, a, b, c, d) => c + ((v - a) / (b - a)) * (d - c);
const clamp01 = (v) => Math.max(0, Math.min(1, v));

const out = Buffer.alloc(8 + N * N * N * 4);
out.write('JVC1', 0, 'ascii');
out.writeUInt32LE(N, 4);
const t0 = Date.now();
const vals = [0, 1, 2, 3].map(() => new Float32Array(N * N * N));
for (let z = 0; z < N; z++) {
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N, w = z / N;
      // billowy Perlin, then pushed up where the Worley cells are (Perlin-Worley)
      let p = perlinFbm(u, v, w, 4, 6) * 0.5 + 0.5;
      p = 1 - Math.abs(p * 2 - 1);
      const w1 = worleyFbm(u, v, w, 4);
      const k = (z * N + y) * N + x;
      vals[0][k] = remap(p, 0, 1, w1, 1);
      vals[1][k] = w1;
      vals[2][k] = worleyFbm(u, v, w, 8);
      vals[3][k] = worleyFbm(u, v, w, 16);
    }
  }
}
// stretch every channel to the full 0..255 (from its 1st to 99th percentile)
vals.forEach((arr, c) => {
  const s = Float32Array.from(arr).sort();
  const lo = s[Math.floor(s.length * 0.01)], hi = s[Math.floor(s.length * 0.99)];
  for (let k = 0; k < arr.length; k++) out[8 + k * 4 + c] = Math.round(clamp01((arr[k] - lo) / (hi - lo)) * 255);
});
const file = path.join(__dirname, '..', 'public', 'clouds', 'noise3d.bin');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, out);
// a quick look at the numbers
const stats = [0, 1, 2, 3].map((c) => {
  let lo = 255, hi = 0, sum = 0;
  for (let i = 8 + c; i < out.length; i += 4) { lo = Math.min(lo, out[i]); hi = Math.max(hi, out[i]); sum += out[i]; }
  return `${'RGBA'[c]} ${lo}-${hi} avg ${(sum / (N * N * N)).toFixed(0)}`;
});
console.log(`wrote ${file} (${out.length} bytes) in ${((Date.now() - t0) / 1000).toFixed(1)} s; ${stats.join(', ')}`);
