// Paints the ground: what colour is it at any spot, seen from above? Fields, hedges, forests,
// beaches, rock, snow, streets and roads. tools/make-world.mjs paints the whole map with it (16 m
// per dot), and while you fly a helper thread (groundworker.js) paints the land near you again
// with much finer dots.
import * as W from './worlddata.js';
import { perlin, fbm, clamp, ss, mix, hash, h01 } from './worldnoise.js';

const N = W.MAP_N, CELL = W.MAP_CELL, HALF = W.MAP_HALF, SEED = 7731;
const wx = (i) => i * CELL - HALF;

// distance to a line of points, for every heightmap cell near it: fn(cell, distance, half width)
export function alongLine(pts, reach, fn) {
  const D = new Map();
  for (let k = 0; k < pts.length - 1; k++) {
    const [ax, az, aw = 0] = pts[k], [bx, bz, bw = 0] = pts[k + 1];
    const x0 = Math.floor((Math.min(ax, bx) - reach + HALF) / CELL), x1 = Math.ceil((Math.max(ax, bx) + reach + HALF) / CELL);
    const z0 = Math.floor((Math.min(az, bz) - reach + HALF) / CELL), z1 = Math.ceil((Math.max(az, bz) + reach + HALF) / CELL);
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    for (let z = Math.max(0, z0); z <= Math.min(N - 1, z1); z++) {
      for (let x = Math.max(0, x0); x <= Math.min(N - 1, x1); x++) {
        const px = wx(x) - ax, pz = wx(z) - az;
        const t = clamp((px * dx + pz * dz) / l2);
        const d = Math.hypot(px - dx * t, pz - dz * t), w = aw + (bw - aw) * t;
        const i = z * N + x, old = D.get(i);
        if (!old || d - w < old[0] - old[1]) D.set(i, [d, w]);
      }
    }
  }
  for (const [i, [d, w]] of D) fn(i, d, w);
}

// meters to the nearest road, for every map point
export function roadMap(D = new Float32Array(N * N)) {
  D.fill(1e9);
  for (const l of W.ROADS) alongLine(W.smoothLine(W.lineMeters(l), 60), 400, (i, d) => (D[i] = Math.min(D[i], d)));
  return D;
}

// maps: H (heights), BIO (kind of land), TREES (0-255), FARM (0-1), PAVED (1 = airport), ROAD (meters)
export function makePainter({ H, BIO, TREES, FARM, PAVED, ROAD }) {
  const townDist = (x, z) => Math.min(...W.TOWNS.map((t) => Math.hypot(x - t.x, z - t.z) / t.r));
  const bil = (A, x, z) => {
    const gx = clamp((x + HALF) / CELL, 0, N - 1.001), gz = clamp((z + HALF) / CELL, 0, N - 1.001);
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = j * N + i;
    return (A[k] * (1 - fx) + A[k + 1] * fx) * (1 - fz) + (A[k + N] * (1 - fx) + A[k + N + 1] * fx) * fz;
  };
  const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  // farm fields: 1.6 km blocks turned different ways, cut into strips of different crops
  const CROPS = [[112, 128, 58], [128, 140, 62], [96, 118, 50], [146, 146, 74], [182, 164, 92], [196, 172, 88], [138, 114, 82], [118, 98, 72], [104, 130, 66], [156, 150, 90], [88, 112, 52]];
  function field(x, z) {
    // which block (the nearest of some scattered middles)
    const B = 1500, bi = Math.floor(x / B), bj = Math.floor(z / B);
    let best = 1e18, ci = 0, cj = 0, cx = 0, cz = 0;
    for (let j = bj - 1; j <= bj + 1; j++) for (let i = bi - 1; i <= bi + 1; i++) {
      const px = (i + 0.15 + 0.7 * h01(i, j, 501)) * B, pz = (j + 0.15 + 0.7 * h01(i, j, 502)) * B, d = (px - x) ** 2 + (pz - z) ** 2;
      if (d < best) (best = d), (ci = i), (cj = j), (cx = px), (cz = pz);
    }
    const a = h01(ci, cj, 503) * Math.PI, c = Math.cos(a), s = Math.sin(a);
    const u = (x - cx) * c + (z - cz) * s, v = -(x - cx) * s + (z - cz) * c;
    const L = 420 + 260 * h01(ci, cj, 504), row = Math.floor(v / L), off = h01(row, ci * 31 + cj, 505) * 900;
    const Wd = 150 + 210 * h01(row, ci * 31 + cj, 506), colm = Math.floor((u + off) / Wd);
    const eu = Math.min((((u + off) / Wd) % 1 + 1) % 1, 1 - ((((u + off) / Wd) % 1 + 1) % 1)) * Wd, ev = Math.min(((v / L) % 1 + 1) % 1, 1 - (((v / L) % 1 + 1) % 1)) * L;
    const id = hash(colm, row * 131 + ci * 17 + cj * 7919, 507);
    const crop = CROPS[id % CROPS.length], shade = 0.92 + 0.16 * ((id >>> 8) & 255) / 255;
    const stripe = 1 + 0.035 * Math.sin((id & 4096 ? u : v) * 0.13);
    return { c: crop.map((q) => q * shade * stripe), edge: Math.min(eu, ev) };
  }
  function groundColor(x, z, small) {
    const h = bil(H, x, z), i = clamp(Math.round((x + HALF) / CELL), 1, N - 2), j = clamp(Math.round((z + HALF) / CELL), 1, N - 2), k = j * N + i, b = BIO[k];
    const sx = (bil(H, x + 20, z) - bil(H, x - 20, z)) / 40, sz = (bil(H, x, z + 20) - bil(H, x, z - 20)) / 40, s = Math.hypot(sx, sz);
    const n1 = fbm(x, z, 800, 4, SEED + 90), n2 = small ? 0 : perlin(x / 47, z / 47, SEED + 91) * 0.6 + perlin(x / 21, z / 21, SEED + 92) * 0.4;
    if (h < -1.5) {
      // the sea bed (seen through shallow water, and used by the map)
      const d = -h, sand = b === 4 ? [214, 200, 160] : [168, 158, 120];
      return mixc(sand, [24, 58, 84], 1 - Math.exp(-d / 14));
    }
    let c;
    const rockT = [118 + n1 * 14, 112 + n1 * 13, 103 + n1 * 11];
    if (b === 0) {
      const grass = mixc([98, 118, 52], [134, 138, 72], clamp(0.5 + n1 * 0.9 + n2 * 0.25));
      c = mixc(grass, [112, 104, 78], ss(480, 900, h + n1 * 160) * 0.75); // alpine grass turns brown
      const farm = clamp(bil(FARM, x, z));
      if (farm > 0.35) {
        const f = field(x + 26 * n1, z - 26 * n1);
        c = mixc(c, f.c, ss(0.35, 0.5, farm));
        if (f.edge < 9) c = mixc(c, [62, 80, 38], 0.75 * ss(0.35, 0.5, farm)); // hedges
      }
      const snow = ss(1020, 1180, h + n1 * 170 + n2 * 60) * ss(1.05, 0.75, s);
      c = mixc(c, rockT, ss(0.5, 0.78, s + n2 * 0.12 + ss(700, 1200, h) * 0.2));
      c = mixc(c, [234, 239, 245], snow);
    } else if (b === 1) {
      c = mixc([126, 122, 100], [150, 146, 126], clamp(0.5 + n1));
      c = mixc(c, [106, 106, 108], ss(0.5, 0.8, s + n2 * 0.1));
      c = mixc(c, [236, 241, 247], ss(20, 130, h + n1 * 90 + n2 * 26) * ss(1.1, 0.75, s));
    } else if (b === 2) {
      c = mixc([84, 112, 48], [110, 126, 58], clamp(0.5 + n1));
      const ash = ss(300, 620, h + n1 * 160 + n2 * 40);
      c = mixc(c, mixc([64, 58, 56], [92, 74, 66], clamp(0.5 + n1 + n2 * 0.4)), Math.max(ash, ss(0.6, 0.85, s)));
      c = mixc(c, [112, 62, 48], ss(960, 1130, h) * 0.6);
    } else if (b === 3) {
      const band = Math.sin(h * 0.085 + n1 * 1.2) * 0.5 + 0.5, band2 = Math.sin(h * 0.031 + 2) * 0.5 + 0.5;
      const wall = mixc(mixc([158, 88, 56], [190, 122, 80], band), [208, 164, 122], band2 * 0.5);
      c = mixc(mixc([196, 152, 104], [178, 122, 82], clamp(0.5 + n1 * 1.1 + n2 * 0.2)), wall, ss(0.28, 0.55, s));
    } else {
      c = mixc([112, 134, 62], [146, 148, 84], clamp(0.5 + n1 + n2 * 0.3));
      c = mixc(c, [222, 206, 164], ss(6.5, 3.4, h + n2 * 1.2));
    }
    // forest floor and canopy (the far trees are only this colour)
    const t = bil(TREES, x, z) / 255;
    const canopy = b === 1 ? [58, 74, 60] : b === 4 ? [66, 96, 40] : b === 2 ? [48, 78, 34] : b === 3 ? [110, 104, 66] : h > 420 ? [42, 62, 40] : [54, 74, 34];
    if (t > 0.06) c = mixc(c, canopy.map((q) => q * (1 + n2 * 0.28)), ss(0.1, 0.42, t + n2 * 0.12) * 0.92);
    // beaches and wet sand
    if (h < 5.5 && s < 0.35 && b !== 1) {
      const sand = b === 2 ? [92, 84, 78] : b === 3 ? [214, 182, 136] : [214, 198, 158];
      c = mixc(c, sand, ss(4.8, 3.0, h + n2 * 0.9));
    }
    if (h < 1.2) c = c.map((q) => q * mix(0.62, 1, ss(-0.6, 1.2, h)));
    // towns: streets and gardens
    const td = townDist(x, z);
    if (td < 1.12 && h > 2) {
      const T = W.TOWNS.reduce((a, t) => (Math.hypot(x - t.x, z - t.z) / t.r < Math.hypot(x - a.x, z - a.z) / a.r ? t : a));
      const B = W.townGrid(T, x, z), city = T.kind === 'city';
      const block = city ? [128, 126, 120] : b === 3 ? [184, 150, 112] : b === 1 ? [190, 192, 196] : mixc([116, 128, 76], [150, 144, 118], h01(B.i, B.j, 77));
      c = mixc(c, B.street ? [96, 96, 98] : block, ss(1.12, 0.9, td + n1 * 0.12) * (city ? 0.95 : 0.8));
    }
    const rd = bil(ROAD, x, z);
    if (rd < 26 && h > 1.5) c = mixc([104, 102, 98], c, ss(7, 22, rd));
    if (bil(PAVED, x, z) > 0.5) c = mixc(b === 3 ? [186, 146, 102] : b === 1 ? [168, 172, 170] : b === 4 ? [140, 148, 86] : [108, 124, 62], c, 0.12 + 0.1 * n2); // mown grass round the runways
    return c.map((q) => q * (1 + n2 * 0.07 + n1 * 0.05));
  }

  return { groundColor, field, townDist, bil, mixc };
}