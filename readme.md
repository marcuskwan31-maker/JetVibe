# JetVibe

A chill 3D jet flying game. No missions, no rush: fly over an endless low-poly world of
mountains, forests, lakes and little villages.

Made with [Three.js](https://threejs.org) (in `public/vendor`, so it doesn't need any other website).

## Controls

| Action | Keys | Phone |
| --- | --- | --- |
| Nose up / down | `W` / `S` (or arrows) | left stick up / down |
| Roll left / right | `A` / `D` (or arrows) | left stick left / right |
| Turn (rudder) | `Q` / `E` | |
| Throttle up / down | `Shift` / `Ctrl` | right slider |
| Camera (chase, far, cockpit) | `C` | |
| Graphics quality | `G` or tap the GRAPHICS bars | tap the bars |
| Sound on / off | `M` | 🔊 button |
| Record a video (start / stop) | `R` | |
| Pause | `Esc` or `P` | ❚❚ button |

Tick **Flight-sim controls** on the title screen if you want `S` / pulling back to be nose up.

## How it works

- `tools/make-terrain.js` makes the terrain once and saves it as `public/terrain/heightmap.bin`:
  ridged noise with domain warping, gullies that follow the slope, hydraulic erosion with 1.2 million
  water droplets (sediment capacity, erosion and deposition), a 40 degree slope limit, and a long lake
  along the start flight path so there's no rock in the way. The map wraps around, so the world never
  ends. Run `node tools/make-terrain.js` again after changing it (takes about a minute).
- `public/js/world.js` loads that file and builds the world from it in 1200 m squares (chunks)
  around the jet, with trees and villages.
- `public/js/sea.js` is the water: 64 waves of different lengths and directions, each moving at
  the real speed for its length (deep water: speed = square root of g × length / 2π). The water
  reflects a mirrored render of the scene, bent by the waves, more at low angles (Fresnel). It's
  turquoise where it's shallow, foams at the shore and on the highest crests, and gets a wake
  with spray when you fly low over it.
- `public/js/materials.js` has the physically based materials. Terrain: rock texture projected from
  three sides (triplanar) in three sizes, layered strata, grass only on gentle slopes, snow only high
  up and never on steep rock, dark wet stone at the waterline. Jet: painted panel lines, rivets, bare
  metal on worn edges and soot behind the engine, each with its own roughness, metalness and bump.
  It also makes the environment map (the sky reflected in everything) and the mountain shadows.
- Lighting: one sun with soft shadows, plus the environment map. No other lights.
- `public/js/skymodel.js` + `public/js/atmosphere.js` are the sky and the air. The sky is worked
  out with Rayleigh scattering (air molecules, which make it blue) and Mie scattering (haze, the
  glow around the sun), with the sun about 10 degrees above the horizon; its light gets redder
  crossing all that air. After the scene is drawn, every pixel marches through the air between
  the camera and what it sees, adding haze and height fog, and at every step checks whether the
  mountains block the sun there, so you get real light shafts. Far away, everything fades into
  the colour of the sky.
- `tools/make-cloud-noise.js` makes a 64 x 64 x 64 3D noise texture for the clouds once and
  saves it as `public/clouds/noise3d.bin`: Perlin-Worley noise (billowy Perlin mixed with Worley
  cells) for the shapes, and Worley noise in three sizes for the details. It tiles in every
  direction. Run `node tools/make-cloud-noise.js` again after changing it (takes a few seconds).
- `public/js/clouds.js` is the clouds, ray-marched through that noise: a broken layer above the
  peaks (1850-2650 m), and six separate clouds along the start flight path, low enough to fly
  through. Every sample along the ray also takes a few steps towards the sun to see how much cloud
  is in the way (self-shadowing), and light scattered forward makes the edges facing the sun glow.
  The jet pushes a tunnel into any cloud it flies through, which slowly closes up again. Every
  pixel starts its march at a random offset (jitter), so there's fine grain instead of banding.
  The clouds are marched at half the resolution (full size on small screens) in their own pass in
  `atmosphere.js`, then blended in with the air, so the jet and the mountains keep sharp edges.
  Higher graphics settings take more steps.
- `public/js/film.js` is the film finish, the very last step before the screen. While you play,
  motion blur comes from a velocity buffer: how far every pixel moved since the last frame
  (the camera's motion worked out from the depth, plus the jet's own motion drawn on top, so
  the jet stays sharp while the world rushes past). Then bloom only on really bright things
  (the sun, its glints on the water), a filmic tone curve with a long soft shoulder so the sky
  never clips to white, warm highlights and blue shadows, a light vignette, a touch of lens
  fringing (red and blue split apart) towards the edges, and fine film grain.
- Recording: press `R` to start and again to stop; the video downloads as a `.webm` file
  (60 frames a second, no HUD, no sound; needs Chrome or Edge). Every video frame is the
  average of 8 pictures taken while a 180 degree shutter is open, so moving things get real
  motion blur. That's slow, so the game runs in slow motion while recording, but the video
  plays at normal speed. `public/js/recorder.js` packs the video into the file itself.
- `public/js/jet.js` is the jet's model and its flight physics (banking turns, speed from
  the throttle, climbing slows you down, diving speeds you up, too slow and the nose drops).
- `public/js/audio.js` makes all the sound in code: the engine, the wind and the chill music.
- `public/js/main.js` runs the game: camera, controls, HUD, crashing and respawning.

## Running it on your computer

Open the `public` folder with any small web server (the game uses JavaScript modules, so
double-clicking `index.html` won't work). Vercel serves the `public` folder online.
