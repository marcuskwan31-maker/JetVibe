// Everything people built: airports with runways, taxiways, terminals, towers and lights; the city
// and the towns; wind turbines, lighthouses, ships and balloons. All of it is solid: hits(p)
// tells whether a plane at p flies into something.
import * as THREE from 'three';
import * as W from './worlddata.js';
import { heightAt, land } from './ground.js';
import { addSunShadow } from './materials.js';
import { rng, hash } from './worldnoise.js';
import { Carrier } from './carrier.js';
import { buildPads } from './pads.js';
import { buildDocks } from './docks.js';
import { buildLaunch } from './rocket.js';
import { wet } from './weather.js';

export const nightGlow = { value: 0 }; // 1 at night: windows and lamps shine
export const eye = { value: new THREE.Vector3() }, eyeNear = { value: 3 };

// flat things lying on the ground (runways) are lifted a tiny bit more the further away they are,
// just like the land itself, so the ground never flickers through
const LIFT = /* glsl */ `
  { vec3 jvW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; float jvD = distance( jvW, uEye2 );
    transformed.y += 0.06 + jvD * jvD / uEyeNear * 2.6e-7; }`;

// ---------- boxes with windows ----------
// kinds: 0 glass tower, 1 offices, 2 flats and houses, 3 metal hall, 4 terminal (glass walls)
const FACADE = {
  key: '-facade',
  uniforms: { uNightGlow: nightGlow },
  vertPars: 'attribute vec4 aDim;\nvarying vec3 vFp;\nvarying vec3 vFn;\nvarying vec4 vFd;\n',
  begin: '  vFp = position * aDim.xyz; vFn = normal; vFd = vec4( aDim.xyz, aDim.w );\n',
  fragPars: /* glsl */ `
    varying vec3 vFp; varying vec3 vFn; varying vec4 vFd;
    uniform float uNightGlow;
    float jvLitW;
    float jvH21( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
  `,
  map: /* glsl */ `
    float jvKind = floor( vFd.w ), jvSeed = fract( vFd.w );
    float jvGl = 0.0; jvLitW = 0.0;
    float jvFar = length( vViewPosition );
    if ( abs( vFn.y ) > 0.5 ) {
      // the roof: gravel, a rim and some machine boxes
      vec2 e = vFd.xz * 0.5 - abs( vFp.xz );
      float rim = 1.0 - smoothstep( 0.6, 0.9, min( e.x, e.y ) );
      vec2 g = floor( vFp.xz / 5.0 );
      float box = step( 0.8, jvH21( g + jvSeed * 91.0 ) ) * step( 3.0, min( e.x, e.y ) );
      vec3 roof = jvKind == 3.0 || jvKind == 4.0 ? vec3( 0.42, 0.44, 0.46 ) : vec3( 0.2, 0.195, 0.19 );
      diffuseColor.rgb = mix( roof, vec3( 0.45 ), max( rim * 0.7, box * 0.5 ) );
    } else {
      float u = abs( vFn.x ) > 0.5 ? vFp.z : vFp.x, wide = abs( vFn.x ) > 0.5 ? vFd.z : vFd.x, y = vFp.y;
      float side = abs( vFn.x ) > 0.5 ? 3.0 + sign( vFn.x ) : 7.0 + sign( vFn.z );
      vec2 cell = jvKind == 0.0 ? vec2( 1.6, 3.8 ) : jvKind == 1.0 ? vec2( 3.4, 3.6 ) : jvKind == 2.0 ? vec2( 3.8, 3.0 ) : jvKind == 3.0 ? vec2( 6.0, 7.0 ) : vec2( 4.5, 6.0 );
      vec2 p = vec2( u + wide * 0.5, y ) / cell, id = floor( p ), f = fract( p );
      vec2 aa = fwidth( p ) + 1e-4;
      vec2 lo = jvKind == 0.0 ? vec2( 0.06, 0.2 ) : jvKind == 1.0 ? vec2( 0.2, 0.32 ) : jvKind == 2.0 ? vec2( 0.3, 0.35 ) : jvKind == 3.0 ? vec2( 0.2, 0.62 ) : vec2( 0.04, 0.12 );
      vec2 hi = jvKind == 0.0 ? vec2( 0.94, 0.98 ) : jvKind == 1.0 ? vec2( 0.8, 0.86 ) : jvKind == 2.0 ? vec2( 0.7, 0.85 ) : jvKind == 3.0 ? vec2( 0.8, 0.86 ) : vec2( 0.96, 0.94 );
      vec2 wn = smoothstep( lo - aa, lo + aa, f ) * ( 1.0 - smoothstep( hi - aa, hi + aa, f ) );
      float area = ( hi.x - lo.x ) * ( hi.y - lo.y );
      jvGl = mix( wn.x * wn.y, area, smoothstep( 0.35, 0.9, max( aa.x, aa.y ) ) ); // far away: the average
      if ( y > vFd.y - 1.3 ) jvGl = 0.0;
      if ( jvKind == 3.0 ) jvGl *= 0.6 * step( 0.5, jvSeed );
      float r = jvH21( id + side * 17.0 + jvSeed * 311.0 );
      vec3 glass = mix( vec3( 0.035, 0.06, 0.085 ), vec3( 0.09, 0.13, 0.16 ), r );
      if ( jvKind != 0.0 ) glass *= 0.8;
      // floors and pillars get a bit of shade between them
      float shade = jvKind == 3.0 ? 0.9 + 0.1 * step( 0.5, fract( u * 0.8 ) ) : 1.0 - 0.12 * step( 0.9, f.y );
      diffuseColor.rgb = mix( diffuseColor.rgb * shade, glass, jvGl );
      jvLitW = jvGl * step( jvKind == 0.0 ? 0.72 : 0.68, jvH21( id * 1.7 + side + jvSeed * 77.0 ) ) * ( 0.5 + r );
      diffuseColor.rgb *= mix( 0.62, 1.0, smoothstep( 0.0, 14.0, y ) ); // darker down in the streets
    }`,
  rough: 'roughnessFactor = mix( roughnessFactor, 0.12, jvGl );',
  metal: 'metalnessFactor = mix( metalnessFactor, 0.25, jvGl );',
  emissive: 'totalEmissiveRadiance += jvLitW * uNightGlow * mix( vec3( 1.0, 0.7, 0.32 ), vec3( 0.86, 0.93, 1.0 ), step( 0.7, jvSeed ) ) * 0.55;',
};
const facadeMat = addSunShadow(new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 }), FACADE);
const boxGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color();

const plain = (color, rough = 0.8, metal = 0, extra = {}) => addSunShadow(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }));
const MAT = {
  white: plain(0xdfe2e4, 0.55), grey: plain(0x8d9296, 0.7), dark: plain(0x33373b, 0.6), red: plain(0xb3271e, 0.5), steel: plain(0x9aa1a8, 0.35, 0.6),
  roof: plain(0x6b7075, 0.6, 0.2, { side: THREE.DoubleSide }), stone: plain(0x9a948a, 0.9), glass: plain(0x16222c, 0.08, 0.3),
};

// ---------- what can be hit ----------
const GRID = 400;
class Solids {
  constructor() {
    this.map = new Map();
    this.count = 0;
  }
  // a box standing on the ground: middle, turn (radians), size, top
  add(x, z, rot, w, d, top, bottom = -1e3) {
    const o = { x, z, c: Math.cos(rot), s: Math.sin(rot), w: w / 2, d: d / 2, top, bottom }, r = Math.hypot(w, d) / 2 + 45;
    this.count++;
    for (let j = Math.floor((z - r) / GRID); j <= Math.floor((z + r) / GRID); j++) for (let i = Math.floor((x - r) / GRID); i <= Math.floor((x + r) / GRID); i++) {
      const k = i * 10000 + j;
      if (!this.map.has(k)) this.map.set(k, []);
      this.map.get(k).push(o);
    }
  }
  near(x, z) {
    return this.map.get(Math.floor(x / GRID) * 10000 + Math.floor(z / GRID)) || [];
  }
  // r: how far the plane reaches sideways, h: up and down
  hits(p, r = 2, h = 1.5) {
    for (const o of this.near(p.x, p.z)) {
      if (p.y - h > o.top || p.y + h < o.bottom) continue;
      const dx = p.x - o.x, dz = p.z - o.z;
      if (Math.abs(dx * o.c - dz * o.s) < o.w + r && Math.abs(dx * o.s + dz * o.c) < o.d + r) return o;
    }
    return null;
  }
  // the highest thing right here (for the low-flying bonus)
  top(x, z) {
    let t = -1e3;
    for (const o of this.near(x, z)) {
      const dx = x - o.x, dz = z - o.z;
      if (Math.abs(dx * o.c - dz * o.s) < o.w + 12 && Math.abs(dx * o.s + dz * o.c) < o.d + 12) t = Math.max(t, o.top);
    }
    return t;
  }
}

// ---------- the numbers painted on runways ----------
function runwayDigits() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 1024, 128);
  g.fillStyle = '#fff';
  g.font = '700 118px "Arial Narrow", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  [...'0123456789LR'].forEach((d, i) => {
    g.save();
    g.translate(i * 80 + 40, 68);
    g.scale(0.95, 1.12);
    g.fillText(d, 0, 0);
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  t.generateMipmaps = true;
  return t;
}

export class Scenery {
  constructor(scene) {
    this.scene = scene;
    this.solids = new Solids();
    this.group = new THREE.Group();
    scene.add(this.group);
    this.boxes = []; // waiting to be turned into instanced meshes, by region
    this.spinners = [];
    this.movers = [];
    this.lamps = []; // [x, y, z, r, g, b, size, blink]
    this.papis = [];
    this.gates = {}; // where planes park at each airport
    for (const a of W.AIRPORTS) this.airport(a);
    for (const t of W.TOWNS) this.town(t);
    this.landmarks();
    this.carrier = new Carrier(this, nightGlow, matchMedia('(pointer: coarse)').matches);
    buildPads(this);
    buildDocks(this);
    buildLaunch(this);
    this.makeLamps();
  }

  // ---- boxes ----
  startBoxes() {
    this.boxes = [];
  }
  box(x, y, z, rot, w, h, d, kind, color, solid = true) {
    this.boxes.push([x, y, z, rot, w, h, d, kind, color]);
    if (solid) this.solids.add(x, z, rot, w, d, y + h);
  }
  endBoxes() {
    const n = this.boxes.length;
    if (!n) return;
    const g = boxGeo.clone(), dim = new Float32Array(n * 4), mesh = new THREE.InstancedMesh(g, facadeMat, n);
    this.boxes.forEach(([x, y, z, rot, w, h, d, kind, color], i) => {
      mesh.setMatrixAt(i, m4.compose(v3.set(x, y, z), q4.setFromAxisAngle(UP, rot), s3.set(w, h, d)));
      mesh.setColorAt(i, col.set(color));
      dim.set([w, h, d, kind + 0.01 + ((hash(Math.round(x), Math.round(z), 5) % 97) / 100)], i * 4);
    });
    g.setAttribute('aDim', new THREE.InstancedBufferAttribute(dim, 4));
    mesh.computeBoundingSphere();
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
  }
  mesh(geo, mat, x, y, z, rot = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.y = rot;
    m.castShadow = m.receiveShadow = true;
    this.group.add(m);
    return m;
  }

  // ---- airports ----
  airport(a) {
    const y = (a.elev = land.places.airports[a.id]);
    const [dx, dz] = W.hdgDir(a.hdg), rx = -dz, rz = dx, s = a.side, rot = -W.rad(a.hdg);
    const at = (u, v) => [a.x + dx * u + rx * v, a.z + dz * u + rz * v];
    const pos = [], uv = [], info = [], idx = [];
    // a strip on the ground from (u0, v0) to (u1, v1); kind 0 taxiway, 1 runway, 2 concrete, 3 grass-edge asphalt
    const strip = (u0, va, u1, vb, kind, name1 = 0, name2 = 0, lift = 0) => {
      const v0 = Math.min(va, vb), v1 = Math.max(va, vb);
      const b = pos.length / 3, nu = Math.max(1, Math.ceil(Math.abs(u1 - u0) / 400));
      for (let i = 0; i <= nu; i++) for (const v of [v0, v1]) {
        const u = u0 + ((u1 - u0) * i) / nu, [x, z] = at(u, v);
        pos.push(x - a.x, lift, z - a.z);
        uv.push(u - (u0 + u1) / 2, v - (v0 + v1) / 2);
        info.push(kind, Math.abs(u1 - u0), Math.abs(v1 - v0), name1 + name2 * 1000);
      }
      for (let i = 0; i < nu; i++) idx.push(b + i * 2, b + i * 2 + 1, b + i * 2 + 2, b + i * 2 + 1, b + i * 2 + 3, b + i * 2 + 2);
    };
    const code = (n) => parseInt(n, 10) + (n.endsWith('L') ? 100 : n.endsWith('R') ? 200 : 0);
    a.runways = W.runways(a);
    a.runways.forEach((r, i) => {
      const u = i ? a.second.along : 0, v = i ? a.second.across : 0;
      strip(u - r.len / 2 - 60, v - r.wid / 2 - 7, u + r.len / 2 + 60, v + r.wid / 2 + 7, 3);
      strip(u - r.len / 2, v - r.wid / 2, u + r.len / 2, v + r.wid / 2, 1, code(r.name1), code(r.name2), 0.03);
      this.runwayLights(a, r, y);
    });
    const L = a.len / 2;
    this.gates[a.id] = [];
    this.startBoxes();
    const place = (u, v, w, h, d, kind, color, up = 0) => {
      const [x, z] = at(u, v);
      this.box(x, y + up, z, rot, w, h, d, kind, color);
    };
    // (inside a box: x runs across the runway, z along it)
    if (a.size >= 2) {
      const tx = s * (a.wid / 2 + 120), big = a.size === 3;
      strip(-L, tx - 12, L, tx + 12, 0);
      const cut = (u) => strip(u - 13, s * (a.wid / 2 - 2), u + 13, tx, 4);
      [-L + 14, -L * 0.45, L * 0.1, L * 0.55, L - 14].forEach(cut);
      const ap = big ? 900 : 330, a0 = tx + s * 40, a1 = tx + s * (big ? 420 : 250);
      strip(-ap, Math.min(a0, a1), ap, Math.max(a0, a1), 2);
      for (const u of [-ap * 0.7, 0, ap * 0.7]) strip(u - 14, tx, u + 14, a0 + s * 4, 4);
      if (a.second) {
        // the second runway has its own taxiway and a link across
        const v2 = a.second.across, u2 = a.second.along, t2 = v2 - a.second.wid / 2 - 110;
        strip(u2 - a.second.len / 2, t2 - 12, u2 + a.second.len / 2, t2 + 12, 0);
        for (const u of [u2 - a.second.len / 2 + 14, u2, u2 + a.second.len / 2 - 14]) strip(u - 13, t2, u + 13, v2 - a.second.wid / 2 + 2, 4);
        for (const u of [-300, 700]) strip(u - 13, a.wid / 2 - 2, u + 13, t2, 4);
      }
      if (big) {
        // the terminal: a long hall with two piers, each with gates
        const back = a1 + s * 30;
        place(0, back, 60, 24, 760, 4, 0xe4e7ea);
        place(0, back + s * 42, 34, 34, 300, 0, 0xc9ced3);
        for (const u of [-300, 300]) {
          place(u, a1 - s * 90, 190, 15, 34, 4, 0xe4e7ea);
          for (const du of [-1, 1]) for (const k of [0, 1]) this.gates[a.id].push([...at(u + du * 62, a1 - s * (50 + k * 90)), a.hdg + (du > 0 ? -90 : 90) + 180, 1]);
        }
        for (const u of [-760, -640, 620, 740, 860]) this.hangar(...at(u, a1 + s * 34), y, rot + (s > 0 ? Math.PI : 0), 90, 26, 80);
        for (let k = 0; k < 5; k++) place(-520 + k * 260, back + s * 190, 42, 16 + (k % 3) * 9, 90, 1 + (k % 2), k % 2 ? 0xb8b2a6 : 0xa9adb0);
        this.tower(...at(-470, back + s * 60), y, 72);
        for (const u of [-820, -700, 520, 820]) this.gates[a.id].push([...at(u, a0 + s * 90), a.hdg + (s > 0 ? 0 : 180) + 90, 2]);
      } else if (a.military) {
        for (let k = 0; k < 6; k++) this.hangar(...at(-275 + k * 110, a1 + s * 40), y, rot + (s > 0 ? Math.PI : 0), 46, 15, 52, 0x6f7257);
        place(-120, a1 + s * 130, 22, 9, 90, 1, 0x9c9480);
        place(90, a1 + s * 130, 22, 12, 70, 1, 0xa79d86);
        this.tower(...at(260, a1 + s * 120), y, 34);
        for (let k = 0; k < 6; k++) this.gates[a.id].push([...at(-275 + k * 110, a0 + s * 70), a.hdg + 90 * s + 180, 0]);
      } else {
        place(-20, a1 + s * 24, 36, 13, 210, 4, 0xe2e5e7);
        for (const u of [150, 240]) this.hangar(...at(u, a1 + s * 30), y, rot + (s > 0 ? Math.PI : 0), 60, 18, 56);
        this.tower(...at(-170, a1 + s * 40), y, 38);
        for (const u of [-90, 0, 90]) this.gates[a.id].push([...at(u, a1 - s * 60), a.hdg + 90 * s + 180, 1]);
      }
    } else {
      // a small field: one link to a little apron with sheds
      const v0 = s * (a.wid / 2 - 2), v1 = s * (a.wid / 2 + 70), v2 = s * (a.wid / 2 + 160);
      strip(-80, v0, -60, v1 + s * 2, 4);
      strip(120, v0, 140, v1 + s * 2, 4);
      strip(-130, Math.min(v1, v2), 190, Math.max(v1, v2), 2);
      place(-90, v2 + s * 14, 14, 6, 34, 2, 0xd8d2c4);
      this.hangar(...at(0, v2 + s * 24), y, rot + (s > 0 ? Math.PI : 0), 34, 11, 32, 0x8a9aa5);
      this.hangar(...at(60, v2 + s * 24), y, rot + (s > 0 ? Math.PI : 0), 34, 11, 32, 0x9c8f7c);
      this.hangar(...at(120, v2 + s * 24), y, rot + (s > 0 ? Math.PI : 0), 34, 11, 32, 0x8a9aa5);
      this.tower(...at(-120, v2 + s * 20), y, 15);
      for (const u of [-40, 40, 110]) this.gates[a.id].push([...at(u, v1 + s * 40), a.hdg + 90 * s + 180, 0]);
    }
    this.endBoxes();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, this.tarmac());
    m.position.set(a.x, y, a.z);
    m.receiveShadow = true;
    m.renderOrder = 0.5;
    this.group.add(m);
  }

  tarmac() {
    if (this.tarmacMat) return this.tarmacMat;
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    return (this.tarmacMat = addSunShadow(mat, {
      key: '-tarmac',
      uniforms: { uDigits: { value: runwayDigits() }, uWet: wet, uEye2: eye, uEyeNear: eyeNear },
      vertPars: 'attribute vec2 aUv;\nattribute vec4 aInfo;\nvarying vec2 vTm;\nvarying vec4 vTi;\nuniform vec3 uEye2;\nuniform float uEyeNear;\n',
      begin: 'vTm = aUv; vTi = aInfo;\n' + LIFT,
      fragPars: /* glsl */ `
        varying vec2 vTm; varying vec4 vTi;
        uniform sampler2D uDigits;
        uniform float uWet;
        float jvTh( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
        float jvTn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
          return mix( mix( jvTh( i ), jvTh( i + vec2( 1, 0 ) ), f.x ), mix( jvTh( i + vec2( 0, 1 ) ), jvTh( i + vec2( 1, 1 ) ), f.x ), f.y ); }
        // a stripe of half width w around 0, with soft edges as wide as a pixel
        float jvLine( float d, float w, float aa ) { return clamp( ( w - abs( d ) ) / max( aa, 0.02 ) + 0.5, 0.0, 1.0 ) * min( 1.0, 2.0 * w / max( aa, 0.02 ) ); }
      `,
      map: /* glsl */ `
        float jvKind = floor( vTi.x + 0.5 );
        vec2 jvQ = vTm; // meters from the middle: along, across
        float jvAu = fwidth( jvQ.x ), jvAv = fwidth( jvQ.y );
        float jvNo = jvTn( jvQ * 0.9 ) * 0.35 + jvTn( jvQ * vec2( 0.05, 0.16 ) ) * 0.65;
        vec3 jvAsph = vec3( 0.075, 0.077, 0.082 ) * ( 0.8 + jvNo * 0.45 );
        vec3 jvPaint = vec3( 0.72 ) * ( 0.8 + 0.3 * jvTn( jvQ * 2.3 ) );
        if ( jvKind == 1.0 ) {
          float hu = vTi.y * 0.5, hv = vTi.z * 0.5, e = hu - abs( jvQ.x ); // e: meters from the nearest end
          float v = jvQ.y, w = 0.0;
          // tyre marks where planes touch down
          jvAsph *= 1.0 - 0.55 * smoothstep( 0.0, 150.0, e ) * ( 1.0 - smoothstep( 500.0, 1000.0, e ) ) * exp( - pow( ( abs( v ) - 4.5 ) / 3.2, 2.0 ) ) * ( 0.6 + 0.6 * jvTn( vec2( jvQ.x * 0.02, v * 3.0 ) ) );
          float n1 = mod( vTi.w, 1000.0 ), n2 = floor( vTi.w / 1000.0 + 0.0005 );
          w = max( w, jvLine( abs( v ) - ( hv - 1.4 ), 0.45, jvAv ) ); // edges
          if ( e > 105.0 ) w = max( w, jvLine( v, 0.45, jvAv ) * step( fract( jvQ.x / 60.0 ), 0.6 ) ); // middle dashes
          // the piano keys at each end
          if ( e > 6.0 && e < 36.0 ) { float s = ( abs( v ) - 1.5 ) / 3.6; w = max( w, step( 0.0, s ) * step( abs( v ), hv - 2.5 ) * jvLine( fract( s ) - 0.45, 0.25, fwidth( s ) ) ); }
          // the aiming points and touchdown marks
          if ( vTi.y > 1000.0 ) {
            float big = step( 300.0, e ) * step( e, 345.0 );
            w = max( w, big * jvLine( abs( v ) - 9.0, 3.0, jvAv ) );
            for ( int k = 0; k < 3; k ++ ) { float a0 = 150.0 + float( k ) * 300.0; if ( k == 1 ) a0 = 480.0; w = max( w, step( a0, e ) * step( e, a0 + 22.0 ) * jvLine( mod( abs( v ) - 6.0, 3.0 ) - 1.5, 0.9, jvAv ) * step( 6.0, abs( v ) ) * step( abs( v ), k == 2 ? 9.0 : 12.0 ) ); }
          }
          // the number (and L / R), readable while landing
          if ( e > 46.0 && e < 94.0 ) {
            float n = jvQ.x < 0.0 ? n1 : n2, side = jvQ.x < 0.0 ? 1.0 : - 1.0, letter = floor( n / 100.0 ), num = mod( n, 100.0 );
            float along = ( e - 46.0 ) / 18.0, across = v * side / 9.0;
            float row = letter > 0.0 ? floor( ( e - 46.0 ) / 24.0 ) : 0.0; // letter first (nearer), then the number
            along = letter > 0.0 ? ( e - 46.0 - row * 24.0 ) / 20.0 : ( e - 50.0 ) / 24.0;
            float d = - 1.0, cx = 0.0;
            if ( letter > 0.0 && row < 0.5 ) { if ( abs( across ) < 0.5 ) { d = 9.0 + letter; cx = across + 0.5; } }
            else if ( abs( across ) < 1.0 ) { d = across < 0.0 ? floor( num / 10.0 ) : mod( num, 10.0 ); cx = fract( across + 1.0 ); }
            if ( d >= 0.0 && along > 0.0 && along < 1.0 ) w = max( w, textureLod( uDigits, vec2( ( d + cx ) * 80.0 / 1024.0, along ), log2( max( 1.0, max( jvAu, jvAv ) * 7.0 ) ) ).r );
          }
          jvAsph = mix( jvAsph, jvPaint, w * 0.92 );
        } else if ( jvKind == 0.0 || jvKind == 4.0 ) {
          float c = jvKind == 0.0 ? jvQ.y : jvQ.x;
          jvAsph *= 1.12;
          jvAsph = mix( jvAsph, vec3( 0.62, 0.42, 0.04 ), jvLine( c, 0.35, jvKind == 0.0 ? jvAv : jvAu ) * 0.85 );
        } else if ( jvKind == 2.0 ) {
          // concrete slabs
          vec2 s = abs( fract( jvQ / 7.5 ) - 0.5 ) * 7.5;
          float seam = max( jvLine( s.x - 3.75, 0.06, jvAu ), jvLine( s.y - 3.75, 0.06, jvAv ) );
          jvAsph = vec3( 0.3, 0.295, 0.28 ) * ( 0.82 + jvNo * 0.3 ) * ( 0.94 + 0.1 * jvTh( floor( jvQ / 7.5 ) ) ) * ( 1.0 - seam * 0.35 );
        } else jvAsph *= 0.85;
        diffuseColor.rgb = jvAsph * ( 1.0 - 0.4 * uWet );
      `,
      // rain: dark and shiny, with puddles
      rough: 'roughnessFactor = mix( roughnessFactor, mix( 0.62, 0.16, smoothstep( 0.6, 0.82, jvTn( jvQ * vec2( 0.09, 0.2 ) ) * 0.75 + jvTn( jvQ * 0.45 ) * 0.25 ) ), uWet );',
    }));
  }

  runwayLights(a, r, y) {
    const [dx, dz] = W.hdgDir(r.hdg), rx = -dz, rz = dx, hv = r.wid / 2 + 2, L = r.len / 2;
    const lamp = (u, v, c, size = 1, h = 0.6, blink = 0) => this.lamps.push([r.cx + dx * u + rx * v, y + h, r.cz + dz * u + rz * v, ...c, size, blink]);
    const white = [1, 0.93, 0.78], green = [0.15, 1, 0.45], red = [1, 0.12, 0.08], blue = [0.2, 0.4, 1];
    for (let u = -L; u <= L; u += 60) for (const s of [-1, 1]) lamp(u, s * hv, white);
    for (let v = -hv; v <= hv; v += 4) for (const s of [-1, 1]) lamp(s * (L + 4), v, green, 1.1), lamp(s * (L + 7), v, red, 0.8);
    if (a.size >= 2) for (const s of [-1, 1]) for (let k = 1; k <= 12; k++) for (const v of [-3, 0, 3]) if (heightAt(r.cx + dx * s * (L + 30 * k), r.cz + dz * s * (L + 30 * k)) > 0) lamp(s * (L + 10 + 30 * k), v, white, 1.2, 1.2 + k * 0.1, k / 13);
    if (a.size >= 2) for (let u = -L; u <= L; u += 60) for (const s of [-1, 1]) if (r === a.runways[0]) lamp(u, a.side * (a.wid / 2 + 120) + s * 13, blue, 0.6);
    // PAPI: four lamps beside the runway that show red or white: two of each = on the right path
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
      this.papis.push({ i: this.lamps.length, x: r.cx + dx * s * -(L - 320), z: r.cz + dz * s * -(L - 320), y, dx: dx * s, dz: dz * s, limit: 2.5 + k * 0.35 });
      lamp(-s * (L - 320), -s * (hv + 14 + k * 9), white, 2.2, 0.9);
    }
  }

  hangar(x, z, y, rot, w, h, d, color = 0x8f979e) {
    // a hall with a curved roof and big doors, the front facing local +x
    const key = `${w},${h},${d}`;
    this.hangarGeo ||= {};
    if (!this.hangarGeo[key]) {
      const sh = new THREE.Shape();
      sh.moveTo(-w / 2, 0);
      sh.lineTo(-w / 2, h * 0.55);
      sh.quadraticCurveTo(-w * 0.3, h, 0, h);
      sh.quadraticCurveTo(w * 0.3, h, w / 2, h * 0.55);
      sh.lineTo(w / 2, 0);
      this.hangarGeo[key] = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -d / 2).rotateY(Math.PI / 2);
    }
    this.hangarMat ||= {};
    this.hangarMat[color] ||= addSunShadow(new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.25 }), {
      key: '-hangar',
      vertPars: 'varying vec3 vHp;\nvarying vec3 vHn;\n', begin: 'vHp = position; vHn = normal;\n', fragPars: 'varying vec3 vHp;\nvarying vec3 vHn;\n',
      map: 'float jvRib = abs( vHn.x ) > 0.5 ? vHp.z : vHp.x; diffuseColor.rgb *= 0.88 + 0.12 * smoothstep( 0.3, 0.7, abs( fract( jvRib / 1.2 ) - 0.5 ) * 2.0 );\n if ( vHn.x > 0.5 && abs( vHp.z ) < ' + (0.42 * 1).toFixed(2) + ' * ' + w.toFixed(1) + ' && vHp.y < ' + (h * 0.62).toFixed(1) + ' ) diffuseColor.rgb *= 0.35 + 0.1 * step( 0.96, fract( vHp.z / 6.0 ) );',
    });
    this.mesh(this.hangarGeo[key], this.hangarMat[color], x, y, z, rot);
    this.solids.add(x, z, rot, d, w, y + h);
  }

  tower(x, z, y, h) {
    const g = new THREE.CylinderGeometry(h * 0.045 + 1, h * 0.065 + 1.5, h * 0.82, 12).translate(0, h * 0.41, 0);
    this.mesh(g, MAT.white, x, y, z);
    this.mesh(new THREE.CylinderGeometry(h * 0.085 + 2.4, h * 0.06 + 1.5, h * 0.05 + 1, 12).translate(0, h * 0.84, 0), MAT.grey, x, y, z);
    this.mesh(new THREE.CylinderGeometry(h * 0.1 + 2.8, h * 0.08 + 2.4, h * 0.07 + 2, 12).translate(0, h * 0.92, 0), MAT.glass, x, y, z);
    this.mesh(new THREE.CylinderGeometry(h * 0.09 + 2.4, h * 0.1 + 3, 0.9, 12).translate(0, h * 0.97 + 1, 0), MAT.white, x, y, z);
    this.mesh(new THREE.CylinderGeometry(0.12, 0.2, 7, 5).translate(0, h + 4, 0), MAT.steel, x, y, z);
    this.lamps.push([x, y + h + 8, z, 1, 0.1, 0.05, 2.5, 2]);
    this.solids.add(x, z, 0, h * 0.2 + 4, h * 0.2 + 4, y + h + 3);
  }

  // ---- the city and the towns ----
  town(t) {
    const r = rng(hash(Math.round(t.x), Math.round(t.z), 3)), city = t.kind === 'city';
    const probe = W.townGrid(t, t.x, t.z), B = probe.B, w = probe.w, a = probe.a, c = Math.cos(a), s = Math.sin(a), rot = -a;
    const n = Math.ceil(t.r / B) + 1, houses = [];
    this.startBoxes();
    const WALL = { town: [0xcfc4ae, 0xb9a88e, 0xd9d3c6, 0xa88f78, 0xc4b7a3], alpine: [0xb79b78, 0xd8cdb9, 0x9c7b58], arctic: [0xa8433a, 0x3f6d8c, 0xd1b04a, 0xd9dcde], desert: [0xc79f73, 0xd6b48a, 0xb98a5f], tropical: [0xe6dcc2, 0xcfe0dc, 0xe9c9a8, 0xf0ead8], city: [0xb7ada0, 0xa39a90, 0xc9c4bb, 0x8f8a84] }[t.kind];
    const ROOF = { town: [0x8a4a34, 0x6e4636, 0x55504c], alpine: [0x4a3b30, 0x5a4a3c], arctic: [0x3a3f45, 0x5a2f2b], desert: [0xa87b52], tropical: [0x9a5a44, 0x6d7f7a], city: [0x5a5652] }[t.kind];
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const u0 = i * B + w, v0 = j * B + w, size = B - w, mu = u0 + size / 2, mv = v0 + size / 2;
      const mx = t.x + mu * c - mv * s, mz = t.z + mu * s + mv * c, d = Math.hypot(mu, mv) / t.r;
      const y = heightAt(mx, mz);
      if (d > 1.02 || y < 3 || (land.kind[Math.round((mz + W.MAP_HALF) / 32) * W.MAP_N + Math.round((mx + W.MAP_HALF) / 32)] & 8)) continue;
      if (Math.abs(heightAt(mx + size / 2, mz) - heightAt(mx - size / 2, mz)) > 22) continue;
      const inWay = W.approach(mx, mz);
      if (inWay && inWay.side < 130 + inWay.out * 0.05) continue;
      if (city && d < 0.86) {
        if (r() < 0.07) continue; // a park
        // skyscrapers in the middle, lower blocks towards the edge; one or a few per block
        const core = Math.pow(Math.max(0, 1 - d * 1.35), 1.4), parts = r() < 0.4 + core * 0.4 ? 1 : 4;
        for (let k = 0; k < parts; k++) {
          const bw = (parts === 1 ? size * (0.6 + r() * 0.25) : size * (0.34 + r() * 0.1)), bd = parts === 1 ? size * (0.6 + r() * 0.25) : size * (0.34 + r() * 0.1);
          const lu = mu + (parts === 1 ? 0 : (k & 1 ? 1 : -1) * size * 0.25), lv = mv + (parts === 1 ? 0 : (k >> 1 ? 1 : -1) * size * 0.25);
          const x = t.x + lu * c - lv * s, z = t.z + lu * s + lv * c, g = heightAt(x, z);
          const h = 12 + r() * 22 + core * (60 + r() * r() * 260) * (parts === 1 ? 1 : 0.55);
          const glassy = h > 70 ? r() < 0.7 : r() < 0.15, kind = glassy ? 0 : r() < 0.6 ? 1 : 2;
          const color = glassy ? [0x5b6f7e, 0x46606a, 0x7a8791, 0x8a7f70][Math.floor(r() * 4)] : WALL[Math.floor(r() * WALL.length)];
          this.box(x, g - 4, z, rot, bw, h + 4, bd, kind, color);
          if (h > 95) {
            const h2 = h * (0.12 + r() * 0.25); // a narrower top
            this.box(x, g + h, z, rot, bw * 0.62, h2, bd * 0.62, kind, color);
            if (r() < 0.5) this.mesh(new THREE.CylinderGeometry(0.4, 1, h * 0.18, 6).translate(0, h * 0.09, 0), MAT.steel, x, g + h + h2, z);
            this.lamps.push([x, g + h + h2 + (h > 150 ? h * 0.18 : 2), z, 1, 0.1, 0.05, 3, 2]);
          }
        }
      } else {
        // houses along the streets, now and then a bigger hall or flats
        if (r() < 0.12) {
          const h = 7 + r() * 9;
          this.box(mx, y - 4, mz, rot, size * 0.5, h + 4, size * 0.62, r() < 0.5 ? 3 : 2, WALL[Math.floor(r() * WALL.length)]);
          continue;
        }
        const m = city ? 4 : 3, step = size / m;
        for (let q = 0; q < m; q++) for (let p = 0; p < m; p++) {
          if ((p > 0 && p < m - 1 && q > 0 && q < m - 1) || r() < 0.22) continue;
          const lu = u0 + (p + 0.5) * step + (r() - 0.5) * 4, lv = v0 + (q + 0.5) * step + (r() - 0.5) * 4;
          const x = t.x + lu * c - lv * s, z = t.z + lu * s + lv * c;
          houses.push([x, heightAt(x, z), z, rot + (r() < 0.5 ? 0 : Math.PI / 2) + (r() - 0.5) * 0.12, 8 + r() * 5, 4.5 + r() * 3.5, 10 + r() * 6, WALL[Math.floor(r() * WALL.length)], ROOF[Math.floor(r() * ROOF.length)]]);
        }
      }
    }
    this.endBoxes();
    if (houses.length) this.houses(houses, t.kind === 'desert');
    // a church or a town hall in the middle
    if (!city) {
      const y = heightAt(t.x + 20, t.z + 20), h = 26;
      this.mesh(new THREE.BoxGeometry(8, h, 8).translate(0, h / 2, 0), MAT.white, t.x + 20, y - 1, t.z + 20, rot);
      this.mesh(new THREE.ConeGeometry(6.6, 14, 4).rotateY(Math.PI / 4).translate(0, h + 7, 0), MAT.dark, t.x + 20, y - 1, t.z + 20, rot);
      this.solids.add(t.x + 20, t.z + 20, rot, 8, 8, y + h + 8);
    }
  }
  houses(list, flat) {
    // walls and a pitched roof in one shape; the roof part takes the second colour
    if (!this.houseGeo) {
      const P = [], N2 = [], R = [], I = [];
      const quad = (a, b, c, d, roof) => {
        const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize(), o = P.length / 3;
        for (const v of [a, b, c, d]) P.push(v.x, v.y, v.z), N2.push(n.x, n.y, n.z), R.push(roof);
        I.push(o, o + 1, o + 2, o, o + 2, o + 3);
      };
      const V = (x, y, z) => new THREE.Vector3(x, y, z), e = 0.56, k = 0.54;
      quad(V(-0.5, -0.4, 0.5), V(0.5, -0.4, 0.5), V(0.5, 0.6, 0.5), V(-0.5, 0.6, 0.5), 0);
      quad(V(0.5, -0.4, -0.5), V(-0.5, -0.4, -0.5), V(-0.5, 0.6, -0.5), V(0.5, 0.6, -0.5), 0);
      quad(V(0.5, -0.4, 0.5), V(0.5, -0.4, -0.5), V(0.5, 0.6, -0.5), V(0.5, 0.6, 0.5), 0);
      quad(V(-0.5, -0.4, -0.5), V(-0.5, -0.4, 0.5), V(-0.5, 0.6, 0.5), V(-0.5, 0.6, -0.5), 0);
      for (const s of [1, -1]) quad(V(-0.5 * s, 0.6, 0.5 * s), V(0.5 * s, 0.6, 0.5 * s), V(0, 1.1, 0.5 * s), V(0, 1.1, 0.5 * s), 0);
      quad(V(e, k, k), V(e, k, -k), V(0, 1.14, -k), V(0, 1.14, k), 1);
      quad(V(-e, k, -k), V(-e, k, k), V(0, 1.14, k), V(0, 1.14, -k), 1);
      this.houseGeo = { P, N2, R, I };
      this.houseMat = addSunShadow(new THREE.MeshStandardMaterial({ roughness: 0.88, side: THREE.DoubleSide }), {
        key: '-house',
        uniforms: { uNightGlow: nightGlow },
        vertPars: 'attribute float aRoof;\nattribute vec3 aRoofCol;\nattribute vec3 aSize;\nvarying float vRoof;\nvarying vec3 vRoofCol;\nvarying vec3 vHp;\nvarying vec3 vHn;\nvarying float vHr;\n',
        begin: 'vRoof = aRoof; vRoofCol = aRoofCol; vHp = position * aSize; vHn = normal; vHr = fract( instanceMatrix[ 3 ].x * 0.37 + instanceMatrix[ 3 ].z * 0.71 );\n',
        fragPars: 'varying float vRoof;\nvarying vec3 vRoofCol;\nvarying vec3 vHp;\nvarying vec3 vHn;\nvarying float vHr;\nuniform float uNightGlow;\nfloat jvLitH;\n',
        map: /* glsl */ `
          jvLitH = 0.0;
          if ( vRoof > 0.5 ) diffuseColor.rgb = vRoofCol * ( 0.85 + 0.15 * step( 0.25, fract( vHp.y * 2.2 ) ) );
          else {
            vec2 p = vec2( abs( vHn.x ) > 0.5 ? vHp.z : vHp.x, vHp.y ) / vec2( 3.1, 2.8 ), f = fract( p );
            float w = step( 0.3, f.x ) * step( f.x, 0.7 ) * step( 0.35, f.y ) * step( f.y, 0.8 );
            float aa = max( fwidth( p.x ), fwidth( p.y ) );
            w = mix( w, 0.16, smoothstep( 0.3, 0.8, aa ) );
            diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.05, 0.07, 0.09 ), w );
            jvLitH = w * step( 0.6, fract( vHr * 7.0 + floor( p.x ) * 0.37 + floor( p.y ) * 0.61 ) );
          }`,
        emissive: 'totalEmissiveRadiance += jvLitH * uNightGlow * vec3( 1.0, 0.68, 0.28 ) * 0.75;',
      });
    }
    const n = list.length, g = new THREE.BufferGeometry(), G = this.houseGeo;
    g.setAttribute('position', new THREE.Float32BufferAttribute(G.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(G.N2, 3));
    g.setAttribute('aRoof', new THREE.Float32BufferAttribute(G.R, 1));
    g.setIndex(G.I);
    const mesh = new THREE.InstancedMesh(g, this.houseMat, n), rc = new Float32Array(n * 3), sz = new Float32Array(n * 3);
    list.forEach(([x, y, z, rot, w, h, d, wall, roof], i) => {
      mesh.setMatrixAt(i, m4.compose(v3.set(x, y, z), q4.setFromAxisAngle(UP, rot), s3.set(w, flat ? h * 0.75 : h, d)));
      mesh.setColorAt(i, col.set(wall));
      col.set(roof).toArray(rc, i * 3);
      sz.set([w, h, d], i * 3);
      this.solids.add(x, z, rot, w, d, y + h);
    });
    g.setAttribute('aRoofCol', new THREE.InstancedBufferAttribute(rc, 3));
    g.setAttribute('aSize', new THREE.InstancedBufferAttribute(sz, 3));
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  // ---- landmarks and moving things ----
  landmarks() {
    // lighthouses
    for (const l of W.LANDMARKS.filter((l) => l.light)) {
      // on the highest spot nearby, close to the sea
      let best = [l.x, l.z, -1];
      for (let a = 0; a < 40; a++) {
        const x = l.x + Math.cos(a * 2.4) * a * 22, z = l.z + Math.sin(a * 2.4) * a * 22, h = heightAt(x, z);
        const byRunway = W.AIRPORTS.some((q) => { const [dx, dz] = W.hdgDir(q.hdg), u = (x - q.x) * dx + (z - q.z) * dz, v = (x - q.x) * -dz + (z - q.z) * dx; return Math.abs(u) < q.len / 2 + 1500 && Math.abs(v) < 330; });
        if (h > best[2] && h < 120 && !byRunway) best = [x, z, h];
      }
      const [x, z, y] = best, h = 34;
      l.x = x;
      l.z = z;
      this.mesh(new THREE.CylinderGeometry(2.6, 4.4, h, 16).translate(0, h / 2, 0), MAT.white, x, y - 1, z);
      for (const k of [0.25, 0.6]) this.mesh(new THREE.CylinderGeometry(3.9 - k * 1.6, 4.25 - k * 1.8, h * 0.16, 16).translate(0, h * (k + 0.08), 0), MAT.red, x, y - 1, z);
      this.mesh(new THREE.CylinderGeometry(3.6, 3.6, 0.8, 16).translate(0, h, 0), MAT.dark, x, y - 1, z);
      this.mesh(new THREE.CylinderGeometry(2, 2, 3.6, 12).translate(0, h + 2, 0), MAT.glass, x, y - 1, z);
      this.mesh(new THREE.ConeGeometry(2.7, 2.6, 12).translate(0, h + 5, 0), MAT.red, x, y - 1, z);
      this.lamps.push([x, y + h + 1.5, z, 1, 0.92, 0.7, 9, 3]);
      this.solids.add(x, z, 0, 7, 7, y + h + 6);
    }
    // the wind farm
    const wf = W.LANDMARKS.find((l) => l.id === 'windfarm'), blade = this.bladeGeo();
    for (let k = 0; k < 14; k++) {
      const x = wf.x + ((k % 5) - 2) * 430 + (k % 2) * 120, z = wf.z + (Math.floor(k / 5) - 1) * 620, y = heightAt(x, z);
      if (y < 3) continue;
      this.turbine(x, y, z, blade);
    }
    for (const [x, z] of [[15200, 9200], [15900, 9600], [16500, 10100], [17000, 10700], [17500, 11300], [18000, 11900]]) this.turbine(x, 0, z, blade); // out at sea
    // ships and sailing boats on their routes, balloons over the farmland
    this.ships();
    this.balloons();
  }
  bladeGeo() {
    const sh = new THREE.Shape();
    sh.moveTo(-1, 0);
    sh.quadraticCurveTo(-2.4, 8, -0.4, 52);
    sh.lineTo(0.35, 52);
    sh.quadraticCurveTo(1.2, 12, 1, 0);
    const one = new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false, curveSegments: 5 }), P = [], N3 = [];
    for (let k = 0; k < 3; k++) {
      const g = one.clone().rotateZ((k * Math.PI * 2) / 3);
      P.push(...g.attributes.position.array);
      N3.push(...g.attributes.normal.array);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N3, 3));
    return g;
  }
  turbine(x, y, z, blade) {
    const h = 92;
    this.mesh(new THREE.CylinderGeometry(1.5, 3, h + 6, 10).translate(0, h / 2 - 3, 0), MAT.white, x, y, z);
    this.mesh(new THREE.BoxGeometry(4, 4, 11).translate(0, h, -1), MAT.white, x, y, z, -0.6);
    const rot = this.mesh(blade, MAT.white, x, y + h, z);
    rot.rotation.set(0, -0.6, Math.random() * 6);
    rot.rotation.order = 'YXZ';
    rot.position.add(v3.set(Math.sin(-0.6) * 5.5, 0, Math.cos(-0.6) * 5.5));
    this.spinners.push(rot);
    this.lamps.push([x, y + h + 3, z, 1, 0.1, 0.05, 2.5, 2]);
    this.solids.add(x, z, 0, 8, 8, y + h + 3);
    this.solids.add(rot.position.x, rot.position.z, -0.6, 100, 3, y + h + 50, y + h - 50);
  }
  // the foam a big ship leaves behind: a bright churned strip, and two waves spreading out from the bow
  wake() {
    if (!this.wakeMesh) {
      const W2 = 256, H2 = 1024, c = document.createElement('canvas'), g = c.getContext('2d'), r = rng(77);
      c.width = W2;
      c.height = H2;
      const dab = (x, y, s, a) => {
        const q = g.createRadialGradient(x, y, 0, x, y, s);
        q.addColorStop(0, `rgba(255,255,255,${a})`);
        q.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = q;
        g.fillRect(x - s, y - s, s * 2, s * 2);
      };
      // (the picture is 200 m wide and 900 m long; the ship covers the first 210 m)
      const X = W2 / 200, Y = H2 / 900;
      for (let i = 0; i < 2300; i++) {
        const m = 200 + Math.pow(r(), 1.7) * 680, old = (m - 200) / 680; // the strip behind the propeller
        dab(W2 / 2 + (r() + r() - 1) * (11 + old * 20) * X, m * Y, 1.5 + r() * 4, 0.34 * Math.pow(1 - old, 1.3));
      }
      for (let i = 0; i < 2600; i++) {
        const m = 8 + Math.pow(r(), 1.4) * 800, old = m / 808, out = 6 + Math.min(m, 40) * 0.28 + m * 0.095, k = r() < 0.5 ? -1 : 1;
        dab(W2 / 2 + k * (out + (r() - 0.6) * (4 + old * 26)) * X, m * Y, 1.3 + r() * 3.2, 0.34 * Math.pow(1 - old, 2));
      }
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      const mat = addSunShadow(new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), {
        key: '-wake', uniforms: { uEye2: eye, uEyeNear: eyeNear }, vertPars: 'uniform vec3 uEye2;\nuniform float uEyeNear;\n', begin: LIFT,
      });
      // the bow is at z = -105, and the foam lies just over the waves
      const geo = new THREE.PlaneGeometry(200, 900, 4, 24).rotateX(-Math.PI / 2).translate(0, 0.9, 345);
      this.wakeMesh = new THREE.Mesh(geo, mat);
      this.wakeMesh.renderOrder = 1;
    }
    return this.wakeMesh.clone();
  }
  ships() {
    const hull = (L, B, H2) => {
      const sh = new THREE.Shape();
      sh.moveTo(-B / 2, -L / 2);
      sh.lineTo(-B / 2, L * 0.33);
      sh.quadraticCurveTo(-B / 2, L * 0.45, 0, L / 2);
      sh.quadraticCurveTo(B / 2, L * 0.45, B / 2, L * 0.33);
      sh.lineTo(B / 2, -L / 2);
      return new THREE.ExtrudeGeometry(sh, { depth: H2, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2).rotateY(0);
    };
    const cargoHull = hull(210, 30, 16), CONT = [0xa8432f, 0x2f5d86, 0x4d7a4d, 0xb58a35, 0x8a8f94];
    const cargo = () => {
      const g = new THREE.Group(), add = (geo, mat, x, y, z) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        g.add(m);
      };
      add(cargoHull, MAT.dark, 0, -4, 0);
      add(new THREE.BoxGeometry(29, 1, 150), MAT.red, 0, 12.2, 5);
      add(new THREE.BoxGeometry(26, 24, 14), MAT.white, 0, 24, 88);
      add(new THREE.BoxGeometry(6, 9, 6), MAT.red, 0, 40, 92);
      const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(11, 2.6, 12), addSunShadow(new THREE.MeshStandardMaterial({ roughness: 0.7 })), 9 * 2 * 4);
      let i = 0;
      for (let z = 0; z < 9; z++) for (let x = 0; x < 2; x++) for (let y = 0; y < 4; y++) {
        const on = y < 2 + (hash(z, x, 7) % 3);
        boxes.setMatrixAt(i, m4.makeTranslation((x - 0.5) * 12, on ? 14.2 + y * 2.7 : -50, -66 + z * 15));
        boxes.setColorAt(i++, col.set(CONT[hash(z, x * 4 + y, 9) % 5]));
      }
      boxes.computeBoundingSphere();
      g.add(boxes);
      g.userData.size = [30, 210, 40];
      g.add(this.wake());
      return g;
    };
    const sailHull = hull(12, 3.6, 1.8);
    const sail = () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(sailHull, MAT.white));
      const tri = new THREE.BufferGeometry();
      tri.setAttribute('position', new THREE.Float32BufferAttribute([0, 2.6, 4.5, 0, 2.6, -0.8, 0, 17, -0.6, 0, 2.4, -1.2, 0, 2.4, -5.4, 0, 14, -1.2], 3));
      tri.computeVertexNormals();
      g.add(new THREE.Mesh(tri, plain(0xf4f2ec, 0.8, 0, { side: THREE.DoubleSide })));
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 17, 5).translate(0, 9.5, -1), MAT.steel));
      return g;
    };
    const route = (make, pts, speed, off) => {
      const g = make(), line = W.smoothLine(pts.map((p) => [p[0] * 1000, p[1] * 1000]), 120);
      this.group.add(g);
      this.movers.push({ g, line, speed, at: off * line.length, ship: true });
    };
    route(cargo, [[21, 2.4], [24, -3], [18, -11], [11, -19], [2, -18.5], [-8, -19], [-14, -14], [-20, -8], [-26, -2], [-25, 8], [-12, 16.5], [1, 18.5], [11, 15], [19, 8], [21, 2.4]], 24, 0.02);
    route(cargo, [[21, 2.4], [24, -3], [18, -11], [11, -19], [2, -18.5], [-8, -19], [-14, -14], [-20, -8], [-26, -2], [-25, 8], [-12, 16.5], [1, 18.5], [11, 15], [19, 8], [21, 2.4]], 21, 0.55);
    route(cargo, [[1.6, -17], [1.9, -14.4], [0.75, -12.2], [0.9, -10.2], [-0.7, -8.5], [-0.6, -7], [-0.9, -8.7], [0.7, -10.4], [0.5, -12.4], [1.7, -14.6], [1.6, -17]], 14, 0.28);
    for (let k = 0; k < 14; k++) {
      const [cx, cz] = k < 6 ? [16.2, 2.1] : k < 11 ? [21, 20.4] : [-0.2, 16.2], a = k * 1.9, R = 0.35 + (k % 4) * 0.22;
      route(sail, Array.from({ length: 9 }, (_, i) => [cx + Math.cos(a + (i / 8) * Math.PI * 2) * R * 1.3, cz + Math.sin(a + (i / 8) * Math.PI * 2) * R * 0.5]), 3, k / 14);
    }
  }
  balloons() {
    const COL = [[0xc8402f, 0xf1e2c4], [0x2d5f8f, 0xe9e4d8], [0xd98a2b, 0x7a2b2b], [0x3f7a5a, 0xf0ead8]];
    const pts = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18, y = t * 22;
      pts.push(new THREE.Vector2(t < 0.3 ? 1.6 + (t / 0.3) * 5.4 : 8.6 * Math.sqrt(Math.max(0, 1 - ((t - 0.56) / 0.44) ** 2)) * (t < 0.56 ? 0.92 + 0.08 * ((t - 0.3) / 0.26) : 1), y));
    }
    const env = new THREE.LatheGeometry(pts, 24);
    COL.forEach((c, k) => {
      const g = new THREE.Group(), geo = env.clone().toNonIndexed(), P = geo.attributes.position, C = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i += 3) {
        const a = Math.atan2(P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2), P.getX(i) + P.getX(i + 1) + P.getX(i + 2));
        col.set(c[Math.floor(((a + Math.PI) / (Math.PI * 2)) * 12 + 1e-3) % 2]);
        for (let q = 0; q < 3; q++) col.toArray(C, (i + q) * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
      g.add(new THREE.Mesh(geo, plain(0xffffff, 0.7, 0, { vertexColors: true, side: THREE.DoubleSide })));
      const basket = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 2.2), plain(0x6d4a2c));
      basket.position.y = -5;
      g.add(basket);
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 5.4, 4), MAT.dark);
        rope.position.set(x * 1.2, -1.8, z * 1.2);
        g.add(rope);
      }
      this.group.add(g);
      this.movers.push({ g, balloon: true, x: [-3200, 1500, -9000, 7600][k], z: [6900, 6000, 1500, 1300][k], h: 260 + k * 90, r: 13 });
    });
  }

  // all the lamps as one cloud of glowing dots
  makeLamps() {
    const n = this.lamps.length, P = new Float32Array(n * 3), C = new Float32Array(n * 3), I = new Float32Array(n * 2);
    this.lamps.forEach((l, i) => (P.set(l.slice(0, 3), i * 3), C.set(l.slice(3, 6), i * 3), I.set(l.slice(6, 8), i * 2)));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(C, 3));
    g.setAttribute('aInfo', new THREE.BufferAttribute(I, 2));
    this.lampMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uScale: { value: 700 }, uTime: { value: 0 }, uNightGlow: nightGlow },
      vertexShader: /* glsl */ `
        attribute vec3 aCol; attribute vec2 aInfo;
        uniform float uScale, uTime, uNightGlow;
        varying vec3 vC; varying float vBig;
        void main() {
          vec4 mv = modelViewMatrix * vec4( position, 1.0 );
          gl_Position = projectionMatrix * mv;
          float d = max( 1.0, - mv.z ), on = 1.0;
          if ( aInfo.y > 2.5 ) on = 0.15 + pow( max( 0.0, cos( uTime * 1.1 + position.x ) ), 24.0 ); // lighthouse
          else if ( aInfo.y > 1.5 ) on = step( 0.5, fract( uTime * 0.6 + position.x * 0.013 ) ); // red blinkers
          else if ( aInfo.y > 0.0 ) on = 0.45 + 1.6 * smoothstep( 0.12, 0.0, abs( fract( uTime * 0.9 ) - ( 1.0 - aInfo.y ) ) ); // running lights to the runway
          float px = aInfo.x * uScale / d;
          float lit = mix( 0.5, 1.0, uNightGlow );
          vC = aCol * on * lit * min( 1.0, px / 1.1 ) * ( 1.0 - smoothstep( 9000.0, mix( 11000.0, 26000.0, uNightGlow ), d ) ) * mix( 1.4, 1.1, uNightGlow );
          gl_PointSize = clamp( px, 1.6, mix( 7.0, 16.0, uNightGlow ) ) * ( aInfo.x > 5.0 ? 2.0 : 1.0 ) * 1.6;
          vBig = smoothstep( 5.0, 16.0, gl_PointSize );
          gl_Position.z -= 0.00002 * gl_Position.w;
        }`,
      fragmentShader: 'varying vec3 vC; varying float vBig; void main() { vec2 c = gl_PointCoord * 2.0 - 1.0; float r = dot( c, c ); if ( r > 1.0 ) discard; float a = ( 1.0 - r ); gl_FragColor = vec4( vC * mix( a * a + smoothstep( 0.25, 0.0, r ) * 1.5, a * a * a * exp( - 11.0 * r ) * 2.6 + a * a * 0.05, vBig ), 1.0 ); }',
    });
    this.lampPoints = new THREE.Points(g, this.lampMat);
    this.lampPoints.frustumCulled = false;
    this.lampPoints.renderOrder = 3;
    this.scene.add(this.lampPoints);
  }

  update(dt, time, camera, height) {
    eye.value.copy(camera.position);
    eyeNear.value = camera.near;
    for (const s of this.spinners) s.rotation.z -= dt * 1.1;
    for (const m of this.movers) {
      if (m.balloon) {
        m.g.position.set(m.x + Math.sin(time * 0.011 + m.z) * 420, m.h + Math.sin(time * 0.05 + m.x) * 25, m.z + Math.cos(time * 0.008 + m.x) * 420);
        m.g.rotation.y = time * 0.02;
        continue;
      }
      const L = m.line, i = Math.floor(m.at) % (L.length - 1), f = m.at % 1, a = L[i], b = L[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      m.at = (m.at + (dt * m.speed) / Math.max(1, len)) % (L.length - 1);
      m.g.position.set(a[0] + (b[0] - a[0]) * f, Math.sin(time * 0.7 + i) * 0.25, a[1] + (b[1] - a[1]) * f);
      const want = Math.atan2(-(b[0] - a[0]), -(b[1] - a[1]));
      let d = want - m.g.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      m.g.rotation.y += d * Math.min(1, dt * 0.5) + (Math.abs(d) > 1.5 && dt === 0 ? d : 0);
    }
    const u = this.lampMat.uniforms;
    u.uTime.value = time % 1000;
    u.uScale.value = (height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) * 0.9;
    // PAPI colours, from where you are
    const C = this.lampPoints.geometry.attributes.aCol;
    let changed = false;
    for (const p of this.papis) {
      const dx = camera.position.x - p.x, dz = camera.position.z - p.z, d = Math.hypot(dx, dz);
      if (d > 12000) continue;
      const white = (Math.atan2(camera.position.y - p.y, d) * 180) / Math.PI > p.limit;
      if (p.white !== white) {
        p.white = white;
        C.setXYZ(p.i, 1, white ? 0.95 : 0.06, white ? 0.85 : 0.03);
        changed = true;
      }
    }
    if (changed) C.needsUpdate = true;
  }

  // does a plane at p run into something? (moving things too)
  hits(p, r = 3, h = 2) {
    if (this.solids.hits(p, r, h)) return true;
    for (const m of this.movers) {
      const q = m.g.position, dx = p.x - q.x, dz = p.z - q.z;
      if (m.balloon) {
        if (dx * dx + dz * dz < (m.r + r) ** 2 && p.y > q.y - 7 && p.y < q.y + 24) return true;
      } else if (m.g.userData.size && dx * dx + dz * dz < 14000 && p.y < 34) {
        const a = m.g.rotation.y, lx = dx * Math.cos(a) - dz * Math.sin(a), lz = dx * Math.sin(a) + dz * Math.cos(a);
        if (Math.abs(lx) < 15 + r && Math.abs(lz) < 105 + r) return true;
      }
    }
    return false;
  }
}
