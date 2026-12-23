// WORLD "Low Orbit": 400 km up. Catch space junk, mend the satellite, nudge an asteroid, bring the crew home.
// Layout (local metres): station at the centre with its truss along X, satellite left, junk field and burn path right, asteroid far ahead.
import * as THREE from 'three';
import { PRESETS } from '../gfx/lighting.js';
import { asteroidGeometry } from '../gfx/materials.js';
import * as K from './ocean/kit.js';
import * as C from './orbit/craft.js';
import { modelObject, compact } from './onedraw.js';
import { createEarth, createSun } from './orbit/earth.js';

if (!PRESETS.orbit) PRESETS.orbit = {
  sky: 'stars', sunDir: [0.78, 0.30, 0.55], sunColor: 0xfffaf2, sunI: 4.6, hemiSky: 0x0c1220, hemiGround: 0x3f6fa8, hemiI: 0.42, fog: null, bg: 0x000000, tone: THREE.ACESFilmicToneMapping, exposure: 1.0, env: 0.6,
  envPal: { top: 0x020308, mid: 0x03050c, hor: 0x18355e, low: 0x2f6aa8, nadir: 0x4f8cc4, sun: 0xffffff, fog: 0x2a558a, fogSunAmt: 0, haze: 0.5, sunSize: 0.05 },
};
const V = K.V;
const FACTS = [
  'An orbit is falling without landing. The station drops toward Earth all the time, but it moves sideways so fast, almost 8 kilometres a second, that the ground curves away beneath it.',
  'Sound is a push passed along through air. Up here there is almost no air to pass it on, so even a big crash is silent. Astronauts talk by radio.',
  'The line between day and night is called the terminator. The station crosses it about every 45 minutes, so its crew sees around sixteen sunrises a day.',
  'Space junk moves many times faster than a bullet, so even a small bolt can do harm. Pushed low enough, it rubs against the air and burns up like a shooting star.',
];
const TITLES = ['Falling around the Earth', 'Why space is silent', 'The day and night line', 'Space junk'];

export const LEVEL = {
  id: 'orbit', name: 'Low Orbit', sub: '400 km up', hook: 'Catch space junk. Fix the satellite. Nudge an asteroid.', color: '#9fc6ff',
  sky: 'real-stars', preset: 'orbit', open: false, requires: ['ocean', 'summit'], flight: { bounds: 700, minY: -300, maxY: 300 },

  build(scene, offset, ctx = {}) {
    const root = new THREE.Group(); root.name = 'orbit-world'; root.position.copy(offset); scene.add(root);
    const W = v => v.clone().add(offset), low = !!(ctx.qTier && ctx.qTier() > 0), rng = K.mulberry(4242), R = (a, b) => a + (b - a) * rng(), sunDir = V().fromArray(PRESETS.orbit.sunDir).normalize();
    const SAT = V(-120, 22, -95), JUNK = V(120, 6, -110), MOUTH = V(165, -34, -60), BURN = V(0.42, -0.8, -0.42).normalize(), ROCK = V(70, 95, -520), LOCK = V(-7.2, -4.6, 7), HAUL = V(-55, 30, -330);
    const targets = [], grabbables = [], gazeTargets = [], plaques = [], drift = [], off = [];
    const goals = [{ id: 'satellite', label: 'Rebuild the weather satellite', done: false }, { id: 'junk', label: 'Send 5 pieces of junk down the burn path', done: false }, { id: 'asteroid', label: 'Nudge the asteroid off course', done: false }, { id: 'crew', label: 'Guide both astronauts to the airlock', done: false }, { id: 'hauler', label: 'Switch off the runaway salvager', done: false }];
    const done = K.goalTracker(ctx, 'orbit', goals), toast = s => { try { ctx.bus && ctx.bus.emit('toast', s); } catch (e) { /* ui */ } };
    const earth = ctx.renderer ? createEarth({ root, renderer: ctx.renderer, sunDir, low }) : null; createSun(root, sunDir);
    const puffs = new K.Puffs(root, 60, { g: 0, color: 0xc9d4e0 }), _a = V(), _b = V(), _cam = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
    const jet = (x, y, z, s, n) => { for (let i = 0; i < n; i++) puffs.spawn(x, y, z, R(-1, 1) * s * 2, R(-1, 1) * s * 2, R(-1, 1) * s * 2, s, 1.1, 0.35, 0); };
    const st = C.station(); root.add(st);

    /* ---------------- things that drift: no gravity here, a push keeps going (gently slowed so nothing is lost) ---------------- */
    const free = (obj, mass, radius, spin) => { const it = { obj, mass, radius, vel: V(), ax: V(R(-1, 1), R(-1, 1), R(-1, 1)).normalize(), spin, held: false, seek: null, burn: -1, home: obj.position.clone(), phys: false };
      const g = { obj, mass, radius, gravity: 0, onGrab() { it.held = true; it.seek = null; it.vel.set(0, 0, 0); it.last = obj.position.clone(); it.idle = 0; }, onThrown(v) { it.held = false; it.phys = true; const q = v && v.isVector3 ? v : v && v.vel; if (q) { it.vel.copy(q); if (it.vel.length() > 26) it.vel.setLength(26); } if (it.thrown) it.thrown(it); }, onImpact() { /* silent */ }, onLost() { back(it); } }; it.g = g; obj.userData.zeroG = true; grabbables.push(g); drift.push(it); return it; };
    const back = it => { if (it.burn >= 0) return; it.held = false; it.phys = true; it.vel.set(0, 0, 0); it.obj.position.copy(it.home); };
    const aimed = (it, p, cos) => _a.copy(p).sub(it.obj.position).normalize().dot(_b.copy(it.vel).normalize()) > cos;
    const nudgeable = (it, goTo, label) => { const t = K.makeTarget(W(it.obj.position), it.radius + 0.6, () => { if (it.held || it.burn >= 0) return; it.seek = goTo; jet(it.obj.position.x, it.obj.position.y, it.obj.position.z, 0.8, 5); }, { kind: label, obj: it.obj }); it.t = t; targets.push(t); };

    /* ---------------- 1. satellite: three torn-off panels to bring back ---------------- */
    const sat = C.satellite(); sat.position.copy(SAT); sat.rotation.set(0.15, 0.75, 0.1); root.add(sat); sat.updateWorldMatrix(true, true); let fixed = 0; const satLamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff7a3a })); satLamp.position.set(2.6, 5.7, 1.4); sat.add(satLamp);
    const satOld = sat.children.filter(c => c !== satLamp), loose = []; [V(-104, 32, -74), V(-133, 9, -70), V(-96, 12, -112)].forEach((p, i) => { const o = C.loosePanel(); o.position.copy(p); o.rotation.set(R(0, 6), R(0, 6), 0); root.add(o); const slot = C.SAT_SLOTS[i].clone().applyMatrix4(sat.matrixWorld).sub(offset), it = free(o, 60, 2.6, 0.12); it.slot = slot; loose.push(it); it.thrown = () => { if (aimed(it, slot, 0.85)) it.seek = slot; }; nudgeable(it, slot, 'panel'); });

    // the detailed satellite takes over once loaded: same four wing places, one wing still on, three to bring back
    let gone = false; off.push(() => { gone = true; });
    (async () => { try {
      const under = o => { for (let a = o; a; a = a.parent) if (/^panel_/.test(a.name)) return true; return false; }, S = 1.5, bus = await modelObject('satellite', { pick: o => !under(o), key: '-bus', far: 70, size: S, lift: -1.3 * S }), wing = await compact('satellite', o => { for (let a = o; a; a = a.parent) if (a.name === 'panel_l') return true; return false; }, '-wing'); if (!bus || !wing || gone) return;
      const W1 = 1.12, geo = wing.geo.clone(); geo.computeBoundingBox(); const bc = geo.boundingBox.getCenter(V()), len = (geo.boundingBox.max.x - geo.boundingBox.min.x) * W1; geo.translate(-bc.x, -bc.y, -bc.z).scale(W1, W1, W1).computeBoundingSphere(); const mk = () => { const m = new THREE.Mesh(geo, bus.userData.mat); m.name = 'solar-wing'; return m; };
      const root0 = 0.74 * S, at = [root0 + len / 2, root0 + len * 1.5 + 0.06, -(root0 + len * 1.5 + 0.06)], drop = list => list.forEach(o => { o.removeFromParent(); o.traverse(m => { if (m.geometry) m.geometry.dispose(); }); });
      drop(satOld); sat.add(bus); const on = mk(); on.position.x = -at[0]; on.rotation.z = Math.PI; sat.add(on); const top = bus.userData.c.geo.boundingBox.max.y; satLamp.position.set(0, (top - 1.3) * S + 0.15, 0); satLamp.scale.setScalar(0.6);
      sat.updateWorldMatrix(true, true); loose.forEach((it, i) => { drop([...it.obj.children]); const m = mk(); if (at[i] < 0) m.rotation.z = Math.PI; it.obj.add(m); it.slot.set(at[i], 0, 0).applyMatrix4(sat.matrixWorld).sub(offset); });
    } catch (e) { console.warn('orbit model', e && e.message); } })();

    /* ---------------- 2. junk field and burn path ---------------- */
    const shapes = C.junkPieces(); let burned = 0; for (let i = 0; i < 9; i++) { const [src, rad, kg] = shapes[i % 6], o = src.clone(); o.position.copy(JUNK).add(V(R(-34, 34), R(-20, 20), R(-30, 30))); o.rotation.set(R(0, 6), R(0, 6), R(0, 6)); root.add(o); const it = free(o, kg, rad, R(0.15, 0.6)); it.junk = true; it.thrown = () => { if (aimed(it, MOUTH, 0.8)) it.seek = MOUTH; }; nudgeable(it, MOUTH, 'junk'); }
    const rings = C.burnRings(7, MOUTH, BURN, 13, 12); root.add(rings);
    const streaks = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.ConeGeometry(1.5, 16, 16, 1, true).translate(0, 7, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uA: { value: 0 } }, vertexShader: 'varying float vY; varying vec3 vP; void main(){ vY = (position.y + 1.) / 16.; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float uT, uA; varying float vY; varying vec3 vP; void main(){ float a = atan(vP.z, vP.x); float n = .6 + .4 * sin(a * 5. + vY * 14. - uT * 21.) * sin(a * 3. - vY * 9. + uT * 13.); float k = pow(1. - clamp(vY, 0., 1.), 1.8) * n; gl_FragColor = vec4(mix(vec3(1., .3, .06), vec3(1., .85, .6), k) * k * uA, 1.);\n#include <colorspace_fragment>\n}' })); m.quaternion.setFromUnitVectors(V(0, 1, 0), BURN.clone().negate()); m.visible = false; m.name = 'burn'; root.add(m); return { m, it: null }; });
    // far scatter: tiny glinting flecks
    { const n = 110, g = new THREE.TetrahedronGeometry(0.5, 0), m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xc4c2b8, metalness: 0.7, roughness: 0.4, flatShading: true }), n), M4 = new THREE.Matrix4(), e = new THREE.Euler(); for (let i = 0; i < n; i++) { _a.set(R(-1, 1), R(-0.5, 0.5), R(-1, 1)).normalize().multiplyScalar(R(150, 520)); m.setMatrixAt(i, M4.compose(_a, _q.setFromEuler(e.set(R(0, 6), R(0, 6), 0)), V(R(0.3, 1.6), R(0.2, 0.8), R(0.3, 1.8)))); } m.userData.matLocked = true; m.name = 'flecks'; m.computeBoundingSphere(); root.add(m); }

    /* ---------------- 3. asteroid ---------------- */
    const rock = new THREE.Mesh(asteroidGeometry(29, low ? 14 : 26, { elong: [1.25, 0.85, 0.95], craters: 26, rough: 0.3, tint: [0.36, 0.33, 0.3] }), K.pbr({ set: K.detailSet('turf'), scale: 1.7, rough: 1, ns: 1.6, amt: 0.9, color: 0xb9b2a8, fade: 900 })); rock.scale.setScalar(30); rock.position.copy(ROCK); rock.userData.matLocked = true; rock.name = 'asteroid'; root.add(rock);
    const ast = { push: 0, vel: V(), away: false }, aim = V(20, 40, -40).sub(ROCK).normalize();
    const rockT = K.makeTarget(W(ROCK), 27, (self, kind, info) => { const f = (info && info.force) || 0; ast.push += kind === 'impact' || kind === 'quake' ? Math.min(0.22, 0.05 + f / 900) : kind === 'laser' ? 0.05 : 0.07; const p = info && info.point ? _a.copy(info.point).sub(offset) : _a.copy(rock.position).addScaledVector(aim, 27); jet(p.x, p.y, p.z, 5, 6);
      if (ast.push >= 1 && !ast.away) { ast.away = true; self.alive = false; done('asteroid'); K.tell(ctx, 'It is turning! A small push, far away, makes a big miss. Nicely done.', 'Mission control', 7); } else if (!ast.said && ast.push > 0.4) { ast.said = true; toast('The asteroid is drifting off course. Keep pushing!'); } }, { kind: 'rock' }); targets.push(rockT);

    /* ---------------- 4. two astronauts to guide home ---------------- */
    let home = 0; const crew = [[V(-66, -22, 34), 0xb8402c], [V(62, 26, 26), 0x2f62a8]].map(([p, c], i) => { const g = C.astronaut(c); g.position.copy(p); g.scale.setScalar(1.05); g.userData.person = true; root.add(g); return { g, p, i, tumble: 1, met: false, inb: false, done: false, puff: 0, say: 0 }; });

    /* ---------------- 5. salvage hauler ---------------- */
    const haul = C.hauler(); haul.position.copy(HAUL).add(V(0, -14, -14)); haul.scale.setScalar(1.5); root.add(haul); let haulOff = false;
    if (ctx.bus && ctx.bus.on) off.push(ctx.bus.on('miniBossWon', () => { try { if (!ctx.getWorld || ctx.getWorld() === 'orbit') { haulOff = true; done('hauler'); } } catch (e) { /* ignore */ } }));

    /* ---------------- learning boards, seeds ---------------- */
    [V(-18, 10, 40), V(24, -14, 42), V(-92, 30, -60), V(104, 20, -74)].forEach((p, i) => { const m = K.makePlaque(TITLES[i], FACTS[i], '#1a2550'); m.position.copy(p); root.add(m); plaques.push(m); gazeTargets.push(m); });
    const seeds = [V(0, -12.5, 9), V(46, 6, -28), V(-46, -6, 30), V(16, 9, 12), V(-120, 33, -95), V(120, 24, -125), V(165, -48, -68), V(70, 134, -505), V(-55, 44, -345), V(0, -70, -60)].map(W);

    const phys = () => ctx.sys && ctx.sys.fx && ctx.sys.fx.phys;
    const built = {
      root, earth, targets, grabbables, gazeTargets, plaques, goals, facts: FACTS, audioMuffled: true, gravity: 0,
      arrival: { pos: W(V(26, 14, 84)), look: W(V(-22, -8, -20)) },
      raids: [{ center: W(V(70, 14, -40)), name: 'Salvage Drones', foes: 4 }, { center: W(V(-95, 26, -130)), name: 'Scrap Echoes', foes: 5 }, { center: W(V(10, 30, -250)), name: 'Hauler Guards', foes: 6 }],
      rescues: [W(V(-30, 14, -52)), W(V(96, -8, -58)), W(V(-20, 42, -210))], secrets: [W(V(0, -26, 26)), W(V(-150, -24, -150)), W(V(118, 112, -470))],
      lesson: 'You left the sky cleaner than you found it. Nobody owns space, so everybody has to look after it.', miniBoss: { center: W(HAUL), name: 'The Runaway Salvager', look: W(HAUL) },
      people: crew.map(c => c.g), 
      spots: { satellite: W(SAT), junkField: W(JUNK), burnPath: W(MOUTH), asteroid: rockT.pos, station: W(V(0, 0, 0)), airlock: W(LOCK), astronauts: crew.map(c => W(c.p)), seeds },
      groundAt() { return null; }, // nothing to land on: fall-through systems treat null as open space
      update(dt, t) {
        dt = Math.min(dt, 0.05); if (ctx.camera) ctx.camera.getWorldPosition(_cam); _cam.sub(offset); if (earth) earth.update(t); puffs.update(dt); const ph = phys();
        for (let i = 0; i < drift.length; i++) { const d = drift[i], o = d.obj, p = o.position; if (d.docked) { p.lerp(d.slot, Math.min(1, dt * 4)); _q2.copy(sat.quaternion); o.quaternion.slerp(_q2, Math.min(1, dt * 4)); continue; }
          if (ph && ph.find) { const b = ph.find(o); if (b) { if (d.held) { d.held = false; d.vel.copy(b.vel); } ph.remove(b); } } // we fly it ourselves: no gravity up here
          if (d.burn >= 0) continue;
          if (!d.held) { if (d.seek) { _a.copy(d.seek).sub(p); const L = _a.length(); _a.multiplyScalar(Math.min(12, 2 + L * 0.7) / Math.max(L, 0.01)); d.vel.lerp(_a, Math.min(1, dt * 1.8)); } else d.vel.multiplyScalar(Math.exp(-dt * 0.22)); p.addScaledVector(d.vel, dt); _q.setFromAxisAngle(d.ax, d.spin * dt); o.quaternion.premultiply(_q); if (p.distanceToSquared(d.home) > 160000) back(d); }
          else { if (d.last.distanceToSquared(p) < 1e-7) { d.idle += dt; if (d.idle > 2.5) { d.held = false; d.vel.set(0, 0, 0); } } else d.idle = 0; d.last.copy(p); }
          if (d.t) d.t.pos.copy(p).add(offset);
          if (d.slot && p.distanceToSquared(d.slot) < (d.held ? 9 : 5)) { d.docked = true; K.removeFrom(grabbables, d.g); d.g.alive = false; d.t.alive = false; fixed++; jet(d.slot.x, d.slot.y, d.slot.z, 1, 8); K.sfx(ctx, 'clunk', d.t.pos, 0.7); if (fixed === 3) { satLamp.material.color.setHex(0x59ff9a); done('satellite'); K.tell(ctx, 'Signal is back! Storm warnings can reach every ship at sea again.', 'Mission control', 7); } else toast(`Panel locked in. ${3 - fixed} to go.`); }
          if (d.junk && p.distanceToSquared(MOUTH) < 150) { for (let k = 0; k < 3; k++) if (!streaks[k].it) { streaks[k].it = d; d.burn = 0; d.seek = null; d.held = false; K.removeFrom(grabbables, d.g); d.g.alive = false; d.t.alive = false; d.from = p.clone(); break; } } }
        for (let k = 0; k < 3; k++) { const s = streaks[k], d = s.it; if (!d) continue; d.burn += dt / 3.6; const u = d.burn; d.obj.position.copy(d.from).lerp(MOUTH, Math.min(1, u * 4)).addScaledVector(BURN, u * u * 210); d.obj.rotation.x += dt * 5; s.m.visible = u > 0.22; s.m.position.copy(d.obj.position); s.m.material.uniforms.uT.value = t; s.m.material.uniforms.uA.value = K.sstep(0.22, 0.5, u) * (1 - K.sstep(0.85, 1, u)) * 1.3; d.obj.scale.setScalar(Math.max(0.02, 1 - K.sstep(0.45, 1, u))); s.m.scale.setScalar(1.3 - 0.8 * u);
          if (u >= 1) { d.obj.visible = false; s.m.visible = false; s.it = null; burned++; if (burned >= 5) done('junk'); else toast(`Burned up safely. ${5 - burned} to go.`); if (burned === 5) K.tell(ctx, 'Five shooting stars, made by you. Orbit is safer now.', 'Mission control', 6); } }
        rings.material.opacity = 0.8 + 0.12 * Math.sin(t * 1.4);
        // asteroid closes in, but always stops short; pushed, it slides past and away
        if (ast.away) { ast.vel.lerp(_a.set(16, 9, 5), dt * 0.3); rock.position.addScaledVector(ast.vel, dt); if (rock.position.lengthSq() > 4e6) rock.visible = false; } else { const D = rock.position.length(); if (D > 260) rock.position.addScaledVector(aim, dt * 1.1); rock.position.x += dt * ast.push * 1.2; } _q.setFromAxisAngle(_b.set(0.3, 0.9, 0.2).normalize(), dt * 0.05); rock.quaternion.premultiply(_q); rockT.pos.copy(rock.position).add(offset);
        // astronauts tumble until you reach them, then jet home as long as you stay close
        for (let i = 0; i < 2; i++) { const c = crew[i]; if (c.done) continue; const p = c.g.position, near = p.distanceTo(_cam); if (!c.met) { if (near < 13) { c.met = true; K.tell(ctx, i ? 'Am I glad to see a cape! Lead me to the airlock.' : 'My thruster is out. Stay close and I can make it home.', 'Astronaut', 5); } }
          c.tumble += ((c.met ? 0 : 1) - c.tumble) * Math.min(1, dt * 1.2); if (!c.met) { _q.setFromAxisAngle(_b.set(0.6, 0.3 + i, 0.4).normalize(), dt * 0.35); c.g.quaternion.premultiply(_q); }
          else { const tgt = c.inb ? LOCK : _a.set(-15, -4.6, 24); _b.copy(tgt).sub(p); const L = _b.length(); if (!c.inb && L < 2) c.inb = true; _b.y = 0; if (_b.lengthSq() > 0.01) { _q.setFromAxisAngle(Y, Math.atan2(_b.x, _b.z)); c.g.quaternion.slerp(_q, Math.min(1, dt * 1.5)); } if (near < 30) { _b.copy(tgt).sub(p); p.addScaledVector(_b.normalize(), Math.min(L, dt * 5)); c.puff -= dt; if (c.puff <= 0) { c.puff = 0.7; puffs.spawn(p.x, p.y + 0.2, p.z, -_b.x * 2, -_b.y * 2, -_b.z * 2, 0.35, 0.8, 0.3, 0); } }
            if (c.inb && L < 1.2) { c.done = true; c.g.visible = false; home++; if (home === 2) { done('crew'); K.tell(ctx, 'Both of us are inside. The kettle is on. Thank you, hero.', 'Astronaut', 6); } else toast('One astronaut home. One more to find.'); } } }
        haul.position.y = HAUL.y - 14 + Math.sin(t * 0.3) * (haulOff ? 0 : 1.5); haul.rotation.y = haulOff ? haul.rotation.y : Math.sin(t * 0.12) * 0.4; sat.updateMatrixWorld();
        for (let i = 0; i < plaques.length; i++) { const m = plaques[i], q = m.position; m.rotation.y = Math.atan2(_cam.x - q.x, _cam.z - q.z); }
      },
      dispose() { off.forEach(f => { try { typeof f === 'function' && f(); } catch (e) { /* gone */ } }); if (earth) earth.dispose(); K.disposeTree(root); C.freeMaterials(); },
    };
    return built;
  },
};
const Y = new THREE.Vector3(0, 1, 0);
