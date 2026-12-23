// High Peaks: texture store. The pictures are painted and light-baked by this level's own code (tex.js + bake.js), then
// saved as packed images in ./art so a headset does not have to paint them again. Colour sits in the first half of each
// picture and the fourth channel in the second half (a canvas would damage colour under a low alpha).
import * as THREE from 'three';
export const ART_V = 1;
const S = 512;
export const FILES = { // name: [kind, layers | size, srgb, second half stacked]
  groundA: ['array', 6, true], groundN: ['array', 6, false], plantA: ['array', 8, true], plantN: ['array', 3, false],
  water: ['tex', 256, false], puff: ['tex', 256, false], wA: ['map', 1024, false], wB: ['map', 1024, false], oA: ['map', 1024, false], oB: ['map', 512, false], fA: ['map', 1024, false], fB: ['map', 1024, false], atlas: ['atlas', 1024, false],
};
export function arrayTex(d, n, srgb, s = S) { const t = new THREE.DataArrayTexture(d, s, s, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t; }
export function flatTex(d, w, h, repeat) { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }
const dims = (k) => { const [kind, n] = FILES[k]; return kind === 'array' ? { w: S * n, h: S, n } : kind === 'atlas' ? { w: 1024, h: 2048 } : { w: n, h: n }; };

export function makeArt() {
  const u = {}, px = (r, g, b, a, n) => { const d = new Uint8Array(4 * n); for (let i = 0; i < n; i++) d.set([r, g, b, a], i * 4); return d; };
  for (const k in FILES) { const f = FILES[k]; u[k] = { value: f[0] === 'array' ? arrayTex(k.endsWith('N') ? px(128, 128, 128, 200, f[1]) : px(110, 112, 100, 0, f[1]), f[1], f[2], 1) : flatTex(k.endsWith('A') ? px(128, 128, 255, 255, 1) : px(128, 128, 128, 128, 1), 1, 1, true) }; }
  u.atlas.value.image.data[3] = 0;
  const art = { u, ready: false, set(k, t) { const o = u[k].value; u[k].value = t; if (o && o !== t) o.dispose(); }, dispose() { for (const k in u) if (u[k].value) u[k].value.dispose(); } };
  const rest = () => new Promise(r => setTimeout(r, 0));
  const url = (k) => new URL(`./art/${k}-${ART_V}.webp`, import.meta.url).href;
  art.load = async (renderer) => {
    const blobs = await Promise.all(Object.keys(FILES).map(async k => { const r = await fetch(url(k)); if (!r.ok) throw new Error('art ' + k + ' ' + r.status); return [k, await r.blob()]; }));
    for (const [k, b] of blobs) {
      const { w, h, n } = dims(k), bmp = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), c = document.createElement('canvas'); c.width = w; c.height = h * 2; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0); bmp.close && bmp.close();
      const p = g.getImageData(0, 0, w, h * 2).data, q = new Uint8Array(w * h * 4), a0 = w * h * 4;
      if (n) { let o = 0; for (let l = 0; l < n; l++) for (let y = 0; y < S; y++) { let i = (y * w + l * S) * 4; for (let x = 0; x < S; x++, i += 4, o += 4) { q[o] = p[i]; q[o + 1] = p[i + 1]; q[o + 2] = p[i + 2]; q[o + 3] = p[a0 + i]; } } }
      else for (let i = 0; i < a0; i += 4) { q[i] = p[i]; q[i + 1] = p[i + 1]; q[i + 2] = p[i + 2]; q[i + 3] = p[a0 + i]; }
      const t = n ? arrayTex(q, n, FILES[k][2]) : flatTex(q, w, h, FILES[k][0] === 'tex'); art.set(k, t); if (renderer && renderer.initTexture) renderer.initTexture(t); await rest();
    }
    art.ready = true;
  };
  return art;
}
/** Dev tool: pack one RGBA picture for saving. */
export async function pack(k, d, quality = 0.9) { const { w, h, n } = dims(k), c = document.createElement('canvas'); c.width = w; c.height = h * 2; const g = c.getContext('2d'), im = g.createImageData(w, h * 2), p = im.data, a0 = w * h * 4; for (let i = 3; i < p.length; i += 4) p[i] = 255;
  const cp = (o, i) => { p[i] = d[o]; p[i + 1] = d[o + 1]; p[i + 2] = d[o + 2]; p[a0 + i] = p[a0 + i + 1] = p[a0 + i + 2] = d[o + 3]; }; if (n) { let o = 0; for (let l = 0; l < n; l++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, o += 4) cp(o, (y * w + l * S + x) * 4); } else for (let i = 0; i < a0; i += 4) cp(i, i);
  g.putImageData(im, 0, 0); return new Promise(r => c.toBlob(r, 'image/webp', quality)); }
