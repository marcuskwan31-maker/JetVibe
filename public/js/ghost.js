// The ghost: a see-through copy of your plane that flies your best run of a ring race again.
// Every race is recorded; the fastest run with each plane is kept in this browser.
import * as THREE from 'three';
import { PlaneModel } from './planes.js';
import { exposure } from './film.js';
import { GHOSTS } from './save.js';

const HZ = 5, KEEP = 24, LONGEST = 900 * HZ; // (places a second; how many runs are kept; the longest run)
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---------- keeping the runs ----------  { race and plane: { t, s: times at the gates, d: the flight, at } }
function all() {
  try {
    return JSON.parse(localStorage.getItem(GHOSTS) || '{}') || {};
  } catch (e) {
    return {};
  }
}
// for every moment: x, y, z in meters, then which way it points, as text
function pack(run) {
  const n = run.length / 7, buf = new ArrayBuffer(n * 20), P = new Float32Array(buf, 0, n * 3), Q = new Int16Array(buf, n * 12, n * 4);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) P[i * 3 + k] = run[i * 7 + k];
    for (let k = 0; k < 4; k++) Q[i * 4 + k] = Math.round(run[i * 7 + 3 + k] * 32767);
  }
  let s = '';
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s);
}
function unpack(text) {
  const b = Uint8Array.from(atob(text), (c) => c.charCodeAt(0)), n = Math.floor(b.length / 20);
  return { n, P: new Float32Array(b.buffer, 0, n * 3), Q: new Int16Array(b.buffer, n * 12, n * 4) };
}

// ---------- how it looks ----------  like blue glass, brighter at the edges
const mat = new THREE.ShaderMaterial({
  transparent: true,
  uniforms: { uA: { value: 0 }, uE: exposure },
  vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN = normalMatrix * normal; vec4 p = modelViewMatrix * vec4( position, 1.0 ); vV = - p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: /* glsl */ `
    varying vec3 vN; varying vec3 vV; uniform float uA, uE;
    void main() {
      if ( uA < 0.01 ) discard;
      float rim = 1.0 - abs( dot( normalize( vN + 1e-5 ), normalize( vV ) ) );
      gl_FragColor = vec4( mix( vec3( 0.0, 0.13, 0.42 ), vec3( 0.1, 0.62, 1.0 ), rim * rim ) / max( uE, 0.05 ), uA * ( 0.66 + 0.26 * rim ) );
    }`,
});

const a = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
export class Ghost {
  constructor(scene) {
    this.scene = scene;
    this.pos = new THREE.Vector3();
    this.clear();
  }
  clear() {
    if (this.model) this.model.dispose();
    this.model = this.best = this.key = null;
    this.run = [];
    this.near = 1e9;
    this.shown = false;
  }
  // a race begins: look up the best run with this plane; kit: the plane's model
  start(race, kit, show) {
    this.clear();
    this.key = `${race.def.id}-${kit.id}`;
    const r = all()[this.key];
    if (!r || !show) return;
    try {
      this.best = { t: r.t, s: r.s, ...unpack(r.d) };
    } catch (e) {
      return void (this.best = null);
    }
    race.ghost = this.best;
    this.model = new PlaneModel(kit, null, { simple: true });
    this.model.update(0, { gear: kit.spec.fixedGear ? 1 : 0, flaps: 0, throttle: 0.7, speed: kit.spec.fast * 0.8 });
    this.model.group.traverse((o) => {
      if (o.isSprite) o.visible = false;
      if (o.isMesh) (o.material = mat), (o.castShadow = o.receiveShadow = false);
    });
    for (const k in this.model.lamps) this.model.lamps[k].scale.setScalar(0);
    mat.uniforms.uA.value = 0;
    this.scene.add(this.model.group);
    this.place(0);
  }
  // where it was after so many seconds
  place(t) {
    const { n, P, Q } = this.best, f = clamp(t * HZ, 0, n - 1), i = Math.min(n - 2, Math.floor(f)), k = f - i, g = this.model.group;
    const at = (j, c) => P[clamp(j, 0, n - 1) * 3 + c];
    for (let c = 0; c < 3; c++) {
      // a smooth curve through the recorded places
      const p0 = at(i - 1, c), p1 = at(i, c), p2 = at(i + 1, c), p3 = at(i + 2, c);
      a.setComponent(c, p1 + 0.5 * k * (p2 - p0 + k * (2 * p0 - 5 * p1 + 4 * p2 - p3 + k * (3 * (p1 - p2) + p3 - p0))));
    }
    q1.fromArray(Q, i * 4).normalize();
    q2.fromArray(Q, i * 4 + 4).normalize();
    g.position.copy(a);
    g.quaternion.copy(q1.slerp(q2, k));
    this.pos.copy(a);
  }
  // race: the running race, or null
  update(dt, race, flight, quat) {
    if (!this.key) return;
    if (!race || !race.running) return;
    const t = race.t - race.missed * 4; // (the seconds really flown)
    if (dt) while (this.run.length / 7 <= t * HZ && this.run.length / 7 < LONGEST) {
      a.copy(flight.pos).addScaledVector(flight.vel, this.run.length / 7 / HZ - t);
      this.run.push(a.x, a.y, a.z, quat.x, quat.y, quat.z, quat.w);
    }
    if (!this.model) return;
    this.place(t);
    this.near = this.pos.distanceTo(flight.pos);
    // it fades away when it's right where you are, so it's never in the way
    const L = this.model.kit.length;
    mat.uniforms.uA.value = clamp((this.near - L * 0.9) / (L * 2.2), 0, 1) * (t * HZ >= this.best.n - 1 ? 0 : 1);
    this.shown = mat.uniforms.uA.value > 0.3;
    this.model.s.spin += dt * 20;
    for (const n in this.model.parts) if (n.startsWith('prop_')) this.model.parts[n].o.rotation.z = this.model.s.spin * 3;
  }
  // over the line: keep this run if it's the fastest one there is
  done(race) {
    const list = all(), old = list[this.key];
    if (!this.key || this.run.length < 14 || (old && old.t <= race.t)) return;
    list[this.key] = { t: race.t, s: race.splits.map((x) => +x.toFixed(2)), d: pack(this.run), at: Date.now() };
    const keys = Object.keys(list).sort((p, q) => list[q].at - list[p].at);
    for (const k of keys.slice(KEEP)) delete list[k];
    try {
      localStorage.setItem(GHOSTS, JSON.stringify(list));
    } catch (e) {}
  }
}
