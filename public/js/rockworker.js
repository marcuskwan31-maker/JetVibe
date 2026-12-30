// A helper thread: works out the rock texture while the world is still downloading (materials.js).
// ---------- seamless noise for the rock texture ----------
function hash2(x, y, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
// (which way each of the 1024 slopes points, worked out once)
const COS = Float64Array.from({ length: 1024 }, (_, i) => Math.cos((i / 1024) * Math.PI * 2)), SIN = Float64Array.from({ length: 1024 }, (_, i) => Math.sin((i / 1024) * Math.PI * 2));
const mod = (a, p) => ((a % p) + p) % p;
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function perlin(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const g = (ix, iy, dx, dy) => {
    const a = hash2(mod(ix, period), mod(iy, period), seed) & 1023;
    return COS[a] * dx + SIN[a] * dy;
  };
  const u = fade(xf), v = fade(yf);
  const a = g(xi, yi, xf, yf), b = g(xi + 1, yi, xf - 1, yf), c = g(xi, yi + 1, xf, yf - 1), d = g(xi + 1, yi + 1, xf - 1, yf - 1);
  return 1.4 * (a + (b - a) * u + (c - a + (a - b - c + d) * u) * v);
}
function fbm(u, v, freq, oct, seed) {
  let s = 0, a = 1, n = 0;
  for (let o = 0; o < oct; o++) {
    s += perlin(u * freq, v * freq, freq, seed + o * 17) * a;
    n += a;
    a *= 0.5;
    freq *= 2;
  }
  return s / n;
}
// cracks between random cells (F2 - F1 of cell noise), seamless
function cracks(u, v, cells, seed) {
  const x = u * cells, y = v * cells;
  const cx = Math.floor(x), cy = Math.floor(y);
  let f1 = 9, f2 = 9;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const gx = cx + ox, gy = cy + oy;
      const h = hash2(mod(gx, cells), mod(gy, cells), seed);
      const px = gx + (h & 255) / 255, py = gy + ((h >>> 8) & 255) / 255;
      const d = Math.hypot(px - x, py - y);
      if (d < f1) (f2 = f1), (f1 = d);
      else if (d < f2) f2 = d;
    }
  }
  return f2 - f1;
}

// RGBA: r = big tone, g = speckles, b = grass detail, a = height
function rock(size) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const crack = Math.min(1, cracks(u, v, 7, 3) / 0.12);
      const fine = Math.min(1, cracks(u, v, 23, 9) / 0.1);
      const bumps = fbm(u, v, 4, 5, 21) * 0.5 + 0.5;
      const height = Math.min(1, Math.max(0, bumps * 0.55 + crack * 0.3 + fine * 0.15));
      const i = (y * size + x) * 4;
      data[i] = Math.max(0, Math.min(255, (fbm(u, v, 2, 4, 41) * 0.5 + 0.5) * 255));
      data[i + 1] = Math.max(0, Math.min(255, (fbm(u, v, 32, 2, 51) * 0.5 + 0.5) * 255));
      data[i + 2] = Math.max(0, Math.min(255, (fbm(u, v, 16, 3, 61) * 0.5 + 0.5) * 255));
      data[i + 3] = height * 255;
    }
  }
  return data;
}
onmessage = ({ data: size }) => {
  const d = rock(size);
  postMessage(d, [d.buffer]);
};
