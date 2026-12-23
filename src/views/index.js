// The three ways to be a hero: 'body' (your own arms and suit), 'hand' (your hand is the hero), 'toy' (pinch a little hero and fly it).
// init(ctx) -> { name:'views', ownsAvatar, flatArms, mode, set(mode), cycle(), choose(), castOrigin(i,out), castDir(i,out), handVisible, toy, miniHero(i), handLight(i,hex,k), arena, openArena(), targets, gazeTargets }
import * as THREE from 'three';
import { HeroBody } from './body.js';
import { MiniHero } from './mini.js';
import { HandHeroes } from './handhero.js';
import { FlickArena } from './arena.js';
import { Toy } from './toy.js';
import { Chooser } from './chooser.js';

const MODES = ['body', 'hand', 'toy'], NAMES = { body: 'Full Body: look down, you are the hero', hand: 'Hand Hero: your hand is the hero', toy: 'Pinch Toy: pinch the little hero and fly it' };

export function init(ctx) {
  const { bus, settings, hands, camera, seat, scene, SFX } = ctx, hh = hands.hero, wsys = () => ctx.sys.worldselect;
  let mode = MODES.includes(settings.playMode) ? settings.playMode : 'body', live = '', hero = null, asked = false, askT = -1, wantWorlds = false, warned = false, hushed = false, hud0 = true, card0 = false;
  const body = new HeroBody(seat, scene), minis = [new MiniHero(ctx, seat), new MiniHero(ctx, seat)], hand = new HandHeroes(ctx, minis), arena = new FlickArena(ctx, hand), toy = new Toy(ctx, minis[1]), chooser = new Chooser(ctx, minis), _d = new THREE.Vector3(), none = [];
  const playing = () => { const s = ctx.getState(); return !!hero && (s === 'play' || s === 'won'); };
  const on = (ev, fn) => bus.on(ev, d => { try { fn(d || {}); } catch (e) { console.warn('views ' + ev, e); } });
  const dress = all => { for (const m of all ? minis : [minis[1]]) m.setHero(hero); };

  /** switch the visible view on or off to match mode + state (cheap when nothing changed) */
  function sync() {
    const want = chooser.open ? 'choose' : playing() ? mode : '';
    if (want === live) return; if (live === 'hand') hand.stop(); if (live === 'toy') toy.stop(); if (live === 'body') body.setVisible(false); if (want !== 'hand') arena.stop(); live = want;
    if (live === 'hand') { dress(true); hand.start(hero); } if (live === 'toy') { dress(false); toy.start(); } if (live === 'body') body.setHero(hero);
    for (const m of minis) m.shadow.visible = m.halo.visible = true; hh.hidden = live === 'hand'; hh.keep = live === 'body';
  }
  function set(m, quiet) { if (!MODES.includes(m)) return; mode = m; settings.playMode = m; ctx.saveSettings(); if (!quiet) bus.emit('toast', NAMES[m]); bus.emit('playMode', { mode: m }); sync(); }
  function closeChooser() { chooser.hide(); sync(); }
  /** the hearts bar, speech card and mission card would sit on top of the three cards: tuck them away while you choose */
  function hush(q) { const h = ctx.hud, k = ctx.missions && ctx.missions.tracker; if (q) { h.quiet = true; if (!hushed) { hud0 = h.mesh.visible; h.mesh.visible = card0 = false; } if (k && k.visible) { card0 = true; k.visible = false; } } else if (hushed) { h.quiet = false; h.mesh.visible = hud0; if (k && card0) k.visible = true; } hushed = q; }
  function choose() { if (!hero || chooser.open) return; askT = -1; arena.stop(); dress(true); if (live === 'hand') hand.stop(); if (live === 'toy') toy.stop(); if (live === 'body') body.setVisible(false); live = '-'; chooser.show(mode); sync(); }
  function openArena() { if (!playing()) return; if (chooser.open) chooser.hide(); set('hand', true); sync(); arena.start(); }

  on('pinchEnd', d => { if (toy.held === d.i) toy.release(); });
  on('flick', d => { if (live !== 'hand') return; hand.flick(d.i); arena.flick(d.i, d.dir); });
  on('menu', () => { if (chooser.open) closeChooser(); });
  on('arrived', () => { if (chooser.open) closeChooser(); arena.stop(); toy.fresh = true; body.yaw = null; if (body.cape) body.cape.fresh = true; });
  hh.onCast = i => { if (live === 'hand') hand.cast(i); else if (live === 'toy') toy.cast(); };

  const api = {
    name: 'views', ownsAvatar: true, get flatArms() { return mode === 'body' && !chooser.open; }, get mode() { return mode; }, set, choose, openArena, arena, body,
    cycle() { if (chooser.open) { chooser.hide(); } set(MODES[(MODES.indexOf(mode) + 1) % 3]); SFX.select(); },
    get handVisible() { return live !== 'hand'; }, get toy() { return live === 'toy' ? toy : null; }, miniHero: i => (live === 'hand' ? minis[i === 0 ? 0 : 1] : live === 'toy' ? minis[1] : null), isOpen: () => chooser.open,
    /** world start point of a power. Writes `out` and returns it, or returns null (out untouched) when the real hand is right */
    castOrigin(i, out) { if (live === 'hand') return hand.origin(i, out); if (live === 'toy') return seat.localToWorld(out.copy(toy.pos).addScaledVector(toy.fwd, 0.1)); return null; },
    castDir(i, out) { if (live === 'toy' && toy.held >= 0) return out.copy(toy.fwd).transformDirection(seat.matrixWorld); if (live === 'toy') return camera.getWorldDirection(out); return null; },
    handLight(i, hex, k) { const sd = hh.sides[i === 0 ? 0 : 1]; if (sd) sd.glow = Math.max(sd.glow, 0.9 + 0.5 * Math.min(1, k)); },
    get targets() { return arena.open ? arena.targets : none; },
    get gazeTargets() { return chooser.open ? chooser.gaze : arena.open ? arena.gaze : none; },
    activate(h, i) {
      const u = h && h.userData.sys === 'views' ? h.userData : null;
      if (u && chooser.open) { if (chooser.age < 0.6) return true; if (u.card) { SFX.unlock?.(); set(u.card); closeChooser(); } else if (u.arena) openArena(); else { SFX.select(); closeChooser(); } return true; }
      if (u && arena.open && arena.activate(h, i)) return true;
      return live === 'toy' && toy.tryGrab(i);
    },
    onHero(id) { hero = id; const was = live; if (was === 'hand') hand.stop(); if (was === 'toy') toy.stop(); live = '-'; if (chooser.open) chooser.hide(); sync(); if (!asked) { asked = true; askT = 1.4; } },
    onState(s) { if (s !== 'play' && s !== 'won') { askT = -1; if (chooser.open) chooser.hide(); arena.stop(); } sync(); },
    always(dt, t) {
      if (!hero) return; const busy = ctx.menus.group.visible || ctx.way.open;
      if (askT > 0 && !busy && (askT -= dt) <= 0) choose();
      if (arena.open) { const w = wsys(); if (w && w.isOpen && w.isOpen()) { if (arena.time < 12) { w.close(); wantWorlds = true; } else arena.stop(); } } // the first world menu waits until you are done here
      if (chooser.open) { const w = wsys(); if (w && w.isOpen && w.isOpen()) { w.close(); wantWorlds = true; } if (chooser.update(dt, t) === 'close') { closeChooser(); if (busy) wantWorlds = false; } }
      hush(chooser.open);
      if (wantWorlds && !arena.open && !chooser.open) { wantWorlds = false; if (playing() && !busy) wsys()?.open?.(); }
      sync(); const show = playing() && !(ctx.choice && ctx.choice.group.visible);
      if (live === 'body') {
        const vis = show && hh.mode !== 'none'; if (body.group.visible !== vis) body.setVisible(vis);
        if (vis) { const b = ctx.getBuilt(); let g = null; if (b && b.groundAt) { camera.getWorldPosition(_d); try { g = b.groundAt(_d.x, _d.z, _d.y); } catch (e) { g = null; } } env.groundY = Number.isFinite(g) ? g : null; env.calm = !!settings.reduceEffects; env.t = t; body.update(dt, env); }
      } else if (live === 'hand') { hand.update(dt, t, show); if (arena.open) arena.update(dt, t); } else if (live === 'toy') toy.update(dt, t, show);
      if (live === 'body' && !warned && hh.mode === 'vr') { warned = true; bus.emit('toast', 'Look down. That suit is you.'); }
    }
  };
  const env = { camera, hands: hh, flight: ctx.flight, calm: false, groundY: null, t: 0 };
  return api;
}
