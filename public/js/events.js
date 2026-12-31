// Free flight: now and then somebody on the radio asks you for a small thing. Do it (or don't), and fly on.
import { AIRPORTS, TOWNS, BRIDGE, LAUNCH } from './worlddata.js';
import { surfaceAt } from './ground.js';
import { PODS } from './life.js';
import { save, earn, store } from './save.js';
import { money } from './fleet.js';

const R = Math.random, near = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);

// each: when it can happen (returns its state or null), what it says, where to go, and whether it's done.
// tick(dt, g, s) returns true when you've done it, and may set s.part (0 to 1)
const KINDS = [
  {
    // a passing airliner wants to see you up close
    make(g) {
      const f = g.flight, t = g.parts.traffic();
      if (g.spec.fast < 380 || !t) return null; // (the others would never catch up)
      const l = t.list.filter((q) => !q.small && q.d < 13000 && q.m.group.position.y < 4200).sort((a, b) => a.d - b.d)[0];
      return l ? { t: l, name: 'Wave to them', who: 'Halden 73', text: 'Hello down there! My passengers have their cameras ready. Would you come and fly beside us for a moment? We will slow down for you.', pay: 3500, label: l.m.kit.spec.nick, secs: 170 } : null;
    },
    goal: (s) => ({ x: s.t.m.group.position.x, y: s.t.m.group.position.y, z: s.t.m.group.position.z }),
    tick(dt, g, s) {
      const d = s.t.m.group.position.distanceTo(g.flight.pos);
      s.t.slow = 3;
      s.part = (s.hold = d < 260 ? (s.hold || 0) + dt : Math.max(0, (s.hold || 0) - dt)) / 5;
      return s.hold > 5;
    },
    end: 'Everybody waved',
  },
  {
    // the people in the tower want to see something
    make(g) {
      const f = g.flight, a = AIRPORTS.filter((q) => near(q, f.pos) < 14000 && near(q, f.pos) > 2500).sort((p, q) => near(p, f.pos) - near(q, f.pos))[0];
      return a && !g.spec.heli ? { a, name: 'Low pass', who: a.name + ' Tower', text: `It is very quiet here today. A low pass over our runway would wake everybody up. Below 200 feet, please.`, pay: 2500, label: a.id, secs: 190 } : null;
    },
    goal: (s) => ({ x: s.a.x, y: s.a.elev + 40, z: s.a.z }),
    tick(dt, g, s) {
      const f = g.flight;
      s.hold = near(s.a, f.pos) < s.a.len * 0.5 && f.pos.y - s.a.elev < 62 && !f.onGround ? (s.hold || 0) + dt : 0;
      return s.hold > 1.2;
    },
    end: 'The whole tower is clapping',
  },
  {
    // a village fair
    make(g) {
      const f = g.flight, t = TOWNS.filter((q) => near(q, f.pos) < 15000 && near(q, f.pos) > 2500)[Math.floor(R() * 3)];
      return t ? { a: t, name: 'Village fair', who: 'Mayor of ' + t.name, text: `We are having our summer fair. The children would love some coloured smoke in the sky over ${t.name}!`, pay: 2800, label: t.name, secs: 200 } : null;
    },
    goal: (s) => ({ x: s.a.x, y: surfaceAt(s.a.x, s.a.z) + 200, z: s.a.z }),
    tick(dt, g, s) {
      const ok = near(s.a, g.flight.pos) < s.a.r + 900 && g.flight.height < 900;
      if (ok && !g.smoke && !s.told) (s.told = true), g.hint(matchMedia('(pointer: coarse)').matches ? 'Tap the smoke button' : 'Press N for smoke', 4);
      s.part = (s.hold = (s.hold || 0) + (ok && g.smoke ? dt : 0)) / 7;
      return s.hold > 7;
    },
    end: 'They cheer down there',
  },
  {
    // whales nobody has found yet
    make(g) {
      const left = PODS.filter((p) => !(save.pods || []).includes(p.id) && near(p, g.flight.pos) < 26000);
      const p = left[Math.floor(R() * left.length)];
      return p ? { a: { x: p.x + (R() - 0.5) * 1500, z: p.z + (R() - 0.5) * 1500 }, id: p.id, name: 'Whales?', who: 'Coast Guard', text: 'A ferry has seen a big splash out at sea. Could you have a look? Fly low, and be nice to them.', pay: 1500, label: 'Big splash', secs: 260 } : null;
    },
    goal: (s) => ({ x: s.a.x, y: 60, z: s.a.z }),
    tick: (dt, g, s) => (save.pods || []).includes(s.id),
    end: 'The Coast Guard says thank you',
  },
  {
    // under the bridge
    make(g) {
      return near(BRIDGE, g.flight.pos) < 14000 && near(BRIDGE, g.flight.pos) > 2500 && !g.spec.heli ? { was: (save.tricks || {})['Under the bridge'] || 0, name: 'Bridge inspection', who: 'Bridge engineer', text: 'I have painted the underside of Raven Bridge, and nobody ever looks at it. Would you? Just once?', pay: 3000, label: 'Raven Bridge', secs: 200 } : null;
    },
    goal: () => ({ x: BRIDGE.x, y: 40, z: BRIDGE.z }),
    tick: (dt, g, s) => ((save.tricks || {})['Under the bridge'] || 0) > s.was,
    end: 'It is a lovely red, isn\'t it?',
  },
  {
    // a rocket launch
    make(g) {
      const d = near(LAUNCH, g.flight.pos), r = g.rocket;
      if (d > 17000 || d < 3500 || g.spec.heli || (g.net && g.net.active)) return null;
      const secs = Math.max(45, d / Math.max(60, g.flight.vel.length()) + 30);
      if (r.t > -30 && r.t < 200) return null; // (it's flying, or nearly)
      r.t = -secs;
      return { name: 'Rocket launch', who: 'Launch control', text: 'We are about to launch from Red Mesa, and the television plane has a flat tyre. Could you be close by when it goes up?', pay: 3800, label: 'Launch site', secs: secs + 10 };
    },
    goal: () => ({ x: LAUNCH.x, y: LAUNCH.y + 320, z: LAUNCH.z }),
    tick(dt, g, s) {
      s.secs = 10 - g.rocket.t;
      return g.rocket.t > 1.5 && near(LAUNCH, g.flight.pos) < 3200;
    },
    end: 'Millions of people saw that',
  },
];

export class Events {
  constructor() {
    this.reset();
  }
  reset() {
    this.now = null;
    this.wait = 50 + R() * 40;
    this.last = null;
  }
  goal() {
    const s = this.now;
    return s ? { ...s.kind.goal(s), label: s.label } : null;
  }
  lines() {
    const s = this.now;
    return [[s.part > 0 ? 'Nearly' : 'Time', s.part > 0 ? `${Math.min(100, Math.round(s.part * 100))}%` : `${Math.max(0, Math.ceil(s.secs))} s`, s.part > 0 ? 'ahead' : ''], ['Pays', money(s.pay)]];
  }
  // busy: you're already on the way to something
  update(dt, g, busy) {
    const s = this.now;
    if (s) {
      if (busy) return void (this.now = null);
      if (s.kind.tick(dt, g, s)) {
        earn(s.pay);
        save.favours = (save.favours || 0) + 1;
        store();
        g.sound.chime(5);
        g.toast(s.name, `${s.kind.end}   +${money(s.pay)}`, 'pay');
        this.now = null;
        this.wait = 100 + R() * 70;
      } else if ((s.secs -= dt) < 0) (this.now = null), (this.wait = 80 + R() * 60);
      return;
    }
    if (busy || g.spec.glider || g.flight.onGround || g.flight.height < 150 || g.landing.final || (this.wait -= dt) > 0) return;
    this.wait = 12;
    for (const kind of KINDS.filter((k) => k !== this.last).sort(() => R() - 0.5)) {
      const q = kind.make(g);
      if (!q) continue;
      this.last = kind;
      this.now = { ...q, kind };
      g.radio.call(q.who, q.text);
      if (!save.settings.radio) g.toast(q.who, q.text, 'find');
      return;
    }
  }
}
