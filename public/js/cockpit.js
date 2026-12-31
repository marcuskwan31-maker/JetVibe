// The view from the pilot's seat. The cockpit of each plane (cockpits.js) is drawn over the finished
// picture, with its own camera: the pilot's eye is at (0, 0, 0), -z is forward, meters.
import * as THREE from 'three';
import { Glass, clamp, D, X, Y, v1, v2, q1, q2 } from './cockpitkit.js';
import { makeCockpit } from './cockpits.js';

export class Cockpit {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, 1, 0.03, 12);
    // the painted instruments: screens, dials, or both (only made when a cockpit needs them)
    const pages = {};
    this.pages = pages;
    this.used = [];
    this.G = Object.fromEntries(['screens', 'dials'].map((k) => [k, 0]));
    for (const k of ['screens', 'dials']) Object.defineProperty(this.G, k, { get: () => (this.used.includes(k) || this.used.push(k), (pages[k] ||= new Glass())) });
    this.turn = 0;
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -1.9, right: 1.9, top: 1.5, bottom: -1.5, near: 0.1, far: 8 });
    this.sun.shadow.bias = -0.0015;
    this.sun.shadow.normalBias = 0.006;
    this.sun.shadow.radius = 2.5;
    this.sun.target.position.set(0.3, -0.2, -0.3);
    this.sky = new THREE.HemisphereLight(0xeef0f2, 0x9a9184, 1);
    this.lamp = new THREE.PointLight(0xff9a50, 0, 2.6, 1.6); // the panel lights at night
    this.lamp.position.set(0.15, 0.1, -0.35);
    this.scene.add(this.sun, this.sun.target, this.sky, this.lamp);
    this.kind = '';
    this.t = 0;
    this.last = -1;
    this.bob = new THREE.Vector3();
    this.made = new Map();
  }
  use(spec) {
    const kind = spec.id;
    if (this.kind === kind) return;
    this.kind = kind;
    if (this.now) this.now.group.removeFromParent();
    if (!this.made.has(kind)) {
      this.used = [];
      this.made.set(kind, Object.assign(makeCockpit(this.G, spec), { uses: [...this.used] }));
    }
    this.now = this.made.get(kind);
    this.fresh = this.now.uses.length; // (paint all of them once)
    this.scene.add(this.now.group);
    this.last = -1;
  }
  // s: { flight, spec, model, camera, target, light, look }
  render(dt, s) {
    this.use(s.spec);
    this.t += dt;
    const f = s.flight, r = this.renderer, L = s.light, c = this.camera;
    const uses = this.now.uses;
    if (this.t - this.last > 0.06 / uses.length || this.last < 0 || this.fresh > 0) {
      this.last = this.t;
      this.fresh--;
      const kind = uses[this.turn++ % uses.length];
      const fw = f.forward(v1), t = s.target;
      this.pages[kind].update(kind, {
        heli: !!s.spec.heli, pitch: Math.asin(clamp(fw.y, -1, 1)) / D, bank: f.bank, speed: f.speed, alt: f.pos.y * 3.281, vs: (f.vel.y + f.lift) * 196.85, agl: Math.max(0, f.height), hdg: ((f.heading / D) % 360 + 360) % 360, x: f.pos.x, z: f.pos.z,
        stall: s.spec.stall, fast: s.spec.fast, mark: f.onGround ? s.spec.rotate : s.spec.approach, engines: s.spec.engines, rpm: s.model.s.rpm, gear: f.gear > 0.5, gearPos: s.model.s.gear, flaps: s.model.s.flaps, g: f.g, t: this.t, slip: f.yaw,
        target: t, dist: t ? Math.hypot(t.x - f.pos.x, t.z - f.pos.z) : 0, bearing: t ? Math.atan2(t.x - f.pos.x, -(t.z - f.pos.z)) : 0, piston: ['piston', 'merlin', 'radial'].includes(s.spec.engine),
      }, kind === 'screens' ? this.now.tint : []);
    }
    this.now.column(s.model.s.pitch, s.model.s.roll);
    this.now.levers(f.throttle);
    if (this.now.tick) this.now.tick(this.t, s.model.s);
    // the sun, seen from inside the turning plane
    q1.copy(s.model.group.quaternion).invert();
    v1.copy(L.dir).applyQuaternion(q1);
    this.sun.position.copy(this.sun.target.position).addScaledVector(v1, 4);
    this.sun.color.copy(L.color);
    this.sun.intensity = L.night ? 0.12 : 4.2;
    this.sun.castShadow = r.shadowMap.enabled;
    this.sky.position.copy(v2.set(0, 1, 0).applyQuaternion(q1));
    this.sky.intensity = L.night ? 0.07 : 4.6;
    this.lamp.intensity = L.night ? 0.28 : 0;
    for (const k in this.pages) this.pages[k].mat.color.setScalar(L.night ? 0.72 : 1);
    // the head: pushed down by g, swaying a little
    const want = v2.set(clamp(f.roll * 0.012, -0.02, 0.02), clamp(-(f.g - 1) * 0.0075, -0.045, 0.03) + (f.onGround ? Math.sin(this.t * 41) * 0.0014 * Math.min(1, f.speed / 90) : 0), clamp((s.model.s.rpm - 0.6) * 0.012, -0.01, 0.01));
    this.bob.lerp(want, 1 - Math.exp(-7 * dt));
    c.position.copy(this.bob);
    c.quaternion.copy(q1.setFromAxisAngle(Y, s.look.yaw)).multiply(q2.setFromAxisAngle(X, s.look.pitch - 0.085));
    c.fov = s.camera.fov;
    c.aspect = s.camera.aspect;
    c.updateProjectionMatrix();
    const auto = r.autoClear, tone = r.toneMapping, exp = r.toneMappingExposure;
    r.autoClear = false;
    r.setRenderTarget(null);
    r.clearDepth();
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.render(this.scene, c);
    r.toneMapping = tone;
    r.toneMappingExposure = exp;
    r.autoClear = auto;
  }
}
