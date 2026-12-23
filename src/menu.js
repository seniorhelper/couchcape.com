// In-world menus: Settings, Hand Signs, Players (mute / block / report), Pause, Exit. Any list longer than ten rows turns into pages.
// Big gaze/pinch targets, world-locked in front of you, never head-locked, readable at arm's length.
// Also exports the drawing kit (glass panels, icons, hand glyphs) that travel.js and hud.js share.
import * as THREE from 'three';
import { bus, settings, saveSettings } from './core.js';
import { SFX } from './audio.js';

export const FONT = 'Inter, system-ui, sans-serif';
// ---------- drawing kit ----------
/** Rounded glass slab: soft gradient, lit top edge, accent glow. */
export function paintGlass(g, W, H, accent = '#7cf4ff', o = {}) {
  const p = o.pad ?? 10, r = Math.min(o.r ?? 34, (H - p * 2) / 2), x = p, y = p, w = W - p * 2, h = H - p * 2;
  g.save(); g.shadowColor = accent; g.shadowBlur = o.glow ?? 9; g.fillStyle = 'rgba(8,14,30,0.9)'; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.restore();
  g.save(); g.beginPath(); g.roundRect(x, y, w, h, r); g.clip();
  const b = g.createLinearGradient(0, y, 0, y + h); b.addColorStop(0, o.top || '#2b4273'); b.addColorStop(0.5, o.mid || '#182949'); b.addColorStop(1, o.bottom || '#0b1429'); g.globalAlpha = o.alpha ?? 0.96; g.fillStyle = b; g.fillRect(x, y, w, h); g.globalAlpha = 1;
  const c = g.createRadialGradient(x, y + h, 0, x, y + h, w * 0.7); c.addColorStop(0, accent); c.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = o.tint ?? 0.2; g.fillStyle = c; g.fillRect(x, y, w, h); g.globalAlpha = 1;
  const s = g.createLinearGradient(0, y, 0, y + h * 0.45); s.addColorStop(0, 'rgba(255,255,255,0.2)'); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.fillRect(x, y, w, h * 0.45); g.restore();
  g.lineWidth = o.line ?? 4; g.strokeStyle = accent; g.globalAlpha = 0.85; g.beginPath(); g.roundRect(x + 1, y + 1, w - 2, h - 2, r); g.stroke(); g.globalAlpha = 1;
}
/** Text that shrinks to fit. */
export function fitText(g, text, x, y, max, size, weight = 700) { let s = size; do { g.font = `${weight} ${s}px ${FONT}`; s -= 2; } while (s > 14 && g.measureText(text).width > max); g.fillText(text, x, y); return s; }
export function wrapText(g, text, x, y, max, lh, lines = 3) { let line = '', n = 1; for (const w of String(text).split(' ')) { const t = line ? line + ' ' + w : w; if (line && n < lines && g.measureText(t).width > max) { g.fillText(line, x, y); line = w; y += lh; n++; } else line = t; } g.fillText(line, x, y, max); return y; }

/** A small hand seen from the back. icon = { c:[thumb,index,middle,ring,pinky curl 0..1], pinch, rot (deg), two, mark } */
export function drawHand(g, x, y, s, icon, color = '#ffffff', accent = '#7cf4ff') {
  const one = flip => {
    g.save(); g.scale(flip ? -s : s, s); g.rotate((icon.rot || 0) * Math.PI / 180); g.lineCap = g.lineJoin = 'round'; g.fillStyle = g.strokeStyle = color;
    g.beginPath(); g.roundRect(-0.24, -0.08, 0.48, 0.5, 0.15); g.fill();
    const fx = [-0.175, -0.06, 0.06, 0.175], fl = [0.4, 0.46, 0.42, 0.32];
    for (let f = 0; f < 4; f++) {
      const c = icon.c[f + 1], l = fl[f] * (1 - 0.82 * c); g.lineWidth = 0.1;
      if (f === 0 && icon.pinch) { g.beginPath(); g.moveTo(fx[0], -0.04); g.quadraticCurveTo(-0.2, -0.34, -0.4, -0.27); g.stroke(); continue; }
      g.beginPath(); g.moveTo(fx[f], -0.04); g.lineTo(fx[f] * (1 + 0.12 * (1 - c)), -0.04 - l); g.stroke();
    }
    const k = icon.c[0]; g.lineWidth = 0.115; g.beginPath(); g.moveTo(-0.17, 0.24); if (icon.pinch) g.quadraticCurveTo(-0.42, 0.06, -0.41, -0.2); else g.lineTo(-0.44 + 0.36 * k, -0.02 + 0.1 * k); g.stroke();
    if (k > 0.5) { g.strokeStyle = 'rgba(10,18,36,0.55)'; g.lineWidth = 0.025; for (const fxk of [-0.115, 0, 0.115]) { g.beginPath(); g.moveTo(fxk, -0.1); g.lineTo(fxk, 0.02); g.stroke(); } }
    g.restore();
  };
  g.save(); g.translate(x, y);
  if (icon.two) { const s0 = s; s *= 0.72; g.save(); g.translate(-0.3 * s0, 0.05 * s0); one(true); g.restore(); g.save(); g.translate(0.3 * s0, 0.05 * s0); one(false); g.restore(); s = s0; } else one(false);
  g.scale(s, s); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = accent; g.lineWidth = 0.06;
  const arrow = (x0, y0, x1, y1) => { const a = Math.atan2(y1 - y0, x1 - x0); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.moveTo(x1 - 0.13 * Math.cos(a - 0.6), y1 - 0.13 * Math.sin(a - 0.6)); g.lineTo(x1, y1); g.lineTo(x1 - 0.13 * Math.cos(a + 0.6), y1 - 0.13 * Math.sin(a + 0.6)); g.stroke(); };
  const arc = (r, a0, a1, cy = 0) => { g.beginPath(); g.arc(0, cy, r, a0, a1); g.stroke(); };
  switch (icon.mark) {
    case 'watch': g.beginPath(); g.arc(0.55, -0.3, 0.13, 0, 7); g.stroke(); g.beginPath(); g.arc(0.55, -0.3, 0.04, 0, 7); g.fill(); break;
    case 'spark': for (let i = 0; i < 5; i++) { const a = -2.4 + i * 0.45; g.beginPath(); g.moveTo(-0.4 + Math.cos(a) * 0.14, -0.3 + Math.sin(a) * 0.14); g.lineTo(-0.4 + Math.cos(a) * 0.26, -0.3 + Math.sin(a) * 0.26); g.stroke(); } break;
    case 'tilt': arc(0.62, -2.5, -2.0); arc(0.62, -1.14, -0.64); arrow(0.42, 0.42, 0.6, 0.2); arrow(-0.42, 0.42, -0.6, 0.2); break;
    case 'stop': g.beginPath(); g.moveTo(0.42, -0.3); g.lineTo(0.42, 0); g.moveTo(0.56, -0.3); g.lineTo(0.56, 0); g.stroke(); break;
    case 'heart': g.fillStyle = '#ff5f95'; g.beginPath(); g.moveTo(0.42, 0.52); g.bezierCurveTo(0.14, 0.32, 0.26, 0.14, 0.42, 0.27); g.bezierCurveTo(0.58, 0.14, 0.7, 0.32, 0.42, 0.52); g.fill(); break;
    case 'ring': arc(0.6, -Math.PI / 2, 2.6); break;
    case 'fwd': arrow(0.5, 0.35, 0.5, -0.35); break;
    case 'down': arrow(0.52, -0.35, 0.52, 0.35); break;
    case 'side': arrow(-0.42, 0.56, 0.45, 0.56); break;
    case 'beam': g.beginPath(); g.moveTo(-0.2, -0.54); g.lineTo(-0.2, -0.8); g.stroke(); g.beginPath(); g.arc(-0.2, -0.84, 0.05, 0, 7); g.fill(); break;
    case 'ball': { const r = g.createRadialGradient(0, -0.62, 0.02, 0, -0.62, 0.24); r.addColorStop(0, '#fff'); r.addColorStop(0.4, '#ffc24a'); r.addColorStop(1, 'rgba(255,90,20,0)'); g.fillStyle = r; g.fillRect(-0.3, -0.9, 0.6, 0.56); break; }
    case 'arc': g.beginPath(); g.moveTo(0.3, -0.25); g.quadraticCurveTo(0.45, -0.6, 0.68, -0.3); g.stroke(); arrow(0.6, -0.42, 0.68, -0.28); break;
    case 'shield': arc(0.66, Math.PI + 0.35, -0.35, 0.2); break;
    case 'burst': for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(Math.cos(a) * 0.56, Math.sin(a) * 0.56); g.lineTo(Math.cos(a) * 0.7, Math.sin(a) * 0.7); g.stroke(); } break;
    case 'wave': g.beginPath(); for (let i = 0; i <= 20; i++) { const X = -0.5 + i * 0.05, Y = -0.62 + Math.sin(i * 0.95) * 0.06; i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke(); break;
  }
  g.restore();
}
/** Line icons, centred on x,y, about s pixels across. */
export function drawIcon(g, name, x, y, s, color = '#ffffff', accent = '#7cf4ff') {
  g.save(); g.translate(x, y); g.scale(s, s); g.lineCap = g.lineJoin = 'round'; g.lineWidth = 0.09; g.strokeStyle = g.fillStyle = color;
  const L = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); }, C = (cx, cy, r, fill, a0 = 0, a1 = 7) => { g.beginPath(); g.arc(cx, cy, r, a0, a1); fill ? g.fill() : g.stroke(); };
  switch (name) {
    case 'globe': C(0, 0, 0.42); g.beginPath(); g.ellipse(0, 0, 0.18, 0.42, 0, 0, 7); g.stroke(); L(-0.4, 0, 0.4, 0); break;
    case 'mask': g.beginPath(); g.moveTo(-0.46, -0.14); g.quadraticCurveTo(0, -0.32, 0.46, -0.14); g.quadraticCurveTo(0.42, 0.24, 0.16, 0.2); g.quadraticCurveTo(0, 0.02, -0.16, 0.2); g.quadraticCurveTo(-0.42, 0.24, -0.46, -0.14); g.fill(); g.fillStyle = '#12203c'; g.beginPath(); g.ellipse(-0.2, 0, 0.1, 0.06, 0.2, 0, 7); g.ellipse(0.2, 0, 0.1, 0.06, -0.2, 0, 7); g.fill(); break;
    case 'target': C(0, 0, 0.42); C(0, 0, 0.22); C(0, 0, 0.07, 1); break;
    case 'dice': g.beginPath(); g.roundRect(-0.38, -0.38, 0.76, 0.76, 0.16); g.stroke(); for (const [a, b] of [[-0.18, -0.18], [0.18, 0.18], [0, 0], [0.18, -0.18], [-0.18, 0.18]]) C(a, b, 0.065, 1); break;
    case 'gear': C(0, 0, 0.27); C(0, 0, 0.09, 1); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; L(Math.cos(a) * 0.3, Math.sin(a) * 0.3, Math.cos(a) * 0.42, Math.sin(a) * 0.42); } break;
    case 'people': C(-0.17, -0.16, 0.14); C(0.22, -0.1, 0.11); C(-0.17, 0.36, 0.27, 0, Math.PI, 0); C(0.24, 0.34, 0.2, 0, Math.PI * 1.15, 0); break;
    case 'pause': g.lineWidth = 0.16; L(-0.16, -0.28, -0.16, 0.28); L(0.16, -0.28, 0.16, 0.28); break;
    case 'play': g.beginPath(); g.moveTo(-0.2, -0.32); g.lineTo(0.34, 0); g.lineTo(-0.2, 0.32); g.closePath(); g.fill(); g.stroke(); break;
    case 'school': g.beginPath(); g.moveTo(-0.46, -0.1); g.lineTo(0, -0.32); g.lineTo(0.46, -0.1); g.lineTo(0, 0.12); g.closePath(); g.stroke(); L(-0.26, 0.04, -0.26, 0.24, 0, 0.36, 0.26, 0.24, 0.26, 0.04); L(0.46, -0.1, 0.46, 0.22); break;
    case 'hand': g.restore(); drawHand(g, x, y + s * 0.06, s * 0.85, { c: [0, 0, 0, 0, 0], rot: 0 }, color, accent); return;
    case 'exit': L(0.06, -0.38, -0.34, -0.38, -0.34, 0.38, 0.06, 0.38); L(-0.08, 0, 0.42, 0); L(0.26, -0.16, 0.42, 0, 0.26, 0.16); break;
    case 'recenter': C(0, 0, 0.26); C(0, 0, 0.06, 1); L(0, -0.44, 0, -0.26); L(0, 0.44, 0, 0.26); L(-0.44, 0, -0.26, 0); L(0.44, 0, 0.26, 0); break;
    case 'lock': g.beginPath(); g.roundRect(-0.28, -0.04, 0.56, 0.44, 0.09); g.fill(); g.beginPath(); g.arc(0, -0.06, 0.18, Math.PI, 0); g.stroke(); break;
    case 'check': g.lineWidth = 0.13; L(-0.3, 0.02, -0.08, 0.24, 0.32, -0.24); break;
    case 'next': L(-0.12, -0.26, 0.16, 0, -0.12, 0.26); break;
    case 'prev': L(0.12, -0.26, -0.16, 0, 0.12, 0.26); break;
    case 'voice': g.beginPath(); g.moveTo(-0.4, -0.1); g.lineTo(-0.22, -0.1); g.lineTo(0, -0.3); g.lineTo(0, 0.3); g.lineTo(-0.22, 0.1); g.lineTo(-0.4, 0.1); g.closePath(); g.fill(); C(0.02, 0, 0.2, 0, -0.8, 0.8); C(0.02, 0, 0.36, 0, -0.8, 0.8); break;
    case 'music': L(-0.18, 0.26, -0.18, -0.3, 0.3, -0.38, 0.3, 0.16); C(-0.28, 0.27, 0.1, 1); C(0.2, 0.18, 0.1, 1); break;
    case 'eye': g.beginPath(); g.moveTo(-0.44, 0); g.quadraticCurveTo(0, -0.42, 0.44, 0); g.quadraticCurveTo(0, 0.42, -0.44, 0); g.stroke(); C(0, 0, 0.12, 1); break;
    case 'wing': g.beginPath(); g.moveTo(0, -0.06); g.quadraticCurveTo(0.22, -0.3, 0.46, 0.06); g.quadraticCurveTo(0.2, 0, 0, 0.2); g.quadraticCurveTo(-0.2, 0, -0.46, 0.06); g.quadraticCurveTo(-0.22, -0.3, 0, -0.06); g.fill(); break;
    case 'level': L(-0.36, 0.28, -0.36, 0.1); L(-0.12, 0.28, -0.12, -0.06); L(0.12, 0.28, 0.12, -0.2); L(0.36, 0.28, 0.36, -0.34); break;
    case 'spark': for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 0.26 : 0.44; L(Math.cos(a) * 0.1, Math.sin(a) * 0.1, Math.cos(a) * r, Math.sin(a) * r); } break;
    case 'seat': L(-0.24, -0.36, -0.16, 0.12, 0.26, 0.12, 0.26, 0.38); L(-0.16, 0.12, -0.16, 0.38); break;
    default: C(0, 0, 0.12, 1);
  }
  g.restore();
}
/** Canvas on a plane, w x h metres. */
export function panel(w, h, draw, order = 997, px = 1000) {
  const c = document.createElement('canvas'); c.width = Math.round(w * px); c.height = Math.round(h * px);
  draw(c.getContext('2d'), c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
  m.renderOrder = order; return m;
}
export function dropPanel(m) { if (m.parent) m.parent.remove(m); m.material.map.dispose(); m.material.dispose(); m.geometry.dispose(); }
/** Big soft backing slab, gives the buttons depth. */
export const backing = (w, h, accent) => panel(w, h, (g, W, H) => paintGlass(g, W, H, accent, { r: 46, pad: 14, glow: 13, alpha: 0.72, top: '#1b2c52', mid: '#101c38', bottom: '#0a1226', tint: 0.12, line: 3 }), 994, 700);

const ROW_W = 0.6, ROW_H = 0.082, CARD_W = 0.44, CARD_H = 0.125;
function button(r, accent) {
  return panel(ROW_W, ROW_H, (g, W, H) => {
    paintGlass(g, W, H, r.accent || accent, { r: 30, glow: 6, line: 3 }); g.textBaseline = 'middle';
    drawIcon(g, r.icon || 'dot', 56, H / 2, 40, '#ffffff', accent);
    g.fillStyle = '#ffffff'; let room = W - 130;
    if (r.value !== undefined) { g.textAlign = 'right'; g.fillStyle = r.accent || accent; g.font = `700 34px ${FONT}`; g.fillText(r.value, W - 36, H / 2 + 2); room -= g.measureText(r.value).width + 24; g.textAlign = 'left'; g.fillStyle = '#ffffff'; }
    fitText(g, r.label, 100, H / 2 + 2, room, 36);
  });
}
function signCard(r, accent) {
  return panel(CARD_W, CARD_H, (g, W, H) => {
    paintGlass(g, W, H, accent, { r: 30, glow: 6, line: 3 }); drawHand(g, 68, H / 2 + 4, 62, r.hand, '#ffffff', accent);
    g.textBaseline = 'alphabetic'; g.fillStyle = '#ffffff'; fitText(g, r.label, 132, 54, W - 156, 32, 800); g.fillStyle = '#c4d6f5'; g.font = `500 23px ${FONT}`; wrapText(g, r.hint, 132, 84, W - 158, 25, 2);
  });
}
function navButton(r, accent) { return panel(0.19, 0.07, (g, W, H) => { paintGlass(g, W, H, r.accent || accent, { r: 28, glow: 6, line: 3 }); g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; drawIcon(g, r.icon, r.icon === 'next' ? W - 34 : 36, H / 2, 26, '#ffffff'); g.textAlign = 'center'; fitText(g, r.label, W / 2 + (r.icon === 'next' ? -10 : 12), H / 2 + 2, W - 80, 30); }); }

const COMFORTS = ['comfortable', 'moderate', 'intense'], DIFFS = ['easy', 'medium', 'hard', 'expert'];
const TITLES = { settings: 'Settings', signs: 'Hand Signs', players: 'Players', pause: 'Paused', together: 'Play Together' };
const CODE_KEYS = 'CFHJKMNPRTWX', CODE_LEN = 4; // the letters a room code can have
const FALLBACK_SIGNS = [['Watch Tap', 'Tap your wrist: menu'], ['Spark Pinch', 'Look, then pinch'], ['Wing Hand', 'Flat hand low: tilt to fly'], ['Wing Fold', 'Close your wing hand: stop'], ["Hero's Heart", 'Hand on heart 2 s: exit']];

export class Menus {
  constructor(scene, camera, rig, net) {
    this.scene = scene; this.camera = camera; this.rig = rig; this.net = net;
    this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    this.items = []; this.extra = []; this.mode = null; this.parent = null; this.page = 0; this.stamp = 0; this.accent = '#7cf4ff';
    this.sys = null; this.typed = ''; this.joining = false; this.waiting = false; // sys is set by gestures.js
    bus.on('netStatus', () => { this.waiting = false; this.typed = ''; this.joining = false; if (this.group.visible && this.mode === 'together') this.build(); });
    this.signCards = null; // set by gestures.js: () => [{ id, name, hint, icon }] for the moves this hero has
  }
  setAccent(css) { this.accent = css; }
  get gazeTargets() { return this.group.visible ? this.items : []; }
  place() {
    const p = new THREE.Vector3(), f = new THREE.Vector3();
    this.camera.getWorldPosition(p); this.camera.getWorldDirection(f); f.y = 0; if (f.lengthSq() < 1e-4) f.set(0, 0, -1); f.normalize();
    this.group.position.copy(p).addScaledVector(f, 1.15); this.group.position.y -= 0.03; this.group.lookAt(p);
  }
  clear() { for (const i of this.items) dropPanel(i); for (const i of this.extra) dropPanel(i); this.items = []; this.extra = []; }
  add(m, x, y, act) { m.position.set(x, y, 0.012); m.userData = { gazeable: true, dwell: true, menuAct: act, lift: true, z0: 0.012 }; this.group.add(m); this.items.push(m); }
  /** rows: [{label, value, icon, accent, act}] or cards: [{label, hint, hand, act}]; long lists page themselves */
  layout(rows, cards = false) {
    const cols = cards ? 2 : 1, per = cards ? 8 : rows.length > 10 ? 7 : 10, pages = Math.max(1, Math.ceil(rows.length / per)); this.page = Math.min(this.page, pages - 1); this.pages = pages;
    const list = rows.slice(this.page * per, this.page * per + per), n = Math.ceil((pages > 1 ? per : list.length) / cols), sy = cards ? CARD_H + 0.012 : ROW_H + 0.012, nav = this.mode === 'pause' ? 0 : 0.09;
    const w = (cards ? CARD_W * 2 + 0.02 : ROW_W) + 0.09, h = n * sy + 0.13 + nav + 0.03, top = h / 2;
    const back = backing(w, h, this.accent); back.position.z = -0.012; this.group.add(back); this.extra.push(back);
    const head = panel(w - 0.06, 0.075, (g, W, H) => { g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.shadowColor = this.accent; g.shadowBlur = 16; g.font = `800 50px ${FONT}`; g.fillText(TITLES[this.mode] || '', 18, H / 2 + 4); g.shadowBlur = 0; if (pages > 1) { g.textAlign = 'right'; g.fillStyle = this.accent; g.font = `700 32px ${FONT}`; g.fillText(`${this.page + 1} / ${pages}`, W - 20, H / 2 + 4); } }, 996);
    head.position.set(0, top - 0.07, 0); this.group.add(head); this.extra.push(head);
    list.forEach((r, i) => this.add(cards ? signCard(r, this.accent) : button(r, this.accent), cards ? ((i % 2) - 0.5) * (CARD_W + 0.02) : 0, top - 0.13 - sy / 2 - Math.floor(i / cols) * sy, r.act));
    if (!nav) return;
    const y = -top + 0.075, turn = d => () => { this.page = (this.page + d + pages) % pages; };
    if (pages > 1) { this.add(navButton({ label: 'Back', icon: 'prev' }, this.accent), -0.21, y, turn(-1)); this.add(navButton({ label: 'More', icon: 'next' }, this.accent), 0.21, y, turn(1)); }
    this.add(navButton({ label: 'Done', icon: 'check', accent: '#ffd84d' }, this.accent), 0, y, () => this.close());
  }
  /** Play Together: host a room, or tap in a friend's four letters. The code is big so you can read it out loud. */
  layoutTogether() {
    const net = this.sys && this.sys.netonline, code = net && net.code, A = this.accent, keys = this.joining && !code && !this.waiting, w = 0.7, h = keys ? 0.74 : 0.56, top = h / 2;
    const put = (m, y) => { m.position.set(0, y, 0); this.group.add(m); this.extra.push(m); }, back = backing(w, h, A); put(back, 0); back.position.z = -0.012;
    put(panel(w - 0.06, 0.075, (g, W, H) => { g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.shadowColor = A; g.shadowBlur = 16; g.font = `800 50px ${FONT}`; g.fillText('Play Together', 18, H / 2 + 4); }, 996), top - 0.07);
    const say = (text, y) => put(panel(w - 0.08, 0.06, (g, W, H) => { g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = '#c4d6f5'; fitText(g, text, W / 2, H / 2, W - 20, 32, 600); }, 996), y);
    const letters = (text, y) => put(panel(0.5, 0.12, (g, W, H) => { g.textBaseline = 'middle'; g.textAlign = 'center'; for (let i = 0; i < CODE_LEN; i++) { const x = 6 + i * 124; g.fillStyle = 'rgba(6,12,28,0.85)'; g.strokeStyle = text[i] ? A : 'rgba(150,180,230,0.45)'; g.lineWidth = 5; g.beginPath(); g.roundRect(x, 6, 114, H - 12, 22); g.fill(); g.stroke(); if (text[i]) { g.fillStyle = '#ffffff'; g.font = `800 84px ${FONT}`; g.fillText(text[i], x + 57, H / 2 + 5); } } }, 996), y);
    const row = (r, y) => this.add(button(r, A), 0, y, r.act), foot = -top + 0.075;
    if (code) {
      say('Tell your friends this code', top - 0.145); letters(code, top - 0.24); const n = net.players; say(n > 1 ? `${n} heroes are here` : 'Waiting for friends to join', top - 0.335);
      row({ label: 'Leave room', icon: 'exit', accent: '#ff7fb8', act: () => { net.leave(); } }, top - 0.41);
    } else if (this.waiting) say('Connecting...', 0.02);
    else if (keys) {
      say("Tap in your friend's code", top - 0.14); letters(this.typed, top - 0.23);
      for (let i = 0; i < CODE_KEYS.length; i++) { const k = CODE_KEYS[i]; this.add(panel(0.092, 0.092, (g, W, H) => { paintGlass(g, W, H, A, { r: 24, glow: 5, line: 3, pad: 6 }); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.font = `800 50px ${FONT}`; g.fillText(k, W / 2, H / 2 + 3); }), -0.2625 + (i % 6) * 0.105, top - 0.36 - Math.floor(i / 6) * 0.105, () => { if (this.typed.length < CODE_LEN) this.typed += k; if (this.typed.length === CODE_LEN) { const c = this.typed; this.typed = ''; this.waiting = !!net.join(c); } }); }
      this.add(navButton({ label: 'Erase', icon: 'prev' }, A), 0, top - 0.565, () => { this.typed = this.typed.slice(0, -1); });
    } else { say('Play with friends in their own headsets', top - 0.15); row({ label: 'Host a room', icon: 'people', accent: '#8cff6a', act: () => { this.waiting = !!net.host(); } }, top - 0.24); row({ label: 'Join with a code', icon: 'hand', act: () => { this.joining = true; this.typed = ''; } }, top - 0.334); }
    this.add(navButton({ label: 'Back', icon: 'prev' }, A), -0.11, foot, () => { if (keys) this.joining = false; else if (this.waiting) { this.waiting = false; net.leave(); } else if (!this.back()) this.open('pause'); });
    this.add(navButton({ label: 'Done', icon: 'check', accent: '#ffd84d' }, A), 0.11, foot, () => this.close());
  }
  rowsFor(mode) {
    const s = settings, onOff = v => v ? 'ON' : 'OFF', flip = k => () => { s[k] = !s[k]; };
    if (mode === 'settings') return [
      { label: 'Spoken guide', icon: 'voice', value: onOff(s.voice !== false), act: () => { s.voice = s.voice === false; bus.emit('setVoice', s.voice); } },
      ...(typeof speechSynthesis === 'undefined' ? [] : [{ label: 'Computer voice', icon: 'voice', value: onOff(s.computerVoice), act: () => { flip('computerVoice')(); if (s.computerVoice) bus.emit('toast', 'Reads lines that have no recording'); } }]),
      { label: 'Music', icon: 'music', value: Math.round((s.musicVol ?? 0.7) * 10) + '/10', act: () => { let v = Math.round(((s.musicVol ?? 0.7) + 0.2) * 10) / 10; if (v > 1.01) v = 0; s.musicVol = v; bus.emit('musicVol', v); } },
      { label: 'Comfort', icon: 'seat', value: s.comfort, act: () => { s.comfort = COMFORTS[(COMFORTS.indexOf(s.comfort) + 1) % 3]; } },
      { label: 'Difficulty', icon: 'level', value: s.difficulty, act: () => { s.difficulty = DIFFS[(DIFFS.indexOf(s.difficulty) + 1) % 4]; bus.emit('toast', 'Applies to the next encounter'); } },
      { label: 'Hands-free mode', icon: 'eye', value: onOff(s.handsFree), act: flip('handsFree') },
      { label: 'Glide where I look', icon: 'wing', value: 'start / stop', act: () => { this.close(); bus.emit('toggleCruise'); } },
      { label: 'Gentle hands', icon: 'hand', value: onOff(s.gentleHands), act: flip('gentleHands') },
      { label: 'One-handed play', icon: 'hand', value: onOff(s.oneHand), act: flip('oneHand') },
      { label: 'Watch on', icon: 'hand', value: s.lefty ? 'right wrist' : 'left wrist', act: flip('lefty') },
      { label: 'Tip hand up to', icon: 'wing', value: s.invertClimb ? 'dive' : 'climb', act: flip('invertClimb') },
      { label: 'Turn with', icon: 'eye', value: s.lookSteer ? 'my eyes' : 'my hand', act: flip('lookSteer') },
      { label: 'Reduce effects', icon: 'spark', value: onOff(s.reduceEffects), act: flip('reduceEffects') },
      { label: 'Lighter scenery', icon: 'globe', value: onOff(s.perfMode), act: () => { s.perfMode = !s.perfMode; bus.emit('perfMode', s.perfMode); } },
      { label: 'Seat height', icon: 'seat', value: `${(s.heightOffset || 0) >= 0 ? '+' : ''}${Math.round((s.heightOffset || 0) * 100)} cm`, act: () => { const v = (s.heightOffset || 0) + 0.1; s.heightOffset = v > 0.31 ? -0.3 : Math.round(v * 10) / 10; bus.emit('heightOffset', s.heightOffset); } }
    ];
    if (mode === 'signs') { // tap a card to practise that move
      const L = this.signCards ? this.signCards() : null, open = { c: [0, 0, 0, 0, 0], rot: 0 };
      return L && L.length ? L.map(c => ({ label: c.name, hint: c.hint, hand: c.icon, act: () => bus.emit('teach', c.id) })) : FALLBACK_SIGNS.map(([label, hint]) => ({ label, hint, hand: open, act: () => {} }));
    }
    if (mode === 'players') {
      const rows = [];
      for (const [id, p] of this.net.peers) {
        const name = (p.name || 'Hero') + ' · ' + id.slice(0, 4);
        rows.push({ label: name, icon: 'people', value: this.net.muted.has(id) ? 'muted' : 'mute', accent: '#b9a2ff', act: () => { this.net.muted.has(id) ? this.net.muted.delete(id) : this.net.mute(id); } });
        rows.push({ label: 'Block ' + name, icon: 'lock', accent: '#ffb347', act: () => { this.net.block(id); bus.emit('toast', 'Player blocked'); } });
        rows.push({ label: 'Report ' + name, icon: 'target', accent: '#ff7fb8', act: () => { this.net.report(id, 'in-game report'); } });
      }
      return rows.length ? rows : [{ label: 'No other players here yet', icon: 'people', act: () => {} }];
    }
    const S = this.sys || {}, more = [];
    if (S.gestures) more.push({ label: 'Hand School', icon: 'school', act: () => bus.emit('teach', 'core') });
    if (S.views && S.views.canChoose) more.push({ label: 'Play Style', icon: 'mask', act: () => { this.close(); S.views.choose(); } });
    if (S.netonline && S.netonline.available) more.push({ label: 'Play Together', icon: 'people', value: S.netonline.code || undefined, act: () => this.open('together') });
    return [
      { label: 'Resume', icon: 'play', accent: '#8cff6a', act: () => this.close() },
      { label: 'Settings', icon: 'gear', act: () => this.open('settings') },
      { label: 'Hand Signs', icon: 'hand', act: () => this.open('signs') },
      ...more,
      { label: 'Recenter view', icon: 'recenter', act: () => { bus.emit('recenter'); this.close(); } },
      { label: 'Exit game', icon: 'exit', accent: '#ff7fb8', act: () => bus.emit('exitGame') }
    ];
  }
  open(mode) {
    if (!TITLES[mode]) mode = 'pause';
    this.parent = this.group.visible && this.mode === 'pause' && mode !== 'pause' ? 'pause' : null; this.page = 0; const fresh = !this.group.visible;
    this.mode = mode; this.build(); if (fresh) this.place();
    this.group.visible = true; bus.emit('panelOpen'); bus.emit('menuOpen', mode);
  }
  build() { this.clear(); this.stamp++; if (this.mode === 'together') return this.layoutTogether(); this.layout(this.rowsFor(this.mode), this.mode === 'signs'); }
  /** one level up; false = already at the top (the caller closes) */
  back() { if (!this.group.visible || !this.parent) return false; const p = this.parent; this.mode = null; this.open(p); return true; }
  activate(hit) {
    if (!this.group.visible) return false;
    const act = hit && hit.userData.menuAct; if (!act) return false;
    const stamp = this.stamp; SFX.select(); act(); saveSettings();
    if (this.group.visible && this.stamp === stamp) { this.build(); bus.emit('panelOpen'); } // refresh values, stay where you are
    return true;
  }
  close() { this.group.visible = false; this.mode = null; this.parent = null; bus.emit('menuClose'); }
}
