// Making it fast without changing the picture: glue still things together so there's less to
// draw, leave out what's too small to see, and don't work out the same thing twice.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

const nothing = () => {};
// it never moves again: work out where it is once, not every frame
export function freeze(o) {
  o.updateMatrixWorld(true);
  o.traverse((c) => ((c.matrixAutoUpdate = false), (c.updateMatrixWorld = nothing)));
}

// glue the still meshes in a group together: one per material and square of the map
const CELL = 8000;
export function glue(group, moving) {
  const bins = new Map(), still = [];
  group.updateMatrixWorld(true);
  for (const o of [...group.children]) {
    let moves = false;
    o.traverse((c) => (moves = moves || moving.has(c)));
    if (moves) continue;
    still.push(o);
    if (!o.isMesh || o.isInstancedMesh || o.children.length || Array.isArray(o.material) || !o.visible) continue;
    const p = o.position, g = o.geometry, names = Object.keys(g.attributes).filter((n) => n !== 'uv' || o.material.map).sort();
    const key = [o.material.uuid, o.renderOrder, Math.round(p.x / CELL), Math.round(p.z / CELL), names.map((n) => n + g.attributes[n].itemSize + g.attributes[n].array.constructor.name)].join();
    if (!bins.has(key)) bins.set(key, { x: Math.round(p.x / CELL) * CELL, z: Math.round(p.z / CELL) * CELL, names, list: [] });
    bins.get(key).list.push(o);
  }
  const m = new THREE.Matrix4();
  for (const b of bins.values()) {
    if (b.list.length < 2) continue;
    const parts = b.list.map((o) => {
      const g = new THREE.BufferGeometry(), src = o.geometry;
      for (const n of b.names) g.setAttribute(n, src.attributes[n].clone());
      g.setIndex(src.index ? src.index.clone() : [...Array(src.attributes.position.count).keys()]);
      return g.applyMatrix4(m.makeTranslation(-b.x, 0, -b.z).multiply(o.matrixWorld));
    });
    const all = mergeGeometries(parts);
    if (!all) continue;
    const mesh = new THREE.Mesh(all, b.list[0].material);
    mesh.position.set(b.x, 0, b.z);
    mesh.renderOrder = b.list[0].renderOrder;
    group.add(mesh);
    freeze(mesh);
    for (const o of b.list) group.remove(o), still.splice(still.indexOf(o), 1);
  }
  still.forEach(freeze);
}

// Layers: 0 everything, FINE: only in the main picture (too small to notice in the water's
// mirror), HIDDEN: smaller than a pixel
export const FINE = 2, HIDDEN = 31;
// perPixel: how wide a pixel is at 1 m away
export function trim(meshes, dist, perPixel) {
  for (const o of meshes) {
    const px = o.userData.r / (Math.max(1, dist) * perPixel);
    o.layers.set(px < 0.45 ? HIDDEN : px < 3 ? FINE : 0);
  }
}
// Build shaders ahead of time and side by side, so the first pictures don't freeze.
// jobs: [scene, camera, the picture it will be drawn into (or null: the screen)]
export async function warm(renderer, jobs) {
  const old = renderer.getRenderTarget(), wait = [];
  for (const [scene, camera, target] of jobs) {
    renderer.setRenderTarget(target);
    wait.push(renderer.compileAsync(scene, camera));
  }
  renderer.setRenderTarget(old);
  await Promise.all(wait);
}
// (for full-screen steps: a little scene for each material)
export const asScene = (material) => {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
  return s;
};