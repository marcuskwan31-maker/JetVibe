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
| Pause | `Esc` or `P` | ❚❚ button |

Tick **Flight-sim controls** on the title screen if you want `S` / pulling back to be nose up.

## How it works

- `public/js/world.js` makes the world: the ground height comes from noise, so it never ends.
  It's built in 1200 m squares (chunks) around the jet, with trees, villages, water, sky and clouds.
- `public/js/jet.js` is the jet's model and its flight physics (banking turns, speed from
  the throttle, climbing slows you down, diving speeds you up, too slow and the nose drops).
- `public/js/audio.js` makes all the sound in code: the engine, the wind and the chill music.
- `public/js/main.js` runs the game: camera, controls, HUD, crashing and respawning.

## Running it on your computer

Open the `public` folder with any small web server (the game uses JavaScript modules, so
double-clicking `index.html` won't work). Vercel serves the `public` folder online.
