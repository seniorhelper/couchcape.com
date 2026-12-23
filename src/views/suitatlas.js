// Paints one suit atlas per hero: albedo + glow mask, tangent normals, and roughness/metal/cloth-kind. All drawn in code.
// Seams, stitching, piping, panels, bolts and worn edges are drawn at the same time into colour, height and material, so they line up
// the way they do on a real costume: a seam is a groove AND darker AND has thread on both sides.
import * as THREE from 'three';

export const BASE = 1024; // layout units
/** x, y, w, h in layout units. Torso, arm and leg hold HALF the circumference (the other half is mirrored) for double detail. */
export const RECT = {
  torso: [0, 0, 576, 704], arm: [576, 0, 448, 480], leg: [576, 480, 448, 544], badge: [0, 704, 256, 256],
  plate: [256, 704, 160, 160], plate2: [416, 704, 160, 160], belt: [256, 864, 320, 64],
  glow: [256, 928, 48, 96], metal: [304, 928, 96, 96], dark: [400, 928, 88, 96], cloth: [488, 928, 88, 96]
};
/** uv inside a rect, inset two pixels so mip levels never bleed */
export function uvIn(name, s, t, out) { const r = RECT[name], m = 3; out[0] = (r[0] + m + s * (r[2] - 2 * m)) / BASE; out[1] = (r[1] + m + t * (r[3] - 2 * m)) / BASE; return out; }

const hex = (h) => '#' + (h >>> 0).toString(16).padStart(6, '0');
const mix = (a, b, t) => { const f = (s) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t); return (f(16) << 16) | (f(8) << 8) | f(0); };
const gray = (v) => { const g = Math.max(0, Math.min(255, Math.round(v * 255))); return `rgb(${g},${g},${g})`; };
const mat = (sel, rough, metal) => `rgb(${Math.round(sel * 255)},${Math.round(rough * 255)},${Math.round(metal * 255)})`;
export const lum = (h) => (((h >> 16) & 255) * 0.3 + ((h >> 8) & 255) * 0.59 + (h & 255) * 0.11) / 255;

class Pen { // draws into four canvases at once
  constructor(size) {
    this.S = size; this.k = size / BASE; this.c = ['col', 'hgt', 'mat', 'emi'].map(() => { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: true }); g.setTransform(this.k, 0, 0, this.k, 0, 0); g.lineJoin = g.lineCap = 'round'; return g; });
    [this.col, this.hgt, this.mt, this.emi] = this.c;
    this.col.fillStyle = '#333'; this.hgt.fillStyle = gray(0.5); this.mt.fillStyle = mat(0, 0.8, 0); this.emi.fillStyle = '#000'; for (const g of this.c) g.fillRect(0, 0, BASE, BASE);
    let a = 4242; this.r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  }
  region(name, fn) { const r = RECT[name]; for (const g of this.c) { g.save(); g.beginPath(); g.rect(r[0], r[1], r[2], r[3]); g.clip(); g.translate(r[0], r[1]); } fn(r[2], r[3]); for (const g of this.c) g.restore(); }
  clip(path, fn) { for (const g of this.c) { g.save(); g.clip(path); } fn(); for (const g of this.c) g.restore(); }
  /** solid area: colour, optional height, cloth kind, roughness, metal */
  fill(path, color, o = {}) {
    if (color !== null) { this.col.fillStyle = typeof color === 'number' ? hex(color) : color; this.col.fill(path); }
    if (o.h !== undefined) { this.hgt.fillStyle = gray(o.h); this.hgt.fill(path); }
    if (o.sel !== undefined || o.rough !== undefined) { this.mt.fillStyle = mat(o.sel ?? 0, o.rough ?? 0.8, o.metal ?? 0); this.mt.fill(path); }
    if (o.glow || o.h !== undefined) { this.emi.fillStyle = gray(o.glow || 0); this.emi.fill(path); }
  }
  stroke(g, path, style, w, dash) { g.strokeStyle = style; g.lineWidth = w; g.setLineDash(dash || []); g.stroke(path); if (dash) g.setLineDash([]); }
  /** sewn seam: soft puckered valley, dark crease, a row of thread each side */
  seam(path, thread, w = 1) {
    this.stroke(this.hgt, path, 'rgba(0,0,0,0.10)', 13 * w); this.stroke(this.hgt, path, 'rgba(0,0,0,0.22)', 6 * w); this.stroke(this.hgt, path, 'rgba(0,0,0,0.75)', 2 * w);
    this.stroke(this.col, path, 'rgba(0,0,0,0.13)', 11 * w); this.stroke(this.col, path, 'rgba(0,0,0,0.55)', 1.8 * w);
    if (thread === undefined) return;
    // thread rows: stroke wide dashes, then cover the middle again with the crease
    this.stitch(path, thread, 7.4 * w);
  }
  stitch(path, thread, gap) { // two dashed rows made by masking a wide dash with a slightly narrower one
    const off = this._tmp || (this._tmp = document.createElement('canvas')); if (off.width !== this.S) off.width = off.height = this.S;
    const g = off.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.S, this.S); g.setTransform(this.col.getTransform()); g.lineCap = 'butt'; g.lineJoin = 'round';
    g.globalCompositeOperation = 'source-over'; g.strokeStyle = '#fff'; g.lineWidth = gap + 1.7; g.setLineDash([4.4, 2.6]); g.stroke(path); g.setLineDash([]);
    g.globalCompositeOperation = 'destination-out'; g.lineWidth = gap - 1.7; g.stroke(path);
    const put = (ctx, c, a) => { g.globalCompositeOperation = 'source-in'; g.fillStyle = c; const T = g.getTransform(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillRect(0, 0, this.S, this.S); g.setTransform(T); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = a; ctx.drawImage(off, 0, 0); ctx.restore(); };
    put(this.col, hex(thread), 0.85); put(this.hgt, '#fff', 0.45);
  }
  /** round cord sewn along an edge */
  pipe(path, color, w = 5, o = {}) {
    this.stroke(this.col, path, 'rgba(0,0,0,0.42)', w + 4); this.stroke(this.hgt, path, 'rgba(0,0,0,0.5)', w + 3.4);
    this.stroke(this.col, path, hex(color), w); this.stroke(this.col, path, hex(mix(color, 0xffffff, 0.25)), w * 0.35);
    for (let i = 0; i < 4; i++) this.stroke(this.hgt, path, gray(0.55 + i * 0.09), w * (1 - i * 0.24));
    this.stroke(this.mt, path, mat(o.sel ?? 0.45, o.rough ?? 0.42, o.metal ?? 0.1), w);
  }
  /** recessed channel with a light inside */
  light(path, w = 3) { this.stroke(this.col, path, 'rgba(0,0,0,0.6)', w + 5); this.stroke(this.hgt, path, gray(0.62), w + 6); this.stroke(this.hgt, path, gray(0.3), w + 1.5); this.stroke(this.mt, path, mat(1, 0.3, 0.2), w + 5); this.stroke(this.col, path, '#d8f4ff', w); this.stroke(this.emi, path, gray(0.35), w + 3); this.stroke(this.emi, path, '#fff', w); }
  /** hard pad with bevel, inner line, edge wear and corner screws */
  pad(path, color, o = {}) {
    const b = o.bevel ?? 7, lo = o.lo ?? 0.5, hi = o.hi ?? 0.78;
    this.stroke(this.hgt, path, gray(0.25), 5); this.stroke(this.col, path, 'rgba(0,0,0,0.5)', 6);
    this.fill(path, color, { h: lo, sel: o.sel ?? 1, rough: o.rough ?? 0.35, metal: o.metal ?? 0.5 });
    this.clip(path, () => {
      this.hgt.fillStyle = gray(hi); this.hgt.fill(path); for (let i = 0; i < 6; i++) this.stroke(this.hgt, path, gray(lo + (hi - lo) * i / 6), b * 2 * (1 - i / 6));
      this.stroke(this.col, path, hex(mix(color, 0xffffff, 0.22)), b * 1.5); this.stroke(this.col, path, 'rgba(0,0,0,0.28)', b * 0.5);
      if (o.inner !== false) { this.col.save(); this.stroke(this.col, path, 'rgba(0,0,0,0.0)', 1); this.col.restore(); }
      if (o.wear) this.wear(path, o.wear, b);
    });
  }
  wear(path, amt, b) { // worn paint: bright chips scattered along the rim
    this.col.save(); this.mt.save(); const n = 90 * amt;
    for (const [w, d] of [[b * 1.1, [2, 17, 5, 31, 1.5, 9]], [b * 0.7, [7, 23, 2, 13]]]) { this.stroke(this.col, path, `rgba(235,240,248,${0.4 * amt})`, w, d); this.stroke(this.mt, path, mat(1, 0.28, 0.95), w * 0.7, d); }
    this.col.restore(); this.mt.restore(); return n;
  }
  dot(x, y, r, color, o = {}) { const p = new Path2D(); p.arc(x, y, r, 0, 6.3); this.stroke(this.hgt, p, gray(0.2), 2); this.stroke(this.col, p, 'rgba(0,0,0,0.5)', 2.4); this.fill(p, color, { h: 0.78, sel: 1, rough: o.rough ?? 0.3, metal: o.metal ?? 0.9 }); const q = new Path2D(); q.arc(x - r * 0.25, y - r * 0.25, r * 0.45, 0, 6.3); this.fill(q, mix(color, 0xffffff, 0.45), { h: 0.92 }); }
  shade(path, a, blur) { for (let i = 0; i < 5; i++) this.stroke(this.col, path, `rgba(0,0,0,${a / 5})`, blur * (1 - i / 5)); }
}
const P = (pts, close = true) => { const p = new Path2D(); pts.forEach((q, i) => { if (!i) p.moveTo(q[0], q[1]); else if (q.length === 4) p.quadraticCurveTo(q[0], q[1], q[2], q[3]); else if (q.length === 6) p.bezierCurveTo(...q); else p.lineTo(q[0], q[1]); }); if (close) p.closePath(); return p; };
const rect = (x, y, w, h, r = 0) => { const p = new Path2D(); if (p.roundRect) p.roundRect(x, y, w, h, r); else p.rect(x, y, w, h); return p; };

// ------------------------------------------------------------------ cloth patterns (pressed or printed into the suit)
function pattern(p, S, x0, y0, w, h, dens = 1) {
  const g = p.col, H = p.hgt, r = p.r, dark = 'rgba(0,0,0,0.17)', lite = 'rgba(255,255,255,0.10)';
  const each = (n, fn) => { for (let i = 0; i < n; i++) fn(x0 + r() * w, y0 + r() * h, i); };
  switch (S.pattern) {
    case 'hex': { // pressed honeycomb armour cloth
      const R = 7 * dens, dx = R * Math.sqrt(3), dy = R * 1.5;
      for (let j = 0, y = y0; y < y0 + h + R; y += dy, j++) for (let x = x0 + (j & 1 ? dx / 2 : 0); x < x0 + w + R; x += dx) { const q = new Path2D(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; q[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * R * 0.86, y + Math.sin(a) * R * 0.86); } q.closePath(); H.fillStyle = 'rgba(255,255,255,0.15)'; H.fill(q); g.fillStyle = 'rgba(255,255,255,0.05)'; g.fill(q); p.stroke(H, q, 'rgba(0,0,0,0.13)', 1.3); }
      break; }
    case 'ribbon': for (let k = 0; k < 7; k++) { const a = P([[x0 + w * (k / 6 - 0.4), y0], [x0 + w * (k / 6 + 0.5), y0 + h * 0.3, x0 + w * (k / 6 - 0.1), y0 + h * 0.62], [x0 + w * (k / 6 - 0.4), y0 + h * 0.85, x0 + w * (k / 6 + 0.2), y0 + h]], false); p.stroke(H, a, 'rgba(255,255,255,0.13)', 15); p.stroke(H, a, 'rgba(255,255,255,0.13)', 9); p.stroke(g, a, k & 1 ? lite : dark, 13); } break;
    case 'gear': each(22 * dens, (x, y) => { const R = 9 + r() * 20, n = 10, q = new Path2D(); for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * 6.283, e = (i & 3) < 2 ? R : R * 0.82; q[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * e, y + Math.sin(a) * e); } q.closePath(); p.stroke(H, q, 'rgba(0,0,0,0.35)', 2); p.stroke(g, q, dark, 1.8); const c = new Path2D(); c.arc(x, y, R * 0.45, 0, 6.3); p.stroke(H, c, 'rgba(0,0,0,0.3)', 1.6); p.stroke(g, c, dark, 1.4); }); break;
    case 'facet': { const n = 9, c = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) c.push([x0 + (i + (r() - 0.5) * 0.8) * w / n, y0 + (j + (r() - 0.5) * 0.8) * h / n]); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (const t of [[0, 1, n + 1], [1, n + 2, n + 1]]) { const a = j * (n + 1) + i, q = P(t.map((k) => c[a + k])), v = r(); H.fillStyle = `rgba(${v > 0.5 ? '255,255,255' : '0,0,0'},${0.05 + 0.14 * Math.abs(v - 0.5)})`; H.fill(q); g.fillStyle = v > 0.6 ? `rgba(190,240,255,${(v - 0.6) * 0.42})` : `rgba(20,0,60,${(0.6 - v) * 0.3})`; g.fill(q); p.stroke(H, q, 'rgba(255,255,255,0.12)', 1.4); } break; }
    case 'fold': { for (let k = 0; k < 16; k++) { const x = x0 + r() * w, y = y0 + r() * h, L = 40 + r() * 90, a = (r() > 0.5 ? 0.9 : 2.25) + (r() - 0.5) * 0.3, q = P([[x, y], [x + Math.cos(a) * L, y + Math.sin(a) * L], [x + Math.cos(a + 0.8) * L * 0.8, y + Math.sin(a + 0.8) * L * 0.8]]); const gr = g.createLinearGradient(x, y, x + Math.cos(a) * L, y + Math.sin(a) * L); gr.addColorStop(0, 'rgba(90,50,40,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0.16)'); g.fillStyle = gr; g.fill(q); H.fillStyle = 'rgba(255,255,255,0.10)'; H.fill(q); p.stroke(H, q, 'rgba(0,0,0,0.2)', 1.4); } break; }
    case 'rivet': for (let y = y0 + 26; y < y0 + h; y += 62) { const l = P([[x0, y], [x0 + w, y]], false); p.seam(l, 0xd9a860, 0.8); } for (let y = y0 + 26; y < y0 + h; y += 62) for (let x = x0 + 18; x < x0 + w; x += 40) p.dot(x, y - 14, 3.2, 0xb5652c); break;
    case 'vine': for (let k = 0; k < 7 * dens; k++) { let x = x0 + r() * w, y = y0 + h, a = -1.57; const q = new Path2D(); q.moveTo(x, y); const lv = []; for (let i = 0; i < 60 && y > y0; i++) { a += (r() - 0.5) * 0.7 + (-1.57 - a) * 0.12; x += Math.cos(a) * 14; y += Math.sin(a) * 14; q.lineTo(x, y); if (i % 3 === 1) lv.push([x, y, a + (i % 2 ? 0.9 : -0.9)]); } p.stroke(g, q, 'rgba(0,0,0,0.35)', 6); p.stroke(H, q, 'rgba(255,255,255,0.28)', 4.4); p.stroke(g, q, '#5c8a34', 3); for (const [lx, ly, la] of lv) { const L = 15 + r() * 9, c = Math.cos(la), s = Math.sin(la), l = P([[lx, ly], [lx + c * L * 0.5 - s * L * 0.42, ly + s * L * 0.5 + c * L * 0.42, lx + c * L, ly + s * L], [lx + c * L * 0.5 + s * L * 0.42, ly + s * L * 0.5 - c * L * 0.42, lx, ly]]); p.stroke(g, l, 'rgba(0,0,0,0.35)', 3); p.fill(l, r() > 0.5 ? 0x7cb83c : 0x4f9434); H.fillStyle = 'rgba(255,255,255,0.35)'; H.fill(l); p.stroke(H, P([[lx, ly], [lx + c * L, ly + s * L]], false), 'rgba(0,0,0,0.4)', 1.2); } } break;
    case 'stars': each(150 * dens, (x, y, i) => { const R = 0.8 + r() * r() * 4, q = new Path2D(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, e = k & 1 ? R * 0.35 : R; q[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * e, y + Math.sin(a) * e); } q.closePath(); p.fill(q, i % 5 ? 0xfff4d0 : 0xffc83d); if (R > 2.4) { p.emi.fillStyle = gray(0.55); p.emi.fill(q); } }); for (let k = 0; k < 5; k++) { let x = x0 + r() * w, y = y0 + r() * h; const q = new Path2D(); q.moveTo(x, y); for (let i = 0; i < 4; i++) { x += (r() - 0.5) * 120; y += (r() - 0.5) * 120; q.lineTo(x, y); } p.stroke(g, q, 'rgba(255,214,120,0.35)', 1.2); } break;
    case 'slime': each(120 * dens, (x, y) => { const R = 3 + r() * r() * 15, q = new Path2D(); q.arc(x, y, R, 0, 6.3); for (let i = 0; i < 4; i++) { const c = new Path2D(); c.arc(x, y, R * (1 - i * 0.22), 0, 6.3); H.fillStyle = 'rgba(255,255,255,0.10)'; H.fill(c); } const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, 'rgba(240,255,200,0.05)'); gr.addColorStop(0.85, 'rgba(240,255,200,0.28)'); gr.addColorStop(1, 'rgba(240,255,200,0)'); g.fillStyle = gr; g.fill(q); }); break;
    case 'flame': for (let k = 0; k < 26 * dens; k++) { const x = x0 + r() * w, y = y0 + h * (0.35 + r() * 0.7), L = 50 + r() * 110, W = 9 + r() * 16, q = P([[x - W, y], [x - W * 0.7, y - L * 0.5, x + W * 0.5, y - L], [x + W * 0.1, y - L * 0.45, x + W, y]]); const gr = g.createLinearGradient(x, y, x, y - L); gr.addColorStop(0, 'rgba(255,120,20,0.36)'); gr.addColorStop(1, 'rgba(120,20,5,0.05)'); g.fillStyle = gr; g.fill(q); H.fillStyle = 'rgba(255,255,255,0.10)'; H.fill(q); p.stroke(H, q, 'rgba(0,0,0,0.25)', 1.6); } break;
    case 'ice': for (let k = 0; k < 34 * dens; k++) { const x = x0 + r() * w, y = y0 + r() * h, a = r() * 6.28, n = 3 + (r() * 3 | 0), q = new Path2D(); for (let i = 0; i < n; i++) { const e = 14 + r() * 38, b = a + i / n * 6.28; q[i ? 'lineTo' : 'moveTo'](x + Math.cos(b) * e, y + Math.sin(b) * e); } q.closePath(); H.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},0.10)`; H.fill(q); g.fillStyle = `rgba(220,246,255,${0.05 + r() * 0.16})`; g.fill(q); p.stroke(H, q, 'rgba(255,255,255,0.2)', 1.3); p.stroke(g, q, 'rgba(235,250,255,0.35)', 1); } break;
    case 'rubber': for (let y = y0 + 8; y < y0 + h; y += 17) { const q = P([[x0, y], [x0 + w, y]], false); p.stroke(H, q, 'rgba(0,0,0,0.28)', 5); p.stroke(H, q, 'rgba(0,0,0,0.3)', 2); p.stroke(g, q, 'rgba(90,0,50,0.22)', 3); } break;
    case 'bolt': for (let k = 0; k < 9 * dens; k++) { let x = x0 + r() * w, y = y0 - 10; const q = new Path2D(); q.moveTo(x, y); while (y < y0 + h) { x += (r() - 0.5) * 46; y += 16 + r() * 34; q.lineTo(x, y); } if (k % 3 === 0) p.light(q, 2); else { p.stroke(H, q, 'rgba(0,0,0,0.4)', 3); p.stroke(g, q, 'rgba(255,255,255,0.10)', 2); } } break;
  }
}

// ------------------------------------------------------------------ chest emblems (unit box -1..1, y down)
const EMB = {
  z: () => [P([[-0.62, -0.6], [0.66, -0.6], [0.56, -0.2], [-0.02, 0.24], [0.62, 0.24], [0.48, 0.62], [-0.68, 0.62], [-0.58, 0.24], [0.02, -0.2], [-0.72, -0.2]])],
  chevron: () => [-0.42, 0.0, 0.42].map((y) => P([[-0.62, y + 0.1], [0, y - 0.34], [0.62, y + 0.1], [0.62, y + 0.34], [0, y - 0.08], [-0.62, y + 0.34]])),
  clock: () => { const o = []; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, b = i % 3 ? 0.62 : 0.5, w = i % 3 ? 0.035 : 0.065, c = Math.cos(a), s = Math.sin(a); o.push(P([[c * b - s * w, s * b + c * w], [c * 0.78 - s * w, s * 0.78 + c * w], [c * 0.78 + s * w, s * 0.78 - c * w], [c * b + s * w, s * b - c * w]])); } o.push(P([[-0.06, 0.1], [-0.05, -0.56], [0, -0.66], [0.05, -0.56], [0.06, 0.1]]), P([[-0.05, 0.05], [0.4, 0.26], [0.46, 0.2], [0.05, -0.05]])); return o; },
  gem: () => [P([[0, -0.78], [0.3, -0.1], [0, 0.0], [-0.3, -0.1]]), P([[0.36, -0.08], [0.6, 0], [0, 0.8], [0.02, 0.08]]), P([[-0.36, -0.08], [-0.6, 0], [0, 0.8], [-0.02, 0.08]]), P([[0.08, -0.72], [0.62, -0.08], [0.36, -0.14]]), P([[-0.08, -0.72], [-0.62, -0.08], [-0.36, -0.14]])],
  leaf: () => [P([[0.02, 0.78], [0.03, 0.1, 0.05, -0.74], [0.75, -0.1, 0.02, 0.78]]), P([[-0.05, 0.7], [-0.72, -0.1, -0.03, -0.72], [-0.02, 0.1, -0.05, 0.7]])],
  crane: () => [P([[-0.02, 0.5], [-0.8, -0.3], [-0.08, -0.12]]), P([[0.02, 0.5], [0.8, -0.3], [0.08, -0.12]]), P([[0, -0.18], [0.16, -0.72], [0.34, -0.6], [0.2, -0.56], [0.08, -0.06]]), P([[-0.12, 0.46], [0, 0.8], [0.12, 0.46], [0, 0.58]])],
  gear: () => { const q = new Path2D(); for (let i = 0; i < 40; i++) { const a = i / 40 * 6.2832, e = i % 4 < 2 ? 0.8 : 0.62; q[i ? 'lineTo' : 'moveTo'](Math.cos(a) * e, Math.sin(a) * e); } q.closePath(); q.moveTo(0.36, 0); q.arc(0, 0, 0.36, 0, 6.2832, true); const c = new Path2D(); c.arc(0, 0, 0.2, 0, 6.3); return [q, c]; },
  star: () => { const q = new Path2D(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, e = i & 1 ? 0.34 : 0.82; q[i ? 'lineTo' : 'moveTo'](Math.cos(a) * e, Math.sin(a) * e); } q.closePath(); return [q]; },
  drop: () => [P([[0, -0.8], [0.2, -0.3, 0.46, 0.06], [0.72, 0.72, 0, 0.72], [-0.72, 0.72, -0.46, 0.06], [-0.2, -0.3, 0, -0.8]])],
  flame: () => [P([[0.05, -0.85], [0.1, -0.4, 0.42, -0.12], [0.86, 0.5, 0.12, 0.76], [0.5, 0.3, 0.06, 0.0], [-0.02, 0.4, -0.12, 0.76], [-0.84, 0.5, -0.4, -0.12], [-0.3, 0.05, -0.18, 0.1], [-0.3, -0.45, 0.05, -0.85]])],
  flake: () => { const o = []; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), T = (u, w) => [c * u - s * w, s * u + c * w]; o.push(P([T(0.1, -0.055), T(0.8, -0.045), T(0.86, 0), T(0.8, 0.045), T(0.1, 0.055)])); for (const k of [0.36, 0.56]) for (const q of [1, -1]) o.push(P([T(k, 0), T(k + 0.2, q * 0.22), T(k + 0.12, q * 0.26), T(k - 0.1, 0)])); } return o; },
  ring: () => { const q = new Path2D(); q.arc(0, 0, 0.78, 0, 6.2832); q.closePath(); q.moveTo(0.52, 0); q.arc(0, 0, 0.52, 0, 6.2832, true); const c = new Path2D(); c.arc(0, 0, 0.3, 0, 6.3); return [q, c]; },
  bolt: () => [P([[0.24, -0.86], [-0.52, 0.12], [-0.08, 0.12], [-0.26, 0.86], [0.54, -0.16], [0.1, -0.16]])]
};
export const BADGE_R = { // outline radius by angle (0 = +x, y down), unit = half width
  circle: () => 0.92, blob: (a) => 0.86 + 0.07 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 5),
  diamond: (a) => 0.98 / Math.pow(Math.pow(Math.abs(Math.cos(a)) / 0.92, 1.15) + Math.pow(Math.abs(Math.sin(a)), 1.15), 1 / 1.15),
  hex: (a) => { const k = Math.PI / 3; let b = ((a % k) + k) % k; return 0.84 / Math.cos(b - k / 2); },
  shield: (a) => { const c = Math.cos(a), s = Math.sin(a); let r = 9; const pts = [[-0.86, -0.62], [0, -0.86], [0.86, -0.62], [0.78, 0.18], [0, 0.96], [-0.78, 0.18]]; for (let i = 0; i < 6; i++) { const A = pts[i], B = pts[(i + 1) % 6], ex = B[0] - A[0], ey = B[1] - A[1], d = c * ey - s * ex; if (Math.abs(d) < 1e-6) continue; const t = (A[0] * ey - A[1] * ex) / d, u = (A[0] * s - A[1] * c) / d; if (t > 0 && u >= -0.001 && u <= 1.001) r = Math.min(r, t); } return Math.min(r, 1); }
};

// ------------------------------------------------------------------ the whole suit
export function paintSuit(S, size = 1536) {
  const p = new Pen(size), slime = S.pattern === 'slime', sel = S.sel, trimMetal = slime ? 0 : Math.max(0.45, S.metal), cr = slime ? 0.08 : sel > 0.3 ? 0.6 : 0.78;
  const thread = mix(S.trim, 0xffffff, 0.15), dark = mix(S.side, 0x05060a, 0.45);
  // neckline height as a fraction of the torso map (see body.js: v = (0.075 - y) / 0.765)
  const V = (y) => (0.075 - y) / 0.765;
  p.region('torso', (W, H) => {
    const all = rect(0, 0, W, H), y = (m) => V(m) * H; // x: 0 = spine, W = breastbone
    p.fill(all, S.base, { sel, rough: cr }); pattern(p, S, 0, y(-0.02), W, H * 0.72);
    if (!slime) {
      // side panels from armpit to belt, sunk a little and darker: makes the V shape
      const side = P([[W * 0.38, y(-0.07)], [W * 0.32, y(-0.26), W * 0.30, y(-0.5)], [W * 0.63, y(-0.5)], [W * 0.74, y(-0.38), W * 0.66, y(-0.27)], [W * 0.6, y(-0.2), W * 0.6, y(-0.1)]]);
      p.fill(side, S.side, { h: 0.42, sel: 0.42, rough: 0.58 }); p.clip(side, () => { for (let k = 0; k < 26; k++) { const yy = y(-0.08) + k * 16.5, l = P([[W * 0.2, yy], [W * 0.5, yy + 16, W * 0.85, yy - 6]], false); p.stroke(p.hgt, l, 'rgba(0,0,0,0.45)', 4); p.stroke(p.hgt, l, 'rgba(255,255,255,0.12)', 9); p.stroke(p.col, l, 'rgba(0,0,0,0.3)', 2.4); } });
      p.pipe(side, S.trim, 4.6, { metal: trimMetal * 0.6 });
      // yoke across the shoulders and upper chest
      const yoke = P([[0, 0], [W, 0], [W, y(-0.085)], [W * 0.86, y(-0.105), W * 0.72, y(-0.045)], [W * 0.6, y(-0.015), W * 0.44, y(-0.05)], [W * 0.2, y(-0.16), 0, y(-0.2)]]);
      p.fill(yoke, S.yoke, { h: 0.6, sel: S.pattern === 'fold' ? 0.1 : 0.42, rough: 0.5 }); p.clip(yoke, () => { p.shade(yoke, 0.5, 26); });
      p.seam(yoke, thread, 1.2);
      // pec contour, centre seam, spine channel
      const pec = P([[W * 0.985, y(-0.215)], [W * 0.9, y(-0.262), W * 0.79, y(-0.247)], [W * 0.68, y(-0.225), W * 0.63, y(-0.15)]], false); p.shade(pec, 0.55, 34); p.seam(pec, thread, 1.15);
      p.seam(P([[W - 1, y(-0.2)], [W - 1, y(-0.5)]], false), thread, 1.3);
      const spine = rect(-2, y(-0.02), 24, y(-0.49) - y(-0.02), 8); p.pad(spine, dark, { metal: 0.3, rough: 0.45, bevel: 4 }); for (let k = 0; k < 15; k++) p.seam(P([[0, y(-0.04) + k * 28], [22, y(-0.04) + k * 28]], false), undefined, 0.8);
      const lat = P([[24, y(-0.24)], [W * 0.18, y(-0.3), W * 0.36, y(-0.13)]], false); p.seam(lat, thread); p.seam(P([[24, y(-0.42)], [W * 0.16, y(-0.4), W * 0.31, y(-0.33)]], false), thread);
      // ab panels: stitched pads, or hard armour for the champion
      for (let k = 0; k < 4; k++) { const top = -0.272 - k * 0.055, a = rect(W * 0.862, y(top), W * 0.124, y(top - 0.047) - y(top), 12), b = rect(W * (0.742 + k * 0.012), y(top - 0.006), W * (0.1 - k * 0.012), y(top - 0.047) - y(top) - 3, 11);
        for (const q of [a, b]) if (S.abs) p.pad(q, mix(S.base, 0xffffff, 0.07), { sel: 0.42, rough: 0.46, metal: 0.05, lo: 0.42, hi: 0.72, bevel: 9 }); else { p.shade(q, 0.4, 14); p.stroke(p.hgt, q, 'rgba(0,0,0,0.4)', 5); p.stroke(p.hgt, q, 'rgba(0,0,0,0.6)', 2); p.stroke(p.col, q, 'rgba(0,0,0,0.4)', 1.8); } }
      // power line runs from the badge over the ribs to the belt
      p.light(P([[W * 0.9, y(-0.112)], [W * 0.78, y(-0.118)], [W * 0.695, y(-0.2)], [W * 0.72, y(-0.33)], [W * 0.66, y(-0.42)], [W * 0.68, y(-0.5)]], false), 2.6);
      p.light(P([[24, y(-0.1)], [W * 0.14, y(-0.12)], [W * 0.28, y(-0.03)]], false), 2.4);
      // collar
      const col = rect(-4, -4, W + 8, y(0.028) + 4); p.pad(col, S.side, { sel: 0.42, rough: 0.5, metal: 0.05, bevel: 5 }); p.pipe(P([[0, y(0.024)], [W, y(0.024)]], false), S.trim, 5, { metal: trimMetal });
      // trunks below the belt
      const tr = P([[0, y(-0.5)], [W, y(-0.5)], [W, H], [0, H]]); p.fill(tr, S.pants, { h: 0.5, sel, rough: cr }); p.clip(tr, () => pattern(p, S, 0, y(-0.5), W, H * 0.25)); p.seam(P([[W * 0.98, y(-0.54)], [W * 0.75, y(-0.58), W * 0.6, y(-0.66)]], false), thread); p.shade(P([[0, y(-0.505)], [W, y(-0.505)]], false), 0.8, 46);
    }
  });
  p.region('arm', (W, H) => { // x: 0 = outer/elbow side, W = inner/biceps side. t: 0 = shoulder cap, 1 = wrist end
    const all = rect(0, 0, W, H); p.fill(all, S.base, { sel, rough: cr }); pattern(p, S, 0, 0, W, H, 0.8);
    if (slime) return;
    const cap = P([[0, 0], [W, 0], [W, H * 0.2], [W * 0.5, H * 0.31, 0, H * 0.37]]); p.fill(cap, S.yoke, { h: 0.58, sel: 0.42, rough: 0.5 }); p.clip(cap, () => p.shade(cap, 0.5, 24)); p.seam(cap, thread, 1.2);
    const inner = P([[W, H * 0.2], [W * 0.72, H * 0.32], [W * 0.74, H * 0.62], [W, H * 0.7]]); p.fill(inner, S.side, { h: 0.42, sel: 0.42, rough: 0.6 }); p.clip(inner, () => { for (let k = 0; k < 14; k++) { const l = P([[W * 0.7, H * 0.2 + k * 19], [W, H * 0.2 + k * 19 + 8]], false); p.stroke(p.hgt, l, 'rgba(0,0,0,0.4)', 4); p.stroke(p.col, l, 'rgba(0,0,0,0.28)', 2.4); } }); p.pipe(inner, S.trim, 4, { metal: trimMetal * 0.6 });
    const band = rect(-4, H * 0.415, W + 8, H * 0.052); p.pad(band, S.armor, { metal: S.metal, rough: S.rough, wear: 1, bevel: 5 }); for (let x = 20; x < W; x += 56) p.dot(x, H * 0.441, 3.6, S.trim);
    const st = P([[W * 0.3, H * 0.02], [W * 0.3, H * 0.4]], false); p.light(st, 2.6); p.light(P([[W * 0.3, H * 0.48], [W * 0.36, H * 0.56], [W * 0.36, H * 0.86]], false), 2.6);
    const elbow = P([[0, H * 0.52], [W * 0.2, H * 0.53], [W * 0.26, H * 0.6], [W * 0.2, H * 0.7], [0, H * 0.73]]); p.pad(elbow, S.armor, { metal: S.metal, rough: S.rough, wear: 1, bevel: 8 }); p.dot(W * 0.13, H * 0.615, 6, S.trim);
    for (const y of [0.565, 0.6, 0.635]) { const l = P([[W * 0.55, H * y], [W, H * y]], false); p.shade(l, 0.4, 14); p.stroke(p.hgt, l, 'rgba(0,0,0,0.35)', 7); }
    p.seam(P([[W * 0.55, H * 0.7], [W * 0.5, H]], false), thread); p.shade(P([[0, H * 0.94], [W, H * 0.94]], false), 0.7, 40);
  });
  p.region('leg', (W, H) => { // x: 0 = front, W = back
    p.fill(rect(0, 0, W, H), S.pants, { sel, rough: cr }); pattern(p, S, 0, 0, W, H * 0.62, 0.8);
    if (slime) return;
    const out = P([[W * 0.42, 0], [W * 0.38, H * 0.25, W * 0.5, H * 0.46], [W * 0.72, H * 0.46], [W * 0.66, H * 0.2, W * 0.72, 0]]); p.fill(out, S.side, { h: 0.44, sel: 0.42, rough: 0.6 }); p.pipe(out, S.trim, 4, { metal: trimMetal * 0.6 });
    p.seam(P([[W * 0.2, 0], [W * 0.26, H * 0.2, W * 0.16, H * 0.42]], false), thread); p.light(P([[W * 0.57, H * 0.02], [W * 0.57, H * 0.4]], false), 2.6);
    const boot = P([[0, H * 0.6], [W * 0.3, H * 0.64], [W, H * 0.64], [W, H], [0, H]]); p.fill(boot, S.boot, { h: 0.62, sel: 0.42, rough: 0.42, metal: 0.08 }); p.clip(boot, () => p.shade(boot, 0.5, 26)); p.pipe(boot, S.trim, 6, { metal: trimMetal }); p.seam(P([[W * 0.35, H * 0.66], [W * 0.3, H * 0.84], [W * 0.5, H]], false), thread); for (let k = 0; k < 5; k++) p.seam(P([[0, H * (0.7 + k * 0.035)], [W * 0.18, H * (0.69 + k * 0.035)]], false), undefined, 0.8);
    p.fill(rect(0, H * 0.965, W, H * 0.04), 0x17181c, { h: 0.7, sel: 0.42, rough: 0.8 });
  });
  p.region('badge', (W, H) => { // plate, border, raised emblem. The mesh samples this by real x/y, so it is never stretched
    const c = W / 2, R = W / 2 / 1.06, o = new Path2D(), fn = BADGE_R[S.badge] || BADGE_R.circle; for (let i = 0; i < 160; i++) { const a = i / 160 * Math.PI * 2, r = fn(a) * R; o[i ? 'lineTo' : 'moveTo'](c + Math.cos(a) * r, c + Math.sin(a) * r); } o.closePath();
    const border = S.id === 'zman' ? S.trim : S.trim, field = S.id === 'zman' ? 0x0d2a96 : mix(S.armor, 0x000000, 0.35), ink = S.id === 'zman' ? 0xffcf45 : lum(field) > 0.45 ? mix(S.side, 0, 0.2) : mix(S.glow, 0xffffff, 0.25);
    p.fill(rect(0, 0, W, H), border, { h: 0.5, sel: 1, rough: 0.28, metal: trimMetal });
    p.clip(o, () => { p.fill(o, border, { h: 0.8, sel: 1, rough: 0.24, metal: trimMetal }); for (let i = 0; i < 6; i++) p.stroke(p.hgt, o, gray(0.45 + i * 0.06), 9 * (1 - i / 6)); });
    const scale = (k) => { const m = new DOMMatrix([k, 0, 0, k, c * (1 - k), c * (1 - k)]), q = new Path2D(); q.addPath(o, m); return q; };
    const inn = scale(0.82); p.stroke(p.hgt, inn, gray(0.2), 5); p.stroke(p.col, inn, 'rgba(0,0,0,0.55)', 5); p.fill(inn, field, { h: 0.45, sel: slime ? 1 : 0.42, rough: slime ? 0.08 : 0.4, metal: 0.1 });
    p.clip(inn, () => { const g = p.col.createRadialGradient(c, c * 0.8, 4, c, c, R); g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0.35)'); p.col.fillStyle = g; p.col.fillRect(0, 0, W, H); });
    const e = EMB[S.emblem] ? EMB[S.emblem]() : EMB.star(), m = new DOMMatrix([R * 0.7, 0, 0, R * 0.7, c, c]);
    for (const q0 of e) { const q = new Path2D(); q.addPath(q0, m); p.stroke(p.hgt, q, gray(0.18), 6); p.stroke(p.col, q, 'rgba(0,0,0,0.6)', 7); p.fill(q, ink, { h: 0.55, sel: 1, rough: slime ? 0.06 : 0.22, metal: S.id === 'zman' ? 0.85 : 0.35 });
      p.clip(q, () => { p.hgt.fillStyle = gray(0.95); p.hgt.fill(q); for (let i = 0; i < 7; i++) p.stroke(p.hgt, q, gray(0.55 + i * 0.057), 15 * (1 - i / 7)); p.stroke(p.col, q, hex(mix(ink, 0xffffff, 0.45)), 3.4); p.wear(q, 0.35, 5); if (S.id !== 'zman') { p.emi.fillStyle = gray(0.35); p.emi.fill(q); } }); }
  });
  const plate = (name, color, metal, rough) => p.region(name, (W, H) => { // armour plate: border = real edge of the mesh, so wear sits on real corners
    p.fill(rect(0, 0, W, H), color, { h: 0.6, sel: 1, rough, metal }); if (slime) { pattern(p, S, 0, 0, W, H, 0.3); return; }
    const o = rect(2, 2, W - 4, H - 4, 10), i = rect(17, 17, W - 34, H - 34, 12), g = p.col.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,255,255,0.14)'); g.addColorStop(1, 'rgba(0,0,0,0.2)'); p.col.fillStyle = g; p.col.fillRect(0, 0, W, H);
    p.stroke(p.hgt, o, gray(0.35), 7); p.stroke(p.col, o, hex(mix(color, 0xffffff, 0.35)), 9); p.wear(o, 1.1, 12);
    p.stroke(p.hgt, i, gray(0.3), 4); p.stroke(p.hgt, i, gray(0.12), 1.8); p.stroke(p.col, i, 'rgba(0,0,0,0.6)', 2.4); p.stroke(p.col, i, 'rgba(255,255,255,0.13)', 6);
    p.light(P([[W * 0.34, H * 0.56], [W * 0.5, H * 0.46], [W * 0.66, H * 0.56]], false), 2.4);
    for (const x of [28, W - 28]) for (const y of [28, H - 28]) p.dot(x, y, 3.8, mix(S.trim, 0xffffff, 0.2));
    for (let k = 0; k < 26; k++) { const x = p.r() * W, y = p.r() * H, a = p.r() * 6.28, L = 6 + p.r() * 26, l = P([[x, y], [x + Math.cos(a) * L, y + Math.sin(a) * L]], false); p.stroke(p.col, l, `rgba(255,255,255,${0.1 + p.r() * 0.22})`, 0.7); }
  });
  plate('plate', S.armor, S.metal, S.rough); plate('plate2', S.id === 'zman' ? S.base : S.trim, S.id === 'zman' ? 0.35 : trimMetal, slime ? 0.08 : 0.3);
  p.region('belt', (W, H) => { p.fill(rect(0, 0, W, H), slime ? S.side : dark, { h: 0.6, sel: 0.42, rough: slime ? 0.08 : 0.48 }); if (slime) return; for (const y of [7, H - 7]) { p.pipe(P([[0, y], [W, y]], false), S.trim, 5, { metal: trimMetal }); p.stitch(P([[0, y < 20 ? 17 : H - 17], [W, y < 20 ? 17 : H - 17]], false), thread, 2.4); } for (let x = 26; x < W; x += 54) p.pad(rect(x, 22, 30, 21, 4), mix(S.side, 0xffffff, 0.12), { sel: 0.42, rough: 0.5, metal: 0.1, bevel: 4 }); });
  p.region('glow', (W, H) => p.fill(rect(0, 0, W, H), 0xe8fbff, { h: 0.5, sel: 1, rough: 0.2, glow: 1 }));
  p.region('metal', (W, H) => { p.fill(rect(0, 0, W, H), S.trim, { h: 0.5, sel: 1, rough: slime ? 0.08 : 0.26, metal: trimMetal }); });
  p.region('dark', (W, H) => p.fill(rect(0, 0, W, H), dark, { h: 0.5, sel: 0.42, rough: 0.75 }));
  p.region('cloth', (W, H) => p.fill(rect(0, 0, W, H), S.cape ? S.cape[0] : S.side, { h: 0.5, sel: 0, rough: 0.8 }));

  // ---- pack: albedo + glow mask, normals from height, material map
  const N = size * size, [cd, hd, md, ed] = p.c.map((g) => g.getImageData(0, 0, size, size).data);
  for (let i = 0; i < N; i++) cd[i * 4 + 3] = ed[i * 4];
  const h = new Float32Array(N); for (let y = 0; y < size; y++) { const u = Math.max(0, y - 1) * size, r = y * size, d = Math.min(size - 1, y + 1) * size; for (let x = 0; x < size; x++) { const l = x ? x - 1 : 0, q = x < size - 1 ? x + 1 : x; h[r + x] = (hd[(r + x) * 4] * 4 + (hd[(r + l) * 4] + hd[(r + q) * 4] + hd[(u + x) * 4] + hd[(d + x) * 4]) * 2 + hd[(u + l) * 4] + hd[(u + q) * 4] + hd[(d + l) * 4] + hd[(d + q) * 4]) / 4080; } }
  const nd = new Uint8Array(N * 4), K = 2.6 * size / 1024;
  for (let y = 0; y < size; y++) { const u = Math.max(0, y - 1) * size, r = y * size, d = Math.min(size - 1, y + 1) * size; for (let x = 0; x < size; x++) { const dx = (h[r + Math.min(size - 1, x + 1)] - h[r + Math.max(0, x - 1)]) * K, dy = (h[d + x] - h[u + x]) * K, iv = 1 / Math.sqrt(dx * dx + dy * dy + 1), o = (r + x) * 4; nd[o] = (-dx * iv * 0.5 + 0.5) * 255; nd[o + 1] = (-dy * iv * 0.5 + 0.5) * 255; nd[o + 2] = (iv * 0.5 + 0.5) * 255; nd[o + 3] = 255; } }
  const tex = (d, srgb) => { const t = new THREE.DataTexture(new Uint8Array(d.buffer, d.byteOffset, d.length), size, size, THREE.RGBAFormat); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const out = { map: tex(cd, true), normalMap: tex(nd), ormMap: tex(md), dispose() { this.map.dispose(); this.normalMap.dispose(); this.ormMap.dispose(); } };
  for (const g of p.c) g.canvas.width = g.canvas.height = 1; if (p._tmp) p._tmp.width = p._tmp.height = 1; // give the canvas memory back
  return out;
}
