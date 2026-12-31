// Effects around the plane: its shadow on the ground, trails from the wing tips, contrails high
// up, smoke from tyres and crashes, and explosions.
import * as THREE from 'three';
import { light } from './atmosphere.js';

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();

// ---------- drawn after the clouds ----------
// See-through things don't count for the air pass, so clouds behind them would be painted over them.
// What's close to the camera (layer 1) is drawn after the clouds instead: flames, propeller discs and
// your own trails. Things that are far away stay in the normal picture (layer 0), or they'd show
// through clouds in front of them.
const late = { tLate: { value: null }, uLate: { value: 0 } };
export const NEAR = 1500;
function patch(s) {
  Object.assign(s.uniforms, late);
  s.fragmentShader = 'uniform highp sampler2D tLate; uniform float uLate;\n' + s.fragmentShader.replace(/void main\(\)\s*\{/, '$&\nif ( uLate > 0.5 && gl_FragCoord.z > texelFetch( tLate, ivec2( gl_FragCoord.xy ), 0 ).r ) discard;\n');
}
export function afterClouds(material) {
  material.onBeforeCompile = patch;
  return material;
}
export function renderLate(renderer, scene, camera, target, depth) {
  const mask = camera.layers.mask, auto = renderer.autoClear, move = scene.matrixWorldAutoUpdate;
  camera.layers.set(1);
  late.tLate.value = depth;
  late.uLate.value = 1;
  renderer.autoClear = scene.matrixWorldAutoUpdate = false;
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.autoClear = auto;
  scene.matrixWorldAutoUpdate = move;
  late.tLate.value = null;
  late.uLate.value = 0;
  camera.layers.mask = mask;
}

// ---------- the plane's shadow ----------
// The plane is drawn as a black shape seen from the sun; that picture is laid over the ground
// where the sun would throw it. (Cheaper than a shadow map for the whole world, and as sharp.)
const GRID = 14;
export class PlaneShadow {
  constructor(renderer, scene, size = 512) {
    this.renderer = renderer;
    this.rt = new THREE.WebGLRenderTarget(size, size, { format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1000);
    this.black = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    this.scene = new THREE.Scene();
    this.scene.overrideMaterial = this.black;
    const g = new THREE.PlaneGeometry(1, 1, GRID, GRID);
    this.pos = g.attributes.position;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, side: THREE.DoubleSide,
      uniforms: { tShape: { value: this.rt.texture }, uDark: { value: 0.6 }, uNear: { value: 3 }, uSoft: { value: 0 } },
      // (lifted like the runways are, see LIFT in scenery.js, plus a little)
      vertexShader: 'uniform float uNear; varying vec2 vU; void main(){ vU = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); float d = distance( w.xyz, cameraPosition ); w.y += 0.09 + d * d / uNear * 3.4e-7; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying vec2 vU; uniform sampler2D tShape; uniform float uDark, uSoft; void main(){ vec2 e = smoothstep( vec2( 0.0 ), vec2( 0.04 ), vU ) * smoothstep( vec2( 0.0 ), vec2( 0.04 ), 1.0 - vU ); float a = textureLod( tShape, vU, uSoft ).r * 0.5; vec2 o = vec2( exp2( uSoft ) / 512.0 ); a += 0.125 * ( textureLod( tShape, vU + o, uSoft ).r + textureLod( tShape, vU - o, uSoft ).r + textureLod( tShape, vU + vec2( o.x, - o.y ), uSoft ).r + textureLod( tShape, vU + vec2( - o.x, o.y ), uSoft ).r ); gl_FragColor = vec4( 0.0, 0.0, 0.0, a * uDark * e.x * e.y ); }',
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
  }
  // model: the PlaneModel; ground(x, z): height
  update(model, ground, strength = 1, near = 3) {
    this.mesh.material.uniforms.uNear.value = near;
    const g = model.group, p = g.position, L = light.dir, m = this.mesh;
    const agl = p.y - Math.max(0, ground(p.x, p.z));
    m.visible = g.visible && strength > 0.01 && agl < 1500 && L.y > 0.05;
    if (!m.visible) return;
    const R = Math.max(model.kit.length, model.kit.span) * 0.62;
    // look at the plane from the sun
    const c = this.cam;
    c.left = c.bottom = -R;
    c.right = c.top = R;
    c.near = 1;
    c.far = R * 4 + 1;
    c.position.copy(p).addScaledVector(L, R * 2);
    c.up.set(0, 1, 0);
    c.lookAt(p);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    const r = this.renderer, parent = g.parent, hidden = [];
    g.traverse((o) => (o.isSprite || o.userData.noTrack) && o.visible && hidden.push(o) && (o.visible = false));
    this.scene.add(g);
    const old = r.getRenderTarget(), oldA = r.getClearAlpha(), oldC = r.getClearColor(new THREE.Color());
    r.setRenderTarget(this.rt);
    r.setClearColor(0x000000, 1);
    r.clear();
    const sm = r.shadowMap.enabled;
    r.shadowMap.enabled = false;
    r.render(this.scene, c);
    r.shadowMap.enabled = sm;
    r.setRenderTarget(old);
    r.setClearColor(oldC, oldA);
    parent.add(g);
    for (const o of hidden) o.visible = true;
    // lay it over the ground, along the sun's rays
    const ax = v1.setFromMatrixColumn(c.matrixWorld, 0), ay = v2.setFromMatrixColumn(c.matrixWorld, 1);
    let far = 0;
    for (let j = 0, k = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++, k++) {
      const u = (i / GRID - 0.5) * 2 * R, v = (0.5 - j / GRID) * 2 * R;
      v3.copy(p).addScaledVector(ax, u).addScaledVector(ay, v);
      let y = Math.max(0, ground(p.x, p.z)), x = 0, z = 0;
      for (let n = 0; n < 4; n++) {
        const t = (v3.y - y) / L.y;
        x = v3.x - L.x * t;
        z = v3.z - L.z * t;
        y = Math.max(0, ground(x, z));
      }
      this.pos.setXYZ(k, x - p.x, y - p.y, z - p.z);
      far = Math.max(far, Math.hypot(x - p.x, z - p.z));
    }
    this.pos.needsUpdate = true;
    m.position.copy(p);
    const dist = agl / L.y, texel = (2 * R) / 512;
    m.material.uniforms.uSoft.value = Math.max(0, Math.log2(Math.max(1, (dist * 0.0095) / texel)));
    m.material.uniforms.uDark.value = strength * (light.night ? 0.35 : 0.66) * (1 - Math.min(1, agl / 1500));
  }
}

// ---------- ribbons in the air (wing tip vortices, contrails) ----------
export class Ribbon {
  // own: your own plane's (close to the camera)
  constructor(scene, n, color = 0xffffff, own = false) {
    this.n = n;
    const g = (this.geo = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(n * 2), 1).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(color) } },
      vertexShader: 'attribute float alpha; varying float vA; varying float vS; void main(){ vA = alpha; vS = mod( float( gl_VertexID ), 2.0 ) * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: 'varying float vA; varying float vS; uniform vec3 uC; void main(){ gl_FragColor = vec4( uC, vA * ( 1.0 - vS * vS ) ); }',
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    if (own) afterClouds(this.mesh.material), this.mesh.layers.set(1);
    this.pts = [];
    this.off = new THREE.Vector3();
    scene.add(this.mesh);
  }
  // p: where the ribbon starts now, strength 0..1, width at the start, how fast it widens (m/s), life in s
  update(dt, p, strength, w0, grow, life, camera, step = 0) {
    const pts = this.pts, last = pts[0];
    if (last && last.p.distanceTo(p) > 900) pts.length = 0;
    if (!pts.length || pts.length < 2 || pts[1].p.distanceTo(p) > step) pts.unshift({ p: p.clone(), s: strength, t: 0 });
    else pts[0].p.copy(p), (pts[0].s = strength), (pts[0].t = 0);
    if (pts.length > this.n) pts.pop();
    let any = 0;
    for (const q of pts) (q.t += dt), (any = Math.max(any, q.s * (1 - q.t / life)));
    this.mesh.visible = any > 0.01;
    if (!this.mesh.visible) return;
    const pos = this.geo.attributes.position, al = this.geo.attributes.alpha;
    this.mesh.position.copy(p);
    for (let i = 0; i < this.n; i++) {
      const q = pts[Math.min(i, pts.length - 1)], a = pts[Math.max(0, Math.min(i, pts.length - 1) - 1)], b = pts[Math.min(i + 1, pts.length - 1)];
      v1.copy(a.p).sub(b.p);
      v2.copy(camera.position).sub(q.p);
      v1.cross(v2).normalize().multiplyScalar(w0 + q.t * grow);
      v3.copy(q.p).sub(p);
      pos.setXYZ(i * 2, v3.x + v1.x, v3.y + v1.y, v3.z + v1.z);
      pos.setXYZ(i * 2 + 1, v3.x - v1.x, v3.y - v1.y, v3.z - v1.z);
      const f = i < pts.length - 1 ? Math.max(0, q.s * (1 - q.t / life)) * Math.min(1, i * 0.5 + 0.3) : 0;
      al.setX(i * 2, f);
      al.setX(i * 2 + 1, f);
    }
    pos.needsUpdate = al.needsUpdate = true;
  }
  clear() {
    this.pts.length = 0;
    this.mesh.visible = false;
  }
}

// ---------- burnt spots on the ground ----------
const SPOTS = 24, SG = 8, SV = (SG + 1) * (SG + 1);
export class Scars {
  constructor(scene) {
    const g = (this.geo = new THREE.BufferGeometry()), n = SPOTS * SV, uv = new Float32Array(n * 2), idx = [];
    for (let s = 0; s < SPOTS; s++) for (let j = 0; j <= SG; j++) for (let i = 0; i <= SG; i++) {
      const k = s * SV + j * (SG + 1) + i;
      uv.set([(i / SG) * 2 - 1, (j / SG) * 2 - 1], k * 2);
      if (i < SG && j < SG) idx.push(k, k + SG + 1, k + 1, k + 1, k + SG + 1, k + SG + 2);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); // seed, strength
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, side: THREE.DoubleSide,
      vertexShader: 'attribute vec2 aS; varying vec2 vU, vS; void main(){ vU = uv; vS = aS; vec4 w = modelMatrix * vec4( position, 1.0 ); float d = distance( w.xyz, cameraPosition ); w.y += 0.12 + d * d * 2.8e-7; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec2 vU, vS;
        float h( float x ) { return fract( sin( x * 91.7 + vS.x * 53.0 ) * 43758.5 ); }
        float n( float x, float m ) { float i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( h( mod( i, m ) ), h( mod( i + 1.0, m ) ), f ); }
        void main() {
          float r = length( vU ), a = ( atan( vU.y, vU.x ) / 6.2831853 + 0.5 );
          float e = 0.42 + 0.3 * n( a * 9.0, 9.0 ) + 0.26 * n( a * 31.0, 31.0 );
          float d = smoothstep( e, e * 0.3, r ) * 0.72 + smoothstep( 0.34, 0.16, r ) * 0.2;
          gl_FragColor = vec4( vec3( 0.014, 0.011, 0.009 ), d * vS.y );
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.list = [];
    this.next = 0;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  // a spot of R meters around p, lying on the ground
  add(p, R, ground) {
    const s = this.next, pos = this.geo.attributes.position, a = Math.random() * 6.28, c = Math.cos(a) * R, d = Math.sin(a) * R;
    this.next = (s + 1) % SPOTS;
    for (let j = 0, k = s * SV; j <= SG; j++) for (let i = 0; i <= SG; i++, k++) {
      const u = (i / SG) * 2 - 1, v = (j / SG) * 2 - 1, x = p.x + u * c - v * d, z = p.z + u * d + v * c;
      pos.setXYZ(k, x, ground(x, z), z);
    }
    pos.needsUpdate = true;
    this.list[s] = { t: 0, seed: Math.random() };
  }
  update(dt) {
    const at = this.geo.attributes.aS;
    let any = false;
    this.list.forEach((q, s) => {
      if (!q) return;
      q.t += dt;
      const k = Math.min(1, q.t * 5) * Math.min(1, (150 - q.t) / 20);
      any = true;
      if (k === q.k) return;
      q.k = k;
      for (let i = 0; i < SV; i++) at.setXY(s * SV + i, q.seed, Math.max(0, k));
      at.needsUpdate = true;
      if (q.t > 150) this.list[s] = null;
    });
    this.mesh.visible = any;
  }
  clear() {
    this.list.length = this.next = 0;
    this.geo.attributes.aS.array.fill(0);
    this.geo.attributes.aS.needsUpdate = true;
    this.mesh.visible = false;
  }
}

// soft blotches (random heights on a 32 x 32 grid, blended), made once: working them out for every
// dot of every puff of smoke is slow
export function blotches(cells = 32, size = 256) {
  const h = Float32Array.from({ length: cells * cells }, () => Math.random()), d = new Uint8Array(size * size), at = (x, y) => h[(y % cells) * cells + (x % cells)], ease = (t) => t * t * (3 - 2 * t);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i * cells) / size, y = (j * cells) / size, X = Math.floor(x), Y = Math.floor(y), u = ease(x - X), w = ease(y - Y);
    d[j * size + i] = 255 * ((at(X, Y) * (1 - u) + at(X + 1, Y) * u) * (1 - w) + (at(X, Y + 1) * (1 - u) + at(X + 1, Y + 1) * u) * w);
  }
  const t = new THREE.DataTexture(d, size, size, THREE.RedFormat);
  Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true });
  return t;
}

// ---------- puffs: smoke, dust, spray, fire ----------
const MAX = 1400;
export class Puffs {
  // clear: fades away right in front of the camera, so you can fly through it
  constructor(clear = false) {
    const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); // x y z size
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); // r g b alpha (negative alpha: glowing)
    this.c = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); // noise, height of the ground, how hot it still is
    g.setAttribute('aA', this.a);
    g.setAttribute('aB', this.b);
    g.setAttribute('aC', this.c);
    this.uSun = { value: new THREE.Vector3(1, 1, 1) };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: (this.u = { uSun: this.uSun, tDepth: { value: null }, uProj: { value: new THREE.Vector2() }, uHaze: { value: light.horizon }, tBlot: { value: blotches() } }),
      vertexShader: 'attribute vec4 aA, aB; attribute vec3 aC; varying vec2 vU; varying vec4 vB; varying float vC, vH, vT; varying vec2 vZ; void main(){ vU = position.xy; vB = aB; vC = aC.x; vT = aC.z; vH = ( aA.y - aC.y + dot( vec2( viewMatrix[ 1 ][ 0 ], viewMatrix[ 1 ][ 1 ] ), position.xy ) * aA.w ) / clamp( aA.w * 0.7, 0.3, 9.0 ); vec4 mv = viewMatrix * vec4( aA.xyz, 1.0 ); mv.xy += position.xy * aA.w; vZ = vec2( - mv.z, aA.w ); gl_Position = projectionMatrix * mv; }',
      fragmentShader: `varying vec2 vU; varying vec4 vB; varying float vC, vH, vT; varying vec2 vZ; uniform vec3 uSun, uHaze; uniform sampler2D tDepth, tBlot; uniform vec2 uProj;
        float n( vec2 p ) { return texture2D( tBlot, p / 32.0 ).r; }
        void main() {
          float r = length( vU ); if ( r > 1.0 ) discard;
          // what's in front of it hides it, softly
          float z = texelFetch( tDepth, ivec2( gl_FragCoord.xy ), 0 ).r * 2.0 - 1.0;
          float open = clamp( ( uProj.y / ( z + uProj.x ) - vZ.x ) / ( 0.2 + vZ.y * 0.2 ), 0.0, 1.0 );
          ${clear ? 'open *= smoothstep( 2.0, 16.0, vZ.x );' : ''}
          if ( open <= 0.0 ) discard;
          float air = exp( - vZ.x / 15000.0 );
          float q = n( vU * 2.4 + vC * 17.0 ) * 0.6 + n( vU * 5.0 - vC * 9.0 ) * 0.4;
          float d = smoothstep( 1.0, 0.15, r + ( q - 0.5 ) * 0.85 ) * smoothstep( 0.0, 1.0, vH + ( q - 0.5 ) * 0.5 ) * open; // (no hard edge where it meets the ground)
          if ( vB.a < 0.0 ) { gl_FragColor = vec4( vB.rgb * d * d * - vB.a * 9.0, d * - vB.a * 0.4 ); return; }
          float a = d * vB.a; vec3 c = vB.rgb * uSun * ( 0.62 + 0.4 * vU.y + 0.35 * q );
          // fire inside the smoke: bright in the middle, and it cools from the outside in
          if ( vT > 0.0 ) { float f = clamp( vT * 1.75 - r * 0.55 - ( 1.0 - q ) * 0.95, 0.0, 1.0 ); c = mix( c, mix( vec3( 1.5, 0.16, 0.012 ), vec3( 7.5, 3.1, 0.75 ), f * f ), smoothstep( 0.0, 0.3, f ) ); }
          gl_FragColor = vec4( mix( uHaze, c, air ) * a, a );
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.list = [];
    this.own = new THREE.Scene();
    this.own.add(this.mesh);
  }
  // drawn over the finished picture of the world (target), or the sky would be painted over the
  // smoke. depth: how far away everything in the picture is
  render(renderer, camera, target, depth) {
    if (!this.list.length) return;
    const e = camera.projectionMatrix.elements, auto = renderer.autoClear;
    this.u.tDepth.value = depth;
    this.u.uProj.value.set(e[10], e[14]);
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.render(this.own, camera);
    renderer.setRenderTarget(null);
    renderer.autoClear = auto;
  }
  // pop: how much it swells in the first moment (m); hot: glows for so many seconds; hold: stays
  // thick for longer
  add(p, v, { size = 1, grow = 2, life = 1.5, color = [0.8, 0.8, 0.8], alpha = 0.6, glow = false, drag = 1.2, up = 0.6, floor = p.y - 1.5, pop = 0, hot = 0, hold = false } = {}) {
    if (this.list.length >= MAX) this.list.shift();
    this.list.push({ p: p.clone(), v: v.clone(), size, grow, life, t: 0, color, alpha, glow, drag, up, floor, pop, hot, hold, k: Math.random() });
  }
  update(dt, camera) {
    const l = this.list;
    for (let i = l.length - 1; i >= 0; i--) {
      const q = l[i];
      q.t += dt;
      if (q.t > q.life) {
        l.splice(i, 1);
        continue;
      }
      q.v.multiplyScalar(Math.exp(-q.drag * dt));
      q.v.y += q.up * dt;
      q.p.addScaledVector(q.v, dt);
    }
    this.mesh.visible = l.length > 0;
    this.mesh.geometry.instanceCount = l.length;
    if (!l.length) return;
    this.uSun.value.copy(light.sunE).multiplyScalar(0.22 * Math.max(0.15, light.dir.y)).add(light.ambient);
    const cp = camera.position;
    l.sort((a, b) => b.p.distanceToSquared(cp) - a.p.distanceToSquared(cp));
    l.forEach((q, i) => {
      const f = q.t / q.life, a = q.alpha * Math.min(1, q.t * 9 + 0.2) * (q.hold ? Math.min(1, (1 - f) * 1.7) : (1 - f) * (1 - f * 0.4));
      this.a.setXYZW(i, q.p.x, q.p.y, q.p.z, q.size + q.grow * q.t + (q.pop && q.pop * (1 - Math.exp(-7 * q.t))));
      this.b.setXYZW(i, ...q.color, q.glow ? -a : a);
      this.c.setXYZ(i, q.k, q.floor, q.hot && Math.max(0, 1 - q.t / q.hot));
    });
    this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
  }
  smoke(p, vel, dark = false) {
    v1.copy(vel).multiplyScalar(0.12).add(v2.set(Math.random() - 0.5, Math.random() * 0.5, Math.random() - 0.5).multiplyScalar(2.5));
    this.add(p, v1, { size: 0.5, grow: 3.4, life: 1.6, color: dark ? [0.1, 0.1, 0.1] : [0.75, 0.76, 0.78], alpha: 0.42 });
  }
  dust(p, vel) {
    v1.copy(vel).multiplyScalar(0.15).add(v2.set(Math.random() - 0.5, 0.4, Math.random() - 0.5).multiplyScalar(3));
    this.add(p, v1, { size: 0.8, grow: 3, life: 1.4, color: [0.42, 0.34, 0.22], alpha: 0.35 });
  }
  explode(p, water, scale = 1) {
    const S = Math.sqrt(scale), floor = water ? 1.6 : p.y - 2.5 * S;
    for (let i = 0; i < 46; i++) {
      v1.set(Math.random() - 0.5, Math.random() * (water ? 1.3 : 0.8), Math.random() - 0.5).normalize().multiplyScalar((12 + Math.random() * 34) * S);
      if (water) this.add(p, v1, { size: 2 * S, grow: 5 * S, life: 1.3 + Math.random() * 1.2, color: [0.86, 0.92, 0.95], alpha: 0.6, up: -16, drag: 0.8, floor });
      else if (i < 22) this.add(p, v1.multiplyScalar(0.7), { size: 3 * S, grow: 9 * S, life: 0.6 + Math.random() * 0.7, color: [1, 0.42 + Math.random() * 0.2, 0.12], alpha: 0.9, glow: true, drag: 2.4, floor });
      else this.add(p, v1.multiplyScalar(0.55), { size: 4 * S, grow: 8 * S, life: 2.4 + Math.random() * 2.4, color: [0.09, 0.085, 0.08], alpha: 0.75, up: 5, drag: 1.6, floor });
    }
  }
}
