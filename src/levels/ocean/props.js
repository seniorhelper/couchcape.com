// Open Ocean props: trawler, production rig, lighthouse island, whales, dolphins, whirlpool engine, containers, life raft.
// Real metres, original designs, merged by material so each thing is a handful of draws.
import * as THREE from 'three';
import { Parts, loft, pbr, detailSet, mulberry, noise3, lerp, sstep, clamp, TAU, V } from './kit.js';
import { getTextureSet } from '../../gfx/textures.js';
import { islandR } from './sea.js';

let M = null;
export function materials() {
  if (M) return M; const plate = detailSet('plate');
  M = {
    paint: pbr({ set: plate, scale: 0.22, rough: 0.75, metal: 0.15, ns: 1, env: 0.9 }),
    steel: pbr({ set: getTextureSet('metal', { variant: 'steel' }), scale: 0.5, rough: 1.2, metal: 0.75, ns: 0.6, amt: 0.6, env: 1 }),
    wood: pbr({ set: getTextureSet('wood', { variant: 'planks' }), scale: 0.42, rough: 1, ns: 1, amt: 0.8 }),
    cloth: pbr({ set: getTextureSet('fabric'), scale: 1.6, rough: 1, ns: 0.7, amt: 0.6, side: THREE.DoubleSide }),
    glass: pbr({ rough: 0.06, metal: 0.4, env: 1.6 }),
    stone: pbr({ set: detailSet('turf'), scale: 0.42, rough: 0.95, ns: 0.55, amt: 0.3 }),
    rock: pbr({ set: detailSet('turf'), scale: 0.13, rough: 1, ns: 1.5, amt: 0.95, fade: 400 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    warm: pbr({ rough: 0.4, emissive: 0xffb45a, emI: 0.9 }),
  };
  return M;
}
export function freeMaterials() { if (M) for (const k in M) M[k].dispose(); M = null; }

/* ---------- 17 m wooden-decked trawler. Origin at the waterline, bow towards -Z ---------- */
export function trawler() {
  const P = new Parts(11), red = 0x7c2a22, blue = 0x1f4d6e, white = 0xd9dad2, wear = { y0: -0.4, y1: 1.4 };
  const L = 17, secs = [], ins = [], n = 22;
  for (let i = 0; i <= n; i++) { const u = i / n, z = lerp(-L / 2, L / 2, u), beam = 2.55 * Math.pow(sstep(0, 0.42, u), 0.62) * (1 - 0.16 * sstep(0.7, 1, u)) + 0.04, sheer = 1.35 + 1.5 * Math.pow(1 - u, 2.4) + 0.25 * u * u, keel = -1.5 + 1.35 * Math.pow(1 - sstep(0, 0.2, u), 2) + 0.35 * sstep(0.8, 1, u), rake = (1 - sstep(0, 0.25, u));
    // section from port rail down round the keel to starboard rail (open top)
    const s = []; for (let j = 0; j <= 16; j++) { const a = (j / 16 - 0.5) * 2, k = Math.abs(a), y = lerp(keel, sheer, Math.pow(k, 1.55)), x = -Math.sign(a) * beam * Math.pow(sstep(0, 0.85, k), 0.75) * (1 - 0.12 * (1 - k)); s.push([x, y, z - rake * (y + 1.2) * 0.42]); } secs.push(s);
    ins.push(s.filter((_, j) => j <= 3 || j >= 13).map(p => [p[0] * 0.95, p[1], p[2] + (i === 0 ? 0.25 : 0)])); }
  const hull = loft(secs, { closed: false }), pos = hull.attributes.position; hull.computeVertexNormals();
  // paint: antifoul red below the waterline, white boot stripe, blue topsides
  const g = hull.toNonIndexed(); g.computeVertexNormals(); const add = (test, color) => { const q = g.attributes.position, nn = hullNormals(g), pp = [], no = [], uv = []; for (let i = 0; i < q.count; i += 3) { const y = (q.getY(i) + q.getY(i + 1) + q.getY(i + 2)) / 3; if (!test(y)) continue; for (let k = 0; k < 3; k++) { pp.push(q.getX(i + k), q.getY(i + k), q.getZ(i + k)); no.push(nn[(i + k) * 3], nn[(i + k) * 3 + 1], nn[(i + k) * 3 + 2]); uv.push(0, 0); } }
    if (!pp.length) return; const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); h.setAttribute('normal', new THREE.Float32BufferAttribute(no, 3)); h.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); P.add('hull', h, color, { ...wear, ao: 0.3 }); };
  add(y => y < 0.1, red); add(y => y >= 0.1 && y < 0.36, white); add(y => y >= 0.36, blue);
  // rubbing strake, bulwark cap
  for (const s of [0, 16]) for (let i = 0; i < n; i++) { P.bar('wood', secs[i][s], secs[i + 1][s], 0.085, 0x8a6a48, 6); const m = s ? 14 : 2; P.bar('steel', secs[i][m], secs[i + 1][m], 0.06, 0x30343a, 6); }
  P.bar('wood', secs[n][0], secs[n][16], 0.09, 0x8a6a48);
  // deck, hatch, wheelhouse
  const dk = []; for (let i = 1; i <= n; i++) { const a = secs[i]; const y = 0.72 + 0.7 * Math.pow(1 - i / n, 2.4); dk.push([[-Math.abs(a[2][0]) * 0.98, y, a[0][2]], [Math.abs(a[2][0]) * 0.98, y, a[0][2]]]); } for (let i = 0; i < dk.length - 1; i++) { const h = new THREE.BufferGeometry(), a = dk[i], b = dk[i + 1]; h.setAttribute('position', new THREE.Float32BufferAttribute([...a[0], ...b[0], ...a[1], ...a[1], ...b[0], ...b[1]], 3)); h.computeVertexNormals(); P.add('wood', h, 0x9b7a55); }
  P.box('paint', 1.9, 0.5, 1.7, 0x5d6468, { p: [0, 1.05, 4.2] }).box('wood', 1.7, 0.08, 1.5, 0x7a5c3d, { p: [0, 1.33, 4.2] });
  P.box('paint', 3.1, 2.3, 3.6, white, { p: [0, 2.05, -0.8] }).box('paint', 3.5, 0.14, 4.2, 0x2d5d7c, { p: [0, 3.27, -0.9] }).box('paint', 3.14, 0.24, 3.64, blue, { p: [0, 1.15, -0.8] });
  for (let i = -1; i <= 1; i++) { P.box('glass', 0.82, 0.72, 0.05, 0x16242c, { p: [i * 0.95, 2.52, -2.63] }); P.box('steel', 0.92, 0.05, 0.07, 0x9aa0a4, { p: [i * 0.95, 2.13, -2.64], bv: 0 }); }
  for (const x of [-1, 1]) for (const z of [-1.7, -0.5]) P.box('glass', 0.05, 0.66, 0.86, 0x16242c, { p: [x * 1.57, 2.52, z] });
  P.box('wood', 0.8, 1.75, 0.07, 0x6b4a30, { p: [0.6, 1.75, 1.03] }).cyl('glass', 0.16, 0.16, 0.04, 0x16242c, { p: [0.6, 2.2, 1.08], r: [Math.PI / 2, 0, 0] });
  // mast, boom, rigging, radar, lights, gantry, winch, net drum
  P.bar('steel', [0, 3.3, -0.2], [0, 7.6, -0.2], 0.09, 0xc9c3b0, 10, { r1: 0.05 }).bar('steel', [0, 4, 0], [0, 6.1, 5.4], 0.06, 0xc9c3b0, 8); for (const e of [[-2.3, 1.7, 3], [2.3, 1.7, 3], [0, 3, -9.3], [0, 6.1, 5.4], [-1.6, 3.3, -2.6], [1.6, 3.3, -2.6]]) P.bar('steel', [0, 7.4, -0.2], e, 0.014, 0x2a2a2a, 4);
  P.box('paint', 1.5, 0.12, 0.16, white, { p: [0, 5.2, -0.45] }).cyl('paint', 0.2, 0.2, 0.18, white, { p: [0, 5.05, -0.45] }).cyl('glow', 0.07, 0.07, 0.14, 0xfff0cc, { p: [0, 7.66, -0.2], ao: 0 }).cyl('glow', 0.07, 0.07, 0.12, 0x35e06c, { p: [1.68, 3.0, -2.3], ao: 0 }).cyl('glow', 0.07, 0.07, 0.12, 0xff4338, { p: [-1.68, 3.0, -2.3], ao: 0 });
  P.bar('paint', [-2, 1, 7.3], [-1.8, 4.3, 7.5], 0.12, 0xc77b2a, 8).bar('paint', [2, 1, 7.3], [1.8, 4.3, 7.5], 0.12, 0xc77b2a, 8).bar('paint', [-1.9, 4.3, 7.5], [1.9, 4.3, 7.5], 0.12, 0xc77b2a, 8);
  P.cyl('steel', 0.5, 0.5, 2.4, 0x5b5f60, { p: [0, 1.55, 6.2], r: [0, 0, Math.PI / 2] }).cyl('cloth', 0.72, 0.72, 1.9, 0x2f6b56, { p: [0, 1.55, 6.2], r: [0, 0, Math.PI / 2], seg: 18 }); for (const x of [-1, 1]) P.cyl('paint', 0.95, 0.95, 0.07, 0xc77b2a, { p: [x * 1.05, 1.55, 6.2], r: [0, 0, Math.PI / 2], seg: 20 });
  const R = mulberry(4); for (let i = 0; i < 7; i++) P.box('paint', 0.62, 0.34, 0.42, [0xb8482f, 0x2f6f9a, 0xc9b23a][i % 3], { p: [-1.45 + (i % 2) * 0.05, 1.0 + (i % 3) * 0.35, 1.7 + (i / 3 | 0) * 0.55], r: [0, R() * 0.2, 0] });
  for (let i = 0; i < 3; i++) P.add('cloth', new THREE.TorusGeometry(0.28 - i * 0.03, 0.05, 6, 16), 0xb9a06a, { p: [1.4, 0.93 + i * 0.08, 2.1], r: [Math.PI / 2, 0, i] });
  for (const x of [-1, 1]) { P.add('cloth', new THREE.TorusGeometry(0.33, 0.085, 8, 20), 0xe2531f, { p: [x * 1.62, 1.75, 0.45], r: [0, Math.PI / 2, 0] }); for (let i = 0; i < 4; i++) P.cyl('cloth', 0.17, 0.17, 0.55, 0x17191b, { p: [x * (2.55 - (i === 3 ? 0.35 : 0)), 0.75, -2 + i * 2.6] }); }
  const mt = materials(), g2 = P.build({ ...mt, hull: hullMat() }, 'trawler'); return g2;
}
let _hull = null; const hullMat = () => (_hull ||= pbr({ set: detailSet('plate'), scale: 0.3, rough: 0.7, metal: 0.1, side: THREE.DoubleSide }));
function hullNormals(g) { // smooth normals for a non-indexed hull, flipped outwards
  const p = g.attributes.position, m = new Map(), out = new Float32Array(p.count * 3), n = g.attributes.normal, key = i => `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i); let a = m.get(k); if (!a) m.set(k, a = [0, 0, 0]); a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); }
  let sign = 0; for (let i = 0; i < p.count; i++) sign += n.getX(i) * Math.sign(p.getX(i)); sign = sign < 0 ? -1 : 1;
  for (let i = 0; i < p.count; i++) { const a = m.get(key(i)), l = sign / (Math.hypot(...a) || 1); out[i * 3] = a[0] * l; out[i * 3 + 1] = a[1] * l; out[i * 3 + 2] = a[2] * l; } return out;
}

/* ---------- production rig: four legs, braces, two decks, derrick, flare boom, cranes, helideck ---------- */
export const RIG = { leg: 17, deck: 21 };
export function oilRig() {
  const P = new Parts(23), yel = 0xc99a2c, gry = 0x7f878a, org = 0xb4572a, w = RIG.leg, wear = { y0: -4, y1: 9 };
  for (const x of [-w, w]) for (const z of [-w, w]) { P.cyl('paint', 2.1, 1.9, 34, yel, { p: [x, 3, z], seg: 20, ...wear, y0: 0, y1: 7 }); for (const y of [5, 12, 18]) P.cyl('paint', 2.4, 2.4, 0.5, 0x6a5a2a, { p: [x, y, z], seg: 20 }); }
  for (const s of [-1, 1]) { for (const [a, b] of [[4, 17], [17, 4]]) { P.bar('paint', [-w, a, s * w], [w, b, s * w], 0.55, yel, 8); P.bar('paint', [s * w, a, -w], [s * w, b, w], 0.55, yel, 8); } P.bar('paint', [-w, 4, s * w], [w, 4, s * w], 0.6, yel, 8).bar('paint', [s * w, 4, -w], [s * w, 4, w], 0.6, yel, 8); }
  P.box('paint', 46, 1.4, 46, gry, { p: [0, 20, 0], bv: 0.2 }).box('paint', 47, 0.5, 47, org, { p: [0, 20.4, 0], bv: 0.1 }); for (let i = -4; i <= 4; i++) P.box('steel', 0.5, 1, 45, 0x4d5456, { p: [i * 5, 18.8, 0] });
  // second deck modules, tanks, accommodation block with windows
  P.box('paint', 17, 9, 13, 0xc9ccc6, { p: [-13, 25.6, 14] }).box('paint', 18, 0.5, 14, org, { p: [-13, 30.3, 14] }); for (let f = 0; f < 3; f++) for (let i = 0; i < 6; i++) { P.box('glass', 1.3, 1, 0.12, 0x15232b, { p: [-19.5 + i * 2.6, 23 + f * 2.8, 7.46] }); P.box('glass', 1.3, 1, 0.12, 0x15232b, { p: [-19.5 + i * 2.6, 23 + f * 2.8, 20.54] }); }
  P.box('paint', 15, 6, 12, 0x5f7480, { p: [13, 24, 14] }).box('paint', 11, 4, 9, 0x8a8f86, { p: [13, 29, 14] }); for (let i = 0; i < 3; i++) { P.cyl('paint', 2.2, 2.2, 8, 0xd8d6cc, { p: [18.5 - i * 5, 25, -16], seg: 24 }); P.add('paint', new THREE.SphereGeometry(2.2, 24, 8, 0, TAU, 0, Math.PI / 2), 0xd8d6cc, { p: [18.5 - i * 5, 29, -16], s: [1, 0.4, 1] }); }
  // pipes
  for (let i = 0; i < 7; i++) { const x = 6 + i * 0.9, c = [0xa8342c, 0xb9b9b4, 0x3a7a58, 0xb9b9b4, 0xc9a13a, 0xb9b9b4, 0x3e5f8c][i]; P.bar('steel', [x, 21.4 + (i % 2) * 0.5, -13], [x, 21.4 + (i % 2) * 0.5, 7], 0.24, c, 8).bar('steel', [x, 21.4 + (i % 2) * 0.5, 7], [x, 27, 7.6], 0.24, c, 8); }
  for (let i = 0; i < 5; i++) P.cyl('steel', 0.5, 0.5, 20, 0x5a4a3a, { p: [-3 + i * 1.5, 10, -3], seg: 10, y0: 0, y1: 8 });
  // derrick
  const D = []; for (let i = 0; i <= 8; i++) { const h = 21 + i * 4.6, r = lerp(5.2, 1.5, i / 8); D.push([[-r, h, -r], [r, h, -r], [r, h, r], [-r, h, r]]); } for (let i = 0; i < 8; i++) for (let k = 0; k < 4; k++) { const a = D[i][k], b = D[i][(k + 1) % 4], c = D[i + 1][k], d = D[i + 1][(k + 1) % 4], q = [-2, 0, -4]; const o = p => [p[0] + q[0], p[1], p[2] + q[2]]; P.bar('paint', o(a), o(c), 0.28, org, 6).bar('paint', o(a), o(b), 0.16, 0xc8c4b6, 5).bar('paint', o(a), o(d), 0.12, 0xc8c4b6, 5).bar('paint', o(b), o(c), 0.12, 0xc8c4b6, 5); }
  P.box('paint', 4, 2, 4, 0x5f666a, { p: [-2, 59, -4] }).bar('steel', [-2, 58, -4], [-2, 26, -4], 0.12, 0x24272a).box('paint', 1.4, 3, 1.4, yel, { p: [-2, 41, -4] });
  // flare boom, crane, helideck, rails
  P.truss('paint', [22, 21, -10], [45, 36, -16], 2, 9, 0.12, 0xb8b4a6).cyl('steel', 0.4, 0.55, 3, 0x33302c, { p: [45.4, 37, -16.1] });
  P.cyl('paint', 1.3, 1.1, 9, yel, { p: [20, 25, 3] }).box('paint', 3.4, 2.6, 3, yel, { p: [20, 30.4, 3] }).box('glass', 2, 1.3, 0.1, 0x15232b, { p: [20, 30.8, 1.45] }).truss('paint', [20, 30, 1.5], [16, 45, -21], 1.3, 10, 0.1, yel).bar('steel', [16, 45, -21], [16, 24, -21], 0.05, 0x1c1c1c, 4).box('steel', 0.7, 1, 0.7, 0xc99a2c, { p: [16, 23.6, -21] });
  P.cyl('paint', 9.5, 9.5, 0.6, 0x46605a, { p: [-20, 33.6, 17], seg: 8 }).add('paint', new THREE.RingGeometry(5.4, 6, 40), 0xe9e4cf, { p: [-20, 33.93, 17], r: [-Math.PI / 2, 0, 0], ao: 0 }).box('paint', 0.6, 0.04, 4.4, 0xe9e4cf, { p: [-21.4, 33.93, 17], bv: 0 }).box('paint', 0.6, 0.04, 4.4, 0xe9e4cf, { p: [-18.6, 33.93, 17], bv: 0 }).box('paint', 2.4, 0.04, 0.6, 0xe9e4cf, { p: [-20, 33.93, 17], bv: 0 }); for (let i = 0; i < 6; i++) P.bar('paint', [-20 + Math.cos(i) * 7, 33, 17 + Math.sin(i) * 7], [-15 + Math.cos(i) * 3, 30, 14 + Math.sin(i) * 3], 0.18, 0xa6a89e);
  P.rail('steel', [[-23, 20.6, -23], [23, 20.6, -23], [23, 20.6, 23], [-23, 20.6, 23], [-23, 20.6, -23]], 1.15, 0.045, 0xd0b030, 2.8);
  P.box('paint', 3, 2.6, 6.5, 0xe0561e, { p: [-25, 21, 2] }).box('paint', 0.6, 2, 8, gry, { p: [-23.4, 20, 2] }); // lifeboat
  for (const [x, z] of [[22.6, 22.6], [-22.6, 22.6], [22.6, -22.6], [-22.6, -22.6]]) P.cyl('glow', 0.22, 0.22, 0.4, 0xff5540, { p: [x, 22.4, z], ao: 0 }); P.cyl('glow', 0.3, 0.3, 0.5, 0xff5540, { p: [-2, 60.4, -4], ao: 0 });
  for (let i = 0; i < 10; i++) P.box('glow', 0.5, 0.14, 0.2, 0xffe2ae, { p: [-20 + i * 4.4, 21.2 + 1.6, 22.9], ao: 0 });
  return P.build(materials(), 'rig');
}

/* ---------- granite island with an old stone lighthouse. Returns {group, lamp, heightAt} ---------- */
export function lighthouseIsland(r) {
  const P = new Parts(31), grid = [], n = 72, rings = 26, H = (x, z) => { const a = Math.atan2(z, x), d = Math.hypot(x, z) / (r * islandR(a)); const base = Math.pow(clamp(1.06 - d), 0.55) * 11.5; const cr = Math.abs(noise3(x * 0.09 + 7, 2, z * 0.09, 5) * 2 - 1), f = noise3(x * 0.32, 5, z * 0.32, 6); const plateau = sstep(0.42, 0.2, d); return d > 1.05 ? -3 * (d - 1.05) * 12 - 0.4 : lerp(base * (0.62 + cr * 0.6) + f * 2 - 1.2, 9.6, plateau); };
  const pos = [0, H(0, 0), 0], idx = [];
  for (let i = 1; i <= rings; i++) for (let j = 0; j < n; j++) { const a = j / n * TAU, d = r * islandR(a) * 1.18 * i / rings, jx = (noise3(i * 3.1, j * 2.7, 1, 8) - 0.5) * 1.1, x = Math.cos(a) * d + jx, z = Math.sin(a) * d + jx; pos.push(x, H(x, z), z); }
  for (let j = 0; j < n; j++) idx.push(0, 1 + (j + 1) % n, 1 + j); for (let i = 0; i < rings - 1; i++) for (let j = 0; j < n; j++) { const a = 1 + i * n + j, b = 1 + i * n + (j + 1) % n; idx.push(a, b, a + n, b, b + n, a + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const Q = g.attributes.position, N = g.attributes.normal, col = new Float32Array(Q.count * 3), c = new THREE.Color(), wet = new THREE.Color(0x1f2320), rk = new THREE.Color(0x7d766b), rk2 = new THREE.Color(0x5a544c), moss = new THREE.Color(0x5e6b36), lich = new THREE.Color(0xa08a45);
  for (let i = 0; i < Q.count; i++) { const x = Q.getX(i), y = Q.getY(i), z = Q.getZ(i), m = noise3(x * 0.2, y * 0.3, z * 0.2, 9), up = N.getY(i); c.copy(rk2).lerp(rk, m); if (m > 0.55 && y > 3) c.lerp(lich, (m - 0.55) * 1.4); c.lerp(moss, sstep(0.72, 0.95, up) * sstep(4.5, 7.5, y) * (0.5 + m * 0.5)); c.lerp(wet, 1 - sstep(0.8, 3.2, y + m)); const ao = 0.6 + 0.4 * sstep(0.2, 0.9, up); col[i * 3] = c.r * ao; col[i * 3 + 1] = c.g * ao; col[i * 3 + 2] = c.b * ao; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); const land = new THREE.Mesh(g, materials().rock); land.name = 'island'; land.userData.matLocked = true;
  // skerries
  const R = mulberry(19); for (let i = 0; i < 9; i++) { const a = R() * TAU, d = r * (1.15 + R() * 0.6), s = 1.5 + R() * 3.5, q = new THREE.IcosahedronGeometry(1, 2), p = q.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), t = 0.7 + noise3(x * 1.6 + i * 5, y * 1.6, z * 1.6, 3) * 0.7; p.setXYZ(k, x * t, y * t, z * t); } q.computeVertexNormals(); P.add('rock', q, 0x4a463f, { p: [Math.cos(a) * d, -0.3, Math.sin(a) * d], s: [s, s * 0.6, s * 0.8], y0: -0.2, y1: 1.4 }); }
  const T = new Parts(33); // the tower is its own piece: the detailed model takes its place when it has loaded
  // tower: tapered granite, two painted bands, gallery, lantern room
  const base = 9.4, rad = h => lerp(4.1, 2.45, Math.pow(h / 26, 0.8)); const prof = (h0, h1) => { const p = []; for (let i = 0; i <= 6; i++) { const h = lerp(h0, h1, i / 6); p.push(new THREE.Vector2(rad(h), base + h)); } return new THREE.LatheGeometry(p, 40); };
  for (const [a, b, k] of [[0, 7, 0xe2ddd0], [7, 13, 0xa23a2c], [13, 20, 0xe2ddd0], [20, 26, 0xa23a2c]]) T.add('stone', prof(a, b), k, { ao: 0.2 });
  T.cyl('stone', 4.7, 4.4, 1.1, 0x8b857a, { p: [0, base + 0.3, 0], seg: 40 }).cyl('stone', 2.6, 3.6, 0.9, 0xd9d3c4, { p: [0, base + 26.2, 0], seg: 40 }).cyl('stone', 3.65, 3.65, 0.25, 0x6d6a64, { p: [0, base + 26.75, 0], seg: 40 });
  const ringP = Array.from({ length: 17 }, (_, i) => [Math.cos(i / 16 * TAU) * 3.45, base + 26.85, Math.sin(i / 16 * TAU) * 3.45]); T.rail('steel', ringP, 1.1, 0.035, 0x1e2224, 1.4);
  T.cyl('steel', 1.9, 1.9, 1, 0x3b4246, { p: [0, base + 27.4, 0], seg: 24 }); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, x = Math.cos(a) * 1.85, z = Math.sin(a) * 1.85; T.bar('steel', [x, base + 27.8, z], [x, base + 30.4, z], 0.05, 0x23282a); } T.cyl('steel', 2.1, 0.5, 1.3, 0x7c2f26, { p: [0, base + 31, 0], seg: 24 }).add('steel', new THREE.SphereGeometry(0.4, 12, 8), 0x7c2f26, { p: [0, base + 31.9, 0] }).bar('steel', [0, base + 32, 0], [0, base + 34, 0], 0.03, 0x222222);
  T.add('glow', new THREE.SphereGeometry(0.55, 16, 12), 0xfff2c8, { p: [0, base + 29, 0], ao: 0, dirt: 0 });
  for (const [h, a] of [[4, 0.4], [10, 2.3], [16, 4.1], [21, 0.9]]) { const q = rad(h) + 0.02; T.box('glass', 0.7, 1.2, 0.2, 0x14202a, { p: [Math.sin(a) * q, base + h, Math.cos(a) * q], r: [0, a, 0] }).box('stone', 1, 0.16, 0.3, 0x8b857a, { p: [Math.sin(a) * (q + 0.02), base + h - 0.7, Math.cos(a) * (q + 0.02)], r: [0, a, 0] }); }
  T.box('wood', 1.3, 2.3, 0.2, 0x3a5a4a, { p: [0, base + 1.9, 4.05] });
  // keeper's cottage, wall, path, bench
  P.box('stone', 6, 3, 4.4, 0xd8d2c2, { p: [-8.2, base + 1.4, 1], bv: 0.05 }); const rs = new THREE.Shape(); rs.moveTo(-2.6, 0); rs.lineTo(2.6, 0); rs.lineTo(0, 2); rs.closePath(); const roof = new THREE.ExtrudeGeometry(rs, { depth: 6.6, bevelEnabled: false }); roof.translate(0, 0, -3.3); P.add('stone', roof, 0x5a3a30, { p: [-8.2, base + 2.85, 1], r: [0, Math.PI / 2, 0], ao: 0.2 }).box('stone', 0.8, 1.8, 0.8, 0x8b5a48, { p: [-10, base + 5, 1] }); for (const x of [-9.8, -6.6]) P.box('glass', 0.9, 1, 0.1, 0x14202a, { p: [x, base + 1.6, 3.23] }); P.box('wood', 0.95, 2, 0.1, 0x7c2f26, { p: [-8.2, base + 1, 3.23] });
  P.box('stone', 3, 0.14, 6, 0x9a9384, { p: [0, base + 0.2, 7] }).box('wood', 2, 0.1, 0.5, 0x7a5c3d, { p: [4.4, base + 0.75, 5] }).box('wood', 0.1, 0.5, 0.5, 0x7a5c3d, { p: [3.6, base + 0.45, 5] }).box('wood', 0.1, 0.5, 0.5, 0x7a5c3d, { p: [5.2, base + 0.45, 5] });
  const g0 = P.build(materials(), 'lighthouse'); g0.add(land); const tower = T.build(materials(), 'lighthouse'); g0.add(tower);
  // the lens throws two soft beams
  const lamp = new THREE.Group(); lamp.position.y = base + 29; const bg = new THREE.CylinderGeometry(6, 0.5, 90, 20, 1, true); bg.rotateZ(-Math.PI / 2); bg.translate(45.5, 0, 0);
  const bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0.12 } }, vertexShader: 'varying float vX; varying vec3 vN, vV; void main(){ vX = position.x / 90.; vec4 m = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }', fragmentShader: 'uniform float uA; varying float vX; varying vec3 vN, vV; void main(){ float e = abs(dot(normalize(vN), normalize(vV))); float a = uA * pow(1. - vX, 1.6) * e * e; gl_FragColor = vec4(vec3(1., .92, .7) * a, 1.); }' });
  for (const k of [0, 1]) { const b = new THREE.Mesh(bg, bm); b.rotation.y = k * Math.PI; lamp.add(b); } lamp.name = 'lamp'; g0.add(lamp);
  return { group: g0, tower, lamp, beam: bm, top: base, heightAt: H };
}

/* ---------- whale (13 m humpback) : one mesh, tail beat and body curl in the vertex shader. Head towards +Z ---------- */
function bendable(mat, freq) {
  mat.userData.U = { uBend: { value: 0 }, uSwim: { value: 0 }, uAmpT: { value: 0.12 } }; const prev = mat.onBeforeCompile, pk = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => { prev.call(mat, sh, r); Object.assign(sh.uniforms, mat.userData.U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBend, uSwim, uAmpT;\n#ifdef USE_INSTANCING\nattribute float aPh;\n#endif')
    .replace('#include <begin_vertex>', `vec3 transformed = position; { float ph = uSwim;\n#ifdef USE_INSTANCING\n ph += aPh;\n#endif\n float z = position.z * ${freq}; float tail = clamp(-z + .15, 0., 1.4); transformed.y += (sin(ph + z * 2.2) * uAmpT * tail * tail - uBend * z * z * .5) / ${freq}; }`); };
  mat.customProgramCacheKey = () => 'bend' + freq + pk; return mat;
}
function finGeo(root, tip, chordR, chordT, thick, sweep) { // simple lifting surface from root to tip, thin across its own span
  const secs = [], n = 7, A = V(...root), B = V(...tip), d = B.clone().sub(A), up = Math.abs(d.y) > Math.abs(d.x), T = up ? V(1, 0, 0) : V(0, 1, 0), flip = d.clone().cross(T).z < 0 ? -1 : 1;
  for (let i = 0; i <= n; i++) { const u = i / n, c = lerp(chordR, chordT, Math.pow(u, 1.3)) * (i === n ? 0.35 : 1), p = A.clone().lerp(B, u); p.z -= sweep * u * u; const t = thick * (1 - u * 0.75), s = [];
    for (let j = 0; j < 12; j++) { const a = flip * j / 12 * TAU, cx = Math.cos(a), sy = Math.sin(a) * t * (0.6 + 0.4 * cx); s.push([p.x + T.x * sy, p.y + T.y * sy, p.z + cx * c * 0.5]); } secs.push(s); }
  return loft(secs);
}
export function whale() {
  const P = new Parts(7), L = 13, secs = [], n = 34, m = 24;
  // outline: u = 0 tail stock, 1 snout. [half width, back height, belly depth, centre y]
  const prof = [[0, 0.10, 0.22, 0.22, 0.25], [0.1, 0.2, 0.34, 0.32, 0.2], [0.25, 0.55, 0.62, 0.6, 0.1], [0.42, 1.12, 0.98, 1.12, 0], [0.6, 1.48, 1.12, 1.5, -0.05], [0.74, 1.5, 1.02, 1.55, -0.08], [0.86, 1.22, 0.72, 1.3, -0.1], [0.94, 0.86, 0.42, 0.9, -0.12], [0.985, 0.45, 0.2, 0.5, -0.16], [1, 0.1, 0.05, 0.12, -0.2]];
  const at = u => { let i = 0; while (i < prof.length - 2 && prof[i + 1][0] < u) i++; const a = prof[i], b = prof[i + 1], t = clamp((u - a[0]) / (b[0] - a[0])), s = t * t * (3 - 2 * t) * 0.5 + t * 0.5; return [1, 2, 3, 4].map(k => lerp(a[k], b[k], s)); };
  for (let i = 0; i <= n; i++) { const u = Math.pow(i / n, 0.92), [hw, up, dn, cy] = at(u), z = lerp(-L * 0.5, L * 0.5, u), s = []; for (let j = 0; j < m; j++) { const a = j / m * TAU, c = Math.cos(a), sn = Math.sin(a), groove = sn < -0.15 && u > 0.5 ? Math.sin(a * 30) * 0.02 * sstep(0.5, 0.65, u) : 0, r = 1 + groove; s.push([-c * hw * Math.pow(Math.abs(c), -0.08) * r, cy + (sn > 0 ? sn * up : sn * dn) * r, z]); } secs.push(s); }
  const body = loft(secs); P.add('w', body, 0x39424a, { ao: 0, dirt: 0.3 });
  for (const x of [-1, 1]) { P.add('w', finGeo([x * 1.25, -0.75, 2.5], [x * 4.6, -1.7, 1.2], 1.15, 0.5, 0.2, 0.9), 0x8d979c, { ao: 0 }); P.add('w', finGeo([x * 0.05, 0.25, -6.3], [x * 2.35, 0.32, -7.0], 1.25, 0.35, 0.13, 0.55), 0x333b42, { ao: 0 }); P.add('w', new THREE.SphereGeometry(0.075, 10, 8), 0x0a0b0c, { p: [x * 1.27, -0.32, 4.75], ao: 0 }); }
  P.add('w', finGeo([0, 0.75, -1.9], [0, 1.45, -2.5], 1.2, 0.3, 0.12, 0.25), 0x343c43, { ao: 0 });
  const R = mulberry(6); for (let i = 0; i < 26; i++) { const u = 0.84 + R() * 0.14, [hw, up, , cy] = at(u), a = 0.25 + R() * 2.6; P.add('w', new THREE.SphereGeometry(0.06 + R() * 0.05, 7, 5), 0x4a545b, { p: [Math.cos(a) * hw * 1.0, cy + Math.sin(a) * up * 1.0, lerp(-L / 2, L / 2, u)], ao: 0 }); }
  const g = P.geo('w'), p = g.attributes.position, c = g.attributes.color, nr = g.attributes.normal; // counter-shading: pale throat and flukes, dark back, groove lines
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i), z = p.getZ(i), k = sstep(-0.35, -0.85, nr.getY(i)) * sstep(-3, 1, z) * (Math.abs(x) < 1.6 ? 1 : 0.4); const nn = noise3(x * 1.3, y * 1.3, z * 0.8, 4), pale = clamp(k * (0.55 + nn * 0.8)); const gr = nr.getY(i) < -0.1 && z > 0.5 ? 0.8 + 0.2 * Math.sin(Math.atan2(y, x) * 30) : 1; c.setXYZ(i, lerp(c.getX(i), 0.52, pale) * gr, lerp(c.getY(i), 0.55, pale) * gr, lerp(c.getZ(i), 0.56, pale) * gr); }
  const mat = bendable(pbr({ set: detailSet('skin'), scale: 0.35, rough: 0.55, env: 1.2, ns: 0.8 }), '.16'); const mesh = new THREE.Mesh(g, mat); mesh.userData.matLocked = true; mesh.name = 'whale'; mesh.userData.U = mat.userData.U; return mesh;
}
export function dolphinPod(count) {
  const P = new Parts(9), L = 2.5, secs = [], n = 24, m = 16, prof = [[0, 0.03, 0.05, 0.05, 0], [0.18, 0.08, 0.12, 0.1, 0], [0.4, 0.22, 0.25, 0.22, 0], [0.6, 0.27, 0.28, 0.27, 0], [0.76, 0.22, 0.23, 0.22, 0], [0.86, 0.14, 0.16, 0.13, -0.01], [0.89, 0.06, 0.05, 0.06, -0.05], [0.98, 0.04, 0.035, 0.035, -0.06], [1, 0.008, 0.008, 0.008, -0.06]];
  const at = u => { let i = 0; while (i < prof.length - 2 && prof[i + 1][0] < u) i++; const a = prof[i], b = prof[i + 1], t = clamp((u - a[0]) / (b[0] - a[0])); return [1, 2, 3, 4].map(k => lerp(a[k], b[k], t * t * (3 - 2 * t))); };
  for (let i = 0; i <= n; i++) { const u = i / n, [hw, up, dn, cy] = at(u), z = lerp(-L / 2, L / 2, u); secs.push(Array.from({ length: m }, (_, j) => { const a = j / m * TAU, s = Math.sin(a); return [-Math.cos(a) * hw, cy + (s > 0 ? s * up : s * dn), z]; })); }
  P.add('w', loft(secs), 0x5a6670, { ao: 0, dirt: 0.15 }); for (const x of [-1, 1]) { P.add('w', finGeo([x * 0.2, -0.13, 0.35], [x * 0.55, -0.36, 0.1], 0.26, 0.08, 0.03, 0.12), 0x4a555e, { ao: 0 }); P.add('w', finGeo([0, 0, -1.2], [x * 0.36, 0, -1.36], 0.25, 0.06, 0.025, 0.08), 0x4a555e, { ao: 0 }); P.add('w', new THREE.SphereGeometry(0.018, 8, 6), 0x0a0b0c, { p: [x * 0.155, 0.0, 0.86], ao: 0 }); }
  P.add('w', finGeo([0, 0.2, 0.0], [0, 0.55, -0.22], 0.42, 0.08, 0.03, 0.1), 0x47525b, { ao: 0 });
  const g = P.geo('w'), p = g.attributes.position, c = g.attributes.color, nr = g.attributes.normal; for (let i = 0; i < p.count; i++) { const k = sstep(-0.05, -0.65, nr.getY(i)) * (Math.abs(p.getX(i)) < 0.28 ? 1 : 0), side = sstep(0.35, 0, Math.abs(nr.getY(i))) * 0.22; c.setXYZ(i, lerp(c.getX(i), 0.62, k + side * (1 - k)), lerp(c.getY(i), 0.64, k + side * (1 - k)), lerp(c.getZ(i), 0.66, k + side * (1 - k))); }
  g.setAttribute('aPh', new THREE.InstancedBufferAttribute(new Float32Array(count).map((_, i) => i * 1.7), 1));
  const mat = bendable(pbr({ rough: 0.24, env: 1.4 }), '.8'), mesh = new THREE.InstancedMesh(g, mat, count); mesh.userData = { matLocked: true, U: mat.userData.U }; mesh.frustumCulled = false; mesh.name = 'dolphins'; return mesh;
}

/* ---------- whirlpool engine: a robot-built impeller tower riding in the funnel ---------- */
export function whirlEngine() {
  const mt = materials(), P = new Parts(41), S = new Parts(42), root = new THREE.Group(); root.name = 'whirl-engine';
  P.cyl('paint', 3.4, 2.6, 10, 0x39444c, { p: [0, 0, 0], seg: 28, y0: -5, y1: 4 }).cyl('paint', 3, 3.6, 1.2, 0xb9812a, { p: [0, 5.2, 0], seg: 28 }).cyl('paint', 3.7, 3.7, 0.5, 0x2a3138, { p: [0, 6, 0], seg: 28 }).cyl('paint', 2.4, 1.2, 3.4, 0x4c5861, { p: [0, 7.9, 0], seg: 28 }).cyl('steel', 0.35, 0.2, 5, 0x8a9094, { p: [0, 12, 0] });
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; P.box('steel', 0.16, 0.16, 0.2, 0x8a9094, { p: [Math.sin(a) * 3.72, 6, Math.cos(a) * 3.72], r: [0, a, 0] }); } for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; P.box('paint', 0.22, 7, 0.4, 0x2c353c, { p: [Math.sin(a) * 3.0, 0.8, Math.cos(a) * 3.0], r: [0.08, a, 0] }); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; P.box('glow', 0.5, 0.18, 0.1, 0xffb04a, { p: [Math.sin(a) * 2.95, 5.35, Math.cos(a) * 2.95], r: [0, a, 0], ao: 0 }); }
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, x = Math.sin(a), z = Math.cos(a); P.bar('paint', [x * 2.6, 3.4, z * 2.6], [x * 9, 4.6, z * 9], 0.5, 0xb9812a, 12).bar('steel', [x * 2.2, 7, z * 2.2], [x * 8.6, 5.2, z * 8.6], 0.16, 0x8a9094).cyl('paint', 1.7, 1.7, 2.6, 0x39444c, { p: [x * 9.6, 4.6, z * 9.6], seg: 20 }).cyl('steel', 1.85, 1.85, 0.25, 0x9aa0a4, { p: [x * 9.6, 5.8, z * 9.6], seg: 20 }).cyl('steel', 1.85, 1.85, 0.25, 0x9aa0a4, { p: [x * 9.6, 3.4, z * 9.6], seg: 20 }); }
  root.add(P.build(mt, 'engine'));
  // impeller blades
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, g = finGeo([2.4, 0, 0], [12, 0.6, 0], 3.4, 2.2, 0.26, 1.6); g.rotateX(0.5); g.rotateY(a); S.add('paint', g, i % 2 ? 0x6d7a82 : 0x8f7330); } S.cyl('paint', 3, 3, 1.4, 0x2a3138, { seg: 28 });
  const spin = S.build(mt, 'impeller'); spin.position.y = -3.4; root.add(spin);
  const cores = [], cg = new THREE.IcosahedronGeometry(1.15, 2); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, m = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: 0x552a12, emissive: 0xff8a2a, emissiveIntensity: 1.6, roughness: 0.3 })); m.position.set(Math.sin(a) * 9.6, 7, Math.cos(a) * 9.6); m.userData.matLocked = true; m.name = 'core'; root.add(m); cores.push(m); }
  return { group: root, spin, cores };
}

/* ---------- freight that broke loose, a life raft, ice, a marker buoy ---------- */
export function containerGeo(color) {
  const P = new Parts(51 + color % 97), L = 6.06, W = 2.44, H = 2.59, prof = [], n = 44; // real corrugation
  const wall = (len, bays) => { const pos = [], nn = bays * 4; const o = [0, 0.045, 0.045, 0]; const pts = []; for (let i = 0; i <= nn; i++) pts.push([-len / 2 + len * i / nn, o[i % 4]]); for (let i = 0; i < nn; i++) { const a = pts[i], b = pts[i + 1], h = H / 2 - 0.12; pos.push(a[0], -h, a[1], b[0], -h, b[1], b[0], h, b[1], a[0], -h, a[1], b[0], h, b[1], a[0], h, a[1]); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; };
  const o = { y0: -1.4, y1: -0.4, ao: 0.2 }; P.add('paint', wall(L - 0.2, 18), color, { p: [0, 0, W / 2 - 0.07], ...o }).add('paint', wall(L - 0.2, 18), color, { p: [0, 0, -W / 2 + 0.07], r: [0, Math.PI, 0], ...o }).add('paint', wall(W - 0.2, 7), color, { p: [-L / 2 + 0.07, 0, 0], r: [0, -Math.PI / 2, 0], ...o });
  P.box('paint', L - 0.1, 0.05, W - 0.1, color, { p: [0, H / 2 - 0.06, 0] }).box('paint', L - 0.1, 0.05, W - 0.1, 0x2e2a26, { p: [0, -H / 2 + 0.06, 0] });
  for (const y of [-1, 1]) { for (const z of [-1, 1]) P.box('paint', L, 0.14, 0.12, color, { p: [0, y * (H / 2 - 0.07), z * (W / 2 - 0.06)] }); for (const x of [-1, 1]) { P.box('paint', 0.12, 0.14, W, color, { p: [x * (L / 2 - 0.06), y * (H / 2 - 0.07), 0] }); for (const z of [-1, 1]) P.box('steel', 0.18, 0.16, 0.18, 0x6b6f70, { p: [x * (L / 2 - 0.08), y * (H / 2 - 0.07), z * (W / 2 - 0.08)] }); } } for (const x of [-1, 1]) for (const z of [-1, 1]) P.box('paint', 0.14, H, 0.14, color, { p: [x * (L / 2 - 0.07), 0, z * (W / 2 - 0.07)] });
  for (const z of [-0.58, 0.58]) { P.box('paint', 0.07, H - 0.3, 1.1, color, { p: [L / 2 - 0.05, 0, z] }); for (const k of [-0.28, 0.28]) P.bar('steel', [L / 2 + 0.03, -1.1, z + k], [L / 2 + 0.03, 1.1, z + k], 0.025, 0xa8acae).box('steel', 0.06, 0.05, 0.3, 0xa8acae, { p: [L / 2 + 0.05, -0.1, z + k + 0.12] }); }
  return P.build(materials(), 'container');
}
export function drum(color) { const P = new Parts(61), pr = [[0, -0.44], [0.29, -0.44], [0.3, -0.42], [0.285, -0.4], [0.285, -0.16], [0.3, -0.145], [0.285, -0.13], [0.285, 0.13], [0.3, 0.145], [0.285, 0.16], [0.285, 0.4], [0.3, 0.42], [0.29, 0.44], [0.27, 0.42], [0, 0.42]].map(p => new THREE.Vector2(...p)); P.add('paint', new THREE.LatheGeometry(pr, 24), color, { s: 1.3 }).cyl('steel', 0.04, 0.04, 0.03, 0x555555, { p: [0.2, 0.56, 0] }); return P.build(materials(), 'drum'); }
export function lifeRaft() {
  const P = new Parts(71), or = 0xd9581c; for (const y of [0.1, 0.42]) P.add('cloth', new THREE.TorusGeometry(1.55, 0.21, 10, 28), y > 0.2 ? or : 0x1d2226, { p: [0, y, 0], r: [Math.PI / 2, 0, 0] }); P.cyl('cloth', 1.5, 1.5, 0.08, 0x2a3036, { p: [0, 0.12, 0], seg: 24 });
  P.add('cloth', new THREE.SphereGeometry(1.62, 24, 8, 0.6, 4.2, 0, 1.45), or, { p: [0, 0.45, 0], s: [1, 0.8, 1] }); P.add('cloth', new THREE.TorusGeometry(1.6, 0.07, 6, 20, Math.PI), 0xe8b23a, { p: [0, 0.45, 0], s: [1, 0.82, 1], r: [0, 1.1, 0] });
  for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; P.box('cloth', 0.16, 0.05, 0.02, 0xd8dcdd, { p: [Math.sin(a) * 1.77, 0.43, Math.cos(a) * 1.77], r: [0, a, 0], bv: 0 }); } return P.build(materials(), 'life-raft');
}
export function pontoon() { // half-built research platform: timber deck on steel floats, tent, mast
  const P = new Parts(73); for (const x of [-2.6, 2.6]) { P.cyl('paint', 0.62, 0.62, 9, 0xb9812a, { p: [x, 0, 0], r: [Math.PI / 2, 0, 0], seg: 18 }); for (const z of [-4.5, 4.5]) P.add('paint', new THREE.SphereGeometry(0.62, 16, 8), 0xb9812a, { p: [x, 0, z], s: [1, 1, 0.5] }); } for (let i = 0; i < 26; i++) P.box('wood', 7, 0.1, 0.32, 0x9a7b57, { p: [0, 0.72, -4.4 + i * 0.352], dirt: 0.5 }); for (const x of [-3, 0, 3]) P.box('steel', 0.16, 0.18, 9, 0x5d6468, { p: [x, 0.58, 0] });
  P.rail('steel', [[-3.4, 0.75, -4.4], [-3.4, 0.75, 4.4], [3.4, 0.75, 4.4], [3.4, 0.75, -4.4]], 1.05, 0.03, 0xd8dcdd, 1.8); P.box('paint', 2.2, 1.3, 1.6, 0xd7dbd6, { p: [1.8, 1.4, 3] }).box('glass', 1.2, 0.6, 0.05, 0x15232b, { p: [1.8, 1.6, 2.18] }).bar('steel', [-2.6, 0.75, 3.6], [-2.6, 5.5, 3.6], 0.05, 0xc8ccce).cyl('paint', 0.3, 0.3, 0.12, 0xe8e8e2, { p: [-2.6, 5.5, 3.6] }).box('paint', 0.9, 0.6, 0.6, 0xd9581c, { p: [-1.6, 1.05, 3.4] }).cyl('glow', 0.09, 0.09, 0.2, 0xffd27a, { p: [-2.6, 5.7, 3.6], ao: 0 });
  return P.build(materials(), 'pontoon');
}
export function floeGeo(seed, r) { const n = 15, R = mulberry(seed), out = Array.from({ length: n }, (_, i) => { const a = i / n * TAU, k = r * (0.78 + R() * 0.36); return [Math.cos(a) * k, Math.sin(a) * k]; }), ring = (y, s) => out.map(([x, z]) => [x * s, y + (noise3(x, y * 3, z, seed) - 0.5) * 0.12, z * s]); const g = loft([ring(-0.7, 0.62), ring(-0.25, 0.95), ring(0.08, 1), ring(0.26, 0.97), ring(0.32, 0.82), ring(0.36, 0.4)]).toNonIndexed(); g.computeVertexNormals(); return g; }
export function iceMaterial() { const m = pbr({ set: getTextureSet('crystal'), scale: 0.35, rough: 0.6, ns: 0.5, amt: 0.35, env: 1.3, color: 0xd9eef6 }); m.emissive.setHex(0x1f6d8c); m.emissiveIntensity = 0.22; return m; }
export function buoy(color = 0xc9b23a) { const P = new Parts(81); P.cyl('paint', 1.05, 1.05, 0.9, color, { p: [0, 0.1, 0], seg: 22, y0: -0.6, y1: 0.4 }).cyl('paint', 0.9, 0.35, 0.4, color, { p: [0, 0.75, 0], seg: 22 }); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.78; P.bar('steel', [Math.cos(a) * 0.62, 0.8, Math.sin(a) * 0.62], [Math.cos(a) * 0.25, 3.1, Math.sin(a) * 0.25], 0.045, 0x8f9698); } for (const y of [1.6, 2.4]) P.add('steel', new THREE.TorusGeometry(0.52 - (y - 1.6) * 0.2, 0.03, 6, 16), 0x8f9698, { p: [0, y, 0], r: [Math.PI / 2, 0, 0] }); P.cyl('glow', 0.13, 0.13, 0.26, 0xffe2a0, { p: [0, 3.25, 0], ao: 0 }); return P.build(materials(), 'buoy'); }

/* ---------- gulls: one draw, flapping in the vertex shader ---------- */
export function gulls(n, home, spread, uTime) {
  const g = new THREE.InstancedBufferGeometry(), pos = [], side = []; const tri = (a, b, c) => { for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); side.push(Math.abs(p[0])); } };
  for (const s of [-1, 1]) { tri([s * 0.05, 0, 0.14], [s * 0.38, 0, 0.18], [s * 0.05, 0, -0.1]); tri([s * 0.38, 0, 0.18], [s * 0.38, 0, 0.02], [s * 0.05, 0, -0.1]); tri([s * 0.38, 0, 0.18], [s * 0.78, 0, -0.06], [s * 0.38, 0, 0.02]); tri([s * 0.055, 0, 0.1], [0, 0.05, 0], [0, 0, 0.32]); tri([s * 0.055, 0, 0.1], [0, 0, -0.34], [0, 0.05, 0]); tri([s * 0.055, 0, 0.1], [0, -0.05, 0], [0, 0, -0.34]); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const a = new Float32Array(n * 4), R = mulberry(5); for (let i = 0; i < n; i++) { a[i * 4] = R() * TAU; a[i * 4 + 1] = spread * (0.35 + R() * 0.65); a[i * 4 + 2] = 5 + R() * 16; a[i * 4 + 3] = 0.7 + R() * 0.6; } g.setAttribute('aG', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime }, vertexShader: `attribute vec4 aG; uniform float uTime; varying float vS; void main(){ float t = aG.x + uTime * 7. / aG.y * aG.w; vec3 c = vec3(cos(t) * aG.y, aG.z + sin(t * 2.3 + aG.x) * 2., sin(t) * aG.y); vec3 f = vec3(-sin(t), 0., cos(t)), r = vec3(cos(t), 0., sin(t)); float fl = sin(uTime * 6.5 * aG.w + aG.x * 9.) * smoothstep(-.2, .5, sin(uTime * .5 + aG.x * 5.)); vec3 p = position * 1.15; float w = abs(p.x); p.y += w * (.12 + fl * .55) - w * w * .28; p.xy = mat2(.93, .36, -.36, .93) * p.xy; vS = mix(.62, 1., step(w, .7)) * (.8 + .2 * fl); gl_Position = projectionMatrix * modelViewMatrix * vec4(c + r * p.x + vec3(0., p.y, 0.) + f * p.z, 1.); }`, fragmentShader: 'varying float vS; void main(){ gl_FragColor = vec4(vec3(.86, .87, .88) * vS, 1.);\n#include <colorspace_fragment>\n}' }));
  m.position.copy(home); m.frustumCulled = false; m.name = 'gulls'; return m;
}
