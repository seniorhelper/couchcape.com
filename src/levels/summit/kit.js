// High Peaks: small-prop kit. One shader for painted metal, canvas, timber, stone, snow, glass and fur, lit by the same
// sun, sky and haze as the land; a mesh builder that welds many parts into one draw; ground shadows; soft puffs.
import * as THREE from 'three';
import { HALF, rng } from './noise.js';
import { HEAD, TAIL, NOISE } from './light.js';

export const K = { paint: 0, cloth: 1, wood: 2, rock: 3, snow: 4, metal: 5, glass: 6, glow: 7, fur: 8, bark: 9, skin: 10 };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const C = new THREE.Color(), M = new THREE.Matrix4(), NM = new THREE.Matrix3(), E = new THREE.Euler(), Q = new THREE.Quaternion(), P = V(), Sx = V(), p = V(), n = V();

/** Welds coloured, transformed parts into one BufferGeometry: position, normal, aC (rgb, ao), aK (kind, gloss, a, b). */
export class Parts {
  constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.i = []; }
  add(g, { at = [0, 0, 0], rot = [0, 0, 0], s = 1, col = 0x888888, kind = K.paint, gloss = 0.1, ao = 1, a = 0, b = 0, paint = null, m = null } = {}) {
    if (m) M.copy(m); else M.compose(P.fromArray(at), Q.setFromEuler(E.fromArray(rot)), Array.isArray(s) ? Sx.fromArray(s) : Sx.setScalar(s)); NM.getNormalMatrix(M); C.set(col);
    const q = g.attributes.position, w = g.attributes.normal, o = this.p.length / 3;
    for (let i = 0; i < q.count; i++) { p.fromBufferAttribute(q, i); const r = paint ? paint(p, i) : null; p.applyMatrix4(M); n.fromBufferAttribute(w, i).applyMatrix3(NM).normalize(); this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(r ? r[0] : C.r, r ? r[1] : C.g, r ? r[2] : C.b, r && r[3] !== undefined ? r[3] : ao); this.k.push(kind, gloss, r && r[4] !== undefined ? r[4] : a, r && r[5] !== undefined ? r[5] : b); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(g.index.getX(i) + o); else for (let i = 0; i < q.count; i++) this.i.push(i + o); g.dispose(); return this;
  }
  box(w, h, d, o) { return this.add(new THREE.BoxGeometry(w, h, d), o); }
  cyl(r0, r1, h, o, seg = 10, open = false) { return this.add(new THREE.CylinderGeometry(r0, r1, h, seg, 1, open), o); }
  ball(r, o, a = 12, b = 9) { return this.add(new THREE.SphereGeometry(r, a, b), o); }
  /** Rounded stone, snow block or lump. */
  lump(r, seed, o, det = 2, rough = 0.22) { const g = new THREE.IcosahedronGeometry(r, det), q = g.attributes.position; for (let i = 0; i < q.count; i++) { p.fromBufferAttribute(q, i); const s = 1 + rough * (Math.sin(p.x * 3.1 / r + seed) * Math.sin(p.y * 2.7 / r + seed * 1.7) + 0.5 * Math.sin(p.z * 5.3 / r + seed * 2.3) * Math.sin(p.x * 4.9 / r - seed)); q.setXYZ(i, p.x * s, p.y * s, p.z * s); } const w = smooth(g); return this.add(w, o); }
  /** Round bar between two points. */
  bar(a, b, r0, r1, o, seg = 8) { const d = b.clone().sub(a), l = d.length(); return this.add(new THREE.CylinderGeometry(r1, r0, l, seg, 1), { ...o, m: new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)) }); }
  /** Skin over rings: list of { p, rx, up, dn } swept along a path (animals, packs, hoses). */
  loft(rings, seg, o, paint) {
    const ps = [], ns = [], ix = [], t = V(), s = V(), u = V(), up = V(0, 1, 0.001).normalize(), q = V(); for (let i = 0; i < rings.length; i++) { t.subVectors(rings[Math.min(i + 1, rings.length - 1)].p, rings[Math.max(i - 1, 0)].p).normalize(); s.crossVectors(Math.abs(t.y) > 0.92 ? q.set(0, 0, t.y > 0 ? -1 : 1) : up, t).normalize(); u.crossVectors(t, s); const R = rings[i];
      for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), h = d > 0 ? R.up : R.dn; q.copy(R.p).addScaledVector(s, c * R.rx).addScaledVector(u, d * h); ps.push(q.x, q.y, q.z); q.copy(s).multiplyScalar(c / Math.max(R.rx, 1e-3)).addScaledVector(u, d / Math.max(h, 1e-3)).normalize(); ns.push(q.x, q.y, q.z); } }
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(ns, 3)); g.setIndex(ix); return this.add(g, { ...o, paint });
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(this.c, 4)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.k, 4)); g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
}
function smooth(g) { const q = g.attributes.position, map = new Map(), w = new Float32Array(q.count * 3), a = V(), b = V(), c = V(), key = (i) => `${Math.round(q.getX(i) * 2e3)},${Math.round(q.getY(i) * 2e3)},${Math.round(q.getZ(i) * 2e3)}`;
  for (let i = 0; i < q.count; i += 3) { a.fromBufferAttribute(q, i); b.fromBufferAttribute(q, i + 1).sub(a); c.fromBufferAttribute(q, i + 2).sub(a); b.cross(c); for (let k = 0; k < 3; k++) { const s = key(i + k), m = map.get(s) || map.set(s, V()).get(s); m.add(b); } }
  for (let i = 0; i < q.count; i++) { a.copy(map.get(key(i))).normalize(); w[i * 3] = a.x; w[i * 3 + 1] = a.y; w[i * 3 + 2] = a.z; } g.setAttribute('normal', new THREE.BufferAttribute(w, 3)); g.deleteAttribute('uv'); return g; }

/** opts.inst: per-instance matrix from InstancedMesh; opts.pars / opts.move: extra vertex code working on `p` and `n`. */
export function propMat(U, art, o = {}) {
  return new THREE.ShaderMaterial({ side: o.double ? THREE.DoubleSide : THREE.FrontSide, transparent: !!o.glass, depthWrite: !o.glass, uniforms: { ...U, uAlb: art.u.groundA, uNrm: art.u.groundN, uNz: art.u.water, uPA: art.u.plantA, uOn: { value: 1 }, ...(o.uniforms || {}) },
    vertexShader: `attribute vec4 aC, aK; varying vec4 vC, vK; varying vec3 vN, vP, vO, vM; varying float vS; uniform sampler2D uWorA; uniform vec3 uOff; uniform float uTime; ${o.pars || ''}
void main(){ vec3 p = position, n = normal; vC = aC; vK = aK; vO = position; vM = normal; ${o.move || ''}
  mat4 m = modelMatrix;
#ifdef USE_INSTANCING
  m = m * instanceMatrix; vO += instanceMatrix[3].xyz * 0.37;
#endif
  vec4 w = m * vec4(p, 1.0); vP = w.xyz; vN = normalize(mat3(m) * n); vec3 q = m[3].xyz - uOff; vS = mix(1.0, textureLod(uWorA, (w.xz - uOff.xz + ${HALF.toFixed(1)}) / ${(HALF * 2).toFixed(1)}, 1.0).b, ${o.air ? '0.0' : '1.0'}); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray uAlb, uNrm, uPA; uniform sampler2D uNz; uniform float uOn;
#include <common>
${HEAD}
varying vec4 vC, vK; varying vec3 vN, vP, vO, vM; varying float vS;
vec4 tri(sampler2DArray t, float l, float s, vec3 w){ return texture(t, vec3(vO.zy * s, l)) * w.x + texture(t, vec3(vO.xz * s, l)) * w.y + texture(t, vec3(vO.xy * s, l)) * w.z; }
vec4 nz(float s, vec3 w){ return texture2D(uNz, vO.zy * s) * w.x + texture2D(uNz, vO.xz * s) * w.y + texture2D(uNz, vO.xy * s) * w.z; }
void main(){
  float k = floor(vK.x + 0.5), gl = vK.y, ao = vC.a; vec3 N = normalize(vN), V = normalize(cameraPosition - vP), c = vC.rgb, w = pow(abs(normalize(vM)), vec3(4.0)); w /= w.x + w.y + w.z; if (!gl_FrontFacing) N = -N; float dist = distance(cameraPosition, vP), nf = 1.0 - smoothstep(12.0, 60.0, dist);
  vec4 a = nz(0.9, w), b = nz(0.17, w); vec3 dn = vec3(0.0); float env = 0.0, wrap = 0.0, al = 1.0;
  if (k == 0.0) { c *= 0.86 + 0.28 * b.a; float ch = smoothstep(0.66, 0.74, a.a * 0.6 + b.b * 0.5); c = mix(c, vec3(0.09, 0.075, 0.06), ch * 0.5 * nf); gl *= 1.0 - ch; env = 0.35; }
  else if (k == 1.0) { float th = sin(vO.x * 900.0) * sin(vO.y * 900.0 + vO.z * 900.0); c *= 0.8 + 0.4 * b.a + 0.05 * th * nf * step(dist, 4.0); dn = (a.xyz - 0.5) * 0.35; wrap = 0.35; }
  else if (k == 2.0) { vec3 q = vK.z < 0.5 ? vO.xyz : vK.z < 1.5 ? vO.yxz : vO.zyx; float g = texture2D(uNz, vec2(q.x * 0.22, (q.y + q.z) * 3.1)).a, g2 = texture2D(uNz, vec2(q.x * 0.09 + 0.3, (q.y + q.z) * 9.0)).b; c *= 0.5 + 0.55 * g + 0.4 * g2; c = mix(c, vec3(dot(c, vec3(0.33))) * vec3(1.02, 1.0, 0.96), 0.3 * b.a); dn = vec3(0.0, g2 - 0.5, g - 0.5) * 0.4; }
  else if (k == 3.0) { vec4 t = tri(uAlb, 0.0, 0.42, w); c *= t.rgb * 2.5; dn = (tri(uNrm, 0.0, 0.42, w).xzy - vec3(0.5, 0.0, 0.5)) * vec3(1.6, 0.0, 1.6); ao *= 0.5 + 0.7 * t.a; }
  else if (k == 4.0) { vec4 t = tri(uAlb, 3.0, 0.35, w); c = c * (0.62 + 0.26 * t.a); dn = (tri(uNrm, 3.0, 0.35, w).xzy - vec3(0.5, 0.0, 0.5)) * 0.9; wrap = 0.35; }
  else if (k == 5.0) { c *= 0.7 + 0.5 * b.a; float ru = smoothstep(0.6, 0.8, b.b + a.a * 0.25); c = mix(c, vec3(0.13, 0.06, 0.03), ru * vK.z); gl *= 1.0 - ru * vK.z; env = 1.0 - ru * vK.z; dn = (a.xyz - 0.5) * 0.12; }
  else if (k == 6.0) { env = 1.4; al = 0.42; c *= 0.5; }
  else if (k == 8.0) { float f = texture2D(uNz, vec2(vO.x * 5.0 + vO.y * 6.0, vO.z * 1.4 + vO.y * 1.1)).a, f2 = texture2D(uNz, vec2(vO.x * 11.0 + vO.y * 9.0, vO.z * 2.3)).b; c *= 0.78 + 0.28 * f + 0.16 * f2; dn = vec3(f - 0.5, f2 - 0.5, 0.0) * 0.5; wrap = 0.25; }
  else if (k == 9.0) { vec4 t = texture(uPA, vec3(vK.zw, 0.0)); c *= t.rgb * 3.4; dn = (a.xyz - 0.5) * 0.4; }
  else if (k == 10.0) { wrap = 0.2; }
  N = normalize(N + dn * (0.35 + 0.65 * nf));
  float nl = dot(N, uSun); nl = clamp((nl + wrap) / (1.0 + wrap), 0.0, 1.0) * vS; vec3 H = normalize(uSun + V); float fr = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0), sp = pow(max(dot(N, H), 0.0), mix(8.0, 220.0, gl)) * mix(0.03, 3.0, gl * gl) * vS;
  vec3 L = c * (uSunC * nl + amb(N) * ao); if (k == 4.0) L += c * uSunC * 0.1 * vS;
  if (k == 5.0) L = L * 0.45 + c * skyAt(reflect(-V, N)) * 0.9 * ao * env; else L += skyAt(reflect(-V, N)) * fr * env * gl * ao; L += uSunC * sp * (k == 5.0 ? c * 2.0 + 0.2 : vec3(1.0));
  if (k == 7.0) L = vC.rgb * uOn;
  if (k == 6.0) { L = vec3(0.02, 0.03, 0.035) + skyAt(reflect(-V, N)) * (0.12 + fr) + uSunC * sp; al = clamp(0.38 + fr, 0.0, 1.0); }
  gl_FragColor = vec4(aerial(L, vP), al);
${TAIL}}` });
}

/** Soft dark patches under props, draped on the land. One draw. */
export class Shades {
  constructor(H) { this.H = H; this.p = []; this.u = []; this.i = []; }
  add(x, z, rx, rz, yaw = 0, k = 0.6, y = null) { const N = 6, b = this.p.length / 3, c = Math.cos(yaw), s = Math.sin(yaw); for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, v = j / N * 2 - 1, X = x + c * u * rx + s * v * rz, Z = z - s * u * rx + c * v * rz; this.p.push(X, (y ?? this.H(X, Z)) + 0.04, Z); this.u.push(u, v, k); } for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = b + j * (N + 1) + i, e = a + N + 1; this.i.push(a, e, a + 1, a + 1, e, e + 1); } return this; }
  mesh() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(this.u, 3)); g.setIndex(this.i); g.computeBoundingSphere();
    const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, vertexShader: 'attribute vec3 aU; varying vec3 vU; void main(){ vU = aU; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 vU; void main(){ float d = max(0.0, 1.0 - dot(vU.xy, vU.xy)); gl_FragColor = vec4(0.012, 0.016, 0.022, d * d * (3.0 - 2.0 * d) * vU.z); }' })); o.renderOrder = 1; return o; }
}

/** Billowing puffs (powder snow, chimney smoke, spray): positions run on the GPU from their birth values. One draw. */
export function makePuffs(U, art, max = 760) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const at = (nm) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(nm, a); return a; }, A = at('iA'), B = at('iB'), D = at('iC'), F = at('iD'); g.instanceCount = max;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uPuff: art.u.puff },
    vertexShader: `attribute vec4 iA, iB, iC, iD; uniform float uTime; varying vec2 vUv, vQ; varying vec4 vC; varying vec3 vP; varying float vA;
void main(){ float age = uTime - iA.w, life = iB.w, f = age / max(life, 0.01); if (life <= 0.0 || f < 0.0 || f > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float dr = (1.0 - exp(-1.4 * age)) / 1.4; vec3 c = iA.xyz + iB.xyz * dr + vec3(0.6, 0.0, 0.25) * age * iC.w; c.y += iC.w * age; float s = mix(iC.x, iC.y, 1.0 - (1.0 - f) * (1.0 - f)), r = iC.z + age * 0.18 * sign(iC.z - 3.0); vec2 q = mat2(cos(r), sin(r), -sin(r), cos(r)) * position.xy;
  vec4 v = modelViewMatrix * vec4(c, 1.0); v.xy += q * s; vP = (modelMatrix * vec4(c, 1.0)).xyz; vQ = position.xy; float id = floor(fract(iC.z * 7.13) * 4.0); vUv = (position.xy * 0.48 + 0.5 + vec2(mod(id, 2.0), floor(id / 2.0))) * 0.5; vC = iD; vA = smoothstep(0.0, 0.08, f) * (1.0 - f) * (1.0 - f) * iD.a * smoothstep(0.3, 2.0, -v.z) * 1.0; vC.a = r; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform sampler2D uPuff;
#include <common>
${HEAD}
varying vec2 vUv, vQ; varying vec4 vC; varying vec3 vP; varying float vA;
void main(){ vec4 t = texture2D(uPuff, vUv); vec2 n = t.xy * 2.0 - 1.0; n = mat2(cos(vC.a), sin(vC.a), -sin(vC.a), cos(vC.a)) * n; vec3 sv = (viewMatrix * vec4(uSun, 0.0)).xyz; float l = clamp(dot(vec3(n, 0.55), sv) * 0.6 + 0.45, 0.0, 1.0);
  vec3 c = vC.rgb * (uSunC * l * 0.85 + mix(uGndC, uSkyC, n.y * 0.4 + 0.65)); float a = t.a * vA; if (a < 0.004) discard; gl_FragColor = vec4(aerial(c, vP), a);
${TAIL}}` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 8; let h = 0, d0 = 0, lastT = -99; const r = rng(77);
  return { mesh, emit(x, y, z, vx, vy, vz, s0, s1, life, cr, cg, cb, a, rise = 0) { const i = h * 4; h = (h + 1) % max; d0++; const t = U.uTime.value; lastT = Math.max(lastT, t + life); A.array[i] = x; A.array[i + 1] = y; A.array[i + 2] = z; A.array[i + 3] = t; B.array[i] = vx; B.array[i + 1] = vy; B.array[i + 2] = vz; B.array[i + 3] = life; D.array[i] = s0; D.array[i + 1] = s1; D.array[i + 2] = r() * 6.283; D.array[i + 3] = rise; F.array[i] = cr; F.array[i + 1] = cg; F.array[i + 2] = cb; F.array[i + 3] = a; },
    update() { mesh.visible = U.uTime.value < lastT; if (d0) { d0 = 0; A.needsUpdate = B.needsUpdate = D.needsUpdate = F.needsUpdate = true; } }, dispose() { g.dispose(); m.dispose(); } };
}
export { NOISE };
