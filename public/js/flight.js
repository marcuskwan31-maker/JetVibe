// How planes fly and roll on the ground. Arcade handling: the plane goes where its nose points,
// banking turns it and it rolls back level by itself; every plane has its own numbers (fleet.js).
import * as THREE from 'three';
import { startHover, stepHover } from './hover.js';

export const KTS = 0.5144; // 1 knot in meters per second
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const tq = new THREE.Quaternion(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export class Flight {
  // world: { rising(x, y, z, agl): how fast the air goes up (gliders), ground(x, z) -> height, water(x, z), paved(x, z), ship(x, z): on the carrier's deck?, pad(x, z) }
  constructor(world) {
    this.world = world;
    this.pos = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.vel = new THREE.Vector3();
    this.wind = new THREE.Vector3();
    this.events = [];
    this.speed = 0; // knots
    this.throttle = 0;
    this.pitch = this.roll = this.yaw = 0; // smoothed controls
    this.reverse = false;
    this.manualGear = null;
    this.easy = true; // landing help: softer air near the ground and stronger wheels
  }
  setPlane(spec, stand, bottom) {
    this.spec = spec;
    this.stand = stand;
    this.wheels = -bottom; // from the balance point down to the wheels, level
  }
  forward(out = fwd) {
    return out.set(0, 0, -1).applyQuaternion(this.quat);
  }
  get heading() {
    const f = this.forward();
    return Math.atan2(f.x, -f.z); // clockwise from north
  }
  get bank() {
    right.set(1, 0, 0).applyQuaternion(this.quat);
    return Math.asin(clamp(right.y, -1, 1));
  }
  common() {
    this.pitch = this.roll = this.yaw = 0;
    this.events.length = 0;
    this.airTime = 0;
    this.g = 1;
    this.aoa = 0;
    this.manualGear = null;
    this.gearSpeed = 0;
    this.skim = false; // a flying boat with its belly on the water
    this.skimT = 9; // seconds since it last was
    this.flaps = 0;
    this.dead = !!(this.spec && this.spec.glider); // the engine has quit (or there never was one): you can only glide
    this.tow = null; // a glider on the winch: { x, y, z: where the winch stands, t: seconds, from: height of the field }
    this.brake = 0; // a glider's air brakes, 0 to 1
    this.lift = 0; // the air itself goes up (m/s)
    // on the carrier: standing on the catapult ({ left: meters to go, a: how hard it pushes, go }), how hard
    // the cable pulls (m/s2), and held in place by the deck crew
    this.cat = null;
    this.wire = 0;
    this.held = false;
    this.hover = null; // standing still in the air (hover.js)
    this.afloat = false; // standing or running on the water, on floats
    this.gust = null; // bad weather (weather.js): { push (m/s), roll, pitch (how fast it rocks you) }
  }
  // standing on the ground, heading in radians
  park(x, z, heading) {
    this.common();
    this.dead = false;
    this.onGround = true;
    this.speed = this.throttle = 0;
    this.gear = 1;
    this.flaps = 0.35;
    this.gp = this.stand.pitch;
    this.hdg = heading;
    this.pos.set(x, this.world.ground(x, z) + this.stand.height, z);
    this.vel.set(0, 0, 0);
    this.place();
    if (this.spec.heli) startHover(this);
  }
  // in the air. pitch: nose up, radians
  air(x, y, z, heading, speed, throttle = 0.6, pitch = 0) {
    this.common();
    this.onGround = false;
    this.gear = this.spec.fixedGear ? 1 : 0;
    this.pos.set(x, y, z);
    this.quat.setFromAxisAngle(Y, -heading).multiply(tq.setFromAxisAngle(X, pitch));
    this.speed = speed;
    this.throttle = throttle;
    this.airTime = 30;
    this.vel.copy(this.forward()).multiplyScalar(speed * KTS);
    if (this.spec.heli) startHover(this);
  }
  place() {
    this.quat.setFromAxisAngle(Y, -this.hdg).multiply(tq.setFromAxisAngle(X, this.gp));
  }
  get height() {
    if (this.afloat) return 0;
    return this.pos.y - this.wheels - this.world.ground(this.pos.x, this.pos.z);
  }

  // input: { pitch, roll, yaw } from -1 to 1, throttle change per second
  step(dt, input) {
    if (this.hover) return stepHover(this, dt, input);
    const s = this.spec, ease = 1 - Math.exp(-s.ease * dt);
    this.pitch += (input.pitch - this.pitch) * ease;
    this.roll += (input.roll - this.roll) * ease;
    this.yaw += (input.yaw - this.yaw) * ease;
    this.throttle = this.dead ? 0 : clamp(this.throttle + input.throttle * dt * 0.6, 0, 1);
    if (this.afloat) this.stepWater(dt, input);
    else if (this.onGround) this.stepGround(dt, input);
    else this.stepAir(dt, input);
  }

  stepGround(dt, input) {
    const s = this.spec, W = this.world, p = this.pos;
    let v = this.speed * KTS;
    const paved = W.paved(p.x, p.z), top = s.fast * KTS;
    this.braking = this.throttle < 0.04 && v > 0.2;
    let a = s.thrust * this.throttle * (1 - Math.min(1, v / top)) - (v > 0.05 ? 0.25 : 0);
    if (!paved) a -= (s.grass ? 0.5 : 2.2) * Math.min(1, v / 5);
    if (this.braking) a -= s.thrust > 8 ? 7 : 5.2;
    const deck = W.ship(p.x, p.z), cat = this.cat;
    if (cat) {
      // the catapult lets go at full throttle
      if (!cat.go && this.throttle > 0.9) (cat.go = true), this.events.push({ type: 'catapult' });
      if (!cat.go) v = 0;
      a = cat.go ? cat.a : 0;
      this.braking = false;
    } else if (this.wire) (a = -this.wire), (this.braking = true);
    else if (this.held) v = a = 0;
    v = Math.max(0, v + a * dt);
    if (deck && !cat && !this.held && v < 0.5) {
      // stopped: the crew takes over
      this.held = true;
      v = this.wire = this.throttle = 0;
      this.events.push({ type: 'trapped' });
    }
    if (cat && (cat.left -= v * dt) <= 0) (this.cat = null), (this.gp = Math.max(this.gp, 0.1));
    this.speed = v / KTS;
    // steer with the nose wheel: tight when slow, gentle when fast
    const steer = cat || this.wire || this.held ? 0 : clamp(input.yaw + input.roll, -1, 1);
    this.steer = (this.steer || 0) + (steer - (this.steer || 0)) * (1 - Math.exp(-4 * dt));
    this.hdg += this.steer * 0.55 * Math.min(1, v / 5) / (1 + v / 16) * dt;
    // nose up to take off; tail-draggers lift their tail first
    const rot = s.rotate * KTS, tail = this.stand.pitch * (1 - clamp((v / rot - 0.35) / 0.3, 0, 1));
    const lift = clamp((v / rot - 0.86) / 0.14, 0, 1);
    const want = tail + lift * Math.max(0, this.pitch) * 0.19;
    this.gp += (want - this.gp) * (1 - Math.exp(-(want > this.gp ? 2.2 : 1.6) * dt));
    this.aoa = 0;
    // follow the ground
    const dx = Math.sin(this.hdg), dz = -Math.cos(this.hdg);
    this.vel.set(dx * v, 0, dz * v);
    p.x += dx * v * dt;
    p.z += dz * v * dt;
    // over the edge of the deck: flying, if you're fast enough
    if (deck && !W.ship(p.x, p.z)) {
      this.cat = null;
      this.wire = 0;
      this.onGround = false;
      this.airTime = 0;
      this.gp = Math.max(this.gp, v > rot ? 0.08 : 0);
      this.place();
      return this.events.push({ type: 'liftoff' });
    }
    const g = W.ground(p.x, p.z), h = THREE.MathUtils.lerp(this.wheels, this.stand.height, this.stand.pitch ? clamp(this.gp / this.stand.pitch, 0, 1) : 0);
    const ahead = W.ground(p.x + dx * 12, p.z + dz * 12), slope = deck ? 0 : (ahead - g) / 12;
    p.y += (g + h - p.y) * (1 - Math.exp(-14 * dt));
    this.place();
    if (slope) this.quat.multiply(tq.setFromAxisAngle(X, Math.atan(slope)));
    this.bump = paved ? 0 : Math.min(1, v / 40);
    this.gear = 1;
    this.flaps = this.braking && v > 20 ? 1 : 0.35;
    this.g = 1;
    this.fpm = 0;
    if (W.water(p.x, p.z)) {
      if (!s.floats) return this.events.push({ type: 'crash', why: 'water' });
      return void (this.afloat = true); // (down the beach and into the sea)
    }
    if (Math.abs(slope) > 0.3 && v > 12) return this.events.push({ type: 'crash', why: 'ground' });
    // off we go
    if (this.cat || this.wire || this.held) return;
    if ((v > rot && this.gp > 0.055 && this.pitch > 0.15) || (v > rot * 1.3 && this.throttle > 0.35)) {
      this.onGround = false;
      this.airTime = 0;
      this.gp = Math.max(this.gp, 0.05);
      this.place();
      p.y += 0.05;
      if (s.glider) this.tow = { x: p.x + dx * 1150, y: g + 1, z: p.z + dz * 1150, t: 0, from: g };
      this.events.push({ type: 'liftoff' });
    }
  }

  // on floats: slow and heavy at first, then up on the step, where they hardly touch the water any more
  stepWater(dt, input) {
    const s = this.spec, W = this.world, p = this.pos, rot = s.rotate * KTS;
    let v = this.speed * KTS;
    const u = v / rot, plane = clamp((u - 0.35) / 0.4, 0, 1), hump = Math.max(0, 1 - Math.abs(u - 0.36) / 0.3), pull = this.throttle;
    v = Math.max(0, v + (s.thrust * pull * (1 - Math.min(1, v / (s.fast * KTS))) - (v > 0.02 ? 0.3 + 0.9 * Math.min(1, u / 0.36) + 0.9 * hump - 0.25 * plane + (pull < 0.04 ? 0.5 * u : 0) : 0)) * dt);
    const steer = clamp(input.yaw + input.roll, -1, 1);
    this.steer = (this.steer || 0) + (steer - (this.steer || 0)) * (1 - Math.exp(-3 * dt));
    this.hdg += ((this.steer * 0.55 * Math.min(1, v / 3 + pull * 0.6)) / (1 + v / 11)) * dt;
    const dx = Math.sin(this.hdg), dz = -Math.cos(this.hdg), x = p.x + (dx * v + this.wind.x * 0.04) * dt, z = p.z + (dz * v + this.wind.z * 0.04) * dt;
    this.braking = false;
    this.gear = this.bump = this.aoa = this.fpm = 0;
    this.flaps = 0.5;
    this.g = 1;
    if (W.water(x, z) && !W.dock(x, z)) (p.x = x), (p.z = z);
    else if (!W.dock(x, z) && Math.abs(W.ground(x + dx * 10, z + dz * 10) - W.ground(x, z)) < 2 && v < 14) {
      // up a gentle beach on the wheels
      this.afloat = false;
      this.gear = 1;
      p.x = x;
      p.z = z;
    } else if (v > 9) return this.events.push({ type: 'crash', why: 'shore' });
    else v = 0;
    this.speed = v / KTS;
    this.vel.set(dx * v, 0, dz * v);
    const t = (this.sway = (this.sway || 0) + dt), calm = 1 - 0.7 * plane;
    p.y += (s.floats + plane * 0.24 + calm * (0.05 * Math.sin(t * 1.15) + 0.03 * Math.sin(t * 1.9 + 1)) - p.y) * (1 - Math.exp(-7 * dt));
    const want = 0.03 + hump * 0.1 * Math.min(1, pull * 2) + plane * (0.015 + Math.max(0, this.pitch) * 0.1) + calm * 0.013 * Math.sin(t * 0.95 + 2);
    this.gp += (want - this.gp) * (1 - Math.exp(-2.6 * dt));
    this.place();
    this.quat.multiply(tq.setFromAxisAngle(Z, calm * 0.017 * Math.sin(t * 1.35) + this.steer * Math.min(1, u * 2) * 0.05));
    if ((u > 1 && this.gp > 0.055 && this.pitch > 0.15) || (u > 1.28 && pull > 0.35)) {
      this.onGround = this.afloat = false;
      this.airTime = 0;
      this.gp = Math.max(this.gp, 0.06);
      this.place();
      p.y += 0.06;
      this.events.push({ type: 'liftoff' });
    }
  }

  // the winch at the end of the field pulls a glider up like a kite, and lets go at the top
  winch(dt, input, low) {
    const T = this.tow, h = this.pos.y - T.from, nose = Math.asin(clamp(this.forward(t2).y, -1, 1));
    T.t += dt;
    const want = Math.min(0.72, 0.1 + T.t * 0.17) * clamp((430 - h) / 130, 0.12, 1);
    this.quat.multiply(tq.setFromAxisAngle(X, clamp(want - nose, -0.5, 0.5) * 1.5 * dt));
    this.speed += (this.spec.approach * 1.2 - this.speed) * (1 - Math.exp(-1.4 * dt));
    if (h < 400 && T.t < 40 && this.throttle > 0.05 && !(input.pitch < -0.6 && low > 60)) return;
    this.tow = null;
    this.dead = true;
    this.throttle = 0;
    this.events.push({ type: 'release' });
  }

  stepAir(dt, input) {
    const s = this.spec, W = this.world, p = this.pos, q = this.quat;
    this.airTime += dt;
    this.braking = false;
    this.bump = 0;
    const before = t1.copy(this.vel);
    // controls work better when you're fast
    const auth = clamp((this.speed - s.slow * 0.6) / (s.approach * 2.13), 0.35, 1.15);
    q.multiply(tq.setFromAxisAngle(X, this.pitch * s.turn[0] * auth * dt));
    q.multiply(tq.setFromAxisAngle(Z, -this.roll * s.turn[1] * auth * dt));
    q.multiply(tq.setFromAxisAngle(Y, -this.yaw * s.turn[2] * auth * dt));
    // banking turns the plane, and it rolls back level by itself
    const bank = this.bank;
    q.premultiply(tq.setFromAxisAngle(Y, bank * 0.75 * Math.min(1, 0.25 + s.turn[1] / 3.4) * auth * dt));
    if (Math.abs(input.roll) < 0.1) q.multiply(tq.setFromAxisAngle(Z, -bank * 1.3 * Math.min(1, 0.35 + s.turn[1] / 3.4) * dt));
    q.normalize();

    const low = this.height, f = this.forward();
    // speed: throttle pushes, climbing slows you, diving speeds you up
    const drag = 1 - 0.05 * this.gear - 0.04 * this.flaps;
    const target = (s.slow + this.throttle * (s.fast - s.slow)) * drag;
    const da = clamp((target - this.speed) * 0.35, -s.push * 0.8 - 7, s.push);
    const pull = Math.min(110, s.push * 1.7 + 4);
    // (gliding: at a good speed you sink about 1 meter for every 11 forward, faster or slower is worse)
    if (this.tow) this.winch(dt, input, low);
    else if (this.dead) this.speed -= pull * ((0.06 + 0.02 * (this.speed / (s.approach * 1.2)) ** 2 + 0.012 * this.gear) * (s.glide || 1) + 0.085 * this.brake) * dt + f.y * pull * dt;
    else this.speed += da * dt - f.y * pull * dt;
    this.speed = clamp(this.speed, s.stall * 0.55, s.fast * 1.35);

    this.vel.copy(f).multiplyScalar(this.speed * KTS);
    // too slow: the nose drops and you sink
    this.stalling = this.speed < s.stall && low > 3;
    if (this.stalling) {
      const sink = clamp((s.stall - this.speed) / (s.stall * 0.35), 0, 1);
      this.vel.y -= sink * 14;
      const down = t2.crossVectors(f, Y);
      if (down.lengthSq() > 0.01 && f.y > -0.6) q.premultiply(tq.setFromAxisAngle(down.normalize(), -sink * 0.45 * dt));
    }
    // on floats, the last meters down to the water: it settles by itself
    if (s.floats && low <= 3.2 && this.speed < s.stall * 1.05 && this.throttle < 0.5) this.vel.y = Math.min(this.vel.y, -0.8);
    // a cushion of air near the ground helps to flare
    const landing = (this.gear > 0.5 || s.floats) && this.speed < s.approach * 1.35;
    if (landing && low < 16 && !W.ship(p.x, p.z) && this.vel.y < -1.2 && input.pitch > -0.3 && f.y < -0.01) {
      const axis = t2.crossVectors(f, Y).normalize();
      q.premultiply(tq.setFromAxisAngle(axis, (this.easy ? 0.08 : 0.05) * (1 - low / 16) * dt * (this.speed / 60)));
    }
    if (s.glider) {
      const want = !this.tow && input.throttle < -0.3 ? 1 : 0;
      this.brake += clamp(want - this.brake, -dt * 2.2, dt * 2.2);
      this.lift += ((this.tow ? 0 : W.rising(p.x, p.y, p.z, low)) - this.lift) * (1 - Math.exp(-1.6 * dt));
      p.y += this.lift * dt;
    }
    const under = W.ground(p.x, p.z);
    p.addScaledVector(this.vel, dt).addScaledVector(this.wind, dt);
    if (this.gust) p.addScaledVector(this.gust.push, dt), q.multiply(tq.setFromAxisAngle(Z, this.gust.roll * dt)).multiply(tq.setFromAxisAngle(X, this.gust.pitch * dt));
    this.fpm = (this.vel.y + this.lift) * 196.85;

    // slow planes fly with their nose a bit higher than where they're going (only the look)
    const aoa = clamp((s.approach * 1.95 - this.speed) / s.approach, 0, 1) * 0.095 * (s.aoa || 1);
    this.aoa += (aoa - this.aoa) * (1 - Math.exp(-1.5 * dt));
    // how hard you're turning, in g
    if (dt > 0) {
      const g = before.sub(this.vel).multiplyScalar(-1 / dt / 9.81).add(Y).dot(t2.set(0, 1, 0).applyQuaternion(q));
      this.g += (clamp(g, -4, 11) - this.g) * (1 - Math.exp(-5 * dt));
    }

    // wheels and flaps look after themselves (L moves the wheels by hand)
    const vy = this.vel.y, sea = s.hull && W.water(p.x, p.z);
    this.skim = false;
    this.skimT += dt;
    if (sea && (p.y <= s.hull + 0.03 || (this.skimT < 0.2 && this.pitch < 0.2 && p.y < s.hull + 1.5))) {
      // a flying boat touches the water: gently, and it skims along
      const nose = Math.asin(clamp(f.y, -1, 1)), bank0 = this.bank;
      if (-vy > (this.easy ? 13 : 9) || Math.abs(bank0) > 0.55 || nose < -0.32) return this.events.push({ type: 'crash', why: 'water' });
      if (this.skimT > 1.5) this.events.push({ type: 'skim' });
      this.skim = true;
      this.skimT = 0;
      p.y = s.hull;
      this.speed = Math.max(s.stall * 0.55, this.speed - 5 * dt);
      this.vel.y = this.fpm = 0; // (it stays down until you lift the nose)
      q.multiply(tq.setFromAxisAngle(Z, -bank0 * Math.min(1, 5 * dt)));
      if (nose < 0.03 || this.pitch < 0.2) q.multiply(tq.setFromAxisAngle(X, (0.03 - nose) * Math.min(1, 7 * dt)));
      if (this.manualGear) this.manualGear = null;
      this.gear = 0;
    }
    // floats come down on the water. (Their little wheels know by themselves when they're needed)
    const wet = !!s.floats && W.water(p.x, p.z);
    if (wet && p.y <= s.floats) {
      if (vy > 0 && this.airTime < 1) p.y = s.floats;
      else {
        const nose = Math.asin(clamp(f.y, -1, 1)), bank0 = Math.abs(this.bank);
        if (-vy > (this.easy ? 12 : 9.5) || bank0 > (this.easy ? 0.5 : 0.34) || nose < -0.3 || this.speed > s.approach * 2) return this.events.push({ type: 'crash', why: 'water' });
        this.onGround = this.afloat = true;
        this.hdg = this.heading;
        this.gp = clamp(nose + this.aoa, 0, 0.16);
        this.roll = this.steer = this.gear = 0;
        this.manualGear = null;
        p.y = s.floats;
        this.events.push({ type: 'touchdown', water: true, fpm: Math.max(0, -vy) * 196.85, bank: bank0, speed: this.speed, paved: false, x: p.x, z: p.z, hdg: this.hdg });
        return this.place();
      }
    }
    if (s.floats) this.gear = low < 12 ? +!wet : low < 60 ? +!W.water(p.x + this.vel.x * 1.2, p.z + this.vel.z * 1.2) : +(this.toRunway && low < 330 && vy < 1.5 && this.speed < s.approach * 1.6);
    else if (this.manualGear !== null) this.gear = this.manualGear;
    else if (s.fixedGear) this.gear = 1;
    else if (s.hull && !this.toRunway) this.gear = 0; // (coming down for the fire or the sea, not to land)
    else if (this.dead && low < 160) this.gear = 1; // (no second try, so out they come)
    else if (this.speed > s.approach * 1.6 || (low > 25 && vy > 1.5 && this.airTime > 1.5 && this.throttle > 0.45)) this.gear = 0;
    else if (low < 330 && this.speed < s.approach * 1.4 && this.airTime > 8 && this.throttle < 0.6) this.gear = 1;
    this.flaps = this.speed < s.approach * 1.2 ? 1 : this.speed < s.approach * 1.45 ? 0.5 : 0;

    // touching down
    if (low <= 0 && !sea && !wet) {
      const sink = Math.max(0, (W.ground(p.x, p.z) - under) / dt - vy), bankNow = Math.abs(this.bank), nose = Math.asin(clamp(f.y, -1, 1));
      if (W.water(p.x, p.z)) return this.events.push({ type: 'crash', why: 'water' });
      const ground = W.ground(p.x, p.z), steep = W.ship(p.x, p.z) ? 0 : Math.abs(W.ground(p.x + f.x * 20, p.z + f.z * 20) - ground) / 20;
      const L = this.easy ? [12, 0.5, -0.3, 2] : [9.5, 0.32, -0.24, 1.75]; // how hard, how tilted, how steep, how fast is still fine
      const why = this.skimT < 2 ? 'shore' : steep > 0.3 || sink > 16 ? 'ground' : this.gear < 0.9 ? 'gear' : sink > L[0] ? 'hard' : bankNow > L[1] || nose < L[2] ? 'angle' : this.speed > s.approach * L[3] ? 'fast' : steep > 0.16 ? 'ground' : null;
      if (why) return this.events.push({ type: 'crash', why });
      this.onGround = true;
      if (s.glider) (this.dead = false), (this.tow = null), (this.throttle = this.lift = 0);
      this.hdg = this.heading;
      this.gp = clamp(nose + this.aoa, 0, 0.16);
      this.roll = 0;
      p.y = ground + this.wheels;
      this.steer = 0;
      this.events.push({ type: 'touchdown', fpm: sink * 196.85, bank: bankNow, speed: this.speed, paved: W.paved(p.x, p.z), x: p.x, z: p.z, hdg: this.hdg });
      this.place();
    }
  }
}
