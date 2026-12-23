// Moon Flick: whatever small thing is highlighted shoots off on a long climbing arc, shrinks to a point, twinkles, and a far bell rings.
import * as THREE from 'three';
const V3 = THREE.Vector3, _a = new V3(), _b = new V3();

export default function make(K) {
  const F = []; for (let i = 0; i < 4; i++) F.push({ on: false, o: null, t: 0, p0: new V3(), d: new V3(), pos: new V3(), s: new V3(), g: null, trail: null, n: 0 }); const bells = []; let cool = 0, moons = 0;
  const flickable = o => { if (!o) return false; if (K.grabs.includes(o)) return !K.isPerson(o) && !K.isGentle(o) && !o.brace && !o.noThrow && (o.flickable || o.obj.userData.flickable || (o.mass ?? o.obj.userData.mass ?? 40) <= 60); return K.aimable(o) && !o.testSphere && (o.flickable || (o.art && o.radius <= 1.9)); };
  return {
    id: 'flick', name: 'Moon Flick', can: flickable,
    start(h) {
      if (K.time < cool) return false; cool = K.time + 0.35; const o = K.highlight(h.i); K.recoil(h.i, h.dir); K.sfx('flick', h.origin, 0.7, 0.5); K.burst(h.origin, 6, K.hex, 1.6, 0.03, 0.3, 0, h.dir, 0.6);
      if (!flickable(o)) { if (o && K.aimable(o) && K.safe(h.origin, h.dir, 40, 1)) { K.trace(h.origin, h.dir, 60, 0.2, h._hit || (h._hit = K.makeHit())); K.bolt(h.origin, h._hit.point, K.hex, 0.18, 0.02); K.hit(o, 'punch', 0.8, h._hit.point, h.dir); } return true; } // too big for the moon: a stinging tap
      let f = F.find(x => !x.on); if (!f) { f = F[0]; finish(f, false); } const grab = K.grabs.includes(o), obj = grab ? o.obj : K.objOf(o); if (!obj) return true;
      if (grab) { K.remember(o); try { K.fx()?.phys?.remove?.(o.obj); } catch (e) { K.warn('phys.remove', e); } } else K.hit(o, 'impact', 60, K.mid(o, _a), h.dir);
      f.on = true; f.o = obj; f.g = grab ? o : null; f.t = 0; f.n = 0; f.s.copy(obj.scale); obj.getWorldPosition(f.p0); f.pos.copy(f.p0); f.d.copy(h.dir).setY(0); if (f.d.lengthSq() < 0.01) f.d.copy(K.camD).setY(0); f.d.normalize(); f.trail = K.fx()?.trail?.(f.pos, { color: K.hex, width: 0.35, life: 0.9 }) || null;
      K.shock(f.p0, 2.2, K.hex, 0.4, h.dir); K.flash(f.p0, 0xfff2c0, 2); K.sfx('boing', f.p0, 0.7); return true;
    },
    hold() {}, stop() {},
    update(dt) {
      for (const f of F) { if (!f.on) continue; f.t += dt; const t = f.t, k = Math.min(1, t / 2.3); f.pos.copy(f.p0).addScaledVector(f.d, 14 * t + 55 * t * t); f.pos.y += 12 * t + 38 * t * t; K.place(f.o, f.pos); const s = k < 0.3 ? 1 : Math.pow(1 - (k - 0.3) / 0.7, 1.4); f.o.scale.copy(f.s).multiplyScalar(Math.max(0.002, s)); f.o.rotation.x += dt * 13; f.o.rotation.z += dt * 7;
        f.n -= dt; if (f.n <= 0) { f.n = 0.05; K.mote(f.pos.x, f.pos.y, f.pos.z, 0, 0, 0, K.hex, 0.5 + t * 0.8, 0.9, 0); } if (k >= 1) finish(f, true); }
      for (let i = bells.length - 1; i >= 0; i--) { const b = bells[i]; b.t -= dt; b.tw -= dt; if (b.tw <= 0 && b.t > 0) { b.tw = 0.22; const d = b.p.distanceTo(K.camP); K.mote(b.p.x, b.p.y, b.p.z, 0, 0, 0, 0xffffff, d * 0.05, 0.3, 0); } if (b.t <= 0) { K.sfx('ding', null, 0.5); if (moons++ % 4 === 0) K.toast('Straight to the moon!', 1); bells.splice(i, 1); } }
    },
    reset() { for (const f of F) if (f.on) finish(f, false); bells.length = 0; }
  };
  function finish(f, done) { f.on = false; try { f.trail?.dispose(); } catch (e) { K.warn('trail.dispose', e); } f.trail = null; if (f.o) { f.o.scale.copy(f.s); f.o.visible = false; if (f.g) { const r = K.remember(f.g); r.gone = true; try { f.g.onFlicked?.(); } catch (e) { K.warn('onFlicked', e); } } K.ctx.bus.emit('flicked', { obj: f.o, grabbable: f.g }); } if (done) { for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, d = f.pos.distanceTo(K.camP) * 0.03; K.mote(f.pos.x, f.pos.y, f.pos.z, Math.cos(a) * d, Math.sin(a) * d, 0, i % 2 ? 0xffffff : K.hex, d * 1.1, 0.7, 0); } bells.push({ t: 0.8, tw: 0, p: f.pos.clone() }); } f.o = f.g = null; }
}
