// PINCH TOY: a 25 cm action figure hovers in front of your chest. Pinch it, wave it, fly it: move it away from the middle and you fly along.
import * as THREE from 'three';
import { FX } from '../herohands.js';

const r = () => (Math.random() - 0.5) * 0.09; // spark jitter
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), UP = new THREE.Vector3(0, 1, 0);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const SNAP = 0.08, dz = (v, d, r) => (Math.abs(v) < d ? 0 : clamp((Math.abs(v) - d) / r) * Math.sign(v));

export class Toy {
  constructor(ctx, mini) {
    this.ctx = ctx; this.mini = mini; this.active = false; this.held = -1; this.lost = 0; this.pos = V(); this.vel = V(); this.want = V(); this.rest = V(); this.center = V(); this.old = V(); this.q = new THREE.Quaternion(); this.yaw = 0; this.baseYaw = 0; this.throttle = 0; this.time = 0; this.acc = 0; this.scan = 0; this.fresh = true; this.fwd = new THREE.Vector3(0, 0, -1); this.world = V(); this.color = new THREE.Color(1, 1, 1);
    this.wing = { active: true, turn: 0, climb: 0, throttle: 0, cruise: false, folded: false, hand: -1, lock: 0 }; this.input = () => this.throttle; this.fx = new FX(); this.fx.mesh.visible = false; ctx.seat.add(this.fx.mesh);
  }
  get grabbed() { return this.held >= 0; }
  start() { this.active = true; this.fresh = true; const m = this.mini; m.setHeight(0.25); m.side.value = 0; this.ctx.seat.add(m.root); m.root.scale.setScalar(1); m.root.visible = true; for (const k in m.want) m.want[k] = 0; this.fx.clear(); this.color.set(m.hero ? m.hero.gloveColor ?? 0x9fdcff : 0x9fdcff); }
  stop() { this.release(); this.active = false; this.mini.root.visible = false; this.fx.mesh.visible = false; }
  /** pinch point of hand i in seat space, or null when the cameras do not see it */
  pinchAt(i, out) { const hh = this.ctx.hands.hero, sd = hh.sides[i]; if (hh.mode !== 'vr' || !sd || !sd.tracked) return null; out.setFromMatrixPosition(sd.mw[4]); return out.add(_c.setFromMatrixPosition(sd.mw[9])).multiplyScalar(0.5); }
  /** true when this pinch is on the figure (the pinch is then ours) */
  tryGrab(i) {
    if (!this.active || this.held >= 0 || (i !== 0 && i !== 1) || !this.pinchAt(i, _a)) return this.held === i && i !== undefined; _b.copy(_a).sub(this.pos); _b.y = Math.max(0, Math.abs(_b.y) - 0.09); if (_b.length() > SNAP) return false; // the whole figure is a handle, not only its middle
    this.held = i; this.lost = 0; this.throttle = 0; this.baseYaw = this.ctx.flight.yawBias || 0; this.center.copy(this.rest).lerp(_a, 0.35); this.mini.bounce(2); this.ctx.flight.cruise = false; this.ctx.setFlightInput(this.input); this.sfx('grab'); this.puff(12); return true;
  }
  release() { if (this.held < 0) return; this.held = -1; this.throttle = 0; this.wing.turn = this.wing.climb = 0; this.ctx.setFlightInput(null); if (this.ctx.flight.wing === this.wing) this.ctx.flight.wing = null; this.mini.bounce(-2); this.sfx('boing', 0.3); }
  sfx(n, v = 0.6) { try { this.ctx.SFX[n]?.(this.world, v); } catch (e) { /* sound is optional */ } }
  puff(n) { const c = this.color; if (this.ctx.settings.reduceEffects) n = n >> 1; for (let k = 0; k < n; k++) this.fx.spawn(this.pos.x, this.pos.y, this.pos.z, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, 0.4 + Math.random() * 0.3, 0.008, -0.012, c.r * 1.2 + 0.2, c.g * 1.2 + 0.2, c.b * 1.2 + 0.2, 0, 3); }
  cast() { this.mini.cast(); this.mini.bounce(-1.5); const c = this.color, f = this.fwd; for (let k = 0; k < 7; k++) this.fx.spawn(this.pos.x + f.x * 0.09, this.pos.y + f.y * 0.09 + 0.03, this.pos.z + f.z * 0.09, f.x * 1.4 + (Math.random() - 0.5) * 0.7, f.y * 1.4 + (Math.random() - 0.5) * 0.7, f.z * 1.4 + (Math.random() - 0.5) * 0.7, 0.3, 0.01, -0.02, c.r * 1.4, c.g * 1.4, c.b * 1.4, 0, 3); }
  update(dt, t, show) {
    const { ctx, mini: m } = this; if (!this.active) return; m.root.visible = this.fx.mesh.visible = show; if (!show) { this.release(); this.fresh = true; return; } this.time += dt;
    const cam = ctx.camera, fl = ctx.flight, desk = !ctx.renderer.xr.isPresenting && ctx.hands.hero.mode !== 'vr', calm = !!ctx.settings.reduceEffects; _e.setFromQuaternion(cam.quaternion, 'YXZ'); const hy = _e.y, hp = _e.x, bias = fl.yawBias || 0;
    this.yaw += wrap(bias + clamp(wrap(hy - bias) * 0.6, -0.9, 0.9) - this.yaw) * (this.fresh ? 1 : Math.min(1, dt * 3)); // hovers with your chest, not with every glance
    if (desk) this.rest.set(0, -0.2, -0.72).applyQuaternion(cam.quaternion).add(cam.position); else this.rest.set(0, -0.22, -0.45).applyAxisAngle(UP, this.yaw).add(cam.position);
    let lean = 0.25, bank = 0, fly = 0.3, damp = 9; const w = m.want;
    if (this.held >= 0) {
      if (this.pinchAt(this.held, _a)) { this.lost = 0; this.want.copy(_a); } else if ((this.lost += dt) > 0.4) this.release();
    }
    if (this.held >= 0) { // away from the middle = fly that way
      const O = _a.copy(this.want).sub(this.center).applyAxisAngle(UP, -this.baseYaw), wg = this.wing; wg.hand = this.held; const tx = dz(O.x, 0.035, 0.17), ty = dz(O.y, 0.035, 0.15), tz = clamp((-O.z - 0.03) / 0.17), e = Math.min(1, dt * 7); wg.turn += (tx - wg.turn) * e; wg.climb += (ty - wg.climb) * e; this.throttle += (Math.max(tz, 0) - this.throttle) * e; wg.throttle = this.throttle;
      const S = ctx.getState(); if ((S === 'play' || S === 'won') && !ctx.isPaused() && !ctx.menus.group.visible && !ctx.way.open) fl.wing = wg;
      _q.setFromRotationMatrix(_m.extractRotation(ctx.hands.hero.sides[this.held].mw[0])); _e.setFromQuaternion(_q, 'YXZ'); const sg = this.held ? 1 : -1; _q.setFromEuler(_e.set(clamp(_e.x * 0.7 + 0.1, -1.1, 1.1), _e.y + sg * 0.25, clamp(wrap(_e.z + sg * 0.7) * 0.75, -1.3, 1.3)));
      damp = 15; fly = 1; lean = 1.25; bank = clamp(-wg.turn * 0.35, -0.4, 0.4);
    } else { this.want.copy(this.rest); this.want.y += Math.sin(t * 1.7) * 0.007; const sp = clamp((fl.speed || 0) / 9); fly = Math.max(0.2, sp); lean = 1.2 * sp + 0.12; bank = clamp((fl.turnVel || 0) * 0.6, -0.5, 0.5); _q.setFromEuler(_e.set(desk ? hp * 0.7 : 0, desk ? hy : this.yaw, bank)); }
    // follow with a little lag, bank into the swing
    if (this.fresh) { this.pos.copy(this.want); this.old.copy(this.pos); this.q.copy(_q); this.fresh = false; } this.pos.lerp(this.want, 1 - Math.exp(-dt * damp)); _b.copy(this.pos).sub(this.old).divideScalar(Math.max(dt, 0.004)); this.old.copy(this.pos); if (_b.lengthSq() > 50) _b.set(0, 0, 0); const dv = _b.y - this.vel.y; this.vel.lerp(_b, Math.min(1, dt * 14)); m.sv += clamp(dv, -0.8, 0.8);
    this.q.slerp(_q, 1 - Math.exp(-dt * 10)); this.fwd.set(0, 0, -1).applyQuaternion(this.q); _c.copy(this.vel).applyQuaternion(_q2.copy(this.q).invert()); m.root.position.copy(this.pos); m.root.quaternion.copy(this.q).multiply(_q2.setFromAxisAngle(UP, Math.PI));
    const sp = this.vel.length(); w.fly = fly; w.lean = lean; w.bank = bank + clamp(_c.x * 0.55, -0.7, 0.7); const kick = Math.sin(t * 6) * 0.1 * fly; w.legL = kick; w.legR = -kick; w.armL = w.armR = 0; m.update(dt, t, calm);
    // sparkles
    const rate = (this.held >= 0 ? 10 + 60 * clamp(sp / 1.2) + 30 * this.throttle : 3) * (calm ? 0.35 : 1); this.acc += dt * rate; const c = this.color, bw = 0.12 + 0.05 * (fl.speed || 0); while (this.acc > 1) { this.acc--; const g = Math.random() < 0.35; this.fx.spawn(this.pos.x + r(), this.pos.y + r(), this.pos.z + r(), -this.fwd.x * bw + r() * 0.6, -this.fwd.y * bw + r() * 0.6 - 0.03, -this.fwd.z * bw + r() * 0.6, 0.5 + Math.random() * 0.5, 0.006 + Math.random() * 0.006, -0.008, g ? 1.4 : c.r * 1.1, g ? 1.25 : c.g * 1.1, g ? 0.8 : c.b * 1.1, 0, 1); }
    this.fx.update(dt); ctx.seat.localToWorld(this.world.copy(this.pos)); if (this.held >= 0 && (this.scan -= dt) <= 0) { this.scan = 0.12; this.meet(); }
  }
  /** small things the figure touches: glims come home, little robots get bonked */
  meet() {
    const { ctx } = this; if (ctx.getState() !== 'play') return;
    try { for (const g of ctx.glims.targets) { g.getWorldPosition(_a); if (_a.distanceToSquared(this.world) < 6.2) { if (ctx.glims.rescue(g)) ctx.heart.addShard(); this.mini.bounce(2.5); this.puff(10); this.scan = 0.5; return; } } } catch (e) { /* no glims in this world */ }
    const T = ctx.targets(); for (let i = 0; i < T.length; i++) { const o = T[i]; if (!o || !o.alive || !o.pos || o.person || o.grabbable || o.small || (o.radius || 1) > 2.4) continue; const d = o.pos.distanceTo(this.world); if (d > 1.7 + (o.radius || 1)) continue; try { o.hit('impact', { kind: 'impact', force: 700, point: this.world, dir: this.fwd }); } catch (e) { continue; } this.mini.kickLeg = 'R'; this.mini.kick = 1; this.puff(14); this.sfx('punch'); this.scan = 0.55; return; }
  }
}
