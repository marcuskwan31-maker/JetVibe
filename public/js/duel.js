// Racing friends: everybody in the room flies the same ring race at the same time. The one who made
// the room picks the race and says go; every game keeps its own clock and tells the others which gate
// it's at. Messages: race, in, no, ready, go, gate, done, out.
import { RACES, Race, fmtTime } from './missions.js';
import { byId } from './fleet.js';
import { save, store } from './save.js';
import { TIMES } from './atmosphere.js';

const now = () => performance.now(), esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const COUNT = 3, WAIT = 25; // (seconds to count down; the longest wait for somebody who's still loading)
export const nth = (n) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');

export class DuelRace extends Race {
  constructor(def, spec, top, duel) {
    super(def, spec, top);
    this.duel = duel;
  }
  // (the clock runs on when you pause, or the race wouldn't be fair)
  clock(dt) {
    if (this.running && !this.over) this.t = Math.max(this.t, (now() - this.duel.t0) / 1000 + this.missed * 4 - dt);
  }
  update(dt, g) {
    if (!this.running) return;
    this.clock(dt);
    super.update(dt, g);
  }
  pass(g, hit) {
    super.pass(g, hit);
    if (!this.over) this.duel.gate(this.i, this.t);
  }
  lines() {
    const L = this.duel.order(), k = L.findIndex((p) => p.me), gap = this.duel.gap();
    return [...(this.running ? [['Place', L.length > 1 ? `${nth(k + 1)} of ${L.length}` : '1st', k ? '' : 'ahead']] : []), ['Time', fmtTime(this.t, 1)], ['Gate', `${this.i} / ${this.gates.length}`], ...(gap ? [[gap.name, `${Math.abs(gap.s).toFixed(1)} s ${gap.s > 0 ? 'ahead' : 'behind'}`, gap.s > 0 ? 'warn' : 'ahead']] : []), ...(this.missed ? [['Missed', `${this.missed} (+${this.missed * 4} s)`, 'warn']] : [])];
  }
  complete(g) {
    this.duel.finish(this, g);
  }
}

export class Duel {
  // show: { count(text), crew() }
  constructor(g, show) {
    this.g = g;
    this.show = show;
    this.last = { id: RACES[0].id, same: false }; // (what the host picked last)
    this.reset();
  }
  reset() {
    this.settled = false;
    this.stage = ''; // '', load (waiting for the others), count, fly
    this.def = null;
    this.list = new Map();
    this.count = 9;
  }
  get on() {
    return !!this.stage;
  }
  // your plane waits in the air until the start
  get held() {
    return this.stage === 'load' || this.stage === 'count';
  }
  get me() {
    return this.list.get(this.mine);
  }
  get host() {
    return this.g.net.isHost;
  }

  // ---------- the start ----------
  start(id, same) {
    const n = this.g.net;
    if (!n.isHost || n.players.length < 2) return;
    this.last = { id, same };
    const e = { k: 'race', a: [id, same ? save.plane : '', save.settings.time].join('|') };
    n.sendEvent(e);
    this.open(n.id, e);
  }
  again() {
    this.start(this.last.id, this.last.same);
  }
  async open(from, e) {
    const g = this.g, n = g.net, [id, plane, time] = e.a.split('|'), def = RACES.find((r) => r.id === id);
    if (!def || !n.players.length || from !== n.players[0].id) return; // (only the host starts races)
    const who = n.players[0].name, m = g.mission;
    if (!this.host && ((m && !m.over && !m.duel) || ['replay', 'photo', 'loading'].includes(g.state))) {
      n.sendEvent({ k: 'no' });
      return g.toast(`${who} starts a race`, 'You are busy, so they fly without you this time');
    }
    this.reset();
    this.def = def;
    this.stage = 'load';
    this.opened = now();
    this.mine = n.id;
    this.list = new Map(n.players.map((p) => [p.id, { id: p.id, name: p.name, color: p.color, me: p.id === n.id, in: p.id === n.id, ready: false, i: 0, t: 0, at: {}, done: false, out: false }]));
    n.sendEvent({ k: 'in' });
    const slot = n.players.findIndex((p) => p.id === n.id);
    const ok = await g.startRace(def, byId[plane] && !byId[plane].glider ? plane : byId[save.plane].glider ? 'f16' : save.plane, TIMES[time] ? time : 'day', { duel: this, slot, of: n.players.length });
    if (!ok || !this.me) return;
    this.me.ready = true;
    this.readyAt = now();
    n.sendEvent({ k: 'ready' });
    if (this.stage === 'load') g.hint('Waiting for the others', 30);
  }
  go() {
    if (this.stage !== 'load') return;
    this.stage = 'count';
    this.t0 = now() + COUNT * 1000;
    this.count = COUNT + 1;
    this.g.hint('', 0);
  }
  // every frame, also while you're paused
  update() {
    if (!this.on) return;
    const g = this.g, t = now();
    if (this.stage === 'load') {
      const wait = [...this.list.values()].some((p) => p.in && !p.ready && !p.out), secs = (t - this.opened) / 1000;
      if (!this.me || !this.me.ready) return;
      if (!g.net.active || (t - this.readyAt) / 1000 > WAIT + 15) return this.go(); // (the host is gone)
      if (this.host && secs > 2 && (!wait || (t - this.readyAt) / 1000 > WAIT)) {
        g.net.sendEvent({ k: 'go' });
        this.go();
      }
    }
    if (this.stage === 'count') {
      if (!this.me || !this.me.ready) return;
      const left = Math.ceil((this.t0 - t) / 1000);
      if (left < this.count) {
        this.count = left;
        this.show.count(left > 0 ? left : 'Go');
        g.sound.beep(left > 0 ? 330 : 660, 0, left > 0 ? 0.16 : 0.5, 0.24, 'triangle');
        if (left <= 0) {
          this.stage = 'fly';
          if (g.mission && g.mission.duel) g.mission.running = true;
        }
      }
    }
    if (!(this.tick > t)) (this.tick = t + 400), this.show.crew();
  }

  // ---------- on the way ----------
  gate(i, t) {
    const p = this.me;
    if (!p) return;
    (p.i = i), (p.at[i] = t);
    this.g.net.sendEvent({ k: 'gate', n: i, a: t.toFixed(2) });
  }
  event(id, e) {
    if (e.k === 'race') return this.open(id, e);
    const p = this.list.get(id), g = this.g;
    if (!p || p.me) return;
    if (e.k === 'in') p.in = true;
    if (e.k === 'no') (p.out = true), (p.why = 'Not racing'), this.host && g.toast(`${p.name} is busy`, 'They sit this one out');
    if (e.k === 'ready') p.in = p.ready = true;
    if (e.k === 'go' && id === g.net.players[0]?.id) this.go();
    if (e.k === 'gate' && !p.done) (p.i = e.n | 0), (p.at[p.i] = +e.a || 0);
    if (e.k === 'done' && !p.done) {
      (p.done = true), (p.t = Math.max(1, e.n / 1000));
      const m = g.mission;
      if (g.state === 'flying' && (!m || m.duel)) g.toast(`${p.name} is in`, `${nth(this.order().indexOf(p) + 1)} place, ${fmtTime(p.t, 1)}`);
    }
    if (e.k === 'out' && !p.done) p.out = true;
    this.changed();
  }
  // somebody left the room
  gone(id) {
    const p = this.list.get(id);
    if (p && !p.done) (p.out = true), this.changed();
  }
  changed() {
    if (this.on) this.settle(), this.show.crew(), this.board();
  }
  // first to last: who's in (by time), who's still flying (by gate, then by how close the next one is), who gave up
  order() {
    const g = this.g, m = g.mission, far = (p) => {
      const q = this.gates && this.gates[Math.min(p.i, this.gates.length - 1)], at = p.me ? g.flight.pos : g.others().map.get(p.id)?.pos;
      return q && at ? Math.hypot(at.x - q.x, at.z - q.z) : 1e9;
    };
    if (m && m.duel) this.gates = m.gates;
    return [...this.list.values()].filter((p) => p.in || p.me).map((p) => ({ p, k: p.done ? 0 : p.out ? 2 : 1, d: far(p) })).sort((a, b) => a.k - b.k || (a.k === 0 ? a.p.t - b.p.t : b.p.i - a.p.i || a.d - b.d)).map((x) => x.p);
  }
  // seconds to the one in front of you, or to the one behind you when you lead (at the last gate you both passed)
  gap() {
    const L = this.order(), k = L.findIndex((p) => p.me), p = L[k ? k - 1 : 1], me = L[k];
    if (!me || !p || p.out) return null;
    const i = Math.min(p.i, me.i), t = this.g.mission && this.g.mission.t, first = k ? p : me;
    // (whoever is a gate further leads by at least the time since that gate)
    const lead = t && first.at[i + 1] ? t - first.at[i + 1] : 0, was = p.at[i] && me.at[i] ? (k ? 1 : -1) * (me.at[i] - p.at[i]) : 0, s = Math.max(0, lead, was);
    return i || lead ? { name: p.name, s: k ? s : -s } : null;
  }
  info(p) {
    return p.done ? fmtTime(p.t, 1) : p.out ? p.why || 'Gave up' : this.stage === 'fly' ? `Gate ${p.i} / ${this.gates ? this.gates.length : '?'}` : p.ready ? 'Ready' : 'Loading';
  }

  // ---------- over the line ----------
  finish(race, g) {
    const p = this.me;
    if (!p) return;
    (p.done = true), (p.t = Math.round(race.t * 1000) / 1000);
    g.net.sendEvent({ k: 'done', n: Math.round(race.t * 1000) });
    const L = this.order(), k = L.indexOf(p), rivals = L.length > 1, pay = rivals ? Math.round((this.def.pay * ([0.3, 0.2, 0.12][k] || 0.08)) / 50) * 50 : 0;
    save.flights++;
    store();
    this.settle();
    g.finish({ ok: !k, duel: true, title: this.title(), sub: `${this.def.name} in the ${g.spec.name}`, rows: rivals ? [['Prize money', pay]] : [], total: pay, again: true });
  }
  // everybody is in: only now it's sure who won (a missed gate costs time)
  settle() {
    const L = this.order();
    if (this.settled || L.length < 2 || !L[0].me || !L.every((p) => p.done || p.out)) return;
    this.settled = true;
    save.duels = (save.duels || 0) + 1;
    store();
  }
  title() {
    const L = this.order(), k = L.findIndex((p) => p.me);
    return k ? `${nth(k + 1)} place` : 'You won';
  }
  rows() {
    return this.order().map((p, i) => `<div class="${p.me ? 'me' : ''}"><em>${p.out ? '' : i + 1}</em><span>${esc(p.name)}</span><b>${this.info(p)}</b></div>`).join('');
  }
  // (the list on the results screen stays up to date while the others come in)
  board() {
    const el = document.getElementById('duel-board');
    if (!el) return;
    el.innerHTML = this.rows();
    document.getElementById('duel-title').textContent = this.title();
  }
  // you went on to something else
  leave() {
    if (!this.on) return;
    if (this.me && !this.me.done) this.g.net.sendEvent({ k: 'out' });
    this.reset();
    this.show.count('');
    this.show.crew();
  }
}
