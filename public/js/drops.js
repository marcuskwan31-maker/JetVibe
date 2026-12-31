// Cargo drops: crates on parachutes, and the places that wait for them. The C-130 lets them roll out over
// its ramp, the Cessna throws small parcels out of the door. The ring on the ground shows where one would
// land; the wind takes them along a little (the smoke shows which way).
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { surfaceAt, heightAt } from './ground.js';
import { addSunShadow } from './materials.js';
import { light } from './atmosphere.js';
import { part, box, pipe } from './weapons.js';
import { save, earn, store } from './save.js';
import { money } from './fleet.js';

const G = 9.81, SINK = 13; // falling speed under the parachute
const SLIDE = 14, OPEN = 0.6; // how fast it rolls out of the plane, and when the parachute starts to open
const FAR = 150; // further away than this doesn't count
const WIND = new THREE.Vector3(2.8, 0, 1.2); // (the same way as the smoke of the fires)
const smooth = (x) => ((x = Math.max(0, Math.min(1, x))), x * x * (3 - 2 * x));

// open, flat places away from towns and airports; who: who is waiting there
export const ZONES = [
  { id: 'moor', name: 'Fern Moor', who: 'a cut-off farm', x: -850, z: 6700 },
  { id: 'oak', name: 'Oakridge Common', who: 'a summer camp', x: 2950, z: 3600 },
  { id: 'farm', name: 'Seabright Farms', who: 'a flooded farm', x: 9000, z: 1150 },
  { id: 'south', name: 'South Head', who: 'the lighthouse crew', x: 4750, z: 10950 },
  { id: 'spt', name: 'Southport Fields', who: 'a field hospital', x: -8000, z: 10850 },
  { id: 'west', name: 'Westmoor Heath', who: 'the wind farm builders', x: -15900, z: 3250 },
  { id: 'meadow', name: 'Kestrel Meadows', who: 'a mountain rescue team', x: -3800, z: -3550 },
  { id: 'frost', name: 'Frost Station', who: 'polar researchers', x: -19150, z: -21100 },
  { id: 'ice', name: 'Camp Icefall', who: 'a stranded expedition', x: -24500, z: -22000 },
  { id: 'lake', name: 'Dry Lake Camp', who: 'a desert rally', x: -20100, z: 23150 },
  { id: 'mesa', name: 'Mesa Camp', who: 'fossil hunters', x: -17550, z: 19050 },
  { id: 'ember', name: 'Cinder Camp', who: 'volcano researchers', x: 24350, z: -12600 },
  { id: 'cay', name: 'Turtle Cay', who: 'a turtle station', x: 14900, z: 23650 },
  { id: 'skua', name: 'Skua Lookout', who: 'bird wardens', x: -23850, z: 650 },
  { id: 'tern', name: 'Tern Lookout', who: 'a weather station', x: 20350, z: 1300 },
];
export const zone = (id) => ZONES.find((z) => z.id === id);
// how good: 100 points in the middle, none at FAR
export const dropScore = (d) => Math.round(100 * Math.max(0, Math.min(1, 1 - (d - 8) / (FAR - 8))));
const word = (d) => (d <= 8 ? 'Bullseye' : d <= 30 ? 'Right on the spot' : d <= 75 ? 'Close enough' : d <= FAR ? 'A long walk away' : 'Missed the zone');

// ---------- shapes ----------
const ORANGE = '#d65a12', WHITE = '#e6e8e6', DARK = '#23272b', WOOD = '#8a6a42', TAN = '#b39a6b', GREEN = '#59683f';
const crate = () => [part(box(2.3, 0.18, 2.7), WOOD, 0, 0.09, 0), part(box(2.05, 1.45, 2.4), TAN, 0, 0.92, 0), part(box(2.1, 0.1, 2.45), WOOD, 0, 1.68, 0), ...[-0.62, 0.62].flatMap((z) => [part(box(2.14, 1.52, 0.11), DARK, 0, 0.94, z)]), part(box(0.11, 1.52, 2.49), DARK, 0, 0.94, 0), ...[-1.045, 1.045].map((x) => part(box(0.03, 0.62, 0.62), ORANGE, x, 0.95, 0.31))];
// a round parachute of 20 panels, every other one white; open at the bottom, with a hole in the top
function canopy() {
  const P = [], C = [], I = [], N = 20, K = 4, R = 9, a = new THREE.Color(ORANGE), b = new THREE.Color(WHITE), r = 5.6;
  for (let n = 0; n < N; n++) for (let j = 0; j <= R; j++) for (let k = 0; k <= K; k++) {
    const t = 0.1 + (j / R) * 1.5, ang = ((n + k / K) / N) * Math.PI * 2, puff = 1 + 0.07 * Math.sin((k / K) * Math.PI) * Math.sin(t), q = r * Math.sin(t) * puff, c = n % 2 ? a : b;
    P.push(Math.sin(ang) * q, r * 0.72 * Math.cos(t) - 0.35 * Math.sin((k / K) * Math.PI) * (j === R ? -1 : 0), Math.cos(ang) * q);
    C.push(c.r, c.g, c.b);
  }
  const w = K + 1, s = w * (R + 1);
  for (let n = 0; n < N; n++) for (let j = 0; j < R; j++) for (let k = 0; k < K; k++) { const o = n * s + j * w + k; I.push(o, o + w, o + 1, o + 1, o + w, o + w + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
const DOWN = 8.2; // from the canopy's edge to the crate
function lines() {
  const g = [], N = 10;
  for (let n = 0; n < N; n++) {
    const a = (n / N) * Math.PI * 2, x = Math.sin(a) * 5.55, z = Math.cos(a) * 5.55, len = Math.hypot(5.2, DOWN), t = pipe(0.035, 0.035, len, 3);
    t.translate(0, len / 2, 0).rotateX(Math.atan2(5.2, DOWN)).rotateY(a).translate(x * 0.06, -DOWN, z * 0.06);
    g.push(part(t, '#d8d8d2'));
  }
  return g;
}
const tent = (x, z, a, c) => [part(pipe(2.5, 2.5, 6, 3), c, x, 1.25, z, a, -Math.PI / 2), part(box(1.1, 1.7, 0.08), DARK, x + Math.sin(a) * 3, 0.85, z + Math.cos(a) * 3, a)];
const man = (x, z, c, up) => [part(pipe(0.15, 0.17, 0.85, 7), DARK, x, 0.42, z), part(pipe(0.26, 0.2, 0.68, 8), c, x, 1.16, z), part(new THREE.SphereGeometry(0.15, 9, 7), '#c79a78', x, 1.68, z), ...[-1, 1].map((s) => part(pipe(0.06, 0.06, 0.66, 5), c, x + s * (up ? 0.42 : 0.3), up ? 1.7 : 1.1, z, 0, 0, up ? -s * 0.6 : s * 0.15))];
const camp = () => [...tent(-9, -4, 0.5, ORANGE), ...tent(-1.5, -7.5, 0.1, '#c9c2a8'), ...tent(6.5, -5.5, -0.5, ORANGE),
  part(box(2.4, 0.9, 6.4), GREEN, 15, 1.2, 2, 0.7), part(box(2.4, 1.5, 1.9), GREEN, 15 - Math.sin(0.7) * 2.2, 2.3, 2 - Math.cos(0.7) * 2.2, 0.7), part(box(2.2, 0.7, 0.1), DARK, 15 - Math.sin(0.7) * 3.18, 2.55, 2 - Math.cos(0.7) * 3.18, 0.7), part(box(2.5, 1.7, 4), TAN, 15 + Math.sin(0.7) * 1.1, 2.5, 2 + Math.cos(0.7) * 1.1, 0.7),
  ...[-2.2, 2.2].flatMap((l) => [-1.15, 1.15].map((w) => part(pipe(0.55, 0.55, 0.4, 14), DARK, 15 + Math.sin(0.7) * l + Math.cos(0.7) * w, 0.55, 2 + Math.cos(0.7) * l - Math.sin(0.7) * w, 0.7, 0, Math.PI / 2))),
  part(pipe(0.06, 0.06, 7, 6), WHITE, 1.5, 3.5, 0), part(box(1.9, 1.1, 0.05), ORANGE, 2.5, 6.3, 0), ...man(-4, 3, ORANGE, true), ...man(-2.4, 4.4, '#2f5d8a', true), ...man(0.6, 3.6, '#7a7f3c', false), ...man(4.2, 4.8, ORANGE, true), ...man(9.5, 3.5, '#8d2f2a', false)];

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);

export class Drops {
  constructor(scene, { sound, puffs, film }) {
    Object.assign(this, { sound, puffs });
    this.group = new THREE.Group();
    this.group.name = 'drops';
    scene.add(this.group);
    this.mat = addSunShadow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, side: THREE.DoubleSide }), { key: '-target' });
    // the parachutes, used again and again
    const C = mergeGeometries(crate()), K = canopy(), L = mergeGeometries(lines());
    this.silk = addSunShadow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0 }), { key: '-silk', emissive: 'totalEmissiveRadiance = diffuseColor.rgb * emissive;' });
    this.pool = Array.from({ length: 12 }, () => {
      const o = new THREE.Group(), chute = new THREE.Group();
      chute.add(new THREE.Mesh(K, this.silk), new THREE.Mesh(L, this.mat));
      o.add(new THREE.Mesh(C, this.mat), chute);
      o.visible = false;
      this.group.add(o);
      o.children.forEach((m) => m.isMesh && film.also(m));
      return { o, chute, on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), t: 0 };
    });
    // up to four places at once
    const T = mergeGeometries(camp());
    this.paint = addSunShadow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), { key: '-bull', begin: '{ float d = distance( ( modelMatrix * vec4( transformed, 1.0 ) ).xyz, cameraPosition ); transformed.y += 0.25 + d * d * 1.0e-7; }\n' });
    this.camps = Array.from({ length: 4 }, () => {
      const o = new THREE.Group(), rings = new THREE.Mesh(new THREE.BufferGeometry(), this.paint), tents = new THREE.Mesh(T, this.mat);
      o.add(rings, tents);
      o.visible = false;
      this.group.add(o);
      return { o, rings, tents, z: null };
    });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
    this.ring.renderOrder = 3;
    this.ring.visible = false;
    this.group.add(this.ring);
    this.zones = [];
    this.setPlane(null);
    this.reset();
  }

  // ---------- the plane ----------
  setPlane(spec) {
    this.spec = spec;
    this.has = !!(spec && spec.crates);
    this.max = this.has ? spec.crates : 0;
    this.size = spec && (spec.cls === 'light' || spec.floats) ? 0.42 : 1;
    this.n = this.max;
  }
  reset() {
    this.zones = [];
    this.at = 0;
    this.has = !!(this.spec && this.spec.crates);
    this.n = this.max = this.has ? this.spec.crates : 0;
    this.limited = false; // (challenges: no new crates)
    this.t = this.open = this.wait = this.smokeT = 0;
    this.want = false;
    this.aim = null;
    this.near = [];
    this.rest = 14; // (free flight: the next call comes in so many seconds)
    for (const s of this.pool) s.on = s.o.visible = false;
    for (const c of this.camps) (c.z = null), (c.o.visible = false);
    this.ring.visible = false;
  }
  get loadTime() {
    return this.size < 1 ? 7 : 9;
  }

  // ---------- the places ----------
  // list: from ZONES; need: how many crates each of them wants
  call(list, need) {
    this.zones = list.slice(0, 4).map((z) => ({ ...z, y: surfaceAt(z.x, z.z), need, got: 0, pos: new THREE.Vector3(z.x, surfaceAt(z.x, z.z) + 3, z.z), size: 44 }));
    this.at = 0;
    this.camps.forEach((c, i) => {
      const z = (c.z = this.zones[i] && !this.zones[i].sea ? this.zones[i] : null); // (no tents on the water)
      c.o.visible = !!z;
      if (!z) return;
      c.rings.geometry.dispose();
      c.rings.geometry = rings(z);
      c.rings.position.set(z.x, z.y, z.z);
      const a = i * 1.7 + z.x * 0.01, x = z.x + Math.sin(a) * 72, w = z.z + Math.cos(a) * 72;
      c.tents.position.set(x, surfaceAt(x, w) + 0.02, w);
      c.tents.rotation.y = Math.atan2(z.x - x, z.z - w);
      // (stands level with the ground under it)
      const e = 9, nx = (surfaceAt(x - e, w) - surfaceAt(x + e, w)) / (2 * e), nz = (surfaceAt(x, w - e) - surfaceAt(x, w + e)) / (2 * e);
      c.tents.quaternion.premultiply(q1.setFromUnitVectors(UP, v1.set(nx, 1, nz).normalize()));
    });
    return this;
  }
  get zone() {
    return this.zones[this.at] || null;
  }
  goal() {
    const z = this.zone;
    return z ? { x: z.x, y: z.y + 30, z: z.z, label: z.name } : null;
  }

  // ---------- letting go ----------  returns a reason when it can't
  fire(g) {
    const f = g.flight;
    if (!this.has || this.wait > 0) return '';
    if (f.onGround) return 'Take off first';
    if (this.n < 1) return (this.wait = 0.5), this.limited ? 'No crates left' : `The next crate is ready in ${Math.ceil(this.t)} s`;
    if (f.height < 40) return (this.wait = 0.6), 'Too low for the parachute. Climb a little';
    this.open = 6;
    this.want = true; // (it goes as soon as the ramp is down)
    return '';
  }
  release(g) {
    const f = g.flight, s = this.pool.filter((q) => !q.on)[0] || this.pool.filter((q) => q.down).sort((a, b) => b.t - a.t)[0];
    this.want = false;
    if (!s) return;
    if (this.n === this.max) this.t = this.loadTime;
    this.n--;
    this.wait = 0.7;
    this.exit(g, s.p);
    s.v.copy(f.vel).addScaledVector(f.forward(v2), this.size < 1 ? 0 : -SLIDE);
    s.v.y -= 1;
    this.launch(s, true, this.size, f.heading);
    s.zone = this.zone;
    this.sound.drop();
    const r = Math.round;
    g.net.sendEvent({ k: 'crate', a: [this.size < 1 ? 1 : 0, r(s.p.x), r(s.p.y), r(s.p.z), r(s.v.x), r(s.v.y), r(s.v.z)].join() });
    const m = g.mission;
    if (m && !m.over && m.dropped) m.dropped(g);
  }
  exit(g, out) {
    return out.copy(g.model.kit.spots.drop || v1.set(-1.1, -0.5, 0.4)).applyQuaternion(g.model.group.quaternion).add(g.flight.pos);
  }
  launch(s, mine, size, hdg) {
    Object.assign(s, { on: true, down: false, mine, size, t: 0, hdg, lean: 0, flat: 0, heard: false, wet: false });
    s.o.visible = true;
    s.o.scale.setScalar(size);
    this.pose(s);
  }
  // another player's crate: only to look at
  remote(e) {
    const n = String(e.a).split(',').map(Number), s = this.pool.find((q) => !q.on);
    if (!s || n.length !== 7 || n.some((x) => !Number.isFinite(x) || Math.abs(x) > 9e4)) return;
    s.p.set(n[1], n[2], n[3]);
    s.v.set(n[4], n[5], n[6]).clampLength(0, 400);
    s.zone = null;
    this.launch(s, false, n[0] ? 0.42 : 1, Math.atan2(s.v.x, -s.v.z));
  }
  // one step of the fall
  step(p, v, t, dt) {
    const o = smooth((t - OPEN) / 0.9);
    v.y -= G * (1 - o) * dt;
    if (o > 0) {
      const k = 1 - Math.exp(-dt * 1.9 * o);
      v.x += (WIND.x - v.x) * k;
      v.y += (-SINK - v.y) * k;
      v.z += (WIND.z - v.z) * k;
    }
    p.addScaledVector(v, dt);
  }

  // ---------- every frame ----------
  update(dt, g, playing) {
    const cam = g.camera.position, f = g.flight;
    this.silk.emissiveIntensity = 0;
    this.silk.emissive.copy(light.color).multiplyScalar(0.3 * Math.max(0, light.dir.y) * (1 - 0.8 * light.over)); // (the sun shines through the cloth)
    this.silk.emissiveIntensity = 1;
    for (const c of this.camps) if (c.z) (c.o.visible = Math.hypot(cam.x - c.z.x, cam.z - c.z.z) < 14000), (c.tents.visible = Math.hypot(cam.x - c.z.x, cam.z - c.z.z) < 5000);
    if (!dt) return;
    this.wait = Math.max(0, this.wait - dt);
    if (this.has && this.n < this.max && !this.limited) {
      if (f.onGround && f.speed < 20) this.t = Math.min(this.t, 0.5);
      if ((this.t -= dt) <= 0) this.n++, (this.t = this.loadTime);
    }
    const z = this.zone, d = z ? Math.hypot(z.x - f.pos.x, z.z - f.pos.z) : 1e9;
    // the ramp opens on the way in
    if (playing && this.has && this.size === 1 && !f.onGround && d < 2600 && f.height < 1100 && (this.n || !this.limited)) this.open = Math.max(this.open, 0.5);
    if (f.onGround) this.open = 0;
    this.open = Math.max(0, this.open - dt);
    if (this.want && (!playing || f.onGround)) this.want = false;
    if (this.want && (this.size < 1 || g.model.s.ramp > 0.85)) this.release(g);
    this.signal(dt, cam);
    // (that was the last crate for this place? Then it's about the next one now)
    this.near = playing && this.has && z && z === this.zone && !f.onGround && d < 2600 ? [z] : [];
    this.aiming(g);
    for (const s of this.pool) if (s.on) this.move(s, dt, g);
  }
  // coloured smoke and a flare: here we are
  signal(dt, cam) {
    if ((this.smokeT -= dt) > 0) return;
    this.smokeT = 0.13;
    this.zones.forEach((z) => {
      const d = Math.hypot(cam.x - z.x, cam.z - z.z);
      if (d > 9000 || z.sea) return;
      const r = Math.random, far = 1 + d / 5000;
      this.puffs.add(v1.set(z.x + 22, z.y + 0.6, z.z - 20), v2.set(WIND.x * 0.8 + r(), 4.5 + r() * 1.5, WIND.z * 0.8 + r()), { size: 0.7 * far, grow: 1.7 * far, life: 6 + r() * 2.5, color: [0.95, 0.3, 0.06], alpha: 0.55, up: 0.35, drag: 0.16, floor: z.y - 1 });
      this.puffs.add(v1.set(z.x + 22, z.y + 0.7, z.z - 20), v2.set(0, 0.4, 0), { size: (1 + 1.6 * light.night) * far, grow: 1, life: 0.2, color: [1, 0.25, 0.08], alpha: 0.35 + 0.45 * light.night, glow: true, floor: z.y - 1 });
    });
  }
  aiming(g) {
    this.aim = null;
    this.ring.visible = false;
    if (!this.near.length || g.flight.height < 40) return;
    const z = this.zone, f = g.flight, p = this.exit(g, (this.aimP ||= new THREE.Vector3())), v = v2.copy(f.vel).addScaledVector(f.forward(v1), this.size < 1 ? 0 : -SLIDE);
    v.y -= 1;
    // (the ramp needs a moment if it's still shut)
    let t = 0;
    for (; t < 90; ) {
      const n = t < 4 ? 0.05 : 0.2;
      this.step(p, v, t, n);
      t += n;
      if (p.y <= surfaceAt(p.x, p.z)) break;
    }
    const y = surfaceAt(p.x, p.z), d = Math.hypot(p.x - z.x, p.z - z.z);
    p.y = y;
    this.aim = { p, t, ok: d < 26 };
    this.ring.visible = d < 2500;
    this.ring.position.copy(p).y += 1.5;
    this.ring.scale.setScalar(22);
    this.ring.material.color.setRGB(...(this.aim.ok ? [0.5, 2, 2.4] : [2.2, 1.15, 0.35]));
  }
  move(s, dt, g) {
    s.t += dt;
    if (s.down) {
      // the parachute sinks down beside the crate
      s.flat = Math.min(1, s.flat + dt / 2.2);
      if (s.wet && !(s.zone && s.zone.sea)) s.p.y -= dt * 0.12;
      if (s.t > 100) s.on = s.o.visible = false;
      return this.pose(s);
    }
    this.step(s.p, s.v, s.t, dt);
    if (!s.heard && s.t > 0.7) (s.heard = true), this.sound.chute(s.p.distanceTo(g.camera.position));
    const y = surfaceAt(s.p.x, s.p.z), top = g.scenery.solids.hits(s.p, 1, 1);
    if (s.p.y > y && !top) return this.pose(s);
    if (!top) s.p.y = y;
    s.down = true;
    s.t = 0;
    s.wet = heightAt(s.p.x, s.p.z) <= 0;
    this.pose(s);
    for (let i = 0; i < 10; i++) this.puffs.add(v1.copy(s.p).setY(s.p.y + 0.5), v2.set(Math.sin(i * 0.63) * 5, 1.5 + Math.random() * (s.wet ? 5 : 1), Math.cos(i * 0.63) * 5), { size: 1.2 * s.size, grow: 2.2 * s.size, life: 1.5 + Math.random(), color: s.wet ? [0.86, 0.92, 0.95] : [0.5, 0.43, 0.32], alpha: 0.4, up: s.wet ? -6 : 0.2, drag: 1.4 });
    this.sound.thud(s.p.distanceTo(g.camera.position), s.wet);
    if (s.mine) this.landed(s, g);
  }
  pose(s) {
    const o = s.o, open = s.down ? 1 : smooth((s.t - OPEN) / 0.9);
    o.position.copy(s.p);
    // hanging under the parachute it swings, and leans back while it slows down
    const slow = s.down ? 0 : Math.max(0, Math.hypot(s.v.x - WIND.x, s.v.z - WIND.z)), lean = s.down ? 0 : Math.min(1.4, Math.atan2(slow, SINK)) * smooth((s.t - 0.3) / 0.35) + Math.sin(s.t * 1.7) * 0.09 * open;
    o.quaternion.setFromAxisAngle(UP, -s.hdg).multiply(q1.setFromAxisAngle(X, lean));
    const c = s.chute, w = 0.12 + 0.88 * open;
    c.visible = s.t > OPEN - 0.05 || s.down;
    if (!s.down) {
      c.quaternion.identity();
      c.scale.set(w, 0.5 + 0.5 * open, w);
      c.position.set(0, 1.7 + DOWN * c.scale.y, 0);
      return;
    }
    // falls over with the wind and lies flat
    const k = smooth(s.flat), a = Math.atan2(WIND.x, -WIND.z) + s.hdg * -1;
    c.quaternion.setFromAxisAngle(v1.set(Math.cos(a), 0, Math.sin(a)), -k * 1.45);
    c.scale.set(1 - 0.1 * k, 1, 1 - 0.1 * k);
    c.children[0].scale.set(1, 1, 1 - 0.0 * k);
    c.children[0].scale.y = 1;
    c.position.set(Math.sin(a) * (DOWN + 0.6) * Math.sin(k * 1.45), 1.7 + DOWN * Math.cos(k * 1.45), -Math.cos(a) * (DOWN + 0.6) * Math.sin(k * 1.45));
  }
  landed(s, g) {
    const m = g.mission, z = s.zone;
    if (!z) return;
    const d = Math.hypot(s.p.x - z.x, s.p.z - z.z), ok = d <= FAR && (!s.wet || z.sea);
    if (ok) save.drops = (save.drops || 0) + 1;
    if (d <= 8) save.bulls = (save.bulls || 0) + 1;
    store();
    if (ok) z.got++;
    const what = s.wet && !z.sea ? 'It fell into the water' : `${Math.round(d)} m from the middle`;
    if (m && !m.over && m.crate) return m.crate({ d, ok, zone: z, points: ok ? dropScore(d) : 0, word: s.wet && !z.sea ? 'Splash' : word(d), what }, g);
    if (m) return;
    if (!ok) return g.toast(s.wet ? 'Splash' : word(d), what);
    const pay = Math.round((320 * this.spec.pay * (0.3 + 0.7 * (dropScore(d) / 100))) / 10) * 10;
    earn(pay);
    if (z.got < z.need) return g.toast(word(d), `${what}   +${money(pay)}`, 'pay');
    const bonus = Math.round((1000 * this.spec.pay) / 50) * 50;
    earn(bonus);
    save.supplied = (save.supplied || 0) + 1;
    g.toast(`${z.name} has everything it needs`, `${what}   +${money(pay + bonus)}`, 'pay');
    if (z === this.zone) (this.zones = this.zones.filter((q) => q !== z)), (this.rest = 25);
  }
  // free flight with a plane that can do it: there's always somebody waiting
  patrol(dt, g) {
    if (!this.has || this.zone || g.flight.onGround || (this.rest -= dt) > 0) return;
    const p = g.flight.pos, d = (z) => Math.hypot(z.x - p.x, z.z - p.z), far = ZONES.filter((z) => z.id !== this.last && d(z) > 2500).sort((a, b) => d(a) - d(b)), z = far[Math.floor(Math.random() * 3)];
    this.last = z.id;
    this.call([z], this.size < 1 ? 2 : 3);
    g.toast('Supplies needed', `${z.name}: ${z.who}. Follow the orange mark`, 'find');
  }
}

// painted on the ground: a cross in the middle and two rings
function rings(z) {
  const pos = [], c = [], idx = [], O = new THREE.Color('#e05a14'), W = new THREE.Color('#e9e9e2'), put = (x, w, k) => (pos.push(x, surfaceAt(z.x + x, z.z + w) - z.y, w), c.push(k.r, k.g, k.b), pos.length / 3 - 1);
  for (const [r0, r1, k] of [[41, 46, O], [17, 20.5, W]]) {
    const at = pos.length / 3, A = 72;
    for (let i = 0; i <= A; i++) for (const r of [r0, r1]) put(Math.sin((i / A) * Math.PI * 2) * r, Math.cos((i / A) * Math.PI * 2) * r, k);
    for (let i = 0; i < A; i++) { const o = at + i * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  }
  for (const t of [0.6, 0.6 + Math.PI / 2]) {
    const at = pos.length / 3, s = Math.sin(t), q = Math.cos(t);
    for (let i = 0; i <= 8; i++) for (const w of [-1.9, 1.9]) put(s * (i * 2.75 - 11) + q * w, q * (i * 2.75 - 11) - s * w, O);
    for (let i = 0; i < 8; i++) { const o = at + i * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
