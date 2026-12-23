// CouchCape people (from the owner's MyLifeVR people kit): the head. A lofted skull (keyed cross-sections) with warped rows that follow the eyelids and the
// lip line, then sculpted with soft brushes (sockets, brow, nose, cheeks, lips, chin). Eyes are real openings with
// eyeballs behind them; the mouth is a slit that opens with the jaw bone. All units here are "head units" (meters on
// an average adult head, origin on the eye line at the middle of the skull); the builder scales them to the person.
import { B, clamp, lerp, sstep, crom } from './core.js';
import { ruv } from './atlas.js';

const PI = Math.PI;
const T = [0, 0];

//              top     d1      d2      d3      d4      fore    brow    eye     cheek   nose    mouth   chinU   chin    chinB   under   throat  n1      n2      n3
const K_YF = [0.1195, 0.1165, 0.1080, 0.0930, 0.0720, 0.0480, 0.0220, 0.0000, -0.0250, -0.0460, -0.0660, -0.0880, -0.1080, -0.1190, -0.1180, -0.1280, -0.1550, -0.1850, -0.2250];
const K_YB = [0.1195, 0.1150, 0.1050, 0.0880, 0.0640, 0.0360, 0.0080, -0.0180, -0.0400, -0.0580, -0.0700, -0.0780, -0.0840, -0.0880, -0.0950, -0.1100, -0.1400, -0.1650, -0.2000];
const K_ZF = [-0.005, 0.0300, 0.0560, 0.0750, 0.0880, 0.0945, 0.0965, 0.0900, 0.0920, 0.0935, 0.0930, 0.0870, 0.0860, 0.0720, 0.0430, 0.0330, 0.0360, 0.0400, 0.0430];
const K_ZB = [-0.015, -0.050, -0.074, -0.090, -0.099, -0.102, -0.100, -0.094, -0.082, -0.066, -0.056, -0.050, -0.048, -0.047, -0.048, -0.052, -0.060, -0.066, -0.070];
const K_W = [0.004, 0.0340, 0.0530, 0.0660, 0.0740, 0.0770, 0.0765, 0.0740, 0.0720, 0.0675, 0.0610, 0.0545, 0.0480, 0.0430, 0.0455, 0.0480, 0.0520, 0.0560, 0.0590];
const K_EF = [1, 1, 1, 0.95, 0.9, 0.85, 0.8, 0.78, 0.78, 0.80, 0.82, 0.82, 0.82, 0.9, 1, 1, 1, 1, 1];
const K_EX = [1, 1, 1, 1, 0.97, 0.95, 0.93, 0.92, 0.92, 0.92, 0.94, 0.96, 0.97, 0.98, 1, 1, 1, 1, 1];
const K_CHINB = 13, K_EYE = 7;

export const HEAD_Y0 = -0.235, HEAD_Y1 = 0.125;

/**
 * Face parameters -> head model (pure functions used by the mesh builder, the hair builder and the painters).
 */
export function makeHeadModel(f) {
  const fy = lerp(1, 0.87, f.child) * f.faceLen;           // lower face length
  const YF = K_YF.slice(), YB = K_YB.slice(), ZF = K_ZF.slice(), ZB = K_ZB.slice(), W = K_W.slice(), EF = K_EF.slice(), EX = K_EX.slice();
  const jaw = lerp(0.95, 1.045, f.male) * f.jawW * lerp(1, 0.93, f.child) * (1 + 0.07 * f.heavy);
  for (let i = 8; i <= 14; i++) { YF[i] *= fy; YB[i] *= lerp(1, fy, 0.6); }
  // keep the neck attached under the shorter face
  const drop = 0.119 * (1 - fy);
  for (let i = 15; i < 19; i++) { YF[i] += drop; YB[i] += drop * 0.6; }
  for (let i = 0; i <= 6; i++) { W[i] *= f.faceW * lerp(1, 1.03, f.child); }
  W[7] *= f.faceW; W[8] *= f.faceW * (1 + 0.02 * f.cheek);
  W[9] *= lerp(f.faceW, jaw, 0.5) * (1 + 0.03 * f.cheek); W[10] *= jaw * (1 + 0.03 * f.cheek); W[11] *= jaw; W[12] *= jaw * f.chinW; W[13] *= jaw * f.chinW;
  EX[12] = lerp(0.99, 0.95, f.male); EX[13] = lerp(1.0, 0.97, f.male);
  ZF[6] += 0.0012 * f.male; ZF[12] += (f.chinProj - 1) * 0.006 - 0.004 * f.child; ZF[13] += (f.chinProj - 1) * 0.005 - 0.004 * f.child; ZF[11] -= 0.002 * f.child;
  ZF[14] += 0.014 * f.heavy + 0.004 * f.old; YF[14] -= 0.006 * f.heavy; W[14] += 0.008 * f.heavy; W[15] += 0.006 * f.heavy; ZF[15] += 0.008 * f.heavy;
  const nk = lerp(lerp(0.86, 1, f.male), 0.80, f.child) * (1 + 0.1 * f.heavy);
  for (let i = 15; i < 19; i++) { W[i] *= nk; const c = (ZF[i] + ZB[i]) / 2; ZF[i] = c + (ZF[i] - c) * nk; ZB[i] = c + (ZB[i] - c) * nk; }
  for (const [i, u] of [[12, 0.15], [13, 0.4], [14, 0.75]]) { const q = lerp(1, nk, u); const c = (ZF[i] + ZB[i]) / 2; ZB[i] = c + (ZB[i] - c) * q; if (i === 14) W[i] *= q; }
  W[14] = Math.min(W[14], Math.max(W[13], W[15]) + 0.002);
  ZF[4] *= f.foreSlope; ZF[5] += (f.foreSlope - 1) * 0.02;

  const m = { f, fy, YF, YB, ZF, ZB, W };
  // feature layout
  m.eyeX = 0.0315 * f.eyeGap; m.eyeY = 0; m.eyeZ = 0.066; m.rLid = 0.0150; m.rBall = 0.0138;
  const ew = f.eyeSize;
  m.xIn = m.eyeX - 0.0150 * ew; m.xOut = m.eyeX + 0.0135 * ew;
  m.hU = 0.0047 * ew * f.eyeOpen; m.hL = 0.0050 * ew * f.eyeOpen; m.tilt = 0.0010 * f.eyeTilt;
  m.browY = 0.0215 + 0.002 * (1 - f.male);
  m.noseTipY = -0.0345 * f.noseLen * fy; m.noseSubY = -0.0465 * f.noseLen * fy; m.noseW = f.noseW; m.noseH = 0.0235 * f.noseProj * lerp(1, 0.78, f.child);
  m.mouthY = -0.0668 * fy * lerp(1, 0.985, f.child); m.mouthW = 0.0245 * f.mouthW; m.lip = f.lipFull;
  m.chinY = -0.102 * fy;

  const tmp = [0, 0, 0];
  m.base = (a, t, out) => {
    const yF = crom(YF, t), yB = crom(YB, t), zF = crom(ZF, t), zB = crom(ZB, t), w = crom(W, t), ef = crom(EF, t), ex = crom(EX, t);
    const s = Math.sin(a), c = Math.cos(a), zc = zF * 0.47 + zB * 0.53;
    out[0] = w * Math.sign(s) * Math.pow(Math.abs(s), ex);
    out[2] = c >= 0 ? zc + (zF - zc) * Math.pow(c, ef) : zc - (zc - zB) * Math.pow(-c, 0.92);
    out[1] = yF + (yB - yF) * (1 - c) * 0.5;
    return out;
  };
  m.tOfY = y => {                           // front-profile y -> key parameter (top .. chin bottom)
    let lo = 0, hi = K_CHINB;
    if (y >= YF[0]) return 0; if (y <= YF[K_CHINB]) return K_CHINB;
    for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; if (crom(YF, mid) > y) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  };
  m.aOfX = (x, t) => { const w = crom(W, t), ex = crom(EX, t); return Math.sign(x) * Math.asin(Math.pow(clamp(Math.abs(x) / w, 0, 1), 1 / ex)); };
  // region uv (0..1) of a head-space point (cylindrical wrap, the face gets the larger share)
  m.headUV = (x, y, z, out) => {
    const th = Math.atan2(x, z + 0.012), s = Math.abs(th) / PI;
    const g = s <= 1 / 3 ? 1.86 * s : 0.62 + (s - 1 / 3) * 0.57;
    out[0] = 0.5 + 0.5 * Math.sign(th) * g; out[1] = (y - HEAD_Y0) / (HEAD_Y1 - HEAD_Y0);
    return out;
  };
  m.thetaOfU = u => { const g = Math.abs(u - 0.5) * 2; const s = g <= 0.62 ? g / 1.86 : 1 / 3 + (g - 0.62) / 0.57; return Math.sign(u - 0.5) * s * PI; };
  // face-plane (x, y) -> point on the unsculpted surface
  m.facePoint = (x, y, out) => {
    let t = m.tOfY(y), a = 0;
    for (let i = 0; i < 4; i++) { a = m.aOfX(x, t); const yF = y - (crom(YB, t) - crom(YF, t)) * (1 - Math.cos(a)) * 0.5; t = m.tOfY(yF); }
    return m.base(a, t, out);
  };
  m.faceUV = (x, y, out) => { m.facePoint(x, y, tmp); return m.headUV(tmp[0], tmp[1], tmp[2], out); };
  // eyelid edges; e = -1 inner corner .. +1 outer corner
  m.lidY = (which, e) => {
    const ec = clamp(e, -1, 1), cy = m.eyeY + m.tilt * ec;
    if (Math.abs(e) >= 1) return cy;
    const yU = cy + m.hU * Math.pow(1 - e * e, 0.72) * (1 - 0.14 * e), yL = cy - m.hL * Math.pow(1 - e * e, 0.85) * (1 + 0.18 * e);
    return which === 0 ? yU : which === 2 ? yL : (yU + yL) * 0.5;
  };
  m.eOfX = ax => (ax - m.xIn) / (m.xOut - m.xIn) * 2 - 1;
  m.xOfE = e => m.xIn + (e + 1) * 0.5 * (m.xOut - m.xIn);
  // hairline height as a function of the wrap angle theta (radians, 0 = front)
  const HL = f.hairline || [[0, 0.079], [20, 0.081], [38, 0.077], [52, 0.058], [62, 0.028], [70, 0.004], [76, -0.012], [81, 0.0], [86, 0.024], [98, 0.024], [106, -0.010], [118, -0.045], [140, -0.068], [180, -0.078]];
  m.hairY = th => {
    const dgr = Math.abs(th) * 180 / PI;
    let i = 0; while (i < HL.length - 2 && dgr > HL[i + 1][0]) i++;
    const u = clamp((dgr - HL[i][0]) / (HL[i + 1][0] - HL[i][0]), 0, 1);
    let y = lerp(HL[i][1], HL[i + 1][1], u * u * (3 - 2 * u));
    if (dgr < 60) y += (f.foreH - 1) * 0.07 + f.recede * 0.02 * Math.exp(-((dgr - 34) * (dgr - 34)) / 220);
    return y;
  };
  return m;
}

/* soft brush sculpt of one point; p = base position (modified in place), a = ring angle */
function sculpt(m, p, a) {
  const f = m.f, x = p[0], y = p[1], ax = Math.abs(x), sx = x < 0 ? -1 : 1;
  const wf = sstep(-0.15, 0.4, Math.cos(a));
  if (wf <= 0) return;
  let dz = 0, dx = 0, dy = 0;
  const G = (u, v) => Math.exp(-u * u - v * v);
  // eye sockets
  dz -= 0.0060 * G((ax - m.eyeX) / 0.022, (y - 0.003) / 0.016);
  dz -= 0.0018 * G((ax - 0.0160) / 0.007, (y + 0.001) / 0.010);
  dz -= 0.0015 * G((ax - 0.052) / 0.012, (y - 0.004) / 0.014);
  // brow ridge and glabella
  const br = (0.0022 + 0.0030 * f.male - 0.001 * f.child) * f.brow;
  dz += br * Math.exp(-((y - 0.0205) * (y - 0.0205)) / (0.0085 * 0.0085)) * (1 - sstep(0.03, 0.064, ax));
  // temples: slightly hollow beside the brow
  dx -= sx * 0.002 * G((ax - 0.066) / 0.012, (y - 0.03) / 0.03) * (1 - f.child);
  // cheekbones
  // (the zygomatic line rises toward the ear; a soft buccal fill below keeps it from reading as a crease)
  const cb = G((ax - 0.050) / 0.018, (y + 0.020 - (ax - 0.050) * 0.45) / 0.017) * f.cheekbone;
  dz += 0.0030 * cb; dx += sx * 0.0016 * cb;
  const bf = G((ax - 0.046) / 0.020, (y + 0.044 * m.fy) / 0.020);
  dz += 0.0030 * bf * (1 - 0.4 * f.old); dx += sx * 0.0016 * bf;
  // cheek fullness (children, heavier faces) or hollow (lean, older)
  const cf = f.cheek;
  const ck = G((ax - 0.041) / 0.022, (y + 0.050 * m.fy) / 0.024);
  dz += 0.0055 * cf * ck; dx += sx * 0.003 * cf * ck;
  // nose
  {
    const yTop = 0.013, yTip = m.noseTipY, ySub = m.noseSubY, hT = m.noseH;
    let h = 0, w = 0.008;
    if (y < yTop + 0.006 && y > ySub - 0.009) {
      if (y >= yTip) {
        const u = clamp((yTop - y) / (yTop - yTip), 0, 1);
        h = hT * (0.15 + 0.85 * Math.pow(u, 1.12)) + f.noseBridge * 0.0028 * Math.sin(PI * clamp(u * 1.1, 0, 1));
        h *= sstep(yTop + 0.006, yTop - 0.006, y);
        w = lerp(0.0078, 0.0104, sstep(0.15, 0.95, u)) * lerp(1, m.noseW, u);
      } else {
        const v = clamp((yTip - y) / (yTip - ySub), 0, 1);
        h = hT * (1 - 0.70 * Math.pow(v, 1.7));
        if (y < ySub) h = hT * 0.30 * (1 - sstep(0, 0.008, ySub - y));
        w = 0.0104 * m.noseW * lerp(1, 0.72, v);
      }
      const s = ax / w;
      dz += h * (1 / (1 + Math.pow(s, 3.2))) * (1 - sstep(2.0, 3.4, s));
    }
    // alae (nostril wings), the crease where they meet the cheek, nostril undersides
    const yA = yTip - 0.0032, xA = 0.0132 * m.noseW;
    const al = G((ax - xA) / 0.0062, (y - yA) / 0.0060);
    dz += 0.0082 * al * lerp(1, 0.85, f.child); dx += sx * 0.0018 * al;
    dz -= 0.0016 * G((ax - xA - 0.0075) / 0.004, (y - yA - 0.001) / 0.006);
    dz -= 0.0022 * G((ax - 0.0062 * m.noseW) / 0.0034, (y - ySub - 0.0028) / 0.0026);
  }
  // mouth: dental arch, philtrum, upper lip (cupid's bow), lip line, lower lip, the dip under it, chin
  {
    const my = m.mouthY, mw = m.mouthW, lf = m.lip;
    const xr = ax / mw;
    const tpU = Math.max(0, 1 - xr * xr), tpL = Math.pow(Math.max(0, 1 - xr * xr), 1.4);
    dz += 0.0050 * G(x / 0.034, (y - my) / 0.024);
    // philtrum: two soft ridges with a groove between, from the nose to the lip border
    const inPh = sstep(m.noseSubY - 0.001, m.noseSubY - 0.004, y) * sstep(my + 0.004, my + 0.0075, y);
    dz += inPh * (0.0006 * Math.exp(-Math.pow((ax - 0.0052) / 0.0022, 2)) - 0.0006 * Math.exp(-Math.pow(x / 0.0026, 2)));
    const bow = 0.0009 * Math.exp(-Math.pow((ax - 0.0055) / 0.003, 2)) - 0.0004 * Math.exp(-x * x / 0.000004);
    const uTop = my + 0.0060 * lf + bow;
    // upper lip: a wedge that is fullest just under the border and rolls into the line
    const uu = (y - my) / (uTop - my);
    if (uu > -0.2 && uu < 1.6) dz += 0.0034 * lf * tpU * Math.exp(-Math.pow((uu - 0.72) / 0.42, 2));
    dz -= 0.0022 * Math.exp(-Math.pow((y - my) / 0.0013, 2)) * (1 - sstep(0.85, 1.12, xr));
    // lower lip: rounder and fuller in the middle
    const lu = (my - y) / (0.0085 * lf);
    if (lu > -0.3 && lu < 1.8) dz += 0.0046 * lf * tpL * Math.exp(-Math.pow((lu - 0.5) / 0.45, 2));
    dz -= 0.0030 * G(x / 0.020, (y - (my - 0.0165)) / 0.0058);
    dz += 0.0042 * f.chinProj * G(x / 0.020, (y - m.chinY) / 0.013);
    // mouth corners tuck in
    dz -= 0.0020 * G((ax - mw - 0.0015) / 0.005, (y - my) / 0.006);
    // older faces: soft fold from the nose wing toward the mouth corner
    if (f.old > 0) { const u = clamp((m.noseTipY - y) / (m.noseTipY - my), 0, 1.2); const fx = lerp(0.019, mw + 0.008, u); dz -= 0.0014 * f.old * Math.exp(-Math.pow((ax - fx) / 0.0045, 2)) * sstep(-0.05, 0.1, u) * (1 - sstep(1.0, 1.25, u)); }
  }
  // jaw corner
  dx += sx * 0.0025 * (0.5 + 0.5 * f.male) * G((Math.abs(a) - 1.35) / 0.3, (y + 0.085 * m.fy) / 0.02);
  p[0] += dx * wf; p[1] += dy * wf; p[2] += dz * wf;
  // eyelids: pull the surface onto the eyeball near the opening, and never let the face cut into the eyeball
  {
    const ex = ax - m.eyeX, ey = y - m.eyeY;
    const R = m.rLid, d2 = R * R - ex * ex - ey * ey;
    if (d2 > 0 && wf > 0) {
      const zs = m.eyeZ + Math.sqrt(d2);
      const q = Math.sqrt((ex / 0.0165) * (ex / 0.0165) + (ey / 0.0085) * (ey / 0.0085));
      const pull = (1 - sstep(0.8, 1.15, q)) * wf;
      p[2] = Math.max(p[2], zs);
      p[2] = lerp(p[2], zs, pull);
    }
  }
}

/**
 * Adds the head (with neck, eyes, ears, mouth pocket) to the mesh builder. Returns layout info for painters / hair.
 */
export function buildHead(mb, d, m, hero) {
  const f = m.f, hs = d.hs, HX = 0, HY = d.headY, HZ = d.headZ;
  const SKIN = 0.6;
  // ----- columns -----
  const nIn = hero ? 4 : 2, nEye = hero ? 6 : 3, nRest = hero ? 9 : 6, half = nIn + nEye + nRest, cols = half * 2;
  const tEye = K_EYE;
  const aIn = Math.abs(m.aOfX(m.xIn, tEye)), aOut = Math.abs(m.aOfX(m.xOut, tEye));
  const stepE = (aOut - aIn) / nEye, pw = Math.log(stepE * 1.3 / (PI - aOut)) / Math.log(1 / nRest);
  const colA = new Float32Array(cols + 1);
  for (let i = 0; i <= half; i++) {
    let a;
    if (i <= nIn) a = aIn * i / nIn; else if (i <= nIn + nEye) a = aIn + stepE * (i - nIn); else a = aOut + (PI - aOut) * Math.pow((i - nIn - nEye) / nRest, pw);
    colA[half + i] = a; colA[half - i] = -a;
  }
  const iIn = nIn, iOut = nIn + nEye;         // (per side, counted from the centre column)
  // ----- rows -----
  const rows = [];
  const fyv = y => (y < -0.005 ? y * m.fy : y);
  const add = (y, kind = '') => rows.push({ t: m.tOfY(y), y, kind });
  const addT = t => rows.push({ t, y: null, kind: '' });
  if (hero) {
    for (const t of [0, 0.7, 1.4, 2.2, 3, 4]) addT(t);
    for (const y of [0.054, 0.036, 0.0235, 0.0130]) add(y);
    add(m.eyeY + 0.0065, 'U'); add(m.eyeY + 0.001, 'M'); add(m.eyeY - 0.0045, 'L');
    for (const y of [-0.0110, -0.0185, -0.0260]) add(y);
    const nt = m.noseTipY, ns = m.noseSubY, my = m.mouthY;
    add(nt + 0.0035); add(nt - 0.0020); add(lerp(nt, ns, 0.62)); add(ns); add(lerp(ns, my, 0.30)); add(lerp(ns, my, 0.60)); add(my + 0.0048 * m.lip); add(my + 0.0018);
    add(my, 'lipU'); add(my, 'lipL');
    add(my - 0.0030); add(my - 0.0075 * m.lip); add(my - 0.0125); add(my - 0.0190); add(lerp(my, K_YF[K_CHINB] * m.fy, 0.55)); add(lerp(my, K_YF[K_CHINB] * m.fy, 0.78)); add(lerp(my, K_YF[K_CHINB] * m.fy, 0.93));
    for (const t of [13, 13.5, 14, 15, 16, 17, 18]) addT(t);
  } else {
    for (const t of [0, 1.1, 2.2, 3.2, 4.2]) addT(t);
    for (const y of [0.040, 0.021, 0.008, -0.008, -0.022]) add(y);
    const nt = m.noseTipY, ns = m.noseSubY, my = m.mouthY;
    add(nt); add(ns); add(lerp(ns, my, 0.6)); add(my, 'lipU'); add(my, 'lipL'); add(my - 0.008); add(my - 0.019); add(lerp(my, K_YF[K_CHINB] * m.fy, 0.7));
    for (const t of [13, 14, 15, 16.5, 18]) addT(t);
  }
  void fyv;
  // keep rows strictly ordered from the crown down (feature rows can cross on unusual faces)
  for (let i = 1; i < rows.length; i++) if (rows[i].t < rows[i - 1].t + 0.02 && !(rows[i].kind === 'lipL' || rows[i].kind === 'M' || rows[i].kind === 'L')) { if (rows[i].kind) { rows[i - 1].t = Math.min(rows[i - 1].t, rows[i].t - 0.02); } else { rows.splice(i, 1); i--; } }
  const nR = rows.length;
  const jU = rows.findIndex(r => r.kind === 'U'), jM = jU + 1, jL = jU + 2;
  const jLipU = rows.findIndex(r => r.kind === 'lipU'), jLipL = jLipU + 1;
  const Weye = crom(m.W, tEye), EXeye = K_EX[tEye];
  const yU0 = hero ? rows[jU].y : 0, yM0 = hero ? rows[jM].y : 0, yL0 = hero ? rows[jL].y : 0;

  // ----- vertices -----
  const p = [0, 0, 0], q = [0, 0, 0];
  const ids = new Int32Array((cols + 1) * nR);
  const vx0 = mb.count; void vx0;
  mb.newGroup();
  const mark = mb.mark();
  const lidPts = { U: [], L: [] };
  for (let j = 0; j < nR; j++) {
    const row = rows[j];
    for (let i = 0; i <= cols; i++) {
      const a = colA[i], ci = Math.abs(i - half);
      let t = row.t, weld = -1;
      // eyelid row warp
      if (hero && row.y !== null && j >= jU - 2 && j <= jL + 2 && ci < half - 2) {
        const xn = Weye * Math.pow(Math.sin(Math.abs(a)), EXeye);
        const e = ci === iIn ? -1 : ci === iOut ? 1 : m.eOfX(xn);
        const fo = 1 - sstep(1, 1.9, Math.abs(e));
        const oU = (m.lidY(0, e) - yU0) * fo, oM = (m.lidY(1, e) - yM0) * fo, oL = (m.lidY(2, e) - yL0) * fo;
        let off = 0;
        if (j === jU) off = oU; else if (j === jM) off = oM; else if (j === jL) off = oL;
        else if (j === jU - 1) off = oU * 0.5; else if (j === jU - 2) off = oU * 0.18;
        else if (j === jL + 1) off = oL * 0.5; else if (j === jL + 2) off = oL * 0.18;
        if (off !== 0) t = m.tOfY(row.y + off);
        if ((j === jM || j === jL) && (ci === iIn || ci === iOut)) weld = ids[jU * (cols + 1) + i];
      }
      m.base(a, t, p);
      const xn2 = Math.abs(p[0]);
      // lip slit: the lower edge is welded to the upper edge outside the mouth
      if (j === jLipL && xn2 >= m.mouthW - 0.0005) weld = ids[jLipU * (cols + 1) + i];
      if (weld >= 0) { ids[j * (cols + 1) + i] = weld; continue; }
      m.headUV(p[0], p[1], p[2], T);
      if (i === 0) T[0] = 0; else if (i === cols) T[0] = 1;
      const bu = T[0], bv = T[1];
      q[0] = p[0]; q[1] = p[1]; q[2] = p[2];
      sculpt(m, q, a);
      const x = q[0], y = q[1], z = q[2], ax = Math.abs(p[0]), sx = p[0] < 0 ? -1 : 1, by = p[1];
      // ---- skin weights ----
      const back = (1 - Math.cos(a)) * 0.5;
      const yTop = lerp(-0.125, -0.085, back) + 0.119 * (1 - m.fy) * (1 - back);
      let b0 = B.head, b1 = B.neck, w = sstep(yTop - 0.055, yTop, by), bul = 0;
      if (w < 0.999) bul = 0.7 * Math.hypot(x, z + 0.012) * hs;
      if (by < yTop - 0.055) { b0 = B.neck; b1 = B.chest; w = sstep(yTop - 0.118, yTop - 0.055, by); }
      else if (w >= 0.999) {
        // jaw
        const my = m.mouthY, mw = m.mouthW, lat = 1 - sstep(0.6, 1.3, Math.abs(a));
        let jw = 0;
        const c2 = Math.max(0, 1 - (ax / mw) * (ax / mw));
        if (j >= jLipL) {
          const below = sstep(my + 0.002, my - 0.012, by);
          const inside = ax < mw ? lerp(0.4, 0.92, c2) : 0.4 * (1 - sstep(mw, mw + 0.02, ax));
          jw = lat * Math.max(below, inside * (1 - sstep(0, 0.012, my - by)));
          if (row.y === null) jw *= row.t <= 13.5 ? 1 : row.t <= 14 ? 0.6 : 0.15;
        } else if (by < my + 0.012) {
          jw = 0.4 * sstep(mw * 0.6, mw, ax) * (1 - sstep(mw, mw + 0.02, ax)) * (1 - sstep(0, 0.012, by - my));
        }
        if (jw > 0.004) { b0 = B.jaw; b1 = B.head; w = jw; }
        // upper eyelid
        if (hero && (j === jU || j === jU - 1) && ci > iIn && ci < iOut) {
          const e = m.eOfX(ax), wl = Math.pow(Math.max(0, 1 - e * e), 0.6) * (j === jU ? 1 : 0.3);
          b0 = B.lids; b1 = B.head; w = wl;
        }
      }
      let shade = 1;
      if (row.y === null && row.t > 13.2) shade = lerp(0.70, 1, sstep(13.4, 17.5, row.t) * 0.7 + 0.3 * back);   // under the jaw
      const vi = mb.v(HX + x * hs, HY + y * hs, HZ + z * hs, 0, 0, b0, b1, w, bul, shade, SKIN);
      ruv('head', bu, bv, T); mb.uv[vi * 2] = T[0]; mb.uv[vi * 2 + 1] = T[1];
      ids[j * (cols + 1) + i] = vi;
      // ---- expression morphs (smile, brow) ----
      const wfr = sstep(-0.1, 0.4, Math.cos(a));
      if (wfr > 0) {
        const my = m.mouthY, mw = m.mouthW, G = (u, v) => Math.exp(-u * u - v * v);
        const gC = G((ax - mw) / 0.014, (by - my) / 0.012), gK = G((ax - 0.040) / 0.020, (by + 0.032) / 0.018), gL = G((ax - m.eyeX) / 0.014, (by + 0.0075) / 0.005);
        const st = (ax / mw) * Math.exp(-Math.pow((by - my) / 0.010, 2)) * (ax < mw ? 1 : 0);
        const o = vi * 3;
        mb.mA[o] = (sx * (0.0036 * gC + 0.0014 * st + 0.0010 * gK)) * hs * wfr;
        mb.mA[o + 1] = (0.0046 * gC + 0.0022 * gK + 0.0010 * gL * (j >= jL ? 1 : 0)) * hs * wfr;
        mb.mA[o + 2] = (-0.0016 * gC + 0.0018 * gK) * hs * wfr;
        const gB = G((ax - 0.016) / 0.012, (by - 0.0225) / 0.011), gO = G((ax - 0.046) / 0.012, (by - 0.024) / 0.010);
        mb.mB[o + 1] = (0.0032 * gB - 0.0008 * gO) * hs * wfr;
        mb.mB[o + 2] = 0.0006 * gB * hs * wfr;
      }
      if (hero && ci >= iIn && ci <= iOut) { if (j === jU) lidPts.U.push([sx, bu, bv]); if (j === jL) lidPts.L.push([sx, bu, bv]); }
    }
  }
  // ----- faces -----
  for (let j = 0; j < nR - 1; j++) for (let i = 0; i < cols; i++) {
    if (j === jLipU) continue;
    if (hero && (j === jU || j === jM)) { const c0 = Math.min(Math.abs(i - half), Math.abs(i + 1 - half)); if (c0 >= iIn && c0 < iOut) continue; }
    const a = ids[j * (cols + 1) + i], b = ids[j * (cols + 1) + i + 1], c = ids[(j + 1) * (cols + 1) + i + 1], e = ids[(j + 1) * (cols + 1) + i];
    // split quads symmetrically about the centre line
    if (i < half) { mb.tri(a, e, c); mb.tri(a, c, b); } else { mb.tri(a, e, b); mb.tri(e, c, b); }
  }
  mb.orient(mark, HX, HY, HZ);

  // ----- eyeballs, socket backing, mouth pocket -----
  const eg = mb.newGroup(); void eg;
  if (hero) {
    for (let s = 0; s < 2; s++) {
      const sx = s ? -1 : 1, bone = s ? B.eyeR : B.eyeL, R = m.rBall;
      const mk = mb.mark();
      const nu = 8, nv = 6;
      mb.grid(nu, nv, (i, j) => {
        const lon = lerp(-68, 68, i / nu) * PI / 180, lat = lerp(52, -52, j / nv) * PI / 180;
        const x = Math.sin(lon) * Math.cos(lat) * R, y = Math.sin(lat) * R, z = Math.cos(lon) * Math.cos(lat) * R;
        ruv('eye', 0.5 + x / (2.1 * R), 0.5 + y / (2.1 * R), T);
        // upper-lid shadow and darker corners, baked
        const shade = lerp(1, 0.60, sstep(-0.001, 0.0075, y)) * (1 - 0.30 * Math.pow(Math.abs(x) / (0.95 * R), 2));
        return mb.v(HX + (sx * m.eyeX + x) * hs, HY + (m.eyeY + y) * hs, HZ + (m.eyeZ + z) * hs, T[0], T[1], bone, bone, 1, 0, shade, 0.45);
      });
      mb.orient(mk, HX + sx * m.eyeX * hs, HY, HZ + m.eyeZ * hs);
      // backing so the gaps at the corners never show through
      const mk2 = mb.mark();
      ruv('mouth', 0.5, 0.25, T);
      const zb = m.eyeZ + 0.30 * R, x0 = sx * (m.eyeX - 0.019), x1 = sx * (m.eyeX + 0.017);
      const a = mb.v(HX + x0 * hs, HY + 0.011 * hs, HZ + zb * hs, T[0], T[1], B.head, B.head, 1, 0, 0.8, 0);
      const b = mb.v(HX + x1 * hs, HY + 0.011 * hs, HZ + (zb - 0.004) * hs, T[0], T[1], B.head, B.head, 1, 0, 0.8, 0);
      const c = mb.v(HX + x1 * hs, HY - 0.010 * hs, HZ + (zb - 0.004) * hs, T[0], T[1], B.head, B.head, 1, 0, 0.8, 0);
      const e = mb.v(HX + x0 * hs, HY - 0.010 * hs, HZ + zb * hs, T[0], T[1], B.head, B.head, 1, 0, 0.8, 0);
      mb.quad(a, b, c, e);
      mb.orient(mk2, HX + sx * m.eyeX * hs, HY, HZ);
    }
  }
  {
    // dark pocket behind the lips
    const mk = mb.mark(); mb.newGroup();
    ruv('mouth', 0.5, 0.75, T);
    m.facePoint(0, m.mouthY, p);
    const z = p[2] - 0.005, w = m.mouthW * 0.98;
    const a = mb.v(HX - w * hs, HY + (m.mouthY + 0.004) * hs, HZ + (z - 0.006) * hs, T[0], T[1], B.head, B.head, 1, 0, 1, 0);
    const b = mb.v(HX + w * hs, HY + (m.mouthY + 0.004) * hs, HZ + (z - 0.006) * hs, T[0], T[1], B.head, B.head, 1, 0, 1, 0);
    const c = mb.v(HX + w * hs, HY + (m.mouthY - 0.016) * hs, HZ + (z - 0.008) * hs, T[0], T[1], B.jaw, B.head, 0.6, 0, 1, 0);
    const e = mb.v(HX - w * hs, HY + (m.mouthY - 0.016) * hs, HZ + (z - 0.008) * hs, T[0], T[1], B.jaw, B.head, 0.6, 0, 1, 0);
    mb.quad(a, b, c, e);
    mb.orient(mk, HX, HY + m.mouthY * hs, HZ);
  }
  // ----- ears -----
  for (let s = 0; s < 2; s++) {
    const sx = s ? -1 : 1;
    const mk = mb.mark(); mb.newGroup();
    const eh = 0.031 * f.earSize, ewd = 0.031 * f.earSize;
    const ecy = -0.011, ecz = -0.004;
    m.base(sx * 1.62, m.tOfY(ecy + 0.004), p);
    const ex0 = Math.abs(p[0]) - 0.003;
    const nu = hero ? 5 : 3, nv = hero ? 7 : 4;
    const ang = 0.30;                              // how far the ear stands off the head (radians)
    for (let layer = 0; layer < 2; layer++) {
      const mk2 = mb.mark();
      mb.grid(nu, nv, (i, j) => {
        const u = i / nu, qy = lerp(1, -1, j / nv);
        const prof = Math.pow(Math.max(0, 1 - qy * qy), 0.55) * (qy < 0 ? lerp(0.62, 1, 1 + qy) : 1);
        const front = 0.006 * (1 - Math.abs(qy)) * 0.3;
        const l = front + u * (ewd * prof + 0.0015);
        // dish shape: concha low, rim raised
        const bowl = -0.0055 * Math.exp(-Math.pow((u - 0.36) / 0.22, 2) - Math.pow((qy + 0.1) / 0.5, 2)) + 0.0040 * sstep(0.68, 1, u) * (1 - 0.6 * sstep(0, -0.8, qy));
        const out = layer === 0 ? bowl : -0.0032 * (0.3 + 0.7 * Math.sin(PI * clamp(u, 0, 1)));
        const lx = Math.sin(ang) * l + Math.cos(ang) * out, lz = -Math.cos(ang) * l + Math.sin(ang) * out;
        const y = ecy + qy * eh - 0.004 * u * (1 - qy * qy);
        ruv('ear', layer === 0 ? 0.05 + 0.9 * u : 0.95, 0.5 + 0.5 * qy * 0.95, T);
        return mb.v(HX + sx * (ex0 + lx) * hs, HY + y * hs, HZ + (ecz + 0.012 + lz) * hs, T[0], T[1], B.head, B.head, 1, 0, layer === 0 ? lerp(0.82, 1, u) : 0.8, SKIN);
      });
      const sg = layer === 0 ? -1 : 1;           // the front layer faces out and forward, the back layer the other way
      mb.orient(mk2, HX + sx * (ex0 + sg * Math.cos(ang) * 0.05) * hs, HY + ecy * hs, HZ + (ecz + sg * Math.sin(ang) * 0.05) * hs);
    }
    void mk;
  }
  // rest joints that depend on the face
  const rest = d.rest;
  rest[B.eyeL * 3] = m.eyeX * hs; rest[B.eyeR * 3] = -m.eyeX * hs;
  for (const b of [B.eyeL, B.eyeR, B.lids]) { rest[b * 3 + 1] = HY + m.eyeY * hs; rest[b * 3 + 2] = HZ + m.eyeZ * hs; }
  return { lidPts, cols, rows: nR };
}
