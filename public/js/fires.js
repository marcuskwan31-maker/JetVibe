// Forest fires and the water that puts them out. The water bomber fills its tank by touching the
// sea (flight.js: skim) and drops the water with the fire button. Every fire is a handful of
// burning spots; the smoke and flames move by themselves in the shader, so they cost next to nothing.
// They're drawn after the clouds and the air (render), or the clouds would cover them.
import * as THREE from 'three';
import { surfaceAt } from './ground.js';
import { light } from './atmosphere.js';
import { save, earn, store } from './save.js';
import { money } from './fleet.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const G = 9.81, DRAG = 0.55; // (falling water slows down quickly)
const FILL = 6, POUR = 2.8; // seconds to fill the tank, and to empty it
const ALOFT = 9; // the flames stand this high up in the trees

// where it can burn: woods with a long stretch of open water nearby
// water: [x, z] a good place to scoop
export const SITES = [
  { id: 'pine', name: 'Pine Point', x: 14000, z: 5500, water: [14450, 6500] },
  { id: 'west', name: 'Westmoor Woods', x: -16000, z: 4000, water: [-17600, 5600] },
  { id: 'fjord', name: 'Raven Fjord woods', x: -2500, z: -14500, water: [-2300, -15300] },
  { id: 'ember', name: 'Ember Forest', x: 19000, z: -14000, water: [18000, -14000] },
  { id: 'south', name: 'Southport Hills', x: -11000, z: 12500, water: [-11000, 14900] },
  { id: 'north', name: 'Northaven shore', x: 9500, z: -11000, water: [9950, -11500] },
  { id: 'river', name: 'River Woods', x: -500, z: 10500, water: [250, 11600] },
  { id: 'jungle', name: 'Coral Keys jungle', x: 22500, z: 18000, water: [21800, 17750] },
  { id: 'isle', name: 'Skua Island woods', x: -23000, z: 1000, water: [-23000, 2700] },
];

const MAX = 20, SMOKES = 13, FLAMES = 9;
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();

// soft blotches (random heights on a 32 x 32 grid, blended), made once: working them out for every
// dot of every puff of smoke is slow
function blotches(cells = 32, size = 256) {
  const h = Float32Array.from({ length: cells * cells }, () => Math.random()), d = new Uint8Array(size * size), at = (x, y) => h[(y % cells) * cells + (x % cells)], ease = (t) => t * t * (3 - 2 * t);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i * cells) / size, y = (j * cells) / size, X = Math.floor(x), Y = Math.floor(y), u = ease(x - X), w = ease(y - Y);
    d[j * size + i] = 255 * ((at(X, Y) * (1 - u) + at(X + 1, Y) * u) * (1 - w) + (at(X, Y + 1) * (1 - u) + at(X + 1, Y + 1) * u) * w);
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RedFormat);
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true });
  return t;
}

export class Fires {
  constructor(scene, { sound, puffs }) {
    Object.assign(this, { sound, puffs });
    this.group = new THREE.Group();
    this.group.name = 'fires';
    scene.add(this.group);
    this.makeSmoke();
    // the ring on the ground where the water would land
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
    this.ring.renderOrder = 6;
    this.ring.visible = false;
    this.group.add(this.ring);
    this.spots = [];
    this.falling = [];
    this.reset();
  }
  makeSmoke() {
    const per = SMOKES + FLAMES + 1, n = MAX * per, g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.heat = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); // how much it burns, how much it smokes
    const kind = new Float32Array(n * 2);
    // (all the smoke first, then the glow, then the flames on top)
    this.slots = Array.from({ length: MAX }, () => []);
    let k = 0;
    for (const [type, many] of [[0, SMOKES], [2, 1], [1, FLAMES]]) for (let i = 0; i < many; i++) for (let s = 0; s < MAX; s++, k++) {
      kind[k * 2] = type;
      kind[k * 2 + 1] = (i + ((s * 0.618) % 1)) / many;
      this.slots[s].push(k);
    }
    g.setAttribute('aAt', this.at);
    g.setAttribute('aHeat', this.heat);
    g.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 2));
    g.instanceCount = n;
    this.u = { uT: { value: 0 }, uSun: { value: new THREE.Vector3(1, 1, 1) }, uNight: { value: 0 }, tDepth: { value: null }, uProj: { value: new THREE.Vector2() }, uHaze: { value: light.horizon }, tBlot: { value: blotches() } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u,
      vertexShader: /* glsl */ `
        attribute vec3 aAt; attribute vec2 aHeat, aKind; uniform float uT, uNight;
        varying vec2 vU; varying vec4 vD; varying vec3 vF;
        float h( float n ) { return fract( sin( n * 91.17 ) * 4375.5453 ); }
        void main() {
          vU = position.xy;
          float turn, f, size, a; vec3 p = aAt;
          float who = aKind.y * 57.0 + aAt.x * 0.013;
          if ( aKind.x < 0.5 ) { // smoke: up, and away with the wind
            f = uT / 34.0 + aKind.y; turn = floor( f ); f -= turn;
            float r = h( who + turn );
            p.y += 9.0 + 330.0 * ( 1.0 - exp( - f * 1.6 ) );
            p.xz += vec2( 0.92, 0.39 ) * ( f * 60.0 + f * f * 230.0 ) + ( vec2( r, h( who + turn * 1.7 + 3.0 ) ) - 0.5 ) * ( 12.0 + f * 60.0 );
            size = mix( 12.0, 92.0, pow( f, 0.75 ) ) * ( 0.75 + 0.5 * r );
            a = smoothstep( 0.0, 0.07, f ) * pow( 1.0 - f, 0.8 ) * 0.92 * aHeat.y;
          } else if ( aKind.x < 1.5 ) { // flames
            f = uT / 0.85 + aKind.y; turn = floor( f ); f -= turn;
            float r = h( who + turn ), q = h( who * 1.3 + turn * 2.1 );
            p.xz += ( vec2( r, q ) - 0.5 ) * 27.0 * ( 1.0 - f * 0.5 );
            p.y += f * 17.0 - 0.5;
            size = mix( 8.5, 2.6, f ) * ( 0.7 + 0.6 * q ) * ( 0.4 + 0.6 * aHeat.x );
            a = smoothstep( 0.0, 0.15, f ) * ( 1.0 - f ) * step( 0.02, aHeat.x );
          } else { // the light around it
            f = 0.0; size = 48.0;
            a = ( 0.035 + 0.13 * uNight ) * aHeat.x * ( 0.85 + 0.15 * sin( uT * 11.0 + who * 9.0 ) );
          }
          vD = vec4( aKind.x, f, a, aHeat.x ); vF.x = who + turn; vF.z = size;
          if ( a < 0.002 ) size = 0.0;
          vec4 mv = viewMatrix * vec4( p, 1.0 );
          mv.xy += position.xy * size * vec2( 1.0, aKind.x > 0.5 && aKind.x < 1.5 ? 1.5 : 1.0 );
          vF.y = - mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vU; varying vec4 vD; varying vec3 vF; uniform vec3 uSun, uHaze; uniform sampler2D tDepth, tBlot; uniform vec2 uProj;
        float n( vec2 p ) { return texture2D( tBlot, p / 32.0 ).r; }
        void main() {
          float r = length( vU ); if ( r > 1.0 ) discard;
          // what's in front of it hides it, softly
          float z = texelFetch( tDepth, ivec2( gl_FragCoord.xy ), 0 ).r * 2.0 - 1.0;
          float open = clamp( ( uProj.y / ( z + uProj.x ) - vF.y ) / ( 1.0 + vF.z * 0.25 ), 0.0, 1.0 );
          if ( open <= 0.0 ) discard;
          float air = exp( - vF.y / 15000.0 );
          open *= mix( 0.6, 1.0, air );
          if ( vD.x > 1.5 ) { float g = pow( 1.0 - r, 2.2 ); gl_FragColor = vec4( vec3( 1.0, 0.36, 0.08 ) * g * vD.z * 6.0 * open, 0.0 ); return; }
          float s = fract( vF.x * 7.31 ) * 40.0, q = n( vU * 2.4 + s ) * 0.6 + n( vU * 5.2 - s ) * 0.4;
          float d = smoothstep( 1.0, 0.15, r + ( q - 0.5 ) * 0.85 ) * open;
          if ( vD.x > 0.5 ) { vec3 c = mix( vec3( 1.0, 0.52, 0.14 ), vec3( 1.0, 0.2, 0.03 ), vD.y ); gl_FragColor = vec4( c * d * d * vD.z * 9.0, d * vD.z * 0.45 ); return; }
          float a = d * vD.z;
          vec3 c = mix( vec3( 0.62, 0.63, 0.65 ), mix( vec3( 0.035, 0.031, 0.028 ), vec3( 0.13, 0.12, 0.115 ), vD.y ), vD.w ) * uSun * ( 0.62 + 0.4 * vU.y + 0.35 * q );
          c += vec3( 1.0, 0.33, 0.07 ) * vD.w * 0.8 * pow( max( 0.0, 1.0 - vD.y * 12.0 ), 2.0 ) * ( 0.6 - 0.4 * vU.y );
          gl_FragColor = vec4( mix( uHaze, c, air ) * a, a );
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.own = new THREE.Scene();
    this.own.add(this.mesh);
  }
  // over the finished picture of the world (target); depth: how far away everything in it is
  render(renderer, camera, target, depth) {
    if (!this.mesh.visible) return;
    const e = camera.projectionMatrix.elements, auto = renderer.autoClear;
    this.u.tDepth.value = depth;
    this.u.uProj.value.set(e[10], e[14]);
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.render(this.own, camera);
    renderer.setRenderTarget(null);
    renderer.autoClear = auto;
  }

  // ---------- the plane's tank ----------
  setPlane(spec) {
    this.spec = spec;
    this.has = !!(spec && spec.tank);
    this.water = this.has ? 1 : 0;
  }
  // everything out, tank full
  reset() {
    this.spots.length = this.falling.length = 0;
    this.site = null;
    this.water = this.has ? 1 : 0;
    this.pour = this.pouring = false;
    this.aim = null;
    this.near = [];
    this.spread = 0;
    this.wait = 5; // (free flight: the next fire starts in so many seconds)
    this.carry = this.drip = this.fillT = 0;
    this.told = false;
    if (this.ring) this.ring.visible = false;
    this.write();
  }

  // ---------- the fire ----------
  // n burning spots in the woods; spread: a new one every so many seconds, up to `most` altogether
  light(site, n, { spread = 0, most = n + 3 } = {}) {
    this.site = site;
    this.spots.length = 0;
    this.spread = this.spreadT = spread;
    this.most = Math.min(most, MAX);
    this.lit = 0;
    for (let i = 0; i < n; i++) this.ignite(1);
    return this;
  }
  ignite(heat) {
    // in a spiral around the middle, so they never sit on top of each other
    const s = this.site, i = this.lit++, a = i * 2.4 + 0.6, r = 50 * Math.sqrt(i), x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r;
    this.spots.push({ i, pos: new THREE.Vector3(x, surfaceAt(x, z) + ALOFT, z), heat, smoke: heat, size: 15, steam: 0 });
  }
  get left() {
    return this.spots.reduce((n, s) => n + (s.heat > 0), 0);
  }
  // where to fly now: to the water when the tank is empty, otherwise to the fire
  goal() {
    const s = this.site;
    if (!s || !this.left || this.filling) return null; // (while it's filling up there's nothing to go to)
    if (this.water < 0.12) return { x: s.water[0], y: 40, z: s.water[1], label: 'Scoop water here' };
    let x = 0, y = 0, z = 0, n = 0;
    for (const q of this.spots) if (q.heat > 0) (x += q.pos.x), (y += q.pos.y), (z += q.pos.z), n++;
    return { x: x / n, y: y / n + 40, z: z / n, label: s.name };
  }

  // ---------- every frame ----------
  update(dt, g, playing) {
    const f = g.flight;
    this.u.uT.value = (this.u.uT.value + dt) % 7200;
    this.u.uNight.value = light.night;
    this.u.uSun.value.copy(light.sunE).multiplyScalar(0.22 * Math.max(0.15, light.dir.y)).add(light.ambient);
    if (!dt) return;
    for (const s of this.spots) {
      s.smoke += ((s.heat > 0 ? 0.35 + 0.65 * s.heat : 0) - s.smoke) * (1 - Math.exp(-dt * (s.heat > 0 ? 1 : 0.16)));
      if (s.heat > 0 && s.heat < 1) s.heat = Math.min(1, s.heat + dt * 0.012); // (half out isn't out)
    }
    if (this.spread && this.left && (this.spreadT -= dt) < 0) {
      this.spreadT = this.spread;
      if (this.lit < this.most) this.ignite(0.5);
    }
    if (this.has) this.tank(dt, g, playing);
    this.fall(dt, g);
    this.write();
  }
  tank(dt, g, playing) {
    const f = g.flight;
    // filling up: the hull touches the sea
    this.filling = playing && f.skim && f.speed > 45;
    if (this.filling && this.water < 1) {
      this.water = Math.min(1, this.water + dt / FILL);
      this.told ||= (g.hint('Scooping water. Stay on the surface', 3), true);
      if (this.water === 1) save.scoops = (save.scoops || 0) + 1, g.hint('Tank full. Lift the nose to fly on', 4), g.sound.chime(4);
    }
    if (f.onGround && f.speed < 20) this.water = Math.min(1, this.water + dt / 4);
    if (this.water < 0.5) this.told = false;
    // pouring
    this.pouring = playing && this.pour && !f.onGround && !f.skim && this.water > 0;
    if (this.pouring) {
      this.water = Math.max(0, this.water - dt / POUR);
      const q = g.model.group.quaternion;
      for (this.drip += dt; this.drip > 0.032; this.drip -= 0.032) {
        const back = Math.random() * 0.03;
        v1.set((Math.random() - 0.5) * 1.2, -1.5, (Math.random() - 0.5) * 3).applyQuaternion(q).add(f.pos).addScaledVector(f.vel, -back);
        v2.copy(f.vel).multiplyScalar(0.93 + Math.random() * 0.07).add(d0.set((Math.random() - 0.5) * 5, -2 - Math.random() * 3, (Math.random() - 0.5) * 5));
        this.puffs.add(v1, v2, { size: 1.5, grow: 4.6, life: 2.3 + Math.random() * 0.8, color: [0.84, 0.9, 0.95], alpha: 0.62, up: -G, drag: DRAG, floor: -50 });
      }
      for (this.carry += dt; this.carry > 0.1; this.carry -= 0.1) this.falling.push({ p: f.pos.clone(), v: f.vel.clone().setY(f.vel.y - 3), t: 0 });
      if (this.water === 0) g.hint('Tank empty. Fly low over the sea and touch the water', 5);
    }
    // where it would land
    this.near = playing && !f.onGround ? this.spots.filter((s) => s.heat > 0 && s.pos.distanceTo(f.pos) < 9000) : [];
    this.aim = null;
    this.ring.visible = false;
    if (!this.near.length || this.water <= 0) return;
    const p = v1.copy(f.pos), v = v2.copy(f.vel);
    v.y -= 3;
    let t = 0;
    for (const n = 0.1; t < 20; t += n) {
      if (this.drop(p, v, n)) break;
    }
    if (t < 0.4 || t >= 20) return;
    const close = this.near.some((s) => Math.hypot(s.pos.x - p.x, s.pos.z - p.z) < 700);
    this.aim = { p: (this.aimP ||= new THREE.Vector3()).copy(p), t, ok: this.near.some((s) => Math.hypot(s.pos.x - p.x, s.pos.z - p.z) < 36) };
    this.ring.visible = close;
    this.ring.position.copy(p);
    this.ring.scale.setScalar(30);
    this.ring.material.color.setRGB(...(this.aim.ok ? [0.4, 1.9, 2.4] : [1.4, 1.5, 1.6]));
  }
  // one step of falling water; true when it's down
  drop(p, v, dt) {
    v.multiplyScalar(Math.exp(-DRAG * dt));
    v.y -= G * dt;
    p.addScaledVector(v, dt);
    const y = surfaceAt(p.x, p.z) + ALOFT * 0.7;
    if (p.y > y) return false;
    p.y = y;
    return true;
  }
  fall(dt, g) {
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const w = this.falling[i];
      w.t += dt;
      if (!this.drop(w.p, w.v, dt)) continue;
      this.falling.splice(i, 1);
      // lower is better: from high up most of it blows away
      const k = clamp(1.2 - w.t / 8.5, 0.2, 1), R = 28 + w.t * 2;
      for (const s of this.spots) {
        const d = Math.hypot(s.pos.x - w.p.x, s.pos.z - w.p.z);
        if (s.heat <= 0 || d > R + 14) continue;
        s.heat -= 0.46 * k * clamp(1.35 - d / R, 0, 1);
        if (Math.random() < 0.6) this.steam(s, 1);
        if (s.heat <= 0) this.out(s, g);
      }
    }
  }
  steam(s, n) {
    for (let i = 0; i < n; i++) this.puffs.add(v1.set(Math.random() - 0.5, 0, Math.random() - 0.5).multiplyScalar(18).add(s.pos), v2.set(2, 5 + Math.random() * 5, 1), { size: 4, grow: 5, life: 2.6 + Math.random() * 1.6, color: [0.86, 0.88, 0.9], alpha: 0.5, up: 0.8, drag: 0.5, floor: s.pos.y - ALOFT });
  }
  out(s, g) {
    s.heat = 0;
    this.steam(s, 8);
    this.sound.hiss();
    save.fires = (save.fires || 0) + 1;
    store();
    const m = g.mission, left = this.left;
    if (m && !m.over && m.doused) return m.doused(left, g);
    if (m) return;
    earn(400);
    if (left) return g.toast('Fire out', `${left} still burning   +$400`, 'pay');
    earn(3000);
    save.saved = (save.saved || 0) + 1;
    g.toast(`${this.site.name} is safe`, `The whole fire is out   +${money(3400)}`, 'pay');
    g.sound.win();
    this.wait = 25;
  }
  // free flight with a water bomber: there's always a fire somewhere
  patrol(dt, g) {
    if (!this.has || this.left || g.flight.onGround || (this.wait -= dt) > 0) return;
    const p = g.flight.pos, d = (s) => Math.hypot(s.x - p.x, s.z - p.z), far = SITES.filter((s) => s !== this.site && d(s) > 2500).sort((a, b) => d(a) - d(b)), s = far[Math.floor(Math.random() * 3)];
    this.light(s, 4 + Math.floor(Math.random() * 4));
    g.toast('Forest fire', `${s.name} is burning. Follow the orange mark`, 'find');
  }
  write() {
    if (!this.mesh) return;
    let any = false;
    this.slots.forEach((list, i) => {
      const s = this.spots[i], x = s ? s.pos.x : 0, y = s ? s.pos.y : 0, z = s ? s.pos.z : 0, a = s ? Math.max(0, s.heat) : 0, b = s && s.smoke > 0.01 ? s.smoke : 0;
      if (a || b) any = true;
      for (const k of list) this.at.setXYZ(k, x, y, z), this.heat.setXY(k, a, b);
    });
    this.mesh.visible = any;
    this.at.needsUpdate = this.heat.needsUpdate = true;
  }
}
const d0 = new THREE.Vector3();
