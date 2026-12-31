// Lost weather balloons: 40 of them hang around the world, many in places worth a visit. Fly through
// one to bring its instruments home. Each can be caught once.
import * as THREE from 'three';
import { surfaceAt } from './ground.js';
import { light } from './atmosphere.js';
import { save, store, earn } from './save.js';
import { BRIDGE, CANYON } from './worlddata.js';

export const BALLOON_PAY = 600;
const mid = (i) => CANYON.pts[i].slice(0, 2).map((v) => v * 1000);
// [x, z, meters above the ground (or the sea)], or with true at the end: above the level of the sea
// (what's been caught is saved by its place in this list, so only add at the end)
export const BALLOONS = [
  [BRIDGE.x, BRIDGE.z, 34, true], [...mid(2), 38, true], [...mid(4), 34, true], [...mid(6), 40, true], [...mid(8), 36, true],
  [600, -12400, 40, true], [900, -10200, 36, true], [-900, -8400, 32, true], [-2400, -5200, 40], [-9000, -13400, 34, true],
  [-10000, -9200, 40, true], [-4000, -12600, 38, true], [22000, -16000, 55], [22300, -18900, 45], [-6000, -9300, 40],
  [-19600, -23600, 60], [-24000, -22800, 45], [-14350, 1750, 75], [11820, -1340, 65], [14600, 23800, 34],
  [16600, 22300, 22], [23000, 17900, 40], [25000, 20100, 18], [21200, 20600, 24], [20100, 900, 60],
  [-23500, 600, 60], [4500, -21900, 50], [5900, 12000, 45], [-1800, -3000, 20], [400, 4400, 18],
  [200, 12700, 22], [-21000, 19500, 40], [-18300, 21800, 45], [10500, 20500, 30], [-9500, 19500, 40],
  [-28500, 8500, 60], [27500, -5500, 50], [-1000, 1000, 1900], [-12500, -21500, 2500], [15500, 8500, 1500],
];

const v = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
export class Balloons {
  constructor(scene) {
    this.list = BALLOONS.map(([x, z, h, sea], id) => ({ id, home: new THREE.Vector3(x, (sea ? 0 : Math.max(0, surfaceAt(x, z))) + h, z), pos: new THREE.Vector3(x, 0, z) }));
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, emissive: 0xff8a3c, emissiveIntensity: 0 });
    this.mesh = new THREE.InstancedMesh(this.shape(), this.mat, this.list.length);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'weather balloons';
    scene.add(this.mesh);
    this.near = null;
    this.t = 0;
  }
  // the balloon, a small parachute, the string and the box with the instruments
  shape() {
    const prof = (pts, n) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n), parts = [];
    const skin = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI;
      skin.push([Math.sin(a) * 3.1 * (1 - 0.16 * Math.cos(a) ** 3 * (a < 1.57 ? 1 : 0)) + (i === 0 ? 0.12 : 0), -Math.cos(a) * 3.5]);
    }
    parts.push([prof(skin, 20), (y) => (y > 0.75 || y < -1.9 ? [0.86, 0.85, 0.82] : [0.86, 0.16, 0.02])]);
    parts.push([new THREE.CylinderGeometry(0.035, 0.035, 8, 5).translate(0, -7.5, 0), () => [0.08, 0.08, 0.09]]);
    parts.push([new THREE.ConeGeometry(0.85, 0.8, 10, 1, true).translate(0, -6.4, 0), () => [0.8, 0.1, 0.05]]);
    parts.push([new THREE.BoxGeometry(0.9, 0.8, 0.9).translate(0, -11.6, 0), () => [0.8, 0.8, 0.78]]);
    const P = [], N = [], C = [];
    for (const [geo, color] of parts) {
      const g = geo.toNonIndexed(), a = g.attributes;
      for (let i = 0; i < a.position.count; i += 3) {
        const c = color((a.position.getY(i) + a.position.getY(i + 1) + a.position.getY(i + 2)) / 3);
        for (let k = i; k < i + 3; k++) P.push(a.position.getX(k), a.position.getY(k), a.position.getZ(k)), N.push(a.normal.getX(k), a.normal.getY(k), a.normal.getZ(k)), C.push(...c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    return g;
  }
  get got() {
    return save.balloons || [];
  }
  left() {
    return this.list.filter((b) => !this.got.includes(b.id));
  }
  // free: in free flight or on a contract (not in the middle of a race)
  update(dt, g, free) {
    this.t += dt;
    const p = g.flight.pos, reach = g.model.kit.span * 0.5 + 5;
    let n = 0, near = null, nd = 1e9;
    this.mat.emissiveIntensity = light.night * 0.35;
    if (free) for (const b of this.left()) {
      const d = b.home.distanceTo(p);
      if (d > 14000 && g.camera.position.distanceTo(b.home) > 14000) continue;
      b.pos.copy(b.home);
      b.pos.x += Math.sin(this.t * 0.21 + b.id) * 2.5;
      b.pos.y += Math.sin(this.t * 0.37 + b.id * 2) * 2;
      this.mesh.setMatrixAt(n++, m4.compose(b.pos, q.setFromAxisAngle(Y, this.t * 0.15 + b.id), one));
      if (d < nd) (nd = d), (near = b);
      // (the way flown since the last picture, so a fast plane can't jump over it)
      if (dt && !g.crashed && d < 200 && this.way(b.pos, p, v.copy(g.flight.vel).multiplyScalar(-dt)) < reach) this.take(b, g);
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.near = near && nd < 3000 ? { pos: near.pos, d: nd } : null;
  }
  // how close the line from a (going b) comes to c
  way(c, a, b) {
    const t = Math.max(0, Math.min(1, ((c.x - a.x) * b.x + (c.y - a.y) * b.y + (c.z - a.z) * b.z) / Math.max(1e-6, b.lengthSq())));
    return Math.hypot(a.x + b.x * t - c.x, a.y + b.y * t - c.y, a.z + b.z * t - c.z);
  }
  take(b, g) {
    save.balloons = [...this.got, b.id];
    store();
    earn(BALLOON_PAY);
    g.sound.pop();
    for (let i = 0; i < 12; i++) g.puffs.add(b.pos, v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(7 + Math.random() * 9), { size: 0.5, grow: 2.2, life: 0.9, color: i % 2 ? [0.86, 0.3, 0.08] : [0.85, 0.85, 0.85], alpha: 0.5, drag: 2.5 });
    const n = this.got.length;
    g.toast('Weather balloon', n === this.list.length ? `That was the last one, all ${n} are back   +$${BALLOON_PAY}` : `${n} of ${this.list.length} brought back   +$${BALLOON_PAY}`, 'find');
  }
}
