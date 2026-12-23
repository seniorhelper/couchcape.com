// CouchCape people (from the owner's MyLifeVR people kit): body dimensions, rest skeleton and the clothed body mesh (torso, pelvis, arms, hands, legs, shoes).
import { B, NB, clamp, lerp, sstep, crom } from './core.js';
import { ruv } from './atlas.js';

const PI = Math.PI, TAU = PI * 2;
const T = [0, 0];

const TAB = {
  m: { W: [0.050, 0.170, 0.158, 0.148, 0.152, 0.162, 0.168, 0.174, 0.100, 0.060],
    F: [0.030, 0.092, 0.102, 0.104, 0.108, 0.116, 0.104, 0.068, 0.050, 0.046],
    Bk: [-0.050, -0.122, -0.100, -0.094, -0.102, -0.114, -0.118, -0.104, -0.088, -0.074] },
  f: { W: [0.050, 0.184, 0.158, 0.130, 0.136, 0.148, 0.152, 0.160, 0.090, 0.052],
    F: [0.030, 0.088, 0.094, 0.090, 0.098, 0.126, 0.108, 0.064, 0.046, 0.040],
    Bk: [-0.050, -0.128, -0.098, -0.086, -0.092, -0.100, -0.104, -0.094, -0.078, -0.066] },
  c: { W: [0.045, 0.150, 0.142, 0.136, 0.140, 0.146, 0.150, 0.153, 0.090, 0.056],
    F: [0.028, 0.088, 0.098, 0.100, 0.100, 0.102, 0.094, 0.064, 0.046, 0.042],
    Bk: [-0.045, -0.108, -0.092, -0.088, -0.092, -0.098, -0.100, -0.090, -0.076, -0.066] }
};

/**
 * Body dimensions and rest joints from height / sex / age / build.
 * male: 0..1, child: 0..1 (1 at age <= 9), bulk: girth factor, belly: extra front depth in meters, old: 0..1
 */
export function makeDims({ height: H, male, child, bulk, belly, old, fy = 1 }) {
  const k = H / 1.75;
  const headH = lerp(0.2335 + (H - 1.72) * 0.035, 0.208 + (H - 1.33) * 0.04, child);
  const hs = headH / (0.120 + 0.119 * fy);
  const headY = H - 0.120 * hs, chinY = headY - 0.119 * fy * hs;
  const hipY = lerp(0.525, 0.505, child) * H;
  const kneeY = lerp(0.285, 0.272, child) * H;
  const ankle = 0.045 * H;
  const shY = chinY - 0.060 * H;
  const shX = lerp(lerp(0.098, 0.106, male), 0.093, child) * H * lerp(1, bulk, 0.4);
  const hipX = lerp(lerp(0.053, 0.050, male), 0.050, child) * H * lerp(1, bulk, 0.3);
  const upper = lerp(0.170, 0.162, child) * H, fore = lerp(0.146, 0.138, child) * H;
  const d = {
    H, k, hs, headY, chinY, headZ: 0.004 * k, eyeY: headY, hipY, kneeY, ankle, shY, shX, shZ: -0.022 * k, hipX,
    kneeX: hipX * 0.93, ankleX: hipX * 0.86, upper, fore, hand: 0.104 * H,
    thigh: 0, shin: 0, heel: 0.058 * k, toe: 0.185 * k, male, child, bulk, belly, old,
    palm: 0.052 * H
  };
  const rest = new Float32Array(NB * 3);
  const set = (b, x, y, z) => { rest[b * 3] = x; rest[b * 3 + 1] = y; rest[b * 3 + 2] = z; };
  set(B.hips, 0, hipY + 0.04 * k, -0.012 * k);
  set(B.spine, 0, lerp(hipY, shY, 0.26), -0.02 * k);
  set(B.chest, 0, lerp(hipY, shY, 0.60), -0.026 * k);
  set(B.neck, 0, shY + 0.058 * k, -0.026 * k);
  set(B.head, 0, chinY + 0.045 * hs, d.headZ - 0.012 * hs);
  for (let s = 0; s < 2; s++) {
    const m = s ? -1 : 1, o = s ? 4 : 0, lo = s ? 3 : 0;
    set(B.clavL + o, 0.02 * m, shY + 0.03 * k, -0.01 * k);
    set(B.armL + o, shX * m, shY, d.shZ);
    set(B.foreL + o, shX * m, shY - upper, d.shZ);
    set(B.handL + o, shX * m, shY - upper - fore, d.shZ);
    set(B.thighL + lo, hipX * m, hipY, -0.006 * k);
    set(B.shinL + lo, d.kneeX * m, kneeY, 0.0);
    set(B.footL + lo, d.ankleX * m, ankle, -0.012 * k);
    const hy = shY - upper - fore;
    set(B.finL + lo, shX * m, hy - d.palm, d.shZ + 0.004);
    set(B.fin2L + lo, shX * m, hy - d.palm - 0.019 * H, d.shZ + 0.004);
    set(B.thumbL + lo, (shX - 0.004) * m, hy - 0.028 * k, d.shZ + 0.030 * k);
    set(s ? B.eyeR : B.eyeL, 0.0315 * hs * m, headY, d.headZ + 0.066 * hs);
  }
  set(B.jaw, 0, headY - 0.014 * hs, d.headZ + 0.004 * hs);
  set(B.lids, 0, headY, d.headZ + 0.066 * hs);
  const dx = hipX - d.kneeX, dx2 = d.kneeX - d.ankleX;
  d.thigh = Math.hypot(hipY - kneeY, dx, 0.006 * k);
  d.shin = Math.hypot(kneeY - ankle, dx2, 0.012 * k);
  d.rest = rest;
  // torso section tables for this body (bare), at real scale
  const tm = TAB.m, tf = TAB.f, tc = TAB.c;
  const W = [], F = [], Bk = [];
  for (let i = 0; i < 10; i++) {
    let w = lerp(lerp(tf.W[i], tm.W[i], male), tc.W[i], child), f = lerp(lerp(tf.F[i], tm.F[i], male), tc.F[i], child), b = lerp(lerp(tf.Bk[i], tm.Bk[i], male), tc.Bk[i], child);
    const girth = (i >= 1 && i <= 6) ? bulk : lerp(1, bulk, 0.5);
    w *= girth; f *= lerp(1, girth, 0.6); b *= lerp(1, girth, 0.7);
    W.push(w * k); F.push(f * k); Bk.push(b * k);
  }
  const bl = belly + old * 0.008;
  F[2] += bl; F[3] += bl; F[4] += bl * 0.7; F[5] += bl * 0.25; F[1] += bl * 0.4;
  Bk[2] -= bl * 0.2; Bk[3] -= bl * 0.25; W[3] += bl * 0.6; W[2] += bl * 0.4; W[4] += bl * 0.3;
  d.secW = W; d.secF = F; d.secB = Bk;
  d.secY = [hipY - 0.090 * k, hipY - 0.005 * k, hipY + 0.078 * k, lerp(hipY, shY, 0.37), lerp(hipY, shY, 0.53), lerp(hipY, shY, 0.71), shY - 0.050 * k, shY + 0.010 * k, shY + 0.042 * k, shY + 0.064 * k];
  // shoulder top (acromion) and the trapezius slope up to the neck
  W[7] = shX + 0.004 * k; W[8] = lerp(lerp(0.112, 0.122, male), 0.10, child) * k * lerp(1, bulk, 0.5); W[9] = lerp(lerp(0.055, 0.062, male), 0.050, child) * k * lerp(1, bulk, 0.4);
  F[7] = F[7] * 0.92; Bk[7] = Bk[7] * 0.95; F[8] = lerp(F[7], F[9], 0.55); Bk[8] = lerp(Bk[7], Bk[9], 0.5);
  d.neckF = -0.058 * k; d.neckB = 0.004 * k;   // tilt of the collar ring (front lower, back higher)
  return d;
}

function ringPt(W, zF, zB, phi, out, ef = 0.86, ex = 0.92) {
  const s = Math.sin(phi), c = Math.cos(phi), zc = (zF + zB) * 0.5;
  out[0] = W * Math.sign(s) * Math.pow(Math.abs(s), ex);
  out[1] = c >= 0 ? zc + (zF - zc) * Math.pow(c, ef) : zc - (zc - zB) * Math.pow(-c, ef);
  return out;
}

/** Bare torso section at level parameter L (0 crotch .. 9 neck). */
function secAt(d, L, out) {
  out.y = crom(d.secY, L); out.W = crom(d.secW, L); out.F = crom(d.secF, L); out.B = crom(d.secB, L);
  return out;
}

/**
 * Builds the body into `mb`. g = garment shape (see outfits.js). Returns landmarks used by painters and accessories.
 */
export function buildBody(mb, d, g, hero) {
  const k = d.k, lm = {};
  const sec = { y: 0, W: 0, F: 0, B: 0 }, pt = [0, 0];
  const tt = g.topThick, pth = g.pantsThick;
  const cols = hero ? 24 : 12;
  const SKIN = 0.6, CLOTH = g.topGloss || 0.03;

  // garment section: body + thickness + drape
  const hip = secAt(d, 1, {}), chest = secAt(d, 5, {});
  const topSec = (L, out) => {
    secAt(d, Math.max(L, 1), out);
    if (L < 6) {
      const t = clamp((5 - L) / 4, 0, 1), lo = g.loose;
      const hw = Math.max(out.W, lerp(chest.W, Math.max(hip.W, chest.W * 0.96), t)), hf = Math.max(out.F, lerp(chest.F, hip.F + pth + 0.012 * k, t) ), hb = Math.min(out.B, lerp(chest.B, hip.B - pth - 0.008 * k, t));
      out.W = lerp(out.W, hw, lo); out.F = lerp(out.F, hf, lo); out.B = lerp(out.B, hb, lo);
    }
    const th = tt * (L > 8 ? 0.5 : 1);
    out.W += th; out.F += th; out.B -= th;
    if (L <= 2.05) { const e = pth + 0.007 * k; out.W = Math.max(out.W, crom(d.secW, Math.max(L, 1)) + e); out.F = Math.max(out.F, crom(d.secF, Math.max(L, 1)) + e); out.B = Math.min(out.B, crom(d.secB, Math.max(L, 1)) - e); }
    return out;
  };
  const yBelt = d.secY[2], yHip = d.secY[1];
  // weights by height for torso vertices
  const rest = d.rest, ySp = rest[B.spine * 3 + 1], yCh = rest[B.chest * 3 + 1];
  const torsoSkin = (x, y, z, out) => {
    const r = 0.35 * Math.hypot(x, z + 0.02);
    if (y < ySp + 0.07 * k) { out[0] = B.hips; out[1] = B.spine; out[2] = 1 - sstep(ySp - 0.07 * k, ySp + 0.07 * k, y); out[3] = r; }
    else { out[0] = B.spine; out[1] = B.chest; out[2] = 1 - sstep(yCh - 0.09 * k, yCh + 0.07 * k, y); out[3] = r; }
    const ax = Math.abs(x) / d.shX;
    const wc = sstep(0.45, 0.95, ax) * sstep(d.shY - 0.07 * k, d.shY + 0.01 * k, y) * 0.75;
    if (wc > 0.02 && y > yCh) { out[0] = x > 0 ? B.clavL : B.clavR; out[1] = B.chest; out[2] = wc; out[3] = 0; }
    return out;
  };
  const sk = [0, 0, 1, 0];

  /* ---- top garment: hem .. neck ---- */
  mb.newGroup();
  let mark = mb.mark();
  const hemDrop = g.hemDrop;                 // meters below the belt line (0 = tucked)
  const yHem = yBelt - hemDrop;
  const rowsL = hero ? [2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9] : [2, 3, 4, 5, 6, 6.6, 7, 8, 9];
  // rows below the belt (untucked hem / coat skirt / dress)
  const lowRows = [];
  if (hemDrop > 0.005) {
    const n = Math.max(1, Math.round(hemDrop / (hero ? 0.085 : 0.14)));
    for (let i = 0; i < n; i++) lowRows.push(yHem + (yBelt - yHem) * (i / n));
  }
  const yTopT = d.secY[9] + d.neckB + 0.012, yBotT = yHem - 0.004;
  lm.torso = { yBot: yBotT, yTop: yTopT, v: y => (y - yBotT) / (yTopT - yBotT) };
  const nLow = lowRows.length, nRows = nLow + rowsL.length;
  const skirt = hemDrop > 0.17;
  const surfCache = [];
  const topRow = (j, out) => {             // -> section for row j
    if (j < nLow) {
      const y = lowRows[j];
      if (y >= yHip) { const L = 1 + (y - yHip) / (yBelt - yHip); topSec(L, out); out.y = y; }
      else {
        topSec(1, out); const t = (yHip - y) / Math.max(0.01, yHip - yHem);
        const fl = g.flare * (yHip - y);
        out.W += fl; out.F += fl * 0.7; out.B -= fl * 0.8; out.y = y;
        // keep clear of the thighs
        out.F = Math.max(out.F, 0.085 * k * d.bulk + pth + 0.012); void t;
      }
    } else topSec(rowsL[j - nLow], out);
    return out;
  };
  const ids = mb.grid(cols, nRows, (i, j) => {
    const jj = Math.min(j, nRows - 1), inner = j === nRows;       // last row: inner neck ring
    topRow(jj, sec);
    const phi = -PI + TAU * i / cols;
    let y = sec.y;
    const L = jj < nLow ? 1 : rowsL[jj - nLow];
    if (L > 8) { const t = L - 8; y += t * (Math.cos(phi) > 0 ? d.neckF * Math.cos(phi) : -d.neckB * Math.cos(phi)); }
    else if (L > 7) { const t = (L - 7) * 0.5; y += t * (Math.cos(phi) > 0 ? d.neckF * Math.cos(phi) : -d.neckB * Math.cos(phi)) * 0.6; }
    let W = sec.W, F = sec.F, Bk = sec.B;
    if (inner) { W -= 0.012 * k; F -= 0.012 * k; Bk += 0.012 * k; y -= 0.012 * k; }
    ringPt(W, F, Bk, phi, pt, L > 6.4 ? 0.8 : 0.86);
    let x = pt[0], z = pt[1];
    // bust: a soft fullness on the front for women
    if (g.bust > 0 && !inner) { const dy = (y - d.secY[5] - 0.012 * k) / (0.065 * k), dxx = (Math.abs(x) - 0.072 * k) / (0.075 * k); if (z > 0) z += g.bust * Math.exp(-dy * dy - dxx * dxx); }
    torsoSkin(x, y, z, sk);
    if (y < yHip - 0.001) {                // skirt / coat tail follows the thighs
      const lat = clamp(0.5 + 0.5 * x / (0.07 * k), 0, 1);
      sk[0] = B.thighL; sk[1] = B.thighR; sk[2] = lat; sk[3] = 0;
    } else if (y < yBelt && skirt) {
      sk[0] = B.hips; sk[1] = x >= 0 ? B.thighL : B.thighR; sk[2] = sstep(yHip, yBelt, y); sk[3] = 0;
    }
    ruv('torso', i / cols, lm.torso.v(y + (inner ? 0.012 * k : 0)), T);
    let shade = 1;
    const side = Math.abs(Math.sin(phi));
    if (L > 3 && L < 6.6) shade -= 0.14 * sstep(0.8, 1, side) * sstep(3, 5, L);   // under the arms
    if (inner) shade = 0.55;
    return mb.v(x, y, z, T[0], T[1], sk[0], sk[1], sk[2], sk[3], shade, CLOTH);
  }, { flip: true });
  // hem underside: close the gap between garment and trousers
  {
    const grp = mb.newGroup(); void grp;
    let prev = -1, first = -1;
    for (let i = 0; i <= cols; i++) {
      const a = ids[i];
      const o = a * 3, x = mb.p[o], y = mb.p[o + 1], z = mb.p[o + 2];
      const inx = x * 0.82, inz = z * 0.82 - 0.004;
      const n = mb.v(inx, y + 0.02 * k, inz, mb.uv[a * 2], mb.uv[a * 2 + 1], mb.skin[a * 4], mb.skin[a * 4 + 1], mb.skin[a * 4 + 2], 0, 0.45, CLOTH);
      if (prev >= 0) mb.quad(ids[i - 1], a, n, prev);
      prev = n; if (first < 0) first = n;
    }
  }
  mb.orient(mark, 0, lerp(yHem, d.shY, 0.5), -0.01);
  lm.topRow = (y, phi, out) => {            // garment surface point at height y (between hem and armpit) and angle phi
    const L = y >= yBelt ? levelOf(d, y) : 1 + clamp((y - yHip) / (yBelt - yHip), 0, 1);
    topSec(L, sec); ringPt(sec.W, sec.F, sec.B, phi, pt); out[0] = pt[0]; out[1] = y; out[2] = pt[1]; return out;
  };
  lm.yHem = yHem; lm.yBelt = yBelt; lm.yHip = yHip;

  /* ---- pelvis / trouser seat ---- */
  mb.newGroup(); mark = mb.mark();
  const pelL = hero ? [-0.35, 0, 0.3, 0.65, 1, 1.5, 2, 2.3] : [-0.35, 0, 0.5, 1, 2, 2.3];
  const yPB = d.secY[0] - 0.02 * k, yPT = crom(d.secY, 2.3) + 0.002;
  lm.pelvis = { yBot: yPB, yTop: yPT, v: y => (y - yPB) / (yPT - yPB) };
  const seatSkin = g.legs === 'none';
  mb.grid(cols, pelL.length - 1, (i, j) => {
    const L = pelL[j]; secAt(d, Math.max(0, L), sec);
    const phi = -PI + TAU * i / cols;
    let W = sec.W + pth, F = sec.F + pth, Bk = sec.B - pth, y = sec.y;
    if (L < 0) { W = 0.004; F = 0.0; Bk = -0.03 * k; y = d.secY[0] - 0.016 * k; }
    if (L > 1.9 && L < 2.25 && !seatSkin) { W += 0.003; F += 0.003; Bk -= 0.003; }   // belt stands proud
    ringPt(W, F, Bk, phi, pt);
    ruv('pelvis', i / cols, lm.pelvis.v(y), T);
    const shade = L < 0.6 ? lerp(0.6, 1, clamp(L / 0.6, 0, 1)) : 1;
    return mb.v(pt[0], y, pt[1], T[0], T[1], B.hips, B.spine, L > 1.6 ? 1 - 0.3 * sstep(1.6, 2.3, L) : 1, 0, shade, seatSkin ? 0.03 : g.pantsGloss || 0.03);
  }, { flip: true });
  mb.orient(mark, 0, d.hipY, -0.01);

  /* ---- arms ---- */
  const aScale = lerp(lerp(0.86, 1, d.male), 0.74, d.child) * lerp(1, d.bulk, 0.9) * k;
  const armR = [0.050, 0.047, 0.043, 0.039, 0.0385, 0.041, 0.036, 0.030, 0.0265];
  const armS = [0.0, 0.25, 0.6, 0.9, 1.0, 1.22, 1.55, 1.85, 2.0];      // 0..1 upper arm, 1..2 forearm
  const rAt = s => { let i = 0; while (i < armS.length - 2 && s > armS[i + 1]) i++; const f = clamp((s - armS[i]) / (armS[i + 1] - armS[i]), 0, 1); return lerp(armR[i], armR[i + 1], f * f * (3 - 2 * f)) * aScale; };
  const sleeveEnd = g.sleeve === 'long' ? 1.965 : g.sleeve === 'three' ? 1.5 : g.sleeve === 'short' ? (0.55 + (g.sleeveLen || 0)) : g.sleeve === 'cap' ? 0.22 : -1;
  const Lu = d.upper, Lf = d.fore, Lt = Lu + Lf;
  const yOfS = s => (s <= 1 ? -s * Lu : -Lu - (s - 1) * Lf);
  lm.arm = { v: s => 1 - s / 2, sleeveEnd };
  const acols = hero ? 12 : 8;
  const sList = hero ? [0.1, 0.25, 0.42, 0.6, 0.78, 0.9, 1.0, 1.1, 1.22, 1.4, 1.6, 1.8, 1.93, 2.0] : [0.12, 0.4, 0.75, 1.0, 1.25, 1.6, 1.9, 2.0];
  for (let side = 0; side < 2; side++) {
    const mx = side ? -1 : 1, bo = side ? 4 : 0;
    const ax = d.shX * mx, ay = d.shY, az = d.shZ;
    mb.newGroup(); mark = mb.mark();
    // rows: cap (3) + tube
    const rows = [];
    const capR = rAt(0.05) + (sleeveEnd > 0 ? tt + g.sleeveLoose : 0);
    for (const be of [80, 55, 28]) rows.push({ cap: be });
    for (const s of sList) rows.push({ s });
    // insert the sleeve hem step
    let stepAt = -1;
    if (sleeveEnd > 0 && sleeveEnd < 1.99) {
      let i = 3; while (i < rows.length && rows[i].s < sleeveEnd - 0.03) i++;
      rows.splice(i, 0, { s: sleeveEnd, hem: 1 }, { s: sleeveEnd, hem: 2 });
      stepAt = i;
      // drop any row closer than 0.04 after the hem
      while (rows[i + 2] && rows[i + 2].s < sleeveEnd + 0.05) rows.splice(i + 2, 1);
    }
    let grp2 = -1;
    mb.grid(acols, rows.length - 1, (i, j) => {
      const row = rows[j];
      const psi = -PI + TAU * i / acols;
      let r, y, s, clothed, capIn = 0;
      if (row.cap !== undefined) {
        const be = row.cap * PI / 180; s = 0; r = capR * Math.cos(be); y = capR * 0.25 * Math.sin(be); clothed = sleeveEnd > 0; capIn = capR * 0.95 * Math.sin(be);
      } else {
        s = row.s; clothed = s < sleeveEnd || (row.hem === 1) || (sleeveEnd > 1.96 && s <= 2);
        if (row.hem === 2) clothed = false;
        r = rAt(s); y = yOfS(s);
        if (clothed) {
          let add = tt + g.sleeveLoose * (g.sleeve === 'long' ? lerp(1, 0.5, clamp(s - 1, 0, 1)) : 1);
          if (g.sleeve === 'long' && g.cuffTight && s > 1.8) add = lerp(add, tt + 0.002, (s - 1.8) / 0.2);
          r += add;
        }
      }
      if (row.hem === 2 && grp2 < 0) grp2 = mb.newGroup();
      // wrist flattens (palm faces the thigh, so the wrist is wide front to back)
      const fl = sstep(1.6, 2.0, s);
      const rx = r * lerp(1, 0.80, fl), rz = r * lerp(1, 1.12, fl);
      // deltoid fullness on the outside near the top
      const delt = row.cap === undefined ? 0.004 * k * Math.exp(-((s - 0.18) * (s - 0.18)) / 0.03) * Math.max(0, Math.cos(psi)) : 0;
      const x = ax + mx * (Math.cos(psi) * (rx + delt) - capIn), z = az + Math.sin(psi) * rz;
      // skin weights
      let b0 = B.armL + bo, b1 = B.foreL + bo, w = 1, bul = 0;
      if (s > 0.8 && s < 1.25) { w = 1 - sstep(0.88, 1.12, s); bul = r; }
      else if (s >= 1.25) { b0 = B.foreL + bo; b1 = B.handL + bo; w = 1 - sstep(1.86, 2.02, s) * 0.85; bul = s > 1.8 ? r : 0; }
      ruv('arm', i / acols, lm.arm.v(row.cap !== undefined ? 0 : s), T);
      let shade = 1 - 0.12 * Math.max(0, -Math.cos(psi)) * (1 - clamp(s - 0.9, 0, 1));
      const gl = clothed ? CLOTH : (g.gloves ? 0.03 : SKIN);
      return mb.v(x, ay + y, z, T[0], T[1], b0, b1, w, bul, shade, gl);
    });
    void stepAt;
    mb.orient(mark, ax, ay - Lt * 0.5, az);
    buildHand(mb, d, g, side, hero, rAt(2.0));
  }

  /* ---- legs ---- */
  const lScale = lerp(lerp(0.93, 1, d.male), 0.76, d.child) * k;
  const thighBulk = lerp(1, d.bulk, 1.2) * lerp(1.05, 1, d.male);
  const legS = [0, 0.25, 0.5, 0.8, 1.0, 1.15, 1.35, 1.6, 1.85, 2.0];
  const legR = [0.088, 0.084, 0.071, 0.058, 0.054, 0.052, 0.056, 0.046, 0.037, 0.035];
  const lrAt = s => { let i = 0; while (i < legS.length - 2 && s > legS[i + 1]) i++; const f = clamp((s - legS[i]) / (legS[i + 1] - legS[i]), 0, 1); return lerp(legR[i], legR[i + 1], f * f * (3 - 2 * f)) * lScale * (s < 1 ? lerp(thighBulk, 1, s) : lerp(1, d.bulk, 0.4)); };
  const kneeRp = lrAt(1) + pth;
  const pantR = s => {
    let r = lrAt(s) + pth + g.legLoose * (s < 1 ? 0.6 + 0.4 * s : 1);
    if (s > 1) r = Math.max(r, lerp(kneeRp + g.legLoose, g.legOpen * lerp(k, 1, 0.5), s - 1));
    return r;
  };
  const hemS = g.legs === 'full' ? 2 - (g.hemUp || 0.045) : g.legs === 'short' ? (g.shortLen || 0.72) : g.legs === 'capri' ? 1.5 : -1;
  lm.leg = { v: s => 1 - s / 2, hemS };
  const lcols = hero ? 12 : 8;
  const lsList = hero ? [0.02, 0.2, 0.42, 0.64, 0.82, 0.93, 1.0, 1.08, 1.2, 1.38, 1.6, 1.8, 1.92, 2.0] : [0.03, 0.35, 0.7, 1.0, 1.3, 1.65, 2.0];
  for (let side = 0; side < 2; side++) {
    const mx = side ? -1 : 1, bo = side ? 3 : 0;
    mb.newGroup(); mark = mb.mark();
    const rows = [];
    for (const be of [75, 50, 25]) rows.push({ cap: be });
    for (const s of lsList) rows.push({ s });
    if (hemS > 0) {
      let i = 3; while (i < rows.length && rows[i].s < hemS - 0.03) i++;
      rows.splice(i, 0, { s: hemS, hem: 1 }, { s: hemS, hem: 2 });
      while (rows[i + 2] && rows[i + 2].s < hemS + 0.06) rows.splice(i + 2, 1);
      if (hemS > 1.9) rows.length = i + 2;          // trousers end at the hem: the shoe takes over
    }
    let grp2 = -1;
    const capR0 = (hemS > 0 ? pantR(0) : lrAt(0));
    mb.grid(lcols, rows.length - 1, (i, j) => {
      const row = rows[j];
      const psi = -PI + TAU * i / lcols;
      let r, y, s, cx, cz, clothed = false;
      if (row.cap !== undefined) { const be = row.cap * PI / 180; s = 0; r = capR0 * Math.cos(be); y = d.hipY + capR0 * 0.8 * Math.sin(be); cx = d.hipX; cz = -0.006 * k; clothed = hemS > 0; }
      else {
        s = row.s; clothed = hemS > 0 && (s < hemS || row.hem === 1);
        r = clothed ? pantR(s) : lrAt(s);
        if (row.hem === 2) { r = hemS > 1.9 ? 0.6 * lrAt(s) : lrAt(s); }
        if (s <= 1) { y = lerp(d.hipY, d.kneeY, s); cx = lerp(d.hipX, d.kneeX, s); cz = lerp(-0.006 * k, 0, s); }
        else { y = lerp(d.kneeY, d.ankle, s - 1); cx = lerp(d.kneeX, d.ankleX, s - 1); cz = lerp(0, -0.012 * k, s - 1); }
      }
      if (row.hem === 2 && grp2 < 0) grp2 = mb.newGroup();
      // calf sits at the back, shin is flatter in front; thigh slightly fuller in front
      let rz = r, zo = 0;
      if (!clothed || g.legLoose < 0.01) { const calf = Math.exp(-((s - 1.35) * (s - 1.35)) / 0.05); zo = -0.006 * k * calf; }
      const x = (cx + Math.cos(psi) * r) * mx, z = cz + zo + Math.sin(psi) * rz;
      let b0 = B.thighL + bo, b1 = B.shinL + bo, w = 1, bul = 0;
      if (s > 0.75 && s < 1.3) { w = 1 - sstep(0.86, 1.14, s); bul = r; }
      else if (s >= 1.3) { b0 = B.shinL + bo; b1 = B.footL + bo; w = 1 - sstep(1.9, 2.02, s) * 0.8; }
      ruv('leg', i / lcols, lm.leg.v(row.cap !== undefined ? 0 : s), T);
      // inner thighs sit in shade
      let shade = 1 - 0.16 * Math.max(0, -Math.cos(psi)) * (1 - clamp(s * 0.8, 0, 1));
      if (row.hem === 2 && hemS > 1.9) shade = 0.4;
      const gl = clothed ? (g.pantsGloss || 0.03) : SKIN;
      return mb.v(x, y, z, T[0], T[1], b0, b1, w, bul, shade, gl);
    });
    mb.orient(mark, d.kneeX * mx, d.kneeY, 0);
    buildShoe(mb, d, g, side, hero);
  }
  lm.legR = lrAt; lm.pantR = pantR; lm.armR = rAt;
  return lm;
}

function levelOf(d, y) {
  const Y = d.secY;
  for (let i = 0; i < 9; i++) if (y <= Y[i + 1]) return i + clamp((y - Y[i]) / (Y[i + 1] - Y[i]), 0, 1);
  return 9;
}

/* ---- hand: palm, four fingers, thumb. Built hanging down, palm toward the thigh, thumb forward. ---- */
function buildHand(mb, d, g, side, hero, wristR) {
  const mx = side ? -1 : 1, lo = side ? 3 : 0, bo = side ? 4 : 0;
  const hk = d.hand / 0.182 * (g.gloves ? 1.1 : 1);     // scale against a 182 mm hand
  const wx = d.shX * mx, wy = d.shY - d.upper - d.fore, wz = d.shZ;
  const HAND = B.handL + bo, FIN = B.finL + lo, FIN2 = B.fin2L + lo, TH = B.thumbL + lo;
  const gl = g.gloves ? 0.03 : 0.6;
  const mark = mb.mark();
  mb.newGroup();
  const palm = d.palm, th = 0.0135 * hk;                 // half thickness (x)
  // palm: loft from the wrist to the knuckles; cross-section is a rounded slab (thin in x, wide in z)
  const pcols = hero ? 10 : 6;
  const prow = hero ? [0, 0.3, 0.65, 1.0] : [0, 0.5, 1.0];
  const palmW = t => lerp(wristR * 1.12, 0.043 * hk, sstep(0, 0.6, t));
  const ids = mb.grid(pcols, prow.length - 1, (i, j) => {
    const t = prow[j], psi = -PI + TAU * i / pcols;
    const hw = palmW(t), ht = lerp(wristR * 0.8, th, sstep(0, 0.5, t));
    const c = Math.cos(psi), s = Math.sin(psi);
    const x = wx + mx * (Math.sign(c) * Math.pow(Math.abs(c), 0.7) * ht + 0.002 * hk);
    const z = wz + 0.004 + Math.sign(s) * Math.pow(Math.abs(s), 0.8) * hw + 0.004 * hk * t;
    ruv('hand', 0.05 + 0.9 * i / pcols, 1 - t * 0.5, T);
    return mb.v(x, wy - t * palm, z, T[0], T[1], HAND, B.foreL + bo, 1, 0, 1 - 0.1 * Math.max(0, -c), gl);
  });
  // close the knuckle end
  { const y = wy - palm - 0.003 * hk; ruv('hand', 0.5, 0.45, T); const cI = mb.v(wx, y, wz + 0.006, T[0], T[1], HAND, HAND, 1, 0, 0.8, gl); const base = (prow.length - 1) * (pcols + 1); for (let i = 0; i < pcols; i++) mb.tri(ids[base + i], ids[base + i + 1], cI); }
  // fingers (index .. little, index nearest the thumb at +z)
  const fz = [0.030, 0.0105, -0.009, -0.0275], fl = [0.068, 0.076, 0.070, 0.054], fr = [0.0086, 0.0088, 0.0082, 0.0072];
  const fy0 = [0.0, 0.004, 0.0, -0.008];
  const fcols = 5;
  if (hero) {
    for (let f = 0; f < 4; f++) {
      const L = fl[f] * hk, r0 = fr[f] * hk * (g.gloves ? 1.2 : 1), cz = wz + 0.006 + fz[f] * hk, y0 = wy - palm + (0.004 + fy0[f]) * hk;
      const seg = [0, 0.42, 0.72, 0.93, 1.0];
      const idf = mb.grid(fcols, seg.length - 1, (i, j) => {
        const t = seg[j], psi = TAU * i / fcols;
        const r = r0 * (j === seg.length - 1 ? 0.55 : lerp(1, 0.84, t));
        const x = wx + mx * Math.cos(psi) * r * 0.92, z = cz + Math.sin(psi) * r, y = y0 - t * L;
        const w = j === 0 ? 0.55 : 1;
        const useF2 = t > 0.3;
        ruv('hand', 0.1 + 0.2 * f + 0.15 * i / fcols, 0.48 - t * 0.44, T);
        const sh = 1 - 0.18 * Math.abs(Math.sin(psi)) * (f > 0 && f < 3 ? 1 : 0.6);
        return mb.v(x, y, z, T[0], T[1], useF2 ? FIN2 : FIN, useF2 ? FIN : HAND, useF2 ? sstep(0.3, 0.55, t) : w, 0, sh, gl);
      });
      ruv('hand', 0.15 + 0.2 * f, 0.03, T);
      const tip = mb.v(wx, y0 - L - r0 * 0.25, cz, T[0], T[1], FIN2, FIN2, 1, 0, 1, gl);
      const base = (seg.length - 1) * (fcols + 1);
      for (let i = 0; i < fcols; i++) mb.tri(idf[base + i], idf[base + i + 1], tip);
    }
  } else {
    // mitten block for background people
    const seg = [0, 0.5, 0.9, 1.0];
    const idf = mb.grid(6, seg.length - 1, (i, j) => {
      const t = seg[j], psi = TAU * i / 6;
      const hw = 0.040 * hk * (j === 3 ? 0.6 : lerp(1, 0.88, t)), ht = 0.0085 * hk * (j === 3 ? 0.5 : 1);
      const x = wx + mx * Math.cos(psi) * ht, z = wz + 0.005 + Math.sin(psi) * hw, y = wy - palm - t * 0.07 * hk;
      ruv('hand', 0.1 + 0.8 * i / 6, 0.48 - t * 0.44, T);
      return mb.v(x, y, z, T[0], T[1], t > 0.3 ? FIN2 : FIN, t > 0.3 ? FIN : HAND, t > 0.3 ? sstep(0.3, 0.6, t) : (j === 0 ? 0.5 : 1), 0, 1, gl);
    });
    ruv('hand', 0.5, 0.03, T);
    const tip = mb.v(wx, wy - palm - 0.073 * hk, wz + 0.005, T[0], T[1], FIN2, FIN2, 1, 0, 1, gl);
    for (let i = 0; i < 6; i++) mb.tri(idf[3 * 7 + i], idf[3 * 7 + i + 1], tip);
  }
  // thumb: from the base of the palm, forward and down
  {
    const tcols = hero ? 5 : 4, seg = [0, 0.45, 0.85, 1.0];
    const bx = wx - mx * 0.004 * hk, by = wy - 0.022 * hk, bz = wz + 0.030 * hk;
    const dirY = -0.80, dirZ = 0.56, dirX = -0.2 * mx, L = 0.062 * hk, r0 = 0.0105 * hk * (g.gloves ? 1.2 : 1);
    const idt = mb.grid(tcols, seg.length - 1, (i, j) => {
      const t = seg[j], psi = TAU * i / tcols, r = r0 * (j === 3 ? 0.55 : lerp(1.15, 0.85, t));
      // ring in a plane roughly perpendicular to the thumb direction
      const ux = Math.cos(psi) * r, uz = Math.sin(psi) * r;
      const x = bx + dirX * t * L + mx * ux, y = by + dirY * t * L + uz * 0.56, z = bz + dirZ * t * L + uz * 0.80;
      ruv('hand', 0.85 + 0.1 * i / tcols, 0.9 - t * 0.4, T);
      return mb.v(x, y, z, T[0], T[1], j === 0 ? HAND : TH, HAND, j === 0 ? 1 : (j === 1 ? 0.8 : 1), 0, 1, gl);
    });
    ruv('hand', 0.9, 0.45, T);
    const tip = mb.v(bx + dirX * L * 1.04, by + dirY * L * 1.04, bz + dirZ * L * 1.04, T[0], T[1], TH, TH, 1, 0, 1, gl);
    for (let i = 0; i < tcols; i++) mb.tri(idt[3 * (tcols + 1) + i], idt[3 * (tcols + 1) + i + 1], tip);
  }
  mb.orient(mark, wx, wy - palm * 0.9, wz + 0.006);
}

/* ---- shoe: lofted along the foot, flat sole ---- */
function buildShoe(mb, d, g, side, hero) {
  const mx = side ? -1 : 1, FOOT = side ? B.footR : B.footL;
  const k = d.k * lerp(1, 0.94, d.child), sh = g.shoe;
  const cx = d.ankleX * mx, cz = -0.012 * d.k;
  mb.newGroup(); const mark = mb.mark();
  const big = sh.bulk || 1;
  // z, half width, top height
  const prof = [[-0.0635, 0.002, 0.012], [-0.062, 0.014, 0.034], [-0.058, 0.030, 0.062], [-0.035, 0.038, 0.088], [0.0, 0.043, 0.092], [0.04, 0.047, 0.078], [0.085, 0.050, 0.058], [0.13, 0.049, 0.045], [0.165, 0.040, 0.038], [0.186, 0.022, 0.030], [0.193, 0.002, 0.010]];
  const topH = d.ankle + 0.045 * k * (sh.high ? 1.5 : 1);
  const scols = hero ? 10 : 6;
  const rowsN = hero ? prof.length : 6;
  const pick = hero ? prof : [prof[0], prof[2], prof[4], prof[6], prof[8], prof[10]];
  const zLen = 0.254 * k, heelLift = sh.heel || 0;
  mb.grid(scols, rowsN - 1, (i, j) => {
    const p = pick[j], psi = TAU * i / scols + PI / scols;
    const c = Math.cos(psi), s = Math.sin(psi);
    const hw = p[1] * k * big, hh = Math.min(topH, p[2] * k * (p[0] < 0.02 ? topH / (0.092 * k) : lerp(topH / (0.092 * k), 1, clamp((p[0] - 0.02) / 0.06, 0, 1)))) * (p[0] > 0.1 ? big : 1);
    let y = hh * 0.5 + hh * 0.5 * Math.sign(s) * Math.pow(Math.abs(s), 0.55);
    let x = hw * Math.sign(c) * Math.pow(Math.abs(c), 0.6);
    if (y < 0.006) y = 0;
    // narrower at the top (around the ankle), toe box rounder
    const up = y / hh; x *= lerp(1, p[0] < 0.03 ? 0.78 : 0.88, up * up);
    if (sh.pointed && p[0] > 0.12) x *= lerp(1, 0.6, (p[0] - 0.12) / 0.07);
    const z = p[0] * k * (p[0] > 0 ? big : 1);
    if (heelLift && p[0] < 0.02 && y > 0) y += heelLift * 0;
    ruv('shoe', clamp((p[0] * k + 0.066 * k) / zLen, 0, 1), clamp(y / (0.1 * k * (sh.high ? 1.5 : 1)), 0, 1), T);
    return mb.v(cx + x * mx + 0.004 * mx * k, y, cz + z, T[0], T[1], FOOT, FOOT, 1, 0, y === 0 ? 0.7 : 1, sh.gloss === undefined ? 0.12 : sh.gloss);
  });
  mb.orient(mark, cx, 0.04, cz + 0.05);
}
