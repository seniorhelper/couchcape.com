// Open Ocean: sky with baked clouds and a travelling storm front, plus the sea itself.
// Idea lifted from the owner's hurricane ride (one set of "mood" uniforms shared by sky and sea, polar grid that follows
// the camera, footprint-faded waves) and rebuilt with true Gerstner waves, a whirlpool, storm region, shore foam and
// a wave-slope aware Fresnel so the far sea goes deep blue the way real sea does.
import * as THREE from 'three';
import { FOG_SUN } from '../../gfx/sky.js';
import { mulberry, noise2t, fbm2t, sstep, clamp, softTexture } from './kit.js';

// direction (deg), wavelength (m), share of steepness
const WAVES = [[14, 104, 0.27], [-21, 61, 0.24], [43, 34, 0.17], [-57, 19, 0.13], [81, 11.5, 0.09], [-9, 6.8, 0.07]].map(([a, l, s]) => {
  const r = a * Math.PI / 180, k = 2 * Math.PI / l; return { dx: Math.sin(r), dz: Math.cos(r), k, w: Math.sqrt(9.81 * k), a: l * s * 0.026 };
});
const PINCH = 1.45; // horizontal gather towards the crests (1 = textbook deep-water orbit)
export const WHIRL_R = 15;
const f5 = x => { const s = x.toFixed(5); return s.includes('.') ? s : s + '.0'; };

const FIELD_GLSL = `
uniform vec4 uAmp;    // calm amplitude, extra storm amplitude, storm inner radius, storm outer radius
uniform vec4 uVortex; // x, z, depth, spin time
float ampAt(vec2 p){ float r = length(p - uVortex.xy); return (uAmp.x + uAmp.y * (1. - smoothstep(uAmp.z, uAmp.w, r))) * mix(1., .3, (1. - smoothstep(18., 85., r)) * step(.01, uVortex.z)); }
// p0: rest position. out d: displacement; out s: slope sums (dx, dz) ; returns crest measure (also pinch)
void gerstner(vec2 p, float t, float amp, float fp, out vec3 d, out vec3 s){
  d = vec3(0.); s = vec3(0.);
${WAVES.map(w => `  { float ph = dot(vec2(${f5(w.dx)}, ${f5(w.dz)}), p) * ${f5(w.k)} - t * ${f5(w.w)}; float a = ${f5(w.a)} * amp * (1. - smoothstep(${f5(0.09 * 6.2832 / w.k)}, ${f5(0.28 * 6.2832 / w.k)}, fp)); float sn = sin(ph), cs = cos(ph);
    d += vec3(${f5(w.dx * PINCH)} * a * cs, a * sn, ${f5(w.dz * PINCH)} * a * cs); s += vec3(${f5(w.dx * w.k)} * a * cs, ${f5(w.k * PINCH)} * a * sn, ${f5(w.dz * w.k)} * a * cs); }`).join('\n')}
}
float funnel(float r2){ return -uVortex.z / (1. + r2 / ${f5(WHIRL_R * WHIRL_R)}); }`;

const SKY_GLSL = `
uniform vec3 uSunDir, uZen, uMid, uHor, uGlow, uStormLo, uStormHi; uniform samplerCube uCloud; uniform vec4 uStorm; // dir.x, dir.z, closeness 0..1, flash
uniform vec3 fogColor, uFogStorm, fogSunColor, uFogSunDir; uniform float uFogSunAmt;
float stormWall(vec3 d, float n){ float l = max(length(d.xz), 1e-3); float s = dot(d.xz / l, uStorm.xy); s = mix(s, 1., smoothstep(.45, 1., d.y) * .5);
  float e = mix(.93, -1.6, uStorm.z); float w = smoothstep(e - .12, e + .3, s + (n - .5) * .35); float top = mix(.34, 1.6, uStorm.z); return w * (1. - smoothstep(top - .16, top + .1, d.y + (n - .5) * .25)) * smoothstep(0., .06, uStorm.z); }
vec3 skyCol(vec3 d, float bias, out float wall){
  float h = max(d.y, 0.); vec3 c = mix(uHor, uMid, smoothstep(0., .22, h)); c = mix(c, uZen, smoothstep(.15, .85, h));
  float mu = max(dot(d, uSunDir), 0.); vec3 glow = uGlow * (pow(mu, 6.) * .16 + pow(mu, 48.) * .4 + pow(mu, 500.) * .8);
  c += glow; vec4 cl = textureCube(uCloud, vec3(d.x, h, d.z), bias);
  float a = cl.r * smoothstep(.015, .1, h);
  vec3 lit = mix(uMid * .62 + vec3(.10, .09, .10), vec3(1.32, 1.24, 1.12), cl.g) ; lit += uGlow * pow(mu, 10.) * (1. - cl.r * .55) * .9;
  c = mix(c, lit, a * .96);
  wall = stormWall(d, cl.b);
  vec3 st = mix(uStormLo, uStormHi, clamp(cl.b * 1.25 - .15 + h * .25, 0., 1.)) * (1. + uStorm.w * 2.2 * smoothstep(.35, .8, cl.b));
  return mix(c, st, wall);
}
vec3 hazeCol(vec3 d, float wall){ return mix(fogColor + fogSunColor * (uFogSunAmt * pow(max(dot(d, uFogSunDir), 0.), 6.)), uFogStorm, wall); }`;

const NOISE = `float hh(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(hh(i), hh(i+vec3(1,0,0)), f.x), mix(hh(i+vec3(0,1,0)), hh(i+vec3(1,1,0)), f.x), f.y), mix(mix(hh(i+vec3(0,0,1)), hh(i+vec3(1,0,1)), f.x), mix(hh(i+vec3(0,1,1)), hh(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fb(vec3 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++){ s += a * vn(p); p = p * 2.03 + vec3(17.1, 3.7, 9.2); a *= .5; } return s * 1.03; }`;

function bakeClouds(renderer, size, sunDir) { // one-time raymarch of a fair-weather cumulus layer + high cirrus + storm texture
  const rt = new THREE.WebGLCubeRenderTarget(size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: { uSun: { value: sunDir } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `precision highp float; varying vec3 vP; uniform vec3 uSun; ${NOISE}
float dens(vec3 p){ float hgt = clamp((p.y - 1.) / .42, 0., 1.); float shape = smoothstep(0., .12, hgt) * (1. - smoothstep(.25, 1., hgt)); float big = vn(p * vec3(.45, 0., .45) + 4.); float c = fb(p * vec3(1.9, 2.8, 1.9) + vec3(3., 0., 8.)); c += (vn(p * 21.) - .5) * .07; return clamp((c - mix(.63, .47, big) - (1. - shape) * .3) * 7., 0., 1.); }
void main(){ vec3 d = normalize(vP); float a = 0., g = 0.; 
  if (d.y > .012) { float t0 = 1. / d.y, t1 = 1.42 / d.y; t1 = min(t1, t0 + 2.2); float dt = (t1 - t0) / 12., T = 1.; 
    for (int i = 0; i < 12; i++){ vec3 p = d * (t0 + (float(i) + .5) * dt); float de = dens(p); if (de > .01) { float s1 = dens(p + uSun * .1), s2 = dens(p + uSun * .26); float li = exp(-(s1 * 1.1 + s2 * .9)) ; li = mix(li, 1., .12) * (.55 + .45 * clamp((p.y - 1.) / .3, 0., 1.)); float al = 1. - exp(-de * dt * 9.); g += T * al * li; a += T * al; T *= 1. - al; } }
    if (a > 1e-3) g /= a; a *= 1. - smoothstep(6., 22., t0);
    vec2 q = d.xz / (d.y + .12); float ci = fb(vec3(q.x * .7 + fb(vec3(q * .6, 2.)) * 1.6, q.y * 2.6, 5.)); ci = smoothstep(.55, .95, ci) * .26 * smoothstep(.04, .3, d.y); float na = a + ci * (1. - a); g = na > 1e-3 ? (g * a + .95 * ci * (1. - a)) / na : 0.; a = na; }
  vec3 sp = d * vec3(2.2, 4.4, 2.2); float st = fb(sp + vec3(fb(sp * .8 + 9.), 0., fb(sp * .8 + 3.)) * 1.5); st = smoothstep(.22, .82, st);
  gl_FragColor = vec4(clamp(a, 0., 1.), clamp(g, 0., 1.), st, 1.); }` });
  const sc = new THREE.Scene(), box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), mat); box.frustumCulled = false; sc.add(box);
  const cam = new THREE.CubeCamera(0.1, 10, rt), xr = renderer.xr.enabled, prev = renderer.getRenderTarget(); renderer.xr.enabled = false; cam.update(renderer, sc); renderer.setRenderTarget(prev); renderer.xr.enabled = xr;
  mat.dispose(); box.geometry.dispose(); return rt;
}

function rippleTexture(renderer, S = 512) { // tileable wind-ripple slopes: a sum of whole-number waves, painted once on the GPU
  const R = mulberry(404), W = []; for (let i = 0; i < 56; i++) { const m = 3 + R() ** 1.25 * 44, an = (R() - 0.5) * 3 + (R() < 0.2 ? 1.57 : 0); const fx = Math.round(Math.sin(an) * m), fy = Math.round(Math.cos(an) * m) || 1; W.push(`w(${f5(fx)},${f5(fy)},${f5(R() * 6.28)},${f5(0.8 / Math.pow(Math.hypot(fx, fy), 0.98))});`); }
  if (!renderer) return tex(new Uint8Array(4).map((_, i) => (i < 2 ? 128 : 255)), 1);
  const rt = new THREE.WebGLRenderTarget(S, S, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, anisotropy: 4 });
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `precision highp float; varying vec2 vU; vec2 s; vec2 q; void w(float x, float y, float p, float a){ float f = 6.2831853 * (x * q.x + y * q.y) + p; float c = cos(f); s += vec2(x, y) * a * (c + .35 * c * sin(f)); }
void main(){ s = vec2(0.); q = vU; ${W.join('')} gl_FragColor = vec4(s * .105 * .5 + .5, 1., 1.); }` });
  const sc = new THREE.Scene(), qd = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); qd.frustumCulled = false; sc.add(qd); const cam = new THREE.Camera(), xr = renderer.xr.enabled, prev = renderer.getRenderTarget(); renderer.xr.enabled = false; renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(prev); renderer.xr.enabled = xr; mat.dispose(); qd.geometry.dispose();
  const t = rt.texture; t.userData.rt = rt; return t;
}
function foamTexture(S = 256) { // R: lacy foam cells, G: soft cloudy breakup
  const R = mulberry(88), n = 110, P = Array.from({ length: n }, () => [R(), R()]), a = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u0 = x / S, v0 = y / S, w = (noise2t(u0 * 8, v0 * 8, 8, 3) - 0.5) * 0.05, u = u0 + w, v = v0 - w; let b = 9, b2 = 9;
    for (let i = 0; i < n; i++) { let dx = Math.abs(u - P[i][0]), dy = Math.abs(v - P[i][1]); if (dx > 0.5) dx = 1 - dx; if (dy > 0.5) dy = 1 - dy; const d = dx * dx + dy * dy; if (d < b) { b2 = b; b = d; } else if (d < b2) b2 = d; }
    const e = Math.sqrt(b2) - Math.sqrt(b), f = fbm2t(u0, v0, 4, 5, 7), fi = fbm2t(u0, v0, 24, 3, 17), lace = (1 - sstep(0.0, 0.035 + f * 0.02, e)), o = (y * S + x) * 4;
    a[o] = clamp(lace * (0.35 + fi * 0.9) + sstep(0.5, 0.72, f) * (0.35 + fi * 0.8) * 0.8) * 255; a[o + 1] = clamp((f - 0.25) * 2) * 255; a[o + 2] = fi * 255; a[o + 3] = 255;
  }
  return tex(a, S);
}
function tex(a, S) { const t = new THREE.DataTexture(a, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }

/** o: { root, offset, renderer, sunDir, island:{x,z,r}, rig:{x,z,leg}, vortex:{x,z}, low } */
export function createSea(o) {
  const { root, offset } = o, cloudRT = o.renderer ? bakeClouds(o.renderer, o.low ? 256 : 512, o.sunDir) : null, C = h => new THREE.Color(h);
  const nrm = rippleTexture(o.renderer), foam = foamTexture(), col = { day: C(0xbfd3e2), storm: C(0x3f4a52) }, tmp = C(0);
  const S = { // shared uniforms
    uSunDir: { value: o.sunDir }, uZen: { value: C(0x1d4f9e) }, uMid: { value: C(0x5c97d6) }, uHor: { value: C(0xe6d8c2) }, uGlow: { value: C(0xffbf78) }, uStormLo: { value: C(0x1f272e) }, uStormHi: { value: C(0x6d7a83) },
    uCloud: { value: cloudRT ? cloudRT.texture : null }, uStorm: { value: new THREE.Vector4(0, -1, 0, 0) }, uFogStorm: { value: new THREE.Vector3(0.27, 0.31, 0.34) },
    fogSunColor: { value: FOG_SUN.color }, uFogSunDir: { value: FOG_SUN.dir }, uFogSunAmt: FOG_SUN.amt,
    uAmp: { value: new THREE.Vector4(1, 0, 90, 420) }, uVortex: { value: new THREE.Vector4(o.vortex.x, o.vortex.z, 0, 0) }, uTime: { value: 0 }, uOrg: { value: new THREE.Vector2(offset.x, offset.z) },
  };
  const fogU = () => ({ fogColor: { value: C(0xbfd3e2) }, fogNear: { value: 100 }, fogFar: { value: 3000 }, fogDensity: { value: 0 } });

  // ---------------- sky dome (sits on the far plane, drawn over the engine's plain dome)
  const skyU = { ...fogU(), ...S }; 
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false, fog: true, uniforms: skyU,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; gl_Position.z = p.w * .99999; }',
    fragmentShader: `varying vec3 vD; ${SKY_GLSL}
void main(){ vec3 d = normalize(vD); float wall; vec3 c = skyCol(d, 0., wall); float mu = dot(d, uSunDir), cover = textureCube(uCloud, vec3(d.x, max(d.y, 0.), d.z)).r;
  c += uGlow * (smoothstep(.99988, .99994, mu) * 60. + smoothstep(.996, 1., mu) * .5) * pow(1. - wall, 3.) * (1. - cover * .85);
  gl_FragColor = vec4(c, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeCol(d, wall), 1. - smoothstep(-.012, .11, d.y) * (1. - .22 * exp(-max(d.y, 0.) * 7.)));
  gl_FragColor.rgb += (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) - .5) / 255.;
}` })); sky.frustumCulled = false; sky.renderOrder = -90; sky.name = 'ocean-sky'; root.add(sky);

  // ---------------- the sea
  const pos = [0, 0, 0], idx = [], rings = []; { let r = 0, st = 0.8; while (r < 3300) { r += st; st *= o.low ? 1.066 : 1.052; rings.push(r); } rings.push(4120); }
  const NS = o.low ? 128 : 160;
  for (const r of rings) for (let j = 0; j < NS; j++) { const a = j / NS * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  for (let j = 0; j < NS; j++) idx.push(0, 1 + (j + 1) % NS, 1 + j);
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < NS; j++) { const a = 1 + i * NS + j, b = 1 + i * NS + (j + 1) % NS, c = a + NS, d = b + NS; idx.push(a, b, c, b, d, c); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4500);
  const isl = o.island, rig = o.rig;
  const seaU = { ...fogU(), ...S, uNrm: { value: nrm }, uFoamT: { value: foam }, uDeep: { value: C(0x04263b) }, uScat: { value: C(0x17777a) }, uShal: { value: C(0x2fa79b) }, uSunC: { value: C(0xffd9a6) }, uCam: { value: new THREE.Vector2() },
    uIsl: { value: new THREE.Vector3(isl.x, isl.z, isl.r) }, uRig: { value: new THREE.Vector3(rig.x, rig.z, rig.leg) }, uFoamAmt: { value: 0.3 } };
  const sea = new THREE.Mesh(geo, new THREE.ShaderMaterial({ fog: true, uniforms: seaU,
    vertexShader: `uniform float uTime; uniform vec2 uCam; varying vec2 vP; varying vec3 vR; varying float vDist, vAmp; ${FIELD_GLSL}
void main(){ vec2 p = position.xz + uCam; float dist = length(position.xz); float amp = ampAt(p); vec3 d, s; gerstner(p, uTime, amp, .4 + .05 * dist, d, s);
  float fd = 1. - smoothstep(500., 1500., dist); d *= fd; vec2 r = p - uVortex.xy; d.y += funnel(dot(r, r));
  vec4 w = modelMatrix * vec4(position + d, 1.); vP = p; vDist = dist; vAmp = amp; vR = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${SKY_GLSL}
uniform float uTime, fogNear, fogFar, uFoamAmt; uniform sampler2D uNrm, uFoamT; uniform vec3 uDeep, uScat, uShal, uSunC, uIsl, uRig; varying vec2 vP; varying vec3 vR; varying float vDist, vAmp; ${FIELD_GLSL}
${islandGLSL}
void main(){
  float L = length(vR); vec3 V = vR / L; float fp = L * .0013 / max(V.y, .05);
  vec3 d, s; gerstner(vP, uTime, vAmp, fp, d, s); vec2 sl = s.xz / max(1. - s.y, .35); float crest = s.y;
  // wind ripples: three drifting layers, turned against each other so no tile shows, faded once a pixel covers them
  float storm = clamp((vAmp - 1.) * .6, 0., 1.); vec2 q = vP + d.xz;
  vec2 r1 = texture2D(uNrm, mat2(.86, .51, -.51, .86) * q * .0137 + vec2(.003, .009) * uTime).xy - .5, r2 = texture2D(uNrm, mat2(.62, -.78, .78, .62) * q * .053 + vec2(-.009, .017) * uTime).xy - .5, r3 = texture2D(uNrm, q * .27 + vec2(.03, .05) * uTime).xy - .5;
  float k1 = 1. - smoothstep(1.2, 7., fp), k2 = 1. - smoothstep(.45, 2.4, fp), k3 = 1. - smoothstep(.09, .6, fp); vec2 rp = r1 * .34 * k1 + r2 * .36 * k2 + r3 * .30 * k3; float gust = texture2D(uFoamT, q * .0017 + .002 * uTime).g; float gust2 = texture2D(uFoamT, q.yx * .0061 - .003 * uTime).g; rp *= mix(.4, 1.35, gust * .6 + gust2 * .4) * (1. + storm * .9);
  sl += rp;
  // whirlpool: funnel slope and spinning streaks
  vec2 vr = vP - uVortex.xy; float r2v = dot(vr, vr), vq = 1. + r2v / ${f5(WHIRL_R * WHIRL_R)}; sl += uVortex.z * 2. * vr / ${f5(WHIRL_R * WHIRL_R)} / (vq * vq);
  vec3 N = normalize(vec3(-sl.x, 1., -sl.y)); float ndv = max(dot(N, V), .02);
  // what the pixel cannot resolve becomes slope variance: it widens the sun's path and weakens grazing reflection (far sea stays blue)
  float var = .012 + .05 * (1. - k1) + .018 * (1. - k2) + .008 * (1. - k3) + storm * .03; float sg = sqrt(var);
  float F = .02 + .98 * pow(1. - ndv, 5. * exp(-2.69 * sg)) / (1. + 22.7 * pow(sg, 1.5));
  vec3 R = reflect(-V, N); R.y = abs(R.y) + sg * .35; R = normalize(R); float w1; vec3 refl = skyCol(R, 1.5 + sg * 9., w1);
  float sunVis = 1. - w1; float hgt = clamp(d.y / 1.6 + .35, 0., 1.6);
  // water body: deep blue-green, light scattered through sunlit crests, turquoise over the shallows
  float back = pow(max(dot(V, -normalize(vec3(uSunDir.x, 0., uSunDir.z))), 0.), 3.);
  vec3 body = uDeep * (.75 + .5 * max(uSunDir.y, 0.)) * mix(1., .55, storm) ; float th = pow(max(1. - ndv, 0.), 2.) * .35 + .12;
  body += uScat * hgt * hgt * (.035 + .5 * back * th + .09 * clamp(crest * 4., 0., 1.)) * mix(.45, 1., sunVis);
  float ir = islandR(vP - uIsl.xy) * uIsl.z, id = length(vP - uIsl.xy) - ir; float shal = exp(-max(id, 0.) / 13.); body = mix(body, uShal * (.42 + .2 * sunVis), shal * .8);
  vec3 c = mix(body, refl, F);
  // sun glitter: Beckmann-like lobe on the wave slopes
  vec3 H = normalize(V + uSunDir); float nh = max(dot(N, H), .001), t2 = (1. - nh * nh) / (nh * nh); float D = exp(-t2 / (2. * var)) / (var * nh * nh * nh * nh); float vf = .02 + .98 * pow(1. - max(dot(V, H), 0.), 5.);
  c += uSunC * min(D * vf * .13, 7.) * sunVis;
  // foam: breaking crests, wind streaks, shore wash, rig legs, whirlpool arms
  vec3 f1 = texture2D(uFoamT, q * .061 + vec2(.004, .009) * uTime).rgb, f2 = texture2D(uFoamT, mat2(.8, .6, -.6, .8) * q * .23).rgb; float lace = f1.r * .6 + f2.r * .6 * k3 + f1.g * .3 * (1. - k3);
  float cap = smoothstep(.30 - uFoamAmt * .1 - storm * .14, .62, crest + (f1.g - .5) * .3 + (gust - .5) * .16) ; float streak = texture2D(uFoamT, vec2(q.x * .032, q.y * .0045 - uTime * .003)).g; 
  float fo = cap * (.35 + lace) + smoothstep(.62, .95, streak) * storm * .4 * (.3 + lace);
  float wash = sin(id * .55 + uTime * .8 + f1.g * 5.) * .5 + .5; fo += (1. - smoothstep(0., 3.5, abs(id) - 1.2)) * (.5 + lace) + exp(-max(id, 0.) / 7.) * smoothstep(.62, .95, wash) * (.25 + lace);
  vec2 lg = abs(vP - uRig.xy) - uRig.z; float ld = length(lg); fo += (1. - smoothstep(2.4, 6.5, ld + f1.g * 3.)) * (.3 + lace);
  float vs = clamp(uVortex.z * .1, 0., 1.); if (vs > .01) { float r = sqrt(r2v); vec2 rq = vec2(atan(vr.y, vr.x) * .95493 + log(r + 2.) * 2.6 + uVortex.w * .25, log(r + 2.) * 1.6 + uVortex.w * .06); float arm = texture2D(uFoamT, rq * vec2(2., 1.5)).r, arm2 = texture2D(uFoamT, rq * vec2(1., .5) + .3).g; fo += vs * (1. - smoothstep(22., 100., r)) * (smoothstep(.35, 1., arm) * .42 + smoothstep(.6, .95, arm2) * .4 + smoothstep(.45, .8, f2.r) * .25 * k3); c *= mix(1., .45, vs * (1. - smoothstep(3., 26., r))); }
  float sunL = max(dot(N, uSunDir), 0.); vec3 fc = (uMid * .34 + uSunC * (.2 + sunL * .95) * mix(.25, 1., sunVis)); fc = mix(fc, vec3(.36, .4, .43), (1. - sunVis) * .6);
  c = mix(c, fc, clamp(fo, 0., .92));
  gl_FragColor = vec4(c, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  float fw; vec3 vd = -V; skyWallOnly(vd, fw); float ff = smoothstep(fogNear, fogFar * .92, L) * .84; gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeCol(vd, fw), max(ff, fw * smoothstep(150., 1300., L) * .8));
}`.replace('void main(){\n  float L', 'void skyWallOnly(vec3 d, out float w){ w = stormWall(vec3(d.x, 0., d.z), .5); }\nvoid main(){\n  float L') })); sea.frustumCulled = false; sea.renderOrder = -20; sea.name = 'ocean'; root.add(sea);

  // ---------------- rain: curtains hanging under the squall + near streaks when you are inside it
  const rainU = { uTime: S.uTime, uA: { value: 0 }, uTex: { value: foam } };
  const curtain = new THREE.Mesh(new THREE.CylinderGeometry(190, 215, 260, 64, 1, true), new THREE.ShaderMaterial({ uniforms: rainU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vU; varying float vF; void main(){ vU = uv; vec4 m = modelViewMatrix * vec4(position, 1.); vec3 wn = normalize(vec3(position.x, 0., position.z)), wv = cameraPosition - (modelMatrix * vec4(position, 1.)).xyz; float fc = abs(dot(wn, normalize(vec3(wv.x, 0., wv.z)))); vF = smoothstep(40., 170., -m.z) * smoothstep(.04, .75, fc); gl_Position = projectionMatrix * m; }',
    fragmentShader: 'uniform sampler2D uTex; uniform float uTime, uA; varying vec2 vU; varying float vF; void main(){ float a = texture2D(uTex, vec2(vU.x * 9. + vU.y * .3, vU.y * .22 + uTime * .11)).g, b = texture2D(uTex, vec2(vU.x * 31. + vU.y * .8, vU.y * .5 + uTime * .3)).b, big = texture2D(uTex, vec2(vU.x * 2., .3)).g; float d = smoothstep(.25, .9, big + .2) * (a * .55 + b * .35); gl_FragColor = vec4(vec3(.44, .5, .54), d * uA * vF * smoothstep(0., .04, vU.y) * (1. - smoothstep(.35, 1., vU.y))); }' }));
  curtain.position.set(o.vortex.x, 118, o.vortex.z); curtain.renderOrder = 4; curtain.frustumCulled = false; curtain.name = 'rain-curtain'; root.add(curtain);
  const nR = o.low ? 260 : 520, rg = new THREE.InstancedBufferGeometry(), rs = new Float32Array(nR * 4), RR = mulberry(3); for (let i = 0; i < rs.length; i++) rs[i] = RR();
  rg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); rg.setIndex([0, 1, 2, 0, 2, 3]); rg.setAttribute('aS', new THREE.InstancedBufferAttribute(rs, 4)); rg.instanceCount = nR;
  const drops = new THREE.Mesh(rg, new THREE.ShaderMaterial({ uniforms: { uTime: S.uTime, uA: rainU.uA2 = { value: 0 }, uC: { value: new THREE.Vector3() } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 aS; uniform float uTime; uniform vec3 uC; varying float vA; void main(){ vec3 b = vec3(26., 18., 26.); vec3 p = aS.xyz * b; p.y -= uTime * (15. + aS.w * 5.); p.x += uTime * 3.; p = mod(p - uC, b) - b * .5 + uC; vec3 ax = normalize(vec3(-.17, 1., 0.)); p += ax * position.y * (.55 + aS.w * .5);
  vec4 wp = modelMatrix * vec4(p, 1.); vec3 tc = cameraPosition - wp.xyz; float l = length(tc); vec3 sd = normalize(cross(ax, tc)); wp.xyz += sd * position.x * max(.0035, l * .0009); vA = smoothstep(.8, 2.5, l) * (1. - smoothstep(8., 13., l)); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: 'uniform float uA; varying float vA; void main(){ gl_FragColor = vec4(.72, .79, .84, vA * uA * .34); }' })); drops.frustumCulled = false; drops.renderOrder = 8; drops.visible = false; drops.name = 'rain'; root.add(drops);
  const dropU = drops.material.uniforms;

  // ---------------- wake: foam patches that ride the same waves
  const nW = 30, wg = new THREE.InstancedBufferGeometry(), wa = new THREE.InstancedBufferAttribute(new Float32Array(nW * 4).fill(-99), 4); wg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1, 0, 0, 0], 3)); wg.setIndex([0, 4, 1, 1, 4, 2, 2, 4, 3, 3, 4, 0]); wg.setAttribute('aW', wa); wg.instanceCount = nW;
  const wake = new THREE.Mesh(wg, new THREE.ShaderMaterial({ uniforms: { uTime: S.uTime, uAmp: S.uAmp, uVortex: S.uVortex, uFoamT: { value: foam }, uSoft: { value: softTexture(64, 0.3) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
    vertexShader: `attribute vec4 aW; uniform float uTime; varying vec2 vU, vQ; varying float vA; ${FIELD_GLSL}
void main(){ float u = (uTime - aW.z) / 5.5; if (u < 0. || u > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; } vec2 p = aW.xy + position.xz * (.7 + 2.6 * sqrt(u)) * aW.w; vec3 d, s; gerstner(p, uTime, ampAt(p), .4, d, s); vU = position.xz * .5 + .5; vQ = p * .35; vA = (1. - u) * smoothstep(0., .04, u);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p.x + d.x, d.y + .1, p.y + d.z, 1.); }`,
    fragmentShader: 'uniform sampler2D uFoamT, uSoft; varying vec2 vU, vQ; varying float vA; void main(){ float a = texture2D(uSoft, vU).a * (.2 + texture2D(uFoamT, vQ).r * 1.1) * vA; gl_FragColor = vec4(.93, .96, .97, clamp(a, 0., .85)); }' })); wake.frustumCulled = false; wake.renderOrder = 2; wake.visible = false; wake.name = 'wake'; root.add(wake);
  let wi = 0, wakeUntil = 0;

  // ---------------- same surface in JavaScript
  let time = 0; const amp = S.uAmp.value, vx = S.uVortex.value;
  const ampAt = (x, z) => { const r = Math.hypot(x - vx.x, z - vx.y); return (amp.x + amp.y * (1 - sstep(amp.z, amp.w, r))) * (vx.z > 0.01 ? 1 - 0.7 * (1 - sstep(18, 85, r)) : 1); };
  function heightAt(x, z, t = time) { // walk back from the shown point to its rest point (3 steps), then read the height
    const a = ampAt(x, z); let px = x, pz = z, h = 0;
    for (let i = 0; i < 4; i++) { let dx = 0, dz = 0; h = 0; for (let k = 0; k < 6; k++) { const w = WAVES[k], ph = (w.dx * px + w.dz * pz) * w.k - t * w.w, A = w.a * a, c = A * Math.cos(ph) * PINCH; dx += w.dx * c; dz += w.dz * c; h += A * Math.sin(ph); } if (i < 3) { px = x - dx; pz = z - dz; } }
    const rx = x - vx.x, rz = z - vx.y; return h - vx.z / (1 + (rx * rx + rz * rz) / (WHIRL_R * WHIRL_R));
  }
  const api = { sky, mesh: sea, foam, uniforms: S, heightAt, ampAt, tris: idx.length / 3, storm: 0, flash: 0,
    /** where storm = 0..1 strength of the squall; cam = local camera position; fog = scene.fog or null */
    update(dt, t, cam, fog) {
      time = t; S.uTime.value = t; sea.position.set(cam.x, 0, cam.z); seaU.uCam.value.set(cam.x, cam.z);
      const dx = vx.x - cam.x, dz = vx.y - cam.z, dist = Math.hypot(dx, dz) || 1, near = 1 - sstep(110, 520, dist), st = S.uStorm.value;
      st.x = dx / dist; st.y = dz / dist; const want = api.storm * (0.12 + 0.88 * near); st.z += (want - st.z) * Math.min(1, dt * 0.8); st.w = api.flash; amp.y = api.storm * 1.35; seaU.uFoamAmt.value = 0.3 + 0.5 * near * api.storm; vx.w += dt * 1.6;
      rainU.uA.value = api.storm * 0.75 * sstep(60, 260, dist); curtain.visible = rainU.uA.value > 0.01; dropU.uA.value = api.storm * (1 - sstep(170, 300, dist)); drops.visible = dropU.uA.value > 0.02; dropU.uC.value.copy(cam);
      wake.visible = t < wakeUntil; api.closeness = st.z;
      if (fog) { tmp.copy(col.day).lerp(col.storm, sstep(0.3, 1, st.z)); fog.color.copy(tmp); }
    },
    setDayFog(c) { col.day.copy(c); },
    wakeAt(x, z, size) { const i = wi * 4; wi = (wi + 1) % nW; const a = wa.array; a[i] = x; a[i + 1] = z; a[i + 2] = time; a[i + 3] = size; wa.needsUpdate = true; wakeUntil = time + 5.5; },
    dispose() { if (cloudRT) cloudRT.dispose(); if (nrm.userData.rt) nrm.userData.rt.dispose(); nrm.dispose(); foam.dispose(); } };
  return api;
}
// coast outline, shared by the shader (shore foam) and the island mesh
const islandGLSL = 'float islandR(vec2 p){ float a = atan(p.y, p.x); return 1. + .16 * sin(3. * a + 1.) + .09 * sin(5. * a + 2.3) + .05 * sin(9. * a + .7); }';
export const islandR = a => 1 + 0.16 * Math.sin(3 * a + 1) + 0.09 * Math.sin(5 * a + 2.3) + 0.05 * Math.sin(9 * a + 0.7);
