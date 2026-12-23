// Echo Ambush mini-games: 10 seconds of real-time fun above the table.
//  pop      — look + pinch (or a quick 0.3 s gaze) to pop the cheeky Echoes before they slip away
//  match    — memory match: watch the cards, then find every pair
//  illusion — "which is longer / bigger?" optical illusions; the answer is revealed with guide lines
//  flick    — Flick Duel: two little heroes on a pillow ring; flick (or look at your partner and pinch) to bump them off
// Each game can be played by a human (activate) or an AI teammate (same code path, simulated picks).
import * as THREE from 'three';
import { Panel, Button, fitText, rrect, drawIcon, FONT, INK } from './ui.js';
import { burst } from './art.js';

const TIME = 10;
const _v = new THREE.Vector3();
const rr = (a, b) => a + Math.random() * (b - a);

function timerPanel() { const p = new Panel(1024, 210, 0.44, 0.09, 992); return p; }
function drawTimer(p, title, sub, left, prog, color) {
  const tl = Math.max(0, left);
  p.draw((g, W, H) => {
    rrect(g, 4, 4, W - 8, H - 8, 36); g.fillStyle = 'rgba(255,255,255,0.95)'; g.fill(); g.lineWidth = 8; g.strokeStyle = color; g.stroke();
    g.fillStyle = INK; g.font = `800 52px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(title, 34, 22);
    g.font = `700 40px ${FONT}`; g.textAlign = 'right'; g.fillStyle = tl < 3 ? '#d9367a' : INK; g.fillText(tl.toFixed(0) + 's', W - 34, 26);
    g.textAlign = 'left'; g.font = `600 36px ${FONT}`; g.fillStyle = '#3a4a66'; g.fillText(sub, 34, 88);
    rrect(g, 34, 148, W - 68, 30, 15); g.fillStyle = '#e7e3f3'; g.fill();
    rrect(g, 34, 148, Math.max(30, (W - 68) * Math.min(1, tl / TIME)), 30, 15); g.fillStyle = color; g.fill();
    if (prog) { g.textAlign = 'right'; g.font = `800 40px ${FONT}`; g.fillStyle = INK; g.fillText(prog, W - 34, 88); }
  }, [title, sub, Math.ceil(tl * 2), prog].join('|'));
}

class Mini {
  constructor(stage, art) { this.stage = stage; this.art = art; this.group = new THREE.Group(); this.group.visible = false; stage.add(this.group); this.targets = []; this.timer = timerPanel(); this.timer.mesh.position.set(0, 0.235, 0); this.group.add(this.timer.mesh); }
  begin(o) { this.o = o; this.t = 0; this.done = null; this.reveal = 0; this.group.visible = true; }
  end() { this.group.visible = false; this.targets.length = 0; }
  sparkle(obj, color, n = 14) { obj.getWorldPosition(_v); this.art.root.worldToLocal(_v); burst(this.art, _v.x, _v.y, _v.z, color, n, 0.09); }
}

// ---------------- Echo Pop ----------------
function echoFaceTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#f4f6ff'); gr.addColorStop(0.5, '#b9bfdc'); gr.addColorStop(1, '#7d84ad'); g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(0, 30, 256, 6);
  // face on the front (u ~ 0.75 faces +z for SphereGeometry)
  const fx = 64; g.fillStyle = '#2a2550'; g.beginPath(); g.ellipse(fx - 14, 58, 7, 10, 0, 0, 7); g.ellipse(fx + 14, 58, 7, 10, 0, 0, 7); g.fill();
  g.strokeStyle = '#2a2550'; g.lineWidth = 5; g.beginPath(); g.moveTo(fx - 14, 82); g.quadraticCurveTo(fx + 4, 94, fx + 16, 78); g.stroke();
  g.fillStyle = '#ff9ac4'; g.globalAlpha = 0.6; g.beginPath(); g.arc(fx - 26, 74, 6, 0, 7); g.arc(fx + 26, 74, 6, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export class PopGame extends Mini {
  constructor(stage, art) {
    super(stage, art);
    const face = echoFaceTex(), geo = new THREE.SphereGeometry(0.034, 18, 12), mat = new THREE.MeshStandardMaterial({ map: face, roughness: 0.25, metalness: 0.2, emissive: 0xffffff, emissiveMap: face, emissiveIntensity: 0.55 });
    const crown = new THREE.ConeGeometry(0.01, 0.024, 5); crown.translate(0, 0.04, 0);
    this.orbs = [];
    for (let k = 0; k < 6; k++) {
      const m = new THREE.Mesh(geo, mat); const c = new THREE.Mesh(crown, mat); m.add(c);
      m.userData = { gazeable: true, dwell: true, dwellTime: 0.3, board: { type: 'mini', k } };
      m.visible = false; this.group.add(m); this.orbs.push({ m, alive: false, t: 0, life: 0, bx: 0, by: 0, bz: 0, ph: 0 });
    }
  }
  begin(o) { super.begin(o); this.popped = 0; this.spawnT = 0.2; this.aiT = rr(0.5, 0.9); for (const b of this.orbs) { b.alive = false; b.m.visible = false; } this.title = o.trial ? 'Ever-Glass Trial: Echo Pop' : 'Echo Pop!'; }
  spawn() {
    const b = this.orbs.find(x => !x.alive); if (!b) return;
    b.alive = true; b.t = 0; b.life = rr(1.7, 2.4) * (this.o.hard ? 0.85 : 1); b.bx = rr(-0.27, 0.27); b.by = rr(-0.07, 0.15); b.bz = rr(-0.04, 0.06); b.ph = rr(0, 6);
    b.m.visible = true; b.m.scale.setScalar(0.01); b.m.position.set(b.bx, b.by, b.bz);
  }
  activate(obj) { const b = this.orbs.find(x => x.m === obj); if (!b || !b.alive || this.done) return false; this.pop(b); return true; }
  pop(b) { b.alive = false; b.m.visible = false; this.popped++; this.sparkle(b.m, '#cfd6ff', 16); this.o.sfx && this.o.sfx('pop'); if (this.popped >= this.o.need) this.finish(true); }
  finish(ok) { if (this.done) return; this.done = { success: ok }; this.reveal = 1.1; for (const b of this.orbs) { if (b.alive && ok) this.sparkle(b.m, '#cfd6ff', 6); b.alive = false; b.m.visible = false; } }
  update(dt) {
    this.t += dt;
    if (this.done) { this.reveal -= dt; drawTimer(this.timer, this.done.success ? 'Popped them all!' : 'They got away!', this.done.success ? 'Nice reflexes.' : 'So close!', TIME - this.t, `${this.popped}/${this.o.need}`, this.done.success ? '#3cc97a' : '#9a8fd0'); return this.reveal <= 0 ? this.done : null; }
    if (this.t >= TIME) { this.finish(false); return null; }
    this.spawnT -= dt; const alive = this.orbs.filter(x => x.alive).length;
    if (this.spawnT <= 0 && alive < 4) { this.spawn(); this.spawnT = rr(0.42, 0.62); }
    this.targets.length = 0;
    for (const b of this.orbs) {
      if (!b.alive) continue; b.t += dt;
      const s = Math.min(1, b.t * 5) * Math.min(1, (b.life - b.t) * 4);
      b.m.scale.setScalar(Math.max(0.01, s)); b.m.position.set(b.bx + Math.sin(b.t * 1.7 + b.ph) * 0.02, b.by + Math.sin(b.t * 2.3 + b.ph) * 0.015, b.bz);
      b.m.rotation.y = Math.sin(b.t * 2 + b.ph) * 0.5;
      if (b.t >= b.life) { b.alive = false; b.m.visible = false; } else this.targets.push(b.m);
    }
    if (this.o.ai) { // AI teammate: reacts at a skill-based pace and sometimes misses
      this.aiT -= dt;
      if (this.aiT <= 0) { this.aiT = rr(0.55, 1.15) / this.o.skill * 0.75; const b = this.orbs.filter(x => x.alive && x.t > 0.25).sort((a, c) => (a.life - a.t) - (c.life - c.t))[0]; if (b && Math.random() < 0.55 + this.o.skill * 0.45) this.pop(b); }
    }
    drawTimer(this.timer, this.title, this.o.ai ? `${this.o.name} is popping Echoes...` : `Look at an Echo and pinch. Pop ${this.o.need}!`, TIME - this.t, `${this.popped}/${this.o.need}`, '#ff4f8b');
    return null;
  }
}

// ---------------- Mirror Match (memory) ----------------
const SYMBOLS = [['heart', '#ff4f8b'], ['shard', '#4fc3ff'], ['power', '#ffb000'], ['glim', '#9b7bff'], ['kind', '#ff8a3c'], ['fact', '#3cc97a']];
const texCache = {};
function cardTex(key, fn) { if (texCache[key]) return texCache[key]; const c = document.createElement('canvas'); c.width = 256; c.height = 320; fn(c.getContext('2d'), 256, 320); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (texCache[key] = t); }
const backTex = () => cardTex('back', (g, W, H) => { rrect(g, 6, 6, W - 12, H - 12, 28); g.fillStyle = '#5b4bb0'; g.fill(); g.lineWidth = 10; g.strokeStyle = '#ffffff'; g.stroke(); g.globalAlpha = 0.25; for (let i = -H; i < W + H; i += 30) { g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + H, H); g.stroke(); } g.globalAlpha = 1; drawIcon(g, 'echo', W / 2, H / 2, 120, '#ffffff'); });
const symTex = (k, matched) => cardTex('s' + k + (matched ? 'm' : ''), (g, W, H) => { rrect(g, 6, 6, W - 12, H - 12, 28); g.fillStyle = matched ? '#eafff1' : '#ffffff'; g.fill(); g.lineWidth = matched ? 16 : 10; g.strokeStyle = matched ? '#3cc97a' : SYMBOLS[k][1]; g.stroke(); drawIcon(g, SYMBOLS[k][0], W / 2, H / 2, 150, SYMBOLS[k][1]); });

export class MatchGame extends Mini {
  constructor(stage, art) {
    super(stage, art); this.cards = [];
    const geo = new THREE.PlaneGeometry(0.074, 0.0925);
    for (let k = 0; k < 8; k++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: backTex(), toneMapped: false, transparent: true, depthTest: false, side: THREE.DoubleSide }));
      m.renderOrder = 991; m.userData = { gazeable: true, dwell: true, dwellTime: 0.6, board: { type: 'mini', k } }; m.visible = false; this.group.add(m);
      this.cards.push({ m, sym: 0, up: false, matched: false, flip: 0, showFace: false });
    }
  }
  begin(o) {
    super.begin(o); const n = o.pairs; this.n = n * 2; this.matchedPairs = 0; this.preview = 2.2; this.sel = []; this.wait = 0; this.mem = new Map(); this.aiT = 1; this.aiQueue = [];
    const syms = []; for (let i = 0; i < n; i++) syms.push(i, i); for (let i = syms.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [syms[i], syms[j]] = [syms[j], syms[i]]; }
    const cols = n; this.cards.forEach((c, i) => {
      c.m.visible = i < this.n; if (i >= this.n) return;
      c.sym = syms[i]; c.matched = false; c.up = true; c.showFace = true; c.flip = 0; c.m.material.map = symTex(c.sym, false);
      const col = i % cols, row = Math.floor(i / cols); c.m.position.set((col - (cols - 1) / 2) * 0.088, 0.1 - row * 0.105, 0); c.m.scale.set(1, 1, 1);
      if (o.ai && Math.random() < o.skill * 0.85) this.mem.set(i, c.sym); // teammate memorizes some cards during the preview
    });
    this.title = o.trial ? 'Ever-Glass Trial: Mirror Match' : 'Mirror Match!'; this.t = -this.preview;
  }
  setUp(c, up) { if (c.up === up) return; c.up = up; c.flip = 0.2; }
  activate(obj) {
    if (this.done || this.t < 0 || this.wait > 0) return false;
    const i = this.cards.findIndex(c => c.m === obj); const c = this.cards[i]; if (!c || c.matched || c.up || this.sel.length >= 2) return false;
    this.setUp(c, true); this.sel.push(i); this.mem.set(i, c.sym); this.o.sfx && this.o.sfx('flip');
    if (this.sel.length === 2) this.wait = 0.55;
    return true;
  }
  resolvePair() {
    const [a, b] = this.sel, A = this.cards[a], B = this.cards[b]; this.sel = [];
    if (A.sym === B.sym) { A.matched = B.matched = true; A.m.material.map = B.m.material.map = symTex(A.sym, true); this.matchedPairs++; this.sparkle(A.m, SYMBOLS[A.sym][1], 10); this.sparkle(B.m, SYMBOLS[A.sym][1], 10); this.o.sfx && this.o.sfx('match');
      if (this.matchedPairs >= this.o.pairs) { this.done = { success: true }; this.reveal = 1.2; } }
    else { this.setUp(A, false); this.setUp(B, false); }
  }
  aiStep() {
    const open = this.cards.slice(0, this.n).map((c, i) => i).filter(i => !this.cards[i].matched && !this.cards[i].up);
    if (!open.length) return;
    if (this.sel.length === 0) {
      const seen = {}; for (const i of open) { const s = this.mem.get(i); if (s === undefined) continue; if (seen[s] !== undefined) { this.activate(this.cards[seen[s]].m); this.aiNext = i; return; } seen[s] = i; }
      const unknown = open.filter(i => !this.mem.has(i)); const pick = (unknown.length ? unknown : open)[Math.floor(Math.random() * (unknown.length || open.length))]; this.aiNext = null; this.activate(this.cards[pick].m);
    } else {
      const first = this.cards[this.sel[0]];
      let pick = this.aiNext;
      if (pick == null || !open.includes(pick)) { pick = open.find(i => this.mem.get(i) === first.sym); if (pick === undefined || Math.random() > 0.6 + this.o.skill * 0.4) { const unknown = open.filter(i => !this.mem.has(i)); const pool = unknown.length ? unknown : open; pick = pool[Math.floor(Math.random() * pool.length)]; } }
      this.activate(this.cards[pick].m);
    }
  }
  update(dt) {
    this.t += dt;
    for (const c of this.cards) { // flip animation: squash x to 0, swap face, unsquash
      if (c.flip > 0) { c.flip -= dt; const u = Math.max(0, c.flip) / 0.2; const sx = Math.abs(u * 2 - 1); c.m.scale.x = Math.max(0.02, sx); if (u < 0.5 && c.showFace !== c.up) { c.showFace = c.up; c.m.material.map = c.up ? symTex(c.sym, c.matched) : backTex(); } if (c.flip <= 0) c.m.scale.x = 1; }
    }
    if (this.done) { this.reveal -= dt; drawTimer(this.timer, this.done.success ? 'All pairs found!' : 'Out of time!', this.done.success ? 'Sharp memory.' : 'The mirrors shuffle away...', TIME - Math.max(0, this.t), `${this.matchedPairs}/${this.o.pairs}`, this.done.success ? '#3cc97a' : '#9a8fd0'); return this.reveal <= 0 ? this.done : null; }
    if (this.t < 0) { drawTimer(this.timer, this.title, 'Remember where everything is...', TIME, `${Math.ceil(-this.t)}`, '#4fc3ff'); this.targets.length = 0; return null; }
    if (this.t - dt < 0) for (let i = 0; i < this.n; i++) this.setUp(this.cards[i], false);
    if (this.t >= TIME) { this.done = { success: false }; this.reveal = 1.4; for (let i = 0; i < this.n; i++) { const c = this.cards[i]; c.matched = c.matched; this.setUp(c, true); } return null; }
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) this.resolvePair(); }
    this.targets.length = 0; for (let i = 0; i < this.n; i++) { const c = this.cards[i]; if (!c.matched && !c.up) this.targets.push(c.m); }
    if (this.o.ai && this.wait <= 0) { this.aiT -= dt; if (this.aiT <= 0) { this.aiT = rr(0.45, 0.8) / Math.max(0.4, this.o.skill); this.aiStep(); } }
    drawTimer(this.timer, this.title, this.o.ai ? `${this.o.name} is matching...` : 'Look at a card and pinch to flip it.', TIME - this.t, `${this.matchedPairs}/${this.o.pairs}`, '#ff4f8b');
    return null;
  }
}

// ---------------- Illusion Check ----------------
const ILLUSIONS = [
  { id: 'mullerlyer', q: 'Which line is longer?', draw(g, W, H, r, ctxA, guides) {
      const la = 380 * r.a, lb = 380 * r.b, ya = 250, yb = 470, cx = W / 2;
      g.lineWidth = 12; g.lineCap = 'round'; g.strokeStyle = '#10213a';
      const line = (y, L, out) => { g.globalAlpha = 1; g.beginPath(); g.moveTo(cx - L / 2, y); g.lineTo(cx + L / 2, y); g.stroke(); g.globalAlpha = ctxA; const f = 62, s = out ? 1 : -1; g.beginPath();
        g.moveTo(cx - L / 2, y); g.lineTo(cx - L / 2 - s * f * 0.75, y - f * 0.66); g.moveTo(cx - L / 2, y); g.lineTo(cx - L / 2 - s * f * 0.75, y + f * 0.66);
        g.moveTo(cx + L / 2, y); g.lineTo(cx + L / 2 + s * f * 0.75, y - f * 0.66); g.moveTo(cx + L / 2, y); g.lineTo(cx + L / 2 + s * f * 0.75, y + f * 0.66); g.stroke(); g.globalAlpha = 1; };
      line(ya, la, true); line(yb, lb, false);
      label(g, 'A', 120, ya); label(g, 'B', 120, yb);
      if (guides) { dashed(g, cx - la / 2, ya, cx - la / 2, yb + 40); dashed(g, cx + la / 2, ya, cx + la / 2, yb + 40); }
    } },
  { id: 'ebbinghaus', q: 'Which orange circle is bigger?', draw(g, W, H, r, ctxA, guides) {
      const ra = 46 * r.a, rb = 46 * r.b, A = [300, 370], B = [724, 370];
      g.globalAlpha = ctxA; g.fillStyle = '#9aa6c8';
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.beginPath(); g.arc(A[0] + Math.cos(a) * 150, A[1] + Math.sin(a) * 150, 62, 0, 7); g.fill(); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.beginPath(); g.arc(B[0] + Math.cos(a) * 80, B[1] + Math.sin(a) * 80, 18, 0, 7); g.fill(); }
      g.globalAlpha = 1; g.fillStyle = '#ff8a3c'; g.beginPath(); g.arc(A[0], A[1], ra, 0, 7); g.fill(); g.beginPath(); g.arc(B[0], B[1], rb, 0, 7); g.fill();
      label(g, 'A', A[0], 150); label(g, 'B', B[0], 150);
      if (guides) { dashed(g, A[0] - 160, A[1] - ra, B[0] + 120, A[1] - ra); dashed(g, A[0] - 160, A[1] + ra, B[0] + 120, A[1] + ra); }
    } },
  { id: 'vh', q: 'Which line is longer: A (standing) or B (lying down)?', draw(g, W, H, r, ctxA, guides) {
      const lb = 360 * r.b, la = 360 * r.a, cx = W / 2, y = 560;
      g.lineWidth = 14; g.lineCap = 'round'; g.strokeStyle = '#10213a';
      g.beginPath(); g.moveTo(cx - lb / 2, y); g.lineTo(cx + lb / 2, y); g.stroke();
      g.strokeStyle = '#5b4bb0'; g.beginPath(); g.moveTo(cx, y); g.lineTo(cx, y - la); g.stroke();
      label(g, 'A', cx + 70, y - la / 2); label(g, 'B', cx - lb / 2 - 50, y);
      if (guides) { g.globalAlpha = 0.85; g.strokeStyle = '#5b4bb0'; g.lineWidth = 8; g.beginPath(); g.moveTo(cx - la / 2, y + 40); g.lineTo(cx + la / 2, y + 40); g.stroke(); g.globalAlpha = 1; dashed(g, cx - lb / 2, y, cx - lb / 2, y + 60); dashed(g, cx + lb / 2, y, cx + lb / 2, y + 60); }
    } },
  { id: 'ponzo', q: 'Which yellow bar is longer?', draw(g, W, H, r, ctxA, guides) {
      const cx = W / 2; g.globalAlpha = ctxA; g.strokeStyle = '#6b4a30'; g.lineWidth = 12;
      g.beginPath(); g.moveTo(cx - 300, 610); g.lineTo(cx - 40, 130); g.moveTo(cx + 300, 610); g.lineTo(cx + 40, 130); g.stroke();
      g.lineWidth = 7; for (let y = 600; y > 150; y -= 55) { const k = (610 - y) / 480, hw = 300 - 260 * k; g.beginPath(); g.moveTo(cx - hw, y); g.lineTo(cx + hw, y); g.stroke(); }
      g.globalAlpha = 1; const la = 170 * r.a, lb = 170 * r.b; g.fillStyle = '#ffc93c'; g.strokeStyle = '#10213a'; g.lineWidth = 4;
      g.fillRect(cx - la / 2, 235, la, 26); g.strokeRect(cx - la / 2, 235, la, 26); g.fillRect(cx - lb / 2, 500, lb, 26); g.strokeRect(cx - lb / 2, 500, lb, 26);
      label(g, 'A', cx + 200, 248); label(g, 'B', cx + 330, 513);
      if (guides) { dashed(g, cx - la / 2, 235, cx - la / 2, 540); dashed(g, cx + la / 2, 235, cx + la / 2, 540); }
    } },
  { id: 'jastrow', q: 'Which curved shape is bigger?', draw(g, W, H, r, ctxA, guides) {
      const arc = (cy, s, col) => { g.save(); g.translate(W / 2, cy); g.scale(s, s); g.beginPath(); g.arc(0, 330, 420, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42); g.arc(0, 330, 280, -Math.PI / 2 + 0.42, -Math.PI / 2 - 0.42, true); g.closePath(); g.fillStyle = col; g.fill(); g.restore(); };
      arc(150, r.a, '#4fc3ff'); arc(320, r.b, '#ff7fb8');
      label(g, 'A', 170, 190); label(g, 'B', 170, 360);
      if (guides) { g.globalAlpha = 0.5; arc(320, r.a, '#4fc3ff'); g.globalAlpha = 1; }
    } }
];
function label(g, t, x, y) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, 34, 0, 7); g.fill(); g.lineWidth = 6; g.strokeStyle = '#10213a'; g.stroke(); g.fillStyle = '#10213a'; g.font = `800 40px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y + 2); }
function dashed(g, x1, y1, x2, y2) { g.save(); g.setLineDash([14, 12]); g.lineWidth = 5; g.strokeStyle = '#d9367a'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.restore(); }

export class IllusionGame extends Mini {
  constructor(stage, art) {
    super(stage, art);
    this.panel = new Panel(1024, 680, 0.46, 0.3055, 991); this.panel.mesh.position.set(0, 0.03, 0); this.group.add(this.panel.mesh);
    this.btns = [0, 1, 2].map(i => { const b = new Button(i, 0.145, 0.06, 480, 200); b.mesh.userData.board = { type: 'mini', k: i }; b.mesh.position.set((i - 1) * 0.155, -0.165, 0.005); this.group.add(b.mesh); return b; });
    this.idx = Math.floor(Math.random() * ILLUSIONS.length);
  }
  begin(o) {
    super.begin(o); this.ill = ILLUSIONS[this.idx++ % ILLUSIONS.length]; this.answer = null;
    const same = Math.random() < 0.6; // most are secretly equal; some really differ
    if (same) this.r = { a: 1, b: 1, correct: 2 }; else { const big = Math.random() < 0.5 ? 'a' : 'b'; this.r = { a: big === 'a' ? 1.2 : 1, b: big === 'b' ? 1.2 : 1, correct: big === 'a' ? 0 : 1 }; }
    this.btns[0].set('A', '#4fc3ff'); this.btns[1].set('B', '#ff7fb8'); this.btns[2].set(this.ill.id === 'vh' || this.ill.id === 'mullerlyer' || this.ill.id === 'ponzo' ? 'Same length' : 'Same size', '#3cc97a');
    this.aiT = rr(1.6, 3.2); this.drawIll(false); this.title = o.trial ? 'Ever-Glass Trial: Trick of the Eye' : 'Trick of the Eye!';
  }
  drawIll(reveal) {
    const ill = this.ill, r = this.r, ans = this.answer;
    this.panel.draw((g, W, H) => {
      rrect(g, 4, 4, W - 8, H - 8, 36); g.fillStyle = '#fffdf8'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#5b4bb0'; g.stroke();
      g.save(); g.beginPath(); g.rect(10, 10, W - 20, H - 20); g.clip(); ill.draw(g, W, H, r, reveal ? 0.18 : 1, reveal); g.restore();
      g.fillStyle = 'rgba(255,255,255,0.92)'; g.fillRect(10, 12, W - 20, 84);
      fitText(g, reveal ? verdict(r, ans, ill) : ill.q, 30, 22, W - 60, 70, 46, 800, reveal ? (ans === r.correct ? '#1f8a52' : '#d9367a') : INK, 'center');
    }, ill.id + (reveal ? 'r' + ans : '') + r.a + r.b);
  }
  activate(obj) { if (this.done || this.answer !== null) return false; const b = this.btns.find(x => x.mesh === obj); if (!b) return false; this.pick(b.i); return true; }
  pick(i) { this.answer = i; this.btns[i].picked = true; this.btns[i].redraw(); this.btns[this.r.correct].hover = true; this.btns[this.r.correct].redraw(); this.drawIll(true); this.done = { success: i === this.r.correct }; this.reveal = 3.0; this.o.sfx && this.o.sfx(i === this.r.correct ? 'match' : 'flip'); }
  update(dt) {
    this.t += dt;
    if (this.done) { this.reveal -= dt; drawTimer(this.timer, this.done.success ? 'Sharp eyes!' : 'Tricked you!', 'Your brain uses the surroundings to guess size.', TIME - this.t + this.reveal * 0, '', this.done.success ? '#3cc97a' : '#9a8fd0'); this.targets.length = 0; return this.reveal <= 0 ? this.done : null; }
    if (this.t >= TIME) { this.answer = -1; this.drawIll(true); this.done = { success: false }; this.reveal = 3.0; return null; }
    this.targets.length = 0; for (const b of this.btns) { this.targets.push(b.mesh); }
    if (this.o.ai) { this.aiT -= dt; if (this.aiT <= 0) { const ok = Math.random() < this.o.skill; this.pick(ok ? this.r.correct : (this.r.correct + 1 + Math.floor(Math.random() * 2)) % 3); } }
    drawTimer(this.timer, this.title, this.o.ai ? `${this.o.name} is studying it...` : 'Look at your answer and pinch.', TIME - this.t, '', '#ff4f8b');
    return null;
  }
  setHover(hit) { for (const b of this.btns) if (!this.done) b.setHover(b.mesh === hit); }
}
function verdict(r, ans, ill) {
  const sz = ill.id === 'ebbinghaus' || ill.id === 'jastrow' ? 'size' : 'length';
  const truth = r.correct === 2 ? `They're exactly the same ${sz}!` : `${r.correct === 0 ? 'A' : 'B'} really is bigger this time.`;
  return (ans === r.correct ? 'Correct! ' : ans === -1 ? 'Time! ' : 'Gotcha! ') + truth;
}

// ---------------- Flick Duel ----------------
// Friendly sparring on a round pillow: flick to launch your little hero, bump your partner off. Nobody gets hurt.
// Against a real player the partner waits for you, answers softly, and a near tie on time goes to you: simulated win rate stays above half
// even with one flick every six seconds (easy and medium), and near four in ten on hard.
const RING = 0.19, PUCK = 0.032, COOL = 0.45, LAUNCH = 0.46;
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e1 = new THREE.Euler(), _dir = new THREE.Vector3();
export class FlickGame extends Mini {
  constructor(stage, art, buildHero) {
    super(stage, art); this.buildHero = buildHero; this.models = new Map();
    const arena = this.arena = new THREE.Group(); arena.position.set(0, -0.03, 0.02); this.group.add(arena);
    const soft = (color, rough = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(RING, RING, 0.016, 48), soft(0x5b4bb0)); top.position.y = -0.008; arena.add(top);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(RING, 0.009, 10, 64), soft(0xffd84d, 0.5)); rim.rotation.x = Math.PI / 2; arena.add(rim);
    const mid = new THREE.Mesh(new THREE.TorusGeometry(RING * 0.45, 0.0025, 6, 48), soft(0xffffff, 0.5)); mid.rotation.x = Math.PI / 2; mid.position.y = 0.001; arena.add(mid);
    const baseGeo = new THREE.CylinderGeometry(PUCK, PUCK * 1.08, 0.012, 28);
    this.pucks = [0, 1].map(i => {
      const g = new THREE.Group(), base = new THREE.Mesh(baseGeo, soft(0xffffff, 0.35)); base.position.y = 0.006; g.add(base); arena.add(g);
      return { g, base, hero: null, x: 0, z: 0, vx: 0, vz: 0, cool: 0 };
    });
    // generous invisible target over the partner for look-and-pinch play
    const hit = this.hit = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
    hit.userData = { gazeable: true, dwell: true, dwellTime: 0.55, board: { type: 'mini', k: 0 } }; hit.position.y = 0.05; this.pucks[1].g.add(hit);
  }
  model(puck, id) {
    if (puck.hero) { puck.g.remove(puck.hero.group); puck.hero = null; }
    const key = puck === this.pucks[0] ? 'a' + id : 'b' + id;
    let h = this.models.get(key);
    if (!h && this.buildHero) {
      try {
        h = this.buildHero(id, { mini: true }); const box = new THREE.Box3().setFromObject(h.group), tall = Math.max(0.5, Math.min(box.max.y - box.min.y, 2.4));
        h.group.scale.setScalar(0.095 / tall); h.group.position.y = 0.012; this.models.set(key, h);
      } catch (e) { h = null; }
    }
    if (h) { puck.hero = h; puck.g.add(h.group); }
  }
  begin(o) {
    super.begin(o); this.aiT = [rr(0.8, 1.4), o.ai ? rr(1.4, 2.2) : o.hard ? rr(3.5, 4.5) : rr(5, 6)]; this.winner = null; this.flicks = 0; this.reply = false;
    // lay the ring nearly flat, tipped a little toward the player, whatever way the stage faces
    this.stage.updateWorldMatrix(true, false); this.stage.getWorldQuaternion(_q1).invert();
    this.art.root.getWorldQuaternion(_q2); this.arena.quaternion.copy(_q1).multiply(_q2).multiply(_q1.setFromEuler(_e1.set(0.32, 0, 0)));
    this.pucks.forEach((p, i) => { p.x = 0; p.z = i ? -0.09 : 0.09; p.vx = p.vz = 0; p.cool = 0; p.g.position.set(p.x, 0, p.z); p.g.scale.setScalar(1); this.model(p, i ? o.rivalId : o.heroId); if (p.hero) p.hero.group.rotation.y = i ? 0 : Math.PI; });
    this.title = o.trial ? 'Ever-Glass Trial: Flick Duel' : 'Flick Duel!';
  }
  // launch puck i. dir: optional arena-space {x,z}; aim is assisted when it is roughly at the partner
  launch(i, dx, dz, power = LAUNCH) {
    const p = this.pucks[i], t = this.pucks[1 - i]; if (p.cool > 0 || this.done) return false;
    let ax = t.x - p.x, az = t.z - p.z; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al;
    const l = Math.hypot(dx || 0, dz || 0);
    if (l > 0.25) { dx /= l; dz /= l; const k = dx * ax + dz * az > 0.5 ? 0.75 : 0; dx += (ax - dx) * k; dz += (az - dz) * k; } else { dx = ax; dz = az; }
    const n = Math.hypot(dx, dz) || 1; p.vx = dx / n * power; p.vz = dz / n * power; p.cool = COOL;
    if (!i || !this.o.ai) this.o.sfx && this.o.sfx('flick');
    if (!i) { if (this.o.ai) this.aiT[1] = Math.min(this.aiT[1], this.o.hard ? rr(0.5, 0.8) : rr(0.8, 1.3)); else { this.aiT[1] = rr(0.9, this.o.hard ? 1.3 : 1.4); this.flicks++; this.reply = true; } } // your partner answers your flicks, so any pace is fair
    return true;
  }
  flick(dir) {
    if (!dir) return this.launch(0);
    this.arena.getWorldQuaternion(_q1).invert(); _dir.copy(dir).applyQuaternion(_q1);
    return this.launch(0, _dir.x, _dir.z);
  }
  activate(obj) { if (obj !== this.hit || this.done) return false; return this.launch(0); }
  finish(ok, why) { if (this.done) return; this.done = { success: ok }; this.why = why; this.reveal = 1.6; }
  step(dt) {
    const [a, b] = this.pucks, drag = Math.exp(-2.2 * dt);
    for (const p of this.pucks) { p.x += p.vx * dt; p.z += p.vz * dt; p.vx *= drag; p.vz *= drag; }
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d < PUCK * 2 && d > 1e-5) {
      const nx = dx / d, nz = dz / d, rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz, push = (PUCK * 2 - d) / 2;
      a.x -= nx * push; a.z -= nz * push; b.x += nx * push; b.z += nz * push;
      if (rel > 0) { const j = rel * 1.05; a.vx -= nx * j; a.vz -= nz * j; b.vx += nx * j; b.vz += nz * j; if (rel > 0.06) { this.o.sfx && this.o.sfx('bump'); this.sparkle(a.g, '#ffe27a', 10); } }
    }
  }
  update(dt) {
    this.t += dt;
    const [a, b] = this.pucks;
    for (const p of this.pucks) if (p.hero && p.hero.update) p.hero.update(dt, this.t);
    if (this.done) {
      this.reveal -= dt;
      const loser = this.done.success ? b : a; // the bumped hero floats down onto the cushions
      if (this.why === 'ring') { loser.g.position.y -= dt * 0.16; loser.g.scale.multiplyScalar(Math.max(0.5, 1 - dt)); }
      drawTimer(this.timer, this.done.success ? 'You win the duel!' : 'Bumped!', this.done.success ? 'Great flicking. Good sport!' : 'Soft landing. Good sport!', TIME - this.t, '', this.done.success ? '#3cc97a' : '#9a8fd0');
      this.targets.length = 0; return this.reveal <= 0 ? this.done : null;
    }
    for (const p of this.pucks) p.cool -= dt;
    // partner (and an AI teammate playing your side) flicks at a skill-based pace with a little aim wobble
    for (let i = this.o.ai ? 0 : 1; i < 2; i++) {
      this.aiT[i] -= dt; if (this.aiT[i] > 0) continue;
      const mine = i === 0, solo = !this.o.ai, hard = this.o.hard; this.aiT[i] = mine ? rr(1.4, 2.2) : solo ? (hard ? rr(2, 2.6) : rr(3.5, 4.5)) : hard ? rr(1, 1.5) : rr(1.6, 2.4);
      const me = this.pucks[i], them = this.pucks[1 - i], err = rr(-1, 1) * (mine ? 0.9 - this.o.skill * 0.6 : solo ? (hard ? 0.4 : 0.6) : hard ? 0.2 : 0.4);
      const ang = Math.atan2(them.z - me.z, them.x - me.x) + err;
      this.launch(i, Math.cos(ang), Math.sin(ang), mine ? LAUNCH * 0.95 : solo ? (hard ? 0.44 : this.reply ? 0.4 : 0.24) : hard ? 0.52 : 0.46); if (!mine) this.reply = false;
    }
    const n = Math.max(1, Math.ceil(dt / 0.012)); for (let k = 0; k < n; k++) this.step(dt / n);
    for (const p of this.pucks) p.g.position.set(p.x, 0, p.z);
    const out = p => Math.hypot(p.x, p.z) > RING;
    if (out(b)) { this.finish(true, 'ring'); this.o.sfx && this.o.sfx('fall'); }
    else if (out(a)) { this.finish(false, 'ring'); this.o.sfx && this.o.sfx('fall'); }
    else if (this.t >= TIME) this.finish(Math.hypot(a.x, a.z) <= Math.hypot(b.x, b.z) + (this.flicks ? 0.03 : 0), 'time');
    this.targets.length = 0; if (!this.o.ai) this.targets.push(this.hit);
    drawTimer(this.timer, this.title, this.o.ai ? `${this.o.name} is duelling ${this.o.rivalName}...` : `Flick your finger! Or look at ${this.o.rivalName} and pinch.`, TIME - this.t, '', '#ff4f8b');
    return null;
  }
}
