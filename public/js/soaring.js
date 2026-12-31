// Flying without an engine: warm air rises under the separate clouds (clouds.js) and where the wind blows
// against a hill. Big birds circle in it, so you can see where. Also the winch that pulls a glider up.
import * as THREE from 'three';
import { PUFFS, WIND } from './clouds.js';
import { surfaceAt } from './ground.js';
import { light } from './atmosphere.js';
import { addSunShadow } from './materials.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), R = Math.random;
const wind = Math.hypot(WIND.x, WIND.z), wx = WIND.x / wind, wz = WIND.z / wind;
const STEEP = 0.14, FLOCK = 9; // (how much higher the ground has to get per meter to matter; birds)

// x, z: the middle; top: where the cloud begins; r: how wide; w: how fast the air goes up in the middle (m/s)
export const THERMALS = PUFFS.map((p) => ({ x: p.x, z: p.z, top: p.y - 0.24 * p.size, r: Math.max(420, p.size * 0.85), w: 5.8 + p.size / 380 }));

// how fast the air goes up here, m/s; agl: height above the ground
export function risingAir(x, y, z, agl) {
  let up = 0;
  for (const t of THERMALS) {
    const dx = x - t.x, dz = z - t.z, d = Math.abs(dx) < t.r * 1.6 && Math.abs(dz) < t.r * 1.6 ? Math.hypot(dx, dz) / t.r : 9;
    if (d > 1.6) continue;
    const h = clamp((t.top - y) / 130, 0, 1) * clamp(agl / 80, 0, 1) * (light.night ? 0.6 : 1);
    up += h * (d < 1 ? t.w * (1 - d ** 3) : -0.8 * Math.sin(((d - 1) / 0.6) * Math.PI)); // (what goes up in the middle comes down around it)
  }
  if (agl < 480) {
    // the wind has to go over the hill
    const rise = (surfaceAt(x + wx * 150, z + wz * 150) - surfaceAt(x - wx * 150, z - wz * 150)) / 300;
    if (Math.abs(rise) > STEEP) up += wind * (rise > 0 ? 0.95 : 0.4) * clamp(rise, -0.6, 0.75) * clamp(1.15 - agl / 420, 0, 1) * clamp(agl / 25, 0, 1);
  }
  return up;
}

const m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new THREE.Vector3(), s1 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
export class Soaring {
  constructor(scene) {
    this.t = this.wait = 0;
    this.near = null;
    // the birds: wide dark wings with spread feathers at the tips
    const g = new THREE.BufferGeometry(), P = [], put = (...p) => P.push(...p);
    for (const s of [1, -1]) {
      put(0, 0, -0.3, s * 0.75, 0.13, -0.24, 0, 0, 0.26, 0, 0, 0.26, s * 0.75, 0.13, -0.24, s * 0.75, 0.13, 0.2);
      for (let i = 0; i < 4; i++) put(s * 0.74, 0.13, -0.24 + i * 0.11, s * (1.34 - i * 0.05), 0.25 - i * 0.012, -0.2 + i * 0.15, s * 0.74, 0.13, -0.13 + i * 0.11);
      put(0, 0.01, 0.2, s * 0.22, 0.01, 0.66, 0, 0.01, 0.6);
    }
    put(-0.08, 0.03, -0.3, 0.08, 0.03, -0.3, 0, 0.03, -0.58);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.computeVertexNormals();
    this.birds = new THREE.InstancedMesh(g, addSunShadow(new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 0.95, side: THREE.DoubleSide })), FLOCK);
    this.birds.frustumCulled = false;
    this.birds.visible = false;
    this.flock = Array.from({ length: FLOCK }, (_, i) => ({ a: R() * 6.28, r: 45 + R() * 75, h: (i / FLOCK - 0.45) * 130, w: 0.16 + R() * 0.07, f: R() * 9, y: 0 }));
    // the rope of the winch
    this.rope = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)), new THREE.LineBasicMaterial({ color: 0x23272b }));
    this.rope.frustumCulled = false;
    this.rope.visible = false;
    scene.add(this.birds, this.rope);
  }
  // the best place to go up from here
  find(f) {
    let best = null, bd = 9000;
    for (const t of THERMALS) {
      t.g ??= surfaceAt(t.x, t.z);
      const room = t.top - Math.max(f.pos.y, t.g + 150);
      if (room < 60) continue; // (you're nearly as high as it goes)
      const d = Math.hypot(t.x - f.pos.x, t.z - f.pos.z) + (room < 260 ? 1500 : 0) - (t === this.near ? 700 : 0);
      if (d < bd) (bd = d), (best = t);
    }
    return best;
  }
  goal(f) {
    const t = this.near;
    if (!t) return null;
    return { x: t.x, y: clamp(f.pos.y, t.g + 200, t.top - 40), z: t.z, label: Math.hypot(t.x - f.pos.x, t.z - f.pos.z) < t.r ? 'Circle here' : 'Rising air' };
  }
  lines(f) {
    const t = this.near, up = Math.round(f.fpm / 10) * 10, d = t ? Math.hypot(t.x - f.pos.x, t.z - f.pos.z) : 0;
    return [[up >= 0 ? 'Climbing' : 'Sinking', `${Math.abs(up).toLocaleString('en-US')} ft/min`, up > 40 ? 'ahead' : up < -500 ? 'warn' : ''], ...(t ? [['Rising air', d < t.r ? 'right here' : d > 950 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m', d < t.r ? 'ahead' : '']] : [])];
  }
  // on: you're flying a glider
  update(dt, f, on, hook) {
    this.t += dt;
    const tow = on && f.tow;
    this.rope.visible = !!tow;
    if (tow) {
      const p = this.rope.geometry.attributes.position;
      p.setXYZ(0, hook.x, hook.y, hook.z);
      p.setXYZ(1, tow.x, tow.y, tow.z);
      p.needsUpdate = true;
    }
    if (!on) return void ((this.birds.visible = false), (this.near = null));
    if ((this.wait -= dt) < 0) (this.wait = 0.5), (this.near = this.find(f));
    // (the birds are in the nearest one, also when it's no use to you any more)
    let t = this.near, bd = t ? Math.hypot(t.x - f.pos.x, t.z - f.pos.z) : 1e9;
    if (bd > 5000 || light.night) return void (this.birds.visible = false);
    this.birds.visible = true;
    this.flock.forEach((b, i) => {
      b.a += b.w * dt;
      const want = clamp(f.pos.y + b.h, t.g + 60, t.top - 20);
      b.y = b.at === t ? b.y + clamp(want - b.y, -4 * dt, 4 * dt) : want;
      b.at = t;
      const flap = (this.t * 0.13 + b.f) % 1 < 0.12 ? Math.sin(this.t * 13) * 0.8 : 0.15;
      v1.set(t.x + Math.cos(b.a) * b.r, b.y + Math.sin(this.t * 0.4 + b.f) * 3, t.z + Math.sin(b.a) * b.r);
      const near = v1.distanceTo(f.pos);
      if (near < 26) v1.y += 26 - near; // (they make room)
      this.birds.setMatrixAt(i, m4.compose(v1, q1.setFromAxisAngle(UP, -b.a + Math.PI).multiply(q2.setFromAxisAngle(Z, -0.42)), s1.set(1.25, 1.25 * (1 + flap), 1.25)));
    });
    this.birds.instanceMatrix.needsUpdate = true;
  }
}
