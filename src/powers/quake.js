// Ground Slam: a shock ring rolls out along the ground, staggers machines and makes parked cars hop.
// Bus 'quakeWave' { pos, size } lets levels rattle windows, wake springs or shake fruit down.
import * as THREE from 'three';
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), UP = new V3(0, 1, 0), REACH = 32, SECS = 1.25;

export default function make(K) {
  const w = { t: -1, c: new V3(), r: 0, floor: false, k: 1 }, hitSet = new Set(), hopped = new Set(); let cool = 0, dustT = 0;
  function start(h) {
    if (K.time < cool) { K.sfx('tick', null, 0.5); return false; } cool = K.time + 3; _b.copy(K.camD).setY(0); if (_b.lengthSq() > 0.01) _b.normalize(); w.c.copy(K.camP).addScaledVector(_b, 2.5); const g = K.ground(w.c.x, w.c.z, w.c.y); w.floor = g !== null && K.camP.y - g < 60; w.c.y = w.floor ? g + 0.12 : K.camP.y - 2.4;
    w.t = 0; w.k = K.hero === 'zman' ? 1 : 0.75; hitSet.clear(); hopped.clear(); dustT = 0; const R = REACH * w.k; K.shock(w.c, R, K.hero === 'zman' ? 0xffd070 : K.hex, SECS, UP, 1); K.shock(w.c, R * 0.6, 0xffffff, SECS * 0.8, UP, 0.5); K.flash(w.c, 0xffe0a0, 4); K.sfx('quake', w.c, 1); K.recoil(h.i, h.dir);
    if (w.floor) { if (!K.tryFx('dust', w.c, 4)) K.burst(w.c, 30, 0xb9a88a, 6, 0.6, 1.1, 4); } try { K.ctx.bus.emit('quakeWave', { pos: w.c, size: R }); } catch (e) { K.warn('quakeWave', e); } return true;
  }
  return {
    id: 'quake', name: 'Ground Slam', start, hold() {}, stop() {},
    update(dt) {
      if (w.t < 0) return; w.t += dt; const p = Math.min(1, w.t / SECS), R = REACH * w.k, r = R * (1 - (1 - p) * (1 - p)), T = K.ctx.targets();
      for (let i = 0; i < T.length; i++) { const t = T[i]; if (!K.aimable(t) || hitSet.has(t)) continue; const dx = t.pos.x - w.c.x, dz = t.pos.z - w.c.z; if (dx * dx + dz * dz > r * r) continue; if (t.testSphere ? t.pos.y - t.radius * 2 > w.c.y + 3 : Math.abs(t.pos.y - w.c.y) > (w.floor ? 9 : 16)) continue; hitSet.add(t); t.slowT = Math.max(t.slowT || 0, 3); _a.set(t.pos.x, w.c.y, t.pos.z); K.hit(t, 'quake', 7 * w.k * (1.2 - p), _a, UP); }
      if (w.floor && hopped.size < 10) for (const g of K.grabs) { if (hopped.has(g) || g === K.held[0] || g === K.held[1] || g === K.held[2] || K.isGentle(g) || g.brace || g.noThrow) continue; const dx = g._wp.x - w.c.x, dz = g._wp.z - w.c.z; if (dx * dx + dz * dz > r * r || g._wp.y > w.c.y + 4) continue; hopped.add(g); if (hopped.size >= 10) break; if (K.personNear(g._wp, (g.radius || 1) + 2)) continue; const l = Math.hypot(dx, dz) || 1, v = 3.4 * (1.2 - p); K.toss(g, _a.set(dx / l * 1.2, v, dz / l * 1.2), _b.set((Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 1.2)); }
      dustT -= dt; if (w.floor && dustT <= 0 && p < 1) { dustT = 0.09; const n = Math.max(2, Math.round(5 * K.few())); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283; _a.set(w.c.x + Math.cos(a) * r, w.c.y, w.c.z + Math.sin(a) * r); const g = K.ground(_a.x, _a.z, _a.y + 3); if (g === null) continue; _a.y = g + 0.1; K.tryFx('dust', _a, 1.3); } }
      if (p >= 1) w.t = -1;
    },
    reset() { w.t = -1; hitSet.clear(); hopped.clear(); }
  };
}
