// The painted suit as textures. suitpaint.js does the drawing, in a worker when the browser has one (a headset needs about a second for it).
import * as THREE from 'three';
import { paintSuitPixels } from './suitpaint.js';
export { BASE, RECT, uvIn, lum, BADGE_R } from './suitpaint.js';

function textures(r) {
  const tex = (d, srgb) => { const t = new THREE.DataTexture(d, r.size, r.size, THREE.RGBAFormat); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: tex(r.map, true), normalMap: tex(r.normalMap), ormMap: tex(r.ormMap), dispose() { this.map.dispose(); this.normalMap.dispose(); this.ormMap.dispose(); } };
}
export function paintSuit(S, size = 1536) { return textures(paintSuitPixels(S, size)); }

let worker = null, broken = false, n = 0; const waiting = new Map();
function start() {
  if (worker || broken) return worker; if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') { broken = true; return null; }
  try {
    worker = new Worker(new URL('./suitworker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { const j = waiting.get(e.data.id); if (!j) return; waiting.delete(e.data.id); j.done(e.data.err ? paintSuitPixels(j.S, j.size) : e.data.r); };
    worker.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); broken = true; worker = null; for (const j of waiting.values()) j.done(paintSuitPixels(j.S, j.size)); waiting.clear(); };
  } catch (e) { broken = true; worker = null; }
  return worker;
}
/** Paint in the background; resolves with raw pixels (pass them to suitTextures when the suit is really put on). */
export function paintSuitAsync(S, size = 1536) {
  const w = start(); if (!w) return new Promise((r) => setTimeout(() => r(paintSuitPixels(S, size)), 30));
  return new Promise((done) => { const id = ++n; waiting.set(id, { S, size, done }); w.postMessage({ id, S, size }); });
}
export const suitTextures = textures;
