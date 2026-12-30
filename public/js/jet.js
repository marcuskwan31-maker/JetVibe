// The jet: a low-poly model and arcade flight physics.
// The model points down -Z (forward), +Y is up, +X is the right wing.
import * as THREE from 'three';
import { makeJetMaterial, prepareJetGeometry } from './materials.js';

const KTS = 0.5144; // 1 knot in meters per second

// A stealth fighter: a flat body with sharp chines, diamond wings, twin tails that lean
// outwards, two square engine nozzles and a gold-tinted canopy. All made of flat facets.
export function makeJetModel() {
  const jet = new THREE.Group();
  // painted metal (panel lines, rivets, worn edges, engine soot: see materials.js)
  const grey = makeJetMaterial(0x7f858d, { rough: 0.48, metal: 0.25, wear: 0.4 });
  const darkGrey = makeJetMaterial(0x6a7078, { rough: 0.5, metal: 0.25, wear: 0.4 });
  const nozzle = makeJetMaterial(0x34373c, { rough: 0.45, metal: 0.85, wear: 0.3, soot: 1.4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x4d3f1c, roughness: 0.06, metalness: 0.85, flatShading: true });
  const black = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.9, side: THREE.DoubleSide });
  // each part is moved into place in its geometry, so the materials work in jet coordinates
  const add = (geo, m) => {
    const mesh = new THREE.Mesh(m === glass || m === black ? geo : prepareJetGeometry(geo), m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    jet.add(mesh);
    return mesh;
  };
  // a flat outline (u, v) made thick, placed with u, v and the thickness along the given axes
  const plate = (pts, thick, U, V, W) => {
    const s = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(u, v)));
    return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false })
      .translate(0, 0, -thick / 2)
      .applyMatrix4(new THREE.Matrix4().makeBasis(U, V, W));
  };
  const X = new THREE.Vector3(1, 0, 0), Yup = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, -1), AFT = new THREE.Vector3(0, 0, 1);

  // ---- body: cross-sections from the nose to the tail, joined with flat faces ----
  // [z, half width at the chine, top, chine height, bottom]
  const stations = [
    [-9.2, 0.04, 0.02, 0, -0.02],
    [-8.0, 0.42, 0.22, -0.03, -0.18],
    [-6.5, 0.8, 0.45, -0.05, -0.38],
    [-5.0, 1.05, 0.62, -0.05, -0.52],
    [-3.2, 1.25, 0.72, -0.05, -0.62],
    [-2.35, 1.3, 0.74, -0.05, -0.66],
    [-2.3, 2.15, 0.74, 0.05, -0.8], // the engine air intakes start here, each side
    [-0.5, 2.35, 0.72, 0.05, -0.85],
    [2.0, 2.35, 0.68, 0.05, -0.8],
    [4.5, 2.0, 0.6, 0.05, -0.68],
    [6.2, 1.65, 0.52, 0.05, -0.55],
  ];
  const ring = ([z, w, top, cy, bot]) => {
    const half = [[0, top], [w * 0.6, top - (top - cy) * 0.25], [w, cy], [w * 0.7, bot * 0.7 + cy * 0.3]];
    return [...half, [0, bot], ...half.slice(1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => new THREE.Vector3(x, y, z));
  };
  const rings = stations.map(ring);
  const tri = [];
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i], b = rings[i + 1];
    for (let k = 0; k < 8; k++) {
      const k1 = (k + 1) % 8;
      tri.push(a[k], b[k], a[k1], a[k1], b[k], b[k1]);
    }
  }
  const last = rings[rings.length - 1], c = new THREE.Vector3(0, 0, last[0].z);
  for (let k = 0; k < 8; k++) tri.push(c, last[(k + 1) % 8], last[k]); // the back end (behind the nozzles)
  add(new THREE.BufferGeometry().setFromPoints(tri), grey);
  // the dark intake openings (in front of the step where the body gets wider)
  {
    const inner = rings[5], outer = rings[6];
    for (const side of [1, -1]) {
      const idx = side > 0 ? [1, 2, 3] : [7, 6, 5];
      const pts = [...idx.map((k) => inner[k]), ...idx.slice().reverse().map((k) => outer[k])].map((p) => p.clone().setZ(-2.37));
      const g = new THREE.BufferGeometry().setFromPoints([pts[0], pts[1], pts[4], pts[0], pts[4], pts[5], pts[1], pts[2], pts[3], pts[1], pts[3], pts[4]]);
      g.computeVertexNormals();
      add(g, black);
    }
  }
  // gold-tinted canopy
  add(new THREE.SphereGeometry(0.55, 10, 6).scale(1, 0.8, 3.0).translate(0, 0.62, -4.3), glass);

  // ---- diamond wings: swept back in front, swept forward at the back ----
  const wing = [[1.4, 2.0], [6.9, -2.9], [6.9, -4.0], [1.4, -5.6]]; // (out, forward)
  add(plate(wing, 0.16, X, FWD, Yup), grey);
  add(plate(wing.map(([u, v]) => [-u, v]), 0.16, X, FWD, Yup), grey);
  // the all-moving tailplanes
  const stab = [[1.1, -4.4], [4.3, -6.6], [4.3, -7.4], [1.1, -7.9]];
  add(plate(stab, 0.12, X, FWD, Yup).translate(0, -0.05, 0), grey);
  add(plate(stab.map(([u, v]) => [-u, v]), 0.12, X, FWD, Yup).translate(0, -0.05, 0), grey);

  // ---- twin tails, leaning out ----
  const fin = [[0, 0], [3.2, 0], [3.4, 2.6], [2.3, 2.6]]; // (back, up)
  for (const s of [1, -1]) {
    add(plate(fin, 0.14, AFT, Yup, new THREE.Vector3(-1, 0, 0)).rotateZ(-s * 0.47).translate(s * 1.5, 0.5, 3.3), darkGrey);
  }

  // ---- two square engine nozzles, and their glow ----
  for (const s of [1, -1]) {
    const g = new THREE.BoxGeometry(1.25, 0.95, 1.6);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0) p.setXYZ(i, p.getX(i) * 0.85, p.getY(i) * 0.8, p.getZ(i)); // narrower at the back
    add(g.translate(s * 0.78, -0.05, 6.75), nozzle);
    add(new THREE.PlaneGeometry(0.95, 0.68).translate(s * 0.78, -0.05, 7.56), black); // the dark hole
  }
  // both flames in one mesh (main.js stretches it with the throttle); they start at the nozzles
  const flames = (r, len, seg) => {
    const parts = [0.78, -0.78].map((x) => new THREE.ConeGeometry(r, len, seg).rotateX(Math.PI / 2).translate(x, 0, len / 2).toNonIndexed());
    const pos = new Float32Array(parts[0].attributes.position.count * 6);
    pos.set(parts[0].attributes.position.array, 0);
    pos.set(parts[1].attributes.position.array, parts[0].attributes.position.count * 3);
    return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
  };
  const glow = new THREE.Mesh(flames(0.4, 2.6, 10), new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.9 }));
  glow.position.set(0, -0.05, 7.5);
  jet.add(glow);
  const core = new THREE.Mesh(flames(0.22, 1.5, 8), new THREE.MeshBasicMaterial({ color: 0xfff4c0 }));
  core.position.set(0, -0.05, 7.5);
  jet.add(core);
  jet.userData.glow = glow;
  jet.userData.core = core;
  // wing tip spots for the trails
  jet.userData.tips = [new THREE.Vector3(6.9, 0, 3.6), new THREE.Vector3(-6.9, 0, 3.6)];
  return jet;
}

const X = new THREE.Vector3(1, 0, 0);
const Yv = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const tq = new THREE.Quaternion();
const fwd = new THREE.Vector3();
const right = new THREE.Vector3();

export class Flight {
  constructor() {
    this.pos = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.vel = new THREE.Vector3();
    this.speed = 380; // knots
    this.throttle = 0.6;
    // smoothed controls (so keys don't feel twitchy)
    this.pitch = 0;
    this.roll = 0;
    this.yaw = 0;
  }
  forward(out = fwd) {
    return out.set(0, 0, -1).applyQuaternion(this.quat);
  }
  reset(x, y, z, heading) {
    this.pos.set(x, y, z);
    this.quat.setFromAxisAngle(Yv, heading);
    this.speed = 380;
    this.pitch = this.roll = this.yaw = 0;
  }
  // input: { pitch, roll, yaw } from -1 to 1, throttle change per second
  step(dt, input) {
    const ease = 1 - Math.exp(-8 * dt);
    this.pitch += (input.pitch - this.pitch) * ease;
    this.roll += (input.roll - this.roll) * ease;
    this.yaw += (input.yaw - this.yaw) * ease;
    this.throttle = Math.min(1, Math.max(0, this.throttle + input.throttle * dt * 0.6));

    // controls work better when you're fast
    const authority = Math.min(1.15, Math.max(0.35, (this.speed - 80) / 320));
    this.quat.multiply(tq.setFromAxisAngle(X, this.pitch * 1.25 * authority * dt));
    this.quat.multiply(tq.setFromAxisAngle(Z, -this.roll * 2.6 * authority * dt));
    this.quat.multiply(tq.setFromAxisAngle(Yv, -this.yaw * 0.45 * authority * dt));

    // banking turns the jet (like a real plane), and it rolls back level by itself
    right.set(1, 0, 0).applyQuaternion(this.quat);
    const bank = Math.asin(Math.max(-1, Math.min(1, right.y)));
    this.quat.premultiply(tq.setFromAxisAngle(Yv, bank * 0.75 * authority * dt));
    if (Math.abs(input.roll) < 0.1) this.quat.multiply(tq.setFromAxisAngle(Z, -bank * 1.3 * dt));
    this.quat.normalize();

    // speed: throttle pushes, climbing slows you, diving speeds you up
    const f = this.forward();
    const target = 140 + this.throttle * 520;
    this.speed += (target - this.speed) * 0.35 * dt - f.y * 110 * dt;
    this.speed = Math.max(70, Math.min(950, this.speed));

    this.vel.copy(f).multiplyScalar(this.speed * KTS);
    // too slow: the nose drops and you sink
    if (this.speed < 160) {
      const sink = (160 - this.speed) / 90;
      this.vel.y -= sink * 25;
      const pitchDown = new THREE.Vector3().crossVectors(f, Yv).normalize();
      if (pitchDown.lengthSq() > 0.01 && f.y > -0.7) this.quat.premultiply(tq.setFromAxisAngle(pitchDown, -sink * 0.5 * dt));
    }
    this.pos.addScaledVector(this.vel, dt);
  }
}
