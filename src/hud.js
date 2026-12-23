// Heart HUD: world-space panel that lazily follows your view (never head-locked).
// Redraws its canvas only when values change.
import * as THREE from 'three';
import { bus } from './core.js';
import { paintGlass, fitText, FONT } from './menu.js';

const CAP = { low: [-0.5, 0], under: [-0.7, 0], high: [0.22, 0.24] }; // metres from the eyes at 1.3 m, and a turn to the left (rad)
const CAP_W = 1190, CAP_FONT = '600 38px ' + FONT;

const _p = new THREE.Vector3(), _f = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ');

function heartPath(g, x, y, s) {
  g.beginPath();
  g.moveTo(x, y + s * 0.3);
  g.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3);
  g.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s);
  g.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3);
  g.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3);
  g.closePath();
}

export class HUD {
  constructor(camera, rig) {
    this.camera = camera; this.rig = rig;
    this.cv = document.createElement('canvas'); this.cv.width = 1024; this.cv.height = 256;
    this.g = this.cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, fog: false, toneMapped: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.18).translate(0, -0.0225, 0), mat);
    this.mesh.renderOrder = 998;
    rig.add(this.mesh);
    this.quiet = this.tucked = this.jump = false; this.yaw = 0; this.toast = ''; this.toastT = 0;
    // subtitles: a slim strip of dark glass, two lines at most, low in a comfortable view. slot 'low' is the usual place;
    // 'under' sits below open panels; 'high' clears the space in front of your chest (toy, finger arena)
    this.dc = document.createElement('canvas'); this.dc.width = 1280; this.dc.height = 144;
    this.dg = this.dc.getContext('2d');
    this.dtex = new THREE.CanvasTexture(this.dc); this.dtex.colorSpace = THREE.SRGBColorSpace;
    this.dlg = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.0855), new THREE.MeshBasicMaterial({ map: this.dtex, transparent: true, depthTest: false, fog: false, toneMapped: false }));
    this.dlg.renderOrder = 998; this.dlg.visible = false; rig.add(this.dlg); this.dlgT = 0; this.slot = 'low'; this.pages = []; this.page = 0; this.pageT = 0; this.cy = CAP.low[0]; this.cw = 0;
    bus.on('say', ({ who, text, secs }) => this.sayDraw(who, text, secs));
    bus.on('sayTime', secs => this.retime(secs)); bus.on('sayEnd', () => { this.dlgT = 0; });
    bus.on('hud', h => this.draw(h));
    bus.on('toast', t => { this.toast = String(t); this.toastT = Math.max(2.5, Math.min(7, this.toast.length * 0.07)); if (this.last) this.draw(this.last); });
  }
  draw(h) {
    this.last = h;
    const g = this.g; g.clearRect(0, 0, 1024, 256);
    g.textAlign = 'left'; g.textBaseline = 'middle';
    if (!this.tucked) this.bar(g, h);
    if (this.toast) this.toastDraw(g);
    this.tex.needsUpdate = true;
  }
  bar(g, h) {
    paintGlass(g, 1024, 126, '#7cf4ff', { r: 56, pad: 8, glow: 7, line: 3, alpha: 0.62, tint: 0.1 });
    for (let i = 0; i < h.containers; i++) {
      const x = 74 + i * 70, y = 28, s = 62;
      heartPath(g, x, y, s); g.fillStyle = 'rgba(20,10,30,0.75)'; g.fill();
      const fill = THREE.MathUtils.clamp(h.hp - i, 0, 1);
      if (fill > 0) {
        const c = g.createLinearGradient(0, y, 0, y + s); c.addColorStop(0, '#ff9cc0'); c.addColorStop(0.45, '#ff4f8b'); c.addColorStop(1, '#b81e5c');
        g.save(); heartPath(g, x, y, s); g.clip(); g.fillStyle = c; g.fillRect(x - s * 0.5, y, s * fill, s);
        g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.ellipse(x - s * 0.22, y + s * 0.26, s * 0.12, s * 0.08, -0.5, 0, 7); g.fill(); g.restore();
      }
      heartPath(g, x, y, s); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,0.9)'; g.stroke();
    }
    g.fillStyle = '#ffe07a'; g.font = '700 44px ' + FONT; g.fillText('✦ ' + h.sparks, 640, 65);
    g.fillStyle = '#9ff0ff'; g.fillText('↻ ' + Math.max(0, h.comebacks), 858, 65);
  }
  /** short notes under the hearts bar: big type, split over two even lines when long */
  toastDraw(g) {
    const t = this.toast; g.font = '700 42px ' + FONT; let a = t, b = '';
    if (g.measureText(t).width > 900) { const m = t.length / 2; let cut = -1; for (let i = t.indexOf(' '); i > 0; i = t.indexOf(' ', i + 1)) if (cut < 0 || Math.abs(i - m) < Math.abs(cut - m)) cut = i; if (cut > 0) { a = t.slice(0, cut); b = t.slice(cut + 1); } }
    const w = Math.min(1016, Math.max(g.measureText(a).width, b ? g.measureText(b).width : 0) + 90), h = b ? 122 : 72;
    g.save(); g.translate(512 - w / 2, 128); paintGlass(g, w, h, '#ffd84d', { r: 34, pad: 4, glow: 5, line: 3 }); g.restore();
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; if (b) { fitText(g, a, 512, 167, 960, 42); fitText(g, b, 512, 215, 960, 42); } else fitText(g, a, 512, 166, 930, 42); g.textAlign = 'left';
  }
  /** split a line into two-line pages; each stays up in proportion to its length */
  sayDraw(who, text, secs) {
    const g = this.dg; text = String(text).replace(/^Echo: /, ''); g.font = CAP_FONT; const pages = []; let rows = [], line = '', room = CAP_W - this.nameWidth(who);
    for (const w of text.split(' ')) { const t = line ? line + ' ' + w : w; if (line && g.measureText(t).width > room) { rows.push(line); line = w; room = CAP_W; if (rows.length === 2) { pages.push(rows); rows = []; } } else line = t; }
    if (line) rows.push(line); if (rows.length) pages.push(rows);
    // a last page with one or two stray words reads badly: hand it a few words from the page before
    const n = pages.length, last = pages[n - 1]; if (n > 1 && last.length === 1 && last[0].length < 22) { const p = pages[n - 2], ws = p[1].split(' '), k = Math.ceil(ws.length / 2); last[0] = ws.slice(k).join(' ') + ' ' + last[0]; p[1] = ws.slice(0, k).join(' '); }
    this.who = who; this.pages = pages; this.page = 0; this.chars = text.length || 1; this.retime(secs); this.paintPage();
  }
  retime(secs) { this.dlgT = this.dlgAll = secs; this.nextPage(); }
  nextPage() { let c = 0; for (let i = this.page + 1; i < this.pages.length; i++) for (const r of this.pages[i]) c += r.length + 1; this.pageT = c ? Math.max(0.2, this.dlgAll * c / this.chars) : -1; } // time left on the clock when the page turns
  nameWidth(who) { const g = this.dg; g.font = '800 38px ' + FONT; const w = g.measureText(who).width + 24; g.font = CAP_FONT; return w; }
  paintPage() {
    const g = this.dg, who = this.who, rows = this.pages[this.page] || [], tint = who === 'Echo' || who === 'Narrowmere' ? '#c3a2ff' : who === 'Odessa' ? '#ff9cc4' : '#8fe9ff', nw = this.page ? 0 : this.nameWidth(who); g.clearRect(0, 0, 1280, 144);
    g.font = CAP_FONT; let w = 0; rows.forEach((r, i) => { w = Math.max(w, g.measureText(r).width + (i ? 0 : nw)); }); const W = Math.min(1276, w + 76), H = rows.length > 1 ? 136 : 80, x = 640 - W / 2, y = 72 - H / 2;
    g.fillStyle = 'rgba(8,13,28,0.8)'; g.beginPath(); g.roundRect(x, y, W, H, 34); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 2; g.beginPath(); g.roundRect(x + 1, y + 1, W - 2, H - 2, 33); g.stroke();
    g.textAlign = 'left'; g.textBaseline = 'middle'; const one = rows.length < 2, y0 = one ? 74 : 45, left = one ? x + 38 : 640 - w / 2;
    if (nw) { g.font = '800 38px ' + FONT; g.fillStyle = tint; g.fillText(who, left, y0); g.font = CAP_FONT; }
    g.fillStyle = '#ffffff'; rows.forEach((r, i) => g.fillText(r, left + (i ? 0 : nw), y0 + i * 56));
    this.dtex.needsUpdate = true;
  }
  update(dt) {
    if (this.dlgT > 0) { this.dlgT -= dt; if (this.pageT > 0 && this.dlgT <= this.pageT && this.page + 1 < this.pages.length) { this.page++; this.nextPage(); this.paintPage(); } }
    const cap = this.dlgT > 0 && !this.quiet, fresh = cap && !this.dlg.visible; this.dlg.visible = cap; // quiet: Hand School shows its own card
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) { this.toast = ''; if (this.last) this.draw(this.last); } }
    // an open panel or the hero line-up: the hearts step aside and only short notes show, above the panel
    const tuck = this.slot === 'under'; if (tuck !== this.tucked) { this.tucked = tuck; this.jump = true; if (this.last) this.draw(this.last); }
    this.mesh.visible = !tuck || !!this.toast;
    // lazy follow: only re-center when you look more than ~35° away
    _e.setFromQuaternion(this.camera.quaternion);
    let d = _e.y - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(d) > 0.6) this.yaw += d * Math.min(1, dt * 3);
    _f.set(Math.sin(this.yaw) * -1, 0, -Math.cos(this.yaw));
    _p.copy(this.camera.position).addScaledVector(_f, 1.4); _p.y += tuck ? 0.74 : 0.42;
    this.mesh.position.lerp(_p, this.jump ? 1 : Math.min(1, dt * 8)); this.jump = false;
    this.mesh.rotation.set(tuck ? 0.46 : 0.28, this.yaw, 0, 'YXZ'); // seat space: lookAt() would need world positions and turned the panel away in most places
    if (this.dlg.visible) {
      const s = CAP[this.slot] || CAP.low, k = fresh ? 1 : Math.min(1, dt * 6); this.cy += (s[0] - this.cy) * k; this.cw += (s[1] - this.cw) * k;
      const y = this.yaw + this.cw; _p.set(-Math.sin(y) * 1.3, this.cy, -Math.cos(y) * 1.3).add(this.camera.position);
      this.dlg.position.lerp(_p, fresh ? 1 : Math.min(1, dt * 8));
      this.dlg.rotation.set(Math.atan2(this.cy, 1.3) * 0.9, y, 0, 'YXZ');
    }
  }
}
