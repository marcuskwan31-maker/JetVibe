// Standing still in the air: how the helicopter flies, and the F-35B when it hangs on its fan and nozzle.
// Nose down = forwards, left and right turn it on the spot, more and less throttle go straight up and down.
// Let go of everything and it stays where it is.
import * as THREE from 'three';
import { KTS } from './flight.js';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), tq = new THREE.Quaternion();
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), toward = (a, b, step) => (a < b ? Math.min(b, a + step) : Math.max(b, a - step));

// s: which way it can go: forwards, backwards, sideways, up, down (m/s), how fast it gets going and turns
export const HELI = { back: 14, side: 13, up: 13, down: 11, gain: 6.5, turn: 1.25 };
export const JUMP = { fwd: 42, back: 16, side: 13, up: 13, down: 11, gain: 7, turn: 1.05 };
export const LIMIT = 270; // the F-35B can only stop when it's slower than this (kts)

// begin to hover with the speed it has now
export function startHover(f) {
  f.load = 0; // (something hangs on the rope: specials.js)
  const h = f.heading;
  f.hdg = h;
  const c = Math.cos(h), s = Math.sin(h);
  f.hover = { v: f.vel.x * s - f.vel.z * c, r: f.vel.x * c + f.vel.z * s, up: f.onGround ? 0 : f.vel.y, lever: 0, shown: -1, out: false, tilt: 0, roll: 0, yaw: 0 };
  f.cat = null;
  f.held = false;
  f.wire = 0;
}
// the F-35B: forwards again until the wings carry it
export function leaveHover(f) {
  if (f.hover) f.hover.out = true;
}

export function stepHover(f, dt, input) {
  const h = f.hover, spec = f.spec, H = spec.heli ? HELI : JUMP, W = f.world, p = f.pos, top = spec.heli ? spec.fast * KTS * (f.load ? 0.62 : 1) : H.fwd, calm = spec.calm || 1;
  f.airTime += dt;
  f.stalling = f.skim = f.braking = false;
  f.g = 1;
  f.aoa = 0;
  // up and down: the keys while you hold them; the slider stays where you put it
  if (h.shown >= 0 && Math.abs(f.throttle - h.shown) > 1e-6) h.lever = Math.abs(f.throttle - 0.5) < 0.09 ? 0 : clamp((f.throttle - 0.5) * 2.2, -1, 1);
  if (input.throttle) h.lever = 0;
  const lift = clamp(input.throttle + h.lever, -1, 1), low = p.y - f.wheels - W.ground(p.x, p.z);
  let ahead = clamp(input.fwd ?? input.pitch, -1, 1), up = lift > 0 ? lift * H.up : lift * H.down;
  if (h.out) (ahead = 1), (up = Math.max(up, low < 60 ? 5 : 1.5));
  // close to the ground it comes down gently by itself
  if (low < 26 && !h.out) up = Math.max(up, -(f.easy ? 1.5 : 2.2) - low * 0.36);
  if (f.onGround) {
    h.v = h.r = h.up = 0;
    f.speed = 0;
    f.vel.set(0, 0, 0);
    if (up > 0.5) {
      f.onGround = false;
      f.airTime = 0;
      f.events.push({ type: 'liftoff' });
    }
  }
  const quick = spec.heli ? calm : 1.2;
  if (!f.onGround) {
    // faster needs more time; letting go slows it down until it stands still
    const want = ahead > 0 ? ahead * (h.out ? spec.approach * 1.3 * KTS : top) : ahead * H.back, slow = Math.abs(ahead) < 0.05;
    h.v = toward(h.v, want, dt * (h.out ? 15 : slow || h.v > want + 1 ? (h.v > top * 1.05 ? 11 : Math.abs(h.v) > 18 ? 5.4 : 5) : H.gain * (1.15 - 0.6 * clamp(h.v / top, 0, 1))) * quick);
    h.r = toward(h.r, clamp(input.yaw, -1, 1) * H.side, dt * 7);
    h.up += (up - h.up) * (1 - Math.exp(-2.4 * dt));
  }
  const fast = clamp(h.v / Math.max(30, top), 0, 1), turn = clamp(input.roll, -1, 1);
  h.yaw += (turn - h.yaw) * (1 - Math.exp(-5 * dt));
  if (!f.onGround) f.hdg += h.yaw * H.turn * calm * (1 - 0.45 * fast) * dt;
  // how it leans: nose down to go, up to stop, and into the turn
  const lean = f.onGround ? f.stand.pitch : clamp(-0.17 * (h.v / top) - (Math.abs(ahead) > 0.05 ? ahead * 0.12 : clamp(-h.v / 14, -1, 1) * 0.1), -0.3, 0.24) * (spec.heli ? 1 : 0.45), roll = f.onGround ? 0 : -clamp(h.yaw * (0.08 + 0.5 * fast) + (h.r / H.side) * 0.16, -0.6, 0.6) * (spec.heli ? 1 : 0.6);
  h.tilt += (lean - h.tilt) * (1 - Math.exp(-3 * dt));
  h.roll += (roll - h.roll) * (1 - Math.exp(-3.2 * dt));
  f.quat.setFromAxisAngle(Y, -f.hdg).multiply(tq.setFromAxisAngle(X, h.tilt)).multiply(tq.setFromAxisAngle(Z, h.roll));
  f.pitch = clamp(input.pitch, -1, 1);
  f.roll = turn;
  f.yaw = input.yaw;
  f.throttle = h.shown = clamp(0.5 + (h.lever ? h.lever / 2.2 : lift * 0.5), 0, 1);
  f.gear = spec.fixedGear ? 1 : f.manualGear !== null ? f.manualGear : low < 70 && !h.out ? 1 : 0;
  f.flaps = spec.heli ? 0 : 1;
  if (f.onGround) return void (f.fpm = 0);
  const s = Math.sin(f.hdg), c = Math.cos(f.hdg);
  f.vel.set(s * h.v + c * h.r, h.up, -c * h.v + s * h.r);
  p.addScaledVector(f.vel, dt).addScaledVector(f.wind, dt * (f.easy ? 0.1 : 0.3));
  if (f.gust) p.addScaledVector(f.gust.push, dt * 0.5);
  f.speed = Math.hypot(h.v, h.r) / KTS;
  f.fpm = h.up * 196.85;
  // fast enough for the wings
  if (h.out && h.v > spec.approach * 1.2 * KTS) {
    f.hover = null;
    f.throttle = Math.max(0.75, f.throttle);
    f.airTime = 9;
    return;
  }
  // coming down on something
  const ground = W.ground(p.x, p.z);
  if (p.y - f.wheels > ground) return;
  const steep = W.pad(p.x, p.z) || W.ship(p.x, p.z) ? 0 : Math.max(Math.abs(W.ground(p.x + 4, p.z) - W.ground(p.x - 4, p.z)), Math.abs(W.ground(p.x, p.z + 4) - W.ground(p.x, p.z - 4))) / 8;
  const why = W.water(p.x, p.z) ? 'water' : f.gear < 0.9 ? 'gear' : h.up < -7.5 ? 'hard' : f.speed > 34 ? 'fast' : steep > 0.36 ? 'ground' : null;
  if (why) return f.events.push({ type: 'crash', why });
  p.y = ground + f.wheels;
  f.onGround = true;
  f.events.push({ type: 'touchdown', fpm: -h.up * 196.85, bank: Math.abs(h.roll), speed: f.speed, paved: true, x: p.x, z: p.z, hdg: f.hdg, hover: true });
  h.v = h.r = h.up = 0;
  h.lever = Math.min(0, h.lever);
}
