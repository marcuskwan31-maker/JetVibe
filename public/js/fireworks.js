// Fireworks at night: over the bay by Seabright City, and around New Year at every airport too.
// Every star is a few points along its own path (so it has a tail), and the graphics card works out
// where they are from the time since the start. Only a new rocket writes anything.
import * as THREE from 'three';
import { AIRPORTS, hdgDir } from './worlddata.js';
import { surfaceAt } from './ground.js';
import { light, WEATHER } from './atmosphere.js';
import { afterClouds } from './effects.js';
import { save } from './save.js';

const R = Math.random, pick = (l) => l[Math.floor(R() * l.length)];
const STARS = 72, RISE = 20, UP = 2.1; // (stars in a rocket, points of the tail on the way up, seconds until it bursts)
const SEE = 17000;
const COLORS = [[1, 0.1, 0.05], [1, 0.5, 0.1], [0.12, 1, 0.22], [0.14, 0.34, 1], [0.66, 0.18, 1], [1, 0.85, 0.65], [1, 0.16, 0.42], [0.1, 0.8, 0.9]];
const GOLD = [1, 0.52, 0.13];
// barges on the bay
const BAY = [[12500, 1500], [13250, 1750], [13900, 1450]];
const today = new Date();
export const NEW_YEAR = (today.getMonth() === 11 && today.getDate() === 31) || (today.getMonth() === 0 && today.getDate() === 1);
const SITES = [{ name: 'Seabright', x: 13200, z: 1550, spots: BAY }];
if (NEW_YEAR) for (const a of AIRPORTS) {
  if (a.id === 'SBY') continue;
  const [dx, dz] = hdgDir(a.hdg), at = [-180, 0, 180].map((k) => [a.x + dx * k - dz * 950, a.z + dz * k + dx * 950]);
  SITES.push({ name: a.name, x: at[1][0], z: at[1][1], spots: at });
}

export class Fireworks {
  constructor(scene, small = false) {
    this.slots = small ? 16 : 28;
    this.tail = small ? 6 : 9;
    this.per = STARS * this.tail + RISE;
    this.t = this.show = this.wait = this.next = 0;
    this.booms = [];
    const n = this.slots * this.per, g = (this.geo = new THREE.BufferGeometry());
    const at = (name, k) => { const a = new THREE.BufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.a = [at('position', 3), at('aT', 1), at('aD', 4), at('aC', 4), at('aQ', 4)];
    this.a[1].array.fill(-1e4);
    this.u = { uT: { value: 0 }, uH: { value: 720 } };
    // position: where it bursts. aT: when it starts. aD: which way the star flies, and how far back in the
    // tail this point is. aC: colour, kind (0 round, 1 willow, 2 crackling). aQ: size, life, a random number, on the way up?
    this.mesh = new THREE.Points(g, afterClouds(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: this.u,
      vertexShader: `attribute float aT; attribute vec4 aD, aC, aQ; uniform float uT, uH; varying vec3 vC;
        void main() {
          float t = uT - aT, on = 0.0; vec3 p = position, c = aC.rgb; float w = 2.6;
          if ( aQ.w > 0.5 ) {
            float s = t - aD.w * 0.55, q = clamp( s / ${UP.toFixed(2)}, 0.0, 1.0 );
            on = step( 0.0, s ) * step( s, ${UP.toFixed(2)} ) * ( 1.0 - aD.w ) * 0.32;
            p.y = mix( aQ.x, position.y, 1.0 - ( 1.0 - q ) * ( 1.0 - q ) );
            p.xz += aD.xz * ( 1.0 - q );
            w = 1.7;
          } else {
            float b = t - ${UP.toFixed(2)}, s = b - aD.w * ( aC.a == 1.0 ? 0.95 : 0.42 ), k = b / aQ.y;
            if ( s > 0.0 && k < 1.0 ) {
              p += aD.xyz * aQ.x * ( 1.0 - exp( - 2.3 * s ) );
              p.y -= ( aC.a == 1.0 ? 5.2 : 4.0 ) * s * s;
              on = pow( 1.0 - k, 0.9 ) * pow( 1.0 - aD.w, 1.6 );
              c = mix( vec3( 1.5, 1.35, 1.1 ), c, smoothstep( 0.0, 0.22, b ) );
              // crackling ones go off in little flashes at the end
              if ( aC.a == 2.0 && k > 0.45 ) { float f = fract( sin( floor( uT * 22.0 ) * 12.9 + aQ.z * 78.2 ) * 43758.5 ); on *= f > 0.72 ? 3.6 : 0.12; c = vec3( 1.0, 0.86, 0.6 ); }
              w = 5.2 - 2.6 * aD.w;
            }
          }
          vec4 mv = modelViewMatrix * vec4( p, 1.0 );
          gl_Position = projectionMatrix * mv;
          float d = max( - mv.z, 1.0 ), px = w * projectionMatrix[ 1 ][ 1 ] * uH * 0.5 / d, least = uH / 430.0;
          gl_PointSize = clamp( px, least, uH / 26.0 );
          vC = c * on * 4.2 * sqrt( min( 1.0, px / least ) ) * exp( - d / 14000.0 );
          if ( on <= 0.0 ) gl_Position = vec4( 0.0, 0.0, 9.0, 1.0 );
        }`,
      fragmentShader: 'varying vec3 vC; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot( p, p ); if ( r > 1.0 ) discard; gl_FragColor = vec4( vC * ( 1.0 - r ) * ( 1.0 - r ), 0.0 ); }',
    })));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.layers.set(1);
    // (the picture in the water is smaller than the one on the screen)
    const sz = new THREE.Vector2();
    this.mesh.onBeforeRender = (r, s, c, geo, mat) => {
      this.u.uH.value = (r.getRenderTarget() || r.getDrawingBufferSize(sz)).height || sz.y;
      mat.uniformsNeedUpdate = true;
    };
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  // one rocket from [x, z]
  fire(x, z, big) {
    const i0 = this.next * this.per, [pos, aT, aD, aC, aQ] = this.a, kind = pick([0, 0, 0, 1, 2]), ring = kind === 0 && R() < 0.28, two = R() < 0.4;
    this.next = (this.next + 1) % this.slots;
    const from = Math.max(0, surfaceAt(x, z)) + 2, c1 = kind === 1 ? GOLD : pick(COLORS), c2 = two ? pick(COLORS) : c1;
    const size = (kind === 1 ? 135 : 112) * (big ? 1.45 : 0.8 + R() * 0.4), life = kind === 1 ? 4.6 : 2.7 + R() * 0.7;
    const cx = x + (R() - 0.5) * 150, cz = z + (R() - 0.5) * 150, cy = from + 215 + R() * 130 + (big ? 60 : 0), lx = x - cx, lz = z - cz;
    // (a ring lies any way round)
    const a = new THREE.Vector3().randomDirection(), b = new THREE.Vector3().randomDirection().cross(a).normalize(), v = new THREE.Vector3();
    a.crossVectors(b, a).normalize();
    let i = i0;
    const put = (d, w, c, k, q) => { pos.setXYZ(i, cx, cy, cz); aT.setX(i, this.t); aD.setXYZW(i, d.x, d.y, d.z, w); aC.setXYZW(i, c[0], c[1], c[2], k); aQ.setXYZW(i, ...q); i++; };
    v.set(lx, 0, lz);
    for (let k = 0; k < RISE; k++) put(v, k / RISE, GOLD, 0, [from, life, 0, 1]);
    for (let s = 0; s < STARS; s++) {
      if (ring) { const e = (s / STARS) * 6.2832; v.copy(a).multiplyScalar(Math.cos(e)).addScaledVector(b, Math.sin(e)); }
      else { const y = 1 - (2 * (s + 0.5)) / STARS, r = Math.sqrt(1 - y * y), e = s * 2.39996; v.set(Math.cos(e) * r, y, Math.sin(e) * r).multiplyScalar((two && s % 3 === 0 ? 0.55 : 1) * (0.92 + R() * 0.16)); }
      const seed = R(), c = two && s % 3 === 0 ? c2 : c1;
      for (let k = 0; k < this.tail; k++) put(v, k / this.tail, c, kind, [size, life, seed, 0]);
    }
    for (const q of this.a) q.addUpdateRange(i0 * q.itemSize, this.per * q.itemSize), (q.needsUpdate = true);
    this.booms.push({ t: this.t + UP, x: cx, y: cy, z: cz, big, crackle: kind === 2 });
  }
  // on: you're flying (not in the menu)
  update(dt, g, on) {
    this.t += dt;
    const cam = g.camera.position, busy = light.weather === WEATHER.storm || light.weather === WEATHER.fog;
    let site = null, sd = SEE;
    if (light.night && !busy) for (const s of SITES) { const d = Math.hypot(s.x - cam.x, s.z - cam.z); if (d < sd) (sd = d), (site = s); }
    if (site !== this.site) this.show = this.wait = 0; // (a new show when you get there)
    this.site = site;
    this.mesh.visible = !!site;
    if (!site) return void (this.booms.length = 0);
    this.u.uT.value = this.t;
    if (dt > 0) {
      // a show of a minute and a half with a big finish, then a break
      const long = 90, rest = NEW_YEAR ? 9 : 40;
      this.show = (this.show + dt) % (long + rest);
      if (this.show < long && (this.wait -= dt) < 0) {
        const end = this.show > long - 13;
        this.wait = end ? 0.14 + R() * 0.16 : 0.45 + R() * 1.1;
        this.fire(...pick(site.spots), end ? R() < 0.45 : R() < 0.12);
      }
    }
    for (let i = this.booms.length - 1; i >= 0; i--) {
      const b = this.booms[i];
      if (this.t < b.t) continue;
      this.booms.splice(i, 1);
      const d = Math.hypot(b.x - cam.x, b.y - cam.y, b.z - cam.z);
      if (on) g.sound.firework(d, b.big, b.crackle);
      if (on && g.state === 'flying' && !g.flight.onGround && g.flight.pos.distanceTo(b) < 420) save.sparks = (save.sparks || 0) + 1;
    }
    if (on && NEW_YEAR && !this.said && g.state === 'flying' && !g.mission) (this.said = true), g.toast('Happy New Year!', 'Fireworks tonight at every airport', 'find');
  }
}
