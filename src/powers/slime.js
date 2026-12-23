// Gloop: lobbed globs that splat and cover a foe, a slime hose, and the liquid-body move (3 s: melt, sweep over the foe, flow back).
// While liquid the bus says 'heroLiquid' { on, secs, color } so the view can melt the hero model too.
import * as THREE from 'three';
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _n = new V3(), UP = new V3(0, 1, 0);

export default function make(K) {
  const globs = []; for (let i = 0; i < 9; i++) globs.push({ on: false, orb: null, pos: new V3(), prev: new V3(), vel: new V3(), size: 0.1, tg: null, life: 0, big: false, seed: i });
  const cup = [null, null, null], rate = new Float32Array(3), chk = new Float32Array(3), hit = K.makeHit(); let cool = 0, coolS = 0;
  const hex = () => (K.hero === 'verdant' ? 0xb7e04a : 0x74e82f);
  const liq = { t: -1, orb: null, drops: [null, null, null], tg: null, from: new V3(), to: new V3(), done: false };
  function end(g) { g.on = false; g.tg = null; g.orb = K.free(g.orb); }
  function lob(h, speed, size, big, orb) {
    let g = globs.find(x => !x.on); if (!g) { g = globs[0]; end(g); } g.on = true; g.big = big; g.size = size; g.life = 4; g.orb = orb || K.orb(1, hex()); g.pos.copy(h.origin); g.tg = K.pick(h.origin, h.dir, 0.95, 70);
    if (g.tg) { K.mid(g.tg, _b); const d = _b.distanceTo(h.origin); g.vel.subVectors(_b, h.origin).normalize().multiplyScalar(speed); g.vel.y += K.grav() * 0.5 * 9 * d / speed; } else { g.vel.copy(h.dir).multiplyScalar(speed); g.vel.y += 1.6 * K.grav(); } return g;
  }
  function splat(p, n, size) { if (!K.tryFx('slimeSplat', p, n, size, hex())) { K.burst(p, 16 * size, hex(), 4, 0.14, 0.8, 9, n, 0.3); K.shock(p, size * 1.8, hex(), 0.5, n, 0.8); } K.sfx('slime', p, Math.min(1, 0.4 + size * 0.3)); }
  return {
    id: 'slime', name: 'Slime Time',
    start(h) {
      if (h.slot === 'primary') { if (K.time < cool || !K.safe(h.origin, h.dir, 40, 1.3)) return false; cool = K.time + 0.45; lob(h, 30, 0.13, false, null); K.sfx('slime', h.origin, 0.5); K.recoil(h.i, h.dir); K.glow(h.i, h.origin, hex(), 0.6); return true; }
      if (h.slot === 'charged') { K.free(cup[h.i]); cup[h.i] = K.orb(1, hex()); K.sfx('slime', h.origin, 0.3); return true; }
      if (h.slot === 'special') return melt();
      if (!K.safe(h.origin, h.dir, 25, 1.3)) return false; rate[h.i] = 0; chk[h.i] = 0; return true;
    },
    hold(dt, h) {
      const i = h.i;
      if (h.slot === 'charged') { const k = Math.min(1, h.t / 1.6), o = cup[i], w = 1 + 0.18 * Math.sin(K.time * 11); _a.copy(h.origin); _a.y += 0.06; const s = 0.025 + 0.045 * k; if (o) { o.position.copy(_a); o.scale.set(s * w, s / w, s * w); } K.glow(i, _a, hex(), 0.2 + k * 0.4); K.dial(i, _a, hex(), k); return; }
      if (h.slot !== 'stream' && h.slot !== 'beam') return;
      chk[i] -= dt; if (chk[i] <= 0) { chk[i] = 0.15; if (K.personAhead(h.origin, h.dir, 25, 1.3)) { K.refuse(); h.blocked = 0.5; } } if (h.blocked > 0) { h.blocked -= dt; return; }
      rate[i] -= dt; if (rate[i] <= 0) { rate[i] = 0.13; const g = lob(h, 24, 0.055 + Math.random() * 0.03, false, null); g.vel.x += (Math.random() - 0.5) * 1.6; g.vel.y += (Math.random() - 0.5) * 1.2; g.vel.z += (Math.random() - 0.5) * 1.6; K.glow(i, h.origin, hex(), 0.4); }
    },
    stop(h) { if (h.slot !== 'charged') return; const o = cup[h.i]; cup[h.i] = null; if (!o) return; if (h.cancel || !K.safe(h.origin, h.dir, 45, 1.6)) { K.free(o); splat(h.origin, UP, 0.15); return; } const k = Math.min(1, h.t / 1.6); lob(h, 20 + Math.min(14, h.vel.length() * 6), 0.12 + 0.26 * k, true, o); K.recoil(h.i, h.dir); K.sfx('throw', h.origin, 0.6, 0.4); },
    update(dt) {
      for (const g of globs) {
        if (!g.on) continue; g.life -= dt; g.prev.copy(g.pos); g.vel.y -= 9 * K.grav() * dt; if (g.tg && K.aimable(g.tg)) { K.mid(g.tg, _a).sub(g.pos).normalize().multiplyScalar(g.vel.length()); g.vel.x += (_a.x - g.vel.x) * Math.min(1, dt * 2.5); g.vel.z += (_a.z - g.vel.z) * Math.min(1, dt * 2.5); } g.pos.addScaledVector(g.vel, dt);
        if (g.orb) { const st = Math.min(0.5, g.vel.length() * 0.014), w = 1 + 0.12 * Math.sin(K.time * 17 + g.seed * 2); g.orb.position.copy(g.pos); g.orb.scale.set(g.size * (1 - st * 0.5) * w, g.size * (1 - st * 0.5) / w, g.size * (1 + st)); g.orb.lookAt(_a.copy(g.pos).add(g.vel)); }
        const len = _n.subVectors(g.pos, g.prev).length(); if (len < 1e-4) continue; K.trace(g.prev, _n.divideScalar(len), len + g.size, 0, hit);
        if (hit.target || hit.ground) { const s = g.big ? 0.8 + g.size * 5 : 0.35 + g.size * 3; splat(hit.point, hit.normal, s); if (hit.target) K.hit(hit.target, 'slime', g.big ? 3 : g.size < 0.1 ? 0.4 : 1, hit.point, g.vel); if (g.big) K.splash(hit.point, 1.6 + g.size * 9, 'slime', 1.5, hit.target); end(g); } else if (g.life <= 0) end(g);
      }
      if (liq.t >= 0) stepLiquid(dt);
    },
    get liquid() { return liq.t >= 0; },
    reset() { for (const g of globs) if (g.on) end(g); for (let i = 0; i < 3; i++) cup[i] = K.free(cup[i]); if (liq.t >= 0) finish(); }
  };
  function melt() {
    if (K.time < coolS || liq.t >= 0) return false; coolS = K.time + 6; liq.t = 0; liq.done = false; liq.tg = null; const o = K.highlight(2) || K.highlight(1) || K.highlight(0); if (o && K.aimable(o) && !o.testSphere) liq.tg = o; else liq.tg = K.pick(K.camP, K.camD, 0.8, 60);
    liq.from.copy(K.camP).addScaledVector(K.camD, 1.4); liq.from.y -= 0.9; liq.to.copy(liq.tg ? K.mid(liq.tg, _a) : _a.copy(K.camP).addScaledVector(K.camD, 14)); liq.orb = K.orb(1, hex()); for (let i = 0; i < 3; i++) liq.drops[i] = K.orb(1, hex());
    try { K.ctx.bus.emit('heroLiquid', { on: true, secs: 3, color: hex() }); } catch (e) { K.warn('heroLiquid', e); } K.sfx('slime', K.camP, 1); return true;
  }
  function stepLiquid(dt) { // 0 to 0.5 pool up, to 1.3 surge out, to 2.2 cover, to 3 flow home
    liq.t += dt; const t = liq.t; if (liq.tg) { if (liq.tg.pos && !liq.done) K.mid(liq.tg, liq.to); } _b.copy(K.camP).addScaledVector(K.camD, 1.4); _b.y -= 0.9; liq.from.lerp(_b, Math.min(1, dt * 4));
    const go = t < 0.5 ? 0 : t < 1.3 ? (t - 0.5) / 0.8 : t < 2.2 ? 1 : 1 - (t - 2.2) / 0.8, e = go * go * (3 - 2 * go), cover = liq.tg ? liq.tg.radius * 1.35 : 1.2, near = Math.min(1, t * 3) * 0.42, size = near + (cover - near) * (t < 1.3 ? e * e : t < 2.2 ? 1 : e * e);
    const o = liq.orb, w = 1 + 0.12 * Math.sin(K.time * 9); _a.lerpVectors(liq.from, liq.to, e); _a.y += Math.sin(e * Math.PI) * 2.2; if (o) { const move = Math.sin(go * Math.PI); o.position.copy(_a); o.scale.set(size * w * (1 - move * 0.25), size / w * (1 - move * 0.25), size * (1 + move * 0.9)); o.lookAt(liq.to); }
    for (let i = 0; i < 3; i++) { const d = liq.drops[i]; if (!d) continue; const l = Math.max(0, e - 0.12 * (i + 1)); d.position.lerpVectors(liq.from, liq.to, l); d.position.y += Math.sin(l * Math.PI) * 2.2 + Math.sin(K.time * 6 + i * 2) * 0.15; d.position.x += Math.sin(K.time * 5 + i) * 0.25; d.scale.setScalar(Math.max(0.02, size * (0.45 - i * 0.1) * Math.min(1, Math.sin(Math.max(0.05, l) * Math.PI) + 0.2))); }
    if (!liq.done && t >= 1.3) { liq.done = true; splat(liq.to, UP, Math.min(3, cover)); if (liq.tg) K.hit(liq.tg, 'slime', 5, liq.to, K.camD); K.splash(liq.to, 6, 'slime', 2, liq.tg); }
    if (t >= 3) finish();
  }
  function finish() { liq.t = -1; liq.tg = null; liq.orb = K.free(liq.orb); for (let i = 0; i < 3; i++) liq.drops[i] = K.free(liq.drops[i]); try { K.ctx.bus.emit('heroLiquid', { on: false }); } catch (e) { K.warn('heroLiquid', e); } }
}
