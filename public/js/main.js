// JetVibe: fly real planes over the Halden Isles. This file sets everything up and runs the game;
// the parts are in their own files (see the readme for what is where).
import * as THREE from 'three';
import { loadLand, heightAt, surfaceAt, pavedAt, treesAt, Ground, makeShadowMap, softHeightTexture } from './ground.js';
import { makeRockTexture, makeEnvironment, sunShadow } from './materials.js';
import { makeSky, Atmosphere, light, setTime, TIMES } from './atmosphere.js';
import { Weather } from './weather.js';
import { Sea } from './sea.js';
import { CloudSystem } from './clouds.js';
import { Nearby } from './nearby.js';
import { Scenery, nightGlow } from './scenery.js';
import { Bridge } from './bridge.js';
import { Film, exposure } from './film.js';
import { Recorder } from './recorder.js';
import { AIRPORTS, PLACES, onShip, MAP_HALF, rad, CARRIER, PADS, padAt, DOCKS, dockAt, dockBlocks } from './worlddata.js';
import { byId, paintsFor, money } from './fleet.js';
import { Company, Special } from './specials.js';
import { complete } from './career.js';
import { Replay, PhotoMode } from './replay.js';
import { Life } from './life.js';
import { Fireworks } from './fireworks.js';
import { Radio } from './radio.js';
import { Events } from './events.js';
import { startHover, leaveHover, LIMIT } from './hover.js';
import { loadPlane, PlaneModel, cabinLight } from './planes.js';
import { Flight, KTS } from './flight.js';
import { PlaneShadow, Ribbon, Puffs, renderLate } from './effects.js';
import { Smoke, SMOKES, smokeKind } from './smoke.js';
import { Soaring, risingAir } from './soaring.js';
import { Balloons } from './balloons.js';
import { save, store, earn, rank } from './save.js';
import { Contract, Race, LandingTest, Strike, FireFight, Airdrop, Airshow, Stunts, Markers, discover, firstVisit, gradeLanding, ends, bestEnd, airport, canUse } from './missions.js';
import { Hud } from './hud.js';
import { makeMap, MiniMap, BigMap } from './map.js';
import { Sound } from './audio.js';
import { Net } from './net.js';
import { Duel, DuelRace } from './duel.js';
import { Parked, Traffic, Others } from './traffic.js';
import { Cockpit } from './cockpit.js';
import { UI } from './ui.js';
import { Landing } from './landing.js';
import { nextTip, rotateTips } from './tips.js';
import { keepOffline } from './install.js';
import { picture } from './picture.js';
import { Weapons, RANGES, ARMS } from './weapons.js';
import { Fires } from './fires.js';
import { Rocket } from './rocket.js';
import { Drops } from './drops.js';
import { Ghost } from './ghost.js';
import { newBadges, winDaily, newDay, daily } from './logbook.js';

const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = THREE.MathUtils.lerp;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const V = () => new THREE.Vector3();

// ---------- picture ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: !isTouch, powerPreference: 'high-performance' });
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping; // (film.js does the exposure and tone curve)
const scene = new THREE.Scene();
// the air is drawn by the Atmosphere pass; this simple fog is only for the water's mirror picture
scene.fog = new THREE.Fog(0xffffff, 1e8, 2e8);
const camera = new THREE.PerspectiveCamera(60, 1, 3, 90000);
const sun = new THREE.DirectionalLight();
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.05;
sun.shadow.radius = 3;
scene.add(sun, sun.target);
const clouds = new CloudSystem(), sky = makeSky(), atmo = new Atmosphere(renderer), film = new Film(renderer), sea = new Sea(scene, renderer);
scene.add(sky);
const recorder = new Recorder(), sound = new Sound(), hud = new Hud($('hudc')), puffs = new Puffs(), smoke = new Smoke(), markers = new Markers(scene), stunts = new Stunts(), landing = new Landing(isTouch);
let weapons, fires, rocket, drops, ghost, balloons, company, life;
const weather = new Weather(scene, isTouch);
const shadow = new PlaneShadow(renderer, scene, isTouch ? 256 : 512);
const tips = [0, 1].map(() => new Ribbon(scene, 70, 0xffffff, true)), trails = [0, 1].map(() => new Ribbon(scene, 90, 0xffffff, true));
let ground, nearby, scenery, bridge, parked, traffic, others, cockpit;

// ---------- graphics quality ----------
// [screen sharpness, how far trees reach (m), trees, plane shades itself, water reflection sharpness,
//  steps through the air, edge smoothing samples, steps through the clouds, steps towards the sun,
//  motion blur samples, bloom sizes]
// (1 to 3 fill the whole screen sharply too: see picture.js. Their sharpness is the world's picture before that)
const QUALITY = [
  [0.56, 1300, 0.35, false, 0.25, 10, 4, 10, 2, 0, 4],
  [0.68, 1800, 0.55, false, 0.33, 12, 4, 14, 2, 0, 5],
  [0.8, 2300, 0.75, false, 0.4, 16, 4, 20, 2, 6, 6],
  [0.88, 2700, 0.9, true, 0.45, 18, 4, 24, 2, 9, 6],
  [1, 3000, 1, true, 0.6, 32, 4, 44, 4, 12, 6],
  [1, 3800, 1.15, true, 0.75, 40, 4, 60, 5, 16, 6],
];
const FAR = 65000, ENLARGED = 3, LEAST = 0.5; // (up to graphics 3, and never less sharp than this)
let quality = save.settings.quality || (isTouch ? 2 : 4);
function applySharpness() {
  const sharp = QUALITY[quality - 1][0], px = Math.min(window.devicePixelRatio || 1, 2), big = quality <= ENLARGED;
  picture.scale = big ? Math.max(LEAST, sharp * smooth.k) : 1;
  renderer.setPixelRatio(big ? px : px * sharp * smooth.k);
}
function applyQuality() {
  const [, trees, amount, shadows, refl, steps, samples, cSteps, cLight, blur, bloom] = QUALITY[quality - 1];
  clouds.setQuality(cSteps, cLight);
  film.setQuality(blur, bloom);
  applySharpness();
  sea.setQuality(refl);
  atmo.setQuality(steps, samples, FAR, quality <= ENLARGED ? 800 : 1280);
  if (nearby) (nearby.treeFar = trees), (nearby.treeAmount = amount);
  if (renderer.shadowMap.enabled !== shadows) {
    renderer.shadowMap.enabled = sun.castShadow = shadows;
    scene.traverse((o) => o.material && (o.material.needsUpdate = true));
  }
  resize();
}
// Keep it smooth: when the computer can't keep up, the picture gets a little less sharp, and
// sharper again when there's room. If that doesn't help (the screen itself is slow), it's undone.
const smooth = { k: 1, top: 1, t: 0, n: 0, good: 0, was: 0, off: false };
function keepSmooth(raw) {
  const s = smooth;
  if (s.off || raw > 0.25 || state !== 'flying' || busy || recorder.active) return void (s.t = s.n = 0);
  s.t += raw;
  if (++s.n < 100) return;
  const fps = s.n / s.t;
  s.t = s.n = 0;
  if (fps < 53 && s.k > 0.62) {
    if (s.was && s.k < 0.75 && fps < s.was * 1.06) return (s.off = true), (s.k = 1), applyQuality();
    if (!s.was) s.was = fps;
    if (s.good) s.top = Math.max(0.6, s.k - 0.05); // (it was sharper than this computer likes)
    s.k = Math.max(0.6, s.k - 0.1);
    s.good = 0;
    applyQuality();
  } else if (fps > 58) {
    if (++s.good >= 9 && s.k < s.top - 0.01) (s.k = Math.min(s.top, s.k + 0.1)), (s.good = 1), applyQuality();
  }
}
function setQuality(q) {
  Object.assign(smooth, { k: 1, top: 1, t: 0, n: 0, good: 0, was: 0, off: false });
  quality = save.settings.quality = clamp(q, 1, QUALITY.length);
  game.quality = quality;
  store();
  applyQuality();
  hint(`Graphics ${quality} of ${QUALITY.length}`);
}
let shift = 0, lift = 0, room = 1; // room: how much of the width is free for the plane
// (menus: the plane stands beside the panel, not behind it)
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  if (shift || lift) camera.setViewOffset(w, h, -shift, lift, w, h);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  if (bigMap && !$('mapview').hidden) drawBigMap();
}
addEventListener('resize', () => (state === 'menu' && ui.screen ? game.screen(ui.screen) : resize()));

// ---------- time of day ----------
let timeNow = '', skyNow = '', envAt = 0;
function worldTime(id, w = 'clear') {
  if (timeNow === id && skyNow === w) return;
  const same = timeNow === id;
  timeNow = id;
  skyNow = w;
  setTime(id, w);
  weather.set(w);
  if (!same) makeShadowMap(light.dir);
  sun.color.copy(light.color);
  relight(true);
  nightGlow.value = Math.max(light.night, light.weather.lamps || 0);
  cabinLight.value = light.night;
}
// the light has changed (also when you fly up through bad weather into the sun: weather.js)
function relight(all) {
  sun.intensity = light.intensity;
  scene.fog.color.copy(light.horizon);
  exposure.value = light.exposure;
  if (!all && Math.abs(envAt - light.over) < 0.3 && !(light.over !== envAt && (light.over === 0 || light.over === 1))) return;
  envAt = light.over;
  if (scene.environment) scene.environment.dispose();
  scene.environment = makeEnvironment(renderer, sky.material, light);
  scene.environmentIntensity = 0.9;
}

// ---------- the plane ----------
const flight = new Flight({ ground: (x, z) => surfaceAt(x, z) + (pavedAt(x, z) ? 0.07 : 0), water: (x, z) => heightAt(x, z) <= 0.05 && !onShip(x, z) && !padAt(x, z), paved: (x, z) => pavedAt(x, z) || onShip(x, z) || !!padAt(x, z), ship: onShip, pad: padAt, dock: dockBlocks, rising: risingAir });
const soaring = new Soaring(scene), fireworks = new Fireworks(scene, isTouch);
let model = null, spec = byId.f16, planeKey = '';
const paintFor = (id) => paintsFor(id).find((p) => p.id === save.paint[id]) || paintsFor(id)[0];
async function usePlane(id, paint = paintFor(id)) {
  const key = id + ':' + paint.id;
  if (key === planeKey) return;
  planeKey = key;
  const kit = await loadPlane(id);
  if (planeKey !== key) return; // (picked another one in the meantime)
  if (model && model.kit === kit) model.setPaint(paint);
  else {
    if (model) model.dispose();
    model = new PlaneModel(kit, paint);
    scene.add(model.group);
    film.track(model.group);
    const R = Math.max(kit.length, kit.span) * 0.6;
    Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 700 });
    sun.shadow.camera.updateProjectionMatrix();
  }
  spec = byId[id];
  flight.setPlane(spec, model.stand, kit.bottom);
  weapons.setPlane(spec);
  fires.setPlane(spec);
  drops.setPlane(spec);
  sound.engine(spec.engine);
  game.model = model;
  game.spec = spec;
}

// ---------- game state ----------
let state = 'loading'; // loading, menu, flying, paused, result
let mission = null, restart = null, crashT = 0, waypoint = null, hintT = 0, mapOpen = false, hidden = false, sinceStart = 0, lastLift = 0, busy = false, smokeOn = false;
const crashAt = V(), crashView = V(), tape = new Replay(), photo = new PhotoMode(), radio = new Radio(sound), events = new Events();
const game = {
  flight, camera, sound, puffs, stunts, spec, model, quality, fps: 0,
  soaring, fireworks, get orbit() { return orbit; }, get scenery() { return scenery; }, get bridge() { return bridge; }, get weapons() { return weapons; }, get fires() { return fires; }, get rocket() { return rocket; }, get drops() { return drops; }, get ghost() { return ghost; }, get balloons() { return balloons; }, get company() { return company; }, get life() { return life; }, radio, events, get weather() { return weather; }, get smoke() { return smokeOn; }, get mission() { return mission; }, get state() { return state; }, get crashed() { return crashT > 0; },
  top: (x, z) => scenery.solids.top(x, z),
  toast, hint, finish, trap, setQuality, soundIcon, startFree, startContract, startRace, startLanding, startStrike, startFire, startDrop, startShow, startSpecial, startDaily, startCareer, playReplay, openPhoto, get replay() { return tape; }, toMenu, showPlane, previewTime, resume, jolt: (k) => (shake = k), again: () => restart && restart(), roomLeft,
  // (friends see the plane you're really in, also when it's lent to you)
  card: () => {
    const id = state === 'menu' || !spec ? save.plane : spec.id;
    return { name: save.settings.name || 'Pilot', plane: id, paint: paintFor(id).id };
  },
  cardChanged() {
    if (!canUse(byId[save.plane], airport(save.home))) save.home = 'HLD'; // (too big for the runway here)
    net.setCard(game.card());
    showPlane(save.plane);
  },
  screen(name) {
    // the free part of the screen, in pixels
    const w = innerWidth, h = innerHeight, box = (q) => ui.el.querySelector(q)?.getBoundingClientRect(), sheet = box('.sheet'), info = box('.info');
    const [a, b] = w < 760 || name === 'photo' ? [0, w] : name === 'home' ? [Math.min(250, w * 0.2), w] : [sheet ? sheet.right : 0, info ? info.left : w];
    shift = (a + b - w) / 2;
    room = clamp((b - a) / w, 0.12, 1);
    lift = w < 760 && name === 'hangar' && sheet && info ? (h - info.bottom - sheet.top) / 2 : 0;
    if (state !== 'menu') shift = lift = 0;
    resize();
    if (name === 'home' && state === 'menu') showPlane(save.plane);
  },
};
let closedAt = -9999;
const net = (game.net = new Net({
  room(players) {
    others.room(players, net.id);
    crew();
    if (ui.screen === 'room') ui.redraw();
  },
  state: (id, s) => others.state(id, s),
  left(p) {
    others.remove(p.id);
    duel.gone(p.id);
    if (state !== 'menu') toast(`${p.name} left`, '');
    crew();
  },
  event(id, e) {
    const p = net.players.find((q) => q.id === id), o = others.map.get(id);
    if (!p) return;
    if (e.k === 'shot' || e.k === 'hit') return weapons.remote(e);
    if (e.k === 'crate') return drops.remote(e);
    if (e.k === 'join' && id !== net.id) toast(`${p.name} joined`, 'You can see them on the map');
    if (e.k === 'boom' && o) {
      puffs.explode(o.pos, e.n === 1, o.model ? o.model.kit.length / 18 : 1);
      sound.boom(clamp(1 - o.pos.distanceTo(camera.position) / 6000, 0, 1) * 0.6);
    }
    if (e.k !== 'join') duel.event(id, e);
    if (e.k === 'won') toast(`${p.name}: ${e.a}`, '');
  },
  closed(why) {
    if (performance.now() - closedAt < 3000) return; // (told twice)
    closedAt = performance.now();
    roomLeft();
    toast('Room closed', why);
    if (ui.screen === 'room') ui.show('room', why);
  },
}));
const duel = (game.duel = new Duel(game, {
  crew,
  count(t) {
    $('count').innerHTML = t === '' ? '' : `<b>${t}</b>`;
    if (t !== 'Go') return;
    hint('Fly through the orange ring', 4);
    setTimeout(() => duel.stage !== 'count' && ($('count').innerHTML = ''), 1100);
  },
}));
const ui = new UI(game);
window.JetVibe = Object.assign(game, { net, ui, renderer, scene, atmo, clouds, film, sea, light, save, worldTime, trail: smoke, others: () => others, nearby: () => nearby, stunts, markers, landing, landHere, mouse: () => mouse, setView, H: surfaceAt, smooth, sun, shadow, film, atmo, tick(dt) { update(dt); draw(0); film.present(dt, camera, atmo.rt.depthTexture); overlays(dt); }, parts: { update: (dt) => update(dt), draw: () => draw(0), overlays: (dt) => overlays(dt), sea, clouds, traffic: () => traffic, parked: () => parked }, setLook: (y, p) => ((look.yaw = y), (look.pitch = p), (look.t = -9)), keys: () => keys, step: (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) update(dt); } });

function roomLeft() {
  for (const id of others.map.keys()) duel.gone(id);
  others.clear();
  crew();
}
const dot = (p) => `<i style="background:${['#ffa53c', '#6fd0ff', '#9be27a', '#ff8fa8', '#c9a4ff', '#ffe071', '#7fe0c8', '#ff9d6e'][p.color % 8]}"></i>`;
function crew() {
  // (in a race: first to last, with the gate they're at)
  $('crew').classList.toggle('race', duel.on);
  if (duel.on) return void ($('crew').innerHTML = duel.order().map((p) => `<div class="${p.me ? 'me' : ''}">${esc(p.name)} <em>${duel.info(p)}</em>${dot(p)}</div>`).join(''));
  $('crew').innerHTML = net.active ? net.players.map((p) => `<div>${esc(p.name)}${dot(p)}</div>`).join('') : '';
}

// ---------- getting going ----------
async function fade(on) {
  if (on) ($('fade-tip').textContent = nextTip()), ($('fade-bar').style.width = '6%');
  $('fade').classList.toggle('on', on);
  if (on) await wait(300);
}
// wait until the land around here is painted and planted (but not forever)
async function settle(ms = 3500) {
  const t = performance.now();
  await wait(120);
  // (the bar follows the work, and the tip gets time to be read)
  let most = 1, p = 0;
  for (let k = 0; (k = performance.now() - t) < ms && (nearby.waiting > 3 || k < 1500); await wait(60)) {
    most = Math.max(most, nearby.waiting);
    p = Math.max(p, Math.min(1 - nearby.waiting / most, k / 1500));
    $('fade-bar').style.width = 6 + p * 94 + '%';
    if (!running) nearby.update(0.06, camera, flight.vel, 3), progress(84 + p * 12); // (while loading there are no frames yet to do it)
  }
  $('fade-bar').style.width = '100%';
}
let ending = null; // { t: seconds left, show() }: the results come a moment after the end
function closeMap() {
  if (!mapOpen) return;
  mapOpen = false;
  $('mapview').hidden = true;
}
function results(secs, r) {
  if (ending) return;
  ending = {
    t: secs,
    show() {
      ending = mission = null;
      closeMap(); // (with friends the game goes on behind the map)
      state = 'result';
      lockMouse(false);
      sound.pause('menu');
      ui.show('result', r);
      $('hud').hidden = $('hudc').hidden = true;
    },
  };
}
async function begin(setup, joining) {
  if (busy) return;
  busy = true;
  if (!joining) duel.leave();
  sound.start();
  lockMouse(true); // (now, because browsers only allow it right after a click)
  await fade(true);
  try {
    crashT = 0;
    waypoint = null;
    mission = ending = null;
    closeMap();
    setSmoke(false);
    smoke.clear();
    puffs.list.length = scenery.carrier.steam = 0;
    flight.wind.set(0, 0, 0);
    stunts.reset();
    landing.reset();
    weapons.reset();
    fires.reset();
    rocket.hold = false;
    drops.reset();
    company.reset();
    ghost.clear();
    tape.clear();
    radio.reset();
    events.reset();
    offered = false;
    $('toasts').innerHTML = '';
    await setup();
    model.group.visible = true;
    ui.hide();
    $('count').innerHTML = '';
    shift = 0;
    resize();
    $('hud').hidden = $('hudc').hidden = false;
    state = 'flying';
    keys.clear();
    look.yaw = look.pitch = 0;
    touch.throttle = null;
    clearTrails();
    called = 9;
    sinceStart = 0;
    if (!flight.onGround) model.s.gear = flight.gear;
    place();
    snapCamera();
    await settle();
    clock.getDelta();
    sound.pause(false);
    net.setCard(game.card());
  } finally {
    busy = false;
    await fade(false);
  }
  return true;
}
// the runway to leave from: long enough, and not towards a mountain; near: a place to head for
function takeoffEnd(a, to = null) {
  const list = ends(a).filter((e) => e.len >= Math.min(spec.runway, a.len));
  const cost = (e) => {
    let c = 0;
    for (let d = 500; d < 7000; d += 250) c = Math.max(c, surfaceAt(e.x + e.dx * (e.len + d), e.z + e.dz * (e.len + d)) - a.elev - d * 0.06);
    if (to) c += 60 * (1 - Math.cos(Math.atan2(to.x - a.x, -(to.z - a.z)) - e.hdg));
    return c;
  };
  return list.sort((p, q) => cost(p) - cost(q))[0];
}
function onRunway(a, to) {
  if (a.ship && spec.heli) return scenery.carrier.free(), flight.park(...CARRIER.at(30, -15), rad(CARRIER.hdg)), void (called = 9);
  if (a.ship) return scenery.carrier.load(flight), void (called = 9);
  scenery.carrier.free();
  const e = takeoffEnd(a, to), u = model.kit.length * 0.55 + 40;
  flight.park(e.x + e.dx * u, e.z + e.dz * u, e.hdg);
  called = 9;
}
function startFree(id = save.home, time = save.settings.time, how = 'runway', sky = save.settings.weather) {
  restart = () => startFree(id, time, how, sky);
  return begin(async () => {
    worldTime(time, sky);
    await usePlane(save.plane);
    const a = airport(id);
    save.home = id;
    store();
    if (how === 'air') {
      const e = takeoffEnd(a), x = e.x + e.dx * (e.len + 2500), z = e.z + e.dz * (e.len + 2500);
      flight.air(x, Math.max(surfaceAt(x, z), a.elev) + (spec.glider ? 750 : 450), z, e.hdg, lerp(spec.slow, spec.fast, 0.45), 0.6);
      if (spec.glider) hint('No engine. Fly to the eagles under the clouds and circle with them', 8, isTouch ? 'The down button opens the air brakes' : 'Hold Ctrl for the air brakes when you want to go down');
      else if (spec.heli) hint(isTouch ? 'Stick: forwards, back and turn. Slider: up and down' : 'W S forwards and back   A D turn   Q E sideways   Shift Ctrl up and down', 7);
      else if (spec.floats) hint('The sea is your runway. Land wherever you like', 7, 'Docks with orange buoys pay you. They are on the map');
      else hint(isTouch ? 'Left: steer. Right: throttle' : 'W S nose   A D roll   Shift Ctrl throttle', 6);
    } else {
      onRunway(a);
      startHint();
    }
  });
}
const HOVER_KEYS = () => (isTouch ? 'Stick: forwards, back and turn. Slider: up and down' : 'W S forwards and back   A D turn   Q E sideways   Shift Ctrl up and down');
const startHint = () => spec.glider ? hint(isTouch ? 'Slide the throttle up and the winch pulls you into the air' : 'Hold Shift and the winch pulls you into the air', 9) : spec.heli ? hint(isTouch ? 'Slide the throttle above the middle to lift off' : 'Hold Shift to go straight up', 6, HOVER_KEYS()) : flight.cat ? hint(isTouch ? 'Slide the throttle all the way up and the catapult fires' : 'Hold Shift. At full throttle the catapult fires', 9, isTouch ? '' : 'V frees the mouse. F shows you the way to a runway') : hint(isTouch ? 'Slide the throttle up, then push the stick up to lift off' : `Hold Shift for full throttle, then W at ${spec.rotate} kts to lift off`, 9, spec.vtol ? (isTouch ? 'Or tap the hover button and go straight up' : 'Or press J, then hold Shift to go straight up') : spec.floats ? 'It can land on the sea too. Docks are on the map' : isTouch ? '' : 'V frees the mouse. F shows you the way to a runway');
function startContract(o) {
  restart = () => startContract(o);
  return begin(async () => {
    worldTime(o.time, o.weather);
    await usePlane(save.plane);
    onRunway(airport(o.from), airport(o.to));
    mission = new Contract(o);
    mission.begin(game);
    startHint();
  });
}
// party: { duel, slot, of } when friends race each other; everybody gets a place of their own in the air
async function startRace(def, plane = save.plane, time = save.settings.time, party = null) {
  if (party) for (let k = 0; busy && k < 100; k++) await wait(100); // (still on the way to a menu)
  restart = () => (party ? startFree(save.home, timeNow, 'runway', skyNow) : startRace(def, plane, time));
  return begin(async () => {
    worldTime(time);
    await usePlane(plane);
    mission = party ? new DuelRace(def, spec, game.top, duel) : new Race(def, spec, game.top);
    if (!party) ghost.start(mission, model.kit, save.settings.ghost);
    const g = mission.gates[0], v = Math.min(spec.fast * 0.7, def.top * 0.85), back = v * KTS * 5 + 250;
    const wide = Math.max(40, model.kit.span + 14), col = party ? party.of > 2 ? (party.slot % 3) - 1 : party.slot - 0.5 : 0, side = col * wide, row = party ? Math.floor(party.slot / 3) * 32 : 0;
    const x = g.x - Math.sin(g.hdg) * back + Math.cos(g.hdg) * side, z = g.z + Math.cos(g.hdg) * back + Math.sin(g.hdg) * side;
    let y = g.y;
    for (let d = 0; d < back; d += 60) for (const s of party ? [0, side] : [0]) y = Math.max(y, surfaceAt(g.x - Math.sin(g.hdg) * d + Math.cos(g.hdg) * s, g.z + Math.cos(g.hdg) * d + Math.sin(g.hdg) * s) + 45);
    y += row;
    flight.air(x, y, z, g.hdg, v, clamp((v - spec.slow) / (spec.fast - spec.slow), 0, 1), Math.atan2(g.y - y, back));
    if (!party) hint('Fly through the orange ring', 4);
  }, !!party);
}
function startLanding(def) {
  restart = () => startLanding(def);
  return begin(async () => {
    worldTime(def.time, def.weather);
    await usePlane(def.plane);
    mission = new LandingTest(def);
    const e = mission.end(spec), d = def.km * 1000, x = e.x - e.dx * d, z = e.z - e.dz * d;
    const y = def.dead ? e.y + (d + 200) * 0.094 * (spec.glide || 1) + 18 : Math.max(e.y + (d + 320) * 0.0524 + 5, surfaceAt(x, z) + 120);
    flight.air(x, y, z, e.hdg, spec.approach * 1.35, clamp((spec.approach * 1.02 - spec.slow) / (spec.fast - spec.slow), 0, 1), -0.03);
    if (def.dead) (flight.dead = true), (flight.throttle = 0), (mission.e = e);
    flight.airTime = 30;
    if (def.wind) flight.wind.set(-e.dz, 0, e.dx).multiplyScalar(def.wind);
    if (def.dead) hint(`${spec.glide ? 'No engines at all' : 'No engine'}. Keep the nose a little down for ${Math.round((spec.approach * 1.2) / 5) * 5} kts`, 7, 'You only have one try, so save your height');
    else hint(`Follow the blue frames down. ${spec.approach} kts is a good speed`, 6);
  });
}
function startStrike(def) {
  restart = () => startStrike(def);
  return begin(async () => {
    worldTime(def.time);
    await usePlane(def.plane);
    mission = new Strike(def, weapons);
    const r = mission.range, a = rad(def.from), x = r.x + Math.sin(a) * def.km * 1000, z = r.z - Math.cos(a) * def.km * 1000, h = a + Math.PI;
    flight.air(x, Math.max(surfaceAt(x, z), 0) + def.h, z, h, lerp(spec.slow, spec.fast, 0.5), 0.6);
    hint(isTouch ? 'Fly to the targets and tap the round button' : 'Fly to the targets. Space drops a bomb', 6, 'The ring on the ground shows where a bomb lands');
  });
}
function startFire(def) {
  restart = () => startFire(def);
  return begin(async () => {
    worldTime(def.time);
    await usePlane(def.plane);
    mission = new FireFight(def, fires);
    const s = mission.site, a = rad(def.from), x = s.x + Math.sin(a) * def.km * 1000, z = s.z - Math.cos(a) * def.km * 1000, to = mission.target;
    flight.air(x, Math.max(surfaceAt(x, z), 0) + def.h, z, Math.atan2(to.x - x, -(to.z - z)), 130, 0.55);
    hint(def.tank ? (isTouch ? 'Fly low over the fire and hold the round button' : 'Fly low over the fire and hold Space to drop water') : 'Fly down to the sea and touch the water gently to fill the tank', 7, 'Lower is better: from high up most of the water blows away');
  });
}
function startDrop(def) {
  restart = () => startDrop(def);
  return begin(async () => {
    worldTime(def.time, def.weather);
    await usePlane(def.plane);
    drops.reset();
    mission = new Airdrop(def, drops);
    // come in from the side with the lowest hills
    const s = drops.zone, top = (a, from) => {
      let y = 0;
      for (let k = from; k <= 1; k += 0.05) y = Math.max(y, surfaceAt(s.x + Math.sin(a) * k * def.km * 1000, s.z - Math.cos(a) * k * def.km * 1000));
      return y;
    };
    const a = Array.from({ length: 16 }, (_, i) => rad(i * 22.5)).sort((p, q) => top(p, -0.5) - top(q, -0.5))[0], x = s.x + Math.sin(a) * def.km * 1000, z = s.z - Math.cos(a) * def.km * 1000, y = top(a, 0) + 90;
    flight.air(x, Math.max(y, surfaceAt(s.x, s.z) + def.h), z, a + Math.PI, lerp(spec.slow, spec.fast, spec.cls === 'light' || spec.floats ? 0.55 : 0.32), spec.cls === 'light' || spec.floats ? 0.55 : 0.34);
    hint(isTouch ? 'Fly over the orange smoke and tap the round button' : 'Fly over the orange smoke. Space lets a crate go', 7, 'The ring on the ground shows where it will land. Blue means now');
  });
}
function startShow(def) {
  restart = () => startShow(def);
  return begin(async () => {
    worldTime(def.time);
    await usePlane(def.plane);
    mission = new Airshow(def, stunts);
    const e = takeoffEnd(mission.a), d = clamp(lerp(spec.slow, spec.fast, 0.5) * 9, 700, 2400), x = e.x - e.dx * d, z = e.z - e.dz * d;
    let y = 0;
    for (let k = 0; k <= 1; k += 0.05) y = Math.max(y, surfaceAt(x + e.dx * d * k, z + e.dz * d * k));
    flight.air(x, Math.max(y, mission.a.elev) + 230, z, e.hdg, lerp(spec.slow, spec.fast, 0.5), 0.6);
    hint(isTouch ? 'Tap the smoke button and show them what you can do' : 'Press N for smoke, then show them what you can do', 7, 'Low passes, rolls, loops, knife edge: mix them for more points');
  });
}
// together with somebody else (specials.js)
function startSpecial(def) {
  restart = () => startSpecial(def);
  return begin(async () => {
    worldTime(def.time, def.weather);
    await usePlane(def.plane);
    drops.reset();
    const m = new Special(def, company), s = await m.prepare(game), h = m.hint(isTouch);
    const w = flight.wind.clone();
    flight.air(s.x, s.y, s.z, s.hdg, s.kts, s.throttle);
    flight.wind.copy(w);
    mission = m;
    hint(h[0], 6, h[1]);
  });
}
// the challenge of the day (logbook.js)
async function startDaily(d = daily()) {
  if (busy) return;
  newDay();
  await { race: () => startRace(d.def, d.plane, d.time), landing: () => startLanding(d.def), strike: () => startStrike(d.def), fire: () => startFire(d.def), drop: () => startDrop(d.def), show: () => startShow(d.def), special: () => startSpecial(d.def) }[d.kind]();
  if (mission) mission.daily = d;
  restart = () => startDaily(d);
}
// a chapter of the career (career.js)
async function startCareer(c) {
  if (busy) return;
  await { race: () => startRace(c.def, c.plane, c.time), landing: () => startLanding(c.def), strike: () => startStrike(c.def), fire: () => startFire(c.def), drop: () => startDrop(c.def), show: () => startShow(c.def), special: () => startSpecial(c.def) }[c.kind]();
  if (mission) mission.career = c;
  restart = () => startCareer(c);
}
// a higher pilot rank
function promotion(r) {
  if (r) return; // (told together with the money, below)
  const k = rank();
  if (save.rank !== undefined && k.i > save.rank) toast(`Promoted: ${k.name}`, k.next ? `Next: ${k.next}` : 'There is nothing higher', 'find');
  if (save.rank !== k.i) (save.rank = k.i), store();
}
// new badges: on the bill at the end of a mission (r), or as a message while you fly
function badges(r) {
  promotion(r);
  const list = newBadges(), sum = list.reduce((s, b) => s + b.pay, 0);
  if (!list.length) return;
  if (r) return r.rows.push(...(list.length > 3 ? [[`${list.length} new badges`, sum]] : list.map((b) => ['Badge: ' + b.name, b.pay]))), void (r.total += sum);
  earn(sum);
  toast(list.length > 1 ? `${list.length} new badges` : `Badge: ${list[0].name}`, `${list.length > 1 ? list.slice(0, 3).map((b) => b.name).join(', ') + (list.length > 3 ? ' and more' : '') : list[0].about}   +${money(sum)}`, 'pay');
  sound.chime(6);
}
// finished: r is what ui.result shows
function finish(r) {
  if (mission) mission.over = true;
  if (mission && mission.daily) {
    r.daily = true;
    const n = r.medal >= 0 && winDaily(mission.daily);
    if (n) r.rows.push(['Daily challenge', n]), (r.total += n);
  }
  if (mission && mission.career) {
    r.career = true;
    const got = r.medal >= 0 && complete(mission.career);
    if (got) r.rows.push(...got.rows), (r.total += got.rows.reduce((s, q) => s + q[1], 0)), (r.next = true), (r.gift = got.plane), (r.part = got.part);
    else if (!(r.medal >= 0)) r.need = true;
  }
  if (r.rows) badges(r);
  const before = save.rank ?? rank().i;
  if (r.total) earn(r.total);
  if (rank().i > before) r.rank = rank().name;
  save.rank = rank().i;
  store(true);
  r.ok ? sound.win() : sound.lose();
  if (net.active && r.medal >= 0) net.sendEvent({ k: 'won', a: `${r.title}, ${mission.title}` });
  results(r.medal >= 0 || r.again ? 0.9 : 1.3, r);
}
async function toMenu(screen = 'home') {
  if (busy) return;
  busy = true;
  duel.leave();
  lockMouse(false);
  const first = state === 'loading';
  if (!first) await fade(true);
  try {
    mission = ending = null;
    crashT = 0;
    closeMap();
    setSmoke(false);
    smoke.clear();
    fires.reset();
    rocket.hold = false;
    drops.reset();
    company.reset();
    ghost.clear();
    markers.hide();
    clearTrails();
    if (!canUse(byId[save.plane], airport(save.home))) save.home = 'HLD';
    await usePlane(save.plane);
    worldTime(save.settings.time, save.settings.weather);
    onRunway(airport(save.home));
    model.group.visible = true;
    state = 'menu';
    $('hud').hidden = $('hudc').hidden = true;
    sound.pause('menu');
    place();
    net.setCard(game.card());
    ui.show(screen);
    update(0);
    await settle(first ? 9000 : 2500);
  } finally {
    busy = false;
    if (!first) await fade(false);
  }
}
// the hangar: stand another plane here
async function showPlane(id, paint) {
  if (state !== 'menu') return;
  await usePlane(id, paint);
  if (state !== 'menu') return;
  onRunway(airport(save.home));
  model.group.visible = true;
  place();
}
let timeT = 0;
function previewTime(id, w) {
  clearTimeout(timeT);
  timeT = setTimeout(() => state === 'menu' && worldTime(id, w), 60);
}
function pauseGame() {
  if (state !== 'flying' || busy) return;
  if (mapOpen) return openMap(false);
  state = 'paused';
  sound.pause('silent');
  lockMouse(false);
  ui.show('pause');
  $('hud').hidden = $('hudc').hidden = true;
}
function resume() {
  if (state !== 'paused' && state !== 'result') return;
  // (after a contract you fly on freely, so starting again isn't that contract once more)
  if (state === 'result') restart = () => startFree(save.home, timeNow, 'runway', skyNow);
  state = 'flying';
  lockMouse(true);
  ui.hide();
  $('hud').hidden = $('hudc').hidden = false;
  keys.clear();
  sound.pause(false);
  clock.getDelta();
}

// ---------- once more, please ----------
// back: the menu to return to; r: what it shows
let backTo = null;
function playReplay(screen, r) {
  if (!tape.ready || busy) return;
  backTo = { state, screen, r, crashT, shown: model.group.visible, smoke: smokeOn };
  crashT = 0;
  model.group.visible = true;
  tape.start(flight, size(), Math.max(model.kit.length, model.kit.span * 0.8));
  state = 'replay';
  ui.hide();
  $('replay').hidden = false;
  clearTrails();
  puffs.list.length = 0;
  smoke.clear();
  tape.step(0, flight, company.buddy);
  model.s.gear = flight.gear;
  sound.pause(false);
}
function endReplay() {
  if (state !== 'replay') return;
  tape.stop(flight);
  $('replay').hidden = true;
  state = backTo.state;
  crashT = backTo.crashT;
  setSmoke(backTo.smoke);
  model.group.visible = backTo.shown;
  model.s.gear = flight.gear;
  clearTrails();
  puffs.list.length = 0;
  sound.pause(state === 'paused' ? 'silent' : 'menu');
  place();
  snapCamera();
  if (crashT > 0) camPos.copy(crashAt).add(crashView);
  ui.show(backTo.screen, backTo.r);
}
$('replay-close').onclick = endReplay;
$('replay').onclick = (e) => e.target === $('replay') && endReplay();
// everything stands still, and the camera is yours
function openPhoto() {
  if (state !== 'paused') return;
  state = 'photo';
  photo.start(flight.heading, 0.75);
  photo.time = timeNow;
  photo.sky = skyNow;
  ui.hide();
  photoBar();
  $('photo').hidden = false;
}
function closePhoto() {
  if (state !== 'photo') return;
  worldTime(photo.time, photo.sky);
  $('photo').hidden = true;
  state = 'paused';
  snapCamera();
  ui.show('pause');
}
function photoBar() {
  $('photo-times').innerHTML = Object.entries(TIMES).map(([id, t]) => `<button data-t="${id}" class="${id === timeNow ? 'on' : ''}">${t.name}</button>`).join('');
}
$('photo-times').onclick = (e) => e.target.dataset.t && (worldTime(e.target.dataset.t, skyNow), photoBar());
$('photo-fov').oninput = (e) => (photo.fov = +e.target.value);
$('photo-tilt').oninput = (e) => (photo.tilt = +e.target.value);
$('photo-close').onclick = closePhoto;
$('photo-take').onclick = () => {
  updateCamera(0);
  // (at least as sharp as a big screen, whatever the window is like)
  picture.scale = 1;
  renderer.setPixelRatio(clamp(Math.max(devicePixelRatio || 1, 1920 / innerWidth), 1, 3));
  resize();
  draw(0);
  film.present(0, camera, atmo.rt.depthTexture);
  renderer.domElement.toBlob((b) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = `JetVibe ${byId[spec.id].name.replace(/[^\w -]/g, '-')} ${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 9000);
  }, 'image/png');
  applySharpness();
  resize();
  draw(0);
  film.present(0, camera, atmo.rt.depthTexture);
  sound.shutter();
  $('flash').classList.remove('on');
  void $('flash').offsetWidth;
  $('flash').classList.add('on');
};

// ---------- on the carrier ----------
// the hook has caught cable k (0 to 3)
function trap(k) {
  save.traps = (save.traps || 0) + 1;
  sound.trap();
  shake = 5;
  trapped = 0;
}
let trapped = 0; // 0: just stopped, 1: the throttle is back, so more throttle means you want to leave
async function deckCrew() {
  if (busy) return;
  busy = true;
  await fade(true);
  scenery.carrier.load(flight);
  puffs.list.length = scenery.carrier.steam = 0;
  trapped = 0;
  clearTrails();
  place();
  snapCamera();
  await wait(350);
  clock.getDelta();
  busy = false;
  keys.clear();
  startHint();
  await fade(false);
}

// ---------- messages ----------
let hintNext = '';
function hint(text, secs = 2.4, then = '') {
  $('hint').textContent = text;
  hintT = secs;
  hintNext = then;
}
function toast(title, sub = '', kind = '') {
  const t = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span');
  t.className = 'toast ' + kind;
  b.textContent = title;
  s.textContent = sub;
  t.append(b, s);
  $('toasts').append(t);
  while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  setTimeout(() => t.remove(), 3600);
}

// ---------- controls ----------
const keys = new Set(), touch = { pitch: 0, roll: 0, throttle: null };
let thrButton = 0;
for (const [id, dir] of [['thr-up', 1], ['thr-down', -1]]) {
  const b = $(id), stop = () => (thrButton === dir && (thrButton = 0), b.classList.remove('on'));
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    thrButton = dir;
    b.classList.add('on');
  });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, stop);
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}
addEventListener('keydown', (e) => {
  if (e.target.matches && e.target.matches('input:not([type=checkbox]):not([type=range])')) {
    if (e.code === 'Enter') ui.el.querySelector($('cd') === e.target ? '[data-do=join]' : '[data-do=create]')?.click();
    return;
  }
  keys.add(e.code);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code) && state === 'flying') e.preventDefault();
  if (e.repeat) return;
  const k = e.code;
  if (k === 'Escape' && performance.now() - mouse.lost < 400) return; // (Esc has just freed the mouse, and that paused the game)
  if (k === 'Escape' || k === 'KeyP') {
    if (state === 'flying') pauseGame();
    else if (state === 'paused') ui.screen === 'pause' ? resume() : ui.show('pause');
    else if (state === 'replay') endReplay();
    else if (state === 'photo') closePhoto();
    else if (state === 'menu' && ui.screen !== 'home') ui.show('home');
  }
  if (k === 'KeyM') toggleSound();
  if (state === 'menu' && ui.screen !== 'home') return;
  if (k === 'KeyG') setQuality(quality >= QUALITY.length ? 1 : quality + 1);
  if (k === 'KeyR') toggleRecording();
  if (state !== 'flying') return;
  if (k === 'Tab') openMap(!mapOpen);
  if (k === 'KeyC') setView((view + 1) % VIEWS.length);
  if (k === 'KeyB') setView(view === 2 ? 0 : 2);
  if (k === 'KeyV') freeMouse();
  if (k === 'KeyF') landHere();
  if (k === 'KeyN') toggleSmoke();
  if (k === 'KeyT') nextWeapon();
  if (k === 'Space') fire();
  if (k === 'KeyH') (hidden = !hidden), ($('hud').style.opacity = hidden ? 0 : 1);
  if (k === 'KeyJ') toggleHover();
  if (k === 'KeyL' && !spec.fixedGear && !flight.onGround) {
    flight.manualGear = flight.gear > 0.5 ? 0 : 1;
    hint(flight.manualGear ? 'Gear down' : 'Gear up');
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
document.addEventListener('visibilitychange', () => document.hidden && state === 'flying' && !mapOpen && !net.active && !recorder.active && !busy && pauseGame());
// (Ctrl is the throttle and W the nose: Ctrl + W must not close the game in the middle of a flight)
addEventListener('beforeunload', (e) => state === 'flying' && !flight.onGround && e.preventDefault());
const down = (...c) => c.some((k) => keys.has(k));
function readInput() {
  if (game.auto) return game.auto; // (used for testing)
  if (mapOpen && !net.active) return { pitch: 0, roll: 0, yaw: 0, throttle: 0 };
  let pitch = (down('KeyW', 'ArrowUp') ? 1 : 0) - (down('KeyS', 'ArrowDown') ? 1 : 0);
  const fwd = pitch + (save.settings.invert ? -touch.pitch : touch.pitch); // (hovering: always this way round)
  if (save.settings.invert) pitch = -pitch;
  pitch += touch.pitch;
  const roll = (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0) + touch.roll;
  const yaw = (down('KeyE') ? 1 : 0) - (down('KeyQ') ? 1 : 0);
  let throttle = (down('ShiftLeft', 'ShiftRight', 'KeyX') ? 1 : 0) - (down('ControlLeft', 'ControlRight', 'KeyZ') ? 1 : 0) + thrButton;
  if (throttle) touch.throttle = null;
  if (touch.throttle !== null) (flight.throttle = touch.throttle), (throttle = 0), (touch.throttle = null);
  return { fwd: clamp(fwd, -1, 1), pitch: clamp(pitch, -1, 1), roll: clamp(roll, -1, 1), yaw, throttle: clamp(throttle, -1, 1) };
}
// the F-35B and the V-22: stop in the air, or fly on
function toggleHover() {
  if (!spec.vtol || crashT > 0 || busy || mapOpen) return;
  const f = flight;
  if (f.hover && f.onGround) return (f.hover = null), hint(spec.tilt ? 'Wheels on the ground, rotors forward' : 'Wheels on the ground, nozzle back');
  if (f.hover && !f.hover.out) return leaveHover(f), sound.gearMove(), hint('Flying on', 2);
  if (!f.hover && f.speed > LIMIT) return hint(`Slow down below ${LIMIT} kts first`, 3);
  if (f.hover) f.hover.out = false;
  else startHover(f);
  if (f.onGround) scenery.carrier.free();
  sound.gearMove();
  hint(HOVER_KEYS(), 7, `${isTouch ? 'The hover button' : 'J'} makes it fly on`);
}
function setupTouch() {
  $('touch').hidden = false;
  $('hud').classList.add('has-touch');
  const stick = $('stick'), knob = $('stick-knob');
  let id = null;
  const move = (e) => {
    const r = stick.getBoundingClientRect(), R = r.width / 2;
    let dx = (e.clientX - r.left - R) / R, dy = (e.clientY - r.top - R) / R;
    const len = Math.hypot(dx, dy);
    if (len > 1) (dx /= len), (dy /= len);
    knob.style.transform = `translate(${dx * R * 0.6}px, ${dy * R * 0.6}px)`;
    touch.roll = dx * Math.abs(dx) * 0.6 + dx * 0.4;
    touch.pitch = save.settings.invert ? dy : -dy; // drag up = nose up (or down, with flight-sim controls)
  };
  stick.addEventListener('pointerdown', (e) => ((id = e.pointerId), stick.setPointerCapture(id), move(e)));
  stick.addEventListener('pointermove', (e) => e.pointerId === id && move(e));
  for (const n of ['pointerup', 'pointercancel']) stick.addEventListener(n, (e) => {
    if (e.pointerId !== id) return;
    id = null;
    touch.roll = touch.pitch = 0;
    knob.style.transform = '';
  });
}
// the throttle meter is also a slider
{
  const thr = $('throttle'), set = (e) => {
    const r = thr.getBoundingClientRect();
    touch.throttle = clamp(1 - (e.clientY - r.top - 6) / (r.height - 12), 0, 1);
  };
  thr.style.pointerEvents = 'auto';
  thr.addEventListener('pointerdown', (e) => (thr.setPointerCapture(e.pointerId), set(e)));
  thr.addEventListener('pointermove', (e) => e.buttons && set(e));
}
// ---------- the mouse ----------
// While flying it's locked to the game: moving it looks around. V frees it (for the buttons on the
// screen) and locks it again. Esc frees it too, and pauses.
const mouse = { free: false, want: false, lost: -9999 }, canvas = $('game'), locked = () => document.pointerLockElement === canvas;
async function lockMouse(on, again = true) {
  if (isTouch || !canvas.requestPointerLock) return;
  if (!on) return (mouse.want = false), void (locked() && document.exitPointerLock());
  if (mouse.free || locked()) return;
  mouse.want = true;
  try {
    await canvas.requestPointerLock();
  } catch (e) {
    // (right after Esc the browser wants a moment)
    if (again) setTimeout(() => mouse.want && lockMouse(true, false), 1300);
    else if (state === 'flying' && hintT <= 0) hint('Click the picture to lock the mouse', 4);
  }
}
document.addEventListener('pointerlockchange', () => {
  if (locked()) return (look.held = false), void (mouse.want || document.exitPointerLock());
  if (!mouse.want) return;
  mouse.want = false;
  mouse.lost = performance.now();
  if (state === 'flying' && !mapOpen) pauseGame();
});
function freeMouse() {
  if (isTouch) return;
  mouse.free = locked() || mouse.want;
  lockMouse(!mouse.free);
  hint(mouse.free ? 'Mouse free. V locks it again' : 'Mouse locked. Move it to look around', 3);
}
// moving the locked mouse, or dragging on the picture: look around
const look = { yaw: 0, pitch: 0, held: false, t: 0 }, orbit = { a: 0.75, up: 0.16, zoom: 1, t: 9 };
canvas.addEventListener('pointerdown', (e) => {
  if (locked()) return;
  look.held = e.pointerId;
  canvas.setPointerCapture(e.pointerId);
  if (state === 'flying' && e.pointerType === 'mouse') lockMouse(true);
});
canvas.addEventListener('pointermove', (e) => {
  const lock = locked();
  if (!lock && look.held !== e.pointerId) return;
  if (lock && (state !== 'flying' || busy || Math.abs(e.movementX) + Math.abs(e.movementY) > 400)) return; // (browsers sometimes send one huge jump)
  const k = (3.4 / Math.min(innerWidth, innerHeight)) * (lock ? 0.45 : 1);
  if (state === 'photo') photo.drag(e.movementX, e.movementY, e.buttons === 2 || e.shiftKey);
  else if (state === 'menu') (orbit.a -= e.movementX * k), (orbit.up = clamp(orbit.up + e.movementY * k * 0.6, 0.02, 1.1)), (orbit.t = 0);
  else (look.yaw = clamp(look.yaw - e.movementX * k, -Math.PI, Math.PI)), (look.pitch = clamp(look.pitch - e.movementY * k, -1.2, 1.2)), (look.t = 0);
});
for (const n of ['pointerup', 'pointercancel']) $('game').addEventListener(n, () => (look.held = false));
addEventListener('wheel', (e) => {
  if (e.target !== $('game')) return;
  if (state === 'photo') photo.scroll(e.deltaY);
  else if (state === 'menu') orbit.zoom = clamp(orbit.zoom * Math.exp(e.deltaY * 0.0008), 0.65, 1.8);
  else if (state === 'flying') zoom = clamp(zoom * Math.exp(e.deltaY * 0.0008), 0.6, 2.4);
}, { passive: true });
function soundIcon() {
  $('btn-sound').classList.toggle('off', sound.muted);
}
let oldVolume = 0.8;
function toggleSound() {
  if (sound.muted) save.settings.volume = oldVolume || 0.8;
  else (oldVolume = save.settings.volume), (save.settings.volume = 0);
  store();
  sound.setVolume();
  soundIcon();
}
$('btn-sound').onclick = toggleSound;
$('btn-pause').onclick = pauseGame;
$('btn-land').onclick = () => landHere();
$('btn-smoke').onclick = () => toggleSmoke();
$('btn-hover').onclick = () => toggleHover();
$('btn-cam').onclick = () => setView((view + 1) % VIEWS.length);
$('btn-map').onclick = $('mini').onclick = () => openMap(true);
$('map-close').onclick = () => openMap(false);
$('map-clear').onclick = () => ((waypoint = null), drawBigMap());

// ---------- airshow smoke ----------
function setSmoke(on) {
  smokeOn = on;
  $('btn-smoke').classList.toggle('on', on);
}
function toggleSmoke() {
  if (state !== 'flying' || crashT > 0) return;
  setSmoke(!smokeOn);
  hint(smokeOn ? `${SMOKES[smokeKind(save.smoke)].name} smoke on` : 'Smoke off', 2.4);
}

// ---------- map ----------
const miniMap = new MiniMap($('mini-map'));
let bigMap = null;
function openMap(on) {
  if (state !== 'flying') return;
  mapOpen = on;
  $('mapview').hidden = !on;
  if (state === 'flying') sound.pause(on && !net.active ? 'silent' : false);
  lockMouse(!on);
  if (!on) return clock.getDelta();
  bigMap ||= new BigMap($('big-map'), (x, z) => {
    if (mission) return;
    const h = PADS.find((q) => Math.hypot(q.x - x, q.z - z) < 900);
    if (h) return (waypoint = { x: h.x, z: h.z, y: h.y, label: h.name }), drawBigMap();
    const w = DOCKS.find((q) => Math.hypot(q.ex - x, q.ez - z) < 900);
    if (w) return (waypoint = { x: w.ex, z: w.ez, y: 2, label: w.name, dock: w }), drawBigMap();
    const a = PLACES.find((q) => Math.hypot(q.x - x, q.z - z) < 1800), r = !a && RANGES.find((q) => Math.hypot(q.x - x, q.z - z) < 1500);
    if (r) return (waypoint = { x: r.x, z: r.z, y: surfaceAt(r.x, r.z) + 60, label: r.name }), drawBigMap();
    waypoint = a ? { x: a.x, z: a.z, y: a.elev, label: a.id, airport: a } : { x, z, y: surfaceAt(x, z) + 40, label: 'Waypoint' };
    drawBigMap();
  });
  bigMap.zoom = Math.max(bigMap.zoom, innerWidth / innerHeight > 1 ? 1 : 1.6);
  $('map-tip').textContent = mission ? 'Your route is marked in orange. Scroll to zoom, drag to move.' : 'Click anywhere to set a waypoint, or an airport to be guided in. Scroll to zoom, drag to move.';
  drawBigMap();
}
const lost = (r) => (!balloons || (mission && mission.type !== 'contract') ? [] : balloons.left().filter((b) => Math.hypot(b.home.x - flight.pos.x, b.home.z - flight.pos.z) < r));
const friends = () => [...(mission && mission.type === 'special' && mission.stage !== 'find' && company.buddy.model ? [{ x: company.buddy.pos.x, z: company.buddy.pos.z, hdg: company.buddy.hdg, color: '#ffd08a' }] : []), ...others.list().filter((o) => performance.now() - o.last < 6000).map((o) => ({ x: o.pos.x, z: o.pos.z, hdg: hdgOf(o.quat), color: o.color, name: o.name })), ...(traffic ? traffic.list.map((t) => ({ x: t.m.group.position.x, z: t.m.group.position.z, hdg: t.hdg || 0, color: 'rgba(226,234,240,0.75)' })) : [])];
const hdgOf = (q) => ((t1.set(0, 0, -1).applyQuaternion(q)), Math.atan2(t1.x, -t1.z));
function drawBigMap() {
  $('map-clear').hidden = !waypoint || !!mission;
  const t = target();
  bigMap.draw({ pos: flight.pos, hdg: flight.heading, waypoint: t || null, others: friends(), gates: mission && mission.gates, area: mission && mission.area, sel: t && t.airport && t.airport.id, balloons: lost(balloons && balloons.left().length <= 10 ? 1e6 : 7000) });
}
// free flight: the first time on every helipad pays extra
function padVisit(G) {
  const been = (save.pads ||= []), first = !been.includes(G.pad.id), pay = Math.round((spec.pay * 260 * G.score) / 100 / 10) * 10 + (first ? 4000 : 0);
  if (first) been.push(G.pad.id), sound.chime(5);
  earn(pay);
  toast(first ? G.pad.name : G.name, `${G.name}, ${G.score} points${first ? `, helipad ${been.length} of ${PADS.length}` : ''}   +${money(pay)}`, 'pay');
}
// free flight: tied up at a dock. Somebody always has something for you to take along
let tied = '', splash = 60;
function dockVisit(d) {
  const been = (save.docks ||= []), first = !been.includes(d.id), pay = Math.round((spec.pay * 260 * splash) / 100 / 10) * 10 + (first ? 3000 : 0);
  if (first) been.push(d.id), sound.chime(5);
  if (waypoint && waypoint.dock === d) waypoint = null;
  earn(pay);
  toast(d.name, `${first ? `Dock ${been.length} of ${DOCKS.length}` : 'Mail handed over'}   +${money(pay)}`, 'pay');
}
// what the hover display points at: the target, or the nearest pad
function padGoal() {
  const t = target(), p = flight.pos;
  if (t && Math.hypot(t.x - p.x, t.z - p.z) < 400) return t;
  const n = PADS.find((q) => Math.hypot(q.x - p.x, q.z - p.z) < 400);
  return n ? { x: n.x, y: n.y, z: n.z } : { none: true };
}
// (over the range the targets have their own marks)
const atRange = () => weapons.near9?.length > 0 && !target()?.airport && RANGES.some((r) => target() && target().label === r.name && Math.hypot(r.x - flight.pos.x, r.z - flight.pos.z) < 7000);
const target = () => (mission && !mission.over ? mission.target : waypoint || fires.goal() || drops.goal() || events.goal() || (spec.glider && !flight.onGround && !flight.tow ? soaring.goal(flight) : null));
const atZone = () => drops.near.length > 0 && !target()?.airport && drops.zone;
// Space or the Fire button: the practice bombs
function fire() {
  if (spec.tank && crashT <= 0 && !mapOpen && !busy) return void (fires.water > 0 ? flight.onGround && hint('Take off first') : hint('Tank empty. Fly low over the sea and touch the water', 4));
  if (crashT > 0 || mapOpen || busy) return;
  if (drops.has) {
    const no = drops.fire(game);
    return void (no && hint(no, 2.2));
  }
  if (!spec.arms) return;
  const had = weapons.now.n, no = weapons.fire(game);
  if (no) hint(no, 2.2);
  // the first few times: it lands behind you
  else if (weapons.now.n < had && !mission && (save.bombHints || 0) < 3) (save.bombHints = (save.bombHints || 0) + 1), hint('Bomb away. It lands behind you', 5, isTouch ? 'Drag on the picture to look back' : 'Move the mouse to the side to look back');
}
function nextWeapon() {
  if (!spec.arms) return;
  if (weapons.switchTo()) hint(ARMS[weapons.now.kind].name, 1.6);
}
const trigger = { held: false };
{
  const b = $('btn-fire'), stop = () => ((trigger.held = false), b.classList.remove('on'));
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    trigger.held = true;
    b.classList.add('on');
    fire();
  });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, stop);
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  $('btn-arm').onclick = nextWeapon;
}
// F: show the way to the nearest runway this plane can use (F again: never mind)
let offered = false;
function landHere() {
  if (state !== 'flying' || crashT > 0) return;
  if (flight.dead && !spec.glider) return hint('No engine: glide to the orange mark', 3);
  if (mission) return hint(mission.type === 'race' ? 'Finish the race first' : mission.type === 'show' ? 'Finish the show first' : mission.type === 'fire' ? 'Put out the fire first' : mission.type === 'drop' ? 'Deliver the crates first' : mission.type === 'special' ? 'Finish this flight first' : target()?.airport ? `The guide is taking you to ${airport(target().label).name}` : `First: ${target()?.label || 'fill the tank'}`, 3);
  if (waypoint && waypoint.airport) return (waypoint = null), landing.reset(), hint('Landing guide off');
  const n = landing.nearest(flight, spec);
  if (!n || (flight.onGround && flight.speed < 30)) return hint('Take off first, then press F to be guided back down', 3);
  waypoint = { x: n.a.x, z: n.a.z, y: n.a.elev, label: n.a.id, airport: n.a };
  toast(`Landing at ${n.a.name}`, 'Do what it says at the bottom of the screen', 'find');
}
// what the landing helper and the blue frames go for this moment
function guideLanding(dt) {
  const m = mission && !mission.over ? mission : null, t = target();
  if (m && (m.type === 'race' || m.type === 'fire' || m.type === 'drop' || m.type === 'show' || m.type === 'special' || (flight.dead && !spec.glider && !flight.onGround))) return landing.reset();
  if (flight.hover) return landing.reset();
  landing.update(dt, flight, spec, t && t.airport ? t.airport : null, m && m.type === 'landing' ? (m.e ||= m.end(spec)) : null);
  if (m || waypoint || offered || flight.onGround || flight.airTime < 30 || flight.height > 900 || flight.speed > spec.approach * 1.7 || landing.end || hintT > 0) return;
  const n = landing.nearest(flight, spec);
  if (n && n.d < 7000) (offered = true), hint(isTouch ? 'Want to land? Tap the runway button' : 'Want to land? Press F and follow the guide', 6);
}

// ---------- cameras ----------
const VIEWS = ['Chase view', 'Far view', 'Cockpit', 'Wing view', 'Fly-by'];
let view = save.settings.camera || 0, zoom = 1, shake = 0;
const camPos = V(), camUp = new THREE.Vector3(0, 1, 0), t1 = V(), t2 = V(), t3 = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0);
const fly = { p: V(), t: 0 };
function setView(i) {
  view = i;
  save.settings.camera = i;
  store();
  look.yaw = look.pitch = 0;
  fly.t = 0;
  snapCamera();
  hint(VIEWS[view]);
}
const size = () => Math.max(0.6, Math.max(model.kit.length, model.kit.span * 0.85) / 18);
function chase(out) {
  const k = size(), far = view === 1 ? 2.1 : 1;
  return out.set(0, 4.2 * k ** 0.92 * (far > 1 ? 2 : 1) * (spec.high || 1), 17 * k ** 0.95 * far * zoom);
}
function snapCamera() {
  camPos.copy(chase(t1).applyQuaternion(flight.quat).add(flight.pos));
  camUp.copy(UP);
  camera.near = 3;
  film.prevCam.valid = false;
}
function updateCamera(dt) {
  const q = model.group.quaternion, p = flight.pos, k = size();
  let fov = 60;
  camera.near = 3;
  if (tape.on) {
    fov = tape.shoot(camera, p);
    camera.near = Math.min(3, 0.5 + size());
    if (tape.cut) film.prevCam.valid = false;
  } else if (state === 'photo') {
    fov = photo.shoot(camera, p, Math.max(model.kit.length, model.kit.span * 0.8));
    camera.near = 0.8;
  } else if (state === 'menu') {
    orbit.t += dt;
    if (orbit.t > 4) orbit.a += dt * 0.05;
    const L = Math.max(model.kit.length, model.kit.span * 0.95), d = (0.83 + (room < 0.45 ? 0.8 : 0.74) / (0.768 * camera.aspect * room)) * L * orbit.zoom, h = flight.hdg + orbit.a;
    const c = Math.cos(orbit.up);
    camera.position.set(p.x + Math.sin(h) * d * c, p.y + Math.sin(orbit.up) * d + L * 0.02, p.z - Math.cos(h) * d * c);
    camera.position.y = Math.max(camera.position.y, surfaceAt(camera.position.x, camera.position.z) + 1.3);
    camera.up.copy(UP);
    camera.lookAt(p.x, p.y + L * 0.035, p.z);
    fov = 42;
  } else if (crashT > 0) {
    // back off and watch
    camPos.lerp(t1.copy(crashAt).add(crashView), 1 - Math.exp(-2.5 * dt));
    camPos.y = Math.max(camPos.y, surfaceAt(camPos.x, camPos.z) + 5);
    camera.position.copy(camPos);
    camera.up.copy(UP);
    camera.lookAt(crashAt);
  } else if (view === 2) {
    // from the pilot's seat
    camera.position.copy(model.spot('eye', t1));
    camera.quaternion.copy(q).multiply(q1.setFromAxisAngle(UP, look.yaw)).multiply(q2.setFromAxisAngle(RIGHT, look.pitch - 0.085));
    fov = 68;
  } else if (view === 3) {
    const sp = model.kit.span, L = model.kit.length;
    t1.set(sp * 0.16 + 1.4, L * 0.075 + 1.2, L * 0.24 + 1).multiplyScalar(zoom).applyQuaternion(q).add(p);
    camera.position.copy(t1);
    camera.quaternion.copy(q).multiply(q1.setFromAxisAngle(UP, -0.5 + look.yaw)).multiply(q2.setFromAxisAngle(RIGHT, -0.08 + look.pitch));
    fov = 66;
  } else if (view === 4) {
    // a spot beside the way ahead that the plane roars past
    fly.t -= dt;
    const d = fly.p.distanceTo(p), v = Math.max(20, flight.vel.length());
    if (fly.t <= 0 || d > v * 5 + 140 * k) {
      const f = flight.forward(t1).setY(clamp(t1.y, -0.3, 0.3)).normalize(), side = Math.random() < 0.5 ? -1 : 1;
      fly.p.copy(p).addScaledVector(f, v * 2.6 + 40 * k).addScaledVector(t2.crossVectors(f, UP).normalize(), side * (12 + 14 * k));
      fly.p.y += (Math.random() * 14 - 4) * k;
      fly.p.y = Math.max(fly.p.y, surfaceAt(fly.p.x, fly.p.z) + 2.2);
      fly.t = 9;
      film.prevCam.valid = false;
    }
    camera.position.copy(fly.p);
    camera.up.copy(UP);
    camera.lookAt(p);
    fov = clamp((Math.atan((Math.max(model.kit.length, model.kit.span) * 1.5) / Math.max(20, d)) * 360) / Math.PI, 5, 62);
  } else {
    const base = flight.quat, off = chase(t1), low = (mission && mission.look) || 0; // (a load on a rope: further back, and looking down at it)
    if (low) (off.y *= 1 + low * 0.7), (off.z *= 1 + low * 0.5);
    if (look.yaw || look.pitch) {
      off.applyQuaternion(q1.setFromAxisAngle(RIGHT, look.pitch * 0.9)).applyQuaternion(q1.setFromAxisAngle(UP, look.yaw));
    }
    const back = off.length(), want = off.applyQuaternion(base).add(p), v = flight.speed * KTS, s = 1 - Math.exp(-7 * dt);
    // the faster, the further it falls behind (but never too far)
    camPos.addScaledVector(flight.vel, dt * Math.max(0, 1 - (0.8 * back * 7) / Math.max(1, v)));
    camPos.lerp(want, look.yaw || look.pitch ? Math.min(1, s * 2.5) : s);
    if (camPos.distanceTo(p) > back * 4 + 260) camPos.copy(want);
    camPos.y = Math.max(camPos.y, surfaceAt(camPos.x, camPos.z) + 1.6);
    const ahead = 22 * k * (Math.cos(look.yaw) > 0.4 && Math.abs(look.pitch) < 0.7 ? 1 : 0);
    t2.set(0, 1.5 * k, -ahead * (1 - low * 0.7)).applyQuaternion(base).add(p);
    t2.y -= low * 10;
    camUp.lerp(t3.set(0, 1, 0).applyQuaternion(base).lerp(UP, 0.45), 1 - Math.exp(-3 * dt)).normalize();
    camera.position.copy(camPos);
    camera.up.copy(camUp);
    camera.lookAt(t2);
    fov = 60 + clamp((flight.speed / spec.fast - 0.42) * 26, 0, 15);
  }
  if (state === 'flying' && crashT <= 0) {
    // a little shaking: wheels on the runway, afterburner, a stall
    const want = (flight.onGround ? Math.min(1, flight.speed / 150) * 0.35 + (flight.bump || 0) * 1.4 : weather.rough * 0.5) + (flight.stalling ? 0.9 : 0) + model.s.fire * 0.12;
    shake += (want - shake) * Math.min(1, dt * 6);
    if (shake > 0.01) {
      const a = 0.0016 * shake, t = performance.now() / 1000;
      camera.quaternion.multiply(q1.setFromAxisAngle(RIGHT, Math.sin(t * 57) * a + Math.sin(t * 91) * a * 0.6)).multiply(q1.setFromAxisAngle(UP, Math.sin(t * 73) * a));
    }
    look.t += dt;
    if (!look.held && look.t > 1.6) (look.yaw *= Math.exp(-4 * dt)), (look.pitch *= Math.exp(-4 * dt)), Math.abs(look.yaw) + Math.abs(look.pitch) < 0.01 && (look.yaw = look.pitch = 0);
  }
  if (view === 3 || state === 'menu') camera.near = 1.2;
  const f = tape.on || state === 'photo' || state === 'menu' || view === 4 || view === 2 ? fov : camera.fov + (fov - camera.fov) * (1 - Math.exp(-5 * dt));
  camera.fov = innerHeight > innerWidth ? Math.min(88, f * 1.25) : f;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

// ---------- effects behind the plane ----------
function clearTrails() {
  for (const r of [...tips, ...trails]) r.clear();
}
function updateTrails(dt) {
  const f = flight, on = !f.onGround && crashT <= 0, fast = f.speed / spec.fast;
  const pull = on ? clamp((Math.abs(f.g) - 2.6) / 4, 0, 1) * 0.75 + clamp((fast - 0.92) / 0.12, 0, 1) * 0.25 : 0;
  const high = on && !['light', 'stunt', 'warbird'].includes(spec.cls) ? clamp((f.pos.y - 2300) / 500, 0, 1) * 0.55 : 0, k = size();
  tips.forEach((r, i) => r.update(dt, model.spot(i ? 'tip_R' : 'tip_L', t1), pull, 0.06 + 0.05 * k, 0.12, 1.5, camera));
  const names = Object.keys(model.kit.spots).filter((n) => n.startsWith('exhaust'));
  trails.forEach((r, i) => r.update(dt, names.length ? model.spot(names[i ? names.length - 1 : 0], t1) : t1.copy(f.pos), light.night ? high * 0.045 : high, 0.7 * Math.sqrt(k), 0.55, 9, camera, 30));
}

// ---------- a crash ----------
const WHY = { ship: 'Hit the ship', water: 'Into the water', gear: 'The wheels were still up', hard: 'Came down too hard', angle: 'Hit the ground at a bad angle', fast: 'Touched down far too fast', ground: 'Hit the ground', object: 'Hit an obstacle', rocket: 'Into the rocket', shore: 'Ran onto the shore', plane: 'Hit another plane', trees: 'Into the trees' };
function crash(why) {
  if (crashT > 0) return;
  if (why === 'ground' && onShip(flight.pos.x, flight.pos.z)) why = 'ship';
  const water = why === 'water';
  crashAt.copy(flight.pos);
  crashAt.y = Math.max(crashAt.y, surfaceAt(crashAt.x, crashAt.z) + 1);
  puffs.explode(crashAt, water, model.kit.length / 18);
  tape.boom(water, model.kit.length / 18);
  water ? sound.splash() : sound.boom();
  crashView.copy(camera.position).sub(flight.pos).setY(0);
  if (crashView.lengthSq() < 1) crashView.set(0, 0, 1);
  crashView.setLength(45 * size() ** 0.7).setY(22 * size() ** 0.7);
  camPos.copy(camera.position);
  crashT = mission && !mission.duel ? 2 : 2.6;
  model.group.visible = false;
  save.crashes++;
  stunts.reset();
  store();
  net.sendEvent({ k: 'boom', n: water ? 1 : 0 });
  toast(WHY[why] || 'Crashed', mission && !mission.duel ? '' : 'A new plane is on its way', 'bad');
  if (mission && !mission.duel) {
    mission.over = true;
    results(1.9, { title: 'Crashed', sub: `${mission.title}: ${(WHY[why] || '').toLowerCase()}`, crash: true, daily: !!mission.daily, career: !!mission.career });
  }
}
// in a race with friends: on again from the last gate
function rejoin() {
  const m = mission, q = m.gates[Math.min(m.i, m.gates.length - 1)], p = m.gates[Math.max(0, m.i - 1)], back = m.i ? 0 : 900;
  const h = m.i ? Math.atan2(q.x - p.x, -(q.z - p.z)) : p.hdg, x = p.x - Math.sin(h) * back, z = p.z + Math.cos(h) * back;
  flight.air(x, Math.max(p.y, surfaceAt(x, z) + 45), z, h, Math.min(spec.fast * 0.6, m.def.top * 0.8), 0.6);
  m.prev.set(0, 0, 0);
  model.group.visible = true;
  model.s.gear = flight.gear;
  clearTrails();
  place();
  snapCamera();
  called = 9;
}
function respawn() {
  if (mission && mission.duel) return rejoin();
  // back in the air, a bit further back and high enough
  const h = flight.heading || 0;
  let best = null, bd = -1;
  for (let i = 0; i < 24; i++) {
    const a = h + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (Math.PI / 12);
    let d = 0, top = 0;
    for (; d < 5000; d += 100) (top = Math.max(top, surfaceAt(crashAt.x + Math.sin(a) * d, crashAt.z - Math.cos(a) * d)));
    const s = -top - Math.abs(i) * 6;
    if (!best || s > bd) (bd = s), (best = { a, top });
  }
  flight.air(crashAt.x, Math.max(best.top * 0.6, surfaceAt(crashAt.x, crashAt.z)) + 320, crashAt.z, best.a, lerp(spec.slow, spec.fast, 0.45), 0.6);
  model.group.visible = true;
  model.s.gear = flight.gear;
  clearTrails();
  place();
  snapCamera();
  called = 9;
}
const probe = V();
function collisions(dt) {
  const f = flight, p = f.pos, sp = model.kit.span, L = model.kit.length;
  if (bridge.hitsPath(p, f.vel, dt)) return 'object';
  const o = scenery.hits(p, Math.min(4, sp * 0.1), 1.6);
  if (o) return 'object';
  if (parked.hits(p, Math.min(7, L * 0.18)) || traffic.hits(p, 5) || company.buddy.hits(p, 1.2 + L * 0.03)) return 'plane';
  if (rocket.hits(p, Math.min(5, 1 + sp * 0.09))) return 'rocket';
  if (f.onGround) return f.speed > 25 && !pavedAt(p.x, p.z) && treesAt(p.x, p.z) > 0.55 ? 'trees' : null;
  // the wing tips, the nose and the tail
  for (const [x, z] of [[sp * 0.47, L * 0.08], [-sp * 0.47, L * 0.08], [0, -L * 0.45], [0, L * 0.45]]) {
    probe.set(x, 0, z).applyQuaternion(f.quat).add(p);
    if (f.height > 0 && probe.y < surfaceAt(probe.x, probe.z) - (f.height < 6 ? 2.5 : 0.3)) return onShip(probe.x, probe.z) ? 'ship' : heightAt(probe.x, probe.z) <= 0 ? 'water' : 'ground';
    if (sp > 20 && scenery.solids.hits(probe, 1, 1)) return 'object';
  }
  return null;
}

// ---------- every frame ----------
let soared = 1e9, badgeT = 4, warning = '', called = 9, alarmT = 0, sendT = 0, gearWas = 1;
const CALLS = [500, 200, 100, 50, 40, 30, 20, 10];
function callouts(agl) {
  // heights read out on the way down to a runway
  const ft = agl * 3.281;
  while (called < CALLS.length && ft < CALLS[called]) {
    if (called === CALLS.length - 1 || ft > CALLS[called + 1]) sound.say(String(CALLS[called]), true);
    called++;
  }
}
function place() {
  const g = model.group;
  g.position.copy(flight.pos);
  g.quaternion.copy(flight.quat);
  if (flight.aoa) g.quaternion.multiply(q1.setFromAxisAngle(RIGHT, flight.aoa));
  g.updateMatrixWorld();
}
function fly1(dt) {
  sinceStart += dt;
  if (ending && (ending.t -= dt) <= 0) return ending.show();
  if (crashT > 0) {
    crashT -= dt;
    if (crashT <= 0 && (!mission || (mission.duel && !mission.over)) && state === 'flying') respawn();
    else if (crashT <= 0) crashT = 0.01;
    return;
  }
  if (duel.held) return; // (waiting for the start)
  let input = readInput();
  const old = t3.copy(flight.pos);
  guideLanding(dt);
  flight.easy = save.settings.assist;
  if (waypoint && !waypoint.airport && flight.hover && Math.hypot(waypoint.x - flight.pos.x, waypoint.z - flight.pos.z) < 12 && flight.onGround) waypoint = null;
  if (spec.hull || spec.floats) flight.toRunway = !(mission && mission.type === 'fire') && (!!landing.end || AIRPORTS.some((a) => Math.hypot(a.x - flight.pos.x, a.z - flight.pos.z) < a.len * 0.5 + 1200));
  fires.pour = !!spec.tank && !mapOpen && (trigger.held || keys.has('Space'));
  if (save.settings.assist && !flight.hover) input = landing.help(dt, flight, spec, input, flight.dead ? 0 : mission && mission.type === 'landing' && mission.def.stars > 2 ? 0.6 : 1);
  flight.step(dt, input);
  if (spec.arms && weapons.now && ARMS[weapons.now.kind].hold && (trigger.held || (keys.has('Space') && !mapOpen))) weapons.fire(game);
  // the edge of the map: turn back gently
  const edge = Math.max(Math.abs(flight.pos.x), Math.abs(flight.pos.z)) - (MAP_HALF - 1500);
  if (edge > 0) {
    if (hintT <= 0) hint('Open ocean ahead. Turning you back', 3);
    const home = Math.atan2(-flight.pos.x, flight.pos.z), d = Math.atan2(Math.sin(home - flight.heading), Math.cos(home - flight.heading));
    flight.quat.premultiply(q1.setFromAxisAngle(UP, -clamp(d, -1, 1) * dt * Math.min(1.2, edge / 2500)));
  }
  save.km += flight.pos.distanceTo(old) / 1000;
  if (flight.speed > save.topSpeed) save.topSpeed = flight.speed;
  // the best climb in a glider, from the lowest point after the rope
  if (spec.glider && !flight.onGround && !flight.tow) (soared = Math.min(soared, flight.pos.y)), (save.soared = Math.max(save.soared || 0, flight.pos.y - soared));
  else soared = 1e9;
  for (const e of flight.events.splice(0)) {
    if (e.type === 'crash') return crash(e.why);
    if (e.type === 'liftoff') {
      lastLift = sinceStart;
      called = 9;
    }
    if (e.type === 'release') {
      sound.gearMove();
      soared = flight.pos.y;
      if (!mission) hint(isTouch ? 'The rope is off. Fly to the eagles and circle with them' : 'The rope is off. Fly to the eagles and circle with them', 8, isTouch ? 'The down button opens the air brakes' : 'Hold Ctrl for the air brakes when you want to go down');
    }
    if (e.type === 'catapult') sound.launch(), (shake = 3);
    if (e.type === 'trapped') hint(isTouch ? 'Slide the throttle up and the crew takes you to the catapult' : 'Hold Shift and the crew takes you to the catapult', 12);
    if (e.type === 'skim') sound.touchSea(), (shake = 1.6);
    if (e.type === 'touchdown') {
      tape.touch();
      const hard = clamp(e.fpm / 1400, 0, 1);
      if (e.water) {
        sound.touchSea();
        for (const s of [-1, 1]) for (let i = 0; i < 14; i++) puffs.add(t1.set(s * (1.3 + Math.random()), -spec.floats + 0.2, -1 + Math.random() * 3.5).applyQuaternion(flight.quat).add(flight.pos), t2.set(s * (3 + Math.random() * 6), 3 + Math.random() * (4 + hard * 7), 0).applyQuaternion(flight.quat).addScaledVector(flight.vel, 0.5), { size: 0.7, grow: 3.4, life: 1.1 + Math.random() * 0.6, color: [0.86, 0.92, 0.95], alpha: 0.6, up: -7, drag: 1, floor: 0 });
      } else sound.screech(hard);
      shake = 1 + hard * 3;
      if (!e.water) for (const s of [-1, 1]) for (let i = 0; i < 5; i++) puffs[e.paved ? 'smoke' : 'dust'](t1.set(s * model.kit.span * 0.07, -flight.wheels + 0.3, model.kit.length * 0.04).applyQuaternion(flight.quat).add(flight.pos), flight.vel);
      const G = gradeLanding(e);
      if (sinceStart - lastLift > 25 || mission) {
        save.landings++;
        save.lastLanding = G.score;
        save.bestLanding = Math.max(save.bestLanding, G.score);
        if (!mission && G.airport) {
          const pay = Math.round((spec.pay * 160 * G.score) / 100 / 10) * 10;
          earn(pay);
          toast(G.name, `${G.fpm} ft/min, ${G.score} points   +${money(pay)}`, G.score >= 82 ? 'pay' : '');
        } else if (!mission && G.pad) padVisit(G);
        else if (G.water) (splash = G.score), (save.splashes = (save.splashes || 0) + 1), toast(G.name, `${G.fpm} ft/min, ${G.score} points`, G.score >= 82 ? 'pay' : '');
        else toast(G.name, `${G.fpm} ft/min, ${G.score} points`);
      }
      if (waypoint && G.airport && waypoint.airport === G.airport) waypoint = null;
      if (G.airport) firstVisit(G.airport, game), mission || ((save.home = G.airport.id), store());
      lastLift = sinceStart;
    }
    if (mission && !mission.over) mission.event(e, game);
  }
  // tied up at a dock (a new visit counts after the next take-off)
  if (!flight.onGround) tied = '';
  else if (flight.afloat && flight.speed < 5 && !tied && !mission) {
    const d = dockAt(flight.pos.x, flight.pos.z);
    if (d) (tied = d.id), dockVisit(d);
  }
  if (flight.held) {
    if (flight.throttle < 0.2) trapped = 1;
    else if (trapped && flight.throttle > 0.45 && !(mission && mission.over)) return void deckCrew();
  }
  const hit = collisions(dt);
  if (hit) return crash(hit);
  if (mission && !mission.over) mission.update(dt, game);
  tape.rec(dt, flight, model.group.quaternion, smokeOn, company.buddy);
  if (!mission) fires.patrol(dt, game), drops.patrol(dt, game), events.update(dt, game, !!(waypoint || fires.goal() || drops.goal()));
  radio.update(dt, game);
  if ((badgeT -= dt) < 0) (badgeT = 1.5), (!mission || !mission.over) && badges();
  if (!mission || mission.type === 'contract' || (mission.type === 'show' && mission.inside && !mission.over)) stunts.update(dt, game);
  if (!mission || mission.type === 'contract') discover(game);

  // warnings
  const f = flight, agl = f.height, slowIn = f.gear > 0.5 && f.speed < spec.approach * 1.7, scooping = (spec.hull || spec.floats) && f.gear < 0.5 && f.vel.y > -9 && heightAt(f.pos.x, f.pos.z) < 0 && heightAt(f.pos.x + f.vel.x * 3, f.pos.z + f.vel.z * 3) < 0;
  warning = '';
  if (!f.onGround) {
    if (f.stalling) warning = 'STALL';
    else if (scooping) warning = '';
    else if (!slowIn && agl < 1500) {
      for (const s of [1.2, 2.2, 3.2]) if (f.pos.y + f.vel.y * s < surfaceAt(f.pos.x + f.vel.x * s, f.pos.z + f.vel.z * s) + 2) warning = 'PULL UP';
      if (!warning && agl < 70 && f.vel.y < -1 && f.speed < spec.approach * 1.15 && f.gear < 0.5 && !spec.floats) warning = 'GEAR UP';
    } else if (slowIn && agl < 90 && agl > 3 && f.vel.y < -9) warning = 'SINK RATE';
    if (slowIn && f.vel.y < -0.5) callouts(agl);
    if (agl > 220) called = 0;
  }
  if (warning && (alarmT -= dt) < 0) {
    alarmT = warning === 'STALL' ? 0.45 : 1.3;
    sound.alarm(warning === 'STALL' ? 'stall' : '');
    if (warning === 'PULL UP') sound.say('Pull up', true);
    if (warning === 'SINK RATE') sound.say('Sink rate', true);
  } else if (!warning) alarmT = 0;
  if ((f.gear > 0.5 ? 1 : 0) !== gearWas) {
    gearWas = f.gear > 0.5 ? 1 : 0;
    if (!spec.fixedGear) sound.gearMove();
  }
  // the wind under a hovering machine: dust on land, spray on the sea
  if (f.hover && agl < 26 && !f.onGround && Math.random() < dt * 60 * (1 - agl / 30)) {
    const a = Math.random() * 6.283, y = surfaceAt(f.pos.x, f.pos.z), wet = heightAt(f.pos.x, f.pos.z) <= 0.05 && !padAt(f.pos.x, f.pos.z) && !onShip(f.pos.x, f.pos.z), r = 3 + Math.random() * 4;
    if (wet || !padAt(f.pos.x, f.pos.z)) puffs.add(t1.set(f.pos.x + Math.sin(a) * r, y + 0.4, f.pos.z + Math.cos(a) * r), t2.set(Math.sin(a) * 15, 0.8 + Math.random(), Math.cos(a) * 15), { size: 0.8, grow: 3.4, life: 1 + Math.random() * 0.6, color: wet ? [0.86, 0.92, 0.95] : [0.5, 0.45, 0.36], alpha: wet ? 0.4 : 0.22, up: 0.4, drag: 1.7, floor: y });
  }
  // white water beside the hull while it skims
  if (f.skim) for (const s of [-1, 1]) if (Math.random() < dt * 22 * Math.min(1, f.speed / 110)) puffs.add(t1.set(s * (1.1 + Math.random()), -spec.hull + 0.2, 1 + Math.random() * 3).applyQuaternion(f.quat).add(f.pos), t2.set(s * (5 + Math.random() * 5), 3 + Math.random() * 4, 0).applyQuaternion(f.quat).addScaledVector(f.vel, 0.45), { size: 0.7, grow: 3.6, life: 1.1 + Math.random() * 0.5, color: [0.86, 0.92, 0.95], alpha: 0.6, up: -7, drag: 1, floor: 0 });
  // two white tails behind the floats
  if (f.afloat && f.speed > 7) for (const s of [-1, 1]) if (Math.random() < dt * 26 * Math.min(1, f.speed / 30)) puffs.add(t1.set(s * (1.36 + (Math.random() - 0.5) * 0.7), -spec.floats + 0.12, 1.4 + Math.random() * 1.5).applyQuaternion(f.quat).add(f.pos), t2.set(s * (0.8 + Math.random() * 2.6), (0.5 + Math.random() * 2) * Math.min(1, f.speed / 32), 1).applyQuaternion(f.quat).addScaledVector(f.vel, 0.3), { size: 0.5, grow: 2.5, life: 0.9 + Math.random() * 0.6, color: [0.86, 0.92, 0.95], alpha: 0.5, up: -4, drag: 1.2, floor: 0 });
  // tyre smoke while braking hard, dust and spray
  if (f.onGround && f.braking && f.speed > 60 && Math.random() < dt * 9) puffs.smoke(t1.set((Math.random() < 0.5 ? -1 : 1) * model.kit.span * 0.07, -flight.wheels + 0.2, 0).applyQuaternion(f.quat).add(f.pos), f.vel);
  if (f.onGround && f.bump > 0.2 && Math.random() < dt * 22) puffs.dust(t1.set((Math.random() - 0.5) * model.kit.span * 0.2, -flight.wheels + 0.2, 0).applyQuaternion(f.quat).add(f.pos), f.vel);
}

// everything moves on by dt
function update(dt, newFrame = true) {
  if (state === 'replay') {
    dt *= tape.speed;
    if (!tape.step(dt, flight, company.buddy)) return endReplay();
    if (smokeOn !== tape.smoke) setSmoke(tape.smoke);
    const b = tape.bang;
    if (b) puffs.explode(t1.copy(flight.pos).setY(Math.max(flight.pos.y, surfaceAt(flight.pos.x, flight.pos.z) + 1)), b.water, b.size), b.water ? sound.splash() : sound.boom(), (model.group.visible = false);
  }
  duel.update();
  const frozen = state === 'paused' || state === 'result' || state === 'photo' || (mapOpen && !net.active), playing = state === 'flying' && !frozen;
  if (playing && !busy) fly1(dt);
  const d = frozen ? 0 : dt;
  place();
  const f = flight, on = crashT <= 0;
  model.update(d, { gear: f.gear, flaps: f.flaps, throttle: state === 'menu' ? 0 : spec.heli ? 0.72 : f.throttle, pitch: f.pitch, roll: f.roll, yaw: f.onGround ? f.steer || 0 : f.yaw, speed: state === 'menu' ? 0 : f.speed, night: light.night, engine: f.dead ? 0 : 1, brake: f.brake, dist: camera.position.distanceTo(f.pos), bay: weapons.open > 0 || drops.open > 0 ? 1 : 0, hook: spec.deck && f.gear && on && !f.held && !f.cat && (!f.onGround || f.wire) && Math.hypot(f.pos.x - CARRIER.x, f.pos.z - CARRIER.z) < 6000 ? 1 : 0, lift: tape.on ? (tape.lift ? 1 : 0) : spec.vtol && f.hover && !f.hover.out ? 1 : 0 });
  if (state === 'flying') ghost.update(d, on && mission && mission.type === 'race' && !mission.over ? mission : null, f, model.group.quaternion);
  if (state !== 'menu' || d) updateCamera(frozen ? 0 : dt);
  const inside = view === 2 && state === 'flying' && on;
  const still = tape.on ? 0 : d; // (what falls or burns waits while you watch the replay)
  weapons.update(still, game, playing && on);
  fires.update(still, game, playing && on);
  rocket.update(still, game, playing && on);
  drops.update(still, game, playing && on);
  if (mission && mission.type === 'special' && !tape.on) mission.show(d, game);
  puffs.update(d, camera);
  if (state === 'flying' || tape.on) {
    smoke.trail('me', model, smokeOn && on ? smokeKind(save.smoke) + 1 : 0, d);
    for (const o of others.list()) smoke.trail(o.id, o.model, o.s.m, d, o.d);
  }
  smoke.puffs.update(d, camera);
  if (d) soaring.update(d, f, state === 'flying' && on && !!spec.glider && !f.onGround, spec.glider ? model.spot('hook', t1) : null);
  balloons.update(d, game, state === 'flying' && (!mission || mission.type === 'contract'));
  if (d && on && (state === 'flying' || (tape.on && model.group.visible))) updateTrails(d);
  others.update(dt, camera);
  traffic.update(d, camera);
  parked.update(d, camera, f.pos);
  if (state === 'flying') markers.update(d, game, mission && !mission.over ? mission : null, target(), save.settings.guide ? landing.end : null);

  weather.update(d, game, playing && on && !busy, relight);
  scene.environmentIntensity = 0.9 * (1 + (weather.lit ? weather.glow * 1.6 : 0));
  // the world follows the camera
  sky.position.copy(camera.position);
  sun.target.position.copy(f.pos);
  sun.position.copy(f.pos).addScaledVector(light.dir, 300);
  sun.target.updateMatrixWorld();
  ground.update(camera);
  scenery.update(d, performance.now() / 1000, camera, innerHeight);
  scenery.carrier.update(d, game, playing && on);
  life.update(d, game, playing && on);
  fireworks.update(d, game, playing && on);
  nearby.update(dt, camera, f.vel, state === 'menu' || busy ? 3 : 1);
  sea.update(d, camera, on && playing ? f.pos : null, f.vel, heightAt);
  clouds.update(d, on && playing ? f.pos : null, camera.position);

  const near = camera.position.distanceTo(f.pos), v = t1.copy(camera.position).sub(f.pos).normalize().dot(f.vel);
  sound.update({
    rpm: on ? model.s.rpm : 0, fire: on ? model.s.fire : 0, speed: on ? f.speed : 0, inside, quiet: state === 'menu', wheels: f.onGround && !f.afloat ? 1 : (f.afloat && f.speed > 6) || f.skim ? 0.7 : 0,
    near: view === 4 || tape.on ? clamp(90 * size() / Math.max(30, near), 0.05, 1.5) : 1, pitch: view === 4 || tape.on ? clamp(343 / Math.max(110, 343 - v), 0.6, 1.8) : 1,
  });
  if (net.active && (sendT -= dt) < 0 && state !== 'menu') {
    sendT = 0.083;
    const p = f.pos, r = (x, k = 100) => Math.round(x * k) / k, q = model.group.quaternion;
    net.sendState({ x: r(p.x), y: r(p.y), z: r(p.z), q: [r(q.x, 1e4), r(q.y, 1e4), r(q.z, 1e4), r(q.w, 1e4)], v: r(frozen ? 0 : f.speed), th: r(f.throttle), g: f.gear, f: f.flaps, c: on ? 0 : 1, h: spec.vtol && f.hover ? 1 : 0, m: smokeOn ? smokeKind(save.smoke) + 1 : 0, r: r(f.roll), p: r(f.pitch), T: Math.round(performance.now()) });
  }
  if (hintT > 0 && playing && !busy && (hintT -= dt) <= 0) hintNext ? hint(hintNext, 6) : ($('hint').textContent = '');
}

// ---------- the page parts of the HUD, ten times a second ----------
let tick = 0, last = {};
const put = (id, v, fn) => last[id] !== v && ((last[id] = v), fn(v));
const hasFlaps = () => Object.keys(model.parts).some((n) => n.startsWith('ctl_flap'));
function panel() {
  put('thr', Math.round(flight.throttle * 100), (v) => ($('thr-level').style.height = v + '%', $('thr-num').textContent = v));
  put('fire', model.s.fire > 0.4, (v) => $('thr-level').classList.toggle('fire', v));
  const g = model.s.gear, gear = spec.fixedGear ? '' : g > 0.98 ? '<span class="on">Gear down</span>' : g > 0.02 ? '<span class="busy">Gear moving</span>' : '<span>Gear up</span>';
  put('gear', gear + (flight.onGround && flight.braking && flight.speed > 3 ? '<span class="on">Stopping</span>' : '') + (flight.brake > 0.3 ? '<span class="busy">Air brakes</span>' : '') + (flight.flaps && hasFlaps() ? `<span class="on">Flaps ${flight.flaps < 0.4 ? 1 : flight.flaps < 0.8 ? 2 : 'full'}</span>` : ''), (v) => ($('gear').innerHTML = v));
  const m = mission && !mission.over ? mission : null, ask = !mission && events.now, soar = !m && !ask && spec.glider && !flight.onGround;
  const html = ask ? `<h3>${esc(ask.name)}</h3><dl>${events.lines().map(([a, b, c]) => `<dt>${esc(a)}</dt><dd class="${c || ''}">${esc(b)}</dd>`).join('')}</dl>` : soar ? `<h3>${flight.tow ? 'On the winch' : 'Gliding'}</h3><dl>${soaring.lines(flight).map(([a, b, c]) => `<dt>${esc(a)}</dt><dd class="${c || ''}">${esc(b)}</dd>`).join('')}</dl>` : m ? `<h3>${esc(m.title)}</h3><dl>${m.lines(game).map(([a, b, c]) => `<dt>${esc(a)}</dt><dd class="${c || ''}">${esc(b)}</dd>`).join('')}</dl>` : '';
  const w = weapons.now;
  put('arms', w ? w.kind : fires.has ? 'water' : drops.has ? 'crates' : '', (v) => (($('arms').hidden = !v), v && ($('arm-name').textContent = v === 'water' ? 'Water' : v === 'crates' ? 'Crates' : ARMS[v].name)));
  if (fires.has) {
    const n = Math.round(fires.water * 100);
    put('ammo', n + '%', (v) => (($('arm-n').textContent = v), $('arms').classList.toggle('empty', !n)));
    put('load', n, (v) => ($('arm-load').style.width = v + '%'));
    put('two', 0, () => ($('btn-arm').disabled = true));
  }
  if (drops.has) {
    put('ammo', drops.n, (v) => (($('arm-n').textContent = v), $('arms').classList.toggle('empty', !v)));
    put('load', drops.n < drops.max && !drops.limited ? Math.round((1 - drops.t / drops.loadTime) * 20) * 5 : 100, (v) => ($('arm-load').style.width = v + '%'));
    put('two', 0, () => ($('btn-arm').disabled = true));
  }
  if (w) {
    put('ammo', w.n, (v) => (($('arm-n').textContent = v), $('arms').classList.toggle('empty', !v)));
    put('load', w.n < w.max ? Math.round((1 - w.t / weapons.loadTime(w)) * 20) * 5 : 100, (v) => ($('arm-load').style.width = v + '%'));
    put('two', weapons.bays.length, (v) => ($('btn-arm').disabled = v < 2));
  }
  put('hover', spec.vtol ? (flight.hover && !flight.hover.out ? 2 : 1) : 0, (v) => (($('btn-hover').hidden = !v), $('btn-hover').classList.toggle('on', v === 2)));
  put('task', html, (v) => (($('task').hidden = !v), ($('task').innerHTML = v)));
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// draw the water's mirror, then the scene and the air over it into the film finish's picture
// (seed: a different jitter for each picture of a recorded frame)
function draw(seed) {
  shadow.update(model, surfaceAt, crashT > 0 ? 0 : shade(), camera.near);
  const t = film.begin();
  scene.fog.near = 20000;
  scene.fog.far = 60000;
  if (camera.position.y < 1600) sea.renderReflection(renderer, scene, camera, (rc) => {
    clouds.setMirror(rc);
    sky.useMirror(!!rc);
  });
  scene.fog.near = 1e8;
  scene.fog.far = 2e8;
  atmo.render(scene, camera, t, seed);
  renderLate(renderer, scene, camera, t, atmo.rt.depthTexture);
  rocket.render(renderer, camera, t, atmo.rt.depthTexture);
  fires.render(renderer, camera, t, atmo.rt.depthTexture);
  smoke.puffs.render(renderer, camera, t, atmo.rt.depthTexture);
  puffs.render(renderer, camera, t, atmo.rt.depthTexture);
}
// (no shadow from the plane where a mountain already shades it)
const half = THREE.DataUtils.fromHalfFloat;
function shade() {
  const t = sunShadow.uShadowH.value, n = t.image.width, i = Math.floor(((flight.pos.x + MAP_HALF) / (2 * MAP_HALF)) * n), j = Math.floor(((flight.pos.z + MAP_HALF) / (2 * MAP_HALF)) * n);
  if (i < 0 || j < 0 || i >= n || j >= n) return 1;
  return clamp((flight.pos.y + 6 - half(t.image.data[j * n + i])) / 18 + 0.5, 0, 1) * (1 - light.over * 0.93);
}
const on3D = () => !mission || mission.type === 'contract';
function overlays(dt) {
  if (view === 2 && !['menu', 'replay', 'photo'].includes(state) && crashT <= 0) cockpit.render(dt, { flight, spec, model, camera, target: target(), light, look });
  if (state !== 'flying' || $('hudc').hidden) return;
  hud.draw(dt, {
    flight, spec, camera, target: (save.settings.guide && landing.mark) || (atRange() || atZone() ? null : target()), advice: save.settings.guide ? landing.advice : null, view: hidden || crashT > 0 || mapOpen ? 'clean' : ['chase', 'chase', 'cockpit', 'chase', 'free'][view], agl: flight.height, stunts, warning,
    arms: fires.has ? { aim: fires.aim && Math.hypot(fires.aim.p.x - (target()?.x ?? 1e9), fires.aim.p.z - (target()?.z ?? 0)) < 2500 ? fires.aim : null, near: fires.near, below: 'Water lands below' } : drops.has ? { aim: drops.aim, near: drops.near, below: 'Crate lands below' } : weapons.now && !(mission && mission.type === 'special') && { aim: weapons.aim, near: weapons.near9 || [], kind: weapons.now.kind },
    glassCockpit: spec.cockpit === 'airliner', hoverMark: flight.hover && !flight.hover.out ? padGoal() : null,
    names: [...(mission && !mission.over && mission.names ? mission.names() : []), ...(balloons.near && balloons.near.d > 160 && on3D() ? [{ pos: balloons.near.pos, name: 'Weather balloon', color: '#ffb27a', info: balloons.near.d > 950 ? `${(balloons.near.d / 1000).toFixed(1)} km` : `${Math.round(balloons.near.d / 10) * 10} m` }] : []), ...(ghost.shown && mission && !mission.over ? [{ pos: ghost.pos, name: 'Your best', color: '#8fe3ee', info: '' }] : []), ...others.list().filter((o) => o.model && o.model.group.visible).map((o) => ({ pos: o.pos, name: o.name, color: o.color, info: o.d > 950 ? `${(o.d / 1000).toFixed(1)} km` : `${Math.round(o.d)} m` }))],
  });
  if ((tick -= dt) > 0) return;
  tick = 0.1;
  panel();
  if (!mapOpen) miniMap.draw({ pos: flight.pos, hdg: flight.heading, target: target(), gates: mission && !mission.over && mission.gates, gate: mission && mission.i, area: mission && !mission.over && mission.area, others: friends(), balloons: lost(12000), range: clamp(flight.speed * 11, 2400, 9000) });
  else drawBigMap();
}

// ---------- recording (R) ----------
// Every video frame is the average of several pictures taken while the shutter is open (half of
// the frame's time, like a film camera), so moving things get real motion blur. That's slow, so
// while recording the game runs in slow motion; the video plays at normal speed.
const REC_SAMPLES = 8, REC_SHUTTER = 0.5;
async function toggleRecording() {
  if (recorder.busy || state === 'loading') return;
  if (recorder.active) {
    $('rec').hidden = true;
    const secs = await recorder.stop();
    return hint(secs > 0 ? `Saved your video (${secs.toFixed(1)} s)` : 'Stopped recording');
  }
  if (!Recorder.supported() || !(await recorder.start(renderer.domElement))) return hint("Recording doesn't work in this browser (try Chrome or Edge)", 3.5);
  $('rec').hidden = false;
  hint('Recording: press R again to stop and save', 3);
}
function recordFrame() {
  const frameT = 1 / 60, open = frameT * REC_SHUTTER;
  for (let i = 0; i < REC_SAMPLES; i++) {
    update(open / REC_SAMPLES, i === 0);
    draw(1 + ((recorder.frames * REC_SAMPLES + i) % 997));
    film.accumulate(i, REC_SAMPLES);
  }
  film.present(frameT, camera, atmo.rt.depthTexture, true);
  overlays(frameT);
  recorder.addFrame(renderer.domElement);
  update(frameT - open, false);
  $('rec-time').textContent = recorder.seconds.toFixed(1);
}

const clock = new THREE.Clock();
let fN = 0, fT = 0, running = false;
function frame() {
  requestAnimationFrame(frame);
  const raw = clock.getDelta(), dt = Math.min(raw, 0.05);
  if (state === 'loading') return;
  if ((fT += raw), ++fN === 30) (game.fps = Math.round(30 / fT)), (fN = fT = 0);
  keepSmooth(raw);
  if (recorder.active && state === 'flying') return recordFrame();
  update(dt);
  draw(0);
  film.present(dt, camera, atmo.rt.depthTexture);
  overlays(dt);
}

// ---------- loading ----------
const progress = (p) => ($('load-bar').style.width = p + '%');
let stopTips;
// Build the shaders ahead of time and side by side, so the first pictures don't freeze.
// jobs: [scene, camera, the picture it will be drawn into (or null: the screen)]
async function warm(...jobs) {
  const old = renderer.getRenderTarget(), wait = [];
  for (const [s, cam, target] of jobs) {
    renderer.setRenderTarget(target);
    wait.push(renderer.compileAsync(s, cam));
  }
  renderer.setRenderTarget(old);
  await Promise.all(wait);
}
// the full-screen steps don't need any files, so they start right away
function warmFilm() {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), f = film, linear = film.begin();
  const full = (material, target = linear) => {
    const s = new THREE.Scene();
    s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
    return [s, cam, target];
  };
  return warm([puffs.own, cam, linear], [smoke.puffs.own, cam, linear], full(atmo.cloudMat, atmo.crt), ...[sky.material, atmo.mat, f.camVelMat, f.blurMat, f.downMat, f.upMat].map((m) => full(m)), full(f.finishMat, f.small), ...(f.small ? [full(f.enlargeMat, null)] : []));
}
function warmWorld() {
  const jobs = warm([scene, camera, atmo.rt], [film.velScene, camera, film.vel]);
  sky.useMirror(true);
  const mirror = warm([scene, camera, sea.rt]);
  sky.useMirror(false);
  return Promise.all([jobs, mirror]);
}
async function load() {
  applySharpness();
  resize();
  const film1 = warmFilm(), rock = makeRockTexture();
  const tex = (u) => new THREE.TextureLoader().loadAsync(u);
  let done = 0;
  stopTips = rotateTips($('load-text'));
  const step = (p) => p.then((r) => (progress(8 + ++done * 9), r));
  const [, , color, trees] = await Promise.all([step(loadLand()), step(clouds.load()), step(tex(isTouch ? 'world/color2k.webp' : 'world/color.webp')), step(tex('world/trees.webp')), step(usePlaneEarly()), document.fonts.load('600 20px "Barlow Condensed"').catch(() => 0)]);
  progress(52);
  await wait(20);
  trees.flipY = false;
  ground = new Ground(scene, color, await rock);
  nearby = new Nearby(renderer, scene, ground, trees, isTouch ? 1 : 2);
  progress(62);
  await wait(20);
  scenery = new Scenery(scene);
  scenery.group.traverse((o) => (o.castShadow = o.receiveShadow = false));
  bridge = new Bridge(heightAt);
  scene.add(bridge.group);
  weapons = new Weapons(scene, { sound, puffs, film });
  fires = new Fires(scene, { sound, puffs });
  rocket = new Rocket(scene, isTouch);
  drops = new Drops(scene, { sound, puffs, film });
  company = new Company(scene, { sound, puffs });
  life = new Life(scene, { puffs, lampMat: scenery.lampMat, small: isTouch });
  ghost = new Ghost(scene);
  balloons = new Balloons(scene);
  sea.setGround(softHeightTexture());
  parked = new Parked(scene, scenery);
  parked.max = isTouch ? 3 : 6;
  traffic = new Traffic(scene, isTouch ? 1 : 4);
  others = new Others(scene);
  cockpit = new Cockpit(renderer);
  progress(74);
  await wait(20);
  worldTime(save.settings.time, save.settings.weather);
  await makeMap();
  applyQuality();
  progress(84);
  await usePlane(save.plane);
  await Promise.all([toMenu('home'), warmWorld(), film1]);
  progress(97);
  await wait(20);
  for (let i = 0; i < 2; i++) update(0.016), draw(0), film.present(0.016, camera, atmo.rt.depthTexture);
  progress(100);
  stopTips();
  $('loader').classList.add('done');
  document.body.classList.remove('loading');
  setTimeout(() => $('loader').remove(), 900);
}
const usePlaneEarly = () => loadPlane(save.plane);
if (isTouch) setupTouch();
soundIcon();
load().then(() => ((running = true), frame(), keepOffline())).catch((e) => {
  console.error(e);
  stopTips();
  $('load-text').textContent = "Couldn't load the world. Refresh the page to try again.";
});
