// A helper thread that looks after the land near the plane, so the game itself never waits:
//   - paints 1 km squares of ground with a dot every 4 m (the whole-map picture has 16 m dots)
//   - plants the trees of 512 m squares: which kind, where and how tall
import * as W from './worlddata.js';
import { fbm, hash, rng, ss, clamp } from './worldnoise.js';
import { makePainter, roadMap } from './groundpaint.js';

const N = W.MAP_N, CELL = W.MAP_CELL, HALF = W.MAP_HALF;
export const PAINT = 1024, DOTS = 256, PLOT = 512; // (the game uses the same numbers)
let P = null, M = null;

function paint(i, j) {
  const out = new Uint8ClampedArray(DOTS * DOTS * 4), step = PAINT / DOTS;
  for (let y = 0, o = 0; y < DOTS; y++) for (let x = 0; x < DOTS; x++, o += 4) {
    const c = P.groundColor(i * PAINT + (x + 0.5) * step, j * PAINT + (y + 0.5) * step, false);
    (out[o] = c[0]), (out[o + 1] = c[1]), (out[o + 2] = c[2]), (out[o + 3] = 255);
  }
  return new Uint8Array(out.buffer);
}

// kinds of tree (the pictures in world/trees.webp): 0 spruce, 1 narrow spruce, 2 oak, 3 birch,
// 4 palm, 5 dry shrub, 6 jungle tree, 7 bush
const heights = [[15, 29], [8, 17], [14, 23], [13, 22], [10, 17], [3, 7], [14, 26], [3, 6]];
function plant(i, j) {
  const r = rng(hash(i, j, 991)), step = 10.5, n = Math.floor(PLOT / step), list = [];
  const x0 = i * PLOT, z0 = j * PLOT;
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
    const lx = (a + r()) * step, lz = (b + r()) * step, x = x0 + lx, z = z0 + lz, u = r(), v = r(), w = r();
    const gi = Math.round((x + HALF) / CELL), gj = Math.round((z + HALF) / CELL);
    if (gi < 1 || gj < 1 || gi > N - 2 || gj > N - 2) continue;
    const k = gj * N + gi, h = P.bil(M.H, x, z);
    if (h < 2.2 || M.PAVED[k]) continue;
    const bio = M.BIO[k], dens = P.bil(M.TREES, x, z) / 255;
    let kind = -1;
    if (u < dens * (bio === 3 ? 1.4 : 0.9)) {
      if (bio === 0) {
        const high = h + 240 * fbm(x, z, 1300, 2, 611);
        kind = v < ss(120, 420, high) ? (w < 0.7 ? 0 : 1) : v < 0.55 + 0.4 * fbm(x, z, 500, 2, 612) ? 2 : w < 0.75 ? 3 : 0;
      } else kind = bio === 1 ? (w < 0.75 ? 1 : 0) : bio === 2 ? (h < 14 && v < 0.6 ? 4 : v < 0.8 ? 6 : 2) : bio === 3 ? (v < 0.7 ? 5 : 7) : v < 0.62 ? 4 : v < 0.8 ? 6 : 7;
    } else if (bio === 0 && M.FARM[k] > 0.4 && u > 0.35) {
      const e = P.field(x + 26 * fbm(x, z, 800, 4, 7821), z - 26 * fbm(x, z, 800, 4, 7821)).edge; // hedges between the fields
      if (e < 7) kind = v < 0.72 ? 7 : v < 0.9 ? 2 : 3;
    } else if (bio === 4 && h > 3 && h < 6.5 && u > 0.93) kind = 4; // palms along the beach
    if (kind < 0) continue;
    if (M.ROAD[k] < 60 && P.bil(M.ROAD, x, z) < 15) continue;
    if (P.townDist(x, z) < 1.1) {
      const T = W.TOWNS.find((t) => Math.hypot(x - t.x, z - t.z) < t.r * 1.1);
      if (W.townGrid(T, x, z).street) continue;
    }
    const [lo, hi] = heights[kind];
    const tall = lo + (hi - lo) * r();
    list.push([lx, h - 0.3 - (kind === 2 || kind === 3 ? tall * 0.1 : 0), lz, clamp(tall * 4, 0, 255), kind, r() * 255]);
  }
  // in a random order: far away only the first ones are drawn
  for (let q = list.length - 1; q > 0; q--) {
    const o = Math.floor(r() * (q + 1));
    [list[q], list[o]] = [list[o], list[q]];
  }
  const pos = new Float32Array(list.length * 3), info = new Uint8Array(list.length * 4);
  let lo = 1e9, hi = -1e9;
  list.forEach((t, q) => {
    pos.set(t.slice(0, 3), q * 3);
    info.set([t[3], t[4], t[5], (q / list.length) * 255], q * 4);
    (lo = Math.min(lo, t[1])), (hi = Math.max(hi, t[1] + 26));
  });
  return { pos, info, lo, hi };
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = ({ data: m }) => {
  if (m.type === 'init') {
    const FARM = Float32Array.from(m.farm, (v) => v / 255), BIO = m.kind.map((v) => v & 7), PAVED = m.kind.map((v) => (v & 8 ? 1 : 0));
    M = { H: m.H, TREES: m.trees, FARM, BIO, PAVED, ROAD: roadMap() };
    P = makePainter(M);
    postMessage({ type: 'ready' });
  } else if (m.type === 'paint') {
    const px = paint(m.i, m.j);
    postMessage({ type: 'paint', i: m.i, j: m.j, px }, [px.buffer]);
  } else if (m.type === 'plant') {
    const t = plant(m.i, m.j);
    postMessage({ type: 'plant', i: m.i, j: m.j, ...t }, [t.pos.buffer, t.info.buffer]);
  }
};
