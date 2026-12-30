// The view from the pilot's seat: four cockpits (light plane, warbird, fighter, airliner) with
// working instruments, a control column that follows your hands and throttles that move.
// It's drawn over the finished picture, with its own camera: the pilot's eye is at (0, 0, 0),
// -z is forward, meters.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { AIRPORTS } from './worlddata.js';

const FONT = '"Barlow Condensed", "Arial Narrow", sans-serif';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), D = Math.PI / 180;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();

// ---------- materials ----------
// (a fine grain, so the plastic doesn't look like flat colour)
const grain = (() => {
  const c = document.createElement('canvas'), n = 128, g = (c.width = c.height = n, c.getContext('2d')), d = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) d.data.set([...Array(3).fill(200 + Math.random() * 55), 255], i * 4);
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
})();
const std = (color, roughness = 0.85, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide, ...extra });
const M = {
  shield: std(0x2b2c2f, 0.97), panel: std(0x69727a, 0.75), dark: std(0x3b4046, 0.8), black: std(0x191a1c, 0.6), grey: std(0x7d8487, 0.7), beige: std(0xa39c8d, 0.85),
  green: std(0x4b5a44, 0.8), metal: std(0xa5a9ac, 0.38, 0.75), red: std(0xa8241c, 0.5), white: std(0xd9dcd8, 0.5), yellow: std(0xd8a21c, 0.5), leather: std(0x3a2d24, 0.8), frame: std(0x33383c, 0.7),
  glow: new THREE.MeshBasicMaterial({ color: 0xffb765 }), glowG: new THREE.MeshBasicMaterial({ color: 0x63e08e }), glowB: new THREE.MeshBasicMaterial({ color: 0x8fd8ff }),
};
for (const k in M) if (M[k].isMeshStandardMaterial) M[k].map = grain;

// ---------- building ----------
class Build {
  constructor() {
    this.g = new THREE.Group();
    this.lists = new Map();
  }
  add(geo, mat, { p = [0, 0, 0], r = [0, 0, 0], to = null } = {}) {
    geo = geo.index ? geo.toNonIndexed() : geo;
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    const t = to || this.g, key = t.uuid + mat;
    if (!this.lists.has(key)) this.lists.set(key, { t, mat: M[mat], geos: [] });
    this.lists.get(key).geos.push(geo);
    return this;
  }
  // a box with soft edges
  box(mat, w, h, d, p, r, to, e = 0.006) {
    e = Math.min(e, w * 0.3, h * 0.3, d * 0.3);
    const s = new THREE.Shape(), a = w / 2 - e, b = h / 2 - e;
    s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.lineTo(-a, -b);
    return this.add(new THREE.ExtrudeGeometry(s, { depth: Math.max(0.0002, d - 2 * e), bevelSize: e, bevelThickness: e, bevelSegments: 2, curveSegments: 1 }).translate(0, 0, -d / 2 + e), mat, { p, r, to });
  }
  cyl(mat, r0, r1, h, p, r, to, n = 18) {
    return this.add(new THREE.CylinderGeometry(r0, r1, h, n), mat, { p, r, to });
  }
  // a bar from a to b
  bar(mat, a, b, w, d, to) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), dir = B.clone().sub(A), len = dir.length();
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), dir, Math.abs(dir.y) > len * 0.95 ? Z : Y), q = new THREE.Quaternion().setFromRotationMatrix(m), e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    return this.box(mat, w, d, len, A.add(B).multiplyScalar(0.5).toArray(), [e.x, e.y, e.z], to, 0.012);
  }
  tube(mat, pts, r, to, n = 40, k = 10) {
    return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, k), mat, { to });
  }
  // a flat sheet through corner points (in order)
  sheet(mat, ...pts) {
    const v = [], uv = [];
    for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) v.push(...p), uv.push(p[0] * 3 + p[2] * 3, p[1] * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return this.add(g, mat);
  }
  // a wall between two lines of points
  strip(mat, A, B) {
    for (let i = 0; i < A.length - 1; i++) this.sheet(mat, A[i], A[i + 1], B[i + 1], B[i]);
    return this;
  }
  done() {
    for (const { t, mat, geos } of this.lists.values()) {
      const m = new THREE.Mesh(mergeGeometries(geos), mat);
      m.castShadow = m.receiveShadow = !mat.isMeshBasicMaterial;
      t.add(m);
    }
    return this.g;
  }
  // rows of push buttons and knobs on a panel at p, facing the pilot
  buttons(cols, rows, w, h, p, r, { knobs = 0, lit = 0, seed = 1 } = {}) {
    let s = seed;
    const rnd = () => ((s = (s * 16807) % 2147483647), s / 2147483647), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, 'YXZ'));
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const at = new THREE.Vector3(((i + 0.5) / cols - 0.5) * w, ((j + 0.5) / rows - 0.5) * h, 0.004).applyQuaternion(q).add(new THREE.Vector3(...p)).toArray(), size = Math.min(w / cols, h / rows) * 0.6;
      if (rnd() < knobs) this.cyl(rnd() < 0.3 ? 'grey' : 'black', size * 0.42, size * 0.5, 0.016, at, [r[0] + Math.PI / 2, r[1], r[2]], null, 14);
      else this.box('black', size * 1.15, size * 0.8, 0.008, at, r, null, 0.002);
      if (rnd() < lit) {
        const b = new THREE.Vector3(0, size * 0.1, 0.0062).applyQuaternion(q).add(new THREE.Vector3(...at)).toArray();
        this.add(new THREE.PlaneGeometry(size * 0.6, size * 0.12), rnd() < 0.5 ? 'glow' : rnd() < 0.5 ? 'glowG' : 'glowB', { p: b, r });
      }
    }
  }
}

// ---------- instruments, painted ----------
// one wide picture with everything on it: three screens of 512, or 6 x 2 dials of 256
class Glass {
  constructor() {
    this.c = document.createElement('canvas');
    this.c.width = 1536;
    this.c.height = 512;
    this.g = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 8;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false });
  }
  // a screen showing part of the picture
  plane(w, h, u, v, uw, vh) {
    const g = new THREE.PlaneGeometry(w, h), a = g.attributes.uv;
    for (let i = 0; i < 4; i++) a.setXY(i, (u + a.getX(i) * uw) / 1536, 1 - (v + (1 - a.getY(i)) * vh) / 512);
    return new THREE.Mesh(g, this.mat);
  }
  dial(r, col, row) {
    const g = new THREE.CircleGeometry(r, 40), a = g.attributes.uv;
    for (let i = 0; i < a.count; i++) a.setXY(i, (col * 256 + a.getX(i) * 256) / 1536, 1 - (row * 256 + (1 - a.getY(i)) * 256) / 512);
    return new THREE.Mesh(g, this.mat);
  }
  t(s, x, y, size, color = '#eef3f5', align = 'center', w = 600) {
    const g = this.g;
    g.font = `${w} ${size}px ${FONT}`;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.fillText(s, x, y);
  }
  cell(x, y, w, h, fn, bg = '#05080a') {
    const g = this.g;
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.fillStyle = bg;
    g.fillRect(x, y, w, h);
    g.translate(x, y);
    fn(g);
    g.restore();
  }
  // sky and ground with the pitch lines, px pixels per degree
  horizon(g, cx, cy, R, pitch, bank, px) {
    g.save();
    g.translate(cx, cy);
    g.rotate(bank);
    const y = pitch * px;
    g.fillStyle = '#2c7fc4';
    g.fillRect(-R * 2, y - R * 6, R * 4, R * 6);
    g.fillStyle = '#75502c';
    g.fillRect(-R * 2, y, R * 4, R * 6);
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-R * 2, y);
    g.lineTo(R * 2, y);
    g.stroke();
    g.lineWidth = 2;
    for (let a = -80; a <= 80; a += 5) {
      const yy = y - a * px;
      if (!a || Math.abs(yy) > R * 0.72) continue;
      const w = a % 10 ? R * 0.13 : R * 0.27;
      g.beginPath();
      g.moveTo(-w, yy);
      g.lineTo(w, yy);
      g.stroke();
      if (a % 10 === 0) this.t(Math.abs(a), w + R * 0.12, yy, R * 0.12), this.t(Math.abs(a), -w - R * 0.12, yy, R * 0.12);
    }
    g.restore();
  }

  pfd(x0, s) {
    this.cell(x0, 0, 512, 512, (g) => {
      g.save();
      g.beginPath();
      g.roundRect(112, 70, 280, 320, 18);
      g.clip();
      this.horizon(g, 252, 230, 190, s.pitch, s.bank, 7.5);
      g.restore();
      // bank scale and the yellow plane
      g.save();
      g.translate(252, 230);
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
        const c = Math.sin(a * D), d = -Math.cos(a * D), l = a % 30 ? 10 : 18;
        g.beginPath();
        g.moveTo(c * 142, d * 142);
        g.lineTo(c * (142 + l), d * (142 + l));
        g.stroke();
      }
      g.rotate(s.bank);
      g.fillStyle = '#fff';
      g.beginPath();
      g.moveTo(0, -140);
      g.lineTo(9, -123);
      g.lineTo(-9, -123);
      g.fill();
      g.restore();
      g.fillStyle = '#0b0b0b';
      g.strokeStyle = '#ffd23e';
      g.lineWidth = 3;
      for (const k of [-1, 1]) g.beginPath(), g.moveTo(252 + k * 95, 226), g.lineTo(252 + k * 40, 226), g.lineTo(252 + k * 40, 246), g.lineTo(252 + k * 49, 246), g.lineTo(252 + k * 49, 235), g.lineTo(252 + k * 95, 235), g.closePath(), g.fill(), g.stroke();
      g.strokeRect(247, 225, 10, 10);
      // speed
      const tape = (x, w, val, step, px, left) => {
        g.save();
        g.beginPath();
        g.rect(x, 50, w, 360);
        g.clip();
        g.fillStyle = '#2b3238';
        g.fillRect(x, 50, w, 360);
        g.strokeStyle = '#eef3f5';
        g.lineWidth = 2;
        for (let m = Math.floor((val - 190 / px) / step) * step; m < val + 190 / px; m += step) {
          if (m < 0) continue;
          const y = 230 - (m - val) * px;
          g.beginPath();
          g.moveTo(left ? x + w : x, y);
          g.lineTo(left ? x + w - 12 : x + 12, y);
          g.stroke();
          if (m % (step * 2) === 0) this.t(m, left ? x + w - 18 : x + 18, y, 25, '#eef3f5', left ? 'right' : 'left', 500);
        }
        if (left) {
          const y = 230 - (s.stall - val) * px;
          g.fillStyle = '#e0402f';
          g.fillRect(x + w - 7, y, 7, 500);
          g.fillStyle = '#54d98c';
          const yr = 230 - (s.mark - val) * px;
          g.fillRect(x + w - 22, yr - 2, 22, 5);
        }
        g.restore();
        g.fillStyle = '#05080a';
        g.strokeStyle = '#eef3f5';
        g.beginPath();
        g.rect(left ? x - 2 : x + 14, 206, left ? w - 10 : w - 8, 48);
        g.fill();
        g.stroke();
        this.t(Math.round(val), left ? x + w - 17 : x + w + 1, 231, left ? 38 : 32, '#fff', 'right', 700);
      };
      tape(12, 88, s.speed, 10, 2.6, true);
      tape(404, 94, s.alt, 100, 0.36, false);
      this.t(s.speed / 661 > 0.4 ? 'M ' + (s.speed / 661).toFixed(2) : 'KTS', 56, 434, 26, '#eef3f5');
      this.t(`${Math.round(s.agl * 3.281)}`, 252, 366, 30, s.agl < 60 ? '#ffb347' : '#54d98c', 'center', 700);
      this.t('FLY', 160, 28, 24, '#54d98c');
      this.t(s.target ? s.target.label : 'HDG', 252, 28, 24, '#e07be8');
      this.t(s.gear ? 'GEAR' : 'CLB', 344, 28, 24, '#54d98c');
      // heading
      g.fillStyle = '#2b3238';
      g.fillRect(112, 414, 280, 60);
      g.save();
      g.beginPath();
      g.rect(112, 414, 280, 60);
      g.clip();
      for (let d = Math.floor((s.hdg - 32) / 5) * 5; d < s.hdg + 32; d += 5) {
        const x = 252 + (d - s.hdg) * 5;
        g.fillStyle = '#eef3f5';
        g.fillRect(x - 1, 414, 2, d % 10 ? 8 : 14);
        if (d % 10 === 0) this.t((((d + 360) % 360) / 10).toFixed(0), x, 444, 24, '#eef3f5', 'center', 500);
      }
      g.restore();
      this.t(String(Math.round(s.hdg) % 360).padStart(3, '0'), 252, 493, 28, '#54d98c', 'center', 700);
      // climb
      const vs = clamp(s.vs / 4000, -1, 1) * 130;
      g.fillStyle = '#54d98c';
      g.fillRect(500, vs > 0 ? 230 - vs : 230, 8, Math.abs(vs));
    });
  }
  map(x0, s) {
    this.cell(x0, 0, 512, 512, (g) => {
      const cx = 256, cy = 330, R = 255, km = 12;
      g.save();
      g.translate(cx, cy);
      g.strokeStyle = 'rgba(238,243,245,0.85)';
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(0, 0, R, Math.PI * 1.13, Math.PI * 1.87);
      g.stroke();
      g.strokeStyle = 'rgba(238,243,245,0.3)';
      g.beginPath();
      g.arc(0, 0, R / 2, Math.PI, Math.PI * 2);
      g.stroke();
      for (let d = 0; d < 360; d += 10) {
        const a = (d - s.hdg) * D, c = Math.sin(a), e = -Math.cos(a);
        if (e > -0.3) continue;
        g.strokeStyle = '#eef3f5';
        g.beginPath();
        g.moveTo(c * R, e * R);
        g.lineTo(c * (R - (d % 30 ? 9 : 17)), e * (R - (d % 30 ? 9 : 17)));
        g.stroke();
        if (d % 30 === 0) this.t({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d] || d / 10, c * (R - 34), e * (R - 34), 26);
      }
      const h = -s.hdg * D, k = R / (km * 1000), at = (x, z) => {
        const dx = (x - s.x) * k, dz = (z - s.z) * k;
        return [dx * Math.cos(h) - dz * Math.sin(h), dx * Math.sin(h) + dz * Math.cos(h)];
      };
      for (const a of AIRPORTS) {
        const [x, y] = at(a.x, a.z);
        if (Math.hypot(x, y) > R - 30) continue;
        const an = a.hdg * D + h, L = Math.max(10, (a.len * k) / 2);
        g.strokeStyle = '#7fe4ee';
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(x - Math.sin(an) * L, y + Math.cos(an) * L);
        g.lineTo(x + Math.sin(an) * L, y - Math.cos(an) * L);
        g.stroke();
        this.t(a.id, x + 16, y + 20, 25, '#7fe4ee', 'left');
      }
      if (s.target) {
        let [x, y] = at(s.target.x, s.target.z);
        const d = Math.hypot(x, y), q = Math.min(1, (R - 12) / d);
        g.strokeStyle = '#e07be8';
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(0, -12);
        g.lineTo(x * q, y * q);
        g.stroke();
      }
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(0, -14);
      g.lineTo(11, 14);
      g.lineTo(-11, 14);
      g.closePath();
      g.stroke();
      g.restore();
      this.t(`GS ${Math.round(s.speed)}`, 14, 26, 26, '#eef3f5', 'left');
      if (s.target) this.t(s.target.label, 498, 26, 26, '#e07be8', 'right'), this.t(`${(s.dist / 1000).toFixed(1)} KM`, 498, 56, 26, '#eef3f5', 'right');
      g.fillStyle = '#05080a';
      g.strokeStyle = '#eef3f5';
      g.lineWidth = 2;
      g.beginPath();
      g.rect(220, 30, 72, 38);
      g.fill();
      g.stroke();
      this.t(String(Math.round(s.hdg) % 360).padStart(3, '0'), 256, 50, 32, '#fff', 'center', 700);
    });
  }
  engines(x0, s) {
    this.cell(x0, 0, 512, 512, (g) => {
      const n = s.engines, w = 512 / Math.min(n, 3), rows = Math.ceil(n / 3), R = n > 3 ? 56 : n > 2 ? 62 : 78;
      this.t('THRUST', 18, 26, 24, '#8fa0aa', 'left', 500);
      for (let i = 0; i < n; i++) {
        const cx = (i % 3) * w + w / 2, cy = 40 + R + 20 + Math.floor(i / 3) * (R * 2 + 26), r = clamp(s.rpm + Math.sin(s.t * 3 + i * 2) * 0.004, 0, 1), a0 = Math.PI * 0.1, a = a0 + r * Math.PI * 1.25;
        g.strokeStyle = '#eef3f5';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(cx, cy, R, a0, a0 + Math.PI * 1.25);
        g.stroke();
        g.fillStyle = 'rgba(140,160,172,0.45)';
        g.beginPath();
        g.moveTo(cx, cy);
        g.arc(cx, cy, R - 3, a0, a);
        g.fill();
        g.strokeStyle = r > 0.97 ? '#ffb347' : '#fff';
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
        g.stroke();
        this.t((r * 100).toFixed(1), cx + R * 0.95, cy - R * 0.42, 30, '#fff', 'right', 700);
      }
      const y = 72 + rows * (R * 2 + 26);
      g.strokeStyle = 'rgba(238,243,245,0.25)';
      g.beginPath();
      g.moveTo(16, y);
      g.lineTo(496, y);
      g.stroke();
      const line = (a, b, i, c = '#54d98c') => (this.t(a, 20, y + 34 + i * 38, 27, '#8fa0aa', 'left', 500), this.t(b, 240, y + 34 + i * 38, 29, c, 'left', 700));
      line('GEAR', s.gearPos > 0.98 ? 'DOWN' : s.gearPos > 0.02 ? 'MOVING' : 'UP', 0, s.gearPos > 0.02 && s.gearPos < 0.98 ? '#ffb347' : '#54d98c');
      line('FLAPS', s.flaps > 0.8 ? 'FULL' : s.flaps > 0.4 ? '15' : s.flaps > 0.1 ? '5' : 'UP', 1);
      if (y < 330) line('FUEL', '78%', 2), line('OIL', 'NORMAL', 3);
      if (y < 260) line('G', s.g.toFixed(1), 4, s.g > 7 ? '#ffb347' : '#eef3f5');
    });
  }
  // a round dial: marks from a0 to a1 (degrees, 0 = up), labels, one or two needles
  round(col, row, { a0 = -140, a1 = 140, from = 0, to = 100, step = 10, label = 20, unit = '', arcs = [], fmt = (x) => x }, val, val2) {
    this.cell(col * 256, row * 256, 256, 256, (g) => {
      const at = (x) => (a0 + ((x - from) / (to - from)) * (a1 - a0)) * D - Math.PI / 2;
      g.translate(128, 128);
      for (const [x, y, c] of arcs) {
        g.strokeStyle = c;
        g.lineWidth = 9;
        g.beginPath();
        g.arc(0, 0, 112, at(x), at(y));
        g.stroke();
      }
      g.strokeStyle = '#f2f2ea';
      for (let x = from; x <= to + 1e-6; x += step) {
        const a = at(x), main = Math.abs(Math.round(x / label) * label - x) < 1e-6;
        g.lineWidth = main ? 4 : 2;
        g.beginPath();
        g.moveTo(Math.cos(a) * 117, Math.sin(a) * 117);
        g.lineTo(Math.cos(a) * (main ? 98 : 106), Math.sin(a) * (main ? 98 : 106));
        g.stroke();
        if (main && (a1 - a0 < 359 || x < to - step / 2)) this.t(fmt(Math.round(x)), Math.cos(a) * 78, Math.sin(a) * 78, 27, '#f2f2ea');
      }
      this.t(unit, 0, 40, 18, '#b9beb8', 'center', 500);
      const hand = (v, len, w, c = '#fbfbf5') => {
        g.save();
        g.rotate(at(v) + Math.PI / 2);
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(-w, 16);
        g.lineTo(-w * 0.7, -len + 14);
        g.lineTo(0, -len);
        g.lineTo(w * 0.7, -len + 14);
        g.lineTo(w, 16);
        g.fill();
        g.restore();
      };
      if (val2 !== undefined) hand(val2, 62, 7);
      hand(val, 100, 4.5);
      g.fillStyle = '#26282a';
      g.beginPath();
      g.arc(0, 0, 13, 0, 7);
      g.fill();
    }, '#0a0b0c');
  }
  dials(s) {
    const top = s.fast > 250 ? 500 : 180;
    this.round(0, 0, { from: 0, to: top, step: top / 18, label: top === 180 ? 20 : 100, unit: 'KNOTS', a0: -165, a1: 165, arcs: [[s.stall, s.fast * 0.78, '#3f9c57'], [s.fast * 0.78, s.fast, '#d8a927']] }, clamp(s.speed, 0, top));
    this.cell(256, 0, 256, 256, (g) => {
      this.horizon(g, 128, 128, 128, s.pitch, s.bank, 4);
      g.strokeStyle = '#ffab2e';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(58, 128); g.lineTo(104, 128); g.lineTo(114, 140); g.moveTo(198, 128); g.lineTo(152, 128); g.lineTo(142, 140);
      g.stroke();
      g.strokeStyle = '#0a0b0c';
      g.lineWidth = 18;
      g.beginPath();
      g.arc(128, 128, 124, 0, 7);
      g.stroke();
    });
    this.round(2, 0, { from: 0, to: 1000, step: 20, label: 100, unit: 'FEET', a0: 0, a1: 360, fmt: (x) => x / 100 }, ((s.alt % 1000) + 1000) % 1000, (s.alt / 10) % 1000);
    this.cell(0, 256, 256, 256, (g) => {
      // turn and slip
      g.translate(128, 128);
      g.strokeStyle = '#f2f2ea';
      g.lineWidth = 5;
      for (const a of [-20, 0, 20]) for (const k of [-1, 1]) g.beginPath(), g.moveTo(k * Math.cos(a * D) * 98, Math.sin(a * D) * 98 * 1), g.lineTo(k * Math.cos(a * D) * 116, Math.sin(a * D) * 116), g.stroke();
      g.save();
      g.rotate(clamp(s.bank, -0.7, 0.7) * 0.8 * -1);
      g.fillStyle = '#fbfbf5';
      g.beginPath();
      g.roundRect(-88, -4, 176, 8, 4);
      g.roundRect(-26, -26, 52, 5, 2);
      g.rect(-2, -26, 4, 26);
      g.arc(0, 0, 12, 0, 7);
      g.fill();
      g.restore();
      g.fillStyle = '#d9dccf';
      g.beginPath();
      g.roundRect(-52, 50, 104, 24, 12);
      g.fill();
      g.fillStyle = '#111';
      g.beginPath();
      g.arc(clamp(s.slip * 40, -38, 38), 62, 11, 0, 7);
      g.fill();
      this.t('TURN', 0, 92, 18, '#b9beb8', 'center', 500);
    }, '#0a0b0c');
    this.cell(256, 256, 256, 256, (g) => {
      g.translate(128, 128);
      g.save();
      g.rotate(-s.hdg * D);
      for (let d = 0; d < 360; d += 10) {
        g.save();
        g.rotate(d * D);
        g.fillStyle = '#f2f2ea';
        g.fillRect(-1.5, -117, 3, d % 30 ? 10 : 18);
        if (d % 30 === 0) this.t({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d] || d / 10, 0, -82, 28);
        g.restore();
      }
      if (s.target) {
        g.rotate(s.bearing);
        g.fillStyle = '#ffab2e';
        g.beginPath();
        g.moveTo(0, -112);
        g.lineTo(11, -88);
        g.lineTo(-11, -88);
        g.fill();
      }
      g.restore();
      g.strokeStyle = '#ffab2e';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(0, -48); g.lineTo(0, 42); g.moveTo(-34, 0); g.lineTo(34, 0); g.moveTo(-14, 36); g.lineTo(14, 36);
      g.stroke();
    }, '#0a0b0c');
    this.round(2, 1, { from: -20, to: 20, step: 1, label: 5, unit: '100 FT/MIN', a0: -260, a1: 80, fmt: Math.abs }, clamp(s.vs / 100, -20, 20));
    this.round(3, 0, { from: 0, to: 30, step: 1, label: 5, unit: 'RPM ×100', a0: -130, a1: 130, arcs: [[20, 27, '#3f9c57'], [27, 28, '#d23a2a']] }, 6 + s.rpm * 21);
    this.round(3, 1, { from: 0, to: 60, step: 5, label: 20, unit: 'FUEL', a0: -70, a1: 70 }, 44);
    this.round(4, 0, { from: 50, to: 250, step: 10, label: 50, unit: 'OIL °F', a0: -100, a1: 100, arcs: [[100, 215, '#3f9c57']] }, 120 + s.rpm * 60);
    this.cell(1024, 256, 256, 256, (g) => {
      const m = Math.floor(s.t / 60), a = (s.t % 60) * 6 * D;
      g.translate(128, 128);
      for (let i = 0; i < 60; i++) g.save(), g.rotate(i * 6 * D), (g.fillStyle = '#f2f2ea'), g.fillRect(-1.5, -116, 3, i % 5 ? 7 : 15), g.restore();
      for (let i = 1; i <= 12; i++) this.t(i, Math.sin(i * 30 * D) * 84, -Math.cos(i * 30 * D) * 84, 26);
      for (const [r, l, w, c] of [[(m / 12) * 6 * D + 5.2, 55, 6, '#fbfbf5'], [m * 6 * D + 1.1, 82, 4, '#fbfbf5'], [a, 100, 2, '#ffab2e']]) g.save(), g.rotate(r), (g.fillStyle = c), g.fillRect(-w / 2, -l, w, l + 12), g.restore();
    }, '#0a0b0c');
    // radio
    this.cell(1280, 0, 256, 512, (g) => {
      const box = (y, a, b) => ((g.fillStyle = '#1c1210'), g.fillRect(14, y, 228, 74), this.t(a, 26, y + 38, 50, '#ff9b3d', 'left', 600), this.t(b, 232, y + 38, 40, '#b5682a', 'right', 500));
      box(16, '118.30', '121.9');
      box(110, '113.80', '109.5');
      box(204, s.target ? s.target.label.slice(0, 8).toUpperCase() : 'NAV', s.target ? (s.dist / 1000).toFixed(1) : '--');
      box(298, String(Math.round(s.hdg) % 360).padStart(3, '0') + '°', 'HDG');
      box(392, '1200', 'ALT');
    }, '#15171a');
  }
  update(kind, s) {
    const g = this.g;
    if (kind === 'dials') this.dials(s);
    else this.pfd(0, s), this.map(512, s), this.engines(1024, s);
    void g;
    this.tex.needsUpdate = true;
  }
}

// ---------- the four cockpits ----------
// each returns { group, dials?, column(pitch, roll), levers(throttle) }
function yoke(b, p, mat = 'black') {
  const o = new THREE.Group(), w = new THREE.Group();
  o.position.set(...p);
  b.g.add(o);
  o.add(w);
  b.cyl(mat, 0.016, 0.02, 0.4, [0, 0, -0.2], [Math.PI / 2, 0, 0], o);
  b.box(mat, 0.11, 0.05, 0.035, [0, 0, 0.01], [0, 0, 0], w, 0.012);
  for (const k of [-1, 1]) b.tube(mat, [[k * 0.04, -0.005, 0.01], [k * 0.1, -0.012, 0.012], [k * 0.145, 0.015, 0.018], [k * 0.155, 0.065, 0.024], [k * 0.14, 0.108, 0.028]], 0.0135, w, 26, 10);
  b.box('red', 0.012, 0.012, 0.006, [-0.139, 0.1, 0.044], [0, 0, 0], w, 0.003);
  return (pitch, roll) => {
    o.position.z = p[2] + pitch * 0.05;
    w.rotation.z = -roll * 1.05;
  };
}
function stick(b, p, len = 0.24) {
  const o = new THREE.Group();
  o.position.set(...p);
  b.g.add(o);
  b.cyl('black', 0.012, 0.018, len, [0, len / 2, 0], [0, 0, 0], o);
  b.cyl('black', 0.024, 0.02, 0.11, [0, len + 0.03, 0], [-0.15, 0, 0], o);
  b.box('black', 0.048, 0.036, 0.05, [0, len + 0.09, -0.012], [-0.15, 0, 0], o, 0.012);
  b.cyl('red', 0.007, 0.007, 0.01, [-0.01, len + 0.108, 0.006], [0.5, 0, 0], o, 10);
  b.cyl('grey', 0.006, 0.006, 0.012, [0.012, len + 0.108, 0.002], [0.4, 0, 0], o, 10);
  return (pitch, roll) => o.rotation.set(pitch * 0.2, 0, -roll * 0.2);
}
function screens(b, glass, list) {
  for (const [p, w, h, u, r = [0, 0, 0]] of list) {
    b.box('black', w + 0.028, h + 0.028, 0.022, p, r, null, 0.008);
    const m = glass.plane(w, h, u * 512, 0, 512, 512), n = new THREE.Vector3(0, 0, 0.0118).applyEuler(new THREE.Euler(...r, 'YXZ'));
    m.position.set(p[0] + n.x, p[1] + n.y, p[2] + n.z);
    m.rotation.set(...r, 'YXZ');
    b.g.add(m);
  }
}
function dials(b, glass, list, mat = 'black') {
  for (const [x, y, z, r, col, row, tilt = 0] of list) {
    b.add(new THREE.TorusGeometry(r * 1.05, r * 0.09, 8, 36), mat, { p: [x, y, z + 0.004], r: [tilt, 0, 0] });
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.cyl('metal', r * 0.055, r * 0.055, 0.004, [x + i * r * 0.86, y + j * r * 0.86, z + 0.002], [Math.PI / 2 + tilt, 0, 0], null, 8);
    const m = glass.dial(r, col, row);
    m.position.set(x, y, z + 0.0035);
    m.rotation.x = tilt;
    b.g.add(m);
  }
}
// the padded top of the panel: a rounded lip along x
function shield(b, x0, x1, y, zNear, zFar, mat = 'shield', arch = 0) {
  const n = 28, prof = [[zFar, y - 0.02], [zFar + 0.1, y + 0.004], [zNear - 0.05, y], [zNear - 0.012, y - 0.008], [zNear, y - 0.028], [zNear - 0.008, y - 0.05], [zNear - 0.05, y - 0.055]];
  const v = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * 2 - 1, x = x0 + ((x1 - x0) * i) / n, dy = -arch * u * u, dz = -Math.abs(arch) * 0.9 * u * u;
    prof.forEach(([z, h], k) => (v.push(x, h + dy, z + dz), uv.push(x * 6, k)));
  }
  const m = prof.length;
  for (let i = 0; i < n; i++) for (let k = 0; k < m - 1; k++) idx.push(i * m + k, i * m + k + 1, (i + 1) * m + k, (i + 1) * m + k, i * m + k + 1, (i + 1) * m + k + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  b.add(g, mat);
}
function levers(b, n, x, y, z, gap = 0.04) {
  const o = new THREE.Group();
  o.position.set(x, y, z);
  b.g.add(o);
  for (let i = 0; i < n; i++) {
    const xx = (i - (n - 1) / 2) * gap;
    b.box('metal', 0.008, 0.15, 0.018, [xx, 0.075, 0], [0, 0, 0], o, 0.002);
    b.cyl('white', 0.015, 0.015, gap * 0.8, [xx, 0.155, 0], [0, 0, Math.PI / 2], o, 14);
  }
  return (t) => (o.rotation.x = 0.55 - t * 1.05);
}

function airliner(glass, spec) {
  const b = new Build(), cx = 0.52, old = spec.id === 'concorde' || spec.id === 'an225', wall = spec.id === 'an225' ? 'green' : old ? 'grey' : 'beige', face = spec.id === 'an225' ? 'green' : old ? 'dark' : 'panel';
  const T = -0.2, r = [-0.155, 0, 0], y = -0.39, z = -0.745;
  shield(b, -0.66, 1.7, T, -0.7, -1.3, 'shield', 0.05);
  b.sheet(face, [-0.75, T - 0.04, -0.75], [1.79, T - 0.04, -0.75], [1.79, -0.95, -0.64], [-0.75, -0.95, -0.64]);
  screens(b, glass, [[[-0.17, y, z + 0.03], 0.215, 0.215, 0, r], [[0.085, y, z + 0.03], 0.215, 0.215, 1, r], [[cx, y, z + 0.03], 0.215, 0.215, 2, r], [[0.955, y, z + 0.03], 0.215, 0.215, 1, r], [[1.21, y, z + 0.03], 0.215, 0.215, 0, r]]);
  // the autopilot row under the lip
  b.box('dark', 1.02, 0.062, 0.05, [cx, T - 0.032, -0.695], [-0.1, 0, 0], null, 0.008);
  b.buttons(24, 2, 0.98, 0.05, [cx, T - 0.032, -0.669], [-0.1, 0, 0], { knobs: 0.35, lit: 0.35, seed: 71 });
  b.buttons(4, 6, 0.13, 0.2, [0.3, y, z + 0.03], r, { knobs: 0.3, lit: 0.25, seed: 5 });
  b.buttons(4, 6, 0.13, 0.2, [0.74, y, z + 0.03], r, { knobs: 0.3, lit: 0.25, seed: 9 });
  b.buttons(4, 5, 0.18, 0.24, [-0.43, y, z + 0.03], r, { knobs: 0.45, lit: 0.2, seed: 15 });
  // the gear handle
  b.box('metal', 0.012, 0.07, 0.03, [0.325, y - 0.16, z + 0.08], [0.4, 0, 0]);
  b.cyl('white', 0.022, 0.022, 0.014, [0.325, y - 0.19, z + 0.1], [0, 0, Math.PI / 2]);
  // the middle: throttles, flap lever, radios
  b.box('dark', 0.34, 0.5, 0.75, [cx, -0.83, -0.33], [0.12, 0, 0], null, 0.02);
  b.buttons(6, 8, 0.28, 0.34, [cx, -0.555, -0.14], [-Math.PI / 2 + 0.12, 0, 0], { knobs: 0.5, lit: 0.3, seed: 33 });
  const lev = levers(b, Math.min(4, spec.engines), cx, -0.63, -0.46, 0.046);
  const col = yoke(b, [0, -0.47, -0.5]);
  const col2 = yoke(b, [cx * 2, -0.47, -0.5]);
  // windows: a post in the middle, one at each side, the sills and the roof
  const W = -0.68, E = cx * 2 - W, up = 0.4;
  b.bar('frame', [cx, T - 0.02, -1.22], [cx, up + 0.06, -0.82], 0.06, 0.07);
  for (const s of [W, E]) {
    const k = s === W ? -1 : 1;
    b.bar('frame', [s, T - 0.03, -0.98], [s, up + 0.05, -0.62], 0.075, 0.08);
    b.bar('frame', [s + k * 0.18, T - 0.05, -0.2], [s + k * 0.08, up + 0.05, -0.1], 0.08, 0.09);
    b.bar(wall, [s - k * 0.01, T - 0.02, -1.0], [s + k * 0.21, T - 0.05, 0.6], 0.09, 0.07);
    b.bar('frame', [s, up, -0.68], [s + k * 0.1, up, 0.6], 0.08, 0.1);
    b.sheet(wall, [s, T - 0.03, -1.05], [s + k * 0.24, T - 0.05, 0.9], [s + k * 0.24, -1.1, 0.9], [s, -1.1, -1.05]);
    b.sheet('dark', [s + k * 0.05, up - 0.02, -0.66], [s + k * 0.12, up - 0.02, 0.9], [cx, up + 0.16, 0.9], [cx, up + 0.14, -0.66]);
    b.sheet(wall, [s + k * 0.2, T, 0.05], [s + k * 0.24, T, 0.9], [s + k * 0.1, up, 0.9], [s + k * 0.1, up, 0.05]);
  }
  b.bar('frame', [W - 0.02, up + 0.03, -0.66], [cx, up + 0.1, -0.86], 0.08, 0.1);
  b.bar('frame', [E + 0.02, up + 0.03, -0.66], [cx, up + 0.1, -0.86], 0.08, 0.1);
  b.sheet('dark', [W, up + 0.03, -0.66], [cx, up + 0.12, -0.84], [E, up + 0.03, -0.66], [cx, up + 0.15, -0.3]);
  // the overhead panel
  b.box(face, 0.62, 0.05, 0.62, [cx, up + 0.075, -0.36], [0.24, 0, 0], null, 0.01);
  b.buttons(13, 11, 0.58, 0.56, [cx, up + 0.045, -0.35], [Math.PI / 2 + 0.24, 0, 0], { knobs: 0.35, lit: 0.4, seed: 44 });
  b.sheet('dark', [W - 0.25, -0.2, 0.9], [E + 0.25, -0.2, 0.9], [E + 0.25, up + 0.2, 0.9], [W - 0.25, up + 0.2, 0.9]);
  b.sheet('dark', [W - 0.25, -1.1, 0.9], [E + 0.25, -1.1, 0.9], [E + 0.1, -1.1, -1.1], [W - 0.1, -1.1, -1.1]);
  // the other seat
  b.box('leather', 0.46, 0.7, 0.12, [cx * 2, -0.35, 0.28], [-0.12, 0, 0], null, 0.04);
  b.box('leather', 0.46, 0.12, 0.44, [cx * 2, -0.68, 0.04], [0, 0, 0], null, 0.04);
  return { group: b.done(), column: (p, q) => (col(p, q), col2(p, q)), levers: lev };
}

function fighter(glass, spec) {
  const b = new Build(), sr = spec.id === 'sr71', T = -0.23, r = [-0.3, 0, 0];
  shield(b, -0.3, 0.3, T, -0.6, -1.15, 'shield', 0.07);
  // panel
  b.sheet('dark', [-0.42, T - 0.16, -0.65], [-0.26, T - 0.06, -0.68], [0.26, T - 0.06, -0.68], [0.42, T - 0.16, -0.65], [0.36, -0.85, -0.5], [-0.36, -0.85, -0.5]);
  screens(b, glass, [[[-0.18, -0.39, -0.605], 0.155, 0.155, 0, r], [[0.18, -0.39, -0.605], 0.155, 0.155, 1, r], [[0, -0.46, -0.59], 0.13, 0.13, 2, r]]);
  // the keypad under the glass
  b.box('dark', 0.15, 0.075, 0.05, [0, T - 0.065, -0.585], [-0.25, 0, 0], null, 0.008);
  b.buttons(5, 3, 0.135, 0.062, [0, T - 0.065, -0.559], [-0.25, 0, 0], { lit: 0.4, knobs: 0.05, seed: 3 });
  b.buttons(2, 7, 0.036, 0.15, [-0.086, -0.4, -0.61], r, { knobs: 0.3, lit: 0.25, seed: 7 });
  b.buttons(2, 7, 0.036, 0.15, [0.086, -0.4, -0.61], r, { knobs: 0.3, lit: 0.25, seed: 8 });
  // sides: rails, consoles full of switches
  for (const k of [-1, 1]) {
    const rail = [[k * 0.05, T - 0.035, -1.3], [k * 0.2, T - 0.03, -1.12], [k * 0.32, T - 0.01, -0.86], [k * 0.39, T + 0.015, -0.5], [k * 0.42, T + 0.04, -0.1], [k * 0.43, T + 0.05, 0.4], [k * 0.36, T + 0.06, 0.95]];
    b.tube('frame', rail, 0.016, null, 60, 10);
    b.strip('dark', rail, rail.map(([x, y, z]) => [x * 0.96, -0.62, Math.max(z, -0.9)]));
    b.strip('shield', rail.slice(0, 4), [[k * 0.02, T - 0.06, -1.25], [k * 0.12, T - 0.06, -1.05], [k * 0.24, T - 0.09, -0.86], [k * 0.29, T - 0.11, -0.66]]);
    b.box('panel', 0.17, 0.04, 0.8, [k * 0.34, -0.5, -0.12], [0, 0, 0], null, 0.01);
    b.buttons(4, 14, 0.14, 0.62, [k * 0.35, -0.477, -0.02], [-Math.PI / 2, 0, 0], { knobs: 0.45, lit: 0.3, seed: 20 + k });
  }
  const col = stick(b, sr ? [0, -0.72, -0.32] : [0.31, -0.49, -0.3], sr ? 0.28 : 0.09);
  // throttle, left
  const thr = new THREE.Group();
  b.g.add(thr);
  b.box('black', 0.05, 0.06, 0.1, [-0.3, -0.42, 0], [0, 0, 0], thr, 0.016);
  b.box('metal', 0.02, 0.08, 0.03, [-0.3, -0.47, 0], [0, 0, 0], thr);
  if (sr) {
    // heavy frames: a V in front and hoops behind
    b.bar('frame', [0, T, -1.12], [0, 0.34, -0.5], 0.018, 0.04);
    for (const k of [-1, 1]) b.bar('frame', [k * 0.36, T + 0.02, -0.66], [k * 0.14, 0.33, -0.38], 0.036, 0.04), b.bar('frame', [k * 0.14, 0.33, -0.4], [0, 0.35, -0.5], 0.05, 0.05);
    b.sheet('dark', [-0.15, 0.345, -0.42], [0.15, 0.345, -0.42], [0.17, 0.32, 0.9], [-0.17, 0.32, 0.9]);
    for (const k of [-1, 1]) b.sheet('dark', [k * 0.16, 0.335, -0.36], [k * 0.17, 0.32, 0.9], [k * 0.28, 0.2, 0.9], [k * 0.26, 0.2, -0.3]);
  } else {
    // the glass plate that the numbers are projected on
    b.box('black', 0.24, 0.035, 0.2, [0, T + 0.012, -0.72], [0, 0, 0], null, 0.01);
    for (const k of [-1, 1]) b.bar('black', [k * 0.108, T + 0.02, -0.66], [k * 0.104, 0.03, -0.74], 0.007, 0.03);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.27), new THREE.MeshStandardMaterial({ color: 0x9fe0c0, transparent: true, opacity: 0.09, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false }));
    plate.position.set(0, -0.08, -0.7);
    plate.rotation.x = -0.32;
    b.g.add(plate);
    if (spec.id === 'f16') b.tube('frame', [[-0.43, T + 0.05, 0.34], [-0.4, 0.12, 0.3], [-0.22, 0.32, 0.26], [0, 0.38, 0.25], [0.22, 0.32, 0.26], [0.4, 0.12, 0.3], [0.43, T + 0.05, 0.34]], 0.022);
  }
  b.box('leather', 0.4, 0.75, 0.12, [0, -0.25, 0.42], [-0.3, 0, 0], null, 0.03);
  b.sheet('dark', [-0.43, -0.6, 0.6], [0.43, -0.6, 0.6], [0.36, -0.8, -0.8], [-0.36, -0.8, -0.8]);
  return { group: b.done(), column: col, levers: (t) => (thr.position.z = -0.08 - t * 0.2) };
}

function lightPlane(glass) {
  const b = new Build(), cx = 0.3, T = -0.2, z = -0.68;
  shield(b, -0.4, 1.0, T, -0.6, -1.05, 'shield', 0.05);
  b.sheet('panel', [-0.44, T - 0.04, z], [1.04, T - 0.04, z], [1.04, -0.66, z + 0.02], [-0.44, -0.66, z + 0.02]);
  b.sheet('dark', [-0.5, -0.6, z - 0.01], [1.1, -0.6, z - 0.01], [1.1, -1.02, z - 0.1], [-0.5, -1.02, z - 0.1]);
  b.bar('black', [-0.42, -0.655, z + 0.02], [1.02, -0.655, z + 0.02], 0.03, 0.03);
  const R = 0.05, xs = [-0.125, 0, 0.125], ys = [-0.305, -0.43];
  dials(b, glass, [...ys.flatMap((y, j) => xs.map((x, i) => [x, y, z + 0.006, R, i, j])), [0.245, ys[1], z + 0.008, 0.043, 3, 0], [-0.24, ys[0], z + 0.006, 0.036, 3, 1], [-0.24, ys[1], z + 0.006, 0.036, 4, 0], [-0.24, ys[0] - 0.255, z + 0.012, 0.036, 4, 1]]);
  // radios
  b.box('black', 0.19, 0.34, 0.02, [0.42, -0.42, z + 0.008], [0, 0, 0], null, 0.005);
  const radio = glass.plane(0.15, 0.3, 1280, 0, 256, 512);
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
  return { group: b.done(), dials: true, column: (p, q) => (col(p, q), col2(p, q)), levers: (t) => (thr.position.z = 0.05 - t * 0.07) };
}

function warbird(glass) {
  const b = new Build(), T = -0.22, z = -0.6;
  shield(b, -0.28, 0.28, T, -0.56, -1.0, 'shield', 0.09);
  b.sheet('black', [-0.36, T - 0.05, z - 0.02], [0.36, T - 0.05, z - 0.02], [0.3, -0.72, z + 0.03], [-0.3, -0.72, z + 0.03]);
  b.box('dark', 0.36, 0.235, 0.016, [0, -0.405, z + 0.004], [-0.08, 0, 0], null, 0.004);
  const R = 0.048, xs = [-0.115, 0, 0.115], ys = [-0.345, -0.46];
  dials(b, glass, [...ys.flatMap((y, j) => xs.map((x, i) => [x, y, z + 0.018 + (y + 0.4) * -0.08, R, i, j, -0.08])), [0.24, -0.35, z + 0.012, 0.042, 3, 0], [0.235, -0.455, z + 0.02, 0.036, 4, 0], [-0.235, -0.35, z + 0.012, 0.038, 4, 1], [-0.235, -0.45, z + 0.02, 0.036, 3, 1]]);
  b.buttons(10, 1, 0.5, 0.03, [0, -0.56, z + 0.03], [0, 0, 0], { knobs: 0.7, seed: 6 });
  // the gun sight: a lens and a slanted glass
  b.cyl('black', 0.032, 0.04, 0.05, [0, T + 0.01, -0.66], [0, 0, 0]);
  b.bar('black', [-0.034, T + 0.03, -0.66], [-0.034, T + 0.12, -0.7], 0.005, 0.012);
  b.bar('black', [0.034, T + 0.03, -0.66], [0.034, T + 0.12, -0.7], 0.005, 0.012);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.1), new THREE.MeshStandardMaterial({ color: 0xcfe6dc, transparent: true, opacity: 0.13, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false }));
  plate.position.set(0, T + 0.085, -0.68);
  plate.rotation.x = -0.6;
  b.g.add(plate);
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
  return { group: b.done(), dials: true, column: (p, q) => o.rotation.set(p * 0.18, 0, -q * 0.2), levers: lev };
}

// ---------- ----------
export class Cockpit {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, 1, 0.03, 12);
    this.glass = new Glass();
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -1.9, right: 1.9, top: 1.5, bottom: -1.5, near: 0.1, far: 8 });
    this.sun.shadow.bias = -0.0015;
    this.sun.shadow.normalBias = 0.006;
    this.sun.shadow.radius = 2.5;
    this.sun.target.position.set(0.3, -0.2, -0.3);
    this.sky = new THREE.HemisphereLight(0xeef0f2, 0x9a9184, 1);
    this.lamp = new THREE.PointLight(0xff9a50, 0, 2.6, 1.6); // the panel lights at night
    this.lamp.position.set(0.15, 0.1, -0.35);
    this.scene.add(this.sun, this.sun.target, this.sky, this.lamp);
    this.kind = '';
    this.t = 0;
    this.last = -1;
    this.bob = new THREE.Vector3();
    this.made = new Map();
  }
  use(spec) {
    const kind = spec.id;
    if (this.kind === kind) return;
    this.kind = kind;
    if (this.now) this.now.group.removeFromParent();
    if (!this.made.has(kind)) this.made.set(kind, spec.id === 'spitfire' ? warbird(this.glass) : { light: lightPlane, fighter, airliner }[spec.cockpit](this.glass, spec));
    this.now = this.made.get(kind);
    this.scene.add(this.now.group);
    this.last = -1;
  }
  // s: { flight, spec, model, camera, target, light, look }
  render(dt, s) {
    this.use(s.spec);
    this.t += dt;
    const f = s.flight, r = this.renderer, L = s.light, c = this.camera;
    if (this.t - this.last > 0.06 || this.last < 0) {
      this.last = this.t;
      const fw = f.forward(v1), t = s.target;
      this.glass.update(this.now.dials ? 'dials' : 'screens', {
        pitch: Math.asin(clamp(fw.y, -1, 1)) / D, bank: f.bank, speed: f.speed, alt: f.pos.y * 3.281, vs: f.vel.y * 196.85, agl: Math.max(0, f.height), hdg: ((f.heading / D) % 360 + 360) % 360, x: f.pos.x, z: f.pos.z,
        stall: s.spec.stall, fast: s.spec.fast, mark: f.onGround ? s.spec.rotate : s.spec.approach, engines: s.spec.engines, rpm: s.model.s.rpm, gear: f.gear > 0.5, gearPos: s.model.s.gear, flaps: s.model.s.flaps, g: f.g, t: this.t, slip: f.yaw,
        target: t, dist: t ? Math.hypot(t.x - f.pos.x, t.z - f.pos.z) : 0, bearing: t ? Math.atan2(t.x - f.pos.x, -(t.z - f.pos.z)) : 0,
      });
    }
    this.now.column(s.model.s.pitch, s.model.s.roll);
    this.now.levers(f.throttle);
    // the sun, seen from inside the turning plane
    q1.copy(s.model.group.quaternion).invert();
    v1.copy(L.dir).applyQuaternion(q1);
    this.sun.position.copy(this.sun.target.position).addScaledVector(v1, 4);
    this.sun.color.copy(L.color);
    this.sun.intensity = L.night ? 0.12 : 4.2;
    this.sun.castShadow = r.shadowMap.enabled;
    this.sky.position.copy(v2.set(0, 1, 0).applyQuaternion(q1));
    this.sky.intensity = L.night ? 0.07 : 4.6;
    this.lamp.intensity = L.night ? 0.28 : 0;
    this.glass.mat.color.setScalar(L.night ? 0.72 : 1);
    // the head: pushed down by g, swaying a little
    const want = v2.set(clamp(f.roll * 0.012, -0.02, 0.02), clamp(-(f.g - 1) * 0.0075, -0.045, 0.03) + (f.onGround ? Math.sin(this.t * 41) * 0.0014 * Math.min(1, f.speed / 90) : 0), clamp((s.model.s.rpm - 0.6) * 0.012, -0.01, 0.01));
    this.bob.lerp(want, 1 - Math.exp(-7 * dt));
    c.position.copy(this.bob);
    c.quaternion.copy(q1.setFromAxisAngle(Y, s.look.yaw)).multiply(q2.setFromAxisAngle(X, s.look.pitch - 0.085));
    c.fov = s.camera.fov;
    c.aspect = s.camera.aspect;
    c.updateProjectionMatrix();
    const auto = r.autoClear, tone = r.toneMapping, exp = r.toneMappingExposure;
    r.autoClear = false;
    r.setRenderTarget(null);
    r.clearDepth();
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.render(this.scene, c);
    r.toneMapping = tone;
    r.toneMappingExposure = exp;
    r.autoClear = auto;
  }
}
