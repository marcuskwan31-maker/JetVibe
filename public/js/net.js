// Flying together: players connect straight to each other's browsers (PeerJS / WebRTC). Everyone
// connects to the one who made the room; that browser passes the messages on. The room code is
// that player's PeerJS id, so joining = connecting to that id. Nothing is stored anywhere.
const PREFIX = 'jetvibe-v1-'; // keeps our ids apart from other apps on the shared PeerJS server
const VERSION = 1; // raise when the messages change
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const MAX_PLAYERS = 8;
const JOIN_MS = 14000, PING_MS = 2000, DROP_MS = 12000;
// Some networks (many schools) block direct connections; then a relay (TURN) server is needed.
// Put one here to support those: { urls: 'turn:...', username: '...', credential: '...' }
const RELAYS = [];
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }, ...RELAYS];
export const COLORS = ['#ffa53c', '#6fd0ff', '#9be27a', '#ff8fa8', '#c9a4ff', '#ffe071', '#7fe0c8', '#ff9d6e'];

const clean = (s) => String(s || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 14) || 'Pilot';
const num = (x, lo, hi) => (Number.isFinite(+x) ? Math.max(lo, Math.min(hi, +x)) : 0);
const short = (s, n = 16) => String(s || '').slice(0, n);

let libPromise = null;
function lib() {
  return (libPromise ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'vendor/peerjs.min.js';
    s.onload = () => res(window.Peer || window.peerjs.Peer);
    s.onerror = () => ((libPromise = null), rej(new Error("Couldn't load the multiplayer code")));
    document.head.append(s);
  }));
}
const reason = (e) => ({ 'peer-unavailable': 'No room with that code', network: "Can't reach the meeting server. Check your internet.", 'server-error': "Can't reach the meeting server. Try again in a minute.", 'socket-error': "Can't reach the meeting server. Check your internet.", 'browser-incompatible': "This browser can't do multiplayer" }[e && e.type] || (e && e.message) || "Couldn't connect");

export class Net {
  // on: { room(players), state(id, s), left(player), event(id, e), closed(why) }
  constructor(on) {
    this.on = on;
    this.reset();
    addEventListener('pagehide', () => this.leave());
  }
  reset() {
    clearInterval(this.timer);
    if (this.peer) try { this.peer.destroy(); } catch (e) {}
    this.peer = this.host = null;
    this.code = '';
    this.isHost = false;
    this.id = '';
    this.players = [];
    this.conns = new Map();
    this.seen = new Map();
  }
  get active() {
    return !!this.code;
  }
  async create(me, tries = 0) {
    this.reset();
    const Peer = await lib();
    const code = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
    const p = (this.peer = new Peer(PREFIX + code, { debug: 0, config: { iceServers: ICE } }));
    return new Promise((res, rej) => {
      let done = false;
      const fail = (e) => done || ((done = true), clearTimeout(t), this.reset(), rej(new Error(reason(e))));
      const t = setTimeout(() => fail({ type: 'network' }), JOIN_MS);
      p.on('open', (id) => {
        if (done || this.peer !== p) return;
        done = true;
        clearTimeout(t);
        Object.assign(this, { isHost: true, id, code });
        this.players = [{ ...this.card(me), id, color: 0 }];
        this.timer = setInterval(() => this.tick(), PING_MS);
        this.on.room(this.players);
        res(code);
      });
      p.on('connection', (c) => this.accept(c));
      p.on('disconnected', () => setTimeout(() => this.peer === p && !p.destroyed && p.disconnected && p.reconnect(), 3000));
      p.on('error', (e) => {
        if (done) return;
        if (e.type === 'unavailable-id' && tries < 5) return (done = true), clearTimeout(t), res(this.create(me, tries + 1));
        fail(e);
      });
    });
  }
  card(m) {
    return { name: clean(m.name), plane: short(m.plane), paint: short(m.paint) };
  }
  accept(c) {
    c.on('open', () => {
      if (!this.isHost) return c.close();
      const m = c.metadata || {}, no = (why) => (c.send({ t: 'no', why }), setTimeout(() => c.close(), 600));
      if (m.v !== VERSION) return no('Different game version: both of you, refresh the page');
      if (this.players.length >= MAX_PLAYERS) return no('That room is full');
      const card = this.card(m), base = card.name;
      for (let n = 2; this.players.some((p) => p.name === card.name); n++) card.name = `${base.slice(0, 11)} ${n}`;
      let color = 1;
      while (this.players.some((p) => p.color === color)) color++;
      this.players.push({ ...card, id: c.peer, color });
      this.conns.set(c.peer, c);
      this.seen.set(c.peer, Date.now());
      c.send({ t: 'hi', id: c.peer, players: this.players });
      this.room();
      this.on.event(c.peer, { k: 'join' });
    });
    c.on('data', (m) => this.fromPlayer(c.peer, m));
    c.on('close', () => this.drop(c.peer));
    c.on('error', () => this.drop(c.peer));
  }
  drop(id) {
    const p = this.players.find((q) => q.id === id);
    if (!p) return;
    this.players = this.players.filter((q) => q !== p);
    const c = this.conns.get(id);
    this.conns.delete(id);
    this.seen.delete(id);
    try { c && c.close(); } catch (e) {}
    this.on.left(p);
    this.room();
  }
  room() {
    this.all({ t: 'room', players: this.players });
    this.on.room(this.players);
  }
  all(m, except) {
    for (const [id, c] of this.conns) if (id !== except && c.open) c.send(m);
  }
  tick() {
    const now = Date.now();
    if (this.isHost) {
      for (const [id, t] of this.seen) if (now - t > DROP_MS) this.drop(id);
      this.all({ t: 'ping' });
    } else if (this.host) {
      if (now - this.hostSeen > DROP_MS) return this.close('Lost the connection to the room');
      if (this.host.open) this.host.send({ t: 'ping' });
    }
  }
  // (a message from another browser: check everything)
  state(s) {
    return { x: num(s.x, -9e4, 9e4), y: num(s.y, -100, 4e4), z: num(s.z, -9e4, 9e4), q: [0, 1, 2, 3].map((i) => num(s.q && s.q[i], -1, 1)), v: num(s.v, 0, 4000), th: num(s.th, 0, 1), g: num(s.g, 0, 1), f: num(s.f, 0, 1), c: s.c ? 1 : 0, m: num(s.m, 0, 99) | 0, r: num(s.r, -1, 1), p: num(s.p, -1, 1), T: num(s.T, 0, 1e13) };
  }
  event(e) {
    return { k: short(e && e.k, 12), a: short(e && e.a, 60), n: num(e && e.n, -1e9, 1e9) };
  }
  fromPlayer(id, m) {
    if (!m || typeof m !== 'object' || !this.isHost || !this.players.some((p) => p.id === id)) return;
    this.seen.set(id, Date.now());
    if (m.t === 's') {
      const s = this.state(m.s || {});
      this.all({ t: 's', id, s }, id);
      this.on.state(id, s);
    } else if (m.t === 'e') {
      const e = this.event(m.e);
      this.all({ t: 'e', id, e }, id);
      this.on.event(id, e);
    } else if (m.t === 'card') {
      const p = this.players.find((q) => q.id === id);
      p.plane = short(m.plane);
      p.paint = short(m.paint);
      this.room();
    } else if (m.t === 'bye') this.drop(id);
  }
  async join(code, me) {
    this.reset();
    const Peer = await lib(), p = (this.peer = new Peer({ debug: 0, config: { iceServers: ICE } }));
    code = short(code, 8).toUpperCase().replace(/[^A-Z]/g, '');
    return new Promise((res, rej) => {
      let done = false;
      const fail = (e) => done || ((done = true), clearTimeout(t), this.reset(), rej(new Error(typeof e === 'string' ? e : reason(e))));
      const t = setTimeout(() => fail("Couldn't connect. The other player may have left, or one of your networks blocks direct connections."), JOIN_MS);
      p.on('open', () => {
        const c = (this.host = p.connect(PREFIX + code, { reliable: true, serialization: 'json', metadata: { v: VERSION, ...this.card(me) } }));
        c.on('data', (m) => {
          if (!m || typeof m !== 'object') return;
          this.hostSeen = Date.now();
          if (m.t === 'hi') {
            done = true;
            clearTimeout(t);
            this.id = short(m.id, 80);
            this.code = code;
            this.timer = setInterval(() => this.tick(), PING_MS);
            this.setPlayers(m.players);
            return res(code);
          }
          if (m.t === 'no') return fail(short(m.why, 80));
          if (!done) return;
          if (m.t === 's') this.on.state(short(m.id, 80), this.state(m.s || {}));
          else if (m.t === 'e') this.on.event(short(m.id, 80), this.event(m.e));
          else if (m.t === 'room') this.setPlayers(m.players);
          else if (m.t === 'end') this.close('The host closed the room');
        });
        c.on('close', () => (done ? this.host === c && this.close('The host left the room') : fail("Couldn't connect to that room")));
        c.on('error', (e) => fail(e));
      });
      p.on('error', (e) => fail(e));
    });
  }
  setPlayers(list) {
    const old = this.players;
    this.players = (Array.isArray(list) ? list : []).slice(0, MAX_PLAYERS).map((p) => ({ ...this.card(p), id: short(p.id, 80), color: num(p.color, 0, 99) | 0 }));
    for (const p of old) if (!this.players.some((q) => q.id === p.id)) this.on.left(p);
    this.on.room(this.players);
    if (old.length) for (const p of this.players) if (!old.some((q) => q.id === p.id)) this.on.event(p.id, { k: 'join' });
  }
  close(why) {
    const was = this.active;
    this.reset();
    if (was) this.on.closed(why);
  }
  sendState(s) {
    if (!this.active) return;
    if (this.isHost) this.all({ t: 's', id: this.id, s });
    else if (this.host && this.host.open) this.host.send({ t: 's', s });
  }
  sendEvent(e) {
    if (!this.active) return;
    if (this.isHost) this.all({ t: 'e', id: this.id, e });
    else if (this.host && this.host.open) this.host.send({ t: 'e', e });
  }
  setCard(me) {
    if (!this.active) return;
    if (this.isHost) {
      Object.assign(this.players.find((p) => p.id === this.id), { plane: me.plane, paint: me.paint });
      this.room();
    } else if (this.host && this.host.open) this.host.send({ t: 'card', plane: me.plane, paint: me.paint });
  }
  leave() {
    if (!this.active) return this.reset();
    if (this.isHost) this.all({ t: 'end' });
    else if (this.host && this.host.open) this.host.send({ t: 'bye' });
    const p = this.peer;
    this.peer = null;
    this.reset();
    setTimeout(() => { try { p.destroy(); } catch (e) {} }, 200);
  }
}
