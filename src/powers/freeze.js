// Ice bolts, a charged frost ball, a frost cone from the palm, and the Frost Fan ice wall. Chrona's version stops time instead (golden).
// Water: when the level offers built.freezeAt(point, radius) -> boolean, the cone and the balls make rafts and bridges.
import * as THREE from 'three';
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _n = new V3(), UP = new V3(0, 1, 0), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new V3();

export default function make(K) {
  const balls = []; for (let i = 0; i < 7; i++) balls.push({ on: false, orb: null, pos: new V3(), prev: new V3(), vel: new V3(), size: 0.1, tg: null, life: 0, big: false });
  const cup = [null, null, null], water = new Float32Array(3), chk = new Float32Array(3), mist = new Float32Array(3); const hit = K.makeHit(); let cool = 0, coolS = 0;
  const gold = () => K.hero === 'chrona', hex = () => (gold() ? 0xffd98a : 0xaeefff);
  // ice wall: one instanced draw, grows, stands 6 s, melts
  const g = new THREE.ConeGeometry(0.5, 1, 6, 1); g.translate(0, 0.5, 0); const wall = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xbfeeff, emissive: 0x2a6f96, emissiveIntensity: 0.35, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.78, flatShading: true }), 22); wall.visible = false; wall.frustumCulled = false; K.root.add(wall);
  const spikes = []; for (let i = 0; i < 22; i++) spikes.push({ p: new V3(), h: 1, w: 1, d: 0, tx: 0, tz: 0 }); let wallT = -1;

  function chill(t, force, p, dir) { if (gold()) t.slowT = 4; K.hit(t, 'freeze', force, p, dir); }
  function iceWater(p, r) { const b = K.ctx.getBuilt && K.ctx.getBuilt(); if (!b || typeof b.freezeAt !== 'function') return false; try { if (b.freezeAt(p, r)) { K.sfx('iceCrack', p); return true; } } catch (e) { K.warn('freezeAt', e); } return false; }
  function end(b) { b.on = false; b.tg = null; b.orb = K.free(b.orb); }
  function pop(b, t) {
    const s = b.big ? 1 + b.size * 5 : 0.7; if (!K.tryFx('frost', b.pos, s, hit.ground ? hit.normal : null)) K.burst(b.pos, 22 * s, hex(), 4 * s, 0.14, 0.7, 5); K.shock(b.pos, s * 2.4, hex(), 0.5, hit.ground ? hit.normal : UP, 0.8); K.sfx('freeze', b.pos, 0.8); iceWater(b.pos, 1.5 + s * 1.5);
    if (t) chill(t, 1 + s, b.pos, b.vel); const r = b.big ? 1.5 + s * 2.4 : 1.2, T = K.ctx.targets(); for (let i = 0; i < T.length; i++) { const x = T[i]; if (x !== t && K.aimable(x) && K.mid(x, _a).distanceTo(b.pos) < r + x.radius) chill(x, s, b.pos, b.vel); } end(b);
  }
  function fire(h, speed, size, big, orb) { let b = balls.find(x => !x.on); if (!b) { b = balls[0]; end(b); } b.on = true; b.big = big; b.size = size; b.life = 3; b.orb = orb || K.orb(2, hex()); b.pos.copy(h.origin); b.tg = K.pick(h.origin, h.dir, 0.966, 110); if (b.tg) b.vel.subVectors(K.mid(b.tg, _a), h.origin).normalize(); else b.vel.copy(h.dir); b.vel.multiplyScalar(speed); }

  return {
    id: 'freeze', name: 'Deep Freeze',
    start(h) {
      if (h.slot === 'primary') { if (K.time < cool || !K.safe(h.origin, h.dir, 60, 1.2)) return false; cool = K.time + 0.4; fire(h, 60, 0.09, false, null); K.sfx('iceCrack', h.origin, 0.8); K.recoil(h.i, h.dir); K.glow(h.i, h.origin, hex(), 0.9); return true; }
      if (h.slot === 'charged') { K.free(cup[h.i]); cup[h.i] = K.orb(2, hex()); K.sfx('freeze', h.origin, 0.4); return true; }
      if (h.slot === 'special') { if (K.time < coolS) return false; coolS = K.time + 5; fan(h); return true; }
      if (!K.safe(h.origin, h.dir, 16, 1.4)) return false; K.sfx('freeze', h.origin, 0.7); water[h.i] = 0.15; chk[h.i] = 0; return true;
    },
    hold(dt, h) {
      const i = h.i;
      if (h.slot === 'charged') { const k = Math.min(1, h.t / 1.6), o = cup[i]; _a.copy(h.origin); _a.y += 0.07; if (o) { o.position.copy(_a); o.scale.setScalar(0.018 + 0.04 * k); o.rotation.y += dt * (1 + k * 4); } if (Math.random() < dt * 20 * K.few()) K.mote(_a.x + (Math.random() - 0.5) * 0.3, _a.y + 0.15, _a.z + (Math.random() - 0.5) * 0.3, 0, -0.25, 0, 0xffffff, 0.02, 0.8, 0); K.glow(i, _a, hex(), 0.3 + k * 0.6); K.dial(i, _a, hex(), k); return; }
      if (h.slot !== 'stream' && h.slot !== 'beam') return;
      chk[i] -= dt; if (chk[i] <= 0) { chk[i] = 0.12; if (K.personAhead(h.origin, h.dir, 16, 1.4)) { K.refuse(); h.blocked = 0.4; } } if (h.blocked > 0) { h.blocked -= dt; return; }
      K.glow(i, h.origin, hex(), 0.7); for (let n = 0; n < 2; n++) if (Math.random() < dt * 60 * K.few()) { const s = 15 + Math.random() * 7, w = 4.2; K.mote(h.origin.x, h.origin.y, h.origin.z, h.dir.x * s + (Math.random() - 0.5) * w, h.dir.y * s + (Math.random() - 0.5) * w, h.dir.z * s + (Math.random() - 0.5) * w, n ? hex() : 0xffffff, n ? 0.13 : 0.05, 0.75, n ? 0 : 2); }
      mist[i] -= dt; if (mist[i] <= 0) { mist[i] = 0.06 / Math.max(0.3, K.few()); const f = K.fx(); if (f && f.cloud) { try { f.cloud(h.origin, h.dir.x * 14 + (Math.random() - 0.5) * 2.4, h.dir.y * 14 + (Math.random() - 0.5) * 2.4, h.dir.z * 14 + (Math.random() - 0.5) * 2.4, 1.1, 0.9, gold() ? 0xffe2a8 : 0xdcf4ff); } catch (e) { K.warn('fx.cloud', e); } } }
      const T = K.ctx.targets(); for (let n = 0; n < T.length; n++) { const t = T[n]; if (!K.aimable(t) && !(t.alive && t.fireSource)) continue; K.mid(t, _a).sub(h.origin); const d = _a.length(); if (d > 17 + t.radius || (_a.dot(h.dir) / d < 0.91 && d > t.radius + 1)) continue; if (K.soak(t, 'freeze', dt, 0.45)) chill(t, 0.8, K.mid(t, _a), h.dir); }
      water[i] -= dt; if (water[i] <= 0) { water[i] = 0.25; K.trace(h.origin, h.dir, 26, 0, hit); if (hit.ground || waterHit(h)) { if (iceWater(hit.point, 2.2) || hit.ground) K.tryFx('frost', hit.point, 0.8, hit.normal); } K.sfx('iceCrack', h.origin, 0.25); }
    },
    stop(h) { if (h.slot !== 'charged') return; const o = cup[h.i]; cup[h.i] = null; if (!o) return; const k = Math.min(1, h.t / 1.6); if (h.cancel || !K.safe(h.origin, h.dir, 60, 1.6)) { K.free(o); K.burst(h.origin, 8, hex(), 0.6, 0.04, 0.6, 2); return; } fire(h, 26 + Math.min(20, h.vel.length() * 8), 0.09 + 0.2 * k, true, o); K.recoil(h.i, h.dir); K.sfx('whoosh', h.origin, 0.8, 0.6); K.flash(h.origin, hex(), 0.6); },
    update(dt) {
      for (const b of balls) { if (!b.on) continue; b.life -= dt; b.prev.copy(b.pos); if (b.tg && K.aimable(b.tg)) { K.mid(b.tg, _a).sub(b.pos).normalize().multiplyScalar(b.vel.length()); b.vel.lerp(_a, Math.min(1, dt * 5)); } if (b.big) b.vel.y -= 3 * K.grav() * dt; b.pos.addScaledVector(b.vel, dt); if (b.orb) { b.orb.position.copy(b.pos); b.orb.scale.set(b.size, b.size, b.size * (b.big ? 1 : 2.6)); b.orb.lookAt(_a.copy(b.pos).add(b.vel)); }
        if (Math.random() < dt * 50 * K.few()) K.mote(b.pos.x, b.pos.y, b.pos.z, 0, -0.4, 0, hex(), 0.12, 0.5, 0.5); const len = _n.subVectors(b.pos, b.prev).length(); if (len > 1e-4) { K.trace(b.prev, _n.divideScalar(len), len + b.size, 0, hit); if (hit.target || hit.ground) { b.pos.copy(hit.point); pop(b, hit.target); continue; } } if (b.life <= 0) { hit.ground = false; pop(b, null); } }
      if (wallT >= 0) { wallT += dt; for (let i = 0; i < 22; i++) { const s = spikes[i], up = Math.min(1, Math.max(0, (wallT - s.d) * 5)), k = up * (2 - up) * (wallT > 6 ? Math.max(0, 1 - (wallT - 6)) : 1) + 1e-4; _n.set(s.tx, 1, s.tz).normalize(); _m.compose(s.p, _q.setFromUnitVectors(UP, _n), _s.set(s.w * Math.min(1, k * 1.3), s.h * k, s.w * Math.min(1, k * 1.3))); wall.setMatrixAt(i, _m); } wall.instanceMatrix.needsUpdate = true; if (wallT > 7) { wallT = -1; wall.visible = false; } }
    },
    reset() { for (const b of balls) if (b.on) end(b); for (let i = 0; i < 3; i++) cup[i] = K.free(cup[i]); wallT = -1; wall.visible = false; }
  };
  function waterHit(h) { const b = K.ctx.getBuilt && K.ctx.getBuilt(); if (!b || !b.freezeAt) return false; const y = b.waterY ?? null; if (y === null || h.dir.y > -0.02) return false; const d = (h.origin.y - y) / -h.dir.y; if (d < 0 || d > 40) return false; hit.point.copy(h.origin).addScaledVector(h.dir, d); hit.normal.copy(UP); return true; }
  function fan(h) { // Frost Fan: everything in a wide arc freezes, ice stands along the path
    const f = _b.copy(h.dir).setY(0); if (f.lengthSq() < 0.01) f.copy(K.camD).setY(0); f.normalize(); const T = K.ctx.targets(); for (let i = 0; i < T.length; i++) { const t = T[i]; if (!K.aimable(t)) continue; K.mid(t, _a).sub(K.camP); const d = _a.length(); if (d < 34 && _a.dot(f) / d > 0.55) chill(t, 2, K.mid(t, _a), f); }
    for (let i = 0; i < 22; i++) { const s = spikes[i], k = i / 21 * 2 - 1, a = k * 0.85, r = 7 + (i % 3) * 0.55, cx = Math.cos(a), sx = Math.sin(a), dx = f.x * cx - f.z * sx, dz = f.z * cx + f.x * sx; s.p.set(K.camP.x + dx * r, 0, K.camP.z + dz * r); const gy = K.ground(s.p.x, s.p.z, K.camP.y); s.p.y = gy === null || K.camP.y - gy > 14 ? K.camP.y - 2.6 : gy - 0.1; s.h = 1.2 + Math.random() * 1.5; s.w = 0.7 + Math.random() * 0.5; s.d = Math.abs(k + 1) * 0.18; s.tx = dx * 0.25 + (Math.random() - 0.5) * 0.3; s.tz = dz * 0.25 + (Math.random() - 0.5) * 0.3; if (i % 5 === 0) { _a.copy(s.p); _a.y += 1; K.tryFx('frost', _a, 1); iceWater(s.p, 2); } }
    wallT = 0; wall.material.color.setHex(gold() ? 0xffe6ad : 0xbfeeff); wall.visible = true; K.shock(_a.copy(K.camP).setY(K.camP.y - 1.5), 16, hex(), 0.9, UP, 0.7); K.sfx('freeze', K.camP, 1); K.sfx('iceCrack', K.camP, 1); K.recoil(h.i, h.dir);
  }
}
