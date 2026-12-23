// Multiplayer layer: transport-agnostic peer avatars.
// Same device: BroadcastChannel adapter (several tabs on one machine).
// Online: netonline.js swaps in a WebSocket relay adapter with useAdapter() (off unless settings.relayUrl is set).
// Built in from v1: mute, block, report. No text or voice chat, no names typed by players.
import * as THREE from 'three';
import { bus } from './core.js';
const _e = new THREE.Euler();
const MAX_PEERS = 8;
const isVec = (a, n, lim) => Array.isArray(a) && a.length === n && a.every(v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= lim);
const isId = s => typeof s === 'string' && /^[a-z0-9_-]{1,24}$/i.test(s);
const LIMIT = 60000; // worlds sit thousands of units apart
function disposeTree(o) { o.traverse(c => { if (c.geometry) c.geometry.dispose(); const ms = c.material ? (Array.isArray(c.material) ? c.material : [c.material]) : []; for (const mt of ms) mt.dispose(); }); }

class LocalAdapter {
  constructor(room, onMsg) { this.ch = ('BroadcastChannel' in window) ? new BroadcastChannel('couchcape:' + room) : null; if (this.ch) this.ch.onmessage = e => onMsg(e.data); }
  send(msg) { if (this.ch) this.ch.postMessage(msg); }
  close() { if (this.ch) this.ch.close(); }
}

export class Net {
  constructor(scene) {
    this.scene = scene; this.id = Math.random().toString(36).slice(2, 10);
    this.peers = new Map(); this.blocked = new Set(); this.muted = new Set();
    this.sendT = 0; this.adapter = null; this.online = false; this.room = 'lobby';
    this.headMat = new THREE.MeshStandardMaterial({ color: 0xffd84d, emissive: 0x7a5a00, emissiveIntensity: 0.4, roughness: 0.4 });
    this.headGeo = new THREE.SphereGeometry(0.16, 16, 12);
    this.handGeo = new THREE.SphereGeometry(0.045, 10, 8);
    // hl / hr are [x,y,z, qx,qy,qz,qw] or null; w = world id, m = play mode, h = hero id. Filled in by netonline.js.
    this.out = { t: 'state', id: this.id, p: [0, 0, 0], q: [0, 0, 0, 1], w: 'aurelia', m: 'body', hl: null, hr: null, name: 'Hero' };
  }
  join(room = 'lobby') { this.room = room; if (this.online) return; if (this.adapter) this.adapter.close(); this.adapter = new LocalAdapter(room, m => this.onMsg(m)); this.adapter.send({ t: 'hello', id: this.id }); }
  // online adapter = { send(msg), close() }; pass null to go back to same-device play
  useAdapter(adapter) {
    if (this.adapter) this.adapter.close();
    for (const id of [...this.peers.keys()]) this.drop(id);
    this.online = !!adapter; this.adapter = adapter || null;
    if (!adapter) this.join(this.room);
  }
  onMsg(m) {
    if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !/^[a-z0-9]{1,16}$/.test(m.id) || m.id === this.id || this.blocked.has(m.id)) return;
    if (m.t === 'state') {
      // validate shape + types before use; malformed messages are ignored silently
      if (!isVec(m.p, 3, LIMIT) || !isVec(m.q, 4, 2)) return;
      if (m.h !== undefined && !isId(m.h)) return;
      if (m.w !== undefined && !isId(m.w)) return;
      if (m.m !== undefined && !['body', 'hand', 'toy'].includes(m.m)) return;
      for (const k of ['hl', 'hr']) if (m[k] != null && !isVec(m[k], 7, LIMIT)) return;
      if (!this.peers.has(m.id) && this.peers.size >= MAX_PEERS) return; // cap peers
      let p = this.peers.get(m.id);
      if (!p) {
        p = { root: new THREE.Group(), mesh: new THREE.Group(), hands: [null, null], handT: [new THREE.Vector3(), new THREE.Vector3()], handOn: [false, false], target: new THREE.Vector3().fromArray(m.p), tq: new THREE.Quaternion(), seen: 0, hero: null, h: null, m: 'body', w: null, head: null };
        p.mesh.position.copy(p.target); p.root.add(p.mesh);
        for (let i = 0; i < 2; i++) { const s = new THREE.Mesh(this.handGeo, this.headMat); s.visible = false; p.hands[i] = s; p.root.add(s); }
        this.scene.add(p.root); this.peers.set(m.id, p); bus.emit('peerJoin', m.id); bus.emit('toast', 'A friend joined!');
      }
      if (m.h && m.h !== p.h && this.avatar) { // show the friend as their chosen hero
        if (p.hero) { p.hero.group.removeFromParent(); disposeTree(p.hero.group); }
        p.hero = this.avatar(m.h); p.h = m.h; p.m = null;
      }
      const mode = m.m || 'body';
      if (p.hero && mode !== p.m) {
        p.m = mode; const g = p.hero.group;
        if (mode === 'body') { g.scale.setScalar(1); g.position.set(0, -1.6, 0); g.rotation.y = Math.PI; p.mesh.add(g); } // full-size hero
        else { g.scale.setScalar(0.12); g.rotation.y = Math.PI; p.root.add(g); }                                              // little hero at their right hand
      }
      const wantHead = !p.hero || mode !== 'body';
      if (wantHead && !p.head) { p.head = new THREE.Mesh(this.headGeo, this.headMat); p.mesh.add(p.head); }
      else if (!wantHead && p.head) { p.mesh.remove(p.head); p.head = null; }
      p.target.fromArray(m.p); p.tq.fromArray(m.q); p.seen = performance.now(); p.name = m.name === undefined ? 'Hero' : String(m.name).replace(/[\u0000-\u001f\u007f<>]/g, '').slice(0, 24);
      p.w = m.w || null;
      [m.hl, m.hr].forEach((a, i) => { p.handOn[i] = !!a; if (a) { p.handT[i].fromArray(a); if (!p.hands[i].visible) p.hands[i].position.copy(p.handT[i]); } });
    } else if (m.t === 'bye') this.drop(m.id);
  }
  drop(id) { const p = this.peers.get(id); if (p) { this.scene.remove(p.root); if (p.hero) disposeTree(p.hero.group); /* head and hand geo/mat are shared: kept */ this.peers.delete(id); bus.emit('peerLeave', id); } }
  // moderation
  mute(id) { this.muted.add(id); }
  block(id) { this.blocked.add(id); this.drop(id); }
  report(id, reason) {
    // Queued locally; a server review flow can read it later.
    try { const q = JSON.parse(localStorage.getItem('couchcape.reports') || '[]'); q.push({ id, reason, at: Date.now() }); localStorage.setItem('couchcape.reports', JSON.stringify(q)); } catch (e) {}
    this.block(id); bus.emit('toast', 'Report sent. Player blocked.');
  }
  update(dt, headWorldPos, headWorldQuat) {
    if (!this.adapter) return;
    this.sendT -= dt;
    if (this.sendT <= 0) { // 15 Hz state, reusing one message object
      this.sendT = 1 / 15;
      headWorldPos.toArray(this.out.p); headWorldQuat.toArray(this.out.q);
      this.adapter.send(this.out);
    }
    const now = performance.now(), k = Math.min(1, dt * 10);
    for (const [id, p] of this.peers) {
      if (now - p.seen > 5000) { this.drop(id); continue; }
      p.root.visible = !p.w || p.w === this.out.w; // friends are only shown in the same world
      p.mesh.position.lerp(p.target, k);
      _e.setFromQuaternion(p.tq, 'YXZ');
      p.mesh.rotation.y += Math.atan2(Math.sin(_e.y - p.mesh.rotation.y), Math.cos(_e.y - p.mesh.rotation.y)) * Math.min(1, dt * 8); // body stays upright
      for (let i = 0; i < 2; i++) { const s = p.hands[i]; s.visible = p.handOn[i]; if (s.visible) s.position.lerp(p.handT[i], k); }
      if (p.hero) {
        if (p.m !== 'body') { const s = p.hands[p.handOn[1] ? 1 : 0]; p.hero.group.visible = s.visible; p.hero.group.position.copy(s.position); p.hero.group.rotation.y = p.mesh.rotation.y + Math.PI; }
        else p.hero.group.visible = true;
        p.hero.update(dt, now / 1000);
      }
    }
  }
  leave() { if (this.adapter) { this.adapter.send({ t: 'bye', id: this.id }); this.adapter.close(); this.adapter = null; } this.online = false; for (const id of [...this.peers.keys()]) this.drop(id); }
}
