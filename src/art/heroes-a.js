// CouchCape heroes A: ribbon (Rally), chrona (Chrona), prism (Prisma), verdant (Verdant).
// Built on hero-kit.js. build() -> { group, update(dt, t), cast(), gloveColor, signature(on) }
import * as THREE from 'three';
import {
  TAU, PI, BUILD, MT, KIND, clamp, lerp, sstep, frac, mixHex, shade, v3, hash2, sphG, sboxG, torusG, blob, limb, sweep, curvePts, plate, basis, star5, gridG,
  makeHero, buildBody, addHead, hairCap, lock, sleeve, patch, rope, strap, conform, surfPt, frontPt, backPt, torsoPt, armW, legW, flameMat, cardsMesh,
  stdMat, waveChain, chainWeight, assemble, cape, stdPoses, POSE, HIP, pad, shin, badge, facet, Thick, orientOut,
} from './hero-kit.js';
const { Vector3: V3, Matrix4: M4, Quaternion: Q, Euler: E } = THREE;
const F2 = PI / 2, BK = -PI / 2;

// ================================================================= RALLY: ribbon captain in a varsity-cut suit
function buildRibbon() {
  const NV = 0x141c58, NV2 = 0x0a0f36, RO = 0x2a5cf4, SKY = 0x9cc4ff, WH = 0xf4f8ff, RE = 0xff3a5e, GL = 0x7fdcff, SK = 0xe0a074;
  const H = makeHero({ build: 'm', scale: 1.0, mus: 1.12, sw: 0.196 }), SI = [0.3, 0.55, 0, 0];
  buildBody(H, { glove: WH, palm: 0xb8c8e8, sole: 0x101638, boot: RO, toe: WH, toeMt: MT.enamel, bootMt: [0.4, 0, 0, 2], gloveMt: [0.45, 0, 0, 2], curl: 0.8, pads: { col: RO, mt: MT.enamel } });
  const T = H.bag('suit');
  // bow-knot emblem
  { const lp = (s) => [[0, 0.008], [s * 0.03, 0.036], [s * 0.066, 0.04], [s * 0.078, 0.012], [s * 0.062, -0.014], [s * 0.026, -0.012], [0, -0.008]], tl = (s) => [[s * 0.004, -0.004], [s * 0.02, -0.006], [s * 0.052, -0.066], [s * 0.034, -0.062], [s * 0.024, -0.08]];
    for (const s of [-1, 1]) { badge(H, T, lp(s).map(([x, y]) => [x * 1.15, y * 1.15]), 0, 1.335, 0.012, 0.012, 0.005, RE, MT.enamel); badge(H, T, lp(s).map(([x, y]) => [x * 0.62 + s * 0.022, y * 0.55 + 0.006]), 0, 1.335, 0.023, 0.004, 0.002, 0xa81434, MT.enamel); badge(H, T, tl(s).map(([x, y]) => [x * 1.15, y * 1.15]), 0, 1.335, 0.009, 0.008, 0.003, 0xe02a50, MT.enamel); }
    badge(H, T, [[-0.017, 0.02], [0.017, 0.02], [0.021, 0], [0.017, -0.02], [-0.017, -0.02], [-0.021, 0]], 0, 1.335, 0.026, 0.012, 0.005, WH, MT.enamel); }
  sleeve(H, T, 'torso', 0.962, 1.008, 0.011, WH, { mt: MT.enamel }); sleeve(H, T, 'torso', 0.978, 0.992, 0.0145, RE, { mt: MT.enamel }); badge(H, T, [[-0.034, 0.024], [0.034, 0.024], [0.04, 0], [0.034, -0.024], [-0.034, -0.024], [-0.04, 0]], 0, 0.985, 0.017, 0.01, 0.004, 0xd8e4f4, MT.steel, { w: 'hips' });
  // popped collar, open at the throat
  patch(H, T, 'torso', (s, t) => [lerp(1.475, 1.565 - 0.03 * Math.cos((s - 0.5) * TAU), t), lerp(0.42, TAU - 0.42, s)], (s, t) => 0.01 + 0.05 * t * t, WH, { nu: 14, nv: 3, mt: [0.5, 0, 0, 2] }); patch(H, T, 'torso', (s, t) => [lerp(1.545, 1.562, t) - 0.03 * Math.cos((s - 0.5) * TAU), lerp(0.42, TAU - 0.42, s)], 0.062, RO, { nu: 14, nv: 1, mt: MT.enamel });
  for (const L of ['L', 'R']) {
    pad(H, T, L, 0.05, 0.22, 1.5, 0.016, WH, { mt: [0.45, 0, 0, 2] }); pad(H, T, L, 0.185, 0.225, 1.5, 0.02, RE, { mt: MT.enamel, nv: 1, cut: 0.045 });
    sleeve(H, T, 'arm' + L, 0.72, 0.99, (t) => 0.007 + 0.01 * Math.pow(1 - t, 1.5), RO, { nv: 3, mt: [0.4, 0, 0, 2], dip: (a) => -0.02 * Math.cos(a) }); sleeve(H, T, 'arm' + L, 0.715, 0.745, 0.02, WH, { mt: MT.enamel, dip: (a) => -0.02 * Math.cos(a) });
    for (const [i, u] of [[0, 0.8], [1, 0.88]]) rope(H, T, 'arm' + L, [[u + 0.03, -1.5], [u, 0], [u - 0.02, 1.5]], 0.0085, i ? RE : WH, { mt: MT.enamel, off: 0.011, flat: 0.4, n: 9 });
    sleeve(H, T, 'leg' + L, 0.61, 0.98, (t) => 0.008 + 0.008 * Math.pow(1 - t, 2), RO, { nv: 4, mt: [0.4, 0, 0, 2], dip: (a) => -0.02 * Math.max(0, Math.sin(a)) }); sleeve(H, T, 'leg' + L, 0.605, 0.64, 0.02, WH, { mt: MT.enamel, dip: (a) => -0.02 * Math.max(0, Math.sin(a)) }); shin(H, T, L, 0.66, 0.92, 0.55, 0.018, WH, { mt: MT.enamel });
  }
  { const p = backPt(H, 0, 1.33, 0.016); for (const s of [-1, 1]) T.add(torusG(0.034, 0.013, 7, 16), RE, { p: [p.x + s * 0.04, p.y + 0.008, p.z], s: [1.2, 0.75, 0.6], r: [0, 0, s * 0.45], mt: MT.satin, w: 'chest' }); blob(T, [p.x, p.y, p.z - 0.004], [0.02, 0.022, 0.016], WH, 10, 7, { mt: MT.satin, w: 'chest' }); }
  addHead(H, { male: 1, faceLen: 0.98, jawW: 0.98, chinW: 1.0, chinProj: 1.15, cheekbone: 1.1, noseW: 1.02, mouthW: 1.2, smile: 1.1, open: 0.2, teeth: true, eyeSize: 1.4, eyeOpen: 1.3, skin: SK, blush: 0xe0705a, blushAmt: 0.4, iris: 0x1f58d8, iris2: 0x9ad4ff, browCol: 0x14183a, browTh: 1.35, browArch: 0.8, lip: 0xb8655a, lash: 0x14122a, lashAmt: 0.45, hairRoot: 0x151a48 }, (hb, S) => {
    const hc = (x, y, z) => mixHex(0x12174a, 0x3a72ff, sstep(0.06, 0.17, y)); hairCap(hb, null, hc, { vol: 0.01 });
    for (const [az, el, x, y, z, r] of [[-0.6, 0.64, 0.02, 0.05, -0.03, 0.025], [-0.28, 0.62, 0.04, 0.075, -0.02, 0.028], [0.06, 0.62, 0.055, 0.075, -0.015, 0.029], [0.4, 0.62, 0.06, 0.05, -0.02, 0.026], [0.72, 0.64, 0.045, 0.028, -0.035, 0.023], [-0.9, 0.9, -0.012, 0.055, -0.07, 0.028], [-0.3, 0.98, 0.012, 0.08, -0.07, 0.031], [0.35, 0.98, 0.034, 0.072, -0.07, 0.03], [0.95, 0.9, 0.036, 0.045, -0.065, 0.027], [-1.4, 0.6, -0.022, 0.012, -0.07, 0.025], [1.4, 0.6, 0.022, 0.012, -0.07, 0.025], [-2.1, 0.75, -0.02, 0.028, -0.08, 0.028], [2.1, 0.75, 0.02, 0.028, -0.08, 0.028], [3.14, 0.85, 0, 0.035, -0.09, 0.031], [-2.6, 0.28, -0.012, -0.03, -0.045, 0.025], [2.6, 0.28, 0.012, -0.03, -0.045, 0.025], [3.14, 0.15, 0, -0.04, -0.035, 0.025], [-1.3, 0.2, -0.005, -0.03, -0.025, 0.016], [1.3, 0.2, 0.005, -0.03, -0.025, 0.016]]) lock(hb, S, az, el, [x, y, z], r, hc, { lift: 0.018, by: 0.012, flat: 0.5, pow: 0.7 });
  });
  // two live ribbon streamers from the back knot
  const rm = stdMat({ roughness: 0.36, metalness: 0.05, emissive: 0x401020, emissiveIntensity: 0.3, side: THREE.DoubleSide }), ribs = [new Thick(BUILD.lod ? 20 : 34, 6, rm), new Thick(BUILD.lod ? 18 : 30, 6, rm)];
  ribs[0].setColors((u, c) => mixHex(RE, WH, (c * 0.5 + 0.5) * 0.25 + 0.2 * u)); ribs[1].setColors((u, c) => mixHex(mixHex(RO, SKY, u * 0.6), WH, (c * 0.5 + 0.5) * 0.3));
  const kn = backPt(H, 0, 1.33, 0.03).sub(H.rest.chest), S = { f: 0, k: 0 };
  const path = (s, len) => (u, t, out) => { const f = S.f, l = len * (1 + 0.25 * S.k), w1 = Math.sin(t * 1.3 + u * 5.5 + s), w2 = Math.sin(t * 1.05 + u * 4.2 + s * 2); out.set(kn.x + lerp(s * (0.04 + u * 0.26) + 0.06 * w1 * u, s * (0.04 + u * 0.16) + 0.08 * Math.sin(t * 4.5 + u * 7 + s) * u, f), kn.y + lerp(-u * l * 0.82 + 0.05 * w2 * u, -u * l * 1.3, f), kn.z + lerp(-0.05 - u * 0.24 + 0.08 * w2 * u, -0.08 - u * 0.22 + 0.1 * Math.sin(t * 5 + u * 8 + s * 1.7) * u, f)); };
  const ps = [path(1, 1.0), path(-1, 0.86)], rw = (u) => 0.058 * Math.min(1, u * 6 + 0.25) * (1 - 0.15 * u), rt = () => 0.005, tw = [1, -1].map((s) => (u, t) => s * (0.8 + u * 3.4 + 0.8 * Math.sin(t * 1.4 + u * 4)));
  for (const r of ribs) { r.mesh.userData.mat = 'cloth'; H.bones.chest.add(r.mesh); }
  stdPoses(H, {
    idle: { hips: [0.014, -0.012, 0], hipsR: [0, 0.06, -0.035], spine: [-0.03, 0, 0.02], chest: [-0.05, -0.08, 0.03], head: [-0.02, 0.1, -0.04], handL: HIP(1, 0.222), handR: { t: [-0.34, 1.0, 0.1], pole: [-0.9, 1.1, -0.6], rot: [0, 0, 0.1] }, footL: { t: [0.17, 0.088, 0.03], rot: [0, 0.3, 0] }, footR: { t: [-0.15, 0.088, -0.02], rot: [0, -0.22, 0] } },
    sig: { hips: [0, -0.02, 0], chest: [-0.1, 0.25, 0], head: [-0.05, -0.28, 0], handR: { t: [-0.36, 1.92, 0.1], pole: [-1, 1.5, -0.3], rot: [0, 0, 0] }, handL: HIP(1, 0.222), footL: { t: [0.19, 0.088, 0.08], rot: [0, 0.3, 0] }, footR: { t: [-0.17, 0.088, -0.07], rot: [0, -0.3, 0] } },
    fly: POSE.fist(0.07), cast: POSE.punch(), castFly: POSE.cfPunch(),
  });
  return assemble(H, {
    id: 'ribbon', gloveColor: RO, glowBase: 0.9, sheen: 0x7fa4ff, sheenAmt: 0.24,
    paint(P) {
      P.base('TAL', NV, { c2: NV2, r: 0.56 });
      // white yoke over royal chevrons
      P.fill('F', [[0, 1.55], [0.3, 1.55], [0.3, 1.36], [0.14, 1.36], [0, 1.24]], { c: WH, c2: 0xccdcf8, r: 0.6, h: 8, edge: true, st: 0x7a94d0 }); P.fill('B', [[0, 1.55], [0.3, 1.55], [0.3, 1.38], [0.12, 1.36], [0, 1.26]], { c: WH, c2: 0xccdcf8, r: 0.6, h: 8, edge: true, st: 0x7a94d0 });
      for (const [i, y] of [[0, 1.2], [1, 1.155], [2, 1.11]]) for (const ch of ['F', 'B']) P.line(ch, [[0, y], [0.09, y + 0.085], [0.17, y + 0.12]], 0.02 - i * 0.004, { c: i === 1 ? SKY : RO, r: 0.45, h: 10, edge: true });
      P.fill('F', [[0.1, 1.13], [0.2, 1.24], [0.3, 1.24], [0.3, 0.97], [0.085, 0.97]], { c: NV2, r: 0.68, h: -6, edge: true });
      P.tailor({ st: 0x5a78d8, dark: 0x00041c });
      P.band('A', 0, 0.16, { c: WH, r: 0.6, h: 0 }); P.fill('L', [[0.04, 0.62], [0.04, -0.62], [0.45, -0.34], [0.62, -0.3], [0.62, 0.3], [0.45, 0.34]], { c: RO, r: 0.5, h: 6, edge: true, st: SKY }); P.line('L', [[0.05, 0], [0.62, 0]], 0.012, { c: WH, r: 0.45, h: 12 });
      P.fill('A', [[0.2, 0.5], [0.2, -0.5], [0.72, -0.28], [0.72, 0.28]], { c: RO, r: 0.5, h: 6, edge: true, st: SKY }); P.line('A', [[0.2, 0], [0.72, 0]], 0.01, { c: GL, e: 0.8, r: 0.4, h: 12 });
      P.neckSkin(H.F, 1.5);
    },
    update(dt, t, s, k) { S.f = s.fly; S.k = k + s.sig * 0.5; for (let i = 0; i < 2; i++) ribs[i].update(ps[i], rw, rt, tw[i], t + i * 1.7); },
  });
}

// ================================================================= CHRONA: clockwork duchess
function buildChrona() {
  const IV = 0xf6eedc, IV2 = 0xd8c8a4, TE = 0x0f4a52, TE2 = 0x062a32, GO = 0xffb82e, GO2 = 0xffdf8a, CU = 0xc8682e, GL = 0xffc85a, SK = 0x7a452a;
  const H = makeHero({ build: 'f', scale: 1.03, sw: 0.172, hw: 0.09 });
  buildBody(H, { glove: IV, palm: 0xa8863a, sole: 0x241508, boot: IV, toe: GO, toeMt: MT.gold, bootMt: [0.42, 0, 0, 2], gloveMt: [0.5, 0, 0, 2], curl: 0.4, bootW: 0.92, soleH: 0.03, pads: { col: GO, mt: MT.gold } });
  const T = H.bag('suit'), J = H.J;
  const gear = (R, r, n) => { const p = []; for (let i = 0; i < n; i++) for (const [q, rr] of [[0, r], [0.22, R], [0.5, R], [0.72, r]]) { const a = (i + q) / n * TAU; p.push([Math.sin(a) * rr, Math.cos(a) * rr]); } return p; };
  // corset boning + working watch at the heart
  badge(H, T, gear(0.074, 0.062, 12), 0, 1.315, 0.006, 0.009, 0.002, GO, MT.gold); { const d = Array.from({ length: 20 }, (_, i) => [Math.sin(i / 20 * TAU) * 0.05, Math.cos(i / 20 * TAU) * 0.05]); badge(H, T, d, 0, 1.315, 0.015, 0.005, 0.002, IV, MT.enamel); }
  const wc = frontPt(H, 0, 1.315, 0.032); H.addBone('watch', 'chest', wc.clone()); T.add(sboxG(0.006, 0.04, 0.004, 4, 5), 0x3a1c08, { p: [wc.x, wc.y + 0.017, wc.z], w: 'watch', mt: MT.dark }); blob(T, [wc.x, wc.y, wc.z + 0.002], [0.007, 0.007, 0.005], GO, 8, 5, { mt: MT.gold, w: 'watch' }); for (let i = 0; i < 4; i++) { const a = i * F2; T.add(sboxG(0.005, 0.01, 0.003, 4, 4), 0x3a1c08, { p: [wc.x + Math.sin(a) * 0.039, wc.y + Math.cos(a) * 0.039, wc.z - 0.006], r: [0, 0, -a], w: 'chest' }); }
  sleeve(H, T, 'torso', 1.0, 1.05, 0.011, 0x5a2f18, { mt: MT.leather, nv: 2 }); for (const y of [1.0, 1.045]) sleeve(H, T, 'torso', y, y + 0.009, 0.015, GO, { mt: MT.gold }); badge(H, T, gear(0.032, 0.026, 8), 0, 1.026, 0.016, 0.01, 0, GO2, MT.gold); badge(H, T, gear(0.017, 0.013, 6), 0.046, 1.012, 0.016, 0.008, 0, CU, MT.brass);
  // tall sculpted collar
  patch(H, T, 'torso', (s, t) => [lerp(1.47, 1.6 - 0.045 * Math.cos((s - 0.5) * TAU), t), lerp(0.55, TAU - 0.55, s)], (s, t) => 0.008 + 0.085 * t * t, IV, { nu: 14, nv: 4, mt: MT.satin }); rope(H, T, 'torso', Array.from({ length: 15 }, (_, i) => { const s = i / 14; return [1.6 - 0.045 * Math.cos((s - 0.5) * TAU), lerp(0.55, TAU - 0.55, s)]; }), 0.0055, GO, { mt: MT.gold, off: 0.093, n: 26 });
  for (const L of ['L', 'R']) { const s = L === 'L' ? 1 : -1, sp = J['arm' + L], w = () => [['arm' + L, 0.75], ['clav' + L, 0.25]];
    for (const [r, dy, c, m] of [[0.096, 0.03, IV, MT.enamel], [0.088, 0.0, GO, MT.gold], [0.08, -0.028, IV2, MT.enamel]]) T.add(new THREE.SphereGeometry(r, 14, 4, 0, TAU, 0, 1.3), c, { p: [sp.x + s * 0.008, sp.y + dy - 0.01, sp.z], s: [1.12, 0.62, 1.05], r: [0, 0, -s * 0.5], mt: m, w });
    T.add(plate(gear(0.04, 0.032, 8), 0.01, 0), GO2, { p: [sp.x + s * 0.075, sp.y + 0.06, sp.z], r: [-F2, s * 0.55, 0], mt: MT.gold, w });
    sleeve(H, T, 'arm' + L, 0.64, 0.99, (t) => 0.008 + 0.02 * Math.pow(1 - t, 2), TE, { nv: 3, mt: [0.42, 0, 0, 2], dip: (a) => -0.03 * Math.cos(a) }); for (const u of [0.635, 0.8, 0.955]) sleeve(H, T, 'arm' + L, u, u + 0.022, 0.012 + 0.02 * Math.pow((0.99 - u) / 0.35, 2), GO, { mt: MT.gold, dip: u < 0.7 ? (a) => -0.03 * Math.cos(a) : undefined });
    sleeve(H, T, 'leg' + L, 0.4, 0.98, (t) => 0.007 + 0.012 * Math.pow(1 - t, 3), IV, { nv: 5, mt: [0.42, 0, 0, 2], dip: (a) => -0.03 * Math.max(0, Math.sin(a)) }); sleeve(H, T, 'leg' + L, 0.392, 0.416, 0.02, GO, { mt: MT.gold, dip: (a) => -0.03 * Math.max(0, Math.sin(a)) });
    for (let i = 0; i < 5; i++) { const p = surfPt(H, 'leg' + L, 0.56 + i * 0.075, 0.35, 0.014); blob(T, [p.x, p.y, p.z], [0.0085, 0.0085, 0.0085], GO, 7, 5, { mt: MT.gold, w: 'shin' + L }); }
  }
  // split coat tails
  for (const s of [1, -1]) cape(H, { key: 'tail' + (s > 0 ? 'L' : 'R'), parent: 'hips', x: s * 0.078, xb: s * 0.1, top: 1.02, bot: 0.24, wTop: 0.095, wBot: 0.15, z0: -0.128, zb: -0.24, bones: 4, cols: 8, rows: 8, wrap: 0.03, folds: 0.7, hem: (u) => 0.1 * (s > 0 ? u : 1 - u), outer: (u, v) => (u < 0.1 || u > 0.9 || v > 0.92 ? GO : mixHex(IV, IV2, v * 0.6)), inner: (u, v) => mixHex(TE, TE2, v), mtf: (u, v) => (u < 0.1 || u > 0.9 || v > 0.92 ? [0.4, 0.6, 0, 1] : [0.5, 0, 0, 1]) });
  // great clock ring behind the shoulders: rim, numerals, two hands on their own bones
  const RC = 0.3, rp = backPt(H, 0, 1.42, 0.14), nb = 'ring'; H.addBone(nb, 'chest', rp.clone()); H.addBone('hMin', nb, rp.clone()); H.addBone('hHr', nb, rp.clone());
  const at = (x, y, z = 0) => [rp.x + x, rp.y + y, rp.z + z]; T.add(torusG(RC, 0.012, 6, BUILD.lod ? 24 : 40), GO, { p: at(0, 0), mt: MT.gold, w: nb }); T.add(torusG(RC * 0.8, 0.005, 4, BUILD.lod ? 20 : 32), CU, { p: at(0, 0), mt: MT.brass, w: nb });
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, b = i % 3 === 0; T.add(new THREE.BoxGeometry(b ? 0.016 : 0.008, b ? 0.056 : 0.036, 0.009), b ? IV : GO2, { p: at(Math.sin(a) * RC * 0.9, Math.cos(a) * RC * 0.9), r: [0, 0, -a], mt: b ? [0.3, 0, 0.7, 0] : MT.gold, w: nb }); T.add(facet(0.014), GO2, { p: at(Math.sin(a + 0.26) * RC * 1.08, Math.cos(a + 0.26) * RC * 1.08), s: [0.8, 1.7, 0.5], r: [0, 0, -a - 0.26], flat: true, mt: MT.gold, w: nb }); }
  T.add(plate([[-0.007, -0.05], [0.007, -0.05], [0.004, 0.2], [0, 0.235], [-0.004, 0.2]], 0.006, 0.001), GL, { p: at(0, 0, -0.012), mt: [0.3, 0.3, 1.1, 0], w: 'hMin' }); T.add(plate([[-0.01, -0.03], [0.01, -0.03], [0.008, 0.1], [0.018, 0.12], [0, 0.16], [-0.018, 0.12], [-0.008, 0.1]], 0.006, 0.001), GO2, { p: at(0, 0, -0.02), mt: MT.gold, w: 'hHr' }); T.add(plate(gear(0.045, 0.036, 8), 0.012, 0), GO, { p: at(0, 0), mt: MT.gold, w: nb });
  addHead(H, { male: 0, faceLen: 1.0, jawW: 0.9, chinW: 0.84, cheekbone: 1.35, brow: 0.6, noseW: 1.1, noseLen: 0.98, noseBridge: 0.4, lipFull: 1.45, mouthW: 1.02, smile: 0.55, eyeSize: 1.4, eyeOpen: 1.2, eyeTilt: 1.0, earSize: 0.85, skin: SK, blush: 0xc0503a, blushAmt: 0.35, iris: 0x9a5a14, iris2: 0xffc85a, browCol: 0xd8d0c0, browTh: 0.9, browArch: 1.2, lip: 0x8e3040, lash: 0x100806, lashAmt: 1.2, hairRoot: 0xa8a098 }, (hb, S) => {
    const hc = (x, y, z) => mixHex(0xaaa294, 0xffffff, sstep(-0.04, 0.12, y)); hairCap(hb, null, hc, { vol: 0.007, rn: 15 });
    // swept silver crest
    for (const [az, el, x, y, z, r] of [[-0.5, 0.66, 0.025, 0.07, -0.035, 0.026], [-0.15, 0.64, 0.035, 0.1, -0.03, 0.03], [0.22, 0.64, 0.045, 0.09, -0.035, 0.029], [0.55, 0.68, 0.045, 0.055, -0.04, 0.025], [-0.6, 1.0, 0.01, 0.075, -0.08, 0.03], [0, 1.02, 0.02, 0.095, -0.09, 0.034], [0.6, 1.0, 0.03, 0.07, -0.08, 0.03], [-1.2, 1.1, -0.005, 0.045, -0.095, 0.028], [1.2, 1.1, 0.012, 0.045, -0.095, 0.028], [3.14, 1.1, 0.005, 0.04, -0.09, 0.032]]) lock(hb, S, az, el, [x, y, z], r, hc, { lift: 0.022, by: 0.022, flat: 0.55, pow: 0.6 });
    for (const s of [-1, 1]) { const e = S(s * 1.5, -0.12, 0.012); hb.add(plate(gear(0.014, 0.011, 6), 0.003, 0), GO, { p: [e.x, e.y - 0.028, e.z], r: [0, s * 1.1, 0], mt: MT.gold }); hb.add(facet(0.007), GL, { p: [e.x, e.y - 0.05, e.z], s: [0.7, 1.5, 0.7], flat: true, mt: MT.crystal }); }
    { const c = S(0.95, 0.42, 0.012), n = c.clone().normalize(); hb.add(plate(gear(0.022, 0.017, 8), 0.005, 0), GO, { m: new M4().compose(c, new Q().setFromUnitVectors(v3(0, 0, 1), n), v3(1, 1, 1)), mt: MT.gold }); }
  });
  stdPoses(H, {
    idle: { hips: [-0.014, -0.01, 0], hipsR: [0, -0.1, 0.05], spine: [0.02, 0, -0.03], chest: [-0.05, 0.1, -0.04], head: [0.0, -0.15, 0.06], handL: { t: [0.29, 1.2, 0.24], pole: [0.8, 0.8, -0.6], rot: [0, 0, 2.3] }, handR: HIP(-1, 0.2, 1.0), footL: { t: [0.1, 0.088, 0.08], rot: [0, 0.35, 0] }, footR: { t: [-0.09, 0.088, -0.02], rot: [0, -0.1, 0] } },
    sig: { chest: [-0.08, 0, 0], head: [-0.05, 0, 0], handL: { t: [0.44, 1.62, 0.08], pole: [0.9, 1.2, -0.4], rot: [0, 0, -0.6] }, handR: { t: [-0.44, 1.62, 0.08], pole: [-0.9, 1.2, -0.4], rot: [0, 0, 0.6] }, footL: { t: [0.07, 0.088, 0.09], rot: [0, 0.3, 0] }, footR: { t: [-0.08, 0.088, -0.04], rot: [0, -0.3, 0] } },
    fly: POSE.swept(0.27), cast: POSE.push(0.1), castFly: POSE.cfBoth(),
  });
  let sp = 0;
  return assemble(H, {
    id: 'chrona', gloveColor: GO, glowBase: 0.9, sheen: 0xffe0a0, sheenAmt: 0.2,
    paint(P) {
      P.base('TAL', TE, { c2: TE2, r: 0.5 });
      P.fill('F', [[0, 1.55], [0.3, 1.55], [0.3, 1.36], [0.13, 1.38], [0.105, 1.26], [0.075, 1.12], [0.085, 1.0], [0, 1.0]], { c: IV, c2: IV2, r: 0.55, h: 8, edge: true, st: 0xb8862e }); P.fill('B', [[0, 1.55], [0.3, 1.55], [0.3, 1.37], [0.1, 1.33], [0.045, 1.14], [0.06, 1.0], [0, 1.0]], { c: IV, c2: IV2, r: 0.55, h: 8, edge: true, st: 0xb8862e });
      for (const x of [0.03, 0.058]) P.line('F', [[x + 0.012, 1.22], [x, 1.12], [x + 0.008, 1.05]], 0.0045, { c: GO, r: 0.3, m: 0.95, round: true, sm: true });
      for (let i = 0; i < 4; i++) for (const s of [1, -1]) P.line('B', [[-0.028 * s, 1.3 - i * 0.06], [0.028 * s, 1.265 - i * 0.06]], 0.0045, { c: 0x5a2f18, r: 0.6, round: true, sym: false });
      P.tailor({ st: 0xd8a040, dark: 0x001014, a: 0.8 });
      // brocade: small gears woven into the teal
      const gr = (ch, x, y, r, sx) => { const p = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * TAU, q = r * (i % 2 ? 1.18 : 0.92); p.push([x + Math.cos(a) * q * sx[0], y + Math.sin(a) * q * sx[1]]); } P.line(ch, p, 0.0022, { c: 0xc89030, r: 0.35, m: 0.9, h: 8 }); };
      for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) gr('L', 0.09 + i * 0.058, -2.9 + j * 0.7 + (i % 2) * 0.35, 0.011, [1.3, 12]); for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) gr('A', 0.27 + i * 0.075, -2.9 + j * 0.9 + (i % 2) * 0.45, 0.01, [2.0, 17]);
      P.band('L', 0.42, 1.01, { c: IV, r: 0.45, h: 0 }); P.fill('T', [[-3.2, 1.6], [3.2, 1.6], [3.2, 1.515], [-3.2, 1.515]], { c: SK, r: 0.52, m: 0.1, h: 0, sym: false }); P.line('T', [[-3.2, 1.51], [3.2, 1.51]], 0.008, { c: GO, r: 0.3, m: 0.95, round: true, sym: false });
    },
    face(P) { for (const s of [1, -1]) P.line('H', [[s * 0.028, -0.024], [s * 0.044, -0.026], [s * 0.058, -0.018]], 0.0018, { c: GO, r: 0.3, m: 0.9, sm: true }); P.line('H', [[0, -0.092], [0, -0.108]], 0.002, { c: GO, r: 0.3, m: 0.9 }); },
    overlay(t, dt, st) { for (const k of ['tailL', 'tailR']) waveChain(H, k, t, { pitch: 0.06 + 0.12 * st.fly + 0.1 * st.air, pitchFall: 0.12, amp: 0.05 + 0.12 * st.fly, speed: 2 + 4 * st.fly, lag: 0.9, side: 0.03 + 0.05 * st.fly, ph: k === 'tailL' ? 0 : 1.7 }); },
    update(dt, t, st, k) { sp += dt * (0.4 + 4 * k + 2 * st.sig); const B = H.bones; B.ring.rotation.set(0.1 - 0.2 * st.fly, 0, 0.05 * Math.sin(t * 0.6)); B.ring.scale.setScalar(1 + 0.25 * k + 0.12 * st.sig); B.hMin.rotation.z = -sp * 1.6; B.hHr.rotation.z = -sp * 0.13 + 2.2; B.watch.rotation.z = -Math.floor(t * 2) / 60 * TAU * 5; },
  });
}

// ================================================================= PRISMA: living light in cut crystal
const SPEC = [0xff3d8a, 0xff8a2a, 0xffe03a, 0x3df08a, 0x2ab8ff, 0x8a5cff];
function buildPrism() {
  const IN = 0x2a1c80, IN2 = 0x120a48, LI = 0xb48aff, LI2 = 0xe8dcff, GO = 0xffc24a, CY = 0x7ff0ff, SK = 0xe8b48c;
  const H = makeHero({ build: 'f', scale: 1.0, sw: 0.17, hw: 0.089 }), CR = MT.crystal;
  buildBody(H, { glove: LI, palm: 0x6a4ac8, sole: 0x1a1040, boot: LI2, toe: GO, toeMt: MT.gold, bootMt: [0.28, 0.3, 0, 0], gloveMt: [0.3, 0.25, 0, 0], curl: 0.35, bootW: 0.9 });
  const T = H.bag('suit'), J = H.J, up = v3(0, 1, 0), gem = (p, d, len, r, c, w, fl = 0.6) => T.add(facet(1), (x, y, z) => mixHex(c, 0xffffff, 0.22 * hash2(x * 31, y * 37)), { m: new M4().compose(p.clone().addScaledVector(d, len * 0.3), new Q().setFromUnitVectors(up, d), v3(r, len * 0.5, r * fl)), flat: true, mt: CR, w });
  // prism emblem: a triangle that throws a rainbow across the suit
  { const t = [[0, 0.062], [0.058, -0.04], [-0.058, -0.04]]; badge(H, T, t.map(([x, y]) => [x * 1.12, y * 1.12]), 0, 1.31, 0.008, 0.01, 0.005, GO, MT.gold); const c = frontPt(H, 0, 1.305, 0.024); T.add(new THREE.TetrahedronGeometry(1, 0), (x, y, z) => mixHex(CY, LI2, hash2(x * 50, y * 50)), { m: new M4().compose(c, new Q().setFromEuler(new E(0.6155, 0.7854, 0, 'XYZ')), v3(0.052, 0.052, 0.052)).premultiply(new M4()), flat: true, mt: CR, w: 'chest' }); }
  sleeve(H, T, 'torso', 0.975, 1.006, 0.009, GO, { mt: MT.gold }); gem(frontPt(H, 0, 0.975, 0.016), up, 0.07, 0.024, CY, 'hips'); sleeve(H, T, 'torso', 1.5, 1.532, 0.008, GO, { mt: MT.gold });
  // crystal skirt petals
  for (let i = 0; i < 9; i++) { const a = lerp(0.75, TAU - 0.75, i / 8), p = torsoPt(H, 0.975, a, 0.016), d = v3(Math.sin(a) * 0.42, -1, Math.cos(a) * 0.42).normalize(), s = Math.sin(a) > 0 ? 'L' : 'R'; gem(p, d, 0.2 + 0.05 * (i % 2), 0.04, SPEC[i % 6], (x, y) => [['hips', 0.75], ['thigh' + s, 0.25]], 0.28); }
  for (const L of ['L', 'R']) { const s = L === 'L' ? 1 : -1, w = () => [['arm' + L, 0.75], ['clav' + L, 0.25]], P0 = (u, a, o) => surfPt(H, 'arm' + L, u, a, o);
    for (const [u, a, len, r, dx, dy, dz, c] of [[0.05, 0.1, 0.2, 0.045, 0.7, 0.8, 0, 0], [0.08, 0.8, 0.13, 0.034, 0.8, 0.45, 0.55, 5], [0.08, -0.8, 0.14, 0.034, 0.8, 0.5, -0.5, 4], [0.14, 0, 0.12, 0.034, 1, 0.15, 0.1, 5]]) gem(P0(u, a, 0.004), v3(s * dx, dy, dz).normalize(), len, r, c ? SPEC[c] : LI2, w, 0.75);
    sleeve(H, T, 'arm' + L, 0.72, 0.99, (t) => 0.006 + 0.012 * t, LI, { nu: 6, nv: 2, mt: [0.2, 0.35, 0, 3], dip: (a) => -0.03 * Math.cos(a) }); sleeve(H, T, 'arm' + L, 0.712, 0.735, 0.012, GO, { mt: MT.gold, dip: (a) => -0.03 * Math.cos(a) }); gem(P0(0.84, 0, 0.012), v3(s * 0.2, 1, 0).normalize(), 0.09, 0.02, CY, 'fore' + L);
    sleeve(H, T, 'leg' + L, 0.6, 0.98, (t) => 0.006 + 0.01 * Math.pow(1 - t, 2), LI2, { nv: 3, mt: [0.28, 0.3, 0, 0], dip: (a) => -0.05 * Math.max(0, Math.sin(a)) }); sleeve(H, T, 'leg' + L, 0.592, 0.612, 0.019, GO, { mt: MT.gold, dip: (a) => -0.05 * Math.max(0, Math.sin(a)) }); gem(surfPt(H, 'leg' + L, 0.545, F2, 0.012), v3(0, 1, 0.12).normalize(), 0.12, 0.03, SPEC[4], 'shin' + L);
    for (const [i, u] of [[0, 0.68], [1, 0.76], [2, 0.84]]) gem(surfPt(H, 'leg' + L, u, F2, 0.01), v3(0, 1, 0.1).normalize(), 0.05, 0.014, SPEC[i * 2], 'shin' + L);
  }
  // halo fan of prisms on one bone
  const fp = backPt(H, 0, 1.36, 0.1); H.addBone('fan', 'chest', fp.clone()); for (let i = 0; i < 9; i++) { const a = lerp(-1.75, 1.75, i / 8), d = v3(Math.sin(a), Math.cos(a), 0), len = 0.42 - Math.abs(a) * 0.09; gem(fp.clone().addScaledVector(d, 0.12), d, len, 0.036, SPEC[Math.min(5, Math.floor(i / 9 * 6))], 'fan', 0.5); } T.add(torusG(0.1, 0.01, 6, 24), GO, { p: [fp.x, fp.y, fp.z], mt: MT.gold, w: 'fan' }); gem(fp, up, 0.12, 0.05, CY, 'fan', 0.7);
  const tp = [v3(0, 1.79, -0.08), v3(0, 1.815, -0.19), v3(0, 1.62, -0.26), v3(0, 1.38, -0.26), v3(0, 1.14, -0.22)]; H.addChain('hair', 'head', tp);
  addHead(H, { male: 0, faceLen: 0.97, jawW: 0.88, chinW: 0.8, cheekbone: 1.15, cheek: 0.4, brow: 0.55, noseW: 0.88, noseLen: 0.88, noseProj: 0.95, noseBridge: 0.3, lipFull: 1.25, mouthW: 1.0, smile: 0.95, eyeSize: 1.52, eyeOpen: 1.32, eyeTilt: 0.9, earSize: 0.85, skin: SK, blush: 0xf07a8a, blushAmt: 0.5, iris: 0x6a30e0, iris2: 0xe0a8ff, irisGlow: 0.25, browCol: 0x3a1c78, browTh: 0.8, browArch: 1.0, lip: 0xd8587e, lash: 0x1a0e38, lashAmt: 1.3, hairRoot: 0x4a24b0 }, (hb, S) => {
    const hc = (x, y, z) => mixHex(0x4a1eb8, 0xa87aff, sstep(-0.04, 0.12, y)); hairCap(hb, null, hc, { vol: 0.009 });
    for (const [az, x, y, z, r] of [[-0.75, -0.03, -0.062, 0.012, 0.024], [-0.45, -0.042, -0.05, 0.02, 0.026], [-0.12, -0.05, -0.034, 0.022, 0.027], [0.22, -0.045, -0.018, 0.022, 0.025], [0.5, 0.034, -0.05, 0.012, 0.022]]) lock(hb, S, az, 0.74, [x, y, z], r, hc, { lift: 0.016, by: 0.01, flat: 0.42, pow: 0.5 });
    for (const s of [-1, 1]) lock(hb, S, s * 1.12, 0.45, [s * 0.006, -0.15, 0.012], 0.016, (x, y) => mixHex(CY, 0xa87aff, sstep(-0.12, 0.05, y)), { lift: 0.012, flat: 0.45, n: 6 });
    // crystal tiara
    const bd = Array.from({ length: 13 }, (_, i) => { const a = lerp(-1.3, 1.3, i / 12); return S(a, 0.62 + 0.03 * Math.cos(a * 2), 0.028); }); hb.add(sweep(bd, 0.004, 5), GO, { mt: MT.gold }); for (const [a, l, c] of [[0, 0.075, CY], [-0.32, 0.05, SPEC[5]], [0.32, 0.05, SPEC[0]], [-0.62, 0.036, SPEC[4]], [0.62, 0.036, SPEC[1]]]) { const p = S(a, 0.64, 0.03); hb.add(facet(1), c, { p: [p.x, p.y + l * 0.36, p.z], s: [0.011, l * 0.5, 0.008], r: [-0.35, 0, -a * 0.4], flat: true, mt: CR }); }
  });
  { const hb = H.bag('head'), w = chainWeight(H, 'hair', 'head', 0.4), pc = (x, y) => { const q = clamp((1.8 - y) / 0.66) * 5, i = Math.min(4, Math.floor(q)); return mixHex(mixHex(0xa87aff, SPEC[[5, 4, 3, 2, 1][i]], clamp(q * 0.8)), SPEC[[4, 3, 2, 1, 0][i]], q - i); };
    for (const [dx, dz, r] of [[0, 0, 0.052], [0.038, 0.012, 0.034], [-0.038, 0.012, 0.034], [0.018, -0.028, 0.032], [-0.02, -0.026, 0.032]]) { const pts = curvePts(tp, BUILD.lod ? 8 : 13).map((p, i, a) => { const u = i / (a.length - 1); return v3(p.x + dx * (0.35 + 1.1 * Math.sin(u * PI * 0.85)) + 0.012 * Math.sin(u * 9 + dx * 60), p.y, p.z + dz); }); hb.add(sweep(pts, (u) => r * (0.4 + 0.6 * sstep(0, 0.3, u)) * Math.pow(1 - u, 0.55) + 0.002, 6, 0.7), pc, { mt: MT.hair, uv: true, w }); }
    hb.add(torusG(0.032, 0.011, 6, 16), GO, { p: [0, 1.806, -0.128], r: [0.25, 0, 0], mt: MT.gold, w: 'head' }); }
  stdPoses(H, {
    idle: { hips: [0.012, -0.01, 0], hipsR: [0, 0.12, -0.05], spine: [0, 0, 0.03], chest: [-0.04, -0.12, 0.04], head: [0.02, 0.12, -0.09], handL: HIP(1, 0.2, 0.99), handR: { t: [-0.32, 1.28, 0.2], pole: [-0.8, 0.8, -0.6], rot: [0, 0, -2.2] }, footL: { t: [0.09, 0.088, 0], rot: [0, 0.15, 0] }, footR: { t: [-0.06, 0.088, 0.1], rot: [0, -0.5, 0] } },
    sig: { hips: [0, -0.01, 0], chest: [-0.14, 0, 0], head: [-0.12, 0, 0.04], handL: { t: [0.5, 1.5, 0.02], pole: [0.8, 1.2, -0.5], rot: [0, 0, -0.5] }, handR: { t: [-0.1, 1.98, 0.08], pole: [-0.9, 1.6, -0.4], rot: [0, 0, 0.3] }, footL: { t: [0.08, 0.088, 0.02], rot: [0, 0.3, 0] }, footR: { t: [-0.09, 0.12, -0.12], rot: [0.4, -0.3, 0] } },
    fly: POSE.both(0.05), cast: POSE.punch(), castFly: POSE.cfPunch(),
  });
  return assemble(H, {
    id: 'prism', gloveColor: LI, glowBase: 1.0, sheen: 0xd0a0ff, sheenAmt: 0.35,
    paint(P) {
      P.base('TAL', IN, { c2: IN2, r: 0.42 }).tailor({ st: 0x9a7af0, dark: 0x04001c, a: 0.8 });
      // white light in on her right shoulder, spectrum out across the hip and down the leg
      P.line('F', [[-0.145, 1.4], [-0.035, 1.312]], 0.014, { c: 0xffffff, e: 1, r: 0.3, h: 8, edge: true, sym: false });
      SPEC.forEach((c, i) => { const q = i / 5; P.fill('F', [[0.03 + 0.003 * i, 1.318 - 0.007 * i], [0.03 + 0.003 * (i + 1), 1.318 - 0.007 * (i + 1)], [lerp(0.205, 0.07, (i + 1) / 6), lerp(1.2, 0.95, (i + 1) / 6)], [lerp(0.205, 0.07, i / 6), lerp(1.2, 0.95, i / 6)]], { c, r: 0.25, e: 0.35, h: 6, sym: false }); P.fill('L', [[0.0, -0.5 + i * 0.36], [0.0, -0.5 + (i + 1) * 0.36], [0.6, 0.5 + (i + 1) * 0.12], [0.6, 0.5 + i * 0.12]], { c, r: 0.28, e: 0.3, h: 4 }); P.line('A', [[0.2, -0.75 + i * 0.3], [0.7, -0.3 + i * 0.12]], 0.0065, { c, e: 0.7, r: 0.3, h: 10 }); void q; });
      // faceted quilting on the back
      for (let i = 0; i < 7; i++) { P.seam('B', [[0, 1.46 - i * 0.07], [0.2, 1.36 - i * 0.07]], { sm: false }); P.seam('B', [[0.2, 1.46 - i * 0.07], [0, 1.36 - i * 0.07]], { sm: false }); }
      P.neckSkin(H.F, 1.52);
    },
    face(P) { [0, 4, 5].forEach((c, i) => { for (const s of [1, -1]) P.line('H', [[s * 0.044, 0.017 + i * 0.0035], [s * 0.058, 0.014 + i * 0.005], [s * 0.066, 0.02 + i * 0.006]], 0.003, { c: SPEC[c], a: 0.8, e: 0.2, r: 0.3, sm: true }); }); },
    overlay(t, dt, st) { waveChain(H, 'hair', t, { pitch: 0.06 + 0.3 * st.fly + 0.12 * st.air, pitchFall: 0.08, amp: 0.05 + 0.1 * st.fly, speed: 1.8 + 3 * st.fly, lag: 0.8, side: 0.05 + 0.04 * st.fly }); },
    update(dt, t, st, k) { const b = H.bones.fan; b.rotation.set(-0.15 - 0.3 * st.fly, 0, 0.07 * Math.sin(t * 0.7) + 6.283 * k * 0.25); b.scale.setScalar(1 + 0.04 * Math.sin(t * 1.3) + 0.35 * k + 0.2 * st.sig); },
  });
}

// ================================================================= VERDANT: old-growth giant
function leafShape(w, h, n = 8) { const p = []; for (let i = 0; i <= n; i++) { const t = i / n, a = t * PI; p.push([Math.sin(a) * w * (1 - 0.35 * t) * (i % 2 ? 1.06 : 0.94), -t * h]); } for (let i = n - 1; i >= 1; i--) { const t = i / n, a = t * PI; p.push([-Math.sin(a) * w * (1 - 0.35 * t) * (i % 2 ? 1.06 : 0.94), -t * h]); } return p; }
function buildVerdant() {
  const GR = 0x24502c, GR2 = 0x10281a, MO = 0x5a9a3a, BA = 0x7a5230, BA2 = 0x3e2616, LI = 0xb8ff3c, LF = 0x4fae34, LF2 = 0x226a28, SK = 0x74492e, BK_M = [0.78, 0, 0, 2], LM = [0.42, 0, 0, 2];
  const H = makeHero({ build: 'm', scale: 1.13, mus: 1.42, sw: 0.222, hw: 0.104, armOut: 1.35 });
  buildBody(H, { glove: BA, palm: 0x2a1a0e, sole: 0x1a0f08, boot: BA2, toe: BA, toeMt: BK_M, bootMt: BK_M, gloveMt: BK_M, curl: 0.55, handScale: 1.14, bootW: 1.22, soleH: 0.034, pads: { col: 0x54361e, mt: BK_M } });
  const T = H.bag('suit'), up = v3(0, 1, 0);
  const leaf = (p, d, n, w, h, c, wt) => { const x = new V3().crossVectors(d, n).normalize(), z = new V3().crossVectors(x, d).normalize(), rows = [0, 0.18, 0.42, 0.7, 1].map((t) => [-1, 0, 1].map((k) => { const ww = w * Math.sin(Math.min(1, t * 1.05 + 0.06) * PI) ** 0.75 * (1 - 0.25 * t); return p.clone().addScaledVector(d, h * t).addScaledVector(x, k * ww).addScaledVector(z, (k ? 0.24 * w : 0) - 0.35 * h * t * t * 0.4); })); for (const f of [1, -1]) { const g = gridG(f > 0 ? rows : rows.map((r) => r.map((q) => q.clone().addScaledVector(z, -0.004)))), N = g.attributes.normal; if ((N.getX(7) * z.x + N.getY(7) * z.y + N.getZ(7) * z.z) * f < 0) { const q = g.index.array; for (let i = 0; i < q.length; i += 3) { const t = q[i + 1]; q[i + 1] = q[i + 2]; q[i + 2] = t; } g.computeVertexNormals(); } T.add(g, (a, b, e) => c, { mt: LM, w: wt, ao: (i) => (i % 3 === 1 ? 1.35 : 0.9) }); } };
  const twig = (pts, r, c, w, o = {}) => T.add(sweep(curvePts(pts, o.n || 8), (u) => r * (1 - 0.8 * u) + 0.002, 5, 1, { caps: true }), c || ((x, y) => mixHex(BA2, BA, hash2(Math.round(y * 60), 3))), { mt: BK_M, w });
  // heartwood: glowing seed cradled by roots
  { const c = frontPt(H, 0, 1.31, 0.012); badge(H, T, leafShape(0.055, 0.13).map(([x, y]) => [x, y + 0.065]), 0, 1.31, 0.006, 0.012, 0.005, LI, [0.3, 0, 0.9, 0]); for (const s of [-1, 1]) { rope(H, T, 'torso', [[1.41, s * 0.12], [1.33, s * 0.55], [1.24, s * 0.35], [1.2, 0]], 0.012, BA, { mt: BK_M, off: 0.008, n: 14 }); rope(H, T, 'torso', [[1.44, s * 0.9], [1.35, s * 0.72], [1.22, s * 0.7], [1.06, s * 0.35], [1.0, s * 0.2]], 0.014, BA2, { mt: BK_M, off: 0.006, n: 14 }); rope(H, T, 'torso', [[1.44, s * 2.4], [1.3, s * 2.75], [1.15, s * 2.6], [1.0, s * 2.9]], 0.014, BA2, { mt: BK_M, off: 0.006, n: 14 }); } void c; }
  sleeve(H, T, 'torso', 0.955, 1.02, 0.014, BA, { mt: BK_M, nv: 2 }); rope(H, T, 'torso', Array.from({ length: 17 }, (_, i) => [0.988 + 0.018 * Math.sin(i * 1.6), i / 16 * TAU]), 0.008, MO, { mt: LM, off: 0.02, n: 34 });
  for (const [x, q] of [[-0.11, 0.2], [-0.04, 0.05], [0.04, -0.05], [0.11, -0.2]]) { const p = frontPt(H, x, 0.98, 0.02); leaf(p, v3(-q * 0.8, -1, 0.12).normalize(), v3(0, 0, 1), 0.036, 0.15, x < 0 ? LF : LF2, 'hips'); }
  for (const L of ['L', 'R']) { const s = L === 'L' ? 1 : -1, w = () => [['arm' + L, 0.7], ['clav' + L, 0.3]], at = (u, a, o) => surfPt(H, 'arm' + L, u, a, o);
    // bark pauldron, shingled leaves and a living branch
    pad(H, T, L, 0.04, 0.25, 1.6, 0.03, BA, { mt: BK_M, nu: 8 }); for (const [u, a, h, c] of [[0.22, -1.1, 0.13, LF2], [0.22, -0.5, 0.15, LF], [0.22, 0.1, 0.16, LF2], [0.22, 0.7, 0.15, LF], [0.22, 1.25, 0.12, LF2], [0.12, -0.8, 0.13, LF], [0.12, -0.15, 0.15, MO], [0.12, 0.5, 0.14, LF], [0.12, 1.05, 0.12, MO]]) { const p = at(u, a, 0.026), n = at(u, a, 0.1).sub(p).normalize(); leaf(p.addScaledVector(up, 0.03), v3(n.x * 0.45, -1, n.z * 0.45).normalize(), n, 0.044, h, c, w); }
    { const b = at(0.05, -0.2, 0.012); twig([b, b.clone().add(v3(s * 0.05, 0.08, -0.02)), b.clone().add(v3(s * 0.09, 0.17, -0.03)), b.clone().add(v3(s * 0.08, 0.27, -0.02))], 0.019, null, w); twig([b.clone().add(v3(s * 0.075, 0.13, -0.025)), b.clone().add(v3(s * 0.14, 0.18, 0.0)), b.clone().add(v3(s * 0.17, 0.25, 0.01))], 0.012, null, w, { n: 5 }); for (const [x, y, z] of [[0.08, 0.27, -0.02], [0.17, 0.25, 0.01], [0.1, 0.19, -0.03]]) leaf(b.clone().add(v3(s * x, y, z)), v3(s * 0.7, 0.5, 0.2).normalize(), v3(s * 0.2, 0.5, 0.85).normalize(), 0.034, 0.09, LI, w); }
    sleeve(H, T, 'arm' + L, 0.62, 0.99, (t) => 0.014 + 0.016 * Math.pow(1 - t, 2) + 0.006 * Math.sin(t * 24), BA, { nv: 4, nu: 10, mt: BK_M, dip: (a) => -0.04 * Math.cos(a) + 0.012 * Math.sin(a * 5) }); rope(H, T, 'arm' + L, Array.from({ length: 13 }, (_, i) => [0.3 + i * 0.054, i * 1.05]), 0.0075, MO, { mt: LM, off: 0.012, n: 26 });
    sleeve(H, T, 'leg' + L, 0.58, 0.98, (t) => 0.012 + 0.014 * Math.pow(1 - t, 2) + 0.005 * Math.sin(t * 26), BA2, { nv: 4, nu: 10, mt: BK_M, dip: (a) => 0.014 * Math.sin(a * 5) }); shin(H, T, L, 0.5, 0.9, 0.8, 0.034, BA, { mt: BK_M }); rope(H, T, 'leg' + L, Array.from({ length: 11 }, (_, i) => [0.1 + i * 0.08, -i * 0.95 * s]), 0.0085, MO, { mt: LM, off: 0.014, n: 24 });
  }
  cape(H, { top: 1.46, bot: 0.3, wTop: 0.22, wBot: 0.4, z0: -0.12, zb: -0.26, bones: 5, cols: 18, rows: 10, wrap: 0.14, folds: 0.8, hem: (u) => 0.09 * Math.pow(Math.abs(Math.sin(u * PI * 4.5)), 0.7), outer: (u, v) => { const q = frac(u * 4.5), r = frac(v * 6 + 0.5 * (Math.floor(u * 4.5) % 2)); return mixHex(mixHex(LF2, LF, r), mixHex(MO, LI, 0.3), Math.exp(-((q - 0.5) ** 2) / 0.006) * 0.7); }, inner: (u, v) => mixHex(GR2, BA2, v * 0.5), mt: LM });
  addHead(H, { male: 1.2, faceLen: 1.05, faceW: 1.06, jawW: 1.08, chinW: 1.12, cheekbone: 1.2, brow: 1.4, noseW: 1.35, noseLen: 1.05, noseProj: 1.1, noseBridge: 0.6, lipFull: 1.25, mouthW: 1.1, smile: 0.75, eyeSize: 1.28, eyeOpen: 1.15, eyeTilt: 0.1, skin: SK, blush: 0x9a4a30, blushAmt: 0.3, iris: 0x3aa82a, iris2: 0xd8ff8a, irisGlow: 0.45, browCol: 0x1c120a, browTh: 1.9, browArch: 0.5, lip: 0x7a4234, lash: 0x0e0806, lashAmt: 0.4, hairRoot: 0x1a100a }, (hb, S) => {
    const hc = (x, y, z) => mixHex(0x160e08, 0x46301c, hash2(Math.round(x * 90), Math.round(z * 90))); hairCap(hb, null, 0x1c120a, { vol: 0.008 });
    // locs, tied back, beads at the ends
    for (let i = 0; i < 18; i++) { const az = lerp(-2.7, 2.7, i / 17), f = Math.cos(az) > 0.2, el = f ? 0.78 : 0.6, sd = Math.sin(az), l = f ? 0.5 : 1; lock(hb, S, az, el, [sd * 0.05 * l + (f ? sd * 0.03 : 0), f ? 0.01 : -0.17 - 0.04 * hash2(i, 2), f ? -0.12 : -0.05 - 0.03 * hash2(i, 4)], 0.0125, hc, { lift: 0.034, by: 0.012, flat: 1, pow: 0.12, n: 5 }); if (!f && i % 2) { const a = S(az, el, 0); hb.add(torusG(0.0095, 0.0045, 5, 9), LI, { p: [a.x + sd * 0.05, a.y - 0.15, a.z - 0.05], r: [F2, 0, 0], mt: [0.3, 0, 0.5, 0] }); } }
    // full beard in braided clumps, moustache
    const bc = (x, y) => mixHex(0x1c120a, 0x5e4026, sstep(-0.09, -0.16, y)); for (let i = 0; i < 13; i++) { const k = i / 12 * 2 - 1, az = k * 1.25, el = -0.36 - 0.78 * Math.cos(k * F2) ** 1.3; lock(hb, S, az, el, [-k * 0.02, -0.052 - 0.045 * Math.cos(k * F2), 0.006], 0.022 - 0.006 * Math.cos(k * F2), bc, { lift: 0.01, off: -0.003, flat: 0.6, pow: 0.55 }); } for (let i = 0; i < 9; i++) { const k = i / 8 * 2 - 1; lock(hb, S, k * 0.55, -1.2, [-k * 0.012, -0.045, 0.0], 0.02, bc, { lift: 0.01, flat: 0.6, pow: 0.5 }); }
    for (const s of [-1, 1]) lock(hb, S, s * 0.05, -0.5, [s * 0.043, -0.012, -0.012], 0.0095, bc, { lift: 0.006, flat: 0.65, pow: 0.5 });
    // antler branches with new leaves
    for (const s of [-1, 1]) { const a = S(s * 0.75, 0.78, -0.004), tw = (p, r, n) => hb.add(sweep(curvePts(p, n), (u) => r * (1 - 0.75 * u) + 0.0012, 5, 1, { caps: true }), (x, y) => mixHex(BA2, 0xa8784a, sstep(0.08, 0.3, y)), { mt: BK_M }); tw([a, a.clone().add(v3(s * 0.045, 0.045, -0.02)), a.clone().add(v3(s * 0.075, 0.1, -0.03)), a.clone().add(v3(s * 0.06, 0.17, -0.02))], 0.0125, 9); tw([a.clone().add(v3(s * 0.06, 0.066, -0.024)), a.clone().add(v3(s * 0.105, 0.09, 0.0)), a.clone().add(v3(s * 0.125, 0.13, 0.01))], 0.0085, 5); tw([a.clone().add(v3(s * 0.076, 0.115, -0.028)), a.clone().add(v3(s * 0.105, 0.15, -0.04)), a.clone().add(v3(s * 0.108, 0.185, -0.045))], 0.007, 5);
      for (const [x, y, z, q] of [[0.125, 0.13, 0.01, 0.6], [0.108, 0.185, -0.045, 0.3], [0.06, 0.17, -0.02, -0.2], [0.09, 0.09, -0.01, 1.2]]) hb.add(plate(leafShape(0.013, 0.04, 4), 0.002, 0.001), y > 0.15 ? LI : LF, { p: [a.x + s * x, a.y + y + 0.035, a.z + z], r: [0.3, s * 0.4, -s * q], mt: LM }); }
  });
  stdPoses(H, {
    idle: { hips: [0, -0.012, 0], hipsR: [0, 0.04, 0], chest: [-0.05, -0.05, 0], head: [0.03, 0.06, 0], handL: { t: [0.4, 0.98, 0.1], pole: [0.95, 1.1, -0.6], rot: [0, 0, 0] }, handR: { t: [-0.4, 0.98, 0.1], pole: [-0.95, 1.1, -0.6], rot: [0, 0, 0] }, footL: { t: [0.21, 0.088, 0.02], rot: [0, 0.3, 0] }, footR: { t: [-0.21, 0.088, 0], rot: [0, -0.3, 0] } },
    sig: { hips: [0, -0.03, 0], chest: [-0.02, 0, 0], head: [0.12, 0, 0], handL: { t: [0.1, 1.2, 0.36], pole: [0.95, 0.9, -0.2], rot: [0, 0, 2.6] }, handR: { t: [-0.1, 1.2, 0.36], pole: [-0.95, 0.9, -0.2], rot: [0, 0, -2.6] }, footL: { t: [0.23, 0.088, 0.03], rot: [0, 0.35, 0] }, footR: { t: [-0.23, 0.088, 0.03], rot: [0, -0.35, 0] } },
    fly: POSE.wide(0.72), cast: POSE.push(0.19, 1.2), castFly: POSE.cfBoth(),
  });
  return assemble(H, {
    id: 'verdant', gloveColor: 0x7fd040, glowBase: 0.9, sheen: 0xa8e07a, sheenAmt: 0.2,
    paint(P) {
      P.base('TAL', GR, { c2: GR2, r: 0.78 });
      // moss: thousands of tiny strokes, thicker on top surfaces
      for (let i = 0; i < 420; i++) { const x = (hash2(i, 1) - 0.5) * 6.2, y = lerp(0.9, 1.5, hash2(i, 2)), q = hash2(i, 3); P.line('T', [[x, y], [x + 0.03 * (q - 0.5), y + 0.012]], 0.0035, { c: q > 0.6 ? 0x7fc04a : q > 0.3 ? MO : 0x2f6a2c, h: 14 + 20 * q, sym: false }); }
      for (let i = 0; i < 260; i++) { const u = lerp(0.03, 0.6, hash2(i, 5)), a = (hash2(i, 6) - 0.5) * 6.2, q = hash2(i, 7); P.line('L', [[u, a], [u - 0.012, a + 0.05 * (q - 0.5)]], 0.0035, { c: q > 0.6 ? 0x6ab040 : MO, h: 14 + 20 * q }); P.line('A', [[u, a], [u - 0.012, a + 0.05 * (q - 0.5)]], 0.003, { c: q > 0.6 ? 0x6ab040 : MO, h: 14 + 20 * q }); }
      P.tailor({ dark: 0x020a04, seams: false });
      const vein = (ch, p, w) => P.line(ch, p, w, { c: LI, e: 0.85, r: 0.4, h: 10, sm: true, edge: true }); vein('F', [[0.02, 1.24], [0.05, 1.16], [0.03, 1.09], [0.055, 1.02]], 0.004); vein('F', [[0.05, 1.16], [0.1, 1.15], [0.14, 1.2]], 0.0032); vein('B', [[0, 1.42], [0.03, 1.3], [0.01, 1.18], [0.03, 1.04]], 0.005); vein('L', [[0.1, 1.2], [0.24, 1.6], [0.38, 1.3], [0.56, 1.6]], 0.004); vein('L', [[0.24, 1.6], [0.34, 2.1]], 0.003);
      P.neckSkin(H.F, 1.48);
    },
    face(P) { for (const s of [1, -1]) { P.line('H', [[s * 0.03, -0.022], [s * 0.05, -0.03], [s * 0.066, -0.02]], 0.0022, { c: LI, e: 0.55, a: 0.9, r: 0.5, sm: true }); P.line('H', [[s * 0.05, -0.03], [s * 0.056, -0.046]], 0.0018, { c: LI, e: 0.55, r: 0.5 }); } },
    overlay(t, dt, st) { waveChain(H, 'cape', t, { pitch: 0.1 + 0.04 * st.fly + 0.1 * st.air, pitchFall: 0.06, amp: 0.035 + 0.12 * st.fly, speed: 1.6 + 4 * st.fly, lag: 0.9, side: 0.03 + 0.04 * st.fly }); },
  });
}

export const HEROES_A = {
  ribbon: { name: 'Rally', tagline: 'Tie the world together.', build: buildRibbon },
  chrona: { name: 'Chrona', tagline: 'Take all the time you need.', build: buildChrona },
  prism: { name: 'Prisma', tagline: 'Every light has a story.', build: buildPrism },
  verdant: { name: 'Verdant', tagline: 'Where I walk, it grows.', build: buildVerdant },
};
