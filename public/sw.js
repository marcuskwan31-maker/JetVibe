// Keeps a copy of the whole game on this computer, so it also starts without internet.
// With internet every file still comes from the website, so everybody has the newest version.
// The list is made by `node tools/offline.mjs`; run that after changing anything in public/.
// FILES-START
const FILES = {
  'app.webmanifest': '3266ae28fc',
  'clouds/noise3d.bin': 'a4df36b37c',
  'css/style.css': 'e79c3b1f0f',
  'fonts/Barlow-400.woff2': 'b0a8ad37ac',
  'fonts/Barlow-500.woff2': 'cd759df8ef',
  'fonts/Barlow-600.woff2': '4b52ddd483',
  'fonts/BarlowCondensed-400.woff2': '7fff1bb22e',
  'fonts/BarlowCondensed-500.woff2': '460f141ec8',
  'fonts/BarlowCondensed-600.woff2': '215a93c696',
  'fonts/BarlowCondensed-700.woff2': '3787a5a419',
  'icon.svg': 'b506423f2c',
  'icons/icon-192.png': 'b2e412c74e',
  'icons/icon-512.png': '786bf7cd9e',
  'icons/icon-full-512.png': '5ba8c7f881',
  'index.html': '483c407a47',
  'js/atmosphere.js': '055a92b124',
  'js/audio.js': '0117618f9d',
  'js/balloons.js': '1365cc0812',
  'js/bridge.js': '90b69b3d00',
  'js/career.js': 'd28edaca84',
  'js/carrier.js': '23009445c1',
  'js/clouds.js': '75997e1c23',
  'js/cockpit.js': 'c1153da8cb',
  'js/cockpitkit.js': '9f0fd4aaea',
  'js/cockpits.js': '080cea253e',
  'js/docks.js': '23303b405c',
  'js/drops.js': 'dc0f02f0a5',
  'js/duel.js': '9e5b14fdea',
  'js/effects.js': '3c3d15b09f',
  'js/events.js': 'b51194c7ae',
  'js/film.js': 'ec272d8f1e',
  'js/fires.js': '736495d3d9',
  'js/fireworks.js': 'dab64d0f20',
  'js/fleet.js': '1192e99b25',
  'js/flight.js': '7fcc64e7c7',
  'js/ghost.js': '7ac1f7ae6b',
  'js/ground.js': '477e188ed8',
  'js/groundpaint.js': '4ccb75fba2',
  'js/groundworker.js': 'a014e7131a',
  'js/hover.js': 'b468e8d5aa',
  'js/hud.js': 'a3be5d81f7',
  'js/install.js': '85688e2edd',
  'js/landing.js': 'd19bb929bd',
  'js/life.js': '5be4bb139f',
  'js/liveries.js': 'f21e18e8c2',
  'js/logbook.js': '43133a7a5f',
  'js/main.js': '39066ea008',
  'js/map.js': '8c32d40259',
  'js/materials.js': '754ac0456d',
  'js/missions.js': '8aa719a5fa',
  'js/nearby.js': '7d0b8af1e6',
  'js/net.js': '0c326b1ee0',
  'js/pads.js': '3a0aa6438e',
  'js/picture.js': '1cb4358817',
  'js/planes.js': 'f4477204dc',
  'js/radio.js': '4e3e72e60c',
  'js/recorder.js': 'd3e2a04120',
  'js/replay.js': '72ff5f89db',
  'js/rocket.js': '65b24476b2',
  'js/rockworker.js': '028d09fda7',
  'js/save.js': '9c13b187b2',
  'js/scenery.js': '098940cf55',
  'js/sea.js': '6198ea96d9',
  'js/skymodel.js': '84c9a147ac',
  'js/smoke.js': 'c25c32b1d8',
  'js/soaring.js': 'ea3e04be1a',
  'js/specials.js': 'a419daf91b',
  'js/tips.js': 'dcd5500360',
  'js/traffic.js': '4d7d663c27',
  'js/ui.js': '4aebcfc859',
  'js/weapons.js': 'c8275ab576',
  'js/weather.js': '866226856d',
  'js/worlddata.js': '030841a38d',
  'js/worldnoise.js': '97d6162fc5',
  'planes/a10.glb': 'f6e832db4e',
  'planes/a10.webp': '30c0b8e9ea',
  'planes/a380.glb': '594d7161d6',
  'planes/a380.webp': '977d1a4397',
  'planes/an225.glb': '9172cba04b',
  'planes/an225.webp': 'f3cce6cc51',
  'planes/ask21.glb': '33bcb13582',
  'planes/ask21.webp': '57a35ea01d',
  'planes/b2.glb': '5077189232',
  'planes/b2.webp': 'a13c384707',
  'planes/b52.glb': '1540ca7efc',
  'planes/b52.webp': 'd6fb2e2bdb',
  'planes/b737.glb': '6bbb1709bb',
  'planes/b737.webp': 'a9d8d791a6',
  'planes/b747.glb': '7af0bff065',
  'planes/b747.webp': 'ebec7b897e',
  'planes/b787.glb': 'f7a81d0292',
  'planes/b787.webp': '571cbb4891',
  'planes/beaver.glb': '6c422a56f4',
  'planes/beaver.webp': '866e587d0e',
  'planes/beluga.glb': '84082eaa70',
  'planes/beluga.webp': '2034981e94',
  'planes/buran.glb': '05b3aa80c3',
  'planes/buran.webp': '27b2ff6309',
  'planes/c130.glb': '5a2e87927f',
  'planes/c130.webp': '331ec8278d',
  'planes/c172.glb': 'c006183e17',
  'planes/c172.webp': 'd6e11a9078',
  'planes/ch47.glb': '118aa95513',
  'planes/ch47.webp': '69cfd16703',
  'planes/cl415.glb': 'f905796096',
  'planes/cl415.webp': 'd2dec0c9ce',
  'planes/concorde.glb': 'a9c95d708b',
  'planes/concorde.webp': '16d1f7b20a',
  'planes/dc3.glb': '9564dbf2c0',
  'planes/dc3.webp': '7cedf2c377',
  'planes/extra.glb': '5e01edef2a',
  'planes/extra.webp': '09e01b2188',
  'planes/f14.glb': '91b6a77498',
  'planes/f14.webp': '1166a2c5eb',
  'planes/f16.glb': '61999a823f',
  'planes/f16.webp': 'a65a8acb78',
  'planes/f18.glb': '606512d853',
  'planes/f18.webp': '26effd0eb1',
  'planes/f22.glb': '4de7000cf1',
  'planes/f22.webp': '77d071712d',
  'planes/f35.glb': 'a03e9d6658',
  'planes/f35.webp': 'b8f2294d7e',
  'planes/g650.glb': '6db8d0758a',
  'planes/g650.webp': '795903cb41',
  'planes/h145.glb': 'd2f63c6134',
  'planes/h145.webp': 'ce3d4e2776',
  'planes/mig29.glb': 'e2442979a7',
  'planes/mig29.webp': '59b198a2c2',
  'planes/p51.glb': '96a79a5c0c',
  'planes/p51.webp': 'edce244b36',
  'planes/spitfire.glb': 'abab03e57d',
  'planes/spitfire.webp': '5d4621c427',
  'planes/sr71.glb': '7a0b070aff',
  'planes/sr71.webp': '4b638ad5aa',
  'planes/stearman.glb': 'a2f3cf84ca',
  'planes/stearman.webp': 'df27a97487',
  'planes/v22.glb': '4437977e91',
  'planes/v22.webp': 'e2e6479708',
  'vendor/BufferGeometryUtils.js': 'c25b7930e5',
  'vendor/GLTFLoader.js': '8a7db5a19d',
  'vendor/peerjs.min.js': '7604d8c31b',
  'vendor/three.module.min.js': '08fd7545d1',
  'world/color.webp': 'f2d9a37022',
  'world/color2k.webp': 'd9603fe4e3',
  'world/cover.bin': '6813838719',
  'world/height.bin': '9f71dc1bc3',
  'world/places.json': '62a96d2e2f',
  'world/trees.webp': '803e8a31d5',
};
// FILES-END
const STORE = 'jetvibe-files', BASE = new URL('./', self.location).href;
const slot = (path) => `${BASE}${path}?v=${FILES[path]}`; // (a changed file gets a new place)
let slowUntil = 0;

self.addEventListener('install', (e) => e.waitUntil(saveAll().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(tidy().then(() => self.clients.claim())));

async function saveAll() {
  const store = await caches.open(STORE), todo = Object.keys(FILES);
  const one = async () => {
    for (let p; (p = todo.pop()); ) {
      if (await store.match(slot(p))) continue; // still the same
      const r = await fetch(BASE + p, { cache: 'no-cache' });
      if (!r.ok) throw new Error(`${p}: ${r.status}`);
      await store.put(slot(p), r.redirected ? new Response(r.body, { headers: r.headers }) : r);
    }
  };
  await Promise.all([one(), one(), one(), one()]);
}
async function tidy() {
  const store = await caches.open(STORE), keep = new Set(Object.keys(FILES).map(slot));
  for (const r of await store.keys()) if (!keep.has(r.url)) await store.delete(r);
}

self.addEventListener('fetch', (e) => {
  const url = e.request.url.split(/[?#]/)[0];
  if (e.request.method !== 'GET' || !url.startsWith(BASE)) return;
  const path = url.slice(BASE.length) || 'index.html';
  if (FILES[path]) e.respondWith(get(e.request, path));
});
async function get(request, path) {
  const copy = () => caches.open(STORE).then((s) => s.match(slot(path)));
  if (!navigator.onLine || Date.now() < slowUntil) {
    const c = await copy();
    if (c) return c;
  }
  const net = fetch(request);
  net.catch(() => 0);
  let timer;
  const late = new Promise((r) => (timer = setTimeout(r, 8000)));
  const r = await Promise.race([net, late]).catch(() => null);
  clearTimeout(timer);
  if (r && (r.ok || r.status === 304)) return r;
  // no internet, or it hardly works: use the copy, and don't wait for the other files
  const c = await copy();
  if (!c) return net;
  if (!r) slowUntil = Date.now() + 30000;
  return c;
}
