// Watching it again: the last half minute of every flight is kept on a tape, and played back with
// cameras like on television. And photo mode: everything stands still while you walk around the plane.
import * as THREE from 'three';
import { surfaceAt } from './ground.js';

const KEEP = 26, RATE = 1 / 30; // seconds on the tape, and between two pictures of it
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a) * t, smooth = (x) => ((x = clamp(x, 0, 1)), x * x * (3 - 2 * x));
const UP = new THREE.Vector3(0, 1, 0), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), e1 = new THREE.Euler();
const FIELDS = ['speed', 'throttle', 'pitch', 'roll', 'yaw', 'gear', 'flaps', 'onGround', 'aoa', 'hdg', 'gp', 'dead', 'braking', 'skim', 'bump', 'steer'];

export class Replay {
  constructor() {
    this.on = false;
    this.clear();
  }
  clear() {
    this.f = []; // the frames
    this.now = this.wait = 0;
    this.down = this.crash = null; // when it touched down, when it crashed
  }
  // ---------- recording ----------
  rec(dt, flight, quat, smoke, buddy) {
    this.now += dt;
    if ((this.wait -= dt) > 0) return;
    this.wait = RATE;
    const s = { t: this.now, p: flight.pos.clone(), q: quat.clone(), smoke, lift: !!(flight.hover && !flight.hover.out) };
    for (const k of FIELDS) s[k] = flight[k];
    if (buddy && buddy.model) (s.bp = buddy.pos.clone()), (s.bq = buddy.model.group.quaternion.clone());
    this.f.push(s);
    while (this.f.length && this.now - this.f[0].t > KEEP) this.f.shift();
  }
  touch() {
    this.down = this.now;
  }
  boom(water, size) {
    this.crash = { t: this.now, water, size, done: false };
  }
  get ready() {
    return this.f.length > 5 / RATE;
  }
  // ---------- playing ----------
  start(flight, size, len) {
    const f = this.f, first = f[0].t, last = f[f.length - 1].t;
    Object.assign(this, { on: true, t: first, first, end: last + (this.crash ? 2.6 : 0.3), size, len, shot: -1 });
    this.was = { hover: flight.hover, pos: flight.pos.clone(), quat: flight.quat.clone(), vel: flight.vel.clone(), wind: flight.wind.clone() };
    for (const k of FIELDS) this.was[k] = flight[k];
    if (this.crash) this.crash.done = false;
    // the shots: [until, kind]
    const S = (this.shots = []), down = this.down !== null && this.down > first + 1 ? this.down : null, kinds = ['pass', 'orbit', 'wing', 'pass', 'ahead', 'orbit'];
    const fill = (to) => {
      let t = S.length ? S[S.length - 1][0] : first;
      while (to - t > 0.4) {
        const n = to - t < 8 ? to - t : 5;
        S.push([(t += n), kinds[S.length % kinds.length]]);
      }
    };
    if (this.crash) fill(this.crash.t - 3.4), S.push([this.end, 'crash']);
    else if (down) fill(down - 2.6), S.push([Math.min(down + 3.4, this.end), 'runway']), fill(this.end);
    else fill(this.end);
  }
  stop(flight) {
    this.on = false;
    flight.hover = this.was.hover;
    for (const k of ['pos', 'quat', 'vel', 'wind']) flight[k].copy(this.was[k]);
    for (const k of FIELDS) flight[k] = this.was[k];
  }
  // slow motion for the best moments
  get speed() {
    const near = (t, w) => (t === null ? 0 : 1 - smooth((Math.abs(this.t - t) - w) / 0.5));
    return 1 - 0.68 * Math.max(near(this.crash ? this.crash.t : null, 0.7), near(this.down, 0.6));
  }
  at(t) {
    const f = this.f;
    let i = clamp(Math.floor((t - this.first) / RATE), 0, f.length - 2);
    while (i > 0 && f[i].t > t) i--;
    while (i < f.length - 2 && f[i + 1].t < t) i++;
    return [f[i], f[i + 1], clamp((t - f[i].t) / Math.max(1e-6, f[i + 1].t - f[i].t), 0, 1)];
  }
  place(t, out) {
    const [a, b, k] = this.at(t);
    return out.lerpVectors(a.p, b.p, k);
  }
  // moves on by dt and puts the plane where it was. Returns false at the end
  step(dt, flight, buddy) {
    this.t += dt;
    if (this.t >= this.end) return false;
    const [a, b, k] = this.at(this.t);
    flight.pos.lerpVectors(a.p, b.p, k);
    flight.quat.slerpQuaternions(a.q, b.q, k);
    for (const n of FIELDS) flight[n] = typeof a[n] === 'number' && typeof b[n] === 'number' ? mix(a[n], b[n], k) : a[n];
    flight.aoa = 0; // (it's in the picture already)
    flight.vel.subVectors(b.p, a.p).divideScalar(Math.max(1e-3, b.t - a.t));
    this.smoke = a.smoke;
    this.lift = a.lift;
    if (buddy && buddy.model && a.bp && b.bp) buddy.pos.lerpVectors(a.bp, b.bp, k), buddy.model.group.position.copy(buddy.pos), buddy.model.group.quaternion.slerpQuaternions(a.bq, b.bq, k);
    return true;
  }
  // has it just crashed on the tape?
  get bang() {
    const c = this.crash;
    if (!c || c.done || this.t < c.t) return null;
    c.done = true;
    return c;
  }
  // ---------- the cameras ----------  returns the field of view; cut: a new shot has begun
  shoot(camera, pos) {
    let i = this.shots.findIndex((s) => this.t < s[0]);
    if (i < 0) i = this.shots.length - 1;
    const [to, kind] = this.shots[i], from = i ? this.shots[i - 1][0] : this.first, L = Math.max(6, this.len), k = this.size;
    this.cut = i !== this.shot;
    if (this.cut) {
      this.shot = i;
      this.side = i % 2 ? 1 : -1;
      // a fixed camera beside the way it takes
      const mid = kind === 'runway' ? this.down + 0.9 : kind === 'crash' ? this.crash.t : from + (to - from) * 0.55, a = this.place(mid - 0.3, v1).clone(), b = this.place(Math.min(mid + 0.3, this.f[this.f.length - 1].t), v2), dir = b.sub(a).setY(0);
      if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
      dir.normalize();
      const out = v3.crossVectors(dir, UP).multiplyScalar(this.side), far = kind === 'runway' ? 20 + L * 0.75 : kind === 'crash' ? 45 + L * 1.6 : 16 + L * 1.1;
      this.cam = a.clone().addScaledVector(out, far).addScaledVector(dir, kind === 'crash' ? 20 : 0);
      this.cam.y = kind === 'runway' ? 0 : kind === 'crash' ? a.y + 18 : a.y - L * 0.15 + (i % 3) * L * 0.2;
      this.cam.y = Math.max(this.cam.y, surfaceAt(this.cam.x, this.cam.z) + (kind === 'runway' ? 1.6 : 4));
    }
    const p = camera.position, u = (this.t - from) / Math.max(0.1, to - from);
    camera.up.copy(UP);
    if (kind === 'pass' || kind === 'runway' || kind === 'crash') {
      p.copy(this.cam);
      camera.lookAt(kind === 'crash' && this.t > this.crash.t ? v1.copy(pos).setY(pos.y + 4) : pos);
      const d = p.distanceTo(pos);
      return clamp((Math.atan((L * (kind === 'crash' ? 3 : 1.5)) / Math.max(8, d)) * 360) / Math.PI, 7, 62);
    }
    // cameras that fly along: seen from the plane's own heading, but level
    const h = this.heading(pos), at = (right, up, back) => p.set(right, up, back).applyEuler(e1.set(0, -h, 0)).add(pos);
    if (kind === 'orbit') {
      const a = this.side * (0.7 + u * 1.5), r = L * 1.35 + 5;
      at(Math.sin(a) * r, L * (0.12 + 0.16 * u) + 1, Math.cos(a) * r);
    } else if (kind === 'ahead') at(this.side * L * (0.55 - u * 0.25), L * 0.1 + 1, -L * (1.25 - u * 0.2) - 4);
    else at(this.side * (L * 0.8 + 3), L * 0.16 + 1, L * (0.75 - u * 1.1));
    p.y = Math.max(p.y, surfaceAt(p.x, p.z) + 1.5);
    camera.lookAt(pos);
    return kind === 'orbit' ? 48 : 52;
  }
  // (smooth, so the picture doesn't shake with every little move)
  heading() {
    const a = this.place(Math.max(this.first, this.t - 0.5), v1).clone(), b = this.place(Math.min(this.f[this.f.length - 1].t, this.t + 0.5), v2);
    if (Math.hypot(b.x - a.x, b.z - a.z) > 0.5) this.h = Math.atan2(b.x - a.x, -(b.z - a.z));
    return this.h || 0;
  }
}

// ---------- photo mode ----------
export class PhotoMode {
  start(heading, view = 0.75) {
    Object.assign(this, { a: heading + view, up: 0.18, zoom: 1, fov: 45, x: 0, y: 0, tilt: 0 });
  }
  drag(dx, dy, pan) {
    const k = 3.2 / Math.min(innerWidth, innerHeight);
    if (pan) (this.x = clamp(this.x - dx * k * 0.5, -1.5, 1.5)), (this.y = clamp(this.y + dy * k * 0.5, -1.2, 1.2));
    else (this.a += dx * k), (this.up = clamp(this.up + dy * k * 0.7, -1.35, 1.45));
  }
  scroll(d) {
    this.zoom = clamp(this.zoom * Math.exp(d * 0.0009), 0.28, 6);
  }
  shoot(camera, pos, L) {
    const d = L * 1.5 * this.zoom * (45 / this.fov) ** 0.8 + 2, c = Math.cos(this.up), p = camera.position;
    p.set(pos.x + Math.sin(this.a) * d * c, pos.y + Math.sin(this.up) * d, pos.z - Math.cos(this.a) * d * c);
    p.y = Math.max(p.y, surfaceAt(p.x, p.z) + 1);
    camera.up.copy(UP);
    camera.lookAt(pos);
    // moved sideways, so the plane doesn't have to be in the middle
    camera.translateX(this.x * d * 0.6);
    camera.translateY(this.y * d * 0.6);
    p.y = Math.max(p.y, surfaceAt(p.x, p.z) + 1);
    camera.rotateZ(this.tilt);
    return this.fov;
  }
}
