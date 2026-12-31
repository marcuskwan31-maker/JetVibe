// Paints the side of a plane onto a canvas: windows, doors, cockpit glass, stripes and lettering.
// The picture is a side view in meters: d = distance from the nose, z = height (0 = the middle of
// the fuselage). planes.js projects it onto the fuselage and the fins. The bottom half of the
// canvas is the right side (nose pointing right), the top half the left side.
// A second, smaller canvas says what is glass (green) and what shines at night (red).
import * as THREE from 'three';

const FONT = '"Barlow Condensed", "Bahnschrift", "Arial Narrow", Arial, sans-serif';

class SidePainter {
  constructor(g, m, box, W, H, MW, MH) {
    Object.assign(this, { g, m, box, W, H, MW, MH });
  }
  // do the same drawing on both sides; flip: +1 on the left side, -1 on the right
  each(fn) {
    const { d0, d1, z0, z1 } = this.box;
    for (const side of [-1, 1]) {
      for (const [c, w, h] of [[this.g, this.W, this.H], [this.m, this.MW, this.MH]]) {
        c.save();
        c.beginPath();
        c.rect(0, side < 0 ? 0 : h / 2, w, h / 2);
        c.clip();
        c.translate(0, side < 0 ? h / 2 : h);
        c.scale(w / (d1 - d0), -h / 2 / (z1 - z0));
        c.translate(-d0, -z0);
      }
      fn(side);
      this.g.restore();
      this.m.restore();
    }
  }
  poly(pts, color, mask = null) {
    const c = mask ? this.m : this.g;
    c.fillStyle = mask || color;
    c.beginPath();
    pts.forEach(([d, z], i) => (i ? c.lineTo(d, z) : c.moveTo(d, z)));
    c.closePath();
    c.fill();
  }
  curve(pts, color) {
    // a smooth closed shape through quadratic curves: [d, z, cd, cz] = curve to, with a control point
    const c = this.g;
    c.fillStyle = color;
    c.beginPath();
    pts.forEach((p, i) => (!i ? c.moveTo(p[0], p[1]) : p.length > 2 ? c.quadraticCurveTo(p[2], p[3], p[0], p[1]) : c.lineTo(p[0], p[1])));
    c.closePath();
    c.fill();
  }
  rect(d, z, w, h, color, r = 0, mask = null) {
    const c = mask ? this.m : this.g;
    c.fillStyle = mask || color;
    c.beginPath();
    if (r) c.roundRect(d - w / 2, z - h / 2, w, h, r);
    else c.rect(d - w / 2, z - h / 2, w, h);
    c.fill();
  }
  frame(d, z, w, h, r, line = 0.05, color = 'rgba(40,46,54,0.55)') {
    this.g.strokeStyle = color;
    this.g.lineWidth = line;
    this.g.beginPath();
    this.g.roundRect(d - w / 2, z - h / 2, w, h, r);
    this.g.stroke();
  }
  line(pts, w, color) {
    this.g.strokeStyle = color;
    this.g.lineWidth = w;
    this.g.lineJoin = 'round';
    this.g.beginPath();
    pts.forEach((p, i) => (!i ? this.g.moveTo(p[0], p[1]) : p.length > 2 ? this.g.quadraticCurveTo(p[2], p[3], p[0], p[1]) : this.g.lineTo(p[0], p[1])));
    this.g.stroke();
  }
  text(str, d, z, h, color, side, { weight = 700, italic = false, align = 'left', space = 0, slope = 0 } = {}) {
    const g = this.g;
    g.save();
    g.translate(d, z);
    if (slope) g.rotate(slope);
    g.scale(side < 0 ? 1 : -1, -1); // (canvas letters are upside down in meters; mirrored on the right)
    g.scale(h / 100, h / 100);
    g.font = `${italic ? 'italic ' : ''}${weight} 138px ${FONT}`;
    if ('letterSpacing' in g) g.letterSpacing = `${space * 138}px`;
    g.fillStyle = color;
    g.textBaseline = 'middle';
    g.textAlign = align === 'center' ? 'center' : (align === 'left') === side < 0 ? 'left' : 'right';
    g.fillText(str, 0, 0);
    g.restore();
  }
  // a piece of glass: dark, smooth and mirroring
  glass(pts, color = '#10161c') {
    this.poly(pts, color);
    this.poly(pts, null, '#0f0');
  }
  windows(from, to, z, step, w, h, skip = []) {
    let k = 0;
    for (let d = from; d <= to; d += step, k++) {
      if (skip.some(([a, b]) => d > a && d < b)) continue;
      this.rect(d, z, w + 0.1, h + 0.1, 'rgba(150,158,166,0.55)', (w + 0.1) * 0.45);
      this.rect(d, z, w, h, '#151b22', w * 0.45);
      const lit = Math.sin(k * 12.9898 + from) * 43758.5453, on = lit - Math.floor(lit);
      this.rect(d, z, w, h, null, w * 0.45, `rgb(${on < 0.62 ? 150 + Math.round(on * 130) : 0},255,0)`);
    }
  }
  door(d, z, w, h, color) {
    this.frame(d, z, w, h, w * 0.18, 0.05, color);
    this.rect(d, z + h * 0.2, w * 0.18, h * 0.12, '#151b22', 0.03);
  }
}

// where things are on each plane (meters from the nose, heights from the middle of the body)
// win: [from, to, height, spacing, width, height], doors: [d, z, w, h], screen: the cockpit windows
const BODY = {
  b737: { fin: [27.5, 38.9, 1.6, 8.5], win: [[5.7, 30.6, 0.42, 0.508, 0.25, 0.36]], doors: [[4.9, 0.05, 0.86, 1.83], [31.6, 0.35, 0.76, 1.6], [16.4, 0.3, 0.55, 1], [17.6, 0.3, 0.55, 1]], title: [7.6, 1.17, 0.95], tail: 33.5,
    screen: [[[1.62, 0.52], [2.42, 1.27], [2.98, 1.36], [2.86, 0.62]], [[2.94, 0.62], [3.05, 1.36], [3.55, 1.3], [3.55, 0.66]]] },
  b787: { fin: [46, 61.3, 2.4, 12], win: [[8.4, 50.8, 0.62, 0.61, 0.3, 0.5]], doors: [[7.2, 0.15, 1.1, 1.95], [19.6, 0.15, 1.1, 1.95], [37.2, 0.15, 1.1, 1.95], [51.6, 0.6, 1.1, 1.9]], title: [10.4, 1.72, 1.35], tail: 55,
    screen: [[[2.35, 0.55], [3.7, 1.75], [4.55, 1.9], [4.3, 0.75]], [[4.42, 0.76], [4.66, 1.9], [5.5, 1.72], [5.35, 0.86]]] },
  b747: { fin: [50, 69.4, 3, 13.4], win: [[8, 56.5, 0.55, 0.52, 0.27, 0.38], [7.6, 19.4, 3.15, 0.55, 0.27, 0.36]], doors: [[8.6, 0.1, 1.07, 1.93], [18.2, 0.1, 1.07, 1.93], [31.2, 0.1, 1.07, 1.93], [42.6, 0.1, 1.07, 1.93], [55.2, 0.5, 1.07, 1.9], [13.2, 2.75, 0.9, 1.5]], title: [24.4, 1.95, 1.5], tail: 61.5,
    screen: [[[3.45, 3.02], [4.5, 3.82], [5.0, 3.86], [4.85, 3.08]], [[4.95, 3.08], [5.1, 3.86], [5.75, 3.8], [5.72, 3.12]], [[5.82, 3.13], [5.84, 3.78], [6.3, 3.66], [6.25, 3.2]]] },
  concorde: { fin: [44, 59.5, 1.2, 7.4], win: [[11.6, 45, 0.55, 0.48, 0.16, 0.22]], doors: [[10.6, 0.25, 0.75, 1.5], [27.6, 0.3, 0.75, 1.5], [46, 0.35, 0.7, 1.4]], title: [13.5, 1.05, 0.55], tail: 51.5,
    screen: [[[6.6, 0.62], [7.5, 1.16], [7.95, 1.22], [7.75, 0.62]], [[7.85, 0.62], [8.06, 1.22], [8.65, 1.18], [8.5, 0.66]]] },
  a380: { fin: [52, 72.4, 3.6, 17.4], win: [[9.4, 58.5, -0.25, 0.56, 0.28, 0.4], [9.4, 49.5, 2.42, 0.56, 0.27, 0.38]], doors: [[8.4, -0.7, 1.07, 1.93], [18.6, -0.7, 1.07, 1.93], [29.4, -0.7, 1.07, 1.93], [40.4, -0.7, 1.07, 1.93], [50.8, -0.5, 1.07, 1.93], [13.4, 2, 1.07, 1.9], [27, 2, 1.07, 1.9], [42.4, 2, 1.07, 1.9]], title: [15.4, 1.08, 1.75], tail: 62,
    screen: [[[2.35, 0.4], [3.2, 1.22], [3.75, 1.38], [3.62, 0.5]], [[3.74, 0.5], [3.88, 1.38], [4.5, 1.34], [4.5, 0.58]], [[4.62, 0.6], [4.62, 1.32], [5.1, 1.2], [5.02, 0.7]]] },
  beluga: { fin: [44.6, 61.8, 4, 14.1], win: [[6.2, 7.1, 0.35, 0.9, 0.26, 0.36]], doors: [[5.4, -0.15, 0.95, 1.85]], title: [17.5, 4.1, 2.3], tail: 52.5,
    screen: [[[1.85, 0.26], [2.65, 1.0], [3.1, 1.14], [3.02, 0.36]], [[3.13, 0.37], [3.22, 1.15], [3.72, 1.14], [3.78, 0.46]]] },
  an225: { fin: [71, 84.2, 1, 11.7], win: [[12.4, 21, 3.75, 1.7, 0.3, 0.36]], doors: [[10.2, 3.1, 0.85, 1.6], [24, 0.5, 0.9, 1.8]], title: [12.5, 1.7, 1.4], tail: 77,
    screen: [] }, // (its cockpit windows are part of the model)
  cl415: { fin: [14, 19.6, 1.4, 6.55], win: [[5.55, 7.3, 0.72, 0.85, 0.4, 0.42], [12.6, 13, 0.72, 0.85, 0.36, 0.36]], doors: [[11.6, 0.42, 0.9, 1.35]], title: [7.95, 0.7, 0.42], tail: 17.4,
    screen: [[[2.86, 0.62], [3.42, 1.5], [3.78, 1.6], [3.72, 0.62]], [[3.82, 0.62], [3.88, 1.61], [4.74, 1.56], [4.78, 0.66]]] },
  c130: { fin: [21.3, 29.3, 2.2, 9.1], win: [[6.5, 8.4, 0.62, 1.6, 0.34, 0.34], [17, 18.4, 0.62, 1.2, 0.34, 0.34]], doors: [[5.5, -0.62, 0.8, 1.5], [19.4, -0.1, 0.9, 1.7]], title: [7, 1.32, 0.62], tail: 25.9, screen: [] }, // (its cockpit windows are part of the model)
  c172: { fin: [6, 8.4, 0.3, 1.8], title: [4.75, 0.08, 0.3] },
  spitfire: { fin: [7.3, 9.1, 0.2, 1.6], title: [5.05, 0.05, 0.55] },
  p51: { fin: [7.5, 9.55, 0.2, 1.9], title: [5.7, 0.05, 0.5] },
  mig29: { fin: [10.6, 15.6, 0.22, 3.2], title: [13.7, 1.7, 0.5] },
  g650: { fin: [21.8, 29.8, 1.1, 6.2], win: [[6.6, 16.4, 0.5, 1.28, 0.7, 0.5]], doors: [[4.55, 0.05, 0.92, 1.75]], title: [8, 1.1, 0.4], tail: 26.4,
    screen: [[[1.72, 0.6], [2.12, 0.98], [2.5, 1.13], [2.42, 0.62]], [[2.52, 0.62], [2.6, 1.14], [3.2, 1.16], [3.22, 0.66]]] },
  buran: { fin: [25.4, 37, 2.7, 10.5], win: [[5.9, 6, -0.35, 1, 0.34, 0.34]], doors: [], title: [11.6, 1.35, 1.35], tail: 32,
    screen: [[[2.75, 0.62], [3.35, 1.42], [3.95, 1.86], [3.62, 0.86]], [[3.78, 0.92], [4.1, 1.9], [4.75, 2.05], [4.6, 1.12]]] },
  f16: { fin: [10.5, 15, 0.8, 3.2], title: [12.2, 2.2, 0.42] },
  dc3: { fin: [15.2, 19.7, 1.15, 4.1], win: [[5.55, 12, 0.4, 1.03, 0.5, 0.42]], doors: [[13.05, 0.1, 1.05, 1.55]], title: [5.4, 1.0, 0.44], tail: 17.8, screen: [] }, // (its cockpit windows are part of the model)
  ch47: { fin: [10.9, 15.7, 1.2, 3.6], win: [[4.3, 10.9, 0.3, 1.5, 0.46, 0.46]], doors: [[2.95, -0.12, 0.72, 1.55]], title: [4.4, 0.86, 0.36], tail: 13.6, screen: [] },
  h145: { fin: [9.7, 11.7, 0.1, 2.95], title: [5.0, 0.35, 0.42] },
  f35: { fin: [9.8, 14.4, 0.5, 2.8], title: [12.9, 1.75, 0.45] },
  a10: { fin: [13.2, 15.6, -0.25, 2.45], title: [14.35, 1.62, 0.5] },
  beaver: { fin: [7.1, 9.2, 0.6, 2.1], title: [5.0, 0.26, 0.26] },
  extra: { fin: [5.3, 6.9, 0.2, 1.55], title: [4.25, 0.03, 0.26] },
  ask21: { fin: [6.75, 8.35, 0.3, 1.5], title: [4.95, 0.08, 0.17] },
  stearman: { fin: [5.7, 7.55, 0.35, 1.6], title: [4.95, 0.0, 0.42] },
  f14: { fin: [12.9, 17.7, 0.45, 3.05], title: [15.75, 1.75, 0.5] },
  v22: { fin: [14.9, 17.2, 0.05, 3.2], win: [[4.6, 9.6, 0.42, 2.4, 0.4, 0.4]], doors: [[3.55, -0.1, 0.74, 1.55]], title: [4.15, -0.02, 0.27], tail: 16.1, screen: [] },
  f18: { fin: [11.5, 17.4, 0.45, 3.05], title: [14.75, 1.9, 0.5] },
  f22: { fin: [12, 17, 0.5, 3], title: [13.9, 1.6, 0.42] },
  b52: { fin: [35.4, 47.7, 1.8, 8.8], title: [43.9, 4.7, 1.55] }, // (its cockpit windows are part of the model)
  b2: { fin: [18, 21, 0, 1], title: [10, 0, 0.4] },
  sr71: { fin: [22, 28, 0.6, 3.5], title: [24.7, 2.5, 0.42] },
};

const mixHex = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();

const LOOKS = {
  // nothing but paint
  none() {},
  // Halden Air: a dark tail that sweeps up out of the belly, with a bright edge
  rise(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin, zt = p.box.z1, zb = p.box.z0;
    p.curve([[f0 - L * 0.2, zb], [f0 + L * 0.06, fz + 0.4, f0 - L * 0.05, zb + (fz - zb) * 0.3], [f1 - 1, zt], [L * 1.1, zt], [L * 1.1, zb]], c.b);
    p.curve([[f0 - L * 0.165, zb], [f0 + L * 0.085, fz + 0.4, f0 - L * 0.02, zb + (fz - zb) * 0.3], [f1 - 0.1, zt], [L * 1.1, zt], [L * 1.1, zb]], c.a);
    // the tail mark: a rising sun over two waves
    const q = B.tail + (f1 - f0) * 0.12, m = fz + (ft - fz) * 0.42, r = (ft - fz) * 0.13;
    p.g.fillStyle = c.b;
    p.g.beginPath();
    p.g.arc(q, m, r, 0, Math.PI);
    p.g.fill();
    for (const k of [0.35, 0.8]) p.rect(q, m - r * k - r * 0.08, r * (2.1 - k), r * 0.22, '#f1f4f6', r * 0.1);
  },
  // Aurora: a wave along the belly and bands of light on the tail
  wave(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin, zb = p.box.z0;
    const low = -(-zb) * 0.42;
    p.curve([[0, zb], [0, low - 0.3], [L * 0.45, low + 0.1, L * 0.2, low - 0.9], [L, fz * 0.9, L * 0.75, low + 0.8], [L * 1.1, fz], [L * 1.1, zb]], c.a);
    p.line([[0, low - 0.18], [L * 0.45, low + 0.2, L * 0.2, low - 0.78], [L, fz * 0.9 + 0.1, L * 0.75, low + 0.9]], (ft - fz) * 0.03, c.b);
    p.poly([[f0 - L * 0.02, fz - 0.4], [f1 + 2, fz - 0.4], [f1 + 2, ft + 1], [f0 - L * 0.02, ft + 1]], c.a);
    for (let k = 0; k < 5; k++) p.curve([[f0, fz + (ft - fz) * (0.1 + k * 0.13)], [f1 + 1, fz + (ft - fz) * (0.32 + k * 0.16), f0 + (f1 - f0) * 0.5, fz + (ft - fz) * (-0.02 + k * 0.13)], [f1 + 1, fz + (ft - fz) * (0.38 + k * 0.17)], [f0, fz + (ft - fz) * (0.13 + k * 0.13), f0 + (f1 - f0) * 0.5, fz + (ft - fz) * (0.04 + k * 0.13)]], mixHex(c.b, '#d5f7c8', k / 5));
  },
  // 1970s: three stripes through the windows and a bare metal belly
  cheat(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin, zb = p.box.z0, w = B.win[0][2], h = B.win[0][5];
    p.poly([[0, zb], [L * 1.1, zb], [L * 1.1, w - h * 1.7], [0, w - h * 1.7]], '#aeb4b9');
    p.line([[0, w - h * 0.4], [L * 0.05, w], [L * 0.72, w], [L, fz * 0.75, L * 0.86, w]], h * 1.9, c.a);
    p.line([[0, w - h * 1.6], [L * 0.05, w - h * 1.3], [L * 0.72, w - h * 1.3], [L, fz * 0.75 - h * 1.3, L * 0.86, w - h * 1.3]], h * 0.4, c.b);
    p.poly([[f0 - 2, fz + 0.1], [f1 + 2, fz + 0.1], [f1 + 2, ft + 1], [f0 - 2, ft + 1]], c.a);
    for (const k of [0.36, 0.5]) p.poly([[f0 - 2, fz + (ft - fz) * k], [f1 + 2, fz + (ft - fz) * k], [f1 + 2, fz + (ft - fz) * (k + 0.075)], [f0 - 2, fz + (ft - fz) * (k + 0.075)]], k < 0.4 ? c.b : '#eef0f0');
  },
  // Nightline: one thin gold line
  line(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin, w = B.win ? B.win[0][2] - B.win[0][5] * 1.6 : 0;
    p.line([[L * 0.02, w - 0.35], [L * 0.62, w], [f1 + 1, ft * 1.05, f0 + (f1 - f0) * 0.2, w + 0.2]], L * 0.0035, c.a);
    p.line([[L * 0.04, w - 0.35 - L * 0.008], [L * 0.66, w - L * 0.008], [f1 + 1.5, ft * 0.9, f0 + (f1 - f0) * 0.4, w]], L * 0.0016, c.b);
    p.text('N', B.tail + (f1 - f0) * 0.1, fz + (ft - fz) * 0.5, (ft - fz) * 0.34, c.a, s, { align: 'center', italic: true });
  },
  // Mriya: a yellow band low around the nose and all the way along, blue under it, grey belly
  mriya(p, s, c, L, B) {
    const band = (a, b, k) => p.poly([[-1, a], [54, a], [70, a + 1.15], [90, a + 1.3], [90, b + 1.3], [70, b + 1.15], [54, b], [-1, b]], k), ink = '#1c2b44';
    band(-3.7, -14, '#bcc3c8');
    band(-1.05, -2.6, c.b);
    band(-2.6, -3.75, c.a);
    // the nose is a big door: its seam, and the panels that run together at the tip
    p.line([[5.5, 3.6], [8.3, -0.6, 7.6, 1.6], [8.8, -5]], 0.05, 'rgba(50,58,68,0.45)');
    p.line([[2.3, 2], [2.5, -5]], 0.05, 'rgba(50,58,68,0.45)');
    for (const z of [1.0, 0, -0.95, -1.9]) p.line([[0.12, -1.9 + (z + 1.9) * 0.2], [2.35, z, 0.6, -1.9 + (z + 1.9) * 0.66]], 0.03, 'rgba(50,58,68,0.26)');
    p.text('ANTONOV 225', 9.4, -0.15, 0.95, ink, s, { space: 0.02 });
    p.text('МРІЯ', 12.6, 1.75, 1.15, ink, s, { space: 0.05 });
    p.rect(11.2, 2.02, 1.5, 0.48, c.a);
    p.rect(11.2, 1.54, 1.5, 0.48, c.b);
    p.text('UR-82060', 60.5, 2.8, 0.85, ink, s, { weight: 600 });
    // white fins with a small flag
    p.rect(79.2, 8.3, 2.7, 0.85, c.a);
    p.rect(79.2, 7.45, 2.7, 0.85, c.b);
  },
  // the water bomber: a band along the hull that sweeps up over the tail
  scoop(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin;
    p.curve([[-0.3, -0.62], [9.5, -0.62], [f0 + 0.6, 1.2, 12.6, -0.5], [f1 - 1.2, ft + 0.4], [L + 1, ft + 0.4], [L + 1, 3.1], [16.8, 1.1, 18, 2.2], [9.8, -1.02, 13.6, -0.86], [-0.3, -1.02]], c.a);
    p.line([[-0.3, -0.5], [9.4, -0.5], [f0 + 0.3, 1.2, 12.4, -0.38], [f1 - 1.7, ft + 0.4]], 0.07, c.b);
    // the dark patch in front of the cockpit, against glare
    p.poly([[0.6, 0.62], [2.8, 0.62], [3.5, 1.8], [2.6, 1.8], [0.6, 1.2]], '#1b1f24');
    p.text('47', 18.3, 5.5, 0.8, c.main === '#eceeee' ? '#eceeee' : c.main, s, { align: 'center' });
  },
  // the B-52: letters on the big fin, a dark patch in front of the windows against glare, maybe a white belly
  strato(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin;
    if (c.white) p.poly([[-1, -4], [50, -4], [50, 0.5], [47, 0.35], [42.5, -0.35], [37, -0.62], [4, -0.62], [1.4, -0.85], [-1, -0.9]], '#e6e8e5');
    if (c.fin) {
      p.poly([[f0 - 3, fz + 0.2], [f1 + 3, fz + 0.2], [f1 + 3, ft + 1], [f0 - 3, ft + 1]], c.a);
      p.curve([[-1, -0.9], [3, -0.62, 1, -0.9], [38, -0.62], [50, 0.6, 45, -0.5], [50, 0.95], [38, -0.2, 45, -0.1], [3, -0.2], [-1, -0.55, 1, -0.5]], c.a);
      p.line([[-1, -1.02], [3, -0.76, 1, -1.02], [38, -0.76], [50, 0.46, 45, -0.64]], 0.1, c.b);
    }
    p.poly([[0.35, 0.02], [1.35, 0.5], [2.15, 0.94], [2.3, 2.2], [0, 2.2]], '#15181b');
    const ink = c.fin ? '#f1f3f3' : c.a;
    p.poly([[f0 - 2, ft - 1.35], [f1 + 2, ft - 1.35], [f1 + 2, ft - 0.75], [f0 - 2, ft - 0.75]], c.fin ? '#f1f3f3' : c.b);
    p.text(c.title, B.title[0], B.title[1], B.title[2], ink, s, { align: 'center' });
    p.text('HV 60-052', B.title[0] - 0.2, B.title[1] - 1.15, 0.5, ink, s, { align: 'center', weight: 600 });
    p.text(c.fin ? 'STRATOFORTRESS' : 'HALDEN', 6.4, 0.42, 0.62, c.fin ? c.b : c.a, s, { space: 0.04 });
  },
  // the Hercules: a dark nose, a stripe across the top of the fin and its number
  herc(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin;
    if (c.band) {
      p.curve([[-1, -1.05], [18, -1.05], [30, 1.35, 24, -0.9], [30, 1.85], [18, -0.5, 24, -0.35], [-1, -0.5]], c.a);
      p.line([[-1, -0.38], [18, -0.38], [30, 1.97, 24, -0.23]], 0.1, c.b);
    }
    if (c.tail || c.band) p.poly([[f0 - 6, fz + 0.15], [f1 + 2, fz + 0.15], [f1 + 2, ft + 1], [f0 - 6, ft + 1]], c.a);
    p.curve([[-0.6, 0.5], [1.05, 0.5], [1.2, -0.7, 1.4, -0.1], [0.8, -2.4], [-0.6, -2.4]], '#24292e');
    const light = c.tail || c.band;
    p.poly([[f0 - 2, ft - 1.25], [f1 + 2, ft - 1.25], [f1 + 2, ft - 0.75], [f0 - 2, ft - 0.75]], light ? '#eef0f0' : c.b);
    p.text('130', B.tail + 0.7, fz + (ft - fz) * 0.5, 1.05, light ? '#eef0f0' : c.a, s, { align: 'center' });
    p.text('HV-130', 21.2, 0.5, 0.36, light ? '#2b3238' : c.a, s, { weight: 600 });
  },
  club(p, s, c, L, B) {
    p.curve([[0.3, -0.2], [2.4, -0.33, 1.2, -0.34], [8.2, 0.16, 5.4, -0.3], [8.2, 0.3], [2.4, -0.12, 5.4, -0.06], [0.3, -0.02, 1.2, -0.1]], c.a);
    p.curve([[0.3, -0.26], [2.4, -0.42, 1.2, -0.42], [7.9, 0.05, 5.4, -0.4], [7.9, 0.1], [2.4, -0.37, 5.4, -0.34], [0.3, -0.21, 1.2, -0.37]], c.b);
    p.poly([[4.8, 0.36], [9, 0.36], [9, 2], [4.8, 2]], c.a);
    p.poly([[6, 1.0], [9, 1.16], [9, 1.3], [6, 1.14]], '#eef0f2');
    // windscreen, doors, back windows
    p.glass([[1.82, 0.36], [2.3, 0.72], [2.34, 0.2], [1.86, 0.26]]);
    p.glass([[2.42, 0.72], [3.22, 0.72], [3.22, 0.17], [2.42, 0.19]]);
    p.glass([[3.32, 0.72], [3.86, 0.66], [4.18, 0.4], [4.02, 0.19], [3.32, 0.18]]);
    p.glass([[4.12, 0.62], [4.42, 0.5], [4.36, 0.44], [4.2, 0.44]]);
    p.frame(2.86, 0.08, 0.96, 1.2, 0.1, 0.014, 'rgba(30,36,44,0.6)');
    p.rect(0.72, -0.1, 0.36, 0.13, '#22272c', 0.05);
    p.text(c.title, B.title[0], B.title[1], B.title[2], c.a, s, { weight: 600 });
  },
  jet(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin;
    p.text(c.title, B.title[0], B.title[1], B.title[2], c.a, s, { align: 'center' });
    p.text('HV 041', B.title[0] + 0.35, B.title[1] - 0.42, 0.17, c.a, s, { align: 'center', weight: 600 });
    p.poly([[f0, ft - 0.42], [f1 + 1, ft - 0.42], [f1 + 1, ft - 0.2], [f0, ft - 0.2]], c.b);
    p.jetBits(s, c, L);
  },
  // a whale: a blue or white belly, an eye and a smile
  whale(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin, zb = p.box.z0 - 1;
    p.curve([[-1, zb], [-1, -1.05], [9, -1.55, 4, -0.9], [28, -0.5, 18, -2.2], [46, 0.2, 38, 0.7], [62, 2.9, 54, -0.4], [63, 2.9], [63, zb]], c.a);
    if (!c.orca) p.line([[-1, -0.9], [9, -1.38, 4, -0.75], [28, -0.3, 18, -2.02], [46, 0.42, 38, 0.92], [62, 3.1, 54, -0.18]], 0.16, c.b);
    // the tail fin with a wave
    if (!c.orca) p.curve([[f0 + 3.8, fz + 3.5], [f1 + 1, fz + 4.6, f0 + 9, fz + 6.4], [f1 + 1, ft + 1], [f0 + 3.8, ft + 1]], c.a), p.curve([[f0 + 4, ft - 3.2], [f1 + 1, ft - 2.6, f0 + 11, ft - 1.2], [f1 + 1, ft - 3.6], [f0 + 4, ft - 4.1, f0 + 11, ft - 2.4]], '#9fd4ee');
    // the smile
    p.line([[0.75, -1.02], [3.4, -1.28, 1.9, -1.5], [6.6, -0.35, 5.4, -1.12]], 0.13, c.orca ? '#17191d' : c.b);
    p.line([[6.35, -0.62], [6.9, -0.18, 6.8, -0.5]], 0.1, c.orca ? '#17191d' : c.b);
    const g = p.g, dot = (d, z, rx, rz, k, a = 0) => ((g.fillStyle = k), g.beginPath(), g.ellipse(d, z, rx, rz, a, 0, 7), g.fill());
    if (c.orca) dot(9.6, 1.5, 1.75, 0.8, '#eef1f2', 0.35);
    dot(7.9, 1.0, 0.56, 0.62, c.orca ? '#eef1f2' : c.b);
    dot(7.83, 1.0, 0.44, 0.5, '#fbfcfc');
    dot(7.74, 0.98, 0.29, 0.36, '#10161c');
    dot(7.64, 1.14, 0.1, 0.12, '#ffffff');
  },
  // the Warthog: letters on the fins, and maybe a mouth full of teeth around the cannon
  hog(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin, g = p.g;
    p.text(c.title, B.title[0], B.title[1], B.title[2], c.a, s, { align: 'center' });
    p.text('HV 078', B.title[0] + 0.05, B.title[1] - 0.46, 0.18, c.a, s, { align: 'center', weight: 600 });
    p.poly([[f0, ft - 0.3], [f1 + 1, ft - 0.3], [f1 + 1, ft - 0.12], [f0, ft - 0.12]], c.b);
    if (c.teeth) {
      const top = (d) => -0.3 + 0.19 * Math.sin(d * 1.35) - d * 0.02, low = (d) => -0.62 - 0.12 * Math.sin(d * 1.3), d1 = 2.35;
      p.curve([[0.05, top(0) + 0.05], [1.2, top(1.2) + 0.03, 0.6, top(0.6) + 0.09], [d1 + 0.16, -0.2, 1.9, top(1.9) + 0.06], [1.2, low(1.2) - 0.05, 2.2, low(1.9) - 0.06], [0.05, -0.62, 0.5, low(0.5) - 0.05]], '#14171a');
      p.curve([[0.1, top(0)], [1.2, top(1.2) - 0.02, 0.6, top(0.6) + 0.04], [d1, -0.22, 1.9, top(1.9)], [1.2, low(1.2), 2.1, low(1.9)], [0.1, -0.6, 0.5, low(0.5)]], c.b);
      for (let i = 0; i < 9; i++) {
        const d = 0.22 + i * 0.22, w = 0.1, h = 0.17 - i * 0.008;
        p.poly([[d - w, top(d - w) + 0.02], [d + w, top(d + w) + 0.02], [d + 0.03, top(d) - h]], '#f3f3ec');
        if (i < 8) p.poly([[d - w * 0.8, low(d - w) - 0.01], [d + w * 0.8, low(d + w) - 0.01], [d + 0.03, low(d) + h * 0.8]], '#f3f3ec');
      }
      g.fillStyle = '#f3f3ec';
      g.beginPath();
      g.ellipse(1.5, 0.16, 0.2, 0.11, 0.25, 0, 7);
      g.fill();
      g.fillStyle = '#14171a';
      g.beginPath();
      g.arc(1.46, 0.15, 0.065, 0, 7);
      g.fill();
    }
    p.jetBits(s, c, L);
  },
  // the helicopter: a wave along the body, and a big word on the tail boom
  heli(p, s, c, L, B) {
    p.curve([[-0.2, -0.95], [-0.2, -0.32], [2.4, -0.42, 1.2, -0.2], [6.2, 0.34, 4.6, -0.6], [12, 0.6, 9, 0.6], [12, -2], [-0.2, -2]], c.a);
    p.line([[-0.2, -0.28], [2.4, -0.37, 1.2, -0.15], [6.2, 0.4, 4.6, -0.54], [12, 0.66, 9, 0.66]], 0.07, c.b);
    p.poly([[9.3, -0.2], [12, -0.2], [12, 3.2], [9.3, 3.2]], c.a);
    p.text(c.title, 5.05, 0.84, 0.36, c.a, s, { weight: 700, space: 0.03 });
    p.text('HV-SAR', 7.0, 0.72, 0.2, s ? c.b === '#f3f3ee' ? '#1b1d20' : c.b : c.b, s, { weight: 600 });
    for (const [w, h] of [[0.62, 0.2], [0.2, 0.62]]) p.rect(11.0, 2.35, w, h, c.b);
  },
  // the DC-3: a stripe through the windows and a rudder in two colours; or an old transport with bands around it
  dakota(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin;
    if (c.war) {
      for (let k = 0; k < 5; k++) p.poly([[13.75 + k * 0.42, -3], [14.17 + k * 0.42, -3], [14.17 + k * 0.42, 1.55], [13.75 + k * 0.42, 1.55]], k % 2 ? c.b : c.a);
      p.text('HV-1936', 16.6, 2.5, 0.42, c.a, s, { weight: 600 });
      return;
    }
    if (c.top) p.curve([[-1, 0.86], [2.2, 0.72, 0.6, 0.9], [15, 0.75], [20, 1.35, 17.6, 0.9], [20, 6], [-1, 6]], c.main), p.curve([[-1, -3], [-1, -0.05], [3, 0.05, 1, 0], [15, 0.05], [20, 0.9, 17.6, 0.2], [20, -3]], '#c9ced1');
    p.line([[-0.5, 0.2], [3.4, 0.4, 1.4, 0.42], [14.5, 0.4], [20, 1.2, 17.4, 0.5]], 0.62, c.a);
    p.line([[-0.5, -0.18], [3.4, 0.0, 1.4, 0.02], [14.5, 0.0], [20, 0.82, 17.4, 0.1]], 0.09, c.b);
    p.poly([[f0 - 3, fz + 1.05], [f1 + 1, fz + 1.05], [f1 + 1, fz + 1.75], [f0 - 3, fz + 1.75]], c.a);
    p.poly([[f0 - 3, fz + 0.86], [f1 + 1, fz + 0.86], [f1 + 1, fz + 0.96], [f0 - 3, fz + 0.96]], c.b);
    p.text('DC-3', B.tail + 0.15, fz + 1.4, 0.5, c.a === '#f2f3ef' ? c.b : '#f2f3ef', s, { align: 'center', italic: true });
    p.text('HV-1936', 14.2, 0.98, 0.3, c.metal ? '#22262b' : c.a, s, { weight: 600 });
  },
  // the Chinook: one colour, or a broad band that climbs up the back tower
  tandem(p, s, c, L, B) {
    if (c.band) {
      p.curve([[-1, -0.35], [3, -0.42, 1, -0.3], [9.4, -0.42], [13, 2.2, 11.4, -0.3], [14.2, 5], [17, 5], [17, 1.6], [14.4, 0.6, 15.5, 1], [10.4, -0.86, 12, -0.8], [-1, -0.86]], c.a);
      p.line([[-1, -0.98], [10.5, -0.98], [14.5, 0.46, 12.2, -0.92], [17, 1.4, 15.6, 0.9]], 0.09, c.b);
    }
    p.text('47', 13.75, 2.55, 0.8, c.band ? c.main : c.b, s, { align: 'center' });
    p.line([[1.05, -1.4], [1.05, 1.4]], 0.02, 'rgba(20,24,28,0.4)');
    for (const d of [3.7, 6.4, 9.1, 11.8]) p.line([[d, -1.4], [d, 1.4]], 0.018, 'rgba(20,24,28,0.3)');
  },
  // the Osprey: a band that climbs to the tail, a number on the fins
  osprey(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin;
    if (c.band) {
      p.curve([[-1, -0.42], [2.4, -0.4, 1, -0.34], [10.6, -0.4], [15.4, 0.75, 13.2, -0.2], [18, 1.5], [18, 0.8], [13.6, 0.1, 15.4, 0.4], [10.4, -0.72, 12, -0.7], [-1, -0.74]], c.a);
      p.line([[-1, -0.84], [10.6, -0.82], [14, -0.02, 12.4, -0.76], [18, 0.68, 15.8, 0.32]], 0.07, c.b);
      p.poly([[f0 - 0.4, 2.0], [f1 + 1, 2.0], [f1 + 1, 4], [f0 - 0.4, 4]], c.a);
    } else p.poly([[f0, ft - 0.36], [f1 + 1, ft - 0.36], [f1 + 1, ft - 0.16], [f0, ft - 0.16]], c.b);
    p.text('22', B.tail + 0.02, 1.62, 0.5, c.ink, s, { align: 'center' });
    p.text('HV-22', 11.6, 0.62, 0.26, c.ink, s, { weight: 600 });
    p.line([[1.45, -1.3], [1.45, 1.3]], 0.018, 'rgba(20,24,28,0.4)');
    for (const d of [3.0, 6.2, 8.6, 10.7]) p.line([[d, -1.3], [d, 1.3]], 0.016, 'rgba(20,24,28,0.3)');
  },
  // the stunt plane: fast curves from nose to tail
  aero(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin;
    p.curve([[0.4, -0.02], [2.6, -0.1, 1.4, -0.16], [7, 0.62, 5.2, 0.02], [7, ft + 0.3], [f0 + 0.55, ft + 0.3], [5.2, 0.34, 5.7, 0.55], [2.6, 0.06, 4.0, 0.1], [0.4, 0.14, 1.4, 0.02]], c.a);
    p.curve([[0.4, -0.08], [2.6, -0.18, 1.4, -0.24], [7, 0.36, 5.2, -0.1], [7, 0.5], [2.6, -0.12, 5.2, -0.02], [0.4, -0.04, 1.4, -0.18]], c.b);
    p.text(c.title, B.title[0], -0.24, 0.2, c.a, s, { weight: 700, italic: true });
    p.text('330', 6.15, 0.98, 0.34, c.main, s, { align: 'center', italic: true });
  },
  // the glider: white, because white stays cool in the sun, with one bright line and a big letter on the fin
  sail(p, s, c, L, B) {
    p.curve([[-0.1, -0.3], [2.6, -0.3, 1.2, -0.32], [6.6, 0.15, 4.6, -0.22], [8.6, 0.23], [8.6, 0.31], [6.6, 0.24, 7.4, 0.3], [2.6, -0.16, 4.6, -0.04], [-0.1, -0.2, 1.2, -0.2]], c.a);
    p.curve([[-0.1, -0.36], [2.6, -0.36, 1.2, -0.38], [6.6, 0.11, 4.6, -0.28], [6.6, 0.14], [2.6, -0.32, 4.6, -0.24], [-0.1, -0.32, 1.2, -0.34]], c.b);
    p.poly([[6.9, 1.24], [8.6, 1.24], [8.6, 1.6], [6.9, 1.6]], c.a);
    p.text(c.num, 7.82, 0.79, 0.52, c.a, s, { align: 'center', weight: 700 });
    p.text(c.title, 4.7, 0.1, 0.17, c.b, s, { weight: 600 });
    p.line([[0.62, -0.02], [2.9, 0.08]], 0.012, 'rgba(40,46,52,0.35)');
  },
  // the biplane: a striped rudder and a big number, or the colours of a flying circus
  trainer(p, s, c, L, B) {
    if (c.circus) {
      // rays from the nose, and stars
      for (let i = 0; i < 5; i++) p.poly([[0.7, 0.0], [5.2, -0.62 + i * 0.27], [5.2, -0.5 + i * 0.27]], c.a);
      p.poly([[6.1, 0.3], [8, 0.3], [8, 0.72], [6.1, 0.72]], c.a);
      p.poly([[6.1, 1.12], [8, 1.12], [8, 1.36], [6.1, 1.36]], c.a);
      p.rect(3.55, -0.33, 1.72, 0.6, c.main, 0.06);
      p.text(c.title, 4.4, -0.03, 0.46, c.a, s, { align: 'center', weight: 800, italic: true });
      return;
    }
    p.poly([[6.62, 0.1], [6.98, 0.1], [6.98, 1.7], [6.62, 1.7]], c.main);
    for (let i = 0; i < 8; i++) p.poly([[6.86, 0.24 + i * 0.17], [8, 0.24 + i * 0.17], [8, 0.41 + i * 0.17], [6.86, 0.41 + i * 0.17]], i % 2 ? '#eef0ea' : c.b);
    p.poly([[5.32, -1], [5.56, -1], [5.56, 1], [5.32, 1]], c.a);
    p.text(c.title, 4.62, 0.0, 0.5, c.a, s, { align: 'center', weight: 700 });
    p.text('HALDEN FLYING SCHOOL', 3.05, 0.14, 0.1, c.a, s, { align: 'center', weight: 600 });
  },
  // the bush plane: a band that runs back from the round nose, two stripes on the tail, and the cabin windows
  bush(p, s, c, L, B) {
    p.curve([[0.3, -0.2], [2.4, -0.3, 1.3, -0.24], [9.3, 0.36, 5.6, -0.42], [9.3, 0.5], [2.4, 0.08, 5.6, 0.02], [0.3, 0.16, 1.3, 0.12]], c.a);
    p.curve([[0.3, -0.3], [2.4, -0.42, 1.3, -0.36], [9.3, 0.26, 5.6, -0.54], [9.3, 0.31], [2.4, -0.36, 5.6, -0.48], [0.3, -0.25, 1.3, -0.31]], c.b);
    p.poly([[6.6, 1.24], [9.6, 1.24], [9.6, 1.5], [6.6, 1.5]], c.a);
    p.poly([[6.6, 1.56], [9.6, 1.56], [9.6, 1.64], [6.6, 1.64]], c.b);
    p.glass([[2.02, 0.6], [2.5, 0.985], [2.56, 0.93], [2.45, 0.3], [2.14, 0.33]]);
    p.glass([[2.62, 0.89], [3.3, 0.89], [3.3, 0.24], [2.53, 0.26]]);
    p.glass([[3.42, 0.89], [4.22, 0.87], [4.28, 0.26], [3.42, 0.24]]);
    p.glass([[4.5, 0.72], [4.74, 0.68], [4.76, 0.38], [4.5, 0.38]]);
    p.frame(2.98, 0.2, 0.8, 1.5, 0.08, 0.014, 'rgba(24,28,34,0.55)');
    p.frame(3.86, 0.2, 0.86, 1.5, 0.08, 0.014, 'rgba(24,28,34,0.55)');
    p.text(c.title, B.title[0], B.title[1] + 0.12, B.title[2], c.title.length > 7 ? c.b : c.a, s, { weight: 700 });
  },
  // from the aircraft carrier: a big number on the nose, stripes at the top of the fins
  navy(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin, ink = c.fins ? '#eef0f0' : c.a;
    if (c.fins) {
      p.poly([[f0 - 0.4, fz + 0.12], [f1 + 1, fz + 0.12], [f1 + 1, ft + 1], [f0 - 0.4, ft + 1]], c.a);
      p.poly([[f0, 0.75], [f1 - 2.3, 1.75], [f1 + 1, 0.95], [f1 + 1, 1.25], [f1 - 2.3, 2.1], [f0, 1.05]], c.b);
      p.line([[1.8, 0.02], [4.6, 0.2], [8.6, 0.3]], 0.07, c.a);
    } else p.poly([[f0, ft - 0.42], [f1 + 1, ft - 0.42], [f1 + 1, ft - 0.16], [f0, ft - 0.16]], c.b);
    p.text(c.title, B.title[0] + (c.fins ? 0.5 : 0), c.fins ? 2.45 : B.title[1], c.fins ? 0.42 : B.title[2], ink, s, { align: 'center' });
    p.text(c.num, 2.45, -0.12, 0.36, c.a, s, { align: 'center' });
    p.text('HVS VALIANT', 14.3, 0.28, 0.2, c.a, s, { align: 'center', weight: 600 });
    p.jetBits(s, c, L);
  },
  // the display team: one bright line from nose to tail and bright fin tips
  show(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin;
    p.curve([[0.3, -0.22], [6.5, 0.2, 3, 0.02], [18.5, 0.12, 12, 0.3], [18.5, -0.06], [6.5, 0.02, 12, 0.1], [0.3, -0.3, 3, -0.2]], c.a);
    p.poly([[f0, ft - 0.55], [f1 + 1, ft - 0.55], [f1 + 1, ft + 1], [f0, ft + 1]], c.a);
    p.text(c.num, B.title[0], 1.45, 1.0, c.a, s, { align: 'center' });
    p.text('HALDEN NAVY', 5.3, -0.32, 0.26, c.a, s, { align: 'center', weight: 600 });
    p.jetBits(s, c, L);
  },
  demo(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin;
    p.curve([[f0 - 6, -1], [f1 + 1, ft + 0.6, f0 + 1, 0.4], [f1 + 2, ft + 0.6], [f0 - 3, -1, f0 + 2, 0.2]], c.a);
    p.curve([[f0 - 2.6, -1], [f1 + 2, ft - 0.5, f0 + 2.3, 0.1], [f1 + 2, ft - 1.1], [f0 - 1.6, -1, f0 + 2.6, 0]], c.b);
    p.curve([[0, 0.08], [L * 0.4, 0.22, L * 0.2, 0.26], [L * 0.62, -0.1, L * 0.55, 0.2], [L * 0.4, 0.05, L * 0.52, 0.06], [0, -0.05, L * 0.2, 0.08]], c.a);
    p.jetBits(s, c, L);
  },
  sr(p, s, c, L, B) {
    p.text(c.title, B.title[0], B.title[1], 0.42, '#b9382f', s, { align: 'center' });
    p.text('HV', 13.4, 0.42, 0.4, '#c9cdd0', s, { weight: 500 });
    p.line([[9, 0.3], [21, 0.2]], 0.03, '#8d2620');
  },
  warbird(p, s, c, L, B) {
    const [a, b] = c.title.split(' ');
    p.text(a, 5.0, 0.06, 0.55, c.a, s, { align: 'center' });
    p.text(b, 6.9, 0.12, 0.45, c.a, s, { align: 'center' });
    p.rect(7.5, 0.1, 0.4, 1, '#c9d2c4'); // the band around the tail
    p.poly([[7.35, 0.72], [7.9, 0.72], [7.9, 1.15], [7.35, 1.15]], c.b);
    // a simple round mark: blue ring, white, red
    for (const [r, k] of [[0.36, '#1f3358'], [0.25, '#d9ddd2'], [0.12, c.b]]) (p.g.fillStyle = k), p.g.beginPath(), p.g.arc(5.98, 0.09, r, 0, 7), p.g.fill();
    p.line([[3.02, 0.5], [3.02, 0.05], [3.6, 0.02], [3.6, 0.5]], 0.012, 'rgba(20,24,20,0.6)');
  },
  // the Mustang: a coloured nose (or a chequered one), big letters, a dark patch in front of the pilot
  stang(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin, [a, b] = c.title.split(' ');
    const seam = 'rgba(20,24,26,0.5)';
    if (c.race) {
      p.curve([[0.4, 0.16], [4.2, 0.3, 2.2, 0.42], [9.8, 0.42, 7, 0.16], [9.8, 0.2], [4.2, -0.12, 7, -0.1], [0.4, -0.1, 2.2, -0.2]], c.a);
      p.line([[0.4, -0.2], [4.2, -0.24, 2.2, -0.32], [9.8, 0.1, 7, -0.24]], 0.05, c.b);
      p.g.fillStyle = c.a;
      p.g.beginPath();
      p.g.arc(5.7, 0.02, 0.42, 0, 7);
      p.g.fill();
      p.text(a, 5.7, 0.02, 0.52, '#17191c', s, { align: 'center' });
      p.poly([[f0 - 0.6, ft - 0.5], [f1 + 1, ft - 0.5], [f1 + 1, ft + 1], [f0 - 0.6, ft + 1]], c.a);
      p.text(a, 8.75, 0.95, 0.42, c.a, s, { align: 'center' });
    } else {
      // the nose
      p.poly([[0.3, -1], [1.25, -1], [1.25, 1], [0.3, 1]], c.check ? c.a : c.b);
      if (c.check) for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) if ((i + j) % 2) p.rect(0.4 + i * 0.19, -0.57 + j * 0.19, 0.19, 0.19, c.b);
      p.poly([[7.45, fz + 0.12], [f1 + 1, fz + 0.12], [f1 + 1, ft + 1], [7.45, ft + 1]], c.check ? c.a : c.b);
      if (c.check) for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) if ((i + j) % 2) p.rect(7.6 + i * 0.24, fz + 0.24 + j * 0.24, 0.24, 0.24, c.b);
      p.text(a, 5.35, 0.03, 0.5, c.check ? '#17191c' : c.a, s, { align: 'center' });
      p.text(b, 7.02, 0.1, 0.42, c.check ? '#17191c' : c.a, s, { align: 'center' });
      const ring = c.check ? ['#1f3358', '#e9e7dc', '#1f3358'] : ['#d9ddd2', '#1f3358', '#d9ddd2'];
      ring.forEach((k, i) => ((p.g.fillStyle = k), p.g.beginPath(), p.g.arc(6.25, 0.06, [0.33, 0.27, 0.12][i], 0, 7), p.g.fill()));
    }
    p.poly([[0.9, 0.3], [3.3, 0.36], [3.3, 1], [0.9, 1]], '#3b3f2f'); // (against glare)
    for (const d of [1.5, 2.45, 3.05]) p.line([[d, -0.6], [d, 0.6]], 0.012, seam);
    p.line([[1.25, -0.12], [3.05, -0.16]], 0.012, seam);
  },
  // the MiG-29: a grey nose cone, a big number with an edge around it, light tips on the fins
  mig(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin, num = (d, z, h) => {
      for (let k = 0; k < 8; k++) p.text(c.title, d + Math.cos(k * 0.785) * h * 0.06, z + Math.sin(k * 0.785) * h * 0.06, h, c.b, s, { align: 'center' });
      p.text(c.title, d, z, h, c.a, s, { align: 'center' });
    };
    if (c.wave) {
      p.curve([[-0.2, -0.1], [6, 0.05, 3, 0.25], [13, 0.2, 10, 0.3], [18, 1.2, 16, 0.1], [18, -2], [-0.2, -2]], c.a);
      p.curve([[-0.2, 0], [6, 0.17, 3, 0.36], [13, 0.34, 10, 0.44], [18, 1.5, 16, 0.26], [18, 1.2], [13, 0.2, 16, 0.1], [6, 0.05, 10, 0.3], [-0.2, -0.1, 3, 0.25]], c.b);
      p.curve([[f0, fz], [f1 + 1, ft + 0.4, f0 + 2.6, 1.0], [f1 + 1, fz], [f0, fz]], c.a);
      p.curve([[f0 + 0.6, fz], [f1 + 1, ft - 0.7, f0 + 3.2, 0.9], [f1 + 1, ft - 1.25], [f0 + 1.4, fz, f0 + 3.6, 0.7]], c.b);
    } else {
      p.poly([[-1, -1], [1.62, -1], [1.62, 1], [-1, 1]], '#c3c8c8');
      p.poly([[f0, ft - 0.38], [f1 + 1, ft - 0.38], [f1 + 1, ft + 1], [f0, ft + 1]], '#d5d8d6');
      num(13.75, 1.62, 0.72);
    }
    num(2.65, -0.02, 0.52);
    p.jetBits(s, c, L);
  },
  // the business jet: three fine lines that swing up into the tail
  biz(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin;
    if (c.half) p.curve([[-1, -3], [-1, -0.42], [7, -0.55, 3, -0.7], [21, 0.1, 15, -0.3], [f1 + 1, ft * 0.62, 27.4, 0.9], [f1 + 2, -3]], c.a);
    const w = c.half ? 0.2 : 0;
    p.line([[-0.2, -0.42 + w], [7, -0.55 + w, 3, -0.7 + w], [21, 0.1 + w, 15, -0.3 + w], [f1 + 1, ft * 0.62 + w * 2, 27.4, 0.9 + w]], 0.1, c.half ? c.b : c.a);
    p.line([[1, -0.66 + w], [7, -0.72 + w, 4, -0.82 + w], [21, -0.12 + w, 15, -0.5 + w], [f1 + 1, ft * 0.5 + w * 2, 27.6, 0.6 + w]], 0.05, c.b);
    if (!c.half) p.curve([[f0 + 2.4, fz + 0.5], [f1 + 1, ft + 0.6, f0 + 4.4, fz + 2.6], [f1 + 1.6, fz + 2.2], [f0 + 3.2, fz + 0.5, f0 + 5.4, fz + 1.4]], c.a);
    p.text('HV-VIP', 18.1, 0.98, 0.42, c.half || c.main === '#f1f2f1' ? '#2b3138' : c.a, s, { weight: 600 });
  },
  // Buran: white tiles on top, black ones where it gets hot
  shuttle(p, s, c, L, B) {
    const [f0, f1, fz, ft] = B.fin;
    p.curve([[-1, -4], [-1, 0.1], [1.5, -0.1, 0.5, 0.3], [5.2, -1.15, 3, -0.7], [40, -1.75, 9, -1.7], [40, -4]], c.a);
    p.curve([[-0.5, 0.2], [2.2, 0.62, 0.8, 0.55], [2.75, 0.5], [1.9, -0.4], [-0.5, -0.4]], c.a);
    p.line([[2.55, 0.44], [3.6, 0.66], [4.85, 1.02], [4.95, 2.3]], 0.3, c.a); // around the windows
    p.poly([[f0, fz], [f0 + 1.3, fz], [33.7, ft + 0.2], [32.4, ft + 0.2]], c.a);
    // the doors of the hold
    p.line([[9.2, 0.55], [27.6, 0.55]], 0.035, 'rgba(60,66,72,0.55)');
    for (let k = 0; k <= 8; k++) p.line([[9.2 + k * 2.3, 0.55], [9.2 + k * 2.3, 3.2]], 0.03, 'rgba(60,66,72,0.4)');
    // tiles
    for (let k = 0; k < 40; k++) p.line([[k * 0.95, -4], [k * 0.95, 0.5]], 0.018, 'rgba(110,118,124,0.28)');
    p.frame(5.95, -0.35, 1.05, 1.05, 0.52, 0.05, 'rgba(40,46,54,0.7)');
    p.text('1.01', 22.6, 1.25, 0.7, '#1d3f86', s, { weight: 600 });
  },
  racer(p, s, c, L, B) {
    p.curve([[0.5, 0.18], [4.4, 0.12, 2, 0.4], [9.1, 0.3, 7, 0.1], [9.1, 0.18], [4.4, -0.12, 7, -0.05], [0.5, -0.1, 2, -0.1]], c.a);
    p.poly([[7, 0.3], [9.4, 0.3], [9.4, 1.7], [7, 1.7]], c.a);
    p.text('92', 5.3, 0.02, 0.62, '#eef0f0', s, { align: 'center' });
    p.text('92', 8.15, 0.98, 0.42, '#eef0f0', s, { align: 'center' });
  },
};
SidePainter.prototype.jetBits = function (s, c, L) {
  // warning triangles and little stencils that only show up close
  for (const [d, z] of [[L * 0.2, -0.05], [L * 0.24, 0.22], [L * 0.52, 0.25]]) {
    this.poly([[d, z], [d + 0.16, z], [d + 0.08, z - 0.14]], '#8f3027');
    this.text('RESCUE', d + 0.24, z - 0.05, 0.05, 'rgba(30,34,40,0.8)', s, { weight: 600 });
  }
};

// box: { d0, d1, z0, z1 } in meters. Returns { map, mask, box }
export function makeLivery(id, paint, box, big = true) {
  const airliner = !!BODY[id].win, W = big ? (airliner ? 4096 : 2048) : 1024, H = big ? 1024 : 512;
  const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const c = make(W, H), m = make(W / 2, H / 2), g = c.getContext('2d'), mg = m.getContext('2d');
  mg.fillStyle = '#000';
  mg.fillRect(0, 0, m.width, m.height);
  const B = BODY[id], L = box.d1, p = new SidePainter(g, mg, box, W, H, m.width, m.height);
  p.each((s) => {
    (LOOKS[paint.look] || LOOKS.rise)(p, s, paint, L, B);
    if (airliner) {
      const dark = paint.look === 'line', edge = dark ? 'rgba(160,166,174,0.5)' : 'rgba(40,46,54,0.55)';
      for (const w of B.win) p.windows(w[0], w[1], w[2], w[3], w[4], w[5], B.doors.map(([d, , dw]) => [d - dw * 0.85, d + dw * 0.85]));
      for (const d of B.doors) p.door(...d, edge);
      // the cockpit windows, in a dark surround
      const all = B.screen.flat(), d0 = Math.min(...all.map((q) => q[0])), d1 = Math.max(...all.map((q) => q[0]));
      for (const pane of B.screen) p.line([...pane, pane[0]], (d1 - d0) * 0.07, dark || paint.look === 'shuttle' ? '#2b3037' : '#3a4149');
      for (const pane of B.screen) p.glass(pane);
      if (paint.look !== 'mriya') p.text(paint.title, B.title[0], B.title[1], B.title[2], paint.ink ? paint.ink : paint.look === 'wave' || paint.look === 'rise' ? paint.a : paint.look === 'line' || paint.orca || paint.look === 'tandem' ? (paint.id === 'olive' ? paint.b : paint.a) : paint.war || paint.id === 'arctic' ? paint.a : paint.look === 'shuttle' ? '#1d3f86' : '#22262b', s, { space: 0.05, weight: paint.look === 'line' ? 500 : 700, italic: paint.look === 'wave' });
      // static ports, panels, nose cone
      if (!['mriya', 'shuttle', 'dakota', 'tandem', 'osprey'].includes(paint.look)) p.line([[1.1 * (L / 40), p.box.z0], [1.1 * (L / 40), 2]], 0.03, 'rgba(60,66,74,0.4)');
      if (!['shuttle', 'dakota', 'tandem', 'osprey'].includes(paint.look)) p.rect(L * 0.11, B.win[0][2] - 1.05, 0.22, 0.12, '#6d747b', 0.03);
    }
  });
  const tex = (cv, srgb) => {
    const t = new THREE.CanvasTexture(cv);
    t.flipY = false;
    t.premultiplyAlpha = srgb;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return { map: tex(c, true), mask: tex(m, false), box };
}
