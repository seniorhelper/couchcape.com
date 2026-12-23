// Spoken lines. assets/vo/manifest.json is the script: { lines:[{ id, key, who, voice, text }] }.
// A recorded line is assets/vo/<id>.mp3 and is listed in assets/vo/index.json { ids:[] } (written by the generator),
// so unrecorded lines never cause a failed request. Anything not recorded is spoken by the browser voice.
// Also runs the audio housekeeping each frame: 3D listener, flight wind, world ambience, space muffling.
//   say(text, who, secs)            unchanged, from story.js
//   ctx.sys.vo?.line('hand.fly')    say a scripted line by key; waits its turn instead of cutting off the guide
import { bus, settings } from './core.js';
import { say, setVoicePlayer, GUIDE } from './story.js';
import { SFX3D, getCtx } from './audio.js';

// id = FNV-1a of "who|text" (the generator uses the ids stored in the manifest)
export function lineId(who, text) { let h = 0x811c9dc5; const s = who + '|' + text; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); }

// browser-voice fallback: pitch and speed per character
const TTS = { odessa: [1.05, 1.02], zman: [0.8, 0.98], gloop: [0.6, 0.95], kindle: [1.15, 1.12], frostbyte: [0.9, 0.9], boing: [1.6, 1.15], zipp: [1.2, 1.35], nana: [1.1, 0.85], glimmer: [1.8, 1.1] };
const AMBIENCE = { aurelia: ['city', 0.25], metro: ['city', 0.55], ocean: ['ocean', 0.6], summit: ['mountain', 0.5], orbit: ['space', 0.6], mudlark: ['forest', 0.4], shatterbelt: ['space', 0.3] };

export function init(ctx) {
  ctx.SFX3D = SFX3D;
  const byId = new Map(), byKey = new Map(), have = new Set(), cache = new Map(), queue = [];
  let busyUntil = 0, serial = 0, source = null, voGain = null, powerAt = 0;
  const clock = () => performance.now() / 1000;
  const load = url => fetch(url).then(r => (r.ok ? r.json() : null)).catch(() => null);
  load('./assets/vo/manifest.json').then(m => { for (const l of (m && m.lines) || []) { byId.set(l.id, l); if (l.key) byKey.set(l.key, l); } });
  load('./assets/vo/index.json').then(m => { for (const id of (m && m.ids) || []) have.add(id); });

  function stop() { serial++; if (source) { try { source.stop(); } catch (e) { /* already ended */ } source = null; } if ('speechSynthesis' in window) speechSynthesis.cancel(); }
  function speak(text, voice) {
    if (!('speechSynthesis' in window)) return;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text), p = TTS[voice] || [1, 1]; u.lang = 'en-US'; u.pitch = p[0]; u.rate = p[1]; speechSynthesis.speak(u); } catch (e) { /* no voice on this device */ }
  }
  function playBuffer(buf, ac) {
    if (!voGain) { voGain = ac.createGain(); voGain.gain.value = 0.95; voGain.connect(ac.destination); }
    source = ac.createBufferSource(); source.buffer = buf; source.connect(voGain); source.start();
    busyUntil = clock() + buf.duration + 0.25; ctx.music?.duck?.(0.6, buf.duration + 0.3);
  }
  function playFile(l, ac) {
    const mine = serial, hit = cache.get(l.id);
    if (hit) { playBuffer(hit, ac); return; }
    fetch(`./assets/vo/${l.id}.mp3`).then(r => { if (!r.ok) throw new Error('missing'); return r.arrayBuffer(); }).then(a => ac.decodeAudioData(a)).then(buf => {
      cache.set(l.id, buf); if (cache.size > 24) cache.delete(cache.keys().next().value);
      if (mine === serial) playBuffer(buf, ac);
    }).catch(() => { have.delete(l.id); if (mine === serial) speak(l.text, l.voice); });
  }
  // story.say() calls this first; true means the line is handled here
  setVoicePlayer((text, who, secs) => {
    const l = byId.get(lineId(who, text)), ac = getCtx();
    stop(); busyUntil = clock() + secs;
    if (l && ac && have.has(l.id)) { playFile(l, ac); return true; }
    if (who === GUIDE || l) { speak(text, l ? l.voice : 'odessa'); ctx.music?.duck?.(0.5, Math.min(secs, 8)); return true; }
    return false; // unscripted characters stay text-only, as before
  });
  bus.on('setVoice', on => { if (!on) { stop(); queue.length = 0; } });

  // queued lines never talk over the guide
  function line(key, delay = 1.2) {
    const l = byKey.get(key); if (!l) return false;
    if (queue.length >= 5 || queue.some(q => q.l === l)) return false;
    queue.push({ l, at: clock() + delay, dies: clock() + delay + 25 }); return true;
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

  let ambId = '';
  return {
    name: 'vo', line, stop,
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
      if (queue.length) {
        const t = clock(), q = queue[0];
        if (t > q.dies) queue.shift();
        else if (t >= q.at && t >= busyUntil) { queue.shift(); say(q.l.text, q.l.who); }
      }
    }
  };
}
