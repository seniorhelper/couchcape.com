// CouchCape gfx: lighting presets. ONE sun direction drives the directional light, the sky's sun disk/halo, the
// aerial-perspective fog tint, the city's fake sky reflections and the PMREM environment (fixes the old mismatch where
// Aurelia's clouds were lit from the upper right while the sun and light sat to the left).
// setupLighting(scene, renderer, {preset}) -> rig { hemi, sun, sky, preset, setPreset(name), sunDir, update(dt,t) }
import * as THREE from 'three';
import { atmoSkyMaterial, auroraSkyMaterial, studioSkyMaterial, skyDome, bakeRealSky, realSkyMaterial, roomSkyMaterial, FOG_SUN } from './sky.js';

// v0.5 look: clear cobalt sky over a warm golden horizon (was a flat lavender haze that washed the whole city out)
const AURELIA = { top: 0x2c66dc, mid: 0x69b0ff, hor: 0xffe3b4, low: 0xffd2ba, nadir: 0x7aa6ee, sun: 0xfff0c2 };
export const PRESETS = {
  'aurelia-day': {
    sky: 'atmo', pal: { ...AURELIA, fog: 0xc4dcfb, fogSun: 0xffd9a0, fogSunAmt: 0.6, haze: 0.34, sunSize: 0.026 },
    sunDir: [-0.42, 0.34, -0.84], sunColor: 0xfff0d6, sunI: 3.1, hemiSky: 0xb9dcff, hemiGround: 0xd9a57e, hemiI: 0.55,
    fog: { color: 0xb9d6fa, near: 380, far: 3400 }, bg: 0xb9d6fa, tone: THREE.ACESFilmicToneMapping, exposure: 1.0, env: 0.7,
  },
  dusk: {
    sky: 'atmo', pal: { top: 0x3b3f8f, mid: 0x9a6fb8, hor: 0xffa27a, low: 0xc98aa8, nadir: 0x4b4a8a, sun: 0xffb070, fog: 0xd99aa0, fogSun: 0xffa060, fogSunAmt: 0.8, haze: 0.7, sunSize: 0.03 },
    sunDir: [0.75, 0.09, -0.65], sunColor: 0xffb27a, sunI: 2.0, hemiSky: 0xb8a0ff, hemiGround: 0x4a3050, hemiI: 0.5,
    fog: { color: 0xd99aa0, near: 60, far: 700 }, bg: 0x9a6fb8, tone: THREE.ACESFilmicToneMapping, exposure: 1.05, env: 0.7,
  },
  space: {
    sky: 'stars', sunDir: [0.72, 0.38, 0.58], sunColor: 0xfff3e2, sunI: 3.4, hemiSky: 0x2a3858, hemiGround: 0x0a0b10, hemiI: 0.32,
    fog: null, bg: 0x000000, tone: THREE.ACESFilmicToneMapping, exposure: 1.1, env: 0.35,
    envPal: { top: 0x0a1020, mid: 0x0a1020, hor: 0x141a30, low: 0x05060a, nadir: 0x020203, sun: 0xfff3e2, fog: 0x0a0e1a, fogSunAmt: 0, haze: 0, sunSize: 0.03 },
  },
  neon: {
    sky: 'aurora', pal: {}, sunDir: [-0.3, 0.55, 0.78], sunColor: 0xa9bcff, sunI: 0.9, hemiSky: 0x7a55e0, hemiGround: 0x0c1a3a, hemiI: 0.55,
    fog: { color: 0x241a46, near: 40, far: 520 }, fogSun: 0xff4fa8, fogSunAmt: 0.25, bg: 0x070a22, tone: THREE.ACESFilmicToneMapping, exposure: 1.15, env: 0.9, stars: true,
  },
  'clay-studio': {
    sky: 'studio', pal: { top: 0xf6efe6, bot: 0xcbbdb0, box: 3 }, sunDir: [-0.45, 0.75, 0.48], sunColor: 0xfff1e0, sunI: 2.0, hemiSky: 0xfff4ea, hemiGround: 0xb59c8c, hemiI: 0.7,
    fog: null, bg: 0xf1e6da, tone: THREE.AgXToneMapping, exposure: 1.05, env: 0.8,
  },
  paradox: {
    sky: 'studio', pal: { top: 0xf7f7fa, bot: 0xd9d9e2, box: 2.2 }, sunDir: [0.35, 0.85, 0.4], sunColor: 0xffffff, sunI: 1.6, hemiSky: 0xffffff, hemiGround: 0xb0b0c8, hemiI: 0.6,
    fog: { color: 0xe6e6f2, near: 160, far: 1100 }, bg: 0xf1f1f5, tone: THREE.AgXToneMapping, exposure: 1.0, env: 0.9,
  },
  // ---- realistic worlds. sky 'real' = scattering + clouds painted once per preset (air: see bakeRealSky). seaSky = [overhead, horizon] for fx.ocean
  'metro-golden': {
    sky: 'real', air: { mie: 1.5, cover: 0.46, base: 1.7, thick: 0.8, cirrus: 0.8, ground: 0x6a5f55 }, haze: 0.85, hazeW: 8, envSize: 128, seaSky: [0x4a6a9a, 0xe0b48c],
    sunDir: [-0.66, 0.27, -0.70], sunColor: 0xffc388, sunI: 3.7, hemiSky: 0xa9c0e4, hemiGround: 0x8d7059, hemiI: 0.62, fogSun: 0xffa95c, fogSunAmt: 0.34,
    fog: { color: 0xcfae98, near: 60, far: 2300 }, bg: 0xcfae98, tone: THREE.ACESFilmicToneMapping, exposure: 0.98, env: 0.85,
  },
  'ocean-day': {
    sky: 'real', air: { mie: 0.8, cover: 0.50, base: 1.4, thick: 1.1, cirrus: 0.45, ground: 0x1d3f55 }, haze: 0.8, hazeW: 13, envSize: 128, seaSky: [0x2f6fb8, 0xb4d2e8],
    sunDir: [0.42, 0.55, -0.72], sunColor: 0xfff1dc, sunI: 3.5, hemiSky: 0xbcd8f5, hemiGround: 0x2f6377, hemiI: 0.6, fogSun: 0xffe2b4, fogSunAmt: 0.16,
    fog: { color: 0xb4cfe4, near: 260, far: 3200 }, bg: 0xb4cfe4, tone: THREE.ACESFilmicToneMapping, exposure: 0.98, env: 0.9,
  },
  'ocean-storm': {
    sky: 'real', air: { mie: 3.0, cover: 0.86, base: 0.7, thick: 1.5, cirrus: 0, gray: 0.85, gain: 0.75, ground: 0x27323a }, haze: 0.95, hazeW: 5, envSize: 128, seaSky: [0x48545e, 0x6f7d87], diskOff: true,
    sunDir: [0.42, 0.55, -0.72], sunColor: 0xb4c3d2, sunI: 0.9, hemiSky: 0x92a3b2, hemiGround: 0x2b3a42, hemiI: 0.95, fogSunAmt: 0,
    fog: { color: 0x68757f, near: 30, far: 1200 }, bg: 0x68757f, tone: THREE.ACESFilmicToneMapping, exposure: 0.95, env: 0.75,
  },
  summit: {
    sky: 'real', air: { mie: 0.35, alt: 3.2, cirrus: 0.75, ground: 0xb9c6d6 }, haze: 0.7, hazeW: 10, envSize: 128, seaSky: [0x20549c, 0xa9c4e2],
    sunDir: [0.76, 0.52, -0.1] /* fixed: the level's baked shadows use this exact sun */, sunColor: 0xffefd8, sunI: 4.0, hemiSky: 0xa8c8f4, hemiGround: 0xb7c3d4, hemiI: 0.62, fogSun: 0xffdcae, fogSunAmt: 0.22,
    fog: { color: 0xa6c0de, near: 220, far: 4000 }, bg: 0xa6c0de, tone: THREE.ACESFilmicToneMapping, exposure: 0.92, env: 0.8,
  },
  forest: {
    sky: 'real', air: { mie: 1.4, cover: 0.48, base: 1.6, thick: 0.9, cirrus: 0.4, ground: 0x3c4630 }, haze: 0.9, hazeW: 5, envSize: 128, seaSky: [0x3f6f9e, 0xb9c8b0],
    sunDir: [-0.52, 0.58, -0.62], sunColor: 0xffe2b0, sunI: 3.0, hemiSky: 0xa9c2a8, hemiGround: 0x4d4a34, hemiI: 0.62, fogSun: 0xffe0a0, fogSunAmt: 0.30,
    fog: { color: 0xa7b5a8, near: 6, far: 230 }, bg: 0xa7b5a8, tone: THREE.ACESFilmicToneMapping, exposure: 1.02, env: 0.55,
  },
  orbit: {
    sky: 'stars', starLimit: 5.6, starSize: 0.68, starGain: 0.5, /* fewer, finer stars: a sunlit orbit view hides the faint ones */ sunDir: [0.78, 0.30, 0.55], sunColor: 0xfffaf2, sunI: 4.6, hemiSky: 0x0c1220, hemiGround: 0x3f6fa8, hemiI: 0.42, seaSky: [0x05070c, 0x26466e],
    fog: null, bg: 0x000000, tone: THREE.ACESFilmicToneMapping, exposure: 1.0, env: 0.6,
    envPal: { top: 0x020308, mid: 0x03050c, hor: 0x18355e, low: 0x2f6aa8, nadir: 0x4f8cc4, sun: 0xffffff, fog: 0x2a558a, fogSunAmt: 0, haze: 0.5, sunSize: 0.05 },
  },
  interior: { // a lit hall inside metro: the city sky still shows through the windows, reflections come from the room
    sky: 'real', skyFrom: 'metro-golden', envSky: 'room', envSize: 128, haze: 0.85, hazeW: 8,
    sunDir: [-0.66, 0.27, -0.70], sunColor: 0xffcf9c, sunI: 1.5, hemiSky: 0xfff0dc, hemiGround: 0x8f7a64, hemiI: 1.35, fogSun: 0xffa95c, fogSunAmt: 0.1,
    fog: { color: 0xcfae98, near: 60, far: 2300 }, bg: 0xcfae98, tone: THREE.ACESFilmicToneMapping, exposure: 1.0, env: 0.95,
  },
};

// ------------------------------------------------------------------ aerial-perspective fog (global, cheap)
// Adds one varying + a pow() to the fog chunk: fog brightens/warms toward the sun, exactly like the sky's horizon haze.
let fogPatched = false;
export function patchAerialFog() {
  if (fogPatched) return; fogPatched = true;
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n\tvarying float vFogDepth;\n\tvarying vec3 vFogDir;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n\tvFogDepth = - mvPosition.z;\n\tvFogDir = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;\n#endif';
  C.fog_pars_fragment = C.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying vec3 vFogDir;\n\tuniform vec3 fogSunDir;\n\tuniform vec3 fogSunColor;\n\tuniform float fogSunAmt;');
  C.fog_fragment = C.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );',
    'vec3 fogC = fogColor + fogSunColor * ( fogSunAmt * pow( max( dot( normalize( vFogDir ), fogSunDir ), 0.0 ), 6.0 ) );\n\tgl_FragColor.rgb = mix( gl_FragColor.rgb, fogC, fogFactor );');
  // plain objects are shared by reference through UniformsUtils.clone, so one update reaches every material
  const add = (u) => { if (u && u.fogColor) { u.fogSunDir = { value: FOG_SUN.dir }; u.fogSunColor = { value: FOG_SUN.color }; u.fogSunAmt = FOG_SUN.amt; } };
  for (const k in THREE.ShaderLib) add(THREE.ShaderLib[k].uniforms);
  add(THREE.UniformsLib.fog);
}

// ------------------------------------------------------------------ environment (low-res PMREM from the sky)
function bakeEnv(renderer, pmrem, skyMat, extra, size = 64) {
  const sc = new THREE.Scene(); const dome = skyDome(skyMat); sc.add(dome); if (extra) sc.add(extra);
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
  const cam = new THREE.CubeCamera(0.05, 50, rt);
  const xr = renderer.xr.enabled, prev = renderer.getRenderTarget(); renderer.xr.enabled = false;
  cam.update(renderer, sc); renderer.setRenderTarget(prev); renderer.xr.enabled = xr;
  const env = pmrem.fromCubemap(rt.texture); rt.dispose(); dome.geometry.dispose();
  return env;
}

export function setupLighting(scene, renderer, { preset = 'aurelia-day', skySize = 512 } = {}) {
  patchAerialFog();
  // adopt the lights main.js already made (so nothing is doubled), else create them
  let hemi = null, sun = null;
  scene.traverse((o) => { if (!hemi && o.isHemisphereLight) hemi = o; if (!sun && o.isDirectionalLight) sun = o; });
  if (!hemi) { hemi = new THREE.HemisphereLight(); scene.add(hemi); }
  if (!sun) { sun = new THREE.DirectionalLight(); scene.add(sun); }
  if (!sun.target.parent) scene.add(sun.target);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const sunDir = new THREE.Vector3(), envCache = new Map(), listeners = [];
  const skies = {}; let dome = null, cur = null, time = 0;
  const cubes = new Map(); let real = null, fade = null; const _fc = new THREE.Color(), _sd = new THREE.Vector3();
  /** Paint (once) and return the cube for a realistic preset. Call rig.warm(name) while loading to avoid the cost later. */
  function cubeFor(name) { const p = PRESETS[name]; if (p.skyFrom) return cubeFor(p.skyFrom); if (!cubes.has(name)) cubes.set(name, bakeRealSky(renderer, _sd.fromArray(p.sunDir).normalize(), p.air, skySize)); return cubes.get(name); }
  function realDome(name, p) { const c = cubeFor(name); if (!real) { real = skyDome(realSkyMaterial(c)); scene.add(real); } const u = real.material.uniforms; u.tA.value = u.tB.value = c; u.uMix.value = 0; realHaze(p); u.uDisk.value = p.diskOff ? 0 : 1; u.uSunCol.value.setHex(p.sunColor); return real; }
  function realHaze(p) { const u = real.material.uniforms; u.uHaze.value = p.haze ?? 0.8; u.uHazeW.value = p.hazeW ?? 9; }
  const pivot = new THREE.Vector3(); // shadow / light centre (moved by shadows.js)

  function skyMatFor(p) {
    if (p.sky === 'atmo') return atmoSkyMaterial(p.pal);
    if (p.sky === 'aurora') return auroraSkyMaterial(p.pal);
    if (p.sky === 'studio') return studioSkyMaterial(p.pal);
    return null; // 'stars': handled by realStarSky (index.js)
  }
  function placeSun() { sun.target.position.copy(pivot); sun.position.copy(pivot).addScaledVector(sunDir, 120); sun.target.updateMatrixWorld(); }

  // the strength is folded into the shared colour: materials copy plain numbers when they are made, so a per-world amount has
  // to travel inside the shared colour object to reach every material
  function fogSun(c, amt) { FOG_SUN.color.r = c.r * amt; FOG_SUN.color.g = c.g * amt; FOG_SUN.color.b = c.b * amt; FOG_SUN.amt.value = 1; }
  function setPreset(name) {
    const p = PRESETS[name]; if (!p) { console.warn('gfx: unknown preset', name); return; }
    cur = name; rig.preset = name; fade = null;
    sunDir.fromArray(p.sunDir).normalize();
    sun.color.setHex(p.sunColor); sun.intensity = p.sunI; placeSun();
    hemi.color.setHex(p.hemiSky); hemi.groundColor.setHex(p.hemiGround); hemi.intensity = p.hemiI;
    renderer.toneMapping = p.tone; renderer.toneMappingExposure = p.exposure;
    if (p.fog) { if (!scene.fog || !scene.fog.isFog) scene.fog = new THREE.Fog(p.fog.color, p.fog.near, p.fog.far); scene.fog.color.setHex(p.fog.color); scene.fog.near = p.fog.near; scene.fog.far = p.fog.far; }
    else scene.fog = null;
    scene.background = new THREE.Color(p.bg);
    // fog sun tint follows the same sun
    FOG_SUN.dir.x = sunDir.x; FOG_SUN.dir.y = sunDir.y; FOG_SUN.dir.z = sunDir.z;
    const fc = new THREE.Color(p.pal?.fogSun ?? p.fogSun ?? p.sunColor); fogSun(fc, p.fog ? (p.pal?.fogSunAmt ?? p.fogSunAmt ?? 0.3) : 0);
    // sky dome
    if (p.sky === 'real') skies[name] = realDome(name, p);
    if (!skies[name]) { const m = skyMatFor(p); skies[name] = m ? skyDome(m) : null; if (skies[name]) { skies[name].visible = false; scene.add(skies[name]); } }
    if (dome) dome.visible = false; dome = skies[name]; if (dome) { dome.visible = true; const u = dome.material.uniforms; if (u.uSunDir) u.uSunDir.value.copy(sunDir); if (u.uFog && scene.fog) u.uFog.value.copy(scene.fog.color); }
    rig.sky = dome; if (dome && dome === real && scene.fog) hazeSync();
    // environment: baked once per preset at 64px (the sun disk is toned down so it doesn't double the light's specular)
    if (!envCache.has(name)) {
      const m = p.envSky === 'room' ? roomSkyMaterial() : p.sky === 'real' ? realSkyMaterial(cubeFor(name)) : p.sky === 'stars' ? atmoSkyMaterial(p.envPal) : skyMatFor(p); if (m.uniforms.uHaze && p.sky === 'real') m.uniforms.uHaze.value = 0;
      if (m.uniforms.uSunDir) m.uniforms.uSunDir.value.copy(sunDir);
      if (m.uniforms.uDisk) m.uniforms.uDisk.value = 0.15;
      if (m.uniforms.uFog && p.fog) m.uniforms.uFog.value.setHex(p.fog.color);
      const env = bakeEnv(renderer, pmrem, m, null, p.envSize || 64); m.dispose();
      envCache.set(name, env.texture);
    }
    scene.environment = p.env > 0 ? envCache.get(name) : null;
    rig.envIntensity = p.env;
    for (const f of listeners) f(name, p);
  }

  const lp = (x, y, k) => x + (y - x) * k, _x = new THREE.Color(), _y = new THREE.Color(), mixHex = (out, a, b, k) => out.copy(_x.setHex(a)).lerp(_y.setHex(b), k);
  function blend(k) { const { a, b } = fade, u = real.material.uniforms; u.uMix.value = k; mixHex(sun.color, a.sunColor, b.sunColor, k); sun.intensity = lp(a.sunI, b.sunI, k); mixHex(hemi.color, a.hemiSky, b.hemiSky, k); mixHex(hemi.groundColor, a.hemiGround, b.hemiGround, k); hemi.intensity = lp(a.hemiI, b.hemiI, k); mixHex(scene.fog.color, a.fog.color, b.fog.color, k); scene.fog.near = lp(a.fog.near, b.fog.near, k); scene.fog.far = lp(a.fog.far, b.fog.far, k); renderer.toneMappingExposure = lp(a.exposure, b.exposure, k); u.uHaze.value = lp(a.haze ?? 0.8, b.haze ?? 0.8, k); u.uHazeW.value = lp(a.hazeW ?? 9, b.hazeW ?? 9, k); u.uDisk.value = lp(a.diskOff ? 0 : 1, b.diskOff ? 0 : 1, k); mixHex(_fc, a.fogSun ?? a.sunColor, b.fogSun ?? b.sunColor, k); fogSun(_fc, lp(a.fogSunAmt ?? 0.3, b.fogSunAmt ?? 0.3, k)); }
  function hazeSync() { const u = real.material.uniforms; _fc.copy(scene.fog.color).convertLinearToSRGB(); u.uFogC.value.set(_fc.r, _fc.g, _fc.b); u.uFogS.value.set(FOG_SUN.color.r, FOG_SUN.color.g, FOG_SUN.color.b); }
  const rig = {
    hemi, sun, sky: null, preset: null, sunDir, pivot, envIntensity: 1, presets: PRESETS,
    setPreset,
    /** Paint a realistic sky and its reflections ahead of time (loading screen). */
    warm(name) { const p = PRESETS[name]; if (p && p.sky === 'real') cubeFor(name); },
    /** Weather: blend from the current realistic preset to another over secs (light, fog, sky, exposure). Falls back to setPreset. */
    fadePreset(name, secs = 8) {
      const a = PRESETS[cur], b = PRESETS[name]; if (!b || name === cur) return; if (!a || a.sky !== 'real' || b.sky !== 'real' || !a.fog || !b.fog || a.tone !== b.tone || secs <= 0) return setPreset(name);
      const c = cubeFor(name), from = real.material.uniforms.tA.value; setPreset(name); const u = real.material.uniforms; u.tA.value = from; u.tB.value = c; u.uMix.value = 0; fade = { a, b, t: 0, d: secs, c }; blend(0);
    },
    onPreset(f) { listeners.push(f); },
    placeSun,
    setSunDir(v) { sunDir.copy(v).normalize(); placeSun(); FOG_SUN.dir.x = sunDir.x; FOG_SUN.dir.y = sunDir.y; FOG_SUN.dir.z = sunDir.z; if (dome && dome.material.uniforms.uSunDir) dome.material.uniforms.uSunDir.value.copy(sunDir); for (const f of listeners) f(rig.preset, PRESETS[rig.preset]); },
    update(dt, t) { time = t; if (fade) { fade.t += dt; const k = Math.min(1, fade.t / fade.d); blend(k * k * (3 - 2 * k)); if (k >= 1) { const u = real.material.uniforms; u.tA.value = fade.c; u.uMix.value = 0; fade = null; } } if (dome === real && real && scene.fog) hazeSync(); if (dome && dome.material.uniforms.uTime) dome.material.uniforms.uTime.value = t; },
  };
  setPreset(preset);
  return rig;
}
