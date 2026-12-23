// CouchCape v1.0 — seated, controller-free hero adventure for VR headsets and screens.
// Aurelia (hub city + Ever-Glass) · Seam worlds (levels with zones, secrets, mini-bosses) · Skyboard (co-op board game)
import * as THREE from 'three';
import { bus, settings, saveSettings } from './core.js';
import { Heart } from './health.js';
import { Hands } from './hands.js';
import { Flight } from './flight.js';
import { Gaze } from './gaze.js';
import { HUD } from './hud.js';
import { Net } from './net.js';
import { initAudio, SFX, getCtx } from './audio.js';
import { Music } from './music.js';
import { Powers, POWERS } from './powers.js';
import { Raids, loadFoeArt, getFoeArt } from './enemies.js';
import { Boss, loadBossArt } from './boss.js';
import { Wayfinder } from './travel.js';
import { Lineup, loadHeroes, buildHero, heroName, HERO_ORDER } from './select.js';
import { DISTRICTS, LINES, say, setVoice, Glimmerlings, ChoicePanel } from './story.js';
import { Menus } from './menu.js';
import { loadLevels, WorldRun, MiniBoss, LEVEL_IDS, loadMiniBossArt, makeBeacon } from './worlds.js';
import { Missions } from './missions.js'; // missions

// ---------- renderer (tuned for standalone VR headsets) ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local');
renderer.xr.setFramebufferScaleFactor(1.0);
renderer.xr.setFoveation(1);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 4200);
const rig = new THREE.Group(); scene.add(rig);
const seat = new THREE.Group(); rig.add(seat); seat.add(camera); // seat = adjustable eye height (Settings → Seat height)
seat.position.y = settings.heightOffset || 0;
// default lighting (replaced by the graphics engine's presets when available)
const hemi = new THREE.HemisphereLight(0xfff3fb, 0x8f7fb0, 0.85); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe8cc, 1.45); sun.position.set(-150, 95, -300); scene.add(sun);

// ---------- systems ----------
const heart = new Heart();
const hands = new Hands(renderer, seat);
const flight = new Flight(rig, camera);
const gaze = new Gaze(camera, scene);
const hud = new HUD(camera, seat);
const net = new Net(scene);
const powers = new Powers(scene);
const raids = new Raids(scene, heart);
const boss = new Boss(scene, heart, raids);
const way = new Wayfinder(scene, camera, rig);
const glims = new Glimmerlings(scene);
const choice = new ChoicePanel(scene, camera);
const menus = new Menus(scene, camera, rig, net);
let miniBoss = null;
const musicLast = { t: null, i: -1 };
const music = new Music(getCtx); music.setVolume(settings.musicVol ?? 0.7);
function musicTheme() { if (state === 'board') return 'board'; if (boss.active || (miniBoss && miniBoss.active)) return 'boss'; return activeWorld === 'aurelia' ? 'aurelia' : activeWorld; }

let city = null, lineup = null, state = 'boot', heroId = null, desk = false, paused = false;
let gfx = null, BoardMod = null, board = null;
let LEVELS = {}, levelBuilt = {}, run = null, activeWorld = 'aurelia', page = 'aurelia';
const cleared = new Set(); let beacon = new THREE.Vector3();
const DEST = {};
const kind = []; // kind acts this session — shown in the family recap at the end

// ---------- extension systems (fx, gestures, views, powers, progress, unlocks, world select, voice, online) ----------
// Each module exports init(ctx) -> { name, update?, always?, targets?, gazeTargets?, activate?, onState?, onWorld?, onHero? }. Missing modules are skipped.
const ext = [], sys = {};
const EXT_MODULES = ['./fx/index.js', './gestures.js', './views/index.js', './powers/index.js', './progress.js', './unlocks.js', './worldselect.js', './vo.js', './netonline.js'];
let flightInputFn = null, lastState = 'boot', ending = false;
const ctx = { THREE, scene, camera, rig, seat, renderer, bus, settings, saveSettings, hands, flight, gaze, hud, way, menus, powers, heart, raids, boss, glims, choice, net, music, SFX, say, DEST, sys, kind, buildHero, HERO_ORDER, levelBuilt,
  get progress() { return progress; }, saveProgress: () => saveProgress(), get LEVELS() { return LEVELS; }, get missions() { return missions; }, get lineup() { return lineup; }, get city() { return city; }, get gfx() { return gfx; }, get avatar() { return avatar; }, get run() { return run; },
  hop: d => hop(d), pickHero: id => pickHero(id), refreshDestinations: () => refreshDestinations(), startBoard: () => startBoard(),
  getState: () => state, getWorld: () => activeWorld, getHero: () => heroId, getBuilt: () => levelBuilt[activeWorld] || null, headPos: () => headPos(), isDesk: () => desk, isPaused: () => paused, qTier: () => qTier, targets: () => powerList,
  setFlightInput: fn => { flightInputFn = fn; } };
async function loadExt() {
  const mods = await Promise.all(EXT_MODULES.map(m => import(m).catch(e => { console.warn('ext missing', m, e && e.message); return null; })));
  for (let i = 0; i < mods.length; i++) {
    const mod = mods[i]; if (!mod || !mod.init) continue;
    try { const x = await mod.init(ctx); if (x) { if (x.name) sys[x.name] = x; ext.push(x); } } catch (e) { console.warn('ext init failed', EXT_MODULES[i], e); }
  }
}
function extCall(fn, a, b) { for (const x of ext) if (x[fn]) { try { x[fn](a, b); } catch (e) { console.warn('ext ' + fn + ' failed', x.name, e); } } }
function worldLock(id) { const p = sys.progress; if (p && p.lockReason) { try { return p.lockReason(id) || null; } catch (e) {} } return null; }

// ---------- progress (local only) ----------
const PKEY = 'couchcape.progress.v1';
const progress = (() => { try { return Object.assign({ districts: [], worlds: [], pieces: [], bossWon: false }, JSON.parse(localStorage.getItem(PKEY) || '{}')); } catch (e) { return { districts: [], worlds: [], pieces: [], bossWon: false }; } })();
function saveProgress() { progress.districts = [...cleared]; try { localStorage.setItem(PKEY, JSON.stringify(progress)); } catch (e) {} }
bus.on('saveProgress', saveProgress);
progress.districts.forEach(d => cleared.add(d));

let missions = null; // missions
async function boot() {
  const [, , , cityMod, levels, , gfxMod, boardMod] = await Promise.all([
    loadHeroes(), loadFoeArt(), loadBossArt(),
    import('./art/city.js').catch(e => { console.warn('city art missing', e); return null; }),
    loadLevels(), loadMiniBossArt(),
    import('./gfx/index.js').catch(() => null),
    import('./board/index.js').catch(() => null)
  ]);
  LEVELS = levels; BoardMod = boardMod;
  miniBoss = new MiniBoss(scene, heart, raids, getFoeArt() && getFoeArt().buildEcho);
  if (gfxMod && gfxMod.initGfx) { try { gfx = gfxMod; gfx.initGfx({ scene, renderer, camera, preset: 'aurelia-day', quality: settings.perf ? 'low' : 'high' }); } catch (e) { console.warn('gfx init failed', e); gfx = null; } }
  if (cityMod && cityMod.buildCity) city = cityMod.buildCity(scene);
  else { const { buildWorld } = await import('./world.js'); buildWorld(scene); city = fallbackCity(); }
  if (gfx && gfx.upgradeCity && city.root) { try { gfx.upgradeCity(city.root); } catch (e) { console.warn('upgradeCity failed', e); } }
  // Aurelia destinations
  const spawn = city.spawn.clone();
  DEST.plaza = { id: 'plaza', name: 'Hero Plaza', sub: 'Change hero', color: '#ffd84d', pos: spawn.clone(), look: new THREE.Vector3(spawn.x, spawn.y, spawn.z - 20), world: 'aurelia' };
  for (const d of city.districts) {
    const meta = DISTRICTS[d.id] || { name: d.name, sub: '', color: '#7cf4ff' };
    const out = new THREE.Vector3(d.pos.x - spawn.x, 0, d.pos.z - spawn.z).normalize();
    const raid = d.pos.clone().addScaledVector(out, 26); raid.y = d.pos.y - 2;
    DEST[d.id] = { id: d.id, name: meta.name, sub: meta.sub, color: meta.color, pos: d.pos.clone(), look: raid.clone(), raid, world: 'aurelia' };
  }
  const ba = city.bossArena;
  DEST.boss = { id: 'boss', name: 'Silvered Ring', sub: 'Final battle', color: '#b58cff', pos: new THREE.Vector3(ba.center.x, ba.center.y + 6, ba.center.z + ba.radius * 0.7), look: ba.center.clone(), locked: true, world: 'aurelia' };
  // Seam worlds (built lazily on first visit, placed far apart)
  LEVEL_IDS.forEach((id, i) => {
    const L = LEVELS[id]; if (!L) return;
    DEST['world:' + id] = { id: 'world:' + id, name: L.name, sub: L.sub || 'Seam world', color: L.color || '#7cf4ff', world: id, offset: new THREE.Vector3(3000 * (i + 1), 0, 0), pos: null, look: null };
  });
  refreshDestinations();
  try { addSeamGates(); addSkyIsles(); } catch (e) { console.warn('gates/isles failed', e); }
  lineup = new Lineup(scene, new THREE.Vector3(spawn.x, spawn.y - 1.2, spawn.z - 6.5), spawn);
  if (gfx && gfx.setupHeroStage) { try { gfx.setupHeroStage(lineup, { cityRoot: city.root }); renderer.compile(scene, camera); gfx.setHeroStageVisible(false); renderer.compile(scene, camera); gfx.setHeroStageVisible(true); } catch (e) { console.warn('hero stage failed', e); } }
  rig.position.copy(spawn); beacon.copy(spawn);
  if (qTier) applyQuality();
  setActiveWorld('aurelia');
  try { missions = new Missions({ scene, camera, seat, rig, gaze, heart, say, progress, flight, way, raids, DEST, LEVELS, levels: levelBuilt, hop, getState: () => state, getWorld: () => activeWorld, getRun: () => run }); } catch (e) { console.warn('missions failed', e); } // missions
  await loadExt();
  try { const en = await import('./enemies.js'); if (en.setFx && sys.fx) en.setFx(sys.fx); } catch (e) { console.warn('setFx failed', e); }
  extCall('onWorld', activeWorld); refreshDestinations();
  state = 'title';
  document.getElementById('enterXR').dataset.ready = '1'; checkXR();
}
function fallbackCity() {
  return {
    update() {}, spawn: new THREE.Vector3(0, 34, 40), bossArena: { center: new THREE.Vector3(0, 70, -320), radius: 60 }, root: null,
    districts: [
      { id: 'bloom', name: 'Bloom Gardens', pos: new THREE.Vector3(120, 30, -60) }, { id: 'clockwork', name: 'Clockwork Spires', pos: new THREE.Vector3(-140, 45, -50) },
      { id: 'prism', name: 'Prism Falls', pos: new THREE.Vector3(60, 35, -190) }, { id: 'skyharbor', name: 'Skyharbor', pos: new THREE.Vector3(-60, 65, -170) }]
  };
}

// ---------- worlds ----------
function ensureLevel(id) {
  if (levelBuilt[id]) return levelBuilt[id];
  const L = LEVELS[id], d = DEST['world:' + id];
  const built = L.build(scene, d.offset.clone(), ctx);
  if (gfx && gfx.applyMaterials && built.root) { try { gfx.applyMaterials(built.root); } catch (e) { console.warn('applyMaterials failed', id, e); } }
  if (qTier && built.root) thin(built.root);
  d.pos = built.arrival.pos.clone(); d.look = built.arrival.look.clone();
  levelBuilt[id] = built; return built;
}
function setActiveWorld(id) {
  activeWorld = id;
  { const d = DEST['world:' + id], fl = (LEVELS[id] && LEVELS[id].flight) || {}; flight.cx = d && d.offset ? d.offset.x : 0; flight.cz = d && d.offset ? d.offset.z : 0; flight.bounds = fl.bounds ?? (id === 'aurelia' ? 1500 : 650); flight.minY = fl.minY ?? (id === 'paradox' ? -30 : 2); flight.maxY = fl.maxY ?? (id === 'aurelia' ? 620 : 320); }
  if (city && city.root) city.root.visible = id === 'aurelia';
  for (const k in levelBuilt) if (levelBuilt[k].root) levelBuilt[k].root.visible = k === id;
  if (gfx && gfx.setPreset) {
    const sky = id === 'aurelia' ? 'aurelia-day' : (LEVELS[id] && LEVELS[id].sky) || 'dusk';
    const map = { 'real-stars': 'space', 'neon-night': 'neon', 'dusk': id === 'paradox' ? 'paradox' : (id === 'mudlark' ? 'clay-studio' : 'dusk'), 'day': 'aurelia-day', 'aurelia-day': 'aurelia-day' };
    try { gfx.setPreset((LEVELS[id] && LEVELS[id].preset) || map[sky] || sky, { world: id }); } catch (e) {}
  }
  extCall('onWorld', id);
}
function refreshDestinations() {
  DEST.boss.locked = cleared.size < 3;
  let list;
  if (page === 'aurelia') {
    list = ['plaza', 'bloom', 'clockwork', 'prism', 'skyharbor', 'boss'].filter(k => DEST[k]).map(k => { const d = DEST[k]; return { ...d, sub: k !== 'boss' && k !== 'plaza' && cleared.has(k) ? 'Cleared ✓' : d.sub }; });
  } else {
    list = LEVEL_IDS.map(id => DEST['world:' + id]).filter(Boolean).map(d => { const why = worldLock(d.world); return { ...d, sub: why ? 'Locked' : progress.worlds.includes(d.world) ? 'Restored ✓' : d.sub, locked: !!why, lockMsg: why }; });
    if (!list.length) list = [{ id: 'none', name: 'Coming soon', sub: 'Seams sealed', color: '#cccccc', locked: true }];
  }
  way.setDestinations(list);
  const acts = [
    { action: 'page', label: page === 'aurelia' ? 'Other Worlds' : 'Aurelia', color: '#9b7bff' },
    { action: 'missions', label: 'Missions', color: '#ff4f8b' }, // missions
    { action: 'board', label: 'Board Game', color: '#ffd84d' },
    { action: 'signs', label: 'Hand Signs', color: '#ffb347' },
    { action: 'settings', label: 'Settings', color: '#7cf4ff' },
    { action: 'players', label: 'Players', color: '#ff7fb8' },
    { action: 'pause', label: 'Pause', color: '#8cff6a' }
  ];
  if (sys.views && sys.views.choose) acts.splice(1, 0, { action: 'mode', label: 'Play Style', color: '#5ad1ff' });
  way.setActions(acts);
}
function hop(dest) {
  if (dest.world && dest.world !== 'aurelia' && window.VRPass && !VRPass.ok(dest.world)) { VRPass.ask(t => bus.emit('toast', t), renderer.xr.getSession()); return; }
  if (dest.world && dest.world !== 'aurelia') { const why = worldLock(dest.world); if (why) { bus.emit('toast', why); return; } }
  if (dest.world && dest.world !== 'aurelia' && LEVELS[dest.world] && LEVELS[dest.world].preload) { try { LEVELS[dest.world].preload(renderer); } catch (e) {} }
  if (dest.world && dest.world !== 'aurelia' && !dest.keepWorld) { ensureLevel(dest.world); dest = DEST['world:' + dest.world]; }
  way.go(dest);
}

// ---------- activation: pinch / click / dwell all route here ----------
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _hp = new THREE.Vector3(), _hq = new THREE.Quaternion(), _lf = new THREE.Vector3();
function headPos() { camera.getWorldPosition(_hp); return _hp.clone(); }
function activate(fromHand) {
  initAudio();
  if (missions && missions.activate(gaze.hit)) return; // missions
  const h = gaze.hit;
  if (h && h.userData.menuAct) { menus.activate(h); return; }
  if (h && h.userData.action) { doAction(h.userData.action); return; }
  if (h && h.userData.wayButton) { if (!h.userData.dest.locked) hop(h.userData.dest); else bus.emit('toast', h.userData.dest.lockMsg || 'Clear 3 districts to unlock'); return; }
  if (h && h.userData.choice !== undefined) { const cb = choice.cb; choice.hide(); if (cb) { cb(h.userData.choice); return; } boss.reflectionChosen(h.userData.choice === 'humble'); if (h.userData.choice === 'humble') kind.push('Told the truth to your own reflection'); else say('That\'s the glass talking. Look again — honestly.'); return; }
  if (h && h.userData.heroId && state === 'select') { pickHero(h.userData.heroId); return; }
  for (const x of ext) if (x.activate) { try { if (x.activate(h, fromHand)) return; } catch (e) { console.warn('ext activate failed', x.name, e); } } // a system claims only its own hits (userData.sys === its name)
  if (h && h.userData.glimmer) { if (glims.rescue(h)) heart.addShard(); return; }
  if (h && h.userData.portal) { SFX.select(); hop(DEST['world:' + h.userData.portal]); return; }
  if (h && h.userData.beacon && run) { run.useBeacon(); return; }
  if (h && h.userData.plaque) { say(`${h.userData.plaqueTitle ? h.userData.plaqueTitle + ': ' : ''}${h.userData.plaque}`, h.userData.plaqueWho || 'How your brain got tricked', 9); h.userData.dwellTime = 99; setTimeout(() => { h.userData.dwellTime = 1.6; }, 12000); return; }
  if (h && h.userData.piece && run) { const m = run.pieces.find(p => p === h); if (m) run.collectPiece(m); return; }
  if (state === 'board' && board) { if (board.activate(h)) return; return; }
  if (state !== 'play') return;
  if (fromHand !== undefined && hands.hands[fromHand].joints['index-finger-tip']) hands.hands[fromHand].joints['index-finger-tip'].getWorldPosition(_o);
  else { camera.getWorldPosition(_o); _o.y -= 0.15; }
  gaze.dir(_d);
  if (sys.powers && sys.powers.cast) { try { if (sys.powers.cast(fromHand, _o, _d)) return; } catch (e) { console.warn('powers.cast failed', e); } }
  if (powers.cast(_o, _d)) hands.cast(fromHand, _d); if (avatar.hero && avatar.hero.cast) avatar.hero.cast();
}
function doAction(a) {
  SFX.select();
  if (a === 'page' && sys.worldselect && sys.worldselect.open) { way.hide(); sys.worldselect.open(); return; }
  if (a === 'page') { page = page === 'aurelia' ? 'seams' : 'aurelia'; refreshDestinations(); way.show(); return; }
  if (a === 'mode') { way.hide(); if (sys.views && sys.views.choose) sys.views.choose(); return; }
  way.hide();
  if (a === 'signs') menus.open('signs');
  else if (a === 'settings') menus.open('settings');
  else if (a === 'players') menus.open('players');
  else if (a === 'pause') menus.open('pause');
  else if (a === 'board') startBoard();
  else if (a === 'missions') { if (missions) missions.openBoard(); } // missions
}
bus.on('pinch', ({ i }) => { if (!way.open || gaze.hit) activate(i); });
bus.on('select', () => activate());
bus.on('pinchMid', () => { if (state === 'play' || state === 'board' || state === 'won') way.toggle(); });
bus.on('pinchRing', () => { if (state === 'play' || state === 'won') cycleView(); });
// universal gestures (gestures.js): wrist tap = menu in EVERY state, palms on chest = exit (with a confirm card)
bus.on('menu', () => {
  if (state === 'boot' || state === 'title') return;
  if (menus.group.visible) { menus.close(); return; }
  if (sys.worldselect && sys.worldselect.isOpen && sys.worldselect.isOpen()) { sys.worldselect.close(); return; }
  if (state === 'play' || state === 'board' || state === 'won') way.toggle(); else menus.open('pause');
});
bus.on('exitHold', () => {
  if (state === 'boot' || state === 'title' || choice.group.visible) return;
  menus.close(); way.hide(); SFX.select(); bus.emit('panelOpen');
  choice.show([{ label: 'Exit game', value: 'exit', color: '#ff4f8b' }, { label: 'Keep playing', value: 'stay', color: '#8cff6a' }], v => { if (v === 'exit') bus.emit('exitGame'); });
});
bus.on('palmLook', () => { if (state === 'play' || state === 'board' || state === 'won') way.toggle(); });

function pickHero(id) {
  if (window.VRPass && !VRPass.ok(id)) { VRPass.ask(t => bus.emit('toast', t), renderer.xr.getSession()); return; } // VR pass, asleep until Jan 1 2027
  heroId = id; powers.setHero(id); lineup.choose(id); SFX.container(); setAvatar(id);
  hands.setHero(id); // hero gauntlets (herohands.js)
  say(LINES.picked(heroName(id)));
  state = 'play'; net.out.h = id; extCall('onHero', id);
  setTimeout(() => say(LINES.wayfinder), 6500);
  setTimeout(() => bus.emit('toast', sys.gestures ? 'Tap your wrist for the menu. Hold one hand flat, palm down, to fly.' : 'Hands can rest: squeeze a fist to fly. Thumb + middle finger opens the map.'), 11000);
  if (Object.keys(LEVELS).length) setTimeout(() => say(LINES.seams), 16000);
  refreshDestinations();
}

// ---------- board game ----------
function startBoard() {
  if (window.VRPass && !VRPass.ok('board')) { VRPass.ask(t => bus.emit('toast', t), renderer.xr.getSession()); return; }
  if (!BoardMod || !BoardMod.BoardGame) { bus.emit('toast', 'Board game unavailable in this build'); return; }
  if (!heroId) { bus.emit('toast', 'Pick a hero first'); return; }
  raids.clear(); boss.stop(); miniBoss.stop();
  if (!board) board = new BoardMod.BoardGame({ scene, camera, rig, seat, gaze, hands, bus, settings, buildHero, heroIds: HERO_ORDER, say });
  state = 'board'; flight.speed = 0;
  if (lineup && lineup.group) lineup.group.visible = false;
  board.setup({ heroId });
}
bus.on('boardLeave', () => stopBoard());
bus.on('boardEnd', ({ won }) => { if (won) heart.addShard(); say(won ? 'What a team! Aurelia shines because you all gave.' : 'The glass won this round. Want a rematch? Tap your wrist and pick Board Game.'); });
function stopBoard() { if (board) board.stop(); state = 'play'; }

// ---------- story / mission events ----------
bus.on('arrived', d => {
  beacon.copy(d.pos);
  if (d.keepWorld && run) { run.arrivedAtZone(); return; }
  if (state === 'board') stopBoard();
  if (d.world && d.world !== 'aurelia') {
    setActiveWorld(d.world); raids.clear(); boss.stop(); miniBoss.stop();
    if (run) run.dispose();
    const built = ensureLevel(d.world);
    run = new WorldRun(scene, { id: d.world, name: LEVELS[d.world].name, color: LEVELS[d.world].color }, built, { raids, glims, heart, say, miniBoss, progress, headPos, hop });
    say(`Welcome to ${LEVELS[d.world].name}.`);
    setTimeout(() => { if (run && activeWorld === d.world) run.startZone(); }, 2500);
    if (state === 'select') state = 'play';
    return;
  }
  if (activeWorld !== 'aurelia') { setActiveWorld('aurelia'); if (run) { run.dispose(); run = null; } miniBoss.stop(); }
  if (d.id === 'plaza') { state = 'select'; raids.clear(); boss.stop(); say('Want to try a different hero? Look at one and pinch.'); return; }
  if (state === 'select') state = 'play';
  if (d.id === 'boss') { raids.clear(); boss.start(city.bossArena.center); say('There it is. The Ever-Glass. Every reflection it stole made it bigger.'); return; }
  boss.stop();
  const meta = DISTRICTS[d.id];
  if (meta && !cleared.has(d.id)) {
    raids.spawn(d.id, DEST[d.id].raid, meta.foes);
    if (!glims.list.some(g => g.userData.id === d.id)) glims.spawn(d.id, d.pos.clone().lerp(DEST[d.id].raid, 0.35).add(new THREE.Vector3(5, -1.5, 0)), meta.color);
    say(cleared.size === 0 ? LINES.firstRaid : `${meta.name} is under attack! Seal every Echo.`);
  } else if (meta) say(`${meta.name} is safe. Nice work.`);
});
bus.on('raidClear', id => {
  if (id === 'boss') return;
  if (run && run.onRaidClear(id)) return;
  if (!DISTRICTS[id]) return;
  cleared.add(id); heart.addShard(); SFX.container(); saveProgress();
  const meta = DISTRICTS[id]; say(`${meta.name} is free! ${meta.fact}`, 'Odessa', 9);
  // LIFE OVER MONEY: a gleaming treasure vs. a stranger who needs help — the world remembers
  setTimeout(() => {
    if (state !== 'play' || choice.group.visible) return;
    say('Look — a chest of glimmering treasure… and someone over there who lost their way home. You only have time for one.', 'Odessa', 7);
    choice.show([{ label: 'Grab the treasure (+50 ✦)', value: 'money', color: '#ffd84d' }, { label: 'Help them get home', value: 'heart', color: '#ff4f8b' }], v => {
      if (v === 'money') { heart.addSparks(50); progress.money = (progress.money || 0) + 1; say('Shiny! …They\'ll find their own way, probably.', 'Odessa', 4); }
      else { heart.addShard(); heart.heal(1); kind.push(`Helped a stranger home in ${meta.name}`); progress.heart = (progress.heart || 0) + 1; say('They\'re home safe. You can\'t buy that feeling — and look: a Heart Shard.', 'Odessa', 6); }
      saveProgress();
    });
  }, 9800);
  refreshDestinations();
  if (cleared.size === 3) setTimeout(() => { if (!boss.active && state === 'play') say(LINES.bossUnlocked); }, 9500);
});
bus.on('miniBossWon', name => { say(`${name} is sealed!`); if (run) { setTimeout(() => run && run.finish(), 2500); } });
bus.on('worldCleared', id => { if (!progress.worlds.includes(id)) progress.worlds.push(id); heart.addShard(); saveProgress(); refreshDestinations(); setTimeout(() => say(LINES.worldDone(LEVELS[id].name)), 7500); });
bus.on('taunt', t => say(LINES.taunt(t), 'Echo', 3));
bus.on('rescued', id => kind.push('Rescued a lost Glimmerling'));
bus.on('wave', () => { if (glims.waveBack(headPos()) > 0) { SFX.spark(); bus.emit('toast', 'They waved back! 👋'); } });
bus.on('capeSpread', () => { if (state !== 'play') return; flight.cruise = !flight.cruise; SFX.container(); bus.emit('toast', flight.cruise ? 'Cape spread — gliding! (spread again to land)' : 'Cape folded'); });
bus.on('bossReflection', () => {
  say(LINES.reflection);
  choice.show([{ label: 'I\'m better than everyone', value: 'ego', color: '#c9a7ff' }, { label: 'I\'m still learning — and that\'s okay', value: 'humble', color: '#ff4f8b' }]);
});
bus.on('bossWon', () => { progress.bossWon = true; saveProgress(); say(LINES.win, 'Odessa', 9);
  setTimeout(() => say(kind.length ? `Your kind acts today: ${kind.slice(-5).join(' · ')}. That\'s the real power.` : 'Next time, look for someone to help along the way. That\'s the real power.', 'Odessa', 10), 9500); state = 'won'; bus.emit('toast', 'AURELIA IS FREE!'); setTimeout(() => { state = 'play'; }, 12000); });
bus.on('knockout', left => { SFX.ko(); bus.emit('toast', left >= 0 ? 'Wobbled! Back to the Beacon…' : 'Starting fresh!'); });
bus.on('respawn', () => { rig.position.copy(beacon); flight.speed = 0; raids.hideOrbs(); });
bus.on('newContainer', () => { SFX.container(); bus.emit('toast', 'New heart container!'); });
bus.on('extraComeback', () => bus.emit('toast', 'Second Wind earned!'));
bus.on('sealed', () => bus.emit('toast', 'Sealed! +10 ✦'));
// settings / menu events
bus.on('setVoice', on => setVoice(on));
bus.on('say', ({ who, secs }) => { if (who === 'Odessa' || who === 'Glimmerling' || who === 'How your brain got tricked') music.duck(0.55, Math.min(secs, 8)); });
bus.on('musicVol', v => music.setVolume(v));
bus.on('heightOffset', v => { seat.position.y = v; });
bus.on('perfMode', on => { if (on && qTier === 0) { qTier = 1; applyQuality(); } else if (!on && qTier > 0) bus.emit('toast', 'Full scenery returns next time you start the game'); });
bus.on('recenter', () => { _e.setFromQuaternion(camera.quaternion, 'YXZ'); flight.yawBias = _e.y; bus.emit('toast', 'View recentered'); });
bus.on('exitGame', () => { menus.close(); const s = renderer.xr.getSession(); if (s) { if (ending) return; ending = true; try { s.end().catch(() => {}); } catch (e) {} } else { $('intro').hidden = false; state = 'title'; } });
const _e = new THREE.Euler();

// ---------- your hero's body + camera views (chase / over-the-shoulder / first-person) ----------
const VIEWS = ['chase', 'shoulder', 'first'], VIEW_NAMES = { chase: 'Chase view', shoulder: 'Over the shoulder', first: 'First person' };
const avatar = { holder: new THREE.Group(), tilt: new THREE.Group(), hero: null, view: VIEWS.includes(settings.view) ? settings.view : 'chase', snap: true };
avatar.holder.add(avatar.tilt); avatar.holder.visible = false; rig.add(avatar.holder);
const _av = new THREE.Vector3();
function setAvatar(id) { if (sys.views && sys.views.ownsAvatar) return; if (avatar.hero) avatar.tilt.remove(avatar.hero.group); avatar.hero = buildHero(id); avatar.hero.group.position.set(0, -0.95, 0); avatar.tilt.add(avatar.hero.group); avatar.snap = true; }
function cycleView() { if (sys.views && sys.views.cycle) { sys.views.cycle(); return; } avatar.view = VIEWS[(VIEWS.indexOf(avatar.view) + 1) % VIEWS.length]; settings.view = avatar.view; saveSettings(); avatar.snap = true; SFX.select(); bus.emit('toast', VIEW_NAMES[avatar.view]); }
function updateAvatar(dt, t) {
  if (sys.views && sys.views.ownsAvatar) { avatar.holder.visible = false; return; }
  const show = !!avatar.hero && avatar.view !== 'first' && (state === 'play' || state === 'won') && !way.open && !menus.group.visible;
  avatar.holder.visible = show; if (!show) { avatar.snap = true; return; }
  const sh = avatar.view === 'shoulder', dist = sh ? 2.1 : 4.2, drop = sh ? 0.7 : 1.25, side = sh ? 0.75 : 0;
  const b = flight.yawBias, fx = -Math.sin(b), fz = -Math.cos(b);
  _av.copy(camera.position).add(seat.position);
  _av.x += fx * dist - fz * side; _av.z += fz * dist + fx * side; _av.y -= drop;
  if (avatar.snap) { avatar.holder.position.copy(_av); avatar.snap = false; } else avatar.holder.position.lerp(_av, Math.min(1, dt * 5));
  avatar.holder.rotation.y = b + Math.PI;
  const k = Math.min(1, flight.speed / 12), e = Math.min(1, dt * 4);
  avatar.tilt.rotation.x += (k * 1.2 - avatar.tilt.rotation.x) * e;                 // lean into a flying pose with speed
  avatar.tilt.rotation.z += (THREE.MathUtils.clamp(-flight.turnVel * 0.6, -0.5, 0.5) - avatar.tilt.rotation.z) * e; // bank into turns
  avatar.tilt.position.y = Math.sin(t * 1.3) * 0.06;
  avatar.hero.update(dt, t);
}

// ---------- Seam Gates over the plaza (visible doors to the other worlds) + far Sky Isles (a much bigger sky) ----------
const portals = [];
function addSeamGates() {
  const ids = LEVEL_IDS.filter(id => DEST['world:' + id]);
  ids.forEach((id, i) => {
    const d = DEST['world:' + id], g = makeBeacon(new THREE.Color(d.color || '#7cf4ff').getHex());
    const a = (i - (ids.length - 1) / 2) * 0.42;
    g.position.set(city.spawn.x + Math.sin(a) * 30, city.spawn.y + 9, city.spawn.z - Math.cos(a) * 30); g.scale.setScalar(2.2);
    g.lookAt(city.spawn.x, city.spawn.y + 2, city.spawn.z);
    g.userData = { gazeable: true, dwell: true, dwellTime: 1.6, portal: id };
    const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
    x.fillStyle = 'rgba(255,255,255,0.94)'; x.fillRect(0, 0, 512, 128); x.strokeStyle = d.color || '#7cf4ff'; x.lineWidth = 12; x.strokeRect(6, 6, 500, 116);
    x.fillStyle = '#10213a'; x.font = '700 54px Inter, system-ui, sans-serif'; x.textAlign = 'center'; x.fillText(d.name || id, 256, 84);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshBasicMaterial({ map: tx, fog: false, toneMapped: false, side: THREE.DoubleSide })); lab.position.y = -2.2; g.add(lab);
    city.root.add(g); portals.push(g);
  });
}
function addSkyIsles() {
  const isleGeo = new THREE.ConeGeometry(1, 1.5, 14, 7).rotateX(Math.PI).translate(0, -0.75, 0);
  { // weathered rock: lumpy strata with a warm-to-shadow gradient toward the tip (was a flat 7-sided cone)
    const P = isleGeo.attributes.position, col = new Float32Array(P.count * 3), c0 = new THREE.Color(0xd9a878), c1 = new THREE.Color(0x6e4a3c), c = new THREE.Color();
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), d = -y / 1.5, a = Math.atan2(z, x);
      const k = 1 + (Math.sin(a * 3 + y * 7) * 0.16 + Math.sin(a * 7 - y * 13) * 0.08 + Math.sin(y * 21) * 0.05) * Math.min(1, d * 3 + 0.25);
      P.setXYZ(i, x * k, y, z * k); c.copy(c0).lerp(c1, Math.min(1, d * 1.15)).multiplyScalar(0.88 + 0.12 * Math.sin(y * 26 + a * 2)); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    isleGeo.setAttribute('color', new THREE.BufferAttribute(col, 3)); isleGeo.computeVertexNormals();
  }
  const N = 70, rock = new THREE.InstancedMesh(isleGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95 }), N);
  const top = new THREE.InstancedMesh(new THREE.SphereGeometry(1.06, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.16, 1), new THREE.MeshStandardMaterial({ color: 0x5fc257, roughness: 0.9 }), N);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(); let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) {
    const a = rnd() * Math.PI * 2, r = 520 + rnd() * 1150, s = 24 + rnd() * rnd() * 110;
    p.set(Math.cos(a) * r, -20 + rnd() * 520, Math.sin(a) * r); q.setFromEuler(e.set(0, rnd() * 6.28, 0)); sc.set(s, s * (0.7 + rnd() * 0.9), s);
    rock.setMatrixAt(i, m.compose(p, q, sc)); top.setMatrixAt(i, m.compose(p, q, sc.set(s, s * 0.6, s)));
  }
  rock.frustumCulled = top.frustumCulled = false; city.root.add(rock, top);
}

// ---------- desktop testing controls ----------
const keys = {}; let yaw = 0, pitch = 0;
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (!desk) return;
  if (e.code === 'KeyT') way.toggle();
  if (e.code === 'Space') activate();
  if (e.code === 'KeyR') { if (state === 'board') { if (board && board.rollKey) board.rollKey(); } else bus.emit('recenter'); }
  if (e.code === 'KeyC') flight.cruise = !flight.cruise;
  if (e.code === 'KeyV') cycleView();
  if (e.code === 'KeyB') startBoard();
  if (e.code === 'Escape') menus.open('pause');
  if (e.code === 'KeyM') bus.emit('menu');
  if (e.code === 'KeyX') bus.emit('exitHold');
  if (/^Digit[1-9]$/.test(e.code) && state === 'select' && HERO_ORDER[+e.code.slice(5) - 1]) pickHero(HERO_ORDER[+e.code.slice(5) - 1]);
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('mousemove', e => { if (document.pointerLockElement !== renderer.domElement) return; yaw -= e.movementX * 0.0025; pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.0025, -1.2, 1.2); camera.rotation.set(pitch, yaw, 0, 'YXZ'); });
renderer.domElement.addEventListener('click', () => { if (!desk) return; if (document.pointerLockElement !== renderer.domElement) { renderer.domElement.requestPointerLock?.(); } activate(); });

// ---------- intro / session start ----------
const $ = id => document.getElementById(id);
$('optReduce').checked = settings.reduceEffects; $('optComfort').value = settings.comfort; $('optDiff').value = settings.difficulty;
if ($('optVoice')) $('optVoice').checked = settings.voice !== false;
if ($('optHandsFree')) $('optHandsFree').checked = !!settings.handsFree;
if ($('optPerf')) $('optPerf').checked = !!settings.perfMode;
function applyOpts() {
  settings.reduceEffects = $('optReduce').checked; settings.comfort = $('optComfort').value; settings.difficulty = $('optDiff').value;
  if ($('optVoice')) settings.voice = $('optVoice').checked; if ($('optHandsFree')) settings.handsFree = $('optHandsFree').checked;
  if ($('optPerf')) { settings.perfMode = $('optPerf').checked; if (settings.perfMode && qTier === 0) { qTier = 1; applyQuality(); } }
  setVoice(settings.voice !== false); saveSettings(); heart.reset(true);
}
function begin() { applyOpts(); initAudio(); $('intro').hidden = true; state = 'select'; bus.emit('panelOpen'); say(LINES.welcome);
  if (!navigator.onLine) setTimeout(() => bus.emit('toast', 'Offline: solo play works'), 4000); }
const xrBtn = $('enterXR');
function checkXR() {
  if (!xrBtn.dataset.ready) return;
  if (navigator.xr) navigator.xr.isSessionSupported('immersive-vr').then(ok => { xrBtn.disabled = !ok; xrBtn.textContent = ok ? 'Enter VR' : 'VR not available here'; });
  else xrBtn.textContent = 'VR not available here';
}
xrBtn.onclick = async () => {
  let session;
  try { session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local', 'hand-tracking', 'layers'] }); await renderer.xr.setSession(session); }
  catch (e) { console.warn('VR start failed', e); xrBtn.textContent = 'VR could not start. Tap to try again'; return; }
  // Focus loss (system menu, guardian, etc.): stop input + simulation, keep rendering; show Pause on return.
  session.addEventListener('visibilitychange', () => { const was = paused; paused = session.visibilityState !== 'visible'; if (was && !paused && state !== 'title') menus.open('pause'); });
  session.addEventListener('end', () => { ending = false; $('intro').hidden = false; state = 'title'; menus.close(); choice.hide(); });
  ending = false;
  const ref = renderer.xr.getReferenceSpace(); if (ref && ref.addEventListener) ref.addEventListener('reset', () => { flight.yawBias = 0; }); // system recenter
  begin(); net.join('aurelia');
};
$('enterDesk').onclick = () => { desk = true; $('deskHelp').hidden = false; begin(); net.join('aurelia'); };
$('enterDesk').disabled = true; $('enterDesk').textContent = 'Loading Aurelia…';
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
addEventListener('pagehide', () => net.leave());
document.addEventListener('visibilitychange', () => { if (document.hidden && state !== 'title' && !renderer.xr.isPresenting) menus.open('pause'); });

net.avatar = id => buildHero(HERO_ORDER.includes(id) ? id : 'ribbon', { lod: 1 });

// ---------- auto quality guard ----------
let qTier = settings.perfMode ? 1 : 0, qAcc = 0, qN = 0, qCool = 6;
function thin(root) { const keep = [1, 0.6, 0.35][qTier]; root.traverse(o => { if (o.isInstancedMesh) { if (o.userData.fullCount === undefined) o.userData.fullCount = o.count; o.count = Math.max(1, Math.floor(o.userData.fullCount * keep)); } }); }
function applyQuality() { if (city && city.root) thin(city.root); for (const k in levelBuilt) if (levelBuilt[k].root) thin(levelBuilt[k].root); if (gfx && gfx.setShadowQuality) try { gfx.setShadowQuality(qTier >= 1 ? 'off' : 'auto'); } catch (e) {} }
function qualityGuard(dt) {
  if (!renderer.xr.isPresenting || qTier >= 2) return;
  qAcc += dt; qN++; qCool -= dt;
  if (qAcc >= 2) { const avg = qAcc / qN; qAcc = 0; qN = 0; if (avg > 1 / 66 && qCool <= 0) { qTier++; qCool = 6; applyQuality(); console.info('quality tier', qTier); } }
}

// ---------- loop ----------
const clock = new THREE.Clock(); let time = 0, autoT = 0, restT = 0;
const gazeList = [], powerList = [];
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05); time += dt;
  if (state !== lastState) { lastState = state; extCall('onState', state); }
  if (city && activeWorld === 'aurelia') city.update(dt, time);
  if (lineup) { lineup.group.visible = (state === 'select' || state === 'title' || state === 'boot') && activeWorld === 'aurelia'; if (lineup.group.visible) lineup.update(dt, time); if (gfx && gfx.setHeroStageVisible) gfx.setHeroStageVisible(lineup.group.visible); }
  qualityGuard(dt);
  if (state !== 'title' && state !== 'boot') { const th = musicTheme(); if (th !== musicLast.t) { musicLast.t = th; music.setTheme(th); } const mi = boss.active || (miniBoss && miniBoss.active) ? 1 : raids.alive > 0 ? 0.75 : 0.15; if (mi !== musicLast.i) { musicLast.i = mi; music.setIntensity(mi); } music.update(dt); }
  if (state !== 'title' && state !== 'boot') { restT += dt; if (restT > 1800) { restT = 0; say('You\'ve been playing for 30 minutes. Great time to stretch, blink and grab some water — your progress is saved.', 'Odessa', 8); } }
  if (gfx && gfx.update) gfx.update(dt, time, camera);
  if (activeWorld === 'aurelia') for (const g of portals) g.update(time);
  if (state === 'boot' || state === 'title') { renderer.render(scene, camera); return; }
  hands.flatOn = desk && (sys.views && sys.views.ownsAvatar ? !!sys.views.flatArms : avatar.view === 'first') && (state === 'play' || state === 'won') && !paused && !menus.group.visible && !way.open; // first-person hero arms on a screen
  if (!paused && !menus.group.visible) {
    _lf.set(0, 0, -1).applyQuaternion(camera.quaternion);
    hands.update(camera.position, _lf, dt, powers, flight);
    const flying = (state === 'play' || state === 'won') && !way.open;
    flight.input = flying ? Math.max(flightInputFn ? flightInputFn(hands.thrust()) : hands.thrust(), keys.KeyW ? 1 : 0) : 0;
    if (keys.KeyS) flight.input = 0;
    flight.boost = flying && (hands.boost() || !!keys.ShiftLeft);
    flight.update(dt);
    updateAvatar(dt, time);
    camera.getWorldPosition(_hp); camera.getWorldQuaternion(_hq); camera.getWorldDirection(_d);
    powerList.length = 0;
    for (const t of raids.list) powerList.push(t);
    if (boss.active) for (const t of boss.targets) powerList.push(t);
    if (miniBoss && miniBoss.active) for (const t of miniBoss.targets) powerList.push(t);
    if (missions) for (const t of missions.powerTargets) powerList.push(t); // missions
    { const b = levelBuilt[activeWorld]; if (b && b.targets) for (const t of b.targets) powerList.push(t); }
    for (const x of ext) if (x.targets) for (const t of x.targets) powerList.push(t);
    powers.targets = powerList;
    powers.update(dt);
    if (state === 'play' && (settings.handsFree || (!desk && !hands.anyTracked()))) {
      const t = powers.assist(_hp, _d); autoT = t ? autoT + dt : 0;
      if (autoT > 0.9) { autoT = 0; _o.copy(_hp); _o.y -= 0.15; powers.cast(_o, _d); }
    }
    raids.update(dt, time, _hp);
    boss.update(dt, time, _hp, _d);
    if (miniBoss) miniBoss.update(dt, time, _hp);
    if (run) run.update(dt, time, _hp);
    if (missions) missions.update(dt, time, _hp, _d); // missions
    for (const x of ext) if (x.update) { try { x.update(dt, time); } catch (e) { if (!x._warned) { x._warned = 1; console.warn('ext update failed', x.name, e); } } }
    if (state === 'board' && board) board.update(dt, time);
    glims.update(dt, _hp);
    heart.update(dt);
    net.update(dt, _hp, _hq);
  } else { hands.update(camera.position, _lf.set(0, 0, -1).applyQuaternion(camera.quaternion), dt, powers, flight); }
  for (const x of ext) if (x.always) { try { x.always(dt, time); } catch (e) { if (!x._warnedA) { x._warnedA = 1; console.warn('ext always failed', x.name, e); } } } // gestures etc: run in every state, paused or not
  // gaze targets: UI first, then world interactables
  gazeList.length = 0;
  if (menus.group.visible) for (const m of menus.gazeTargets) gazeList.push(m);
  else {
    if (way.open) for (const m of way.gazeTargets) gazeList.push(m);
    if (choice.group.visible) for (const m of choice.buttons) gazeList.push(m);
    if (state === 'select' && lineup) for (const m of lineup.hitTargets) gazeList.push(m);
    if (state === 'play') { if (activeWorld === 'aurelia') for (const m of portals) gazeList.push(m); for (const m of glims.targets) gazeList.push(m); if (run) for (const m of run.gazeTargets) gazeList.push(m); }
    if (state === 'play' && missions) for (const m of missions.gazeTargets) gazeList.push(m); // missions
    if (state === 'play') { const b = levelBuilt[activeWorld]; if (b && b.gazeTargets) for (const m of b.gazeTargets) gazeList.push(m); }
    for (const x of ext) { let g = x.gazeTargets; if (typeof g === 'function') { try { g = g(); } catch (e) { g = null; } } if (g) for (const m of g) gazeList.push(m); }
    if (state === 'board' && board) for (const m of board.gazeTargets) gazeList.push(m);
  }
  gaze.targets = gazeList;
  gaze.update(dt);
  if (lineup) lineup.setHover(state === 'select' && gaze.hit && gaze.hit.userData.heroId ? gaze.hit.userData.heroId : null);
  way.update(dt);
  hud.update(dt);
  renderer.render(scene, camera);
});

// QA hooks (only with ?qa) — automated tests drive the full game loop.
if (['localhost', '127.0.0.1'].includes(location.hostname) && location.search.includes('qa')) {
  window.__cc = { ctx, ext, sys, bus, hands, flight, way, DEST, raids, boss, powers, heart, glims, choice, cleared, pickHero, activate, rig, camera, gaze, menus, hop, doAction, progress, startBoard,
    get run() { return run; }, get miniBoss() { return miniBoss; }, get board() { return board; }, get state() { return state; }, get LEVELS() { return LEVELS; } };
  window.__ccInfo = () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures });
}

// offline app shell (PWA / store packaging)
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {});

boot().then(() => { $('enterDesk').disabled = false; $('enterDesk').textContent = 'Play on this screen';
    // Store PWA: launch straight into VR, but only when the browser says a real user gesture is active (a scripted click is refused)
    if ('getDigitalGoodsService' in window && navigator.xr && navigator.userActivation && navigator.userActivation.isActive) navigator.xr.isSessionSupported('immersive-vr').then(ok => { if (ok) xrBtn.click(); }).catch(() => {}); })
  .catch(e => { console.error('boot failed', e); $('enterDesk').textContent = 'Load error — refresh'; });
