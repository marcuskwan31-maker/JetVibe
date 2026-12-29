// The jet: a low-poly model and arcade flight physics.
// The model points down -Z (forward), +Y is up, +X is the right wing.
import * as THREE from 'three';
import { makeJetMaterial, prepareJetGeometry } from './materials.js';

const KTS = 0.5144; // 1 knot in meters per second

export function makeJetModel() {
  const jet = new THREE.Group();
  // painted metal (panel lines, rivets, worn edges, engine soot: see materials.js)
  const white = makeJetMaterial(0xf2f4f7, { rough: 0.34 });
  const red = makeJetMaterial(0xc81e14, { rough: 0.38, side: THREE.DoubleSide });
  const blue = makeJetMaterial(0x1d44c8, { rough: 0.38, side: THREE.DoubleSide });
  const dark = makeJetMaterial(0x3a3d42, { rough: 0.45, metal: 0.85, wear: 0.3, soot: 1.4 }); // the engine nozzle
  const glass = new THREE.MeshStandardMaterial({ color: 0x14243a, roughness: 0.05, metalness: 0.2, flatShading: true });
  // each part is moved into place in its geometry, so the materials work in jet coordinates
  const add = (geo, m, x = 0, y = 0, z = 0) => {
    const g = geo.clone().translate(x, y, z);
    const mesh = new THREE.Mesh(m === glass ? g : prepareJetGeometry(g), m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    jet.add(mesh);
    return mesh;
  };

  // body: a long tube with a pointy nose
  add(new THREE.CylinderGeometry(0.8, 0.8, 9, 8).rotateX(Math.PI / 2), white, 0, 0, 0.5);
  add(new THREE.ConeGeometry(0.75, 3.4, 8).rotateX(-Math.PI / 2), white, 0, 0, -5.7);
  add(new THREE.ConeGeometry(0.2, 0.9, 6).rotateX(-Math.PI / 2), red, 0, 0, -7.6); // red nose tip
  // cockpit
  add(new THREE.SphereGeometry(0.62, 8, 6).scale(1, 0.75, 2.4), glass, 0, 0.62, -2.6);

  // swept wings (a flat shape, extruded a little)
  const wing = new THREE.Shape();
  wing.moveTo(0, 1.6);
  wing.lineTo(6.2, -1.2);
  wing.lineTo(6.2, -2.2);
  wing.lineTo(0, -2.6);
  const wingGeo = new THREE.ExtrudeGeometry(wing, { depth: 0.22, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -0.11, 0);
  add(wingGeo, red, 0.5, -0.15, 0.9);
  add(wingGeo.clone().scale(-1, 1, 1), red, -0.5, -0.15, 0.9);
  // white wing tips
  add(new THREE.BoxGeometry(0.3, 0.32, 1.3), white, 6.75, -0.15, 2.65);
  add(new THREE.BoxGeometry(0.3, 0.32, 1.3), white, -6.75, -0.15, 2.65);

  // tail: blue fin and small red stabilizers
  const fin = new THREE.Shape();
  fin.moveTo(0, 0);
  fin.lineTo(2.4, 0);
  fin.lineTo(3.1, 2.8);
  fin.lineTo(2.1, 2.8);
  const finGeo = new THREE.ExtrudeGeometry(fin, { depth: 0.2, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-0.1, 0, 0);
  add(finGeo.clone().rotateY(Math.PI), blue, 0, 0.55, 2.6);
  const stab = new THREE.Shape();
  stab.moveTo(0, 0.9);
  stab.lineTo(2.6, -0.2);
  stab.lineTo(2.6, -0.9);
  stab.lineTo(0, -1.2);
  const stabGeo = new THREE.ExtrudeGeometry(stab, { depth: 0.16, bevelEnabled: false }).rotateX(-Math.PI / 2);
  add(stabGeo, red, 0.6, 0.1, 4.6);
  add(stabGeo.clone().scale(-1, 1, 1), red, -0.6, 0.1, 4.6);

  // engine nozzle and its glow
  add(new THREE.CylinderGeometry(0.72, 0.62, 0.9, 10).rotateX(Math.PI / 2), dark, 0, 0, 5.3);
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.9 });
  const glow = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.6, 10).rotateX(Math.PI / 2), glowMat);
  glow.position.set(0, 0, 6.9);
  jet.add(glow);
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.6, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff4c0 }));
  core.position.set(0, 0, 6.3);
  jet.add(core);
  jet.userData.glow = glow;
  jet.userData.core = core;
  // wing tip spots for the trails
  jet.userData.tips = [new THREE.Vector3(6.75, -0.15, 3.2), new THREE.Vector3(-6.75, -0.15, 3.2)];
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
