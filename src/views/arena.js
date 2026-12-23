// FLICK ARENA: a floating ring table. Little wind-up robots roll at your hand hero; flick or shove them and they sail to the moon.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FX } from '../herohands.js';
import { panel, button, rr, FONT } from './panel.js';

const V = () => new THREE.Vector3(), _a = V(), _b = V(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = V(), UP = new THREE.Vector3(0, 1, 0);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), R = 0.33, N = 7, WAVES = [3, 4, 5, 6, 7];
const col = (g, hex) => { g = g.index ? g.toNonIndexed() : g; const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const lathe = (pts, seg = 24) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);

/** a 7 cm wind-up robot: domed boiler body, rubber wheels, riveted collar, one big eye, key in the back. Faces +Z. */
function robot() {
  const p = [], add = (g, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => p.push(col(g.applyMatrix4(_m.compose(_a.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(1, 1, 1))), hex));
  add(lathe([[0, 0.012], [0.02, 0.012], [0.0235, 0.015], [0.0245, 0.02], [0.0245, 0.041], [0.0235, 0.0435], [0.021, 0.0445]]), 0xc8452f); // body
  add(lathe([[0.0215, 0.0435], [0.0245, 0.0445], [0.0245, 0.0475], [0.0215, 0.0485]]), 0xd9dde4); // collar
  add(lathe([[0.0215, 0.048], [0.021, 0.055], [0.017, 0.0625], [0.0095, 0.0675], [0, 0.0685]]), 0xe8b23a); // dome
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; add(new THREE.SphereGeometry(0.0012, 6, 4), 0xf4f6fa, Math.sin(a) * 0.0247, 0.046, Math.cos(a) * 0.0247); }
  add(new THREE.TorusGeometry(0.0088, 0.0018, 8, 20), 0xd9dde4, 0, 0.0555, 0.0165, -0.32); add(new THREE.CylinderGeometry(0.0085, 0.0085, 0.003, 20), 0x10151f, 0, 0.0555, 0.016, Math.PI / 2 - 0.32); // eye ring
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.0135, 0.0135, 0.008, 20), 0x1a1d24, s * 0.026, 0.0135, 0, 0, 0, Math.PI / 2); add(new THREE.CylinderGeometry(0.0075, 0.0075, 0.0092, 14), 0xd9dde4, s * 0.026, 0.0135, 0, 0, 0, Math.PI / 2);
    add(new THREE.CapsuleGeometry(0.0032, 0.014, 3, 8), 0x8d96a5, s * 0.0275, 0.034, 0.007, 1.0); add(new THREE.SphereGeometry(0.0062, 12, 8), 0xe8b23a, s * 0.0275, 0.0285, 0.0165); // boxing gloves
  }
  for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.013, 0.0014, 0.002), 0x3a1710, 0, 0.025 + i * 0.004, 0.0238); // grille
  add(new THREE.CylinderGeometry(0.0009, 0.0009, 0.013, 6), 0xd9dde4, 0, 0.073, 0); add(new THREE.SphereGeometry(0.0028, 10, 8), 0xff6b4a, 0, 0.081, 0); // antenna
  add(new THREE.CylinderGeometry(0.0016, 0.0016, 0.012, 8), 0xd9dde4, 0, 0.034, -0.029, Math.PI / 2); add(new THREE.TorusGeometry(0.005, 0.0015, 6, 14), 0xd9dde4, -0.005, 0.034, -0.036, 0, 0, 0); add(new THREE.TorusGeometry(0.005, 0.0015, 6, 14), 0xd9dde4, 0.005, 0.034, -0.036);
  for (const g of p) g.deleteAttribute('uv'); return mergeGeometries(p);
}
function tableTop(hex) { // brushed steel ring floor with inlaid lines, painted once
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), C = 512, ring = (r, w, s) => { g.beginPath(); g.arc(C, C, r, 0, 7); g.lineWidth = w; g.strokeStyle = s; g.stroke(); };
  g.fillStyle = '#20283a'; g.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 2600; i++) { const r = Math.random() * 512, a = Math.random() * 7, l = 0.05 + Math.random() * 0.25; g.beginPath(); g.arc(C, C, r, a, a + l); g.lineWidth = 0.7 + Math.random(); g.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.13)'; g.stroke(); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.beginPath(); g.moveTo(C + Math.cos(a) * 190, C + Math.sin(a) * 190); g.lineTo(C + Math.cos(a) * 455, C + Math.sin(a) * 455); g.lineWidth = 5; g.strokeStyle = '#0d1220'; g.stroke(); for (const r of [225, 420]) { g.beginPath(); g.arc(C + Math.cos(a + 0.09) * r, C + Math.sin(a + 0.09) * r, 7, 0, 7); g.fillStyle = '#97a4bd'; g.fill(); } }
  ring(190, 8, '#0d1220'); ring(456, 12, '#0d1220'); ring(478, 22, hex); ring(174, 6, hex); ring(60, 5, hex);
  g.save(); g.translate(C, C); g.fillStyle = hex; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 60 : 135, a = i / 10 * Math.PI * 2 - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.globalAlpha = 0.85; g.fill(); g.restore();
  for (let i = 0; i < 90; i++) { const a = Math.random() * 7, r = Math.random() * 440, l = 8 + Math.random() * 40, b = Math.random() * 7; g.beginPath(); g.moveTo(C + Math.cos(a) * r, C + Math.sin(a) * r); g.lineTo(C + Math.cos(a) * r + Math.cos(b) * l, C + Math.sin(a) * r + Math.sin(b) * l); g.lineWidth = 0.8; g.strokeStyle = 'rgba(255,255,255,0.16)'; g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class FlickArena {
  constructor(ctx, hand) {
    this.ctx = ctx; this.hand = hand; this.open = false; this.built = false; this.targets = []; this.gaze = []; this.wave = 0; this.score = 0; this.combo = 0; this.comboT = 0; this.wait = 0; this.lastHit = -9; this.time = 0; this.k = 0; this.bells = [];
  }
  build() {
    this.built = true; const { ctx } = this, root = this.root = new THREE.Group(); root.name = 'flickArena'; root.visible = false; ctx.seat.add(root);
    const hex = '#5ad1ff', top = new THREE.Mesh(new THREE.CircleGeometry(R, 64), new THREE.MeshStandardMaterial({ map: tableTop(hex), roughness: 0.38, metalness: 0.72 })); top.rotation.x = -Math.PI / 2; root.add(top);
    const steel = new THREE.MeshStandardMaterial({ color: 0xb9c2d2, roughness: 0.28, metalness: 0.95 }), dark = new THREE.MeshStandardMaterial({ color: 0x1b2233, roughness: 0.5, metalness: 0.7 });
    root.add(new THREE.Mesh(lathe([[R, -0.002], [R + 0.004, 0.005], [R + 0.013, 0.006], [R + 0.019, 0], [R + 0.018, -0.012], [R + 0.008, -0.02]], 72), steel), new THREE.Mesh(lathe([[R + 0.008, -0.019], [R * 0.8, -0.034], [R * 0.45, -0.046], [0.05, -0.075], [0.028, -0.1], [0, -0.108]], 48), dark));
    this.glow = new THREE.Mesh(new THREE.TorusGeometry(R + 0.012, 0.0028, 8, 72), new THREE.MeshBasicMaterial({ color: 0x5ad1ff, toneMapped: false })); this.glow.rotation.x = Math.PI / 2; this.glow.position.y = -0.021; root.add(this.glow);
    this.bots = new THREE.InstancedMesh(robot(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.55 }), N); this.eyes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0062, 12, 8).scale(1, 1, 0.45).rotateX(-0.32).translate(0, 0.0558, 0.0186), new THREE.MeshBasicMaterial({ color: 0x9ff6ff, toneMapped: false }), N);
    this.shade = new THREE.InstancedMesh(new THREE.CircleGeometry(0.034, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x04060d, transparent: true, opacity: 0.4, depthWrite: false }), N); for (const m of [this.bots, this.eyes, this.shade]) { m.frustumCulled = false; root.add(m); }
    this.fx = new FX(); root.add(this.fx.mesh);
    this.star = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.fx.tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false })); this.star.visible = false; const uv = this.star.geometry.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, uv.getX(i) * 0.5); root.add(this.star);
    this.board = panel(0.3, 0.075, 768, 192, g => this.paint(g), 986); this.board.position.set(0, 0.17, -R - 0.02); root.add(this.board);
    this.close_ = button('Leave the ring', '#ff4f8b', 0.2, 0.05); this.close_.userData.arenaClose = true; this.close_.position.set(0, -0.075, R + 0.05); this.close_.rotation.x = -0.7; root.add(this.close_);
    this.foes = Array.from({ length: N }, (_, i) => {
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); hit.userData = { gazeable: true, dwell: true, dwellTime: 1.1, sys: 'views', foe: i }; root.add(hit);
      const f = { i, on: false, p: V(), v: V(), yaw: 0, tip: 0, wob: 0, hp: 1, launch: -1, d: V(), p0: V(), proxy: hit, r: 1, trail: null, pos: V(), alive: false, radius: 0.055, noAim: false, flickable: true, small: true }; f.hit = () => { this.launch(f, null); return true; }; return f;
    });
  }
  paint(g) { rr(g, 5, 5, 758, 182, 44); g.fillStyle = 'rgba(9,15,32,0.88)'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#5ad1ff'; g.stroke(); g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = `800 72px ${FONT}`; g.fillText(this.done ? 'Ring champion!' : `Round ${this.wave + 1}`, 44, 100); g.textAlign = 'right'; g.fillStyle = '#ffd34d'; g.fillText(`${this.score}`, 724, 100); }
  start() {
    if (!this.built) this.build(); const { ctx } = this, cam = ctx.camera; _e.setFromQuaternion(cam.quaternion, 'YXZ'); const y = _e.y; this.root.position.set(-Math.sin(y) * 0.52, -0.4, -Math.cos(y) * 0.52).add(cam.position); this.root.rotation.set(0, y, 0);
    this.open = true; this.time = 0; this.lastHit = -9; this.k = 0; this.wave = 0; this.score = 0; this.combo = 0; this.done = false; this.root.visible = true; this.wait = 1.4; this.clear(); this.board.redraw(); ctx.flight.cruise = false; ctx.bus.emit('panelOpen'); ctx.bus.emit('toast', 'Flick a robot, or shove it off the ring!'); this.sfx('container');
  }
  stop() { if (!this.open) return; this.open = false; this.root.visible = false; this.clear(); }
  clear() { for (const f of this.foes) { f.on = f.alive = false; f.launch = -1; this.endTrail(f); } this.targets.length = 0; this.gaze.length = 0; this.bells.length = 0; if (this.star) this.star.visible = false; this.fx.clear(); }
  sfx(n, v = 0.6, k) { try { this.ctx.SFX[n]?.(this.root.getWorldPosition(_b), v, k); } catch (e) { /* sound is optional */ } }
  endTrail(f) { try { f.trail?.dispose?.(); } catch (e) { /* already gone */ } f.trail = null; }
  spawnWave() { const n = WAVES[Math.min(this.wave, WAVES.length - 1)]; for (let i = 0; i < n; i++) { const f = this.foes[i], a = -Math.PI / 2 + (i - (n - 1) / 2) * (2.4 / n) + (Math.random() - 0.5) * 0.2; f.on = f.alive = true; f.launch = -1; f.p.set(Math.cos(a) * R * 0.86, 0.12 + i * 0.03, Math.sin(a) * R * 0.86); f.v.set(0, 0, 0); f.yaw = Math.atan2(-f.p.x, -f.p.z); f.r = 0.8 + Math.random() * 0.5; f.tip = 0; this.targets.push(f); } this.sync(); this.sfx('tick', 0.7, 0.4); }
  sync() { this.targets.length = 0; this.gaze.length = 0; for (const f of this.foes) if (f.alive) { this.targets.push(f); this.gaze.push(f.proxy); } this.gaze.push(this.close_); }
  /** flick event from the hands: the closest robot in reach, or the best one the finger points at */
  flick(i, dir) {
    if (!this.open || this.time - this.lastHit < 0.12) return false; const s = this.hand.st[i === 0 ? 0 : 1]; this.root.worldToLocal(this.ctx.seat.localToWorld(_a.copy(s.out))); _b.set(0, 0, 0); if (dir) _b.set(dir.x, dir.y, dir.z).transformDirection(_m.copy(this.root.matrixWorld).invert()); let best = null, bs = 1e9;
    for (const f of this.foes) { if (!f.alive) continue; const dx = f.p.x - _a.x, dy = f.p.y + 0.035 - _a.y, dz = f.p.z - _a.z, d = Math.hypot(dx, dy, dz), al = d > 0.001 ? (dx * _b.x + dy * _b.y + dz * _b.z) / d : 1; const sc = d < 0.14 ? d : al > 0.8 ? d + 0.2 : 1e9; if (sc < bs) { bs = sc; best = f; } }
    if (!best || bs > 1.2) return false; this.launch(best, _b); return true;
  }
  launch(f, dir) {
    if (!f.alive) return; this.lastHit = this.time; f.alive = false; f.launch = 0; f.p0.copy(f.p); if (dir && dir.lengthSq() > 0.1) f.d.copy(dir); else f.d.copy(f.p).setY(0).add(_s.set(0, 0, -0.1)); f.d.y = Math.max(0, f.d.y); if (f.d.z > 0) f.d.z *= -0.4; f.d.normalize();
    this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = 2.2; this.score += 10 * this.combo; this.board.redraw(); this.sfx('punch', 0.7); this.sfx('boing', 0.6); if (this.combo > 1) this.ctx.bus.emit('toast', `${this.combo} in a row!`);
    const c = this.ctx.settings.reduceEffects ? 5 : 14; for (let k = 0; k < c; k++) this.fx.spawn(f.p.x, f.p.y + 0.035, f.p.z, (Math.random() - 0.5) * 1.1 + f.d.x * 0.5, Math.random() * 0.9, (Math.random() - 0.5) * 1.1 + f.d.z * 0.5, 0.3 + Math.random() * 0.25, 0.009, -0.02, 1.4, 0.9, 0.35, 0, 3);
    this.fx.spawn(f.p.x, f.p.y + 0.03, f.p.z, 0, 0, 0, 0.35, 0.03, 0.6, 0.5, 0.9, 1.2, 1); f.pos.copy(f.p); this.root.localToWorld(f.pos); try { f.trail = this.ctx.sys.fx?.trail?.(f.pos, { color: 0x9fe8ff, width: 0.025, life: 0.6 }) || null; } catch (e) { f.trail = null; }
    this.sync(); if (!this.targets.length) { this.wave++; if (this.wave >= WAVES.length) { this.done = true; this.sfx('cheer', 0.8); this.ctx.bus.emit('toast', 'Ring champion! Every robot is on the moon.'); this.wave = 0; this.wait = 5; const best = this.ctx.settings.flickBest || 0; if (this.score > best) { this.ctx.settings.flickBest = this.score; this.ctx.saveSettings(); } } else this.wait = 1.6; }
  }
  update(dt, t) {
    if (!this.open) return; this.time += dt; this.k = Math.min(1, this.k + dt * 2.2); const e = 1 - Math.pow(1 - this.k, 3); this.root.scale.setScalar(0.6 + 0.4 * e); this.comboT -= dt; this.glow.material.color.setRGB(0.25 + 0.1 * Math.sin(t * 2), 0.8, 1.05);
    if (this.wait > 0 && !this.targets.length && (this.wait -= dt) <= 0) { if (this.done) { this.done = false; this.score = 0; } this.spawnWave(); this.board.redraw(); }
    const inv = _m.copy(this.root.matrixWorld).invert(); this.h = this.h || [V(), V()]; this.hv = this.hv || [V(), V()]; for (let i = 0; i < 2; i++) { this.h[i].copy(this.hand.st[i].out).applyMatrix4(this.ctx.seat.matrixWorld).applyMatrix4(inv); this.hv[i].copy(this.hand.st[i].vel).applyQuaternion(_q.copy(this.root.quaternion).invert()); }
    for (const f of this.foes) {
      if (f.on && f.launch >= 0) this.sail(f, dt);
      else if (f.on) this.drive(f, dt, t);
      const s = f.on ? f.s ?? 1 : 0; _m.compose(_a.copy(f.p), _q.setFromEuler(_e.set(f.tip, f.yaw, f.wob)), _s.setScalar(s)); this.bots.setMatrixAt(f.i, _m); this.eyes.setMatrixAt(f.i, _m); _m.compose(_a.set(f.p.x, 0.0015, f.p.z), _q.identity(), _s.setScalar(f.on && f.alive ? 1 / (1 + f.p.y * 6) : 0)); this.shade.setMatrixAt(f.i, _m); f.proxy.position.set(f.p.x, f.p.y + 0.035, f.p.z); f.proxy.updateMatrix(); if (f.alive) { f.pos.copy(f.p); f.pos.y += 0.035; this.root.localToWorld(f.pos); }
    }
    this.bots.instanceMatrix.needsUpdate = this.eyes.instanceMatrix.needsUpdate = this.shade.instanceMatrix.needsUpdate = true;
    let tw = false; for (let i = this.bells.length - 1; i >= 0; i--) { const b = this.bells[i]; b.t -= dt; if (b.t <= 0) { this.bells.splice(i, 1); this.sfx('ding', 0.35); continue; } if (!tw) { tw = true; this.star.position.copy(b.p); this.star.quaternion.copy(this.root.quaternion).invert().multiply(this.ctx.camera.quaternion); this.star.scale.setScalar(1.5 * Math.sin(b.t / b.d * Math.PI)); } } this.star.visible = tw;
    this.fx.update(dt);
  }
  drive(f, dt, t) { // roll toward the nearest hero, hop when close, get shoved by fast hands
    f.s = 1; let n = 0, bd = 9; for (let i = 0; i < 2; i++) { const d = Math.hypot(this.h[i].x - f.p.x, this.h[i].z - f.p.z); if (d < bd) { bd = d; n = i; } } const h = this.h[n], hv = this.hv[n], near = Math.hypot(h.x - f.p.x, h.y - f.p.y - 0.035, h.z - f.p.z);
    if (near < 0.085 && hv.length() > 0.75) { this.launch(f, _b.copy(hv).normalize()); return; }
    const inRing = Math.hypot(h.x, h.z) < R + 0.12 && h.y < 0.3, tx = inRing ? h.x : Math.sin(t * 0.7 + f.i * 1.9) * R * 0.6, tz = inRing ? h.z : Math.cos(t * 0.9 + f.i * 2.4) * R * 0.6, dx = tx - f.p.x, dz = tz - f.p.z, d = Math.hypot(dx, dz) || 1;
    let dy = Math.atan2(dx, dz) - f.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); f.yaw += dy * Math.min(1, dt * 4); const grounded = f.p.y <= 0.0005, go = d > 0.075 ? 0.085 * f.r * (1 + this.wave * 0.12) : -0.03;
    if (grounded) { const k = Math.min(1, dt * 5); f.v.x += (Math.sin(f.yaw) * go - f.v.x) * k; f.v.z += (Math.cos(f.yaw) * go - f.v.z) * k; f.bop = (f.bop || 0) - dt; if (d < 0.11 && f.bop <= 0) { f.bop = 1.3 + Math.random() * 1.6; f.v.y = 0.75; f.v.x += Math.sin(f.yaw) * 0.12; f.v.z += Math.cos(f.yaw) * 0.12; } }
    f.v.y -= 3.2 * dt; for (const o of this.foes) if (o !== f && o.alive) { const x = f.p.x - o.p.x, z = f.p.z - o.p.z, q = Math.hypot(x, z); if (q < 0.062 && q > 0.0001) { f.v.x += x / q * dt * 1.6; f.v.z += z / q * dt * 1.6; } }
    f.p.addScaledVector(f.v, dt); if (f.p.y < 0) { f.p.y = 0; f.v.y = f.v.y < -0.35 ? -f.v.y * 0.25 : 0; } const r = Math.hypot(f.p.x, f.p.z); if (r > R - 0.03) { f.p.x *= (R - 0.03) / r; f.p.z *= (R - 0.03) / r; }
    if (!grounded && near < 0.075 && (f.bonk = (f.bonk || 0) - dt) <= 0) { f.bonk = 1.2; const m = this.hand.minis[n]; m.stagger = 1; m.bounce(-2.5); this.combo = 0; this.sfx('boing', 0.4); f.v.set(-Math.sin(f.yaw) * 0.35, 0.3, -Math.cos(f.yaw) * 0.35); }
    f.tip = clamp(-f.v.y * 0.35, -0.3, 0.4) + Math.sin(t * 21 + f.i) * 0.015; f.wob = Math.sin(t * 9 * f.r + f.i) * 0.05;
  }
  sail(f, dt) { // up and away: long climb, shrinking to a point, a twinkle, and a far bell
    const u = f.launch += dt, k = Math.min(1, u / 1.7); f.p.copy(f.p0).addScaledVector(f.d, 1.1 * u + 9 * u * u); f.p.y += 1.0 * u + 7.5 * u * u; f.tip += dt * 14; f.wob += dt * 6; f.s = 1 + 1.2 * k * (1 - k); f.pos.copy(f.p); this.root.localToWorld(f.pos);
    if (!f.trail) this.fx.spawn(f.p.x, f.p.y, f.p.z, 0, 0, 0, 0.7, 0.012 + 0.05 * k, -0.02, 0.5, 0.95, 1.3, 0); if (k >= 1) { f.on = false; f.launch = -1; this.endTrail(f); this.bells.push({ t: 0.7, d: 0.7, p: f.p.clone() }); }
  }
  activate(h, i) { const u = h && h.userData; if (!u) return false; if (u.arenaClose) { this.stop(); this.ctx.SFX.select(); return true; } if (u.foe !== undefined) { const f = this.foes[u.foe]; if (f && f.alive) { this.hand.flick(i === 0 ? 0 : 1); this.launch(f, null); } return true; } return false; }
}
