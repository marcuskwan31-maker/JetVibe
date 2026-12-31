// The landing helper: picks a runway, says one thing at a time to do ("Turn left", "Too high"),
// and gives a hand while you come in: it eases you towards the middle of the way down, keeps the
// speed up, and softens the last meters. Whatever you press yourself always counts more.
import { PLACES } from './worlddata.js';
import { bestEnd, canUse } from './missions.js';
import { surfaceAt } from './ground.js';
import { KTS } from './flight.js';
import { save } from './save.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const SLOPE = 0.0524; // 3 degrees down...
export const aim = (e) => (e.a.ship ? 80 : clamp(e.len * 0.16, 100, 320)); // ...to a spot this far (m) along the runway

export class Landing {
  constructor(touch) {
    this.touch = touch;
    this.reset();
  }
  reset() {
    this.end = null; // the runway end we're going for (missions.js: ends)
    this.final = false; // lined up well enough to be guided straight in
    this.own = false; // found by itself: you just happen to be coming in to land
    this.advice = null; // what the HUD shows
    this.mark = null; // where to fly first, until you're lined up
    this.away = 0; // seconds left of "I'm flying on instead"
    this.pickT = this.say = 0;
    this.last = '';
  }
  // how the plane is placed from this runway end: out (m before it), across (m right of its middle line)
  where(p, e) {
    return { out: -((p.x - e.x) * e.dx + (p.z - e.z) * e.dz), across: (p.x - e.x) * -e.dz + (p.z - e.z) * e.dx };
  }
  // big planes turn slowly: they need more room (1 = like Concorde)
  room(spec) {
    return clamp(0.62 / Math.min(1, 0.25 + spec.turn[1] / 3.4), 0.8, 1.5);
  }
  // where lining up starts: about half a minute out
  gate(spec) {
    return clamp(spec.approach * 28 * Math.max(1, this.room(spec)), 2600, 5600);
  }
  // the closest airport this plane can land at, with a clear way in
  nearest(f, spec) {
    let best = null, bd = 1e9;
    for (const a of PLACES) {
      if (!canUse(spec, a)) continue;
      const d = Math.hypot(a.x - f.pos.x, a.z - f.pos.z);
      if (d < bd) (bd = d), (best = a);
    }
    return best && { a: best, d: bd };
  }

  // every frame. target: the airport from a mission or the map (or null); fixed: the runway end a landing challenge wants
  update(dt, f, spec, target, fixed) {
    this.away = Math.max(0, this.away - dt);
    if (f.onGround) {
      this.final = false;
      if (!this.end) return void (this.advice = this.mark = null);
      this.mark = null;
      if (this.end.a.ship) {
        if (f.held || f.cat) return this.reset();
        return f.wire || this.where(f.pos, this.end).out > -118 ? this.set('brake', f.wire ? 'Caught' : 'Down', f.wire ? 'The cable stops you' : 'Keep it straight', { good: true }, dt) : this.set('bolt', 'Missed the cables', `${this.touch ? 'Slide the throttle up' : 'Hold Shift'} and fly on for another try`, {}, dt);
      }
      if (f.speed < 28 || f.throttle > 0.5) return this.reset();
      this.set('brake', f.throttle > 0.04 ? `${this.touch ? 'Slide the throttle down' : 'Hold Ctrl'} to brake` : 'Braking', 'Keep it straight', { good: f.throttle <= 0.04 }, dt);
      return;
    }
    const p = f.pos;
    if ((this.pickT -= dt) < 0) this.pick(f, spec, target, fixed), (this.pickT = this.end ? 1 : 0.5);
    const e = this.end;
    if (!e) return void (this.advice = this.mark = null);
    const { out, across } = this.where(p, e), G = this.gate(spec), v = Math.max(20, f.speed * KTS), dh0 = wrap(e.hdg - f.heading), AIM = aim(e);
    this.out = out;
    // on floats and well below the way down, over the sea: that's a water landing. Hands off
    if (spec.floats && !fixed && out > 150 && f.height < 45 && f.height < (out + AIM) * SLOPE * 0.55 && f.world.water(p.x, p.z)) return void ((this.away = 4), (this.final = this.own = false), (this.advice = this.mark = null));
    // lined up? (in a cone in front of the runway, and pointing in or far enough out to turn in)
    // Too high, too far off or already past it: around for another try
    if (!this.final) this.final = this.own || (out > G * 0.5 && Math.abs(across) < out * 0.36 && (Math.abs(dh0) < 1.2 || out > G * 0.95));
    else {
      const off = Math.abs(across), high = p.y - e.y - f.wheels - Math.max(0, out + AIM) * SLOPE;
      this.missed = !(out < 0 && out > -e.len * 0.8 && f.height < 25 && off < 60) && ((out < -e.len * 0.5 && f.height > 6) || out < -e.len * 0.8 || (out < 1300 && (Math.abs(dh0) > 0.9 || off > 70 + Math.max(0, out) * 0.3 || high > 55 + Math.max(0, out) * 0.09)) || off > Math.max(420, out * 0.8));
      if (this.missed) (this.final = this.own = false), (this.pickT = 0);
    }
    const hy = (o) => e.y + f.wheels + Math.max(0, o + AIM) * SLOPE; // the way down
    let tx, tz, ty;
    if (this.final) {
      // aim for the middle line a few seconds ahead (from far away: for the start of the way down)
      const ahead = out > G * 1.4 ? out - G : Math.max(300, v * clamp(3 + out / 450, 4.5, 9) * this.room(spec));
      (tx = e.x - e.dx * (out - ahead)), (tz = e.z - e.dz * (out - ahead)), (ty = hy(Math.min(out, G * 1.25)));
      this.mark = null;
    } else {
      // first to a spot in front of the runway, a little to this side of its middle line
      const s = Math.sign(across || 1) * G * 0.26;
      (tx = e.x - e.dx * G - e.dz * s), (tz = e.z - e.dz * G + e.dx * s), (ty = Math.max(hy(G), surfaceAt(tx, tz) + 150));
      this.mark = { x: tx, y: ty, z: tz, label: 'Line up here', guide: true };
    }
    // the way to go, leaning into the wind
    const go = Math.atan2(tx - p.x, -(tz - p.z)), cross = f.wind.x * Math.cos(go) + f.wind.z * Math.sin(go);
    this.turn = wrap(go - Math.asin(clamp(cross / v, -0.4, 0.4)) - f.heading);
    this.far = Math.hypot(tx - p.x, tz - p.z);
    // hills on the way: stay well above them
    let hill = -1e3;
    for (const s of [1.5, 3, 5, 7, 9]) hill = Math.max(hill, surfaceAt(p.x + f.vel.x * s, p.z + f.vel.z * s));
    this.hill = (!this.final || out > 1200) && hill + 55 > p.y;
    this.up = Math.max(ty, this.hill ? hill + 90 : -1e3) - p.y;
    this.tell(dt, f, spec, e, out, across, G);
  }
  pick(f, spec, target, fixed) {
    const p = f.pos;
    if (fixed) return void (this.end = fixed);
    if (target) {
      this.own = false;
      const e = bestEnd(target, p.x, p.z, spec.runway), old = this.end;
      if (!old || old.a !== target) (this.end = e), (this.final = false);
      else if (!this.final && e.name !== old.name) {
        const far = (q) => Math.hypot(q.x - q.dx * 3500 - p.x, q.z - q.dz * 3500 - p.z);
        if (far(e) < far(old) - 2500) this.end = e;
      }
      return;
    }
    // nobody asked, but slow, low and pointing at a runway: that's a landing
    const near = this.nearest(f, spec);
    let e = null;
    if (near && near.d < 7500 && f.speed < spec.approach * 1.55 && f.height < 600 && f.airTime > 20) {
      e = this.own && this.end && this.end.a === near.a ? this.end : bestEnd(near.a, p.x, p.z, spec.runway);
      const { out, across } = this.where(p, e);
      if (out < -e.len * 0.6 || Math.abs(across) > out * 0.3 + 120 || Math.abs(wrap(e.hdg - f.heading)) > 0.6 || this.away > 0) e = null;
      else if (spec.floats && (Math.abs(across) > out * 0.07 + 50 || Math.abs(wrap(e.hdg - f.heading)) > 0.2)) e = null; // (it may just as well be going for the sea)
    }
    if (!e) (this.final = false), (this.own = false);
    else this.own = true;
    this.end = e;
  }

  // one thing at a time: the most important one
  tell(dt, f, spec, e, out, across, G) {
    const t = this.touch, inv = save.settings.invert, deg = Math.round(Math.abs(this.turn) * 57.3), side = this.turn > 0 ? 'right' : 'left';
    const up = t ? `Push the stick ${inv ? 'down' : 'up'}` : `Hold ${inv ? 'S' : 'W'}`, down = t ? `Push the stick ${inv ? 'up' : 'down'}` : `Hold ${inv ? 'W' : 'S'}`;
    const roll = t ? `Push the stick ${side}` : `Hold ${side === 'left' ? 'A' : 'D'}`, less = t ? 'Slide the throttle down' : 'Hold Ctrl', more = t ? 'Slide the throttle up' : 'Hold Shift';
    const name = e.a.ship ? e.a.name : `${e.a.name}, runway ${e.name}`, km = `${(Math.max(0, out) / 1000).toFixed(1)} km to go`, h = f.height, fast = f.speed / spec.approach;
    const near = this.final && out < G * 1.7, g = { out }, most = save.settings.assist ? 1.55 : 1.3; // (with landing help, the last bit of slowing down happens by itself)
    if (near) (g.x = clamp(this.turn / 0.3, -1, 1)), (g.y = clamp(this.up / (25 + Math.max(0, out) * 0.05), -1, 1)); // the little picture: where the way down is
    const say = (id, main, sub, good) => this.set(id, main, sub, { ...g, good }, dt);
    if (this.hill) return say('up', 'Climb over the hills', up);
    if (this.final && e.a.ship && out < 260 && h < 40) return say('hold', 'Keep it coming', 'Straight into the cables. No need to lift the nose', true);
    if (this.final && !e.a.ship && out < 600 && h < clamp(f.speed * 0.055, 3.5, 9)) return say('flare', fast > 1.4 ? 'Too fast, let it slow down' : 'Nose up a little', `${up} softly, and let the plane settle`);
    if (fast > most && (near || this.far < G * 2.6)) return say('slow', 'Slow down', `${less} until you're at ${Math.round((spec.approach * (this.final ? 1.05 : 1.35)) / 5) * 5} kts`);
    if (near && fast < 0.9) return say('fast', 'A bit more speed', `${more}. ${spec.approach} kts is good`);
    const eT = Math.abs(this.turn) / (this.last.startsWith('turn') ? 0.07 : near ? 0.12 : 0.2), eH = near ? Math.abs(this.up) / (16 + Math.max(0, out) * 0.02) : 0;
    if (eT > 1 && eT > eH * 0.8) return say(`turn ${side}`, `Turn ${side}`, near ? `${roll}. The runway should be straight ahead` : `${roll} for about ${Math.max(5, Math.round(deg / 5) * 5)}°. ${name}`);
    if (eH > 1) return this.up < 0 ? say('down', 'Too high', `${down} a little`) : say('up', 'Too low', `${up} a little`);
    if (this.final) return say('good', near ? 'Looking good' : 'Fly straight ahead', `${name}, ${km}`, true);
    say('go', this.missed ? 'Around for another try' : 'Fly to the blue mark', `${name}. You turn in to land there`, true);
  }
  set(id, main, sub, more, dt) {
    // (stays for a moment, so it doesn't flicker between two things)
    this.say -= dt;
    if (this.advice && id !== this.last && this.say > 0 && id !== 'flare' && id !== 'brake') return void Object.assign(this.advice, more, { good: this.advice.good });
    if (id !== this.last) this.say = 0.8;
    this.last = id;
    this.advice = { id, main, sub, ...more };
  }

  // the helping hand: input is what the player presses; k: how much help (0 to 1)
  help(dt, f, spec, input, k) {
    if (!k || f.onGround || !this.end) return input;
    if (input.throttle > 0 && this.final) this.away = 5; // more throttle: you'd rather fly on
    const v = f.speed * KTS, slow = clamp((1.85 - f.speed / spec.approach) / 0.3, 0, 1), G = this.gate(spec), final = this.final;
    if (this.away > 0 || !slow || (final ? this.out > G * 2.2 : this.far > G * 2.6 || f.airTime < 25)) return input;
    const K = k * slow, low = f.height, out = { ...input }, ship = this.end.a.ship, over = final && !ship && this.out < 900 && low < 70, auth = clamp((f.speed - spec.slow * 0.6) / (spec.approach * 2.13), 0.35, 1.15);
    // the wheels come out in time
    if (final && f.manualGear === null && low < 330 && f.speed < spec.approach * 1.58) f.gear = 1;
    // steer: bank gently towards where to go
    const u = { roll: input.roll * (final ? 0.6 : 0.85), pitch: input.pitch * (over ? 0.35 : 0.8) }; // (gentler controls while it helps)
    if (Math.abs(f.bank) > 0.75 && u.roll * -f.bank > 0) u.roll = 0; // (that's tilted enough)
    const lim = low < 12 ? 0.12 : low < 40 ? 0.25 : final && this.out < 1500 ? 0.35 : 0.6, bank = clamp(this.turn * (final ? 1.5 : 1.1), -lim, lim);
    out.roll = clamp(u.roll + clamp((bank + f.bank) * 1.8, -0.7, 0.7) * K * (1 - Math.min(1, Math.abs(input.roll) * 1.3)), -1, 1);
    out.yaw = clamp(input.yaw + clamp(this.turn * 3, -1, 1) * 0.6 * K, -1, 1);
    // up and down: along the slope, then a soft round-out just above the runway
    const soft = 1.5 + low * 0.3, slope = final ? v * SLOPE - clamp(this.up * 0.14, -v * 0.07, v * 0.1) : -clamp(this.up * 0.12, -v * 0.1, v * 0.13);
    const sink = this.hill ? -v * 0.2 : over || (final && low < 16 && !ship) ? Math.min(soft, Math.max(1.5, slope)) : slope;
    const want = Math.asin(clamp(-sink / Math.max(20, v), -0.2, 0.22)), now = Math.asin(clamp(f.forward().y, -1, 1)), hold = over ? 1 : 1 - Math.min(1, Math.abs(input.pitch) * 1.3);
    let push = clamp(((want - now) * 2.6) / (auth * spec.turn[0]), over ? -0.7 : -0.35, low < 40 || this.hill ? 1 : 0.6) * K * hold;
    if ((low < 30 && !(ship && final) && -f.vel.y > soft * 1.15) || this.hill) push = Math.max(push, clamp(((want - now) * 3) / (auth * spec.turn[0]), 0, 1) * k); // (about to hit something: always)
    out.pitch = clamp(u.pitch + push, -1, 1);
    // the speed: slowing down is up to you, then it's held
    if (final && !ship && low < 7 && this.out < 300) f.throttle = Math.max(0, f.throttle - dt * 0.8), (out.throttle = 0);
    else if (f.speed < spec.approach * 1.6 && input.throttle <= 0) {
      const goal = spec.approach * (final && this.out < G * 1.2 ? 1.07 : 1.35), thr = clamp((goal / (1 - 0.05 * f.gear - 0.04 * f.flaps) - spec.slow) / (spec.fast - spec.slow) + (goal - f.speed) * 0.012, 0, 1);
      f.throttle += (thr - f.throttle) * (1 - Math.exp(-2.5 * dt)) * k;
      out.throttle = 0;
    }
    return out;
  }
}