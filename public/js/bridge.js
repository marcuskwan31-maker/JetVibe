// A big red suspension bridge across the start fjord: two towers, a road deck, two main
// cables and the hangers that hold the deck up. It's solid: hitting it crashes the jet
// (fly over it, or under the deck if you're brave).
// tools/make-terrain.js narrows the fjord here and puts tall cliffs at both ends.
import * as THREE from 'three';
import { addSunShadow } from './materials.js';

const DIR = [-Math.SQRT1_2, -Math.SQRT1_2]; // the start flight path (same as make-terrain.js)
const BRIDGE_T = 2600; // how far along it the bridge is (same as make-terrain.js)
const MAP = 30720; // the world repeats every 30.72 km
const CENTER = new THREE.Vector3(DIR[0] * BRIDGE_T, 0, DIR[1] * BRIDGE_T);
// local x runs across the fjord, local z along the flight path
const AX = [Math.SQRT1_2, -Math.SQRT1_2]; // local +x in the world
const AZ = [Math.SQRT1_2, Math.SQRT1_2]; // local +z in the world

const TOWER_X = 400; // the towers stand in the water this far from the middle
const TOWER_TOP = 212;
const CABLE_TOP = 207; // where the cables sit on the towers
const CABLE_LOW = 73; // lowest point of the cables (the middle of the bridge)
const DECK_TOP = 66;
const DECK_DEPTH = 8; // the red truss under the road
const DECK_HALF = 15; // half the deck's width
const LEG_Z = 13.5; // tower legs, each side of the road
const CABLE_Z = 15.5;

const back = new THREE.Vector3();

export class Bridge {
  constructor(heightAt) {
    this.group = new THREE.Group();
    this.group.rotation.y = Math.PI / 4; // local x -> AX
    const toWorld = (x, z) => [CENTER.x + AX[0] * x + AZ[0] * z, CENTER.z + AX[1] * x + AZ[1] * z];
    const ground = (x) => Math.max(heightAt(...toWorld(x, -DECK_HALF)), heightAt(...toWorld(x, DECK_HALF)));

    // where the road goes into the cliff, each side (then a little further, into the rock)
    this.deckEnd = [-1, 1].map((s) => {
      let x = TOWER_X;
      while (x < 1500 && ground(s * x) < DECK_TOP + 4) x += 5;
      return x + 70;
    });
    // the side cables run down from the tower tops into the cliffs
    this.anchor = [-1, 1].map((s) => {
      let x = TOWER_X;
      while (x < 1500 && ground(s * x) < this.sideCableY(x) + 2) x += 5;
      return x + 20;
    });

    const orange = addSunShadow(new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.55, metalness: 0.15 }));
    const road = addSunShadow(new THREE.MeshStandardMaterial({ color: 0x3a3a3c, roughness: 0.85 }));
    const stone = addSunShadow(new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 0.9 }));
    const add = (geo, mat, x, y, z) => {
      const m = new THREE.Mesh(geo.translate(x, y, z), mat);
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
      return m;
    };
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

    // ---- the deck: a red truss with the road on top, between the two cliffs ----
    const [eL, eR] = this.deckEnd;
    const len = eL + eR, mid = (eR - eL) / 2;
    add(box(len, DECK_DEPTH, DECK_HALF * 2), orange, mid, DECK_TOP - DECK_DEPTH / 2 - 0.3, 0);
    add(box(len, 0.6, DECK_HALF * 2 - 3), road, mid, DECK_TOP, 0);
    // low red railings along both edges
    for (const s of [-1, 1]) add(box(len, 1.4, 0.5), orange, mid, DECK_TOP + 0.7, s * (DECK_HALF - 0.6));

    // ---- the towers: two legs that get thinner as they go up, joined by cross beams ----
    for (const tx of [-TOWER_X, TOWER_X]) {
      add(box(36, 280, 52), stone, tx, -146, 0); // the base, down to the bottom of the fjord
      for (const s of [-1, 1]) {
        const z = s * LEG_Z;
        add(box(10, 96, 8), orange, tx, -6 + 48, z); // -6 .. 90
        add(box(8.5, 66, 7), orange, tx, 90 + 33, z); // 90 .. 156
        add(box(7, TOWER_TOP - 156, 6), orange, tx, 156 + (TOWER_TOP - 156) / 2, z); // 156 .. top
        add(box(8, 3, 7), orange, tx, TOWER_TOP + 1.5, z); // the cable saddle on top
      }
      // cross beams (portals) between the legs, under the deck and above it
      for (const [y, h] of [[50, 6], [112, 7], [160, 6], [196, 6], [TOWER_TOP - 2.5, 5]]) add(box(6.5, h, LEG_Z * 2), orange, tx, y, 0);
    }

    // ---- the main cables (sagging between the towers, then down into the cliffs) ----
    const pts = [];
    for (let x = -this.anchor[0]; x <= this.anchor[1] + 0.1; x += 8) pts.push(x);
    for (const s of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3(pts.map((x) => new THREE.Vector3(x, this.cableY(x), s * CABLE_Z)));
      add(new THREE.TubeGeometry(curve, pts.length * 2, 1.1, 8), orange, 0, 0, 0);
    }
    // the hangers: thin vertical ropes from the cables down to the deck, every 16 m
    const hang = [];
    for (let x = -this.anchor[0] + 8; x < this.anchor[1] - 8; x += 16) {
      if (Math.abs(Math.abs(x) - TOWER_X) < 8 || x < -eL || x > eR) continue;
      const top = this.cableY(x);
      if (top - DECK_TOP < 2 || ground(x) > DECK_TOP) continue;
      for (const s of [-1, 1]) hang.push([x, top, s * CABLE_Z]);
    }
    const ropes = new THREE.InstancedMesh(box(0.45, 1, 0.45).translate(0, 0.5, 0), orange, hang.length);
    const m4 = new THREE.Matrix4();
    hang.forEach(([x, top, z], i) => ropes.setMatrixAt(i, m4.makeScale(1, top - DECK_TOP, 1).setPosition(x, DECK_TOP, z)));
    ropes.castShadow = ropes.receiveShadow = true;
    ropes.frustumCulled = false; // (one instance matrix for the whole bridge's bounds)
    this.group.add(ropes);
    this.group.position.copy(CENTER);
  }

  // height of the main cables at local x
  cableY(x) {
    const a = Math.abs(x);
    if (a <= TOWER_X) return CABLE_LOW + (CABLE_TOP - CABLE_LOW) * (a / TOWER_X) ** 2;
    return this.sideCableY(a);
  }
  sideCableY(a) {
    const s = a - TOWER_X;
    return CABLE_TOP - s * 0.62 + 0.0004 * s * s; // down at about 30 degrees, a little sag
  }

  // the world repeats: put the bridge copy nearest to the camera
  update(cam) {
    this.group.position.set(CENTER.x + Math.round((cam.x - CENTER.x) / MAP) * MAP, 0, CENTER.z + Math.round((cam.z - CENTER.z) / MAP) * MAP);
  }

  // how far (along the ground) a spot is from the middle of the nearest bridge copy
  distance(x, z) {
    const dx = x - CENTER.x, dz = z - CENTER.z;
    return Math.hypot(dx - Math.round(dx / MAP) * MAP, dz - Math.round(dz / MAP) * MAP);
  }

  // the same for the whole way the jet moved in this step (a fast jet moves over 20 m in a slow
  // frame, which could skip right over a cable or a tower leg)
  hitsPath(p, vel, dt) {
    const n = Math.max(1, Math.ceil((vel.length() * dt) / 4));
    for (let i = 0; i < n; i++) if (this.hits(back.copy(p).addScaledVector(vel, (-dt * i) / n))) return true;
    return false;
  }

  // does a jet at p (world) touch the bridge? (r: how big the jet is, roughly)
  hits(p, r = 3) {
    let dx = p.x - CENTER.x, dz = p.z - CENTER.z;
    dx -= Math.round(dx / MAP) * MAP;
    dz -= Math.round(dz / MAP) * MAP;
    const x = dx * AX[0] + dz * AX[1], z = dx * AZ[0] + dz * AZ[1], y = p.y;
    if (Math.abs(z) > 40 || y > TOWER_TOP + 10) return false;
    const [eL, eR] = this.deckEnd;
    // the deck (with the railings)
    if (x > -eL && x < eR && Math.abs(z) < DECK_HALF + r && y > DECK_TOP - DECK_DEPTH - 0.3 - r && y < DECK_TOP + 1.4 + r) return true;
    // the towers: legs and cross beams
    for (const tx of [-TOWER_X, TOWER_X]) {
      if (Math.abs(x - tx) > 5 + r) continue;
      if (Math.abs(Math.abs(z) - LEG_Z) < 5 + r) return true;
      if (Math.abs(z) < LEG_Z && [[50, 6], [112, 7], [160, 6], [196, 6], [TOWER_TOP - 2.5, 5]].some(([by, h]) => Math.abs(y - by) < h / 2 + r)) return true;
    }
    // the main cables
    if (x > -this.anchor[0] && x < this.anchor[1] && Math.abs(Math.abs(z) - CABLE_Z) < 1.1 + r && Math.abs(y - this.cableY(x)) < 1.1 + r) return true;
    return false;
  }
}
