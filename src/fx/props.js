// CouchCape fx: cars you can throw and things you can smash (towers, walls, crates, ice, rock). All geometry is built in
// code. A car is one draw call; a tower is three (facade panels, floors and core, roof). Everything here is empty: cars are
// parked and buildings are condemned, robot-built or training props.
import * as THREE from 'three';
import { Geo, surfaceMaterial } from './bodies.js';
import { asteroidGeometry, realMaterial } from '../gfx/materials.js';
import { addContactShadow } from '../gfx/shadows.js';

const V = THREE.Vector3, _l = new V(), _w = new V(), _d = new V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new V(1, 1, 1), _y = new V(0, 1, 0), _im = new THREE.Matrix4(), _q2 = new THREE.Quaternion(), _col = new THREE.Color();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const line = (L, z) => { if (z >= L[0][0]) return L[0][1]; for (let i = 0; i + 1 < L.length; i++) if (z >= L[i + 1][0]) return lerp(L[i + 1][1], L[i][1], (z - L[i + 1][0]) / Math.max(1e-6, L[i][0] - L[i + 1][0])); return L[L.length - 1][1]; };

// ================================================================== cars (metres, +Z is the front, origin on the ground)
const SEDAN = { W: 0.93, crown: 0.05, R: 0.335, tw: 0.225, ax: [1.44, -1.36], arch: 0.4, mass: 1400,
  top: [[2.43, 0.62], [2.38, 0.72], [2.22, 0.8], [1.7, 0.87], [1.15, 0.95], [0.3, 0.98], [-1.0, 1.0], [-1.7, 1.01], [-2.15, 0.99], [-2.35, 0.95], [-2.42, 0.86], [-2.43, 0.78]], bot: [[2.43, 0.27], [2.3, 0.21], [1.95, 0.185], [-1.95, 0.195], [-2.3, 0.25], [-2.43, 0.33]],
  roof: { zc: 1.12, zf: 0.12, zr: -0.82, zd: -1.80, y: 1.45, wr: 0.68, pil: [-0.27, -0.37], glassTo: -1.12 }, seams: [0.92, -0.32, -1.12], handles: [-0.12, -0.92], lampF: 0.63, lampR: 0.85, half: [0.93, 0.62, 2.43], cy: 0.7 };
const VAN = { W: 0.99, crown: 0.03, R: 0.36, tw: 0.24, ax: [1.72, -1.62], arch: 0.44, mass: 2200,
  top: [[2.72, 0.80], [2.68, 0.95], [2.45, 1.06], [2.0, 1.16], [1.5, 1.2], [-2.70, 1.2], [-2.75, 1.1]], bot: [[2.72, 0.34], [2.5, 0.27], [2.2, 0.25], [-2.3, 0.27], [-2.75, 0.38]],
  roof: { zc: 2.02, zf: 1.22, zr: -2.58, zd: -2.73, y: 2.24, wr: 0.86, pil: [0.42, 0.30], glassTo: 0.42 }, seams: [1.42, 0.36, -1.1], handles: [0.52, -0.95], lampF: 0.86, lampR: 1.05, half: [0.99, 1.0, 2.72], cy: 1.05 };
const TRUCK = { ...VAN, R: 0.42, ax: [1.95, -2.1], arch: 0.5, mass: 3800, W: 1.04, bot: [[2.95, 0.42], [2.7, 0.36], [0.8, 0.38]], top: [[2.95, 0.95], [2.9, 1.12], [2.65, 1.22], [2.2, 1.32], [0.8, 1.36]], roof: { zc: 2.25, zf: 1.6, zr: 0.98, zd: 0.8, y: 2.3, wr: 0.92, pil: [1.0, 0.97], glassTo: 1.0 }, seams: [1.75, 0.95], handles: [1.1], lampF: 0.95, lampR: 0.8, box: true, half: [1.15, 1.45, 3.25], cy: 1.45 };
const KINDS = { sedan: SEDAN, taxi: { ...SEDAN, taxi: true, mass: 1450 }, van: VAN, truck: TRUCK };
const TYRE = [0.93, 0, 0, 0.4], RIM = [0.26, 0.95, 0, 0.35], GLASS = [0.05, 0.55, 0, 0], TRIM = [0.62, 0, 0, 0.3], CHROME = [0.14, 1, 0, 0.1], DARK = [0.95, 0, 0, 0];
export const CAR_COLORS = [0xa9adb1, 0xe6e6e1, 0x17181a, 0x4a4e53, 0x8e1b1f, 0x1f3f78, 0x2f4a3c, 0xb5a488];

function carGeo(kind) {
  const S = KINDS[kind], g = new Geo(), PAINT = [0.2, 0.18, 0, 0.55], PC = 0xffffff, zF = S.top[0][0], zR = S.top[S.top.length - 1][0], R = S.roof;
  const dusty = (P) => 0.62 + 0.38 * clamp((P[1] - 0.18) / 0.55, 0, 1);
  const plan = (z) => { const f = clamp((z - (zF - 0.42)) / 0.42, 0, 1), r = clamp(((zR + 0.3) - z) / 0.3, 0, 1); return S.W - 0.21 * (1 - Math.sqrt(1 - f * f * 0.98)) - 0.13 * (1 - Math.sqrt(1 - r * r * 0.98)) - 0.03 * clamp((z - 0.8) / 1.6, 0, 1); };
  const zs = [...S.top.map((a) => a[0]), ...S.bot.map((a) => a[0]), zF - 0.05, zF - 0.12, zR + 0.05, zR + 0.12]; for (const a of S.ax) for (const k of [1, 0.985, 0.93, 0.8, 0.6, 0.32, 0]) zs.push(a + S.arch * k, a - S.arch * k);
  const Z = zs.filter((z) => z <= zF && z >= zR).sort((a, b) => b - a).filter((z, i, A) => !i || A[i - 1] - z > 0.012);
  const sec = (z) => { const w = plan(z), yt = line(S.top, z); let yb = line(S.bot, z), arch = 0; for (const a of S.ax) { const d = Math.abs(z - a); if (d < S.arch) arch = Math.max(arch, S.R + Math.sqrt(S.arch * S.arch - d * d)); } const h = yt - yb, y = (v) => Math.max(v, arch);
    return [[w * 0.86, y(yb), z], [w * 0.975, y(yb + 0.05), z], [w, y(yb + h * 0.34), z], [w * 1.004, y(yb + h * 0.6), z], [w * 0.985, y(yb + h * 0.8), z], [w * 0.945, Math.max(yt - 0.035, arch + 0.02), z], [w * 0.87, yt, z], [w * 0.45, yt + S.crown * 0.8, z], [0, yt + S.crown, z]]; };
  const G = Z.map(sec), lower = (i, j) => (j < 1 ? [TRIM, 0x151617] : [PAINT, PC, dusty]);
  g.loft(G, lower); g.loft(G.map((r) => r.map(([x, y, z]) => [-x, y, z])), lower, true);
  for (const [row, sgn] of [[G[0], 1], [G[G.length - 1], -1]]) for (let j = 0; j + 1 < row.length; j++) { const a = row[j], b = row[j + 1]; g.mt(j < 1 ? TRIM : PAINT, j < 1 ? 0x151617 : PC); const q = [[-a[0], a[1], a[2]], a, b, [-b[0], b[1], b[2]]]; if (sgn < 0) q.reverse(); g.quad(...q, dusty(a)); }
  // greenhouse
  const wb = (z) => plan(z) * 0.93, H = (z) => (z > R.zf ? lerp(R.y, line(S.top, R.zc), Math.pow((z - R.zf) / (R.zc - R.zf), 1.12)) : z < R.zr ? lerp(R.y, line(S.top, R.zd), Math.pow((R.zr - z) / (R.zr - R.zd), 1.2)) : R.y + 0.012 * Math.sin(Math.PI * (z - R.zr) / (R.zf - R.zr)));
  const gz = [R.zc, lerp(R.zc, R.zf, 0.25), lerp(R.zc, R.zf, 0.5), lerp(R.zc, R.zf, 0.75), lerp(R.zc, R.zf, 0.93), R.zf, lerp(R.zf, R.pil[0], 0.5), R.pil[0], R.pil[1], lerp(R.pil[1], R.zr, 0.5), R.zr, lerp(R.zr, R.zd, 0.1), lerp(R.zr, R.zd, 0.3), lerp(R.zr, R.zd, 0.6), R.zd].sort((a, b) => b - a);
  const gs = (z) => { const bl = line(S.top, z) - 0.02, h = H(z), x = (y) => lerp(wb(z), R.wr, clamp((y - bl) / (R.y - bl), 0, 1)); const e = Math.max(bl, h - 0.075); return [[x(bl), bl, z], [x(e), e, z], [x(h) - 0.035, h - 0.008, z], [x(h) - 0.12, h + 0.012, z], [(x(h) - 0.12) * 0.5, h + 0.035, z], [0, h + 0.042, z]]; };
  const GG = gz.map(gs), pk = (i, j) => { const z = (gz[i] + gz[i + 1]) / 2, front = z > R.zf + 0.05, back = z < R.zr - 0.02, win = z > R.glassTo; if (j === 0) return Math.abs(gz[i] - R.pil[0]) < 1e-4 ? [TRIM, 0x0c0d0e] : win ? [GLASS, 0x1a2229] : [PAINT, PC]; if (j >= 2 && (front || (back && !S.box && kind !== 'van'))) return [GLASS, 0x1a2229]; return [PAINT, PC]; };
  g.loft(GG, pk); g.loft(GG.map((r) => r.map(([x, y, z]) => [-x, y, z])), pk, true);
  if (S.box) { const b = GG[GG.length - 1]; g.mt(PAINT, PC).box(0, 1.6, 0.86, 1.7, 1.3, 0.1); void b; }
  // underbody and wheel wells
  g.mt(DARK, 0x08090a); const hw = S.W - 0.3; g.box(0, (S.bot[1][1] + 0.62) / 2 + 0.04, (zF + zR) / 2, hw * 2, 0.62 - S.bot[1][1] + 0.12, zF - zR - 0.35); if (S.box) g.box(0, 0.62, -1.2, 0.9, 0.24, 4.3);
  // wheels
  for (const a of S.ax) for (const s of [1, -1]) { const x = (S.box && a < 0 ? 0.98 : plan(a)) - S.tw - 0.025, r = S.R, t = S.tw;
    g.wheel(s * x, r, a, s, [[0, r * 0.5, TYRE, 0x101010], [0, r * 0.95, TYRE, 0x131313], [0.02, r, TYRE, 0x161616], [t - 0.02, r, TYRE, 0x141414], [t, r * 0.95, TYRE, 0x121212], [t + 0.004, r * 0.72, CHROME, 0xb9bdc2], [t - 0.012, r * 0.68, RIM, 0x3a3d41], [t - 0.055, r * 0.60, DARK, 0x111214], [t - 0.055, 0.001]], 20);
    g.mt(RIM, 0xaeb3b8); for (let k = 0; k < 5; k++) { const an = k / 5 * 6.2832 + 0.3, c = Math.cos(an), n = Math.sin(an), X = s * (x + t - 0.012), w1 = 0.026, w0 = 0.036, P = (rr, w) => [X, r + n * rr + c * w, a + c * rr - n * w]; const q = [P(0.02, w0), P(r * 0.7, w1), P(r * 0.7, -w1), P(0.02, -w0)]; if (s > 0) q.reverse(); g.quad(...q); }
    g.mt(CHROME, 0xc8ccd0).box(s * (x + t - 0.008), r, a, 0.02, 0.09, 0.09); }
  // seams, handles, sills, mirrors, lamps, bumpers, plates
  const side = (z, off) => { const P = sec(z); return P.slice(1, 6).map(([x, y]) => [x + off, y, z]); };
  g.mt(DARK, 0x050506); for (const z of S.seams) for (const s of [1, -1]) { const A = side(z + 0.007, 0.0035), B = side(z - 0.007, 0.0035); for (let j = 0; j + 1 < A.length; j++) { const q = [A[j], B[j], B[j + 1], A[j + 1]].map(([x, y, zz]) => [s * x, y, zz]); if (s < 0) q.reverse(); g.quad(...q); } }
  for (const z of S.handles) for (const s of [1, -1]) { const P = sec(z)[4]; g.mt([0.2, 0.5, 0, 0], 0x8d9094).box(s * (P[0] + 0.012), P[1], z, 0.028, 0.026, 0.17); }
  for (const s of [1, -1]) { const z = R.zc - 0.14, x = wb(z); g.mt(TRIM, 0x101112).box(s * (x + 0.05), H(R.zc) + 0.09, z, 0.12, 0.035, 0.05); g.mt([0.2, 0.2, 0, 0.2], 0xffffff).box(s * (x + 0.15), H(R.zc) + 0.14, z, 0.18, 0.13, 0.08, { skip: 'b' }); g.mt([0.04, 1, 0, 0], 0x9fb0bd).box(s * (x + 0.15), H(R.zc) + 0.14, z - 0.035, 0.16, 0.11, 0.012); }
  const fw = plan(zF); g.mt([0.5, 0.3, 0, 0], 0x0b0c0d).box(0, S.lampF - 0.02, zF + 0.004, fw * 1.02, 0.12, 0.03); g.mt(CHROME, 0xb5bac0); for (let k = 0; k < 3; k++) g.box(0, S.lampF - 0.055 + k * 0.036, zF + 0.022, fw * 0.98, 0.008, 0.01);
  g.mt(TRIM, 0x131415).box(0, S.bot[0][1] + 0.07, zF + 0.01, fw * 1.7, 0.13, 0.06); if (!S.box) g.box(0, S.bot[S.bot.length - 1][1] + 0.05, zR - 0.02, plan(zR) * 1.7, 0.14, 0.06);
  const zb = S.box ? -3.22 : zR, rw = S.box ? 1.02 : plan(zR);
  for (const s of [1, -1]) { const z = zF - 0.01; g.mt([0.05, 0.7, 0.05, 0], 0xdfe7ee).box(s * (fw - 0.17), S.lampF + 0.015, z, 0.36, 0.115, 0.07); g.mt([0.1, 0, 0.9, 0], 0xfff3dc).box(s * (fw - 0.20), S.lampF + 0.015, z + 0.032, 0.085, 0.06, 0.012); g.mt([0.2, 0, 0.3, 0], 0xff8a1a).box(s * (fw - 0.04), S.lampF + 0.01, z + 0.02, 0.06, 0.07, 0.03);
    g.mt([0.08, 0.1, 0.30, 0], 0xb00f12).box(s * (rw - 0.17), S.lampR, zb, 0.34, 0.12, 0.05); g.mt([0.1, 0.1, 0.05, 0], 0xe8e8e8).box(s * (rw - 0.30), S.lampR - 0.03, zb - 0.02, 0.07, 0.04, 0.02); }
  g.mt([0.5, 0.1, 0, 0.4], 0xe9e9e2).box(0, S.box ? 0.62 : S.lampR - 0.24, zb - 0.012, 0.32, 0.15, 0.012).box(0, S.bot[0][1] + 0.09, zF + 0.05, 0.32, 0.12, 0.012);
  if (S.taxi) { g.mt([0.35, 0, 0.55, 0], 0xfff0b8).box(0, R.y + 0.12, -0.3, 0.62, 0.16, 0.2); g.mt(TRIM, 0x111111).box(0, R.y + 0.035, -0.3, 0.66, 0.03, 0.24);
    for (const s of [1, -1]) for (let k = 0; k < 22; k++) for (let r = 0; r < 2; r++) { const z = 0.86 - k * 0.09, P = sec(z - 0.045), y = lerp(P[2][1], P[3][1], 0.75) + r * 0.05, x = s * (P[3][0] + 0.004); g.mt([0.3, 0, 0, 0.2], (k + r) & 1 ? 0x0d0d0d : 0xf2f2ee); const q = [[x, y, z], [x, y, z - 0.09], [x, y + 0.05, z - 0.09], [x, y + 0.05, z]]; if (s < 0) q.reverse(); g.quad(...q); } }
  if (S.box) { g.mt([0.42, 0.1, 0, 0.9], 0xdadad4).box(0, 1.92, -1.25, 2.28, 2.3, 3.95); g.mt([0.4, 0.8, 0, 0.5], 0x8b8f94); for (const s of [1, -1]) { for (let k = 0; k < 9; k++) g.box(s * 1.145, 1.92, 0.55 - k * 0.45, 0.03, 2.26, 0.035); g.box(s * 1.13, 3.06, -1.25, 0.06, 0.06, 3.97); } g.box(0, 0.8, -3.25, 2.3, 0.07, 0.05); for (const x of [-0.55, 0, 0.55]) g.box(x, 1.9, -3.235, 0.025, 2.2, 0.03); }
  // paint colour is applied per car through white cells: remember which vertices are paint
  const out = g.build(), M = out.attributes.aM, C = out.attributes.color, pv = []; for (let i = 0; i < M.count; i++) if (Math.abs(M.getX(i) - 0.2) < 1e-4 && Math.abs(M.getY(i) - 0.18) < 1e-3 || (Math.abs(M.getX(i) - 0.2) < 1e-4 && Math.abs(M.getW(i) - 0.2) < 1e-3)) pv.push(i, C.getX(i)); out.userData.paint = pv; return out;
}
const CG = new Map();
export function carGeometry(kind, color) { // cached per kind and colour, shared until a car is dented
  const key = kind + '|' + color; if (CG.has(key)) return CG.get(key); if (!CG.has(kind)) CG.set(kind, carGeo(kind)); const b = CG.get(kind), g = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'aM', 'aD']) g.setAttribute(n, b.attributes[n]); g.setIndex(b.index); g.boundingBox = b.boundingBox; g.boundingSphere = b.boundingSphere;
  const c = b.attributes.color.clone(); _col.set(color); const p = b.userData.paint; for (let i = 0; i < p.length; i += 2) c.setXYZ(p[i], _col.r * p[i + 1], _col.g * p[i + 1], _col.b * p[i + 1]); g.setAttribute('color', c); CG.set(key, g); return g; }
let carN = 0;
export function makeCar({ color, kind = 'sedan' } = {}) {
  if (!KINDS[kind]) kind = 'sedan'; const S = KINDS[kind]; if (color === undefined || color === null) color = kind === 'taxi' ? 0xe9a010 : kind === 'truck' || kind === 'van' ? 0xdcdcd6 : CAR_COLORS[carN++ % CAR_COLORS.length]; const hex = _col.set(color).getHex();
  const group = new THREE.Group(); group.name = 'car-' + kind; const mesh = new THREE.Mesh(carGeometry(kind, hex), surfaceMaterial()); mesh.userData.matLocked = true; group.add(mesh); const shadow = addContactShadow(group, 1, { opacity: 0.8, y: 0.02, color: 0x0a0a0c }); shadow.scale.set(S.half[0] * 1.45, 1, S.half[2] * 1.22); group.userData.shadow = shadow; let own = false, dents = 0;
  const half = new V(...S.half), center = new V(0, S.cy, 0), radius = Math.min(1.7, S.half[2] * 0.62); Object.assign(group.userData, { half, center, radius, mass: S.mass, kind: 'car' });
  const car = { group, mesh, mass: S.mass, radius, half, center, kind, get dents() { return dents; },
    /** Crumple the body around a world point. force 0..1+ sets how deep. */
    dent(point, force = 0.6) {
      if (dents > 14) return; dents++; if (!own) { own = true; const g = mesh.geometry.clone(); mesh.geometry = g; }
      group.updateWorldMatrix(true, false); _l.copy(point); group.worldToLocal(_l); const g = mesh.geometry, P = g.attributes.position, C = g.attributes.color; _d.copy(center).sub(_l); const dl = _d.length() || 1; _d.divideScalar(dl); const k = clamp(force, 0.15, 1.4), R = 0.75 + k * 0.75, depth = 0.12 + k * 0.32;
      _l.x = clamp(_l.x, -half.x, half.x); _l.y = clamp(_l.y, 0.2, half.y * 2.2); _l.z = clamp(_l.z, -half.z, half.z);
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), d = Math.hypot(x - _l.x, y - _l.y, z - _l.z); if (d > R) continue; const n = Math.sin(x * 23.1 + y * 9.7) * Math.cos(z * 17.3 + y * 21.9), f = (1 - d / R) ** 1.3 * depth * (0.75 + 0.6 * n); P.setXYZ(i, x + _d.x * f, Math.max(0.03, y + _d.y * f), z + _d.z * f); const s = 1 - 0.35 * (1 - d / R) * (0.6 + 0.4 * n); C.setXYZ(i, C.getX(i) * s, C.getY(i) * s, C.getZ(i) * s); }
      const N = g.attributes.normal, was = N.array.slice(); g.computeVertexNormals(); for (let i = 0; i < P.count; i++) if (Math.hypot(P.getX(i) - _l.x, P.getY(i) - _l.y, P.getZ(i) - _l.z) > R * 1.02) N.setXYZ(i, was[i * 3], was[i * 3 + 1], was[i * 3 + 2]); // only the crumpled part changes its shading
      P.needsUpdate = C.needsUpdate = N.needsUpdate = true; g.computeBoundingSphere(); },
    repair() { if (own) { mesh.geometry.dispose(); mesh.geometry = carGeometry(kind, hex); own = false; dents = 0; } },
    dispose() { if (own) mesh.geometry.dispose(); group.removeFromParent(); } };
  group.userData.car = car; return car;
}

// ================================================================== breakables
let _panel = null, _brick = null;
function panelGeo() { // one bay of a facade, 1 x 1, about 0.4 deep: stone frame, sill, deep reveal, mullions, dark glass
  if (_panel) return _panel; const g = new Geo(), F = [0.82, 0, 0, 1], a = 0.13, b0 = 0.2, b1 = 0.9, z = 0.2, zi = -0.02, x0 = -0.5, x1 = 0.5;
  g.mt(F, 0xffffff); g.quad([x0, 0, z], [x1, 0, z], [x1, b0, z], [x0, b0, z], [0.72, 0.72, 0.95, 0.95]).quad([x0, b1, z], [x1, b1, z], [x1, 1, z], [x0, 1, z], [0.95, 0.95, 0.8, 0.8]).quad([x0, b0, z], [x0 + a, b0, z], [x0 + a, b1, z], [x0, b1, z]).quad([x1 - a, b0, z], [x1, b0, z], [x1, b1, z], [x1 - a, b1, z]);
  g.quad([x0 + a, b0, z], [x1 - a, b0, z], [x1 - a, b0, zi], [x0 + a, b0, zi], 0.8).quad([x0 + a, b1, zi], [x1 - a, b1, zi], [x1 - a, b1, z], [x0 + a, b1, z], 0.35).quad([x0 + a, b0, z], [x0 + a, b0, zi], [x0 + a, b1, zi], [x0 + a, b1, z], 0.55).quad([x1 - a, b0, zi], [x1 - a, b0, z], [x1 - a, b1, z], [x1 - a, b1, zi], 0.55);
  g.box(0, b0 - 0.012, z + 0.03, 1 - a * 1.5, 0.035, 0.1, { top: 1.08, skip: 'b' }).box(0, 0.985, z + 0.02, 1, 0.03, 0.06, { skip: 'blr' });
  g.mt([0.05, 0.6, 0.0, 0], 0x32424e).quad([x0 + a, b0, zi], [x1 - a, b0, zi], [x1 - a, b1, zi], [x0 + a, b1, zi], [0.55, 0.6, 1.1, 1]); g.mt([0.45, 0.6, 0, 0.2], 0x23262a).box(0, (b0 + b1) / 2, zi + 0.02, 0.028, b1 - b0, 0.05, { skip: 'btu' }).box(0, 0.68, zi + 0.02, 1 - 2 * a, 0.022, 0.05, { skip: 'blr' });
  g.mt([0.95, 0, 0, 1], 0x8f8a82).quad([x1, 0, 0], [x0, 0, 0], [x0, 1, 0], [x1, 1, 0], 0.5).quad([x1, 0, z], [x1, 0, 0], [x1, 1, 0], [x1, 1, z], 0.7).quad([x0, 0, 0], [x0, 0, z], [x0, 1, z], [x0, 1, 0], 0.7).quad([x0, 1, z], [x1, 1, z], [x1, 1, 0], [x0, 1, 0]);
  return (_panel = g.build()); }
function brickGeo() { if (!_brick) _brick = new Geo().mt([0.88, 0, 0, 1], 0xffffff).box(0, 0, 0, 0.965, 0.94, 1, { bottom: 0.82 }).build(); return _brick; }
const STONE = [0xcbbfa8, 0xb8b2a8, 0xa9785c, 0xd8d2c4, 0x9aa0a3];

/** See the API notes in index.js. fx = the fx system (for dust, rubble, flames, sound). */
export function makeBreakable(fx, { w = 12, h = 30, d = 12, style = 'tower', hp, color, onCollapse, onBreak } = {}) {
  const group = new THREE.Group(); group.name = 'breakable-' + style; const body = new THREE.Group(); group.add(body); const solid = style === 'crate' || style === 'ice' || style === 'rock';
  hp = hp ?? { tower: 100, wall: 60, crate: 12, ice: 30, rock: 60 }[style] ?? 60; const maxHp = hp; const base = _col.set(color ?? (style === 'tower' ? STONE[(w * 7 + h * 3 | 0) % STONE.length] : style === 'wall' ? 0xa06a50 : style === 'crate' ? 0xa87b4a : style === 'ice' ? 0xcfeaf7 : 0x8b857c)).clone();
  let inst = null, N = 0, alive, off, cols = 0, rows = 0, gone = 0, slot; const fall = []; // fall: { i, t } pooled below
  const setM = (i, on) => { const o = i * 8; if (on) _m.compose(_l.set(off[o], off[o + 1], off[o + 2]), _q.setFromAxisAngle(_y, off[o + 3]), _s.set(off[o + 4], off[o + 5], off[o + 6])); else _m.makeScale(0, 0, 0); inst.setMatrixAt(i, _m); };
  let mesh = null, roofY = h;
  if (style === 'tower') {
    const fh = 3.4, ny = Math.max(2, Math.round(h / fh)), nx = Math.max(2, Math.round(w / 3.2)), nz = Math.max(2, Math.round(d / 3.2)), H = h / ny; cols = 2 * (nx + nz); rows = ny; N = cols * rows; off = new Float32Array(N * 8); slot = (c, r) => r * cols + ((c % cols) + cols) % cols;
    for (let r = 0; r < ny; r++) for (let c = 0; c < cols; c++) { const o = slot(c, r) * 8; let k = c, x, z, a, ww; if (k < nx) { ww = w / nx; x = -w / 2 + (k + 0.5) * ww; z = d / 2; a = 0; } else if ((k -= nx) < nz) { ww = d / nz; x = w / 2; z = d / 2 - (k + 0.5) * ww; a = Math.PI / 2; } else if ((k -= nz) < nx) { ww = w / nx; x = w / 2 - (k + 0.5) * ww; z = -d / 2; a = Math.PI; } else { k -= nx; ww = d / nz; x = -w / 2; z = -d / 2 + (k + 0.5) * ww; a = -Math.PI / 2; } off[o] = x; off[o + 1] = r * H; off[o + 2] = z; off[o + 3] = a; off[o + 4] = ww; off[o + 5] = H; off[o + 6] = 1; }
    inst = new THREE.InstancedMesh(panelGeo(), surfaceMaterial(), N);
    const g = new Geo(); g.mt([0.92, 0, 0, 1], 0x8a867e); for (let r = 0; r <= ny; r++) g.box(0, r * H + (r === ny ? 0.02 : 0.08), 0, w - 0.1, 0.26, d - 0.1, { bottom: 0.45 }); g.mt([0.95, 0, 0, 1], 0x4a4742).box(0, h / 2, 0, w * 0.42, h, d * 0.42, { bottom: 0.8, top: 0.8, skip: 'tu' }); g.mt([0.9, 0, 0, 1], 0x7c7870); for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const k of [0.36, 0.44]) g.box(sx * w * k, h / 2, sz * d * k, 0.5, h, 0.5, { skip: 'tu', bottom: 0.9 });
    // roof: parapet, plant room, air handlers, water tank on legs
    const rc = base.getHex(); g.mt([0.85, 0, 0, 1], rc); for (const s of [1, -1]) { g.box(0, h + 0.45, s * (d / 2 + 0.05), w + 0.5, 1.0, 0.35); g.box(s * (w / 2 + 0.05), h + 0.45, 0, 0.35, 1.0, d + 0.5); } g.mt([0.95, 0, 0, 1], 0x55524d).box(0, h + 0.12, 0, w - 0.2, 0.1, d - 0.2); g.mt([0.8, 0, 0, 1], 0x9b958a).box(-w * 0.18, h + 1.5, -d * 0.15, w * 0.3, 2.8, d * 0.3); g.mt([0.4, 0.7, 0, 0.8], 0x9aa0a4).box(w * 0.22, h + 0.9, d * 0.2, 2, 1.4, 1.6).box(w * 0.22, h + 0.9, -d * 0.12, 1.6, 1.3, 1.6); roofY = h + 2.9;
    mesh = new THREE.Mesh(g.build(), surfaceMaterial()); body.add(mesh);
  } else if (style === 'wall') {
    const area = w * h, bw = Math.max(0.55, Math.sqrt(area / 260 * 2)), nx = Math.max(2, Math.round(w / bw)), ny = Math.max(2, Math.round(h / (bw * 0.5))), W = w / nx, H = h / ny; cols = nx + 1; rows = ny; N = cols * rows; off = new Float32Array(N * 8); slot = (c, r) => (c < 0 || c >= cols ? -1 : r * cols + c);
    for (let r = 0; r < ny; r++) for (let c = 0; c < cols; c++) { const o = (r * cols + c) * 8, odd = r & 1; let x = -w / 2 + (c + 0.5) * W - (odd ? W / 2 : 0), ww = W; if (odd && c === 0) { x = -w / 2 + W / 4; ww = W / 2; } if (odd && c === cols - 1) { x = w / 2 - W / 4; ww = W / 2; } if (!odd && c === cols - 1) ww = 0; off[o] = x; off[o + 1] = (r + 0.5) * H; off[o + 2] = 0; off[o + 4] = ww; off[o + 5] = H; off[o + 6] = d; }
    inst = new THREE.InstancedMesh(brickGeo(), surfaceMaterial(), N);
  } else if (style === 'crate') {
    const g = new Geo(), t = Math.min(w, h, d) * 0.09, wood = [0.78, 0, 0, 1]; g.mt(wood, base.getHex()); const n = 5;
    for (let k = 0; k < n; k++) { const y = (k + 0.5) / n * h, s = 0.82 + 0.3 * ((k * 0.37 + 0.2) % 1); g.mt(wood, _col.copy(base).multiplyScalar(s).getHex()).box(0, y, 0, w - t, h / n * 0.95, d - t, { bottom: 0.75 }); } g.mt(wood, _col.copy(base).multiplyScalar(0.72).getHex()); for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * (w - t) / 2, h / 2, sz * (d - t) / 2, t * 1.3, h, t * 1.3); for (const y of [t / 2, h - t / 2]) { for (const s of [-1, 1]) { g.box(0, y, s * (d - t) / 2, w, t, t * 1.3); g.box(s * (w - t) / 2, y, 0, t * 1.3, t, d); } } g.mt([0.4, 0.9, 0, 0.6], 0x5b5e62); for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [t * 0.5, h - t * 0.5]) g.box(sx * (w / 2 - t * 0.7), y, sz * (d / 2 + 0.012), t * 1.5, t * 1.05, 0.014);
    mesh = new THREE.Mesh(g.build(), surfaceMaterial()); body.add(mesh);
  } else { const gg = asteroidGeometry((w * 31 + h * 17 + d * 7) | 0, 3, style === 'ice' ? { craters: 0, rough: 0.34, tint: [0.75, 0.85, 0.92] } : { craters: 3, rough: 0.42, tint: [0.42, 0.39, 0.35] }); mesh = new THREE.Mesh(gg, realMaterial(style, { vertexColors: style === 'rock' })); mesh.scale.set(w * 0.62, h * 0.62, d * 0.62); mesh.position.y = h * 0.45; body.add(mesh); }
  if (mesh) mesh.userData.matLocked = true;
  if (inst) { alive = new Uint8Array(N); inst.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); let sd = (w * 13 + h * 7 + d) | 0; const rnd = () => ((sd = (sd * 16807 + 11) % 2147483647) / 2147483647); for (let i = 0; i < N; i++) { alive[i] = off[i * 8 + 4] > 0 ? 1 : 0; const s = style === 'wall' ? 0.72 + 0.42 * rnd() : 0.9 + 0.14 * rnd(); inst.instanceColor.setXYZ(i, base.r * s, base.g * s, base.b * s); setM(i, !!alive[i]); } inst.userData.matLocked = true; inst.frustumCulled = false; body.add(inst); }
  let total = 0; if (inst) for (let i = 0; i < N; i++) total += alive[i]; // panels standing at the start

  // --- state. Every mesh here carries userData.matLocked = true: its instances are the thing itself, not scenery, so quality thinning must skip it
  const center = new V(), box = { min: new V(), max: new V() }; let phase = 0, pt = 0, drop = 0, dv = 0, tilt = 0, tiltD = 1, laser = 0, fireT = 0, gy = 0, sweep = 0; const firePos = new V();
  const target = { pos: center, alive: true, radius: Math.max(0.5, solid ? Math.max(w, h, d) * 0.55 : Math.min(Math.max(w, d) * 0.6, h)), static: true, solid: true, noAim: !solid, kind: 'breakable', box, breakable: null,
    hit(power, info) { if (!target.alive) return; const kind = (info && info.kind) || (typeof power === 'string' ? power : power && power.kind) || 'impact', f = (info && info.force) ?? 300, p = (info && info.point) || center;
      if (kind === 'laser') { laser += 1; hp -= 0.12; if (laser >= 22) { laser = 0; api.breakAt(p, 120); } return; } if (kind === 'freeze' || kind === 'slime') return; api.breakAt(p, f); if (kind === 'fire' && target.alive) { firePos.copy(p); fireT = 5; } },
    /** Sphere against this thing. Returns depth (0 = no touch) and writes the outward normal. */
    testSphere(p, r, n) { if (phase) return 0; group.updateWorldMatrix(true, false); _im.copy(group.matrixWorld).invert(); _w.copy(p).applyMatrix4(_im); const hx = w / 2 + 0.2, hz = d / 2 + 0.2, cx = clamp(_w.x, -hx, hx), cy = clamp(_w.y, 0, roofY), cz = clamp(_w.z, -hz, hz), dx = _w.x - cx, dy = _w.y - cy, dz = _w.z - cz, q = dx * dx + dy * dy + dz * dz; if (q > r * r) return 0; let pen;
      if (q > 1e-9) { const L = Math.sqrt(q); n.set(dx / L, dy / L, dz / L); pen = r - L; } else { const ex = hx - Math.abs(_w.x), ez = hz - Math.abs(_w.z); if (ex < ez) { n.set(Math.sign(_w.x) || 1, 0, 0); pen = ex + r; } else { n.set(0, 0, Math.sign(_w.z) || 1); pen = ez + r; } } n.transformDirection(group.matrixWorld); return pen; } };
  function chunk(i, imp, dir, delay) { // turn one panel or brick into rubble
    if (!alive[i]) return; alive[i] = 0; gone++; setM(i, false); inst.instanceMatrix.needsUpdate = true; const o = i * 8; _l.set(off[o], off[o + 1] + (style === 'tower' ? off[o + 5] * 0.5 : 0), off[o + 2]); body.updateWorldMatrix(true, false); _l.applyMatrix4(body.matrixWorld); const n = fx.scale() > 0.6 && style === 'tower' ? 3 : style === 'tower' ? 2 : 1, sx = off[o + 4], sy = off[o + 5];
    for (let k = 0; k < n; k++) { const s = style === 'tower' ? 0.26 + Math.random() * 0.34 : 0.9, r = () => Math.random() - 0.5; fx.rubble.add(_l.x + r() * sx * 0.7, _l.y + r() * sy * 0.7, _l.z + r() * sx * 0.7, dir.x * imp * (0.4 + Math.random()) + r() * 3, dir.y * imp * 0.6 + 1 + Math.random() * 3, dir.z * imp * (0.4 + Math.random()) + r() * 3, sx * s * 0.8, sy * s * 0.7, style === 'tower' ? 0.22 + Math.random() * 0.4 : d * 0.9, base.r, base.g, base.b, 4.5 + Math.random() * 4, gy, delay); }
    if (style === 'tower' && Math.random() < 0.5) fx.shards(_l, 4, 0xcfe4ee); }
  function queue(i, t) { for (const f of fall) if (f.t < 0) { f.i = i; f.t = t; return; } if (fall.length < 120) fall.push({ i, t }); }
  const api = { group, body, target, w, h, d, style, get hp() { return hp; }, get collapsed() { return phase >= 2; }, get damage() { return total ? gone / total : 1 - hp / maxHp; },
    /** Smash a hole around a world point. force is speed x mass (a thrown car is about 20,000, a fireball about 1,000). */
    breakAt(point, force = 300) {
      if (phase) return; group.updateWorldMatrix(true, false); const gp = fx.groundAt(center.x, center.z, center.y); _w.setFromMatrixPosition(group.matrixWorld); gy = gp !== null && gp > _w.y - 3 && gp < _w.y + 3 ? gp : _w.y; hp -= Math.sqrt(Math.max(0, force)) * 0.25; if (force > 5000 && !solid) { firePos.copy(point); fireT = 10; } // a car through the wall leaves the hole burning
      fx.sound('crack', point, clamp(force / 8000, 0.25, 1)); if (onBreak) { try { onBreak(point, force); } catch (e) { onBreak = null; } }
      if (solid) { fx.dust(point, Math.min(w, h) * 0.4); if (hp <= 0) api.collapse(); return; }
      const R = clamp(0.35 * Math.pow(Math.max(1, force), 0.28), 0.8, 5.5), imp = clamp(Math.pow(force, 0.25), 2, 9); _im.copy(body.matrixWorld).invert(); const lp = _w.copy(point).applyMatrix4(_im); const px = lp.x, py = lp.y, pz = lp.z; let n = 0;
      for (let i = 0; i < N && n < 34; i++) { if (!alive[i]) continue; const o = i * 8, dx = off[o] - px, dy = off[o + 1] + (style === 'tower' ? off[o + 5] / 2 : 0) - py, dz = off[o + 2] - pz, dd = Math.hypot(dx, dy, dz); if (dd > R + (style === 'tower' ? off[o + 4] * 0.42 : 0)) continue; const l = Math.hypot(off[o], off[o + 2]) || 1; _d.set(style === 'wall' ? dx * 0.3 : off[o] / l + dx * 0.2, 0.25, style === 'wall' ? -Math.sign(pz || 1) * 1 : off[o + 2] / l + dz * 0.2).normalize().transformDirection(body.matrixWorld); chunk(i, imp * (1 - dd / (R + 3)), _d, 0); n++; }
      if (style === 'wall') { for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) { const i = slot(c, r); if (!alive[i]) continue; const b0 = slot(c, r - 1), b1 = slot(r & 1 ? c - 1 : c + 1, r - 1); if (!(b0 >= 0 && alive[b0] === 1) && !(b1 >= 0 && alive[b1] === 1)) { alive[i] = 2; } if (alive[i] === 2) queue(i, 0.12 + r * 0.03 + Math.random() * 0.1); } for (let i = 0; i < N; i++) if (alive[i] === 2) alive[i] = 1; }
      else for (let c = 0; c < cols; c++) for (let r = 1; r < rows; r++) if (alive[slot(c, r)] && !alive[slot(c, r - 1)] && Math.random() < 0.45) { queue(slot(c, r), 0.15 + Math.random() * 0.35); break; }
      fx.dust(point, R * 0.8); fx.sparks(point, null, 10); if (hp <= 0 || gone / total > 0.42) api.collapse(0.7); },
    collapse(delay = 0) {
      if (phase) return; hp = 0; if (solid) { phase = 3; target.alive = false; body.visible = false; const n = Math.round((style === 'crate' ? 14 : 18) * Math.max(0.5, fx.scale())); _w.setFromMatrixPosition(group.matrixWorld); gy = fx.groundAt(_w.x, _w.z, _w.y) ?? _w.y; if (gy > _w.y + 2 || gy < _w.y - 60) gy = _w.y; for (let k = 0; k < n; k++) { const r = () => Math.random() - 0.5, s = (style === 'crate' ? 0.3 : 0.34) * (0.6 + Math.random() * 0.8); fx.rubble.add(_w.x + r() * w * 0.7, _w.y + h * (0.2 + Math.random() * 0.7), _w.z + r() * d * 0.7, r() * 7, 1 + Math.random() * 4, r() * 7, w * s, style === 'crate' ? 0.05 + h * 0.05 : h * s * 0.8, d * s * (style === 'crate' ? 0.35 : 0.9), base.r, base.g, base.b, 5 + Math.random() * 3, gy); } _w.y += h * 0.4; if (style === 'ice') fx.frost(_w, w * 0.7); fx.dust(_w, Math.max(w, h) * 0.6); fx.sound(style === 'ice' ? 'ice' : 'crash', _w, 0.7); done(); return; }
      phase = 1; pt = delay; target.alive = false; tiltD = Math.random() < 0.5 ? -1 : 1; fx.sound('creak', center, 0.8); },
    reset() { hp = maxHp; phase = 0; gone = 0; drop = dv = tilt = fireT = laser = 0; target.alive = true; body.visible = true; body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); for (const f of fall) f.t = -1; if (inst) { for (let i = 0; i < N; i++) { alive[i] = off[i * 8 + 4] > 0 ? 1 : 0; setM(i, !!alive[i]); } inst.instanceMatrix.needsUpdate = true; } if (pile) pile.visible = false; },
    update(dt) {
      if (inst && inst.count !== N) inst.count = N; // the quality guard thins instanced meshes; a facade must stay whole
      if (!phase || phase === 1) { center.set(0, h * 0.5, 0).applyMatrix4(group.matrixWorld); box.min.set(center.x - w / 2, center.y - h / 2, center.z - d / 2); box.max.set(center.x + w / 2, center.y + h / 2, center.z + d / 2); }
      for (const f of fall) if (f.t >= 0) { f.t -= dt; if (f.t < 0 && phase < 2) { _d.set((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4); chunk(f.i, 1, _d, 0); } }
      if (fireT > 0 && phase < 2) { fireT -= dt; const k = Math.min(1, fireT / 3), s = 0.45 + 0.55 * fx.scale(), big = style === 'tower' ? 2.1 : 1; if (Math.random() < dt * 26 * s) { _w.set(firePos.x + (Math.random() - 0.5) * big * 2.4, firePos.y - big * 0.5, firePos.z + (Math.random() - 0.5) * big * 2.4); fx.lick(_w, big * k * (0.6 + Math.random() * 0.6)); } if (Math.random() < dt * 6 * s) { _w.copy(firePos); _w.y += big * 0.7; fx.smoke(_w, { size: big * 1.5, life: 4, rise: 2.6, dark: 0.82 }); } if (Math.random() < dt * 8 * s) fx.embers(firePos, 1, big, 2.2); }
      if (phase === 1) { pt -= dt; body.position.x = Math.sin(pt * 60) * 0.03; if (Math.random() < dt * 10) { _w.set((Math.random() - 0.5) * w, Math.random() * h * 0.5, d / 2).applyMatrix4(group.matrixWorld); fx.dust(_w, 1.2); } if (pt <= 0) { phase = 2; pt = 0; sweep = 0; fx.sound('collapse', center, 1); } }
      else if (phase === 2) { // the tower drops into its own footprint; panels burst as they reach the street
        pt += dt; dv += (style === 'wall' ? 9 : 6.2) * dt; drop += dv * dt; tilt = Math.min(0.10, tilt + dt * 0.035); body.position.set(0, -drop, 0); body.rotation.set(tilt * 0.6 * tiltD, 0, tilt * tiltD); let k = 0; if (inst) for (let i = 0; i < N && k < 7; i++) if (alive[i] && off[i * 8 + 1] + (style === 'tower' ? off[i * 8 + 5] : 0) < drop) { _l.set(off[i * 8], 0, off[i * 8 + 2]).normalize(); _d.copy(_l).transformDirection(group.matrixWorld); if (k < 3 && Math.random() < 0.6) { body.position.y = -off[i * 8 + 1]; chunk(i, 4 + Math.random() * 5, _d, 0); body.position.y = -drop; } else { alive[i] = 0; gone++; setM(i, false); inst.instanceMatrix.needsUpdate = true; } k++; }
        sweep -= dt; if (sweep <= 0) { sweep = 0.07 / Math.max(0.35, fx.scale()); const a = Math.random() * 6.283, r = Math.max(w, d) * 0.55; _w.set(Math.cos(a) * r, 0.5 + Math.random() * 2, Math.sin(a) * r).applyMatrix4(group.matrixWorld); const cs = clamp(Math.max(w, d) * 0.3, 1, 6); fx.cloud(_w, Math.cos(a) * 9, 2.2, Math.sin(a) * 9, cs, 5, base); _w.y += cs * 0.6; fx.cloud(_w, Math.cos(a) * 4, 4.5, Math.sin(a) * 4, cs * 0.9, 5.5, base); }
        if (pile && !pile.visible) { pile.visible = true; } if (pile) { const s = clamp(drop / (h * 0.6), 0.02, 1); pile.scale.set(1, s, 1); } if (drop > roofY + 1) { phase = 3; body.visible = false; if (pile) pile.scale.set(1, 1, 1); done(); } }
    },
    dispose() { fx.dropBreakable(api); if (mesh) mesh.geometry.dispose(); if (inst) inst.dispose(); if (pile) pile.dispose(); group.removeFromParent(); } };
  function done() { fx.collapsedEvent(api); if (onCollapse) { try { onCollapse(api); } catch (e) { console.warn('onCollapse', e); } } }
  let pile = null; if (!solid) { // the rubble heap that stays behind
    const n = style === 'tower' ? 46 : 22; pile = new THREE.InstancedMesh(fx.rubble.mesh.geometry, surfaceMaterial(), n); const top = style === 'tower' ? Math.min(4.5, h * 0.11) : h * 0.16; pile.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); for (let i = 0; i < n; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.5) / n), s = (style === 'tower' ? 1.5 : 0.6) * (0.7 + ((i * 0.618) % 1) * 0.9); _q2.set(((i * 0.37) % 1) - 0.5, ((i * 0.71) % 1) - 0.5, ((i * 0.53) % 1) - 0.5, 0.6).normalize(); _m.compose(_l.set(Math.cos(a) * q * w * 0.55, (1 - q) * top + 0.1, Math.sin(a) * q * (style === 'wall' ? 1.2 : d * 0.55)), _q2, _s.set(s * 1.5, s * 0.8, s)); pile.setMatrixAt(i, _m); const k = 0.35 + ((i * 0.29) % 1) * 0.4; pile.instanceColor.setXYZ(i, base.r * k, base.g * k, base.b * k); } pile.visible = false; pile.userData.matLocked = true; pile.userData.fullCount = n; group.add(pile); }
  target.breakable = api; group.userData.target = target; group.userData.breakable = api; center.set(0, h / 2, 0); return api;
}
