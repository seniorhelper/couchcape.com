// Ricochet balls that speed up with every bounce, and bounce pads that spring the hero (and thrown things) upward.
import * as THREE from 'three';
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _n = new V3(), UP = new V3(0, 1, 0);

export default function make(K) {
  const balls = []; for (let i = 0; i < 6; i++) balls.push({ on: false, orb: null, pos: new V3(), prev: new V3(), vel: new V3(), size: 0.12, n: 0, max: 5, life: 0, last: null, sq: 1, turn: 0 });
  const cup = [null, null, null], rate = new Float32Array(3), hit = K.makeHit(); let cool = 0, coolS = 0;
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.28, 40, 1), new THREE.MeshStandardMaterial({ color: 0xff5fa8, roughness: 0.35, emissive: 0x40102a })); pad.visible = false; K.root.add(pad);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.13, 10, 40), new THREE.MeshStandardMaterial({ color: 0x2a2f3c, roughness: 0.5, metalness: 0.3 })); rim.rotation.x = Math.PI / 2; rim.position.y = 0.12; pad.add(rim); const padS = { t: -1, sq: 0 }, up = { v: 0 };
  function end(b) { b.on = false; b.last = null; b.orb = K.free(b.orb); }
  function send(h, speed, size, max, orb) { let b = balls.find(x => !x.on); if (!b) { b = balls[0]; end(b); } b.on = true; b.n = 0; b.max = max; b.size = size; b.life = 7; b.last = null; b.sq = 1; b.turn = 1.1; b.orb = orb || K.orb(3, K.hex); b.pos.copy(h.origin); const t = K.pick(h.origin, h.dir, 0.966, 90); if (t) b.vel.subVectors(K.mid(t, _a), h.origin).normalize(); else b.vel.copy(h.dir); b.vel.multiplyScalar(speed); }
  function bounceOff(b, normal, target) {
    b.n++; b.sq = 0.55; const sp = Math.min(80, b.vel.length() * 1.17); K.sfx('boing', b.pos, Math.min(1, 0.45 + b.n * 0.08)); K.burst(b.pos, 7, K.hex, 3, 0.08, 0.35, 4, normal, 0.3); K.shock(b.pos, b.size * 6, K.hex, 0.35, normal, 0.7);
    if (target) { K.hit(target, 'impact', sp * 40 * (1 + b.size * 5), b.pos, b.vel); b.last = target; } b.vel.reflect(normal).normalize();
    const nx = K.nearest(b.pos, 45, b.last); if (nx) { K.mid(nx, _a).sub(b.pos).normalize(); if (_a.dot(normal) > -0.2) b.vel.lerp(_a, 0.8).normalize(); } b.vel.multiplyScalar(sp); b.pos.addScaledVector(normal, b.size + 0.03); if (b.n >= b.max) b.life = Math.min(b.life, 0.4);
  }
  return {
    id: 'bounce', name: 'Ricochet',
    start(h) {
      if (h.slot === 'primary') { if (K.time < cool || !K.safe(h.origin, h.dir, 50, 1.2)) return false; cool = K.time + 0.4; send(h, 32, 0.12, 5, null); K.sfx('boing', h.origin, 0.6); K.recoil(h.i, h.dir); K.glow(h.i, h.origin, K.hex, 0.6); return true; }
      if (h.slot === 'charged') { K.free(cup[h.i]); cup[h.i] = K.orb(3, K.hex); K.sfx('fireCharge', h.origin, 0.4); return true; }
      if (h.slot === 'special') return padDown();
      if (!K.safe(h.origin, h.dir, 50, 1.2)) return false; rate[h.i] = 0; return true;
    },
    hold(dt, h) {
      if (h.slot === 'charged') { const k = Math.min(1, h.t / 1.5), o = cup[h.i]; _a.copy(h.origin); _a.y += 0.06 + Math.abs(Math.sin(h.t * 9)) * 0.03 * (1 + k); if (o) { o.position.copy(_a); o.scale.setScalar(0.022 + 0.036 * k); o.rotation.x += dt * 8 * k; } K.dial(h.i, _a, K.hex, k); K.glow(h.i, _a, K.hex, 0.2 + 0.4 * k); return; }
      if (h.slot !== 'stream' && h.slot !== 'beam') return; rate[h.i] -= dt; if (rate[h.i] > 0) return; rate[h.i] = 0.32; if (!K.safe(h.origin, h.dir, 50, 1.2)) return; send(h, 28, 0.075, 3, null); K.sfx('boing', h.origin, 0.35); K.recoil(h.i, h.dir);
    },
    stop(h) { if (h.slot !== 'charged') return; const o = cup[h.i]; cup[h.i] = null; if (!o) return; if (h.cancel || !K.safe(h.origin, h.dir, 60, 1.5)) { K.free(o); return; } const k = Math.min(1, h.t / 1.5); send(h, 26 + Math.min(20, h.vel.length() * 8), 0.14 + 0.3 * k, 5 + Math.round(4 * k), o); K.recoil(h.i, h.dir); K.sfx('boing', h.origin, 1); },
    update(dt) {
      for (const b of balls) {
        if (!b.on) continue; b.life -= dt; b.turn -= dt; if (b.life <= 0) { K.burst(b.pos, 10, K.hex, 2, 0.08, 0.4, 2); end(b); continue; } b.prev.copy(b.pos); b.vel.y -= 4 * K.grav() * dt; b.pos.addScaledVector(b.vel, dt); b.sq += (1 - b.sq) * Math.min(1, dt * 10);
        const len = _n.subVectors(b.pos, b.prev).length(); if (len > 1e-4) { K.trace(b.prev, _n.divideScalar(len), len + b.size, 0, hit, b.last); if (hit.target || hit.ground) { b.pos.copy(hit.point); _b.copy(hit.normal); bounceOff(b, _b, hit.target); b.turn = 1.1; } else if (b.turn <= 0 && b.n < b.max) { b.turn = 1.1; const nx = K.nearest(b.pos, 60, b.last); if (nx) { _b.copy(b.vel).normalize().negate(); bounceOff(b, _b, null); } else b.life = Math.min(b.life, 1); } }
        if (b.orb) { b.orb.position.copy(b.pos); b.orb.scale.set(b.size / Math.sqrt(b.sq), b.size / Math.sqrt(b.sq), b.size * b.sq); b.orb.lookAt(_a.copy(b.pos).add(b.vel)); }
      }
      if (padS.t >= 0) { padS.t += dt; padS.sq *= Math.exp(-dt * 5); const g = Math.min(1, padS.t * 5) * (padS.t > 9 ? Math.max(0.01, 1 - (padS.t - 9) * 3) : 1); pad.scale.set(g, g * (1 - 0.6 * padS.sq * Math.cos(padS.t * 22)), g); if (padS.t > 9.3) { padS.t = -1; pad.visible = false; } K.eachBody(padBody); }
      if (up.v > 0.05) { const r = K.ctx.rig.position, top = K.ctx.flight.maxY ?? 300; r.y = Math.min(top, r.y + up.v * dt); up.v *= Math.exp(-dt * 1.9); } // smooth lift, straight up only (comfort)
    },
    reset() { for (const b of balls) if (b.on) end(b); for (let i = 0; i < 3; i++) cup[i] = K.free(cup[i]); padS.t = -1; pad.visible = false; up.v = 0; }
  };
  function padBody(b) { if (!b.vel || !b.pos) return; const dx = b.pos.x - pad.position.x, dz = b.pos.z - pad.position.z; if (dx * dx + dz * dz < 4 && Math.abs(b.pos.y - (b.radius || 0.5) - pad.position.y) < 0.8 && b.vel.y < 0.5) { b.vel.y = Math.max(9, -b.vel.y * 1.2); b.asleep = false; padS.sq = 1; K.sfx('boing', b.pos, 1); } }
  function padDown() {
    if (K.time < coolS) return false; coolS = K.time + 2.2; const g = K.ground(K.camP.x, K.camP.z, K.camP.y); pad.position.set(K.camP.x, g !== null && K.camP.y - g < 7 ? g + 0.14 : K.camP.y - 2, K.camP.z); _b.copy(K.camD).setY(0); if (_b.lengthSq() > 0.01) pad.position.addScaledVector(_b.normalize(), 0.9);
    pad.material.color.setHex(K.hex); pad.visible = true; padS.t = 0; padS.sq = 1; up.v = K.ctx.settings.comfort === 'comfortable' ? 9 : 14; K.shock(pad.position, 4, K.hex, 0.6, UP); K.sfx('boing', pad.position, 1); K.splash(pad.position, 4, 'impact', 600); try { K.ctx.bus.emit('bouncePad', { pos: pad.position }); } catch (e) { K.warn('bouncePad', e); } return true;
  }
}
