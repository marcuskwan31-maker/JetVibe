// Keeps a copy of the whole game on this computer, so it also starts without internet.
// With internet every file still comes from the website, so everybody has the newest version.
// The list is made by `node tools/offline.mjs`; run that after changing anything in public/.
// FILES-START
const FILES = {
  'app.webmanifest': '3266ae28fc',
  'clouds/noise3d.bin': 'a4df36b37c',
  'css/style.css': '6a59384f22',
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
  'index.html': 'f2aec4ceb7',
  'js/atmosphere.js': '504d3e3727',
  'js/audio.js': '5378508b96',
  'js/balloons.js': '1365cc0812',
  'js/bridge.js': '90b69b3d00',
  'js/career.js': 'c9013a475a',
  'js/carrier.js': '23009445c1',
  'js/clouds.js': '6abe847a76',
  'js/cockpit.js': '662194463f',
  'js/cockpitkit.js': 'a053665c50',
  'js/cockpits.js': '066c2926f9',
  'js/drops.js': '44e0f9824d',
  'js/effects.js': '3c3d15b09f',
  'js/events.js': 'c0c5f70ee8',
  'js/film.js': 'ec272d8f1e',
  'js/fires.js': '736495d3d9',
  'js/fleet.js': '01e8eedf3a',
  'js/flight.js': 'fd04158666',
  'js/ghost.js': '6e58bf5b9a',
  'js/ground.js': '477e188ed8',
  'js/groundpaint.js': '4ccb75fba2',
  'js/groundworker.js': 'a014e7131a',
  'js/hover.js': '583a4346de',
  'js/hud.js': '3243561fee',
  'js/install.js': '85688e2edd',
  'js/landing.js': 'b04a3565aa',
  'js/life.js': 'c5c32cff12',
  'js/liveries.js': '1c3c0ee816',
  'js/logbook.js': '0f09cf18ec',
  'js/main.js': 'b44d658982',
  'js/map.js': '9f54e03229',
  'js/materials.js': '754ac0456d',
  'js/missions.js': '9ea21540fe',
  'js/nearby.js': '7d0b8af1e6',
  'js/net.js': '0c326b1ee0',
  'js/pads.js': '3a0aa6438e',
  'js/picture.js': '1cb4358817',
  'js/planes.js': 'c464edaa45',
  'js/radio.js': '61c858abe0',
  'js/recorder.js': 'd3e2a04120',
  'js/replay.js': '72ff5f89db',
  'js/rockworker.js': '028d09fda7',
  'js/save.js': '9c13b187b2',
  'js/scenery.js': '7b2eb2a4cc',
  'js/sea.js': 'bbfa85f9ea',
  'js/skymodel.js': '84c9a147ac',
  'js/smoke.js': 'c25c32b1d8',
  'js/specials.js': '08eb522719',
  'js/tips.js': '47e848ac47',
  'js/traffic.js': 'dc0a1d6e08',
  'js/ui.js': '8b42ff4818',
  'js/weapons.js': 'c8275ab576',
  'js/weather.js': '866226856d',
  'js/worlddata.js': '70eec31f30',
  'js/worldnoise.js': '97d6162fc5',
  'planes/a10.glb': 'f6e832db4e',
  'planes/a10.webp': '30c0b8e9ea',
  'planes/a380.glb': '594d7161d6',
  'planes/a380.webp': '977d1a4397',
  'planes/an225.glb': '9172cba04b',
  'planes/an225.webp': 'f3cce6cc51',
  'planes/b2.glb': '5077189232',
  'planes/b2.webp': 'a13c384707',
  'planes/b737.glb': '6bbb1709bb',
  'planes/b737.webp': 'a9d8d791a6',
  'planes/b747.glb': '7af0bff065',
  'planes/b747.webp': 'ebec7b897e',
  'planes/b787.glb': 'f7a81d0292',
  'planes/b787.webp': '571cbb4891',
  'planes/beluga.glb': '84082eaa70',
  'planes/beluga.webp': '2034981e94',
  'planes/buran.glb': '05b3aa80c3',
  'planes/buran.webp': '27b2ff6309',
  'planes/c130.glb': '5a2e87927f',
  'planes/c130.webp': '331ec8278d',
  'planes/c172.glb': 'c006183e17',
  'planes/c172.webp': 'd6e11a9078',
  'planes/cl415.glb': 'f905796096',
  'planes/cl415.webp': 'd2dec0c9ce',
  'planes/concorde.glb': 'a9c95d708b',
  'planes/concorde.webp': '16d1f7b20a',
  'planes/extra.glb': '5e01edef2a',
  'planes/extra.webp': '09e01b2188',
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
