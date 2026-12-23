// Shared bits for the view panels: crisp cards painted once on a canvas, and a soft button.
import * as THREE from 'three';
export const FONT = 'Inter, system-ui, sans-serif';
export function rr(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
export function panel(pw, ph, w, h, draw, order = 985) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false })); m.renderOrder = order;
  m.redraw = d => { g.clearRect(0, 0, w, h); (d || draw)(g, w, h); tex.needsUpdate = true; }; m.redraw(); return m;
}
export function button(text, color, pw = 0.3, ph = 0.08) {
  const m = panel(pw, ph, 640, Math.round(640 * ph / pw), (g, w, h) => { rr(g, 6, 6, w - 12, h - 12, h * 0.42); const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#22304f'); l.addColorStop(1, '#0c1428'); g.fillStyle = l; g.fill(); g.lineWidth = 7; g.strokeStyle = color; g.stroke(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${Math.round(h * 0.42)}px ${FONT}`; g.fillText(text, w / 2, h * 0.52); });
  m.userData = { gazeable: true, dwell: true, dwellTime: 1.5, sys: 'views', lift: true }; return m;
}
