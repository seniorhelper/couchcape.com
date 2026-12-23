// Online play over a small WebSocket room relay (4-letter codes, 2 to 4 players). OFF unless settings.relayUrl is set.
// Sends head and both hand poses at 15 Hz plus hero, play mode and world; friends are shown only in the same world.
// Game events are host-authoritative. No text or voice chat, no names.
// Protocol and relay adapted from the Lap Planet ("Tiny Earth") relay, same owner.
//   ctx.sys.netonline.host() / .join('CFHJ') / .leave() / .code / .players / .isHost() / .sendWorld(data)   bus 'netEvent' data
import { bus, settings } from './core.js';

const CODE_RE = /^[CFHJKMNPRTWX]{4}$/;
const WORLDS = ['aurelia', 'metro', 'ocean', 'shatterbelt', 'mudlark', 'summit', 'lumen', 'paradox', 'orbit'];
const MODES = ['body', 'hand', 'toy'];
const urlOk = u => typeof u === 'string' && (/^wss:\/\/[^\s]+$/.test(u) || /^ws:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/\S*)?$/.test(u));

// ---- the link ----
let ws = null, url = '', code = '', token = '', seat = -1, hostSeat = -1, players = [], retries = 0, hb = 0, wanted = null;
let onPose = null, onGone = null;
const boardFns = new Set(), boardIds = new Map(); // seat -> board player id
const raw = o => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };

function open(intent) {
  close(false); wanted = intent;
  try { ws = new WebSocket(url); } catch (e) { bus.emit('toast', 'Online play is not available right now.'); return; }
  const me = ws;
  me.onopen = () => { raw(wanted); hb = setInterval(() => raw({ t: 'hb' }), 5000); };
  me.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } try { receive(m); } catch (x) { console.warn('netonline message', x); } };
  me.onclose = () => {
    if (ws !== me) return;
    clearInterval(hb); ws = null;
    if (token && retries < 5) { retries++; setTimeout(() => { if (!ws && token) open({ t: 'rejoin', c: code, s: seat, k: token }); }, 2000); return; }
    reset(); bus.emit('toast', 'Online play ended. You can keep playing solo.'); bus.emit('netStatus', { online: false });
  };
}
function close(bye) { clearInterval(hb); if (ws) { const w = ws; ws = null; if (bye) { try { w.send('{"t":"bye"}'); } catch (e) { /* gone */ } } try { w.close(); } catch (e) { /* gone */ } } }
function reset() { code = token = ''; seat = hostSeat = -1; players = []; retries = 0; boardIds.clear(); onGone?.(-1); }

function presence(list) {
  const here = new Set(list.filter(p => p[1]).map(p => p[0]));
  for (const [s] of players) if (!here.has(s)) { onGone?.(s); const id = boardIds.get(s); if (id) { boardIds.delete(s); for (const f of boardFns) f({ t: 'bbye', id }, s); } }
  players = list.filter(p => p[1]);
}
function receive(m) {
  if (!m || typeof m !== 'object') return;
  if (m.t === 'room' && CODE_RE.test(m.c) && Array.isArray(m.p)) {
    const fresh = !token; code = m.c; token = String(m.k); seat = m.s | 0; hostSeat = m.h | 0; retries = 0; presence(m.p);
    if (fresh) bus.emit('toast', seat === hostSeat ? `Room code: ${code.split('').join(' ')}` : 'Joined your friends!');
    bus.emit('netStatus', { online: true, code, host: seat === hostSeat });
  } else if (m.t === 'pl' && Array.isArray(m.p)) { hostSeat = m.h | 0; presence(m.p); bus.emit('netStatus', { online: true, code, host: seat === hostSeat }); }
  else if (m.t === 'pose' && typeof m.p === 'string' && m.s !== seat) onPose?.(m.s | 0, m.p);
  else if (m.t === 'ev' && m.d && m.s !== seat) {
    if (m.d.k === 'board' && m.d.m && typeof m.d.m === 'object') {
      if (m.d.m.t === 'bstate' && m.s !== hostSeat) return;
      if (typeof m.d.m.id === 'string') boardIds.set(m.s, m.d.m.id);
      for (const f of boardFns) f(m.d.m, m.s);
    } else if (m.d.k === 'world' && m.s === hostSeat) bus.emit('netEvent', m.d.d);
  } else if (m.t === 'err') {
    const why = { notfound: 'No room with that code.', full: 'That room is full.', gone: 'That room has closed.', busy: 'Online play is busy. Try again soon.' }[m.e] || 'Online play is not available right now.';
    token = ''; close(false); reset(); bus.emit('toast', why); bus.emit('netStatus', { online: false });
  }
}

// board.js asks for this when the table opens: null unless we are in a room with friends
export function onlineBoard() {
  if (!token || players.length < 2) return null;
  return {
    role: seat === hostSeat ? 'host' : 'guest', peers: players.length - 1,
    transport: { send: m => raw({ t: 'ev', d: { k: 'board', m } }), on: f => boardFns.add(f), off: f => boardFns.delete(f) }
  };
}

// ---- pose packing: 21 floats (head, left hand, right hand) + hero, mode, world, hand flags ----
const BYTES = 90; // a multiple of 3, so base64 has no padding (the relay refuses '=')
const tx = new DataView(new ArrayBuffer(BYTES)), rx = new DataView(new ArrayBuffer(BYTES));
function pack(msg, heroIndex) {
  let o = 0; const f = a => { for (let i = 0; i < 7; i++) { tx.setFloat32(o, a ? a[i] : 0, true); o += 4; } };
  for (let i = 0; i < 3; i++) { tx.setFloat32(o, msg.p[i], true); o += 4; }
  for (let i = 0; i < 4; i++) { tx.setFloat32(o, msg.q[i], true); o += 4; }
  f(msg.hl); f(msg.hr);
  tx.setUint8(84, heroIndex < 0 ? 255 : heroIndex); tx.setUint8(85, Math.max(0, MODES.indexOf(msg.m))); tx.setUint8(86, Math.max(0, WORLDS.indexOf(msg.w))); tx.setUint8(87, (msg.hl ? 1 : 0) | (msg.hr ? 2 : 0));
  let s = ''; for (let i = 0; i < BYTES; i++) s += String.fromCharCode(tx.getUint8(i));
  return btoa(s);
}
function unpack(text, heroes) {
  let s; try { s = atob(text); } catch (e) { return null; }
  if (s.length !== BYTES) return null;
  for (let i = 0; i < BYTES; i++) rx.setUint8(i, s.charCodeAt(i));
  const read = (o, n) => Array.from({ length: n }, (_, i) => rx.getFloat32(o + i * 4, true));
  const flags = rx.getUint8(87), h = heroes[rx.getUint8(84)];
  return { p: read(0, 3), q: read(12, 4), hl: flags & 1 ? read(28, 7) : null, hr: flags & 2 ? read(56, 7) : null, m: MODES[rx.getUint8(85)] || 'body', w: WORLDS[rx.getUint8(86)] || 'aurelia', h };
}

export function init(ctx) {
  const net = ctx.net, heroes = () => ctx.HERO_ORDER || [];
  const bufL = [0, 0, 0, 0, 0, 0, 0], bufR = [0, 0, 0, 0, 0, 0, 0], v = new ctx.THREE.Vector3(), q = new ctx.THREE.Quaternion();
  const ids = s => 'p' + s;
  onPose = (s, text) => { const d = unpack(text, heroes()); if (d) net.onMsg({ t: 'state', id: ids(s), ...d }); };
  onGone = s => { if (s < 0) { for (const id of [...net.peers.keys()]) net.drop(id); } else net.drop(ids(s)); };
  const adapter = () => ({
    send: msg => { if (msg.t === 'state') raw({ t: 'pose', p: pack(msg, heroes().indexOf(ctx.getHero?.())) }); },
    close: () => { token = ''; close(true); reset(); }
  });
  bus.on('netStatus', s => { try { if (!s.online && net.online) net.useAdapter(null); } catch (e) { console.warn('netonline status', e); } }); // back to same-device play
  function start(intent) {
    if (!urlOk(settings.relayUrl)) { bus.emit('toast', 'Online play is not set up yet.'); return false; }
    url = settings.relayUrl; if (net.online) net.useAdapter(null);
    net.useAdapter(adapter()); token = ''; open(intent); return true;
  }
  function hand(i, buf) {
    const st = ctx.hands?.state?.[i]; if (!st || !st.tracked) return null;
    st.pos.toArray(buf, 0);
    const w = ctx.hands.hands?.[i]?.joints?.wrist; if (w) w.getWorldQuaternion(q); else q.identity();
    q.toArray(buf, 3); return buf;
  }
  // optional test entry: ?room=host or ?room=CFHJ (only does anything when settings.relayUrl is set)
  const asked = (new URLSearchParams(location.search).get('room') || '').toUpperCase();
  if (urlOk(settings.relayUrl) && (asked === 'HOST' || CODE_RE.test(asked))) setTimeout(() => start(asked === 'HOST' ? { t: 'host' } : { t: 'join', c: asked }), 500);
  let t = 0;
  return {
    name: 'netonline',
    get available() { return urlOk(settings.relayUrl); },
    get code() { return code; },
    get players() { return players.length; },
    isHost: () => !token || seat === hostSeat,
    host: () => start({ t: 'host' }),
    join: c => { c = String(c || '').toUpperCase(); if (!CODE_RE.test(c)) { bus.emit('toast', 'No room with that code.'); return false; } return start({ t: 'join', c }); },
    leave: () => { if (net.online) net.useAdapter(null); },
    sendWorld: data => { if (token && seat === hostSeat) raw({ t: 'ev', d: { k: 'world', d: data } }); },
    always(dt) { // keep the outgoing state current (also used by same-device play)
      t -= dt; if (t > 0 || !net.adapter) return; t = 1 / 20;
      net.out.w = ctx.getWorld?.() || 'aurelia'; net.out.m = MODES.includes(settings.playMode) ? settings.playMode : 'body';
      const h = ctx.getHero?.(); if (h) net.out.h = h;
      net.out.hl = hand(0, bufL); net.out.hr = hand(1, bufR);
    }
  };
}
