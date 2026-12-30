// JetVibe: fly a jet over an endless low-poly world. No missions, just vibes.
import * as THREE from 'three';
import { Terrain, loadHeightmap, heightAt, surfaceAt, CHUNK } from './world.js';
import { makeJetModel, Flight } from './jet.js';
import { Sound } from './audio.js';
import { makeEnvironment, makeSunMap, sunShadow } from './materials.js';
import { Sea } from './sea.js';
import { makeSky, Atmosphere, SUN_DIR, SUN_COLOR, SUN_INTENSITY, HORIZON_COLOR } from './atmosphere.js';
import { CloudSystem } from './clouds.js';
import { Film } from './film.js';
import { Recorder } from './recorder.js';
import { Bridge } from './bridge.js';

const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches;

// ---------- renderer & scene ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping; // (the film finish in film.js does the exposure and tone curve)
const scene = new THREE.Scene();
// the air (haze, height fog, light shafts, fading into the sky) is drawn by the Atmosphere pass;
// this simple fog is only switched on for the water's mirror picture
scene.fog = new THREE.Fog(HORIZON_COLOR, 1e8, 2e8);
let mirrorFog = [800, 4000];
const camera = new THREE.PerspectiveCamera(62, 1, 1, 25000);

// lighting: one sun about 10 degrees up, its colour from the air it shines through (soft
// shadows: the jet's own shadow map, plus the mountains' shadows worked out from the
// heightmap) and an environment map made from the sky
const sunDir = SUN_DIR;
const sun = new THREE.DirectionalLight(SUN_COLOR, SUN_INTENSITY);
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 600 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 4;
scene.add(sun, sun.target);

const sky = makeSky();
scene.add(sky);
scene.environment = makeEnvironment(renderer, sky.material, sunDir, SUN_COLOR);
scene.environmentIntensity = 0.9;
const sea = new Sea(scene, renderer);
const atmo = new Atmosphere(renderer);
const terrain = new Terrain(scene);
const clouds = new CloudSystem(); // ray-marched inside the Atmosphere pass (and cheaply in the sky dome for the mirror)
const wrappedCam = new THREE.Vector3();
const film = new Film(renderer); // the last step: motion blur, bloom, tone curve, colour, grain
const recorder = new Recorder();

const jet = makeJetModel();
scene.add(jet);
film.track(jet); // (its own motion goes into the motion blur's velocity buffer)
const flight = new Flight();
const sound = new Sound();

// ---------- graphics quality (the GRAPHICS bars, or G) ----------
// [screen sharpness, view distance in chunks, trees, shadows, water reflection sharpness,
//  steps through the air, edge smoothing samples, steps through the clouds, steps towards the sun,
//  motion blur samples, bloom sizes]
const QUALITY = [
  [0.45, 2, 0.35, false, 0.25, 10, 0, 10, 2, 0, 4],
  [0.6, 2, 0.55, false, 0.33, 14, 0, 14, 2, 6, 5],
  [0.75, 3, 0.75, false, 0.4, 18, 0, 20, 3, 8, 6],
  [0.9, 3, 0.9, true, 0.5, 24, 4, 32, 3, 10, 6],
  [1, 4, 1, true, 0.6, 32, 4, 44, 4, 12, 6],
  [1, 5, 1.15, true, 0.75, 40, 4, 60, 5, 16, 6],
];
let quality = Number(localStorage.getItem('jetvibe_quality')) || (isTouch ? 2 : 4);
function applyQuality() {
  const [sharp, radius, trees, shadows, refl, steps, samples, cSteps, cLight, blur, bloom] = QUALITY[quality - 1];
  clouds.setQuality(cSteps, cLight);
  film.setQuality(blur, bloom);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * sharp);
  terrain.setQuality(radius, trees);
  sea.setQuality(refl);
  const far = (radius + 0.3) * CHUNK;
  atmo.setQuality(steps, samples, far);
  mirrorFog = [far * 0.25, far];
  if (renderer.shadowMap.enabled !== shadows) {
    renderer.shadowMap.enabled = shadows;
    sun.castShadow = shadows;
    scene.traverse((o) => o.material && (o.material.needsUpdate = true));
  }
  const bars = $('gfx-bars');
  bars.innerHTML = '';
  for (let i = 1; i <= QUALITY.length; i++) {
    const bar = document.createElement('i');
    bar.className = i <= quality ? 'on' : '';
    bar.onclick = (e) => {
      e.stopPropagation();
      setQuality(i);
    };
    bars.append(bar);
  }
  resize();
}
function setQuality(q) {
  quality = Math.max(1, Math.min(QUALITY.length, q));
  localStorage.setItem('jetvibe_quality', quality);
  applyQuality();
  hint(`Graphics ${quality} / ${QUALITY.length}`);
}
function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

// ---------- wing tip trails ----------
const TRAIL_N = 90;
function makeTrail() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3));
  geo.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2), 1));
  const idx = [];
  for (let i = 0; i < TRAIL_N - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(1.0, 1.0, 1.0, vA); }',
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { mesh, points: [] };
}
const trails = [makeTrail(), makeTrail()];
const tipWorld = new THREE.Vector3();
const upWorld = new THREE.Vector3();
// (add = false: only move the newest point; recordings take several steps per video frame)
function updateTrails(strength, add = true) {
  upWorld.set(0, 1, 0).applyQuaternion(jet.quaternion);
  trails.forEach((t, k) => {
    tipWorld.copy(jet.userData.tips[k]).applyMatrix4(jet.matrixWorld);
    if (add || !t.points.length) t.points.unshift({ p: tipWorld.clone(), up: upWorld.clone(), s: strength });
    else t.points[0] = { p: tipWorld.clone(), up: upWorld.clone(), s: strength };
    if (t.points.length > TRAIL_N) t.points.pop();
    const pos = t.mesh.geometry.attributes.position;
    const al = t.mesh.geometry.attributes.alpha;
    for (let i = 0; i < TRAIL_N; i++) {
      const pt = t.points[Math.min(i, t.points.length - 1)];
      const w = 0.12 + i * 0.012; // spreads out behind you
      pos.setXYZ(i * 2, pt.p.x + pt.up.x * w, pt.p.y + pt.up.y * w, pt.p.z + pt.up.z * w);
      pos.setXYZ(i * 2 + 1, pt.p.x - pt.up.x * w, pt.p.y - pt.up.y * w, pt.p.z - pt.up.z * w);
      const a = i < t.points.length ? pt.s * 0.55 * (1 - i / TRAIL_N) : 0;
      al.setX(i * 2, a);
      al.setX(i * 2 + 1, a);
    }
    pos.needsUpdate = true;
    al.needsUpdate = true;
  });
}
function clearTrails() {
  for (const t of trails) t.points.length = 0;
}

// ---------- crashing ----------
const boom = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }), 60);
boom.frustumCulled = false;
boom.count = 0;
scene.add(boom);
let bits = [];
const m4 = new THREE.Matrix4(), bq = new THREE.Quaternion(), bs = new THREE.Vector3();
function explode(at, water) {
  bits = [];
  for (let i = 0; i < 60; i++) {
    const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.1, Math.random() - 0.5).normalize();
    const color = water ? (i % 2 ? 0xffffff : 0x9fdcff) : [0xffd23f, 0xff7a2f, 0xe8402f, 0x555555][i % 4];
    bits.push({ p: at.clone(), v: dir.multiplyScalar(15 + Math.random() * 40), s: 0.8 + Math.random() * 1.8, life: 1 });
    boom.setColorAt(i, new THREE.Color(color));
  }
  boom.instanceColor.needsUpdate = true;
  boom.count = 60;
}
function updateBoom(dt) {
  if (!bits.length) return;
  bits.forEach((b, i) => {
    b.v.y -= 30 * dt;
    b.p.addScaledVector(b.v, dt);
    b.life -= dt * 0.6;
    const s = Math.max(0.01, b.s * b.life);
    m4.compose(b.p, bq.identity(), bs.set(s, s, s));
    boom.setMatrixAt(i, m4);
  });
  boom.instanceMatrix.needsUpdate = true;
  if (bits[0].life <= 0) {
    bits = [];
    boom.count = 0;
  }
}

// ---------- start / respawn ----------
// the direction closest to `want` with nothing in the way for 3 km (or the clearest one there
// is), so you never start facing a cliff
function openHeading(x, y, z, want) {
  let best = want, far = -1;
  for (let i = 0; i < 36; i++) {
    const a = want + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (Math.PI / 18); // 0, +10, -10, +20, ... degrees
    let d = 0;
    while (d < 3000 && surfaceAt(x - Math.sin(a) * d, z - Math.cos(a) * d) < y - 30) d += 50;
    if (d >= 3000) return a;
    if (d > far) (far = d), (best = a);
  }
  return best;
}
function spawn(nearX = 0, nearZ = 0, heading = null) {
  // somewhere over the water or a valley, with room to fly
  let best = null;
  for (let r = 0; r < 6000 && !best; r += 300) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
      const x = nearX + Math.cos(a) * r, z = nearZ + Math.sin(a) * r;
      if (heightAt(x, z) < 0) {
        best = [x, z];
        break;
      }
    }
  }
  const [x, z] = best || [nearX, nearZ];
  let y = Math.max(surfaceAt(x, z), surfaceAt(x, z - 600)) + 160;
  if (bridge && bridge.distance(x, z) < 1500) y = Math.max(y, 260); // above the towers, not inside one
  flight.reset(x, y, z, openHeading(x, y, z, heading === null ? Math.random() * Math.PI * 2 : heading));
  flight.throttle = 0.6;
  clearTrails();
}

// ---------- controls ----------
const keys = new Set();
let invert = localStorage.getItem('jetvibe_invert') === '1';
$('opt-invert').checked = invert;
$('opt-invert').onchange = (e) => {
  invert = e.target.checked;
  localStorage.setItem('jetvibe_invert', invert ? '1' : '0');
};
const touch = { pitch: 0, roll: 0, throttle: null };
// throttle buttons on the screen: hold one to speed up or slow down (like Shift / Ctrl)
let thrButton = 0;
for (const [id, dir] of [['thr-up', 1], ['thr-down', -1]]) {
  const b = $(id);
  const stop = () => {
    if (thrButton === dir) thrButton = 0;
    b.classList.remove('on');
  };
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    thrButton = dir;
    b.classList.add('on');
  });
  b.addEventListener('pointerup', stop);
  b.addEventListener('pointercancel', stop);
  b.addEventListener('lostpointercapture', stop);
  b.addEventListener('contextmenu', (e) => e.preventDefault()); // (a long press on phones)
}
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
  if (e.code === 'KeyM') toggleSound();
  if (e.code === 'KeyG') setQuality(quality >= QUALITY.length ? 1 : quality + 1);
  if (e.code === 'KeyR') toggleRecording();
  if (e.code === 'KeyC') {
    camMode = (camMode + 1) % CAMS.length;
    hint(CAMS[camMode].name);
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
const down = (...codes) => codes.some((c) => keys.has(c));
function readInput() {
  let pitch = (down('KeyW', 'ArrowUp') ? 1 : 0) - (down('KeyS', 'ArrowDown') ? 1 : 0);
  if (invert) pitch = -pitch;
  pitch += touch.pitch;
  const roll = (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0) + touch.roll;
  const yaw = (down('KeyE') ? 1 : 0) - (down('KeyQ') ? 1 : 0);
  let throttle = (down('ShiftLeft', 'ShiftRight') ? 1 : 0) - (down('ControlLeft', 'ControlRight') ? 1 : 0) + thrButton;
  if (thrButton) touch.throttle = null; // the buttons take over from the slider
  if (touch.throttle !== null) {
    flight.throttle = touch.throttle;
    throttle = 0;
  }
  const clamp = (x) => Math.max(-1, Math.min(1, x));
  return { pitch: clamp(pitch), roll: clamp(roll), yaw, throttle };
}

// phones: a stick for steering and a throttle slider
function setupTouch() {
  $('touch').hidden = false;
  $('hud').classList.add('has-touch');
  const stick = $('stick'), knob = $('stick-knob');
  let stickId = null;
  const moveStick = (e) => {
    const r = stick.getBoundingClientRect();
    const R = r.width / 2;
    let dx = (e.clientX - r.left - R) / R, dy = (e.clientY - r.top - R) / R;
    const len = Math.hypot(dx, dy);
    if (len > 1) (dx /= len), (dy /= len);
    knob.style.transform = `translate(${dx * R * 0.6}px, ${dy * R * 0.6}px)`;
    touch.roll = dx;
    touch.pitch = invert ? dy : -dy; // drag up = nose up (or down, with flight-sim controls)
  };
  stick.addEventListener('pointerdown', (e) => {
    stickId = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    moveStick(e);
  });
  stick.addEventListener('pointermove', (e) => e.pointerId === stickId && moveStick(e));
  const release = (e) => {
    if (e.pointerId !== stickId) return;
    stickId = null;
    touch.roll = touch.pitch = 0;
    knob.style.transform = '';
  };
  stick.addEventListener('pointerup', release);
  stick.addEventListener('pointercancel', release);
  const thr = $('throttle');
  const setThr = (e) => {
    const r = thr.getBoundingClientRect();
    touch.throttle = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
  };
  thr.addEventListener('pointerdown', (e) => {
    thr.setPointerCapture(e.pointerId);
    setThr(e);
  });
  thr.addEventListener('pointermove', (e) => e.buttons && setThr(e));
}

// ---------- camera ----------
const CAMS = [
  { name: 'Chase camera', back: 17, up: 4.2, look: 22 },
  { name: 'Far camera', back: 36, up: 9, look: 30 },
  { name: 'Cockpit', cockpit: true },
];
let camMode = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), camUp = new THREE.Vector3(0, 1, 0);
const tmp = new THREE.Vector3();
function updateCamera(dt, orbit) {
  const q = jet.quaternion;
  if (orbit !== null) {
    // title screen: slowly circle the jet
    tmp.set(Math.sin(orbit) * 26, 6 + Math.sin(orbit * 0.7) * 3, Math.cos(orbit) * 26);
    camera.position.copy(jet.position).add(tmp);
    camera.up.set(0, 1, 0);
    camera.lookAt(jet.position);
    jet.visible = true;
    return;
  }
  if (crashTimer > 0) {
    // crashed: back off and watch the explosion
    camPos.lerp(tmp.copy(crashAt).add(crashView), 1 - Math.exp(-2.5 * dt));
    camPos.y = Math.max(camPos.y, surfaceAt(camPos.x, camPos.z) + 5);
    camera.position.copy(camPos);
    camera.up.set(0, 1, 0);
    camera.lookAt(crashAt);
    return;
  }
  const c = CAMS[camMode];
  jet.visible = !c.cockpit;
  if (c.cockpit) {
    camera.position.copy(tmp.set(0, 1.1, -3).applyQuaternion(q).add(jet.position));
    camera.quaternion.copy(q);
    return;
  }
  const want = tmp.set(0, c.up, c.back).applyQuaternion(q).add(jet.position);
  const k = 1 - Math.exp(-7 * dt);
  camPos.lerp(want, k);
  if (camPos.distanceTo(jet.position) > 200) camPos.copy(want); // after a respawn
  // stay above the ground
  camPos.y = Math.max(camPos.y, surfaceAt(camPos.x, camPos.z) + 2);
  camLook.copy(tmp.set(0, 1.5, -c.look).applyQuaternion(q).add(jet.position));
  camUp.lerp(tmp.set(0, 1, 0).applyQuaternion(q).lerp(new THREE.Vector3(0, 1, 0), 0.45), 1 - Math.exp(-3 * dt)).normalize();
  camera.position.copy(camPos);
  camera.up.copy(camUp);
  camera.lookAt(camLook);
  // feel the speed: wider view when fast
  const fov = 60 + Math.min(16, Math.max(0, (flight.speed - 250) / 30));
  camera.fov += (fov - camera.fov) * k;
  camera.updateProjectionMatrix();
}

// ---------- HUD ----------
let hintTimer = 0;
function hint(text, secs = 2.2) {
  $('hint').textContent = text;
  hintTimer = secs;
}
function refreshSound() {
  $('btn-sound').innerHTML = sound.muted ? '&#128263;' : '&#128266;';
  $('btn-sound').classList.toggle('off', sound.muted);
}
function toggleSound() {
  sound.setMuted(!sound.muted);
  refreshSound();
}
$('btn-sound').onclick = toggleSound;
$('btn-pause').onclick = () => togglePause();
refreshSound();

// ---------- game state ----------
let state = 'loading'; // loading -> menu -> flying <-> paused
let crashTimer = 0;
let bridge = null; // made once the terrain has loaded
const crashAt = new THREE.Vector3(), crashView = new THREE.Vector3();
let orbit = 0;

function startFlying() {
  sound.start();
  sound.pause(false);
  $('menu').hidden = true;
  $('hud').hidden = false;
  if (state === 'menu') {
    hint(isTouch ? 'Left stick: steer  ·  Right slider: throttle' : 'W/S nose · A/D roll · Shift/Ctrl throttle', 5);
    camPos.copy(camera.position);
  }
  state = 'flying';
  keys.clear();
}
function togglePause() {
  if (state === 'flying') {
    state = 'paused';
    sound.pause(true);
    $('btn-fly').textContent = 'Resume';
    $('menu').hidden = false;
    $('hud').hidden = true;
  } else if (state === 'paused') {
    startFlying();
  }
}
$('btn-fly').onclick = startFlying;

// autopilot for the title screen: keep a nice height above the ground
function autopilot() {
  const f = flight.forward(new THREE.Vector3());
  const p = flight.pos;
  let ground = 0;
  for (const d of [0, 300, 700, 1200]) ground = Math.max(ground, surfaceAt(p.x + f.x * d, p.z + f.z * d));
  const want = ground + 180;
  return { pitch: Math.max(-1, Math.min(1, (want - p.y) / 120 - f.y * 3)), roll: 0, yaw: 0, throttle: 0 };
}

// ---------- recording (R) ----------
// Every video frame is the average of several pictures taken while the shutter is open (half
// of the frame's time, like a film camera), so moving things get real motion blur. That's
// slow, so while recording the game runs in slow motion; the video plays at normal speed.
const REC_SAMPLES = 8;
const REC_SHUTTER = 0.5;
async function toggleRecording() {
  if (recorder.busy) return;
  if (recorder.active) {
    $('rec').hidden = true;
    const secs = await recorder.stop();
    hint(secs > 0 ? `Saved your video (${secs.toFixed(1)} s)` : 'Stopped recording');
    return;
  }
  if (state === 'loading') return;
  if (!Recorder.supported() || !(await recorder.start(renderer.domElement))) {
    hint("Recording doesn't work in this browser (try Chrome or Edge)", 3.5);
    return;
  }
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
  recorder.addFrame(renderer.domElement);
  update(frameT - open, false); // the shutter is closed for the rest of the frame
  $('rec-time').textContent = recorder.seconds.toFixed(1);
}

const clock = new THREE.Clock();
let hudTick = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (state === 'loading') return;
  if (recorder.active && state !== 'paused') return recordFrame();
  update(dt, true);
  draw(0);
  film.present(dt, camera, atmo.rt.depthTexture);
}

// move everything on by dt seconds. newFrame: false for the extra steps inside one video frame
function update(dt, newFrame) {
  if (state === 'flying' || state === 'menu') {
    if (crashTimer > 0) {
      crashTimer -= dt;
      if (crashTimer <= 0) {
        spawn(flight.pos.x, flight.pos.z, Math.atan2(-flight.forward().x, -flight.forward().z));
        jet.visible = true;
        camPos.copy(camera.position).add(new THREE.Vector3(0, 500, 0)); // snaps to the new spot
        hint('Back in the air!');
      }
    } else {
      flight.step(dt, state === 'menu' ? autopilot() : readInput());
      // crash: touched the ground, the water or the bridge
      const surf = surfaceAt(flight.pos.x, flight.pos.z);
      const hitBridge = bridge !== null && bridge.hitsPath(flight.pos, flight.vel, dt);
      if (flight.pos.y < surf + 1 || hitBridge) {
        if (state === 'menu') spawn(flight.pos.x, flight.pos.z);
        else {
          const splash = !hitBridge && heightAt(flight.pos.x, flight.pos.z) < 0;
          crashAt.copy(flight.pos);
          if (!hitBridge) crashAt.setY(surf + 1); // the explosion is on the ground / water
          explode(crashAt, splash);
          crashView.copy(camera.position).sub(flight.pos).setY(0).setLength(45).setY(22); // behind and above
          sound.boom();
          crashTimer = 2.2;
          jet.visible = false;
          hint(splash ? 'SPLASH!' : 'BOOM!', 2);
        }
      }
    }
    jet.position.copy(flight.pos);
    jet.quaternion.copy(flight.quat);
  }
  jet.updateMatrixWorld();

  // engine glow follows the throttle
  const flicker = 0.85 + Math.random() * 0.25;
  jet.userData.glow.scale.set(1, 1, (0.5 + flight.throttle * 1.1) * flicker);
  jet.userData.glow.material.opacity = 0.5 + flight.throttle * 0.45;

  // the world follows you
  const p = flight.pos;
  terrain.update(p.x, p.z, 2);
  sky.position.copy(camera.position);
  sun.position.copy(p).addScaledVector(sunDir, 300);
  sun.target.position.copy(p);
  updateBoom(dt);
  if (crashTimer <= 0) updateTrails(Math.min(1, Math.max(0, (flight.speed - 380) / 300) + Math.abs(flight.pitch) * 0.7), newFrame);

  if (state === 'menu') orbit += dt * 0.12;
  updateCamera(dt, state === 'menu' ? orbit : null);
  if (bridge) bridge.update(camera.position);
  if (state !== 'paused') sound.update(flight.throttle, flight.speed);

  // HUD numbers (10 times a second so they're readable)
  hudTick -= dt;
  if (hudTick <= 0 && state === 'flying') {
    hudTick = 0.1;
    $('speed').textContent = Math.round(flight.speed);
    const thrPct = `${Math.round(flight.throttle * 100)}%`;
    $('thr-level').style.height = thrPct;
    $('throttle-fill').style.height = thrPct;
    const agl = Math.max(0, p.y - surfaceAt(p.x, p.z)) * 3.281;
    $('alt').textContent = agl >= 10000 ? `${(agl / 1000).toFixed(1)}K` : Math.round(agl);
    const fallingFast = flight.vel.y < -25 && (p.y - surfaceAt(p.x, p.z)) / -flight.vel.y < 3.5;
    $('pullup').hidden = !(fallingFast && crashTimer <= 0);
  }
  if (hintTimer > 0 && (hintTimer -= dt) <= 0) $('hint').textContent = '';

  // the sea: waves, wake and spray, then its mirrored reflection
  const flyingJet = jet.visible && crashTimer <= 0 && state !== 'paused';
  sea.update(state === 'paused' ? 0 : dt, camera, flyingJet ? flight.pos : null, flight.vel, heightAt);
  const m = atmo.mapSize, c = camera.position;
  wrappedCam.set(((c.x % m) + m) % m, c.y, ((c.z % m) + m) % m); // (the same as the air pass)
  clouds.update(state === 'paused' ? 0 : dt, flyingJet ? flight.pos : null, c, wrappedCam);
}

// draw the water's mirror, then the scene and the air over it into the film finish's picture
// (seed: a different jitter for each picture of a recorded frame)
function draw(seed) {
  const target = film.begin();
  [scene.fog.near, scene.fog.far] = mirrorFog;
  sunShadow.uFarCull.value = 1e9; // (the mirror's fog doesn't hide far things completely: draw them all)
  sea.renderReflection(renderer, scene, camera, (rc) => {
    clouds.setMirror(rc);
    sky.useMirror(!!rc);
  });
  scene.fog.near = 1e8;
  scene.fog.far = 2e8;
  sunShadow.uFarCull.value = atmo.far; // (past this the air pass paints the sky over everything)
  atmo.render(scene, camera, target, seed);
}

// ---------- go ----------
// for testing in the browser console
window.JetVibe = { flight, terrain, get state() { return state; }, get crashTimer() { return crashTimer; }, setOrbit(v) { orbit = v; }, get bridge() { return bridge; }, renderer, scene, camera, jet, sea, atmo, clouds, film, recorder };
applyQuality();
if (isTouch) setupTouch();
frame();
// load the terrain file, then build the world around the start before showing the title screen
Promise.all([loadHeightmap(), clouds.load()])
  .then(([map]) => {
    makeSunMap(heightAt, map.n / 2, map.cell * 2, map.maxH, sunDir); // where the mountains shade the ground
    atmo.setGround(heightAt, map.n, map.cell, map.maxH); // ...and the air (light shafts)
    sea.setGround(heightAt, map.n, map.cell); // how deep the water is everywhere
    bridge = new Bridge(heightAt); // the big red bridge across the start fjord
    scene.add(bridge.group);
    spawn(0, 0, Math.PI * 0.25);
    setTimeout(() => {
      while (terrain.update(flight.pos.x, flight.pos.z, 99) > 0);
      state = 'menu';
      $('btn-fly').disabled = false;
      $('btn-fly').textContent = 'Fly';
    }, 30);
  })
  .catch((err) => {
    console.error(err);
    $('btn-fly').textContent = "Couldn't load the world. Refresh to try again.";
  });
