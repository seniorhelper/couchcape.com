// CouchCape hero kit: shared skinned body, stylized face, pose blending (idle / hover / fly / cast) and
// secondary motion for the seven playable heroes. 100% procedural three.js (r160), no image files.
// Every hero is a few SkinnedMeshes sharing one skeleton, so the whole body bends smoothly at the joints.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const { Vector3: V3, Matrix4: M4, Quaternion: Q, Color: C, Euler: E } = THREE;
export const TAU = Math.PI * 2;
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

// ------------------------------------------------------------------ skinned geometry bag
// add(geo, color, opts): color = hex | fn(x,y,z,nx,ny,nz) ; opts.w = bone name | fn(x,y,z,u) -> [[name,w],...] ; defaults to bag.w
export class SBag {
  constructor(H) { this.H = H; this.g = []; this.w = 'hips'; }
  add(geo, col, o = {}) {
    const g = prepGeo(geo, col, o), n = g.attributes.position.count, H = this.H;
    if (this.xf) { g.applyMatrix4(this.xf); }
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), w = o.w || this.w;
    const pos = g.attributes.position, up = g.attributes.uparam;
    for (let i = 0; i < n; i++) {
      if (typeof w === 'string') { si[i * 4] = H.idx[w]; sw[i * 4] = 1; continue; }
      const r = w(pos.getX(i), pos.getY(i), pos.getZ(i), up ? up.getX(i) : 0);
      let tot = 0; for (const p of r) tot += p[1];
      r.slice(0, 4).forEach((p, k) => { si[i * 4 + k] = H.idx[p[0]]; sw[i * 4 + k] = tot > 0 ? p[1] / tot : (k === 0 ? 1 : 0); });
    }
    if (up) g.deleteAttribute('uparam');
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    this.g.push(g); return g;
  }
  count() { return this.g.reduce((n, g) => n + g.attributes.position.count, 0); }
  build() { return mergeGeometries(this.g, false); }
}
function prepGeo(geo, col, o) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uparam') g.deleteAttribute(k);
  let m = o.m;
  if (!m && (o.p || o.r || o.s !== undefined)) {
    const s = o.s === undefined ? [1, 1, 1] : (typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s);
    const r = o.r || [0, 0, 0], p = o.p || [0, 0, 0];
    m = new M4().compose(v3(p[0], p[1], p[2]), new Q().setFromEuler(new E(r[0], r[1], r[2], o.ro || 'XYZ')), v3(s[0], s[1], s[2]));
  }
  if (m) g.applyMatrix4(m);
  if (o.flat) g.computeVertexNormals();
  if (!g.attributes.normal) g.computeVertexNormals();
  const pos = g.attributes.position, nor = g.attributes.normal, n = pos.count, arr = new Float32Array(n * 3), fn = typeof col === 'function';
  if (!fn) _c.set(col);
  for (let i = 0; i < n; i += 3) {
    let fh = 0;
    if (fn && o.face) { let cx = 0, cy = 0, cz = 0; for (let k = 0; k < 3; k++) { cx += pos.getX(i + k) / 3; cy += pos.getY(i + k) / 3; cz += pos.getZ(i + k) / 3; } fh = col(cx, cy, cz, nor.getX(i), nor.getY(i), nor.getZ(i)); }
    for (let k = 0; k < 3 && i + k < n; k++) {
      const j = i + k;
      if (fn) _c.set(o.face ? fh : col(pos.getX(j), pos.getY(j), pos.getZ(j), nor.getX(j), nor.getY(j), nor.getZ(j)));
      arr[j * 3] = _c.r; arr[j * 3 + 1] = _c.g; arr[j * 3 + 2] = _c.b;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
// plain (unskinned) bag with the same add() signature
export class Bag {
  constructor() { this.g = []; }
  add(geo, col, o = {}) { const g = prepGeo(geo, col, o); if (g.attributes.uparam) g.deleteAttribute('uparam'); this.g.push(g); return g; }
  build() { return mergeGeometries(this.g, false); }
}

// ------------------------------------------------------------------ primitives
function weld(g) { g.deleteAttribute('uv'); g.deleteAttribute('normal'); const w = mergeVertices(g, 1e-5); w.computeVertexNormals(); return w; }
const SMOOTH = new Map();
export function sphG(w = 12, h = 8) { const k = w + ':' + h; if (!SMOOTH.has(k)) SMOOTH.set(k, weld(new THREE.SphereGeometry(1, w, h))); return SMOOTH.get(k); }
export function sboxG(w, h, d, p = 4, seg = 10) { // superellipsoid rounded box
  const g = new THREE.SphereGeometry(1, seg, Math.max(4, seg >> 1)), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const f = 1 / Math.pow(Math.pow(Math.abs(x), p) + Math.pow(Math.abs(y), p) + Math.pow(Math.abs(z), p), 1 / p);
    pos.setXYZ(i, x * f * w / 2, y * f * h / 2, z * f * d / 2);
  }
  return weld(g);
}
export const blob = (bag, p, s, col, w = 12, h = 8, o = {}) => bag.add(sphG(w, h), col, { p, s, ...o });
export function limb(bag, a, b, ra, rb, col, o = {}) {
  const seg = o.seg || 8, d = new V3().subVectors(b, a), len = d.length();
  if (len < 1e-6) return;
  d.divideScalar(len);
  const m = new M4().compose(a.clone().add(b).multiplyScalar(0.5), new Q().setFromUnitVectors(UP, d), v3(1, 1, 1));
  const caps = o.caps || 'round';
  bag.add(new THREE.CylinderGeometry(rb, ra, len, seg, 1, caps !== 'flat'), col, { ...o, m });
  if (caps === 'round' || caps === 'end') {
    const sh = Math.max(3, seg >> 2) + 1;
    if (caps === 'round') bag.add(sphG(seg, sh), col, { ...o, m: null, p: [a.x, a.y, a.z], s: ra, r: undefined });
    bag.add(sphG(seg, sh), col, { ...o, m: null, p: [b.x, b.y, b.z], s: rb, r: undefined });
  }
}
// tapered tube along a polyline. rfn(u) radius, flat = y/x squash of the section. Adds 'uparam' (0..1 along).
export function sweep(pts, rfn, rs = 6, flat = 1, o = {}) {
  const n = pts.length, R = typeof rfn === 'number' ? () => rfn : rfn;
  const F = frames(pts, o.ref);
  const pos = [], idx = [], up = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1), r = R(u), tw = o.twist ? o.twist(u) : 0, ct = Math.cos(tw), st = Math.sin(tw);
    for (let k = 0; k < rs; k++) {
      const a = k / rs * TAU, cx = Math.cos(a) * r, cy = Math.sin(a) * r * (typeof flat === 'function' ? flat(u) : flat);
      const ux = cx * ct - cy * st, uy = cx * st + cy * ct, nn = F.N[i], bb = F.B[i];
      pos.push(pts[i].x + nn.x * ux + bb.x * uy, pts[i].y + nn.y * ux + bb.y * uy, pts[i].z + nn.z * ux + bb.z * uy); up.push(u);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < rs; k++) { const a = i * rs + k, b = i * rs + (k + 1) % rs, c = a + rs, d = b + rs; idx.push(a, b, c, b, d, c); }
  if (o.caps) for (const [i0, dir] of [[0, -1], [n - 1, 1]]) {
    const ci = pos.length / 3; pos.push(pts[i0].x, pts[i0].y, pts[i0].z); up.push(i0 / (n - 1));
    for (let k = 0; k < rs; k++) { const a = i0 * rs + k, b = i0 * rs + (k + 1) % rs; if (dir > 0) idx.push(ci, a, b); else idx.push(ci, b, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uparam', new THREE.Float32BufferAttribute(up, 1));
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
// lofted body section: rows [y, rx, rz, cx, cz] (smoothly resampled), superellipse power p. Adds uparam = row fraction.
export function loft(rows, seg, sub = 3, p = 2, capTop = false, capBot = true) {
  const R = [];
  for (let j = 0; j < rows.length - 1; j++) for (let s = 0; s < sub; s++) {
    const t = s / sub, a = rows[Math.max(0, j - 1)], b = rows[j], c = rows[j + 1], d = rows[Math.min(rows.length - 1, j + 2)];
    R.push(b.map((_, k) => cat(a[k] ?? 0, b[k] ?? 0, c[k] ?? 0, d[k] ?? 0, t)));
  }
  R.push(rows[rows.length - 1].slice());
  const pos = [], idx = [], up = [];
  for (let j = 0; j < R.length; j++) for (let i = 0; i < seg; i++) {
    const a = i / seg * TAU, r = R[j], sn = Math.sin(a), cs = Math.cos(a);
    const k = p === 2 ? 1 : 1 / Math.pow(Math.pow(Math.abs(sn), p) + Math.pow(Math.abs(cs), p), 1 / p);
    pos.push((r[3] || 0) + r[1] * sn * k, r[0], (r[4] || 0) + r[2] * cs * k); up.push(j / (R.length - 1));
  }
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg, c = (j + 1) * seg + i, d = (j + 1) * seg + (i + 1) % seg; idx.push(a, b, c, b, d, c); }
  const cap = (j, top) => { const r = R[j], ci = pos.length / 3; pos.push(r[3] || 0, r[0], r[4] || 0); up.push(j / (R.length - 1)); for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg; if (top) idx.push(ci, b, a); else idx.push(ci, a, b); } };
  if (capTop) cap(R.length - 1, true);
  if (capBot) cap(0, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uparam', new THREE.Float32BufferAttribute(up, 1));
  g.setIndex(idx); g.computeVertexNormals();
  return { g, R };
}
function cat(p0, p1, p2, p3, t) { const t2 = t * t, t3 = t2 * t; return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); }
export function interpRows(R, y) { // R rows ascending y -> [rx, rz, cx, cz]
  if (y <= R[0][0]) return [R[0][1], R[0][2], R[0][3] || 0, R[0][4] || 0];
  for (let i = 1; i < R.length; i++) if (y <= R[i][0]) { const t = (y - R[i - 1][0]) / (R[i][0] - R[i - 1][0]); return [1, 2, 3, 4].map((k) => lerp(R[i - 1][k] || 0, R[i][k] || 0, t)); }
  const l = R[R.length - 1]; return [l[1], l[2], l[3] || 0, l[4] || 0];
}
// flat 2D shape (array of [x,y]) extruded thin, placed by matrix
export function plate(shape, depth, bevel = 0.003) {
  const s = new THREE.Shape(shape.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 4 });
  g.translate(0, 0, -depth / 2); return g;
}
export function basis(x, y, z, p, s = [1, 1, 1]) { return new M4().makeBasis(x.clone().normalize().multiplyScalar(s[0]), y.clone().normalize().multiplyScalar(s[1]), z.clone().normalize().multiplyScalar(s[2])).setPosition(p); }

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

// ------------------------------------------------------------------ materials
export const stdMat = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.05, ...o });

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
  H.bag = (key) => (H.bags[key] = H.bags[key] || new SBag(H));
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

// ------------------------------------------------------------------ body
// look: { suit(x,y,z,part,nx,ny,nz)->hex, skin, glove, boot(x,y,z)->hex, sole }
export function buildBody(H, look) {
  const P = H.P, J = H.J, B = H.bag('suit'), f = P.build === 'f', m = P.mus;
  const col = (part) => (x, y, z, nx, ny, nz) => look.suit(x, y, z, part, nx, ny, nz);
  // torso rows [y, rx, rz, cx, cz]
  const rows = f ? [
    [0.80, 0.07, 0.06, 0, -0.004], [0.845, 0.148, 0.104, 0, -0.008], [0.92, 0.166, 0.116, 0, -0.012], [1.0, 0.148, 0.1, 0, -0.006],
    [1.08, 0.119, 0.086, 0, 0.0], [1.16, 0.13, 0.092, 0, 0.006], [1.25, 0.15, 0.104, 0, 0.014], [1.32, 0.155, 0.103, 0, 0.012],
    [1.39, 0.158, 0.092, 0, 0.0], [1.445, 0.132, 0.08, 0, -0.008], [1.49, 0.06, 0.055, 0, -0.01],
  ] : [
    [0.80, 0.075, 0.065, 0, -0.004], [0.845, 0.148, 0.104, 0, -0.008], [0.92, 0.156, 0.11, 0, -0.01], [1.0, 0.146, 0.104, 0, -0.004],
    [1.08, 0.136 * (0.94 + 0.06 * m), 0.096, 0, 0.0], [1.17, 0.152 * m, 0.104, 0, 0.006], [1.26, 0.176 * m, 0.118, 0, 0.012], [1.34, 0.19 * m, 0.12, 0, 0.01],
    [1.405, 0.188 * m, 0.108, 0, 0.0], [1.45, 0.15 * m, 0.088, 0, -0.008], [1.495, 0.066, 0.06, 0, -0.01],
  ];
  H.torsoRows = rows;
  const { g: tg, R } = loft(rows, 24, 2, 2.25, false, true);
  H.torsoR = R;
  // sculpt: pecs / bust, shoulder blades, glutes, spine groove
  { const p = tg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const ax = Math.abs(x);
      let dz = 0;
      if (f) dz += 0.028 * Math.exp(-((ax - 0.066) ** 2 / 0.0022 + (y - 1.28) ** 2 / 0.0028)) * sstep(0.0, 0.05, z);
      else dz += 0.016 * m * Math.exp(-((ax - 0.08) ** 2 / 0.004 + (y - 1.33) ** 2 / 0.0025)) * sstep(0.0, 0.05, z);
      dz -= 0.014 * Math.exp(-((ax - 0.085) ** 2 / 0.0035 + (y - 1.33) ** 2 / 0.006)) * sstep(0.0, -0.05, z) * -1; // blades
      dz -= 0.018 * Math.exp(-((ax - 0.07) ** 2 / 0.0035 + (y - 0.9) ** 2 / 0.004)) * sstep(0.0, -0.05, z) * -1; // glutes (push back)
      if (z < 0) dz += 0.006 * Math.exp(-(x * x) / 0.0006) * sstep(1.0, 1.35, y); // spine groove
      p.setZ(i, z + dz);
    }
    tg.computeVertexNormals(); }
  const wTorso = (x, y, z) => {
    const ax = Math.abs(x), side = x > 0 ? 'L' : 'R';
    const a = sstep(0.95, 1.06, y), b = sstep(1.13, 1.24, y), cl = sstep(0.1, 0.17, ax) * sstep(1.34, 1.43, y) * 0.55;
    const th = (1 - sstep(0.83, 0.9, y)) * sstep(0.02, 0.09, ax) * 0.7;
    return [['hips', (1 - a) * (1 - th)], ['spine', a * (1 - b)], ['chest', b * (1 - cl)], ['clav' + side, b * cl], ['thigh' + side, th]];
  };
  B.add(tg, col('torso'), { w: wTorso });
  // neck
  B.add(sweep([v3(0, 1.43, -0.012), v3(0, 1.52, -0.004), v3(0, 1.6, 0.004)], (u) => (f ? 0.047 : 0.06) * (1 - 0.1 * u), 14, 1, { ref: v3(0, 0, 1) }), col('neck'), { w: (x, y) => { const k = sstep(1.47, 1.56, y); return [['chest', 1 - sstep(1.44, 1.5, y)], ['neck', sstep(1.44, 1.5, y) * (1 - k)], ['head', k]]; } });
  // limbs
  H.tubes = {};
  for (const side of [1, -1]) {
    const L = side > 0 ? 'L' : 'R';
    // arm: shoulder -> elbow -> wrist
    const S = J['arm' + L].clone().add(v3(-side * 0.01, 0.012, 0)), El = J['fore' + L], W = J['hand' + L];
    const ap = curvePts([S, S.clone().lerp(El, 0.5).add(v3(side * 0.004, 0, 0)), El, El.clone().lerp(W, 0.5), W], 16);
    const ar = (u) => (f ? 0.86 : 1) * m * (u < 0.5 ? lerp(0.06, 0.05, sstep(0.0, 0.45, u)) + 0.006 * Math.exp(-((u - 0.25) ** 2) / 0.006) : lerp(0.046, 0.033, sstep(0.5, 1, u)) + 0.006 * Math.exp(-((u - 0.62) ** 2) / 0.008)) - 0.0 * u;
    const aG = sweep(ap, ar, 12, 0.94, { caps: true, ref: v3(0, 0, 1) });
    B.add(aG, col('arm'), { w: (x, y, z, u) => armW(L, u) });
    H.tubes['arm' + L] = { pts: ap, F: frames(ap, v3(0, 0, 1)), r: ar };
    // deltoid cap
    blob(B, [S.x - side * 0.008, S.y - 0.012, S.z], [0.07 * m * (f ? 0.84 : 1), 0.074 * m * (f ? 0.86 : 1), 0.074 * m * (f ? 0.86 : 1)], col('shoulder'), 14, 10, { w: [['arm' + L, 0.7], ['clav' + L, 0.3]].length ? (x, y, z) => { const k = sstep(S.y - 0.06, S.y + 0.04, y) * sstep(Math.abs(S.x) + 0.02, Math.abs(S.x) - 0.06, Math.abs(x)); return [['arm' + L, 1 - k * 0.6], ['clav' + L, k * 0.6]]; } : null });
    // leg: hip -> knee -> ankle
    const Hp = J['thigh' + L].clone().add(v3(-side * 0.004, 0.05, -0.006)), K = J['shin' + L], A = J['foot' + L];
    const lp = curvePts([Hp, Hp.clone().lerp(K, 0.5).add(v3(side * 0.006, 0, 0.004)), K, K.clone().lerp(A, 0.42).add(v3(0, 0, -0.008)), A], 22);
    const lr = (u) => (f ? 0.95 : 1) * (u < 0.48 ? lerp(0.094, 0.062, sstep(0.05, 0.47, u)) : lerp(0.056, 0.038, sstep(0.52, 1, u)) + 0.012 * Math.exp(-((u - 0.66) ** 2) / 0.008));
    const lG = sweep(lp, lr, 12, 0.95, { caps: true, ref: v3(0, 0, 1) });
    B.add(lG, col('leg'), { w: (x, y, z, u) => legW(L, u) });
    H.tubes['leg' + L] = { pts: lp, F: frames(lp, v3(0, 0, 1)), r: lr };
    // hands (gloves)
    const hb = basis(v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1), W.clone().add(v3(side * 0.004, 0.012, 0)));
    hb.multiply(new M4().makeRotationFromEuler(new E(0, 0, side * 0.1)));
    hand(B, hb, side, look.glove, (f ? 1.05 : 1.15) * (look.handScale || 1), look.curl ?? 0.6, { w: 'hand' + L, palmCol: look.palm || look.glove, hseg: 5 });
    // boots
    const bootC = (x, y, z, nx, ny, nz) => (y < 0.022 ? look.sole : look.boot(x, y, z, side, nx, ny, nz));
    const fx = A.x, fz = A.z;
    const foot = sboxG(0.105, 0.105, 0.27, 2.6, 13), fp = foot.attributes.position;
    for (let i = 0; i < fp.count; i++) { const x = fp.getX(i), y = fp.getY(i), z = fp.getZ(i), t = sstep(-0.05, 0.135, z); fp.setXYZ(i, x * (1 - 0.18 * t), (y + 0.0525) * (1 - 0.42 * t * sstep(-0.02, 0.05, y)) , z); }
    foot.computeVertexNormals();
    B.add(foot, bootC, { p: [fx, 0.0, fz + 0.06], w: (x, y, z) => { const k = sstep(0.11, 0.16, y); return [['foot' + L, 1 - k], ['shin' + L, k]]; } });
    const sh = curvePts([A.clone().add(v3(0, 0.0, -0.006)), K.clone().lerp(A, 0.6), K.clone().lerp(A, 0.32)], 6);
    B.add(sweep(sh, (u) => lr(1 - u * 0.36) + 0.012 + 0.004 * u, 12, 0.95, { ref: v3(0, 0, 1) }), bootC, { w: (x, y) => { const k = 1 - sstep(0.1, 0.16, y); return [['shin' + L, 1 - k], ['foot' + L, k]]; } });
    H.bootTop = K.clone().lerp(A, 0.32).y;
  }
  return B;
}
export function armW(L, u) { const e = sstep(0.42, 0.56, u), sh = 1 - sstep(0.0, 0.1, u); return [['arm' + L, (1 - e) * (1 - sh * 0.45)], ['fore' + L, e], ['clav' + L, sh * 0.45]]; }
export function legW(L, u) { const top = 1 - sstep(0.0, 0.09, u), kn = sstep(0.46, 0.56, u), an = sstep(0.95, 1, u); return [['hips', top * 0.45], ['thigh' + L, (1 - top * 0.45) * (1 - kn)], ['shin' + L, kn * (1 - an)], ['foot' + L, an]]; }
// sleeve over a limb between u0..u1 (cuffs, boot tops, bracers). grow: number | fn(t 0..1)
export function limbSleeve(H, bag, key, u0, u1, grow, col, rs = 14, n = 6, flat = 0.95) {
  const T = H.tubes[key], L = key.slice(-1), isArm = key.startsWith('arm'), pts = [];
  for (let i = 0; i <= n; i++) pts.push(limbAxis(H, key, lerp(u0, u1, i / n)));
  const g = sweep(pts, (t) => T.r(lerp(u0, u1, t)) + (typeof grow === 'function' ? grow(t) : grow), rs, flat, { ref: v3(0, 0, 1) });
  return bag.add(g, col, { w: (x, y, z, t) => (isArm ? armW : legW)(L, lerp(u0, u1, t)) });
}
export function limbAxis(H, key, u, out = new V3()) { const T = H.tubes[key], n = T.pts.length, f = clamp(u) * (n - 1), i = Math.min(n - 2, Math.floor(f)); return out.copy(T.pts[i]).lerp(T.pts[i + 1], f - i); }
// line along a limb surface (piping). ang: 0 = outer side, PI = inner, PI/2 = front-ish
export function limbLine(H, bag, key, u0, u1, ang, r, col, n = 12) {
  const L = key.slice(-1), isArm = key.startsWith('arm'), side = L === 'L' ? 1 : -1, pts = [];
  for (let i = 0; i <= n; i++) pts.push(limbPt(H, key, lerp(u0, u1, i / n), typeof ang === 'function' ? ang(i / n) : ang, r * 0.6));
  return bag.add(sweep(pts, r, 5, 0.6), col, { w: (x, y, z, t) => (isArm ? armW : legW)(L, lerp(u0, u1, t)) });
}
// line over the torso surface from list of [y, ang] (ang 0 front, +PI/2 = +X side)
export function torsoLine(H, bag, pts2, r, col, n = 24, off = 0.004) {
  const ctl = pts2.map(([y, a]) => torsoPt(H, y, a, off)), pts = curvePts(ctl, n);
  // re-project onto the surface
  const tmp = new V3();
  for (const q of pts) { const a = Math.atan2(q.x, q.z); torsoPt(H, q.y, a, off, tmp); q.copy(tmp); }
  return bag.add(sweep(pts, r, 5, 0.6), col, { w: torsoW });
}
// surface point on a limb tube (u along 0..1, ang around: 0 = +N (side), PI/2 = +B)
export function limbPt(H, key, u, ang0, off = 0.003, out = new V3()) {
  let ang = ang0;
  const T = H.tubes[key], n = T.pts.length, f = u * (n - 1), i = Math.min(n - 2, Math.floor(f)), t = f - i;
  const p = T.pts[i].clone().lerp(T.pts[i + 1], t), N = T.F.N[i].clone().lerp(T.F.N[i + 1], t).normalize(), Bv = T.F.B[i].clone().lerp(T.F.B[i + 1], t).normalize();
  const r = T.r(u) + off, sd = key.endsWith('L') ? -1 : 1; ang = sd > 0 ? ang : Math.PI - ang;
  return out.copy(p).addScaledVector(N, Math.cos(ang) * r).addScaledVector(Bv, Math.sin(ang) * r * 0.95);
}
export function torsoPt(H, y, ang, off = 0.004, out = new V3()) { // ang 0 = front (+Z), PI/2 = +X
  const [rx, rz, cx, cz] = interpRows(H.torsoR, y), p = 2.25, sn = Math.sin(ang), cs = Math.cos(ang);
  const k = 1 / Math.pow(Math.pow(Math.abs(sn), p) + Math.pow(Math.abs(cs), p), 1 / p);
  return out.set(cx + (rx * k + off) * sn, y, cz + (rz * k + off) * cs);
}
export const torsoW = (x, y) => { const a = sstep(0.95, 1.06, y), b = sstep(1.13, 1.24, y); return [['hips', 1 - a], ['spine', a * (1 - b)], ['chest', b]]; };
// ring band around the torso at height y (belt, collar)
export function torsoBand(H, y0, y1, grow, col, seg = 26) {
  const rows = [];
  for (let i = 0; i <= 3; i++) { const y = lerp(y0, y1, i / 3), [rx, rz, cx, cz] = interpRows(H.torsoR, y); rows.push([y, rx + grow, rz + grow, cx, cz]); }
  return loft(rows, seg, 1, 2.25, false, false).g;
}

// ------------------------------------------------------------------ hand (palm faces -side X, fingers along -Y, thumb toward +Z)
export function hand(bag, base, s, col, sz = 1, curl = 0.35, o = {}) {
  const T = (x, y, z) => v3(x * sz, y * sz, z * sz).applyMatrix4(base);
  const ps = -s, seg = o.hseg || 5, tz = o.tz || 1, palm = o.palmCol || col, w = o.w;
  const palmM = base.clone().multiply(new M4().makeTranslation(0, -0.046 * sz, 0));
  bag.add(sboxG(0.038 * sz, 0.09 * sz, 0.084 * sz, 3, 10), palm, { m: palmM, w });
  const zs = [-0.03, -0.01, 0.01, 0.03], Ls = [0.05, 0.066, 0.072, 0.062];
  for (let f = 0; f < 4; f++) {
    const fi = tz > 0 ? f : 3 - f, L = Ls[fi], z = zs[f];
    let prev = T(0, -0.086, z), a = 0, x = 0, y = -0.086;
    const lens = [0.46, 0.3, 0.24], ang = [curl * 0.6, curl * 1.0, curl * 0.75], rad = [0.0115, 0.0105, 0.0094, 0.008];
    for (let j = 0; j < 3; j++) {
      a += ang[j]; x += ps * Math.sin(a) * L * lens[j]; y -= Math.cos(a) * L * lens[j];
      const q = T(x, y, z);
      limb(bag, prev, q, rad[j] * sz, rad[j + 1] * sz, col, { seg, caps: j === 2 ? 'end' : 'none', w });
      if (j < 1) bag.add(sphG(5, 3), col, { p: [q.x, q.y, q.z], s: rad[j + 1] * sz * 1.02, w });
      prev = q;
    }
  }
  const t0 = T(ps * 0.008, -0.028, 0.036 * tz), t1 = T(ps * (0.012 + 0.016 * curl), -0.054, 0.06 * tz), t2 = T(ps * (0.018 + 0.026 * curl), -0.076, 0.063 * tz);
  limb(bag, t0, t1, 0.016 * sz, 0.0135 * sz, col, { seg, caps: 'round', w });
  limb(bag, t1, t2, 0.0135 * sz, 0.011 * sz, col, { seg, caps: 'end', w });
}

// ------------------------------------------------------------------ stylized head
// F: { rx, ry, rz, jaw, chin, cheek, skin, skin2, blush, eye:{a,e,w,h,col,col2,tilt,lash,lid}, brow:{col,th,arch,tilt,e}, mouth:{w,e,smile,smirk,col,open}, nose:{r,len}, ear }
export function headSurf(F) {
  const o = new V3();
  const deform = (x, y, z, out) => {
    const ax = Math.abs(x);
    let px = F.rx * x, py = F.ry * y, pz = F.rz * z;
    const jt = sstep(0.05, -0.95, y);
    px *= 1 - F.jaw * jt * jt * (0.6 + 0.4 * sstep(-0.3, 0.6, z)); // jaw tapers toward the chin
    pz *= 1 - 0.1 * jt * sstep(0.2, -0.8, z);
    if (z > 0.2) pz *= 1 - 0.07 * sstep(0.2, 0.9, z) * (1 - jt) * sstep(-0.4, 0.3, y); // flatter face plane
    if (z < -0.2 && y > -0.2) pz *= 1 + 0.08 * sstep(-0.2, -0.9, z); // fuller back of skull
    let d = 0;
    d += F.cheek * Math.exp(-((ax - 0.55) ** 2 + (y + 0.22) ** 2 + (z - 0.72) ** 2) / 0.07);
    d += (F.chin || 0) * Math.exp(-((x * x) * 2 + (y + 0.92) ** 2 + (z - 0.45) ** 2) / 0.06);
    d -= 0.02 * Math.exp(-((ax - 0.36) ** 2 + (y - 0.06) ** 2 + (z - 0.92) ** 2) / 0.05); // soft eye sockets
    const r = (F.rx + F.ry + F.rz) / 3;
    out.set(px + x * d * r, py + y * d * r, pz + z * d * r);
    return out;
  };
  const S = (a, e, off = 0, out = new V3()) => {
    const ce = Math.cos(e), x = Math.sin(a) * ce, y = Math.sin(e), z = Math.cos(a) * ce;
    deform(x, y, z, o);
    const nx = x / F.rx, ny = y / F.ry, nz = z / F.rz, nl = Math.hypot(nx, ny, nz);
    return out.set(o.x + off * nx / nl, o.y + off * ny / nl, o.z + off * nz / nl);
  };
  S.deform = deform;
  return S;
}
// builds the head into bag (head-local, centre of skull at origin, +Z forward). Returns { S, eyes } for blinking.
export function buildFace(bag, F) {
  const S = headSurf(F), tmp = new V3();
  const g = sphG(24, 16).clone(), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { S.deform(p.getX(i), p.getY(i), p.getZ(i), tmp); p.setXYZ(i, tmp.x, tmp.y, tmp.z); }
  g.computeVertexNormals();
  const skinF = (x, y, z, nx, ny, nz) => {
    let h = mixHex(F.skin, F.skin2, clamp(-ny * 0.8 + 0.05) * 0.6);
    const ax = Math.abs(x), bl = Math.exp(-((ax - F.rx * 0.56) ** 2 / 0.0009 + (y + F.ry * 0.25) ** 2 / 0.0009 + (z - F.rz * 0.7) ** 2 / 0.003));
    h = mixHex(h, F.blush, bl * (F.blushAmt ?? 0.5));
    if (F.freckles && z > 0 && y < 0.0 && y > -F.ry * 0.5 && ax > F.rx * 0.12 && ax < F.rx * 0.75) { const n = hash2(Math.floor(x * 260), Math.floor(y * 260)); if (n > 0.86) h = mixHex(h, F.freckles, 0.55); }
    return mixHex(h, 0xffffff, sstep(0.4, 1, ny) * 0.06);
  };
  bag.add(g, skinF);
  // ears
  for (const s of [-1, 1]) {
    const e = S(s * 1.55, -0.05, -0.002, new V3()), es = F.ear || 1;
    bag.add(sphG(10, 7), F.skin, { p: [e.x, e.y, e.z - 0.004], s: [0.012 * es, 0.03 * es, 0.021 * es], r: [0, s * 0.35, 0] });
    bag.add(sphG(6, 5), mixHex(F.skin, F.skin2, 0.7), { p: [e.x + s * 0.004, e.y, e.z - 0.002], s: [0.006 * es, 0.019 * es, 0.012 * es], r: [0, s * 0.35, 0] });
  }
  // nose (soft button)
  const N = F.nose || { r: 0.013, len: 0.012 }, nt = S(0, -0.27, N.len, new V3()), nb = S(0, -0.05, 0.0, new V3());
  bag.add(sweep([nb, nb.clone().lerp(nt, 0.55).add(v3(0, 0, 0.003)), nt], (u) => N.r * (0.45 + 0.6 * u), 8, 1), F.skin);
  bag.add(sphG(10, 7), mixHex(F.skin, F.blush, 0.15), { p: [nt.x, nt.y, nt.z], s: [N.r * 1.15, N.r, N.r] });
  for (const s of [-1, 1]) { const w = S(s * 0.14, -0.31, N.len * 0.35, tmp); bag.add(sphG(6, 5), F.skin, { p: [w.x, w.y, w.z], s: [N.r * 0.75, N.r * 0.7, N.r * 0.7] }); }
  // mouth: smile line + lips
  const M = F.mouth, line = [];
  for (let i = 0; i <= 12; i++) { const u = i / 12 * 2 - 1; line.push(S(u * M.w, M.e + M.smile * u * u + (M.smirk || 0) * u, 0.0015, new V3())); }
  if (M.open > 0) {
    const low = line.map((pt, i) => { const u = i / 12 * 2 - 1; return S(u * M.w, M.e + M.smile * u * u + (M.smirk || 0) * u - M.open * Math.pow(Math.max(0, 1 - u * u), 0.7), 0.0012, new V3()); });
    // cavity + teeth strip
    const rowsA = [line, line.map((a, i) => a.clone().lerp(low[i], 0.4)), low];
    const pos = [], idx = []; rowsA.forEach((r) => r.forEach((q) => pos.push(q.x, q.y, q.z)));
    for (let j = 0; j < 2; j++) for (let i = 0; i < 12; i++) { const a = j * 13 + i, b = a + 1, c = a + 13, d = c + 1; idx.push(a, c, b, b, c, d); }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setIndex(idx); cg.computeVertexNormals();
    bag.add(cg, (x, y) => (y > line[6].y - M.open * 0.32 ? 0xfbf7f0 : (M.cavity || 0x5a1822)));
    bag.add(sweep(low, (u) => 0.0032 * Math.pow(Math.sin(u * Math.PI), 0.5) + 0.0008, 5, 0.7), M.lip || mixHex(F.skin2, 0xb0404a, 0.45));
  }
  bag.add(sweep(line, (u) => 0.0026 * Math.pow(Math.sin(u * Math.PI), 0.4) + 0.0009, 5, 0.8), M.col || 0x6a2a2a);
  if (!M.open) { const lo = []; for (let i = 0; i <= 8; i++) { const u = i / 8 * 2 - 1; lo.push(S(u * M.w * 0.55, M.e - 0.075 + M.smile * 0.3 * u * u, 0.0, new V3())); } bag.add(sweep(lo, (u) => 0.0045 * Math.pow(Math.sin(u * Math.PI), 0.6), 5, 0.5), M.lip || mixHex(F.skin, 0xc0505a, 0.4)); }
  // brows
  const Br = F.brow;
  for (const s of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 8; i++) { const u = i / 8; pts.push(S(s * lerp(0.1, 0.72, u), Br.e + Br.arch * Math.sin(u * Math.PI) - Br.tilt * (u - 0.3), 0.004, new V3())); }
    bag.add(sweep(pts, (u) => Br.th * (0.75 + 0.5 * Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.6)) * (1 - 0.55 * u * u), 6, 0.55), Br.col);
  }
  // eyes: big stylized almonds that sit on the face plane. Each eye's vertices are recorded so blink can squash them.
  const Ey = F.eye, eyes = [];
  for (const s of [-1, 1]) {
    const c = S(s * Ey.a, Ey.e, -0.004, new V3());
    const nrm = new V3(c.x / F.rx / F.rx, c.y / F.ry / F.ry, c.z / F.rz / F.rz).normalize().lerp(v3(0, 0, 1), 0.45).normalize();
    const xA = new V3().crossVectors(UP, nrm).normalize(), yA = new V3().crossVectors(nrm, xA).normalize();
    const tilt = s * (Ey.tilt || 0), ct = Math.cos(tilt), st = Math.sin(tilt);
    const X = xA.clone().multiplyScalar(ct).addScaledVector(yA, st), Y = yA.clone().multiplyScalar(ct).addScaledVector(xA, -st);
    const start = bag.count ? bag.count() : 0, before = bag.g.length;
    const M0 = basis(X, Y, nrm, c);
    bag.add(sphG(10, 7), (x, y, z) => mixHex(0xffffff, 0xd9dbe8, sstep(0.004, -0.012, (y - c.y))), { m: M0.clone().multiply(new M4().makeScale(Ey.w, Ey.h, Ey.w * 0.55)) });
    const ic = c.clone().addScaledVector(nrm, Ey.w * 0.42).addScaledVector(X, -s * Ey.w * (Ey.look || 0.06)).addScaledVector(Y, -Ey.h * 0.06);
    const Mi = basis(X, Y, nrm, ic);
    bag.add(sphG(10, 5), (x, y) => mixHex(Ey.col2, Ey.col, sstep(ic.y - Ey.h * 0.5, ic.y + Ey.h * 0.4, y)), { m: Mi.clone().multiply(new M4().makeScale(Ey.w * 0.68, Ey.h * 0.7, Ey.w * 0.2)) });
    bag.add(sphG(8, 5), 0x0a0a14, { m: Mi.clone().multiply(new M4().makeTranslation(0, 0, Ey.w * 0.07)).multiply(new M4().makeScale(Ey.w * 0.32, Ey.h * 0.36, Ey.w * 0.16)) });
    bag.add(sphG(6, 3), 0xffffff, { m: Mi.clone().multiply(new M4().makeTranslation(s * Ey.w * 0.22, Ey.h * 0.28, Ey.w * 0.18)).multiply(new M4().makeScale(Ey.w * 0.17, Ey.h * 0.17, Ey.w * 0.06)) });
    bag.add(sphG(4, 3), 0xffffff, { m: Mi.clone().multiply(new M4().makeTranslation(-s * Ey.w * 0.2, -Ey.h * 0.26, Ey.w * 0.16)).multiply(new M4().makeScale(Ey.w * 0.08, Ey.h * 0.08, Ey.w * 0.05)) });
    // upper lash line (thick at the outer corner) + small flick
    const lp = []; for (let i = 0; i <= 10; i++) { const a = lerp(-0.15, Math.PI + 0.12, i / 10); lp.push(c.clone().addScaledVector(X, -s * Math.cos(a) * Ey.w * 1.04).addScaledVector(Y, Math.sin(a) * Ey.h * 1.0 + Ey.h * 0.02).addScaledVector(nrm, Ey.w * 0.16)); }
    bag.add(sweep(lp, (u) => (0.0018 + (Ey.lash || 0.0028) * Math.pow(1 - u, 1.4)) * Math.min(1, u * 8 + 0.3), 5, 0.6), Ey.lashCol || 0x1a1020);
    if (Ey.flick) { const o0 = lp[0], o1 = o0.clone().addScaledVector(X, s * Ey.w * 0.35).addScaledVector(Y, Ey.h * 0.25); bag.add(sweep([o0, o0.clone().lerp(o1, 0.5).addScaledVector(Y, -Ey.h * 0.03), o1], (u) => 0.0026 * (1 - u) + 0.0004, 4, 0.6), Ey.lashCol || 0x1a1020); }
    // lower lid hint
    const ll = []; for (let i = 0; i <= 6; i++) { const a = lerp(0.35, Math.PI - 0.35, i / 6); ll.push(c.clone().addScaledVector(X, -s * Math.cos(a) * Ey.w * 0.95).addScaledVector(Y, -Math.sin(a) * Ey.h * 0.98).addScaledVector(nrm, Ey.w * 0.12)); }
    bag.add(sweep(ll, (u) => 0.0012 * Math.sin(u * Math.PI) + 0.0003, 4, 0.6), mixHex(F.skin2, 0x402020, 0.3));
    let cnt = 0; for (let k = before; k < bag.g.length; k++) cnt += bag.g[k].attributes.position.count;
    eyes.push({ start, count: cnt, c, Y });
  }
  return { S, eyes };
}
// blink controller: squashes eye vertices toward each eye's centre line (bind-space edit, no allocations)
export function makeBlink(mesh, eyes) {
  const pos = mesh.geometry.attributes.position, A = pos.array, base = [];
  for (const e of eyes) base.push(A.slice(e.start * 3, (e.start + e.count) * 3));
  let nb = 2 + Math.random() * 2, bt = -1, last = -1;
  const set = (k) => {
    for (let ei = 0; ei < eyes.length; ei++) {
      const e = eyes[ei], b = base[ei], cx = e.c.x, cy = e.c.y, cz = e.c.z, Y = e.Y, s = 1 - 0.9 * k;
      for (let i = 0; i < e.count; i++) {
        const j = i * 3, x = b[j] - cx, y = b[j + 1] - cy, z = b[j + 2] - cz, d = x * Y.x + y * Y.y + z * Y.z, sh = d * (s - 1) - 0.003 * k;
        A[(e.start + i) * 3] = b[j] + Y.x * sh; A[(e.start + i) * 3 + 1] = b[j + 1] + Y.y * sh; A[(e.start + i) * 3 + 2] = b[j + 2] + Y.z * sh;
      }
    }
    pos.needsUpdate = true;
  };
  return (t, dt) => {
    if (nb - t > 8) nb = t + 2;
    if (bt < 0 && t >= nb) bt = 0;
    let a = 0;
    if (bt >= 0) { bt += dt; const u = bt / 0.18; if (u >= 1) { bt = -1; nb = t + 2.5 + 3.5 * Math.random(); } else a = Math.sin(u * Math.PI); }
    if (Math.abs(a - last) > 0.01 || (a === 0 && last !== 0)) { set(a); last = a; }
  };
}
// hair lock: from a head-surface point, swept toward tip offset, tapered and flattened
export function lock(bag, S, az, el, tip, r0, col, o = {}) {
  const a = S(az, el, o.off ?? -0.002, new V3()), d = a.clone().add(v3(tip[0], tip[1], tip[2]));
  const mid = a.clone().lerp(d, 0.45).add(v3(o.bx || 0, o.by ?? 0.01, o.bz || 0));
  const pts = curvePts([a, mid, d], o.n || 6);
  bag.add(sweep(pts, (u) => r0 * Math.pow(1 - u, o.pow || 0.7) + 0.0008, o.rs || 6, o.flat ?? 0.5), col, o.w ? { w: o.w } : {});
}
// hair cap that hugs the skull: elevation from e0 (front hairline) to top, back to eB
export function hairCap(bag, F, col, o = {}) {
  const S = headSurf({ ...F, rx: F.rx * (o.gx || 1.07), ry: F.ry * (o.gy || 1.06), rz: F.rz * (o.gz || 1.08) });
  const NA = 26, NE = 11, pos = [], idx = [];
  const front = o.front ?? 0.42, side = o.side ?? 0.05, back = o.back ?? -0.55;
  for (let j = 0; j <= NE; j++) for (let i = 0; i <= NA; i++) {
    const az = -Math.PI + i / NA * TAU, cz = Math.cos(az); // cz 1 front, -1 back
    const eMin = cz > 0 ? lerp(side, front, Math.pow(cz, o.fp || 1.4)) : lerp(side, back, Math.pow(-cz, o.bp || 1));
    const el = lerp(eMin, Math.PI / 2, j / NE);
    const q = S(az, el, 0, new V3()); pos.push(q.x, q.y, q.z);
  }
  for (let j = 0; j < NE; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + 1, c = a + NA + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // ensure outward normals
  const nr = g.attributes.normal; let sgn = 0; for (let i = 0; i < nr.count; i++) sgn += nr.getX(i) * pos[i * 3] + nr.getY(i) * pos[i * 3 + 1] + nr.getZ(i) * pos[i * 3 + 2];
  if (sgn < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
  bag.add(g, col, o.w ? { w: o.w } : {});
  return S;
}

// ------------------------------------------------------------------ finish: meshes, skeleton bind
export function finish(H, matMap) {
  H.root.updateMatrixWorld(true);
  const bonesArr = H.names.map((n) => H.bones[n]);
  H.skeleton = new THREE.Skeleton(bonesArr);
  for (const [key, mat] of Object.entries(matMap)) {
    const bag = H.bags[key]; if (!bag || !bag.g.length) continue;
    const m = new THREE.SkinnedMesh(bag.build(), mat);
    m.frustumCulled = false; m.userData.mat = key === 'head' ? 'skin' : 'cloth';
    H.root.add(m); m.bind(H.skeleton, m.matrixWorld);
    H.meshes[key] = m;
  }
  H.restQ = {}; for (const n of H.names) H.restQ[n] = H.bones[n].quaternion.clone();
  H.restP = {}; for (const n of H.names) H.restP[n] = H.bones[n].position.clone();
  H.root.scale.setScalar(H.P.scale);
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
  const names = H.names, B = H.bones, P = H.poses, st = { fly: 0, air: 0, cast: 0 };
  const tq = new Q(), oq = new Q(), oe = new E(0, 0, 0, 'YXZ'), hp = new V3();
  const body = names.filter((n) => P.idle.q[n]);
  const over = opt.overlay || (() => null);
  return (dt, t, castK) => {
    const g = H.group, par = g.parent;
    const air = g.position.y < -0.5 ? 1 : 0, flyT = par && air ? clamp((par.rotation.x - 0.15) / 0.85) : 0;
    const e = Math.min(1, dt * 5);
    st.air += (air - st.air) * e; st.fly += (flyT - st.fly) * e; st.cast = castK;
    const a = st.air, f = st.fly, c = castK;
    for (let i = 0; i < body.length; i++) {
      const n = body[i], b = B[n];
      tq.copy(P.idle.q[n]);
      if (a > 0.001 && P.hover) tq.slerp(P.hover.q[n], a);
      if (f > 0.001) tq.slerp(P.fly.q[n], f);
      if (c > 0.001) { oq.copy(P.cast.q[n]); if (P.castFly && f > 0.001) oq.slerp(P.castFly.q[n], f); tq.slerp(oq, c); }
      b.quaternion.copy(tq);
    }
    hp.copy(P.idle.hp); if (P.hover) hp.lerp(P.hover.hp, a); hp.lerp(P.fly.hp, f); hp.lerp(P.cast.hp, c * (1 - f)); B.hips.position.copy(hp);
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
export function budget(group) { let calls = 0, tris = 0; group.traverse((o) => { if (o.isMesh) { calls++; const g = o.geometry, n = g.index ? g.index.count : g.attributes.position.count; tris += n / 3 * (o.isInstancedMesh ? o.count : 1); } }); return { calls, tris: Math.round(tris) }; }

// standard assembly: materials, bind, blink, pose animator, glow pulse
export function assemble(H, o) {
  const mats = {
    suit: stdMat({ roughness: o.suitRough ?? 0.55, metalness: o.suitMetal ?? 0.04 }),
    trim: stdMat({ roughness: o.trimRough ?? 0.3, metalness: o.trimMetal ?? 0.6, side: o.trimSide || THREE.FrontSide }),
    glow: stdMat({ roughness: 0.35, metalness: 0, emissive: o.glow, emissiveIntensity: o.glowBase ?? 0.9 }),
    head: stdMat({ roughness: o.headRough ?? 0.55 }),
    ...(o.extraMats || {}),
  };
  finish(H, mats);
  const blink = H.eyes ? makeBlink(H.meshes.head, H.eyes) : null;
  const cc = castCtl(o.castDur || 0.7), gb = o.glowBase ?? 0.9;
  let k = 0;
  const anim = animator(H, { overlay: (t, dt, st) => { if (o.overlay) o.overlay(t, dt, st); } });
  const api = {
    group: H.group, gloveColor: o.gloveColor, kit: H,
    cast() { cc.go(); if (o.onCast) o.onCast(); },
    update(dt, t) {
      dt = Math.min(dt || 0, 0.1); k = cc.step(dt);
      const st = anim(dt, t, k);
      if (blink) blink(t, dt);
      mats.glow.emissiveIntensity = gb * (0.85 + 0.15 * Math.sin(t * 2.2)) + 1.8 * k;
      if (o.update) o.update(dt, t, st, k);
    },
  };
  api.update(0, 0);
  return api;
}

// ------------------------------------------------------------------ cape / mantle on a bone chain (two layers: outer + lining)
// o: { top, bot, wTop, wBot, z0, zb, bones, cols, rows, hem(u)->dy, outer(u,v)->hex, inner(u,v)->hex, bag, wrap, key }
export function cape(H, o) {
  const key = o.key || 'cape', nb = o.bones || 5, pts = [];
  for (let i = 0; i < nb; i++) { const t = i / (nb - 1); pts.push(v3((o.x || 0) + (o.xb || 0) * t, lerp(o.top, o.bot, t), lerp(o.z0, o.zb, t))); }
  H.addChain(key, o.parent || 'chest', pts);
  const bag = H.bag(o.bag || 'cape'), wfn = chainWeight(H, key, o.parent || 'chest', 0.7);
  const C = o.cols || 14, R = o.rows || 16, grid = [];
  for (let j = 0; j <= R; j++) { const v = j / R, row = []; for (let i = 0; i <= C; i++) {
    const u = i / C, w = lerp(o.wTop, o.wBot, Math.pow(v, 0.75)), e = (u - 0.5) * 2;
    const x = (o.x || 0) + (o.xb || 0) * v + e * w, y = lerp(o.top, o.bot, v) - (o.hem ? o.hem(u) * sstep(0.55, 1, v) : 0);
    const z = lerp(o.z0, o.zb, v) + e * e * (o.wrap ?? 0.1) * (1 - 0.6 * v) + 0.012 * Math.sin(e * Math.PI * 3) * v * (o.folds ?? 1);
    row.push(v3(x, y, z)); } grid.push(row); }
  const mk = (off, flip, colFn) => {
    const pos = [], idx = [], col = [], c = new THREE.Color();
    for (let j = 0; j <= R; j++) for (let i = 0; i <= C; i++) { const p = grid[j][i]; pos.push(p.x, p.y, p.z + off); c.set(colFn(i / C, j / R)); col.push(c.r, c.g, c.b); }
    for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const a = j * (C + 1) + i, b = a + 1, cc = a + C + 1, d = cc + 1; if (flip) idx.push(a, b, cc, b, d, cc); else idx.push(a, cc, b, b, cc, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    let s = 0; const nr = g.attributes.normal; for (let i = 0; i < nr.count; i++) s += nr.getZ(i);
    if ((s < 0) === flip) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
    const ng = g.toNonIndexed(); const cl = ng.attributes.color; ng.deleteAttribute('color');
    bag.add(ng, (x, y, z) => 0xffffff, { w: wfn }).setAttribute('color', cl);
  };
  mk(0, false, o.outer); mk(0.005, true, o.inner || o.outer);
  return key;
}

// ------------------------------------------------------------------ head placement + standard pose set
export const HEAD_S = 1.1;
export const HEAD_C = v3(0, 1.664, 0.014); // skull centre in rest space (head bone at 1.555)

// shared: put a head (face + hair) on the hero. face(bag) builds in head-local space.
export function addHead(H, F, hair) {
  const hb = H.bag('head'); hb.w = 'head';
  const HC = HEAD_C.clone(); if (H.P.build === 'f') HC.y -= 0.012;
  HC.y += 0.008;
  hb.xf = new M4().makeTranslation(HC.x, HC.y, HC.z).multiply(new M4().makeScale(HEAD_S, HEAD_S, HEAD_S));
  const { S, eyes } = buildFace(hb, F);
  for (const e of eyes) e.c.multiplyScalar(HEAD_S).add(HC);
  H.eyes = eyes;
  hair(hb, S);
  hb.xf = null;
  H.headXf = HC;
  return S;
}
// common poses: heroic idle variants, airborne hover, flying and casting
export function stdPoses(H, o) {
  definePose(H, 'idle', o.idle);
  definePose(H, 'hover', o.hover || {
    hips: [0, 0.02, 0], spine: [0.04, 0, 0], chest: [-0.03, 0, 0], head: [-0.06, 0, 0],
    handL: { t: [0.3, 0.98, 0.08], pole: [0.8, 1.0, -0.6], rot: [0, 0, -0.2] }, handR: { t: [-0.3, 0.98, 0.08], pole: [-0.8, 1.0, -0.6], rot: [0, 0, 0.2] },
    footL: { t: [0.11, 0.36, 0.16], pole: [0.1, 0.6, 1.5], rot: [0.75, 0.1, 0] }, footR: { t: [-0.09, 0.1, -0.04], pole: [-0.1, 0.5, 1.5], rot: [0.9, -0.08, 0] },
  });
  definePose(H, 'fly', o.fly);
  definePose(H, 'cast', o.cast);
  definePose(H, 'castFly', o.castFly);
}

