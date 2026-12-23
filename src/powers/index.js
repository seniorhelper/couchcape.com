// CouchCape powers system (ctx.sys.powers). Turns gestures into powers, owns the highlight, keeps people safe.
//
//   cast(fromHand, origin, dir) -> boolean   primary power (main.js calls it on a plain pinch or click)
//   highlighted(i)   the raw target or grabbable that hand i (0 left, 1 right; anything else = your eyes) is aimed at, or null
//   holding(i)       the grabbable in that hand, or null
//   loadout(heroId)  { primary, charged, stream, beam, special, strength, names, locked:{slot: how to earn it} }
//   has(powerId)     can the current hero use this power right now
//   moves(heroId)    gesture move ids (see MOVES in handschool.js) this hero can do right now, for the Hand Signs cards
//   signatures(heroId)  signature kinds to listen for: 'fire' | 'ice' | 'slime' | 'bounce' | 'zip' | 'strength'
//   icon(powerId)(ctx2d, x, y, size, colour)   canvas icon        shielding   the Knuckle Wall is up
//
// Unlock ids: zman:fire, zman:laser, zman:freeze, zman:zip, zman:bounce, zman:quake, and <hero>:stream, <hero>:special for the others.
// Bus events out: grabbed, setDown, thrown, flicked, deflected, quakeWave { pos, size }, bouncePad { pos }, heroLiquid { on, secs, color }, palmPower { id }.
import * as THREE from 'three';
import { POWERS } from '../powers.js';
import { makeKit, card, icon } from './kit.js';
import { LOADOUTS, UNIVERSAL, ZMAN_EARNED } from './loadouts.js';
import fire from './fire.js'; import laser from './laser.js'; import freeze from './freeze.js'; import slime from './slime.js';
import bounce from './bounce.js'; import zip from './zip.js'; import quake from './quake.js'; import lift from './lift.js';
import punch from './punch.js'; import flick from './flick.js'; import shield from './shield.js'; import shot from './shot.js';

const V3 = THREE.Vector3, MAKE = { fire, laser, freeze, slime, bounce, zip, quake, lift, punch, flick, shield, shot };
const SLOTS = ['charged', 'stream', 'beam'], SIG_POWER = { fire: 'fire', ice: 'freeze', slime: 'slime', bounce: 'bounce', zip: 'zip' }, POWER_SIG = { fire: 'fire', freeze: 'ice', slime: 'slime', bounce: 'bounce', zip: 'zip' };
const SPECIAL_WAIT = { fire: 4, freeze: 5, slime: 6, bounce: 2.2, zip: 0.9, quake: 3 };
const HOW = { fire: 'Fire: save everyone on the burning Big City rooftop', laser: 'Laser: repair the satellite, or clear Prism Falls', freeze: 'Freeze: rescue the climbers on High Peaks', zip: 'Zip: win the light-gate race', bounce: 'Bounce: find five hidden springs', quake: 'Quake: clear Mudlark Hollow' };

export function init(ctx) {
  const K = makeKit(ctx), P = {}, bus = ctx.bus, _a = new V3(), _b = new V3(), _r = new V3();
  for (const id in MAKE) { try { P[id] = MAKE[id](K); P[id].icon = icon(id); } catch (e) { console.warn('power failed to build', id, e); } }
  const allOpen = ['localhost', '127.0.0.1'].includes(location.hostname) && /[?&]allpowers\b/.test(location.search); // testing only
  const mk = (i, slot) => ({ i, slot, origin: new V3(), dir: new V3(0, 0, -1), vel: new V3(), t: 0, active: false, cancel: false, tracked: false, blocked: 0, pid: null });
  const H = [0, 1, 2].map(i => ({ charged: mk(i, 'charged'), stream: mk(i, 'stream'), beam: mk(i, 'beam'), grab: mk(i, 'grab') })), tap = [0, 1, 2].map(i => mk(i, 'primary')), shieldH = mk(1, 'shield');
  let lo = LOADOUTS.ribbon, palm = null, was = true; const wait = { i: 1, until: 0, total: 1 };

  // ---------- unlocks ----------
  const safe = fn => { try { return fn(); } catch (e) { K.warn('unlock lookup', e); return false; } };
  const granted = id => allOpen || !!safe(() => ctx.sys.unlocks?.has?.(id)) || !!safe(() => ctx.sys.progress?.has?.(id)) || (Array.isArray(ctx.progress?.unlocks) && ctx.progress.unlocks.includes(id));
  const zPalm = () => ['fire', 'freeze', 'zip', 'bounce'].filter(p => granted('zman:' + p));
  function slotPower(hero, slot) { // the power in a slot, or null while it is locked
    const L = LOADOUTS[hero]; if (!L) return null;
    if (hero !== 'zman') return (slot === 'stream' || slot === 'special') && !granted(hero + ':' + slot) ? null : L[slot];
    if (slot === 'primary') return 'punch'; const own = p => (granted('zman:' + p) ? p : null);
    if (slot === 'charged') return own('fire') || own('freeze') || own('bounce') || own('zip'); if (slot === 'beam') return own('laser'); if (slot === 'special') return own('quake');
    return palm && own(palm) ? palm : zPalm()[0] || null;
  }
  const lockText = (hero, slot) => (hero === 'zman' ? HOW[slot === 'stream' ? 'fire' : LOADOUTS.zman[slot]] : slot === 'stream' ? 'Second power: keep helping people to earn it' : 'Special power: keep being a hero to earn it');
  function has(pid) { if (UNIVERSAL.includes(pid)) return true; if (K.hero === 'zman') return ZMAN_EARNED.includes(pid) && granted('zman:' + pid); return ['primary', 'charged', 'stream', 'beam', 'special'].some(s => slotPower(K.hero, s) === pid); }
  function swapPalm() { if (K.hero !== 'zman') return; const l = zPalm(); if (l.length < 2) return; palm = l[(l.indexOf(slotPower('zman', 'stream')) + 1) % l.length]; K.toast('Palm power: ' + P[palm].name, 0.1); K.sfx('container', K.camP, 0.7); bus.emit('palmPower', { id: palm }); for (let i = 0; i < 2; i++) K.glow(i, ctx.hands.state[i].pos, K.hex, 1); }

  // ---------- when are powers allowed ----------
  function blocked() { const s = ctx.getState(); return !K.hero || (s !== 'play' && s !== 'won') || (ctx.isPaused && ctx.isPaused()) || ctx.menus.group.visible || ctx.way.open || ctx.way.busy || (ctx.choice && ctx.choice.group.visible) || !!safe(() => ctx.sys.worldselect?.isOpen?.() || ctx.sys.views?.isOpen?.()); }

  // ---------- where a power comes from ----------
  function aim(h) {
    const st = ctx.hands.state[h.i < 2 ? h.i : 1], v = ctx.sys.views; h.tracked = h.i < 2 && !!(st && st.tracked);
    if (h.i < 2 && !h.tracked && ctx.isDesk && ctx.isDesk()) h.tracked = 'desk';
    if (st && st.aim && st.pos) { // published hand state (it also gives a stand-in pose beside the view when a hand is not seen)
      if (h.slot === 'primary' || h.slot === 'beam') h.origin.copy(st.tip); else h.origin.copy(st.pos).addScaledVector(st.aim, h.slot === 'stream' ? 0.05 : 0.09).addScaledVector(st.palm, 0.055);
      h.dir.copy(h.slot === 'stream' ? st.palm : st.aim); if (h.slot === 'stream' && h.dir.dot(K.camD) < 0.2) h.dir.copy(K.camD); if (st.vel) h.vel.copy(st.vel); else h.vel.set(0, 0, 0);
    } else { _r.set(1, 0, 0).applyQuaternion(K.camQ); h.origin.copy(K.camP).addScaledVector(K.camD, 0.45).addScaledVector(_r, h.i === 0 ? -0.2 : 0.2); h.origin.y -= 0.2; h.dir.copy(K.camD); h.vel.set(0, 0, 0); }
    if (h.tracked !== true) { h.dir.copy(K.camP).addScaledVector(K.camD, 40).sub(h.origin); } // meet the middle of the view
    if (v) { // hand hero and toy views move the source to the little hero
      try { if (v.castOrigin) { const r = v.castOrigin(h.i < 2 ? h.i : 1, h.origin); if (r && r.isVector3 && r !== h.origin) h.origin.copy(r); } if (v.castDir) { const r = v.castDir(h.i < 2 ? h.i : 1, h.dir); if (r && r.isVector3 && r !== h.dir) h.dir.copy(r); } } catch (e) { K.warn('views.castOrigin', e); }
    }
    if (h.dir.lengthSq() < 1e-6) h.dir.copy(K.camD); h.dir.normalize(); return h;
  }
  // look at a foe and pinch with a resting hand: the eyes aim
  function eyesHelp(h) { let t = K.highlight(h.i); if (!t || !K.aimable(t)) t = K.pick(K.camP, K.camD, 0.985, 120); if (t && !t.testSphere) h.dir.subVectors(K.mid(t, _a), h.origin).normalize(); else if (h.dir.dot(K.camD) < 0.5) h.dir.copy(K.camD); }

  // ---------- highlight ----------
  const hl = [null, null, null], marks = [0, 1].map(() => { const m = card('target', { depthTest: false, order: 14 }); m.userData = { k: 0, o: null, size: 1, p: new V3() }; K.root.add(m); return m; }); let tickAt = 0;
  K.highlight = i => (i < 2 && hl[i]) || hl[2];
  const sizeOf = o => o.radius ?? (o.obj && o.obj.userData.radius) ?? 0.6, posOf = (o, out) => (o._wp && K.grabs.includes(o) ? out.copy(o._wp) : K.mid(o, out));
  function scan(i, from, dir) { // 12 degree snap cone, nearest first, a little sticky so it does not flicker
    let best = null, bs = 1e9; const old = hl[i], reach = lo.reach || 32;
    const test = (o, p, r, max) => { _a.subVectors(p, from); const al = _a.dot(dir); if (al < 0.05 || al > max + r) return; const off = Math.sqrt(Math.max(0, _a.lengthSq() - al * al)), lim = r * 0.9 + al * 0.2126; if (off > lim) return; let s = al * (0.45 + off / lim); if (o === old) s *= 0.75; if (s < bs) { bs = s; best = o; } };
    for (let n = 0; n < K.grabs.length; n++) { const g = K.grabs[n]; if (K.held[0] === g || K.held[1] === g || K.held[2] === g || K.isPerson(g)) continue; test(g, g._wp, sizeOf(g), reach); }
    const T = ctx.targets(); for (let n = 0; n < T.length; n++) { const t = T[n]; if (!K.aimable(t) || t.noAim) continue; test(t, K.mid(t, _b), t.radius || 1, 90); }
    if (best !== old) { hl[i] = best; if (best && best.flickable === undefined && P.flick && P.flick.can(best)) best.flickable = true; return !!best; } return false;
  }
  function highlight(dt, on) {
    let changed = false; const any = ctx.hands.anyTracked();
    for (let i = 0; i < 2; i++) { const st = ctx.hands.state[i]; if (on && st && st.tracked && st.aim) { if (ctx.sys.views && ctx.sys.views.castOrigin) { const h = aim(tap[i]); changed = scan(i, h.origin, h.dir) || changed; } else changed = scan(i, st.pos, st.aim) || changed; } else hl[i] = null; }
    if (on) { const c = scan(2, K.camP, K.camD); if (!any) changed = c || changed; } else hl[2] = null;
    if (changed && K.time > tickAt) { tickAt = K.time + 0.14; K.sfx('tick', null, 0.35); }
    for (let i = 0; i < 2; i++) { const m = marks[i], u = m.userData, o = any ? hl[i] : i === 1 ? hl[2] : null; if (o && o !== u.o) { u.o = o; u.k *= 0.4; } if (o) posOf(o, u.p); const want = o && !(i === 1 && any && hl[0] === o) ? 1 : 0; u.k += (want - u.k) * Math.min(1, dt * 14); m.visible = u.k > 0.03; if (!m.visible) { u.o = want ? u.o : null; continue; }
      const s = Math.max(sizeOf(u.o || o || tap[0]) * 2.9, u.p.distanceTo(K.camP) * 0.045); u.size += (s - u.size) * Math.min(1, dt * 16); m.position.copy(u.p); m.quaternion.copy(K.camQ); m.scale.setScalar(u.size * (1.25 - 0.25 * u.k)); const q = m.material.uniforms; q.uK.value = u.k * 0.62; q.uT.value = K.time; q.uC.value.copy(K.color); }
  }

  // ---------- slots ----------
  function begin(i, slot) {
    if (blocked()) return; const h = H[i][slot]; if (h.active || K.held[i]) return; const pid = slotPower(K.hero, slot); if (!pid || !P[pid]) { K.toast(lockText(K.hero, slot), 12); return; }
    aim(h); h.t = 0; h.cancel = false; h.blocked = 0; h.pid = pid; h.active = P[pid].start(h) !== false;
  }
  function finish(i, slot, vel, cancel) { const h = H[i][slot]; if (!h.active) return; h.active = false; h.cancel = !!cancel; if (!cancel) aim(h); if (vel) h.vel.copy(vel); if (slot === 'charged' && !cancel) launchDir(h); P[h.pid].stop(h); }
  function launchDir(h) { const t = K.highlight(h.i), s = h.vel.length(); if (h.tracked === true) { _b.copy(K.camD); if (s > 0.5) _b.lerp(_a.copy(h.vel).divideScalar(s), 0.5); h.dir.copy(_b).normalize(); } if (t && K.aimable(t) && !t.testSphere) { _a.subVectors(K.mid(t, _b), h.origin).normalize(); if (_a.dot(h.dir) > 0.8) h.dir.copy(_a); } }
  function special(i, pid, d) { if (blocked() || K.held[i]) return; const h = tap[i]; h.slot = 'special'; aim(h); if (d && d.pos) h.origin.copy(d.pos); if (h.tracked === true) h.dir.copy(K.camD); const ok = P[pid] && P[pid].start(h) !== false; h.slot = 'primary'; if (ok) { wait.i = i; wait.total = SPECIAL_WAIT[pid] || 1; wait.until = K.time + wait.total; } }
  function grab(i) { if (blocked()) return; const h = H[i].grab; aim(h); h.cancel = false; if (P.lift.start(h) !== false) { for (const s of SLOTS) finish(i, s, null, true); } }
  function release(i, vel, cancel) { const h = H[i].grab; if (!K.held[i]) return; aim(h); if (vel) h.vel.copy(vel); h.cancel = !!cancel; P.lift.stop(h); }
  function cancelAll() { for (let i = 0; i < 3; i++) { for (const s of SLOTS) finish(i, s, null, true); if (K.held[i]) release(i, null, true); } if (P.shield) P.shield.stop(shieldH); }
  function resetAll() { cancelAll(); for (const id in P) { try { P[id].reset?.(); } catch (e) { K.warn(id + '.reset', e); } } hl[0] = hl[1] = hl[2] = null; for (const m of marks) { m.visible = false; m.userData.o = null; m.userData.k = 0; } }

  function cast(fromHand, origin, dir) {
    if (blocked()) return false; const i = fromHand === 0 || fromHand === 1 ? fromHand : 2;
    for (let j = 0; j < 3; j++) if (K.held[j]) { if (i === 2) { const g = H[j].grab; aim(g); P.lift.toggle(g); return true; } if (i === j) return true; } // click throws what you carry
    const h = tap[i]; h.slot = 'primary'; h.t = 0; h.cancel = false; aim(h); if (i === 2 && dir) { if (origin && !ctx.hands.state[1].aim) h.origin.copy(origin); } eyesHelp(h); const pid = slotPower(K.hero, 'primary'); if (P[pid]) P[pid].start(h); return true;
  }
  ctx.powers.delegate = (o, d) => cast(undefined, o, d); // hands-free auto-cast uses the real primary too

  // ---------- gestures in ----------
  const on = (ev, fn) => bus.on(ev, d => { try { fn(d || {}); } catch (e) { K.warn('on ' + ev, e); } }), idx = d => (d.i === 0 ? 0 : 1);
  on('cup', d => begin(idx(d), 'charged')); on('cupEnd', d => finish(idx(d), 'charged', d.vel, d.thrown === false));
  on('beam', d => begin(idx(d), 'beam')); on('beamEnd', d => finish(idx(d), 'beam'));
  on('palmPush', d => begin(idx(d), 'stream')); on('palmPushEnd', d => finish(idx(d), 'stream'));
  on('fist', d => grab(idx(d))); on('fistEnd', d => release(idx(d), d.vel, d.lost));
  on('punch', d => { const i = idx(d); if (blocked() || K.held[i]) return; const h = tap[i]; h.slot = 'jab'; aim(h); if (d.pos && h.tracked === true) h.origin.copy(d.pos); if (d.vel && h.tracked === true) { _a.copy(d.vel); if (_a.lengthSq() > 0.04) h.dir.lerp(_a.normalize(), 0.6).normalize(); } const t = K.highlight(i); if (t && K.aimable(t) && !t.testSphere) { _a.subVectors(K.mid(t, _b), h.origin).normalize(); if (_a.dot(h.dir) > 0.75) h.dir.copy(_a); } P.punch.start(h); h.slot = 'primary'; });
  on('flick', d => { const i = idx(d); if (blocked() || K.held[i] || ctx.sys.views?.arena?.open) return; // the finger-fight arena has its own flick
    const h = tap[i]; h.slot = 'jab'; aim(h); if (d.pos && h.tracked === true) h.origin.copy(d.pos); P.flick.start(h); h.slot = 'primary'; });
  on('shield', d => { if (d.on) { if (!blocked()) P.shield.start(shieldH); } else P.shield.stop(shieldH); });
  on('quake', () => { if (blocked()) return; if (LOADOUTS[K.hero].special !== 'quake') { const g = K.ground(K.camP.x, K.camP.z, K.camP.y); if (g !== null && K.camP.y - g < 20) { _a.set(K.camP.x + K.camD.x * 2, g + 0.1, K.camP.z + K.camD.z * 2); K.tryFx('dust', _a, 1); } K.sfx('punch', null, 0.5); return; } if (!slotPower(K.hero, 'special')) { K.toast(lockText(K.hero, 'special'), 12); return; } special(1, 'quake'); });
  on('sig', d => { const i = idx(d); if (d.kind === 'strength') { swapPalm(); return; } const pid = SIG_POWER[d.kind]; if (!pid || blocked()) return; if (K.hero === 'zman' ? granted('zman:' + pid) : LOADOUTS[K.hero].special === pid && slotPower(K.hero, 'special')) special(i, pid, d); else if (K.hero !== 'zman' && LOADOUTS[K.hero].special === pid) K.toast(lockText(K.hero, 'special'), 12); });
  on('unlock', d => { if (typeof d.id === 'string' && d.id.startsWith('zman:') && zPalm().includes(d.id.slice(5))) palm = d.id.slice(5); });
  on('knockout', cancelAll);

  // ---------- desktop: gestures.js simulates most moves (G L N U H P F K I); these are the extras, and stand-ins if it is missing ----------
  const HOLD = { KeyZ: 'charged', KeyN: 'stream', KeyL: 'beam' }, desk = e => ctx.isDesk && ctx.isDesk() && !e.repeat && !e.ctrlKey && !e.metaKey && !(e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName));
  const fling = () => _r.copy(K.camD).multiplyScalar(3);
  addEventListener('keydown', e => {
    if (!desk(e)) return; const c = e.code, solo = !ctx.sys.gestures; if (c === 'KeyY') swapPalm(); else if (c === 'KeyZ' || (solo && HOLD[c])) begin(2, HOLD[c]); if (!solo) return;
    if (c === 'KeyU') { if (K.held[2]) P.lift.toggle(aim(H[2].grab)); else grab(2); } else if (c === 'KeyP') bus.emit('punch', { i: 1 }); else if (c === 'KeyF') bus.emit('flick', { i: 1 }); else if (c === 'KeyK') bus.emit('quake', {}); else if (c === 'KeyH') bus.emit('shield', { on: true }); else if (c === 'KeyI' && lo.special) bus.emit('sig', { i: 1, kind: POWER_SIG[lo.special] || 'strength' });
  });
  addEventListener('keyup', e => { if (HOLD[e.code]) finish(2, HOLD[e.code], fling()); if (e.code === 'KeyH' && !ctx.sys.gestures) bus.emit('shield', { on: false }); });
  addEventListener('blur', () => { for (const s of SLOTS) finish(2, s, null, true); });
  const cv = ctx.renderer.domElement; cv.addEventListener('mousedown', e => { if (e.button === 2 && ctx.isDesk && ctx.isDesk()) begin(2, 'charged'); }); addEventListener('mouseup', e => { if (e.button === 2) finish(2, 'charged', fling()); }); cv.addEventListener('contextmenu', e => { if (ctx.isDesk && ctx.isDesk()) e.preventDefault(); });

  function onHero(id) { if (!LOADOUTS[id]) id = 'ribbon'; resetAll(); K.hero = id; lo = LOADOUTS[id]; K.hex = POWERS[id].color; K.color.setHex(K.hex); K.strength = lo.strength; palm = null; }
  if (ctx.getHero && ctx.getHero()) onHero(ctx.getHero());

  return {
    name: 'powers', kit: K, powers: P, cast, has, onHero, icon, LOADOUTS,
    highlighted: i => K.highlight(i === 0 || i === 1 ? i : 2), holding: i => K.held[i] || null, get shielding() { return P.shield.on; }, get liquid() { return P.slime.liquid; },
    loadout(heroId = K.hero) { const L = LOADOUTS[heroId]; if (!L) return null; const r = { ...L, names: {}, locked: {} }; for (const s of ['primary', 'charged', 'stream', 'beam', 'special']) { const p = slotPower(heroId, s); if (p) r[s] = p; else r.locked[s] = lockText(heroId, s); r.names[s] = P[r[s]] ? P[r[s]].name : r[s]; } return r; },
    signatures(heroId = K.hero) { const L = LOADOUTS[heroId]; if (!L) return []; if (heroId === 'zman') return ['strength', ...ZMAN_EARNED.filter(p => POWER_SIG[p] && granted('zman:' + p)).map(p => POWER_SIG[p])]; return POWER_SIG[L.special] ? [POWER_SIG[L.special]] : []; },
    moves(heroId = K.hero) {
      const L = LOADOUTS[heroId], m = ['watch', 'pinch', 'wing', 'fold', 'heart', 'cruise', 'boost', 'grab', 'punch', 'flick', 'shield']; if (!L) return m;
      if (slotPower(heroId, 'charged')) m.push('cup'); if (slotPower(heroId, 'beam')) m.push('beam'); if (slotPower(heroId, 'stream')) m.push('push');
      const sp = slotPower(heroId, 'special'); if (sp === 'quake') m.push('slam');
      if (heroId === 'zman') { for (const p of ZMAN_EARNED) if (POWER_SIG[p] && granted('zman:' + p)) m.push('sig:' + POWER_SIG[p]); if (zPalm().length > 1) m.push('sig:strength'); } else if (POWER_SIG[sp]) m.push('sig:' + POWER_SIG[sp]);
      return m;
    },
    onState(s) { if (s !== 'play' && s !== 'won') cancelAll(); }, onWorld() { resetAll(); },
    update(dt) {
      K.begin(dt); const go = !blocked(); if (!go && was) cancelAll(); was = go; highlight(dt, go);
      for (let i = 0; i < 3; i++) {
        for (const s of SLOTS) { const h = H[i][s]; if (!h.active) continue; h.t += dt; aim(h); if (i < 2 && !h.tracked) { finish(i, s, null, true); continue; } P[h.pid].hold(dt, h); }
        if (K.held[i]) { const g = H[i].grab; aim(g); g.t += dt; P.lift.hold(dt, g); }
      }
      const T = ctx.targets(); for (const id in P) { try { P[id].update(dt, T); } catch (e) { K.warn(id + '.update', e); } }
      if (wait.until > K.time) { const st = ctx.hands.state[wait.i < 2 ? wait.i : 1]; if (st && st.pos && !H[wait.i].charged.active && !H[wait.i].beam.active) K.dial(wait.i, st.pos, K.hex, 1 - (wait.until - K.time) / wait.total, 0.5); }
      K.end(dt);
    },
    always(dt) { K.always(dt); if (was && blocked()) { was = false; cancelAll(); for (const m of marks) m.visible = false; } }
  };
}
