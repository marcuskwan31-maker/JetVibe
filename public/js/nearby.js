// The land near the plane: detailed ground colours and trees, both made by helper threads
// (groundworker.js) and handed to the graphics card a square at a time.
import * as THREE from 'three';
import { land } from './ground.js';
import { addSunShadow } from './materials.js';

const PAINT = 1024, DOTS = 256, PLOT = 512; // (same as groundworker.js)
const TILES = 8; // painted squares per side (8 km)

export class Nearby {
  constructor(renderer, scene, ground, treeTex, threads = 2) {
    this.renderer = renderer;
    this.ground = ground;
    this.group = new THREE.Group();
    scene.add(this.group);
    // the near picture: 8 x 8 squares of 1 km that wrap around, so a square keeps its place while
    // you fly and only the new ones at the front get painted
    const size = TILES * DOTS;
    this.tex = new THREE.DataTexture(new Uint8Array(size * size * 4), size, size, THREE.RGBAFormat);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.wrapS = this.tex.wrapT = THREE.RepeatWrapping;
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    this.tex.needsUpdate = true;
    this.ok = new THREE.DataTexture(new Uint8Array(TILES * TILES), TILES, TILES, THREE.RedFormat);
    this.ok.wrapS = this.ok.wrapT = THREE.RepeatWrapping;
    this.ok.needsUpdate = true;
    this.slots = Array.from({ length: TILES * TILES }, () => ({ key: '', fade: 0, busy: false }));
    ground.uniforms.uNearTex.value = this.tex;
    ground.uniforms.uNearOk.value = this.ok;
    this.plots = new Map(); // trees: key -> { mesh, i, j } (or 'busy')
    this.treeFar = 3000;
    this.treeAmount = 1;
    this.makeTreeMaterial(treeTex);
    this.frustum = new THREE.Frustum();
    this.m = new THREE.Matrix4();
    this.sphere = new THREE.Sphere();
    this.workers = [];
    for (let k = 0; k < threads; k++) {
      const w = new Worker(new URL('./groundworker.js', import.meta.url), { type: 'module' });
      w.jobs = 9; // (not ready yet)
      w.onmessage = ({ data }) => this.done(w, data);
      w.onerror = (e) => console.error('ground worker:', e.message);
      w.postMessage({ type: 'init', H: land.H, trees: land.trees, farm: land.farm, kind: land.kind });
      this.workers.push(w);
    }
  }

  makeTreeMaterial(tex) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.treeU = { uTrees: { value: tex }, uEye: this.ground.uniforms.uTreeEye, uTreeFar: this.ground.uniforms.uTreeFar, uKeep: { value: 1 } };
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide });
    mat.alphaToCoverage = true;
    this.treeMat = addSunShadow(mat, {
      key: '-trees',
      uniforms: this.treeU,
      vertPars: /* glsl */ `
        attribute vec3 aPos;   // where (inside the plot)
        attribute vec4 aInfo;  // height, kind, random, order
        uniform vec3 uEye;     // the camera
        uniform float uTreeFar;
        uniform float uKeep;
        varying vec2 vTuv;
        varying vec3 vTint;
        vec3 jvTreeN;
      `,
      fragPars: 'uniform sampler2D uTrees;\nvarying vec2 vTuv;\nvarying vec3 vTint;\n',
      begin: /* glsl */ `
        vec3 jvO = modelMatrix[ 3 ].xyz + aPos;
        vec3 jvTo = uEye - jvO;
        float jvDist = length( jvTo );
        float jvH = aInfo.x * 63.75, jvRnd = aInfo.z, jvKind = floor( aInfo.y * 255.0 + 0.5 );
        // further away fewer trees, but bigger ones, down to none where the ground's picture takes over
        float jvKeep = uKeep * mix( 1.0, 0.3, smoothstep( uTreeFar * 0.12, uTreeFar * 0.75, jvDist ) );
        float jvS = smoothstep( jvKeep, jvKeep * 0.85, aInfo.w ) * ( 1.0 - smoothstep( uTreeFar * 0.8, uTreeFar, jvDist + jvRnd * uTreeFar * 0.12 ) );
        jvS *= 1.0 + 0.45 * smoothstep( uTreeFar * 0.12, uTreeFar * 0.75, jvDist );
        jvH *= jvS;
        vec2 jvF = normalize( jvTo.xz + vec2( 1e-3 ) );
        float jvUp = jvTo.y / max( jvDist, 1.0 ); // how steeply you look down on it
        vec3 transformed;
        vec2 jvCell = vec2( mod( jvKind, 4.0 ), floor( jvKind / 4.0 ) );
        if ( position.z < 0.5 ) {
          // the side view: turned towards you, leaning back a bit when seen from above
          vec3 jvR = vec3( jvF.y, 0.0, - jvF.x ), jvU = normalize( vec3( - jvF.x * jvUp * 0.45, 1.0, - jvF.y * jvUp * 0.45 ) );
          float jvW = jvRnd > 0.5 ? 1.0 : - 1.0;
          transformed = aPos + ( jvR * position.x * jvW + jvU * position.y ) * jvH;
          vTuv = ( jvCell + vec2( position.x + 0.5, 1.0 - position.y ) ) / 4.0;
          jvTreeN = normalize( jvR * position.x * jvW * 1.7 + vec3( jvF.x, 0.0, jvF.y ) * 0.55 + vec3( 0.0, 0.35 + position.y * 0.8, 0.0 ) );
        } else {
          // the view from above, a flat card part way up
          float jvA = jvRnd * 6.2831853, c = cos( jvA ), s = sin( jvA );
          vec2 q = mat2( c, s, - s, c ) * position.xy * jvH * smoothstep( 0.4, 0.75, jvUp );
          float jvMid = jvKind < 1.5 ? 0.28 : ( jvKind == 4.0 ? 0.72 : ( jvKind == 5.0 || jvKind == 7.0 ? 0.25 : 0.62 ) );
          transformed = aPos + vec3( q.x, jvH * jvMid, q.y );
          vTuv = ( jvCell + vec2( 0.0, 2.0 ) + position.xy + 0.5 ) / 4.0;
          jvTreeN = normalize( vec3( q.x, max( jvH, 0.01 ) * 0.7, q.y ) );
        }
        vTint = mix( vec3( 0.82, 0.9, 0.8 ), vec3( 1.2, 1.12, 0.95 ), fract( jvRnd * 7.31 ) );
      `,
      vert: '  vNormal = normalize( ( viewMatrix * vec4( jvTreeN, 0.0 ) ).xyz );\n',
      map: /* glsl */ `
        vec4 jvTx = texture2D( uTrees, vTuv );
        // (small far pictures get thinner: make up for it, and sharpen the edge to about a pixel)
        vec2 jvD = fwidth( vTuv ) * 2048.0;
        float jvMip = max( 0.0, 0.5 * log2( max( dot( jvD, jvD ) * 0.5, 1e-6 ) ) );
        float jvAl = jvTx.a * ( 1.0 + jvMip * 0.22 );
        jvAl = clamp( ( jvAl - 0.45 ) / max( fwidth( jvAl ), 0.08 ) + 0.5, 0.0, 1.0 );
        if ( jvAl < 0.05 ) discard;
        diffuseColor = vec4( jvTx.rgb * vTint * 1.7, jvAl );
      `,
      normal: 'normal = normalize( vNormal );\n',
    });
    this.treeMat.onBeforeCompile = ((old) => (s) => {
      old(s);
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '');
    })(this.treeMat.onBeforeCompile);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0, -0.5, -0.5, 1, 0.5, -0.5, 1, 0.5, 0.5, 1, -0.5, 0.5, 1], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(8).fill([0, 1, 0]).flat(), 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    this.treeGeo = g;
  }

  // a helper finished something
  done(w, d) {
    if (d.type === 'ready') return void (w.jobs = 0);
    w.jobs--;
    if (d.type === 'paint') {
      const s = this.slots[this.slot(d.i, d.j)];
      if (s.key !== `${d.i},${d.j}`) return; // too late, we've flown on
      const src = new THREE.DataTexture(d.px, DOTS, DOTS, THREE.RGBAFormat);
      src.colorSpace = THREE.SRGBColorSpace;
      this.renderer.copyTextureToTexture(src, this.tex, null, new THREE.Vector2(mod(d.i) * DOTS, mod(d.j) * DOTS));
      src.dispose();
      s.busy = false;
      s.fade = 0.01;
      this.fading = true;
    } else {
      const key = `${d.i},${d.j}`;
      if (this.plots.get(key) !== 'busy') return;
      const n = d.pos.length / 3;
      if (!n) return void this.plots.set(key, { i: d.i, j: d.j, mesh: null });
      const g = new THREE.InstancedBufferGeometry();
      g.index = this.treeGeo.index;
      g.setAttribute('position', this.treeGeo.attributes.position);
      g.setAttribute('normal', this.treeGeo.attributes.normal);
      g.setAttribute('aPos', new THREE.InstancedBufferAttribute(d.pos, 3));
      g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(d.info, 4, true));
      g.instanceCount = n;
      const mesh = new THREE.Mesh(g, this.treeMat);
      mesh.position.set(d.i * PLOT, 0, d.j * PLOT);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.plots.set(key, { i: d.i, j: d.j, n, mesh, lo: d.lo, hi: d.hi });
    }
  }
  slot(i, j) {
    return mod(j) * TILES + mod(i);
  }

  // work: how many jobs may wait in each helper (more while loading)
  update(dt, camera, vel, work = 1) {
    const cam = camera.position, u = this.ground.uniforms;
    u.uTreeEye.value.copy(cam);
    u.uTreeFar.value = this.treeFar;
    this.treeU.uKeep.value = this.treeAmount;
    // which 8 x 8 squares are around us?
    const ci = Math.round(cam.x / PAINT), cj = Math.round(cam.z / PAINT), jobs = [];
    const pi = Math.floor(cam.x / PLOT), pj = Math.floor(cam.z / PLOT), here = `${pi},${pj},${this.treeFar}`;
    // (looking for work: when we get somewhere new or there was more to do, and now and then to be sure)
    const look = this.workers.some((w) => w.jobs < work + 1) && (this.waiting !== 0 || here !== this.here || ++this.idle > 12);
    if (look) (this.here = here), (this.idle = 0);
    const low = cam.y - Math.max(0, this.ground.heightHere || 0) < 4500;
    let changed = false;
    if (look || ci !== this.ci || cj !== this.cj || this.fading) {
    (this.ci = ci), (this.cj = cj), (this.fading = false);
    for (let j = cj - TILES / 2; j < cj + TILES / 2; j++) for (let i = ci - TILES / 2; i < ci + TILES / 2; i++) {
      const k = this.slot(i, j), s = this.slots[k], key = `${i},${j}`;
      if (s.key !== key) {
        Object.assign(s, { key, fade: 0, busy: false });
        if (this.ok.image.data[k]) (this.ok.image.data[k] = 0), (changed = true);
      }
      if (s.fade > 0 && s.fade < 1) {
        s.fade = Math.min(1, s.fade + dt * 2.5);
        this.ok.image.data[k] = Math.round(s.fade * 255);
        changed = this.fading = true;
      }
      if (s.fade === 0 && !s.busy && low) {
        const dx = (i + 0.5) * PAINT - cam.x - vel.x * 3, dz = (j + 0.5) * PAINT - cam.z - vel.z * 3, d = Math.hypot(dx, dz);
        if (d < 3900) jobs.push({ d: d + 500, type: 'paint', i, j, s });
      }
    }
    }
    if (changed) this.ok.needsUpdate = true;

    // trees: the plots around us
    const R = this.treeFar + PLOT * 0.7, pr = Math.ceil(R / PLOT);
    if (look) for (let j = pj - pr; j <= pj + pr; j++) for (let i = pi - pr; i <= pi + pr; i++) {
      const d = Math.hypot((i + 0.5) * PLOT - cam.x, (j + 0.5) * PLOT - cam.z), key = `${i},${j}`;
      if (d < R && low && !this.plots.has(key)) jobs.push({ d: Math.hypot((i + 0.5) * PLOT - cam.x - vel.x * 3, (j + 0.5) * PLOT - cam.z - vel.z * 3), type: 'plant', i, j });
    }
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let shown = 0;
    for (const [key, p] of this.plots) {
      if (p === 'busy') continue;
      const d = Math.hypot((p.i + 0.5) * PLOT - cam.x, (p.j + 0.5) * PLOT - cam.z);
      if (d > R + PLOT * 1.5) {
        if (p.mesh) this.group.remove(p.mesh), p.mesh.geometry.dispose();
        this.plots.delete(key);
        continue;
      }
      if (!p.mesh) continue;
      this.sphere.center.set((p.i + 0.5) * PLOT, (p.lo + p.hi) / 2, (p.j + 0.5) * PLOT);
      this.sphere.radius = Math.hypot(PLOT * 0.71, (p.hi - p.lo) / 2 + 15);
      p.mesh.visible = d < R && cam.y - p.hi < this.treeFar && this.frustum.intersectsSphere(this.sphere);
      // (the shader shrinks the trees that aren't needed at this distance; the ones past the nearest corner's share aren't even sent)
      const near = Math.max(0, Math.hypot(d, Math.max(0, cam.y - p.hi)) - PLOT * 0.71), t = THREE.MathUtils.smoothstep(near, this.treeFar * 0.12, this.treeFar * 0.75);
      p.mesh.geometry.instanceCount = Math.ceil(p.n * Math.min(1, this.treeAmount * (1 - 0.7 * t)));
      if (p.mesh.visible) shown += p.mesh.geometry.instanceCount;
    }
    this.shown = shown;

    if (!look) return;
    // hand out the most important jobs
    this.waiting = jobs.length;
    jobs.sort((a, b) => a.d - b.d);
    for (const w of this.workers) while (w.jobs < work + 1 && jobs.length) {
      const job = jobs.shift();
      w.jobs++;
      if (job.type === 'paint') job.s.busy = true;
      else this.plots.set(`${job.i},${job.j}`, 'busy');
      w.postMessage({ type: job.type, i: job.i, j: job.j });
    }
  }
}
const mod = (i) => ((i % TILES) + TILES) % TILES;
