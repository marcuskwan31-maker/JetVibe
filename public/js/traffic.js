// Other planes: parked at the gates, flying around by themselves, and the other players.
import * as THREE from 'three';
import { AIRPORTS, PLACES, rad } from './worlddata.js';
import { FLEET, byId, paintsFor } from './fleet.js';
import { loadPlane, PlaneModel } from './planes.js';
import { surfaceAt } from './ground.js';
import { light } from './atmosphere.js';
import { Ribbon } from './effects.js';
import { KTS } from './flight.js';
import { COLORS } from './net.js';

const hash = (a, b) => {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const GATE = [['c172', 'extra', 'h145', 'stearman', 'beaver', 'p51', 'c172', 'ask21', 'spitfire', 'dc3'], ['b737', 'g650', 'dc3', 'b737', 'b787'], ['b747', 'an225', 'a380', 'b787', 'beluga', 'concorde']];
const v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();

// ---------- parked planes ----------
export class Parked {
  constructor(scene, scenery) {
    this.scene = scene;
    this.scenery = scenery;
    this.at = null;
    this.list = [];
    this.max = 6;
    this.t = 0;
  }
  clear() {
    for (const p of this.list) p.model.dispose(), this.solids(p, false);
    this.list = [];
    this.at = null;
  }
  // keep(x, z): is this spot taken by the player's own plane?
  async fill(a, busy) {
    this.clear();
    this.at = a;
    const gates = this.scenery.gates[a.id] || [];
    let n = 0;
    // (the big parking spots come last in the list: mix them in, one after every two small ones)
    const big = gates.map((g, i) => i).filter((i) => gates[i][3] === 2), order = [];
    gates.forEach((g, i) => g[3] !== 2 && (order.push(i), order.length % 3 === 2 && big.length && order.push(big.shift())));
    for (const i of [...order, ...big]) {
      if (n >= this.max) break;
      const [x, z, hdg, size] = gates[i];
      if (hash(i, a.id.charCodeAt(1)) < 0.2 || Math.hypot(x - busy.x, z - busy.z) < (a.ship ? 24 : 60)) continue;
      const pool = a.ship ? ['f18', 'f14', 'f35', 'v22', 'f18', 'f14', 'h145'] : a.military ? ['f16', 'c130', 'a10', 'mig29', 'f22', 'f35', 'b2', 'b52', 'ch47', 'f14', 'h145', 'v22', 'sr71'] : GATE[size], id = pool[Math.floor(hash(i * 7, a.id.charCodeAt(0)) * pool.length)];
      n++;
      const kit = await loadPlane(id);
      if (this.at !== a) return;
      const paints = paintsFor(id), m = new PlaneModel(kit, paints[Math.floor(hash(i, 91) * paints.length)], { simple: true });
      m.group.position.set(x, a.elev + m.stand.height, z);
      m.group.quaternion.setFromEuler(e.set(m.stand.pitch, -rad(hdg), 0, 'YXZ'));
      m.update(0, { gear: 1, flaps: 0, throttle: 0, engine: 0, night: 0, speed: a.ship && id === 'f14' ? 900 : 0 }); // (on the ship the Tomcats fold their wings back to save space)
      for (const k in m.lamps) m.lamps[k].visible = false;
      this.scene.add(m.group);
      this.list.push({ model: m, x, z });
    }
  }
  solids() {}
  update(dt, camera, pos) {
    if ((this.t -= dt) < 0) {
      this.t = 1.5;
      let best = null, bd = 5200;
      for (const a of PLACES) {
        const d = Math.hypot(a.x - pos.x, a.z - pos.z);
        if (d < bd) (bd = d), (best = a);
      }
      if (best && best !== this.at) this.fill(best, pos).catch(() => {});
      else if (!best && this.at) this.clear();
    }
    for (const p of this.list) p.model.group.visible = camera.position.distanceTo(p.model.group.position) < Math.min(5500, p.model.kit.length * 200); // (smaller than 3 dots: not drawn)
  }
  hits(p, r) {
    for (const o of this.list) {
      const m = o.model.group.position;
      if (Math.abs(p.y - m.y) < 6 + o.model.kit.length * 0.05 && Math.hypot(p.x - m.x, p.z - m.z) < o.model.kit.length * 0.32 + r) return true;
    }
    return false;
  }
}

// ---------- airliners on their way ----------  each flies a big slow loop between two airports
export class Traffic {
  constructor(scene, count = 3) {
    this.scene = scene;
    this.list = [];
    const pool = ['b737', 'a380', 'g650', 'beluga', 'b787', 'b747', 'c172'];
    for (let i = 0; i < count; i++) this.spawn(pool[i % pool.length], i);
  }
  async spawn(id, i) {
    const kit = await loadPlane(id), paints = paintsFor(id), m = new PlaneModel(kit, paints[(i + 1) % paints.length], { simple: true });
    this.scene.add(m.group);
    const small = id === 'c172', a = AIRPORTS[(i * 3) % 8], b = AIRPORTS[(i * 3 + 5) % 8];
    const t = { m, small, a, b, u: hash(i, 5), alt: small ? 420 : 1500 + i * 260, speed: (small ? 105 : 430) * KTS, side: i % 2 ? 1 : -1, trail: small ? null : [new Ribbon(this.scene, 60), new Ribbon(this.scene, 60)] };
    this.list.push(t);
  }
  point(t, u, out) {
    // an oval through both airports
    const an = u * Math.PI * 2, cx = (t.a.x + t.b.x) / 2, cz = (t.a.z + t.b.z) / 2, dx = (t.b.x - t.a.x) / 2, dz = (t.b.z - t.a.z) / 2, L = Math.hypot(dx, dz), w = Math.min(0.55, 5000 / L) * t.side;
    return out.set(cx + dx * Math.cos(an) - dz * Math.sin(an) * w, 0, cz + dz * Math.cos(an) + dx * Math.sin(an) * w);
  }
  update(dt, camera) {
    for (const t of this.list) {
      const g = t.m.group, L = Math.hypot(t.b.x - t.a.x, t.b.z - t.a.z);
      // (slow: seconds it still waits for somebody who wants to fly beside it)
      t.slow = Math.max(0, (t.slow || 0) - dt);
      t.pace = (t.pace ?? 1) + ((t.slow ? 0.7 : 1) - (t.pace ?? 1)) * Math.min(1, dt * 0.25);
      t.u = (t.u + (dt * t.speed * t.pace) / (L * 2.6)) % 1;
      this.point(t, t.u, g.position);
      this.point(t, t.u + 0.004, v);
      const hdg = Math.atan2(v.x - g.position.x, -(v.z - g.position.z));
      this.point(t, t.u + 0.03, v);
      const turn = Math.atan2(Math.sin(Math.atan2(v.x - g.position.x, -(v.z - g.position.z)) - hdg), Math.cos(Math.atan2(v.x - g.position.x, -(v.z - g.position.z)) - hdg));
      const want = Math.max(t.alt, surfaceAt(g.position.x, g.position.z) + (t.small ? 260 : 600));
      t.y = t.y === undefined ? want : t.y + (want - t.y) * Math.min(1, dt * 0.15);
      g.position.y = t.y;
      g.quaternion.setFromEuler(e.set(0.03, -hdg, -Math.max(-0.4, Math.min(0.4, turn * 1.6)), 'YXZ'));
      const d = camera.position.distanceTo(g.position);
      g.visible = d < (light.night ? 16000 : Math.min(16000, t.m.kit.length * 260));
      t.d = d;
      if (g.visible) t.m.update(dt, { gear: t.small ? 1 : 0, flaps: 0, throttle: 0.6, night: light.night, dist: d });
      if (t.trail) {
        g.updateMatrixWorld();
        t.trail.forEach((r, k) => r.update(dt, v.set((k ? 1 : -1) * t.m.kit.span * 0.16, 0, t.m.kit.length * 0.35).applyMatrix4(g.matrixWorld), light.night ? 0.05 : 0.3, 1.2, 0.35, 14, camera, 50));
      }
      t.hdg = hdg;
    }
  }
  hits(p, r) {
    return this.list.some((t) => t.m.group.position.distanceTo(p) < t.m.kit.length * 0.4 + r);
  }
}

// ---------- the other players ----------
export class Others {
  constructor(scene) {
    this.scene = scene;
    this.map = new Map();
  }
  clear() {
    for (const o of this.map.values()) o.model && o.model.dispose();
    this.map.clear();
  }
  room(players, me) {
    const ids = new Set(players.map((p) => p.id));
    for (const [id, o] of this.map) if (!ids.has(id)) o.model && o.model.dispose(), this.map.delete(id);
    for (const p of players) {
      if (p.id === me) continue;
      let o = this.map.get(p.id);
      if (!o) this.map.set(p.id, (o = { snaps: [], pos: new THREE.Vector3(), quat: new THREE.Quaternion(), s: null }));
      Object.assign(o, { name: p.name, color: COLORS[p.color % COLORS.length], id: p.id });
      const plane = byId[p.plane] ? p.plane : 'f16', key = plane + p.paint;
      if (o.key === key) continue;
      o.key = key;
      loadPlane(plane).then((kit) => {
        if (o.key !== key || !this.map.has(p.id)) return;
        if (o.model) o.model.dispose();
        o.model = new PlaneModel(kit, paintsFor(plane).find((x) => x.id === p.paint) || paintsFor(plane)[0]);
        o.model.group.visible = false;
        this.scene.add(o.model.group);
      });
    }
  }
  remove(id) {
    const o = this.map.get(id);
    if (o && o.model) o.model.dispose();
    this.map.delete(id);
  }
  // snapshots arrive ~12 times a second; show them a moment late, blended
  state(id, s) {
    const o = this.map.get(id);
    if (!o) return;
    const now = performance.now();
    if (o.offset === undefined) o.offset = now - s.T;
    else o.offset = Math.min(o.offset + 0.5, Math.max(o.offset - 60, now - s.T)); // (the quickest message sets the clock)
    o.snaps.push(s);
    if (o.snaps.length > 12) o.snaps.shift();
    o.s = s;
    o.last = now;
  }
  update(dt, camera) {
    const now = performance.now();
    for (const o of this.map.values()) {
      if (!o.snaps.length || !o.model) continue;
      const t = now - o.offset - 170, S = o.snaps;
      let i = S.length - 1;
      while (i > 0 && S[i].T > t) i--;
      const a = S[i], b = S[i + 1];
      if (b && b.T > a.T) {
        const k = Math.max(0, Math.min(1, (t - a.T) / (b.T - a.T)));
        o.pos.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);
        o.quat.set(...a.q).slerp(q.set(...b.q), k);
      } else {
        // nothing newer yet: keep going for a moment
        const ahead = Math.max(0, Math.min(0.5, (t - a.T) / 1000));
        o.quat.set(...a.q).normalize();
        o.pos.set(a.x, a.y, a.z).add(v.set(0, 0, -1).applyQuaternion(o.quat).multiplyScalar(a.v * KTS * ahead));
      }
      const g = o.model.group, d = camera.position.distanceTo(o.pos);
      g.position.copy(o.pos);
      g.quaternion.copy(o.quat);
      g.visible = !o.s.c && now - o.last < 6000 && d < 20000;
      o.d = d;
      if (g.visible) o.model.update(dt, { gear: o.s.g, flaps: o.s.f, throttle: byId[o.model.kit.id].heli ? 0.72 : o.s.th, lift: o.s.h || 0, speed: o.s.v, roll: o.s.r, pitch: o.s.p, night: light.night, dist: d });
    }
  }
  list() {
    return [...this.map.values()].filter((o) => o.s);
  }
}
export { FLEET };
