// CouchCape heroes C: zman (Z-Man), gloop (Gloop), kindle (Kindle), frostbyte (Frostbyte), boing (Boing), zipp (Zipp).
// Built on hero-kit.js. build() -> { group, update(dt, t), cast(), gloveColor, signature(on) } plus melt(t) on Gloop and streak(on) on Zipp.
import * as THREE from 'three';
import {
  TAU, PI, BUILD, MT, KIND, clamp, lerp, sstep, frac, mixHex, shade, v3, hash2, sphG, sboxG, torusG, blob, limb, sweep, curvePts, plate, basis, star5, gridG,
  makeHero, buildBody, addHead, hairCap, lock, sleeve, patch, rope, strap, conform, surfPt, frontPt, backPt, angX, armW, legW,
  heroMat, stdMat, waveChain, chainWeight, assemble, cape, stdPoses, POSE, HIP, pad, shin, badge, facet, musclePrims, EP, CP, flameMat, cardsMesh, Thick, Bag, orientOut,
} from './hero-kit.js';
const { Vector3: V3, Matrix4: M4, Quaternion: Q, Euler: E } = THREE;
const F2 = PI / 2, BK = -PI / 2;

// ================================================================= Z-MAN: the strongest. Big, golden-haired, kind.
const Z_SHAPE = [[-0.052, 0.046], [0.056, 0.046], [0.056, 0.02], [-0.006, -0.022], [0.054, -0.022], [0.046, -0.05], [-0.058, -0.05], [-0.058, -0.024], [0.004, 0.018], [-0.046, 0.018]];
const SHIELD = [[-0.098, 0.072], [-0.05, 0.088], [0, 0.082], [0.05, 0.088], [0.098, 0.072], [0.09, 0.008], [0.062, -0.052], [0, -0.098], [-0.062, -0.052], [-0.09, 0.008]];
function buildZman() {
  const BL = 0x1450c8, BL2 = 0x0a2c86, DK = 0x071a52, GO = 0xffb91e, GO2 = 0xffd75a, RED = 0xd8201c, SK = 0xeab088;
  const H = makeHero({ build: 'm', scale: 1.1, mus: 1.62, sw: 0.232, hw: 0.112, armOut: 1.55 });
  buildBody(H, { glove: GO, palm: 0xb87a10, sole: 0x161a2c, boot: GO, toe: GO2, bootMt: [0.42, 0.06, 0, 2], gloveMt: [0.42, 0.06, 0, 2], curl: 0.75, handScale: 1.12, bootW: 1.16, pads: { col: GO2, mt: MT.gold } });
  const T = H.bag('suit');
  // belt with a proud buckle
  sleeve(H, T, 'torso', 0.955, 1.01, 0.011, GO, { mt: MT.gold });
  sleeve(H, T, 'torso', 0.966, 0.999, 0.0145, 0xd89410, { mt: [0.4, 1, 0, 0] });
  T.add(conform(H, plate(SHIELD.map(([x, y]) => [x * 0.52, y * 0.5]), 0.012, 0.004), 0, 0.984, 0.018), GO2, { mt: MT.gold, w: 'hips' });
  T.add(conform(H, plate(Z_SHAPE.map(([x, y]) => [x * 0.5, y * 0.55]), 0.006, 0.002), 0, 0.987, 0.03), BL, { mt: MT.enamel, w: 'hips' });
  // chest emblem: raised gold shield, blue enamel field, gold Z
  T.add(conform(H, plate(SHIELD, 0.008, 0.005), 0, 1.318, 0.009), GO, { mt: MT.gold, w: H.wTorso });
  T.add(conform(H, plate(SHIELD.map(([x, y]) => [x * 0.86, y * 0.86]), 0.006, 0.002), 0, 1.318, 0.0155), 0x0d3aa8, { mt: MT.enamel, w: H.wTorso });
  T.add(conform(H, plate(Z_SHAPE.map(([x, y]) => [x * 1.12, y * 1.08]), 0.01, 0.0035), 0, 1.322, 0.0225), GO2, { mt: MT.gold, w: H.wTorso });
  // collar
  sleeve(H, T, 'torso', 1.512, 1.538, 0.006, GO, { mt: MT.gold });
  for (const L of ['L', 'R']) {
    patch(H, T, 'arm' + L, (s, t) => [lerp(0.06, 0.21 - 0.05 * Math.cos((s - 0.5) * PI), t), lerp(-1.75, 1.75, s)], (s, t) => 0.012 + 0.006 * Math.sin(t * PI), GO, { nu: 9, nv: 6, mt: MT.gold });
    patch(H, T, 'arm' + L, (s, t) => [lerp(0.04, 0.15 - 0.03 * Math.cos((s - 0.5) * PI), t), lerp(-1.3, 1.3, s)], 0.021, BL, { nu: 7, nv: 4, mt: MT.paint });
    sleeve(H, T, 'arm' + L, 0.7, 0.985, (t) => 0.007 + 0.012 * Math.pow(1 - t, 2) + 0.004 * t, GO, { nv: 5, mt: [0.42, 0.06, 0, 2], dip: (a) => -0.03 * Math.cos(a) });
    sleeve(H, T, 'arm' + L, 0.7, 0.728, 0.022, GO2, { mt: MT.gold, dip: (a) => -0.03 * Math.cos(a) }); sleeve(H, T, 'arm' + L, 0.945, 0.975, 0.0145, GO2, { mt: MT.gold });
    patch(H, T, 'arm' + L, (s, t) => [lerp(0.75, 0.92, t), lerp(-0.8, 0.8, s) * (1 - 0.3 * t)], 0.02, BL, { nu: 4, nv: 4, mt: MT.paint });
    // boots: tall, folded top with a V notch
    sleeve(H, T, 'leg' + L, 0.585, 0.985, (t) => 0.009 + 0.008 * Math.pow(1 - t, 3), GO, { nv: 7, mt: [0.42, 0.06, 0, 2], dip: (a) => -0.022 * Math.max(0, Math.sin(a)) });
    sleeve(H, T, 'leg' + L, 0.578, 0.608, 0.021, GO2, { mt: MT.gold, dip: (a) => -0.022 * Math.max(0, Math.sin(a)) });
    patch(H, T, 'leg' + L, (s, t) => [lerp(0.63, 0.9, t), F2 + lerp(-0.75, 0.75, s) * (1 - 0.35 * t)], 0.02, BL, { nu: 5, nv: 6, mt: MT.paint });
  }
  cape(H, { top: 1.475, bot: 0.8, wTop: 0.235, wBot: 0.42, z0: -0.11, zb: -0.3, wrap: 0.1, folds: 1.15, fk: 5, hem: (u) => 0.05 * Math.sin(u * PI),
    outer: (u, v) => (v > 0.93 || u < 0.03 || u > 0.97 ? GO : mixHex(RED, 0x8c0f14, v * 0.6)), inner: () => 0xe8a016, mtf: (u, v) => (v > 0.93 || u < 0.03 || u > 0.97 ? [0.4, 0.5, 0, 1] : [0.5, 0, 0, 1]) });
  for (const s of [-1, 1]) { const p = frontPt(H, s * 0.135, 1.425, 0.014); T.add(torusG(0.02, 0.006, 6, 16), GO2, { p: [p.x, p.y, p.z], r: [-0.5, s * 0.4, 0], mt: MT.gold, w: H.wTorso }); blob(T, [p.x, p.y, p.z], [0.016, 0.016, 0.009], RED, 10, 6, { mt: MT.enamel, w: H.wTorso }); }
  addHead(H, { male: 1.25, jawW: 1.05, chinW: 1.2, chinProj: 1.4, faceLen: 1.0, faceW: 1.04, cheekbone: 1.2, brow: 1.1, noseW: 1.14, noseLen: 1.02, noseProj: 1.15, noseBridge: 0.8, mouthW: 1.28, lipFull: 0.95, smile: 1.25, open: 0.3, teeth: true, eyeSize: 1.34, eyeOpen: 1.18, browUp: 0.35,
    skin: SK, blush: 0xe0705a, blushAmt: 0.42, iris: 0x0f62e8, iris2: 0x7fd0ff, irisSize: 1.08, browCol: 0xb07a2a, browTh: 1.35, browArch: 0.7, lip: 0xc4736a, lash: 0x4a2e18, lashAmt: 0.3, stubble: 0.12, hairRoot: 0xc08a32 }, (hb, S) => {
    const hc = (x, y, z) => mixHex(0xb0701a, 0xffd66e, sstep(-0.05, 0.13, y + 0.25 * z));
    hairCap(hb, null, hc, { vol: 0.011, ridge: 0.22, rn: 11 });
    // big swept quiff: rises off the forehead and rolls back to his left
    const j = (i, k) => hash2(i, k) - 0.5;
    for (let i = 0; i < 8; i++) { const u = i / 7, az = lerp(-0.78, 0.7, u); lock(hb, S, az, 0.6 + 0.08 * Math.cos(az * 2), [0.034 + 0.012 * j(i, 1), 0.034 + 0.014 * j(i, 2) + 0.012 * (1 - u), -0.052 + 0.02 * j(i, 3)], 0.026, hc, { lift: 0.034 + 0.008 * j(i, 4), by: 0.022, bz: 0.02, flat: 0.42, pow: 0.42, n: 6 }); }
    for (let i = 0; i < 7; i++) { const u = i / 6, az = lerp(-1.0, 0.95, u); lock(hb, S, az, 0.95, [0.03 + 0.01 * j(i, 5), 0.018 + 0.01 * j(i, 6), -0.07], 0.027, hc, { lift: 0.026, flat: 0.4, pow: 0.45 }); }
    for (let i = 0; i < 6; i++) lock(hb, S, lerp(-1.5, 1.5, i / 5), 1.3, [0.014 + 0.01 * j(i, 7), -0.012, -0.078], 0.027, hc, { lift: 0.016, flat: 0.4 });
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) lock(hb, S, s * (1.12 + i * 0.32), 0.5 - i * 0.05, [s * 0.004, -0.026 - 0.012 * (i === 0), -0.05], 0.018, hc, { lift: 0.006, flat: 0.36 });
    for (let i = 0; i < 5; i++) lock(hb, S, PI + (i - 2) * 0.42, 0.2, [0, -0.062, 0.006], 0.021, hc, { lift: 0.006, flat: 0.36 });
    lock(hb, S, 0.16, 0.6, [0.018, -0.022, 0.012], 0.008, hc, { lift: 0.026, by: 0.012, flat: 0.6 }); // the loose curl
  });
  stdPoses(H, {
    idle: { hips: [0, -0.012, 0], hipsR: [0, 0.05, 0], chest: [-0.09, -0.06, 0], head: [0.03, 0.06, 0.02], clavL: [0, 0, 0.05], clavR: [0, 0, -0.05],
      handL: { t: [0.225, 0.985, 0.03], pole: [1.1, 1.2, -0.35], rot: [0, 0.6, 0.35] }, handR: { t: [-0.225, 0.985, 0.03], pole: [-1.1, 1.2, -0.35], rot: [0, -0.6, -0.35] },
      footL: { t: [0.225, 0.088, 0.02], rot: [0, 0.35, 0] }, footR: { t: [-0.225, 0.088, 0.0], rot: [0, -0.35, 0] } },
    sig: { hips: [0, -0.02, 0], chest: [-0.12, 0.12, 0], head: [0.0, -0.32, 0.05],
      handR: { t: [-0.5, 1.78, 0.02], pole: [-1.2, 1.35, 0.0], rot: [0, 1.2, 0] }, handL: { t: [0.225, 0.985, 0.03], pole: [1.1, 1.2, -0.35], rot: [0, 0.6, 0.35] },
      footL: { t: [0.24, 0.088, 0.06], rot: [0, 0.4, 0] }, footR: { t: [-0.22, 0.088, -0.05], rot: [0, -0.35, 0] } },
    fly: { spine: [-0.08, 0, 0], chest: [-0.12, 0.08, 0], neck: [-0.3, 0, 0], head: [-0.45, -0.05, 0],
      handR: { t: [-0.13, 2.06, 0.2], pole: [-0.9, 1.6, -0.5], rot: [0, -0.3, 0] }, handL: { t: [0.34, 0.95, -0.06], pole: [0.9, 1.2, -0.2], rot: [0.3, 0, -0.2] },
      footL: { t: [0.09, 0.11, -0.12], pole: [0.05, 0.5, 1.5], rot: [1.1, 0.05, 0] }, footR: { t: [-0.09, 0.2, -0.22], pole: [-0.05, 0.5, 1.5], rot: [1.2, -0.05, 0] } },
    cast: { hips: [0, -0.03, 0], chest: [0.04, 0.34, 0], head: [0, -0.24, 0],
      handR: { t: [-0.12, 1.38, 0.6], pole: [-1.0, 1.0, -0.2], rot: [0, 0, 1.4] }, handL: { t: [0.32, 1.12, 0.12], pole: [0.9, 1.0, -0.6] },
      footL: { t: [0.2, 0.088, 0.14], rot: [0, 0.2, 0] }, footR: { t: [-0.21, 0.088, -0.14], rot: [0, -0.4, 0] } },
    castFly: { spine: [-0.08, 0, 0], chest: [-0.12, 0, 0], neck: [-0.3, 0, 0], head: [-0.45, 0, 0],
      handR: { t: [-0.12, 2.14, 0.14], pole: [-0.9, 1.6, -0.5], rot: [0, 0, 1.3] }, handL: { t: [0.12, 2.14, 0.14], pole: [0.9, 1.6, -0.5], rot: [0, 0, -1.3] },
      footL: { t: [0.09, 0.11, -0.12], rot: [1.1, 0, 0] }, footR: { t: [-0.09, 0.2, -0.22], rot: [1.2, 0, 0] } },
  });
  return assemble(H, {
    id: 'zman', gloveColor: GO, glowBase: 0.8, sheen: 0x6f9cff, sheenAmt: 0.22,
    paint(P) {
      P.base('TAL', BL, { c2: 0x1040a8, r: 0.52 });
      // darker side panels, tapering to the waist, with a gold cord on the seam
      P.fill('F', [[0.105, 1.29], [0.2, 1.36], [0.3, 1.2], [0.3, 0.97], [0.078, 0.97], [0.088, 1.08]], { c: BL2, c2: DK, r: 0.66, h: -8, edge: true }); P.fill('B', [[0.12, 1.32], [0.3, 1.36], [0.3, 0.97], [0.066, 0.97], [0.085, 1.1]], { c: BL2, c2: DK, r: 0.66, h: -8, edge: true });
      P.tailor({ st: 0x3f78e0, dark: 0x02103c, a: 1.05 });
      P.line('F', [[0.105, 1.29], [0.088, 1.08], [0.078, 1.0]], 0.006, { c: GO, r: 0.3, m: 0.9, round: true, sm: true }); P.line('B', [[0.12, 1.32], [0.085, 1.1], [0.066, 1.0]], 0.006, { c: GO, r: 0.3, m: 0.9, round: true, sm: true });
      // yoke across shoulders
      P.line('F', [[0.0, 1.43], [0.07, 1.425], [0.17, 1.4]], 0.005, { c: GO, r: 0.3, m: 0.9, round: true, sm: true });
      P.seam('F', [[0.02, 0.9], [0.09, 0.915], [0.16, 0.95]], { st: 0x3f78e0 });
      for (const a of [0.0]) P.fill('L', [[0.12, a - 0.3], [0.13, a + 0.35], [0.5, a + 0.16], [0.585, a], [0.5, a - 0.18]], { c: BL2, r: 0.66, h: -8, edge: true, sm: false });
      P.line('L', [[0.13, 0.37], [0.5, 0.17], [0.585, 0]], 0.006, { c: GO, r: 0.3, m: 0.9, round: true }); P.line('L', [[0.12, -0.32], [0.5, -0.19], [0.585, 0]], 0.006, { c: GO, r: 0.3, m: 0.9, round: true });
      P.soft('L', [[0.12, 1.2], [0.3, 1.0], [0.44, 1.3]], 0.04, 0x02103c, 0.16).soft('L', [[0.16, 2.2], [0.3, 1.9], [0.43, 1.9]], 0.034, 0x02103c, 0.16).band('L', 0.62, 1.01, { c: GO, c2: 0xd8940f, r: 0.5, m: 0.25, h: 0 });
      P.fill('A', [[0.26, -0.5], [0.27, 0.5], [0.66, 0.26], [0.7, 0], [0.66, -0.26]], { c: BL2, r: 0.66, h: -8, edge: true }); P.soft('A', [[0.24, 0.6], [0.36, 0.9], [0.47, 0.7]], 0.02, 0x02103c, 0.32);
      P.neckSkin(H.F, 1.525);
    },
    overlay(t, dt, st) { waveChain(H, 'cape', t, { pitch: 0.12 + 0.05 * st.fly + 0.12 * st.air, pitchFall: 0.08, amp: 0.05 + 0.13 * st.fly, speed: 1.8 + 5 * st.fly, lag: 0.9, side: 0.04 + 0.05 * st.fly }); },
  });
}

// ================================================================= GLOOP: see-through slime with a duck in his tummy
function buildGloop() {
  const G1 = 0x2fc41e, G2 = 0x0b8a2a, G3 = 0x86f03a, EY = 0xfdfdf6;
  const H = makeHero({ build: 'm', scale: 0.98, sw: 0.2, hw: 0.1, armOut: 1.7, prims: (H) => { const J = H.J, Hp = J.thighL.clone().add(v3(0, 0.05, 0)), r = musclePrims(H); return { Hp,
    T: [EP(0, 1.24, 0, 0.16, 0.22, 0.13, 0.06), EP(0, 1.02, 0.018, 0.2, 0.19, 0.172, 0.08), EP(0, 0.9, 0, 0.165, 0.1, 0.13, 0.06), CP(v3(0.02, 1.42, 0), v3(H.P.sw, 1.4, 0), 0.07, 0.062, 0.05), CP(v3(0, 1.4, 0), v3(0, 1.62, 0), 0.1, 0.105, 0.05), r.T[0]],
    A: [CP(J.armL, J.foreL, 0.062, 0.05, 0.03), CP(J.foreL, J.handL, 0.052, 0.07, 0.03), EP(J.armL.x, J.armL.y - 0.02, J.armL.z, 0.075, 0.08, 0.075, 0.03), EP(J.handL.x, J.handL.y + 0.02, J.handL.z, 0.08, 0.07, 0.08, 0.03)],
    L: [CP(Hp, J.shinL, 0.098, 0.075, 0.04), CP(J.shinL, J.footL, 0.075, 0.095, 0.04), EP(J.footL.x, 0.16, J.footL.z, 0.115, 0.1, 0.115, 0.05), CP(Hp, J.shinL, 0.09, 0.07, 0.04), CP(Hp, J.shinL, 0.09, 0.07, 0.04), CP(Hp, J.shinL, 0.09, 0.07, 0.04)] }; } });
  buildBody(H, { noHands: true, noFeet: true, bodyKind: KIND.gel });
  const T = H.bag('suit'), I = H.bag('head'), gel = MT.gel, J = H.J;
  const gc = (x, y) => mixHex(G2, G1, sstep(0.1, 1.3, y));
  for (const L of ['L', 'R']) { const s = L === 'L' ? 1 : -1, W = J['hand' + L], A = J['foot' + L], hw = 'hand' + L;
    blob(T, [W.x, W.y + 0.004, W.z], [0.078, 0.06, 0.078], G1, 12, 7, { mt: gel, w: hw }); blob(T, [W.x, W.y - 0.05, W.z + 0.005], [0.062, 0.075, 0.07], G1, 12, 8, { mt: gel, w: hw });
    for (const [dx, dy, dz, r] of [[0.0, -0.13, 0.045, 0.03], [0.006, -0.145, 0, 0.033], [0.0, -0.13, -0.045, 0.03], [-s * 0.055, -0.06, 0.055, 0.03]]) limb(T, v3(W.x, W.y - 0.05, W.z + 0.005), v3(W.x + dx, W.y + dy, W.z + dz), 0.034, r, G1, { seg: 8, caps: 'end', mt: gel, w: hw });
    blob(T, [A.x, 0.055, A.z + 0.05], [0.115, 0.06, 0.155], G2, 14, 7, { mt: gel, w: 'foot' + L }); for (const k of [-1, 0, 1]) blob(T, [A.x + k * 0.062, 0.042, A.z + 0.185], [0.036, 0.034, 0.036], G1, 8, 5, { mt: gel, w: 'foot' + L });
    // slow drips
    for (const [u, a, l] of [[0.35, PI, 0.08], [0.62, 0, 0.1], [0.8, PI, 0.06]]) { const p = surfPt(H, 'arm' + L, u, a, -0.012); limb(T, p.clone(), p.clone().add(v3(0, -l, 0)), 0.012, 0.017, G1, { seg: 7, mt: gel, caps: 'end', w: armW(L, u) && ((x, y, z) => armW(L, u)) }); }
  }
  for (const [a, l] of [[0.5, 0.09], [-0.9, 0.12], [2.4, 0.1], [-2.6, 0.08]]) { const p = surfPt(H, 'torso', 0.93, a, -0.02); limb(T, p, p.clone().add(v3(0, -l, 0)), 0.018, 0.024, G1, { seg: 7, mt: gel, caps: 'end', w: 'hips' }); }
  // head: fat drop with a soft-serve curl
  const dome = [[0, 0.155, 0], [0.045, 0.165, 0], [0.11, 0.17, 0.01], [0.18, 0.15, 0.01], [0.235, 0.105, 0], [0.275, 0.066, -0.012], [0.31, 0.04, -0.035], [0.33, 0.026, -0.066], [0.325, 0.014, -0.095], [0.31, 0.002, -0.105]], rows = dome.map(([y, r, z]) => Array.from({ length: 19 }, (_, i) => { const a = i / 18 * TAU; return v3(Math.sin(a) * r * 1.06, 1.6 + y, z + Math.cos(a) * r * 0.94); }));
  T.add(orientOut(gridG(rows), v3(0, 1.72, 0)), (x, y) => mixHex(G1, G3, sstep(1.78, 1.95, y)), { mt: gel, w: 'head' }); blob(T, [0, 1.6, 0], [0.165, 0.07, 0.146], G1, 16, 6, { mt: gel, w: 'head' });
  // brow ridges and cheeks give him a face
  for (const s of [-1, 1]) blob(T, [s * 0.105, 1.655, 0.1], [0.045, 0.036, 0.04], G3, 10, 6, { mt: gel, w: 'head' });
  // googly eyes: different sizes, pupils roll
  const eyes = []; for (const [s, r] of [[1, 0.064], [-1, 0.053]]) { const c = v3(s * 0.062, 1.805 + (s > 0 ? 0.012 : 0), 0.118), nm = 'goo' + (s > 0 ? 'L' : 'R'); H.addBone(nm, 'head', c); eyes.push([nm, r]);
    blob(I, [c.x, c.y, c.z], [r, r, r], EY, 18, 12, { mt: [0.08, 0, 0.12, 0], w: 'head' }); I.add(torusG(r * 0.98, 0.006, 6, 20), G2, { p: [c.x, c.y, c.z - 0.004], mt: [0.2, 0, 0.1, 0], w: 'head' });
    I.add(new THREE.SphereGeometry(r * 1.015, 16, 5, 0, TAU, 0, 0.52), 0x10141a, { p: [c.x, c.y, c.z], r: [F2, 0, 0], mt: [0.06, 0, 0, 0], w: nm }); blob(I, [c.x + 0.014, c.y + 0.016, c.z + r * 0.99], [0.0085, 0.0085, 0.004], 0xffffff, 8, 5, { mt: [0.1, 0, 1, 0], w: nm }); }
  // big goofy grin with one tooth and a tongue
  { const my = 1.69, W = 0.088, up = [], lo = [], N = 14, zf = (x, y) => Math.sqrt(Math.max(0, 1 - (x / 0.178) ** 2)) * 0.158 + 0.012; for (let i = 0; i <= N; i++) { const k = i / N * 2 - 1, x = k * W, yu = my + 0.028 * k * k, yl = my - 0.062 * Math.pow(1 - k * k, 0.6) + 0.026 * k * k; up.push(v3(x, yu, zf(x))); lo.push(v3(x, yl, zf(x) - 0.004)); }
    I.add(orientOut(gridG([up, up.map((p, i) => p.clone().lerp(lo[i], 0.5)), lo]), v3(0, my, -0.2)), 0x12401c, { mt: [0.35, 0, 0, 0], w: 'head' }); I.add(sweep([...up, ...lo.slice().reverse(), up[0]], 0.0065, 6), G3, { mt: [0.15, 0, 0.1, 0], w: 'head' });
    blob(I, [0.012, my - 0.044, zf(0) + 0.001], [0.034, 0.014, 0.008], 0xff6a8a, 10, 6, { mt: [0.3, 0, 0, 0], w: 'head' }); I.add(sboxG(0.024, 0.024, 0.01, 4, 8), 0xffffff, { p: [-0.026, my - 0.006, zf(0.02) + 0.001], mt: [0.2, 0, 0.1, 0], w: 'head' }); }
  // inside: glowing core, bubbles, a rubber duck, a lost sock button and a coin
  const core = [0, 1.27, 0.0]; blob(I, core, [0.05, 0.05, 0.05], 0xf4ff9a, 16, 10, { mt: [0.3, 0, 1.5, 0], w: 'chest' }); I.add(torusG(0.068, 0.007, 6, 22), 0xffe04a, { p: core, r: [1.2, 0.4, 0], mt: [0.3, 0, 1, 0], w: 'chest' });
  for (let i = 0; i < 26; i++) { const a = hash2(i, 1) * TAU, y = lerp(0.88, 1.4, hash2(i, 2)), rr = (0.05 + 0.09 * hash2(i, 3)) * (y < 1.15 ? 1.15 : 0.95), r = 0.006 + 0.013 * hash2(i, 4) ** 2; blob(I, [Math.sin(a) * rr, y, Math.cos(a) * rr * 0.9], [r, r, r], 0xeaffd0, 8, 6, { mt: [0.05, 0, 0.5, 0], w: H.wTorso }); }
  { const d = v3(0.055, 1.03, 0.115), w = 'spine', Y = 0xffcf1a; blob(I, [d.x, d.y, d.z], [0.044, 0.032, 0.032], Y, 14, 9, { mt: [0.3, 0, 0.35, 0], w }); blob(I, [d.x - 0.03, d.y + 0.044, d.z + 0.004], [0.026, 0.026, 0.025], Y, 12, 8, { mt: [0.3, 0, 0.35, 0], w }); I.add(new THREE.ConeGeometry(0.012, 0.026, 8), 0xff7a1a, { p: [d.x - 0.061, d.y + 0.042, d.z + 0.008], r: [0, 0, F2], s: [0.7, 1, 1.4], mt: [0.3, 0, 0.35, 0], w }); blob(I, [d.x - 0.041, d.y + 0.053, d.z + 0.024], [0.005, 0.005, 0.004], 0x101010, 6, 5, { w }); I.add(new THREE.ConeGeometry(0.02, 0.04, 8), Y, { p: [d.x + 0.046, d.y + 0.017, d.z], r: [0, 0, -0.9], mt: [0.3, 0, 0.35, 0], w }); }
  I.add(new THREE.CylinderGeometry(0.026, 0.026, 0.006, 18), 0xffc83a, { p: [-0.08, 0.98, 0.1], r: [1.1, 0.4, 0.3], mt: [0.25, 1, 0.3, 0], w: 'spine' });
  { const st = star5(0.03, 0.5); I.add(plate(st, 0.008, 0.003), 0xff5aa8, { p: [-0.05, 1.13, 0.11], r: [0.2, -0.3, 0.4], mt: [0.3, 0, 0.4, 0], w: 'spine' }); }
  stdPoses(H, {
    idle: { hips: [0, -0.04, 0], chest: [0.05, -0.05, 0.03], head: [-0.02, 0.05, 0.08], handL: { t: [0.36, 1.0, 0.1], pole: [0.9, 1.1, -0.5], rot: [0, 0, 0.5] }, handR: { t: [-0.36, 1.0, 0.1], pole: [-0.9, 1.1, -0.5], rot: [0, 0, -0.5] }, footL: { t: [0.17, 0.088, 0.02], rot: [0, 0.35, 0] }, footR: { t: [-0.17, 0.088, 0.02], rot: [0, -0.35, 0] } },
    sig: { hips: [0.05, -0.07, 0], hipsR: [0, 0, -0.12], chest: [-0.05, 0, 0.25], head: [0, 0, 0.2], handL: { t: [0.42, 1.72, 0.05], pole: [0.9, 1.3, -0.4], rot: [0, 0, 0] }, handR: { t: [-0.44, 1.66, 0.08], pole: [-0.9, 1.3, -0.4], rot: [0, 0, 0] }, footL: { t: [0.2, 0.088, 0.02], rot: [0, 0.4, 0] }, footR: { t: [-0.19, 0.088, 0.05], rot: [0, -0.4, 0] } },
    fly: POSE.wide(0.62), cast: POSE.push(0.17, 1.3), castFly: POSE.cfBoth(),
  });
  const U = { gT: { value: 0 }, gM: { value: 0 }, gA: { value: 1 } }, GP = 'uniform float gT, gM, gA;';
  // wobble in hero space, then melt: height squashes away while the volume runs outward into a rippling puddle
  const code = `{ vec3 q = transformed; float am = .011 * gA; q.x += sin(q.y * 11. + gT * 3.1) * am + sin(q.y * 23. - gT * 4.7) * am * .4; q.z += cos(q.y * 9. + gT * 2.6) * am; q.y += sin(q.x * 13. + gT * 3.4) * am * .5;
  float m = gM, e = m * m * (3. - 2. * m), r = length(q.xz), hh = clamp(q.y / 1.9, 0., 1.); q.xz *= 1. + e * (1.15 + 1.1 * (1. - hh)) * (1. + .12 * sin(atan(q.z, q.x) * 5.)); q.y = mix(q.y, .012 + hh * .085 * (1. + .25 * sin(r * 22. - gT * 5.)), e) ; transformed = q; }`;
  let melt = 0, want = 0, manual = false, jig = 0; const a = [0, 0, 0, 0], pv = v3(0, 0, 0), wp = v3(0, 0, 0), ch = [];
  const api = assemble(H, {
    id: 'gloop', gloveColor: G1, glowBase: 0.6, sheen: 0xd8ff8a, sheenAmt: 0.3, suitMat: { transparent: true, opacity: 1, depthWrite: true }, vert: { key: 'gloop', uniforms: U, pars: GP, code },
    paint(P) { P.base('TAL', G1, { c2: G2, r: 0.1 }); for (let i = 0; i < 60; i++) P.soft('T', [[(hash2(i, 9) - 0.5) * 6, 0.85 + 0.7 * hash2(i, 8)], [(hash2(i, 9) - 0.5) * 6 + 0.12, 0.86 + 0.7 * hash2(i, 8)]], 0.03 + 0.04 * hash2(i, 7), hash2(i, 6) > 0.5 ? G3 : G2, 0.35, { sym: false }); P.fill('T', [[-3.3, 1.6], [3.3, 1.6], [3.3, 1.5], [-3.3, 1.5]], { c: G1, r: 0.1, sym: false }); },
    overlay(t, dt, st) { eyes.forEach(([nm], i) => { const b = H.bones[nm]; a[i] += dt; b.rotation.set(0.32 * Math.sin(t * 1.7 + i * 2.1) + 0.25 * jig * Math.sin(t * 19 + i), 0.4 * Math.sin(t * 1.23 + i * 1.3) + 0.3 * jig * Math.cos(t * 17), 0); }); H.bones.head.rotation.z += 0.06 * Math.sin(t * 2.1); },
    update(dt, t, st, k) { wp.setFromMatrixPosition(H.group.matrixWorld); const sp = dt > 0 ? Math.min(1, pv.distanceTo(wp) / dt * 0.12) : 0; pv.copy(wp); jig = Math.max(jig * Math.exp(-dt * 2.4), k, sp, st.sig * 0.5); U.gT.value = t; U.gA.value = 1 + 2.6 * jig; if (!manual) { melt += (want - melt) * Math.min(1, dt * 5); } U.gM.value = melt; },
    onCast() { jig = 1; },
    // melt(0..1) sets the puddle directly; melt(true/false) eases there; melt() does one full splat and re-form
    api: { melt(x) { if (typeof x === 'number') { manual = true; melt = clamp(x); } else { manual = false; want = x === undefined ? 1 : x ? 1 : 0; ch.forEach(clearTimeout); ch.length = 0; if (x === undefined) ch.push(setTimeout(() => { want = 0; jig = 1; }, 900)); } return melt; }, get melted() { return melt; } },
  });
  const s = H.meshes.suit, dm = heroMat(H.atlas, { transparent: true, vert: { key: 'gloop', uniforms: U, pars: GP, code } }); dm.colorWrite = false; const pre = new THREE.SkinnedMesh(s.geometry, dm); pre.boundingSphere = s.boundingSphere; pre.boundingBox = s.boundingBox; pre.userData.matLocked = true; H.root.add(pre); pre.bind(H.skeleton, s.bindMatrix); pre.renderOrder = 1; s.renderOrder = 2; s.material.depthWrite = false;
  return api;
}

// ================================================================= KINDLE: forge plates, lava seams, hair of real fire
function buildKindle() {
  const DK = 0x24191a, DK2 = 0x120c0e, PL = 0x4a3838, EM = 0xff5a10, EM2 = 0xffb03a, CO = 0xb8552a, SK = 0x9a5a36;
  const H = makeHero({ build: 'f', scale: 1.0, sw: 0.18, hw: 0.092, armOut: 1.2 });
  buildBody(H, { glove: 0x2c2020, palm: EM, sole: 0x0c0808, boot: 0x2c2020, toe: PL, toeMt: [0.4, 0.8, 0, 0], curl: 0.6, handScale: 1.12, bootW: 1.12, soleH: 0.03, pads: { col: PL, mt: [0.4, 0.8, 0, 0] } });
  const T = H.bag('suit'), PM = [0.42, 0.78, 0, 0], GL = [0.4, 0, 1.6, 0];
  // chest: overlapping forged plates around an ember heart
  for (const s of [-1, 1]) { badge(H, T, [[s * 0.016, 0.06], [s * 0.1, 0.07], [s * 0.118, 0.012], [s * 0.088, -0.05], [s * 0.03, -0.03]], 0, 1.33, 0.008, 0.012, 0.005, PL, PM); badge(H, T, [[s * 0.03, 0.03], [s * 0.085, 0.012], [s * 0.076, -0.05], [s * 0.022, -0.045]], 0, 1.225, 0.006, 0.01, 0.004, 0x3a2b2c, PM); }
  { const fl = [[0, 0.072], [0.024, 0.03], [0.02, 0.012], [0.034, 0.022], [0.036, -0.012], [0.02, -0.04], [0, -0.05], [-0.02, -0.04], [-0.036, -0.014], [-0.03, 0.012], [-0.016, 0.004], [-0.014, 0.03]]; badge(H, T, fl.map(([x, y]) => [x * 1.25, y * 1.2]), 0, 1.3, 0.02, 0.008, 0.004, CO, MT.gold); badge(H, T, fl.map(([x, y]) => [x * 0.9, y * 0.85 - 0.004]), 0, 1.3, 0.032, 0.006, 0.003, EM2, GL); }
  sleeve(H, T, 'torso', 0.965, 1.015, 0.013, 0x33272a, { mt: PM }); for (const x of [-0.1, -0.05, 0, 0.05, 0.1]) { badge(H, T, [[-0.02, 0.02], [0.02, 0.02], [0.016, -0.035], [0, -0.05], [-0.016, -0.035]], x, 0.975, 0.016, 0.008, 0.003, x ? PL : CO, x ? PM : MT.gold, { w: 'hips' }); }
  sleeve(H, T, 'torso', 1.5, 1.545, (t) => 0.007 + 0.016 * t, PL, { mt: PM }); sleeve(H, T, 'torso', 1.541, 1.549, 0.024, EM, { mt: GL });
  for (const L of ['L', 'R']) { const s = L === 'L' ? 1 : -1;
    // three stacked shoulder plates, each with a burning edge
    for (const [i, u0, u1, g] of [[0, 0.17, 0.3, 0.018], [1, 0.1, 0.23, 0.03], [2, 0.03, 0.17, 0.044]]) { pad(H, T, L, u0, u1, 1.45, g, i === 2 ? PL : 0x382a2c, { mt: PM, cut: 0.02 }); }
    for (const [u, g] of [[0.302, 0.012], [0.234, 0.022], [0.176, 0.034]]) rope(H, T, 'arm' + L, Array.from({ length: 7 }, (_, i) => { const q = i / 6 - 0.5; return [u - 0.022 * Math.cos(q * PI), q * 2.7]; }), 0.0035, EM, { mt: GL, off: g * 0.6, n: 12, rs: 4 });
    { const p = surfPt(H, 'arm' + L, 0.05, 0.1, 0.046); T.add(new THREE.ConeGeometry(0.024, 0.1, 5), PL, { m: new M4().compose(p, new Q().setFromUnitVectors(v3(0, 1, 0), v3(s * 0.75, 0.8, -0.1).normalize()), v3(1, 1, 1)), flat: true, mt: PM, w: (x, y, z) => armW(L, 0.1) }); }
    // oversized heat gauntlets with vents
    sleeve(H, T, 'arm' + L, 0.58, 1.0, (t) => 0.014 + 0.022 * Math.pow(1 - t, 1.5) + 0.01 * t, 0x352829, { nv: 4, mt: PM, dip: (a) => -0.035 * Math.cos(a) }); sleeve(H, T, 'arm' + L, 0.575, 0.6, 0.04, CO, { mt: MT.gold, dip: (a) => -0.035 * Math.cos(a) });
    for (const u of [0.69, 0.77, 0.85]) rope(H, T, 'arm' + L, [[u, -1], [u - 0.02, 0], [u, 1]], 0.0055, EM2, { mt: GL, off: 0.024 - (u - 0.69) * 0.02, n: 8 });
    sleeve(H, T, 'leg' + L, 0.6, 0.98, (t) => 0.01 + 0.012 * Math.pow(1 - t, 2), 0x2c2122, { nv: 4, mt: PM }); shin(H, T, L, 0.53, 0.92, 0.9, 0.03, PL, { mt: PM }); sleeve(H, T, 'leg' + L, 0.592, 0.61, 0.026, EM, { mt: GL });
    patch(H, T, 'leg' + L, (a, t) => [lerp(0.42, 0.55, t), F2 + lerp(-0.8, 0.8, a) * (1 - 0.5 * Math.abs(t - 0.4))], 0.026, CO, { nu: 5, nv: 4, mt: MT.gold });
    patch(H, T, 'leg' + L, (a, t) => [lerp(0.07, 0.33, t), lerp(-0.9, 0.9, a) * (1 - 0.4 * t)], 0.012, 0x33272a, { nu: 5, nv: 4, mt: PM });
  }
  addHead(H, { male: 0, faceLen: 0.98, jawW: 0.92, chinW: 0.86, cheekbone: 1.25, brow: 0.7, noseW: 1.0, noseLen: 0.92, lipFull: 1.35, mouthW: 1.02, eyeSize: 1.42, eyeOpen: 1.3, eyeTilt: 0.8, smile: 0.7, earSize: 0.9, skin: SK, blush: 0xd8502a, blushAmt: 0.4, iris: 0xff6a10, iris2: 0xffe06a, irisGlow: 0.7, browCol: 0x3a1208, browTh: 1.0, browArch: 1.1, lip: 0xa8402e, lash: 0x180806, lashAmt: 1.1, hairRoot: 0x7a2408 }, (hb, S) => {
    const hc = (x, y, z) => mixHex(0x7a1404, 0xff7a14, sstep(0.02, 0.2, y)), gl = [0.6, 0, 0.75, 4];
    hairCap(hb, null, (x, y) => mixHex(0x6a1604, 0xe04a10, sstep(-0.02, 0.12, y)), { vol: 0.01, mt: [0.6, 0, 0.35, 4] });
    for (let i = 0; i < 16; i++) { const az = (i / 16) * TAU, up = 0.55 + 0.45 * Math.cos(az), q = hash2(i, 3); lock(hb, S, az, 0.55 + 0.3 * (i % 2) - 0.15 * (1 - up), [Math.sin(az) * 0.03 + 0.03 * (q - 0.5), 0.1 + 0.05 * q, -0.05 + 0.02 * Math.cos(az)], 0.026, hc, { lift: 0.02, by: 0.02, mt: gl, pow: 0.7, n: 6 }); }
    for (let i = 0; i < 6; i++) lock(hb, S, i / 6 * TAU, 1.25, [0.02 * Math.sin(i), 0.13 + 0.03 * hash2(i, 9), -0.03], 0.03, hc, { lift: 0.01, mt: gl, n: 6 });
    for (const s of [-1, 1]) { const e = S(s * 1.52, -0.1, 0.012); hb.add(torusG(0.009, 0.0025, 5, 12), CO, { p: [e.x, e.y - 0.03, e.z], mt: MT.gold }); }
  });
  const fm = flameMat(0xfff2b0, 0xff8a1a, 0xc81a04), cards = [];
  for (let i = 0; i < 7; i++) { const a = i / 7 * PI; cards.push([0.02 * Math.sin(i * 2), 0.17, -0.03 + 0.02 * Math.cos(i * 3), 0.3, 0.44 + 0.08 * hash2(i, 2), a, 0, 0]); }
  const fl = cardsMesh(cards, fm); H.bones.head.add(fl);
  const hm = flameMat(0xfff2b0, 0xff8a1a, 0xc81a04), hf = []; for (const L of ['L', 'R']) { const m = cardsMesh([0, 1, 2].map((i) => [0, 0, 0, 0.2, 0.3, i / 3 * PI]), hm); m.position.set(0, -0.12, 0); m.rotation.x = PI; H.bones['hand' + L].add(m); m.visible = false; hf.push(m); }
  stdPoses(H, {
    idle: { hips: [0.02, -0.012, 0], hipsR: [0, 0.14, -0.05], chest: [-0.05, -0.12, 0.05], head: [0.05, 0.1, -0.06], handL: HIP(1, 0.22), handR: { t: [-0.33, 1.02, 0.12], pole: [-0.9, 1.1, -0.6], rot: [0, 0, 0.2] }, footL: { t: [0.19, 0.088, -0.02], rot: [0, 0.35, 0] }, footR: { t: [-0.11, 0.088, 0.09], rot: [0, -0.25, 0] } },
    sig: { hips: [0, -0.03, 0], chest: [-0.08, 0, 0], head: [-0.05, 0, 0], handL: { t: [0.42, 1.38, 0.2], pole: [0.9, 0.9, -0.4], rot: [0, 0, 2.6] }, handR: { t: [-0.42, 1.38, 0.2], pole: [-0.9, 0.9, -0.4], rot: [0, 0, -2.6] }, footL: { t: [0.2, 0.088, 0.02], rot: [0, 0.35, 0] }, footR: { t: [-0.2, 0.088, 0.02], rot: [0, -0.35, 0] } },
    fly: POSE.swept(0.3), cast: POSE.push(0.1), castFly: POSE.cfBoth(),
  });
  return assemble(H, {
    id: 'kindle', gloveColor: EM, glowBase: 1.5, sheen: 0xff7a3a, sheenAmt: 0.2,
    paint(P) {
      P.base('TAL', DK, { c2: DK2, r: 0.62 }).tailor({ st: 0x6a3a28, dark: 0x000000, a: 0.8 });
      const C1 = { c: EM, r: 0.5, e: 1, h: -10, edge: true };
      // cooled-lava cracks: bright seams that branch
      const crack = (ch, a, w) => { P.line(ch, a, w * 2.6, { c: 0x7a1c06, a: 0.6 }); P.line(ch, a, w, C1); P.line(ch, a, w * 0.45, { c: EM2, r: 0.5, e: 1 }); };
      crack('F', [[0.02, 1.17], [0.05, 1.12], [0.035, 1.07], [0.07, 1.03]], 0.0045); crack('F', [[0.05, 1.12], [0.1, 1.13], [0.13, 1.19]], 0.0035); crack('F', [[0.1, 1.13], [0.115, 1.06]], 0.003);
      crack('B', [[0.0, 1.44], [0.02, 1.33], [-0.012, 1.24], [0.02, 1.12], [0, 1.0]], 0.005); crack('B', [[0.02, 1.33], [0.08, 1.36], [0.13, 1.3]], 0.0038); crack('B', [[0.015, 1.2], [0.07, 1.17], [0.1, 1.08]], 0.0035);
      for (const o of [0, 2.2]) { crack('L', [[0.1, 0.4 + o], [0.2, 0.1 + o], [0.28, 0.5 + o], [0.42, 0.2 + o]], 0.0042); crack('L', [[0.2, 0.1 + o], [0.27, -0.4 + o], [0.36, -0.3 + o]], 0.0034); }
      crack('A', [[0.3, 0.2], [0.38, -0.3], [0.46, 0.1], [0.55, -0.2]], 0.004); crack('A', [[0.38, -0.3], [0.44, -0.9]], 0.0032); crack('A', [[0.34, 2.4], [0.44, 2.0], [0.55, 2.5]], 0.0035);
      P.neckSkin(H.F, 1.53);
    },
    face(P) { for (const s of [1, -1]) { P.line('H', [[s * 0.05, -0.022], [s * 0.062, -0.034], [s * 0.056, -0.05]], 0.0016, { c: EM2, e: 0.9, r: 0.5, sm: true }); P.line('H', [[s * 0.062, -0.034], [s * 0.071, -0.03]], 0.0013, { c: EM, e: 0.9, r: 0.5 }); } P.line('H', [[0, 0.05], [0.004, 0.062], [-0.002, 0.075]], 0.0018, { c: EM2, e: 0.9, r: 0.5 }); },
    update(dt, t, st, k) { fm.uniforms.t.value = hm.uniforms.t.value = t; fm.uniforms.a.value = 0.8 + 0.4 * k + 0.2 * st.sig; fl.scale.set(1, 1 + 0.5 * k + 0.25 * st.sig + 0.25 * st.fly, 1); fm.uniforms.lean.value.set(0.03 * Math.sin(t * 1.3), 0, -0.1 - 0.35 * st.fly); const h = Math.max(k, st.sig, st.air * 0.35); hm.uniforms.a.value = h; for (const m of hf) { m.visible = h > 0.05; m.scale.setScalar(0.4 + 0.8 * h); } },
  });
}

// ================================================================= FROSTBYTE: glacier armour, frosted visor, breath you can see
function buildFrost() {
  const W1 = 0xe8f7ff, B1 = 0x2a6fb8, B2 = 0x0f3a74, IC = 0x6accf8, IC2 = 0x3a9ae0, SV = 0xc8d8e6, GL = 0x9ff0ff, SK = 0x8fbcd8;
  const H = makeHero({ build: 'm', scale: 1.03, mus: 1.14, sw: 0.2, hw: 0.094, armOut: 1.2 }), ICE = MT.crystal, SM = [0.28, 0.9, 0, 0];
  buildBody(H, { glove: W1, palm: 0x9ab8d0, sole: 0x16304a, boot: W1, toe: SV, toeMt: SM, curl: 0.6, bootW: 1.1, soleH: 0.03, pads: { col: SV, mt: SM } });
  const T = H.bag('suit');
  const shard = (p, d, len, r, w, c = IC) => T.add(facet(1), (x, y, z) => mixHex(c, 0xffffff, 0.3 * hash2(x * 40, z * 40)), { m: new M4().compose(p.clone().addScaledVector(d, len * 0.32), new Q().setFromUnitVectors(v3(0, 1, 0), d), v3(r, len * 0.5, r * 0.85)), flat: true, mt: ICE, w });
  // snowflake emblem in polished silver over an ice disc
  { const disc = Array.from({ length: 6 }, (_, i) => [Math.sin(i / 6 * TAU) * 0.074, Math.cos(i / 6 * TAU) * 0.074]); badge(H, T, disc, 0, 1.32, 0.008, 0.01, 0.005, SV, SM); badge(H, T, disc.map(([x, y]) => [x * 0.86, y * 0.86]), 0, 1.32, 0.017, 0.005, 0.002, B2, MT.enamel);
    const arm = [[-0.0042, 0], [-0.0042, 0.026], [-0.017, 0.037], [-0.013, 0.043], [-0.0042, 0.036], [-0.0042, 0.046], [-0.011, 0.053], [0, 0.063], [0.011, 0.053], [0.0042, 0.046], [0.0042, 0.036], [0.013, 0.043], [0.017, 0.037], [0.0042, 0.026], [0.0042, 0]]; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, c = Math.cos(a), s = Math.sin(a); T.add(conform(H, plate(arm.map(([x, y]) => [x * c - y * s, x * s + y * c]), 0.005, 0), 0, 1.32, 0.026, false, 1), 0xf4fdff, { mt: [0.2, 0.2, 0.8, 0], w: H.wTorso }); } }
  // layered chest and collar armour
  for (const s of [-1, 1]) badge(H, T, [[s * 0.07, 0.066], [s * 0.15, 0.058], [s * 0.158, -0.01], [s * 0.12, -0.055], [s * 0.066, -0.045], [s * 0.086, 0.0]], 0, 1.335, 0.007, 0.01, 0.005, W1, MT.enamel);
  sleeve(H, T, 'torso', 1.492, 1.55, (t) => 0.007 + 0.03 * t * t, W1, { mt: MT.enamel, nv: 2 }); sleeve(H, T, 'torso', 1.546, 1.556, 0.04, GL, { mt: MT.glow });
  sleeve(H, T, 'torso', 0.965, 1.01, 0.011, SV, { mt: SM }); badge(H, T, [[0, 0.036], [0.034, 0.012], [0.024, -0.03], [0, -0.05], [-0.024, -0.03], [-0.034, 0.012]], 0, 0.985, 0.014, 0.014, 0.006, IC, ICE, { w: 'hips' });
  for (const L of ['L', 'R']) { const s = L === 'L' ? 1 : -1, w = (x, y, z) => armW(L, 0.1), at = (u, a, o) => surfPt(H, 'arm' + L, u, a, o);
    pad(H, T, L, 0.05, 0.24, 1.5, 0.02, W1, { mt: MT.enamel }); pad(H, T, L, 0.19, 0.235, 1.5, 0.024, SV, { mt: SM, nv: 2, cut: 0.045 });
    // glacier shoulders: a crown of tilted crystals
    for (const [u, a, len, r, dx, dy, dz] of [[0.05, 0.1, 0.27, 0.036, 0.62, 0.9, -0.1], [0.07, 0.9, 0.18, 0.028, 0.6, 0.75, 0.5], [0.07, -0.9, 0.2, 0.03, 0.55, 0.75, -0.55], [0.12, 0.35, 0.15, 0.025, 0.95, 0.45, 0.25], [0.12, -0.45, 0.14, 0.024, 0.95, 0.4, -0.35], [0.02, 0.4, 0.17, 0.026, 0.2, 1, 0.2]]) shard(at(u, a, 0.008), v3(s * dx, dy, dz).normalize(), len, r, w);
    sleeve(H, T, 'arm' + L, 0.66, 0.99, (t) => 0.01 + 0.012 * t, W1, { nv: 3, mt: MT.enamel, dip: (a) => -0.03 * Math.cos(a) }); sleeve(H, T, 'arm' + L, 0.655, 0.682, 0.018, SV, { mt: SM, dip: (a) => -0.03 * Math.cos(a) });
    for (const [u, len] of [[0.7, 0.13], [0.79, 0.1], [0.87, 0.075]]) shard(at(u, 0, 0.012), v3(s * 0.75, 0.75, -0.1).normalize(), len, 0.017, (x, y, z) => [['fore' + L, 1]]);
    sleeve(H, T, 'leg' + L, 0.6, 0.98, (t) => 0.009 + 0.01 * Math.pow(1 - t, 2), W1, { nv: 3, mt: MT.enamel }); shin(H, T, L, 0.6, 0.92, 0.72, 0.024, SV, { mt: SM }); shard(surfPt(H, 'leg' + L, 0.56, F2, 0.012), v3(0, 0.95, 0.35).normalize(), 0.13, 0.03, (x, y, z) => [['shin' + L, 1]]);
    patch(H, T, 'leg' + L, (a, t) => [lerp(0.09, 0.34, t), lerp(-0.8, 0.8, a) * (1 - 0.45 * t)], 0.011, W1, { nu: 5, nv: 4, mt: MT.enamel });
  }
  addHead(H, { male: 1, faceLen: 1.03, jawW: 1.02, chinW: 1.06, chinProj: 1.1, cheekbone: 1.2, brow: 1.1, noseLen: 1.05, noseBridge: 0.7, eyeSize: 1.34, eyeOpen: 1.2, eyeTilt: 0.5, smile: 0.55, mouthW: 1.05, skin: SK, blush: 0x6aa8e0, blushAmt: 0.45, iris: 0x18b8e8, iris2: 0xd8ffff, irisGlow: 0.5, browCol: 0xe8f8ff, browTh: 1.3, browArch: 0.8, browTilt: 0.5, lip: 0x5a80b0, lash: 0x2a4a6a, lashAmt: 0.4, hairRoot: 0x9cc8e4 }, (hb, S) => {
    const hc = (x, y, z) => mixHex(0x2a78c0, 0xd8f2ff, sstep(0.0, 0.17, y)), im = [0.18, 0.05, 0.08, 4];
    hairCap(hb, null, hc, { vol: 0.01, mt: im });
    // frozen spikes: hard-edged, swept up and back
    for (const [az, el, x, y, z, r] of [[-0.55, 0.62, -0.02, 0.085, -0.03, 0.026], [-0.2, 0.64, 0.0, 0.12, -0.03, 0.029], [0.18, 0.62, 0.02, 0.105, -0.03, 0.028], [0.55, 0.6, 0.04, 0.075, -0.04, 0.025], [-0.8, 0.95, -0.04, 0.085, -0.06, 0.028], [0, 1.0, 0, 0.115, -0.075, 0.032], [0.8, 0.95, 0.045, 0.08, -0.06, 0.028], [-1.35, 0.55, -0.045, 0.03, -0.07, 0.025], [1.35, 0.55, 0.045, 0.03, -0.07, 0.025], [-2.2, 0.5, -0.035, 0.02, -0.07, 0.026], [2.2, 0.5, 0.035, 0.02, -0.07, 0.026], [3.14, 0.75, 0, 0.05, -0.09, 0.03], [-2.7, 0.15, -0.015, -0.03, -0.045, 0.024], [2.7, 0.15, 0.015, -0.03, -0.045, 0.024], [-1.4, 0.15, -0.012, -0.03, -0.035, 0.018], [1.4, 0.15, 0.012, -0.03, -0.035, 0.018]]) lock(hb, S, az, el, [x, y, z], r, hc, { lift: 0.008, flat: 0.7, pow: 0.95, rs: 4, n: 4, mt: im });
    // frosted visor: a swept shield pushed up from the brow, with silver ear pods
    const vr = [0.0, 0.5, 1].map((q) => Array.from({ length: 13 }, (_, i) => { const a = lerp(-1.42, 1.42, i / 12), e = Math.abs(a) / 1.42; return S(a, lerp(0.37 - 0.12 * e, 0.64 - 0.4 * e, q), 0.016 + 0.01 * q); })); hb.add(orientOut(gridG(vr), v3(0, 0, -0.1)), IC2, { mt: [0.06, 0.25, 0.25, 3] });
    for (const row of [vr[0], vr[2]]) hb.add(sweep(row, 0.0032, 5), SV, { mt: SM }); for (const s of [-1, 1]) { const e = S(s * 1.5, 0.14, 0.014); hb.add(new THREE.CylinderGeometry(0.021, 0.025, 0.014, 12), SV, { p: [e.x, e.y, e.z], r: [0, 0, F2], mt: SM }); hb.add(new THREE.CylinderGeometry(0.01, 0.01, 0.018, 10), GL, { p: [e.x, e.y, e.z], r: [0, 0, F2], mt: MT.glow }); }
  });
  const mm = flameMat(0xeafaff, 0x9cc8e0, 0x4a7898, { soft: true }), mist = cardsMesh([[0, 0, 0, 0.13, 0.24, 0, 1.15, 0], [0, 0, 0, 0.11, 0.2, 1.4, 1.1, 0]], mm); mist.position.set(0, 0.055, 0.11); H.bones.head.add(mist);
  stdPoses(H, {
    idle: { hips: [0, -0.01, 0], chest: [-0.05, 0.06, 0], head: [0.04, -0.12, 0.03], handL: { t: [-0.1, 1.17, 0.2], pole: [0.9, 1.0, -0.1], rot: [0, 0.4, 0.3] }, handR: { t: [0.1, 1.13, 0.235], pole: [-0.9, 1.0, -0.1], rot: [0, -0.4, -0.3] }, footL: { t: [0.17, 0.088, 0.02], rot: [0, 0.3, 0] }, footR: { t: [-0.17, 0.088, 0], rot: [0, -0.3, 0] } },
    sig: { hips: [0, -0.02, 0], chest: [-0.05, 0.2, 0], head: [0, -0.15, 0], handR: { t: [-0.24, 1.5, 0.36], pole: [-0.9, 0.95, -0.4], rot: [0, 0.4, 2.7] }, handL: { t: [0.34, 0.96, -0.04], pole: [0.9, 1.1, -0.6], rot: [0, 0, -0.4] }, footL: { t: [0.17, 0.088, 0.1], rot: [0, 0.2, 0] }, footR: { t: [-0.17, 0.088, -0.08], rot: [0, -0.4, 0] } },
    fly: POSE.fist(0.11), cast: POSE.push(0.13), castFly: POSE.cfPunch(),
  });
  return assemble(H, {
    id: 'frostbyte', gloveColor: IC, glowBase: 0.9, sheen: 0xd0f4ff, sheenAmt: 0.45,
    paint(P) {
      P.base('TAL', B1, { c2: B2, r: 0.5 }); P.fill('F', [[0.07, 1.26], [0.3, 1.33], [0.3, 0.97], [0.085, 0.97], [0.1, 1.12]], { c: B2, r: 0.6, h: -8, edge: true }); P.tailor({ st: 0x8cc8f0, dark: 0x021a3a });
      for (const y of [1.2, 1.15, 1.1, 1.05]) P.line('F', [[-0.07, y + 0.012], [0, y - 0.012], [0.07, y + 0.012]], 0.005, { c: GL, e: 0.9, r: 0.4, h: 10, edge: true, sym: false });
      P.line('B', [[0, 1.46], [0, 1.0]], 0.012, { c: SV, r: 0.3, m: 0.9, round: true, sym: false }); for (const y of [1.4, 1.3, 1.2, 1.1]) P.line('B', [[0, y], [0.05, y + 0.03], [0.1, y + 0.025]], 0.006, { c: GL, e: 0.9, r: 0.4, h: 10, edge: true });
      P.line('L', [[0.36, 0], [0.55, 0.3]], 0.007, { c: GL, e: 0.9, r: 0.4, edge: true }); P.line('A', [[0.28, 0], [0.62, 0]], 0.007, { c: GL, e: 0.9, r: 0.4, edge: true });
      // hoarfrost creeping up from the boots and gloves
      for (let i = 0; i < 90; i++) { const a = (hash2(i, 3) - 0.5) * 6.2, l = hash2(i, 4); P.soft('L', [[0.62, a], [0.62 - 0.2 * l, a + 0.2 * (hash2(i, 5) - 0.5)]], 0.007, 0xf0fbff, 0.6); P.soft('A', [[0.68, a], [0.68 - 0.14 * l, a + 0.2 * (hash2(i, 6) - 0.5)]], 0.006, 0xf0fbff, 0.6); }
      P.neckSkin(H.F, 1.54);
    },
    face(P) { for (let i = 0; i < 46; i++) { const s = i % 2 ? 1 : -1, q = hash2(i, 41), x = s * (0.052 + 0.018 * hash2(i, 42)), y = lerp(-0.07, 0.05, q), a = hash2(i, 43) * PI; P.line('H', [[x - Math.cos(a) * 0.004, y - Math.sin(a) * 0.004], [x + Math.cos(a) * 0.004, y + Math.sin(a) * 0.004]], 0.0008, { c: 0xffffff, a: 0.75, r: 0.25 }); } },
    update(dt, t, st, k) { mm.uniforms.t.value = t; const b = Math.max(0, Math.sin(t * 1.6)); mm.uniforms.a.value = (0.75 * b * b + 1.4 * k) * (1 - 0.6 * st.fly); mist.scale.setScalar(0.65 + 0.55 * b + 1.6 * k); },
  });
}

// ================================================================= BOING: squash, stretch, sproing
function helix(A, B, R, turns, n) { const d = B.clone().sub(A), l = d.length(), q = new Q().setFromUnitVectors(v3(0, 1, 0), d.normalize()), p = []; for (let i = 0; i <= n; i++) { const u = i / n, a = u * turns * TAU; p.push(v3(Math.cos(a) * R(u), u * l, Math.sin(a) * R(u)).applyQuaternion(q).add(A)); } return p; }
function buildBoing() {
  const OR = 0xff5a1e, OR2 = 0xe03a0a, PK = 0xff3d96, YE = 0xffc21a, TE = 0x10c4c0, WH = 0xfff6ea, SK = 0xf2bd94;
  const H = makeHero({ build: 'm', scale: 0.93, mus: 1.05, sw: 0.186, hw: 0.1, armOut: 1.5, prims: (H) => { const r = musclePrims(H); r.T.push(EP(0, 1.08, 0.035, 0.152, 0.155, 0.125, 0.05), EP(0, 0.95, 0, 0.158, 0.1, 0.12, 0.05)); return r; } });
  const RB = [0.24, 0.02, 0, 0];
  buildBody(H, { glove: YE, palm: OR, sole: TE, boot: PK, toe: WH, bootMt: RB, toeMt: RB, gloveMt: RB, curl: 0.45, handScale: 1.28, fingers: 1.28, bootW: 1.5, soleH: 0.05, bodyKind: KIND.smooth });
  const T = H.bag('suit'), GLO = [0.22, 0.02, 0, 0];
  // spring emblem: a real raised coil on a round badge
  { const disc = Array.from({ length: 22 }, (_, i) => [Math.sin(i / 22 * TAU) * 0.082, Math.cos(i / 22 * TAU) * 0.082]); badge(H, T, disc, 0, 1.3, 0.006, 0.012, 0.005, WH, GLO); badge(H, T, disc.map(([x, y]) => [x * 0.86, y * 0.86]), 0, 1.3, 0.016, 0.006, 0.002, TE, GLO);
    const c = frontPt(H, 0, 1.3, 0.03), n = 34, p = []; for (let i = 0; i <= n; i++) { const u = i / n, a = u * 4.5 * TAU; p.push(v3(c.x + Math.cos(a) * 0.03, c.y - 0.044 + 0.088 * u, c.z + 0.012 + Math.sin(a) * 0.013)); } T.add(sweep(p, 0.0052, 4), YE, { mt: MT.gold, w: H.wTorso }); }
  sleeve(H, T, 'torso', 0.95, 1.005, 0.012, YE, { mt: GLO, nv: 2 }); { const p = frontPt(H, 0, 0.978, 0.02); blob(T, [p.x, p.y, p.z], [0.036, 0.036, 0.016], PK, 14, 8, { mt: GLO, w: 'hips' }); blob(T, [p.x, p.y, p.z + 0.012], [0.02, 0.02, 0.01], WH, 10, 6, { mt: GLO, w: 'hips' }); }
  sleeve(H, T, 'torso', 1.5, 1.535, 0.014, YE, { mt: GLO });
  for (const L of ['L', 'R']) { const s = L === 'L' ? 1 : -1, J = H.J, A = J['foot' + L], bw = 'foot' + L;
    { const p = surfPt(H, 'arm' + L, 0.09, 0, 0); blob(T, [p.x - s * 0.02, p.y - 0.004, p.z], [0.066, 0.055, 0.074], YE, 14, 8, { mt: GLO, w: (x, y, z) => armW(L, 0.1) }); }
    // spring coils on the forearms
    { const a = J['fore' + L].clone().lerp(J['hand' + L], 0.18), b = J['fore' + L].clone().lerp(J['hand' + L], 0.82); T.add(sweep(helix(a, b, () => 0.06, 4, BUILD.lod ? 28 : 36), 0.0078, 4), WH, { mt: MT.steel, w: 'fore' + L }); }
    for (const [u, g] of [[0.63, 0.013], [0.94, 0.017]]) sleeve(H, T, 'arm' + L, u, u + 0.045, g, YE, { mt: GLO });
    // boots: fat cuffs, side bolts, and a coil under each heel
    for (const [y, r, c] of [[0.215, 0.083, WH], [0.262, 0.079, YE], [0.306, 0.073, WH]]) T.add(torusG(r, 0.026, 6, 12), c, { p: [A.x, y, A.z + 0.004], r: [F2, 0, 0], mt: GLO, w: 'shin' + L });
    for (const q of [-1, 1]) T.add(new THREE.CylinderGeometry(0.03, 0.03, 0.014, 14), YE, { p: [A.x + q * 0.079, 0.1, A.z], r: [0, 0, F2], mt: MT.gold, w: bw });
    blob(T, [surfPt(H, 'leg' + L, 0.5, F2, 0).x, 0.51, surfPt(H, 'leg' + L, 0.5, F2, 0).z], [0.05, 0.058, 0.026], YE, 12, 7, { mt: GLO, w: (x, y, z) => legW(L, 0.5) });
  }
  addHead(H, { male: 0.6, faceLen: 0.94, faceW: 1.1, jawW: 1.06, chinW: 0.9, cheek: 0.8, brow: 0.6, noseW: 1.2, noseLen: 0.8, noseProj: 1.25, noseBridge: 0.2, mouthW: 1.35, smile: 1.35, open: 0.45, teeth: true, eyeSize: 1.55, eyeOpen: 1.4, earSize: 1.25, browUp: 0.6, skin: SK, blush: 0xff6a5a, blushAmt: 0.7, iris: 0x18a89a, iris2: 0x9af8e0, browCol: 0xd8481a, browTh: 1.3, browArch: 1.2, lip: 0xd06a5a, lash: 0x4a2010, lashAmt: 0.4, freckles: 0xc8784a, hairRoot: 0xe8501a }, (hb, S) => {
    hairCap(hb, null, (x, y) => mixHex(0xc83c0c, 0xff8a3a, sstep(-0.02, 0.12, y)), { vol: 0.012 });
    // corkscrew curls that behave like springs
    for (let i = 0; i < 13; i++) { const az = i < 5 ? lerp(-0.8, 0.8, i / 4) : i < 10 ? lerp(-2.4, 2.4, (i - 5) / 4) : (i - 11) * 1.4, el = i < 5 ? 0.66 : i < 10 ? 0.72 : 1.2, a = S(az, el, 0), n = a.clone().normalize(), b = a.clone().addScaledVector(n, 0.075 + 0.025 * hash2(i, 3)).add(v3(0, 0.016, 0)); hb.add(sweep(helix(a, b, (u) => 0.0165 * (1 - 0.25 * u), 2.6, BUILD.lod ? 12 : 17), (u) => 0.0072 * (1 - 0.5 * u * u), 3), i % 3 ? 0xff7a2a : 0xff9a4a, { mt: [0.4, 0, 0, 0] }); }
    // sweatband
    const bd = Array.from({ length: 25 }, (_, i) => S(-PI + i / 24 * TAU, 0.42 - 0.08 * Math.abs(-1 + i / 12), 0.012)); hb.add(sweep(bd, 0.0135, 6, 0.45, { ref: v3(0, 1, 0) }), TE, { mt: MT.cloth });
  }, { scale: 1.16 });
  stdPoses(H, {
    idle: { hips: [0, -0.05, 0], chest: [-0.04, 0, 0.03], head: [-0.02, 0.06, 0.06], handL: { t: [0.4, 1.12, 0.16], pole: [0.9, 1.0, -0.5], rot: [0, 0, 0.6] }, handR: { t: [-0.4, 1.12, 0.16], pole: [-0.9, 1.0, -0.5], rot: [0, 0, -0.6] }, footL: { t: [0.17, 0.088, 0.03], rot: [0, 0.4, 0] }, footR: { t: [-0.17, 0.088, 0.03], rot: [0, -0.4, 0] } },
    sig: { hips: [0, 0.02, 0], chest: [-0.12, 0, 0], head: [-0.05, 0, 0], handL: { t: [0.4, 1.82, 0.05], pole: [0.9, 1.4, -0.4], rot: [0, 0, 0] }, handR: { t: [-0.4, 1.82, 0.05], pole: [-0.9, 1.4, -0.4], rot: [0, 0, 0] }, footL: { t: [0.25, 0.14, 0.02], rot: [0.2, 0.5, 0.2] }, footR: { t: [-0.25, 0.14, 0.02], rot: [0.2, -0.5, -0.2] } },
    fly: POSE.fist(0.12), cast: POSE.punch(), castFly: POSE.cfPunch(),
  });
  let y = 0, v = 0; const wp = v3(0, 0, 0), pv = v3(0, 0, 0);
  return assemble(H, {
    id: 'boing', gloveColor: YE, glowBase: 0.5, sheen: 0xffd0b0, sheenAmt: 0.25,
    paint(P) {
      P.base('TAL', OR, { c2: OR2, r: 0.24 });
      P.fill('F', [[0.115, 1.5], [0.32, 1.5], [0.32, 0.9], [0.11, 0.9], [0.135, 1.1], [0.1, 1.28]], { c: PK, r: 0.24, h: 6, edge: true }); P.fill('B', [[0.115, 1.5], [0.32, 1.5], [0.32, 0.9], [0.11, 0.9], [0.125, 1.1], [0.1, 1.28]], { c: PK, r: 0.24, h: 6, edge: true });
      P.line('F', [[0.115, 1.5], [0.1, 1.28], [0.135, 1.1], [0.11, 0.9]], 0.011, { c: YE, r: 0.24, round: true, sm: true }); P.line('B', [[0.115, 1.5], [0.1, 1.28], [0.125, 1.1], [0.11, 0.9]], 0.011, { c: YE, r: 0.24, round: true, sm: true });
      // bouncy hoops round every limb
      for (let i = 0; i < 4; i++) { P.band('A', 0.2 + i * 0.105, 0.25 + i * 0.105, { c: i % 2 ? YE : PK, r: 0.24, h: 16, edge: true }); P.band('L', 0.13 + i * 0.13, 0.19 + i * 0.13, { c: i % 2 ? YE : PK, r: 0.24, h: 16, edge: true }); }
      for (const q of [1.2, 1.12, 1.04]) P.soft('F', [[-0.06, q], [0, q - 0.006], [0.06, q]], 0.02, 0xffffff, 0.16, { sym: false });
      P.neckSkin(H.F, 1.52);
    },
    expr(ex, st, k, t) { ex.jaw += 0.3 * Math.min(1, Math.abs(v) * 0.4); },
    onCast() { v += 5; },
    update(dt, t, st, k) { // damped spring: every start, stop and hop rings through the whole body
      wp.setFromMatrixPosition(H.group.matrixWorld); const vy = dt > 0 ? clamp((wp.y - pv.y) / dt, -6, 6) : 0; pv.copy(wp); const hop = st.sig > 0.05 ? Math.abs(Math.sin(t * 4.6)) : 0;
      const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n; for (let i = 0; i < n; i++) { v += (-170 * y - 7.5 * v + vy * 4 + (st.sig > 0.05 ? 34 * Math.cos(t * 9.2) * st.sig : 0)) * h; y += v * h; } y = clamp(y, -0.32, 0.42);
      const s = H.P.scale, q = 1 + y + 0.022 * Math.sin(t * 3.1) * (1 - st.fly) + 0.06 * st.fly; H.root.scale.set(s / Math.sqrt(q), s * q, s / Math.sqrt(q)); H.root.position.y = hop * 0.28 * st.sig * (1 - st.air); },
  });
}

// ================================================================= ZIPP: lightning runner
const BOLT = [[0.012, 0.09], [-0.046, -0.012], [-0.008, -0.008], [-0.026, -0.092], [0.044, 0.02], [0.006, 0.014], [0.042, 0.09]];
function buildZipp() {
  const CH = 0x16181f, CH2 = 0x08090d, VO = 0xe4ff1c, VO2 = 0xa8d400, CY = 0x3ae8ff, SV = 0xb8c4d0, SK = 0xd89a6c;
  const H = makeHero({ build: 'm', scale: 0.97, mus: 0.92, sw: 0.178, hw: 0.088, waist: 0.9 }), CB = [0.26, 0.5, 0, 0], GL = [0.35, 0, 1.4, 0];
  buildBody(H, { glove: CH, palm: VO2, sole: CY, boot: VO, toe: CH, bootMt: [0.3, 0.1, 0, 0], toeMt: CB, curl: 0.9, bootW: 0.94, soleH: 0.028, pads: { col: VO, mt: MT.enamel } });
  const T = H.bag('suit');
  badge(H, T, BOLT.map(([x, y]) => [x * 1.35, y * 1.2]), 0, 1.3, 0.006, 0.012, 0.006, CB[0] ? CH2 : CH, CB); badge(H, T, BOLT.map(([x, y]) => [x * 1.05, y]), 0, 1.3, 0.018, 0.008, 0.003, CY, GL);
  sleeve(H, T, 'torso', 1.49, 1.548, (t) => 0.006 + 0.01 * t, CH, { mt: CB, nv: 2 }); sleeve(H, T, 'torso', 1.542, 1.552, 0.0165, VO, { mt: MT.enamel });
  for (const s of [-1, 1]) { const p = backPt(H, s * 0.07, 1.36, 0.012); T.add(plate([[0, 0.05], [0.02, 0.03], [0.026, -0.1], [0, -0.17], [-0.014, -0.06]], 0.016, 0.004), CH, { p: [p.x, p.y, p.z], r: [0.12, s * 0.35, s * 0.15], mt: CB, w: 'chest' }); T.add(plate([[0, 0.034], [0.012, 0.02], [0.016, -0.08], [0, -0.13], [-0.008, -0.05]], 0.008, 0.002), CY, { p: [p.x, p.y, p.z - 0.012], r: [0.12, s * 0.35, s * 0.15], mt: GL, w: 'chest' }); }
  for (const L of ['L', 'R']) { const s = L === 'L' ? 1 : -1;
    pad(H, T, L, 0.07, 0.25, 1.2, 0.014, VO, { mt: MT.enamel, taper: 0.55, cut: 0.0 }); pad(H, T, L, 0.12, 0.2, 0.7, 0.02, CH, { mt: CB, taper: 0.4, cut: 0 });
    sleeve(H, T, 'arm' + L, 0.72, 0.99, (t) => 0.005 + 0.008 * t, CH, { nv: 2, mt: CB }); // elbow and heel blades
    const fin = (key, u, a, len, h, c, mt, w) => { const p = surfPt(H, key, u, a, -0.004), n = surfPt(H, key, u, a, 0.05).sub(p).normalize(), up = v3(0, 1, 0).addScaledVector(n, -n.y).normalize(), x = new V3().crossVectors(up, n); T.add(plate([[-len * 0.35, 0], [len * 0.65, h], [len * 0.45, 0]], 0.007, 0.002), c, { m: new M4().makeBasis(up, n, x.negate()).setPosition(p), mt, w }); };
    fin('arm' + L, 0.78, -0.5, 0.17, 0.05, VO, MT.enamel, 'fore' + L); fin('leg' + L, 0.8, BK, 0.2, 0.06, VO, MT.enamel, 'shin' + L); fin('leg' + L, 0.88, BK - 0.35, 0.15, 0.045, CY, GL, 'shin' + L);
    sleeve(H, T, 'leg' + L, 0.62, 0.98, (t) => 0.006 + 0.006 * Math.pow(1 - t, 2), VO, { nv: 3, mt: [0.3, 0.1, 0, 0], dip: (a) => -0.05 * Math.max(0, Math.sin(a)) }); shin(H, T, L, 0.62, 0.93, 0.6, 0.016, CH, { mt: CB, taper: 0.7 });
    patch(H, T, 'leg' + L, (a, t) => [lerp(0.445, 0.545, t), F2 + lerp(-0.7, 0.7, a) * (1 - 0.6 * t)], 0.014, VO, { nu: 4, nv: 3, mt: MT.enamel });
  }
  sleeve(H, T, 'torso', 0.968, 0.996, 0.007, VO, { mt: MT.enamel }); badge(H, T, [[0, 0.018], [0.04, 0.006], [0.02, -0.03], [-0.02, -0.03], [-0.04, 0.006]], 0, 0.982, 0.01, 0.008, 0.003, SV, MT.steel, { w: 'hips' });
  addHead(H, { male: 0.8, faceLen: 0.99, faceW: 0.96, jawW: 0.9, chinW: 0.92, chinProj: 1.05, cheekbone: 1.15, brow: 0.8, noseLen: 0.95, noseProj: 1.05, mouthW: 1.15, smile: 1.1, open: 0.12, teeth: true, eyeSize: 1.4, eyeOpen: 1.25, eyeTilt: 0.9, browTilt: 0.8, skin: SK, blush: 0xd8604a, blushAmt: 0.35, iris: 0x18a0d8, iris2: 0xa8ffff, irisGlow: 0.35, browCol: 0x3a3028, browTh: 1.1, browArch: 0.7, lip: 0xb0604e, lash: 0x1a1210, lashAmt: 0.5, hairRoot: 0x8a8f9a }, (hb, S) => {
    const hc = (x, y, z) => mixHex(mixHex(0x9098a8, 0xffffff, sstep(-0.02, 0.1, y)), 0x4ae0ff, sstep(-0.12, -0.24, z)); hairCap(hb, null, (x, y) => mixHex(0x6a7280, 0xe8eef6, sstep(-0.04, 0.12, y)), { vol: 0.009 });
    // wind-tunnel hair, pulled straight back into blades
    for (const [az, el, x, y, z, r] of [[-0.6, 0.66, -0.02, 0.055, -0.13, 0.024], [-0.22, 0.68, -0.005, 0.085, -0.15, 0.027], [0.18, 0.68, 0.01, 0.075, -0.15, 0.027], [0.58, 0.66, 0.025, 0.05, -0.13, 0.024], [-0.9, 1.0, -0.02, 0.055, -0.16, 0.028], [0, 1.05, 0, 0.085, -0.19, 0.032], [0.9, 1.0, 0.02, 0.05, -0.16, 0.028], [-1.3, 0.5, -0.012, 0.012, -0.15, 0.025], [1.3, 0.5, 0.012, 0.012, -0.15, 0.025], [-1.9, 0.62, -0.01, 0.03, -0.15, 0.028], [1.9, 0.62, 0.01, 0.03, -0.15, 0.028], [3.14, 0.75, 0, 0.03, -0.14, 0.032], [-2.5, 0.25, -0.005, 0.0, -0.1, 0.026], [2.5, 0.25, 0.005, 0.0, -0.1, 0.026], [3.14, 0.1, 0, -0.01, -0.09, 0.026], [-1.4, 0.12, 0, -0.012, -0.075, 0.017], [1.4, 0.12, 0, -0.012, -0.075, 0.017]]) lock(hb, S, az, el, [x, y, z], r, hc, { lift: 0.016, flat: 0.45, pow: 0.85, n: 5 });
    // racing goggles up on the hairline
    const bd = Array.from({ length: 21 }, (_, i) => { const a = -PI + i / 20 * TAU; return S(a, 0.5 - 0.2 * Math.abs(a) / PI, 0.02); }); hb.add(sweep(bd, 0.0085, 5, 0.4, { ref: v3(0, 1, 0) }), CH, { mt: MT.rubber });
    for (const s of [-1, 1]) { const c = S(s * 0.32, 0.5, 0.027), n = c.clone().normalize().add(v3(0, -0.1, 0.35)).normalize(), m = new M4().compose(c, new Q().setFromUnitVectors(v3(0, 0, 1), n), v3(1.22, 0.88, 1)); hb.add(torusG(0.029, 0.0075, 6, 16), VO, { m, mt: MT.enamel }); hb.add(sphG(14, 8), CY, { m: m.clone().multiply(new M4().makeScale(0.029, 0.029, 0.011)), mt: [0.04, 0.3, 0.45, 3] }); }
    { const c = S(0, 0.48, 0.028); hb.add(sboxG(0.02, 0.011, 0.012, 4, 6), CH, { p: [c.x, c.y, c.z], mt: CB }); }
  });
  // afterimage trail: streamers of light that stretch out behind him
  const pos = [], col = [], ix = [], src = [[0, 1.75, 0.03], [0.17, 1.42, 0.026], [-0.17, 1.42, 0.026], [0.27, 1.05, 0.022], [-0.27, 1.05, 0.022], [0.12, 0.6, 0.02], [-0.12, 0.6, 0.02], [0.1, 0.12, 0.034], [-0.1, 0.12, 0.034], [0, 1.2, 0.05]], c1 = new THREE.Color(CY), c2 = new THREE.Color(VO);
  src.forEach(([x, y, r], j) => { const cc = j % 3 ? c1 : c2; for (const vert of [0, 1]) { const b = pos.length / 3; for (let i = 0; i <= 8; i++) { const u = i / 8, w = r * (1 - u * 0.75), zg = i > 0 && i < 8 ? (i % 2 ? 1 : -1) * 0.014 : 0, a = (1 - u) ** 1.6 * sstep(0, 0.12, u) * 0.75; for (const s of [-1, 1]) { pos.push(x + (vert ? zg : s * w + zg), y + (vert ? s * w + zg : zg), -0.05 - u); col.push(cc.r * a, cc.g * a, cc.b * a); } if (i < 8) { const q = b + i * 2; ix.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } } } });
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); sg.setIndex(ix);
  const sm = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), sk = new THREE.Mesh(sg, sm); sk.frustumCulled = false; sk.visible = false; sk.userData.matLocked = true; H.root.add(sk);
  stdPoses(H, {
    idle: { hips: [0.0, -0.03, 0.02], hipsR: [0.05, -0.15, 0.03], chest: [0.08, 0.12, 0], head: [-0.1, 0.05, 0.04], handL: { t: [0.27, 1.12, 0.2], pole: [0.7, 0.9, -0.7], rot: [0, 0, 0.3] }, handR: { t: [-0.27, 1.02, -0.08], pole: [-0.7, 1.1, -0.8], rot: [0, 0, -0.2] }, footL: { t: [0.12, 0.088, -0.1], rot: [0.12, 0.2, 0] }, footR: { t: [-0.11, 0.088, 0.13], rot: [0, -0.15, 0] } },
    sig: { hips: [0, -0.13, 0.03], hipsR: [0.35, 0, 0], chest: [0.25, 0.1, 0], head: [-0.5, -0.05, 0], handL: { t: [0.2, 1.2, 0.36], pole: [0.8, 0.9, -0.3], rot: [0, 0, 0.6] }, handR: { t: [-0.3, 0.86, -0.3], pole: [-0.6, 1.2, -0.9], rot: [0.4, 0, 0] }, footL: { t: [0.11, 0.16, -0.36], rot: [0.7, 0, 0] }, footR: { t: [-0.11, 0.088, 0.2], rot: [0, 0, 0] } },
    fly: POSE.swept(0.24), cast: POSE.punch(), castFly: POSE.cfPunch(),
  });
  let on = false, a = 0;
  return assemble(H, {
    id: 'zipp', gloveColor: VO, glowBase: 1.1, sheen: 0x8af0ff, sheenAmt: 0.3, knit: 0.8,
    paint(P) {
      P.base('TAL', CH, { c2: CH2, r: 0.42 });
      P.fill('F', [[0.0, 1.5], [0.16, 1.5], [0.08, 1.2], [0.05, 1.06], [0, 0.99]], { c: 0x2a2f3a, r: 0.5, h: -6, edge: true }); P.fill('F', [[0.19, 1.35], [0.12, 1.18], [0.1, 1.03], [0.3, 1.03], [0.3, 1.35]], { c: VO, c2: VO2, r: 0.32, m: 0.35, h: 8, edge: true }); P.fill('B', [[0.19, 1.35], [0.12, 1.18], [0.1, 1.03], [0.3, 1.03], [0.3, 1.35]], { c: VO, c2: VO2, r: 0.32, m: 0.35, h: 8, edge: true });
      P.tailor({ st: 0x5a6a7a, dark: 0x000000, a: 0.7 });
      const g = { c: CY, e: 1, r: 0.35, h: 14, edge: true }, bz = (ch, p, w = 0.0075) => P.line(ch, p, w, g);
      bz('F', [[0.13, 1.46], [0.105, 1.34], [0.125, 1.32], [0.07, 1.18], [0.088, 1.165], [0.052, 1.02]]); bz('B', [[0.12, 1.46], [0.08, 1.3], [0.1, 1.28], [0.045, 1.02]]);
      for (const o of [0, PI]) bz('L', [[0.05, 0.1 + o], [0.17, 0.3 + o], [0.18, 0.05 + o], [0.34, 0.28 + o], [0.35, 0.02 + o], [0.6, 0.3 + o]], 0.008); P.band('L', 0.62, 1.01, { c: VO, r: 0.3, m: 0.35, h: 0 });
      bz('A', [[0.27, 0.25], [0.38, -0.2], [0.39, 0.15], [0.52, -0.3], [0.53, 0.05], [0.72, -0.25]], 0.0075);
      // aero dimples on the thighs, like a golf ball
      for (let i = 0; i < 7; i++) for (let j = 0; j < 9; j++) { const u = 0.12 + i * 0.045, q = 0.85 + (j + (i % 2) * 0.5) * 0.17; P.line('L', [[u, q], [u + 0.001, q]], 0.011, { h: -22, c: 0x000000, a: 0.25 }); }
      P.neckSkin(H.F, 1.54);
    },
    face(P) { for (const s of [1, -1]) P.line('H', [[s * 0.066, -0.012], [s * 0.05, -0.026], [s * 0.056, -0.028], [s * 0.04, -0.044]], 0.0026, { c: CY, e: 0.9, r: 0.4 }); },
    overlay(t, dt, st) { if (st.sig > 0.02) { const q = Math.sin(t * 17) * st.sig; H.bones.thighL.rotateX(0.5 * q); H.bones.thighR.rotateX(-0.5 * q); H.bones.armL.rotateX(-0.55 * q); H.bones.armR.rotateX(0.55 * q); } },
    update(dt, t, st, k) { const w = Math.max(on ? 1 : 0, k, st.sig * 0.8); a += (w - a) * Math.min(1, dt * 7); sk.visible = a > 0.02; sm.opacity = a * (0.75 + 0.25 * Math.sin(t * 37)); sk.scale.set(1 + 0.03 * Math.sin(t * 41), 1, 0.2 + a * 1.5 + 0.1 * Math.sin(t * 29)); const f = st.fly * PI / 2; sk.rotation.x = -f; sk.position.set(0, f > 0.01 ? 0.95 * Math.sin(f) * 1 : 0, f > 0.01 ? 1.0 * Math.sin(f) : 0); H.mats.suit.userData.U.uGlow.value *= 0.75 + 0.5 * frac(t * 1.4) ** 3 + a * 0.8; },
    api: { streak(x = true) { on = !!x; } },
  });
}

export const HEROES_C = {
  zman: { name: 'Z-Man', tagline: 'Strong enough to lift a truck. Kind enough to carry your groceries.', build: buildZman },
  gloop: { name: 'Gloop', tagline: 'One hundred percent slime. Zero percent bones. Please return his duck.', build: buildGloop },
  kindle: { name: 'Kindle', tagline: 'Warm heart. Extremely warm hands.', build: buildKindle },
  frostbyte: { name: 'Frostbyte', tagline: 'Stays cool so everyone else can chill.', build: buildFrost },
  boing: { name: 'Boing', tagline: 'Falls down seven times, bounces back eight.', build: buildBoing },
  zipp: { name: 'Zipp', tagline: 'Already back before you finish reading this.', build: buildZipp },
};
