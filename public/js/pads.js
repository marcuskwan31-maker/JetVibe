// Helipads: on the roof of a hospital, on an oil platform, beside a mountain hut, a lighthouse and on the
// glacier. (Where they are is in worlddata.js; here they get a height, and something to stand on.)
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { PADS } from './worlddata.js';
import { heightAt } from './ground.js';
import { addSunShadow } from './materials.js';
import { part, box, pipe } from './weapons.js';

const WHITE = '#e4e6e4', RED = '#b02a1e', YELLOW = '#d9a21e', GREY = '#7f868b', DARK = '#2a2e32', STEEL = '#59636b', WOOD = '#6f4c30';

// the painted top: a circle, a big H, and what's written on it
function top(pad) {
  const c = document.createElement('canvas'), n = 512, g = (c.width = c.height = n, c.getContext('2d')), r = n / 2;
  g.fillStyle = pad.kind === 'rig' ? '#2f5a45' : pad.kind === 'hospital' ? '#7a2f28' : '#4a4f53';
  g.fillRect(0, 0, n, n);
  for (let i = 0; i < 5000; i++) (g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},0.05)`), g.fillRect(Math.random() * n, Math.random() * n, 2 + Math.random() * 5, 2 + Math.random() * 5);
  g.strokeStyle = '#eceee9';
  g.lineWidth = 13;
  g.beginPath();
  g.arc(r, r, r * 0.9, 0, 7);
  g.stroke();
  g.strokeStyle = '#e2b32a';
  g.lineWidth = 11;
  g.beginPath();
  g.arc(r, r, r * 0.56, 0, 7);
  g.stroke();
  g.fillStyle = '#eceee9';
  g.font = `700 ${n * 0.42}px "Arial Narrow", Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('H', r, r * 1.03);
  g.font = `700 ${n * 0.062}px "Arial Narrow", Arial, sans-serif`;
  g.fillText(pad.sign, r, r * 1.72);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const beam = (a, b, r, col) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = pipe(r, r, d.length(), 8);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  return part(g, col);
};

// s: the scenery (its boxes, lamps and what can be hit)
export function buildPads(s) {
  const mat = addSunShadow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.1, side: THREE.DoubleSide }), { key: '-target' });
  for (const p of PADS) {
    let low = 1e9, high = -1e9;
    for (let a = 0; a < 6.3; a += 0.5) for (const q of [0, 0.6, 1]) { const y = heightAt(p.x + Math.sin(a) * p.r * q, p.z + Math.cos(a) * p.r * q); low = Math.min(low, y); high = Math.max(high, y); }
    p.y = p.kind === 'rig' ? 40 : p.kind === 'hospital' ? low + 31 : high + 1.4;
    const y = p.y, G = [], add = (...l) => G.push(...l), base = (low < 0 ? -30 : low) - y; // (heights from here on: from the pad's top)
    add(part(pipe(p.r, p.r, 0.7, 40), GREY, 0, -0.37, 0), part(new THREE.TorusGeometry(p.r + 0.1, 0.16, 6, 44), YELLOW, 0, -0.1, 0, 0, Math.PI / 2));
    // the net around the edge
    for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.2832; add(beam([Math.sin(a) * p.r, -0.4, Math.cos(a) * p.r], [Math.sin(a) * (p.r + 1.5), -0.1, Math.cos(a) * (p.r + 1.5)], 0.05, STEEL)); }
    add(part(new THREE.TorusGeometry(p.r + 1.5, 0.06, 6, 44), STEEL, 0, -0.1, 0, 0, Math.PI / 2));
    if (p.kind === 'hospital') {
      s.startBoxes();
      s.box(p.x, low - 2, p.z, 0.2, 46, 29.5, 30, 1, 0xe6e4dd);
      s.box(p.x + 40, low - 2, p.z + 8, 0.2, 40, 18, 26, 1, 0xd8dcdd);
      s.box(p.x - 6, low - 2, p.z + 34, 0.2, 26, 11, 18, 0, 0xc9ced3);
      s.endBoxes();
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832; add(beam([Math.sin(a) * p.r * 0.8, -0.6, Math.cos(a) * p.r * 0.8], [Math.sin(a) * p.r * 0.8, -4, Math.cos(a) * p.r * 0.8], 0.3, WHITE)); }
      // a red cross on the wall
      for (const [w, h] of [[7, 2.2], [2.2, 7]]) add(part(box(w, h, 0.4), RED, Math.sin(0.2) * 15.3, -12, Math.cos(0.2) * 15.3, 0.2));
    } else if (p.kind === 'rig') {
      // four legs, two decks full of machines, a crane, a drilling tower and a flame
      for (const x of [-26, 26]) for (const z of [8, 62]) {
        add(beam([x, -14, z], [x * 1.12, -72, z + (z > 30 ? 5 : -5)], 2.6, YELLOW));
        s.solids.add(p.x + x * 1.06, p.z + z, 0, 8, 8, y - 14);
      }
      for (const z of [8, 62]) add(beam([-27, -40, z], [27, -22, z], 0.9, YELLOW), beam([27, -40, z], [-27, -22, z], 0.9, YELLOW));
      add(part(box(66, 3, 70), STEEL, 0, -14, 35), part(box(60, 2, 62), GREY, 0, -5.4, 37), part(box(22, 9, 20), WHITE, -17, -9, 18), part(box(26, 8, 24), RED, 16, -9, 52), part(box(18, 12, 12), WHITE, -19, 1.6, 57), part(box(10, 5, 16), YELLOW, 21, -2, 26));
      for (const [x, z, h] of [[2, 30, 7], [7, 30, 7], [12, 36, 9]]) add(part(pipe(2.1, 2.1, h, 16), WHITE, x, -4.4 + h / 2, z));
      for (const [x, z] of [[-7, 40], [7, 40], [-7, 54], [7, 54]]) add(beam([x, -4.4, z], [x * 0.16, 52, 47 + (z - 47) * 0.16], 0.42, RED));
      for (let k = 0; k < 7; k++) { const u = k / 7, q = 7 * (1 - u * 0.84), yy = -4 + u * 56; for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) add(beam([a[0] * q, yy, 47 + a[1] * q], [b[0] * q, yy, 47 + b[1] * q], 0.22, WHITE)); }
      add(beam([24, -5, 64], [24, 12, 64], 1.3, YELLOW), beam([24, 11, 64], [58, 30, 78], 0.7, YELLOW), beam([24, 18, 64], [58, 30, 78], 0.16, DARK), beam([24, 12, 64], [24, 18, 64], 0.5, YELLOW));
      add(beam([-28, -6, 66], [-66, 22, 104], 0.8, STEEL));
      for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832; add(beam([Math.sin(a) * p.r * 0.8, -0.6, Math.cos(a) * p.r * 0.8], [Math.sin(a) * p.r * 0.45, -13, 9 + Math.cos(a) * 5], 0.4, YELLOW)); }
      s.solids.add(p.x, p.z + 38, 0, 64, 62, y - 3);
      s.solids.add(p.x, p.z + 47, 0, 9, 9, y + 50);
      s.solids.add(p.x - 19, p.z + 57, 0, 18, 12, y + 7.6);
      s.flame = { x: p.x - 66, y: y + 23, z: p.z + 104 };
      s.lamps.push([p.x, y + 53, p.z + 47, 1, 0.1, 0.05, 2.5, 2], [s.flame.x, s.flame.y + 2, s.flame.z, 1, 0.55, 0.15, 7, 0]);
      for (const [x, z] of [[-30, 10], [30, 10], [-30, 66], [30, 66], [0, 66], [0, 14]]) s.lamps.push([p.x + x, y - 3, p.z + z, 1, 0.85, 0.55, 2, 0]);
    } else {
      // on posts that reach the ground, and something beside it
      for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832; add(beam([Math.sin(a) * p.r * 0.86, -0.6, Math.cos(a) * p.r * 0.86], [Math.sin(a) * p.r * 0.86, base - 3, Math.cos(a) * p.r * 0.86], 0.28, p.kind === 'hut' ? WOOD : STEEL)); }
      if (p.kind === 'hut') {
        const hx = p.r + 11, gy = heightAt(p.x + hx, p.z) - y;
        const gable = (w, h, d) => new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-w, 0), new THREE.Vector2(w, 0), new THREE.Vector2(0, h)]), { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
        add(part(box(9, 9, 13), WOOD, hx, gy + 1.5, 0), part(gable(5.7, 4.6, 14.6), RED, hx, gy + 5.6, 0), part(gable(4.4, 3.7, 14.8), WOOD, hx, gy + 5.7, 0), part(box(0.2, 1.4, 1.6), YELLOW, hx - 4.6, gy + 4, -3), part(box(0.2, 1.4, 1.6), YELLOW, hx - 4.6, gy + 4, 1), part(box(0.2, 2.4, 1.2), DARK, hx - 4.6, gy + 3.2, 4), part(box(1.2, 4, 1.2), GREY, hx + 2, gy + 11, 3), beam([hx - 9, gy - 2, -9], [hx - 9, gy + 9, -9], 0.1, WHITE), part(box(0.05, 1.3, 2), RED, hx - 9, gy + 8.2, -8));
        s.solids.add(p.x + hx, p.z, 0, 11, 15, y + gy + 10);
      } else if (p.kind === 'ice') {
        for (const [x, z, a, k] of [[p.r + 9, -4, 0.3, RED], [p.r + 11, 7, -0.2, YELLOW], [p.r + 5, 15, 0.8, RED]]) { const gy = heightAt(p.x + x, p.z + z) - y; add(part(new THREE.SphereGeometry(3.4, 18, 10, 0, 6.2832, 0, 1.6), k, x, gy, z), part(box(1.6, 1.9, 0.6), DARK, x + Math.sin(a + 4) * 3.2, gy + 0.9, z + Math.cos(a + 4) * 3.2, a + 4)); }
      } else {
        const x = p.r + 8, gy = heightAt(p.x + x, p.z + 3) - y;
        add(part(box(8, 5, 11), WHITE, x, gy + 2, 3), part(box(9, 0.5, 12), RED, x, gy + 4.7, 3));
        s.solids.add(p.x + x, p.z + 3, 0, 9, 12, y + gy + 5);
      }
    }
    const m = new THREE.Mesh(mergeGeometries(G), mat), t = new THREE.Mesh(new THREE.CircleGeometry(p.r - 0.05, 44).rotateX(-Math.PI / 2), addSunShadow(new THREE.MeshStandardMaterial({ map: top(p), roughness: 0.85 })));
    m.position.set(p.x, y, p.z);
    t.position.set(p.x, y + 0.03, p.z);
    m.castShadow = m.receiveShadow = t.receiveShadow = true;
    s.group.add(m, t);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; s.lamps.push([p.x + Math.sin(a) * (p.r - 0.4), y + 0.25, p.z + Math.cos(a) * (p.r - 0.4), 0.25, 1, 0.5, 0.75, 0]); }
    s.lamps.push([p.x + p.r + 1.6, y + 1.5, p.z, 1, 0.1, 0.05, 1.8, 2]);
  }
}
