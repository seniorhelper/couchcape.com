// HAND HERO: your hand IS the hero. The hand itself is hidden; a complete little hero stands where your palm is.
// Turn the wrist and he leans. Index and middle fingers are his legs, thumb and ring finger his arms. A fist tucks him into a ball.
import * as THREE from 'three';
import { FX } from '../herohands.js';

const r = () => (Math.random() - 0.5) * 0.05; // spark jitter
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), at = (m, o) => o.setFromMatrixPosition(m), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const CH = [[1, 2, 3, 4], [6, 7, 8, 9], [11, 12, 13, 14], [16, 17, 18, 19], [21, 22, 23, 24]];

/** 0 = straight finger, 1 = fully curled, from joint positions only (works for any hand size) */
export function curlOf(mw, f) { const c = CH[f]; let L = 0; for (let i = 1; i < 4; i++) L += at(mw[c[i - 1]], _a).distanceTo(at(mw[c[i]], _b)); const d = at(mw[c[0]], _a).distanceTo(at(mw[c[3]], _b)); return clamp((1 - d / Math.max(L, 1e-4)) / (f === 0 ? 0.28 : 0.6)); }

export class HandHeroes {
  constructor(ctx, minis) {
    this.ctx = ctx; this.minis = minis; this.active = false; this.fx = new FX(); this.fx.mesh.visible = false; ctx.seat.add(this.fx.mesh); this.color = new THREE.Color(0x9fdcff);
    this.st = [0, 1].map(i => ({ pos: V(), vel: V(), old: V(), ov: V(), yaw: 0, pitch: 0, roll: 0, seen: false, fresh: true, fist: false, out: V(), fwd: new THREE.Vector3(0, 0, -1), speed: 0, acc: 0, zapT: 0 }));
  }
  start(id) { this.active = true; this.fx.mesh.visible = true; this.fx.clear(); this.minis.forEach((m, i) => { m.setHeight(0.18); m.side.value = i === 0 ? 1 : 0; this.ctx.seat.add(m.root); m.root.visible = true; m.root.scale.setScalar(1); this.st[i].fresh = true; }); this.color.set(this.minis[1].hero ? this.minis[1].hero.gloveColor ?? 0x9fdcff : 0x9fdcff); }
  stop() { this.active = false; this.fx.mesh.visible = false; for (const m of this.minis) m.root.visible = false; }
  /** flick: he kicks with the leg that finger drives, and a spark leaves his boot */
  flick(i) { const m = this.minis[i]; if (!m) return; m.kickLeg = i === 1 ? 'L' : 'R'; m.kick = 1; m.bounce(1.6); this.burst(this.st[i], 9, 1.6); }
  cast(i) { const n = i === 0 || i === 1 ? i : 1, m = this.minis[n]; if (!m) return; m.cast(); m.bounce(-1.4); this.burst(this.st[n], 6, 1.1); }
  burst(s, n, sp) { const c = this.color; if (this.ctx.settings.reduceEffects) n = n >> 1; for (let k = 0; k < n; k++) this.fx.spawn(s.out.x + s.fwd.x * 0.04, s.out.y, s.out.z + s.fwd.z * 0.04, (s.fwd.x + (Math.random() - 0.5) * 0.9) * sp, (s.fwd.y + (Math.random() - 0.5) * 0.9) * sp, (s.fwd.z + (Math.random() - 0.5) * 0.9) * sp, 0.25 + Math.random() * 0.2, 0.009, -0.02, c.r * 1.3, c.g * 1.3, c.b * 1.3, 0, 3.5); }
  update(dt, t, show) {
    const { ctx } = this, hh = ctx.hands.hero, cam = ctx.camera, calm = !!ctx.settings.reduceEffects, fl = ctx.flight; if (!this.active) return; this.fx.mesh.visible = show;
    for (let i = 0; i < 2; i++) {
      const m = this.minis[i], s = this.st[i], sd = hh.sides[i], w = m.want, live = hh.mode === 'vr' && sd.tracked, sg = i ? 1 : -1; m.root.visible = show; if (!show) { s.fresh = true; continue; }
      const flyK = clamp((fl.speed || 0) / 9);
      if (live) {
        const mw = sd.mw; at(mw[0], _c); at(mw[11], s.out).lerp(_c, 0.42); // middle of the palm
        _q.setFromRotationMatrix(_m.extractRotation(mw[0])); _b.set(0, 0, -1).applyQuaternion(_q); if (Math.hypot(_b.x, _b.z) > 0.35) { const y = Math.atan2(-_b.x, -_b.z); s.yaw += wrap(y - s.yaw) * (s.fresh ? 1 : Math.min(1, dt * 16)); }
        _q2.setFromEuler(_e.set(0, -s.yaw, 0)); _q.premultiply(_q2); _e.setFromQuaternion(_q, 'YXZ'); const dead = wrap(_e.z + sg * 0.55), k = s.fresh ? 1 : Math.min(1, dt * 16); // a relaxed hand is rolled a little, thumb up: he still stands straight
        s.pitch += (clamp(_e.x, -1.35, 1.35) * 0.8 - s.pitch) * k; s.roll += (clamp(dead, -1.6, 1.6) * 0.62 - s.roll) * k;
        const c0 = curlOf(mw, 0), c1 = curlOf(mw, 1), c2 = curlOf(mw, 2), c3 = curlOf(mw, 3), c4 = curlOf(mw, 4), fist = s.fist ? c1 > 0.5 && c2 > 0.5 && c3 > 0.5 : c1 > 0.68 && c2 > 0.68 && c3 > 0.66 && c4 > 0.55; if (fist !== s.fist) { s.fist = fist; m.bounce(fist ? -2.2 : 2.4); }
        const leg = c => c < 0.3 ? -(0.3 - c) / 0.3 : clamp((c - 0.3) / 0.5), arm = c => clamp((0.36 - c) / 0.3); // legs swap sides so the picture matches your own fingers
        if (i) { w.legL = leg(c1); w.legR = leg(c2); w.armL = arm(c0); w.armR = arm(c3); } else { w.legR = leg(c1); w.legL = leg(c2); w.armR = arm(c0); w.armL = arm(c3); }
        w.fist = fist ? 1 : 0;
      } else { // no camera on this hand (or playing on a screen): he flies beside your view, a step behind your turns
        _e.setFromQuaternion(cam.quaternion, 'YXZ'); const desk = hh.mode !== 'vr' && !ctx.renderer.xr.isPresenting; _c.set(sg * (desk ? 0.2 : 0.23), desk ? -0.12 : -0.3, desk ? -0.52 : -0.5); if (desk) _c.applyQuaternion(cam.quaternion); else _c.applyEuler(_e.set(0, _e.y, 0)); _c.add(cam.position); _c.y += Math.sin(t * 1.5 + i * 2) * 0.006;
        s.out.lerp(_c, s.fresh ? 1 : Math.min(1, dt * 9)); _e.setFromQuaternion(cam.quaternion, 'YXZ'); s.yaw += wrap(_e.y - s.yaw) * (s.fresh ? 1 : Math.min(1, dt * 7)); s.pitch += (_e.x * 0.6 - s.pitch) * Math.min(1, dt * 7); s.roll += (clamp((fl.turnVel || 0) * 0.5, -0.5, 0.5) - s.roll) * Math.min(1, dt * 5);
        const run = Math.sin(t * 2.2 + i * 1.7) * 0.12; w.legL = run; w.legR = -run; w.armL = w.armR = 0; w.fist = 0; s.fist = false;
      }
      // speed and jolts of the hand
      if (s.fresh) { s.old.copy(s.out); s.vel.set(0, 0, 0); s.ov.set(0, 0, 0); s.fresh = false; } _a.copy(s.out).sub(s.old).divideScalar(Math.max(dt, 0.004)); if (_a.lengthSq() > 64) _a.set(0, 0, 0); s.vel.lerp(_a, Math.min(1, dt * 22)); s.old.copy(s.out); s.speed = s.vel.length();
      const dv = s.vel.y - s.ov.y; s.ov.copy(s.vel); m.sv += clamp(dv * 2.4, -1.2, 1.2); m.rollRate = 7 + s.speed * 9;
      _q.setFromEuler(_e.set(s.pitch, s.yaw, s.roll)); s.fwd.set(0, 0, -1).applyQuaternion(_q); m.root.position.copy(s.out); m.root.quaternion.copy(_q).multiply(_q2.setFromAxisAngle(_b.set(0, 1, 0), Math.PI));
      _a.copy(s.vel).applyQuaternion(_q2.copy(_q).invert()); const dash = clamp((-_a.z - 0.25) / 1.4); // a push forward throws him into a flying pose
      w.fly = Math.max(flyK, dash); w.lean = 1.15 * w.fly; w.bank = clamp(_a.x * 0.35, -0.5, 0.5) + clamp((fl.turnVel || 0) * 0.4, -0.35, 0.35);
      if ((dash > 0.5 || flyK > 0.4) && (s.acc += dt * (calm ? 10 : 26)) > 1) { s.acc = 0; const c = this.color; this.fx.spawn(s.out.x + r(), s.out.y + r(), s.out.z + r(), -s.fwd.x * 0.35 + r(), -s.fwd.y * 0.35 + r(), -s.fwd.z * 0.35 + r(), 0.45, 0.011, -0.016, c.r * 0.9, c.g * 0.9, c.b * 0.9, 0, 1.5); }
      m.update(dt, t, calm);
    }
    this.fx.update(dt);
  }
  origin(i, out) { const s = this.st[i === 0 ? 0 : 1]; out.copy(s.out).addScaledVector(s.fwd, 0.06); out.y += 0.025; return this.ctx.seat.localToWorld(out); }
}
