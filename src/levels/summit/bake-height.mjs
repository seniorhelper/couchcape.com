// Offline tool (not loaded by the game): node bake-height.mjs [previewDir]
// Shapes the High Peaks range, runs droplet + thermal erosion over it, writes height-data.js.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
import { clamp, lerp, ss, rng, gn, fbm, ridged, HALF, STEP, N, OHALF, OSTEP, ON, LAKE, CAMP, HUT, valleyX, valleyFloor } from './noise.js';
const here = path.dirname(fileURLToPath(import.meta.url));
const PEAKS = [ // x, z, height, reach
  [-250, -610, 405, 430], [235, -650, 372, 400], [-610, -260, 352, 400], [-640, 250, 306, 400], [520, -210, 344, 340], [-40, -760, 330, 300],
  [330, 180, 232, 270], [300, 480, 214, 280], [-520, 640, 285, 380], [720, -560, 380, 420], [-760, -650, 372, 400], [820, -40, 250, 240],
];
const smax = (a, b, k) => { const h = clamp(0.5 + 0.5 * (a - b) / k); return lerp(b, a, h) + k * h * (1 - h); };
function macro(x, z) {
  const wx = x + 70 * fbm(x / 420 + 3, z / 420, 3), wz = z + 70 * fbm(x / 420, z / 420 + 9, 3);
  const rg = ridged(wx / 520 + 1.7, wz / 520 - 0.4, 5), r2 = Math.hypot(x, z);
  let h = 40 + 215 * rg * rg + 30 * fbm(x / 260, z / 260, 3);
  let p = -200;
  for (const [px, pz, ph, pr] of PEAKS) {
    const dx = wx - px, dz = wz - pz, d = Math.hypot(dx, dz) / pr, a = Math.atan2(dz, dx);
    const arm = 0.86 + 0.20 * Math.cos(a * 3 + px) + 0.13 * Math.cos(a * 5 + pz);         // buttresses and aretes
    const t = 1 - d / arm; if (t > -0.4) p = smax(p, ph * (t > 0 ? Math.pow(t, 1.12) : t) + 26 * (rg - 0.5), 22);
  }
  h = smax(h * 0.82, p + 24, 40);
  // far ranges climb higher
  const far = ss(900, 2400, r2); { const fr = ridged(wx / 1900 + 5.3, wz / 1900 + 0.7, 4), fr2 = ridged(wx / 900 + 1.3, wz / 900 + 4.1, 3); h = lerp(h, 40 + 760 * Math.pow(fr, 2.1) + 190 * fr2 * fr2 * fr, far); }
  // the U-shaped glacial valley
  const vf = valleyFloor(z), dv = Math.abs(x - valleyX(z)), open = ss(-470, -330, z) , w = lerp(60, 128, ss(-330, -60, z)) + ss(250, 700, z) * 60;
  const u = ss(w, w + 250, dv); const vk = (1 - u) * open * (1 - ss(1300, 2200, r2));
  h = lerp(h, vf + 7 * fbm(x / 90, z / 90, 3) + Math.pow(clamp((dv - w * 0.7) / 150), 2) * 46, vk);
  // east basin that holds the cloud sea
  const bx = (x - 690) / 260, bz = (z - 470) / 420, b = 1 - ss(0.55, 1.15, Math.hypot(bx, bz));
  h = lerp(h, 24 + 16 * fbm(x / 120, z / 120, 3) + 60 * Math.pow(ridged(x / 240 + 2, z / 240, 3), 3), b);
  // avalanche slope: a broad open face that aims at the camp
  { const ax = -250, az = -560, bx2 = CAMP.x + 8, bz2 = CAMP.z - 60, lx = bx2 - ax, lz = bz2 - az, L = Math.hypot(lx, lz), t = clamp(((x - ax) * lx + (z - az) * lz) / (L * L)), cx = ax + lx * t, cz = az + lz * t, d = Math.hypot(x - cx, z - cz);
    const y = lerp(392, CAMP.y + 6, Math.pow(t, 0.72)); h = lerp(h, y + 5 * fbm(x / 60, z / 60, 2), (1 - ss(32, 100, d)) * 0.93 * ss(0, 0.12, t)); }
  return h;
}
const H = new Float64Array(N * N), at = (i, j) => H[j * N + i];
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = macro(i * STEP - HALF, j * STEP - HALF);
const M0 = Float64Array.from(H);
// droplet erosion
const R = rng(4242), BR = 2.4, brush = []; { let s = 0; for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) { const d = Math.hypot(x, y); if (d < BR) { brush.push([x, y, BR - d]); s += BR - d; } } brush.forEach(b => { b[2] /= s; }); }
const S = 1 / STEP; for (let i = 0; i < H.length; i++) H[i] *= S;   // unit cells
for (let n = 0; n < 120000; n++) {
  let x = 4 + R() * (N - 9), y = 4 + R() * (N - 9), dx = 0, dy = 0, sp = 1, wa = 1, sed = 0;
  for (let k = 0; k < 46; k++) {
    const i = x | 0, j = y | 0, u = x - i, v = y - j, a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
    const gx = (b - a) * (1 - v) + (d - c) * v, gy = (c - a) * (1 - u) + (d - b) * u, h0 = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
    dx = dx * 0.08 - gx * 0.92; dy = dy * 0.08 - gy * 0.92; const l = Math.hypot(dx, dy); if (l < 1e-6) break; dx /= l; dy /= l; x += dx; y += dy;
    if (x < 4 || y < 4 || x > N - 5 || y > N - 5) break;
    const i2 = x | 0, j2 = y | 0, u2 = x - i2, v2 = y - j2, h1 = at(i2, j2) * (1 - u2) * (1 - v2) + at(i2 + 1, j2) * u2 * (1 - v2) + at(i2, j2 + 1) * (1 - u2) * v2 + at(i2 + 1, j2 + 1) * u2 * v2, dh = h1 - h0;
    const cap = Math.max(-dh, 0.01) * Math.min(sp, 3) * wa * 1.5;
    if (sed > cap || dh > 0) { const dep = dh > 0 ? Math.min(dh, sed) : (sed - cap) * 0.2; sed -= dep; H[j * N + i] += dep * (1 - u) * (1 - v); H[j * N + i + 1] += dep * u * (1 - v); H[(j + 1) * N + i] += dep * (1 - u) * v; H[(j + 1) * N + i + 1] += dep * u * v; }
    else { const er = Math.min((cap - sed) * 0.16, -dh); for (const q of brush) H[(j + q[1]) * N + i + q[0]] -= er * q[2]; sed += er; }
    sp = Math.sqrt(Math.max(0.01, sp * sp - dh * 4)); wa *= 0.975;
  }
}
for (let it = 0; it < 14; it++) for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { // thermal: scree slides below cliffs
  const o = j * N + i; let bi = -1, bd = 1.35; for (const q of [o - 1, o + 1, o - N, o + N]) { const d = H[o] - H[q]; if (d > bd) { bd = d; bi = q; } } if (bi >= 0) { const m = (bd - 1.35) * 0.22; H[o] -= m; H[bi] += m; } }
for (let i = 0; i < H.length; i++) { H[i] /= S; if (H[i] > 130) H[i] = 130 + (H[i] - 130) * 1.22; M0[i] = M0[i] > 130 ? 130 + (M0[i] - 130) * 1.22 : M0[i]; }
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const o = j * N + i, x = i * STEP - HALF, z = j * STEP - HALF, e = ss(0, 90, HALF - Math.max(Math.abs(x), Math.abs(z)));
  let h = lerp(M0[o], H[o], e);
  // stamps: forest floor and set-piece pads stay readable after erosion
  const dv = Math.abs(x - valleyX(z)), inV = (1 - ss(110, 170, dv)) * ss(-330, -250, z); h = lerp(h, M0[o], inV * 0.8);
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z); h = lerp(h, dl < LAKE.r ? LAKE.y - 5 * (1 - (dl / LAKE.r) ** 2) - 0.5 : LAKE.y + (dl - LAKE.r) * 0.16, 1 - ss(LAKE.r + 14, LAKE.r + 75, dl));
  const dc = Math.hypot(x - CAMP.x, z - CAMP.z); h = lerp(h, CAMP.y + 0.6 * gn(x / 20, z / 20), 1 - ss(26, 62, dc));
  const dh = Math.hypot(x - HUT.x, z - HUT.z); h = lerp(h, 84, 1 - ss(12, 48, dh));
  H[o] = clamp(h, 2, 408);
}
const O = new Float64Array(ON * ON); for (let j = 0; j < ON; j++) for (let i = 0; i < ON; i++) O[j * ON + i] = (() => { const h = clamp(macro(i * OSTEP - OHALF, j * OSTEP - OHALF), 0, 1400); return h > 130 ? 130 + (h - 130) * 1.22 : h; })();
const enc = (A, n, k) => { const u = new Uint8Array(n * n * 2); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * n + i, q = Math.round(A[o] * k), p = i ? Math.round(A[o - 1] * k) : j ? Math.round(A[o - n] * k) : 0, d = (q - p) & 65535; u[o] = d & 255; u[n * n + o] = d >> 8; } return Buffer.from(u).toString('base64'); };
fs.writeFileSync(path.join(here, 'height-data.js'), `// Generated by bake-height.mjs (original procedural terrain with simulated erosion). Delta-coded 16-bit heights: inner 1/64 m, far 1/16 m.\nexport const INNER = '${enc(H, N, 64)}';\nexport const OUTER = '${enc(O, ON, 16)}';\n`);
let mx = 0, mxi = 0; H.forEach((v, i) => { if (v > mx) { mx = v; mxi = i; } }); console.log('inner max', mx.toFixed(1), 'at', (mxi % N) * STEP - HALF, ((mxi / N) | 0) * STEP - HALF, 'outer max', Math.max(...O).toFixed(0));
if (process.argv[2]) {
  const png = (A, n, step, f, up) => { const W = n * up, raw = Buffer.alloc((W * 3 + 1) * W); const g = (x, y) => { x = clamp(x, 0, n - 1.001); y = clamp(y, 0, n - 1.001); const i = x | 0, j = y | 0, u = x - i, v = y - j; return (A[j * n + i] * (1 - u) + A[j * n + i + 1] * u) * (1 - v) + (A[(j + 1) * n + i] * (1 - u) + A[(j + 1) * n + i + 1] * u) * v; };
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const X = x / up, Y = y / up, h = g(X, Y), dx = (g(X + 1, Y) - g(X - 1, Y)) / (2 * step), dy = (g(X, Y + 1) - g(X, Y - 1)) / (2 * step), l = 1 / Math.hypot(dx, dy, 1), s = clamp((-dx * 0.75 - dy * 0.22 + 0.46) * l / 0.9, 0.05, 1), t = h / 400, c = h > 210 && 1 / l < 1.5 ? [235, 240, 250] : 1 / l > 1.45 ? [130, 120, 115] : [90 + t * 80, 120 + t * 40, 70], o = y * (W * 3 + 1) + 1 + x * 3; for (let q = 0; q < 3; q++) raw[o + q] = c[q] * s; }
    const crc = b => zlib.crc32(b) >>> 0, ch = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const b = Buffer.concat([Buffer.from(t), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(b)); return Buffer.concat([l, b, c]); }, hd = Buffer.alloc(13); hd.writeUInt32BE(W, 0); hd.writeUInt32BE(W, 4); hd[8] = 8; hd[9] = 2;
    fs.writeFileSync(f, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', hd), ch('IDAT', zlib.deflateSync(raw)), ch('IEND', Buffer.alloc(0))])); };
  png(H, N, STEP, path.join(process.argv[2], 'inner.png'), 4); png(O, ON, OSTEP, path.join(process.argv[2], 'outer.png'), 6);
}
