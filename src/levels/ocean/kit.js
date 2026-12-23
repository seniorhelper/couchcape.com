// Shared kit for the Open Ocean and Low Orbit worlds: part builder (merges by material), detail texture sets,
// tolerant power/grab helpers, goal tracker, field-note plaques, a pooled spray system and the people adapter.
// All original, procedural. Nothing here allocates per frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { triplanar } from '../../gfx/textures.js';

export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function mulberry(seed) {
  let t = seed >>> 0;
  return () => { t += 1831565813; let r = Math.imul(t ^ (t >>> 15), t | 1); r ^= r + Math.imul(r ^ (r >>> 7), r | 61); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}
// tileable-when-asked value noise (period p in lattice cells, 0 = no wrap)
function hash3(i, j, k, s) { let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177) ^ Math.imul(s, 2246822519); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; }
export function noise3(x, y, z, s = 1) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  return lerp(lerp(lerp(hash3(xi, yi, zi, s), hash3(xi + 1, yi, zi, s), u), lerp(hash3(xi, yi + 1, zi, s), hash3(xi + 1, yi + 1, zi, s), u), v),
    lerp(lerp(hash3(xi, yi, zi + 1, s), hash3(xi + 1, yi, zi + 1, s), u), lerp(hash3(xi, yi + 1, zi + 1, s), hash3(xi + 1, yi + 1, zi + 1, s), u), v), w);
}
export function noise2t(x, y, p, s = 1) { // tileable: x, y in [0, p)
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % p) + p) % p, x1 = (x0 + 1) % p, y0 = ((yi % p) + p) % p, y1 = (y0 + 1) % p;
  return lerp(lerp(hash3(x0, y0, 0, s), hash3(x1, y0, 0, s), u), lerp(hash3(x0, y1, 0, s), hash3(x1, y1, 0, s), u), v);
}
export function fbm2t(u, v, p, oct, s) { let a = 0.5, r = 0, n = 0; for (let o = 0; o < oct; o++) { r += a * noise2t(u * p, v * p, p, s + o); n += a; a *= 0.5; p *= 2; } return r / n; }

// ------------------------------------------------------------------ detail texture sets (same shape as gfx getTextureSet)
const SETS = new Map();
function dataTex(a, S, srgb) {
  const t = new THREE.DataTexture(a, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
// fn(u, v, out): out = [height, albedo r, g, b, roughness multiplier]
function makeSet(key, S, nStr, fn) {
  if (SETS.has(key)) return SETS.get(key);
  const N = S * S, h = new Float32Array(N), al = new Uint8Array(N * 4), nr = new Uint8Array(N * 4), ro = new Float32Array(N), o = [0, 1, 1, 1, 1]; let lum = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x; o[0] = 0; o[1] = o[2] = o[3] = o[4] = 1; fn(x / S, y / S, o);
    h[i] = o[0]; ro[i] = clamp(o[4]); for (let c = 0; c < 3; c++) al[i * 4 + c] = clamp(o[1 + c]) * 255; al[i * 4 + 3] = 255;
    lum += 0.2126 * clamp(o[1]) ** 2.2 + 0.7152 * clamp(o[2]) ** 2.2 + 0.0722 * clamp(o[3]) ** 2.2;
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, dx = (h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S]) * nStr, dy = (h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]) * nStr, l = 1 / Math.hypot(dx, dy, 1);
    nr[i * 4] = (-dx * l * 0.5 + 0.5) * 255; nr[i * 4 + 1] = (-dy * l * 0.5 + 0.5) * 255; nr[i * 4 + 2] = (l * 0.5 + 0.5) * 255; nr[i * 4 + 3] = ro[i] * 255;
  }
  const set = { kind: key, variant: key, size: S, map: dataTex(al, S, true), normalMap: dataTex(nr, S, false), roughnessMap: null, mean: lum / N };
  SETS.set(key, set); return set;
}
export function detailSet(kind) {
  const R = mulberry(77), line = (u, n, w) => { const f = Math.abs(((u * n) % 1) - 0.5); return sstep(0.5 - w * n, 0.5, f); };
  if (kind === 'plate') { // painted steel plate: seams, weld beads, rivets, rust weeping down from the seams, chalky wear
    const drip = Array.from({ length: 26 }, () => [R(), (R() * 2 | 0) / 2, 0.06 + R() * 0.3, 0.003 + R() * 0.012]);
    return makeSet('plate', 512, 5, (u, v, o) => {
      const sy = line(v + 0.25, 2, 0.004), sx = line(u + 0.13 + (v > 0.25 && v < 0.75 ? 0.25 : 0), 2, 0.004), seam = Math.max(sy, sx);
      const n = fbm2t(u, v, 4, 5, 3), f = noise2t(u * 128, v * 128, 128, 9), big = fbm2t(u, v, 2, 3, 21);
      let rust = sstep(0.68, 0.8, n) * 0.5 * sstep(0.3, 0.7, f + big * 0.3) + seam * 0.4 * sstep(0.4, 0.65, big);
      for (const d of drip) { let dv = d[1] + 0.25 - v; dv -= Math.floor(dv); if (dv < d[2]) { let du = Math.abs(u - d[0] - (n - 0.5) * 0.02); du = Math.min(du, 1 - du); rust += (1 - sstep(0, d[3], du)) * (1 - dv / d[2]) * 0.6; } }
      rust = clamp(rust); const rv = (v * 32) % 1 - 0.5, ru = (u * 32) % 1 - 0.5;
      const riv = (Math.abs(((v + 0.25 + 0.018) * 2) % 1 - 0.0) < 0.012 || Math.abs(((v + 0.25 - 0.018) * 2) % 1 - 0.0) < 0.012) ? Math.max(0, 1 - (ru * ru + 0 * rv) * 22) : 0;
      const wear = 0.86 + 0.14 * n - 0.1 * sstep(0.55, 0.8, f) * big;
      o[0] = seam * -0.5 + riv * 0.35 + rust * (f - 0.5) * 0.12 + (big - 0.5) * 0.25;
      o[1] = lerp(wear, 0.42 + f * 0.12, rust); o[2] = lerp(wear, 0.22 + f * 0.08, rust); o[3] = lerp(wear * 0.99, 0.12 + f * 0.05, rust); o[4] = lerp(0.62 + 0.25 * n, 1, rust);
    });
  }
  if (kind === 'turf') { // weathered stone and salt-bitten turf: broken lumps over fine grit
    return makeSet('turf', 512, 6, (u, v, o) => { const a = fbm2t(u, v, 5, 6, 61), r = 1 - Math.abs(fbm2t(u, v, 9, 5, 67) * 2 - 1), g = noise2t(u * 180, v * 180, 180, 3), k = 0.52 + a * 0.55 - (1 - r) * 0.35 + (g - 0.5) * 0.14; o[0] = a * 0.9 + r * r * 0.5 + g * 0.06; o[1] = k * 1.02; o[2] = k; o[3] = k * 0.95; o[4] = 0.88 + 0.12 * g; });
  }
  if (kind === 'foil') { // multi-layer insulation: crumpled facets with sharp creases
    const P = Array.from({ length: 90 }, () => [R(), R(), R() * 2 - 1, R() * 2 - 1, R()]);
    return makeSet('foil', 256, 9, (u, v, o) => {
      let b = 9, b2 = 9, bi = 0; for (let i = 0; i < P.length; i++) { let dx = Math.abs(u - P[i][0]), dy = Math.abs(v - P[i][1]); if (dx > 0.5) dx = 1 - dx; if (dy > 0.5) dy = 1 - dy; const d = dx * dx + dy * dy; if (d < b) { b2 = b; b = d; bi = i; } else if (d < b2) b2 = d; }
      const p = P[bi]; let dx = u - p[0], dy = v - p[1]; dx -= Math.round(dx); dy -= Math.round(dy); const e = Math.sqrt(b2) - Math.sqrt(b);
      o[0] = (dx * p[2] + dy * p[3]) * 5 + (1 - sstep(0, 0.02, e)) * 0.25; const k = 0.82 + 0.18 * p[4]; o[1] = o[2] = o[3] = k; o[4] = 0.7 + 0.3 * p[4];
    });
  }
  if (kind === 'blanket') { // quilted white thermal cloth: stitched squares, soft folds, scuffs
    return makeSet('blanket', 256, 4, (u, v, o) => {
      const a = Math.abs(((u * 4) % 1) - 0.5) * 2, b = Math.abs(((v * 4) % 1) - 0.5) * 2, st = Math.max(sstep(0.93, 1, a), sstep(0.93, 1, b)), n = fbm2t(u, v, 6, 4, 8);
      o[0] = (1 - Math.max(a, b) ** 4) * 0.35 + n * 0.8 - st * 0.4; const k = 0.88 + 0.12 * n - st * 0.18; o[1] = k; o[2] = k; o[3] = k * 0.985; o[4] = 0.85 + 0.15 * n;
    });
  }
  if (kind === 'panel') { // spacecraft skin: machined panels, fasteners, thin tape lines
    const cells = Array.from({ length: 64 }, () => R());
    return makeSet('panel', 512, 4, (u, v, o) => {
      const cx = Math.floor(u * 4), cy = Math.floor(v * 4), c = cells[cy * 8 + cx], n = fbm2t(u, v, 8, 4, 31);
      const split = c > 0.6 ? line(u, 8, 0.0022) : c < 0.3 ? line(v, 8, 0.0022) : 0, seam = Math.max(line(u, 4, 0.003), line(v, 4, 0.003), split * 0.7);
      const ru = (u * 32) % 1 - 0.5, rv = (v * 32) % 1 - 0.5, eu = (u * 4) % 1, ev = (v * 4) % 1, near = Math.min(eu, 1 - eu, ev, 1 - ev) < 0.07 && Math.min(eu, 1 - eu, ev, 1 - ev) > 0.02;
      const riv = near ? Math.max(0, 1 - (ru * ru + rv * rv) * 26) : 0;
      const k = 0.8 + 0.12 * c + 0.1 * (n - 0.5) - seam * 0.45 + riv * 0.05; o[0] = riv * 0.3 - seam * 0.6 + (n - 0.5) * 0.12; o[1] = k; o[2] = k; o[3] = k; o[4] = 0.72 + 0.28 * n;
    });
  }
  if (kind === 'skin') { // whale and dolphin hide: fine mottling, scars, scattered barnacle spots
    const spots = Array.from({ length: 40 }, () => [R(), R(), 0.004 + R() * 0.012]);
    return makeSet('skin', 256, 2.2, (u, v, o) => {
      const n = fbm2t(u, v, 5, 5, 41), f = noise2t(u * 64, v * 64, 64, 5); let s = 0; for (const p of spots) { const d = Math.hypot(u - p[0], v - p[1]); s = Math.max(s, 1 - sstep(p[2] * 0.5, p[2], d)); }
      const scar = sstep(0.485, 0.5, noise2t(u * 5 + 3, v * 24, 120, 6)) * sstep(0.515, 0.5, noise2t(u * 5 + 3, v * 24, 120, 6)) * 0.4;
      const k = 0.62 + 0.36 * n + 0.05 * f + s * 0.25 + scar * 0.3; o[0] = n * 0.5 + s * 0.6; o[1] = k; o[2] = k; o[3] = k * 1.02; o[4] = 0.55 + 0.3 * n + s * 0.2;
    });
  }
  return null;
}
/** Vertex-coloured PBR material with triplanar detail in object space (so it rides along with moving things). */
export function pbr({ set = null, scale = 0.4, rough = 0.8, metal = 0, ns = 1, amt = 0.9, color = 0xffffff, side = THREE.FrontSide, env = 1, fade = 120, emissive, emI = 1, space = 'object' } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: rough, metalness: metal, side, envMapIntensity: env });
  if (emissive !== undefined) { m.emissive.setHex(emissive); m.emissiveIntensity = emI; }
  if (set) triplanar(m, set, { scale, space, normalStr: ns, albAmt: amt, albGain: 1 / Math.max(0.05, set.mean), fade });
  return m;
}

// ------------------------------------------------------------------ part builder: collects parts per material key, merges them
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
export class Parts {
  constructor(seed = 1) { this.b = {}; this.seed = seed; }
  /** o: p [x,y,z], r [x,y,z] euler, s number|[x,y,z], ao 0..1 underside darkening, dirt 0..1, y0/y1 height range that gets dirtier downward */
  add(key, geo, color, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    if (o.m) g.applyMatrix4(o.m); else {
      const s = o.s === undefined ? 1 : o.s; _s.set(...(Array.isArray(s) ? s : [s, s, s])); _p.set(...(o.p || [0, 0, 0]));
      if (o.q) _q.copy(o.q); else _q.setFromEuler(_e.set(...(o.r || [0, 0, 0]))); g.applyMatrix4(_m.compose(_p, _q, _s));
    }
    const P = g.attributes.position, N = g.attributes.normal, col = new Float32Array(P.count * 3), ao = o.ao ?? 0.45, dirt = o.dirt ?? 0.22; _c.set(color);
    for (let i = 0; i < P.count; i++) {
      let k = 1 - ao * 0.5 * (1 - N.getY(i)) * (N.getY(i) < 0 ? 1 : 0.5); const n = noise3(P.getX(i) * 0.9, P.getY(i) * 0.9, P.getZ(i) * 0.9, this.seed); k *= 1 - dirt * n;
      if (o.y1 !== undefined) k *= lerp(0.45, 1, sstep(o.y0, o.y1, P.getY(i)));
      col[i * 3] = _c.r * k; col[i * 3 + 1] = _c.g * k; col[i * 3 + 2] = _c.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); (this.b[key] ||= []).push(g); return this;
  }
  box(key, w, h, d, color, o) { return this.add(key, bevelBox(w, h, d, o && o.bv), color, o); }
  cyl(key, r0, r1, h, color, o = {}) { return this.add(key, new THREE.CylinderGeometry(r1, r0, h, o.seg || 16, 1, !!o.open), color, o); }
  /** round bar from a to b */
  bar(key, a, b, r, color, seg = 6, o = {}) { _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = _d.length(); if (L < 1e-4) return this; const q = new THREE.Quaternion().setFromUnitVectors(_up, _d.normalize()); return this.add(key, new THREE.CylinderGeometry(o.r1 ?? r, r, L, seg, 1, L > r * 12), color, { ...o, p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], q }); }
  rail(key, pts, h, r, color, step = 1.6) { // guard rail along a polyline: posts + 2 bars
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.round(L / step));
      for (const f of [1, 0.55]) this.bar(key, [a[0], a[1] + h * f, a[2]], [b[0], b[1] + h * f, b[2]], r, color, 5);
      for (let k = 0; k <= n; k++) { const t = k / n, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), z = lerp(a[2], b[2], t); this.bar(key, [x, y, z], [x, y + h, z], r, color, 5); } }
    return this;
  }
  /** square lattice mast/truss between two points */
  truss(key, a, b, w, bays, r, color) {
    const A = V(...a), B = V(...b), dir = B.clone().sub(A), L = dir.length(); dir.normalize(); const s = V(Math.abs(dir.y) > 0.9 ? 1 : 0, Math.abs(dir.y) > 0.9 ? 0 : 1, 0).cross(dir).normalize(), u = dir.clone().cross(s), c = [];
    for (let i = 0; i <= bays; i++) c.push([[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([x, y]) => { const p = A.clone().addScaledVector(dir, L * i / bays).addScaledVector(s, x * w / 2).addScaledVector(u, y * w / 2); return [p.x, p.y, p.z]; }));
    for (let k = 0; k < 4; k++) this.bar(key, c[0][k], c[bays][k], r * 1.4, color, 5);
    for (let i = 0; i < bays; i++) for (let k = 0; k < 4; k++) { this.bar(key, c[i][k], c[i][(k + 1) % 4], r, color, 4); this.bar(key, i % 2 ? c[i][k] : c[i][(k + 1) % 4], i % 2 ? c[i + 1][(k + 1) % 4] : c[i + 1][k], r * 0.8, color, 4); }
    return this;
  }
  geo(key) { const g = mergeGeometries(this.b[key]); this.b[key].forEach(x => x.dispose()); g.computeBoundingSphere(); return g; }
  build(mats, name = 'parts') {
    const root = new THREE.Group(); root.name = name;
    for (const k in this.b) { if (!mats[k]) { console.warn('kit: no material', k); continue; } const m = new THREE.Mesh(this.geo(k), mats[k]); m.name = name + ':' + k; m.userData.matLocked = true; root.add(m); }
    this.b = {}; return root;
  }
}
export function bevelBox(w, h, d, bv = -1) { // box with chamfered edges: catches light like real plate does
  const b = bv < 0 || bv === undefined ? Math.min(0.06, Math.min(w, h, d) * 0.12) : bv; if (b < 0.004) return new THREE.BoxGeometry(w, h, d);
  const s = new THREE.Shape(), x = w / 2 - b, y = h / 2 - b; s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - 2 * b), bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 1, steps: 1 }); g.translate(0, 0, -(d - 2 * b) / 2); return g;
}
/** loft closed cross sections: secs = [[x,y,z],...][] ; caps close both ends */
export function loft(secs, { capA = true, capB = true, closed = true } = {}) {
  const n = secs[0].length, pos = [], uv = [], idx = [];
  secs.forEach((s, i) => s.forEach((p, j) => { pos.push(...p); uv.push(j / n, i / (secs.length - 1)); }));
  for (let i = 0; i < secs.length - 1; i++) for (let j = 0; j < (closed ? n : n - 1); j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; idx.push(a, c, b, b, c, d); }
  const cap = (i, f) => { const s = secs[i], c = pos.length / 3; let x = 0, y = 0, z = 0; s.forEach(p => { x += p[0] / n; y += p[1] / n; z += p[2] / n; }); pos.push(x, y, z); uv.push(0.5, 0.5); for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n; if (f) idx.push(c, a, b); else idx.push(c, b, a); } };
  if (closed && capA) cap(0, true); if (closed && capB) cap(secs.length - 1, false);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// ------------------------------------------------------------------ power / grab helpers (tolerant to every caller style)
export function kindOf(power, info) { return (info && info.kind) || (power && typeof power === 'object' && (power.kind || power.id)) || (typeof power === 'string' ? power : 'shot'); }
export function makeTarget(pos, radius, hit, o = {}) { return { pos, radius, alive: true, ...o, hit(power, info) { if (!this.alive) return; try { hit(this, kindOf(power, info), info || null); } catch (e) { console.warn('target hit', e); } } }; }
export function removeFrom(a, x) { const i = a.indexOf(x); if (i >= 0) a.splice(i, 1); }
export function goalTracker(ctx, world, goals) {
  return id => { const g = goals.find(q => q.id === id); if (!g || g.done) return false; g.done = true;
    try { ctx.bus.emit('goalDone', { world, id, label: g.label }); ctx.bus.emit('toast', `Done: ${g.label}`); } catch (e) { console.warn(e); } return true; };
}
export function sfx(ctx, name, pos, vol = 1) { const f = ctx.sys && ctx.sys.fx; try { if (f && f.sound) f.sound(name, pos, vol); } catch (e) { /* optional */ } }
export function tell(ctx, text, who, secs) { try { ctx.say && ctx.say(text, who, secs); } catch (e) { console.warn(e); } }

/** A field-note board you look at to learn. Returns the mesh (userData.plaque is what the game reads). */
export function makePlaque(title, text, tint = '#0f2a3d') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 320; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 320); gr.addColorStop(0, tint); gr.addColorStop(1, '#07141d'); g.fillStyle = gr; g.fillRect(0, 0, 512, 320);
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.strokeRect(12, 12, 488, 296); g.fillStyle = '#ffe2a0'; g.font = '600 34px Georgia, serif'; wrapText(g, title, 34, 62, 444, 38, 2);
  g.fillStyle = '#e8f1f6'; g.font = '23px "Segoe UI", system-ui, sans-serif'; wrapText(g, text, 34, 128, 444, 30, 6);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35, side: THREE.DoubleSide }));
  m.userData = { plaque: text, plaqueTitle: title, plaqueWho: 'Field notes', matLocked: true }; m.name = 'plaque'; return m;
}
function wrapText(g, s, x, y, w, lh, max) { let line = '', n = 0; for (const word of s.split(' ')) { if (g.measureText(line + word).width > w && line) { g.fillText(line, x, y); y += lh; line = ''; if (++n >= max) return; } line += word + ' '; } g.fillText(line, x, y); }

export function softTexture(size = 128, lumpy = 0.6) { // soft lumpy puff (alpha) used for spray, smoke and glow
  const a = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const u = x / size * 2 - 1, v = y / size * 2 - 1, r = Math.hypot(u, v), n = fbm2t(x / size, y / size, 5, 4, 12); const k = clamp((1 - r) * 1.5 - (1 - n) * lumpy) * sstep(1, 0.6, r); const i = (y * size + x) * 4; a[i] = a[i + 1] = a[i + 2] = 255; a[i + 3] = clamp(k) * 255; }
  return dataTex(a, size, false);
}

// ------------------------------------------------------------------ spray / puff pool: one draw, motion in the vertex shader
export class Puffs {
  constructor(parent, max = 160, { g = 6, color = 0xffffff, tex } = {}) {
    const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.p = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.v = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.k = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    geo.setAttribute('aP', this.p); geo.setAttribute('aV', this.v); geo.setAttribute('aK', this.k); geo.instanceCount = max; this.max = max; this.i = 0; this.t = 0; this.until = 0;
    for (let i = 0; i < max; i++) this.p.array[i * 4 + 3] = -99;
    this.U = { uT: { value: 0 }, uG: { value: g }, uTex: { value: tex || softTexture() }, uCol: { value: new THREE.Color(color) }, uLit: { value: 1 } };
    const mat = new THREE.ShaderMaterial({ uniforms: this.U, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 aP, aV, aK; uniform float uT, uG; varying vec2 vU; varying float vA;
void main(){ float t = uT - aP.w, u = t / max(aV.w, .01); if (u < 0. || u > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float dr = (1. - exp(-1.6 * t)) / 1.6; vec3 c = aP.xyz + aV.xyz * dr; c.y -= .5 * uG * aK.w * t * t;
  float s = aK.x * (.35 + .65 * sqrt(u)) , a = aK.y + t * .5 * sign(aK.y - 3.); vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * s;
  vec4 m = modelViewMatrix * vec4(c, 1.); float near = smoothstep(.5, 2.2, -m.z); m.xy += q; vU = position.xy * .5 + .5; vA = aK.z * smoothstep(0., .08, u) * (1. - u) * near; gl_Position = projectionMatrix * m; }`,
      fragmentShader: `uniform sampler2D uTex; uniform vec3 uCol; uniform float uLit; varying vec2 vU; varying float vA;
void main(){ float a = texture2D(uTex, vU).a * vA; if (a < .004) discard; gl_FragColor = vec4(uCol * uLit * (.82 + .3 * vU.y), a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false; this.mesh.name = 'puffs'; parent.add(this.mesh);
  }
  spawn(x, y, z, vx, vy, vz, size, life, alpha = 0.7, grav = 1) {
    const i = this.i; this.i = (i + 1) % this.max; const P = this.p.array, W = this.v.array, K = this.k.array, j = i * 4;
    P[j] = x; P[j + 1] = y; P[j + 2] = z; P[j + 3] = this.t; W[j] = vx; W[j + 1] = vy; W[j + 2] = vz; W[j + 3] = life; K[j] = size; K[j + 1] = Math.random() * 6.28; K[j + 2] = alpha; K[j + 3] = grav;
    this.p.needsUpdate = this.v.needsUpdate = this.k.needsUpdate = true; this.until = Math.max(this.until, this.t + life);
  }
  burst(x, y, z, size, n = 14) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = Math.random(), s = size; this.spawn(x + Math.cos(a) * r * s * 0.5, y, z + Math.sin(a) * r * s * 0.5, Math.cos(a) * r * s * 1.3, s * (1.4 + Math.random() * 2.2) * (1.1 - r * 0.6), Math.sin(a) * r * s * 1.3, s * (0.35 + Math.random() * 0.5), 1.1 + Math.random() * 1.3, 0.75); } }
  update(dt) { this.t += dt; this.U.uT.value = this.t; this.mesh.visible = this.t < this.until; }
}

// ------------------------------------------------------------------ people: the shared realistic people when available, a proper lofted figure otherwise
let _people = null;
const loadPeople = () => (_people ||= import('../../art/people.js').catch(() => null));
/** spec: {seed, sex, age, outfit, anim, shirt, trousers, vest, pos, ry}. Returns a handle at once; the real person swaps in when it has loaded. */
export function addPerson(parent, spec) {
  const g = new THREE.Group(); g.position.copy(spec.pos || V()); g.rotation.y = spec.ry || 0; g.userData.person = true; parent.add(g);
  const h = { group: g, person: null, anim: spec.anim || 'idle', acc: 0, play(a) { this.anim = a; const p = this.person && (this.person.play ? this.person : this.person.person); if (p && p.play) try { p.play(a, { loop: true }); if (p.setExpression) p.setExpression(a === 'cheer' ? 'smile' : 'neutral'); } catch (e) { /* clip missing */ } },
    update(dt, t, d2) { g.visible = d2 < 190 * 190; if (!g.visible) return; if (this.person) { this.acc += dt; if (d2 < 2500 || this.acc > 0.066) { this.person.update(this.acc, t); this.acc = 0; } } else if (fall) { const w = this.anim === 'wave' || this.anim === 'cheer' ? 1 : 0; fall.rotation.z = Math.sin(t * 1.3 + (spec.seed || 0)) * 0.03 * (1 + w); fall.position.y = w * Math.abs(Math.sin(t * 3)) * 0.04; } },
    dispose() { if (this.person && this.person.dispose) this.person.dispose(); } };
  let fall = fallbackFigure(spec); g.add(fall);
  loadPeople().then(m => { const make = m && (m.makePerson || m.createPerson); if (!make) return; try { const p = make({ seed: spec.seed, sex: spec.sex, age: spec.age, outfit: spec.outfit, detail: 'extra' }), o = p.group || p.root || p.mesh; if (!o) return;
    if (p.group) p.group.position.set(0, 0, 0); g.remove(fall); fall.geometry.dispose(); fall = null; g.add(o); h.person = p; h.play(h.anim); if (spec.vest) { const v = lifeVest(spec.vest); g.add(v); } } catch (e) { console.warn('person failed, keeping the built-in figure', e); } });
  return h;
}
let _figMat = null, _vestGeo = null;
const figMat = () => (_figMat ||= pbr({ rough: 0.82 }));
function lifeVest(color) { if (!_vestGeo) { const P = new Parts(5); vestParts(P, color); _vestGeo = P.geo('a'); } return new THREE.Mesh(_vestGeo, figMat()); }
function ring(y, rx, rz, cz = 0, cx = 0, n = 14) { return Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return [cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz]; }); }
function vestParts(P, color) {
  P.add('a', loft([ring(1.0, 0.185, 0.135, 0.01), ring(1.04, 0.2, 0.155, 0.012), ring(1.22, 0.21, 0.165, 0.014), ring(1.38, 0.19, 0.14, 0.006), ring(1.43, 0.15, 0.1, 0)]), color, { dirt: 0.15 });
  for (const y of [1.1, 1.24]) P.add('a', loft([ring(y, 0.212, 0.17, 0.013), ring(y + 0.035, 0.213, 0.171, 0.013)], { capA: false, capB: false }), 0xd9dde0, { ao: 0 });
  P.box('a', 0.03, 0.3, 0.02, 0x22262a, { p: [0, 1.2, 0.175] });
}
export function fallbackFigure(s = {}) {
  const P = new Parts(s.seed || 3), R = mulberry((s.seed || 3) * 91), skin = [0xd9a47c, 0xb97f56, 0x8a5a3a, 0xe6bb98, 0x5f3c28][(R() * 5) | 0], hair = [0x2a1c14, 0x17120f, 0x5a3a22, 0x8d8a86][(R() * 4) | 0], sh = s.shirt ?? 0x35506b, tr = s.trousers ?? 0x2b2f36;
  const wave = s.anim === 'wave' || s.anim === 'cheer';
  // legs, boots
  for (const x of [-1, 1]) {
    P.add('a', loft([ring(0.1, 0.055, 0.06, 0, x * 0.1), ring(0.3, 0.068, 0.075, -0.006, x * 0.1), ring(0.5, 0.066, 0.072, 0.004, x * 0.098), ring(0.72, 0.088, 0.094, 0.004, x * 0.095), ring(0.92, 0.1, 0.112, -0.004, x * 0.085)]), tr);
    P.add('a', loft([ring(0, 0.055, 0.13, 0.05, x * 0.1), ring(0.05, 0.056, 0.13, 0.05, x * 0.1), ring(0.1, 0.06, 0.09, 0.015, x * 0.1), ring(0.26, 0.074, 0.08, 0, x * 0.1)]), 0x1d1c1a);
    // arm: raised when waving, relaxed otherwise
    const up = wave && x > 0, a = [x * 0.2, 1.38, 0], b = up ? [x * 0.36, 1.55, 0.03] : [x * 0.26, 1.12, -0.01], c = up ? [x * 0.33, 1.83, 0.08] : [x * 0.25, 0.88, 0.09];
    P.add('a', new THREE.SphereGeometry(0.075, 10, 8), sh, { p: a }); P.bar('a', a, b, 0.062, sh, 10, { r1: 0.052 }); P.add('a', new THREE.SphereGeometry(0.052, 10, 8), sh, { p: b }); P.bar('a', b, c, 0.05, sh, 10, { r1: 0.036 });
    P.add('a', new THREE.SphereGeometry(0.045, 10, 8), skin, { p: [c[0], c[1] + (up ? 0.06 : -0.05), c[2] + 0.02], s: [0.75, 1.35, 0.6] });
  }
  P.add('a', loft([ring(0.86, 0.15, 0.12, -0.004), ring(0.95, 0.165, 0.125), ring(1.08, 0.15, 0.108, 0.006), ring(1.25, 0.175, 0.125, 0.01), ring(1.38, 0.185, 0.115), ring(1.46, 0.1, 0.075, -0.005), ring(1.49, 0.062, 0.062, -0.004)]), sh);
  P.add('a', loft([ring(1.45, 0.052, 0.054), ring(1.56, 0.05, 0.054, 0.006)]), skin);
  P.add('a', loft([ring(1.52, 0.035, 0.04, 0.045), ring(1.545, 0.055, 0.075, 0.022), ring(1.6, 0.068, 0.092, 0.014), ring(1.66, 0.075, 0.098, 0.01), ring(1.72, 0.073, 0.096, 0.004), ring(1.77, 0.055, 0.075), ring(1.795, 0.02, 0.03)]), skin, { ao: 0.6 });
  P.add('a', loft([ring(1.645, 0.013, 0.012, 0.106), ring(1.61, 0.018, 0.02, 0.11), ring(1.6, 0.012, 0.01, 0.108)]), skin);
  for (const x of [-1, 1]) { P.add('a', new THREE.SphereGeometry(0.0125, 8, 6), 0x1a1512, { p: [x * 0.03, 1.662, 0.099], s: [1.2, 0.7, 0.5] }); P.box('a', 0.034, 0.007, 0.01, hair, { p: [x * 0.031, 1.685, 0.102], bv: 0 }); P.add('a', new THREE.SphereGeometry(0.02, 8, 6), skin, { p: [x * 0.077, 1.65, 0], s: [0.45, 1.4, 0.8] }); }
  P.box('a', 0.045, 0.008, 0.008, 0x8d5044, { p: [0, 1.578, 0.1], bv: 0 });
  if (s.hat) { P.add('a', loft([ring(1.7, 0.084, 0.108), ring(1.76, 0.08, 0.1), ring(1.82, 0.04, 0.05)]), s.hat); } else P.add('a', loft([ring(1.64, 0.077, 0.075, -0.035), ring(1.7, 0.084, 0.098, -0.014), ring(1.76, 0.074, 0.096, -0.004), ring(1.81, 0.035, 0.05, -0.005)]), hair);
  if (s.vest) vestParts(P, s.vest);
  const m = new THREE.Mesh(P.geo('a'), figMat()); m.userData.matLocked = true; m.name = 'figure'; return m;
}

// ------------------------------------------------------------------ fire: the shared flame when available, crossed shader sheets otherwise
export function makeFire(ctx, parent, pos, size, offset) {
  const world = pos.clone().add(offset), f = ctx.sys && ctx.sys.fx; let fl = null;
  if (f && f.flame) try { fl = f.flame({ size }); if (fl && fl.pos) { fl.pos.copy(world); if (fl.dir) fl.dir.set(0, 1, 0); fl.on = true; fl.power = 1; } else fl = null; } catch (e) { fl = null; }
  let mesh = null; const U = { uT: { value: 0 }, uP: { value: 1 } };
  if (!fl) {
    const g = mergeGeometries([0, 1, 2].map(i => { const q = new THREE.PlaneGeometry(1.4, 2.4); q.translate(0, 1.1, 0); q.rotateY(i * 1.05); return q; }));
    mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uT, uP; varying vec2 vU; float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main(){ vec2 p = vU; float w = n(vec2(p.x*3., p.y*3. - uT*2.2)) - .5; p.x += w * .28 * p.y; float f = n(vec2(p.x*5., p.y*4. - uT*3.1))*.6 + n(vec2(p.x*11., p.y*9. - uT*4.6))*.4;
  float sh = 1. - smoothstep(.12, .48, abs(p.x - .5) * (1. + p.y * 1.3)); float d = sh * smoothstep(0., .1, p.y) * (f * 1.6 - p.y * 1.25 + .15) * uP; d = clamp(d, 0., 1.);
  vec3 c = mix(vec3(.7, .05, .0), vec3(.95, .26, .02), smoothstep(.1, .55, d)); c = mix(c, vec3(1., .62, .16), smoothstep(.55, 1., d)); gl_FragColor = vec4(c * d * 1.5, d * .8);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); mesh.position.copy(pos); mesh.scale.setScalar(size); mesh.renderOrder = 5; parent.add(mesh);
  }
  let p = 1; return { pos: world, set power(v) { p = v; const on = v > 0.02; if (fl) { fl.power = v; fl.on = on; } if (mesh) { U.uP.value = v; mesh.visible = on; mesh.scale.setScalar(size * (0.4 + 0.6 * v)); } }, get power() { return p; },
    show(on) { if (fl) fl.on = on && p > 0.02; }, update(t) { U.uT.value = t; }, dispose() { if (fl && fl.dispose) fl.dispose(); if (mesh) { mesh.geometry.dispose(); mesh.material.dispose(); } } };
}
export function disposeTree(root) { const seen = new Set(); root.traverse(o => { if (o.geometry) o.geometry.dispose(); const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) if (!seen.has(m)) { seen.add(m); if (m.map && m.map.isCanvasTexture) m.map.dispose(); m.dispose(); } }); root.removeFromParent(); }
