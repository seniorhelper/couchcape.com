// World manager: Aurelia + the Seam worlds (levels). Only the active world is visible.
// Inside a world: encounter zones → glowing Seam Beacons (look + pinch to hop on) → mini-boss.
// Hidden Heart Pieces reward exploration (4 pieces = a new heart container).
import * as THREE from 'three';
import { bus, settings, DIFF } from './core.js';
import { SFX } from './audio.js';
import { react, kindOf } from './enemies.js';
import { isRealistic } from './art/citizens.js';

// Levels. The first four keep their order (world offsets depend on it); new ones go at the end.
export const LEVEL_IDS = ['shatterbelt', 'lumen', 'mudlark', 'paradox', 'metro', 'ocean', 'summit', 'orbit'];
// A world is "cleared" (bus 'worldCleared') like this:
//   1. built.goals [{id,label,done}] present: when every goal is done (missions mark goals by id; a level may set done itself).
//      Safety net: 4 different missions of that world also clears it, so an unmarked goal can never block a player.
//   2. else raids / miniBoss present: the original zones -> mini-boss flow.
//   3. else (no goals, raids or miniBoss): when 3 missions of that world are complete.
// Mission ids for the newer worlds are '<worldId>-<name>', which is how they are counted.
let levelCache = null, activeId = null; // set by progress.js so a level with dispose() can be released and rebuilt
export function setLevelCache(cache, getActive) { levelCache = cache; activeId = getActive; }
let replay = null; // missions.js: { world, goal } to be set up fresh on the next arrival, so a finished job can be played again
export function setReplay(world, goal) { replay = world ? { world, goal } : null; }
export const MINIBOSS_KIND = { shatterbelt: 'foreman', lumen: 'duchess', mudlark: 'golem', paradox: 'distorter', metro: 'foreman', ocean: 'distorter', summit: 'golem', orbit: 'duchess' }; // built.miniBoss.kind overrides
let MB = null; export async function loadMiniBossArt() { try { MB = (await import('./art/minibosses.js')).MINIBOSSES; } catch (e) { console.warn('miniboss art missing', e); } }

export async function loadLevels() {
  const out = {};
  const mods = await Promise.allSettled(LEVEL_IDS.map(id => import(`./levels/${id}.js`)));
  mods.forEach((m, i) => { if (m.status === 'fulfilled' && m.value.LEVEL) out[LEVEL_IDS[i]] = safeLevel(m.value.LEVEL); else console.warn('level not available:', LEVEL_IDS[i], m.reason || ''); });
  return out;
}

// A level that throws while building must not break travel: you arrive on an empty platform instead.
function safeLevel(L) {
  return Object.assign({}, L, {
    build(scene, offset, ctx) {
      let built = null;
      try { built = L.build.call(L, scene, offset, ctx); } catch (e) { console.warn('level build failed', L.id, e); }
      if (!built) {
        const root = new THREE.Group(); root.position.copy(offset);
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(14, 12, 1.5, 40), new THREE.MeshStandardMaterial({ color: 0x8b93a6, roughness: 0.9 })); pad.position.y = -2; root.add(pad); scene.add(root);
        built = { root, broken: true };
        bus.emit('toast', 'This world is not ready yet. Tap your wrist to pick another.');
      }
      if (!built.arrival) built.arrival = { pos: offset.clone().add(new THREE.Vector3(0, 4, 20)), look: offset.clone().add(new THREE.Vector3(0, 4, -20)) };
      for (const k of ['raids', 'rescues', 'secrets', 'facts']) if (!Array.isArray(built[k])) built[k] = [];
      return built;
    }
  });
}

// ---------- Seam Beacon: diegetic "next zone" portal you look at and pinch ----------
export function makeBeacon(color = 0x7cf4ff) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.12, 12, 48), new THREE.MeshBasicMaterial({ color }));
  const veil = new THREE.Mesh(new THREE.CircleGeometry(1.5, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
  g.add(ring, veil);
  g.userData = { gazeable: true, dwell: true, beacon: true };
  g.update = (t) => { ring.rotation.z = t * 0.6; veil.material.opacity = 0.18 + Math.sin(t * 2.4) * 0.05; }; // slow, soft pulse
  return g;
}

// ---------- Heart Pieces (secrets) ----------
const pieceGeo = (() => {
  const s = new THREE.Shape(); s.moveTo(0, 0.25); s.bezierCurveTo(0, 0.5, -0.5, 0.5, -0.5, 0.15); s.bezierCurveTo(-0.5, -0.2, 0, -0.35, 0, -0.55); s.bezierCurveTo(0, -0.35, 0.5, -0.2, 0.5, 0.15); s.bezierCurveTo(0.5, 0.5, 0, 0.5, 0, 0.25);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.18, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 }); g.center(); return g;
})();
const pieceMat = new THREE.MeshStandardMaterial({ color: 0xff6fa5, emissive: 0xff3d7f, emissiveIntensity: 0.6, roughness: 0.25, metalness: 0.1 });

// ---------- Mini-boss: a giant Echo with 2 weak points and telegraphed volleys ----------
export class MiniBoss {
  constructor(scene, heart, raids, buildEcho) { this.scene = scene; this.heart = heart; this.raids = raids; this.buildEcho = buildEcho; this.active = false; this.targets = []; }
  start(center, name, kind) {
    this.g = new THREE.Group(); this.g.position.copy(center);
    const need = { easy: 3, medium: 4, hard: 6, expert: 8 }[settings.difficulty];
    let cores;
    if (MB && kind && MB[kind]) { // bespoke mini-boss model (Foreman, Static Duchess, Grudge Golem, The Distorter)
      const art = MB[kind](); this.art = art; this.g.add(art.group); cores = art.weakPoints;
    } else {                      // fallback: a giant Echo with two added cores
      const art = this.buildEcho ? this.buildEcho(1) : null; this.art = art;
      if (art) { art.group.scale.setScalar(4.2); this.g.add(art.group); }
      const coreMat = () => new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xb58cff, emissiveIntensity: 1.1 });
      cores = [[0, 6.2, 1.6], [0, 9.4, 0.6]].map(p => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.9, 20, 14), coreMat()); m.position.set(...p); this.g.add(m); return m; });
    }
    const self = this;
    this.targets = cores.map((m, i) => ({ i, obj: m, pos: new THREE.Vector3(), alive: true, radius: 1.4, hp: need, cd: 0,
      hit(power, info) { if (!this.alive || this.cd > 0) return; this.cd = 0.3; this.hp--; SFX.freeze(); self.heart.addSparks(3); // cd: a held stream counts a few times a second, not every frame
        react(kindOf(power, info), this.pos, 1.1);
        if (this.hp <= 0) { this.alive = false; m.scale.multiplyScalar(0.7); if (m.material && m.material.emissiveIntensity !== undefined) m.material.emissiveIntensity = 0.1; bus.emit('toast', 'Core sealed!'); if (self.targets.every(t => !t.alive)) self.win(); } } }));
    this.scene.add(this.g); this.active = true; this.t = 0; this.fire = 3; this.name = name;
    bus.emit('toast', `${name} appears! Seal both glowing cores.`);
  }
  win() { this.active = false; if (this.art) this.art.setState('sealed'); SFX.container(); bus.emit('miniBossWon', this.name); }
  update(dt, time, head) {
    if (!this.g) return;
    if (this.art) this.art.update(dt, time);
    for (const t of this.targets) { t.obj.getWorldPosition(t.pos); if (t.cd > 0) t.cd -= dt; }
    if (!this.active) { this.g.position.y += dt * 1.5; return; }
    this.t += dt; this.g.lookAt(head.x, this.g.position.y, head.z);
    this.fire -= dt;
    if (this.fire < 1.2 && this.art && !this.tell) { this.art.setState('attack'); this.tell = true; } // 1.2 s telegraph
    if (this.fire <= 0) {
      this.tell = false; if (this.art) this.art.setState('idle');
      const n = settings.difficulty === 'easy' ? 2 : settings.difficulty === 'expert' ? 5 : 3;
      for (let k = 0; k < n; k++) { const p = this.g.position.clone(); p.y += 6 + k; p.x += (k - (n - 1) / 2) * 2.5; this.raids.lob(p, head); }
      this.fire = DIFF[settings.difficulty].enemyFireEvery + 1.5;
    }
  }
  stop() { if (this.g) this.scene.remove(this.g); this.g = null; this.active = false; this.targets = []; }
}

// ---------- World runtime for one Seam world ----------
export class WorldRun {
  constructor(scene, def, built, ctx) {
    this.scene = scene; this.def = def; this.w = built; this.ctx = ctx; // ctx: {raids, glims, heart, say, miniBoss}
    this.zone = 0; this.beacon = null; this.pieces = []; this.done = false; this.bossDone = false; this.checkT = 1;
    // goals (see the clear rule at the top); progress from earlier visits is restored
    this.goals = Array.isArray(built.goals) && built.goals.length ? built.goals : null;
    const saved = ((ctx.progress.goals || (ctx.progress.goals = {}))[def.id] || []);
    const again = replay && replay.world === def.id ? replay.goal : null; replay = null;
    for (const g of this.goals || []) if (saved.includes(g.id) && g.id !== again) g.done = true;
    this.seen = new Set((this.goals || []).filter(g => g.done || g.id === again).map(g => g.id));
    // secrets
    (built.secrets || []).forEach((p, i) => {
      const key = `${def.id}:${i}`; if (ctx.progress.pieces.includes(key)) return;
      const m = new THREE.Mesh(pieceGeo, pieceMat); m.position.copy(p); m.userData = { gazeable: true, dwell: true, piece: key }; scene.add(m); this.pieces.push(m);
    });
    // illusion plaques: look at an illusion to learn how your brain got tricked
    const signs = (built.plaques || []).concat(built.signPlaques || []).filter(m => m && m.userData && m.userData.plaque);
    for (const m of signs) { m.userData.gazeable = true; m.userData.dwell = true; if (!m.userData.dwellTime) m.userData.dwellTime = 1.6; }
    const own = Array.isArray(built.gazeTargets) ? built.gazeTargets : []; this.plaques = signs.filter(m => !own.includes(m)); // the level may already list its signs
    this.targets = []; this.dirty = true;
    // hover pad: a soft glowing disc under your seat at the arrival point (seated reference, comfort). The photographic worlds have real ground instead.
    if (built.arrival && !isRealistic(def.id)) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 0.12, 40), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: new THREE.Color(def.color || '#7cf4ff'), emissiveIntensity: 0.35, roughness: 0.3, transparent: true, opacity: 0.85 }));
      pad.position.copy(built.arrival.pos); pad.position.y -= 1.3; scene.add(pad); this.pad = pad;
    }
    // rescues
    (built.rescues || []).forEach((p, i) => ctx.glims.spawn(`${def.id}-${i}`, p, def.color || '#7cf4ff'));
  }
  missionCount() { const p = this.def.id + '-'; let n = 0; for (const id of this.ctx.progress.medals || []) if (id.startsWith(p)) n++; return n; }
  goalsLeft() { return this.goals ? this.goals.filter(g => !g.done) : []; }
  flagPeople() { // powers never fire at people: mark the level's own crowd (they appear a few at a time)
    const L = this.w.people; if (!Array.isArray(L)) return;
    for (let i = 0; i < L.length; i++) { const p = L[i], o = p && (p.group || (p.h && p.h.group) || p.root || p.obj); if (o && o.userData && !o.userData.person) o.userData.person = true; }
  }
  checkGoals() {
    const P = this.ctx.progress, cleared = P.worlds.includes(this.def.id);
    if (this.goals) {
      for (const g of this.goals) if (g.done && !this.seen.has(g.id)) {
        this.seen.add(g.id); (P.goals[this.def.id] || (P.goals[this.def.id] = [])).push(g.id); bus.emit('saveProgress');
        bus.emit('toast', `Goal done: ${g.label || g.id} (${this.seen.size}/${this.goals.length})`);
      }
    }
    if (this.done || cleared) return;
    const empty = !this.goals && !this.w.raids.length && !this.w.miniBoss;
    if (this.goals && !this.goalsLeft().length) this.finish();
    else if (this.goals && this.missionCount() >= 4) this.finish(true);
    else if (empty && !this.w.broken && this.missionCount() >= 3) this.finish(true);
  }
  startZone() {
    if (this.ctx.miniBoss.active) return;
    const z = this.w.raids[this.zone];
    if (!z) return this.startMiniBoss();
    // keep the fight within reach (aim assist ~160 m; comfortable ~45 m): pull far zone centers toward the player
    let c = z.center; const head = this.ctx.headPos(), dist = head.distanceTo(c);
    if (dist > 55) c = head.clone().lerp(c, 45 / dist);
    this.ctx.raids.spawn(`${this.def.id}#${this.zone}`, c, z.foes || 5);
    this.ctx.say(`${z.name || 'Echoes'} ahead. Seal them all!`);
  }
  onRaidClear(id) {
    if (!id || !id.startsWith(this.def.id + '#')) return false;
    const fact = (this.w.facts || [])[this.zone]; if (fact) this.ctx.say(fact, 'Odessa', 8);
    this.zone++;
    const next = this.w.raids[this.zone] ? this.w.raids[this.zone].center : (this.w.miniBoss && this.w.miniBoss.center);
    if (next) this.placeBeacon(next);
    return true;
  }
  placeBeacon(target) {
    if (this.beacon) this.scene.remove(this.beacon);
    const head = this.ctx.headPos();
    const b = makeBeacon(new THREE.Color(this.def.color || '#7cf4ff').getHex());
    const dir = new THREE.Vector3().subVectors(target, head).setY(0).normalize();
    b.position.copy(head).addScaledVector(dir, 7); b.lookAt(head);
    b.userData.target = target.clone(); this.scene.add(b); this.beacon = b; this.dirty = true;
    bus.emit('toast', 'A Seam Beacon opened — look at it and pinch to hop.');
  }
  useBeacon() {
    if (!this.beacon) return; // already used (double pinch / dwell race)
    const t = this.beacon.userData.target; this.scene.remove(this.beacon); this.beacon = null; this.dirty = true;
    const view = t.clone(); view.y += 4; const from = this.ctx.headPos(); const back = new THREE.Vector3().subVectors(from, t).setY(0).normalize();
    view.addScaledVector(back, 26);
    this.ctx.hop({ pos: view, look: t, id: this.def.id, keepWorld: true });
  }
  arrivedAtZone() { if (this.w.raids[this.zone]) this.startZone(); else if (!this.done) this.startMiniBoss(); }
  startMiniBoss() {
    const mb = this.w.miniBoss;
    if (!mb || this.bossDone) {
      if (this.goals) { const left = this.goalsLeft(); if (left.length) this.ctx.say(`Still to do: ${left.map(g => g.label || g.id).join(', ')}. Tap your wrist and pick Missions.`, 'Odessa', 8); return; }
      if (mb || this.w.raids.length) this.finish();
      return;
    }
    this.ctx.miniBoss.start(mb.center, mb.name || 'Mini-boss', mb.kind || MINIBOSS_KIND[this.def.id]);
    this.ctx.say(`${mb.name || 'A rogue machine'}! Seal its cores.`);
  }
  finish(force = false) {
    if (this.done) return;
    this.bossDone = true;
    if (!force && this.goals && this.goalsLeft().length) { this.ctx.say(`Great work! Still to do: ${this.goalsLeft().map(g => g.label || g.id).join(', ')}.`, 'Odessa', 7); return; }
    this.done = true; this.ctx.say(this.w.lesson || 'World restored!', 'Odessa', 7); bus.emit('worldCleared', this.def.id);
  }
  collectPiece(m) {
    this.scene.remove(m); this.pieces.splice(this.pieces.indexOf(m), 1); this.dirty = true; // pieces share pieceGeo/pieceMat (module-level): never disposed here
    this.ctx.progress.pieces.push(m.userData.piece); this.ctx.heart.addShard(); SFX.container(); bus.emit('toast', 'Heart Piece found!'); bus.emit('saveProgress');
  }
  update(dt, t, head) {
    if (this.w.update) this.w.update(dt, t, head);
    this.checkT -= dt; if (this.checkT <= 0) { this.checkT = 0.5; this.checkGoals(); this.flagPeople(); }
    if (this.beacon) this.beacon.update(t);
    for (const m of this.pieces) { m.rotation.y += dt * 1.2; if (m.position.distanceToSquared(head) < 9) { this.collectPiece(m); break; } }
  }
  get gazeTargets() { // read every frame: the list is only rebuilt when something changed
    const a = this.targets; if (this.dirty) { this.dirty = false; a.length = 0; for (const m of this.pieces) a.push(m); for (const m of this.plaques) a.push(m); if (this.beacon) a.push(this.beacon); }
    return a;
  }
  dispose() { if (this.pad) { this.scene.remove(this.pad); this.pad.geometry.dispose(); this.pad.material.dispose(); this.pad = null; } if (this.beacon) { this.scene.remove(this.beacon); this.beacon.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material && c.material.dispose) c.material.dispose(); }); this.beacon = null; } for (const m of this.pieces) this.scene.remove(m); this.pieces = [];
    // release a level that knows how to clean up, only when we really left it (main rebuilds it on the next visit) or a fresh copy took its place (replay)
    if (this.w.dispose && levelCache && ((levelCache[this.def.id] === this.w && activeId && activeId() !== this.def.id) || (levelCache[this.def.id] && levelCache[this.def.id] !== this.w))) {
      try { this.w.dispose(); } catch (e) { console.warn('level dispose failed', this.def.id, e); }
      if (this.w.root) this.scene.remove(this.w.root);
      if (levelCache[this.def.id] === this.w) delete levelCache[this.def.id];
    } }
}
