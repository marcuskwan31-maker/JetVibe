// The endless low-poly world: terrain chunks with forests and little villages, water,
// sky and clouds. Units are meters; the water is at y = 0.
import * as THREE from 'three';
import { makeNoise, rng } from './noise.js';

export const CHUNK = 1200; // meters per terrain chunk
const SEG = 40; // squares per chunk side (30 m each)

const nForest = makeNoise(2024);
const nTint = makeNoise(555);

// ---------- the terrain heightmap ----------
// Made once by tools/make-terrain.js (ridged noise, gullies, hydraulic erosion, slope limit)
// and loaded from a file. It repeats every MAP_N * MAP_CELL meters, so the world never ends.
const MAP_CELL = 30; // meters per heightmap cell (= the terrain mesh spacing)
let MAP_N = 0;
let MAP = null; // Float32Array of heights in meters, row by row (rows go along z)
export async function loadHeightmap(url = 'terrain/heightmap.bin') {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Couldn't load the terrain (${res.status})`);
  const buf = await res.arrayBuffer();
  const view = new DataView(buf);
  if (String.fromCharCode(...new Uint8Array(buf, 0, 4)) !== 'JVH1') throw new Error('Not a JetVibe heightmap');
  const n = view.getUint32(4, true);
  const lo = view.getFloat32(8, true), hi = view.getFloat32(12, true);
  const raw = new Uint16Array(buf.slice(16, 16 + n * n * 2));
  const map = new Float32Array(n * n);
  const k = (hi - lo) / 65535;
  for (let i = 0; i < map.length; i++) map[i] = lo + raw[i] * k;
  MAP = map;
  MAP_N = n;
}

// how high the ground is at (x, z); below 0 is under the water
export function heightAt(x, z) {
  const gx = x / MAP_CELL, gz = z / MAP_CELL;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const m = MAP_N - 1; // MAP_N is a power of two, so & wraps around (also for negative numbers)
  const x0 = ix & m, x1 = (ix + 1) & m, r0 = (iz & m) * MAP_N, r1 = ((iz + 1) & m) * MAP_N;
  const a = MAP[r0 + x0], b = MAP[r0 + x1], c = MAP[r1 + x0], d = MAP[r1 + x1];
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

// the ground or the water, whichever is higher
export const surfaceAt = (x, z) => Math.max(0, heightAt(x, z));

const C = (hex) => new THREE.Color(hex);
const SAND = C(0xe9d9a1), GRASS1 = C(0x5cbf4a), GRASS2 = C(0x2f9a3e), ROCK = C(0x8c918d), ROCK2 = C(0x6f7572), SNOW = C(0xf4f8fc);
const tmpC = new THREE.Color();

function groundColor(h, steep, x, z) {
  const tint = nTint(x * 0.004, z * 0.004);
  const snowLine = 720 + tint * 90;
  if (h > snowLine && steep < 0.85) return tmpC.copy(SNOW);
  if (h < 5) return tmpC.copy(SAND);
  if (steep > 0.55 || h > snowLine - 220) return tmpC.copy(ROCK).lerp(ROCK2, tint * 0.5 + 0.5);
  return tmpC.copy(GRASS1).lerp(GRASS2, Math.min(1, Math.max(0, tint * 0.6 + 0.5 + h / 900)));
}

// shared looks
const terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const trunkGeo = new THREE.CylinderGeometry(0.6, 0.9, 4, 5).translate(0, 2, 0);
const leafGeo = (() => {
  // two stacked cones = a pine tree
  const a = new THREE.ConeGeometry(4.2, 9, 6).translate(0, 7.5, 0);
  const b = new THREE.ConeGeometry(3.2, 7, 6).translate(0, 12, 0);
  return mergeSimple([a, b]);
})();
const trunkMat = new THREE.MeshLambertMaterial({ color: 0x7a4a2a, flatShading: true });
const leafMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }); // each tree has its own green
const houseGeo = new THREE.BoxGeometry(10, 7, 12).translate(0, 3.5, 0);
const roofGeo = new THREE.ConeGeometry(9, 6, 4).rotateY(Math.PI / 4).scale(1, 1, 1.25).translate(0, 10, 0);
const houseMat = new THREE.MeshLambertMaterial({ flatShading: true });
const roofMat = new THREE.MeshLambertMaterial({ flatShading: true });
const HOUSE_COLORS = [0xffffff, 0xf3e6c8, 0xffd9a0, 0xd8ecff].map(C);
const ROOF_COLORS = [0xd8433b, 0x3b6fd8, 0xe0a52a, 0x2f8f6a, 0xd8433b].map(C);

// join simple non-indexed geometries into one
function mergeSimple(list) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const count = parts.reduce((n, g) => n + g.attributes.position.count, 0);
  const pos = new Float32Array(count * 3);
  let o = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, o);
    o += g.attributes.position.array.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const v = new THREE.Vector3();
const sc = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);

function buildChunk(cx, cz, detail) {
  const group = new THREE.Group();
  const ox = cx * CHUNK, oz = cz * CHUNK;

  // ---- ground ----
  const plane = new THREE.PlaneGeometry(CHUNK, CHUNK, SEG, SEG).rotateX(-Math.PI / 2);
  const p0 = plane.attributes.position;
  for (let i = 0; i < p0.count; i++) p0.setY(i, heightAt(p0.getX(i) + ox, p0.getZ(i) + oz));
  const geo = plane.toNonIndexed();
  plane.dispose();
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    n.subVectors(c, b).cross(a.clone().sub(b)).normalize();
    const h = (a.y + b.y + c.y) / 3;
    const col = groundColor(h, 1 - Math.abs(n.y), (a.x + b.x + c.x) / 3 + ox, (a.z + b.z + c.z) / 3 + oz);
    for (let k = 0; k < 3; k++) col.toArray(colors, (i + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, terrainMat);
  ground.receiveShadow = true;
  group.add(ground);

  const r = rng(cx * 73856093 ^ cz * 19349663);
  const slopeAt = (x, z) => Math.abs(heightAt(x + 6, z) - heightAt(x - 6, z)) + Math.abs(heightAt(x, z + 6) - heightAt(x, z - 6));

  // ---- trees ----
  const tries = Math.round(320 * detail.trees);
  const trees = [];
  for (let i = 0; i < tries; i++) {
    const x = (r() - 0.5) * CHUNK, z = (r() - 0.5) * CHUNK;
    const wx = x + ox, wz = z + oz;
    if (nForest(wx * 0.0018, wz * 0.0018) < -0.15) continue; // meadows between the forests
    const h = heightAt(wx, wz);
    if (h < 6 || h > 520 || slopeAt(wx, wz) > 9) continue;
    trees.push([x, h - 0.5, z, 0.7 + r() * 0.8, r() * Math.PI]);
  }
  if (trees.length) {
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, trees.length);
    trees.forEach(([x, y, z, s, rot], i) => {
      m4.compose(v.set(x, y, z), q.setFromAxisAngle(Y, rot), sc.set(s, s * (0.9 + (i % 5) * 0.06), s));
      trunks.setMatrixAt(i, m4);
      leaves.setMatrixAt(i, m4);
      leaves.setColorAt(i, tmpC.setHSL(0.33 + ((i * 37) % 10) * 0.006, 0.55, 0.28 + ((i * 13) % 7) * 0.015));
    });
    group.add(trunks, leaves);
  }

  // ---- a village by the water, sometimes ----
  const houses = [];
  for (let attempt = 0; attempt < 6 && !houses.length; attempt++) {
    const x = (r() - 0.5) * CHUNK * 0.8, z = (r() - 0.5) * CHUNK * 0.8;
    const h = heightAt(x + ox, z + oz);
    if (h < 4 || h > 40 || slopeAt(x + ox, z + oz) > 3) continue;
    const count = 5 + Math.floor(r() * 9);
    for (let k = 0; k < count; k++) {
      const hx = x + (r() - 0.5) * 140, hz = z + (r() - 0.5) * 140;
      const hh = heightAt(hx + ox, hz + oz);
      if (hh < 3 || slopeAt(hx + ox, hz + oz) > 4) continue;
      houses.push([hx, hh - 0.3, hz, r() * Math.PI, 0.8 + r() * 0.5]);
    }
  }
  if (houses.length) {
    const bodies = new THREE.InstancedMesh(houseGeo, houseMat, houses.length);
    const roofs = new THREE.InstancedMesh(roofGeo, roofMat, houses.length);
    houses.forEach(([x, y, z, rot, s], i) => {
      m4.compose(v.set(x, y, z), q.setFromAxisAngle(Y, rot), sc.set(s, s, s));
      bodies.setMatrixAt(i, m4);
      roofs.setMatrixAt(i, m4);
      bodies.setColorAt(i, HOUSE_COLORS[Math.floor(r() * HOUSE_COLORS.length)]);
      roofs.setColorAt(i, ROOF_COLORS[Math.floor(r() * ROOF_COLORS.length)]);
    });
    group.add(bodies, roofs);
  }

  group.position.set(ox, 0, oz);
  return group;
}

// Keeps the chunks around the jet built: near ones first, a couple per frame so it never stutters.
export class Terrain {
  constructor(scene) {
    this.scene = scene;
    this.chunks = new Map();
    this.radius = 3;
    this.detail = { trees: 1 };
  }
  setQuality(radius, trees) {
    if (radius === this.radius && trees === this.detail.trees) return;
    this.radius = radius;
    this.detail = { trees };
    for (const key of [...this.chunks.keys()]) this.drop(key); // rebuild with the new detail
  }
  drop(key) {
    const g = this.chunks.get(key);
    this.scene.remove(g);
    g.traverse((o) => {
      if (o.isMesh && o.geometry && !o.isInstancedMesh) o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
    this.chunks.delete(key);
  }
  // build up to `budget` missing chunks near (x, z); returns how many are still missing
  update(x, z, budget = 2) {
    const ccx = Math.round(x / CHUNK), ccz = Math.round(z / CHUNK);
    const R = this.radius;
    const missing = [];
    for (let dz = -R; dz <= R; dz++) {
      for (let dx = -R; dx <= R; dx++) {
        if (dx * dx + dz * dz > (R + 0.5) * (R + 0.5)) continue; // round, not square
        const key = `${ccx + dx},${ccz + dz}`;
        if (!this.chunks.has(key)) missing.push([dx * dx + dz * dz, ccx + dx, ccz + dz, key]);
      }
    }
    missing.sort((p, q2) => p[0] - q2[0]);
    for (let i = 0; i < Math.min(budget, missing.length); i++) {
      const [, cx, cz, key] = missing[i];
      const g = buildChunk(cx, cz, this.detail);
      this.chunks.set(key, g);
      this.scene.add(g);
    }
    for (const key of [...this.chunks.keys()]) {
      const [cx, cz] = key.split(',').map(Number);
      if ((cx - ccx) ** 2 + (cz - ccz) ** 2 > (R + 1.6) ** 2) this.drop(key);
    }
    return Math.max(0, missing.length - budget);
  }
}

// ---------- water, sky, clouds ----------
export function makeWater() {
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(30000, 30000).rotateX(-Math.PI / 2),
    new THREE.MeshPhongMaterial({ color: 0x38b2e8, specular: 0x4f7f9f, shininess: 40 }),
  );
  water.receiveShadow = true;
  return water;
}

export const HORIZON = new THREE.Color(0xcfe8f5);
export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { top: { value: new THREE.Color(0x3f8fd8) }, bottom: { value: HORIZON } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y * 1.6, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, 0.7)), 1.0); }',
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(20000, 24, 12), mat);
  sky.renderOrder = -1;
  return sky;
}

// puffy low-poly clouds that drift and wrap around the jet
export class Clouds {
  constructor(scene, count = 70) {
    this.span = 9000;
    this.mesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, emissive: 0x9aa8b8 }),
      count * 5,
    );
    this.clusters = [];
    const r = rng(31337);
    for (let c = 0; c < count; c++) {
      const puffs = [];
      const size = 50 + r() * 90;
      for (let k = 0; k < 5; k++) puffs.push([(k - 2) * size * 0.55 + (r() - 0.5) * size * 0.3, (r() - 0.3) * size * 0.25, (r() - 0.5) * size * 0.5, size * (0.45 + r() * 0.45)]);
      this.clusters.push({ x: (r() - 0.5) * this.span, y: 900 + r() * 700, z: (r() - 0.5) * this.span, puffs });
    }
    scene.add(this.mesh);
  }
  update(px, pz, dt) {
    const half = this.span / 2;
    let i = 0;
    for (const c of this.clusters) {
      c.x += dt * 6; // a slow breeze
      if (c.x - px > half) c.x -= this.span;
      if (c.x - px < -half) c.x += this.span;
      if (c.z - pz > half) c.z -= this.span;
      if (c.z - pz < -half) c.z += this.span;
      for (const [x, y, z, s] of c.puffs) {
        m4.compose(v.set(c.x + x, c.y + y, c.z + z), q.identity(), sc.set(s, s * 0.6, s));
        this.mesh.setMatrixAt(i++, m4);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
