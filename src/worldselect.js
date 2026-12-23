// World select: a curved wall of painted world cards in front of the player.
// Extension system: init(ctx) -> { name:'worldselect', open(), close(), isOpen(), gazeTargets, activate, update, onHero }
import * as THREE from 'three';
import { paintGlass } from './menu.js';
import { bus } from './core.js';
import { SFX } from './audio.js';

const WORLDS = [
  { id: 'aurelia', name: 'Aurelia', hook: 'Your home city in the sky', sky: ['#4f8fe0', '#ffd9b0'], accent: '#ffd84d' },
  { id: 'metro', name: 'Big City', hook: 'Stop a robot bank job at golden hour', sky: ['#39508c', '#ffb25e'], accent: '#ffb25e' },
  { id: 'ocean', name: 'Open Ocean', hook: 'Fly the swell and beat the storm', sky: ['#22466e', '#a9d3e6'], accent: '#5fd0ff' },
  { id: 'shatterbelt', name: 'Shatterbelt', hook: 'Rescue miners among drifting rocks', sky: ['#070a1e', '#3b2a5e'], accent: '#8fd3ff' },
  { id: 'mudlark', name: 'Mudlark Hollow', hook: 'A hand-made valley of clay creatures', sky: ['#c9603f', '#ffdca0'], accent: '#e9944f' },
  { id: 'summit', name: 'High Peaks', hook: 'Climbers to save above the clouds', sky: ['#2f6bb8', '#dcecf7'], accent: '#cfe8ff' },
  { id: 'lumen', name: 'Lumen Grid', hook: 'Race light-gates through a neon night', sky: ['#0a0724', '#3a1668'], accent: '#37e8ff' },
  { id: 'paradox', name: 'Paradox Gardens', hook: 'Where your eyes get fooled', sky: ['#5a3d8f', '#ffc7e0'], accent: '#c8a2ff' },
  { id: 'orbit', name: 'Low Orbit', hook: 'Fix a satellite high above Earth', sky: ['#01030b', '#0a1533'], accent: '#9fc4ff' },
  { id: 'boss', name: 'Ever-Glass', hook: 'The final showdown', sky: ['#171033', '#7b5cc4'], accent: '#b58cff' }
];
const CW = 512, CH = 660;

// ---------------------------------------------------------------- card painting
function rng(seed) { let s = seed * 2654435761 % 2147483647 || 7; return () => (s = s * 16807 % 2147483647) / 2147483647; }
function lin(g, y0, y1, stops) { const gr = g.createLinearGradient(0, y0, 0, y1); stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c)); return gr; }
function glow(g, x, y, r, c) { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
function ridge(g, R, base, amp, step, color, bottom = 470) {
  g.fillStyle = color; g.beginPath(); g.moveTo(0, bottom); let x = 0;
  while (x <= CW + step) { g.lineTo(x, base - R() * amp); x += step * (0.6 + R() * 0.8); }
  g.lineTo(CW, bottom); g.closePath(); g.fill();
}
function disc(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
function stars(g, R, n) { for (let i = 0; i < n; i++) disc(g, R() * CW, R() * 380, R() * R() * 2.2 + 0.4, `rgba(255,255,255,${0.35 + R() * 0.65})`); }
function poly(g, pts, c) { g.fillStyle = c; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); }
function clouds(g, R, y, n, c) { g.fillStyle = c; for (let i = 0; i < n; i++) { g.beginPath(); g.ellipse(R() * CW, y + R() * 40, 40 + R() * 80, 9 + R() * 16, 0, 0, Math.PI * 2); g.fill(); } }

function paint(g, w) {
  const R = rng(w.id.length * 31 + w.id.charCodeAt(0) * 7 + w.id.charCodeAt(1));
  g.fillStyle = lin(g, 0, 450, w.sky); g.fillRect(0, 0, CW, 470);
  switch (w.id) {
    case 'aurelia':
      glow(g, 390, 130, 170, 'rgba(255,240,200,0.9)'); clouds(g, R, 330, 14, 'rgba(255,255,255,0.55)');
      for (const [x, y, s] of [[110, 300, 1], [300, 240, 1.3], [430, 330, 0.7]]) {
        poly(g, [[x - 70 * s, y], [x + 70 * s, y], [x + 12 * s, y + 90 * s], [x - 20 * s, y + 70 * s]], '#8a5a52');
        g.fillStyle = '#5fbf62'; g.beginPath(); g.ellipse(x, y, 72 * s, 14 * s, 0, 0, Math.PI * 2); g.fill();
        for (let i = 0; i < 4; i++) { const tx = x - 45 * s + i * 28 * s, h = (35 + R() * 60) * s; g.fillStyle = lin(g, y - h, y, ['#fff6e0', '#d9a8c0']); g.fillRect(tx, y - h, 15 * s, h); disc(g, tx + 7.5 * s, y - h, 10 * s, '#ffd84d'); }
      }
      clouds(g, R, 420, 18, 'rgba(255,255,255,0.8)'); break;
    case 'metro':
      glow(g, 130, 300, 230, 'rgba(255,226,150,0.95)'); disc(g, 130, 300, 34, '#fff3cf');
      for (const [base, hi, col, lit] of [[360, 150, '#7a5a78', 0.12], [400, 210, '#4b3a5c', 0.22], [450, 260, '#241d36', 0.3]]) {
        for (let x = -10; x < CW; ) { const wd = 34 + R() * 48, h = 60 + R() * hi; g.fillStyle = col; g.fillRect(x, base - h, wd, h + 60); g.fillStyle = 'rgba(255,190,110,0.35)'; g.fillRect(x, base - h, 3, h);
          for (let wy = base - h + 10; wy < base - 8; wy += 14) for (let wx = x + 7; wx < x + wd - 6; wx += 11) if (R() < lit) { g.fillStyle = '#ffd58a'; g.fillRect(wx, wy, 4, 6); }
          x += wd + 4; }
      }
      g.fillStyle = '#171327'; g.fillRect(0, 430, CW, 40); g.fillStyle = '#ffb25e'; for (let x = 10; x < CW; x += 60) g.fillRect(x, 449, 28, 3); break;
    case 'ocean':
      glow(g, 370, 210, 160, 'rgba(255,248,220,0.85)'); clouds(g, R, 70, 16, 'rgba(30,48,74,0.55)');
      g.fillStyle = lin(g, 270, 470, ['#3f86a8', '#0c3552', '#051b30']); g.fillRect(0, 270, CW, 200);
      for (let i = 0; i < 240; i++) { const y = 274 + R() * R() * 190, x = R() * CW, len = 6 + (y - 270) * 0.22; g.strokeStyle = `rgba(214,240,255,${0.12 + R() * 0.4})`; g.lineWidth = 1 + (y - 270) / 90; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + len / 2, y - 4, x + len, y); g.stroke(); }
      poly(g, [[90, 352], [200, 352], [182, 380], [108, 380]], '#b8432f'); g.fillStyle = '#f2f0e8'; g.fillRect(130, 322, 38, 30); g.fillStyle = '#222'; g.fillRect(146, 292, 4, 30);
      poly(g, [[330, 430], [352, 400], [392, 392], [428, 408], [446, 392], [444, 420], [470, 430]], '#10283c'); break;
    case 'shatterbelt':
      stars(g, R, 160); glow(g, 380, 140, 150, 'rgba(150,120,255,0.5)'); disc(g, 390, 130, 62, '#6e86b8'); glow(g, 370, 112, 60, 'rgba(220,235,255,0.6)');
      for (let i = 0; i < 22; i++) { const x = R() * CW, y = 150 + R() * 300, r = 8 + R() * R() * 60, pts = []; for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2, rr = r * (0.7 + R() * 0.5); pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.75]); } poly(g, pts, '#4a4358'); poly(g, [pts[5], pts[6], pts[7], [x, y]], '#8d86a0'); if (R() < 0.25) disc(g, x, y, 3, '#7cf4ff'); }
      break;
    case 'mudlark':
      disc(g, 120, 150, 48, '#fff0c0'); clouds(g, R, 120, 8, 'rgba(255,245,220,0.6)');
      ridge(g, R, 320, 90, 70, '#b9693f'); ridge(g, R, 370, 60, 60, '#8f9a48'); ridge(g, R, 430, 40, 50, '#6d7d33');
      for (let i = 0; i < 12; i++) { const x = R() * CW, y = 345 + R() * 90, r = 14 + R() * 24; g.fillStyle = '#6b3f26'; g.fillRect(x - 4, y, 8, 34); disc(g, x, y, r, i % 3 ? '#c9a25a' : '#d9773e'); disc(g, x - r * 0.3, y - r * 0.3, r * 0.45, 'rgba(255,255,255,0.18)'); }
      break;
    case 'summit':
      glow(g, 400, 100, 140, 'rgba(255,255,255,0.9)');
      for (const [x, y, hw, c, s] of [[120, 150, 190, '#7d93b4', '#eef5fc'], [390, 120, 210, '#6a7f9f', '#f7fbff'], [250, 190, 220, '#41546f', '#ffffff']]) {
        poly(g, [[x - hw, 440], [x, y], [x + hw, 440]], c); poly(g, [[x, y], [x + hw, 440], [x + hw * 0.25, 440]], 'rgba(10,25,50,0.28)');
        poly(g, [[x - hw * 0.34, y + 100], [x, y], [x + hw * 0.34, y + 100], [x + hw * 0.16, y + 80], [x + 4, y + 118], [x - hw * 0.18, y + 82]], s);
      }
      clouds(g, R, 390, 30, 'rgba(255,255,255,0.75)');
      for (let i = 0; i < 26; i++) { const x = R() * CW, y = 425 + R() * 40, h = 24 + R() * 36; poly(g, [[x, y - h], [x - h * 0.28, y], [x + h * 0.28, y]], '#163a2c'); }
      break;
    case 'lumen':
      stars(g, R, 70); glow(g, 256, 280, 260, 'rgba(255,79,216,0.45)');
      for (let x = 0; x < CW; x += 40 + R() * 20) { const h = 70 + R() * 190; g.fillStyle = '#10102c'; g.fillRect(x, 360 - h, 34, h); g.strokeStyle = R() < 0.5 ? '#37e8ff' : '#ff4fd8'; g.lineWidth = 2; g.strokeRect(x, 360 - h, 34, h); }
      g.strokeStyle = 'rgba(55,232,255,0.7)'; g.lineWidth = 2; for (let i = -8; i <= 8; i++) { g.beginPath(); g.moveTo(256 + i * 14, 360); g.lineTo(256 + i * 90, 470); g.stroke(); } for (let y = 360; y < 470; y += 8 + (y - 360) * 0.22) { g.beginPath(); g.moveTo(0, y); g.lineTo(CW, y); g.stroke(); }
      for (let i = 0; i < 4; i++) { g.strokeStyle = '#ffe066'; g.lineWidth = 7 - i; g.beginPath(); g.ellipse(120 + i * 90, 210 - i * 34, 44 - i * 8, 58 - i * 10, -0.3, 0, Math.PI * 2); g.stroke(); }
      break;
    case 'paradox':
      clouds(g, R, 100, 10, 'rgba(255,255,255,0.45)');
      for (let i = 0; i < 9; i++) { const x = 70 + i * 46, y = 360 - i * 22; poly(g, [[x, y], [x + 44, y - 12], [x + 82, y + 2], [x + 38, y + 14]], '#f7f1e3'); poly(g, [[x, y], [x + 38, y + 14], [x + 38, y + 44], [x, y + 30]], '#8d6fc0'); poly(g, [[x + 38, y + 14], [x + 82, y + 2], [x + 82, y + 32], [x + 38, y + 44]], '#5d448f'); }
      for (let i = 0; i < 7; i++) { g.strokeStyle = i % 2 ? '#8fe3c8' : '#ff9ec2'; g.lineWidth = 12; g.beginPath(); g.arc(120, 180, 12 + i * 13, i * 0.5, i * 0.5 + 5); g.stroke(); }
      ridge(g, R, 440, 30, 40, '#3f7a6a'); break;
    case 'orbit': {
      stars(g, R, 240); glow(g, 70, 90, 110, 'rgba(255,250,230,0.95)'); disc(g, 70, 90, 16, '#fffdf2');
      const cy = 830; glow(g, 256, cy, 560, 'rgba(120,190,255,0.0)'); g.strokeStyle = 'rgba(120,190,255,0.55)'; g.lineWidth = 16; g.beginPath(); g.arc(256, cy, 498, 0, Math.PI * 2); g.stroke();
      disc(g, 256, cy, 490, lin(g, 330, 470, ['#2f74c8', '#0a2a57'])); g.save(); g.beginPath(); g.arc(256, cy, 490, 0, Math.PI * 2); g.clip();
      for (let i = 0; i < 26; i++) { g.fillStyle = i < 10 ? 'rgba(62,128,80,0.85)' : 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(R() * CW, 355 + R() * 120, 18 + R() * 60, 6 + R() * 18, R(), 0, Math.PI * 2); g.fill(); }
      for (let i = 0; i < 80; i++) disc(g, 300 + R() * 212, 370 + R() * 100, 1.2, '#ffd58a'); g.restore();
      g.save(); g.translate(330, 200); g.rotate(-0.35); g.fillStyle = '#c9a24a'; g.fillRect(-24, -20, 48, 40); g.fillStyle = '#2b4f9e'; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) g.fillRect(s * (34 + i * 22) - 10, -16, 20, 32); g.fillStyle = '#e8edf5'; g.fillRect(-4, -46, 8, 28); disc(g, 0, -48, 12, '#e8edf5'); g.restore(); break;
    }
    case 'boss':
      stars(g, R, 80); glow(g, 256, 230, 250, 'rgba(181,140,255,0.6)');
      for (let i = 0; i < 16; i++) { const x = 256 + (R() - 0.5) * 420, y = 120 + R() * 300, h = 30 + R() * 90; poly(g, [[x, y - h], [x + h * 0.22, y], [x, y + h * 0.3], [x - h * 0.22, y]], `rgba(214,206,255,${0.25 + R() * 0.3})`); }
      poly(g, [[256, 90], [330, 250], [300, 430], [212, 430], [182, 250]], lin(g, 90, 430, ['#efeaff', '#6a4ab0', '#24164a'])); poly(g, [[256, 90], [256, 430], [182, 250]], 'rgba(255,255,255,0.18)');
      disc(g, 236, 215, 8, '#ff9ad8'); disc(g, 276, 215, 8, '#ff9ad8'); break;
  }
  const v = g.createRadialGradient(256, 220, 120, 256, 220, 420); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(5,8,20,0.42)'); g.fillStyle = v; g.fillRect(0, 0, CW, 470);
  // brush grain so it reads as painted rather than flat
  for (let i = 0; i < 900; i++) { g.strokeStyle = R() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'; g.lineWidth = 2 + R() * 3; const x = R() * CW, y = R() * 470; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 8 + R() * 14, y - 2 - R() * 5); g.stroke(); }
}

function fit(g, text, x, y, maxW, size, weight) { let s = size; do { g.font = `${weight} ${s}px Inter, system-ui, sans-serif`; s -= 2; } while (g.measureText(text).width > maxW && s > 18); g.fillText(text, x, y); }
function wrap(g, text, x, y, maxW, lh) { let row = ''; for (const w of text.split(' ')) { if (row && g.measureText(row + w).width > maxW) { g.fillText(row.trim(), x, y); row = ''; y += lh; } row += w + ' '; } g.fillText(row.trim(), x, y); }

export function init(ctx) {
  const root = new THREE.Group(); root.visible = false; ctx.scene.add(root);
  const cards = [], gazeTargets = [];
  let built = false, opened = false, auto = 'idle', autoT = 0, hoverCard = null, age = 0, resting = null, selfOpened = false; // auto: idle -> wait (hero picked) -> chooser (it was seen open) -> done

  const bend = (w, h, radius) => { // plane curved around a vertical axis
    const geo = new THREE.PlaneGeometry(w, h, 12, 1), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = p.getX(i) / radius; p.setX(i, Math.sin(a) * radius); p.setZ(i, radius * (1 - Math.cos(a))); }
    p.needsUpdate = true; geo.computeBoundingSphere(); return geo;
  };
  const R = 2.1;
  function makeCard(w, h, pw, ph) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mesh = new THREE.Mesh(bend(pw, ph, R), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    mesh.renderOrder = 990; root.add(mesh);
    return { cv, g: cv.getContext('2d'), tex, mesh };
  }
  const place = (mesh, angle, y) => { mesh.position.set(Math.sin(angle) * R, y, -Math.cos(angle) * R); mesh.rotation.y = -angle; };
  let title, closeBtn;
  function build() {
    built = true;
    WORLDS.forEach((w, i) => {
      const c = makeCard(CW, CH, 0.56, 0.72), col = i % 5, row = Math.floor(i / 5);
      place(c.mesh, (col - 2) * 0.29, row ? -0.42 : 0.34);
      c.mesh.userData = { gazeable: true, dwell: true, dwellTime: 1.5, sys: 'worldselect', world: w.id };
      c.art = document.createElement('canvas'); c.art.width = CW; c.art.height = 470; paint(c.art.getContext('2d'), w);
      c.w = w; cards.push(c);
    });
    title = makeCard(1024, 128, 1.2, 0.15); place(title.mesh, 0, 0.82);
    paintGlass(title.g, 1024, 128, '#7cf4ff', { r: 48, pad: 8, glow: 8, line: 4, alpha: 0.88 }); title.g.fillStyle = '#ffffff'; title.g.textAlign = 'center'; title.g.font = '800 62px Inter, system-ui, sans-serif'; title.g.fillText('Where to, hero?', 512, 84); title.tex.needsUpdate = true;
    closeBtn = makeCard(512, 128, 0.44, 0.11); place(closeBtn.mesh, 0, -0.88);
    closeBtn.mesh.userData = { gazeable: true, dwell: true, dwellTime: 1.4, sys: 'worldselect', close: true };
    const g = closeBtn.g; paintGlass(g, 512, 128, '#ff7fa8', { r: 44, pad: 8, glow: 8, line: 5, alpha: 0.9, tint: 0.35 }); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.font = '800 52px Inter, system-ui, sans-serif'; g.fillText('Stay here', 256, 84); closeBtn.tex.needsUpdate = true;
  }
  function state(w) {
    const p = ctx.sys.progress;
    let lock = null;
    if (w.id === 'boss') { if (ctx.DEST.boss && ctx.DEST.boss.locked) lock = 'Clear 3 districts of Aurelia to face the Ever-Glass'; }
    else if (w.id !== 'aurelia') {
      if (!ctx.DEST['world:' + w.id]) lock = 'Coming soon';
      else lock = p?.lockReason?.(w.id) || null;
    }
    const beaten = w.id === 'boss' ? !!ctx.progress.bossWon : w.id !== 'aurelia' && ctx.progress.worlds.includes(w.id);
    const seeds = w.id === 'boss' ? null : p?.seeds?.(w.id) || null;
    return { lock, beaten, seeds };
  }
  function draw(c) {
    const { g, w, tex } = c, s = state(w); c.state = s;
    g.clearRect(0, 0, CW, CH);
    g.save(); g.beginPath();
    if (g.roundRect) g.roundRect(4, 4, CW - 8, CH - 8, 34); else g.rect(4, 4, CW - 8, CH - 8);
    g.clip();
    g.drawImage(c.art, 0, 0);
    g.fillStyle = lin(g, 450, CH, ['#17203a', '#0a1020']); g.fillRect(0, 450, CW, CH - 450);
    g.fillStyle = w.accent; g.fillRect(0, 446, CW, 8);
    g.textAlign = 'center'; g.fillStyle = '#ffffff'; fit(g, w.name, 256, 512, 470, 52, 800);
    g.fillStyle = '#c3d0ea'; g.font = '600 27px Inter, system-ui, sans-serif'; wrap(g, w.hook, 256, 552, 460, 32);
    if (s.seeds && !s.lock) { g.fillStyle = '#ffd45a'; g.font = '800 32px Inter, system-ui, sans-serif'; g.fillText(`\u2605 ${s.seeds.found} / ${s.seeds.total} Star Seeds`, 256, 634); }
    if (s.lock) {
      g.fillStyle = 'rgba(8,12,26,0.72)'; g.fillRect(0, 0, CW, 446);
      g.strokeStyle = '#e9eefb'; g.lineWidth = 20; g.beginPath(); g.arc(256, 168, 46, Math.PI, 0); g.lineTo(302, 205); g.moveTo(210, 168); g.lineTo(210, 205); g.stroke();
      g.fillStyle = lin(g, 195, 300, ['#f4d27a', '#b9862c']); g.fillRect(182, 196, 148, 108); disc(g, 256, 240, 15, '#4a3308'); g.fillRect(250, 244, 12, 34);
      g.fillStyle = '#ffffff'; g.font = '700 34px Inter, system-ui, sans-serif'; wrap(g, s.lock, 256, 358, 440, 42);
    }
    if (s.beaten) { disc(g, 446, 66, 40, '#2fbf6b'); g.strokeStyle = '#ffffff'; g.lineWidth = 11; g.beginPath(); g.moveTo(425, 66); g.lineTo(441, 82); g.lineTo(468, 50); g.stroke(); }
    g.restore();
    g.strokeStyle = c === hoverCard ? '#ffffff' : w.accent; g.lineWidth = c === hoverCard ? 14 : 6; g.beginPath(); if (g.roundRect) g.roundRect(7, 7, CW - 14, CH - 14, 30); else g.rect(7, 7, CW - 14, CH - 14); g.stroke();
    tex.needsUpdate = true;
    c.mesh.userData.dwell = !s.lock;
  }

  const _p = new THREE.Vector3(), _f = new THREE.Vector3();
  function open() {
    const st = ctx.getState(); if (st === 'boot' || st === 'title' || st === 'select') return;
    if (!built) build();
    auto = 'done'; hoverCard = null;
    for (const c of cards) draw(c);
    ctx.camera.getWorldPosition(_p); ctx.camera.getWorldDirection(_f); _f.y = 0; if (_f.lengthSq() < 1e-4) _f.set(0, 0, -1); _f.normalize();
    root.position.copy(_p); root.rotation.set(0, Math.atan2(-_f.x, -_f.z), 0);
    root.visible = true; opened = true; age = 0; resting = null; selfOpened = false;
    gazeTargets.length = 0; for (const c of cards) gazeTargets.push(c.mesh); gazeTargets.push(closeBtn.mesh);
    SFX.select(); bus.emit('panelOpen');
  }
  function close() { opened = false; root.visible = false; gazeTargets.length = 0; hoverCard = null; }
  // any sign that you want to play instead: a power, a fist, flying off, a mission, or the menu
  const off = () => { if (auto === 'wait' || auto === 'chooser') auto = 'done'; if (opened && age > 0.25) close(); };
  for (const ev of ['cast', 'grabbed', 'thrown', 'punch', 'flick', 'fireball', 'quake', 'palmPower', 'sig', 'menu', 'exitHold', 'missionComplete']) bus.on(ev, off);
  { const p = ctx.sys.powers; if (p && typeof p.cast === 'function') { const cast = p.cast; p.cast = function (...a) { off(); return cast.apply(this, a); }; } } // a pinch that hits no card is a power: put the wall away
  const busyHands = () => { const h = ctx.hands, S = h && h.state; if (!S) return false; for (let i = 0; i < 2; i++) if (S[i] && S[i].tracked && S[i].fist) return true; return false; };
  const onMission = () => { const m = ctx.missions; return !!(m && (m.run || m.pending)); };
  function go(id) {
    const w = WORLDS.find(x => x.id === id), s = state(w);
    if (s.lock) { bus.emit('toast', s.lock); ctx.say(s.lock, 'Odessa', 5); return; }
    close(); SFX.select();
    if (id === 'aurelia') { const d = ctx.DEST.plaza; if (ctx.getWorld() !== 'aurelia' && d) ctx.hop({ id: 'hub', name: 'Aurelia', pos: d.pos, look: d.look, world: 'aurelia' }); return; }
    if (id === 'boss') { ctx.hop(ctx.DEST.boss); return; }
    if (ctx.getWorld() !== id) ctx.hop(ctx.DEST['world:' + id]);
  }

  return {
    name: 'worldselect', open, close, isOpen: () => opened, gazeTargets,
    onHero() { if (auto === 'idle') { auto = 'wait'; autoT = 12; } },
    onState(s) { if (s === 'title' || s === 'select' || s === 'board') close(); },
    update(dt) {
      // opens by itself once per session, at the moment the play-style cards close, and never over a mission
      if (auto === 'wait' || auto === 'chooser') {
        const v = ctx.sys.views, up = !!(v && ((v.isOpen && v.isOpen()) || (v.arena && v.arena.open)));
        if (onMission() || ctx.getWorld() !== 'aurelia') auto = 'done';
        else if (up) auto = 'chooser';
        else if (auto === 'chooser') { if (ctx.getState() === 'play' && !ctx.way.open && !ctx.menus.group.visible && !(ctx.sys.gestures?.school?.active)) { open(); selfOpened = opened; } else auto = 'done'; }
        else if ((autoT -= dt) <= 0) auto = 'done';
      }
      if (!opened) return;
      if (selfOpened) { // it appeared in front of your eyes: the card you happen to rest on must not whisk you away. Pinch picks it, or look away and back.
        const h = ctx.gaze.hit, on = h && h.userData.sys === 'worldselect' ? h : null;
        if (!resting) { if (on) { resting = on; on.userData.dwell = false; } else if (age > 1.5) selfOpened = false; }
        else if (on !== resting) { resting.userData.dwell = true; selfOpened = false; } else resting.userData.dwell = false;
      }
      if (onMission() || (age > 1 && (busyHands() || (ctx.flight && ctx.flight.speed > 3)))) { close(); return; }
      age += dt;
      if (ctx.way.open) { close(); return; }
      const h = ctx.gaze.hit, c = h && h.userData.sys === 'worldselect' && h.userData.world ? cards.find(x => x.mesh === h) : null;
      if (c !== hoverCard) { const old = hoverCard; hoverCard = c || null; if (old) draw(old); if (c) draw(c); }
    },
    activate(hit) {
      const u = hit && hit.userData; if (!u || u.sys !== 'worldselect') return false;
      if (!opened || age < 0.6) return true; // no accidental pick the instant it appears
      if (u.close) close(); else go(u.world);
      return true;
    }
  };
}
