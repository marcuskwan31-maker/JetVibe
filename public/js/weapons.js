// Practice weapons for the military planes, and the target ranges they're for. Everything you can
// hit is an empty practice target: containers, old trucks, barges, orange drones without a pilot.
// Nothing here can touch other planes or people, and the safety stays on near towns and airports.
//   missiles  lock onto the target your nose points at and steer there by themselves
//   bombs     fall; the ring on the ground shows where they'll land
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { AIRPORTS, TOWNS } from './worlddata.js';
import { surfaceAt, heightAt } from './ground.js';
import { addSunShadow } from './materials.js';
import { light } from './atmosphere.js';
import { Ribbon } from './effects.js';
import { save, earn } from './save.js';
import { money } from './fleet.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const G = 9.81;

// name; wait: seconds between shots; hold: keeps firing while the button is held; load: seconds to
// get one back; blast: how close is a hit (m); size: how big the bang looks
export const ARMS = {
  missile: { name: 'Missiles', one: 'Missile', wait: 0.7, load: 7, blast: 22, size: 0.6 },
  bomb: { name: 'Bombs', one: 'Bomb', wait: 0.32, hold: true, load: 6, blast: 38, size: 1.5 },
  heavy: { name: 'Big bombs', one: 'Big bomb', wait: 1.5, load: 25, blast: 95, size: 5 },
};

// ---------- the ranges ----------
export const RANGES = [
  { id: 'raven', name: 'Raven Range', x: -22800, z: 24000, land: true },
  { id: 'sound', name: 'East Sound Range', x: 12000, z: 14500 },
  { id: 'south', name: 'Raven Sea Range', x: -14000, z: 27500 },
];
// what stands there: [kind, x, z, heading]; drones: [kind, circle radius, height, start]
const LAND = [
  ['stack', -260, -150, 0.3], ['stack', -300, 60, 1.2], ['stack', 250, -210, -0.4], ['tower', -120, -330, 0], ['tower', 330, 60, 0.6],
  ['truck', 60, 300, 1.4], ['truck', 105, 306, 1.4], ['truck', 150, 314, 1.4], ['truck', 195, 324, 1.4], ['dish', -190, 270, 2.2], ['stack', 0, 0, 0.7],
];
const SEA = [['barge', 0, 0, 0.4], ['barge', 260, 120, 0.7], ['barge', 520, 260, 0.5], ['barge', -300, 230, -0.3], ['hulk', -120, -420, 1.1]];
const DRONES = [['drone', 1700, 520, 0], ['drone', 2300, 760, 0.4], ['drone', 1300, 380, 0.75]];
const PAY = { stack: 250, tower: 300, truck: 350, dish: 400, barge: 350, hulk: 700, drone: 600 };
const NAMES = { stack: 'Containers', tower: 'Target tower', truck: 'Old truck', dish: 'Old radar', barge: 'Target barge', hulk: 'Old ship', drone: 'Target drone' };
const SIZE = { stack: 9, tower: 9, truck: 6, dish: 8, barge: 14, hulk: 30, drone: 6 }; // (how far from the middle still counts)

// ---------- simple shapes, coloured per point ----------
const col = new THREE.Color();
function part(g, color, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
  g = g.index ? g.toNonIndexed() : g;
  g.deleteAttribute('uv');
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  col.set(color);
  for (let i = 0; i < n; i++) c.set([col.r, col.g, col.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), pipe = (r0, r1, h, n = 12) => new THREE.CylinderGeometry(r0, r1, h, n);
const RED = '#a8261a', WHITE = '#e6e8e6', ORANGE = '#d65a12', GREY = '#5d646a', DARK = '#23272b';
// a red and white board you can see from far away
const board = (x, y, z, s = 5) => [part(box(s, s, 0.25), WHITE, x, y, z), part(pipe(s * 0.42, s * 0.42, 0.3, 24), RED, x, y, z, 0, Math.PI / 2), part(pipe(s * 0.24, s * 0.24, 0.36, 24), WHITE, x, y, z, 0, Math.PI / 2), part(pipe(s * 0.1, s * 0.1, 0.42, 16), RED, x, y, z, 0, Math.PI / 2)];
const SHAPES = {
  stack: () => [[0, 1.3, -1.4, ORANGE], [0.3, 1.3, 1.4, '#3f6d86'], [0.1, 3.9, 0, RED], [13.2, 1.3, 0, '#8a8f58']].flatMap(([x, y, z, c]) => [part(box(12, 2.6, 2.44), c, x, y, z), part(box(12.1, 0.16, 2.5), DARK, x, y - 1.24, z)]).concat(board(0, 7.8, 0)),
  tower: () => [...[[-2, -2], [2, -2], [2, 2], [-2, 2]].map(([x, z]) => part(box(0.35, 14, 0.35), WHITE, x, 7, z)), ...[3, 7, 11].map((y) => part(box(4.4, 0.35, 4.4), y === 7 ? WHITE : RED, 0, y, 0)), part(box(5, 0.4, 5), RED, 0, 14, 0), ...board(0, 11, 2.4, 6)],
  truck: () => [part(box(2.4, 1, 7.4), ORANGE, 0, 1.3, 0), part(box(2.4, 1.7, 2), ORANGE, 0, 2.5, -2.6), part(box(2.2, 0.8, 0.1), DARK, 0, 2.8, -3.62), part(box(2.45, 1.9, 4.6), '#a9a48e', 0, 2.6, 1.3), ...[-2.6, 0.9, 2.5].flatMap((z) => [-1.1, 1.1].map((x) => part(pipe(0.55, 0.55, 0.4), DARK, x, 0.55, z, 0, 0, Math.PI / 2)))],
  dish: () => [part(box(5, 2.4, 3.4), '#8b8f7c', 0, 1.2, 0), part(pipe(0.4, 0.6, 3, 10), GREY, 0, 3.8, 0), part(new THREE.SphereGeometry(4.2, 24, 10, 0, Math.PI * 2, 0, 0.95).translate(0, -4.2, 0), WHITE, 0, 5.4, 0, 0, Math.PI - 0.7), part(pipe(0.1, 0.1, 3.2, 6), RED, 0, 6.6, -1.03, 0, Math.PI - 0.7)],
  barge: () => [part(box(9, 2.6, 27), '#7b3f2c', 0, 0.5, 0), part(box(9.3, 0.4, 27.4), DARK, 0, 1.9, 0), part(box(2.44, 2.6, 6), ORANGE, -2.4, 3.3, -7), part(box(2.44, 2.6, 6), '#3f6d86', 2.4, 3.3, -7), part(box(0.5, 7, 0.5), WHITE, -2, 5, 5), part(box(0.5, 7, 0.5), WHITE, 2, 5, 5), ...board(0, 9.5, 5.4, 7)],
  hulk: () => {
    const s = new THREE.Shape([[0, 38], [5, 26], [5.6, 0], [5, -32], [-5, -32], [-5.6, 0], [-5, 26]].map(([x, y]) => new THREE.Vector2(x, y)));
    return [part(new THREE.ExtrudeGeometry(s, { depth: 6, bevelEnabled: false }), '#6a5146', 0, -1.6, 0, 0, -Math.PI / 2), part(box(8, 0.3, 58), '#4c4440', 0, 4.6, 0), part(box(8, 8, 9), '#8f928c', 0, 8.5, 21), part(box(8.4, 1.4, 1), DARK, 0, 11, 16.4), part(pipe(1.4, 1.6, 5), '#6a5146', 0, 14.5, 23), part(box(0.6, 11, 0.6), WHITE, 0, 10, -12), ...board(0, 9.5, -2, 7), part(box(7, 2, 12), ORANGE, 0, 5.6, -18)];
  },
  drone: () => [part(pipe(0.42, 0.5, 5.4, 14), ORANGE, 0, 0, 0, 0, Math.PI / 2), part(new THREE.ConeGeometry(0.42, 1.5, 14), WHITE, 0, 0, -3.4, 0, -Math.PI / 2), part(box(6.4, 0.12, 1.3), ORANGE, 0, 0, 0.5), part(box(1, 0.14, 1.32), WHITE, 2.2, 0, 0.5), part(box(1, 0.14, 1.32), WHITE, -2.2, 0, 0.5), part(box(2.4, 0.1, 0.8), ORANGE, 0, 0.1, 2.4), part(box(0.12, 1.5, 0.9), WHITE, 0, 0.8, 2.4), part(pipe(0.34, 0.34, 0.3), DARK, 0, 0, 2.8, 0, Math.PI / 2)],
};
const FINS = (r, z, c, s = 1) => [0, 1].map((k) => part(box(r * 2, 0.05 * s, 0.5 * s), c, 0, 0, z, 0, 0, Math.PI / 4 + (k * Math.PI) / 2));
const SHELLS = {
  missile: () => [part(pipe(0.13, 0.13, 3, 12), WHITE, 0, 0, 0, 0, Math.PI / 2), part(new THREE.ConeGeometry(0.13, 0.6, 12), GREY, 0, 0, -1.8, 0, -Math.PI / 2), part(pipe(0.135, 0.135, 0.18, 12), RED, 0, 0, -0.9, 0, Math.PI / 2), ...FINS(0.42, 1.25, GREY), ...FINS(0.34, -0.5, GREY)],
  bomb: () => [part(pipe(0.23, 0.19, 1.7, 14), '#5b6650', 0, 0, 0, 0, Math.PI / 2), part(new THREE.SphereGeometry(0.21, 14, 8).scale(1, 1, 2.6), '#5b6650', 0, 0, -0.8), part(pipe(0.235, 0.235, 0.12, 14), '#d8b13a', 0, 0, -0.55, 0, Math.PI / 2), part(pipe(0.2, 0.1, 0.8, 12), '#5b6650', 0, 0, 1.2, 0, -Math.PI / 2), ...FINS(0.4, 1.35, GREY)],
  heavy: () => [part(pipe(0.42, 0.42, 4.2, 16), '#4c5257', 0, 0, 0, 0, Math.PI / 2), part(new THREE.ConeGeometry(0.42, 1.6, 16), '#4c5257', 0, 0, -2.9, 0, -Math.PI / 2), part(pipe(0.43, 0.43, 0.2, 16), '#d8b13a', 0, 0, -1.6, 0, Math.PI / 2), ...FINS(0.9, 1.7, GREY, 2)],
};

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), ZERO = new THREE.Vector3(1e-5, 1e-5, 1e-5), UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(0, 0, -1);

export class Weapons {
  // sound, puffs, film from main.js
  constructor(scene, { sound, puffs, film }) {
    Object.assign(this, { sound, puffs });
    this.list = [];
    this.group = new THREE.Group();
    this.group.name = 'weapons';
    scene.add(this.group);
    const mat = addSunShadow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05, side: THREE.DoubleSide }), { key: '-target' });
    // (darkens the sand to what it is in the shade, however many layers lie on top of each other)
    this.shade = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    for (const r of RANGES) {
      const spots = r.land ? LAND : SEA;
      r.objects = new THREE.Group();
      r.list = [];
      for (const [kind, a, b, c] of [...spots, ...DRONES]) {
        const t = { i: this.list.length, range: r, kind, name: NAMES[kind], pay: PAY[kind], size: SIZE[kind], pos: new THREE.Vector3(), vel: new THREE.Vector3(), alive: true, back: 0, fly: kind === 'drone' ? { r: a, h: b, at: c } : null };
        if (!t.fly) t.pos.set(r.x + a, r.land ? surfaceAt(r.x + a, r.z + b) : 0, r.z + b), (t.hdg = c);
        this.list.push(t);
        r.list.push(t);
      }
      for (const kind of new Set(r.list.map((t) => t.kind))) {
        const all = r.list.filter((t) => t.kind === kind), mesh = new THREE.InstancedMesh(shape(kind), mat, all.length);
        mesh.frustumCulled = false;
        mesh.userData.all = all;
        r.objects.add(mesh);
        if (!r.land || all[0].fly) continue;
        // its shadow: the same shape, pressed flat onto the sand away from the sun
        const s = (mesh.userData.shade = new THREE.InstancedMesh(shape(kind), this.shade, all.length));
        s.frustumCulled = false;
        s.renderOrder = 1;
        r.objects.add(s);
      }
      if (r.land) r.objects.add(bullseye(r));
      r.objects.visible = false;
      this.group.add(r.objects);
    }
    // things on their way: a few of each, used again and again
    this.pool = [];
    const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4.6, 1.6) });
    for (const [kind, n] of [['missile', 8], ['bomb', 20], ['heavy', 3]]) for (let i = 0; i < n; i++) {
      const o = new THREE.Mesh(shell(kind), mat);
      o.visible = false;
      o.scale.setScalar(kind === 'missile' ? 1.35 : 1.2);
      if (kind === 'missile') o.add(new THREE.Mesh((this.flame ||= new THREE.ConeGeometry(0.12, 1.5, 10).rotateX(Math.PI / 2).translate(0, 0, 2.25)), flame));
      this.group.add(o);
      this.pool.push({ kind, o, on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), trail: kind === 'missile' ? new Ribbon(scene, 60) : null });
      film.also(o);
    }
    // the ring on the ground where a bomb would land
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.15, 0.35), transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
    this.ring.renderOrder = 3;
    this.ring.visible = false;
    this.group.add(this.ring);
    this.hang = [];
    this.setPlane(null);
  }

  // ---------- what the plane carries ----------
  setPlane(spec, model) {
    this.spec = spec;
    this.model = model;
    const arms = (spec && spec.arms) || {};
    this.bays = Object.keys(arms).map((kind) => ({ kind, n: arms[kind], max: arms[kind], t: 0 }));
    this.pick = 0;
    this.wait = this.open = 0;
    this.lock = null;
    // the F-16 carries them under its wings, where you can see them go
    for (const h of this.hang) h.o.removeFromParent();
    this.hang = [];
    if (!model || !spec.hang) return;
    for (const [kind, x, y, z] of spec.hang) for (const s of [-1, 1]) {
      const o = new THREE.Mesh(shell(kind), this.pool[0].o.material);
      o.position.set(x * s, y, z);
      o.castShadow = true;
      model.group.add(o);
      this.hang.push({ kind, o });
    }
  }
  get now() {
    return this.bays[this.pick] || null;
  }
  // everything back in its place; quick: reload fast (challenges)
  reset(quick = false) {
    for (const b of this.bays) (b.n = b.max), (b.t = 0);
    for (const s of this.pool) this.stop(s);
    this.quick = quick;
    this.pick = 0;
    this.wait = this.open = this.combo = 0;
    this.lock = this.aim = null;
    this.ring.visible = false;
    this.only = null;
    for (const t of this.list) (t.alive = true), (t.back = 0), (t.held = null);
  }
  stop(s) {
    s.on = s.o.visible = false;
    if (s.trail) s.trail.clear();
  }
  switchTo(k = (this.pick + 1) % this.bays.length) {
    if (this.bays.length < 2) return false;
    this.pick = k;
    this.lock = null;
    this.wait = Math.max(this.wait, 0.15);
    return true;
  }

  // ---------- firing ----------  returns a reason when it can't
  fire(g) {
    const b = this.now, f = g.flight;
    if (!b || this.wait > 0) return '';
    if (f.onGround) return 'Take off first';
    if (b.n < 1) return (this.wait = 0.5), `Reloading. The next one is ready in ${Math.ceil(b.t)} s`;
    const danger = this.safety(b.kind === 'missile' && !(this.lock && this.lock.on) ? null : b.kind === 'missile' ? this.lock.t.pos : this.aim ? this.aim.p : f.pos, f.pos);
    if (danger) return (this.wait = 0.6), `Safety on: too close to ${danger}`;
    const s = this.pool.find((q) => q.kind === b.kind && !q.on);
    if (!s) return '';
    const A = ARMS[b.kind];
    if (b.n === b.max) b.t = this.loadTime(b);
    b.n--;
    this.wait = A.wait;
    this.open = 2.2;
    this.side = this.side === 1 ? -1 : 1;
    // let go from under the wing, or from the middle
    const h = this.hang.find((q) => q.kind === b.kind && q.o.visible && Math.sign(q.o.position.x) === this.side) || this.hang.find((q) => q.kind === b.kind && q.o.visible);
    if (h) v1.copy(h.o.position), (h.o.visible = false);
    else v1.set(this.side * (b.kind === 'heavy' ? 0 : 1.1), g.model.kit.bottom * 0.4, 0);
    s.p.copy(v1).applyQuaternion(g.model.group.quaternion).add(f.pos);
    s.v.copy(f.vel);
    if (s.v.lengthSq() < 1) s.v.copy(f.forward(v2)).multiplyScalar(60);
    s.v.y -= 3;
    s.target = null;
    if (b.kind === 'missile') s.target = this.lock && this.lock.on ? this.lock.t : null;
    else if (this.aim) {
      // a little help: it curves onto a target close to the ring
      const t = this.near(this.aim.p, A.blast + 75, true);
      if (t) (t.held = s), s.v.set(s.v.x + (t.pos.x - this.aim.p.x) / this.aim.t, s.v.y, s.v.z + (t.pos.z - this.aim.p.z) / this.aim.t);
    }
    this.launch(s, true);
    this.sound.shot(b.kind);
    const r = Math.round;
    g.net.sendEvent({ k: 'shot', a: [b.kind[0], r(s.p.x), r(s.p.y), r(s.p.z), r(s.v.x), r(s.v.y), r(s.v.z)].join(), n: s.target ? s.target.i : -1 });
    return '';
  }
  launch(s, mine) {
    Object.assign(s, { on: true, t: 0, mine });
    s.dir = (s.dir || new THREE.Vector3()).copy(s.v).normalize();
    s.o.visible = true;
    this.pose(s);
    if (s.o.children[0]) s.o.children[0].visible = false;
  }
  // no shooting where people live. target: where it's going (null: just ahead)
  safety(target, from) {
    for (const p of [target, from]) {
      if (!p) continue;
      for (const t of TOWNS) if (Math.hypot(p.x - t.x, p.z - t.z) < t.r + (p === target ? 700 : 300)) return t.name;
      for (const a of AIRPORTS) if (Math.hypot(p.x - a.x, p.z - a.z) < a.len * 0.5 + 300) return a.name;
    }
    return '';
  }
  // another player's shot: only to look at
  remote(e) {
    if (e.k === 'hit') {
      const t = this.list[e.n | 0];
      if (t && t.alive) this.destroy(t, false);
      return;
    }
    const [k, ...n] = String(e.a).split(','), kind = { m: 'missile', b: 'bomb', h: 'heavy' }[k], s = this.pool.find((q) => q.kind === kind && !q.on);
    if (!s || n.length !== 6 || n.some((x) => !Number.isFinite(+x) || Math.abs(+x) > 9e4)) return;
    s.p.set(+n[0], +n[1], +n[2]);
    s.v.set(+n[3], +n[4], +n[5]).clampLength(0, 900);
    s.target = this.list[e.n | 0] || null;
    this.launch(s, false);
  }
  near(p, r, free = false) {
    let best = null, bd = r;
    for (const t of this.list) {
      if (!t.alive || t.fly || (free && t.held && t.held.on) || (this.only && !this.only(t))) continue;
      const d = Math.hypot(t.pos.x - p.x, t.pos.z - p.z);
      if (d < bd) (bd = d), (best = t);
    }
    return best;
  }
  loadTime(b) {
    return ARMS[b.kind].load * (b.max > 8 ? 0.4 : 1) * (this.quick ? 0.45 : 1);
  }

  // ---------- every frame ----------
  update(dt, g, playing) {
    const f = g.flight, cam = g.camera.position;
    for (const r of RANGES) {
      const seen = Math.hypot(cam.x - r.x, cam.z - r.z) < 13000;
      r.objects.visible = seen;
      if (seen) this.place(r);
    }
    if (!dt) return;
    this.wait = Math.max(0, this.wait - dt);
    this.open = Math.max(0, this.open - dt);
    this.combo = Math.max(0, (this.combo || 0) - dt);
    for (const b of this.bays) if (b.n < b.max) {
      if (f.onGround && f.speed < 20) b.t = Math.min(b.t, 0.4);
      if ((b.t -= dt) <= 0) {
        b.n++;
        b.t = this.loadTime(b);
        const h = this.hang.find((q) => q.kind === b.kind && !q.o.visible);
        if (h && this.hang.filter((q) => q.kind === b.kind && q.o.visible).length < b.n) h.o.visible = true;
      }
    }
    for (const t of this.list) if (!t.alive && !this.only && (t.back -= dt) < 0 && t.pos.distanceTo(f.pos) > 1500) t.alive = true;
    for (const t of this.list) if (t.burn > 0 && ((t.burn -= dt), (t.puff = (t.puff || 0) - dt) < 0)) {
      t.puff = 0.3;
      if (cam.distanceTo(t.pos) < 6000) this.puffs.add(v1.copy(t.pos).setY(t.pos.y + 1.5), v2.set(1.5 + Math.random(), 6 + Math.random() * 2, Math.random()), { size: 1.6, grow: 2.1, life: 4.5, color: [0.06, 0.058, 0.055], alpha: 0.6 * Math.min(1, t.burn / 3), up: 0.4, drag: 0.25, floor: t.pos.y });
    }
    const b = this.now;
    this.near9 = playing && b && !f.onGround ? this.list.filter((t) => t.alive && (!this.only || this.only(t)) && t.pos.distanceTo(f.pos) < 9000) : [];
    this.aiming(dt, g, playing && b && !f.onGround ? b : null);
    for (const s of this.pool) if (s.on) this.move(s, dt, g);
  }
  aiming(dt, g, b) {
    const f = g.flight;
    this.aim = null;
    if (!b) return (this.lock = null), void (this.ring.visible = false);
    if (b.kind === 'missile') {
      this.ring.visible = false;
      const fw = f.forward(v1);
      let best = null, bs = 0.24;
      for (const t of this.near9) {
        const d = v2.copy(t.pos).sub(f.pos), far = d.length();
        if (far > 7500 || far < 250) continue;
        const a = Math.acos(clamp(d.dot(fw) / far, -1, 1)) - (this.lock && this.lock.t === t ? 0.07 : 0);
        if (a < bs) (bs = a), (best = t);
      }
      if (!best) return void (this.lock = null);
      if (!this.lock || this.lock.t !== best) this.lock = { t: best, k: 0, on: false };
      this.lock.k = Math.min(1, this.lock.k + dt / 0.7);
      if (this.lock.k >= 1 && !this.lock.on) (this.lock.on = true), this.sound.locked();
      return;
    }
    this.lock = null;
    // follow the fall, in small steps
    const p = v1.copy(f.pos), v = v2.copy(f.vel);
    v.y -= 3;
    let t = 0;
    for (const n = 0.12; t < 34; t += n) {
      v.y -= G * n;
      p.addScaledVector(v, n);
      if (p.y <= surfaceAt(p.x, p.z)) break;
    }
    if (t >= 34 || t < 0.6) return void (this.ring.visible = false);
    p.y = surfaceAt(p.x, p.z);
    this.aim = { p: (this.aimP ||= new THREE.Vector3()).copy(p), t, ok: !!this.near(p, ARMS[b.kind].blast + 75) };
    const near = this.near9.length > 0;
    this.ring.visible = near;
    this.ring.position.copy(p).y += 1.5;
    this.ring.scale.setScalar(ARMS[b.kind].blast);
    this.ring.material.color.setRGB(...(this.aim.ok ? [0.5, 2, 2.4] : [2.2, 1.15, 0.35]));
  }
  move(s, dt, g) {
    s.t += dt;
    const missile = s.kind === 'missile', A = ARMS[s.kind], before = v3.copy(s.p);
    if (missile && s.t > 0.28) {
      // the motor: quickly up to speed, always along its nose
      if (s.o.children[0]) s.o.children[0].visible = s.t < 9;
      let sp = s.v.length();
      sp += (560 - sp) * (1 - Math.exp(-1.7 * dt));
      if (s.target && s.target.alive) {
        const T = s.target, d = v1.copy(T.pos).sub(s.p), time = d.length() / Math.max(200, sp);
        d.addScaledVector(T.vel, time);
        if (!T.fly) d.y += T.size * 0.4;
        d.normalize();
        const a = Math.acos(clamp(d.dot(s.dir), -1, 1)), most = (1.1 + s.t * 1.4) * dt;
        s.dir.lerp(d, a > 1e-4 ? Math.min(1, most / a) : 1).normalize();
      }
      s.v.copy(s.dir).multiplyScalar(sp);
    } else s.v.y -= G * dt;
    s.p.addScaledVector(s.v, dt);
    this.pose(s);
    if (s.trail) s.trail.update(dt, v1.copy(s.v).normalize().multiplyScalar(-3).add(s.p), s.t > 0.28 ? 0.75 : 0, 0.35, 0.9, 2.6, g.camera, 14);
    // did it reach something?
    let hit = null;
    for (const t of this.list) {
      if (!t.alive || Math.abs(t.pos.x - s.p.x) > 700 || Math.abs(t.pos.z - s.p.z) > 700) continue;
      if (missile || t.fly) {
        // (the nearest point of this step to the target)
        const d = v1.copy(s.p).sub(before), k = clamp(v2.copy(t.pos).sub(before).dot(d) / Math.max(1e-6, d.lengthSq()), 0, 1);
        if (v2.copy(before).addScaledVector(d, k).distanceTo(t.pos) < t.size + 4) hit = t;
      }
    }
    const floor = surfaceAt(s.p.x, s.p.z), low = s.p.y <= floor + (hit ? 0 : 0.2), wall = !low && s.p.y - floor < 260 && g.scenery.solids.hits(s.p, 2, 2);
    if (!hit && !low && !wall && s.t < 40 && !(missile && s.t > 14)) return;
    if (low) s.p.y = floor;
    const water = low && heightAt(s.p.x, s.p.z) <= 0;
    this.stop(s);
    this.blast(s.p, water, A.size, g.camera);
    if (!s.mine) return;
    const got = this.list.filter((t) => t.alive && (t === hit || t.pos.distanceTo(s.p) < A.blast + t.size));
    for (const t of got) this.score(t, g, got.length);
  }
  pose(s) {
    s.o.position.copy(s.p);
    s.o.quaternion.setFromUnitVectors(AHEAD, v1.copy(s.v).normalize());
  }
  score(t, g) {
    this.destroy(t, true);
    save.hits = (save.hits || 0) + 1;
    g.net.sendEvent({ k: 'hit', n: t.i });
    const m = g.mission;
    if (m && !m.over && m.hit) return m.hit(t, g);
    // several quickly after each other pay more
    this.many = this.combo > 0 ? this.many + 1 : 1;
    this.combo = 6;
    const pay = Math.round((t.pay * (1 + Math.min(4, this.many - 1) * 0.25)) / 10) * 10;
    earn(pay);
    g.toast(this.many > 1 ? `${t.name} ×${this.many}` : t.name, `Direct hit   +${money(pay)}`, 'pay');
  }
  destroy(t) {
    t.alive = false;
    t.back = t.fly ? 40 : 75;
    t.burn = t.fly || !t.range.land ? 0 : 9; // (smokes for a while)
    if (this.lock && this.lock.t === t) this.lock = null;
    this.blast(v1.copy(t.pos).setY(t.pos.y + 2).clone(), false, t.kind === 'hulk' ? 3 : 1.2, null);
  }
  // a bang: a flash, a ball of fire, smoke that stays for a while (or a column of water)
  blast(p, water, size, camera, smoke = true) {
    const P = this.puffs, S = Math.sqrt(size), r = Math.random, floor = water ? 1 : p.y - 2 * S;
    const add = (n, f) => { for (let i = 0; i < n; i++) f(i, v2.set(r() - 0.5, r() * 0.9, r() - 0.5).normalize()); };
    if (water) add(12, (i, d) => P.add(p, d.set(d.x * 9, 26 + r() * 26, d.z * 9).multiplyScalar(S), { size: 2.2 * S, grow: 4.5 * S, life: 1.5 + r(), color: [0.86, 0.92, 0.95], alpha: 0.65, up: -17, drag: 0.7, floor }));
    else {
      add(1, () => P.add(p, d0, { size: 7 * S, grow: 30 * S, life: 0.16, color: [1, 0.86, 0.6], alpha: 1, glow: true, floor }));
      add(11, (i, d) => P.add(p, d.multiplyScalar((8 + r() * 17) * S), { size: 2.6 * S, grow: 7 * S, life: 0.55 + r() * 0.75, color: [1, 0.3 + r() * 0.16, 0.06], alpha: 1, glow: true, drag: 2.6, floor }));
      add(8, (i, d) => P.add(p, d.multiplyScalar((7 + r() * 13) * S), { size: 3 * S, grow: 5 * S, life: 2.4 + r() * 2.4, color: smoke ? [0.07, 0.066, 0.062] : [0.16, 0.14, 0.12], alpha: 0.75, up: 5, drag: 1.7, floor }));
    }
    if (camera) this.sound.blast(p.distanceTo(camera.position), size, water);
  }
  // put the targets where they are now
  place(r) {
    const now = Date.now() / 1000; // (everybody's clock, so friends see the drones in the same place)
    for (const t of r.list) if (t.fly) {
      const F = t.fly, a = F.at * Math.PI * 2 + (now * 118) / F.r;
      t.pos.set(r.x + Math.sin(a) * F.r, F.h + Math.sin(a * 2) * 40, r.z - Math.cos(a) * F.r);
      t.vel.set(Math.cos(a) * 118, 0, Math.sin(a) * 118);
      t.hdg = a + Math.PI / 2;
    } else if (!r.land && t.alive) {
      // barges move a little on the waves
      t.pos.y = Math.sin(now * 0.7 + t.i) * 0.35;
    }
    if (!r.objects.visible) return;
    for (const mesh of r.objects.children) {
      if (!mesh.isInstancedMesh || !mesh.userData.all) continue;
      const shade = mesh.userData.shade, L = light.dir;
      if (shade) (shade.visible = L.y > 0.06), this.shade.color.setRGB(0.5 * light.ambient.x, 0.32 * light.ambient.y, 0.16 * light.ambient.z);
      mesh.userData.all.forEach((t, k) => {
        q1.setFromEuler(e1.set(!t.fly && !r.land ? Math.sin(now * 0.8 + t.i * 2) * 0.012 : 0, -t.hdg, t.fly ? -0.5 : 0, 'YXZ'));
        mesh.setMatrixAt(k, m1.compose(t.pos, q1, t.alive ? ONE : ZERO));
        if (shade) {
          const a = Math.min(4, 1 / L.y), y = t.pos.y;
          shade.setMatrixAt(k, m1.premultiply(m2.set(1, -L.x * a, 0, L.x * a * y, 0, 0, 0, y + 0.18, 0, -L.z * a, 1, L.z * a * y, 0, 0, 0, 1)));
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (shade) shade.instanceMatrix.needsUpdate = true;
    }
  }
}
const d0 = new THREE.Vector3(), e1 = new THREE.Euler();
const made = {};
const shape = (kind) => (made[kind] ||= mergeGeometries(SHAPES[kind]()));
const shell = (kind) => (made[kind] ||= mergeGeometries(SHELLS[kind]()));

// rings painted on the sand, following the ground
function bullseye(r) {
  const R = 95, A = 64, B = 19, pos = [], c = [], idx = [], ink = [new THREE.Color('#d9d6cc'), new THREE.Color('#a8402f')];
  for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) {
    const a = (i / A) * Math.PI * 2, d = (Math.floor((j + 1) / 2) / 10) * R, x = Math.sin(a) * d, z = Math.cos(a) * d, k = ink[Math.floor(j / 2) % 4 === 1 ? 0 : 1];
    pos.push(x, surfaceAt(r.x + x, r.z + z) - surfaceAt(r.x, r.z), z);
    c.push(k.r, k.g, k.b);
  }
  for (let j = 0; j < B; j += 2) {
    if (Math.floor(j / 2) % 2 === 0 && j) continue; // (sand between the rings)
    for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, addSunShadow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), { key: '-bull', begin: '{ float d = distance( ( modelMatrix * vec4( transformed, 1.0 ) ).xyz, cameraPosition ); transformed.y += 0.25 + d * d * 1.0e-7; }\n' }));
  m.position.set(r.x, surfaceAt(r.x, r.z), r.z);
  return m;
}
