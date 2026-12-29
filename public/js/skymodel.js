// The sky's physics, with no other code in it (so it also runs in Node for testing).
// Single scattering of sunlight in an Earth-sized atmosphere:
//   Rayleigh (air molecules: scatters blue the most) and Mie (haze: bright glow around the sun).
// Units: meters; colors are linear RGB; the sun gives SUN_E of light (W/m2-ish) above the air.

export const R_EARTH = 6360e3;
export const R_TOP = 6420e3; // the atmosphere is 60 km thick
export const H_R = 8000; // Rayleigh scale height
export const H_M = 1200; // Mie scale height
export const BETA_R = [5.802e-6, 13.558e-6, 33.1e-6]; // Rayleigh scattering at sea level, per meter
export const BETA_M = 3.996e-6; // Mie scattering at sea level
export const BETA_M_EXT = 4.44e-6; // Mie extinction (scattering + absorption)
export const MIE_G = 0.76; // how much haze scatters forward
export const SUN_E = 12;

export const phaseR = (mu) => (3 / (16 * Math.PI)) * (1 + mu * mu);
export const phaseM = (mu, g = MIE_G) => ((1 - g * g) / (4 * Math.PI)) / Math.pow(1 + g * g - 2 * g * mu, 1.5);

// distance along the ray from height h (above sea level, starting straight above the planet
// center) in direction (dx, dy, dz) to the sphere of radius r; -1 if it misses
function toSphere(h, dy, r) {
  const oy = R_EARTH + h;
  const b = oy * dy, c = oy * oy - r * r;
  const disc = b * b - c;
  if (disc < 0) return -1;
  const s = Math.sqrt(disc);
  if (-b - s > 0) return -b - s;
  return -b + s > 0 ? -b + s : -1;
}

// optical depth (Rayleigh, Mie) from a point at height h, toward a direction with vertical part dy
function opticalDepth(h, dy, steps = 12) {
  if (toSphere(h, dy, R_EARTH) > 0 && dy < 0) return null; // the planet is in the way
  const len = toSphere(h, dy, R_TOP);
  let odR = 0, odM = 0;
  const ds = len / steps;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) * ds;
    const y = R_EARTH + h + dy * t, x = Math.sqrt(Math.max(0, 1 - dy * dy)) * t;
    const hh = Math.hypot(x, y) - R_EARTH;
    odR += Math.exp(-hh / H_R) * ds;
    odM += Math.exp(-hh / H_M) * ds;
  }
  return [odR, odM];
}

// how much of the sunlight is left after crossing the air down to height h (RGB)
export function sunTransmittance(sun, h = 0) {
  const od = opticalDepth(h, sun[1], 32);
  if (!od) return [0, 0, 0];
  return BETA_R.map((b) => Math.exp(-(b * od[0] + BETA_M_EXT * od[1])));
}

// sky light (RGB radiance) seen from height h0 looking along d (unit vector), sun along sun.
// amb: light coming from the whole sky (RGB); scattering that too is a simple stand-in for
// light that bounces more than once, which makes the horizon paler and bluer, like a real one.
export function skyRadiance(d, sun, h0 = 200, steps = 32, amb = [0, 0, 0]) {
  const dy = Math.max(d[1], -0.02);
  const dir = [d[0], dy, d[2]];
  const nl = Math.hypot(...dir);
  dir[0] /= nl; dir[1] /= nl; dir[2] /= nl;
  let len = toSphere(h0, dir[1], R_TOP);
  const ground = toSphere(h0, dir[1], R_EARTH);
  if (ground > 0) len = Math.min(len, ground);
  const ds = len / steps;
  let odR = 0, odM = 0;
  const sumR = [0, 0, 0], sumM = [0, 0, 0], sumA = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) * ds;
    // position relative to the planet center (2D is enough for height; 3D for the sun angle)
    const px = dir[0] * t, py = R_EARTH + h0 + dir[1] * t, pz = dir[2] * t;
    const r = Math.hypot(px, py, pz);
    const h = r - R_EARTH;
    const dR = Math.exp(-h / H_R) * ds, dM = Math.exp(-h / H_M) * ds;
    odR += dR;
    odM += dM;
    for (let c = 0; c < 3; c++) sumA[c] += (BETA_R[c] * dR + BETA_M * dM) * amb[c] * Math.exp(-(BETA_R[c] * odR + BETA_M_EXT * odM));
    // the sun's height above this point's horizon
    const up = [px / r, py / r, pz / r];
    const sunUp = up[0] * sun[0] + up[1] * sun[1] + up[2] * sun[2];
    const odL = opticalDepth(h, sunUp, 8);
    if (!odL) continue;
    for (let c = 0; c < 3; c++) {
      const att = Math.exp(-(BETA_R[c] * (odR + odL[0]) + BETA_M_EXT * (odM + odL[1])));
      sumR[c] += dR * att;
      sumM[c] += dM * att;
    }
  }
  const mu = dir[0] * sun[0] + dir[1] * sun[1] + dir[2] * sun[2];
  const pR = phaseR(mu), pM = phaseM(mu);
  return [0, 1, 2].map((c) => SUN_E * (sumR[c] * BETA_R[c] * pR + sumM[c] * BETA_M * pM) + sumA[c]);
}

// average sky light over the upper half of the sky (a quick, coarse look)
export function skyAverage(sun, amb = [0, 0, 0]) {
  const avg = [0, 0, 0];
  let w = 0;
  for (let y = 0; y < 8; y++) {
    const el = ((y + 0.5) / 8) * (Math.PI / 2);
    for (let x = 0; x < 16; x++) {
      const az = (x / 16) * 2 * Math.PI;
      const c = skyRadiance([Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)], sun, 200, 16, amb);
      const k = Math.cos(el);
      for (let i = 0; i < 3; i++) avg[i] += c[i] * k;
      w += k;
    }
  }
  return avg.map((c) => c / w);
}

// the sky as a picture: W x H, x = direction around (azimuth), y = height above the horizon
// (squeezed so there is more detail near the horizon). Returns RGBA floats.
export const lutDir = (u, v) => {
  const az = (u - 0.5) * 2 * Math.PI;
  const el = v * v * (Math.PI / 2);
  return [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];
};
export function skyLut(sun, W = 192, H = 96) {
  // light from the whole sky, bounced twice (a coarse sky first, then that sky lighting the air)
  const a1 = skyAverage(sun);
  const amb = skyAverage(sun, a1).map((c, i) => c + a1[i] * 0.5);
  const out = new Float32Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const c = skyRadiance(lutDir((x + 0.5) / W, (y + 0.5) / H), sun, 200, 32, amb);
      const i = (y * W + x) * 4;
      out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; out[i + 3] = 1;
    }
  }
  return out;
}

// the sun 10 degrees above the horizon, in the afternoon direction the game had
export function sunDirection(elevationDeg = 10, azimuth = Math.atan2(-0.48, -0.62)) {
  const el = (elevationDeg * Math.PI) / 180;
  return [Math.cos(el) * Math.cos(azimuth), Math.sin(el), Math.cos(el) * Math.sin(azimuth)];
}
