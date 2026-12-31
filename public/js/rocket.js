// The launch site on the red mesa: every few minutes a rocket goes up, and its first stage comes back and
// lands beside the pad. Where everything is depends only on the time since the launch (T), so the smoke
// needs no memory: the graphics card works out every cloud of it by itself.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { LAUNCH } from './worlddata.js';
import { heightAt } from './ground.js';
import { addSunShadow } from './materials.js';
import { part, box, pipe } from './weapons.js';
import { blotches } from './effects.js';
import { light } from './atmosphere.js';
import { save, store, earn } from './save.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const WHITE = '#e6e8e8', RED = '#a8291c', GREY = '#7f868b', DARK = '#23272b', STEEL = '#59636b', SAND = '#75695b', CONCRETE = '#76736b';
const R = 2.9, LONG = 44; // (the first stage: how thick and how long)
export const SEP = 50, DOWN = 124; // T of the separation, and of the landing
const COAST = 60, BURN = DOWN - SEP - COAST, SLOW = 7; // (the last burn: how long, and half of how hard it brakes)
const EVERY = 330, REST = 75; // seconds from one launch to the next, and how long the booster at least stands there
const LEG = 3.1; // (it stands this high on its legs)
const TOP = 6; // the pad is a hill of concrete, this high

// ---------- the way up, and the way back ----------
const DX = LAUNCH.down[0], DZ = LAUNCH.down[1];
const up = (t) => (t > 0 ? 3.2 * t * t : 0), out = (t) => (t > 0 ? 0.012 * t * t * t : 0);
const LEAN = [[0, 0], [8, 0], [SEP, 0.27], [SEP + 9, -1.3], [SEP + 17, -1.3], [SEP + 40, -0.2], [SEP + 58, -0.1], [SEP + 68, 0], [1e9, 0]];
function lean(t) {
  let i = 1;
  while (LEAN[i][0] < t) i++;
  const [a, p] = LEAN[i - 1], [b, q] = LEAN[i];
  return p + (q - p) * smooth(a, b, t);
}
// where the bottom of the first stage is at T (out: a Vector3)
export function boosterAt(t, o) {
  const { x, z, y } = LAUNCH, L = LAUNCH.land;
  if (t <= SEP) return o.set(x + DX * out(t), y + TOP + up(t), z + DZ * out(t));
  if (t >= DOWN) return o.set(L.x, L.y + LEG, L.z);
  const b = DOWN - t;
  if (b <= BURN) return o.set(L.x, L.y + LEG + SLOW * b * b, L.z);
  // from one to the other in a smooth line
  const s = (t - SEP) / COAST, s2 = s * s, s3 = s2 * s, h0 = 2 * s3 - 3 * s2 + 1, h1 = s3 - 2 * s2 + s, h2 = -2 * s3 + 3 * s2, h3 = s3 - s2;
  const D = out(SEP), V = 0.036 * SEP * SEP * COAST, go = (p, d, l) => h0 * (p + d * D) + h1 * d * V + h2 * l;
  return o.set(go(x, DX, L.x), h0 * (y + TOP + up(SEP)) + h1 * 6.4 * SEP * COAST + h2 * (L.y + LEG + SLOW * BURN * BURN) - h3 * 2 * SLOW * BURN * COAST, go(z, DZ, L.z));
}
const second = (t, o) => {
  const s = Math.max(0, t - SEP);
  boosterAt(Math.min(t, SEP), o);
  o.x += DX * (90 * s + 9 * s * s);
  o.y += 320 * s + 3 * s * s;
  o.z += DZ * (90 * s + 9 * s * s);
  return o;
};

// ---------- what stands there all the time ----------
const beam = (a, b, r, col) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = pipe(r, r, d.length(), 6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  return part(g, col);
};
// a tower of steel: middle, foot, top, half its width at the bottom and at the top
const lattice = (x, z, y0, y1, w0, w1, n, col, thick = 0.4) => {
  const G = [], C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], at = (k, i) => { const u = i / n, w = w0 + (w1 - w0) * u; return [x + C[k % 4][0] * w, y0 + (y1 - y0) * u, z + C[k % 4][1] * w]; };
  for (let k = 0; k < 4; k++) G.push(beam(at(k, 0), at(k, n), thick, col));
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) G.push(beam(at(k, i + 1), at(k + 1, i + 1), thick * 0.6, col), beam(i % 2 ? at(k, i) : at(k + 1, i), i % 2 ? at(k + 1, i + 1) : at(k, i + 1), thick * 0.45, col));
  return G;
};
function landingMark() {
  const c = document.createElement('canvas'), n = 512, r = n / 2, g = ((c.width = c.height = n), c.getContext('2d'));
  g.fillStyle = '#55585a';
  g.fillRect(0, 0, n, n);
  for (let i = 0; i < 6000; i++) (g.fillStyle = `rgba(${Math.random() < 0.4 ? '255,255,255' : '0,0,0'},0.05)`), g.fillRect(Math.random() * n, Math.random() * n, 2 + Math.random() * 6, 2 + Math.random() * 6);
  const ring = (k, w, s) => { g.strokeStyle = s; g.lineWidth = w; g.beginPath(); g.arc(r, r, r * k, 0, 7); g.stroke(); };
  ring(0.93, 12, '#e2b32a');
  ring(0.55, 15, '#e9ebe6');
  // a star with four points
  g.fillStyle = '#e9ebe6';
  g.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832, q = r * (i % 2 ? 0.1 : 0.42); g.lineTo(r + Math.sin(a) * q, r - Math.cos(a) * q); }
  g.fill();
  // black from many landings
  const s = g.createRadialGradient(r, r, 0, r, r, r * 0.8);
  s.addColorStop(0, 'rgba(18,16,15,0.85)');
  s.addColorStop(0.45, 'rgba(18,16,15,0.38)');
  s.addColorStop(1, 'rgba(18,16,15,0)');
  g.fillStyle = s;
  g.fillRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
// the highest and the lowest ground within r
const around = (x, z, r) => {
  let lo = 1e9, hi = -1e9;
  for (let a = 0; a < 6.3; a += 0.4) for (const k of [0, 0.5, 1]) { const y = heightAt(x + Math.sin(a) * r * k, z + Math.cos(a) * r * k); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  return [lo, hi];
};
// s: the scenery (its boxes, lamps and what can be hit)
export function buildLaunch(s) {
  const P = LAUNCH, L = P.land, H = P.hall, G = [], add = (...l) => G.push(...l);
  const [low, high] = around(P.x, P.z, 62), y = (P.y = high + 0.3), dig = low - y - 6;
  const [l0, l1] = around(L.x, L.z, 36);
  L.y = l1 + 0.6;
  // the pad: a hill of concrete with a trench for the fire
  add(part(pipe(40, 60, TOP, 8).rotateY(Math.PI / 8), CONCRETE, 0, TOP / 2, 0), part(pipe(60, 60, -dig, 8).rotateY(Math.PI / 8), SAND, 0, dig / 2, 0), part(box(12, 0.5, 92), '#3b3833', 0, TOP - 0.1, 0), part(box(9, 0.6, 70), '#1d1b19', 0, TOP - 0.05, 0));
  // the ring it stands on
  add(part(new THREE.TorusGeometry(4.2, 0.6, 8, 28), STEEL, 0, TOP + 0.5, 0, 0, Math.PI / 2));
  // the tower beside it, with arms that hold it
  add(...lattice(15, 0, TOP, TOP + 84, 4.5, 4.5, 14, RED, 0.42));
  for (let i = 2; i <= 14; i += 3) add(part(box(9, 0.4, 9), WHITE, 15, TOP + i * 6, 0));
  add(part(box(2.4, 82, 2.4), WHITE, 15, TOP + 41, 0));
  add(beam([15, TOP + 84, 0], [15, TOP + 104, 0], 0.4, WHITE), beam([15, TOP + 84, 4], [-3, TOP + 90, 4], 0.45, RED), beam([15, TOP + 90, 4], [-3, TOP + 90, 4], 0.3, RED), beam([15, TOP + 84, 4], [15, TOP + 90, 4], 0.4, RED));
  // four masts that catch the lightning
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const x = a * 58, z = b * 58;
    add(...lattice(x, z, -4, 96, 3.4, 0.7, 10, GREY, 0.28), beam([x, 96, z], [x, 118, z], 0.35, WHITE));
    s.solids.add(P.x + x, P.z + z, 0, 6, 6, y + 116);
    s.lamps.push([P.x + x, y + 118, P.z + z, 1, 0.1, 0.05, 2.2, 2]);
    // (and lights that shine on the rocket)
    s.lamps.push([P.x + x * 0.94, y + 22, P.z + z * 0.94, 1, 0.94, 0.82, 4, 0]);
  }
  for (const [a, b] of [[-1, -1], [1, 1]]) add(beam([a * 58, 116, b * 58], [-a * 58, 116, b * 58], 0.07, DARK), beam([a * 58, 116, b * 58], [a * 58, 116, -b * 58], 0.07, DARK));
  // fuel in round tanks, water in a high one
  for (const [x, z, r, c] of [[-92, -46, 10, WHITE], [-92, -18, 10, WHITE], [-88, 64, 7, '#c9d3d8']]) {
    const g = heightAt(P.x + x, P.z + z) - y;
    add(part(new THREE.SphereGeometry(r, 22, 14), c, x, g + r + 3, z), part(new THREE.TorusGeometry(r + 0.1, 0.25, 6, 26), STEEL, x, g + r + 3, z, 0, Math.PI / 2));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832; add(beam([x + Math.sin(a) * r * 0.97, g + r + 3, z + Math.cos(a) * r * 0.97], [x + Math.sin(a) * r, g - 3, z + Math.cos(a) * r], 0.3, STEEL)); }
    add(beam([x + r, g + 2, z], [-44, 2, z * 0.4], 0.45, WHITE));
    s.solids.add(P.x + x, P.z + z, 0, r * 1.7, r * 1.7, y + g + 2 * r + 3);
  }
  {
    const x = 74, z = -76, g = heightAt(P.x + x, P.z + z) - y;
    add(part(pipe(2, 3, 46, 12), WHITE, x, g + 20, z), part(new THREE.SphereGeometry(8.5, 22, 14), WHITE, x, g + 48, z), part(pipe(8.62, 8.62, 2.4, 26), RED, x, g + 48, z));
    s.solids.add(P.x + x, P.z + z, 0, 12, 12, y + g + 57);
    s.lamps.push([P.x + x, y + g + 58, P.z + z, 1, 0.1, 0.05, 1.8, 2]);
  }
  s.solids.add(P.x, P.z, 0, 84, 84, y + TOP);
  s.solids.add(P.x + 15, P.z, 0, 10, 10, y + TOP + 100);
  s.lamps.push([P.x + 15, y + TOP + 105, P.z, 1, 0.1, 0.05, 2.8, 2]);
  for (let i = 1; i < 6; i++) s.lamps.push([P.x + 9.6, y + TOP + i * 14, P.z, 1, 0.86, 0.6, 1.5, 0]);
  // the landing pad
  add(part(pipe(L.r, L.r + 2, L.y - l0 + 5, 48), CONCRETE, L.x - P.x, (L.y + l0 - 5) / 2 - y, L.z - P.z));
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832; s.lamps.push([L.x + Math.sin(a) * (L.r - 1), L.y + 0.4, L.z + Math.cos(a) * (L.r - 1), 1, 0.72, 0.3, 0.9, 0]); }
  // the way from the hall to the pad, and on to the landing pad
  const road = (x0, z0, x1, z1, w) => {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 24), a = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i < n; i++) {
      const at = (k) => [x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n], [ax, az] = at(i), [bx, bz] = at(i + 1), h0 = heightAt(ax, az), h1 = heightAt(bx, bz), l = d / n;
      add(part(box(w, 4, l + 1.2).rotateX(-Math.atan2(h1 - h0, l)), i % 2 ? '#7f7263' : '#796d5f', (ax + bx) / 2 - P.x, (h0 + h1) / 2 - 1.45 - y, (az + bz) / 2 - P.z, a));
    }
  };
  road(H.x, H.z, P.x + 34, P.z - 10, 26);
  road(H.x, H.z, L.x, L.z - L.r + 4, 12);
  // the hall where the rockets are put together: no windows, but doors as high as a rocket
  const hy = around(H.x, H.z, 48)[0] - 2, turn = 0.35, hall = (g, c, x, h, z) => add(part(g, c, H.x - P.x + x * Math.cos(turn) + z * Math.sin(turn), hy - y + h, H.z - P.z - x * Math.sin(turn) + z * Math.cos(turn), turn));
  hall(box(64, 104, 54), '#b9bbb8', 0, 52, 0);
  hall(box(65, 3, 55), '#d9611c', 0, 97, 0);
  hall(box(65, 1.4, 55), GREY, 0, 104.4, 0);
  hall(box(30, 40, 40), '#a3a7a8', 46, 20, 6);
  hall(box(31, 1.2, 41), GREY, 46, 40.4, 6);
  for (const s1 of [-1, 1]) {
    hall(box(17, 86, 0.8), '#4a5258', s1 * 17, 43, 27.2);
    for (let i = 1; i < 8; i++) hall(box(17.2, 0.5, 1.2), '#8d9498', s1 * 17, i * 10.8, 27.3);
    hall(box(1.2, 86, 1.4), '#d9611c', s1 * 26.4, 43, 27.3);
  }
  for (let i = 0; i < 6; i++) hall(box(0.8, 100, 0.8), '#9a9e9e', -32.1, 50, -22.5 + i * 9);
  hall(box(12, 24, 0.8), '#4a5258', 46, 12, 26.3);
  for (const [x, z, r] of [[-14, -10, 5], [14, -10, 5]]) hall(pipe(r, r, 3), GREY, x, 106, z);
  s.solids.add(H.x, H.z, turn, 64, 54, hy + 105);
  s.solids.add(H.x + 46 * Math.cos(turn) + 6 * Math.sin(turn), H.z - 46 * Math.sin(turn) + 6 * Math.cos(turn), turn, 30, 40, hy + 41);
  const m = new THREE.Mesh(mergeGeometries(G), addSunShadow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.08, side: THREE.DoubleSide }), { key: '-target' }));
  m.position.set(P.x, y, P.z);
  const t = new THREE.Mesh(new THREE.CircleGeometry(L.r - 0.1, 48).rotateX(-Math.PI / 2), addSunShadow(new THREE.MeshStandardMaterial({ map: landingMark(), roughness: 0.9 })));
  t.position.set(L.x, L.y + 0.04, L.z);
  m.castShadow = m.receiveShadow = t.receiveShadow = true;
  m.name = 'launch site';
  s.group.add(m, t);
  // the control centre and some huts
  s.startBoxes();
  s.box(H.x + 10, hy, H.z - 84, 0.35, 74, 15, 26, 4, 0xc4c8ca);
  for (const [x, z] of [[96, -40], [104, -8], [92, 30]]) s.box(H.x + x, heightAt(H.x + x, H.z + z) - 2, H.z + z, 0.35, 22, 9, 14, 0, 0xc4b8a6);
  s.endBoxes();
  s.lamps.push([H.x, hy + 108, H.z, 1, 0.1, 0.05, 2.6, 2]);
  for (const x of [-24, 0, 24]) s.lamps.push([H.x + x * Math.cos(turn) + 29 * Math.sin(turn), hy + 91, H.z - x * Math.sin(turn) + 29 * Math.cos(turn), 1, 0.85, 0.6, 2.4, 0]);
}

// ---------- the rocket ----------
function skin() {
  // around: 512 dots; from the bottom to the top of both stages
  const c = document.createElement('canvas'), W = 512, h = 2048, g = ((c.width = W), (c.height = h), c.getContext('2d')), all = LONG + 14, Y = (m) => h - (m / all) * h;
  g.fillStyle = '#e9ebea';
  g.fillRect(0, 0, W, h);
  for (let i = 1; i < 14; i++) (g.fillStyle = 'rgba(40,50,58,0.16)'), g.fillRect(0, Y(i * 4.2), W, 2);
  for (let i = 0; i < 900; i++) (g.fillStyle = `rgba(60,64,66,${Math.random() * 0.05})`), g.fillRect(Math.random() * W, Math.random() * h, 2 + Math.random() * 5, 20 + Math.random() * 130);
  const band = (a, b, col) => ((g.fillStyle = col), g.fillRect(0, Y(b), W, Y(a) - Y(b)));
  band(LONG - 5, LONG, '#22262a'); // (where the stages come apart)
  band(LONG - 6.2, LONG - 5.4, '#d9611c');
  band(LONG + 12, LONG + 13, '#d9611c');
  band(0, 2.6, '#2b2e31');
  band(2.6, 3.4, '#d9611c');
  for (const x of [W * 0.25, W * 0.75]) {
    g.save();
    g.translate(x, Y(22));
    g.rotate(-Math.PI / 2);
    g.fillStyle = '#1d3a55';
    g.font = '700 124px "Arial Narrow", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.scale(1, W / (R * 2 * Math.PI) / (h / all));
    g.fillText('HALDEN', 0, 4);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
// a pipe from a to b meters up, with the right piece of the picture on it
const tube = (a, b) => {
  const g = new THREE.CylinderGeometry(R, R, b - a, 40, 1, true).translate(0, (a + b) / 2, 0), uv = g.attributes.uv, all = LONG + 14;
  for (let i = 0; i < uv.count; i++) uv.setY(i, (a + uv.getY(i) * (b - a)) / all);
  return g;
};
const lathe = (pts, n = 40) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), Yup = new THREE.Vector3(0, 1, 0);

export class Rocket {
  constructor(scene, small = false) {
    this.t = -(90 + Math.random() * 120);
    this.group = new THREE.Group();
    this.group.name = 'rocket';
    scene.add(this.group);
    const skinMap = skin();
    const body = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.42, metalness: 0.05 });
    this.paint = body(skinMap);
    const paint2 = body(skinMap), plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25, side: THREE.DoubleSide });
    // first stage: (0, 0, 0) is the middle of its bottom end
    this.one = new THREE.Group();
    const bells = [[0, 0], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.sin((i / 8) * 6.2832) * 1.95, Math.cos((i / 8) * 6.2832) * 1.95])];
    const bell = (x, z, k, y) => part(lathe([[0.16, 1.3], [0.3, 0.9], [0.52, 0.3], [0.62, -0.25]], 14).scale(k, k, k), '#4a4644', x, y, z);
    this.one.add(new THREE.Mesh(tube(0, LONG), this.paint), new THREE.Mesh(mergeGeometries([part(pipe(R - 0.02, R - 0.02, 0.3, 32), DARK, 0, 0.2, 0), part(pipe(R - 0.05, R - 0.05, 0.2, 32), DARK, 0, LONG - 0.6, 0), ...bells.map(([x, z]) => bell(x, z, 1, -0.35)), ...[0, 1].map((i) => part(pipe(0.16, 0.16, 34, 8), '#d4d7d6', i ? -R - 0.05 : R + 0.05, 21, 0))]), plain));
    // four legs (folded up against the side, until just before the landing)
    const leg = mergeGeometries([part(box(2.1, 11, 0.5), '#2d3134', 0, 5.5, 0.1), part(box(1.6, 10.6, 0.3), '#e3e5e4', 0, 5.4, 0.42), part(box(2.8, 0.5, 2), DARK, 0, 11.1, 0.1)]);
    const strut = part(pipe(0.26, 0.26, 1, 8).translate(0, 0.5, 0), '#8e9498');
    this.legs = [0, 1, 2, 3].map((i) => {
      const turn = new THREE.Group(), o = new THREE.Mesh(leg, plain), s = new THREE.Mesh(strut, plain);
      turn.rotation.y = (i / 4) * 6.2832 + Math.PI / 4;
      o.position.set(0, 1.5, R + 0.05);
      turn.add(o, s);
      this.one.add(turn);
      return { o, s };
    });
    // four grids that steer it on the way down
    const bars = [part(box(2, 0.16, 0.5), GREY, 0, -1.2, 0), part(box(2, 0.16, 0.5), GREY, 0, 1.2, 0)];
    for (let i = 0; i <= 4; i++) bars.push(part(box(0.09, 2.4, 0.5), GREY, -1 + i * 0.5, 0, 0));
    for (let i = 1; i < 5; i++) bars.push(part(box(2, 0.09, 0.5), GREY, 0, -1.2 + i * 0.48, 0));
    const grid = mergeGeometries(bars.map((g) => g.translate(0, 1.4, 0)));
    this.fins = [0, 1, 2, 3].map((i) => {
      const turn = new THREE.Group(), o = new THREE.Mesh(grid, plain);
      turn.rotation.y = (i / 4) * 6.2832;
      o.position.set(0, LONG - 3.6, R + 0.1);
      turn.add(o);
      this.one.add(turn);
      return o;
    });
    // second stage and the nose
    this.two = new THREE.Group();
    const nose = lathe([[R, 14], [3.5, 15.4], [3.5, 22], [3.36, 24], [2.95, 26], [2.2, 27.9], [1.2, 29.3], [0.45, 29.9], [0, 30]].map(([r, y]) => [r, y - 0]));
    this.two.add(new THREE.Mesh(tube(LONG, LONG + 14).translate(0, -LONG, 0), paint2), new THREE.Mesh(mergeGeometries([part(nose, '#e9ebea'), part(pipe(3.52, 3.52, 0.5, 40), '#d9611c', 0, 16.4, 0), part(pipe(3.52, 3.52, 0.12, 40), GREY, 0, 21.6, 0), part(pipe(R - 0.05, R - 0.05, 0.2, 32), DARK, 0, 0.2, 0)]), plain), new THREE.Mesh(bell(0, 0, 2.4, -1), plain));
    this.group.add(this.one, this.two);
    this.group.traverse((o) => o.isMesh && ((o.castShadow = true), (o.receiveShadow = true)));
    this.makeSmoke(small ? 0.55 : 1);
    this.said = {};
    this.pose();
  }

  // ---------- smoke and fire ----------
  makeSmoke(k) {
    const NC = Math.round(270 * k), NG = Math.round(120 * k), ND = Math.round(34 * k), NF = 15, n = NC + NG + ND + 2 * (NF + 1);
    const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2), a = new Float32Array(n * 4);
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    let i = 0;
    const put = (kind, e, r, s) => a.set([kind, e, r, s], i++ * 4), rnd = Math.random;
    // kind 0: the tail in the sky (when, a random number); 1: around the pad; 2: at the landing pad
    for (let q = 0; q < NC; q++) { const u = (q + 0.5) / NC; put(0, Math.sqrt((8000 * u ** 1.3) / 3.2), rnd(), rnd()); }
    for (let q = 0; q < NG; q++) put(1, -2.6 + (q / NG) * 10, rnd(), q / NG);
    for (let q = 0; q < ND; q++) put(2, DOWN - 7 + (q / ND) * 7.4, rnd(), q / ND);
    // 3: the light around the fire, 4: the fire (engine 0 or 1, how far down)
    for (const e of [0, 1]) {
      put(3, e, rnd(), 0);
      for (let q = 0; q < NF; q++) put(4, e, rnd(), (q + 0.5) / NF);
    }
    g.setAttribute('aI', new THREE.InstancedBufferAttribute(a, 4));
    g.instanceCount = n;
    this.u = {
      uT: { value: -100 }, uClock: { value: 0 }, uPad: { value: new THREE.Vector3(LAUNCH.x, LAUNCH.y + TOP, LAUNCH.z) }, uLand: { value: new THREE.Vector3(LAUNCH.land.x, LAUNCH.land.y, LAUNCH.land.z) }, uDown: { value: new THREE.Vector2(DX, DZ) },
      uE: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uA: { value: [new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, -1, 0)] },
      uGap: { value: 8000 / NC }, uSun: { value: new THREE.Vector3(1, 1, 1) }, uNight: { value: 0 }, tDepth: { value: null }, uProj: { value: new THREE.Vector2() }, uHaze: { value: light.horizon }, tBlot: { value: blotches() },
    };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u,
      vertexShader: /* glsl */ `
        attribute vec4 aI; uniform float uT, uClock, uNight, uGap; uniform vec3 uPad, uLand, uA[ 2 ]; uniform vec4 uE[ 2 ]; uniform vec2 uDown;
        varying vec2 vU; varying vec4 vD; varying vec3 vF; varying float vL;
        float h( float n ) { return fract( sin( n * 91.17 ) * 4375.5453 ); }
        void main() {
          vU = position.xy;
          vec3 p; float size = 0.0, a = 0.0, r = aI.z, q = h( aI.z * 7.0 + aI.w ), tall = 1.0; vL = 0.0;
          if ( aI.x < 2.5 ) {
            float e = aI.y, age = uT - e, grow = 1.0 - exp( - max( age, 0.0 ) * 0.09 );
            if ( aI.x < 0.5 ) { // the tail: stays where it was made, and the wind pulls it apart
              float y = 3.2 * e * e, hi = y / 8000.0;
              p = uPad + vec3( uDown.x, 0.0, uDown.y ) * 0.012 * e * e * e;
              p.y += max( 5.0, y - 34.0 * ( 1.0 - exp( - max( age, 0.0 ) * 2.0 ) ) );
              float w = max( age, 0.0 ) * ( 1.2 + 5.0 * hi );
              p.xz += vec2( 0.92, 0.39 ) * w + vec2( sin( y * 0.0041 + 1.0 ), cos( y * 0.0033 ) ) * max( age, 0.0 ) * ( 0.5 + hi * 1.1 );
              p += ( vec3( r, q, h( r * 3.0 ) ) - 0.5 ) * ( 4.0 + 26.0 * grow );
              size = 6.5 + ( 30.0 + 52.0 * hi ) * grow * ( 0.7 + 0.6 * q );
              p.y += size * 0.3 * ( 1.0 - smoothstep( 0.0, 60.0, y ) );
              tall = max( 1.0, uGap * 1.3 * pow( hi, 0.23 ) * 1.25 / size ); // (long while it's thin, so there are no holes in it)
              a = smoothstep( 0.0, 0.05, age ) * 0.94 * exp( - max( age - 8.0, 0.0 ) / mix( 60.0, 42.0, hi ) );
            } else { // clouds that roll away over the ground
              bool pad = aI.x < 1.5;
              float an = aI.w * 150.0 + r * 2.0, far = ( pad ? 12.0 + 215.0 * r * r : 14.0 + 74.0 * r ) * ( 1.0 - exp( - max( age, 0.0 ) * 0.36 ) );
              // (through the trench it mostly goes two ways)
              vec2 d = vec2( sin( an ), cos( an ) ); if ( pad ) d = normalize( d * vec2( 0.55, 1.0 ) );
              p = pad ? uPad : uLand;
              p.xz += d * ( far + 5.0 ) + vec2( 0.92, 0.39 ) * max( age, 0.0 ) * 1.8;
              size = ( pad ? 13.0 + 62.0 * grow : 6.0 + 26.0 * grow ) * ( 0.7 + 0.6 * q );
              p.y += - ( pad ? 5.0 : 0.0 ) + size * 0.5 + max( age, 0.0 ) * ( 0.5 + 1.8 * r );
              a = smoothstep( 0.0, 0.5, age ) * ( pad ? 0.9 : 0.6 ) * exp( - max( age - 5.0, 0.0 ) / ( pad ? 26.0 : 11.0 ) );
            }
            if ( age < 0.0 ) a = 0.0;
            for ( int i = 0; i < 2; i ++ ) { float d = distance( p, uE[ i ].xyz + uA[ i ] * 16.0 ) / 52.0; vL += uE[ i ].w / ( 1.0 + d * d * d ); }
            vD = vec4( 0.0, r, a, grow );
          } else {
            int i = int( aI.y + 0.5 ); vec4 E = i == 0 ? uE[ 0 ] : uE[ 1 ]; vec3 A = i == 0 ? uA[ 0 ] : uA[ 1 ];
            float w = E.w, small = i == 0 ? 1.0 : 0.62;
            if ( aI.x < 3.5 ) {
              p = E.xyz + A * 9.0 * small;
              float d = distance( p, cameraPosition );
              size = max( 62.0 * small, d * 0.0085 );
              a = ( 0.09 + 0.2 * uNight ) * w * ( 0.92 + 0.08 * sin( uClock * 37.0 ) );
              a *= mix( 1.0, 5.0, smoothstep( 5000.0, 16000.0, d ) );
              vD = vec4( 2.0, float( i ), a, 1.0 );
            } else {
              float f = fract( aI.w + uClock * 3.1 ), len = ( 46.0 + 10.0 * sin( uClock * 23.0 ) ) * small * ( 0.35 + 0.65 * w );
              p = E.xyz + A * f * len + ( vec3( r, q, h( r * 5.0 + floor( aI.w + uClock * 3.1 ) ) ) - 0.5 ) * 2.2 * f;
              size = mix( 3.3, 2.5, f ) * ( 0.85 + 0.4 * q ) * ( i == 0 ? 1.0 : 0.8 );
              a = pow( 1.0 - f, 0.8 ) * min( 1.0, w * 1.6 ); tall = 2.0;
              vD = vec4( 1.0, f, a, float( i ) );
            }
          }
          if ( a < 0.004 ) size = 0.0;
          vF.x = r * 57.0 + aI.y; vF.z = size;
          vec4 mv = viewMatrix * vec4( p, 1.0 );
          // (not right in your face when you fly through it)
          if ( aI.x < 2.5 ) vD.z *= smoothstep( size * 0.15, size * 0.9, length( mv.xyz ) );
          vec2 q2 = position.xy * size;
          if ( aI.x < 0.5 ) q2.y *= tall;
          else if ( tall > 1.5 ) { // along the fire
            vec3 A = aI.y < 0.5 ? uA[ 0 ] : uA[ 1 ]; vec2 d = ( viewMatrix * vec4( A, 0.0 ) ).xy; float l = length( d ); d = l > 0.05 ? d / l : vec2( 0.0, 1.0 );
            q2 = d * q2.y * ( 1.0 + l ) + vec2( d.y, - d.x ) * q2.x;
          }
          mv.xy += q2;
          vF.y = - mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vU; varying vec4 vD; varying vec3 vF; varying float vL; uniform vec3 uSun, uHaze; uniform sampler2D tDepth, tBlot; uniform vec2 uProj; uniform float uNight;
        float n( vec2 p ) { return texture2D( tBlot, p / 32.0 ).r; }
        void main() {
          float r = length( vU ); if ( r > 1.0 ) discard;
          float z = texelFetch( tDepth, ivec2( gl_FragCoord.xy ), 0 ).r * 2.0 - 1.0;
          float open = clamp( ( uProj.y / ( z + uProj.x ) - vF.y ) / ( 1.0 + vF.z * 0.2 ), 0.0, 1.0 );
          if ( open <= 0.0 ) discard;
          float air = exp( - vF.y / 22000.0 );
          if ( vD.x > 1.5 ) { float g = pow( 1.0 - r, 2.6 ); vec3 c = mix( vec3( 1.0, 0.46, 0.15 ), vec3( 0.5, 0.66, 1.0 ), vD.y ); gl_FragColor = vec4( ( c * g + pow( 1.0 - r, 14.0 ) * 2.0 ) * vD.z * 5.0 * open, 0.0 ); return; }
          if ( vD.x > 0.5 ) {
            float d = smoothstep( 1.0, 0.0, r );
            vec3 c = mix( mix( vec3( 1.0, 0.82, 0.5 ), vec3( 1.0, 0.34, 0.07 ), smoothstep( 0.0, 0.75, vD.y ) ), vec3( 0.42, 0.6, 1.0 ), vD.w * 0.8 );
            gl_FragColor = vec4( c * d * d * vD.z * mix( 2.3, 5.0, uNight ) * open * mix( 0.4, 1.0, air ), min( 1.0, d * 1.6 ) * vD.z * 0.9 * open );
            return;
          }
          float s = fract( vF.x * 7.31 ) * 40.0, q = n( vU * 2.2 + s ) * 0.6 + n( vU * 5.0 - s ) * 0.4;
          float d = smoothstep( 1.0, 0.2, r + ( q - 0.5 ) * 0.8 ) * smoothstep( 1.0, 0.72, r ) * open, a = d * vD.z * mix( 0.55, 1.0, air );
          vec3 c = vec3( 0.9, 0.89, 0.875 ) * uSun * ( 0.66 + 0.34 * vU.y + 0.34 * q );
          c += vec3( 1.0, 0.42, 0.12 ) * min( vL, 1.4 ) * ( 0.75 + 0.5 * q ) * mix( 1.1, 0.75, uNight );
          gl_FragColor = vec4( mix( uHaze, c, air ) * a, a );
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.own = new THREE.Scene();
    this.own.add(this.mesh);
  }
  // over the finished picture of the world (target); depth: how far away everything in it is
  render(renderer, camera, target, depth) {
    if (this.t < -3 || this.t > DOWN + 45) return;
    const e = camera.projectionMatrix.elements, auto = renderer.autoClear;
    this.u.tDepth.value = depth;
    this.u.uProj.value.set(e[10], e[14]);
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.render(this.own, camera);
    renderer.setRenderTarget(null);
    renderer.autoClear = auto;
  }

  // ---------- where everything is now ----------
  pose() {
    const t = this.t, a = lean(t), one = this.one, two = this.two;
    boosterAt(t, one.position);
    one.quaternion.setFromUnitVectors(Yup, v1.set(DX * Math.sin(a), Math.cos(a), DZ * Math.sin(a)));
    // (it shakes a little while the engines start)
    if (t > -3 && t < 1.5) one.position.x += Math.sin(t * 90) * 0.05;
    one.updateMatrix();
    if (t <= SEP) two.position.set(0, LONG, 0).applyMatrix4(one.matrix), two.quaternion.copy(one.quaternion);
    else {
      second(t, two.position);
      const b = 0.27 + 0.75 * smooth(SEP + 3, SEP + 50, t);
      two.quaternion.setFromUnitVectors(Yup, v1.set(DX * Math.sin(b), Math.cos(b), DZ * Math.sin(b)));
      two.position.addScaledVector(v1, LONG + smooth(SEP, SEP + 4, t) * 10);
    }
    two.visible = t < SEP + 55;
    // black from the fire when it comes back
    const used = smooth(8, 46, t);
    this.paint.color.setRGB(1 - used * 0.42, 1 - used * 0.45, 1 - used * 0.47);
    const open = smooth(DOWN - 6.5, DOWN - 2.5, t), g = smooth(SEP + 18, SEP + 24, t);
    if (open !== this.open) {
      this.open = open;
      for (const { o, s } of this.legs) {
        // folded: flat against the side; open: out and down to the ground
        o.rotation.x = open * 2.0;
        o.updateMatrix();
        v1.set(0, 8.2, 0).applyMatrix4(o.matrix);
        v2.set(0, 10.5, R);
        s.position.copy(v2);
        s.visible = open > 0.02;
        s.scale.set(1, v1.sub(v2).length(), 1);
        s.quaternion.setFromUnitVectors(Yup, v1.normalize());
      }
    }
    if (g !== this.gridOut) (this.gridOut = g), this.fins.forEach((o) => (o.rotation.x = g * 1.5));
    // the engines
    const [E1, E2] = this.u.uE.value, [A1, A2] = this.u.uA.value;
    const p1 = t < SEP ? smooth(-2.8, -1, t) * (1 - smooth(SEP - 0.6, SEP - 0.1, t)) : t < SEP + 19 ? 0.6 * smooth(SEP + 9, SEP + 10, t) * (1 - smooth(SEP + 17, SEP + 18, t)) : t < DOWN ? 0.72 * smooth(DOWN - BURN - 0.5, DOWN - BURN + 0.6, t) : 0.72 * (1 - smooth(DOWN, DOWN + 0.4, t));
    const p2 = smooth(SEP + 3, SEP + 5, t) * (1 - smooth(SEP + 45, SEP + 62, t));
    A1.set(0, -1, 0).applyQuaternion(one.quaternion);
    A2.set(0, -1, 0).applyQuaternion(two.quaternion);
    E1.set(one.position.x + A1.x * 0.6, one.position.y + A1.y * 0.6, one.position.z + A1.z * 0.6, p1);
    E2.set(two.position.x + A2.x * 2, two.position.y + A2.y * 2, two.position.z + A2.z * 2, p2);
    this.power = Math.max(p1, p2 * 0.5);
  }
  // does something at p (with some room r) touch it?
  hits(p, r = 2) {
    if (this.t > SEP + 3 && this.t < DOWN - 40) return false;
    const a = lean(this.t), q = v1.copy(p).sub(this.one.position), x = v2.set(DX * Math.sin(a), Math.cos(a), DZ * Math.sin(a)), u = q.dot(x), top = this.t < SEP ? 73 : LONG;
    return u > -r && u < top + r && q.addScaledVector(x, -u).lengthSq() < (R + r) ** 2;
  }

  // ---------- every frame ----------
  // the countdown starts with so many seconds left (when somebody wants to see it)
  hurry(left) {
    if (this.t < -left || this.t > DOWN + 20) this.t = -left;
  }
  // on: you're flying (not in the menu)
  update(dt, g, on) {
    const u = this.u, f = g.flight, far = Math.hypot(f.pos.x - LAUNCH.x, f.pos.z - LAUNCH.z), was = this.t, m = g.mission;
    u.uClock.value = (u.uClock.value + dt) % 600;
    u.uNight.value = light.night;
    u.uSun.value.copy(light.sunE).multiplyScalar(0.24 * Math.max(0.2, light.dir.y)).add(light.ambient);
    if (dt) {
      // with friends everybody sees the same launch (the time of day of the computers is about the same)
      if (g.net && g.net.active) this.t = ((Date.now() / 1000) % EVERY) - (EVERY - DOWN - REST - 10);
      else if (!this.hold || this.t < -12.5) {
        this.t += dt;
        if (this.hold && this.t > -12.5) this.t = -12.5; // (waits for the word to go)
        // somebody is coming: don't let them wait
        if (on && !m && far < 9000 && this.t < -70) this.t = -70;
        // a new one on the pad, but not while anybody is looking
        if (this.t > DOWN + REST && (g.camera.position.distanceTo(v3.set(LAUNCH.x, LAUNCH.y, LAUNCH.z)) > 5000 || this.t > EVERY)) this.t = -(EVERY - DOWN - REST);
      }
      if (Math.abs(this.t - was) > 2) this.said = {};
      this.pose();
      this.show(dt, g, on, far, was);
    }
    u.uT.value = this.t;
    // (from very far away it's a dot anyway)
    const d = g.camera.position.distanceTo(this.one.position);
    this.one.visible = d < 26000;
    g.sound.rocket(on ? this.power * 1.5 / (1 + (g.camera.position.distanceTo(d < g.camera.position.distanceTo(this.two.position) ? this.one.position : this.two.position) / 1100) ** 1.5) : 0);
  }
  // what's said, and what you get for being there
  show(dt, g, on, far, was) {
    const t = this.t, m = g.mission, f = g.flight, once = (id, at, fn) => { if (!this.said[id] && was < at && t >= at) (this.said[id] = true), fn(); };
    if (!on || g.state !== 'flying' || (m && m.kind !== 'launch' && m.type !== 'contract')) return;
    const near = far < 15000, who = 'Launch control', free = !m;
    once('minute', -60, () => {
      if (!near) return;
      g.radio.call(who, 'One minute to launch. All aircraft, please stay clear of the tower and enjoy the show.');
      if (free) g.toast('Rocket launch in one minute', 'Red Mesa launch site', 'find');
    });
    once('ten', -12, () => near && g.radio.call(who, 'Ten seconds. Water is on. Good luck, everybody.'));
    if (near && save.settings.radio) for (const n of [5, 4, 3, 2, 1]) once('n' + n, -n, () => g.sound.say(String(n), true));
    once('go', 0.2, () => near && (save.settings.radio && g.sound.say('Lift-off!', true), free && g.toast('Lift-off!', 'The first stage comes back in two minutes', 'find')));
    once('sep', SEP, () => near && g.radio.call(who, 'The stages have separated. The first one is on its way home.'));
    once('burn', DOWN - BURN, () => near && g.radio.call(who, 'Landing burn. Watch the round pad.'));
    // it's faster than sound on the way down: two bangs
    once('bang', DOWN - 7, () => {
      const d = g.camera.position.distanceTo(this.one.position);
      if (d < 9000) g.sound.blast(d * 0.6, 0.5), setTimeout(() => g.sound.blast(d * 0.6, 0.45), 260);
    });
    once('down', DOWN + 0.6, () => {
      if (!near) return;
      g.radio.call(who, 'It is standing! Welcome home.');
      if (free && far < 4500 && !f.onGround) this.pay(g, 'returns', 'Front row seat', 'You saw it land', 1500);
    });
    // right beside it while it flies
    const d = f.pos.distanceTo(this.one.position), c = Math.min(d, t < SEP ? f.pos.distanceTo(v3.copy(this.one.position).addScaledVector(Yup, 50)) : 1e9);
    this.side = t > 1.5 && t < DOWN && c < 420 && !f.onGround ? (this.side || 0) + dt : 0;
    if (free && this.side > 0.8 && !this.said.beside) (this.said.beside = true), this.pay(g, 'rockets', 'Rocket chaser', 'Right beside a flying rocket', 4000);
  }
  pay(g, key, title, sub, money) {
    save[key] = (save[key] || 0) + 1;
    earn(money);
    store();
    g.sound.cash();
    g.toast(title, `${sub}   +$${money.toLocaleString('en-US')}`, 'pay');
  }
}
