// CouchCape people (from the owner's MyLifeVR people kit): procedural poses and animation clips. Every clip writes a full pose (degrees, see Pose in core.js).
// Motion is built from eased keyframes and smooth noise so nothing snaps or loops visibly.
import { B, clamp, lerp, crom } from './core.js';

const TAU = Math.PI * 2;
// smooth 1D noise in -1..1 (sum of incommensurate sines; cheap and allocation free)
export const sn = (t, s = 0) => (Math.sin(t * 1.0 + s * 1.7) * 0.5 + Math.sin(t * 2.13 + s * 3.1) * 0.3 + Math.sin(t * 3.71 + s * 5.3) * 0.2);
const ease = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const env = (t, a, b, c, d) => ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)));   // rise a..b, hold, fall c..d

/* ------------------------------------------------------------------ bases */

/** Relaxed standing: weight on one leg (w = -1 left .. +1 right), slight asymmetry. */
export function standBase(p, t, v, w = 0.6) {
  const d = p.dims;
  p.reset();
  const dx = 0.022 * w;                                  // hips shift over the supporting leg (toward the person's left for w < 0)
  const L = d.thigh + d.shin;
  p.hips(-dx, 0, 0, 1.0 + 0.4 * sn(t * 0.21, v), sn(t * 0.13, v + 2) * 1.5, -2.6 * w);
  // supporting leg straight, the other relaxed with the knee eased and the foot a little forward and out
  const a = Math.atan(dx / L) * 57.3;
  const sup = w < 0 ? 0 : 1, rel = 1 - sup, sw = Math.abs(w);
  // side 0 = left; out angle keeps the feet planted while the hips move
  p.leg(0, 1.0, -a + (rel === 0 ? 2.5 * sw : 0.8), 5 + 4 * v, rel === 0 ? 9 * sw : 1.5, rel === 0 ? 3 : 0);
  p.leg(1, 1.0, a + (rel === 1 ? 2.5 * sw : 0.8), 4 + 3 * v, rel === 1 ? 9 * sw : 1.5, rel === 1 ? 3 : 0);
  if (rel === 0) p.add(B.thighL, 0, -4 * sw); else p.add(B.thighR, 0, -4 * sw);
  p.spine(-1.5 + 0.5 * sn(t * 0.17, v), sn(t * 0.31, v + 5) * 3, 2.2 * w);
  p.head(2 + 1.5 * sn(t * 0.4, v + 1), 5 * sn(t * 0.27, v + 3), -1.8 * w + 1.5 * sn(t * 0.19, v + 4));
  relaxedArms(p, t, v);
}

export function relaxedArms(p, t, v, k = 1) {
  for (let s = 0; s < 2; s++) {
    const n = sn(t * 0.55, v + s * 7);
    p.arm(s, (4 + 3.5 * n) * k, 7 + 1 * s + 1.2 * n, 10, (14 + 4 * n + 3 * s) * k, 25, 6, 4);
    p.hand(s, 0.32 + 0.05 * n, 0.25);
    p.clav(s, -1.5, 1.5);
  }
}

/** Seated on a chair seat 0.45 m high. The person's origin is under the middle of the seat; feet rest on the floor in front. */
export function sitBase(p, t, v, seat = 0.45) {
  const d = p.dims;
  p.reset(); p.ground = 0;
  const hipJ = seat + 0.085 * d.k;                       // height of the hip joints
  p.hips(0, hipJ - d.hipY, 0.02, -4, sn(t * 0.1, v) * 2, 0);
  for (let s = 0; s < 2; s++) p.leg(s, 86, 5 + 2 * s, 6, 84 + 5 * s + 2 * sn(t * 0.07, v + s), 2);
  p.spine(-6 + 2.5 * sn(t * 0.3, v), sn(t * 0.23, v + 2) * 4, 1.5 * sn(t * 0.19, v + 6));
  p.head(6 + 2.5 * sn(t * 0.36, v + 1), 7 * sn(t * 0.24, v + 3), 2 * sn(t * 0.21, v + 4));
  for (let s = 0; s < 2; s++) {                       // hands resting on the thighs
    const c = ((t + v * 11 + s * 8.3) % 16.6) / 16.6, up = env(c, 0.06, 0.13, 0.2, 0.28);
    p.arm(s, 22 + 10 * up, 10 + 2 * up, 14, 58 + 3 * s + 16 * up, 70 - 25 * up, 10, 0);
    p.hand(s, 0.35 - 0.12 * up, 0.3);
    p.clav(s, -1, 2);
  }
}

export function sitFloorBase(p, t, v) {
  const d = p.dims;
  p.reset(); p.ground = 0;
  p.hips(0, 0.10 * d.k - d.hipY + 0.06 * d.k, 0, -10, 0, 0);
  for (let s = 0; s < 2; s++) p.leg(s, 70, 28, 38, 115, 0);          // cross-legged
  p.spine(4, sn(t * 0.08, v) * 2, 0);
  p.head(8 + 2 * sn(t * 0.2, v + 1), 3 * sn(t * 0.07, v + 3), 0);
  p.add(B.head, 1, 6 * sn(t * 0.45, v + 8));
  for (let s = 0; s < 2; s++) { const n = sn(t * 0.6, v + s * 5); p.arm(s, 28 + 3 * n, 16, 12, 60 + 4 * n, 70, 10, 0); p.hand(s, 0.4, 0.3); }
}

export function lieBase(p, t, v) {
  const d = p.dims;
  p.reset(); p.ground = 0;
  // on the back, head toward -Z... the body lies along +Z from the head: origin is under the hips
  p.hips(0, 0.11 * d.k - d.hipY + 0.0, 0, -90, 0, 0);
  for (let s = 0; s < 2; s++) p.leg(s, 4, 4 + 2 * s, 12, 6 + 4 * s, -25);
  p.spine(4, 0, 0);
  p.head(-8, 10 * sn(t * 0.05, v), 6);
  for (let s = 0; s < 2; s++) { p.arm(s, 6, 14, 15, 22, 40, 6, 0); p.hand(s, 0.4, 0.3); }
}

export function crouchBase(p, t, v) {
  const d = p.dims;
  p.reset(); p.ground = 1;
  const hipJ = 0.42 * d.k;
  p.hips(0, hipJ - d.hipY, -0.05, 22, 0, 0);
  for (let s = 0; s < 2; s++) p.legIK(s, hipJ, 0.10 + (s ? -0.06 : 0.04), 0, s ? -10 : 0, 10 + 3 * s, 12);
  // hips pitch forward: compensate the thighs
  p.add(B.thighL, 0, -22); p.add(B.thighR, 0, -22);
  p.spine(18, 0, 0); p.head(-12, 0, 0);
  for (let s = 0; s < 2; s++) { p.arm(s, 40, 8, 20, 45, 60, 10, 0); p.hand(s, 0.4); }
}

export function kneelBase(p, t, v) {
  const d = p.dims;
  p.reset(); p.ground = 1;
  // right knee down, left foot forward (one-knee kneel)
  p.hips(0, -d.hipY + d.shin + 0.06 * d.k, 0, 0, 0, 0);
  p.leg(0, 85, 6, 6, 90, 0);
  p.leg(1, -8, 3, 4, 95, -60);
  p.spine(8, 0, 0); p.head(5, 0, 0);
  p.arm(0, 30, 10, 20, 70, 70, 10, 0); p.arm(1, 10, 8, 12, 20, 30, 5, 0);
  p.hand(0, 0.4); p.hand(1, 0.35);
}

export function leanBase(p, t, v) {
  // leaning back against a wall/counter behind: hips a little forward, shoulders back, one foot crossed
  standBase(p, t, v, 0.3);
  const d = p.dims;
  p.root[2] = 0.08;
  p.add(B.hips, 0, -6);
  p.add(B.thighL, 0, 8); p.add(B.thighR, 0, 4);
  p.leg(0, 10, -6, 10, 6, 0);
  p.spine(-4, 0, 0);
  for (let s = 0; s < 2; s++) { p.arm(s, -6, 10, 15, 30, 40, 10, 0); p.hand(s, 0.35); }
  void d;
}

/* ------------------------------------------------------------------ clips */
// clip(p, t, v, person) ; v = per-person variation offset. once-clips have a duration.

function idle(p, t, v) {
  // weight shift every ~9 s, eased
  const w = lerp(-0.7, 0.7, ease((Math.sin(t * 0.33 + v) + 1) * 0.5 * 1.4 - 0.2));
  standBase(p, t, v, w);
}

function talk(p, t, v) {
  idle(p, t, v);
  // hands come up into a loose gesture space at the waist, moving with the rhythm of speech
  const g1 = sn(t * 1.3, v), g2 = sn(t * 1.1, v + 4), beat = Math.max(0, sn(t * 3.2, v + 9));
  const lift = 0.6 + 0.4 * ease((sn(t * 0.35, v + 2) + 1) * 0.5);
  p.arm(1, 20 + 12 * g1 * lift, 12, 18, 60 + 22 * lift + 8 * beat, 40 + 20 * g2, 8, 0);
  p.arm(0, 14 + 8 * g2 * lift, 10, 15, 45 + 20 * lift - 6 * beat, 45 + 15 * g1, 8, 0);
  p.hand(1, 0.25 + 0.1 * g2, 0.2); p.hand(0, 0.3 + 0.1 * g1, 0.25);
  p.add(B.head, 0, 2.5 * beat);
}

function listen(p, t, v) {
  idle(p, t, v);
  // hands loosely together in front, an occasional slow nod
  for (let s = 0; s < 2; s++) { p.arm(s, 14 + 4 * s, 7, 27, 62 + 7 * s + 1.5 * sn(t * 0.5, v + s), 55, 14, 0); p.hand(s, 0.45, 0.35); }
  const nod = Math.pow(Math.max(0, Math.sin(t * 1.6 + v)), 3) * env((t % 7.3) / 7.3, 0.1, 0.2, 0.45, 0.55);
  p.add(B.head, 0, 7 * nod); p.add(B.neck, 0, 3 * nod);
}

function wave(p, t, v) {
  idle(p, t, v);
  const D = 2.6, k = env(t, 0, 0.45, D - 0.5, D);
  const w = Math.sin((t - 0.35) * 2 * TAU * 0.95) * ease((t - 0.3) / 0.3);
  p.arm(1, lerp(4, 25, k), lerp(7, 70, k), lerp(10, -5, k), lerp(14, 95, k), lerp(25, -10, k), 0, 0);
  p.add(B.foreR, 2, 14 * w * k);
  p.hand(1, lerp(0.32, 0.05, k), lerp(0.25, 0.1, k));
  p.add(B.head, 1, -4 * k); p.add(B.spine, 2, -2 * k);
}
wave.dur = 2.6;

function point(p, t, v) {
  idle(p, t, v);
  const D = 2.4, k = env(t, 0, 0.45, D - 0.55, D);
  p.arm(1, lerp(4, 72, k), lerp(7, 14, k), lerp(10, -5, k), lerp(14, 6, k), lerp(25, 80, k), lerp(6, -8, k), 0);
  p.hand(1, lerp(0.32, 0.12, k), lerp(0.25, 0.1, k));
  p.add(B.head, 1, -6 * k); p.add(B.chest, 1, -6 * k);
}
point.dur = 2.4;

// walk cycle with planted feet (leg IK); the engine moves the person's root at `speed`
function walk(p, t, v, P) {
  const d = p.dims, sp = P ? Math.max(0.3, P._walkSpeed) : 1.2;
  const stepLen = clamp(0.34 + 0.32 * sp, 0.4, 0.85) * d.k;      // one step
  const cyc = 2 * stepLen / sp;                                   // seconds per cycle
  const ph = (t / cyc) % 1;
  p.reset(); p.ground = 0;
  const hip0 = d.hipY - 0.012 * d.k;
  const bob = 0.011 * d.k * Math.cos(ph * 2 * TAU);               // lowest at double support
  const hipJ = hip0 - 0.008 * d.k + bob;
  const sway = 0.018 * d.k * Math.sin(ph * TAU);
  p.hips(sway, hipJ - d.hipY, 0, 3, -5 * Math.sin(ph * TAU), 3 * Math.cos(ph * TAU));
  const L = d.thigh + d.shin;
  for (let s = 0; s < 2; s++) {
    const q = (ph + (s ? 0.5 : 0)) % 1;                          // 0 heel strike .. 0.62 toe off .. 1
    let z, h = 0, toe = 0;
    if (q < 0.62) { const u = q / 0.62; z = stepLen * (0.5 - u); toe = lerp(14, 0, ease(u / 0.25)) - 24 * ease((u - 0.7) / 0.3); h = 0.05 * d.k * ease((u - 0.72) / 0.28); }
    else { const u = (q - 0.62) / 0.38; z = stepLen * (-0.5 + ease(u)); h = 0.055 * d.k * Math.sin(Math.PI * Math.min(1, u * 1.15)) + 0.05 * d.k * (1 - ease(u / 0.3)); toe = lerp(-24, 14, ease(u)) ; }
    const out = (s ? 1 : -1) * Math.atan(sway / L) * 57.3 + 1.5;
    p.legIK(s, hipJ, z + 0.01, h, toe, out, 5);
    p.add(s ? B.thighR : B.thighL, 0, 3);                         // hips are pitched forward 3 degrees
  }
  const sw = Math.sin(ph * TAU);
  p.spine(3, 4 * sw, 0);
  p.head(-1, -2 * sw, 0);
  for (let s = 0; s < 2; s++) {
    const a = (s ? -1 : 1) * sw;                                   // arms swing opposite to the legs
    p.arm(s, 3 + 15 * a * Math.min(1, sp / 1.2), 6, 10, 18 + 12 * Math.max(0, a), 25, 6, 0);
    p.hand(s, 0.35, 0.25);
  }
}

function sitIdle(p, t, v) { sitBase(p, t, v); p.add(B.chest, 0, 1.2 * Math.sin(t * 1.5)); }

function type(p, t, v) {
  sitBase(p, t, v);
  const think = env(((t + v * 9) % 13) / 13, 0.62, 0.68, 0.84, 0.92);          // look up and think, then back to it
  p.spine(2, 0, 0); p.head(14 - 13 * think + 2 * sn(t * 0.4, v), 4 * sn(t * 0.3, v + 1) + 9 * think * (v > 0.5 ? 1 : -1), 3 * think);
  for (let s = 0; s < 2; s++) {
    const tap = Math.max(0, Math.sin(t * (9 + s * 1.7) + v * 3 + s)) * (0.5 + 0.5 * Math.max(0, sn(t * 0.7, v + s)));
    const go = s ? 1 - think : 0.25, row = ((t * 0.23 + v) % 1) - 0.5;
    p.arm(s, 33 + (s ? 1.6 * Math.sin(t * 7.3) * go : 1.5 * sn(t * 0.5, v)), 15, s ? 13 + 9 * row * go : 9, 70 + (s ? 2 * Math.sin(t * 5.9 + 1) * go : 0), 80, -12 + 4 * tap * go, 0);
    p.hand(s, s ? 0.55 : 0.15, s ? 0.5 : 0.15);
  }
}

function workCounter(p, t, v) {
  standBase(p, t, v, 0.3 * sn(t * 0.1, v));
  p.spine(8, 3 * sn(t * 0.5, v), 0); p.head(18, 6 * sn(t * 0.3, v + 1), 0);
  for (let s = 0; s < 2; s++) {
    const m = sn(t * (1.4 + 0.3 * s), v + s * 3);
    p.arm(s, 28 + 8 * m, 12, 30, 72 + 10 * m, 80, 10 * m, 0);
    p.hand(s, 0.45 + 0.15 * m, 0.4);
  }
}

function carry(p, t, v) {
  idle(p, t, v);
  p.spine(-4, 0, 0); p.head(6, 0, 0);
  for (let s = 0; s < 2; s++) { p.arm(s, 22, 14, 0, 82, 10, -10, 0); p.hand(s, 0.55, 0.3); p.clav(s, 2, 3); }
}

function hammer(p, t, v) {
  standBase(p, t, v, 0.2);
  p.spine(14, -6, 0); p.head(24, -5, 0);
  const T = 0.9, ph = (t % T) / T;
  // raise slowly, strike quickly, small rebound
  const up = ph < 0.6 ? ease(ph / 0.6) : 1 - ease((ph - 0.6) / 0.12) + 0.08 * Math.max(0, Math.sin((ph - 0.72) / 0.28 * Math.PI));
  p.arm(1, lerp(32, 70, up), 10, 10, lerp(60, 110, up), 10, lerp(10, -25, up), 0);
  p.hand(1, 0.7, 0.6);
  p.arm(0, 38, 6, 35, 70, 70, 10, 0); p.hand(0, 0.5, 0.5);
}

function lift(p, t, v) {
  const T = 4.2, ph = (t % T) / T, down = env(ph, 0.05, 0.35, 0.6, 0.92);
  standBase(p, t, v, 0);
  const d = p.dims;
  p.ground = 1;
  const hipJ = lerp(d.hipY - 0.01, 0.50 * d.k, down);
  p.hips(0, hipJ - d.hipY, -0.08 * down, 25 * down, 0, 0);
  for (let s = 0; s < 2; s++) { p.legIK(s, hipJ, 0.02 + 0.08 * down, 0, 0, 8, 10); p.add(s ? B.thighR : B.thighL, 0, -25 * down); }
  p.spine(lerp(0, 28, down), 0, 0); p.head(lerp(2, -18, down), 0, 0);
  for (let s = 0; s < 2; s++) { p.arm(s, lerp(20, 30, down), 14, 0, lerp(80, 30, down), 10, -10, 0); p.hand(s, 0.55, 0.3); }
}

function steer(p, t, v) {
  sitBase(p, t, v);
  p.spine(0, 0, 0); p.head(3 + sn(t * 0.2, v), 6 * sn(t * 0.13, v + 2), 0);
  const turn = 6 * sn(t * 0.25, v + 5);
  p.arm(0, 52 + turn * 0.4, 16, 25, 62 - turn * 0.5, 50, 5, 5);
  p.arm(1, 52 - turn * 0.4, 16, 25, 62 + turn * 0.5, 50, 5, 5);
  p.hand(0, 0.7, 0.5); p.hand(1, 0.7, 0.5);
}

function writeBoard(p, t, v) {
  standBase(p, t, v, 0.4);
  p.head(-2 + 2 * sn(t * 0.6, v), -8, 0); p.spine(0, -10, 0);
  const wx = Math.sin(t * 3.1) * 6 + sn(t * 0.4, v) * 8, wy = Math.cos(t * 4.3) * 3;
  p.arm(1, 95 + wy, 20 + wx, 0, 50, 70, 0, 0); p.hand(1, 0.6, 0.6);
  p.arm(0, 6, 6, 30, 30, 40, 6, 0); p.hand(0, 0.4);
}

function raiseHand(p, t, v, P) {
  (P && P._base === 'sit') ? sitBase(p, t, v) : idle(p, t, v);
  const k = ease(t / 0.8), wig = sn(t * 2.4, v) * 9;
  p.arm(1, lerp(20, 160 + wig, k), lerp(8, 12, k), lerp(20, 0, k), lerp(55, 15, k), lerp(70, 30, k), 0, 0);
  p.hand(1, lerp(0.35, 0.1, k), lerp(0.3, 0.1, k));
  p.add(B.spine, 2, -3 * k); p.add(B.head, 0, -4 * k);
}

function cheer(p, t, v) {
  idle(p, t, v);
  const D = 2.4, k = env(t, 0, 0.35, D - 0.6, D), pump = Math.max(0, Math.sin(t * 9)) * ease((t - 0.3) / 0.2) * (1 - ease((t - 1.6) / 0.3));
  for (let s = 0; s < 2; s++) { p.arm(s, lerp(4, 30, k), lerp(7, 150, k) - 8 * pump, 0, lerp(14, 25, k) + 20 * pump, 0, 0, 0); p.hand(s, lerp(0.3, 0.9, k), lerp(0.25, 0.8, k)); p.clav(s, 8 * k, 0); }
  p.add(B.head, 0, -8 * k); p.add(B.chest, 0, -5 * k);
}
cheer.dur = 2.4;

function sleep(p, t, v) {
  lieBase(p, t, v);
  p.add(B.chest, 0, 1.2 * Math.sin(t * 0.9)); p.add(B.head, 1, 0);
}

function crouchWork(p, t, v) {
  crouchBase(p, t, v);
  for (let s = 0; s < 2; s++) { const m = sn(t * (1.1 + s * 0.3), v + s); p.arm(s, 50 + 8 * m, 10, 25, 40 + 10 * m, 70, 15 * m, 0); p.hand(s, 0.5 + 0.2 * m); }
  p.head(-5 + 3 * sn(t * 0.4, v), 5 * sn(t * 0.2, v), 0);
}

function shovel(p, t, v) {
  const T = 2.6, ph = (t % T) / T;
  standBase(p, t, v, 0.4);
  const dig = env(ph, 0.0, 0.3, 0.45, 0.6), lift = env(ph, 0.4, 0.6, 0.8, 1.0);
  p.spine(lerp(8, 30, dig) - 8 * lift, lerp(-10, -25, lift), 0); p.head(lerp(10, 25, dig), 0, 0);
  p.leg(0, 14 * dig, 0, 6, 18 * dig, 0);
  p.arm(1, lerp(20, 45, dig) + 20 * lift, 10, 20, lerp(60, 30, dig), 60, 0, 0);
  p.arm(0, lerp(40, 60, dig) + 10 * lift, 15, 30, lerp(80, 40, dig), 70, 0, 0);
  p.hand(0, 0.7, 0.6); p.hand(1, 0.7, 0.6);
}

function rake(p, t, v) {
  standBase(p, t, v, 0.3);
  const s = Math.sin(t * 2.2);
  p.spine(16 + 4 * s, -8, 0); p.head(18, 0, 0);
  p.arm(1, 30 + 18 * s, 10, 20, 50 - 10 * s, 60, 0, 0); p.arm(0, 55 + 18 * s, 15, 35, 50 - 10 * s, 70, 0, 0);
  p.hand(0, 0.7, 0.6); p.hand(1, 0.7, 0.6);
}

function ride(p, t, v, P) {
  const d = p.dims, saddle = (P && P._opts.saddle) || 1.30;
  p.reset(); p.ground = 0;
  const gait = Math.sin(t * 2 * TAU * 0.9);
  p.hips(0, saddle + 0.04 - d.hipY + 0.012 * gait, 0, -2 + 2 * gait, 0, 0);
  for (let s = 0; s < 2; s++) p.leg(s, 30, 24, 10, 62, 10);
  p.spine(2 - 2 * gait, 0, 0); p.head(4 + gait, 5 * sn(t * 0.1, v), 0);
  for (let s = 0; s < 2; s++) { p.arm(s, 28, 4, 20, 70 + 4 * gait, 60, 10, 0); p.hand(s, 0.7, 0.5); }
}

function float(p, t, v) {
  const d = p.dims;
  p.reset(); p.ground = 0;
  p.hips(0, 0.35 + 0.025 * Math.sin(t * 0.7 + v), 0, 6 + 3 * sn(t * 0.2, v), 8 * sn(t * 0.05, v), 3 * sn(t * 0.09, v));
  // neutral body posture in weightlessness: arms float up, knees and hips flexed
  for (let s = 0; s < 2; s++) {
    const n = sn(t * 0.3, v + s * 3);
    p.arm(s, 30 + 6 * n, 38 + 5 * n, 10, 55 + 8 * n, 40, 10, 0);
    p.hand(s, 0.35, 0.3);
    p.leg(s, 35 + 5 * n, 8, 8, 55 + 6 * n, -15);
  }
  p.spine(8, 0, 0); p.head(-6, 4 * sn(t * 0.1, v), 0);
  void d;
}

function golfPutt(p, t, v) {
  const d = p.dims, D = 4.2;
  p.reset(); p.ground = 1;
  const hipJ = d.hipY - 0.06 * d.k;
  p.hips(0, hipJ - d.hipY, -0.04, 18, 0, 0);
  for (let s = 0; s < 2; s++) { p.legIK(s, hipJ, 0.02, 0, 0, s ? 6 : 6, 6); p.add(s ? B.thighR : B.thighL, 0, -18); }
  p.spine(26, 0, 0); p.head(28, 0, 0);
  // pendulum: back 1.0..1.8 s, through 1.8..2.4, hold, then stand
  const back = ease((t - 0.8) / 0.9) - ease((t - 1.8) / 0.45) * 1.8 + ease((t - 2.25) / 0.2) * 0.8;
  const sw = 12 * back;
  p.arm(0, 25 - sw, 8, 40, 20, 60, 20, 10); p.arm(1, 25 - sw, 8, 40, 20, 60, 20, 10);
  p.add(B.chest, 1, -sw * 0.8);
  p.hand(0, 0.7, 0.6); p.hand(1, 0.7, 0.6);
  const k = 1 - ease((t - (D - 0.8)) / 0.8);
  if (k < 1) { const tmp = p._tmp || (p._tmp = new (p.constructor)()); tmp.dims = d; idle(tmp, t, v); p.mix(tmp, p, k); }
}
golfPutt.dur = 4.2;

function poolShot(p, t, v) {
  const d = p.dims, D = 4.0;
  standBase(p, t, v, 0.5);
  const k = env(t, 0, 0.7, D - 0.7, D);
  p.add(B.hips, 0, 25 * k);
  p.add(B.thighL, 0, -25 * k); p.add(B.thighR, 0, -25 * k);
  p.leg(0, 25 * k, -2, 8, 22 * k, 0);
  p.spine(lerp(0, 45, k), lerp(0, -10, k), 0); p.head(lerp(2, -40, k), 0, 0);
  const stroke = Math.sin(Math.max(0, t - 0.9) * 4.5) * ease((t - 0.9) / 0.3) * (1 - ease((t - 2.4) / 0.2)) - 1.2 * env(t, 2.4, 2.5, 2.9, 3.2);
  p.arm(0, lerp(4, 80, k), lerp(7, 15, k), 10, lerp(14, 15, k), lerp(25, 85, k), lerp(6, -40, k), 0);
  p.arm(1, lerp(4, -5 + 10 * stroke, k), lerp(7, 15, k), 10, lerp(14, 85 - 20 * stroke, k), lerp(25, 20, k), 0, 0);
  p.hand(0, lerp(0.32, 0.2, k), 0.1); p.hand(1, lerp(0.32, 0.6, k), 0.5);
  void d;
}
poolShot.dur = 4.0;

function cookStir(p, t, v) {
  standBase(p, t, v, 0.3);
  p.spine(6, 0, 0); p.head(20, 0, 0);
  const a = t * 2.6;
  p.arm(1, 34 + 5 * Math.sin(a), 14 + 6 * Math.cos(a), 25, 75 + 6 * Math.sin(a), 70, 0, 0); p.hand(1, 0.7, 0.6);
  p.arm(0, 26, 18, 25, 70, 60, 10, 0); p.hand(0, 0.6, 0.5);
}

function read(p, t, v) {
  sitBase(p, t, v);
  p.spine(-2, 0, 0); p.head(18 + sn(t * 0.2, v), 0, 0);
  const turn = env(t % 22, 18, 18.5, 19.3, 19.9);
  p.arm(0, 34, 10, 40, 95, 80, 0, 0); p.arm(1, 34 + 6 * turn, 10 + 6 * turn, 40, 95 - 8 * turn, 80, 0, 0);
  p.hand(0, 0.5, 0.4); p.hand(1, 0.5, 0.4);
}

function phoneCall(p, t, v) {
  idle(p, t, v);
  p.arm(1, 22, 22, 50, 140, 70, 15, 0); p.hand(1, 0.6, 0.5);
  p.head(4 + 2 * sn(t * 0.4, v), 6 * sn(t * 0.15, v), -5);
  p.arm(0, 6, 6, 15, 20 + 25 * Math.max(0, sn(t * 0.2, v + 9)), 30, 5, 0);
}

function nod(p, t, v) { listen(p, t, v); }

export const CLIPS = {
  idle, talk, listen, nod, wave, point, walk, 'sit-idle': sitIdle, type, 'work-counter': workCounter, carry, hammer, lift, steer,
  'write-board': writeBoard, 'raise-hand': raiseHand, cheer, sleep, 'crouch-work': crouchWork, shovel, rake, ride, float,
  'golf-putt': golfPutt, 'pool-shot': poolShot, 'cook-stir': cookStir, read, 'phone-call': phoneCall
};

export const POSES = {
  neutral: (p, t, v) => { p.reset(); relaxedArms(p, 0, 0); },
  stand: (p, t, v) => standBase(p, t, v, 0.5),
  sit: (p, t, v) => sitBase(p, t, v),
  'sit-floor': (p, t, v) => sitFloorBase(p, t, v),
  lie: (p, t, v) => lieBase(p, 0, v),
  lean: (p, t, v) => leanBase(p, t, v),
  crouch: (p, t, v) => crouchBase(p, 0, v),
  kneel: (p, t, v) => kneelBase(p, 0, v)
};
// which base a looping clip implies (for later clips that adapt, e.g. raise-hand)
export const CLIP_BASE = { 'sit-idle': 'sit', type: 'sit', steer: 'sit', read: 'sit', sleep: 'lie', 'crouch-work': 'crouch', ride: 'ride', float: 'float' };
export { crom };
