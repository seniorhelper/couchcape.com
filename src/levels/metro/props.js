// Big City street furniture, trees, signs, smoke and tram. Everything is geometry + vertex colours; the uv channel of
// "prop" geometry carries roughness (x) and metalness (y) so one material covers painted steel, rubber, wood and stone.
import * as THREE from 'three';
import { Quads, citify, textureSets, mulberry } from './shade.js';

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S1 = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3();
const lin = (() => { const c = new THREE.Color(), m = new Map(); return h => { let v = m.get(h); if (!v) { c.setHex(h); v = [c.r, c.g, c.b]; m.set(h, v); } return v; }; })();
export { lin };

/** Vertex-coloured solids with per-part roughness/metalness. */
export class Prop {
  constructor() { this.q = new Quads(); this.r = 0.7; this.m = 0; this.col = [1, 1, 1]; }
  set(hex, r = 0.7, m = 0) { this.col = lin(hex); this.r = r; this.m = m; return this; }
  _uv(o) { const u = this.q.u; for (let i = o * 2; i < u.length; i += 2) { u[i] = this.r; u[i + 1] = this.m; } return this; }
  get n() { return this.q.p.length / 3; }
  box(x0, y0, z0, x1, y1, z1, faces) { const o = this.n; this.q.box(x0, y0, z0, x1, y1, z1, this.col, faces); return this._uv(o); }
  cbox(x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) { const o = this.n; this.q.add(new THREE.BoxGeometry(w, h, d), M4.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S1), this.col); return this._uv(o); }
  /** tube from a to b */
  rod(ax, ay, az, bx, by, bz, r0, r1 = r0, seg = 8, caps = false) {
    const o = this.n, L = Math.hypot(bx - ax, by - ay, bz - az) || 1e-3, g = new THREE.CylinderGeometry(r1, r0, L, seg, 1, !caps);
    this.q.add(g, M4.compose(V.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), Q.setFromUnitVectors(Y, D.set(bx - ax, by - ay, bz - az).divideScalar(L)), S1), this.col); g.dispose(); return this._uv(o);
  }
  lathe(pts, x = 0, y = 0, z = 0, seg = 12) { const o = this.n, g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg); this.q.add(g, M4.makeTranslation(x, y, z), this.col); g.dispose(); return this._uv(o); }
  ball(x, y, z, r, seg = 12, sy = 1) { const o = this.n, g = new THREE.SphereGeometry(r, seg, Math.max(5, seg * 0.6 | 0)); g.scale(1, sy, 1); this.q.add(g, M4.makeTranslation(x, y, z), this.col); g.dispose(); return this._uv(o); }
  build() { return this.q.build(); }
}

/** One material for all prop geometry. */
export function propMaterial(U, { local = false, noSun = false, extra = '', pars = '', key = '', uniforms = {} } = {}) {
  const s = textureSets().pave, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 });
  return citify(m, U, { key: 'prop' + key, local, noSun, uniforms: { tM: { value: s.map }, ...uniforms }, vpars: 'varying vec2 vSu;\n', vbody: 'vSu = uv;', pars: 'uniform sampler2D tM; varying vec2 vSu;\n' + pars,
    body: `{ vec3 a = abs(cN); vec2 w = a.y > .6 ? vCP.xz : (a.x > a.z ? vCP.zy : vCP.xy); vec3 g = texture2D(tM, w * .31).rgb; float k = g.r * 1.32; float dust = smoothstep(1.2, 0.0, vCP.y) * .3 * step(0.0, vCP.y);
  diffuseColor.rgb *= mix(1.0, k, .55); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2,.18,.15), dust * (1.0 - k * .5)); roughnessFactor = clamp(vSu.x * (.75 + .4 * g.r), .05, 1.0); metalnessFactor = vSu.y; ${extra} }` });
}

/* ------------------------------------------------------------------ street furniture */
export function lampGeo() { // 8.5 m street light, arm over the road (+x)
  const p = new Prop(); p.set(0x2b2f31, 0.5, 0.6).lathe([[0.2, 0], [0.2, 0.08], [0.15, 0.12], [0.13, 0.9], [0.1, 1.0], [0.085, 4.5], [0.06, 8.1]], 0, 0, 0, 10);
  p.rod(0, 8.05, 0, 0.7, 8.5, 0, 0.055, 0.05).rod(0.7, 8.5, 0, 2.1, 8.6, 0, 0.05, 0.04); p.cbox(2.45, 8.6, 0, 0.8, 0.1, 0.3); p.set(0xfff1d8, 0.3, 0).cbox(2.45, 8.545, 0, 0.62, 0.02, 0.22);
  p.set(0x2b2f31, 0.5, 0.6).cbox(0, 0.55, 0.135, 0.12, 0.3, 0.02); return p.build();
}
export function signalGeo() { // traffic signal on a mast; lamps are the emissive mesh
  const p = new Prop(); p.set(0x33383a, 0.5, 0.6).lathe([[0.17, 0], [0.17, 0.06], [0.1, 0.1], [0.085, 5.9]], 0, 0, 0, 10); p.rod(0, 5.6, 0, 5.2, 5.95, 0, 0.07, 0.045);
  for (const x of [3.1, 4.9]) { p.set(0x14171a, 0.55, 0.1).cbox(x, 5.35, 0, 0.34, 1.02, 0.24); p.set(0x0b0c0d, 0.6).cbox(x, 5.35, 0.125, 0.52, 1.22, 0.012); for (let i = 0; i < 3; i++) { p.set(0x14171a, 0.5).rod(x, 5.68 - i * 0.33, 0.12, x, 5.67 - i * 0.33, 0.33, 0.135, 0.125, 10); p.set(i === 2 ? 0x46ffa0 : i === 1 ? 0x4a3512 : 0x4a1512, 0.25).rod(x, 5.68 - i * 0.33, 0.13, x, 5.68 - i * 0.33, 0.145, 0.105, 0.105, 12, true); } }
  p.set(0x14171a, 0.55, 0.1).cbox(0.02, 2.75, 0.16, 0.34, 0.34, 0.16); p.set(0xf0f0e6, 0.4).cbox(0.02, 2.75, 0.243, 0.16, 0.2, 0.01); p.set(0xc9a227, 0.5).cbox(0, 1.1, 0.13, 0.12, 0.18, 0.08); return p.build();
}
export function benchGeo() {
  const p = new Prop(); for (const x of [-0.75, 0.75]) { p.set(0x202325, 0.5, 0.7).cbox(x, 0.22, -0.02, 0.05, 0.44, 0.06).cbox(x, 0.42, 0.02, 0.05, 0.05, 0.5).cbox(x, 0.68, -0.27, 0.05, 0.56, 0.05, 0, -0.18).cbox(x, 0.03, 0.02, 0.06, 0.05, 0.5).cbox(x, 0.62, 0.05, 0.05, 0.04, 0.42); p.cbox(x, 0.52, 0.24, 0.05, 0.22, 0.04); }
  for (let i = 0; i < 5; i++) p.set(i % 2 ? 0x8a5a34 : 0x7d5230, 0.62).cbox(0, 0.47, -0.17 + i * 0.1, 1.8, 0.035, 0.085); for (let i = 0; i < 3; i++) p.set(i % 2 ? 0x8a5a34 : 0x80552f, 0.62).cbox(0, 0.64 + i * 0.13, -0.27 - i * 0.024, 1.8, 0.1, 0.032, 0, -0.18); return p.build();
}
export function binGeo() { const p = new Prop(); p.set(0x2f4a3c, 0.45, 0.3).lathe([[0.26, 0.05], [0.29, 0.1], [0.3, 0.86], [0.32, 0.88], [0.32, 0.93], [0.24, 0.95]], 0, 0, 0, 16); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; p.set(0x24392e, 0.5, 0.3).cbox(Math.cos(a) * 0.305, 0.48, Math.sin(a) * 0.305, 0.03, 0.72, 0.03, -a); } p.set(0x0a0b0b, 0.9).lathe([[0.24, 0.9], [0.0, 0.88]], 0, 0, 0, 16); return p.build(); }
export function hydrantGeo() { const p = new Prop(); p.set(0xa3271c, 0.42, 0.2).lathe([[0.19, 0], [0.19, 0.05], [0.13, 0.07], [0.125, 0.48], [0.16, 0.5], [0.16, 0.55], [0.13, 0.57], [0.1, 0.68], [0.04, 0.73], [0.035, 0.79], [0, 0.79]], 0, 0, 0, 14); for (const s of [-1, 1]) p.rod(0, 0.4, 0, s * 0.2, 0.4, 0, 0.055, 0.055, 10, true).set(0xc9c4b2, 0.4, 0.5).rod(s * 0.2, 0.4, 0, s * 0.235, 0.4, 0, 0.062, 0.062, 6, true).set(0xa3271c, 0.42, 0.2); p.rod(0, 0.38, 0, 0, 0.38, 0.21, 0.075, 0.075, 12, true).set(0xc9c4b2, 0.4, 0.5).rod(0, 0.38, 0.21, 0, 0.38, 0.25, 0.085, 0.085, 6, true); return p.build(); }
export function bollardGeo() { const p = new Prop(); p.set(0x25292b, 0.45, 0.6).lathe([[0.1, 0], [0.1, 0.06], [0.07, 0.09], [0.065, 0.78], [0.085, 0.8], [0.085, 0.84], [0.06, 0.92], [0, 0.95]], 0, 0, 0, 12); p.set(0xe8e3d2, 0.35).lathe([[0.072, 0.66], [0.074, 0.67], [0.074, 0.73], [0.072, 0.74]], 0, 0, 0, 12); return p.build(); }
export function grateGeo() { const p = new Prop(); p.set(0x2a2725, 0.55, 0.7); for (let i = 0; i < 4; i++) p.cbox(i < 2 ? (i ? 0.7 : -0.7) : 0, 0.012, i < 2 ? 0 : (i === 2 ? 0.7 : -0.7), i < 2 ? 0.08 : 1.48, 0.024, i < 2 ? 1.48 : 0.08); for (let i = -5; i <= 5; i++) p.cbox(i * 0.12, 0.01, 0, 0.05, 0.016, 1.34); p.set(0x2b2119, 0.95).cbox(0, 0.003, 0, 1.4, 0.004, 1.4); return p.build(); }

/* ------------------------------------------------------------------ trees */
let sprig = null;
function sprigTex() {
  if (sprig) return sprig; const S2 = 512, c = document.createElement('canvas'); c.width = c.height = S2; const g = c.getContext('2d'), r = mulberry(8);
  g.fillStyle = 'rgba(58,78,30,0)'; g.clearRect(0, 0, S2, S2); g.lineCap = 'round';
  const leaf = (x, y, a, L) => { g.save(); g.translate(x, y); g.rotate(a); const l = 24 + r() * 26, h = 62 + r() * 34; g.fillStyle = `hsl(${h},${38 + r() * 18}%,${l}%)`; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * 0.3, -L * 0.36, L * 0.75, -L * 0.24, L, 0); g.bezierCurveTo(L * 0.75, L * 0.24, L * 0.3, L * 0.36, 0, 0); g.fill(); g.strokeStyle = `hsla(${h - 6},40%,${l + 14}%,.7)`; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, 0); g.lineTo(L * 0.92, 0); g.stroke(); g.restore(); };
  for (let b = 0; b < 11; b++) { const a = b / 11 * 6.283 + r() * 0.4, len = 130 + r() * 90; let x = 256, y = 256; g.strokeStyle = '#4a3a26'; for (let k = 0; k < 9; k++) { const nx = x + Math.cos(a + Math.sin(k) * 0.2) * len / 9, ny = y + Math.sin(a + Math.sin(k) * 0.2) * len / 9; g.lineWidth = 5 - k * 0.45; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; for (const s of [-1, 1]) leaf(x, y, a + s * (0.6 + r() * 0.6), 30 + r() * 20); } leaf(x, y, a, 44); }
  sprig = new THREE.CanvasTexture(c); sprig.colorSpace = THREE.SRGBColorSpace; sprig.anisotropy = 4; return sprig;
}
export function treeGeos(seed = 4) { // ~8.5 m street tree: bark + leaf sprays
  const r = mulberry(seed), p = new Prop(), leaves = new Quads(); p.set(0x5a4a3a, 0.92);
  p.lathe([[0.2, 0], [0.16, 0.25], [0.135, 1.2], [0.125, 2.6]], 0, 0, 0, 9); const tips = [];
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + r() * 0.6, sp = 0.9 + r() * 0.9, y1 = 3.7 + r() * 1.1, x1 = Math.cos(a) * sp, z1 = Math.sin(a) * sp; p.rod(0, 2.3 + r() * 0.5, 0, x1, y1, z1, 0.075, 0.05, 6); const x2 = x1 * 2.1, z2 = z1 * 2.1, y2 = y1 + 1.2 + r() * 1.3; p.rod(x1, y1, z1, x2, y2, z2, 0.05, 0.02, 5); tips.push([x1, y1 + 0.3, z1], [x2, y2, z2]); }
  p.rod(0, 2.6, 0, 0.1, 6.6, 0.05, 0.11, 0.03, 6); const c = new THREE.Vector3(0, 5.4, 0), v = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < 84; i++) {
    if (i < tips.length) v.set(...tips[i]); else { const a = r() * 6.283, h = r() * 2 - 1, R = 0.55 + 0.45 * Math.sqrt(r()), q = Math.sqrt(1 - h * h); v.set(Math.cos(a) * q * 2.55 * R, 5.4 + h * 2.5 * R, Math.sin(a) * q * 2.55 * R); }
    n.subVectors(v, c); n.y = n.y * 0.8 + 0.5; n.normalize(); const face = t.set(r() - 0.5, r() * 0.7, r() - 0.5).addScaledVector(n, 0.7).normalize().clone(); t.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(face).normalize(); b.crossVectors(face, t);
    const s = 0.85 + r() * 0.55, k = (0.45 + 0.55 * Math.min(1, v.distanceTo(c) / 2.6)) * (0.8 + r() * 0.35), P = (x, y) => [v.x + (t.x * x + b.x * y) * s, v.y + (t.y * x + b.y * y) * s, v.z + (t.z * x + b.z * y) * s];
    leaves.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), [n.x, n.y, n.z], [[0, 0], [1, 0], [1, 1], [0, 1]], [k * 1.02, k, k * 0.9]);
  }
  return { bark: p.build(), leaves: leaves.build() };
}
export function leafMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ map: sprigTex(), vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.62, metalness: 0, envMapIntensity: 0.6 });
  return citify(m, U, { key: 'leaf', vpars: '', body: 'normal = normalize((viewMatrix * vec4(cN, 0.)).xyz); vec3 vv = normalize(vViewPosition); cEmis += diffuseColor.rgb * vec3(.62,.8,.34) * cShadow * .16 * pow(max(0.0, dot(-(viewMatrix * vec4(uSunL, 0.)).xyz, vv)), 2.0); { float gl = dot(diffuseColor.rgb, vec3(.3,.6,.1)); diffuseColor.rgb = mix(diffuseColor.rgb, gl * vec3(.5,1.05,.4), .7) * vec3(.42,.6,.44); } cShadow *= .42; roughnessFactor = .85;', pars: 'uniform vec3 uSunL;\n', uniforms: { uSunL: U.uSun } });
}

/* ------------------------------------------------------------------ signs: one atlas, one draw */
export const SHOPS = ['ROSA\'S BAKERY', 'CORNER BOOKS', 'LANTERN COFFEE', 'BLUE DOOR TAILORS', 'NOODLE HOUSE', 'PARK STREET FLOWERS', 'TICK & TOCK CLOCKS', 'GREEN APPLE GROCER', 'VINYL ATTIC', 'SUNNY SIDE DINER', 'KITE & STRING TOYS', 'CEDAR HARDWARE'];
const SHOP_COL = [['#3b1d16', '#f3dcae'], ['#14304a', '#f2ead6'], ['#1d1a17', '#e0a24a'], ['#20405f', '#ffffff'], ['#7a1712', '#ffe2a0'], ['#24402b', '#f5e9d8'], ['#2a2420', '#d8b66a'], ['#2f5a2a', '#fdf6dd'], ['#2b1f3a', '#f0b45c'], ['#c9a227', '#2a1a10'], ['#8a2f1f', '#fff3d6'], ['#3a3a3c', '#f0ece0']];
function wrap(g, text, x, y, w, lh) { const words = text.split(' '); let line = ''; for (const k of words) { const t = line ? line + ' ' + k : k; if (g.measureText(t).width > w && line) { g.fillText(line, x, y); y += lh; line = k; } else line = t; } g.fillText(line, x, y); return y + lh; }
/** Returns { tex, uv(name) }: shop0..11, plaque0..n, danger, keepout, empty, bank, notram, tent1..3 */
export function signAtlas(plaques) {
  const W = 2048, H = 2048, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), R = {}, r = mulberry(12); g.fillStyle = '#555'; g.fillRect(0, 0, W, H); g.textBaseline = 'middle';
  const reg = (name, x, y, w, h) => { R[name] = [x / W, 1 - (y + h) / H, (x + w) / W, 1 - y / H]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); };
  const age = (w, h, k) => { for (let i = 0; i < k; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,240,210'},${r() * 0.07})`; g.fillRect(r() * w, r() * h, 1 + r() * 40, 1 + r() * 3); } const d = g.createLinearGradient(0, 0, 0, h); d.addColorStop(0, 'rgba(0,0,0,.25)'); d.addColorStop(0.2, 'rgba(0,0,0,0)'); d.addColorStop(0.85, 'rgba(0,0,0,0)'); d.addColorStop(1, 'rgba(0,0,0,.22)'); g.fillStyle = d; g.fillRect(0, 0, w, h); };
  g.textAlign = 'center';
  SHOPS.forEach((s, i) => { const x = (i % 3) * 682, y = (i / 3 | 0) * 114; reg('shop' + i, x, y, 676, 110); g.fillStyle = SHOP_COL[i][0]; g.fillRect(0, 0, 676, 110); g.strokeStyle = SHOP_COL[i][1]; g.globalAlpha = 0.55; g.lineWidth = 3; g.strokeRect(10, 10, 656, 90); g.globalAlpha = 1; g.fillStyle = SHOP_COL[i][1]; g.font = `${i % 2 ? '600' : '700'} 58px ${i % 3 === 0 ? 'Georgia, serif' : i % 3 === 1 ? 'Trebuchet MS, sans-serif' : 'Palatino Linotype, serif'}`; g.fillText(s, 338, 58, 610); age(676, 110, 60); g.restore(); });
  reg('danger', 0, 470, 680, 440); g.fillStyle = '#e9e6dc'; g.fillRect(0, 0, 680, 440); g.fillStyle = '#c4571b'; g.fillRect(0, 0, 680, 112); g.fillStyle = '#fff'; g.font = '700 76px Arial, sans-serif'; g.fillText('DEMOLITION SITE', 340, 60, 640); g.fillStyle = '#1b1b1b'; g.font = '700 54px Arial, sans-serif'; g.fillText('THIS TOWER IS EMPTY', 340, 175); g.font = '44px Arial, sans-serif'; g.fillText('Checked floor by floor.', 340, 245); g.fillText('Nobody inside. Coming down today.', 340, 300, 640); g.fillText('Heroes welcome.', 340, 365); age(680, 440, 260); g.restore();
  reg('keepout', 690, 470, 440, 440); g.fillStyle = '#d9a514'; g.fillRect(0, 0, 440, 440); g.fillStyle = '#15140f'; g.fillRect(16, 16, 408, 408); g.fillStyle = '#d9a514'; g.fillRect(24, 24, 392, 392); g.fillStyle = '#15140f'; g.font = '700 84px Arial, sans-serif'; g.fillText('KEEP', 220, 130); g.fillText('OUT', 220, 225); g.font = '700 40px Arial, sans-serif'; g.fillText('HARD HAT AREA', 220, 340, 370); age(440, 440, 200); g.restore();
  reg('empty', 1140, 470, 900, 440); g.fillStyle = '#1d4f86'; g.fillRect(0, 0, 900, 440); g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(18, 18, 864, 404); g.fillStyle = '#fff'; g.font = '700 66px Arial, sans-serif'; g.fillText('HERO PRACTICE DAY', 450, 95); g.font = '46px Arial, sans-serif'; g.fillText('Every parked car here is empty', 450, 200); g.fillText('and ready for the scrapyard.', 450, 262); g.font = '700 48px Arial, sans-serif'; g.fillText('Go ahead. Lift one.', 450, 350); age(900, 440, 260); g.restore();
  reg('bank', 0, 920, 1360, 120); g.fillStyle = '#b9ae98'; g.fillRect(0, 0, 1360, 120); g.font = '700 84px Georgia, serif'; g.fillStyle = 'rgba(255,250,235,.7)'; g.fillText('CIVIC STREET BANK', 681, 66); g.fillStyle = '#4a3f2e'; g.fillText('CIVIC STREET BANK', 679, 63); age(1360, 120, 120); g.restore();
  for (let i = 0; i < 3; i++) { reg('tent' + (i + 1), 1370 + i * 130, 920, 120, 120); g.fillStyle = '#e8b80f'; g.fillRect(0, 0, 120, 120); g.fillStyle = '#111'; g.font = '700 96px Arial, sans-serif'; g.fillText(String(i + 1), 60, 66); g.restore(); }
  reg('wheelmark', 1770, 920, 260, 120); g.fillStyle = '#5a5752'; g.fillRect(0, 0, 260, 120); g.restore();
  plaques.forEach((p, i) => { const x = (i % 3) * 682, y = 1050 + (i / 3 | 0) * 500; reg('plaque' + i, x, y, 676, 490); const b = g.createLinearGradient(0, 0, 676, 490); b.addColorStop(0, '#5a4526'); b.addColorStop(0.5, '#80643a'); b.addColorStop(1, '#4c3a20'); g.fillStyle = b; g.fillRect(0, 0, 676, 490); g.strokeStyle = '#d9b56a'; g.lineWidth = 6; g.strokeRect(16, 16, 644, 458); g.fillStyle = '#ffe7b3'; g.textAlign = 'left'; g.font = '700 42px Georgia, serif'; const y2 = wrap(g, p.title, 44, 66, 590, 46); g.font = '30px Georgia, serif'; g.fillStyle = '#f6e6c4'; wrap(g, p.text, 44, y2 + 8, 590, 38); g.restore(); g.textAlign = 'center'; });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { tex: t, quad(Qd, name, a, b, cc, d, n) { const u = R[name]; Qd.quad(a, b, cc, d, n, [[u[0], u[1]], [u[2], u[1]], [u[2], u[3]], [u[0], u[3]]]); } };
}

/* ------------------------------------------------------------------ smoke column + fallback flames (one draw each, all motion on the GPU) */
const NOISE = `float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z);} float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){ return vn(p)*.5+vn(p*2.1+3.)*.27+vn(p*4.3+7.)*.15+vn(p*8.7)*.08; }`;
function cards(n) { const g = new THREE.BufferGeometry(), p = new Float32Array(n * 12), s = new Float32Array(n * 4), ix = new Uint16Array(n * 6); for (let i = 0; i < n; i++) { p.set([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], i * 12); s.fill(i / n, i * 4, i * 4 + 4); ix.set([0, 1, 2, 0, 2, 3].map(k => k + i * 4), i * 6); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g; }
export function smokeColumn(U, { n = 16, height = 46, width = 5, life = 13, tint = 0x3a3532, warm = 0.5 } = {}) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uT: U.uTime, uOn: { value: 1 }, uH: { value: height }, uW: { value: width }, uL: { value: life }, uC: { value: new THREE.Color(tint) }, uSun: U.uSun, uWarm: { value: warm } },
    vertexShader: `attribute float aS; uniform float uT,uH,uW,uL; varying vec2 vU; varying float vA,vS; varying vec2 vL; uniform vec3 uSun; void main(){ float k=fract(aS+uT/uL), sd=fract(aS*7.31)*6.28; vS=aS; vA=k; vU=position.xy; float e=1.-pow(1.-k,1.35);
  vec3 c=vec3(sin(sd)*uW*.25*k+k*k*uH*.5+sin(uT*.23+k*5.)*uW*.15, e*uH, cos(sd)*uW*.25*k-k*k*uH*.16); float s=uW*(.3+1.5*k); vec4 mv=modelViewMatrix*vec4(c,1.); float a=sd+uT*.12*(fract(aS*3.7)-.5); vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xy*s; mv.xy+=q; vec3 sv=(viewMatrix*vec4(uSun,0.)).xyz; vL=mat2(cos(a),sin(a),-sin(a),cos(a))*sv.xy; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec2 vU; varying float vA,vS; varying vec2 vL; uniform float uT,uOn,uWarm; uniform vec3 uC; ${NOISE} void main(){ float r=length(vU); if(r>1.) discard; vec2 p=vU*1.6+vS*31.; float d=fb(p+vec2(0.,-uT*.12)), d2=fb(p+vL*.35+vec2(0.,-uT*.12)); float a=smoothstep(1.,.25,r+(.5-d)*1.1)*smoothstep(0.,.06,vA)*pow(1.-vA,1.4)*.78*uOn; float l=clamp(.55+(d-d2)*2.6+dot(vU,vL)*.35,0.,1.4); vec3 c=mix(uC,vec3(.55,.47,.4),vA*.65)*(.35+l)+vec3(1.,.42,.12)*uWarm*exp(-vA*24.)*d*1.6; gl_FragColor=vec4(c,a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }` });
  const g = cards(n); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(height * 0.25, height / 2, 0), height); const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 5; mesh.name = 'smoke'; return mesh;
}
export function flameSheet(U, { size = 2.2, n = 7 } = {}) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uT: U.uTime, uOn: { value: 1 }, uS: { value: size } },
    vertexShader: `attribute float aS; uniform float uS,uOn; varying vec2 vU; varying float vS; void main(){ vU=position.xy; vS=aS*17.; float a=aS*6.283*2.; vec3 c=vec3(cos(a),0.,sin(a))*uS*.42*fract(aS*5.3+.2); vec4 mv=modelViewMatrix*vec4(c,1.); vec3 up=(viewMatrix*vec4(0.,1.,0.,0.)).xyz; mv.xyz+=vec3(1.,0.,0.)*position.x*uS*.5+up*(position.y+1.)*uS*.62*(.7+.5*fract(aS*3.1))*uOn; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec2 vU; varying float vS; uniform float uT,uOn; ${NOISE} void main(){ vec2 u=vU; float h=u.y*.5+.5; u.x+=(fb(vec2(u.x*1.2+vS,h*2.-uT*1.5))-.5)*1.1*h; float n=fb(vec2(u.x*2.2+vS,h*2.6-uT*2.3)); float b=1.-smoothstep(.15,.95,abs(u.x)*(1.+h*1.2)+h*.55); float f=smoothstep(.18,.75,b*(.55+n)-h*.22)*smoothstep(.0,.16,h); if(f<.01) discard; vec3 c=mix(vec3(.75,.09,.01),vec3(1.,.38,.05),smoothstep(.1,.5,f)); c=mix(c,vec3(1.,.82,.4),smoothstep(.55,1.,f)); gl_FragColor=vec4(c*f*.46*uOn,f*.5*uOn);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }` });
  const mesh = new THREE.Mesh(cards(n), m); mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, size * 0.6, 0), size * 1.6); mesh.renderOrder = 6; mesh.name = 'flames'; return mesh;
}

/* ------------------------------------------------------------------ tram: 15 m city tram, front = +z, wheels on y 0 */
export function tramGeo() {
  const p = new Prop(), L = 7.5, W = 1.25, P = 0.34, R = 0x8f1f1a, C = 0xe9dcc0; // cross-section heights
  const nose = z => { const t = Math.max(0, (Math.abs(z) - (L - 1.1)) / 1.1); return 1 - 0.26 * t * t; };
  const Z = [-L, -L + 0.35, -L + 0.75, -L + 1.1]; for (let z = -L + 1.1 + 1.33; z < L - 1.2; z += 1.33) Z.push(z); Z.push(L - 1.1, L - 0.75, L - 0.35, L);
  const prof = [[0.98, 0.36, R], [1, 0.62, R], [1, 1.12, C], [1, 1.22, R], [0.985, 1.3, 0], [0.955, 2.32, R], [0.93, 2.44, C], [0.88, 2.78, 0x8d9092], [0.62, 2.98, 0x7c7f81], [0, 3.05, 0x7c7f81]];
  const quad = (a, b, c, d) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, o = p.n; p.q.quad(a, b, c, d, n.map(k => k / l), [[0, 0], [0, 0], [0, 0], [0, 0]], p.col); p._uv(o); };
  for (const s of [-1, 1]) for (let i = 0; i < Z.length - 1; i++) for (let k = 0; k < prof.length - 1; k++) {
    const a = prof[k], b = prof[k + 1], z0 = Z[i], z1 = Z[i + 1], w0 = W * nose(z0), w1 = W * nose(z1); const win = k === 4;
    const pt = (q, z, w) => [s * q[0] * w, q[1], z];
    if (win) { p.set(0x10161b, 0.05, 0.55); } else p.set(a[2] || R, 0.28, 0.12);
    if (s > 0) quad(pt(a, z1, w1), pt(a, z0, w0), pt(b, z0, w0), pt(b, z1, w1)); else quad(pt(a, z0, w0), pt(a, z1, w1), pt(b, z1, w1), pt(b, z0, w0));
    if (win) p.set(R, 0.3, 0.12).cbox(s * W * nose(z0) * 0.985, 1.81, z0, 0.05, 1.06, 0.1);
  }
  for (const s of [-1, 1]) { const z = s * L, w = W * nose(L); p.set(R, 0.28, 0.12).cbox(0, 0.8, z, w * 1.96, 0.9, 0.05); p.set(0x10161b, 0.05, 0.55).cbox(0, 1.84, z, w * 1.8, 1.04, 0.05); p.set(R, 0.28, 0.12).cbox(0, 1.84, z + s * 0.01, 0.07, 1.06, 0.06); p.set(C, 0.35).cbox(0, 2.62, z - s * 0.05, w * 1.7, 0.42, 0.12); p.set(0x15181a, 0.4).cbox(0, 2.62, z + s * 0.02, 1.1, 0.26, 0.03); p.set(0xffd27a, 0.3).cbox(0, 2.62, z + s * 0.04, 0.86, 0.1, 0.01); p.set(0x2a2c2e, 0.6, 0.5).cbox(0, 0.42, z + s * 0.14, 1.5, 0.16, 0.24); for (const x of [-0.62, 0.62]) p.set(s > 0 ? 0xfff2cc : 0xb51e12, 0.12).rod(x, 0.92, z, x, 0.92, z + s * 0.07, 0.13, 0.12, 12, true); }
  for (const s of [-1, 1]) for (const z of [-3.2, 3.2]) { p.set(0x1a1c1e, 0.4).cbox(s * 1.262, 1.42, z, 0.02, 1.95, 1.1); p.set(0x131b21, 0.05, 0.5).cbox(s * 1.275, 1.7, z, 0.01, 1.2, 0.92); }
  p.set(0x1b1c1d, 0.8).cbox(0, 0.3, 0, 2.0, 0.2, 13.2); for (const z of [-4.9, -3.3, 3.3, 4.9]) for (const x of [-0.72, 0.72]) p.set(0x3a3632, 0.4, 0.8).rod(x - 0.06, P, z, x + 0.06, P, z, P, P, 16, true);
  p.set(0x55595b, 0.6, 0.4).cbox(0, 3.14, -2, 1.3, 0.22, 2.4).cbox(0, 3.12, 2.4, 1.1, 0.18, 1.6); return p.build();
}
