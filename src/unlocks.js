// Unlocks: power badges earned by deeds and by play, five hidden springs, and the hidden ending.
// Extension system: init(ctx) -> { name:'unlocks', badges(heroId), targets, grabbables, gazeTargets, activate, update, onWorld, onHero }
//
// Unlock ids (read them with ctx.sys.progress.has(id)):
//   zman:fire | zman:laser | zman:freeze | zman:zip | zman:bounce | zman:quake
//   <heroId>:stream (second power) and <heroId>:special, for every other hero.
//   Z-Man starts with fly, punch and lift (those are never locked).
//
// Bus events used besides the game's own (raidClear, missionComplete, miniBossWon, worldCleared, rescued, bossWon).
// Levels, powers or missions may emit:
//   'fireOut' {world}        a big fire was put out (metro unlocks Z-Man Fire)
//   'satelliteFixed' {}      Z-Man Laser    'prismCore' {}   Z-Man Laser
//   'climbersSaved' {}       Z-Man Freeze
//   'raceWon' {world}        lumen unlocks Z-Man Zip
// Emitted here:
//   'unlock' {id, name, heroId}   'spring' {world, found}   'trueEnding' {}   'capeColor' {color}
import * as THREE from 'three';
import { bus } from './core.js';
import { SFX } from './audio.js';
import { Citizen, makeSign } from './art/citizens.js';

export const ZMAN_BADGES = {
  fire: { name: 'Z-Man Fire', how: 'Put out the Big City rooftop fire and save the people up there.' },
  laser: { name: 'Z-Man Laser', how: 'Repair the satellite, or clear Prism Falls.' },
  freeze: { name: 'Z-Man Freeze', how: 'Save the climbers on High Peaks.' },
  zip: { name: 'Z-Man Zip', how: 'Win the light-gate race in Lumen Grid.' },
  bounce: { name: 'Z-Man Bounce', how: 'Find five hidden springs.' },
  quake: { name: 'Z-Man Quake', how: 'Clear Mudlark Hollow.' }
};
const SPRING_WORLDS = ['aurelia', 'metro', 'ocean', 'shatterbelt', 'mudlark'];
const SPRING_LOCAL = { aurelia: [-24, 5, 14], metro: [19, 9, 30], ocean: [-22, 2, 36], shatterbelt: [26, 8, 22], mudlark: [-18, 1.5, 34] };
const STREAM_AT = 4, SPECIAL_AT = 12; // play points per hero

export function init(ctx) {
  const P = ctx.progress;
  if (!Array.isArray(P.unlocks)) P.unlocks = [];
  if (!Array.isArray(P.springs)) P.springs = [];
  if (!P.play || typeof P.play !== 'object') P.play = {};
  const prog = () => ctx.sys.progress;
  const save = () => { try { ctx.saveProgress(); } catch (e) {} };
  const queue = []; let sayT = 0;

  function unlock(id, name, heroId, line) {
    const p = prog();
    if (p) { if (!p.grant(id)) return false; }
    else { if (P.unlocks.includes(id)) return false; P.unlocks.push(id); save(); }
    bus.emit('unlock', { id, name, heroId });
    queue.push({ toast: `Unlocked: ${name}`, line });
    return true;
  }
  const zman = k => unlock('zman:' + k, ZMAN_BADGES[k].name, 'zman', `Z-Man just earned a new power: ${k === 'quake' ? 'the earthquake stomp' : k}!`);
  function points(n) {
    const h = ctx.getHero(); if (!h) return;
    const s = (P.play[h] = (P.play[h] || 0) + n); save();
    if (h === 'zman') return;
    const who = h.charAt(0).toUpperCase() + h.slice(1);
    if (s >= STREAM_AT) unlock(h + ':stream', `${who} second power`, h, 'You earned your second power. Push one open palm forward and hold it.');
    if (s >= SPECIAL_AT) unlock(h + ':special', `${who} special power`, h, 'You earned your special power. Open the Hand Signs card to see how to use it.');
  }
  const on = (ev, fn) => bus.on(ev, d => { try { fn(d); } catch (e) { console.warn('unlocks ' + ev, e); } });
  on('raidClear', id => { if (id === 'boss') return; points(2); if (id === 'prism') zman('laser'); });
  on('missionComplete', id => {
    points(2);
    if (id === 'metro-fire') zman('fire');
    if (id === 'orbit-satellite') zman('laser');
    if (id === 'summit-climbers') zman('freeze');
    if (id === 'l2') zman('zip');
  });
  on('miniBossWon', () => points(3));
  on('worldCleared', id => { points(4); if (id === 'mudlark') zman('quake'); });
  on('rescued', () => points(1));
  on('fireOut', d => { if (d && d.world === 'metro') zman('fire'); });
  on('satelliteFixed', () => zman('laser'));
  on('prismCore', () => zman('laser'));
  on('climbersSaved', () => zman('freeze'));
  on('raceWon', d => { if (d && d.world === 'lumen') zman('zip'); });

  // players who did the deeds before this update get their badges without a fuss
  const medals = P.medals || [], worlds = P.worlds || [];
  const quiet = k => { if (!P.unlocks.includes('zman:' + k)) P.unlocks.push('zman:' + k); };
  if (medals.includes('l2')) quiet('zip');
  if (worlds.includes('mudlark')) quiet('quake');
  if (medals.includes('metro-fire')) quiet('fire');
  if (medals.includes('orbit-satellite') || (P.districts || []).includes('prism')) quiet('laser');
  if (medals.includes('summit-climbers')) quiet('freeze');
  if (P.springs.length >= 5) quiet('bounce');

  // ================================================================ hidden springs
  class Helix extends THREE.Curve { getPoint(t, o = new THREE.Vector3()) { const a = t * Math.PI * 10; return o.set(Math.cos(a) * 0.42, t * 1.3 - 0.65, Math.sin(a) * 0.42); } }
  const springMat = new THREE.MeshStandardMaterial({ color: 0xc9d4e0, metalness: 0.95, roughness: 0.22, emissive: 0x2a9d6a, emissiveIntensity: 0.55 });
  const spring = new THREE.Mesh(new THREE.TubeGeometry(new Helix(), 120, 0.085, 7, false), springMat); spring.visible = false; ctx.scene.add(spring);
  const proxyGeo = new THREE.SphereGeometry(1, 8, 6), proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const proxy = (r, data) => { const m = new THREE.Mesh(proxyGeo, proxyMat); m.scale.setScalar(r); m.userData = Object.assign({ gazeable: true, dwell: true, dwellTime: 1.1, sys: 'unlocks' }, data); return m; };
  const springProxy = proxy(1.2, { spring: true });
  let springFor = null;

  const gazeTargets = [], targets = [], grabbables = [];
  let world = null, builtRef = null;

  function placeSpring() {
    removeGaze(springProxy); spring.visible = false; springFor = null;
    if (!SPRING_WORLDS.includes(world) || P.springs.includes(world)) return true;
    let pos = null;
    if (world === 'aurelia') { const d = ctx.DEST.plaza; if (!d) return false; pos = local(d, ...SPRING_LOCAL.aurelia); }
    else {
      const b = ctx.getBuilt(); if (!b || !b.arrival) return false;
      pos = b.springs && b.springs[0] ? b.springs[0].clone() : local({ pos: b.arrival.pos, look: b.arrival.look }, ...SPRING_LOCAL[world]);
      if (b.groundAt) { try { const g = b.groundAt(pos.x, pos.z); if (Number.isFinite(g) && pos.y < g + 1) pos.y = g + 1; } catch (e) {} }
    }
    spring.position.copy(pos); springProxy.position.copy(pos); spring.visible = true; springFor = world; if (springProxy.parent !== ctx.scene) ctx.scene.add(springProxy); gazeTargets.push(springProxy);
    return true;
  }
  function takeSpring() {
    if (!springFor || P.springs.includes(springFor)) return;
    P.springs.push(springFor); save(); spring.visible = false; removeGaze(springProxy); SFX.container();
    const n = P.springs.length; bus.emit('spring', { world: springFor, found: n }); springFor = null;
    bus.emit('toast', `Hidden spring ${Math.min(n, 5)} of 5. Boing!`);
    if (n >= 5) zman('bounce');
  }
  function local(a, x, y, z) { // x right, y up, z forward of a start view
    const f = new THREE.Vector3().subVectors(a.look, a.pos).setY(0).normalize();
    return new THREE.Vector3(a.pos.x - f.z * x + f.x * z, a.pos.y + y, a.pos.z + f.x * x + f.z * z);
  }
  function removeGaze(m) { const i = gazeTargets.indexOf(m); if (i >= 0) gazeTargets.splice(i, 1); }

  // ================================================================ hidden ending: Nana Rosa and her groceries
  let nana = null, helpedThisSession = false, card = null, cardT = 0;
  const _h = new THREE.Vector3(), _a = new THREE.Vector3(), _f = new THREE.Vector3();

  function paperBag(k) {
    const g = new THREE.Group();
    const paper = new THREE.MeshStandardMaterial({ color: 0xb98a55, roughness: 0.92 });
    const body = new THREE.BoxGeometry(0.62, 0.72, 0.42, 4, 6, 3), pos = body.attributes.position;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), w = 1 + Math.sin(pos.getX(i) * 19 + y * 13) * 0.025 + (y < -0.2 ? 0.06 : 0); pos.setX(i, pos.getX(i) * w); pos.setZ(i, pos.getZ(i) * w); }
    body.computeVertexNormals(); g.add(new THREE.Mesh(body, paper));
    const food = [[0xd6432f, 0.13, -0.16], [0xe8a82b, 0.12, 0.12], [0x4f8f3a, 0.15, 0.0]];
    for (const [c, r, x] of food) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 })); m.position.set(x, 0.4 + (k ? r * 0.3 : 0), (x * 0.4)); g.add(m); }
    const bread = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.4, 3, 9), new THREE.MeshStandardMaterial({ color: 0xc98e45, roughness: 0.8 })); bread.position.set(k ? -0.14 : 0.18, 0.55, -0.08); bread.rotation.z = k ? 0.35 : -0.3; g.add(bread);
    return g;
  }
  function pad() { const m = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.7, 0.35, 28), new THREE.MeshStandardMaterial({ color: 0xcfc4b4, roughness: 0.85 })); m.position.y = -0.18; return m; }

  function makeNana() {
    const d = ctx.DEST.plaza; if (!d) return;
    const group = new THREE.Group(); ctx.scene.add(group);
    const at = local(d, 7, -1.25, 9), home = local(d, -11, -1.25, 17);
    const p1 = pad(); p1.position.add(at); group.add(p1);
    const p2 = pad(); p2.position.add(home); group.add(p2);
    // her front door: frame, painted door, brass knob, warm window
    const door = new THREE.Group(); door.position.copy(home);
    const add = (w, h, dp, c, x, y, z, em = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dp), new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, emissive: c, emissiveIntensity: em })); m.position.set(x, y, z); door.add(m); };
    add(2.4, 3.1, 0.3, 0x8d6a52, 0, 1.55, -0.2); add(1.25, 2.3, 0.08, 0x2f6b62, 0, 1.15, 0); add(0.09, 0.09, 0.09, 0xd9b15a, 0.42, 1.1, 0.08, 0.2); add(0.55, 0.45, 0.04, 0xffd99a, 0, 1.85, 0.06, 0.8);
    add(2.8, 0.22, 0.8, 0x7a3b32, 0, 3.2, -0.05);
    door.lookAt(d.pos.x, door.position.y, d.pos.z); group.add(door);
    const c = new Citizen('rosa', 'aurelia'); c.root.position.copy(at); c.setState('idle'); c.lookAt(d.pos); group.add(c.root);
    const sign = makeSign('Oh, these bags...', '#c78b4a'); sign.position.copy(at); sign.position.y += 2.6; group.add(sign);
    const bags = [0, 1].map(k => {
      const obj = paperBag(k); obj.userData.gentle = true; const rest = at.clone().add(_a.set(k ? 0.85 : -0.85, 0.36, 0.5)); obj.position.copy(rest); group.add(obj);
      const pr = proxy(0.75, { bag: k }); pr.position.copy(rest); group.add(pr);
      return { obj, rest, pr, set: rest.clone(), carried: false, held: false, home: false };
    });
    const doorProxy = proxy(1.8, { nanaDoor: true }); doorProxy.position.copy(home); doorProxy.position.y += 1.3; group.add(doorProxy);
    nana = { group, c, sign, bags, home, doorProxy, at, carrying: false, done: false };
    for (const b of bags) {
      gazeTargets.push(b.pr);
      const rough = () => { if (!nana || nana.done) return; reset(); ctx.say('Gently, dear. Those are my eggs!', 'Nana Rosa', 4); };
      const gr = { obj: b.obj, gentle: true, noThrow: true, name: 'Grocery bag', mass: 1, radius: 0.5, onThrown: v => { const s = typeof v === 'number' ? v : v && v.length ? v.length() : 0; if (s > 6) rough(); }, onImpact: s => { if (s > 7) rough(); } };
      grabbables.push(gr);
      targets.push({ pos: b.obj.position, alive: true, radius: 0.6, grabbable: true, obj: b.obj, mass: 1, hit(power, info) { const k = (info && info.kind) || power; if (k === 'impact') rough(); else if (k === 'lift' || k === 'grab') pickUp(); } });
    }
  }
  function reset() { if (!nana) return; nana.carrying = false; for (const b of nana.bags) { b.carried = false; b.held = false; b.home = false; b.obj.position.copy(b.rest); b.set.copy(b.rest); b.pr.position.copy(b.rest); b.pr.visible = true; } nana.c.setState('idle'); }
  function pickUp() {
    if (!nana || nana.done || nana.carrying) return;
    nana.carrying = true; nana.sign.visible = false; SFX.select();
    for (const b of nana.bags) { b.carried = true; removeGaze(b.pr); }
    gazeTargets.push(nana.doorProxy);
    ctx.say(ctx.getHero() === 'zman' ? 'My, what strong arms. And so careful with them! My door is the green one.' : 'Bless you. My door is the green one, just over there.', 'Nana Rosa', 6);
  }
  function deliver() {
    if (!nana || nana.done) return;
    nana.done = true; helpedThisSession = true; removeGaze(nana.doorProxy);
    for (const g of grabbables) g.alive = false; for (const t of targets) t.alive = false; // your hands let go of the bags
    nana.bags.forEach((b, i) => { b.carried = false; b.obj.position.copy(nana.home).add(_a.set(i ? 0.9 : -0.9, 0.36, 0.8)); b.pr.visible = false; });
    nana.c.root.position.copy(nana.home).add(_a.set(0, 0, 1.4)); nana.c.setState('cheer'); SFX.container();
    const z = ctx.getHero() === 'zman';
    ctx.heart?.addShard?.();
    if (z) {
      const first = !P.trueEnding; P.trueEnding = true; P.capeColor = '#f5c542'; save();
      ctx.kind?.push('Carried Nana Rosa home. No powers needed, only kindness.');
      showCard('THE TRUE ENDING', 'The strongest thing you did today was kind.', ['Z-Man', 'Nana Rosa as Herself', 'Every person you stopped to help', 'And you, the hero in the chair', 'New: the golden cape']);
      ctx.say('The strongest thing you did today was kind.', 'Nana Rosa', 9);
      bus.emit('capeColor', { color: P.capeColor }); bus.emit('trueEnding', {});
      if (first) unlock('zman:cape', 'Golden Cape', 'zman', 'A golden cape, for a golden heart.');
    } else {
      ctx.kind?.push('Carried Nana Rosa\'s groceries home.');
      showCard('A KIND DEED', 'Small help can make a whole day.', ['Nana Rosa says thank you', 'She mentions she once knew a very strong man with a Z...']);
      ctx.say('Thank you, dear. Come by for soup sometime.', 'Nana Rosa', 6);
    }
    save();
  }
  function showCard(title, line, credits) {
    closeCard();
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 720; const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 720); gr.addColorStop(0, '#2a2147'); gr.addColorStop(0.62, '#b4576b'); gr.addColorStop(1, '#ffc56e'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 720);
    g.strokeStyle = '#ffe3a0'; g.lineWidth = 8; g.strokeRect(22, 22, 980, 676); g.lineWidth = 2; g.strokeRect(38, 38, 948, 644);
    g.textAlign = 'center'; g.fillStyle = '#ffe3a0'; g.font = '800 40px Inter, system-ui, sans-serif'; g.fillText(title, 512, 120);
    g.fillStyle = '#ffffff'; g.font = 'italic 700 50px Georgia, serif';
    const words = line.split(' '); let row = '', y = 222;
    for (const w of words) { if (g.measureText(row + w).width > 860 && row) { g.fillText(row.trim(), 512, y); row = ''; y += 66; } row += w + ' '; }
    g.fillText(row.trim(), 512, y);
    g.font = '600 30px Inter, system-ui, sans-serif'; credits.forEach((c, i) => g.fillText(c, 512, y + 100 + i * 50));
    g.font = '600 26px Inter, system-ui, sans-serif'; g.fillStyle = '#3a1f2c'; g.fillText('Look here and pinch to close', 512, 664);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.914), new THREE.MeshBasicMaterial({ map: tex, depthTest: false, fog: false, toneMapped: false, transparent: true }));
    m.renderOrder = 998; m.userData = { gazeable: true, dwell: true, dwellTime: 4, sys: 'unlocks', endCard: true };
    ctx.camera.getWorldPosition(_h); ctx.camera.getWorldDirection(_f); _f.y = 0; _f.normalize();
    m.position.copy(_h).addScaledVector(_f, 1.7); m.lookAt(_h); ctx.scene.add(m);
    card = m; cardT = 30; gazeTargets.push(m); bus.emit('panelOpen');
  }
  function closeCard() { if (!card) return; removeGaze(card); ctx.scene.remove(card); card.geometry.dispose(); card.material.map.dispose(); card.material.dispose(); card = null; }
  function removeNana() {
    if (!nana) return;
    for (const b of nana.bags) removeGaze(b.pr); removeGaze(nana.doorProxy);
    nana.c.dispose(); nana.sign.userData.dispose(); ctx.scene.remove(nana.group);
    nana.group.traverse(o => { if (o.isMesh && o.geometry !== proxyGeo && o.parent !== nana.c.root) { o.geometry.dispose(); o.material.dispose?.(); } });
    nana = null; targets.length = 0; grabbables.length = 0;
  }
  const wantNana = () => world === 'aurelia' && P.bossWon && !P.trueEnding && (!helpedThisSession || ctx.getHero() === 'zman') && ctx.getState() !== 'won' && ctx.getState() !== 'board';

  function updateNana(dt, head) {
    if (!nana) { if (wantNana()) makeNana(); return; }
    if (world !== 'aurelia') { removeNana(); return; }
    nana.c.update(dt);
    if (nana.done) return;
    // bags moved by another system (grab powers) stay where that system puts them
    let carriedCount = 0;
    nana.bags.forEach((b, i) => {
      if (b.obj.position.distanceToSquared(b.set) > 0.0025) { if (!b.held) { b.held = true; b.carried = false; if (!nana.carrying) { pickUp(); b.carried = false; } } b.set.copy(b.obj.position); b.still = 0; }
      else if (b.held) { b.still = (b.still || 0) + dt; }
      if (b.held) { b.pr.position.copy(b.obj.position); b.home = b.obj.position.distanceToSquared(nana.home) < 25 && b.still > 0.2; if (b.home) carriedCount++; return; }
      if (b.carried) {
        ctx.camera.getWorldDirection(_f); _f.y = 0; _f.normalize();
        _a.copy(head).addScaledVector(_f, 1.5); _a.x += -_f.z * (i ? 0.55 : -0.55); _a.z += _f.x * (i ? 0.55 : -0.55); _a.y -= 0.75;
        b.obj.position.lerp(_a, Math.min(1, dt * 4)); b.set.copy(b.obj.position); b.pr.position.copy(b.obj.position);
      }
    });
    if (nana.carrying) {
      nana.c.setState('wave'); nana.c.lookAt(head);
      _a.copy(head).lerp(nana.home, 0.35); _a.y = nana.at.y; nana.c.root.position.lerp(_a, Math.min(1, dt * 0.6)); // she walks along beside you
      if (head.distanceToSquared(nana.home) < 30 || carriedCount === nana.bags.length) deliver();
    }
  }

  return {
    name: 'unlocks', gazeTargets, targets, grabbables,
    badges(heroId) { return P.unlocks.filter(u => u.startsWith(heroId + ':')); },
    onWorld(id) { world = id; builtRef = null; spring.visible = false; removeGaze(springProxy); springFor = null; if (id !== 'aurelia') removeNana(); },
    onHero() { if (nana && nana.done) removeNana(); },
    update(dt, t) {
      if (world === null) world = ctx.getWorld();
      const b = world === 'aurelia' ? ctx.DEST.plaza : ctx.getBuilt();
      if (b && b !== builtRef && placeSpring()) builtRef = b;
      ctx.camera.getWorldPosition(_h);
      if (spring.visible) { spring.rotation.y = t * 1.5; spring.scale.y = 1 + Math.sin(t * 4) * 0.12; if (spring.position.distanceToSquared(_h) < 9) takeSpring(); }
      updateNana(dt, _h);
      if (card) { cardT -= dt; if (cardT <= 0 || ctx.way.open || ctx.sys.worldselect?.isOpen?.()) closeCard(); }
      sayT -= dt;
      if (queue.length && sayT <= 0) { const q = queue.shift(); sayT = 5; SFX.container(); bus.emit('toast', q.toast); if (q.line) ctx.say(q.line, 'Odessa', 5); }
    },
    activate(hit) {
      const u = hit && hit.userData; if (!u || u.sys !== 'unlocks') return false;
      if (u.spring) takeSpring(); else if (u.bag !== undefined) pickUp(); else if (u.nanaDoor) deliver(); else if (u.endCard) closeCard();
      return true;
    }
  };
}
