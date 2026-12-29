// Ray-marched clouds from a 3D Perlin-Worley noise texture (made by tools/make-cloud-noise.js).
//   - a broken layer above the mountain peaks
//   - a few separate clouds along the start flight path (the long lake), low enough to fly through
// Lit by the sun with self-shadowing (a few steps toward the sun from every sample) and a strong
// forward glow, so edges facing the sun shine. The jet pushes a hole (a tunnel that slowly
// closes) into any cloud it flies through. Every march starts at a jittered offset per pixel,
// so there's fine grain instead of banding.
// The marching itself happens in the air pass (atmosphere.js), and cheaply in the sky dome for
// the water's mirror.
import * as THREE from 'three';

export const LAYER_BOT = 1850; // the peaks reach ~1450 m
export const LAYER_TOP = 2650;
const PERIOD = 30720; // the world repeats every 30.72 km; every noise size divides it, so clouds wrap too
const SIGMA_LAYER = 0.03; // how thick the cloud is (per meter, at full density)
const SIGMA_PUFF = 0.045;
const HOLE_R = 22; // the hole the jet pushes (meters)
const HOLE_N = 24;
const WIND = new THREE.Vector3(7, 0, 2.5); // m/s

// separate clouds: [distance along the start path, to the side, height of the middle, size]
const PATH = [-Math.SQRT1_2, -Math.SQRT1_2], SIDE = [Math.SQRT1_2, -Math.SQRT1_2];
const PUFFS = [
  [1700, 70, 215, 190],
  [3900, -130, 240, 230],
  [6300, 50, 205, 175],
  [8800, -40, 255, 250],
  [11600, 150, 225, 205],
  [-1900, -110, 230, 210],
];
const wrap = (x) => ((x % PERIOD) + PERIOD) % PERIOD;

const empty = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1);
empty.needsUpdate = true;

export const cloudUniforms = {
  uCloudNoise: { value: empty },
  uCloudPeriod: { value: PERIOD },
  uPuffs: { value: PUFFS.map(([t, side, y, r]) => new THREE.Vector4(wrap(PATH[0] * t + SIDE[0] * side), y, wrap(PATH[1] * t + SIDE[1] * side), r)) },
  uHole: { value: Array.from({ length: HOLE_N }, () => new THREE.Vector4()) },
  uHoleCount: { value: 0 },
  uHoleBound: { value: new THREE.Vector4() },
  uWind: { value: new THREE.Vector3() },
  uWindPuff: { value: new THREE.Vector3() },
  uCloudSteps: { value: 40 },
  uLightSteps: { value: 4 },
  uCloudSun: { value: new THREE.Vector3() }, // set by atmosphere.js
  uCloudAmb: { value: new THREE.Vector3() },
  uMirror: { value: 0 },
  uCloudCam: { value: new THREE.Vector3() },
};

// The host shader declares uSunDir and defines JV_SUNVIS(p) (1 = the mountains don't block the sun).
export const CLOUD_GLSL = /* glsl */ `
  uniform highp sampler3D uCloudNoise;
  uniform float uCloudPeriod;
  uniform vec4 uPuffs[${PUFFS.length}];
  uniform vec4 uHole[${HOLE_N}];
  uniform int uHoleCount;
  uniform vec4 uHoleBound;
  uniform vec3 uWind;
  uniform vec3 uWindPuff;
  uniform int uCloudSteps;
  uniform int uLightSteps;
  uniform vec3 uCloudSun;
  uniform vec3 uCloudAmb;
  const float JV_BOT = ${LAYER_BOT.toFixed(1)};
  const float JV_TOP = ${LAYER_TOP.toFixed(1)};
  float jvRemap( float v, float a, float b, float c, float d ) { return c + ( v - a ) / ( b - a ) * ( d - c ); }
  // a random number per pixel (white noise, so long steps give fine grain, not patterns)
  float jvHash( vec2 p ) {
    vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
    p3 += dot( p3, p3.yzx + 33.33 );
    return fract( ( p3.x + p3.y ) * p3.z );
  }
  float jvCloudHG( float mu, float g ) {
    float k = 1.0 + g * g - 2.0 * g * mu;
    return ( 1.0 - g * g ) / ( 12.5663706 * k * sqrt( k ) );
  }

  // the jet's hole: 0 inside the tunnel it pushed, 1 outside
  float jvHole( vec3 p ) {
    if ( uHoleCount < 2 ) return 1.0;
    vec3 hb = p - uHoleBound.xyz;
    if ( dot( hb, hb ) > uHoleBound.w * uHoleBound.w ) return 1.0;
    float m = 1.0;
    for ( int i = 0; i < ${HOLE_N - 1}; i ++ ) {
      if ( i >= uHoleCount - 1 ) break;
      vec4 a = uHole[ i ], b = uHole[ i + 1 ];
      vec3 ab = b.xyz - a.xyz, pa = p - a.xyz;
      float reach = max( a.w, b.w ) * 1.15;
      if ( dot( pa, pa ) > dot( ab, ab ) + reach * reach + 2.0 * reach * length( ab ) ) continue; // too far from this piece
      float h = clamp( dot( pa, ab ) / max( dot( ab, ab ), 1e-3 ), 0.0, 1.0 );
      float r = mix( a.w, b.w, h );
      m = min( m, smoothstep( r * 0.55, r * 1.15, length( pa - ab * h ) ) );
    }
    return m;
  }

  // the broken layer above the peaks
  float jvLayer( vec3 p, float detail ) {
    float h = ( p.y - JV_BOT ) / ( JV_TOP - JV_BOT );
    if ( h <= 0.0 || h >= 1.0 ) return 0.0;
    vec3 q = p + uWind;
    // where there are clouds at all (big patches with gaps between)
    float cov = clamp( jvRemap( texture( uCloudNoise, vec3( q.x / 15360.0, 0.37, q.z / 15360.0 ) ).r, 0.55, 0.9, 0.0, 1.0 ), 0.0, 1.0 );
    if ( cov <= 0.0 ) return 0.0;
    vec4 n = texture( uCloudNoise, q / 3840.0 );
    float fbm = n.g * 0.625 + n.b * 0.25 + n.a * 0.125;
    float base = jvRemap( n.r, fbm - 1.0, 1.0, 0.0, 1.0 );
    base *= smoothstep( 0.0, 0.12, h ) * smoothstep( 1.0, 0.45, h ); // rounded bottoms, softer tops
    base = clamp( jvRemap( base, 1.0 - cov, 1.0, 0.0, 1.0 ), 0.0, 1.0 ) * cov;
    if ( detail > 0.0 && base > 0.0 ) {
      vec3 dn = texture( uCloudNoise, q / 640.0 ).gba;
      float hf = dn.x * 0.625 + dn.y * 0.25 + dn.z * 0.125;
      hf = mix( hf, 1.0 - hf, clamp( h * 5.0, 0.0, 1.0 ) ); // wispy at the bottom, billowy higher up
      base = clamp( jvRemap( base, hf * 0.35 * detail, 1.0, 0.0, 1.0 ), 0.0, 1.0 );
    }
    return base;
  }

  // one separate cloud: c = middle (x, y, z) and size
  float jvPuff( vec3 p, vec4 c, bool detail ) {
    vec3 r = p - c.xyz;
    r.xz -= uCloudPeriod * floor( r.xz / uCloudPeriod + 0.5 );
    vec3 s = r / c.w;
    s.y *= 1.4;
    float shape = ( 1.0 - smoothstep( 0.35, 1.0, length( s ) ) ) * smoothstep( - 0.62, - 0.4, s.y ); // flat-ish base
    if ( shape <= 0.0 ) return 0.0;
    vec3 q = p + uWindPuff;
    vec4 n = texture( uCloudNoise, q / 512.0 );
    float fbm = n.g * 0.625 + n.b * 0.25 + n.a * 0.125;
    float base = jvRemap( n.r, fbm - 1.0, 1.0, 0.0, 1.0 );
    float dens = clamp( jvRemap( base, 1.0 - shape, 1.0, 0.0, 1.0 ), 0.0, 1.0 ); // the noise eats the edges
    if ( detail && dens > 0.0 && dens < 0.7 ) { // (deeper in it's solid anyway, detail or not)
      vec3 dn = texture( uCloudNoise, q / 128.0 ).gba;
      float hf = dn.x * 0.625 + dn.y * 0.25 + dn.z * 0.125;
      hf = mix( 1.0 - hf, hf, clamp( ( s.y + 0.6 ) * 2.0, 0.0, 1.0 ) ); // wispy bottom, billowy top
      dens = clamp( jvRemap( dens, hf * 0.3, 1.0, 0.0, 1.0 ), 0.0, 1.0 );
    }
    return clamp( dens * 2.5, 0.0, 1.0 );
  }

  // light reaching a sample: through the cloud toward the sun (self-shadowing), plus sky light
  // (three rounds: light straight from the sun, then light that scattered inside a few times,
  // which gets through thick cloud better but is spread out more, so the glow stays at the rims)
  vec3 jvCloudLight( float od, float hIn, float mu, float vis ) {
    float sun = 0.0, a = 1.0, b = 1.0, c = 1.0;
    for ( int i = 0; i < 3; i ++ ) {
      sun += b * exp( - od * a ) * mix( jvCloudHG( mu, 0.8 * c ), jvCloudHG( mu, - 0.3 * c ), 0.35 );
      a *= 0.3; b *= 0.55; c *= 0.5;
    }
    // seen with the sun behind you, the thin outer edges are a bit darker than the inside
    float powder = mix( 1.0, 1.0 - exp( - od * 2.0 ), 0.5 * clamp( 0.5 - 0.5 * mu, 0.0, 1.0 ) );
    return uCloudSun * ( sun + 0.012 ) * powder * vis + uCloudAmb * mix( 0.45, 1.25, hIn );
  }

  void jvAddCloud( float dens, float sigma, float ds, vec3 S, float t, inout vec3 Cc, inout float Tc, inout float tAcc, inout float wAcc ) {
    float a = exp( - dens * sigma * ds );
    float dT = Tc * ( 1.0 - a );
    Cc += S * dT;
    tAcc += t * dT;
    wAcc += dT;
    Tc *= a;
  }

  void jvMarchLayer( vec3 ro, vec3 d, float maxT, float jit, int steps, int lsteps, bool detail, inout vec3 Cc, inout float Tc, inout float tAcc, inout float wAcc ) {
    float t0, t1;
    if ( abs( d.y ) < 1e-5 ) {
      if ( ro.y <= JV_BOT || ro.y >= JV_TOP ) return;
      t0 = 0.0; t1 = maxT;
    } else {
      float ta = ( JV_BOT - ro.y ) / d.y, tb = ( JV_TOP - ro.y ) / d.y;
      t0 = max( min( ta, tb ), 0.0 );
      t1 = min( max( ta, tb ), maxT );
    }
    t1 = min( t1, t0 + 12000.0 );
    if ( t1 <= t0 ) return;
    float chord = t1 - t0;
    int n = int( clamp( chord / 30.0, 6.0, float( steps ) ) );
    float fn = float( n );
    float mu = dot( d, uSunDir );
    // short steps close by, longer ones far away (where the clouds are small on the screen)
    for ( int i = 0; i < 96; i ++ ) {
      if ( i >= n || Tc < 0.01 ) break;
      float u = ( float( i ) + jit ) / fn;
      float t = t0 + chord * u * u;
      float ds = chord * max( 2.0 * u, 1.0 / fn ) / fn;
      vec3 p = ro + d * t;
      // (fine detail only where the steps are short enough to see it, or it turns into fuzz)
      float dens = jvLayer( p, detail ? clamp( 1.6 - ds / 250.0, 0.0, 1.0 ) : 0.0 );
      if ( dens > 0.003 ) dens *= jvHole( p ); // (only here: the hole hardly changes the shadows)
      if ( dens < 0.003 ) continue;
      // self-shadowing: steps toward the sun, longer and longer
      float od = 0.0, ls = 40.0, lt = ls * jit;
      for ( int j = 0; j < 8; j ++ ) {
        if ( j >= lsteps ) break;
        lt += ls;
        od += jvLayer( p + uSunDir * lt, 0.0 ) * ls;
        ls *= 1.9;
      }
      vec3 S = jvCloudLight( od * ${SIGMA_LAYER}, ( p.y - JV_BOT ) / ( JV_TOP - JV_BOT ), mu, JV_SUNVIS( p ) );
      jvAddCloud( dens, ${SIGMA_LAYER}, ds, S, t, Cc, Tc, tAcc, wAcc );
    }
  }

  void jvMarchPuffs( vec3 ro, vec3 d, float maxT, float jit, int steps, int lsteps, bool detail, inout vec3 Cc, inout float Tc, inout float tAcc, inout float wAcc ) {
    float tn[ ${PUFFS.length} ], tf[ ${PUFFS.length} ];
    for ( int k = 0; k < ${PUFFS.length}; k ++ ) {
      vec4 c = uPuffs[ k ];
      vec3 oc = ro - c.xyz;
      oc.xz -= uCloudPeriod * floor( oc.xz / uCloudPeriod + 0.5 );
      float b = dot( oc, d ), cc = dot( oc, oc ) - c.w * c.w;
      float disc = b * b - cc;
      tn[ k ] = 1e9; tf[ k ] = - 1.0;
      if ( disc > 0.0 ) {
        float sq = sqrt( disc );
        tn[ k ] = max( - b - sq, 0.0 );
        tf[ k ] = min( - b + sq, maxT );
      }
    }
    float mu = dot( d, uSunDir );
    // nearest cloud first
    for ( int pass = 0; pass < ${PUFFS.length}; pass ++ ) {
      int k = - 1;
      float best = 1e8;
      for ( int j = 0; j < ${PUFFS.length}; j ++ ) if ( tf[ j ] > tn[ j ] && tn[ j ] < best ) { best = tn[ j ]; k = j; }
      if ( k < 0 || Tc < 0.01 ) break;
      vec4 c = uPuffs[ k ];
      float t0 = tn[ k ], t1 = tf[ k ];
      tn[ k ] = 1e9;
      tf[ k ] = - 1.0;
      int n = int( clamp( ( t1 - t0 ) / 12.0, 6.0, float( steps ) ) );
      float ds = ( t1 - t0 ) / float( n );
      for ( int i = 0; i < 96; i ++ ) {
        if ( i >= n || Tc < 0.01 ) break;
        float t = t0 + ( float( i ) + jit ) * ds;
        vec3 p = ro + d * t;
        float dens = jvPuff( p, c, detail );
        if ( dens > 0.003 ) dens *= jvHole( p );
        if ( dens < 0.003 ) continue;
        float od = 0.0, ls = 12.0, lt = ls * jit;
        for ( int j = 0; j < 8; j ++ ) {
          if ( j >= lsteps ) break;
          lt += ls;
          od += jvPuff( p + uSunDir * lt, c, false ) * ls;
          ls *= 1.9;
        }
        float hIn = clamp( ( p.y - c.y ) / c.w + 0.5, 0.0, 1.0 );
        vec3 S = jvCloudLight( od * ${SIGMA_PUFF}, hIn, mu, JV_SUNVIS( p ) );
        jvAddCloud( dens, ${SIGMA_PUFF}, ds, S, t, Cc, Tc, tAcc, wAcc );
      }
    }
  }

  // all the clouds along a ray, front to back. Cc: their light, Tc: how much shows through,
  // tc: how far away they are (on average)
  void jvClouds( vec3 ro, vec3 d, float maxT, float jit, int steps, int lsteps, bool detail, out vec3 Cc, out float Tc, out float tc ) {
    Cc = vec3( 0.0 ); Tc = 1.0;
    float tAcc = 0.0, wAcc = 0.0;
    if ( ro.y < JV_BOT ) {
      jvMarchPuffs( ro, d, maxT, jit, steps, lsteps, detail, Cc, Tc, tAcc, wAcc );
      jvMarchLayer( ro, d, maxT, jit, steps, lsteps, detail, Cc, Tc, tAcc, wAcc );
    } else {
      jvMarchLayer( ro, d, maxT, jit, steps, lsteps, detail, Cc, Tc, tAcc, wAcc );
      jvMarchPuffs( ro, d, maxT, jit, steps, lsteps, detail, Cc, Tc, tAcc, wAcc );
    }
    tc = wAcc > 1e-4 ? tAcc / wAcc : 1e9;
  }
`;

export class CloudSystem {
  constructor() {
    this.uniforms = cloudUniforms;
    this.time = 0;
    this.trail = []; // where the jet has been: { p, t }
    this.lastJet = null;
  }

  async load(url = 'clouds/noise3d.bin') {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Couldn't load the clouds (${res.status})`);
    const buf = await res.arrayBuffer();
    if (String.fromCharCode(...new Uint8Array(buf, 0, 4)) !== 'JVC1') throw new Error('Not JetVibe cloud noise');
    const n = new DataView(buf).getUint32(4, true);
    const tex = new THREE.Data3DTexture(new Uint8Array(buf, 8, n * n * n * 4), n, n, n);
    tex.format = THREE.RGBAFormat;
    tex.type = THREE.UnsignedByteType;
    tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
    tex.magFilter = tex.minFilter = THREE.LinearFilter;
    tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    this.uniforms.uCloudNoise.value = tex;
  }

  setQuality(steps, lightSteps) {
    this.uniforms.uCloudSteps.value = steps;
    this.uniforms.uLightSteps.value = lightSteps;
  }

  // jetPos: the jet (null when it isn't flying); camWorld / camWrapped: the camera's real and
  // wrapped positions (the shaders work in wrapped coordinates)
  update(dt, jetPos, camWorld, camWrapped) {
    this.time += dt;
    const u = this.uniforms;
    u.uWind.value.set(wrap(WIND.x * this.time), 0, wrap(WIND.z * this.time));
    u.uWindPuff.value.set(wrap(WIND.x * 0.25 * this.time), 0, wrap(WIND.z * 0.25 * this.time));

    // the jet's tunnel: a point every 35 m, shrinking closed over a few seconds
    if (jetPos && this.lastJet && jetPos.distanceTo(this.lastJet) > 400) this.trail.length = 0; // respawned
    if (jetPos) {
      const last = this.trail[this.trail.length - 1];
      if (!last || last.p.distanceTo(jetPos) > 35) this.trail.push({ p: jetPos.clone(), t: this.time });
      this.lastJet = (this.lastJet || new THREE.Vector3()).copy(jetPos);
    }
    while (this.trail.length && (this.trail.length > HOLE_N - 1 || this.time - this.trail[0].t > 4.5)) this.trail.shift();
    const pts = this.trail.map((e) => ({ p: e.p, age: this.time - e.t })).reverse();
    if (jetPos) pts.unshift({ p: jetPos, age: 0 });
    const shift = new THREE.Vector3().subVectors(camWorld, camWrapped);
    const center = new THREE.Vector3();
    pts.forEach((e, i) => {
      const r = HOLE_R * (1 - THREE.MathUtils.smoothstep(e.age, 1.5, 4.5)) * Math.min(1, (pts.length - 1 - i) / 3 + 0.34);
      u.uHole.value[i].set(e.p.x - shift.x, e.p.y - shift.y, e.p.z - shift.z, r);
      center.add(u.uHole.value[i]);
    });
    u.uHoleCount.value = pts.length;
    if (pts.length) {
      center.divideScalar(pts.length);
      let rad = 0;
      for (let i = 0; i < pts.length; i++) rad = Math.max(rad, center.distanceTo(u.uHole.value[i]) + u.uHole.value[i].w * 1.2);
      u.uHoleBound.value.set(center.x, center.y, center.z, rad);
    }
  }

  // for the water's mirror: the sky dome draws (cheap) clouds as seen from the mirror camera
  setMirror(mirrorCam) {
    this.uniforms.uMirror.value = mirrorCam ? 1 : 0;
    if (mirrorCam) this.uniforms.uCloudCam.value.set(wrap(mirrorCam.position.x), mirrorCam.position.y, wrap(mirrorCam.position.z));
  }
}
