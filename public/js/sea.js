// The sea: every lake and bay in one wave shader.
//   - 64 waves of different lengths and directions, each moving at the real speed for its
//     length (deep water: speed = sqrt(g * length / 2pi)); the 24 longest also move the mesh
//   - Fresnel reflection (physically based lighting) of a mirrored render of the scene,
//     bent by the waves
//   - turquoise where it's shallow (from the terrain heightmap), foam at the shore and on crests
//   - a wake with spray when the jet flies low over the water
import * as THREE from 'three';
import { sunShadow, sunLights } from './materials.js';

const G = 9.81;
const N_WAVES = 64;
const N_MESH = 24; // the longest waves also move the mesh up and down
const WAKE_N = 40; // wake track points
const WAKE_EVERY = 0.15; // seconds between wake points
const WAKE_LIFE = 6; // seconds a wake lasts
const TAU = Math.PI * 2;

// ---------- the waves ----------
function makeWaves() {
  let s = 90210;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const wind = Math.atan2(0.35, 1); // the way the wind blows
  const CHOP = 0.75; // how sharp the crests get (under 1, so waves never loop over)
  const waves = [];
  for (let i = 0; i < N_WAVES; i++) {
    const t = i / (N_WAVES - 1);
    const L = 100 * Math.pow(0.5 / 100, t) * (0.92 + r() * 0.16); // 100 m down to 0.5 m
    const k = TAU / L;
    const w = Math.sqrt(G * k); // deep water: speed = w / k = sqrt(g L / 2pi)
    const ang = wind + (r() * 2 - 1) * (0.45 + 1.0 * t); // short waves come from more directions
    const a = (0.026 * (0.7 + r() * 0.6)) / k; // every wave about equally steep
    waves.push({ L, k, w, dx: Math.cos(ang), dz: Math.sin(ang), a, qa: CHOP / (k * N_WAVES), ph: r() * TAU });
  }
  waves.sort((p, q) => q.L - p.L); // longest first (the shader skips the short ones far away)
  return waves;
}
const WAVES = makeWaves();
const f = (x) => x.toFixed(6);
const WAVE_GLSL = /* glsl */ `
  const vec4 JV_WA[${N_WAVES}] = vec4[${N_WAVES}]( ${WAVES.map((w) => `vec4(${f(w.dx)}, ${f(w.dz)}, ${f(w.k)}, ${f(w.a)})`).join(', ')} );
  const vec2 JV_WB[${N_WAVES}] = vec2[${N_WAVES}]( ${WAVES.map((w) => `vec2(${f(w.qa)}, ${f(w.L)})`).join(', ')} );
`;
// how big the wave height and crest pinch usually get (to find the crests for foam)
const H_STD = Math.sqrt(WAVES.slice(0, N_MESH).reduce((t, w) => t + (w.a * w.a) / 2, 0));
const PINCH_STD = Math.sqrt(WAVES.slice(0, N_MESH).reduce((t, w) => t + (w.qa * w.k) ** 2 / 2, 0));

const col = (hex) => {
  const c = new THREE.Color(hex); // linear
  return `vec3(${f(c.r)}, ${f(c.g)}, ${f(c.b)})`;
};

// ---------- the mesh: rings around the camera, fine close up and coarse far away ----------
function makeSeaGeometry(segs = 256, maxR = 15000) {
  const rings = [0];
  for (let r = 0; r < maxR; ) rings.push((r = Math.min(maxR, r + Math.max(1, r * 0.035))));
  const pos = [0, 0, 0];
  for (let j = 1; j < rings.length; j++) {
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * TAU;
      pos.push(Math.cos(a) * rings[j], 0, Math.sin(a) * rings[j]);
    }
  }
  const idx = [];
  const v = (j, s) => 1 + (j - 1) * segs + (s % segs);
  for (let s = 0; s < segs; s++) idx.push(0, v(1, s + 1), v(1, s));
  for (let j = 1; j < rings.length - 1; j++) {
    for (let s = 0; s < segs; s++) {
      const a = v(j, s), b = v(j, s + 1), c = v(j + 1, s), d = v(j + 1, s + 1);
      idx.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const nrm = new Float32Array(pos.length);
  for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setIndex(idx);
  return geo;
}

// ---------- shaders ----------
const COMMON = /* glsl */ `
  uniform vec4 uPh[${N_WAVES / 4}];   // each wave's phase at the mesh center, right now
  uniform vec2 uOrigin;               // the mesh center in the world, wrapped to the map size
  uniform sampler2D uDepth;           // ground height under the water
  uniform float uMapSize;
  uniform float uDepthOff;
  varying vec3 vSea;                  // flat position, relative to the mesh center
  varying vec4 vRefl;
  varying vec3 vJvWorld;
  ${WAVE_GLSL}
  float jvPh( int i ) { return uPh[ i >> 2 ][ i & 3 ]; }
  float jvGround( vec2 p ) { return texture2D( uDepth, ( uOrigin + p + uDepthOff ) / uMapSize ).r; }
`;

const VERT_PARS = /* glsl */ `
  uniform mat4 uReflMat;
  ${COMMON}
`;
const VERT_BEGIN = /* glsl */ `
  vec3 transformed = vec3( position );
  vec2 jvP = position.xz;
  float jvSpacing = max( 1.0, length( jvP ) * 0.035 ); // mesh spacing here
  float jvShoal = smoothstep( 0.0, 6.0, - jvGround( jvP ) ); // waves die down near the shore
  for ( int i = 0; i < ${N_MESH}; i ++ ) {
    vec4 w = JV_WA[ i ];
    vec2 b = JV_WB[ i ];
    float fade = smoothstep( jvSpacing * 3.0, jvSpacing * 6.0, b.y ) * jvShoal; // too short for the mesh: skip
    float th = w.z * dot( w.xy, jvP ) + jvPh( i );
    transformed.xz += w.xy * ( b.x * cos( th ) * fade );
    transformed.y += w.w * sin( th ) * fade;
  }
  vSea = vec3( jvP.x, transformed.y, jvP.y );
`;
const VERT_AFTER = /* glsl */ `
  vRefl = uReflMat * ( modelMatrix * vec4( position, 1.0 ) );
  vJvWorld = vec3( uOrigin.x + transformed.x, transformed.y, uOrigin.y + transformed.z );
`;

const FRAG_PARS = /* glsl */ `
  uniform sampler2D uSunMap;
  uniform sampler2D uRefl;
  uniform float uTime;
  uniform float uReflDistort;
  uniform vec4 uWake[${WAKE_N}];  // x, z (from the mesh center), age, strength
  uniform int uWakeCount;
  uniform vec4 uWakeBox;
  ${COMMON}
  float jvHash( vec2 p ) {
    vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
    p3 += dot( p3, p3.yzx + 33.33 );
    return fract( ( p3.x + p3.y ) * p3.z );
  }
  // smooth noise that repeats every 'per' cells (= the map size, so it wraps with the world)
  float jvVNoise( vec2 p, float per ) {
    vec2 i = floor( p ), u = fract( p );
    u = u * u * ( 3.0 - 2.0 * u );
    float a = jvHash( mod( i, per ) ), b = jvHash( mod( i + vec2( 1.0, 0.0 ), per ) );
    float c = jvHash( mod( i + vec2( 0.0, 1.0 ), per ) ), d = jvHash( mod( i + vec2( 1.0, 1.0 ), per ) );
    return mix( mix( a, b, u.x ), mix( c, d, u.x ), u.y );
  }
`;

const FRAG_MAIN = /* glsl */ `
  vec2 jvP = vSea.xz;
  vec2 jvW = uOrigin + jvP; // world position (wrapped)
  float jvFp = max( length( dFdx( jvP ) ), length( dFdy( jvP ) ) ) + 1e-4; // meters per pixel
  float jvDepth = max( 0.0, - jvGround( jvP ) );
  float jvShoal = mix( 0.3, 1.0, smoothstep( 0.0, 6.0, jvDepth ) );

  // all the waves: slope (for the normal), crest pinch and height (for foam)
  vec2 jvSlope = vec2( 0.0 );
  float jvPinch = 0.0, jvH = 0.0, jvCrestPinch = 0.0;
  for ( int i = 0; i < ${N_WAVES}; i ++ ) {
    vec4 w = JV_WA[ i ];
    vec2 b = JV_WB[ i ];
    float fade = clamp( b.y / ( jvFp * 3.0 ) - 1.0, 0.0, 1.0 ); // smaller than a few pixels: fades out
    if ( fade <= 0.0 ) break; // (sorted longest first, so the rest are even smaller)
    float th = w.z * dot( w.xy, jvP ) + jvPh( i );
    float s = sin( th ), c = cos( th );
    jvSlope += w.xy * ( w.z * w.w * c * fade );
    float pinch = b.x * w.z * s * fade;
    jvPinch += pinch;
    if ( i < ${N_MESH} ) { jvH += w.w * s * fade; jvCrestPinch += pinch; } // crests: the long waves
  }

  // the wake: a foamy, rippled track where the jet blast hit the water
  float jvWake = 0.0;
  if ( uWakeCount > 1 && all( greaterThan( jvP, uWakeBox.xy ) ) && all( lessThan( jvP, uWakeBox.zw ) ) ) {
    for ( int i = 0; i < ${WAKE_N - 1}; i ++ ) {
      if ( i >= uWakeCount - 1 ) break;
      vec4 a = uWake[ i ], b = uWake[ i + 1 ];
      vec2 ab = b.xy - a.xy;
      float h = clamp( dot( jvP - a.xy, ab ) / max( dot( ab, ab ), 1e-3 ), 0.0, 1.0 );
      vec2 dv = jvP - ( a.xy + ab * h );
      float d = length( dv ) + 1e-3;
      float age = mix( a.z, b.z, h );
      float str = mix( a.w, b.w, h ) * ( 1.0 - smoothstep( 1.0, ${f(WAKE_LIFE)}, age ) );
      float width = 3.0 + age * 5.0;
      float core = 1.0 - smoothstep( 0.0, width, d );
      jvWake = max( jvWake, core * str );
      // rings of ripples spreading out from the track
      jvSlope += ( dv / d ) * cos( d * 1.4 - age * 7.0 ) * 0.22 * str * ( 1.0 - smoothstep( width * 0.6, width * 1.6, d ) );
    }
  }

  vec3 jvNW = normalize( vec3( - jvSlope.x * jvShoal, 1.0 - jvPinch * jvShoal, - jvSlope.y * jvShoal ) );

  // foam
  float jvN1 = jvVNoise( jvW * 0.5 + uTime * vec2( 0.31, 0.12 ), ${f(30720 * 0.5)} );
  float jvN2 = jvVNoise( jvW * 2.0 - uTime * vec2( 0.2, 0.47 ), ${f(30720 * 2.0)} );
  float jvNoise = jvN1 * 0.65 + jvN2 * 0.35;
  float jvCrest = jvH / ${f(H_STD)} * 0.55 + jvCrestPinch / ${f(PINCH_STD)} * 0.45;
  float jvFoamCrest = smoothstep( 2.0, 2.7, jvCrest ) * smoothstep( 0.4, 0.75, jvNoise ) * jvShoal; // only the highest crests
  float jvSurf = smoothstep( 0.45, 0.9, sin( jvDepth * 1.6 - uTime * 1.5 + jvN1 * 5.0 ) ) * ( 1.0 - smoothstep( 1.0, 6.0, jvDepth ) );
  float jvFoamShore = max( 1.0 - smoothstep( 0.4, 2.4, jvDepth + ( jvNoise - 0.5 ) * 1.4 ), jvSurf * 0.85 );
  float jvFoamWake = smoothstep( 0.25, 0.75, jvWake * ( 0.55 + jvNoise ) );
  float jvFoam = clamp( max( max( jvFoamCrest, jvFoamShore * smoothstep( 0.15, 0.55, jvNoise ) ), jvFoamWake ), 0.0, 1.0 );
  jvFoam *= 1.0 - smoothstep( 1.5, 6.0, jvFp ); // far away it's too small to see

  // water color: deep blue, turquoise when shallow, a hint of sand at the very edge
  vec3 jvWater = mix( ${col(0x06304a)}, ${col(0x1bb5a8)} * 0.7, exp( - jvDepth / 5.0 ) );
  jvWater = mix( jvWater, ${col(0xcdb98a)}, exp( - jvDepth / 0.6 ) * 0.5 );
  diffuseColor.rgb = mix( jvWater, vec3( 0.9 ), jvFoam );
  float jvRough = mix( 0.04 + clamp( jvFp * 0.015, 0.0, 0.2 ), 0.75, jvFoam );
`;

// the mirrored scene, bent by the waves, as the water's reflection (Fresnel from the lighting)
const FRAG_REFL = /* glsl */ `
  #include <lights_fragment_maps>
  vec2 jvRuv = vRefl.xy / vRefl.w + jvNW.xz * uReflDistort;
  vec3 jvRefl = texture2D( uRefl, clamp( jvRuv, vec2( 0.002 ), vec2( 0.998 ) ) ).rgb;
  radiance = mix( jvRefl, radiance, jvFoam );
`;

// ---------- the sea ----------
export class Sea {
  constructor(scene, renderer) {
    this.renderer = renderer;
    this.time = 0;
    const halfOk = renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float');
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: halfOk ? THREE.HalfFloatType : THREE.UnsignedByteType });
    this.reflScale = 0.5;
    this.reflCam = new THREE.PerspectiveCamera();
    this.reflCam.matrixAutoUpdate = true;

    const flat = new THREE.DataTexture(new Uint16Array([THREE.DataUtils.toHalfFloat(-100)]), 1, 1, THREE.RedFormat, THREE.HalfFloatType);
    flat.needsUpdate = true;
    this.uniforms = {
      uPh: { value: Array.from({ length: N_WAVES / 4 }, () => new THREE.Vector4()) },
      uOrigin: { value: new THREE.Vector2() },
      uDepth: { value: flat },
      uDepthOff: { value: 15 },
      uReflMat: { value: new THREE.Matrix4() },
      uRefl: { value: this.rt.texture },
      uReflDistort: { value: 0.035 },
      uTime: { value: 0 },
      uWake: { value: Array.from({ length: WAKE_N }, () => new THREE.Vector4()) },
      uWakeCount: { value: 0 },
      uWakeBox: { value: new THREE.Vector4() },
    };

    const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, ior: 1.333 });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, sunShadow, this.uniforms);
      shader.vertexShader = VERT_PARS + shader.vertexShader.replace('#include <begin_vertex>', VERT_BEGIN).replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT_AFTER);
      shader.fragmentShader =
        FRAG_PARS +
        shader.fragmentShader
          .replace('#include <map_fragment>', FRAG_MAIN)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = jvRough;')
          .replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( jvNW, 0.0 ) ).xyz );')
          .replace('#include <lights_fragment_begin>', sunLights())
          .replace('#include <lights_fragment_maps>', FRAG_REFL);
    };
    mat.customProgramCacheKey = () => 'jv-sea';
    this.mesh = new THREE.Mesh(makeSeaGeometry(), mat);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);

    this.wake = []; // { x, z, t, s }
    this.wakeClock = 0;
    this.spray = new Spray(scene);
  }

  // the ground height under the water, from the terrain heightmap
  setGround(heightAt, n, cell) {
    const data = new Uint16Array(n * n);
    for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) data[z * n + x] = THREE.DataUtils.toHalfFloat(Math.max(-500, Math.min(500, heightAt(x * cell, z * cell))));
    const tex = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.HalfFloatType);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    this.uniforms.uDepth.value = tex;
    this.uniforms.uDepthOff.value = cell / 2;
  }

  // how sharp the reflection is (part of the graphics quality)
  setQuality(reflScale) {
    this.reflScale = reflScale;
  }

  // dt: seconds; jetPos/jetVel: the jet (or null when it isn't flying); groundAt: terrain height
  update(dt, camera, jetPos, jetVel, groundAt) {
    this.time += dt;
    const u = this.uniforms;
    u.uTime.value = this.time % 1000;

    // the mesh follows the camera (snapped to whole meters)
    const ox = Math.round(camera.position.x), oz = Math.round(camera.position.z);
    this.mesh.position.set(ox, 0, oz);
    const size = sunShadow.uMapSize.value;
    u.uOrigin.value.set(((ox % size) + size) % size, ((oz % size) + size) % size);
    // every wave's phase at the mesh center (in double precision here, so far-away places stay smooth)
    for (let i = 0; i < N_WAVES; i++) {
      const w = WAVES[i];
      const ph = (w.k * (w.dx * ox + w.dz * oz) + w.ph - w.w * this.time) % TAU;
      u.uPh.value[i >> 2].setComponent(i & 3, ph);
    }

    // wake and spray when flying low over water
    let strength = 0;
    if (jetPos && groundAt(jetPos.x, jetPos.z) < -0.5) {
      const h = jetPos.y;
      const speed = Math.hypot(jetVel.x, jetVel.z);
      strength = Math.pow(Math.max(0, 1 - h / 32), 1.5) * Math.min(1, speed / 140);
    }
    this.wakeClock -= dt;
    const last = this.wake[0];
    // a new track starts at strength 0, so it doesn't join up with an old one
    if (strength > 0 && last && last.s === 0) this.wake.unshift({ x: jetPos.x, z: jetPos.z, t: this.time, s: 0 });
    if (this.wakeClock <= 0 && (strength > 0 || (last && last.s > 0))) {
      this.wakeClock = WAKE_EVERY;
      this.wake.unshift({ x: jetPos ? jetPos.x : last.x, z: jetPos ? jetPos.z : last.z, t: this.time, s: strength });
    }
    while (this.wake.length > WAKE_N || (this.wake.length && this.time - this.wake[this.wake.length - 1].t > WAKE_LIFE)) this.wake.pop();
    // the newest point sits right under the jet
    const pts = this.wake.slice();
    if (strength > 0) pts.unshift({ x: jetPos.x, z: jetPos.z, t: this.time, s: strength });
    const n = Math.min(WAKE_N, pts.length);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const p = pts[i], lx = p.x - ox, lz = p.z - oz;
      u.uWake.value[i].set(lx, lz, this.time - p.t, p.s);
      x0 = Math.min(x0, lx); z0 = Math.min(z0, lz); x1 = Math.max(x1, lx); z1 = Math.max(z1, lz);
    }
    const pad = 3 + WAKE_LIFE * 5 * 1.7;
    u.uWakeBox.value.set(x0 - pad, z0 - pad, x1 + pad, z1 + pad);
    u.uWakeCount.value = n;

    this.spray.update(dt, strength, jetPos, jetVel, camera, this.renderer);
  }

  // render the scene mirrored in the water (call right before the normal render).
  // sky: the sky mesh. Its shader writes screen colors directly, so in the mirror picture
  // (which holds linear light) it gets a copy that converts them, to match the real sky.
  // cloudMat: the clouds' material. The mirror sees their undersides, which get almost no
  // light in the game, so there (only in the reflection) they glow light grey like real ones.
  renderReflection(renderer, scene, camera, sky = null, cloudMat = null) {
    if (sky && !this.skyMat) {
      this.skyMat = sky.material.clone();
      this.skyMat.fragmentShader = sky.material.fragmentShader.replace(/}\s*$/, ' gl_FragColor.rgb = pow( gl_FragColor.rgb, vec3( 2.2 ) ); }');
    }
    camera.updateMatrixWorld();
    const cam = camera.position;
    if (cam.y < 0.3) return;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(16, Math.round(size.x * this.reflScale)), h = Math.max(16, Math.round(size.y * this.reflScale));
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);

    // the mirror camera: the same camera, flipped under the water surface (y = 0)
    const rc = this.reflCam;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    rc.position.set(cam.x, -cam.y, cam.z);
    rc.up.set(up.x, -up.y, up.z);
    rc.lookAt(rc.position.x + fwd.x, rc.position.y - fwd.y, rc.position.z + fwd.z);
    rc.far = camera.far;
    rc.updateMatrixWorld();
    rc.projectionMatrix.copy(camera.projectionMatrix);

    // where each bit of water finds its reflection in that picture
    this.uniforms.uReflMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse);

    // don't draw anything under the water in the mirror (oblique near plane)
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0).applyMatrix4(rc.matrixWorldInverse);
    const clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = rc.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x;
    e[6] = clip.y;
    e[10] = clip.z + 1;
    e[14] = clip.w;
    rc.projectionMatrixInverse.copy(rc.projectionMatrix).invert();

    this.mesh.visible = false;
    this.spray.points.visible = false;
    const autoShadow = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false; // reuse this frame's shadows
    const skyMat = sky ? sky.material : null;
    if (sky) sky.material = this.skyMat;
    const cloudGlow = cloudMat ? cloudMat.emissive.getHex() : 0;
    if (cloudMat) cloudMat.emissive.setHex(0xa9b4c0);
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(scene, rc);
    renderer.setRenderTarget(null);
    if (sky) sky.material = skyMat;
    if (cloudMat) cloudMat.emissive.setHex(cloudGlow);
    renderer.shadowMap.autoUpdate = autoShadow;
    this.mesh.visible = true;
    this.spray.points.visible = true;
  }
}

// ---------- spray: soft white puffs thrown up behind the jet ----------
class Spray {
  constructor(scene, n = 500) {
    this.n = n;
    this.next = 0;
    this.carry = 0;
    this.p = new Float32Array(n * 3);
    this.v = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n).fill(1);
    this.size = new Float32Array(n);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    geo.setAttribute('aLife', new THREE.BufferAttribute(new Float32Array(n), 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uScale: { value: 300 } },
      vertexShader: /* glsl */ `
        attribute float aLife; attribute float aSize; uniform float uScale; varying float vL;
        void main() {
          vL = aLife;
          vec4 mv = modelViewMatrix * vec4( position, 1.0 );
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aLife > 0.0 ? aSize * uScale / max( 1.0, - mv.z ) : 0.0;
        }`,
      fragmentShader: /* glsl */ `
        varying float vL;
        void main() {
          vec2 c = gl_PointCoord * 2.0 - 1.0;
          float r = dot( c, c );
          if ( r > 1.0 ) discard;
          gl_FragColor = vec4( 0.93, 0.97, 1.0, ( 1.0 - r ) * vL * 0.4 );
        }`,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  update(dt, strength, jetPos, jetVel, camera, renderer) {
    const { p, v, life, max, size, n } = this;
    // new spray, more the lower and faster you fly
    if (strength > 0) {
      this.carry += dt * 220 * strength;
      while (this.carry >= 1) {
        this.carry -= 1;
        const i = this.next;
        this.next = (this.next + 1) % n;
        const a = Math.random() * TAU, r = Math.random() * 4;
        p[i * 3] = jetPos.x + Math.cos(a) * r;
        p[i * 3 + 1] = 0.3;
        p[i * 3 + 2] = jetPos.z + Math.sin(a) * r;
        v[i * 3] = jetVel.x * 0.35 + Math.cos(a) * (4 + Math.random() * 10);
        v[i * 3 + 1] = 4 + Math.random() * 16 * strength;
        v[i * 3 + 2] = jetVel.z * 0.35 + Math.sin(a) * (4 + Math.random() * 10);
        max[i] = life[i] = 0.9 + Math.random() * 1.1;
        size[i] = 1.2 + Math.random() * 2.2;
      }
    }
    const al = this.points.geometry.attributes.aLife, as = this.points.geometry.attributes.aSize;
    const drag = Math.exp(-1.6 * dt);
    for (let i = 0; i < n; i++) {
      if (life[i] <= 0) {
        al.array[i] = 0;
        continue;
      }
      life[i] -= dt;
      v[i * 3] *= drag;
      v[i * 3 + 2] *= drag;
      v[i * 3 + 1] = v[i * 3 + 1] * drag - G * dt;
      p[i * 3] += v[i * 3] * dt;
      p[i * 3 + 1] = Math.max(0, p[i * 3 + 1] + v[i * 3 + 1] * dt);
      p[i * 3 + 2] += v[i * 3 + 2] * dt;
      const t = Math.max(0, life[i] / max[i]);
      al.array[i] = t;
      as.array[i] = size[i] * (1 + (1 - t) * 2.5); // puffs grow as they fade
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    al.needsUpdate = true;
    as.needsUpdate = true;
    // point size in pixels per meter at 1 m away
    const h = renderer.getDrawingBufferSize(new THREE.Vector2()).y;
    this.mat.uniforms.uScale.value = h / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  }
}
