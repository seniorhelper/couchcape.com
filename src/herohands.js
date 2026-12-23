// Hero gauntlets: the armored superhero hands you see when you look down at your own hands.
// Each hand is ONE skinned mesh driven straight by the 25 WebXR hand joints (position + orientation),
// with three material groups (under-glove, armor, glow). Every power effect (palm charge, cast burst,
// pinch spark, flight wake) shares one instanced billboard batch. Both hands + effects = 7 draw calls.
// The same meshes become first-person arms when playing on a screen. Zero allocations per frame.
// Bone 25 is the FOREARM: the bracer follows the elbow-to-wrist line (written by views/body.js) while the glove follows the wrist.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { settings } from './core.js';
import { patchSuit, SKIN_FX, SUIT_TIME } from './views/suitmat.js';

export const JOINT_NAMES = ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip',
  'index-finger-metacarpal', 'index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip',
  'middle-finger-metacarpal', 'middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal', 'middle-finger-tip',
  'ring-finger-metacarpal', 'ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal', 'ring-finger-tip',
  'pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal', 'pinky-finger-tip'];

const TAU = Math.PI * 2, PI = Math.PI;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
function mixHex(a, b, t) {
  t = clamp01(t);
  const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, t)), g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, t)), bl = Math.round(lerp(a & 255, b & 255, t));
  return (r << 16) | (g << 8) | bl;
}
let _seed = 1;
const rnd = () => { _seed = (_seed * 16807) % 2147483647; return (_seed - 1) / 2147483646; };

// ------------------------------------------------------------------------------------------------
// Canonical RIGHT hand in WebXR joint convention: +Y = back of the hand, -Z = along the bone toward
// the fingertip, right-handed axes (so the right thumb sits on -X). Meters.
const RP = [
  [0, 0, 0],
  [-0.020, -0.012, -0.022], [-0.045, -0.018, -0.048], [-0.064, -0.018, -0.072], [-0.079, -0.016, -0.091],
  [-0.017, 0.002, -0.024], [-0.027, 0.004, -0.091], [-0.031, 0.000, -0.131], [-0.033, -0.004, -0.155], [-0.034, -0.008, -0.177],
  [-0.003, 0.003, -0.025], [-0.005, 0.005, -0.095], [-0.006, 0.001, -0.140], [-0.007, -0.004, -0.167], [-0.008, -0.008, -0.191],
  [0.010, 0.002, -0.024], [0.016, 0.003, -0.089], [0.019, -0.001, -0.130], [0.021, -0.005, -0.155], [0.022, -0.009, -0.177],
  [0.020, 0.000, -0.022], [0.034, -0.002, -0.081], [0.039, -0.005, -0.113], [0.042, -0.009, -0.132], [0.044, -0.012, -0.151]];
const RAD = [0.026, 0.0125, 0.0112, 0.0101, 0.0088, 0.0105, 0.0098, 0.0088, 0.0079, 0.0072, 0.0105, 0.0101, 0.0091, 0.0081, 0.0074,
  0.0102, 0.0095, 0.0086, 0.0077, 0.0070, 0.0095, 0.0085, 0.0077, 0.0070, 0.0064];
const PARENT = [-1, 0, 1, 2, 3, 0, 5, 6, 7, 8, 0, 10, 11, 12, 13, 0, 15, 16, 17, 18, 0, 20, 21, 22, 23];
const FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8, 9], [10, 11, 12, 13, 14], [15, 16, 17, 18, 19], [20, 21, 22, 23, 24]];
const TIPS = [4, 9, 14, 19, 24];
const P = RP.map((a) => v3(a[0], a[1], a[2]));

function buildCanonRight() {
  const C = [];
  for (let k = 0; k < 25; k++) {
    let dir;
    if (k === 0) dir = P[11].clone().sub(P[0]);
    else if (TIPS.includes(k)) dir = P[k].clone().sub(P[k - 1]);
    else dir = P[k + 1].clone().sub(P[k]);
    const up = k >= 1 && k <= 4 ? v3(-0.55, 0.83, 0) : v3(0, 1, 0);
    const z = dir.normalize().negate(), x = up.clone().cross(z).normalize(), y = z.clone().cross(x);
    C.push(new THREE.Matrix4().makeBasis(x, y, z).setPosition(P[k]));
  }
  return C;
}
const MIRROR = new THREE.Matrix4().makeScale(-1, 1, 1);
const CANON_R = buildCanonRight();
const CANON_L = CANON_R.map((m) => MIRROR.clone().multiply(m).multiply(MIRROR));
/** [left, right] canonical (bind) joint matrices */
export const CANON = [CANON_L, CANON_R];
const INV = CANON.map((C) => C.map((m) => m.clone().invert()));
const LOC = CANON.map((C, s) => C.map((m, k) => (k === 0 ? new THREE.Matrix4() : INV[s][PARENT[k]].clone().multiply(m))));

// ------------------------------------------------------------------------------------------------
// Pose a hand procedurally (first-person arms on a screen, and the QA harness).
// curls: [thumb, index, middle, ring, pinky] 0 = straight, 1 = fist. spread: finger fan (radians-ish).
const _r = new THREE.Matrix4();
const CUP = [0, 0, 0.03, 0.08, 0.14], SPR = [0, 1, 0, -0.6, -1.2];
export function poseHand(out, place, curls, spread, s) {
  const L = LOC[s], sp = s === 1 ? 1 : -1;
  out[0].copy(place);
  for (let f = 0; f < 5; f++) {
    const ch = FINGERS[f], c = curls[f];
    for (let j = 0; j < ch.length; j++) {
      const k = ch[j];
      out[k].multiplyMatrices(out[PARENT[k]], L[k]);
      let a = 0;
      if (f === 0) a = j === 0 ? c * 0.35 : j === 1 ? c * 0.6 : j === 2 ? c * 0.85 : 0;
      else a = j === 0 ? c * CUP[f] : j === 1 ? c * 1.45 : j === 2 ? c * 1.65 : j === 3 ? c * 1.1 : 0;
      if (a) { _r.makeRotationX(-a); out[k].multiply(_r); }
      if (f > 0 && j === 1 && spread) { _r.makeRotationY(spread * SPR[f] * sp); out[k].multiply(_r); }
    }
  }
}

// ------------------------------------------------------------------------------------------------
// Hand-space shape tables (canonical right hand)
const PALM = [ // z, cx, cy, w, h
  [0.012, 0.002, -0.003, 0.029, 0.0195], [-0.004, 0.002, -0.003, 0.032, 0.0185], [-0.028, 0.003, -0.004, 0.038, 0.017],
  [-0.052, 0.004, -0.004, 0.0425, 0.016], [-0.074, 0.004, -0.003, 0.0445, 0.0145], [-0.090, 0.004, -0.0015, 0.043, 0.0125]];
function palmSec(z) {
  if (z >= PALM[0][0]) return { cx: PALM[0][1], cy: PALM[0][2], w: PALM[0][3], h: PALM[0][4] };
  for (let i = 0; i < PALM.length - 1; i++) {
    const a = PALM[i], b = PALM[i + 1];
    if (z <= a[0] && z >= b[0]) { const t = (a[0] - z) / (a[0] - b[0]); return { cx: lerp(a[1], b[1], t), cy: lerp(a[2], b[2], t), w: lerp(a[3], b[3], t), h: lerp(a[4], b[4], t) }; }
  }
  const e = PALM[PALM.length - 1]; return { cx: e[1], cy: e[2], w: e[3], h: e[4] };
}
function foreSec(z) { const u = clamp01((z - 0.004) / 0.24); return { cx: 0.002, cy: -0.003, w: lerp(0.0305, 0.040, u), h: lerp(0.0215, 0.029, u) }; }
function bracerSec(z) { const f = foreSec(z), fl = 0.0032 * sstep(0.15, 0.205, z) - 0.0012 * Math.sin(clamp01((z - 0.03) / 0.17) * PI); return { cx: f.cx, cy: f.cy, w: f.w + 0.0046 + fl, h: f.h + 0.0046 + fl }; }
const X = v3(1, 0, 0), Y = v3(0, 1, 0), Z = v3(0, 0, 1);
const sec = (s, z) => ({ c: v3(s.cx, s.cy, z), x: X, y: Y, w: s.w, h: s.h });
const spow = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
function prof(s, ang, dw, n, bot) {
  const c = Math.cos(ang), si = Math.sin(ang), e = 2 / n;
  return s.c.clone().addScaledVector(s.x, spow(c, e) * (s.w + dw)).addScaledVector(s.y, spow(si, e) * (s.h + dw) * (si < 0 ? bot : 1));
}
/** point on a forearm/palm section at angle ang (0 = +X, PI/2 = back of hand), lifted off the surface */
function secPt(sc, z, ang, lift, n = 2.4) { return prof(sec(sc, z), ang, lift, n, 1); }

// palm/back-of-hand skin: wrist near the cuff, blended across the four metacarpals by x
const MXS = [-0.0235, -0.0045, 0.0135, 0.028], MB = [5, 10, 15, 20];
function palmSkin(x, y, z, i, iw, ww) {
  const wW = clamp01((z + 0.026) / 0.03);
  let b0 = 5, b1 = 5, f = 0;
  if (x >= MXS[3]) { b0 = b1 = 20; } else if (x > MXS[0]) { for (let k = 0; k < 3; k++) if (x <= MXS[k + 1]) { b0 = MB[k]; b1 = MB[k + 1]; f = (x - MXS[k]) / (MXS[k + 1] - MXS[k]); break; } }
  iw[0] = 0; ww[0] = wW; iw[1] = b0; ww[1] = (1 - wW) * (1 - f); iw[2] = b1; ww[2] = (1 - wW) * f;
}

// ------------------------------------------------------------------------------------------------
// Geometry helpers (build time only)
function grid(rows, wrap, outFn) {
  const R = rows.length, C = rows[0].length, pos = new Float32Array(R * C * 3);
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) rows[r][c].toArray(pos, (r * C + c) * 3);
  const idx = [], cm = wrap ? C : C - 1;
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < cm; c++) {
    const a = r * C + c, b = (r + 1) * C + c, c1 = (r + 1) * C + ((c + 1) % C), d = r * C + ((c + 1) % C);
    idx.push(a, b, c1, a, c1, d);
  }
  if (outFn) {
    const A = new THREE.Vector3(), B = new THREE.Vector3(), Cc = new THREE.Vector3();
    for (let t = 0; t < idx.length; t += 3) {
      A.fromArray(pos, idx[t] * 3); B.fromArray(pos, idx[t + 1] * 3); Cc.fromArray(pos, idx[t + 2] * 3);
      const n = B.sub(A).cross(Cc.sub(A));
      if (n.lengthSq() > 1e-16) { if (n.dot(outFn(A.fromArray(pos, idx[t] * 3), idx[t])) < 0) for (let q = 0; q < idx.length; q += 3) { const s = idx[q + 1]; idx[q + 1] = idx[q + 2]; idx[q + 2] = s; } break; }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function nearestC(secs, p) { let best = secs[0].c, bd = 1e9; for (const s of secs) { const d = s.c.distanceToSquared(p); if (d < bd) { bd = d; best = s.c; } } return best; }
/** loft a superellipse cross-section through sections. Full ring = closed tube; partial arc + thick = armor shell. */
function loft(secs, o = {}) {
  const sides = o.sides || 12, a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU, n = o.n || 2, bot = o.bot ?? 1, thick = o.thick || 0;
  const full = a1 - a0 >= TAU - 1e-6, cols = full ? sides : sides + 1;
  const ang = (j) => a0 + (a1 - a0) * j / sides;
  const row = (s, dw) => { const r = []; for (let j = 0; j < cols; j++) r.push(prof(s, ang(j), dw, n, bot)); return r; };
  const outer = secs.map((s) => row(s, 0));
  const rowsO = outer.slice();
  if (o.pole) rowsO.push(new Array(cols).fill(0).map(() => o.pole.clone()));
  if (o.poleStart) rowsO.unshift(new Array(cols).fill(0).map(() => o.poleStart.clone()));
  const parts = [grid(rowsO, full, (p) => p.clone().sub(nearestC(secs, p)))];
  if (!full && thick > 0) {
    const inner = secs.map((s) => row(s, -thick)), L = secs.length - 1;
    if (!o.noInner) parts.push(grid(inner, false, (p) => nearestC(secs, p).clone().sub(p)));
    const t0 = prof(secs[0], a0 + 0.02, 0, n, bot).sub(outer[0][0]).negate();
    const t1 = prof(secs[0], a1 - 0.02, 0, n, bot).sub(outer[0][cols - 1]).negate();
    parts.push(grid(secs.map((s, i) => [outer[i][0], inner[i][0]]), false, () => t0));
    parts.push(grid(secs.map((s, i) => [outer[i][cols - 1], inner[i][cols - 1]]), false, () => t1));
    const d0 = secs[0].c.clone().sub(secs[1].c), d1 = secs[L].c.clone().sub(secs[L - 1].c);
    parts.push(grid([outer[0], inner[0]], false, () => d0));
    parts.push(grid([outer[L], inner[L]], false, () => d1));
  }
  return parts.length > 1 ? mergeGeometries(parts) : parts[0];
}
/** ring (torus-like) hugging a forearm/palm section at z */
function ringAround(sc, z, lift, tube, segs = 18, tsegs = 5, n = 2.4) {
  const rows = [], path = [];
  for (let i = 0; i <= segs; i++) {
    const p = secPt(sc, z, i / segs * TAU, lift, n), N = p.clone().sub(v3(sc.cx, sc.cy, z)).setZ(0).normalize();
    path.push(p); const r = [];
    for (let j = 0; j < tsegs; j++) { const v = j / tsegs * TAU; r.push(p.clone().addScaledVector(N, Math.cos(v) * tube).addScaledVector(Z, Math.sin(v) * tube)); }
    rows.push(r);
  }
  return grid(rows, true, (p, vi) => p.clone().sub(path[Math.floor(vi / tsegs)]));
}
/** tube swept along a path; refFn(p) gives the 'up' used to orient the cross-section */
function sweepTube(path, rFn, sides, refFn) {
  const rows = [];
  for (let i = 0; i < path.length; i++) {
    const T = path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]).normalize();
    const ref = refFn(path[i]), N = ref.clone().addScaledVector(T, -ref.dot(T)).normalize(), B = T.clone().cross(N), r = rFn(i / (path.length - 1)), row = [];
    for (let j = 0; j < sides; j++) { const a = j / sides * TAU; row.push(path[i].clone().addScaledVector(N, Math.cos(a) * r).addScaledVector(B, Math.sin(a) * r)); }
    rows.push(row);
  }
  return grid(rows, true, (p, vi) => p.clone().sub(path[Math.floor(vi / sides)]));
}
/** flat band (ribbon) along a path, lying on the surface whose outward normal refFn gives */
function band(path, width, thick, refFn) {
  const rows = [];
  for (let i = 0; i < path.length; i++) {
    const T = path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]).normalize();
    const ref = refFn(path[i]), N = ref.clone().addScaledVector(T, -ref.dot(T)).normalize(), W = T.clone().cross(N), p = path[i];
    rows.push([p.clone().addScaledVector(N, thick / 2).addScaledVector(W, width / 2), p.clone().addScaledVector(N, thick / 2).addScaledVector(W, -width / 2),
      p.clone().addScaledVector(N, -thick / 2).addScaledVector(W, -width / 2), p.clone().addScaledVector(N, -thick / 2).addScaledVector(W, width / 2)]);
  }
  return grid(rows, true, (p, vi) => p.clone().sub(path[Math.floor(vi / 4)]));
}
const radialOut = (p) => v3(p.x - 0.002, p.y + 0.003, 0);
const basisAt = (pos, x, y, z) => new THREE.Matrix4().makeBasis(x, y, z).setPosition(pos);
/** matrix that sits a piece on a forearm section: local +Y = surface normal, local -Z = toward the fingers */
function onSurface(sc, z, ang, lift, n = 2.4) {
  const p = secPt(sc, z, ang, lift, n), N = p.clone().sub(v3(sc.cx, sc.cy, z)).setZ(0).normalize(), T = Z.clone(), Xa = N.clone().cross(T).normalize();
  return basisAt(p, Xa, N, Xa.clone().cross(N));
}

// ------------------------------------------------------------------------------------------------
// Accumulator: collects pieces into three skinned buckets (0 under-glove, 1 armor, 2 glow)
class Acc {
  constructor() { this.parts = [[], [], []]; }
  add(bucket, geo, color, skin) {
    if (geo.index === null) { const n = geo.attributes.position.count, a = new Uint32Array(n); for (let i = 0; i < n; i++) a[i] = i; geo.setIndex(new THREE.BufferAttribute(a, 1)); }
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count;
    const p = new Float32Array(n * 3), nr = new Float32Array(n * 3), col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    const c = new THREE.Color(), iw = [0, 0, 0, 0], ww = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; nr[i * 3] = nor.getX(i); nr[i * 3 + 1] = nor.getY(i); nr[i * 3 + 2] = nor.getZ(i);
      if (typeof color === 'number') c.setHex(color); else if (typeof color === 'function') c.setHex(color(x, y, z, i)); else c.setRGB(color[i * 3], color[i * 3 + 1], color[i * 3 + 2]);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      if (typeof skin === 'number') { iw.fill(0); ww.fill(0); iw[0] = skin; ww[0] = 1; } else { iw.fill(0); ww.fill(0); skin(x, y, z, i, iw, ww); }
      if (iw[0] === 0 && ww[0] > 0 && z > -0.006) { const k = sstep(-0.006, 0.024, z); iw[3] = FORE; ww[3] = ww[0] * k; ww[0] *= 1 - k; } // the wrist flexes, the bracer stays on the forearm
      for (let j = 0; j < 4; j++) { si[i * 4 + j] = iw[j]; sw[i * 4 + j] = ww[j]; }
    }
    this.parts[bucket].push({ p, nr, col, si, sw, idx: Array.from(geo.index.array) });
    geo.dispose();
  }
  /** piece built in a bone's local frame (x right, +y back of hand, -z toward the tip) */
  local(bucket, geo, bone, m, color) {
    if (m) geo.applyMatrix4(m);
    let col = color;
    if (typeof color === 'function') { const pos = geo.attributes.position, c = new THREE.Color(); col = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i++) { c.setHex(color(pos.getX(i), pos.getY(i), pos.getZ(i), i)); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; } }
    geo.applyMatrix4(CANON_R[bone]);
    this.add(bucket, geo, col, bone);
  }
  build() {
    let V = 0, I = 0; for (const b of this.parts) for (const q of b) { V += q.p.length / 3; I += q.idx.length; }
    const pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), col = new Float32Array(V * 3), si = new Uint16Array(V * 4), sw = new Float32Array(V * 4), idx = new Uint32Array(I);
    const g = new THREE.BufferGeometry(); let v = 0, ii = 0;
    this.parts.forEach((b, m) => {
      const start = ii;
      for (const q of b) {
        const n = q.p.length / 3;
        pos.set(q.p, v * 3); nor.set(q.nr, v * 3); col.set(q.col, v * 3); si.set(q.si, v * 4); sw.set(q.sw, v * 4);
        for (let k = 0; k < q.idx.length; k++) idx[ii++] = q.idx[k] + v;
        v += n;
      }
      g.addGroup(start, ii - start, m);
    });
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
  }
}
function mirrorGeo(g) {
  const m = g.clone(); m.scale(-1, 1, 1);
  const a = m.index.array; for (let i = 0; i < a.length; i += 3) { const s = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = s; }
  return m;
}

// ------------------------------------------------------------------------------------------------
// Original gauntlet designs, one per hero. suit = darker under-glove, armor = plates, trim = cuffs/rims, glow = power inlays.
export const STYLES = {
  ribbon:   { suit: 0x22308a, suit2: 0x3a54c4, armor: 0x2f5cf0, armor2: 0x9cc0ff, trim: 0xf2f7ff, glow: 0x8fdcff, glow2: 0xffffff, metal: 0.55, rough: 0.26, suitRough: 0.6, knuckle: 'dome', bracer: 'smooth', plateSides: 8, capSides: 8 },
  chrona:   { suit: 0x6a3c1e, suit2: 0x9a6030, armor: 0xf6a030, armor2: 0xffe0a0, trim: 0xf4ecd8, glow: 0xffc85a, glow2: 0xfff4d0, metal: 0.5, rough: 0.32, suitRough: 0.5, knuckle: 'gear', bracer: 'ivory', plateSides: 8, capSides: 8 },
  prism:    { suit: 0x2c2078, suit2: 0x4a3ab0, armor: 0xa87aff, armor2: 0xeadcff, trim: 0xf5c04a, glow: 0xd890ff, glow2: 0x9ff4ff, metal: 0.4, rough: 0.12, suitRough: 0.45, flat: true, knuckle: 'gem', bracer: 'facet', plateSides: 4, capSides: 6 },
  verdant:  { suit: 0x2a5234, suit2: 0x4a8450, armor: 0x3e4a44, armor2: 0x6c7a70, trim: 0x8fe03c, glow: 0xb9ff3c, glow2: 0xeaffb8, metal: 0.3, rough: 0.5, suitRough: 0.7, knuckle: 'leaf', bracer: 'smooth', plateSides: 8, capSides: 8 },
  fold:     { suit: 0x5a4844, suit2: 0x806660, armor: 0xf7f1e6, armor2: 0xffd9c6, trim: 0xff8a6b, glow: 0xff7a55, glow2: 0xffd2b8, metal: 0.0, rough: 0.8, suitRough: 0.75, flat: true, knuckle: 'fold', bracer: 'shingle', plateSides: 3, capSides: 5 },
  tinker:   { suit: 0x5b3320, suit2: 0x80502e, armor: 0xd99a3c, armor2: 0xf6cc6a, trim: 0x7e1526, glow: 0x7ff3ff, glow2: 0xeaffff, metal: 0.5, rough: 0.36, suitRough: 0.55, knuckle: 'rivet', bracer: 'smooth', plateSides: 8, capSides: 8 },
  starling: { suit: 0x1c1850, suit2: 0x342c86, armor: 0x24306e, armor2: 0x5a6cc8, trim: 0xffc83d, glow: 0xffd56a, glow2: 0xfff8e0, metal: 0.62, rough: 0.28, suitRough: 0.55, knuckle: 'dome', bracer: 'smooth', plateSides: 8, capSides: 8 },
  zman:      { suit: 0x0f2f9c, suit2: 0x2a5fe0, armor: 0xe0a21c, armor2: 0xffdf7a, trim: 0xf4c33a, glow: 0x6fd0ff, glow2: 0xf2fbff, metal: 0.78, rough: 0.27, suitRough: 0.6, knuckle: 'block', bracer: 'smooth', plateSides: 8, capSides: 8 },
  gloop:     { suit: 0x3fc41a, suit2: 0x8cff3c, armor: 0x5ce022, armor2: 0xc8ff7a, trim: 0x2fa616, glow: 0xd8ff8a, glow2: 0xf8ffe0, metal: 0.0, rough: 0.08, suitRough: 0.08, knuckle: 'drop', bracer: 'slime', plateSides: 8, capSides: 8 },
  kindle:    { suit: 0x2a1210, suit2: 0x5a2014, armor: 0x7c1c10, armor2: 0xe2521c, trim: 0xf08a24, glow: 0xff8a24, glow2: 0xffe2a0, metal: 0.35, rough: 0.42, suitRough: 0.75, knuckle: 'dome', bracer: 'smooth', plateSides: 8, capSides: 8 },
  frostbyte: { suit: 0x16406e, suit2: 0x3f86bd, armor: 0x7fc4ea, armor2: 0xeefaff, trim: 0xcfe6f4, glow: 0x9ff0ff, glow2: 0xffffff, metal: 0.25, rough: 0.2, suitRough: 0.6, flat: true, knuckle: 'gem', bracer: 'facet', plateSides: 5, capSides: 6 },
  boing:     { suit: 0x8c1a5c, suit2: 0xd83a92, armor: 0xff5fa8, armor2: 0xffb0d6, trim: 0x25d0c8, glow: 0xfff06a, glow2: 0xffffff, metal: 0.0, rough: 0.34, suitRough: 0.42, knuckle: 'dome', bracer: 'coil', plateSides: 8, capSides: 8 },
  zipp:      { suit: 0x17181f, suit2: 0x3a3d4c, armor: 0xf5c814, armor2: 0xfff08a, trim: 0xe8ecf4, glow: 0x7fe9ff, glow2: 0xffffff, metal: 0.45, rough: 0.24, suitRough: 0.5, knuckle: 'fin', bracer: 'smooth', plateSides: 6, capSides: 6 }
};
const FORE = 25; // extra bone: forearm

const PALM_CORE = v3(0.003, -0.0212, -0.052);   // center of the palm (under side)
const EMB_Z = -0.047;
function backTop(z) { const s = palmSec(z); return s.cy + s.h + 0.0045; }

function buildGauntlet(id) {
  const S = STYLES[id] || STYLES.ribbon, A = new Acc();
  _seed = 7 + id.length * 31;
  const armorShade = (x, y, z) => mixHex(S.armor, S.armor2, 0.12 + 0.25 * sstep(-0.01, 0.025, y));
  const suitShade = (x, y) => mixHex(S.suit, S.suit2, 0.65 * sstep(-0.004, 0.012, y));
  const palmShade = (x, y, z) => mixHex(suitShade(x, y), S.glow, 0.22 * (1 - sstep(0.008, 0.03, Math.hypot(x - PALM_CORE.x, z - PALM_CORE.z))) * (y < -0.01 ? 1 : 0));

  // ---------------- under-glove ----------------
  const palmSecs = PALM.map((r) => sec({ cx: r[1], cy: r[2], w: r[3], h: r[4] }, r[0]));
  A.add(0, loft(palmSecs, { sides: 14, n: 3, pole: v3(0.004, -0.001, -0.094) }), palmShade, palmSkin);
  for (let f = 0; f < 5; f++) fingerTube(A, S, f);
  for (const [z0, z1, a0, a1] of [[0.002, -0.03, 1.12, 1.88], [-0.07, -0.088, 1.1, 1.9]]) {
    const secsP = [z0, (z0 + z1) / 2, z1].map((z) => { const s = palmSec(z); return sec({ cx: s.cx, cy: s.cy, w: s.w + 0.0008, h: s.h + 0.0016 }, z); });
    A.add(1, loft(secsP, { sides: 6, a0: a0 * PI, a1: a1 * PI, thick: 0.0018, n: 3, noInner: true }), mixHex(S.suit2, S.armor, 0.45), palmSkin);
  }
  { // thenar (thumb muscle)
    const g = new THREE.SphereGeometry(1, 10, 6); g.scale(0.0128, 0.0098, 0.022);
    const d = P[2].clone().sub(P[1]).normalize(), x = Y.clone().cross(d).normalize().negate(), y = d.clone().cross(x).negate();
    g.applyMatrix4(basisAt(P[1].clone().lerp(P[2], 0.42).add(v3(0.006, -0.004, 0)), x, y.normalize(), d.clone().negate()));
    A.add(0, g, S.suit, 1);
  }
  A.add(0, loft([0.004, 0.2, 0.245].map((z) => sec(foreSec(z), z)), { sides: 10, n: 2.2 }), S.bracer === 'shingle' ? S.armor2 : suitShade, 0); // mostly hidden under cuff + bracer

  // ---------------- armor ----------------
  // back-of-hand plate (deforms with the metacarpals)
  A.add(1, loft([-0.001, -0.028, -0.056, -0.083].map((z) => { const s = palmSec(z); return sec({ cx: s.cx, cy: s.cy, w: s.w + 0.0022 - (z < -0.07 ? 0.002 : 0), h: s.h + 0.0045 }, z); }),
    { sides: S.flat ? 6 : 8, a0: 0.1 * PI, a1: 0.9 * PI, thick: 0.0028, n: 3, noInner: true }), armorShade, palmSkin);
  // finger plates + fingertip caps
  for (let f = 0; f < 5; f++) {
    const ch = FINGERS[f];
    if (f === 0) { plate(A, S, 2, 3, 0.14, 0.84); plate(A, S, 1, 2, 0.45, 0.88, 0.6); tipCap(A, S, 3, 4); }
    else { plate(A, S, ch[1], ch[2], 0.15, 0.84); plate(A, S, ch[2], ch[3], 0.17, 0.83); tipCap(A, S, ch[3], ch[4]); knuckle(A, S, ch[0], ch[1]); }
  }
  // bracer, cuff, elbow rim
  bracer(A, S);
  { const cz = [0.001, 0.014, 0.03].map((z, i) => { const f = foreSec(z), b = bracerSec(0.028), w = i === 2 ? b.w + 0.0012 : f.w + 0.0042 + (i === 0 ? 0.0012 : 0), h = i === 2 ? b.h + 0.0012 : f.h + 0.0042 + (i === 0 ? 0.0012 : 0); return sec({ cx: f.cx, cy: f.cy, w, h }, z); });
    A.add(1, loft(cz, { sides: 16, n: 2.4 }), (x, y, z) => mixHex(S.trim, S.armor, 0.25 * sstep(0.02, 0.03, z)), 0);
    A.add(1, ringAround(foreSec(0.002), 0.002, 0.0056, 0.0022, 16, 3), S.trim, 0); }
  A.add(1, ringAround(bracerSec(0.205), 0.205, 0.0012, 0.0028, 16, 3), S.trim, 0);
  // palm core socket ring + glowing core
  if (id !== 'tinker') { const g = new THREE.TorusGeometry(0.0118, 0.0019, 4, 16); g.rotateX(PI / 2); g.translate(PALM_CORE.x, PALM_CORE.y + 0.0006, PALM_CORE.z); A.add(1, g, S.trim, palmSkin); }
  { const g = new THREE.CircleGeometry(0.0102, 18); g.rotateX(PI / 2); g.translate(PALM_CORE.x, PALM_CORE.y - 0.0004, PALM_CORE.z); A.add(2, g, (x, y, z) => mixHex(S.glow2, S.glow, Math.hypot(x - PALM_CORE.x, z - PALM_CORE.z) / 0.0102), palmSkin); }
  // fingertip power lines
  for (let f = 0; f < 5; f++) { const ch = FINGERS[f]; tipLine(A, S, f === 0 ? 3 : ch[3], f === 0 ? 4 : ch[4]); }
  accents(A, S, id);

  const right = A.build();
  return [mirrorGeo(right), right];
}

function fingerTube(A, S, f) {
  const ch = FINGERS[f], rows = [], sk = [], cols = [], SIDES = 8, c = new THREE.Color();
  const ring = (center, r, bone, b0, w0, b1) => {
    const C = CANON_R[bone], x = v3(0, 0, 0).setFromMatrixColumn(C, 0), y = v3(0, 0, 0).setFromMatrixColumn(C, 1), row = [];
    for (let j = 0; j < SIDES; j++) {
      const a = j / SIDES * TAU, s = Math.sin(a);
      row.push(center.clone().addScaledVector(x, Math.cos(a) * r * 1.08).addScaledVector(y, s * r * (s < 0 ? 0.86 : 0.94)));
      c.setHex(mixHex(S.suit, S.suit2, Math.max(0, s) * 0.55)); cols.push(c.r, c.g, c.b);
    }
    rows.push(row); sk.push([b0, w0, b1]);
  };
  let segs, prev;
  if (f === 0) { segs = [[1, 2, [0, 0.35, 0.7]], [2, 3, [0, 0.35, 0.7]], [3, 4, [0, 0.42]]]; prev = 0; }
  else {
    const m = ch[0], p = ch[1], dir = P[ch[2]].clone().sub(P[p]).normalize();
    ring(P[p].clone().addScaledVector(dir, -0.013), RAD[p] * 1.06, p, m, 1, m);
    segs = [[p, ch[2], [0, 0.3, 0.7]], [ch[2], ch[3], [0, 0.3, 0.7]], [ch[3], ch[4], [0, 0.42]]]; prev = m;
  }
  for (const [a, b, ts] of segs) {
    for (const t of ts) {
      const center = P[a].clone().lerp(P[b], t), r = lerp(RAD[a], RAD[b], t) * 1.06;
      if (t < 0.01) ring(center, r, a, a, 0.5, prev); else ring(center, r, a, a, 1, a);
    }
    prev = a;
  }
  const g = grid(rows, true, (p, vi) => { const rr = rows[Math.floor(vi / SIDES)]; const cc = v3(0, 0, 0); for (const q of rr) cc.add(q); return p.clone().sub(cc.multiplyScalar(1 / SIDES)); });
  A.add(0, g, new Float32Array(cols), (x, y, z, i, iw, ww) => { const s = sk[Math.floor(i / SIDES)]; iw[0] = s[0]; ww[0] = s[1]; iw[1] = s[2]; ww[1] = 1 - s[1]; });
}

function plate(A, S, a, b, f0, f1, arcScale = 1) {
  const len = P[a].distanceTo(P[b]), half = 0.7 * PI * arcScale;
  const secs = [f0, f1].map((f) => { const r = lerp(RAD[a], RAD[b], f) * 1.06; return { c: v3(0, 0, -f * len), x: X, y: Y, w: r * 1.08 + 0.0024, h: r * 0.94 + 0.0026 }; });
  const g = loft(secs, { sides: S.plateSides, a0: PI / 2 - half, a1: PI / 2 + half, thick: 0.0019, n: S.flat ? 2 : 2.3, bot: 0.9, noInner: true });
  A.local(1, g, a, null, (x, y, z) => mixHex(S.armor, S.armor2, 0.1 + 0.3 * sstep(0, 0.012, y) + (S.bracer === 'shingle' ? 0.35 * sstep(-f1 * len + 0.004, -f1 * len, z) : 0)));
}

function capSecs(a, b) {
  const len = P[a].distanceTo(P[b]), R0 = RAD[a] * 1.06 * 1.06 + 0.0016, R1 = RAD[b] * 1.06 * 1.06 + 0.0018, s1 = Math.max(len * 0.5, len + 0.0012 - R1);
  const mk = (s, R) => ({ c: v3(0, 0, -s), x: X, y: Y, w: R, h: R * 0.95 });
  const secs = [mk(len * 0.05, R0 * 0.96), mk(len * 0.3, R0), mk(s1, R1)];
  for (const ph of [0.75, 1.3]) secs.push(mk(s1 + R1 * Math.sin(ph), R1 * Math.cos(ph)));
  return { secs, pole: v3(0, 0, -(s1 + R1)), len };
}
function tipCap(A, S, a, b) {
  const { secs, pole } = capSecs(a, b);
  A.local(1, loft(secs, { sides: S.capSides, n: S.flat ? 2 : 2.2, bot: 0.86, pole, poleStart: secs[0].c.clone().setZ(secs[0].c.z + 0.0015) }), a, null, (x, y, z) => mixHex(S.armor, S.armor2, 0.15 + 0.3 * sstep(0, 0.01, y)));
}
function tipLine(A, S, a, b) {
  const { secs, len } = capSecs(a, b);
  const s = [secs[1], secs[2]].map((q) => ({ c: q.c, x: X, y: Y, w: q.w + 0.0006, h: q.h + 0.0006 }));
  s[0] = { ...s[0], c: v3(0, 0, -len * 0.24) };
  A.local(2, loft(s, { sides: 2, a0: 0.44 * PI, a1: 0.56 * PI, thick: 0.0007, n: 2 }), a, null, S.glow);
}

function knuckle(A, S, m, p) {
  const len = P[m].distanceTo(P[p]), r = RAD[p], at = new THREE.Matrix4().makeTranslation(0, r * 0.78, -len + 0.001);
  let g;
  switch (S.knuckle) {
    case 'gem': g = new THREE.OctahedronGeometry(1, 0); g.scale(r * 1.25, r * 0.85, r * 1.45); break;
    case 'fold': g = new THREE.OctahedronGeometry(1, 0); g.scale(r * 1.35, r * 0.62, r * 1.6); break;
    case 'leaf': g = new THREE.SphereGeometry(1, 7, 4); g.scale(r * 0.95, r * 0.55, r * 1.9); g.translate(0, 0, -r * 0.3); break;
    case 'block': g = new THREE.CylinderGeometry(r * 0.92, r * 1.5, r * 1.0, 4, 1); g.rotateY(PI / 4); g.scale(1.05, 1, 1.25); break;
    case 'drop': g = new THREE.SphereGeometry(1, 10, 7); g.scale(r * 1.25, r * 0.95, r * 1.5); break;
    case 'fin': g = new THREE.ConeGeometry(r * 0.95, r * 2.1, 4); g.rotateX(1.05); g.scale(0.8, 0.8, 1.2); break;
    case 'gear': g = new THREE.CylinderGeometry(r * 1.15, r * 1.3, r * 0.75, 8); break;
    case 'rivet': g = new THREE.CylinderGeometry(r * 1.15, r * 1.32, r * 0.7, 8); break;
    default: g = new THREE.SphereGeometry(1, 7, 3, 0, TAU, 0, PI / 2); g.scale(r * 1.3, r * 0.8, r * 1.3); g.translate(0, -r * 0.15, 0);
  }
  A.local(1, g, m, at, (x, y) => mixHex(S.armor, S.armor2, 0.2 + 0.35 * sstep(0.008, 0.018, y)));
  if (S.knuckle === 'rivet' || S.knuckle === 'gear') { const k = new THREE.SphereGeometry(r * 0.38, 5, 3); A.local(S.knuckle === 'gear' ? 2 : 1, k, m, new THREE.Matrix4().makeTranslation(0, r * 1.12, -len + 0.001), S.knuckle === 'gear' ? S.glow : S.trim); }
}

function bracer(A, S) {
  const zs = [0.028, 0.09, 0.16, 0.205];
  if (S.bracer === 'shingle') { // overlapping folded-paper shingles
    for (let k = 0; k < 4; k++) {
      const z0 = 0.026 + k * 0.045, z1 = z0 + 0.052, s0 = bracerSec(z0), s1 = bracerSec(z1);
      const secsK = [sec({ ...s0, w: s0.w - 0.0015, h: s0.h - 0.0015 }, z0), sec({ ...s1, w: s1.w + 0.0028, h: s1.h + 0.0028 }, z1)];
      A.add(1, loft(secsK, { sides: 6, n: 2, a0: 0.5 * PI, a1: 2.5 * PI }), (x, y, z) => mixHex(S.armor, S.trim, sstep(z1 - 0.008, z1, z) * 0.9), 0);
    }
    return;
  }
  if (S.bracer === 'slime') { // a thick wet sleeve of goo with a drippy rim
    const zz = [0.022, 0.04, 0.07, 0.11, 0.15, 0.19, 0.212];
    A.add(1, loft(zz.map((z, i) => { const b = bracerSec(z), l = 0.0035 * Math.sin(i * 2.1) + (i === 6 ? 0.004 : 0); return sec({ cx: b.cx, cy: b.cy, w: b.w + l, h: b.h + l }, z); }), { sides: 18, n: 2 }), (x, y, z) => mixHex(S.armor, S.armor2, 0.25 + 0.35 * Math.sin(z * 60 + x * 40)), 0);
    for (let i = 0; i < 9; i++) { const g = new THREE.SphereGeometry(1, 9, 7), q = 0.004 + rnd() * 0.0065; g.scale(q, q * 0.8, q * (1.1 + rnd())); g.applyMatrix4(onSurface(bracerSec(0.1), 0.02 + rnd() * 0.18, rnd() * TAU, 0.001)); A.add(1, g, S.armor2, 0); }
    return;
  }
  if (S.bracer === 'coil') { // stacked rubber rings, like a spring sleeve
    for (let k = 0; k < 9; k++) { const z = 0.034 + k * 0.0206; A.add(1, ringAround(bracerSec(z), z, 0.0005, 0.0112, 20, 8, 2.2), k % 3 === 1 ? S.trim : mixHex(S.armor, S.armor2, k % 2 * 0.45), 0); }
    return;
  }
  const col = S.bracer === 'ivory' ? (x, y) => mixHex(S.trim, 0xd8c8a6, 0.4 - 0.4 * sstep(-0.01, 0.03, y)) : (x, y, z) => mixHex(S.armor, S.armor2, 0.08 + 0.3 * sstep(0.005, 0.03, y));
  A.add(1, loft(zs.map((z) => sec(bracerSec(z), z)), { sides: S.bracer === 'facet' ? 7 : 14, n: S.bracer === 'facet' ? 2 : 2.4, a0: S.bracer === 'facet' ? PI / 2 : 0, a1: S.bracer === 'facet' ? PI / 2 + TAU : TAU }), col, 0);
  if (S.bracer === 'smooth' || S.bracer === 'facet') { // two glowing power seams along the top
    for (const da of [-0.3, 0.3]) {
      const secs = [0.05, 0.18].map((z) => sec(bracerSec(z), z));
      A.add(2, loft(secs, { sides: 2, a0: PI / 2 + da - 0.045, a1: PI / 2 + da + 0.045, thick: 0.0008, n: 2.4, bot: 1 }).translate(0, 0, 0), S.glow, 0);
    }
  }
}

function emblemBase(A, S, r = 0.0128) {
  const top = backTop(EMB_Z), g = new THREE.CylinderGeometry(r, r + 0.0012, 0.0026, 22); g.translate(0.003, top + 0.0007, EMB_Z);
  A.add(1, g, S.trim, palmSkin); return top + 0.0021;
}
/** flat glowing shape on top of the hand; shape +y points toward the fingers */
function emblem(A, S, shapes, y, color, scale = 1) {
  for (const sh of shapes) {
    const g = new THREE.ShapeGeometry(sh, 6); g.scale(scale, scale, 1); g.rotateX(-PI / 2); g.translate(0.003, y, EMB_Z);
    A.add(2, g, color ?? S.glow, palmSkin);
  }
}
const poly = (pts) => { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath(); return s; };
function star(r0, r1, n, rot = 0) { const pts = []; for (let i = 0; i < n * 2; i++) { const a = rot + i / (n * 2) * TAU, r = i % 2 ? r1 : r0; pts.push([Math.sin(a) * r, Math.cos(a) * r]); } return poly(pts); }

function accents(A, S, id) {
  const top = backTop(EMB_Z);
  if (id === 'ribbon') {
    // two flowing ribbon wraps spiral up the bracer, each with a glowing core line
    for (const ph of [0, PI]) {
      const path = [], path2 = [];
      for (let i = 0; i <= 14; i++) { const u = i / 14, z = lerp(0.034, 0.198, u), a = ph + PI / 2 + u * 1.55 * PI; path.push(secPt(bracerSec(z), z, a, 0.0014)); path2.push(secPt(bracerSec(z), z, a, 0.0029)); }
      A.add(1, band(path, 0.0095, 0.0016, radialOut), S.trim, 0);
      A.add(2, band(path2, 0.0024, 0.0004, radialOut), S.glow, 0);
    }
    // swept fin on the outer edge of the forearm
    const fin = new THREE.Shape(); fin.moveTo(0, -0.004); fin.lineTo(0.11, -0.004); fin.quadraticCurveTo(0.135, 0.006, 0.152, 0.021); fin.quadraticCurveTo(0.09, 0.008, 0.0, 0.0); fin.closePath();
    const g = new THREE.ExtrudeGeometry(fin, { depth: 0.0028, bevelEnabled: true, bevelThickness: 0.0007, bevelSize: 0.0007, bevelSegments: 1, curveSegments: 6 });
    g.translate(0, 0, -0.0014); const s = bracerSec(0.05);
    g.applyMatrix4(basisAt(v3(s.cx + s.w - 0.0012, s.cy + 0.004, 0.045), Z, X, Y));
    A.add(1, g, (x, y, z) => mixHex(S.armor, S.armor2, sstep(0.05, 0.19, z)), 0);
    const y = emblemBase(A, S);
    emblem(A, S, [poly([[-0.0095, -0.007], [0, 0.002], [0.0095, -0.007], [0.0095, -0.0025], [0, 0.0065], [-0.0095, -0.0025]]),
      poly([[-0.0095, -0.0005], [0, 0.0085], [0.0095, -0.0005], [0.0095, 0.004], [0, 0.0122], [-0.0095, 0.004]])], y);
  } else if (id === 'chrona') {
    // clockwork dial on the back of the hand
    const d = new THREE.CylinderGeometry(0.0172, 0.0182, 0.003, 22); d.translate(0.003, top + 0.0012, EMB_Z); A.add(1, d, S.trim, palmSkin);
    const rim = new THREE.TorusGeometry(0.0181, 0.0017, 4, 22); rim.rotateX(PI / 2); rim.translate(0.003, top + 0.0027, EMB_Z); A.add(1, rim, S.armor, palmSkin);
    const y = top + 0.0029;
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU, big = i % 3 === 0, b = new THREE.BoxGeometry(big ? 0.0019 : 0.0011, 0.0007, big ? 0.0045 : 0.0028);
      b.translate(0, 0, -0.0135); b.rotateY(-a); b.translate(0.003, y + 0.0003, EMB_Z); A.add(big ? 2 : 1, b, big ? S.glow : 0x6a410e, palmSkin);
    }
    for (const [L, W, a] of [[0.0085, 0.0018, 0.75], [0.0125, 0.0012, -2.3]]) { const b = new THREE.BoxGeometry(W, 0.0007, L); b.translate(0, 0, -L / 2 + 0.0015); b.rotateY(a); b.translate(0.003, y + 0.0008, EMB_Z); A.add(2, b, S.glow, palmSkin); }
    const pin = new THREE.CylinderGeometry(0.0016, 0.0016, 0.0018, 10); pin.translate(0.003, y + 0.001, EMB_Z); A.add(1, pin, S.armor, palmSkin);
    // gear-toothed wrist cuff + gold bracer bands with a glowing time seam
    for (let i = 0; i < 12; i++) { const b = new THREE.BoxGeometry(0.0036, 0.0032, 0.0062); b.applyMatrix4(onSurface(foreSec(0.016), 0.016, i / 12 * TAU, 0.0072)); A.add(1, b, S.armor, 0); }
    for (const z of [0.075, 0.165]) A.add(1, ringAround(bracerSec(z), z, 0.0008, 0.0026, 16, 3), S.armor, 0);
    A.add(2, ringAround(bracerSec(0.12), 0.12, 0.0004, 0.0011, 16, 3), S.glow, 0);
  } else if (id === 'prism') {
    const pal = [0x7fe8ff, 0xe08cff, 0xffd27a, 0x9fb0ff];
    // crystal shards on the back of the hand
    [[-0.013, -0.03, 0.35], [0.019, -0.026, -0.3], [0.003, -0.068, 0]].forEach(([x, z, a], i) => {
      const g = new THREE.OctahedronGeometry(1, 0); g.scale(0.0045, 0.0042, 0.0105); g.rotateY(a); g.translate(x, backTop(z) + 0.0012, z); A.add(1, g, pal[i], palmSkin);
    });
    // crystal spikes along the outer ridge of the bracer
    for (let i = 0; i < 4; i++) {
      const z = 0.06 + i * 0.037, g = new THREE.ConeGeometry(0.0052, 0.02 - i * 0.002, 5); g.rotateX(0.95); g.translate(0, 0.006, 0);
      g.applyMatrix4(onSurface(bracerSec(z), z, 0.28 * PI, -0.001, 2)); A.add(1, g, pal[i % 4], 0);
    }
    const y = emblemBase(A, S, 0.0118);
    const dia = poly([[0, 0.0115], [0.0082, 0], [0, -0.0115], [-0.0082, 0]]); dia.holes.push(poly([[0, 0.006], [-0.0038, 0], [0, -0.006], [0.0038, 0]]));
    emblem(A, S, [dia, poly([[0, 0.0042], [0.0026, 0], [0, -0.0042], [-0.0026, 0]])], y);
  } else if (id === 'verdant') {
    // living vines wind up the forearm and creep over the back of the hand toward the knuckles
    const vines = [[0, -0.013], [2.1, 0.014], [4.2, null]];
    for (const [ph, tx] of vines) {
      const path = [];
      for (let i = 0; i <= 11; i++) { const u = i / 11, z = lerp(0.198, 0.03, u), a = ph + u * 1.4 * PI; path.push(secPt(bracerSec(z), z, a, 0.0019)); }
      if (tx !== null) {
        const a0 = path[path.length - 1];
        for (let i = 1; i <= 4; i++) { const u = i / 4, z = lerp(0.012, -0.08, u), x = lerp(a0.x, tx, sstep(0, 0.7, u)); path.push(v3(x, backTop(z) + 0.0016, z)); }
      }
      A.add(1, sweepTube(path, (u) => 0.0022 - u * 0.0009, 5, (p) => (p.z > 0.02 ? radialOut(p) : Y.clone())), (x, y, z) => mixHex(0x2f6a22, 0x6fae3a, 0.5 + 0.5 * Math.sin(z * 180)), palmSkin);
      for (let i = 2; i < path.length - 1; i += 3) { const b = new THREE.OctahedronGeometry(0.0024, 0); b.translate(path[i].x, path[i].y, path[i].z); A.add(2, b, S.glow, palmSkin); }
    }
    // leaf cuff
    for (let i = 0; i < 9; i++) {
      const g = new THREE.SphereGeometry(1, 6, 3); g.scale(0.0058, 0.0013, 0.0155); g.translate(0, 0, -0.012); g.rotateX(-0.42);
      g.applyMatrix4(onSurface(foreSec(0.014), 0.014, i / 9 * TAU + 0.2, 0.0072)); A.add(1, g, (x, y, z) => mixHex(0x8fe03c, 0x2f6a22, sstep(-0.02, 0.012, z) * 0.85), 0);
    }
    const y = emblemBase(A, S, 0.0122);
    const leaf = new THREE.Shape(); leaf.moveTo(0, -0.0105); leaf.quadraticCurveTo(0.0105, -0.002, 0, 0.0115); leaf.quadraticCurveTo(-0.0105, -0.002, 0, -0.0105);
    leaf.holes.push(poly([[-0.0005, -0.007], [0.0005, -0.007], [0.0005, 0.0075], [-0.0005, 0.0075]]));
    emblem(A, S, [leaf], y);
  } else if (id === 'fold') {
    // creased paper plates: coral crease lines on the back plate and a folded cuff
    for (const x of [-0.014, 0.02]) { const g = new THREE.BoxGeometry(0.0009, 0.0008, 0.05); g.rotateY(x < 0 ? -0.18 : 0.18); g.translate(x, backTop(-0.045) - 0.0004, -0.045); A.add(2, g, S.glow, palmSkin); }
    A.add(1, ringAround(foreSec(0.017), 0.017, 0.0068, 0.0046, 8, 3), S.trim, 0);
    for (let i = 0; i < 4; i++) { const z = 0.026 + i * 0.045 + 0.05; A.add(2, ringAround(bracerSec(z), z, 0.0033, 0.0007, 6, 3, 2), S.glow, 0); }
    const y = emblemBase(A, S, 0.0122);
    emblem(A, S, [poly([[-0.0005, 0.0115], [-0.0005, -0.0115], [-0.0095, 0.001]]), poly([[0.0005, 0.0115], [0.0095, -0.003], [0.0005, -0.0115]])], y);
  } else if (id === 'tinker') {
    // brass gauntlet: rivets, side pipes, a pressure gauge and a bigger orb socket in the palm
    for (let i = 0; i < 8; i++) { const g = new THREE.SphereGeometry(0.0017, 5, 3); g.applyMatrix4(onSurface(foreSec(0.016), 0.016, (i + 0.5) / 8 * TAU, 0.0058)); A.add(1, g, S.trim, 0); }
    for (const z of [0.07, 0.165]) A.add(1, ringAround(bracerSec(z), z, 0.0008, 0.0027, 14, 3), 0xb5652c, 0);
    for (const a of [0.16 * PI, 0.84 * PI]) {
      const path = []; for (let i = 0; i <= 3; i++) { const z = lerp(0.04, 0.19, i / 3); path.push(secPt(bracerSec(z), z, a, 0.0033)); }
      A.add(1, sweepTube(path, () => 0.0024, 6, radialOut), 0xb5652c, 0);
    }
    { const m = onSurface(bracerSec(0.118), 0.118, PI / 2, 0.0005), g = new THREE.CylinderGeometry(0.0095, 0.0105, 0.004, 14); g.translate(0, 0.002, 0); g.applyMatrix4(m); A.add(1, g, S.trim, 0);
      const r = new THREE.TorusGeometry(0.0078, 0.0009, 3, 14); r.rotateX(PI / 2); r.translate(0, 0.0042, 0); r.applyMatrix4(m); A.add(2, r, S.glow, 0);
      const n = new THREE.BoxGeometry(0.0011, 0.0006, 0.0065); n.translate(0, 0.0043, -0.0025); n.rotateY(0.6); n.applyMatrix4(m); A.add(2, n, S.glow2, 0); }
    { const g = new THREE.TorusGeometry(0.0138, 0.0026, 4, 16); g.rotateX(PI / 2); g.translate(PALM_CORE.x, PALM_CORE.y + 0.0004, PALM_CORE.z); A.add(1, g, S.armor, palmSkin);
      const o = new THREE.SphereGeometry(0.0098, 12, 4, 0, TAU, PI / 2, PI / 2); o.scale(1, 0.55, 1); o.translate(PALM_CORE.x, PALM_CORE.y + 0.001, PALM_CORE.z); A.add(2, o, (x, y) => mixHex(S.glow, S.glow2, sstep(-0.024, -0.0255, y)), palmSkin); }
    for (const [x, z] of [[-0.024, -0.012], [0.03, -0.012], [-0.028, -0.078], [0.033, -0.074]]) { const g = new THREE.SphereGeometry(0.0017, 5, 3); g.translate(x, backTop(z) - 0.0012, z); A.add(1, g, S.trim, palmSkin); }
    const y = emblemBase(A, S, 0.0125);
    const gear = star(0.0108, 0.0084, 8, PI / 8); gear.holes.push(star(0.0048, 0.0048, 12)); emblem(A, S, [gear], y);
    { const c = new THREE.CircleGeometry(0.0034, 12); c.rotateX(-PI / 2); c.translate(0.003, y, EMB_Z); A.add(2, c, S.glow2, palmSkin); }
  } else if (id === 'zman') {
    // champion gauntlet: raised Z shield on the hand, double gold rails, heavy flared cuff and rivets
    for (const da of [-0.62, 0.62]) { const path = []; for (let i = 0; i <= 5; i++) { const z = lerp(0.036, 0.2, i / 5); path.push(secPt(bracerSec(z), z, PI / 2 + da, 0.0012)); } A.add(1, band(path, 0.0085, 0.0034, radialOut), S.armor2, 0); }
    A.add(1, ringAround(bracerSec(0.19), 0.19, 0.0026, 0.0052, 22, 6), S.trim, 0); A.add(1, ringAround(bracerSec(0.034), 0.034, 0.0018, 0.0036, 22, 5), S.trim, 0);
    for (let i = 0; i < 10; i++) { const g = new THREE.SphereGeometry(0.0021, 7, 5); g.applyMatrix4(onSurface(bracerSec(0.19), 0.19, (i + 0.5) / 10 * TAU, 0.0074)); A.add(1, g, 0xfff0b8, 0); }
    const sh = poly([[-0.0165, 0.012], [0, 0.0165], [0.0165, 0.012], [0.0125, -0.007], [0, -0.0175], [-0.0125, -0.007]]);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.0022, bevelEnabled: true, bevelThickness: 0.0009, bevelSize: 0.0009, bevelSegments: 2 }); g.rotateX(-PI / 2); g.translate(0.003, top - 0.0002, EMB_Z); A.add(1, g, S.trim, palmSkin);
    const z2 = poly([[-0.0088, 0.0092], [0.0088, 0.0092], [0.0088, 0.0052], [-0.0018, -0.0052], [0.0088, -0.0052], [0.0088, -0.0092], [-0.0088, -0.0092], [-0.0088, -0.0052], [0.0018, 0.0052], [-0.0088, 0.0052]]);
    const zg = new THREE.ExtrudeGeometry(z2, { depth: 0.0012, bevelEnabled: true, bevelThickness: 0.0005, bevelSize: 0.0004, bevelSegments: 1 }); zg.rotateX(-PI / 2); zg.translate(0.003, top + 0.0026, EMB_Z); A.add(1, zg, 0x1747c8, palmSkin);
  } else if (id === 'gloop') {
    for (let i = 0; i < 7; i++) { const g = new THREE.SphereGeometry(1, 9, 7), q = 0.003 + rnd() * 0.005, z = -0.01 - rnd() * 0.075; g.scale(q, q * 0.75, q); g.translate(-0.025 + rnd() * 0.055, backTop(z) - 0.001, z); A.add(1, g, S.armor2, palmSkin); }
  } else if (id === 'kindle') {
    // flame-cut vents flare back off the bracer; molten slits glow between them
    for (const a of [0.2, 0.5, 0.8]) for (let k = 0; k < 3; k++) {
      const z = 0.052 + k * 0.05, L = a === 0.5 ? 0.05 : 0.04, f = new THREE.Shape(); f.moveTo(0, -0.003); f.quadraticCurveTo(L * 0.6, 0.0, L, 0.0145); f.quadraticCurveTo(L * 0.45, 0.012, 0, 0.003); f.closePath();
      const g = new THREE.ExtrudeGeometry(f, { depth: 0.0022, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0007, bevelSegments: 1, curveSegments: 6 }); g.translate(0, 0, -0.0011);
      const m = onSurface(bracerSec(z), z, a * PI, 0), e = m.elements; g.applyMatrix4(basisAt(v3(e[12], e[13], e[14]), Z, v3(e[4], e[5], e[6]), Z.clone().cross(v3(e[4], e[5], e[6])))); A.add(1, g, (x, y, zz) => mixHex(S.armor, S.trim, sstep(z, z + L, zz)), 0);
      const h = new THREE.OctahedronGeometry(1, 0); h.scale(0.0022, 0.0012, 0.013); h.applyMatrix4(onSurface(bracerSec(z), z + 0.012, a * PI + 0.27, 0.0004)); A.add(2, h, S.glow, 0);
    }
    const y = emblemBase(A, S), fl = new THREE.Shape(); fl.moveTo(0, 0.0125); fl.quadraticCurveTo(0.003, 0.006, 0.0068, 0.0015); fl.quadraticCurveTo(0.0098, -0.0078, 0, -0.01); fl.quadraticCurveTo(-0.0098, -0.0078, -0.0062, 0.0008); fl.quadraticCurveTo(-0.004, 0.0032, -0.0036, 0.006); fl.quadraticCurveTo(-0.0005, 0.007, 0, 0.0125); emblem(A, S, [fl], y);
  } else if (id === 'frostbyte') {
    // grown ice: crystal clusters along the ridge and a six-arm snow star
    for (let i = 0; i < 11; i++) { const z = 0.045 + rnd() * 0.15, a = (0.24 + rnd() * 0.52) * PI, L = 0.012 + rnd() * 0.018, g = new THREE.CylinderGeometry(0.0004, 0.0042, L, 6, 1); g.translate(0, L / 2 - 0.002, 0); g.rotateX(0.55 + rnd() * 0.4); g.rotateZ((rnd() - 0.5) * 0.7); g.applyMatrix4(onSurface(bracerSec(z), z, a, -0.001, 2)); A.add(1, g, i % 3 ? 0xd8f4ff : 0x9fdcf6, 0); }
    const y = emblemBase(A, S, 0.0135), arms = []; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, c = Math.cos(a), s = Math.sin(a), P2 = (u, w) => [c * u - s * w, s * u + c * w]; arms.push(poly([P2(0.0015, -0.0008), P2(0.0115, -0.0007), P2(0.0115, 0.0007), P2(0.0015, 0.0008)])); for (const q of [1, -1]) arms.push(poly([P2(0.006, 0), P2(0.0093, q * 0.0034), P2(0.0082, q * 0.004), P2(0.0048, 0)])); }
    emblem(A, S, arms, y);
  } else if (id === 'boing') {
    const y = emblemBase(A, S, 0.0135), rg = star(0.0115, 0.0115, 14); rg.holes.push(star(0.0078, 0.0078, 14)); emblem(A, S, [rg, star(0.0044, 0.0044, 12)], y);
    for (let i = 0; i < 6; i++) { const g = new THREE.SphereGeometry(0.0034, 9, 6), a = i / 6 * TAU; g.scale(1, 0.6, 1); g.translate(0.003 + Math.cos(a) * 0.021, backTop(EMB_Z) - 0.0016, EMB_Z + Math.sin(a) * 0.021); A.add(1, g, S.trim, palmSkin); }
  } else if (id === 'zipp') {
    // swept wing blades and lightning inlays
    for (const [a, L] of [[0.0, 0.085], [1.0, 0.085], [0.12, 0.06], [0.88, 0.06]]) { const f = new THREE.Shape(); f.moveTo(0, -0.004); f.lineTo(L, 0.02); f.lineTo(L * 0.72, 0.004); f.lineTo(0, 0.004); f.closePath(); const g = new THREE.ExtrudeGeometry(f, { depth: 0.002, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.0006, bevelSegments: 1 }); g.translate(0, 0, -0.001); const z = 0.09, m = onSurface(bracerSec(z), z, a * PI, 0.0005), e = m.elements, N = v3(e[4], e[5], e[6]); g.applyMatrix4(basisAt(v3(e[12], e[13], e[14]), Z, N, Z.clone().cross(N))); A.add(1, g, S.trim, 0); }
    for (const da of [-0.62, 0.62]) { const path = []; for (let i = 0; i <= 8; i++) { const z = lerp(0.045, 0.17, i / 8); path.push(secPt(bracerSec(z), z, PI / 2 + da + (i % 2 ? 0.1 : -0.1), 0.0008)); } A.add(2, band(path, 0.0026, 0.0005, radialOut), S.glow, 0); }
    const y = emblemBase(A, S); emblem(A, S, [poly([[0.003, 0.0118], [-0.0066, -0.0012], [-0.0012, -0.0012], [-0.0036, -0.0118], [0.0068, 0.0024], [0.0012, 0.0024]])], y);
  } else if (id === 'starling') {
    // star-studded night glove: tiny stars across the bracer and hand, a gold crescent and a star emblem
    for (let i = 0; i < 18; i++) {
      const z = 0.04 + rnd() * 0.15, a = 0.08 * PI + rnd() * 0.84 * PI, s = 0.0011 + rnd() * 0.0011, g = new THREE.OctahedronGeometry(s, 0);
      g.applyMatrix4(onSurface(bracerSec(z), z, a, 0.0004)); A.add(2, g, i % 4 ? S.glow2 : S.glow, 0);
    }
    for (let i = 0; i < 6; i++) {
      const z = -0.008 - rnd() * 0.07, x = -0.025 + rnd() * 0.05; if (Math.hypot(x - 0.003, z - EMB_Z) < 0.016) continue;
      const g = new THREE.OctahedronGeometry(0.0011 + rnd() * 0.0008, 0); g.translate(x, backTop(z) + 0.0003, z); A.add(2, g, S.glow2, palmSkin);
    }
    const cr = new THREE.Shape(); cr.absarc(0, 0, 0.024, -1.1, 1.1, false); cr.absarc(0.009, 0, 0.019, 1.2, -1.2, true);
    const g = new THREE.ExtrudeGeometry(cr, { depth: 0.0022, bevelEnabled: false, curveSegments: 10 }); g.translate(-0.014, 0, 0); g.scale(0.75, 0.75, 1);
    const s = bracerSec(0.12); g.applyMatrix4(basisAt(v3(s.cx + s.w + 0.0028, s.cy + 0.002, 0.12), Z, Y, X.clone().negate()));
    A.add(1, g, S.trim, 0);
    const y = emblemBase(A, S, 0.0128);
    emblem(A, S, [star(0.0108, 0.0046, 5)], y);
  }
}

// ------------------------------------------------------------------------------------------------
// One instanced billboard batch for every hand effect (palm charge halo, pinch spark, cast burst, ring, wake)
function fxTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  let gr = g.createRadialGradient(32, 32, 0, 32, 32, 31);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.22, 'rgba(255,255,255,0.8)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.2)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  gr = g.createRadialGradient(96, 32, 0, 96, 32, 31);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.05)'); gr.addColorStop(0.8, 'rgba(255,255,255,1)'); gr.addColorStop(0.9, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(64, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t;
}
const FIXED = 4, MAXP = 100;
export class FX {
  constructor() {
    const geo = new THREE.PlaneGeometry(1, 1);
    this.cellAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAXP), 1); geo.setAttribute('aCell', this.cellAttr);
    this.tex = fxTexture();
    const mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute float aCell;\n' + sh.vertexShader
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv.x = vMapUv.x * 0.5 + aCell * 0.5;\n#endif')
        .replace('#include <project_vertex>', 'vec4 mvPosition = vec4(0.0, 0.0, 0.0, 1.0);\nfloat bsz = 1.0;\n#ifdef USE_INSTANCING\n mvPosition = instanceMatrix * mvPosition; bsz = length(instanceMatrix[0].xyz);\n#endif\nmvPosition = modelViewMatrix * mvPosition;\nmvPosition.xy += position.xy * bsz;\ngl_Position = projectionMatrix * mvPosition;');
    };
    mat.customProgramCacheKey = () => 'herohands-fx-1';
    this.mesh = new THREE.InstancedMesh(geo, mat, MAXP);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 3), 3);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.count = 0; this.mesh.name = 'heroHandsFx';
    const F = (n) => new Float32Array(n);
    this.p = F(MAXP * 3); this.v = F(MAXP * 3); this.c = F(MAXP * 3); this.life = F(MAXP); this.max = F(MAXP); this.size = F(MAXP); this.grow = F(MAXP); this.drag = F(MAXP); this.cell = F(MAXP);
    this.next = FIXED;
  }
  fixed(i, x, y, z, size, r, g, b) { const k = i * 3; this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; this.size[i] = size; this.c[k] = r; this.c[k + 1] = g; this.c[k + 2] = b; this.cell[i] = 0; this.life[i] = size > 0 ? 1 : 0; this.max[i] = 1; }
  spawn(x, y, z, vx, vy, vz, life, size, grow, r, g, b, cell, drag = 0) {
    let i = this.next++; if (this.next >= MAXP) this.next = FIXED;
    const k = i * 3; this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; this.v[k] = vx; this.v[k + 1] = vy; this.v[k + 2] = vz;
    this.c[k] = r; this.c[k + 1] = g; this.c[k + 2] = b; this.life[i] = life; this.max[i] = life; this.size[i] = size; this.grow[i] = grow; this.cell[i] = cell; this.drag[i] = drag;
  }
  clear() { this.life.fill(0); this.mesh.count = 0; }
  update(dt) {
    const M = this.mesh.instanceMatrix.array, C = this.mesh.instanceColor.array, Ce = this.cellAttr.array; let n = 0;
    for (let i = 0; i < MAXP; i++) {
      if (this.life[i] <= 0) continue;
      const k = i * 3; let a = 1, s = this.size[i];
      if (i >= FIXED) {
        this.life[i] -= dt; if (this.life[i] <= 0) continue;
        const d = Math.max(0, 1 - this.drag[i] * dt);
        this.v[k] *= d; this.v[k + 1] *= d; this.v[k + 2] *= d;
        this.p[k] += this.v[k] * dt; this.p[k + 1] += this.v[k + 1] * dt; this.p[k + 2] += this.v[k + 2] * dt;
        s = this.size[i] += this.grow[i] * dt; if (s <= 0) { this.life[i] = 0; continue; }
        const u = this.life[i] / this.max[i]; a = u < 0.7 ? u / 0.7 : 1;
      }
      const o = n * 16;
      M[o] = s; M[o + 1] = 0; M[o + 2] = 0; M[o + 3] = 0; M[o + 4] = 0; M[o + 5] = s; M[o + 6] = 0; M[o + 7] = 0;
      M[o + 8] = 0; M[o + 9] = 0; M[o + 10] = s; M[o + 11] = 0; M[o + 12] = this.p[k]; M[o + 13] = this.p[k + 1]; M[o + 14] = this.p[k + 2]; M[o + 15] = 1;
      C[n * 3] = this.c[k] * a; C[n * 3 + 1] = this.c[k + 1] * a; C[n * 3 + 2] = this.c[k + 2] * a; Ce[n] = this.cell[i];
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; this.cellAttr.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.tex.dispose(); }
}

// ------------------------------------------------------------------------------------------------
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _place = new THREE.Matrix4(), _pp = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
const _curls = new Float32Array(5);
const HALO_L = [INV[0][10].clone(), INV[1][10].clone()].map((inv, s) => v3(s ? PALM_CORE.x : -PALM_CORE.x, PALM_CORE.y - 0.004, PALM_CORE.z).applyMatrix4(inv));
const at = (m, out) => out.set(m.elements[12], m.elements[13], m.elements[14]);

export class HeroHands {
  constructor(parent, renderer = null) {
    this.parent = parent; this.renderer = renderer;
    this.camera = parent.children.find((o) => o.isCamera) || null;
    this.holder = new THREE.Group(); this.holder.name = 'heroHands'; parent.add(this.holder);
    this.fx = new FX(); this.holder.add(this.fx.mesh);
    this.sides = [0, 1].map((s) => {
      const bones = []; for (let k = 0; k < 26; k++) { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; bones.push(b); }
      const skeleton = new THREE.Skeleton(bones, [...INV[s], INV[s][0]].map((m) => m.clone()));
      for (let k = 0; k < 26; k++) bones[k].matrixWorld.copy(CANON[s][k === 25 ? 0 : k]);
      return { s, bones, mw: bones.map((b) => b.matrixWorld), skeleton, mesh: null, glowMat: null, on: false, charge: 1, glow: 1, castT: 0, fly: 0, pinch: 0, tracked: false, lost: 9, hold: new THREE.Matrix4(), rest: new THREE.Matrix4() };
    });
    this.mode = 'none'; this.flatOn = false; this.time = 0; this.flyK = 0; this.lastBurst = -9; this.flip = 1; this.wakeAcc = [0, 0];
    this.gc = new THREE.Color(); this.gc2 = new THREE.Color();
    this.hidden = false;   // views: hand-hero mode hides the meshes but keeps every joint up to date
    this.keep = false;     // views: true while the full body is shown, so lost hands settle on the armrests instead of vanishing
    this.onCast = null;    // views: (i, dir) => void, called on every cast in every mode
    this.setHero('ribbon');
  }

  /** Swap to a hero's gauntlet design (rebuilds geometry + materials, disposes the old ones). */
  setHero(id) {
    if (!STYLES[id]) id = 'ribbon';
    if (this.heroId === id && this.sides[0].mesh) return;
    this.heroId = id; const S = STYLES[id], geos = buildGauntlet(id);
    const fx = SKIN_FX[id] || 'none', slime = fx === 'slime';
    const suit = patchSuit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: S.suitRough, metalness: 0.05, envMapIntensity: slime ? 1.3 : 0.8 }), { kind: 'glove', fx, sel: slime ? 1 : 0.42, bump: slime ? 0 : 0.00026, rim: S.glow, rimK: 0.1, glow: S.glow });
    const armor = patchSuit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: S.rough, metalness: S.metal, flatShading: !!S.flat, envMapIntensity: 1.25 }), { kind: 'armor', fx, sel: 1, bump: slime ? 0 : 0.00012, wear: S.metal > 0.2 ? 0.75 : 0.3, panels: S.bracer === 'smooth' || S.bracer === 'ivory' || S.bracer === 'facet', trim: S.trim, rim: S.glow, rimK: 0.1, glow: S.glow });
    for (const sd of this.sides) {
      const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
      if (sd.mesh) { sd.mesh.geometry.dispose(); const m = sd.mesh.material; m[2].dispose(); if (sd.s === 1) { m[0].dispose(); m[1].dispose(); } this.holder.remove(sd.mesh); }
      const mesh = new THREE.SkinnedMesh(geos[sd.s], [suit, armor, glowMat]);
      mesh.bindMode = THREE.DetachedBindMode; mesh.bind(sd.skeleton, new THREE.Matrix4());
      mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; mesh.visible = false; mesh.renderOrder = slime ? 3 : 0; mesh.name = 'heroGauntlet' + (sd.s ? 'R' : 'L');
      this.holder.add(mesh); sd.mesh = mesh; sd.glowMat = glowMat;
    }
    this.gc.setHex(S.glow); this.gc2.setHex(S.glow2);
  }

  setMode(m) {
    this.mode = m;
    if (m === 'flat' && this.camera) this.camera.add(this.holder); else this.parent.add(this.holder);
    for (const sd of this.sides) { sd.mesh.visible = false; sd.on = false; }
    this.fx.clear();
  }

  /** Trigger the cast effect at a hand (i = XR hand index, or undefined for screen play). dir = world aim. */
  cast(i, dir, hands) {
    let sd; if (this.onCast) this.onCast(i, dir);
    if (this.mode === 'vr' && i !== undefined && hands) { const st = hands.state[i] || {}; sd = this.sides[st.handed === 'left' ? 0 : st.handed === 'right' ? 1 : i]; }
    else { this.flip = 1 - this.flip; sd = this.sides[this.mode === 'flat' ? this.flip : 1]; }
    sd.castT = 1;
    const calm = !!settings.reduceEffects;
    if (this.time - this.lastBurst < (calm ? 1.0 : 0.4) || !sd.on || this.hidden) return; // never more than 2.5 bursts a second
    this.lastBurst = this.time;
    // muzzle: pinch point in the headset, palm front on a screen
    const mw = sd.mw;
    if (this.mode === 'vr') { at(mw[4], _v); at(mw[9], _w); _v.add(_w).multiplyScalar(0.5); }
    else { _v.copy(HALO_L[sd.s]).applyMatrix4(mw[10]); _n.setFromMatrixColumn(mw[10], 1).multiplyScalar(-0.03); _v.add(_n); }
    this.holder.getWorldQuaternion(_q); _w.copy(dir || _n.set(0, 0, -1)).applyQuaternion(_q.invert()).normalize(); _v.addScaledVector(_w, 0.035);
    const g = this.gc, g2 = this.gc2, k = calm ? 0.45 : 1;
    if (!calm) this.fx.spawn(_v.x, _v.y, _v.z, _w.x * 0.4, _w.y * 0.4, _w.z * 0.4, 0.2, 0.07, 0.25, g2.r * 1.4, g2.g * 1.4, g2.b * 1.4, 0, 3);
    this.fx.spawn(_v.x, _v.y, _v.z, _w.x * 0.9, _w.y * 0.9, _w.z * 0.9, calm ? 0.6 : 0.38, 0.03, calm ? 0.25 : 0.55, g.r * 1.6 * k, g.g * 1.6 * k, g.b * 1.6 * k, 1, 2);
    for (let j = 0; j < (calm ? 3 : 8); j++) {
      const sx = (Math.random() - 0.5) * 1.4, sy = (Math.random() - 0.5) * 1.4, sz = (Math.random() - 0.5) * 1.4, sp = 1.2 + Math.random() * 1.4;
      this.fx.spawn(_v.x, _v.y, _v.z, (_w.x + sx * 0.5) * sp, (_w.y + sy * 0.5) * sp, (_w.z + sz * 0.5) * sp, 0.25 + Math.random() * 0.2, 0.012, -0.03, g.r * k, g.g * k, g.b * k, 0, 4);
    }
  }

  update(dt, hands, headFwd, powers, flight) {
    this.time += dt; SUIT_TIME.value = this.time;
    const presenting = !!(this.renderer && this.renderer.xr.isPresenting);
    const tracked = hands && hands.anyTracked();
    const mode = tracked || (presenting && this.keep) ? 'vr' : !presenting && this.flatOn ? 'flat' : 'none';
    if (mode !== this.mode) this.setMode(mode);
    if (mode === 'none') return;
    const p = powers && powers.power, ready = p ? 1 - clamp01(powers.cd / p.cooldown) : 1;
    const speedK = flight ? clamp01(flight.speed / 12) : 0;
    this.flyK += (speedK - this.flyK) * Math.min(1, dt * 3);
    if (mode === 'vr') this.fromJoints(hands, speedK, dt); else this.poseFlat(dt);
    for (const sd of this.sides) sd.mw[FORE].copy(sd.mw[0]); // straight wrist unless the body view solves a real elbow
    // effects + glow, per hand
    const calm = !!settings.reduceEffects, g = this.gc, g2 = this.gc2;
    for (let si = 0; si < 2; si++) {
      const sd = this.sides[si];
      sd.mesh.visible = sd.on && !this.hidden;
      if (!sd.on || this.hidden) { this.fx.fixed(sd.s, 0, 0, 0, 0, 0, 0, 0); this.fx.fixed(2 + sd.s, 0, 0, 0, 0, 0, 0, 0); continue; }
      sd.charge += (ready - sd.charge) * Math.min(1, dt * (calm ? 2 : 5));
      if (sd.castT > 0) sd.castT = Math.max(0, sd.castT - dt / 0.5);
      const pinchK = sd.pinch, want = 0.65 + 0.6 * sd.charge + 0.25 * pinchK + 0.2 * sd.fly;
      sd.glow += (want - sd.glow) * Math.min(1, dt * (calm ? 2 : 6));
      sd.glowMat.color.setScalar(sd.glow);
      // palm charge halo
      const mw = sd.mw; _v.copy(HALO_L[sd.s]).applyMatrix4(mw[10]);
      const hs = (0.022 + 0.035 * sd.charge) * (1 + (calm ? 0 : 0.06 * Math.sin(this.time * 5))), hi = (calm ? 0.25 : 0.35) + 0.45 * sd.charge;
      this.fx.fixed(sd.s, _v.x, _v.y, _v.z, hs, g.r * hi, g.g * hi, g.b * hi);
      // pinch spark between thumb and index
      if (pinchK > 0.02) {
        at(mw[4], _v); at(mw[9], _w); _v.add(_w).multiplyScalar(0.5);
        const si = pinchK * (calm ? 0.6 : 0.85 + 0.15 * Math.sin(this.time * 11));
        this.fx.fixed(2 + sd.s, _v.x, _v.y, _v.z, 0.012 + 0.022 * pinchK, g2.r * si, g2.g * si, g2.b * si);
      } else this.fx.fixed(2 + sd.s, 0, 0, 0, 0, 0, 0, 0);
      // energy wake off the fingertips while flying
      const fk = sd.fly;
      if (fk > 0.05) {
        this.wakeAcc[sd.s] += dt * (calm ? 14 : 34) * fk;
        if (this.mode === 'vr') _n.copy(headFwd).multiplyScalar(-1); else _n.set(0, 0, 1);
        while (this.wakeAcc[sd.s] >= 1) {
          this.wakeAcc[sd.s] -= 1;
          at(mw[TIPS[1 + ((Math.random() * 4) | 0)]], _v);
          const sp = 0.5 + 0.9 * fk, j = 0.12;
          this.fx.spawn(_v.x, _v.y, _v.z, _n.x * sp + (Math.random() - 0.5) * j, _n.y * sp + (Math.random() - 0.5) * j, _n.z * sp + (Math.random() - 0.5) * j,
            0.35 + Math.random() * 0.2, 0.011 + 0.006 * fk, -0.012, g.r * 0.8 * fk, g.g * 0.8 * fk, g.b * 0.8 * fk, 0, 1.5);
        }
      }
    }
    this.fx.update(dt);
  }

  fromJoints(hands, speedK, dt = 0.014) {
    for (const sd of this.sides) sd.tracked = false;
    for (let i = 0; i < 2; i++) {
      const st = hands.state[i], h = hands.hands[i];
      if (!st || !st.tracked || !h || !h.joints || !h.joints.wrist) continue;
      const sd = this.sides[st.handed === 'left' ? 0 : st.handed === 'right' ? 1 : i];
      let ok = 0; for (let k = 0; k < 25; k++) { const j = h.joints[JOINT_NAMES[k]]; if (j && j.visible !== false) ok++; }
      if (ok < 20) continue;
      for (let k = 0; k < 25; k++) { const j = h.joints[JOINT_NAMES[k]]; if (j && j.visible !== false) sd.mw[k].copy(j.matrix); }
      sd.on = sd.tracked = true; sd.lost = 0; sd.hold.copy(sd.mw[0]);
      sd.fly = Math.max(st.thrust || 0, st.squeeze || 0, speedK * 0.6);
      at(sd.mw[4], _v); at(sd.mw[9], _w); const d = _v.distanceTo(_w);
      sd.pinch = st.pinch ? 1 : clamp01((0.05 - d) / 0.03) * 0.6;
    }
    for (const sd of this.sides) {
      if (sd.tracked) continue;
      sd.lost += dt; sd.pinch = 0; sd.fly = 0;
      if (!this.keep) { sd.on = false; continue; }
      if (sd.lost < 0.35 && sd.on) continue;                      // short dropouts: hold the last pose
      const k = sd.lost > 2 ? 1 : sstep(0.35, 1.2, sd.lost);      // then ease down onto the armrest
      sd.hold.decompose(_pp, _q, _n); sd.rest.decompose(_v, _q2, _n); _pp.lerp(_v, k); _q.slerp(_q2, k); _place.compose(_pp, _q, _one);
      const br = Math.sin(this.time * 1.1 + sd.s) * 0.02;
      _curls[0] = 0.32 + br; _curls[1] = 0.34 + br; _curls[2] = 0.42 + br; _curls[3] = 0.48 + br; _curls[4] = 0.52 + br;
      poseHand(sd.mw, _place, _curls, 0.05, sd.s); sd.on = true;
    }
  }

  /** first-person hero arms at the bottom of the screen: idle sway, reach when flying, palm-blast recoil on cast */
  poseFlat(dt) {
    const t = this.time, fly = this.flyK;
    for (let si = 0; si < 2; si++) {
      const sd = this.sides[si];
      const sg = sd.s === 1 ? 1 : -1, c = sd.castT;
      const u = 1 - c, push = c > 0 ? (u < 0.14 ? u / 0.14 : u < 0.4 ? 1 - (u - 0.14) / 0.26 * 1.35 : -0.35 * (1 - (u - 0.4) / 0.6)) : 0;
      const blast = c > 0 ? (u < 0.1 ? u / 0.1 : u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45) : 0;
      const sway = Math.sin(t * 1.25 + sd.s * 1.7), sway2 = Math.sin(t * 0.7 + sd.s);
      const x = sg * (0.215 - 0.03 * fly - 0.05 * blast) + sway2 * 0.003;
      const y = -0.215 + 0.03 * fly + 0.07 * blast + sway * 0.004;
      const z = -0.43 - 0.08 * fly - 0.05 * blast - 0.05 * push;
      // the bracer is rigid with the wrist, so the hand pitches up as it reaches: forearms angle down out of view
      const pitch = lerp(lerp(0.2, 0.55, fly), 1.12, blast), yaw = sg * lerp(lerp(0.32, 0.22, fly), 0.18, blast), roll = sg * lerp(lerp(-0.55, -0.3, fly), -0.05, blast);
      _e.set(pitch, yaw, roll, 'YXZ'); _q.setFromEuler(_e); _pp.set(x, y, z);
      _place.compose(_pp, _q, _one);
      const cf = lerp(lerp(0.38, 0.96, fly), 0.02, blast), ct = lerp(lerp(0.3, 0.85, fly), 0.0, blast);
      _curls[0] = ct; _curls[1] = cf * 0.9; _curls[2] = cf; _curls[3] = cf * 1.03; _curls[4] = cf * 1.06;
      poseHand(sd.mw, _place, _curls, lerp(0.05, 0.16, blast), sd.s);
      sd.on = true; sd.tracked = false; sd.fly = fly; sd.pinch = 0;
    }
  }

  dispose() {
    for (const sd of this.sides) if (sd.mesh) { sd.mesh.geometry.dispose(); sd.mesh.material[2].dispose(); sd.skeleton.dispose(); this.holder.remove(sd.mesh); }
    const m = this.sides[1].mesh && this.sides[1].mesh.material; if (m) { m[0].dispose(); m[1].dispose(); }
    this.fx.dispose(); if (this.holder.parent) this.holder.parent.remove(this.holder);
  }
}
