// Physically based materials and lighting helpers:
//   - a rock texture made in code (color + height, tiles seamlessly)
//   - the terrain material: triplanar rock in three sizes, strata, grass on gentle slopes,
//     snow high up (not on steep rock), dark wet stone at the waterline
//   - the jet material: paint with panel lines and rivets, bare metal on worn edges, engine soot
//   - the sun-shadow map from the mountains, and the sky environment map
import * as THREE from 'three';

// colors in the renderer's linear color space, written out for the shaders
const lin = (hex) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

// ---------- seamless noise for the rock texture ----------
function hash2(x, y, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}
const mod = (a, p) => ((a % p) + p) % p;
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function perlin(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const g = (ix, iy, dx, dy) => {
    const a = ((hash2(mod(ix, period), mod(iy, period), seed) & 1023) / 1024) * Math.PI * 2;
    return Math.cos(a) * dx + Math.sin(a) * dy;
  };
  const u = fade(xf), v = fade(yf);
  const a = g(xi, yi, xf, yf), b = g(xi + 1, yi, xf - 1, yf), c = g(xi, yi + 1, xf, yf - 1), d = g(xi + 1, yi + 1, xf - 1, yf - 1);
  return 1.4 * (a + (b - a) * u + (c - a + (a - b - c + d) * u) * v);
}
function fbm(u, v, freq, oct, seed) {
  let s = 0, a = 1, n = 0;
  for (let o = 0; o < oct; o++) {
    s += perlin(u * freq, v * freq, freq, seed + o * 17) * a;
    n += a;
    a *= 0.5;
    freq *= 2;
  }
  return s / n;
}
// cracks between random cells (F2 - F1 of cell noise), seamless
function cracks(u, v, cells, seed) {
  const x = u * cells, y = v * cells;
  const cx = Math.floor(x), cy = Math.floor(y);
  let f1 = 9, f2 = 9;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const gx = cx + ox, gy = cy + oy;
      const h = hash2(mod(gx, cells), mod(gy, cells), seed);
      const px = gx + (h & 255) / 255, py = gy + ((h >>> 8) & 255) / 255;
      const d = Math.hypot(px - x, py - y);
      if (d < f1) (f2 = f1), (f1 = d);
      else if (d < f2) f2 = d;
    }
  }
  return f2 - f1;
}

// RGBA: r = big tone, g = speckles, b = grass detail, a = height
export function makeRockTexture(size = 512) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const crack = Math.min(1, cracks(u, v, 7, 3) / 0.12);
      const fine = Math.min(1, cracks(u, v, 23, 9) / 0.1);
      const bumps = fbm(u, v, 4, 5, 21) * 0.5 + 0.5;
      const height = Math.min(1, Math.max(0, bumps * 0.55 + crack * 0.3 + fine * 0.15));
      const i = (y * size + x) * 4;
      data[i] = Math.max(0, Math.min(255, (fbm(u, v, 2, 4, 41) * 0.5 + 0.5) * 255));
      data[i + 1] = Math.max(0, Math.min(255, (fbm(u, v, 32, 2, 51) * 0.5 + 0.5) * 255));
      data[i + 2] = Math.max(0, Math.min(255, (fbm(u, v, 16, 3, 61) * 0.5 + 0.5) * 255));
      data[i + 3] = height * 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// ---------- the sun shadow from the mountains ----------
// Shared by every material that the mountains can shadow (filled in by makeSunMap).
export const sunShadow = {
  uSunMap: { value: null },
  uMapSize: { value: 30720 },
  // past this distance (along the ground) the air pass fades everything completely into the
  // sky, so trees and houses there aren't drawn (main.js sets it; huge = draw everything, as
  // in the water's mirror)
  uFarCull: { value: 1e9 },
};
// heightAt: the terrain; n, cell: map size; sunDir: towards the sun. Soft shadow: rays toward
// the sun that pass close over a ridge get a bit darker (a soft edge), blocked ones go dark.
export function makeSunMap(heightAt, n, cell, maxH, sunDir) {
  const out = new Uint8Array(n * n);
  const hl = Math.hypot(sunDir.x, sunDir.z);
  const dx = sunDir.x / hl, dz = sunDir.z / hl, rise = sunDir.y / hl;
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      const wx = x * cell, wz = z * cell;
      const h0 = heightAt(wx, wz) + 2;
      let res = 1;
      for (let t = 20; t < 12000; t += Math.max(20, t * 0.07)) { // a low sun casts long shadows
        const ry = h0 + t * rise;
        if (ry > maxH) break; // above every mountain: nothing can block it
        const d = ry - heightAt(wx + dx * t, wz + dz * t);
        res = Math.min(res, (7 * d) / t);
        if (res <= 0) break;
      }
      out[z * n + x] = Math.max(0, Math.min(1, res)) * 255;
    }
  }
  const tex = new THREE.DataTexture(out, n, n, THREE.RedFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  sunShadow.uSunMap.value = tex;
  sunShadow.uMapSize.value = n * cell;
  return tex;
}

// shader pieces shared by the patched materials
const WORLD_VERT = /* glsl */ `
  vec4 jvWP = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    jvWP = instanceMatrix * jvWP;
  #endif
  jvWP = modelMatrix * jvWP;
  vJvWorld = jvWP.xyz;
`;
const SUN_FRAG_PARS = /* glsl */ `
  uniform sampler2D uSunMap;
  uniform float uMapSize;
  varying vec3 vJvWorld;
`;
// darken only the sun's light where the mountains shadow it
export function sunLights() {
  return THREE.ShaderChunk.lights_fragment_begin.replace(
    'getDirectionalLightInfo( directionalLight, directLight );',
    'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= texture2D( uSunMap, vJvWorld.xz / uMapSize ).r;',
  );
}

// a whole tree or house past the end of the world (where the air hides it completely) isn't drawn
const FAR_CULL_VERT = /* glsl */ `
  #ifdef USE_INSTANCING
    vec3 jvC = ( modelMatrix * vec4( instanceMatrix[ 3 ].xyz, 1.0 ) ).xyz;
    if ( length( jvC.xz - cameraPosition.xz ) > uFarCull + 30.0 ) gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 );
  #endif
`;

// Trees, houses: keep the material, but let the mountains shadow them too.
export function addSunShadow(material) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sunShadow);
    shader.vertexShader = 'varying vec3 vJvWorld;\nuniform float uFarCull;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + WORLD_VERT + FAR_CULL_VERT);
    shader.fragmentShader = SUN_FRAG_PARS + shader.fragmentShader.replace('#include <lights_fragment_begin>', sunLights());
  };
  material.customProgramCacheKey = () => 'jv-sun';
  return material;
}

// bump: tilt the normal by how a height (in meters) changes across the screen
const PERTURB = /* glsl */ `
  vec3 jvPerturb( vec3 pos, vec3 n, float h ) {
    vec3 sx = dFdx( pos ), sy = dFdy( pos );
    vec3 r1 = cross( sy, n ), r2 = cross( n, sx );
    float det = dot( sx, r1 );
    vec3 grad = sign( det ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 );
    return normalize( abs( det ) * n - grad );
  }
`;

// ---------- terrain ----------
export function makeTerrainMaterial(rockTex) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sunShadow, { uRock: { value: rockTex } });
    shader.vertexShader =
      'varying vec3 vJvWorld;\nvarying vec3 vJvN;\n' +
      shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + WORLD_VERT + '\n  vJvN = normalize( mat3( modelMatrix ) * objectNormal );');
    shader.fragmentShader =
      SUN_FRAG_PARS +
      /* glsl */ `
      uniform sampler2D uRock;
      varying vec3 vJvN;
      vec4 jvTri( vec3 p, vec3 w, float s ) {
        return texture2D( uRock, p.zy / s ) * w.x + texture2D( uRock, p.xz / s ) * w.y + texture2D( uRock, p.xy / s ) * w.z;
      }
      ${PERTURB}
      ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          vec3 jvN = normalize( vJvN );
          float jvSlope = 1.0 - jvN.y; // 0 = flat
          vec3 jvW = pow( abs( jvN ), vec3( 4.0 ) );
          jvW /= jvW.x + jvW.y + jvW.z;
          // the rock texture in three sizes (small, medium, big), projected from three sides
          vec4 jvR1 = jvTri( vJvWorld, jvW, 7.0 );
          vec4 jvR2 = jvTri( vJvWorld, jvW, 37.0 );
          vec4 jvR3 = jvTri( vJvWorld, jvW, 190.0 );
          float jvY = vJvWorld.y;

          // rock with layered strata (bands of height that wobble a little)
          float jvWob = ( jvR3.r - 0.5 ) * 30.0 + ( jvR2.a - 0.5 ) * 7.0;
          float jvBand = sin( ( jvY + jvWob ) * 0.23 ) * 0.5 + 0.5;
          float jvBand2 = sin( ( jvY + jvWob ) * 0.058 + 1.7 ) * 0.5 + 0.5;
          vec3 jvRock = mix( ${lin(0x6b6560)}, ${lin(0xa39d94)}, jvR2.r * 0.55 + jvR1.g * 0.45 );
          jvRock *= mix( 0.8, 1.12, jvBand ) * mix( 0.86, 1.1, jvBand2 );
          jvRock = mix( jvRock, jvRock * ${lin(0xd9b48f)}, smoothstep( 0.55, 0.95, jvBand2 ) * 0.8 );
          float jvH = jvR1.a * 0.55 + jvR2.a * 0.3 + jvR3.r * 0.15 - smoothstep( 0.86, 1.0, jvBand ) * 0.3;
          float jvRough = 0.8 + ( jvR1.g - 0.5 ) * 0.12;

          // grass only on gentle slopes (and not too high up)
          float jvGrass = smoothstep( 0.15, 0.085, jvSlope + ( jvR2.b - 0.5 ) * 0.06 )
                        * ( 1.0 - smoothstep( 560.0, 720.0, jvY + ( jvR3.b - 0.5 ) * 140.0 ) );
          vec3 jvGrassC = mix( ${lin(0x3f7a26)}, ${lin(0x6f9a35)}, jvR1.b ) * mix( 0.8, 1.12, jvR3.r );

          // snow only high up, and never on steep rock
          float jvSnow = smoothstep( 780.0, 880.0, jvY + ( jvR3.r - 0.5 ) * 160.0 )
                       * smoothstep( 0.2, 0.12, jvSlope + ( jvR1.a - 0.5 ) * 0.05 );

          // dark wet stone at the waterline
          float jvWet = 1.0 - smoothstep( 0.6, 5.0, jvY + ( jvR2.g - 0.5 ) * 2.5 );

          vec3 jvCol = jvRock;
          jvCol = mix( jvCol, jvGrassC, jvGrass );
          jvRough = mix( jvRough, 0.93, jvGrass );
          jvH = mix( jvH, jvR1.b * 0.12, jvGrass );
          jvCol = mix( jvCol, ${lin(0xf3f6fa)}, jvSnow );
          jvRough = mix( jvRough, 0.5, jvSnow );
          jvH = mix( jvH, jvR3.r * 0.25, jvSnow );
          jvCol = mix( jvCol, jvRock * 0.22, jvWet );
          jvRough = mix( jvRough, 0.14, jvWet );
          diffuseColor.rgb *= jvCol;
          `,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = jvRough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.0;')
        .replace('#include <normal_fragment_maps>', 'normal = jvPerturb( - vViewPosition, normal, jvH * 1.3 );')
        .replace('#include <lights_fragment_begin>', sunLights());
  };
  mat.customProgramCacheKey = () => 'jv-terrain';
  return mat;
}

// ---------- jet ----------
// Each triangle gets its 3 "corner" numbers and how far each corner is from the opposite
// edge, but only for sharp edges (where two faces meet at an angle, or the edge of a part).
// Then the shader knows how close every pixel is to a sharp edge, in meters: edge wear.
export function prepareJetGeometry(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.computeVertexNormals();
  const pos = g.attributes.position;
  const count = pos.count;
  const P = (i) => new THREE.Vector3().fromBufferAttribute(pos, i);
  const key = (v) => `${Math.round(v.x * 1000)},${Math.round(v.y * 1000)},${Math.round(v.z * 1000)}`;
  const edgeKey = (a, b) => {
    const ka = key(a), kb = key(b);
    return ka < kb ? ka + '|' + kb : kb + '|' + ka;
  };
  const faces = [];
  const edges = new Map();
  for (let f = 0; f < count / 3; f++) {
    const v = [P(f * 3), P(f * 3 + 1), P(f * 3 + 2)];
    const n = new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0]));
    const area2 = n.length();
    if (area2 > 0) n.divideScalar(area2);
    faces.push({ v, n, area2 });
    for (let k = 0; k < 3; k++) {
      const ek = edgeKey(v[(k + 1) % 3], v[(k + 2) % 3]);
      if (!edges.has(ek)) edges.set(ek, []);
      edges.get(ek).push(n);
    }
  }
  const SHARP = Math.cos((50 * Math.PI) / 180);
  const bary = new Float32Array(count * 3);
  const edgeH = new Float32Array(count * 3);
  faces.forEach(({ v, n, area2 }, f) => {
    const hs = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const a = v[(k + 1) % 3], b = v[(k + 2) % 3];
      const list = edges.get(edgeKey(a, b));
      const sharp = list.length < 2 || list.some((m) => Math.abs(m.dot(n)) < SHARP);
      const len = a.distanceTo(b);
      hs[k] = sharp && len > 0 ? area2 / len : 1e4; // distance from corner k to that edge
    }
    for (let k = 0; k < 3; k++) {
      const i = f * 3 + k;
      bary[i * 3 + k] = 1;
      edgeH.set(hs, i * 3);
    }
  });
  g.setAttribute('aBary', new THREE.BufferAttribute(bary, 3));
  g.setAttribute('aEdgeH', new THREE.BufferAttribute(edgeH, 3));
  return g;
}

// paint: the color; rough / metal: of the paint; wear: how much bare metal shows on edges;
// soot: how much engine soot it gets
export function makeJetMaterial(color, { rough = 0.38, metal = 0.0, wear = 1, soot = 1, side = THREE.FrontSide } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: true, side });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sunShadow, {
      uRough: { value: rough },
      uMetal: { value: metal },
      uWear: { value: wear },
      uSoot: { value: soot },
    });
    shader.vertexShader =
      /* glsl */ `
      attribute vec3 aBary;
      attribute vec3 aEdgeH;
      varying vec3 vBary;
      varying vec3 vEdgeH;
      varying vec3 vLocal;
      varying vec3 vLocalN;
      varying vec3 vJvWorld;
      ` +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n' + WORLD_VERT + '\n  vBary = aBary;\n  vEdgeH = aEdgeH;\n  vLocal = position;\n  vLocalN = normal;',
      );
    shader.fragmentShader =
      SUN_FRAG_PARS +
      /* glsl */ `
      uniform float uRough;
      uniform float uMetal;
      uniform float uWear;
      uniform float uSoot;
      varying vec3 vBary;
      varying vec3 vEdgeH;
      varying vec3 vLocal;
      varying vec3 vLocalN;
      float jvHash( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }
      float jvNoise( vec3 p ) {
        vec3 i = floor( p ), f = fract( p );
        f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( mix( jvHash( i ), jvHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( jvHash( i + vec3( 0, 1, 0 ) ), jvHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
                    mix( mix( jvHash( i + vec3( 0, 0, 1 ) ), jvHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( jvHash( i + vec3( 0, 1, 1 ) ), jvHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
      }
      // panel seams on a grid (meters), with a row of rivets along each side of every seam
      vec2 jvPanel( vec2 p, vec2 s ) {
        vec2 f = abs( fract( p / s + 0.5 ) - 0.5 ) * s; // distance to the nearest seam
        float px = length( fwidth( p ) ); // how big one pixel is here (m): tiny details fade out instead of flickering
        float seam = ( 1.0 - smoothstep( 0.004, 0.012 + px, min( f.x, f.y ) ) ) * ( 1.0 - smoothstep( 0.01, 0.04, px ) );
        float a1 = abs( fract( p.y / 0.11 ) - 0.5 ) * 0.11;
        float a2 = abs( fract( p.x / 0.11 ) - 0.5 ) * 0.11;
        float r1 = 1.0 - smoothstep( 0.006, 0.011, length( vec2( abs( f.x - 0.04 ), a1 ) ) );
        float r2 = 1.0 - smoothstep( 0.006, 0.011, length( vec2( abs( f.y - 0.04 ), a2 ) ) );
        return vec2( seam, max( r1, r2 ) * ( 1.0 - smoothstep( 0.005, 0.015, px ) ) );
      }
      ${PERTURB}
      ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          vec3 jvWn = pow( abs( normalize( vLocalN ) ), vec3( 4.0 ) );
          jvWn /= jvWn.x + jvWn.y + jvWn.z;
          vec2 jvPx = jvPanel( vLocal.zy, vec2( 1.25, 0.7 ) );
          vec2 jvPy = jvPanel( vLocal.xz, vec2( 1.1, 1.25 ) );
          vec2 jvPz = jvPanel( vLocal.xy, vec2( 0.7, 0.7 ) );
          vec2 jvP = jvPx * jvWn.x + jvPy * jvWn.y + jvPz * jvWn.z;
          float jvSeam = jvP.x, jvRivet = jvP.y;

          // bare metal where the paint wore off the sharp edges
          float jvD = min( min( vBary.x * vEdgeH.x, vBary.y * vEdgeH.y ), vBary.z * vEdgeH.z );
          float jvN1 = jvNoise( vLocal * 9.0 ), jvN2 = jvNoise( vLocal * 31.0 );
          float jvWear = ( 1.0 - smoothstep( 0.0, 0.016 + 0.034 * jvN1, jvD ) ) * smoothstep( 0.35, 0.6, jvN2 * 0.6 + jvN1 * 0.4 ) * uWear;

          // soot behind the engine
          float jvSootM = smoothstep( 3.4, 6.0, vLocal.z ) * ( 1.0 - smoothstep( 0.55, 1.7, length( vLocal.xy ) ) );
          jvSootM = clamp( jvSootM * ( 0.55 + 0.6 * jvNoise( vLocal * 3.0 ) ), 0.0, 1.0 ) * uSoot;

          vec3 jvCol = diffuseColor.rgb * ( 1.0 - jvSeam * 0.55 );
          jvCol = mix( jvCol, ${lin(0x9a9ea4)}, jvRivet * 0.45 );
          jvCol = mix( jvCol, ${lin(0xc4c8cc)}, jvWear );
          jvCol = mix( jvCol, ${lin(0x161412)}, jvSootM * 0.92 );
          diffuseColor.rgb = jvCol;
          float jvRough = uRough;
          jvRough = mix( jvRough, 0.65, jvSeam );
          jvRough = mix( jvRough, 0.3, jvRivet );
          jvRough = mix( jvRough, 0.22, jvWear );
          jvRough = mix( jvRough, 0.9, jvSootM );
          float jvMetal = uMetal;
          jvMetal = mix( jvMetal, 0.85, jvRivet * 0.7 );
          jvMetal = mix( jvMetal, 1.0, jvWear );
          jvMetal = mix( jvMetal, 0.0, jvSootM * 0.8 );
          float jvH = - jvSeam * 0.0025 + jvRivet * 0.0016 - jvWear * 0.0005;
          `,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = jvRough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = jvMetal;')
        .replace('#include <normal_fragment_maps>', 'normal = jvPerturb( - vViewPosition, normal, jvH );')
        .replace('#include <lights_fragment_begin>', sunLights());
  };
  mat.customProgramCacheKey = () => `jv-jet-${wear}-${soot}`;
  return mat;
}

// ---------- environment map from the sky ----------
export function makeEnvironment(renderer, skyMaterial, sunDir, sunColor = new THREE.Color(1, 0.95, 0.86)) {
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMaterial));
  // the sun, very bright, so shiny things get a highlight from it
  const sun = new THREE.Mesh(new THREE.SphereGeometry(14, 16, 8), new THREE.MeshBasicMaterial({ color: sunColor.clone().multiplyScalar(60) }));
  sun.position.copy(sunDir).multiplyScalar(450);
  env.add(sun);
  // the ground below the horizon: dark green-brown
  const ground = new THREE.Mesh(new THREE.CircleGeometry(480, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3d4a33 }));
  ground.position.y = -30;
  env.add(ground);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(env, 0, 1, 1000);
  pmrem.dispose();
  return rt.texture;
}
