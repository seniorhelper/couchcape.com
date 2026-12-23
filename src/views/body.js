// The body you wear: chest, shoulders, arms, belt and legs of your own hero, seen from your own eyes.
// One skinned mesh (12 bones, written directly, no bone tree), one material, plus the cape. Elbows come from two-bone IK between a
// shoulder estimated from the head and the tracked wrist; the hand's own direction votes on where the elbow goes, which keeps it natural.
import * as THREE from 'three';
import { patchSuit, SKIN_FX } from './suitmat.js';
import { paintSuitAsync, suitTextures, uvIn, BADGE_R } from './suitatlas.js';
import { bodyStyle } from './styles.js';
import { Cape } from './cape.js';

const PI = Math.PI, TAU = PI * 2, L1 = 0.29, L2 = 0.265, TH = 0.43, SH = 0.42;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const spow = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
const pad = (x, y) => { const r = x * x + y * y; if (r >= 1) return 0; const k = 1 - r; return k * k * (3 - 2 * k); };
const B = { torso: 0, hips: 1, armR: 2, foreR: 3, padR: 4, armL: 5, foreL: 6, padL: 7, thR: 8, shR: 9, thL: 10, shL: 11 };

// ------------------------------------------------------------------ mesh builder
class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.si = []; this.sw = []; this.i = []; }
  /** parametric patch. S(u,v,out Vector3). uvf(u,v,out2). skin(u,v,out4 [b0,w0,b1,w1]). out(p) = rough outward direction */
  patch(S, us, vs, uvf, skin, out, ao, wrap) {
    const base = this.p.length / 3, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3(), o = new THREE.Vector3(), t2 = [0, 0], k4 = [0, 1, 0, 0], e = 0.002, U = us.length, Vn = vs.length;
    const wu = (u) => (wrap ? u : clamp(u));
    let flip = 0;
    for (let j = 0; j < Vn; j++) for (let i = 0; i < U; i++) {
      const u = us[i], v = vs[j]; S(u, v, a);
      S(wu(u + e), v, b); S(wu(u - e), v, c); b.sub(c); S(u, clamp(v + e), c); S(u, clamp(v - e), d); c.sub(d); n.crossVectors(b, c);
      if (n.lengthSq() < 1e-16) out(a, n); n.normalize(); if (n.dot(out(a, o)) < 0) { n.negate(); flip--; } else flip++;
      this.p.push(a.x, a.y, a.z); this.n.push(n.x, n.y, n.z); uvf(u, v, t2, a); this.uv.push(t2[0], t2[1]); const s = ao ? ao(a, n, u, v) : 1; this.c.push(s, s, s); skin(u, v, k4, a); this.si.push(k4[0], k4[2], 0, 0); this.sw.push(k4[1], k4[3], 0, 0);
    }
    const f = flip > 0; for (let j = 0; j < Vn - 1; j++) for (let i = 0; i < U - 1; i++) { const q = base + j * U + i, r = q + 1, s = q + U, w = s + 1; if (f) this.i.push(q, r, s, r, w, s); else this.i.push(q, s, r, r, s, w); }
  }
  /** copy everything added since index mark, mirrored in x, onto other bones */
  mirror(vm, im, map) { const V = this.p.length / 3, I = this.i.length, o = V - vm; for (let k = vm; k < V; k++) { this.p.push(-this.p[k * 3], this.p[k * 3 + 1], this.p[k * 3 + 2]); this.n.push(-this.n[k * 3], this.n[k * 3 + 1], this.n[k * 3 + 2]); this.uv.push(this.uv[k * 2], this.uv[k * 2 + 1]); this.c.push(this.c[k * 3], this.c[k * 3 + 1], this.c[k * 3 + 2]); for (let q = 0; q < 4; q++) { this.si.push(map[this.si[k * 4 + q]] ?? this.si[k * 4 + q]); this.sw.push(this.sw[k * 4 + q]); } } for (let k = im; k < I; k += 3) this.i.push(this.i[k] + o, this.i[k + 2] + o, this.i[k + 1] + o); }
  build() { const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.uv, 2)); g.setAttribute('color', F(this.c, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', F(this.sw, 4)); g.setIndex(this.i); return g; }
}
const lin = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const EDGE = [0, 0.018, 0.05, 0.1, 0.22, 0.36, 0.5, 0.64, 0.78, 0.9, 0.95, 0.982, 1]; // samples bunched at the rim give plates a real bevel
const rim = (s, t) => { const e = Math.min(s, 1 - s, t, 1 - t); return e <= 0 ? 0 : e < 0.05 ? Math.sqrt(1 - (1 - e / 0.05) ** 2) : 1; };

// ------------------------------------------------------------------ anatomy
// torso profile: y, half width, front depth, back depth (metres, origin between the shoulders, -Z forward, +X = your right)
const MALE = [[0.075, 0.062, 0.058, 0.064], [0.045, 0.066, 0.062, 0.068], [0.02, 0.092, 0.07, 0.085], [-0.01, 0.142, 0.083, 0.102], [-0.05, 0.176, 0.102, 0.117], [-0.12, 0.184, 0.122, 0.124], [-0.2, 0.176, 0.126, 0.118], [-0.27, 0.16, 0.112, 0.106], [-0.36, 0.142, 0.1, 0.094], [-0.44, 0.137, 0.098, 0.09], [-0.52, 0.15, 0.104, 0.108], [-0.6, 0.148, 0.098, 0.112], [-0.66, 0.1, 0.082, 0.09], [-0.69, 0.02, 0.03, 0.03]];
const FEM = [[0.075, 0.054, 0.05, 0.056], [0.045, 0.057, 0.054, 0.06], [0.02, 0.08, 0.062, 0.076], [-0.01, 0.128, 0.076, 0.092], [-0.05, 0.158, 0.092, 0.105], [-0.12, 0.158, 0.106, 0.108], [-0.2, 0.146, 0.104, 0.1], [-0.27, 0.13, 0.092, 0.09], [-0.36, 0.114, 0.082, 0.08], [-0.44, 0.122, 0.086, 0.084], [-0.52, 0.152, 0.1, 0.11], [-0.6, 0.158, 0.098, 0.116], [-0.66, 0.108, 0.082, 0.09], [-0.69, 0.02, 0.03, 0.03]];
function prof(T, y, c) { let i = 0; while (i < T.length - 2 && y < T[i + 1][0]) i++; const a = T[Math.max(0, i - 1)], b = T[i], d = T[i + 1], e = T[Math.min(T.length - 1, i + 2)], t = clamp((b[0] - y) / (b[0] - d[0])); return b[c] + (d[c] - b[c]) * t * t * (3 - 2 * t) * 0.35 + (d[c] - b[c]) * t * 0.65 + 0 * (a[c] + e[c]); }
const Y0 = 0.075, YH = 0.765, vy = (y) => (Y0 - y) / YH;
function torso(S, smooth) {
  const T = S.f ? FEM : MALE, m = S.m, w = S.w;
  return (u, v, o) => {
    const y = Y0 - YH * v, a = u * TAU, sn = Math.sin(a), cs = Math.cos(a), upper = ss(-0.42, -0.1, y), wd = prof(T, y, 1) * lerp(1, w, 0.35 + 0.65 * upper) * (y > 0.03 ? 1 : 1), back = cs > 0, dp = prof(T, y, back ? 3 : 2) * lerp(1, w, 0.7);
    const n = 2.35, x = wd * spow(sn, 2 / n), z = (back ? 1 : -1) * dp * Math.pow(Math.abs(cs), 2 / n), ax = Math.abs(x);
    let d = 0; const F = back ? 0 : Math.pow(-cs, 0.35);
    if (!back) {
      if (S.f) d += 0.036 * pad((ax - 0.07) / 0.074, (y + 0.172) / 0.082) * F; else d += 0.0185 * m * (0.35 * pad((ax - 0.082 * w) / (0.096 * w), (y + 0.158) / 0.092) + 0.65 * pad((ax - 0.08 * w) / (0.086 * w), (y + 0.165) / 0.076)) * F;
      if (!smooth) {
        d -= 0.0065 * m * Math.exp(-((ax / 0.011) ** 2)) * ss(-0.5, -0.24, y) * ss(-0.05, -0.1, y);
        for (let k = 0; k < 4; k++) d += 0.0062 * m * pad((ax - 0.033) / 0.032, (y + 0.296 + k * 0.055) / 0.029) * F;
        for (let k = 0; k < 4; k++) d += 0.0045 * m * pad((ax - 0.118 * w + k * 0.006) / 0.03, (y + 0.235 + k * 0.038 + (ax - 0.11) * 0.5) / 0.018);
      }
    } else { d += 0.012 * m * pad((ax - 0.1 * w) / 0.09, (y + 0.2) / 0.15) + 0.009 * m * pad((ax - 0.07) / 0.07, (y + 0.06) / 0.05); d -= 0.006 * Math.exp(-((ax / 0.014) ** 2)) * ss(-0.55, -0.4, y); }
    const r = Math.hypot(sn, cs); o.set(x + sn / r * d, y, z - (-cs) / r * d * (back ? -1 : 1) * (back ? 1 : 1)); if (back) o.z = z + cs * d;
    return o;
  };
}
// arm along -Z from the shoulder (d = 0) through the elbow (d = L1) to under the bracer. +Y = outside of the arm (elbow point), -Y = biceps
const A0 = -0.062, AH = 0.56;
const ARM = [[-0.062, 0.004], [-0.052, 0.03], [-0.03, 0.05], [0, 0.0605], [0.04, 0.062], [0.085, 0.054], [0.13, 0.0475], [0.18, 0.0465], [0.235, 0.041], [0.285, 0.0385], [0.32, 0.0415], [0.345, 0.041], [0.362, 0.036], [0.385, 0.024], [0.498, 0.016]];
const interp = (T, d) => { let i = 0; while (i < T.length - 2 && d > T[i + 1][0]) i++; const a = T[i], b = T[i + 1], t = clamp((d - a[0]) / (b[0] - a[0])); return lerp(a[1], b[1], t * 0.6 + t * t * (3 - 2 * t) * 0.4); };
function arm(S) {
  const m = S.m, bulk = S.f ? 0.82 + 0.1 * m : 0.86 + 0.16 * m;
  return (u, v, o) => {
    const d = A0 + AH * v, a = u * TAU, c = Math.cos(a), s = Math.sin(a); let r = interp(ARM, d) * lerp(1, bulk, ss(-0.05, 0.02, d) * (1 - 0.7 * ss(0.34, 0.37, d)));
    const inn = Math.max(0, -c), outr = Math.max(0, c);
    r += m * 0.0125 * inn * pad(0, (d - 0.17) / 0.085);                                   // biceps
    r += m * 0.0095 * (pad((Math.abs(s) - 0.55) / 0.5, (d - 0.135) / 0.095) * outr);       // triceps, two heads
    r += m * 0.007 * pad((c - 0.1) / 0.8, (d - 0.03) / 0.07);                               // deltoid
    r -= m * 0.0045 * Math.exp(-(((d - 0.095 - 0.02 * outr) / 0.016) ** 2));              // the cut under the deltoid
    r += 0.006 * Math.pow(outr, 4) * pad(0, (d - L1) / 0.04) + m * 0.006 * pad((Math.abs(s) - 0.8) / 0.6, (d - 0.328) / 0.034); // elbow point, forearm belly
    o.set(s * r * 0.95, c * r * 1.04, -d); return o;
  };
}
const LEG = [[-0.085, 0.004], [-0.075, 0.042], [-0.05, 0.075], [-0.015, 0.091], [0.06, 0.091], [0.16, 0.084], [0.28, 0.069], [0.38, 0.057], [0.43, 0.055], [0.48, 0.053], [0.56, 0.058], [0.64, 0.055], [0.74, 0.041], [0.82, 0.037], [0.85, 0.04]];
function leg(S) { const k = S.f ? 0.92 : 0.9 + 0.12 * S.m; return (u, v, o) => { const d = -0.085 + 0.935 * v, a = u * TAU, c = Math.cos(a), s = Math.sin(a); let r = interp(LEG, d) * (d < 0.5 ? k : lerp(k, 1, 0.5)); r += 0.008 * S.m * pad((Math.abs(s) - 0.6) / 0.6, (d - 0.3) / 0.1) * Math.max(0, c) + 0.006 * Math.pow(Math.max(0, c), 3) * pad(0, (d - 0.43) / 0.05) + 0.01 * S.m * Math.max(0, -c) * pad(0, (d - 0.57) / 0.1); if (d > 0.505 && d < 0.56) r += 0.006 * ss(0.505, 0.512, d); else if (d >= 0.56) r += 0.0055; o.set(s * r * 0.97, c * r, -d); return o; }; }

function buildGeometry(S) {
  const G = new Geo(), V3 = THREE.Vector3, slime = S.pattern === 'slime', T = torso(S), Tm = torso(S, true), one = (b) => (u, v, k) => { k[0] = b; k[1] = 1; k[2] = 0; k[3] = 0; };
  const hipW = (y) => ss(-0.36, -0.5, y);
  const tSkin = (u, v, k, p) => { const h = hipW(p.y); k[0] = 0; k[1] = 1 - h; k[2] = 1; k[3] = h; };
  const radial = (p, o) => o.set(p.x, 0, p.z);
  const tAO = (p) => { const ax = Math.abs(p.x), f = p.z < 0 ? 1 : 0; let a = 1; a -= 0.38 * f * pad((ax - 0.075) / 0.1, (p.y + 0.262) / 0.032); a -= 0.45 * pad((ax - 0.185 * S.w) / 0.05, (p.y + 0.15) / 0.12); a -= 0.3 * pad(0, (p.y + 0.525) / 0.03); a -= 0.25 * ss(0.03, 0.07, p.y); return clamp(a, 0.35, 1); };
  // ---- torso
  G.patch(T, lin(0, 1, 60), lin(0, 1, 52), (u, v, o) => uvIn('torso', 1 - Math.abs(1 - 2 * u), v, o), tSkin, radial, tAO, true);
  // inside of the collar: dark cloth cone, so looking straight down never shows a hole
  G.patch((u, v, o) => { T(u, 0.012, o); const k = 1 - v * 0.96; o.x *= k * 0.97; o.z *= k * 0.97; o.y = 0.066 - 0.03 * ss(0, 0.5, v); return o; }, lin(0, 1, 20), [0, 0.35, 0.7, 1], (u, v, o) => uvIn('dark', u, v, o), one(0), (p, o) => o.set(0, 1, 0), (p, n, u, v) => 0.75 - 0.45 * v, true);
  const nrm = new V3(), q1 = new V3(), q2 = new V3(), q3 = new V3();
  const normalAt = (F, u, v, o) => { const e = 0.004; F(u + e, v, q1); F(u - e, v, q2); q1.sub(q2); F(u, clamp(v + e), q2); F(u, clamp(v - e), q3); q2.sub(q3); o.crossVectors(q1, q2).normalize(); F(u, v, q3); if (o.x * q3.x + o.z * q3.z < 0) o.negate(); return o; };
  /** armour shell hugging a surface: (s,t) in 0..1 mapped by m to (u,v) of F, lifted along the normal with a rounded rim */
  const shell = (F, m, lift, tile, skin, ao, es = EDGE, et = EDGE, seat = -0.004) => { const uv = [0, 0]; G.patch((s, t, o) => { m(s, t, uv); normalAt(F, uv[0], uv[1], nrm); F(uv[0], uv[1], o); return o.addScaledVector(nrm, seat + (lift - seat) * rim(s, t)); }, es, et, (s, t, o) => uvIn(tile, s, t, o), skin, (p, o) => o.set(p.x, 0, p.z), ao); };
  // ---- belt with buckle
  G.patch((u, v, o) => { const y = -0.478 - 0.05 * v, dip = 0.018 * ss(0.32, 0.5, 0.5 - Math.abs(u - 0.5)); T(u, vy(y - dip), o); const l = 0.008 * rim(0.5, v); normalAt(T, u, vy(y - dip), nrm); return o.addScaledVector(nrm, l - 0.001); }, lin(0, 1, 60), [0, 0.03, 0.08, 0.3, 0.7, 0.92, 0.97, 1], (u, v, o) => uvIn('belt', 1 - Math.abs(1 - 2 * u), v, o), tSkin, radial, null, true);
  if (!slime) shell(T, (s, t, o) => { o[0] = 0.5 + (s - 0.5) * 0.115 * (1 - 0.35 * Math.abs(t - 0.5) * 2); o[1] = vy(-0.49 - t * 0.062); }, 0.017, 'plate', tSkin);
  // ---- pec armour (men with metal suits), chest badge
  if (!slime && !S.f && S.metal > 0.35 && S.pads !== 'champ') { const vm = G.p.length / 3, im = G.i.length; shell(Tm, (s, t, o) => { o[0] = 0.478 - 0.15 * s; o[1] = vy(-0.085 - 0.035 * s - t * (0.145 - 0.05 * s)); }, S.f ? 0.009 : 0.0075, 'plate', one(0)); G.mirror(vm, im, {}); }
  {
    const fn = BADGE_R[S.badge] || BADGE_R.circle, R = S.id === 'zman' ? 0.078 : S.f ? 0.05 : 0.06, cy = S.id === 'zman' ? -0.152 : S.f ? -0.098 : -0.135, rr = [0, 0.2, 0.4, 0.6, 0.75, 0.84, 0.88, 0.94, 0.975, 1], fr = new V3();
    const zAt = (x, y) => { let a = 0.25, b = 0.5; const ax = Math.abs(x); for (let i = 0; i < 22; i++) { const c = (a + b) / 2; Tm(c, vy(y), fr); if (Math.abs(fr.x) > ax) a = c; else b = c; } return fr.z; };
    const top = zAt(0, cy), gap = (Math.min(zAt(R * 0.7, cy), zAt(R * 0.7, cy - R * 0.5)) - top) * -1; const lift = clamp(gap * 0.6 + 0.003, 0.006, 0.0105);
    // sits on the breastbone: blends between the chest curve and its own gentle dome, so pecs never poke through
    G.patch((u, v, o) => { const a = u * TAU, r = fn(a) * v * R, x = Math.cos(a) * r, y = Math.sin(a) * r, e = v > 0.97 ? 1 - (v - 0.97) / 0.03 : 1, z = zAt(x, cy - y); return o.set(x, cy - y, lerp(z, Math.min(z, top - gap * 0.5), 0.3 * (1 - v * v)) - lift * (0.1 + 0.9 * Math.sqrt(clamp(e)))); }, lin(0, 1, 60), rr, (u, v, o) => { const a = u * TAU, r = fn(a) * v / 1.06; uvIn('badge', 0.5 - Math.cos(a) * r * 0.5, 0.5 + Math.sin(a) * r * 0.5, o); }, one(0), (p, o) => o.set(0, 0, -1), null, true);
  }
  // ---- cowl: the rolled neck of the cape, with two metal clasps
  if (S.cape) {
    const cen = (t, o) => { const u = lerp(0.41, -0.41, t); Tm((u + 1) % 1, vy(0.002 - 0.045 * Math.pow(Math.abs(t - 0.5) * 2, 3)), o); const k = Math.hypot(o.x, o.z); o.x += o.x / k * 0.013; o.z += o.z / k * 0.013; return o; }, c0 = new V3(), c1 = new V3(), tg = new V3(), sd = new V3(), up = new V3();
    G.patch((u, v, o) => { cen(v, c0); cen(clamp(v + 0.01), c1); tg.copy(c1); cen(clamp(v - 0.01), c1); tg.sub(c1).normalize(); sd.set(c0.x, 0, c0.z).normalize(); up.crossVectors(tg, sd).normalize(); const a = u * TAU, f = 1 + 0.13 * Math.sin(a * 3 + v * 26) + 0.08 * Math.sin(a * 5 - v * 41), r = lerp(0.009, 0.024, Math.sin(v * PI)) * f; return o.copy(c0).addScaledVector(sd, Math.cos(a) * r * 0.8).addScaledVector(up, Math.sin(a) * r); }, lin(0, 1, 12), lin(0, 1, 48), (u, v, o) => uvIn('cloth', u, v, o), one(0), (p, o) => { let bd = 9; for (let i = 0; i <= 24; i++) { cen(i / 24, c0); const d = c0.distanceToSquared(p); if (d < bd) { bd = d; c1.copy(c0); } } return o.copy(p).sub(c1); }, (p, n, u) => 0.72 + 0.28 * Math.max(0, n.y), true);
    const vm = G.p.length / 3, im = G.i.length; cen(0, c0); const cc = c0.clone(), dn = new V3(cc.x * 0.5, 0.15, cc.z).normalize(), dx = new V3(0, 1, 0).cross(dn).normalize(), dy = dn.clone().cross(dx), pr = [[0, 0.0115], [0.35, 0.0115], [0.5, 0.0085], [0.62, 0.0085], [0.72, 0.012], [0.88, 0.0112], [1, 0.0]];
    G.patch((u, v, o) => { const i = Math.min(pr.length - 1, Math.round(v * (pr.length - 1))), a = u * TAU, r = pr[i][0] * 0.024; return o.copy(cc).addScaledVector(dn, pr[i][1] + 0.005).addScaledVector(dx, Math.cos(a) * r).addScaledVector(dy, Math.sin(a) * r); }, lin(0, 1, 24), lin(0, 1, 6), (u, v, o) => uvIn('metal', 0.5 + 0.4 * v * Math.cos(u * TAU), 0.5 + 0.4 * v * Math.sin(u * TAU), o), one(0), (p, o) => o.copy(dn), null, true); G.mirror(vm, im, {});
  }
  // ---- right arm, then mirrored
  {
    const vm = G.p.length / 3, im = G.i.length, A = arm(S);
    G.patch(A, lin(0, 1, 28), lin(0, 1, 44), (u, v, o) => uvIn('arm', 1 - Math.abs(1 - 2 * u), v, o), (u, v, k, p) => { const w = ss(-0.045, 0.045, -p.z - L1); k[0] = B.armR; k[1] = 1 - w; k[2] = B.foreR; k[3] = w; }, (p, o) => o.set(p.x, p.y, p.z > 0.03 ? p.z : 0), (p) => clamp(1 - 0.4 * pad(0, (-p.z + 0.03) / 0.05) - 0.3 * ss(0.42, 0.49, -p.z), 0.4, 1), true);
    // pauldrons live on their own bone: +Y up and out, -Z down the arm
    const dome = (rx, ry, rz, a0, a1, b0, b1, y0, tile, curl = 0) => G.patch((s, t, o) => { const a = lerp(a0, a1, s), b = lerp(b0, b1, t), k = rim(s, t), f = 0.93 + 0.07 * k; o.set(Math.sin(a) * rx * f, y0 + Math.cos(a) * Math.cos(b) * ry * f - 0.006 * (1 - k), -Math.sin(b) * rz); if (curl) { const c = ss(0.72, 1, t) * curl; o.y += c; } return o; }, EDGE, EDGE, (s, t, o) => uvIn(tile, s, t, o), one(B.padR), (p, o) => o.set(p.x, p.y - y0 + 0.01, p.z), (p, n, s, t) => 0.8 + 0.2 * rim(s, t));
    const k = (S.f ? 0.98 : 1.0 + 0.13 * S.m);
    if (S.pads === 'champ') { dome(0.083 * k, 0.074 * k, 0.1 * k, -1.35, 1.35, -0.95, 0.62, 0.002, 'plate', 0.006); dome(0.0765 * k, 0.066 * k, 0.1 * k, -1.3, 1.3, 0.42, 0.98, 0.0, 'plate2'); dome(0.071 * k, 0.062 * k, 0.108 * k, -1.2, 1.2, 0.82, 1.22, 0.0, 'plate'); }
    else if (S.pads === 'layer') { dome(0.077 * k, 0.07 * k, 0.09 * k, -1.2, 1.2, -0.85, 0.5, 0.002, 'plate', 0.004); dome(0.071 * k, 0.063 * k, 0.094 * k, -1.12, 1.12, 0.34, 0.95, 0.0, 'plate2'); }
    else if (S.pads === 'round') { dome(0.079 * k, 0.074 * k, 0.088 * k, -1.35, 1.35, -1.05, 0.95, 0.0, 'plate'); }
    else if (S.pads === 'spike') { for (let q = 0; q < 3; q++) dome((0.08 - q * 0.004) * k, (0.078 - q * 0.007) * k, 0.094 * k, -1.05 + q * 0.12, 1.05 - q * 0.12, -0.9 + q * 0.62, -0.05 + q * 0.62, 0.002, q & 1 ? 'plate2' : 'plate', 0.02 - q * 0.004); }
    else for (const [x, z, r] of [[0, -0.01, 0.05], [0.03, 0.03, 0.03], [-0.035, -0.035, 0.026], [0.015, -0.06, 0.02]]) G.patch((u, v, o) => o.set(x + Math.sin(v * PI) * Math.cos(u * TAU) * r, 0.034 + Math.cos(v * PI) * r * 0.85, z + Math.sin(v * PI) * Math.sin(u * TAU) * r), lin(0, 1, 16), lin(0, 1, 10), (u, v, o) => uvIn('plate', u, v, o), one(B.padR), (p, o) => o.set(p.x - x, p.y - 0.034, p.z - z), null, true);
    G.mirror(vm, im, { [B.armR]: B.armL, [B.foreR]: B.foreL, [B.padR]: B.padL });
  }
  // ---- right leg, boot and knee plate, then mirrored
  {
    const vm = G.p.length / 3, im = G.i.length, Lg = leg(S), ls = (u, v, k, p) => { const w = ss(-0.05, 0.05, -p.z - TH); k[0] = B.thR; k[1] = 1 - w; k[2] = B.shR; k[3] = w; };
    G.patch(Lg, lin(0, 1, 24), lin(0, 1, 44), (u, v, o) => uvIn('leg', 1 - Math.abs(1 - 2 * u), v * 0.9, o), ls, (p, o) => o.set(p.x, p.y, p.z > 0.03 ? p.z : 0), (p) => clamp(1 - 0.5 * ss(0.05, -0.02, -p.z), 0.4, 1), true);
    // boot foot: heel to toe along +Y, sole toward -Z
    G.patch((u, v, o) => { const y = lerp(-0.062, 0.2, v), a = u * TAU, e = Math.sin(Math.min(1, Math.max(0.0, v)) * PI), w = 0.043 * Math.pow(e, 0.42) * (0.86 + 0.24 * ss(0.45, 0.78, v)), h = lerp(0.075, 0.03, ss(0.25, 0.85, v)) * Math.pow(e, 0.4), c = Math.cos(a); return o.set(Math.sin(a) * w, y, -0.895 + (c > 0 ? c * h : c * 0.022 * Math.pow(e, 0.3))); }, lin(0, 1, 20), lin(0, 1, 18), (u, v, o) => uvIn('leg', 0.35 + 0.6 * Math.abs(1 - 2 * v), Math.cos(u * TAU) < -0.25 ? 0.985 : 0.9 + 0.05 * v, o), one(B.shR), (p, o) => o.set(p.x, 0, p.z + 0.895), null, true);
    if (!slime) G.patch((s, t, o) => { const a = lerp(-0.95, 0.95, s), d = lerp(TH - 0.062, TH + 0.055, t), k = rim(s, t), r = 0.058 * (S.f ? 0.95 : 0.93 + 0.09 * S.m) + 0.015 * k * (0.75 + 0.25 * Math.sin(t * PI)); return o.set(Math.sin(a) * r, Math.cos(a) * r, -d); }, EDGE, EDGE, (s, t, o) => uvIn('plate', s, t, o), (u, v, k) => { k[0] = B.thR; k[1] = 0.5; k[2] = B.shR; k[3] = 0.5; }, (p, o) => o.set(p.x, p.y, 0));
    G.mirror(vm, im, { [B.thR]: B.thL, [B.shR]: B.shL });
  }
  return G.build();
}

// ------------------------------------------------------------------ runtime
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _m = new THREE.Matrix4(), _wm = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _wind = new THREE.Vector3();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** bone matrix: origin o, -Z along dir, +Y as close to ref as possible, optional scale */
function boneTo(M, o, dir, ref, sx = 1, sy = 1, sz = 1) { _z.copy(dir).negate().normalize(); _y.copy(ref).addScaledVector(_z, -ref.dot(_z)); if (_y.lengthSq() < 1e-8) _y.set(0, 1, 0).addScaledVector(_z, -_z.y); _y.normalize(); _x.crossVectors(_y, _z); M.makeBasis(_x.multiplyScalar(sx), _y.multiplyScalar(sy), _z.multiplyScalar(sz)).setPosition(o); return M; }

const NS = 26;
// painting the suit costs time once per hero: headsets get a smaller sheet (the shader adds the fine weave and stitches anyway)
const ATLAS = /Android/i.test(navigator.userAgent) ? 1024 : 1536;
export class HeroBody {
  constructor(seat, scene) {
    this.seat = seat; this.scene = scene; this.group = new THREE.Group(); this.group.name = 'heroBody'; seat.add(this.group); this.group.visible = false;
    this.bones = Array.from({ length: 12 }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; });
    const inv = this.bones.map(() => new THREE.Matrix4()); for (const i of [B.foreR, B.foreL]) inv[i].makeTranslation(0, 0, L1); for (const i of [B.shR, B.shL]) inv[i].makeTranslation(0, 0, TH);
    this.skel = new THREE.Skeleton(this.bones, inv); this.T = new THREE.Matrix4(); this.Tq = new THREE.Quaternion(); this.yaw = null; this.lean = 0.14; this.bank = 0; this.fly = 0; this.breath = 0;
    this.elbow = [new THREE.Vector3(), new THREE.Vector3()]; this.pole = [new THREE.Vector3(-1, -1, 0), new THREE.Vector3(1, -1, 0)]; this.mesh = null; this.cape = null; this.id = null; this.emit = [0, 0];
    // wind streaks: soft ribbons that slide past the arms at speed
    const g = new THREE.BufferGeometry(); this.sp = new Float32Array(NS * 12); this.sc = new Float32Array(NS * 16); this.spa = new THREE.BufferAttribute(this.sp, 3).setUsage(THREE.DynamicDrawUsage); this.sca = new THREE.BufferAttribute(this.sc, 4).setUsage(THREE.DynamicDrawUsage); const ix = []; for (let i = 0; i < NS; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    g.setAttribute('position', this.spa); g.setAttribute('color', this.sca); g.setIndex(ix); this.streak = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false })); this.streak.frustumCulled = false; this.streak.renderOrder = 5; this.streak.visible = false; this.group.add(this.streak);
    this.sx = new Float32Array(NS * 3); this.sl = new Float32Array(NS).fill(0);
    this.sun = null;
  }
  /** start painting a hero's suit before it is needed (hero select, the moment you look at someone) */
  prepare(id) {
    if (this.job && this.job.id === id) return this.job; if (this.id === id && this.mesh) return null;
    const S = bodyStyle(id), job = this.job = { id, S, px: null, geo: null }; paintSuitAsync(S, ATLAS).then((px) => { job.px = px; if (this.id === id && !this.mesh) this.dress(job); }).catch((e) => console.warn('suit paint', e)); return job;
  }
  /** one small step per frame while you are still choosing: sew the painted suit, send its pictures to the graphics chip, compile its shaders. true = all ready */
  // (leaving the hero stage turns the sun's shadow off, which gives every material a new shader: those are compiled here too)
  warm(id, renderer, camera, gfx) {
    if (this.id === id && this.mesh) { const a = this.atlas, k = this.warmed || 0; if (k > 3) return true; this.warmed = k + 1; if (k < 3) renderer.initTexture(k === 0 ? a.map : k === 1 ? a.normalMap : a.ormMap); else { const v = this.group.visible, st = gfx && gfx.setHeroStageVisible; this.group.visible = true; if (st) st(false); renderer.compile(this.sceneWarm ? this.group : this.scene, camera, this.scene); if (st) st(true); this.group.visible = v; this.sceneWarm = true; } return false; }
    const job = this.job; if (!job || job.id !== id) { this.prepare(id); return false; } if (!job.px) return false; this.strip(); this.id = id; this.dress(job); return false;
  }
  /** the suit appears as soon as it is painted; nothing here waits for it */
  setHero(id) {
    if (this.id === id && (this.mesh || (this.job && this.job.id === id))) return; this.strip(); this.id = id; const job = this.prepare(id); if (job.px) this.dress(job);
  }
  strip() {
    if (this.mesh) { this.group.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.atlas.dispose(); this.mesh = null; } if (this.cape) { this.cape.dispose(); this.cape = null; }
  }
  setCape(css) { this.capeHex = css ? new THREE.Color(css).getHex() : null; if (this.S && this.cape) { this.cape.dispose(); this.cape = null; this.hangCape(); } }
  hangCape() { let S = this.S; if (!S.cape) return; if (this.capeHex) S = { ...S, cape: [this.capeHex, S.cape[0]], cape2: 0xfff1c0 }; this.cape = new Cape(S); this.group.add(this.cape.mesh); this.scene.add(this.cape.shadow); }
  dress(job) {
    const id = job.id, S = this.S = job.S; if (this.job === job) this.job = null;
    this.strip();
    const fx = SKIN_FX[id] || 'none', slime = fx === 'slime'; this.atlas = suitTextures(job.px);
    const m = new THREE.MeshStandardMaterial({ map: this.atlas.map, normalMap: this.atlas.normalMap, roughnessMap: this.atlas.ormMap, metalnessMap: this.atlas.ormMap, roughness: 1, metalness: 1, vertexColors: true, envMapIntensity: slime ? 1.3 : 1.05 });
    patchSuit(m, { kind: 'atlas', fx, bump: slime ? 0 : 0.00026, wear: 0.6, rim: S.glow, rimK: 0.13, glow: S.glow });
    this.mesh = new THREE.SkinnedMesh(buildGeometry(S), m); this.mesh.bindMode = THREE.DetachedBindMode; this.mesh.bind(this.skel, new THREE.Matrix4()); this.mesh.frustumCulled = false; this.mesh.name = 'heroSuit'; this.mesh.renderOrder = slime ? 1 : 0; this.group.add(this.mesh);
    this.hangCape(); this.yaw = null; this.warmed = 0;
    this.shoulder = 0.176 * S.w * (S.f ? 0.9 : 1); this.stretch = id === 'boing' ? 1.9 : id === 'gloop' ? 1.6 : 1.14;
  }
  setVisible(v) { this.group.visible = v; if (!v && this.cape) { this.cape.shadow.visible = false; this.cape.fresh = true; } if (!v) this.yaw = null; }
  /** env: { camera, hands (HeroHands), flight, calm, groundY (world) or null, t } */
  update(dt, env) {
    if (!this.mesh) return; const { camera, hands: hh, flight, t, calm } = env, S = this.S, flat = hh.mode === 'flat', g = this.bones;
    camera.updateMatrix(); const speed = flight ? flight.speed || 0 : 0, fk = clamp(speed / 11), ke = Math.min(1, dt * 2.6); this.fly += (fk - this.fly) * ke;
    // ---- torso: hangs under the head, turns lazily, leans back in the recliner and forward in flight
    _e.setFromQuaternion(camera.quaternion, 'YXZ'); const hy = _e.y, bias = flight ? flight.yawBias || 0 : 0; let off = wrap(hy - bias), want = bias + clamp(off * 0.3, -0.5, 0.5); const over = Math.abs(off) - 1.0; if (over > 0) want = bias + Math.sign(off) * (0.3 + over); // big turns bring the body along
    if (this.yaw === null) this.yaw = want; this.yaw += wrap(want - this.yaw) * Math.min(1, dt * 3.2);
    this.lean += (lerp(0.15, -0.5, this.fly) - this.lean) * ke; this.bank += (clamp(-(flight ? flight.turnVel || 0 : 0) * 0.35, -0.35, 0.35) - this.bank) * ke;
    _q.setFromEuler(_e.set(0, this.yaw, 0)); if (flat) _p.set(0, -0.225, 0.115).applyQuaternion(_q); else { _p.set(0, -0.07, 0.09).applyQuaternion(camera.quaternion); _v.set(0, -0.155, 0.03).applyQuaternion(_q); _p.add(_v); }
    _p.add(camera.position); this.breath = Math.sin(t * 1.35); this.Tq.setFromEuler(_e.set(this.lean + this.breath * 0.006, this.yaw, this.bank)); const T = this.T.compose(_p, this.Tq, _v.set(1, 1, 1 + this.breath * 0.006));
    g[B.torso].matrixWorld.copy(T); _m.makeRotationX(0.1 - 0.12 * this.fly + this.breath * 0.004).setPosition(0, -0.4, 0); _m.multiply(_wm.makeTranslation(0, 0.4, 0)); g[B.hips].matrixWorld.multiplyMatrices(T, _m);
    // ---- legs: relaxed forward when sitting, swept back when flying
    for (let s = 0; s < 2; s++) { const R = s === 1, sg = R ? 1 : -1, f = this.fly, th = lerp(R ? 1.2 : 1.02, R ? -0.02 : -0.2, f) + Math.sin(t * 0.9 + s * 2) * 0.03, kn = lerp(R ? 1.28 : 1.12, R ? 0.55 : 0.22, f) + Math.sin(t * 1.1 + s * 1.4) * 0.04; const iT = R ? B.thR : B.thL, iS = R ? B.shR : B.shL;
      _wm.makeRotationFromEuler(_e.set(th - PI / 2, 0, 0)); _q.setFromRotationMatrix(_wm); _q2.setFromEuler(_e.set(0, -sg * lerp(0.13, 0.03, f), 0)); _q2.multiply(_q); _wm.makeRotationFromQuaternion(_q2).setPosition(sg * 0.086, -0.585, -0.004); g[iT].matrixWorld.multiplyMatrices(g[B.hips].matrixWorld, _wm);
      _wm.makeRotationX(-kn).setPosition(0, 0, -TH); g[iS].matrixWorld.multiplyMatrices(g[iT].matrixWorld, _wm); }
    // ---- arms
    if (flat) _inv.copy(camera.matrix).invert();
    for (let s = 0; s < 2; s++) this.arm(s, dt, hh, flat, camera, T);
    // ---- cape
    _wind.set(0, 0, 0); if (flight && flight.vel) { _wind.copy(flight.vel).multiplyScalar(-1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -(flight.rig ? flight.rig.rotation.y : 0)); } if (_wind.lengthSq() > 225) _wind.setLength(15);
    if (this.cape) { const br = 0.25 + 0.2 * Math.sin(t * 0.37); _v.copy(_wind); _v.z += br; this.cape.update(dt, T, S.w, _v, flight ? flight.turnVel || 0 : 0, calm); this.castShadow(env.groundY); }
    this.wind(dt, speed, calm);
    this.smoulder(dt, hh, calm);
    this.mesh.material.userData.suit.uGlowK.value = 0.55 + 0.35 * Math.max(hh.sides[0].charge, hh.sides[1].charge) + 0.15 * Math.sin(t * 1.7) * (calm ? 0 : 1);
  }
  arm(s, dt, hh, flat, camera, T) {
    const S = this.S, sg = s ? 1 : -1, sd = hh.sides[s], g = this.bones, iU = s ? B.armR : B.armL, iF = s ? B.foreR : B.foreL, iP = s ? B.padR : B.padL;
    // where this hand rests when the cameras lose it: on the armrest, palm down
    _q.setFromEuler(_e.set(-0.06, sg * 0.16, -sg * 0.28)); _q2.setFromEuler(_e.set(0, this.yaw, 0)); _q2.multiply(_q); _v.set(sg * 0.265 * S.w, -0.335, -0.27).applyEuler(_e.set(0, this.yaw, 0)); _v.add(_a.setFromMatrixPosition(T)); sd.rest.compose(_v, _q2, _b.set(1, 1, 1));
    if (sd.on) _wm.copy(sd.mw[0]); else _wm.copy(sd.rest); if (flat && sd.on) _wm.premultiply(camera.matrix);
    const W = _w.setFromMatrixPosition(_wm), sh = _a.set(sg * this.shoulder, -0.062, 0.004).applyMatrix4(T);
    _d.copy(W).sub(sh); let d = _d.length(); sh.addScaledVector(_d, 0.05 * ss(0.3, 0.6, d) / Math.max(d, 0.01)); _d.copy(W).sub(sh); d = Math.max(0.09, _d.length()); _d.divideScalar(d);
    const L = L1 + L2; let k = Math.max(1, d / (L * 0.995)); if (k > this.stretch) { sh.addScaledVector(_d, d - L * 0.995 * this.stretch); k = this.stretch; d = L * 0.995 * k; } const l1 = L1 * k, l2 = L2 * k;
    // elbow direction: down and out by default, pulled toward where the back of the hand's own forearm would be
    _v.set(sg * (0.62 + 0.5 * clamp((W.y - sh.y) * 2)), -0.9, 0.32).applyQuaternion(this.Tq); _b.setFromMatrixColumn(_wm, 2).multiplyScalar(l2).add(W).sub(sh); _b.addScaledVector(_d, -_b.dot(_d)); const bl = _b.length(); if (bl > 0.02) _v.normalize().addScaledVector(_b, 0.75 * clamp(bl / 0.15) / bl); _v.addScaledVector(_d, -_v.dot(_d)).normalize();
    const pl = this.pole[s]; pl.lerp(_v, Math.min(1, dt * 11)); pl.addScaledVector(_d, -pl.dot(_d)); if (pl.lengthSq() < 1e-5) pl.copy(_v); _b.copy(pl).normalize();
    const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sa = Math.sqrt(1 - ca * ca), el = this.elbow[s].copy(sh).addScaledVector(_d, ca * l1).addScaledVector(_b, sa * l1);
    const thin = 1 / Math.sqrt(k); _p.copy(el).sub(sh); boneTo(g[iU].matrixWorld, sh, _p, _b, thin, thin, k); // pole = outside of the elbow, so both arm bones share one hinge
    _v.copy(W).sub(el); boneTo(g[iF].matrixWorld, el, _v, _b, thin, thin, k);
    // pauldron: halfway between "down the side of the chest" and the upper arm, always on top
    _p.normalize(); _v.set(sg * 0.75, -0.66, 0).applyQuaternion(this.Tq).lerp(_p, 0.5); _d.set(sg * 0.55, 0.85, 0).applyQuaternion(this.Tq); boneTo(g[iP].matrixWorld, sh, _v, _d);
    // bracer: forearm direction, roll from the real wrist (partly unwound near the elbow by the cloth under it)
    if (sd.on) { const bk = clamp(0.94 + 0.13 * S.m, 0.98, 1.2) * thin; _d.setFromMatrixColumn(_wm, 1); _v.copy(W).sub(el); boneTo(sd.mw[25], W, _v, _d, bk, bk, k); if (flat) sd.mw[25].premultiply(_inv); }
  }
  castShadow(gy) {
    const m = this.cape.shadow; if (gy === null || gy === undefined) { m.visible = false; return; }
    if (!this.sun || !this.sun.parent) { this.sun = null; let best = -1; this.scene.traverse((o) => { if (o.isDirectionalLight && o.visible && o.intensity > best) { best = o.intensity; this.sun = o; } }); }
    const h = this.seat.getWorldPosition(_v).y - gy; if (!this.sun || h > 14 || h < 0.2) { m.visible = false; return; }
    _d.copy(this.sun.position).sub(this.sun.target.position); if (_d.y < 0.1) _d.y = 0.1; _d.normalize(); if (_d.y < 0.35) _d.y = 0.35; // keep low suns from drawing endless shadows
    const kx = _d.x / _d.y, kz = _d.z / _d.y, y = gy + 0.02; m.matrix.set(1, -kx, 0, kx * y, 0, 0, 0, y, 0, -kz, 1, kz * y, 0, 0, 0, 1); m.matrix.multiply(this.seat.matrixWorld); m.matrixWorldNeedsUpdate = true; m.visible = true; m.material.opacity = 0.32 * (1 - ss(6, 14, h));
  }
  wind(dt, speed, calm) {
    const k = clamp((speed - 5) / 8) * (calm ? 0.35 : 1), on = k > 0.01; this.streak.visible = on; if (!on) return; const P = this.sp, C = this.sc, X = this.sx; _d.copy(_wind).normalize(); const v = Math.max(5, speed);
    for (let i = 0; i < NS; i++) { const j = i * 3; if (this.sl[i] <= 0) { const s = i & 1, a = Math.random() * TAU, r = 0.05 + Math.random() * 0.09; _v.copy(this.elbow[s]).addScaledVector(_d, -0.75 - Math.random() * 0.4); X[j] = _v.x + Math.cos(a) * r; X[j + 1] = _v.y + Math.sin(a) * r + 0.03; X[j + 2] = _v.z; this.sl[i] = 0.12 + Math.random() * 0.2; }
      this.sl[i] -= dt; X[j] += _d.x * v * dt; X[j + 1] += _d.y * v * dt; X[j + 2] += _d.z * v * dt; const L = 0.12 + 0.2 * k, w = 0.0011, o = i * 12, q = i * 16, a = k * 0.34 * Math.min(1, this.sl[i] * 9);
      P[o] = X[j]; P[o + 1] = X[j + 1] + w; P[o + 2] = X[j + 2]; P[o + 3] = X[j]; P[o + 4] = X[j + 1] - w; P[o + 5] = X[j + 2]; P[o + 6] = X[j] + _d.x * L; P[o + 7] = X[j + 1] + _d.y * L + w; P[o + 8] = X[j + 2] + _d.z * L; P[o + 9] = P[o + 6]; P[o + 10] = P[o + 7] - 2 * w; P[o + 11] = P[o + 8];
      for (let c = 0; c < 16; c++) C[q + c] = (c & 3) === 3 ? (c < 8 ? 0 : a) : 0.95; }
    this.spa.needsUpdate = this.sca.needsUpdate = true;
  }
  smoulder(dt, hh, calm) { // embers and smoke off Kindle's forearms, cold mist off Frostbyte's, sparks off Zipp's
    const id = this.id; if (id !== 'kindle' && id !== 'frostbyte' && id !== 'zipp' || hh.hidden) return;
    for (let s = 0; s < 2; s++) { const sd = hh.sides[s]; if (!sd.on) continue; this.emit[s] += dt * (id === 'zipp' ? 5 : 13) * (calm ? 0.4 : 1); while (this.emit[s] > 1) { this.emit[s]--; const e = sd.mw[25].elements, z = 0.03 + Math.random() * 0.17, a = Math.random() * PI, x = Math.cos(a) * 0.042, y = Math.sin(a) * 0.034, px = e[0] * x + e[4] * y + e[8] * z + e[12], py = e[1] * x + e[5] * y + e[9] * z + e[13], pz = e[2] * x + e[6] * y + e[10] * z + e[14], r = Math.random;
      if (id === 'kindle') { if (r() < 0.6) hh.fx.spawn(px, py, pz, (r() - 0.5) * 0.06, 0.09 + r() * 0.16, (r() - 0.5) * 0.06, 0.5 + r() * 0.6, 0.0045, -0.003, 1.5, 0.5 + r() * 0.3, 0.08, 0, 0.4); else hh.fx.spawn(px, py, pz, (r() - 0.5) * 0.03, 0.07 + r() * 0.05, 0, 0.9, 0.02, 0.05, 0.10, 0.035, 0.012, 0, 0.3); }
      else if (id === 'frostbyte') hh.fx.spawn(px, py - 0.02, pz, (r() - 0.5) * 0.05, -0.05 - r() * 0.05, (r() - 0.5) * 0.05, 1.1, 0.025, 0.05, 0.05, 0.085, 0.105, 0, 0.6);
      else hh.fx.spawn(px, py, pz, (r() - 0.5) * 0.7, (r() - 0.5) * 0.7, (r() - 0.5) * 0.7, 0.14, 0.006, -0.02, 0.6, 1.0, 1.3, 0, 3); } }
  }
  /** world position of the chest, for menus and effects */
  chest(out) { return out.set(0, -0.14, -0.14).applyMatrix4(this.T).applyMatrix4(this.seat.matrixWorld); }
  dispose() { if (this.cape) this.cape.dispose(); if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.atlas.dispose(); } this.streak.geometry.dispose(); this.streak.material.dispose(); if (this.group.parent) this.group.parent.remove(this.group); }
}
