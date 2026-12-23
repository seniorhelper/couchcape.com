// Seated flight. Three ways to steer, all without leaving the chair:
//   Wing Hand (hands.wing, set by gestures.js): roll turns, pitch climbs or dives, slide sets the speed, like a hand out of a car window
//   look to steer: used by Hero Boost, Cruise Lock, hands-free cruise and the W key
//   keys on a screen (Q/E or arrows)
// Comfort: speed and turning always ease in and out, capped turn rate, and a speed/turn-driven tunnel vignette.
// Others may read flight.speed (m/s, for wind sound), flight.vel, flight.climbVel, flight.turnVel,
// and may set flight.speedCap (m/s, Infinity = none).
import * as THREE from 'three';
import { settings, COMFORT } from './core.js';

const _fwd = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const MAX_TURN = 45 * Math.PI / 180, clamp = THREE.MathUtils.clamp;

export class Flight {
  constructor(rig, camera) {
    this.rig = rig; this.camera = camera; rig.rotation.reorder('YXZ'); // rotation.y stays the true heading, also past 90 degrees
    this.vel = new THREE.Vector3(); this.speed = 0; this.acc = 0; this.turnVel = 0; this.climbVel = 0;
    this.input = 0;          // 0..1 thrust from hands / keys
    this.boost = false;
    this.cruise = false;     // steady flight without holding a pose (Cruise Lock, menu toggle, C key)
    this.cruiseThrottle = 0.6;
    this.wing = null;        // hands.wing while the Wing Hand may steer, else null
    this.hold = false;       // a panel is open: hover until it closes
    this.keyTurn = 0; this.keyClimb = 0;
    this.speedCap = Infinity; this.zoneCap = Infinity; // whichever is lower wins
    this.groundY = null;     // ground height under you; you are kept above it
    this.ownsGround = false; this.groundGap = 1.3; // the world keeps you above its own ground; clearance under the seat
    this.brakeT = 0;
    this.yawBias = 0;        // recenter: your chair's 'forward' (fixes non-swivel chairs that face off-origin)
    this.vignette = this.makeVignette(); camera.add(this.vignette);
    this.bounds = 400; this.cx = 0; this.cz = 0;   // bounds circle center (moves with the active world)
  }
  makeVignette() {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uAmt: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: 'uniform float uAmt; varying vec2 vUv; void main(){ float r=distance(vUv,vec2(.5))*2.0; float inner=mix(1.2,.45,uAmt); float a=smoothstep(inner,inner+.35,r)*uAmt; gl_FragColor=vec4(0.02,0.04,0.08,a);}'
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), mat);
    m.position.z = -0.25; m.renderOrder = 999; m.frustumCulled = false;
    return m;
  }
  /** Wing Fold: from any speed to a hover in about 0.8 s */
  brake() { this.brakeT = 1.1; this.cruise = false; }
  update(dt) {
    const c = COMFORT[settings.comfort] || COMFORT.moderate, w = this.wing && this.wing.active && !this.hold ? this.wing : null, folded = !!(w && w.folded);
    const cap = Math.min(this.speedCap, this.zoneCap), top = Math.min(c.maxSpeed, cap);
    let want = this.hold || folded ? 0 : Math.max(this.input, this.cruise ? this.cruiseThrottle : 0) * c.maxSpeed * (this.boost ? 1.6 : 1);
    want = Math.min(want, cap);
    if (want > 0.3 && !folded) this.brakeT = 0; else if (this.brakeT > 0) this.brakeT -= dt;
    // speed follows through its own acceleration, so a start or stop never jolts
    const hard = this.brakeT > 0 || folded, up = c.accel, down = hard ? Math.max(c.maxSpeed, this.speed) / 0.7 : c.accel * 1.4;
    const aim = clamp((want - this.speed) * (hard ? 5 : 1.6), -down, up);
    this.acc += (aim - this.acc) * Math.min(1, dt * (hard ? 14 : 6));
    this.speed = Math.max(0, this.speed + this.acc * dt);
    if (want === 0 && this.speed < 0.03) { this.speed = 0; if (this.acc < 0) this.acc = 0; }

    // where the head points, relative to the chair
    _e.setFromQuaternion(this.camera.quaternion);
    let yawOff = _e.y - this.yawBias; yawOff = Math.atan2(Math.sin(yawOff), Math.cos(yawOff)); const pitch = clamp(_e.x, -0.6, 0.6);
    const rate = Math.min(MAX_TURN, c.turnRate), slow = cap < 4 ? 0.7 : 1;
    let turn = 0;
    if (w && !settings.lookSteer) turn = folded ? 0 : -w.turn * rate * slow; // the hand steers, also while hovering
    else if (this.speed > 0.5 && !this.hold) { const dead = 0.35; if (Math.abs(yawOff) > dead) turn = clamp((yawOff - Math.sign(yawOff) * dead) * c.turnRate, -rate, rate); } // small glances do not turn you
    if (this.keyTurn) turn = -this.keyTurn * rate;
    this.turnVel += (turn - this.turnVel) * Math.min(1, dt * 3.5);
    this.rig.rotation.y += this.turnVel * dt;

    // up and down: from the wing hand, or by looking
    const lift = Math.min(c.maxSpeed * 0.45, top);
    let climb = w ? (folded ? 0 : w.climb * lift) : this.speed * Math.sin(pitch); if (this.keyClimb && !this.hold) climb = this.keyClimb * lift;
    this.climbVel += (climb - this.climbVel) * Math.min(1, dt * (hard ? 6 : 3.5)); if (Math.abs(this.climbVel) < 0.004) this.climbVel = 0;
    const flat = w || this.keyClimb ? this.speed : this.speed * Math.cos(pitch);
    _fwd.set(0, 0, -1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.rig.rotation.y + this.yawBias); // forward = the way your chair faces
    this.rig.userData.yawBias = this.yawBias;
    this.vel.copy(_fwd).multiplyScalar(flat); this.vel.y = this.climbVel;
    this.rig.position.addScaledVector(this.vel, dt);
    // soft world bounds + ground clearance
    const p = this.rig.position, y0 = p.y;
    p.y = clamp(p.y, this.minY ?? 2, this.maxY ?? 160); if (p.y !== y0) this.climbVel = 0;
    // you cannot sink into the ground. Levels that hold you up themselves (summit: 1.35 to 1.5 m) sit above this gap, so the two never pull against each other
    if (this.groundY !== null && !this.ownsGround) { const lo = this.groundY + this.groundGap - p.y; if (lo > 0) { p.y += lo * Math.min(1, dt * 6); if (this.climbVel < 0) this.climbVel = 0; } }
    const dx = p.x - this.cx, dz = p.z - this.cz, r = Math.hypot(dx, dz); if (r > this.bounds) { p.x = this.cx + dx * this.bounds / r; p.z = this.cz + dz * this.bounds / r; if (this.cruise && _fwd.x * dx + _fwd.z * dz > 0) this.cruise = false; } // the edge of the world ends a cruise

    // vignette from speed + turning, scaled by comfort setting
    const motion = Math.min(1, this.speed / c.maxSpeed * 0.6 + Math.abs(this.turnVel) * 0.9 + Math.abs(this.climbVel) / c.maxSpeed * 0.3);
    const u = this.vignette.material.uniforms.uAmt;
    u.value += (motion * c.vignette - u.value) * Math.min(1, dt * 4);
    this.vignette.visible = u.value > 0.01;
  }
}
