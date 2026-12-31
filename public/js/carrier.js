// The aircraft carrier: a runway of 240 meters out at sea. Four cables across the deck catch planes
// with a hook, and a catapult throws them off the bow again. (Where it is and the shape of its deck
// are in worlddata.js, so the ground knows about it too.)
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { CARRIER as C, DECK, onShip, rad } from './worlddata.js';
import { addSunShadow } from './materials.js';
import { part, box, pipe } from './weapons.js';
import { light } from './atmosphere.js';
import { KTS } from './flight.js';

const D = C.elev, GREY = '#6d767d', PALE = '#8b949a', DARK = '#3a4046', BLACK = '#17191c', RUST = '#5b2a24', WHITE = '#d9dddf';
export const WIRES = [62, 74, 86, 98]; // meters along the landing deck
const CAT = { v: 8, from: 62, to: 160 }; // the catapult: how far right of the middle, and from where to where
const HOOK = 76; // how long the cable lets you run out
const X0 = -170, Y0 = -42.5, W = 340, H = 85; // (the deck picture, in ship meters)

// ---------- the hull: slices from the back to the bow, wider towards the top ----------
function hull() {
  // [u, half width at the water, half width at the top]
  const S = [[-160, 13, 20], [-154, 16.5, 21], [-120, 19.5, 21.5], [-40, 20.4, 22], [40, 20.4, 22], [86, 18, 20.5], [118, 12.5, 17.5], [140, 7, 15], [153, 2.6, 13], [162, 0.4, 11.5]];
  const Y = [-4, 0.4, 1.5, 6, 11.5, 16.7], ink = [RUST, RUST, BLACK, GREY, GREY, GREY].map((c) => new THREE.Color(c)), P = [], K = [];
  const at = ([u, a, b], j, side) => {
    const t = Math.max(0, Y[j] - 1.5) / 15.2, w = a + (b - a) * t * t * (u > 80 ? 1 : Math.sqrt(t)), rake = u > 150 ? (t - 0.7) * 8 : 0; // (the bow leans forward)
    return [side * w, Y[j], -(u + rake)];
  };
  const quad = (a, b, c, d, j) => {
    for (const p of [a, b, c, a, c, d]) P.push(...p), K.push(...ink[j].toArray());
  };
  for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < Y.length - 1; j++) {
    quad(at(S[i], j, 1), at(S[i + 1], j, 1), at(S[i + 1], j + 1, 1), at(S[i], j + 1, 1), j ? j + 1 : 0);
    quad(at(S[i + 1], j, -1), at(S[i], j, -1), at(S[i], j + 1, -1), at(S[i + 1], j + 1, -1), j ? j + 1 : 0);
  }
  for (const [s, d] of [[S[0], 1], [S[S.length - 1], -1]]) for (let j = 0; j < Y.length - 1; j++) quad(at(s, j, -d), at(s, j, d), at(s, j + 1, d), at(s, j + 1, -d), j ? j + 1 : 0);
  return shape(P, K);
}
function shape(P, K) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
  g.computeVertexNormals();
  return g;
}
// a wall around the deck's outline from y0 (pulled in by k) up to y1
function skirt(y0, y1, k, color) {
  const P = [], K = [], c = new THREE.Color(color).toArray(), n = DECK.length;
  DECK.forEach(([v, u], i) => {
    const [v2, u2] = DECK[(i + 1) % n], a = [v * k, y0, -u * (k + (1 - k) * 0.8)], b = [v2 * k, y0, -u2 * (k + (1 - k) * 0.8)], t = [v, y1, -u], t2 = [v2, y1, -u2];
    for (const p of [a, b, t2, a, t2, t]) P.push(...p), K.push(...c);
  });
  return shape(P, K);
}

// ---------- the island (the tower), masts, radars and all the small things ----------
const ISLAND = [[32, 40, 11, 40, 0, 11], [32.4, 43, 9, 27, 11, 17.5], [32, 47, 11.5, 13, 17.5, 21.5], [32.5, 34, 6, 9, 17.5, 27]]; // [v, -u, wide, long, from, to]
function fittings() {
  const l = [], B = (v, u, w, h, len, c, y = 0, ry = 0) => l.push(part(box(w, h, len), c, v, D + y + h / 2, -u, ry));
  for (const [v, z, w, d, a, b] of ISLAND) B(v, -z, w, b - a, d, PALE, a);
  // rows of windows, and the wide ones of the bridge
  for (const y of [4.2, 8.2]) for (let u = -57; u < -34; u += 3.4) for (const s of [-1, 1]) B(32 + s * 5.5, u, 0.12, 0.9, 1, BLACK, y);
  B(32, -47, 11.9, 1.6, 13.4, BLACK, 18.9);
  B(32.4, -43, 9.3, 1.3, 27.3, BLACK, 14.6);
  B(32, -47, 13.5, 0.4, 15, DARK, 21.5);
  B(32, -40, 12.6, 0.35, 41.5, DARK, 11);
  B(32.5, -34, 6.6, 1.6, 9.6, BLACK, 25.6); // the top of the funnel
  // the mast
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) l.push(part(pipe(0.12, 0.28, 22, 6), PALE, 32.5 + a * 1.1, D + 32, 44 + b * 1.1, 0, b * -0.035, a * 0.035));
  for (let k = 0; k < 6; k++) B(32.5, -44, 2.3 - k * 0.2, 0.18, 2.3 - k * 0.2, DARK, 23.5 + k * 3.2);
  B(32.5, -44, 13, 0.3, 0.4, PALE, 35);
  B(32.5, -44, 9, 0.25, 0.35, PALE, 39);
  for (const v of [26.6, 29, 36, 38.4]) l.push(part(pipe(0.05, 0.08, 4.4, 5), DARK, v, D + 37, 44));
  for (const [v, u, y, r] of [[28, -28, 13, 1.7], [36, -56, 13.2, 1.7], [36.5, -52, 23.4, 1.2], [27.6, -52, 23.2, 1]]) l.push(part(new THREE.SphereGeometry(r, 16, 12), WHITE, v, D + y, -u)), l.push(part(pipe(r * 0.6, r * 0.8, r * 1.2, 10), PALE, v, D + y - r, -u));
  // walkways and boats below the edge of the deck
  for (let u = -120; u < 60; u += 9) B(38.6, u, 2.2, 0.25, 6.5, DARK, -3.2), B(-39 + Math.max(0, -u - 30) * 0.17, u, 2.4, 0.25, 6.5, DARK, -3.2);
  for (let u = -112; u < 50; u += 7) l.push(part(pipe(0.55, 0.55, 1.7, 10), WHITE, 39.2, D - 2.3, -u, 0, Math.PI / 2));
  for (const [v, u] of [[-24, -138], [30, 98], [-28, 98], [33, -138]]) {
    // small platforms with a white dome on them
    B(v, u, 9, 1.2, 12, GREY, -4.6);
    l.push(part(pipe(1, 1.2, 2.2, 12), PALE, v * 1.03, D - 2.2, -u), part(new THREE.SphereGeometry(1, 14, 10), WHITE, v * 1.03, D - 1, -u));
  }
  // the openings of the lifts in the side of the ship
  for (const u of [-96, 12, 52]) B(37.4, u, 0.9, 5.6, 16, BLACK, -8.6);
  // the shields behind the catapults, standing up behind yours
  l.push(part(box(12, 0.28, 5), '#53595e', CAT.v, D + 2, -(CAT.from - 14.5), 0, 0.9));
  for (const x of [-4, 0, 4]) l.push(part(box(0.3, 0.3, 4.4), DARK, CAT.v + x, D + 1.3, -(CAT.from - 16.6), 0, -0.6));
  // yellow tractors, a crane, a fork lift
  for (const [v, u, a] of [[23, -72, 0.4], [24.5, -8, -0.3], [31, 78, 1.2], [21, -128, 2]]) {
    l.push(part(box(1.7, 0.8, 3), '#c99a1c', v, D + 0.85, -u, a), part(box(1.4, 0.7, 0.9), DARK, v, D + 1.4, -u, a));
    for (const [x, z] of [[-0.85, -1], [0.85, -1], [-0.85, 1], [0.85, 1]]) l.push(part(pipe(0.38, 0.38, 0.3, 10), BLACK, v + x * Math.cos(a) + z * Math.sin(a), D + 0.4, -u - x * Math.sin(a) + z * Math.cos(a), a, 0, Math.PI / 2));
  }
  B(30, -4, 3, 2.4, 7, '#c99a1c', 0.7);
  B(30, -4, 0.8, 0.8, 12, '#c99a1c', 4.2);
  B(30, -7, 1.6, 3, 2, '#c99a1c', 2);
  // the crew, everyone in the colour of their job
  const crew = [[-1.5, 70, '#b8961a'], [17, 72, '#33683a'], [18, 60, '#33683a'], [-0.5, 52, '#b8961a'], [18, 90, '#b8b8b4'], [22, -20, '#6b3f86'], [23.5, -21, '#3f5f9a'], [21, -66, '#8a5a2c'], [20, -98, '#a5372c'], [22, 12, '#3f5f9a'], [21, 34, '#8a5a2c'], [-31, -60, '#d8d8d2'], [-32.5, -61, '#d8d8d2'], [23, -40, '#c9a61c'], [25, 60, '#6b3f86']];
  for (const [v, u, c] of crew) {
    const a = u * 1.7, X = (x, z = 0) => v + x * Math.cos(a) + z * Math.sin(a), Z = (x, z = 0) => -u - x * Math.sin(a) + z * Math.cos(a);
    for (const s of [-1, 1]) l.push(part(pipe(0.095, 0.075, 0.86, 7), '#252b34', X(s * 0.1), D + 0.43, Z(s * 0.1)), part(pipe(0.06, 0.045, 0.6, 6), c, X(s * 0.25), D + 1.09, Z(s * 0.25), a, 0, s * 0.12));
    l.push(part(pipe(0.2, 0.15, 0.46, 10).scale(1, 1, 0.62), c, X(0), D + 1.1, Z(0), a), part(new THREE.SphereGeometry(0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.12, 0.55, 0.62), c, X(0), D + 1.33, Z(0), a), part(pipe(0.06, 0.07, 0.12, 8), '#a87a5c', X(0), D + 1.47, Z(0), a), part(new THREE.SphereGeometry(0.115, 10, 8).scale(1, 1.2, 1), '#a87a5c', X(0), D + 1.6, Z(0), a), part(new THREE.SphereGeometry(0.135, 10, 6, 0, Math.PI * 2, 0, 1.7).scale(1, 1.1, 1.08), c, X(0), D + 1.63, Z(0, 0.015), a), part(box(0.2, 0.06, 0.06), BLACK, X(0, -0.11), D + 1.63, Z(0, -0.11), a));
  }
  // the landing lights stand on their own platform on the left
  B(-38.5, -40, 5, 0.6, 9, GREY, -1.2);
  B(-38.5, -40, 1, 2.6, 0.5, DARK, -0.6);
  return l;
}

// ---------- the paint on the deck ----------
function deckPicture(big) {
  const c = document.createElement('canvas'), s = (c.width = big ? 4096 : 2048) / W, g = c.getContext('2d');
  c.height = Math.round(H * s);
  // draw in ship meters: x along the ship, y to the right
  g.scale(s, s);
  g.translate(-X0, -Y0);
  g.fillStyle = '#292c2f';
  g.fillRect(X0, Y0, W, H);
  let k = 7;
  const r = () => (k = (k * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) {
    // worn and oily patches, long ones along the ship
    g.fillStyle = r() < 0.55 ? `rgba(16,17,19,${0.03 + r() * 0.09})` : `rgba(120,122,120,${0.02 + r() * 0.05})`;
    const x = X0 + r() * W, y = Y0 + r() * H, w = 1 + r() * r() * 26, h = 0.4 + r() * 2.4;
    g.beginPath();
    g.ellipse(x, y, w, h, (r() - 0.5) * 0.12, 0, 7);
    g.fill();
  }
  g.strokeStyle = 'rgba(12,13,15,0.4)';
  g.lineWidth = 0.09;
  g.beginPath();
  for (let u = X0; u < 170; u += 7) g.moveTo(u, Y0), g.lineTo(u, -Y0);
  for (let v = -42; v < 43; v += 7) g.moveTo(X0, v), g.lineTo(170, v);
  g.stroke();
  const line = (pts, w, col, dash = []) => {
    g.strokeStyle = col;
    g.lineWidth = w;
    g.setLineDash(dash);
    g.beginPath();
    pts.forEach(([u, v], i) => (i ? g.lineTo(u, v) : g.moveTo(u, v)));
    g.stroke();
    g.setLineDash([]);
  };
  const PAINT = '#c9ccc9', YELLOW = '#c79a2a';
  // the landing deck: turned to the left
  g.save();
  g.translate(C.start[1], C.start[0]);
  g.rotate(-rad(C.turn));
  const L = C.len, half = C.wid / 2;
  for (let i = 0; i < 420; i++) {
    // rubber where everybody lands
    const x = 52 + r() * r() * 120, y = (r() + r() - 1) * 5 + (r() < 0.5 ? -2.4 : 2.4);
    g.fillStyle = `rgba(8,8,9,${0.05 + r() * 0.13})`;
    g.fillRect(x, y, 6 + r() * 26, 0.14 + r() * 0.5);
  }
  for (const y of [-half, half]) line([[4, y], [L, y]], 0.8, PAINT);
  line([[4, 0], [L, 0]], 0.75, YELLOW, [9, 4.5]);
  line([[4, -half], [4, half]], 0.9, PAINT);
  for (let y = -half + 1.6; y < half; y += 3.2) line([[6.5, y], [17, y]], 0.9, PAINT);
  for (const x of WIRES) line([[x, -half - 1], [x, half + 1]], 0.34, 'rgba(8,8,9,0.85)');
  g.restore();
  // stay behind the red and white line
  const foul = [[-160, 24], [-120, 19], [-20, 4.6], [40, -4]];
  line(foul, 0.7, PAINT);
  line(foul, 0.7, '#a3352b', [2, 2]);
  // the catapults
  for (const [v, a, b] of [[CAT.v, CAT.from - 8, CAT.to], [-7.5, 66, CAT.to]]) {
    line([[a, v], [b, v]], 1.5, 'rgba(22,23,25,0.9)');
    line([[a, v], [b, v]], 0.22, '#6d6f70');
    for (const s of [-1, 1]) line([[a, v + s * 1.25], [b, v + s * 1.25]], 0.16, PAINT);
    line([[a - 8, v - 6], [a - 8, v + 6]], 0.5, YELLOW);
    g.fillStyle = 'rgba(10,10,11,0.35)';
    g.fillRect(a - 12, v - 5, 4, 10);
  }
  // the lifts, and boxes for the parked planes
  for (const [u, v] of [[-96, 30], [12, 30], [52, 28]]) {
    g.strokeStyle = PAINT;
    g.lineWidth = 0.35;
    g.strokeRect(u - 12, v - 8, 24, 15.5);
    g.fillStyle = 'rgba(120,124,126,0.12)';
    g.fillRect(u - 12, v - 8, 24, 15.5);
  }
  // the big number, readable from behind
  g.save();
  g.translate(128, 0.4);
  g.rotate(Math.PI / 2);
  g.fillStyle = PAINT;
  g.font = '700 15px "Arial Narrow", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.scale(1.15, 1.35);
  g.fillText(C.number, 0, 0.6);
  g.restore();
  // a yellow edge all around
  g.beginPath();
  DECK.forEach(([v, u], i) => (i ? g.lineTo(u, v) : g.moveTo(u, v)));
  g.closePath();
  g.strokeStyle = PAINT;
  g.lineWidth = 1.1;
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function sign(text, w, h, font) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  g.font = `700 ${c.height * font}px "Arial Narrow", Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#101214';
  g.fillText(text, 262, c.height / 2 + 12);
  g.fillStyle = '#e8ebec';
  g.fillText(text, 256, c.height / 2 + 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), addSunShadow(new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), { key: '-sign' }));
}

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export class Carrier {
  constructor(scenery, nightGlow, small) {
    const G = (this.group = new THREE.Group());
    G.position.set(C.x, 0, C.z);
    G.rotation.y = -rad(C.hdg);
    scenery.group.add(G);
    const mat = addSunShadow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08, side: THREE.DoubleSide }), { key: '-ship' });
    G.add(new THREE.Mesh(mergeGeometries([hull(), skirt(12.5, D - 3, 0.62, GREY), skirt(D - 3, D, 0.985, '#565e64'), ...fittings()]), mat));
    // the deck, with the shadow the island throws on it (worked out for every pixel from its boxes)
    const s = new THREE.Shape(DECK.map(([v, u]) => new THREE.Vector2(v, u))), top = new THREE.ShapeGeometry(s), P = top.attributes.position, U = top.attributes.uv;
    for (let i = 0; i < P.count; i++) U.setXY(i, (P.getY(i) - X0) / W, 1 - (P.getX(i) - Y0) / H);
    top.rotateX(-Math.PI / 2);
    this.sun = { value: new THREE.Vector3(0, 1, 0) };
    this.dark = { value: 0.3 };
    const boxes = [...ISLAND.map(([v, z, w, d, a, b]) => [v, z, w, d, a, b]), [32.5, 44, 1.6, 1.6, 21, 43], [32.5, 44, 13, 0.6, 34.6, 35.6]];
    this.deck = new THREE.Mesh(top, addSunShadow(new THREE.MeshStandardMaterial({ map: deckPicture(!small), roughness: 0.92, metalness: 0 }), {
      key: '-deck',
      uniforms: { uShipSun: this.sun, uShipDark: this.dark, uNightGlow: nightGlow },
      vertPars: 'varying vec3 vShip;\n', begin: 'vShip = position;\n',
      fragPars: `varying vec3 vShip; uniform vec3 uShipSun; uniform float uShipDark, uNightGlow;
        float jvBox( vec3 c, vec3 h ) { vec3 m = 1.0 / uShipSun, n = m * ( vShip - c ), k = abs( m ) * h, a = - n - k, b = - n + k; return smoothstep( 0.0, 0.9, min( min( b.x, b.y ), b.z ) - max( max( max( a.x, a.y ), a.z ), 0.0 ) ); }\n`,
      map: `float jvIn = 0.0;\n${boxes.map(([v, z, w, d, a, b]) => `jvIn = max( jvIn, jvBox( vec3( ${[v, (a + b) / 2, z].map((x) => x.toFixed(2)).join()} ), vec3( ${[w / 2, (b - a) / 2, d / 2].map((x) => x.toFixed(2)).join()} ) ) );`).join('\n')}
        diffuseColor.rgb *= mix( 1.0, uShipDark, jvIn );`,
      emissive: 'totalEmissiveRadiance += diffuseColor.rgb * uNightGlow * vec3( 1.0, 0.78, 0.5 ) * ( 0.1 + 0.9 * exp( - pow( length( ( vShip.xz - vec2( 20.0, 30.0 ) ) / vec2( 26.0, 70.0 ) ), 2.0 ) ) ) * 0.35;',
    }));
    this.deck.position.y = D;
    G.add(this.deck);
    // the number on the island and the name at the back
    for (const side of [-1, 1]) {
      const n = sign(C.number, 9, 6, 0.95);
      n.position.set(32 + side * 5.57, D + 6.2, 28);
      n.rotation.y = (side * Math.PI) / 2;
      G.add(n);
    }
    const name = sign(C.name.replace('HVS ', '').toUpperCase(), 22, 3.4, 0.8);
    name.position.set(0, 10.6, 160.35);
    G.add(name);
    // turning radars
    const dish = (w, h, y, v, u) => {
      const o = new THREE.Mesh(mergeGeometries([part(box(w, h, 0.5), DARK), part(box(w * 0.9, 0.16, 1.4), PALE, 0, -h * 0.3, 0.6), part(pipe(0.3, 0.4, h, 8), PALE, 0, -h * 0.7, 0.2)]), mat);
      o.position.set(v, D + y, -u);
      G.add(o);
      return o;
    };
    this.radars = [dish(8, 3, 25.4, 31.6, -49), dish(4.6, 1.3, 45.2, 32.5, -44)];

    // the cables: one lies across the deck at each spot; the one that caught you stretches
    const wire = new THREE.CylinderGeometry(0.045, 0.045, 1, 6).rotateX(Math.PI / 2), steel = addSunShadow(new THREE.MeshStandardMaterial({ color: 0x2a2c2f, roughness: 0.5, metalness: 0.6 }), { key: '-wire' });
    this.wires = WIRES.map((d) => {
      const m = new THREE.Mesh(wire, steel), [a, b] = [-1, 1].map((q) => this.strip(d, q * (C.wid / 2 + 1), new THREE.Vector3()));
      const pull = [0, 1].map(() => {
        const o = new THREE.Mesh(wire, steel);
        o.visible = false;
        scenery.group.add(o);
        return o;
      });
      span(m, a, b);
      scenery.group.add(m);
      return { m, a, b, pull };
    });
    this.caught = -1;
    this.last = -1e3;

    // what you can fly into
    const R = -rad(C.hdg), solid = (v, u, w, d, y) => scenery.solids.add(...C.at(u, v), R, w, d, y);
    solid(0, 0, 44, 316, D - 5);
    for (const [v, z, w, d, , b] of ISLAND) solid(v, -z, w, d, D + b);
    solid(32.5, -44, 3, 3, D + 44);
    // lights: the edge of the deck, the middle of the landing deck, the way down behind the ship
    const lamp = (x, y, z, c, size, blink = 0) => scenery.lamps.push([x, y, z, ...c, size, blink]);
    const edge = DECK.length;
    DECK.forEach(([v, u], i) => {
      const [v2, u2] = DECK[(i + 1) % edge], n = Math.max(1, Math.round(Math.hypot(v2 - v, u2 - u) / 14));
      for (let k = 0; k < n; k++) {
        const [x, z] = C.at(u + ((u2 - u) * k) / n, v + ((v2 - v) * k) / n);
        lamp(x, D + 0.3, z, [0.2, 0.45, 1], 0.55);
      }
    });
    for (let d = 6; d < C.len; d += 12) this.strip(d, 0, v1), lamp(v1.x, D + 0.2, v1.z, [1, 0.93, 0.78], 0.7), [-1, 1].forEach((q) => (this.strip(d, (q * C.wid) / 2, v1), lamp(v1.x, D + 0.2, v1.z, [1, 0.93, 0.78], 0.6)));
    for (let y = 2; y < 18; y += 2.4) this.strip(-5.4, 0, v1), lamp(v1.x, y, v1.z, [1, 0.12, 0.08], 0.9);
    const top1 = C.at(-44, 32.5);
    lamp(top1[0], D + 47, top1[1], [1, 0.1, 0.05], 2.4, 2);
    // the glide path lights, on the left
    const dir = C.runways[0];
    for (let k = 0; k < 4; k++) {
      const [x, z] = C.at(-40, -41 + k * 1.7);
      scenery.papis.push({ i: scenery.lamps.length, x, z, y: D + 2, dx: Math.sin(rad(dir.hdg)), dz: -Math.cos(rad(dir.hdg)), limit: 2.5 + k * 0.35 });
      lamp(x, D + 2, z, [1, 0.93, 0.78], 1.6);
    }
    // where the other planes stand
    scenery.gates[C.id] = [[-116, 28, 62], [-98, 29, 62], [-80, 29, 62], [2, 29, 118], [21, 29, 118], [40, 28, 118]].map(([u, v, turn]) => [...C.at(u, v), C.hdg - turn, 0]);
  }
  // a spot on the landing deck: d meters along it, q to the right
  strip(d, q, out) {
    const e = C.runways[0], h = rad(e.hdg), dx = Math.sin(h), dz = -Math.cos(h);
    return out.set(e.x0 + dx * d - dz * q, D + 0.07, e.z0 + dz * d + dx * q);
  }
  where(p) {
    const e = C.runways[0], h = rad(e.hdg), dx = Math.sin(h), dz = -Math.cos(h), x = p.x - e.x0, z = p.z - e.z0;
    return [x * dx + z * dz, x * -dz + z * dx, h];
  }
  // stand on the catapult, ready to go
  load(f) {
    this.free();
    f.park(...C.at(CAT.from, CAT.v), rad(C.hdg));
    const v = f.spec.rotate * 1.28 * KTS, L = CAT.to - CAT.from;
    f.cat = { left: L, a: (v * v) / (2 * L), go: false };
    this.steam = 0;
  }
  free() {
    if (this.caught >= 0) {
      const w = this.wires[this.caught];
      w.m.visible = true;
      for (const o of w.pull) o.visible = false;
    }
    this.caught = -1;
    this.last = -1e3;
  }

  update(dt, g, playing) {
    const f = g.flight, near = Math.hypot(g.camera.position.x - C.x, g.camera.position.z - C.z);
    this.radars[0].rotation.y += dt * 0.9;
    this.radars[1].rotation.y += dt * 1.7;
    // the sun, seen from the ship, and how dark its shadow is
    if (this.lit !== light.stamp) {
      this.lit = light.stamp;
      const s = light.sunE, a = light.ambient, up = Math.max(0.05, light.dir.y), sun = (s.y * up) / Math.PI;
      this.sun.value.copy(light.dir).applyAxisAngle(UP, rad(C.hdg));
      for (const k of 'xyz') if (Math.abs(this.sun.value[k]) < 1e-3) this.sun.value[k] = 1e-3;
      this.dark.value = light.dir.y < 0.04 ? 1 : (a.y * 1.1) / (a.y * 1.1 + sun);
    }
    if (!dt || near > 4000) return;
    // white steam along the track after a launch
    if (this.steam > 0 && g.puffs) {
      this.steam -= dt;
      const run = f.cat ? CAT.to - CAT.from - f.cat.left - 9 : CAT.to - CAT.from; // (only behind the plane)
      for (let k = 0; k < 2; k++) if (run > 0 && Math.random() < dt * 34) {
        const [x, z] = C.at(CAT.from + Math.random() * run, CAT.v + (Math.random() - 0.5));
        g.puffs.add(v1.set(x, D + 0.2, z), v2.set(1.5, 1.6 + Math.random() * 1.6, 0.6), { size: 0.5, grow: 1.5, life: 1.8 + Math.random(), color: [0.86, 0.88, 0.9], alpha: 0.34 * Math.min(1, this.steam), up: 0.8, drag: 0.6, floor: D });
      }
    }
    if (!playing) return;
    if (f.cat && f.cat.go) this.steam = 4;
    const [along, across, h] = this.where(f.pos), hook = along - g.model.kit.length * 0.28;
    if (this.caught >= 0) {
      if (!f.wire && !f.held) return this.free();
      // the cable runs out behind the plane
      const w = this.wires[this.caught];
      this.strip(Math.max(hook, WIRES[this.caught] + 0.3), across, v1).setY(D + 0.35);
      span(w.pull[0], w.a, v1);
      span(w.pull[1], v1, w.b);
      return;
    }
    if (f.onGround && !f.cat && !f.held && g.spec.deck && f.speed > 20 && Math.abs(across) < C.wid / 2 && Math.cos(f.heading - h) > 0.93 && onShip(f.pos.x, f.pos.z)) {
      const k = WIRES.findIndex((d) => this.last < d && hook >= d);
      if (k >= 0) {
        const v = f.speed * KTS, w = this.wires[k];
        f.wire = (v * v) / (2 * HOOK);
        this.caught = k;
        w.m.visible = false;
        for (const o of w.pull) o.visible = true;
        g.trap(k);
      }
    }
    this.last = hook;
  }
}
// lay a cable from a to b
function span(m, a, b) {
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.scale.set(1, 1, Math.max(0.01, a.distanceTo(b)));
  m.lookAt(b);
}
