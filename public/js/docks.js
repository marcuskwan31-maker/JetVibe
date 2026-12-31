// Docks for planes on floats: a wooden pier with a floating platform, a boathouse, a windsock, and a lane of
// orange buoys to land in. (Where they are is in worlddata.js.) Everything is one mesh.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { DOCKS } from './worlddata.js';
import { heightAt } from './ground.js';
import { addSunShadow } from './materials.js';
import { part, box, pipe } from './weapons.js';

const WOODS = ['#7d6248', '#86694c', '#735840', '#8b7256'], POST = '#54402e', WHITE = '#e6e6df', RED = '#a8322a', DARK = '#23262a', ORANGE = '#f0691c', STEEL = '#8b9298', BLUE = '#2d5f86';
const between = (a, b, r, col) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = pipe(r, r, d.length(), 8);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  return part(g, col);
};
const roof = (w, h, d) => new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-w, 0), new THREE.Vector2(w, 0), new THREE.Vector2(0, h)]), { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);

// all the names on one picture, a row each
function signs() {
  const c = document.createElement('canvas'), g = ((c.width = 1024), (c.height = 128 * DOCKS.length), c.getContext('2d'));
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  DOCKS.forEach((d, i) => {
    g.fillStyle = '#17405f';
    g.fillRect(0, i * 128, 1024, 128);
    g.strokeStyle = '#f2efe4';
    g.lineWidth = 7;
    g.strokeRect(13, i * 128 + 13, 998, 102);
    g.fillStyle = '#f2efe4';
    g.font = '700 74px "Arial Narrow", Arial, sans-serif';
    g.fillText(d.name.toUpperCase(), 512, i * 128 + 68, 940);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// s: the scenery (its lamps and what can be hit)
export function buildDocks(s) {
  const all = [], plates = [], DECK = 1.35;
  DOCKS.forEach((d, n) => {
    // from here on: x to the right, y up, z back towards the land
    const G = [], add = (...l) => G.push(...l), L = d.len, h0 = Math.max(DECK, heightAt(d.x, d.z) + 0.25);
    let seed = n * 97 + 5;
    const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const deck = (u) => DECK + (h0 - DECK) * Math.max(0, Math.min(1, 1 - (u - 1) / 11));
    for (let u = -5; u < L - 1; u += 1.05) add(part(box(3.1 + R() * 0.12, 0.09, 0.98), WOODS[Math.floor(R() * 4)], 0, deck(u), -u, 0, u < 12 && u > 1 ? Math.atan2(DECK - h0, 11) : 0));
    for (const x of [-1.35, 1.35]) {
      add(between([x, h0 - 0.14, 5], [x, h0 - 0.14, -1], 0.1, POST), between([x, h0 - 0.14, -1], [x, DECK - 0.14, -12], 0.1, POST), between([x, DECK - 0.14, -12], [x, DECK - 0.14, -(L - 1)], 0.1, POST));
      for (let u = 4; u < L; u += 6.5) add(part(pipe(0.15, 0.17, 7.4, 9), POST, x * 1.12, deck(u) + 0.75 - 3.7, -u), part(pipe(0.16, 0.16, 0.08, 9), WHITE, x * 1.12, deck(u) + 0.78, -u));
    }
    // the platform goes up and down with the water, so a little bridge leads down to it
    const y = 0.86, z = -(L + 4.5);
    add(part(box(2.2, 0.09, 5.2), WOODS[1], 0, 1.15, -(L + 0.6), 0, -0.085));
    for (let i = 0; i < 17; i++) add(part(box(0.98, 0.1, 7.6 + R() * 0.1), WOODS[Math.floor(R() * 4)], -8.4 + i * 1.05, y, z));
    add(part(box(17.6, 0.34, 7.3), POST, 0, y - 0.24, z), part(box(16.6, 0.5, 6.4), DARK, 0, y - 0.55, z));
    for (let i = 0; i < 6; i++) for (const e of [1, -1]) add(part(new THREE.TorusGeometry(0.34, 0.13, 7, 14), DARK, -7.2 + i * 2.88, y - 0.12, z + e * 3.92));
    for (const x of [-8.7, 8.7]) for (const e of [2.2, -2.2]) add(part(new THREE.TorusGeometry(0.34, 0.13, 7, 14), DARK, x, y - 0.12, z + e, Math.PI / 2));
    for (const x of [-7.6, -2.6, 2.6, 7.6]) add(part(box(0.12, 0.16, 0.5), STEEL, x, y + 0.13, z - 3.4));
    // a fuel pump, barrels, mail bags, a lifebuoy on a post, and the windsock
    add(part(box(0.62, 1.35, 0.5), RED, -7.3, y + 0.72, z + 2.7), part(box(0.5, 0.36, 0.06), WHITE, -7.3, y + 1.1, z + 2.42), between([-6.95, y + 0.9, z + 2.6], [-6.6, y + 0.1, z + 2.4], 0.03, DARK));
    for (const [x, e, col] of [[-6, 2.9, BLUE], [-5.3, 2.8, BLUE], [-5.7, 2.2, ORANGE]]) add(part(pipe(0.3, 0.3, 0.88, 14), col, x, y + 0.49, z + e));
    for (const [x, e, k, col] of [[5.6, 2.7, 0.9, '#a58a5c'], [6.6, 2.9, 0.75, '#97794c'], [5.7, 2.75, 0.55, '#b5986a']]) add(part(box(k, k * 0.8, k), col, x, y + 0.05 + k * 0.4 + (k === 0.55 ? 0.72 : 0), z + e, R()));
    add(between([3.4, y, z + 3.3], [3.4, y + 1.5, z + 3.3], 0.05, WHITE), part(new THREE.TorusGeometry(0.3, 0.085, 8, 18), ORANGE, 3.4, y + 1.15, z + 3.2));
    add(between([8.2, y - 0.3, z + 3.2], [8.2, y + 4.6, z + 3.2], 0.06, WHITE));
    for (let i = 0; i < 4; i++) add(part(pipe(0.34 - i * 0.06, 0.4 - i * 0.06, 0.62, 12), i % 2 ? WHITE : ORANGE, 8.65 + i * 0.6, y + 4.35 - i * 0.05, z + 3.2, 0, 0, -Math.PI / 2 - 0.08));
    // a rowing boat beside the pier
    const boat = new THREE.SphereGeometry(1, 16, 8, 0, 6.2832, 1.5708, 1.5708).scale(0.72, 0.5, 2.1), bz = -L * 0.62;
    add(part(boat, n % 2 ? BLUE : WHITE, 3.1, 0.72, bz), part(box(1.3, 0.05, 0.3), WOODS[1], 3.1, 0.62, bz), part(box(1.1, 0.05, 0.3), WOODS[1], 3.1, 0.62, bz - 1), part(box(0.9, 0.02, 3), '#4a5a5c', 3.1, 0.42, bz));
    // the boathouse on the land
    const [hx, hz] = d.at(-13, 9.5), gy = heightAt(hx, hz), H = 3.1, X = 9.5, Z = 13;
    add(part(box(6, H + 3, 8.4), n % 3 === 0 ? RED : n % 3 === 1 ? '#5f7f8c' : '#8a6c4c', X, gy + H / 2 - 1.3, Z), part(roof(3.7, 2.1, 9.6), DARK, X, gy + H + 0.18, Z), part(roof(2.9, 1.66, 8.45), WHITE, X, gy + H + 0.2, Z));
    add(part(box(3.4, 2.5, 0.1), WHITE, X, gy + 1.3, Z - 4.22), part(box(0.1, 2.5, 0.14), DARK, X, gy + 1.3, Z - 4.26));
    for (const e of [-1, 2]) add(part(box(0.1, 0.9, 1.1), '#d9e6ea', X - 3.04, gy + 1.8, Z + e), part(box(0.12, 0.12, 1.3), WHITE, X - 3.06, gy + 1.3, Z + e));
    s.solids.add(hx, hz, (d.hdg * Math.PI) / 180, 6, 8.4, gy + H + 2);
    // the name, above the pier where you can read it from the sea
    const sy = h0 + 3.5;
    for (const x of [-2.6, 2.6]) add(between([x, h0 - 2.5, 2], [x, sy + 0.55, 2], 0.09, POST));
    const p = new THREE.PlaneGeometry(5.6, 0.7), uv = p.attributes.uv, D = DOCKS.length;
    for (let i = 0; i < 4; i++) uv.setY(i, 1 - (n + 1 - uv.getY(i)) / D);
    add(part(box(5.8, 0.86, 0.08), WHITE, 0, sy, 2));
    p.rotateY(Math.PI).translate(0, sy, 1.94);
    // the lane: pairs of buoys
    for (let i = 0; i < 8; i++) for (const x of [-34, 34]) {
      const b = -(L + 70 + i * 130);
      add(part(new THREE.SphereGeometry(0.85, 14, 10), ORANGE, x, 0.22, b), part(pipe(0.07, 0.07, 1.1, 6), WHITE, x, 1.45, b), part(new THREE.SphereGeometry(0.17, 8, 6), WHITE, x, 2.0, b));
    }
    const turn = new THREE.Matrix4().makeRotationY((-d.hdg * Math.PI) / 180).setPosition(d.x, 0, d.z);
    for (const g of G) g.applyMatrix4(turn);
    p.applyMatrix4(turn);
    all.push(...G);
    plates.push(p);
    // lights at night
    const lamp = (u, v, h, ...c) => {
      const [x, q] = d.at(u, v);
      s.lamps.push([x, h, q, ...c]);
    };
    for (let i = 0; i < 8; i++) for (const x of [-34, 34]) lamp(L + 70 + i * 130, x, 2.1, ...(i ? [1, 0.75, 0.35] : [0.2, 1, 0.45]), 1.5, 0);
    for (let u = 4; u < L; u += 13) lamp(u, 1.5, deck(u) + 0.95, 1, 0.8, 0.5, 0.8, 0);
    for (const v of [-8.4, 8.4]) lamp(L + 8, v, 1, 1, 0.8, 0.5, 1, 0);
    lamp(L + 1.5, 8.2, 5.2, 1, 0.1, 0.05, 1.6, 2);
    lamp(-8, X, gy + H + 0.3, 1, 0.8, 0.5, 1.3, 0);
  });
  const mat = addSunShadow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05, side: THREE.DoubleSide }), { key: '-target' });
  const m = new THREE.Mesh(mergeGeometries(all), mat), t = new THREE.Mesh(mergeGeometries(plates), addSunShadow(new THREE.MeshStandardMaterial({ map: signs(), roughness: 0.7 })));
  m.castShadow = m.receiveShadow = t.receiveShadow = true;
  s.group.add(m, t);
}
