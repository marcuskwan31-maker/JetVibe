// The radio: the tower talks to you when you start, come in and land, other pilots talk too, and in free
// flight somebody calls now and then with something you can do. Spoken by the browser's own voice, with
// the words on the screen (both can be turned off in the settings).
import { AIRPORTS } from './worlddata.js';
import { ends } from './missions.js';
import { save } from './save.js';
import { light, WEATHER } from './atmosphere.js';

const R = Math.random, pick = (l) => l[Math.floor(R() * l.length)];
const DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'niner'];
const spell = (s) => String(s).split('').map((c) => (c === 'L' ? 'left' : c === 'R' ? 'right' : DIGITS[+c])).join(' ');
const tower = (a) => a.name.replace(/ (International|City|Field|Air Base|Strip)$/, '') + ' Tower';
// what the tower says about the weather
const about = () => pick({ rain: ['The runway is wet.', 'A bit of rain, nothing to worry about.', 'Have a dry flight.'], storm: ['Thunderstorms all around. Take care.', 'Mind the gusts, and the lightning.', 'Rather you than me.'], fog: ['We can hardly see you from here.', 'Very low visibility. Trust your instruments.'] }[Object.keys(WEATHER).find((k) => WEATHER[k] === light.weather)] || (light.night ? ['Wind calm.', 'Have a good flight.', 'The stars are out.'] : ['Wind calm.', 'Have a good flight.', 'Nice day for it.']));
// what they call you
const sign = (spec) => ({ dc3: 'Dakota', ch47: 'Big Windy', f14: 'Tomcat', v22: 'Osprey', stearman: 'Stearman', beaver: 'Beaver', b52: 'Strato' }[spec.id] || { light: 'Skyhawk', glider: 'Glider', stunt: 'Extra', heli: 'Rescue', fighter: 'Viper', attack: 'Hog', bomber: 'Spirit', cargo: 'Hercules', fire: 'Scooper', warbird: spec.nick, bizjet: 'Gulfstream' }[spec.cls] || 'Halden') + ' ' + ((spec.id.charCodeAt(0) * 7 + spec.id.length * 3) % 90 + 10);
const CHAT = [
  ['Halden 41', 'Good morning, Halden 41 with you, flight level one two zero. Smooth ride up here.'],
  ['Cargo 88', 'Cargo 88, we have the volcano on our right. The passengers would love this. We only have cheese.'],
  ['Coast Guard', 'All stations, whales have been reported far out at sea. Please keep your distance.'],
  ['Skyhawk 12', 'Skyhawk 12, student pilot. Is it normal that the runway looks so small?'],
  ['Halden 73', 'Halden 73, did anybody else just see an Antonov go by? It had its own weather.'],
  ['Cargo 20', 'Cargo 20, request a direct route. The captain has a birthday cake waiting.'],
  ['Beluga One', 'Beluga One. Yes, we know we look like a whale. Everybody tells us.'],
  ['Rescue 7', 'Rescue 7, back at the hospital, everybody is fine. Coffee please.'],
];

export class Radio {
  constructor(sound) {
    this.sound = sound;
    this.box = document.getElementById('radio');
    this.reset();
  }
  reset() {
    this.queue = [];
    this.left = 0;
    this.start = this.near = this.clear = this.down = this.up = false;
    this.last = null;
    this.quiet = 6;
    this.chat = 55 + R() * 50;
    this.box.hidden = true;
  }
  // from: who's talking. text: on the screen; say: how it's spoken
  call(from, text, say = text) {
    this.queue.push({ from, text, say });
  }
  show(m) {
    if (!save.settings.radio) return;
    this.box.innerHTML = '<b></b> <span></span>';
    this.box.firstChild.textContent = m.from;
    this.box.lastChild.textContent = m.text;
    this.box.hidden = false;
    this.left = 2.2 + m.text.length * 0.055;
    this.sound.squelch();
    this.sound.say(m.say);
  }
  update(dt, g) {
    if ((this.left -= dt) <= 0 && !this.box.hidden) this.box.hidden = true;
    if (this.queue.length && this.left < -0.6) this.show(this.queue.shift());
    if (!save.settings.radio) return void (this.queue.length = 0);
    const f = g.flight, m = g.mission, spec = g.spec, me = sign(spec), talk = !m || m.type === 'contract' || m.type === 'landing';
    this.quiet = Math.max(0, this.quiet - dt);
    if (!talk || (f.dead && !g.spec.glider)) return;
    let a = null, ad = 1e9;
    for (const q of AIRPORTS) { const d = Math.hypot(q.x - f.pos.x, q.z - f.pos.z); if (d < ad) (ad = d), (a = q); }
    // on the runway: cleared for take-off
    if (f.onGround && f.speed < 5 && !this.start && ad < a.len * 0.7 && !this.up && !f.cat) {
      this.start = true;
      const e = ends(a).sort((p, q) => Math.cos(q.hdg - f.heading) - Math.cos(p.hdg - f.heading))[0], w = Math.hypot(f.wind.x, f.wind.z) > 2 ? 'Watch the wind from the side.' : about();
      if (spec.heli) this.call(tower(a), `${me}, you may go up whenever you like. ${w}`);
      else this.call(tower(a), `${me}, runway ${e.name}, cleared for take-off. ${w}`, `${me}, runway ${spell(e.name)}, cleared for take off. ${w}`);
    }
    if (!f.onGround && this.start && !this.up && f.height > 130) {
      this.up = true;
      this.down = false;
      this.call(tower(a), `${me}, ${pick(['radar contact. Safe flight.', 'we see you. Good day.', 'you are on your own now. Enjoy the view.'])}`);
    }
    // on the way down: cleared to land
    const e = g.landing.end;
    if (e && !e.a.ship && g.landing.final && !f.onGround && e !== this.clear) {
      const out = -((f.pos.x - e.x) * e.dx + (f.pos.z - e.z) * e.dz);
      if (out < 5200 && out > 700) (this.clear = e), this.call(tower(e.a), `${me}, runway ${e.name}, cleared to land.`, `${me}, runway ${spell(e.name)}, cleared to land.`);
    }
    if (f.onGround && !f.hover && f.speed > 20 && this.clear && !this.down && ad < a.len) {
      this.down = true;
      this.start = this.up = false;
      const s = m && m.grade ? m.grade.score : save.lastLanding || 70;
      this.call(tower(a), `${me}, ${s >= 90 ? pick(['that was beautiful. Welcome.', 'wow. Did you even touch the ground?']) : s >= 65 ? pick(['nice landing. Welcome.', 'welcome. Taxi when you are ready.']) : pick(['welcome. We felt that one up here.', 'you are down. Everybody all right?'])}`);
    }
    if (f.onGround && f.speed < 1) this.clear = false;
    // the others
    if (!f.onGround && !m && (this.chat -= dt) < 0) {
      this.chat = 80 + R() * 90;
      const c = pick(CHAT.filter((q) => q !== this.last));
      this.last = c;
      this.call(...c);
    }
  }
}
