/* CouchCape fx engine. System name: 'fx' (ctx.sys.fx). Always call it as ctx.sys.fx?.name?.(...).
   Everything is pooled and in WORLD space (metres). Colours are hex numbers, '#rrggbb' or THREE.Color.

   CONTINUOUS (make once, keep, dispose when done)
   flame({ size=0.6, color, reach, smoke=true, embers=true, light=false, on=true }) -> { pos, dir, on, power, size, reach, dispose() }
       dir up (default) = standing fire about `size` metres tall. dir sideways = a jet of fire `reach` metres long (default 8 x size, at least 4).
       Copy into pos / dir every frame. Nothing is drawn while pos is exactly 0,0,0.
   beam({ color=0xff3b30, width=0.03 }) -> { set(from, to, { normal, hit }?), on, power, width, setColor(c), dispose() }
       Call set() every frame. Impact sparks, melt glow and cut marks are automatic when `to` is within 80 m and hit !== false.
       The beam does not damage anything: the caller does target.hit('laser', { kind:'laser', force, point }).
   trail(obj, { color, width=0.12, life=0.5 }) -> { on, dispose() }      obj = Object3D, Vector3 or { pos }
   ocean({ center, size=3000, sunDir, storm=0 }) -> { mesh, update(dt,t,camera), heightAt(x,z,t?), normalAt(x,z,out,t?), storm, dispose() }
       The mesh is NOT added to the scene unless you pass parent. storm (0..1) can be changed at any time.

   FIREBALL (the showpiece)
   fireball({ color, pos } or a Vector3) -> { pos, charge, radius, alive, launched, launch(velocity), onBurst(pos, size), onCrackle(charge), cancel(), burst() }
       While held: copy the palm into pos and raise charge 0..1 every frame. launch() makes it arc, trail and burst; the burst
       calls target.hit('fire', { kind:'fire', force, point }) on every live ctx.targets() entry in reach. Up to 6 at once (null if full).

   ONE-SHOTS
   explode(pos, { size=3, fire=true, smoke=true, debris=0, sound=true, scorch=true, color, linger=true })   emits bus 'boom' { pos, size, silent }: silent is true when sound:false was asked for, listeners must then play nothing
   smoke(pos, { size=1, life=3, rise=1.2, dark=0.6, color })   dust(pos, size, color)   cloud(pos, vx,vy,vz, size, life, color)
   sparks(pos, dir|null, n, color)   embers(pos, n)   shards(pos, n, color)   lick(pos, size, color)   splash(pos, size)
   frost(pos, size, normal)   slimeSplat(pos, normal, size, color)   scorch(pos, normal, size)   ring(pos, size, color, flat)
   flash(pos, size, color)    goes through FlashGuard (max 2 a second)          sound(name, pos, vol)

   PHYSICS   phys.add(obj, { radius, mass, vel, angVel, bounce, drag, half, center, groundAt, onImpact(speed, point, normal), onRest(body), life, ignore, gravity }) -> body
             phys.remove(bodyOrObject)   phys.find(obj)   body.vel / body.angVel / body.asleep
             Cars carry their own radius, mass, half and center in group.userData, so phys.add(car.group, { vel }) is enough.
             A body that meets a target calls target.hit('impact', { kind:'impact', force: speed x mass, speed, point, dir, body }).
   makeCar({ color, kind:'sedan'|'taxi'|'van'|'truck' }) -> { group, mesh, mass, radius, half, dent(worldPoint, force 0..1), repair(), dispose() }   1 draw, origin on the ground, +Z front
   carGeometry(kind, hex) + surfaceMaterial()   for rows of parked cars in one InstancedMesh
   makeBreakable({ w,h,d, style:'tower'|'wall'|'crate'|'ice'|'rock', hp, color, onBreak, onCollapse }) -> { group, target, breakAt(point, force), collapse(), collapsed, damage 0..1, reset(), dispose() }
             Its target joins the live target list by itself while its group is visible (adding it to LEVEL.targets too is fine, it is not
             counted twice). target.noAim is true for towers and walls so aim help can skip them. Emits bus 'collapsed' { breakable, pos }.
   groundAt(x, z) -> height or null (from the active level)      touch(target, pos, radius, outNormal) -> depth
   scale() -> particle multiplier for the current quality tier   clear() -> stop everything (called on world change) */
import * as THREE from 'three';
import { FlashGuard } from '../photosafe.js';
import * as AudioMod from '../audio.js';
import { K, Pool, makeShared, pack } from './particles.js';
import { Beams, Cores, Marks, Trails, M } from './beam.js';
import { Phys, Rubble, surfaceMaterial } from './bodies.js';
import { makeCar, makeBreakable, carGeometry } from './props.js';
import { makeOcean } from './ocean.js';

const V = THREE.Vector3, rnd = Math.random, r1 = () => Math.random() * 2 - 1, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const CAP = [7, 4, 2.5]; // most full screens of transparent layers the particles may stack up, per quality tier
const FIRE = 0xff7a1c, _a = new V(), _b = new V(), _n = new V(), _d = new V(), _cam = new V(), _c = new THREE.Color(), UP = new V(0, 1, 0);
const disp = (c) => { _c.set(c); _c.convertLinearToSRGB(); return { r: _c.r, g: _c.g, b: _c.b }; }; // display-space colour

export function init(ctx) {
  const { scene, renderer, bus, settings } = ctx; const root = new THREE.Group(); root.name = 'fx'; scene.add(root);
  const lowMem = !!(settings.perf || settings.perfMode); const S = makeShared(renderer, lowMem ? 1024 : 2048);
  const soft = new Pool(root, S, lowMem ? 200 : 380, 5, 'fx-soft'), hot = new Pool(root, S, lowMem ? 480 : 900, 6, 'fx-hot'); soft.cam = hot.cam = _cam;
  const beams = new Beams(root, S), cores = new Cores(root, S), marks = new Marks(root, S), trails = new Trails(root), rubble = new Rubble(root, lowMem ? 110 : 200);
  const light = new THREE.PointLight(0xff9040, 0, 30, 2); light.name = 'fx-light'; root.add(light); // one light for all fire, always present so no shader ever recompiles in play
  const L = { score: 0, i: 0, d: 20, r: 1, g: 0.5, b: 0.2, p: new V() }; const blasts = Array.from({ length: 4 }, () => ({ t: 9, dur: 1, i: 0, d: 20, p: new V(), r: 1, g: 0.6, b: 0.25 }));
  const flames = [], balls = [], blist = [], breakables = [], targets = [], smoulder = Array.from({ length: 6 }, () => ({ t: 0, size: 1, p: new V(), g: -1e6, a: 0, sx: new Float32Array(5), sz: new Float32Array(5), sk: new Float32Array(5) }));
  let time = 0, look = 9, hemi = null, sun = null, crackT = 0;

  const scale = () => [1, 0.5, 0.25][clamp(ctx.qTier ? ctx.qTier() : 0, 0, 2)] * (settings.reduceEffects ? 0.5 : 1);
  const cnt = (n) => { const v = n * scale(); return Math.floor(v) + (rnd() < v % 1 ? 1 : 0); };
  function groundAt(x, z, y) { const b = ctx.getBuilt && ctx.getBuilt(); if (!b || !b.groundAt) return null; try { const g = b.groundAt(x, z, y); return g === null || g === undefined || !isFinite(g) ? null : g; } catch (e) { return null; } }
  const gnd = (p) => { const g = groundAt(p.x, p.z, p.y); return g === null || g > p.y + 0.6 ? -1e6 : g; };
  function touch(t, p, r, n) { if (t.testSphere) return t.testSphere(p, r, n); const c = t.pos; if (!c) return 0; n.subVectors(p, c); const d = n.length(); if (d > 1e-4) n.divideScalar(d); else n.set(0, 1, 0); return Math.max(0, (t.radius || 1) + r - d); }
  function claim(p, r, g, b, i, d) { const s = i / Math.max(1, p.distanceToSquared(_cam)); if (s > L.score) { L.score = s; L.i = i; L.d = d; L.r = r; L.g = g; L.b = b; L.p.copy(p); } }

  // ---------------------------------------------------------------- sound: the audio module's effect when it has one, else a small synth
  let nb = null; const RECIPE = { boom: [90, 1.5, 0.9, 34], crash: [900, 0.55, 0.6, 160], crack: [1400, 0.22, 0.5, 300], creak: [260, 1.0, 0.25, 180], collapse: [170, 3.4, 0.85, 45], ice: [3800, 0.3, 0.4, 1800], whoosh: [700, 0.5, 0.35, 240], splash: [1500, 0.6, 0.35, 420], slime: [480, 0.35, 0.4, 130], crackle: [2600, 0.05, 0.14, 1500], ignite: [420, 0.45, 0.4, 900] };
  const ALIAS = { boom: ['boom', 'explode', 'explosion'], crash: ['carCrunch', 'crunch', 'crash'], crack: ['crack', 'glass'], ice: ['iceCrack', 'ice'], slime: ['slime', 'squelch'], whoosh: ['whoosh'], collapse: ['collapse', 'rumble'], creak: ['creak'], splash: ['splash'], ignite: ['ignite', 'fire'], crackle: ['crackle'] };
  function sound(name, pos, vol = 1) {
    try {
      const d = pos ? pos.distanceTo(_cam) : 0, SF = ctx.SFX || {}; if (d > 900) return; for (const k of ALIAS[name] || [name]) if (typeof SF[k] === 'function') { SF[k](pos, vol); return; }
      const ac = AudioMod.getCtx && AudioMod.getCtx(), R = RECIPE[name]; if (!ac || !R || ac.state !== 'running') return; if (!nb) { nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const q = nb.getChannelData(0); let b = 0; for (let i = 0; i < q.length; i++) { b = b * 0.6 + (rnd() * 2 - 1) * 0.4; q[i] = b * 1.6; } }
      const t = ac.currentTime + Math.min(2.5, d / 343), g = ac.createGain(), fl = ac.createBiquadFilter(), s = ac.createBufferSource(), v = clamp(vol * R[2] * 0.6 / (1 + d * 0.035), 0.0002, 0.6); s.buffer = nb; s.loop = true; fl.type = 'lowpass'; fl.Q.value = 0.8; fl.frequency.setValueAtTime(R[0] * 3, t); fl.frequency.exponentialRampToValueAtTime(Math.max(30, R[3]), t + R[1]); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + R[1]); s.connect(fl).connect(g).connect(ac.destination); s.start(t, rnd()); s.stop(t + R[1] + 0.05);
      if (name === 'boom' || name === 'collapse') { const o = ac.createOscillator(), og = ac.createGain(); o.frequency.setValueAtTime(72, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.7); og.gain.setValueAtTime(v, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.9); o.connect(og).connect(ac.destination); o.start(t); o.stop(t + 1); }
    } catch (e) { /* sound is optional */ }
  }

  // ---------------------------------------------------------------- one-shots
  const DIRT = 0x9b8e7c;
  function smoke(p, { size = 1, life = 3, rise = 1.2, dark = 0.6, color } = {}) { const g = gnd(p), v = Math.round(255 * clamp(0.86 - dark * 0.72, 0.05, 1)), c = color !== undefined ? pack(color) : (v << 16) | (v * 0.98 << 8) | (v * 0.97 | 0); for (let i = cnt(1.6) || 1; i > 0; i--) soft.add(K.SMOKE, p.x + r1() * size * 0.25, p.y + r1() * size * 0.15, p.z + r1() * size * 0.25, r1() * 0.35, rise * (0.7 + rnd() * 0.5), r1() * 0.35, life * (0.8 + rnd() * 0.4), size * 0.45, size * (1.3 + rnd() * 0.6), 0.7, rise * 0.15, c, 0.42 + dark * 0.4, g); }
  function cloud(p, vx, vy, vz, size, life, color = DIRT) { soft.add(K.SMOKE, p.x, p.y, p.z, vx, vy, vz, life * (0.8 + rnd() * 0.4), size * 0.5, size * 1.7, 1.3, 0.12, pack(color.isColor ? color.getHex() : color), 0.9, gnd(p)); }
  function dust(p, size = 1, color = DIRT) { const g = gnd(p), c = pack(color); for (let i = Math.max(2, cnt(6)); i > 0; i--) { const a = rnd() * 6.283, s = size * (0.6 + rnd()); soft.add(K.SMOKE, p.x + Math.cos(a) * size * 0.2, p.y + rnd() * size * 0.2, p.z + Math.sin(a) * size * 0.2, Math.cos(a) * s * 1.6, s * (0.3 + rnd() * 0.7), Math.sin(a) * s * 1.6, 1.4 + rnd() * 1.4, size * 0.28, size * (0.75 + rnd() * 0.5), 1.9, 0.05, c, 0.5, g); } }
  function sparks(p, dir, n = 16, color = 0xffb24a) { const c = pack(color); for (let i = cnt(n); i > 0; i--) { _d.set(r1(), r1(), r1()).normalize(); if (dir) _d.addScaledVector(dir, 1.2); else _d.y += 0.35; const s = 2.5 + rnd() * 6; hot.add(K.SPARK, p.x, p.y, p.z, _d.x * s, _d.y * s, _d.z * s, 0.4 + rnd() * 0.7, 0.014 + rnd() * 0.014, 0.004, 0.9, -9, c, 1); } }
  function embers(p, n = 8, spread = 0.4, up = 1.4) { for (let i = cnt(n); i > 0; i--) hot.add(K.SPARK, p.x + r1() * spread, p.y + rnd() * spread, p.z + r1() * spread, r1() * 0.8, up * (0.5 + rnd()), r1() * 0.8, 1 + rnd() * 1.6, 0.009 + rnd() * 0.009, 0.003, 0.8, 0.9, 0xff8a2a, 0.95); }
  function shards(p, n = 8, color = 0xd8f0ff) { const c = pack(color); for (let i = cnt(n); i > 0; i--) { _d.set(r1(), r1() * 0.6 + 0.5, r1()).normalize(); const s = 2 + rnd() * 4; hot.add(K.SHARD, p.x, p.y, p.z, _d.x * s, _d.y * s, _d.z * s, 0.7 + rnd() * 0.7, 0.02 + rnd() * 0.035, 0.012, 0.5, -9.8, c, 0.95); } }
  function lick(p, size = 0.5, color = FIRE, vx = 0, vy = 0, vz = 0) { hot.add(K.FLAME, p.x + r1() * size * 0.3, p.y - size * 0.1, p.z + r1() * size * 0.3, vx + r1() * size * 0.4, vy + size * (1.1 + rnd() * 0.9), vz + r1() * size * 0.4, 0.5 + rnd() * 0.4, size * 0.34, size * (0.55 + rnd() * 0.25), 0.8, size * 1.6, pack(color), 1); }
  function ring(p, size = 2, color = 0xffc890, flat = true, k = 0.55) { hot.add(flat ? K.RINGFLAT : K.RING, p.x, p.y + (flat ? 0.12 : 0), p.z, 0, 0, 0, 0.35 + size * 0.05, size * 0.25, size * 1.7, 1, 0, pack(color), k); }
  function flash(p, size = 2, color = 0xffd9a0) { const c = disp(color), k = FlashGuard.request(0.35, c); if (k <= 0) return 0; const near = clamp(p.distanceTo(_cam) / (size * 2.5), 0.15, 1); hot.add(K.GLOW, p.x, p.y, p.z, 0, 0, 0, 0.5, size * 0.8, size * 1.7, 1, 0, pack(color), k / 0.35 * near); return k / 0.35; }
  function splash(p, size = 1) { const g = -1e6; for (let i = Math.max(4, cnt(26)); i > 0; i--) { const a = rnd() * 6.283, s = size * (0.6 + rnd() * 1.4), v = 2.2 + rnd() * 3.2; hot.add(K.DROP, p.x + Math.cos(a) * size * 0.25, p.y, p.z + Math.sin(a) * size * 0.25, Math.cos(a) * s * 1.1, v * Math.sqrt(size), Math.sin(a) * s * 1.1, 0.7 + rnd() * 0.6, 0.018 * size + rnd() * 0.03 * size, 0.01, 0.3, -9.8, 0xe8f4fa, 0.85); } for (let i = Math.max(2, cnt(6)); i > 0; i--) soft.add(K.SMOKE, p.x + r1() * size * 0.3, p.y + 0.1, p.z + r1() * size * 0.3, r1() * size, size * (1.2 + rnd() * 1.6), r1() * size, 0.9 + rnd() * 0.6, size * 0.25, size * (0.7 + rnd() * 0.4), 1.4, -2.2, 0xf2f8fb, 0.6, g); hot.add(K.RINGFLAT, p.x, p.y + 0.06, p.z, 0, 0, 0, 1.1, size * 0.3, size * 2.2, 1, 0, 0xcfe6f0, 0.35); sound('splash', p, clamp(size * 0.4, 0.15, 0.9)); }
  function frost(p, size = 1, normal = null) { for (let i = Math.max(2, cnt(7)); i > 0; i--) soft.add(K.SMOKE, p.x + r1() * size * 0.4, p.y + r1() * size * 0.3, p.z + r1() * size * 0.4, r1() * size * 0.7, r1() * 0.4, r1() * size * 0.7, 1.1 + rnd() * 0.9, size * 0.3, size * (0.8 + rnd() * 0.4), 1.6, -0.35, 0x9fd3f2, 0.5, gnd(p)); shards(p, 12 * Math.min(2, size), 0x8fd4ff); for (let i = cnt(10); i > 0; i--) hot.add(K.SPARK, p.x + r1() * size * 0.6, p.y + r1() * size * 0.6, p.z + r1() * size * 0.6, r1() * 0.3, 0.1, r1() * 0.3, 0.8 + rnd() * 0.8, 0.008, 0.003, 1, -0.5, 0xbfeaff, 0.8); if (normal) marks.add(M.FROST, p, normal, size * 1.1, 1, 1, 1, 30); else { const g = groundAt(p.x, p.z, p.y); if (g !== null && Math.abs(p.y - g) < size) { _a.set(p.x, g, p.z); marks.add(M.FROST, _a, UP, size * 1.3, 1, 1, 1, 30); } } sound('ice', p, 0.5); }
  function slimeSplat(p, normal, size = 0.8, color = 0x5fdc2e) { const c = disp(color), n = normal || UP, h = pack(color); marks.add(M.SLIME, p, n, size, c.r, c.g, c.b, 24); for (let i = Math.max(3, cnt(16)); i > 0; i--) { _d.set(r1(), r1(), r1()).normalize().addScaledVector(n, 1.1); const s = size * (1.2 + rnd() * 2.4); hot.add(K.DROP, p.x, p.y, p.z, _d.x * s, _d.y * s, _d.z * s, 0.6 + rnd() * 0.5, size * (0.03 + rnd() * 0.05), 0.012, 0.6, -9.8, h, 0.95); } sound('slime', p, 0.6); }
  function scorch(p, normal, size = 1) { marks.add(M.SCORCH, p, normal || UP, size); }

  function explode(p, { size = 3, fire = true, smoke: sm = true, debris = 0, sound: snd = true, scorch: sc = true, color = FIRE, linger = true } = {}) {
    size = clamp(size, 0.3, 40); const x = p.x, y = p.y, z = p.z, q = scale(), c = pack(color), g = gnd(p), low = g > -1e5 && y - g < size * 0.8, near = clamp(p.distanceTo(_cam) / (size * 1.6), 0.35, 1);
    const fk = flash(p, size * 1.5, fire ? 0xffc27a : 0xdfe8ff);
    if (fire) {
      if (fk > 0) hot.add(K.GLOW, x, y + size * 0.25, z, 0, size * 0.35, 0, 1.3, size * 1.5, size * 2.6, 1, 0, 0xff7a26, 0.75 * fk * near); // warm bloom that hangs in the air (only when the flash itself was allowed)
      for (let i = Math.max(3, Math.round(5 * q)); i > 0; i--) { const a = rnd() * 6.283, s = size * rnd() * 0.3, v = size * (0.55 + rnd() * 0.9); hot.add(K.FIREBALL, x + Math.cos(a) * s * 0.4, y + (low ? size * 0.12 : 0), z + Math.sin(a) * s * 0.4, Math.cos(a) * s, v, Math.sin(a) * s, 1.2 + rnd() * 0.7, size * 0.46, size * (0.82 + rnd() * 0.3), 1.6, size * 0.4, c, 1, g, rnd() * 0.04); } // the heart: rolls upward and cools from the outside in
      for (let i = Math.max(5, Math.round(12 * q)); i > 0; i--) { _d.set(r1(), r1() * 0.7 + (low ? 0.6 : 0.2), r1()).normalize(); const s = size * (2.0 + rnd() * 2.4); hot.add(K.FIREBALL, x + _d.x * size * 0.18, y + _d.y * size * 0.18, z + _d.z * size * 0.18, _d.x * s, _d.y * s, _d.z * s, 0.65 + rnd() * 0.65, size * 0.3, size * (0.44 + rnd() * 0.32), 3.6, size * 0.45, c, 1, g, rnd() * 0.05); }
      if (fk > 0) hot.add(K.GLOW, x, y + size * 0.1, z, 0, 0, 0, 0.3, size * 0.7, size * 1.1, 1, 0, 0xffe9c0, fk * near); // white-hot heart of the first frames
      for (let i = Math.round(7 * q); i > 0; i--) { // burning lumps thrown out on arcs, each dragging a smoke streamer. Same drag and fall as the shader, so the smoke sits on the path
        _d.set(r1(), rnd() * 0.9 + 0.25, r1()).normalize(); const s = size * (1.7 + rnd() * 1.5) + 1.5, D = 0.9, G = -5.5, L = 0.75 + rnd() * 0.45; for (let k = 0; k < 2; k++) hot.add(K.FIREBALL, x, y, z, _d.x * s, _d.y * s, _d.z * s, L * (1 - k * 0.2), size * 0.08, size * 0.05, D, G, c, 1, g, k * 0.035);
        const m = q > 0.6 ? 9 : 5; for (let k = 0; k < m; k++) { const t = 0.05 + k / m * L, e = (1 - Math.exp(-D * t)) / D, py = y + _d.y * s * e + G * (t / D - e / D), v = 40 + rnd() * 30 | 0; if (py < g) break; soft.add(K.SMOKE, x + _d.x * s * e, py, z + _d.z * s * e, _d.x * s * 0.05, 0.25, _d.z * s * 0.05, 0.8 + rnd() * 0.7, size * 0.05 + 0.04, size * (0.17 + rnd() * 0.07), 1, 0.3, (v << 16) | (v * 0.95 << 8) | (v * 0.9 | 0), 0.52 - k * 0.025, g, t); } }
      const b = blasts.reduce((m, e) => (e.t > m.t ? e : m)), cc = disp(color); if (fk > 0) { b.t = 0; b.dur = 0.7 + size * 0.07; b.i = size * size * 20 * fk; b.d = size * 9; b.p.set(x, y + size * 0.35, z); b.r = 1; b.g = 0.32 + cc.g * 0.45; b.b = 0.08 + cc.b * 0.45; }
    }
    const soot = () => { const v = 62 + rnd() * 62 | 0; return fire ? (v << 16) | (v * 0.94 << 8) | (v * 0.87 | 0) : 0xa59c90; };
    if (sm) { // first a boiling cap that still glows inside, then a slower column that keeps climbing
      for (let i = Math.max(4, Math.round(11 * q)); i > 0; i--) { const a = rnd() * 6.283, s = size * (0.3 + rnd() * 0.6); soft.add(K.SMOKE, x + Math.cos(a) * size * 0.3, y + size * (0.1 + rnd() * 0.3), z + Math.sin(a) * size * 0.3, Math.cos(a) * s, size * (0.4 + rnd() * 0.75), Math.sin(a) * s, 2.6 + rnd() * 2.2 + size * 0.12, size * 0.34, size * (0.85 + rnd() * 0.5), 0.9, 0.3 + size * 0.05, soot(), (fire ? 1 : 0) + 0.8 * near, g, 0.1 + rnd() * 0.35); }
      if (low) for (let i = Math.round(6 * q); i > 0; i--) soft.add(K.SMOKE, x + r1() * size * 0.2, y + size * 0.15, z + r1() * size * 0.2, r1() * size * 0.1, size * (0.5 + rnd() * 0.25), r1() * size * 0.1, 3.4 + rnd() * 2, size * 0.28, size * (0.8 + rnd() * 0.4), 0.4, 0.35, soot(), 0.7 * near, g, 0.6 + i * 0.28); }
    if (low && sm) for (let i = Math.round(14 * q); i > 0; i--) { const a = i / Math.max(1, Math.round(14 * q)) * 6.283 + rnd() * 0.4, s = size * (1.8 + rnd() * 0.9); soft.add(K.SMOKE, x + Math.cos(a) * size * 0.3, g + size * 0.1, z + Math.sin(a) * size * 0.3, Math.cos(a) * s, 0.25, Math.sin(a) * s, 1.4 + rnd() * 1.0, size * 0.14, size * (0.42 + rnd() * 0.2), 2.0, 0.12, DIRT, 0.44, g, 0.02); } // dust skirt racing along the ground
    const sp = Math.sqrt(size); for (let i = Math.round(60 * q); i > 0; i--) { _d.set(r1(), r1() * 0.8 + 0.4, r1()).normalize(); const s = sp * (3 + rnd() * 10); hot.add(K.SPARK, x, y, z, _d.x * s, _d.y * s, _d.z * s, 0.5 + rnd() * 1.3, 0.014 * sp + rnd() * 0.014 * sp, 0.005, 0.9, -9, fire ? 0xff9a38 : 0xffe6c0, 1); }
    if (fire) { _a.set(x, y, z); embers(_a, 26, size * 0.6, size * 0.6); } _a.set(x, low ? g : y, z); ring(_a, size, fire ? 0xff9a50 : 0xe8e8e8, low, fk > 0 ? 0.26 : 0.12);
    if (low && sc && fire) { _a.set(x, g, z); marks.add(M.SCORCH, _a, UP, size * 0.75); if (linger) { const s = smoulder.reduce((m, e) => (e.t < m.t ? e : m)); s.t = 5 + size * 0.4; s.size = size; s.p.set(x, g, z); s.g = g; for (let i = 0; i < 5; i++) { const a = (i + rnd() * 0.8) * 1.2566, r = i ? size * (0.16 + rnd() * 0.3) : 0; s.sx[i] = x + Math.cos(a) * r; s.sz[i] = z + Math.sin(a) * r; s.sk[i] = i ? 0.45 + rnd() * 0.5 : 1; } } }
    for (let i = Math.round(debris * Math.max(0.4, q)); i > 0; i--) { _d.set(r1(), rnd() + 0.4, r1()).normalize(); const s = sp * (2.5 + rnd() * 4), e = size * (0.02 + rnd() * rnd() * 0.06), k = 0.12 + rnd() * 0.2; rubble.add(x + _d.x * size * 0.3, y + _d.y * size * 0.3, z + _d.z * size * 0.3, _d.x * s, _d.y * s, _d.z * s, e * 1.4, e, e, k, k * 0.95, k * 0.9, 3 + rnd() * 2, low ? g : -1e6); }
    if (snd && !(ctx.SFX && ctx.SFX.explosion)) sound('boom', p, clamp(size / 5, 0.3, 1)); try { bus.emit('boom', { pos: p, size, silent: !snd }); } catch (e) { console.warn('boom listener', e); }
  }

  // ---------------------------------------------------------------- continuous fire
  function flame({ size = 0.6, color = FIRE, reach = 0, smoke: sm = true, embers: em = true, light: li = false, on = true } = {}) {
    const f = { pos: new V(), dir: new V(0, 1, 0), on, power: 1, size, reach, color, _c: pack(color), _d: disp(color), _a: rnd(), _s: rnd(), _e: rnd(), _sm: sm, _em: em, _l: li, setColor(c) { f._c = pack(c); f._d = disp(c); }, dispose() { const i = flames.indexOf(f); if (i >= 0) flames.splice(i, 1); f.on = false; } }; flames.push(f); return f; }
  function runFlame(f, dt) {
    const p = f.pos, w = clamp(f.power, 0, 1); if (!f.on || w <= 0.01 || (p.x === 0 && p.y === 0 && p.z === 0)) return; const far = p.distanceTo(_cam); if (far > 420) return; const q = Math.max(0.35, scale()) * (far > 90 ? 0.6 : 1), d = f.dir, jet = Math.abs(d.y) < 0.6 || f.reach > 0, g = jet ? -1e6 : gnd(p);
    if (jet) { // a jet: small and bright at the nozzle, swelling and rolling as it slows
      const R = (f.reach || Math.max(4, f.size * 8)) * (0.45 + 0.55 * w); f._a += dt * 58 * q; while (f._a >= 1) { f._a -= 1; const s = R * (2.5 + rnd() * 0.5), j = 0.055, k = f._a / (58 * q) /* evenly spaced along the stream, whatever the frame rate */; hot.add(K.FIREBALL, p.x + d.x * s * k, p.y + d.y * s * k, p.z + d.z * s * k, (d.x + r1() * j) * s, (d.y + r1() * j) * s, (d.z + r1() * j) * s, 0.46 + rnd() * 0.3, 0.05 + f.size * 0.045, R * (0.095 + rnd() * 0.06) / Math.sqrt(Math.max(0.5, q)), 2.2, R * 0.35, f._c, 0.5); }
      f._e += dt * 80 * q; while (f._e >= 1) { f._e -= 1; const s = R * 2.7, k = f._e / (80 * q); hot.add(K.FLAME, p.x + d.x * s * k, p.y + d.y * s * k, p.z + d.z * s * k, (d.x + r1() * 0.04) * s, (d.y + r1() * 0.04) * s, (d.z + r1() * 0.04) * s, 0.2 + rnd() * 0.16, 0.09 + f.size * 0.09, R * 0.10, 2, 0, f._c, 1); if (f._em && rnd() < 0.25) hot.add(K.SPARK, p.x, p.y, p.z, (d.x + r1() * 0.12) * s, (d.y + r1() * 0.12) * s, (d.z + r1() * 0.12) * s, 0.5 + rnd() * 0.8, 0.013, 0.004, 1.4, -1, f._c, 1); }
      if (f._sm) { f._s += dt * 8 * q; while (f._s >= 1) { f._s -= 1; soft.add(K.SMOKE, p.x + d.x * R * 0.72, p.y + d.y * R * 0.72 + R * 0.03, p.z + d.z * R * 0.72, d.x * R * 0.42 + r1(), 1.1, d.z * R * 0.42 + r1(), 1.5 + rnd() * 1.1, R * 0.06, R * (0.18 + rnd() * 0.1), 1.0, 1.1, 0x4a4440, 1.42); } }
      _a.copy(p).addScaledVector(d, R * 0.35); claim(_a, f._d.r, f._d.g * 0.8, f._d.b * 0.7, 10 * w + R * 2.4 * w, R * 3); return; }
    const z = f.size * (0.5 + 0.5 * w), wd = z * 0.28; f._a += dt * (19 + 5 * w) * q; while (f._a >= 1) { f._a -= 1; const a = rnd() * 6.283, r = Math.sqrt(rnd()) * wd, c = 1 - r / (wd + 1e-3) * 0.5, v = z * (0.75 + rnd() * 0.65) * c; hot.add(K.FLAME, p.x + Math.cos(a) * r, p.y + z * 0.02, p.z + Math.sin(a) * r, d.x * v - Math.cos(a) * r * 0.7, d.y * v, d.z * v - Math.sin(a) * r * 0.7, 0.6 + rnd() * 0.4, z * 0.32, z * (0.42 + rnd() * 0.22) * c / Math.sqrt(Math.max(0.5, q)), 0.7, z * 1.5, f._c, 1); if (rnd() < 0.2) hot.add(K.GLOW, p.x, p.y + z * 0.35, p.z, 0, z * 0.4, 0, 0.9, z * 0.7, z * 1.0, 1, 0, f._c, 0.55); }
    if (f._em) { f._e += dt * (4 + 5 * z) * q * w; while (f._e >= 1) { f._e -= 1; hot.add(K.SPARK, p.x + r1() * wd, p.y + z * (0.3 + rnd() * 0.5), p.z + r1() * wd, r1() * z * 0.5, z * (0.9 + rnd()), r1() * z * 0.5, 0.9 + rnd() * 1.3, 0.006 + z * 0.005, 0.003, 0.7, 0.9, f._c, 1); } }
    if (f._sm && z > 0.25) { f._s += dt * 3 * q * w; while (f._s >= 1) { f._s -= 1; soft.add(K.SMOKE, p.x + r1() * wd, p.y + z * 0.95, p.z + r1() * wd, r1() * z * 0.2, z * (0.8 + rnd() * 0.4), r1() * z * 0.2, 2.2 + rnd() * 1.6 + z * 0.1, z * 0.28, z * (0.8 + rnd() * 0.5), 0.45, 0.3, 0x3d3833, 1.5, g); } }
    if (f._l || z > 0.5) { const k = 0.86 + 0.14 * Math.sin(time * 11 + p.x) * Math.sin(time * 7.3 + p.z); _a.copy(p); _a.y += z * 0.6; claim(_a, f._d.r, f._d.g * 0.8, f._d.b * 0.7, z * z * 9 * k * w, 6 + z * 7); }
  }

  // ---------------------------------------------------------------- the fireball
  function fireball(o = {}) { // a bare Vector3 is accepted too: a full ball hanging at that point
    const at = o.isVector3 ? o : null, { color = FIRE, pos } = at ? { pos: at } : o;
    if (balls.length >= 6) return null; const c = disp(color); let left = 7, trailD = 0, em = 0, ek = 0, grown = 0, spin = rnd() * 9; const last = new V(), vel = new V(); let smoothC = 0;
    const b = { pos: new V(), charge: 0, radius: 0.02, alive: true, launched: false, vel, onBurst: null, onCrackle: null, r: c.r, g: c.g, b: c.b, seed: rnd() * 5, k: 0,
      launch(v) { if (!b.alive || b.launched) return; b.launched = true; vel.copy(v); last.copy(b.pos); left = 6; sound('whoosh', b.pos, 0.5 + b.charge * 0.4); for (let i = cnt(8); i > 0; i--) lick(b.pos, 0.10 + b.charge * 0.12, color, vel.x * 0.12 * rnd(), vel.y * 0.12, vel.z * 0.12 * rnd()); },
      cancel() { if (!b.alive) return; b.alive = false; for (let i = cnt(6); i > 0; i--) lick(b.pos, b.radius * 2, color); smoke(b.pos, { size: b.radius * 3, life: 1.2, dark: 0.7 }); }, dispose() { b.cancel(); },
      burst(hitT) { if (!b.alive) return; b.alive = false; const q = clamp(b.charge, 0.15, 1), size = 1.4 + 3.4 * q, force = 350 + 1250 * q, at = b.pos.clone(); explode(at, { size, color, debris: 6 + 10 * q }); const T = ctx.targets ? ctx.targets() : []; const R = size * 1.05;
        for (let i = 0; i < T.length; i++) { const t = T[i]; if (!t || !t.alive || !t.hit) continue; if (t !== hitT && touch(t, at, R, _n) <= 0) continue; try { t.hit('fire', { kind: 'fire', force, point: at, size }); } catch (e) { console.warn('fireball hit', e); } } if (b.onBurst) { try { b.onBurst(at, size); } catch (e) { console.warn('onBurst', e); } } },
      step(dt) {
        smoothC += (clamp(b.charge, 0, 1) - smoothC) * (1 - Math.exp(-9 * dt)); b.k = Math.min(1, b.k + dt * 6); const q = scale(); spin += dt;
        if (!b.launched) { b.radius = 0.016 + 0.085 * Math.pow(smoothC, 0.75); em += dt * (10 + 22 * smoothC) * Math.max(0.5, q); while (em >= 1) { em -= 1; const a = rnd() * 6.283, R = b.radius * 0.8; hot.add(K.FLAME, b.pos.x + Math.cos(a) * R, b.pos.y + rnd() * R, b.pos.z + Math.sin(a) * R, -Math.cos(a) * R * 0.8, b.radius * (1.6 + rnd() * 2), -Math.sin(a) * R * 0.8, 0.26 + rnd() * 0.2, b.radius * 0.55, b.radius * (0.8 + rnd() * 0.4), 0.6, b.radius * 3.5, pack(color), 0.8); }
          ek += dt * (3 + 12 * smoothC) * q; while (ek >= 1) { ek -= 1; _a.copy(b.pos); hot.add(K.SPARK, _a.x + r1() * b.radius, _a.y, _a.z + r1() * b.radius, r1() * 0.25, 0.3 + rnd() * 0.5, r1() * 0.25, 0.5 + rnd() * 0.7, 0.0022 + rnd() * 0.002, 0.001, 1, 0.6, pack(color), 1); } if (rnd() < dt * (2 + 7 * smoothC)) { if (b.onCrackle) { try { b.onCrackle(smoothC); } catch (e) { b.onCrackle = null; } } else sound('crackle', b.pos, 0.25 + smoothC * 0.5); } claim(b.pos, b.r, b.g * 0.85, b.b * 0.7, 0.35 + 1.6 * smoothC * (0.9 + 0.1 * Math.sin(spin * 17)), 5); return; }
        grown = Math.min(1, grown + dt * 3.2); b.radius = 0.016 + 0.085 * Math.pow(smoothC, 0.75) + grown * (0.10 + 0.26 * smoothC); vel.y -= 3.2 * dt; const sp = vel.length(), steps = Math.min(6, Math.ceil(sp * dt / 0.7) || 1), h = dt / steps, T = ctx.targets ? ctx.targets() : null;
        for (let s = 0; s < steps && b.alive; s++) { b.pos.addScaledVector(vel, h); if (T) for (let i = 0; i < T.length; i++) { const t = T[i]; if (t && t.alive && touch(t, b.pos, b.radius, _n) > 0) { b.burst(t); return; } } const g = groundAt(b.pos.x, b.pos.z, b.pos.y); if (g !== null && b.pos.y - b.radius * 0.5 < g && b.pos.y > g - 8) { b.pos.y = g + 0.15; b.burst(null); return; } }
        // trail: flame puffs, then thick smoke that hangs, then embers that fall behind
        const gap = b.radius * 0.95 / Math.max(0.45, q); trailD += b.pos.distanceTo(last); let n = 0; while (trailD > gap && n < 7) { trailD -= gap; n++; const f = clamp(trailD / Math.max(1e-3, b.pos.distanceTo(last)), 0, 1); _a.lerpVectors(b.pos, last, f); const R = b.radius; hot.add(K.FIREBALL, _a.x + r1() * R * 0.3, _a.y + r1() * R * 0.3, _a.z + r1() * R * 0.3, vel.x * 0.14, vel.y * 0.14 + 0.3, vel.z * 0.14, 0.34 + rnd() * 0.3, R * 0.95, R * 1.3, 2, 1, pack(color), 0.6); if (n & 1) soft.add(K.SMOKE, _a.x, _a.y, _a.z, vel.x * 0.06 + r1() * 0.3, 0.3 + rnd() * 0.3, vel.z * 0.06 + r1() * 0.3, 1.3 + rnd() * 1.1, R * 0.8, R * (2.1 + rnd()), 1, 0.35, 0x3a3430, 1.6, -1e6, 0.10); if (rnd() < 0.7) hot.add(K.SPARK, _a.x, _a.y, _a.z, vel.x * 0.25 + r1() * 1.4, vel.y * 0.2 + r1(), vel.z * 0.25 + r1() * 1.4, 0.6 + rnd() * 0.9, 0.011, 0.003, 1, -3.5, pack(color), 1); } if (trailD > gap) trailD = 0; last.copy(b.pos);
        claim(b.pos, b.r, b.g * 0.85, b.b * 0.7, 10 + 26 * smoothC, 16); left -= dt; if (left <= 0) b.burst(null); } };
    if (pos) b.pos.copy(pos); if (at) b.charge = 1; balls.push(b); sound('ignite', b.pos, 0.4); return b;
  }

  // ---------------------------------------------------------------- lasers
  const NOBEAM = { set() {}, setColor() {}, dispose() {}, on: false, power: 1, width: 0.03 };
  function beam({ color = 0xff3b30, width = 0.03 } = {}) {
    const slot = beams.get(disp(color), width * 0.5); if (!slot) return { ...NOBEAM }; const F = new V(), E = new V(), N = new V(), lastM = new V(1e9, 0, 0); let have = false, still = 0, k = 0, hit = false, hasN = false, sa = 0, dwell = 0, hc = pack(color), dc = disp(color), sm = 0;
    const b = { on: true, power: 1, width,
      set(from, to, o) { F.copy(from); E.copy(to); hit = o && o.hit !== undefined ? !!o.hit : F.distanceToSquared(E) < 6400; hasN = !!(o && o.normal); if (hasN) N.copy(o.normal); have = true; if (b.on) { slot.w = b.width * 0.5; beams.put(slot, F, E, Math.max(k, 0.35) * b.power); } },
      setColor(c) { hc = pack(c); dc = disp(c); beams.color(slot, dc); }, dispose() { beams.off(slot); slot.used = false; const i = blist.indexOf(b); if (i >= 0) blist.splice(i, 1); },
      step(dt) { const want = b.on && have ? 1 : 0; k += (want - k) * (1 - Math.exp(-(want ? 26 : 18) * dt)); if (k < 0.02) { k = 0; if (!want) have = have && b.on; beams.off(slot); lastM.x = 1e9; return; } if (!want || !hit) return; const q = Math.max(0.4, scale());
        if (!hasN) N.subVectors(F, E).normalize(); sa += dt * 80 * q; while (sa >= 1) { sa -= 1; _d.set(r1(), r1(), r1()).normalize().addScaledVector(N, 1).normalize(); const s = 1.5 + rnd() * rnd() * 9; hot.add(K.SPARK, E.x, E.y, E.z, _d.x * s, _d.y * s, _d.z * s, 0.3 + rnd() * 0.7, 0.010 + rnd() * 0.010, 0.003, 1, -9, rnd() < 0.7 ? 0xffa040 : hc, 1); } sm += dt * 8 * q; while (sm >= 1) { sm -= 1; soft.add(K.SMOKE, E.x, E.y, E.z, N.x * 0.4 + r1() * 0.2, 0.7, N.z * 0.4 + r1() * 0.2, 1.1 + rnd() * 1.0, 0.07, 0.32 + rnd() * 0.3, 0.8, 0.5, 0x77716b, 1.4); }
        const mv = lastM.distanceTo(E), step = Math.max(0.05, b.width * 1.5); dwell += dt; if (mv > step) still = 0; if (mv > step || (dwell > 0.55 && still++ < 2)) { let moving = false; const T = ctx.targets ? ctx.targets() : null; if (T) for (let i = 0; i < T.length; i++) { const t = T[i]; if (t && t.alive && !t.static && t.pos && t.pos.distanceToSquared(E) < (t.radius + 0.4) ** 2) { moving = true; break; } } if (!moving) { const same = mv < step; marks.add(same ? M.SCORCH : M.CUT, E, N, Math.max(0.085, b.width * (same ? 6 : 3)) * (0.9 + rnd() * 0.25), 1, 1, 1, 40); } lastM.copy(E); dwell = 0; }
        claim(E, dc.r * 0.7 + 0.3, dc.g * 0.7 + 0.15, dc.b * 0.7 + 0.05, 7, 9); },
      flares() { if (k <= 0) return; const p = b.power * k; cores.add(1, F, b.width * 5.5 + 0.03, dc.r, dc.g, dc.b, slot.seed, p * 0.9); if (hit) { cores.add(1, E, b.width * 8 + 0.12, dc.r, dc.g, dc.b, slot.seed + 2, p * (0.92 + 0.08 * Math.sin(time * 23))); cores.add(1, E, b.width * 14 + 0.16, 1, 0.42, 0.12, slot.seed + 4, p * 0.8); cores.add(1, E, b.width * 3.5 + 0.06, 1, 0.8, 0.5, slot.seed + 6, p); } } };
    blist.push(b); return b;
  }
  function trail(obj, { color = 0x7fd0ff, width = 0.12, life = 0.5 } = {}) { const s = trails.get(obj, width, life, disp(color)); if (!s) return { on: false, dispose() {} }; return { get on() { return s.on; }, set on(v) { if (v && !s.on && s.k <= 0) s.fresh = true; s.on = v; }, dispose() { s.on = false; s.used = false; s.obj = null; } }; }

  const fx = {
    name: 'fx', root, K, targets, scale, groundAt, touch, flame, smoke, cloud, dust, sparks, embers, shards, lick, splash, frost, slimeSplat, explode, beam, scorch, trail, ring, flash, fireball, sound, rubble, surfaceMaterial, carGeometry,
    ocean(o = {}) { return makeOcean(ctx, o.parent || null, o); }, makeCar,
    makeBreakable(o) { const b = makeBreakable(fx, o); breakables.push(b); return b; }, dropBreakable(b) { const i = breakables.indexOf(b); if (i >= 0) breakables.splice(i, 1); }, collapsedEvent(b) { try { bus.emit('collapsed', { breakable: b, pos: b.target.pos }); } catch (e) { console.warn('collapsed listener', e); } },
    phys: null,
    clear() { soft.clear(); hot.clear(); marks.clear(); rubble.clear(); for (const s of smoulder) s.t = 0; for (const b of balls) b.alive = false; balls.length = 0; for (const b of blasts) b.t = 9; },
    onWorld() { fx.clear(); look = 9; },
    update(dt, t) {
      ctx.camera.getWorldPosition(_cam); time += dt; soft.t = hot.t = marks.t = time; S.uT.value = time;
      if ((look += dt) > 0.5) { look = 0; ambience(); }
      for (let i = flames.length - 1; i >= 0; i--) runFlame(flames[i], dt);
      for (let i = balls.length - 1; i >= 0; i--) { const b = balls[i]; if (b.alive) b.step(dt); if (!b.alive) balls.splice(balls.indexOf(b), 1); }
      for (let i = blist.length - 1; i >= 0; i--) blist[i].step(dt);
      for (const s of smoulder) if (s.t > 0) { s.t -= dt; const k = Math.min(1, s.t / 2), q = Math.max(0.35, scale()); s.a += dt * 34 * q * k; while (s.a >= 1) { s.a -= 1; const n = rnd() < 0.36 ? 0 : 1 + (rnd() * 4 | 0), z = Math.min(1.7, s.size * 0.27) * s.sk[n] * (0.45 + 0.55 * k); _b.set(s.sx[n] + r1() * z * 0.42, s.p.y + z * 0.16, s.sz[n] + r1() * z * 0.42); const h = z * (0.7 + rnd() * 0.6), w = r1() * z * 0.25; hot.add(K.FLAME, _b.x, _b.y, _b.z, w, h * 0.7, r1() * z * 0.25, 0.55 + rnd() * 0.45, h * 0.42, h * 0.68, 0.7, h * 1.1, FIRE, 1); if (rnd() < 0.1) embers(_b, 1, z * 0.5, z * 1.3); if (rnd() < 0.09) soft.add(K.SMOKE, _b.x, _b.y + z, _b.z, r1() * 0.3, 1 + rnd() * 0.8, r1() * 0.3, 2.6 + rnd() * 1.6, z * 0.5, s.size * (0.35 + rnd() * 0.25), 0.4, 0.3, 0x3a3531, 1.52, s.g); } _b.copy(s.p); _b.y += 0.6; claim(_b, 1, 0.45, 0.14, s.size * 2.2 * k * (0.9 + 0.1 * Math.sin(time * 13)), s.size * 4); }
      targets.length = 0; const bl = ctx.getBuilt && ctx.getBuilt(), own = bl && bl.targets;
      for (const b of breakables) { b.update(dt); if (!b.target.alive || (own && own.includes(b.target))) continue; let o = b.group, v = !!o.parent; while (o && v) { if (!o.visible) v = false; o = o.parent; } if (v) targets.push(b.target); }
      fx.phys.update(dt); rubble.update(dt);
      for (const b of blasts) if (b.t < b.dur) { b.t += dt; const u = b.t / b.dur; claim(b.p, b.r, b.g, b.b, b.i * Math.min(1, b.t / 0.06) * (1 - u) * (1 - u), b.d); }
      light.color.setRGB(L.r, L.g, L.b); light.position.copy(L.p); light.distance = L.d; light.intensity += (L.score > 0 ? L.i - light.intensity : -light.intensity) * (1 - Math.exp(-22 * dt)); if (light.intensity < 0.01) light.intensity = 0; L.score = 0; crackT += dt; const cap = CAP[clamp(ctx.qTier ? ctx.qTier() : 0, 0, 2)] * (settings.reduceEffects ? 0.6 : 1); hot.cap = cap * 0.55; soft.cap = cap * 0.45;
    },
    always(dt) { // after every other system has moved: glue held effects to the hands, then upload once
      cores.begin(); for (const b of balls) if (b.alive) { cores.add(1, b.pos, Math.min(b.radius * (b.launched ? 6.5 : 5), b.pos.distanceTo(_cam) * 0.6), b.r, b.g * 0.85, b.b * 0.7, b.seed, b.k * (b.launched ? 0.75 : 0.5)); cores.add(0, b.pos, b.radius, b.r, b.g, b.b, b.seed, b.k); } for (const b of blist) b.flares(); cores.end(); beams.flush(); marks.flush(); trails.sync(ctx.isPaused && ctx.isPaused() ? 0 : dt); soft.flush(); hot.flush();
    },
    stats() { return { soft: soft.i, hot: hot.i, flames: flames.length, balls: balls.length, layers: +(soft.load + hot.load).toFixed(2), skipped: soft.skipped + hot.skipped, bodies: fx.phys.bodies.length, breakables: breakables.length }; },
  };
  function ambience() { // smoke and dust take the colour of the world's light, and fade into its fog
    if (!hemi || !hemi.parent || !sun || !sun.parent) scene.traverse((o) => { if (o.isHemisphereLight && !hemi) hemi = o; if (o.isDirectionalLight && !sun) sun = o; }); const e = (v, k) => Math.pow(clamp(v * k, 0, 1), 1 / 2.2), X = renderer.toneMappingExposure;
    if (hemi) { const h = hemi.color, q = hemi.groundColor, I = hemi.intensity * X * 1.15, m = (h.r + h.g + h.b) / 3; S.uAmb.value.set(e((h.r * 0.45 + m * 0.35 + q.r * 0.2) * I, 1), e((h.g * 0.45 + m * 0.35 + q.g * 0.2) * I, 1), e((h.b * 0.45 + m * 0.35 + q.b * 0.2) * I, 1)).multiplyScalar(0.9); } if (sun) S.uSunD.value.copy(sun.position).sub(sun.target.position).normalize(); if (sun) S.uSun.value.set(e(sun.color.r * sun.intensity * X, 0.2), e(sun.color.g * sun.intensity * X, 0.2), e(sun.color.b * sun.intensity * X, 0.2)).multiplyScalar(0.62);
    const f = scene.fog; if (f && f.isFog) { S.uFogP.value.set(f.near, f.far, 1); const c = disp(f.color); S.uFogC.value.set(c.r, c.g, c.b); } else S.uFogP.value.set(1e6, 2e6, 0);
  }
  fx.phys = new Phys(ctx, fx); for (const o of [soft, hot, beams, cores, marks, trails, rubble]) o.mesh.visible = true; // drawn empty on the title screen once, so every shader is ready before play
  ambience(); return fx;
}
