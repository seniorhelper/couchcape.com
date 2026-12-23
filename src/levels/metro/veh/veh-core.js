// Vehicle kit core: one texture atlas + one Phong material per vehicle family, a geometry builder that
// bakes color, dust and a fake sky reflection into vertex colors, and a lofted body "skin" for cabs and cars.
// Everything is generated from math and canvas drawing. Y up, meters, vehicles face +Z (so +X is the driver's left).
import * as THREE from 'three';
import { canvasTexture, blobShadow, clamp, lerp } from './util.js';

export { THREE };
const _m = new THREE.Matrix4(), _n3 = new THREE.Matrix3(), _v = new THREE.Vector3(), _e = new THREE.Euler();
const _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color(), _t = new THREE.Vector3();
const HALF_PI = Math.PI / 2;
const colCache = new Map();
/** sRGB hex -> linear [r,g,b] (cached). */
export function lin(hex) { let v = colCache.get(hex); if (!v) { _c.setHex(hex); v = [_c.r, _c.g, _c.b]; colCache.set(hex, v); } return v; }
export function mix(a, b, t) { return new THREE.Color(a).lerp(new THREE.Color(b), t).getHex(); }
export function shade(hex, k) { return new THREE.Color(hex).multiplyScalar(k).getHex(); }
const css = hex => '#' + hex.toString(16).padStart(6, '0');

// ---------------------------------------------------------------------------------------------------------
// Atlas: shelf-packed regions drawn on a color canvas and a (half-size) specular canvas.
// ---------------------------------------------------------------------------------------------------------
const atlasCache = new Map();
export class Atlas {
  constructor(key, size = 1024) { this.key = key; this.size = size; this.regs = new Map(); this.free = [{ x: 0, y: 0, w: size, h: size }]; this._mat = null; }
  /** draw(ctx, w, h) paints the region. o: { spec 0..1 | fn(ctx,w,h), plain (UVs collapse to the center), env (baked reflection strength) } */
  add(name, w, h, draw, o = {}) {
    const P = 4, S = this.size, W = w + 2 * P, H = h + 2 * P;
    let best = -1, score = 1e9;
    this.free.forEach((f, i) => { if (f.w >= W && f.h >= H) { const sc = f.y * 4096 + f.x; if (sc < score) { score = sc; best = i; } } });
    if (best < 0) throw new Error('veh atlas full: ' + this.key + ' / ' + name);
    const f = this.free.splice(best, 1)[0];
    if (f.w - W > 0) this.free.push({ x: f.x + W, y: f.y, w: f.w - W, h: H });
    if (f.h - H > 0) this.free.push({ x: f.x, y: f.y + H, w: f.w, h: f.h - H });
    const x = f.x + P, y = f.y + P, e = 0.75;
    this.regs.set(name, { name, x, y, w, h, draw, spec: o.spec ?? 0.15, plain: !!o.plain, env: o.env ?? 0,
      u0: (x + e) / S, u1: (x + w - e) / S, v0: 1 - (y + h - e) / S, v1: 1 - (y + e) / S });
    return this;
  }
  get(name) { const r = this.regs.get(name); if (!r) throw new Error('veh atlas: no region ' + name + ' in ' + this.key); return r; }
  has(name) { return this.regs.has(name); }
  material() {
    if (this._mat) return this._mat;
    const S = this.size, P = 4, regs = [...this.regs.values()];
    const map = canvasTexture('veh-' + this.key + '-c', ctx => {
      ctx.fillStyle = '#8a8a88'; ctx.fillRect(0, 0, S, S);
      for (const r of regs) {
        ctx.save(); ctx.beginPath(); ctx.rect(r.x - P, r.y - P, r.w + 2 * P, r.h + 2 * P); ctx.clip();
        ctx.translate(r.x - P, r.y - P); ctx.scale((r.w + 2 * P) / r.w, (r.h + 2 * P) / r.h); r.draw(ctx, r.w, r.h); ctx.restore();
        ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip(); ctx.translate(r.x, r.y); r.draw(ctx, r.w, r.h); ctx.restore();
      }
    }, { size: S, wrap: false, aniso: 8 });
    const H = S / 2;
    const spec = canvasTexture('veh-' + this.key + '-s', ctx => {
      ctx.fillStyle = '#222'; ctx.fillRect(0, 0, H, H); ctx.scale(0.5, 0.5);
      for (const r of regs) {
        const g = Math.round(255 * (typeof r.spec === 'number' ? r.spec : 0.3));
        ctx.fillStyle = `rgb(${g},${g},${g})`; ctx.fillRect(r.x - P, r.y - P, r.w + 2 * P, r.h + 2 * P);
        if (typeof r.spec === 'function') { ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip(); ctx.translate(r.x, r.y); r.spec(ctx, r.w, r.h); ctx.restore(); }
      }
    }, { size: H, wrap: false, srgb: false, aniso: 2 });
    this._mat = new THREE.MeshPhongMaterial({ map, specularMap: spec, vertexColors: true, shininess: 70, specular: 0xb0b0b0 });
    this._mat.name = 'veh-' + this.key;
    return this._mat;
  }
}
/** Cached atlas per family key: standard regions plus `extra(atlas)`. */
export function atlas(key, extra) {
  let a = atlasCache.get(key);
  if (!a) { a = new Atlas(key); stdRegions(a); if (extra) extra(a); atlasCache.set(key, a); }
  return a;
}

// --- drawing helpers ---------------------------------------------------------------------------------------
function vgrad(c, w, h, stops) { const g = c.createLinearGradient(0, 0, 0, h); for (const [t, col] of stops) g.addColorStop(t, col); c.fillStyle = g; c.fillRect(0, 0, w, h); }
function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath(); }
function speckle(c, w, h, n, colors, seed = 7, size = 1.5) {
  let a = seed >>> 0; const r = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  for (let i = 0; i < n; i++) { c.fillStyle = colors[(r() * colors.length) | 0]; c.globalAlpha = 0.25 + r() * 0.5; const s = 0.5 + r() * size; c.fillRect(r() * w, r() * h, s, s); }
  c.globalAlpha = 1;
}
/** Centered text that shrinks to fit maxW. */
export function label(c, text, x, y, px, color, o = {}) {
  c.save(); c.fillStyle = color; c.textAlign = o.align || 'center'; c.textBaseline = 'middle';
  let size = px; const font = s => `${o.weight || 700} ${o.italic ? 'italic ' : ''}${s}px ${o.font || 'Arial, Helvetica, sans-serif'}`;
  c.font = font(size);
  if (o.maxW) { const m = c.measureText(text).width; if (m > o.maxW) { size = Math.floor(size * o.maxW / m); c.font = font(size); } }
  if (o.stroke) { c.lineWidth = o.strokeW || Math.max(2, size * 0.12); c.strokeStyle = o.stroke; c.lineJoin = 'round'; c.strokeText(text, x, y); }
  c.fillText(text, x, y); c.restore();
}
export const draw = { vgrad, rrect, speckle, css };

function rimDraw(kind) {
  return (c, w, h) => {
    const R = w / 2; c.fillStyle = '#0d0d0e'; c.fillRect(0, 0, w, h); c.translate(R, R);
    const disc = (r, col) => { c.fillStyle = col; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); };
    if (kind === 'car') {
      disc(R * 0.99, '#9a9ea2'); disc(R * 0.93, '#c9cdd0'); disc(R * 0.86, '#141516');
      disc(R * 0.5, '#2b2c2e'); // brake disc hint
      c.strokeStyle = '#3a3b3d'; c.lineWidth = 1; c.beginPath(); c.arc(0, 0, R * 0.42, 0, 7); c.stroke();
      for (let i = 0; i < 5; i++) {
        c.save(); c.rotate(i * Math.PI * 2 / 5);
        const g = c.createLinearGradient(-R * 0.16, 0, R * 0.16, 0); g.addColorStop(0, '#8b8f93'); g.addColorStop(0.45, '#d5d8da'); g.addColorStop(1, '#7c8084');
        c.fillStyle = g; c.beginPath(); c.moveTo(-R * 0.13, -R * 0.2); c.lineTo(-R * 0.2, -R * 0.88); c.lineTo(-R * 0.05, -R * 0.88); c.lineTo(0, -R * 0.4); c.lineTo(R * 0.05, -R * 0.88); c.lineTo(R * 0.2, -R * 0.88); c.lineTo(R * 0.13, -R * 0.2); c.closePath(); c.fill();
        c.restore();
      }
      disc(R * 0.24, '#b9bdc0'); disc(R * 0.2, '#8d9195'); disc(R * 0.1, '#55585b');
      for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5 + 0.63; c.fillStyle = '#2a2b2c'; c.beginPath(); c.arc(Math.cos(a) * R * 0.15, Math.sin(a) * R * 0.15, R * 0.028, 0, 7); c.fill(); }
    } else {
      // steel / aluminum truck disc: hand holes, lug nuts, hub
      disc(R * 0.99, '#a9adb0'); disc(R * 0.94, '#d6d8d9'); disc(R * 0.87, '#b4b7b9');
      const g = c.createRadialGradient(0, 0, R * 0.3, 0, 0, R * 0.87); g.addColorStop(0, '#e2e3e4'); g.addColorStop(0.6, '#b9bcbe'); g.addColorStop(1, '#8e9295'); disc(R * 0.85, g);
      const holes = kind === 'truck' ? 10 : 6;
      for (let i = 0; i < holes; i++) { c.save(); c.rotate(i * Math.PI * 2 / holes); c.fillStyle = '#161718'; c.beginPath(); c.ellipse(0, -R * 0.68, R * 0.09, R * 0.065, 0, 0, 7); c.fill(); c.restore(); }
      disc(R * 0.5, '#9da1a4'); disc(R * 0.47, '#c4c7c9');
      const nuts = kind === 'truck' ? 10 : 6;
      for (let i = 0; i < nuts; i++) { const a = i * Math.PI * 2 / nuts + 0.3; c.fillStyle = '#6b6f73'; c.beginPath(); c.arc(Math.cos(a) * R * 0.38, Math.sin(a) * R * 0.38, R * 0.045, 0, 7); c.fill(); c.fillStyle = '#d9dbdc'; c.beginPath(); c.arc(Math.cos(a) * R * 0.38 - 0.5, Math.sin(a) * R * 0.38 - 0.5, R * 0.022, 0, 7); c.fill(); }
      disc(R * 0.26, '#7d8185'); disc(R * 0.23, '#a7abae'); disc(R * 0.12, '#5c6063');
    }
  };
}

function stdRegions(a) {
  const flat = c => { c.fillStyle = '#fff'; c.fillRect(0, 0, 16, 16); };
  a.add('paint', 16, 16, flat, { spec: 1, plain: true, env: 0.22 });
  a.add('semi', 16, 16, flat, { spec: 0.3, plain: true, env: 0.08 });
  a.add('matte', 16, 16, flat, { spec: 0.02, plain: true });
  a.add('metal', 16, 16, flat, { spec: 0.75, plain: true, env: 0.45 });
  a.add('chrome', 16, 16, flat, { spec: 1, plain: true, env: 1 });
  a.add('glass', 64, 128, (c, w, h) => {
    vgrad(c, w, h, [[0, '#8ea6b6'], [0.3, '#5f7686'], [0.55, '#36444e'], [0.8, '#222b31'], [1, '#161b1f']]);
    c.globalAlpha = 0.16; c.fillStyle = '#dfeaf2';
    c.beginPath(); c.moveTo(w * 0.15, 0); c.lineTo(w * 0.45, 0); c.lineTo(w * 0.05, h); c.lineTo(-w * 0.25, h); c.fill();
    c.globalAlpha = 0.08; c.beginPath(); c.moveTo(w * 0.62, 0); c.lineTo(w * 0.74, 0); c.lineTo(w * 0.34, h); c.lineTo(w * 0.22, h); c.fill(); c.globalAlpha = 1;
  }, { spec: 1 });
  a.add('tread', 64, 64, (c, w, h) => {
    c.fillStyle = '#222223'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#0b0b0b';
    for (const y of [0.3, 0.5, 0.7]) c.fillRect(0, h * y - 1.5, w, 3);
    c.lineWidth = 2.2; c.strokeStyle = '#0b0b0b';
    for (let i = 0; i < 4; i++) { const x = (i + 0.5) * w / 4; c.beginPath(); c.moveTo(x - 4, 0); c.lineTo(x + 3, h * 0.3); c.stroke(); c.beginPath(); c.moveTo(x + 3, h * 0.7); c.lineTo(x - 4, h); c.stroke(); c.beginPath(); c.moveTo(x - 2, h * 0.32); c.lineTo(x + 2, h * 0.48); c.stroke(); c.beginPath(); c.moveTo(x + 2, h * 0.52); c.lineTo(x - 2, h * 0.68); c.stroke(); }
    speckle(c, w, h, 120, ['#2f2e2c', '#161616'], 3);
  }, { spec: 0.04 });
  a.add('lug', 64, 64, (c, w, h) => {   // off-road / tractor lugs
    c.fillStyle = '#101010'; c.fillRect(0, 0, w, h); c.fillStyle = '#272727';
    for (let i = 0; i < 2; i++) { const x = i * w / 2; c.beginPath(); c.moveTo(x + 2, h * 0.5); c.lineTo(x + 12, h * 0.5); c.lineTo(x + 26, 0); c.lineTo(x + 16, 0); c.fill(); c.beginPath(); c.moveTo(x + 18, h * 0.5); c.lineTo(x + 28, h * 0.5); c.lineTo(x + 14, h); c.lineTo(x + 4, h); c.fill(); }
    speckle(c, w, h, 150, ['#4a4236', '#1a1a1a'], 5);
  }, { spec: 0.03 });
  a.add('track', 64, 64, (c, w, h) => {   // crawler shoes, u = along the track
    c.fillStyle = '#2b2b2b'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2; i++) { const x = i * w / 2; c.fillStyle = '#0e0e0e'; c.fillRect(x, 0, 3, h); c.fillStyle = '#4a4a48'; c.fillRect(x + 8, 0, 4, h); c.fillRect(x + 19, 0, 4, h); c.fillStyle = '#1a1a1a'; c.fillRect(x + 12, 0, 3, h); c.fillRect(x + 23, 0, 3, h); c.fillStyle = '#111'; c.beginPath(); c.arc(x + 16, h * 0.22, 2, 0, 7); c.arc(x + 16, h * 0.78, 2, 0, 7); c.fill(); }
    speckle(c, w, h, 260, ['#6e6250', '#54493b', '#1c1c1c'], 9, 2);
  }, { spec: 0.12 });
  a.add('rimCar', 128, 128, rimDraw('car'), { spec: 0.8 });
  a.add('rimTruck', 128, 128, rimDraw('truck'), { spec: 0.7 });
  a.add('rimSteel', 128, 128, rimDraw('steel'), { spec: 0.45 });
  a.add('grille', 64, 64, (c, w, h) => {
    c.fillStyle = '#0c0c0d'; c.fillRect(0, 0, w, h);
    for (let y = 4; y < h; y += 9) { const g = c.createLinearGradient(0, y, 0, y + 5); g.addColorStop(0, '#d8dadb'); g.addColorStop(0.5, '#8f9396'); g.addColorStop(1, '#3b3d3f'); c.fillStyle = g; c.fillRect(0, y, w, 5); }
    c.fillStyle = '#17181a'; for (let x = 15; x < w; x += 16) c.fillRect(x, 0, 2, h);
  }, { spec: 0.8 });
  a.add('mesh', 64, 64, (c, w, h) => {
    c.fillStyle = '#19191a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#040404'; c.lineWidth = 2.4;
    for (let i = -8; i < 16; i++) { c.beginPath(); c.moveTo(i * 8, 0); c.lineTo(i * 8 + h * 0.5, h); c.stroke(); c.beginPath(); c.moveTo(i * 8 + h * 0.5, 0); c.lineTo(i * 8, h); c.stroke(); }
  }, { spec: 0.2 });
  a.add('louver', 64, 64, (c, w, h) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
    for (let y = 3; y < h; y += 8) { const g = c.createLinearGradient(0, y, 0, y + 6); g.addColorStop(0, '#f4f4f4'); g.addColorStop(0.6, '#8a8a8a'); g.addColorStop(1, '#1b1b1b'); c.fillStyle = g; c.fillRect(3, y, w - 6, 6); }
  }, { spec: 0.3 });
  a.add('headlamp', 128, 64, (c, w, h) => {
    vgrad(c, w, h, [[0, '#dfe5e9'], [0.5, '#aeb6bc'], [1, '#6c7378']]);
    for (const [x, r] of [[w * 0.3, h * 0.36], [w * 0.7, h * 0.3]]) {
      const g = c.createRadialGradient(x - 3, h * 0.48 - 3, 1, x, h * 0.5, r); g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#dfe7ec'); g.addColorStop(0.8, '#848c92'); g.addColorStop(1, '#3d4246');
      c.fillStyle = g; c.beginPath(); c.arc(x, h * 0.5, r, 0, 7); c.fill(); c.strokeStyle = '#2b2e31'; c.lineWidth = 1.5; c.stroke();
    }
    c.strokeStyle = '#26282a'; c.lineWidth = 3; c.strokeRect(1.5, 1.5, w - 3, h - 3);
  }, { spec: 1 });
  const lens = (c1, c2) => (c, w, h) => {
    vgrad(c, w, h, [[0, c1], [1, c2]]);
    c.globalAlpha = 0.22; c.strokeStyle = '#fff'; c.lineWidth = 1;
    for (let x = 3; x < w; x += 5) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    c.globalAlpha = 0.35; c.fillStyle = '#fff'; c.fillRect(2, 2, w - 4, h * 0.16); c.globalAlpha = 1;
    c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = 2; c.strokeRect(1, 1, w - 2, h - 2);
  };
  a.add('lensRed', 32, 32, lens('#c8262a', '#7d1114'), { spec: 1 });
  a.add('lensAmber', 32, 32, lens('#e69a2a', '#b06a12'), { spec: 1 });
  a.add('lensWhite', 32, 32, lens('#f4f6f7', '#b9c0c5'), { spec: 1 });
  a.add('lensBlue', 32, 32, lens('#2f66c9', '#173a82'), { spec: 1 });
  a.add('tail', 64, 64, (c, w, h) => {
    vgrad(c, w, h, [[0, '#b81f24'], [1, '#6e0f12']]);
    c.fillStyle = '#e9e4dc'; c.fillRect(w * 0.12, h * 0.62, w * 0.76, h * 0.2);
    c.fillStyle = '#d4892a'; c.fillRect(w * 0.12, h * 0.14, w * 0.76, h * 0.12);
    c.globalAlpha = 0.2; c.strokeStyle = '#fff'; for (let y = 3; y < h; y += 4) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } c.globalAlpha = 1;
    c.strokeStyle = '#1d1010'; c.lineWidth = 3; c.strokeRect(1.5, 1.5, w - 3, h - 3);
  }, { spec: 1 });
  a.add('diamond', 64, 64, (c, w, h) => {
    c.fillStyle = '#9fa3a6'; c.fillRect(0, 0, w, h);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const x = i * 16 + 8, y = j * 16 + 8, f = (i + j) % 2 ? 1 : -1;
      c.save(); c.translate(x, y); c.rotate(f * 0.785); c.fillStyle = '#cfd2d4'; c.fillRect(-5.5, -1.6, 11, 3.2); c.fillStyle = '#6f7377'; c.fillRect(-5.5, 1.2, 11, 1.2); c.restore();
    }
  }, { spec: 0.75 });
  a.add('rollup', 64, 128, (c, w, h) => {
    c.fillStyle = '#c3c6c9'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h - 12; y += 7) { const g = c.createLinearGradient(0, y, 0, y + 7); g.addColorStop(0, '#e4e6e8'); g.addColorStop(0.7, '#b4b8bb'); g.addColorStop(1, '#6f7377'); c.fillStyle = g; c.fillRect(0, y, w, 7); }
    c.fillStyle = '#9a9ea2'; c.fillRect(0, h - 12, w, 12); c.fillStyle = '#3d4043'; c.fillRect(4, h - 9, w - 8, 3.5); c.fillStyle = '#dfe1e3'; c.fillRect(4, h - 10, w - 8, 1.2);
    c.fillStyle = '#55595c'; c.fillRect(0, 0, 2, h); c.fillRect(w - 2, 0, 2, h);
  }, { spec: 0.7 });
  a.add('woodSide', 128, 32, (c, w, h) => {
    vgrad(c, w, h, [[0, '#d9bd8a'], [1, '#cdae78']]);
    c.strokeStyle = 'rgba(150,110,60,0.35)'; c.lineWidth = 1;
    for (let i = 0; i < 9; i++) { const y = 2 + i * 3.4; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + 2 * Math.sin(i), w * 0.6, y - 2 * Math.cos(i * 2), w, y + 1); c.stroke(); }
    c.fillStyle = 'rgba(120,80,40,0.5)'; c.beginPath(); c.ellipse(w * 0.63, h * 0.55, 4, 2, 0, 0, 7); c.fill();
  }, { spec: 0.05 });
  a.add('woodEnd', 32, 32, (c, w, h) => {
    c.fillStyle = '#d2b582'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(140,100,55,0.55)'; c.lineWidth = 1;
    for (let r = 4; r < 40; r += 4) { c.beginPath(); c.arc(w * 0.3, h * 1.1, r, 0, 7); c.stroke(); }
    c.strokeStyle = 'rgba(80,60,40,0.6)'; c.lineWidth = 2; c.strokeRect(1, 1, w - 2, h - 2);
  }, { spec: 0.04 });
  a.add('hay', 64, 64, (c, w, h) => {
    c.fillStyle = '#b79a52'; c.fillRect(0, 0, w, h);
    let s = 11; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = 0; i < 420; i++) { c.strokeStyle = ['#d8c078', '#8f7636', '#c4a85e', '#e2cf8e', '#7a642c'][(r() * 5) | 0]; c.lineWidth = 0.8 + r(); const x = r() * w, y = r() * h, a2 = (r() - 0.5) * 0.9; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a2) * 9, y + Math.sin(a2) * 9); c.stroke(); }
  }, { spec: 0.02 });
  a.add('plate', 64, 32, (c, w, h) => {
    c.fillStyle = '#e8e8e2'; c.fillRect(0, 0, w, h); c.strokeStyle = '#3b4a66'; c.lineWidth = 2; c.strokeRect(2, 2, w - 4, h - 4);
    c.fillStyle = '#26344d'; for (let i = 0; i < 6; i++) c.fillRect(8 + i * 8.4 + (i > 2 ? 3 : 0), 10, 5.5, 13);
  }, { spec: 0.4 });
  a.add('chevron', 128, 128, (c, w, h) => {
    c.fillStyle = '#c9b327'; c.fillRect(0, 0, w, h); c.fillStyle = '#a3201f';
    for (let i = -4; i < 8; i++) { const y = i * 36; c.beginPath(); c.moveTo(0, y + 64); c.lineTo(w / 2, y); c.lineTo(w, y + 64); c.lineTo(w, y + 82); c.lineTo(w / 2, y + 18); c.lineTo(0, y + 82); c.fill(); }
  }, { spec: 0.35 });
  a.add('hazard', 64, 32, (c, w, h) => {   // amber/black diagonal bars for machine tails and steps
    c.fillStyle = '#d6a21c'; c.fillRect(0, 0, w, h); c.fillStyle = '#19191a';
    for (let i = -2; i < 6; i++) { c.beginPath(); c.moveTo(i * 16, h); c.lineTo(i * 16 + 8, h); c.lineTo(i * 16 + 8 + h, 0); c.lineTo(i * 16 + h, 0); c.fill(); }
  }, { spec: 0.2 });
}

// ---------------------------------------------------------------------------------------------------------
// Raw geometry generators -> { p:[], n:[], t:[], i:[] }
// ---------------------------------------------------------------------------------------------------------
function triOut(R, a, b, c, ox, oy, oz) {
  const p = R.p, ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2];
  const ux = p[b * 3] - ax, uy = p[b * 3 + 1] - ay, uz = p[b * 3 + 2] - az, vx = p[c * 3] - ax, vy = p[c * 3 + 1] - ay, vz = p[c * 3 + 2] - az;
  const d = (uy * vz - uz * vy) * ox + (uz * vx - ux * vz) * oy + (ux * vy - uy * vx) * oz;
  if (d >= 0) R.i.push(a, b, c); else R.i.push(a, c, b);
}
export function rawBox(w, h, d, bv = 0) {
  const hs = [w / 2, h / 2, d / 2]; bv = Math.max(0, Math.min(bv, Math.min(w, h, d) * 0.45));
  const R = { p: [], n: [], t: [], i: [] }, id = {};
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
    const u = (a + 1) % 3, v = (a + 2) % 3, b0 = R.p.length / 3;
    cs.forEach(([su, sv], k) => {
      const p = [0, 0, 0], n = [0, 0, 0], sg = [0, 0, 0];
      p[a] = s * hs[a]; p[u] = su * (hs[u] - bv); p[v] = sv * (hs[v] - bv); n[a] = s; sg[a] = s; sg[u] = su; sg[v] = sv;
      R.p.push(p[0], p[1], p[2]); R.n.push(n[0], n[1], n[2]);
      // U runs to the viewer's right, V up (top faces: U = +X, V = -Z)
      let U, V;
      if (a === 0) { U = (s > 0 ? -sg[2] : sg[2]); V = sg[1]; } else if (a === 1) { U = sg[0]; V = s > 0 ? -sg[2] : sg[2]; } else { U = (s > 0 ? sg[0] : -sg[0]); V = sg[1]; }
      R.t.push(U * 0.5 + 0.5, V * 0.5 + 0.5); id[a + ':' + sg.join(',')] = b0 + k;
    });
    if (s > 0) R.i.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3); else R.i.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2);
  }
  if (bv > 0) {
    const key = (a, sg) => id[a + ':' + sg.join(',')];
    for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) { const c = 3 - a - b; for (const sa of [1, -1]) for (const sb of [1, -1]) {
      const s1 = [0, 0, 0], s2 = [0, 0, 0]; s1[a] = sa; s1[b] = sb; s1[c] = -1; s2[a] = sa; s2[b] = sb; s2[c] = 1;
      const o = [0, 0, 0]; o[a] = sa; o[b] = sb;
      const v1 = key(a, s1), v2 = key(a, s2), v3 = key(b, s2), v4 = key(b, s1);
      triOut(R, v1, v2, v3, o[0], o[1], o[2]); triOut(R, v1, v3, v4, o[0], o[1], o[2]);
    } }
    for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) { const sg = [sx, sy, sz]; triOut(R, key(0, sg), key(1, sg), key(2, sg), sx, sy, sz); }
  }
  return R;
}

/**
 * Loft through rings (arrays of [x,y,z], equal length). Smooth normals; duplicate neighbor points make a hard crease.
 * o: { close (ring is a closed loop), capA, capB (flat fans), flip, out:[x,y,z] (orientation hint for open sheets), u:[], v:[] }
 */
export function rawLoft(rings, o = {}) {
  const N = rings.length, M0 = rings[0].length, M = o.close ? M0 + 1 : M0;
  const R = { p: [], n: [], t: [], i: [] };
  const P = (i, j) => rings[i][j % M0];
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const q = P(i, j); R.p.push(q[0], q[1], q[2]); R.n.push(0, 0, 0);
    R.t.push(o.u ? o.u[j] : j / (M - 1), o.v ? o.v[i] : (N > 1 ? i / (N - 1) : 0));
  }
  // centroid for orientation
  let cx = 0, cy = 0, cz = 0; const cnt = N * M0;
  for (let i = 0; i < N; i++) for (let j = 0; j < M0; j++) { const q = rings[i][j]; cx += q[0]; cy += q[1]; cz += q[2]; }
  cx /= cnt; cy /= cnt; cz /= cnt;
  let vol = 0; const quads = [];
  const fn = [0, 0, 0];
  const face = (a, b, c) => {
    const p = R.p, ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2];
    const ux = p[b * 3] - ax, uy = p[b * 3 + 1] - ay, uz = p[b * 3 + 2] - az, vx = p[c * 3] - ax, vy = p[c * 3 + 1] - ay, vz = p[c * 3 + 2] - az;
    fn[0] = uy * vz - uz * vy; fn[1] = uz * vx - ux * vz; fn[2] = ux * vy - uy * vx;
    if (o.out) vol += fn[0] * o.out[0] + fn[1] * o.out[1] + fn[2] * o.out[2];
    else vol += fn[0] * (ax - cx) + fn[1] * (ay - cy) + fn[2] * (az - cz);
    for (const k of [a, b, c]) { R.n[k * 3] += fn[0]; R.n[k * 3 + 1] += fn[1]; R.n[k * 3 + 2] += fn[2]; }
  };
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < M - 1; j++) {
    const a = i * M + j, b = a + 1, c = a + M + 1, d = a + M;
    face(a, b, c); face(a, c, d); quads.push(a, b, c, d);
  }
  if (o.close) for (let i = 0; i < N; i++) { const a = i * M, b = i * M + M - 1; for (let k = 0; k < 3; k++) { const s = R.n[a * 3 + k] + R.n[b * 3 + k]; R.n[a * 3 + k] = s; R.n[b * 3 + k] = s; } }
  let flip = vol < 0; if (o.flip) flip = !flip;
  const sgn = flip ? -1 : 1;
  for (let k = 0; k < R.n.length; k += 3) { const l = Math.hypot(R.n[k], R.n[k + 1], R.n[k + 2]) || 1; R.n[k] *= sgn / l; R.n[k + 1] *= sgn / l; R.n[k + 2] *= sgn / l; }
  for (let k = 0; k < quads.length; k += 4) { const a = quads[k], b = quads[k + 1], c = quads[k + 2], d = quads[k + 3]; if (flip) R.i.push(a, c, b, a, d, c); else R.i.push(a, b, c, a, c, d); }
  const cap = (i, other) => {
    const ring = rings[i]; let x = 0, y = 0, z = 0; for (const q of ring) { x += q[0]; y += q[1]; z += q[2]; } x /= M0; y /= M0; z /= M0;
    let ox = 0, oy = 0, oz = 0; for (const q of rings[other]) { ox += q[0]; oy += q[1]; oz += q[2]; } ox = x - ox / M0; oy = y - oy / M0; oz = z - oz / M0;
    // polygon normal (Newell)
    let nx = 0, ny = 0, nz = 0; for (let j = 0; j < M0; j++) { const a = ring[j], b = ring[(j + 1) % M0]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
    let l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (nx * ox + ny * oy + nz * oz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const b0 = R.p.length / 3; R.p.push(x, y, z); R.n.push(nx, ny, nz); R.t.push(0.5, 0.5);
    for (let j = 0; j < M0; j++) { const q = ring[j]; R.p.push(q[0], q[1], q[2]); R.n.push(nx, ny, nz); const a = j / M0 * Math.PI * 2; R.t.push(0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)); }
    for (let j = 0; j < M0; j++) triOut(R, b0, b0 + 1 + j, b0 + 1 + (j + 1) % M0, nx, ny, nz);
  };
  if (o.capA) cap(0, N - 1); if (o.capB) cap(N - 1, 0);
  return R;
}

/** Surface of revolution around Y. profile: [[r, y], ...]. o: { seg, uMirror (u alternates 0/1: tiles a pattern), disc: R (planar UVs), arc:[a0,a1] } */
export function rawLathe(profile, o = {}) {
  const seg = o.seg || 16, arc = o.arc, rings = [];
  const n = arc ? seg + 1 : seg;
  for (const [r, y] of profile) { const ring = []; for (let j = 0; j < n; j++) { const a = arc ? arc[0] + (arc[1] - arc[0]) * j / seg : j / seg * Math.PI * 2; ring.push([Math.cos(a) * r, y, Math.sin(a) * r]); } rings.push(ring); }
  const R = rawLoft(rings, { close: !arc, flip: o.flip, out: o.out });
  const M = arc ? n : n + 1;
  if (o.uMirror) for (let i = 0; i < profile.length; i++) for (let j = 0; j < M; j++) R.t[(i * M + j) * 2] = j % 2;
  if (o.disc) for (let k = 0; k < R.p.length / 3; k++) { R.t[k * 2] = 0.5 + 0.5 * R.p[k * 3] / o.disc; R.t[k * 2 + 1] = 0.5 + 0.5 * R.p[k * 3 + 2] / o.disc; }
  return R;
}

/** Tube along a polyline. pts: [[x,y,z],...]; r: number or per-point array. o: { seg, close, caps } */
export function rawTube(pts, r, o = {}) {
  const seg = o.seg || 8, n = pts.length, rings = [];
  const T = new THREE.Vector3(), Nn = new THREE.Vector3(), B = new THREE.Vector3(), prevT = new THREE.Vector3(), ax = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], c = pts[i];
    if (o.close) { const pa = pts[(i - 1 + n) % n], pb = pts[(i + 1) % n]; T.set(pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]).normalize(); }
    else {
      const t1 = _t.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); if (t1.lengthSq() > 0) t1.normalize();
      T.set(b[0] - c[0], b[1] - c[1], b[2] - c[2]); if (T.lengthSq() > 0) T.normalize(); T.add(t1).normalize();
    }
    if (i === 0) { Nn.set(0, 1, 0); if (Math.abs(T.y) > 0.9) Nn.set(1, 0, 0); B.crossVectors(T, Nn).normalize(); Nn.crossVectors(B, T).normalize(); }
    else { ax.crossVectors(prevT, T); const s = ax.length(); if (s > 1e-6) { ax.divideScalar(s); const as = Math.asin(Math.min(1, s)); Nn.applyAxisAngle(ax, prevT.dot(T) >= 0 ? as : Math.PI - as); } B.crossVectors(T, Nn).normalize(); Nn.crossVectors(B, T).normalize(); }
    prevT.copy(T);
    const rr = Array.isArray(r) ? r[i] : r, ring = [];
    for (let j = 0; j < seg; j++) { const a2 = j / seg * Math.PI * 2, cx = Math.cos(a2) * rr, sx = Math.sin(a2) * rr; ring.push([c[0] + Nn.x * cx + B.x * sx, c[1] + Nn.y * cx + B.y * sx, c[2] + Nn.z * cx + B.z * sx]); }
    rings.push(ring);
  }
  if (o.close) rings.push(rings[0]);
  return rawLoft(rings, { close: true, capA: o.caps && !o.close, capB: o.caps && !o.close });
}

/**
 * Extrude a closed 2D profile ([[a,b],...]) from w0 to w1 with a soft chamfer. Canonical frame: profile in XY, depth along Z.
 * o: { bv (chamfer), crease (deg, default 35) }
 */
export function rawExtrude(profile, w0, w1, o = {}) {
  let pts = profile.map(p => [p[0], p[1]]);
  let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
  if (area < 0) pts.reverse();
  const n = pts.length, bv = Math.min(o.bv || 0, Math.abs(w1 - w0) * 0.45), cr = Math.cos((o.crease ?? 35) * Math.PI / 180);
  const R = { p: [], n: [], t: [], i: [] };
  const en = [], len = []; let per = 0;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; en.push([dy / l, -dx / l]); len.push(l); per += l; }
  const vn = [], inset = [];
  for (let i = 0; i < n; i++) {
    const n0 = en[(i - 1 + n) % n], n1 = en[i]; let mx = n0[0] + n1[0], my = n0[1] + n1[1]; const l = Math.hypot(mx, my) || 1; mx /= l; my /= l;
    const smooth = n0[0] * n1[0] + n0[1] * n1[1] > cr; vn.push(smooth ? [mx, my] : null);
    const k = Math.min(2.2, 1 / Math.max(0.3, mx * n1[0] + my * n1[1]));
    inset.push([pts[i][0] - mx * bv * k, pts[i][1] - my * bv * k]);
  }
  let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9; for (const p of pts) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); }
  const z0 = Math.min(w0, w1), z1 = Math.max(w0, w1);
  // caps
  const capIdx = [];
  for (const [z, s] of [[z0, -1], [z1, 1]]) {
    const b0 = R.p.length / 3; capIdx.push(b0);
    for (const p of inset) { R.p.push(p[0], p[1], z); R.n.push(0, 0, s); R.t.push((p[0] - minx) / (maxx - minx || 1), (p[1] - miny) / (maxy - miny || 1)); }
    const tris = THREE.ShapeUtils.triangulateShape(inset.map(p => new THREE.Vector2(p[0], p[1])), []);
    for (const t of tris) triOut(R, b0 + t[0], b0 + t[1], b0 + t[2], 0, 0, s);
  }
  // walls + chamfers
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = pts[i], b = pts[j], na = vn[i] || en[i], nb = vn[j] || en[i], b0 = R.p.length / 3;
    const u0 = acc / per, u1 = (acc + len[i]) / per; acc += len[i];
    R.p.push(a[0], a[1], z0 + bv, b[0], b[1], z0 + bv, b[0], b[1], z1 - bv, a[0], a[1], z1 - bv);
    R.n.push(na[0], na[1], 0, nb[0], nb[1], 0, nb[0], nb[1], 0, na[0], na[1], 0);
    R.t.push(u0, 0, u1, 0, u1, 1, u0, 1);
    const o2 = en[i];
    triOut(R, b0, b0 + 1, b0 + 2, o2[0], o2[1], 0); triOut(R, b0, b0 + 2, b0 + 3, o2[0], o2[1], 0);
    if (bv > 0) {
      const c0 = capIdx[0], c1 = capIdx[1];
      triOut(R, c0 + i, c0 + j, b0 + 1, o2[0], o2[1], -1); triOut(R, c0 + i, b0 + 1, b0, o2[0], o2[1], -1);
      triOut(R, b0 + 3, b0 + 2, c1 + j, o2[0], o2[1], 1); triOut(R, b0 + 3, c1 + j, c1 + i, o2[0], o2[1], 1);
    }
  }
  return R;
}

export function rawQuad(p0, p1, p2, p3) {   // bottom-left, bottom-right, top-right, top-left as seen from the front
  const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  return { p: [...p0, ...p1, ...p2, ...p3], n: [nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz], t: [0, 0, 1, 0, 1, 1, 0, 1], i: [0, 1, 2, 0, 2, 3] };
}

// ---------------------------------------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------------------------------------
const AXROT = { x: [0, 0, -HALF_PI], y: [0, 0, 0], z: [HALF_PI, 0, 0] };
const EX_BASIS = {
  z: new THREE.Matrix4(),
  x: new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)),   // profile (z,y), depth x
  y: new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)),   // profile (x,z), depth y
};
const _mx = new THREE.Matrix4(), _my = new THREE.Matrix4();
function xform(o) {
  if (o.m) return o.m;
  if (!o.at && !o.rot && o.s === undefined) return null;
  const at = o.at || [0, 0, 0], rot = o.rot || [0, 0, 0], s = o.s === undefined ? [1, 1, 1] : (typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s);
  _e.set(rot[0], rot[1], rot[2], o.order || 'XYZ'); _q.setFromEuler(_e);
  return _m.compose(_v.set(at[0], at[1], at[2]), _q, _s.set(s[0], s[1], s[2]));
}
// fake environment by normal: sky above, dark skyline band, warm ground below
const ENV = [[-1, 0.5], [-0.3, 0.62], [-0.06, 0.34], [0.08, 0.42], [0.3, 0.86], [0.62, 1.04], [1, 0.98]];
function envOf(ny) { for (let i = 1; i < ENV.length; i++) if (ny <= ENV[i][0]) { const a = ENV[i - 1], b = ENV[i]; return a[1] + (b[1] - a[1]) * (ny - a[0]) / (b[0] - a[0]); } return 0.98; }

export class Builder {
  /** o: { dust: { c: hex, h: meters, k: 0..1 } } */
  constructor(atl, o = {}) { this.atlas = atl; this.parts = {}; this.y0 = 0; this.setDust(o.dust || null); this.part('main'); }
  setDust(d) { this.dust = d ? { rgb: lin(d.c ?? 0x8a7c66), h: d.h ?? 0.9, k: d.k ?? 0.4 } : null; return this; }
  /** Switch the target part (one mesh per part). y0 = height of the part's origin above ground (for dust on moving parts). */
  part(name, y0 = 0) { this.cur = this.parts[name] || (this.parts[name] = { pos: [], nor: [], uv: [], col: [], idx: [], n: 0 }); this.y0 = y0; return this; }
  put(R, o = {}) {
    const P = o.part ? (this.parts[o.part] || (this.parts[o.part] = { pos: [], nor: [], uv: [], col: [], idx: [], n: 0 })) : this.cur, reg = this.atlas.get(o.r || 'paint'), M = xform(o);
    const y0 = o.y0 ?? this.y0;
    let flip = !!o.flip; if (M && M.determinant() < 0) flip = !flip;
    if (M) _n3.getNormalMatrix(M);
    const col = lin(o.c ?? 0xffffff), base = P.n, cnt = R.p.length / 3;
    const du = reg.u1 - reg.u0, dv = reg.v1 - reg.v0, plain = reg.plain || !R.t;
    const D = this.dust, dk = D ? (o.dust ?? 1) * D.k : 0, env = o.env ?? reg.env, uvr = o.uv;
    for (let i = 0; i < cnt; i++) {
      let x = R.p[i * 3], y = R.p[i * 3 + 1], z = R.p[i * 3 + 2], nx = R.n[i * 3], ny = R.n[i * 3 + 1], nz = R.n[i * 3 + 2];
      if (M) { _v.set(x, y, z).applyMatrix4(M); x = _v.x; y = _v.y; z = _v.z; _v.set(nx, ny, nz).applyMatrix3(_n3).normalize(); nx = _v.x; ny = _v.y; nz = _v.z; }
      P.pos.push(x, y, z); P.nor.push(nx, ny, nz);
      if (plain) P.uv.push((reg.u0 + reg.u1) / 2, (reg.v0 + reg.v1) / 2);
      else { let u = R.t[i * 2], v = R.t[i * 2 + 1]; if (uvr) { u = uvr[0] + u * (uvr[2] - uvr[0]); v = uvr[1] + v * (uvr[3] - uvr[1]); } P.uv.push(reg.u0 + u * du, reg.v0 + v * dv); }
      let r = col[0], g = col[1], b = col[2];
      if (env) { const k = 1 + env * (envOf(ny) - 0.8); r *= k; g *= k; b *= k; }
      if (R.k) { const k = R.k[i]; r *= k; g *= k; b *= k; }
      if (dk > 0) { const t = 1 - clamp((y + y0) / D.h, 0, 1), a = dk * t * Math.sqrt(t) * (ny < -0.3 ? 1.5 : 1); const a2 = Math.min(0.9, a); r += (D.rgb[0] - r) * a2; g += (D.rgb[1] - g) * a2; b += (D.rgb[2] - b) * a2; }
      P.col.push(r, g, b);
    }
    const I = R.i;
    if (flip) for (let k = 0; k < I.length; k += 3) P.idx.push(base + I[k], base + I[k + 2], base + I[k + 1]);
    else for (let k = 0; k < I.length; k++) P.idx.push(base + I[k]);
    P.n += cnt; return this;
  }
  /** Centered beveled box. o: { c, r, bv, rot, ... } */
  box(x, y, z, w, h, d, o = {}) { return this.put(rawBox(w, h, d, o.bv ?? 0), { ...o, at: [x, y, z] }); }
  /** Box sitting on y (base at y). */
  slab(x, y, z, w, h, d, o = {}) { return this.box(x, y + h / 2, z, w, h, d, o); }
  /** Cylinder centered at x,y,z. o: { axis:'x'|'y'|'z', seg, r2 (other end radius), caps (default true), rot } */
  cyl(x, y, z, r, len, o = {}) {
    const seg = o.seg || 12, r2 = o.r2 ?? r, ring = (rr, yy) => { const a = []; for (let j = 0; j < seg; j++) { const t = j / seg * Math.PI * 2; a.push([Math.cos(t) * rr, yy, Math.sin(t) * rr]); } return a; };
    const caps = o.caps ?? true;
    return this.put(rawLoft([ring(r, -len / 2), ring(r2, len / 2)], { close: true, capA: caps, capB: caps }), { ...o, at: [x, y, z], rot: o.rot || AXROT[o.axis || 'y'] });
  }
  /** Straight rod between two points. */
  rod(p0, p1, r, o = {}) { return this.put(rawTube([p0, p1], r, { seg: o.seg || 8, caps: o.caps ?? true }), o); }
  tube(pts, r, o = {}) { return this.put(rawTube(pts, r, { seg: o.seg || 8, caps: o.caps ?? true, close: o.close }), o); }
  loft(rings, o = {}) { return this.put(rawLoft(rings, o), { ...o, flip: false }); }
  /** Revolve [[r, t], ...] around an axis ('x'|'y'|'z'), t measured along that axis. */
  lathe(profile, o = {}) { return this.put(rawLathe(profile, o), { ...o, flip: false, rot: o.rot || AXROT[o.axis || 'y'] }); }
  /** Extrude a profile across an axis: 'x' -> profile [z,y]; 'y' -> profile [x,z]; 'z' -> profile [x,y]. */
  extrude(profile, w0, w1, o = {}) {
    const R = rawExtrude(profile, w0, w1, o), B = EX_BASIS[o.axis || 'x'], M = xform(o);
    return this.put(R, { ...o, at: undefined, rot: undefined, s: undefined, m: M ? _mx.multiplyMatrices(M, B) : B });
  }
  quad(p0, p1, p2, p3, o = {}) { return this.put(rawQuad(p0, p1, p2, p3), o); }
  /**
   * Flat decal rectangle. face: '+x','-x','+z','-z','+y','-y'. Center (x,y,z), width w along the viewer's right, height h up
   * (for '+y': w along +X, h along -Z, i.e. read from behind the vehicle looking forward; o.spin rotates it about the normal).
   */
  decal(face, x, y, z, w, h, o = {}) {
    const hw = w / 2, hh = h / 2; let R;
    if (face === '+x') R = rawQuad([0, -hh, hw], [0, -hh, -hw], [0, hh, -hw], [0, hh, hw]);
    else if (face === '-x') R = rawQuad([0, -hh, -hw], [0, -hh, hw], [0, hh, hw], [0, hh, -hw]);
    else if (face === '+z') R = rawQuad([-hw, -hh, 0], [hw, -hh, 0], [hw, hh, 0], [-hw, hh, 0]);
    else if (face === '-z') R = rawQuad([hw, -hh, 0], [-hw, -hh, 0], [-hw, hh, 0], [hw, hh, 0]);
    else if (face === '+y') R = rawQuad([-hw, 0, hh], [hw, 0, hh], [hw, 0, -hh], [-hw, 0, -hh]);
    else R = rawQuad([-hw, 0, -hh], [hw, 0, -hh], [hw, 0, hh], [-hw, 0, hh]);
    const rot = o.rot || (o.spin ? (face[1] === 'x' ? [o.spin, 0, 0] : face[1] === 'y' ? [0, o.spin, 0] : [0, 0, o.spin]) : undefined);
    return this.put(R, { ...o, at: [x, y, z], rot });
  }
  /** Decal rectangle filled with repeats of a region (tw x th meters per repeat). Same conventions as decal(). */
  tile(face, x, y, z, w, h, tw, th, o = {}) {
    const nx = Math.max(1, Math.round(w / tw)), ny = Math.max(1, Math.round(h / th)), cw = w / nx, ch = h / ny;
    const ax = face[1], sg = face[0] === '+' ? 1 : -1;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const a = -w / 2 + (i + 0.5) * cw, c = -h / 2 + (j + 0.5) * ch;
      if (ax === 'x') this.decal(face, x, y + c, z - sg * a, cw, ch, o);
      else if (ax === 'z') this.decal(face, x + sg * a, y + c, z, cw, ch, o);
      else this.decal(face, x + a, y, z - sg * c, cw, ch, o);
    }
    return this;
  }
  /**
   * Wheel with its axle along X. side: +1 = outer face toward +X. o: { rim:'rimCar'|'rimTruck'|'rimSteel', rimC, seg, rr (rim radius ratio),
   * dish (how far the wheel face sits in, m), hub (hub cap length, m), tread:'tread'|'lug', dual (adds an inboard twin), cheap }
   */
  wheel(x, y, z, R, W, side = 1, o = {}) {
    const seg = o.seg || 20, rr = (o.rr ?? 0.62) * R, hw = W / 2, tc = o.tc ?? 0x1d1d1e, cheap = o.cheap;
    const m = { at: [x, y, z], rot: [0, 0, -HALF_PI * side] };   // local +Y = outer side
    const tire = xo => {
      const mm = { at: [x + xo * side, y, z], rot: m.rot };
      this.put(rawLathe([[R * 0.965, -hw * 0.98], [R, -hw * 0.7], [R, hw * 0.7], [R * 0.965, hw * 0.98]], { seg, uMirror: true }), { ...mm, c: 0xffffff, r: o.tread || 'tread', dust: 1.5 });
      this.put(rawLathe([[R * 0.965, hw * 0.98], [R * 0.9, hw * 1.04], [(R + rr) / 2, hw * 1.06], [rr * 1.03, hw * 0.9], [rr, hw * 0.78]], { seg, out: [0, 1, 0] }), { ...mm, c: tc, r: 'matte', dust: 1.3 });
      if (!cheap) this.put(rawLathe([[rr, -hw * 0.8], [(R + rr) / 2, -hw * 1.05], [R * 0.965, -hw * 0.98]], { seg, out: [0, -1, 0] }), { ...mm, c: tc, r: 'matte', dust: 1.3 });
    };
    tire(0);
    const dish = o.dish ?? W * 0.12, hub = o.hub ?? 0;
    const prof = [[rr, hw * 0.78], [rr * 0.93, hw * 0.78 - dish * 0.4], [rr * 0.8, hw * 0.78 - dish], [rr * 0.3, hw * 0.78 - dish + hub * 0.5], [0.001, hw * 0.78 - dish + hub]];
    this.put(rawLathe(prof, { seg, disc: rr, out: [0, 1, 0] }), { ...m, c: o.rimC ?? 0xffffff, r: o.rim || 'rimCar', dust: 0.8 });
    if (o.dual) { tire(-(W + 0.03)); }
    return this;
  }
  /** Build one mesh for a part (or null if empty). */
  mesh(name = 'main') {
    const P = this.parts[name]; if (!P || !P.n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P.pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(P.nor), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(P.uv), 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(P.col), 3));
    g.setIndex(new THREE.BufferAttribute(P.n > 65535 ? new Uint32Array(P.idx) : new Uint16Array(P.idx), 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, this.atlas.material()); mesh.name = name;
    return mesh;
  }
  /** Add part `name` to `parent` (creating a dynamic child group when `pivot` is given) and return the object added. */
  attach(parent, name = 'main', pivot = null) {
    const mesh = this.mesh(name);
    if (!pivot) { if (mesh) parent.add(mesh); return mesh; }
    const grp = new THREE.Group(); grp.name = name; grp.userData.dynamic = true; grp.position.set(pivot[0], pivot[1], pivot[2]);
    if (mesh) grp.add(mesh); parent.add(grp); return grp;
  }
}

/** Finish a vehicle group: size, shadow, parts/anchors containers. */
export function finishVehicle(group, name, size, o = {}) {
  group.name = name; group.userData.size = size;
  group.userData.parts = group.userData.parts || {}; group.userData.anchors = group.userData.anchors || {};
  if (o.shadow !== false) {
    const sh = blobShadow((o.shadowW ?? size[0]) * 0.62, (o.shadowL ?? size[2]) * 0.56, o.shadowOpacity ?? 0.42);
    if (o.shadowAt) sh.position.set(o.shadowAt[0], 0.012, o.shadowAt[1]);
    group.add(sh);
  }
  return group;
}
export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------------------------------------------------
// Skin: lofted cab / car body with wheel arches, greenhouse glass and helpers for surface decals.
// Profiles are [[z, y], ...] from the front (+z) to the rear.
// ---------------------------------------------------------------------------------------------------------
function plin(pts, z) {
  const n = pts.length; if (z >= pts[0][0]) return pts[0][1]; if (z <= pts[n - 1][0]) return pts[n - 1][1];
  for (let i = 0; i < n - 1; i++) if (z <= pts[i][0] && z >= pts[i + 1][0]) { const d = pts[i][0] - pts[i + 1][0]; return d < 1e-9 ? pts[i][1] : lerp(pts[i][1], pts[i + 1][1], (pts[i][0] - z) / d); }
  return pts[n - 1][1];
}
export function skin(b, d) {
  const W = d.W, top = d.top, bot = d.bot, g = d.roof || null, arches = d.arches || [], pl = d.plan || {};
  const zF = top[0][0], zR = top[top.length - 1][0], C = d.colors || {};
  const BODY = { c: C.body ?? 0xffffff, r: 'paint' }, TRIM = { c: C.trim ?? 0x151617, r: 'matte' }, GLASS = { c: C.glass ?? 0xffffff, r: 'glass' };
  const gOf = z => !g ? 0 : z >= g.zc ? 0 : z > g.zf ? (g.zc - z) / (g.zc - g.zf) : z >= g.zr ? 1 : z > g.zd ? (z - g.zd) / (g.zr - g.zd) : 0;
  const plan = z => {
    let w = typeof W === 'function' ? W(z) : W; const df = zF - z, dr = z - zR;
    if (pl.noseLen && df < pl.noseLen) { const u = 1 - df / pl.noseLen; w -= (pl.noseTaper || 0) * u * u; }
    if (pl.tailLen && dr < pl.tailLen) { const u = 1 - dr / pl.tailLen; w -= (pl.tailTaper || 0) * u * u; }
    const rf = pl.cornerF ?? 0.22, kf = pl.roundF ?? 0.13, rr = pl.cornerR ?? 0.16, kr = pl.roundR ?? 0.08;
    if (df < rf) { const u = 1 - df / rf; w -= kf * (1 - Math.sqrt(Math.max(0, 1 - u * u))); }
    if (dr < rr) { const u = 1 - dr / rr; w -= kr * (1 - Math.sqrt(Math.max(0, 1 - u * u))); }
    return w;
  };
  const archY = z => { let y = -1; for (const a of arches) { const dz = z - a.z; if (Math.abs(dz) < a.r) y = Math.max(y, a.y + Math.sqrt(a.r * a.r - dz * dz)); } return y; };
  const botOf = z => Math.max(plin(bot, z), archY(z));
  const crown = d.crown ?? 0.04, flat = !!d.flat, bulge = d.bulge ?? 1;
  const crownOf = z => (d.crownFn ? d.crownFn(z) : 1) * crown;
  const ring = z => {
    const w = plan(z), yb = botOf(z), yt = plin(top, z), hh = yt - yb, gg = gOf(z), cr = crownOf(z), sh = d.shoulder ?? 0.035;
    const pts = flat
      ? [[w - 0.07, yb], [w - 0.006, yb + Math.min(0.03, hh * 0.2)], [w, yb + hh * 0.3], [w, yb + hh * 0.62], [w, yb + hh * 0.9], [w - sh * 0.5, yt - 0.004]]
      : [[w - 0.07, yb], [w - 0.014 * bulge, yb + Math.min(0.04, hh * 0.2)], [w - 0.004 * bulge, yb + hh * 0.3], [w, yb + hh * 0.62], [w - 0.008 * bulge, yb + hh * 0.9], [w - sh, yt - 0.006]];
    const hx = [w - sh - 0.025, w - sh - 0.055, w - sh - 0.125, w * 0.45, 0];
    for (let k = 0; k < 5; k++) {
      const x = hx[k], hy = yt + cr * (1 - (x / w) * (x / w));
      if (gg <= 0) { pts.push([x, hy]); continue; }
      const ry = plin(g.line, z), rc = g.crown ?? 0.03, wr = Math.min(g.wr, w - 0.05), re = g.edge ?? 0.08;
      const G = k === 0 ? [w - sh - 0.025, yt + 0.004] : k === 1 ? [wr, ry - (g.drop ?? 0.05)] : k === 2 ? [wr - re, ry - 0.008] : k === 3 ? [wr * 0.5, ry + rc * 0.75] : [0, ry + rc];
      pts.push([lerp(x, G[0], gg), lerp(hy, G[1], gg)]);
    }
    return pts;
  };
  // stations
  const zs = [];
  const addZ = z => { if (z <= zF + 1e-6 && z >= zR - 1e-6) zs.push(z); };
  for (const p of top) addZ(p[0]); for (const p of bot) addZ(p[0]);
  if (g) { addZ(g.zc); addZ(g.zf); addZ(g.zr); addZ(g.zd); for (const p of g.line) addZ(p[0]); }
  for (const zn of (d.zones || [])) { addZ(zn.z0); addZ(zn.z1); }
  if (d.open) { addZ(d.open[0]); addZ(d.open[1]); }
  for (const z of (d.extra || [])) addZ(z);
  const na = d.archSeg || 8;
  for (const a of arches) {
    const sill = plin(bot, a.z), t0 = Math.asin(clamp((sill - a.y) / a.r, -1, 1));
    for (let k = 0; k <= na; k++) addZ(a.z - a.r * Math.cos(t0 + (Math.PI - 2 * t0) * k / na));
  }
  for (const [zEnd, sgn, rc] of [[zF, -1, pl.cornerF ?? 0.22], [zR, 1, pl.cornerR ?? 0.16]]) for (const f of (d.lod ? [0.3, 1] : [0.12, 0.38, 0.7, 1])) addZ(zEnd + sgn * rc * f);
  zs.sort((p, q) => q - p);
  const st = []; for (const z of zs) if (!st.length || st[st.length - 1] - z > 0.004) st.push(z);
  const maxStep = d.step ?? 0.42, zz = [];
  for (let i = 0; i < st.length; i++) { zz.push(st[i]); if (i < st.length - 1) { const gap = st[i] - st[i + 1], n = Math.ceil(gap / maxStep); for (let k = 1; k < n; k++) zz.push(st[i] - gap * k / n); } }
  const N = zz.length, H = 11, M = 2 * H - 1;
  // grid
  const G = [], Nn = [];
  for (let i = 0; i < N; i++) { const r = ring(zz[i]), row = []; for (let k = 0; k < M; k++) { const j = k < H ? k : M - 1 - k, s = k < H ? 1 : -1; row.push([r[j][0] * s, r[j][1], zz[i]]); } G.push(row); Nn.push(row.map(() => [0, 0, 0])); }
  const acc = (i0, k0, i1, k1, i2, k2) => {
    const a = G[i0][k0], p = G[i1][k1], q = G[i2][k2];
    const ux = p[0] - a[0], uy = p[1] - a[1], uz = p[2] - a[2], vx = q[0] - a[0], vy = q[1] - a[1], vz = q[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const [i, k] of [[i0, k0], [i1, k1], [i2, k2]]) { const n = Nn[i][k]; n[0] += nx; n[1] += ny; n[2] += nz; }
  };
  // ring runs +x bottom -> top center -> -x bottom; stations run +z -> -z. Outward winding: (i,k),(i+1,k),(i+1,k+1),(i,k+1)
  for (let i = 0; i < N - 1; i++) for (let k = 0; k < M - 1; k++) { acc(i, k, i + 1, k, i + 1, k + 1); acc(i, k, i + 1, k + 1, i, k + 1); }
  for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) { const n = Nn[i][k], l = Math.hypot(n[0], n[1], n[2]) || 1; n[0] /= l; n[1] /= l; n[2] /= l; }
  const zones = d.zones || [];
  const style = (j, zm) => {
    if (d.open && j >= 5 && zm < d.open[0] && zm > d.open[1]) return null;
    if (j === 0) return TRIM;
    if (g && zm < g.zc && zm > g.zd && j >= 6) {
      const zone = zm > g.zf ? 'ws' : zm >= g.zr ? 'roof' : 'rear';
      if (j === 6) {
        if (zone === 'ws') return d.wsSide === false ? BODY : GLASS;
        if (zone === 'rear') return d.rearQuarter ? GLASS : BODY;
        for (const zn of zones) if (zm < zn.z0 && zm > zn.z1) return zn.kind === 'body' ? BODY : { c: C.pillar ?? 0x101112, r: 'semi' };
        return GLASS;
      }
      if (j === 7 || zone === 'roof') return j >= 7 && zone === 'roof' && C.roof !== undefined ? { c: C.roof, r: 'paint' } : BODY;
      if (zone === 'ws') return GLASS;
      return d.rearGlass === false ? BODY : GLASS;
    }
    if (d.lower && j <= d.lower.j && (d.lower.all || zm > d.lower.zf || zm < d.lower.zr)) return { c: d.lower.c, r: d.lower.r || 'semi' };
    return BODY;
  };
  const R = { p: [], n: [], t: [], i: [] };
  const flush = (R2, sty) => { if (R2.p.length) b.put(R2, sty); };
  // group quads by style object to cut down on put() calls
  const groups = new Map();
  const getR = sty => { const key = sty.c + ':' + sty.r + ':' + (sty.part || ''); let e = groups.get(key); if (!e) { e = { sty, R: { p: [], n: [], t: [], i: [] } }; groups.set(key, e); } return e.R; };
  for (let i = 0; i < N - 1; i++) {
    const zm = (zz[i] + zz[i + 1]) / 2;
    for (let k = 0; k < M - 1; k++) {
      const j = k < H - 1 ? k : M - 2 - k;
      let sty = d.style ? d.style(j, zm, k < H - 1 ? 1 : -1, style) : style(j, zm);
      if (sty === undefined) sty = style(j, zm);
      if (!sty) continue;
      const Rq = getR(sty), b0 = Rq.p.length / 3, isGlass = sty.r === 'glass';
      for (const [ii, kk] of [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]]) {
        const p = G[ii][kk], n = Nn[ii][kk]; Rq.p.push(p[0], p[1], p[2]); Rq.n.push(n[0], n[1], n[2]);
        if (isGlass && g) { const yt = plin(top, p[2]), ry = plin(g.line, p[2]); Rq.t.push(clamp(0.5 + 0.2 * p[0] + 0.07 * p[2], 0.04, 0.96), clamp((p[1] - yt) / Math.max(0.05, ry - yt), 0.02, 0.98)); } else Rq.t.push(0.5, 0.5);
      }
      Rq.i.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
    }
  }
  for (const e of groups.values()) flush(e.R, e.sty);
  // end caps
  const cap = (i, nz, sty) => {
    if (!sty) return; const row = G[i]; let cy = 0; for (const p of row) cy += p[1]; cy /= M;
    const Rc = { p: [0, cy, zz[i]], n: [0, 0, nz], t: [0.5, 0.5], i: [] };
    for (const p of row) { Rc.p.push(p[0], p[1], p[2]); Rc.n.push(0, 0, nz); Rc.t.push(0.5, 0.5); }
    for (let k = 0; k < M - 1; k++) triOut(Rc, 0, 1 + k, 2 + k, 0, 0, nz);
    triOut(Rc, 0, M, 1, 0, 0, nz);
    b.put(Rc, sty);
  };
  cap(0, 1, d.capF === undefined ? BODY : d.capF); cap(N - 1, -1, d.capR === undefined ? BODY : d.capR);
  // wheel-well liners
  if (d.liners !== false) for (const a of arches) for (const s of [1, -1]) {
    const sill = plin(bot, a.z), t0 = Math.asin(clamp((sill - a.y) / a.r, -1, 1)), n = 6, depth = a.depth ?? 0.34;
    const A = [], B = [];
    for (let k = 0; k <= n; k++) { const t = t0 + (Math.PI - 2 * t0) * k / n, z = a.z - a.r * Math.cos(t), y = a.y + a.r * Math.sin(t), x = plan(z) - 0.068; A.push([x * s, y + 0.004, z]); B.push([(x - depth) * s, y + 0.004, z]); }
    b.put(rawLoft([A, B], { out: [0, -1, 0] }), { c: 0x0b0b0c, r: 'matte', dust: 0.4 });
    const Rw = { p: [], n: [], t: [], i: [] }; for (const q of B) { Rw.p.push(q[0], q[1], q[2]); Rw.n.push(s, 0, 0); Rw.t.push(0.5, 0.5); }
    for (let k = 1; k < n; k++) triOut(Rw, 0, k, k + 1, s, 0, 0);
    b.put(Rw, { c: 0x0b0b0c, r: 'matte', dust: 0.4 });
  }
  // --- surface helpers ---
  const find = z => { let i = 0; while (i < N - 2 && zz[i + 1] > z) i++; return i; };
  const tmp = [0, 0, 0, 0, 0, 0];
  /** Point + normal on the skin at (z, s) for side (+1 = +X). s = ring parameter 0..10 (0 sill lip, 5 shoulder, 10 center line). */
  const pt = (z, s, side = 1, off = 0) => {
    const i = find(z), t = clamp((zz[i] - z) / (zz[i] - zz[i + 1]), 0, 1), j = Math.min(H - 2, Math.floor(s)), f = s - j;
    const k0 = side > 0 ? j : M - 1 - j, k1 = side > 0 ? j + 1 : M - 2 - j;
    for (let c = 0; c < 3; c++) {
      tmp[c] = lerp(lerp(G[i][k0][c], G[i][k1][c], f), lerp(G[i + 1][k0][c], G[i + 1][k1][c], f), t);
      tmp[3 + c] = lerp(lerp(Nn[i][k0][c], Nn[i][k1][c], f), lerp(Nn[i + 1][k0][c], Nn[i + 1][k1][c], f), t);
    }
    const l = Math.hypot(tmp[3], tmp[4], tmp[5]) || 1;
    return [tmp[0] + tmp[3] / l * off, tmp[1] + tmp[4] / l * off, tmp[2] + tmp[5] / l * off, tmp[3] / l, tmp[4] / l, tmp[5] / l];
  };
  /**
   * Decal patch that hugs the skin between z0..z1 (z0 > z1) and s0..s1 (s0 < s1). o: { c, r, side (+1/-1/0 = both), off, uAlong:'z'|'s', flipU, flipV }
   * Default UV: u from front to rear, v from s0 (bottom) to s1 (top).
   */
  const patch = (z0, z1, s0, s1, o = {}) => {
    const zl = [z0]; for (const z of zz) if (z < z0 - 1e-4 && z > z1 + 1e-4) zl.push(z); zl.push(z1);
    const sl = [s0]; for (let j = Math.ceil(s0 + 1e-4); j < s1 - 1e-4; j++) sl.push(j); sl.push(s1);
    const off = o.off ?? 0.005;
    for (const side of (o.side ? [o.side] : [1, -1])) {
      const rings = zl.map(z => sl.map(s => pt(z, s, side, off)));
      const Rp = { p: [], n: [], t: [], i: [] }, m = sl.length;
      rings.forEach((rg, a) => rg.forEach((q, c) => {
        Rp.p.push(q[0], q[1], q[2]); Rp.n.push(q[3], q[4], q[5]);
        let u = (z0 - zl[a]) / (z0 - z1), v = (sl[c] - s0) / (s1 - s0);
        if (side < 0 && !o.noMirror) u = 1 - u;
        if (o.uAlong === 's') { const t2 = u; u = v; v = t2; }
        if (o.flipU) u = 1 - u; if (o.flipV) v = 1 - v; Rp.t.push(u, v);
      }));
      for (let a = 0; a < zl.length - 1; a++) for (let c = 0; c < m - 1; c++) {
        const i0 = a * m + c, i1 = (a + 1) * m + c, i2 = (a + 1) * m + c + 1, i3 = a * m + c + 1;
        if (side > 0) Rp.i.push(i0, i1, i2, i0, i2, i3); else Rp.i.push(i0, i2, i1, i0, i3, i2);
      }
      b.put(Rp, o);
    }
  };
  /** Thin dark seam line at z from s0 to s1. */
  const seam = (z, s0 = 1, s1 = 5.2, o = {}) => patch(z + (o.w ?? 0.009) / 2, z - (o.w ?? 0.009) / 2, s0, s1, { c: 0x0a0a0b, r: 'matte', off: 0.003, dust: 0.3, ...o });
  /** Flat decal on an end cap ('F' or 'R'). */
  const capDecal = (end, x, y, w, h, o = {}) => b.decal(end === 'F' ? '+z' : '-z', x, y, end === 'F' ? zF + (o.off ?? 0.005) : zR - (o.off ?? 0.005), w, h, o);
  return { pt, patch, seam, capDecal, plan, zF, zR, stations: zz, botOf, topOf: z => plin(top, z), ring };
}
