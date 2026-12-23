// High Peaks: procedural texture painter (original, all in code). Used by bake.js to make ./art, and as the fallback.
// The lattice / worley / height-to-normal helpers follow this game's own src/gfx/textures.js.
import { rng, clamp, lerp, ss } from './noise.js';

const S = 512;
function lattice(px, py, seed) {
  const r = rng(seed), L = new Float32Array(px * py), out = new Float32Array(S * S); for (let i = 0; i < L.length; i++) L[i] = r();
  const x0 = new Int32Array(S), x1 = new Int32Array(S), fx = new Float32Array(S);
  for (let x = 0; x < S; x++) { const u = x * px / S, i = Math.floor(u), f = u - i; fx[x] = f * f * (3 - 2 * f); x0[x] = i % px; x1[x] = (i + 1) % px; }
  for (let y = 0; y < S; y++) { const v = y * py / S, j = Math.floor(v); let g = v - j; g = g * g * (3 - 2 * g); const r0 = (j % py) * px, r1 = ((j + 1) % py) * px, o = y * S;
    for (let x = 0; x < S; x++) { const a = L[r0 + x0[x]], b = L[r0 + x1[x]], c = L[r1 + x0[x]], d = L[r1 + x1[x]], f = fx[x]; out[o + x] = a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g; } }
  return out;
}
function fb(px, py, oct, seed, ridge = false) {
  const out = new Float32Array(S * S); let amp = 1, sum = 0;
  for (let o = 0; o < oct; o++) { const n = lattice(Math.min(S, px << o), Math.min(S, py << o), seed + o * 1013); for (let i = 0; i < n.length; i++) { let v = n[i]; if (ridge) { v = 1 - Math.abs(v * 2 - 1); v *= v; } out[i] += v * amp; } sum += amp; amp *= 0.5; }
  for (let i = 0; i < out.length; i++) out[i] /= sum; return out;
}
function worley(cx, cy, seed) { // tileable cells, independent counts per axis (stretched plates for bark)
  const r = rng(seed), PX = new Float32Array(cx * cy), PY = new Float32Array(cx * cy), ID = new Float32Array(cx * cy); for (let i = 0; i < cx * cy; i++) { PX[i] = r(); PY[i] = r(); ID[i] = r(); }
  const f1 = new Float32Array(S * S), f2 = new Float32Array(S * S), id = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x * cx / S, v = y * cy / S, iu = Math.floor(u), iv = Math.floor(v); let a = 9, b = 9, h = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = ((iv + j + cy) % cy) * cx + (iu + i + cx) % cx, dx = iu + i + PX[k] - u, dy = iv + j + PY[k] - v, d = Math.sqrt(dx * dx + dy * dy); if (d < a) { b = a; a = d; h = ID[k]; } else if (d < b) b = d; }
    const o = y * S + x; f1[o] = a; f2[o] = b; id[o] = h; }
  return { f1, f2, id };
}
function normalInto(dst, off, h, k, rough) {
  for (let y = 0; y < S; y++) { const u = ((y + 1) % S) * S, d = ((y - 1 + S) % S) * S, o0 = y * S;
    for (let x = 0; x < S; x++) { const l = (x - 1 + S) % S, r = (x + 1) % S, dx = (h[o0 + r] - h[o0 + l]) * k, dy = (h[u + x] - h[d + x]) * k, i = 1 / Math.sqrt(dx * dx + dy * dy + 1), o = off + (o0 + x) * 4;
      dst[o] = (-dx * i * 0.5 + 0.5) * 255; dst[o + 1] = (-dy * i * 0.5 + 0.5) * 255; dst[o + 2] = clamp(0.5 + (h[o0 + x] - 0.5) * 1.0) * 255; dst[o + 3] = clamp(typeof rough === 'number' ? rough : rough[o0 + x]) * 255; } }
}
function canvas(seed, draw, tile) {
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true }); g.lineCap = 'round';
  const wrap = tile ? (x, y, m, fn) => { for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) { const X = x + ox * S, Y = y + oy * S; if (X > -m && X < S + m && Y > -m && Y < S + m) fn(X, Y); } } : null;
  draw(g, rng(seed), wrap); return g.getImageData(0, 0, S, S).data;
}
const fbmix = (a, b) => a * 0.75 + b * 0.25;
const lum = (d, i) => (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.55 + d[i * 4 + 2] * 0.15) / 255;
// ---------------------------------------------------------------- ground: 0 rock, 1 scree, 2 alpine turf, 3 snow, 4 forest litter, 5 moss
export function groundArrays() {
  const NL = 6, A = new Uint8Array(S * S * 4 * NL), M = new Uint8Array(S * S * 4 * NL), P = S * S * 4;
  const put = (l, i, r, g, b, h) => { const o = l * P + i * 4; A[o] = clamp(r) * 255; A[o + 1] = clamp(g) * 255; A[o + 2] = clamp(b) * 255; A[o + 3] = clamp(h) * 255; };
  { // rock: weathered gneiss. Warped, broken joints (never closed cells), torn faces, iron and lichen stains
    const b = fb(4, 4, 6, 11), c = fb(5, 8, 6, 17, true), c2 = fb(11, 5, 5, 19, true), f = fb(64, 64, 3, 23), w = worley(5, 8, 31), w2 = worley(13, 19, 37), st = fb(3, 5, 5, 41), mk = fb(5, 5, 4, 43), h = new Float32Array(S * S), ro = new Float32Array(S * S);
    const sm = (F, x, y) => F[((y | 0) & 511) * S + ((x | 0) & 511)];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, wx = x + (b[i] - 0.5) * 150 + (c[i] - 0.5) * 40, wy = y + (st[i] - 0.5) * 130 + (c2[i] - 0.5) * 40, e = sm(w.f2, wx, wy) - sm(w.f1, wx, wy), id = sm(w.id, wx, wy), e2 = sm(w2.f2, wx, wy) - sm(w2.f1, wx, wy), id2 = sm(w2.id, wx, wy);
      const j1 = (1 - ss(0, 0.05, e)) * ss(0.42, 0.58, mk[i]), j2 = (1 - ss(0, 0.07, e2)) * ss(0.6, 0.45, mk[i]) * 0.7, tilt = (wx * (id - 0.5) + wy * (id2 - 0.5)) / S; h[i] = 0.34 * b[i] + 0.36 * c[i] + 0.2 * c2[i] + 0.16 * id + 0.09 * id2 + tilt * 0.12 - 0.28 * j1 - 0.13 * j2 + 0.12 * f[i];
      const k = (0.24 + 0.2 * c[i] + 0.13 * c2[i] + 0.06 * id2 + 0.13 * (f[i] - 0.5)) * (1 - 0.45 * j1) * (1 - 0.28 * j2), s = ss(0.54, 0.72, st[i]) * 0.55, l = ss(0.6, 0.74, fbmix(b[i], f[i])) * ss(0.4, 0.6, c[i]) * 0.5; put(0, i, lerp(k * (1.03 + s * 0.24), 0.46, l), lerp(k * (1 + s * 0.02), 0.46, l), lerp(k * (0.98 - s * 0.24), 0.36, l), h[i]); ro[i] = 0.85; }
    normalInto(M, 0, h, 8, ro); }
  { // scree and stream pebbles: stones of two sizes in grit
    const w = worley(11, 11, 51), w2 = worley(27, 27, 57), f = fb(48, 48, 3, 61), g = fb(4, 4, 4, 63), h = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) { const big = w.id[i] > 0.3, a = clamp((w.f2[i] - w.f1[i]) * 2.4), b2 = clamp((w2.f2[i] - w2.f1[i]) * 2.2), t = big ? a : b2 * 0.45, id = big ? w.id[i] : w2.id[i]; h[i] = Math.pow(t, 0.55) * 0.8 + 0.1 * f[i];
      const k = (0.2 + 0.24 * ((id * 7.7) % 1)) * (0.45 + 0.65 * Math.pow(t, 0.4)) * (0.8 + 0.4 * f[i]) * (0.85 + 0.3 * g[i]), wm = ((id * 13.3) % 1) * 0.16; put(1, i, k * (1.02 + wm), k, k * (0.98 - wm * 0.6), h[i]); }
    normalInto(M, P, h, 6, 0.85); }
  { // alpine turf: short tussocks, dry stalks, a few tiny flowers
    const d = canvas(71, (g, r, w) => { g.fillStyle = '#2e3517'; g.fillRect(0, 0, S, S);
      for (let k = 0; k < 15000; k++) { const x = r() * S, y = r() * S, l = 6 + r() * 15, a = r() * 6.283, dry = r() < 0.3, t = 0.4 + 0.6 * (k / 15000); g.strokeStyle = dry ? `hsl(${42 + r() * 12},${26 + r() * 18}%,${(22 + r() * 24) * t}%)` : `hsl(${62 + r() * 26},${24 + r() * 18}%,${(20 + r() * 22) * t}%)`; g.lineWidth = 0.8 + r() * 1.2; w(x, y, 24, (X, Y) => { g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(a) * l * 0.5 + r() * 3, Y + Math.sin(a) * l * 0.5, X + Math.cos(a + 0.4) * l, Y + Math.sin(a + 0.4) * l); g.stroke(); }); }
      for (let k = 0; k < 46; k++) { g.fillStyle = r() < 0.6 ? '#d8d6c4' : '#c9b04e'; w(r() * S, r() * S, 4, (X, Y) => { g.beginPath(); g.arc(X, Y, 1.5, 0, 7); g.fill(); }); } }, true);
    const c = fb(9, 9, 4, 73), h = new Float32Array(S * S); for (let i = 0; i < S * S; i++) { const k = 0.86 + 0.28 * c[i]; h[i] = lum(d, i) * 1.3 + c[i] * 0.2; put(2, i, d[i * 4] / 255 * k, d[i * 4 + 1] / 255 * k, d[i * 4 + 2] / 255 * k, h[i]); }
    normalInto(M, 2 * P, h, 4, 0.92); }
  { // snow: wind ripples, soft grains
    const a = fb(2, 9, 4, 81), b = fb(6, 6, 5, 83), f = fb(128, 128, 2, 87), h = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) { h[i] = 0.5 * a[i] + 0.35 * b[i] + 0.07 * f[i]; const k = 0.86 + 0.08 * b[i] + 0.04 * (f[i] - 0.5); put(3, i, k * 0.985, k * 0.995, k * 1.01, h[i]); }
    normalInto(M, 3 * P, h, 3.4, 0.6); }
  { // forest litter: brown needles, twigs, dead leaves, cones, crumbs of moss
    const d = canvas(91, (g, r, w) => { g.fillStyle = '#2b2016'; g.fillRect(0, 0, S, S);
      for (let k = 0; k < 90; k++) { const R = 20 + r() * 50, q = r() < 0.5 ? '18,13,9' : '74,56,36'; w(r() * S, r() * S, R, (X, Y) => { const G = g.createRadialGradient(X, Y, 0, X, Y, R); G.addColorStop(0, `rgba(${q},.4)`); G.addColorStop(1, `rgba(${q},0)`); g.fillStyle = G; g.fillRect(X - R, Y - R, 2 * R, 2 * R); }); }
      for (let k = 0; k < 13000; k++) { const x = r() * S, y = r() * S, l = 5 + r() * 11, a = r() * 6.283, t = 0.45 + 0.55 * k / 13000; g.strokeStyle = `hsl(${24 + r() * 18},${18 + r() * 20}%,${(22 + r() * 32) * t}%)`; g.lineWidth = 0.7 + r() * 0.8; w(x, y, 16, (X, Y) => { g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(a) * l, Y + Math.sin(a) * l); g.stroke(); }); }
      for (let k = 0; k < 120; k++) { const x = r() * S, y = r() * S, a = r() * 6.28, l = 5 + r() * 6, c = `hsl(${28 + r() * 20},${24 + r() * 24}%,${20 + r() * 22}%)`; w(x, y, 14, (X, Y) => { g.save(); g.translate(X, Y); g.rotate(a); g.fillStyle = 'rgba(8,5,3,.45)'; g.beginPath(); g.ellipse(1.5, 1.5, l, l * 0.55, 0, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * 0.95, l, 0); g.quadraticCurveTo(0, l * 0.95, -l, 0); g.fill(); g.strokeStyle = 'rgba(25,15,8,.6)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore(); }); }
      for (let k = 0; k < 46; k++) { const x = r() * S, y = r() * S, a = r() * 6.28, l = 18 + r() * 50, wd = 1.4 + r() * 2.6; w(x, y, 70, (X, Y) => { for (const [o, c] of [[2, 'rgba(6,4,3,.55)'], [0, '#3e2f22'], [-0.8, 'rgba(120,98,74,.6)']]) { g.strokeStyle = c; g.lineWidth = o === 0 ? wd : wd * 0.7; g.beginPath(); g.moveTo(X + o, Y + o); g.quadraticCurveTo(X + Math.cos(a) * l * 0.5 + 5 + o, Y + Math.sin(a) * l * 0.5 + o, X + Math.cos(a) * l + o, Y + Math.sin(a) * l + o); g.stroke(); } }); }
      for (let k = 0; k < 420; k++) { const x = r() * S, y = r() * S; g.fillStyle = `hsla(${78 + r() * 22},${34 + r() * 20}%,${17 + r() * 14}%,.75)`; w(x, y, 4, (X, Y) => { g.beginPath(); g.arc(X, Y, 1 + r() * 2.2, 0, 7); g.fill(); }); } }, true);
    const h = new Float32Array(S * S); for (let i = 0; i < S * S; i++) { h[i] = lum(d, i) * 2; put(4, i, d[i * 4] / 255, d[i * 4 + 1] / 255, d[i * 4 + 2] / 255, h[i]); }
    normalInto(M, 4 * P, h, 2.6, 0.95); }
  { // moss: soft cushions with star-shaped tips
    const w = worley(9, 9, 101), c = fb(6, 6, 4, 103), h = new Float32Array(S * S);
    const d = canvas(105, (g, r, wr) => { g.fillStyle = '#1d2a0d'; g.fillRect(0, 0, S, S); for (let k = 0; k < 12000; k++) { const x = r() * S, y = r() * S, t = 0.4 + 0.6 * k / 12000, l = 2.5 + r() * 4, a = r() * 6.28; g.strokeStyle = `hsl(${74 + r() * 22},${40 + r() * 26}%,${(17 + r() * 22) * t}%)`; g.lineWidth = 1 + r(); wr(x, y, 8, (X, Y) => { g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(a) * l, Y + Math.sin(a) * l); g.stroke(); }); } }, true);
    for (let i = 0; i < S * S; i++) { const b = 1 - clamp(w.f1[i] * 1.2), k = 0.55 + 0.6 * b + 0.25 * (c[i] - 0.5); h[i] = b * 0.7 + lum(d, i) * 0.6; put(5, i, d[i * 4] / 255 * k, d[i * 4 + 1] / 255 * k, d[i * 4 + 2] / 255 * k, h[i]); }
    normalInto(M, 5 * P, h, 4.5, 0.95); }
  return { alb: A, nrm: M };
}

// ---------------------------------------------------------------- plants: 0 conifer bark, 1 birch bark, 2 cut wood, 3 conifer bough, 4 leaf spray, 5 fern frond, 6 grass, 7 dry conifer bough
import { PL } from './layers.js';
export function plantArrays() {
  const NL = 8, A = new Uint8Array(S * S * 4 * NL), P = S * S * 4, M = new Uint8Array(S * S * 4 * 3);
  { // conifer bark: long interlocking plates, deep red-brown furrows, grey flaky faces, lichen
    const wp = fb(4, 3, 4, 201), w = worley(13, 5, 203), w2 = worley(30, 14, 205), f = fb(40, 90, 3, 207), v = fb(26, 4, 4, 209, true), v2 = fb(13, 2, 4, 213, true), li = fb(6, 6, 5, 211), h = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) { const e = w.f2[i] - w.f1[i] + (wp[i] - 0.5) * 0.5 + (f[i] - 0.5) * 0.3, fur = Math.max((1 - ss(-0.1, 0.3, e)) * 0.55, ss(0.5, 0.86, v2[i] + (f[i] - 0.5) * 0.25)), fl = 1 - ss(0, 0.12, w2.f2[i] - w2.f1[i]); h[i] = (1 - fur) * 0.62 + 0.18 * w2.id[i] - 0.1 * fl + 0.14 * f[i] + 0.12 * v[i];
      let k = 0.15 + 0.19 * (1 - fur) + 0.07 * (w2.id[i] - 0.5) - 0.04 * fl + 0.09 * (f[i] - 0.5), r = k * lerp(1.12, 1.34, fur), g = k * lerp(1.0, 0.86, fur), b = k * lerp(0.88, 0.62, fur); const m = ss(0.58, 0.72, li[i]) * (1 - fur) * 0.6; r = lerp(r, 0.36, m); g = lerp(g, 0.39, m); b = lerp(b, 0.31, m);
      const o = i * 4; A[o] = clamp(r) * 255; A[o + 1] = clamp(g) * 255; A[o + 2] = clamp(b) * 255; A[o + 3] = 255; }
    normalInto(M, 0, h, 9, 0.9); }
  { // birch bark: chalky, fine horizontal lenticels, black scars
    const f = fb(5, 40, 4, 221), g2 = fb(4, 4, 4, 223), d = canvas(225, (g, r, w) => { g.fillStyle = '#cfcabd'; g.fillRect(0, 0, S, S); for (let k = 0; k < 330; k++) { const l = 6 + r() * 34, q = r(); g.strokeStyle = `rgba(${40 + q * 50},${34 + q * 44},${30 + q * 36},${0.35 + r() * 0.5})`; g.lineWidth = 1 + r() * 2.2; w(r() * S, r() * S, 40, (X, Y) => { g.beginPath(); g.moveTo(X, Y); g.lineTo(X + l, Y + r() * 2); g.stroke(); }); }
      for (let k = 0; k < 7; k++) { const R = 4 + r() * 11; w(r() * S, r() * S, 50, (X, Y) => { g.fillStyle = 'rgba(34,28,25,.8)'; g.beginPath(); g.ellipse(X, Y, R * 1.5, R * 0.55, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(50,42,36,.6)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X - R * 3.4, Y - R * 1.5); g.quadraticCurveTo(X, Y - R * 1.9 + 9, X + R * 3.4, Y - R * 1.5); g.stroke(); }); } }, true), h = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) { const k = 0.8 + 0.28 * f[i] - 0.14 * ss(0.5, 0.8, g2[i]), o = P + i * 4; A[o] = clamp(d[i * 4] / 255 * k) * 255; A[o + 1] = clamp(d[i * 4 + 1] / 255 * k * 0.99) * 255; A[o + 2] = clamp(d[i * 4 + 2] / 255 * k * 0.97) * 255; A[o + 3] = 255; h[i] = lum(d, i) * 0.6 + f[i] * 0.4; }
    normalInto(M, P, h, 3, 0.75); }
  { // cut wood: rings from the middle, radial cracks
    const wv = fb(4, 4, 4, 231), f = fb(60, 60, 2, 233), h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, dx = x / S - 0.5, dy = y / S - 0.5, R = Math.hypot(dx, dy) * 2, a = Math.atan2(dy, dx), q = R * 21 + wv[i] * 2.4, late = ss(0.5, 0.95, q - Math.floor(q)), ck = R > 0.12 && Math.abs(Math.sin(a * 3.5 + wv[i] * 1.6)) < 0.012 / R ? 0.4 : 1, bk = R > 0.93 ? 0.4 : 1;
      const k = (0.62 - 0.2 * late + 0.1 * (f[i] - 0.5)) * ck * bk, o = 2 * P + i * 4; A[o] = clamp(k * 1.08) * 255; A[o + 1] = clamp(k * 0.82) * 255; A[o + 2] = clamp(k * 0.52) * 255; A[o + 3] = 255; h[i] = k; }
    normalInto(M, 2 * P, h, 3, 0.8); }
  const card = (l, seed, draw) => { const d = canvas(seed, draw, false), o = l * P; let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < S * S; i++) if (d[i * 4 + 3] > 200) { r += d[i * 4]; g += d[i * 4 + 1]; b += d[i * 4 + 2]; n++; } r /= n; g /= n; b /= n;
    // rows are flipped so v = 0 is the stem end; empty texels carry the mean colour so mipmaps never show dark fringes
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = ((S - 1 - y) * S + x) * 4, q = o + (y * S + x) * 4, a = d[i + 3] / 255, e = (x < 2 || y < 1 || x > S - 3 || y > S - 3) ? 0 : 1; A[q] = lerp(r, d[i], a); A[q + 1] = lerp(g, d[i + 1], a); A[q + 2] = lerp(b, d[i + 2], a); A[q + 3] = d[i + 3] * e; } };
  const bough = (dead) => (g, r) => { // a flat spray as on a real spruce: shoots with clear gaps, needles a few pixels long, pale fresh tips
    const needle = (x, y, a, l, t) => { const h = dead ? 26 + r() * 14 : 74 + r() * 30, s = dead ? 20 + r() * 14 : 20 + r() * 16, L = dead ? (14 + r() * 16) * t : (10 + r() * 12 + t * 13); g.strokeStyle = `hsl(${h},${s}%,${L}%)`; g.lineWidth = 1.1 + r() * 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); };
    const shoot = (x, y, a, len, t, d, bow) => { const st = 2.4, n = Math.max(3, Math.floor(len / st)); let px = x, py = y, q = a; const pts = []; for (let i = 0; i < n; i++) { pts.push([px, py, q]); px += Math.cos(q) * st; py += Math.sin(q) * st; q += (r() - 0.5) * 0.07 + bow; }
      g.strokeStyle = dead ? '#4a3a2c' : '#46382a'; g.lineWidth = d === 0 ? 3.4 : d === 1 ? 1.8 : 1; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
      const gap = d === 0 ? 8 : 6; if (d < 2) for (let i = d === 0 ? 8 : 5, sd = 1; i < n - 2; i += Math.round(gap * (0.55 + r() * 0.5)), sd = -sd) { const p = pts[i], f = i / n, sl = len * (d ? 0.36 : 0.74) * Math.min(1, 0.35 + f * 3) * (1 - Math.pow(f, 1.1) * 0.86) * (0.62 + r() * 0.55); if (dead && r() < 0.4) continue; shoot(p[0], p[1], p[2] + sd * (0.72 + r() * 0.3), sl, t * (0.7 + 0.3 * f), d + 1, -sd * 0.006 * (d ? 1 : 1.4)); }
      const nl = d === 0 ? 5.5 : 6.4; pts.forEach((p, i) => { if (dead && r() < 0.8) return; const f = i / n, tip = f > 0.72 && !dead ? 0.5 * d : 0; for (const s of [-1, 1]) for (let k = 0; k < 2; k++) needle(p[0], p[1], p[2] + s * (0.5 + r() * 0.65), nl * (0.7 + r() * 0.6) * (1 - 0.3 * f), t * (0.45 + 0.55 * f) + tip * r()); }); };
    shoot(S / 2, S - 2, -Math.PI / 2, S * 0.95, 0.85, 0, 0);
  };
  card(PL.bough, 241, bough(false)); card(PL.dead, 243, bough(true));
  card(PL.leaves, 251, (g, r) => { const leaf = (x, y, a, l, t) => { const h = 66 + r() * 24, L = 11 + t * 16 + r() * 8; g.save(); g.translate(x, y); g.rotate(a); const G = g.createLinearGradient(0, -l * 0.5, 0, l * 0.5); G.addColorStop(0, `hsl(${h},36%,${L}%)`); G.addColorStop(0.5, `hsl(${h},33%,${L * 1.25}%)`); G.addColorStop(1, `hsl(${h + 5},44%,${L * 0.82}%)`); g.fillStyle = G; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.2, -l * 0.55, l * 0.75, -l * 0.42, l, 0); g.bezierCurveTo(l * 0.75, l * 0.42, l * 0.2, l * 0.55, 0, 0); g.fill(); g.strokeStyle = `hsla(${h},35%,${L * 1.7}%,.6)`; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.92, 0); g.stroke(); g.restore(); };
    const tw = (x, y, a, len, d, t) => { const n = 9; let px = x, py = y; for (let i = 0; i < n; i++) { const nx = px + Math.cos(a) * len / n, ny = py + Math.sin(a) * len / n; g.strokeStyle = '#3b3025'; g.lineWidth = d ? 1.4 : 3.4; g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke(); px = nx; py = ny; a += (r() - 0.5) * 0.22; if (d < 2 && i > 0) for (const s of [-1, 1]) if (r() < 0.85) tw(px, py, a + s * (0.6 + r() * 0.5), len * (d ? 0.34 : 0.52) * (1 - i / n * 0.6), d + 1, t); if (d) for (const s of [-1, 1]) leaf(px, py, a + s * (0.7 + r() * 0.7), 10 + r() * 9, t * r()); } leaf(px, py, a, 20, t); };
    tw(S / 2, S - 2, -Math.PI / 2, S * 0.8, 0, 0.5); tw(S / 2, S - 2, -Math.PI / 2 + 0.12, S * 0.7, 0, 1); });
  card(PL.fern, 261, (g, r) => { const n = 27; for (let i = n - 1; i >= 0; i--) { const f = i / n, y = S - 26 - f * (S - 44), L = S * 0.47 * Math.pow(1 - f, 0.72) * Math.min(1, 0.45 + f * 4) + 3; for (const s of [-1, 1]) { const a = -Math.PI / 2 + s * (1.2 - f * 0.4) + (r() - 0.5) * 0.08, m = Math.max(4, Math.floor(L / 6)), dr = 6 + r() * 14; const at = (q) => [S / 2 + Math.cos(a) * L * q, y + Math.sin(a) * L * q + q * q * dr];
      for (let k = 1; k < m; k++) { const q = k / m, [px, py] = at(q), w = (1 - q * 0.75) * (4.5 + L * 0.022), li = 15 + 13 * f + r() * 9 + q * 5; g.fillStyle = `hsl(${70 + r() * 18},${32 + r() * 12}%,${li}%)`; for (const t of [-1, 1]) { g.save(); g.translate(px, py); g.rotate(a + t * 1.12); g.beginPath(); g.ellipse(w * 0.55, 0, w * 0.6, 1.9, 0, 0, 7); g.fill(); g.restore(); } } g.strokeStyle = 'hsl(66,30%,26%)'; g.lineWidth = 1.2; g.beginPath(); for (let k = 0; k <= 6; k++) g.lineTo(...at(k / 6)); g.stroke(); } } g.strokeStyle = 'hsl(48,34%,26%)'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(S / 2, S); g.lineTo(S / 2, 16); g.stroke(); });
  card(PL.grass, 271, (g, r) => { for (let k = 0; k < 120; k++) { const x = S * (0.24 + r() * 0.52), t = k / 120, l = S * (0.4 + r() * 0.55), b = (x - S / 2) * (0.5 + r() * 0.7) + (r() - 0.5) * 110, w = 3 + r() * 4.5, dry = r() < 0.2, G = g.createLinearGradient(0, S, 0, S - l); const h = dry ? 46 : 74 + r() * 22; G.addColorStop(0, `hsl(${h},36%,${7 + t * 8}%)`); G.addColorStop(1, `hsl(${h},${dry ? 34 : 42}%,${24 + t * 20}%)`); g.fillStyle = G; const tx = clamp(x + b, 8, S - 8); g.beginPath(); g.moveTo(x - w / 2, S); g.quadraticCurveTo(x + b * 0.25 - w / 2, S - l * 0.6, tx, S - l + 6); g.quadraticCurveTo(x + b * 0.25 + w / 2, S - l * 0.6, x + w / 2, S); g.fill(); } });
  return { alb: A, nrm: M };
}
// shared tileable flow / ripple normals (RG) + foam noise (B) + soft blob (A) for water, ice, mist
export function waterTex() {
  const n = 256, a = fb(6, 6, 5, 301), b = fb(10, 10, 4, 303, true), d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x * 2, Y = y * 2, i = Y * S + X, l = Y * S + (X - 2 + S) % S, r = Y * S + (X + 2) % S, u = ((Y + 2) % S) * S + X, v = ((Y - 2 + S) % S) * S + X, o = (y * n + x) * 4; d[o] = clamp(0.5 + (a[l] - a[r]) * 5) * 255; d[o + 1] = clamp(0.5 + (a[v] - a[u]) * 5) * 255; d[o + 2] = b[i] * 255; d[o + 3] = a[i] * 255; }
  return d;
}
// lit smoke / snow-cloud puffs: 2x2 atlas, RG = normal, B = lump height, A = coverage (after lookinsidevr's cloud impostors)
export function puffTex() {
  const n = 256, d = new Uint8Array(n * n * 4), h = new Float32Array(n * n), al = new Float32Array(n * n), c = n / 2;
  for (let q = 0; q < 4; q++) { const r = rng(400 + q), bl = []; for (let k = 0; k < 26; k++) { const a = r() * 6.283, R = Math.sqrt(r()) * 0.27; bl.push([0.5 + Math.cos(a) * R, 0.5 + Math.sin(a) * R, 0.08 + r() * 0.13]); } const ox = (q & 1) * c, oy = (q >> 1) * c;
    for (let y = 0; y < c; y++) for (let x = 0; x < c; x++) { const u = x / c, v = y / c; let m = 0, s = 0; for (const b of bl) { const e = 1 - ((u - b[0]) ** 2 + (v - b[1]) ** 2) / (b[2] * b[2]); if (e > 0) { m = Math.max(m, Math.sqrt(e) * b[2] * 5 + 0.2); s += e; } } const i = (oy + y) * n + ox + x; h[i] = m; al[i] = ss(0, 1.1, s) * ss(0.5, 0.36, Math.hypot(u - 0.5, v - 0.5)); } }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, l = h[y * n + Math.max(0, x - 1)], r = h[y * n + Math.min(n - 1, x + 1)], u = h[Math.min(n - 1, y + 1) * n + x], v = h[Math.max(0, y - 1) * n + x], dx = (l - r) * 5, dy = (v - u) * 5, k = 1 / Math.hypot(dx, dy, 1), o = i * 4; d[o] = (dx * k * 0.5 + 0.5) * 255; d[o + 1] = (dy * k * 0.5 + 0.5) * 255; d[o + 2] = clamp(h[i]) * 255; d[o + 3] = al[i] * 255; }
  return d;
}
