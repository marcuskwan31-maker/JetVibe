// Rain, thunderstorms and fog. The light, the clouds and the mist of each kind of weather are in
// atmosphere.js (WEATHER); this file has what falls and flashes: raindrops and snowflakes around the
// camera, lightning, gusts of wind, and when to be back in the sun (above the clouds).
import * as THREE from 'three';
import { light, overcast, WEATHER } from './atmosphere.js';
import { cloudUniforms, LAYER_BOT } from './clouds.js';
import { afterClouds } from './effects.js';
import { surfaceAt, kindAt } from './ground.js';
import { save, store } from './save.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = THREE.MathUtils.smoothstep, R = Math.random;
const BOX = new THREE.Vector3(58, 42, 58); // the drops fill this box around the camera, again and again
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
export const wet = { value: 0 }; // how wet the runways are

export class Weather {
  constructor(scene, small) {
    this.W = WEATHER.clear;
    this.max = small ? 1800 : 6000;
    const g = new THREE.InstancedBufferGeometry(), P = new Float32Array(this.max * 4);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < P.length; i++) P[i] = R();
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(P, 4));
    this.u = { uOff: { value: new THREE.Vector3() }, uRel: { value: new THREE.Vector3() }, uCol: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uSnow: { value: 0 }, uPx: { value: 1 }, uAsp: { value: 1 } };
    this.drops = new THREE.Mesh(g, afterClouds(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: `attribute vec4 aP; uniform vec3 uOff, uRel; uniform float uSnow, uPx, uAsp, uAmt; varying vec2 vQ; varying float vA, vF;
        void main() {
          vec3 box = vec3( ${BOX.x.toFixed(1)}, ${BOX.y.toFixed(1)}, ${BOX.z.toFixed(1)} ), wig = uSnow * vec3( sin( aP.w * 40.0 + uOff.y ), 0.0, cos( aP.w * 57.0 + uOff.y ) ) * 0.5;
          vec3 p = mod( aP.xyz * box + uOff + wig, box ) - box * 0.5; // from the camera
          float d = length( p ), flake = step( aP.w, uSnow );
          vec3 a = mat3( viewMatrix ) * p, s = mat3( viewMatrix ) * uRel * mix( 1.0, 0.3, flake );
          vF = flake;
          float len = length( s ); s *= clamp( len, mix( 0.4, 0.0, flake ), 7.0 ) / max( len, 1e-3 );
          vec3 b = a + s;
          vec4 A = projectionMatrix * vec4( a, 1.0 ), B = projectionMatrix * vec4( b, 1.0 );
          vA = step( aP.w * 0.999, uAmt ) * step( a.z, - 0.7 ) * step( b.z, - 0.7 ) * smoothstep( 1.2, 4.0, d ) * ( 1.0 - smoothstep( 17.0, 27.0, d ) );
          vec2 k = vec2( uAsp, 1.0 ), dir = ( B.xy / B.w - A.xy / A.w ) * k; float dl = length( dir ); dir = dl > 1e-5 ? dir / dl : vec2( 0.0, 1.0 );
          vec4 q = mix( A, B, position.y );
          float size = mix( 0.0062, 0.042, flake ), px = size * uPx / q.w, w = max( px, 0.75 ); // half as wide, in pixels
          vA *= min( 1.0, px / w * mix( 1.0, 0.8, flake ) ) * mix( 1.0, 1.7, flake );
          vec2 n = vec2( - dir.y, dir.x ) * position.x + dir * ( position.y * 2.0 - 1.0 ) * mix( 0.3, 1.0, flake );
          q.xy += n * w / uPx * vec2( projectionMatrix[ 0 ][ 0 ], projectionMatrix[ 1 ][ 1 ] ) * vec2( projectionMatrix[ 1 ][ 1 ] / projectionMatrix[ 0 ][ 0 ] / uAsp, 1.0 ) * q.w;
          vQ = vec2( position.x, position.y * 2.0 - 1.0 );
          gl_Position = vA > 0.0 ? q : vec4( 2.0, 2.0, 2.0, 1.0 );
        }`,
      fragmentShader: `uniform vec3 uCol; varying vec2 vQ; varying float vA, vF;
        void main() { float e = mix( ( 1.0 - vQ.x * vQ.x ) * ( 1.0 - vQ.y * vQ.y * vQ.y * vQ.y ), smoothstep( 1.0, 0.3, dot( vQ, vQ ) ), vF ); gl_FragColor = vec4( uCol, vA * e * 0.6 ); }`,
    })));
    this.drops.frustumCulled = false;
    this.drops.renderOrder = 6;
    this.drops.layers.set(1);
    this.drops.visible = false;
    scene.add(this.drops);
    this.off = new THREE.Vector3();
    this.lastCam = new THREE.Vector3();
    this.move = new THREE.Vector3();
    // lightning: a jagged line of thin crossed strips
    this.boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1), side: THREE.DoubleSide, fog: false });
    this.bolt = new THREE.Mesh(new THREE.BufferGeometry(), this.boltMat);
    this.bolt.frustumCulled = false;
    this.bolt.visible = false;
    scene.add(this.bolt);
    this.gust = new THREE.Vector3();
    this.t = R() * 1000;
    this.flash = this.life = this.snow = this.amt = 0;
    this.next = 4;
    this.rough = 0;
  }
  // which weather: called when the time of day or the weather changes
  set(id) {
    this.W = WEATHER[id] || WEATHER.clear;
    this.flash = this.life = 0;
    this.next = 3 + R() * 4;
    this.bolt.visible = false;
    this.amt = -1; // (starts right away, no fading in)
    wet.value = this.W.wet || 0;
  }
  // how much of the grey sky counts at this height: above the clouds the sun shines
  over(y) {
    return this.W.grey ? 1 - smooth(y, this.W.top[0], this.W.top[1]) : 0;
  }

  // relight(): the light has changed. Returns nothing
  update(dt, g, playing, relight) {
    const W = this.W, cam = g.camera, c = cam.position, k = this.over(c.y), f = g.flight;
    if (Math.abs(k - light.over) > 0.012 || (k !== light.over && (k === 0 || k === 1))) overcast(k), relight();
    this.t += dt;

    // rain, or snow over the arctic and the high mountains
    const cold = kindAt(c.x, c.z) === 1 || (c.y > 1250 && surfaceAt(c.x, c.z) > 900) ? 1 : 0, want = (W.rain || 0) * (1 - smooth(c.y, LAYER_BOT + 150, LAYER_BOT + 650));
    if (this.amt < 0) (this.snow = cold), (this.amt = want);
    this.snow += clamp(cold - this.snow, -dt * 0.35, dt * 0.35);
    this.amt += (want - this.amt) * Math.min(1, dt * 1.5);
    this.drops.visible = this.amt > 0.01;
    if (dt > 0) {
      this.move.copy(c).sub(this.lastCam).divideScalar(dt);
      if (this.move.length() > 900) this.move.set(0, 0, 0); // (a jump to another view)
    }
    this.lastCam.copy(c);
    if (this.drops.visible) {
      const s = this.snow, fall = v1.set(4 + this.gust.x, -9 + 7 * s, 1.5 + this.gust.z), u = this.u, o = this.off;
      o.addScaledVector(fall, dt);
      for (const q of 'xyz') (o[q] %= BOX[q]), (u.uOff.value[q] = (((o[q] - c[q]) % BOX[q]) + BOX[q]) % BOX[q]);
      u.uRel.value.copy(fall).sub(this.move).multiplyScalar(-1 / 65);
      u.uSnow.value = s;
      u.uAmt.value = Math.min(1, this.amt * (1 + s * 0.7));
      u.uAsp.value = cam.aspect;
      u.uPx.value = (innerHeight * Math.min(2, devicePixelRatio || 1) * 0.5) / Math.tan((cam.fov * Math.PI) / 360);
      u.uCol.value.copy(light.ambient).multiplyScalar(1.5 + s * 0.6).addScaledVector(light.sunE, 0.05);
    }

    // gusts: they push and rock the plane a little, less near the ground
    const G = (W.gust || 0) * (playing && !f.onGround ? smooth(f.height, 2, 160) * 0.65 + 0.35 : 0) * (0.3 + 0.7 * k), t = this.t, n = (a, b) => Math.sin(t * a + b) * 0.6 + Math.sin(t * a * 2.37 + b * 3.1) * 0.4;
    this.gust.set(n(0.7, 1), n(1.1, 4) * 0.7, n(0.6, 7)).multiplyScalar(3.4 * G);
    this.rough = G;
    f.gust = G > 0.01 ? { push: this.gust, roll: n(1.7, 2) * 0.13 * G, pitch: n(2.1, 9) * 0.022 * G } : null;

    this.lightning(dt, g, playing, k);
    g.sound.rain(this.amt * (1 - this.snow * 0.85));
  }

  lightning(dt, g, playing, k) {
    const W = this.W, c = g.camera.position;
    if (W.flashes && dt && (this.next -= dt) < 0) {
      this.next = 2.5 + R() * R() * 16;
      const f = g.flight, look = v2.set(0, 0, -1).applyQuaternion(g.camera.quaternion), a = Math.atan2(look.x, -look.z) + (R() < 0.75 ? (R() - 0.5) * 1.5 : R() * 6.28), d = 2200 + R() * R() * 8000;
      const x = c.x + Math.sin(a) * d, z = c.z - Math.cos(a) * d;
      this.flash = 0.5 + 0.5 * (1 - d / 10000);
      this.life = 0;
      this.bolt.userData.on = false;
      if (playing && !f.onGround && !g.crashed && f.height > 500 && k > 0.2 && R() < 0.09) this.struck(g);
      else {
        if (R() < 0.7 && Math.hypot(x - f.pos.x, z - f.pos.z) > 1300) this.strike(x, z, d);
        g.sound.thunder(d);
      }
    }
    if (this.flash <= 0 && !this.lit) return void (this.bolt.visible = false);
    // on, off, on again, and gone
    this.life += dt;
    const l = this.life, on = l < 0.07 ? 1 : l < 0.12 ? 0.15 : l < 0.2 ? 0.9 : l < 0.6 ? 0.55 * (1 - (l - 0.2) / 0.4) : 0, a = on * this.flash;
    this.bolt.visible = this.bolt.userData.on && on > 0.12;
    this.boltMat.color.setRGB(20, 23, 32).multiplyScalar(on / light.exposure);
    if (l >= 0.6) this.flash = 0;
    this.lit = a > 0;
    this.glow = a;
    const F = (a * k * 0.42) / light.exposure, m = light.calm, n = light.under;
    light.ambient.set(m.x + F * 0.75, m.y + F * 0.82, m.z + F);
    cloudUniforms.uCloudAmb.value.set(n.x + F * 3, n.y + F * 3.3, n.z + F * 4);
  }
  // a bolt from the clouds down to x, z
  strike(x, z, d) {
    const y0 = LAYER_BOT + 80, y1 = surfaceAt(x, z), pos = [], w0 = Math.max(2.4, d * 0.0017);
    const strip = (p, q, w) => {
      for (const [a, b] of [[w, 0], [0, w]]) pos.push(p.x - a, p.y, p.z - b, p.x + a, p.y, p.z + b, q.x + a, q.y, q.z + b, p.x - a, p.y, p.z - b, q.x + a, q.y, q.z + b, q.x - a, q.y, q.z - b);
    };
    const run = (p, to, n, w, branch) => {
      const s = p.clone(), step = to.clone().sub(p).divideScalar(n), J = step.length() * 0.75;
      for (let i = 1; i <= n; i++) {
        const q = p.clone().addScaledVector(step, i);
        if (i < n) q.x += (R() - 0.5) * J * 2, (q.z += (R() - 0.5) * J * 2), (q.y += (R() - 0.5) * J * 0.3);
        strip(s, q, w * (branch ? 1 : 1 - i / n));
        if (branch && i > 3 && i < n - 4 && R() < 0.13) run(q, q.clone().add(v1.set((R() - 0.5) * 1100, -250 - R() * 500, (R() - 0.5) * 1100)), 9, w * 0.55, false);
        s.copy(q);
      }
    };
    run(new THREE.Vector3(x + (R() - 0.5) * 900, y0, z + (R() - 0.5) * 900), new THREE.Vector3(x, y1, z), 34, w0, true);
    this.bolt.geometry.dispose();
    this.bolt.geometry = new THREE.BufferGeometry();
    this.bolt.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.bolt.userData.on = true;
  }
  // lightning goes through the plane. That happens to real ones too, and does them no harm
  struck(g) {
    this.flash = 1.5;
    g.sound.thunder(0);
    g.jolt(5);
    save.struck = (save.struck || 0) + 1;
    store();
    g.toast('Struck by lightning!', 'No harm done: planes are built for it', 'find');
  }
}
