// The instruments drawn over the picture while flying: heading strip, speed and height, where
// the plane is really going, the target, and warnings. (The mission card, small map and buttons
// are normal page elements, see ui.js.)
import * as THREE from 'three';

const FONT = '"Barlow Condensed", "Bahnschrift", "Arial Narrow", sans-serif';
const INK = 'rgba(7,13,19,', PAPER = '#f1f5f7', AMBER = '#ffa53c', GUIDE = '#8fe3ee', RED = '#ff5d4b';
const v = new THREE.Vector3(), clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export class Hud {
  constructor(canvas) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.warn = '';
    this.warnT = 0;
    this.spd = 0;
    this.alt = 0;
  }
  text(t, x, y, size, color = PAPER, align = 'left', weight = 600, shadow = true) {
    const g = this.g;
    g.font = `${weight} ${size}px ${FONT}`;
    g.textAlign = align;
    g.textBaseline = 'middle';
    if (shadow) {
      g.strokeStyle = INK + '0.42)';
      g.lineWidth = 3;
      g.lineJoin = 'round';
      g.strokeText(t, x, y + 0.6);
    }
    g.fillStyle = color;
    g.fillText(t, x, y);
  }
  // a line with a soft dark edge, so it's readable over snow and over the sea
  stroke(color, w, path) {
    const g = this.g;
    g.lineCap = 'round';
    g.beginPath();
    path(g);
    g.strokeStyle = INK + '0.45)';
    g.lineWidth = w + 2.2;
    g.stroke();
    g.strokeStyle = color;
    g.lineWidth = w;
    g.stroke();
  }

  // s: { flight, spec, camera, target, mission, view: 'chase'|'cockpit'|'clean', touch, agl, stunts, names }
  draw(dt, s) {
    const dpr = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight, g = this.g;
    if (this.c.width !== Math.round(W * dpr) || this.c.height !== Math.round(H * dpr)) (this.c.width = Math.round(W * dpr)), (this.c.height = Math.round(H * dpr));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    if (s.view === 'clean') return;
    const f = s.flight, small = W < 760 || H < 520, k = small ? 0.8 : 1;
    this.spd += (f.speed - this.spd) * (1 - Math.exp(-12 * dt));
    this.alt += (f.pos.y * 3.281 - this.alt) * (1 - Math.exp(-12 * dt));
    this.heading(W, H, f, s, k, small);
    if (s.view !== 'cockpit' || !s.glassCockpit) {
      const x = H < 520 && W > 640 ? clamp(W * 0.34, W < 760 ? W * 0.365 : 226, 330) : small ? 64 : clamp(W * 0.2, 150, 330), h = small ? 118 : clamp(H * 0.3, 170, 260), y = H * (small ? 0.4 : 0.47);
      this.tape(x, y, h, this.spd, 'left', { unit: 'kts', small: 10, big: 50, px: small ? 0.8 : 1.15, spec: s.spec, flight: f, k });
      this.tape(W - x, y, h, this.alt, 'right', { unit: 'ft', small: 100, big: 500, px: small ? 0.08 : 0.115, agl: s.agl, vs: (f.vel.y + f.lift) * 196.85 * (s.spec.glider ? 4 : 1), k });
    }
    if (!f.onGround || f.speed > 30) this.path(W, H, f, s, k);
    if (s.target) this.target(W, H, s, k);
    if (s.arms) this.arms(W, H, s, k);
    for (const n of s.names || []) this.name(W, H, n, s.camera);
    if (s.hoverMark) this.hover(W, H, f, s, k, small);
    this.warnings(dt, W, H, f, s, k);
    if (s.advice) this.advice(W, H, s, k, small);
    if (s.stunts && s.stunts.pot * s.stunts.mult > 40 && !(s.advice && small)) {
      const t = s.stunts, n = Math.round((t.pot * t.mult) / 5) * 5, a = clamp(3.2 - t.quiet, 0, 1), y = H * (small ? 0.72 : 0.74);
      g.globalAlpha = a;
      this.text(`${t.show ? '' : '$'}${n.toLocaleString('en-US')}`, W / 2, y, 30 * k, AMBER, 'center', 700);
      this.text(`${t.last}   ×${t.mult.toFixed(1)}`, W / 2, y + 23 * k, 16 * k, PAPER, 'center', 500);
      g.fillStyle = INK + '0.4)';
      g.fillRect(W / 2 - 50, y + 36 * k, 100, 3);
      g.fillStyle = AMBER;
      g.fillRect(W / 2 - 50, y + 36 * k, 100 * clamp(1 - t.quiet / 3.2, 0, 1), 3);
      g.globalAlpha = 1;
    }
  }

  heading(W, H, f, s, k, small) {
    const g = this.g, w = Math.min(small ? W * 0.42 : 420, W * 0.5), x0 = W / 2, y = W < 760 && H > 560 ? 74 : small ? 20 : 30, deg = ((f.heading * 180) / Math.PI + 360) % 360, px = w / 80;
    g.save();
    g.beginPath();
    g.rect(x0 - w / 2, y - 16, w, 44);
    g.clip();
    const from = Math.floor((deg - 42) / 5) * 5;
    for (let d = from; d <= deg + 42; d += 5) {
      const x = x0 + (d - deg) * px, a = 1 - Math.pow(Math.abs(d - deg) / 41, 2);
      if (a <= 0) continue;
      g.globalAlpha = a;
      const q = ((d % 360) + 360) % 360, main = q % 30 === 0;
      this.stroke(PAPER, 1.3, (c) => (c.moveTo(x, y + (main ? 12 : 15)), c.lineTo(x, y + 20)));
      if (main) this.text({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[q] || String(q / 10).padStart(2, '0'), x, y + 1, (q % 90 ? 14 : 17) * k, q % 90 ? PAPER : '#fff', 'center', q % 90 ? 500 : 700);
    }
    g.globalAlpha = 1;
    if (s.target) {
      const want = (Math.atan2(s.target.x - f.pos.x, -(s.target.z - f.pos.z)) * 180) / Math.PI, d = ((want - deg + 540) % 360) - 180, x = x0 + clamp(d * px, -w / 2 + 8, w / 2 - 8);
      g.fillStyle = s.target.guide ? GUIDE : AMBER;
      g.beginPath();
      if (Math.abs(d * px) < w / 2 - 8) g.moveTo(x, y + 14), g.lineTo(x + 6, y + 24), g.lineTo(x - 6, y + 24);
      else g.moveTo(x + Math.sign(d) * 7, y + 18), g.lineTo(x - Math.sign(d) * 3, y + 12), g.lineTo(x - Math.sign(d) * 3, y + 24);
      g.fill();
    }
    g.restore();
    this.text(String(Math.round(deg) % 360).padStart(3, '0') + '°', x0, y + 37, 17 * k, PAPER, 'center', 600);
  }

  // a sliding scale with the number in a box; the scale is on the outside
  tape(x, y, h, val, side, o) {
    const g = this.g, L = side === 'left', dir = L ? -1 : 1, k = o.k, bw = (L ? 66 : 78) * k;
    g.save();
    g.beginPath();
    g.rect(L ? x - 70 : x - 6, y - h / 2, 76, h);
    g.clip();
    const n = Math.ceil(h / 2 / o.px / o.small), v0 = Math.round(val / o.small) * o.small;
    for (let i = -n; i <= n; i++) {
      const m = v0 + i * o.small, yy = y - (m - val) * o.px;
      if (m < 0) continue;
      const a = 1 - Math.pow(Math.abs(yy - y) / (h / 2), 3);
      if (a <= 0 || Math.abs(yy - y) < 15 * k) continue;
      g.globalAlpha = a * 0.9;
      const main = m % o.big === 0;
      this.stroke(PAPER, 1.2, (c) => (c.moveTo(x, yy), c.lineTo(x + dir * (main ? 11 : 6), yy)));
      if (main) this.text(L ? String(m) : m >= 10000 ? `${(m / 1000).toFixed(1)}k` : String(m), x + dir * 17, yy, 14 * k, PAPER, L ? 'right' : 'left', 500);
    }
    g.globalAlpha = 1;
    if (L) {
      // the speeds that matter: stall (red), take-off or landing (blue)
      const mark = (kts, color) => {
        const yy = y - (kts - val) * o.px;
        if (Math.abs(yy - y) < h / 2) this.stroke(color, 3, (c) => (c.moveTo(x + 3, yy), c.lineTo(x - 9, yy)));
      };
      const ys = y - (o.spec.stall - val) * o.px;
      if (!o.flight.hover && ys < y + h / 2) (g.fillStyle = 'rgba(255,93,75,0.55)'), g.fillRect(x - 1, ys, 4, y + h / 2 - ys);
      if (!o.flight.hover) mark(o.flight.onGround ? o.spec.rotate : o.spec.approach, GUIDE);
    }
    g.restore();
    const bx = L ? x - bw + 4 : x - 4;
    g.fillStyle = INK + '0.62)';
    g.beginPath();
    g.roundRect(bx, y - 15 * k, bw, 30 * k, 4);
    g.fill();
    this.text(Math.round(val).toLocaleString('en-US'), L ? x - 5 : x + bw - 13 * k, y + 1, 25 * k, L && val < o.spec.stall && !o.flight.onGround && !o.flight.hover ? RED : '#fff', 'right', 700, false);
    const cap = (t, yy, c = PAPER, w = 500) => this.text(t, L ? x : x + 2, yy, 14 * k, c, L ? 'right' : 'left', w);
    if (L) {
      cap(o.unit, y - h / 2 - 13 * k, 'rgba(241,245,247,0.75)');
      const mach = o.flight.speed / 661;
      if (mach > 0.75) cap(`M ${mach.toFixed(2)}`, y + h / 2 + 14 * k);
      if (Math.abs(o.flight.g) > 1.7) cap(`${o.flight.g.toFixed(1)} g`, y + h / 2 + (mach > 0.75 ? 32 : 14) * k, o.flight.g > 7 ? AMBER : PAPER);
    } else {
      cap(o.unit, y - h / 2 - 13 * k, 'rgba(241,245,247,0.75)');
      if (o.agl * 3.281 < 2500) cap(`${Math.max(0, Math.round((o.agl * 3.281) / 5) * 5)} ${innerWidth < 760 || innerHeight < 520 ? 'agl' : 'above ground'}`, y + h / 2 + 14 * k, o.agl < 60 ? AMBER : PAPER);
      const vs = clamp(o.vs / 6000, -1, 1) * h * 0.42;
      if (Math.abs(vs) > 2) this.stroke(Math.abs(o.vs) > 4500 && o.agl < 400 && o.vs < 0 ? RED : GUIDE, 3, (c) => (c.moveTo(x + 73 * k, y), c.lineTo(x + 73 * k, y - vs)));
    }
  }

  // where the plane is really going (the round mark), where the nose points (the cross)
  project(p, camera) {
    v.copy(p).project(camera);
    const behind = v.z > 1;
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, behind };
  }
  path(W, H, f, s, k) {
    const cam = s.camera, far = 4000, d = new THREE.Vector3();
    if (s.view === 'cockpit') {
      // the pitch ladder, like in a fighter's glass
      const g = this.g, fov = (cam.fov * Math.PI) / 180, R = H / 2 / Math.tan(fov / 2);
      const fw = f.forward(d), pitch = Math.asin(clamp(fw.y, -1, 1)), bank = f.bank;
      const look = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      if (look.dot(f.forward(v)) > 0.9) {
        g.save();
        const c0 = this.project(new THREE.Vector3().copy(cam.position).addScaledVector(f.forward(d), far), cam);
        g.translate(c0.x, c0.y);
        g.rotate(bank);
        g.beginPath();
        g.rect(-190 * k, -H * 0.27, 380 * k, H * 0.5);
        g.clip();
        for (let a = -90; a <= 90; a += 10) {
          const y = -Math.tan(clamp((a * Math.PI) / 180 - pitch, -1.2, 1.2)) * R;
          if (Math.abs(y) > H * 0.3) continue;
          const w = a ? 74 * k : 170 * k, gap = a ? 34 * k : 46 * k;
          g.setLineDash(a < 0 ? [7, 6] : []);
          this.stroke('rgba(143,227,238,0.85)', a ? 1.4 : 1.8, (c) => {
            for (const q of [-1, 1]) c.moveTo(q * gap, y), c.lineTo(q * w, y), a && c.lineTo(q * w, y + (a > 0 ? 7 : -7));
          });
          g.setLineDash([]);
          if (a) this.text(String(Math.abs(a)), w + 14, y, 12 * k, GUIDE, 'center', 500), this.text(String(Math.abs(a)), -w - 14, y, 12 * k, GUIDE, 'center', 500);
        }
        g.restore();
      }
    }
    const nose = this.project(d.copy(f.pos).addScaledVector(f.forward(v), far), cam);
    if (!nose.behind && s.view !== 'free') {
      this.stroke('rgba(241,245,247,0.9)', 1.6, (c) => {
        c.moveTo(nose.x - 13, nose.y); c.lineTo(nose.x - 5, nose.y); c.moveTo(nose.x + 5, nose.y); c.lineTo(nose.x + 13, nose.y); c.moveTo(nose.x, nose.y - 9); c.lineTo(nose.x, nose.y - 4);
      });
    }
    if (f.vel.lengthSq() > 100 && s.view !== 'free') {
      const a = this.project(d.copy(f.pos).addScaledVector(v.copy(f.vel).add(f.wind).normalize(), far), cam);
      if (!a.behind && Math.hypot(a.x - nose.x, a.y - nose.y) > 7) this.stroke(GUIDE, 1.5, (c) => (c.arc(a.x, a.y, 5, 0, 7), c.moveTo(a.x - 5, a.y), c.lineTo(a.x - 13, a.y), c.moveTo(a.x + 5, a.y), c.lineTo(a.x + 13, a.y)));
    }
  }

  target(W, H, s, k) {
    const t = s.target, f = s.flight, g = this.g, d = Math.hypot(t.x - f.pos.x, t.y - f.pos.y, t.z - f.pos.z);
    const p = this.project(new THREE.Vector3(t.x, t.y, t.z), s.camera), m = 46, color = t.guide ? GUIDE : AMBER;
    let { x, y } = p;
    const out = p.behind || x < m || x > W - m || y < 80 || y > H - 60;
    if (out) {
      let dx = x - W / 2, dy = y - H / 2;
      if (p.behind) (dx = -dx), (dy = Math.abs(dy) + 40);
      const low = dy > 0 && s.advice && s.view !== 'cockpit' ? 186 : 90; // (not behind the landing helper)
      const q = Math.min((W / 2 - m) / Math.max(1, Math.abs(dx)), (H / 2 - low) / Math.max(1, Math.abs(dy)));
      x = W / 2 + dx * q;
      y = H / 2 + dy * q;
      g.save();
      g.translate(x, y);
      g.rotate(Math.atan2(dy, dx));
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(20, 0);
      g.lineTo(10, -7);
      g.lineTo(10, 7);
      g.fill();
      g.restore();
    }
    g.save();
    g.translate(x, y);
    g.rotate(Math.PI / 4);
    g.strokeStyle = INK + '0.5)';
    g.lineWidth = 4;
    g.strokeRect(-6, -6, 12, 12);
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.strokeRect(-6, -6, 12, 12);
    g.restore();
    const right = x > W - 130, tx = right ? x - 18 : x + 18, al = right ? 'right' : 'left';
    this.text(t.label, tx, y - 7 * k, 15 * k, PAPER, al, 600);
    this.text(d > 950 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 10) * 10} m`, tx, y + 9 * k, 14 * k, color, al, 600);
  }
  name(W, H, n, camera) {
    const p = this.project(n.pos, camera);
    if (p.behind || p.x < 0 || p.x > W || p.y < 0 || p.y > H) return;
    this.text(n.name, p.x, p.y - 26, 15, n.color, 'center', 600);
    this.text(n.info, p.x, p.y - 11, 12.5, 'rgba(241,245,247,0.85)', 'center', 500);
  }

  // practice targets: a small box around each, and where a bomb would land
  arms(W, H, s, k) {
    const a = s.arms, f = s.flight, first = a.near.reduce((m, t) => (!m || t.pos.distanceToSquared(f.pos) < m.pos.distanceToSquared(f.pos) ? t : m), null);
    for (const t of a.near) {
      const p = this.project(t.pos, s.camera);
      if (p.behind || p.x < -40 || p.x > W + 40 || p.y < -40 || p.y > H + 40) continue;
      const d = t.pos.distanceTo(f.pos), r = Math.max(9, Math.min(60, (t.size * H) / Math.max(60, t.pos.distanceTo(s.camera.position)))), c = 'rgba(255,165,60,0.8)';
      this.stroke(c, 1.4, (g) => {
        const e = r * 0.45;
        for (const x of [-1, 1]) for (const y of [-1, 1]) g.moveTo(p.x + x * r, p.y + y * (r - e)), g.lineTo(p.x + x * r, p.y + y * r), g.lineTo(p.x + x * (r - e), p.y + y * r);
      });
      const label = d > 950 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m';
      // (how far: only for one of them, or it's a pile of numbers)
      if (t === first) this.text(label, p.x, p.y + r + 11 * k, 13 * k, c, 'center', 600);
    }
    if (!a.aim || !a.near.length) return;
    const p = this.project(a.aim.p, s.camera), c = a.aim.ok ? GUIDE : AMBER, edge = H < 520 ? H - 92 : W < 520 ? H - 340 : H - 150, // (above the buttons)
      y = Math.min(edge, p.y), low = p.behind || p.y > edge, x = p.behind ? W / 2 : low ? clamp(p.x, W * 0.36, W * 0.64) : clamp(p.x, 60, W - 60);
    if (!low) this.stroke(c, 2, (g) => (g.moveTo(x + 8, y), g.arc(x, y, 8, 0, 7), g.moveTo(x - 1, y), g.lineTo(x + 1, y)));
    else this.stroke(c, 2.2, (g) => (g.moveTo(x - 9, edge - 10), g.lineTo(x, edge - 1), g.lineTo(x + 9, edge - 10)));
    this.text(a.aim.ok ? 'DROP' : low ? a.below || 'Bombs land below' : '', x, low ? edge - 25 : y - 22, (a.aim.ok ? 20 : 15) * k, c, 'center', 700);
  }

  // hovering: seen from above. The line is where it drifts, the mark is where to come down
  hover(W, H, f, s, k, small) {
    const g = this.g, R = 47 * k, map = matchMedia('(pointer: coarse)').matches ? 0 : H < 561 ? 128 : W < 761 ? 132 : 196, tall = !map && W < 520 && H > W, x = map ? 22 + map + 18 + R : tall ? 34 + R : W / 2, y = map ? H - 22 - R : tall ? H - 204 - R : H - 66, // (next to the small map)
      h = f.hover, m = s.hoverMark, S = R / 48; // (48 m to the edge)
    g.fillStyle = INK + '0.55)';
    g.beginPath();
    g.arc(x, y, R, 0, 7);
    g.fill();
    g.strokeStyle = 'rgba(241,245,247,0.35)';
    g.lineWidth = 1.2;
    for (const q of [1, 0.5]) g.beginPath(), g.arc(x, y, R * q, 0, 7), g.stroke();
    const c = Math.cos(f.hdg), n = Math.sin(f.hdg);
    if (!m.none) {
      const dx = m.x - f.pos.x, dz = m.z - f.pos.z, rx = dx * c + dz * n, ry = -(dx * n - dz * c), d = Math.hypot(rx, ry), q = Math.min(1, (R / S) / Math.max(0.1, d)), on = d < 4, a = on ? GUIDE : AMBER;
      g.fillStyle = a;
      g.strokeStyle = a;
      g.lineWidth = 2.2;
      g.beginPath();
      if (q < 1) g.arc(x + rx * S * q, y + ry * S * q, 5 * k, 0, 7), g.fill();
      else g.arc(x + rx * S, y + ry * S, 8 * k, 0, 7), g.stroke();
      this.text(d > 950 ? (d / 1000).toFixed(1) + ' km' : `${d < 20 ? d.toFixed(0) : Math.round(d / 5) * 5} m`, x + R + 12 * k, y - 27 * k, 17 * k, a, 'left', 700);
    }
    // the machine, and which way it goes
    this.stroke(PAPER, 2.2, (p) => (p.moveTo(x, y - 9 * k), p.lineTo(x, y + 9 * k), p.moveTo(x - 7 * k, y - 1), p.lineTo(x + 7 * k, y - 1), p.moveTo(x - 4 * k, y + 8 * k), p.lineTo(x + 4 * k, y + 8 * k)));
    const vx = h.r * 2.6 * S, vy = -h.v * 2.6 * S, l = Math.hypot(vx, vy);
    if (l > 2) { const q = Math.min(1, R / l); this.stroke(GUIDE, 2.6, (p) => (p.moveTo(x, y), p.lineTo(x + vx * q, y + vy * q))); }
    const up = Math.round(h.up * 10) / 10;
    this.text(`${Math.max(0, f.height).toFixed(f.height < 10 ? 1 : 0)} m`, x + R + 12 * k, y - (Math.abs(up) > 0.3 ? 8 * k : 0), 19 * k, PAPER, 'left', 700);
    if (Math.abs(up) > 0.3) this.text(`${up > 0 ? 'up' : 'down'} ${Math.abs(up).toFixed(1)}`, x + R + 12 * k, y + 11 * k, 14.5 * k, up < -4 && f.height < 25 ? RED : GUIDE, 'left', 600);
  }

  // the landing helper: one thing to do, and a little picture of where the way down is
  advice(W, H, s, k, small) {
    const a = s.advice, g = this.g, pic = a.x !== undefined, S = pic ? 64 * k : 0, color = a.good ? GUIDE : AMBER;
    const y = s.view === 'cockpit' ? H * 0.2 + 8 : small ? (W > H ? H - 74 : H - 274) : H - 112;
    g.font = `700 ${27 * k}px ${FONT}`;
    let w = g.measureText(a.main).width;
    g.font = `500 ${17 * k}px ${FONT}`;
    w = Math.max(w, g.measureText(a.sub).width);
    const pad = 16 * k, gap = pic ? 15 * k : 0, bw = pad * 2 + S + gap + w, bh = (pic ? 80 : 64) * k, x = W / 2 - bw / 2;
    g.fillStyle = INK + '0.62)';
    g.beginPath();
    g.roundRect(x, y - bh / 2, bw, bh, 7);
    g.fill();
    if (pic) {
      const cx = x + pad + S / 2, R = S / 2;
      g.strokeStyle = 'rgba(241,245,247,0.32)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.rect(cx - R, y - R, S, S);
      g.moveTo(cx - R, y), g.lineTo(cx + R, y), g.moveTo(cx, y - R), g.lineTo(cx, y + R);
      g.stroke();
      // you're in the middle; the blue frame is the way down: fly towards it
      const fx = cx + a.x * R * 0.72, fy = y - a.y * R * 0.72, q = 10 * k;
      this.stroke(PAPER, 1.8, (c) => (c.moveTo(cx - 7 * k, y), c.lineTo(cx + 7 * k, y), c.moveTo(cx, y - 5 * k), c.lineTo(cx, y)));
      g.strokeStyle = color;
      g.lineWidth = 2.6;
      g.strokeRect(fx - q, fy - q * 0.75, q * 2, q * 1.5);
    }
    const tx = x + pad + S + gap;
    this.text(a.main, tx, y - 11 * k, 27 * k, color, 'left', 700, false);
    this.text(a.sub, tx, y + 15 * k, 17 * k, PAPER, 'left', 500, false);
  }

  warnings(dt, W, H, f, s, k) {
    this.warnT += dt;
    const w = s.warning;
    if (!w) return;
    const on = this.warnT % 0.5 < 0.33;
    if (!on) return;
    const y = H * 0.3, g = this.g, c = w === 'PULL UP' || w === 'STALL' ? RED : AMBER;
    g.font = `700 ${28 * k}px ${FONT}`;
    const tw = g.measureText(w).width + 34;
    g.fillStyle = INK + '0.55)';
    g.beginPath();
    g.roundRect(W / 2 - tw / 2, y - 20 * k, tw, 40 * k, 5);
    g.fill();
    g.strokeStyle = c;
    g.lineWidth = 2;
    g.stroke();
    this.text(w, W / 2, y + 1, 28 * k, c, 'center', 700, false);
  }
}
