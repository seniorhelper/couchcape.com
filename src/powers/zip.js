// Zipp: chain sparks that jump between foes, and the zip dash (120 ms fade, no visible camera rush) with a lightning streak.
import * as THREE from 'three';
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), _n = new V3();

export default function make(K) {
  const rate = new Float32Array(3), hit = K.makeHit(), used = new Set(); let cool = 0, coolS = 0; const to = new V3(), from = new V3();
  const streak = { t: 0, a: new V3(), b: new V3() }, hex = () => (K.hero === 'zipp' || K.hero === 'zman' ? 0xffe95a : K.hex);
  function chain(h, jumps, force, w) { // hand -> foe -> next foe within 18 m
    used.clear(); let t = K.highlight(h.i); if (!t || !K.aimable(t)) t = K.pick(h.origin, h.dir, 0.94, 70); _a.copy(h.origin);
    if (!t) { K.trace(h.origin, h.dir, 24, 0.02, hit); K.bolt(h.origin, hit.point, hex(), 0.2, w); if (hit.ground || hit.target) { K.tryFx('sparks', hit.point, hit.normal, 8, hex()); if (hit.target) K.hit(hit.target, 'zap', force, hit.point, h.dir); } return 0; }
    let n = 0; while (t && n < jumps) { K.mid(t, _b); K.bolt(_a, _b, hex(), 0.32, w * (1 - n * 0.12)); used.add(t); if (!K.tryFx('sparks', _b, null, 10, hex())) K.burst(_b, 8, hex(), 4, 0.1, 0.4, 6); _c.subVectors(_b, _a).normalize(); K.hit(t, 'zap', force * (1 - n * 0.12), _b, _c); _a.copy(_b); n++; t = K.nearest(_a, 18, used); } return n;
  }
  return {
    id: 'zip', name: 'Zip Dash',
    start(h) {
      if (h.slot === 'special') return dash(h); if (!K.safe(h.origin, h.dir, 50, 1)) return false;
      if (h.slot === 'primary') { if (K.time < cool) return false; cool = K.time + 0.45; chain(h, 4, 1, 0.07); K.sfx('zap', h.origin, 0.8); K.recoil(h.i, h.dir); K.glow(h.i, h.origin, hex(), 0.9); return true; }
      rate[h.i] = 0; if (h.slot === 'charged') K.sfx('fireCharge', h.origin, 0.5); return true;
    },
    hold(dt, h) {
      const i = h.i; rate[i] -= dt;
      if (h.slot === 'charged') { const k = Math.min(1, h.t / 1.5); K.glow(i, h.origin, hex(), 0.3 + 0.6 * k); K.dial(i, h.origin, hex(), k); if (rate[i] <= 0) { rate[i] = 0.16; const s = 0.06 + 0.1 * k; _a.set(h.origin.x + (Math.random() - 0.5) * s * 2, h.origin.y + Math.random() * s * 1.6, h.origin.z + (Math.random() - 0.5) * s * 2); K.bolt(h.origin, _a, hex(), 0.2, 0.006); } return; }
      if (h.slot !== 'stream' && h.slot !== 'beam') return; K.glow(i, h.origin, hex(), 0.6); if (rate[i] > 0) return; rate[i] = 0.34; if (!K.safe(h.origin, h.dir, 50, 1)) return; chain(h, 2, 0.6, 0.05); K.sfx('zap', h.origin, 0.4);
    },
    stop(h) { if (h.slot !== 'charged' || h.cancel) return; if (!K.safe(h.origin, h.dir, 50, 1.4)) return; const k = Math.min(1, h.t / 1.5), n = chain(h, 2 + Math.round(4 * k), 1 + 2 * k, 0.1 + 0.08 * k); if (n) { K.flash(_a, hex(), 3); K.splash(_a, 3 + 4 * k, 'zap', 1); } K.sfx('zap', h.origin, 1); K.recoil(h.i, h.dir); },
    update(dt) { if (streak.t > 0) { streak.t -= dt; for (let n = 0; n < 2; n++) if (Math.random() < K.few()) { const k = Math.random(); _a.lerpVectors(streak.a, streak.b, k); K.mote(_a.x + (Math.random() - 0.5), _a.y + (Math.random() - 0.5), _a.z + (Math.random() - 0.5), 0, 0.4, 0, hex(), 0.12, 0.5, 0); } } },
    reset() { streak.t = 0; }
  };
  function dash(h) {
    if (K.time < coolS) return false; const F = K.ctx.flight, rig = K.ctx.rig, Z = K.ctx.getBuilt()?.zones; if (Array.isArray(Z)) for (const z of Z) if (z.maxSpeed && z.center && z.center.distanceTo(K.camP) < z.radius) { K.toast('No dashing in here. Take your time and look around.', 15); return false; } from.copy(K.camP); _n.copy(h.dir); const max = 42; K.trace(from, _n, max, 0.05, hit); const stop = hit.target ? hit.target.radius + 2.2 : hit.ground ? 2.5 : 0, d = Math.max(0, (hit.target || hit.ground ? hit.dist : 26) - stop); if (d < 2) return false;
    to.copy(rig.position).addScaledVector(_n, d); to.y = Math.max(F.minY ?? 2, Math.min(F.maxY ?? 300, to.y)); const cx = F.cx || 0, cz = F.cz || 0, r = Math.hypot(to.x - cx, to.z - cz), B = F.bounds || 400; if (r > B) { to.x = cx + (to.x - cx) * B / r; to.z = cz + (to.z - cz) * B / r; }
    const g = K.ground(to.x, to.z, to.y + (from.y - rig.position.y)); if (g !== null) to.y = Math.max(to.y, g + 1.6 - (from.y - rig.position.y)); if (K.personNear(_a.copy(to).add(from).sub(rig.position), 2)) { K.refuse(); return false; }
    if (!K.fade(land)) return false; coolS = K.time + 0.9; K.sfx('zip', K.camP, 1); K.recoil(h.i, h.dir); return true;
  }
  function land() { // happens while the view is covered
    const rig = K.ctx.rig; _b.copy(to).sub(rig.position).add(from); rig.position.copy(to); streak.a.copy(from); streak.a.y -= 0.6; streak.b.copy(_b); streak.b.y -= 0.6; streak.t = 0.5; K.bolt(streak.a, streak.b, hex(), 0.6, 0.2); K.camP.copy(_b);
    _n.subVectors(streak.b, streak.a); const len = _n.length() || 1; _n.divideScalar(len); const T = K.ctx.targets(); let zapped = 0; // zap what we passed
    for (let i = 0; i < T.length && zapped < 6; i++) { const t = T[i]; if (!K.aimable(t) || t.testSphere) continue; K.mid(t, _a).sub(streak.a); const al = _a.dot(_n); if (al < 0 || al > len + 3) continue; if (_a.lengthSq() - al * al < (t.radius + 2.2) ** 2) { K.hit(t, 'zap', 1.5, K.mid(t, _a), _n); zapped++; } }
  }
}
