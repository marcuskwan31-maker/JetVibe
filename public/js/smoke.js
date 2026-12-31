// Airshow smoke: a coloured trail behind the plane (yours and the other players').
import * as THREE from 'three';
import { Puffs } from './effects.js';

// colors: one trail for each; rainbow: it changes along the way. (What other players see is the place
// in this list, so only add at the end.)
export const SMOKES = [
  { id: 'white', name: 'White', css: '#f1f4f6', price: 0, colors: [[0.85, 0.86, 0.88]] },
  { id: 'red', name: 'Red', css: '#d8322b', price: 0, colors: [[0.78, 0.035, 0.025]] },
  { id: 'blue', name: 'Blue', css: '#2f6fe0', price: 0, colors: [[0.03, 0.13, 0.82]] },
  { id: 'green', name: 'Green', css: '#2fa64f', price: 0, colors: [[0.025, 0.42, 0.07]] },
  { id: 'yellow', name: 'Yellow', css: '#f5c52e', price: 0, colors: [[0.92, 0.5, 0.02]] },
  { id: 'purple', name: 'Purple', css: '#8a4be0', price: 4000, colors: [[0.24, 0.04, 0.72]] },
  { id: 'team', name: 'Display team', css: 'linear-gradient(90deg, #d8322b 33%, #f1f4f6 33% 66%, #2f6fe0 66%)', price: 12000, colors: [[0.78, 0.035, 0.025], [0.85, 0.86, 0.88], [0.03, 0.13, 0.82]] },
  { id: 'rainbow', name: 'Rainbow', css: 'linear-gradient(90deg, #e0402f, #f5c52e, #2fa64f, #2f6fe0, #8a4be0)', price: 25000, colors: [[1, 1, 1]], rainbow: true },
];
export const smokeKind = (id) => Math.max(0, SMOKES.findIndex((s) => s.id === id));

const at = new THREE.Vector3(), p = new THREE.Vector3(), side = new THREE.Vector3(), drift = new THREE.Vector3(), c = new THREE.Color();
export class Smoke {
  constructor() {
    this.puffs = new Puffs(true);
    this.from = new Map(); // who is making smoke, and where they were
  }
  clear() {
    this.puffs.list.length = 0;
    this.from.clear();
  }
  // who: whose plane; kind: 0 is off, 1 the first one in the list
  trail(who, model, kind, dt, far = 0) {
    const S = SMOKES[kind - 1];
    if (!S || !model || !model.group.visible || far > 7000) return void this.from.delete(who);
    if (dt <= 0) return;
    const kit = model.kit, k = Math.max(0.75, Math.min(1.9, Math.max(kit.length, kit.span * 0.85) / 18)), g = model.group;
    at.set(0, 0, kit.length * 0.5 + 2.2 * k).applyQuaternion(g.quaternion).add(g.position);
    const o = this.from.get(who);
    if (!o || o.p.distanceTo(at) > 400) return void this.from.set(who, { p: at.clone(), left: 0, n: 0 });
    const d = at.distanceTo(o.p), v = d / dt, gap = Math.max(2.1 * k, v / 58), lanes = S.colors.length;
    side.set(1, 0, 0).applyQuaternion(g.quaternion);
    let s = gap - o.left;
    for (; s <= d; s += gap, o.n++) S.colors.forEach((color, i) => {
      p.copy(o.p).lerp(at, s / d).addScaledVector(side, (i - (lanes - 1) / 2) * kit.span * 0.3);
      drift.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.6);
      if (S.rainbow) c.setHSL((o.n * 0.011) % 1, 0.95, 0.42), (color = [c.r, c.g, c.b]);
      this.puffs.add(p, drift, { size: 0.8 * k + gap * 0.22, pop: 1.8 * k, grow: 1, life: lanes > 1 ? 7.5 : 16, color, alpha: 0.62, hold: true, up: 0, drag: 0.6, floor: p.y - 999 });
    });
    o.left = d - (s - gap);
    o.p.copy(at);
  }
}
