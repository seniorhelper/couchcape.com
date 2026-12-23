// CouchCape people (from the owner's MyLifeVR people kit): hair as shaped volumes over the scalp (plus tails, buns), with strand-direction UVs.
import { B, clamp, lerp, sstep } from './core.js';
import { ruv } from './atlas.js';

const PI = Math.PI, TAU = PI * 2;
const T = [0, 0];

/**
 * Hair styles. Thickness values in meters (head units): top = crown, front = at the front hairline, side, back.
 * frontLen: fringe that continues down the forehead; sideLen / backLen: free-hanging length below the hairline.
 * tex: strand texture; scalp: how much painted hair shows on the scalp; tail / bun / pig: add-ons.
 */
export const HAIR_STYLES = {
  'bald':          { none: true, scalp: 0 },
  'buzz':          { top: 0.0025, front: 0.002, side: 0.0015, back: 0.0015, tex: 'stubble', scalp: 1 },
  'crew':          { top: 0.010, front: 0.009, side: 0.0035, back: 0.0035, tex: 'short', scalp: 1 },
  'short':         { top: 0.017, front: 0.014, side: 0.007, back: 0.007, tex: 'straight', scalp: 1, part: 0.5 },
  'side-part':     { top: 0.020, front: 0.018, side: 0.009, back: 0.009, tex: 'straight', scalp: 1, part: 1, sweep: 0.8 },
  'balding':       { top: 0.004, front: 0.0, side: 0.007, back: 0.008, tex: 'short', scalp: 1, horseshoe: true },
  'short-curls':   { top: 0.024, front: 0.020, side: 0.014, back: 0.014, tex: 'curly', scalp: 1, lump: 0.004 },
  'afro-short':    { top: 0.022, front: 0.018, side: 0.016, back: 0.016, tex: 'coily', scalp: 1, lump: 0.002 },
  'afro':          { top: 0.060, front: 0.045, side: 0.055, back: 0.055, tex: 'coily', scalp: 1, lump: 0.004, round: 1 },
  'pixie':         { top: 0.020, front: 0.016, side: 0.010, back: 0.009, tex: 'straight', scalp: 1, frontLen: 0.022, sweep: 1, part: 1 },
  'bob':           { top: 0.020, front: 0.016, side: 0.022, back: 0.022, tex: 'straight', scalp: 1, sideLen: 0.085, backLen: 0.075, part: 0.6, tuck: 0.2 },
  'bob-bangs':     { top: 0.020, front: 0.014, side: 0.022, back: 0.022, tex: 'straight', scalp: 1, sideLen: 0.080, backLen: 0.070, frontLen: 0.050 },
  'shoulder':      { top: 0.022, front: 0.018, side: 0.024, back: 0.024, tex: 'wavy', scalp: 1, sideLen: 0.165, backLen: 0.150, part: 0.8 },
  'long-straight': { top: 0.020, front: 0.016, side: 0.022, back: 0.022, tex: 'straight', scalp: 1, sideLen: 0.26, backLen: 0.27, part: 0.6 },
  'long-wavy':     { top: 0.024, front: 0.020, side: 0.028, back: 0.028, tex: 'wavy', scalp: 1, sideLen: 0.24, backLen: 0.26, part: 0.8, lump: 0.004 },
  'long-curls':    { top: 0.030, front: 0.026, side: 0.040, back: 0.040, tex: 'curly', scalp: 1, sideLen: 0.17, backLen: 0.18, lump: 0.007 },
  'braids':        { top: 0.012, front: 0.010, side: 0.016, back: 0.016, tex: 'braid', scalp: 1, sideLen: 0.24, backLen: 0.26 },
  'ponytail':      { top: 0.013, front: 0.012, side: 0.008, back: 0.008, tex: 'pulled', scalp: 1, tail: 0.24 },
  'ponytail-high': { top: 0.013, front: 0.012, side: 0.008, back: 0.008, tex: 'pulled', scalp: 1, tail: 0.20, tailY: 0.07 },
  'bun':           { top: 0.012, front: 0.011, side: 0.008, back: 0.008, tex: 'pulled', scalp: 1, bun: 0.040 },
  'top-knot':      { top: 0.012, front: 0.011, side: 0.008, back: 0.008, tex: 'pulled', scalp: 1, bun: 0.034, bunTop: true },
  'pigtails':      { top: 0.013, front: 0.012, side: 0.008, back: 0.008, tex: 'pulled', scalp: 1, pig: 0.16, part: 0.4 },
  'child-short':   { top: 0.018, front: 0.014, side: 0.010, back: 0.010, tex: 'straight', scalp: 1, frontLen: 0.018 },
  'child-mop':     { top: 0.024, front: 0.018, side: 0.020, back: 0.020, tex: 'wavy', scalp: 1, frontLen: 0.034, sideLen: 0.035, backLen: 0.03, lump: 0.003 }
};

const C0 = [0, 0.022, -0.006];   // rough centre of the cranium

/** Where hair grows on the scalp: 0..1 for a wrap angle theta and height y (head units). Used by the scalp painter. */
export function hairCover(m, st, th, y) {
  if (st.none) return 0;
  const hl = m.hairY(th);
  let c = sstep(hl - 0.004, hl + 0.006, y);
  if (st.horseshoe) { const dg = Math.abs(th) * 180 / PI; const top = lerp(0.045, 0.074, sstep(60, 150, dg)); c *= 1 - sstep(top - 0.008, top + 0.004, y); if (dg < 50) c = 0; else c *= sstep(50, 62, dg); }
  return c;
}

export function buildHair(mb, d, m, st, hero, opts = {}) {
  if (!st || st.none) return;
  const hs = d.hs, HY = d.headY, HZ = d.headZ;
  const hat = !!opts.hat, rnd = opts.rnd;
  const nc = hero ? 32 : 12, nS = hero ? 8 : 4, nH = (st.sideLen || st.backLen || st.frontLen) ? (hero ? 4 : 2) : 0;
  const p = [0, 0, 0], q = [0, 0, 0];
  const shoulderY = (d.shY + 0.035 * d.k - HY) / hs;        // head units
  mb.newGroup();
  const mark = mb.mark();
  const gl = st.tex === 'coily' || st.tex === 'curly' ? 0.04 : 0.16;
  const colNoise = new Float32Array(nc + 1); for (let i = 0; i < nc; i++) colNoise[i] = rnd() - 0.5; colNoise[nc] = colNoise[0];
  const partSide = (opts.partSide || 1);
  const yAt = (a, t) => m.base(a, t, q)[1];
  const thetaAt = () => Math.atan2(q[0], q[2] + 0.012);
  const nRows = nS + 1 + (nH > 0 ? 2 * nH + 1 : 1);       // outer scalp, hanging down, back up the inside (or a tuck under)
  const cols = [];
  for (let i = 0; i <= nc; i++) {
    const a = -PI + TAU * (i % nc) / nc;
    // end of the scalp path: where this meridian crosses the hairline
    let lo = 0.3, hi = 13.4;
    for (let k = 0; k < 18; k++) { const mid = (lo + hi) / 2; yAt(a, mid); if (q[1] > m.hairY(thetaAt())) lo = mid; else hi = mid; }
    const tEnd = (lo + hi) / 2;
    yAt(a, tEnd); const thEnd = thetaAt(), dg = Math.abs(thEnd) * 180 / PI;
    const fr = 1 - sstep(48, 72, dg), bk = sstep(100, 140, dg), sd = 1 - fr - bk;
    let tStart = 0;
    if (st.horseshoe) { const top = lerp(0.045, 0.074, sstep(60, 150, dg)); lo = 0.3; hi = tEnd; for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; if (yAt(a, mid) > top) lo = mid; else hi = mid; } tStart = (lo + hi) / 2; }
    const lenFree = (st.sideLen || 0) * sd + (st.backLen || 0) * bk;
    const lenFr = (st.frontLen || 0) * fr * (1 - 0.35 * Math.abs(Math.sin(a * 2.3 + partSide)));
    const len = lenFree + lenFr;
    let edge = st.front * fr + st.side * sd + st.back * bk;
    const jit = 1 + 0.10 * colNoise[i % nc];
    const P = [], V = [], SH = [], WH = [];
    const push = (x, y, z, v, sh, w) => { P.push(x, y, z); V.push(v); SH.push(sh); WH.push(w); };
    // outer scalp rows
    const nrm = [0, 0, 0];
    for (let j = 0; j <= nS; j++) {
      const sJ = j / nS;
      const t = lerp(tStart, tEnd, Math.pow(sJ, 0.85));
      m.base(a, t, p);
      let th = lerp(st.top, edge, Math.pow(sJ, 1.4)) * jit;
      if (st.horseshoe) th = edge * Math.sin(PI * clamp(sJ * 0.9 + 0.1, 0, 1)) * (dg < 55 ? 0 : sstep(55, 70, dg));
      if (st.part) { const pa = partSide * 0.55; th *= 1 - 0.35 * st.part * Math.exp(-Math.pow((a - pa) / 0.16, 2)) * (1 - sJ) * sstep(-0.2, 0.5, Math.cos(a)); }
      if (st.sweep) th *= 1 + 0.25 * st.sweep * Math.exp(-Math.pow((a + partSide * 0.5) / 0.6, 2)) * Math.sin(PI * sJ);
      if (st.round) th *= 0.75 + 0.5 * Math.sin(PI * clamp(sJ * 0.85 + 0.1, 0, 1));
      if (st.lump) th += st.lump * (rnd() - 0.5) * 2 * Math.sin(PI * sJ + 0.4);
      // the hairline itself is thin: short hair (and hair pulled back from the face) tapers to the skin
      const hang = len > 0.004 ? sstep(0.004, 0.03, len) : 0;
      th *= lerp(1, lerp(0.03, 1, hang), sstep(0.4, 1.0, sJ));
      if (hat) th = Math.min(th, p[1] > 0.035 ? 0.004 : th);
      if (j === 0 && !st.horseshoe) { p[0] = 0; p[2] = -0.01; }
      nrm[0] = p[0] - C0[0]; nrm[1] = p[1] - C0[1]; nrm[2] = p[2] - C0[2]; const l = Math.hypot(nrm[0], nrm[1], nrm[2]) || 1;
      push(p[0] + nrm[0] / l * th, p[1] + nrm[1] / l * th, p[2] + nrm[2] / l * th, 1 - 0.55 * sJ, lerp(1, 0.86, sJ), 1);
    }
    m.base(a, tEnd, p);
    nrm[0] = p[0] - C0[0]; nrm[1] = p[1] - C0[1]; nrm[2] = p[2] - C0[2]; { const l = Math.hypot(nrm[0], nrm[1], nrm[2]) || 1; nrm[0] /= l; nrm[1] /= l; nrm[2] /= l; }
    const hx0 = p[0], hy0 = p[1], hz0 = p[2];
    if (nH === 0) {
      push(hx0 + nrm[0] * 0.0006, hy0 - 0.001, hz0 + nrm[2] * 0.0006, 0.42, 0.5, 1);
    } else {
      const ex = P[nS * 3], ey = P[nS * 3 + 1], ez = P[nS * 3 + 2];
      const hang = [];
      for (let h = 1; h <= nH; h++) {
        const k = h / nH;
        if (len < 0.004) { hang.push([ex, ey, ez, 0.42, 0.8, 1]); continue; }
        // fringe: continue down the forehead
        const tF = m.tOfY(Math.max(m.browY + 0.004, hy0 - lenFr * k));
        m.base(a, Math.max(tEnd, tF), q);
        const thF = lerp(edge, 0.003, k) + 0.002;
        const fx = q[0] + nrm[0] * thF, fy = q[1], fz = q[2] + nrm[2] * thF + 0.002;
        // free hang: falls from the edge, spreads over the shoulders
        const drop = lenFree * k * (1 + 0.06 * colNoise[i % nc]);
        let hx = ex * (1 - 0.06 * k * (1 - (st.tuck || 0))), hy = ey - drop, hz = ez - 0.006 * k * bk;
        if (st.tex === 'wavy' || st.tex === 'curly') { hx *= 1 + 0.05 * Math.sin(k * 5 + i); hz += 0.004 * Math.sin(k * 6 + i * 1.7); }
        const below = Math.max(0, shoulderY - hy);
        if (below > 0) { hx *= 1 + below * 1.2 * sd; hz -= below * 0.35 * bk; }
        // keep clear of the ears: long hair passes over them with a little room
        { const wE = sstep(0.75, 0.95, Math.abs(Math.sin(a))) * Math.exp(-Math.pow((hy + 0.012) / 0.04, 2)); const mnx = 0.094 * wE; if (Math.abs(hx) < mnx) hx = Math.sign(hx || 1) * mnx; }
        if (hy < -0.11) { const rr = Math.hypot(hx, hz + 0.01), mn = 0.075 + 0.04 * sstep(-0.16, -0.24, hy); if (rr < mn) { hx *= mn / rr; hz = (hz + 0.01) * mn / rr - 0.01; } }
        const wF = lenFr > 0.004 ? fr : 0;
        const x = lerp(hx, fx, wF), y = lerp(hy, fy, wF), z = lerp(hz, fz, wF);
        hang.push([x, y, z, 0.45 - 0.43 * k, lerp(0.86, 0.74, k), sstep(shoulderY - 0.05, -0.12, y)]);
      }
      for (const h of hang) push(h[0], h[1], h[2], h[3], h[4], h[5]);
      // bottom edge, then back up the inside of the hair toward the head
      const lastH = hang[nH - 1];
      if (len < 0.004) {
        // no free length here: the hair simply ends on the skin at the hairline (no lip)
        for (let h = 0; h <= nH; h++) push(hx0 - nrm[0] * 0.0008, hy0 - 0.0006, hz0 - nrm[2] * 0.0008, 0.42, 0.85, 1);
      } else {
        push(lastH[0] * 0.985, lastH[1] - 0.002, (lastH[2] + 0.01) * 0.985 - 0.01, 0.02, 0.55, lastH[5]);
        for (let h = nH - 1; h >= 1; h--) {
          const [x, y, z, , , w] = hang[h - 1];
          const ri = Math.hypot(x, z + 0.01), inset = Math.min(0.012, ri * 0.12);
          const k2 = (ri - inset) / ri;
          push(x * k2, y, (z + 0.01) * k2 - 0.01, 0.3, 0.42, w);
        }
        push(hx0 - nrm[0] * 0.002, hy0 - 0.002, hz0 - nrm[2] * 0.002, 0.42, 0.4, 1);
      }
    }
    cols.push({ P, V, SH, WH });
  }
  const ids = mb.grid(nc, nRows - 1, (i, j) => {
    const c = cols[i], o = j * 3;
    ruv('hair', i / nc, c.V[j], T);
    return mb.v(c.P[o] * hs, HY + c.P[o + 1] * hs, HZ + c.P[o + 2] * hs, T[0], T[1], B.head, B.chest, c.WH[j], 0, c.SH[j], gl);
  });
  void ids;
  mb.orient(mark, 0, HY + 0.02 * hs, HZ);

  // add-ons
  const blob = (cx, cy, cz, rx, ry, rz, nu, nv, bone1, w, vTop = 0.9, vBot = 0.5) => {
    const mk = mb.mark(); mb.newGroup();
    mb.grid(nu, nv, (i, j) => {
      const lon = TAU * i / nu, lat = PI * (0.5 - j / nv), cl = Math.cos(lat);
      const x = cx + Math.cos(lon) * cl * rx, y = cy + Math.sin(lat) * ry, z = cz + Math.sin(lon) * cl * rz;
      ruv('hair', i / nu, lerp(vTop, vBot, j / nv), T);
      return mb.v(x * hs, HY + y * hs, HZ + z * hs, T[0], T[1], B.head, bone1, w, 0, lerp(1, 0.75, j / nv), gl);
    });
    mb.orient(mk, cx * hs, HY + cy * hs, HZ + cz * hs);
  };
  const tail = (bx, by, bz, dirx, dirz, len, r0, nu) => {
    const mk = mb.mark(); mb.newGroup();
    const nv = hero ? 6 : 3;
    mb.grid(nu, nv, (i, j) => {
      const k = j / nv, lon = TAU * i / nu;
      const r = r0 * (j === nv ? 0.25 : lerp(0.75, 1, Math.sin(PI * clamp(k * 0.9 + 0.12, 0, 1))) * lerp(1, 0.6, k));
      const out = 0.03 * Math.sin(PI * 0.5 * clamp(k * 2.2, 0, 1));
      const cx = bx + dirx * out, cy = by - len * k * k * 0.25 - len * k * 0.75 + 0.012 * Math.sin(PI * clamp(k * 3, 0, 1)), cz = bz + dirz * out - 0.01 * k * (dirz < 0 ? 1 : 0);
      ruv('hair', i / nu, lerp(0.5, 0.02, k), T);
      return mb.v((cx + Math.cos(lon) * r) * hs, HY + cy * hs, HZ + (cz + Math.sin(lon) * r) * hs, T[0], T[1], B.head, B.chest, sstep(shoulderY - 0.05, -0.10, cy), 0, lerp(1, 0.8, k), gl);
    });
    mb.orient(mk, bx * hs, HY + (by - len * 0.5) * hs, HZ + (bz + dirz * 0.02) * hs);
  };
  if (st.tail && !opts.noTail) { const ty = st.tailY !== undefined ? st.tailY : 0.02; m.base(PI, m.tOfY(ty + 0.01), p); tail(0, p[1] + 0.004, p[2] - 0.004, 0, -1, st.tail, 0.021, hero ? 8 : 5); }
  if (st.bun && !(hat && st.bunTop)) { if (st.bunTop) blob(0, 0.128, -0.03, st.bun, st.bun * 0.8, st.bun, hero ? 8 : 6, hero ? 5 : 4, B.head, 1); else { m.base(PI, m.tOfY(0.035), p); blob(0, p[1] - 0.004, p[2] - st.bun * 0.55, st.bun * 1.05, st.bun, st.bun * 0.85, hero ? 8 : 6, hero ? 5 : 4, B.head, 1); } }
  if (st.pig) for (const s of [1, -1]) { m.base(s * 1.95, m.tOfY(0.0), p); tail(p[0] + s * 0.006, p[1] + 0.002, p[2], s, -0.2, st.pig, 0.017, hero ? 7 : 5); }
}
