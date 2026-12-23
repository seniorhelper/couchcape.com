// WORLD "Open Ocean": skim a real-feeling sea, save the crews, calm the storm.
// Layout (local metres, y = 0 is still water, sun ahead at -Z): arrival in the south; trawler, raft and loose freight close by;
// rig east, lighthouse west, whales north; the whirlpool engine and its squall far north.
import * as THREE from 'three';
import { PRESETS } from '../gfx/lighting.js';
import { FlashGuard } from '../photosafe.js';
import { createSea } from './ocean/sea.js';
import * as K from './ocean/kit.js';
import * as PR from './ocean/props.js';
import { modelObject, compact, compactMaterial, painted } from './onedraw.js';
import { Cell } from './chunk.js';
import { settings } from '../core.js';

// Own light mood, used only if the graphics engine does not define one with this name.
if (!PRESETS['ocean-day']) PRESETS['ocean-day'] = {
  sky: 'atmo', pal: { top: 0x1d4f9e, mid: 0x5c97d6, hor: 0xd9d6cc, low: 0x7f9aa8, nadir: 0x1d3a4a, sun: 0xffdca8, fog: 0xbfd0dc, fogSun: 0xffc27a, fogSunAmt: 0.42, haze: 0.5, sunSize: 0.024 },
  sunDir: [-0.34, 0.33, -0.88], sunColor: 0xffe3bd, sunI: 3.2, hemiSky: 0xa9c8ea, hemiGround: 0x2b4a55, hemiI: 0.6,
  fog: { color: 0xbfd0dc, near: 160, far: 3000 }, bg: 0xbfd0dc, tone: THREE.ACESFilmicToneMapping, exposure: 1.0, env: 0.8,
};

const V = K.V;
const FACTS = [
  'Wind makes waves by dragging on the water. The water mostly rolls in circles and stays put: it is the energy that travels across the sea.',
  'Ocean currents are rivers inside the sea. They carry warm and cold water around the whole planet and help set our weather.',
  'Ice floats because water spreads out as it freezes. The same water takes up about nine percent more room, so ice is lighter than the sea around it.',
  'A lighthouse needs only a small lamp. Rings of angled glass, called a Fresnel lens, bend the light into one beam that ships can see from far away.',
];
const TITLES = ['Why waves form', 'Rivers in the sea', 'Why ice floats', 'How a lighthouse works'];

export const LEVEL = {
  id: 'ocean', name: 'Open Ocean', sub: 'Fly low over real water', hook: 'Skim the swell. Save the crew. Calm the storm.', color: '#6fd0e6',
  sky: 'day', preset: 'ocean-day', open: true, requires: [], flight: { bounds: 900, minY: 1.5, maxY: 320 },

  build(scene, offset, ctx = {}) {
    const root = new THREE.Group(); root.name = 'ocean-world'; root.position.copy(offset); scene.add(root);
    const W = (x, y, z) => V(x, y, z).add(offset), low = !!(ctx.qTier && ctx.qTier() > 0), rng = K.mulberry(90125), R = (a, b) => a + (b - a) * rng();
    const sunDir = V().fromArray(PRESETS['ocean-day'].sunDir || [-0.34, 0.33, -0.88]).normalize();
    const AT = { boat: [-58, 78], raft: [96, 66], rig: [285, -150], light: [-270, -95], whirl: [-30, -500], whales: [95, -290], freight: [150, 175] }, ISLE = 34;
    const targets = [], grabbables = [], gazeTargets = [], plaques = [], people = [], fires = [], off = [];
    const goals = [
      { id: 'boat', label: 'Save the trawler crew', done: false }, { id: 'raft', label: 'Build an ice bridge to the life raft', done: false }, { id: 'rig', label: 'Put out the rig fire', done: false },
      { id: 'freight', label: 'Lift 4 lost loads off the shipping lane', done: false }, { id: 'dolphins', label: 'Fly with the dolphins', done: false }, { id: 'whirlpool', label: 'Shut down the whirlpool engine', done: false },
    ];
    const done = K.goalTracker(ctx, 'ocean', goals);

    const sea = createSea({ root, offset, renderer: ctx.renderer, sunDir, island: { x: AT.light[0], z: AT.light[1], r: ISLE }, rig: { x: AT.rig[0], z: AT.rig[1], leg: PR.RIG.leg }, vortex: { x: AT.whirl[0], z: AT.whirl[1] }, low });
    sea.setDayFog(new THREE.Color((PRESETS['ocean-day'].fog || {}).color ?? 0xbfd0dc));
    const H = sea.heightAt, spray = new K.Puffs(root, low ? 90 : 170, { g: 7, color: 0xf2f7f8 }), steam = new K.Puffs(root, 60, { g: -0.5, color: 0xaeb4b6 });
    const splash = (x, y, z, s) => { spray.burst(x, y, z, s, low ? 8 : 15); K.sfx(ctx, 'splash', _s.set(x, y, z).add(offset), Math.min(1, s / 4)); };
    const _s = V(), _w = V(), _cam = V(), _prev = V(), _n = V(), _q = new THREE.Quaternion(), _qy = new THREE.Quaternion(), _up = V(0, 1, 0), _m = new THREE.Matrix4(), _one = V(1, 1, 1);

    /** ride the swell: height from the hull's footprint, tilt from the slope across it */
    const ride = (o, x, z, yaw, len, wid, draft, k, dt) => {
      const c = Math.cos(yaw), s = Math.sin(yaw), a = H(x + s * len, z + c * len), b = H(x - s * len, z - c * len), l = H(x + c * wid, z - s * wid), r = H(x - c * wid, z + s * wid), y = (a + b + l + r) / 4 - draft, f = Math.min(1, dt * k);
      o.position.x = x; o.position.z = z; o.position.y += (y - o.position.y) * f;
      _n.set(-(l - r) / (2 * wid), 0, -(a - b) / (2 * len)); _n.set(_n.x * c + _n.z * s, 1, -_n.x * s + _n.z * c).normalize(); _qy.setFromAxisAngle(_up, yaw); _q.setFromUnitVectors(_up, _n).multiply(_qy); o.quaternion.slerp(_q, f);
    };

    /* ---------------- 1. trawler taking on water: patch the three leaks, then lift her nose to safety ---------------- */
    const boat = PR.trawler(), boatOld = [...boat.children]; root.add(boat); boat.position.set(AT.boat[0], 0, AT.boat[1]);
    const boatState = { sink: 1, yaw: 0.9, leaks: 3, saved: 0 };
    [['m', 48, 0x2f4d3a, 'construction', V(0.9, 0.95, 2.6), 0.4, 'wave'], ['f', 34, 0xa8432f, 'casual-hoodie', V(-1.2, 1.0, 3.3), -0.5, 'wave'], ['m', 26, 0x35506b, 'casual-hoodie', V(1.0, 1.15, -4.2), 2.6, 'wave']].forEach(([sex, age, shirt, outfit, pos, ry, anim], i) => people.push({ h: K.addPerson(boat, { seed: 31 + i * 7, sex, age, shirt, outfit, vest: 0xe2601f, pos, ry, anim }), at: AT.boat, boat: true }));
    const leakSpots = [V(2.62, 0.85, 1.5), V(-2.62, 0.9, -0.8), V(2.3, 1.1, -4.4)];
    const leaks = leakSpots.map(p => { const pos = V(); const t = K.makeTarget(pos, 1.5, (self, kind) => { self.alive = false; boatState.leaks--; splash(self.pos.x - offset.x, self.pos.y - offset.y, self.pos.z - offset.z, 1.2);
      try { ctx.bus && ctx.bus.emit('toast', boatState.leaks ? `Leak sealed. ${boatState.leaks} to go.` : 'Hull sealed! She is rising.'); } catch (e) { /* ui optional */ }
      if (!boatState.leaks) { people.forEach(q => q.boat && q.h.play('cheer')); K.tell(ctx, 'She floats! Thank you, hero. The whole crew is going home tonight.', 'Trawler skipper', 6); done('boat'); } }, { kind: 'leak', local: p }); targets.push(t); return t; });

    /* ---------------- 2. life raft adrift: freeze stepping floes across to the research platform ---------------- */
    const pont = PR.pontoon(), raft = PR.lifeRaft(); root.add(pont, raft); pont.position.set(AT.raft[0] + 13, 0, AT.raft[1]); raft.position.set(AT.raft[0] - 13, 0, AT.raft[1]);
    const iceMat = PR.iceMaterial(), slush = new THREE.MeshStandardMaterial({ color: 0xcfe6ee, transparent: true, opacity: 0.35, roughness: 0.4, depthWrite: false }), floes = [];
    const floePts = []; for (let i = 0; i < 5; i++) { const x = AT.raft[0] - 8.8 + i * 4.2, z = AT.raft[1] + Math.sin(i * 1.7) * 0.7, m = new THREE.Mesh(PR.floeGeo(5 + i, 2.35), slush), c = new Float32Array(m.geometry.attributes.position.count * 3).fill(1); m.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3)); m.scale.setScalar(0.55); m.position.set(x, 0, z); m.name = 'floe'; m.userData.matLocked = true; root.add(m); floePts.push([x, z]);
      const f = { m, x, z, ice: 0, frozen: false, need: 1 }; const t = K.makeTarget(W(x, 0.3, z), 2.3, (self, kind) => { f.need -= kind === 'freeze' ? 1 : 0.34; if (f.need > 0.02) { splash(x, H(x, z), z, 0.7); return; }
        self.alive = false; f.frozen = true; m.material = iceMat; try { ctx.sys && ctx.sys.fx && ctx.sys.fx.frost && ctx.sys.fx.frost(self.pos, 2.4); } catch (e) { /* fx optional */ } K.sfx(ctx, 'ice', self.pos, 0.8); if (floes.every(q => q.frozen)) crossing.on = true; }, { kind: 'water', freezable: true }); f.t = t; targets.push(t); floes.push(f); }
    const crossing = { on: false, u: [0, -1.6], done: false };
    const walkers = [['f', 29, 0x7a3f5e, 'casual-hoodie'], ['m', 52, 0x4a5a34, 'sweater-slacks']].map(([sex, age, shirt, outfit], i) => { const h = K.addPerson(root, { seed: 71 + i * 5, sex, age, shirt, outfit, vest: 0xf0b429, anim: 'wave' }); people.push({ h, at: AT.raft }); return h; });
    const pathX = [AT.raft[0] - 13, ...floePts.map(p => p[0]), AT.raft[0] + 9.6, AT.raft[0] + 12.6], pathZ = [AT.raft[1], ...floePts.map(p => p[1]), AT.raft[1], AT.raft[1]];

    /* ---------------- 3. rig fire ---------------- */
    const rig = PR.oilRig(); rig.position.set(AT.rig[0], 0, AT.rig[1]); root.add(rig);
    const firePts = [V(11, 32.2, 14), V(7, 21, -9), V(18.5, 30, -16), V(-2, 22, -4), V(20, 21, 19)];
    firePts.forEach((p, i) => { const lp = p.clone().add(rig.position), f = K.makeFire(ctx, root, lp, i === 0 ? 5 : 3.4, offset), rec = { f, hp: 1, lp, puff: i * 0.3 };
      const t = K.makeTarget(f.pos.clone().add(V(0, 1.5, 0)), 3.2, (self, kind, info) => { rec.hp -= kind === 'freeze' || kind === 'slime' || kind === 'water' || kind === 'douse' ? 0.5 : kind === 'fire' || kind === 'laser' ? 0.2 : 0.34 * Math.min(2, (info && info.force) || 1); for (let k = 0; k < 4; k++) steam.spawn(lp.x + R(-1, 1), lp.y + 1, lp.z + R(-1, 1), R(-1, 1), R(2, 5), R(-1, 1), R(2, 4), R(1.5, 2.6), 0.55);
        if (rec.hp <= 0) { self.alive = false; rec.hp = 0; K.sfx(ctx, 'steam', self.pos, 0.8); const n = fires.filter(q => q.hp > 0).length; if (n) { try { ctx.bus && ctx.bus.emit('toast', `Fire out. ${n} left.`); } catch (e) { /* ui */ } } else { done('rig'); K.tell(ctx, 'Fire is out! Everyone on the rig is safe. Beautiful work.', 'Rig foreman', 6); rigCrew.forEach(h => h.play('cheer')); } } }, { kind: 'fire', burning: true });
      targets.push(t); rec.t = t; fires.push(rec); });
    const rigCrew = [V(-16, 33.9, 20), V(-18, 33.9, 21.5)].map((p, i) => { const h = K.addPerson(rig, { seed: 91 + i * 3, sex: i ? 'f' : 'm', age: 40, shirt: 0xd9661f, trousers: 0xd9661f, hat: 0xf0c52e, outfit: 'construction', pos: p, ry: 0.4, anim: 'wave' }); people.push({ h, at: AT.rig }); return h; });
    const flare = K.makeFire(ctx, root, V(45.4, 38.4, -16.1).add(rig.position), 2.6, offset);

    /* ---------------- 4. lighthouse, keeper ---------------- */
    const isl = PR.lighthouseIsland(ISLE); isl.group.position.set(AT.light[0], 0, AT.light[1]); root.add(isl.group);
    people.push({ h: K.addPerson(isl.group, { seed: 17, sex: 'm', age: 71, shirt: 0x24384c, trousers: 0x3b3a36, hat: 0x20272e, outfit: 'sweater-slacks', pos: V(2.2, isl.top + 0.27, 7), ry: 0.5, anim: 'wave' }), at: AT.light });

    /* ---------------- 5. whales and dolphins ---------------- */
    const whaleA = PR.whale(), whaleB = whaleA.clone(); root.add(whaleA, whaleB); const wU = whaleA.userData.U; wU.uAmpT.value = 0.1;
    const breach = { t: 4, x: AT.whales[0], z: AT.whales[1], yaw: 0.6, on: false, out: false, down: false }; let blow = 2;
    const DN = 6, pod = PR.dolphinPod(DN), podAt = V(20, 0, 60), dSide = [0, 1.9, -2.1, 3.6, -3.9, 0.8], dBack = [0, 1.6, 2.3, 4.1, 4.6, 6.2], dPh = [0, 0.33, 0.62, 0.15, 0.8, 0.48], dWas = new Uint8Array(DN); root.add(pod); let follow = 0;
    const podPath = new THREE.CatmullRomCurve3([V(20, 0, 110), V(38, 0, 20), V(20, 0, -90), V(60, 0, -200), V(150, 0, -270), V(185, 0, -190), V(130, 0, -60), V(75, 0, 30), V(40, 0, 130)], true); podPath.arcLengthDivisions = 400; const podLen = podPath.getLength(); let podU = 0; const _tan = V();

    /* ---------------- 6. freight that broke loose (grab and throw) ---------------- */
    const moved = new Set(), freight = [], geoms = [0xa8432f, 0x2f5f86, 0x3f7a55, 0xc9a13a].map(PR.containerGeo), dr = PR.drum(0x2f6f9a);
    const placeLoad = (obj, mass, radius, x, z, draft) => { obj.position.set(x, 0, z); root.add(obj); obj.userData.floatY = draft; const it = { obj, mass, radius, x, z, yaw: R(0, 6.28), draft, free: false, still: 0, last: V(x, 0, z), wet: true };
      const g = { obj, mass, radius, onGrab() { it.free = true; it.still = -1.5; }, onThrown() { it.free = true; it.still = 0; }, onImpact() { /* splash is handled below when it meets the sea */ } }; grabbables.push(g); it.g = g; freight.push(it); return it; };
    for (let i = 0; i < 6; i++) placeLoad(geoms[i % 4].clone(), i < 2 ? 1400 : 320, 3.2, AT.freight[0] - 40 + (i % 3) * 21 + R(-5, 5), AT.freight[1] - 22 + (i / 3 | 0) * 24 + R(-5, 5), 0.35);
    for (let i = 0; i < 4; i++) placeLoad(dr.clone(), 28, 0.7, AT.boat[0] + 16 + i * 5, AT.boat[1] + 14 + R(-5, 5), 0.1);

    /* ---------------- 7. whirlpool engine ---------------- */
    const eng = PR.whirlEngine(); eng.group.position.set(AT.whirl[0], -4, AT.whirl[1]); root.add(eng.group);
    const vort = { strength: 1, cores: 3, spin: 1 }; sea.uniforms.uVortex.value.z = 15;
    const coreT = eng.cores.map((m, i) => { const rec = K.makeTarget(V(), 2, self => { self.hp--; m.material.emissiveIntensity = 0.5 + self.hp * 0.35; if (self.hp <= 0) { self.alive = false; m.material.emissive.setHex(0x2a5f78); m.material.emissiveIntensity = 0.6; vort.cores--; K.sfx(ctx, 'powerdown', self.pos, 1); if (vort.cores <= 0) calm(); else try { ctx.bus && ctx.bus.emit('toast', `Drive ${3 - vort.cores} of 3 shut down`); } catch (e) { /* ui */ } } }, { hp: 3, kind: 'core' }); targets.push(rec); return rec; });
    let calmed = false;
    function calm() { if (calmed) return; calmed = true; vort.cores = 0; coreT.forEach((t, i) => { t.alive = false; eng.cores[i].material.emissive.setHex(0x2a5f78); }); done('whirlpool'); K.tell(ctx, 'The engine is winding down. Look: the sea is going flat, and the sky is opening.', 'Odessa', 7); }
    if (ctx.bus && ctx.bus.on) off.push(ctx.bus.on('miniBossWon', () => { try { if (!ctx.getWorld || ctx.getWorld() === 'ocean') calm(); } catch (e) { /* ignore */ } }));

    /* ---------------- detailed models take over from the stand-ins once loaded (a missing model keeps its stand-in) ---------------- */
    let gone = false; off.push(() => { gone = true; }); const clear = list => list.forEach(o => { o.removeFromParent(); o.traverse(m => { if (m.geometry) m.geometry.dispose(); }); }), late = async f => { if (gone) return; try { await f(); } catch (e) { console.warn('ocean model', e && e.message); } };
    (async () => {
      await late(async () => { const S = 1.25, m = await modelObject('fishing_boat', { far: 45, turn: Math.PI, size: S, lift: -0.7 * S }); if (!m || gone) return; clear(boatOld); boat.add(m); // floats at its painted waterline
        const deck = S - 0.7 * S; [[1.0, 5.6], [-1.15, 5.6], [1.25, -2.75]].forEach(([x, z], i) => people[i].h.group.position.set(x, deck, z)); [[2.36, 0.62, 1.5], [-2.36, 0.62, -0.8], [1.98, 0.75, -4.4]].forEach((p, i) => leaks[i].local.set(...p)); });
      await late(async () => { const S = 1.35, m = await modelObject('lighthouse', { far: 90, size: S, lift: isl.top - 0.15, cell: 0.012 }); if (!m || gone) return; clear([isl.tower]); isl.group.add(m); isl.lamp.position.y = isl.top - 0.15 + 17.4 * S; });
      await late(async () => { const S = 1.25; for (const b of buoys) { const m = await modelObject('buoy', { far: 30, size: S, lift: -1.3 * S }); if (!m || gone) return; clear(b.g.children.filter(c => c !== b.p)); b.g.add(m); } });
      await late(async () => { const c = await compact('cargo_container'); if (!c || gone) return; const mat = compactMaterial(c), turn = g => g.clone().rotateY(Math.PI / 2).translate(0, -1.295, 0), hi = turn(c.geo), lo = turn(c.lod(c.geo.boundingSphere.radius * 0.03)); for (const g of [hi, lo]) g.computeBoundingSphere(); // long side along X, origin in the middle, like the stand-in
        freight.slice(0, 6).forEach((f, i) => { const hex = [0x8f3a2a, 0x24506e, 0x2f6446, 0xb0862a][i % 4]; clear([...f.obj.children]); f.obj.add(new Cell(new THREE.Mesh(painted(hi, hex), mat), new THREE.Mesh(painted(lo, hex), mat), 32)); }); });
    })();

    /* ---------------- birds, learning buoys, star seeds ---------------- */
    root.add(PR.gulls(low ? 7 : 14, V(AT.boat[0], 6, AT.boat[1]), 26, sea.uniforms.uTime), PR.gulls(low ? 8 : 16, V(AT.light[0], 20, AT.light[1]), 42, sea.uniforms.uTime));
    const buoyAt = [[28, 176, 0xc9b23a], [-120, 10, 0x9a3a2c], [122, 40, 0xc9b23a], [AT.light[0] + 52, AT.light[1] + 34, 0x9a3a2c]], bA = PR.buoy(0xc9a92f), bB = PR.buoy(0xa23a2c);
    const buoys = buoyAt.map(([x, z], i) => { const g = (i % 2 ? bB : bA).clone(), p = K.makePlaque(TITLES[i], FACTS[i]); p.position.set(0, 5, 0); g.add(p); g.position.set(x, 0, z); root.add(g); plaques.push(p); gazeTargets.push(p); return { g, x, z, p }; });
    const seeds = [W(-58, 12.5, 78), W(96, 9, 66), W(285, 66, -150), W(309, 24, -150), W(-270, 48, -95), W(-306, 4, -60), W(95, 11, -290), W(-30, 30, -500), W(150, 6, 175), W(-160, 3, 210)];
    const secrets = [W(285, 9, -150), W(-296, 7, -128), W(70, 5, -420)];

    /* ---------------- update ---------------- */
    let first = true, wakeT = 0, flashT = 6, flash = 0, flashOn = 0, sprayT = 0, storm = 0, seen = 0;
    const built = {
      root, targets, grabbables, gazeTargets, plaques, goals, facts: FACTS,
      arrival: { pos: W(0, 13, 235), look: W(-14, 9, 60) },
      raids: [{ center: W(-20, 16, 70), name: 'Drift Echoes', foes: 4 }, { center: W(225, 30, -120), name: 'Rig Echoes', foes: 5 }, { center: W(20, 24, -330), name: 'Storm Echoes', foes: 6 }],
      rescues: [W(-40, 5, 96), W(255, 44, -110), W(-246, 16, -70)], secrets,
      lesson: 'You calmed a storm without hurting anyone in it. Waves are energy on the move, and so is kindness.',
      miniBoss: { center: W(-30, 15, -470), name: 'Maelstrom', look: W(-30, 15, -500) },
      people: people.map(q => q.h.group), 
      spots: { boat: W(AT.boat[0], 3, AT.boat[1]), rig: W(AT.rig[0], 34, AT.rig[1]), whirlpool: W(AT.whirl[0], 8, AT.whirl[1]), lighthouse: W(AT.light[0], 30, AT.light[1]), whales: W(AT.whales[0], 4, AT.whales[1]), raft: W(AT.raft[0], 2, AT.raft[1]), freight: W(AT.freight[0], 2, AT.freight[1]), dolphins: podAt, seeds },
      groundAt(x, z) { return offset.y + H(x - offset.x, z - offset.z); }, sea,
      update(dt, t) {
        dt = Math.min(dt, 0.05); const cam = ctx.camera; if (cam) cam.getWorldPosition(_cam); _cam.sub(offset); if (first) { _prev.copy(_cam); }
        const spd = dt > 0 ? Math.min(60, _prev.distanceTo(_cam) / dt) : 0, dxw = _cam.x - AT.whirl[0], dzw = _cam.z - AT.whirl[1], dw = Math.hypot(dxw, dzw);
        // weather: the squall waits far off, builds as you near it, and clears for good once the engine stops
        storm += ((calmed ? 0 : 0.5 + 0.5 * (1 - K.sstep(180, 460, dw))) - storm) * Math.min(1, dt * (first ? 100 : calmed ? 0.16 : 0.5)); sea.storm = storm;
        flashT -= dt; if (flashT <= 0) { flashT = 5 + Math.random() * 6; flashOn = storm > 0.3 && !settings.reduceEffects ? FlashGuard.request(0.3) / 0.35 : 0; seen = 0; } if (flashOn > 0) { seen += dt; flash = flashOn * (seen < 0.16 ? seen / 0.16 : Math.exp(-(seen - 0.16) * 3.2)); if (seen > 1.8) { flashOn = 0; flash = 0; } } sea.flash = flash;
        sea.update(dt, t, _cam, root.visible && scene.fog && scene.fog.isFog ? scene.fog : null);
        if (ctx.flight && root.visible && (!ctx.getWorld || ctx.getWorld() === 'ocean')) ctx.flight.minY = offset.y + Math.max(1.5, sea.ampAt(_cam.x, _cam.z) * 1.15 + 0.55); // never dunk the seat in a crest
        spray.update(dt); steam.update(dt); spray.U.uLit.value = steam.U.uLit.value = 1 - 0.45 * storm * (1 - K.sstep(150, 420, dw));

        // skimming: a wake line and spray off the crests
        const h = _cam.y - H(_cam.x, _cam.z); if (h < 3.4 && spd > 2) { const k = 1 - h / 3.4; wakeT -= dt * spd; if (wakeT <= 0) { wakeT = 1.5; sea.wakeAt(_cam.x, _cam.z, 0.55 + k * 0.5); } sprayT -= dt; if (sprayT <= 0) { sprayT = low ? 0.09 : 0.045; const vx = (_cam.x - _prev.x) / dt, vz = (_cam.z - _prev.z) / dt, l = Math.hypot(vx, vz) || 1, s = Math.random() < 0.5 ? -1 : 1, x = _cam.x + vx / l * 1.2 - vz / l * s * 1.1, z = _cam.z + vz / l * 1.2 + vx / l * s * 1.1; spray.spawn(x, H(x, z), z, vx * 0.45 - vz / l * s * 2.2, 1.6 + k * 2.4 * Math.random(), vz * 0.45 + vx / l * s * 2.2, 0.3 + k * 0.5, 0.75, 0.35 + 0.25 * k); } }
        _prev.copy(_cam);

        // trawler
        boatState.sink += ((boatState.leaks > 0 ? 0.35 + boatState.leaks * 0.2 : 0) - boatState.sink) * Math.min(1, dt * 0.35); ride(boat, AT.boat[0], AT.boat[1], boatState.yaw, 6, 2, boatState.sink * 0.5, first ? 99 : 2.2, dt); if (boatState.sink > 0.02) boat.rotateZ(boatState.sink * 0.1 * dt * 2.2).rotateX(-boatState.sink * 0.06 * dt * 2.2);
        boat.updateMatrixWorld(); for (let i = 0; i < 3; i++) { const l = leaks[i]; l.pos.copy(l.local).applyMatrix4(boat.matrixWorld); if (l.alive && Math.random() < dt * 9) { _w.copy(l.pos).sub(offset); spray.spawn(_w.x, _w.y, _w.z, (l.local.x > 0 ? 1 : -1) * 2.4 * Math.cos(boatState.yaw), 2.6, -(l.local.x > 0 ? 1 : -1) * 2.4 * Math.sin(boatState.yaw), 0.55, 0.8, 0.7); } }

        // raft, floes, crossing
        ride(pont, AT.raft[0] + 13, AT.raft[1], 0, 3.5, 2.6, 0, first ? 99 : 2, dt); ride(raft, AT.raft[0] - 13, AT.raft[1], t * 0.03, 1.2, 1.2, 0.1, first ? 99 : 4, dt);
        for (let i = 0; i < 5; i++) { const f = floes[i]; f.ice += ((f.frozen ? 1 : 0) - f.ice) * Math.min(1, dt * 3); ride(f.m, f.x, f.z, i, 1.6, 1.6, f.frozen ? -0.05 : 0.3, first ? 99 : 3, dt); f.m.scale.setScalar(0.55 + 0.45 * f.ice); f.t.pos.y = f.m.position.y + offset.y + 0.3; }
        for (let i = 0; i < 2; i++) { const w = walkers[i].group; if (crossing.on && crossing.u[i] < pathX.length - 1.01 - i * 0.55) { crossing.u[i] += dt * 0.42; if (walkers[i].anim !== 'walk' && crossing.u[i] > 0) walkers[i].play('walk'); } else if (crossing.on && walkers[i].anim === 'walk') { walkers[i].play('cheer'); if (i === 1 && !crossing.done) { crossing.done = true; K.tell(ctx, 'We walked on the sea! Ice floats, and so do we. Thank you!', 'Marine scientist', 6); done('raft'); } }
          const u = Math.max(0, crossing.u[i]), k = Math.min(pathX.length - 2, Math.floor(u)), f = u - k, x = K.lerp(pathX[k], pathX[k + 1], f) + (u === 0 ? (i ? 0.5 : -0.45) : 0), z = K.lerp(pathZ[k], pathZ[k + 1], f) + (u === 0 ? 0.55 : 0), base = u < 0.55 ? raft.position.y + 0.18 : u > pathX.length - 2.4 ? pont.position.y + 0.78 : H(x, z) + 0.36; w.position.set(x, w.position.y + (base - w.position.y) * Math.min(1, dt * (first ? 99 : 7)), z); w.rotation.y = crossing.on && walkers[i].anim === 'walk' ? Math.PI / 2 : 0.5 + i * 0.4; }

        // rig fire: burns, smokes, shrinks as you fight it
        const rd = Math.hypot(_cam.x - AT.rig[0], _cam.z - AT.rig[1]); for (let i = 0; i < fires.length; i++) { const r = fires[i]; if (r.f.power > 0.01 || r.hp > 0) r.f.power = r.f.power + (r.hp - r.f.power) * Math.min(1, dt * 2.5); r.f.update(t); if (r.hp > 0 && r.hp < 1) r.hp = Math.min(1, r.hp + dt * 0.012); r.puff -= dt; if (r.hp > 0 && r.puff <= 0) { r.puff = low ? 1.3 : 0.75; if (i < 3) steam.spawn(r.lp.x, r.lp.y + 5, r.lp.z, 2.5 + Math.random(), 5, 1, 13, 5.5, 0.4 * r.hp, 0.1); } } flare.update(t);

        // lighthouse: two slow beams, brighter as the sky darkens
        isl.lamp.rotation.y = t * 0.5; isl.beam.uniforms.uA.value = 0.03 + 0.12 * (sea.closeness || 0);

        // whale A breaches in a slow arc; whale B cruises and blows
        breach.t -= dt; if (!breach.on && breach.t <= 0) { breach.on = true; breach.out = breach.down = false; breach.u = 0; breach.yaw = Math.random() * 6.28; breach.x = AT.whales[0] + (Math.random() - 0.5) * 60; breach.z = AT.whales[1] + (Math.random() - 0.5) * 60; }
        if (breach.on) { breach.u += dt / 4.4; const u = breach.u, y = -11 + 17.5 * Math.sin(Math.min(1, u) * Math.PI), p = K.lerp(1.25, -0.75, K.sstep(0.2, 0.95, u)), f = (u - 0.5) * 15; whaleA.visible = true; whaleA.position.set(breach.x + Math.sin(breach.yaw) * f, y, breach.z + Math.cos(breach.yaw) * f); whaleA.rotation.set(-p, breach.yaw, K.sstep(0.35, 0.8, u) * 1.5, 'YXZ'); wU.uBend.value = Math.sin(u * 3.14) * -0.28;
          if (!breach.out && u > 0.2) { breach.out = true; splash(breach.x + Math.sin(breach.yaw) * -3, 0, breach.z + Math.cos(breach.yaw) * -3, 4); } if (!breach.down && u > 0.76) { breach.down = true; const a = breach.x + Math.sin(breach.yaw) * 7, b = breach.z + Math.cos(breach.yaw) * 7; splash(a, 0, b, 7); splash(a, 0.5, b, 4.5); for (let i = 0; i < 4; i++) sea.wakeAt(a + (Math.random() - 0.5) * 7, b + (Math.random() - 0.5) * 7, 3); } if (u >= 1) { breach.on = false; breach.t = 7 + Math.random() * 7; whaleA.visible = false; } }
        wU.uSwim.value = t * 1.5; { const a = t * 0.05, r = 55, x = AT.whales[0] + Math.cos(a) * r, z = AT.whales[1] + Math.sin(a) * r, dive = Math.sin(t * 0.22); whaleB.position.set(x, H(x, z) - 1.15 + Math.min(0, dive) * 3, z); whaleB.rotation.set(dive * -0.08, -a, 0, 'YXZ'); blow -= dt; if (blow <= 0 && dive > 0.5) { blow = 7; const bx = x - Math.sin(a) * 4, bz = z + Math.cos(a) * 4; for (let i = 0; i < 9; i++) spray.spawn(bx, 0.7, bz, (Math.random() - 0.5) * 1.5, 7 + Math.random() * 4, (Math.random() - 0.5) * 1.5, 1.5, 1.8, 0.55); } }

        // dolphins porpoise along a loop; they slow down for you when you fly with them
        const pd = Math.hypot(podAt.x - offset.x - _cam.x, podAt.z - offset.z - _cam.z), near = pd < 30 && _cam.y < 26; podU = (podU + dt * (pd < 60 ? K.clamp(spd, 7, 13) : 9) / podLen) % 1; if (near && spd > 2) { follow += dt; if (follow > 12) done('dolphins'); }
        podPath.getPointAt(podU, _w); podPath.getTangentAt(podU, _tan); podAt.copy(_w).add(offset); const ya = Math.atan2(_tan.x, _tan.z), c = Math.cos(ya), s = Math.sin(ya); pod.userData.U.uSwim.value = t * 7;
        for (let i = 0; i < DN; i++) { const x = _w.x + c * dSide[i] - s * dBack[i], z = _w.z - s * dSide[i] - c * dBack[i], ph = (t * 0.42 + dPh[i]) % 1, j = Math.sin(ph * 6.2832), y = H(x, z) - 0.35 + (j > 0 ? j * 1.75 : j * 0.8), up = j > 0.18 ? 1 : 0; if (up !== dWas[i]) { dWas[i] = up; if (pd < 90) spray.burst(x, H(x, z), z, 0.55, 5); } _q.setFromEuler(_eu.set(-Math.cos(ph * 6.2832) * 0.62, ya, 0)); _m.compose(_s.set(x, y, z), _q, _one); pod.setMatrixAt(i, _m); } pod.instanceMatrix.needsUpdate = true;

        // loose freight: floats until someone grabs it; counts once it has been carried clear, and splashes when it lands
        for (let i = 0; i < freight.length; i++) { const f = freight[i], o = f.obj, p = o.position; if (o.parent === root) o.visible = f.radius > 1 || p.distanceToSquared(_cam) < 14400; if (o.parent !== root) { f.free = true; f.still = 0; continue; } // carried by something else
          const mv = f.last.distanceToSquared(p); if (!f.free && mv > 0.09 && !first) f.free = true;
          if (f.free) { const wy = H(p.x, p.z), under = p.y < wy + f.radius * 1.15; if (under && !f.wet) { f.wet = true; splash(p.x, wy, p.z, Math.min(6, 1 + f.radius)); for (let q = 0; q < 2; q++) sea.wakeAt(p.x + q, p.z - q, f.radius * 0.7); } if (!under) f.wet = false; if (under) f.still += dt; else if (f.still > 0) f.still = 0; if (f.still > 0.5) { f.free = false; f.x = p.x; f.z = p.z; try { ctx.sys && ctx.sys.fx && ctx.sys.fx.phys && ctx.sys.fx.phys.remove(o); } catch (e) { /* no physics running */ } } if (Math.hypot(p.x - AT.freight[0], p.z - AT.freight[1]) > 62 && f.radius > 1 && !moved.has(f)) { moved.add(f); if (moved.size >= 4) done('freight'); } f.last.copy(p); }
          else { ride(o, f.x, f.z, f.yaw, f.radius * 0.7, f.radius * 0.35, f.draft, first ? 99 : 3, dt); f.last.copy(p); } }

        // whirlpool engine winds down when its drives are off
        vort.strength += ((calmed ? 0 : 0.4 + vort.cores * 0.2) - vort.strength) * Math.min(1, dt * 0.3); sea.uniforms.uVortex.value.z = 15 * vort.strength; vort.spin += dt * (0.25 + 2.4 * vort.strength); eng.spin.rotation.y = -vort.spin; eng.group.position.y = -7 + (calmed ? 2.2 * (1 - vort.strength) : 0) + H(AT.whirl[0] + 24, AT.whirl[1]) * 0.4; eng.group.visible = dw < 420; eng.group.updateMatrixWorld(); for (let i = 0; i < 3; i++) eng.cores[i].getWorldPosition(coreT[i].pos);
        if (!calmed && dw < 220 && Math.random() < dt * 14) { const a = Math.random() * 6.28, r = 10 + Math.random() * 8, x = AT.whirl[0] + Math.cos(a) * r, z = AT.whirl[1] + Math.sin(a) * r; spray.spawn(x, H(x, z), z, -Math.sin(a) * 9, 4, Math.cos(a) * 9, 3, 1.6, 0.4, 0.4); }

        for (let i = 0; i < buoys.length; i++) { const b = buoys[i]; b.g.visible = Math.hypot(b.x - _cam.x, b.z - _cam.z) < 170; ride(b.g, b.x, b.z, 0, 1, 1, 0.1, first ? 99 : 3, dt); b.p.rotation.y = Math.atan2(_cam.x - b.x, _cam.z - b.z); }
        for (let i = 0; i < people.length; i++) { const q = people[i], dx = q.at[0] - _cam.x, dz = q.at[1] - _cam.z; q.h.update(dt, t, dx * dx + dz * dz); }
        first = false;
      },
      dispose() { off.forEach(f => { try { typeof f === 'function' && f(); } catch (e) { /* already gone */ } }); people.forEach(p => p.h.dispose()); fires.forEach(f => f.f.dispose()); flare.dispose(); sea.dispose(); K.disposeTree(root); PR.freeMaterials(); },
    };
    const _eu = new THREE.Euler(0, 0, 0, 'YXZ');
    return built;
  },
};
