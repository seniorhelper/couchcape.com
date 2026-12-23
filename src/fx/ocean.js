// CouchCape fx: open ocean. One polar disc that follows the viewer (dense near, coarse at the horizon). Gerstner swell in
// the vertex shader, analytic normals plus two drifting ripple layers, Fresnel sky reflection, a soft sun path, light
// through the crests, whitecaps that grow with the storm. Adapted from the owner's LookInsideVR hurricane sea (sky.js),
// with sideways wave motion, storm blending and the same fog as every other material here.
import * as THREE from 'three';
import { noiseTexture } from './particles.js';
import { PRESETS } from '../gfx/lighting.js';

const W = [[12, 74, 0.030], [-28, 43, 0.030], [47, 27, 0.028], [-61, 16.5, 0.026], [83, 10.5, 0.024], [-7, 6.8, 0.022]].map(([a, L, st]) => { const r = a * Math.PI / 180, k = 2 * Math.PI / L; return { dx: Math.cos(r), dz: Math.sin(r), k, w: Math.sqrt(9.81 * k), a: st / k * 0.85 }; });
const f = (v) => v.toFixed(5);
const GL = `
vec3 waveHN(vec2 p, float t, float amp, float fp, out vec2 sh){ vec3 r = vec3(0.); sh = vec2(0.);
${W.map((w) => `  { float ph = dot(vec2(${f(w.dx)}, ${f(w.dz)}), p) * ${f(w.k)} - t * ${f(w.w)}; float a = ${f(w.a)} * amp * (1. - smoothstep(${f(0.08 * 2 * Math.PI / w.k)}, ${f(0.26 * 2 * Math.PI / w.k)}, fp)); float c = cos(ph); r.x += a * sin(ph); r.yz += a * ${f(w.k)} * c * vec2(${f(w.dx)}, ${f(w.dz)}); sh += a * .9 * c * vec2(${f(w.dx)}, ${f(w.dz)}); }`).join('\n')}
  return r; }`;
const ampOf = (s) => 1 + s * 2.1;

export function makeOcean(ctx, parent, { center, size = 3000, sunDir, storm = 0, color } = {}) {
  const C = new THREE.Vector3(); if (center) C.copy(center); const low = ctx.qTier && ctx.qTier() > 0;
  const pos = [0, 0, 0], idx = [], rings = [0]; let r = 0, st = low ? 0.8 : 0.55; while (r < size) { r += st; st *= low ? 1.062 : 1.05; rings.push(r); } const NS = low ? 96 : 144;
  for (let i = 1; i < rings.length; i++) for (let j = 0; j < NS; j++) { const a = (j + (i & 1) * 0.5) / NS * Math.PI * 2; pos.push(Math.cos(a) * rings[i], 0, Math.sin(a) * rings[i]); }
  for (let j = 0; j < NS; j++) idx.push(0, 1 + (j + 1) % NS, 1 + j); for (let i = 1; i < rings.length - 1; i++) for (let j = 0; j < NS; j++) { const a = 1 + (i - 1) * NS + j, b = 1 + (i - 1) * NS + (j + 1) % NS; idx.push(a, b, a + NS, b, b + NS, a + NS); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), size * 1.2);
  const U = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: { value: 0 }, uAmp: { value: 1 }, uFoam: { value: 0.2 }, uC: { value: C }, uSunDir: { value: new THREE.Vector3(0.4, 0.4, -0.8) }, uZen: { value: new THREE.Color(0x2c66b8) }, uHor: { value: new THREE.Color(0xb9d6ee) }, uSunC: { value: new THREE.Color(1, 0.94, 0.82) }, uDeep: { value: new THREE.Color(color ?? 0x04263a) }, uScat: { value: new THREE.Color(0x1d8a86) }, uN: { value: noiseTexture() }, uGlow: { value: 1 }, uRc: { value: new THREE.Vector4(0, 0, 0, 0) } };
  const m = new THREE.ShaderMaterial({ fog: true, uniforms: U, vertexShader: `uniform float uTime, uAmp; uniform vec3 uC; varying vec3 vW; varying vec2 vR; varying float vH, vDist;
${GL}
#include <common>
#include <fog_pars_vertex>
void main(){ vec4 w = modelMatrix * vec4(position, 1.); vec2 q = w.xz - uC.xz; vDist = length(w.xz - cameraPosition.xz); vec2 sh; vec3 h = waveHN(q, uTime, uAmp, .5 + .046 * vDist, sh); vR = q; vH = h.x / max(uAmp, .05);
  float fade = 1. - smoothstep(260., 900., vDist); w.y += h.x * fade; w.xz += sh * fade; vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`, fragmentShader: `uniform float uTime, uAmp, uFoam, uGlow; uniform vec3 uSunDir, uZen, uHor, uSunC, uDeep, uScat; uniform sampler2D uN; varying vec3 vW; varying vec2 vR; varying float vH, vDist;
${GL}
#include <common>
#include <fog_pars_fragment>
vec3 sky(vec3 d){ vec3 c = mix(uHor, uZen, pow(smoothstep(-.02, .62, d.y), .75)); float s = max(dot(d, uSunDir), 0.); return c + uSunC * (pow(s, 5.) * .22 + pow(s, 40.) * .35) * uGlow; }
void main(){ vec3 V = normalize(cameraPosition - vW); float fp = vDist * .0016 / max(V.y, .04); vec2 sh; vec3 hn = waveHN(vR, uTime, uAmp, fp, sh); float far = smoothstep(60., 1100., vDist);
  vec2 sl = hn.yz * (1. - far * .8); vec2 e = vec2(.013, 0.), q1 = vR * .043 + vec2(uTime * .011, uTime * .006), q2 = vec2(vR.y, -vR.x) * .137 + vec2(-uTime * .017, uTime * .021);
  float a0 = texture2D(uN, q1).r, b0 = texture2D(uN, q2).g; vec2 d1 = vec2(texture2D(uN, q1 + e).r - a0, texture2D(uN, q1 + e.yx).r - a0), d2 = vec2(texture2D(uN, q2 + e).g - b0, texture2D(uN, q2 + e.yx).g - b0);
  float dk = (1. - smoothstep(20., 480., vDist)) * (.55 + .45 * min(uAmp, 2.)); sl += (d1 * 1.15 + vec2(-d2.y, d2.x) * 1.35) * dk;
  vec3 N = normalize(vec3(-sl.x, 1., -sl.y)); float nv = max(dot(N, V), 0.); float F = .02 + .98 * pow(1. - nv, 5.) * (1. - .35 * far); vec3 R = reflect(-V, N); R.y = abs(R.y); vec3 L = uSunDir;
  float up = max(vH, 0.) * .62; float sss = up * (.35 + .65 * pow(max(dot(L, -V) * .5 + .5, 0.), 2.)) * smoothstep(-.05, .3, L.y); vec3 body = uDeep * (.6 + .5 * max(L.y, 0.)) * (.85 + .4 * a0) + uScat * (sss * .55 + .035); vec3 c = mix(body, sky(R), F);
  float sp = max(dot(R, L), 0.), gl = 1. + fp * 2.6; c += uSunC * uGlow * (pow(sp, 320. / gl) * 3.2 / pow(gl, .75) + pow(sp, 28.) * .07);
  float fm = texture2D(uN, vR * .075 + vec2(uTime * .012, 0.)).a, fn = texture2D(uN, vR * .31 - vec2(0., uTime * .02)).a, bub = texture2D(uN, vR * .9).b; float streak = texture2D(uN, vec2(dot(vR, vec2(.98, .2)) * .008, dot(vR, vec2(-.2, .98)) * .07)).r;
  float crest = smoothstep(1.05 - uFoam * .75, 1.75 - uFoam * .6, vH * .75 + fm * .85); float foam = clamp(crest * smoothstep(.30, .75, fn) * (.55 + .6 * bub) + smoothstep(.62, .85, streak) * smoothstep(.35, 1., uFoam) * fn * .6, 0., 1.) * (1. - far * .75);
  vec3 fc = (mix(uHor, vec3(1.), .55) * .62 + uSunC * .22 * max(L.y + .2, 0.)); c = mix(c, fc, foam * .9); gl_FragColor = vec4(c, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}` });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'fx-ocean'; mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.userData.matLocked = true; mesh.position.copy(C); if (parent) parent.add(mesh);
  let s = storm, preset = null; const dir = sunDir ? new THREE.Vector3().copy(sunDir).normalize() : null, _w = new THREE.Vector3(), cd = new THREE.Color(), cs = new THREE.Color(); const calm = U.uDeep.value.clone();
  const o = { mesh, get storm() { return s; }, set storm(v) { s = Math.min(1, Math.max(0, v)); }, level: C.y,
    /** height of the sea (world metres) at x, z. t = the time you pass to update(), or leave it out for now */
    heightAt(x, z, t = U.uTime.value) { const A = ampOf(s), X = x - C.x, Z = z - C.z; let px = X, pz = Z, h = 0; for (let k = 0; k < 3; k++) { let sx = 0, sz = 0; h = 0; for (let i = 0; i < W.length; i++) { const w = W[i], ph = (w.dx * px + w.dz * pz) * w.k - t * w.w, c = w.a * A * 0.9 * Math.cos(ph); sx += c * w.dx; sz += c * w.dz; h += w.a * A * Math.sin(ph); } px = X - sx; pz = Z - sz; } return C.y + h; },
    normalAt(x, z, out, t) { const e = 0.6, h = o.heightAt(x, z, t); return out.set(h - o.heightAt(x + e, z, t), e, h - o.heightAt(x, z + e, t)).normalize(); },
    update(dt, t, camera) { U.uTime.value = t; U.uAmp.value = ampOf(s); U.uFoam.value = 0.22 + s * 0.78; U.uGlow.value = 1 - s * 0.85; const cam = camera || ctx.camera; cam.getWorldPosition(_w); if (mesh.parent) { mesh.parent.worldToLocal(_w); } mesh.position.x = Math.round(_w.x); mesh.position.z = Math.round(_w.z);
      const rig = ctx.gfx && ctx.gfx.getRig && ctx.gfx.getRig(); if (rig) { U.uSunDir.value.copy(dir || rig.sunDir); if (rig.preset !== preset) { preset = rig.preset; const p = PRESETS[preset] || {}, pal = p.pal || {}; U.uZen.value.set(p.seaSky ? p.seaSky[0] : pal.top ?? 0x2c66b8); U.uHor.value.set(p.seaSky ? p.seaSky[1] : pal.fog ?? pal.hor ?? 0xb9d6ee); U.uSunC.value.set(p.sunColor ?? 0xfff0d6); } }
      cd.setRGB(0.012, 0.030, 0.036); U.uDeep.value.copy(calm).lerp(cd, s * 0.8); cs.setRGB(0.05, 0.16, 0.15); U.uScat.value.setRGB(0.012, 0.25, 0.24).lerp(cs, s); },
    dispose() { g.dispose(); m.dispose(); mesh.removeFromParent(); } };
  return o;
}
