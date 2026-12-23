// CouchCape people (from the owner's MyLifeVR people kit): the painted atlas (skin, face, eyes, hair, fabrics). Everything is drawn by code.
import { clamp, lerp, sstep } from './core.js';
import { REG } from './atlas.js';
import { HEAD_Y0, HEAD_Y1 } from './head.js';
import { hairCover } from './hair.js';

const PI = Math.PI;

/* ---------- noise ---------- */
function h2(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
function vnoise(x, y, s) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = h2(ix, iy, s), b = h2(ix + 1, iy, s), c = h2(ix, iy + 1, s), d = h2(ix + 1, iy + 1, s);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x, y, s, o = 3) { let v = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { v += a * vnoise(x * f, y * f, s + i * 17); f *= 2.03; a *= 0.5; } return v / (1 - Math.pow(0.5, o)); }

export const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mixc = (a, b, t, out = [0, 0, 0]) => { out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t; out[2] = a[2] + (b[2] - a[2]) * t; return out; };
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

export const SKIN_TONES = ['#f2d3bd', '#e8bf9f', '#d8a47f', '#c48962', '#a86e4a', '#8b5638', '#6c4029', '#553423'];
export const HAIR_COLORS = { black: '#1d1815', 'dark-brown': '#3a291f', brown: '#5b3f2b', 'light-brown': '#80603f', auburn: '#6f3622', red: '#8c4426', blonde: '#b89463', 'light-blonde': '#cfb27f', gray: '#8e8b87', 'salt-pepper': '#5d5955', white: '#d3d0ca' };
export const EYE_COLORS = { brown: '#6a4426', 'dark-brown': '#45291a', hazel: '#7a6233', green: '#52683f', blue: '#4f7392', gray: '#6d7a83' };

/**
 * paint the whole atlas. spec: { size, skin, hair, eyes, head (model), lidPts, face opts, outfit paint spec, landmarks, seed }
 */
export function paintAtlas(ctx, S, P) {
  const img = ctx.createImageData(S, S), data = img.data;
  const k = S / 1024;
  const put = (x, y, c) => { const o = (y * S + x) * 4; data[o] = clamp(c[0], 0, 255); data[o + 1] = clamp(c[1], 0, 255); data[o + 2] = clamp(c[2], 0, 255); data[o + 3] = 255; };
  const region = (name, fn) => {
    const r = REG[name], x0 = Math.round(r[0] * k), y0 = Math.round(r[1] * k), w = Math.round(r[2] * k), h = Math.round(r[3] * k);
    const c = [0, 0, 0];
    for (let y = 0; y < h; y++) { const v = 1 - (y + 0.5) / h; for (let x = 0; x < w; x++) { fn((x + 0.5) / w, v, c, x, y, w, h); put(x0 + x, y0 + y, c); } }
  };
  const seed = P.seed | 0;
  const skin = P.skinRGB;

  /* skin tone helpers */
  const skinAt = (u, v, out, s2 = 0) => {
    const n = fbm(u * 9, v * 9, seed + s2, 3) - 0.5, n2 = vnoise(u * 90, v * 90, seed + 5 + s2) - 0.5;
    const kk = 1 + n * 0.07 + n2 * 0.025;
    out[0] = skin[0] * kk * (1 + n * 0.02); out[1] = skin[1] * kk; out[2] = skin[2] * kk * (1 - n * 0.02);
    return out;
  };

  /* ---------------- head ---------------- */
  paintHead(region, P, skinAt, seed, k, S, data);

  /* ---------------- eye ---------------- */
  const iris = hex(EYE_COLORS[P.eyes] || EYE_COLORS.brown);
  region('eye', (u, v, c) => {
    const x = (u - 0.5) * 2.1, y = (v - 0.5) * 2.1;            // units of the eyeball radius
    const r = Math.hypot(x, y + 0.02);
    const scl = [222, 214, 206];
    mixc(scl, [214, 168, 158], sstep(0.45, 0.95, Math.abs(x)) * 0.55, c);
    const ri = 0.43, rp = 0.155 * (P.child ? 1.1 : 1);
    if (r < ri + 0.04) {
      const ang = Math.atan2(y, x), st = vnoise(ang * 9, r * 6, seed + 3) - 0.5, st2 = vnoise(ang * 25, r * 2, seed + 4) - 0.5;
      let col = mul(iris, 1 + st * 0.5 + st2 * 0.3);
      col = mixc(col, mul(iris, 1.45), sstep(0.24, 0.12, r) * 0.6);             // lighter collarette near the pupil
      col = mixc(col, mul(iris, 0.42), sstep(0.30, ri, r));                     // limbal ring
      if (r < rp) col = mixc([12, 10, 10], col, sstep(rp - 0.02, rp + 0.02, r));
      const edge = sstep(ri + 0.035, ri - 0.005, r);
      mixc(c, col, edge, c);
    }
    // soft highlight, upper left
    const hl = Math.hypot(x + 0.17, y - 0.17);
    if (hl < 0.08) mixc(c, [240, 240, 238], sstep(0.08, 0.03, hl) * 0.55, c);
  });
  region('ear', (u, v, c) => { skinAt(u * 0.3, v * 0.3, c, 9); const t = mixc(c, [skin[0] * 1.02, skin[1] * 0.84, skin[2] * 0.8], 0.25 + 0.2 * sstep(0.6, 1, u)); c[0] = t[0]; c[1] = t[1]; c[2] = t[2]; });
  region('mouth', (u, v, c) => { const t = mixc([40, 18, 18], [205, 196, 182], sstep(0.82, 0.9, v) * (P.child ? 0.9 : 0.75)); c[0] = t[0]; c[1] = t[1]; c[2] = t[2]; });
  // swatches
  const sw = P.swatches;
  region('swatch', (u, v, c) => { const i = clamp(Math.floor(u * 10), 0, 9), col = sw[i] || [128, 128, 128]; const kk = lerp(0.78, 1.08, v) * (1 + (vnoise(u * 300, v * 60, seed + 30) - 0.5) * 0.04); c[0] = col[0] * kk; c[1] = col[1] * kk; c[2] = col[2] * kk; });

  /* ---------------- hair ---------------- */
  const hcol = P.hairRGB, hst = P.hairStyle || {};
  region('hair', (u, v, c) => hairPx(u, v, c, hcol, hst, seed, P.gray));

  /* ---------------- hands ---------------- */
  const gloveC = P.outfit.gloves ? hex(P.outfit.gloves) : null;
  region('hand', (u, v, c) => {
    if (gloveC) { const n = vnoise(u * 120, v * 120, seed + 40) - 0.5; c[0] = gloveC[0] * (1 + n * 0.06); c[1] = gloveC[1] * (1 + n * 0.06); c[2] = gloveC[2] * (1 + n * 0.06); return; }
    skinAt(u * 0.5, v * 0.5, c, 41);
    // knuckles a touch darker, palms a touch lighter/pinker
    if (v < 0.5) {
      const band = (u - 0.1) / 0.2, f = Math.floor(band), lu = band - f;
      if (f >= 0 && f < 4) {
        const ring = lu / 0.75, dors = Math.cos(ring * 2 * PI);
        if (ring <= 1 && dors > 0.55 && v < 0.11 && v > 0.035) { const t = mixc(c, [skin[0] * 1.05 + 25, skin[1] * 0.95 + 25, skin[2] * 0.95 + 28], 0.55); c[0] = t[0]; c[1] = t[1]; c[2] = t[2]; }
        if (ring <= 1 && dors < -0.2) { c[0] *= 1.03; c[1] *= 0.97; c[2] *= 0.97; }
        for (const kv of [0.32, 0.20]) { const dk = Math.exp(-Math.pow((v - kv) / 0.008, 2)) * 0.10; c[0] *= 1 - dk; c[1] *= 1 - dk; c[2] *= 1 - dk; }
      }
    } else {
      const ring = (u - 0.05) / 0.9, palm = Math.cos(ring * 2 * PI);
      if (palm < -0.3) { c[0] *= 1.04; c[1] *= 0.98; c[2] *= 0.97; }
    }
  });

  /* ---------------- clothing ---------------- */
  paintClothes(region, P, skinAt, seed, k);

  ctx.putImageData(img, 0, 0);
  // stroke-based details on top
  drawFaceStrokes(ctx, P, S);
  if (P.outfit.drawExtra) P.outfit.drawExtra(ctx, S, P);
}

/* ---------- hair pixel ---------- */
export function hairPx(u, v, c, hcol, st, seed, gray) {
  const tex = st.tex || 'straight';
  let n;
  if (tex === 'coily') n = (fbm(u * 70, v * 70, seed + 50, 3) - 0.5) * 1.3 + (vnoise(u * 300, v * 300, seed + 51) - 0.5) * 0.5;
  else if (tex === 'curly') n = (fbm(u * 45 + Math.sin(v * 40) * 0.3, v * 45, seed + 50, 3) - 0.5) * 1.1 + (vnoise(u * 220, v * 220, seed + 52) - 0.5) * 0.4;
  else if (tex === 'braid') { const bu = u * 26, bi = Math.floor(bu), bf = bu - bi, ph = (v * 60 + (bf < 0.5 ? bf : 1 - bf) * 2.4) % 1; n = (ph < 0.5 ? 0.25 : -0.25) - Math.pow(Math.abs(bf - 0.5) * 2, 4) * 0.9 + (vnoise(u * 400, v * 30, seed) - 0.5) * 0.3; }
  else if (tex === 'stubble' || tex === 'short') n = (vnoise(u * 400, v * 400, seed + 53) - 0.5) * 0.7;
  else { const w = tex === 'wavy' ? Math.sin(v * 38 + u * 6) * 0.012 : 0; n = (vnoise((u + w) * 520, v * 18, seed + 54) - 0.5) * 0.9 + (vnoise((u + w) * 90, v * 4, seed + 55) - 0.5) * 0.5; }
  let k = 1 + n * 0.32;
  // light catches the top of the volume, roots and ends darker
  k *= lerp(0.82, 1.06, sstep(0.1, 0.8, v)) * (tex === 'pulled' ? 1 + 0.08 * Math.sin(u * 150) : 1);
  c[0] = hcol[0] * k; c[1] = hcol[1] * k; c[2] = hcol[2] * k;
  if (gray > 0) { const g = vnoise(u * 600, v * 20, seed + 56); if (g < gray) { const t = mixc(c, [205 * k, 202 * k, 196 * k], 0.85); c[0] = t[0]; c[1] = t[1]; c[2] = t[2]; } }
  return c;
}

/* ---------- head ---------- */
function paintHead(region, P, skinAt, seed, k, S, data) {
  const m = P.head, f = m.f, R = REG.head;
  const W = Math.round(R[2] * k), H = Math.round(R[3] * k), x0 = Math.round(R[0] * k), y0 = Math.round(R[1] * k);
  // rasterize the base surface into a per-pixel position buffer
  const pos = new Float32Array(W * H * 3).fill(NaN);
  const fineHead = k > 0.6, NA = fineHead ? 128 : 56, NT = fineHead ? 150 : 66, p = [0, 0, 0], uv = [0, 0];
  const gp = new Float32Array((NA + 1) * (NT + 1) * 5);
  for (let j = 0; j <= NT; j++) for (let i = 0; i <= NA; i++) {
    const a = -PI + 2 * PI * i / NA, t = 18 * Math.pow(j / NT, 1.0);
    m.base(a, t, p); m.headUV(p[0], p[1], p[2], uv);
    if (i === 0) uv[0] = 0; if (i === NA) uv[0] = 1;
    const o = (j * (NA + 1) + i) * 5; gp[o] = uv[0] * W; gp[o + 1] = (1 - uv[1]) * H; gp[o + 2] = p[0]; gp[o + 3] = p[1]; gp[o + 4] = p[2];
  }
  const tri = (a, b, c) => {
    const ax = gp[a], ay = gp[a + 1], bx = gp[b], by = gp[b + 1], cx = gp[c], cy = gp[c + 1];
    const minx = Math.max(0, Math.floor(Math.min(ax, bx, cx))), maxx = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
    const miny = Math.max(0, Math.floor(Math.min(ay, by, cy))), maxy = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
    const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(den) < 1e-9) return;
    for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
      const px = x + 0.5, py = y + 0.5;
      const l1 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den, l2 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den, l3 = 1 - l1 - l2;
      if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) continue;
      const o = (y * W + x) * 3;
      pos[o] = l1 * gp[a + 2] + l2 * gp[b + 2] + l3 * gp[c + 2]; pos[o + 1] = l1 * gp[a + 3] + l2 * gp[b + 3] + l3 * gp[c + 3]; pos[o + 2] = l1 * gp[a + 4] + l2 * gp[b + 4] + l3 * gp[c + 4];
    }
  };
  for (let j = 0; j < NT; j++) for (let i = 0; i < NA; i++) {
    const a = (j * (NA + 1) + i) * 5, b = a + 5, c = a + (NA + 1) * 5 + 5, d = a + (NA + 1) * 5;
    tri(a, b, c); tri(a, c, d);
  }
  const skin = P.skinRGB, hcol = P.hairRGB, st = P.hairStyle || { none: true };
  const brow = P.browRGB, lipC = P.lipRGB;
  const fh = P.facialHair || 'none', beardC = P.beardRGB || hcol;
  const c = [0, 0, 0], t3 = [0, 0, 0];
  const my = m.mouthY, mw = m.mouthW, lf = m.lip;
  // the jaw line per texture column: everything just under it sits in the jaw's shadow
  const jawCol = new Float32Array(W).fill(NaN);
  { const ju = []; for (let i = 0; i <= NA; i++) { const a = -PI + 2 * PI * i / NA; m.base(a, 13.5, p); m.headUV(p[0], p[1], p[2], uv); ju.push([uv[0] * W, p[1], Math.cos(a)]); }
    ju.sort((A, Bq) => A[0] - Bq[0]);
    for (let x = 0, k2 = 0; x < W; x++) { while (k2 < ju.length - 2 && ju[k2 + 1][0] < x + 0.5) k2++; const A = ju[k2], Bq = ju[k2 + 1]; const t = clamp((x + 0.5 - A[0]) / Math.max(1e-6, Bq[0] - A[0]), 0, 1); jawCol[x] = lerp(A[1], Bq[1], t); } }
  const lightness = (skin[0] + skin[1] + skin[2]) / 765;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 3;
    let px = pos[o], py = pos[o + 1], pz = pos[o + 2];
    const v = 1 - (y + 0.5) / H, u = (x + 0.5) / W;
    if (Number.isNaN(px)) { py = HEAD_Y0 + v * (HEAD_Y1 - HEAD_Y0); px = 0; pz = -0.05; }
    const ax = Math.abs(px), th = Math.atan2(px, pz + 0.012), front = Math.cos(th);
    skinAt(u * 1.6, v * 1.6, c, 0);
    const G = (dx, dy) => Math.exp(-dx * dx - dy * dy);
    // warm flush on cheeks, nose and ears; cooler, slightly darker under the eyes and around the mouth
    const blush = 0.20 * G((ax - 0.040) / 0.020, (py + 0.030) / 0.020) * front + 0.20 * G(px / 0.010, (py - m.noseTipY) / 0.008) + 0.10 * G((ax - 0.072) / 0.012, (py + 0.01) / 0.03) * (1 - front);
    const redT = [skin[0] * 1.03, skin[1] * 0.80, skin[2] * 0.80];
    mixc(c, redT, clamp(blush * (0.7 + 0.5 * lightness), 0, 0.5), c);
    const under = G((ax - m.eyeX) / 0.016, (py + 0.011) / 0.005) * 0.12;
    mixc(c, [skin[0] * 0.78, skin[1] * 0.72, skin[2] * 0.78], under, c);
    const lidArea = G((ax - m.eyeX) / 0.016, (py - 0.008) / 0.006) * 0.12;
    mixc(c, [skin[0] * 0.86, skin[1] * 0.76, skin[2] * 0.76], lidArea, c);
    const peri = G(px / 0.024, (py - my - 0.004) / 0.012) * 0.06;
    mixc(c, [skin[0] * 0.9, skin[1] * 0.86, skin[2] * 0.82], peri, c);
    // shading painted into the texture: socket, nose sides, under the lower lip, temples
    let sh = 1 - 0.10 * G((ax - 0.018) / 0.006, (py - 0.002) / 0.010) - 0.06 * G((ax - 0.011 * m.noseW) / 0.004, (py - m.noseTipY - 0.004) / 0.012)
      - 0.10 * G(px / 0.016, (py - my + 0.0135) / 0.003) - 0.05 * G((ax - m.eyeX - 0.018) / 0.008, (py - 0.006) / 0.010);
    sh -= 0.10 * G((ax - 0.0125 * m.noseW) / 0.0055, (py - m.noseTipY + 0.0010) / 0.0045);   // nostril shadow wings
    sh -= 0.09 * G((ax - m.eyeX - 0.002) / 0.017, (py - 0.0115) / 0.0045);                     // lid crease / under-brow shade
    sh -= 0.10 * G(px / 0.011, (py - m.noseSubY + 0.0025) / 0.0030);                            // under the nose
    sh -= 0.05 * G((ax - 0.022) / 0.006, (py - m.noseTipY - 0.006) / 0.016);                     // sides of the nose
    sh -= 0.06 * G((ax - m.mouthW - 0.004) / 0.004, (py - m.mouthY) / 0.005);                   // mouth corners
    sh -= 0.35 * G((ax - 0.0060 * m.noseW) / 0.0030, (py - m.noseSubY - 0.0022) / 0.0018);   // nostrils
    // jaw shadow on the neck (strongest right under the jaw, fading down the throat and toward the nape)
    { const dj = jawCol[x] - py; if (dj > -0.004) sh *= 1 - (0.30 + 0.12 * front) * sstep(-0.004, 0.006, dj) * (1 - 0.65 * sstep(0.012, 0.06, dj)) * lerp(0.45, 1, sstep(-0.6, 0.3, front)); }
    c[0] *= sh; c[1] *= sh; c[2] *= sh;
    // lips
    {
      const ex = ax / (mw * 1.02);
      if (ex < 1.15) {
        const bow = 0.0010 * G((ax - 0.0045) / 0.003, 0) - 0.0006 * G(ax / 0.0022, 0);
        const uTop = my + (0.0058 * lf + bow) * Math.pow(Math.max(0, 1 - ex * ex), 0.55);
        const lBot = my - 0.0080 * lf * Math.pow(Math.max(0, 1 - ex * ex), 0.7);
        const inU = sstep(uTop + 0.0009, uTop - 0.0006, py) * sstep(my - 0.0004, my + 0.0002, py);
        const inL = sstep(lBot - 0.0007, lBot + 0.0004, py) * sstep(my + 0.0004, my - 0.0002, py);
        const lm = Math.max(inU, inL) * sstep(1.12, 0.92, ex);
        if (lm > 0) {
          // upper lip a little deeper, lower lip fuller and lighter in the middle, fine vertical creases
          const lc = mixc(mul(lipC, inU > inL ? 0.90 : 1.0), mul(lipC, 1.12), inL * G(px / (mw * 0.55), (py - my + 0.0042 * lf) / 0.0028) * 0.7, t3);
          const tex = 1 + (vnoise(px * 3000, py * 600, seed + 70) - 0.5) * 0.10 + (vnoise(px * 4200, py * 300, seed + 71) - 0.5) * 0.06;
          mixc(c, mul(lc, tex), lm * 0.85 * sstep(1.12, 0.7, ex), c);
        }
        // the closed line between the lips
        const ln = Math.exp(-Math.pow((py - my) / 0.00075, 2)) * sstep(1.08, 0.85, ex);
        c[0] *= 1 - 0.45 * ln; c[1] *= 1 - 0.5 * ln; c[2] *= 1 - 0.5 * ln;
        // vermilion border highlight above the upper lip
        const hb = Math.exp(-Math.pow((py - uTop - 0.0008) / 0.0006, 2)) * sstep(1.0, 0.6, ex) * 0.06;
        c[0] *= 1 + hb; c[1] *= 1 + hb; c[2] *= 1 + hb;
      }
    }
    // painted eyes for low-detail heads
    if (!P.hero && front > 0.3) {
      const e = m.eOfX(ax);
      if (Math.abs(e) < 1.05) {
        const yu = m.lidY(0, e), yl = m.lidY(2, e);
        if (py < yu && py > yl) {
          const ix = ax - m.eyeX, iy = py - m.eyeY + 0.0005, r = Math.hypot(ix, iy) / 0.0058;
          const ir = hex(EYE_COLORS[P.eyes] || EYE_COLORS.brown);
          let col = r < 1 ? mixc(mul(ir, 0.9), [20, 14, 12], sstep(0.45, 0.3, r), t3) : [222, 212, 202];
          col = mul(col, lerp(0.6, 1, sstep(yu, yu - 0.003, py)));
          mixc(c, col, 0.95, c);
        }
        const lash = Math.exp(-Math.pow((py - yu) / 0.0009, 2)) * sstep(1.05, 0.6, Math.abs(e));
        mixc(c, [28, 20, 18], lash * 0.9, c);
      }
    }
    // age: faint forehead lines and crow's feet
    if (f.old > 0) {
      const fl = Math.pow(Math.sin(py * 820 + 3 * Math.sin(px * 70)) * 0.5 + 0.5, 8) * sstep(0.35, 0.65, vnoise(px * 160, py * 400, seed + 91)), fm = sstep(0.032, 0.040, py) * sstep(0.075, 0.062, py) * sstep(0.055, 0.02, ax);
      const cf = G((ax - 0.064) / 0.007, (py + 0.002) / 0.008) * (Math.sin(Math.atan2(py + 0.002, ax - 0.06) * 9) * 0.5 + 0.5);
      const wr = (fl * fm * 0.10 + cf * 0.06) * f.old;
      c[0] *= 1 - wr; c[1] *= 1 - wr; c[2] *= 1 - wr;
    }
    // freckles / moles
    if (P.freckles > 0) { const fr = vnoise(px * 2600, py * 2600, seed + 80), fz = G((ax - 0.03) / 0.03, (py + 0.022) / 0.02) * front; if (fr > 0.80 - 0.05 * P.freckles) mixc(c, [skin[0] * 0.72, skin[1] * 0.6, skin[2] * 0.5], fz * 0.45 * P.freckles, c); }
    // beard and stubble
    if (fh !== 'none' && fh) {
      const jawLine = py < my + 0.022 && (py < -0.0 || ax > 0.03);
      const beardReg = sstep(0.072, 0.050, Math.abs(px)) * sstep(-0.01, -0.03, py) * (py < my + 0.012 ? 1 : sstep(0.024, 0.036, ax) + G(px / 0.030, (py - my - 0.008) / 0.004)) * (front > -0.3 ? 1 : 0) * sstep(-0.24, -0.14, py);
      const cheekCut = sstep(m.noseTipY + 0.01, m.noseTipY - 0.012, py + 0.4 * (ax - 0.035));
      let mk = beardReg * clamp(cheekCut, 0, 1);
      const lipHole = sstep(1.1, 0.95, ax / mw) * Math.exp(-Math.pow((py - my) / 0.0075, 2));
      mk *= 1 - lipHole;
      const must = G(px / 0.024, (py - (my + 0.0085)) / 0.0035) * sstep(m.noseSubY - 0.0005, m.noseSubY - 0.003, py);
      if (fh === 'mustache') mk = must;
      else if (fh === 'beard' || fh === 'goatee') mk = Math.max(mk, must);
      if (fh === 'goatee') mk = Math.max(must, G(px / 0.018, (py - my + 0.022) / 0.016));
      void jawLine;
      if (mk > 0.01) {
        const dots = vnoise(px * 4200, py * 4200, seed + 90), dots2 = vnoise(px * 2300 + 7, py * 2300, seed + 91);
        if (fh === 'stubble') { const a = mk * (0.28 + 0.5 * (dots > 0.5 ? 1 : 0)) * 0.55; mixc(c, mul(beardC, 0.75), a, c); }
        else { const a = mk * clamp(0.7 + 0.5 * (dots2 - 0.5), 0, 1); mixc(c, mul(beardC, 0.85 + 0.35 * (dots - 0.5)), a, c); }
      }
    }
    // scalp hair (and the soft shadow it casts at the hairline)
    const cov = hairCover(m, st, th, py) * (P.hatHide ? 0 : 1);
    if (cov > 0 && !st.none) {
      const hp = hairPx((th / (2 * PI) + 0.5) * 2, v * 0.8, t3, hcol, st, seed, P.gray);
      mixc(c, mul(hp, 0.92), cov, c);
    } else if (!st.none) {
      const hl = m.hairY(th), near = sstep(hl - 0.010, hl, py);
      c[0] *= 1 - 0.10 * near; c[1] *= 1 - 0.12 * near; c[2] *= 1 - 0.12 * near;
    }
    // outfit paint on the face (surgical mask)
    if (P.outfit.mask && front > -0.35 && py < m.noseTipY + 0.022 && py > m.chinY - 0.014) {
      const mc = hex(P.outfit.mask);
      const pleat = 0.94 + 0.06 * Math.sin((py - my) * 900);
      const edge = sstep(-0.35, -0.2, front);
      const t = mixc(c, mul(mc, pleat), edge, t3); c[0] = t[0]; c[1] = t[1]; c[2] = t[2];
    }
    const oo = ((y0 + y) * S + x0 + x) * 4;
    data[oo] = clamp(c[0], 0, 255); data[oo + 1] = clamp(c[1], 0, 255); data[oo + 2] = clamp(c[2], 0, 255); data[oo + 3] = 255;
  }
  P._headPos = pos; P._headWH = [W, H, x0, y0];
}

/* brows, lashes, hairline wisps: canvas strokes mapped through the head uv */
function drawFaceStrokes(ctx, P, S) {
  const m = P.head, k = S / 1024, R = REG.head;
  const W = R[2] * k, H = R[3] * k, X0 = R[0] * k, Y0 = R[1] * k;
  const uv = [0, 0];
  const at = (x, y) => { m.faceUV(x, y, uv); return [X0 + uv[0] * W, Y0 + (1 - uv[1]) * H]; };
  const rnd = mulberry(P.seed + 7);
  const bc = P.browRGB, bs = `rgba(${bc[0] | 0},${bc[1] | 0},${bc[2] | 0},`;
  // brows: a band of short hairs, denser and lower at the inner end, tapering at the tail
  const thick = P.browThick;
  ctx.lineCap = 'round';
  for (let s = -1; s <= 1; s += 2) {
    const n = Math.round(240 * k * thick + 60);
    for (let i = 0; i < n; i++) {
      const e = rnd();                                   // 0 inner .. 1 outer
      const bx = lerp(0.0115, 0.0505, e) * m.f.eyeGap;
      const arch = m.browY + 0.0016 + 0.0040 * Math.sin(PI * clamp(e * 0.85 + 0.05, 0, 1)) - 0.002 * e * e;
      const hw = lerp(0.0036, 0.0011, e) * thick;
      const off = (rnd() - 0.5) * 2 * hw;
      const x = bx, y = arch + off;
      const ang = lerp(1.15, 0.15, sstep(0, 0.45, e)) + (rnd() - 0.5) * 0.35;    // inner hairs point up, the rest along the arch
      const len = lerp(0.0030, 0.0040, rnd());
      const a = at(s * x, y), b = at(s * (x + Math.cos(ang) * len), y + Math.sin(ang) * len * 0.8);
      ctx.strokeStyle = bs + (0.24 + 0.32 * rnd()) * lerp(1, 0.6, e * e) + ')';
      ctx.lineWidth = Math.max(0.6, 1.0 * k);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
  }
  // lashes and lid lines along the eyelid edges (hero heads use the mesh edge, extras the painted eyes)
  const lashC = P.lashRGB;
  for (let s = -1; s <= 1; s += 2) {
    const N = 22;
    const pts = [];
    for (let i = 0; i <= N; i++) { const e = -1 + 2 * i / N; pts.push(at(s * m.xOfE(e), m.lidY(0, e) + 0.00035)); }
    ctx.strokeStyle = `rgba(${lashC[0]},${lashC[1]},${lashC[2]},0.85)`;
    for (let i = 0; i < N; i++) {
      const e = -1 + 2 * (i + 0.5) / N;
      ctx.lineWidth = Math.max(0.8, 2.6 * k * (1 - 0.6 * Math.pow(Math.abs(e), 3)) * (0.35 + 0.65 * sstep(-1, -0.2, e)));
      ctx.beginPath(); ctx.moveTo(pts[i][0], pts[i][1]); ctx.lineTo(pts[i + 1][0], pts[i + 1][1]); ctx.stroke();
    }
    // upper lid crease
    ctx.strokeStyle = 'rgba(70,40,30,0.10)'; ctx.lineWidth = 2.5 * k;
    ctx.beginPath();
    for (let i = 0; i <= N; i++) { const e = -0.9 + 1.9 * i / N, q = at(s * m.xOfE(e), m.lidY(0, e) + 0.0042 - 0.0012 * e * e); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }
    ctx.stroke();
    // lower lid line, faint
    ctx.strokeStyle = 'rgba(80,45,35,0.22)'; ctx.lineWidth = 1.2 * k;
    ctx.beginPath();
    for (let i = 0; i <= N; i++) { const e = -0.95 + 1.9 * i / N, q = at(s * m.xOfE(e), m.lidY(2, e) - 0.0003); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }
    ctx.stroke();
  }
}

export function mulberry(seed) { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------- fabrics ---------- */
export function fabric(kind, base, u, v, su, sv, seed, out) {
  // su, sv: physical size of the region in meters (for real-scale patterns)
  const X = u * su, Y = v * sv;
  let k = 1;
  const nb = vnoise(X * 6, Y * 6, seed + 100) - 0.5;
  switch (kind) {
    case 'denim': { const tw = Math.sin((X + Y) * 2400) * 0.5 + 0.5, sl = vnoise(X * 400, Y * 22, seed + 101) - 0.5; k = 1 + (tw - 0.5) * 0.08 + sl * 0.16 + nb * 0.10; out[0] = base[0] * k; out[1] = base[1] * k; out[2] = base[2] * k * (1 + sl * 0.04); return out; }
    case 'knit': case 'jersey': { const r = vnoise(X * 900, Y * 300, seed + 102) - 0.5; k = 1 + r * 0.07 + nb * 0.06; break; }
    case 'heather': { const r = vnoise(X * 700, Y * 700, seed + 103) - 0.5, r2 = vnoise(X * 120, Y * 400, seed + 104) - 0.5; k = 1 + r * 0.14 + r2 * 0.06 + nb * 0.05; break; }
    case 'fleece': { const r = vnoise(X * 260, Y * 260, seed + 105) - 0.5; k = 1 + r * 0.08 + nb * 0.07; break; }
    case 'canvas': { const w = (Math.sin(X * 2200) * Math.sin(Y * 2200)) * 0.5, r = vnoise(X * 300, Y * 300, seed + 106) - 0.5; k = 1 + w * 0.05 + r * 0.08 + nb * 0.08; break; }
    case 'poplin': { const r = vnoise(X * 1200, Y * 300, seed + 107) - 0.5; k = 1 + r * 0.035 + nb * 0.04; break; }
    case 'twill': { const tw = Math.sin((X - Y) * 2000) * 0.5 + 0.5, r = vnoise(X * 500, Y * 500, seed + 108) - 0.5; k = 1 + (tw - 0.5) * 0.04 + r * 0.05 + nb * 0.05; break; }
    case 'leather': { const r = fbm(X * 80, Y * 80, seed + 109, 3) - 0.5; k = 1 + r * 0.15; break; }
    case 'nylon': { const r = vnoise(X * 160, Y * 160, seed + 110) - 0.5; k = 1 + r * 0.05 + nb * 0.04; break; }
    default: { const r = vnoise(X * 600, Y * 600, seed + 111) - 0.5; k = 1 + r * 0.05 + nb * 0.05; }
  }
  out[0] = base[0] * k; out[1] = base[1] * k; out[2] = base[2] * k;
  return out;
}

/**
 * pattern overlays (plaid, stripes) on top of a fabric color
 */
export function pattern(kind, c, X, Y, cols, out) {
  if (kind === 'plaid') {
    const a = Math.cos(X * 2 * PI / 0.06) > 0.55 ? 1 : 0, b = Math.cos(Y * 2 * PI / 0.06) > 0.55 ? 1 : 0;
    const a2 = Math.abs(((X / 0.06) % 1 + 1) % 1 - 0.5) < 0.03 ? 1 : 0, b2 = Math.abs(((Y / 0.06) % 1 + 1) % 1 - 0.5) < 0.03 ? 1 : 0;
    const dk = (a + b) * 0.16 + (a && b ? 0.08 : 0);
    out[0] = c[0] * (1 - dk); out[1] = c[1] * (1 - dk); out[2] = c[2] * (1 - dk);
    if (cols && (a2 || b2)) { out[0] = lerp(out[0], cols[0], 0.6); out[1] = lerp(out[1], cols[1], 0.6); out[2] = lerp(out[2], cols[2], 0.6); }
    return out;
  }
  if (kind === 'stripe') { const s = Math.cos(Y * 2 * PI / 0.05) > 0.3 ? 1 : 0; if (cols && s) { out[0] = lerp(c[0], cols[0], 0.8); out[1] = lerp(c[1], cols[1], 0.8); out[2] = lerp(c[2], cols[2], 0.8); return out; } }
  if (kind === 'pinstripe') { const s = Math.abs(((X / 0.012) % 1 + 1) % 1 - 0.5) < 0.06 ? 1 : 0; if (s) { out[0] = c[0] * 0.85; out[1] = c[1] * 0.85; out[2] = c[2] * 0.85; return out; } }
  out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; return out;
}

/* ---------- clothes ---------- */
function paintClothes(region, P, skinAt, seed, k) {
  const o = P.outfit, d = P.dims, lm = P.lm;
  const tmp = [0, 0, 0], t2 = [0, 0, 0];
  const top = o.top, bot = o.bottom;
  const torsoH = lm.torso.yTop - lm.torso.yBot;
  const vOf = y => (y - lm.torso.yBot) / torsoH;
  const vSh = vOf(d.shY), vChest = vOf(d.secY[5]), vBelt = vOf(lm.yBelt), vNeck = vOf(d.secY[9]);
  const circ = 2 * (d.secW[5] + (d.secF[5] - d.secB[5]) / 2) * 1.6;
  const skinCol = (u, v, out) => skinAt(u, v, out, 11);
  const darken = (c, a) => { c[0] *= 1 - a; c[1] *= 1 - a; c[2] *= 1 - a; };
  const seam = (dist, w = 0.004) => { const s = Math.exp(-Math.pow(dist / w, 2)); return s; };
  const ctxT = { P, d, lm, vOf, vSh, vChest, vBelt, vNeck, skinCol, darken, seam, tmp, t2, circ, torsoH };
  region('torso', (u, v, c) => {
    const X = (u - 0.5) * circ, Y = v * torsoH;
    fabric(top.fabric, top.rgb, u, v, circ, torsoH, seed, c);
    if (top.pattern) pattern(top.pattern, c, X, Y, top.patternRGB, c);
    // side seams, shoulder seams
    const sideD = Math.min(Math.abs(u - 0.25), Math.abs(u - 0.75)) * circ;
    darken(c, 0.10 * seam(sideD, 0.003));
    // soft painted folds: around the waist and under the chest, and drape lines
    const fold = Math.sin(X * 38 + Math.sin(Y * 9) * 1.5) * 0.5 + 0.5;
    darken(c, 0.07 * fold * sstep(vChest, vBelt, v) * (0.5 + 0.5 * Math.abs(Math.cos(u * 2 * PI))));
    darken(c, 0.06 * Math.exp(-Math.pow((v - vBelt - 0.02) / 0.03, 2)) * (top.tucked ? 1 : 0.4));
    // hem band
    if (v < 0.025) darken(c, 0.06);
    if (top.paint) top.paint(u, v, c, X, Y, ctxT);
    if (o.overTop) o.overTop(u, v, c, X, Y, ctxT);
  });
  const sl = lm.arm.sleeveEnd;
  region('arm', (u, v, c, px, py, w, h) => {
    const s = (1 - v) * 2;
    const clothed = sl > 1.96 ? true : s < sl;
    if (clothed) {
      fabric(top.fabric, top.rgb, u, v, 0.3, d.upper * 2, seed + 3, c);
      if (top.pattern) pattern(top.pattern, c, u * 0.3, v * d.upper * 2, top.patternRGB, c);
      // elbow creases, seam along the underside
      darken(c, 0.10 * Math.exp(-Math.pow((s - 1.0) / 0.06, 2)) * (0.5 + 0.5 * Math.sin(u * 40)) );
      darken(c, 0.08 * seam(Math.abs(u - 0.0) * 0.3) + 0.08 * seam(Math.abs(u - 1) * 0.3));
      // cuff / hem band
      const eD = sl - s;
      if (sl < 1.96 && eD < 0.05) darken(c, 0.07);
      if (sl > 1.96 && s > 1.85 && top.cuff) { fabric(top.fabric, top.rgb, u, v, 0.3, 0.3, seed + 5, c); darken(c, s > 1.86 && s < 1.87 ? 0.15 : 0.02); }
      if (top.armPaint) top.armPaint(u, v, c, s, ctxT);
      if (o.overArm) o.overArm(u, v, c, s, ctxT);
    } else {
      skinCol(u * 0.4, v * 0.6, c);
      // a little hair shading on adult male forearms
      if (P.male > 0.5 && !P.child && s > 1.05) { const n = vnoise(u * 300, v * 900, seed + 120); if (n > 0.7) darken(c, 0.05); }
      // the shoulder cap under a sleeveless top
      if (o.underArm) o.underArm(u, v, c, s, ctxT);
    }
    void px; void py; void w; void h;
  });
  const hemS = lm.leg.hemS;
  const legLen = d.thigh + d.shin;
  region('leg', (u, v, c) => {
    const s = (1 - v) * 2;
    const clothed = hemS > 0 && s < hemS + 0.004;
    if (clothed) {
      fabric(bot.fabric, bot.rgb, u, v, 0.45, legLen, seed + 7, c);
      if (bot.pattern) pattern(bot.pattern, c, u * 0.45, v * legLen, bot.patternRGB, c);
      // outer side seam and inseam
      darken(c, 0.12 * seam(Math.abs(u - 0.5) * 0.45, 0.003));
      darken(c, 0.07 * seam(Math.min(u, 1 - u) * 0.45, 0.003));
      // knee folds and whiskers at the hip, faded denim on the thighs
      const kf = Math.exp(-Math.pow((s - 1.0) / 0.10, 2)) * (Math.sin(s * 70 + u * 3) * 0.5 + 0.5);
      darken(c, 0.12 * kf * sstep(0.5, 0.75, u > 0.5 ? u : 1 - u + 0.5));
      const ankleF = Math.exp(-Math.pow((s - hemS + 0.12) / 0.08, 2)) * (Math.sin(s * 90 + u * 9) * 0.5 + 0.5);
      if (bot.loose !== false) darken(c, 0.08 * ankleF);
      if (bot.fabric === 'denim') {
        const fade = Math.exp(-Math.pow((s - 0.45) / 0.3, 2)) * Math.exp(-Math.pow((u - 0.75) / 0.12, 2));
        mixc(c, [c[0] * 1.35 + 10, c[1] * 1.35 + 12, c[2] * 1.3 + 14], fade * 0.35, c);
        if (Math.abs(u - 0.5) * 0.45 < 0.006) { c[0] = lerp(c[0], 190, 0.18); c[1] = lerp(c[1], 140, 0.18); c[2] = lerp(c[2], 70, 0.18); }
      }
      if (hemS - s < 0.03 && hemS < 1.96) darken(c, 0.08);
      if (bot.legPaint) bot.legPaint(u, v, c, s, ctxT);
      if (o.overLeg) o.overLeg(u, v, c, s, ctxT);
    } else {
      skinCol(u * 0.4, v * 0.8, c);
      if (o.legwear) { const lw = o.legwear(s); if (lw) { fabric('knit', lw, u, v, 0.3, 0.3, seed + 8, c); } }
    }
  });
  region('pelvis', (u, v, c) => {
    const X = (u - 0.5) * circ, Y = v * 0.2;
    if (bot.none) { skinCol(u, v, c); if (o.pelvisPaint) o.pelvisPaint(u, v, c, ctxT); return; }
    fabric(bot.fabric, bot.rgb, u, v, circ, 0.2, seed + 9, c);
    if (bot.pattern) pattern(bot.pattern, c, X, Y, bot.patternRGB, c);
    const sideD = Math.min(Math.abs(u - 0.25), Math.abs(u - 0.75)) * circ;
    darken(c, 0.10 * seam(sideD, 0.003));
    // crotch shade, fly, back seam
    darken(c, 0.25 * sstep(0.3, 0.0, v));
    if (bot.fly !== false) darken(c, 0.14 * seam(Math.abs(u - 0.5) * circ - 0.012, 0.0022) * sstep(0.45, 0.75, v));
    darken(c, 0.12 * seam(Math.min(u, 1 - u) * circ, 0.003) * sstep(0.2, 0.6, v));
    // waistband and belt
    const beltV = 0.86;
    if (v > beltV - 0.01) {
      if (bot.belt) { const bc = bot.belt; fabric('leather', bc, u, v, circ, 0.2, seed + 10, c); if (Math.abs(u - 0.5) * circ < 0.025 && v > beltV + 0.01 && v < 0.985) { c[0] = 168; c[1] = 160; c[2] = 148; } if (v > 0.99 || v < beltV + 0.005) darken(c, 0.2); }
      else darken(c, 0.05 + 0.1 * seam(v - beltV, 0.004));
    }
    // pockets: front openings, back patch pockets
    const fp = Math.min(Math.abs(u - 0.36), Math.abs(u - 0.64));
    if (bot.pockets !== false) {
      darken(c, 0.16 * seam(fp * circ - 0.0 + (v - 0.86) * 0.18, 0.0018) * sstep(0.45, 0.6, v) * sstep(0.9, 0.84, v) * (fp * circ < 0.06 ? 1 : 0));
      const bp = Math.min(Math.abs(u - 0.09), Math.abs(u - 0.91)) * circ;
      if (bp < 0.065 && v > 0.36 && v < 0.82) { darken(c, bp > 0.058 || v < 0.38 || (v > 0.8) ? 0.15 : 0.03); }
    }
    if (bot.pelvisPaint) bot.pelvisPaint(u, v, c, ctxT);
    if (o.pelvisPaint) o.pelvisPaint(u, v, c, ctxT);
  });
  const sh = o.shoes;
  region('shoe', (u, v, c) => {
    const kind = sh.kind;
    fabric(sh.fabric || 'leather', sh.rgb, u, v, 0.3, 0.12, seed + 12, c);
    const soleH = sh.soleH || 0.13;
    if (v < soleH) { const sc = sh.sole || [40, 36, 32]; c[0] = sc[0]; c[1] = sc[1]; c[2] = sc[2]; if (v > soleH - 0.02) darken(c, 0.15); if (v < 0.03) darken(c, 0.3); }
    else {
      if (kind === 'sneaker') {
        if (Math.abs(v - 0.42) < 0.02 && u > 0.25 && u < 0.7) mixc(c, sh.accent || [220, 220, 220], 0.8, c);
        if (u > 0.55 && u < 0.8 && v > 0.62) { const l = Math.sin((u - 0.55) * 130) > 0.2; if (l) mixc(c, sh.lace || [235, 235, 230], 0.75, c); }
        if (u < 0.12 && v > 0.5) darken(c, 0.12);
      } else if (kind === 'boot') {
        if (u > 0.5 && u < 0.78 && v > 0.55) { const l = Math.sin((u - 0.5) * 110) > 0.4; if (l) darken(c, 0.3); }
        if (u > 0.82) darken(c, 0.06);
      } else if (kind === 'dress') {
        if (u > 0.62 && u < 0.72 && v > 0.62) darken(c, 0.25);
        const hl = Math.exp(-Math.pow((u - 0.85) / 0.06, 2)) * Math.exp(-Math.pow((v - 0.5) / 0.15, 2)); mixc(c, [255, 255, 255], hl * 0.12, c);
      } else if (kind === 'clog') { darken(c, 0.04 * Math.sin(u * 30)); }
      else if (kind === 'sock') { const r = Math.sin(v * 160) * 0.5 + 0.5; darken(c, 0.05 * r); }
    }
    void tmp; void t2;
  });
}
