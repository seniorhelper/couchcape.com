// Wayfinder: the wrist menu. Tap your watch and a map of places plus the action buttons opens,
// locked in the world in front of you. Look at one and pinch (or just hold your gaze)
// → a gentle fade-hop takes you there. No vection, no nausea.
import * as THREE from 'three';
import { bus } from './core.js';
import { SFX } from './audio.js';
import { panel, dropPanel, backing, paintGlass, fitText, wrapText, drawIcon, FONT } from './menu.js';

const TW = 0.42, TH = 0.2, AW = 0.262, AH = 0.112, GAP = 0.018;
const ICONS = { page: 'globe', mode: 'mask', missions: 'target', board: 'dice', signs: 'hand', settings: 'gear', players: 'people', pause: 'pause', school: 'school' };
function placeTile(d) {
  return panel(TW, TH, (g, W, H) => {
    const color = d.locked ? '#8a94ad' : d.color || '#7cf4ff';
    paintGlass(g, W, H, color, d.locked ? { r: 36, glow: 4, tint: 0.08, top: '#2a3040', mid: '#1b2130', bottom: '#11151f' } : { r: 36, tint: 0.55, glow: 10 });
    if (!d.locked) { g.save(); g.globalAlpha = 0.16; g.fillStyle = color; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(W - 60 - i * 34, H + 20 - i * 8, 92 - i * 20, 0, 7); g.fill(); } g.restore(); } // soft hills
    g.textBaseline = 'alphabetic'; g.fillStyle = d.locked ? '#d5dbe8' : '#ffffff'; fitText(g, d.name, 34, d.locked ? 66 : 92, W - 68 - (d.locked ? 40 : 0), 42, 800);
    g.fillStyle = d.locked ? '#ffd97a' : '#dbe8ff'; g.font = `600 ${d.locked ? 25 : 28}px ${FONT}`; wrapText(g, d.locked ? d.lockMsg || (d.id === 'boss' ? 'Clear 3 districts to unlock' : d.sub || 'Locked') : d.sub || '', 34, d.locked ? 104 : 134, W - 64, 29, d.locked ? 3 : 2);
    if (d.locked) drawIcon(g, 'lock', W - 44, 50, 38, '#ffd97a'); else if (/✓/.test(d.sub || '')) drawIcon(g, 'check', W - 48, 48, 44, '#8cffb0');
  }, 996);
}
function actionTile(a) { return panel(AW, AH, (g, W, H) => { paintGlass(g, W, H, a.color || '#7cf4ff', { r: 30, glow: 7, line: 3, tint: 0.3 }); drawIcon(g, ICONS[a.action] || 'dot', W / 2, 40, 42, '#ffffff', a.color); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; fitText(g, a.label, W / 2, H - 30, W - 36, 28); }, 996); }

const _p = new THREE.Vector3(), _f = new THREE.Vector3();

export class Wayfinder {
  constructor(scene, camera, rig) {
    this.scene = scene; this.camera = camera; this.rig = rig;
    this.panel = new THREE.Group(); this.panel.visible = false; scene.add(this.panel);
    this.buttons = []; this.actions = []; this.extra = []; this.targets = []; this.open = false; this.openT = 0; this.busy = false;
    this.dests = []; this.acts = []; this.dirty = true; this.accent = '#7cf4ff'; this.schoolTile = false; // set by gestures.js: adds the Hand School button
    // fade veil for travel hops
    this.veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: 0xbfe2ff, transparent: true, opacity: 0, depthTest: false }));
    this.veil.position.z = -0.2; this.veil.renderOrder = 1000; this.veil.visible = false; camera.add(this.veil);
  }
  setAccent(css) { this.accent = css; this.dirty = true; }
  // The lists are only drawn when the panel is shown, so updating them mid-flight costs nothing.
  setDestinations(list) { this.dests = list; this.dirty = true; if (this.open) this.build(); } // [{id,name,sub,pos,look,color,locked,lockMsg}]
  setActions(list) { this.acts = list; this.dirty = true; if (this.open) this.build(); }         // [{action, label, color}] up to 9
  build() {
    for (const m of this.targets) dropPanel(m); for (const m of this.extra) dropPanel(m); this.buttons = []; this.actions = []; this.extra = []; this.dirty = false;
    const acts = this.schoolTile ? this.acts.concat({ action: 'school', label: 'Hand School', color: '#6dffb0' }) : this.acts, D = this.dests;
    const cols = 3, rows = Math.ceil(D.length / cols), per = acts.length > 5 ? Math.ceil(acts.length / 2) : Math.max(1, acts.length), aRows = Math.ceil(acts.length / per);
    const w = Math.max(cols * (TW + GAP), per * (AW + GAP)) + 0.08, h = rows * (TH + GAP) + aRows * (AH + GAP) + 0.17, top = h / 2;
    const back = backing(w, h, this.accent); back.position.z = -0.014; this.panel.add(back);
    const head = panel(w - 0.08, 0.07, (g, W, H) => { g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.shadowColor = this.accent; g.shadowBlur = 14; g.font = `800 46px ${FONT}`; g.fillText('Where to, hero?', 16, H / 2 + 3); g.shadowBlur = 0; g.textAlign = 'right'; g.fillStyle = '#b9cdf0'; g.font = `600 27px ${FONT}`; g.fillText('Tap your watch to close', W - 16, H / 2 + 3); }, 995); head.position.set(0, top - 0.062, 0); this.panel.add(head); this.extra.push(back, head);
    D.forEach((d, i) => {
      const m = placeTile(d), r = Math.floor(i / cols), n = Math.min(cols, D.length - r * cols); m.position.set(((i % cols) - (n - 1) / 2) * (TW + GAP), top - 0.11 - TH / 2 - r * (TH + GAP), 0.012);
      m.userData = { gazeable: true, dwell: true, dest: d, wayButton: true, lift: true, z0: 0.012 }; this.panel.add(m); this.buttons.push(m);
    });
    acts.forEach((a, i) => {
      const m = actionTile(a), r = Math.floor(i / per), n = Math.min(per, acts.length - r * per); m.position.set(((i % per) - (n - 1) / 2) * (AW + GAP), top - 0.125 - rows * (TH + GAP) - AH / 2 - r * (AH + GAP), 0.012);
      m.userData = a.action === 'school' ? { gazeable: true, dwell: true, sys: 'gestures', gesture: 'school', lift: true, z0: 0.012 } : { gazeable: true, dwell: true, action: a.action, wayButton: false, lift: true, z0: 0.012 };
      this.panel.add(m); this.actions.push(m);
    });
    this.targets = this.buttons.concat(this.actions);
  }
  get gazeTargets() { return this.targets; }
  show() {
    if (this.busy) return;
    if (this.dirty) this.build();
    // spawn in front of your gaze, then lock in the world (studio practice: never wrist-locked)
    this.camera.getWorldPosition(_p); this.camera.getWorldDirection(_f); _f.y = Math.max(-0.2, Math.min(0.2, _f.y)); _f.normalize();
    this.panel.position.copy(_p).addScaledVector(_f, 1.3);
    this.panel.lookAt(_p);
    this.panel.visible = true; this.open = true; this.openT = 0; SFX.select();
    bus.emit('wayfinderOpen'); bus.emit('panelOpen');
  }
  hide() { this.panel.visible = false; this.open = false; }
  toggle() { if (this.open) this.hide(); else this.show(); }
  go(dest) {
    if (this.busy || dest.locked) return;
    this.hide(); this.busy = true; SFX.select();
    this.hop = { t: 0, dest, moved: false }; this.veil.visible = true;
  }
  update(dt) {
    if (this.open) { this.openT += dt; if (this.openT > 30) this.hide(); }
    const h = this.hop; if (!h) return;            // driven by the XR frame loop (window rAF pauses in VR)
    h.t += dt; const m = this.veil.material, d = h.dest;
    if (h.t < 0.3) m.opacity = h.t / 0.3;          // soft sky-blue fade — no black-out, no flash
    else if (!h.moved) {
      m.opacity = 1; h.moved = true;
      this.rig.position.copy(d.pos);
      if (d.look) { this.rig.lookAt(d.look.x, this.rig.position.y, d.look.z); this.rig.rotateY(Math.PI - (this.rig.userData.yawBias || 0)); } // the view opens where your chair faces
      bus.emit('arrived', d);
    } else if (h.t < 0.7) m.opacity = 1 - (h.t - 0.4) / 0.3;
    else { m.opacity = 0; this.veil.visible = false; this.busy = false; this.hop = null; }
  }
}
