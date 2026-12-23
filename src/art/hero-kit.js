// CouchCape hero kit v2: one shared skeleton, a sculpted anatomical body, a real face with lids and lips, and a
// per-hero painted suit atlas (colour + normal + roughness + metal + glow) made at load on canvas. 100% procedural
// three.js (r160), no image files. Body, armour, gloves and boots merge into ONE skinned draw call.
// The head loft and its brushes are adapted from the owner's MyLifeVR people kit (head.js).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const { Vector3: V3, Matrix4: M4, Quaternion: Q, Color: C, Euler: E } = THREE;
export const TAU = Math.PI * 2, PI = Math.PI;
const UP = new V3(0, 1, 0);
const _c = new C(), _c2 = new C();
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const frac = (x) => x - Math.floor(x);
export const hash2 = (a, b) => frac(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
export function mixHex(a, b, t) { _c.set(a); _c2.set(b); return _c.lerp(_c2, clamp(t)).getHex(); }
export function shade(h, f) { _c.set(h); _c.multiplyScalar(f); return _c.getHex(); }
export const v3 = (x, y, z) => new V3(x, y, z);
export const css = (h) => '#' + (h >>> 0).toString(16).padStart(6, '0');

// detail level for the hero being built: 0 full, 1 light (mini heroes, far rows). select.js sets it before build().
export const BUILD = { lod: 0, size: 0 };

// surface = [roughness, metalness, glow, kind]. Kinds pick the micro detail in the shader.
export const KIND = { smooth: 0, weave: 1, leather: 2, crystal: 3, hair: 4, skin: 5, gel: 6 };
export const MT = {
  gold: [0.27, 1, 0, 0], brass: [0.36, 1, 0, 0], steel: [0.3, 1, 0, 0], dark: [0.42, 0.85, 0, 0], enamel: [0.24, 0.15, 0, 0], paint: [0.34, 0.45, 0, 0],
  cloth: [0.7, 0, 0, 1], satin: [0.42, 0.05, 0, 1], leather: [0.55, 0, 0, 2], rubber: [0.62, 0, 0, 2], glow: [0.4, 0, 1, 0], crystal: [0.12, 0.05, 0.18, 3], hair: [0.42, 0, 0, 4], skin: [0.52, 0, 0, 5], paper: [0.82, 0, 0, 1], gel: [0.1, 0, 0, 6],
};

// ------------------------------------------------------------------ skinned geometry bag (indexed)
// add(geo, color, opts): color = hex | fn(x,y,z,nx,ny,nz); opts.w = bone name | fn(x,y,z,u) -> [[name,w],...]; opts.mt = surface
export class SBag {
  constructor(H, mt) { this.H = H; this.g = []; this.w = 'hips'; this.mt = mt || [0.5, 0, 0, 0]; }
  add(geo, col, o = {}) {
    const g = prepGeo(geo, col, o, this.mt), n = g.attributes.position.count, H = this.H;
    if (this.xf) g.applyMatrix4(this.xf);
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), w = o.w || this.w;
    const pos = g.attributes.position, up = g.attributes.uparam;
    for (let i = 0; i < n; i++) {
      if (typeof w === 'string') { si[i * 4] = H.idx[w]; sw[i * 4] = 1; continue; }
      const r = w(pos.getX(i), pos.getY(i), pos.getZ(i), up ? up.getX(i) : 0);
      let tot = 0; for (const p of r) tot += p[1];
      for (let k = 0; k < r.length && k < 4; k++) { si[i * 4 + k] = H.idx[r[k][0]]; sw[i * 4 + k] = tot > 0 ? r[k][1] / tot : (k === 0 ? 1 : 0); }
    }
    if (up) g.deleteAttribute('uparam');
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    this.g.push(g); return g;
  }
  count() { return this.g.reduce((n, g) => n + g.attributes.position.count, 0); }
  build() { return mergeGeometries(this.g, false); }
}
const KEEP = new Set(['position', 'normal', 'uparam', 'uv']);
function prepGeo(geo, col, o, mt0) {
  let g = o.flat && geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (!KEEP.has(k)) g.deleteAttribute(k);
  g.morphAttributes = {}; g.clearGroups();
  let m = o.m;
  if (!m && (o.p || o.r || o.s !== undefined)) {
    const s = o.s === undefined ? [1, 1, 1] : (typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s);
    const r = o.r || [0, 0, 0], p = o.p || [0, 0, 0];
    m = new M4().compose(v3(p[0], p[1], p[2]), new Q().setFromEuler(new E(r[0], r[1], r[2], o.ro || 'XYZ')), v3(s[0], s[1], s[2]));
  }
  if (m) { g.applyMatrix4(m); if (m.determinant() < 0 && g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } } }
  if (o.flat || !g.attributes.normal) g.computeVertexNormals();
  const pos = g.attributes.position, nor = g.attributes.normal, n = pos.count, arr = new Float32Array(n * 3), fn = typeof col === 'function';
  if (!g.index) { const ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; g.setIndex(new THREE.BufferAttribute(ix, 1)); }
  if (!fn) _c.set(col);
  for (let i = 0; i < n; i++) { if (fn) _c.set(col(pos.getX(i), pos.getY(i), pos.getZ(i), nor.getX(i), nor.getY(i), nor.getZ(i))); const a = o.ao ? o.ao(i) : 1; arr[i * 3] = _c.r * a; arr[i * 3 + 1] = _c.g * a; arr[i * 3 + 2] = _c.b * a; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (!(o.uv && g.attributes.uv)) { // box-mapped detail uv in the same scale as the atlas (about 1.17 units per metre)
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i)), x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); if (nz >= nx && nz >= ny) { uv[i * 2] = x; uv[i * 2 + 1] = y; } else if (nx >= ny) { uv[i * 2] = z; uv[i * 2 + 1] = y; } else { uv[i * 2] = x; uv[i * 2 + 1] = z; } }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  const mt = o.mt || mt0, am = new Float32Array(n * 4), mf = typeof mt === 'function';
  for (let i = 0; i < n; i++) { const q = mf ? mt(pos.getX(i), pos.getY(i), pos.getZ(i)) : mt; am[i * 4] = q[0]; am[i * 4 + 1] = q[1]; am[i * 4 + 2] = q[2]; am[i * 4 + 3] = q[3]; }
  g.setAttribute('aMat', new THREE.BufferAttribute(am, 4));
  return g;
}
// plain (unskinned) bag with the same add() signature
export class Bag {
  constructor(mt) { this.g = []; this.mt = mt || [0.5, 0, 0, 0]; }
  add(geo, col, o = {}) { const g = prepGeo(geo, col, o, this.mt); if (g.attributes.uparam) g.deleteAttribute('uparam'); this.g.push(g); return g; }
  build() { return mergeGeometries(this.g, false); }
}

// ------------------------------------------------------------------ primitives
function weld(g) { g.deleteAttribute('uv'); g.deleteAttribute('normal'); const w = mergeVertices(g, 1e-5); w.computeVertexNormals(); return w; }
const SMOOTH = new Map();
export function sphG(w = 12, h = 8) { if (BUILD.lod) { w = Math.max(5, Math.round(w * 0.65)); h = Math.max(4, Math.round(h * 0.7)); } const k = w + ':' + h; if (!SMOOTH.has(k)) SMOOTH.set(k, weld(new THREE.SphereGeometry(1, w, h))); return SMOOTH.get(k); }
export function sboxG(w, h, d, p = 4, seg = 10) { seg = Math.max(4, Math.round(seg * (BUILD.lod ? 0.5 : 0.8))); // superellipsoid rounded box
  const g = new THREE.SphereGeometry(1, seg, Math.max(4, seg >> 1)), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const f = 1 / Math.pow(Math.pow(Math.abs(x), p) + Math.pow(Math.abs(y), p) + Math.pow(Math.abs(z), p), 1 / p);
    pos.setXYZ(i, x * f * w / 2, y * f * h / 2, z * f * d / 2);
  }
  return weld(g);
}
export const blob = (bag, p, s, col, w = 12, h = 8, o = {}) => bag.add(sphG(w, h), col, { p, s, ...o });
export const torusG = (R, r, a = 6, b = 18) => (BUILD.lod ? new THREE.TorusGeometry(R, r, Math.max(3, a - 2), Math.max(6, Math.round(b * 0.6))) : new THREE.TorusGeometry(R, r, a, b));
export function limb(bag, a, b, ra, rb, col, o = {}) {
  const seg = o.seg || 8, d = new V3().subVectors(b, a), len = d.length();
  if (len < 1e-6) return;
  d.divideScalar(len);
  const m = new M4().compose(a.clone().add(b).multiplyScalar(0.5), new Q().setFromUnitVectors(UP, d), v3(1, 1, 1));
  bag.add(new THREE.CylinderGeometry(rb, ra, len, seg, 1, o.caps !== 'flat'), col, { ...o, m });
  if (o.caps !== 'flat' && o.caps !== 'none') { const sh = Math.max(3, seg >> 2) + 1; if (o.caps !== 'end') bag.add(sphG(seg, sh), col, { ...o, m: null, p: [a.x, a.y, a.z], s: ra, r: undefined }); bag.add(sphG(seg, sh), col, { ...o, m: null, p: [b.x, b.y, b.z], s: rb, r: undefined }); }
}
// tapered tube along a polyline. rfn(u) radius, flat = squash along the ref direction. Adds 'uparam' (0..1 along) and strand uv.
export function sweep(pts, rfn, rs = 6, flat = 1, o = {}) {
  const n = pts.length, R = typeof rfn === 'number' ? () => rfn : rfn;
  const F = frames(pts, o.ref);
  const pos = [], idx = [], up = [], uv = [];
  let len = 0;
  for (let i = 0; i < n; i++) {
    if (i) len += pts[i].distanceTo(pts[i - 1]);
    const u = i / (n - 1), r = R(u), tw = o.twist ? o.twist(u) : 0, ct = Math.cos(tw), st = Math.sin(tw);
    for (let k = 0; k < rs; k++) {
      const a = k / rs * TAU, cx = Math.cos(a) * r, cy = Math.sin(a) * r * (typeof flat === 'function' ? flat(u) : flat);
      const ux = cx * ct - cy * st, uy = cx * st + cy * ct, nn = F.N[i], bb = F.B[i];
      pos.push(pts[i].x + nn.x * ux + bb.x * uy, pts[i].y + nn.y * ux + bb.y * uy, pts[i].z + nn.z * ux + bb.z * uy); up.push(u);
      uv.push(Math.abs(2 * k / rs - 1), len);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < rs; k++) { const a = i * rs + k, b = i * rs + (k + 1) % rs, c = a + rs, d = b + rs; idx.push(a, b, c, b, d, c); }
  if (o.caps) for (const [i0, dir] of [[0, -1], [n - 1, 1]]) {
    const ci = pos.length / 3; pos.push(pts[i0].x, pts[i0].y, pts[i0].z); up.push(i0 / (n - 1)); uv.push(0.5, i0 ? len : 0);
    for (let k = 0; k < rs; k++) { const a = i0 * rs + k, b = i0 * rs + (k + 1) % rs; if (dir > 0) idx.push(ci, a, b); else idx.push(ci, b, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uparam', new THREE.Float32BufferAttribute(up, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
export function frames(pts, ref) {
  const n = pts.length, T = [], N = [], B = [];
  for (let i = 0; i < n; i++) T.push(new V3().subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize());
  const r0 = ref || (Math.abs(T[0].y) < 0.9 ? UP : v3(0, 0, 1));
  N.push(new V3().crossVectors(T[0], r0).normalize()); B.push(new V3().crossVectors(T[0], N[0]).normalize());
  for (let i = 1; i < n; i++) { const q = new Q().setFromUnitVectors(T[i - 1], T[i]); N.push(N[i - 1].clone().applyQuaternion(q)); B.push(B[i - 1].clone().applyQuaternion(q)); }
  return { T, N, B };
}
export function curvePts(pts, n, tension = 0.5) { return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', tension).getPoints(n); }
// grid of points (rows of V3) -> geometry; closed = wrap columns
export function gridG(rows, o = {}) {
  const R = rows.length, N = rows[0].length, pos = [], uv = [], up = [], idx = [];
  for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) { const p = rows[j][i]; pos.push(p.x, p.y, p.z); if (o.uvf) uv.push(...o.uvf(i / (N - 1), j / (R - 1))); else uv.push(i / (N - 1), j / (R - 1)); up.push(o.up ? o.up(j, i) : j / (R - 1)); }
  for (let j = 0; j < R - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; if (o.flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('uparam', new THREE.Float32BufferAttribute(up, 1)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// flat 2D shape (array of [x,y]) extruded thin with a bevel
export function plate(shape, depth, bevel = 0.003, holes) {
  const s = new THREE.Shape(shape.map(([x, y]) => new THREE.Vector2(x, y)));
  if (holes) for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 4 });
  g.translate(0, 0, -depth / 2); return g;
}
export function basis(x, y, z, p, s = [1, 1, 1]) { return new M4().makeBasis(x.clone().normalize().multiplyScalar(s[0]), y.clone().normalize().multiplyScalar(s[1]), z.clone().normalize().multiplyScalar(s[2])).setPosition(p); }
export function star5(r, ri = 0.45, n = 5) { const pts = []; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU, rr = i % 2 ? r * ri : r; pts.push([Math.sin(a) * rr, Math.cos(a) * rr]); } return pts; }

// ------------------------------------------------------------------ dynamic ribbon (thick strip), allocation-free updates
export class Thick {
  constructor(rows, K, mat) {
    this.n = rows; this.K = K;
    const nv = rows * K, idx = [];
    this.pos = new Float32Array(nv * 3); this.nor = new Float32Array(nv * 3);
    this.colA = new THREE.BufferAttribute(new Float32Array(nv * 3), 3);
    for (let j = 0; j < rows - 1; j++) for (let k = 0; k < K; k++) { const a = j * K + k, b = j * K + (k + 1) % K, c = a + K, d = b + K; idx.push(a, c, b, b, c, d); }
    this.geo = new THREE.BufferGeometry();
    this.posA = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.norA = new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.posA); this.geo.setAttribute('normal', this.norA); this.geo.setAttribute('color', this.colA);
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.frustumCulled = false;
    this.P = Array.from({ length: rows }, () => new V3()); this.T = Array.from({ length: rows }, () => new V3());
    this._a = new V3(); this._b = new V3(); this._s = new V3(); this._n = new V3();
  }
  setColors(fn) { const a = this.colA.array, K = this.K; for (let j = 0; j < this.n; j++) for (let k = 0; k < K; k++) { _c.set(fn(j / (this.n - 1), Math.cos(k / K * TAU))); const i = (j * K + k) * 3; a[i] = _c.r; a[i + 1] = _c.g; a[i + 2] = _c.b; } this.colA.needsUpdate = true; }
  update(pathFn, wFn, thFn, twFn, t) {
    const n = this.n, K = this.K, P = this.P, T = this.T, a = this._a, b = this._b, s = this._s, nn = this._n;
    for (let j = 0; j < n; j++) pathFn(j / (n - 1), t, P[j]);
    for (let j = 0; j < n; j++) T[j].subVectors(P[Math.min(n - 1, j + 1)], P[Math.max(0, j - 1)]).normalize();
    for (let j = 0; j < n; j++) {
      const u = j / (n - 1), Tn = T[j];
      a.crossVectors(Tn, UP); if (a.lengthSq() < 1e-4) a.set(1, 0, 0); a.normalize();
      b.crossVectors(Tn, a);
      const tw = twFn(u, t), w = Math.max(wFn(u), 0.002), th = Math.max(thFn(u), 0.002);
      s.copy(a).multiplyScalar(Math.cos(tw)).addScaledVector(b, Math.sin(tw));
      nn.crossVectors(s, Tn).normalize();
      const p = P[j];
      for (let k = 0; k < K; k++) {
        const ang = k / K * TAU, cs = Math.cos(ang), sn = Math.sin(ang), i = (j * K + k) * 3;
        this.pos[i] = p.x + s.x * w * cs + nn.x * th * sn; this.pos[i + 1] = p.y + s.y * w * cs + nn.y * th * sn; this.pos[i + 2] = p.z + s.z * w * cs + nn.z * th * sn;
        const nx = s.x * cs * th + nn.x * sn * w, ny = s.y * cs * th + nn.y * sn * w, nz = s.z * cs * th + nn.z * sn * w, l = Math.hypot(nx, ny, nz) || 1;
        this.nor[i] = nx / l; this.nor[i + 1] = ny / l; this.nor[i + 2] = nz / l;
      }
    }
    this.posA.needsUpdate = true; this.norA.needsUpdate = true;
  }
}

const BAG_MT = { cape: MT.cloth, head: MT.skin, suit: MT.paint };
// ------------------------------------------------------------------ skeleton
// Rest pose: relaxed A-pose, feet at y=0, facing +Z. Hero's left = +X.
function restJoints(P) {
  const sw = P.sw, hw = P.hw, s = (x, side) => x * side;
  const J = {
    hips: v3(0, 0.95, 0), spine: v3(0, 1.08, 0), chest: v3(0, 1.24, 0), neck: v3(0, 1.47, -0.008), head: v3(0, 1.555, 0.0),
  };
  for (const side of [1, -1]) {
    const L = side > 0 ? 'L' : 'R';
    J['clav' + L] = v3(s(0.035, side), 1.43, -0.012);
    J['arm' + L] = v3(s(sw, side), 1.425, -0.016);
    J['fore' + L] = v3(s(sw + 0.058 * P.armOut, side), 1.425 - 0.285 * P.arm, -0.03);
    J['hand' + L] = v3(s(sw + 0.1 * P.armOut, side), 1.425 - 0.535 * P.arm, -0.012);
    J['thigh' + L] = v3(s(hw, side), 0.93, 0.0);
    J['shin' + L] = v3(s(hw + 0.008, side), 0.505, 0.022);
    J['foot' + L] = v3(s(hw + 0.014, side), 0.088, -0.012);
  }
  return J;
}
const PARENT = { hips: 'root', spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', clavL: 'chest', armL: 'clavL', foreL: 'armL', handL: 'foreL', clavR: 'chest', armR: 'clavR', foreR: 'armR', handR: 'foreR', thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR' };

export function makeHero(P0 = {}) {
  const P = { scale: 1, sw: 0.19, hw: 0.092, arm: 1, armOut: 1, build: 'm', mus: 1, ...P0 };
  const group = new THREE.Group(), root = new THREE.Group(); group.add(root);
  const J = restJoints(P);
  const names = ['root', ...Object.keys(PARENT)], bones = {}, idx = {}, rest = {};
  const rootBone = new THREE.Bone(); rootBone.name = 'root'; bones.root = rootBone; root.add(rootBone); rest.root = v3(0, 0, 0);
  for (const n of Object.keys(PARENT)) { const b = new THREE.Bone(); b.name = n; bones[n] = b; rest[n] = J[n]; }
  for (const n of Object.keys(PARENT)) { const p = PARENT[n]; bones[p].add(bones[n]); bones[n].position.copy(J[n]).sub(rest[p]); }
  names.forEach((n, i) => { idx[n] = i; });
  const H = { P, J, group, root, bones, idx, rest, names, parent: { ...PARENT }, chains: {}, bags: {}, meshes: {}, poses: {}, mats: {} };
  H.addBone = (name, parent, abs) => { const b = new THREE.Bone(); b.name = name; bones[name] = b; rest[name] = abs.clone(); bones[parent].add(b); b.position.copy(abs).sub(rest[parent]); H.parent[name] = parent; idx[name] = names.length; names.push(name); return b; };
  // chain of bones (cape, hair, tails): pts absolute rest positions; returns bone names
  H.addChain = (key, parent, pts) => { const out = []; let p = parent; pts.forEach((pt, i) => { const n = key + i; H.addBone(n, p, pt); out.push(n); p = n; }); H.chains[key] = { names: out, pts: pts.map((x) => x.clone()) }; return out; };
  H.bag = (key) => (H.bags[key] = H.bags[key] || new SBag(H, BAG_MT[key]));
  return H;
}
// weights along a chain by rest position projected on the chain polyline (piecewise), with optional parent blend at the top
export function chainWeight(H, key, topBone, topBlend = 0.25) {
  const ch = H.chains[key], pts = ch.pts, n = pts.length, tmp = new V3(), seg = new V3();
  // cumulative arc length
  const L = [0]; for (let i = 1; i < n; i++) L.push(L[i - 1] + pts[i].distanceTo(pts[i - 1]));
  return (x, y, z) => {
    tmp.set(x, y, z);
    let best = 1e9, bs = 0;
    for (let i = 0; i < n - 1; i++) { seg.subVectors(pts[i + 1], pts[i]); const t = clamp(seg.dot(tmp.clone().sub(pts[i])) / seg.lengthSq()); const d = tmp.distanceTo(pts[i].clone().addScaledVector(seg, t)); if (d < best) { best = d; bs = L[i] + t * (L[i + 1] - L[i]); } }
    const f = bs / L[n - 1] * (n - 1), i0 = Math.min(n - 2, Math.floor(f)), t = f - i0;
    const r = [[ch.names[i0], 1 - t], [ch.names[i0 + 1], t]];
    if (topBone && bs < topBlend * L[n - 1] / (n - 1)) { const k = 1 - bs / (topBlend * L[n - 1] / (n - 1)); r[0][1] *= 1 - k * 0.6; r.push([topBone, k * 0.6]); }
    return r;
  };
}

// ------------------------------------------------------------------ hero material (one shader for skin, cloth, leather, metal, crystal, hair)
export const stdMat = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.05, ...o });
function dataTex(a, S, srgb) {
  const t = new THREE.DataTexture(a, S, S, THREE.RGBAFormat); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
let DET = null; // shared micro detail: A = knit normal (RG) + leather normal (BA); B = grunge, scratches, strands, knit cavity
function detail() {
  if (DET) return DET;
  const S = 256, N = S * S, knit = new Float32Array(N), lea = new Float32Array(N), A = new Uint8Array(N * 4), B = new Uint8Array(N * 4);
  const pt = []; for (let i = 0; i < 420; i++) pt.push([hash2(i, 1.7) * S, hash2(i, 9.1) * S]);
  const cell = new Map(), G = 16; pt.forEach((p, i) => { const k = Math.floor(p[0] / G) + ',' + Math.floor(p[1] / G); (cell.get(k) || cell.set(k, []).get(k)).push(i); });
  const vn = (x, y, f, s) => { const p = f, X = x / S * f, Y = y / S * f, xi = Math.floor(X), yi = Math.floor(Y), u = X - xi, v = Y - yi, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), h = (a, b) => hash2(((a % p) + p) % p + s, ((b % p) + p) % p + s * 3.1); return lerp(lerp(h(xi, yi), h(xi + 1, yi), su), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), su), sv); };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    // raised hexagon mesh, 8 x 8 cells per tile
    const c = S / 8, hx = x / c, hy = y / c * 1; let best = 9, sec = 9;
    for (let r = -1; r <= 1; r++) { const row = Math.floor(hy) + r, off = (((row % 2) + 2) % 2) * 0.5; for (let q = -1; q <= 1; q++) { const cx = Math.floor(hx - off) + q + 0.5 + off, dx = hx - cx, dy = hy - row - 0.5, d = Math.hypot(dx, dy); if (d < best) { sec = best; best = d; } else if (d < sec) sec = d; } }
    knit[i] = sstep(0.02, 0.2, sec - best);
    let b1 = 1e9, b2 = 1e9; const gx = Math.floor(x / G), gy = Math.floor(y / G), W = S / G;
    for (let r = -1; r <= 1; r++) for (let q = -1; q <= 1; q++) { const l = cell.get(((gx + q + W) % W) + ',' + ((gy + r + W) % W)); if (l) for (const k of l) { let dx = Math.abs(x - pt[k][0]), dy = Math.abs(y - pt[k][1]); if (dx > S / 2) dx = S - dx; if (dy > S / 2) dy = S - dy; const d = Math.hypot(dx, dy); if (d < b1) { b2 = b1; b1 = d; } else if (d < b2) b2 = d; } }
    lea[i] = sstep(0, 5, b2 - b1);
    const gr = 0.5 * vn(x, y, 5, 1) + 0.3 * vn(x, y, 13, 2) + 0.2 * vn(x, y, 37, 3);
    B[i * 4] = clamp((gr - 0.2) * 1.6) * 255;
    B[i * 4 + 2] = (0.55 * vn(x, y * 0.03125, 64, 5) + 0.45 * vn(x, y * 0.0625, 128, 6)) * 255; // strands run along v
    B[i * 4 + 3] = knit[i] * 255;
  }
  for (let s = 0; s < 90; s++) { let x = hash2(s, 3) * S, y = hash2(s, 5) * S; const a = hash2(s, 7) * TAU, l = 8 + hash2(s, 11) * 46; for (let k = 0; k < l; k++) { const j = ((((y | 0) % S) + S) % S) * S + ((((x | 0) % S) + S) % S); B[j * 4 + 1] = 90 + 165 * hash2(s, 13); x += Math.cos(a); y += Math.sin(a); } }
  const at = (h, x, y) => h[((y + S) % S) * S + ((x + S) % S)], e = (v) => clamp(v * 0.5 + 0.5) * 255;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; A[i] = e((at(knit, x - 1, y) - at(knit, x + 1, y)) * 1.6); A[i + 1] = e((at(knit, x, y - 1) - at(knit, x, y + 1)) * 1.6); A[i + 2] = e((at(lea, x - 1, y) - at(lea, x + 1, y)) * 1.3); A[i + 3] = e((at(lea, x, y - 1) - at(lea, x, y + 1)) * 1.3); }
  return (DET = { A: dataTex(A, S, false), B: dataTex(B, S, false) });
}
let BLANK = null;
const blank = () => BLANK || (BLANK = { c: dataTex(new Uint8Array([255, 255, 255, 0]), 1, true), n: dataTex(new Uint8Array([128, 128, 128, 0]), 1, false) });
export function heroMat(atlas, o = {}) {
  const { sheen = 0x9fb4e0, sheenAmt = 0.16, knit = 1, glow = 1, vert, ...rest } = o, D = detail(), b = blank();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...rest });
  const U = { hC: { value: atlas ? atlas.c : b.c }, hN: { value: atlas ? atlas.n : b.n }, hDA: { value: D.A }, hDB: { value: D.B }, uGlow: { value: glow }, uSheen: { value: new C(sheen).multiplyScalar(sheenAmt) }, uKnit: { value: knit }, uLit: { value: 1 } };
  m.userData.U = U; m.userData.matLocked = true;
  if (vert) Object.assign(U, vert.uniforms);
  m.customProgramCacheKey = () => 'ccHero2' + (vert ? vert.key : '');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat; varying vec4 vM; varying vec2 vHU;\n' + (vert ? vert.pars : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvM = aMat; vHU = uv;');
    if (vert) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', vert.code + '\n#include <project_vertex>');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vM; varying vec2 vHU; uniform sampler2D hC, hN, hDA, hDB; uniform float uGlow, uKnit, uLit; uniform vec3 uSheen;
vec3 hPert(vec3 N, vec3 P, vec2 uv, vec2 n) {
  vec3 q0 = dFdx(P), q1 = dFdy(P); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, N), b = cross(N, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
  float d = max(dot(T, T), dot(B, B)); return (T * n.x + B * n.y) * (d == 0. ? 0. : inversesqrt(d));
}`)
      .replace('#include <map_fragment>', `
float hk = floor(vM.w + .5), hT = step(9.5, hk); hk -= 10. * hT;
vec4 tC = texture2D(hC, vHU), tN = texture2D(hN, vHU);
float hSk = hT * step(.05, tN.w) * step(tN.w, .17), hLe = hT * step(.17, tN.w) * step(tN.w, .34);
float hMetal = mix(vM.y, tN.w * (1. - hSk) * (1. - hLe), hT), hCloth = 1. - smoothstep(.2, .6, hMetal);
float kW = hCloth * step(abs(hk - 1.), .5) * (1. - hSk) * (1. - hLe), kL = max(hLe, hCloth * step(abs(hk - 2.), .5) * (1. - hSk)), kX = step(abs(hk - 3.), .5), kG = step(abs(hk - 6.), .5), kH = step(abs(hk - 4.), .5), kS = max(hSk, step(abs(hk - 5.), .5));
vec4 dA = texture2D(hDA, vHU * mix(26., 11., kL)), dB = texture2D(hDB, vHU * vec2(7.)), dK = texture2D(hDB, vHU * 26.), dH = texture2D(hDB, vec2(vHU.x * .5 + floor(vM.x * 50.) * .13, vHU.y * .6));
diffuseColor.rgb *= mix(vec3(1.), tC.rgb, hT);
diffuseColor.rgb *= 1. - kW * uKnit * .3 * (1. - dK.a);
diffuseColor.rgb *= mix(1., .86 + .28 * dB.r, (1. - kS) * (1. - kH) * (1. - .7 * hMetal));
diffuseColor.rgb *= mix(1., .45 + 1.1 * dH.b, kH);
float hScr = dB.g * (1. - hCloth);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(vM.x, tN.z, hT) * mix(1., .72 + .6 * dB.r, 1. - kS) - hScr * .1 + kH * .25 * (dH.b - .5), .05, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = hMetal;')
      .replace('#include <normal_fragment_maps>', `{
  vec3 P = -vViewPosition, d = vec3(0.);
  if (hT > .5) d += hPert(normal, P, vHU, (tN.xy * 2. - 1.) * 1.6) * faceDirection;
  d += hPert(normal, P, vHU, kW * uKnit * .55 * (dA.xy * 2. - 1.) + kL * .5 * (dA.zw * 2. - 1.) + kH * vec2((dH.b - .5) * 1.1, 0.)) * faceDirection;
  normal = normalize(normal + d);
}`)
      .replace('#include <opaque_fragment>', 'outgoingLight *= uLit;\n#include <opaque_fragment>')
      .replace('#include <emissivemap_fragment>', `{
  float nv = clamp(dot(normal, normalize(vViewPosition)), 0., 1.), fr = pow(1. - nv, 3.);
  totalEmissiveRadiance += diffuseColor.rgb * mix(vM.z, tC.a, hT) * uGlow;
  totalEmissiveRadiance += diffuseColor.rgb * hMetal * vec3(.24, .2, .18);
  totalEmissiveRadiance += uSheen * fr * (kW + .5 * kL) + diffuseColor.rgb * (vec3(.32, .1, .06) * fr + vec3(.2, .09, .035)) * kS;
  if (kG > .5) { float gf = pow(1. - nv, 1.6); totalEmissiveRadiance += diffuseColor.rgb * (.06 + .5 * gf); diffuseColor.a *= mix(.66, .98, gf); }
  if (kX > .5) { vec3 rv = refract(-normalize(vViewPosition), normal, .72); float f = fract(dot(rv, vec3(3.1, 4.7, 2.3)) + dB.r * .35); totalEmissiveRadiance += diffuseColor.rgb * (smoothstep(.62, 1., f) * .3 + fr * .45); }
}
#include <emissivemap_fragment>`);
  };
  return m;
}

// ------------------------------------------------------------------ sculpted body: smooth union of muscles, sampled by rings
// prim: [0,cx,cy,cz,rx,ry,rz,k,cos,sin] ellipsoid (tilted in xy) | [1,ax,ay,az,bx,by,bz,ra,rb,k] tapered capsule
export const EP = (x, y, z, rx, ry, rz, k = 0.02, tilt = 0) => [0, x, y, z, rx, ry, rz, k, Math.cos(tilt), Math.sin(tilt)];
export const CP = (a, b, ra, rb, k = 0.02) => [1, a.x, a.y, a.z, b.x, b.y, b.z, ra, rb, k];
function sdf(L, x, y, z) {
  let d = 1e3;
  for (let i = 0; i < L.length; i++) {
    const p = L[i]; let e, k;
    if (p[0] === 0) {
      const dx = x - p[1], dy = y - p[2], qx = (dx * p[8] + dy * p[9]), qy = (-dx * p[9] + dy * p[8]), qz = z - p[3];
      const a = qx / p[4], b = qy / p[5], c = qz / p[6], k0 = Math.sqrt(a * a + b * b + c * c);
      if (k0 < 1e-5) e = -Math.min(p[4], p[5], p[6]); else { const u = a / p[4], v = b / p[5], w = c / p[6]; e = k0 * (k0 - 1) / Math.sqrt(u * u + v * v + w * w); }
      k = p[7];
    } else {
      const bx = p[4] - p[1], by = p[5] - p[2], bz = p[6] - p[3], px = x - p[1], py = y - p[2], pz = z - p[3];
      const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)), qx = px - bx * t, qy = py - by * t, qz = pz - bz * t;
      e = Math.sqrt(qx * qx + qy * qy + qz * qz) - (p[7] + (p[8] - p[7]) * t); k = p[9];
    }
    const h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25;
  }
  return d;
}
export function musclePrims(H) {
  const P = H.P, J = H.J, b = P.mus - 1, wx = clamp(P.sw / (P.build === 'f' ? 0.17 : 0.19), 0.9, 1.35), f = P.build === 'f', sw = P.sw, S = J.armL, El = J.foreL, W = J.handL, K = J.shinL, A = J.footL;
  const ml = (a, c, t, x = 0, z = 0) => a.clone().lerp(c, t).add(v3(x, 0, z)), at = (p, ...r) => EP(p.x, p.y, p.z, ...r);
  const T = f ? [
    EP(0, 1.245, -0.006, 0.114, 0.195, 0.085, 0.03), EP(0, 1.07, 0, 0.094, 0.17, 0.074, 0.05), EP(0, 0.92, -0.004, 0.142, 0.105, 0.094, 0.05),
    EP(0.062, 1.292, 0.062, 0.06, 0.054, 0.044, 0.028), EP(0.1, 1.23, -0.03, 0.036, 0.12, 0.048, 0.04, -0.15), CP(v3(0.085, 1.33, 0.036), v3(sw + 0.002, 1.37, 0.008), 0.028, 0.025, 0.025), CP(v3(0.1, 1.3, -0.04), v3(sw + 0.002, 1.36, -0.028), 0.028, 0.025, 0.03),
    CP(v3(0.012, 1.505, -0.022), v3(sw - 0.02, 1.44, -0.016), 0.026, 0.028, 0.04), CP(v3(0.02, 1.425, 0.026), v3(sw - 0.03, 1.435, 0), 0.025, 0.026, 0.04),
    EP(0.075, 1.33, -0.06, 0.055, 0.07, 0.028, 0.03), EP(0.068, 0.895, -0.058, 0.078, 0.082, 0.064, 0.03), EP(0.088, 0.99, 0.006, 0.05, 0.08, 0.062, 0.04),
    CP(v3(0.026, 1.0, -0.066), v3(0.03, 1.24, -0.074), 0.024, 0.026, 0.02), CP(v3(0, 1.42, -0.016), v3(0, 1.62, 0.0), 0.047, 0.043, 0.03),
  ] : [
    EP(0, 1.245, -0.008, 0.134 * wx, 0.2, 0.094 + 0.03 * b, 0.03), EP(0, 1.06, 0, (0.112 + 0.012 * b) * (P.waist || 1), 0.17, 0.082, 0.05), EP(0, 0.922, -0.004, 0.136, 0.1, 0.094, 0.05),
    EP(0.07 * wx, 1.322, 0.07 + 0.026 * b, 0.079 * wx, 0.056 + 0.014 * b, 0.036 + 0.02 * b, 0.016, 0.2), CP(v3(0.1 * wx, 1.335, 0.04 + 0.02 * b), v3(sw + 0.004, 1.375, 0.012), 0.034 + 0.016 * b, 0.03 + 0.014 * b, 0.025), CP(v3(0.12 * wx, 1.3, -0.045), v3(sw + 0.006, 1.365, -0.03), 0.034 + 0.014 * b, 0.03 + 0.012 * b, 0.03),
    EP(0.118 * wx, 1.235, -0.03, 0.046 * wx + 0.012 * b, 0.135, 0.055 + 0.016 * b, 0.04, -0.2),
    CP(v3(0.014, 1.52, -0.028), v3(sw - 0.02, 1.447, -0.018), 0.036 + 0.02 * b, 0.034 + 0.012 * b, 0.04), CP(v3(0.02, 1.43, 0.03), v3(sw - 0.03, 1.44, 0), 0.028 + 0.012 * b, 0.028 + 0.012 * b, 0.04),
    EP(0.085 * wx, 1.335, -0.068 - 0.016 * b, 0.066 * wx, 0.075, 0.032 + 0.01 * b, 0.03), EP(0.066, 0.895, -0.056, 0.074, 0.08, 0.06, 0.03), EP(0.092, 1.02, 0.008, 0.042, 0.085, 0.062, 0.03),
    ...[1.185, 1.122, 1.06].map((y) => EP(0.034, y, 0.078, 0.031, 0.027, 0.02 + 0.006 * b, 0.012)), EP(0.028, 0.985, 0.074, 0.03, 0.05, 0.02, 0.02),
    CP(v3(0.03, 1.0, -0.074), v3(0.036, 1.26, -0.08 - 0.01 * b), 0.028, 0.032 + 0.01 * b, 0.02), CP(v3(0, 1.42, -0.018), v3(0, 1.62, 0.0), 0.061 + 0.028 * b, 0.055 + 0.02 * b, 0.03),
  ];
  const g = f ? 0.83 : 1, q = (x) => x * g;
  const AR = [
    at(ml(S, El, 0.08, q(0.012 + 0.01 * b)), q(0.053 + 0.036 * b), q(0.086 + 0.018 * b), q(0.061 + 0.036 * b), 0.03, 0.2), CP(S, El, q(0.041 + 0.03 * b), q(0.035 + 0.018 * b), 0.02),
    at(ml(S, El, 0.57, 0, 0.016 + 0.012 * b), q(0.034 + 0.036 * b), 0.078, q(0.034 + 0.042 * b), 0.014, 0.2), at(ml(S, El, 0.47, 0.004, -0.016 - 0.006 * b), q(0.034 + 0.034 * b), 0.09, q(0.035 + 0.036 * b), 0.014, 0.2),
    CP(El, W, q(0.035 + 0.02 * b), q(0.026 + 0.012 * b), 0.02), at(ml(El, W, 0.24, 0.008, 0.006), q(0.037 + 0.034 * b), 0.082, q(0.039 + 0.03 * b), 0.02, 0.16), at(ml(El, W, 0.3, -0.008, -0.004), q(0.03 + 0.024 * b), 0.08, q(0.032 + 0.022 * b), 0.02, 0.16),
  ];
  const Hp = J.thighL.clone().add(v3(0, 0.05, -0.006)), h = f ? 0.95 : 1, r = (x) => x * h, bl = b;
  const LG = [
    CP(Hp, K, r(0.077 + 0.016 * bl), r(0.05 + 0.008 * bl), 0.02), at(ml(Hp, K, 0.45, 0.022, 0.014), r(0.051 + 0.034 * bl), 0.15, r(0.056 + 0.032 * bl), 0.02), at(ml(Hp, K, 0.42, -0.004, 0.032), r(0.05 + 0.026 * bl), 0.16, r(0.045 + 0.034 * bl), 0.016),
    at(ml(Hp, K, 0.83, -0.023, 0.018), r(0.03 + 0.01 * bl), 0.055, r(0.034 + 0.01 * bl), 0.015), at(ml(Hp, K, 0.2, -0.028, -0.01), r(0.045), 0.12, r(0.06), 0.03), at(ml(Hp, K, 0.5, 0, -0.03), r(0.052 + 0.014 * bl), 0.15, r(0.045 + 0.018 * bl), 0.025),
    at(ml(K, K, 0, 0, 0.02), 0.036, 0.042, 0.033, 0.016), CP(K, A, r(0.041), r(0.033), 0.02), at(ml(K, A, 0.28, -0.014, -0.022), r(0.041 + 0.024 * bl), 0.095, r(0.044 + 0.026 * bl), 0.02), at(ml(K, A, 0.25, 0.016, -0.016), r(0.037 + 0.02 * bl), 0.09, r(0.041 + 0.02 * bl), 0.02),
  ];
  return { T, A: AR, L: LG, Hp };
}
// march inward from rmax to the first surface (stays right when the axis itself runs outside the body, as at the throat)
function march(L, o, d, rmax) {
  let r = rmax, f = sdf(L, o.x + d.x * r, o.y + d.y * r, o.z + d.z * r), pr = r, pf = f;
  if (f <= 0) return rmax;
  for (let i = 0; i < 40 && f > 0; i++) { pr = r; pf = f; r -= Math.max(f * 0.85, 0.0018); if (r <= 0) return 0; f = sdf(L, o.x + d.x * r, o.y + d.y * r, o.z + d.z * r); }
  for (let i = 0; i < 2; i++) { const m = pr + (r - pr) * (pf / (pf - f || 1)), fm = sdf(L, o.x + d.x * m, o.y + d.y * m, o.z + d.z * m); if (fm > 0) { pr = m; pf = fm; } else { r = m; f = fm; } }
  return pr + (r - pr) * (pf / (pf - f || 1));
}
const angOf = (i, n) => { const t = i / n * 2 - 1; return PI * t - 0.2 * Math.sin(TAU * t); }; // finer columns at the front and back
const ATLAS = { T: [0, 0, 1, 0.5], L: [0, 0.5, 0.36, 0.5], A: [0.36, 0.5, 0.25, 0.5], H: [0.61, 0.5, 0.39, 0.36], E: [0.61, 0.86, 0.14, 0.14] };
const TY1 = 1.6, TY0 = 0.8;
const uvT = (y, a) => [0.5 + a / TAU, (TY1 - y) / (TY1 - TY0) * 0.5];
const uvLimb = (R) => (u, a) => [R[0] + R[2] * (0.5 + a / TAU * 0.97), R[1] + R[3] * (0.01 + 0.98 * u)];
const uvA = uvLimb(ATLAS.A), uvL = uvLimb(ATLAS.L);

// look: { glove, palm, sole, boot, toe, curl, handScale, bodyKind, gloveMt, bootMt, soleH, bootW, noHands, noFeet }
export function buildBody(H, look) {
  const J = H.J, B = H.bag('suit'), lite = BUILD.lod > 0, PR = H.P.prims ? H.P.prims(H) : musclePrims(H), sw = H.P.sw;
  H.look = look; const bodyK = [1, 1, 0, 10 + (look.bodyKind ?? KIND.weave)];
  H.surf = {};
  const e = 0.003, nrm = (L, p, out) => { const d0 = sdf(L, p.x, p.y, p.z); return out.set(sdf(L, p.x + e, p.y, p.z) - d0, sdf(L, p.x, p.y + e, p.z) - d0, sdf(L, p.x, p.y, p.z + e) - d0).normalize(); };
  const occ = (L, p, n) => { let o = 0; for (const [h, w] of [[0.025, 9], [0.06, 4.5]]) o += Math.max(0, h - sdf(L, p.x + n.x * h, p.y + n.y * h, p.z + n.z * h)) * w; return clamp(1 - o, 0.35, 1); };
  // ---- torso (right half mirrored)
  const low = [...PR.T, ...PR.L.slice(0, 6)], high = [...PR.T, ...PR.A.slice(0, 4)], all = [...low, ...PR.A.slice(0, 4)], ys = [];
  const st = lite ? 0.06 : 0.041, st2 = lite ? 0.02 : 0.014;
  for (let y = 0.8; y < 1.37; y += st) ys.push(y); for (let y = 1.37; y < 1.5; y += st2) ys.push(y); ys.push(1.51, 1.55, 1.6);
  const n2 = lite ? 9 : 14, rowsP = [], rowsN = [], o = new V3(), d = new V3(), armPlane = (x, y) => (x - (sw - 0.045)) + (y - 1.4) * 0.12, legPlane = (x, y) => (0.838 + 0.42 * Math.max(0, x - 0.01)) - y;
  for (const y of ys) {
    const rp = [], rn = [];
    for (let i = 0; i <= n2; i++) {
      const a = angOf(n2 + i, n2 * 2); o.set(0, y, y > 1.5 ? -0.008 : -0.004); d.set(Math.sin(a) * 1.3, 0, Math.cos(a)).normalize();
      if (y < 0.83) o.x = 0.0;
      const up = y > 1.3, L = up ? high : low, lim = d.x > 0.05 ? Math.min(0.4, (up ? sw - 0.004 : sw + 0.02) / d.x) : 0.4, p = new V3().copy(o).addScaledVector(d, march(L, o, d, lim)), n = nrm(L, p, new V3());
      rp.push(p); rn.push(n);
    }
    rowsP.push(rp); rowsN.push(rn);
  }
  for (let q = 0; q < 5; q++) { const src = rowsP.map((r) => r.map((p) => p.clone())); for (let j = 1; j < ys.length - 1; j++) { const e = sstep(1.16, 1.24, ys[j]) * (1 - sstep(1.47, 1.5, ys[j])); if (e > 0) for (let i = 0; i <= n2; i++) { const a = src[j - 1][i], b = src[j + 1][i], p = rowsP[j][i]; p.x = lerp(p.x, (a.x + b.x) / 2, 0.5 * e); p.z = lerp(p.z, (a.z + b.z) / 2, 0.5 * e); } } }
  H.surf.torso = { v: ys, P: rowsP, N: rowsN, half: true, ang: Array.from({ length: n2 + 1 }, (_, i) => angOf(n2 + i, n2 * 2)) };
  const mk = (rows, L, uvf, vs, sink, wfn, side, mirror) => { // rows of {p,n,a}
    const NR = rows.length, NC = rows[0].length, n = NR * NC, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), up = new Float32Array(n), ao = new Float32Array(n), idx = [];
    for (let j = 0; j < NR; j++) for (let i = 0; i < NC; i++) { const q = rows[j][i], k = j * NC + i, s = sink(q.p), x = q.p.x - q.n.x * s, y = q.p.y - q.n.y * s, z = q.p.z - q.n.z * s; pos[k * 3] = x * side; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z; nor[k * 3] = q.n.x * side; nor[k * 3 + 1] = q.n.y; nor[k * 3 + 2] = q.n.z; const t = uvf(vs[j], q.a); uv[k * 2] = t[0]; uv[k * 2 + 1] = t[1]; up[k] = vs[j]; ao[k] = q.o; }
    for (let j = 0; j < NR - 1; j++) for (let i = 0; i < NC - 1; i++) { const a = j * NC + i, b = a + 1, c = a + NC, e2 = c + 1; idx.push(a, b, c, b, e2, c); }
    // orient by comparing one face with its normal
    let s = 0; const va = new V3(), vb = new V3(), vc = new V3(), vn = new V3(); for (let t = 0; t < idx.length; t += 33) { const k = t - (t % 3); va.fromArray(pos, idx[k] * 3); vb.fromArray(pos, idx[k + 1] * 3); vc.fromArray(pos, idx[k + 2] * 3); vn.fromArray(nor, idx[k] * 3); s += vb.sub(va).cross(vc.sub(va)).dot(vn); }
    if (s < 0) for (let t = 0; t < idx.length; t += 3) { const q = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = q; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('uparam', new THREE.BufferAttribute(up, 1)); g.setIndex(idx);
    B.add(g, 0xffffff, { uv: true, mt: bodyK, w: wfn, ao: (i) => ao[i] });
  };
  const wTorso = (x, y, z) => {
    const ax = Math.abs(x), s = x > 0 ? 'L' : 'R', a = sstep(0.95, 1.06, y), b = sstep(1.13, 1.24, y), nk = sstep(1.47, 1.53, y), hd = sstep(1.54, 1.6, y);
    const cl = sstep(0.09, sw - 0.02, ax) * sstep(1.33, 1.43, y) * 0.6 * (1 - nk), th = (1 - sstep(0.83, 0.9, y)) * sstep(0.02, 0.09, ax) * 0.7;
    const r = [['hips', (1 - a) * (1 - th)], ['spine', a * (1 - b)], ['chest', b * (1 - cl) * (1 - nk)], ['clav' + s, b * cl], ['thigh' + s, th], ['neck', nk * (1 - hd)], ['head', nk * hd]].filter((q) => q[1] > 0.002);
    return r.sort((p, q) => q[1] - p[1]).slice(0, 4);
  };
  H.wTorso = wTorso;
  const full = rowsP.map((rp, j) => { const r = []; const occR = rp.map((p, i) => occ(all, p, rowsN[j][i])); for (let i = -n2; i <= n2; i++) { const k = Math.abs(i), p = rp[k].clone(), n = rowsN[j][k].clone(); if (i < 0) { p.x *= -1; n.x *= -1; } r.push({ p, n, a: i < 0 ? -H.surf.torso.ang[k] : H.surf.torso.ang[k], o: occR[k] }); } return r; });
  mk(full, all, uvT, ys, (p) => Math.max(0, -Math.min(0, clamp(-armPlane(Math.abs(p.x), p.y) * 0.3, -0.014, 0)) * (p.y > 1.2 ? 1 : 0)) + clamp(legPlane(Math.abs(p.x), p.y) * 0.4, 0, 0.016), wTorso, 1);
  // ---- limbs
  const limbGrid = (key, L, pts, nu, na, near, rmax, uvf, sink, wf) => {
    const F0 = [], us = []; for (let j = 0; j <= nu; j++) us.push(j / nu);
    const n = pts.length - 1, ax = us.map((u) => { const f = u * n, i = Math.min(n - 1, Math.floor(f)); return pts[i].clone().lerp(pts[i + 1], f - i); });
    const Pp = [], Nn = [], ang = []; for (let i = 0; i <= na; i++) ang.push(-PI + i / na * TAU);
    for (let j = 0; j <= nu; j++) {
      const T = ax[Math.min(nu, j + 1)].clone().sub(ax[Math.max(0, j - 1)]).normalize(), O = v3(1, 0, 0).addScaledVector(T, -T.x).normalize(), Fv = new V3().crossVectors(T, O); if (Fv.z < 0) Fv.negate();
      F0.push({ T, O, F: Fv }); const rp = [], rn = [], LL = us[j] < near ? [...L, ...PR.T] : L;
      for (let i = 0; i < na; i++) { d.copy(O).multiplyScalar(Math.cos(ang[i])).addScaledVector(Fv, Math.sin(ang[i])); const p = ax[j].clone().addScaledVector(d, march(LL, ax[j], d, rmax(us[j], ang[i], ax[j], d))); rp.push(p); rn.push(nrm(LL, p, new V3())); }
      rp.push(rp[0].clone()); rn.push(rn[0].clone()); Pp.push(rp); Nn.push(rn);
    }
    for (const s of [1, -1]) H.surf[key + (s > 0 ? 'L' : 'R')] = { v: us, P: Pp, N: Nn, ang, ax, F: F0, side: s };
    const rows = Pp.map((rp, j) => rp.map((p, i) => ({ p, n: Nn[j][i], a: ang[i], o: occ(us[j] < near ? [...L, ...PR.T] : L, p, Nn[j][i]) })));
    for (const s of [1, -1]) mk(rows, L, uvf, us, sink, wf(s > 0 ? 'L' : 'R'), s);
  };
  const S = J.armL, El = J.foreL, W = J.handL, S0 = S.clone().add(v3(-0.004, 0.05 + 0.012 * (H.P.mus - 1), 0));
  limbGrid('arm', PR.A, curvePts([S0, S0.clone().lerp(El, 0.5), El, El.clone().lerp(W, 0.5), W], 24), lite ? 9 : 14, lite ? 7 : 10, 0.27, (u, a) => (u < 0.27 ? lerp(0.16, 0.05, (1 - Math.cos(a)) / 2) : 0.16), uvA, (p) => clamp(-armPlane(p.x, p.y) * 0.3, 0, 0.014) * (p.y > 1.2 ? 1 : 0), (L) => (x, y, z, u) => armW(L, u));
  const K = J.shinL, A = J.footL, Hp = PR.Hp || J.thighL.clone().add(v3(0, 0.05, -0.006));
  limbGrid('leg', PR.L, curvePts([Hp, Hp.clone().lerp(K, 0.5), K, K.clone().lerp(A, 0.5), A], 28), lite ? 10 : 16, lite ? 7 : 11, 0.2, (u, a, o0, dd) => (dd.x < -0.05 ? (o0.x - 0.003) / -dd.x : 0.2), uvL, (p) => clamp(-legPlane(p.x, p.y) * 0.4, 0, 0.016), (L) => (x, y, z, u) => legW(L, u));
  // ---- hands and boots
  for (const side of [1, -1]) {
    const L = side > 0 ? 'L' : 'R', Wr = J['hand' + L], An = J['foot' + L];
    if (!look.noHands) {
      const hb = basis(v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1), Wr.clone().add(v3(side * 0.004, 0.012, 0))); hb.multiply(new M4().makeRotationFromEuler(new E(0, 0, side * 0.1)));
      hand(B, hb, side, look.glove, (H.P.build === 'f' ? 0.98 : 1.1 + 0.1 * (H.P.mus - 1)) * (look.handScale || 1), look.curl ?? 0.6, { w: 'hand' + L, palmCol: look.palm, mt: look.gloveMt || MT.leather, pads: look.pads, thick: look.fingers || 1 });
    }
    if (!look.noFeet) boot(H, B, L, An, look);
  }
  return B;
}
function boot(H, B, L, A, k) {
  const lite = BUILD.lod > 0, W = k.bootW || 1, sh0 = k.soleH || 0.024, s = L === 'L' ? 1 : -1, w = (x, y) => { const q = sstep(0.1, 0.17, y); return [['foot' + L, 1 - q], ['shin' + L, q]]; };
  const prof = [[-0.078, 0.02, 0.07], [-0.066, 0.038, 0.13], [-0.03, 0.047, 0.17], [0.014, 0.048, 0.172], [0.05, 0.046, 0.128], [0.09, 0.05, 0.097], [0.13, 0.052, 0.08], [0.16, 0.044, 0.064], [0.176, 0.026, 0.044]]; // z, half width, height
  const body = (gx, y0, hf, n) => prof.map(([z, hw, h], j) => { const r = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU, c = Math.cos(a), q = Math.sin(a), e = c < 0 ? 0.42 : 0.78, x = Math.sign(q) * Math.pow(Math.abs(q), e), y = Math.sign(c) * Math.pow(Math.abs(c), e), H1 = hf(h, j); r.push(v3(A.x + s * 0.004 * (z > 0.05 ? 1 : 0) + x * hw * gx * W, y0 + (y * 0.5 + 0.5) * (H1 - y0), A.z + z * (gx > 1 ? 1.035 : 1) * (0.5 + 0.5 * W))); } return r; });
  const n = lite ? 7 : 10, cap = (rows) => { for (const j of [0, rows.length - 1]) { const c = new V3(); rows[j].forEach((p) => c.addScaledVector(p, 1 / rows[j].length)); const r = rows[j].map(() => c.clone()); j ? rows.push(r) : rows.unshift(r); } return rows; };
  const bc = typeof k.boot === 'function' ? k.boot : () => k.boot, bm = k.bootMt || MT.leather, toeZ = A.z + 0.1;
  const mid = v3(A.x, 0.04, A.z + 0.03), low = v3(A.x, sh0 * 0.5, A.z + 0.03);
  B.add(orientOut(gridG(cap(body(1, 0.008, (h) => h, n))), mid), (x, y, z) => (k.toe !== undefined && z > toeZ ? k.toe : bc(x, y, z)), { w, mt: k.toeMt ? (x, y, z) => (z > toeZ ? k.toeMt : bm) : bm });
  const sh = sh0; B.add(orientOut(gridG(cap(body(1.03, 0, () => sh, 8))), low), (x, y) => (y > sh * 0.8 ? shade(k.sole, 1.5) : k.sole), { w: 'foot' + L, mt: MT.rubber });
  if (!lite) B.add(orientOut(gridG(cap(prof.slice(0, 4).map(([z, hw]) => { const r = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * TAU; r.push(v3(A.x + Math.sin(a) * hw * 1.1 * W, sh * 0.5 + Math.cos(a) * sh * 0.62 + 0.004, A.z + z * 1.03 * (0.5 + 0.5 * W))); } return r; }))), v3(A.x, sh * 0.5, A.z - 0.03)), k.sole, { w: 'foot' + L, mt: MT.rubber });
}
export function armW(L, u) { const e = sstep(0.43, 0.57, u), sh = 1 - sstep(0.0, 0.16, u); return [['arm' + L, (1 - e) * (1 - sh * 0.45)], ['fore' + L, e], ['clav' + L, sh * 0.45]]; }
export function legW(L, u) { const top = 1 - sstep(0.0, 0.14, u), kn = sstep(0.44, 0.56, u), an = sstep(0.95, 1, u); return [['hips', top * 0.45], ['thigh' + L, (1 - top * 0.45) * (1 - kn)], ['shin' + L, kn * (1 - an)], ['foot' + L, an]]; }

// ------------------------------------------------------------------ surface queries. key: 'torso' (v = height, ang 0 front, + = hero's left)
// or 'armL/armR/legL/legR' (v = 0..1 along, 0.5 = elbow or knee, ang 0 outer side, +PI/2 front, PI inner, -PI/2 back)
const _sn = new V3(), _p2 = new V3();
export function surfPt(H, key, v, ang, off = 0.004, out = new V3(), nout) {
  const S = H.surf[key], V = S.v; let j = 0; while (j < V.length - 2 && v > V[j + 1]) j++;
  const tv = clamp((v - V[j]) / (V[j + 1] - V[j])); let a = Math.atan2(Math.sin(ang), Math.cos(ang)), fl = 1;
  if (S.half) { if (a < 0) { a = -a; fl = -1; } } else fl = S.side;
  const G = S.ang; let i = 0; while (i < G.length - 2 && a > G[i + 1]) i++; const ta = clamp((a - G[i]) / (G[i + 1] - G[i]));
  const mixv = (R, o) => { o.copy(R[j][i]).lerp(R[j][i + 1], ta); _p2.copy(R[j + 1][i]).lerp(R[j + 1][i + 1], ta); return o.lerp(_p2, tv); };
  mixv(S.P, out); mixv(S.N, _sn); _sn.normalize(); out.addScaledVector(_sn, off); if (fl < 0) { out.x *= -1; _sn.x *= -1; }
  if (nout) nout.copy(_sn); return out;
}
// angle on the torso whose front (or back) projection is at x
export function angX(H, x, y, back = false) {
  const S = H.surf.torso, V = S.v; let j = 0; while (j < V.length - 2 && y > V[j + 1]) j++; const tv = clamp((y - V[j]) / (V[j + 1] - V[j])), n = S.ang.length - 1, ax = Math.abs(x);
  const X = (i) => lerp(S.P[j][i].x, S.P[j + 1][i].x, tv); let r = PI / 2;
  if (!back) { for (let i = 0; i < n; i++) if (X(i + 1) >= ax || S.ang[i + 1] > 1.6) { const d = X(i + 1) - X(i); r = lerp(S.ang[i], S.ang[i + 1], d > 1e-5 ? clamp((ax - X(i)) / d) : 1); break; } }
  else for (let i = n; i > 0; i--) if (X(i - 1) >= ax || S.ang[i - 1] < 1.6) { const d = X(i - 1) - X(i); r = lerp(S.ang[i], S.ang[i - 1], d > 1e-5 ? clamp((ax - X(i)) / d) : 1); break; }
  return x < 0 ? -r : r;
}
export const frontPt = (H, x, y, off = 0.004, out = new V3(), n) => surfPt(H, 'torso', y, angX(H, x, y), off, out, n);
export const backPt = (H, x, y, off = 0.004, out = new V3(), n) => surfPt(H, 'torso', y, angX(H, x, y, true), off, out, n);
export const torsoPt = (H, y, ang, off = 0.004, out = new V3()) => surfPt(H, 'torso', y, ang, off, out);
export const limbPt = (H, key, u, ang, off = 0.003, out = new V3()) => surfPt(H, key, u, ang, off, out);
export function wFor(H, key) { if (key === 'torso') return H.wTorso; const L = key.slice(-1); return key.startsWith('arm') ? (x, y, z, u) => armW(L, u) : (x, y, z, u) => legW(L, u); }
// armour patch that hugs the body and rolls down at its edges. fn(s,t) -> [v, ang]
export function patch(H, bag, key, fn, grow, col, o = {}) {
  const lite = BUILD.lod > 0, nu = Math.max(3, Math.round((o.nu || 6) * (lite ? 0.6 : 1))), nv = Math.max(3, Math.round((o.nv || 6) * (lite ? 0.6 : 1))), bv = o.bevel ?? 0.07;
  const st = (n) => { const r = !o.rich ? [[0, 0], [bv, 1]] : [[0, 0], [0, 0.75], [bv, 1]]; for (let i = 1; i < n; i++) r.push([lerp(bv, 1 - bv, i / n), 1]); r.push([1 - bv, 1]); if (!(!o.rich)) r.push([1, 0.75]); r.push([1, 0]); return r; };
  const A = o.wrap ? Array.from({ length: nu + 1 }, (_, i) => [i / nu, 1]) : st(nu), Bq = st(nv), rows = [], ups = [];
  for (const [t, kt] of Bq) { const r = [], q = []; for (const [s, ks] of A) { const [v, a] = fn(s, t), k = Math.min(ks, kt), g = (typeof grow === 'function' ? grow(s, t) : grow); r.push(surfPt(H, key, v, a, k * g + (o.base || -0.001))); q.push(v); } rows.push(r); ups.push(q); }
  const side = key.endsWith('R') ? -1 : 1, g = gridG(rows, { up: (j, i) => ups[j][i], uvf: (a, b) => [a * (o.us || 0.25), b * (o.vs || 0.25)] });
  // face outward
  const p = g.attributes.position, nn = g.attributes.normal, mid = (Bq.length >> 1) * A.length + (A.length >> 1); surfPt(H, key, ...fn(0.5, 0.5), 0, _p2.clone(), _sn); void side; void p;
  const sn = new V3(); surfPt(H, key, ...fn(0.5, 0.5), 0, new V3(), sn);
  if (sn.x * nn.getX(mid) + sn.y * nn.getY(mid) + sn.z * nn.getZ(mid) < 0) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } g.computeVertexNormals(); }
  if (o.wrap) { const N = A.length; for (let j = 0; j < Bq.length; j++) { const a = j * N, b = a + N - 1; const x = nn.getX(a) + nn.getX(b), y = nn.getY(a) + nn.getY(b), z = nn.getZ(a) + nn.getZ(b), l = Math.hypot(x, y, z) || 1; nn.setXYZ(a, x / l, y / l, z / l); nn.setXYZ(b, x / l, y / l, z / l); } }
  const NC = A.length, edge = (i) => { const c = i % NC, r = (i / NC) | 0, ei = o.wrap ? 9 : Math.min(c, NC - 1 - c), ej = Math.min(r, Bq.length - 1 - r), m = Math.min(ei, ej); return m === 0 ? 0.35 : m === 1 ? (!o.rich ? 1.2 : 0.8) : m === 2 ? 1.25 : 1; };
  return bag.add(g, col, { uv: true, mt: o.mt || MT.paint, w: o.w || wFor(H, key), ao: edge });
}
// ring around a limb (cuff, boot top, bracer) or the torso (belt, collar)
export function sleeve(H, bag, key, v0, v1, grow, col, o = {}) { return patch(H, bag, key, (s, t) => [lerp(v0, v1, t) + (o.dip ? o.dip(s * TAU - PI) : 0), s * TAU - PI], typeof grow === 'function' ? (s, t) => grow(t, s) : grow, col, { wrap: true, nu: o.nu || (key === 'torso' ? 18 : 10), nv: o.nv || 1, us: o.us || (key === 'torso' ? 0.8 : 0.3), vs: Math.abs(v1 - v0) * (key === 'torso' ? 1 : 0.6), bevel: 0.16, ...o }); }
// piping laid on the surface through [v, ang] points
export function rope(H, bag, key, pts, r, col, o = {}) {
  const n = Math.round((o.n || 18) * 0.75), ctl = curvePts(pts.map(([v, a]) => v3(v, a, 0)), Math.round(n * (BUILD.lod ? 0.6 : 1))), P = ctl.map((c) => surfPt(H, key, c.x, c.y, o.off ?? r * 0.4)), nr = new V3(); surfPt(H, key, ctl[0].x, ctl[0].y, 0, new V3(), nr);
  const g = sweep(P, r, o.rs || 5, o.flat || 0.7, { ref: nr, caps: true }), up = g.attributes.uparam; for (let i = 0; i < up.count; i++) up.setX(i, ctl[Math.round(up.getX(i) * (ctl.length - 1))].x);
  return bag.add(g, col, { mt: o.mt || MT.leather, w: wFor(H, key), uv: true });
}
// same, but given as front (or back) x,y points in metres
export function strap(H, bag, pts, w, col, o = {}) { return rope(H, bag, 'torso', pts.map(([x, y]) => [y, angX(H, x, y, o.back)]), w, col, { flat: 0.35, n: 16, off: 0.004, ...o }); }
// lay a flat badge (geometry drawn in x,y metres, z = thickness) onto the chest or back so it follows the muscles
export function conform(H, geo, x0, y0, off = 0.004, back = false, maxE = BUILD.lod ? 0.08 : 0.05) {
  let g = geo.index ? geo.toNonIndexed() : geo, src = []; const P0 = g.attributes.position; for (let i = 0; i < P0.count; i++) src.push([P0.getX(i), P0.getY(i), P0.getZ(i)]);
  for (let pass = 0; pass < 4; pass++) { const out = []; let any = false; for (let i = 0; i < src.length; i += 3) { const t = [src[i], src[i + 1], src[i + 2]]; let bi = -1, bl = maxE; for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (l > bl) { bl = l; bi = k; } } if (bi < 0) { out.push(...t); continue; } any = true; const a = t[bi], b = t[(bi + 1) % 3], c = t[(bi + 2) % 3], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; out.push(a, m, c, m, b, c); } src = out; if (!any) break; }
  // fit one smooth curved sheet over the muscles, then lift it clear of the highest point, like real formed armour
  let hw = 0.01, hh = 0.01; for (const p of src) { hw = Math.max(hw, Math.abs(p[0])); hh = Math.max(hh, Math.abs(p[1])); }
  const pos = new Float32Array(src.length * 3), q = new V3(), f = (x, y) => { (back ? backPt : frontPt)(H, x0 + x, y0 + y, 0, q); return back ? -q.z : q.z; };
  const c = f(0, 0), cx = ((f(hw, 0) + f(-hw, 0)) / 2 - c) / (hw * hw), t = f(0, hh), b = f(0, -hh), sy = (t - b) / (2 * hh), cy = ((t + b) / 2 - c) / (hh * hh), Z = (x, y) => c + cx * x * x + sy * y + cy * y * y;
  let lift = 0; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (Math.abs(i) + Math.abs(j) < 5) { const x = i / 3 * hw, y = j / 3 * hh; lift = Math.max(lift, f(x, y) - Z(x, y)); }
  const sg = back ? -1 : 1; src.forEach(([x, y, z], i) => { const nx = -2 * cx * x, ny = -(sy + 2 * cy * y), l = Math.hypot(nx, ny, 1), h = lift * 0.85 + off + z; pos.set([x0 + (back ? -x : x) + nx / l * h * (back ? 1 : 1), y0 + y + ny / l * h, sg * (Z(back ? -x : x, y) + h / l)], i * 3); });
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(pos, 3)); r.computeVertexNormals(); return r;
}

// ------------------------------------------------------------------ hand (palm faces -side X, fingers along -Y, thumb toward +Z)
export function hand(bag, base, s, col, sz = 1, curl = 0.35, o = {}) {
  const lite = BUILD.lod > 0, T = (x, y, z) => v3(x * sz, y * sz, z * sz).applyMatrix4(base), ps = -s, w = o.w, mt = o.mt, th = o.thick || 1, rs = lite ? 3 : 5, palm = o.palmCol ?? col;
  // palm: lofted from wrist to knuckles, thicker at the thumb base
  const sec = [[0.012, 0.024, 0.029, 0], [-0.012, 0.021, 0.034, 0.002], [-0.04, 0.02, 0.043, 0.003], [-0.066, 0.0185, 0.045, 0.001], [-0.088, 0.0145, 0.043, 0], [-0.096, 0.007, 0.038, 0]], n = lite ? 7 : 9;
  const rows = sec.map(([y, hx, hz, cz]) => { const r = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU, c = Math.cos(a), q = Math.sin(a), e = 0.8; r.push(T(Math.sign(c) * Math.pow(Math.abs(c), e) * hx * th, y, cz + Math.sign(q) * Math.pow(Math.abs(q), e) * hz)); } return r; });
  const g = gridG(rows, { flip: false }); orientOut(g, T(0, -0.045, 0));
  const back = T(1, 0, 0).sub(T(0, 0, 0)).normalize().multiplyScalar(-ps); bag.add(g, (x, y, z, nx, ny, nz) => (nx * back.x + ny * back.y + nz * back.z > -0.35 ? col : palm), { w, mt });
  const zs = [-0.031, -0.0105, 0.0105, 0.031], Ls = [0.056, 0.072, 0.078, 0.068];
  const fing = (p0, dirs, L, r0) => { // dirs = bend angles per joint
    const pts = [T(...p0)]; let a = 0, x = p0[0], y = p0[1]; const lens = [0.46, 0.3, 0.24];
    for (let j = 0; j < 3; j++) { a += dirs[j]; for (let q = 1; q <= 2; q++) pts.push(T(x + ps * Math.sin(a) * L * lens[j] * q / 2, y - Math.cos(a) * L * lens[j] * q / 2, p0[2])); x += ps * Math.sin(a) * L * lens[j]; y -= Math.cos(a) * L * lens[j]; }
    const R = [1, 0.96, 1.05, 0.9, 0.97, 0.86, 0.5]; bag.add(sweep(pts, (u) => r0 * sz * th * R[Math.round(u * 6)], rs, 1, { caps: true }), col, { w, mt });
    return pts;
  };
  for (let f = 0; f < 4; f++) {
    const c = curl * (1 + 0.12 * (3 - f)), pts = fing([0, -0.084, zs[f]], [c * 0.6, c, c * 0.75], Ls[f], 0.0118);
    if (o.pads && !lite) { const k = pts[0].clone().addScaledVector(back, 0.012 * sz); bag.add(sboxG(0.02 * sz, 0.024 * sz, 0.019 * sz, 4, 5), o.pads.col, { p: [k.x, k.y, k.z], w, mt: o.pads.mt || MT.paint }); }
  }
  const t0 = T(ps * 0.006, -0.022, 0.032), t1 = T(ps * (0.012 + 0.016 * curl), -0.05, 0.058), t2 = T(ps * (0.018 + 0.028 * curl), -0.074, 0.062), t3 = T(ps * (0.022 + 0.042 * curl), -0.09, 0.056 - 0.01 * curl);
  bag.add(sweep([t0, t0.clone().lerp(t1, 0.5), t1, t1.clone().lerp(t2, 0.6), t2, t3], (u) => sz * th * [0.018, 0.0175, 0.0145, 0.0138, 0.0128, 0.007][Math.round(u * 5)], rs, 1, { caps: true }), col, { w, mt });
}
export function orientOut(g, c) { const p = g.attributes.position, ix = g.index.array, a = new V3(), b = new V3(), d = new V3(); let s = 0; for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]); d.fromBufferAttribute(p, ix[i + 2]); const m = a.clone().add(b).add(d).divideScalar(3).sub(c); s += b.sub(a).cross(d.sub(a)).dot(m); } if (s < 0) for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); return g; }

// ------------------------------------------------------------------ suit painter: canvas art in body coordinates
// Charts: F front [x,y] m, B back [x,y] m, T torso [ang,y], A arm [u,ang], L leg [u,ang], H face [x,y] in head units.
// F, B and T are mirrored left/right unless st.sym === false. Arms and legs share one mirrored chart.
// style: { c, c2 (bottom colour), a, r rough, m metal, e glow, h height (+ raised, - sunk, in about 0.05 mm), edge (seam groove), st (stitch colour), sm (smooth curve) }
const PXM = { F: 655, B: 655, T: 655, A: 800, L: 610, H: 1300 };
export class Painter {
  constructor(H, S) {
    this.H = H; this.S = S; this.k = S / 1024;
    const mk = (fill) => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = fill; g.fillRect(0, 0, S, S); g.lineJoin = g.lineCap = 'round'; return g; };
    this.C = mk('#808080'); this.Z = mk('rgb(128,128,128)'); this.M = mk('rgb(140,0,0)');
  }
  _pt(ch, p) {
    const S = this.S; let q;
    if (ch === 'F') q = uvT(p[1], angX(this.H, p[0], p[1])); else if (ch === 'B') q = uvT(p[1], angX(this.H, p[0], p[1], true)); else if (ch === 'T') q = uvT(p[1], p[0]);
    else if (ch === 'A') q = uvA(p[0], p[1]); else if (ch === 'L') q = uvL(p[0], p[1]); else { q = [0, 0]; this.H.model.faceUV(p[0], p[1], q); q = headAt(q[0], q[1]); }
    return [q[0] * S, q[1] * S];
  }
  _path(ch, pts, sm, closed) {
    let P = pts; const steps = ch === 'A' || ch === 'L' ? 6 : 8;
    if (sm) { const c = new THREE.CatmullRomCurve3(pts.map((p) => v3(p[0], p[1], 0)), !!closed, 'catmullrom', 0.5); P = c.getPoints(pts.length * 8).map((p) => [p.x, p.y]); }
    else { const o = []; const n = pts.length; for (let i = 0; i < n - (closed ? 0 : 1); i++) { const a = pts[i], b = pts[(i + 1) % n]; for (let k = 0; k < steps; k++) o.push([lerp(a[0], b[0], k / steps), lerp(a[1], b[1], k / steps)]); } if (!closed) o.push(pts[n - 1]); P = o; }
    const S = this.S, out = P.map((p) => this._pt(ch, p));
    if ('FBT'.includes(ch)) for (let i = 1; i < out.length; i++) { while (out[i][0] - out[i - 1][0] > S / 2) out[i][0] -= S; while (out[i][0] - out[i - 1][0] < -S / 2) out[i][0] += S; }
    return out;
  }
  _each(ch, pts, st, closed, fn) {
    const S = this.S, wrap = 'FBT'.includes(ch), R = wrap ? ATLAS.T : ATLAS[ch], sets = [pts];
    if (wrap && st.sym !== false) sets.push(pts.map((p) => [-p[0], p[1]]));
    for (const g of [this.C, this.Z, this.M]) { g.save(); g.beginPath(); g.rect(R[0] * S, R[1] * S, R[2] * S, R[3] * S); g.clip(); }
    for (const s of sets) { const px = this._path(ch, s, st.sm, closed); for (const dx of wrap ? [0, -S, S] : [0]) fn(px.map((p) => [p[0] + dx, p[1]])); }
    for (const g of [this.C, this.Z, this.M]) g.restore();
  }
  _trace(g, px, closed) { g.beginPath(); px.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); if (closed) g.closePath(); }
  // closed panel
  fill(ch, pts, st = {}) {
    const mm = PXM[ch] * this.k / 1000;
    this._each(ch, pts, st, true, (px) => {
      const { C, Z, M } = this; let y0 = 1e9, y1 = -1e9; for (const p of px) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      for (const g of [C, Z, M]) this._trace(g, px, true);
      if (st.c !== undefined) { C.globalAlpha = st.a ?? 1; if (st.c2 !== undefined) { const gr = C.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, css(st.c)); gr.addColorStop(1, css(st.c2)); C.fillStyle = gr; } else C.fillStyle = css(st.c); C.fill(); C.globalAlpha = 1; }
      if (st.h !== undefined) { const v = Math.round(clamp(128 + st.h, 0, 255)); Z.fillStyle = `rgb(${v},${v},${v})`; Z.fill(); }
      if (st.r !== undefined) { M.fillStyle = `rgb(${(st.r * 255) | 0},${((st.m || 0) * 255) | 0},${((st.e || 0) * 255) | 0})`; M.fill(); }
      if (st.edge) { const w = (st.edge === true ? 2.6 : st.edge) * mm; this._groove(px, true, w); }
      if (st.st !== undefined) this._stitch(inset(px, 5.5 * mm), true, st.st, mm);
    });
    return this;
  }
  _groove(px, closed, w) {
    const { C, Z } = this; this._trace(Z, px, closed); Z.strokeStyle = 'rgba(96,96,96,.55)'; Z.lineWidth = Math.max(1.6, w * 1.7); Z.stroke(); Z.strokeStyle = 'rgb(70,70,70)'; Z.lineWidth = Math.max(1, w * 0.75); Z.stroke();
    this._trace(C, px, closed); C.strokeStyle = 'rgba(0,0,8,.22)'; C.lineWidth = Math.max(2, w * 2.4); C.stroke(); C.strokeStyle = 'rgba(0,0,8,.6)'; C.lineWidth = Math.max(1, w * 0.8); C.stroke();
  }
  _stitch(px, closed, col, mm) {
    const { C, Z } = this, d = [Math.max(2.2, 3.6 * mm), Math.max(1.8, 2.6 * mm)];
    for (const [g, s, w] of [[Z, 'rgb(108,108,108)', 2.4], [Z, 'rgb(176,176,176)', 1.3], [C, css(col), 1.3]]) { this._trace(g, px, closed); g.setLineDash(g === Z && w > 2 ? [] : d); g.strokeStyle = s; g.lineWidth = Math.max(1, w * mm); g.stroke(); g.setLineDash([]); }
  }
  // open line of width w metres (piping, stripes, glow lines). st.round = rounded cord
  line(ch, pts, w, st = {}) {
    const mm = PXM[ch] * this.k / 1000, W = Math.max(1, w * 1000 * mm);
    this._each(ch, pts, st, st.closed, (px) => {
      const { C, Z, M } = this; for (const g of [C, Z, M]) this._trace(g, px, st.closed);
      if (st.edge) { C.strokeStyle = 'rgba(0,0,8,.5)'; C.lineWidth = W + 3 * mm; C.stroke(); Z.strokeStyle = 'rgb(84,84,84)'; Z.lineWidth = W + 3 * mm; Z.stroke(); }
      if (st.c !== undefined) { C.globalAlpha = st.a ?? 1; C.strokeStyle = css(st.c); C.lineWidth = W; C.stroke(); C.globalAlpha = 1; }
      if (st.round) for (let i = 0; i < 4; i++) { const v = 128 + (st.h ?? 34) * (0.35 + 0.65 * (i / 3)); Z.strokeStyle = `rgb(${v | 0},${v | 0},${v | 0})`; Z.lineWidth = W * (1 - i * 0.24); Z.stroke(); }
      else if (st.h !== undefined) { const v = (128 + st.h) | 0; Z.strokeStyle = `rgb(${v},${v},${v})`; Z.lineWidth = W; Z.stroke(); }
      if (st.r !== undefined) { M.strokeStyle = `rgb(${(st.r * 255) | 0},${((st.m || 0) * 255) | 0},${((st.e || 0) * 255) | 0})`; M.lineWidth = W; M.stroke(); }
      if (st.st !== undefined) for (const s of [1, -1]) this._stitch(inset(px, s * (W / 2 + (st.gap ?? 2.6) * mm), st.closed), st.closed, st.st, mm);
    });
    return this;
  }
  seam(ch, pts, st = {}) { const mm = PXM[ch] * this.k / 1000; this._each(ch, pts, { sm: true, ...st }, false, (px) => { this._groove(px, false, (st.w || 2.2) * mm); if (st.st !== undefined) for (const s of st.dbl ? [1, -1] : [1]) this._stitch(inset(px, s * 4.4 * mm, false), false, st.st, mm); }); return this; }
  // soft airbrush stroke (light or shadow)
  soft(ch, pts, w, col, a = 0.3, st = {}) { const mm = PXM[ch] * this.k / 1000; this._each(ch, pts, { sm: pts.length > 2, ...st }, false, (px) => { const g = this.C; this._trace(g, px, false); g.strokeStyle = css(col); for (let i = 0; i < 7; i++) { g.globalAlpha = a / 4.5; g.lineWidth = Math.max(1, w * 1000 * mm * (1 - i / 7.5)); g.stroke(); } g.globalAlpha = 1; }); return this; }
  // base cloth for one or more charts ('TAL'), with a soft vertical gradient
  base(charts, c, st = {}) {
    const S = this.S; for (const ch of charts) { const R = ATLAS[ch], x = R[0] * S, y = R[1] * S, w = R[2] * S, h = R[3] * S, g = this.C.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, css(c)); g.addColorStop(1, css(st.c2 ?? shade(c, 0.72))); this.C.fillStyle = g; this.C.fillRect(x, y, w, h); this.Z.fillStyle = 'rgb(128,128,128)'; this.Z.fillRect(x, y, w, h); this.M.fillStyle = `rgb(${((st.r ?? 0.62) * 255) | 0},${((st.m || 0) * 255) | 0},0)`; this.M.fillRect(x, y, w, h); } return this;
  }
  // band across a limb chart between u0..u1
  band(ch, u0, u1, st) { return this.fill(ch, [[u0, -3.3], [u0, 3.3], [u1, 3.3], [u1, -3.3]], st); }
  // tailoring every made suit has: muscle airbrush, side and back seams, stitched arm and leg seams, flex ribs at elbow and knee
  tailor(st = {}) {
    const f = this.H.P.build === 'f', d = st.dark ?? 0x000010, th = st.st, a = st.a ?? 1;
    if (!f) {
      this.soft('F', [[0.012, 1.292], [0.06, 1.272], [0.11, 1.285], [0.142, 1.32]], 0.03, d, 0.42 * a).soft('F', [[0, 1.36], [0, 1.2], [0, 0.96]], 0.016, d, 0.4 * a, { sym: false });
      for (const y of [1.215, 1.153, 1.09, 1.03]) this.soft('F', [[0.006, y], [0.035, y - 0.006], [0.062, y + 0.006]], 0.014, d, 0.34 * a);
      this.soft('F', [[0.068, 1.22], [0.072, 1.1], [0.062, 1.0], [0.04, 0.93]], 0.022, d, 0.36 * a);
      for (const y of [1.33, 1.15, 1.085]) this.soft('F', [[0.02, y + 0.012], [0.05, y + 0.012]], 0.03, 0xffffff, 0.09 * a);
    } else this.soft('F', [[0.01, 1.262], [0.06, 1.24], [0.105, 1.262]], 0.022, d, 0.3 * a).soft('F', [[0, 1.2], [0, 0.98]], 0.014, d, 0.25 * a, { sym: false }).soft('F', [[0.066, 1.2], [0.06, 1.08], [0.07, 0.98]], 0.02, d, 0.2 * a);
    this.soft('B', [[0, 1.42], [0, 1.2], [0, 0.95]], 0.02, d, 0.45 * a, { sym: false }).soft('B', [[0.035, 1.27], [0.09, 1.245], [0.125, 1.29]], 0.026, d, 0.35 * a);
    if (st.seams !== false) {
      this.seam('T', [[1.52, 0.86], [1.5, 1.05], [1.56, 1.2], [1.62, 1.36]], { st: th }).seam('B', [[0, 1.46], [0, 1.2], [0, 0.88]], { st: th, dbl: true, sym: false });
      this.seam('A', [[0.02, -1.7], [0.3, -1.75], [0.5, -1.9], [0.97, -2.2]], { st: th }).seam('L', [[0.05, 0.02], [0.3, 0.05], [0.5, 0], [0.95, -0.05]], { st: th }).seam('L', [[0.05, -3.0], [0.5, -2.9], [0.95, -2.9]], {});
    }
    if (st.flex !== false) {
      for (let i = 0; i < 7; i++) { const u = 0.455 + i * 0.016; this.line('A', [[u, -2.6], [u + 0.004, -1.57], [u, -0.5]], 0.004, { h: 26, sm: true, c: d, a: 0.18 }); }
      for (let i = 0; i < 8; i++) { const u = 0.455 + i * 0.0135; this.line('L', [[u, -2.5], [u, -0.7]], 0.0042, { h: 26, c: d, a: 0.18 }); }
    }
    return this;
  }
  skin(ch, pts, F) { return this.fill(ch, pts, { c: F.skin, r: 0.52, m: 0.1, h: 0 }); }
  neckSkin(F, y = 1.49) { return this.fill('T', [[-3.2, 1.6], [3.2, 1.6], [3.2, y], [-3.2, y]], { c: F.skin, c2: shade(F.skin, 0.9), r: 0.52, m: 0.1, h: 0, sym: false }); }
  // pack to two textures: colour + glow, normal xy + roughness + metal. Edges catch wear, creases catch dirt.
  bake() {
    const S = this.S, N = S * S, c = this.C.getImageData(0, 0, S, S).data, z = this.Z.getImageData(0, 0, S, S).data, m = this.M.getImageData(0, 0, S, S).data;
    const A = new Uint8Array(N * 4), B = new Uint8Array(N * 4), r = Math.max(1, Math.round(2.4 * this.k)), hy = (ATLAS.H[1] * S) | 0, hx = (ATLAS.H[0] * S) | 0;
    for (let y = 0; y < S; y++) { const yu = Math.max(0, y - 1) * S, yd = Math.min(S - 1, y + 1) * S, yU = Math.max(0, y - r) * S, yD = Math.min(S - 1, y + r) * S; for (let x = 0; x < S; x++) {
      const i = y * S + x, k = i * 4, xl = (x + S - 1) % S, xr = (x + 1) % S, h = z[k];
      const nx = (z[(y * S + xl) * 4] - z[(y * S + xr) * 4]) * 0.017, ny = (z[(yu + x) * 4] - z[(yd + x) * 4]) * 0.017;
      const cav = h - (z[(y * S + (x + S - r) % S) * 4] + z[(y * S + (x + r) % S) * 4] + z[(yU + x) * 4] + z[(yD + x) * 4]) * 0.25, head = y >= hy && x >= hx;
      const met = m[k + 1] / 255, w = head ? 1 : clamp(1 + cav * (cav > 0 ? 0.011 + 0.012 * met : 0.018), 0.45, 1.6);
      A[k] = Math.min(255, c[k] * w); A[k + 1] = Math.min(255, c[k + 1] * w); A[k + 2] = Math.min(255, c[k + 2] * w); A[k + 3] = m[k + 2];
      B[k] = clamp(nx * 0.5 + 0.5) * 255; B[k + 1] = clamp(ny * 0.5 + 0.5) * 255; B[k + 2] = clamp(m[k] / 255 - (cav > 4 ? 0.06 : 0)) * 255; B[k + 3] = m[k + 1];
    } }
    return { c: dataTex(A, S, true), n: dataTex(B, S, false) };
  }
}
function inset(px, d, closed = true) { // offset a dense polyline sideways (toward the inside of a closed shape)
  const n = px.length, o = []; let ar = 0; if (closed) for (let i = 0; i < n; i++) { const a = px[i], b = px[(i + 1) % n]; ar += a[0] * b[1] - b[0] * a[1]; }
  const s = closed ? (ar > 0 ? 1 : -1) : 1;
  for (let i = 0; i < n; i++) { const a = px[closed ? (i + n - 2) % n : Math.max(0, i - 2)], b = px[closed ? (i + 2) % n : Math.min(n - 1, i + 2)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; o.push([px[i][0] - dy / l * d * s, px[i][1] + dx / l * d * s]); }
  return o;
}
const ATLAS_CACHE = new Map();
const mobile = () => typeof navigator !== 'undefined' && /android|mobile| vr/i.test(navigator.userAgent);
export const ATLAS_SIZE = () => BUILD.size || (mobile() ? 768 : 1024);

// ------------------------------------------------------------------ the face. Head units: metres on an average head, eye line at 0.
const crom = (K, t) => { const n = K.length - 1, i = Math.min(n - 1, Math.max(0, Math.floor(t))), f = clamp(t - i), a = K[Math.max(0, i - 1)], b = K[i], c = K[i + 1], d = K[Math.min(n, i + 2)]; return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); };
const K_YF = [0.1195, 0.1165, 0.1080, 0.0930, 0.0720, 0.0480, 0.0220, 0.0000, -0.0250, -0.0460, -0.0660, -0.0880, -0.1080, -0.1190, -0.1180, -0.1280, -0.1550];
const K_YB = [0.1195, 0.1150, 0.1050, 0.0880, 0.0640, 0.0360, 0.0080, -0.0180, -0.0400, -0.0580, -0.0700, -0.0780, -0.0840, -0.0880, -0.0950, -0.1100, -0.1400];
const K_ZF = [-0.005, 0.0300, 0.0560, 0.0750, 0.0880, 0.0945, 0.0965, 0.0900, 0.0920, 0.0935, 0.0930, 0.0870, 0.0860, 0.0720, 0.0430, 0.0330, 0.0360];
const K_ZB = [-0.015, -0.050, -0.074, -0.090, -0.099, -0.102, -0.100, -0.094, -0.082, -0.066, -0.056, -0.050, -0.048, -0.047, -0.048, -0.052, -0.060];
const K_W = [0.004, 0.0340, 0.0530, 0.0660, 0.0740, 0.0770, 0.0765, 0.0740, 0.0720, 0.0675, 0.0610, 0.0545, 0.0480, 0.0430, 0.0455, 0.0480, 0.0520];
const K_EF = [1, 1, 1, 0.95, 0.9, 0.85, 0.8, 0.78, 0.78, 0.80, 0.82, 0.82, 0.82, 0.9, 1, 1, 1], K_EX = [1, 1, 1, 1, 0.97, 0.95, 0.93, 0.92, 0.92, 0.92, 0.94, 0.96, 0.97, 0.98, 1, 1, 1];
const HY0 = -0.165, HY1 = 0.125;
const headAt = (u, v) => [ATLAS.H[0] + ATLAS.H[2] * (0.01 + 0.98 * u), ATLAS.H[1] + ATLAS.H[3] * (1 - v)];
const eyeAt = (u, v) => [ATLAS.E[0] + ATLAS.E[2] * clamp(u, 0.01, 0.99), ATLAS.E[1] + ATLAS.E[3] * clamp(1 - v, 0.01, 0.99)];
const FACE0 = { male: 1, faceLen: 1, faceW: 1, jawW: 1, chinW: 1, chinProj: 1, cheek: 0.2, cheekbone: 1, brow: 1, noseLen: 1, noseW: 1, noseProj: 1, noseBridge: 0.5, mouthW: 1, lipFull: 1, eyeSize: 1.3, eyeOpen: 1.32, eyeGap: 1.02, eyeTilt: 0.4, earSize: 1, foreH: 1, smile: 0.35, open: 0, browUp: 0,
  skin: 0xe8b48e, blush: 0xd8705c, blushAmt: 0.3, iris: 0x3a78c8, iris2: 0x9ad0ff, browCol: 0x3a2418, browTh: 1, browArch: 0.5, browTilt: 0, lip: 0xb8605a, lash: 0x1a100c, hairRoot: null };
export function headModel(f0) {
  const f = { ...FACE0, ...f0 }, fy = f.faceLen, YF = K_YF.slice(), YB = K_YB.slice(), ZF = K_ZF.slice(), ZB = K_ZB.slice(), W = K_W.slice(), jaw = lerp(0.93, 1.06, f.male) * f.jawW;
  for (let i = 8; i <= 14; i++) { YF[i] *= fy; YB[i] *= lerp(1, fy, 0.6); }
  const drop = 0.119 * (1 - fy); for (let i = 15; i < 17; i++) { YF[i] += drop; YB[i] += drop * 0.6; }
  for (let i = 0; i <= 8; i++) W[i] *= f.faceW; W[9] *= lerp(f.faceW, jaw, 0.5); W[10] *= jaw; W[11] *= jaw; W[12] *= jaw * f.chinW; W[13] *= jaw * f.chinW;
  ZF[12] += (f.chinProj - 1) * 0.01; ZF[13] += (f.chinProj - 1) * 0.008; W[14] = Math.min(W[14], Math.max(W[13], W[15]) + 0.002);
  const m = { f, fy, YF, YB, ZF, ZB, W }, es = f.eyeSize; m.es = es;
  m.eyeX = 0.0322 * f.eyeGap; m.eyeY = 0; m.rLid = 0.0150 * es; m.rBall = 0.0137 * es; m.eyeZ = 0.0795 - m.rLid * 0.88;
  m.xIn = m.eyeX - 0.0146 * es; m.xOut = m.eyeX + 0.0136 * es; m.hU = 0.0051 * es * f.eyeOpen; m.hL = 0.0046 * es * f.eyeOpen; m.tilt = 0.0016 * f.eyeTilt;
  m.browY = 0.0225 + 0.0045 * (es - 1) + 0.0015 * (1 - f.male); m.noseTipY = -0.0345 * f.noseLen * fy; m.noseSubY = -0.0465 * f.noseLen * fy; m.noseW = f.noseW; m.noseH = 0.0225 * f.noseProj;
  m.mouthY = -0.0675 * fy; m.mouthW = 0.0255 * f.mouthW; m.lip = f.lipFull; m.chinY = -0.102 * fy;
  const tmp = [0, 0, 0];
  m.base = (a, t, out) => { const yF = crom(YF, t), yB = crom(YB, t), zF = crom(ZF, t), zB = crom(ZB, t), w = crom(W, t), ef = crom(K_EF, t), ex = crom(K_EX, t), s = Math.sin(a), c = Math.cos(a), zc = zF * 0.47 + zB * 0.53; out[0] = w * Math.sign(s) * Math.pow(Math.abs(s), ex); out[2] = c >= 0 ? zc + (zF - zc) * Math.pow(c, ef) : zc - (zc - zB) * Math.pow(-c, 0.92); out[1] = yF + (yB - yF) * (1 - c) * 0.5; return out; };
  m.tOfY = (y) => { let lo = 0, hi = 13; if (y >= YF[0]) return 0; if (y <= YF[13]) return 13; for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (crom(YF, mid) > y) lo = mid; else hi = mid; } return (lo + hi) / 2; };
  m.aOfX = (x, t) => Math.sign(x) * Math.asin(Math.pow(clamp(Math.abs(x) / crom(W, t)), 1 / crom(K_EX, t)));
  m.headUV = (x, y, z, out) => { const th = Math.atan2(x, z + 0.012), s = Math.abs(th) / PI, g = s <= 1 / 3 ? 1.86 * s : 0.62 + (s - 1 / 3) * 0.57; out[0] = 0.5 + 0.5 * Math.sign(th) * g; out[1] = (y - HY0) / (HY1 - HY0); return out; };
  m.facePoint = (x, y, out) => { let t = m.tOfY(y), a = 0; for (let i = 0; i < 4; i++) { a = m.aOfX(x, t); t = m.tOfY(y - (crom(YB, t) - crom(YF, t)) * (1 - Math.cos(a)) * 0.5); } return m.base(a, t, out); };
  m.faceUV = (x, y, out) => { m.facePoint(x, y, tmp); return m.headUV(tmp[0], tmp[1], tmp[2], out); };
  m.lidY = (w, e) => { const ec = clamp(e, -1, 1), cy = m.eyeY + m.tilt * ec; if (Math.abs(e) >= 1) return cy; const yU = cy + m.hU * Math.pow(1 - e * e, 0.66) * (1 - 0.14 * e), yL = cy - m.hL * Math.pow(1 - e * e, 0.8) * (1 + 0.18 * e); return w === 0 ? yU : w === 2 ? yL : (yU + yL) * 0.5; };
  m.eOfX = (ax) => (ax - m.xIn) / (m.xOut - m.xIn) * 2 - 1; m.xOfE = (e) => m.xIn + (e + 1) * 0.5 * (m.xOut - m.xIn);
  const HL = f.hairline || [[0, 0.079], [20, 0.081], [38, 0.077], [52, 0.058], [62, 0.028], [70, 0.004], [76, -0.012], [81, 0.0], [86, 0.024], [98, 0.024], [106, -0.010], [118, -0.045], [140, -0.068], [180, -0.078]];
  m.hairY = (th) => { const g = Math.abs(th) * 180 / PI; let i = 0; while (i < HL.length - 2 && g > HL[i + 1][0]) i++; const u = clamp((g - HL[i][0]) / (HL[i + 1][0] - HL[i][0])); return lerp(HL[i][1], HL[i + 1][1], u * u * (3 - 2 * u)) + (g < 60 ? (f.foreH - 1) * 0.07 : 0); };
  // hair helper: point above the scalp at azimuth az, elevation el
  const q = [0, 0, 0]; m.S = (az, el, off = 0, out = new V3()) => { const y = 0.02 + 0.0985 * Math.sin(el), t = m.tOfY(y); m.base(az, t, q); out.set(q[0], q[1], q[2]); const n = _sn.set(out.x / 0.0062, (out.y - 0.02) / 0.0098, (out.z + 0.003) / 0.0098).normalize(); return out.addScaledVector(n, off); };
  return m;
}
function sculpt(m, p, a) {
  const f = m.f, x = p[0], y = p[1], ax = Math.abs(x), sx = x < 0 ? -1 : 1, wf = sstep(-0.15, 0.4, Math.cos(a)), es = m.es; if (wf <= 0) return;
  let dz = 0, dx = 0; const G = (u, v) => Math.exp(-u * u - v * v);
  dz -= 0.0068 * G((ax - m.eyeX) / (0.02 * es), (y - 0.004) / (0.0145 * es)); dz -= 0.0022 * G((ax - 0.0150) / 0.007, (y + 0.001) / 0.010); dz -= 0.0015 * G((ax - 0.054) / 0.012, (y - 0.004) / 0.014);
  const br = (0.0026 + 0.0032 * f.male) * f.brow; dz += br * Math.exp(-((y - m.browY + 0.001) ** 2) / (0.0085 * 0.0085)) * (1 - sstep(0.03, 0.064, ax));
  dx -= sx * 0.002 * G((ax - 0.066) / 0.012, (y - 0.03) / 0.03);
  const cb = G((ax - 0.050) / 0.018, (y + 0.020 - (ax - 0.050) * 0.45) / 0.017) * f.cheekbone; dz += 0.0034 * cb; dx += sx * 0.002 * cb;
  const bf = G((ax - 0.046) / 0.020, (y + 0.044 * m.fy) / 0.020); dz += 0.0022 * bf; dx += sx * 0.0012 * bf;
  const ck = G((ax - 0.041) / 0.022, (y + 0.050 * m.fy) / 0.024); dz += 0.0055 * f.cheek * ck; dx += sx * 0.003 * f.cheek * ck;
  { const yTop = 0.013, yTip = m.noseTipY, ySub = m.noseSubY, hT = m.noseH; let h = 0, w = 0.008;
    if (y < yTop + 0.006 && y > ySub - 0.009) {
      if (y >= yTip) { const u = clamp((yTop - y) / (yTop - yTip)); h = hT * (0.15 + 0.85 * Math.pow(u, 1.12)) + f.noseBridge * 0.0028 * Math.sin(PI * clamp(u * 1.1)); h *= sstep(yTop + 0.006, yTop - 0.006, y); w = lerp(0.0078, 0.0104, sstep(0.15, 0.95, u)) * lerp(1, m.noseW, u); }
      else { const v = clamp((yTip - y) / (yTip - ySub)); h = hT * (1 - 0.70 * Math.pow(v, 1.7)); if (y < ySub) h = hT * 0.30 * (1 - sstep(0, 0.008, ySub - y)); w = 0.0104 * m.noseW * lerp(1, 0.72, v); }
      const s = ax / w; dz += h * (1 / (1 + Math.pow(s, 3.2))) * (1 - sstep(2.0, 3.4, s)); }
    const yA = yTip - 0.0032, xA = 0.0132 * m.noseW, al = G((ax - xA) / 0.0062, (y - yA) / 0.0060); dz += 0.0076 * al; dx += sx * 0.0018 * al; dz -= 0.0016 * G((ax - xA - 0.0075) / 0.004, (y - yA - 0.001) / 0.006); dz -= 0.0022 * G((ax - 0.0062 * m.noseW) / 0.0034, (y - ySub - 0.0028) / 0.0026); }
  { const my = m.mouthY, mw = m.mouthW, lf = m.lip, xr = ax / mw, tU = Math.max(0, 1 - xr * xr), tL = Math.pow(tU, 1.4); dz += 0.0050 * G(x / 0.034, (y - my) / 0.024);
    const inPh = sstep(m.noseSubY - 0.001, m.noseSubY - 0.004, y) * sstep(my + 0.004, my + 0.0075, y); dz += inPh * (0.0006 * Math.exp(-(((ax - 0.0052) / 0.0022) ** 2)) - 0.0006 * Math.exp(-((x / 0.0026) ** 2)));
    const uu = (y - my) / (0.0060 * lf); if (uu > -0.2 && uu < 1.6) dz += 0.0034 * lf * tU * Math.exp(-(((uu - 0.72) / 0.42) ** 2)); dz -= 0.0022 * Math.exp(-(((y - my) / 0.0013) ** 2)) * (1 - sstep(0.85, 1.12, xr));
    const lu = (my - y) / (0.0085 * lf); if (lu > -0.3 && lu < 1.8) dz += 0.0046 * lf * tL * Math.exp(-(((lu - 0.5) / 0.45) ** 2)); dz -= 0.0030 * G(x / 0.020, (y - (my - 0.0165)) / 0.0058); dz += 0.0046 * f.chinProj * G(x / 0.020, (y - m.chinY) / 0.013); dz -= 0.0020 * G((ax - mw - 0.0015) / 0.005, (y - my) / 0.006); }
  dx += sx * 0.004 * (0.3 + 0.7 * f.male) * f.jawW * G((Math.abs(a) - 1.35) / 0.3, (y + 0.085 * m.fy) / 0.02);
  p[0] += dx * wf; p[2] += dz * wf;
  const ex = ax - m.eyeX, ey = y - m.eyeY, d2 = m.rLid * m.rLid - ex * ex - ey * ey;
  if (d2 > 0) { const zs = m.eyeZ + Math.sqrt(d2), q = Math.hypot(ex / (0.0165 * es), ey / (0.0085 * es * 1.15)), pull = (1 - sstep(0.8, 1.15, q)) * wf; p[2] = Math.max(p[2], zs); p[2] = lerp(p[2], zs, pull); }
}
export const HEAD_S = 1.07;
// put a head on the hero. F = face options (see FACE0), hair(bag, S, model) builds hair in head units.
export function addHead(H, F, hair, o = {}) {
  const m = headModel(F), f = m.f, hb = H.bag('head'); H.model = m; H.F = f; hb.w = 'head'; const lite = BUILD.lod > 0;
  const HS = HEAD_S * (o.scale || 1), HC = v3(0, 1.55 + 0.119 * HS * m.fy, 0.01 + (o.z || 0)); H.headC = HC; H.headS = HS;
  const eyeB = []; for (const s of [1, -1]) eyeB.push(H.addBone('eye' + (s > 0 ? 'L' : 'R'), 'head', v3(s * m.eyeX, m.eyeY, m.eyeZ).multiplyScalar(HS).add(HC)));
  H.eyeB = eyeB; hb.xf = new M4().compose(HC, new Q(), v3(HS, HS, HS));
  const start = hb.count(), nIn = lite ? 3 : 4, nEye = lite ? 4 : 6, nRest = lite ? 4 : 6, half = nIn + nEye + nRest, cols = half * 2;
  const aIn = Math.abs(m.aOfX(m.xIn, 7)), aOut = Math.abs(m.aOfX(m.xOut, 7)), stE = (aOut - aIn) / nEye, pw = Math.log(stE * 1.3 / (PI - aOut)) / Math.log(1 / nRest), colA = new Float32Array(cols + 1);
  for (let i = 0; i <= half; i++) { const a = i <= nIn ? aIn * i / nIn : i <= nIn + nEye ? aIn + stE * (i - nIn) : aOut + (PI - aOut) * Math.pow((i - nIn - nEye) / nRest, pw); colA[half + i] = a; colA[half - i] = -a; }
  const iIn = nIn, iOut = nIn + nEye, rows = [], add = (y, kind = '') => rows.push({ t: m.tOfY(y), y, kind }), addT = (t) => rows.push({ t, y: null, kind: '' }), es = m.es;
  for (const t of lite ? [0, 1.4, 3] : [0, 0.7, 1.4, 2.2, 3, 4]) addT(t); for (const y of lite ? [0.05, 0.0265 * es] : [0.054, 0.037, 0.0225 * es, 0.0125 * es]) add(y);
  add(0.0068 * es, 'U'); add(0.001, 'M'); add(-0.0048 * es, 'L'); for (const y of lite ? [-0.0125 * es] : [-0.0105 * es, -0.0165 * es, -0.0275]) add(y);
  const nt = m.noseTipY, ns = m.noseSubY, my = m.mouthY, chB = K_YF[13] * m.fy;
  for (const y of lite ? [nt, ns, lerp(ns, my, 0.6)] : [nt + 0.0035, nt - 0.002, lerp(nt, ns, 0.62), ns, lerp(ns, my, 0.3), lerp(ns, my, 0.6), my + 0.0048 * m.lip, my + 0.0018]) add(y);
  add(my, 'lipU'); add(my, 'lipL'); for (const y of lite ? [my - 0.0075 * m.lip, my - 0.019, lerp(my, chB, 0.72)] : [my - 0.003, my - 0.0075 * m.lip, my - 0.0125, my - 0.019, lerp(my, chB, 0.55), lerp(my, chB, 0.78), lerp(my, chB, 0.93)]) add(y);
  for (const t of [13, 13.5, 14, 15]) addT(t);
  for (let i = 1; i < rows.length; i++) if (rows[i].t < rows[i - 1].t + 0.02 && !['lipL', 'M', 'L'].includes(rows[i].kind)) { if (rows[i].kind) rows[i - 1].t = Math.min(rows[i - 1].t, rows[i].t - 0.02); else { rows.splice(i, 1); i--; } }
  const nR = rows.length, jU = rows.findIndex((r) => r.kind === 'U'), jL = jU + 2, jM = jU + 1, jLU = rows.findIndex((r) => r.kind === 'lipU'), jLL = jLU + 1, We = crom(m.W, 7), Ee = K_EX[7];
  const ids = new Int32Array((cols + 1) * nR), pos = [], uv = [], sh = [], idx = [], D = { blink: [], smile: [], brow: [], jaw: [] }, p = [0, 0, 0], q = [0, 0, 0], T = [0, 0], lidV = {};
  const jc = [0, -0.012, -0.004], jr = 0.3; // jaw hinge and full-open angle
  for (let j = 0; j < nR; j++) for (let i = 0; i <= cols; i++) {
    const row = rows[j], a = colA[i], ci = Math.abs(i - half); let t = row.t, wd = -1;
    if (row.y !== null && j >= jU - 2 && j <= jL + 2 && ci < half - 2) {
      const xn = We * Math.pow(Math.sin(Math.abs(a)), Ee), e = ci === iIn ? -1 : ci === iOut ? 1 : m.eOfX(xn), fo = 1 - sstep(1, 1.9, Math.abs(e)), oU = (m.lidY(0, e) - rows[jU].y) * fo, oM = (m.lidY(1, e) - rows[jM].y) * fo, oL = (m.lidY(2, e) - rows[jL].y) * fo;
      const off = j === jU ? oU : j === jM ? oM : j === jL ? oL : j === jU - 1 ? oU * 0.5 : j === jU - 2 ? oU * 0.18 : j === jL + 1 ? oL * 0.5 : oL * 0.18;
      if (off) t = m.tOfY(row.y + off); if ((j === jM || j === jL) && (ci === iIn || ci === iOut)) wd = ids[jU * (cols + 1) + i];
    }
    m.base(a, t, p); if (j === jLL && Math.abs(p[0]) >= m.mouthW - 0.0005) wd = ids[jLU * (cols + 1) + i];
    if (wd >= 0) { ids[j * (cols + 1) + i] = wd; continue; }
    m.headUV(p[0], p[1], p[2], T); if (i === 0) T[0] = 0; else if (i === cols) T[0] = 1;
    q[0] = p[0]; q[1] = p[1]; q[2] = p[2]; sculpt(m, q, a);
    if (H.P.build === 'f' && row.y === null && row.t > 13.2) { const q0 = lerp(1, 0.6, sstep(13.3, 14.6, row.t)); q[0] *= q0; q[2] = -0.01 + (q[2] + 0.01) * q0; }
    const vi = pos.length / 3, by = p[1], ax = Math.abs(p[0]), sx = p[0] < 0 ? -1 : 1, back = (1 - Math.cos(a)) * 0.5; pos.push(q[0], q[1], q[2]); uv.push(...headAt(T[0], T[1])); ids[j * (cols + 1) + i] = vi;
    sh.push((row.y === null && row.t > 13.2 ? lerp(0.55, 0.9, back) : 1) * (1 - 0.35 * Math.exp(-(((ax - m.eyeX) / 0.02) ** 2) - (((by - 0.008 * es) / 0.006) ** 2))));
    if (j === jU || j === jU - 1 || j === jL) lidV[j + ':' + i] = vi;
    const wfr = sstep(-0.1, 0.4, Math.cos(a)), mw = m.mouthW, G = (u, v) => Math.exp(-u * u - v * v);
    if (wfr > 0) {
      const gC = G((ax - mw) / 0.014, (by - my) / 0.012), gK = G((ax - 0.04) / 0.02, (by + 0.032) / 0.018), gL = G((ax - m.eyeX) / 0.014, (by + 0.0075) / 0.005), stt = (ax / mw) * Math.exp(-(((by - my) / 0.01) ** 2)) * (ax < mw ? 1 : 0);
      const s = [sx * (0.0046 * gC + 0.0018 * stt + 0.001 * gK) * wfr, (0.0062 * gC + 0.0026 * gK + 0.0012 * gL * (j >= jL ? 1 : 0)) * wfr, (-0.0016 * gC + 0.0022 * gK) * wfr]; if (Math.abs(s[1]) + Math.abs(s[2]) > 1e-5) D.smile.push([vi, ...s]);
      const gB = G((ax - 0.018) / 0.014, (by - m.browY) / 0.011), gO = G((ax - 0.046) / 0.012, (by - m.browY) / 0.01), b = (0.0036 * gB + 0.0016 * gO) * wfr; if (b > 1e-5) D.brow.push([vi, 0, b, 0.0004 * gB]);
      const lat = 1 - sstep(0.6, 1.3, Math.abs(a)); let jw = 0; const c2 = Math.max(0, 1 - (ax / mw) ** 2);
      if (j >= jLL) { const below = sstep(my + 0.002, my - 0.012, by), ins = ax < mw ? lerp(0.4, 0.92, c2) : 0.4 * (1 - sstep(mw, mw + 0.02, ax)); jw = lat * Math.max(below, ins * (1 - sstep(0, 0.012, my - by))); if (row.y === null) jw *= row.t <= 13.5 ? 1 : row.t <= 14 ? 0.6 : 0.15; }
      if (jw > 0.004) { const y = q[1] - jc[1], z = q[2] - jc[2], c = Math.cos(jr), s2 = Math.sin(jr); D.jaw.push([vi, 0, (y * c - z * s2 - y) * jw, (y * s2 + z * c - z) * jw]); }
    }
  }
  for (let i = 0; i <= cols; i++) { const u = lidV[jU + ':' + i], b = lidV[(jU - 1) + ':' + i], l = lidV[jL + ':' + i], ci = Math.abs(i - half); if (ci > iIn && ci < iOut && u !== undefined && l !== undefined) { const d = [0, 1, 2].map((k) => pos[l * 3 + k] - pos[u * 3 + k]); D.blink.push([u, d[0], d[1] * 0.96, d[2] + 0.0006]); D.blink.push([b, d[0] * 0.5, d[1] * 0.45, d[2] * 0.3 + 0.0022]); } }
  for (let j = 0; j < nR - 1; j++) for (let i = 0; i < cols; i++) {
    if (j === jLU) continue; if (j === jU || j === jM) { const c0 = Math.min(Math.abs(i - half), Math.abs(i + 1 - half)); if (c0 >= iIn && c0 < iOut) continue; }
    const a = ids[j * (cols + 1) + i], b = ids[j * (cols + 1) + i + 1], c = ids[(j + 1) * (cols + 1) + i + 1], e = ids[(j + 1) * (cols + 1) + i];
    for (const t of i < half ? [[a, e, c], [a, c, b]] : [[a, e, b], [e, c, b]]) if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) idx.push(...t);
  }
  const wrapG = (ps, u, ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)); if (u) g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g; };
  const hg = wrapG(pos, uv, idx); orientOut(hg, v3(0, 0, 0));
  // expression baked into the rest face
  const put = (g, k, amt) => { const A = g.attributes.position; for (const d of D[k]) A.setXYZ(d[0], A.getX(d[0]) + d[1] * amt, A.getY(d[0]) + d[2] * amt, A.getZ(d[0]) + d[3] * amt); };
  put(hg, 'smile', f.smile); put(hg, 'brow', f.browUp); put(hg, 'jaw', f.open); hg.computeVertexNormals();
  { const N = hg.attributes.normal; for (let j = 0; j < nR; j++) { const a = ids[j * (cols + 1)], b = ids[j * (cols + 1) + cols], x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); } }
  const skinK = [1, 1, 0, 15]; hb.add(hg, 0xffffff, { uv: true, mt: skinK, ao: (i) => sh[i] });
  // eyes: wet balls behind real lids, painted iris, catchlight that stays put
  for (let s = 0; s < 2; s++) { const sx = s ? -1 : 1, R = m.rBall, nu = lite ? 4 : 7, nv = lite ? 3 : 5, rw = [], bn = 'eye' + (s ? 'R' : 'L'), cx = sx * m.eyeX;
    for (let j = 0; j <= nv; j++) { const r = []; for (let i = 0; i <= nu; i++) { const lo = lerp(-88, 88, i / nu) * PI / 180, la = lerp(66, -66, j / nv) * PI / 180; r.push(v3(cx + Math.sin(lo) * Math.cos(la) * R, m.eyeY + Math.sin(la) * R, m.eyeZ + Math.cos(lo) * Math.cos(la) * R)); } rw.push(r); }
    const g = gridG(rw), P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) { const e = eyeAt(0.5 + sx * (P.getX(i) - cx) / (2.1 * R), 0.5 + (P.getY(i) - m.eyeY) / (2.1 * R)); U.setXY(i, e[0], e[1]); }
    orientOut(g, v3(cx, 0, 0)); hb.add(g, 0xffffff, { uv: true, mt: [1, 1, 0, 10], w: bn, ao: (i) => lerp(1, 0.55, sstep(-0.001, 0.0068 * es, P.getY(i))) });
    hb.add(sphG(6, 4), 0xffffff, { p: [cx + 0.0034 * es, 0.0026 * es, m.eyeZ + R * 0.955], s: [0.0017 * es, 0.0017 * es, 0.0006], mt: [0.2, 0, 1.2, 0] }); hb.add(sphG(5, 3), 0xffffff, { p: [cx - 0.0028 * es, -0.0026 * es, m.eyeZ + R * 0.965], s: [0.0008 * es, 0.0008 * es, 0.0005], mt: [0.2, 0, 0.7, 0] });
    const b = [cx - 0.0155 * es, cx + 0.0155 * es], zb = m.eyeZ - 0.02 * R; hb.add(wrapG([b[0], 0.012 * es, zb, b[1], 0.012 * es, zb, b[1], -0.011 * es, zb, b[0], -0.011 * es, zb], null, [0, 2, 1, 0, 3, 2]), shade(f.skin, 0.35), { mt: MT.skin });
    // lash line along the upper lid, rides the blink
    const l0 = hb.count(), lp = []; const nL = lite ? 5 : 9; for (let i = 0; i <= nL; i++) { const e = lerp(-0.98, 1.06, i / nL), x = m.xOfE(e), y = m.lidY(0, Math.min(1, e)) + (e > 1 ? 0.0006 : 0), dd = m.rLid ** 2 - (x - m.eyeX) ** 2 - y * y; lp.push(v3(sx * x, y, m.eyeZ + Math.sqrt(Math.max(0, dd)) + 0.0004)); }
    const lg = sweep(lp, (u) => (0.0009 + 0.0011 * (f.lashAmt ?? 0.6) * Math.sin(u * PI * 0.8)) * es * (u > 0.98 ? 0.4 : 1), 5, 0.7), lP = lg.attributes.position; hb.add(lg, f.lash, { mt: [0.6, 0, 0, 0] });
    for (let i = 0; i < lP.count; i++) { const e = clamp(m.eOfX(Math.abs(lP.getX(i))), -1, 1), dy = (m.lidY(2, e) - m.lidY(0, e)) * 0.96; D.blink.push([l0 - start + i, 0, dy, 0.0004]); }
  }
  // mouth: dark pocket, upper teeth, tongue hint
  { const mw = m.mouthW, z0 = m.facePoint(0, my, p)[2], arch = (x, d) => { m.facePoint(x, my, p); return p[2] - d; }, X = [-1.12, -0.7, -0.35, 0, 0.35, 0.7, 1.12], pk = [], ti = [];
    const bowl = [[0.0035, 0.012], [-0.004, 0.02], [-0.013, 0.022], [-0.019, 0.012]].map(([dy, dz]) => X.map((k) => { const x = k * mw, e = 1 - Math.min(1, k * k) * 0.75; return v3(x, my + (dy > 0 ? dy + f.smile * 0.0058 * Math.min(1, k * k) : dy * e + f.smile * 0.004 * Math.min(1, k * k)), arch(x, 0.0012 + dz * (1 - Math.pow(Math.min(1, Math.abs(k)), 1.5)))); }));
    X.forEach((k, i) => { if (i < X.length - 1) { const a = i * 2; ti.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }); void pk;
    { const bg = gridG(bowl), N = bg.attributes.normal; let s = 0; for (let i = 0; i < N.count; i++) s += N.getZ(i); if (s < 0) { const q = bg.index.array; for (let i = 0; i < q.length; i += 3) { const t = q[i + 1]; q[i + 1] = q[i + 2]; q[i + 2] = t; } bg.computeVertexNormals(); } hb.add(bg, 0x42101a, { mt: [0.5, 0, 0, 0] }); }
    { const bk = [0.014, 0.004, -0.008, -0.019].map((dy) => X.map((q) => v3(q * mw * 1.12, my + dy, arch(q * mw * 1.12, 0.017 - 0.004 * q * q)))), g = gridG(bk), N = g.attributes.normal; let s = 0; for (let i = 0; i < N.count; i++) s += N.getZ(i); if (s < 0) { const q = g.index.array; for (let i = 0; i < q.length; i += 3) { const t = q[i + 1]; q[i + 1] = q[i + 2]; q[i + 2] = t; } g.computeVertexNormals(); } hb.add(g, 0x2a0a10, { mt: [0.8, 0, 0, 0] }); }
    if (f.open > 0.02 || f.teeth) { const tt = []; X.forEach((k0) => { const k = k0 / 1.12, x = k * mw * 0.86, z = arch(x, 0.0016 + 0.0032 * (1 - Math.abs(k) ** 1.5)), up = f.smile * 0.0050 * k * k; tt.push(x, my + 0.003 + up, z, x, my - 0.0056 * (1 - 0.6 * k * k) + up, z - 0.0006); }); hb.add(orientOut(wrapG(tt, null, ti.slice()), v3(0, my, -0.05)), 0xfaf6ee, { mt: [0.22, 0, 0.08, 0] }); }
    void z0; }
  // ears
  if (f.earSize > 0) for (const sx of [1, -1]) for (let layer = 0; layer < 2; layer++) {
    const eh = 0.031 * f.earSize, nu = lite ? 3 : 5, nv = lite ? 4 : 7; m.base(sx * 1.62, m.tOfY(-0.007), p); const ex0 = Math.abs(p[0]) - 0.003, rw = [];
    for (let j = 0; j <= nv; j++) { const r = [], qy = lerp(1, -1, j / nv), pr = Math.pow(Math.max(0, 1 - qy * qy), 0.55) * (qy < 0 ? lerp(0.62, 1, 1 + qy) : 1); for (let i = 0; i <= nu; i++) { const u = i / nu, l = 0.0018 * (1 - Math.abs(qy)) + u * (eh * pr + 0.0015), bowl = -0.0055 * Math.exp(-(((u - 0.36) / 0.22) ** 2) - (((qy + 0.1) / 0.5) ** 2)) + 0.004 * sstep(0.68, 1, u) * (1 - 0.6 * sstep(0, -0.8, qy)), out = layer ? -0.0032 * (0.3 + 0.7 * Math.sin(PI * u)) : bowl; r.push(v3(sx * (ex0 + Math.sin(0.3) * l + Math.cos(0.3) * out), -0.011 + qy * eh - 0.004 * u * (1 - qy * qy), 0.008 - Math.cos(0.3) * l + Math.sin(0.3) * out)); } rw.push(r); }
    const g = gridG(rw), sg = layer ? 1 : -1; orientOut(g, v3(sx * (ex0 + sg * 0.05), -0.011, 0.006 + sg * 0.015)); hb.add(g, (x, y, z) => mixHex(f.skin, shade(f.skin, 0.62), layer ? 0.3 : 0.25), { mt: MT.skin }); }
  if (hair) hair(hb, m.S, m); hb.xf = null;
  H.face = { D, start, HS, cur: { blink: 0, smile: f.smile, brow: f.browUp, jaw: f.open }, base: { smile: f.smile, brow: f.browUp, jaw: f.open } };
  return m;
}
// animated face: set({ blink, smile, brow, jaw }) edits only the vertices that move
function faceCtl(H) {
  const F = H.face, mesh = H.meshes.head; if (!F || !mesh) return null; const pa = mesh.geometry.attributes.position, A = pa.array, cur = { blink: 0, smile: F.base.smile, brow: F.base.brow, jaw: F.base.jaw };
  let nb = 1.5 + Math.random() * 3, bt = -1, sx = 0, sy = 0, tx = 0, ty = 0, ns = 1;
  const set = (k, v) => { const d = v - cur[k]; if (Math.abs(d) < 0.012 && !(v === 0 && cur[k] !== 0)) return false; cur[k] = v; const q = d * F.HS; for (const e of F.D[k]) { const i = (F.start + e[0]) * 3; A[i] += e[1] * q; A[i + 1] += e[2] * q; A[i + 2] += e[3] * q; } return true; };
  return { set, step(t, dt, tgt) {
    if (bt < 0 && (nb -= dt) <= 0) bt = 0; let b = 0; if (bt >= 0) { bt += dt; const u = bt / 0.2; if (u >= 1) { bt = -1; nb = 2 + 4 * Math.random(); } else b = Math.sin(u * PI); }
    const e = Math.min(1, dt * 7); let ch = set('blink', b); for (const k of ['smile', 'brow', 'jaw']) { const g = F.base[k] + (tgt[k] || 0); ch = set(k, Math.abs(g - cur[k]) < 0.014 ? cur[k] : lerp(cur[k], g, Math.max(e, 0.02))) || ch; }
    if (ch) pa.needsUpdate = true;
    if ((ns -= dt) <= 0) { ns = 0.7 + Math.random() * 2.4; const c = Math.random() < 0.5; tx = c ? 0 : (Math.random() - 0.5) * 0.5; ty = c ? 0 : (Math.random() - 0.5) * 0.2; }
    const q = Math.min(1, dt * 22); sx += (tx - sx) * q; sy += (ty - sy) * q; for (const eb of H.eyeB) eb.rotation.set(sy, sx, 0);
  } };
}
// paints skin, lips, brows, sockets and irises. extra(P, model) can add masks, paint or stubble on top.
function paintFace(P, H) {
  const f = H.F, m = H.model, S = P.S, { C, Z, M } = P, R = ATLAS.H, mx = (px) => px * S; if (!f) return;
  for (const g of [C, Z, M]) { g.save(); g.beginPath(); g.rect(mx(R[0]), mx(R[1]), mx(R[2]), mx(R[3])); g.clip(); }
  C.fillStyle = css(f.skin); C.fillRect(mx(R[0]), mx(R[1]), mx(R[2]), mx(R[3])); M.fillStyle = 'rgb(128,0,0)'; M.fillRect(mx(R[0]), mx(R[1]), mx(R[2]), mx(R[3])); Z.fillStyle = 'rgb(128,128,128)'; Z.fillRect(mx(R[0]), mx(R[1]), mx(R[2]), mx(R[3]));
  const at = (x, y) => P._pt('H', [x, y]), dab = (x, y, rx, ry, col, a) => { const p = at(x, y), k = PXM.H * P.k; C.save(); C.translate(p[0], p[1]); C.scale(rx * k, ry * k); const g = C.createRadialGradient(0, 0, 0, 0, 0, 1); const c = css(col); g.addColorStop(0, c + Math.round(a * 255).toString(16).padStart(2, '0')); g.addColorStop(1, c + '00'); C.fillStyle = g; C.fillRect(-1, -1, 2, 2); C.restore(); };
  const dk = mixHex(shade(f.skin, 0.55), 0x7a2c14, 0.3), warm = mixHex(f.skin, f.blush, 0.6), lite = mixHex(f.skin, 0xfff2dc, 0.35);
  for (let i = 0; i < 260; i++) { const x = (hash2(i, 2) - 0.5) * 0.15, y = lerp(-0.12, 0.09, hash2(i, 4)); dab(x, y, 0.004 + 0.006 * hash2(i, 6), 0.004 + 0.006 * hash2(i, 8), hash2(i, 5) > 0.5 ? warm : shade(f.skin, 0.88), 0.1); }
  for (const s of [1, -1]) {
    dab(s * m.eyeX, 0.007 * m.es, 0.02 * m.es, 0.0125 * m.es, dk, 0.4); dab(s * 0.0155, 0.004, 0.009, 0.012, dk, 0.32); dab(s * m.eyeX, -0.011 * m.es, 0.016, 0.007, dk, 0.2);
    dab(s * 0.044, -0.03, 0.024, 0.02, f.blush, f.blushAmt * 0.8); dab(s * 0.052, -0.06 * m.fy, 0.016, 0.026, dk, 0.16); dab(s * 0.0068 * m.noseW, m.noseSubY + 0.002, 0.0042, 0.003, shade(f.skin, 0.2), 0.75); dab(s * 0.016 * m.noseW, m.noseTipY - 0.004, 0.004, 0.008, dk, 0.35);
    dab(s * 0.049, -0.014, 0.014, 0.009, lite, 0.4);
    dab(s * 0.0125 * m.noseW, -0.016, 0.0055, 0.02, dk, 0.42); dab(s * 0.006, m.noseSubY - 0.001, 0.009, 0.004, dk, 0.4);
    P.soft('H', [[s * 0.063, -0.045], [s * 0.05, -0.09 * m.fy], [s * 0.02, -0.114 * m.fy]], 0.014, dk, 0.16);
    // lid crease
    const lc = []; for (let i = 0; i <= 8; i++) { const e = lerp(-0.92, 1.05, i / 8); lc.push([s * m.xOfE(e), m.lidY(0, Math.min(1, e)) + 0.0042 * m.es * Math.sin((i / 8) * PI * 0.9 + 0.2)]); } P.line('H', lc, 0.0011, { c: shade(f.skin, 0.45), a: 0.7, sm: true, sym: false, h: -22 });
    const ll = []; for (let i = 0; i <= 8; i++) { const e = lerp(-0.95, 1, i / 8); ll.push([s * m.xOfE(e), m.lidY(2, e) - 0.0008]); } P.line('H', ll, 0.0013, { c: shade(f.lash === undefined ? 0x201010 : f.lash, 1.3), a: 0.5, sm: true });
    // brow: many short hairs
    if (f.browTh > 0) for (let i = 0; i < 70; i++) { const u = i / 69, j = hash2(i, 3 + s), x = lerp(0.0125, 0.0525, u), y = m.browY + 0.0065 * f.browArch * Math.sin(Math.min(1, u * 1.25) * PI * 0.75) - 0.011 * u * u * u - f.browTilt * (0.5 - u) * 0.012, th = 0.0062 * f.browTh * (0.55 + 0.6 * Math.sin(Math.min(1, u * 1.6 + 0.25) * PI * 0.55)) * (1 - 0.72 * u * u); const y0 = y + (j - 0.5) * th; P.line('H', [[s * x, y0], [s * (x + 0.0065), y0 + lerp(0.0032, -0.0008, u)]], 0.0014, { c: mixHex(f.browCol, shade(f.browCol, 0.6), j), a: 0.8, h: 14 }); }
  }
  dab(0, m.noseTipY, 0.012, 0.011, f.blush, 0.22); dab(0, 0.055, 0.04, 0.02, lite, 0.35); dab(0, -0.006, 0.0045, 0.03, lite, 0.6); dab(0, m.chinY + 0.016, 0.02, 0.006, dk, 0.25); dab(0, m.chinY, 0.014, 0.01, lite, 0.35);
  { const mw = m.mouthW, my = m.mouthY, L = m.lip, up = [], lo = []; for (let i = 0; i <= 12; i++) { const k = i / 6 - 1, t = Math.max(0, 1 - k * k); up.push([k * mw, my + 0.0068 * L * Math.pow(t, 0.8) - 0.0012 * Math.exp(-k * k * 40)]); lo.push([k * mw, my - 0.0092 * L * Math.pow(t, 0.7)]); }
    const mid = up.map((p) => [p[0], my]); P.fill('H', [...up, ...mid.slice().reverse()], { c: shade(f.lip, 0.8), r: 0.42 }); P.fill('H', [...lo, ...mid.slice().reverse()], { c: f.lip, r: 0.36 }); P.line('H', mid, 0.0014, { c: shade(f.lip, 0.35) }); dab(0, my - 0.0045 * L, 0.01, 0.002, 0xffffff, 0.22); }
  if (f.freckles) for (let i = 0; i < 60; i++) { const x = (hash2(i, 21) - 0.5) * 0.105, y = -0.012 - 0.026 * hash2(i, 22); dab(x, y, 0.0017, 0.0015, f.freckles, 0.65); }
  if (f.stubble) for (let i = 0; i < 900; i++) { const x = (hash2(i, 31) - 0.5) * 0.13, y = lerp(-0.125, -0.05, hash2(i, 32)) * m.fy; if (Math.abs(x) < 0.03 && y > m.mouthY - 0.01 && y < m.mouthY + 0.008) continue; if (y > -0.06 * m.fy && Math.abs(x) > 0.02 && Math.abs(x) < 0.05) continue; dab(x, y, 0.0018, 0.0018, f.browCol, 0.35 * f.stubble); }
  if (f.hairRoot !== null) { C.fillStyle = css(f.hairRoot); const pts = []; for (let i = 0; i <= 60; i++) { const th = lerp(-PI, PI, i / 60), s = Math.abs(th) / PI, g = s <= 1 / 3 ? 1.86 * s : 0.62 + (s - 1 / 3) * 0.57, q = headAt(0.5 + 0.5 * Math.sign(th) * g, (m.hairY(th) + 0.002 - HY0) / (HY1 - HY0)); pts.push([mx(q[0]), mx(q[1])]); } C.beginPath(); C.moveTo(mx(R[0]) - 4, mx(R[1]) - 4); for (const q of pts) C.lineTo(q[0], q[1]); C.lineTo(mx(R[0] + R[2]) + 4, mx(R[1]) - 4); C.closePath(); C.fill(); }
  for (const g of [C, Z, M]) g.restore();
  // iris disc
  { const E = ATLAS.E, x = mx(E[0]), y = mx(E[1]), w = mx(E[2]), cx = x + w / 2, cy = mx(E[1] + E[3] / 2), r = w * 0.232 * (f.irisSize || 1); C.fillStyle = '#f4f1ee'; C.fillRect(x, y, w, mx(E[3])); M.fillStyle = 'rgb(18,0,0)'; M.fillRect(x, y, w, mx(E[3])); Z.fillStyle = 'rgb(128,128,128)'; Z.fillRect(x, y, w, mx(E[3]));
    let g = C.createRadialGradient(cx, cy, r, cx, cy, w * 0.5); g.addColorStop(0, 'rgba(214,170,160,0)'); g.addColorStop(1, 'rgba(206,140,128,.8)'); C.fillStyle = g; C.fillRect(x, y, w, w);
    g = C.createRadialGradient(cx, cy + r * 0.25, r * 0.15, cx, cy, r); g.addColorStop(0, css(f.iris2)); g.addColorStop(0.55, css(mixHex(f.iris2, f.iris, 0.6))); g.addColorStop(0.86, css(f.iris)); g.addColorStop(1, css(shade(f.iris, 0.22))); C.fillStyle = g; C.beginPath(); C.arc(cx, cy, r, 0, TAU); C.fill();
    for (let i = 0; i < 70; i++) { const a = i / 70 * TAU + hash2(i, 1) * 0.1; C.strokeStyle = hash2(i, 2) > 0.5 ? 'rgba(255,255,255,.22)' : 'rgba(0,0,20,.2)'; C.lineWidth = Math.max(0.8, w * 0.006); C.beginPath(); C.moveTo(cx + Math.cos(a) * r * 0.45, cy + Math.sin(a) * r * 0.45); C.lineTo(cx + Math.cos(a) * r * (0.75 + 0.2 * hash2(i, 3)), cy + Math.sin(a) * r * (0.75 + 0.2 * hash2(i, 3))); C.stroke(); }
    C.fillStyle = '#06060c'; C.beginPath(); C.arc(cx, cy, r * 0.44, 0, TAU); C.fill();
    if (f.irisGlow) { M.fillStyle = `rgb(18,0,${(f.irisGlow * 255) | 0})`; M.beginPath(); M.arc(cx, cy, r, 0, TAU); M.fill(); } }
}

// ------------------------------------------------------------------ hair
// tapered strand clump rooted on the scalp; tip = offset in head units. Flat side lies on the head, with strand grain.
export function lock(bag, S, az, el, tip, r0, col, o = {}) {
  const a = S(az, el, o.off ?? -0.002, new V3()), n = a.clone().sub(v3(0, 0.02, -0.005)).normalize(), d = a.clone().add(v3(tip[0], tip[1], tip[2]));
  const mid = a.clone().lerp(d, 0.42).addScaledVector(n, o.lift ?? 0.012).add(v3(o.bx || 0, o.by || 0, o.bz || 0)), k = BUILD.lod ? 3 : (o.n || 5);
  const pts = curvePts([a, mid, d], k), pw = o.pow || 0.6, f = (u) => r0 * (0.16 + 0.84 * sstep(-0.04, 0.34, u)) * Math.pow(1 - u, pw) + 0.0006;
  const g = sweep(pts, f, BUILD.lod ? 3 : (o.rs || 4), o.flat ?? 0.42, { ref: n, twist: o.twist ? (u) => o.twist * u : null });
  bag.add(g, col, { mt: o.mt || MT.hair, uv: true, ...(o.w ? { w: o.w } : {}) });
}
// scalp-hugging base layer that follows the hairline, with combed ridges
export function hairCap(bag, F, col, o = {}) {
  const m = bag.H.model, lite = BUILD.lod > 0, NA = lite ? 14 : 24, NE = lite ? 4 : 7, rows = [], p = [0, 0, 0], ln = o.line || m.hairY, vol = o.vol ?? 0.008, n = new V3();
  for (let j = 0; j <= NE; j++) rows.push([]);
  for (let i = 0; i <= NA; i++) { const a = -PI + i / NA * TAU; let lo = 0, hi = 15; for (let k = 0; k < 14; k++) { const t = (lo + hi) / 2; m.base(a, t, p); if (p[1] > ln(Math.atan2(p[0], p[2] + 0.012))) lo = t; else hi = t; }
    for (let j = 0; j <= NE; j++) { const k = j / NE; m.base(a, lo * k, p); n.set(p[0], p[1] - 0.02, p[2] + 0.005).normalize(); const th = (0.0005 + vol * Math.pow(sstep(1.02, 0.6, k), 0.7)) * (1 + (o.ridge ?? 0.3) * Math.sin(a * (o.rn || 13) + k * 3)); rows[j].push(v3(p[0], p[1], p[2]).addScaledVector(n, th)); } }
  const g = gridG(rows, { uvf: (a, b) => [a * 3, b * 0.2] }); orientOut(g, v3(0, 0.02, -0.005)); bag.add(g, col, { mt: o.mt || MT.hair, uv: true, ...(o.w ? { w: o.w } : {}) }); return m.S;
}

// ------------------------------------------------------------------ finish: meshes, skeleton bind
export function finish(H, matMap) {
  H.root.updateMatrixWorld(true); H.skeleton = new THREE.Skeleton(H.names.map((n) => H.bones[n]));
  for (const [key, mat] of Object.entries(matMap)) {
    const bag = H.bags[key]; if (!bag || !bag.g.length) continue;
    const m = new THREE.SkinnedMesh(bag.build(), mat); m.boundingSphere = new THREE.Sphere(v3(0, 0.95, 0), 1.7); m.boundingBox = new THREE.Box3(v3(-0.5, 0, -0.4), v3(0.5, 1.88, 0.4)); m.userData.mat = key === 'head' ? 'skin' : 'cloth'; m.userData.matLocked = true;
    H.root.add(m); m.bind(H.skeleton, m.matrixWorld); H.meshes[key] = m; if (BUILD.debug) console.warn(key + ' ' + bag.g.map((g) => g.index.count / 3 + (g.tag || '')).join(' '));
  }
  H.restQ = {}; for (const n of H.names) H.restQ[n] = H.bones[n].quaternion.clone();
  H.restP = {}; for (const n of H.names) H.restP[n] = H.bones[n].position.clone();
  H.root.scale.setScalar(H.P.scale); H.bags = {};
}

// ------------------------------------------------------------------ poses (authored with build-time IK)
const _q1 = new Q(), _q2 = new Q(), _v1 = new V3(), _v2 = new V3(), _v3 = new V3();
function resetPose(H) { for (const n of H.names) { H.bones[n].quaternion.copy(H.restQ ? H.restQ[n] : new Q()); H.bones[n].position.copy(H.restP ? H.restP[n] : H.bones[n].position); } }
function worldPos(b, out) { b.updateWorldMatrix(true, false); return out.setFromMatrixPosition(b.matrixWorld); }
function worldQ(b, out) { b.updateWorldMatrix(true, false); return b.getWorldQuaternion(out); }
function aimBone(b, child, target) { // rotate bone b so that its child joint points at target (world)
  const pq = new Q(); if (b.parent) worldQ(b.parent, pq);
  const bp = worldPos(b, new V3()), cp = worldPos(child, new V3());
  const cur = cp.sub(bp).normalize(), want = target.clone().sub(bp).normalize();
  const d = new Q().setFromUnitVectors(cur, want), wq = worldQ(b, new Q());
  b.quaternion.copy(pq.clone().invert().multiply(d.multiply(wq)));
  b.updateWorldMatrix(false, true);
}
function twoBone(H, a, b, c, target, pole) {
  const A = H.bones[a], Bn = H.bones[b], Cn = H.bones[c];
  const pa = worldPos(A, new V3()), pb = worldPos(Bn, new V3()), pc = worldPos(Cn, new V3());
  const la = pa.distanceTo(pb), lb = pb.distanceTo(pc);
  const dv = target.clone().sub(pa), d = clamp(dv.length(), 0.02, la + lb - 1e-4); dv.normalize();
  const ca = clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1), sa = Math.sqrt(1 - ca * ca);
  const pv = pole.clone().sub(pa); pv.addScaledVector(dv, -pv.dot(dv)); if (pv.lengthSq() < 1e-8) pv.set(0, 0, 1); pv.normalize();
  const elbow = pa.clone().addScaledVector(dv, ca * la).addScaledVector(pv, sa * la);
  aimBone(A, Bn, elbow);
  aimBone(Bn, Cn, pa.clone().addScaledVector(dv, d));
}
function setWorldRot(b, euler) { const pq = worldQ(b.parent, new Q()); b.quaternion.copy(pq.invert().multiply(new Q().setFromEuler(new E(euler[0], euler[1], euler[2], 'YXZ')))); b.updateWorldMatrix(false, true); }
const eul = (r) => new Q().setFromEuler(new E(r[0] || 0, r[1] || 0, r[2] || 0, 'YXZ'));
/* spec: { hips:[dx,dy,dz], hipsR:[x,y,z], spine, chest, neck, head, clavL, clavR,
   handL:{t:[x,y,z], pole:[x,y,z], rot:[x,y,z] (local)}, handR, footL:{t:[x,y,z], pole, rot:[x,y,z] (world euler)}, footR,
   bones:{name:[x,y,z]} extra local eulers } -- t/pole in hero space (rest units) */
export function definePose(H, name, spec) {
  const sc = H.root.scale.x; H.root.scale.setScalar(1);
  resetPose(H);
  const B = H.bones;
  if (spec.hips) B.hips.position.add(v3(...spec.hips));
  const rot = (n, r) => { if (r) B[n].quaternion.multiply(eul(r)); };
  rot('hips', spec.hipsR); rot('spine', spec.spine); rot('chest', spec.chest); rot('neck', spec.neck); rot('head', spec.head); rot('clavL', spec.clavL); rot('clavR', spec.clavR);
  H.root.updateMatrixWorld(true);
  for (const L of ['L', 'R']) {
    const h = spec['hand' + L];
    if (h) { twoBone(H, 'arm' + L, 'fore' + L, 'hand' + L, v3(...h.t), v3(...(h.pole || [L === 'L' ? 0.5 : -0.5, 1.2, -0.6]))); if (h.rot) rot('hand' + L, h.rot); if (h.wrot) setWorldRot(B['hand' + L], h.wrot); }
    const f = spec['foot' + L];
    if (f) { twoBone(H, 'thigh' + L, 'shin' + L, 'foot' + L, v3(...f.t), v3(...(f.pole || [0, 0.5, 1.5]))); setWorldRot(B['foot' + L], f.rot || [0, 0, 0]); }
  }
  if (spec.bones) for (const [n, r] of Object.entries(spec.bones)) rot(n, r);
  const q = {}, hp = B.hips.position.clone();
  for (const n of H.names) q[n] = B[n].quaternion.clone();
  H.poses[name] = { q, hp };
  resetPose(H); H.root.scale.setScalar(sc); H.root.updateMatrixWorld(true);
}

// ------------------------------------------------------------------ runtime
// returns an animator: anim(dt, t, castK) -> state {fly, air}. Sets every bone from blended poses + overlays.
export function animator(H, opt = {}) {
  const names = H.names, B = H.bones, P = H.poses, st = { fly: 0, air: 0, cast: 0, sig: 0 };
  const tq = new Q(), oq = new Q(), oe = new E(0, 0, 0, 'YXZ'), hp = new V3();
  const body = names.filter((n) => P.idle.q[n]);
  const over = opt.overlay || (() => null);
  return (dt, t, castK, sigOn) => {
    const g = H.group, par = g.parent;
    const air = g.position.y < -0.5 ? 1 : 0, flyT = par && air ? clamp((par.rotation.x - 0.15) / 0.85) : 0;
    const e = Math.min(1, dt * 5);
    st.air += (air - st.air) * e; st.fly += (flyT - st.fly) * e; st.cast = castK; st.sig += ((sigOn && !air ? 1 : 0) - st.sig) * Math.min(1, dt * 6);
    const a = st.air, f = st.fly, c = castK, sg = st.sig;
    for (let i = 0; i < body.length; i++) {
      const n = body[i], b = B[n];
      tq.copy(P.idle.q[n]);
      if (sg > 0.001) tq.slerp(P.sig.q[n], sg);
      if (a > 0.001 && P.hover) tq.slerp(P.hover.q[n], a);
      if (f > 0.001) tq.slerp(P.fly.q[n], f);
      if (c > 0.001) { oq.copy(P.cast.q[n]); if (P.castFly && f > 0.001) oq.slerp(P.castFly.q[n], f); tq.slerp(oq, c); }
      b.quaternion.copy(tq);
    }
    hp.copy(P.idle.hp); if (sg > 0.001) hp.lerp(P.sig.hp, sg); if (P.hover) hp.lerp(P.hover.hp, a); hp.lerp(P.fly.hp, f); hp.lerp(P.cast.hp, c * (1 - f)); B.hips.position.copy(hp);
    // breathing + idle life
    const br = Math.sin(t * 1.6), sway = Math.sin(t * 0.45), calm = 1 - f;
    oe.set(0.018 * br, 0.03 * Math.sin(t * 0.31) * calm, 0.012 * sway * calm); oq.setFromEuler(oe); B.chest.quaternion.multiply(oq);
    oe.set(0.02 * Math.sin(t * 0.53 + 1) - 0.004 * br, 0.09 * Math.sin(t * 0.27) * calm * (1 - c), 0.03 * Math.sin(t * 0.41 + 0.4) * calm); oq.setFromEuler(oe); B.head.quaternion.multiply(oq);
    oe.set(0, 0, 0.012 * br * calm); oq.setFromEuler(oe); B.clavL.quaternion.multiply(oq); oe.set(0, 0, -0.012 * br * calm); oq.setFromEuler(oe); B.clavR.quaternion.multiply(oq);
    if (a > 0.01) { // flutter the legs while airborne
      const fl = 0.06 * a * (1 - 0.5 * f);
      oe.set(fl * Math.sin(t * 2.1), 0, 0); oq.setFromEuler(oe); B.thighL.quaternion.multiply(oq);
      oe.set(fl * Math.sin(t * 2.1 + 2.4), 0, 0); oq.setFromEuler(oe); B.thighR.quaternion.multiply(oq);
      B.hips.position.y += 0.012 * Math.sin(t * 1.4) * a * (1 - f);
    }
    over(t, dt, st);
    return st;
  };
}
// wave a chain (cape, tails, hair): base pitch + travelling wave. dir: +1 lifts away behind (+X rotation)
export function waveChain(H, key, t, o) {
  const ch = H.chains[key]; if (!ch) return;
  const n = ch.names.length;
  for (let i = 0; i < n; i++) {
    const b = H.bones[ch.names[i]], k = i / Math.max(1, n - 1);
    const x = (o.pitch || 0) * (i === 0 ? 1 : (o.pitchFall ?? 0.35)) + (o.amp || 0) * Math.sin(t * (o.speed || 2) - i * (o.lag || 0.8) + (o.ph || 0)) * (0.4 + 0.6 * k);
    const z = (o.side || 0) * Math.sin(t * (o.speed || 2) * 0.73 - i * 0.9 + 1.3 + (o.ph || 0)) * (0.3 + k);
    const y = (o.twist || 0) * Math.sin(t * (o.speed || 2) * 0.6 - i * 0.7 + (o.ph || 0));
    _e.set(x, y, z); b.quaternion.setFromEuler(_e);
  }
}
const _e = new E(0, 0, 0, 'YXZ');
export function castCtl(dur = 0.7) {
  let t = 0;
  return { go() { t = dur; }, step(dt) { if (t <= 0) return 0; t = Math.max(0, t - dt); const x = 1 - t / dur; return Math.min(1, Math.sin(x * Math.PI) * 1.6); } };
}
// count draw calls / triangles (for QA)
export function budget(group) { let calls = 0, tris = 0; group.traverse((o) => { if (o.isMesh && o.visible) { calls++; const g = o.geometry, n = g.index ? g.index.count : g.attributes.position.count; tris += n / 3 * (o.isInstancedMesh ? o.count : 1); } }); return { calls, tris: Math.round(tris) }; }


// standard assembly: atlas, materials, bind, face, pose animator, glow pulse
// o: { id, paint(P), face(P, model), glowBase, gloveColor, cape (material opts), extraMats, overlay, update, onCast, api, expr }
export function assemble(H, o) {
  const key = o.id + ':' + ATLAS_SIZE(); let at = o.id && ATLAS_CACHE.get(key);
  if (!at && typeof document !== 'undefined') { const P = new Painter(H, ATLAS_SIZE()); if (o.paint) o.paint(P); if (H.look && typeof H.look.boot === 'number' && !H.look.noFeet) P.band('L', 0.9, 1.01, { c: H.look.boot, r: 0.45, h: 0 }); paintFace(P, H); if (o.face) o.face(P, H.model); at = P.bake(); if (o.id) ATLAS_CACHE.set(key, at); }
  const gb = o.glowBase ?? 1, mo = { sheen: o.sheen, sheenAmt: o.sheenAmt, knit: o.knit, vert: o.vert };
  for (const k of ['sheen', 'sheenAmt', 'knit', 'vert']) if (mo[k] === undefined) delete mo[k];
  const mats = { suit: heroMat(at, { ...mo, ...(o.suitMat || {}) }), head: heroMat(at, { ...mo, sheenAmt: 0 }), cape: heroMat(null, { ...mo, sheenAmt: 0.05, side: THREE.DoubleSide, ...(o.cape || {}) }), ...(o.extraMats || {}) };
  H.mats = mats; H.atlas = at; finish(H, mats);
  const face = faceCtl(H), cc = castCtl(o.castDur || 0.7), ex = { smile: 0, brow: 0, jaw: 0 }; let k = 0;
  const anim = animator(H, { overlay: (t, dt, st) => { if (o.overlay) o.overlay(t, dt, st); } });
  const api = {
    group: H.group, gloveColor: o.gloveColor, kit: H, sig: false,
    cast() { cc.go(); if (o.onCast) o.onCast(); },
    setLit(v) { for (const n in mats) { const U = mats[n].userData.U; if (U) U.uLit.value = v; } },
    signature(on) { api.sig = !!on; },
    update(dt, t) {
      dt = Math.min(dt || 0, 0.1); k = cc.step(dt); const st = anim(dt, t, k, api.sig);
      if (face) { ex.smile = 0.12 * Math.sin(t * 0.4) + 0.35 * st.sig; ex.brow = 0.25 * Math.max(0, Math.sin(t * 0.33 + 1)) + 0.5 * st.sig + 0.6 * k; ex.jaw = 0.4 * k + 0.12 * st.sig; if (o.expr) o.expr(ex, st, k, t); face.step(t, dt, ex); }
      const g = gb * (0.88 + 0.12 * Math.sin(t * 2.2)) + 1.6 * k + 0.35 * st.sig; for (const n in mats) { const U = mats[n].userData.U; if (U) U.uGlow.value = g; }
      if (o.update) o.update(dt, t, st, k);
    },
    ...(o.api || {}),
  };
  api.update(0, 0);
  return api;
}

// ------------------------------------------------------------------ cape or coat tail on a bone chain: hangs from the shoulders, deep folds, lined
// o: { top, bot, wTop, wBot, z0, zb, bones, cols, rows, hem(u)->dy, outer(u,v)->hex, inner(u,v)->hex, bag, wrap, key, folds, mt, x, xb, hug }
export function cape(H, o) {
  const key = o.key || 'cape', nb = o.bones || 5, pts = [], lite = BUILD.lod > 0;
  for (let i = 0; i < nb; i++) { const t = i / (nb - 1); pts.push(v3((o.x || 0) + (o.xb || 0) * t, lerp(o.top, o.bot, t), lerp(o.z0, o.zb, t))); }
  H.addChain(key, o.parent || 'chest', pts);
  const bag = H.bag(o.bag || 'cape'), wfn = chainWeight(H, key, o.parent || 'chest', 0.7), Cn = Math.round((o.cols || 15) * (lite ? 0.6 : 1)), R = Math.round((o.rows || 9) * (lite ? 0.6 : 1)), grid = [], fk = o.fk || 4.5, tmp = new V3();
  for (let j = 0; j <= R; j++) { const v = j / R, row = []; for (let i = 0; i <= Cn; i++) {
    const u = i / Cn, e = (u - 0.5) * 2, w = lerp(o.wTop, o.wBot, Math.pow(v, 0.75)), fa = 0.03 * (o.folds ?? 1) * sstep(0, 0.35, v) * (0.6 + 0.4 * v), ph = e * fk * PI * 0.5 + 0.35 * Math.sin(v * 3);
    let x = (o.x || 0) + (o.xb || 0) * v + e * w + 0.35 * fa * Math.sin(2 * ph), y = lerp(o.top, o.bot, v) - (o.hem ? o.hem(u) * sstep(0.55, 1, v) : 0), z = lerp(o.z0, o.zb, v) + e * e * (o.wrap ?? 0.1) * (1 - 0.6 * v) - fa * Math.cos(ph * 2) - 0.3 * fa * Math.sin(ph * 5 + v * 2);
    if (o.hug !== false && v < 0.3 && !o.parent) { y += 0.012 * (1 - e * e) * (1 - v * 3); backPt(H, clamp(x, -0.2, 0.2), clamp(y, 1.2, 1.5), 0.016, tmp); z = lerp(Math.min(z, tmp.z), z, sstep(0.05, 0.3, v)); if (v < 0.05) z = tmp.z - 0.004; }
    row.push(v3(x, y, z)); } grid.push(row); }
  const cf = (fn) => { const a = []; for (let j = 0; j <= R; j++) for (let i = 0; i <= Cn; i++) a.push(fn(i / Cn, j / R)); return a; }, c = new C();
  const mk = (off, fn, flip) => { const g = gridG(off ? grid.map((r) => r.map((p) => p.clone().add(v3(0, 0, off)))) : grid, { uvf: (a, b) => [a * (o.wBot + o.wTop) * 1.1, b * (o.top - o.bot)] }); let s = 0; const N = g.attributes.normal; for (let i = 0; i < N.count; i++) s += N.getZ(i); if ((s < 0) === flip) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
    const cl = cf(fn), mt = o.mtf ? cf(o.mtf) : null, r = bag.add(g, 0xffffff, { w: wfn, uv: true, mt: o.mt || MT.cloth }); const A = r.attributes.color, Mt = r.attributes.aMat; cl.forEach((h, i) => { c.set(h); const v = ((i / (Cn + 1)) | 0) / R, u = (i % (Cn + 1)) / Cn, ph = (u - 0.5) * 2 * fk * PI * 0.5 + 0.35 * Math.sin(v * 3), q = 1 - 0.3 * sstep(0, 0.4, v) * (0.5 + 0.5 * Math.cos(ph * 2)) * (flip ? -0.4 : 1); A.setXYZ(i, c.r * q, c.g * q, c.b * q); if (mt) Mt.setXYZW(i, ...mt[i]); }); };
  mk(0, o.outer, false); mk(0.006, o.inner || o.outer, true);
  return key;
}

// common poses: heroic idle variants, airborne hover, flying, casting and the hero-select signature pose
export function stdPoses(H, o) {
  definePose(H, 'idle', o.idle);
  definePose(H, 'hover', o.hover || {
    hips: [0, 0.02, 0], spine: [0.04, 0, 0], chest: [-0.03, 0, 0], head: [-0.06, 0, 0],
    handL: { t: [0.34, 0.98, 0.1], pole: [0.8, 1.0, -0.6], rot: [0, 0, -0.2] }, handR: { t: [-0.34, 0.98, 0.1], pole: [-0.8, 1.0, -0.6], rot: [0, 0, 0.2] },
    footL: { t: [0.11, 0.36, 0.16], pole: [0.1, 0.6, 1.5], rot: [0.75, 0.1, 0] }, footR: { t: [-0.09, 0.1, -0.04], pole: [-0.1, 0.5, 1.5], rot: [0.9, -0.08, 0] },
  });
  definePose(H, 'fly', o.fly); definePose(H, 'cast', o.cast); definePose(H, 'castFly', o.castFly || o.fly); definePose(H, 'sig', o.sig || o.cast);
}

// ------------------------------------------------------------------ shared flight and cast poses (each hero brings an own idle and signature)
const FT = (a, b, c, d, r = 1.12) => ({ footL: { t: [0.07, 0.11, a], pole: [0.05, 0.5, 1.5], rot: [r, 0.05, 0] }, footR: { t: [-0.07, b, c], pole: [-0.05, 0.5, 1.5], rot: [r + 0.05, -0.05, 0] } });
const FB = { spine: [-0.08, 0, 0], chest: [-0.11, 0, 0], neck: [-0.3, 0, 0], head: [-0.44, 0, 0] };
const ST = (w = 0.15, l = 0.12) => ({ footL: { t: [w, 0.088, l], rot: [0, 0.2, 0] }, footR: { t: [-w, 0.088, -l], rot: [0, -0.4, 0] } });
const sR = (x, y, z, r, p) => ({ t: [-x, y, z], pole: p || [-0.9, 1.6, -0.5], rot: r }), sL = (x, y, z, r, p) => ({ t: [x, y, z], pole: p || [0.9, 1.6, -0.5], rot: r });
export const POSE = {
  fist: (x = 0.09) => ({ ...FB, chest: [-0.11, 0.1, 0], handR: sR(x, 2.06, 0.21, [0, -0.3, 0]), handL: sL(0.27 + x * 0.4, 0.93, -0.1, [0.3, 0, -0.2], [0.85, 1.2, -0.2]), ...FT(-0.12, 0.21, -0.23) }),
  both: (x = 0.08) => ({ ...FB, handR: sR(x, 2.05, 0.22, [0, 0, 1.2]), handL: sL(x, 2.05, 0.22, [0, 0, -1.2]), ...FT(-0.1, 0.26, -0.25) }),
  swept: (x = 0.26) => ({ ...FB, handR: sR(x, 0.91, -0.2, [0.45, 0, 0.35], [-0.7, 1.3, 0.3]), handL: sL(x, 0.91, -0.2, [0.45, 0, -0.35], [0.7, 1.3, 0.3]), ...FT(-0.1, 0.14, -0.16, 0, 1.18) }),
  wide: (x = 0.72) => ({ ...FB, handR: sR(x, 1.42, -0.02, [0, 0, 0.3], [-0.5, 1.4, -0.8]), handL: sL(x, 1.42, -0.02, [0, 0, -0.3], [0.5, 1.4, -0.8]), ...FT(-0.1, 0.14, -0.14) }),
  punch: () => ({ hips: [0, -0.02, 0], chest: [0, 0.32, 0], head: [0, -0.22, 0], handR: sR(0.1, 1.38, 0.61, [0, 0, 1.4], [-0.95, 1, -0.2]), handL: sL(0.27, 1.12, 0.12, null, [0.9, 1, -0.6]), ...ST() }),
  push: (x = 0.12, y = 1.32) => ({ chest: [0.06, 0, 0], head: [0.04, 0, 0], handR: sR(x, y, 0.5, [0, 0, 1.4], [-0.9, 1, -0.3]), handL: sL(x, y, 0.5, [0, 0, -1.4], [0.9, 1, -0.3]), ...ST(0.13, 0.05) }),
  up: () => ({ chest: [-0.12, 0, 0], head: [-0.22, 0, 0], handR: sR(0.22, 1.92, 0.16, [0, 0, 1.4], [-0.9, 1.5, -0.6]), handL: sL(0.22, 1.92, 0.16, [0, 0, -1.4], [0.9, 1.5, -0.6]), ...ST(0.13, 0.03) }),
  cfPunch: () => ({ ...FB, handR: sR(0.05, 2.17, 0.12, [0, 0, 1.3]), handL: sL(0.26, 0.95, -0.1, null, [0.8, 1.2, -0.2]), ...FT(-0.12, 0.2, -0.22) }),
  cfBoth: () => ({ ...FB, handR: sR(0.12, 2.1, 0.17, [0, 0, 1.3]), handL: sL(0.12, 2.1, 0.17, [0, 0, -1.3]), ...FT(-0.12, 0.2, -0.22) }),
};
// hand on hip
export const HIP = (s, x = 0.21, y = 0.985) => ({ t: [s * x, y, 0], pole: [s, 1.25, -0.5], rot: [0, s * 0.5, s * 0.25] });
export const pad = (H, bag, L, u0, u1, a, grow, col, o = {}) => patch(H, bag, 'arm' + L, (s, t) => [lerp(u0, u1 - (o.cut ?? 0.03) * Math.cos((s - 0.5) * PI) * (o.pt || 1), t), lerp(-a, a, s) * (1 - (o.taper || 0) * t)], (s, t) => grow * (0.55 + 0.45 * Math.sin(t * PI)), col, { nu: 7, nv: 4, mt: MT.gold, ...o });
export const shin = (H, bag, L, u0, u1, a, grow, col, o = {}) => patch(H, bag, 'leg' + L, (s, t) => [lerp(u0, u1, t), PI / 2 + lerp(-a, a, s) * (1 - (o.taper ?? 0.35) * t)], grow, col, { nu: 5, nv: 5, mt: MT.paint, ...o });
export const badge = (H, bag, pts, x, y, off, d, bev, col, mt, o = {}) => bag.add(conform(H, plate(pts, d, bev), x, y, off, o.back), col, { mt, w: o.w || H.wTorso });
export const facet = (r) => new THREE.OctahedronGeometry(r, 0);

// ------------------------------------------------------------------ fire
// flame cards: a few crossed quads whose tongues are drawn and animated in the shader (additive, one draw call)
let FLN = null;
function noiseTex() { if (FLN) return FLN; const S = 64, d = new Uint8Array(S * S * 4), h = (x, y, p) => hash2(((x % p) + p) % p + p * 3.1, ((y % p) + p) % p); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0, a = 0.55; for (const p of [4, 8, 16]) { const fx = x / S * p, fy = y / S * p, ix = Math.floor(fx), iy = Math.floor(fy), u = sstep(0, 1, fx - ix), w = sstep(0, 1, fy - iy); v += a * lerp(lerp(h(ix, iy, p), h(ix + 1, iy, p), u), lerp(h(ix, iy + 1, p), h(ix + 1, iy + 1, p), u), w); a *= 0.5; } const k = (y * S + x) * 4; d[k] = d[k + 1] = d[k + 2] = clamp(v) * 255; d[k + 3] = 255; } FLN = new THREE.DataTexture(d, S, S); FLN.wrapS = FLN.wrapT = THREE.RepeatWrapping; FLN.magFilter = FLN.minFilter = THREE.LinearFilter; FLN.needsUpdate = true; return FLN; }
export function flameMat(hot, mid, cool, o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, n: { value: noiseTex() }, a: { value: 1 }, h: { value: new THREE.Color(hot) }, m: { value: new THREE.Color(mid) }, c: { value: new THREE.Color(cool) }, lean: { value: new V3() }, soft: { value: o.soft ? 1 : 0 } },
    vertexShader: 'attribute float seed; uniform float t; uniform vec3 lean; varying vec3 v; void main(){ v = vec3(uv, seed); vec3 p = position; float k = uv.y * uv.y; p += lean * k; p.x += sin(t * 7. + seed * 9. + uv.y * 5.) * .014 * k; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
    fragmentShader: 'uniform sampler2D n; uniform float t, a, soft; uniform vec3 h, m, c; varying vec3 v; void main(){ float x = abs(v.x * 2. - 1.); float q = texture2D(n, vec2(v.x * .5 + v.z * .37, v.y * .45 - t * (.75 - .55 * soft) + v.z)).r * .65 + texture2D(n, vec2(v.x * 1.1 - v.z, v.y * .9 - t * (1.3 - 1. * soft))).r * .5; float body = (1. - v.y) * (1.05 - x * x * 1.15) * smoothstep(0., .1, v.y + .04); float f = smoothstep(.18, .75, body + (q - .5) * .95 * (0.4 + v.y)); if (soft > .5) f *= .5 * q; vec3 col = mix(c, m, smoothstep(.12, .55, f)); col = mix(col, h, smoothstep(.55, 1., f * (1.15 - v.y * .7))); gl_FragColor = vec4(col * f * a * 1.25, f * a); }',
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, toneMapped: false,
  });
}
// cards: [x, y, z, width, height, yaw, tiltX, tiltZ]
export function cardsMesh(cards, mat) { const pos = [], uv = [], sd = [], ix = []; cards.forEach(([x, y, z, w, h, ry, rx = 0, rz = 0], i) => { const m = new M4().compose(v3(x, y, z), new Q().setFromEuler(new E(rx, ry, rz, 'YXZ')), v3(1, 1, 1)), b = pos.length / 3; for (const [u, v] of [[0, 0], [1, 0], [0, 0.5], [1, 0.5], [0, 1], [1, 1]]) { const p = v3((u - 0.5) * w, v * h, 0).applyMatrix4(m); pos.push(p.x, p.y, p.z); uv.push(u, v); sd.push(hash2(i, 5)); } ix.push(b, b + 1, b + 2, b + 2, b + 1, b + 3, b + 2, b + 3, b + 4, b + 4, b + 3, b + 5); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('seed', new THREE.Float32BufferAttribute(sd, 1)); g.setIndex(ix); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 5; m.castShadow = false; m.userData.matLocked = true; return m; }

