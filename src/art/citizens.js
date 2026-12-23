// CouchCape citizens: the people of Aurelia and the Seam worlds.
// 100% procedural. One merged, vertex-colored mesh per citizen (1 draw call).
// Arms and head are posed in the vertex shader (per-vertex "part" id + per-citizen uniforms),
// so states (idle / wave / help / cheer / ride) cost zero allocations per frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paintGlass, fitText } from '../menu.js';

const PI = Math.PI;
const _c = new THREE.Color();

// ---------------------------------------------------------------- palettes
export const SKIN = [0xf7d7bf, 0xedbf9b, 0xd59f76, 0xb47a52, 0x8a5634, 0x5e3a23];
export const HAIR = { black: 0x221a17, brown: 0x5b3a24, auburn: 0x9a4426, blond: 0xe6c172, grey: 0xb9b6b2, white: 0xf0eee8, teal: 0x3aa6a0, plum: 0x6b3a6e };
export const PALETTES = {
  aurelia:     [0xff8a7a, 0x7fd6c2, 0x6fb4ff, 0xffd56b, 0xc6a3ff, 0xff9fc7, 0xffffff, 0x3e5a8c],
  shatterbelt: [0xff9a3d, 0x2f4a7a, 0xd8e2ee, 0x6fd3ff, 0xffd24a, 0x9aa7b8, 0xe0574a, 0x24324f],
  lumen:       [0x2de2ff, 0xff4fd8, 0x203058, 0xf3f6ff, 0x9b7bff, 0x3cffb0, 0x16223f, 0xffe066],
  mudlark:     [0xd9773e, 0xc9a25a, 0x7d8f45, 0xf1e1c2, 0x9c5a3a, 0x5f7f86, 0xe6b8a0, 0x6a4a35],
  paradox:     [0xc8a2ff, 0x8fe3c8, 0xff9ec2, 0xf7f1e3, 0x2b2258, 0xf2c14e, 0x6c8cff, 0xffffff],
  metro:       [0x2f3e5c, 0x8a8f98, 0xb8483c, 0xe8e2d6, 0x4a6b5a, 0xc99a4a, 0x6b4a3a, 0x24262e],
  ocean:       [0xf2b134, 0x1f4f6e, 0xe8edf2, 0xd9534f, 0x2f7f86, 0x8a9aa8, 0x3a5a40, 0x16263a],
  summit:      [0xd8432f, 0x2f6b4f, 0x3a5f8f, 0xf2c14e, 0x6b5a4a, 0xe8edf2, 0x7a4a8a, 0x2c2f3a],
  orbit:       [0xf2f4f8, 0xe8772e, 0x2f4a7a, 0xc9d1dc, 0x6fd3ff, 0x8a93a6, 0xf2c14e, 0x1c2438]
};

// ---------------------------------------------------------------- roster (all original)
// age: adult | kid | elder ; build: slim | avg | broad ; hair style: short | bun | long | curly | pony | bald | crop | puffs
export const ROSTER = {
  mira:   { name: 'Mira',        age: 'adult', build: 'avg',   skin: 2, hair: 'brown',  style: 'bun',   top: 0, bottom: 7, dress: true },
  theo:   { name: 'Theo',        age: 'kid',   build: 'avg',   skin: 2, hair: 'brown',  style: 'curly', top: 3, bottom: 2, backpack: 4 },
  pip:    { name: 'Pip',         age: 'kid',   build: 'slim',  skin: 1, hair: 'auburn', style: 'pony',  top: 1, bottom: 5, dress: true },
  rosa:   { name: 'Nana Rosa',   age: 'elder', build: 'avg',   skin: 1, hair: 'white',  style: 'bun',   top: 4, bottom: 7, dress: true, glasses: true, cane: true },
  oduya:  { name: 'Grandpa Odu', age: 'elder', build: 'broad', skin: 5, hair: 'grey',   style: 'bald',  top: 1, bottom: 7, glasses: true, beard: true },
  sol:    { name: 'Sol',         age: 'adult', build: 'slim',  skin: 3, hair: 'black',  style: 'crop',  top: 2, bottom: 7, wheelchair: true, scarf: 3 },
  ines:   { name: 'Ines',        age: 'adult', build: 'slim',  skin: 0, hair: 'blond',  style: 'long',  top: 5, bottom: 2 },
  bram:   { name: 'Bram',        age: 'adult', build: 'broad', skin: 4, hair: 'black',  style: 'short', top: 3, bottom: 7, beard: true },
  juno:   { name: 'Juno',        age: 'kid',   build: 'avg',   skin: 4, hair: 'black',  style: 'puffs', top: 4, bottom: 1 },
  kai:    { name: 'Kai',         age: 'adult', build: 'avg',   skin: 2, hair: 'teal',   style: 'short', top: 1, bottom: 7, scarf: 0 },
  wren:   { name: 'Wren',        age: 'elder', build: 'slim',  skin: 0, hair: 'grey',   style: 'short', top: 2, bottom: 7, glasses: true, hat: 3 },
  tavi:   { name: 'Tavi',        age: 'kid',   build: 'slim',  skin: 5, hair: 'black',  style: 'crop',  top: 0, bottom: 2, hat: 1 },
  lumi:   { name: 'Lumi',        age: 'adult', build: 'avg',   skin: 3, hair: 'plum',   style: 'pony',  top: 6, bottom: 2 },
  hollis: { name: 'Hollis',      age: 'elder', build: 'broad', skin: 2, hair: 'white',  style: 'short', top: 5, bottom: 7, beard: true, cane: true },
  ana:    { name: 'Ana',         age: 'adult', build: 'avg',   skin: 5, hair: 'black',  style: 'puffs', top: 3, bottom: 1, wheelchair: true },
  ezra:   { name: 'Ezra',        age: 'kid',   build: 'avg',   skin: 0, hair: 'blond',  style: 'short', top: 2, bottom: 7, backpack: 0 },
  dana:   { name: 'Officer Dana',  age: 'adult', build: 'avg',   skin: 3, hair: 'black',  style: 'bun',   top: 0, bottom: 0, hat: 0 },
  marlo:  { name: 'Captain Marlo', age: 'adult', build: 'broad', skin: 2, hair: 'grey',   style: 'short', top: 0, bottom: 1, hat: 1, beard: true },
  tenzin: { name: 'Ranger Tenzin', age: 'adult', build: 'avg',   skin: 3, hair: 'black',  style: 'crop',  top: 1, bottom: 4, hat: 4, backpack: 0 },
  nova:   { name: 'Commander Nova', age: 'adult', build: 'slim', skin: 4, hair: 'black',  style: 'puffs', top: 0, bottom: 0, scarf: 1 },
  cora:   { name: 'Deckhand Cora', age: 'adult', build: 'slim',  skin: 3, hair: 'auburn', style: 'pony',  top: 0, bottom: 1 }
};
export const ROSTER_IDS = Object.keys(ROSTER);

// ---------------------------------------------------------------- geometry building
function col(hex, k = 1) { _c.setHex(hex); return [_c.r * k, _c.g * k, _c.b * k]; }
const shade = (rgb, k) => [rgb[0] * k, rgb[1] * k, rgb[2] * k];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

class Kit {
  constructor() { this.list = []; }
  // add a geometry: color = linear rgb triplet, part: 0 body, 1 arm(+x), 2 arm(-x), 3 head
  add(geo, rgb, part, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo : geo; // built-ins are indexed
    if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz);
    if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    g.deleteAttribute('uv');
    const n = g.attributes.position.count, nor = g.attributes.normal.array;
    const c = new Float32Array(n * 3), p = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const k = 0.86 + 0.14 * nor[i * 3 + 1]; // soft top light baked in
      c[i * 3] = rgb[0] * k; c[i * 3 + 1] = rgb[1] * k; c[i * 3 + 2] = rgb[2] * k; p[i] = part;
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setAttribute('part', new THREE.BufferAttribute(p, 1));
    this.list.push(g); return g;
  }
  merge(scale) {
    const g = mergeGeometries(this.list, false);
    for (const x of this.list) x.dispose();
    // grounding: darken toward the feet (cheap ambient occlusion)
    const pos = g.attributes.position.array, c = g.attributes.color.array;
    for (let i = 0; i < pos.length / 3; i++) { const y = pos[i * 3 + 1]; const k = 0.72 + 0.28 * Math.min(1, Math.max(0, y / 0.45)); c[i * 3] *= k; c[i * 3 + 1] *= k; c[i * 3 + 2] *= k; }
    g.scale(scale, scale, scale);
    g.computeBoundingSphere();
    return g;
  }
}
const sph = (r, w = 10, h = 7) => new THREE.SphereGeometry(r, Math.min(w, r < 0.04 ? 6 : r < 0.1 ? 8 : w), Math.min(h, r < 0.04 ? 4 : r < 0.1 ? 5 : h));
const cap = (r, len, rs = 6) => new THREE.CapsuleGeometry(r, len, 2, Math.min(rs, 6));
const cyl = (rt, rb, h, s = 10) => new THREE.CylinderGeometry(rt, rb, h, s);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const tor = (r, t, rs = 4, ts = 12, arc = PI * 2) => new THREE.TorusGeometry(r, t, Math.min(rs, 6), Math.min(ts, 22), arc);
function lathe(pts, segs = 16) { return new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), segs); }

const geoCache = new Map();

// Build the merged geometry + pose pivots for one citizen spec.
export function buildCitizenGeometry(spec, palette = 'aurelia') {
  const key = JSON.stringify(spec) + palette;
  if (geoCache.has(key)) return geoCache.get(key);
  const P = PALETTES[palette] || PALETTES.aurelia;
  const kid = spec.age === 'kid', elder = spec.age === 'elder';
  const S = kid ? 0.64 : elder ? 0.95 : 1.0;          // overall scale
  const hs = kid ? 1.38 : 1.14;                        // head scale (kids: bigger heads, rounder faces)
  const bw = spec.build === 'slim' ? 0.88 : spec.build === 'broad' ? 1.2 : 1.0;
  const skin = col(SKIN[spec.skin | 0]);
  const hair = col(HAIR[spec.hair] || HAIR.brown);
  const top = col(P[(spec.top | 0) % P.length]);
  const bottom = col(P[(spec.bottom | 0) % P.length], 0.85);
  const shoe = col(elder ? 0x5a4636 : 0x2c2f3a);
  const K = new Kit();
  const seated = !!spec.wheelchair;
  const hipY = seated ? 0.56 : 0.86, dy = hipY - 0.86;      // seated: upper body drops
  // ---- legs
  if (!seated) {
    for (const s of [-1, 1]) {
      K.add(cap(0.084 * Math.min(1.15, bw), 0.6), spec.dress ? mix(skin, bottom, 0.35) : bottom, 0, s * 0.1 * bw, 0.47, 0);
      K.add(sph(0.09, 12, 8), shoe, 0, s * 0.1 * bw, 0.055, 0.045, 1, 0.62, 1.5);
    }
  } else {
    for (const s of [-1, 1]) {
      K.add(cap(0.075, 0.34), bottom, 0, s * 0.11, hipY, 0.17, 1, 1, 1, PI / 2);   // thighs
      K.add(cap(0.065, 0.34), bottom, 0, s * 0.11, 0.33, 0.36);                     // shins
      K.add(sph(0.075, 12, 8), shoe, 0, s * 0.11, 0.13, 0.42, 1, 0.6, 1.5);
    }
    // wheelchair (bright teal frame, soft grey tires)
    const frame = col(0x2fb8b0), tire = col(0x3b3f4a), seat = col(0x1f6f8f), chrome = col(0xdfe6ee);
    K.add(box(0.48, 0.06, 0.44), seat, 0, 0, hipY - 0.1, 0.12);
    K.add(box(0.46, 0.42, 0.05), seat, 0, 0, hipY + 0.16, -0.13, 1, 1, 1, -0.12);
    for (const s of [-1, 1]) {
      K.add(tor(0.29, 0.03, 6, 22), tire, 0, s * 0.3, 0.3, -0.02, 1, 1, 1, 0, PI / 2);
      K.add(tor(0.25, 0.012, 4, 18), chrome, 0, s * 0.34, 0.3, -0.02, 1, 1, 1, 0, PI / 2);
      K.add(cyl(0.035, 0.035, 0.06, 10), frame, 0, s * 0.31, 0.3, -0.02, 1, 1, 1, 0, 0, PI / 2);
      K.add(cyl(0.015, 0.015, 0.46, 6), frame, 0, s * 0.25, hipY - 0.04, 0.1, 1, 1, 1, PI / 2);
      K.add(cyl(0.015, 0.015, 0.5, 6), frame, 0, s * 0.25, 0.33, 0.33, 1, 1, 1, 0.25);
      K.add(sph(0.05, 10, 8), tire, 0, s * 0.22, 0.05, 0.36);
      K.add(cyl(0.015, 0.015, 0.5, 6), frame, 0, s * 0.23, hipY + 0.18, -0.16, 1, 1, 1, -0.12);
    }
    K.add(box(0.36, 0.025, 0.12), frame, 0, 0, 0.09, 0.44);
  }
  // ---- torso (lathe = smooth silhouette), flattened front-to-back
  const tY = 0.8 + dy;
  const torso = lathe([[0.0, 0], [0.17, 0.02], [0.185, 0.14], [0.165, 0.32], [0.2, 0.5], [0.205, 0.58], [0.15, 0.65], [0.06, 0.68], [0.0, 0.68]], 12);
  K.add(torso, top, 0, 0, tY, 0, bw, 1, 0.72);
  // belt / waist band
  K.add(cyl(0.172 * bw, 0.175 * bw, 0.04, 12), shade(bottom, 0.7), 0, 0, tY + 0.08, 0, 1, 1, 0.74);
  if (spec.dress && !seated) {
    K.add(lathe([[0.0, 0.0], [0.28, 0.0], [0.215, 0.36], [0.175, 0.5]], 12), top, 0, 0, tY - 0.46, 0, bw, 1, 0.82);
    K.add(tor(0.28 * bw, 0.018, 4, 18), shade(top, 0.75), 0, 0, tY - 0.455, 0, 1, 0.82, 1, PI / 2); // hem trim
  }
  // collar detail
  K.add(tor(0.07, 0.022, 6, 16), mix(top, [1, 1, 1], 0.45), 0, 0, tY + 0.66, 0, 1, 1, 1, PI / 2);
  if (spec.scarf !== undefined) K.add(tor(0.085, 0.04, 8, 18), col(P[spec.scarf % P.length]), 0, 0, tY + 0.66, 0.01, 1, 1, 1, PI / 2);
  if (spec.backpack !== undefined) {
    const bp = col(P[spec.backpack % P.length]);
    K.add(cap(0.12, 0.12, 8), bp, 0, 0, tY + 0.42, -0.19, 1.15, 1, 0.6);
    K.add(box(0.16, 0.08, 0.03), shade(bp, 0.75), 0, 0, tY + 0.32, -0.27);
  }
  // ---- arms (pivot at the shoulder)
  const shY = tY + 0.58, shX = 0.205 * bw;
  for (const s of [1, -1]) {
    const part = s > 0 ? 1 : 2;
    K.add(cap(0.066, 0.19), top, part, s * (shX + 0.035), shY - 0.12, 0);        // sleeve
    K.add(cap(0.053, 0.22), skin, part, s * (shX + 0.045), shY - 0.37, 0.01);   // forearm
    K.add(sph(0.064, 10, 8), skin, part, s * (shX + 0.05), shY - 0.54, 0.02, 0.9, 1.1, 0.85); // hand
  }
  if (spec.cane) { // held in the -x hand: moves with that arm (and gets waved happily when cheering!)
    const cane = col(0x8a5a3a), hx = -(shX + 0.045), hy = shY - 0.55;
    K.add(cyl(0.013, 0.013, hy - 0.01, 6), cane, 2, hx, hy / 2, 0.06);
    K.add(tor(0.04, 0.013, 6, 10, PI), cane, 2, hx, hy + 0.0, 0.1, 1, 1, 1, 0, PI / 2);
    K.add(cyl(0.02, 0.02, 0.03, 6), col(0x2c2f3a), 2, hx, 0.015, 0.06);
  }
  // ---- head (pivot at neck); everything relative to head center HC, scaled by hs
  const neckY = tY + 0.68, R = 0.15 * hs, HC = neckY + 0.035 + R * 0.92;
  K.add(cyl(0.062, 0.068, 0.1, 10), skin, 3, 0, neckY + 0.02, 0);
  const H = (geo, rgb, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => K.add(geo, rgb, 3, x * hs, HC + y * hs, z * hs, sx * hs, sy * hs, sz * hs, rx, ry, rz);
  H(sph(0.15, 14, 10), skin, 0, 0, 0, 1, 1.06, 1);
  // ears + nose + cheeks
  for (const s of [-1, 1]) H(sph(0.032, 8, 6), shade(skin, 0.95), s * 0.146, -0.005, 0, 0.55, 1, 0.8);
  H(sph(0.022, 8, 6), shade(skin, 0.93), 0, -0.015, 0.148, 1, 0.9, 0.9);
  for (const s of [-1, 1]) H(sph(0.026, 8, 6), mix(skin, col(0xff7f8f), 0.45), s * 0.085, -0.04, 0.122, 1, 0.7, 0.35);
  // eyes: big dark ovals with a white catch-light (reads as "alive" at a distance)
  const eye = col(0x2a1f1c), white = [1, 1, 1];
  for (const s of [-1, 1]) {
    H(sph(0.026, 10, 8), eye, s * 0.054, 0.018, 0.133, 0.82, 1.18, 0.5);
    H(sph(0.009, 6, 4), white, s * 0.054 + 0.008, 0.03, 0.145);
    H(box(0.05, 0.011, 0.012), shade(hair, 0.85), s * 0.056, 0.068, 0.136, 1, 1, 1, 0, 0, s * -0.12); // brows
  }
  // smile
  H(tor(0.034, 0.0075, 4, 8, PI), col(0x9a3b3b), 0, -0.05, 0.137, 1, 1, 1, 0.25, 0, PI);
  if (spec.glasses) {
    const gl = col(0x5a3a7a);
    for (const s of [-1, 1]) H(tor(0.034, 0.006, 6, 16), gl, s * 0.056, 0.02, 0.152);
    H(box(0.035, 0.007, 0.007), gl, 0, 0.026, 0.154);
  }
  if (spec.beard) {
    H(sph(0.11, 14, 10, ), hair, 0, -0.07, 0.06, 1.05, 0.75, 0.85);
    H(tor(0.034, 0.012, 4, 8, PI), hair, 0, -0.035, 0.142, 1.1, 1, 1, 0, 0, PI); // moustache
    H(tor(0.034, 0.0075, 4, 8, PI), col(0x9a3b3b), 0, -0.065, 0.152, 0.8, 1, 1, 0.25, 0, PI);
  }
  // hair styles
  const cap1 = () => new THREE.SphereGeometry(0.162, 14, 7, 0, PI * 2, 0, PI * 0.52);
  switch (spec.style) {
    case 'bun': H(cap1(), hair, 0, 0.01, -0.012, 1, 1, 1, -0.3); H(sph(0.07, 12, 10), hair, 0, 0.14, -0.08); break;
    case 'long': H(cap1(), hair, 0, 0.01, -0.012, 1, 1, 1, -0.32); H(cap(0.13, 0.16, 10), hair, 0, -0.1, -0.06, 1.12, 1, 0.62); break;
    case 'curly': H(cap1(), hair, 0, 0.012, -0.01, 1, 1, 1, -0.28);
      for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2; H(sph(0.052, 8, 6), hair, Math.cos(a) * 0.12, 0.09 + Math.sin(a * 2) * 0.015, Math.sin(a) * 0.12 - 0.02); } break;
    case 'pony': H(cap1(), hair, 0, 0.01, -0.012, 1, 1, 1, -0.3); H(cap(0.045, 0.16, 8), hair, 0, -0.02, -0.19, 1, 1, 1, 0.5); break;
    case 'puffs': H(cap1(), hair, 0, 0.01, -0.012, 1, 1, 1, -0.3); for (const s of [-1, 1]) H(sph(0.075, 12, 10), hair, s * 0.13, 0.11, -0.03); break;
    case 'crop': H(new THREE.SphereGeometry(0.157, 20, 12, 0, PI * 2, 0, PI * 0.42), hair, 0, 0.012, -0.01, 1, 1, 1, -0.25); break;
    case 'bald': H(tor(0.13, 0.034, 8, 18, PI * 1.1), hair, 0, 0.0, -0.01, 1, 1, 1, -PI / 2, 0, PI * -0.05); break;
    default: H(cap1(), hair, 0, 0.012, -0.012, 1, 1, 1, -0.22); H(sph(0.06, 10, 8), hair, 0.05, 0.12, 0.08, 1.4, 0.6, 0.9); break; // short with a swoop
  }
  if (spec.hat !== undefined) {
    const hc = col(P[spec.hat % P.length]);
    H(cyl(0.25, 0.25, 0.015, 24), hc, 0, 0.1, 0, 1, 1, 1, -0.08);
    H(new THREE.SphereGeometry(0.15, 18, 10, 0, PI * 2, 0, PI / 2), hc, 0, 0.1, -0.01);
    H(cyl(0.152, 0.152, 0.03, 20), mix(hc, [1, 1, 1], 0.5), 0, 0.12, -0.01);
  }
  const geo = K.merge(S);
  const out = { geo, S, piv: { L: new THREE.Vector3(shX, shY, 0).multiplyScalar(S), R: new THREE.Vector3(-shX, shY, 0).multiplyScalar(S), H: new THREE.Vector3(0, neckY, 0).multiplyScalar(S) }, height: (HC + 0.18 * hs) * S, seated };
  geoCache.set(key, out);
  return out;
}

// ---------------------------------------------------------------- material (shared program, per-citizen uniforms)
const CHUNK_HEAD = `
attribute float part;
uniform vec4 uArm; uniform vec3 uPivL; uniform vec3 uPivR; uniform vec3 uPivH; uniform vec3 uHead;
mat3 cRX(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
mat3 cRY(float a){ float c=cos(a), s=sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
mat3 cRZ(float a){ float c=cos(a), s=sin(a); return mat3(c,s,0., -s,c,0., 0.,0.,1.); }
`;
function citizenMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.0 });
  const u = { uArm: { value: new THREE.Vector4() }, uPivL: { value: new THREE.Vector3() }, uPivR: { value: new THREE.Vector3() }, uPivH: { value: new THREE.Vector3() }, uHead: { value: new THREE.Vector3() } };
  mat.userData.u = u;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = CHUNK_HEAD + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  mat3 cR = mat3(1.0); vec3 cP = vec3(0.0);
  if (part > 0.5 && part < 1.5) { cR = cRZ(uArm.x) * cRX(uArm.y); cP = uPivL; }
  else if (part > 1.5 && part < 2.5) { cR = cRZ(-uArm.z) * cRX(uArm.w); cP = uPivR; }
  else if (part > 2.5) { cR = cRY(uHead.y) * cRX(uHead.x) * cRZ(uHead.z); cP = uPivH; }
  objectNormal = cR * objectNormal;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = cP + cR * (position - cP);');
  };
  mat.customProgramCacheKey = () => 'cc-citizen-1';
  return mat;
}

const proxyGeo = new THREE.CylinderGeometry(0.55, 0.55, 2.1, 8).translate(0, 1.0, 0);
const proxyMat = new THREE.MeshBasicMaterial({ visible: false });

// ---------------------------------------------------------------- Citizen
// states: idle | wave | help | cheer | ride
export class Citizen {
  constructor(id, palette = 'aurelia', scale = 1) {
    const spec = typeof id === 'string' ? ROSTER[id] : id;
    this.id = typeof id === 'string' ? id : 'custom'; this.name = spec.name || 'Citizen';
    const b = buildCitizenGeometry(spec, palette);
    this.mat = citizenMaterial();
    const u = this.mat.userData.u; u.uPivL.value.copy(b.piv.L); u.uPivR.value.copy(b.piv.R); u.uPivH.value.copy(b.piv.H);
    this.u = u; this.seated = b.seated; this.height = b.height;
    this.root = new THREE.Group(); this.root.userData.person = true; // powers never fire at people
    this.body = new THREE.Mesh(b.geo, this.mat); this.root.add(this.body);
    this.proxy = new THREE.Mesh(proxyGeo, proxyMat); this.proxy.scale.set(1, b.height / 1.8, 1); this.root.add(this.proxy);
    this.root.scale.setScalar(scale);
    this.state = 'idle'; this.t = Math.random() * 10; this.ph = Math.random() * 6.28; this.face = null; // face: Vector3 to look at (world)
    this.arm = [0.08, 0, 0.08, 0]; // smoothed arm angles
    this.update(0);
  }
  setState(s) { this.state = s; }
  lookAt(v) { this.face = v; }
  update(dt, head) {
    const t = (this.t += dt), ph = this.ph, st = this.state;
    let lo = 0.1, lf = 0, ro = 0.1, rf = 0, hy = 0, hx = 0, hz = 0, by = 0, bz = 0;
    const sn = Math.sin;
    if (st === 'idle') { lo = 0.09 + 0.02 * sn(t * 1.3 + ph); ro = lo; hx = 0.05 * sn(t * 0.5 + ph); hy = 0.25 * sn(t * 0.31 + ph); by = 0.006 * sn(t * 2.2); }
    else if (st === 'wave') { lo = 2.55 + 0.32 * sn(t * 5.5); lf = 0.25; ro = 0.12; hz = 0.1 * sn(t * 2.75); hx = -0.08; by = 0.01 * sn(t * 5.5); }
    else if (st === 'help') { // both arms up, waving alternately: "over here!"
      lo = 2.4 + 0.45 * sn(t * 6 + ph); ro = 2.4 + 0.45 * sn(t * 6 + ph + PI); lf = rf = 0.2; hx = -0.18; hy = 0.3 * sn(t * 1.7); by = Math.max(0, sn(t * 3)) * 0.04; }
    else if (st === 'cheer') { const h = Math.max(0, sn(t * 6.5 + ph)); lo = ro = 2.75 + 0.15 * sn(t * 13); lf = rf = 0.15; hx = -0.2; by = this.seated ? h * 0.02 : h * 0.22; bz = 0.06 * sn(t * 3.2); }
    else if (st === 'ride') { lo = ro = 0.65; lf = rf = 0.7; hx = -0.1 + 0.05 * sn(t * 2); hy = 0.4 * sn(t * 0.6 + ph); by = 0; }
    const k = dt > 0 ? Math.min(1, dt * 9) : 1, a = this.arm;
    a[0] += (lo - a[0]) * k; a[1] += (lf - a[1]) * k; a[2] += (ro - a[2]) * k; a[3] += (rf - a[3]) * k;
    this.u.uArm.value.set(a[0], -a[1], a[2], -a[3]);
    this.u.uHead.value.set(hx, hy, hz);
    this.body.position.y = by; this.body.rotation.z = bz;
    if (this.face) { // turn the whole body toward the target (smoothly, yaw only)
      const r = this.root, dx = this.face.x - r.position.x, dz = this.face.z - r.position.z;
      let d = Math.atan2(dx, dz) - r.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      r.rotation.y += d * Math.min(1, dt * 3);
    }
  }
  dispose() { if (this.root.parent) this.root.parent.remove(this.root); this.mat.dispose(); }
}

// ---------------------------------------------------------------- real people (Big City, Open Ocean, High Peaks, Low Orbit)
// Those worlds are photographic, so their mission characters come from art/people.js (or the suited astronaut of Low Orbit).
// Same small API as Citizen. If that art cannot load, the stylised figure steps in, so a mission never loses its giver.
const REAL = new Set(['metro', 'ocean', 'summit', 'orbit']);
export const isRealistic = world => REAL.has(world);
const CAST = {
  dana:   { seed: 214, sex: 'female', age: 38, outfit: 'inspector' },
  marlo:  { seed: 77,  sex: 'male',   age: 61, outfit: 'sweater-slacks', facialHair: 'beard' },
  cora:   { seed: 131, sex: 'female', age: 27, outfit: 'casual-hoodie' },
  tenzin: { seed: 58,  sex: 'male',   age: 41, outfit: 'rancher' },
  hollis: { seed: 309, sex: 'male',   age: 57, outfit: 'construction' },
  kai:    { seed: 402, sex: 'male',   age: 29, outfit: 'casual-tee-jeans' },
  ines:   { seed: 87,  sex: 'female', age: 33, outfit: 'casual-hoodie' },
  bram:   { seed: 512, sex: 'male',   age: 45, outfit: 'casual-shirt-chinos' },
  ezra:   { seed: 640, sex: 'male',   age: 10, outfit: 'school-kid' }
};
const SUIT = { nova: 0xb8402c, ines: 0x2f62a8, kai: 0x3a7a4c }, ready = new Map(); // finished figures are kept and used again
let artP = null, suitP = null;
const peopleArt = () => (artP ||= import('./people.js').catch(e => { console.info('people art not available, using the simple figure', e && e.message); artP = null; return null; }));
const suitArt = () => (suitP ||= import('../levels/orbit/craft.js').catch(e => { console.info('suit art not available', e && e.message); suitP = null; return null; }));
/** Start loading early so the giver is ready when you arrive. */
export function warmPeople(world) { if (world === 'orbit') suitArt(); else if (REAL.has(world)) peopleArt(); }
let shadowMat = null;
function contactShadow() {
  if (!shadowMat) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(0,0,0,.6)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); shadowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.75).rotateX(-PI / 2), shadowMat); m.position.y = 0.015; return m;
}

// open shade: a little of the sky's bounce light, so a face never goes black against a low sun
const BOUNCE = { metro: 0.6, ocean: 0.95, summit: 0.7 };
function fill(p, world) { p.group.traverse(o => { const m = o.isMesh && o.material; if (!m || !m.emissive || !m.map || o.userData.filled) return; o.userData.filled = true; m.emissiveMap = m.map; m.emissive.setRGB(0.88, 0.95, 1.05); m.emissiveIntensity = BOUNCE[world] || 0.3; m.needsUpdate = true; }); }
export class RealCitizen {
  constructor(id, palette = 'metro', world = palette) {
    const spec = ROSTER[id] || {}; this.id = id; this.name = spec.name || 'Citizen'; this.world = world; this.real = true;
    this.suit = world === 'orbit'; this.height = this.suit ? 1.95 : spec.age === 'kid' ? 1.4 : 1.74; this.state = 'idle'; this.shown = ''; this.t = Math.random() * 10; this.act = 0; this.face = null; this.gone = false; this.p = null;
    this.root = new THREE.Group(); this.root.userData.person = true;
    this.proxy = new THREE.Mesh(proxyGeo, proxyMat); this.root.add(this.proxy);
    const simple = () => { if (this.gone) return; const c = new Citizen(id, palette); c.root.remove(c.proxy); this.stand = c; c.setState(this.state); this.root.add(c.root); };
    const key = (this.suit ? 's:' : 'p:') + id, kept = ready.get(key);
    const use = p => { if (this.gone) { ready.set(key, p); return; } this.p = p; this.key = key; this.root.add(p.group); if (!this.suit) { this.height = p.height || this.height; if (p.walking) p.stop(); fill(p, world); } };
    if (!this.suit) this.root.add(contactShadow());
    if (kept) { ready.delete(key); use(kept); }
    else if (this.suit) suitArt().then(m => { if (!m || !m.astronaut) return simple(); const g = new THREE.Group(), a = m.astronaut(SUIT[id] || 0xc9a13a); a.position.y = 0.98; g.add(a); use({ group: g, body: a }); }).catch(e => { console.warn('suited giver', e); simple(); });
    else peopleArt().then(m => { if (!m || !m.makePerson) return simple(); use(m.makePerson(Object.assign({ detail: 'hero' }, CAST[id] || { seed: 900 + id.length * 7 + id.charCodeAt(0) }))); }).catch(e => { console.warn('real giver', e); simple(); });
  }
  setState(s) { this.state = s; if (this.stand) this.stand.setState(s); }
  lookAt(v) { this.face = v; }
  update(dt) {
    const t = (this.t += dt), p = this.p, r = this.root;
    if (this.stand) this.stand.update(dt);
    if (this.face) { const dx = this.face.x - r.position.x, dz = this.face.z - r.position.z; let d = Math.atan2(dx, dz) - r.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); r.rotation.y += d * Math.min(1, dt * 3); }
    if (!p) return;
    if (this.suit) { const k = this.state === 'cheer' ? 1 : 0; p.body.position.y = 0.98 + Math.sin(t * 0.8) * 0.07; p.body.rotation.set(Math.sin(t * 0.5) * 0.07, Math.sin(t * 0.33) * 0.16, Math.sin(t * (0.6 + k * 2)) * (0.08 + k * 0.12)); return; }
    if (this.shown !== this.state) { this.shown = this.state; this.act = 0; p.worry(this.state === 'help'); if (this.state === 'idle' || this.state === 'ride') p.setPose('idle'); }
    this.act -= dt;
    if (this.act <= 0) { if (this.state === 'cheer') { this.act = 4.2; p.cheer(4); } else if (this.state === 'wave' || this.state === 'help') { this.act = 4.6; p.wave(); } else this.act = 9; }
    if (this.face) p.lookAt(this.face); p.update(dt, t);
  }
  dispose() { this.gone = true; if (this.root.parent) this.root.parent.remove(this.root); if (this.stand) this.stand.dispose(); if (this.p) { this.root.remove(this.p.group); ready.set(this.key, this.p); this.p = null; } }
}
/** The right kind of person for a world. */
export function makeCharacter(id, palette, world) { return REAL.has(world) ? new RealCitizen(id, palette, world) : new Citizen(id, palette); }

// Speech label ("Help!"): one sprite in the dark glass style of the HUD. Short text (a number) gets a square one.
export function makeSign(text, color = '#7cf4ff', w = 512) {
  text = String(text); if (text.length < 3) w = 128;
  const c = document.createElement('canvas'); c.width = w; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = color; g.beginPath(); g.moveTo(w / 2 - 15, 104); g.lineTo(w / 2, 125); g.lineTo(w / 2 + 15, 104); g.fill();
  paintGlass(g, w, 112, color, { r: 40, pad: 8, glow: 8, line: 4, alpha: 0.92 });
  g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, text, w / 2, 58, w - 60, 52, 800);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, depthWrite: false, transparent: true, fog: false, toneMapped: false }));
  s.scale.set(w / 128 * 0.42, 0.42, 1); s.renderOrder = 5;
  s.userData.dispose = () => { t.dispose(); s.material.dispose(); };
  return s;
}
