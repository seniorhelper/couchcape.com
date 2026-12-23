// Heart HUD: world-space panel that lazily follows your view (never head-locked).
// Redraws its canvas only when values change.
import * as THREE from 'three';
import { bus } from './core.js';
import { paintGlass, fitText, wrapText, FONT } from './menu.js';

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
    this.cv = document.createElement('canvas'); this.cv.width = 1024; this.cv.height = 192;
    this.g = this.cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, fog: false, toneMapped: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.135), mat);
    this.mesh.renderOrder = 998;
    rig.add(this.mesh);
    this.quiet = false; this.yaw = 0; this.toast = ''; this.toastT = 0;
    // dialog / subtitles panel (guide lines, taunts) — below eye line, readable size
    this.dc = document.createElement('canvas'); this.dc.width = 1024; this.dc.height = 220;
    this.dg = this.dc.getContext('2d');
    this.dtex = new THREE.CanvasTexture(this.dc); this.dtex.colorSpace = THREE.SRGBColorSpace;
    this.dlg = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.193), new THREE.MeshBasicMaterial({ map: this.dtex, transparent: true, depthTest: false, fog: false, toneMapped: false }));
    this.dlg.renderOrder = 998; this.dlg.visible = false; rig.add(this.dlg); this.dlgT = 0;
    bus.on('say', ({ who, text, secs }) => this.sayDraw(who, text, secs));
    bus.on('hud', h => this.draw(h));
    bus.on('toast', t => { this.toast = String(t); this.toastT = Math.max(2.5, Math.min(7, this.toast.length * 0.07)); if (this.last) this.draw(this.last); });
  }
  draw(h) {
    this.last = h;
    const g = this.g; g.clearRect(0, 0, 1024, 192);
    g.textAlign = 'left'; g.textBaseline = 'middle';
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
    if (this.toast) {
      g.font = '700 32px ' + FONT; const w = Math.min(1000, g.measureText(this.toast).width + 90);
      g.save(); g.translate(512 - w / 2, 128); paintGlass(g, w, 62, '#ffd84d', { r: 30, pad: 4, glow: 5, line: 3 }); g.restore();
      g.fillStyle = '#ffffff'; g.textAlign = 'center'; fitText(g, this.toast, 512, 160, 930, 32); g.textAlign = 'left';
    }
    this.tex.needsUpdate = true;
  }
  sayDraw(who, text, secs) {
    const g = this.dg, tint = who === 'Echo' || text.startsWith('Echo:') ? '#b58cff' : '#ff7fae'; g.clearRect(0, 0, 1024, 220);
    paintGlass(g, 1024, 220, tint, { r: 40, pad: 8, glow: 7, line: 3, alpha: 0.9, tint: 0.16 });
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = tint; g.font = '800 32px ' + FONT; g.fillText(who, 42, 56);
    g.fillStyle = '#ffffff'; g.font = '500 32px ' + FONT; const long = g.measureText(text).width > 2700; if (long) g.font = '500 26px ' + FONT;
    wrapText(g, text, 42, 98, 940, long ? 32 : 40, long ? 4 : 3);
    this.dtex.needsUpdate = true; this.dlgT = secs;
  }
  update(dt) {
    if (this.dlgT > 0) { this.dlgT -= dt; } this.dlg.visible = this.dlgT > 0 && !this.quiet; // quiet: Hand School shows its own card there
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) { this.toast = ''; if (this.last) this.draw(this.last); } }
    // lazy follow: only re-center when you look more than ~35° away
    _e.setFromQuaternion(this.camera.quaternion);
    let d = _e.y - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(d) > 0.6) this.yaw += d * Math.min(1, dt * 3);
    _f.set(Math.sin(this.yaw) * -1, 0, -Math.cos(this.yaw));
    _p.copy(this.camera.position).addScaledVector(_f, 1.4); _p.y += 0.42;
    this.mesh.position.lerp(_p, Math.min(1, dt * 8));
    this.mesh.rotation.set(0.28, this.yaw, 0, 'YXZ'); // seat space: lookAt() would need world positions and turned the panel away in most places
    if (this.dlg.visible) {
      _p.copy(this.camera.position).addScaledVector(_f, 1.3); _p.y -= 0.38;
      this.dlg.position.lerp(_p, Math.min(1, dt * 8));
      this.dlg.rotation.set(-0.28, this.yaw, 0, 'YXZ');
    }
  }
}
