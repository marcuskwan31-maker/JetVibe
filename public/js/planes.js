// The planes: loads the models made by tools/blender/planes.py, gives them paint, and moves
// their parts (wheels, flaps, rudders, fans, propellers, engine flames, lights).
// Nose = -z, up = +y, right wing = +x, meters, (0, 0, 0) = where it balances.
import * as THREE from 'three';
import { afterClouds, NEAR } from './effects.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { addSunShadow } from './materials.js';
import { byId, paintsFor } from './fleet.js';
import { makeLivery } from './liveries.js';

// how the plain parts look: colour, roughness, metal
const HARD = {
  metal: [0x9a9da1, 0.32, 0.9], dark: [0x14161a, 0.75, 0.1], tire: [0x17181a, 0.9, 0], fan: [0x3a3f46, 0.38, 0.85], hot: [0x4b4138, 0.5, 0.8],
  strut: [0xb4b9be, 0.42, 0.6], prop: [0x1b1c1e, 0.45, 0.1], interior: [0x2c3036, 0.8, 0],
};
const TEXTURED = /^(fuselage|sponsons|canopy|hump|fin|ctl_rudder|winglet|dorsal)/;
const ANIMATED = /^(ctl_|gear_|spin_|prop_|swing_|tilt_)/;

// ---------- loading ----------
const loader = new GLTFLoader();
const kits = new Map();
export function loadPlane(id) {
  if (!kits.has(id)) kits.set(id, loader.loadAsync(`planes/${id}.glb`).then((g) => makeKit(id, g.scene)));
  return kits.get(id);
}

// turn the model into a few pieces: one for everything that never moves, and one per moving part
function makeKit(id, scene) {
  scene.updateMatrixWorld(true);
  const root = scene.getObjectByName('plane') || scene.children[0], cg = root.userData.cg;
  const pieces = new Map(); // part name -> { body: [], hard: [], glass: [] }
  const spots = {}, parts = {};
  const inv = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), c = new THREE.Color();
  const box = { d0: 0, d1: root.userData.length, z0: 1e9, z1: -1e9 };
  root.children.forEach((node) => {
    const name = node.name;
    if (/^(exhaust|tip_|eye|light|drop|winch$|hook$)/.test(name)) return void (spots[name] = node.position.clone());
    const moves = ANIMATED.test(name), key = moves ? name : 'static';
    if (moves) parts[name] = { pos: node.position.clone(), quat: node.quaternion.clone(), r: node.userData.r };
    if (!pieces.has(key)) pieces.set(key, { body: [], hard: [], glass: [] });
    if (moves) inv.copy(node.matrixWorld).invert();
    else inv.identity();
    node.traverse((o) => {
      if (!o.isMesh) return;
      const mat = o.material.name.replace(/\.\d+$/, ''), src = o.geometry, n = src.attributes.position.count;
      const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), rest = new Float32Array(n * 3), col = new Float32Array(n * 3), aM = new Float32Array(n * 3);
      const toRoot = o.matrixWorld, toPart = inv.clone().multiply(o.matrixWorld);
      const ao = src.attributes.color, P = src.attributes.position, N = src.attributes.normal;
      const kind = mat === 'glass' ? 'glass' : HARD[mat] ? 'hard' : 'body';
      const tex = kind === 'body' && TEXTURED.test(name) ? 1 : 0;
      const slot = mat === 'belly' ? 2 : /^(eng|pyl|spat|strut_|leg_)/.test(name) ? 3 : tex || mat === 'skin' ? 0 : 1;
      const h = HARD[mat];
      if (h) c.set(h[0]);
      nm.getNormalMatrix(toPart);
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(toRoot).toArray(rest, i * 3);
        if (tex) (box.z0 = Math.min(box.z0, v.y)), (box.z1 = Math.max(box.z1, v.y)), (box.d1 = Math.max(box.d1, v.z + cg));
        v.fromBufferAttribute(P, i).applyMatrix4(toPart).toArray(pos, i * 3);
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize().toArray(nor, i * 3);
        const a = ao ? ao.getX(i) : 1;
        if (h) col.set([c.r * a, c.g * a, c.b * a], i * 3), aM.set([h[1], h[2], mat === 'hot' ? 1 : 0], i * 3);
        else col.set([a, a, a], i * 3), aM.set([tex, slot, 0], i * 3);
      }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setAttribute('aM', new THREE.BufferAttribute(aM, 3));
      g.setAttribute('aP', new THREE.BufferAttribute(rest, 3));
      const idx = src.index ? Array.from(src.index.array) : Array.from({ length: n }, (_, i) => i);
      g.setIndex(idx);
      pieces.get(key)[kind].push(g);
    });
  });
  const geos = {};
  for (const [key, k] of pieces) {
    geos[key] = {};
    for (const kind of ['body', 'hard', 'glass']) if (k[kind].length) geos[key][kind] = k[kind].length > 1 ? mergeGeometries(k[kind]) : k[kind][0];
  }
  box.z0 -= 0.02;
  box.z1 += 0.05;
  return { id, spec: byId[id], geos, parts, spots, box, cg, length: root.userData.length, span: root.userData.span, bottom: root.userData.bottom };
}

// ---------- materials ----------
const NOISE = /* glsl */ `
  float jvH3( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
  float jvN3( vec3 p ) {
    vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( mix( jvH3( i ), jvH3( i + vec3( 1, 0, 0 ) ), f.x ), mix( jvH3( i + vec3( 0, 1, 0 ) ), jvH3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
      mix( mix( jvH3( i + vec3( 0, 0, 1 ) ), jvH3( i + vec3( 1, 0, 1 ) ), f.x ), mix( jvH3( i + vec3( 0, 1, 1 ) ), jvH3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
  }`;
export const cabinLight = { value: 0 }; // 1 at night: the windows are lit

const liveries = new Map();
function livery(kit, paint) {
  const key = kit.id + paint.id;
  if (!liveries.has(key)) liveries.set(key, makeLivery(kit.id, paint, kit.box, !matchMedia('(pointer: coarse)').matches));
  return liveries.get(key);
}

const paints = new Map(), living = new Set();
// Every paint job is a big picture. Only so many are kept: the ones nobody has used for longest go first
const PAINTS_KEPT = 12;
function forget() {
  for (const [key, mat] of paints) {
    if (paints.size <= PAINTS_KEPT) return;
    if ([...living].some((m) => m.bodies.some((b) => b.material === mat))) continue;
    const L = liveries.get(key);
    paints.delete(key);
    liveries.delete(key);
    L.map.dispose();
    L.mask.dispose();
    mat.dispose();
  }
}
function bodyMaterial(kit, paint) {
  const key = kit.id + paint.id, old = paints.get(key);
  if (old) return paints.delete(key), paints.set(key, old), old;
  const L = livery(kit, paint), col = (h) => new THREE.Color(h), cls = kit.spec.cls;
  const matte = paint.metal ? 0 : cls === 'fighter' || cls === 'warbird' || cls === 'bomber' || cls === 'attack' || kit.id === 'sr71' ? 1 : 0;
  const mat = new THREE.MeshPhysicalMaterial({ roughness: paint.metal ? 0.34 : matte ? 0.56 : 0.34, metalness: paint.metal ? 0.75 : matte ? 0.12 : 0.02, vertexColors: true, clearcoat: 0 });
  // panel lines every so many meters (small planes have small panels)
  const step = Math.max(0.55, Math.min(2.6, kit.length / 26));
  addSunShadow(mat, {
    key: '-plane',
    uniforms: {
      uSlot: { value: [col(paint.main), col(paint.wing), col(paint.belly), col(paint.engine)] },
      uCamo: { value: col(paint.camo || paint.main) }, uCamoS: { value: new THREE.Vector3(paint.camo ? paint.scale || 0.2 : 0, paint.hard ? 0.02 : 0.09, matte) },
      uSide: { value: L.map }, uMask: { value: L.mask }, uBox: { value: new THREE.Vector4(1 / (L.box.d1 - L.box.d0), 1 / (L.box.z1 - L.box.z0), L.box.z0, kit.cg - L.box.d0) },
      uStep: { value: step }, uCabin: cabinLight,
    },
    vertPars: 'attribute vec3 aM; attribute vec3 aP;\nvarying vec3 vP; varying vec3 vM; varying float vAO;\n',
    begin: 'vP = aP; vM = aM; vAO = color.r;\n',
    fragPars: /* glsl */ `
      varying vec3 vP; varying vec3 vM; varying float vAO;
      uniform vec3 uSlot[ 4 ]; uniform vec3 uCamo; uniform vec3 uCamoS; uniform sampler2D uSide, uMask; uniform vec4 uBox; uniform float uStep, uCabin;
      vec2 jvMask; float jvSeam;
      ${NOISE}
      float jvEdge( float x, float w, float aa ) { return clamp( ( w - abs( x ) ) / aa + 0.5, 0.0, 1.0 ) * min( 1.0, 2.0 * w / aa ); }
    `,
    map: /* glsl */ `
      vec3 jvDx = dFdx( vP ), jvDy = dFdy( vP ), jvN = cross( jvDx, jvDy ) * 1e6; jvN /= max( length( jvN ), 1e-9 );
      vec3 jvA = abs( jvN );
      int jvS = int( vM.y + 0.5 );
      vec3 jvC = jvS == 0 ? uSlot[ 0 ] : jvS == 1 ? uSlot[ 1 ] : jvS == 2 ? uSlot[ 2 ] : uSlot[ 3 ];
      float jvPix = max( length( jvDx ), length( jvDy ) );
      if ( uCamoS.x > 0.0 ) {
        // (upside: two tones in soft or hard patches; underside: plain)
        float n = jvN3( vP * uCamoS.x * 2.0 + 7.3 ) * 0.7 + jvN3( vP * uCamoS.x * 5.0 ) * 0.3;
        jvC = mix( jvC, uCamo, smoothstep( 0.5 - uCamoS.y, 0.5 + uCamoS.y, n ) * step( float( jvS ), 1.5 ) );
      }
      // panel lines: rows along the plane, each row shifted
      float jvAcross = jvA.y > 0.62 ? vP.x : vP.y * 1.3;
      vec2 jvG = vec2( vP.z, jvAcross ) / uStep; jvG.y *= 1.7;
      float jvRow = floor( jvG.y ); jvG.x = jvG.x * 0.8 + jvH3( vec3( jvRow, 3.0, 1.0 ) );
      vec2 jvF = abs( fract( jvG ) - 0.5 );
      float jvAA = jvPix / uStep * 1.4 + 0.0005, jvW = 0.006 / uStep;
      jvSeam = max( jvEdge( 0.5 - jvF.x, jvW, jvAA ), jvEdge( 0.5 - jvF.y, jvW * 1.4, jvAA ) );
      float jvTone = jvH3( vec3( jvRow, floor( jvG.x ), 5.0 ) );
      jvC *= 0.97 + 0.05 * jvTone;
      // streaks of dirt flowing back, more on the matte planes
      float jvDirt = jvN3( vec3( vP.x * 3.0, vP.y * 3.0, vP.z * 0.35 ) ) * jvN3( vP * 1.3 + 4.0 );
      jvC *= 1.0 - ( 0.1 + 0.34 * uCamoS.z ) * jvDirt;
      jvC *= 1.0 - 0.42 * jvSeam;
      jvMask = vec2( 0.0 );
      if ( vM.x > 0.5 ) {
        float u = ( vP.z + uBox.w ) * uBox.x, w = clamp( 1.0 - ( vP.y - uBox.z ) * uBox.y, 0.004, 0.996 ) * 0.5;
        float right = abs( jvA.x ) > 0.12 && abs( vP.x ) > 0.6 ? step( 0.0, jvN.x * ( gl_FrontFacing ? 1.0 : - 1.0 ) ) : step( 0.0, vP.x );
        vec2 uv = vec2( u, w + 0.5 * right ), gx = vec2( jvDx.z * uBox.x, - jvDx.y * uBox.y * 0.5 ), gy = vec2( jvDy.z * uBox.x, - jvDy.y * uBox.y * 0.5 );
        vec4 t = textureGrad( uSide, uv, gx, gy );
        jvMask = textureGrad( uMask, uv, gx, gy ).rg;
        jvC = jvC * ( 1.0 - t.a ) + t.rgb * ( 0.95 + 0.05 * jvTone ) * ( 1.0 - 0.25 * jvSeam );
      }
      diffuseColor.rgb = jvC * ( 0.25 + 0.75 * vAO );
    `,
    rough: 'roughnessFactor = mix( clamp( roughnessFactor + ( jvTone - 0.5 ) * 0.07 + jvDirt * 0.2 + jvSeam * 0.2, 0.05, 1.0 ), 0.06, jvMask.g ); ',
    metal: 'metalnessFactor *= 1.0 - jvMask.g;',
    emissive: 'totalEmissiveRadiance += vec3( 1.0, 0.72, 0.42 ) * jvMask.r * uCabin * 0.9;',
  });
  paints.set(key, mat);
  return mat;
}

export const heat = { value: 0 };
const hardMat = addSunShadow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide }), {
  key: '-hard', vertPars: 'attribute vec3 aM; varying vec3 vM;\n', begin: 'vM = aM;\n', fragPars: 'varying vec3 vM;\n', rough: 'roughnessFactor = vM.x;', metal: 'metalnessFactor = vM.y;',
});
const glassFor = (id) => {
  const gold = id === 'f22';
  glassFor[gold] ||= addSunShadow(new THREE.MeshStandardMaterial({ color: gold ? 0x4a3512 : 0x0c1116, roughness: 0.05, metalness: gold ? 0.8 : 0.35, envMapIntensity: 1.25 }), { key: '-pglass' });
  return glassFor[gold];
};

// ---------- engine flames ----------
function flameMaterial() {
  return afterClouds(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uPow: { value: 0 }, uTint: { value: new THREE.Color(1, 0.45, 0.16) } },
    vertexShader: 'varying vec3 vL; varying vec3 vN; varying vec3 vV; void main(){ vL = position; vN = normalize( normalMatrix * normal ); vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vV = normalize( - mv.xyz ); gl_Position = projectionMatrix * mv; }',
    fragmentShader: /* glsl */ `
      varying vec3 vL; varying vec3 vN; varying vec3 vV; uniform float uT, uPow; uniform vec3 uTint;
      void main() {
        float z = clamp( vL.z, 0.0, 1.0 ); // 0 at the nozzle, 1 at the tip
        float face = pow( abs( dot( normalize( vN + 1e-5 ), normalize( vV ) ) ) + 1e-4, 1.6 );
        float diamonds = 0.55 + 0.45 * cos( z * 34.0 ); // the bright knots in the flame
        float flick = 0.88 + 0.12 * sin( uT * 61.0 + z * 9.0 );
        float a = face * pow( 1.0001 - z, 1.5 ) * flick * uPow;
        vec3 c = mix( uTint, vec3( 0.55, 0.65, 1.0 ), smoothstep( 0.35, 0.0, z ) * 0.75 ) * ( 0.6 + diamonds * ( 1.0 - z ) );
        gl_FragColor = vec4( c * a * 5.0, 1.0 );
      }`,
  }));
}
const flameGeo = new THREE.CylinderGeometry(1, 0.22, 1, 20, 8, true).rotateX(-Math.PI / 2).translate(0, 0, 0.5);

// ---------- the blurry disc of a spinning propeller ----------
const discMat = afterClouds(new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0 }, uT: { value: 0 } },
  vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
  fragmentShader: 'varying vec2 vU; uniform float uA, uT; void main(){ float r = length( vU ), a = atan( vU.y, vU.x ); if ( r > 1.0 ) discard; float s = 0.6 + 0.4 * sin( a * 3.0 + uT * 7.0 ); gl_FragColor = vec4( vec3( 0.05 + 0.1 * smoothstep( 0.93, 0.97, r ) ), uA * ( 0.13 + 0.13 * s ) * smoothstep( 0.1, 0.25, r ) * ( r > 0.94 ? 1.6 : 1.0 ) ); }',
}));

// ---------- lights ----------
const dot = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  // a tiny bright core and a halo that fades fast (light adds up in linear, so a slow fade looks like a ball)
  for (let t = 0; t <= 1; t += 0.05) gr.addColorStop(t, 'rgba(255,255,255,' + ((1 - t) ** 2 * (0.86 * Math.exp(-15 * t) + 0.14 * Math.exp(-4.5 * t))).toFixed(4) + ')');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const LAMPS = { light_navR: [0.1, 1, 0.35], light_navL: [1, 0.08, 0.06], light_tail: [1, 0.95, 0.85], light_beacon: [1, 0.1, 0.06], light_landL: [1, 0.96, 0.88], light_landR: [1, 0.96, 0.88] };

const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), q1 = new THREE.Quaternion();
const ease = (k, dt) => 1 - Math.exp(-k * dt);
const toward = (a, b, step) => (a < b ? Math.min(b, a + step) : Math.max(b, a - step));

export class PlaneModel {
  // simple: parked planes and other traffic (no flames, fewer lights)
  constructor(kit, paint = null, { simple = false } = {}) {
    this.kit = kit;
    this.spec = kit.spec;
    this.simple = simple;
    living.add(this);
    this.group = new THREE.Group();
    this.group.name = 'plane-' + kit.id;
    this.parts = {};
    this.bodies = [];
    this.flames = [];
    this.discs = [];
    this.lamps = {};
    const hold = (key, target) => {
      const g = kit.geos[key];
      for (const kind in g) {
        const m = new THREE.Mesh(g[kind], kind === 'glass' ? glassFor(kit.id) : hardMat);
        m.castShadow = true;
        m.receiveShadow = true;
        if (kind === 'body') this.bodies.push(m);
        target.add(m);
      }
    };
    hold('static', this.group);
    for (const name in kit.parts) {
      const o = new THREE.Group(), p = kit.parts[name];
      o.name = name;
      o.position.copy(p.pos);
      o.quaternion.copy(p.quat);
      hold(name, o);
      this.group.add(o);
      this.parts[name] = { o, rest: p.quat, base: p.pos, r: p.r };
    }
    // some parts ride on others: the flaps on a wing that swings, the rotors on an engine that tilts
    this.hosts = {};
    for (const s of ['R', 'L']) {
      const w = this.parts['swing_' + s], t = this.parts['tilt_' + s];
      if (w) for (const n of ['light_nav' + s, 'tip_' + s]) this.hosts[n] = w;
      for (const n in this.parts) if ((w && n.startsWith('ctl_flap') && n.endsWith('_' + s)) || (t && n === 'prop_' + s)) {
        this.hosts[n] = w || t;
        (w || t).o.add(this.parts[n].o);
        this.parts[n].o.position.sub((w || t).base);
      }
    }
    const ride = (n, o) => {
      const h = this.hosts[n];
      if (h) o.position.sub(h.base);
      (h ? h.o : this.group).add(o);
    };
    const fit = Math.max(1, kit.length / 22);
    if (!simple) {
      const burner = this.spec.engine === 'burner' || this.spec.engine === 'turbojet';
      for (const k in kit.spots) {
        if (!k.startsWith('exhaust') || !burner) continue;
        const f = new THREE.Mesh(flameGeo, flameMaterial());
        f.position.copy(kit.spots[k]);
        f.frustumCulled = false;
        f.userData.noTrack = true;
        f.renderOrder = 3;
        this.flames.push(f);
        this.group.add(f);
      }
      for (const n in this.parts) if (n.startsWith('prop_')) {
        const d = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), discMat);
        d.scale.setScalar(this.parts[n].r || 1);
        d.position.copy(this.parts[n].base);
        d.quaternion.copy(this.parts[n].quat || this.parts[n].rest);
        d.position.z -= n.startsWith('prop_main') ? 0 : 0.05;
        d.userData.noTrack = true;
        this.discs.push(d);
        ride(n, d);
      }
    }
    for (const k in LAMPS) {
      if (!kit.spots[k] || (simple && k.includes('land'))) continue;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: new THREE.Color(...LAMPS[k]), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      s.position.copy(kit.spots[k]);
      s.scale.setScalar(0.001);
      s.userData.fit = fit;
      this.lamps[k] = s;
      ride(k, s);
    }
    // smoothed state
    this.s = { gear: 1, flaps: 0, pitch: 0, roll: 0, yaw: 0, brake: 0, bay: 0, ramp: 0, hook: 0, lift: 0, swing: 0, tilt: 0, spin: 0, rpm: 0, fire: 0, t: Math.random() * 9 };
    this.setPaint(paint || paintsFor(kit.id)[0]);
    this.update(0, { gear: 1, flaps: 0, throttle: 0 });
  }
  setPaint(paint) {
    this.paint = paint;
    const m = bodyMaterial(this.kit, paint);
    for (const b of this.bodies) b.material = m;
    forget();
  }
  // how high the balance point sits above the ground when parked, and how far the nose is up
  get stand() {
    const t = this.spec.tail || 0;
    return { pitch: t, height: -this.kit.bottom * Math.cos(t) - (t ? 0.85 * Math.sin(t) : 0) };
  }

  // c: { gear 0..1, flaps 0..1, throttle 0..1, pitch, roll, yaw -1..1, brake 0..1, night, speed (kts), dist }
  update(dt, c) {
    const s = this.s, P = this.parts, spec = this.spec;
    s.t += dt;
    s.gear = dt ? toward(s.gear, c.gear, dt / (this.kit.length > 30 ? 3.2 : 1.7)) : c.gear;
    s.flaps = dt ? toward(s.flaps, c.flaps, dt / 3) : c.flaps;
    const k = dt ? ease(10, dt) : 1;
    s.pitch += ((c.pitch || 0) - s.pitch) * k;
    s.roll += ((c.roll || 0) - s.roll) * k;
    s.yaw += ((c.yaw || 0) - s.yaw) * k;
    s.brake += ((c.brake || 0) - s.brake) * k;
    s.bay = dt ? toward(s.bay, c.bay || 0, dt * 2.6) : c.bay || 0;
    s.ramp = dt ? toward(s.ramp, c.bay || 0, dt * 0.55) : c.bay || 0;
    s.hook = dt ? toward(s.hook, c.hook || 0, dt * 0.8) : c.hook || 0;
    s.lift = dt ? toward(s.lift, c.lift || 0, dt * 0.7) : c.lift || 0;
    const on = c.engine === undefined ? 1 : c.engine;
    // the F-14's wings swing back the faster it goes; the V-22's engines point up to hover, half up with the wheels out
    if (P.swing_R) {
      const u = Math.max(0, Math.min(1, ((c.speed || 0) - 340) / 210)), want = u * u * (3 - 2 * u);
      s.swing = dt ? toward(s.swing, want, dt * 0.3) : want;
    }
    if (P.tilt_R) {
      const want = c.lift || (c.gear > 0.5 && (c.speed || 0) < 2) ? 1 : c.gear > 0.5 ? 0.74 : 0;
      s.tilt = dt ? toward(s.tilt, want, dt * 0.3) : want;
    }
    s.rpm += ((0.28 + 0.72 * (c.throttle || 0)) * on - s.rpm) * (dt ? ease(1.6, dt) : 1);
    for (const n in P) {
      const p = P[n], side = n.endsWith('_R') ? 1 : -1;
      if (n.startsWith('swing_')) p.o.rotation.y = -side * s.swing * 0.84;
      else if (n.startsWith('tilt_')) p.o.rotation.x = (s.tilt * Math.PI) / 2;
      else if (n.startsWith('ctl_')) {
        let a = 0;
        const w = n.slice(4).replace(/_[LR]$/, '');
        if (w.startsWith('flap')) a = s.flaps * 0.62 * (1 - s.swing) - (spec.cls === 'fighter' ? side * s.roll * 0.12 : 0);
        else if (w.startsWith('aileron')) a = -side * s.roll * 0.36 + s.flaps * 0.12;
        else if (w === 'elevator') a = -s.pitch * 0.38;
        else if (w === 'stab') a = -s.pitch * 0.32 - side * s.roll * 0.12;
        else if (w.startsWith('elevon')) a = -s.pitch * 0.3 - side * s.roll * 0.26;
        else if (w === 'rudder') a = s.yaw * 0.36;
        else if (w === 'ramp') a = s.ramp * 0.36; // (the C-130's ramp goes down, the hatch behind it up)
        else if (w === 'nozzle') a = s.lift * 1.55; // (the F-35B: the nozzle points down and the lid opens)
        else if (w === 'lid') a = -s.lift * 1.05;
        else if (w === 'hook') a = s.hook * 0.62; // (for the cables on the carrier)
        else if (w === 'hatch') a = s.ramp * 0.42;
        else if (w === 'brake') (p.o.position.y = p.base.y + s.brake * 0.155), (p.o.visible = s.brake > 0.03); // (the glider's air brakes come up out of the wing)
        else if (w === 'pilot') p.o.visible = on > 0; // (nobody sits in a parked plane)
        else if (w.startsWith('door')) a = s.bay * (w[4] === 'A' ? -1.5 : 1.5); // (the bomb bays)
        p.o.quaternion.copy(p.rest).multiply(q1.setFromAxisAngle(X, a));
      } else if (n.startsWith('gear_')) {
        const how = n[5], up = 1 - s.gear, e = up * up * (3 - 2 * up);
        p.o.visible = s.gear > 0.02;
        if (how === 'u') p.o.position.y = p.base.y + e * 1.7;
        else {
          const a = e * 1.62;
          p.o.quaternion.copy(p.rest);
          if (how === 'f') p.o.quaternion.premultiply(q1.setFromAxisAngle(X, a));
          else if (how === 'b') p.o.quaternion.premultiply(q1.setFromAxisAngle(X, -a));
          else p.o.quaternion.premultiply(q1.setFromAxisAngle(Z, p.base.x > 0 ? -a : a));
          if (up > 0.75) p.o.scale.setScalar(1 - (up - 0.75) * 1.6); // (tucks into the bay)
          else p.o.scale.setScalar(1);
        }
      } else if (n.startsWith('spin_')) p.o.rotation.z = s.spin * 1.0;
      else if (n.startsWith('prop_')) {
        p.o.rotation.z = s.spin * (n === 'prop_main' ? 1.35 : n === 'prop_main2' ? -1.35 : P.tilt_R ? side * 1.45 : 3.1); // (the Chinook's and the Osprey's rotors turn opposite ways)
      }
    }
    s.spin += dt * s.rpm * 26;
    const layer = (c.dist || 0) < NEAR ? 1 : 0;
    for (const f of this.flames) f.layers.set(layer);
    for (const d of this.discs) d.layers.set(layer);
    if (this.discs.length) {
      for (const d of this.discs) d.visible = s.rpm > 0.2;
      discMat.uniforms.uA.value = Math.min(1, s.rpm * 1.6);
      discMat.uniforms.uT.value = s.t;
    }
    // flames: only a glow until nearly full throttle, then the afterburner lights
    const thr = s.lift > 0.2 ? 0 : c.throttle || 0, want = spec.engine === 'burner' ? 0.12 * thr + 0.88 * Math.max(0, (thr - 0.86) / 0.14) : 0.1 * thr + 0.35 * Math.max(0, (thr - 0.92) / 0.08);
    s.fire += (want * on - s.fire) * (dt ? ease(6, dt) : 1);
    for (const f of this.flames) {
      const wide = this.kit.id === 'f22', r = { f14: 0.46, f16: 0.4, f18: 0.44, mig29: 0.4, f22: 0.6, f35: 0.5, sr71: 0.52, concorde: 0.5 }[this.kit.id] || 0.4;
      const len = r * (3 + s.fire * 13);
      f.scale.set(r, wide ? r * 0.34 : r, len);
      f.material.uniforms.uPow.value = Math.min(1, 0.05 + s.fire) * (s.fire > 0.005 ? 1 : 0);
      f.material.uniforms.uT.value = s.t;
      f.visible = s.fire > 0.005;
    }
    // lights: faint by day, bright at night; the beacon and the wing tips flash
    const n = c.night || 0, d = Math.max(20, c.dist || 40), blink = s.t % 1.2;
    for (const k2 in this.lamps) {
      const l = this.lamps[k2], fit = l.userData.fit;
      let i = 0.16 + n * 0.55;
      if (k2 === 'light_beacon') i = blink < 0.12 ? 0.9 : 0;
      else if (k2.includes('land')) i = s.gear > 0.5 && on ? 0.5 + n * 0.9 : 0;
      else if (k2.includes('nav') && blink > 0.6 && blink < 0.66) i = 1;
      l.visible = i > 0.01;
      const size = (k2.includes('land') ? 1.5 : 0.8) * Math.sqrt(fit) * (0.6 + n * 0.8) + d * 0.006 * (0.4 + n);
      l.scale.setScalar(size * (k2.includes('land') ? 1 : 0.8));
      l.material.opacity = Math.min(1, i);
      l.material.color.setRGB(...LAMPS[k2]).multiplyScalar(i * (n ? 1.5 : 4));
    }
  }
  spot(name, out) {
    const h = this.hosts[name];
    out.copy(this.kit.spots[name] || new THREE.Vector3());
    return h ? out.sub(h.base).applyMatrix4(h.o.matrixWorld) : out.applyMatrix4(this.group.matrixWorld);
  }
  dispose() {
    living.delete(this);
    this.group.removeFromParent();
    for (const f of this.flames) f.material.dispose();
    for (const k in this.lamps) this.lamps[k].material.dispose();
  }
}
