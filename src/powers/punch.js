// Power Punch: a short straight jab hits what is within 3 m. The strongest hero also throws a pressure wave that carries on.
import * as THREE from 'three';
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _d = new V3(), _g = new V3();

export default function make(K) {
  const waves = []; for (let i = 0; i < 4; i++) waves.push({ on: false, pos: new V3(), prev: new V3(), dir: new V3(), d: 0, ring: 0, tg: null, first: null }); const hit = K.makeHit(); let cool = 0;
  const power = () => 2 + K.strength * K.strength * 0.5; // 2.5 .. 14.5
  function smack(t, p, dir) { K.flash(p, 0xfff0c8, 1.6); K.shock(p, 1 + K.strength * 0.35, K.hex, 0.35, dir); if (!K.tryFx('sparks', p, dir, 14)) K.burst(p, 12, 0xffd890, 5, 0.12, 0.45, 5, dir, 0.3); K.sfx('punch', p, 1); if (t) K.hit(t, 'punch', power(), p, dir); }
  return {
    id: 'punch', name: 'Power Punch',
    start(h) {
      if (K.time < cool) return false; if (!K.safe(h.origin, h.dir, 4, 0.9)) return false; cool = K.time + (h.slot === 'primary' ? 0.38 : 0.22); _d.copy(h.dir); K.recoil(h.i, _d); K.glow(h.i, h.origin, K.hex, 0.8);
      let done = false; const o = K.highlight(h.i); // foe or wall right in front
      if (o && K.aimable(o) && K.mid(o, _a).distanceTo(h.origin) < 3 + o.radius) { _b.subVectors(_a, h.origin).normalize(); K.trace(h.origin, _b, 3 + o.radius, 0.02, hit); if (hit.target) { smack(hit.target, hit.point, _b); done = true; } }
      if (!done) { K.trace(h.origin, _d, 3, 0.25, hit); if (hit.target) { smack(hit.target, hit.point, _d); done = true; } }
      if (!done) for (const g of K.grabs) { const r = g.radius || 0.6; if (K.held.includes(g) || K.isGentle(g) || g.brace || g.noThrow || K.isPerson(g)) continue; _a.subVectors(g._wp, h.origin); const l = _a.length(); if (l > 3 + r || (_a.dot(_d) / l < 0.75 && l > r + 0.8)) continue; const m = g.mass ?? g.obj.userData.mass ?? 40, v = Math.min(34, power() * 420 / Math.sqrt(m * 8 + 200)); _b.copy(g._wp).addScaledVector(_d, -r * 0.7); if (m > 14000) { smack(null, _b, _d); done = true; break; } _g.copy(_d).multiplyScalar(v); _g.y += v * 0.28; const c = new V3(_g.z, 0, -_g.x).multiplyScalar(0.12); const dent = g.dent || g.obj.userData.dent; if (dent) { try { dent.call(g, _b, Math.min(1, K.strength / 5)); } catch (e) { K.warn('dent', e); } } smack(null, _b, _d); K.toss(g, _g, c); done = true; break; }
      if (!done || K.strength >= 5) { K.sfx('whoosh', h.origin, 0.6, 0.6); if (K.strength >= 5) wave(h, done ? hit.target : null); }
      return true;
    },
    hold() {}, stop() {},
    update(dt) {
      for (const w of waves) {
        if (!w.on) continue; w.prev.copy(w.pos); if (w.tg && K.aimable(w.tg)) { K.mid(w.tg, _a).sub(w.pos).normalize(); w.dir.lerp(_a, Math.min(1, dt * 5)).normalize(); } const st = 52 * dt; w.pos.addScaledVector(w.dir, st); w.d += st; w.ring -= dt; if (w.ring <= 0) { w.ring = 0.075; K.shock(w.pos, 0.5 + w.d * 0.035, K.hex, 0.3, w.dir, 0.65 * (1 - w.d / 70)); }
        K.trace(w.prev, w.dir, st + 0.4, 0, hit, w.first); if (hit.target || hit.ground) { _b.copy(w.dir); smack(hit.target, hit.point, _b); if (hit.ground) K.tryFx('dust', hit.point, 1.2); w.on = false; } else if (w.d > 60) w.on = false;
      }
    },
    reset() { for (const w of waves) w.on = false; }
  };
  function wave(h, first) { if (K.personAhead(h.origin, h.dir, 62, 1.2)) { K.refuse(); return; } const w = waves.find(x => !x.on); if (!w) return; w.on = true; w.pos.copy(h.origin); w.dir.copy(h.dir); w.d = 0; w.ring = 0; w.first = first; w.tg = K.pick(h.origin, h.dir, 0.966, 62, first); }
}
