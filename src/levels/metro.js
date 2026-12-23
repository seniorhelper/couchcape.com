// LEVEL "Big City": a realistic downtown at golden hour. Everything is generated in code.
// Grid: streets every 100 m (18 m wide), blocks 82 m with 6 m pavements. Player arrives over the main avenue (x = 0) looking
// north: park on the left, Civic Street Bank on the right, the condemned tower and the rooftop fire further up.
import * as THREE from 'three';
import { splitMesh, cells } from './chunk.js';
import { dressCity } from './metro/dress.js';
import { PRESETS } from '../gfx/lighting.js';
import { Quads, bakeShadowMap, facadeMaterial, roadMaterial, pavementMaterial, surfaceMaterial, citify, mulberry } from './metro/shade.js';
import { Prop, propMaterial, lampGeo, signalGeo, benchGeo, binGeo, hydrantGeo, bollardGeo, grateGeo, treeGeos, leafMaterial, signAtlas, smokeColumn, flameSheet, tramGeo, lin } from './metro/props.js';
import { makeParkedCar } from './metro/cars.js';
import { makeTower } from './metro/tower.js';
import { buildBank, BANK } from './metro/bank.js';

// golden-hour light, registered once if the graphics engine does not ship its own
import { makePerson } from '../art/people.js';

if (!PRESETS['metro-golden']) PRESETS['metro-golden'] = {
  sky: 'atmo', pal: { top: 0x2f5f9e, mid: 0x86a9c9, hor: 0xffd9a0, low: 0xf2b988, nadir: 0x6f6a68, sun: 0xffe2b0, fog: 0xd9bf9f, fogSun: 0xffc27a, fogSunAmt: 0.5, haze: 0.42, sunSize: 0.026 },
  sunDir: [-0.62, 0.4, 0.66], sunColor: 0xffcf96, sunI: 4.2, hemiSky: 0xa9c4e6, hemiGround: 0x8a7258, hemiI: 0.75,
  fog: { color: 0xcdb79f, near: 90, far: 1150 }, bg: 0xcdb79f, tone: THREE.ACESFilmicToneMapping, exposure: 1.0, env: 0.8,
};

const FACTS = [
  { title: 'How towers stand up', text: 'A tall tower is a stiff spine in a strong skin. The core of lifts and stairs stops it twisting, the frame carries the weight, and deep foundations spread it into the ground.' },
  { title: 'Why bridges flex', text: 'A bridge that could not bend would crack. Steel grows on hot days, trucks push it down and wind rocks it, so builders leave gaps called expansion joints and let it move a little.' },
  { title: 'Fair conclusions', text: 'One clue is a hint. Three clues from different places that agree are evidence. Ask: could this be true another way? Then decide.' },
  { title: 'Fire safety', text: 'Get low, get out, stay out, then call for help. Fire needs heat, fuel and air: take away one and it stops. Closed doors slow smoke down.' },
  { title: 'Buildings sway', text: 'The top of a very tall building can move by an arm\'s length in strong wind. Some hide a giant hanging weight near the roof that swings the other way to calm it.' },
];
const CLUES = [
  'Clue one: round, oily wheel marks by the bank steps. Shoes do not roll. This tells us what left the mark, not who sent it.',
  'Clue two: the night guard\'s tram ticket, stamped at six ten. The vault opened at six twelve. He could not be in two places.',
  'Clue three: a magnet clamp behind the site fence. Its number matches the robots. Now three clues from three places agree.',
];
const NAME = 'Big City';

export const LEVEL = {
  id: 'metro', name: NAME, sub: 'Golden hour downtown', hook: 'Throw a car. Stop a robbery. Save the day.', color: '#ffb861', sky: 'day', preset: 'metro-golden', open: true, requires: [],
  flight: { bounds: 520, minY: 1.2, maxY: 260 },

  build(scene, offset, ctx = {}) {
    const root = new THREE.Group(); root.name = 'metro'; root.position.copy(offset); scene.add(root); root.updateMatrixWorld(true);
    const bus = ctx.bus || null, fx = () => (ctx.sys && ctx.sys.fx) || null, tier = (() => { try { return ctx.qTier ? ctx.qTier() : 0; } catch (e) { return 0; } })();
    const safe = (f) => { try { return f(); } catch (e) { return undefined; } };
    const say = (t, who, s) => safe(() => ctx.say && ctx.say(t, who, s)), toast = t => safe(() => bus && bus.emit('toast', t));
    const W3 = (x, y, z) => new THREE.Vector3(x + offset.x, y + offset.y, z + offset.z), rng = mulberry(20261222), R = (a, b) => a + (b - a) * rng();
    const sun = new THREE.Vector3().fromArray((PRESETS['metro-golden'] || {}).sunDir || [-0.62, 0.4, 0.66]).normalize();
    const U = { uSH: { value: null }, uCO: { value: offset.clone() }, uTime: { value: 0 }, uSun: { value: sun } };
    const disposers = [], G = root, add = (geo, mat, name, parent = root) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.matrixAutoUpdate = false; m.updateMatrix(); parent.add(m); return m; };

    /* ================================================================ buildings */
    const F = { glass: new Quads(), brick: new Quads(), concrete: new Quads(), stone: new Quads() }, trim = new Quads(), roof = new Quads(), plant = new Prop(), signsQ = new Quads(), awn = new Prop();
    const boxes = [], solids = [], sg = signAtlas(FACTS);
    const TINT = { glass: [0x7f9aa6, 0x6f8a8c, 0x9aa7ad, 0x8a8074, 0x5f7f96], brick: [0xa4583c, 0x8c4a35, 0xb07a55, 0x7a4436, 0xc09a74], concrete: [0xc4bcae, 0xa9a59c, 0xd2c6b2, 0x9c948a], stone: [0xe6d8bc, 0xd8ccb8, 0xcdb898, 0xe0d6c8] };
    const tier4 = (x0, x1, z0, z1, y0, H, q, bay, fh, gh, seed, tint) => {
      const wall = (ax, az, bx, bz, n) => { const L = Math.hypot(bx - ax, bz - az), nb = Math.max(1, Math.round(L / bay)), f = [L / nb, fh, seed, gh], fc = [...tint, H]; q.quad([ax, y0, az], [bx, y0, bz], [bx, y0 + H, bz], [ax, y0 + H, az], n, [[0, 0], [L, 0], [L, H], [0, H]], [1, 1, 1], f, fc); };
      wall(x0, z1, x1, z1, [0, 0, 1]); wall(x1, z0, x0, z0, [0, 0, -1]); wall(x1, z1, x1, z0, [1, 0, 0]); wall(x0, z0, x0, z1, [-1, 0, 0]);
    };
    const roofOf = (x0, x1, z0, z1, y, col, thick = 0.35) => { roof.box(x0, y - 1.1, z0, x1, y - 1.1, z1, [0.62, 0.6, 0.57], 'Y'); const o = 0.08; trim.box(x0 - o, y - 0.03, z0 - o, x1 + o, y + 0.12, z0 + thick, col).box(x0 - o, y - 0.03, z1 - thick, x1 + o, y + 0.12, z1 + o, col).box(x0 - o, y - 0.03, z0 + thick, x0 + thick, y + 0.12, z1 - thick, col, 'xXy Y').box(x1 - thick, y - 0.03, z0 + thick, x1 + o, y + 0.12, z1 - thick, col, 'xXyY');
      const i = thick; trim.quad([x0 + i, y - 1.1, z0 + i], [x1 - i, y - 1.1, z0 + i], [x1 - i, y, z0 + i], [x0 + i, y, z0 + i], [0, 0, 1], [[0, 0], [x1 - x0, 0], [x1 - x0, 1.1], [0, 1.1]], col).quad([x1 - i, y - 1.1, z1 - i], [x0 + i, y - 1.1, z1 - i], [x0 + i, y, z1 - i], [x1 - i, y, z1 - i], [0, 0, -1], [[0, 0], [x1 - x0, 0], [x1 - x0, 1.1], [0, 1.1]], col).quad([x0 + i, y - 1.1, z1 - i], [x0 + i, y - 1.1, z0 + i], [x0 + i, y, z0 + i], [x0 + i, y, z1 - i], [1, 0, 0], [[0, 0], [z1 - z0, 0], [z1 - z0, 1.1], [0, 1.1]], col).quad([x1 - i, y - 1.1, z0 + i], [x1 - i, y - 1.1, z1 - i], [x1 - i, y, z1 - i], [x1 - i, y, z0 + i], [-1, 0, 0], [[0, 0], [z1 - z0, 0], [z1 - z0, 1.1], [0, 1.1]], col); };
    const band = (x0, x1, z0, z1, y0, y1, o, col) => trim.box(x0 - o, y0, z0 - o, x1 + o, y1, z0, col, 'xXyYz').box(x0 - o, y0, z1, x1 + o, y1, z1 + o, col, 'xXyYZ').box(x0 - o, y0, z0, x0, y1, z1, col, 'xyY').box(x1, y0, z0, x1 + o, y1, z1, col, 'XyY');
    const rooftop = (x0, x1, z0, z1, y, style) => { // plant that every real roof has
      const w = x1 - x0, d = z1 - z0; const close = Math.max(Math.abs(x0 + w / 2), Math.abs(z0 + d / 2)) < 200, n = close ? 1 + (w * d / 260 | 0) : 1, rx = () => R(x0 + 2.2, x1 - 3.4), rz = () => R(z0 + 2.2, z1 - 3.4);
      for (let i = 0; i < Math.min(5, n); i++) { const a = rx(), b = rz(); plant.set(0x9b9d9a, 0.55, 0.35).cbox(a, y + 0.85, b, 2.4, 1.3, 1.7).set(0x3a3d3e, 0.6, 0.4).cbox(a, y + 1.52, b, 1.9, 0.06, 1.3).set(0x6f7375, 0.6, 0.3).cbox(a + 1.21, y + 0.9, b, 0.04, 0.9, 1.3).set(0x5a5d5e, 0.7).cbox(a, y + 0.1, b, 2.2, 0.2, 1.5); plant.set(0xa7a9a6, 0.5, 0.5).cbox(a - 2.2, y + 0.45, b, 2.2, 0.4, 0.5); }
      if (w > 12 && d > 12 && close) { const a = rx(), b = rz(); plant.set(0xb0a898, 0.9).box(a - 1.8, y, b - 1.6, a + 1.8, y + 2.8, b + 1.6, 'xXzZY').set(0x4a4f50, 0.5, 0.3).cbox(a, y + 1.1, b + 1.62, 1.0, 2.1, 0.06); for (let i = 0; i < 3; i++) { const c = rx(), e = rz(); plant.set(0x8f9294, 0.5, 0.6).rod(c, y, e, c, y + 0.9, e, 0.13, 0.13, 8).lathe([[0.2, 0.9], [0.24, 1.0], [0, 1.15]], c, y, e, 8); } }
      if ((style === 'brick' || style === 'stone') && rng() < 0.6 && w > 11 && close) { const a = R(x0 + 3, x1 - 3), b = R(z0 + 3, z1 - 3); for (const s of [-1, 1]) for (const t of [-1, 1]) plant.set(0x3b3a38, 0.6, 0.5).rod(a + s * 1.2, y, b + t * 1.2, a + s * 1.0, y + 2.6, b + t * 1.0, 0.07, 0.07, 6); plant.set(0x6a4a30, 0.85).lathe([[1.5, 2.6], [1.55, 2.7], [1.45, 5.6]], a, y, b, 20); for (const h of [3.1, 4.1, 5.1]) plant.set(0x2e2c2a, 0.5, 0.7).lathe([[1.56, h], [1.56, h + 0.06]], a, y, b, 20); plant.set(0x4a4642, 0.7, 0.3).lathe([[1.7, 5.55], [0, 6.7]], a, y, b, 20); }
    };
    let shopN = 0;
    const building = (x, z, w, d, h, style, o = {}) => {
      const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y0 = 0.15, seed = Math.floor(rng() * 900) / 7, tint = lin(o.tint ?? TINT[style][(rng() * TINT[style].length) | 0]);
      const glass = style === 'glass', gh = glass ? 6 : 4.7, fh = glass ? 3.9 : style === 'brick' ? 3.4 : 3.6, bay = glass ? 1.55 : style === 'concrete' ? 3.3 : R(2.7, 3.2);
      const top2 = !o.plain && h > 62, h1 = top2 ? h * R(0.45, 0.7) : h, fl = Math.max(1, Math.round((h1 - gh - 1.25) / fh)), H = gh + fl * fh + 1.25, tc = tint.map(k => Math.min(1, k * 0.9 + 0.05));
      tier4(x0, x1, z0, z1, y0, H, F[style], bay, fh, gh, seed, tint); roofOf(x0, x1, z0, z1, y0 + H, glass ? [0.3, 0.32, 0.33] : tc); boxes.push({ x, z, w, d, h: y0 + H }); solids.push([x0, x1, z0, z1, 0, y0 + H]);
      if (!o.far) {
        if (style === 'brick' || style === 'stone') { band(x0, x1, z0, z1, y0 + H - 1.75, y0 + H - 1.3, 0.55, tc); band(x0, x1, z0, z1, y0 + H - 2.0, y0 + H - 1.75, 0.3, tc); band(x0, x1, z0, z1, y0 + gh - 0.22, y0 + gh + 0.08, 0.22, tc); }
        if (style === 'concrete' && Math.max(Math.abs(x), Math.abs(z)) < 210) for (const [a0, a1, fixed, s, ax] of [[x0, x1, z1, 1, 'x'], [x0, x1, z0, -1, 'x'], [z0, z1, x1, 1, 'z'], [z0, z1, x0, -1, 'z']]) { const L = a1 - a0, nb = Math.max(1, Math.round(L / bay)); for (let i = 0; i <= nb; i++) { const c = a0 + L * i / nb, p0 = Math.min(fixed, fixed + s * 0.32), p1 = Math.max(fixed, fixed + s * 0.32); if (ax === 'x') trim.box(c - 0.17, y0 + gh, p0, c + 0.17, y0 + H - 1.3, p1, tc, s > 0 ? 'xXZy' : 'xXzy'); else trim.box(p0, y0 + gh, c - 0.17, p1, y0 + H - 1.3, c + 0.17, tc, s > 0 ? 'zZXy' : 'zZxy'); } }
        if (glass) band(x0, x1, z0, z1, y0 + gh - 0.3, y0 + gh, 0.9, [0.22, 0.23, 0.24]);
        rooftop(x0 + 0.5, x1 - 0.5, z0 + 0.5, z1 - 0.5, y0 + H - 1.1, style);
        if (!glass) for (const [dx, dz, L] of [[0, 1, w], [0, -1, w], [1, 0, d], [-1, 0, d]]) { // shop signs and awnings
          const nb = Math.max(1, Math.round(L / bay)), bw = L / nb, cx = x + dx * w / 2, cz = z + dz * d / 2, tx = dz, tz = -dx; for (let k = 1; k < nb; k += 3) { const u = (k + 0.5) * bw - L / 2, a = cx + tx * u, b = cz + tz * u, hw = Math.min(2.3, bw * 0.95), y = y0 + 4.02, o2 = 0.1, i = shopN++ % 12; const P = (s, yy, q) => [a + tx * s * hw + dx * q, yy, b + tz * s * hw + dz * q];
            sg.quad(signsQ, 'shop' + i, P(-1, y - 0.36, o2), P(1, y - 0.36, o2), P(1, y + 0.36, o2), P(-1, y + 0.36, o2), [dx, 0, dz]); trim.quad(P(-1, y + 0.36, 0), P(-1, y + 0.36, o2), P(1, y + 0.36, o2), P(1, y + 0.36, 0), [0, 1, 0], [[0, 0], [0, 0.1], [4, 0.1], [4, 0]], [0.3, 0.28, 0.25]);
            if (rng() < 0.55) { const col = [0x7a1f1c, 0x1f4a3a, 0x25405f, 0xb08a3a, 0x4a2a44][i % 5]; for (let s = 0; s < 8; s++) { const s0 = -1 + s * 0.25, s1 = s0 + 0.25, c2 = s % 2 ? 0xe9dfc8 : col; awn.set(c2, 0.9); const n0 = awn.n, sl = 1 / Math.hypot(1.25, 0.75); awn.q.quad(P(s0, y - 1.15, 1.35), P(s1, y - 1.15, 1.35), P(s1, y - 0.42, 0.1), P(s0, y - 0.42, 0.1), [dx * 0.73 * sl * 1.25, 1.25 * sl, dz * 0.73 * sl * 1.25], [[0, 0], [0, 0], [0, 0], [0, 0]], awn.col); awn.q.quad(P(s1, y - 1.16, 1.35), P(s0, y - 1.16, 1.35), P(s0, y - 0.43, 0.1), P(s1, y - 0.43, 0.1), [0, -1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], awn.col.map(k => k * 0.55)); awn.q.quad(P(s0, y - 1.4, 1.36), P(s1, y - 1.4, 1.36), P(s1, y - 1.14, 1.36), P(s0, y - 1.14, 1.36), [dx, 0, dz], [[0, 0], [0, 0], [0, 0], [0, 0]], awn.col); awn._uv(n0); } } }
        }
      }
      if (top2) { const s = R(0.62, 0.8), w2 = w * s, d2 = d * s, fl2 = Math.max(2, Math.round((h - H - 1.25) / fh)), H2 = fl2 * fh + 1.25, yb = y0 + H - 1.1; tier4(x - w2 / 2, x + w2 / 2, z - d2 / 2, z + d2 / 2, yb, H2, F[style], bay, fh, 0, seed + 3, tint); roofOf(x - w2 / 2, x + w2 / 2, z - d2 / 2, z + d2 / 2, yb + H2, glass ? [0.3, 0.32, 0.33] : tc); boxes.push({ x, z, w: w2, d: d2, h: yb + H2 }); solids.push([x - w2 / 2, x + w2 / 2, z - d2 / 2, z + d2 / 2, 0, yb + H2]); if (!o.far) rooftop(x - w2 / 2 + 0.5, x + w2 / 2 - 0.5, z - d2 / 2 + 0.5, z + d2 / 2 - 0.5, yb + H2 - 1.1, style); if (glass && h > 90) { plant.set(0xc9ccce, 0.4, 0.7).rod(x, yb + H2, z, x, yb + H2 + 16, z, 0.22, 0.05, 6); } return yb + H2 - 1.1; }
      return y0 + H - 1.1;
    };
    const styles = ['brick', 'stone', 'concrete', 'glass', 'brick', 'glass', 'concrete', 'stone'], pickS = () => styles[(rng() * styles.length) | 0];
    let fireY = 30; const SPECIAL = { '-1,0': 'park', '0,-1': 'bank', '-1,-2': 'site' };
    for (let i = -7; i < 7; i++) for (let j = -7; j < 7; j++) {
      const cx = (i + 0.5) * 100, cz = (j + 0.5) * 100, inner = i >= -3 && i < 3 && j >= -3 && j < 3, sp = SPECIAL[i + ',' + j];
      if (sp) continue;
      if (!inner) { const far = Math.max(Math.abs(cx), Math.abs(cz)), base = 26 + 60 * rng() * rng() + (far > 420 ? 26 * rng() : 0) + (j < -3 && Math.abs(i) < 4 ? 40 * rng() : 0); if (rng() < 0.45) building(cx, cz, 66, 62, base, pickS(), { far: true }); else { building(cx - 18, cz, 32, 64, base * R(0.6, 1), pickS(), { far: true }); building(cx + 18, cz, 32, 64, base * R(0.7, 1.4), pickS(), { far: true }); } continue; }
      if (i === 0 && j === -2) { fireY = building(34, -132, 38, 34, 31, 'brick', { tint: 0x9a5038, plain: true }); building(70, -132, 30, 34, 58, 'concrete'); building(50, -170, 66, 30, 84, 'glass', { tint: 0x7f9aa6 }); continue; }
      if (i === 0 && j === 0) { building(33, 33, 36, 36, 24, 'stone', { tint: 0xe6d8bc }); building(33, 69, 36, 32, 38, 'brick', { tint: 0x8c4a35 }); building(69, 50, 32, 70, 74, 'glass', { tint: 0x5f7f96 }); continue; }
      const low = i === -2 && (j === -1 || j === 0) || (i === -1 && j === -1), k = rng(), hh = () => low ? R(15, 24) : R(22, 58) + (rng() < 0.28 ? R(20, 52) : 0);
      if (k < 0.2 && !low) building(cx, cz, 62, 58, R(62, 108), rng() < 0.7 ? 'glass' : 'concrete');
      else if (k < 0.62) { const s = rng() < 0.5; building(cx - (s ? 18 : 0), cz - (s ? 0 : 18), s ? 33 : 69, s ? 69 : 33, hh(), pickS()); building(cx + (s ? 18 : 0), cz + (s ? 0 : 18), s ? 33 : 69, s ? 69 : 33, hh(), pickS()); }
      else for (const a of [-1, 1]) for (const b of [-1, 1]) building(cx + a * 18, cz + b * 18, 33, 33, hh() * 0.9, pickS());
    }
    boxes.push({ x: 37, z: -50, w: 40, d: 40, h: 17.5 });

    /* ================================================================ trees, furniture positions */
    const treeP = [], blobs = [], lampP = [], signalP = [], benchP = [], binP = [], hydP = [], bolP = [];
    for (let i = -3; i < 3; i++) for (let j = -3; j < 3; j++) {
      const cx = (i + 0.5) * 100, cz = (j + 0.5) * 100, near = Math.max(Math.abs(cx), Math.abs(cz)) < 200, bank = i === 0 && j === -1;
      for (const s of [-1, 1]) for (let k = -1; k <= 1; k++) { if (near && !(bank && s < 0)) treeP.push([cx + s * 39, cz + k * 24 + 4, R(0.82, 1.12)]); if (near || k === 0) lampP.push([cx + s * 40.1, cz + k * 27 - 9, s > 0 ? 0 : Math.PI], [cx + k * 27 - 9, cz + s * 40.1, s > 0 ? -Math.PI / 2 : Math.PI / 2]); }
      for (const [a, b, r] of [[-1, 1, 0], [1, -1, Math.PI], [1, 1, Math.PI / 2], [-1, -1, -Math.PI / 2]]) signalP.push([cx + a * 40, cz + b * 40, r]);
      if (near) { benchP.push([cx - 37.4, 0.15, cz - 14, -Math.PI / 2], [cx + 37.4, 0.15, cz + 12, Math.PI / 2]); binP.push([cx - 38.5, 0.15, cz - 16.5, 0], [cx + 38.5, 0.15, cz + 15, 0]); hydP.push([cx + 40, 0.15, cz + 20, Math.PI / 2], [cx - 14, 0.15, cz + 40, 0]); }
    }
    for (let k = -4; k <= 4; k++) if (Math.abs(k) > 0) bolP.push([11.2, 0.15, -50 + k * 3.2, 0]);
    // park: trees, pond, paths
    const PK = { x: -50, z: 50 }, pond = { x: -53, z: 47, a: 13, b: 9 };
    for (let k = 0, t = 0; k < 24 && t < 900; t++) { const x = R(PK.x - 33, PK.x + 33), z = R(PK.z - 33, PK.z + 33); if (Math.hypot((x - pond.x) / (pond.a + 4), (z - pond.z) / (pond.b + 4)) < 1 || Math.abs((x - PK.x) - (z - PK.z)) < 5 || Math.abs((x - PK.x) + (z - PK.z)) < 5) continue; if (treeP.some(p => Math.hypot(p[0] - x, p[1] - z) < 5.5)) continue; treeP.push([x, z, R(0.95, 1.45), 1]); k++; }
    benchP.push([-38.5, 0.17, 41.5, Math.PI / 2 + 0.4], [-60, 0.17, 59.6, Math.PI], [-50, 0.17, 34.5, 0], [-68, 0.17, 40, -Math.PI / 2 + 3.1]); for (const p of [[-46, 60], [-62, 36], [-36, 50]]) lampP.push([p[0], p[1], rng() * 6]);
    for (const p of treeP) blobs.push({ x: p[0], z: p[1], r: 2.6 * p[2], y: 5.4 * p[2] });

    const S = tier > 0 ? 1024 : 1536; U.uSH.value = bakeShadowMap(boxes, blobs, sun, S); const shadowAt = (x, z) => U.uSH.value.userData.at(x, z); disposers.push(() => U.uSH.value.dispose());

    /* ================================================================ ground */
    { const q = new Quads(), E0 = 700, h = 9; for (let k = -7; k <= 7; k++) q.box(k * 100 - h, 0, -E0 - h, k * 100 + h, 0, E0 + h, [1, 1, 1], 'Y'); for (let j = -7; j <= 7; j++) for (let k = -7; k < 7; k++) q.box(k * 100 + h, 0, j * 100 - h, (k + 1) * 100 - h, 0, j * 100 + h, [1, 1, 1], 'Y'); add(q.build(), roadMaterial(U), 'road'); }
    { const q = new Quads(); for (let i = -7; i < 7; i++) for (let j = -7; j < 7; j++) { const x0 = i * 100 + 9, x1 = x0 + 82, z0 = j * 100 + 9, z1 = z0 + 82; if (i === 0 && j === -1) { const b = BANK; q.box(x0, 0, z0, x1, 0.15, b.z0 + 0.4, [1, 1, 1], 'xXzY').box(x0, 0, b.z1 - 0.4, x1, 0.15, z1, [1, 1, 1], 'xXZY').box(x0, 0, b.z0 + 0.4, b.x0 + 0.4, 0.15, b.z1 - 0.4, [1, 1, 1], 'xY').box(b.x1 - 0.4, 0, b.z0 + 0.4, x1, 0.15, b.z1 - 0.4, [1, 1, 1], 'XY'); } else if (i === -1 && j === 0) { q.box(x0, 0, z0, x1, 0.15, z0 + 6, [1, 1, 1], 'xXzYZ').box(x0, 0, z1 - 6, x1, 0.15, z1, [1, 1, 1], 'xXZYz').box(x0, 0, z0 + 6, x0 + 6, 0.15, z1 - 6, [1, 1, 1], 'xYX').box(x1 - 6, 0, z0 + 6, x1, 0.15, z1 - 6, [1, 1, 1], 'xXY'); } else q.box(x0, 0, z0, x1, 0.15, z1, [1, 1, 1], 'xXzZY'); } add(q.build(), pavementMaterial(U), 'pavement'); }
    { const q = new Quads(), a = 709, b = 2600; q.box(-b, -0.02, -b, b, -0.02, -a, [0.5, 0.48, 0.45], 'Y').box(-b, -0.02, a, b, -0.02, b, [0.5, 0.48, 0.45], 'Y').box(-b, -0.02, -a, -a, -0.02, a, [0.5, 0.48, 0.45], 'Y').box(a, -0.02, -a, b, -0.02, a, [0.5, 0.48, 0.45], 'Y'); add(q.build(), new THREE.MeshLambertMaterial({ vertexColors: true }), 'beyond'); }
    // park lawn, gravel paths, pond: one planar shader
    { const q = new Quads(), n = 34; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const x = i => PK.x - 35 + i * 70 / n; const z = i => PK.z - 35 + i * 70 / n; q.box(x(a), 0.16, z(b), x(a + 1), 0.16, z(b + 1), [1, 1, 1], 'Y'); } const g = q.build();
      const park = surfaceMaterial('asphalt', U, { planar: true, key: 'park', pars: 'float vnp(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}\n', extra: `
  vec2 p = vCP.xz - vec2(${PK.x}.0, ${PK.z}.0), pw = p + (vec2(vnp(p * .3), vnp(p * .3 + 9.)) - .5) * 1.6; float path = min(abs(pw.x - pw.y), abs(pw.x + pw.y)) * .707; vec2 e = (vCP.xz - vec2(${pond.x}.0, ${pond.z}.0)) / vec2(${pond.a}.0, ${pond.b}.0); float er = length(e) + (vnp(p * .45) - .5) * .12;
  path = min(path, abs(er - 1.22) * 9.0); float isP = 1.0 - smoothstep(1.1, 1.35, path + (vnp(p * 5.) - .5) * .4); float bl = vnp(vCP.xz * 26.) * .5 + vnp(vCP.xz * vec2(70., 31.)) * .5, pt = vnp(p * .16), mow = .5 + .5 * sin(p.x * 1.6);
  vec3 grass = mix(vec3(.055,.095,.02), vec3(.13,.17,.045), bl) * (.75 + .5 * pt) * (.94 + .1 * mow); grass = mix(grass, vec3(.2,.17,.08), .35 * smoothstep(.62, .85, vnp(p * .4 + 4.))); vec3 grav = vec3(.42,.34,.25) * (.55 + .8 * vnp(vCP.xz * 34.)) * (.8 + .3 * pt);
  diffuseColor.rgb = mix(grass, grav, isP); roughnessFactor = .95; normal = normalize(normal + (viewMatrix * vec4(vec3(vnp(vCP.xz * 24.) - .5, 0., vnp(vCP.xz * 24. + 7.) - .5) * .7 * near, 0.)).xyz); diffuseColor.rgb *= 1.0 - .55 * (1.0 - smoothstep(.0, .07, abs(er - 1.02)));
  if (er < 1.0) { vec2 w = vCP.xz; float t = uTime; vec2 rp = vec2(vnp(w * 1.6 + vec2(t * .5, 0.)) + vnp(w * 3.7 - vec2(0., t * .7)) * .5, vnp(w * 1.6 + vec2(9., t * .45)) + vnp(w * 3.7 + vec2(t * .6, 4.)) * .5) - .75; normal = normalize((viewMatrix * vec4(normalize(vec3(rp.x * .09, 1., rp.y * .09)), 0.)).xyz); float F = pow(1. - max(dot(normal, normalize(vViewPosition)), 0.), 5.); diffuseColor.rgb = mix(vec3(.03,.045,.03), vec3(.35,.42,.45), .15 + .6 * F); metalnessFactor = .75; roughnessFactor = .06; cAO = 1.0; }` });
      add(g, park, 'park'); const rim = new Prop(); for (let k = 0; k < 46; k++) { const a = k / 46 * 6.283 + R(-0.03, 0.03), s = R(0.3, 0.6); rim.set([0x8d877c, 0x77726a, 0xa09a8c][k % 3], 0.9).ball(pond.x + Math.cos(a) * pond.a * 1.03, 0.16, pond.z + Math.sin(a) * pond.b * 1.03, s, 7, 0.55); } add(rim.build(), propMaterial(U, { local: true }), 'pond-rim'); }

    /* ================================================================ facades + trims + signs */
    for (const k in F) { if (F[k].p.length) { const m = add(F[k].build(), facadeMaterial(k, U), 'facade-' + k); m.frustumCulled = false; } }
    for (const m of splitMesh(new THREE.Mesh(trim.build(), surfaceMaterial('stone', U, { vertexColors: true, key: 'v' })), cells(400, -400, -400))) { m.name = 'trim'; root.add(m); } add(roof.build(), surfaceMaterial('asphalt', U, { vertexColors: true, color: 0xffffff, key: 'v' }), 'roofs');
    // city-wide props that never move
    const signMat = citify(new THREE.MeshStandardMaterial({ map: sg.tex, roughness: 0.55, metalness: 0 }), U, { key: 'sign', local: true, body: 'cEmis += diffuseColor.rgb * .1;' });

    /* ================================================================ bank */
    const bank = buildBank(U, root, ctx.renderer); disposers.push(() => bank.dispose()); for (const s of bank.solids) solids.push([...s, 1]);
    sg.quad(signsQ, 'bank', [12.0, 10.85, -58.5], [12.0, 10.85, -41.5], [12.0, 11.7, -41.5], [12.0, 11.7, -58.5], [-1, 0, 0]);

    /* ================================================================ demolition site */
    const SITE = { x: -50, z: -150 }; const site = new Prop(); { const q = new Quads(); q.box(SITE.x - 34.9, 0.17, SITE.z - 34.9, SITE.x + 34.9, 0.17, SITE.z + 34.9, [1, 1, 1], 'Y'); add(q.build(), surfaceMaterial('asphalt', U, { planar: true, key: 'dirt', color: 0xffffff, extra: 'float d1 = texture2D(tM, vCP.xz * .021).r, d2 = texture2D(tM, vCP.xz * .13 + .3).r, tk = smoothstep(.42, .5, abs(fract(vCP.x * .19 + d1 * 1.5) - .5)); diffuseColor.rgb = mix(vec3(.23,.165,.11), vec3(.36,.29,.21), clamp((d1 + d2) * 1.9 - .7, 0., 1.)) * (.6 + 1.4 * texture2D(tM, vCP.xz * .7).r) * (1. - .1 * tk); roughnessFactor = 1.;' }), 'site-dirt'); }
    for (let s = 0; s < 4; s++) for (let k = 0; k < 20; k++) { // hoarding panels + mesh fence with posts
      const u = (k + 0.5) * 3.5 - 35, a = s * Math.PI / 2, c = Math.cos(a), n = Math.sin(a), px = SITE.x + n * 35 + c * u, pz = SITE.z + c * 35 - n * u; if (s === 1 && (k === 9 || k === 10)) continue;
      site.set(k % 2 ? 0x2f5d86 : 0x35668f, 0.6, 0.1).cbox(px, 1.25, pz, 3.42, 2.2, 0.05, a).set(0xd8d2c4, 0.6).cbox(px, 2.38, pz, 3.42, 0.1, 0.07, a); site.set(0x9a9c9c, 0.45, 0.7).cbox(SITE.x + n * 35 + c * (u - 1.75), 1.3, SITE.z + c * 35 - n * (u - 1.75), 0.07, 2.5, 0.07, a); site.set(0x8c877d, 0.95).cbox(px, 0.3, pz + 0.0, 0.7, 0.3, 0.7, a); }
    for (let k = 0; k < 40; k++) { const a = rng() * 6.283, d = R(15, 31), s = R(0.2, 0.9); site.set([0x8f877b, 0x6e675e, 0x7a4d3a][k % 3], 0.95).cbox(SITE.x + Math.cos(a) * d, 0.15 + s * 0.2, SITE.z + Math.sin(a) * d, s * 1.6, s * 0.6, s, rng() * 6, R(-0.4, 0.4)); }
    for (let k = 0; k < 9; k++) { site.set(0xc4571b, 0.7).lathe([[0.2, 0], [0.2, 0.03], [0.15, 0.04], [0.04, 0.62], [0, 0.63]], SITE.x + 36.5 + (k % 2) * 0.6, 0.15, SITE.z - 12 + k * 3, 12).set(0xf2efe6, 0.4).lathe([[0.118, 0.24], [0.092, 0.38]], SITE.x + 36.5 + (k % 2) * 0.6, 0.155, SITE.z - 12 + k * 3, 12); }
    sg.quad(signsQ, 'danger', [-14.92, 2.6, -143], [-14.92, 2.6, -150], [-14.92, 6.9, -150], [-14.92, 6.9, -143], [1, 0, 0]); sg.quad(signsQ, 'keepout', [-14.92, 0.7, -157], [-14.92, 0.7, -159], [-14.92, 2.3, -159], [-14.92, 2.3, -157], [1, 0, 0]); sg.quad(signsQ, 'danger', [-53.5, 2.6, -114.92], [-46.5, 2.6, -114.92], [-46.5, 6.9, -114.92], [-53.5, 6.9, -114.92], [0, 0, 1]);
    for (const [x, z] of [[-15.1, -143], [-15.1, -150]]) site.set(0x6b4a30, 0.85).cbox(x - 0.1, 3.4, z, 0.16, 6.8, 0.16); for (const x of [-53.5, -46.5]) site.set(0x6b4a30, 0.85).cbox(x, 3.4, -115.1, 0.16, 6.8, 0.16);

    /* ================================================================ plaques, notice, clues */
    const plaques = [], gazeTargets = [], clueHits = [], hitGeo = new THREE.BoxGeometry(1, 1, 1), hitMat = new THREE.MeshBasicMaterial({ visible: false }); hitMat.visible = false;
    const hit = (x, y, z, w, h, d, ud) => { const m = new THREE.Mesh(hitGeo, hitMat); m.position.set(x, y, z); m.scale.set(w, h, d); Object.assign(m.userData, ud, { gazeable: true, matLocked: true }); root.add(m); return m; };
    const PLQ = [[14.3, 26, -1, 0], [-14.2, 14, 1, 0], [13.2, -28.5, -1, 0], [13.6, -112, -1, 0], [-13.6, -104, 1, 0]];
    PLQ.forEach(([x, z, dx], i) => { const w = 0.82, y = 1.5; site.set(0x2b2d2e, 0.5, 0.6).rod(x, 0.15, z, x, 1.2, z, 0.05, 0.05, 10).cbox(x, 0.18, z, 0.44, 0.06, 0.44).set(0x5d4a2b, 0.4, 0.7).cbox(x, y, z, 0.06, 1.24, 1.72); const o = dx * 0.034; sg.quad(signsQ, 'plaque' + i, [x + o, y - 0.59, z - w * dx * -1], [x + o, y - 0.59, z + w * dx * -1], [x + o, y + 0.59, z + w * dx * -1], [x + o, y + 0.59, z - w * dx * -1], [dx, 0, 0]);
      plaques.push(hit(x, y, z, 0.3, 1.3, 1.8, { plaque: FACTS[i].text, plaqueTitle: FACTS[i].title, plaqueWho: 'City notice' })); });
    sg.quad(signsQ, 'empty', [-9.9, 2.1, 101.0], [-9.9 + 3.6, 2.1, 101.0 - 0.001], [-6.3, 3.9, 101.0], [-9.9, 3.9, 101.0], [0, 0, 1]); // over the kerb, facing the arrival
    site.set(0x8f9496, 0.45, 0.7).rod(-9.7, 0, 100.95, -9.7, 4.0, 100.95, 0.05).rod(-6.5, 0, 100.95, -6.5, 4.0, 100.95, 0.05);
    const CL = [new THREE.Vector3(12.0, 0.16, -45.0), new THREE.Vector3(13.2, 0.16, 6 + 9), new THREE.Vector3(-18, 0.17, -141)];
    CL.forEach((c, i) => { sg.quad(signsQ, 'tent' + (i + 1), [c.x - 0.13, c.y, c.z + 0.1], [c.x + 0.13, c.y, c.z + 0.1], [c.x + 0.13, c.y + 0.3, c.z], [c.x - 0.13, c.y + 0.3, c.z], [0, 0.3, 0.95]); sg.quad(signsQ, 'tent' + (i + 1), [c.x + 0.13, c.y, c.z - 0.1], [c.x - 0.13, c.y, c.z - 0.1], [c.x - 0.13, c.y + 0.3, c.z], [c.x + 0.13, c.y + 0.3, c.z], [0, 0.3, -0.95]); clueHits.push(hit(c.x, 0.6, c.z, 1.6, 1.4, 1.6, { clue: i, plaque: CLUES[i], plaqueTitle: 'Evidence', plaqueWho: 'Case notes' })); });
    for (let k = 0; k < 26; k++) site.set(0x14100c, 0.2, 0.1).cbox(11.6 + Math.sin(k * 0.3) * 0.3, 0.157, -46.2 - k * 0.13, 0.13, 0.006, 0.1, Math.sin(k) * 0.2).cbox(12.35 + Math.sin(k * 0.3) * 0.3, 0.157, -46.2 - k * 0.13, 0.13, 0.006, 0.1, Math.cos(k) * 0.2);
    site.set(0xf1e8cf, 0.8).cbox(13.55, 0.163, 15.2, 0.24, 0.008, 0.11, 0.5).set(0x9c2a22, 0.7).cbox(13.55, 0.168, 15.2, 0.05, 0.004, 0.1, 0.5); site.set(0xb8bec2, 0.3, 0.9).cbox(-17.6, 0.24, -141.3, 0.32, 0.12, 0.12, 0.7).cbox(-17.72, 0.32, -141.15, 0.06, 0.24, 0.12, 0.7).cbox(-17.48, 0.32, -141.45, 0.06, 0.24, 0.12, 0.7).set(0xc23a1e, 0.4).cbox(-17.6, 0.32, -141.3, 0.1, 0.05, 0.13, 0.7);
    for (const m of plaques) gazeTargets.push(m); for (const m of clueHits) gazeTargets.push(m);

    /* ================================================================ tram line (street z = 0 and z = -100, avenues x = +-100): rounded loop */
    const TR = { a: 100, z0: 0, z1: -100, r: 16 }, tramPts = [], tramLen = [0];
    { const arc = (cx, cz, a0) => { for (let k = 0; k <= 10; k++) { const a = a0 - k / 10 * Math.PI / 2; tramPts.push(new THREE.Vector3(cx + Math.cos(a) * TR.r, 0, cz + Math.sin(a) * TR.r)); } }; const ln = (x0, z0, x1, z1) => { for (let k = 1; k < 24; k++) tramPts.push(new THREE.Vector3(x0 + (x1 - x0) * k / 24, 0, z0 + (z1 - z0) * k / 24)); };
      const a = TR.a - TR.r; arc(a, TR.z0 - TR.r, Math.PI / 2); ln(TR.a, TR.z0 - TR.r, TR.a, TR.z1 + TR.r); arc(a, TR.z1 + TR.r, 0); ln(a, TR.z1, -a, TR.z1); arc(-a, TR.z1 + TR.r, -Math.PI / 2); ln(-TR.a, TR.z1 + TR.r, -TR.a, TR.z0 - TR.r); arc(-a, TR.z0 - TR.r, Math.PI); ln(-a, TR.z0, a, TR.z0); }
    for (let i = 0; i < tramPts.length; i++) tramLen.push(tramLen[i] + tramPts[i].distanceTo(tramPts[(i + 1) % tramPts.length])); const loopLen = tramLen[tramPts.length];
    { for (const o of [-0.72, 0.72]) for (const [w, y, c, r, m] of [[0.2, 0.004, 0x3a3733, 0.8, 0.1], [0.07, 0.012, 0xb9b4ab, 0.22, 0.95]]) for (let i = 0; i < tramPts.length; i++) { const n = tramPts.length, A = tramPts[i], B = tramPts[(i + 1) % n], P0 = tramPts[(i - 1 + n) % n], N2 = tramPts[(i + 2) % n], off = (p, q, k) => { const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz); return [-dz / l * k, dx / l * k]; }; const a0 = off(P0, B, o - w / 2), a1 = off(P0, B, o + w / 2), b0 = off(A, N2, o - w / 2), b1 = off(A, N2, o + w / 2); site.set(c, r, m); const k = site.n; site.q.quad([A.x + a0[0], y, A.z + a0[1]], [A.x + a1[0], y, A.z + a1[1]], [B.x + b1[0], y, B.z + b1[1]], [B.x + b0[0], y, B.z + b0[1]], [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], site.col); site._uv(k); } }
    const pathAt = (s, out, dir) => { s = ((s % loopLen) + loopLen) % loopLen; let i = Math.min(tramPts.length - 1, Math.floor(s / loopLen * tramPts.length)); while (tramLen[i] > s) i--; while (tramLen[i + 1] < s) i++; const a = tramPts[i], b = tramPts[(i + 1) % tramPts.length], t = (s - tramLen[i]) / (tramLen[i + 1] - tramLen[i]); out.lerpVectors(a, b, t); if (dir) dir.subVectors(b, a).normalize(); return out; };

    const pq = plant.q, sq = site.q; for (const src of [sq, awn.q]) { const o = pq.p.length / 3; for (const k of ['p', 'n', 'u', 'c']) { const s = src[k], t = pq[k]; for (let i = 0; i < s.length; i++) t.push(s[i]); } for (let i = 0; i < src.i.length; i++) pq.i.push(src.i[i] + o); }
    const propLocal = propMaterial(U, { local: true }), propFree = propMaterial(U); for (const m of splitMesh(new THREE.Mesh(plant.build(), propLocal), cells(260, -390, -390))) { m.name = 'city-props'; root.add(m); }
    const signs = add(signsQ.build(), signMat, 'signs'); signs.renderOrder = 0;

    /* ================================================================ instanced street furniture */
    // Street furniture is drawn only near you and in front of you: the list is re-packed a few times a second, without allocation.
    const fields = [], RK = [1, 0.75, 0.55][tier] || 1, inst = (geo, mat, list, name, f, far = 150, { min = 0, parent = root } = {}) => {
      const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)), o = new THREE.Object3D(), all = new Float32Array(Math.max(1, list.length) * 16);
      list.forEach((p, i) => { o.scale.setScalar(1); o.rotation.set(0, 0, 0); f(o, p, i); o.updateMatrix(); o.matrix.toArray(all, i * 16); m.setMatrixAt(i, o.matrix); }); m.frustumCulled = false; m.name = name; m.count = list.length; parent.add(m); fields.push({ m, all, n: list.length, far: far * RK, min }); return m; };
    const drop = name => { const i = fields.findIndex(f => f.m.name === name); if (i < 0) return; const f = fields.splice(i, 1)[0]; f.m.removeFromParent(); f.m.geometry.dispose(); f.m.dispose(); };
    const pack = (fd, hx, hy, hz, dx, dz) => { const A = fd.all, B2 = fd.m.instanceMatrix.array, R2 = fd.far * fd.far, R1 = fd.min * fd.min; let k = 0; for (let i = 0; i < fd.n; i++) { const o = i * 16, x = A[o + 12] - hx, z = A[o + 14] - hz, d2 = x * x + z * z + hy * hy; if (d2 > R2 || d2 < R1) continue; if (d2 > 200 && x * dx + z * dz < -0.12 * Math.sqrt(d2)) continue; for (let j = 0; j < 16; j++) B2[k + j] = A[o + j]; k += 16; } fd.m.count = k / 16; fd.m.visible = k > 0; fd.m.instanceMatrix.needsUpdate = true; };
    const gen = (o, p) => { o.position.set(p[0], p[1], p[2]); o.rotation.y = p[3] || 0; };
    inst(lampGeo(), propLocal, lampP, 'lamps', (o, p) => { o.position.set(p[0], 0.15, p[1]); o.rotation.y = p[2]; }, 175); inst(signalGeo(), propLocal, signalP, 'signals', (o, p) => { o.position.set(p[0], 0.15, p[1]); o.rotation.y = p[2]; }, 150);
    inst(benchGeo(), propLocal, benchP, 'benches', gen, 90); inst(binGeo(), propLocal, binP, 'bins', gen, 80); inst(hydrantGeo(), propLocal, hydP, 'hydrants', gen, 70); inst(bollardGeo(), propLocal, bolP, 'bollards', gen, 120);
    const tg = treeGeos(4), tf = (o, p, i) => { o.position.set(p[0], 0.15, p[1]); o.rotation.y = i * 2.4; o.scale.set(p[2], p[2] * (0.92 + (i % 5) * 0.05), p[2]); }; inst(tg.bark, propLocal, treeP, 'tree-bark', tf, 260); inst(tg.leaves, leafMaterial(U), treeP, 'tree-leaves', tf, 420); inst(grateGeo(), propLocal, treeP.filter(p => !p[3]), 'grates', (o, p) => o.position.set(p[0], 0.15, p[1]), 55);

    /* ================================================================ soft contact shadows (cars + people), one draw */
    const blobGeo = new THREE.PlaneGeometry(2, 2); blobGeo.rotateX(-Math.PI / 2); const BLOBS = 48;
    const blobMesh = new THREE.InstancedMesh(blobGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'varying vec2 v; void main(){ v=position.xz; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; void main(){ vec2 a=abs(v); float d=1.-smoothstep(.35,1.,length(max(a-.35,0.))/.65+max(a.x,a.y)*.0); gl_FragColor=vec4(.02,.018,.02,d*.62); }' }), BLOBS); blobMesh.frustumCulled = false; blobMesh.name = 'contact'; blobMesh.renderOrder = 1; root.add(blobMesh);
    const bM = new THREE.Matrix4(), bP = new THREE.Vector3(), bQ = new THREE.Quaternion(), bS = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0); for (let i = 0; i < BLOBS; i++) blobMesh.setMatrixAt(i, bM.makeScale(0, 0, 0));
    const setBlob = (i, x, y, z, yaw, a, b) => { blobMesh.setMatrixAt(i, bM.compose(bP.set(x, y, z), bQ.setFromAxisAngle(UP, yaw), bS.set(a, 1, b))); blobMesh.instanceMatrix.needsUpdate = true; };

    /* ================================================================ cars you can throw */
    const cars = [], grabbables = [], targets = [], CARC = [['sedan', 'silver'], ['suv', 'black'], ['sedan', 'navy'], ['van', 'white'], ['sedan', 'red'], ['suv', 'graphite'], ['truck', 'blue'], ['sedan', 'white']];
    const bodyOf = c => { const f = fx(); return (f && f.phys && f.phys.find && f.phys.find(c.group)) || null; }, spotsC = []; for (const [ax, zs] of [[0, [84, 76, 62, 41, 33, 24, -22, -30, -70, -78, -86, -118, -126, -138, -164, -172]], [-100, [-28, -60, 30]], [100, [-40, 44]]]) for (const z of zs) for (const s of [-1, 1]) { if (rng() < (ax ? 0.45 : 0.24)) continue; if (s > 0 && ax === 0 && z < -34 && z > -66) continue; spotsC.push([ax + s * 7.9, z + R(-0.5, 0.5), s > 0 ? Math.PI : 0]); }
    spotsC.slice(0, 26).forEach(([x, z, yaw], i) => {
      const pick = CARC[(i * 5 + (i / 8 | 0)) % CARC.length], [kind, color] = pick[0] === 'van' && i > 8 ? ['suv', 'silver'] : pick, c = makeParkedCar(U, kind, color); c.group.position.set(x, 0, z); c.group.rotation.y = yaw + R(-0.02, 0.02); root.add(c.group); c.home = { x, z, yaw: c.group.rotation.y }; c.thrown = false; c.hits = 0; c.still = 0; c.body = null; c.prev = new THREE.Vector3(); c.w = kind === 'van' ? 1.15 : 1.02; c.l = kind === 'van' ? 3.05 : 2.5; setBlob(i, x, 0.02, z, c.group.rotation.y, c.w * 1.12, c.l * 1.06);
      { const g0 = c.mesh.geometry; g0.computeBoundingBox(); const bb = g0.boundingBox, half = bb.getSize(new THREE.Vector3()).multiplyScalar(0.5), center = bb.getCenter(new THREE.Vector3()); Object.assign(c.group.userData, { radius: c.radius, mass: c.mass, half, center, kind: 'car', empty: true }); c.w = half.x; c.l = half.z; }
      c.grab = { obj: c.group, mass: c.mass, radius: c.radius, kind: 'car', empty: true, name: 'Empty ' + (kind === 'suv' ? 'SUV' : kind),
        onGrab() { c.lifted = true; c.mesh.visible = true; setBlob(i, 0, -50, 0, 0, 0, 0); if (!flags.lifted) { flags.lifted = true; say('That one is empty, I checked. Throw it at the tower with the orange signs!', 'Odessa', 5); } },
        onThrown(b) { c.thrown = true; c.lifted = true; c.still = 0; c.body = b && b.vel ? b : bodyOf(c); setBlob(i, 0, -50, 0, 0, 0, 0); },
        onImpact(speed, point) { crash(c, speed ?? 8, point); } };
      c.i = i; cars.push(c); grabbables.push(c.grab);
    });
    const carBlobs = cars.length;

    /* ================================================================ effects bridge (uses the shared fx engine when present) */
    const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), HEAD = new THREE.Vector3(0, 14, 128), DOWN = new THREE.Vector3(0, 1, 0); let boomT = 0;
    const puff = []; for (let i = 0; i < 6; i++) { const m = smokeColumn(U, { n: 9, height: 9, width: 9, life: 5, tint: 0x9a8e80, warm: 0 }); m.visible = false; m.userData.t = 9; m.material.uniforms.uT = { value: 0 }; root.add(m); puff.push(m); } let puffI = 0;
    const effect = (kind, pos, size) => { const f = fx(); if (f && f[kind === 'dust' ? 'dust' : kind]) { safe(() => kind === 'explode' ? f.explode(pos, { size, fire: true, debris: 10, sound: true }) : kind === 'smoke' ? f.smoke(pos, { size, life: 4, rise: 2, dark: 0.7 }) : f.dust(pos, size)); if (kind !== 'dust' || size < 8) return; } const m = puff[puffI++ % puff.length]; m.position.copy(pos).sub(offset); m.position.y = Math.max(0.3, m.position.y - size * 0.3); m.scale.setScalar(size / 8); m.userData.t = 0; m.visible = true; };
    const sound = (name, pos, vol) => { const f = fx(); safe(() => f && f.sound && f.sound(name, pos, vol)); };

    /* ================================================================ condemned tower */
    let tower = null, ownTower = null; const towerAt = new THREE.Vector3(SITE.x, 0.15, SITE.z);
    ownTower = makeTower(U, root, towerAt, effect); tower = ownTower; boxes.length = 0;
    const towerTarget = { name: 'Condemned tower', pos: W3(SITE.x, 25, SITE.z), alive: true, radius: 14, height: ownTower.height, static: true, empty: true, noAim: true,
      testSphere(p, r, n) { const x = p.x - offset.x - SITE.x, z = p.z - offset.z - SITE.z, y = p.y - offset.y, h = 11.1, dx = Math.abs(x) - h, dz = Math.abs(z) - h, top = y - ownTower.height; if (dx > r || dz > r || top > r) return 0; if (top > dx && top > dz) { if (n) n.set(0, 1, 0); return r - top; } if (dx > dz) { if (n) n.set(Math.sign(x), 0, 0); return r - dx; } if (n) n.set(0, 0, Math.sign(z)); return r - dz; },
      hit(power, info = {}) { if (!this.alive) return; const k = info.kind || power, p = info.point && info.point.isVector3 ? info.point : V3.copy(HEAD).sub(this.pos).setY(0).setLength(11.5).add(this.pos).setY(Math.min(offset.y + 48, Math.max(offset.y + 3, HEAD.y))); const f = k === 'impact' ? Math.min(2.6, 0.5 + (info.speed || (info.force || 10) / 2) / 14) : k === 'fire' ? 0.75 : k === 'laser' ? 0.25 : k === 'quake' ? 2 : k === 'freeze' || k === 'slime' ? 0 : 0.5; if (f <= 0) { toast('The tower is just concrete. Try something heavy!'); return; } const now = U.uTime.value; if (k === 'laser' && now - (this.lt || -9) < 0.35) return; this.lt = now; ownTower.breakAt(p, f); if (k === 'fire' || f > 1.4) { effect('explode', p, 2 + f); } } };
    targets.push(towerTarget); const towerSmoke = smokeColumn(U, { n: 14, height: 40, width: 7, life: 11, tint: 0x4a443e, warm: 0.7 }); towerSmoke.visible = false; root.add(towerSmoke); const towerFlame = flameSheet(U, { size: 5 }); towerFlame.visible = false; root.add(towerFlame);
    ownTower.onStage = (s, p) => { if (s === 1) { towerSmoke.visible = towerFlame.visible = true; towerSmoke.position.copy(p).sub(offset); towerFlame.position.copy(towerSmoke.position); say('It is shaking loose! Keep going.', 'Odessa', 4); } if (s === 2) say('One more big hit. Everyone is well clear!', 'Odessa', 4); if (s === 3) { towerFlame.visible = false; sound('collapse', towerTarget.pos, 1); safe(() => bus && bus.emit('boom', { pos: towerTarget.pos, size: 14 })); } };
    ownTower.onCollapse = () => { towerTarget.alive = false; towerSmoke.position.set(SITE.x, 2, SITE.z); done('tower'); solids.splice(solids.indexOf(towerSolid), 1); say('Down she comes! Empty, safe, and ready for a new park.', 'Odessa', 6); cheer(); };
    const towerSolid = [SITE.x - 11.3, SITE.x + 11.3, SITE.z - 11.3, SITE.z + 11.3, 0, ownTower.height]; solids.push(towerSolid);

    /* ================================================================ rooftop fire */
    const FIRE = new THREE.Vector3(28, fireY, -136), fires = [], fireState = { left: 3, out: false };
    for (const [dx, dz, s] of [[0, 0, 4.4], [4.6, 3, 3.4], [-4, 4.4, 3]]) { const m = flameSheet(U, { size: s }); m.position.set(FIRE.x + dx, FIRE.y, FIRE.z + dz); root.add(m); const f = { mesh: m, hp: 3, pos: W3(FIRE.x + dx, FIRE.y + 1, FIRE.z + dz), radius: s * 0.6, alive: true, name: 'Rooftop fire', kind: 'blaze', hit(power, info = {}) { const k = info.kind || power; if (!this.alive) return; if (k === 'fire' || k === 'laser') { toast('More heat feeds a fire. Cool it, or knock the water tank open!'); return; } this.hp -= k === 'freeze' || k === 'water' || k === 'slime' ? 1.5 : 0.6; m.material.uniforms.uOn.value = Math.max(0, this.hp / 3); if (this.hp <= 0) snuff(this); } }; fires.push(f); targets.push(f); }
    const fireSmoke = smokeColumn(U, { n: 18, height: 70, width: 9, life: 15, tint: 0x2a2624, warm: 0.8 }); fireSmoke.position.copy(FIRE).add(new THREE.Vector3(0, 2, 1)); root.add(fireSmoke); const fxFlames = [];
    { const p = new Prop(), x = 41, z = -141, y = fireY; for (const s of [-1, 1]) for (const t of [-1, 1]) p.set(0x3b3a38, 0.6, 0.5).rod(x + s * 1.5, y, z + t * 1.5, x + s * 1.2, y + 3, z + t * 1.2, 0.09, 0.09, 6); p.set(0x74502f, 0.85).lathe([[0, 3], [1.9, 3], [1.95, 3.1], [1.85, 6.6]], x, y, z, 24); for (const h of [3.5, 4.6, 5.7]) p.set(0x2e2c2a, 0.5, 0.7).lathe([[1.97, h], [1.97, h + 0.08]], x, y, z, 24); p.set(0x4a4642, 0.7, 0.3).lathe([[2.1, 6.5], [0, 7.9]], x, y, z, 24).set(0xb03020, 0.35, 0.4).rod(x - 1.9, y + 3.4, z, x - 2.4, y + 3.4, z, 0.14, 0.14, 10, true); add(p.build(), propLocal, 'fire-tank'); }
    const tankT = { name: 'Water tank', pos: W3(41, fireY + 4.6, -141), radius: 2.2, alive: true, hit() { if (!this.alive) return; this.alive = false; safe(() => fx() && fx().splash && fx().splash(this.pos, 6)); effect('dust', V1.copy(this.pos).setX(this.pos.x - 6), 5); say('Clever! No air, no heat, no fire.', 'Odessa', 4); for (const f of fires) if (f.alive) f.soak = 1.6; } }; targets.push(tankT);
    const snuff = f => { if (!f.alive) return; f.alive = false; f.mesh.visible = false; safe(() => fx() && fx().smoke && fx().smoke(f.pos, { size: 3, life: 4, rise: 2, dark: 0.2 })); if (--fireState.left <= 0 && !fireState.out) { fireState.out = true; done('fire'); done('rooftop'); say('The fire is out and everyone up there is safe!', 'Odessa', 5); for (const p of people) if (p.role === 'roof') { p.h.worry(false); p.h.cheer(6); } cheer(); } };

    /* ================================================================ runaway tram */
    const tramMesh = new THREE.Mesh(tramGeo(), propFree), tramG = new THREE.Group(); tramMesh.name = 'tram'; tramG.add(tramMesh); root.add(tramG);
    const tram = { obj: tramG, s: 40, speed: 13, cruise: 13, state: 'runaway', held: 0, brake(f = 1) { if (tram.state === 'runaway') tram.held = Math.min(1, tram.held + 0.25 * f); }, stop() { tram.speed = 0; tram.state = 'stopped'; done('tram'); say('You stopped it! Not a scratch. The doors are open and it is empty.', 'Odessa', 5); cheer(); } };
    const tramGrab = { obj: tramG, mass: 5, radius: 2.6, kind: 'tram', brace: true, noThrow: true, name: 'Runaway tram', onGrab() { tram.brake(1); }, onHold(dt) { tram.held = Math.min(1, tram.held + (dt || 0.016)); }, onThrown() { tram.brake(2); }, onImpact() { tram.brake(1); } }; grabbables.push(tramGrab);
    const tramT = { name: 'Runaway tram', pos: new THREE.Vector3(), radius: 2.4, alive: true, hit(power, info = {}) { const k = info.kind || power; if (tram.state !== 'runaway') return; if (k === 'freeze' || k === 'slime') { tram.speed *= 0.72; toast('Slippery wheels, slower tram!'); } else if (k === 'impact') tram.speed *= 0.9; else toast('Do not blast it. Get in front and push back!'); } }; targets.push(tramT);

    /* ================================================================ people (made a few at a time so arrival never stalls) */
    const people = [], figures = [], CAST = [
      { seed: 11, age: 'adult', sex: 'f', outfit: 'business-casual', at: [12.6, 60], walk: [[12.6, 60], [12.6, 20]] }, { seed: 12, age: 'adult', sex: 'm', outfit: 'casual-shirt-chinos', at: [-12.4, 88], walk: [[-12.4, 88], [-12.4, 30]] },
      { seed: 23, age: 'elder', sex: 'f', outfit: 'sweater-slacks', at: [-38.2, 41.6], yaw: Math.PI / 2 + 0.4, sit: true, y: 0.17, role: 'park' }, { seed: 34, age: 'child', sex: 'm', outfit: 'school-kid', at: [-36.6, 45.2], yaw: 1.2, role: 'park' }, { seed: 35, age: 'adult', sex: 'f', outfit: 'casual-dress', at: [-35.8, 46.4], yaw: 1.4, role: 'park' },
      { seed: 41, age: 'adult', sex: 'm', outfit: 'business-casual', at: [41, -57], yaw: -Math.PI / 2, y: 0.9, role: 'bank' }, { seed: 45, age: 'adult', sex: 'f', outfit: 'business-casual', at: [41, -39.5], yaw: -Math.PI / 2, y: 0.9, role: 'bank' }, { seed: 52, age: 'elder', sex: 'm', outfit: 'casual-shirt-chinos', at: [27.5, -61], yaw: 1.0, y: 0.9, role: 'bank' },
      { seed: 61, age: 'adult', sex: 'f', outfit: 'casual-hoodie', at: [20.5, -123], yaw: -Math.PI / 2, y: fireY, role: 'roof' }, { seed: 67, age: 'adult', sex: 'm', outfit: 'casual-tee-jeans', at: [22.6, -121.6], yaw: -Math.PI / 2 - 0.4, y: fireY, role: 'roof' },
      { seed: 73, age: 'adult', sex: 'm', outfit: 'construction', at: [-12.3, -128], yaw: Math.PI / 2 }, { seed: 78, age: 'adult', sex: 'f', outfit: 'athletic', at: [12.8, -88], walk: [[12.8, -88], [12.8, -14]] },
    ];
    let castI = 0;
    const spawnPerson = () => { const c = CAST[castI++]; try { const h = makePerson(c); citify(h.material, U, { key: 'person', body: 'cEmis += diffuseColor.rgb * mix(vec3(.2,.17,.15), vec3(.42,.47,.56), .5 + .5 * cN.y) * mix(.75, 1.0, cAO); if (vCP.x > 17.8 && vCP.x < 56. && vCP.z > -69. && vCP.z < -31. && vCP.y < 12.) { cEmis += diffuseColor.rgb * vec3(.62,.45,.29) * (.6 + .4 * cN.y); }' }); h.group.position.set(c.at[0], c.y ?? 0.15, c.at[1]); h.group.rotation.y = c.yaw ?? 0; root.add(h.group); const p = { h, c, role: c.role || 'street', wp: 1, waveT: rngT(), flee: 0, i: people.length, world: new THREE.Vector3(), look: new THREE.Vector3() }; if (c.sit) h.setPose('sit'); if (p.role === 'roof') h.worry(true); people.push(p); if (!h.group.userData.person) h.group.userData.person = true; figures.push(h.group); } catch (e) { console.warn('person failed', e && e.message); } };
    const rngT = () => 2 + rng() * 6, noop = () => {}; const walkNext = p => { const w = p.c.walk; if (!w || p.h.walking) return; p.wp = 1 - p.wp; V1.set(w[p.wp][0], 0, w[p.wp][1]); p.h.walkTo(V1, { speed: 1.1 + (p.i % 3) * 0.1 }).then(noop); };
    const cheer = () => { for (const p of people) if (p.h.cheer && !p.c.sit) p.h.cheer(5); };
    const danger = (pos) => { for (const p of people) { if (p.role !== 'street' || p.flee > 0) continue; const dx = p.h.group.position.x - pos.x, dz = p.h.group.position.z - pos.z; if (dx * dx + dz * dz > 32 * 32) continue; p.flee = 7; p.h.worry(true); p.h.stop(); const gz = p.h.group.position.z, side = p.h.group.position.x > 0 ? 12.6 : -12.4, away = dz >= 0 ? 1 : -1, lo = Math.floor(gz / 100) * 100 + 13, hi = lo + 74; V1.set(side, 0, Math.max(lo, Math.min(hi, gz + away * 24))); p.h.walkTo(V1, { hurry: true }).then(noop); } };

    while (castI < CAST.length) spawnPerson();

    /* ================================================================ goals */
    const flags = { lifted: false, warned: -9 }, goals = [{ id: 'robbery', label: 'Stop the bank robbery', done: false }, { id: 'rooftop', label: 'Rescue the people on the roof', done: false }, { id: 'fire', label: 'Put out the rooftop fire', done: false }, { id: 'tram', label: 'Stop the runaway tram', done: false }, { id: 'crime', label: 'Find three clues and solve the case', done: false }, { id: 'tower', label: 'Bring down the empty tower', done: false }];
    const done = id => { const g = goals.find(k => k.id === id); if (!g || g.done) return; g.done = true; toast('Done: ' + g.label); safe(() => bus && bus.emit('goalDone', { world: 'metro', id })); };
    const clues = [false, false, false], clueLook = [0, 0, 0]; const findClue = i => { if (clues[i]) return; clues[i] = true; say(CLUES[i], 'Case notes', 7); if (clues.every(Boolean)) { done('crime'); setTimeout(() => say('Case solved: the robot crew did it, and the guard is innocent. Good thing you checked before blaming anyone.', 'Odessa', 7), 7500); } };
    const offs = []; if (bus && bus.on) { offs.push(bus.on('raidClear', id => { if (id === 'metro#0') { done('robbery'); cheer(); } })); offs.push(bus.on('boom', e => { if (e && e.pos && root.visible) danger(V2.copy(e.pos).sub(offset)); })); }

    /* ================================================================ thrown cars: crashes, walls, and the people-safe rule */
    const inv = new THREE.Vector3(); const crash = (c, speed, point) => { if (speed < 2.5) return; const p = point && point.isVector3 ? point : c.group.getWorldPosition(V2); c.dentN = (c.dentN || 0) + 1; if (c.dentN <= 4) safe(() => c.dent(p, Math.min(1.6, speed / 12))); const f = fx(); if (f) { safe(() => f.sparks && f.sparks(p, DOWN, 14)); } effect('dust', p, 1.6); sound('crash', p, Math.min(1, speed / 18)); if (speed > 14 && !c.burnt) { c.burnt = true; effect('explode', p, 2.6); } };
    const bounce = (c, nx, nz) => { const b = c.body; if (!b || !b.vel) return; const d = b.vel.x * nx + b.vel.z * nz; if (d < 0) { b.vel.x -= nx * d * 1.35; b.vel.z -= nz * d * 1.35; b.vel.multiplyScalar(0.7); if (d < -3) crash(c, -d, null); } };
    const pushOut = (p, r, list, nrm) => { for (let i = 0; i < list.length; i++) { const s = list[i]; if (p.y > s[5] + r || p.y < s[4] - r || p.x < s[0] - r || p.x > s[1] + r || p.z < s[2] - r || p.z > s[3] + r) continue; const a = p.x - (s[0] - r), b = s[1] + r - p.x, c = p.z - (s[2] - r), d = s[3] + r - p.z, t = s[5] + r - p.y, u = s[4] > 0.5 ? p.y - (s[4] - r) : 1e9, m = Math.min(a, b, c, d, t, u); nrm.set(0, 0, 0); if (m === a) { p.x -= a; nrm.x = -1; } else if (m === b) { p.x += b; nrm.x = 1; } else if (m === c) { p.z -= c; nrm.z = -1; } else if (m === d) { p.z += d; nrm.z = 1; } else if (m === t) { p.y += t; nrm.y = 1; } else { p.y -= u; nrm.y = -1; } return true; } return false; };
    /** Nobody is ever hit: a throw whose path passes a person is lifted over them. Returns true when it was changed. */
    const safeThrow = (pos, vel) => { let hitP = false; const vx = vel.x, vz = vel.z, sp2 = vx * vx + vz * vz; if (sp2 < 0.5) return false; for (const p of people) { const dx = p.world.x - pos.x, dz = p.world.z - pos.z, t = (dx * vx + dz * vz) / sp2; if (t < 0 || t > 3) continue; const ex = dx - vx * t, ez = dz - vz * t; if (ex * ex + ez * ez < 20 && Math.abs(pos.y + vel.y * t - 4.9 * t * t - p.world.y) < 5) { const l = Math.hypot(ex, ez) || 1; vel.x -= ex / l * 5; vel.z -= ez / l * 5; vel.y = Math.max(vel.y, 6) + 3; hitP = true; } } if (hitP && U.uTime.value - flags.warned > 8) { flags.warned = U.uTime.value; say('Careful, there are people that way. I nudged it clear.', 'Odessa', 4); } return hitP; };

    /* ================================================================ zones and spots */
    const zones = [{ name: 'Civic Street Bank', center: W3(36, 5, -50), radius: 22, slow: true, maxSpeed: 1.6 }, { name: 'Bank steps', center: W3(13, 4, -50), radius: 7, slow: true, maxSpeed: 3 }, { name: 'City park', center: W3(-50, 3, 50), radius: 30, slow: true, maxSpeed: 4 }];
    const seeds = [[-53, 1.1, 47], [55.6, 2.2, -47.2], [36, fireY + 1.2, -118], [0, 7.2, -100], [-78, 1.4, 22], [-50, 58, -150], [70, 2.4, -20], [20.4, 13.2, -50], [-88, 3, -96], [69, 92, 50]].map(p => W3(...p));
    const spots = { bank: W3(12, 3, -50), vault: W3(51.5, 2.6, -50), loot: W3(33.5, 1.5, -50), rooftopFire: W3(FIRE.x, FIRE.y + 1, FIRE.z), waterTank: tankT.pos.clone(), tram: tramT.pos, getaway: W3(6, 1, -50), plaza: W3(-14, 2, 88), tramStop: W3(13, 1.5, 12), clue1: W3(CL[0].x, 0.6, CL[0].z), clue2: W3(CL[1].x, 0.6, CL[1].z), clue3: W3(CL[2].x, 0.6, CL[2].z), park: W3(-46, 2.2, 56), pond: W3(pond.x, 0.4, pond.z), tower: W3(SITE.x, 25, SITE.z), cars: W3(-7.9, 1, 62), seeds };

    /* ================================================================ per frame (no allocation) */
    let frame = 0, fT = 0, nearBank = false; bank.setNear(false); const tp = new THREE.Vector3(), td = new THREE.Vector3(), hl = new THREE.Vector3(), nrm = new THREE.Vector3(), q = new THREE.Quaternion(); void inv; void q;
    const lastH = new THREE.Vector3(0, -999, 0); const update = (dt, t, head) => {
      if (!root.visible) return; if (dt > 0.1) dt = 0.1; frame++; fT += dt; U.uTime.value = fT; void t;
      if (head && head.isVector3) HEAD.copy(head); else if (ctx.camera && ctx.camera.getWorldPosition) ctx.camera.getWorldPosition(HEAD); hl.copy(HEAD).sub(offset);
      const nb = hl.x > -45 && hl.x < 62 && hl.z > -105 && hl.z < 5 && hl.y < 40; if (nb !== nearBank) { nearBank = nb; bank.setNear(nb); }
      const jump = hl.distanceToSquared(lastH) > 100; if (jump || (frame & 7) === 0) lastH.copy(hl); // after a hop everything refreshes at once
      if ((jump || (frame & 7) === 0) && ctx.camera) { ctx.camera.getWorldDirection(td); const l = Math.hypot(td.x, td.z) || 1; for (let i = 0; i < fields.length; i++) pack(fields[i], hl.x, hl.y, hl.z, td.x / l, td.z / l); }
      if (frame % 30 === 0) sync();
      if (jump || (frame & 7) === 0) for (let i = 0; i < lods.length; i++) lods[i](hl, fT);
      if (vault && vaultK < 1) { if (vaultGo || (frame & 7) === 0 && (vaultGo = Math.hypot(hl.x - 46, hl.z + 50) < 19 && hl.y < 12)) { if (!vaultK) sound('door', W3(45, 3, -50), 0.7); vaultK = Math.min(1, vaultK + dt / 3.4); vault.open(vaultK); if (vaultK > 0.55 && solids.includes(vaultSolid)) solids.splice(solids.indexOf(vaultSolid), 1); } }
      ownTower.update(dt); for (let i = 0; i < puff.length; i++) { const m = puff[i]; if (!m.visible) continue; m.userData.t += dt; const k = m.userData.t; m.material.uniforms.uT.value = 100 + k * 0.8; m.material.uniforms.uOn.value = Math.min(1, k * 5) * Math.max(0, 1 - k / 4.5); if (k > 4.5) m.visible = false; }
      if (tower.collapsed && towerSmoke.visible) { const u = towerSmoke.material.uniforms.uOn; u.value -= dt * 0.04; if (u.value <= 0) towerSmoke.visible = false; }
      for (let i = 0; i < fires.length; i++) { const f = fires[i]; if (f.alive && f.soak) { f.soak -= dt; f.mesh.material.uniforms.uOn.value = Math.max(0, f.soak / 1.6); if (f.soak <= 0) snuff(f); } } if (fireState.out && fireSmoke.visible) { const u = fireSmoke.material.uniforms.uOn; u.value -= dt * 0.12; if (u.value <= 0) fireSmoke.visible = false; }
      // tram
      if (tram.state === 'runaway') {
        pathAt(tram.s, tp, td); const dx = hl.x - tp.x, dz = hl.z - tp.z, ahead = dx * td.x + dz * td.z, side = Math.abs(dx * td.z - dz * td.x), inFront = ahead > 6 && ahead < 19 && side < 3.4 && hl.y < 6; let push = 0;
        if (inFront) { push = 0.45; const st = ctx.hands && ctx.hands.state; if (st) for (let i = 0; i < 2; i++) if (st[i] && st[i].tracked && (st[i].open || st[i].fist)) push += 0.4; if (ctx.isDesk && ctx.isDesk()) push = 1; if (!tram.told) { tram.told = true; say('Stay in front and push! Your strength is slowing it down.', 'Odessa', 4); } }
        push = Math.max(push, tram.held); tram.held = Math.max(0, tram.held - dt * 0.4); if (push > 0) { tram.speed -= dt * 3.4 * push; if ((frame & 7) === 0) { const f = fx(); if (f && f.sparks) safe(() => f.sparks(V1.set(tp.x + offset.x, 0.1, tp.z + offset.z), DOWN, 4)); } } else tram.speed += (tram.cruise - tram.speed) * dt * 0.25; tram.s += tram.speed * dt; if (tram.speed < 0.35) tram.stop();
        if (inFront && ahead < 11 && ctx.rig && ctx.rig.position && ctx.getState && ctx.getState() === 'play') { const k = (11 - ahead); ctx.rig.position.x += td.x * k * Math.min(1, dt * 6); ctx.rig.position.z += td.z * k * Math.min(1, dt * 6); } // you are pushed gently along, never run over
      }
      pathAt(tram.s + 4.1, V1, null); pathAt(tram.s - 4.1, V2, null); tramG.position.addVectors(V1, V2).multiplyScalar(0.5); tramG.position.y = 0.01 + (tram.speed > 1 ? Math.sin(fT * 9) * 0.006 : 0); tramG.rotation.y = Math.atan2(V1.x - V2.x, V1.z - V2.z); tramT.pos.set(tramG.position.x + offset.x, 1.6 + offset.y, tramG.position.z + offset.z); setBlob(BLOBS - 1, tramG.position.x, 0.02, tramG.position.z, tramG.rotation.y, 1.5, 8);
      // cars
      for (let i = 0; i < cars.length; i++) {
        const c = cars[i], g = c.group.position; if (jump || ((frame + i) & 15) === 0) c.lod(g.distanceToSquared(hl)); if (!c.lifted) continue;
        if (c.group.parent !== root) { c.prev.set(0, -999, 0); continue; } // being held by the lift power
        if (!c.body && (frame & 7) === 0 && (c.body = bodyOf(c))) c.thrown = true; if (c.thrown) { V1.copy(g).add(offset); if (c.body && c.body.vel) safeThrow(V1, c.body.vel); V2.copy(g); if (pushOut(V2, 1.0, solids, nrm)) { if (!(towerTarget.alive && Math.abs(g.x - SITE.x) < 13.5 && Math.abs(g.z - SITE.z) < 13.5)) { g.copy(V2); bounce(c, nrm.x, nrm.z); } else if (!c.hitTower) { c.hitTower = true; const sp = c.body && c.body.vel ? c.body.vel.length() : 16; V3.copy(g).add(offset); towerTarget.hit('impact', { kind: 'impact', force: sp * c.mass, speed: sp, point: V3 }); crash(c, sp, V3); } }
          for (let k = 0; k < people.length; k++) { const p = people[k].h.group.position, ex = g.x - p.x, ez = g.z - p.z, d2 = ex * ex + ez * ez; if (d2 < 16 && Math.abs(g.y - p.y) < 4) { const d = Math.sqrt(d2) || 1; g.x += ex / d * (4 - d); g.z += ez / d * (4 - d); } }
          if (g.distanceToSquared(c.prev) < 1e-5) { c.still += dt; if (c.still > 0.6) { c.thrown = c.lifted = false; c.hitTower = false; setBlob(c.i, g.x, 0.02, g.z, c.group.rotation.y, c.w * 1.1, c.l); } } else c.still = 0; c.prev.copy(g); }
      }
      // people: idle, walk their block, look at you, wave, hurry away from trouble
      for (let i = 0; i < people.length; i++) {
        const p = people[i], h = p.h, g = h.group.position, d2 = g.distanceToSquared(hl), vis = d2 < 150 * 150 && (p.role !== 'bank' || nearBank); h.group.visible = vis; p.world.copy(g).add(offset); if (!vis && !h.walking) continue; h.update(dt, fT);
        if (p.flee > 0) { p.flee -= dt; if (p.flee <= 0) h.worry(false); }
        if (((frame + i * 7) % 23) === 0) { if (d2 < 24 * 24) { p.look.copy(HEAD); h.lookAt(p.look); } else h.lookAt(null); if (!h.walking && p.c.walk && p.flee <= 0) walkNext(p); }
        p.waveT -= dt; if (p.waveT <= 0) { p.waveT = 9 + (i * 3.7) % 8; if (d2 < 18 * 18 && !h.walking && !p.c.sit && p.flee <= 0) h.wave(); else if (d2 < 18 * 18) h.smile(3); if (p.role === 'roof' && !fireState.out) h.wave(); }
        if (carBlobs + i < BLOBS - 1 && ((frame + i) & 1) === 0) setBlob(carBlobs + i, g.x, g.y + 0.012, g.z, 0, vis ? 0.36 : 0, vis ? 0.36 : 0);
      }
      // clues: look at one from close by for a moment
      if ((frame & 3) === 0) for (let i = 0; i < 3; i++) { if (clues[i]) continue; const c = CL[i], d = Math.hypot(hl.x - c.x, hl.y - 0.6, hl.z - c.z); if (d < 7 && (ctx.gaze ? ctx.gaze.hit === clueHits[i] || d < 2.6 : d < 4)) { clueLook[i] += dt * 4; if (clueLook[i] > 1) findClue(i); } else clueLook[i] = 0; }
      // solid buildings: slide along walls instead of passing through them
      if (ctx.rig && ctx.rig.position && ctx.getState && ctx.getState() === 'play' && ctx.getWorld && ctx.getWorld() === 'metro') { tp.copy(hl); if (pushOut(tp, hl.x > BANK.x0 - 3 && hl.x < BANK.x1 && hl.z > BANK.z0 && hl.z < BANK.z1 ? 0.45 : 1.3, solids, nrm)) { ctx.rig.position.x += tp.x - hl.x; ctx.rig.position.y += tp.y - hl.y; ctx.rig.position.z += tp.z - hl.z; } }
    };
    // keep the world in step with the mission list, whoever finished the job first
    const goalIs = id => { for (let i = 0; i < goals.length; i++) if (goals[i].id === id) return goals[i].done; return false; }; let moved = false;
    const sync = () => {
      const run = ctx.missions && ctx.missions.run, id = run && run.def && run.def.id; if (vault && (id === 'metro-robbery' || goalIs('robbery'))) vaultGo = true; tramT.alive = tram.state === 'runaway'; tramGrab.alive = tramT.alive;
      if (goalIs('fire') && !fireState.out) { fireState.out = true; for (let i = 0; i < fires.length; i++) { fires[i].alive = false; fires[i].mesh.visible = false; } }
      if (goalIs('tram') && tram.state === 'runaway') { tram.state = 'stopped'; tram.speed = 0; }
      if (goalIs('rooftop') && !moved) { moved = true; let k = 0; for (const p of people) if (p.role === 'roof') { p.h.group.position.set(12.2 + k * 0.9, 0.15, -108 - k * 1.3); p.h.group.rotation.y = -1.2; p.role = 'saved'; p.h.worry(false); p.h.cheer(6); k++; } }
    };
    const groundAt = (x, z, y) => { const a = x - offset.x, b = z - offset.z; if (a > BANK.x0 && a < BANK.x1 && b > BANK.z0 && b < BANK.z1) return offset.y + BANK.floor; if (y !== undefined) { const ly = y - offset.y; for (let i = 0; i < solids.length; i++) { const s = solids[i]; if (s[4] < 0.5 && a > s[0] && a < s[1] && b > s[2] && b < s[3] && ly > s[5] - 1.6) return offset.y + s[5] - 1.0; } } const gx = Math.abs(((a + 50) % 100 + 100) % 100 - 50), gz = Math.abs(((b + 50) % 100 + 100) % 100 - 50); return offset.y + (gx > 9 && gz > 9 ? 0.15 : 0); };
    /* ================================================================ detailed models arrive a moment later and take over */
    let vault = null, vaultK = 0, vaultGo = false, gone = false; const lods = [], vaultSolid = [45.4, 47, -52.4, -47.6, 0, 6.5];
    const stopP = [[11, 0.15, 61, -Math.PI / 2], [-11, 0.15, -53, Math.PI / 2], [11, 0.15, 161, -Math.PI / 2], [-11, 0.15, -153, Math.PI / 2]], mailP = [[10.4, 0.15, 48.6, -Math.PI / 2], [-10.4, 0.15, -41, Math.PI / 2], [10.4, 0.15, -141, -Math.PI / 2], [-10.4, 0.15, 148.6, Math.PI / 2], [-89.6, 0.15, 48.6, -Math.PI / 2], [89.6, 0.15, -51.4, Math.PI / 2]];
    disposers.push(() => { gone = true; });
    dressCity({ U, root, cars, tramG, tramMesh, fields, inst, drop, lampP, signalP, benchP, binP, hydP, stopP, mailP, bank, disposers, lods, alive: () => !gone,
      vault(v) { vault = v; if (vaultGo) { vaultK = 1; v.open(1); } else solids.push(vaultSolid); },
      carReady(c, m) { c.upgrade(m); const u = c.group.userData; u.half = m.half.clone(); u.center = m.center.clone(); c.w = m.half.x; c.l = m.half.z; c.grab.name = 'Empty ' + ({ sedan: 'car', taxi: 'taxi', van: 'van', truck: 'truck' })[m.kind]; if (!c.lifted) setBlob(c.i, c.group.position.x, 0.02, c.group.position.z, c.group.rotation.y, c.w * 1.12, c.l * 1.06); } });

    sync(); update(0.016, 0, W3(0, 14, 128)); void G; void shadowAt; void boomT; void fxFlames;

    return {
      root, update, groundAt, arrival: { pos: W3(0, 13, 128), look: W3(3, 15, -60) },
      raids: [{ center: W3(-1, 5, -50), foes: 5, name: 'The Vault Crew' }, { center: W3(-1, 9, -128), foes: 6, name: 'The Getaway Crew' }, { center: W3(-50, 9, 60), foes: 6, name: 'The Lookouts' }],
      rescues: [W3(-46, 2.4, 60), W3(24, fireY + 2.4, -120), W3(-88, 4, -40)], secrets: [W3(53, 2.4, -52.5), W3(-50, 2.2, -128), W3(88, 6, 88)],
      facts: FACTS.slice(0, 3).map(f => f.text), lesson: 'Strength moves cars. Care decides where they land.',
      miniBoss: { center: W3(-1, 3, -80), name: 'The Safecracker', look: 'A towering robot built from stolen vault doors, with a drill arm and one round brass eye.' },
      plaques: [], signPlaques: plaques, clues: clueHits, findClue, targets, grabbables, gazeTargets, spots, goals, zones, people: figures, tram, tower: ownTower, cars, solids, safeThrow,
      collide(pos, r = 1) { V1.copy(pos).sub(offset); if (!pushOut(V1, r, solids, nrm)) return false; pos.copy(V1).add(offset); return true; },
      dispose() { for (const o of offs) if (typeof o === 'function') o(); for (const p of people) p.h.dispose(); for (const d of disposers) d(); root.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); } }); if (root.parent) root.parent.remove(root); },
    };
  },
};
