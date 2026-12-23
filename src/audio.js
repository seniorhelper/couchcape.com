// Original synthesized sound (no sound files). Layered noise, filters, envelopes and a feedback-delay reverb.
//
// HOW OTHER MODULES USE IT (ctx.SFX is this SFX object):
//   One-shots: ctx.SFX.<name>?.(pos, vol, arg)   pos = world THREE.Vector3 (optional, omit for "in your head")
//     ui:      select, uiHover, tick(pos, vol, ringProgress 0..1), unlock, roll, cheer, container, hurt, ko, spark, bolt
//     fire:    fireCharge(pos, vol, seconds), fireball, explosion(pos, vol, size), boomDistant(pos, vol, size)
//     laser:   laserOn, laserOff, laserZap, sizzle
//     small:   ding, crackle, ignite, fireWhoosh, crack, creak, boom
//     ice:     freeze, iceCrack
//     bodies:  squelch, boing, zip, zap, punch, whoosh(pos, vol, speed 0..1), throw, flick, grab, shield, quake(pos, vol, seconds)
//     world:   carCrunch(pos, vol, force), glass, collapse(pos, vol, size), splash(pos, vol, size), thunder, whale
//   Loops (call with level 0 to stop; key = hand index so two hands work):
//     ctx.SFX.fireLoop(level, pos, key), ctx.SFX.laserLoop(level, pos, key)
//   Positional by name: SFX3D.play(name, pos, vol, arg)   (also ctx.SFX3D once vo.js has loaded)
//   Bus: 'boom' {pos,size} plays the explosion (do not also call explosion); 'unlock' plays the sting;
//        'punch', 'flick', 'quake' play their own light sound. Wind and world ambience are driven by vo.js.
import { bus } from './core.js';

let ctx = null, master = null, sfxBus = null, muffle = null, verbIn = null, ambBus = null;
let white = null, brown = null, crackle = null;
const pool = []; let poolAt = 0, flat = null;
const lastAt = Object.create(null);
const loops = new Map();
const L = { x: 0, y: 0, z: 0 }; // listener position
export const getCtx = () => ctx;
/** where level ambience belongs: AudioNode after which master volume, limiter and space muffling follow (null until sound is on).
 *  Also SFX.ambienceBus and window.__ccAmbience. */
export const getAmbienceBus = () => ambBus;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(() => {}); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 14; comp.ratio.value = 8; comp.attack.value = 0.004; comp.release.value = 0.25; comp.connect(ctx.destination);
    master = gain(0.55, comp);
    muffle = filt('lowpass', 20000, 0.5, master);
    sfxBus = gain(1, muffle);
    ambBus = gain(1, muffle); window.__ccAmbience = ambBus;
    buildReverb(); buildBuffers();
    for (let i = 0; i < 14; i++) pool.push(makeSpot(2.5, 0.6));
  } catch (e) { ctx = null; }
}
function gain(v, dest) { const g = ctx.createGain(); g.gain.value = v; if (dest) g.connect(dest); return g; }
function filt(type, f, q, dest) { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; if (dest) n.connect(dest); return n; }
// Feedback-delay reverb: four damped combs, alternately panned. Cheap, no impulse buffer.
function buildReverb() {
  verbIn = gain(1, null);
  const out = gain(0.32, muffle);
  [0.0297, 0.0371, 0.0459, 0.0533].forEach((time, i) => {
    const d = ctx.createDelay(0.2); d.delayTime.value = time;
    const damp = filt('lowpass', 2600, 0.3, null), fb = gain(0.74, d);
    verbIn.connect(d); d.connect(damp); damp.connect(fb);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = i % 2 ? 0.7 : -0.7; damp.connect(p); p.connect(out); } else damp.connect(out);
  });
}
function buildBuffers() {
  const sr = ctx.sampleRate;
  white = ctx.createBuffer(1, sr * 2, sr); brown = ctx.createBuffer(1, sr * 4, sr); crackle = ctx.createBuffer(1, sr * 3, sr);
  const w = white.getChannelData(0), b = brown.getChannelData(0), c = crackle.getChannelData(0);
  for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
  let y = 0; for (let i = 0; i < b.length; i++) { y = (y + 0.02 * (Math.random() * 2 - 1)) / 1.02; b[i] = y * 3.5; }
  let e = 0; for (let i = 0; i < c.length; i++) { if (Math.random() < 0.0009) e = 0.3 + Math.random() * 0.7; c[i] = e * (Math.random() * 2 - 1); e *= 0.985; }
}
function makePanner(ref, roll) {
  const p = ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = roll; p.maxDistance = 4000; return p;
}
function place(p, pos) {
  if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
}
function makeSpot(ref, roll) { const input = gain(1, null), pan = makePanner(ref, roll); input.connect(pan); pan.connect(sfxBus); input.connect(gain(0.18, verbIn)); return { input, pan }; }
function out(pos) {
  if (!pos) { if (!flat) { flat = gain(1, sfxBus); flat.connect(gain(0.15, verbIn)); } return flat; }
  const s = pool[poolAt = (poolAt + 1) % pool.length]; place(s.pan, pos); return s.input;
}
// true (and remembered) if this name may play now; stops double triggers from an event plus a direct call
function may(name, gap) { if (!ctx) return false; const t = ctx.currentTime, was = lastAt[name]; if (was !== undefined && t - was < gap) return false; lastAt[name] = t; return true; }

// ---------- one-shot building blocks ----------
function env(dest, t, a, peak, dur) {
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + Math.max(0.001, a)); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, a + 0.01)); g.connect(dest); return g;
}
function osc(dest, type, f0, f1, t, dur, vol, a = 0.008) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  o.connect(env(dest, t, a, vol, dur)); o.start(t); o.stop(t + dur + 0.02); return o;
}
function noise(dest, buf, type, f0, f1, q, t, dur, vol, a = 0.008) {
  const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
  const f = filt(type, f0, q, env(dest, t, a, vol, dur)); if (f1 && f1 !== f0) { f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); }
  s.connect(f); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.02); return s;
}
const now = () => ctx.currentTime + 0.002;
const distTo = pos => pos ? Math.hypot(pos.x - L.x, pos.y - L.y, pos.z - L.z) : 0;

function boom(pos, vol, size) {
  const d = distTo(pos), t = now() + Math.min(3.5, d / 343), far = Math.min(1, d / 160), s = Math.max(0.4, Math.min(4, size || 1));
  // booms carry: place them at most 12 m away in the right direction, then filter by the true distance
  let near = pos; if (pos && d > 12) { const k = 12 / d; near = { x: L.x + (pos.x - L.x) * k, y: L.y + (pos.y - L.y) * k, z: L.z + (pos.z - L.z) * k }; }
  const air = filt('lowpass', Math.max(260, 9000 * 30 / (30 + d)), 0.4, out(near)), v = vol * Math.min(1.4, 0.7 + s * 0.25) / (1 + d / 400);
  osc(air, 'sine', 110, 26, t, 0.7 + s * 0.3, 0.9 * v, 0.004);
  noise(air, white, 'lowpass', 5000, 180, 0.6, t, 0.5 + s * 0.25, 0.7 * v * (1 - far * 0.6), 0.004);
  noise(air, brown, 'lowpass', 420, 90, 0.5, t + 0.04, 1.4 + s * 0.8, 0.8 * v, 0.05);
  noise(air, crackle, 'bandpass', 2400, 600, 0.6, t + 0.18, 1.2 + s * 0.6, 0.5 * v * (1 - far) + 0.001, 0.1);
}

const DEF = {
  select(p, v) { if (!may('select', 0.04)) return; const t = now(), o = out(p); osc(o, 'sine', 660, 990, t, 0.09, 0.14 * v); noise(o, white, 'highpass', 5000, 0, 0.7, t, 0.03, 0.05 * v); },
  uiHover(p, v) { if (!may('uiHover', 0.08)) return; osc(out(p), 'sine', 520, 560, now(), 0.05, 0.05 * v); },
  tick(p, v, k = 0) { if (!may('tick', 0.09)) return; const t = now(), o = out(p); osc(o, 'triangle', 700 + 900 * k, 0, t, 0.06, 0.12 * v, 0.002); noise(o, white, 'bandpass', 3000, 0, 4, t, 0.025, 0.08 * v, 0.001); },
  spark(p, v) { if (!may('spark', 0.05)) return; const t = now(), o = out(p); osc(o, 'triangle', 880, 0, t, 0.12, 0.16 * v); osc(o, 'triangle', 1320, 0, t + 0.06, 0.16, 0.13 * v); osc(o, 'sine', 2640, 0, t + 0.06, 0.22, 0.04 * v); },
  bolt(p, v) { if (!may('bolt', 0.06)) return; const t = now(), o = out(p); osc(o, 'sine', 1500, 420, t, 0.24, 0.14 * v); osc(o, 'sawtooth', 750, 210, t, 0.18, 0.04 * v); noise(o, white, 'bandpass', 3200, 900, 1.4, t, 0.2, 0.1 * v); },
  hurt(p, v) { if (!may('hurt', 0.12)) return; const t = now(), o = out(p); osc(o, 'triangle', 240, 110, t, 0.28, 0.16 * v); noise(o, white, 'lowpass', 900, 200, 0.6, t, 0.16, 0.14 * v); },
  ko(p, v) { if (!may('ko', 0.3)) return; const t = now(), o = out(p); [520, 390, 290].forEach((f, i) => osc(o, 'triangle', f, f * 0.8, t + i * 0.16, 0.34, 0.16 * v)); },
  container(p, v) { if (!may('container', 0.2)) return; const t = now(), o = out(p); [523, 659, 784, 1047].forEach((f, i) => { osc(o, 'triangle', f, 0, t + i * 0.1, 0.4, 0.14 * v); osc(o, 'sine', f * 2, 0, t + i * 0.1, 0.3, 0.04 * v); }); },
  unlock(p, v) {
    if (!may('unlock', 0.6)) return; const t = now(), o = out(p);
    osc(o, 'sine', 90, 45, t, 0.6, 0.35 * v); noise(o, white, 'bandpass', 600, 8000, 1.2, t, 0.7, 0.09 * v, 0.55);
    [392, 523, 659, 784, 1047, 1319].forEach((f, i) => { const at = t + 0.55 + i * 0.085; osc(o, 'triangle', f, 0, at, 0.9, 0.11 * v); osc(o, 'sine', f * 2.005, 0, at, 0.7, 0.04 * v); });
    for (const f of [523, 659, 784]) osc(o, 'sawtooth', f, 0, t + 1.1, 1.1, 0.028 * v, 0.08);
  },
  roll(p, v) { if (!may('roll', 0.3)) return; const t = now(), o = out(p); for (let i = 0; i < 9; i++) { const at = t + i * 0.075 + i * i * 0.004; noise(o, white, 'bandpass', 1700 + Math.random() * 900, 0, 6, at, 0.04, 0.3 * v, 0.001); osc(o, 'sine', 320 + Math.random() * 120, 180, at, 0.05, 0.08 * v, 0.001); } },
  cheer(p, v) { if (!may('cheer', 1)) return; const t = now(), o = out(p); for (const f of [900, 1300, 2100]) noise(o, white, 'bandpass', f, f * 1.15, 2.5, t + Math.random() * 0.1, 1.3, 0.09 * v, 0.3); },

  fireCharge(p, v, secs = 1.2) {
    if (!may('fireCharge', 0.25)) return; const t = now(), o = out(p);
    noise(o, brown, 'lowpass', 180, 1400, 0.7, t, secs, 0.4 * v, secs * 0.85); noise(o, white, 'bandpass', 500, 3600, 2, t, secs, 0.12 * v, secs * 0.9);
    noise(o, crackle, 'highpass', 1800, 0, 0.6, t, secs, 0.3 * v, secs * 0.6); osc(o, 'sine', 70, 240, t, secs, 0.14 * v, secs * 0.8);
  },
  fireball(p, v) {
    if (!may('fireball', 0.1)) return; const t = now(), o = out(p);
    noise(o, white, 'bandpass', 300, 2600, 0.8, t, 0.55, 0.32 * v, 0.12); noise(o, brown, 'lowpass', 900, 220, 0.7, t, 0.8, 0.5 * v, 0.04); noise(o, crackle, 'bandpass', 3000, 1200, 0.7, t + 0.05, 0.7, 0.28 * v);
  },
  explosion(p, v, size) { if (may('explosion', 0.07)) boom(p, v, size); },
  boomDistant(p, v, size) { if (!may('boomDistant', 0.15)) return; const t = now() + Math.min(3.5, distTo(p) / 343), o = out(null); osc(o, 'sine', 62, 24, t, 1.6, 0.35 * v, 0.03); noise(o, brown, 'lowpass', 240, 60, 0.5, t, 2.6 + (size || 1) * 0.4, 0.5 * v, 0.12); },
  laserZap(p, v) { if (!may('laserZap', 0.07)) return; const t = now(), o = out(p); osc(o, 'sawtooth', 1800, 240, t, 0.22, 0.09 * v, 0.003); osc(o, 'sawtooth', 1818, 250, t, 0.22, 0.09 * v, 0.003); osc(o, 'sine', 3600, 900, t, 0.12, 0.06 * v, 0.002); },
  sizzle(p, v) { if (!may('sizzle', 0.12)) return; const t = now(), o = out(p); noise(o, white, 'highpass', 4200, 6500, 0.8, t, 0.5, 0.16 * v); noise(o, crackle, 'bandpass', 3400, 0, 1.2, t, 0.6, 0.35 * v); },
  freeze(p, v) {
    if (!may('freeze', 0.12)) return; const t = now(), o = out(p);
    noise(o, white, 'highpass', 2500, 9000, 0.7, t, 0.8, 0.13 * v, 0.15); noise(o, crackle, 'highpass', 3000, 0, 0.6, t, 0.55, 0.45 * v);
    [1568, 2093, 2637, 3136].forEach((f, i) => osc(o, 'sine', f, f * 1.02, t + i * 0.07, 0.7, 0.05 * v, 0.03));
  },
  iceCrack(p, v) { if (!may('iceCrack', 0.08)) return; const t = now(), o = out(p); for (let i = 0; i < 4; i++) noise(o, white, 'bandpass', 2200 + Math.random() * 3000, 0, 5, t + i * 0.035 + Math.random() * 0.02, 0.05, 0.5 * v, 0.001); osc(o, 'triangle', 420, 90, t, 0.16, 0.2 * v, 0.002); },
  squelch(p, v) {
    if (!may('squelch', 0.1)) return; const t = now(), o = out(p);
    noise(o, white, 'bandpass', 1400, 180, 7, t, 0.28, 0.5 * v, 0.02); osc(o, 'sine', 260, 70, t, 0.22, 0.28 * v); osc(o, 'sine', 140, 420, t + 0.12, 0.16, 0.16 * v); noise(o, white, 'bandpass', 350, 1100, 8, t + 0.14, 0.18, 0.3 * v);
  },
  boing(p, v) {
    if (!may('boing', 0.09)) return; const t = now(), o = out(p), a = osc(o, 'sine', 160, 420, t, 0.45, 0.28 * v), lfo = ctx.createOscillator(), d = gain(0, a.frequency);
    lfo.frequency.value = 14; d.gain.setValueAtTime(90, t); d.gain.exponentialRampToValueAtTime(2, t + 0.45); lfo.connect(d); lfo.start(t); lfo.stop(t + 0.47); osc(o, 'triangle', 320, 840, t, 0.2, 0.08 * v);
  },
  zip(p, v) { if (!may('zip', 0.1)) return; const t = now(), o = out(p); noise(o, white, 'bandpass', 500, 7000, 3, t, 0.2, 0.35 * v, 0.02); osc(o, 'sawtooth', 120, 1900, t, 0.18, 0.1 * v); noise(o, crackle, 'highpass', 2500, 0, 0.6, t, 0.35, 0.6 * v); },
  quake(p, v, secs = 2.2) {
    if (!may('quake', 0.9)) return; const t = now(), o = out(null);
    osc(o, 'sine', 48, 30, t, secs, 0.55 * v, 0.1); osc(o, 'sine', 33, 27, t, secs, 0.35 * v, 0.15); noise(o, brown, 'lowpass', 200, 80, 0.8, t, secs, 0.8 * v, 0.12); noise(o, crackle, 'lowpass', 1200, 300, 0.6, t + 0.2, secs, 0.3 * v, 0.2);
  },
  punch(p, v) { if (!may('punch', 0.09)) return; const t = now(), o = out(p); osc(o, 'sine', 180, 48, t, 0.2, 0.55 * v, 0.003); noise(o, white, 'lowpass', 2600, 300, 0.6, t, 0.09, 0.35 * v, 0.002); noise(o, brown, 'lowpass', 500, 0, 0.6, t, 0.22, 0.3 * v); },
  whoosh(p, v, speed = 0.5) { if (!may('whoosh', 0.12)) return; const t = now(), k = Math.max(0, Math.min(1, speed)); noise(out(p), white, 'bandpass', 250 + 300 * k, 900 + 1800 * k, 1.1, t, 0.34 - 0.12 * k, (0.08 + 0.2 * k) * v, 0.09); },
  carCrunch(p, v, force = 1) {
    if (!may('carCrunch', 0.15)) return; const t = now(), o = out(p), k = Math.max(0.3, Math.min(1.5, force));
    osc(o, 'sine', 130, 40, t, 0.35, 0.55 * v * k, 0.003); noise(o, white, 'lowpass', 3800, 500, 0.7, t, 0.3, 0.5 * v * k, 0.002);
    for (const f of [217, 341, 563, 911]) osc(o, 'square', f * (0.95 + Math.random() * 0.1), f * 0.9, t + Math.random() * 0.03, 0.25, 0.04 * v * k, 0.002);
    noise(o, crackle, 'bandpass', 1500, 800, 0.8, t + 0.04, 0.6, 0.6 * v * k); if (k > 0.5) DEF.glass(p, v * 0.8);
  },
  glass(p, v) { if (!may('glass', 0.1)) return; const t = now(), o = out(p); noise(o, white, 'highpass', 5000, 0, 0.7, t, 0.25, 0.22 * v, 0.002); for (let i = 0; i < 9; i++) osc(o, 'sine', 2600 + Math.random() * 4200, 0, t + 0.02 + Math.random() * 0.4, 0.09 + Math.random() * 0.14, 0.05 * v, 0.002); },
  collapse(p, v, size = 1) {
    if (!may('collapse', 0.5)) return; const t = now() + Math.min(2, distTo(p) / 343), o = out(p), dur = 2.4 + Math.min(3, size) * 0.6;
    noise(o, brown, 'lowpass', 520, 80, 0.6, t, dur, 0.9 * v, 0.2); noise(o, crackle, 'bandpass', 900, 250, 0.5, t + 0.1, dur, 0.7 * v, 0.3); osc(o, 'sine', 55, 25, t + 0.3, dur * 0.7, 0.45 * v, 0.15);
    for (let i = 0; i < 7; i++) { const at = t + 0.3 + Math.random() * dur * 0.7; osc(o, 'sine', 90 + Math.random() * 60, 40, at, 0.2, 0.22 * v, 0.003); noise(o, white, 'lowpass', 1400, 300, 0.6, at, 0.15, 0.2 * v); }
  },
  splash(p, v, size = 1) { if (!may('splash', 0.09)) return; const t = now(), o = out(p), s = Math.max(0.5, Math.min(3, size)); noise(o, white, 'bandpass', 2400, 500, 0.6, t, 0.35 + s * 0.2, 0.3 * v, 0.02); noise(o, brown, 'lowpass', 700, 200, 0.6, t, 0.3 + s * 0.2, 0.35 * v); for (let i = 0; i < 5; i++) osc(o, 'sine', 500 + Math.random() * 700, 1400 + Math.random() * 500, t + 0.1 + Math.random() * 0.4, 0.05, 0.05 * v, 0.003); },
  thunder(p, v) { if (!may('thunder', 2)) return; const t = now(), o = out(null); noise(o, white, 'lowpass', 2600, 300, 0.5, t, 0.5, 0.25 * v); noise(o, brown, 'lowpass', 300, 70, 0.5, t + 0.1, 3.8, 0.75 * v, 0.2); noise(o, crackle, 'lowpass', 900, 200, 0.5, t + 0.2, 2.4, 0.35 * v); },
  ding(p, v) { if (!may('ding', 0.08)) return; const t = now(), o = out(p); osc(o, 'sine', 1760, 0, t, 0.9, 0.14 * v, 0.002); osc(o, 'sine', 4858, 0, t, 0.35, 0.04 * v, 0.002); osc(o, 'sine', 1767, 0, t, 0.7, 0.06 * v, 0.002); },
  crackle(p, v) { if (!may('crackle', 0.18)) return; noise(out(p), crackle, 'highpass', 1500, 0, 0.7, now(), 0.35, 0.6 * v, 0.01); },
  creak(p, v) { if (!may('creak', 0.4)) return; const t = now(), o = filt('bandpass', 700, 3, out(p)); osc(o, 'sawtooth', 62, 96, t, 0.55, 0.3 * v, 0.1); osc(o, 'sawtooth', 93, 58, t + 0.4, 0.55, 0.22 * v, 0.1); noise(o, crackle, 'bandpass', 900, 0, 1, t, 0.9, 0.5 * v, 0.2); },
  laserOn(p, v) { if (!may('laserOn', 0.1)) return; const t = now(), o = out(p); osc(o, 'sawtooth', 220, 1600, t, 0.14, 0.09 * v, 0.004); noise(o, white, 'highpass', 4000, 0, 0.7, t, 0.12, 0.08 * v, 0.004); },
  laserOff(p, v) { if (!may('laserOff', 0.1)) return; const t = now(), o = out(p); osc(o, 'sawtooth', 1100, 90, t, 0.2, 0.07 * v, 0.004); },
  grab(p, v) { if (!may('grab', 0.1)) return; const t = now(), o = out(p); osc(o, 'sine', 90, 210, t, 0.25, 0.3 * v); noise(o, white, 'bandpass', 900, 2200, 3, t, 0.18, 0.12 * v, 0.05); },
  shield(p, v) { if (!may('shield', 0.3)) return; const t = now(), o = out(p); for (const f of [330, 333, 495, 662]) osc(o, 'sine', f * 0.5, f, t, 0.9, 0.07 * v, 0.2); noise(o, white, 'bandpass', 1200, 4200, 5, t, 0.7, 0.07 * v, 0.3); },
  whale(p, v) { if (!may('whale', 3)) return; const t = now(), o = out(p); osc(o, 'sine', 110, 260, t, 1.6, 0.16 * v, 0.6); osc(o, 'sine', 220, 150, t + 1.3, 1.8, 0.12 * v, 0.5); osc(o, 'triangle', 330, 210, t + 0.4, 2.2, 0.03 * v, 0.8); }
};

export const SFX = {};
for (const k of Object.keys(DEF)) SFX[k] = (pos, vol = 1, arg) => { if (!ctx) return; try { DEF[k](pos && typeof pos.x === 'number' ? pos : null, typeof vol === 'number' ? vol : 1, arg); } catch (e) { /* sound must never break the game */ } };
const ALIAS = { fire: 'fireball', explode: 'explosion', crunch: 'carCrunch', crash: 'carCrunch', ice: 'iceCrack', slime: 'squelch', splat: 'squelch', bounce: 'boing', thud: 'punch', rumble: 'collapse', beam: 'laserZap', laser: 'laserZap', water: 'splash' };
for (const a in ALIAS) SFX[a] = SFX[ALIAS[a]];
Object.assign(SFX, {
  zap: SFX.laserZap, crack: SFX.glass, ignite: (p, v) => SFX.fireball(p, (v ?? 1) * 0.6), fireWhoosh: SFX.fireball,
  throw: (p, v = 1, speed = 0.7) => SFX.whoosh(p, Math.min(1.4, v), speed), flick: (p, v = 1) => SFX.whoosh(p, v, 1),
  // the 'boom' bus event (which carries the size) is emitted right after this call and wins; this only covers a bare call
  boom: (p, v) => { const at = p && { x: p.x, y: p.y, z: p.z }; setTimeout(() => SFX.explosion(at, v ?? 1, 1.5), 0); }
});

Object.defineProperty(SFX, 'ambienceBus', { get: () => ambBus });

// ---------- loops: each graph is built once and reused ----------
function src(buf, rate) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; if (rate) s.playbackRate.value = rate; s.start(0, Math.random() * 1.5); return s; }
function lfo(rate, depth, param) { const o = ctx.createOscillator(), g = gain(depth, param); o.frequency.value = rate; o.connect(g); o.start(); }
function tone(f, type, dest) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(dest); o.start(); }
const layer = (dest, buf, type, f, q, v, rate) => { const g = gain(v, dest); src(buf, rate).connect(filt(type, f, q, g)); return g; };
const LOOP = {
  fire(o) { const body = gain(1, o); layer(body, brown, 'lowpass', 520, 0.8, 0.9); layer(body, white, 'bandpass', 1900, 0.7, 0.07); lfo(7.3, 0.18, body.gain); lfo(11.7, 0.12, body.gain); layer(o, crackle, 'highpass', 1400, 0.6, 0.55); },
  laser(o) { const lp = filt('lowpass', 2400, 2, gain(0.16, o)); tone(196, 'sawtooth', lp); tone(199.5, 'sawtooth', lp); const hi = gain(0.05, o); tone(1568, 'sine', hi); tone(1573, 'sine', hi); layer(o, white, 'highpass', 5200, 0.8, 0.06); layer(o, crackle, 'bandpass', 4200, 1, 0.22); },
  wind(o, v) { const f = filt('bandpass', 420, 0.6, o); src(white).connect(f); v.filter = f; layer(o, brown, 'lowpass', 260, 0.5, 0.8); },
  forest(o) { const w = layer(o, brown, 'bandpass', 520, 0.5, 0.35); lfo(0.09, 0.14, w.gain); const leaves = layer(o, white, 'highpass', 3800, 0.4, 0.014); lfo(0.13, 0.008, leaves.gain); const stream = layer(o, white, 'bandpass', 1500, 1.4, 0.04); lfo(3.1, 0.012, stream.gain); },
  city(o) { layer(o, brown, 'lowpass', 240, 0.5, 0.55); const tr = layer(o, white, 'bandpass', 700, 0.5, 0.012); lfo(0.07, 0.008, tr.gain); },
  ocean(o) { const swell = layer(o, brown, 'lowpass', 520, 0.5, 0.6); lfo(0.11, 0.35, swell.gain); lfo(0.17, 0.18, swell.gain); const foam = layer(o, white, 'highpass', 2600, 0.4, 0.035); lfo(0.11, 0.028, foam.gain); },
  mountain(o) { const f = filt('bandpass', 600, 1.4, gain(0.14, o)); src(white, 0.8).connect(f); lfo(0.11, 240, f.frequency); layer(o, brown, 'lowpass', 300, 0.5, 0.45); },
  space(o) { const g = gain(0.06, o); tone(55, 'sine', g); tone(55.4, 'sine', g); tone(220.7, 'sine', gain(0.012, o)); }
};
function loop(kind, key, level, pos, dest) {
  if (!ctx) return;
  const id = kind + ':' + key; let v = loops.get(id);
  level = Math.max(0, Math.min(1.5, level || 0));
  if (!v) {
    if (level <= 0.001) return;
    v = { out: gain(0, null), level: -1, pan: null, filter: null, dest: null, on: false, offAt: 0 };
    LOOP[kind](v.out, v);
    if (pos) { v.pan = makePanner(1.2, 0.7); v.pan.connect(dest || sfxBus); v.dest = v.pan; } else v.dest = dest || sfxBus;
    loops.set(id, v);
  }
  if (level > 0.001 && !v.on) { v.out.connect(v.dest); v.on = true; }
  if (pos && v.pan) place(v.pan, pos);
  if (Math.abs(level - v.level) > 0.01 || (level === 0 && v.level !== 0)) {
    v.level = level; v.out.gain.setTargetAtTime(level, ctx.currentTime, 0.09);
    v.offAt = level <= 0.001 ? ctx.currentTime + 1 : 0;
  }
}
SFX.fireLoop = (level, pos, key = 0) => loop('fire', key, (level || 0) * 0.45, pos);
SFX.laserLoop = (level, pos, key = 0) => loop('laser', key, (level || 0) * 0.6, pos);

// ---------- ambience, listener, muffling (driven every frame by vo.js) ----------
let amb = null, muffled = false, birdT = 2, hornT = 9;
const chirpPos = { x: 0, y: 0, z: 0 };
export const SFX3D = {
  play(name, pos, vol = 1, arg) { const f = SFX[name]; if (f) f(pos, vol, arg); },
  listen(camera) {
    if (!ctx) return; const e = camera.matrixWorld.elements, l = ctx.listener;
    L.x = e[12]; L.y = e[13]; L.z = e[14];
    if (l.positionX) {
      l.positionX.value = e[12]; l.positionY.value = e[13]; l.positionZ.value = e[14];
      l.forwardX.value = -e[8]; l.forwardY.value = -e[9]; l.forwardZ.value = -e[10]; l.upX.value = e[4]; l.upY.value = e[5]; l.upZ.value = e[6];
    } else { l.setPosition(e[12], e[13], e[14]); l.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); }
  },
  wind(speed01) {
    if (!ctx) return; const k = muffled ? 0 : Math.max(0, Math.min(1, speed01 || 0));
    loop('wind', 0, k * k * 0.32, null, ambBus);
    const v = loops.get('wind:0'); if (v && v.filter && k > 0) v.filter.frequency.setTargetAtTime(300 + 1100 * k, ctx.currentTime, 0.15);
  },
  ambience(name, level = 0.5) {
    if (!ctx) return;
    if (amb && amb !== name) loop(amb, 'amb', 0, null, ambBus);
    amb = LOOP[name] ? name : null;
    if (amb) loop(amb, 'amb', level, null, ambBus);
  },
  muffled(on) { if (!ctx || on === muffled) return; muffled = on; muffle.frequency.setTargetAtTime(on ? 650 : 20000, ctx.currentTime, 0.25); },
  tick(dt) {
    if (!ctx) return;
    for (const v of loops.values()) if (v.on && v.offAt && ctx.currentTime > v.offAt) { v.out.disconnect(); v.on = false; v.offAt = 0; }
    if (amb === 'forest') {
      birdT -= dt; if (birdT > 0) return; birdT = 1.5 + Math.random() * 5;
      const a = Math.random() * 6.28, t = now(); chirpPos.x = L.x + Math.cos(a) * 6; chirpPos.y = L.y + 2 + Math.random() * 3; chirpPos.z = L.z + Math.sin(a) * 6;
      const o = out(chirpPos), f = 2400 + Math.random() * 1800, n = 2 + (Math.random() * 4 | 0); for (let i = 0; i < n; i++) osc(o, 'sine', f, f * (1.15 + Math.random() * 0.3), t + i * 0.11, 0.08, 0.05, 0.01);
    } else if (amb === 'city') {
      hornT -= dt; if (hornT > 0) return; hornT = 8 + Math.random() * 16; const t = now(), o = out(null);
      if (Math.random() < 0.5) { osc(o, 'square', 392, 0, t, 0.3, 0.008, 0.03); osc(o, 'square', 494, 0, t, 0.3, 0.008, 0.03); } else noise(o, white, 'bandpass', 400, 1200, 1, t, 2.2, 0.03, 1.1);
    }
  }
};

// { silent: true } = seen, not heard (explode({ sound: false }))
bus.on('boom', d => { if (d && d.silent) return; try { SFX.explosion(d && d.pos, 1, d && d.size); } catch (e) { /* ignore */ } });
bus.on('unlock', () => { try { SFX.unlock(); } catch (e) { /* ignore */ } });
bus.on('punch', d => { try { SFX.whoosh(d && d.pos, 0.7, 0.8); } catch (e) { /* ignore */ } });
bus.on('flick', d => { try { SFX.whoosh(d && d.pos, 0.5, 1); } catch (e) { /* ignore */ } });
bus.on('quake', () => { try { SFX.quake(); } catch (e) { /* ignore */ } });
