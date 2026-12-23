// Skyboard networking hooks. The transport is either a BroadcastChannel (two tabs on one machine) or the online room
// from src/netonline.js ({ send, on, off }), so the game code never changes.
//
// Model: HOST-AUTHORITATIVE. The host runs the rules engine. After every rules call it broadcasts
//   { t:'bstate', id, seq, snap:<JSON game state>, ev:[events] }   -> guests mirror state + replay events
// Guests never mutate state. When it is their seat's turn they send
//   { t:'bact', id, fn:'act'|'choose'|'miniResult', arg }          -> host validates seat ownership, applies
// Joining: guest sends { t:'bjoin', id, hero } (repeated until the first state arrives); host gives them the first free
//   remote seat (player.owner = id).  { t:'bbye', id } frees the seat (it falls back to an AI teammate).
export class BoardNet {
  constructor(room = 'skyboard', transport = null) {
    this.id = Math.random().toString(36).slice(2, 10); this.role = null; this.seq = 0; this.lastSeq = 0; this.retry = 0;
    this.seen = new Set(); this.onState = null; this.onAction = null; this.onJoin = null; this.onAgain = null; this.onLeave = null;
    this.transport = transport; this.ch = null;
    if (transport) { this.rx = m => this.onMsg(m); transport.on(this.rx); }
    else if ('BroadcastChannel' in globalThis) { this.ch = new BroadcastChannel('couchcape:board:' + room); this.ch.onmessage = e => this.onMsg(e.data); }
  }
  host() { this.role = 'host'; return this; }
  join(hero) {
    this.role = 'guest';
    const ask = () => this.send({ t: 'bjoin', id: this.id, hero });
    ask(); this.retry = setInterval(() => { if (this.lastSeq) clearInterval(this.retry); else ask(); }, 3000);
    return this;
  }
  send(m) { try { if (this.transport) this.transport.send(m); else if (this.ch) this.ch.postMessage(m); } catch (e) { /* ignore transport errors */ } }
  broadcast(G, ev) { if (this.role === 'host') this.send({ t: 'bstate', id: this.id, seq: ++this.seq, snap: JSON.stringify(G), ev }); }
  sendAction(fn, arg) { if (this.role === 'guest') this.send({ t: 'bact', id: this.id, fn, arg }); }
  onMsg(m) {
    if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !/^[a-z0-9]{1,16}$/.test(m.id) || m.id === this.id) return; // malformed: ignore silently
    if (this.role === 'host') {
      if (m.t === 'bjoin' && this.onJoin) {
        if (this.seen.has(m.id)) { if (this.onAgain) this.onAgain(); }
        else if (typeof m.hero === 'string' && /^[a-z0-9_-]{1,24}$/i.test(m.hero) && this.seen.size < 8) { this.seen.add(m.id); this.onJoin(m.id, m.hero); }
      }
      else if (m.t === 'bact' && this.onAction) { if (['act', 'choose', 'miniResult'].includes(m.fn) && JSON.stringify(m.arg === undefined ? null : m.arg).length < 2000) this.onAction(m); }
      else if (m.t === 'bbye' && this.onLeave) { this.seen.delete(m.id); this.onLeave(m.id); }
    } else if (this.role === 'guest' && m.t === 'bstate' && Number.isFinite(m.seq) && m.seq > this.lastSeq && typeof m.snap === 'string' && m.snap.length < 200000 && (m.ev === undefined || Array.isArray(m.ev))) { this.lastSeq = m.seq; if (this.onState) this.onState(m); }
  }
  leave() {
    clearInterval(this.retry); this.send({ t: 'bbye', id: this.id });
    if (this.transport) this.transport.off(this.rx);
    if (this.ch) this.ch.close(); this.ch = this.transport = null;
  }
}
