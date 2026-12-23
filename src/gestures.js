// CouchCape gesture language.
//
//   PART 1  UNIVERSAL FIVE   Menu, Select, Back, Recenter, Exit. Pure: joints in, events out, no imports.
//                            Copy everything between the two "UNIVERSAL FIVE" markers into any other game.
//   PART 2  TUNING           every threshold of the game gestures, live-editable from the console.
//   PART 3  HandShape        one hand's joints -> steady position, speed, palm, bends, fist, open, pinch, point (pure).
//   PART 4  GestureEngine    all 16 gestures as events (pure).
//   PART 5  init(ctx)        the game system: bus events, watch, heart ring, wing marker, gaze Menu button, simulation.
//
// Parts 1 to 4 never touch the renderer, so tools/gestures.test.mjs can run them in Node.
import { createSchool, MOVES } from './handschool.js';

// =====================================================================================================
// UNIVERSAL FIVE  (start of the portable part)
//
//   const five = new UniversalFive((name, data) => { ... });
//   five.update(hands, head, dt, opts)      once per frame, dt in seconds
//     hands : [left, right], each { handed: 'left'|'right', joints } where joints maps the WebXR joint names to
//             {x,y,z} or to an object with .position (three.js hand.joints works as is); joints = null when not seen
//     head  : { x, y, z, yaw, pitch } in the same space as the joints, gravity up, radians, yaw 0 = looking down -Z
//     opts  : { menuOpen, holding: [bool, bool], gentle, handsFree }   (all optional)
//   Events: menu, back (watch tap while menuOpen), recenter, recenterProgress {p}, exitProgress {p}, exitHold,
//           pinch {i}, pinchEnd {i}, select {i, origin, dir} (on release, if the hand stayed still), lookDown
//   five.claims[i] is true while a hand is busy tapping the watch or resting on the heart: ignore other gestures then.
// =====================================================================================================
export const U5_TUNING = {
  tapOn: 0.04, tapOff: 0.06,          // m, index tip to the other wrist (or to the watch just behind it), scaled by hand size
  tapMin: 0.10, tapMax: 1.20,         // s, lift inside this window = menu
  recenterHold: 1.5, tapStill: 0.40,  // s; m/s, tap time only counts while both hands are slower than this
  tapCooldown: 1.0,
  watchBack: 0.35,                    // the watch sits this share of the palm length behind the wrist
  heartBelow: [0.18, 0.47], heartSide: 0.20, heartAhead: [-0.08, 0.24], // m from the eyes
  heartFacing: 45, heartStill: 0.15, heartShow: 0.5, heartHold: 2.0,    // degrees; m/s; s; s
  heartCancelAhead: 0.30, heartGrace: 0.25,
  pinchOn: 0.020, pinchOff: 0.032, pinchGentleOn: 0.030, pinchGentleOff: 0.042,
  palmFacing: 0.62,                   // cos: a pinch with the palm toward the face belongs to the headset, never to the game
  fistOn: 1.22, fistOff: 1.45, fistIndex: 1.40, // fingertip-to-wrist / wrist-to-knuckle
  lostHold: 0.30,                     // s a pinch survives a tracking dropout
  selectMove: 0.03, aimBack: 0.10,    // m the hand may drift; s the aim is rewound to (before the fingers moved)
  lookDown: 50, lookDownHold: 1.5     // degrees below level; s
};
const DEG = Math.PI / 180;
const FINGERS = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
const MC = FINGERS.map(f => f + '-metacarpal'), PX = FINGERS.map(f => f + '-phalanx-proximal'), IM = FINGERS.map(f => f + '-phalanx-intermediate'), TIP = FINGERS.map(f => f + '-tip');
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const put = (o, x, y, z) => { o.x = x; o.y = y; o.z = z; return o; };
const unit = o => { const l = Math.hypot(o.x, o.y, o.z) || 1; o.x /= l; o.y /= l; o.z /= l; return o; };
const vec = () => ({ x: 0, y: 0, z: 0 });
const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
function joint(map, name) { const j = map ? map[name] : null; return !j || j.visible === false ? null : (j.position || j); }
/** Bend of finger k (0 index .. 3 pinky) in degrees: 0 = straight, above 100 = curled. -1 if a joint is missing. */
function fingerBend(map, k) {
  const a = joint(map, MC[k]), b = joint(map, PX[k]), c = joint(map, IM[k]), d = joint(map, TIP[k]);
  if (!a || !b || !c || !d) return -1;
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vx = d.x - c.x, vy = d.y - c.y, vz = d.z - c.z;
  const l = Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz) || 1;
  return Math.acos(clamp((ux * vx + uy * vy + uz * vz) / l, -1, 1)) / DEG;
}
/** Unit vector pointing out of the palm. */
function palmNormal(map, left, out) {
  const w = joint(map, 'wrist'), a = joint(map, PX[0]), b = joint(map, PX[3]);
  if (!w || !a || !b) return false;
  const ax = a.x - w.x, ay = a.y - w.y, az = a.z - w.z, bx = b.x - w.x, by = b.y - w.y, bz = b.z - w.z, s = left ? -1 : 1;
  unit(put(out, (ay * bz - az * by) * s, (az * bx - ax * bz) * s, (ax * by - ay * bx) * s)); return true;
}
/** 1 = average adult palm (9.5 cm wrist to middle knuckle). */
function handScale(map) { const w = joint(map, 'wrist'), m = joint(map, PX[1]); return w && m ? clamp(dist(w, m) / 0.095, 0.6, 1.4) : 1; }
/** How closed the lower three fingers are, relative to the player's own hand: fist about 1.0, open about 1.8. */
function gripRatio(map) {
  const w = joint(map, 'wrist'), m = joint(map, PX[1]); if (!w || !m) return 9;
  const l = dist(w, m) || 1; let s = 0, n = 0;
  for (let k = 1; k < 4; k++) { const t = joint(map, TIP[k]); if (t) { s += dist(t, w); n++; } }
  return n ? s / n / l : 9;
}
function indexRatio(map) { const w = joint(map, 'wrist'), m = joint(map, PX[1]), t = joint(map, TIP[0]); return w && m && t ? dist(t, w) / (dist(w, m) || 1) : 9; }
const fistNext = (was, grip, index, T) => was ? grip < T.fistOff : grip < T.fistOn && index < T.fistIndex;
const pinchNext = (was, d, fist, gentle, T) => !fist && d < (was ? (gentle ? T.pinchGentleOff : T.pinchOff) : (gentle ? T.pinchGentleOn : T.pinchOn));

/** Small time-stamped history, no allocation after construction. */
class Ring {
  constructor(width, n = 48) { this.w = width; this.n = n; this.t = new Float64Array(n); this.d = new Float32Array(n * width); this.head = 0; this.count = 0; }
  reset() { this.count = 0; }
  push(t) { const i = this.head; this.t[i] = t; this.head = (i + 1) % this.n; if (this.count < this.n) this.count++; return i * this.w; }
  /** slot k steps back from the newest */
  slot(k) { return (this.head - 1 - k + this.n * 2) % this.n; }
  /** newest slot that is at least `ago` seconds old (or the oldest one there is) */
  back(t, ago) { let s = this.slot(0); for (let k = 0; k < this.count; k++) { s = this.slot(k); if (t - this.t[s] >= ago - 1e-6) break; } return s; }
}

export class UniversalFive {
  constructor(emit, tuning = U5_TUNING) {
    this.emit = emit; this.T = tuning; this.t = 0;
    this.h = [0, 1].map(() => ({ seen: false, scale: 1, wrist: vec(), last: vec(), vel: vec(), speed: 0, tip: vec(), palm: vec(), back: vec(), aim: vec(), fist: false, pinch: false, bends: [0, 0, 0, 0], ring: new Ring(3, 24), gone: 0, p0: vec(), a0: vec() }));
    this.claims = [false, false];
    this.tap = { i: -1, t: 0, lost: 0, fired: false, cool: 0 };
    this.heart = { i: -1, t: 0, bad: 0, fired: false, shown: false };
    this.look = 0; this.looked = false;
    this._p = { p: 0 }; this._r = { p: 0 };
  }
  read(rec, src, dt, gentle) {
    const map = src && src.joints, T = this.T, w = joint(map, 'wrist'), tip = joint(map, TIP[0]), th = joint(map, 'thumb-tip'), mid = joint(map, PX[1]), idx = joint(map, PX[0]);
    const ok = !!(w && tip && th && mid && idx && palmNormal(map, src.handed === 'left', rec.palm));
    if (!ok) { rec.seen = false; rec.speed = 0; rec.gone += dt; if (rec.gone > 0.1) rec.ring.reset(); return; }
    if (!rec.seen) { put(rec.last, w.x, w.y, w.z); put(rec.vel, 0, 0, 0); }
    rec.seen = true; rec.gone = 0; rec.scale = handScale(map);
    const k = 1 - Math.exp(-dt / 0.06), d = Math.max(dt, 1e-3);
    rec.vel.x += ((w.x - rec.last.x) / d - rec.vel.x) * k; rec.vel.y += ((w.y - rec.last.y) / d - rec.vel.y) * k; rec.vel.z += ((w.z - rec.last.z) / d - rec.vel.z) * k;
    rec.speed = Math.hypot(rec.vel.x, rec.vel.y, rec.vel.z);
    put(rec.last, w.x, w.y, w.z); put(rec.wrist, w.x, w.y, w.z); put(rec.tip, tip.x, tip.y, tip.z);
    const b = T.watchBack; put(rec.back, w.x + (w.x - mid.x) * b, w.y + (w.y - mid.y) * b, w.z + (w.z - mid.z) * b);
    unit(put(rec.aim, idx.x - w.x, idx.y - w.y, idx.z - w.z));
    const o = rec.ring.push(this.t); rec.ring.d[o] = rec.aim.x; rec.ring.d[o + 1] = rec.aim.y; rec.ring.d[o + 2] = rec.aim.z;
    for (let f = 0; f < 4; f++) { const v = fingerBend(map, f); if (v >= 0) rec.bends[f] = v; }
    rec.fist = fistNext(rec.fist, gripRatio(map), indexRatio(map), T);
    rec.close = pinchNext(rec.pinch, dist(tip, th), rec.fist, gentle, T);
  }
  update(hands, head, dt, opts) {
    const T = this.T, o = opts || {}; this.t += dt;
    for (let i = 0; i < 2; i++) this.read(this.h[i], hands[i], dt, !!o.gentle);
    this.claims[0] = this.claims[1] = false;
    this.watch(o, dt); this.chest(o, head, dt);
    for (let i = 0; i < 2; i++) this.select(i, head, o);
    // hands-free way in: look straight down
    if (head.pitch !== undefined && head.pitch < -T.lookDown * DEG) { this.look += dt; if (this.look >= T.lookDownHold && !this.looked) { this.looked = true; this.emit('lookDown', null); } }
    else { this.look = 0; this.looked = false; }
  }
  // MENU, BACK, RECENTER: touch the other wrist. Fires on lift-off, so a long touch can mean something else.
  watch(o, dt) {
    const T = this.T, s = this.tap, H = this.h; if (s.cool > 0) s.cool -= dt;
    if (s.i < 0) {
      if (s.cool > 0) return;
      for (let a = 0; a < 2; a++) {
        const A = H[a], B = H[1 - a]; if (!A.seen || !B.seen || A.fist || A.bends[0] > 60 || (o.holding && o.holding[a])) continue;
        if (Math.min(dist(A.tip, B.wrist), dist(A.tip, B.back)) < T.tapOn * B.scale) { s.i = a; s.t = 0; s.lost = 0; s.fired = false; break; }
      }
      if (s.i < 0) return;
    }
    const A = H[s.i], B = H[1 - s.i];
    this.claims[0] = this.claims[1] = true;
    if (!A.seen || !B.seen) { s.lost += dt; if (s.lost > 0.35) this.tapEnd(false, o); return; } // hidden fingers: wait a moment, then forget it
    s.lost = 0;
    if (Math.min(dist(A.tip, B.wrist), dist(A.tip, B.back)) > T.tapOff * B.scale) { this.tapEnd(true, o); return; }
    if (A.speed < T.tapStill && B.speed < T.tapStill) s.t += dt;
    if (!s.fired && s.t > T.tapMax * 0.5) { this._r.p = clamp((s.t - T.tapMax * 0.5) / (T.recenterHold - T.tapMax * 0.5), 0, 1); this.emit('recenterProgress', this._r); }
    if (!s.fired && s.t >= T.recenterHold) { s.fired = true; this.emit('recenter', null); this._r.p = 0; this.emit('recenterProgress', this._r); }
  }
  tapEnd(lifted, o) {
    const s = this.tap, T = this.T, go = lifted && !s.fired && s.t >= T.tapMin && s.t <= T.tapMax;
    if (s.t > T.tapMax * 0.5) { this._r.p = 0; this.emit('recenterProgress', this._r); }
    s.i = -1; s.cool = go || s.fired ? T.tapCooldown : 0.15; s.t = 0;
    if (go) this.emit(o.menuOpen ? 'back' : 'menu', null);
  }
  // EXIT: a flat hand resting on the chest.
  onHeart(A, head, loose) {
    const T = this.T, sy = Math.sin(head.yaw), cy = Math.cos(head.yaw); // forward = (-sin, 0, -cos)
    const x = A.wrist.x + A.aim.x * 0.06 - head.x, y = A.wrist.y + A.aim.y * 0.06 - head.y, z = A.wrist.z + A.aim.z * 0.06 - head.z;
    const ahead = -x * sy - z * cy, side = Math.abs(x * cy - z * sy), below = -y, m = loose ? 0.05 : 0;
    const facing = A.palm.x * sy + A.palm.z * cy; // palm toward the body
    const flat = !A.fist && (A.bends[1] + A.bends[2]) / 2 < (loose ? 65 : 45);
    return flat && facing > Math.cos((T.heartFacing + (loose ? 12 : 0)) * DEG) && below > T.heartBelow[0] - m && below < T.heartBelow[1] + m && side < T.heartSide + m
      && ahead > T.heartAhead[0] - m && ahead < (loose ? T.heartCancelAhead : T.heartAhead[1]) && A.speed < T.heartStill * (loose ? 2.2 : 1);
  }
  chest(o, head, dt) {
    const T = this.T, s = this.heart;
    if (s.i < 0) { for (let i = 0; i < 2; i++) if (this.h[i].seen && !(o.holding && o.holding[i]) && this.onHeart(this.h[i], head, false)) { s.i = i; s.t = 0; s.bad = 0; s.fired = false; break; } if (s.i < 0) return; }
    this.claims[s.i] = true;
    if (this.h[s.i].seen && this.onHeart(this.h[s.i], head, true)) { s.bad = 0; s.t += dt; } else { s.bad += dt; if (s.bad > T.heartGrace) { if (s.shown) { s.shown = false; this._p.p = 0; this.emit('exitProgress', this._p); } s.i = -1; return; } }
    if (s.fired) return; // must lift the hand before it can fire again
    if (s.t >= T.heartShow) { s.shown = true; this._p.p = clamp((s.t - T.heartShow) / (T.heartHold - T.heartShow), 0.02, 1); this.emit('exitProgress', this._p); }
    if (s.t >= T.heartHold) { s.fired = true; s.shown = false; this.emit('exitHold', null); this._p.p = 0; this.emit('exitProgress', this._p); }
  }
  // SELECT: pinch at what you aim at. The aim is taken from just before the fingers closed.
  select(i, head, o) {
    const T = this.T, A = this.h[i];
    if (!A.seen) { if (A.pinch && A.gone > T.lostHold) { A.pinch = false; this.emit('pinchEnd', { i }); } return; }
    if (A.close && !A.pinch) {
      const hx = head.x - A.wrist.x, hy = head.y - A.wrist.y, hz = head.z - A.wrist.z, l = Math.hypot(hx, hy, hz) || 1;
      if (this.claims[i] || (A.palm.x * hx + A.palm.y * hy + A.palm.z * hz) / l > T.palmFacing) return;
      A.pinch = true; const s = A.ring.back(this.t, T.aimBack) * 3, d = A.ring.d;
      put(A.p0, A.wrist.x, A.wrist.y, A.wrist.z); put(A.a0, d[s], d[s + 1], d[s + 2]); this.emit('pinch', { i });
    } else if (!A.close && A.pinch) {
      A.pinch = false; this.emit('pinchEnd', { i });
      if (dist(A.p0, A.wrist) < T.selectMove) this.emit('select', { i, origin: { x: A.p0.x, y: A.p0.y, z: A.p0.z }, dir: { x: A.a0.x, y: A.a0.y, z: A.a0.z } });
    }
  }
}
// UNIVERSAL FIVE  (end of the portable part)
// =====================================================================================================

// ---------- PART 2: TUNING. Not one of these numbers has been tested on a headset yet: change them live with
// __cc.sys.gestures.TUNING.wing.rollFull = 35, then copy the good values back here. Angles in degrees, metres, seconds.
export const TUNING = {
  five: U5_TUNING,
  velWindow: 0.09, peakWindow: 0.15,            // speed is averaged over velWindow; the best speed of peakWindow counts for throws and punches
  lostHold: 0.30,                               // keep the last pose this long when a hand drops out, then let go of everything
  openOn: 35, openOff: 55,                      // finger bend: all four below = open; any above = no longer open
  pointIndexOn: 35, pointOthersOn: 90, pointIndexOff: 55, pointMiddleOff: 60,
  lockout: 0.20,                                // a hand rests this long between two gestures
  bodyFollow: 0.8,                              // how fast "your front" follows your head when you are not flying
  gentle: { speed: 0.5, travel: 0.5, hold: 0.7 }, // "Gentle hands" multipliers
  wing: { ahead: [0.14, 0.48], side: [0.05, 0.38], below: [0.18, 0.56], level: 25, still: 0.18, engage: 0.40,
    rollDead: 8, rollFull: 30, pitchDead: 8, pitchFull: 25, slideDead: 0.03, slideFull: 0.10, base: 0.45,
    offTilt: 70, leash: 0.32, offTime: 0.5, fold: 0.15, cruiseHold: 2.0, levelOut: 0.6, smooth: 9 },
  boost: { facing: 38, ahead: 0.30, off: 0.24, gap: [0.12, 0.60], hold: 0.25, max: 5, cool: 2 },
  cup: { up: 35, ahead: [0.15, 0.50], below: 0.60, hold: 0.35, startSpeed: 0.6, throwSpeed: 0.8, throwCone: 45, flip: 70, flipWait: 0.35, fistCancel: 0.10, full: 1.8, lob: 2.6 },
  beam: { cone: 45, hold: 0.25, max: 4, cool: 0.6, wristGap: 0.12 },
  blast: { facing: 38, facingOff: 55, ahead: 0.30, off: 0.24, hold: 0.30, max: 6 },
  punch: { speed: 1.2, travel: 0.12, window: 0.35, cone: 50, rearm: 0.30, back: 0.08 },
  flick: { load: 60, thumb: 0.03, loadHold: 0.15, straight: 38, speed: 0.8, window: 0.20, cool: 0.30, wait: 0.80 }, // wait: a pinch on something flickable is held back this long (or until you let go)
  shield: { gap: [0.05, 0.20], below: [0.03, 0.36], ahead: 0.20, speed: 0.4, hold: 0.20, gapOff: 0.30 },
  slam: { startBelow: 0.35, lookBack: 0.5, speed: 1.0, cool: 3 },
  sig: { cool: 1.0, burstHold: 0.4, burstOpen: 0.2, burstUp: 45, sweepSpeed: 0.6, sweepTravel: 0.20, wiggleBend: 30, wiggleTurns: 4, wiggleWindow: 1.0,
    patSpeed: 0.5, patTravel: 0.08, patSide: 0.12, zipSpeed: 0.5, bumpGap: 0.09, bumpSpeed: 0.4 },
  ringPinch: { on: 0.018, off: 0.032 },
  watch: { up: 0.036, back: 0.032 }             // where the watch sits on the forearm (m)
};

// ---------- PART 3: one hand, cleaned up ----------
export class HandShape {
  constructor() {
    this.tracked = false; this.seen = false; this.lostT = 9; this.handed = ''; this.scale = 1; this.t = 0;
    this.pos = vec(); this.c = vec(); this.vel = vec(); this.peak = vec(); this.speed = 0; this.palm = put(vec(), 0, -1, 0); this.fwd = put(vec(), 0, 0, -1); this.aim = put(vec(), 0, 0, -1);
    this.tip = vec(); this.thumb = vec(); this.knuckle = vec(); this.bends = [0, 0, 0, 0]; this.grip = 9;
    this.fist = false; this.open = false; this.pinch = false; this.point = false; this.dIndex = 1; this.dMiddle = 1; this.dRing = 1; this.tipSpeed = 0;
    this.hist = new Ring(9, 64); // 0-2 position, 3-5 velocity, 6-8 index tip relative to the wrist
    this.aims = new Ring(3, 24); this.aimLock = 0;
  }
  release() { this.fist = this.open = this.pinch = this.point = false; put(this.vel, 0, 0, 0); put(this.peak, 0, 0, 0); this.speed = 0; this.tipSpeed = 0; this.dIndex = this.dMiddle = this.dRing = 1; this.hist.reset(); this.aims.reset(); }
  /** map = joints or null. Everything stays in the joints' own space. */
  update(map, handed, dt, gentle = false, T = TUNING) {
    this.t += dt; const w = joint(map, 'wrist'), tip = joint(map, TIP[0]), th = joint(map, 'thumb-tip'), idx = joint(map, PX[0]), mid = joint(map, PX[1]);
    this.seen = !!(w && tip && th && idx && mid && palmNormal(map, handed === 'left', this.palm));
    if (!this.seen) {
      this.lostT += dt; if (!this.tracked) return;
      if (this.lostT > 0.1) { put(this.vel, 0, 0, 0); this.speed = 0; }
      if (this.lostT > T.lostHold) { this.tracked = false; this.release(); }
      return;
    }
    if (!this.tracked || this.lostT > 0.12) { this.hist.reset(); this.aims.reset(); } // a jump after a gap is not a throw
    this.tracked = true; this.lostT = 0; this.handed = handed; this.scale = handScale(map);
    const p = put(this.pos, w.x, w.y, w.z); put(this.tip, tip.x, tip.y, tip.z); put(this.thumb, th.x, th.y, th.z); put(this.knuckle, mid.x, mid.y, mid.z);
    put(this.c, (w.x + mid.x) / 2, (w.y + mid.y) / 2, (w.z + mid.z) / 2); unit(put(this.fwd, mid.x - w.x, mid.y - w.y, mid.z - w.z));
    // speed over a short window: tracking runs near 30 Hz, so frame-to-frame differences are mostly zeros and spikes
    const H = this.hist, o = H.push(this.t), d = H.d;
    d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 6] = tip.x - w.x; d[o + 7] = tip.y - w.y; d[o + 8] = tip.z - w.z;
    let s = H.back(this.t, T.velWindow), q = s * 9, gap = this.t - H.t[s];
    if (gap > 0.02) put(this.vel, (p.x - d[q]) / gap, (p.y - d[q + 1]) / gap, (p.z - d[q + 2]) / gap); else put(this.vel, 0, 0, 0);
    this.speed = Math.hypot(this.vel.x, this.vel.y, this.vel.z); d[o + 3] = this.vel.x; d[o + 4] = this.vel.y; d[o + 5] = this.vel.z;
    s = H.back(this.t, 0.06); q = s * 9; gap = this.t - H.t[s];
    this.tipSpeed = gap > 0.02 ? Math.hypot(d[o + 6] - d[q + 6], d[o + 7] - d[q + 7], d[o + 8] - d[q + 8]) / gap : 0;
    let best = -1; for (let k = 0; k < H.count; k++) { const i = H.slot(k); if (this.t - H.t[i] > T.peakWindow) break; const j = i * 9, v = d[j + 3] ** 2 + d[j + 4] ** 2 + d[j + 5] ** 2; if (v > best) { best = v; put(this.peak, d[j + 3], d[j + 4], d[j + 5]); } }
    // shape
    for (let f = 0; f < 4; f++) { const b = fingerBend(map, f); if (b >= 0) this.bends[f] = b; }
    const B = this.bends, F = T.five; this.grip = gripRatio(map);
    this.fist = fistNext(this.fist, this.grip, indexRatio(map), F);
    this.open = !this.fist && (this.open ? B[0] < T.openOff && B[1] < T.openOff && B[2] < T.openOff && B[3] < T.openOff + 10 : B[0] < T.openOn && B[1] < T.openOn && B[2] < T.openOn && B[3] < T.openOn + 10); // little fingers rarely go fully straight
    this.point = this.point ? B[0] < T.pointIndexOff && B[1] > T.pointMiddleOff : B[0] < T.pointIndexOn && B[1] > T.pointOthersOn && B[2] > T.pointOthersOn && B[3] > T.pointOthersOn - 15;
    const m3 = joint(map, TIP[1]), r3 = joint(map, TIP[2]);
    this.dIndex = dist(tip, th); this.dMiddle = m3 ? dist(m3, th) : 1; this.dRing = r3 ? dist(r3, th) : 1;
    const was = this.pinch; this.pinch = pinchNext(was, this.dIndex, this.fist, gentle, F);
    // aim: wrist through index knuckle; an open hand aims with its palm. Rewound a little when a pinch starts so closing the fingers does not move it.
    const A = this.aims, a = this.aim; let ax, ay, az;
    if (this.open && Math.abs(dot(this.palm, this.fwd)) < 0.5 && this.fwd.y > 0.5) { ax = this.palm.x; ay = this.palm.y; az = this.palm.z; }
    else { const l = dist(idx, w) || 1; ax = (idx.x - w.x) / l; ay = (idx.y - w.y) / l; az = (idx.z - w.z) / l; }
    if (this.pinch && !was && A.count) { const i = A.back(this.t, F.aimBack) * 3; put(a, A.d[i], A.d[i + 1], A.d[i + 2]); this.aimLock = 0.15; }
    if (this.aimLock > 0) this.aimLock -= dt;
    else { const k = A.count ? 1 - Math.exp(-dt / 0.05) : 1; a.x += (ax - a.x) * k; a.y += (ay - a.y) * k; a.z += (az - a.z) * k; unit(a); }
    const n = A.push(this.t); A.d[n] = a.x; A.d[n + 1] = a.y; A.d[n + 2] = a.z;
  }
  /** how far the wrist has moved along a direction within the last `secs` (never looking back past `since`) */
  travel(x, y, z, secs, since = -1) {
    const H = this.hist, d = H.d, now = this.pos.x * x + this.pos.y * y + this.pos.z * z; let low = now;
    for (let k = 0; k < H.count; k++) { const i = H.slot(k); if (this.t - H.t[i] > secs || H.t[i] < since) break; const j = i * 9, v = d[j] * x + d[j + 1] * y + d[j + 2] * z; if (v < low) low = v; }
    return now - low;
  }
  /** highest wrist height within the last `secs` */
  highest(secs) { const H = this.hist; let y = this.pos.y; for (let k = 0; k < H.count; k++) { const i = H.slot(k); if (this.t - H.t[i] > secs) break; if (H.d[i * 9 + 1] > y) y = H.d[i * 9 + 1]; } return y; }
}

// ---------- PART 4: the 16 gestures ----------
// emit(name, data): vectors in data are plain {x,y,z} in the joints' space; init() turns them into world vectors.
const newHand = () => ({ busy: '', lock: 0, wingT: 0, boostPose: false, pushPose: false, pushT: 0, push: false, pushOn: 0, cup: false, cupT: 0, cupWait: 0, flipT: 0, cupFist: 0, beam: false, beamT: 0, beamOn: 0, beamCool: 0,
  fistOn: false, fistT: 0, needOpen: false, punchAt: -9, punchMax: 0, armed: true, loadT: 0, loadedAt: -9, flickCool: 0, fistAt: -9, pinchOn: false, pinchHeld: false, pinchT0: 0, ring: false,
  brakeT: 0, burstT: 0, burstAt: -9, wigLo: [0, 0, 0, 0], wigHi: [0, 0, 0, 0], wigDir: [0, 0, 0, 0], wigN: [0, 0, 0, 0], wigT: 0, patY: 0, patAt: -9, patFast: false, lastX: 0, flips: 0, lastSign: 0, waveT: 0, ahead: 0, side: 0, below: 0 });

export class GestureEngine {
  constructor(emit, T = TUNING) {
    this.emit = emit; this.T = T; this.t = 0; this.h = [newHand(), newHand()];
    this.five = new UniversalFive((n, d) => this.onFive(n, d), T.five);
    this.wing = { active: false, turn: 0, climb: 0, throttle: 0, cruise: false, folded: false, hand: -1, lock: 0, neutral: vec() };
    this.w = { roll0: 0, pitch0: 0, base: T.wing.base, outT: 0, foldT: 0, steady: 0 };
    this.boost = false; this.boostT = 0; this.boostCool = 0; this.boostWait = 0;
    this.shield = false; this.shieldT = 0; this.slamCool = 0; this.sigCool = 0; this.bumpArmed = true; this.capeT = 0; this.capeFired = false;
    this.bodyYaw = null; this.F = vec(); this.HF = vec(); this.R = vec(); this.flicked = [-9, -9];
  }
  onFive(name, d) {
    if (name === 'select') return; // CouchCape acts on the pinch itself (faster); the event is there for other games
    if (name === 'pinch') { const H = this.h[d.i]; if (H.busy || H.lock > 0) return; H.busy = 'pinch'; H.pinchT0 = this.t; H.pinchHeld = !!(!this.o.pinchFirst && this.o.flickable && this.o.flickable[d.i]); H.pinchOn = !H.pinchHeld; if (H.pinchOn) this.emit('pinch', d); return; }
    if (name === 'pinchEnd') {
      const H = this.h[d.i]; if (H.busy === 'pinch') { H.busy = ''; H.lock = 0; }
      if (H.pinchOn) { H.pinchOn = false; this.emit('pinchEnd', d); }
      else if (H.pinchHeld) H.lateAt = this.t + 0.16; // maybe a flick is coming: decide in a moment
      return;
    }
    if (name === 'recenter') this.bodyYaw = this.headYaw;
    if (name === 'menu' || name === 'back' || name === 'recenter') this.h[0].beamStale = this.h[1].beamStale = true;
    this.emit(name, d);
  }
  end(i, why) { // stop whatever hand i is doing (tracking lost, menu tap, boost taking over)
    const H = this.h[i];
    if (H.cup) { H.cup = false; this.emit('cupEnd', { i, vel: vec(), thrown: false, t: H.cupT }); H.cupT = 0; }
    if (H.beam) { H.beam = false; this.emit('beamEnd', { i }); }
    if (H.push) { H.push = false; this.emit('palmPushEnd', { i }); }
    if (H.fistOn) { H.fistOn = false; this.emit('fistEnd', { i, vel: vec(), lost: why === 'lost' }); }
    if (H.pinchOn) { H.pinchOn = false; this.emit('pinchEnd', { i }); }
    H.pinchHeld = false; H.lateAt = 0; if (H.busy !== 'wing') H.busy = ''; H.pushT = H.cupWait = H.beamT = H.wingT = 0;
  }
  wingOff() { const W = this.wing, i = W.hand; if (i >= 0) { this.h[i].busy = ''; this.h[i].lock = this.T.lockout; } W.active = false; W.folded = false; W.hand = -1; W.turn = W.climb = W.throttle = 0; W.lock = 0; this.w.steady = 0; }
  setCruise(on, throttle) { if (this.wing.cruise === on) return; this.wing.cruise = on; this.emit('cruise', { on, throttle: throttle || 0 }); }
  setBoost(on) { if (this.boost === on) return; this.boost = on; this.boostT = 0; if (!on) { this.boostCool = this.T.boost.cool * (this.boostHot ? 1 : 0.15); this.boostHot = false; } this.emit('boost', { on }); }
  setShield(on) { if (this.shield === on) return; this.shield = on; this.shieldT = 0; this.emit('shield', { on }); }

  /** S = [HandShape, HandShape] (already updated this frame), hands/head as for UniversalFive (head also has fx, fy, fz).
   *  o = { menuOpen, holding[2], flickable[2], flickAny, sigs: Set, wingOK, cruise, gentle, oneHand, invertClimb } */
  update(S, hands, head, dt, o) {
    const T = this.T; this.t += dt; this.o = o; this.headYaw = head.yaw;
    if (this.bodyYaw === null) this.bodyYaw = head.yaw;
    if (!this.wing.active) { const d = wrapPi(head.yaw - this.bodyYaw); this.bodyYaw += d * Math.min(1, dt * (Math.abs(d) > 0.9 ? 4 : T.bodyFollow)); }
    const b = this.bodyYaw, F = put(this.F, -Math.sin(b), 0, -Math.cos(b)), R = put(this.R, Math.cos(b), 0, -Math.sin(b)), HF = put(this.HF, head.fx, head.fy, head.fz);
    const keepYaw = head.yaw; head.yaw = b; this.five.update(hands, head, dt, o); head.yaw = keepYaw;
    const gs = o.gentle ? T.gentle.speed : 1, gt = o.gentle ? T.gentle.travel : 1, gh = o.gentle ? T.gentle.hold : 1;
    if (this.sigCool > 0) this.sigCool -= dt; if (this.slamCool > 0) this.slamCool -= dt; if (this.boostCool > 0) this.boostCool -= dt;

    for (let i = 0; i < 2; i++) {
      const s = S[i], H = this.h[i]; if (H.lock > 0) H.lock -= dt; if (H.beamCool > 0) H.beamCool -= dt; if (H.flickCool > 0) H.flickCool -= dt;
      if (!s.tracked) { if (H.busy || H.fistOn) this.end(i, 'lost'); H.boostPose = H.pushPose = false; H.fistT = 0; continue; }
      const x = s.c.x - head.x, y = s.c.y - head.y, z = s.c.z - head.z;
      H.ahead = (x * F.x + z * F.z) / s.scale; H.side = (x * R.x + z * R.z) / s.scale; H.below = -y;
      H.fistT = s.fist ? H.fistT + dt : 0; if (s.fist) H.fistAt = this.t; else H.needOpen = false;
      const pf = Math.max(dot(s.palm, F), dot(s.palm, HF)); H.pf = pf;
      H.pushPose = s.open && pf > Math.cos((H.push || this.boost ? T.blast.facingOff : T.blast.facing) * DEG) && H.ahead > (H.push || this.boost ? T.blast.off : T.blast.ahead);
      if (this.five.claims[i] && H.busy && H.busy !== 'wing') this.end(i, 'claimed');
    }
    this.doBoost(S, dt, o);
    this.doWing(S, dt, o, gh);
    for (let i = 0; i < 2; i++) if (S[i].tracked) this.one(i, S[i], this.h[i], S[1 - i], dt, o, gs, gt, gh);
    this.two(S, dt, o, gs, gh, head);
    this.legacy(S, dt, head);
  }
  free(i) { const H = this.h[i]; return !H.busy && H.lock <= 0 && !this.five.claims[i]; }

  // 6 HERO BOOST: both palms pushed forward
  doBoost(S, dt, o) {
    const T = this.T.boost, a = this.h[0], b = this.h[1], ok2 = S[0].tracked && S[1].tracked && a.pushPose && b.pushPose, gap = ok2 ? dist(S[0].c, S[1].c) : 0;
    const one = o.oneHand && this.wing.active && !this.wing.folded && this.wing.throttle > (this.boost ? 0.9 : 0.97);
    const pose = (ok2 && gap > T.gap[0] && gap < T.gap[1] + (this.boost ? 0.15 : 0)) || one;
    this.pair = ok2;
    if (!this.boost) {
      this.boostWait = pose && this.boostCool <= 0 && !this.five.claims[0] && !this.five.claims[1] ? this.boostWait + dt : 0;
      if (this.boostWait >= T.hold) { if (!one) { for (let i = 0; i < 2; i++) this.end(i, 'boost'); if (this.wing.active) this.wingOff(); a.busy = b.busy = 'boost'; } this.setBoost(true); }
    } else {
      this.boostT += dt; this.boostHot = this.boostT > T.max;
      if (!pose || this.boostHot) { for (const H of this.h) if (H.busy === 'boost') { H.busy = ''; H.lock = this.T.lockout; } this.setBoost(false); }
    }
  }
  // 3 WING HAND, 4 WING FOLD, 5 CRUISE LOCK
  doWing(S, dt, o, gh) {
    const T = this.T.wing, W = this.wing, w = this.w; W.cruise = !!o.cruise;
    if (W.active && (!o.wingOK || !S[W.hand].tracked)) this.wingOff();
    if (!W.active) {
      for (let i = 0; i < 2; i++) {
        const s = S[i], H = this.h[i], side = Math.abs(H.side);
        const ok = o.wingOK && s.tracked && s.seen && this.free(i) && s.open && !(o.holding && o.holding[i]) && -s.palm.y > Math.cos(T.level * DEG) && H.ahead > T.ahead[0] && H.ahead < T.ahead[1] && side > T.side[0] && side < T.side[1] && H.below > T.below[0] && H.below < T.below[1] && s.speed < T.still;
        H.wingT = ok ? H.wingT + dt : 0;
        if (H.wingT >= T.engage) {
          H.wingT = 0; H.busy = 'wing'; W.active = true; W.folded = false; W.hand = i; W.lock = 0; w.steady = w.outT = w.foldT = 0;
          this.neutral(s); w.base = W.cruise && o.cruiseThrottle ? o.cruiseThrottle : T.base; W.throttle = w.base; W.turn = W.climb = 0;
          if (W.cruise) this.setCruise(false); break;
        }
        // resting in cruise: closing a low, still hand stops you (a raised fist is a punch or a grab, not a brake)
        if (W.cruise && s.tracked && s.fist && !H.needOpen && !H.fistOn && H.below > T.below[0] && s.speed < 0.4 && !(o.holding && o.holding[i]) && !(o.lit && o.lit[i])) { H.brakeT += dt; if (H.brakeT >= T.fold) { H.brakeT = 0; H.needOpen = true; this.setCruise(false); this.emit('brake', { i }); } } else H.brakeT = 0;
      }
      return;
    }
    const s = S[W.hand], H = this.h[W.hand]; if (!s.seen) return; // short dropout: hold
    w.foldT = s.fist ? w.foldT + dt : 0;
    if (!W.folded && w.foldT >= T.fold) { W.folded = true; H.needOpen = true; W.turn = W.climb = W.throttle = 0; W.lock = w.steady = 0; this.setCruise(false); this.emit('brake', { i: W.hand }); }
    const away = dist(s.c, W.neutral) > T.leash || (!W.folded && -s.palm.y < Math.cos(T.offTilt * DEG));
    w.outT = away ? w.outT + dt : 0; if (w.outT > T.offTime) { this.wingOff(); return; }
    if (W.folded) { if (s.open && s.speed < 0.3) { W.folded = false; this.neutral(s); } return; }
    if (s.fist || away) return; // closing or leaving: hold the last steering for a blink
    const k = Math.min(1, dt * T.smooth), roll = wrapPi(this.roll(s) - w.roll0) / DEG, pitch = Math.asin(clamp(s.fwd.y, -1, 1)) / DEG - w.pitch0;
    const turn = curve(roll, T.rollDead, T.rollFull), climb = curve(pitch, T.pitchDead, T.pitchFull) * (o.invertClimb ? -1 : 1);
    const fore = ((s.c.x - W.neutral.x) * this.F.x + (s.c.z - W.neutral.z) * this.F.z) / s.scale, sl = curve(fore, T.slideDead, T.slideFull), th = sl > 0 ? w.base + (1 - w.base) * sl : w.base * (1 + sl);
    W.turn += (turn - W.turn) * k; W.climb += (climb - W.climb) * k; W.throttle += (th - W.throttle) * k;
    const steady = !turn && !climb && !W.cruise && W.throttle > 0.15 && s.speed < 0.25; // any speed can be locked, as long as the hand is level and still
    w.steady = steady ? w.steady + dt : 0; W.lock = W.cruise ? 1 : clamp((w.steady - 0.4) / (T.cruiseHold - 0.4), 0, 1);
    if (steady && w.steady >= T.cruiseHold * gh) { W.lock = 1; this.setCruise(true, W.throttle); }
  }
  neutral(s) { const W = this.wing, w = this.w; put(W.neutral, s.c.x, s.c.y, s.c.z); w.roll0 = clamp(this.roll(s), -0.45, 0.45); w.pitch0 = clamp(Math.asin(clamp(s.fwd.y, -1, 1)) / DEG, -30, 30); }
  /** roll of a flat hand about its own length; right edge down = positive */
  roll(s) { const l = Math.hypot(s.fwd.x, s.fwd.z) || 1, rx = -s.fwd.z / l, rz = s.fwd.x / l; return Math.atan2(-(s.palm.x * rx + s.palm.z * rz), -s.palm.y); }

  // one-hand gestures
  one(i, s, H, other, dt, o, gs, gt, gh) {
    const T = this.T, t = this.t, F = this.F, HF = this.HF, holding = !!(o.holding && o.holding[i]);
    if (H.lateAt && t >= H.lateAt) { H.lateAt = 0; H.pinchHeld = false; if (t - this.flicked[i] > 0.4 && t - H.pinchT0 < T.flick.wait + 0.3) { this.emit('pinch', { i }); this.emit('pinchEnd', { i }); } } // it was only a tap after all
    if (H.pinchHeld && H.busy === 'pinch' && t - H.pinchT0 > T.flick.wait) { H.pinchHeld = false; H.pinchOn = true; this.emit('pinch', { i }); } // held this long: a real pinch
    if (H.busy === 'wing' || H.busy === 'boost') return;

    if (!s.fist && !H.cup && !H.beam && H.pf > 0.6) this.wiggle(i, s, H, dt, o);

    // 8 COMET CUP: palm up grows a ball, a push throws it
    if (H.cup) {
      const C = T.cup, p = s.peak, v = Math.hypot(p.x, p.y, p.z), fwd = dot(p, HF); H.cupT += dt;
      const up = s.palm.y > Math.cos(C.flip * DEG); H.flipT = up ? 0 : H.flipT + dt; H.cupFist = s.fist ? H.cupFist + dt : 0;
      let done = 0, vel = null;
      if (H.cupT > 0.12 && fwd > C.throwSpeed * gs && fwd / v > Math.cos(C.throwCone * DEG)) { done = 1; vel = { x: p.x, y: p.y, z: p.z }; }
      else if (H.cupFist > C.fistCancel) done = 2;
      else if (H.flipT > C.flipWait) { if (H.pf > Math.cos(55 * DEG)) { done = 1; vel = { x: HF.x * C.lob, y: HF.y * C.lob + 1.2, z: HF.z * C.lob }; } else done = 2; }
      if (done) { const held = H.cupT; H.cup = false; H.busy = ''; H.lock = T.lockout; H.cupT = 0; H.needOpen = s.fist; this.emit('cupEnd', { i, vel: vel || vec(), thrown: done === 1, t: held }); }
      return;
    }
    // 9 BEAM FINGER
    if (H.beam) {
      H.beamOn += dt; const hot = H.beamOn > T.beam.max;
      if (!s.point || hot) { H.beam = false; H.busy = ''; H.lock = T.lockout; H.beamCool = hot ? T.beam.cool * 2 : 0; H.beamStale = hot; this.emit('beamEnd', { i, hot }); }
      return;
    }
    if (!s.point && t - this.flicked[i] > 0.3) H.beamStale = false; // after a flick or a watch tap the finger must curl once before it can beam
    // 10 PALM BLAST
    if (H.push) {
      H.pushOn += dt; this.sweep(i, s, H, o, gs, gt);
      if (!H.pushPose || H.pushOn > T.blast.max || this.pair) { H.push = false; H.busy = ''; H.lock = T.lockout; this.emit('palmPushEnd', { i }); }
      return;
    }
    // 11 GRAB (fist closes) and THROW (fist opens): speed is the best of the last moments
    if (H.fistOn) {
      if (!s.fist) { H.fistOn = false; H.busy = ''; H.lock = T.lockout * 0.5; this.emit('fistEnd', { i, vel: { x: s.peak.x, y: s.peak.y, z: s.peak.z } }); }
      else if (!holding && !this.shield) {
        // 12 POWER PUNCH: a short straight jab
        const P = T.punch, sp = Math.hypot(s.peak.x, s.peak.y, s.peak.z), dir = dot(s.peak, HF) > dot(s.peak, F) ? HF : F, v = dot(s.peak, dir), at = s.pos.x * F.x + s.pos.z * F.z;
        if (!H.armed) { H.punchMax = Math.max(H.punchMax, at); if (H.punchMax - at > P.back || (t - H.punchAt > P.rearm && s.speed < 0.6)) H.armed = true; }
        else if (v > P.speed * gs && v / sp > Math.cos(P.cone * DEG) && s.travel(dir.x, dir.y, dir.z, P.window) > P.travel * gt) { H.armed = false; H.punchAt = t; H.punchMax = at; this.emit('punch', { i, vel: { x: s.peak.x, y: s.peak.y, z: s.peak.z }, pos: { x: s.knuckle.x, y: s.knuckle.y, z: s.knuckle.z } }); }
      }
    } else if (s.fist && !H.needOpen && this.free(i)) { H.fistOn = true; H.busy = 'fist'; H.armed = true; H.brakeT = 0; this.emit('fist', { i }); }

    // 16 fire: Flower Burst (a held fist, palm up, that snaps open)
    if (s.fist && s.palm.y > Math.cos(T.sig.burstUp * DEG)) { H.burstT += dt; if (H.burstT > T.sig.burstHold * gh) H.burstAt = t; } else if (s.fist || t - H.burstAt > T.sig.burstOpen + 0.05) H.burstT = 0;
    if (!s.fist && s.open && t - H.burstAt < T.sig.burstOpen + (o.gentle ? 0.2 : 0)) { H.burstAt = -9; this.sig(i, 'fire', s, o); }
    if (H.fistOn) return;

    // 13 MOON FLICK: only live when something flickable is lit up (or in the finger-fight view)
    const K = T.flick, can = (o.flickAny || (o.flickable && o.flickable[i])) && H.flickCool <= 0 && t - H.fistAt > 0.3;
    if (can) {
      if (s.bends[0] > K.load && s.dIndex < K.thumb * s.scale * 1.15) { H.loadT += dt; if (H.loadT > K.loadHold * gh) H.loadedAt = t; }
      else if (s.bends[0] > K.load + 15 && s.bends[1] < 80) { H.loadT += dt * 0.7; if (H.loadT > K.loadHold) H.loadedAt = t; } // no thumb contact: also fine
      else if (t - H.loadedAt > K.window) H.loadT = 0;
      if (s.bends[0] < K.straight && t - H.loadedAt < K.window && s.tipSpeed > K.speed * gs) {
        H.loadedAt = -9; H.loadT = 0; H.flickCool = K.cool; this.flicked[i] = t; H.beamStale = true; H.pinchHeld = false; H.lateAt = 0;
        this.emit('flick', { i, dir: { x: s.aim.x, y: s.aim.y, z: s.aim.z }, pos: { x: s.tip.x, y: s.tip.y, z: s.tip.z } });
      }
    } else H.loadT = 0;
    if (H.busy === 'pinch') return;

    // starts, most specific first; a hand near the other wrist is about to tap the watch
    const nearWrist = other.tracked && (Math.min(dist(s.tip, other.pos), dist(s.tip, other.knuckle)) < T.beam.wristGap || this.aimedAt(s, other));
    const free = this.free(i) && !holding;
    H.beamT = free && s.point && !nearWrist && !H.beamStale && H.beamCool <= 0 && H.ahead > 0.1 && Math.max(dot(s.aim, F), dot(s.aim, HF)) > Math.cos(T.beam.cone * DEG) ? H.beamT + dt : 0;
    if (H.beamT >= T.beam.hold * gh) { H.beamT = 0; H.beam = true; H.beamOn = 0; H.busy = 'beam'; this.emit('beam', { i }); return; }
    const C = T.cup, cupPose = free && !s.fist && !s.point && s.palm.y > Math.cos(C.up * DEG) && s.grip > T.five.fistOff && H.ahead > C.ahead[0] && H.ahead < C.ahead[1] && H.below < C.below && s.speed < C.startSpeed && !nearWrist;
    H.cupWait = cupPose ? H.cupWait + dt : 0;
    if (H.cupWait >= C.hold * gh) { H.cupWait = 0; H.cup = true; H.cupT = 0; H.flipT = H.cupFist = 0; H.busy = 'cup'; this.emit('cup', { i }); return; }
    H.pushT = free && H.pushPose && !this.pair && !this.boost ? H.pushT + dt : 0;
    if (free && s.open && H.pf > 0.6) this.sweep(i, s, H, o, gs, gt);
    if (H.pushT >= T.blast.hold * gh) { H.pushT = 0; H.push = true; H.pushOn = 0; H.busy = 'push'; this.emit('palmPush', { i }); return; }
    // 16 bounce: Trampoline Pat, zipp: Twin Finger Zip
    if (free && o.sigs) {
      const G = T.sig;
      if (o.sigs.has('bounce') && s.open && -s.palm.y > 0.8 && Math.abs(H.side) < G.patSide) {
        if (s.vel.y < -G.patSpeed * gs && s.travel(0, -1, 0, 0.4) > G.patTravel * gt) H.patAt = t;
        else if (t - H.patAt < 0.35 && s.vel.y > 0.05) { H.patAt = -9; this.sig(i, 'bounce', s, o); }
      }
      if (o.sigs.has('zip') && s.bends[0] < 45 && s.bends[1] < 45 && s.bends[2] > 75 && s.bends[3] > 65 && dot(s.vel, HF) > G.zipSpeed * gs) this.sig(i, 'zip', s, o);
    }
  }
  /** is this finger on its way to the other wrist? */
  aimedAt(s, other) { const x = other.pos.x - s.tip.x, y = other.pos.y - s.tip.y, z = other.pos.z - s.tip.z, a = x * s.aim.x + y * s.aim.y + z * s.aim.z; return a > -0.03 && a < 0.35 && x * x + y * y + z * z - a * a < 0.0144; }
  sig(i, kind, s, o) { if (this.sigCool > 0 || !o.sigs || !o.sigs.has(kind)) return; this.sigCool = this.T.sig.cool; this.emit('sig', { i, kind, pos: { x: s.c.x, y: s.c.y, z: s.c.z }, dir: { x: this.HF.x, y: this.HF.y, z: this.HF.z }, vel: { x: s.peak.x, y: s.peak.y, z: s.peak.z } }); }
  // 16 ice: Frost Fan (open palm sweeps sideways)
  sweep(i, s, H, o, gs, gt) {
    if (!o.sigs || !o.sigs.has('ice')) return; const G = this.T.sig, v = dot(s.vel, this.R), d = v > 0 ? 1 : -1;
    if (Math.abs(v) > G.sweepSpeed * gs && s.travel(this.R.x * d, 0, this.R.z * d, 0.6) > G.sweepTravel * gt) this.sig(i, 'ice', s, o);
  }
  // 16 slime: Jelly Wiggle (two or more fingers ripple)
  wiggle(i, s, H, dt, o) {
    if (!o.sigs || !o.sigs.has('slime')) return; const G = this.T.sig, need = G.wiggleBend * (o.gentle ? 0.6 : 1); H.wigT += dt; let n = 0;
    for (let f = 0; f < 4; f++) { // count direction changes of at least `need` degrees
      const b = s.bends[f]; if (b < H.wigLo[f]) H.wigLo[f] = b; if (b > H.wigHi[f]) H.wigHi[f] = b;
      if (H.wigDir[f] !== 1 && b - H.wigLo[f] > need) { H.wigDir[f] = 1; H.wigN[f]++; H.wigHi[f] = b; H.wigT = 0; } else if (H.wigDir[f] !== -1 && H.wigHi[f] - b > need) { H.wigDir[f] = -1; H.wigN[f]++; H.wigLo[f] = b; H.wigT = 0; }
      if (H.wigN[f] >= G.wiggleTurns - 1) n++;
    }
    const clear = H.wigT > G.wiggleWindow * 0.6; if (n >= 2) this.sig(i, 'slime', s, o);
    if (n >= 2 || clear) for (let f = 0; f < 4; f++) { H.wigN[f] = 0; H.wigDir[f] = 0; H.wigLo[f] = H.wigHi[f] = s.bends[f]; }
  }
  raised(H) { const X = this.T.shield; return H.below > X.below[0] && H.below < X.below[1] && H.ahead > X.ahead - (this.shield ? 0.06 : 0); }
  dropping(s, H, gs, headY) { const G = this.T.slam; return s.tracked && s.fist && H.busy !== 'wing' && -s.peak.y > G.speed * gs && headY - s.highest(G.lookBack) < G.startBelow; }
  // 14 KNUCKLE WALL, 15 GROUND SLAM, 16 strength: Knuckle Bump
  two(S, dt, o, gs, gh, head) {
    const T = this.T, a = S[0], b = S[1], A = this.h[0], B = this.h[1], hold = o.holding && (o.holding[0] || o.holding[1]);
    const wingFist = A.busy === 'wing' || B.busy === 'wing', fists = a.tracked && b.tracked && a.fist && b.fist && !A.needOpen && !B.needOpen && !wingFist && !hold, gap = fists ? dist(a.knuckle, b.knuckle) : 9;
    const X = T.shield;
    let want = fists && this.raised(A) && this.raised(B) && gap > X.gap[0] && gap < (this.shield ? X.gapOff : X.gap[1]) && a.speed < X.speed * (this.shield ? 2 : 1) && b.speed < X.speed * (this.shield ? 2 : 1), need = X.hold;
    if (o.oneHand && !want) for (let i = 0; i < 2; i++) { const H = this.h[i]; if (S[i].tracked && S[i].fist && H.busy === 'fist' && !(o.holding && o.holding[i]) && this.raised(H) && Math.abs(H.side) < 0.15 && S[i].speed < X.speed) { want = true; need = 0.5; } }
    if (want) { this.shieldT += dt; if (!this.shield && this.shieldT > need * gh) this.setShield(true); } else { this.shieldT = 0; this.setShield(false); }
    // both fists drop together; fires on speed, before the hands reach the lap where the cameras lose them
    if (this.slamCool <= 0) {
      const G = T.slam, d0 = this.dropping(a, A, gs, head.y), d1 = this.dropping(b, B, gs, head.y);
      if (!hold && ((d0 && d1) || (o.oneHand && (d0 || d1)))) { this.slamCool = G.cool; this.setShield(false); this.emit('quake', {}); }
    }
    if (fists && o.sigs && o.sigs.has('strength')) {
      const l = gap || 1, closing = -((b.vel.x - a.vel.x) * (b.knuckle.x - a.knuckle.x) + (b.vel.y - a.vel.y) * (b.knuckle.y - a.knuckle.y) + (b.vel.z - a.vel.z) * (b.knuckle.z - a.knuckle.z)) / l;
      if (gap > 0.16) this.bumpArmed = true;
      if (this.bumpArmed && gap < T.sig.bumpGap && closing > T.sig.bumpSpeed * gs) { this.bumpArmed = false; this.sig(1, 'strength', b, o); }
    }
  }
  // small signs the game already had: thumb + ring (view), wave, cape spread
  legacy(S, dt, head) {
    const P = this.T.ringPinch;
    for (let i = 0; i < 2; i++) {
      const s = S[i], H = this.h[i]; if (!s.tracked) { H.ring = false; H.flips = 0; continue; }
      const facing = ((head.x - s.c.x) * s.palm.x + (head.y - s.c.y) * s.palm.y + (head.z - s.c.z) * s.palm.z) / (Math.hypot(head.x - s.c.x, head.y - s.c.y, head.z - s.c.z) || 1) > this.T.five.palmFacing;
      const ok = !s.fist && !s.pinch && (this.free(i) || H.ring), ring = ok && (H.ring ? s.dRing < P.off : !facing && s.dRing < P.on && s.dMiddle > 0.03);
      if (ring && !H.ring) this.emit('pinchRing', { i });
      H.ring = ring;
      // wave: an open raised hand swinging side to side
      const up = s.open && s.pos.y > head.y - 0.15, vx = s.pos.x - H.lastX; H.lastX = s.pos.x; H.waveT += dt;
      if (up && Math.abs(vx) > 0.004) { const g = Math.sign(vx); if (H.lastSign && g !== H.lastSign) { H.flips++; H.waveT = 0; } H.lastSign = g; }
      if (H.waveT > 1.2 || !up) H.flips = 0; if (H.flips >= 3) { H.flips = 0; this.emit('wave', { i }); }
    }
    const spread = S[0].tracked && S[1].tracked && S[0].pos.y > head.y + 0.05 && S[1].pos.y > head.y + 0.05 && dist(S[0].pos, S[1].pos) > 0.75;
    this.capeT = spread ? this.capeT + dt : 0; if (!spread) this.capeFired = false;
    if (this.capeT > 0.4 && !this.capeFired) { this.capeFired = true; this.emit('capeSpread', null); }
  }
}
/** dead zone, full scale, then a soft curve (0.6x + 0.4x^3) */
function curve(v, dead, full) { const m = Math.abs(v); if (m <= dead) return 0; const x = Math.min(1, (m - dead) / (full - dead)); return Math.sign(v) * (0.6 * x + 0.4 * x * x * x); }

// ---------- PART 5: the game system ----------
const SIGS = { kindle: 'fire', frostbyte: 'ice', gloop: 'slime', boing: 'bounce', zipp: 'zip', zman: 'strength' };
const ZMAN_SIGS = [['zman:fire', 'fire'], ['zman:freeze', 'ice'], ['zman:bounce', 'bounce'], ['zman:zip', 'zip']];
const HOLDS = { cup: 1, beam: 1, palmPush: 1, fist: 1, shield: 1, boost: 1, cruise: 1, wing: 1 };

export function init(ctx) {
  const { THREE, bus, settings, hands, flight, camera, seat, menus, way } = ctx, V = THREE.Vector3;
  const sfx = (n, alt) => { try { const S = ctx.SFX; (S?.[n] || S?.[alt])?.call(S); } catch (e) {} };
  const on = (ev, fn) => bus.on(ev, d => { try { fn(d); } catch (e) { console.warn('gestures ' + ev, e); } });

  // ----- events out: local vectors become world vectors, the school may take an event for itself -----
  const toDir = v => new V(v.x, v.y, v.z).transformDirection(seat.matrixWorld).multiplyScalar(Math.hypot(v.x, v.y, v.z));
  const toPos = v => seat.localToWorld(new V(v.x, v.y, v.z));
  const stats = {}; // success counts, kept on this device only, to guide tuning
  let lastProgress = 0, lastTick = 0;
  function out(name, d) {
    if (name === 'exitProgress') { showHeart(d.p); lastProgress = d.p; school.event(name, d); bus.emit(name, d); return; }
    if (name === 'recenterProgress') { watch.fill(d.p); return; }
    if (name === 'lookDown') { if (settings.handsFree || settings.oneHand || !hands.state[0].tracked || !hands.state[1].tracked) gazeButton(true); return; } // one hand, or none, cannot tap a watch
    stats[name] = (stats[name] || 0) + 1;
    if (d) { if (d.vel) d.vel = toDir(d.vel); if (d.dir) d.dir = toDir(d.dir); if (d.pos) d.pos = toPos(d.pos); if ((name === 'pinch' || name === 'pinchEnd') && !d.hand) d.hand = hands.state[d.i].handed || (d.i ? 'right' : 'left'); }
    if (name === 'menu' || name === 'back' || name === 'recenter') { watch.flash(); if (name === 'recenter') sfx('container', 'select'); }
    if (school.event(name, d)) return; // the lesson used it
    if (name === 'back') { bus.emit('back'); if (menus.back && menus.back()) return; bus.emit('menu'); return; }
    if (name === 'cruise') { flight.cruise = d.on; if (d.on && d.throttle) flight.cruiseThrottle = d.throttle; return; } // announced below, whoever switched it
    if (name === 'brake') flight.brake();
    bus.emit(name, d);
  }
  const engine = new GestureEngine(out);
  const school = createSchool(ctx, { sfx, engine, stats, moves: unlockedMoves });
  hands.engine = engine;

  // ----- which signature moves this hero listens for -----
  const sigs = new Set();
  function refreshSigs() {
    sigs.clear(); const h = ctx.getHero(), P = ctx.sys.progress; if (SIGS[h]) sigs.add(SIGS[h]);
    if (h === 'zman') for (const [id, k] of ZMAN_SIGS) { try { if (P?.has?.(id)) sigs.add(k); } catch (e) {} }
    try { const x = ctx.sys.powers?.signatures?.(h); if (x) for (const k of x) sigs.add(k); } catch (e) {}
  }
  function unlockedMoves() { // move ids for the Hand Signs cards
    const h = ctx.getHero(); try { const m = ctx.sys.powers?.moves?.(h); if (Array.isArray(m)) return m; } catch (e) {}
    const P = ctx.sys.progress, has = id => { try { return P?.has ? !!P.has(id) : true; } catch (e) { return true; } }, z = h === 'zman';
    const m = ['watch', 'pinch', 'wing', 'fold', 'heart', 'cruise', 'boost', 'grab', 'punch', 'flick', 'shield'];
    if (!z || has('zman:fire')) m.push('cup'); if (!z || has('zman:laser')) m.push('beam');
    if (z ? has('zman:fire') || has('zman:freeze') : has(h + ':stream')) m.push('push');
    if (z && has('zman:quake')) m.push('slam');
    if (SIGS[h] && (z || has(h + ':special'))) m.push('sig:' + SIGS[h]);
    return m;
  }
  menus.sys = ctx.sys; menus.signCards = () => unlockedMoves().filter(id => MOVES[id]).map(id => ({ id, name: MOVES[id].name, hint: MOVES[id].hint, icon: MOVES[id].icon }));
  way.schoolTile = true;

  // ----- things you see -----
  const glowTex = canvasTex(THREE, 128, g => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, 'rgba(255,255,255,0.95)'); r.addColorStop(0.35, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const accent = new THREE.Color(0x7cf4ff);
  const ringMesh = (r0, r1, order, opacity = 1) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 64, 1, Math.PI / 2, Math.PI * 2), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false })); m.scale.x = -1; m.renderOrder = order; m.frustumCulled = false; return m; };
  const setFill = (m, p) => { m.geometry.setDrawRange(0, 6 * Math.round(clamp(p, 0, 1) * 64)); };

  // the watch: a small glowing face on the wrist. It is the button.
  const watch = (() => {
    const g = new THREE.Group(); g.name = 'heroWatch'; g.visible = false; g.matrixAutoUpdate = false; seat.add(g);
    const metal = new THREE.MeshStandardMaterial({ color: 0x1b2333, metalness: 0.85, roughness: 0.32 });
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.0065, 8, 28).scale(1.12, 0.92, 1.9), metal); strap.position.y = -0.032;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0175, 0.0195, 0.009, 32), metal);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.0158, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ toneMapped: false, map: canvasTex(THREE, 256, c => {
      const r = c.createRadialGradient(128, 110, 10, 128, 128, 128); r.addColorStop(0, '#24406e'); r.addColorStop(1, '#0a1222'); c.fillStyle = r; c.beginPath(); c.arc(128, 128, 128, 0, 7); c.fill();
      c.strokeStyle = '#dffbff'; c.lineWidth = 10; c.beginPath(); c.arc(128, 128, 112, 0, 7); c.stroke(); c.lineCap = 'round'; c.lineWidth = 20; for (const y of [92, 128, 164]) { c.beginPath(); c.moveTo(82, y); c.lineTo(174, y); c.stroke(); } }) }));
    face.position.y = 0.0048;
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.085, 0.085).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: accent, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); halo.position.y = 0.002;
    const ring = ringMesh(0.021, 0.0255, 996); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.008; ring.visible = false; g.add(strap, body, face, halo, ring);
    const off = new THREE.Matrix4(); let pop = 0;
    return {
      group: g, halo, fill(p) { ring.visible = p > 0; setFill(ring, p); }, flash() { pop = 1; },
      update(dt, t) {
        const i = settings.lefty ? 1 : 0, st = hands.state[i], w = ctx.sys.views?.handVisible !== false && st.tracked && hands.hands[i].joints?.wrist; g.visible = !!w; if (!w) return;
        const W = TUNING.watch, o = hands.state[1 - i], near = o.tracked ? clamp(1 - (o.tip.distanceTo(st.pos) - 0.05) / 0.2, 0, 1) : 0; pop = Math.max(0, pop - dt * 2.5);
        off.makeTranslation(0, W.up, W.back); g.matrix.multiplyMatrices(w.matrix, off); g.matrixWorldNeedsUpdate = true;
        const calm = settings.reduceEffects ? 0 : 1; halo.material.opacity = 0.3 + 0.08 * calm * Math.sin(t * 2.2) + near * 0.4 + pop * 0.3; halo.scale.setScalar(1 + near * 0.35 + pop * 0.6);
      }
    };
  })();

  // Hero's Heart: a ring that fills in front of you while the hand rests on the chest
  const heart = new THREE.Group(); heart.visible = false; seat.add(heart);
  const hBack = ringMesh(0.062, 0.078, 1001, 0.22), hFill = ringMesh(0.062, 0.078, 1002, 1); hFill.material.color.setHex(0xff5f95);
  const hIcon = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, map: canvasTex(THREE, 512, g => {
    const r = g.createRadialGradient(256, 256, 30, 256, 256, 250); r.addColorStop(0, 'rgba(10,18,36,0.85)'); r.addColorStop(0.7, 'rgba(10,18,36,0.55)'); r.addColorStop(1, 'rgba(10,18,36,0)'); g.fillStyle = r; g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#ff5f95'; g.beginPath(); g.moveTo(256, 312); g.bezierCurveTo(150, 235, 190, 175, 256, 218); g.bezierCurveTo(322, 175, 362, 235, 256, 312); g.fill();
    g.fillStyle = '#ffffff'; g.font = '700 34px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('Hold to exit', 256, 462); }) }));
  hIcon.renderOrder = 1000; heart.add(hIcon, hBack, hFill);
  const _f = new V();
  function showHeart(p) {
    if (p <= 0) { heart.visible = false; lastTick = 0; return; }
    if (!heart.visible) { _f.set(0, -0.12, -0.75).applyQuaternion(camera.quaternion); heart.position.copy(camera.position).add(_f); }
    heart.visible = true; setFill(hFill, p); const k = Math.floor(p * 6); if (k > lastTick) { lastTick = k; try { if (ctx.SFX.tick) ctx.SFX.tick(null, 1, p); else ctx.SFX.select(); } catch (e) {} }
  }

  // Wing Hand: a glyph under the hand that banks with it, a ring where neutral is, and the cruise ring
  const wingG = new THREE.Group(), glyph = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, map: canvasTex(THREE, 256, g => {
    g.fillStyle = '#fff'; g.translate(128, 0); g.scale(1, 0.5); for (const s of [1, -1]) { g.beginPath(); g.moveTo(0, 60); g.quadraticCurveTo(s * 60, 40, s * 122, 120); g.quadraticCurveTo(s * 96, 124, s * 90, 150); g.quadraticCurveTo(s * 66, 142, s * 58, 176); g.quadraticCurveTo(s * 36, 160, s * 26, 196); g.quadraticCurveTo(s * 8, 178, 0, 220); g.fill(); } }) }));
  glyph.scale.z = 1; const nRing = ringMesh(0.05, 0.053, 995, 0.35), cRing = ringMesh(0.058, 0.066, 996, 0.9); nRing.rotation.x = cRing.rotation.x = -Math.PI / 2; wingG.add(nRing, cRing); wingG.visible = false; glyph.visible = false; seat.add(wingG, glyph);
  let wingK = 0;
  function showWing(dt) {
    const W = engine.wing, act = W.active && W.hand >= 0; wingK += ((act ? 1 : 0) - wingK) * Math.min(1, dt * 8); const vis = wingK > 0.02; wingG.visible = glyph.visible = vis; if (!vis) return;
    if (act) { const s = hands.shapes[W.hand]; wingG.position.set(W.neutral.x, W.neutral.y - 0.05, W.neutral.z); glyph.position.set(s.c.x, s.c.y - 0.055, s.c.z); glyph.rotation.set(W.climb * 0.45, engine.bodyYaw, -W.turn * 0.55, 'YXZ'); }
    glyph.material.opacity = 0.7 * wingK * (W.folded ? 0.25 : 1); nRing.material.opacity = 0.35 * wingK; cRing.material.opacity = 0.9 * wingK; setFill(cRing, W.lock);
  }

  // Look straight down: a Menu button for players who do not use their hands
  const gazeBtn = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.12), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, fog: false, toneMapped: false, map: canvasTex(THREE, 512, g => {
    const r = g.createLinearGradient(0, 0, 0, 205); r.addColorStop(0, '#22375f'); r.addColorStop(1, '#0c1528'); g.fillStyle = r; g.strokeStyle = '#7cf4ff'; g.lineWidth = 8; g.beginPath(); g.roundRect(8, 8, 496, 189, 60); g.fill(); g.stroke();
    g.strokeStyle = '#7cf4ff'; g.lineCap = 'round'; g.lineWidth = 12; for (const y of [76, 102, 128]) { g.beginPath(); g.moveTo(92, y); g.lineTo(146, y); g.stroke(); }
    g.fillStyle = '#fff'; g.font = '700 74px Inter, system-ui, sans-serif'; g.textBaseline = 'middle'; g.fillText('Menu', 190, 106); }, 205) }));
  gazeBtn.renderOrder = 998; gazeBtn.visible = false; gazeBtn.userData = { gazeable: true, dwell: true, dwellTime: 0.8, sys: 'gestures', gesture: 'menu', lift: true }; seat.add(gazeBtn);
  const gazeList = [], NONE = [], _g = new V(); let gazeT = 0;
  function gazeButton(show) { if (show && !gazeBtn.visible) { _f.set(0, 0, -1).applyQuaternion(camera.quaternion); gazeBtn.position.copy(camera.position).addScaledVector(_f, 0.9); gazeBtn.lookAt(camera.getWorldPosition(_g)); gazeT = 6; } gazeBtn.visible = show; }

  // ----- desktop and QA simulation -----
  const sim = [{}, {}], timers = []; let simWing = false; const keys = {};
  const fwd = k => camera.getWorldDirection(new V()).multiplyScalar(k);
  function simulate(name, a = {}) {
    const i = a.i ?? 1, st = hands.state[i], now = a.on === undefined ? true : a.on, send = (n, d) => { stats[n] = (stats[n] || 0) + 1; if (!school.event(n, d)) bus.emit(n, d); };
    if (HOLDS[name] && a.secs) timers.push({ name, i, t: a.secs, vel: a.vel });
    switch (name) {
      case 'menu': case 'back': case 'recenter': out(name, null); break;
      case 'exitHold': if (!school.event('exitHold', null)) bus.emit('exitHold'); break;
      case 'exitProgress': out('exitProgress', { p: a.p ?? 0.5 }); break;
      case 'brake': out('brake', { i }); if (simWing) simulate('wing', { on: false }); flight.cruise = false; break;
      case 'cruise': out('cruise', { on: now, throttle: 0.6 }); break;
      case 'boost': sim.boost = now; send('boost', { on: now }); break;
      case 'pinch': send('pinch', { i, hand: i ? 'right' : 'left' }); send('pinchEnd', { i, hand: i ? 'right' : 'left' }); break;
      case 'cup': if (now === !!sim[i].cup) break; sim[i].cup = now; if (now) { sim[i].cupT = 0; send('cup', { i }); } else { const t = sim[i].cupT; send('cupEnd', { i, vel: a.vel || fwd(3.2), thrown: a.thrown !== false, t }); } break;
      case 'beam': if (now === !!sim[i].beam) break; sim[i].beam = now; send(now ? 'beam' : 'beamEnd', { i }); break;
      case 'palmPush': if (now === !!sim[i].push) break; sim[i].push = now; send(now ? 'palmPush' : 'palmPushEnd', { i }); break;
      case 'fist': if (now === !!sim[i].fist) break; sim[i].fist = now; send(now ? 'fist' : 'fistEnd', now ? { i } : { i, vel: a.vel || fwd(2.5) }); break;
      case 'punch': send('punch', { i, vel: a.vel || fwd(2.2), pos: st.pos.clone() }); break;
      case 'flick': send('flick', { i, dir: fwd(1), pos: st.tip.clone() }); break;
      case 'shield': sim.shield = now; send('shield', { on: now }); break;
      case 'quake': send('quake', {}); break;
      case 'sig': send('sig', { i, kind: a.kind || SIGS[ctx.getHero()] || 'strength', pos: st.pos.clone(), dir: fwd(1), vel: fwd(1) }); break;
      case 'wing': simWing = a.on === undefined ? !simWing : a.on; sim.turn = a.turn || 0; sim.climb = a.climb || 0; sim.throttle = a.throttle ?? 0.45; if (simWing) school.event('wing', { i }); break;
      default: return false;
    }
    return true;
  }
  const HOLD_KEYS = { KeyG: 'cup', KeyL: 'beam', KeyN: 'palmPush', KeyU: 'fist', KeyH: 'shield' }, TAP_KEYS = { KeyP: 'punch', KeyF: 'flick', KeyK: 'quake', KeyI: 'sig' };
  const typing = e => e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);
  addEventListener('keydown', e => {
    keys[e.code] = true; if (!ctx.isDesk() || e.repeat || typing(e) || e.ctrlKey || e.metaKey) return; const st = ctx.getState(); if (st === 'boot' || st === 'title') return;
    if (st !== 'play' && st !== 'won') return;
    if (HOLD_KEYS[e.code]) simulate(HOLD_KEYS[e.code], { on: true }); else if (TAP_KEYS[e.code]) simulate(TAP_KEYS[e.code]); else if (e.code === 'KeyJ') simulate('wing'); else if (e.code === 'KeyS') flight.cruise = false;
  });
  addEventListener('keyup', e => { keys[e.code] = false; if (HOLD_KEYS[e.code] && ctx.isDesk()) simulate(HOLD_KEYS[e.code], { on: false }); });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; for (const n of Object.values(HOLD_KEYS)) simulateOff(n); });
  function simulateOff(n) { const k = n === 'palmPush' ? 'push' : n; if (n === 'shield') { if (sim.shield) simulate(n, { on: false }); return; } for (let i = 0; i < 2; i++) if (sim[i][k]) simulate(n, { i, on: false, thrown: false, vel: new V() }); }

  // ----- every frame, in every state -----
  const head = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fx: 0, fy: 0, fz: -1 }, src = [{ handed: 'left', joints: null }, { handed: 'right', joints: null }];
  const o = { menuOpen: false, holding: [false, false], flickable: [false, false], lit: [false, false], flickAny: false, sigs, wingOK: false, cruise: false, cruiseThrottle: 0, gentle: false, oneHand: false, invertClimb: false };
  const _w = new V(); let wasCruise = false;
  function slowHere(b, p) {
    const Z = b && b.zones; if (!Array.isArray(Z)) return false;
    for (const z of Z) {
      if (!z || !z.slow) continue; if (typeof z.contains === 'function') { if (z.contains(p)) return true; continue; }
      if (z.min && z.max) { if (p.x > z.min.x && p.x < z.max.x && p.y > z.min.y && p.y < z.max.y && p.z > z.min.z && p.z < z.max.z) return true; continue; }
      const c = z.pos || z.center, r = z.radius; if (!c || !r) continue; const dx = p.x - c.x, dy = p.y - (c.y || 0), dz = p.z - c.z; if (dx * dx + dz * dz < r * r && Math.abs(dy) < (z.height || r)) return true;
    }
    return false;
  }
  function always(dt, t) {
    const st = ctx.getState(), P = ctx.sys.powers, playing = st === 'play' || st === 'won', panel = menus.group.visible || way.open || ctx.choice?.group.visible || !!ctx.sys.worldselect?.isOpen?.() || !!ctx.sys.views?.isOpen?.(), lesson = panel || !!ctx.sys.views?.arena?.open;
    const ay = 2 * (camera.quaternion.w * camera.quaternion.y + camera.quaternion.x * camera.quaternion.z);
    _f.set(0, 0, -1).applyQuaternion(camera.quaternion); head.x = camera.position.x; head.y = camera.position.y; head.z = camera.position.z; head.fx = _f.x; head.fy = _f.y; head.fz = _f.z; head.pitch = Math.asin(clamp(_f.y, -1, 1));
    if (Math.abs(_f.y) < 0.96) head.yaw = Math.atan2(-_f.x, -_f.z); else if (engine.bodyYaw === null) head.yaw = ay; // straight up or down: keep the last heading
    o.menuOpen = menus.group.visible || way.open || !!ctx.sys.worldselect?.isOpen?.(); o.gentle = !!settings.gentleHands || (school.active && school.loose); o.oneHand = !!settings.oneHand; o.invertClimb = !!settings.invertClimb;
    o.pinchFirst = settings.playMode === 'toy'; // picking up the toy must never wait
    o.flickAny = settings.playMode === 'hand' || school.wants('flick'); o.wingOK = playing && !panel && !ctx.isPaused(); o.cruise = flight.cruise; o.cruiseThrottle = flight.cruiseThrottle;
    for (let i = 0; i < 2; i++) {
      src[i].joints = hands.jointMap(i); src[i].handed = hands.state[i].handed || (i ? 'right' : 'left');
      let lit = null; try { o.holding[i] = !!P?.holding?.(i); lit = P?.highlighted?.(i); } catch (e) { o.holding[i] = false; }
      o.lit[i] = !!lit; o.flickable[i] = !!(lit && lit.flickable);
    }
    engine.update(hands.shapes, src, head, dt, o);
    // publish
    for (let k = timers.length - 1; k >= 0; k--) { const m = timers[k]; if ((m.t -= dt) <= 0) { timers.splice(k, 1); simulate(m.name, { i: m.i, on: false, vel: m.vel }); } }
    for (let i = 0; i < 2; i++) { const s = hands.state[i], H = engine.h[i], S = sim[i]; if (S.cup) S.cupT += dt; s.cup = H.cup || !!S.cup; s.cupT = H.cup ? H.cupT : S.cup ? S.cupT : 0; s.beam = H.beam || !!S.beam; s.push = H.push || !!S.push; s.wing = H.busy === 'wing'; s.busy = H.busy; if (!s.tracked) { s.fist = !!S.fist; s.point = !!S.beam; } }
    const W = hands.wing, E = engine.wing;
    if (simWing && playing) { W.active = true; W.folded = false; W.hand = 1; const e = Math.min(1, dt * 5), tu = (keys.KeyE || keys.ArrowRight ? 1 : 0) - (keys.KeyQ || keys.ArrowLeft ? 1 : 0), cl = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0); W.turn += (clamp(tu + sim.turn, -1, 1) - W.turn) * e; W.climb += (clamp(cl + sim.climb, -1, 1) - W.climb) * e; W.throttle = keys.KeyS ? 0 : keys.KeyW ? 1 : sim.throttle; }
    else { W.active = E.active; W.folded = E.folded; W.hand = E.hand; W.turn = E.turn; W.climb = E.climb; W.throttle = E.throttle; }
    W.cruise = !!flight.cruise; W.lock = E.lock; hands.boosting = engine.boost || !!sim.boost; hands.shielding = engine.shield || !!sim.shield;
    flight.wing = o.wingOK ? W : null; flight.hold = !!panel;
    const desk = ctx.isDesk() && o.wingOK && !simWing; flight.keyTurn = desk ? (keys.KeyE || keys.ArrowRight ? 1 : 0) - (keys.KeyQ || keys.ArrowLeft ? 1 : 0) : 0; flight.keyClimb = desk ? (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0) : 0;
    if (!!flight.cruise !== wasCruise) { wasCruise = !!flight.cruise; if (wasCruise) sfx('spark', 'select'); bus.emit('cruise', { on: wasCruise }); school.event('cruise', { on: wasCruise }); }
    // slow places (indoors, forest paths) and the ground
    if (playing) { const b = ctx.getBuilt(); camera.getWorldPosition(_w); flight.zoneCap = slowHere(b, _w) ? 1.6 : Infinity; let g = null; if (b && b.groundAt) { try { g = b.groundAt(_w.x, _w.z, _w.y); } catch (e) {} } flight.groundY = Number.isFinite(g) ? g : null; flight.ownsGround = !!(b && b.ownsGround); }
    watch.update(dt, t); showWing(dt);
    if (heart.visible) heart.lookAt(camera.getWorldPosition(_w));
    if (gazeBtn.visible && ((gazeT -= dt) <= 0 || o.menuOpen)) gazeButton(false);
    school.update(dt, t, lesson, playing);
    if (ctx.hud) ctx.hud.slot = panel || st === 'select' ? 'under' : ctx.sys.views?.arena?.open || ctx.sys.views?.toy ? 'high' : 'low';
  }

  on('teach', id => { menus.close(); way.hide(); school.start(id || 'core'); });
  on('toggleCruise', () => { flight.cruiseThrottle = 0.6; flight.cruise = !flight.cruise; bus.emit('toast', flight.cruise ? 'Gliding. Look where you want to go.' : 'Hovering'); });
  on('unlock', d => { refreshSigs(); school.unlocked(d); });
  on('arrived', () => { engine.wingOff(); });
  const HERO_TINT = { zman: 0xffc93c, gloop: 0x7dff5a, kindle: 0xff8a3c, frostbyte: 0x8fe6ff, boing: 0xff6fae, zipp: 0xffe94d, ribbon: 0xff6f9f, chrona: 0x9bb8ff, prism: 0xd8a2ff, verdant: 0x7be07a, fold: 0xffb38a, tinker: 0xff7a6a, starling: 0x7cc8ff };

  return {
    name: 'gestures', TUNING, engine, school, simulate, stats, always,
    gazeTargets() { gazeList.length = 0; if (gazeBtn.visible) gazeList.push(gazeBtn); for (const m of school.gazeTargets) gazeList.push(m); return gazeList.length ? gazeList : NONE; },
    activate(hit) {
      const u = hit && hit.userData; if (!u || u.sys !== 'gestures') return false;
      if (u.gesture === 'menu') { gazeButton(false); bus.emit('menu'); } else if (u.gesture === 'school') { way.hide(); school.start('core'); } else if (u.gesture === 'skip') school.skip(); else if (u.gesture === 'end') school.stop(true);
      return true;
    },
    onHero(id) { refreshSigs(); accent.setHex(HERO_TINT[id] || 0x7cf4ff); watch.halo.material.color.copy(accent); for (const m of [glyph, nRing, cRing, hBack]) m.material.color.copy(accent); const css = '#' + accent.getHexString(); menus.setAccent?.(css); way.setAccent?.(css); },
    onState(s) { if (s !== 'play' && s !== 'won') { engine.wingOff(); simWing = false; if (school.active) school.stop(); } }
  };
}
function canvasTex(THREE, w, draw, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
