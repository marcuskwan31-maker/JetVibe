// Small things that move: cars on the roads, trucks and luggage at the airports, windsocks, gulls along
// the coast and whales far out at sea.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { AIRPORTS, ROADS, hdgDir, rad, smoothLine } from './worlddata.js';
import { surfaceAt, heightAt } from './ground.js';
import { addSunShadow } from './materials.js';
import { light } from './atmosphere.js';
import { part, box, pipe } from './weapons.js';
import { save, earn, store } from './save.js';
import { money } from './fleet.js';

const R = Math.random, m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), s1 = new THREE.Vector3(), col = new THREE.Color();
const GLASS = '#10161b', TYRE = '#15171a', WHITE = '#e6e8e6', ORANGE = '#e0641e';
const wheels = (w, ...at) => at.flatMap((z) => [-1, 1].map((s) => part(pipe(0.36, 0.36, 0.26, 10), TYRE, s * w, 0.36, z, 0, 0, Math.PI / 2)));
// (white parts take the colour of each car. All of them drive towards -z)
const CARS = {
  car: () => [part(box(1.8, 0.62, 4.3), '#ffffff', 0, 0.66, 0), part(box(1.56, 0.52, 2.2), GLASS, 0, 1.2, 0.2), part(box(1.5, 0.06, 1.9), '#ffffff', 0, 1.48, 0.2), ...wheels(0.84, -1.35, 1.35)],
  van: () => [part(box(2, 1.7, 5.2), '#ffffff', 0, 1.32, 0.1), part(box(1.84, 0.62, 0.5), GLASS, 0, 1.75, -2.42), part(box(2.04, 0.5, 0.9), GLASS, 0, 1.75, -1.6), ...wheels(0.94, -1.6, 1.7)],
  truck: () => [part(box(2.45, 2.2, 2.2), '#ffffff', 0, 1.75, -4.6), part(box(2.3, 0.8, 0.2), GLASS, 0, 2.25, -5.66), part(box(2.5, 2.9, 8.2), WHITE, 0, 2.5, 0.9), part(box(1.4, 0.4, 10.4), TYRE, 0, 0.8, -0.4), ...wheels(1.1, -4.4, 0.9, 3.4, 4.4)],
};
const SERVICE = {
  fuel: () => [part(box(2.4, 1.9, 2.1), '#e4b21c', 0, 1.6, -3.6), part(box(2.2, 0.8, 0.2), GLASS, 0, 2.05, -4.6), part(pipe(1.15, 1.15, 6.2, 16), WHITE, 0, 2, 0.9, 0, Math.PI / 2), part(box(2.3, 0.35, 9), TYRE, 0, 0.75, 0), ...wheels(1.05, -3.4, 1.6, 3)],
  bus: () => [part(box(2.7, 2.6, 12), '#dfe4e7', 0, 1.7, 0), part(box(2.74, 1, 11.2), GLASS, 0, 2.05, 0), part(box(2.74, 0.35, 12.04), ORANGE, 0, 0.85, 0), ...wheels(1.2, -4, 4)],
  fire: () => [part(box(2.8, 2.6, 9), '#b3231a', 0, 2, 0), part(box(2.6, 1, 0.3), GLASS, 0, 2.5, -4.45), part(box(2.84, 0.3, 9.04), '#f0c93a', 0, 1.5, 0), part(pipe(0.12, 0.16, 3.4, 8), WHITE, 0, 3.6, -2.4, 0, Math.PI / 2 - 0.2), ...wheels(1.25, -3, 1.6, 3.1)],
  tug: () => [part(box(1.6, 0.9, 2.8), '#e4b21c', 0, 0.75, 0), part(box(1.5, 0.8, 0.9), GLASS, 0, 1.55, 0.3), part(box(1.6, 0.08, 1.2), '#e4b21c', 0, 1.98, 0.3), ...wheels(0.75, -0.9, 0.9)],
  cart: () => [part(box(1.7, 0.18, 3), '#5d646a', 0, 0.62, 0), part(box(1.3, 0.8, 1.1), '#2f5d8a', 0.05, 1.1, -0.7), part(box(1.2, 0.6, 1), '#8d2f2a', -0.05, 1, 0.6), part(box(0.7, 0.4, 0.6), '#c9a13a', 0.2, 1.6, -0.6), ...wheels(0.75, -1, 1)],
};
const PAINT = [0xe8eaec, 0xe8eaec, 0x1d2125, 0x7d868d, 0xa3261d, 0x24507e, 0xc9ced2, 0x3f6b4b, 0xd9a02a, 0x4f565c];

// a line you can drive along: [x, y, z, distance so far]
function track(pts, closed) {
  const out = [];
  let run = 0;
  pts.forEach(([x, z], i) => {
    if (i) run += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
    out.push([x, 0, z, run]);
  });
  if (closed) run += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]), out.push([pts[0][0], 0, pts[0][1], run]);
  return Object.assign(out, { len: run });
}
// where is s meters along it? hint: the piece it was on last time
function along(t, s, o) {
  let i = Math.min(o.i || 0, t.length - 2);
  while (i > 0 && t[i][3] > s) i--;
  while (i < t.length - 2 && t[i + 1][3] < s) i++;
  o.i = i;
  const a = t[i], b = t[i + 1], k = (s - a[3]) / Math.max(1e-3, b[3] - a[3]);
  o.x = a[0] + (b[0] - a[0]) * k;
  o.y = a[1] + (b[1] - a[1]) * k;
  o.z = a[2] + (b[2] - a[2]) * k;
  o.h = Math.atan2(b[0] - a[0], -(b[2] - a[2]));
  return o;
}

// where whales are: a found pod pays once
export const PODS = [
  { id: 'east', x: 25200, z: -5400 }, { id: 'north', x: -3400, z: -25800 }, { id: 'west', x: -28200, z: 9800 }, { id: 'south', x: 4200, z: 27800 }, { id: 'keys', x: 28400, z: 15600 }, { id: 'ember', x: 14600, z: -20800 },
];
const G = 26; // gulls

export class Life {
  constructor(scene, { puffs, lampMat, small }) {
    this.puffs = puffs;
    this.group = new THREE.Group();
    this.group.name = 'life';
    scene.add(this.group);
    this.mat = addSunShadow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.1 }), { key: '-target' });
    const mesh = (geo, n) => {
      const m = new THREE.InstancedMesh(geo, this.mat, n);
      m.frustumCulled = false;
      this.group.add(m);
      return m;
    };
    // ---------- cars ----------
    this.roads = ROADS.map((r) => {
      const t = track(smoothLine(r.pts.map((p) => [p[0] * 1000, p[1] * 1000]), 40));
      for (const p of t) p[1] = heightAt(p[0], p[2]) > 0.4 ? surfaceAt(p[0], p[2]) + 0.12 : -99;
      return t;
    });
    const total = this.roads.reduce((s, r) => s + r.len, 0), N = small ? 110 : 240;
    this.cars = [];
    this.roads.forEach((r, k) => {
      for (let i = 0; i < Math.round((N * r.len) / total); i++) {
        const u = R(), kind = u < 0.72 ? 'car' : u < 0.88 ? 'van' : 'truck';
        this.cars.push({ road: r, w: ROADS[k].w, kind, s: R() * r.len, dir: i % 2 ? 1 : -1, v: (kind === 'truck' ? 17 : 21) + R() * 6, i: 0 });
      }
    });
    this.fleet = {};
    for (const kind in CARS) {
      const list = this.cars.filter((c) => c.kind === kind), m = mesh(mergeGeometries(CARS[kind]()), list.length);
      list.forEach((c, i) => ((c.paint = new THREE.Color(PAINT[Math.floor(R() * PAINT.length)])), m.setColorAt(i, c.paint)));
      m.count = 0;
      this.fleet[kind] = m;
    }
    // ---------- at the airports ----------  (only the nearest one is busy)
    this.trucks = {};
    for (const kind in SERVICE) this.trucks[kind] = mesh(mergeGeometries(SERVICE[kind]()), kind === 'cart' ? 9 : 3), (this.trucks[kind].count = 0);
    this.crew = [];
    this.at = undefined;
    // ---------- windsocks ----------
    this.socks = [];
    for (const a of AIRPORTS) for (const k of [1, -1]) {
      const [dx, dz] = hdgDir(a.hdg), u = -k * (a.len / 2 - 260), v = -a.side * (a.wid / 2 + 34), x = a.x + dx * u - dz * v, z = a.z + dz * u + dx * v;
      if (heightAt(x, z) > 0) this.socks.push({ x, z, y: a.elev, a: R() * 6 });
    }
    const mast = (this.mast = mesh(mergeGeometries([part(pipe(0.09, 0.14, 7.4, 8), WHITE, 0, 3.7, 0), part(pipe(0.5, 0.6, 0.3, 12), WHITE, 0, 0.15, 0)]), this.socks.length));
    this.socks.forEach((s, i) => mast.setMatrixAt(i, m4.makeTranslation(s.x, s.y, s.z)));
    // (it hangs along +z from the top of the mast)
    this.sock = mesh(mergeGeometries([0, 1, 2, 3, 4].map((i) => part(new THREE.CylinderGeometry(0.62 - i * 0.075, 0.545 - i * 0.075, 0.86, 14, 1, true).rotateX(-Math.PI / 2), i % 2 ? WHITE : ORANGE, 0, 0, 0.5 + i * 0.86))), this.socks.length);
    this.sock.material = addSunShadow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), { key: '-target' });
    // ---------- gulls ----------
    const wing = new THREE.BufferGeometry(), P = [], put = (...p) => P.push(...p);
    for (const s of [1, -1]) {
      put(0, 0, -0.28, s * 0.62, 0.22, -0.1, 0, 0, 0.26);
      put(0, 0, 0.26, s * 0.62, 0.22, -0.1, s * 0.6, 0.22, 0.2);
      put(s * 0.62, 0.22, -0.1, s * 1.3, 0.08, 0.22, s * 0.6, 0.22, 0.2);
    }
    put(-0.1, 0.02, -0.5, 0.1, 0.02, -0.5, 0, 0.02, 0.62);
    wing.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    wing.computeVertexNormals();
    this.gulls = new THREE.InstancedMesh(wing, addSunShadow(new THREE.MeshStandardMaterial({ color: 0xf2f4f4, roughness: 0.9, side: THREE.DoubleSide })), G);
    this.gulls.frustumCulled = false;
    this.gulls.visible = false;
    this.group.add(this.gulls);
    this.flock = Array.from({ length: G }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), a: R() * 6.28, r: 14 + R() * 42, h: R() * 16, w: 0.35 + R() * 0.3, f: R() * 6 }));
    this.home = new THREE.Vector3();
    this.gone = 0;
    // ---------- whales ----------
    const body = new THREE.SphereGeometry(1, 22, 14).scale(1.75, 1.5, 7.4), fluke = new THREE.Shape();
    fluke.moveTo(0, -0.3);
    fluke.quadraticCurveTo(1.6, 0.2, 3.1, 1.5);
    fluke.quadraticCurveTo(1.5, 1.5, 0, 1.1);
    fluke.quadraticCurveTo(-1.5, 1.5, -3.1, 1.5);
    fluke.quadraticCurveTo(-1.6, 0.2, 0, -0.3);
    const back = '#2c3a45', whale = mergeGeometries([part(body, back), part(new THREE.ConeGeometry(0.9, 6, 12).scale(1, 1, 0.8), back, 0, 0, 8.6, 0, Math.PI / 2), part(new THREE.ExtrudeGeometry(fluke, { depth: 0.16, bevelEnabled: false }).rotateX(Math.PI / 2), back, 0, 0.1, 10.9), part(new THREE.ConeGeometry(0.5, 1.1, 8).scale(0.35, 1, 1.5), back, 0, 1.7, 2.6), ...[-1, 1].map((s) => part(box(3.4, 0.18, 1.2), back, s * 2.6, -0.5, -2.4, s * 0.5, 0, -s * 0.3))]);
    this.pods = PODS.map((p) => ({ ...p, list: [0, 1, 2].map((k) => {
      const o = new THREE.Mesh(whale, this.mat);
      o.visible = false;
      o.scale.setScalar(k === 2 ? 0.6 : 1);
      this.group.add(o);
      return { o, t: R() * 14, x: (k - 1) * 26 + R() * 8, z: (k % 2) * 30 + R() * 8, blown: false };
    }), a: R() * 6.28 }));
    // ---------- the lights of everything that drives ----------
    const n = this.cars.length * 2 + 24, g = new THREE.BufferGeometry();
    this.L = { p: new Float32Array(n * 3), c: new Float32Array(n * 3), i: new Float32Array(n * 2), n: 0 };
    g.setAttribute('position', new THREE.BufferAttribute(this.L.p, 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.L.c, 3));
    g.setAttribute('aInfo', new THREE.BufferAttribute(this.L.i, 2));
    this.lamps = new THREE.Points(g, lampMat);
    this.lamps.frustumCulled = false;
    this.lamps.renderOrder = 3;
    scene.add(this.lamps);
    this.t = 0;
  }
  lamp(x, y, z, r, g, b, size) {
    const L = this.L, i = L.n++;
    L.p[i * 3] = x; L.p[i * 3 + 1] = y; L.p[i * 3 + 2] = z;
    L.c[i * 3] = r; L.c[i * 3 + 1] = g; L.c[i * 3 + 2] = b;
    L.i[i * 2] = size; L.i[i * 2 + 1] = 0;
  }
  put(mesh, i, x, y, z, h, tilt = 0) {
    q1.setFromAxisAngle(UP, -h);
    if (tilt) q1.multiply(q2.setFromAxisAngle(X, tilt));
    mesh.setMatrixAt(i, m4.compose(v1.set(x, y, z), q1, s1.set(1, 1, 1)));
  }

  update(dt, g, playing) {
    const cam = g.camera.position, night = light.night + (light.weather.lamps || 0) > 0.3;
    this.t += dt;
    this.L.n = 0;
    this.drive(dt, cam, night, g.camera);
    this.airport(dt, cam, night);
    this.wind(g.flight.wind);
    this.birds(dt, g, playing);
    this.whales(dt, g, playing);
    const F = g.scenery.flame, near = F && Math.hypot(F.x - cam.x, F.z - cam.z);
    // the flame of the oil platform
    if (F && dt && near < 7000 && (this.fire = (this.fire || 0) - dt) < 0) {
      this.fire = 0.05;
      const far = 1 + near / 2600;
      this.puffs.add(v1.set(F.x, F.y + 1, F.z), v2.set(2 + R(), 9 + R() * 4, 1 + R()), { size: 1.5 * far, grow: 2.4 * far, life: 0.55 + R() * 0.35, color: [1, 0.5 + R() * 0.2, 0.16], alpha: 0.7, glow: true, up: 3 });
      if (R() < 0.35) this.puffs.add(v1.set(F.x, F.y + 7, F.z), v2.set(3, 5, 1.5), { size: 2 * far, grow: 3, life: 4 + R() * 2, color: [0.16, 0.15, 0.15], alpha: 0.2, up: 0.8, drag: 0.2 });
    }
    const geo = this.lamps.geometry;
    geo.setDrawRange(0, this.L.n);
    for (const k of ['position', 'aCol', 'aInfo']) geo.attributes[k].needsUpdate = true;
  }
  // (only what is in the picture and big enough to see gets drawn)
  drive(dt, cam, night, camera) {
    const low = cam.y < 2600, n = { car: 0, van: 0, truck: 0 };
    camera.getWorldDirection(v2);
    for (const c of this.cars) {
      c.s += c.dir * c.v * dt;
      if (c.s > c.road.len) (c.s = c.road.len), (c.dir = -1);
      if (c.s < 0) (c.s = 0), (c.dir = 1);
      const m = this.fleet[c.kind], o = along(c.road, c.s, c), side = Math.min(3.2, c.w * 0.22) * c.dir, h = o.h + (c.dir < 0 ? Math.PI : 0), dx = Math.sin(o.h), dz = -Math.cos(o.h), x = o.x - dz * side, z = o.z + dx * side, d = Math.hypot(x - cam.x, z - cam.z);
      if (!low || d > 7000 || o.y < -5) continue;
      if ((x - cam.x) * v2.x + (o.y - cam.y) * v2.y + (z - cam.z) * v2.z < -30) continue; // behind the camera
      const shown = d < (c.kind === 'truck' ? 6000 : 4000);
      const t = c.road, a = t[c.i], b = t[c.i + 1], tilt = (Math.atan2(b[1] - a[1], b[3] - a[3]) || 0) * c.dir;
      if (shown) {
        m.instanceColor.setXYZ(n[c.kind], c.paint.r, c.paint.g, c.paint.b);
        this.put(m, n[c.kind]++, x, o.y, z, h, Math.abs(tilt) < 0.5 ? tilt : 0);
      }
      if (night) {
        const L = c.kind === 'truck' ? 5.7 : 2.3, fx = Math.sin(h), fz = -Math.cos(h);
        this.lamp(x + fx * L, o.y + 0.9, z + fz * L, 1, 0.94, 0.8, 1.5);
        this.lamp(x - fx * L, o.y + 0.9, z - fz * L, 1, 0.08, 0.04, 0.9);
      }
    }
    for (const k in this.fleet) {
      const m = this.fleet[k];
      m.count = n[k];
      m.visible = m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = n[k] > 0;
    }
  }
  // what drives around on the nearest apron
  airport(dt, cam, night) {
    if (this.t > (this.look || 0)) {
      this.look = this.t + 2;
      let best = null, bd = 4500;
      for (const a of AIRPORTS) {
        const d = Math.hypot(a.x - cam.x, a.z - cam.z);
        if (d < bd) (bd = d), (best = a);
      }
      if (best !== this.at) this.open(best);
    }
    if (!this.at) return;
    const n = {};
    for (const c of this.crew) {
      c.s = (c.s + dt * c.v) % c.road.len;
      const m = this.trucks[c.kind], o = along(c.road, (c.s - c.back + c.road.len) % c.road.len, c), i = (n[c.kind] = (n[c.kind] ?? -1) + 1);
      if (c.h === undefined) c.h = o.h;
      c.h += Math.atan2(Math.sin(o.h - c.h), Math.cos(o.h - c.h)) * Math.min(1, dt * 2.2);
      this.put(m, i, o.x, this.at.elev + 0.1, o.z, c.h);
      if (c.kind !== 'cart') {
        const blink = (this.t * 1.4 + c.s * 0.01) % 1 < 0.35;
        if (blink) this.lamp(o.x, this.at.elev + (c.kind === 'tug' ? 2.2 : 3.5), o.z, 1, 0.55, 0.08, 1.3);
        if (night) this.lamp(o.x + Math.sin(c.h) * 5, this.at.elev + 1, o.z - Math.cos(c.h) * 5, 1, 0.94, 0.8, 1.4);
      }
    }
    for (const k in this.trucks) (this.trucks[k].count = (n[k] ?? -1) + 1), (this.trucks[k].visible = this.trucks[k].count > 0), (this.trucks[k].instanceMatrix.needsUpdate = true);
  }
  open(a) {
    this.at = a;
    this.crew = [];
    for (const k in this.trucks) (this.trucks[k].count = 0), (this.trucks[k].visible = false);
    this.sock.visible = this.mast.visible = !!a; // (the windsocks too are only at airports)
    if (!a || a.size < 2) return;
    const [dx, dz] = hdgDir(a.hdg), s = a.side, big = a.size === 3, U = (big ? 900 : 330) - 40, v0 = s * (a.wid / 2 + 160), at = (u, v) => [a.x + dx * u - dz * v, a.z + dz * u + dx * v];
    // (round the parked planes, between the taxiway and the terminal)
    const near = v0 + s * 16, far = v0 + s * (big ? 172 : a.military ? 128 : 92), r = 14, loop = [];
    for (const [u, v, q] of [[-U, near, 2], [U, near, 3], [U, far, 0], [-U, far, 1]]) for (let i = 0; i <= 3; i++) {
      const w = (q + i / 3) * (Math.PI / 2), cu = u - Math.sign(u) * r, cv = v + (v === near ? 1 : -1) * s * r;
      loop.push(at(cu + Math.cos(w + Math.PI / 2) * 0 + (Math.abs(Math.cos(w)) > 0.01 ? Math.sign(u) * Math.abs(Math.cos(w)) * r : 0), cv + (v === near ? -1 : 1) * s * Math.abs(Math.sin(w)) * r));
    }
    // (every corner is a quarter of a circle; the list goes round once)
    const c = [];
    for (const [k, l] of [loop.slice(0, 4), loop.slice(4, 8), loop.slice(8, 12), loop.slice(12, 16)].entries()) c.push(...(k % 2 ? l.reverse() : l));
    const road = track(c, true), add = (kind, s0, v, back = 0) => this.crew.push({ kind, road, s: s0 * road.len, v, back, i: 0 });
    add('fuel', 0.05, 8);
    add('bus', 0.3, 9);
    add('tug', 0.55, 6.5);
    for (let i = 1; i <= 3; i++) add('cart', 0.55, 6.5, i * 3.9);
    if (big) {
      add('fuel', 0.7, 8);
      add('bus', 0.82, 9);
      add('fire', 0.42, 9.5);
      add('tug', 0.18, 6);
      for (let i = 1; i <= 3; i++) add('cart', 0.18, 6, i * 3.9);
    }
  }
  // a crosswind lifts them up; on a calm day they only move a little
  wind(w) {
    if (!this.at) return;
    const v = Math.hypot(w.x, w.z), calm = v < 0.5, h = calm ? Math.atan2(2.8, 1.2) : Math.atan2(w.x, w.z), up = calm ? 0.42 : Math.min(1.45, 0.55 + v * 0.085);
    this.socks.forEach((s, i) => {
      const a = h + Math.sin(this.t * 0.7 + s.a) * (calm ? 0.35 : 0.1), droop = Math.PI / 2 - up - Math.sin(this.t * 2.3 + s.a) * 0.07;
      q1.setFromAxisAngle(UP, a).multiply(q2.setFromAxisAngle(X, Math.max(0.04, droop)));
      this.sock.setMatrixAt(i, m4.compose(v1.set(s.x, s.y + 7.2, s.z), q1, s1.set(1, 1, 1)));
    });
    this.sock.instanceMatrix.needsUpdate = true;
  }
  birds(dt, g, playing) {
    const f = g.flight, p = f.pos, ok = playing && !light.night && !light.weather.rain && p.y < 700;
    if (!ok) return void (this.gulls.visible = false);
    if (!this.gulls.visible || this.home.distanceTo(p) > 1500) {
      // a new place along the coast, somewhere ahead
      if ((this.gone -= dt) > 0) return;
      this.gone = 0.7;
      const h = f.heading + (R() - 0.5) * 1.3, d = 500 + R() * 600, x = p.x + Math.sin(h) * d, z = p.z - Math.cos(h) * d, y = heightAt(x, z);
      if (y > 14 || y < -12) return void (this.gulls.visible = this.gulls.visible && this.home.distanceTo(p) < 2500);
      this.home.set(x, Math.max(0, y) + 26 + R() * 30, z);
      for (const b of this.flock) b.p.set(x + Math.cos(b.a) * b.r, this.home.y + b.h, z + Math.sin(b.a) * b.r), b.v.set(0, 0, 0), (b.fear = 0);
      this.gulls.visible = true;
    }
    this.flock.forEach((b, i) => {
      b.a += b.w * dt;
      const near = b.p.distanceTo(p);
      if (near < 120) b.fear = 3; // (here comes something big)
      b.fear = Math.max(0, (b.fear || 0) - dt);
      const goal = v1.set(this.home.x + Math.cos(b.a) * b.r, this.home.y + b.h + Math.sin(this.t * 0.5 + b.f) * 3, this.home.z + Math.sin(b.a) * b.r).sub(b.p).multiplyScalar(0.8);
      if (b.fear > 0) goal.copy(b.p).sub(p).setY(4 + (i % 5) * 3).normalize().multiplyScalar(24);
      b.v.lerp(goal.clampLength(0, 24), Math.min(1, dt * 2));
      b.p.addScaledVector(b.v, dt);
      const flap = Math.sin(this.t * (b.fear > 0 ? 17 : 8 + (i % 3)) + b.f) * (b.fear > 0 || (this.t * 0.25 + b.f) % 1 < 0.6 ? 1 : 0.25);
      this.gulls.setMatrixAt(i, m4.compose(b.p, q1.setFromAxisAngle(UP, Math.atan2(-b.v.x, -b.v.z)).multiply(q2.setFromAxisAngle(Z, 0.35)), s1.set(1.7, 1.7 * (flap * 1.4 + 0.35), 1.7)));
    });
    this.gulls.instanceMatrix.needsUpdate = true;
  }
  whales(dt, g, playing) {
    const cam = g.camera.position, p = g.flight.pos;
    for (const pod of this.pods) {
      const d = Math.hypot(pod.x - cam.x, pod.z - cam.z), see = d < 6000;
      let up = 0;
      for (const w of pod.list) {
        w.o.visible = see;
        if (!see) continue;
        // up for air: along an arc through the surface, nose first and the tail last
        w.t = (w.t + dt) % 15;
        const k = w.t / 6.5, on = k < 1, a = pod.a + Math.sin(this.t * 0.03) * 0.4, s = w.o.scale.x, c = Math.cos(a), n = Math.sin(a), go = (on ? k - 0.5 : -0.5) * 26 * s, x = pod.x + w.x * c + w.z * n - n * go, z = pod.z - w.x * n + w.z * c - c * go;
        const arc = (k - 0.5) * 2; // -1: nose coming up, 1: tail going down
        w.o.visible = on;
        if (!on) (w.blown = false);
        w.o.position.set(x, (-1.4 + 1.5 * Math.cos(arc * 1.45)) * s - Math.max(0, Math.abs(arc) - 0.75) * 12 * s, z);
        w.o.quaternion.setFromAxisAngle(UP, a).multiply(q1.setFromAxisAngle(X, -arc * 0.55 * (arc > 0 ? 1.5 : 1)));
        if (on) up++;
        if (on && !w.blown && k > 0.3) {
          w.blown = true;
          for (let i = 0; i < 16; i++) this.puffs.add(v1.set(x - n * 4 * s, 1.6 * s, z - c * 4 * s), v2.set((R() - 0.5) * 1.6 - n, 6 + R() * 7, (R() - 0.5) * 1.6 - c), { size: 0.7 * s, grow: 1.7 * s, life: 1.8 + R() * 1.2, color: [0.9, 0.95, 0.98], alpha: 0.5, up: -2.6, drag: 0.9, floor: 0 });
        }
      }
      // found them?
      if (!playing || !up || g.mission || p.y > 330 || Math.hypot(pod.x - p.x, pod.z - p.z) > 650) continue;
      const seen = (save.pods ||= []);
      if (seen.includes(pod.id)) continue;
      seen.push(pod.id);
      earn(2500);
      store();
      g.sound.chime(5);
      g.toast('Whales!', `${seen.length} of ${PODS.length} families found   +${money(2500)}`, 'find');
    }
  }
}
