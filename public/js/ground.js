// The land: a 65 km map (heights every 32 m, made by tools/make-world.mjs) drawn as one grid patch
// repeated hundreds of times. Patches near the camera cover 1 km with a point every 32 m; further
// away each patch covers twice as much, up to the whole map, and between the sizes the points
// slide together smoothly, so nothing pops (this is called CDLOD).
import * as THREE from 'three';
import { MAP_N as N, MAP_CELL as CELL, MAP_SIZE as SIZE, MAP_HALF as HALF, AIRPORTS, runways, hdgDir } from './worlddata.js';
import { sunShadow, sunLights, SUN_PARS } from './materials.js';

const QUADS = 32; // squares along a patch's side
const LEAF = QUADS * CELL; // the smallest patch: 1 km
const LEVELS = 7; // 1, 2, 4 ... 64 km
const OCEAN = -300; // the sea bed outside the map

export const land = { H: null, trees: null, kind: null, maxH: 0, places: null };

async function inflate(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Couldn't load ${url} (${res.status})`);
  return res;
}
const unzip = (stream) => new Response(stream.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();

export async function loadLand() {
  const [hb, cover, places] = await Promise.all([
    inflate('world/height.bin').then((r) => r.arrayBuffer()),
    inflate('world/cover.bin').then((r) => unzip(r.body)),
    inflate('world/places.json').then((r) => r.json()),
  ]);
  const head = new DataView(hb);
  if (String.fromCharCode(...new Uint8Array(hb, 0, 4)) !== 'JVH2' || head.getUint32(4, true) !== N) throw new Error('Not a JetVibe map');
  const lo = head.getFloat32(8, true), hi = head.getFloat32(12, true);
  const body = new Uint8Array(await unzip(new Blob([new Uint8Array(hb, 16)]).stream()));
  // every height is stored as the difference from the guess "left + above - above left"
  const q = new Uint16Array(N * N), H = new Float32Array(N * N), k = (hi - lo) / 65535;
  for (let y = 0, i = 0; y < N; y++) {
    for (let x = 0; x < N; x++, i++) {
      const zz = body[i] | (body[N * N + i] << 8), e = zz & 1 ? -((zz + 1) >> 1) : zz >> 1;
      const l = x ? q[i - 1] : 0, u = y ? q[i - N] : 0, d = x && y ? q[i - N - 1] : 0;
      q[i] = (l + u - d + e) & 0xffff;
      H[i] = lo + q[i] * k;
    }
  }
  const c = new Uint8Array(cover);
  Object.assign(land, { H, trees: c.subarray(0, N * N), kind: c.subarray(N * N, N * N * 2), farm: c.subarray(N * N * 2), maxH: hi, places });
  clearApproaches();
  return land;
}
// nothing in the way of planes coming in: hills are cut down to a gentle slope and trees go
// (except where a whole mountain stands there: Kestrel Valley is only open on one side)
function clearApproaches() {
  for (const a of AIRPORTS) for (const r of runways(a)) for (const s of [-1, 1]) {
    const [hx, hz] = hdgDir(r.hdg), dx = hx * s, dz = hz * s, elev = land.places.airports[a.id], cut = [];
    const x0 = r.cx + (dx * r.len) / 2, z0 = r.cz + (dz * r.len) / 2, R = 4600;
    let worst = 0;
    const lo = (v) => Math.max(0, Math.floor((v - R + HALF) / CELL)), hi = (v) => Math.min(N - 1, Math.ceil((v + R + HALF) / CELL));
    for (let j = lo(z0); j <= hi(z0); j++) for (let i = lo(x0); i <= hi(x0); i++) {
      const x = i * CELL - HALF - x0, z = j * CELL - HALF - z0, out = x * dx + z * dz, side = Math.abs(x * -dz + z * dx);
      if (out < 0 || out > 4500 || side > 500) continue;
      const k = j * N + i, over = land.H[k] - (elev + Math.max(0, out - 60) * 0.034 + Math.max(0, side - 120) * 0.45);
      if (over > 0) cut.push([k, over]);
      if (side < 120) worst = Math.max(worst, over);
      if (out < 1100 && side < 75) land.trees[k] = 0;
    }
    if (worst < 130) for (const [k, over] of cut) land.H[k] -= over;
  }
}

// the height of the ground (below 0: the sea bed), exactly as it's drawn close up
export function heightAt(x, z) {
  const gx = (x + HALF) / CELL, gz = (z + HALF) / CELL;
  if (!(gx >= 0 && gz >= 0 && gx < N - 1 && gz < N - 1)) return OCEAN;
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, H = land.H, o = j * N + i;
  const a = H[o], b = H[o + 1], c = H[o + N], d = H[o + N + 1];
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
// the ground or the water, whichever is higher
export const surfaceAt = (x, z) => Math.max(0, heightAt(x, z));
export function normalAt(x, z, out = new THREE.Vector3()) {
  return out.set(heightAt(x - 16, z) - heightAt(x + 16, z), 32, heightAt(x, z - 16) - heightAt(x, z + 16)).normalize();
}
const cell = (x, z) => {
  const i = Math.round((x + HALF) / CELL), j = Math.round((z + HALF) / CELL);
  return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i;
};
export const treesAt = (x, z) => ((x = cell(x, z)) < 0 ? 0 : land.trees[x] / 255);
export const kindAt = (x, z) => ((x = cell(x, z)) < 0 ? 0 : land.kind[x] & 7); // 0 green, 1 arctic, 2 volcanic, 3 desert, 4 tropical
export const pavedAt = (x, z) => ((x = cell(x, z)) < 0 ? false : (land.kind[x] & 8) > 0);

// ---------- where the sun is blocked ----------
// For every spot: how high you have to be to see the sun over the mountains. Worked out in one
// sweep over the map, starting at the sun's side: each spot asks its neighbour towards the sun.
export function makeShadowMap(sunDir) {
  const hl = Math.max(1e-3, Math.hypot(sunDir.x, sunDir.z)), dx = sunDir.x / hl, dz = sunDir.z / hl;
  const alongX = Math.abs(dx) > Math.abs(dz), H = land.H;
  const main = alongX ? dx : dz, side = (alongX ? dz : dx) / Math.abs(main); // one cell along the main direction, 'side' cells across
  const step = main > 0 ? 1 : -1, drop = (CELL / Math.abs(main)) * (sunDir.y / hl);
  const S = new Float32Array(N * N).fill(-1000), out = new Uint16Array(N * N);
  const at = alongX ? (m, s) => s * N + m : (m, s) => m * N + s;
  for (let k = 1; k < N; k++) {
    const m = step > 0 ? N - 1 - k : k, p = m + step;
    for (let s = 0; s < N; s++) {
      const t = s + side, a = Math.floor(t), f = t - a;
      if (a < 0 || a >= N - 1) continue;
      const i0 = at(p, a), i1 = at(p, a + 1);
      S[at(m, s)] = Math.max(S[i0], H[i0]) * (1 - f) + Math.max(S[i1], H[i1]) * f - drop;
    }
  }
  for (let i = 0; i < N * N; i++) out[i] = THREE.DataUtils.toHalfFloat(Math.max(-1000, S[i]));
  let tex = sunShadow.uShadowH.value;
  if (tex && tex.image.width === N) tex.image.data.set(out);
  else {
    tex = new THREE.DataTexture(out, N, N, THREE.RedFormat, THREE.HalfFloatType);
    tex.magFilter = tex.minFilter = THREE.LinearFilter;
    sunShadow.uShadowH.value = tex;
  }
  tex.needsUpdate = true;
  return tex;
}

// ---------- pictures for the shaders ----------
function heightTexture() {
  const t = new THREE.DataTexture(land.H, N, N, THREE.RedFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
}
// (rounded off, but the graphics card can blend between its points: for the sea)
export function softHeightTexture() {
  const d = new Uint16Array(N * N);
  for (let i = 0; i < N * N; i++) d[i] = THREE.DataUtils.toHalfFloat(land.H[i]);
  const t = new THREE.DataTexture(d, N, N, THREE.RedFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
// which way the ground faces (r, g), how many trees (b), what kind of land (a)
function groundTexture() {
  const d = new Uint8Array(N * N * 4), H = land.H;
  for (let y = 0; y < N; y++) {
    const u = Math.max(0, y - 1) * N, b = Math.min(N - 1, y + 1) * N;
    for (let x = 0; x < N; x++) {
      const i = y * N + x, nx = H[y * N + Math.max(0, x - 1)] - H[y * N + Math.min(N - 1, x + 1)], nz = H[u + x] - H[b + x];
      const l = 1 / Math.sqrt(nx * nx + nz * nz + 4 * CELL * CELL);
      d[i * 4] = 127.5 + nx * l * 127.5;
      d[i * 4 + 1] = 127.5 + nz * l * 127.5;
      d[i * 4 + 2] = land.trees[i];
      d[i * 4 + 3] = (land.kind[i] & 7) === 3 ? 255 : 0; // the desert has its own rock colour
    }
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const lin = (hex) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

export class Ground {
  constructor(scene, colorTex, detailTex) {
    colorTex.colorSpace = THREE.SRGBColorSpace;
    colorTex.anisotropy = 8;
    colorTex.flipY = false;
    this.range = 2700; // how far the finest patches reach (each size after that: twice as far)
    this.uniforms = {
      uHeight: { value: heightTexture() },
      uGround: { value: groundTexture() },
      uColor: { value: colorTex },
      uDetail: { value: detailTex },
      uEye: { value: new THREE.Vector3() }, // the camera (from the mesh's middle)
      uBase: { value: new THREE.Vector2() }, // the mesh's middle on the map
      uRange: { value: this.range },
      uNearTex: { value: null }, // the detailed picture of the land around you, and which parts are ready (nearby.js)
      uNearOk: { value: null },
      uTreeEye: { value: new THREE.Vector3() },
      uTreeFar: { value: 3000 }, // past this the forests are only drawn on the ground
      uNear: { value: 3 },
    };
    const geo = new THREE.InstancedBufferGeometry();
    const pos = [], nrm = [], idx = [];
    for (let z = 0; z <= QUADS; z++) for (let x = 0; x <= QUADS; x++) pos.push(x, 0, z), nrm.push(0, 1, 0);
    for (let z = 0; z < QUADS; z++) for (let x = 0; x < QUADS; x++) {
      const a = z * (QUADS + 1) + x, b = a + 1, c = a + QUADS + 1, d = c + 1;
      if ((x + z) & 1) idx.push(a, c, b, b, c, d);
      else idx.push(a, c, d, a, d, b);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    geo.setIndex(idx);
    this.nodes = new THREE.InstancedBufferAttribute(new Float32Array(1024 * 4), 4); // x, z (from uBase), size, level
    this.nodes.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aNode', this.nodes);
    geo.instanceCount = 0;

    const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, sunShadow, this.uniforms);
      s.vertexShader =
        /* glsl */ `
        uniform highp sampler2D uHeight;
        uniform vec3 uEye;
        uniform vec2 uBase;
        uniform float uRange;
        uniform float uNear;
        attribute vec4 aNode;
        varying vec3 vJvWorld;
        float jvTexel( ivec2 p ) { return texelFetch( uHeight, clamp( p, ivec2( 0 ), ivec2( ${N - 1} ) ), 0 ).r; }
        float jvHeight( vec2 p ) {
          vec2 g = ( p + ${HALF.toFixed(1)} ) / ${CELL.toFixed(1)};
          ivec2 i = ivec2( floor( g ) );
          vec2 f = g - vec2( i );
          return mix( mix( jvTexel( i ), jvTexel( i + ivec2( 1, 0 ) ), f.x ), mix( jvTexel( i + ivec2( 0, 1 ) ), jvTexel( i + ivec2( 1, 1 ) ), f.x ), f.y );
        }
        ` +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          /* glsl */ `
          float jvC = aNode.z / ${QUADS.toFixed(1)};
          vec2 jvG = position.xz, jvP = aNode.xy + jvG * jvC;
          float jvH = jvHeight( uBase + jvP );
          float jvD = distance( vec3( jvP.x, jvH, jvP.y ), uEye );
          // towards the end of this size's range its points slide onto the next size's grid
          float jvM = clamp( ( jvD / ( uRange * exp2( aNode.w ) ) - 0.72 ) / 0.23, 0.0, 1.0 );
          jvP -= fract( jvG * 0.5 ) * 2.0 * jvC * jvM;
          jvH = jvHeight( uBase + jvP );
          // far away, pull land and sea bed a little apart so the shore doesn't flicker
          vec3 transformed = vec3( jvP.x, jvH + ( jvH > 0.0 ? 1.0 : - 1.0 ) * jvD * jvD / uNear * 1.2e-7, jvP.y );
          vJvWorld = vec3( uBase.x + jvP.x, jvH, uBase.y + jvP.y );
          `,
        );
      s.fragmentShader =
        SUN_PARS +
        /* glsl */ `
        uniform sampler2D uGround;
        uniform sampler2D uColor;
        uniform sampler2D uDetail;
        uniform float uTreeFar;
        uniform sampler2D uNearTex;
        uniform sampler2D uNearOk;
        uniform vec3 uTreeEye;
        ` +
        s.fragmentShader
          .replace(
            '#include <map_fragment>',
            /* glsl */ `
            vec2 jvUv = ( vJvWorld.xz + ${HALF.toFixed(1)} ) / ${SIZE.toFixed(1)};
            vec4 jvGr = texture2D( uGround, jvUv + ${(0.5 / N).toFixed(8)} );
            vec3 jvN = vec3( jvGr.xy * 2.0 - 1.0, 0.0 ).xzy;
            jvN.y = sqrt( max( 0.05, 1.0 - dot( jvN.xz, jvN.xz ) ) );
            float jvDist = length( vViewPosition );
            float jvPx = max( length( dFdx( vJvWorld.xz ) ), length( dFdy( vJvWorld.xz ) ) ); // meters per pixel
            vec2 jvP = vJvWorld.xz;
            // texture detail in four sizes; each fades out where it's too small to see
            // (and isn't even looked up from there on)
            vec3 jvWx = dFdx( vJvWorld ), jvWy = dFdy( vJvWorld );
            float jvFa = 1.0 - smoothstep( 0.05, 0.4, jvPx ), jvFb = 1.0 - smoothstep( 0.3, 2.5, jvPx ), jvFc = 1.0 - smoothstep( 2.0, 16.0, jvPx );
            vec4 jvA = vec4( 0.5 ), jvB = vec4( 0.5 ), jvC = vec4( 0.5 );
            if ( jvFa > 0.0 ) jvA = textureGrad( uDetail, jvP / 6.3, jvWx.xz / 6.3, jvWy.xz / 6.3 );
            if ( jvPx < 14.0 ) jvB = textureGrad( uDetail, jvP.yx / 31.0, jvWx.zx / 31.0, jvWy.zx / 31.0 );
            if ( jvFc > 0.0 ) jvC = textureGrad( uDetail, jvP / 173.0, jvWx.xz / 173.0, jvWy.xz / 173.0 );
            // the picture of the ground (16 m per dot), its dots roughened up by noise close by
            vec2 jvWob = ( vec2( jvB.r, jvB.b ) - 0.5 ) * 15.0 * jvFb + ( vec2( jvA.b, jvA.r ) - 0.5 ) * 3.0 * jvFa;
            // (close by, its dots get sharp edges instead of a blur)
            vec2 jvT = ( vJvWorld.xz + jvWob + ${HALF.toFixed(1)} ) / 16.0 - 0.5, jvTf = fract( jvT ), jvTi = jvT - jvTf;
            float jvSh = mix( 1.7, 1.0, smoothstep( 1.0, 7.0, jvPx ) );
            jvTf = clamp( ( jvTf - 0.5 ) * jvSh + 0.5, 0.0, 1.0 );
            vec2 jvDx = dFdx( jvUv ), jvDy = dFdy( jvUv );
            vec3 jvBase = textureGrad( uColor, ( jvTi + jvTf + 0.5 ) * 16.0 / ${SIZE.toFixed(1)}, jvDx, jvDy ).rgb;
            // the detailed picture (4 m per dot) where it's ready
            vec2 jvAway = abs( jvP - uTreeEye.xz );
            float jvNear = ( 1.0 - smoothstep( 2500.0, 3050.0, max( jvAway.x, jvAway.y ) ) ) * ( 1.0 - smoothstep( 5.0, 11.0, jvPx ) );
            if ( jvNear > 0.0 ) { // (these two have no smaller sizes, so they can be looked up in here)
              jvNear *= textureLod( uNearOk, jvP / 8192.0, 0.0 ).r;
              jvBase = mix( jvBase, textureLod( uNearTex, ( jvP + jvWob * 0.32 ) / 8192.0, 0.0 ).rgb, jvNear );
            }
            jvBase = pow( jvBase, vec3( 1.45 ) ) * 0.72;
            jvBase = mix( jvBase, vec3( dot( jvBase, vec3( 0.3, 0.6, 0.1 ) ) ), 0.14 );
            float jvLum = dot( jvBase, vec3( 0.3, 0.6, 0.1 ) );
            float jvSnow = smoothstep( 0.32, 0.46, jvLum );
            float jvGrain = 1.0 + ( ( jvA.b - 0.5 ) * 0.9 * jvFa + ( jvA.g - 0.5 ) * 0.5 * jvFa + ( jvB.b - 0.5 ) * 0.6 * jvFb + ( jvC.r - 0.5 ) * 0.28 * jvFc ) * ( 1.0 - jvSnow * 0.8 );
            vec3 jvCol = jvBase * jvGrain;
            float jvRough = mix( 0.96, 0.6, jvSnow );
            float jvBump = ( jvA.b * 0.12 * jvFa + jvB.b * 0.5 * jvFb );

            // rock on steep ground, projected from the sides so it doesn't smear
            float jvSteep = smoothstep( 0.80, 0.66, jvN.y + ( jvB.a - 0.5 ) * 0.1 * jvFb );
            if ( jvSteep > 0.0 ) {
            bool jvSx = abs( jvN.x ) > abs( jvN.z );
            vec2 jvS = jvSx ? vJvWorld.zy : vJvWorld.xy, jvS1 = jvSx ? jvWx.zy : jvWx.xy, jvS2 = jvSx ? jvWy.zy : jvWy.xy;
            vec4 jvR1 = textureGrad( uDetail, jvS / 9.0, jvS1 / 9.0, jvS2 / 9.0 ), jvR2 = textureGrad( uDetail, jvS / 47.0, jvS1 / 47.0, jvS2 / 47.0 ), jvR3 = textureGrad( uDetail, jvS / 210.0, jvS1 / 210.0, jvS2 / 210.0 );
            float jvBand = sin( ( vJvWorld.y + ( jvR3.r - 0.5 ) * 40.0 + ( jvR2.a - 0.5 ) * 9.0 ) * 0.17 ) * 0.5 + 0.5;
            vec3 jvRock = mix( mix( ${lin(0x4b4742)}, ${lin(0x7f7a72)}, jvR2.r * 0.5 + jvR3.a * 0.5 ), mix( ${lin(0x7d4530)}, ${lin(0xb27d55)}, jvBand ), jvGr.a );
            jvRock *= mix( 1.0, 0.5 + jvR1.a * 0.85, jvFa ) * mix( 1.0, 0.5 + jvR2.a * 0.85, jvFb ) * mix( 1.0, mix( 0.8, 1.15, jvBand ), jvGr.a ) * ( 0.5 + 0.5 * jvR3.a );
            jvCol = mix( jvCol, jvRock, jvSteep * 0.85 );
            jvBump = mix( jvBump, jvR1.a * 0.8 * jvFa + jvR2.a * 4.5 * jvFb, jvSteep );
            jvRough = mix( jvRough, 0.85, jvSteep );
            }

            // forests too far away for separate trees: rough, dark treetops
            float jvForest = smoothstep( 0.15, 0.5, jvGr.b ) * smoothstep( uTreeFar * 0.7, uTreeFar, jvDist );
            jvCol *= 1.0 - jvForest * ( 0.12 + 0.55 * ( 1.0 - jvB.a ) * jvFb );
            jvBump += jvForest * jvB.a * 9.0 * jvFb;

            // wet sand and stone at the water's edge
            float jvWet = 1.0 - smoothstep( 0.2, 1.8, vJvWorld.y + ( jvB.g - 0.5 ) * 1.2 );
            jvCol *= 1.0 - 0.45 * jvWet;
            jvRough = mix( jvRough, 0.25, jvWet );
            diffuseColor.rgb = jvCol;
            `,
          )
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = jvRough;')
          .replace(
            '#include <normal_fragment_maps>',
            /* glsl */ `
            normal = normalize( ( viewMatrix * vec4( jvN, 0.0 ) ).xyz );
            {
              vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
              vec3 r1 = cross( sy, normal ), r2 = cross( normal, sx );
              float det = dot( sx, r1 );
              vec3 grad = sign( det ) * ( dFdx( jvBump ) * r1 + dFdy( jvBump ) * r2 );
              normal = normalize( abs( det ) * normal - grad * 0.8 );
            }`,
          )
          .replace('#include <lights_fragment_begin>', sunLights());
    };
    mat.customProgramCacheKey = () => 'jv-ground';
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    // (no receiveShadow: the plane's shadow is laid over the ground by PlaneShadow, in effects.js)
    scene.add(this.mesh);
    this.buildBounds();
    this.frustum = new THREE.Frustum();
    this.box = new THREE.Box3();
    this.m = new THREE.Matrix4();
  }

  // the lowest and highest point of every patch of every size
  buildBounds() {
    this.bounds = [];
    let n = SIZE / LEAF, b = new Float32Array(n * n * 2);
    for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
      let lo = Infinity, hi = -Infinity;
      for (let j = z * QUADS; j <= Math.min(N - 1, (z + 1) * QUADS); j++) for (let i = x * QUADS; i <= Math.min(N - 1, (x + 1) * QUADS); i++) {
        const h = land.H[j * N + i];
        if (h < lo) lo = h;
        if (h > hi) hi = h;
      }
      (b[(z * n + x) * 2] = lo), (b[(z * n + x) * 2 + 1] = hi);
    }
    this.bounds.push({ n, b });
    for (let l = 1; l < LEVELS; l++) {
      const p = this.bounds[l - 1], m = n / 2, c = new Float32Array(m * m * 2);
      for (let z = 0; z < m; z++) for (let x = 0; x < m; x++) {
        let lo = Infinity, hi = -Infinity;
        for (let k = 0; k < 4; k++) {
          const o = ((z * 2 + (k >> 1)) * n + x * 2 + (k & 1)) * 2;
          (lo = Math.min(lo, p.b[o])), (hi = Math.max(hi, p.b[o + 1]));
        }
        (c[(z * m + x) * 2] = lo), (c[(z * m + x) * 2 + 1] = hi);
      }
      n = m;
      this.bounds.push({ n, b: c });
    }
  }

  // pick the patches to draw for this camera
  update(camera) {
    const cam = camera.position, u = this.uniforms;
    const bx = Math.round(cam.x / LEAF) * LEAF, bz = Math.round(cam.z / LEAF) * LEAF;
    u.uBase.value.set(bx, bz);
    u.uEye.value.set(cam.x - bx, cam.y, cam.z - bz);
    u.uRange.value = this.range;
    u.uNear.value = camera.near;
    this.mesh.position.set(bx, 0, bz);
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const out = this.nodes.array, max = out.length / 4, box = this.box;
    let count = 0;
    const visit = (l, x, z, inside) => {
      const size = LEAF * 2 ** l, { n, b } = this.bounds[l], o = (z * n + x) * 2, lo = b[o], hi = b[o + 1];
      if (hi < -1) return; // under the sea
      const x0 = x * size - HALF, z0 = z * size - HALF;
      if (!inside) {
        box.min.set(x0, lo - 60, z0);
        box.max.set(x0 + size, hi + 60, z0 + size);
        if (!this.frustum.intersectsBox(box)) return;
      }
      // close enough for smaller patches?
      if (l > 0) {
        const r = this.range * 2 ** (l - 1);
        const dx = Math.max(x0 - cam.x, 0, cam.x - x0 - size), dz = Math.max(z0 - cam.z, 0, cam.z - z0 - size), dy = Math.max(lo - cam.y, 0, cam.y - hi);
        if (dx * dx + dy * dy + dz * dz < r * r) {
          for (let k = 0; k < 4; k++) visit(l - 1, x * 2 + (k & 1), z * 2 + (k >> 1), false);
          return;
        }
      }
      if (count < max) {
        const o = count++ * 4;
        (out[o] = x0 - bx), (out[o + 1] = z0 - bz), (out[o + 2] = size), (out[o + 3] = l);
      }
    };
    visit(LEVELS - 1, 0, 0, false);
    this.nodes.clearUpdateRanges();
    this.nodes.addUpdateRange(0, count * 4);
    this.nodes.needsUpdate = true;
    this.mesh.geometry.instanceCount = this.count = count;
  }
}
