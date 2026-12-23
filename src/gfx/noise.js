// CouchCape gfx: one shared tiling noise texture (256 px, four different fields in RGBA), painted once at load.
import * as THREE from 'three';

let _noise = null;
export function noiseTexture(N = 256) {
  if (_noise) return _noise;
  let s = 77; const R = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const d = new Uint8Array(N * N * 4), acc = new Float32Array(N * N);
  for (let ch = 0; ch < 4; ch++) {
    acc.fill(0); let amp = 0.5, tot = 0;
    for (let o = 0; o < 5; o++) {
      const n = (ch === 3 ? 8 : 4) << o, L = new Float32Array(n * n); for (let i = 0; i < L.length; i++) L[i] = R();
      for (let y = 0; y < N; y++) { const b = y * n / N, j = b | 0; let q = b - j; q = q * q * (3 - 2 * q); const r0 = (j % n) * n, r1 = ((j + 1) % n) * n;
        for (let x = 0; x < N; x++) { const a = x * n / N, i = a | 0; let f = a - i; f = f * f * (3 - 2 * f); const i1 = (i + 1) % n, A = L[r0 + i], B = L[r0 + i1], C = L[r1 + i], D = L[r1 + i1]; let v = A + (B - A) * f + (C - A) * q + (A - B - C + D) * f * q; if (ch === 3) v = 1 - Math.abs(v * 2 - 1); acc[y * N + x] += v * amp; } }
      tot += amp; amp *= 0.5;
    }
    let lo = 9, hi = -9; for (const v of acc) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < N * N; i++) d[i * 4 + ch] = (acc[i] - lo) / (hi - lo) * 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return (_noise = t);
}
