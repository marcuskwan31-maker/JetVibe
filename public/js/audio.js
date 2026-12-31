// Sound, all made in code (no sound files): a different engine for every kind of plane, wind,
// wheels, warnings, small interface sounds, spoken heights while landing, and slow music.
import { save } from './save.js';

// tone: [wave, pitch at idle, pitch at full, loudness, filter at idle, filter at full]; whine: the
// high fan note; rush: the noise of the jet; roar: the afterburner
const ENGINES = {
  piston: { tones: [['sawtooth', 26, 84, 0.12, 260, 900], ['square', 52, 168, 0.045, 300, 1200]], whine: 0, rush: 0.02, roar: 0, chop: 13 },
  merlin: { tones: [['sawtooth', 34, 118, 0.12, 320, 1500], ['sawtooth', 51.3, 178, 0.08, 380, 1900], ['square', 68, 236, 0.03, 500, 2200]], whine: 0.004, rush: 0.03, roar: 0, chop: 9 },
  radial: { tones: [['sawtooth', 27, 88, 0.13, 260, 1050], ['sawtooth', 40.6, 132, 0.08, 300, 1300], ['square', 54, 177, 0.035, 380, 1400]], whine: 0.002, rush: 0.03, roar: 0, chop: 8 },
  turboprop: { tones: [['sawtooth', 48, 98, 0.1, 240, 980], ['sawtooth', 96.6, 197, 0.045, 380, 1500]], whine: 0.011, rush: 0.05, roar: 0, chop: 17, notes: [780, 1500] },
  fan: { tones: [['sawtooth', 38, 82, 0.05, 160, 420]], whine: 0.016, rush: 0.085, roar: 0, notes: [620, 1750] },
  turbojet: { tones: [['sawtooth', 44, 96, 0.055, 200, 560]], whine: 0.02, rush: 0.12, roar: 0.16, notes: [900, 2500] },
  rotor: { tones: [['sawtooth', 30, 38, 0.17, 170, 330], ['square', 60, 76, 0.05, 240, 520]], whine: 0.017, rush: 0.05, roar: 0, notes: [1150, 1500], beat: [11.5, 0.85] },
  wind: { tones: [], whine: 0, rush: 0, roar: 0, air: 5 }, // (a glider: only the air)
  tilt: { tones: [['sawtooth', 32, 52, 0.15, 190, 480], ['sawtooth', 64.5, 105, 0.05, 280, 760]], whine: 0.015, rush: 0.06, roar: 0, notes: [980, 1550], beat: [13, 0.6] },
  burner: { tones: [['sawtooth', 42, 98, 0.06, 200, 620]], whine: 0.013, rush: 0.11, roar: 0.26, notes: [800, 2300] },
};

export class Sound {
  constructor() {
    this.ctx = null;
    this.type = '';
    this.spoken = 0;
  }
  get muted() {
    return save.settings.volume <= 0;
  }
  // browsers only allow sound after a click / key press
  start() {
    if (this.ctx) return this.ctx.state === 'suspended' && !this.silent && this.ctx.resume();
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -14;
    lim.ratio.value = 6;
    this.out = ctx.createGain(); // (closed while the game is paused)
    this.master.connect(lim).connect(this.out).connect(ctx.destination);
    // everything outside the cockpit goes through a filter, which closes when you sit inside
    this.world = ctx.createBiquadFilter();
    this.world.type = 'lowpass';
    this.world.frequency.value = 18000;
    this.worldGain = ctx.createGain();
    this.world.connect(this.worldGain).connect(this.master);
    this.ui = ctx.createGain();
    this.ui.gain.value = 0.5;
    this.ui.connect(this.master);

    const len = ctx.sampleRate * 3;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    this.brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0), b = this.brown.getChannelData(0);
    for (let i = 0, y = 0; i < len; i++) (d[i] = Math.random() * 2 - 1), (y = (y + 0.03 * d[i]) / 1.03), (b[i] = y * 5);
    for (let i = 0; i < 4000; i++) b[i] = (b[i] * i + b[len - 4000 + i] * (4000 - i)) / 4000; // (no click where it repeats)
    this.rush = this.band(this.noise, 'bandpass', 700, 0.7);
    this.roar = this.band(this.brown, 'lowpass', 300, 0.4);
    this.wind = this.band(this.noise, 'lowpass', 500, 0.3);
    this.wheels = this.band(this.brown, 'bandpass', 90, 0.8);
    this.drops = [this.band(this.noise, 'bandpass', 3400, 0.4), this.band(this.noise, 'bandpass', 900, 0.5)];
    this.whine = [1, 1.498].map((k) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      g.gain.value = 0;
      o.connect(g).connect(this.world);
      o.start();
      return { o, g, k };
    });
    this.tones = [];
    this.setVolume();
    this.makeMusic();
    if (this.type) this.engine(this.type, true);
    if (this.silent) this.pause('silent');
  }
  band(buffer, type, freq, q) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = buffer;
    s.loop = true;
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    g.gain.value = 0;
    s.connect(f).connect(g).connect(this.world);
    s.start();
    return { s, f, g };
  }
  setVolume() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(save.settings.volume, t, 0.05);
    if (this.music) this.music.gain.setTargetAtTime(save.settings.music * 0.9, t, 0.1);
  }
  // switch to another kind of engine
  engine(type, force = false) {
    if (type === this.type && !force) return;
    this.type = type;
    if (!this.ctx) return;
    for (const t of this.tones) t.o.stop(this.ctx.currentTime + 0.1);
    if (this.beat) this.beat.stop(this.ctx.currentTime + 0.1);
    this.beat = null;
    const E = ENGINES[type];
    // (a rotor: every blade that comes by is a beat)
    if (E.beat) (this.beat = this.ctx.createOscillator()), (this.beat.type = 'sawtooth'), (this.beat.frequency.value = E.beat[0]), this.beat.start();
    this.tones = E.tones.map(([wave, , , v, f]) => {
      const o = this.ctx.createOscillator(), fl = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      o.type = wave;
      fl.type = 'lowpass';
      fl.frequency.value = f;
      g.gain.value = 0;
      if (this.beat) {
        const m = this.ctx.createGain(), k = this.ctx.createGain();
        k.gain.value = E.beat[1];
        this.beat.connect(k).connect(m.gain);
        o.connect(fl).connect(m).connect(g).connect(this.world);
      } else o.connect(fl).connect(g).connect(this.world);
      void v;
      o.start();
      return { o, fl, g };
    });
  }
  // every frame. s: { rpm 0..1, fire 0..1, speed (kts), inside, near 0..1 (how loud), pitch (doppler), wheels 0..1 }
  update(s) {
    if (!this.ctx || !this.type || this.silent) return;
    const t = this.ctx.currentTime, E = ENGINES[this.type], k = 0.12, set = (p, v) => p.setTargetAtTime(v, t, k), dop = s.pitch || 1, n = s.near ?? 1;
    const r = Math.max(0, (s.rpm - 0.28) / 0.72), on = Math.min(1, s.rpm / 0.28);
    E.tones.forEach(([, f0, f1, v, l0, l1], i) => {
      const q = this.tones[i];
      if (!q) return;
      const wob = E.chop ? 1 + Math.sin(t * (E.chop + r * 20)) * 0.012 : 1;
      set(q.o.frequency, (f0 + (f1 - f0) * r) * dop * wob);
      set(q.fl.frequency, l0 + (l1 - l0) * r);
      set(q.g.gain, v * (0.45 + 0.55 * r) * on * n);
    });
    const [w0, w1] = E.notes || [500, 900];
    for (const w of this.whine) set(w.o.frequency, (w0 + (w1 - w0) * r) * w.k * dop), set(w.g.gain, E.whine * (0.5 + 0.5 * r) * on * n * (w.k > 1 ? 0.5 : 1));
    set(this.rush.f.frequency, (380 + r * 1300) * dop);
    set(this.rush.g.gain, E.rush * (0.25 + 0.75 * r) * on * n);
    set(this.roar.f.frequency, 160 + s.fire * 320);
    set(this.roar.g.gain, E.roar * s.fire * 2.4 * n);
    set(this.wind.f.frequency, 260 + Math.min(900, s.speed) * 2.2);
    set(this.wind.g.gain, Math.min(0.14, (s.speed / 700) ** 1.5 * 0.13 * (E.air || 1)) * (s.inside ? 1.5 : 1) * n);
    set(this.wheels.f.frequency, 60 + s.speed * 0.9);
    set(this.wheels.g.gain, (s.wheels || 0) * Math.min(1, s.speed / 90) * 0.5);
    set(this.world.frequency, s.inside ? 1100 : 17000);
    set(this.worldGain.gain, s.quiet ? 0.25 : this.held ? 0 : s.inside ? 0.85 : 1);
  }

  // ---- short sounds ----
  beep(freq, at, len, vol, type = 'sine', to = this.ui) {
    if (!this.ctx || this.silent) return;
    const t = this.ctx.currentTime + at, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(to);
    o.start(t);
    o.stop(t + len + 0.05);
  }
  burst(buffer, len, vol, f0, f1, type = 'lowpass', at = 0) {
    if (!this.ctx || this.silent) return;
    const t = this.ctx.currentTime + at, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = buffer;
    f.type = type;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + len);
  }
  click() {
    this.beep(1150, 0, 0.05, 0.12, 'triangle');
  }
  tick() {
    this.beep(880, 0, 0.09, 0.16, 'triangle');
    this.beep(1320, 0.05, 0.1, 0.12, 'triangle');
  }
  chime(i = 0) {
    const n = [0, 2, 4, 7, 9, 12, 14, 16][i % 8];
    this.beep(523 * 2 ** (n / 12), 0, 0.4, 0.3);
    this.beep(784 * 2 ** (n / 12), 0.06, 0.5, 0.2);
  }
  cash() {
    [1047, 1319, 1568].forEach((f, i) => this.beep(f, i * 0.07, 0.4, 0.2, 'triangle'));
  }
  win() {
    [523, 659, 784, 1047].forEach((f, i) => this.beep(f, i * 0.13, 0.9, 0.26, 'triangle'));
  }
  lose() {
    [392, 330, 262].forEach((f, i) => this.beep(f, i * 0.18, 0.7, 0.2, 'triangle'));
  }
  alarm(kind) {
    if (kind === 'stall') this.beep(420, 0, 0.16, 0.24, 'square');
    else [560, 720].forEach((f, i) => this.beep(f, i * 0.12, 0.14, 0.2, 'square'));
  }
  screech(hard) {
    if (!this.ctx) return;
    this.burst(this.noise, 0.32, 0.1 + 0.2 * hard, 2600, 900, 'bandpass');
    this.burst(this.brown, 0.5, 0.35 + 0.7 * hard, 240, 60);
  }
  gearMove() {
    if (!this.ctx) return;
    this.burst(this.brown, 1.5, 0.22, 420, 240, 'bandpass');
    this.burst(this.brown, 0.2, 0.5, 200, 60, 'lowpass', 1.5);
  }
  boom(near = 1) {
    if (!this.ctx) return;
    this.burst(this.brown, 2.8, 2.2 * near, 900, 50);
    this.burst(this.noise, 1.1, 0.5 * near, 3000, 200);
  }
  splash() {
    if (!this.ctx) return;
    this.burst(this.noise, 1.9, 0.7, 2400, 260);
    this.burst(this.brown, 1.2, 1.2, 300, 60);
  }
  // a rocket, 0 to 1: a deep roar that shakes, and the crackle on top of it
  rocket(k) {
    if (!this.ctx || this.silent || (k < 0.002 && !this.rocking)) return;
    this.rockets ||= [this.band(this.brown, 'lowpass', 210, 0.5), this.band(this.noise, 'bandpass', 640, 0.4)];
    this.rocking = k >= 0.002;
    const t = this.ctx.currentTime, r = Math.random();
    this.rockets[0].g.gain.setTargetAtTime(Math.min(1.3, k) * (1.5 + r * 0.5), t, 0.06);
    this.rockets[1].g.gain.setTargetAtTime(Math.min(1.3, k) ** 1.4 * (r > 0.6 ? 0.42 : 0.13), t, 0.025);
  }
  // rain (0 to 1), and thunder from so many meters away: it takes 3 seconds for every kilometer
  rain(k) {
    if (!this.ctx || this.silent || (!k && !this.raining)) return;
    this.raining = k > 0.001;
    const t = this.ctx.currentTime;
    this.drops.forEach((d, i) => d.g.gain.setTargetAtTime(k * [0.045, 0.06][i], t, 0.3));
  }
  thunder(d) {
    if (!this.ctx) return;
    const at = d / 343, near = 1.7 / (1 + d / 2400), r = Math.random;
    if (d < 3600) this.burst(this.noise, 0.7, 0.4 * near, 3200, 300, 'lowpass', at);
    this.burst(this.brown, 2.6, 1.5 * near, 700 / (1 + d / 4000), 45, 'lowpass', at);
    for (let i = 0; i < 5; i++) this.burst(this.brown, 1.8 + r() * 1.7, near * (0.95 - i * 0.14), 320 / (1 + d / 5000), 38, 'lowpass', at + 0.35 + i * (0.4 + r() * 0.5));
  }
  // the carrier: the catapult's rush of steam, and the cable
  launch() {
    if (!this.ctx) return;
    this.burst(this.noise, 2.3, 0.55, 900, 5200, 'bandpass');
    this.burst(this.brown, 2.2, 1.3, 90, 260);
    this.burst(this.brown, 0.5, 2, 300, 50, 'lowpass', 2.05);
    this.burst(this.noise, 2.6, 0.16, 4200, 900, 'bandpass', 2.1);
  }
  trap() {
    if (!this.ctx) return;
    this.burst(this.brown, 0.4, 1.8, 420, 60);
    this.burst(this.noise, 1.9, 0.22, 2600, 420, 'bandpass', 0.05);
    this.burst(this.brown, 1.6, 0.7, 240, 60, 'lowpass', 0.1);
  }
  // the click and hiss of a radio
  squelch() {
    if (!this.ctx) return;
    this.burst(this.noise, 0.09, 0.16, 3200, 1800, 'bandpass');
    this.burst(this.noise, 0.22, 0.035, 2400, 1600, 'bandpass', 0.08);
  }
  // a camera
  shutter() {
    if (!this.ctx) return;
    this.burst(this.noise, 0.05, 0.5, 6000, 2500, 'bandpass');
    this.burst(this.noise, 0.07, 0.4, 3500, 1500, 'bandpass', 0.09);
  }
  // a weather balloon
  pop() {
    if (!this.ctx) return;
    this.burst(this.noise, 0.09, 0.9, 5200, 700);
    this.burst(this.noise, 0.7, 0.16, 2600, 700, 'bandpass', 0.05);
  }
  // water on a fire, and the hull touching the sea
  hiss() {
    if (!this.ctx) return;
    this.burst(this.noise, 1.8, 0.3, 5200, 900, 'bandpass');
  }
  touchSea() {
    if (!this.ctx) return;
    this.burst(this.noise, 0.9, 0.35, 1900, 500);
    this.burst(this.brown, 0.6, 0.7, 260, 70);
  }
  // practice bombs: letting go, and the bang (which takes a moment to reach you)
  drop() {
    if (!this.ctx) return;
    this.burst(this.brown, 0.18, 0.8, 260, 80);
  }
  // a parachute opening, and a crate touching down
  chute(dist) {
    if (!this.ctx) return;
    const near = 1 / (1 + dist / 260);
    this.burst(this.noise, 0.28, 0.5 * near, 900, 240, 'bandpass');
    this.burst(this.brown, 0.4, 1.1 * near, 260, 70, 'lowpass', 0.04);
  }
  thud(dist, water) {
    if (!this.ctx) return;
    const near = 1 / (1 + dist / 260);
    this.burst(this.brown, 0.35, 1.4 * near, 220, 50);
    if (water) this.burst(this.noise, 1, 0.4 * near, 2200, 400);
  }
  blast(dist, size, water) {
    if (!this.ctx) return;
    const near = Math.min(1.25, Math.sqrt(size) * 0.85) / (1 + dist / 1300), at = Math.min(3, dist / 343);
    if (near < 0.02) return;
    this.burst(this.brown, 2.4 + Math.min(2.5, size * 0.2), 2.4 * near, 1100 / (1 + dist / 1800), 40, 'lowpass', at);
    this.burst(this.noise, water ? 1.5 : 0.7, 0.4 * near, 2600, 220, 'lowpass', at);
  }
  // fireworks: a soft thump, later and duller the further away it is
  firework(dist, big, crackle) {
    if (!this.ctx || dist > 7000) return;
    const near = (big ? 1.2 : 0.8) / (1 + dist / 700), at = dist / 343;
    this.burst(this.brown, big ? 1.7 : 1.1, 1.5 * near, 900 / (1 + dist / 1500), 45, 'lowpass', at);
    if (crackle && dist < 2600) for (let i = 0; i < 9; i++) this.burst(this.noise, 0.05, 0.22 * near, 5200, 1500, 'bandpass', at + 1.3 + Math.random() * 1.2);
  }
  // a height or a warning, spoken
  say(text, now = false) {
    if (!save.settings.voice || this.muted || this.silent || !window.speechSynthesis || !this.ctx) return;
    try {
      if (now) speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      this.voice ||= speechSynthesis.getVoices().find((v) => /en[-_](GB|US)/i.test(v.lang) && v.localService) || null;
      if (this.voice) u.voice = this.voice;
      u.lang = 'en-US';
      u.rate = 1.25;
      u.pitch = 0.75;
      u.volume = Math.min(1, save.settings.volume);
      speechSynthesis.speak(u);
    } catch (e) {}
  }

  // ---- music: soft chords with an echo ----
  makeMusic() {
    const ctx = this.ctx;
    this.music = ctx.createGain();
    this.music.gain.value = save.settings.music * 0.9;
    const delay = ctx.createDelay(2), fb = ctx.createGain(), wet = ctx.createGain();
    delay.delayTime.value = 0.46;
    fb.gain.value = 0.42;
    wet.gain.value = 0.4;
    this.music.connect(this.master);
    this.music.connect(delay);
    delay.connect(fb).connect(delay);
    delay.connect(wet).connect(this.master);
    this.nextChord = ctx.currentTime + 0.5;
    this.chord = 0;
    this.timer = setInterval(() => this.schedule(), 250);
  }
  schedule() {
    if (save.settings.music <= 0 || this.muted || this.ctx.state !== 'running') return void (this.nextChord = Math.max(this.nextChord, this.ctx.currentTime + 0.2));
    // two parts that take turns, as note numbers, each chord 5 seconds
    const A = [[50, 57, 62, 65], [46, 53, 62, 65], [53, 57, 60, 65], [48, 55, 60, 64]], B = [[55, 58, 62, 65], [50, 57, 62, 65], [46, 53, 58, 62], [45, 52, 57, 60]];
    while (this.nextChord < this.ctx.currentTime + 1) {
      const t = this.nextChord, part = Math.floor(this.chord / 8) % 3 === 2 ? B : A, notes = part[this.chord % 4];
      for (const n of notes) this.pad(n, t, 5.6, 0.03);
      this.pad(notes[0] - 12, t, 5.6, 0.05);
      this.chord++;
      this.nextChord += 5;
    }
  }
  freq(note) {
    return 440 * Math.pow(2, (note - 69) / 12);
  }
  pad(note, t, len, vol) {
    const ctx = this.ctx, g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(420, t);
    f.frequency.linearRampToValueAtTime(1300, t + len * 0.5);
    f.frequency.linearRampToValueAtTime(400, t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 1.8);
    g.gain.linearRampToValueAtTime(vol * 0.8, t + len - 1.6);
    g.gain.linearRampToValueAtTime(0, t + len);
    for (const det of [-6, 6]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = this.freq(note);
      o.detune.value = det + (Math.random() - 0.5) * 4;
      o.connect(f);
      o.start(t);
      o.stop(t + len + 0.1);
    }
    f.connect(g).connect(this.music);
  }
  // how: false (flying), 'menu' (no engines, but the music goes on) or 'silent' (paused: no sound at all)
  pause(how) {
    this.held = !!how;
    this.silent = how === 'silent';
    if (how && window.speechSynthesis) speechSynthesis.cancel();
    if (!this.ctx) return;
    clearTimeout(this.stopT);
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(this.silent ? 0 : 1, t, this.silent ? 0.015 : 0.06);
    this.worldGain.gain.setTargetAtTime(how ? 0 : 1, t, 0.08);
    if (this.silent) this.stopT = setTimeout(() => this.ctx.suspend(), 90); // (after a very short fade, so it doesn't click)
    else if (this.ctx.state === 'suspended') this.ctx.resume();
  }
}
