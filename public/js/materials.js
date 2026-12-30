// Material helpers shared by everything in the world:
//   - a detail texture made in code (rock, speckles, grass and bumps; tiles seamlessly)
//   - the mountains' shadows, for any material
//   - the environment map made from the sky (what shiny things mirror)
import * as THREE from 'three';
import { MAP_N, MAP_SIZE, MAP_HALF } from './worlddata.js';
// ---------- the rock texture ----------
// RGBA: r = big tone, g = speckles, b = grass detail, a = height (worked out by rockworker.js)
export async function makeRockTexture(size = 512) {
  const w = new Worker(new URL('./rockworker.js', import.meta.url));
  const data = await new Promise((ok, no) => {
    w.onmessage = (e) => ok(e.data);
    w.onerror = (e) => no(new Error('rock worker: ' + e.message));
    w.postMessage(size);
  });
  w.terminate();
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// ---------- the mountains' shadow ----------
// uShadowH (made in ground.js): for every spot on the map, how high you have to be to see the
// sun over the mountains. Below that it's in their shadow, on the ground and in the air.
export const sunShadow = { uShadowH: { value: null } };
export const SHADOW_UV = (xz) => `( ( ${xz} + ${MAP_HALF.toFixed(1)} ) / ${MAP_SIZE.toFixed(1)} + ${(0.5 / MAP_N).toFixed(8)} )`;

export const SUN_PARS = /* glsl */ `
  uniform highp sampler2D uShadowH;
  varying vec3 vJvWorld;
`;
// darken only the sun's light where the mountains shadow it (soft, wider for higher shadows)
export function sunLights() {
  return THREE.ShaderChunk.lights_fragment_begin.replace(
    'getDirectionalLightInfo( directionalLight, directLight );',
    `getDirectionalLightInfo( directionalLight, directLight );
    directLight.color *= smoothstep( - 9.0, 9.0, vJvWorld.y + 6.0 - texture2D( uShadowH, ${SHADOW_UV('vJvWorld.xz')} ).r );`,
  );
}
export const WORLD_VERT = /* glsl */ `
  vec4 jvWP = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    jvWP = instanceMatrix * jvWP;
  #endif
  vJvWorld = ( modelMatrix * jvWP ).xyz;
`;

// Any standard material: let the mountains shadow it too. more: { vertPars, vert, fragPars,
// map, rough, metal, emissive, key }: extra shader code, for materials with their own look.
export function addSunShadow(material, more = {}) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, sunShadow, more.uniforms || {});
    s.vertexShader = 'varying vec3 vJvWorld;\n' + (more.vertPars || '') + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (more.begin || '')).replace('#include <project_vertex>', '#include <project_vertex>\n' + WORLD_VERT + (more.vert || ''));
    let f = SUN_PARS + (more.fragPars || '') + s.fragmentShader.replace('#include <lights_fragment_begin>', sunLights());
    if (more.map) f = f.replace('#include <map_fragment>', '#include <map_fragment>\n' + more.map);
    if (more.rough) f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + more.rough);
    if (more.metal) f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + more.metal);
    if (more.normal) f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + more.normal);
    if (more.emissive) f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + more.emissive);
    s.fragmentShader = f;
  };
  material.customProgramCacheKey = () => 'jv-sun' + (more.key || '');
  return material;
}
// ---------- environment map from the sky ----------
export function makeEnvironment(renderer, skyMaterial, light) {
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), skyMaterial));
  // the sun, very bright, so shiny things get a highlight from it
  const sun = new THREE.Mesh(new THREE.SphereGeometry(14, 16, 8), new THREE.MeshBasicMaterial({ color: light.color.clone().multiplyScalar(light.intensity * 5) }));
  sun.position.copy(light.dir).multiplyScalar(450);
  env.add(sun);
  // the ground below the horizon: dull green-brown, as bright as the light on it
  const lit = light.sunE.clone().multiplyScalar(Math.max(0, light.dir.y) / Math.PI).add(light.ambient);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(480, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1 * lit.x, 0.11 * lit.y, 0.075 * lit.z) }));
  ground.position.y = -30;
  env.add(ground);
  // the sky here has no clouds in it: a pale veil stands in for them, or everything in the shade turns blue
  const grey = (light.ambient.x + light.ambient.y + light.ambient.z) / 3;
  env.add(new THREE.Mesh(new THREE.SphereGeometry(480, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(grey * 1.3, grey * 1.24, grey * 1.16), transparent: true, opacity: 0.75, side: THREE.BackSide })));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(env, 0, 1, 1000);
  pmrem.dispose();
  return rt.texture;
}