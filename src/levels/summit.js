// HIGH PEAKS: a real mountain range (eroded heightfield, snow by slope and height, haze that matches the sky), the Old
// Forest at walking pace, and work for a hero: stop an avalanche, bring climbers home, carry a stuck cable car, switch off
// the robot loggers and replant, free a stream. Everything is original and made in code; ./summit/art holds its own baked pictures.
import * as THREE from 'three';
import { FOREST, LAKE, CAMP, HUT, streamX } from './summit/noise.js';
import { makeEnv } from './summit/light.js';
import { makeArt } from './summit/art.js';
import { makeLand } from './summit/terrain.js';
import { makeForest } from './summit/forest.js';
import { dressForest } from './summit/dress.js';
import { makePuffs } from './summit/kit.js';
import { makeSites, CABLE } from './summit/sites.js';
import { makeDeer, makeEagle, makeBirds, makeSong } from './summit/life.js';

let art = null, loading = null;
const getArt = () => art || (art = makeArt());
const load = (renderer) => loading || (loading = getArt().load(renderer));

export const LEVEL = {
  id: 'summit', name: 'High Peaks', sub: 'Real mountains, real forest', hook: 'Stop the avalanche. Save the climbers. Walk the Old Forest.',
  color: '#b7d9ff', sky: 'day', preset: 'summit', open: false, requires: ['metro'], flight: { bounds: 800, minY: 1.2, maxY: 420 },
  /** Optional: call early (after the title screen) so the pictures are ready before the player arrives. */
  preload(renderer) { return load(renderer).catch(() => {}); },
  build(scene, offset, ctx = {}) {
    const U = makeEnv(offset), pic = getArt(), root = new THREE.Group(), bus = ctx.bus, safe = (f) => { try { return f(); } catch (e) { console.warn('summit', e && e.message); } }; root.name = 'summit'; root.position.copy(offset); scene.add(root);
    const land = makeLand(U, pic), forest = makeForest(U, pic, land, [[CABLE.ax, CABLE.az, 13], [CABLE.bx, CABLE.bz, 9]]), puffs = makePuffs(U, pic); root.add(land.root, forest.root, puffs.mesh);
    const goals = [{ id: 'climbers', label: 'Bring the climbers down to camp', done: false }, { id: 'avalanche', label: 'Stop the avalanche', done: false }, { id: 'cablecar', label: 'Carry the stuck cable car to the hut', done: false }, { id: 'forest', label: 'Switch off the loggers and plant six trees', done: false }, { id: 'stream', label: 'Lift the logs out of the forest stream', done: false }];
    const H = { say: (t, w, s) => safe(() => ctx.say && ctx.say(t, w, s)), toast: (t) => safe(() => ctx.toast ? ctx.toast(t) : bus && bus.emit('toast', t)), sfx: (n) => safe(() => ctx.SFX && ctx.SFX[n] && ctx.SFX[n]()), isDone: (id) => { for (const g of goals) if (g.id === id) return g.done; return false; }, done(id) { const g = goals.find(q => q.id === id); if (!g || g.done) return; g.done = true; safe(() => bus && bus.emit('goalDone', { world: 'summit', id })); }, cheer() { sites.cheer(); } };
    const sites = makeSites(ctx, U, pic, land, forest, offset, puffs, H); root.add(sites.root);
    const spotFor = (x, z) => { for (let k = 0; k < 60; k++) { const a = k * 2.4, d = Math.sqrt(k) * 1.6, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (forest.free(X, Z, 1.8)) return new THREE.Vector3(X, land.height(X, Z), Z); } return new THREE.Vector3(x, land.height(x, z), z); };
    const deer = [makeDeer(U, pic, land, forest, true, spotFor(forest.trail(170) + 12, 158)), makeDeer(U, pic, land, forest, false, spotFor(forest.trail(120) + 15, 116))], eagle = makeEagle(U, pic, land), birds = makeBirds(U, land), song = makeSong(ctx.getAudio || (() => audio && audio.getCtx && audio.getCtx())); let audio = null; import('../audio.js').then(m => { audio = m; }).catch(() => {}); root.add(deer[0].mesh, deer[1].mesh, eagle.obj, birds.mesh);
    // close-up pieces beside the trail (kept off the path itself and out from under the trees)
    const place = { stump: [], log_fallen: [], fern: [] }; { let sd = 77; const rr = () => (sd = (sd * 16807) % 2147483647) / 2147483647, put = (k, n, lo, hi, room, f) => { for (let t = 0; place[k].length < n && t < n * 40; t++) { const z = 40 + rr() * 200, side = rr() < 0.5 ? -1 : 1, x = forest.trail(z) + side * (lo + rr() * (hi - lo)); if (Math.hypot(x - FOREST.x, z - FOREST.z) > FOREST.r - 8 || !forest.free(x, z, room) || Math.abs(x - streamX(z)) < 5) continue; place[k].push([x, z, rr() * 6.283, ...f()]); } }; put('stump', 9, 3, 9, 1.2, () => [0.85 + rr() * 0.4, 0.04]); put('log_fallen', 7, 4, 11, 1.6, () => [1 + rr() * 0.5, 0.06]); put('fern', 70, 1.8, 9, 0.5, () => [0.7 + rr() * 0.6, 0.02]); }
    const dress = dressForest(root, forest, land, place);
    // pictures: the baked set, or painted here if they cannot be fetched
    let bake = 0; if (!pic.ready) load(ctx.renderer).catch(e => { console.warn('summit art: painting it here instead', e && e.message); if (!ctx.renderer) { bake = -1; return; } import('./summit/bake.js').then(m => { bake = m; }).catch(() => { bake = -1; }); });
    const W = (x, y, z) => new THREE.Vector3(x + offset.x, y + offset.y, z + offset.z), on = (x, z, h) => W(x, land.height(x, z) + h, z), zone = { name: 'Old Forest', center: W(FOREST.x, land.height(FOREST.x, FOREST.z) + 8, FOREST.z), radius: FOREST.r - 4, slow: true, maxSpeed: 1.8 };
    const p = new THREE.Vector3(), l = new THREE.Vector3(), d = new THREE.Vector3(0, 0, -1), told = { deer: false, eagle: false }; let clock = 0;
    const update = (dt, t, head) => {
      if (!root.visible) return; if (dt > 0.1) dt = 0.1; clock += dt; U.uTime.value = clock; void t;
      if (bake && bake.generate) { const m = bake; bake = 0; safe(() => m.generate(ctx.renderer, U, pic, land, forest)); pic.ready = true; } U.uVeil.value = pic.ready || bake === -1 ? Math.max(0, U.uVeil.value - dt * 1.1) : 1;
      if (ctx.camera) { ctx.camera.getWorldPosition(p); ctx.camera.getWorldDirection(d); } else if (head && head.isVector3) p.copy(head); l.copy(p).sub(offset);
      const tier = ctx.qTier ? ctx.qTier() : 0; land.update(dt, p, offset); forest.update(dt, p, d, tier); puffs.update(); dress.update(l); sites.update(dt, l, d, p); for (let i = 0; i < 2; i++) deer[i].update(dt, l.x, l.y, l.z); eagle.update(dt, l, d, offset);
      const fd = Math.hypot(l.x - FOREST.x, l.z - FOREST.z), g = land.height(l.x, l.z); birds.mesh.visible = fd < 420; song.update(dt, Math.max(0, 1 - Math.max(0, fd - 90) / 90) * Math.max(0, 1 - Math.max(0, l.y - g - 12) / 50), eagle.flown > 0 && eagle.obj.visible);
      if (!told.deer && (deer[0].seen || deer[1].seen)) { told.deer = true; H.say('Shh. A deer. Stay still and it will watch you back.', 'Odessa', 5); } if (!told.eagle && eagle.flown > 1) { told.eagle = true; H.say('A golden eagle! Hold your line and it will fly with you.', 'Odessa', 5); }
      // never sink into the mountain: a soft push up from the ground and the lake
      if (ctx.rig && ctx.rig.position && (!ctx.getState || ctx.getState() === 'play') && (!ctx.getWorld || ctx.getWorld() === 'summit')) { const lo = (fd < FOREST.r ? 1.35 : 1.5) - (l.y - g); if (lo > 0) ctx.rig.position.y += lo > 3 ? lo : lo * Math.min(1, dt * 10); }
    };
    return {
      root, update, arrival: { pos: W(30, 128, 330), look: W(-120, 108, -120) },
      raids: [{ center: on(-36, 236, 4), foes: 5, name: 'The Tin Loggers' }, { center: on(CAMP.x + 30, CAMP.z + 40, 9), foes: 6, name: 'The Frost Drones' }, { center: on(LAKE.x - 20, LAKE.z + 30, 10), foes: 6, name: 'The Ice Miners' }],
      rescues: [on(forest.trail(150), 150, 2.2), on(HUT.x + 9, HUT.z + 9, 2.4), on(CAMP.x + 20, CAMP.z + 4, 2.4)], secrets: [on(forest.trail(74) + 2, 74, 1.8), on(-224, -616, 4), W(620, 96, 400)],
      facts: ['Mountains rise where Earth\'s plates push together, about as fast as your fingernails grow.', 'An avalanche starts when a weak layer of snow under a heavy slab gives way.', 'It gets about six and a half degrees Celsius colder for every kilometre you climb.'], lesson: 'Forests hold the snow, the soil and the streams. Look after them and they look after everyone below.',
      miniBoss: { center: on(-150, -190, 9), name: 'Old Rumble', look: 'A mountain-sized robot of ice and granite, with frost breathing from its joints.' },
      plaques: sites.plaques, targets: sites.targets, grabbables: sites.grabbables, gazeTargets: sites.plaques.slice(), people: sites.people, spots: sites.spots, goals, zones: [zone], deer, eagle, land, forest, sites, art: pic, U,
      groundAt(x, z) { const X = x - offset.x, Z = z - offset.z, g = land.height(X, Z), dx = X - LAKE.x, dz = Z - LAKE.z; return offset.y + (dx * dx + dz * dz < (LAKE.r + 4) ** 2 ? Math.max(g, LAKE.y - 0.25) : g); },
      dispose() { dress.dispose(); sites.dispose(); land.dispose(); forest.dispose(); puffs.dispose(); for (const x of deer) x.dispose(); eagle.dispose(); birds.dispose(); song.dispose(); if (root.parent) root.parent.remove(root); },
    };
  },
};
export default LEVEL;
