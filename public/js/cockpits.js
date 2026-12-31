// The cockpits themselves, each one after the real thing: what the panel looks like, screens or
// round dials, a yoke, a stick between the knees or one at the side, and which windows there are.
// Each returns { group, column(pitch, roll), levers(throttle), ... }; the pilot's eye is at (0, 0, 0),
// -z is forward, meters. G.screens and G.dials are the painted instruments (only drawn if they're used).
import * as THREE from 'three';
import { Build, shield, screens, dials, yoke, horn, stick, levers, plate, fan } from './cockpitkit.js';

// the front panel of the big planes leans back a little: how far forward it is at height y
const LEAN = -0.155, face = (T, y) => -0.75 + (T - 0.04 - y) * 0.155;
// the six main dials: speed, horizon, height / turn (or Mach), compass, climb
const six = (cx, y, dx, dy, r, z, tilt = 0) => [0, 1].flatMap((j) => [0, 1, 2].map((i) => [cx + (i - 1) * dx, y - j * dy, z(y - j * dy), r, i, j, tilt]));

// ---------- two seats side by side ----------
// the hull around them: glareshield, panel, sills, window posts, roof, back wall
function hull(b, o) {
  const { cx, W = -0.68, T = -0.2, up = 0.4, wall = 'beige', panel = 'panel', frame = 'frame', post = 0.075, middle = 0.06, posts = [[-0.2, 0.08]], arch = 0.05, roof = 'dark', eyebrows = false, chin = false } = o, E = cx * 2 - W;
  shield(b, W - 0.06, E + 0.06, T, -0.7, -1.3, 'shield', arch, 0);
  const top = Array.from({ length: 13 }, (_, i) => [W - 0.07 + ((E - W + 0.14) * i) / 12, i / 6 - 1]);
  b.strip(panel, top.map(([x, u]) => [x, T - 0.045 - arch * u * u, face(T, T - 0.045 - arch * u * u)]), top.map(([x]) => [x, -0.95, -0.64]));
  b.bar(frame, [cx, T - 0.02, -1.22], [cx, up + 0.06, -0.82], middle, 0.07);
  for (const s of [W, E]) {
    const k = s === W ? -1 : 1;
    b.bar(frame, [s, T - 0.03, -0.98], [s, up + 0.05, -0.62], post, 0.08);
    for (const [z, w] of posts) b.bar(frame, [s + k * 0.18, T - 0.05, z], [s + k * 0.08, up + 0.05, z + 0.1], w, 0.09);
    b.bar(wall, [s - k * 0.01, T - 0.02, -1.0], [s + k * 0.21, T - 0.05, 0.6], 0.09, 0.07);
    b.bar(frame, [s, up, -0.68], [s + k * 0.1, up, 0.6], 0.08, 0.1);
    if (chin) {
      // more windows below the sill, as in the Hercules
      const low = T - 0.27;
      b.sheet(wall, [s, low, -1.05], [s + k * 0.24, low, 0.9], [s + k * 0.24, -1.1, 0.9], [s, -1.1, -1.05]);
      b.bar(wall, [s, low, -1.0], [s + k * 0.22, low, 0.6], 0.07, 0.05);
      for (const z of [-0.62, -0.2, 0.2]) b.bar(wall, [s + k * (0.1 + z * 0.1), T - 0.04, z], [s + k * (0.1 + z * 0.1), low, z], 0.05, 0.05);
      b.sheet(wall, [s + k * 0.2, T, 0.2], [s + k * 0.24, T, 0.9], [s + k * 0.24, low, 0.9], [s + k * 0.2, low, 0.2]);
    } else b.sheet(wall, [s, T - 0.03, -1.05], [s + k * 0.24, T - 0.05, 0.9], [s + k * 0.24, -1.1, 0.9], [s, -1.1, -1.05]);
    // the roof, or windows in it
    const z0 = eyebrows ? 0.08 : -0.66;
    b.sheet(roof, [s + k * 0.05, up - 0.02, z0], [s + k * 0.12, up - 0.02, 0.9], [cx, up + 0.16, 0.9], [cx, up + 0.14, z0]);
    if (eyebrows) b.bar(frame, [s + k * 0.1, up, 0.08], [cx, up + 0.13, 0.08], 0.05, 0.08), b.bar(frame, [cx + k * 0.24, up + 0.05, -0.74], [cx + k * 0.24, up + 0.1, 0.1], 0.04, 0.05);
    const last = Math.max(...posts.map((p) => p[0])) + 0.25;
    b.sheet(wall, [s + k * 0.2, T, last], [s + k * 0.24, T, 0.9], [s + k * 0.1, up, 0.9], [s + k * 0.1, up, last]);
    b.bar(frame, [s + k * 0.02, up + 0.03, -0.66], [cx, up + 0.1, -0.86], 0.08, 0.1);
  }
  if (!eyebrows) b.sheet(roof, [W, up + 0.03, -0.66], [cx, up + 0.12, -0.84], [E, up + 0.03, -0.66], [cx, up + 0.15, -0.3]);
  b.sheet('dark', [W - 0.25, T, 0.9], [E + 0.25, T, 0.9], [E + 0.25, up + 0.2, 0.9], [W - 0.25, up + 0.2, 0.9]);
  b.sheet('dark', [W - 0.25, -1.1, 0.9], [E + 0.25, -1.1, 0.9], [E + 0.1, -1.1, -1.1], [W - 0.1, -1.1, -1.1]);
  // the other seat
  b.box('leather', 0.46, 0.7, 0.12, [cx * 2, -0.35, 0.28], [-0.12, 0, 0], null, 0.04);
  b.box('leather', 0.46, 0.12, 0.44, [cx * 2, -0.68, 0.04], [0, 0, 0], null, 0.04);
  return { cx, W, E, T, up, panel };
}
// the row of knobs under the lip (autopilot)
function modePanel(b, { cx, T }, w = 1.02, mat = 'dark') {
  b.box(mat, w, 0.062, 0.05, [cx, T - 0.032, -0.695], [-0.1, 0, 0], null, 0.008);
  b.buttons(Math.round(w * 23), 2, w * 0.96, 0.05, [cx, T - 0.032, -0.669], [-0.1, 0, 0], { knobs: 0.35, lit: 0.35, seed: 71 });
}
function overhead(b, { cx, up, panel }, w = 0.62, mat = panel) {
  b.box(mat, w, 0.05, 0.62, [cx, up + 0.075, -0.36], [0.24, 0, 0], null, 0.01);
  b.buttons(Math.round(w * 21), 11, w * 0.94, 0.56, [cx, up + 0.045, -0.35], [Math.PI / 2 + 0.24, 0, 0], { knobs: 0.35, lit: 0.4, seed: 44 });
}
function pedestal(b, cx, w = 0.34, mat = 'dark') {
  b.box(mat, w, 0.5, 0.75, [cx, -0.83, -0.33], [0.12, 0, 0], null, 0.02);
  b.buttons(6, 8, w * 0.82, 0.34, [cx, -0.555, -0.14], [-Math.PI / 2 + 0.12, 0, 0], { knobs: 0.5, lit: 0.3, seed: 33 });
}
function gearHandle(b, x, y, z) {
  b.box('metal', 0.012, 0.07, 0.03, [x, y, z], [0.4, 0, 0]);
  b.cyl('white', 0.022, 0.022, 0.014, [x, y - 0.03, z + 0.02], [0, 0, Math.PI / 2]);
}
const both = (a, c) => (p, q) => (a(p, q), c(p, q));

function b737(G) {
  const b = new Build(), h = hull(b, { cx: 0.52 }), { cx, T } = h, y = -0.385, r = [LEAN, 0, 0], z = face(T, y) + 0.012;
  modePanel(b, h);
  screens(b, G.screens, [[[-0.165, y, z], 0.205, 0.205, 0, r], [[0.075, y, z], 0.205, 0.205, 1, r], [[cx, y + 0.012, z], 0.19, 0.19, 2, r], [[0.965, y, z], 0.205, 0.205, 1, r], [[1.205, y, z], 0.205, 0.205, 0, r]]);
  // the standby horizon, the clock and the row of warning lights
  const s = (yy) => face(T, yy) + 0.008;
  dials(b, G.dials, [[0.262, -0.315, s(-0.315), 0.038, 1, 0, LEAN], [0.262, -0.405, s(-0.405), 0.026, 0, 0, LEAN], [0.262, -0.47, s(-0.47), 0.026, 2, 0, LEAN], [-0.36, -0.33, s(-0.33), 0.036, 4, 1, LEAN]]);
  b.buttons(4, 4, 0.14, 0.12, [-0.41, -0.44, s(-0.44)], r, { knobs: 0.5, lit: 0.2, seed: 15 });
  b.buttons(3, 6, 0.09, 0.2, [0.74, y, s(y)], r, { knobs: 0.3, lit: 0.25, seed: 9 });
  gearHandle(b, 0.67, -0.5, -0.66);
  pedestal(b, cx);
  overhead(b, h);
  const c1 = yoke(b, [0, -0.47, -0.5]), c2 = yoke(b, [cx * 2, -0.47, -0.5]);
  const lev = levers(b, 2, cx, -0.63, -0.46, 0.05);
  return { group: b.done(), column: both(c1, c2), levers: lev };
}

function b787(G) {
  // five very wide screens and a glass plate in front of each pilot; big windows with thin posts
  const b = new Build(), h = hull(b, { cx: 0.56, W: -0.76, up: 0.42, post: 0.06, middle: 0.055, posts: [[0.3, 0.08]], wall: 'slate', panel: 'slate', arch: 0.04 }), { cx, T, up } = h, y = -0.395, r = [LEAN, 0, 0], z = face(T, y) + 0.012;
  modePanel(b, h, 0.86);
  const wide = (x, u, v) => {
    b.box('black', 0.43, 0.232, 0.022, [x, y, z], r, null, 0.01);
    screens(b, G.screens, [[[x - 0.103, y, z + 0.0025], 0.2, 0.2, u, r, 0], [[x + 0.103, y, z + 0.0025], 0.2, 0.2, v, r, 0]]);
  };
  wide(-0.02, 0, 1);
  wide(cx * 2 + 0.02, 1, 0);
  b.box('black', 0.235, 0.232, 0.022, [cx, y, z], r, null, 0.01);
  screens(b, G.screens, [[[cx, y, z + 0.0025], 0.2, 0.2, 2, r, 0], [[cx, -0.63, -0.6], 0.2, 0.2, 1, [-0.7, 0, 0]]]);
  // the little bag screen at the side
  screens(b, G.screens, [[[-0.52, -0.42, -0.6], 0.13, 0.17, 1, [-0.1, 0.55, 0]]]);
  b.buttons(2, 6, 0.05, 0.2, [0.3, y, z], r, { knobs: 0.2, lit: 0.3, seed: 5 });
  gearHandle(b, 0.76, -0.46, -0.66);
  pedestal(b, cx, 0.32, 'slate');
  overhead(b, h, 0.56);
  for (const x of [0, cx * 2]) plate(b, x, 0.015, -0.46, 0.27, 0.19, up);
  const c1 = yoke(b, [0, -0.5, -0.5]), c2 = yoke(b, [cx * 2, -0.5, -0.5]);
  const lev = levers(b, 2, cx, -0.66, -0.42, 0.055);
  return { group: b.done(), column: both(c1, c2), levers: lev };
}

// Airbus: no wheel at all, but a small stick at the side and a table in front of you
function airbus(G, big) {
  const b = new Build(), h = hull(b, big ? { cx: 0.6, W: -0.8, up: 0.43, post: 0.075, middle: 0.06, posts: [[-0.12, 0.08], [0.3, 0.09]], wall: 'airbus', panel: 'airbus', arch: 0.05 } : { cx: 0.54, W: -0.7, up: 0.38, post: 0.08, middle: 0.07, posts: [[-0.24, 0.08], [0.2, 0.09]], wall: 'airbus', panel: 'airbus', arch: 0.05 }), { cx, T } = h, y = -0.385, r = [LEAN, 0, 0], z = face(T, y) + 0.012, w = big ? 0.185 : 0.19;
  modePanel(b, h, 0.72, 'airbus2');
  const at = (x, u) => [[x, y, z], w, w, u, r];
  screens(b, G.screens, big ? [at(-0.12, 0), at(0.1, 1), at(-0.35, 1), at(cx - 0.11, 2), at(cx + 0.11, 1), at(cx * 2 - 0.1, 1), at(cx * 2 + 0.12, 0), at(cx * 2 + 0.35, 1), [[cx - 0.11, -0.615, -0.62], 0.17, 0.17, 1, [-0.5, 0, 0]], [[cx + 0.11, -0.615, -0.62], 0.17, 0.17, 2, [-0.5, 0, 0]]] : [at(-0.13, 0), at(0.1, 1), [[cx, -0.335, face(T, -0.335) + 0.012], 0.165, 0.165, 2, r], [[cx, -0.52, face(T, -0.52) + 0.012], 0.165, 0.165, 1, r], at(cx * 2 - 0.1, 1), at(cx * 2 + 0.13, 0)]);
  const s = (yy) => face(T, yy) + 0.008, sx = big ? 0.255 : 0.265;
  dials(b, G.dials, [[sx, -0.32, s(-0.32), 0.033, 1, 0, LEAN], [sx, -0.395, s(-0.395), 0.026, 0, 0, LEAN], [sx, -0.46, s(-0.46), 0.026, 2, 0, LEAN]]);
  if (!big) dials(b, G.dials, [[-0.31, -0.33, s(-0.33), 0.034, 4, 1, LEAN]]), b.buttons(3, 3, 0.1, 0.1, [-0.32, -0.44, s(-0.44)], r, { knobs: 0.4, lit: 0.3, seed: 15 });
  gearHandle(b, cx + (big ? 0.27 : 0.2), -0.47, -0.67);
  // the table with a keyboard, and the stick beside it
  for (const x of [0, cx * 2]) {
    b.box('airbus2', 0.4, 0.014, 0.22, [x, -0.6, -0.52], [0.08, 0, 0], null, 0.005);
    if (big) b.buttons(12, 4, 0.34, 0.12, [x, -0.592, -0.53], [-Math.PI / 2 + 0.08, 0, 0], { seed: 41 });
    b.box('airbus2', 0.16, 0.2, 0.5, [x + (x ? 0.42 : -0.42), -0.72, -0.28], [0, 0, 0], null, 0.02);
  }
  pedestal(b, cx, big ? 0.42 : 0.36, 'airbus2');
  overhead(b, h, 0.6, 'airbus');
  const c1 = stick(b, [-0.42, -0.62, -0.38], 0.08), c2 = stick(b, [cx * 2 + 0.42, -0.62, -0.38], 0.08), lev = levers(b, big ? 4 : 2, cx, -0.66, -0.36, 0.05);
  return { group: b.done(), column: both(c1, c2), levers: lev };
}
const a380 = (G) => airbus(G, true), beluga = (G) => airbus(G, false);

function b747(G) {
  // brown Boeing panels, six square screens and four throttles, high up on the upper deck
  const b = new Build(), h = hull(b, { cx: 0.54, W: -0.64, up: 0.37, post: 0.095, middle: 0.075, posts: [[-0.3, 0.1], [0.22, 0.09]], wall: 'beige', panel: 'tan', frame: 'brown', arch: 0.06 }), { cx, T } = h, y = -0.39, r = [LEAN, 0, 0], z = face(T, y) + 0.012;
  modePanel(b, h, 0.98, 'tan');
  screens(b, G.screens, [[[-0.15, y, z], 0.19, 0.19, 0, r], [[0.085, y, z], 0.19, 0.19, 1, r], [[cx - 0.03, y, z], 0.19, 0.19, 2, r], [[cx * 2 - 0.085, y, z], 0.19, 0.19, 1, r], [[cx * 2 + 0.15, y, z], 0.19, 0.19, 0, r], [[cx, -0.625, -0.615], 0.18, 0.18, 1, [-0.55, 0, 0]]]);
  const s = (yy) => face(T, yy) + 0.008;
  dials(b, G.dials, [[0.295, -0.32, s(-0.32), 0.034, 1, 0, LEAN], [0.295, -0.395, s(-0.395), 0.026, 0, 0, LEAN], [0.295, -0.46, s(-0.46), 0.026, 2, 0, LEAN], [-0.335, -0.33, s(-0.33), 0.034, 4, 1, LEAN]]);
  b.buttons(3, 3, 0.11, 0.1, [-0.36, -0.44, s(-0.44)], r, { knobs: 0.6, lit: 0.2, seed: 15 });
  b.buttons(3, 6, 0.1, 0.2, [0.72, y, s(y)], r, { knobs: 0.3, lit: 0.25, seed: 9 });
  gearHandle(b, 0.72, -0.52, -0.66);
  pedestal(b, cx, 0.38, 'tan');
  overhead(b, h, 0.6);
  const c1 = yoke(b, [0, -0.47, -0.5], 'brown'), c2 = yoke(b, [cx * 2, -0.47, -0.5], 'brown');
  const lev = levers(b, 4, cx, -0.66, -0.42, 0.046);
  return { group: b.done(), column: both(c1, c2), levers: lev };
}

function concorde(G) {
  // from before screens: round dials everywhere, small windows and a "ram's horn" instead of a wheel
  const b = new Build(), h = hull(b, { cx: 0.43, W: -0.55, T: -0.18, up: 0.29, post: 0.1, middle: 0.09, posts: [[-0.36, 0.1], [0.02, 0.1]], wall: 'grey', panel: 'steel', arch: 0.05 }), { cx, T } = h, z = (y) => face(T, y) + 0.008, r = [LEAN, 0, 0];
  modePanel(b, h, 0.8, 'black');
  for (const x of [0, cx * 2]) {
    b.box('black', 0.35, 0.235, 0.01, [x, -0.375, face(T, -0.375)], r, null, 0.004);
    dials(b, G.dials, six(x, -0.318, 0.113, 0.112, 0.048, z, LEAN));
    const k = x ? 1 : -1;
    dials(b, G.dials, [[x + k * 0.225, -0.31, z(-0.31), 0.036, 4, 1, LEAN], [x + k * 0.225, -0.395, z(-0.395), 0.032, 3, 1, LEAN], [x + k * 0.225, -0.47, z(-0.47), 0.026, 4, 0, LEAN]]);
  }
  // four engines, four dials each
  b.box('black', 0.23, 0.31, 0.01, [cx, -0.4, face(T, -0.4)], r, null, 0.004);
  dials(b, G.dials, [0, 1, 2, 3].flatMap((i) => [0, 1, 2, 3].map((j) => [cx + (i - 1.5) * 0.054, -0.282 - j * 0.072, z(-0.282 - j * 0.072), j ? 0.022 : 0.024, j === 1 ? 4 : 3, j === 3 ? 1 : 0, LEAN])));
  b.buttons(8, 1, 0.22, 0.02, [cx, -0.55, z(-0.55)], r, { lit: 0.8, seed: 8 });
  // the handle that lets the nose down
  gearHandle(b, cx + 0.16, -0.5, -0.665);
  pedestal(b, cx, 0.34, 'steel');
  overhead(b, h, 0.6, 'steel');
  const c1 = horn(b, [0, -0.45, -0.48]), c2 = horn(b, [cx * 2, -0.45, -0.48]);
  const lev = levers(b, 4, cx, -0.62, -0.44, 0.044);
  return { group: b.done(), column: both(c1, c2), levers: lev };
}

function an225(G) {
  // Soviet cockpits are turquoise (it was thought to keep pilots calm), with dials and a small fan
  const b = new Build(), h = hull(b, { cx: 0.62, W: -0.78, up: 0.44, post: 0.09, middle: 0.08, posts: [[-0.22, 0.09], [0.24, 0.09]], wall: 'turquoise', panel: 'turquoise', frame: 'turquoise2', arch: 0.05, roof: 'turquoise2' }), { cx, T } = h, z = (y) => face(T, y) + 0.008, r = [LEAN, 0, 0];
  modePanel(b, h, 0.7, 'turquoise2');
  for (const x of [0, cx * 2]) {
    const k = x ? -1 : 1;
    dials(b, G.dials, [[x, -0.318, z(-0.318), 0.062, 1, 0, LEAN], [x, -0.455, z(-0.455), 0.058, 1, 1, LEAN], [x - 0.13, -0.32, z(-0.32), 0.05, 0, 0, LEAN], [x + 0.13, -0.32, z(-0.32), 0.05, 2, 0, LEAN], [x - 0.13, -0.44, z(-0.44), 0.046, 0, 1, LEAN], [x + 0.13, -0.44, z(-0.44), 0.046, 2, 1, LEAN], [x - k * 0.25, -0.31, z(-0.31), 0.04, 4, 1, LEAN], [x - k * 0.25, -0.41, z(-0.41), 0.034, 3, 1, LEAN]]);
    b.buttons(4, 3, 0.13, 0.08, [x - k * 0.27, -0.5, z(-0.5)], r, { knobs: 0.5, lit: 0.4, seed: 15 });
  }
  // six engines, three dials each
  dials(b, G.dials, [0, 1, 2, 3, 4, 5].flatMap((i) => [0, 1, 2].map((j) => [cx + (i - 2.5) * 0.066, -0.295 - j * 0.078, z(-0.295 - j * 0.078), 0.027, j === 1 ? 4 : 3, j === 2 ? 1 : 0, LEAN])));
  b.buttons(12, 1, 0.4, 0.03, [cx, -0.515, z(-0.515)], r, { lit: 0.7, seed: 8 });
  // a screen for the map, added later
  screens(b, G.screens, [[[0.31, -0.375, z(-0.375)], 0.13, 0.13, 1, r]]);
  gearHandle(b, cx + 0.24, -0.5, -0.66);
  pedestal(b, cx, 0.42, 'turquoise2');
  overhead(b, h, 0.66, 'turquoise');
  const turn = [fan(b, [-0.55, -0.07, -0.86], 0.35), fan(b, [cx * 2 + 0.55, -0.07, -0.86], -0.35)];
  const c1 = yoke(b, [0, -0.5, -0.5]), c2 = yoke(b, [cx * 2, -0.5, -0.5]);
  const lev = levers(b, 6, cx, -0.66, -0.44, 0.04);
  return { group: b.done(), column: both(c1, c2), levers: lev, tick: (t) => turn.forEach((o) => (o.rotation.z = t * 31)) };
}

function b52(G) {
  // eight of everything: four rows of eight dials in the middle and a fistful of throttles. The two
  // screens in front of the wheels show what the eyes under the nose see
  const b = new Build(), h = hull(b, { cx: 0.56, W: -0.7, T: -0.19, up: 0.38, post: 0.085, middle: 0.075, posts: [[-0.32, 0.085], [0.14, 0.09]], wall: 'green', panel: 'coal', frame: 'dark', arch: 0.05, eyebrows: true }), { cx, T } = h, z = (y) => face(T, y) + 0.008, r = [LEAN, 0, 0];
  modePanel(b, h, 0.62, 'black');
  for (const x of [0, cx * 2]) {
    const k = x ? 1 : -1;
    b.box('black', 0.205, 0.165, 0.03, [x, -0.335, face(T, -0.335)], r, null, 0.008);
    screens(b, G.screens, [[[x, -0.335, z(-0.335) + 0.012], 0.17, 0.135, 0, r]]);
    dials(b, G.dials, [[x - 0.155, -0.295, z(-0.295), 0.044, 0, 0, LEAN], [x + 0.155, -0.295, z(-0.295), 0.044, 2, 0, LEAN], [x - 0.155, -0.392, z(-0.392), 0.04, 0, 1, LEAN], [x + 0.155, -0.392, z(-0.392), 0.04, 2, 1, LEAN], [x, -0.485, z(-0.485), 0.052, 1, 1, LEAN], [x - 0.115, -0.492, z(-0.492), 0.034, 4, 1, LEAN], [x + 0.115, -0.492, z(-0.492), 0.034, 1, 0, LEAN], [x + k * 0.255, -0.31, z(-0.31), 0.034, 3, 1, LEAN], [x + k * 0.255, -0.395, z(-0.395), 0.034, 4, 0, LEAN]]);
  }
  // eight engines, four dials each
  b.box('black', 0.44, 0.255, 0.01, [cx, -0.4, face(T, -0.4)], r, null, 0.004);
  dials(b, G.dials, Array.from({ length: 32 }, (_, n) => [cx + ((n % 8) - 3.5) * 0.053, -0.306 - (n >> 3) * 0.062, z(-0.306 - (n >> 3) * 0.062), 0.0235, n >> 3 === 1 || n >> 3 === 2 ? 4 : 3, n >> 3 === 3 ? 1 : 0, LEAN]));
  b.buttons(12, 1, 0.4, 0.025, [cx, -0.546, z(-0.546)], r, { lit: 0.8, seed: 8 });
  gearHandle(b, cx + 0.245, -0.5, -0.665);
  pedestal(b, cx, 0.46, 'green');
  overhead(b, h, 0.34, 'coal');
  const c1 = yoke(b, [0, -0.49, -0.5]), c2 = yoke(b, [cx * 2, -0.49, -0.5]);
  const lev = levers(b, 8, cx, -0.64, -0.42, 0.036);
  return { group: b.done(), column: both(c1, c2), levers: lev };
}

function b2(G) {
  // two sticks, eight small screens and enormous windows
  const b = new Build(), h = hull(b, { cx: 0.55, W: -0.7, T: -0.21, up: 0.4, post: 0.11, middle: 0.11, posts: [[0.12, 0.1]], wall: 'dark', panel: 'dark', arch: 0.05 }), { cx, T } = h, r = [LEAN, 0, 0];
  for (const x of [0, cx * 2]) {
    const s = 0.148;
    screens(b, G.screens, [[x - 0.092, -0.35, 0], [x + 0.092, -0.35, 1], [x - 0.092, -0.53, 2], [x + 0.092, -0.53, 1]].map(([a, y, u]) => [[a, y, face(T, y) + 0.01], s, s, u, r]));
    b.buttons(2, 9, 0.05, 0.3, [x - 0.215, -0.44, face(T, -0.44) + 0.006], r, { knobs: 0.3, lit: 0.3, seed: 7 });
    b.box('black', 0.2, 0.3, 0.012, [x - (x ? -0.37 : 0.37), -0.44, face(T, -0.44)], r, null, 0.004);
    b.buttons(6, 9, 0.18, 0.28, [x - (x ? -0.37 : 0.37), -0.44, face(T, -0.44) + 0.007], r, { knobs: 0.35, lit: 0.35, seed: 19 });
    b.buttons(2, 9, 0.05, 0.3, [x + 0.215, -0.44, face(T, -0.44) + 0.006], r, { knobs: 0.3, lit: 0.3, seed: 12 });
  }
  dials(b, G.dials, [[cx, -0.31, face(T, -0.31) + 0.008, 0.036, 1, 0, LEAN], [cx, -0.395, face(T, -0.395) + 0.008, 0.028, 0, 0, LEAN], [cx, -0.465, face(T, -0.465) + 0.008, 0.028, 2, 0, LEAN]]);
  b.buttons(5, 2, 0.2, 0.06, [cx, -0.55, face(T, -0.55) + 0.006], r, { knobs: 0.2, lit: 0.6, seed: 4 });
  gearHandle(b, 0.34, -0.5, -0.67);
  b.box('dark', 0.34, 0.5, 0.75, [cx, -0.86, -0.3], [0.1, 0, 0], null, 0.02);
  b.buttons(7, 9, 0.28, 0.5, [cx, -0.6, -0.26], [-Math.PI / 2 + 0.1, 0, 0], { knobs: 0.4, lit: 0.35, seed: 33 });
  overhead(b, h, 0.4, 'dark');
  // throttles on the left wall
  b.box('dark', 0.16, 0.3, 0.7, [-0.42, -0.72, -0.35], [0, 0, 0], null, 0.02);
  const c1 = stick(b, [0, -0.78, -0.4], 0.3), c2 = stick(b, [cx * 2, -0.78, -0.4], 0.3), t1 = levers(b, 4, -0.42, -0.6, -0.4, 0.03);
  return { group: b.done(), column: both(c1, c2), levers: t1 };
}

function cl415(G) {
  // the water bomber: throttles hang from the ceiling, windows in the roof, screens next to dials
  const b = new Build(), h = hull(b, { cx: 0.42, W: -0.56, up: 0.36, post: 0.06, middle: 0.055, posts: [[-0.38, 0.05], [0.06, 0.06]], wall: 'pale', panel: 'panel', frame: 'pale', arch: 0.06, eyebrows: true }), { cx, T, up } = h, z = (y) => face(T, y) + 0.008, r = [LEAN, 0, 0];
  for (const x of [0, cx * 2]) {
    screens(b, G.screens, [[[x, -0.318, z(-0.318)], 0.125, 0.125, 0, r], [[x, -0.472, z(-0.472)], 0.125, 0.125, 1, r]]);
    dials(b, G.dials, [[x - 0.13, -0.312, z(-0.312), 0.046, 0, 0, LEAN], [x + 0.13, -0.312, z(-0.312), 0.046, 2, 0, LEAN], [x - 0.13, -0.42, z(-0.42), 0.042, 0, 1, LEAN], [x + 0.13, -0.42, z(-0.42), 0.042, 2, 1, LEAN], [x - 0.13, -0.515, z(-0.515), 0.034, 4, 1, LEAN]]);
  }
  dials(b, G.dials, [0, 1].flatMap((i) => [0, 1, 2, 3].map((j) => [cx + (i - 0.5) * 0.082, -0.29 - j * 0.074, z(-0.29 - j * 0.074), 0.031, j === 1 || j === 2 ? 4 : 3, j === 3 ? 1 : 0, LEAN])));
  b.buttons(9, 1, 0.3, 0.025, [cx, -0.242, face(T, -0.242) + 0.03], r, { lit: 0.8, seed: 8 });
  // the water: a yellow and a red handle
  b.box('yellow', 0.04, 0.02, 0.03, [cx - 0.05, -0.6, -0.65]);
  b.box('red', 0.04, 0.02, 0.03, [cx + 0.05, -0.6, -0.65]);
  b.box('dark', 0.3, 0.4, 0.5, [cx, -0.9, -0.4], [0.12, 0, 0], null, 0.02);
  b.buttons(6, 6, 0.25, 0.3, [cx, -0.69, -0.32], [-Math.PI / 2 + 0.12, 0, 0], { knobs: 0.5, lit: 0.3, seed: 33 });
  // the throttles on the ceiling
  b.box('panel', 0.28, 0.06, 0.4, [cx, up + 0.07, -0.42], [0.2, 0, 0], null, 0.01);
  b.buttons(6, 4, 0.24, 0.16, [cx, up + 0.045, -0.31], [Math.PI / 2 + 0.2, 0, 0], { knobs: 0.4, lit: 0.4, seed: 44 });
  const o = new THREE.Group();
  o.position.set(cx, up + 0.06, -0.52);
  b.g.add(o);
  for (const [i, m] of [[-1.5, 'white'], [-0.5, 'white'], [0.7, 'yellow'], [1.6, 'red']]) b.box('metal', 0.008, 0.13, 0.016, [i * 0.045, -0.065, 0], [0, 0, 0], o, 0.002), b.cyl(m, 0.014, 0.014, 0.034, [i * 0.045, -0.13, 0], [0, 0, Math.PI / 2], o, 14);
  const c1 = yoke(b, [0, -0.5, -0.5]), c2 = yoke(b, [cx * 2, -0.5, -0.5]);
  return { group: b.done(), column: both(c1, c2), levers: (t) => (o.rotation.x = 0.45 - t * 0.9) };
}

function c130(G) {
  // windows down to the elbows, four big screens on a black panel and a glass plate for each pilot
  const b = new Build(), h = hull(b, { cx: 0.58, W: -0.74, up: 0.42, post: 0.07, middle: 0.06, posts: [[-0.34, 0.07], [0.12, 0.08]], wall: 'dark', panel: 'coal', arch: 0.05, eyebrows: true, chin: true }), { cx, T, up } = h, y = -0.39, r = [LEAN, 0, 0], z = face(T, y) + 0.012;
  modePanel(b, h, 0.8, 'dark');
  screens(b, G.screens, [[[-0.1, y, z], 0.215, 0.215, 0, r], [[0.155, y, z], 0.215, 0.215, 1, r], [[cx * 2 - 0.155, y, z], 0.215, 0.215, 2, r], [[cx * 2 + 0.1, y, z], 0.215, 0.215, 0, r], [[cx, -0.375, face(T, -0.375) + 0.012], 0.15, 0.15, 2, r]]);
  b.buttons(5, 2, 0.17, 0.06, [cx, -0.5, face(T, -0.5) + 0.006], r, { knobs: 0.3, lit: 0.5, seed: 9 });
  b.buttons(3, 6, 0.1, 0.2, [0.37, y, face(T, y) + 0.006], r, { knobs: 0.3, lit: 0.3, seed: 5 });
  b.buttons(3, 6, 0.1, 0.2, [-0.33, y, face(T, y) + 0.006], r, { knobs: 0.4, lit: 0.2, seed: 15 });
  gearHandle(b, 0.76, -0.51, -0.66);
  pedestal(b, cx, 0.4, 'dark');
  overhead(b, h, 0.42, 'black');
  for (const x of [0, cx * 2]) plate(b, x, 0.015, -0.46, 0.25, 0.18, up);
  const c1 = yoke(b, [0, -0.5, -0.5]), c2 = yoke(b, [cx * 2, -0.5, -0.5]);
  const lev = levers(b, 4, cx, -0.66, -0.44, 0.046);
  return { group: b.done(), column: both(c1, c2), levers: lev };
}

// the lever at the left hand of a helicopter pilot: goes up and down with it
function lift(b, xs) {
  const lev = [];
  for (const x of xs) {
    const o = new THREE.Group();
    o.position.set(x, -0.82, 0.2);
    b.g.add(o);
    b.bar('dark', [0, 0, 0], [0, 0.1, -0.5], 0.03, 0.03, o);
    b.box('black', 0.055, 0.06, 0.12, [0, 0.12, -0.54], [0.2, 0, 0], o, 0.014);
    b.cyl('red', 0.007, 0.007, 0.01, [0, 0.152, -0.54], [0, 0, 0], o, 10);
    lev.push(o);
  }
  return (t) => lev.forEach((o) => (o.rotation.x = -0.12 + t * 0.42));
}
function ch47(G) {
  // a wide black panel with five screens, windows down to the knees, sticks, and a lever for each pilot
  const b = new Build(), h = hull(b, { cx: 0.6, W: -0.76, T: -0.24, up: 0.42, post: 0.075, middle: 0.07, posts: [[-0.28, 0.07], [0.16, 0.09]], wall: 'dark', panel: 'coal', frame: 'dark', arch: 0.05, eyebrows: true, chin: true }), { cx, T, up } = h, r = [LEAN, 0, 0], y = -0.42, z = face(T, y) + 0.012, at = (yy) => face(T, yy) + 0.006;
  modePanel(b, h, 0.5, 'black');
  screens(b, G.screens, [[[-0.115, y, z], 0.2, 0.2, 0, r], [[0.125, y, z], 0.2, 0.2, 1, r], [[cx, y, z], 0.2, 0.2, 2, r], [[cx * 2 - 0.125, y, z], 0.2, 0.2, 1, r], [[cx * 2 + 0.115, y, z], 0.2, 0.2, 0, r]]);
  dials(b, G.dials, [[0.36, -0.36, at(-0.36) + 0.004, 0.034, 1, 0, LEAN], [0.36, -0.445, at(-0.445) + 0.004, 0.03, 0, 0, LEAN], [cx * 2 - 0.36, -0.36, at(-0.36) + 0.004, 0.034, 3, 0, LEAN], [cx * 2 - 0.36, -0.445, at(-0.445) + 0.004, 0.03, 4, 0, LEAN]]);
  b.buttons(14, 1, 0.5, 0.03, [cx, -0.555, at(-0.555)], r, { knobs: 0.2, lit: 0.7, seed: 6 });
  b.buttons(4, 6, 0.13, 0.2, [-0.36, y, at(y)], r, { knobs: 0.45, lit: 0.25, seed: 18 });
  b.buttons(4, 6, 0.13, 0.2, [cx * 2 + 0.36, y, at(y)], r, { knobs: 0.45, lit: 0.25, seed: 28 });
  // the handle that lets go of the load
  b.box('yellow', 0.05, 0.03, 0.012, [cx + 0.17, -0.5, at(-0.5) + 0.004], r);
  b.box('red', 0.028, 0.05, 0.02, [cx + 0.17, -0.5, at(-0.5) + 0.016], r, null, 0.006);
  pedestal(b, cx, 0.36, 'coal');
  overhead(b, h, 0.56, 'black');
  for (const x of [0.02, cx * 2 - 0.02]) for (const k of [-1, 1]) b.box('metal', 0.09, 0.12, 0.015, [x + k * 0.1, -0.86, -0.78], [-0.5, 0, 0]);
  const c1 = stick(b, [0, -0.86, -0.36], 0.32), c2 = stick(b, [cx * 2, -0.86, -0.36], 0.32), up2 = lift(b, [-0.33, cx * 2 - 0.33]);
  return { group: b.done(), column: both(c1, c2), levers: up2 };
}
function v22(G) {
  // four big screens side by side, a small one in the middle, a stick between the knees and a lever at the left
  // hand that goes forward for more power, like in a plane. The windows go down to the knees
  const b = new Build(), h = hull(b, { cx: 0.54, W: -0.72, T: -0.235, up: 0.4, post: 0.075, middle: 0.065, posts: [[-0.24, 0.08], [0.2, 0.09]], wall: 'slate', panel: 'coal', frame: 'dark', arch: 0.06, eyebrows: true, chin: true }), { cx, T } = h, r = [LEAN, 0, 0], y = -0.415, z = face(T, y) + 0.012, at = (yy) => face(T, yy) + 0.006;
  modePanel(b, h, 0.6, 'black');
  screens(b, G.screens, [[[-0.12, y, z], 0.215, 0.215, 0, r], [[0.13, y, z], 0.215, 0.215, 1, r], [[cx, -0.4, face(T, -0.4) + 0.012], 0.15, 0.15, 2, r], [[cx * 2 - 0.13, y, z], 0.215, 0.215, 1, r], [[cx * 2 + 0.12, y, z], 0.215, 0.215, 0, r]]);
  dials(b, G.dials, [[cx - 0.04, -0.515, at(-0.515) + 0.004, 0.03, 1, 0, LEAN], [cx + 0.04, -0.515, at(-0.515) + 0.004, 0.03, 0, 0, LEAN]]);
  b.buttons(4, 6, 0.12, 0.2, [-0.36, y, at(y)], r, { knobs: 0.45, lit: 0.25, seed: 18 });
  b.buttons(4, 6, 0.12, 0.2, [cx * 2 + 0.36, y, at(y)], r, { knobs: 0.45, lit: 0.25, seed: 28 });
  b.buttons(9, 1, 0.42, 0.028, [cx, -0.575, at(-0.575)], r, { knobs: 0.2, lit: 0.7, seed: 6 });
  // where the engines point: a small arrow in a quarter circle beside the middle screen
  b.box('black', 0.075, 0.075, 0.012, [cx + 0.125, -0.505, at(-0.505)], r, null, 0.004);
  const arrow = new THREE.Group();
  arrow.position.set(cx + 0.1, -0.53, at(-0.53) + 0.012);
  b.g.add(arrow);
  b.box('glowG', 0.05, 0.005, 0.003, [0.025, 0, 0], [0, 0, 0], arrow);
  for (let i = 0; i < 4; i++) b.box('white', 0.007, 0.0025, 0.002, [cx + 0.1 + Math.cos(i * 0.5236) * 0.058, -0.53 + Math.sin(i * 0.5236) * 0.058, at(-0.53) + 0.009], [LEAN, 0, i * 0.5236]);
  pedestal(b, cx, 0.34, 'coal');
  overhead(b, h, 0.5, 'black');
  for (const x of [0.02, cx * 2 - 0.02]) for (const k of [-1, 1]) b.box('metal', 0.09, 0.12, 0.015, [x + k * 0.1, -0.86, -0.78], [-0.5, 0, 0]);
  // the two power levers slide along a rail
  const lev = [-0.32, cx * 2 - 0.32].map((x) => {
    const o = new THREE.Group();
    o.position.set(x, 0, 0);
    b.g.add(o);
    b.box('coal', 0.09, 0.05, 0.62, [x, -0.62, -0.18], [0.08, 0, 0], null, 0.012);
    b.box('metal', 0.018, 0.12, 0.03, [0, -0.55, 0], [0, 0, 0], o);
    b.box('black', 0.055, 0.055, 0.12, [0, -0.475, -0.01], [0.15, 0, 0], o, 0.018);
    b.cyl('red', 0.007, 0.007, 0.01, [0.012, -0.445, -0.03], [0, 0, 0], o, 10);
    b.cyl('grey', 0.01, 0.01, 0.022, [0.03, -0.475, 0.01], [0, 0, Math.PI / 2], o, 12);
    return o;
  });
  const c1 = stick(b, [0, -0.86, -0.36], 0.32), c2 = stick(b, [cx * 2, -0.86, -0.36], 0.32);
  return { group: b.done(), column: both(c1, c2), levers: (t) => lev.forEach((o) => (o.position.z = 0 - t * 0.34)), tick: (t, s) => (arrow.rotation.z = (s.tilt * Math.PI) / 2) };
}
function dc3(G) {
  // 1936: two small flat windows, a black panel full of round dials, and a bunch of coloured levers in the middle
  const b = new Build(), h = hull(b, { cx: 0.46, W: -0.58, T: -0.17, up: 0.31, post: 0.1, middle: 0.085, posts: [[-0.24, 0.1], [0.2, 0.1]], wall: 'green', panel: 'black', frame: 'green', arch: 0.05, roof: 'green' }), { cx, T } = h, z = (y) => face(T, y) + 0.008, r = [LEAN, 0, 0];
  for (const x of [0, cx * 2]) dials(b, G.dials, six(x, -0.315, 0.122, 0.124, 0.054, z, LEAN));
  // the engines between them: two of everything
  dials(b, G.dials, [0, 1].flatMap((i) => [[cx + (i - 0.5) * 0.098, -0.292, z(-0.292), 0.042, 3, 0, LEAN], [cx + (i - 0.5) * 0.098, -0.385, z(-0.385), 0.042, 3, 1, LEAN], [cx + (i - 0.5) * 0.098, -0.474, z(-0.474), 0.036, 4, i, LEAN]]));
  // the old autopilot, in the middle on top
  b.box('coal', 0.3, 0.09, 0.05, [cx, T - 0.03, -0.69], [-0.1, 0, 0], null, 0.01);
  dials(b, G.dials, [[cx - 0.075, T - 0.03, -0.66, 0.034, 1, 1, -0.1], [cx + 0.075, T - 0.03, -0.66, 0.034, 1, 0, -0.1]]);
  b.buttons(3, 1, 0.05, 0.03, [cx, T - 0.03, -0.663], [-0.1, 0, 0], { knobs: 1, lit: 0, seed: 3 });
  b.buttons(10, 1, 0.3, 0.03, [cx, -0.54, z(-0.54)], r, { knobs: 0.8, lit: 0.1, seed: 5 });
  for (const x of [-0.27, cx * 2 + 0.27]) b.buttons(3, 6, 0.12, 0.26, [x, -0.38, z(-0.38)], r, { knobs: 0.7, lit: 0.08, seed: 24 });
  // pedestal: throttles in white, propellers in black, fuel in red, and big wheels for the trim at its sides
  b.box('green', 0.3, 0.5, 0.62, [cx, -0.86, -0.4], [0.12, 0, 0], null, 0.02);
  for (const k of [-1, 1]) b.cyl('dark', 0.13, 0.13, 0.022, [cx + k * 0.165, -0.66, -0.34], [0, 0, Math.PI / 2], null, 34), b.cyl('metal', 0.02, 0.02, 0.05, [cx + k * 0.17, -0.66, -0.34], [0, 0, Math.PI / 2], null, 14);
  for (const [c, x] of [['black', -0.1], ['red', 0.1]]) for (const k of [-1, 1]) b.box('metal', 0.007, 0.13, 0.014, [cx + x + k * 0.017, -0.57, -0.46], [-0.3, 0, 0]), b.cyl(c, 0.015, 0.015, 0.03, [cx + x + k * 0.017, -0.505, -0.48], [0, 0, Math.PI / 2], null, 14);
  const lev = levers(b, 2, cx, -0.64, -0.46, 0.036);
  // switches over the windows, and the wheel's lever on the floor
  b.box('black', 0.5, 0.05, 0.3, [cx, 0.36, -0.42], [0.3, 0, 0], null, 0.01);
  b.buttons(10, 4, 0.46, 0.24, [cx, 0.332, -0.41], [Math.PI / 2 + 0.3, 0, 0], { knobs: 0.4, lit: 0.15, seed: 41 });
  b.bar('metal', [cx + 0.2, -1.05, 0.05], [cx + 0.2, -0.78, -0.02], 0.014, 0.014);
  b.cyl('red', 0.02, 0.02, 0.07, [cx + 0.2, -0.76, -0.025], [0.26, 0, 0], null, 14);
  const c1 = yoke(b, [0, -0.5, -0.46]), c2 = yoke(b, [cx * 2, -0.5, -0.46]);
  return { group: b.done(), column: both(c1, c2), levers: lev };
}

// ---------- one seat ----------
// the tub: rails on both sides, consoles full of switches, the seat
function tub(b, T, { rim = 0.43, consoles = 'panel' } = {}) {
  for (const k of [-1, 1]) {
    const rail = [[k * 0.05, T - 0.035, -1.3], [k * 0.2, T - 0.03, -1.12], [k * 0.32, T - 0.01, -0.86], [k * (rim - 0.04), T + 0.015, -0.5], [k * (rim - 0.01), T + 0.04, -0.1], [k * rim, T + 0.05, 0.4], [k * (rim - 0.07), T + 0.06, 0.95]];
    b.tube('frame', rail, 0.016, null, 60, 10);
    b.strip('dark', rail, rail.map(([x, y, z]) => [x * 0.96, -0.62, Math.max(z, -0.9)]));
    b.strip('shield', rail.slice(0, 4), [[k * 0.02, T - 0.06, -1.25], [k * 0.12, T - 0.06, -1.05], [k * 0.24, T - 0.09, -0.86], [k * 0.29, T - 0.11, -0.66]]);
    b.box(consoles, 0.17, 0.04, 0.8, [k * 0.34, -0.5, -0.12], [0, 0, 0], null, 0.01);
    b.buttons(4, 14, 0.14, 0.62, [k * 0.35, -0.477, -0.02], [-Math.PI / 2, 0, 0], { knobs: 0.45, lit: 0.3, seed: 20 + k });
  }
  b.box('leather', 0.4, 0.75, 0.12, [0, -0.25, 0.42], [-0.3, 0, 0], null, 0.03);
  b.sheet('dark', [-0.43, -0.6, 0.6], [0.43, -0.6, 0.6], [0.36, -0.8, -0.8], [-0.36, -0.8, -0.8]);
}
// the throttle on the left
function throttle(b) {
  const o = new THREE.Group();
  b.g.add(o);
  b.box('black', 0.05, 0.06, 0.1, [-0.3, -0.42, 0], [0, 0, 0], o, 0.016);
  b.cyl('red', 0.007, 0.007, 0.008, [-0.274, -0.405, 0.02], [0, 0, Math.PI / 2], o, 10);
  b.cyl('grey', 0.008, 0.008, 0.008, [-0.274, -0.405, -0.015], [0, 0, Math.PI / 2], o, 10);
  b.box('metal', 0.02, 0.08, 0.03, [-0.3, -0.47, 0], [0, 0, 0], o);
  return (t) => (o.position.z = -0.08 - t * 0.2);
}
// the glass that the numbers are projected on, on its box; w: how wide, tall: how high
function sight(b, T, w = 0.21, top = 0.03, lean = -0.32) {
  b.box('black', w + 0.03, 0.035, 0.2, [0, T + 0.012, -0.72], [0, 0, 0], null, 0.01);
  for (const k of [-1, 1]) b.bar('black', [k * (w / 2 + 0.003), T + 0.02, -0.66], [k * (w / 2 - 0.001), top, -0.74], 0.007, 0.03);
  b.pane(w, (top - T) * 1.05, [0, (top + T) / 2 + 0.02, -0.7], [lean, 0, 0]);
}
function keypad(b, T, w = 0.15, h = 0.075, y = T - 0.065) {
  b.box('dark', w, h, 0.05, [0, y, -0.585], [-0.25, 0, 0], null, 0.008);
  b.buttons(5, 3, w * 0.9, h * 0.82, [0, y, -0.559], [-0.25, 0, 0], { lit: 0.4, knobs: 0.05, seed: 3 });
}

function f16(G) {
  // a bubble without any frame in front, a stick at the right hand, green screens beside the dials
  const b = new Build(), T = -0.25, r = [-0.3, 0, 0];
  shield(b, -0.27, 0.27, T, -0.6, -1.15, 'shield', 0.08);
  tub(b, T);
  b.sheet('dark', [-0.42, T - 0.16, -0.65], [-0.23, T - 0.09, -0.68], [0.23, T - 0.09, -0.68], [0.42, T - 0.16, -0.65], [0.36, -0.85, -0.5], [-0.36, -0.85, -0.5]);
  sight(b, T, 0.24, 0.02);
  keypad(b, T, 0.16, 0.07);
  // the post between the knees with the two big dials
  b.box('dark', 0.15, 0.42, 0.1, [0, -0.56, -0.62], r, null, 0.012);
  dials(b, G.dials, [[0, -0.402, -0.612, 0.052, 1, 0, -0.3], [0, -0.52, -0.576, 0.05, 1, 1, -0.3]]);
  screens(b, G.screens, [[[-0.17, -0.4, -0.61], 0.128, 0.128, 2, r], [[0.17, -0.4, -0.61], 0.128, 0.128, 1, r]]);
  for (const k of [-1, 1]) b.buttons(5, 1, 0.12, 0.018, [k * 0.17, -0.322, -0.632], r, { seed: 5 + k }), b.buttons(5, 1, 0.12, 0.018, [k * 0.17, -0.478, -0.586], r, { seed: 9 + k });
  dials(b, G.dials, [[-0.17, -0.545, -0.565, 0.034, 0, 0, -0.3], [0.17, -0.545, -0.565, 0.034, 2, 0, -0.3], [0.265, -0.4, -0.6, 0.024, 3, 0, -0.3], [0.265, -0.46, -0.58, 0.024, 4, 0, -0.3], [-0.265, -0.43, -0.59, 0.024, 3, 1, -0.3]]);
  b.tube('frame', [[-0.43, T + 0.05, 0.34], [-0.4, 0.12, 0.3], [-0.22, 0.32, 0.26], [0, 0.38, 0.25], [0.22, 0.32, 0.26], [0.4, 0.12, 0.3], [0.43, T + 0.05, 0.34]], 0.022);
  const col = stick(b, [0.31, -0.49, -0.3], 0.09), thr = throttle(b);
  return { group: b.done(), column: col, levers: thr, tint: [1, 2] };
}

function f18(G) {
  // a stick between the knees, two green screens high up, the map low in the middle, a bow in front
  const b = new Build(), T = -0.235, r = [-0.22, 0, 0];
  shield(b, -0.31, 0.31, T, -0.6, -1.15, 'shield', 0.07);
  tub(b, T, { rim: 0.45 });
  b.sheet('panel', [-0.44, T - 0.17, -0.65], [-0.25, T - 0.08, -0.68], [0.25, T - 0.08, -0.68], [0.44, T - 0.17, -0.65], [0.36, -0.85, -0.52], [-0.36, -0.85, -0.52]);
  sight(b, T, 0.2, 0.0, -0.4);
  // the touch screen under the glass
  b.box('black', 0.155, 0.12, 0.05, [0, T - 0.085, -0.6], r, null, 0.008);
  const m = G.screens.plane(0.13, 0.098, 1024 + 8, 60, 440, 330);
  m.position.set(0, T - 0.083, -0.574);
  m.rotation.x = -0.22;
  b.g.add(m);
  screens(b, G.screens, [[[-0.183, -0.375, -0.625], 0.145, 0.145, 0, r], [[0.183, -0.375, -0.625], 0.145, 0.145, 2, r], [[0, -0.475, -0.6], 0.15, 0.15, 1, r]]);
  for (const k of [-1, 1]) {
    b.buttons(5, 1, 0.13, 0.016, [k * 0.183, -0.461, -0.602], r, { seed: 5 + k });
    b.buttons(1, 5, 0.016, 0.13, [k * 0.272, -0.375, -0.622], r, { seed: 9 + k });
  }
  dials(b, G.dials, [[0.13, -0.53, -0.587, 0.032, 1, 0, -0.22], [0.2, -0.53, -0.587, 0.028, 0, 0, -0.22], [0.262, -0.53, -0.587, 0.026, 2, 0, -0.22], [-0.2, -0.53, -0.587, 0.034, 1, 1, -0.22]]);
  b.box('yellow', 0.034, 0.013, 0.02, [-0.31, -0.43, -0.595]);
  b.cyl('white', 0.02, 0.02, 0.012, [-0.31, -0.5, -0.56], [0, 0, Math.PI / 2]);
  // the bow of the windscreen
  b.tube('frame', [[-0.4, T + 0.02, -0.6], [-0.36, 0.1, -0.62], [-0.2, 0.31, -0.6], [0, 0.37, -0.59], [0.2, 0.31, -0.6], [0.36, 0.1, -0.62], [0.4, T + 0.02, -0.6]], 0.019, null, 60);
  for (const [k, z] of [[-1, -0.6], [1, -0.6]]) b.box('metal', 0.05, 0.035, 0.012, [k * 0.17, 0.27, z + 0.03], [0.2, k * -0.3, 0], null, 0.008); // the mirrors
  const col = stick(b, [0, -0.75, -0.36], 0.27), thr = throttle(b);
  return { group: b.done(), column: col, levers: thr, tint: [0, 2] };
}

function f14(G) {
  // 1974: a thick flat window in front, a big green picture of the sky in the middle with the map under it,
  // round dials left and right, and a strip that shows how far back the wings are
  const b = new Build(), T = -0.235, r = [-0.22, 0, 0], z = (y) => -0.68 + (T - 0.06 - y) * 0.27;
  shield(b, -0.31, 0.31, T, -0.6, -1.15, 'shield', 0.07);
  tub(b, T, { rim: 0.46 });
  b.sheet('panel', [-0.45, T - 0.17, -0.65], [-0.26, T - 0.08, -0.68], [0.26, T - 0.08, -0.68], [0.45, T - 0.17, -0.65], [0.36, -0.85, -0.52], [-0.36, -0.85, -0.52]);
  b.box('black', 0.21, 0.2, 0.06, [0, -0.375, -0.645], r, null, 0.014);
  b.box('black', 0.19, 0.19, 0.06, [0, -0.57, -0.59], r, null, 0.014);
  screens(b, G.screens, [[[0, -0.372, -0.61], 0.158, 0.158, 0, r], [[0, -0.568, -0.555], 0.145, 0.145, 1, r]]);
  dials(b, G.dials, [[-0.158, -0.352, z(-0.352) + 0.014, 0.043, 2, 0, -0.22], [-0.158, -0.452, z(-0.452) + 0.014, 0.043, 0, 0, -0.22], [-0.25, -0.375, z(-0.375) + 0.012, 0.036, 2, 1, -0.22], [-0.25, -0.462, z(-0.462) + 0.012, 0.036, 0, 1, -0.22], [-0.158, -0.548, z(-0.548) + 0.014, 0.036, 1, 1, -0.22],
    [0.158, -0.352, z(-0.352) + 0.014, 0.04, 1, 0, -0.22], ...[0, 1].flatMap((i) => [0, 1, 2].map((j) => [0.15 + i * 0.075, -0.44 - j * 0.074, z(-0.44 - j * 0.074) + 0.013, 0.031, j === 1 ? 4 : 3, j === 2 ? 1 : 0, -0.22]))]);
  // how far the wings are swung back: a yellow mark that slides down a black strip
  const x = 0.262, y0 = -0.32, y1 = -0.41, mark = new THREE.Group();
  b.box('black', 0.05, 0.125, 0.012, [x, -0.365, z(-0.365) + 0.012], r, null, 0.004);
  for (let i = 0; i < 6; i++) b.box('white', i % 5 ? 0.01 : 0.018, 0.0022, 0.003, [x + 0.011, y0 + ((y1 - y0) * i) / 5, z(y0 + ((y1 - y0) * i) / 5) + 0.02], r);
  b.g.add(mark);
  b.box('yellow', 0.018, 0.007, 0.006, [x - 0.009, 0, 0.021], r, mark);
  b.box('yellow', 0.034, 0.013, 0.02, [-0.32, -0.43, -0.595]);
  gearHandle(b, -0.335, -0.52, -0.56);
  b.buttons(8, 1, 0.2, 0.018, [0, T - 0.035, -0.612], r, { lit: 0.6, seed: 4 });
  // the window: a flat pane between two strong posts, a bow with three mirrors behind it
  for (const k of [-1, 1]) b.bar('frame', [k * 0.215, T, -0.98], [k * 0.165, 0.275, -0.6], 0.032, 0.045);
  b.tube('frame', [[-0.42, T + 0.02, -0.52], [-0.375, 0.1, -0.56], [-0.21, 0.29, -0.58], [0, 0.345, -0.585], [0.21, 0.29, -0.58], [0.375, 0.1, -0.56], [0.42, T + 0.02, -0.52]], 0.021, null, 60);
  for (const [px, py, a] of [[-0.19, 0.258, 0.3], [0, 0.3, 0], [0.19, 0.258, -0.3]]) b.box('metal', 0.06, 0.034, 0.012, [px, py, -0.55], [0.2, a, 0], null, 0.009);
  // the compass on the bow
  b.cyl('black', 0.024, 0.024, 0.04, [0.09, T + 0.035, -0.74], [Math.PI / 2, 0, 0], null, 18);
  const col = stick(b, [0, -0.77, -0.36], 0.29), thr = throttle(b);
  return { group: b.done(), column: col, levers: thr, tint: [0, 1], tick: (t, s) => (mark.position.set(0, y0 + (y1 - y0) * s.swing, z(y0 + (y1 - y0) * s.swing))) };
}

function a10(G) {
  // a bathtub of armour: thick frames in front, dials in the middle, a screen at each side
  const b = new Build(), T = -0.235, r = [-0.22, 0, 0], z = (y) => -0.68 + (T - 0.06 - y) * 0.27;
  shield(b, -0.3, 0.3, T, -0.6, -1.15, 'shield', 0.07);
  tub(b, T, { rim: 0.45 });
  b.sheet('panel', [-0.44, T - 0.17, -0.65], [-0.25, T - 0.08, -0.68], [0.25, T - 0.08, -0.68], [0.44, T - 0.17, -0.65], [0.36, -0.85, -0.52], [-0.36, -0.85, -0.52]);
  sight(b, T, 0.19, 0.01, -0.35);
  keypad(b, T, 0.15, 0.07);
  screens(b, G.screens, [[[-0.2, -0.4, -0.62], 0.14, 0.14, 1, r], [[0.2, -0.4, -0.62], 0.14, 0.14, 2, r]]);
  for (const k of [-1, 1]) b.buttons(5, 1, 0.13, 0.016, [k * 0.2, -0.313, -0.638], r, { seed: 5 + k }), b.buttons(5, 1, 0.13, 0.016, [k * 0.2, -0.486, -0.598], r, { seed: 9 + k });
  dials(b, G.dials, [[0, -0.395, z(-0.395) + 0.02, 0.052, 1, 0, -0.22], [0, -0.515, z(-0.515) + 0.02, 0.05, 1, 1, -0.22], [-0.115, -0.535, z(-0.535) + 0.012, 0.038, 0, 0, -0.22], [0.115, -0.535, z(-0.535) + 0.012, 0.038, 2, 0, -0.22], [-0.21, -0.55, z(-0.55) + 0.012, 0.032, 2, 1, -0.22],
    ...[0, 1].flatMap((i) => [0, 1].map((j) => [0.2 + i * 0.062, -0.535 - j * 0.066, z(-0.535 - j * 0.066) + 0.012, 0.026, j ? 4 : 3, 0, -0.22]))]);
  b.box('yellow', 0.034, 0.013, 0.02, [-0.31, -0.43, -0.595]);
  b.cyl('white', 0.02, 0.02, 0.012, [-0.31, -0.5, -0.56], [0, 0, Math.PI / 2]);
  // the thick front pane and its frame
  for (const k of [-1, 1]) b.bar('frame', [k * 0.2, T + 0.0, -0.95], [k * 0.17, 0.27, -0.6], 0.04, 0.05), b.bar('frame', [k * 0.41, T + 0.03, -0.5], [k * 0.17, 0.27, -0.6], 0.032, 0.04);
  b.bar('frame', [-0.18, 0.27, -0.6], [0.18, 0.27, -0.6], 0.04, 0.05);
  b.tube('frame', [[-0.17, 0.27, -0.6], [-0.1, 0.33, -0.56], [0, 0.35, -0.55], [0.1, 0.33, -0.56], [0.17, 0.27, -0.6]], 0.018, null, 30);
  const col = stick(b, [0, -0.75, -0.36], 0.27), thr = throttle(b);
  return { group: b.done(), column: col, levers: thr };
}

function extra(G) {
  // nothing that isn't needed: a small black panel, a long stick, and a bubble without a single frame
  const b = new Build(), T = -0.24, z = -0.62;
  shield(b, -0.25, 0.25, T, -0.57, -0.98, 'shield', 0.09);
  b.sheet('black', [-0.32, T - 0.12, z], [-0.2, T - 0.06, z], [0.2, T - 0.06, z], [0.32, T - 0.12, z], [0.24, -0.62, z + 0.03], [-0.24, -0.62, z + 0.03]);
  dials(b, G.dials, [[-0.115, -0.375, z + 0.01, 0.05, 0, 0], [0, -0.365, z + 0.01, 0.055, 1, 0], [0.115, -0.375, z + 0.01, 0.05, 2, 0], [-0.105, -0.49, z + 0.016, 0.044, 3, 0], [0, -0.495, z + 0.016, 0.046, 1, 1], [0.105, -0.49, z + 0.016, 0.044, 2, 1], [0.205, -0.46, z + 0.012, 0.03, 4, 0], [-0.205, -0.46, z + 0.012, 0.03, 3, 1]]);
  b.buttons(6, 1, 0.24, 0.024, [0, -0.565, z + 0.03], [0, 0, 0], { knobs: 0.6, lit: 0.3, seed: 12 });
  for (const k of [-1, 1]) {
    const rail = [[k * 0.05, T - 0.06, -1.1], [k * 0.19, T - 0.045, -0.95], [k * 0.29, T - 0.02, -0.72], [k * 0.34, T, -0.4], [k * 0.36, T + 0.01, 0], [k * 0.34, T + 0.02, 0.8]];
    b.tube('black', rail, 0.013, null, 50);
    b.strip('coal', rail, rail.map(([x, y, q]) => [x * 0.94, -0.8, Math.max(q, -0.72)]));
    b.strip('shield', rail.slice(0, 4), [[k * 0.02, T - 0.08, -1.05], [k * 0.12, T - 0.08, -0.92], [k * 0.21, T - 0.09, -0.75], [k * 0.26, T - 0.12, -0.6]]);
    // the steel tubes of the body, painted red
    b.bar('red', [k * 0.315, T - 0.06, -0.62], [k * 0.3, -0.76, -0.2], 0.018, 0.018);
    b.bar('red', [k * 0.3, -0.76, -0.2], [k * 0.325, T - 0.05, 0.25], 0.018, 0.018);
  }
  b.box('leather', 0.36, 0.7, 0.1, [0, -0.35, 0.38], [-0.4, 0, 0], null, 0.03);
  b.sheet('coal', [-0.4, -0.795, 0.9], [0.4, -0.795, 0.9], [0.4, -0.795, -1.0], [-0.4, -0.795, -1.0]);
  const col = stick(b, [0, -0.78, -0.32], 0.3), thr = new THREE.Group();
  b.g.add(thr);
  b.cyl('metal', 0.007, 0.007, 0.12, [-0.27, -0.47, -0.1], [0, 0, 0], thr);
  b.cyl('yellow', 0.018, 0.018, 0.03, [-0.27, -0.4, -0.1], [0, 0, Math.PI / 2], thr, 16);
  return { group: b.done(), column: col, levers: (t) => (thr.position.z = -0.06 - t * 0.16) };
}

function ask21(G) {
  // hardly anything: a small round panel on a post, a stick, two handles, and a thread of wool on the glass
  const b = new Build(), T = -0.3, z = -0.6;
  shield(b, -0.17, 0.17, T, -0.56, -0.86, 'shield', 0.07);
  b.sheet('coal', [-0.17, T - 0.05, z], [0.17, T - 0.05, z], [0.13, -0.66, z + 0.05], [-0.13, -0.66, z + 0.05]);
  dials(b, G.dials, [[-0.075, -0.415, z + 0.022, 0.05, 0, 0, -0.1], [0.075, -0.415, z + 0.022, 0.05, 2, 0, -0.1], [-0.075, -0.53, z + 0.034, 0.05, 2, 1, -0.1], [0.075, -0.53, z + 0.034, 0.05, 1, 1, -0.1]]);
  b.cyl('yellow', 0.02, 0.02, 0.022, [0, -0.62, z + 0.07], [Math.PI / 2, 0, 0], null, 16); // (lets go of the rope)
  b.box('coal', 0.12, 0.3, 0.1, [0, -0.78, z + 0.01], [0.1, 0, 0], null, 0.02);
  for (const k of [-1, 1]) {
    const rail = [[k * 0.03, T - 0.03, -1.32], [k * 0.13, T - 0.02, -1.2], [k * 0.235, T - 0.005, -0.95], [k * 0.31, T + 0.01, -0.6], [k * 0.345, T + 0.02, -0.15], [k * 0.35, T + 0.025, 0.7]];
    b.tube('white', rail, 0.016, null, 60);
    b.strip('pale', rail, rail.map(([x, y, q]) => [x * 0.96, -0.86, Math.max(q, -1.0)]));
    b.strip('white', rail.slice(0, 5), [[k * 0.02, T - 0.05, -1.24], [k * 0.09, T - 0.05, -1.08], [k * 0.17, T - 0.07, -0.86], [k * 0.25, T - 0.08, -0.55], [k * 0.29, T - 0.08, -0.12]]);
  }
  // the nose in front of the panel
  const lip = [[0.0, T - 0.035, -1.36], [0.03, T - 0.03, -1.32], [0.13, T - 0.02, -1.2], [0.235, T - 0.005, -0.95], [0.3, T + 0.008, -0.68]], hood = lip.map(([x, y, q], i) => [0, y + [0, 0.012, 0.045, 0.05, -0.02][i], q]);
  for (const k of [-1, 1]) b.strip('white', lip.map(([x, y, q]) => [k * x, y, q]), lip.map(([x, y, q], i) => [k * x * 0.5, y + (hood[i][1] - y) * 0.8, q])), b.strip('white', lip.map(([x, y, q], i) => [k * x * 0.5, y + (hood[i][1] - y) * 0.8, q]), hood);
  // the frame of the front cover, behind your head
  b.tube('white', [[-0.35, T + 0.02, 0.24], [-0.32, 0.03, 0.24], [-0.19, 0.24, 0.24], [0, 0.3, 0.24], [0.19, 0.24, 0.24], [0.32, 0.03, 0.24], [0.35, T + 0.02, 0.24]], 0.017);
  // the wool: it shows if you fly straight
  const wool = new THREE.Group();
  wool.position.set(0, -0.045, -0.78);
  b.g.add(wool);
  b.bar('red', [0, 0, 0], [0, 0.028, 0.13], 0.0035, 0.0035, wool);
  b.box('leather', 0.38, 0.7, 0.1, [0, -0.36, 0.34], [-0.6, 0, 0], null, 0.03);
  b.sheet('coal', [-0.36, -0.86, 0.7], [0.36, -0.86, 0.7], [0.3, -0.86, -1.1], [-0.3, -0.86, -1.1]);
  // the blue handle moves the air brakes, the green one trims
  const brake = new THREE.Group();
  brake.position.set(-0.285, -0.44, -0.3);
  b.g.add(brake);
  b.cyl('metal', 0.007, 0.007, 0.16, [0, 0, 0], [Math.PI / 2, 0, 0], brake);
  b.cyl('glowB', 0.014, 0.014, 0.07, [0.02, 0.0, 0.07], [0, 0, Math.PI / 2], brake, 14);
  b.cyl('metal', 0.006, 0.006, 0.1, [-0.285, -0.52, -0.1], [0, 0, 0]);
  b.cyl('green', 0.015, 0.015, 0.03, [-0.285, -0.47, -0.1], [0, 0, 0], null, 14);
  const col = stick(b, [0, -0.84, -0.3], 0.27);
  return { group: b.done(), column: col, levers: () => {}, tick: (t, s) => ((brake.position.z = -0.3 + s.brake * 0.17), wool.rotation.set(Math.sin(t * 17) * 0.02, Math.sin(t * 9) * 0.05 - s.yaw * 0.6 + s.roll * 0.12, 0)) };
}

function beaver(G) {
  // a black panel full of round dials, one column in the middle whose arm carries the wheel, and the round nose in front
  const b = new Build(), h = hull(b, { cx: 0.31, W: -0.5, T: -0.2, up: 0.36, post: 0.055, middle: 0.045, posts: [[-0.12, 0.06]], wall: 'pale', panel: 'dark', frame: 'pale', arch: 0.05, roof: 'pale' }), { cx, T } = h, z = (y) => face(T, y) + 0.012, r = [LEAN, 0, 0];
  const row = (y, l) => l.map(([x, R, i, j]) => [x, y, z(y), R, i, j, LEAN]);
  dials(b, G.dials, [...row(-0.315, [[-0.135, 0.052, 0, 0], [0, 0.056, 1, 0], [0.135, 0.052, 2, 0], [-0.27, 0.036, 4, 0]]), ...row(-0.44, [[-0.135, 0.05, 0, 1], [0, 0.052, 1, 1], [0.135, 0.05, 2, 1], [-0.27, 0.036, 4, 1]]), ...row(-0.335, [[0.5, 0.05, 3, 0], [0.62, 0.05, 3, 1], [0.74, 0.05, 4, 0]]), ...row(-0.45, [[0.5, 0.036, 4, 1], [0.6, 0.036, 4, 0], [0.7, 0.036, 3, 1]])]);
  // the box with the engine levers, high up in the middle
  b.box('steel', 0.19, 0.11, 0.08, [cx, -0.345, z(-0.345) + 0.02], r, null, 0.015);
  b.box('black', 0.16, 0.018, 0.085, [cx, -0.293, z(-0.3) + 0.03], r, null, 0.004);
  b.buttons(4, 2, 0.15, 0.06, [cx, -0.352, z(-0.345) + 0.063], r, { knobs: 0.9, lit: 0, seed: 23 });
  const lev = levers(b, 3, cx, -0.355, z(-0.3) + 0.045, 0.045);
  b.buttons(5, 3, 0.17, 0.1, [cx, -0.45, z(-0.45)], r, { knobs: 0.4, lit: 0.25, seed: 41 });
  b.buttons(12, 1, 0.6, 0.03, [cx - 0.02, -0.535, z(-0.535)], r, { knobs: 0.6, lit: 0.1, seed: 8 });
  // the wheel can be swung over to the other seat
  b.bar('steel', [cx, -1.05, -0.36], [cx, -0.52, -0.5], 0.06, 0.06);
  b.bar('steel', [cx, -0.53, -0.5], [0.02, -0.49, -0.5], 0.045, 0.045);
  b.cyl('black', 0.045, 0.045, 0.07, [cx, -0.53, -0.5], [Math.PI / 2, 0, 0], null, 18);
  const col = yoke(b, [0, -0.48, -0.47]);
  // the nose, with the black paint that keeps the sun out of your eyes
  const nose = (q, R, y) => Array.from({ length: 15 }, (_, i) => { const a = (i / 14 - 0.5) * 2.5; return [cx + Math.sin(a) * R, y + Math.cos(a) * R, q]; });
  const S = [nose(-1.35, 0.6, -0.86), nose(-1.75, 0.63, -0.86), nose(-2.35, 0.62, -0.86), nose(-2.5, 0.56, -0.86)];
  for (let i = 0; i < 3; i++) b.strip('black', S[i], S[i + 1]);
  // the two bars from the panel to the roof, the compass, and the wing struts outside
  for (const k of [-1, 1]) b.bar('pale', [cx + k * 0.2, T - 0.02, -1.0], [cx + k * 0.12, h.up + 0.1, -0.72], 0.025, 0.025);
  b.cyl('black', 0.03, 0.03, 0.05, [cx, 0.12, -0.92], [0, 0, 0], null, 18);
  for (const [s, k] of [[h.W, -1], [h.E, 1]]) b.bar('red', [s + k * 0.16, -1.1, -0.35], [s + k * 3.1, 0.52, -0.3], 0.05, 0.16);
  return { group: b.done(), column: col, levers: lev };
}

function stearman(G) {
  // the back seat of an open biplane: leather around the edge, a small windscreen, and wings and wires in front of you
  const b = new Build(), T = -0.25, z = -0.55;
  // the rim of the hole in the body
  const ring = Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return [Math.sin(a) * 0.36, T - 0.02 - 0.05 * Math.sin(a) ** 2, -0.12 - Math.cos(a) * 0.43]; });
  b.tube('leather', ring, 0.03, null, 80);
  b.sheet('black', [-0.33, T - 0.03, z], [0.33, T - 0.03, z], [0.28, -0.7, z + 0.03], [-0.28, -0.7, z + 0.03]);
  dials(b, G.dials, [[-0.125, -0.365, z + 0.02, 0.05, 0, 0, -0.05], [0, -0.355, z + 0.02, 0.054, 1, 1, -0.05], [0.125, -0.365, z + 0.02, 0.05, 2, 0, -0.05], [-0.125, -0.485, z + 0.026, 0.046, 3, 0, -0.05], [0, -0.485, z + 0.026, 0.046, 0, 1, -0.05], [0.125, -0.485, z + 0.026, 0.046, 4, 0, -0.05], [0.235, -0.42, z + 0.02, 0.032, 4, 1, -0.05], [-0.235, -0.42, z + 0.02, 0.032, 2, 1, -0.05]]);
  b.buttons(5, 1, 0.24, 0.024, [0, -0.575, z + 0.034], [0, 0, 0], { knobs: 0.8, seed: 5 });
  // the windscreen: three small panes in a thin frame
  const y0 = T + 0.015, y1 = T + 0.2;
  for (const [a, c] of [[[-0.12, y0, -0.66], [-0.1, y1, -0.57]], [[0.12, y0, -0.66], [0.1, y1, -0.57]], [[-0.1, y1, -0.57], [0.1, y1, -0.57]], [[-0.12, y0, -0.66], [0.12, y0, -0.66]], [[-0.1, y1, -0.57], [-0.21, y1 - 0.05, -0.45]], [[0.1, y1, -0.57], [0.21, y1 - 0.05, -0.45]], [[-0.21, y1 - 0.05, -0.45], [-0.25, y0 - 0.02, -0.48]], [[0.21, y1 - 0.05, -0.45], [0.25, y0 - 0.02, -0.48]]]) b.bar('metal', a, c, 0.008, 0.008);
  b.pane(0.21, 0.19, [0, (y0 + y1) / 2, -0.615], [-0.45, 0, 0]);
  // the body in front of you, the other seat, and the round engine
  const top = [[-0.42, -0.62, 0], [-0.4, -0.42, 0], [-0.28, -0.3, 0], [-0.12, -0.262, 0], [0.12, -0.262, 0], [0.28, -0.3, 0], [0.4, -0.42, 0], [0.42, -0.62, 0]], at = (q, k = 1) => top.map(([x, y]) => [x * k, y, q]);
  b.strip('navy', at(-0.55), at(-2.35, 0.98));
  b.tube('leather', Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return [Math.sin(a) * 0.3, -0.268 - 0.1 * Math.sin(a) ** 2, -1.24 - Math.cos(a) * 0.37]; }), 0.026, null, 70);
  b.sheet('black', [-0.2, -0.262, -0.96], [0.2, -0.262, -0.96], [0.2, -0.262, -1.52], [-0.2, -0.262, -1.52]);
  for (const k of [-1, 1]) b.bar('metal', [k * 0.11, -0.25, -1.68], [k * 0.1, -0.05, -1.6], 0.01, 0.01);
  b.bar('metal', [-0.1, -0.05, -1.6], [0.1, -0.05, -1.6], 0.01, 0.01);
  for (let i = 0; i < 7; i++) {
    const a = ((i + 0.5) / 7) * Math.PI * 2, x = Math.sin(a) * 0.42, y = -0.72 + Math.cos(a) * 0.42;
    if (y > -0.75) for (let n = 0; n < 4; n++) b.cyl(n % 2 ? 'black' : 'metal', 0.1, 0.1, 0.05, [Math.sin(a) * (0.3 + n * 0.07), -0.72 + Math.cos(a) * (0.3 + n * 0.07), -2.75], [0, 0, -a], null, 16);
  }
  // both wings, with the struts and the wires between them
  for (const k of [-1, 1]) {
    const W = (m, y, q0, q1, x0, x1, up) => (b.sheet(m, [k * x0, y, q0], [k * x1, y + up, q0], [k * x1, y + up, q1], [k * x0, y, q1]), b.bar(m, [k * x0, y + 0.03, q1], [k * x1, y + up + 0.03, q1], 0.09, 0.05), b.bar(m, [k * x0, y + 0.02, q0], [k * x1, y + up + 0.02, q0], 0.02, 0.04));
    W('yellow', 0.76, -1.3, -2.55, 0, 4.7, 0.1);
    // (the ribs under the cloth, and the two wooden beams)
    for (let i = 0; i < 9; i++) b.bar('tan', [k * (0.25 + i * 0.5), 0.748 + i * 0.0106, -1.32], [k * (0.25 + i * 0.5), 0.748 + i * 0.0106, -2.53], 0.018, 0.012);
    for (const q of [-1.55, -2.2]) b.bar('tan', [0, 0.742, q], [k * 4.6, 0.84, q], 0.03, 0.012);
    W('yellow', -1.2, -0.42, -1.82, 0.42, 4.6, 0.1);
    for (const [a, c] of [[[0.4, -0.45, -2.2], [0.62, 0.75, -2.2]], [[0.42, -0.42, -1.6], [0.62, 0.75, -1.55]], [[3.3, -1.12, -1.45], [3.3, 0.82, -2.2]], [[3.3, -1.12, -0.75], [3.3, 0.82, -1.55]]]) b.bar('navy', [k * a[0], a[1], a[2]], [k * c[0], c[1], c[2]], 0.045, 0.075);
    for (const [a, c] of [[[0.45, -1.1, -1.6], [3.28, 0.8, -2.2]], [[0.45, -1.1, -0.85], [3.28, 0.8, -1.55]], [[0.62, 0.74, -2.2], [3.28, -1.1, -1.5]], [[0.62, 0.74, -1.55], [3.28, -1.1, -0.8]]]) b.bar('metal', [k * a[0], a[1], a[2]], [k * c[0], c[1], c[2]], 0.008, 0.008);
    b.sheet('green', [k * 0.36, T - 0.05, -0.55], [k * 0.38, T - 0.05, 0.4], [k * 0.36, -0.95, 0.4], [k * 0.3, -0.95, -0.6]);
  }
  b.sheet('coal', [-0.38, -0.95, 0.5], [0.38, -0.95, 0.5], [0.32, -0.95, -0.8], [-0.32, -0.95, -0.8]);
  b.box('leather', 0.36, 0.6, 0.1, [0, -0.45, 0.32], [-0.15, 0, 0], null, 0.03);
  const col = stick(b, [0, -0.86, -0.28], 0.3), lev = levers(b, 2, -0.29, -0.5, -0.3, 0.03);
  return { group: b.done(), column: col, levers: lev };
}

function f35(G) {
  // one single screen from side to side, a stick at the right hand, and no glass plate: everything is shown inside the helmet
  const b = new Build(), T = -0.245, r = [-0.3, 0, 0];
  shield(b, -0.31, 0.31, T, -0.6, -1.15, 'shield', 0.06);
  tub(b, T, { consoles: 'dark' });
  b.sheet('coal', [-0.42, T - 0.16, -0.65], [-0.23, T - 0.09, -0.68], [0.23, T - 0.09, -0.68], [0.42, T - 0.16, -0.65], [0.36, -0.85, -0.5], [-0.36, -0.85, -0.5]);
  b.box('black', 0.56, 0.228, 0.03, [0, -0.415, -0.612], r, null, 0.014);
  screens(b, G.screens, [[[-0.182, -0.413, -0.594], 0.178, 0.2, 0, r, 0], [[0, -0.413, -0.594], 0.178, 0.2, 1, r, 0], [[0.182, -0.413, -0.594], 0.178, 0.2, 2, r, 0]]);
  b.buttons(9, 1, 0.3, 0.02, [0, T - 0.045, -0.604], [-0.3, 0, 0], { lit: 0.5, seed: 4 });
  dials(b, G.dials, [[0, -0.575, -0.56, 0.034, 1, 0, -0.3]]);
  // the bow of the canopy
  b.tube('frame', [[-0.42, T + 0.03, -0.42], [-0.37, 0.12, -0.44], [-0.21, 0.32, -0.43], [0, 0.38, -0.42], [0.21, 0.32, -0.43], [0.37, 0.12, -0.44], [0.42, T + 0.03, -0.42]], 0.015, null, 60);
  // the lever beside the throttle that makes it hover
  b.box('yellow', 0.05, 0.012, 0.03, [-0.3, -0.47, 0.06]);
  const col = stick(b, [0.31, -0.49, -0.3], 0.09), thr = throttle(b);
  return { group: b.done(), column: col, levers: thr };
}

function h145(G) {
  // glass all around and under your feet, a small panel in the middle, a stick between the knees and the
  // big lever at your left hand that goes up and down with the helicopter
  const b = new Build(), cx = 0.46, T = -0.29, W = -0.6, E = cx * 2 - W, up = 0.4, z = -0.78, r = [-0.2, 0, 0];
  shield(b, cx - 0.42, cx + 0.42, T, -0.72, -1.12, 'shield', 0.07, 0);
  b.box('coal', 0.8, 0.34, 0.08, [cx, T - 0.2, z], r, null, 0.02);
  screens(b, G.screens, [[[cx - 0.27, T - 0.17, z + 0.05], 0.2, 0.2, 0, r], [[cx, T - 0.17, z + 0.05], 0.2, 0.2, 1, r], [[cx + 0.27, T - 0.17, z + 0.05], 0.2, 0.2, 2, r]]);
  dials(b, G.dials, [[cx - 0.12, T - 0.32, z + 0.082, 0.03, 1, 0, -0.2], [cx, T - 0.32, z + 0.082, 0.03, 0, 0, -0.2], [cx + 0.12, T - 0.32, z + 0.082, 0.03, 2, 0, -0.2]]);
  b.box('coal', 0.24, 0.5, 0.9, [cx, -0.86, -0.3], [0.1, 0, 0], null, 0.02);
  b.buttons(5, 9, 0.2, 0.55, [cx, -0.6, -0.26], [-Math.PI / 2 + 0.1, 0, 0], { knobs: 0.4, lit: 0.35, seed: 33 });
  // thin posts: one in the middle, one at each side, the doors
  b.bar('dark', [cx, T - 0.02, -1.15], [cx, up + 0.04, -0.62], 0.035, 0.05);
  for (const s of [W, E]) {
    const k = s === W ? -1 : 1;
    b.bar('dark', [s + k * 0.02, -0.62, -0.92], [s, 0.02, -0.72], 0.045, 0.05);
    b.bar('dark', [s, 0.02, -0.72], [s - k * 0.04, up, -0.42], 0.045, 0.05);
    b.bar('dark', [s + k * 0.08, -0.6, 0.18], [s, up, 0.12], 0.07, 0.07);
    b.bar('dark', [s + k * 0.03, -0.42, -0.86], [s + k * 0.08, -0.42, 0.6], 0.05, 0.05);
    b.sheet('coal', [s + k * 0.03, -0.42, -0.88], [s + k * 0.1, -0.42, 0.9], [s + k * 0.1, -1.05, 0.9], [s + k * 0.03, -1.05, -0.88]);
    b.bar('dark', [s - k * 0.04, up, -0.42], [s, up, 0.7], 0.06, 0.06);
    b.sheet('dark', [s, up, 0.1], [s, up, 0.9], [cx, up + 0.08, 0.9], [cx, up + 0.08, 0.1]);
    b.bar('dark', [s - k * 0.04, up, -0.42], [cx, up + 0.04, -0.62], 0.05, 0.05);
  }
  b.box('coal', 0.34, 0.06, 0.5, [cx, up + 0.03, -0.2], [0.12, 0, 0], null, 0.012);
  b.buttons(7, 8, 0.3, 0.42, [cx, up - 0.005, -0.2], [Math.PI / 2 + 0.12, 0, 0], { knobs: 0.35, lit: 0.45, seed: 44 });
  // the floor, open in front of the pedals
  b.sheet('dark', [W, -1.05, 0.9], [E, -1.05, 0.9], [E, -1.05, -0.45], [W, -1.05, -0.45]);
  for (const x of [0, cx * 2]) for (const k of [-1, 1]) b.box('metal', 0.09, 0.12, 0.015, [x + k * 0.1, -0.86, -0.72], [-0.5, 0, 0]), b.bar('dark', [x + k * 0.1, -0.88, -0.72], [x + k * 0.1, -1.05, -0.5], 0.02, 0.02);
  b.sheet('dark', [W - 0.1, -1.05, 0.9], [E + 0.1, -1.05, 0.9], [E + 0.1, up + 0.1, 0.9], [W - 0.1, up + 0.1, 0.9]);
  b.box('leather', 0.44, 0.7, 0.12, [cx * 2, -0.35, 0.28], [-0.12, 0, 0], null, 0.04);
  b.box('leather', 0.44, 0.12, 0.42, [cx * 2, -0.72, 0.04], [0, 0, 0], null, 0.04);
  const c1 = stick(b, [0, -0.86, -0.36], 0.34), c2 = stick(b, [cx * 2, -0.86, -0.36], 0.34), lev = [];
  for (const x of [-0.32, cx * 2 - 0.32]) {
    const o = new THREE.Group();
    o.position.set(x, -0.82, 0.2);
    b.g.add(o);
    b.bar('dark', [0, 0, 0], [0, 0.1, -0.5], 0.03, 0.03, o);
    b.box('black', 0.055, 0.06, 0.12, [0, 0.12, -0.54], [0.2, 0, 0], o, 0.014);
    b.cyl('red', 0.007, 0.007, 0.01, [0, 0.152, -0.54], [0, 0, 0], o, 10);
    lev.push(o);
  }
  return { group: b.done(), column: both(c1, c2), levers: (t) => lev.forEach((o) => (o.rotation.x = -0.12 + t * 0.42)) };
}

function f22(G) {
  // one big colour screen with three around it, a stick at the right hand and no frame at all
  const b = new Build(), T = -0.235, r = [-0.3, 0, 0];
  shield(b, -0.3, 0.3, T, -0.6, -1.15, 'shield', 0.07);
  tub(b, T, { consoles: 'dark' });
  b.sheet('dark', [-0.42, T - 0.16, -0.65], [-0.23, T - 0.09, -0.68], [0.23, T - 0.09, -0.68], [0.42, T - 0.16, -0.65], [0.36, -0.85, -0.5], [-0.36, -0.85, -0.5]);
  sight(b, T, 0.25, 0.03);
  keypad(b, T, 0.17, 0.062);
  screens(b, G.screens, [[[0, -0.43, -0.6], 0.185, 0.185, 1, r], [[-0.198, -0.44, -0.6], 0.14, 0.14, 0, r], [[0.198, -0.44, -0.6], 0.14, 0.14, 2, r], [[0, -0.61, -0.545], 0.13, 0.13, 2, r]]);
  // the two little ones on top
  for (const [k, u, v] of [[-1, 0, 0], [1, 1024, 60]]) {
    b.box('black', 0.1, 0.07, 0.03, [k * 0.145, T - 0.075, -0.63], r, null, 0.008);
    const m = G.screens.plane(0.082, 0.052, u, v, 440, 280);
    m.position.set(k * 0.145, T - 0.072, -0.614);
    m.rotation.x = -0.3;
    b.g.add(m);
  }
  const col = stick(b, [0.31, -0.49, -0.3], 0.09), thr = throttle(b);
  return { group: b.done(), column: col, levers: thr };
}

function sr71(G) {
  // 1964: round dials, a thick V of window frames, and a map on film where others have a radar
  const b = new Build(), T = -0.23, r = [-0.25, 0, 0], z = (y) => -0.655 + (T - y) * 0.26;
  shield(b, -0.3, 0.3, T, -0.6, -1.15, 'shield', 0.07);
  tub(b, T, { consoles: 'dark' });
  b.sheet('black', [-0.42, T - 0.17, -0.63], [-0.25, T - 0.08, -0.66], [0.25, T - 0.08, -0.66], [0.42, T - 0.17, -0.63], [0.36, -0.85, -0.5], [-0.36, -0.85, -0.5]);
  dials(b, G.dials, [[0, -0.335, z(-0.335) + 0.01, 0.058, 1, 0, -0.25], [-0.122, -0.33, z(-0.33) + 0.01, 0.047, 0, 0, -0.25], [0.122, -0.33, z(-0.33) + 0.01, 0.047, 2, 0, -0.25], [-0.122, -0.437, z(-0.437) + 0.01, 0.044, 0, 1, -0.25], [0.122, -0.437, z(-0.437) + 0.01, 0.044, 2, 1, -0.25], [0, -0.46, z(-0.46) + 0.01, 0.054, 1, 1, -0.25],
    ...[0, 1].flatMap((i) => [0, 1, 2].map((j) => [0.222 + i * 0.066, -0.33 - j * 0.07, z(-0.33 - j * 0.07) + 0.01, 0.027, j === 1 ? 4 : 3, j === 2 ? 1 : 0, -0.25])), [-0.232, -0.34, z(-0.34) + 0.01, 0.034, 4, 1, -0.25], [-0.232, -0.425, z(-0.425) + 0.01, 0.03, 3, 1, -0.25]]);
  // the map on film
  screens(b, G.screens, [[[0, -0.6, z(-0.6) + 0.012], 0.14, 0.14, 1, r]]);
  b.buttons(10, 1, 0.42, 0.024, [0, -0.262, -0.628], r, { lit: 0.7, seed: 6 });
  // the eyepiece of the periscope
  b.cyl('dark', 0.03, 0.034, 0.05, [0, T - 0.002, -0.62], [Math.PI / 2 - 0.2, 0, 0], null, 24);
  b.cyl('lens', 0.021, 0.021, 0.004, [0, T + 0.002, -0.594], [Math.PI / 2 - 0.2, 0, 0], null, 24);
  b.add(new THREE.TorusGeometry(0.0245, 0.003, 8, 30), 'metal', { p: [0, T + 0.002, -0.593], r: [-0.2, 0, 0] });
  b.bar('frame', [0, T, -1.12], [0, 0.34, -0.5], 0.018, 0.04);
  for (const k of [-1, 1]) {
    b.bar('frame', [k * 0.36, T + 0.02, -0.66], [k * 0.14, 0.33, -0.38], 0.036, 0.04);
    b.bar('frame', [k * 0.14, 0.33, -0.4], [0, 0.35, -0.5], 0.05, 0.05);
    b.bar('frame', [k * 0.4, T + 0.05, -0.12], [k * 0.27, 0.22, -0.16], 0.05, 0.05);
    b.sheet('dark', [k * 0.16, 0.335, -0.36], [k * 0.17, 0.32, 0.9], [k * 0.28, 0.2, 0.9], [k * 0.26, 0.2, -0.3]);
  }
  b.sheet('dark', [-0.15, 0.345, -0.42], [0.15, 0.345, -0.42], [0.17, 0.32, 0.9], [-0.17, 0.32, 0.9]);
  const col = stick(b, [0, -0.72, -0.32], 0.28), thr = throttle(b);
  return { group: b.done(), column: col, levers: thr };
}

function lightPlane(G) {
  const b = new Build(), cx = 0.3, T = -0.2, z = -0.68;
  shield(b, -0.4, 1.0, T, -0.6, -1.05, 'shield', 0.05);
  b.sheet('panel', [-0.44, T - 0.04, z], [1.04, T - 0.04, z], [1.04, -0.66, z + 0.02], [-0.44, -0.66, z + 0.02]);
  b.sheet('dark', [-0.5, -0.6, z - 0.01], [1.1, -0.6, z - 0.01], [1.1, -1.02, z - 0.1], [-0.5, -1.02, z - 0.1]);
  b.bar('black', [-0.42, -0.655, z + 0.02], [1.02, -0.655, z + 0.02], 0.03, 0.03);
  const R = 0.05, xs = [-0.125, 0, 0.125], ys = [-0.325, -0.448];
  dials(b, G.dials, [...ys.flatMap((y, j) => xs.map((x, i) => [x, y, z + 0.006, R, i, j])), [0.245, ys[1], z + 0.008, 0.043, 3, 0], [-0.24, ys[0], z + 0.006, 0.036, 3, 1], [-0.24, ys[1], z + 0.006, 0.036, 4, 0], [-0.24, ys[0] - 0.255, z + 0.012, 0.036, 4, 1]]);
  // radios
  b.box('black', 0.19, 0.34, 0.02, [0.42, -0.42, z + 0.008], [0, 0, 0], null, 0.005);
  const radio = G.dials.plane(0.15, 0.3, 1280, 0, 256, 512);
  radio.position.set(0.41, -0.42, z + 0.0195);
  b.g.add(radio);
  for (let i = 0; i < 5; i++) b.cyl('grey', 0.008, 0.009, 0.014, [0.504, -0.3 - i * 0.056, z + 0.02], [Math.PI / 2, 0, 0], null, 12);
  b.buttons(9, 1, 0.4, 0.035, [0.02, -0.59, z + 0.018], [0, 0, 0], { knobs: 0.2, lit: 0.1, seed: 12 });
  b.box('dark', 0.36, 0.2, 0.012, [0.76, -0.4, z + 0.01], [0, 0, 0], null, 0.006); // the glove box
  b.cyl('metal', 0.012, 0.012, 0.012, [0.76, -0.33, z + 0.02], [Math.PI / 2, 0, 0], null, 14);
  // throttle and mixture: push knobs
  const thr = new THREE.Group();
  b.g.add(thr);
  b.cyl('metal', 0.006, 0.006, 0.12, [0.25, -0.585, z + 0.04], [Math.PI / 2, 0, 0], thr);
  b.cyl('black', 0.019, 0.017, 0.022, [0.25, -0.585, z + 0.105], [Math.PI / 2, 0, 0], thr);
  b.cyl('metal', 0.005, 0.005, 0.05, [0.31, -0.585, z + 0.03], [Math.PI / 2, 0, 0]);
  b.cyl('red', 0.015, 0.015, 0.018, [0.31, -0.585, z + 0.058], [Math.PI / 2, 0, 0]);
  const col = yoke(b, [0, -0.5, -0.46]), col2 = yoke(b, [0.72, -0.5, -0.46]);
  // windscreen posts, roof, doors
  const W = -0.46, E = cx * 2 - W, up = 0.33;
  for (const s of [W, E]) {
    const k = s === W ? -1 : 1;
    b.bar('white', [s + k * 0.0, T - 0.03, -0.86], [s, up, -0.42], 0.045, 0.05);
    b.bar('white', [s + k * 0.03, T - 0.08, 0.32], [s, up, 0.26], 0.06, 0.07);
    b.bar('panel', [s, T - 0.05, -0.92], [s + k * 0.03, T - 0.08, 0.9], 0.05, 0.06);
    b.bar('white', [s, up, -0.45], [s, up, 0.9], 0.07, 0.05);
    b.sheet('panel', [s, T - 0.05, -0.95], [s + k * 0.03, T - 0.08, 0.95], [s + k * 0.03, -1, 0.95], [s, -1, -0.95]);
  }
  b.bar('white', [W, up + 0.01, -0.42], [E, up + 0.01, -0.42], 0.06, 0.07);
  b.sheet('beige', [W, up + 0.02, -0.42], [E, up + 0.02, -0.42], [E, up + 0.02, 0.95], [W, up + 0.02, 0.95]);
  for (const x of [0, 0.6]) b.box('beige', 0.34, 0.015, 0.13, [x, up - 0.012, -0.32], [0.12, 0, 0], null, 0.006); // sun visors, folded up
  b.cyl('black', 0.032, 0.032, 0.05, [cx, 0.06, -0.82], [0, 0, 0], null, 20); // the compass in the windscreen
  b.bar('black', [cx, 0.08, -0.82], [cx, up, -0.46], 0.005, 0.005);
  b.sheet('beige', [W, -0.15, 0.95], [E, -0.15, 0.95], [E, up, 0.95], [W, up, 0.95]);
  b.sheet('dark', [W, -1, 0.95], [E, -1, 0.95], [E, -1, -0.9], [W, -1, -0.9]);
  b.box('leather', 0.42, 0.62, 0.11, [0.66, -0.4, 0.3], [-0.15, 0, 0], null, 0.04);
  return { group: b.done(), column: (p, q) => (col(p, q), col2(p, q)), levers: (t) => (thr.position.z = 0.05 - t * 0.07) };
}

function warbird(G) {
  const b = new Build(), T = -0.22, z = -0.6;
  shield(b, -0.28, 0.28, T, -0.56, -1.0, 'shield', 0.09);
  b.sheet('black', [-0.36, T - 0.05, z - 0.02], [0.36, T - 0.05, z - 0.02], [0.3, -0.72, z + 0.03], [-0.3, -0.72, z + 0.03]);
  b.box('dark', 0.36, 0.235, 0.016, [0, -0.405, z + 0.004], [-0.08, 0, 0], null, 0.004);
  const R = 0.048, xs = [-0.115, 0, 0.115], ys = [-0.345, -0.46];
  dials(b, G.dials, [...ys.flatMap((y, j) => xs.map((x, i) => [x, y, z + 0.018 + (y + 0.4) * -0.08, R, i, j, -0.08])), [0.24, -0.35, z + 0.012, 0.042, 3, 0], [0.235, -0.455, z + 0.02, 0.036, 4, 0], [-0.235, -0.35, z + 0.012, 0.038, 4, 1], [-0.235, -0.45, z + 0.02, 0.036, 3, 1]]);
  b.buttons(10, 1, 0.5, 0.03, [0, -0.56, z + 0.03], [0, 0, 0], { knobs: 0.7, seed: 6 });
  // the gun sight: a lens and a slanted glass
  b.cyl('black', 0.032, 0.04, 0.05, [0, T + 0.01, -0.66], [0, 0, 0]);
  b.bar('black', [-0.034, T + 0.03, -0.66], [-0.034, T + 0.12, -0.7], 0.005, 0.012);
  b.bar('black', [0.034, T + 0.03, -0.66], [0.034, T + 0.12, -0.7], 0.005, 0.012);
  b.pane(0.066, 0.1, [0, T + 0.085, -0.68], [-0.6, 0, 0]);
  for (const k of [-1, 1]) {
    b.sheet('green', [k * 0.36, T + 0.0, -0.75], [k * 0.4, T - 0.02, 0.7], [k * 0.38, -0.8, 0.7], [k * 0.33, -0.8, -0.75]);
    const rail = [[k * 0.04, T - 0.05, -1.18], [k * 0.17, T - 0.035, -1.03], [k * 0.29, T - 0.01, -0.8], [k * 0.36, T + 0.005, -0.5], [k * 0.4, T - 0.01, 0], [k * 0.4, T - 0.01, 0.8]];
    b.tube('green', rail, 0.015, null, 50);
    b.strip('green', rail, rail.map(([x, y, q]) => [x * 0.94, -0.8, Math.max(q, -0.75)]));
    b.strip('shield', rail.slice(0, 4), [[k * 0.02, T - 0.06, -1.1], [k * 0.1, T - 0.06, -0.95], [k * 0.2, T - 0.08, -0.75], [k * 0.27, T - 0.13, -0.6]]);
    for (let i = 0; i < 4; i++) b.bar('green', [k * 0.355, T - 0.03, -0.5 + i * 0.3], [k * 0.345, -0.75, -0.5 + i * 0.3], 0.02, 0.03);
    b.bar('green', [k * 0.17, T + 0.02, -0.9], [k * 0.15, 0.2, -0.56], 0.022, 0.03); // the flat front pane
    b.bar('green', [k * 0.15, 0.2, -0.56], [k * 0.1, 0.24, -0.4], 0.022, 0.03);
  }
  b.bar('green', [-0.15, 0.2, -0.56], [0.15, 0.2, -0.56], 0.022, 0.03);
  const hoop = (z0, r = 0.018) => b.tube('green', [[-0.4, T, z0], [-0.35, 0.05, z0], [-0.2, 0.23, z0], [0, 0.28, z0], [0.2, 0.23, z0], [0.35, 0.05, z0], [0.4, T, z0]], r);
  hoop(-0.36);
  hoop(0.4);
  b.tube('black', [[0, 0.29, -0.4], [0, 0.31, -0.42], [0, 0.31, -0.5]], 0.005); // the mirror
  b.box('metal', 0.11, 0.045, 0.012, [0, 0.33, -0.5], [0.1, 0, 0], null, 0.01);
  // the spade grip
  const o = new THREE.Group();
  o.position.set(0, -0.72, -0.34);
  b.g.add(o);
  b.cyl('black', 0.014, 0.018, 0.2, [0, 0.1, 0], [0, 0, 0], o);
  b.add(new THREE.TorusGeometry(0.05, 0.0115, 10, 34), 'black', { p: [0, 0.25, 0], to: o });
  b.box('metal', 0.05, 0.022, 0.02, [0, 0.25, 0], [0, 0, 0], o);
  b.cyl('red', 0.009, 0.009, 0.012, [0, 0.25, 0.013], [Math.PI / 2, 0, 0], o, 12);
  const lev = levers(b, 2, -0.33, -0.47, -0.32, 0.03);
  b.box('dark', 0.05, 0.14, 0.2, [-0.34, -0.52, -0.32], [0, 0, 0], null, 0.01);
  b.box('leather', 0.36, 0.7, 0.1, [0, -0.35, 0.36], [-0.15, 0, 0], null, 0.03);
  b.sheet('green', [-0.38, -0.8, 0.7], [0.38, -0.8, 0.7], [0.33, -0.8, -0.75], [-0.33, -0.8, -0.75]);
  return { group: b.done(), column: (p, q) => o.rotation.set(p * 0.18, 0, -q * 0.2), levers: lev };
}

function mustang(G) {
  // a black panel under a deep shield, a big round of glass over your head and nothing in the way
  const b = new Build(), T = -0.225, z = -0.61;
  shield(b, -0.265, 0.265, T, -0.57, -1.0, 'shield', 0.085);
  b.sheet('black', [-0.38, T - 0.05, z - 0.02], [0.38, T - 0.05, z - 0.02], [0.3, -0.74, z + 0.03], [-0.3, -0.74, z + 0.03]);
  // the flying instruments in their own frame, the engine ones at the right
  b.box('coal', 0.37, 0.24, 0.014, [-0.04, -0.41, z + 0.004], [-0.08, 0, 0], null, 0.012);
  const xs = [-0.158, -0.04, 0.078], ys = [-0.35, -0.467], q = (y) => z + 0.018 + (y + 0.4) * -0.08;
  dials(b, G.dials, [...ys.flatMap((y, j) => xs.map((x, i) => [x, y, q(y), 0.05, i, j, -0.08])), [0.2, -0.335, z + 0.012, 0.04, 3, 0], [0.2, -0.43, z + 0.018, 0.04, 4, 0], [0.285, -0.345, z + 0.012, 0.034, 4, 1], [0.283, -0.425, z + 0.018, 0.034, 3, 1], [0.2, -0.52, z + 0.026, 0.034, 3, 1], [-0.27, -0.35, z + 0.012, 0.036, 3, 1]]);
  b.buttons(9, 1, 0.42, 0.03, [-0.02, -0.575, z + 0.03], [0, 0, 0], { knobs: 0.6, lit: 0.1, seed: 16 });
  b.box('yellow', 0.05, 0.014, 0.012, [-0.27, -0.42, z + 0.02], [0, 0, 0.3]);
  b.box('red', 0.03, 0.016, 0.012, [-0.27, -0.46, z + 0.022]);
  // the sight: a box with a round lens and a slanted glass
  b.box('black', 0.1, 0.055, 0.12, [0, T + 0.02, -0.68], [0, 0, 0], null, 0.012);
  b.cyl('lens', 0.026, 0.026, 0.006, [0, T + 0.05, -0.68], [0, 0, 0], null, 24);
  for (const k of [-1, 1]) b.bar('black', [k * 0.045, T + 0.04, -0.66], [k * 0.045, T + 0.14, -0.71], 0.005, 0.012);
  b.pane(0.088, 0.115, [0, T + 0.098, -0.69], [-0.55, 0, 0]);
  for (const k of [-1, 1]) {
    const rail = [[k * 0.04, T - 0.05, -1.18], [k * 0.19, T - 0.035, -1.03], [k * 0.31, T - 0.01, -0.8], [k * 0.38, T + 0.01, -0.5], [k * 0.42, T + 0.015, 0], [k * 0.42, T + 0.015, 0.8]];
    b.tube('dark', rail, 0.016, null, 50);
    b.strip('green', rail, rail.map(([x, y, w]) => [x * 0.94, -0.8, Math.max(w, -0.75)]));
    b.strip('shield', rail.slice(0, 4), [[k * 0.02, T - 0.06, -1.1], [k * 0.1, T - 0.06, -0.95], [k * 0.21, T - 0.07, -0.75], [k * 0.29, T - 0.07, -0.62]]);
    // the flat front pane between two posts, and the side panes behind it
    b.bar('dark', [k * 0.17, T + 0.01, -0.95], [k * 0.155, 0.23, -0.6], 0.02, 0.03);
    b.box('green', 0.1, 0.05, 0.75, [k * 0.35, -0.5, -0.1], [0, 0, 0], null, 0.012);
    b.buttons(3, 9, 0.08, 0.5, [k * 0.35, -0.473, -0.1], [-Math.PI / 2, 0, 0], { knobs: 0.6, lit: 0.12, seed: 26 + k });
  }
  b.tube('dark', [[-0.4, T + 0.01, -0.44], [-0.36, 0.08, -0.5], [-0.2, 0.25, -0.57], [0, 0.29, -0.59], [0.2, 0.25, -0.57], [0.36, 0.08, -0.5], [0.4, T + 0.01, -0.44]], 0.018, null, 60);
  b.box('leather', 0.36, 0.7, 0.1, [0, -0.35, 0.36], [-0.15, 0, 0], null, 0.03);
  b.sheet('green', [-0.4, -0.8, 0.7], [0.4, -0.8, 0.7], [0.33, -0.8, -0.75], [-0.33, -0.8, -0.75]);
  const col = stick(b, [0, -0.78, -0.33], 0.29);
  b.box('dark', 0.05, 0.13, 0.22, [-0.35, -0.5, -0.33], [0, 0, 0], null, 0.01);
  const lev = levers(b, 3, -0.34, -0.45, -0.33, 0.024);
  return { group: b.done(), column: col, levers: lev };
}

function mig29(G) {
  // turquoise like every cockpit from there, big round dials, one small screen high up at the right
  const b = new Build(), T = -0.235, r = [-0.2, 0, 0], z = (y) => -0.675 + (T - 0.06 - y) * 0.25;
  shield(b, -0.31, 0.31, T, -0.6, -1.15, 'shield', 0.07);
  tub(b, T, { rim: 0.45, consoles: 'turquoise2' });
  b.sheet('turquoise', [-0.44, T - 0.15, -0.65], [-0.25, T - 0.07, -0.68], [0.25, T - 0.07, -0.68], [0.44, T - 0.15, -0.65], [0.36, -0.85, -0.52], [-0.36, -0.85, -0.52]);
  sight(b, T, 0.2, 0.02, -0.38);
  b.box('black', 0.17, 0.05, 0.05, [0, T - 0.045, -0.61], r, null, 0.008);
  b.buttons(7, 2, 0.15, 0.04, [0, T - 0.045, -0.584], r, { lit: 0.5, knobs: 0.2, seed: 3 });
  screens(b, G.screens, [[[0.2, -0.388, z(-0.388) + 0.014], 0.135, 0.135, 1, r]]);
  // white line down the middle: where to push the stick when it spins
  b.box('white', 0.007, 0.3, 0.004, [0, -0.52, z(-0.52) + 0.012], r);
  dials(b, G.dials, [[0, -0.372, z(-0.372) + 0.018, 0.06, 1, 0, -0.2], [0, -0.505, z(-0.505) + 0.018, 0.057, 1, 1, -0.2], [-0.128, -0.365, z(-0.365) + 0.014, 0.05, 0, 0, -0.2], [-0.128, -0.482, z(-0.482) + 0.014, 0.05, 2, 0, -0.2], [-0.24, -0.39, z(-0.39) + 0.012, 0.04, 0, 1, -0.2], [-0.24, -0.485, z(-0.485) + 0.012, 0.04, 2, 1, -0.2], [0.128, -0.508, z(-0.508) + 0.014, 0.041, 3, 0, -0.2], [0.222, -0.508, z(-0.508) + 0.014, 0.041, 4, 0, -0.2], [0.128, -0.603, z(-0.603) + 0.014, 0.034, 4, 1, -0.2], [0.21, -0.603, z(-0.603) + 0.014, 0.034, 3, 1, -0.2]]);
  b.buttons(5, 3, 0.15, 0.08, [-0.2, -0.572, z(-0.572) + 0.006], r, { knobs: 0.4, lit: 0.6, seed: 14 });
  b.cyl('red', 0.016, 0.016, 0.012, [-0.33, -0.41, -0.6], [Math.PI / 2, 0, 0], null, 18);
  gearHandle(b, -0.33, -0.5, -0.57);
  // the bow of the windscreen, with three mirrors on it
  b.tube('frame', [[-0.41, T + 0.02, -0.55], [-0.37, 0.1, -0.57], [-0.21, 0.31, -0.55], [0, 0.37, -0.54], [0.21, 0.31, -0.55], [0.37, 0.1, -0.57], [0.41, T + 0.02, -0.55]], 0.021, null, 60);
  b.box('metal', 0.07, 0.036, 0.012, [0, 0.325, -0.52], [0.2, 0, 0], null, 0.01);
  for (const k of [-1, 1]) b.box('metal', 0.055, 0.036, 0.012, [k * 0.185, 0.27, -0.52], [0.2, k * -0.3, 0], null, 0.01);
  const col = stick(b, [0, -0.77, -0.36], 0.29), thr = throttle(b);
  return { group: b.done(), column: col, levers: thr, tint: [1] };
}

function g650(G) {
  // four very wide screens, cream leather, and a glass plate for the captain
  const b = new Build(), h = hull(b, { cx: 0.47, W: -0.66, up: 0.37, post: 0.055, middle: 0.05, posts: [[-0.06, 0.07]], wall: 'beige', panel: 'coal', roof: 'beige', frame: 'pale', arch: 0.045 }), { cx, T, up } = h, y = -0.385, r = [LEAN, 0, 0], z = face(T, y) + 0.012;
  modePanel(b, h, 0.62, 'black');
  const wide = (x, u, v) => {
    b.box('black', 0.332, 0.216, 0.022, [x, y, z], r, null, 0.01);
    screens(b, G.screens, [[[x - 0.08, y, z + 0.0025], 0.158, 0.192, u, r, 0], [[x + 0.08, y, z + 0.0025], 0.158, 0.192, v, r, 0]]);
  };
  wide(-0.04, 0, 1);
  wide(cx - 0.17, 2, 1);
  wide(cx + 0.17, 1, 2);
  wide(cx * 2 + 0.04, 1, 0);
  // at the side: a small standby screen, the clock, an air vent
  for (const [x, k] of [[-0.34, -1], [cx * 2 + 0.34, 1]]) {
    screens(b, G.screens, [[[x, -0.345, face(T, -0.345) + 0.012], 0.105, 0.105, 0, r]]);
    dials(b, G.dials, [[x - 0.035, -0.45, face(T, -0.45) + 0.008, 0.03, 4, 1, LEAN]]);
    b.buttons(2, 3, 0.06, 0.07, [x + 0.045, -0.45, face(T, -0.45) + 0.006], r, { knobs: 0.4, lit: 0.4, seed: 8 });
    b.cyl('metal', 0.034, 0.034, 0.014, [x + k * 0.13, -0.36, face(T, -0.36)], [Math.PI / 2 - 0.155, 0, 0], null, 24);
    b.cyl('black', 0.027, 0.027, 0.02, [x + k * 0.13, -0.36, face(T, -0.36)], [Math.PI / 2 - 0.155, 0, 0], null, 24);
  }
  for (const x of [0, cx * 2]) b.bar('wood', [x - 0.42, -0.535, face(T, -0.535) + 0.004], [x + 0.42, -0.535, face(T, -0.535) + 0.004], 0.03, 0.012);
  // two little touch screens on the way down to the levers
  for (const k of [-1, 1]) screens(b, G.screens, [[[cx + k * 0.105, -0.59, -0.6], 0.13, 0.1, 1, [-0.75, 0, 0]]]);
  gearHandle(b, cx, -0.52, -0.655);
  pedestal(b, cx, 0.34, 'coal');
  overhead(b, h, 0.44, 'coal');
  plate(b, 0, 0.015, -0.46, 0.25, 0.18, up);
  // the wooden rim below the side windows
  for (const s of [h.W, h.E]) b.bar('wood', [s + (s < 0 ? 0.03 : -0.03), T - 0.075, -0.95], [s + (s < 0 ? -0.17 : 0.17), T - 0.1, 0.6], 0.02, 0.035);
  const c1 = yoke(b, [0, -0.49, -0.5]), c2 = yoke(b, [cx * 2, -0.49, -0.5]), lev = levers(b, 2, cx, -0.66, -0.42, 0.055);
  return { group: b.done(), column: both(c1, c2), levers: lev };
}

function buran(G) {
  // small thick windows, switches on every wall, screens in the middle and a stick between the knees
  const b = new Build(), h = hull(b, { cx: 0.56, W: -0.74, T: -0.17, up: 0.32, post: 0.15, middle: 0.13, posts: [[-0.42, 0.14], [0.1, 0.16]], wall: 'grey', panel: 'steel', frame: 'grey', arch: 0.04, roof: 'grey' }), { cx, T, up } = h, r = [LEAN, 0, 0], z = (y) => face(T, y) + 0.01;
  b.box('steel', 1.5, 0.07, 0.05, [cx, T - 0.035, -0.695], [-0.1, 0, 0], null, 0.008);
  b.buttons(39, 2, 1.46, 0.055, [cx, T - 0.035, -0.669], [-0.1, 0, 0], { knobs: 0.1, lit: 0.6, seed: 71 });
  for (const x of [0, cx * 2]) {
    const k = x ? -1 : 1;
    screens(b, G.screens, [[[x + k * 0.03, -0.36, z(-0.36)], 0.17, 0.17, 0, r]]);
    dials(b, G.dials, [[x - k * 0.13, -0.31, z(-0.31), 0.048, 0, 0, LEAN], [x - k * 0.13, -0.42, z(-0.42), 0.048, 1, 1, LEAN], [x + k * 0.175, -0.31, z(-0.31), 0.044, 2, 0, LEAN], [x + k * 0.175, -0.41, z(-0.41), 0.044, 2, 1, LEAN], [x - k * 0.245, -0.34, z(-0.34), 0.04, 4, 1, LEAN]]);
    b.buttons(12, 3, 0.4, 0.07, [x, -0.515, z(-0.515)], r, { knobs: 0.3, lit: 0.4, seed: 15 + k });
    dials(b, G.dials, [[x - k * 0.245, -0.435, z(-0.435), 0.036, 3, 1, LEAN]]);
    b.box('coal', 0.27, 0.34, 0.01, [x - k * 0.46, -0.42, z(-0.42) - 0.004], r, null, 0.004);
    b.buttons(8, 10, 0.25, 0.32, [x - k * 0.46, -0.42, z(-0.42) + 0.003], r, { knobs: 0.3, lit: 0.35, seed: 61 });
  }
  screens(b, G.screens, [[[cx - 0.1, -0.345, z(-0.345)], 0.175, 0.175, 1, r], [[cx + 0.1, -0.345, z(-0.345)], 0.175, 0.175, 2, r]]);
  b.buttons(14, 5, 0.38, 0.13, [cx, -0.52, z(-0.52)], r, { knobs: 0.25, lit: 0.5, seed: 28 });
  gearHandle(b, 0.27, -0.49, -0.66);
  b.box('steel', 0.36, 0.5, 0.8, [cx, -0.85, -0.3], [0.1, 0, 0], null, 0.02);
  b.buttons(9, 14, 0.31, 0.6, [cx, -0.59, -0.28], [-Math.PI / 2 + 0.1, 0, 0], { knobs: 0.35, lit: 0.45, seed: 33 });
  overhead(b, h, 0.95, 'steel');
  for (const s of [h.W, h.E]) b.buttons(16, 6, 0.8, 0.26, [s + (s < 0 ? 0.0 : 0), -0.42, -0.25], [0, s < 0 ? Math.PI / 2 - 0.12 : -Math.PI / 2 + 0.12, 0], { knobs: 0.4, lit: 0.35, seed: 52 });
  const c1 = stick(b, [0, -0.76, -0.4], 0.27), c2 = stick(b, [cx * 2, -0.76, -0.4], 0.27);
  return { group: b.done(), column: both(c1, c2), levers: () => {} };
}

const ROOMS = { b52, beaver, ask21, stearman, f14, v22, ch47, dc3, p51: mustang, mig29, g650, buran, f35, h145, a380, beluga, a10, extra, b737, b787, b747, concorde, an225, b2, cl415, c130, f16, f18, f22, sr71, c172: lightPlane, spitfire: warbird };
export function makeCockpit(G, spec) {
  return (ROOMS[spec.id] || { light: lightPlane, fighter: f16, airliner: b737 }[spec.cockpit])(G, spec);
}
