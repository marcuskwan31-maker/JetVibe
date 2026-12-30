// The noise the world is made of: used by tools/make-world.mjs and by the ground painter.
// ---------- random + noise ----------
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(x, y, s) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return (h ^ (h >>> 16)) >>> 0;
}
export const h01 = (x, y, s) => hash(x, y, s) / 4294967296;
const GX = new Float64Array(16), GY = new Float64Array(16);
for (let i = 0; i < 16; i++) (GX[i] = Math.cos((i / 16) * Math.PI * 2)), (GY[i] = Math.sin((i / 16) * Math.PI * 2));
export function perlin(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const g0 = hash(xi, yi, s) & 15, g1 = hash(xi + 1, yi, s) & 15, g2 = hash(xi, yi + 1, s) & 15, g3 = hash(xi + 1, yi + 1, s) & 15;
  const a = GX[g0] * xf + GY[g0] * yf, b = GX[g1] * (xf - 1) + GY[g1] * yf;
  const c = GX[g2] * xf + GY[g2] * (yf - 1), d = GX[g3] * (xf - 1) + GY[g3] * (yf - 1);
  return 1.4 * (a + (b - a) * u + (c - a + (a - b - c + d) * u) * v);
}
// fractal noise; size: meters of the biggest bumps
export function fbm(x, z, size, oct, s) {
  let sum = 0, amp = 1, norm = 0, f = 1 / size;
  for (let o = 0; o < oct; o++) {
    sum += perlin(x * f, z * f, s + o * 101) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}
export function ridged(x, z, size, oct, s) {
  let sum = 0, amp = 1, norm = 0, weight = 1, f = 1 / size;
  for (let o = 0; o < oct; o++) {
    let v = 1 - Math.abs(perlin(x * f, z * f, s + o * 131));
    v = v * v * weight;
    weight = Math.min(1, Math.max(0, v * 2));
    sum += v * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ss = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a, b, t) => a + (b - a) * t;
export const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
export const smax = (a, b, k) => -smin(-a, -b, k);

