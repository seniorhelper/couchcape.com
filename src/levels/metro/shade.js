// Big City shading: everything that makes flat boxes read as a real street.
//  - One "shadow height" map for the whole city: every texel stores how high the building shadows reach there, so ground,
//    walls, cars and people all get correct long golden-hour shadows from ONE texture lookup (no real-time shadow pass).
//  - Facade shader: real window reveals (parallax), rooms behind the glass (interior mapping), mullions, blinds, lit rooms,
//    street reflections that move correctly, grime and streaks. Resolution independent, so it holds up at arm's length.
//  - Road shader (lanes, crossings, wear, manholes) and pavement shader (slabs, kerb stone, stains).
import * as THREE from 'three';

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/* ------------------------------------------------------------------ tileable noise + packed texture sets */
function lattice(S, p, seed) {
  const r = mulberry(seed), L = new Float32Array(p * p), out = new Float32Array(S * S); for (let i = 0; i < L.length; i++) L[i] = r();
  for (let y = 0; y < S; y++) {
    const v = y * p / S, j = v | 0, fy = v - j, sy = fy * fy * (3 - 2 * fy), j0 = (j % p) * p, j1 = ((j + 1) % p) * p;
    for (let x = 0; x < S; x++) { const u = x * p / S, i = u | 0, fx = u - i, sx = fx * fx * (3 - 2 * fx), i0 = i % p, i1 = (i + 1) % p; const a = L[j0 + i0], b = L[j0 + i1], c = L[j1 + i0], d = L[j1 + i1]; out[y * S + x] = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; }
  }
  return out;
}
export function fbm(S, p, oct, seed) {
  const out = new Float32Array(S * S); let amp = 0.5, sum = 0;
  for (let o = 0; o < oct && p <= S; o++, p *= 2, amp *= 0.5) { const l = lattice(S, p, seed + o * 101); sum += amp; for (let i = 0; i < out.length; i++) out[i] += l[i] * amp; }
  for (let i = 0; i < out.length; i++) out[i] /= sum; return out;
}
function tex(u8, S, srgb) {
  const t = new THREE.DataTexture(u8, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t;
}
/** fn(x,y,o) fills o = [r,g,b, height, roughness] (sRGB 0..1). -> { map, nrm }: nrm = normal.xy, roughness, cavity. */
function pack(S, strength, fn) {
  const a = new Uint8Array(S * S * 4), n = new Uint8Array(S * S * 4), h = new Float32Array(S * S), ro = new Float32Array(S * S), o = [0, 0, 0, 0, 0];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { fn(x, y, o); const i = y * S + x, k = i * 4; a[k] = clamp(o[0]) * 255; a[k + 1] = clamp(o[1]) * 255; a[k + 2] = clamp(o[2]) * 255; a[k + 3] = 255; h[i] = o[3]; ro[i] = o[4]; }
  const m = S - 1;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, k = i * 4, l = h[y * S + ((x - 1) & m)], r = h[y * S + ((x + 1) & m)], u = h[((y + 1) & m) * S + x], d = h[((y - 1) & m) * S + x];
    const dx = (l - r) * strength, dy = (d - u) * strength, q = 1 / Math.sqrt(dx * dx + dy * dy + 1);
    n[k] = (dx * q * 0.5 + 0.5) * 255; n[k + 1] = (dy * q * 0.5 + 0.5) * 255; n[k + 2] = clamp(ro[i]) * 255; n[k + 3] = clamp(0.72 + (h[i] - (l + r + u + d) / 4) * 3 + h[i] * 0.28) * 255;
  }
  return { map: tex(a, S, true), nrm: tex(n, S, false) };
}
let SETS = null;
/** Detail sets; `m` = metres covered by one repeat. */
export function textureSets() {
  if (SETS) return SETS;
  const S = 512, big = fbm(S, 4, 5, 3), fine = fbm(S, 64, 3, 9), mid = fbm(S, 16, 4, 21), r = mulberry(5);
  const tone = Array.from({ length: 256 }, () => r());
  const brick = pack(S, 5, (x, y, o) => { // 8 bricks x 16 courses in 1.8 x 1.2 m
    const i = y * S + x, cy = y / S * 16, row = cy | 0, fy = cy - row, cx = x / S * 8 + (row & 1) * 0.5, col = Math.floor(cx) % 8, fx = cx - Math.floor(cx);
    const wob = (mid[i] - 0.5) * 0.05, e = Math.min(Math.min(fx, 1 - fx) * 3, Math.min(fy, 1 - fy)) + wob, b = smooth(0.05, 0.13, e), t = tone[(row * 8 + col) & 255], c = fine[i];
    const br = 0.72 + t * 0.32 + (c - 0.5) * 0.35, burnt = t > 0.88 ? 0.62 : 1, g = 0.66 + (c - 0.5) * 0.3;
    o[0] = (g * 0.96) * (1 - b) + br * burnt * b; o[1] = (g * 0.93) * (1 - b) + br * burnt * 0.94 * b; o[2] = (g * 0.88) * (1 - b) + br * burnt * 0.9 * b;
    o[3] = b * (0.75 + t * 0.12) + c * 0.12; o[4] = 0.95 - b * 0.12 + (c - 0.5) * 0.1;
  });
  const concrete = pack(S, 3.2, (x, y, o) => { // 3 m tile: two formwork panels, tie holes, blow holes, streaks
    const i = y * S + x, u = x / S * 2, v = y / S * 2, fu = u - (u | 0), fv = v - (v | 0), j = Math.min(Math.min(fu, 1 - fu), Math.min(fv, 1 - fv));
    const seam = 1 - smooth(0.003, 0.012, j), hx = Math.abs(fu - 0.5) - 0.3, hy = Math.abs(fv - 0.5) - 0.3, hole = 1 - smooth(0.014, 0.022, Math.hypot(hx, hy)), pit = smooth(0.74, 0.82, fine[i]) * 0.5;
    const k = 0.74 + (big[i] - 0.5) * 0.34 + (mid[i] - 0.5) * 0.2 + (fine[i] - 0.5) * 0.12 - seam * 0.25 - hole * 0.4 - pit * 0.18;
    o[0] = k; o[1] = k * 0.985; o[2] = k * 0.955; o[3] = 0.6 + (mid[i] - 0.5) * 0.18 - seam * 0.35 - hole * 0.6 - pit * 0.3; o[4] = 0.86 + (big[i] - 0.5) * 0.2;
  });
  const stone = pack(S, 4, (x, y, o) => { // ashlar limestone, 1.8 x 1.8 m: 4 courses, 2 blocks
    const i = y * S + x, cy = y / S * 4, row = cy | 0, fy = cy - row, cx = x / S * 2 + (row & 1) * 0.5, col = Math.floor(cx) % 2, fx = cx - Math.floor(cx);
    const e = Math.min(Math.min(fx, 1 - fx) * 2, Math.min(fy, 1 - fy)), b = smooth(0.008, 0.045, e), t = tone[(row * 2 + col + 40) & 255], pit = smooth(0.7, 0.8, fine[i]);
    const k = (0.74 + t * 0.12 + (big[i] - 0.5) * 0.22 + (fine[i] - 0.5) * 0.14 - pit * 0.1) * (0.6 + 0.4 * b);
    o[0] = k; o[1] = k * 0.965; o[2] = k * 0.895; o[3] = b * 0.7 + (mid[i] - 0.5) * 0.22 - pit * 0.14; o[4] = 0.84 + (mid[i] - 0.5) * 0.2;
  });
  const asphalt = pack(S, 2.2, (x, y, o) => { // 3 m tile: aggregate, hairline cracks
    const i = y * S + x, ag = fine[i], stoneBit = smooth(0.66, 0.74, ag);
    const k = 0.33 + (mid[i] - 0.5) * 0.05 + (ag - 0.5) * 0.13 + stoneBit * 0.05;
    o[0] = k * 1.01; o[1] = k; o[2] = k * 0.985; o[3] = ag * 0.22; o[4] = 0.88 - stoneBit * 0.18 + (mid[i] - 0.5) * 0.12;
  });
  const pave = pack(S, 2.2, (x, y, o) => { // broom-finished slab: no seams, a little grit
    const i = y * S + x, k = 0.72 + (big[i] - 0.5) * 0.16 + (mid[i] - 0.5) * 0.1 + (fine[i] - 0.5) * 0.12;
    o[0] = k; o[1] = k * 0.985; o[2] = k * 0.955; o[3] = 0.5 + (fine[i] - 0.5) * 0.4; o[4] = 0.88 + (big[i] - 0.5) * 0.16;
  });
  return (SETS = { pave: { ...pave, m: [2.4, 2.4] }, brick: { ...brick, m: [1.8, 1.2] }, concrete: { ...concrete, m: [3, 3] }, stone: { ...stone, m: [1.8, 1.8] }, asphalt: { ...asphalt, m: [3, 3] } });
}

/* ------------------------------------------------------------------ city shadow height + ground occlusion map */
export const EXT = 840; // metres covered (square, centred on the city)
/** boxes: [{x,z,w,d,h}], blobs: [{x,z,r,y}] (tree crowns). sunDir points TO the sun. */
export function bakeShadowMap(boxes, blobs, sunDir, S) {
  const H = new Float32Array(S * S), hl = Math.hypot(sunDir.x, sunDir.z) || 1e-3, sx = sunDir.x / hl, sz = sunDir.z / hl, slope = sunDir.y / hl, k = S / EXT, half = EXT / 2;
  for (const b of boxes) {
    const L = Math.min(b.h / slope, 420), x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2;
    const i0 = Math.max(0, Math.floor((Math.min(x0, x0 - sx * L) + half) * k)), i1 = Math.min(S - 1, Math.ceil((Math.max(x1, x1 - sx * L) + half) * k));
    const j0 = Math.max(0, Math.floor((Math.min(z0, z0 - sz * L) + half) * k)), j1 = Math.min(S - 1, Math.ceil((Math.max(z1, z1 - sz * L) + half) * k));
    for (let j = j0; j <= j1; j++) {
      const pz = (j + 0.5) / k - half; let ta = 0, tb = L; if (Math.abs(sz) > 1e-5) { const a = (z0 - pz) / sz, c = (z1 - pz) / sz; ta = Math.max(0, Math.min(a, c)); tb = Math.min(L, Math.max(a, c)); if (tb < ta) continue; }
      const ia = Math.max(i0, Math.floor((Math.min(x0 - sx * ta, x0 - sx * tb) + half) * k)), ib = Math.min(i1, Math.ceil((Math.max(x1 - sx * ta, x1 - sx * tb) + half) * k));
      for (let i = ia; i <= ib; i++) {
        const px = (i + 0.5) / k - half; let t0 = 0, t1 = 1e9; // ray from the texel toward the sun against the footprint
        if (Math.abs(sx) > 1e-5) { const a = (x0 - px) / sx, c = (x1 - px) / sx; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); } else if (px < x0 || px > x1) continue;
        if (Math.abs(sz) > 1e-5) { const a = (z0 - pz) / sz, c = (z1 - pz) / sz; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); } else if (pz < z0 || pz > z1) continue;
        if (t1 <= t0) continue;
        const h = t0 <= 0 ? b.h - 2.6 : b.h - t0 * slope, o = j * S + i; if (h > H[o]) H[o] = h;
      }
    }
  }
  const r = mulberry(77);
  for (const b of blobs) { // dappled tree shade on the ground
    const L = b.y / slope, cx = b.x - sx * L, cz = b.z - sz * L, R = b.r, st = 1 / slope;
    const n = Math.ceil(R * 2.4 * st * k); const c0 = Math.floor((cx + half) * k), c1 = Math.floor((cz + half) * k);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const x = i / k, z = j / k, along = (x * sx + z * sz) / Math.min(st, 2.4), across = -x * sz + z * sx, q = (along * along + across * across) / (R * R);
      if (q > 1 || r() < 0.12 + q * 0.4) continue; const X = c0 + i, Y = c1 + j; if (X < 0 || Y < 0 || X >= S || Y >= S) continue;
      const o = Y * S + X; if (H[o] < 1.5) H[o] = Math.max(H[o], 1.5);
    }
  }
  // occlusion: blurred footprints (tight contact + wide street canyon)
  const q = 512, ao = new Float32Array(q * q).fill(1);
  const base = new Float32Array(q * q), kq = q / EXT, tmp = new Float32Array(q * q); // footprints, then three box blurs (close to a Gaussian)
  for (const b of boxes) { if (b.h <= 4) continue; const i0 = Math.max(0, Math.round((b.x - b.w / 2 + half) * kq)), i1 = Math.min(q, Math.round((b.x + b.w / 2 + half) * kq)), j0 = Math.max(0, Math.round((b.z - b.d / 2 + half) * kq)), j1 = Math.min(q, Math.round((b.z + b.d / 2 + half) * kq)); for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) base[j * q + i] = 1; }
  const pass = (src, dst, w, step, line) => { const inv = 1 / (2 * w + 1); for (let l = 0; l < q; l++) { const o = l * line; let sum = 0; for (let i = -w; i <= w; i++) sum += src[o + clamp(i, 0, q - 1) * step]; for (let i = 0; i < q; i++) { dst[o + i * step] = sum * inv; sum += src[o + Math.min(q - 1, i + w + 1) * step] - src[o + Math.max(0, i - w) * step]; } } };
  const layer = (w, gain) => { const v = base.slice(); for (let n = 0; n < 3; n++) { pass(v, tmp, w, 1, q); pass(tmp, v, w, q, 1); } for (let i = 0; i < v.length; i++) ao[i] *= 1 - gain * Math.min(1, v[i]); };
  layer(1, 0.42); layer(9, 0.5);
  const out = new Uint16Array(S * S * 2), f = THREE.DataUtils.toHalfFloat, one = q / S;
  const aoH = new Uint16Array(q * q); for (let i = 0; i < aoH.length; i++) aoH[i] = f(ao[i]);
  for (let j = 0, o = 0; j < S; j++) { const r0 = ((j * one) | 0) * q; for (let i = 0; i < S; i++, o++) { const h = H[o]; if (h > 0) out[o * 2] = f(h); out[o * 2 + 1] = aoH[r0 + ((i * one) | 0)]; } }
  const t = new THREE.DataTexture(out, S, S, THREE.RGFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
  t.userData = { H, S, at(x, z) { const i = clamp(Math.floor((x + half) * k), 0, S - 1), j = clamp(Math.floor((z + half) * k), 0, S - 1); return H[j * S + i]; } };
  return t;
}

/* ------------------------------------------------------------------ shared patch */
const COMMON_V = `
varying vec3 vCP; varying vec3 vCN; uniform vec3 uCO;
`;
const COMMON_F = `
varying vec3 vCP; varying vec3 vCN; uniform sampler2D uSH; uniform float uTime;
float cShadow = 1.0, cAO = 1.0; vec3 cEmis = vec3(0.0); vec4 cRefl = vec4(0.0);
float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void cityLight(vec3 p, vec3 n) {
  vec2 s = texture2D(uSH, (p.xz + n.xz * 0.9) / ${EXT.toFixed(1)} + 0.5).rg;
  cShadow = smoothstep(-0.7, 0.7, p.y - s.r + n.y * 0.1);
  cAO = mix(s.g, 1.0, clamp(p.y / 26.0, 0.0, 1.0));
}
`;
/** Patch a lit material: city shadows and occlusion, plus optional code. o: { pars, body (after normal_fragment_maps), local (static merged mesh), key, uniforms, noSun } */
export function citify(mat, U, o = {}) {
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => `city|${o.key || ''}|${o.local ? 1 : 0}|${prevKey}`;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(mat, sh, r);
    Object.assign(sh.uniforms, { uSH: U.uSH, uCO: U.uCO, uTime: U.uTime }, o.uniforms || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + COMMON_V + (o.vpars || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
{ vec4 cp = vec4(transformed, 1.0); vec3 cn = objectNormal;
#ifdef USE_INSTANCING
  cp = instanceMatrix * cp; cn = mat3(instanceMatrix) * cn;
#endif
  ${o.local ? 'vCP = cp.xyz; vCN = cn;' : 'vCP = (modelMatrix * cp).xyz - uCO; vCN = mat3(modelMatrix) * cn;'} }
${o.vbody || ''}`);
    let lights = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= cShadow;');
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON_F + (o.pars || ''))
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ vec3 cN = normalize(vCN); ${o.noSun ? 'cShadow = 0.0;' : 'cityLight(vCP, cN);'}\n${o.body || ''} }\ntotalEmissiveRadiance += cEmis;`)
      .replace('#include <lights_fragment_begin>', lights)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= cAO; reflectedLight.indirectSpecular *= mix(cAO, 1.0, 0.45);');
    if (o.refl) f = f.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nradiance = mix(radiance, cRefl.rgb, cRefl.a);');
    sh.fragmentShader = f;
  };
  mat.needsUpdate = true; return mat;
}

/* ------------------------------------------------------------------ facades */
const FACADE_PARS = (glass) => `
varying vec2 vFu; varying vec4 vF; varying vec4 vFc; uniform sampler2D tM, tN; uniform vec2 tS; uniform vec3 uSunW;
// a room behind the window: p = entry point inside the bay/floor cell, d = ray going in (z > 0 is deeper)
vec3 room(vec2 p, vec3 d, vec3 size, vec2 id, float shop) {
  float r1 = h21(id + 3.7), r2 = h21(id * 1.7 + 9.1), r3 = h21(id * 2.3 + 1.3);
  vec3 inv = 1.0 / max(abs(d), vec3(1e-4));
  vec3 t = vec3(d.x > 0.0 ? size.x - p.x : p.x, d.y > 0.0 ? size.y - p.y : p.y, size.z) * inv;
  float k = min(t.x, min(t.y, t.z)); vec3 q = vec3(p, 0.0) + d * k; vec3 c;
  vec3 wall = mix(vec3(.62,.58,.5), mix(vec3(.42,.5,.55), vec3(.7,.5,.38), r2), r1 * .7);
  if (k == t.z) { // back wall: door, picture or shelves
    c = wall; vec2 b = q.xy / size.xy;
    if (shop > .5) { float sh = step(.12, fract(q.y * 2.2)); c = mix(vec3(.2,.14,.1), .08 + .42 * vec3(1.,.8,.62) * vec3(h21(floor(q.xy * vec2(6., 2.2)) + id), h21(floor(q.xy * vec2(6., 2.2)) + id + 7.), h21(floor(q.xy * vec2(6., 2.2)) + id + 13.)), sh * step(q.y, 2.3)); }
    else { float pic = step(abs(b.x - .3 - .4 * r3), .13) * step(abs(b.y - .55), .14); c = mix(c, vec3(r3, r1, r2) * .6 + .1, pic); float dr = step(abs(b.x - .8 + .6 * r1), .12) * step(b.y, .7); c = mix(c, vec3(.3,.2,.13), dr); }
  } else if (k == t.y) { if (d.y > 0.0) { float l = step(abs(fract(q.z * .5) - .5), .09) * step(abs(q.x / size.x - .5), .32); c = vec3(.75) + l * 2.4; } else c = mix(vec3(.26,.2,.15), vec3(.3,.32,.35), r2) * (.8 + .2 * step(.5, fract(q.z * 1.6))); }
  else { c = wall * .82;
    if (shop > .5) { vec2 g = vec2(q.z * 5.5, q.y * 2.1); float bx = h21(floor(g) + id), tall = .45 + .45 * h21(floor(g) + id + 5.0), item = step(fract(g.y), tall) * step(.07, fract(g.x)) * step(.1, bx); vec3 gc = .12 + .6 * vec3(h21(floor(g) + 3.0), h21(floor(g) + 11.0), h21(floor(g) + 17.0)) * vec3(1., .85, .7); float board = step(.9, fract(g.y));
      vec3 sh = mix(vec3(.13,.09,.06), gc, item); sh = mix(sh, vec3(.4,.27,.16), board); c = mix(c, sh, step(q.y, 2.35) * step(.7, q.z)); }
    else { float f = step(q.y, .9 + r3 * .5) * step(.8, q.z) * step(q.z, 2.6); c = mix(c, vec3(.24,.17,.12) * (.6 + r2), f); } }
  float lit = shop > .5 ? 1.0 : step(.62, h21(id + 21.5));
  vec3 lamp = mix(vec3(1.0,.72,.42), vec3(.95,.93,.85), step(.6, r2));
  float dayFall = .34 * exp(-q.z * .55);
  return c * (lit * lamp * (shop > .5 ? .95 : .7) + dayFall * vec3(.75,.85,1.0) + .015);
}
float aa(float d, float w) { return 1.0 - smoothstep(-w, w, d); }
`;
const FACADE_BODY = (glass) => `
{
  vec3 fN = cN, fT = normalize(cross(vec3(0.,1.,0.), fN));
  vec3 Vw = normalize(cameraPosition - (vCP + uCO2)); vec3 vt = vec3(dot(Vw, fT), Vw.y, max(dot(Vw, fN), .12));
  float bay = vF.x, fh = vF.y, seed = vF.z, gh = vF.w, H = vFc.a, u = vFu.x, v = vFu.y;
  vec2 px = vec2(fwidth(u), fwidth(v)); float fw = clamp(max(px.x, px.y), .002, 4.0), near = 1.0 - smoothstep(.05, .22, fw);
  bool shop = v < gh; float cu = floor(u / bay), fu = (fract(u / bay) - .5) * bay;
  float v2 = shop ? v : v - gh, cell = shop ? gh : fh, cf = shop ? -1.0 : floor(v2 / fh), fv = shop ? v : v2 - cf * fh;
  bool top = v > H - 1.25; vec2 id = vec2(cu, cf) + seed * 37.0;
  // window rectangle
  float hw, s0, s1, rev; float door = 0.0;
  if (shop) { hw = bay * .5 - .22; s0 = .55; s1 = min(gh - 1.15, 3.6); rev = .16; if (mod(cu, 3.0) == 1.0) { s0 = .03; door = 1.0; } ${glass ? 's1 = gh - .55; s0 = .06; rev = .1;' : ''} }
  else { ${glass ? 'hw = bay * .5 - .035; s0 = .78; s1 = fh - .03; rev = .05;' : 'hw = bay * (.27 + .1 * h11(seed)); s0 = .82; s1 = fh - .42; rev = .2;'} }
  vec2 mid = vec2(0.0, (s0 + s1) * .5), hs = vec2(hw, (s1 - s0) * .5);
  vec2 q0 = abs(vec2(fu, fv) - mid) - hs; float sd = max(q0.x, q0.y);
  float win = top ? 0.0 : aa(sd, fw * .7);
  // solid wall
  vec2 tu = vFu / tS; vec4 tn = texture2D(tN, tu); vec3 wall = texture2D(tM, tu).rgb;
  float big = texture2D(tM, vFu * vec2(.031, .023) + seed).r, streak = texture2D(tM, vec2(u * .23 + seed, v * .008)).r;
  wall *= vFc.rgb * (.72 + .5 * big);
  float under = 0.0; if (!top) under = smoothstep(1.4, 0.0, s0 - fv) * step(fv, s0) * step(abs(fu), hw + .1);
  wall *= 1.0 - (.26 * under + .08) * smoothstep(.45, .8, streak) - .22 * exp(-v * 1.1);
  wall *= 1.0 - .28 * smoothstep(3.0, 0.0, H - v) * smoothstep(.3, .7, streak);
  // raised surround and sill, shaded edge (reads as real depth from the street)
  float sur = aa(max(abs(fu) - hw - .14, abs(fv - mid.y) - hs.y - .14), fw) * (1.0 - win), sill = aa(max(abs(fu) - hw - .2, abs(fv - s0 + .09) - .09), fw) * (1.0 - win);
  ${glass ? '' : 'if (!top) wall = mix(wall, wall * 1.16 + .03, max(sur * .7, sill)); wall *= 1.0 - .4 * near * (1.0 - win) * smoothstep(.12, .0, abs(fv - s0 + .2)) * step(abs(fu), hw + .2);'}
  ${glass ? 'wall = mix(vFc.rgb * .5, vFc.rgb * .9, step(.03, fv)) * (.85 + .2 * h21(id));' : ''}
  diffuseColor.rgb = wall; float rough = tn.b, metal = 0.0; vec2 bump = (tn.xy * 2.0 - 1.0) * near * ${glass ? '0.0' : '1.0'}; float cav = mix(1.0, tn.a, near);
  ${glass ? 'rough = .28; metal = .55; if (top) { rough = .5; metal = .3; }' : ''}
  if (win > .01) {
    vec2 off = -vt.xy / vt.z * rev; vec2 g = vec2(fu, fv) + off; vec2 q1 = abs(g - mid) - hs; float gd = max(q1.x, q1.y); float gl = aa(gd, fw * .5);
    vec3 reveal = wall * (g.y > s1 ? .35 : g.y < s0 ? .95 : .6);
    // frame, mullions, transoms
    float fr = .055; float bars = max(abs(gd + fr) - fr, -1.0); float mull = abs(g.x) - .025; float trans = abs(g.y - s1 + (shop ? .75 : ${glass ? '9.0' : '.62'})) - .025;
    float frame = max(aa(bars, fw), max(aa(mull, fw) * ${glass ? '(shop ? 1.0 : 0.0)' : '1.0'}, aa(trans, fw)));
    if (door > .5) { frame = max(frame, aa(abs(g.y - 2.35) - .05, fw)); frame = max(frame, aa(max(abs(abs(g.x) - .13) - .018, abs(g.y - 1.05) - .3), fw)); }
    vec3 frameC = ${glass ? 'vec3(.16,.17,.18)' : 'mix(vec3(.75,.73,.68), vec3(.09,.1,.11), step(.45, h11(seed + 4.0)))'}; if (shop) frameC = vec3(.07,.075,.08);
    // glass + room
    vec3 dir = normalize(vec3(-vt.x, -vt.y, vt.z)); vec3 rm;
    float nb = ${glass ? '4.0' : '(shop ? 3.0 : 1.0)'}, rw = bay * nb; vec2 cellP = vec2(mod(u, rw) + off.x, g.y), rid = vec2(floor(u / rw), cf) + seed * 37.0;
    if (fw < .3) rm = room(clamp(cellP, vec2(.01), vec2(rw, cell) - .01), dir, vec3(rw, cell, shop ? 7.0 : ${glass ? '7.5' : '4.6'}), rid, shop ? ${glass ? '0.0' : '1.0'} : 0.0);
    else rm = (shop ? vec3(.5,.36,.2) : mix(vec3(.05,.055,.06), vec3(.42,.29,.16), step(.62, h21(rid + 21.5)))) * .8;
    float bl = h21(id + 5.5), drop = bl < .4 ? 0.0 : (bl - .4) * 1.1; // roller blinds
    if (!shop && g.y > s1 - drop * (s1 - s0)) rm = mix(rm, vec3(.5,.47,.41) * (.45 + .4 * cShadow) * (.92 + .08 * step(.5, fract(g.y * 14.0))), .9);
    float F = .05 + .95 * pow(1.0 - vt.z, 5.0);
    float isG = gl * (1.0 - frame);
    vec3 f0 = ${glass ? 'mix(vec3(.2,.26,.3), vFc.rgb, .45)' : 'vec3(.12,.13,.14)'}; if (shop) f0 = vec3(.07);
    vec3 solid = mix(reveal, frameC, gl * frame);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(solid, f0, isG), win); rough = mix(rough, mix(.55, .045, isG), win); metal = mix(metal, isG, win); bump *= 1.0 - win;
    cEmis += win * isG * rm * (1.0 - F) * ${glass ? '(shop ? .85 : .5)' : '.8'};
    cav = mix(cav, mix(.75, 1.0, isG), win);
    // every pane sits a hair out of true: real curtain walls never mirror perfectly
    vec2 tilt = (vec2(h21(id + .3), h21(id + 8.3)) - .5) * .014 + .004 * sin(vFu.yx * vec2(1.7, 1.1) + seed); bump += tilt * win * isG;
    // the street reflected in the glass, with correct parallax
    vec3 R = reflect(-Vw, normalize(fN + fT * tilt.x + vec3(0., tilt.y, 0.))); float rn = max(dot(R, fN), .04), D = 30.0, tt = D / rn;
    float qu = u + dot(R, fT) * tt, qy = v + R.y * tt, bid = floor(qu / 27.0), bh = 12.0 + 58.0 * h11(bid + seed * 3.0) * h11(bid * 1.7 + 4.0);
    float aw = clamp(fw * 2.5, .05, 3.0), inB = 1.0 - smoothstep(bh - aw, bh + aw, qy);
    float sunB = max(dot(-fN, uSunW), 0.0) * (qy > 14.0 ? 1.0 : .35);
    vec3 wB = mix(vec3(.4,.31,.25), vec3(.42,.43,.44), h11(bid + 2.2)); float wn = smoothstep(.2, .3, fract(qu / 3.1)) * smoothstep(.3, .4, fract(qy / 3.6)); wn = mix(wn, .4, smoothstep(.25, .9, fw * 2.2 / max(vt.z, .12)));
    vec3 rB = mix(wB, vec3(.09,.12,.16), wn * .8) * (vec3(.3,.34,.42) + vec3(2.3,1.7,1.05) * sunB); if (qy < 0.0) rB = vec3(.12,.12,.125);
    cRefl = vec4(rB, inB * win * isG);
  }
  roughnessFactor = clamp(rough, .04, 1.0); metalnessFactor = metal; cAO *= cav;
  normal = normalize((viewMatrix * vec4(normalize(fN + fT * bump.x + vec3(0., bump.y, 0.)), 0.)).xyz);
}
`;
/** Facade material. kind: 'glass'|'brick'|'concrete'|'stone'. Geometry needs aF (bay, floor, seed, ground floor) and aFc (tint, height). */
export function facadeMaterial(kind, U) {
  const set = textureSets()[kind === 'glass' ? 'concrete' : kind], glass = kind === 'glass';
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 }); m.name = 'city-' + kind; m.defines = { ...m.defines };
  return citify(m, U, {
    key: 'facade-' + (glass ? 'g' : 'm'), local: true, refl: true,
    uniforms: { tM: { value: set.map }, tN: { value: set.nrm }, tS: { value: new THREE.Vector2(...set.m) }, uSunW: U.uSun, uCO2: U.uCO },
    vpars: 'attribute vec4 aF; attribute vec4 aFc; varying vec2 vFu; varying vec4 vF; varying vec4 vFc;\n', vbody: 'vFu = uv; vF = aF; vFc = aFc;',
    pars: 'uniform vec3 uCO2;\n' + FACADE_PARS(glass), body: FACADE_BODY(glass),
  });
}

/* ------------------------------------------------------------------ textured surfaces (uv in metres) and ground */
const SURF_BODY = `{
  vec2 su = SUV / tS; vec4 tn = texture2D(tN, su); vec3 c = texture2D(tM, su).rgb; float big = texture2D(tM, SUV * .037).r, near = 1.0 - smoothstep(20.0, 70.0, length(vViewPosition));
  diffuseColor.rgb *= c * (.74 + .5 * big); roughnessFactor = clamp(roughnessFactor * tn.b, .05, 1.0); cAO *= mix(1.0, tn.a, near);
  vec3 aT = abs(cN.y) > .7 ? vec3(1.,0.,0.) : normalize(cross(vec3(0.,1.,0.), cN)), aB = cross(cN, aT); vec2 b = (tn.xy * 2. - 1.) * near;
  normal = normalize((viewMatrix * vec4(normalize(cN + aT * b.x + aB * b.y), 0.)).xyz);
  EXTRA
}`;
export function surfaceMaterial(kind, U, { color = 0xffffff, rough = 1, metal = 0, vertexColors = false, planar = false, extra = '', key = '', local = true, noSun = false, pars = '', uniforms = {} } = {}) {
  const s = textureSets()[kind], m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, vertexColors });
  return citify(m, U, { key: `surf${planar ? 'p' : 'u'}${key}`, local, noSun, uniforms: { tM: { value: s.map }, tN: { value: s.nrm }, tS: { value: new THREE.Vector2(...s.m) }, ...uniforms },
    vpars: planar ? '' : 'varying vec2 vSu;\n', vbody: planar ? '' : 'vSu = uv;', pars: 'uniform sampler2D tM, tN; uniform vec2 tS;\n' + (planar ? '' : 'varying vec2 vSu;\n') + pars,
    body: SURF_BODY.replace(/SUV/g, planar ? 'vCP.xz' : 'vSu').replace('EXTRA', extra) });
}
/** Asphalt with everything a real street has: lanes, crossings, stop lines, tyre polish, patches, oil, manholes. Grid pitch 100 m, half width 9 m. */
export function roadMaterial(U) {
  return surfaceMaterial('asphalt', U, { planar: true, key: 'road', extra: `
  vec2 g = abs(mod(vCP.xz + 50.0, 100.0) - 50.0); bool ax = g.x < 9.05, az = g.y < 9.05; float fw = clamp(max(fwidth(vCP.x), fwidth(vCP.z)), .004, 2.0);
  float a = ax ? g.x : g.y, l = ax ? vCP.z : vCP.x, e = ax ? g.y : g.x, s = ax ? vCP.x : vCP.z; float ss = mod(s + 50.0, 100.0) - 50.0; float paint = 0.0, yel = 0.0;
  float wear = texture2D(tM, vCP.xz * .11).r, wear2 = texture2D(tM, vCP.xz * .53 + .3).g;
  #define LN(d, w) (1.0 - smoothstep((w) - fw, (w) + fw, abs(d)))
  if (!(ax && az)) {
    float open = smoothstep(14.9, 15.1, e);
    yel = max(LN(a - .16, .055), 0.0) * open;
    float dash = smoothstep(.0, .06, .5 - abs(fract(l / 9.0) - .5) - .33); paint = max(paint, LN(a - 3.5, .06) * dash * open);
    paint = max(paint, LN(a - 6.8, .05) * open);
    float bars = step(.5, fract(s / 1.1)); bars = mix(bars, .5, smoothstep(.2, 1.0, fw)); paint = max(paint, bars * (1.0 - smoothstep(1.5 - fw, 1.5 + fw, abs(e - 11.4))) * step(a, 8.3));
    paint = max(paint, LN(e - 14.2, .2) * step(a, 6.7) * step(0.0, (ax ? (mod(vCP.z + 50.0, 100.0) - 50.0) : -(mod(vCP.x + 50.0, 100.0) - 50.0)) * ss));
    vec4 ta = (vec4(a) - vec4(1.0, 2.6, 4.4, 5.9)) / .42; float tr = dot(exp(-ta * ta), vec4(1.0)) * (.5 + wear); diffuseColor.rgb *= 1.0 - .07 * tr; roughnessFactor *= 1.0 - .04 * tr;
    float oil = smoothstep(.56, .72, texture2D(tN, vCP.xz * .05).b * .2 + wear * .9) * LN(a - 7.9, .7); diffuseColor.rgb *= 1.0 - .45 * oil; roughnessFactor *= 1.0 - .4 * oil;
  }
  // repaired patches with sealed edges
  vec2 pc = floor(vCP.xz / vec2(7.0, 11.0)); float ph = h21(pc); if (ph > .8) { vec2 pf = abs(fract(vCP.xz / vec2(7.0, 11.0)) - .5) * vec2(7.0, 11.0) - vec2(1.2 + ph, 1.0 + 2.0 * h21(pc + 3.0)); float pd = max(pf.x, pf.y); diffuseColor.rgb *= 1.0 - .22 * step(pd, 0.0) - .35 * LN(pd, .035); }
  // manhole covers
  vec2 mc = vec2(mod(vCP.x + 50.0, 100.0) - 50.0 - 2.0, mod(vCP.z + 20.0, 46.0) - 23.0); float mr = length(mc); if (mr < .5) { float gr = step(.4, fract(mc.x * 9.0)) * step(.4, fract(mc.y * 9.0)); diffuseColor.rgb = vec3(.09,.085,.08) * (1.0 + gr * .8); roughnessFactor = .5; metalnessFactor = .75; if (mr > .42) diffuseColor.rgb *= .45; }
  float keep = smoothstep(.2, .42, wear2 * .55 + wear * .5); paint *= mix(.45, 1.0, keep); yel *= mix(.5, 1.0, keep);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62,.61,.58) * (.75 + .4 * wear2), paint * .9); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62,.4,.06) * (.75 + .4 * wear2), yel * .9);
  diffuseColor.rgb *= 1.0 - .45 * smoothstep(8.3, 9.0, a) * (ax != az ? 1.0 : 0.0); roughnessFactor = clamp(roughnessFactor, .25, 1.0);` });
}
/** Pavement: 1.2 m slabs, granite kerb, gum and stains. */
export function pavementMaterial(U) {
  return surfaceMaterial('pave', U, { planar: true, color: 0xb9b4aa, key: 'pave', extra: `
  if (cN.y > .5) {
    vec2 g = abs(mod(vCP.xz + 50.0, 100.0) - 50.0); float edge = min(g.x, g.y) - 9.0, fw = clamp(max(fwidth(vCP.x), fwidth(vCP.z)), .003, 2.0);
    vec2 sl = vCP.xz / 1.2, sf = abs(fract(sl) - .5) * 1.2; float j = max(sf.x, sf.y); float joint = smoothstep(.588 - fw, .594, j) * (1.0 - smoothstep(.1, .5, fw)); float st = h21(floor(sl));
    diffuseColor.rgb *= (.86 + .24 * st) * (1.0 - .55 * joint); 
    if (edge < .32) { diffuseColor.rgb = vec3(.36,.35,.34) * (.7 + .6 * texture2D(tM, vCP.xz * .9).r) * (1.0 - .5 * smoothstep(.03 + fw, 0.0, abs(fract((g.x < g.y ? vCP.z : vCP.x) / 1.8) - .5) * 1.8)); if (edge > .29) diffuseColor.rgb *= .5; }
    float gum = smoothstep(.09, .06, length(fract(vCP.xz * .7 + st) - .5) * step(.72, h21(floor(vCP.xz * .7 + st)))) ; if (h21(floor(vCP.xz * .7 + st) + 5.0) > .8) diffuseColor.rgb *= 1.0 - .35 * gum;
    float stain = smoothstep(.6, .85, texture2D(tM, vCP.xz * .06 + .4).r); diffuseColor.rgb *= 1.0 - .3 * stain; roughnessFactor *= 1.0 - .2 * stain;
  } else diffuseColor.rgb *= .75;` });
}

/* ------------------------------------------------------------------ geometry helpers */
/** Collects quads/boxes with normal, uv in metres and optional colour; builds one geometry. */
export class Quads {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.f = []; this.fc = []; this.i = []; }
  quad(a, b, c, d, n, uv, col = [1, 1, 1], f = null, fc = null) { // a,b,c,d counter-clockwise seen from the front
    const o = this.p.length / 3; this.p.push(...a, ...b, ...c, ...d);
    for (let k = 0; k < 4; k++) { this.n.push(...n); this.u.push(uv[k][0], uv[k][1]); this.c.push(...col); if (f) { this.f.push(...f); this.fc.push(...fc); } }
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); return this;
  }
  /** Axis box from min to max; faces string picks sides ('xXyYzZ', capital = positive). */
  box(x0, y0, z0, x1, y1, z1, col = [1, 1, 1], faces = 'xXyYzZ') {
    const q = (a, b, c, d, n, uv) => this.quad(a, b, c, d, n, uv, col);
    if (faces.includes('X')) q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], [[-z1, y0], [-z0, y0], [-z0, y1], [-z1, y1]]);
    if (faces.includes('x')) q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [[z0, y0], [z1, y0], [z1, y1], [z0, y1]]);
    if (faces.includes('Z')) q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
    if (faces.includes('z')) q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [[-x1, y0], [-x0, y0], [-x0, y1], [-x1, y1]]);
    if (faces.includes('Y')) q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]]);
    if (faces.includes('y')) q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
    return this;
  }
  /** Any indexed/non-indexed three geometry with a transform and flat colour. */
  add(geo, m4, col = [1, 1, 1], uvScale = 1) {
    const g = m4 ? geo.clone().applyMatrix4(m4) : geo, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, o = this.p.length / 3, C = g.attributes.color;
    for (let k = 0; k < P.count; k++) { this.p.push(P.getX(k), P.getY(k), P.getZ(k)); this.n.push(N.getX(k), N.getY(k), N.getZ(k)); this.u.push(U ? U.getX(k) * uvScale : 0, U ? U.getY(k) * uvScale : 0); if (C) this.c.push(C.getX(k) * col[0], C.getY(k) * col[1], C.getZ(k) * col[2]); else this.c.push(...col); }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(o + g.index.getX(k)); else for (let k = 0; k < P.count; k++) this.i.push(o + k);
    if (g !== geo) g.dispose(); return this;
  }
  build() {
    const g = new THREE.BufferGeometry(), A = (a, s) => new THREE.BufferAttribute(new Float32Array(a), s);
    g.setAttribute('position', A(this.p, 3)); g.setAttribute('normal', A(this.n, 3)); g.setAttribute('uv', A(this.u, 2)); g.setAttribute('color', A(this.c, 3));
    if (this.f.length) { g.setAttribute('aF', A(this.f, 4)); g.setAttribute('aFc', A(this.fc, 4)); }
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); g.computeBoundingSphere(); return g;
  }
  get tris() { return this.i.length / 3; }
}
