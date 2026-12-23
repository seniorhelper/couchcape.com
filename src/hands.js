// Controller-free hands: turns the headset's joints into steady per-hand state and draws the hero gauntlets (herohands.js).
// The gestures themselves live in gestures.js. Everybody else reads:
//   hands.state[i]   i = 0 left, 1 right, always. World space, except vel which leaves out your own flight:
//     tracked, seen (false during a short dropout), handed, pos (wrist), vel (m/s), peak (best speed of the last 0.15 s, for throws),
//     palm (unit, out of the palm), aim (unit), tip (index tip), fist, open, pinch, point, cup, cupT, beam, push, wing, busy, scale
//   hands.wing       { active, turn -1..1 (right +), climb -1..1 (up +), throttle 0..1, cruise, folded, hand, lock 0..1 }
// A hand that is not tracked still has a sensible pos/aim (beside your view) so screen play and simulated gestures work.
import * as THREE from 'three';
import { bus, settings } from './core.js';
import { HeroHands } from './herohands.js';
import { HandShape } from './gestures.js';

const _r = new THREE.Vector3(), _u = new THREE.Vector3(0, 1, 0), _h = new THREE.Vector3();
const blank = i => ({
  tracked: false, seen: false, handed: i ? 'right' : 'left', pos: new THREE.Vector3(), vel: new THREE.Vector3(), peak: new THREE.Vector3(), palm: new THREE.Vector3(0, 0, -1), aim: new THREE.Vector3(0, 0, -1), tip: new THREE.Vector3(),
  fist: false, open: false, pinch: false, point: false, cup: false, cupT: 0, beam: false, push: false, wing: false, busy: '', scale: 1, thrust: 0, squeeze: 0
});

export class Hands {
  constructor(renderer, parent) {
    this.parent = parent;
    this.hands = [renderer.xr.getHand(0), renderer.xr.getHand(1)];
    this.state = [blank(0), blank(1)];
    this.shapes = [new HandShape(), new HandShape()];
    this.wing = { active: false, turn: 0, climb: 0, throttle: 0, cruise: false, folded: false, hand: -1, lock: 0 };
    this.boosting = false; this.shielding = false; this.engine = null; // set by gestures.js
    // armored hero gauntlets driven by the joints (and first-person arms when playing on a screen)
    this.hero = new HeroHands(parent, renderer);
    this.flatOn = false; // the game sets this while playing on a screen
    for (const h of this.hands) {
      parent.add(h); h.userData.side = '';
      h.addEventListener('connected', e => { h.userData.side = e.data && e.data.hand ? e.data.handedness || 'right' : ''; this.sort(); });
      h.addEventListener('disconnected', () => { h.userData.side = ''; });
    }
  }
  /** headsets hand out the two slots in any order: keep left at 0 and right at 1 */
  sort() { const [a, b] = this.hands; if (a.userData.side === 'right' && b.userData.side !== 'right' || b.userData.side === 'left' && a.userData.side !== 'left') { this.hands[0] = b; this.hands[1] = a; this.shapes.reverse(); } }
  setHero(id) { this.hero.setHero(id); }
  cast(i, dir) { this.hero.cast(i, dir, this); }
  joint(i, name) { const j = this.hands[i].joints && this.hands[i].joints[name]; return j && j.visible !== false ? j : null; }
  /** joints of hand i, or null while the headset cannot see it */
  jointMap(i) { const h = this.hands[i]; return h.userData.side && h.visible !== false && h.joints && h.joints.wrist && h.joints.wrist.visible !== false ? h.joints : null; }

  update(headPos, headFwd, dt = 1 / 72, powers = null, flight = null) {
    const P = this.parent; P.updateWorldMatrix(true, false); const M = P.matrixWorld;
    for (let i = 0; i < 2; i++) {
      const st = this.state[i], s = this.shapes[i], was = s.pinch;
      s.update(this.jointMap(i), this.hands[i].userData.side || st.handed, dt, !!settings.gentleHands);
      st.tracked = s.tracked; st.seen = s.seen; st.scale = s.scale; st.open = s.open; st.pinch = s.pinch;
      if (s.tracked) {
        st.fist = s.fist; st.point = s.point;
        st.pos.copy(s.pos).applyMatrix4(M); st.tip.copy(s.tip).applyMatrix4(M);
        st.palm.copy(s.palm).transformDirection(M); st.aim.copy(s.aim).transformDirection(M);
        st.vel.copy(s.vel).transformDirection(M).multiplyScalar(s.speed);
        st.peak.copy(s.peak); const k = st.peak.length(); st.peak.transformDirection(M).multiplyScalar(k);
      } else { // stand-in pose beside your view
        _r.crossVectors(headFwd, _u).normalize(); if (!_r.lengthSq()) _r.set(1, 0, 0);
        _h.copy(headPos).addScaledVector(headFwd, 0.42).addScaledVector(_r, i ? 0.19 : -0.19); _h.y -= 0.2;
        st.pos.copy(_h).applyMatrix4(M); st.tip.copy(_h).addScaledVector(headFwd, 0.12).applyMatrix4(M);
        st.aim.copy(headFwd).transformDirection(M); st.palm.copy(st.aim); st.vel.set(0, 0, 0); st.peak.set(0, 0, 0);
      }
      // gauntlet glow: brighter on the hand that is flying
      st.squeeze = 0; st.thrust = this.boosting ? 1 : this.wing.active && this.wing.hand === i ? this.wing.throttle : 0;
      if (!this.engine && s.pinch !== was) bus.emit(s.pinch ? 'pinch' : 'pinchEnd', { hand: st.handed, i }); // gestures.js failed to load: selecting must still work
    }
    this.hero.flatOn = this.flatOn;
    this.hero.update(dt, this, headFwd, powers, flight);
  }
  /** 0..1 forward power from Hero Boost or the Wing Hand (cruise lives in flight.js) */
  thrust() { return this.boosting ? 1 : this.wing.active && !this.wing.folded ? this.wing.throttle : 0; }
  boost() { return this.boosting; }
  anyTracked() { return this.state[0].tracked || this.state[1].tracked; }
}
