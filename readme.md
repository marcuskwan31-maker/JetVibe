# JetVibe

A 3D flying game in the browser. Fly real planes over the Halden Isles, a 65 km map with 16
airports, fjords, a city, a volcano and a desert. Take contracts, race through gates, practise
difficult landings, put out forest fires, land on an aircraft carrier, hover over a mountain hut, buy
bigger planes, and fly with friends.

Made with [Three.js](https://threejs.org) and [PeerJS](https://peerjs.com). Everything the game needs
is in `public`; only flying together uses other services (PeerJS's free server and public STUN
servers, so the players' browsers can find each other).

## Planes

| Plane | Kind | Price |
| --- | --- | --- |
| Cessna 172 | Light aircraft | yours from the start |
| Schleicher ASK 21 | Glider, no engine at all | $14,000 |
| Boeing-Stearman PT-17 | Biplane with open seats | $24,000 |
| F-16 Fighting Falcon | Fighter | yours from the start |
| Spitfire Mk IX | Warbird | $30,000 |
| P-51D Mustang | Warbird | $42,000 |
| Extra 330 | Aerobatic plane | $55,000 |
| DHC-2 Beaver | Floatplane, lands on the sea and on runways | $62,000 |
| Douglas DC-3 | Airliner from the 1930s | $72,000 |
| Boeing 737-800 | Airliner | $90,000 |
| Airbus H145 | Rescue helicopter | $120,000 |
| Canadair CL-415 | Water bomber | $140,000 |
| A-10 Thunderbolt II | Attack jet | $175,000 |
| C-130J Hercules | Tactical transport | $210,000 |
| Gulfstream G650 | Business jet | $230,000 |
| F-14 Tomcat | Fighter with wings that swing | $245,000 |
| F/A-18E Super Hornet | Fighter | $260,000 |
| Boeing CH-47 Chinook | Transport helicopter | $275,000 |
| MiG-29 | Fighter | $285,000 |
| F-22 Raptor | Fighter | $320,000 |
| Boeing 787-9 | Airliner | $340,000 |
| V-22 Osprey | Tiltrotor: half helicopter, half plane | $390,000 |
| Airbus Beluga XL | Heavy transport | $460,000 |
| F-35B Lightning II | Fighter that can hover | $520,000 |
| Boeing 747-400 | Heavy transport | $560,000 |
| Airbus A380 | Heavy transport | $690,000 |
| Concorde | Supersonic | $780,000 |
| Boeing B-52 Stratofortress | Bomber | $840,000 |
| Antonov An-225 Mriya | Heavy transport | $950,000 |
| Northrop B-2 Spirit | Stealth bomber | $1,150,000 |
| SR-71 Blackbird | Supersonic | $1,400,000 |

Every plane has its own handling, paint schemes and a cockpit after the real one. The airline names on them are made up.
The space shuttle Buran is only lent to you, for a landing without engines.

## Earning money

- **Career**: a story in seven parts, told by the people you fly for. Each part ends with a plane you get
  to keep. The biggest one is the Antonov An-225, and after it come two quieter parts in small old planes.
- **Contracts**: fly passengers, freight, express parcels or a photo run from one airport to another.
  A gentle landing earns a bonus.
- **Ring races** and **landing challenges**, with bronze, silver and gold. In three of the landings
  there is no engine, so you glide down (once in a space shuttle), and three are on the aircraft carrier.
- **Gliding**: a winch pulls the ASK 21 up, and after that only warm air keeps you there (`soaring.js`). It
  rises under the separate clouds, where eagles circle, and where the wind blows against a mountain. Hold
  Ctrl for the air brakes.
- **Fireworks**: at night over the bay by Seabright City (`fireworks.js`), and on December 31 and January 1
  at every airport.
- **Rocket launches**: from the red mesa in the south west, every few minutes (`rocket.js`). The first stage
  flies back and lands on its legs. Fly right beside it for a prize, or clear the balloons out of its way in
  "Clear the Sky".
- **Special flights**: lead a lost plane home, fill up behind a tanker, photograph a giant from close by,
  stay right behind a display pilot in a canyon, find a life raft, winch people off a mountain or a volcano,
  put a jet down on an oil platform, or carry a lighthouse lamp, a stuck plane and roof machines on a rope
  under the Chinook.
- **Cargo drops**: crates on parachutes out of the C-130, the DC-3 and the Chinook, and small parcels out of
  the Cessna and the biplane.
- **Airshows**: displays where tricks close to the crowd score points. Smoke gives 25% extra.
- **Radio**: the tower talks to you, and in free flight people sometimes ask for a favour that pays.
- **Floatplane**: the Beaver lands on any stretch of sea. Ten docks with orange buoys pay you when you float
  up to them, "Island mail" contracts stop at one on the way, and three special flights are made for it.
- **Weather balloons**: 40 are lost around the islands. Fly through one to bring it back; the small map
  shows the ones nearby.
- **Target practice**: the fighters, the A-10, the B-2 and the B-52 carry practice bombs. Challenges and contracts
  are at three ranges far away from the towns (red and white targets on the map). They only
  work on the practice targets, never near towns and airports.
- **Firefighting**: touch the sea gently in the CL-415 to fill its tank, then fly low over the flames and
  pour. Four challenges (the plane is lent), contracts, and in free flight with your own CL-415 there is
  always a forest burning somewhere.
- **Daily challenge**: a new one every day, the same for everyone. Any medal wins the prize, and each day in
  a row makes it bigger.
- **Badges**: more than 40 of them in the logbook, each with prize money.
- **Stunts**: low passes, rolls, loops, near misses, flying under the red bridge. The same trick over
  and over pays less each time.
- **Discoveries**: find the landmarks and the whales, and land at every airport and helipad.

In ring races your best run flies along as a see-through ghost plane (it can be turned off in the
settings). Progress is saved in your browser.

## Controls

| Action | Keys | Phone |
| --- | --- | --- |
| Nose up / down | `W` / `S` or arrows | left stick |
| Roll left / right (steer on the ground) | `A` / `D` or arrows | left stick |
| Rudder | `Q` / `E` | |
| Throttle | `Shift` / `Ctrl`, or the buttons | slide the bar, or the buttons |
| Stop on the ground | throttle to 0 | same |
| Next camera / cockpit | `C` / `B` | camera button |
| Free the mouse, or lock it again | `V` | |
| Guide me to the nearest runway | `F` | landing button |
| Drop a bomb / switch size | `Space` / `T` | the round button / the weapon's name |
| Pour water (CL-415) | hold `Space` | hold the round button |
| Let a crate go (C-130, DC-3, Chinook, Osprey, Cessna, Beaver) | `Space` | the round button |
| Hover, or fly on (F-35B, V-22) | `J` | hover button |
| Airshow smoke (pick the colour in the hangar) | `N` | smoke button |
| Look around, zoom | move the mouse, scroll | drag |
| Map and waypoints | `Tab` | map button |
| Landing gear by hand (normally automatic) | `L` | |
| Hide the instruments | `H` | |
| Graphics quality, sound | `G`, `M` | settings, sound button |
| Record a video | `R` | |
| Pause | `Esc` or `P` | pause button |

Hovering (the helicopters, and the F-35B and V-22 after `J`): `W` / `S` go forwards and back, `A` / `D` turn,
`Q` / `E` go sideways, `Shift` / `Ctrl` straight up and down. Let go of everything and it stays where it is.

The weather (clear, rain, storm, fog) and the time of day are picked under **Fly**. The pause menu has a
**photo mode** and a **replay** of the last 25 seconds; there's a replay after every mission too.

The landing guide says what to do next (slow down, turn, hold the nose there) and **Landing help**
steadies the plane on the way down. Both can be turned off in the settings.

Turn on **Flight-sim controls** in the settings if you want `S` to be nose up.

## Flying together

One player creates a room and shares the four-letter code; the others type it in. The browsers talk
straight to each other, and nothing is stored. Some networks block this kind of connection.

The host can start a ring race for the whole room (`duel.js`): everybody loads, waits in the air for the
countdown and flies the same rings, in their own plane or all in the same one. Each game keeps its own clock
from the start signal and tells the others which gate it is at. After a crash you go on from the last gate.

## Installing it

**Install for Windows** on the home screen (in Edge or Chrome) puts JetVibe in the Start menu, with its
own window. It then also works without internet; only flying together needs it. With internet it always
uses the newest version.

**Download for Android** shows up instead on Android phones and tablets. It downloads `public/JetVibe.apk`,
a small app that opens the website full screen (it needs Chrome on the phone). It has to be started once
with internet; from then on it works without, and it gets every update of the website by itself. The APK
only has to be built again to change its name, icon or web address: it's made with Bubblewrap in
`%LOCALAPPDATA%\JetVibeAndroid` (settings, signing key and password are kept there, never in this repo;
keep them safe, because updates must be signed with the same key). `public/.well-known/assetlinks.json`
tells Android that the app and the website belong together.

`public/sw.js` keeps the copy of the game. After changing anything in `public`,
run `node tools/offline.mjs` so that its list of files is right.

## Running it on your computer

Serve the `public` folder with any small web server and open it. (Double-clicking `index.html` won't
work, because the game uses JavaScript modules.) Vercel serves the same folder online.

## What is where

| File in `public/js` | What it does |
| --- | --- |
| `main.js` | sets everything up and runs the game: states, controls, cameras |
| `ui.js`, `hud.js`, `map.js` | menus, flight instruments, maps |
| `fleet.js`, `flight.js`, `hover.js` | the planes' numbers, how they fly and roll, and how some of them hover |
| `planes.js`, `liveries.js` | the plane models and their paint |
| `cockpit.js`, `cockpitkit.js`, `cockpits.js` | the view from the pilot's seat, the parts and instruments it's made of, and every plane's own cockpit |
| `missions.js`, `save.js` | contracts, races, landings, target and fire challenges, stunts; what the game remembers |
| `specials.js`, `career.js` | the special flights and the planes that fly along; the story |
| `logbook.js`, `ghost.js` | badges and the challenge of the day; your best run in a race, recorded and shown again |
| `landing.js`, `weapons.js`, `fires.js`, `drops.js`, `tips.js` | the landing guide and help; bombs and targets; forest fires, smoke and water; crates on parachutes; tips for the loading screens |
| `radio.js`, `events.js` | the tower and other pilots on the radio; favours in free flight |
| `replay.js`, `smoke.js`, `balloons.js` | replays and photo mode; airshow smoke; weather balloons |
| `net.js`, `duel.js`, `traffic.js` | flying together; racing friends; parked planes and other air traffic |
| `worlddata.js` | where every island, airport, town, road and landmark is |
| `ground.js`, `groundpaint.js`, `groundworker.js`, `nearby.js`, `worldnoise.js` | the land, its colours and its trees |
| `scenery.js`, `bridge.js`, `carrier.js`, `pads.js`, `docks.js`, `life.js` | airports, the city, towns, ships, the red bridge; the aircraft carrier; helipads; docks for the floatplane; cars, airport trucks, gulls and whales |
| `weather.js` | rain, thunderstorms and fog |
| `sea.js`, `clouds.js`, `atmosphere.js`, `skymodel.js`, `soaring.js` | water, clouds, air and sky; rising air for gliders |
| `materials.js`, `rockworker.js`, `effects.js`, `film.js`, `picture.js` | shared materials, smoke and trails, the final look, the picture's size |
| `audio.js`, `recorder.js` | all the sound (made in code), video recording |
| `install.js` | the install button, and starting the offline copy |

## Rebuilding the world and the planes

`blender -b -P <script> -- ...` runs a script without opening Blender's window.

- `node tools/make-world.mjs <folder>` builds the terrain from `worlddata.js` and paints the map
  picture into `<folder>`. Run it after moving anything in `worlddata.js`. Then
  `blender -b -P tools/blender/to_webp.py -- <folder>/world_color.png public/world/color.webp 4096 86`
  turns that picture into the small file the game loads.
- `node tools/make-world.mjs <folder> --add=ID,ID` only puts new airports from `worlddata.js` into the
  world there is, and leaves everything else as it was. It needs the last `world_color.png` in `<folder>`.
- `node tools/make-cloud-noise.js` makes the noise the clouds are shaped from.
- `blender -b -P tools/blender/planes.py -- <plane> public/planes` models one plane (`c172`, `f16`,
  `an225` and so on) and exports it. `planekit.py` has the building tools it uses.
- `blender -b -P tools/blender/trees.py -- <folder>` makes the tree pictures.

## Speed

Graphics go from 1 to 6 (4 is the default, 2 on phones). If a computer can't hold 60 frames a second,
the game lowers the sharpness a little by itself and raises it again when it can.

On 1 to 3 the world is drawn smaller, with smooth edges, and then made as big as the screen by a step
that follows the edges (`picture.js`, the method of AMD's FidelityFX Super Resolution 1, MIT licence),
so low graphics have fewer trees and simpler clouds but no blocky pixels.
