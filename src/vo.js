// Spoken lines. assets/vo/manifest.json is the script: { lines:[{ id, key, who, voice, text }] }.
// A recorded line is assets/vo/<id>.mp3 and is listed in assets/vo/index.json { ids:[] } (written by the generator).
// Not recorded = subtitle only. The browser's own computer voice is used only when the player switches it on (settings.computerVoice).
// Every line in the game goes through one queue here, so two voices never overlap:
//   say(text, who, secs, opt)       from story.js; opt.urgent cuts in. bus 'say' (captions) fires when the line really starts
//   ctx.sys.vo?.line('hand.fly')    a scripted line by key: line(key, delay = 1.2, { urgent, tag, replace })
//                                   replace: drop waiting (and current) lines with the same tag first
// Also runs the audio housekeeping each frame: 3D listener, flight wind, world ambience, space muffling.
import { bus, settings } from './core.js';
import { setVoicePlayer, voiceIsOn, REWORDED } from './story.js';
import { SFX3D, getCtx } from './audio.js';

// id = FNV-1a of "who|text" (the generator uses the ids stored in the manifest)
export function lineId(who, text) { let h = 0x811c9dc5; const s = who + '|' + text; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); }

// optional computer voice: pitch and speed per character
const TTS = { odessa: [1.05, 1.02], zman: [0.8, 0.98], gloop: [0.6, 0.95], kindle: [1.15, 1.12], frostbyte: [0.9, 0.9], boing: [1.6, 1.15], zipp: [1.2, 1.35], nana: [1.1, 0.85], glimmer: [1.8, 1.1] };
const AMBIENCE = { aurelia: ['city', 0.25], metro: ['city', 0.55], ocean: ['ocean', 0.6], summit: ['mountain', 0.5], orbit: ['space', 0.6], mudlark: ['forest', 0.4], shatterbelt: ['space', 0.3] };

export function init(ctx) {
  ctx.SFX3D = SFX3D;
  const byId = new Map(), byKey = new Map(), have = new Set(), cache = new Map(), loading = new Map(), queue = [];
  let cur = null, until = 0, source = null, voGain = null, powerAt = 0;
  const clock = () => performance.now() / 1000, GAP = 0.3, KEEP = 24, WAITING = 7;
  const load = url => fetch(url).then(r => (r.ok ? r.json() : null)).catch(() => null);
  load('./assets/vo/manifest.json').then(m => { for (const l of (m && m.lines) || []) { byId.set(l.id, l); if (l.key) byKey.set(l.key, l); } });
  load('./assets/vo/index.json').then(m => { for (const id of (m && m.ids) || []) have.add(id); });

  // ----- sound -----
  function silence() { if (source) { try { source.onended = null; source.stop(); } catch (e) { /* already ended */ } source = null; } if (settings.computerVoice && 'speechSynthesis' in window) speechSynthesis.cancel(); }
  function speak(text, voice) {
    if (!settings.computerVoice || !('speechSynthesis' in window)) return false;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text), p = TTS[voice] || [1, 1]; u.lang = 'en-US'; u.pitch = p[0]; u.rate = p[1]; speechSynthesis.speak(u); return true; } catch (e) { return false; }
  }
  function fetchLine(id) { // decoded buffer, or null; only ids listed as recorded are ever asked for
    const ac = getCtx(); if (!ac || !have.has(id)) return null; if (cache.has(id)) return Promise.resolve(cache.get(id)); if (loading.has(id)) return loading.get(id);
    const p = fetch(`./assets/vo/${id}.mp3`).then(r => { if (!r.ok) throw new Error('missing'); return r.arrayBuffer(); }).then(a => ac.decodeAudioData(a)).then(buf => { cache.set(id, buf); if (cache.size > KEEP) cache.delete(cache.keys().next().value); loading.delete(id); return buf; }).catch(() => { have.delete(id); loading.delete(id); return null; });
    loading.set(id, p); return p;
  }
  function playBuffer(q, buf) {
    const ac = getCtx(); if (!voGain) { voGain = ac.createGain(); voGain.gain.value = 0.95; voGain.connect(ac.destination); }
    source = ac.createBufferSource(); source.buffer = buf; source.connect(voGain); source.start();
    until = clock() + buf.duration + GAP; ctx.music?.duck?.(0.6, buf.duration + 0.1); bus.emit('sayTime', buf.duration + 0.5); // the subtitle lasts as long as the voice
  }

  // ----- the one queue -----
  function start(q) {
    silence(); cur = q; until = clock() + q.secs; bus.emit('say', { who: q.who, text: q.text, secs: q.secs });
    if (!voiceIsOn()) { ctx.music?.duck?.(0, 0.1); return; }
    const hit = cache.get(q.id); if (hit && getCtx()) { playBuffer(q, hit); return; }
    const p = fetchLine(q.id), other = () => { if (!speak(q.text, (byId.get(q.id) || {}).voice || 'odessa')) ctx.music?.duck?.(0, 0.1); }; // nothing to hear: no reason to duck the music
    if (p) { until += 3; p.then(buf => { if (cur !== q) return; if (buf && voiceIsOn()) playBuffer(q, buf); else { until = clock() + q.secs; other(); } }); } else other();
  }
  function finish() { cur = null; bus.emit('sayEnd'); }
  function cut() { if (!cur) return; silence(); finish(); }
  function add(text, who, secs, delay, o) {
    const t = clock(), id = lineId(who, text), low = who === 'Echo', idle = !cur && !queue.length;
    if (o && o.replace && o.tag) { for (let k = queue.length - 1; k >= 0; k--) if (queue[k].tag === o.tag) queue.splice(k, 1); if (cur && cur.tag === o.tag) cut(); }
    if ((cur && cur.id === id && cur.text === text) || queue.some(q => q.text === text && q.who === who)) return; // said already
    if (low && !idle) return; // taunts never talk over, or wait behind, a real line
    const q = { id, text, who, secs, at: t + delay, born: t, dies: t + delay + 30, low, urgent: !!(o && o.urgent), tag: (o && o.tag) || '' };
    if (q.urgent) { if (cur && !cur.urgent) cut(); if (!cur) { start(q); return; } queue.unshift(q); return; }
    if (cur && cur.low) cut();
    if (!cur && !queue.length && delay <= 0) { start(q); return; }
    if (queue.length >= WAITING) { const k = queue.findIndex(x => !x.urgent); queue.splice(k < 0 ? 0 : k, 1); }
    queue.push(q); if (voiceIsOn()) fetchLine(id);
  }
  function next() {
    const t = clock(); if (cur) { if (t < until) return; finish(); }
    for (let k = 0; k < queue.length; k++) { const q = queue[k]; if (t > q.dies) { queue.splice(k--, 1); continue; } if (t >= q.at) { queue.splice(k, 1); start(q); return; } }
  }
  /** forget every line of one kind, also the one being spoken (a lesson card that just closed) */
  function drop(tag) { for (let k = queue.length - 1; k >= 0; k--) if (queue[k].tag === tag) queue.splice(k, 1); if (cur && cur.tag === tag) cut(); }
  function stop() { queue.length = 0; cut(); }
  setVoicePlayer((text, who, secs, opt) => { add(String(text), who, secs, 0, opt); return true; });
  bus.on('setVoice', on => { if (!on) silence(); });

  function line(key, delay = 1.2, opt = null) {
    const l = byKey.get(key); if (!l) return false;
    const text = REWORDED[key] || l.text; add(text, l.who, Math.min(9, 2.5 + text.length * 0.055), delay, opt); return true;
  }
  const hero = () => ctx.getHero?.();
  const on = (ev, fn) => bus.on(ev, d => { try { fn(d); } catch (e) { console.warn('vo ' + ev, e); } });
  const power = () => { const h = hero(); if (h && clock() > powerAt) { powerAt = clock() + 30; line(h + '.power', 0.2); } };
  on('punch', power); on('flick', power); on('quake', power); on('boom', power);
  on('unlock', d => {
    const id = String((d && d.id) || '');
    if (id.startsWith('world:')) line('unlock.world.' + id.slice(6), 3);
    else if (d && d.heroId) line(d.heroId + '.unlock', 8);
  });
  on('worldCleared', () => { const h = hero(); if (h) line(h + '.win', 14); });
  on('bossWon', () => { const h = hero(); if (h) line(h + '.win', 21); });
  on('trueEnding', () => { line('ending.2', 9); line('ending.3', 10); line('ending.4', 11); });

  // a new place: old news from the last one is dropped, lines about this one stay
  on('arrived', () => { const t = clock(); for (let k = queue.length - 1; k >= 0; k--) if (!queue[k].urgent && queue[k].born < t - 0.05) queue.splice(k, 1); });

  let ambId = '';
  return {
    name: 'vo', line, stop, drop, queue, get speaking() { return cur; },
    onState(s) { if (s === 'title') stop(); },
    has: key => byKey.has(key),
    onHero(id) { line(id + '.pick', 4.5); },
    onWorld(id) { const s = ctx.getState?.(); if (s && s !== 'boot' && s !== 'title') line('arrive.' + id, 3.5); },
    always(dt) {
      SFX3D.listen(ctx.camera);
      const s = ctx.getState?.(), world = ctx.getWorld?.(), playing = s === 'play' || s === 'won';
      const muffled = !!ctx.getBuilt?.()?.audioMuffled;
      SFX3D.muffled(muffled);
      SFX3D.wind(playing && !ctx.isPaused?.() ? Math.abs(ctx.flight?.speed || 0) / 18 : 0);
      const a = s === 'title' || s === 'boot' || s === 'board' || settings.ambience === false ? null : AMBIENCE[world];
      const want = a ? a[0] : '';
      if (want !== ambId && getCtx()) { ambId = want; SFX3D.ambience(want, a ? a[1] : 0); }
      SFX3D.tick(dt);
      if (cur || queue.length) next();
    }
  };
}
