// The sky and the air.
//   - the sky: Rayleigh + Mie single scattering (skymodel.js), worked out once as a small
//     picture, with the sun about 10 degrees above the horizon
//   - the air: after the scene is drawn, rays march through the air between the camera and
//     what each pixel sees, adding Rayleigh, Mie and height fog. At every step they check
//     whether the mountains block the sun there, so shadowed air stays dark: light shafts.
//     (The air changes slowly across the screen, so it's marched at half the resolution,
//     together with the clouds, and blended back in at full size, each pixel taking its
//     neighbours that see about as far as it does. Thin things and edges that none of them
//     match march their own ray.)
//   - far away, everything fades into the colour of the sky
import * as THREE from 'three';
import * as S from './skymodel.js';
import { CLOUD_GLSL, cloudUniforms } from './clouds.js';

const v3 = (a) => `vec3(${a.map((x) => x.toFixed(9)).join(', ')})`;

export const SUN_DIR = new THREE.Vector3(...S.sunDirection(10));
const SUN_T = S.sunTransmittance(SUN_DIR.toArray(), 0); // sunlight left after the air (RGB)
const SUN_MAX = Math.max(...SUN_T);
export const SUN_COLOR = new THREE.Color().setRGB(SUN_T[0] / SUN_MAX, SUN_T[1] / SUN_MAX, SUN_T[2] / SUN_MAX);
export const SUN_INTENSITY = S.SUN_E * SUN_MAX;

// the sky picture: around (x) and up (y, squeezed toward the horizon)
const LUT_W = 128, LUT_H = 64;
const lutData = S.skyLut(SUN_DIR.toArray(), LUT_W, LUT_H);
const lut = new THREE.DataTexture(Uint16Array.from(lutData, THREE.DataUtils.toHalfFloat), LUT_W, LUT_H, THREE.RGBAFormat, THREE.HalfFloatType);
lut.wrapS = THREE.RepeatWrapping;
lut.wrapT = THREE.ClampToEdgeWrapping;
lut.magFilter = lut.minFilter = THREE.LinearFilter;
lut.needsUpdate = true;

// average sky light (for light scattered into the air from the whole sky) and the horizon colour
const avg = [0, 0, 0], hor = [0, 0, 0];
let wsum = 0;
for (let y = 0; y < LUT_H; y++) {
  const el = ((y + 0.5) / LUT_H) ** 2 * (Math.PI / 2);
  const w = Math.cos(el) * ((y + 0.5) / LUT_H); // solid angle per texel (el = v^2 * 90 degrees)
  for (let x = 0; x < LUT_W; x++) {
    const i = (y * LUT_W + x) * 4;
    for (let c = 0; c < 3; c++) {
      avg[c] += lutData[i + c] * w;
      if (y === 1) hor[c] += lutData[i + c] / LUT_W;
    }
    wsum += w;
  }
}
const AMBIENT = avg.map((c) => c / wsum);
export const HORIZON_COLOR = new THREE.Color().setRGB(...hor);
cloudUniforms.uCloudSun.value.set(...SUN_T).multiplyScalar(S.SUN_E);
cloudUniforms.uCloudAmb.value.set(...AMBIENT);
const IGN = 'fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) )'; // per-pixel jitter

const SKY_GLSL = /* glsl */ `
  uniform sampler2D uSkyLut;
  vec3 jvSky( vec3 d ) {
    float el = asin( clamp( d.y, 0.0, 1.0 ) );
    vec2 uv = vec2( atan( d.z, d.x ) / 6.2831853 + 0.5, sqrt( el / 1.5707963 ) );
    // below the horizon (the hazy ground far away, seen from up high): darker the steeper down
    return texture2D( uSkyLut, uv ).rgb * mix( 1.0, 0.45, smoothstep( 0.0, -0.4, d.y ) );
  }
`;

// The march through the air between the camera and what a pixel sees (D meters along d).
// Lc, Tcl: the light and see-through of the air in front of the clouds (tc meters away);
// L, T: the same for all of it. The host shader declares uShadowH, uShadowOff, uMapSize,
// uCamPos and uSunDir.
const AIR_GLSL = /* glsl */ `
  uniform vec3 uSunE;     // sunlight reaching the low air
  uniform vec3 uAmb;      // average sky light
  uniform int uSteps;
  uniform float uFogD;
  uniform float uFogH;
  const vec3 BETA_R = ${v3(S.BETA_R)};
  const float BETA_M = ${S.BETA_M.toExponential(6)};
  const float BETA_M_EXT = ${S.BETA_M_EXT.toExponential(6)};
  float jvHG( float mu, float g ) {
    float k = 1.0 + g * g - 2.0 * g * mu;
    return ( 1.0 - g * g ) / ( 12.5663706 * k * sqrt( k ) );
  }
  void jvAir( vec3 d, float D, float tc, float jit, out vec3 Lc, out vec3 Tcl, out vec3 L, out vec3 T ) {
    float mu = dot( d, uSunDir );
    float pR = 0.0596831 * ( 1.0 + mu * mu );
    float pM = jvHG( mu, 0.6 );
    T = vec3( 1.0 ); L = vec3( 0.0 );
    Lc = vec3( 0.0 ); Tcl = vec3( 1.0 );
    bool got = false;
    float prev = 0.0;
    for ( int i = 0; i < 64; i ++ ) {
      if ( i >= uSteps ) break;
      float s = ( float( i ) + jit ) / float( uSteps );
      float t = D * s * s; // more steps close to the camera
      if ( ! got && t >= tc ) { got = true; Lc = L; Tcl = T; }
      float dt = t - prev;
      prev = t;
      vec3 p = uCamPos + d * t;
      float y = max( p.y, 0.0 );
      float rR = exp( - y / ${S.H_R.toFixed(1)} ), rM = exp( - y / ${S.H_M.toFixed(1)} );
      float fog = uFogD * exp( - y / uFogH );
      vec3 sR = BETA_R * rR;
      float sM = BETA_M * rM + fog;
      vec3 ext = sR + BETA_M_EXT * rM + fog;
      // do the mountains block the sun here?
      float sh = texture2D( uShadowH, ( p.xz + uShadowOff ) / uMapSize ).r;
      float lit = smoothstep( - 25.0, 25.0, p.y - sh );
      vec3 src = uSunE * lit * ( sR * pR + sM * pM ) + ( sR + sM ) * uAmb;
      vec3 a = exp( - ext * dt );
      L += T * src * ( 1.0 - a ) / ext;
      T *= a;
    }
    if ( ! got ) { Lc = L; Tcl = T; }
  }
`;

// ---------- the sky dome ----------
// Two looks: the plain sky (for the scene; the air pass adds the real clouds), and the sky with
// cheap clouds for the water's mirror. They're separate shaders because the cloud code makes a
// shader slow to run even where it's skipped, so the plain one stays light.
// (useMirror(true / false) switches the dome between them)
export function makeSky() {
  const sunDisc = new THREE.Vector3(...SUN_T).multiplyScalar(S.SUN_E * 9); // bright, but not so bright it overflows
  const uniforms = Object.assign({ uSkyLut: { value: lut }, uSunDir: { value: SUN_DIR }, uSunDisc: { value: sunDisc } }, cloudUniforms);
  const make = (clouds) =>
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        uniform vec3 uSunDir;
        uniform vec3 uSunDisc;
        uniform vec3 uCloudCam;
        varying vec3 vDir;
        #define JV_SUNVIS( p ) 1.0
        ${clouds ? CLOUD_GLSL : ''}
        void main() {
          vec3 d = normalize( vDir );
          vec3 c = jvSky( d );
          c += uSunDisc * smoothstep( 0.99994, 0.99997, dot( d, uSunDir ) ); // the sun itself
          ${
            clouds
              ? /* glsl */ `
          // in the water's mirror: the clouds, cheaply (the real ones are drawn by the air pass)
          if ( d.y > 0.0 ) {
            vec3 Cc; float Tc, tc;
            jvClouds( uCloudCam, d, 30000.0, jvHash( gl_FragCoord.xy ), 12, 2, false, Cc, Tc, tc );
            Cc = mix( Cc, jvSky( d ) * ( 1.0 - Tc ), smoothstep( 9000.0, 24000.0, tc * length( d.xz ) ) );
            c = c * Tc + Cc;
          }`
              : ''
          }
          gl_FragColor = vec4( c, 1.0 ); // linear light (the film finish tone maps it)
        }`,
    });
  const plain = make(false), mirror = make(true);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(20000, 32, 16), plain);
  sky.renderOrder = 1; // after the ground, sea and jet, so it's only worked out where it shows
  sky.frustumCulled = false;
  sky.useMirror = (on) => (sky.material = on ? mirror : plain);
  return sky;
}

// ---------- where the mountains' shadow reaches in the air ----------
// For every spot: the height below which the sun is blocked by the mountains toward the sun.
// A point in the air is in shadow if it's lower than that. (n x n, every 'cell' meters)
export function makeShadowHeight(heightAt, n, cell, maxH) {
  const hl = Math.hypot(SUN_DIR.x, SUN_DIR.z);
  const dx = SUN_DIR.x / hl, dz = SUN_DIR.z / hl, rise = SUN_DIR.y / hl;
  const data = new Uint16Array(n * n);
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      const wx = x * cell, wz = z * cell;
      let best = -1000;
      for (let t = cell * 0.5; maxH - t * rise > best; t += Math.max(cell * 0.5, t * 0.06)) {
        const v = heightAt(wx + dx * t, wz + dz * t) - t * rise;
        if (v > best) best = v;
      }
      data[z * n + x] = THREE.DataUtils.toHalfFloat(best);
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.HalfFloatType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// ---------- the air pass ----------
export class Atmosphere {
  constructor(renderer) {
    this.renderer = renderer;
    this.far = 4000; // where everything has faded into the sky
    this.steps = 24;
    this.samples = 0;
    this.mapSize = 30720;
    this.makeTarget(4, 4);
    this.uniforms = {
      tColor: { value: null },
      tDepth: { value: null },
      uSkyLut: { value: lut },
      uShadowH: { value: null },
      uShadowOff: { value: 0 },
      uMapSize: { value: this.mapSize },
      uInvProj: { value: new THREE.Matrix4() },
      uCamRot: { value: new THREE.Matrix4() },
      uCamPos: { value: new THREE.Vector3() },
      uSunDir: { value: SUN_DIR },
      uSunE: { value: new THREE.Vector3(...SUN_T).multiplyScalar(S.SUN_E) },
      uAmb: { value: new THREE.Vector3(...AMBIENT) },
      uFar: { value: this.far },
      uSteps: { value: this.steps },
      uFogD: { value: 1.5e-4 }, // height fog: density at sea level (per meter)...
      uFogH: { value: 320 }, // ...halving every ~220 m up
      tCloud: { value: null }, // the clouds, marched at half the resolution: light + how much shows through
      tCloudD: { value: null }, // ...how far away they are, and how far away the scene behind them is
      tAirA: { value: null }, // the air (also at half the resolution): its light, with the clouds'...
      tAirB: { value: null }, // ...and how much of the scene shows through
      uFullSize: { value: new THREE.Vector2(1, 1) },
      uCloudDiv: { value: 2 }, // (1 = full size, for small screens and low graphics)
      uSeed: { value: 0 }, // changes the jitter (recordings average several pictures, so the grain smooths out)
    };
    Object.assign(this.uniforms, cloudUniforms);
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D tColor;
        uniform sampler2D tDepth;
        uniform sampler2D uShadowH;
        uniform float uShadowOff;
        uniform float uMapSize;
        uniform mat4 uInvProj;
        uniform mat4 uCamRot;
        uniform vec3 uCamPos;   // x, z wrapped to the map size
        uniform vec3 uSunDir;
        uniform float uFar;
        uniform sampler2D tCloud;
        uniform sampler2D tCloudD;
        uniform sampler2D tAirA;
        uniform sampler2D tAirB;
        uniform float uCloudDiv;
        uniform float uSeed;
        varying vec2 vUv;
        ${SKY_GLSL}
        ${AIR_GLSL}
        void main() {
          vec3 col = texture2D( tColor, vUv ).rgb;
          float z = texture2D( tDepth, vUv ).r;
          vec4 vp = uInvProj * vec4( vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0 );
          vp.xyz /= vp.w;
          vec3 d = normalize( mat3( uCamRot ) * vp.xyz );
          float dist = z >= 1.0 ? 1e9 : length( vp.xyz );

          // far things (counted along the ground, where the world ends) fade into the sky
          float jvFlat = max( length( d.xz ), 0.05 );
          if ( z < 1.0 ) col = mix( col, jvSky( d ), smoothstep( uFar * 0.55, uFar, dist * jvFlat ) );

          // the clouds and the air (marched at half the resolution by the cloud pass): blend the
          // 4 nearest, but mostly the ones about as far away as what this pixel sees, so the
          // edges of the jet and the mountains stay sharp
          ivec2 csz = textureSize( tCloud, 0 );
          vec2 hp = floor( gl_FragCoord.xy ) / uCloudDiv;
          ivec2 c0 = ivec2( floor( hp ) );
          vec2 cf = hp - vec2( c0 );
          float myD = log( clamp( dist, 1.0, 60000.0 ) );
          vec4 acc = vec4( 0.0 );
          vec3 airA = vec3( 0.0 ), airB = vec3( 0.0 );
          float wsum = 0.0, tcA = 0.0, tcW = 0.0, best = 1e9;
          for ( int k = 0; k < 4; k ++ ) {
            ivec2 o = ivec2( k - 2 * ( k / 2 ), k / 2 );
            ivec2 q = min( c0 + o, csz - 1 );
            vec4 cl = texelFetch( tCloud, q, 0 );
            vec2 cd = texelFetch( tCloudD, q, 0 ).xy;
            float bw = mix( 1.0 - cf.x, cf.x, float( o.x ) ) * mix( 1.0 - cf.y, cf.y, float( o.y ) );
            float diff = abs( log( max( cd.y, 1.0 ) ) - myD );
            if ( bw > 0.0 ) best = min( best, diff );
            float w = bw * ( exp( - diff * 25.0 ) + 1e-4 );
            acc += cl * w;
            airA += texelFetch( tAirA, q, 0 ).rgb * w;
            airB += texelFetch( tAirB, q, 0 ).rgb * w;
            wsum += w;
            float wt = w * ( 1.0 - cl.a ) + 1e-6;
            tcA += cd.x * wt;
            tcW += wt;
          }
          wsum = max( wsum, 1e-8 );
          // one of them sees about the same thing: its air is right for this pixel too
          // (A: the light of the air and the clouds, B: how much of the scene shows through)
          if ( best < 0.04 ) {
            gl_FragColor = vec4( airA / wsum + airB / wsum * col, 1.0 );
            return;
          }
          // a thin thing or an edge none of them sees: march the air for this pixel itself
          acc /= wsum;
          vec3 Cc = acc.rgb;
          float Tc = acc.a;
          float tc = Tc > 0.999 ? 1e9 : tcA / tcW;
          vec3 Lc, Tcl, L, T;
          jvAir( d, min( dist, uFar / jvFlat ), tc, fract( ${IGN} + uSeed * 0.618034 ), Lc, Tcl, L, T );
          // air in front of the clouds, the clouds, then the rest of the air and the scene behind
          // (still bright, linear light: the film finish in film.js tone maps it)
          gl_FragColor = vec4( Lc + Tcl * Cc + Tc * ( L - Lc + T * col ), 1.0 );
        }`,
    });
    // the clouds, at half the resolution (one ray for every 2 x 2 pixels; full size on small screens)
    this.cloudMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D tDepth;
        uniform sampler2D uShadowH;
        uniform float uShadowOff;
        uniform float uMapSize;
        uniform mat4 uInvProj;
        uniform mat4 uCamRot;
        uniform vec3 uCamPos;
        uniform vec3 uSunDir;
        uniform vec2 uFullSize;
        uniform float uCloudDiv;
        uniform float uSeed;
        uniform float uFar;
        layout( location = 0 ) out vec4 oCloud;
        layout( location = 1 ) out vec4 oDist;
        layout( location = 2 ) out vec4 oAirA;
        layout( location = 3 ) out vec4 oAirB;
        ${SKY_GLSL}
        ${AIR_GLSL}
        #define JV_SUNVIS( p ) smoothstep( - 25.0, 25.0, ( p ).y - texture2D( uShadowH, ( ( p ).xz + uShadowOff ) / uMapSize ).r )
        ${CLOUD_GLSL}
        void main() {
          // this texel stands for the full-size pixel at (twice) its position
          ivec2 fp = min( ivec2( gl_FragCoord.xy ) * int( uCloudDiv ), ivec2( uFullSize ) - 1 );
          vec2 uv = ( vec2( fp ) + 0.5 ) / uFullSize;
          float z = texelFetch( tDepth, fp, 0 ).r;
          vec4 vp = uInvProj * vec4( uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0 );
          vp.xyz /= vp.w;
          vec3 d = normalize( mat3( uCamRot ) * vp.xyz );
          float dist = z >= 1.0 ? 1e9 : length( vp.xyz );
          // (jittered start: grain instead of banding)
          vec3 Cc; float Tc, tc;
          jvClouds( uCamPos, d, min( dist, 40000.0 ), jvHash( gl_FragCoord.xy + uSeed * vec2( 37.13, 17.71 ) ), uCloudSteps, uLightSteps, true, Cc, Tc, tc );
          Cc = mix( Cc, jvSky( d ) * ( 1.0 - Tc ), smoothstep( 9000.0, 24000.0, tc * max( length( d.xz ), 0.05 ) ) ); // far clouds fade into the sky
          oCloud = vec4( Cc, Tc );
          oDist = vec4( min( tc, 60000.0 ), min( dist, 60000.0 ), 0.0, 1.0 );
          // then the air from the camera to what this pixel sees, around the clouds:
          // the picture is airA + airB * scene (the air pass puts them together at full size)
          vec3 Lc, Tcl, L, T;
          float jvFlat = max( length( d.xz ), 0.05 );
          jvAir( d, min( dist, uFar / jvFlat ), tc, fract( ${IGN} + uSeed * 0.618034 ), Lc, Tcl, L, T );
          oAirA = vec4( Lc + Tcl * Cc + Tc * ( L - Lc ), 1.0 );
          oAirB = vec4( Tc * T, 1.0 );
        }`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quad);
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  makeTarget(w, h) {
    if (this.rt) {
      this.rt.depthTexture.dispose();
      this.rt.dispose();
      this.crt.dispose();
    }
    const floatOk = this.renderer.extensions.has('EXT_color_buffer_float');
    const halfOk = floatOk || this.renderer.extensions.has('EXT_color_buffer_half_float');
    // the scene's picture: bright (HDR) colours in 4 bytes per sample where the browser can
    // (half the memory traffic of 8, which matters with edge smoothing's 4 samples per pixel)
    this.rt = new THREE.WebGLRenderTarget(w, h, {
      type: halfOk ? THREE.HalfFloatType : THREE.UnsignedByteType,
      ...(floatOk ? { format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F' } : {}),
      samples: this.samples,
      depthTexture: new THREE.DepthTexture(w, h),
    });
    this.rtSamples = this.samples;
    const div = w >= 1280 ? 2 : 1;
    if (this.uniforms) this.uniforms.uCloudDiv.value = div; // (not made yet the very first time)
    this.crt = new THREE.WebGLRenderTarget(Math.ceil(w / div), Math.ceil(h / div), {
      count: 4, // the clouds' light, their distance, the air's light, how much shows through
      type: halfOk ? THREE.HalfFloatType : THREE.FloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
    });
  }

  // mountains' shadow in the air (after the terrain loads)
  setGround(heightAt, mapN, mapCell, maxH) {
    const n = mapN / 2, cell = mapCell * 2; // half the terrain's detail is plenty for the air
    this.uniforms.uShadowH.value = makeShadowHeight(heightAt, n, cell, maxH);
    this.uniforms.uShadowOff.value = cell / 2;
    this.uniforms.uMapSize.value = this.mapSize = n * cell;
  }

  setQuality(steps, samples, far) {
    this.steps = steps;
    this.samples = samples;
    this.far = far;
  }

  // draw the scene, then the air over it, into 'target' (the film finish's picture)
  render(scene, camera, target = null, seed = 0) {
    const r = this.renderer;
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    if (this.rt.width !== size.x || this.rt.height !== size.y || this.rtSamples !== this.samples) this.makeTarget(size.x, size.y);
    r.setRenderTarget(this.rt);
    r.render(scene, camera);
    r.setRenderTarget(null);

    const u = this.uniforms;
    u.tColor.value = this.rt.texture;
    u.tDepth.value = this.rt.depthTexture;
    u.uInvProj.value.copy(camera.projectionMatrixInverse);
    u.uCamRot.value.copy(camera.matrixWorld);
    const m = this.mapSize, c = camera.position;
    u.uCamPos.value.set(((c.x % m) + m) % m, c.y, ((c.z % m) + m) % m);
    u.uFar.value = this.far;
    u.uSteps.value = this.steps;
    u.uFullSize.value.set(size.x, size.y);
    u.uSeed.value = seed;
    // the clouds first (half size), then the air over everything
    this.quad.material = this.cloudMat;
    r.setRenderTarget(this.crt);
    r.render(this.quadScene, this.quadCam);
    r.setRenderTarget(null);
    u.tCloud.value = this.crt.textures[0];
    u.tCloudD.value = this.crt.textures[1];
    u.tAirA.value = this.crt.textures[2];
    u.tAirB.value = this.crt.textures[3];
    this.quad.material = this.mat;
    r.setRenderTarget(target);
    r.render(this.quadScene, this.quadCam);
    r.setRenderTarget(null);
  }
}
