// Everything you click: the home screen, contracts, challenges, hangar, rooms, settings, pause
// and results. The game itself is in main.js (game.*).
import { FLEET, byId, CLASSES, paintsFor, money } from './fleet.js';
import { AIRPORTS, PLACES, LANDMARKS, PADS, DOCKS } from './worlddata.js';
import { TIMES, WEATHER } from './atmosphere.js';
import { save, store, spend, earn, rank, onMoney, resetSave } from './save.js';
import { contracts, KINDS, RACES, LANDINGS, STRIKES, FIRES, DROPS, SHOWS, airport, canUse, buildRace, raceTimes, fmtTime } from './missions.js';
import { BigMap } from './map.js';
import { RANGES, ARMS } from './weapons.js';
import { SITES } from './fires.js';
import { zone } from './drops.js';
import { BADGES, hasBadge, badgeCount, medals, MEDALS_ALL, places, airports, daily, daysInRow, doneToday, prizeNow, balloons } from './logbook.js';
import { SPECIALS, SPECIAL_KINDS } from './specials.js';
import { CHAPTERS, PARTS, chapter, gift, kindOf, place } from './career.js';
import { PODS } from './life.js';
import { SMOKES } from './smoke.js';
import { BALLOONS } from './balloons.js';
import { COLORS } from './net.js';
import { canInstall, installName, installHelp, install, onInstall } from './install.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const BACK = '<button class="back" data-go="home" aria-label="Back"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>';
const MEDALS = ['gold', 'silver', 'bronze'];
const medal = (k) => `<i class="medal ${MEDALS[k] || 'none'}"></i>`;

const sky = (w) => (w && w !== 'clear' ? `<span class="warn">${WEATHER[w].long || WEATHER[w].name}</span>` : '');

export class UI {
  constructor(game) {
    this.game = game;
    this.el = $('menu');
    this.screen = '';
    this.pick = 0;
    this.tab = 'races';
    this.sel = { from: save.home, time: save.settings.time, weather: WEATHER[save.settings.weather] ? save.settings.weather : 'clear', start: 'runway' };
    this.el.addEventListener('click', (e) => this.click(e));
    this.el.addEventListener('input', (e) => this.input(e));
    this.el.addEventListener('dblclick', (e) => e.target.closest('.row') && this.el.querySelector('[data-do=go]')?.click());
    onMoney(() => this.cash(true));
    onInstall(() => {
      const b = this.el.querySelector('.home [data-do=install]');
      if (b) b.hidden = !canInstall();
    });
    this.cash();
  }
  cash(flash) {
    const c = $('cash');
    c.textContent = money(save.money);
    if (flash) c.classList.remove('up'), void c.offsetWidth, c.classList.add('up');
    this.el.querySelectorAll('[data-cash]').forEach((x) => (x.textContent = money(save.money)));
  }
  hide() {
    this.screen = '';
    this.el.hidden = true;
    this.el.innerHTML = '';
  }
  show(screen, arg) {
    this.screen = screen;
    this.el.hidden = false;
    this.el.className = 'menu ' + (screen === 'hangar' ? 'hang-screen' : '');
    this.el.innerHTML = this[screen](arg);
    this.after?.();
    this.after = null;
    this.game.screen(screen);
  }
  sheet(title, body, foot = '', side = '', back = 'home') {
    return `<section class="sheet"><header>${BACK.replace('home', back)}<h2>${title}</h2><span class="cash" data-cash>${money(save.money)}</span></header><div class="body">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}</section>${side}`;
  }
  // keep the list where it was after redrawing it
  redraw(arg) {
    const b = this.el.querySelector('.body'), top = b ? b.scrollTop : 0;
    this.show(this.screen, arg);
    const n = this.el.querySelector('.body');
    if (n) n.scrollTop = top;
  }

  // ---------- home ----------
  home() {
    const p = byId[save.plane], r = rank(), net = this.game.net;
    return `<div class="home"><h1 class="wordmark">JETVIBE</h1>
      <nav>
        <button class="fly" data-go="free">Fly</button>
        <button data-go="career">Career <span>${chapter() < CHAPTERS.length ? (chapter() ? `Chapter ${chapter() + 1}: ${esc(CHAPTERS[chapter()].name)}` : 'Start here') : 'Complete'}</span></button>
        <button data-go="contracts">Contracts <span>${esc(airport(save.home).name)}</span></button>
        <button data-go="challenges">Challenges <span>${medals()} of ${MEDALS_ALL} medals</span></button>
        <button data-go="today">Daily challenge <span>${doneToday() ? 'Done. A new one tomorrow' : esc(daily().title)}</span></button>
        <button data-go="hangar">Hangar <span>${save.owned.length} of ${FLEET.length} planes</span></button>
        <button data-go="logbook">Logbook <span>${badgeCount()} of ${BADGES.length} badges</span></button>
        <button data-go="room">Fly together ${net.active ? `<span>Room ${esc(net.code)}, ${net.players.length} pilots</span>` : ''}</button>
        <button data-go="settings">Settings</button>
        <button data-do="install" ${canInstall() ? '' : 'hidden'}>${installName} <span>Play without internet</span></button>
      </nav>
      <div class="plate"><div><h2>${esc(p.name)}</h2><p>${CLASSES[p.cls].name}, parked ${airport(save.home).ship ? 'on' : 'at'} ${esc(airport(save.home).name)}</p></div>
      <div class="keys"><kbd>W</kbd> <kbd>S</kbd> nose &nbsp; <kbd>A</kbd> <kbd>D</kbd> roll &nbsp; <kbd>Q</kbd> <kbd>E</kbd> rudder<br><kbd>Shift</kbd> <kbd>Ctrl</kbd> throttle &nbsp; <kbd>C</kbd> camera &nbsp; <kbd>F</kbd> land &nbsp; <kbd>V</kbd> free the mouse &nbsp; <kbd>Tab</kbd> map</div></div>
      <div class="wallet"><b data-cash>${money(save.money)}</b><div>${r.name}</div><div class="bar"><i style="width:${Math.round(r.part * 100)}%"></i></div>${r.next ? `<div style="opacity:.75">${money(r.need)} to ${r.next}</div>` : ''}</div></div>`;
  }

  // ---------- free flight ----------
  free() {
    const s = this.sel, spec = byId[save.plane];
    if (this.homeWas !== save.home) s.from = this.homeWas = save.home; // (you've landed somewhere else)
    if (!canUse(spec, airport(s.from))) s.from = 'HLD';
    const rows = PLACES.map((a) => {
      const ok = canUse(spec, a);
      return `<button class="row ${s.from === a.id ? 'sel' : ''} ${ok ? '' : 'locked'}" data-from="${a.id}" ${ok ? '' : 'disabled'}><div class="t"><span>${a.name}</span></div><div class="m"><span>${a.ship ? 'Aircraft carrier' : `Runway ${a.len.toLocaleString('en-US')} m`}</span>${ok ? '' : `<span class="warn">${a.ship ? `The ${esc(spec.nick)} has no hook` : `Too short for the ${esc(spec.nick)}`}</span>`}</div></button>`;
    }).join('');
    this.after = () => this.map((x, z) => {
      const a = PLACES.filter((q) => canUse(spec, q)).sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))[0];
      if (Math.hypot(a.x - x, a.z - z) < 4000) (s.from = a.id), this.redraw();
    }, { home: save.home, sel: s.from, locked: (a) => !canUse(spec, a) });
    return this.sheet('Fly', `<span class="cap" style="margin-top:0">Time of day</span>${this.times(s.time)}
      <span class="cap">Weather</span><div class="seg" style="width:max-content">${Object.entries(WEATHER).map(([id, w]) => `<button data-weather="${id}" class="${s.weather === id ? 'on' : ''}">${w.name}</button>`).join('')}</div>
      <span class="cap">Start</span><div class="seg" style="width:max-content"><button data-start="runway" class="${s.start === 'runway' ? 'on' : ''}">On the runway</button><button data-start="air" class="${s.start === 'air' ? 'on' : ''}">In the air</button></div>
      <span class="cap">From</span>${rows}`, `<button class="btn main big" data-do="go">Fly the ${esc(spec.nick)}</button>`, '<div class="side"><canvas></canvas></div>');
  }
  times(now) {
    return `<div class="seg" style="width:max-content">${Object.entries(TIMES).map(([id, t]) => `<button data-time="${id}" class="${now === id ? 'on' : ''}">${t.name}</button>`).join('')}</div>`;
  }
  map(onPick, state) {
    const c = this.el.querySelector('.side canvas');
    if (!c || !c.clientWidth) return;
    this.bm = new BigMap(c, onPick);
    this.bm.draw(state);
  }

  // ---------- contracts ----------
  contracts() {
    const spec = byId[save.plane], home = airport(save.home), here = canUse(spec, home) && !spec.glider;
    const list = (this.offers = here ? contracts(save.home, spec) : []);
    this.pick = Math.min(this.pick, Math.max(0, list.length - 1));
    const body = `<p class="lead">Leaving from ${esc(home.name)} in the ${esc(spec.name)}. Land gently for a bonus.</p>` + (here ? list.map((o, i) => `<button class="row ${i === this.pick ? 'sel' : ''}" data-pick="${i}"><div class="t"><span>${esc(airport(o.to).name)}</span><em>${money(o.pay)}</em></div><div class="s">${KINDS[o.kind]}: ${esc(o.what)}</div><div class="m"><span>${o.km.toFixed(0)} km</span><span>${TIMES[o.time].name}</span>${sky(o.weather)}${o.via ? `<span class="warn">${o.kind === 'dock' ? 'Stop at' : o.need ? 'At' : 'Over'} ${esc(o.via.name)}</span>` : ''}${o.rule && !o.via ? `<span class="warn">${o.rule}</span>` : ''}</div></button>`).join('') : spec.glider ? `<p>Nobody sends freight with a glider. Take it out in free flight, look for the eagles, and see how high you can get. Under Special flights there is work for it too.</p>` : `<p>The runway here is too short for this plane. Fly something smaller, or start from another airport.</p>`);
    this.after = () => this.map((x, z) => {
      const i = list.findIndex((o) => Math.hypot(airport(o.to).x - x, airport(o.to).z - z) < 3500);
      if (i >= 0) (this.pick = i), this.redraw();
    }, { offers: list, pick: this.pick, home: save.home });
    return this.sheet('Contracts', body, `<button class="btn quiet" data-go="hangar">Change plane</button><button class="btn main big" data-do="go" ${list.length ? '' : 'disabled'}>Accept</button>`, '<div class="side"><canvas></canvas></div>');
  }

  // ---------- races and landings ----------
  challenges() {
    const races = this.tab === 'races', shoot = this.tab === 'strikes', burn = this.tab === 'fires', show = this.tab === 'shows', cargo = this.tab === 'drops', spec1 = this.tab === 'special', L = races ? RACES : spec1 ? SPECIALS : shoot ? STRIKES : burn ? FIRES : cargo ? DROPS : show ? SHOWS : LANDINGS, spec = byId[save.plane];
    this.pick = Math.min(this.pick, L.length - 1);
    const d = L[this.pick];
    const rows = L.map((q, i) => {
      const id = (races ? 'race-' : shoot ? 'strike-' : burn ? 'fire-' : cargo ? 'drop-' : show ? 'show-' : spec1 ? 'spec-' : 'land-') + q.id, k = save.medals[id], best = save.best[races ? `${id}-${spec.id}` : id];
      return `<button class="row ${i === this.pick ? 'sel' : ''}" data-pick="${i}"><div class="t"><span>${medal(k)}${esc(q.name)}</span><em>${money(q.pay)}</em></div><div class="s">${esc(q.about)}</div><div class="m"><span>${esc(races ? q.place : byId[q.plane].name)}</span>${races ? '' : `<span>${shoot ? RANGES.find((r) => r.id === q.range).name : burn ? SITES.find((s) => s.id === q.site).name : cargo ? q.zones.length + ' places' : spec1 ? SPECIAL_KINDS[q.kind] : airport(q.at).name}</span><span>${TIMES[q.time].name}</span>${sky(q.weather)}`}${best ? `<span>Best ${races || shoot || burn || spec1 ? fmtTime(best, 1) : best.toLocaleString('en-US') + ' points'}</span>` : ''}</div></button>`;
    }).join('');
    let extra = '';
    if (races) {
      const b = buildRace(d, this.game.top), t = raceTimes(d, b.len, spec);
      extra = `<p class="lead">Medal times for the ${esc(spec.nick)}: <b class="gold">${fmtTime(t[0], 1)}</b>, <b class="silver">${fmtTime(t[1], 1)}</b>, <b class="bronze">${fmtTime(t[2], 1)}</b></p>`;
      if (spec.glider) extra = '<p class="lead"><span class="warn">These rings are for planes with an engine. Change to another plane first.</span></p>';
      this.after = () => this.map(null, { gates: b.gates });
    } else {
      extra = spec1 ? `<p class="lead">The plane is lent to you. Be quick: <b class="gold">${fmtTime(d.par[0])}</b>, <b class="silver">${fmtTime(d.par[1])}</b>, <b class="bronze">${fmtTime(d.par[2])}</b></p>` : show ? `<p class="lead">The plane is lent to you. Do different tricks close to the crowd, with your smoke on: <b class="gold">${d.par[0].toLocaleString('en-US')}</b>, <b class="silver">${d.par[1].toLocaleString('en-US')}</b>, <b class="bronze">${d.par[2].toLocaleString('en-US')}</b> points</p>` : cargo ? `<p class="lead">The plane is lent to you. Drop every crate close to the middle: <b class="gold">${d.par[0]}</b>, <b class="silver">${d.par[1]}</b>, <b class="bronze">${d.par[2]}</b> points of 100</p>` : burn ? `<p class="lead">The plane is lent to you. Put out the whole fire in time: <b class="gold">${fmtTime(d.par[0])}</b>, <b class="silver">${fmtTime(d.par[1])}</b>, <b class="bronze">${fmtTime(d.par[2])}</b></p>` : shoot ? `<p class="lead">The plane is lent to you. Hit every target in time: <b class="gold">${fmtTime(d.par[0])}</b>, <b class="silver">${fmtTime(d.par[1])}</b>, <b class="bronze">${fmtTime(d.par[2])}</b></p>` : '<p class="lead">The plane is lent to you, so this is a good way to try one before you buy it.</p>';
      const r = shoot ? RANGES.find((q) => q.id === d.range) : burn ? SITES.find((q) => q.id === d.site) : cargo ? zone(d.zones[0]) : spec1 && (d.marks && d.marks[0] ? d.marks[0] : d.marks ? airport(d.to) : { x: (d.at || d.path || d.from)[0], z: (d.at || d.path || d.from)[1] });
      this.after = () => this.map(null, spec1 && d.r ? { area: { x: r.x, z: r.z, r: d.r } } : r ? { waypoint: { x: r.x, z: r.z } } : { sel: d.at });
    }
    return this.sheet('Challenges', `<div class="tabs"><button data-tab="races" class="${races ? 'on' : ''}">Ring races</button><button data-tab="landings" class="${this.tab === 'landings' ? 'on' : ''}">Landings</button><button data-tab="strikes" class="${shoot ? 'on' : ''}">Target practice</button><button data-tab="fires" class="${burn ? 'on' : ''}">Firefighting</button><button data-tab="drops" class="${cargo ? 'on' : ''}">Cargo drops</button><button data-tab="shows" class="${show ? 'on' : ''}">Airshows</button><button data-tab="special" class="wide ${spec1 ? 'on' : ''}">Special flights</button></div>${extra}${rows}`, `${races ? '<button class="btn quiet" data-go="hangar">Change plane</button>' : ''}<button class="btn main big" data-do="go" ${races && spec.glider ? 'disabled' : ''}>Start</button>`, '<div class="side"><canvas></canvas></div>');
  }

  // ---------- the career ----------
  career() {
    const at = chapter(), end = at >= CHAPTERS.length;
    if (this.chap === undefined || this.chapAt !== at) (this.chap = Math.min(at, CHAPTERS.length - 1)), (this.chapAt = at);
    const c = CHAPTERS[this.chap], spec = byId[c.plane], prize = gift(c), done = this.chap < at, n = CHAPTERS.filter((q) => q.part === c.part), race = c.kind === 'race' && buildRace(c.def, this.game.top);
    this.after = () => this.map(null, race ? { gates: race.gates } : c.kind === 'drop' ? { waypoint: zone(c.def.zones[0]) } : c.kind === 'fire' ? { waypoint: SITES.find((q) => q.id === c.def.site) } : c.kind === 'strike' ? { waypoint: RANGES.find((q) => q.id === c.def.range) } : place(c) || {});
    const rows = PARTS.map((p, i) => `<span class="cap">${p.name}</span>` + CHAPTERS.filter((q) => q.part === i).map((q) => `<button class="row step ${q === c ? 'sel' : ''} ${q.i > at ? 'locked' : ''}" data-chap="${q.i}" ${q.i > at ? 'disabled' : ''}><div class="t"><span>${medal(q.i < at ? 0 : 9)}${q.i + 1}. ${esc(q.name)}</span>${q.i > at ? '' : `<em>${q.i < at ? '' : 'Next'}</em>`}</div></button>`).join('')).join('');
    return this.sheet('Career', `<img class="day-plane" src="planes/${c.plane}.webp" alt=""><p class="part">${PARTS[c.part].name}, ${n.indexOf(c) + 1} of ${n.length}</p><h3 class="day-title">${esc(c.name)}</h3><blockquote class="says">${esc(c.text)}<cite>${esc(c.about)}</cite></blockquote>
      <dl class="facts day"><dt>Flight</dt><dd>${kindOf(c)}</dd><dt>Plane, lent to you</dt><dd>${esc(spec.name)}</dd><dt>Goal</dt><dd>${done ? 'Done. Fly it again for fun' : 'Win any medal'}</dd>${done ? '' : `<dt>Pay</dt><dd><b class="warn">${money(c.pay)}</b></dd>`}${prize && !done ? `<dt>You get to keep</dt><dd><b class="gold">${esc(byId[prize].name)}</b></dd>` : ''}</dl>${end ? '<p class="lead">You have flown the whole career. Every chapter can be flown again.</p>' : ''}${rows}`, `<button class="btn main big" data-do="go">${done ? 'Fly it again' : 'Start'}</button>`, '<div class="side"><canvas></canvas></div>');
  }

  // ---------- the challenge of the day ----------
  today() {
    const d = daily(), n = daysInRow(), done = doneToday(), spec = byId[d.plane];
    const race = d.kind === 'race' && buildRace(d.def, this.game.top), par = race ? raceTimes(d.def, race.len, spec) : d.def.par, r = d.kind === 'strike' ? RANGES.find((q) => q.id === d.def.range) : d.kind === 'drop' ? zone(d.def.zones[0]) : d.kind === 'special' ? { x: (d.def.at || d.def.path || d.def.from)[0], z: (d.def.at || d.def.path || d.def.from)[1] } : d.kind === 'fire' && SITES.find((q) => q.id === d.def.site);
    this.after = () => this.map(null, race ? { gates: race.gates } : r ? { waypoint: { x: r.x, z: r.z } } : { sel: d.def.at });
    const goal = d.kind === 'show' ? par.map((p, i) => `<b class="${MEDALS[i]}">${p.toLocaleString('en-US')}</b>`).join(' ') + ' points' : d.kind === 'drop' ? par.map((p, i) => `<b class="${MEDALS[i]}">${p}</b>`).join(' ') + ' points' : par ? `<b class="gold">${fmtTime(par[0])}</b> <b class="silver">${fmtTime(par[1])}</b> <b class="bronze">${fmtTime(par[2])}</b>` : '<b class="gold">90</b> <b class="silver">75</b> <b class="bronze">55</b> points';
    return this.sheet('Daily challenge', `<img class="day-plane" src="planes/${d.plane}.webp" alt=""><h3 class="day-title">${esc(d.title)}</h3><p class="lead">${esc(d.about)} The plane is lent to you.</p>
      <dl class="facts day"><dt>Kind</dt><dd>${d.kindName}</dd><dt>Plane</dt><dd>${esc(spec.name)}</dd><dt>Time of day</dt><dd>${TIMES[d.time].name}</dd>${d.def.wind ? `<dt>Crosswind</dt><dd>${Math.round(d.def.wind * 1.94)} kts</dd>` : ''}<dt>Medals</dt><dd>${goal}</dd><dt>Prize for any medal</dt><dd><b class="warn">${done ? 'Won today' : money(prizeNow(d))}</b></dd></dl>
      <span class="cap">Days in a row</span><div class="days">${[1, 2, 3, 4, 5, 6, 7].map((i) => `<i class="${i <= n ? 'on' : ''}">${i}</i>`).join('')}</div><p class="lead">${done ? 'You did it. Come back tomorrow for a new one.' : n ? 'Win today to keep going.' : 'Everyone gets the same challenge, and a new one comes every day.'} Each day in a row adds $2,000 to the prize.</p>`, `<button class="btn main big" data-do="go">${done ? 'Fly it again' : 'Start'}</button>`, '<div class="side"><canvas></canvas></div>');
  }

  // ---------- logbook ----------
  logbook() {
    const num = (n) => Math.round(n).toLocaleString('en-US');
    const facts = [['Landings', num(save.landings)], ['Best landing', save.bestLanding ? save.bestLanding + ' points' : 'none yet'], ['Contracts', num(save.contracts)], ['Distance flown', num(save.km) + ' km'], ['Top speed', num(save.topSpeed) + ' kts'], ['Medals', `${medals()} of ${MEDALS_ALL} (${medals(0)} gold)`], ['Landmarks', `${places()} of ${LANDMARKS.length}`], ['Airports visited', `${airports()} of ${AIRPORTS.length}`], ['Weather balloons', `${balloons()} of ${BALLOONS.length}`], ['Helipads', `${(save.pads || []).length} of ${PADS.length}`], ['Docks', `${(save.docks || []).length} of ${DOCKS.length}`], ['Whale families', `${(save.pods || []).length} of ${PODS.length}`], ['Practice targets hit', num(save.hits || 0)], ['Forest fires put out', num(save.saved || 0)], ['Crates delivered', num(save.drops || 0)], ['Favours done', num(save.favours || 0)], ['Races won against friends', num(save.duels || 0)], ['Lost planes led home', num(save.led || 0)], ['Times refuelled in the air', num(save.fueled || 0)], ['People found at sea', num(save.rescued || 0)], ['Earned so far', money(save.earned)], ['Crashes', num(save.crashes)]];
    const rows = [...BADGES].sort((a, b) => hasBadge(b) - hasBadge(a)).map((b) => {
      const has = hasBadge(b), now = Math.min(b.goal, b.now());
      return `<div class="row badge ${has ? 'has' : ''}"><div class="t"><span>${medal(has ? 0 : 9)}${esc(b.name)}</span><em>${has ? '' : money(b.pay)}</em></div><div class="s">${esc(b.about)}</div>${has || b.goal === 1 ? '' : `<div class="bar"><i style="width:${Math.round((now / b.goal) * 100)}%"></i></div><div class="m"><span>${num(now)} of ${num(b.goal)}</span></div>`}</div>`;
    }).join('');
    return this.sheet('Logbook', `<dl class="facts book">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl><span class="cap">Badges, ${badgeCount()} of ${BADGES.length}</span>${rows}`);
  }

  // ---------- hangar ----------
  hangar() {
    const show = (this.look ||= save.plane), p = byId[show], owned = save.owned.includes(show), inUse = save.plane === show;
    const paints = paintsFor(show), have = (q) => q.price === 0 || save.paints.includes(`${show}:${q.id}`), now = this.tryPaint || paints.find((q) => q.id === save.paint[show]) || paints[0];
    const rows = FLEET.map((q) => {
      const own = save.owned.includes(q.id);
      return `<button class="row hang ${q.id === show ? 'sel' : ''}" data-plane="${q.id}"><img src="planes/${q.id}.webp" alt="" loading="lazy" onerror="this.style.visibility='hidden'"><div><div class="t"><span>${esc(q.name)}</span></div><div class="m"><span>${CLASSES[q.cls].short}</span>${own ? `<span style="color:var(--sky)">${save.plane === q.id ? 'In use' : 'Owned'}</span>` : `<span class="${save.money >= q.price ? 'warn' : ''}">${money(q.price)}</span>`}</div></div></button>`;
    }).join('');
    const stat = (n, v, t) => `<div class="stat"><span>${n}</span><div class="bar"><i style="width:${Math.round(Math.max(0.03, Math.min(1, v)) * 100)}%"></i></div><span>${t}</span></div>`;
    let act;
    if (!owned) act = save.money >= p.price ? `<button class="btn main big" data-do="buy">Buy for ${money(p.price)}</button>` : `<button class="btn big" disabled>${money(p.price - save.money)} more to go</button>`;
    else if (!have(now)) act = save.money >= now.price ? `<button class="btn main big" data-do="paint">Paint it for ${money(now.price)}</button>` : `<button class="btn big" disabled>Paint costs ${money(now.price)}</button>`;
    else act = inUse ? '<button class="btn main big" data-go="free">Fly it</button>' : '<button class="btn main big" data-do="use">Use this plane</button>';
    const sm = this.trySmoke || SMOKES.find((q) => q.id === save.smoke) || SMOKES[0], haveSm = (q) => !q.price || (save.smokes || []).includes(q.id);
    const smoke = `<div class="smokes">${SMOKES.map((q) => `<button class="${q === sm ? 'on' : ''} ${haveSm(q) ? '' : 'locked'}" data-smoke="${q.id}" title="${q.name}" aria-label="${q.name} smoke" style="background:${q.css}"></button>`).join('')}</div>
      <div class="paint-name"><span>${sm.name} smoke</span>${haveSm(sm) ? `<span>${matchMedia('(pointer: coarse)').matches ? 'With the smoke button' : 'N turns it on'}</span>` : save.money >= sm.price ? `<button class="buy" data-do="smoke">Buy for ${money(sm.price)}</button>` : `<span>${money(sm.price)}</span>`}</div>`;
    const info = `<aside class="info"><h2>${esc(p.name)}</h2><p>${esc(p.about)}</p>
      ${stat('Top speed', Math.pow(p.fast / 1850, 0.55), `${p.fast} kts`)}${stat('Agility', p.turn[1] / 4.3, `${Math.round((p.turn[1] / 4.3) * 100)}%`)}${stat('Runway', p.runway / 1900, `${p.runway.toLocaleString('en-US')} m`)}${p.glider ? '' : stat('Contract pay', Math.pow(p.pay / 12, 0.7), `×${p.pay}`)}
      ${p.arms ? `<p class="armed">Carries ${Object.entries(p.arms).map(([k, n]) => `<b>${n}</b> ${ARMS[k].name.toLowerCase()}`).join(', ')} for target practice</p>` : ''}${p.deck ? `<p class="armed">${p.vtol ? 'Stands still in the air (J), lands' : 'Can land'} on the <b>aircraft carrier</b>${p.heli || p.vtol ? ' and every <b>helipad</b>' : ''}</p>` : ''}${p.floats ? '<p class="armed">Lands on the <b>sea</b> and on runways</p>' : ''}${p.tank ? `<p class="armed">Scoops up <b>${p.tank} t</b> of water for forest fires</p>` : ''}${p.crates ? `<p class="armed">Drops <b>${p.crates}</b> ${p.cls === 'light' ? 'parcels' : 'crates'} on parachutes</p>` : ''}
      <dl class="facts"><dt>First flown in service</dt><dd>${p.year}</dd>${Object.entries(p.facts).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
      <div class="paints">${paints.map((q) => `<button class="paint ${q === now ? 'on' : ''} ${have(q) ? '' : 'locked'}" data-paint="${q.id}" title="${esc(q.name)}" style="background:linear-gradient(115deg, ${q.main} 0 46%, ${q.camo || q.a} 46% 74%, ${q.b} 74%)"></button>`).join('')}</div>
      <div class="paint-name"><span>${esc(now.name)}</span><span>${have(now) ? 'Yours' : money(now.price)}</span></div>${smoke}${act}</aside>`;
    return this.sheet('Hangar', rows, '', info);
  }

  // ---------- rooms ----------
  room(err = '') {
    const n = this.game.net;
    if (n.active) {
      const list = n.players.map((p) => `<div><i style="background:${COLORS[p.color % COLORS.length]}"></i>${esc(p.name)}${p.id === n.id ? ' (you)' : ''}<span>${esc((byId[p.plane] || byId.f16).name)}</span></div>`).join('');
      const host = n.players[0], on = this.duel || (this.duel = { ...this.game.duel.last }), r = RACES.find((q) => q.id === on.id), alone = n.players.length < 2;
      const race = !n.isHost ? `<span class="cap">Race together</span><p class="lead">${esc(host ? host.name : 'The host')} can start a race for everybody. You go along by yourself, unless you're busy with something.</p>`
        : `<span class="cap">Race together</span><div class="tabs duel">${RACES.map((q) => `<button data-race="${q.id}" class="${q === r ? 'on' : ''}">${esc(q.name)}</button>`).join('')}</div><p class="lead">${esc(r.about)}</p><div class="seg wide"><button data-same="0" class="${on.same ? '' : 'on'}">Everyone's own plane</button><button data-same="1" class="${on.same ? 'on' : ''}">All in the ${esc(byId[save.plane].nick)}</button></div>${alone ? '<p class="lead" style="margin-top:10px">As soon as a friend is here you can start.</p>' : ''}`;
      return this.sheet('Fly together', `<span class="cap" style="margin-top:0">Room code</span><div class="code-big">${esc(n.code)}</div><p class="lead">Friends open JetVibe, choose Fly together and type this code. Up to 8 pilots.</p><div class="pilots">${list}</div><button class="btn quiet" data-do="copy">Copy the code</button>${race}`, n.isHost && !alone ? '<button class="btn quiet" data-do="leave">Leave</button><button class="btn big" data-do="race">Start the race</button><button class="btn main big" data-go="free">Fly</button>' : '<button class="btn quiet" data-do="leave">Leave the room</button><button class="btn main big" data-go="free">Fly</button>');
    }
    return this.sheet('Fly together', `<p class="lead">Fly around the islands with friends. Everyone sees each other's plane, and you can race or fly in formation.</p>
      <label class="cap" for="nm">Your name</label><input class="text" id="nm" maxlength="14" value="${esc(save.settings.name)}" placeholder="Pilot" autocomplete="off">
      <span class="cap">New room</span><button class="btn main big" style="width:100%" data-do="create">Make a room</button>
      <label class="cap" for="cd">Join a friend</label><input class="text code" id="cd" maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters">
      <button class="btn big" style="width:100%;margin-top:9px" data-do="join">Join</button><p class="err" id="room-err">${esc(err)}</p>`);
  }

  // ---------- installing, when the browser doesn't ask by itself ----------
  app() {
    if (installHelp === 'android') return this.sheet('JetVibe for Android', `<p class="lead">JetVibe.apk is downloading. Open it when it's done. The first time, Android asks if your browser may install apps: allow it, then press Install.</p><p class="lead">Start the app once with internet and wait for this menu. After that it also works without internet; only flying together needs it.</p>`);
    return this.sheet('Install JetVibe', installHelp === 'menu'
      ? `<p class="lead">Click the small install icon at the right end of the address bar, or look for Install or Apps in the browser's menu (the three dots).</p><p class="lead">Is it installed already? Then open JetVibe from the Start menu.</p>`
      : `<p class="lead">This browser can't install JetVibe. Open this page in Microsoft Edge or Google Chrome and press the button there.</p>`);
  }

  // ---------- settings ----------
  settings(from) {
    this.setFrom = from || this.setFrom || 'home';
    const s = save.settings, q = s.quality || this.game.quality, sw = (id, name, note) => `<div class="field"><label for="${id}">${name}</label><input type="checkbox" id="${id}" data-set="${id}" ${s[id] ? 'checked' : ''}>${note ? `<small>${note}</small>` : ''}</div>`;
    const range = (id, name) => `<div class="field"><label for="${id}">${name}</label><input type="range" id="${id}" data-set="${id}" min="0" max="1" step="0.05" value="${s[id]}"></div>`;
    return this.sheet('Settings', `<div class="field"><span>Graphics</span><div class="seg">${[1, 2, 3, 4, 5, 6].map((i) => `<button data-q="${i}" class="${i === q ? 'on' : ''}">${i}</button>`).join('')}</div><small>Lower is faster. ${this.game.fps ? `Now running at ${this.game.fps} pictures a second.` : ''}</small></div>
      ${range('volume', 'Sound')}${range('music', 'Music')}${sw('voice', 'Spoken heights and warnings')}${sw('radio', 'Radio', 'The tower and other pilots talk to you, and sometimes ask for something')}
      ${sw('invert', 'Flight-sim controls', 'S or stick back = nose up')}${sw('ghost', 'Ghost plane', 'In ring races your best run flies along')}${sw('guide', 'Landing guide', 'Blue frames down to the runway, and what to do next')}${sw('assist', 'Landing help', 'Eases you onto the runway and softens the touchdown')}
      <span class="cap">Keys</span><div class="keyhelp"><span><kbd>W</kbd> <kbd>S</kbd></span><span>Nose up, down (or arrow keys)</span><span><kbd>A</kbd> <kbd>D</kbd></span><span>Roll left, right. Steer on the ground</span><span><kbd>Q</kbd> <kbd>E</kbd></span><span>Rudder</span><span><kbd>Shift</kbd> <kbd>Ctrl</kbd></span><span>More, less throttle. At 0 the plane stops by itself on the ground</span><span><kbd>Space</kbd> <kbd>T</kbd></span><span>Drop a bomb, switch size (planes with bombs, at the target ranges). Hold it to drop water (CL-415). Let a crate go (planes with crates)</span><span><kbd>N</kbd></span><span>Airshow smoke on, off. Pick the colour in the hangar</span><span><kbd>J</kbd></span><span>F-35B and V-22: stop in the air, or fly on. Then, and in the helicopter: W S forwards and back, A D turn, Q E sideways, Shift Ctrl up and down</span><span><kbd>F</kbd></span><span>Guide me to the nearest runway</span><span><kbd>V</kbd></span><span>Free the mouse, or lock it again</span><span><kbd>C</kbd> <kbd>B</kbd></span><span>Next camera, cockpit. Move the mouse to look around</span><span><kbd>L</kbd></span><span>Landing gear by hand (it's automatic otherwise)</span><span><kbd>Tab</kbd></span><span>Map</span><span><kbd>H</kbd></span><span>Hide the instruments for screenshots</span><span><kbd>G</kbd> <kbd>M</kbd></span><span>Graphics quality, sound</span><span><kbd>R</kbd></span><span>Record a video</span><span><kbd>Esc</kbd></span><span>Pause. Photo mode and the replay of the last 25 seconds are in that menu</span></div>
      <span class="cap">Progress</span><p class="lead">${save.landings} landings, ${save.contracts} contracts, ${Math.round(save.km).toLocaleString('en-US')} km flown, ${save.found.filter((f) => !f.startsWith('ap-')).length} of ${LANDMARKS.length} landmarks found.</p><button class="btn quiet" data-do="reset">${this.sure ? 'Press again to erase everything' : 'Start over'}</button>`, '', '', this.setFrom);
  }

  // ---------- pause, results ----------
  pause() {
    const m = this.game.mission;
    return `<div class="dim"></div><div class="dialog"><h2>Paused</h2><p class="sub">${esc(m ? m.title : 'Free flight')}</p><div class="stack"><button class="btn main big" data-do="resume">Continue</button>${m && m.duel ? '' : m ? '<button class="btn" data-do="again">Start again</button>' : '<button class="btn" data-do="again">Back to the runway</button>'}<div class="pair">${this.game.replay.ready ? '<button class="btn" data-do="replay">Replay</button>' : ''}<button class="btn" data-do="photo">Photo mode</button></div><button class="btn" data-do="settings">Settings</button><button class="btn quiet" data-do="quit">${m ? 'Give up and go to the menu' : 'Main menu'}</button></div></div>`;
  }
  result(r) {
    this.last = r;
    const neg = (n) => (n < 0 ? `<b class="neg">-${money(-n)}</b>` : `<b>${n ? '+' + money(n) : money(0)}</b>`);
    const stats = [];
    if (r.time) stats.push(['Time', fmtTime(r.time, 1)]);
    if (r.times) stats.push(['Gold time', fmtTime(r.times[0], 1)]);
    if (r.score !== undefined) stats.push(['Landing', `${r.score} / 100`]);
    if (r.detail) stats.push(...r.detail.filter((d) => d[1]));
    return `<div class="dim"></div><div class="dialog">${r.medal >= 0 ? `<div class="big-medal ${MEDALS[r.medal]}"></div>` : ''}<h2${r.duel ? ' id="duel-title"' : ''}>${esc(r.duel && this.game.duel.on ? this.game.duel.title() : r.title)}</h2><p class="sub">${esc(r.sub)}${r.record ? '. New record!' : ''}</p>${r.gift ? `<p class="sub up">The ${esc(r.gift.name)} is yours. It stands in your hangar</p>` : r.part ? `<p class="sub up">${esc(r.part)} is complete</p>` : ''}${r.need ? '<p class="sub up">You need a medal to go on. Try once more</p>' : ''}${r.rank ? `<p class="sub up">Promoted: ${esc(r.rank)}</p>` : ''}
      ${r.duel ? `<div class="standings" id="duel-board">${this.game.duel.rows()}</div>` : ''}
      ${stats.length ? `<div class="bill soft">${stats.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>` : ''}
      ${r.rows && r.rows.length ? `<div class="bill">${r.rows.map(([k, n], i) => `<div style="animation-delay:${0.15 + i * 0.12}s"><span>${esc(k)}</span>${neg(n)}</div>`).join('')}<div class="sum" style="animation-delay:${0.2 + r.rows.length * 0.12}s"><span>Total</span><b>${money(Math.max(0, r.total))}</b></div></div>` : ''}
      <div class="stack">${r.duel ? `${this.game.net.isHost && this.game.net.players.length > 1 ? '<button class="btn main big" data-do="rematch">Race again</button><button class="btn" data-go="room">Another race</button>' : '<button class="btn main big" data-go="room">Back to the room</button>'}<button class="btn" data-do="stay">Keep flying</button>` : r.career ? (r.next ? `<button class="btn main big" data-go="career">${chapter() < CHAPTERS.length ? 'Next chapter' : 'Career'}</button><button class="btn" data-do="again">Fly it again</button>` : '<button class="btn main big" data-do="again">Try again</button><button class="btn" data-go="career">Career</button>') : r.again ? `<button class="btn main big" data-do="again">Try again</button><button class="btn" data-go="${r.daily ? 'today' : 'challenges'}">${r.daily ? 'Daily challenge' : 'More challenges'}</button>` : r.crash ? '<button class="btn main big" data-do="again">Try again</button>' : '<button class="btn main big" data-go="contracts">Next contract</button><button class="btn" data-do="stay">Keep flying</button>'}${this.game.replay.ready ? '<div class="pair"><button class="btn quiet" data-do="replay">Watch the replay</button><button class="btn quiet" data-do="quit">Main menu</button></div>' : '<button class="btn quiet" data-do="quit">Main menu</button>'}</div></div>`;
  }

  // ---------- clicks ----------
  click(e) {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const d = b.dataset, g = this.game, s = this.sel;
    g.sound.start();
    g.sound.click();
    if (d.go) {
      if (d.go === 'pause') return this.show('pause');
      if (g.state !== 'menu' && ['contracts', 'challenges', 'home', 'hangar', 'free', 'today', 'career', 'room'].includes(d.go)) return g.toMenu(d.go);
      if (d.go === 'hangar') (this.look = save.plane), (this.tryPaint = this.trySmoke = null);
      if (d.go !== this.screen) this.pick = 0;
      this.sure = false;
      return this.show(d.go);
    }
    if (d.from) return (s.from = d.from), this.redraw();
    if (d.time) return (s.time = save.settings.time = d.time), store(), this.redraw(), g.previewTime(s.time, s.weather);
    if (d.weather) return (s.weather = save.settings.weather = d.weather), store(), this.redraw(), g.previewTime(s.time, s.weather);
    if (d.start) return (s.start = d.start), this.redraw();
    if (d.pick) return (this.pick = +d.pick), this.redraw();
    if (d.chap) return (this.chap = +d.chap), this.show('career');
    if (d.tab) return (this.tab = d.tab), (this.pick = 0), this.show('challenges');
    if (d.race) return (this.duel.id = d.race), this.redraw();
    if (d.same) return (this.duel.same = d.same === '1'), this.redraw();
    if (d.q) return g.setQuality(+d.q), this.redraw();
    if (d.plane) return (this.look = d.plane), (this.tryPaint = null), this.redraw(), g.showPlane(d.plane);
    if (d.paint) {
      const q = paintsFor(this.look).find((x) => x.id === d.paint);
      this.tryPaint = q;
      if (save.owned.includes(this.look) && (q.price === 0 || save.paints.includes(`${this.look}:${q.id}`))) (save.paint[this.look] = q.id), store(), g.cardChanged();
      this.redraw();
      return g.showPlane(this.look, q);
    }
    if (d.smoke) {
      const q = SMOKES.find((x) => x.id === d.smoke);
      this.trySmoke = q;
      if (!q.price || (save.smokes || []).includes(q.id)) (save.smoke = q.id), (this.trySmoke = null), store();
      return this.redraw();
    }
    const act = {
      smoke: () => {
        const q = this.trySmoke;
        if (!q || !spend(q.price)) return;
        save.smokes = [...(save.smokes || []), q.id];
        save.smoke = q.id;
        this.trySmoke = null;
        store(true);
        g.sound.cash();
        this.redraw();
      },
      go: () => {
        if (this.screen === 'today') return g.startDaily();
        if (this.screen === 'career') return g.startCareer(CHAPTERS[this.chap]);
        if (this.screen === 'free') return g.startFree(s.from, s.time, s.start, s.weather);
        if (this.screen === 'contracts') return g.startContract(this.offers[this.pick]);
        if (this.screen === 'challenges') return this.tab === 'races' ? g.startRace(RACES[this.pick]) : this.tab === 'strikes' ? g.startStrike(STRIKES[this.pick]) : this.tab === 'fires' ? g.startFire(FIRES[this.pick]) : this.tab === 'drops' ? g.startDrop(DROPS[this.pick]) : this.tab === 'shows' ? g.startShow(SHOWS[this.pick]) : this.tab === 'special' ? g.startSpecial(SPECIALS[this.pick]) : g.startLanding(LANDINGS[this.pick]);
      },
      buy: () => {
        const p = byId[this.look];
        if (!spend(p.price)) return;
        save.owned.push(p.id);
        save.plane = p.id;
        store(true);
        g.sound.win();
        g.cardChanged();
        this.redraw();
      },
      paint: () => {
        if (!spend(this.tryPaint.price)) return;
        save.paints.push(`${this.look}:${this.tryPaint.id}`);
        save.paint[this.look] = this.tryPaint.id;
        store(true);
        g.sound.cash();
        g.cardChanged();
        this.redraw();
      },
      use: () => ((save.plane = this.look), store(), g.cardChanged(), this.redraw()),
      create: () => this.connect(() => g.net.create(g.card())),
      join: () => {
        const c = $('cd').value.trim();
        if (c.length !== 4) return ($('room-err').textContent = 'The code has 4 letters.');
        this.connect(() => g.net.join(c, g.card()));
      },
      leave: () => (g.net.leave(), g.roomLeft(), this.show('room')),
      race: () => g.duel.start(this.duel.id, this.duel.same),
      rematch: () => g.duel.again(),
      copy: () => navigator.clipboard?.writeText(g.net.code).then(() => (b.textContent = 'Copied')).catch(() => {}),
      reset: () => {
        if (!this.sure) return (this.sure = true), this.redraw();
        this.sure = false;
        resetSave();
        location.reload();
      },
      resume: () => g.resume(),
      again: () => g.again(),
      stay: () => g.resume(),
      quit: () => g.toMenu('home'),
      replay: () => (this.screen === 'result' ? g.playReplay('result', this.last) : g.playReplay('pause')),
      photo: () => g.openPhoto(),
      settings: () => this.show('settings', 'pause'),
      install: async () => (await install()) || this.show('app'),
    }[d.do];
    if (act) act();
  }
  async connect(fn) {
    save.settings.name = $('nm').value.trim().slice(0, 14);
    store();
    if (!navigator.onLine) return this.show('room', "You're offline. Flying together needs the internet, everything else works without it.");
    this.el.querySelectorAll('.sheet button').forEach((b) => (b.disabled = true));
    $('room-err').style.color = 'var(--soft)';
    $('room-err').textContent = 'Connecting...';
    try {
      await fn();
      this.show('room');
    } catch (e) {
      if (this.screen === 'room') this.show('room', e.message);
    }
  }
  input(e) {
    const id = e.target.dataset.set, s = save.settings;
    if (!id) return;
    s[id] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value;
    store();
    this.game.sound.setVolume();
    this.game.soundIcon();
  }
}
export { earn };
