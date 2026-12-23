// Progress: world locks, Star Seeds, and the saved unlock list.
// Saved inside the existing couchcape.progress.v1 object (fields are only ever added).
// Extension system: init(ctx) -> { name:'progress', lockReason, isBeaten, has, grant, seeds, addSeed, data, ... }
import * as THREE from 'three';
import { bus } from './core.js';
import { SFX } from './audio.js';
import { setLevelCache } from './worlds.js';

export const SEEDS_PER_WORLD = 10;
export const WORLD_TITLES = { aurelia: 'Aurelia', metro: 'Big City', ocean: 'Open Ocean', shatterbelt: 'Shatterbelt', mudlark: 'Mudlark Hollow', summit: 'High Peaks', lumen: 'Lumen Grid', paradox: 'Paradox Gardens', orbit: 'Low Orbit' };
// open: aurelia, metro, ocean, shatterbelt, mudlark. The final Ever-Glass keeps its 3-district rule in main.js.
export const REQUIRES = { summit: ['metro'], lumen: ['shatterbelt'], paradox: ['mudlark'], orbit: ['ocean', 'summit'] };

export function init(ctx) {
  const P = ctx.progress;
  const fixArr = k => { if (!Array.isArray(P[k])) P[k] = []; };
  const fixObj = k => { if (!P[k] || typeof P[k] !== 'object') P[k] = {}; };
  ['worlds', 'pieces', 'medals', 'unlocks', 'springs'].forEach(fixArr);
  ['seeds', 'play', 'goals'].forEach(fixObj);
  const save = () => { try { ctx.saveProgress(); } catch (e) { console.warn('save failed', e); } };
  const clean = id => String(id || '').replace(/^world:/, '');

  const isBeaten = id => { const w = clean(id); return w === 'aurelia' ? !!P.bossWon : P.worlds.includes(w); };
  function lockReason(id) {
    const w = clean(id), need = REQUIRES[w];
    if (!need || isBeaten(w)) return null;
    const left = need.filter(n => !isBeaten(n));
    return left.length ? `Beat ${left.map(n => WORLD_TITLES[n]).join(' and ')} to open ${WORLD_TITLES[w]}` : null;
  }
  const has = id => P.unlocks.includes(id);
  function grant(id) { if (!id || has(id)) return false; P.unlocks.push(id); save(); return true; }
  const seeds = id => ({ found: (P.seeds[clean(id)] || []).length, total: SEEDS_PER_WORLD });
  function addSeed(id, n) {
    const w = clean(id), a = P.seeds[w] || (P.seeds[w] = []);
    if (n === undefined) { n = 0; while (a.includes(n)) n++; }
    if (n >= SEEDS_PER_WORLD || a.includes(n)) return false;
    a.push(n); save(); return true;
  }

  // ---------- Star Seeds in the world: one instanced mesh + invisible gaze proxies ----------
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.24 : 0.56; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (i) shape.lineTo(x, y); else shape.moveTo(x, y); }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.09, bevelSegments: 2 }); geo.center();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffd45a, emissive: 0xffa31a, emissiveIntensity: 0.75, roughness: 0.28, metalness: 0.55 });
  const stars = new THREE.InstancedMesh(geo, mat, SEEDS_PER_WORLD); stars.frustumCulled = false; stars.count = 0; ctx.scene.add(stars);
  const proxyGeo = new THREE.SphereGeometry(1, 8, 6), proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const proxies = [];
  for (let i = 0; i < SEEDS_PER_WORLD; i++) { const m = new THREE.Mesh(proxyGeo, proxyMat); m.userData = { gazeable: true, dwell: true, dwellTime: 0.9, sys: 'progress', seed: i }; ctx.scene.add(m); m.visible = false; proxies.push(m); }
  const gazeTargets = [];
  const dummy = new THREE.Object3D(), head = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let world = null, builtRef = null, active = [];

  const hash = (n) => { const s = Math.sin(n * 91.7 + 13.1) * 43758.5453; return s - Math.floor(s); };
  function seedPositions(w) {
    const out = [];
    if (w === 'aurelia') {
      const D = ctx.DEST; if (!D.plaza) return null;
      const bases = ['plaza', 'bloom', 'clockwork', 'prism', 'skyharbor'].map(k => D[k]).filter(Boolean);
      for (let i = 0; i < SEEDS_PER_WORLD; i++) { const b = bases[i % bases.length].pos, a = hash(i + 3) * Math.PI * 2, r = 14 + hash(i + 11) * 22; out.push(new THREE.Vector3(b.x + Math.cos(a) * r, b.y - 1 + hash(i + 17) * 9, b.z + Math.sin(a) * r)); }
      return out;
    }
    const built = ctx.getBuilt(); if (!built || !built.arrival) return null;
    const own = built.seeds || (built.spots && built.spots.seeds); // a level may hide them itself
    if (Array.isArray(own) && own.length) return own.slice(0, SEEDS_PER_WORLD);
    const c = built.arrival.pos, k = w.length * 7 + w.charCodeAt(0);
    for (let i = 0; i < SEEDS_PER_WORLD; i++) {
      const a = (i / SEEDS_PER_WORLD) * Math.PI * 2 + hash(k + i) * 0.5, r = 16 + hash(k + i * 3) * 55;
      const p = new THREE.Vector3(c.x + Math.cos(a) * r, c.y - 2 + hash(k + i * 5) * 13, c.z + Math.sin(a) * r);
      if (built.groundAt) { try { const g = built.groundAt(p.x, p.z); if (Number.isFinite(g) && p.y < g + 1.6) p.y = g + 1.6 + hash(k + i) * 2; } catch (e) {} }
      out.push(p);
    }
    return out;
  }
  function hideSeeds() { stars.count = 0; active = []; gazeTargets.length = 0; for (const p of proxies) p.visible = false; }
  function spawnSeeds(w) {
    hideSeeds();
    let pos = seedPositions(w); if (!pos) return false;
    pos = pos.map(p => (p.isVector3 ? p : p.pos || p.position || p)).filter(p => p && p.isVector3);
    const got = P.seeds[w] || [];
    active = pos.map((p, i) => ({ p, i, on: !got.includes(i) }));
    stars.count = active.length;
    for (const s of active) { const pr = proxies[s.i]; pr.position.copy(s.p); pr.visible = s.on; if (s.on) gazeTargets.push(pr); }
    return true;
  }
  function collect(i) {
    const s = active[i]; if (!s || !s.on) return false;
    s.on = false; proxies[i].visible = false; const ix = gazeTargets.indexOf(proxies[i]); if (ix >= 0) gazeTargets.splice(ix, 1);
    if (!addSeed(world, i)) return true;
    SFX.spark();
    const fx = ctx.sys && ctx.sys.fx; try { fx?.sparks?.(s.p, up, 24, 0xffd45a); } catch (e) {}
    const n = seeds(world).found;
    bus.emit('toast', `Star Seed ${n} of ${SEEDS_PER_WORLD}`);
    ctx.heart?.addSparks?.(n === SEEDS_PER_WORLD ? 100 : 5);
    bus.emit('seedFound', { world, found: n });
    if (n === SEEDS_PER_WORLD) ctx.say(`All ten Star Seeds in ${WORLD_TITLES[world] || 'this world'}! You really explored.`, 'Odessa', 6);
    return true;
  }

  // ---------- events ----------
  bus.on('worldCleared', id => {
    try {
      if (!P.worlds.includes(id)) { P.worlds.push(id); save(); }
      ctx.refreshDestinations();
      for (const w in REQUIRES) if (REQUIRES[w].includes(id) && !lockReason(w) && !P.unlocks.includes('world:' + w)) {
        grant('world:' + w);
        bus.emit('toast', `New world open: ${WORLD_TITLES[w]}`);
        bus.emit('unlock', { id: 'world:' + w, name: WORLD_TITLES[w], heroId: ctx.getHero() });
      }
    } catch (e) { console.warn('progress worldCleared', e); }
  });

  setLevelCache(ctx.levelBuilt, () => ctx.getWorld());

  return {
    name: 'progress', lockReason, isBeaten, has, grant, seeds, addSeed, save,
    get data() { return P; },
    gazeTargets,
    onWorld(id) { world = id; builtRef = null; hideSeeds(); },
    always() { ctx.missions?.always?.(ctx); }, // also while a menu pauses the game: the mission card hides behind no panel
    update(dt, t) {
      if (world === null) world = ctx.getWorld();
      const built = world === 'aurelia' ? ctx.DEST.plaza : ctx.getBuilt();
      if (built && built !== builtRef && spawnSeeds(world)) builtRef = built;
      if (!stars.count) return;
      ctx.camera.getWorldPosition(head);
      for (const s of active) {
        if (s.on && s.p.distanceToSquared(head) < 9) collect(s.i);
        dummy.position.copy(s.p); dummy.position.y += Math.sin(t * 1.4 + s.i) * 0.25; dummy.rotation.set(0, t * 1.1 + s.i, 0); dummy.scale.setScalar(s.on ? 1 : 0.0001); dummy.updateMatrix(); stars.setMatrixAt(s.i, dummy.matrix);
      }
      stars.instanceMatrix.needsUpdate = true;
    },
    activate(hit) { if (!hit || !hit.userData || hit.userData.sys !== 'progress') return false; collect(hit.userData.seed); return true; }
  };
}
