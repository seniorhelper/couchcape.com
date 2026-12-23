// "How do you want to play?" Three cards, each with the real thing moving on it. Pinch one or hold your gaze.
import * as THREE from 'three';
import { panel, button, rr, FONT } from './panel.js';
import { poseHand } from '../herohands.js';

const _m = new THREE.Matrix4(), _w = new THREE.Matrix4(), _p = new THREE.Vector3(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), CU = [0, 0, 0, 0, 0];
const W = 0.46, H = 0.64, CARDS = [
  { id: 'body', name: 'Full Body', line1: 'Look down: you ARE the hero.', line2: 'Suit, arms and cape move with you.', color: '#5ad1ff', a: '#1d4f8f', b: '#0a1530' },
  { id: 'hand', name: 'Hand Hero', line1: 'Your hand turns into the hero.', line2: 'Fingers are legs. Flick to kick!', color: '#ffb03a', a: '#8a3f16', b: '#24100c' },
  { id: 'toy', name: 'Pinch Toy', line1: 'Pick up a tiny hero and fly it.', line2: 'Where the toy goes, you go.', color: '#8cff6a', a: '#1f6b3c', b: '#07201a' }];

function paint(g, w, h, c, on) {
  rr(g, 10, 10, w - 20, h - 20, 56); g.save(); g.clip(); const l = g.createLinearGradient(0, 0, 0, h * 0.72); l.addColorStop(0, c.b); l.addColorStop(1, c.a); g.fillStyle = l; g.fillRect(0, 0, w, h);
  g.save(); g.translate(w / 2, h * 0.38); for (let i = 0; i < 22; i++) { g.rotate(Math.PI / 11); g.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.018)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, -w * 0.13); g.lineTo(w, w * 0.13); g.fill(); } g.restore(); // comic sunburst
  const r = g.createRadialGradient(w / 2, h * 0.38, 10, w / 2, h * 0.38, w * 0.62); r.addColorStop(0, 'rgba(255,255,255,0.30)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h * 0.75);
  if (c.id === 'hand') { g.save(); g.translate(w / 2, h * 0.41); g.fillStyle = 'rgba(255,214,160,0.16)'; rr(g, -78, -30, 156, 170, 60); g.fill(); for (let i = 0; i < 4; i++) { rr(g, -76 + i * 40, -178 + Math.abs(i - 1.4) * 26, 33, 210, 17); g.fill(); } g.save(); g.translate(-70, 60); g.rotate(-0.75); rr(g, -18, -130, 36, 150, 18); g.fill(); g.restore(); g.restore(); }
  for (let y = 0; y < 9; y++) for (let x = 0; x < 26; x++) { const k = y / 9; g.fillStyle = `rgba(0,0,0,${0.16 * k})`; g.beginPath(); g.arc(x * 26 + (y & 1) * 13, h * 0.52 + y * 14, 5 * k + 1, 0, 7); g.fill(); } // halftone
  g.fillStyle = 'rgba(7,11,24,0.94)'; g.fillRect(0, h * 0.7, w, h * 0.3); g.fillStyle = c.color; g.fillRect(0, h * 0.7, w, 8); g.restore();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = `800 72px ${FONT}`; g.fillText(c.name, w / 2, h * 0.775); g.font = `600 34px ${FONT}`; g.fillStyle = '#d5def2'; g.fillText(c.line1, w / 2, h * 0.86); g.fillText(c.line2, w / 2, h * 0.91);
  rr(g, 10, 10, w - 20, h - 20, 56); g.lineWidth = on ? 18 : 7; g.strokeStyle = on ? '#ffffff' : c.color; g.stroke(); if (on) { rr(g, 22, 22, w - 44, h - 44, 46); g.lineWidth = 7; g.strokeStyle = c.color; g.stroke(); }
}

export class Chooser {
  constructor(ctx, minis) { this.ctx = ctx; this.minis = minis; this.open = false; this.gaze = []; this.age = 0; this.built = false; this.hover = null; this.from = new THREE.Vector3(); }
  build() {
    this.built = true; const root = this.root = new THREE.Group(); root.name = 'playStyle'; root.visible = false; this.ctx.seat.add(root); const cw = 640, ch = Math.round(640 * H / W);
    this.cards = CARDS.map((c, i) => { const m = panel(W, H, cw, ch, (g, w, h) => paint(g, w, h, c, false), 984), a = (i - 1) * 0.4; m.position.set(Math.sin(a) * 1.25, 0, -Math.cos(a) * 1.25); m.rotation.y = -a; m.userData = { gazeable: true, dwell: true, dwellTime: 1.7, sys: 'views', card: c.id, lift: true, c }; root.add(m); return m; });
    const t = panel(1.05, 0.13, 1536, 190, (g, w, h) => { g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 104px ${FONT}`; g.lineJoin = 'round'; g.lineWidth = 26; g.strokeStyle = 'rgba(7,11,24,0.9)'; g.strokeText('How do you want to play?', w / 2, h / 2); g.fillStyle = '#fff'; g.fillText('How do you want to play?', w / 2, h / 2); }); t.position.set(0, 0.42, -1.27); root.add(t);
    this.arenaBtn = button('Flick Arena', '#ffb03a', 0.36, 0.085); this.arenaBtn.position.set(0.2, -0.405, -1.2); this.arenaBtn.rotation.x = -0.22; this.keepBtn = button('Keep this one', '#ff7fb0', 0.36, 0.085); this.keepBtn.position.set(-0.2, -0.405, -1.2); this.keepBtn.rotation.x = -0.22; this.arenaBtn.userData.arena = true; this.keepBtn.userData.keep = true; root.add(this.arenaBtn, this.keepBtn); this.gaze.length = 0;
    this.gloves = [0, 1, 2].map(() => ({ mesh: null, bones: Array.from({ length: 26 }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }) })); for (const g of this.gloves) g.mw = g.bones.map(b => b.matrixWorld);
  }
  gloveMeshes(on) { // the preview arms borrow your own gauntlets' geometry and materials
    const S = this.ctx.hands.hero.sides; this.gloves.forEach((g, i) => { if (g.mesh) { this.root.remove(g.mesh); g.mesh.skeleton.dispose(); g.mesh = null; } if (!on) return; const src = S[i === 0 ? 0 : 1].mesh; const m = new THREE.SkinnedMesh(src.geometry, src.material); m.bindMode = THREE.DetachedBindMode; m.bind(new THREE.Skeleton(g.bones, S[i === 0 ? 0 : 1].skeleton.boneInverses), new THREE.Matrix4()); m.frustumCulled = false; m.renderOrder = 1; this.root.add(m); g.mesh = m; });
  }
  show(current) {
    if (!this.built) this.build(); const { ctx } = this, cam = ctx.camera; this.open = true; this.age = 0; this.hover = null; this.current = current; _e.setFromQuaternion(cam.quaternion, 'YXZ'); this.root.position.copy(cam.position); this.root.position.y += clampPitch(_e.x) - 0.03; this.root.rotation.set(0, _e.y, 0); this.root.visible = true; ctx.rig.getWorldPosition(this.from);
    this.gloveMeshes(true); for (const m of this.cards) m.redraw((g, w, h) => paint(g, w, h, m.userData.c, m.userData.card === current)); this.gaze.length = 0; this.gaze.push(...this.cards, this.arenaBtn, this.keepBtn);
    this.minis.forEach((m, i) => { m.side.value = 0; m.setHeight(0.23); m.root.scale.setScalar(1); m.root.visible = true; this.cards[i ? 1 : 2].add(m.root); m.s = m.sv = 0; for (const k in m.want) m.want[k] = 0; }); ctx.bus.emit('panelOpen'); ctx.SFX.container?.(); ctx.flight.cruise = false;
  }
  hide() { if (!this.open) return; this.open = false; this.root.visible = false; this.gaze.length = 0; this.gloveMeshes(false); for (const m of this.minis) m.root.visible = false; }
  glove(i, card, x, y, z, rx, ry, rz, sc, s) { const g = this.gloves[i]; if (!g.mesh) return; card.updateMatrix(); _w.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.setScalar(sc)).premultiply(card.matrix); poseHand(g.mw, _w, CU, 0.12, s); g.mw[25].copy(g.mw[0]); }
  update(dt, t) {
    if (!this.open) return; this.age += dt; const { ctx } = this, calm = !!ctx.settings.reduceEffects, k = 1 - Math.pow(1 - Math.min(1, this.age * 2.4), 3); this.root.scale.setScalar(0.7 + 0.3 * k); const [A, B, C] = this.cards;
    const h = ctx.gaze.hit, hv = h && h.userData.card ? h : null; if (hv !== this.hover) { this.hover = hv; if (hv) ctx.SFX.uiHover?.(); }
    // 1: your own arms, fists up, one two punches
    for (let i = 0; i < 2; i++) { const p = Math.max(0, Math.sin(t * 2.6 + i * Math.PI)) ** 3, o = 0.5 + 0.5 * Math.sin(t * 0.9), sg = i ? 1 : -1; CU[0] = 0.7 - 0.3 * o; for (let f = 1; f < 5; f++) CU[f] = 0.92 - 0.75 * o * (1 - p); this.glove(i, A, sg * (0.092 - 0.012 * p), 0.09 + 0.045 * p, 0.07, Math.PI / 2 - 0.12, 0, sg * (0.1 - 0.05 * p), 0.66, i); }
    // 2: the hand hero runs, kicks, rolls
    { const m = this.minis[1], u = t % 6, w = m.want, run = Math.sin(t * 7); w.fist = u > 4.6 && u < 5.5 ? 1 : 0; w.legL = u < 3 ? run * 0.8 : 0; w.legR = u < 3 ? -run * 0.8 : 0; w.armL = u < 3 ? Math.max(0, -run) * 0.4 : 0.1; w.armR = u < 3 ? Math.max(0, run) * 0.4 : 0.1; if (u > 3.3 && !this.k1) { this.k1 = true; m.kickLeg = 'L'; m.kick = 1; m.bounce(1.4); } if (u < 1) this.k1 = false; m.root.position.set(0, 0.085 + Math.abs(run) * 0.008 * (u < 3), 0.11); m.root.rotation.set(0, 0.55 + 0.35 * Math.sin(t * 0.8), 0); }
    // 3: a hand flying the figure around
    { const a = t * 1.3, x = Math.sin(a) * 0.06 - 0.03, y = 0.135 + Math.sin(a * 2) * 0.03; CU[0] = 0.62; CU[1] = 0.62; CU[2] = 0.5; CU[3] = 0.62; CU[4] = 0.72; this.glove(2, C, x + 0.07, y - 0.07, 0.09, 1.0, 0.62, 0.35 + Math.cos(a) * 0.12, 0.56, 1); const g = this.gloves[2], m = this.minis[0]; _p.setFromMatrixPosition(g.mw[4]).add(_v.setFromMatrixPosition(g.mw[9])).multiplyScalar(0.5); _p.applyMatrix4(_m.copy(C.matrix).invert()); m.root.position.copy(_p); const w = m.want; w.fly = 1; w.lean = 1.2; w.bank = -Math.cos(a) * 0.4; m.root.rotation.set(0.1, -0.95 + 0.2 * Math.sin(a), 0); }
    for (const m of this.minis) { m.root.visible = true; m.update(dt, t, calm); m.shadow.visible = m.halo.visible = false; }
    if (this.age > 1 && ctx.rig.getWorldPosition(_v).distanceTo(this.from) > 6 || ctx.way.open || ctx.menus.group.visible || this.age > 45) return 'close';
  }
}
const clampPitch = x => Math.max(-0.25, Math.min(0.2, Math.sin(x) * 0.6));
