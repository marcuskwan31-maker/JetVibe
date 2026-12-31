// The sky and the air.
//   - the sky: Rayleigh + Mie single scattering (skymodel.js), worked out once as a small
//     picture for every time of day (setTime)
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
import { sunShadow, SHADOW_UV } from './materials.js';
import { pictureSize } from './picture.js';

const v3 = (a) => `vec3(${a.map((x) => x.toFixed(9)).join(', ')})`;

// ---------- the time of day ----------
// sun: [height above the horizon, direction (east = 0, south = 90)] in degrees; fog: how misty the
// low air is and how high the mist reaches; exposure: the camera's; night: moonlight and stars
export const TIMES = {
  morning: { name: 'Morning', sun: [13, 42], fog: [3.2e-5, 260], exposure: 1.12 },
  day: { name: 'Day', sun: [44, 128], fog: [0.35e-5, 700], exposure: 0.72 },
  golden: { name: 'Golden hour', sun: [8.5, 158], fog: [2.4e-5, 420], exposure: 1.15 },
  night: { name: 'Night', sun: [38, 120], fog: [1.0e-5, 400], exposure: 2.1, night: 1 },
};
const MOON = [0.022, 0.03, 0.046]; // moonlight, compared to sunlight

// ---------- the weather ----------
// 'clear' is the normal look (nothing below changes it). grey: how bright the closed sky is, compared to
// all the light of a clear one, and its colour; sun, inCloud: how much sunlight is left (below the clouds, and
// in them); dark: how dark the bottom of the clouds is; cover: where there are clouds (see jvLayer); fog: more mist, as in TIMES; top: between these heights
// you come out into the sun; lamps: lights that are on; wet: wet runways; rain, gust: how much; flashes: lightning
export const WEATHER = {
  clear: { name: 'Clear' },
  rain: { name: 'Rain', grey: 0.27, tint: [0.9, 0.99, 1.1], sun: 0.08, inCloud: 0.2, dark: 0.8, cover: [0.33, 0.72], fog: [6.5e-5, 1000], top: [2250, 3150], exposure: 1.25, lamps: 0.3, wet: 0.85, rain: 0.6, gust: 0.4 },
  storm: { name: 'Storm', long: 'Thunderstorm', grey: 0.115, tint: [0.85, 0.99, 1.13], sun: 0.03, inCloud: 0.05, dark: 0.55, cover: [0.27, 0.66], fog: [1.15e-4, 1200], top: [2250, 3200], exposure: 1.2, lamps: 0.65, wet: 1, rain: 1, gust: 1, flashes: true },
  fog: { name: 'Fog', grey: 0.5, tint: [0.98, 1.0, 1.03], sun: 0.3, inCloud: 0.7, fog: [1.6e-3, 125], top: [120, 620], exposure: 1.02, lamps: 0.6, wet: 0.35 },
};

// the light right now (everything else reads these; setTime changes them)
export const light = {
  id: '', time: null, night: 0, exposure: 1,
  dir: new THREE.Vector3(0, 1, 0), // towards the sun (or the moon)
  color: new THREE.Color(), intensity: 1, horizon: new THREE.Color(),
  sunE: new THREE.Vector3(), ambient: new THREE.Vector3(), disc: new THREE.Vector3(),
  weather: WEATHER.clear, over: 0, stamp: 0, fog: [0, 1], // over: how much of the grey sky counts right here; stamp: goes up when the light changes
  calm: new THREE.Vector3(), under: new THREE.Vector3(), // (the average sky light, and the clouds', without a flash of lightning)
};
const base = { sunE: new THREE.Vector3(), ambient: new THREE.Vector3(), disc: new THREE.Vector3(), horizon: new THREE.Color(), intensity: 1, data: null }; // clear weather

// the sky picture: around (x) and up (y, squeezed toward the horizon)
const LUT_W = 128, LUT_H = 64;
const lut = new THREE.DataTexture(new Uint16Array(LUT_W * LUT_H * 4), LUT_W, LUT_H, THREE.RGBAFormat, THREE.HalfFloatType);
lut.wrapS = THREE.RepeatWrapping;
lut.wrapT = THREE.ClampToEdgeWrapping;
lut.magFilter = lut.minFilter = THREE.LinearFilter;
const uNight = { value: 0 };

export function setTime(id, weather = 'clear') {
  const T = TIMES[id] || TIMES.day;
  light.weather = WEATHER[weather] || WEATHER.clear;
  light.id = id;
  light.time = T;
  light.night = uNight.value = T.night || 0;
  light.exposure = T.exposure;
  light.dir.set(...S.sunDirection(T.sun[0], (T.sun[1] * Math.PI) / 180));
  const dir = light.dir.toArray(), k = T.night ? MOON : [1, 1, 1];
  const sunT = S.sunTransmittance(dir, 0).map((c, i) => c * k[i]), max = Math.max(...sunT); // light left after the air
  light.color.setRGB(sunT[0] / max, sunT[1] / max, sunT[2] / max);
  light.intensity = S.SUN_E * max;
  light.sunE.set(...sunT).multiplyScalar(S.SUN_E);
  light.disc.copy(light.sunE).multiplyScalar(T.night ? 14 : 9); // bright, but not so bright it overflows

  // the sky, its average light (scattered into the air) and its colour at the horizon
  const data = S.skyLut(dir, LUT_W, LUT_H), avg = [0, 0, 0], hor = [0, 0, 0];
  let wsum = 0;
  for (let y = 0; y < LUT_H; y++) {
    const el = ((y + 0.5) / LUT_H) ** 2 * (Math.PI / 2);
    const w = Math.cos(el) * ((y + 0.5) / LUT_H); // solid angle per texel (el = v^2 * 90 degrees)
    for (let x = 0; x < LUT_W; x++) {
      const i = (y * LUT_W + x) * 4;
      for (let c = 0; c < 3; c++) {
        data[i + c] *= k[c];
        avg[c] += data[i + c] * w;
        if (y === 1) hor[c] += data[i + c] / LUT_W;
      }
      wsum += w;
    }
  }
  light.ambient.set(...avg).divideScalar(wsum);
  light.horizon.setRGB(...hor);
  for (const k of ['sunE', 'ambient', 'disc', 'horizon']) base[k].copy(light[k]);
  base.intensity = light.intensity;
  base.data = data;
  const W = light.weather, F = T.fog;
  // (two kinds of mist can't both be shown: the thicker one wins)
  light.fog = W.fog ? (W.fog[0] > F[0] ? W.fog : [F[0] + W.fog[0], Math.max(F[1], W.fog[1])]) : F;
  cloudUniforms.uCover.value.set(...(W.cover || [0.55, 0.9]));
  overcast(W.grey ? 1 : 0);
}
// how much of the weather's grey sky counts: 1 below the clouds, 0 above them in the sun
export function overcast(k) {
  const W = light.weather, b = base, C = cloudUniforms, D = b.data, out = lut.image.data, half = THREE.DataUtils.toHalfFloat;
  light.over = k;
  light.stamp++;
  for (const n of ['sunE', 'ambient', 'disc', 'horizon']) light[n].copy(b[n]);
  light.intensity = b.intensity;
  light.exposure = light.time.exposure;
  if (k > 0) {
    const G = W.grey * (light.night ? 1.9 : 1) * ((b.sunE.y * Math.max(0, light.dir.y)) / Math.PI + b.ambient.y), c = W.tint.map((t) => t * G), s = 1 - k * (1 - W.sun);
    light.sunE.multiplyScalar(s);
    light.intensity *= s;
    light.disc.multiplyScalar((1 - k) ** 3);
    light.exposure *= 1 + (W.exposure - 1) * k;
    for (const [i, n] of ['x', 'y', 'z'].entries()) light.ambient[n] += (c[i] - light.ambient[n]) * k;
    for (const [i, n] of ['r', 'g', 'b'].entries()) light.horizon[n] += (c[i] - light.horizon[n]) * k;
    for (let y = 0, i = 0; y < LUT_H; y++) {
      const up = 0.96 + 0.3 * Math.sin(((y + 0.5) / LUT_H) ** 2 * (Math.PI / 2)); // (a closed sky is brightest overhead)
      for (let x = 0; x < LUT_W; x++, i += 4) for (let j = 0; j < 3; j++) out[i + j] = half(D[i + j] + (c[j] * up - D[i + j]) * k);
    }
    C.uCloudSun.value.copy(b.sunE).multiplyScalar(1 - k * (1 - W.inCloud));
  } else {
    for (let i = 0; i < D.length; i++) out[i] = half(D[i]);
    C.uCloudSun.value.copy(light.sunE);
  }
  lut.needsUpdate = true;
  light.calm.copy(light.ambient);
  C.uCloudAmb.value.copy(light.ambient).multiplyScalar(1 - k * (1 - (W.dark || 1)));
  light.under.copy(C.uCloudAmb.value);
}
setTime('day');const IGN = 'fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) )'; // per-pixel jitter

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
// L, T: the same for all of it. The host shader declares uShadowH, uCamPos and uSunDir.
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
      vec3 sR = BETA_R * rR * 0.6; // (a clear day: less haze than average air)
      float sM = BETA_M * rM + fog;
      vec3 ext = max( sR + BETA_M_EXT * rM + fog, vec3( 1e-20 ) ); // (straight up, far out in space, there's nothing: without this it's 0 / 0 and a black hole in the sky)
      // do the mountains block the sun here?
      float sh = texture2D( uShadowH, ${SHADOW_UV("p.xz")} ).r;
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
  const uniforms = Object.assign({ uSkyLut: { value: lut }, uSunDir: { value: light.dir }, uSunDisc: { value: light.disc }, uNight }, cloudUniforms);
  const make = (clouds) =>
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.9999999; }',
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        uniform float uNight;
        uniform vec3 uSunDir;
        uniform vec3 uSunDisc;
        uniform vec3 uCloudCam;
        varying vec3 vDir;
        #define JV_SUNVIS( p ) 1.0
        ${clouds ? CLOUD_GLSL : ''}
        void main() {
          vec3 d = normalize( vDir );
          vec3 c = jvSky( d );
          if ( uNight > 0.5 && d.y > 0.0 ) {
            // stars: one in some of the cells of a grid over the sky
            vec3 g = d * 150.0, id = floor( g ), f = fract( g ) - 0.5;
            vec3 h = fract( sin( vec3( dot( id, vec3( 127.1, 311.7, 74.7 ) ), dot( id, vec3( 269.5, 183.3, 246.1 ) ), dot( id, vec3( 113.5, 271.9, 124.6 ) ) ) ) * 43758.5453 );
            float s = h.x > 0.93 ? smoothstep( 0.16, 0.0, length( f - ( h - 0.5 ) * 0.6 ) ) : 0.0;
            c += s * mix( vec3( 1.0, 0.85, 0.7 ), vec3( 0.75, 0.85, 1.0 ), h.y ) * h.z * h.z * 0.75 * smoothstep( 0.0, 0.25, d.y );
          }
          c += uSunDisc * mix( smoothstep( 0.99994, 0.99997, dot( d, uSunDir ) ), smoothstep( 0.99988, 0.99992, dot( d, uSunDir ) ), uNight ); // the sun itself
          ${
            clouds
              ? /* glsl */ `
          // in the water's mirror: the clouds, cheaply (the real ones are drawn by the air pass)
          if ( d.y > 0.0 ) {
            vec3 Cc; float Tc, tc;
            jvClouds( uCloudCam, d, 60000.0, jvHash( gl_FragCoord.xy ), 12, 2, false, Cc, Tc, tc );
            Cc = mix( Cc, jvSky( d ) * ( 1.0 - Tc ), smoothstep( 18000.0, 52000.0, tc * length( d.xz ) ) );
            c = c * Tc + Cc;
          }`
              : ''
          }
          gl_FragColor = vec4( c, 1.0 ); // linear light (the film finish tone maps it)
        }`,
    });
  const plain = make(false), mirror = make(true);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), plain);
  sky.renderOrder = 1; // after the ground, sea and jet, so it's only worked out where it shows
  sky.frustumCulled = false;
  sky.useMirror = (on) => (sky.material = on ? mirror : plain);
  return sky;
}

// ---------- the air pass ----------
export class Atmosphere {
  constructor(renderer) {
    this.renderer = renderer;
    this.far = 60000; // where everything has faded into the sky
    this.steps = 24;
    this.samples = 0;
    this.halfFrom = 1280; // from this width on, the clouds and the air are worked out at half the size
    this.makeTarget(4, 4);
    this.uniforms = {
      tColor: { value: null },
      tDepth: { value: null },
      uSkyLut: { value: lut },
      uShadowH: sunShadow.uShadowH,
      uInvProj: { value: new THREE.Matrix4() },
      uCamRot: { value: new THREE.Matrix4() },
      uCamPos: { value: new THREE.Vector3() },
      uSunDir: { value: light.dir },
      uSunE: { value: light.sunE },
      uAmb: { value: light.ambient },
      uFar: { value: this.far },
      uSteps: { value: this.steps },
      uFogD: { value: 1e-5 }, // height fog: density at sea level (per meter)...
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
        uniform mat4 uInvProj;
        uniform mat4 uCamRot;
        uniform vec3 uCamPos;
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
          float myD = log( clamp( dist, 1.0, 90000.0 ) );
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
        #define JV_SUNVIS( p ) smoothstep( - 25.0, 25.0, ( p ).y - texture2D( uShadowH, ${SHADOW_UV("( p ).xz")} ).r )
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
          jvClouds( uCamPos, d, min( dist, 70000.0 ), jvHash( gl_FragCoord.xy + uSeed * vec2( 37.13, 17.71 ) ), uCloudSteps, uLightSteps, true, Cc, Tc, tc );
          Cc = mix( Cc, jvSky( d ) * ( 1.0 - Tc ), smoothstep( 18000.0, 52000.0, tc * max( length( d.xz ), 0.05 ) ) ); // far clouds fade into the sky
          oCloud = vec4( Cc, Tc );
          oDist = vec4( min( tc, 60000.0 ), min( dist, 90000.0 ), 0.0, 1.0 );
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
    const div = w >= this.halfFrom ? 2 : 1;
    this.crtFrom = this.halfFrom;
    if (this.uniforms) this.uniforms.uCloudDiv.value = div; // (not made yet the very first time)
    this.crt = new THREE.WebGLRenderTarget(Math.ceil(w / div), Math.ceil(h / div), {
      count: 4, // the clouds' light, their distance, the air's light, how much shows through
      type: halfOk ? THREE.HalfFloatType : THREE.FloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
    });
  }

  setQuality(steps, samples, far, halfFrom = 1280) {
    this.halfFrom = halfFrom;
    this.steps = steps;
    this.samples = samples;
    this.far = far;
  }

  // draw the scene, then the air over it, into 'target' (the film finish's picture)
  render(scene, camera, target = null, seed = 0) {
    const r = this.renderer;
    const size = pictureSize(r);
    if (this.rt.width !== size.x || this.rt.height !== size.y || this.rtSamples !== this.samples || this.crtFrom !== this.halfFrom) this.makeTarget(size.x, size.y);
    r.setRenderTarget(this.rt);
    r.render(scene, camera);
    r.setRenderTarget(null);

    const u = this.uniforms;
    u.tColor.value = this.rt.texture;
    u.tDepth.value = this.rt.depthTexture;
    u.uInvProj.value.copy(camera.projectionMatrixInverse);
    u.uCamRot.value.copy(camera.matrixWorld);
    u.uCamPos.value.copy(camera.position);
    [u.uFogD.value, u.uFogH.value] = light.fog;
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
