// The map: made from the terrain itself (colours, hills, water), used for the small map while
// flying, the big map, and the route picture on the contract board.
import { PADS, DOCKS, PLACES, TOWNS, ROADS, LANDMARKS, ISLANDS, MAP_HALF, MAP_SIZE, MAP_N, smoothLine, lineMeters, rad, hdgDir } from './worlddata.js';
import { land } from './ground.js';
import { save } from './save.js';
import { RANGES } from './weapons.js';
// a target range: a small bullseye
const range = (g, x, y, r) => {
  for (const [q, c] of [[1, '#c8432f'], [0.66, '#f1f1ec'], [0.33, '#c8432f']]) (g.fillStyle = c), g.beginPath(), g.arc(x, y, r * q, 0, 7), g.fill();
};

const FONT = '"Barlow Condensed", "Bahnschrift", "Arial Narrow", sans-serif';
const N = 1024;
export let picture = null; // the finished map picture

export async function makeMap() {
  const img = new Image();
  img.src = 'world/color2k.webp';
  await img.decode();
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, N, N);
  const d = g.getImageData(0, 0, N, N), p = d.data, H = land.H, step = MAP_N / N;
  const h = (i, j) => H[Math.min(MAP_N - 1, j * step) * MAP_N + Math.min(MAP_N - 1, i * step)];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = (j * N + i) * 4, y = h(i, j);
    if (y <= 0.2) {
      // shallow water is lighter, and the coast gets a thin bright line
      const deep = Math.min(1, -y / 70), s = Math.exp(y / 7);
      p[k] = 22 + 34 * (1 - deep) + 44 * s;
      p[k + 1] = 58 + 58 * (1 - deep) + 56 * s;
      p[k + 2] = 82 + 50 * (1 - deep) + 44 * s;
    } else {
      const dx = h(Math.min(N - 1, i + 1), j) - h(Math.max(0, i - 1), j), dz = h(i, Math.min(N - 1, j + 1)) - h(i, Math.max(0, j - 1));
      const sh = Math.max(0.45, Math.min(1.5, 1 + (dx * 0.7 + dz * 0.7) * -0.0085));
      const l = (p[k] + p[k + 1] + p[k + 2]) / 3;
      for (let q = 0; q < 3; q++) p[k + q] = Math.min(255, (l + (p[k + q] - l) * 0.8) * sh * 0.92 + 8);
    }
  }
  g.putImageData(d, 0, 0);
  const at = (x) => ((x + MAP_HALF) / MAP_SIZE) * N;
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(235,228,210,0.5)';
  g.lineWidth = 0.9;
  for (const r of ROADS) {
    g.beginPath();
    smoothLine(lineMeters(r), 150).forEach(([x, z], i) => (i ? g.lineTo(at(x), at(z)) : g.moveTo(at(x), at(z))));
    g.stroke();
  }
  picture = c;
  return c;
}

const plane = (g, s, color) => {
  g.fillStyle = color;
  g.strokeStyle = 'rgba(6,12,18,0.85)';
  g.lineWidth = s * 0.13;
  g.beginPath();
  g.moveTo(0, -s);
  g.lineTo(s * 0.72, s * 0.8);
  g.lineTo(0, s * 0.42);
  g.lineTo(-s * 0.72, s * 0.8);
  g.closePath();
  g.stroke();
  g.fill();
};

// ---------- the small map ----------  s: { pos, hdg, target, gates, gate, others, range }
export class MiniMap {
  constructor(canvas) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.range = 5000;
  }
  draw(s) {
    const css = this.c.clientWidth || 190, dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(css * dpr);
    if (this.c.width !== W) this.c.width = this.c.height = W;
    if (!picture) return;
    const g = this.g, R = (this.range += ((s.range || 5000) - this.range) * 0.05), k = W / 2 / R;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#163a52';
    g.fillRect(0, 0, W, W);
    g.save();
    g.translate(W / 2, W * 0.62);
    g.rotate(-s.hdg);
    g.scale(k, k);
    g.translate(-s.pos.x, -s.pos.z);
    g.imageSmoothingEnabled = true;
    g.drawImage(picture, -MAP_HALF, -MAP_HALF, MAP_SIZE, MAP_SIZE);
    // runways
    g.lineCap = 'butt';
    for (const a of PLACES) for (const r of a.runways || []) {
      const [dx, dz] = hdgDir(r.hdg);
      for (const [w, col] of [[7, 'rgba(6,12,18,0.8)'], [4, '#eef2f4']]) {
        g.strokeStyle = col;
        g.lineWidth = w * dpr / k / 1.4;
        g.beginPath();
        g.moveTo(r.cx - (dx * r.len) / 2, r.cz - (dz * r.len) / 2);
        g.lineTo(r.cx + (dx * r.len) / 2, r.cz + (dz * r.len) / 2);
        g.stroke();
      }
    }
    if (s.gates) {
      g.strokeStyle = 'rgba(255,165,60,0.9)';
      g.lineWidth = (2 * dpr) / k;
      g.beginPath();
      for (let i = s.gate; i < s.gates.length; i++) (i === s.gate ? g.moveTo(s.pos.x, s.pos.z) : 0), g.lineTo(s.gates[i].x, s.gates[i].z);
      g.stroke();
      g.fillStyle = '#ffa53c';
      for (let i = s.gate; i < s.gates.length; i++) g.beginPath(), g.arc(s.gates[i].x, s.gates[i].z, ((i === s.gate ? 4 : 2.4) * dpr) / k, 0, 7), g.fill();
    } else if (s.target) {
      g.strokeStyle = 'rgba(255,165,60,0.95)';
      g.lineWidth = (2 * dpr) / k;
      g.setLineDash([(7 * dpr) / k, (5 * dpr) / k]);
      g.beginPath();
      g.moveTo(s.pos.x, s.pos.z);
      g.lineTo(s.target.x, s.target.z);
      g.stroke();
      g.setLineDash([]);
    }
    g.restore();
    const C = Math.cos(-s.hdg), S = Math.sin(-s.hdg);
    const toScreen = (x, z) => {
      const dx = (x - s.pos.x) * k, dz = (z - s.pos.z) * k;
      return [W / 2 + dx * C - dz * S, W * 0.62 + dx * S + dz * C];
    };
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `600 ${11.5 * dpr}px ${FONT}`;
    for (const a of PLACES) {
      const [x, y] = toScreen(a.x, a.z);
      if (x < 8 || y < 8 || x > W - 8 || y > W - 8) continue;
      g.lineWidth = 3 * dpr;
      g.strokeStyle = 'rgba(6,12,18,0.7)';
      g.strokeText(a.id, x, y + 13 * dpr);
      g.fillStyle = '#fff';
      g.fillText(a.id, x, y + 13 * dpr);
    }
    for (const p of PADS) {
      const [x, y] = toScreen(p.x, p.z);
      if (x > -9 && y > -9 && x < W + 9 && y < W + 9) padMark(g, x, y, 6 * dpr);
    }
    for (const p of DOCKS) {
      const [x, y] = toScreen(p.ex, p.ez);
      if (x > -9 && y > -9 && x < W + 9 && y < W + 9) dockMark(g, x, y, 6 * dpr);
    }
    for (const r of RANGES) {
      const [x, y] = toScreen(r.x, r.z);
      if (x > -9 && y > -9 && x < W + 9 && y < W + 9) range(g, x, y, 7 * dpr);
    }
    if (s.area) circle(g, ...toScreen(s.area.x, s.area.z), s.area.r * k, dpr);
    for (const o of s.others || []) {
      let [x, y] = toScreen(o.x, o.z);
      const m = 9 * dpr;
      x = Math.max(m, Math.min(W - m, x));
      y = Math.max(m, Math.min(W - m, y));
      g.save();
      g.translate(x, y);
      g.rotate(o.hdg - s.hdg);
      plane(g, 6 * dpr, o.color || '#9fd4ff');
      g.restore();
    }
    for (const b of s.balloons || []) {
      const [x, y] = toScreen(b.home.x, b.home.z);
      if (x > 4 && y > 4 && x < W - 4 && y < W - 4) balloon(g, x, y, 3.6 * dpr);
    }
    if (s.target) {
      let [x, y] = toScreen(s.target.x, s.target.z);
      const m = 10 * dpr, out = x < m || y < m || x > W - m || y > W - m;
      if (out) {
        const a = Math.atan2(y - W * 0.62, x - W / 2);
        const t = Math.min(...[(W - m - W / 2) / Math.cos(a), (m - W / 2) / Math.cos(a), (W - m - W * 0.62) / Math.sin(a), (m - W * 0.62) / Math.sin(a)].filter((q) => q > 0));
        x = W / 2 + Math.cos(a) * t;
        y = W * 0.62 + Math.sin(a) * t;
      }
      g.fillStyle = '#ffa53c';
      g.strokeStyle = 'rgba(6,12,18,0.8)';
      g.lineWidth = 1.6 * dpr;
      g.save();
      g.translate(x, y);
      g.rotate(Math.PI / 4);
      g.fillRect(-4.5 * dpr, -4.5 * dpr, 9 * dpr, 9 * dpr);
      g.strokeRect(-4.5 * dpr, -4.5 * dpr, 9 * dpr, 9 * dpr);
      g.restore();
    }
    // north
    const nr = W * 0.62 - 10 * dpr, nx = W / 2 + Math.sin(-s.hdg) * 1000 * dpr, ny = W * 0.62 - Math.cos(-s.hdg) * 1000 * dpr;
    const f = Math.min((W / 2 - 10 * dpr) / Math.max(1, Math.abs(nx - W / 2)), (ny < W * 0.62 ? nr : W * 0.38 - 10 * dpr) / Math.max(1, Math.abs(ny - W * 0.62)));
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.fillText('N', W / 2 + (nx - W / 2) * f, W * 0.62 + (ny - W * 0.62) * f);
    g.save();
    g.translate(W / 2, W * 0.62);
    plane(g, 8.5 * dpr, '#fff');
    g.restore();
  }
}

// a helipad
function dockMark(g, x, y, r) {
  // (a small anchor)
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fillStyle = '#1f5f8f';
  g.fill();
  g.lineWidth = r * 0.22;
  g.strokeStyle = '#fff';
  g.stroke();
  g.lineWidth = r * 0.19;
  g.beginPath();
  g.arc(x, y - r * 0.44, r * 0.13, 0, 7);
  g.moveTo(x, y - r * 0.3), g.lineTo(x, y + r * 0.55), g.moveTo(x - r * 0.28, y - r * 0.12), g.lineTo(x + r * 0.28, y - r * 0.12);
  g.moveTo(x + r * 0.48, y + r * 0.12), g.arc(x, y + r * 0.08, r * 0.48, 0.08, Math.PI - 0.08);
  g.stroke();
}
function padMark(g, x, y, r) {
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fillStyle = '#2f6b45';
  g.fill();
  g.lineWidth = r * 0.22;
  g.strokeStyle = '#fff';
  g.stroke();
  g.beginPath();
  g.moveTo(x - r * 0.34, y - r * 0.48), g.lineTo(x - r * 0.34, y + r * 0.48), g.moveTo(x + r * 0.34, y - r * 0.48), g.lineTo(x + r * 0.34, y + r * 0.48), g.moveTo(x - r * 0.34, y), g.lineTo(x + r * 0.34, y);
  g.stroke();
}
// where to search
function circle(g, x, y, r, dpr) {
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fillStyle = 'rgba(255,165,60,0.16)';
  g.fill();
  g.lineWidth = 2 * dpr;
  g.strokeStyle = 'rgba(255,165,60,0.9)';
  g.stroke();
}
// a lost weather balloon
function balloon(g, x, y, r) {
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fillStyle = '#ff7a3c';
  g.fill();
  g.lineWidth = r * 0.42;
  g.strokeStyle = '#fff';
  g.stroke();
}

// ---------- the big map ----------
// draw(state) with state: { pos, hdg, from, to, via, waypoint, others, offers, pick, small }
export class BigMap {
  constructor(canvas, onPick = null) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.x = this.z = 0;
    this.zoom = 1;
    this.onPick = onPick;
    this.state = {};
    let drag = null;
    const pts = new Map();
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, e);
      drag = { x: e.clientX, y: e.clientY, mx: this.x, mz: this.z, moved: false, zoom: this.zoom };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag || !pts.has(e.pointerId)) return;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], d0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        pts.set(e.pointerId, e);
        const [a2, b2] = [...pts.values()];
        this.zoomBy(Math.hypot(a2.clientX - b2.clientX, a2.clientY - b2.clientY) / Math.max(1, d0));
        drag.moved = true;
        return this.draw();
      }
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 5) drag.moved = true;
      if (!drag.moved) return;
      const k = this.scale / this.dpr;
      this.x = drag.mx - dx / k;
      this.z = drag.mz - dy / k;
      this.clampView();
      this.draw();
    });
    const up = (e) => {
      pts.delete(e.pointerId);
      if (drag && !drag.moved && e.type === 'pointerup' && this.onPick) {
        const r = canvas.getBoundingClientRect(), k = this.scale / this.dpr;
        this.onPick(this.x + (e.clientX - r.left - r.width / 2) / k, this.z + (e.clientY - r.top - r.height / 2) / k, 14 / k);
      }
      drag = null;
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoomBy(Math.exp(-e.deltaY * 0.0014));
      this.draw();
    }, { passive: false });
  }
  get dpr() {
    return Math.min(2, devicePixelRatio || 1);
  }
  get scale() {
    return (Math.min(this.c.width, this.c.height) / MAP_SIZE) * this.zoom;
  }
  zoomBy(f) {
    this.zoom = Math.max(1, Math.min(9, this.zoom * f));
    this.clampView();
  }
  clampView() {
    const hx = Math.max(0, MAP_HALF - this.c.width / 2 / this.scale), hz = Math.max(0, MAP_HALF - this.c.height / 2 / this.scale);
    this.x = Math.max(-hx, Math.min(hx, this.x));
    this.z = Math.max(-hz, Math.min(hz, this.z));
  }
  draw(state = this.state) {
    this.state = state;
    const dpr = this.dpr, W = Math.round(this.c.clientWidth * dpr), H = Math.round(this.c.clientHeight * dpr), g = this.g;
    if (!W || !picture) return;
    if (this.c.width !== W || this.c.height !== H) (this.c.width = W), (this.c.height = H);
    this.clampView();
    const k = this.scale, X = (x) => W / 2 + (x - this.x) * k, Y = (z) => H / 2 + (z - this.z) * k, s = state;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#153a53';
    g.fillRect(0, 0, W, H);
    g.imageSmoothingQuality = 'high';
    g.drawImage(picture, X(-MAP_HALF), Y(-MAP_HALF), MAP_SIZE * k, MAP_SIZE * k);
    // a grid every 10 km
    g.strokeStyle = 'rgba(255,255,255,0.07)';
    g.lineWidth = dpr;
    g.beginPath();
    for (let v = -30000; v <= 30000; v += 10000) g.moveTo(X(v), Y(-MAP_HALF)), g.lineTo(X(v), Y(MAP_HALF)), g.moveTo(X(-MAP_HALF), Y(v)), g.lineTo(X(MAP_HALF), Y(v));
    g.stroke();
    const label = (t, x, y, size, color, weight = 500, space = 0) => {
      g.font = `${weight} ${size * dpr}px ${FONT}`;
      if ('letterSpacing' in g) g.letterSpacing = `${space * dpr}px`;
      g.lineWidth = 3 * dpr;
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(8,16,24,0.55)';
      g.strokeText(t, x, y);
      g.fillStyle = color;
      g.fillText(t, x, y);
      if ('letterSpacing' in g) g.letterSpacing = '0px';
    };
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // names wait here and get a free spot at the end: below, above, or next to their dot
    const tags = [], marks = [], mark = (x, y, a, b = a) => marks.push([x - a, y - b, x + a, y + b]);
    const tag = (t, x, y, off, size, color, o = {}) => tags.push({ t, x, y, off: off * dpr, size, color, weight: 500, space: 0, rank: 1, ...o });
    const names = () => {
      tags.sort((a, b) => b.rank - a.rank);
      for (const q of tags) {
        if (q.x < 0 || q.x > W || q.y < 0 || q.y > H) continue;
        g.font = `${q.weight} ${q.size * dpr}px ${FONT}`;
        const h = q.size * 0.56 * dpr, sub = q.sub ? 14 * dpr : 0, w = g.measureText(q.t).width / 2 + (q.t.length * q.space * dpr) / 2 + 2 * dpr, side = w + 12 * dpr, d = q.off, up = -(d || 20 * dpr) - sub, down = d || 20 * dpr;
        let best = null, least = Infinity;
        for (const [dx, dy] of [[0, d], [0, up], [side, 0], [-side, 0], [0, down], [w * 0.7, down], [-w * 0.7, down], [w * 0.7, up], [-w * 0.7, up]]) {
          const x = q.x + dx, y = q.y + dy, a = x - w, b = y - h, c = x + w, e = y + h + sub;
          let bad = Math.max(0, -a, c - W) * 2 * h + Math.max(0, -b, e - H) * 2 * w;
          for (const m of marks) bad += Math.max(0, Math.min(c, m[2]) - Math.max(a, m[0])) * Math.max(0, Math.min(e, m[3]) - Math.max(b, m[1]));
          if (bad < least) (least = bad), (best = [x, y, a, b, c, e]);
          if (bad < 1) break;
        }
        if (q.rank < 2 && least > 6 * h * dpr) continue; // (no room: zoom in to read it)
        marks.push(best.slice(2));
        label(q.t, best[0], best[1], q.size, q.color, q.weight, q.space);
        if (q.sub) label(q.sub, best[0], best[1] + sub, 11.5, 'rgba(255,217,168,0.8)');
      }
    };
    if (!s.small) {
      for (const i of ISLANDS) if (i.label) tag(i.name.toUpperCase(), X(i.label[0] * 1000), Y(i.label[1] * 1000), 0, 15, 'rgba(255,255,255,0.75)', { weight: 600, space: 4 });
      if (this.zoom > 1.7) for (const t of TOWNS) tag(t.name, X(t.x), Y(t.z), 0, 12, 'rgba(255,240,215,0.85)', { rank: 0 });
      for (const l of LANDMARKS) {
        const known = save.found.includes(l.id), x = X(l.x), y = Y(l.z);
        g.fillStyle = known ? '#7fd8e6' : 'rgba(255,255,255,0.55)';
        g.beginPath();
        g.arc(x, y, 3.4 * dpr, 0, 7);
        g.fill();
        mark(x, y, 3.4 * dpr);
        if (known || this.zoom > 1.7) tag(known ? l.name : '?', x, y, -11, 12, known ? '#bfeef5' : 'rgba(255,255,255,0.7)');
      }
      for (const r of RANGES) range(g, X(r.x), Y(r.z), 6 * dpr), mark(X(r.x), Y(r.z), 6 * dpr), tag(r.name, X(r.x), Y(r.z), 14, 12, '#ffd2c4');
    }
    if (!s.small) for (const p of PADS) padMark(g, X(p.x), Y(p.z), 6.5 * dpr), mark(X(p.x), Y(p.z), 6.5 * dpr), this.zoom > 1.7 && tag(p.name, X(p.x), Y(p.z), 14, 12, '#d5f2dc');
    if (!s.small) for (const p of DOCKS) dockMark(g, X(p.ex), Y(p.ez), 6.5 * dpr), mark(X(p.ex), Y(p.ez), 6.5 * dpr), this.zoom > 1.7 && tag(p.name, X(p.ex), Y(p.ez), 14, 12, '#cfe6f5');
    for (const b of s.balloons || []) balloon(g, X(b.home.x), Y(b.home.z), 4.2 * dpr);
    const route = (a, b, color, w, dash) => {
      // a gentle arc looks better than a straight line
      const x0 = X(a.x), y0 = Y(a.z), x1 = X(b.x), y1 = Y(b.z), mx = (x0 + x1) / 2 + (y1 - y0) * 0.12, my = (y0 + y1) / 2 - (x1 - x0) * 0.12;
      g.strokeStyle = color;
      g.lineWidth = w * dpr;
      g.setLineDash(dash ? [6 * dpr, 6 * dpr] : []);
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(mx, my, x1, y1);
      g.stroke();
      g.setLineDash([]);
    };
    (s.offers || []).forEach((o, i) => i !== s.pick && route(PLACES.find((a) => a.id === o.from), PLACES.find((a) => a.id === o.to), 'rgba(255,255,255,0.35)', 1.6));
    const o = s.offers && s.offers[s.pick];
    if (o) {
      const a = PLACES.find((q) => q.id === o.from), b = PLACES.find((q) => q.id === o.to);
      if (o.via) route(a, o.via, '#ffa53c', 3), route(o.via, b, '#ffa53c', 3), tag(o.via.name, X(o.via.x), Y(o.via.z), -12, 13, '#ffd9a8', { weight: 600, rank: 4 });
      else route(a, b, '#ffa53c', 3);
    }
    if (s.gates) {
      g.strokeStyle = '#ffa53c';
      g.lineWidth = 2.5 * dpr;
      g.beginPath();
      s.gates.forEach((q, i) => (i ? g.lineTo(X(q.x), Y(q.z)) : g.moveTo(X(q.x), Y(q.z))));
      g.stroke();
      s.gates.forEach((q, i) => ((g.fillStyle = i ? '#ffa53c' : '#fff'), g.beginPath(), g.arc(X(q.x), Y(q.z), (i ? 2.6 : 5) * dpr, 0, 7), g.fill()));
    }
    for (const a of PLACES) {
      const x = X(a.x), y = Y(a.z), hot = (o && (o.to === a.id || o.from === a.id)) || s.home === a.id || s.sel === a.id, [dx, dz] = hdgDir(a.hdg), L = Math.max(9 * dpr, (a.len / 2) * k);
      g.lineCap = 'round';
      for (const [w, c] of [[6.5, 'rgba(8,16,24,0.75)'], [3.4, s.locked && s.locked(a) ? '#8d99a3' : hot ? '#ffa53c' : '#fff']]) {
        g.strokeStyle = c;
        g.lineWidth = w * dpr;
        g.beginPath();
        g.moveTo(x - dx * L, y - dz * L);
        g.lineTo(x + dx * L, y + dz * L);
        g.stroke();
      }
      mark(x, y, Math.abs(dx) * L + 2 * dpr, Math.abs(dz) * L + 2 * dpr);
      tag(s.small ? a.id : a.name, x, y, Math.max(17, (Math.abs(dz) * L) / dpr + 11), s.small ? 12 : 13.5, hot ? '#ffd9a8' : '#fff', { weight: 600, rank: hot ? 3 : 2, sub: s.home === a.id && !s.small ? 'You are here' : '' });
    }
    names();
    if (s.area) circle(g, X(s.area.x), Y(s.area.z), s.area.r * k, dpr);
    if (s.waypoint) {
      const x = X(s.waypoint.x), y = Y(s.waypoint.z);
      if (s.pos) route(s.pos, s.waypoint, '#ffa53c', 2, true);
      g.save();
      g.translate(x, y);
      g.rotate(Math.PI / 4);
      g.fillStyle = '#ffa53c';
      g.fillRect(-5 * dpr, -5 * dpr, 10 * dpr, 10 * dpr);
      g.restore();
    }
    for (const p of [...(s.others || []), ...(s.pos ? [{ x: s.pos.x, z: s.pos.z, hdg: s.hdg, me: true }] : [])]) {
      g.save();
      g.translate(X(p.x), Y(p.z));
      g.rotate(p.hdg);
      plane(g, (p.me ? 11 : 8) * dpr, p.me ? '#fff' : p.color || '#9fd4ff');
      g.restore();
      if (p.name) label(p.name, X(p.x), Y(p.z) - 16 * dpr, 12.5, p.color || '#cfe8ff', 600);
    }
  }
}
export { rad };
