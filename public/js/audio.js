// Sound, all made in code (no sound files): the engine, the wind, and slow chill music.
export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('jetvibe_muted') === '1';
  }
  // browsers only allow sound after a click / key press
  start() {
    if (this.ctx) return this.ctx.resume();
    const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(ctx.destination);

    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loopNoise = () => {
      const s = ctx.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      s.start();
      return s;
    };

    // engine: a low hum plus a jet "whoosh"
    this.hum = ctx.createOscillator();
    this.hum.type = 'sawtooth';
    this.humFilter = ctx.createBiquadFilter();
    this.humFilter.type = 'lowpass';
    this.humFilter.frequency.value = 300;
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0.05;
    this.hum.connect(this.humFilter).connect(this.humGain).connect(this.master);
    this.hum.start();
    this.jetFilter = ctx.createBiquadFilter();
    this.jetFilter.type = 'bandpass';
    this.jetFilter.Q.value = 0.8;
    this.jetGain = ctx.createGain();
    this.jetGain.gain.value = 0.08;
    loopNoise().connect(this.jetFilter).connect(this.jetGain).connect(this.master);
    // wind gets louder the faster you go
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'lowpass';
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    loopNoise().connect(this.windFilter).connect(this.windGain).connect(this.master);

    // music: soft chords with an echo
    this.music = ctx.createGain();
    this.music.gain.value = 0.55;
    const delay = ctx.createDelay(2);
    delay.delayTime.value = 0.42;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    this.music.connect(this.master);
    this.music.connect(delay);
    delay.connect(fb).connect(delay);
    delay.connect(wet).connect(this.master);
    this.nextChord = ctx.currentTime + 0.5;
    this.chord = 0;
    this.timer = setInterval(() => this.schedule(), 250);
  }
  schedule() {
    const ctx = this.ctx;
    // Fmaj7 - Em7 - Dm9 - Cmaj7 (as note numbers), each one 4 seconds
    const CHORDS = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 64], [48, 55, 59, 64]];
    const PLUCK = [72, 74, 76, 79, 81, 84];
    while (this.nextChord < ctx.currentTime + 1) {
      const t = this.nextChord;
      const notes = CHORDS[this.chord % CHORDS.length];
      for (const n of notes) this.pad(n, t, 4.4, 0.035);
      this.pad(notes[0] - 12, t, 4.4, 0.05); // bass
      // a few sparkly notes on top
      for (let k = 0; k < 4; k++) if (Math.random() < 0.55) this.pluck(PLUCK[Math.floor(Math.random() * PLUCK.length)], t + k + Math.random() * 0.3);
      this.chord++;
      this.nextChord += 4;
    }
  }
  freq(note) {
    return 440 * Math.pow(2, (note - 69) / 12);
  }
  pad(note, t, len, vol) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = this.freq(note);
    o.detune.value = (Math.random() - 0.5) * 8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 1.4);
    g.gain.linearRampToValueAtTime(vol * 0.8, t + len - 1.2);
    g.gain.linearRampToValueAtTime(0, t + len);
    o.connect(g).connect(this.music);
    o.start(t);
    o.stop(t + len + 0.1);
  }
  pluck(note, t) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = this.freq(note);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    o.connect(g).connect(this.music);
    o.start(t);
    o.stop(t + 1.7);
  }
  // every frame: throttle 0..1, speed in knots
  update(throttle, speed) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.hum.frequency.setTargetAtTime(45 + throttle * 55, t, 0.2);
    this.humFilter.frequency.setTargetAtTime(220 + throttle * 500, t, 0.2);
    this.jetFilter.frequency.setTargetAtTime(400 + throttle * 1400, t, 0.2);
    this.jetGain.gain.setTargetAtTime(0.03 + throttle * 0.09, t, 0.2);
    this.windFilter.frequency.setTargetAtTime(300 + speed * 2, t, 0.3);
    this.windGain.gain.setTargetAtTime(Math.min(0.12, speed / 6000), t, 0.3);
  }
  boom() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const len = 1.6;
    const buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.5);
    const s = ctx.createBufferSource();
    s.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1200, t);
    f.frequency.exponentialRampToValueAtTime(120, t + len);
    const g = ctx.createGain();
    g.gain.value = 0.9;
    s.connect(f).connect(g).connect(this.master);
    s.start();
  }
  setMuted(on) {
    this.muted = on;
    localStorage.setItem('jetvibe_muted', on ? '1' : '0');
    if (this.master) this.master.gain.setTargetAtTime(on ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }
  pause(on) {
    if (!this.ctx) return;
    if (on) this.ctx.suspend();
    else this.ctx.resume();
  }
}
