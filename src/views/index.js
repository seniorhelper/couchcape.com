// The three ways to be a hero: 'body' (your own arms and suit), 'hand' (your hand is the hero), 'toy' (pinch a little hero and fly it).
// init(ctx) -> { name:'views', ownsAvatar, flatArms, mode, set(mode), cycle(), choose(), castOrigin(i,out), castDir(i,out), handVisible, toy, miniHero(i), handLight(i,hex,k), arena, openArena(), targets, gazeTargets }
import * as THREE from 'three';
import { HeroBody } from './body.js';
import { MiniHero } from './mini.js';
import { HandHeroes } from './handhero.js';
import { SUIT_MELT } from './suitmat.js';
import { FlickArena } from './arena.js';
import { Toy } from './toy.js';
import { Chooser } from './chooser.js';

const MODES = ['body', 'hand', 'toy'], NAMES = { body: 'Full Body: look down, you are the hero', hand: 'Hand Hero: your hand is the hero', toy: 'Pinch Toy: pinch the little hero and fly it' };

export function init(ctx) {
  const { bus, settings, hands, camera, seat, scene, SFX } = ctx, hh = hands.hero, wsys = () => ctx.sys.worldselect;
  let mode = MODES.includes(settings.playMode) ? settings.playMode : 'body', live = '', hero = null, asked = false, askT = -1, wantWorlds = false, warned = false, hushed = false, card0 = false;
  const body = new HeroBody(seat, scene), minis = [new MiniHero(ctx, seat), new MiniHero(ctx, seat)], hand = new HandHeroes(ctx, minis), arena = new FlickArena(ctx, hand), toy = new Toy(ctx, minis[1]), chooser = new Chooser(ctx, minis), _d = new THREE.Vector3(), none = [];
  let eyed = null, eyeT = 0, melt = 0, melting = false;
  const playing = () => { const s = ctx.getState(); return !!hero && (s === 'play' || s === 'won'); };
  const on = (ev, fn) => bus.on(ev, d => { try { fn(d || {}); } catch (e) { console.warn('views ' + ev, e); } });
  const dress = all => { for (const m of all ? minis : [minis[1]]) m.setHero(hero); };

  const warmMini = m => { const R = ctx.renderer; if (!m.hero) return; const v = m.root.visible; m.root.visible = true; R.compile(m.root, camera, scene); m.root.visible = v; };
  /** switch the visible view on or off to match mode + state (cheap when nothing changed) */
  function sync() {
    const want = chooser.open ? 'choose' : playing() ? mode : '';
    if (want === live) return; if (live === 'hand') hand.stop(); if (live === 'toy') toy.stop(); if (live === 'body') body.setVisible(false); if (want !== 'hand') arena.stop(); live = want;
    if (live === 'hand') { dress(true); hand.start(hero); } if (live === 'toy') { dress(false); toy.start(); } if (live === 'body') body.setHero(hero);
    for (const m of minis) m.shadow.visible = m.halo.visible = true; hh.hidden = live === 'hand'; hh.keep = live === 'body';
  }
  function set(m, quiet) { if (!MODES.includes(m)) return; mode = m; settings.playMode = m; ctx.saveSettings(); if (!quiet) bus.emit('toast', NAMES[m]); bus.emit('playMode', { mode: m }); sync(); }
  function closeChooser() { chooser.hide(); sync(); }
  /** the mission card would sit on top of the three cards: tuck it away while you choose (hud.js tucks the hearts bar itself) */
  function hush(q) { const k = ctx.missions && ctx.missions.tracker; if (q) { if (!hushed) card0 = false; if (k && k.visible) { card0 = true; k.visible = false; } } else if (hushed) { if (k && card0) k.visible = true; } hushed = q; }
  function choose() { if (!hero || chooser.open) return; askT = -1; arena.stop(); minis[1].setHero(hero); if (live === 'hand') hand.stop(); if (live === 'toy') toy.stop(); if (live === 'body') body.setVisible(false); live = '-'; chooser.show(mode); sync(); }
  function openArena() { if (!playing()) return; if (chooser.open) chooser.hide(); set('hand', true); sync(); arena.start(); }

  on('pinchEnd', d => { if (toy.held === d.i) toy.release(); });
  on('flick', d => { if (live !== 'hand') return; hand.flick(d.i); arena.flick(d.i, d.dir); });
  on('menu', () => { if (chooser.open) closeChooser(); });
  on('arrived', () => { if (chooser.open) closeChooser(); arena.stop(); toy.fresh = true; body.yaw = null; if (body.cape) body.cape.fresh = true; });
  on('capeColor', d => body.setCape(d.color));
  on('heroLiquid', d => { melting = !!d.on; for (const m of minis) if (m.hero && m.hero.melt) m.hero.melt(melting); });
  // desktop hero select: arrow keys walk the two rows, Enter picks (locked heroes still go through pickHero)
  addEventListener('keydown', e => {
    if (ctx.getState() !== 'select' || !ctx.isDesk() || !ctx.lineup || ctx.menus.group.visible || (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))) return;
    if (e.code === 'Enter') { if (!e.repeat && ctx.lineup.hover) ctx.pickHero(ctx.lineup.hover); } else if (ctx.lineup.step(e.code)) e.preventDefault();
  });
  hh.onCast = i => { if (live === 'hand') hand.cast(i); else if (live === 'toy') toy.cast(); };

  const api = {
    name: 'views', ownsAvatar: true, get flatArms() { return mode === 'body' && !chooser.open; }, get mode() { return mode; }, set, choose, openArena, arena, body, get canChoose() { return !!hero; },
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
    onHero(id) { hero = id; const P = ctx.progress; body.setCape((P && P.capeColor) || null); const was = live; if (was === 'hand') hand.stop(); if (was === 'toy') toy.stop(); live = '-'; if (chooser.open) chooser.hide(); sync(); if (!asked) { asked = true; askT = 1.4; } },
    onState(s) { if (s !== 'play' && s !== 'won') { askT = -1; if (chooser.open) chooser.hide(); arena.stop(); } sync(); },
    always(dt, t) {
      if (ctx.getState() === 'select' && ctx.lineup) { // you are looking at someone: start painting that suit now so the pick is instant
        const h = ctx.lineup.hover; if (h !== eyed) { eyed = h; eyeT = 0.35; } else if (h && eyeT > 0) { if ((eyeT -= dt) <= 0) eyeT = -1; } else if (h && eyeT === -1 && body.warm(h, ctx.renderer, camera, ctx.gfx)) eyeT = 0;
      }
      if (melting || melt > 0.002) { melt += ((melting ? 1 : 0) - melt) * Math.min(1, dt * 5); if (!melting && melt < 0.002) melt = 0; SUIT_MELT.value = melt; }
      if (!hero) return; const busy = ctx.menus.group.visible || ctx.way.open;
      if (askT > 0 && !busy) { // the two little heroes are built one at a time before the cards appear
        const was = askT; askT -= dt; if (was > 0.9 && askT <= 0.9) { minis[1].setHero(hero); warmMini(minis[1]); } if (was > 0.45 && askT <= 0.45) { minis[0].setHero(hero); warmMini(minis[0]); } if (askT <= 0) choose();
      }
      if (chooser.open && chooser.age > 0.05 && minis[0].id !== hero) minis[0].setHero(hero);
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
