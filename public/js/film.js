// The film finish: the very last step, from the bright (HDR) picture to the screen.
//   1. motion blur: while playing, from a velocity buffer (how far every pixel moved since the
//      last frame: the camera's motion worked out from the depth, plus the jet's own motion);
//      for recordings, several pictures per frame are averaged instead (see main.js)
//   2. bloom, only on really bright things (the sun, glints on the water, sunny cloud edges)
//   3. a touch of lens fringing (red and blue split apart) towards the edges
//   4. a filmic tone curve that rolls off softly and never reaches pure white, so the sky
//      doesn't clip; very bright colours keep their hue
//   5. warm highlights and blue shadows, a light vignette and fine film grain
import * as THREE from 'three';
import { picture, pictureSize, ENLARGE_GLSL } from './picture.js';

export const EXPOSURE = 1.35; // (times the time of day's own exposure, see atmosphere.js)
export const exposure = { value: 1 };
const BLOOM_LEVELS = 6;
const BLOOM_THRESHOLD = 8; // (after exposure: the sky is about 0.3-2, the haze under the sun 4, the sun 100)
const BLOOM_KNEE = 3;
const BLOOM_AMOUNT = 0.09;
const SHUTTER = 0.5; // half a frame, like a film camera's 180 degree shutter
const GRAIN = 0.025;
const MAX_BLUR = 0.035; // longest blur, as a part of the screen height

// the filmic tone curve (Lottes 2016): 'contrast' shapes the shadows, 'shoulder' how slowly the
// highlights roll off; mid grey stays mid grey and only 'white' (the sun) reaches pure white
const CURVE = (() => {
  const a = 1.6, d = 0.97, white = 48, midIn = 0.18 * EXPOSURE, midOut = 0.37;
  const ad = a * d;
  const den = (white ** ad - midIn ** ad) * midOut;
  const b = (-(midIn ** a) + white ** a * midOut) / den;
  const c = (white ** ad * midIn ** a - white ** a * midIn ** ad * midOut) / den;
  return { a, ad, b, c };
})();

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HASH = /* glsl */ `
  float jvGrainHash( vec2 p ) {
    vec3 p3 = fract( vec3( p.xyx ) * 0.1031 );
    p3 += dot( p3, p3.yzx + 33.33 );
    return fract( ( p3.x + p3.y ) * p3.z );
  }`;

const quadMat = (uniforms, fragmentShader, extra = {}) =>
  new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, ...extra });

export class Film {
  constructor(renderer) {
    this.renderer = renderer;
    this.blurSamples = 12;
    this.bloomLevels = BLOOM_LEVELS;
    this.w = 0;
    this.h = 0;
    this.time = 0;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quad);
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.ghosts = []; // copies of the jet's meshes that draw its motion into the velocity buffer
    this.velScene = new THREE.Scene();
    this.prevCam = { pos: new THREE.Vector3(), rotT: new THREE.Matrix4(), proj: new THREE.Matrix4(), valid: false };
    this.m1 = new THREE.Matrix4();
    this.m2 = new THREE.Matrix4();

    // the camera's motion: where was the thing in this pixel on the screen last frame?
    this.camVelMat = quadMat(
      { tDepth: { value: null }, uInvProj: { value: new THREE.Matrix4() }, uCamRot: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() } },
      /* glsl */ `
        uniform sampler2D tDepth;
        uniform mat4 uInvProj;
        uniform mat4 uCamRot;
        uniform mat4 uPrevVP; // last frame's view + projection, for points relative to this frame's camera
        varying vec2 vUv;
        void main() {
          float z = texture2D( tDepth, vUv ).r;
          vec4 vp = uInvProj * vec4( vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0 );
          vp.xyz /= vp.w;
          vec3 rel = mat3( uCamRot ) * vp.xyz;
          // (the sky is infinitely far away: only turning the camera moves it)
          vec4 prev = z >= 1.0 ? uPrevVP * vec4( normalize( rel ), 0.0 ) : uPrevVP * vec4( rel, 1.0 );
          vec2 v = prev.w > 0.0 ? vUv - ( prev.xy / prev.w * 0.5 + 0.5 ) : vec2( 0.0 );
          gl_FragColor = vec4( v, 0.0, 1.0 );
        }`,
    );

    // motion blur along each pixel's velocity
    this.blurMat = quadMat(
      {
        tColor: { value: null }, tVel: { value: null }, tDepth: { value: null },
        uSize: { value: new THREE.Vector2() }, uMaxPx: { value: 30 }, uSamples: { value: 12 },
        uNear: { value: 1 }, uFar: { value: 25000 }, uSeed: { value: 0 },
      },
      /* glsl */ `
        #include <packing>
        uniform sampler2D tColor;
        uniform sampler2D tVel;
        uniform sampler2D tDepth;
        uniform vec2 uSize;
        uniform float uMaxPx;
        uniform int uSamples;
        uniform float uNear;
        uniform float uFar;
        uniform float uSeed;
        varying vec2 vUv;
        ${HASH}
        float viewDist( vec2 uv ) { return - perspectiveDepthToViewZ( texture2D( tDepth, uv ).r, uNear, uFar ); }
        void main() {
          vec3 c0 = texture2D( tColor, vUv ).rgb;
          vec2 v = texture2D( tVel, vUv ).xy * ${SHUTTER.toFixed(2)};
          float len = length( v * uSize );
          if ( len > uMaxPx ) { v *= uMaxPx / len; len = uMaxPx; }
          if ( len < 0.5 ) { gl_FragColor = vec4( c0, 1.0 ); return; }
          float zc = viewDist( vUv );
          float j = jvGrainHash( gl_FragCoord.xy + uSeed ) - 0.5; // (jittered, so there are no steps)
          vec3 acc = c0;
          float wsum = 1.0;
          for ( int i = 0; i < 32; i ++ ) {
            if ( i >= uSamples ) break;
            float t = ( float( i ) + 0.5 + j ) / float( uSamples ) - 0.5;
            vec2 uv = vUv + v * t;
            float w = 1.0;
            // something nearer (the jet) only smears over here if it moves that far itself
            if ( viewDist( uv ) < zc * 0.97 ) {
              float vs = length( texture2D( tVel, uv ).xy * ${SHUTTER.toFixed(2)} * uSize );
              w = clamp( vs - abs( t ) * len + 1.0, 0.0, 1.0 );
            }
            acc += texture2D( tColor, uv ).rgb * w;
            wsum += w;
          }
          gl_FragColor = vec4( acc / wsum, 1.0 );
        }`,
    );

    // recordings: average several pictures into one frame
    this.accumMat = quadMat({ tColor: { value: null }, uWeight: { value: 1 } }, /* glsl */ `
      uniform sampler2D tColor;
      uniform float uWeight;
      varying vec2 vUv;
      void main() { gl_FragColor = vec4( texture2D( tColor, vUv ).rgb * uWeight, 1.0 ); }`,
    { blending: THREE.AdditiveBlending, transparent: true });

    // bloom: shrink the bright parts down in steps (13 samples each), then grow them back
    // up, adding every size together, for a soft glow that's wide but still bright in the middle
    this.downMat = quadMat(
      { tColor: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 1 }, uExp: exposure },
      /* glsl */ `
        uniform sampler2D tColor;
        uniform vec2 uTexel;
        uniform float uFirst;
        uniform float uExp;
        varying vec2 vUv;
        vec3 s( float x, float y ) { return texture2D( tColor, vUv + vec2( x, y ) * uTexel ).rgb; }
        // the first step: keep only what's really bright (with a soft knee), and weigh tiny
        // very bright dots down so sun glints don't flicker
        vec3 bright( vec3 c ) {
          c = min( max( c, vec3( 0.0 ) ), vec3( 6e4 ) ); // (also turns a broken NaN pixel into black, so it can't spread)
          c *= ${EXPOSURE.toFixed(3)} * uExp;
          float br = max( c.r, max( c.g, c.b ) );
          float soft = clamp( br - ${(BLOOM_THRESHOLD - BLOOM_KNEE).toFixed(2)}, 0.0, ${(2 * BLOOM_KNEE).toFixed(2)} );
          soft = soft * soft / ${(4 * BLOOM_KNEE).toFixed(2)};
          return c * max( soft, br - ${BLOOM_THRESHOLD.toFixed(2)} ) / max( br, 1e-4 );
        }
        vec3 acc;
        float wacc;
        void group( vec3 a, vec3 b, vec3 c, vec3 d, float k ) {
          vec3 m = ( a + b + c + d ) * 0.25;
          float w = k;
          if ( uFirst > 0.5 ) { m = bright( m ); w /= 1.0 + max( m.r, max( m.g, m.b ) ) * 0.03; } // (gently, or the sun itself counts as a sparkle)
          acc += m * w;
          wacc += w;
        }
        void main() {
          vec3 A = s( - 2.0, - 2.0 ), B = s( 0.0, - 2.0 ), C = s( 2.0, - 2.0 );
          vec3 D = s( - 1.0, - 1.0 ), E = s( 1.0, - 1.0 );
          vec3 F = s( - 2.0, 0.0 ), G = s( 0.0, 0.0 ), H = s( 2.0, 0.0 );
          vec3 I = s( - 1.0, 1.0 ), J = s( 1.0, 1.0 );
          vec3 K = s( - 2.0, 2.0 ), L = s( 0.0, 2.0 ), M = s( 2.0, 2.0 );
          acc = vec3( 0.0 );
          wacc = 0.0;
          group( D, E, I, J, 0.5 );
          group( A, B, F, G, 0.125 );
          group( B, C, G, H, 0.125 );
          group( F, G, K, L, 0.125 );
          group( G, H, L, M, 0.125 );
          gl_FragColor = vec4( acc / wacc, 1.0 );
        }`,
    );
    this.upMat = quadMat(
      { tColor: { value: null }, uTexel: { value: new THREE.Vector2() } },
      /* glsl */ `
        uniform sampler2D tColor;
        uniform vec2 uTexel;
        varying vec2 vUv;
        vec3 s( float x, float y ) { return texture2D( tColor, vUv + vec2( x, y ) * uTexel ).rgb; }
        // (the wider glows count less, so the sun's reflection doesn't fog up everything near it)
        const float WIDER = 0.6;
        void main() {
          vec3 c = s( 0.0, 0.0 ) * 4.0 + ( s( - 1.0, 0.0 ) + s( 1.0, 0.0 ) + s( 0.0, - 1.0 ) + s( 0.0, 1.0 ) ) * 2.0
            + s( - 1.0, - 1.0 ) + s( 1.0, - 1.0 ) + s( - 1.0, 1.0 ) + s( 1.0, 1.0 );
          gl_FragColor = vec4( c / 16.0 * WIDER, 1.0 );
        }`,
      { blending: THREE.AdditiveBlending, transparent: true },
    );

    // the finish, to the screen
    this.finishMat = quadMat(
      {
        tColor: { value: null }, tBloom: { value: null }, uBloom: { value: BLOOM_AMOUNT },
        uSize: { value: new THREE.Vector2() }, uSeed: { value: 0 }, uExp: exposure, uGrain: { value: GRAIN },
      },
      /* glsl */ `
        uniform sampler2D tColor;
        uniform float uExp;
        uniform sampler2D tBloom;
        uniform float uBloom;
        uniform vec2 uSize;
        uniform float uSeed;
        uniform float uGrain;
        varying vec2 vUv;
        ${HASH}
        // filmic curve: a toe in the shadows and a long shoulder, so bright things (the sky, the
        // haze around the sun) keep their detail instead of going flat white
        float jvCurve( float x ) {
          x = max( x, 0.0 );
          return min( pow( x, ${CURVE.a.toFixed(4)} ) / ( pow( x, ${CURVE.ad.toFixed(4)} ) * ${CURVE.b.toFixed(5)} + ${CURVE.c.toFixed(5)} ), 1.0 );
        }
        vec3 jvCurve3( vec3 x ) { return vec3( jvCurve( x.r ), jvCurve( x.g ), jvCurve( x.b ) ); }
        vec3 jvTone( vec3 c ) {
          float m = max( c.r, max( c.g, c.b ) );
          vec3 keepHue = c * ( jvCurve( m ) / max( m, 1e-5 ) ); // the brightest channel sets the level
          vec3 perChannel = jvCurve3( c ); // each channel on its own: bright things go towards white
          // mostly like film (bright colours fade towards white), with a bit of the hue kept so the
          // sky stays blue; the really bright things (the sun) go fully white
          return mix( keepHue, perChannel, 0.75 + 0.25 * smoothstep( 8.0, 40.0, m ) );
        }
        vec3 jvSRGB( vec3 c ) {
          return mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
        }
        void main() {
          // lens fringing: red and blue land a tiny bit apart, more towards the edges
          vec2 r = vUv - 0.5;
          r.x *= uSize.x / uSize.y;
          float r2 = dot( r, r );
          vec2 shift = ( vUv - 0.5 ) * r2 * 0.003;
          vec3 c;
          c.r = texture2D( tColor, vUv + shift ).r;
          c.g = texture2D( tColor, vUv ).g;
          c.b = texture2D( tColor, vUv - shift ).b;
          c += texture2D( tBloom, vUv ).rgb * uBloom;
          c = jvTone( c * ${EXPOSURE.toFixed(3)} * uExp );

          // colour: warm highlights, blue shadows
          float lum = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
          float sh = 1.0 - smoothstep( 0.0, 0.35, lum );
          float hi = smoothstep( 0.35, 0.95, lum );
          c *= 1.0 + sh * vec3( - 0.04, - 0.005, 0.06 ) + hi * vec3( 0.025, 0.006, - 0.03 );

          c = mix( vec3( lum ), c, 1.12 ); // a bit more colour

          // a light vignette
          c *= 1.0 - 0.22 * smoothstep( 0.15, 0.85, r2 );

          c = jvSRGB( clamp( c, 0.0, 1.0 ) );
          // fine grain, a new pattern every frame, mostly in the mid tones
          float g = jvGrainHash( gl_FragCoord.xy + uSeed * vec2( 71.3, 39.7 ) ) + jvGrainHash( gl_FragCoord.yx * 1.37 + uSeed * vec2( 13.1, 97.2 ) ) - 1.0;
          float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
          c += g * uGrain * ( 0.35 + l * ( 1.0 - l ) * 2.6 );
          gl_FragColor = vec4( clamp( c, 0.0, 1.0 ), 1.0 );
        }`,
    );

    // graphics 1 to 3: make the finished picture as big as the screen (see picture.js). The
    // grain goes on here, so it stays as fine as on the other settings
    this.enlargeMat = quadMat({ tSmall: { value: null }, uSeed: { value: 0 } }, /* glsl */ `
      ${ENLARGE_GLSL}
      uniform float uSeed;
      varying vec2 vUv;
      ${HASH}
      void main() {
        vec3 c = jvEnlarge( vUv );
        float g = jvGrainHash( gl_FragCoord.xy + uSeed * vec2( 71.3, 39.7 ) ) + jvGrainHash( gl_FragCoord.yx * 1.37 + uSeed * vec2( 13.1, 97.2 ) ) - 1.0;
        float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
        c += g * ${GRAIN} * ( 0.35 + l * ( 1.0 - l ) * 2.6 );
        gl_FragColor = vec4( clamp( c, 0.0, 1.0 ), 1.0 );
      }`);
  }

  // the plane: its own motion goes into the velocity buffer (it moves along with the camera).
  // Only one plane is tracked at a time; also() adds other things that fly along (bombs)
  track(object) {
    for (const g of this.ghosts) if (!g.keep) this.velScene.remove(g.ghost), g.ghost.material.dispose();
    this.ghosts = this.ghosts.filter((g) => g.keep);
    this.also(object, false);
  }
  also(object, keep = true) {
    object.traverse((o) => {
      if (!o.isMesh || o.userData.noTrack) return;
      const mat = new THREE.ShaderMaterial({
        uniforms: { uModelRel: { value: new THREE.Matrix4() }, uPrevModelRel: { value: new THREE.Matrix4() }, uVP: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() } },
        vertexShader: /* glsl */ `
          uniform mat4 uModelRel, uPrevModelRel, uVP, uPrevVP;
          varying vec4 vNow, vPrev;
          void main() {
            vNow = uVP * ( uModelRel * vec4( position, 1.0 ) );
            vPrev = uPrevVP * ( uPrevModelRel * vec4( position, 1.0 ) );
            gl_Position = vNow;
          }`,
        fragmentShader: /* glsl */ `
          varying vec4 vNow, vPrev;
          void main() { gl_FragColor = vec4( ( vNow.xy / vNow.w - vPrev.xy / vPrev.w ) * 0.5, 0.0, 1.0 ); }`,
        side: THREE.DoubleSide,
      });
      const ghost = new THREE.Mesh(o.geometry, mat);
      ghost.matrixAutoUpdate = false;
      ghost.frustumCulled = false;
      this.velScene.add(ghost);
      this.ghosts.push({ src: o, ghost, keep, prev: new THREE.Matrix4(), has: false });
    });
  }

  makeTargets(w, h) {
    this.w = w;
    this.h = h;
    for (const t of [this.hdr, this.blurred, this.accum, this.vel, this.small, ...(this.bloom || [])]) t && t.dispose();
    const r = this.renderer;
    const type = r.extensions.has('EXT_color_buffer_half_float') || r.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const opts = { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.hdr = new THREE.WebGLRenderTarget(w, h, opts); // what the air pass draws into
    this.blurred = new THREE.WebGLRenderTarget(w, h, opts);
    this.accum = new THREE.WebGLRenderTarget(w, h, opts);
    this.vel = new THREE.WebGLRenderTarget(w, h, { type, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
    // (the finished picture before it's made bigger)
    this.small = picture.scale < 1 ? new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }) : null;
    this.bloom = [];
    let bw = w, bh = h;
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      bw = Math.max(1, Math.ceil(bw / 2));
      bh = Math.max(1, Math.ceil(bh / 2));
      this.bloom.push(new THREE.WebGLRenderTarget(bw, bh, opts));
    }
  }

  // the picture the scene and the air get drawn into (call before drawing each frame)
  begin() {
    const size = pictureSize(this.renderer);
    if (size.x !== this.w || size.y !== this.h || !this.small !== !(picture.scale < 1)) this.makeTargets(size.x, size.y);
    return this.hdr;
  }

  setQuality(blurSamples, bloomLevels) {
    this.blurSamples = blurSamples;
    this.bloomLevels = bloomLevels;
  }

  // one full-screen pass (clear = false: draw over / add to what's there)
  pass(mat, target, clear = true) {
    const r = this.renderer;
    this.quad.material = mat;
    r.setRenderTarget(target);
    if (clear) r.clear();
    const auto = r.autoClear;
    r.autoClear = false;
    r.render(this.quadScene, this.quadCam);
    r.autoClear = auto;
  }

  // recordings: add this picture (one of n) into the frame being built
  accumulate(i, n) {
    this.accumMat.uniforms.tColor.value = this.hdr.texture;
    this.accumMat.uniforms.uWeight.value = 1 / n;
    this.accumMat.blending = i === 0 ? THREE.NoBlending : THREE.AdditiveBlending; // (the first one replaces what was there)
    this.pass(this.accumMat, this.accum, false);
  }

  // finish the frame to the screen. camera + depth: for the velocity buffer and motion blur
  // (left out for recordings, where the frame is already an average of several pictures)
  present(dt, camera, depthTexture, recorded = false) {
    const r = this.renderer;
    this.time += dt;
    const seed = Math.floor(this.time * 60) % 1000;
    let src = recorded ? this.accum : this.hdr;
    camera.updateMatrixWorld();
    if (!recorded && this.blurSamples > 0) {
      this.drawVelocity(camera, depthTexture);
      const u = this.blurMat.uniforms;
      u.tColor.value = this.hdr.texture;
      u.tVel.value = this.vel.texture;
      u.tDepth.value = depthTexture;
      u.uSize.value.set(this.w, this.h);
      u.uMaxPx.value = MAX_BLUR * this.h;
      u.uSamples.value = this.blurSamples;
      u.uNear.value = camera.near;
      u.uFar.value = camera.far;
      u.uSeed.value = seed;
      this.pass(this.blurMat, this.blurred);
      src = this.blurred;
    }
    this.remember(camera);

    // bloom
    let from = src;
    const levels = this.bloomLevels;
    for (let i = 0; i < levels; i++) {
      const u = this.downMat.uniforms;
      u.tColor.value = from.texture;
      u.uTexel.value.set(1 / from.width, 1 / from.height);
      u.uFirst.value = i === 0 ? 1 : 0;
      this.pass(this.downMat, this.bloom[i]);
      from = this.bloom[i];
    }
    for (let i = levels - 1; i > 0; i--) {
      const u = this.upMat.uniforms;
      u.tColor.value = this.bloom[i].texture;
      u.uTexel.value.set(1 / this.bloom[i].width, 1 / this.bloom[i].height);
      this.pass(this.upMat, this.bloom[i - 1], false);
    }

    const u = this.finishMat.uniforms;
    u.tColor.value = src.texture;
    u.tBloom.value = this.bloom[0].texture;
    u.uBloom.value = levels > 0 ? BLOOM_AMOUNT : 0;
    u.uSize.value.set(this.w, this.h);
    u.uSeed.value = seed;
    u.uGrain.value = this.small ? 0 : GRAIN;
    this.pass(this.finishMat, this.small, false);
    if (this.small) {
      this.enlargeMat.uniforms.tSmall.value = this.small.texture;
      this.enlargeMat.uniforms.uSeed.value = seed;
      this.pass(this.enlargeMat, null, false);
    }
    r.setRenderTarget(null);
  }

  // velocity buffer: the camera's motion for everything, then the jet's own on top
  drawVelocity(camera, depthTexture) {
    const r = this.renderer, P = this.prevCam;
    const pos = camera.position;
    if (!P.valid || P.pos.distanceTo(pos) > 300) this.remember(camera); // (first frame or a respawn: no blur)
    // last frame's view + projection for points relative to this frame's camera:
    // prevProj * prevRotation^T * move(this camera - last camera)
    const prevVP = this.m1.copy(P.proj).multiply(P.rotT).multiply(this.m2.makeTranslation(pos.x - P.pos.x, pos.y - P.pos.y, pos.z - P.pos.z));
    const cu = this.camVelMat.uniforms;
    cu.tDepth.value = depthTexture;
    cu.uInvProj.value.copy(camera.projectionMatrixInverse);
    cu.uCamRot.value.extractRotation(camera.matrixWorld);
    cu.uPrevVP.value.copy(prevVP);
    this.pass(this.camVelMat, this.vel);

    // the jet, relative to the camera (small numbers, so it stays exact far from the start)
    const vp = new THREE.Matrix4().copy(camera.projectionMatrix).multiply(new THREE.Matrix4().extractRotation(camera.matrixWorld).transpose());
    const toCam = new THREE.Matrix4().makeTranslation(-pos.x, -pos.y, -pos.z);
    let any = false;
    for (const g of this.ghosts) {
      let vis = true;
      for (let o = g.src; o; o = o.parent) vis = vis && o.visible;
      g.ghost.visible = vis;
      if (!vis) {
        g.has = false;
        continue;
      }
      any = true;
      const u = g.ghost.material.uniforms;
      u.uModelRel.value.multiplyMatrices(toCam, g.src.matrixWorld);
      u.uPrevModelRel.value.multiplyMatrices(toCam, g.has ? g.prev : g.src.matrixWorld);
      u.uVP.value.copy(vp);
      u.uPrevVP.value.copy(prevVP);
    }
    if (any) {
      r.setRenderTarget(this.vel);
      r.clearDepth();
      const auto = r.autoClear;
      r.autoClear = false; // (keep the camera's motion underneath)
      r.render(this.velScene, camera);
      r.autoClear = auto;
    }
  }

  // keep this frame's camera and jet for next frame's velocity
  remember(camera) {
    const P = this.prevCam;
    P.pos.copy(camera.position);
    P.rotT.extractRotation(camera.matrixWorld).transpose();
    P.proj.copy(camera.projectionMatrix);
    P.valid = true;
    for (const g of this.ghosts) {
      g.prev.copy(g.src.matrixWorld);
      g.has = !g.keep || g.src.visible;
    }
  }
}
