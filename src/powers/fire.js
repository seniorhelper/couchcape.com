// Comet Cup: a fireball grows in the cupped palm (full at 1.8 s), then flies with the push or throw of the hand.
// Palm Blast: a held flame stream. Flower Burst: a ring of flame. Kindle can also pull the heat out of a blaze to put it out.
import * as THREE from 'three';
const V3 = THREE.Vector3, FULL = 1.8, UP = new V3(0, 1, 0);
const _a = new V3(), _b = new V3(), _n = new V3();

export default function make(K) {
  const N = 7, balls = []; for (let i = 0; i < N; i++) balls.push({ on: false, pos: new V3(), prev: new V3(), vel: new V3(), size: 0.3, life: 0, tg: null, vis: null, trail: 0, real: true, hex: 0, big: false });
  const cup = [null, null, null], flames = [null, null, null], tick = new Float32Array(3), scorchT = new Float32Array(3), cool = { p: 0, s: 0 }; const hit = K.makeHit();
  const real = () => K.hero === 'kindle' || K.hero === 'zman';             // living fire; the light heroes throw star-stuff instead
  const hexOf = () => (real() ? 0xff8a2a : K.hex), kind = b => (b.real ? 'fire' : 'shot');

  // one flying or charging ball: fx.fireball when it exists, else the shader ball with motes
  function vis(size, hex, isReal) {
    const v = { fx: null, orb: null };
    const f = K.fx(); if (f && f.fireball) { try { v.fx = f.fireball({ color: isReal ? undefined : hex }) || null; } catch (e) { K.warn('fx.fireball', e); } }
    if (!v.fx) v.orb = K.orb(0, hex); return v;
  }
  function show(v, pos, vel, size, charge, dt, hex) {
    if (v.fx) { if (!v.fx.launched) { v.fx.pos.copy(pos); v.fx.charge = charge; } return; }
    if (v.orb) { v.orb.position.copy(pos); v.orb.scale.setScalar(size); }
    if (Math.random() < dt * 60 * K.few()) K.mote(pos.x + (Math.random() - 0.5) * size, pos.y + (Math.random() - 0.5) * size, pos.z + (Math.random() - 0.5) * size, vel.x * 0.1, 0.6 + vel.y * 0.1, vel.z * 0.1, hex, size * 1.5, 0.45, -1);
  }
  function drop(v) { if (!v) return null; if (v.fx && v.fx.alive) { try { v.fx.cancel(); } catch (e) { K.warn('fireball.dispose', e); } } K.free(v.orb); return null; }

  function launch(from, vel, size, big, v, target) {
    let b = balls.find(x => !x.on); if (!b) { b = balls[0]; end(b); } b.on = true; b.real = real(); b.hex = hexOf(); b.pos.copy(from); b.prev.copy(from); b.vel.copy(vel); b.size = size; b.big = big; b.life = 5; b.tg = target; b.vis = v || vis(size, b.hex, b.real);
    if (b.vis.fx) { b.vis.fx.pos.copy(from); b.vis.fx.charge = big ? Math.max(0.2, (size - 0.09) / 0.26) : 0.12; b.vis.fx.launch(vel); } return b;
  }
  function end(b) { b.on = false; b.tg = null; b.vis = drop(b.vis); }
  function blow(b, target, normal, ground) {
    const s = b.big ? 0.8 + b.size * 4 : 0.7; _a.copy(b.pos);
    if (!K.tryFx('explode', _a, { size: s, fire: b.real, debris: b.big ? 10 : 0, sound: true, color: b.real ? undefined : b.hex })) { K.flash(_a, b.hex, s * 3); K.burst(_a, 30 * s, b.hex, 5 * s, 0.35 * s, 0.9, 2); K.shock(_a, s * 3.4, b.hex, 0.6, normal); K.sfx('explosion', _a, 0.8, s); }
    if (ground) K.tryFx('scorch', _a, normal, s * 1.4);
    if (target) K.hit(target, kind(b), 1 + s, _a, b.vel); K.splash(_a, b.big ? 1.6 + s * 2.6 : 1.6, kind(b), s, target); end(b);
  }

  function aimBall(h, speed, out) { // aim help: lead gently toward the best foe within 15 degrees, with arc
    const t = K.pick(h.origin, h.dir, 0.966, 110); if (!t) { out.copy(h.dir).multiplyScalar(speed); return null; }
    K.mid(t, _b); const d = _b.distanceTo(h.origin); out.subVectors(_b, h.origin).normalize().multiplyScalar(speed); out.y += K.grav() * 0.5 * 3.2 * (d / speed); return t;
  }

  return {
    id: 'fire', name: 'Comet Cup',
    start(h) {
      if (h.slot === 'primary') { if (K.time < cool.p) return false; if (!K.safe(h.origin, h.dir, 60, 1.4)) return false; cool.p = K.time + 0.42; const t = aimBall(h, 44, _a); launch(h.origin, _a, 0.13, false, null, t); K.sfx('fireWhoosh', h.origin); K.recoil(h.i, h.dir); K.glow(h.i, h.origin, hexOf(), 1); return true; }
      if (h.slot === 'charged') { drop(cup[h.i]); cup[h.i] = vis(0.03, hexOf(), real()); K.sfx('fireCharge', h.origin, 1, FULL); return true; }
      if (h.slot === 'special') { if (K.time < cool.s) return false; cool.s = K.time + 4; burst(h); return true; }
      if (!K.safe(h.origin, h.dir, 14, 1.4)) return false; // stream
      if (!flames[h.i]) { const f = K.fx(); if (f && f.flame) { try { flames[h.i] = f.flame({ size: 0.9, reach: 11, on: false, color: real() ? undefined : K.hex }); } catch (e) { K.warn('fx.flame', e); } } }
      tick[h.i] = 0; scorchT[h.i] = 0.4; K.sfx('fireWhoosh', h.origin, 0.7); return true;
    },
    hold(dt, h) {
      const i = h.i, hex = hexOf();
      if (h.slot === 'charged') { // breathing, crackling ball that sits just above the palm
        const k = Math.min(1, h.t / FULL), size = 0.025 + 0.085 * (1 - (1 - k) * (1 - k)) + (k >= 1 ? Math.sin(K.time * 14) * 0.004 : 0); _a.copy(h.origin); _a.y += size * 0.9; _n.set(0, 0, 0); if (cup[i]) show(cup[i], _a, _n, size, k, dt, hex); if (!cup[i]) { K.glow(i, _a, hex, 0.35 + k * 0.75); K.dial(i, _a, hex, k); } /* the real fireball shows its own charge by size; the flat dial is only a fallback */ K.ctx.SFX.fireLoop?.(0.25 + k * 0.5, _a, i); return;
      }
      if (h.slot !== 'stream' && h.slot !== 'beam') return;
      tick[i] -= dt; const check = tick[i] <= 0; if (check) tick[i] = 0.12;
      if (check && K.personAhead(h.origin, h.dir, 14, 1.4)) { K.refuse(); h.blocked = 0.4; } if (h.blocked > 0) h.blocked -= dt; const on = !(h.blocked > 0), f = flames[i];
      const src = on && K.hero === 'kindle' ? fireSource(h) : null;
      if (f) { f.pos.copy(h.origin).addScaledVector(h.dir, 0.05); f.dir.copy(h.dir); f.on = on && !src; if (typeof f.power === 'function') f.power(Math.min(1, h.t * 3)); else f.power = Math.min(1, h.t * 3); }
      K.ctx.SFX.fireLoop?.(on ? 0.9 : 0, h.origin, i); K.glow(i, h.origin, hex, on ? 0.8 : 0.1); if (!on) return;
      if (src) { // Kindle drinks the fire: heat runs back into the palm
        _a.copy(src._wp || src.pos); for (let n = 0; n < 2; n++) if (Math.random() < dt * 50 * K.few()) { _b.subVectors(h.origin, _a); K.mote(_a.x + (Math.random() - 0.5) * 2, _a.y + Math.random() * 2, _a.z + (Math.random() - 0.5) * 2, _b.x * 1.2, _b.y * 1.2, _b.z * 1.2, 0xff9a3a, 0.3, 0.8, 0); }
        if (K.soak(src, 'fire', dt, 0.3)) K.hit(src, 'douse', 1, _a, h.dir); return;
      }
      if (!f) for (let n = 0; n < 3; n++) if (Math.random() < K.few()) { const s = 12 + Math.random() * 5, w = 1.6; K.mote(h.origin.x, h.origin.y, h.origin.z, h.dir.x * s + (Math.random() - 0.5) * w, h.dir.y * s + (Math.random() - 0.5) * w, h.dir.z * s + (Math.random() - 0.5) * w, Math.random() < 0.4 ? 0xffd070 : hex, 0.5, 0.7, -2); }
      const T = K.ctx.targets(); for (let n = 0; n < T.length; n++) { const t = T[n]; if (!K.aimable(t)) continue; K.mid(t, _a).sub(h.origin); const d = _a.length(); if (d > 13 + t.radius) continue; if (_a.dot(h.dir) / d < 0.93 && d > t.radius + 1) continue; if (K.soak(t, 'fire', dt, 0.35)) K.hit(t, real() ? 'fire' : 'shot', 0.6, K.mid(t, _a), h.dir); }
      scorchT[i] -= dt; if (scorchT[i] <= 0) { scorchT[i] = 0.35; K.trace(h.origin, h.dir, 11, 0, hit); if (hit.ground) { K.tryFx('scorch', hit.point, hit.normal, 0.9); K.tryFx('embers', hit.point, 4); } }
    },
    stop(h) {
      const i = h.i; K.ctx.SFX.fireLoop?.(0, h.origin, i);
      if (h.slot === 'stream' || h.slot === 'beam') { const f = flames[i]; if (f) f.on = false; return; }
      if (h.slot !== 'charged') return;
      const v = cup[i]; cup[i] = null; if (!v) return; const k = Math.min(1, h.t / FULL), size = 0.09 + 0.26 * k;
      if (h.cancel || !K.safe(h.origin, h.dir, 60, 1.6)) { drop(v); K.burst(h.origin, 10, hexOf(), 0.7, 0.06, 0.5, -1); K.sfx('sizzle', h.origin, 0.5); return; }
      const hand = h.vel.length(), speed = Math.min(52, 20 + hand * 9 + k * 6); let t = null;
      if (hand > 0.6) { _n.copy(h.vel).divideScalar(hand); if (_n.dot(h.dir) > 0.35) { _b.copy(h.dir); h.dir.lerp(_n, 0.45).normalize(); } } // the throw shapes the shot
      t = aimBall(h, speed, _a); if (!t) _a.y += 2.2 * K.grav(); _b.copy(h.origin); _b.y += size * 0.5; launch(_b, _a, size, true, v, t);
      K.sfx('fireWhoosh', h.origin, 1); K.recoil(i, h.dir); K.flash(h.origin, hexOf(), 0.7); K.burst(h.origin, 16, hexOf(), 4, 0.08, 0.5, 0, h.dir, 0.5);
    },
    update(dt) {
      for (const b of balls) {
        if (!b.on) continue; b.life -= dt; b.prev.copy(b.pos);
        if (b.tg && K.aimable(b.tg)) { K.mid(b.tg, _a).sub(b.pos).normalize().multiplyScalar((b.vis.fx ? b.vis.fx.vel : b.vel).length()); b.vel.lerp(_a, Math.min(1, dt * 1.8)); } if (b.vis.fx) { b.pos.copy(b.vis.fx.pos); if (!K.grav()) b.vis.fx.vel.y += 3.2 * dt; if (!b.vis.fx.alive) { end(b); continue; } if (b.tg && K.aimable(b.tg)) b.vis.fx.vel.lerp(_a, Math.min(1, dt * 1.8)); continue; } // fx flies it, bursts it and does the hits; we only steer
        b.vel.y -= 3.2 * K.grav() * dt; b.pos.addScaledVector(b.vel, dt);
        show(b.vis, b.pos, b.vel, b.size, 1, dt, b.hex); b.trail -= dt; if (b.trail <= 0) { b.trail = 0.07; if (b.big && b.real) K.tryFx('smoke', b.pos, { size: b.size * 1.6, life: 1.4, rise: 0.4, dark: true }); }
        const len = _n.subVectors(b.pos, b.prev).length(); if (len > 1e-4) { _n.divideScalar(len); K.trace(b.prev, _n, len + b.size, 0, hit); if (hit.target || hit.ground) { b.pos.copy(hit.point); _b.copy(hit.normal); blow(b, hit.target, _b, hit.ground); continue; } }
        if (b.life <= 0) blow(b, null, UP, false);
      }
    },
    reset() { for (const b of balls) if (b.on) end(b); for (let i = 0; i < 3; i++) { cup[i] = drop(cup[i]); if (flames[i]) { try { flames[i].on = false; flames[i].dispose(); } catch (e) { K.warn('flame.dispose', e); } flames[i] = null; } K.ctx.SFX.fireLoop?.(0, null, i); } }
  };

  function fireSource(h) { const T = K.ctx.targets(); let best = null, bd = 40; for (const t of T) { if (!t.alive || !t.fireSource) continue; _a.subVectors(t.pos, h.origin); const d = _a.length(); if (d < bd && _a.dot(h.dir) / d > 0.9) { bd = d; best = t; } } return best; }
  function burst(h) { // Flower Burst: ring of flame rolling out from the hero
    const hex = hexOf(); _a.copy(h.origin); K.shock(_a, 11, hex, 0.8); K.flash(_a, hex, 2); K.sfx('fireWhoosh', _a, 1); K.recoil(h.i, h.dir);
    const n = Math.max(6, Math.round(26 * K.few())); for (let i = 0; i < n; i++) { const a = i / n * 6.283; K.mote(_a.x + Math.cos(a), _a.y, _a.z + Math.sin(a), Math.cos(a) * 12, 0.5 + Math.random(), Math.sin(a) * 12, i % 3 ? hex : 0xffd070, 1.1, 0.8, -1); }
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; _b.set(_a.x + Math.cos(a) * 5, _a.y - 0.3, _a.z + Math.sin(a) * 5); K.tryFx('embers', _b, 8); } K.splash(_a, 12, real() ? 'fire' : 'shot', 2);
  }
}
