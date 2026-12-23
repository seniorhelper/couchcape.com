// Beam Finger: a continuous beam from the fingertip with light aim help. Burns foes over time and leaves cooling cut marks.
// Heat dial: 4 s of beam, then a short cool-down. Pinch gives a quick pulse.
import * as THREE from 'three';
const V3 = THREE.Vector3, MAX = 4, _a = new V3(), _d = new V3();

export default function make(K) {
  const S = [0, 1, 2].map(() => ({ beam: null, hex: -1, on: false, heat: 0, lock: 0, pulse: 0, end: new V3(), from: new V3(), last: new V3(), mark: 0, chk: 0, block: 0 })); const hit = K.makeHit(), opt = { normal: null, hit: false }; let cool = 0;
  const color = () => (K.hero === 'zman' ? 0xff4a3a : K.hero === 'tinker' ? 0x7ff3ff : K.hex);
  function beam(s) { const c = color(); if (s.beam && s.hex === c) return s.beam; if (s.beam) s.beam.dispose(); s.beam = K.makeBeam(c, 0.035); s.hex = c; return s.beam; }
  function aim(h, s, first, dt) { // snap toward a foe within 10 degrees (never one marked noAim), eased so the beam feels heavy
    const t = K.pick(h.origin, h.dir, 0.985, 120); _d.copy(h.dir); if (t) { K.mid(t, _a).sub(h.origin).normalize(); _d.copy(_a); }
    K.trace(h.origin, _d, 120, 0.02, hit); if (first) s.end.copy(hit.point); else s.end.lerp(hit.point, Math.min(1, dt * 22)); s.from.copy(h.origin); return hit.target;
  }
  return {
    id: 'laser', name: 'Beam Finger',
    start(h) {
      const s = S[h.i];
      if (h.slot === 'primary') { if (K.time < cool || !K.safe(h.origin, h.dir, 80, 1)) return false; cool = K.time + 0.45; const t = aim(h, s, true, 0); s.pulse = 0.2; const b = beam(s); put(b, s); b.on = true; if (t) K.hit(t, 'laser', 1, s.end, h.dir); mark(s, true); K.sfx('laserZap', h.origin); K.recoil(h.i, h.dir); K.glow(h.i, h.origin, s.hex, 0.9); return true; }
      if (s.lock > 0) { K.sfx('sizzle', h.origin, 0.4); return false; } if (!K.safe(h.origin, h.dir, 80, 1)) return false;
      s.on = true; s.mark = 0; s.block = 0; aim(h, s, true, 0); s.last.copy(s.end); beam(s); K.sfx('laserOn', h.origin); K.recoil(h.i, h.dir); return true;
    },
    hold(dt, h) {
      const s = S[h.i]; if (!s.on) return; s.heat += dt; s.chk -= dt; if (s.chk <= 0) { s.chk = 0.1; if (K.personAhead(h.origin, h.dir, 80, 1)) { K.refuse(); s.block = 0.4; } } s.block -= dt;
      const live = s.block <= 0, t = aim(h, s, false, dt); s.beam.on = live; put(s.beam, s); K.ctx.SFX.laserLoop?.(live ? 1 : 0, h.origin, h.i); K.dial(h.i, h.origin, s.heat > MAX * 0.75 ? 0xffb347 : s.hex, 1 - s.heat / MAX); K.glow(h.i, h.origin, s.hex, live ? 0.7 : 0.1);
      if (live) { if (t && K.soak(t, 'laser', dt, 0.32)) K.hit(t, 'laser', 0.8, hit.point, h.dir); s.mark -= dt; if (s.mark <= 0) { s.mark = 0.1; mark(s, false); } }
      if (s.heat >= MAX) { s.lock = 1.6; off(h.i, s); K.toast('Beam is cooling down', 20); }
    },
    stop(h) { const s = S[h.i]; if (s.on) off(h.i, s); },
    update(dt) { for (let i = 0; i < 3; i++) { const s = S[i]; if (s.pulse > 0) { s.pulse -= dt; if (s.pulse <= 0 && !s.on && s.beam) s.beam.on = false; } if (s.lock > 0) s.lock -= dt; if (!s.on && s.heat > 0) s.heat = Math.max(0, s.heat - dt * 2.5); } },
    reset() { for (let i = 0; i < 3; i++) { const s = S[i]; if (s.on) off(i, s); if (s.beam) { s.beam.on = false; s.beam.dispose(); s.beam = null; } s.heat = s.lock = s.pulse = 0; } }
  };
  function put(b, s) { opt.normal = hit.normal; opt.hit = hit.ground || !!hit.target; b.set(s.from, s.end, opt); }
  function mark(s, force) { if (K.fx()?.beam) return; // fx beams make their own sparks and cooling cut marks
    // hot cut line on the ground, sparks everywhere else
    if (hit.ground && (force || s.end.distanceToSquared(s.last) > 0.04)) { K.tryFx('scorch', hit.point, hit.normal, 0.35); s.last.copy(s.end); }
    if (hit.ground || hit.target) { if (!K.tryFx('sparks', hit.point, hit.normal, force ? 10 : 3, s.hex)) K.burst(hit.point, force ? 10 : 3, s.hex, 4, 0.08, 0.4, 6, hit.normal, 0.4); }
  }
  function off(i, s) { s.on = false; if (s.beam) s.beam.on = false; K.ctx.SFX.laserLoop?.(0, null, i); K.sfx('laserOff', s.from, 0.5); }
}
