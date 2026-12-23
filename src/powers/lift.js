// Grab and Throw. Fist on a highlighted thing: it strains loose, floats to the hand and trails it with real-feeling lag.
// Open the hand while moving to throw (hand speed x strength); open it at rest to set the thing down gently.
import * as THREE from 'three';
import { LIMIT_KG } from './loadouts.js';
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _d = new V3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), ZERO = new V3();

export default function make(K) {
  const S = [0, 1, 2].map(() => ({ g: null, t: 0, lost: 0, strain: 0, pos: new V3(), last: new V3(), vel: new V3(), q0: new THREE.Quaternion(), c: 0, r: 1, y0: 0, ring: Array.from({ length: 12 }, () => ({ v: new V3(), t: -9 })), ri: 0, swing: new V3() }));
  const out = [], settle = []; let arm = null;
  K.isPerson = g => !!(g.person || (g.obj && g.obj.userData.person)); K.isGentle = g => !!(g.gentle || g.obj.userData.gentle || (K.ctx.sys.unlocks && K.ctx.sys.unlocks.grabbables && K.ctx.sys.unlocks.grabbables.includes(g)));
  const massOf = g => g.mass ?? g.obj.userData.mass ?? 40, radOf = g => g.radius ?? g.obj.userData.radius ?? 0.6;
  const limit = () => LIMIT_KG[K.strength] || 90;
  // remember where a thing came from, once, so it can go home if it drops out of the world
  function remember(g) { let r = out.find(x => x.g === g); if (!r) { r = { g, p: g.obj.position.clone(), q: g.obj.quaternion.clone(), s: g.obj.scale.clone(), t: 0, air: true }; out.push(r); if (out.length > 40) out.shift(); } r.t = 0; r.air = true; return r; }
  K.remember = remember;
  function impact(g, speed, p, n) {
    let own = false; const f = g.onImpact || g.obj.userData.onImpact; if (f) { own = true; try { f.call(g, speed, p, n); } catch (e) { K.warn('onImpact', e); } }
    const dent = g.dent || g.obj.userData.dent; if (dent && speed > 4) { try { dent.call(g, p, Math.min(1, speed / 25)); } catch (e) { K.warn('dent', e); } } if (own) return;
    const m = massOf(g), k = Math.min(1, speed / 20); if (m >= 500 && speed > 13) { if (!K.tryFx('explode', p, { size: 2.2 + 2.6 * k, fire: true, debris: 10, sound: true })) { K.flash(p, 0xffc070, 5); K.burst(p, 36, 0xff9a40, 9, 0.4, 0.9, 5); K.shock(p, 8, 0xffc890, 0.6, n); } K.sfx('carCrunch', p, 1, k); }
    else if (speed > 2) { if (!K.tryFx('dust', p, 0.4 + k)) K.burst(p, 10, 0xb9a88a, 2 + 3 * k, 0.2, 0.7, 4); if (speed > 6) K.tryFx('sparks', p, n, 10 * k + 4); K.sfx(m > 300 ? 'carCrunch' : 'punch', p, 0.4 + 0.6 * k, k); }
  }
  // send a body flying; used by throw, punch, quake and pads
  K.toss = (g, vel, ang) => { remember(g); const i = settle.findIndex(s => s.g === g); if (i >= 0) settle.splice(i, 1); return K.throwBody(g.obj, { radius: radOf(g), mass: massOf(g), vel, angVel: ang || ZERO, gravity: g.gravity ?? (K.ctx.getBuilt()?.gravity ?? 1), bounce: g.bounce ?? 0.28, drag: 0.04, life: 14, onImpact: (s, p, n) => impact(g, s, p, n) }); };

  function grab(i, h) {
    const s = S[i]; if (s.g) return true; const g = K.highlight(i); if (!g || !g.obj || !K.grabs.includes(g) || K.isPerson(g)) return false; if (K.held.includes(g)) return false;
    const m = massOf(g), L = limit(); if (m > L) { K.sfx('punch', g._wp, 0.4); K.toast(K.strength >= 5 ? 'Too heavy, even for you!' : 'Too heavy! Try something smaller, or play as Z-Man.', 6); rattle(g); K.recoil(i, h.dir); return false; }
    if (g.brace) { s.g = K.held[i] = g; s.t = 0; s.lost = 0; s.strain = 0.75; s.r = radOf(g); s.pos.copy(g._wp); for (const r of s.ring) r.t = -9; try { g.onGrab?.(i); } catch (e) { K.warn('onGrab', e); } K.sfx('grab', s.pos, 1); K.recoil(i, h.dir); return true; } // lean into it, never pick it up
    remember(g); const f = K.fx(); try { if (f && f.phys && f.phys.find && f.phys.find(g.obj)) f.phys.remove(g.obj); } catch (e) { K.warn('phys.remove', e); }
    s.g = K.held[i] = g; s.t = 0; s.lost = 0; s.strain = m / L; s.r = radOf(g); s.pos.copy(g._wp); s.y0 = s.pos.y; s.vel.set(0, 0, 0); s.q0.copy(g.obj.quaternion); g.obj.getWorldPosition(_a); s.c = g._wp.y - _a.y; for (const r of s.ring) r.t = -9;
    try { g.onGrab?.(i); K.ctx.bus.emit('grabbed', { i, obj: g.obj, grabbable: g }); } catch (e) { K.warn('onGrab', e); }
    K.sfx('grab', s.pos, 0.6 + 0.4 * s.strain); if (s.strain > 0.05 && m > 200) K.tryFx('dust', _a, 0.6 + s.r * 0.5); K.recoil(i, h.dir); return true;
  }
  function rattle(g) { settle.push({ g, t: 0, shake: true, from: g.obj.position.clone(), to: null }); }
  function letGo(i, h, vel, gentle) {
    const s = S[i], g = s.g; if (!g) return false; s.g = K.held[i] = null; if (arm) arm.visible = false; const sp = vel ? vel.length() : 0;
    if (g.brace) { K.sfx('select', s.pos, 0.4); try { g.onSetDown?.(); } catch (e) { K.warn('onSetDown', e); } K.ctx.bus.emit('setDown', { obj: g.obj, grabbable: g }); return true; }
    const down = why => { const gy = K.ground(s.pos.x, s.pos.z, s.pos.y), half = g.obj.userData.half ? g.obj.userData.half.y : s.r * 0.8; g.obj.getWorldPosition(_a); if (!K.isGentle(g) && gy !== null && !why) { K.toss(g, _b.copy(s.vel).multiplyScalar(0.15), ZERO); } else { const y = gy !== null && s.pos.y - gy < 12 ? gy + (s.c > 0.01 ? 0 : half) : _a.y - 0.5; settle.push({ g, t: 0, shake: false, from: _a.clone(), to: new V3(_a.x, Math.min(_a.y, y), _a.z) }); } K.sfx('select', s.pos, 0.4); try { g.onSetDown?.(); } catch (e) { K.warn('onSetDown', e); } K.ctx.bus.emit('setDown', { obj: g.obj, grabbable: g }); return true; };
    if (gentle || sp < 0.6) return down(gentle);
    if (g.noThrow) return down(true);
    if (K.isGentle(g)) { K.gentle('Careful with that. Set it down softly.'); return down(true); }
    // direction: the hand's own path, helped toward a foe or the thing aimed at within 15 degrees, with arc
    _d.copy(vel).divideScalar(sp); const speed = Math.min(62, sp * (3 + K.strength * 2.4) * (1 - 0.45 * s.strain)); let t = K.pick(s.pos, _d, 0.966, 90); if (!t) { const o = K.highlight(i); if (o && o.pos && o.alive && !o.testSphere) { _a.subVectors(K.mid(o, _b), s.pos).normalize(); if (_a.dot(_d) > 0.8) t = o; } }
    if (K.personAhead(s.pos, _d, 45, 1.4 + s.r)) { K.refuse(); return down(true); }
    if (t) { K.mid(t, _b); const d = _b.distanceTo(s.pos); _d.subVectors(_b, s.pos).normalize(); if (K.personAhead(s.pos, _d, 45, 1.4 + s.r)) { K.refuse(); return down(true); } _a.copy(_d).multiplyScalar(speed); _a.y += K.grav() * Math.min(speed * 0.6, 0.5 * 9.8 * d / speed); } else { _a.copy(_d).multiplyScalar(speed); if (i === 2) _a.y += K.grav() * speed * 0.12; }
    if (K.ctx.flight && K.ctx.flight.vel) _a.add(K.ctx.flight.vel); // thrown from a moving hero, it keeps your speed
    const spin = Math.min(5, speed * 0.12) / Math.max(0.6, s.r); _b.set(_a.z, 0, -_a.x).normalize().multiplyScalar(spin); _b.y = (Math.random() - 0.5) * spin; const body = K.toss(g, _a, _b); try { g.onThrown?.(body); } catch (e) { K.warn('onThrown', e); } K.ctx.bus.emit('thrown', { obj: g.obj, grabbable: g, vel: _a });
    K.sfx('throw', s.pos, 1, Math.min(1, speed / 50)); K.recoil(i, _d); K.shock(s.pos, s.r * 1.6 + 0.5, K.hex, 0.4, _d, 0.7); if (massOf(g) > 60) { const tr = K.fx()?.trail?.(g.obj, { color: K.hex, width: 0.1 + s.r * 0.12, life: 0.35 }); if (tr) trails.push({ tr, t: 1.6 }); } return true;
  }
  const trails = [];
  return {
    id: 'lift', name: 'Grab and Throw', limit,
    start(h) { return grab(h.i, h); }, holding: i => S[i].g,
    hold(dt, h) {
      const i = h.i, s = S[i], g = s.g; if (!g) return; if (g.alive === false || !g.obj.parent) { s.g = K.held[i] = null; if (arm) arm.visible = false; return; }
      s.t += dt; if (i < 2 && !h.tracked) { s.lost += dt; if (s.lost > 0.3) letGo(i, h, null, true); return; } s.lost = 0; try { g.onHold?.(dt); } catch (e) { K.warn('onHold', e); }
      if (g.brace) { s.pos.copy(g._wp); _a.copy(s.pos).sub(h.origin); const l = Math.max(0.01, _a.length()); if (l > (g.reach || 45) + s.r) { letGo(i, h, null, true); return; } K.glow(i, h.origin, K.hex, 0.9); _a.multiplyScalar(Math.max(0, l - s.r * 0.8) / l).add(h.origin); if (Math.random() < dt * 14) { K.shock(_a, 1.2, K.hex, 0.35, _d.copy(h.dir).negate(), 0.5); K.tryFx('sparks', _a, null, 4); } return; }
      const r = s.ring[s.ri = (s.ri + 1) % 12]; r.v.copy(h.vel); r.t = K.time;
      const far = 0.75 + s.r * 1.9; _a.copy(h.origin).addScaledVector(h.dir, far); _a.y += s.r * 0.12; _b.set(1, 0, 0).applyQuaternion(K.camQ); _a.addScaledVector(_b, (i === 0 ? -0.45 : 0.45) * s.r); // carried off to the side so it never hides the way ahead
      const gy = K.ground(_a.x, _a.z, _a.y); if (gy !== null) _a.y = Math.max(_a.y, gy + (s.c > 0.01 ? s.c : s.r * 0.8) + 0.05);
      const wind = 0.12 + 0.45 * s.strain; if (s.t < wind) { const k = s.t / wind; _b.copy(s.pos); _b.y = s.y0 + k * k * 0.25 * s.r; _b.x += Math.sin(K.time * 47) * 0.02 * s.strain * s.r; s.pos.copy(_b); s.last.copy(_b); s.vel.set(0, 0, 0); } // weight: it creaks and shakes before it comes loose
      else { s.last.copy(s.pos); s.pos.lerp(_a, 1 - Math.exp(-dt * (9 - 5.5 * s.strain) * Math.min(1, (s.t - wind) * 2.5 + 0.15))); _b.subVectors(s.pos, s.last).divideScalar(Math.max(dt, 1e-3)); s.vel.lerp(_b, 0.3); if (s.vel.lengthSq() > 3600) s.vel.setLength(60); }
      s.swing.lerp(s.vel, Math.min(1, dt * 6)); const sh = s.strain * 0.012 * Math.sin(K.time * 31); _e.set(THREE.MathUtils.clamp(s.swing.z * 0.018, -0.35, 0.35) + sh, 0, THREE.MathUtils.clamp(-s.swing.x * 0.018, -0.35, 0.35) + sh); g.obj.quaternion.copy(_q.setFromEuler(_e)).multiply(s.q0); _b.copy(s.pos); _b.y -= s.c; K.place(g.obj, _b); g._wp.copy(s.pos);
      K.glow(i, h.origin, K.hex, 0.25 + 0.35 * s.strain); if (K.hero === 'gloop') { if (!arm) arm = K.makeArm(0x74e82f); const u = arm.material.uniforms; u.uA.value.copy(h.origin); u.uB.value.copy(s.pos); u.uM.value.lerpVectors(h.origin, s.pos, 0.5); u.uM.value.y -= 0.25 + s.vel.length() * 0.01; u.uT.value = K.time; u.uR.value = 0.045 + s.r * 0.03; arm.visible = true; }
    },
    // h.vel should be the peak hand speed; we also keep our own 150 ms peak because release points are often lost by the cameras
    stop(h) { const s = S[h.i]; if (!s.g) return; if (h.cancel) { letGo(h.i, h, null, true); return; } _d.copy(h.vel); for (const r of s.ring) if (K.time - r.t < 0.15 && r.v.lengthSq() > _d.lengthSq()) _d.copy(r.v); letGo(h.i, h, _b.copy(_d), false); },
    toggle(h) { const s = S[h.i]; if (s.g) { h.vel.copy(h.dir).multiplyScalar(2.6); letGo(h.i, h, h.vel.clone(), false); return true; } return grab(h.i, h); },
    update(dt) {
      for (let i = settle.length - 1; i >= 0; i--) { const s = settle[i], o = s.g.obj; s.t += dt; if (K.held.includes(s.g)) { settle.splice(i, 1); continue; } if (s.shake) { const k = 1 - s.t / 0.4; if (k <= 0) { o.position.copy(s.from); settle.splice(i, 1); } else o.position.set(s.from.x + Math.sin(s.t * 60) * 0.03 * k, s.from.y + Math.abs(Math.sin(s.t * 25)) * 0.03 * k, s.from.z); continue; } const k = Math.min(1, s.t / 0.5); _a.lerpVectors(s.from, s.to, k * k * (3 - 2 * k)); K.place(o, _a); if (k >= 1) settle.splice(i, 1); }
      for (let i = trails.length - 1; i >= 0; i--) { trails[i].t -= dt; if (trails[i].t <= 0) { try { trails[i].tr.dispose(); } catch (e) { K.warn('trail.dispose', e); } trails.splice(i, 1); } }
      for (let i = out.length - 1; i >= 0; i--) { const r = out[i], g = r.g; if (K.held.includes(g)) { r.t = 0; continue; } if (!g.obj.parent || g.alive === false) { out.splice(i, 1); continue; } r.t += dt; if (r.t < 1) continue; g.obj.getWorldPosition(_a); if (_a.y > K.camP.y - 160 && !r.gone) { if (r.t > 16) r.t = 1; continue; }
        // fell out of the world, or was flicked away: come home later
        if (g.onLost) { try { g.onLost(); } catch (e) { K.warn('onLost', e); } out.splice(i, 1); continue; } if (r.t < (r.gone ? 9 : 2)) continue; try { K.fx()?.phys?.remove?.(g.obj); } catch (e) { K.warn('phys.remove', e); } g.obj.position.copy(r.p); g.obj.quaternion.copy(r.q); g.obj.scale.copy(r.s); g.obj.visible = true; out.splice(i, 1); g.obj.getWorldPosition(_a); K.shock(_a, 2, K.hex, 0.6); }
    },
    reset() { for (let i = 0; i < 3; i++) if (S[i].g) { if (!S[i].g.brace) { try { S[i].g.onSetDown?.(); } catch (e) { K.warn('onSetDown', e); } } const r = out.find(x => x.g === S[i].g); if (r) { r.g.obj.position.copy(r.p); r.g.obj.quaternion.copy(r.q); } S[i].g = K.held[i] = null; } if (arm) arm.visible = false; settle.length = 0; out.length = 0; for (const t of trails) { try { t.tr.dispose(); } catch (e) { K.warn('trail.dispose', e); } } trails.length = 0; }
  };
}
