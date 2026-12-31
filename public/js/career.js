// The career: a story in seven parts, told by the people you fly for. Every chapter is one flight with a
// plane that's lent to you. Win any medal to go on; at the end of each part you get to keep a plane.
import { byId } from './fleet.js';
import { RACES, LANDINGS } from './missions.js';
import { SPECIALS } from './specials.js';
import { save, store } from './save.js';

const race = (id) => RACES.find((r) => r.id === id), land = (id) => LANDINGS.find((l) => l.id === id), special = (id) => SPECIALS.find((s) => s.id === id);

export const PARTS = [
  { name: 'Flying School', gift: 'extra' },
  { name: 'Working Pilot', gift: 'b737' },
  { name: 'HVS Valiant', gift: 'f18' },
  { name: 'Show Season', gift: 'spitfire' },
  { name: 'Legends', gift: 'an225' },
  { name: 'Wind and Canvas', gift: 'stearman' },
  { name: 'Salt Water', gift: 'beaver' },
];
const WHO = { mara: 'Mara Lindqvist, flying teacher', osei: 'Captain Osei, Halden Air', falk: 'Dr. Falk, island rescue', reyes: 'Commander Reyes, HVS Valiant', bo: 'Bo Tanner, airshow announcer' };

// part, name, who, text (what they say), kind (which start function in main.js), def, pay (when it's done)
export const CHAPTERS = [
  // ---------- flying school ----------
  { part: 0, name: 'First Solo', who: 'mara', kind: 'landing', def: { plane: 'c172', at: 'WMR', time: 'day', km: 2.4, stars: 1 }, pay: 3000, text: 'Welcome to the islands! Nobody learns to fly from a book, so take the Cessna and bring it down on our little strip. Throttle down early, follow the blue frames, and lift the nose just before the wheels touch. I am the one waving.' },
  { part: 0, name: 'Around the Lagoon', who: 'mara', kind: 'race', def: race('keys'), plane: 'c172', time: 'day', pay: 4000, text: 'You can land. Now learn to steer. There are rings floating over the Coral Keys. Look at the next ring, never at the one you are in, and turn a little earlier than you think.' },
  { part: 0, name: 'Morning Mail', who: 'mara', kind: 'drop', def: { plane: 'c172', zones: ['moor', 'oak'], each: 1, time: 'morning', km: 2.2, h: 180, par: [78, 50, 20] }, pay: 5000, text: 'The road is flooded, and a farm and a summer camp are waiting for their mail. Fly over the orange smoke and throw a parcel out when the ring lies on the cross.' },
  { part: 0, name: 'Somebody Is Missing', who: 'mara', kind: 'special', def: { ...special('student'), par: [260, 380, 600] }, pay: 9000, text: 'One of my students has not come back, and the weather is turning bad. You know this sky by now. Find the red Cessna, fly up beside it, and bring them both home. If you do, the old Extra in the hangar is yours.' },
  // ---------- working pilot ----------
  { part: 1, name: 'The Right Seat', who: 'osei', kind: 'landing', def: { plane: 'b737', at: 'HLD', time: 'morning', km: 6, stars: 1 }, pay: 6000, text: 'Mara says you are good. We will see. This is a 737, with 160 people behind you, and it does nothing in a hurry. Everything you do now happens five seconds later. Think ahead and give me a smooth one.' },
  { part: 1, name: 'Smoke over Westmoor', who: 'falk', kind: 'fire', def: { plane: 'cl415', site: 'west', n: 5, time: 'golden', from: 250, km: 4, h: 260, tank: 1, stars: 1, par: [220, 360, 600] }, pay: 9000, text: 'Every pilot on the islands gets this call sooner or later. The woods behind Westmoor are burning. The water bomber is full and the engines are running. Go in low, and pour just before you reach the flames.' },
  { part: 1, name: 'Water for the Rally', who: 'falk', kind: 'drop', def: { plane: 'c130', zones: ['lake'], each: 3, time: 'day', km: 4.5, h: 330, par: [80, 55, 25] }, pay: 9500, text: 'Sixty rally drivers are stuck in the desert without water. The Hercules is loaded. Come in level, wait until the ramp is down, and let the crates go one after the other.' },
  { part: 1, name: 'Three Sailors', who: 'falk', kind: 'special', def: { ...special('raft'), par: [220, 360, 640] }, pay: 11000, text: 'A sailing boat went down in the night. All we have is a circle on the map and three people in a rubber raft. They have flares. Please hurry.' },
  { part: 1, name: 'Two Ropes', who: 'falk', kind: 'special', def: { ...special('climbers'), par: [200, 300, 480] }, pay: 12000, text: 'You asked if you may fly the helicopter. Today you may. Two climbers are stuck below the summit of Halden Peak. Forget everything about runways: let go of the controls and it simply waits for you.' },
  { part: 1, name: 'Seabright in the Fog', who: 'osei', kind: 'landing', def: { plane: 'b737', at: 'SBY', time: 'morning', weather: 'fog', km: 6.5, stars: 2 }, pay: 13000, text: 'Every other airline has cancelled. We have not. You will not see the runway until the last moment, so trust your instruments and the blue frames. Bring it in, and I will sign one of our 737s over to you.' },
  // ---------- on the carrier ----------
  { part: 2, name: 'Live Range', who: 'reyes', kind: 'strike', def: { plane: 'f16', range: 'raven', what: ['stack', 'truck'], time: 'day', from: 60, km: 7, h: 650, par: [170, 260, 420] }, pay: 10000, text: 'So you can fly people and parcels. Let us see how you handle something fast. Old containers and trucks on the Raven range, practice bombs only. The ring on the ground shows where they land.' },
  { part: 2, name: 'Two Hundred Meters', who: 'reyes', kind: 'landing', def: { ...land('deck'), plane: 'f18' }, pay: 16000, text: 'My ship is 330 meters long, and you get 240 of them. No flare, no floating. Fly it straight into the cables like you mean it. If you miss them, full throttle and go around. Everybody misses once.' },
  { part: 2, name: 'A Long Way from Home', who: 'reyes', kind: 'special', def: { ...special('thirst'), par: [110, 180, 320] }, pay: 14000, text: 'You are nearly dry and we are 200 miles away. There is a Hercules up there with a hose and a small basket. Small hands, small moves. If you chase the basket, it wins.' },
  { part: 2, name: 'Under the Radar', who: 'reyes', kind: 'race', def: race('fjord'), plane: 'f18', time: 'golden', pay: 13000, text: 'In from the sea, under the red bridge and up the fjord, below the clifftops all the way. It is a training route. It is also the most fun we are allowed to have.' },
  { part: 2, name: 'Straight Down', who: 'reyes', kind: 'special', def: { ...special('down'), par: [300, 430, 700] }, pay: 18000, text: 'The marines have lent us something strange: a jet that lands like an elevator. Slow down behind the ship, press J, and it stops in the air. Try not to look as surprised as I did.' },
  { part: 2, name: 'Black Water', who: 'reyes', kind: 'landing', def: { ...land('pitch') }, pay: 26000, text: 'No moon, some wind, and a deck that looks like a postage stamp. I have seen pilots with a thousand hours turn around and go home. Do this and there is a Super Hornet with your name under the cockpit.' },
  // ---------- show season ----------
  { part: 3, name: 'Westmoor Air Day', who: 'bo', kind: 'show', def: { plane: 'spitfire', at: 'WMR', time: 'day', secs: 75, par: [3200, 1700, 600] }, pay: 12000, text: 'Ladies and gentlemen! That is what I will shout, and then everybody looks at you. Turn on your smoke, stay close, and never do the same thing twice in a row. They have come a long way.' },
  { part: 3, name: 'The Cover Picture', who: 'bo', kind: 'special', def: { ...special('giant'), par: [140, 220, 380] }, pay: 14000, text: 'The biggest plane in the world is coming to the show, and I need it on every poster. Five pictures, from close by. Fly into the ring, match its speed, and hold still.' },
  { part: 3, name: 'Around the Crater', who: 'bo', kind: 'race', def: race('ember'), plane: 'extra', time: 'golden', pay: 15000, text: 'The sponsors want fire, so we put the rings around a volcano. The last one hangs inside the crater. No, it is not going to go off. Probably.' },
  { part: 3, name: 'The Main Event', who: 'bo', kind: 'show', def: { plane: 'f22', at: 'SBY', time: 'golden', secs: 90, par: [5000, 2800, 1200] }, pay: 22000, text: 'The last show of the summer, over the city, at sunset. The Raptor can do things that look like a mistake. Do all of them. Afterwards you can keep the Spitfire. It likes you.' },
  // ---------- legends ----------
  { part: 4, name: 'The Worst Night of the Year', who: 'falk', kind: 'special', def: { ...special('gale'), par: [250, 400, 700] }, pay: 24000, text: 'I would not ask if there was anybody else. A fishing boat has gone down in the storm, six people. Every other plane is on the ground. You are the only one I know who would even try.' },
  { part: 4, name: 'Silence', who: 'osei', kind: 'landing', def: { ...land('silent') }, pay: 30000, text: 'Flight 41, both engines have stopped, and nobody knows why. You are in that seat because you are the one I would want there. No throttle, no second try. Glide it to Southport.' },
  { part: 4, name: 'The Dream', who: 'mara', kind: 'landing', def: { ...land('dream') }, pay: 60000, text: 'Do you remember the Cessna? Same runway lights, same blue frames, same sky. This one only has six engines. The Mriya needs somebody who will look after it, and we all voted. Bring it home. It is yours.' },
  // ---------- wind and canvas ---------- (new parts go at the end: save.career counts the chapters)
  { part: 5, name: 'No Engine at All', who: 'mara', kind: 'special', def: { ...special('warm'), par: [240, 330, 540] }, pay: 14000, text: 'You have flown six engines. Now try none. I learned on a glider like this one when I was fourteen, and I still think it is the only honest way to fly. The warm air is under the clouds. Follow the eagles, they never get it wrong.' },
  { part: 5, name: 'Last Light', who: 'mara', kind: 'landing', def: { ...land('hush') }, pay: 14000, text: 'Hear that? That is what it sounds like when nothing is running. Bring her home to Westmoor before it gets dark. If you are too high, open the air brakes. If you are too low, say something nice to her.' },
  { part: 5, name: 'Like a Hundred Years Ago', who: 'bo', kind: 'show', def: { plane: 'stearman', at: 'KVL', time: 'golden', secs: 85, par: [2600, 1400, 600] }, pay: 18000, text: 'No jets this time. One biplane, one brass band, and half the valley sitting on hay bales. My grandfather did this show in 1931. He forgot his trousers in the other plane. You only have to loop and roll.' },
  { part: 5, name: 'Across the Water', who: 'falk', kind: 'special', def: { ...special('cross'), par: [440, 560, 800] }, pay: 22000, text: 'There is a sick child at the airfield on the mesa, and medicine here. Every engine on the coast is full of volcano ash. Then Mara looked at me and said: a glider has no engine. So. Climb first, and only then go.' },
  { part: 5, name: 'Midnight at Seabright', who: 'mara', kind: 'landing', def: { plane: 'stearman', at: 'SBY', time: 'night', km: 3.6, stars: 2 }, pay: 30000, text: 'Everybody is down at the bay tonight, the whole lot of them: Osei, Falk, the commander, even Bo. They do not know that you are coming. Fly in low over the water, right through the fireworks, and put my old biplane down on the city runway. She is yours now. Happy landings, my friend.' },
  // ---------- salt water ----------
  { part: 6, name: 'No Runway Needed', who: 'falk', kind: 'special', def: { ...special('fjord'), par: [200, 280, 440] }, pay: 15000, text: 'There is a village at the end of Raven Fjord with twelve houses and not one flat field. For seventy years the only way in has been the Beaver. Come down on the water, keep the nose a little up, and let her float to the dock by herself.' },
  { part: 6, name: 'Two Bags of Letters', who: 'mara', kind: 'special', def: { ...special('mail'), par: [350, 470, 720] }, pay: 17000, text: 'You remember your first mail flight? You threw it out of the window. This time people want to say hello, so please stop. Tern Bay first, then the harbour in Seabright. To take off again, turn away from the beach and give her everything.' },
  { part: 6, name: 'The Silver Spitfire', who: 'bo', kind: 'special', def: { ...special('silent'), par: [240, 330, 500] }, pay: 18000, text: 'A friend of mine bought an old silver Spitfire. Wonderful plane, terrible radio. Now it is dark up north, nobody can reach him, and he has no idea where he is. You know how this goes. Find him, and bring him home.' },
  { part: 6, name: 'Wider than the Runway', who: 'reyes', kind: 'landing', def: { ...land('crab') }, pay: 26000, text: 'Eight engines, wings as wide as my flight deck is long, and tonight the wind comes straight from the side. The crew is sixty years younger than the plane. Point the nose into the wind, keep the wings level, and do not let it drift.' },
  { part: 6, name: 'House Call', who: 'falk', kind: 'special', def: { ...special('doctor'), par: [500, 650, 900] }, pay: 34000, text: 'It is raining, it is dark, and somebody at Palm Bay cannot wait until morning. I am the doctor, so pick me up at South Beach. There are lights on the buoys. The Beaver is yours after this. I have signed the papers already, so please do not sink her.' },
].map((c, i) => ({ ...c, id: 'c' + i, i, about: WHO[c.who], plane: c.plane || c.def.plane, def: { stars: 2, about: '', ...c.def, id: 'career-' + i, name: c.name, pay: 0 } }));

export const chapter = () => save.career || 0; // how many are done
export const gift = (c) => (CHAPTERS.filter((q) => q.part === c.part).pop() === c ? PARTS[c.part].gift : null);
export const kindOf = (c) => ({ landing: 'Landing', race: 'Ring race', drop: 'Cargo drop', fire: 'Firefighting', strike: 'Target practice', show: 'Airshow', special: 'Special flight' }[c.kind]);
// where it happens, for the map
export function place(c) {
  const d = c.def;
  if (c.kind === 'landing' || c.kind === 'show') return { sel: d.at };
  if (d.kind === 'search') return { area: { x: d.at[0], z: d.at[1], r: d.r } };
  if (c.kind === 'special') return { waypoint: { x: (d.at || d.path || d.from)[0], z: (d.at || d.path || d.from)[1] } };
  return null;
}
// a chapter is done: what goes on the bill, and the plane you get (or money, if you have it already)
export function complete(c) {
  if (c.i !== chapter()) return null; // (flown again, just for fun)
  save.career = c.i + 1;
  const rows = [[`Chapter ${c.i + 1}`, c.pay]], id = gift(c);
  let plane = null;
  if (id && save.owned.includes(id)) rows.push([`${byId[id].name}: you have one`, Math.round(byId[id].price * 0.4)]);
  else if (id) save.owned.push(id), (plane = byId[id]);
  store(true);
  return { rows, plane, part: id ? PARTS[c.part].name : '' };
}
