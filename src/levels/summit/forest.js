// High Peaks: the Old Forest. Grown conifers and birches (tapered, flared trunks with real bark relief, boughs of needle
// cards), dithered LOD cross-fades, impostors baked from the real trees, undergrowth, a clear stream, light shafts.
import * as THREE from 'three';
import { clamp, lerp, ss, rng, gn, fbm, HALF, FOREST, LAKE, CAMP, HUT, LOG, streamX } from './noise.js';
import { HEAD, TAIL } from './light.js';
import { PL } from './layers.js';
import { TX, TZ, TS, FALL_Z } from './terrain.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
// ---------------------------------------------------------------- mesh builder: position, normal, uv, aM = (layer, ao, sway, moss)
export class PB {
  constructor() { this.p = []; this.n = []; this.u = []; this.m = []; this.ix = []; }
  v(p, n, u, v, l, ao, sw, ms = 0) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.m.push(l, ao, sw, ms); return this.p.length / 3 - 1; }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aM', new THREE.Float32BufferAttribute(this.m, 4)); g.setIndex(this.ix); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
  // tube through pts with radii; opts: seg, layer, uRep, vk (metres per texture), ao(f), moss(f), flare
  tube(pts, rad, o) {
    const seg = o.seg ?? 8, base = this.p.length / 3, d = V(0, 0, 0), a = V(0, 0, 0), b = V(0, 0, 0), q = V(0, 0, 0), n = V(0, 0, 0), ref = V(0, 0, 0); let len = 0;
    for (let i = 0; i < pts.length; i++) { d.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize(); ref.set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0); a.crossVectors(ref, d).normalize(); b.crossVectors(d, a); if (i) len += pts[i].distanceTo(pts[i - 1]);
      for (let k = 0; k <= seg; k++) { const t = k / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), fl = o.flare ? o.flare(t, pts[i].y) : 1; n.copy(a).multiplyScalar(c).addScaledVector(b, s); q.copy(pts[i]).addScaledVector(n, rad[i] * fl); const f = i / (pts.length - 1); this.v(q, n, k / seg * (o.uRep ?? 1), len / (o.vk ?? 1.3), o.layer ?? 0, o.ao ? o.ao(f, t) : 1, o.sway ? o.sway * f : 0, o.moss ? o.moss(f, n) : 0); } }
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < seg; k++) { const w = base + i * (seg + 1) + k, x = w + seg + 1; this.ix.push(w, w + 1, x, w + 1, x + 1, x); }
    return this;
  }
  disc(c, n, r, layer, ao = 1) { const a = V(0, 0, 0).crossVectors(Math.abs(n.y) > 0.9 ? V(1, 0, 0) : UP, n).normalize(), b = V(0, 0, 0).crossVectors(n, a), o = this.v(c, n, 0.5, 0.5, layer, ao, 0); for (let k = 0; k <= 12; k++) { const t = k / 12 * Math.PI * 2, q = c.clone().addScaledVector(a, Math.cos(t) * r).addScaledVector(b, Math.sin(t) * r); this.v(q, n, 0.5 + Math.cos(t) * 0.49, 0.5 + Math.sin(t) * 0.49, layer, ao * 0.9, 0); if (k) this.ix.push(o, o + k, o + k + 1); } return this; }
  // bent card: root p, direction d, width axis s, length l, width w; bends toward -y by `sag`
  card(p, d, s, l, w, layer, nrm, ao0, ao1, sw, sag = 0, segs = 2) { const b = this.p.length / 3, q = V(0, 0, 0); for (let i = 0; i <= segs; i++) { const f = i / segs, c = p.clone().addScaledVector(d, l * f); c.y -= sag * l * f * f; for (const e of [-0.5, 0.5]) { q.copy(c).addScaledVector(s, w * e); this.v(q, nrm, 0.5 + e, f, layer, lerp(ao0, ao1, f), sw * (0.3 + 0.7 * f)); } } for (let i = 0; i < segs; i++) { const k = b + i * 2; this.ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
}

// ---------------------------------------------------------------- trees
const KINDS = [
  { H: 33, R: 0.62, y0: 8.5, L: 4.9, nb: 118, bark: PL.bark, lf: PL.bough, prof: (t) => Math.pow(Math.sin(Math.PI * clamp(0.18 + t * 0.8)), 0.8) * (1 - t * 0.35), rise: (t) => lerp(-0.34, 0.5, t), stubs: 16 },   // old giant
  { H: 24, R: 0.38, y0: 2.6, L: 4.1, nb: 128, bark: PL.bark, lf: PL.bough, prof: (t) => Math.pow(1 - t, 0.78) * (0.72 + 0.28 * Math.min(1, t * 6)), rise: (t) => lerp(-0.42, 0.45, t), stubs: 7 },            // spruce
  { H: 8.5, R: 0.11, y0: 0.35, L: 2.0, nb: 64, bark: PL.bark, lf: PL.bough, prof: (t) => Math.pow(1 - t, 0.85), rise: (t) => lerp(-0.05, 0.75, t), stubs: 0 },                                             // young fir
  { H: 17, R: 0.19, y0: 5.2, L: 3.6, nb: 62, bark: PL.birch, lf: PL.leaves, prof: (t) => Math.pow(Math.sin(Math.PI * clamp(0.22 + t * 0.72)), 0.7), rise: () => 0.62, stubs: 2, birch: true },              // birch
];
function growTree(K, seed, lod) {
  const r = rng(seed), b = new PB(), H = K.H, R = K.R, bend = (y) => V(0.5 * gn(y / 15, seed) * (y / H) * (K.birch ? 2.6 : 0.9), y, 0.5 * gn(y / 15, seed + 9) * (y / H) * (K.birch ? 2.6 : 0.9));
  const lob = 3 + (seed % 3), ph = r() * 6, rad = (y) => R * (Math.pow(1 - y / H, 0.8) * 0.93 + 0.025), ys = lod ? [-0.4, 0.7, H * 0.3, H * 0.65, H] : [-0.5, -0.05, 0.18, 0.5, 1, 2, H * 0.12, H * 0.2, H * 0.3, H * 0.42, H * 0.55, H * 0.7, H * 0.85, H];
  b.tube(ys.map(bend), ys.map(rad), { seg: lod ? 6 : R > 0.3 ? 14 : 9, layer: K.bark, uRep: Math.max(1, Math.round(6.283 * R / 1.15)), vk: K.birch ? 1.1 : 1.25, flare: (t, y) => { const f = Math.exp(-Math.max(0, y) / (R * 1.25)); return 1 + f * (0.42 + 0.42 * Math.cos(t * lob + ph) + 0.16 * Math.cos(t * 7 + ph * 2)); }, ao: (f) => 0.62 + 0.38 * ss(0, 0.05, f), moss: (f, n) => K.birch ? 0.25 * Math.exp(-f * 30) : Math.exp(-f * 11) * (0.55 + 0.45 * n.z) });
  if (!lod) for (let i = 0; i < K.stubs; i++) { const y = lerp(1.7, K.y0 + 2, r()), a = r() * 6.283, d = V(Math.cos(a), -0.05 + r() * 0.2, Math.sin(a)), p = bend(y).addScaledVector(d, rad(y) * 0.8), l = 0.4 + r() * 1.7; b.tube([p, p.clone().addScaledVector(d, l * 0.6), p.clone().addScaledVector(d, l).add(V(0, -0.1 * l, 0))], [0.035, 0.022, 0.006], { seg: 3, layer: PL.bark, ao: () => 0.6 }); if (r() < 0.55) { const s = V(-d.z, 0, d.x); b.card(p.clone().addScaledVector(d, l * 0.3), d, s, l * 1.1, l * 0.7, PL.dead, V(d.x * 0.5, 0.8, d.z * 0.5).normalize(), 0.5, 0.7, 0.1, 0.12, 1); } }
  const nb = lod ? Math.round(K.nb * 0.44) : K.nb;
  for (let i = 0; i < nb; i++) {
    const t = Math.pow((i + 0.4 * r()) / nb, 0.92), y = lerp(K.y0, H * 0.965, t), a = i * 2.39996 + r() * 0.5, L = Math.max(0.5, K.L * K.prof(t) * (0.55 + r() * 0.62)), e = K.rise(t) + (r() - 0.5) * 0.22, d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), s = V(-Math.sin(a), 0, Math.cos(a)), p = bend(y).addScaledVector(d, rad(y) * 0.6);
    const nr = V(d.x * 0.75, 0.55 + 0.35 * t, d.z * 0.75).normalize(), ao0 = 0.36 + 0.3 * t, ao1 = 0.78 + 0.22 * t, sag = K.birch ? 0.34 : 0.16 + 0.3 * r() * (1.1 - t), up = V(0, 0, 0).crossVectors(s, d).normalize(); if (up.y < 0) up.negate(); const lf = K.lf;
    if (!lod) {
      const w = Math.max(0.012, R * 0.13 * (1 - t * 0.7)); b.tube([p, p.clone().addScaledVector(d, L * 0.35).add(V(0, -sag * L * 0.12, 0)), p.clone().addScaledVector(d, L * 0.75).add(V(0, -sag * L * 0.56, 0))], [w, w * 0.65, w * 0.2], { seg: 3, layer: K.bark, ao: () => 0.55 });
      const tilt = s.clone().applyAxisAngle(d, (r() - 0.5) * 1.3); b.card(p.clone().addScaledVector(d, L * 0.12), d, tilt, L * 0.92, L * 0.74, lf, nr, ao0, ao1, 0.5, sag);
      for (const [f, q, k] of [[0.26, 0.85, 0.62], [0.32, -0.9, 0.62], [0.55, 0.7, 0.46], [0.58, -0.72, 0.46]]) { const d2 = d.clone().applyAxisAngle(UP, q + (r() - 0.5) * 0.3); d2.y += (r() - 0.5) * 0.3 - (K.birch ? 0.25 : 0.12); d2.normalize(); const s2 = V(0, 0, 0).crossVectors(UP, d2).normalize().applyAxisAngle(d2, (r() - 0.5) * 1.1), p2 = p.clone().addScaledVector(d, L * f); p2.y -= sag * L * f * f; b.card(p2, d2, s2, L * k, L * k * 0.82, lf, nr, lerp(ao0, ao1, f) * 0.85, ao1, 0.7, sag * 1.3, 1); }
      if (r() < 0.8) { const p2 = p.clone().addScaledVector(d, L * 0.2); p2.y -= sag * L * 0.05; b.card(p2, d, up, L * 0.8, L * 0.5, lf, nr, ao0 * 0.8, ao1 * 0.85, 0.5, sag, 1); }
    } else { const L2 = L * 1.12; b.card(p, d, s.clone().applyAxisAngle(d, (r() - 0.5) * 1.2), L2, L2 * 0.9, lf, nr, ao0, ao1, 0.5, sag, 1); b.card(p.clone().addScaledVector(d, L * 0.05), d, up, L2 * 0.98, L2 * 0.66, lf, nr, ao0 * 0.85, ao1 * 0.92, 0.5, sag, 1); }
  }
  for (let k = 0; k < 3; k++) { const a = k * 1.05 + r(), s = V(Math.cos(a), 0, Math.sin(a)); b.card(bend(H * 0.93), UP, s, H * 0.09, H * 0.05, K.lf, V(0, 1, 0), 0.9, 1, 0.3, 0, 1); }
  return b.geo();
}

// ---------------------------------------------------------------- plant material (instanced or static)
const PV = `
attribute vec4 aM;
#ifdef INST
attribute vec4 iA, iB;
#endif
uniform float uTime, uWind; uniform vec3 uOff; uniform sampler2D uForA, uWorA; uniform vec4 uForR, uFade; uniform float uUnder;
varying vec2 vUv; varying vec4 vM; varying vec3 vN, vP; varying vec4 vL; varying float vK;
void main(){
  vec3 p = position, n = normal; vec4 A = vec4(0.0, 0.0, 0.0, 1.0), B = vec4(0.0);
#ifdef INST
  A = iA; B = iB; float c = cos(B.x), s = sin(B.x); mat3 r = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); p = r * (p * A.w); n = r * n; p.xz += B.zw * p.y;
#endif
  vec3 w = A.xyz + p; float sw = aM.z * uWind; vec3 g = w + uOff;
  float ph = A.x * 0.31 + A.z * 0.27; w.xz += vec2(sin(uTime * 0.9 + ph + p.y * 0.13), cos(uTime * 0.75 + ph * 1.3 + p.y * 0.11)) * 0.0028 * p.y * (1.0 - uUnder) * uWind;
  w += vec3(sin(uTime * 1.9 + g.x * 1.7 + g.y), sin(uTime * 2.3 + g.z * 1.9 + g.x) * 0.7, cos(uTime * 1.7 + g.z * 1.5)) * 0.045 * sw * (0.4 + 0.6 * uUnder);
  vec2 b = mix(A.xz, w.xz, step(length(B), 0.0)), fu = (b - uForR.xy) / uForR.z; vec4 L; float inF = step(0.0, fu.x) * step(fu.x, 1.0) * step(0.0, fu.y) * step(fu.y, 1.0);
  vec4 wo = textureLod(uWorA, (b + 864.0) / 1728.0, 1.0);
  if (uUnder > 0.5) L = mix(wo, textureLod(uForA, (w.xz - uForR.xy) / uForR.z, 1.5), inF); else L = mix(wo, mix(textureLod(uForA, fu, 4.5), wo, smoothstep(5.0, 24.0, p.y)), inF);
  vL = L; vL.x = inF; vUv = uv; vM = aM; vN = n; vP = w + uOff; vK = B.y;
  float d = distance(cameraPosition.xz, A.xz + uOff.xz); d = max(d, abs(cameraPosition.y - A.y - uOff.y) - 30.0); vL.y = smoothstep(uFade.x, uFade.y, d) * (1.0 - smoothstep(uFade.z, uFade.w, d));
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}`;
const PF = `
precision highp sampler2DArray; uniform sampler2DArray uPA, uPN; uniform float uInv, uBake, uUnder; uniform vec3 uTint;
#include <common>
${HEAD}
varying vec2 vUv; varying vec4 vM; varying vec3 vN, vP; varying vec4 vL; varying float vK;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){
  float ly = floor(vM.x + 0.5); vec4 t = texture(uPA, vec3(vUv, ly)); float a = 1.0;
  if (ly > 2.5) { vec2 dx = dFdx(vUv) * 512.0, dy = dFdy(vUv) * 512.0; float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)) + 1e-6)); a = t.a; a = clamp((a - 0.42 - 0.035 * min(lod, 5.0)) / max(fwidth(a), 1e-3) + 0.5, 0.0, 1.0); if (a < 0.35) discard; }
  if (uBake < 0.5) { float q = ign(gl_FragCoord.xy); if (uInv > 0.5 ? q < 1.0 - vL.y : q >= vL.y) discard; }
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP), col = t.rgb; float leaf = step(2.5, ly);
  if (ly < 2.5) { vec3 m = texture(uPN, vec3(vUv, ly)).xyz; vec2 k = m.xy * 2.0 - 1.0; vec3 T = normalize(cross(vec3(0.0, 1.0, 0.001), N)), Bt = cross(N, T); if (!gl_FrontFacing) N = -N;
    N = normalize(N + T * k.x * 1.3 + Bt * k.y * 1.3); col *= 0.55 + 0.9 * m.z;
    float ms = smoothstep(0.35, 0.62, vM.w * (0.75 + 0.5 * m.z) + (m.z - 0.5) * 0.3); col = mix(col, vec3(0.075, 0.115, 0.028) * (0.5 + 1.3 * m.z), ms * 0.9); }
  else { col *= vec3(1.0 + vK * 0.35, 1.0 + vK * 0.12, 1.0 - vK * 0.25); }
  col *= uTint;
  if (uBake > 0.5) { gl_FragColor = vec4(sqrt(max(col * (0.35 + 0.65 * vM.y), 0.0)), 1.0); return; }
  float nl = dot(N, uSun), sun = vL.z, ao = vL.w * vM.y;
  float df = mix(max(nl, 0.0), clamp((nl + 0.45) / 1.45, 0.0, 1.0), leaf), thru = leaf * pow(max(dot(-V, uSun), 0.0), 3.0) * (0.35 + 0.65 * vM.y);
  sun *= mix(1.0, smoothstep(0.25, 0.8, vM.y) * 0.75 + 0.25, leaf);
  vec3 lit = uSunC * df * sun + amb(N) * ao * mix(1.0, 1.15, leaf) + uSunC * vec3(0.17, 0.185, 0.095) * vL.x * ao;
  col = col * lit + leaf * t.rgb * vec3(1.25, 1.15, 0.45) * uSunC * thru * sun * 0.6;
  gl_FragColor = vec4(aerial(col, vP), a);
${TAIL}}`;
export function plantMat(U, art, o = {}) {
  const m = new THREE.ShaderMaterial({ vertexShader: PV, fragmentShader: PF, side: THREE.DoubleSide, defines: o.inst === false ? {} : { INST: 1 }, uniforms: { ...U, uPA: art.u.plantA, uPN: art.u.plantN, uFade: { value: new THREE.Vector4(...(o.fade || [-2, -1, 1e5, 2e5])) }, uInv: { value: o.inv ? 1 : 0 }, uUnder: { value: o.under ? 1 : 0 }, uBake: { value: o.bake ? 1 : 0 }, uTint: { value: new THREE.Color(1, 1, 1) } } });
  if (!o.bake) solid(m); m.forceSinglePass = true; return m;
}
// soft leaf edges must not make the canvas itself see-through: colour is written as is, alpha stays full
function solid(m) { m.alphaToCoverage = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.ZeroFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; }
export function instGeo(g, max) { const q = new THREE.InstancedBufferGeometry(); q.index = g.index; for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); for (const k of ['iA', 'iB']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); q.setAttribute(k, a); } q.instanceCount = 0; return q; }

export function makeForest(U, art, land, keep) {
  const root = new THREE.Group(); root.name = 'summit-forest'; const trash = [], r = rng(7071);
  const off = U.uOff.value, H = land.height;
  // ---- where trees stand
  const T = []; const GRID = new Map(), key = (x, z) => ((x + 900) / 6 | 0) * 1000 + ((z + 900) / 6 | 0), free = (x, z, d) => { const n = Math.ceil(d / 6); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const c = GRID.get(key(x + i * 6, z + j * 6)); if (c) for (const t of c) if ((t.x - x) ** 2 + (t.z - z) ** 2 < d * d) return false; } return true; };
  const clear = [[LAKE.x, LAKE.z, LAKE.r + 40], [CAMP.x, CAMP.z, 52], [HUT.x, HUT.z, 17], [LOG.x, LOG.z, 21], ...keep], blocked = (x, z) => { for (const c of clear) if ((x - c[0]) ** 2 + (z - c[1]) ** 2 < c[2] * c[2]) return true; const t = clamp(((x + 250) * 140 + (z + 560) * 260) / (140 * 140 + 260 * 260)); return Math.hypot(x + 250 - 140 * t, z + 560 - 260 * t) < 92; };
  const add = (x, z, k, s) => { const t = { x, y: H(x, z) - 0.12, z, s, yaw: r() * 6.283, tint: (r() - 0.5) * 1.1, k, lx: (r() - 0.5) * 0.05, lz: (r() - 0.5) * 0.05 }; T.push(t); const q = key(x, z); if (!GRID.has(q)) GRID.set(q, []); GRID.get(q).push(t); };
  const trail = (z) => streamX(z) + 11 + 5 * Math.sin(z / 19);                                // the walking line beside the stream
  for (let n = 0, g = 0; n < 26000 && g < 720; n++) { const a = r() * 6.283, d = Math.sqrt(r()) * (FOREST.r + 14), x = FOREST.x + Math.cos(a) * d, z = FOREST.z + Math.sin(a) * d; if (Math.abs(x - streamX(z)) < land.streamW(z) + 1.6 || Math.abs(x - trail(z)) < 2.3 || blocked(x, z)) continue; const q = r(), k = q < 0.36 ? 0 : q < 0.68 ? 1 : q < 0.88 ? 2 : 3, s = (k === 2 ? 0.35 + r() * 0.85 : 0.78 + r() * 0.42); if (!free(x, z, k === 0 ? 5.4 : k === 2 ? 2.6 : 4.2)) continue; add(x, z, k, s); g++; }
  for (let n = 0, g = 0; n < 60000 && g < 3300; n++) { const nr = r() < 0.55, x = nr ? FOREST.x + (r() - 0.5) * 760 : (r() * 2 - 1) * 840, z = nr ? FOREST.z + (r() - 0.5) * 800 : (r() * 2 - 1) * 840; const df = Math.hypot(x - FOREST.x, z - FOREST.z); if (df < FOREST.r + 14 || blocked(x, z)) continue; const y = H(x, z), sl = land.slope(x, z, 4); if (sl > 1.0 || y > 178 + 26 * gn(x / 60, z / 60)) continue; const dens = 0.35 + 1.1 * gn(x / 95, z / 95) + 0.45 * gn(x / 34, z / 34) + (df < 200 ? 0.5 : 0) - ss(120, 190, y) * 0.35; if (r() > dens || Math.abs(x - streamX(z)) < 5 && z < 420 && z > -180) continue; if (!free(x, z, 4.4)) continue; const hi = ss(105, 180, y), q = r(); add(x, z, q < 0.12 ? 0 : q < 0.6 ? 1 : q < 0.95 ? 2 : 3, q >= 0.6 && q < 0.95 ? 0.7 + r() * 0.9 : (0.62 + r() * 0.4) * (1 - 0.4 * hi)); g++; }
  // ---- geometry + materials
  const g0 = KINDS.map((K, i) => growTree(K, 31 + i * 7, 0)), g1 = KINDS.map((K, i) => growTree(K, 31 + i * 7, 1));
  const m0 = plantMat(U, art, { fade: [-2, -1, 23, 27] }), m1 = plantMat(U, art, { fade: [23, 27, 68, 76], inv: true });
  // birch lists keep one shared material; variants differ only by geometry
  const mk = (g, m, max) => { const q = instGeo(g, max), o = new THREE.Mesh(q, m); o.frustumCulled = false; root.add(o); trash.push(q); return { o, g: q, a: q.attributes.iA, b: q.attributes.iB, n: 0, max }; };
  const L0 = g0.map(g => mk(g, m0, 48)), L1 = g1.map(g => mk(g, m1, 260));
  // cells for the lister
  const CW = 48, CNX = 37, cells = Array.from({ length: CNX * CNX }, () => []), cellOf = (x, z) => clamp(((z + 888) / CW) | 0, 0, CNX - 1) * CNX + clamp(((x + 888) / CW) | 0, 0, CNX - 1);
  T.forEach((t, i) => cells[cellOf(t.x, t.z)].push(i)); const TD = new Float32Array(T.length * 8), TK = new Uint8Array(T.length); T.forEach((t, i) => { TD.set([t.x, t.y, t.z, t.s, t.yaw, t.tint, t.lx, t.lz], i * 8); TK[i] = t.k; });

  const AN = 4, TWm = KINDS.map(K => (K.L + 0.6) * 2 * 1.08);
  // ---- impostors: every tree once, hidden by distance in the shader
  let imp = null;
  {
    const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const A = new Float32Array(T.length * 4), B = new Float32Array(T.length * 4); const ord = T.map((_, i) => i); for (let i = ord.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0, t = ord[i]; ord[i] = ord[j]; ord[j] = t; } ord.forEach((i, j) => { const t = T[i]; A.set([t.x, t.y, t.z, t.s], j * 4); B.set([t.yaw, t.tint, t.k, 0], j * 4); });
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = T.length;
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, uAt: art.u.atlas, uDim: { value: KINDS.map((K, k) => new THREE.Vector2(TWm[k], K.H * 1.03 + 0.3)) } },
      vertexShader: `attribute vec4 iA, iB; uniform vec2 uDim[4]; uniform vec3 uOff; uniform sampler2D uWorA; varying vec2 vUv, vC; varying vec3 vP, vR, vF; varying vec4 vL; varying float vT, vD;
void main(){ int k = int(iB.z + 0.5); vec2 dm = uDim[k] * iA.w; vec3 b = iA.xyz + uOff, v = cameraPosition - b; float d = length(v.xz); vD = smoothstep(66.0, 74.0, max(d, abs(v.y) - 30.0)); v /= max(length(v), 1e-3); vec3 rt = normalize(vec3(v.z, 0.0, -v.x)), up = normalize(vec3(0.0, 1.0, 0.0) - v * v.y * 0.75);
  vec3 p = b + rt * position.x * dm.x + up * (position.y + 0.5) * dm.y - vec3(0.0, 0.3 * iA.w, 0.0); if (vD < 0.004) p = b;
  float a = atan(v.x, v.z) - iB.x, s = floor(a / 1.5708 + 0.5); s = mod(s, 4.0); vUv = vec2((uv.x * 0.98 + 0.01 + s) * 0.25, (uv.y * 0.99 + 0.005 + float(k)) * 0.25); vC = uv; vP = p; vR = rt; vF = v; vT = iB.y; vL = textureLod(uWorA, (iA.xz + 864.0) / 1728.0, 2.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `#include <common>
${HEAD} uniform sampler2D uAt; varying vec2 vUv, vC; varying vec3 vP, vR, vF; varying vec4 vL; varying float vT, vD;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){ vec4 t = texture2D(uAt, vUv); vec2 dx = dFdx(vUv) * vec2(1024.0, 2048.0), dy = dFdy(vUv) * vec2(1024.0, 2048.0); float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy)) + 1e-6)); float a = t.a * (1.0 + lod * 0.1); a = clamp((a - 0.42) / max(fwidth(a), 1e-3) + 0.5, 0.0, 1.0); if (a < 0.35 || ign(gl_FragCoord.xy) >= vD) discard;
  vec3 N = normalize(vR * (vC.x * 2.0 - 1.0) * 1.1 + vF * 0.55 + vec3(0.0, 0.25 + 0.4 * vC.y, 0.0)); vec3 c = t.rgb * t.rgb * vec3(1.0 + vT * 0.35, 1.0 + vT * 0.12, 1.0 - vT * 0.25); float nl = clamp((dot(N, uSun) + 0.35) / 1.35, 0.0, 1.0);
  float thru = pow(max(dot(-vF, uSun), 0.0), 3.0); c = c * (uSunC * nl * vL.z * 1.05 + amb(N) * vL.w * (0.55 + 0.45 * vC.y)) + c * vec3(1.2, 1.1, 0.5) * uSunC * thru * vL.z * 0.6; gl_FragColor = vec4(aerial(c, vP), a);
${TAIL}}` }); solid(m);
    imp = new THREE.Mesh(g, m); imp.frustumCulled = false; imp.renderOrder = 2; root.add(imp); trash.push(g, m);
  }

  // ---- undergrowth
  const fern = (() => { const b = new PB(), q = rng(5); for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + q() * 0.4, e = 0.55 + q() * 0.45, l = 0.62 + q() * 0.4, d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), s = V(-Math.sin(a), 0, Math.cos(a)); b.card(V(0, 0, 0), d, s, l, l * 0.42, PL.fern, V(d.x * 0.4, 0.85, d.z * 0.4).normalize(), 0.4, 1.05, 1.1, 0.55, 3); } return b.geo(); })();
  const grass = (() => { const b = new PB(); for (let i = 0; i < 3; i++) { const a = i * 1.047 + 0.3; b.card(V(0, -0.03, 0), V(Math.sin(a) * 0.1, 1, Math.cos(a) * 0.1).normalize(), V(Math.cos(a), 0, -Math.sin(a)), 0.42, 0.46, PL.grass, V(0, 1, 0), 0.4, 1.1, 0.9, 0, 1); } return b.geo(); })();
  const shroom = (() => { const b = new PB(), q = rng(8); for (let i = 0; i < 5; i++) { const x = (q() - 0.5) * 0.3, z = (q() - 0.5) * 0.3, h = 0.05 + q() * 0.08, w = 0.025 + q() * 0.035; b.tube([V(x, -0.02, z), V(x + 0.006, h * 0.6, z), V(x + 0.008, h, z)], [0.011, 0.008, 0.009], { seg: 6, layer: PL.birch, vk: 3 }); const c = [V(x + 0.008, h - 0.012, z), V(x + 0.008, h - 0.006, z), V(x + 0.008, h + w * 0.28, z), V(x + 0.008, h + w * 0.55, z)]; b.tube(c, [w * 0.25, w, w * 0.8, 0.001], { seg: 9, layer: PL.wood, vk: 0.5, ao: (f) => 0.55 + 0.35 * f }); } return b.geo(); })();
  const twig = (() => { const b = new PB(), q = rng(12); for (let i = 0; i < 4; i++) { const a = q() * 6.283, l = 0.3 + q() * 0.7, x = (q() - 0.5) * 0.9, z = (q() - 0.5) * 0.9; b.tube([V(x, 0.02, z), V(x + Math.cos(a) * l * 0.5, 0.045, z + Math.sin(a) * l * 0.5 + 0.03), V(x + Math.cos(a) * l, 0.015, z + Math.sin(a) * l)], [0.014, 0.012, 0.004], { seg: 4, layer: PL.bark, vk: 0.7, ao: () => 0.9 }); }
    for (let i = 0; i < 3; i++) { const x = (q() - 0.5), z = (q() - 0.5); b.tube([V(x, 0.02, z), V(x + 0.03, 0.028, z + 0.01), V(x + 0.07, 0.026, z + 0.02), V(x + 0.1, 0.02, z + 0.03)], [0.012, 0.028, 0.022, 0.003], { seg: 6, layer: PL.bark, vk: 0.12, ao: () => 0.85 }); } return b.geo(); })();
  const bush = (() => { const b = new PB(), q = rng(21); for (let i = 0; i < 9; i++) { const a = i * 2.4 + q(), e = 0.5 + q() * 0.75, l = 0.55 + q() * 0.45, d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), s = V(-Math.sin(a), 0, Math.cos(a)).applyAxisAngle(d, (q() - 0.5) * 1.4); b.card(V(0, -0.05, 0), d, s, l, l * 0.8, PL.leaves, V(d.x * 0.5, 0.8, d.z * 0.5).normalize(), 0.35, 1, 1, 0.25, 1); } return b.geo(); })();
  const uMat = plantMat(U, art, { under: true, fade: [-2, -1, 30, 38] });
  const S = [['fern', fern, 460, 32], ['grass', grass, 900, 30], ['shroom', shroom, 40, 18], ['twig', twig, 160, 24], ['bush', bush, 200, 36]].map(([n, g, max, dist]) => ({ ...mk(g, uMat, max), name: n, dist, cells: null }));
  const UC = 12, UN = 40, ucell = () => Array.from({ length: UN * UN }, () => []), lists = S.map(ucell);
  const put = (k, x, z, s, tint = 0, sink = 0) => { if (x < TX || z < TZ || x >= TX + UC * UN || z >= TZ + UC * UN) return; lists[k][((z - TZ) / UC | 0) * UN + ((x - TX) / UC | 0)].push(x, H(x, z) - sink, z, s, r() * 6.283, tint, 0, 0); };
  for (let n = 0; n < 36000; n++) { const x = TX + r() * TS, z = TZ + r() * TS, d = Math.hypot(x - FOREST.x, z - FOREST.z), ds = Math.abs(x - streamX(z)) - land.streamW(z); if (d > FOREST.r + 16 || ds < 0.7 || Math.hypot(x - LOG.x, z - LOG.z) < 16 || Math.abs(x - trail(z)) < 1.1) continue; const m = fbm(x / 17, z / 17, 3) + (ds < 7 ? 0.35 : 0); if (Math.abs(x - trail(z)) > 1.8 && r() < 0.05 + 0.3 * ss(-0.1, 0.3, gn(x / 21 + 9, z / 21)) && r() < 0.7) put(4, x, z, 0.5 + r() * 0.8, (r() - 0.6) * 0.8, 0.02); if (m > -0.04 && r() < 0.7) put(0, x, z, 0.65 + r() * 0.75, (r() - 0.4) * 0.7, 0.03); else if (r() < 0.05) put(0, x, z, 0.5 + r() * 0.3, r() * 0.6); if (r() < 0.10) put(3, x, z, 0.7 + r() * 0.8); }
  for (let n = 0; n < 34000; n++) { const x = TX + r() * TS, z = TZ + r() * TS, d = Math.hypot(x - FOREST.x, z - FOREST.z), ds = Math.abs(x - streamX(z)) - land.streamW(z); if (ds < 0.45 || Math.hypot(x - LOG.x, z - LOG.z) < 9) continue; const m = fbm(x / 23 + 40, z / 23, 3); if (d > FOREST.r + 6 ? r() < 0.75 : (ds < 3 && r() < 0.6) || (m > 0.16 && r() < 0.7)) put(1, x, z, 0.55 + r() * 0.8, (r() - 0.3) * 1.2, 0.02); }
  T.forEach(t => { if (t.k < 2 && Math.hypot(t.x - FOREST.x, t.z - FOREST.z) < FOREST.r && r() < 0.3) for (let i = 0; i < 1 + r() * 2; i++) { const a = r() * 6.283, q = KINDS[t.k].R * t.s * 1.9 + r() * 0.4; put(2, t.x + Math.cos(a) * q, t.z + Math.sin(a) * q, 0.8 + r() * 0.8); } });
  for (let n = 0; n < 7000; n++) { const a = r() * 6.283, d = 6.5 + Math.sqrt(r()) * 42, x = HUT.x + Math.cos(a) * d, z = HUT.z + Math.sin(a) * d; if (z > 1 && r() < 0.35 + 0.65 * ss(-0.2, 0.3, gn(x / 9, z / 9))) put(1, x, z, 0.45 + r() * 0.75, (r() - 0.3) * 1.2, 0.02); }
  const packed = lists.map(l => l.map(c => new Float32Array(c)));

  // ---- fallen logs, stumps: one static mesh
  const st = new PB(), logs = [];
  for (let i = 0, n = 0; n < 15 && i < 600; i++) { const z = 24 + r() * 240, x = i < 5 ? trail(z) + (i & 1 ? 6 : -4) : FOREST.x + (r() - 0.5) * 210, a = r() * 6.283, l = 5 + r() * 9, R0 = 0.2 + r() * 0.3, x2 = x + Math.cos(a) * l, z2 = z + Math.sin(a) * l; if (Math.hypot(x - FOREST.x, z - FOREST.z) > 112 || !free(x, z, 1.6) || !free(x2, z2, 1.6) || !free((x + x2) / 2, (z + z2) / 2, 1.8) || Math.abs(x - trail(z)) < 2 || Math.abs(x2 - trail(z2)) < 2) continue; if (Math.abs(x - streamX(z)) < 4 && Math.abs(x2 - streamX(z2)) < 4) continue;
    const pts = [], rd = []; for (let k = 0; k <= 7; k++) { const f = k / 7, X = lerp(x, x2, f), Z = lerp(z, z2, f); pts.push(V(X, Math.max(H(X, Z) + R0 * 0.55, lerp(H(x, z), H(x2, z2), f) + R0 * 0.35), Z)); rd.push(R0 * (1 - f * 0.45)); } st.tube(pts, rd, { seg: 11, layer: PL.bark, uRep: Math.max(1, Math.round(R0 * 5.5)), ao: (f, t) => 0.7, moss: (f, q) => q.y > -0.1 ? 0.35 + 0.65 * q.y : 0 });
    const e = V(x - x2, 0, z - z2).normalize(); st.disc(pts[0].clone().addScaledVector(e, 0.01), e, R0, PL.wood); for (let k = 0; k < 4; k++) { const f = 0.3 + r() * 0.6, q = pts[Math.round(f * 7)], d = V(r() - 0.5, 0.5 + r() * 0.4, r() - 0.5).normalize(); st.tube([q, q.clone().addScaledVector(d, 0.5 + r() * 0.8)], [0.045, 0.012], { seg: 4, layer: PL.bark, ao: () => 0.8 }); } logs.push({ x: (x + x2) / 2, z: (z + z2) / 2, r: l / 2 }); n++; }
  const stumps = []; for (let i = 0; i < 13; i++) { const a = i * 2.4, d = 4 + 3.3 * Math.sqrt(i) + (i % 3), x = LOG.x + Math.cos(a) * d, z = LOG.z + Math.sin(a) * d, y = H(x, z), R0 = 0.28 + r() * 0.2, h = 0.42 + r() * 0.25; st.tube([V(x, y - 0.2, z), V(x, y + 0.08, z), V(x, y + 0.24, z), V(x, y + h, z)], [R0 * 1.7, R0 * 1.4, R0 * 1.06, R0], { seg: 11, layer: PL.bark, uRep: 2, flare: (t, yy) => 1 + 0.22 * Math.max(0, 1 - (yy - y) * 3) * Math.cos(t * 4 + i), ao: (f) => 0.6 + 0.4 * f }); st.disc(V(x, y + h + 0.002, z), UP, R0, PL.wood); stumps.push(V(x, y, z)); }
  const sMat = plantMat(U, art, { inst: false, under: true }); const sg = st.geo(), statics = new THREE.Mesh(sg, sMat); root.add(statics); trash.push(sg, sMat);

  // ---- moss boulders and stream stones (rock + moss from the ground arrays, projected on three axes)
  const rockG = (() => { const g = new THREE.IcosahedronGeometry(1, 4); g.deleteAttribute('uv'); const p = g.attributes.position, q = V(0, 0, 0); for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const n = 0.75 + 0.32 * fbm(q.x * 1.1 + 3 + q.y, q.z * 1.1 + q.y * 0.7, 3) + 0.1 * gn(q.x * 3.7 + q.y * 2, q.z * 3.7 - q.y); const cut = Math.max(0, q.x * 0.6 + q.y * 0.55 + q.z * 0.3 - 0.62); q.multiplyScalar(n).addScaledVector(V(0.6, 0.55, 0.3), -cut * 0.85); q.y *= 0.72; p.setXYZ(i, q.x, q.y, q.z); } g.computeVertexNormals(); { const nn = g.attributes.normal, m = new Map(); for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`; const e = m.get(k) || [0, 0, 0]; e[0] += nn.getX(i); e[1] += nn.getY(i); e[2] += nn.getZ(i); m.set(k, e); } for (let i = 0; i < p.count; i++) { const e = m.get(`${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`), l = Math.hypot(...e); nn.setXYZ(i, e[0] / l, e[1] / l, e[2] / l); } } return g; })();
  const rockL = (() => { const g = new THREE.IcosahedronGeometry(1, 2); return g; })();
  const RK = []; const rockAt = (x, z, s, sink, moss) => RK.push(x, H(x, z) - s * sink, z, s, r() * 6.283, moss, r(), 0);
  for (let i = 0; i < 150; i++) { const z = 4 + r() * 280, s = 0.16 + Math.pow(r(), 2.4) * 0.8, sd = r() < 0.5 ? -1 : 1, x = streamX(z) + sd * land.streamW(z) * (0.35 + r() * 0.95); rockAt(x, z, s, 0.3, 0.25 + r() * 0.5); }
  for (let i = 0; i < 26; i++) { const a = r() * 6.283; rockAt(streamX(FALL_Z) + (r() - 0.5) * 11, FALL_Z + 0.5 + (r() - 0.35) * 5, 0.45 + r() * 0.95, 0.35, 0.6 + 0.3 * Math.cos(a)); }
  for (let i = 0; i < 90; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * FOREST.r, x = FOREST.x + Math.cos(a) * d, z = FOREST.z + Math.sin(a) * d; if (Math.abs(x - trail(z)) < 2.5 || !free(x, z, 1.3)) continue; rockAt(x, z, 0.3 + Math.pow(r(), 2) * 1.6, 0.38, 0.9 + r() * 0.3); }
  const rkMat = new THREE.ShaderMaterial({ uniforms: { ...U, uAlb: art.u.groundA, uNrm: art.u.groundN }, vertexShader: `attribute vec4 iA, iB; uniform vec3 uOff; uniform sampler2D uForA; uniform vec4 uForR; varying vec3 vP, vN, vO; varying vec2 vB; varying vec4 vL; void main(){ float c = cos(iB.x), s = sin(iB.x); mat3 r = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); vec3 q = vec3(position.x, position.y, position.z * (0.75 + 0.5 * iB.z)); vec3 p = r * q * iA.w; vN = r * normal; vO = p + iA.xyz; vB = vec2(iB.y, position.y); vP = iA.xyz + p + uOff; vL = textureLod(uForA, (vO.xz - uForR.xy) / uForR.z, 1.0); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
    fragmentShader: `#include <common>
${HEAD} precision highp sampler2DArray; uniform sampler2DArray uAlb, uNrm; varying vec3 vP, vN, vO; varying vec2 vB; varying vec4 vL;
void main(){ vec3 N = normalize(vN), a = abs(N); a = a * a * a; a /= a.x + a.y + a.z; vec3 q = vO * 0.55; vec4 c = texture(uAlb, vec3(q.zy, 0.0)) * a.x + texture(uAlb, vec3(q.xz, 0.0)) * a.y + texture(uAlb, vec3(q.xy, 0.0)) * a.z; vec2 nx = texture(uNrm, vec3(q.zy, 0.0)).xy * 2.0 - 1.0, ny = texture(uNrm, vec3(q.xz, 0.0)).xy * 2.0 - 1.0, nz = texture(uNrm, vec3(q.xy, 0.0)).xy * 2.0 - 1.0;
  vec4 mc = texture(uAlb, vec3(vO.xz * 0.9, 5.0)); vec2 mn = texture(uNrm, vec3(vO.xz * 0.9, 5.0)).xy * 2.0 - 1.0; float m = smoothstep(0.35, 0.65, N.y * 0.75 + (vB.x - 0.55) * 0.9 + (mc.a - c.a) * 0.5 + 0.12);
  N = normalize(N + (vec3(0.0, nx.y, nx.x) * a.x + vec3(ny.x, 0.0, ny.y) * a.y + vec3(nz.x, nz.y, 0.0) * a.z) * (1.0 - m) * 1.2 + vec3(mn.x, 0.0, mn.y) * m * 0.9); vec3 col = mix(c.rgb * 1.15 * (0.5 + c.a), mc.rgb * (0.5 + mc.a), m); float low = smoothstep(-0.55, 0.25, vB.y); float wet = (1.0 - smoothstep(0.5, 0.8, vB.x)) * (1.0 - low) ; col *= 1.0 - 0.5 * wet;
  vec3 lit = uSunC * max(dot(N, uSun), 0.0) * vL.z + (amb(N) + uSunC * vec3(0.05, 0.055, 0.03)) * vL.w * (0.45 + 0.55 * low); vec3 V = normalize(cameraPosition - vP); col = col * lit + uSunC * vL.z * wet * 0.4 * pow(max(dot(N, normalize(V + uSun)), 0.0), 40.0); gl_FragColor = vec4(aerial(col, vP), 1.0);
${TAIL}}` });
  const rocks = mk(rockG, rkMat, RK.length / 8); rockL.dispose(); for (let i = 0; i < RK.length / 8; i++) for (let k = 0; k < 4; k++) { rocks.a.array[i * 4 + k] = RK[i * 8 + k]; rocks.b.array[i * 4 + k] = RK[i * 8 + 4 + k]; }
  const RKD = new Float32Array(RK); trash.push(rkMat, rockG);

  // ---- the stream
  const water = (() => {
    const p = [], d = [], fl = [], ix = [], M = 10; let s = 0, n = 0, py = 0, pz = 0;
    for (let z = -150; z <= 396; z += (z > FALL_Z - 3 && z < FALL_Z + 3) ? 0.3 : 1.5) { const cx = streamX(z), w = land.streamW(z) * 1.32 + (z < 0 || z > 288 ? 1.2 : 0), y = land.waterY(z), f = ss(FALL_Z - 1.4, FALL_Z + 0.4, z) * (1 - ss(FALL_Z + 0.4, FALL_Z + 1.4, z)); if (n) s += Math.hypot(z - pz, y - py); py = y; pz = z; const wild = clamp(Math.abs(land.waterY(z + 0.6) - land.waterY(z - 0.6)) * 1.1);
      for (let i = 0; i <= M; i++) { const u = i / M * 2 - 1, x = cx + u * w, yy = y + f * 0.1 * (1 - u * u) + wild * 0.05 * gn(x * 2.1, z * 1.3); p.push(x, yy, z + f * 0.35 * (1 - u * u)); d.push(Math.max(0, yy - H(x, z)), wild); fl.push(u * w, s); } n++; }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < M; i++) { const a = j * (M + 1) + i, b = a + 1, c = a + M + 1, e = c + 1; ix.push(a, c, b, b, c, e); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(d, 2)); g.setAttribute('aF', new THREE.Float32BufferAttribute(fl, 2)); g.setIndex(ix); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, uNz: art.u.water }, vertexShader: `attribute vec2 aD, aF; uniform vec3 uOff; uniform sampler2D uForA; uniform vec4 uForR; varying vec2 vD, vF; varying vec3 vP, vN; varying vec4 vL; void main(){ vD = aD; vF = aF; vP = position + uOff; vN = normal; vec2 f = (position.xz - uForR.xy) / uForR.z; vL = textureLod(uForA, clamp(f, 0.0, 1.0), 1.0); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
      fragmentShader: `#include <common>
${HEAD} uniform sampler2D uNz; varying vec2 vD, vF; varying vec3 vP, vN; varying vec4 vL;
void main(){ float w = clamp(vD.y, 0.0, 1.0), sp = mix(0.9, 3.4, w); float t = uTime * sp; float a0 = fract(uTime * 0.45), a1 = fract(uTime * 0.45 + 0.5), k = abs(a0 * 2.0 - 1.0);
  vec2 q = vF * vec2(0.55, 0.32); float fs = sp * 0.55; vec4 n1 = mix(texture2D(uNz, q - vec2(0.0, a0 * fs)), texture2D(uNz, q + 0.37 - vec2(0.0, a1 * fs)), k), n2 = mix(texture2D(uNz, q * 2.7 + 0.2 - vec2(0.0, a0 * fs * 2.2)), texture2D(uNz, q * 2.7 + 0.6 - vec2(0.0, a1 * fs * 2.2)), k);
  vec2 r = (n1.xy + n2.xy - 1.0) * (0.5 + w); vec3 N = normalize(normalize(vN) + vec3(r.x, 0.0, r.y) * 0.55); vec3 V = normalize(cameraPosition - vP); if (dot(N, V) < 0.0) N = normalize(N + V * (0.02 - dot(N, V))); float F = 0.025 + 0.975 * pow(1.0 - max(dot(N, V), 0.0), 5.0); vec3 R = reflect(-V, N);
  float gap = smoothstep(0.5, 0.95, R.y + (texture2D(uNz, vP.xz * 0.05 + R.xz * 0.4).a - 0.5) * 0.9); vec3 rf = mix(vec3(0.045, 0.065, 0.035), skyAt(R), gap * 0.85) ; 
  float dp = vD.x, edge = smoothstep(0.0, 0.05, dp); vec3 deep = mix(vec3(0.10, 0.13, 0.09), vec3(0.035, 0.085, 0.075), smoothstep(0.1, 0.8, dp)) * (amb(vec3(0.0, 1.0, 0.0)) * vL.w + uSunC * vL.z * 0.6); float ab = 1.0 - exp(-dp * 2.1);
  float gl = pow(max(dot(R, uSun), 0.0), 220.0) * 5.0 * vL.z; float fo = smoothstep(0.62, 0.85, n1.b * 0.6 + n2.b * 0.55 + w * 0.62 + smoothstep(0.07, 0.0, dp) * 0.12) * (0.25 + 0.75 * smoothstep(0.05, 0.4, w)); vec3 foam = vec3(0.86, 0.9, 0.9) * (uSunC * vL.z * 0.55 + amb(vec3(0.0, 1.0, 0.0)) * (vL.w * 0.8 + 0.2));
  float wf = smoothstep(0.45, 0.9, w), s1 = texture2D(uNz, vec2(vF.x * 0.75, vF.y * 0.11 - uTime * 0.62)).a, s2 = texture2D(uNz, vec2(vF.x * 1.9 + 0.4, vF.y * 0.23 - uTime * 1.05)).b, st = smoothstep(0.28, 0.72, s1 * 0.62 + s2 * 0.45); foam *= mix(1.0, 0.22 + 0.85 * st, wf); fo *= mix(1.0, 0.35 + 0.65 * st, wf); F *= 1.0 - 0.8 * wf; gl *= 1.0 - wf; ab = max(ab, wf * 0.7);
  vec3 c = mix(deep * ab, rf, F) + uSunC * gl; float al = max(ab * 0.75, F); c = mix(c / max(al, 0.05) * 1.0, foam, fo); al = mix(al, 0.93, fo) * edge; gl_FragColor = vec4(aerial(min(c, vec3(6.0)), vP), al);
${TAIL}}` });
    const o = new THREE.Mesh(g, m); o.renderOrder = 4; o.name = 'stream'; root.add(o); trash.push(g, m); return o; })();

  // ---- light shafts + mist at the fall (soft additive cards) and pollen
  const shafts = (() => { const p = [], c = [], q = [], ix = []; let n = 0; const quad = (x, y, z, len, w, k, sd) => { for (const [a, b] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { p.push(x, y, z); c.push(a, b, len, w); q.push(k, sd); } const o = n * 4; ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); n++; };
    for (let i = 0, k = 0; i < 400 && k < 20; i++) { const z = 14 + r() * 250, x = trail(z) + (r() - 0.5) * 34; if (!free(x, z, 1.4)) continue; quad(x, H(x, z) - 0.4, z, 17 + r() * 10, 0.7 + r() * 1.3, 0, r() * 9); k++; }
    for (let i = 0; i < 7; i++) quad(streamX(FALL_Z + 2) + (r() - 0.5) * 4, land.waterY(FALL_Z + 3) + 0.4, FALL_Z + 2.2 + r() * 1.6, 1.4 + r(), 1.5 + r(), 1, r() * 9);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 4)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(q, 2)); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(V(FOREST.x, 80, FOREST.z), 170);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...U, uNz: art.u.water }, vertexShader: `attribute vec4 aC; attribute vec2 aQ; uniform vec3 uOff, uSun; uniform float uTime; varying vec2 vU, vQ; varying float vF; void main(){ vec3 b = position + uOff, v = normalize(cameraPosition - b), ax = aQ.x > 0.5 ? vec3(0.0, 1.0, 0.0) : uSun; vec3 s = normalize(cross(ax, v)); float gw = aQ.x > 0.5 ? 1.0 + 0.2 * sin(uTime * 0.7 + aQ.y) : 1.0; vec3 p = b + ax * aC.y * aC.z + s * aC.x * aC.w * gw; vU = vec2(aC.x, aC.y); vQ = aQ; float d = distance(cameraPosition, p); vF = smoothstep(1.0, 6.0, d) * (1.0 - smoothstep(45.0, 80.0, d)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform sampler2D uNz; uniform vec3 uSunC; uniform float uTime; varying vec2 vU, vQ; varying float vF; void main(){ float e = 1.0 - vU.x * vU.x; e *= e; float n = texture2D(uNz, vec2(vU.x * 0.35 + vQ.y, vQ.y * 0.3 + uTime * 0.004)).a, a; if (vQ.x > 0.5) { float y = 1.0 - abs(vU.y * 2.0 - 1.0); a = e * y * texture2D(uNz, vec2(vU.x * 0.25 + vQ.y, vU.y * 0.3 - uTime * 0.05)).a * 0.035; } else a = e * smoothstep(0.0, 0.12, vU.y) * (1.0 - smoothstep(0.55, 1.0, vU.y)) * smoothstep(0.38, 0.66, n) * 0.055; gl_FragColor = vec4(uSunC * vec3(1.0, 0.93, 0.76) * a * vF, 1.0);
${TAIL}}` }); const o = new THREE.Mesh(g, m); o.renderOrder = 7; root.add(o); trash.push(g, m); return o; })();
  const motes = (() => { const n = 260, p = new Float32Array(n * 3); for (let i = 0; i < p.length; i++) p[i] = r(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U }, vertexShader: `uniform float uTime; uniform vec3 uOff; uniform sampler2D uForA; uniform vec4 uForR; varying float vA; void main(){ vec3 b = vec3(16.0, 9.0, 16.0), q = position * b + vec3(uTime * 0.11, sin(uTime * 0.2 + position.x * 30.0) * 0.4 - uTime * 0.03, uTime * 0.07); vec3 p = mod(q - cameraPosition + b * 0.5, b) - b * 0.5 + cameraPosition; vec3 l = p - uOff; float s = textureLod(uForA, (l.xz - uForR.xy) / uForR.z, 1.0).b; vec4 mv = viewMatrix * vec4(p, 1.0); float d = -mv.z; vA = (0.12 + 0.88 * s) * smoothstep(0.35, 1.2, d) * (1.0 - smoothstep(5.0, 8.0, d)) * (0.55 + 0.45 * sin(uTime * 1.3 + position.z * 60.0)); gl_PointSize = clamp(9.0 / max(d, 0.4), 1.5, 9.0); gl_Position = projectionMatrix * mv; }`, fragmentShader: `uniform vec3 uSunC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uSunC * vec3(1.0, 0.9, 0.62) * vA * 0.55 * smoothstep(1.0, 0.1, d), 1.0);
${TAIL}}` }); const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 8; root.add(o); trash.push(g, m); return o; })();

  // ---- per-frame: refill instance lists only when the view has really changed (no allocation)
  const last = V(1e9, 0, 0), lf = V(0, 0, 0), c = V(0, 0, 0), f = V(0, 0, 0); let lastTier = -1;
  function fill(list, src, o) { const n = list.n; if (n >= list.max) return; const a = list.a.array, b = list.b.array, k = n * 4; a[k] = src[o]; a[k + 1] = src[o + 1]; a[k + 2] = src[o + 2]; a[k + 3] = src[o + 3]; b[k] = src[o + 4]; b[k + 1] = src[o + 5]; b[k + 2] = src[o + 6]; b[k + 3] = src[o + 7]; list.n = n + 1; }
  function done(l) { l.g.instanceCount = l.n; l.o.visible = l.n > 0; if (l.n) { l.a.needsUpdate = l.b.needsUpdate = true; if (l.a.clearUpdateRanges) { l.a.clearUpdateRanges(); l.b.clearUpdateRanges(); l.a.addUpdateRange(0, l.n * 4); l.b.addUpdateRange(0, l.n * 4); } } }
  const vis = (dx, dz, rad) => { const d2 = dx * dx + dz * dz; if (d2 < rad * rad * 4) return true; const p = dx * f.x + dz * f.z; return p + rad * 1.6 > Math.sqrt(d2) * 0.42; };
  function update(dt, camPos, camDir, tier) {
    c.copy(camPos).sub(off); f.copy(camDir); const flat = Math.hypot(f.x, f.z); if (flat > 0.25) { f.y = 0; f.normalize(); } else f.set(0, 0, 0);
    const df = Math.hypot(c.x - FOREST.x, c.z - FOREST.z), inF = 1 - ss(FOREST.r - 10, FOREST.r + 45, df), low = 1 - ss(96, 150, c.y); U.uMist.value = 0.0052 * inF * low; U.uExpo.value += (1 + 0.75 * inF * low - U.uExpo.value) * Math.min(1, dt * 1.5); motes.visible = inF * low > 0.1; shafts.visible = df < 220; statics.visible = df < 260; rocks.o.visible = df < 260;
    if (tier === lastTier && c.distanceToSquared(last) < 1.4 && f.dot(lf) > 0.985 && lf.lengthSq() > 0.1 === f.lengthSq() > 0.1) return; last.copy(c); lf.copy(f); lastTier = tier;
    const all = f.lengthSq() < 0.1; for (let i = 0; i < 4; i++) { L0[i].n = 0; L1[i].n = 0; }
    const near = tier > 1 ? 14 : 22, i0 = Math.max(0, ((c.x + 888 - 80) / CW) | 0), i1 = Math.min(CNX - 1, ((c.x + 888 + 80) / CW) | 0), j0 = Math.max(0, ((c.z + 888 - 80) / CW) | 0), j1 = Math.min(CNX - 1, ((c.z + 888 + 80) / CW) | 0);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const l = cells[j * CNX + i]; for (let q = 0; q < l.length; q++) { const o = l[q] * 8, dx = TD[o] - c.x, dz = TD[o + 2] - c.z, h = Math.sqrt(dx * dx + dz * dz), d = Math.max(h, Math.abs(c.y - TD[o + 1]) - 30); if (d > 76 || !(all || vis(dx, dz, 6))) continue; const k = TK[l[q]]; if (d < near) fill(L0[k], TD, o); if (d > near - 4) fill(L1[k], TD, o); } }
    for (let i = 0; i < 4; i++) { done(L0[i]); done(L1[i]); }
    const g = tier > 0 ? 0.65 : 1, gy = c.y - H(c.x, c.z);
    for (let k = 0; k < S.length; k++) { const s = S[k]; s.n = 0; const D = s.dist * g; if ((df < FOREST.r + 60 || Math.hypot(c.x - HUT.x, c.z - HUT.z) < 85) && gy < 34) { const a0 = Math.max(0, Math.floor((c.x - TX - D) / UC)), a1 = Math.min(UN - 1, Math.floor((c.x - TX + D) / UC)), b0 = Math.max(0, Math.floor((c.z - TZ - D) / UC)), b1 = Math.min(UN - 1, Math.floor((c.z - TZ + D) / UC)); for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) { const l = packed[k][j * UN + i]; for (let q = 0; q < l.length; q += 8) { const dx = l[q] - c.x, dz = l[q + 2] - c.z; if (dx * dx + dz * dz < D * D && (all || vis(dx, dz, 1))) fill(s, l, q); } } } done(s); }
    rocks.n = 0; if (df < 260) for (let q = 0; q < RKD.length; q += 8) { const dx = RKD[q] - c.x, dz = RKD[q + 2] - c.z, d2 = dx * dx + dz * dz; if (d2 < 3600 * Math.min(1.8, 0.35 + RKD[q + 3]) && (all || vis(dx, dz, 2))) fill(rocks, RKD, q); } done(rocks);
  }
  m0.uniforms.uFade.value.set(-2, -1, 23, 27);
  function setNear(t) { const n = t > 1 ? 12 : 23; m0.uniforms.uFade.value.set(-2, -1, n, n + 4); m1.uniforms.uFade.value.set(n, n + 4, 68, 76); uMat.uniforms.uFade.value.set(-2, -1, t > 0 ? 20 : 30, t > 0 ? 25 : 38); if (imp) imp.geometry.instanceCount = T.length; }
  return { root, update, setNear, trees: T, stumps, trail, water, free, KINDS, plant: (o) => plantMat(U, art, o), saplingGeo: g1[2], g0, g1, TWm,
    stats: () => ({ l0: L0.map(l => l.n), l1: L1.map(l => l.n), und: S.map(s => s.n), rocks: rocks.n, tri0: g0.map(g => g.index.count / 3), tri1: g1.map(g => g.index.count / 3) }),
    dispose() { trash.forEach(t => t.dispose()); g0.forEach(g => g.dispose()); g1.forEach(g => g.dispose()); m0.dispose(); m1.dispose(); uMat.dispose(); } };
}
