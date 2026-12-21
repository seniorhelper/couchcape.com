// CouchCape heroes B: fold (Origa), tinker (Tinker Red), starling (Starling).
// Built on hero-kit.js: one skeleton per hero, smooth skinned body, stylized face, idle / hover / fly / cast poses.
// 100% procedural three.js (r160). build() -> { group, update(dt, t), cast(), gloveColor }
import * as THREE from 'three';
import {
  TAU, clamp, lerp, sstep, mixHex, shade, v3, hash2, sphG, sboxG, blob, limb, sweep, curvePts, plate, basis,
  makeHero, buildBody, hairCap, lock, torsoBand, torsoLine, torsoPt, torsoW, limbLine, limbSleeve, limbAxis,
  chainWeight, definePose, waveChain, assemble, stdMat, Bag, cape, addHead, stdPoses,
} from './hero-kit.js';

const { Vector3: V3, Matrix4: M4, Quaternion: Q, Euler: E } = THREE;
const OUT = 0;
// matrix sitting on the torso surface (z axis = outward normal, y = up), for plates and badges
function onTorso(H, y, a, off, rx = 0) {
  const p = torsoPt(H, y, a, off), n = v3(Math.sin(a), 0, Math.cos(a)), x = new V3().crossVectors(v3(0, 1, 0), n).normalize();
  const m = basis(x, v3(0, 1, 0), n, p); if (rx) m.multiply(new M4().makeRotationX(rx)); return m;
}
function star5(r, ri = 0.45) { const pts = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, rr = i % 2 ? r * ri : r; pts.push([Math.sin(a) * rr, Math.cos(a) * rr]); } return pts; }
// flat paper panel through points (triangle fan), double-sided via material
function panel(pts) { const pos = []; for (let i = 1; i < pts.length - 1; i++) pos.push(...pts[0].toArray(), ...pts[i].toArray(), ...pts[i + 1].toArray()); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; }

// ================================================================= 5. FOLD (Origa)
function buildFold() {
  const CH = 0x2b2b35, CH2 = 0x1a1a22, IV = 0xfffaf0, IV2 = 0xe6dcc8, CORAL = 0xff7f66, CORAL2 = 0xe2563e, PEACH = 0xffc2a0, GLOW = 0xff7a55;
  const SK = 0xf7d4bc, SK2 = 0xe0a88a;
  const H = makeHero({ build: 'f', scale: 0.95, sw: 0.168, hw: 0.088 });
  buildBody(H, {
    skin: SK, glove: IV, palm: IV2, sole: CH2, curl: 0.35,
    suit(x, y, z, part, nx, ny, nz) {
      const ax = Math.abs(x);
      if (part === 'neck') return y > 1.47 ? mixHex(SK, SK2, 0.15) : CH;
      let c = mixHex(CH, CH2, clamp(-nz * 0.5 + 0.1) * 0.6);
      if (part === 'torso' && z > 0 && y > 1.04) {
        const lap = ax - 0.018 < (y - 1.04) * 0.55 && ax > 0.018; // folded paper lapels
        if (lap) c = x > 0 ? mixHex(IV, IV2, sstep(1.42, 1.1, y) * 0.4) : mixHex(IV2, 0xcfc2a8, sstep(1.42, 1.1, y) * 0.4);
        if (ax <= 0.018 && y < 1.42) c = CORAL;
      }
      if (part === 'shoulder') c = mixHex(IV, IV2, clamp(-ny) * 0.6);
      if (part === 'leg' && nz > 0.5 && y > 0.6 && y < 0.82) c = mixHex(CH, IV2, 0.08);
      return c;
    },
    boot(x, y, z) { return z > 0.12 && y < 0.1 ? CORAL : mixHex(IV, IV2, sstep(0.3, 0.05, y) * 0.6); },
  });
  const T = H.bag('trim'); T.w = torsoW;
  T.add(torsoBand(H, 0.985, 1.02, 0.008, CORAL), CORAL, { w: torsoW });
  // folded paper skirt panels around the hips
  for (let i = 0; i < 7; i++) {
    const a = lerp(1.0, TAU - 1.0, i / 6), top = torsoPt(H, 0.99, a, 0.014), bot = torsoPt(H, 0.84, a, 0.065), n = v3(Math.sin(a), 0, Math.cos(a)), t = new V3().crossVectors(v3(0, 1, 0), n).normalize();
    const w = 0.05, p0 = top.clone().addScaledVector(t, -w), p1 = top.clone().addScaledVector(t, w), p2 = bot.clone().addScaledVector(t, w * 1.25).add(v3(0, 0.03, 0)), p3 = bot.clone().addScaledVector(t, -w * 1.25).add(v3(0, 0.03, 0)), tip = bot.clone().addScaledVector(n, 0.02).add(v3(0, -0.01, 0));
    const wfn = (x, y, z) => { const side = x > 0 ? 'L' : 'R', k = sstep(0.97, 0.82, y) * 0.6; return [['hips', 1 - k], ['thigh' + side, k]]; };
    T.add(panel([p0, p1, p2, tip, p3]), i % 2 ? IV : IV2, { flat: true, w: wfn });
    T.add(sweep([p3, tip, p2], 0.004, 4, 1), CORAL, { w: wfn });
  }
  for (const L of ['L', 'R']) {
    const s = L === 'L' ? 1 : -1, sp = H.J['arm' + L];
    const m = new M4().compose(v3(sp.x + s * 0.025, sp.y + 0.035, sp.z), new Q().setFromEuler(new E(0, 0, -s * 0.55)), v3(1, 1, 1));
    T.add(new THREE.ConeGeometry(0.085, 0.07, 4, 1), (x, y) => mixHex(IV, IV2, clamp((sp.y - y) * 12)), { m: m.clone().multiply(new M4().makeRotationY(Math.PI / 4)).multiply(new M4().makeScale(1, 1, 0.9)), flat: true, w: (x, y, z) => [['arm' + L, 0.75], ['clav' + L, 0.25]] });
    limbSleeve(H, T, 'arm' + L, 0.62, 0.99, (t) => 0.006 + 0.014 * t, (x, y, z) => mixHex(IV, IV2, 0.5 + 0.5 * Math.sin(y * 90)), 5, 4, 0.9);
    limbSleeve(H, T, 'leg' + L, 0.62, 0.66, 0.02, CORAL, 5, 1, 0.9);
    limbSleeve(H, T, 'leg' + L, 0.46, 0.57, 0.01, IV, 5, 2, 0.9);
  }
  const G = H.bag('glow');
  for (const L of ['L', 'R']) { limbLine(H, G, 'leg' + L, 0.08, 0.45, OUT, 0.0038, GLOW, 10); limbLine(H, G, 'arm' + L, 0.12, 0.6, OUT, 0.0034, GLOW, 10); }
  for (const s of [-1, 1]) torsoLine(H, G, [[1.03, s * 1.5], [1.2, s * 1.62], [1.4, s * 1.45]], 0.0036, GLOW, 14, 0.006);
  // origami wings on two-bone chains
  const wings = {};
  for (const s of [1, -1]) {
    const L = s > 0 ? 'L' : 'R', r0 = v3(s * 0.06, 1.37, -0.15), e0 = v3(s * 0.3, 1.5, -0.21), t0 = v3(s * 0.6, 1.66, -0.25);
    const nm = H.addChain('wing' + L, 'chest', [r0, e0]); wings[L] = nm;
    const B = H.bag('wing');
    const lo0 = v3(s * 0.07, 1.06, -0.17), lo1 = v3(s * 0.36, 1.14, -0.24), cr0 = r0.clone().lerp(lo1, 0.5).add(v3(0, 0, -0.03));
    const ed = (x, y, z) => (y > 1.45 && Math.abs(x) > 0.25 ? CORAL : IV);
    B.add(panel([r0, e0, cr0]), IV, { w: nm[0] }); B.add(panel([e0, lo1, cr0]), IV2, { w: nm[0] }); B.add(panel([lo1, lo0, cr0]), IV, { w: nm[0] }); B.add(panel([lo0, r0, cr0]), IV2, { w: nm[0] });
    const lo2 = v3(s * 0.52, 1.24, -0.26), cr1 = e0.clone().lerp(lo2, 0.5).add(v3(s * 0.04, 0.03, -0.03));
    B.add(panel([e0, t0, cr1]), (x, y) => mixHex(IV, CORAL, sstep(1.55, 1.66, y)), { w: nm[1] }); B.add(panel([t0, lo2, cr1]), IV2, { w: nm[1] }); B.add(panel([lo2, lo1, cr1]), IV, { w: nm[1] }); B.add(panel([lo1, e0, cr1]), mixHex(IV2, PEACH, 0.3), { w: (x, y, z) => [[nm[0], 0.5], [nm[1], 0.5]] });
    B.add(sweep([r0, e0, t0], 0.006, 5, 1), CORAL, { w: (x, y, z) => (Math.abs(x) < Math.abs(e0.x) - 0.02 ? [[nm[0], 1]] : [[nm[1], 1]]) });
  }
  // paper crane perched on her raised hand (rides the right hand bone)
  { const B = H.bag('trim'), w = H.J.handR.clone().add(v3(-0.02, -0.06, 0.06));
    const c = w.clone().add(v3(0, 0.0, 0.0));
    const crane = [[v3(0, 0, -0.05), v3(0, 0.03, 0.0), v3(0, -0.01, 0.05)], [v3(0, 0.03, 0.0), v3(0.07, 0.06, 0.0), v3(0, -0.01, 0.02)], [v3(0, 0.03, 0.0), v3(-0.07, 0.06, 0.0), v3(0, -0.01, 0.02)], [v3(0, 0.0, 0.04), v3(0, 0.06, 0.08), v3(0, 0.02, 0.05)], [v3(0, 0.0, -0.04), v3(0, 0.05, -0.08), v3(0, 0.015, -0.05)]];
    crane.forEach((tri, i) => B.add(panel(tri.map((p) => p.clone().add(c))), i === 3 ? CORAL : (i % 2 ? IV : IV2), { w: 'handR' })); }
  const F = { rx: 0.092, ry: 0.11, rz: 0.102, jaw: 0.32, chin: 0.05, cheek: 0.07, skin: SK, skin2: SK2, blush: 0xff8a7a, blushAmt: 0.5, ear: 0.9,
    eye: { a: 0.37, e: 0.02, w: 0.0225, h: 0.0225, col: 0x3a2014, col2: 0x8a5a3a, tilt: 0.12, lash: 0.0034, flick: true, look: 0.03, lashCol: 0x1a0e0e },
    brow: { col: 0x14141a, th: 0.0048, arch: 0.04, tilt: 0.02, e: 0.27 },
    mouth: { w: 0.26, e: -0.56, smile: 0.1, smirk: 0.03, open: 0, col: 0x6a2028, lip: CORAL2 }, nose: { r: 0.0105, len: 0.009 } };
  addHead(H, F, (hb, S) => {
    const hc = (x, y) => mixHex(0x0e0e14, 0x2a2a38, clamp((y + 0.02) * 5));
    hairCap(hb, F, hc, { front: 0.6, side: -0.3, back: -0.62, gx: 1.1, gy: 1.08, gz: 1.12, fp: 0.8 });
    // angular bob: straight panels ending at the jaw, sharp fringe
    for (let i = 0; i < 13; i++) { const az = lerp(0.95, TAU - 0.95, i / 12), sd = Math.sin(az); lock(hb, S, az, 0.4, [sd * 0.02, -0.2, Math.cos(az) * 0.02], 0.045, hc, { by: -0.01, flat: 0.35, rs: 4, pow: 0.25, off: 0.004 }); }
    for (const [az, tp, r] of [[-0.6, [-0.02, -0.04, 0.03], 0.034], [-0.2, [0.0, -0.045, 0.035], 0.036], [0.2, [0.02, -0.04, 0.035], 0.036], [0.6, [0.03, -0.05, 0.03], 0.034], [0.95, [0.01, -0.13, 0.01], 0.035], [-0.95, [-0.01, -0.13, 0.01], 0.035]]) lock(hb, S, az, 0.8, tp, r, hc, { by: 0.0, bz: 0.02, flat: 0.35, rs: 4, pow: 0.3, off: 0.0 });
    const pin = S(0.95, 0.45, 0.012); hb.add(new THREE.OctahedronGeometry(0.02), CORAL, { p: [pin.x, pin.y, pin.z], s: [1.6, 0.7, 0.5], r: [0, 0.9, 0.5], flat: true });
  });
  stdPoses(H, {
    idle: { hips: [-0.012, -0.01, 0], hipsR: [0, -0.1, 0.05], chest: [-0.03, 0.12, -0.03], head: [0.06, -0.2, 0.06],
      handL: { t: [0.2, 0.99, -0.01], pole: [1.0, 1.25, -0.5], rot: [0, 0.5, 0.25] }, handR: { t: [-0.24, 1.3, 0.24], pole: [-0.8, 0.8, -0.6], rot: [0, 0, 1.5] },
      footL: { t: [0.07, 0.088, 0.1], rot: [0, 0.45, 0] }, footR: { t: [-0.1, 0.088, -0.02], rot: [0, -0.15, 0] } },
    fly: { spine: [-0.08, 0, 0], chest: [-0.12, 0, 0], neck: [-0.3, 0, 0], head: [-0.42, 0, 0],
      handL: { t: [0.24, 0.9, -0.22], pole: [0.7, 1.3, 0.3], rot: [0.5, 0, -0.4] }, handR: { t: [-0.24, 0.9, -0.22], pole: [-0.7, 1.3, 0.3], rot: [0.5, 0, 0.4] },
      footL: { t: [0.05, 0.1, -0.1], rot: [1.2, 0, 0] }, footR: { t: [-0.05, 0.13, -0.15], rot: [1.2, 0, 0] } },
    cast: { chest: [0.06, 0, 0],
      handL: { t: [0.3, 1.32, 0.45], pole: [0.9, 1.0, -0.4], rot: [0, 0, -1.4] }, handR: { t: [-0.3, 1.32, 0.45], pole: [-0.9, 1.0, -0.4], rot: [0, 0, 1.4] },
      footL: { t: [0.1, 0.088, 0.06], rot: [0, 0.3, 0] }, footR: { t: [-0.1, 0.088, -0.04], rot: [0, -0.2, 0] } },
    castFly: { spine: [-0.08, 0, 0], chest: [-0.12, 0, 0], neck: [-0.3, 0, 0], head: [-0.42, 0, 0],
      handL: { t: [0.18, 2.05, 0.15], pole: [0.8, 1.6, -0.6], rot: [0, 0, -1.4] }, handR: { t: [-0.18, 2.05, 0.15], pole: [-0.8, 1.6, -0.6], rot: [0, 0, 1.4] },
      footL: { t: [0.05, 0.1, -0.1], rot: [1.2, 0, 0] }, footR: { t: [-0.05, 0.13, -0.15], rot: [1.2, 0, 0] } },
  });
  const e = new E(0, 0, 0, 'YXZ');
  return assemble(H, {
    glow: GLOW, glowBase: 0.8, gloveColor: 0xffd2b8, suitRough: 0.7, trimMetal: 0.0, trimRough: 0.78, trimSide: THREE.DoubleSide,
    extraMats: { wing: stdMat({ roughness: 0.8, side: THREE.DoubleSide, flatShading: true }) },
    overlay(t, dt, st) {
      const f = st.fly, k = st.cast;
      for (const [L, s] of [['L', 1], ['R', -1]]) {
        const b0 = H.bones[wings[L][0]], b1 = H.bones[wings[L][1]];
        const flap = Math.sin(t * (1.2 + 4 * f + 5 * k)) * (0.06 + 0.25 * f + 0.2 * k);
        e.set(0.25 * (1 - f) - 0.15 * f, s * (0.55 * (1 - f) * (1 - k) - 0.15 * f), s * (-0.25 * f - 0.3 * k + flap)); b0.quaternion.setFromEuler(e);
        e.set(0, s * (0.5 * (1 - f) * (1 - k)), s * (flap * 0.8 - 0.1 * f)); b1.quaternion.setFromEuler(e);
      }
    },
  });
}

// ================================================================= 6. TINKER (Tinker Red)
function buildTinker() {
  const BURG = 0x8a1a2c, BURG2 = 0x5d0f1d, LEATH = 0x5b3320, LEATH2 = 0x86522c, BRASS = 0xd19a3c, BRASS2 = 0xf2c660, BRASS3 = 0x9a6a1c, CYAN = 0x7ff3ff;
  const SK = 0xf4c6a2, SK2 = 0xd99a76;
  const H = makeHero({ build: 'f', scale: 0.95, sw: 0.172, hw: 0.09 });
  buildBody(H, {
    skin: SK, glove: BRASS, palm: LEATH, sole: 0x22140a, curl: 0.85,
    suit(x, y, z, part, nx, ny, nz) {
      const ax = Math.abs(x);
      if (part === 'neck') return mixHex(SK, SK2, sstep(1.56, 1.46, y) * 0.4);
      if (part === 'arm' && y < 1.12) return mixHex(SK, SK2, clamp(-nz) * 0.5);
      let c = mixHex(BURG, BURG2, clamp(-nz * 0.5 + 0.1) * 0.6 + sstep(1.0, 0.6, y) * 0.15);
      if (part === 'torso' && z > 0 && ax < 0.012 && y > 1.0 && y < 1.44) c = BRASS3; // zipper
      if (part === 'leg' && ax > 0.15 && y > 0.6 && y < 0.8) c = mixHex(BURG2, LEATH, 0.4); // thigh pocket
      return c;
    },
    boot(x, y, z) { return z > 0.11 && y < 0.1 ? BRASS : mixHex(LEATH, 0x3a1f10, sstep(0.3, 0.05, y) * 0.6); },
  });
  const T = H.bag('trim'); T.w = torsoW;
  T.add(torsoBand(H, 0.97, 1.02, 0.012, LEATH), LEATH, { w: torsoW });
  { const b = torsoPt(H, 0.995, 0, 0.022); T.add(sboxG(0.05, 0.036, 0.012, 4, 10), BRASS, { p: [b.x, b.y, b.z], w: torsoW }); blob(T, [b.x, b.y, b.z + 0.007], [0.01, 0.01, 0.006], BRASS2, 8, 5, { w: torsoW }); }
  for (const s of [-1, 1]) { const p = torsoPt(H, 0.96, s * 1.15, 0.03); T.add(sboxG(0.06, 0.075, 0.045, 3, 10), (x, y) => (y > p.y + 0.026 ? LEATH2 : LEATH), { p: [p.x, p.y, p.z], r: [0, s * 1.15, 0], w: (x, y) => [['hips', 1]] }); }
  // harness: shoulder straps front & back + chest strap with brass buckles
  for (const s of [-1, 1]) { torsoLine(H, T, [[1.45, s * 0.55], [1.3, s * 0.38], [1.1, s * 0.4], [1.0, s * 0.45]], 0.013, LEATH, 18, 0.01); torsoLine(H, T, [[1.45, s * 2.6], [1.28, s * 2.75], [1.1, s * 2.75], [1.0, s * 2.7]], 0.013, LEATH, 18, 0.01); }
  torsoLine(H, T, [[1.27, -1.3], [1.29, -0.6], [1.3, 0], [1.29, 0.6], [1.27, 1.3]], 0.011, LEATH2, 18, 0.016);
  for (const s of [-1, 1]) { const b = torsoPt(H, 1.29, s * 0.38, 0.026); T.add(new THREE.TorusGeometry(0.014, 0.004, 5, 12), BRASS, { p: [b.x, b.y, b.z], s: [1, 1, 0.6], w: torsoW }); }
  for (const L of ['L', 'R']) {
    limbSleeve(H, T, 'arm' + L, 0.42, 0.5, 0.012, (x, y) => mixHex(BURG, BURG2, 0.3), 12, 2); // rolled sleeve
    limbSleeve(H, T, 'arm' + L, 0.8, 0.99, (t) => 0.008 + 0.016 * t, (x, y, z) => mixHex(BRASS, BRASS3, 0.5 + 0.5 * Math.sin(y * 160)), 12, 4);
    limbSleeve(H, T, 'leg' + L, 0.47, 0.57, 0.014, (x, y, z) => (z > 0 ? LEATH2 : LEATH), 12, 3);
    limbSleeve(H, T, 'leg' + L, 0.64, 0.68, 0.022, BRASS, 12, 1);
    { const s = L === 'L' ? 1 : -1, k = H.J['shin' + L]; blob(T, [k.x, k.y + 0.004, k.z + 0.06], [0.012, 0.012, 0.008], BRASS2, 8, 5, { w: (x, y, z) => [['shin' + L, 0.5], ['thigh' + L, 0.5]] }); }
  }
  const G = H.bag('glow');
  for (const L of ['L', 'R']) limbLine(H, G, 'leg' + L, 0.1, 0.44, OUT, 0.0038, CYAN, 10);
  // jetpack (rigid on the chest bone) + flames
  const jp = new Bag(), jc = torsoPt(H, 1.26, Math.PI, 0.09).sub(H.rest.chest);
  jp.add(sboxG(0.25, 0.3, 0.12, 3, 12), (x, y, z) => mixHex(BURG, BURG2, clamp(-y * 3 + 0.4)), { p: [0, 0, 0] });
  for (const y of [-0.08, 0.08]) jp.add(new THREE.TorusGeometry(0.1, 0.008, 4, 18), BRASS, { p: [0, y, 0], r: [Math.PI / 2, 0, 0], s: [1.25, 0.6, 1] });
  for (const s of [-1, 1]) {
    jp.add(new THREE.CylinderGeometry(0.05, 0.055, 0.3, 12), (x, y) => mixHex(BRASS2, BRASS3, clamp(-y * 3 + 0.5)), { p: [s * 0.13, -0.03, -0.04] });
    jp.add(new THREE.SphereGeometry(0.05, 12, 4, 0, TAU, 0, Math.PI / 2), BRASS2, { p: [s * 0.13, 0.12, -0.04] });
    jp.add(new THREE.CylinderGeometry(0.045, 0.062, 0.07, 12, 1, true), 0x3a3a40, { p: [s * 0.13, -0.21, -0.04] });
    jp.add(new THREE.TorusGeometry(0.052, 0.008, 4, 12), BRASS, { p: [s * 0.13, -0.18, -0.04], r: [Math.PI / 2, 0, 0] });
    jp.add(plate([[0, 0], [0.06, -0.02], [0.07, -0.12], [0, -0.1]], 0.01), BURG, { p: [s * 0.18, -0.02, -0.04], r: [0, s > 0 ? 0 : Math.PI, 0] });
  }
  jp.add(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 14), CYAN, { p: [0, 0.03, -0.065], r: [Math.PI / 2, 0, 0] });
  const jpM = new THREE.Mesh(jp.build(), stdMat({ roughness: 0.3, metalness: 0.55 })); jpM.userData.mat = 'brass';
  const fl = new Bag();
  for (const s of [-1, 1]) { fl.add(new THREE.ConeGeometry(0.042, 0.3, 12, 1, true), (x, y) => mixHex(0xffffff, CYAN, clamp(-y * 3 + 0.4)), { p: [s * 0.13, -0.38, -0.04], r: [Math.PI, 0, 0] }); }
  const flMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const flM = new THREE.Mesh(fl.build(), flMat);
  const jg = new THREE.Group(); jg.position.copy(jc); jg.add(jpM, flM); H.bones.chest.add(jg);
  const F = { rx: 0.094, ry: 0.11, rz: 0.104, jaw: 0.26, chin: 0.05, cheek: 0.09, skin: SK, skin2: SK2, blush: 0xff8070, blushAmt: 0.55, ear: 0.95, freckles: 0xb8704a,
    eye: { a: 0.37, e: 0.02, w: 0.023, h: 0.025, col: 0x2a7a3a, col2: 0x9ae07a, tilt: 0.04, lash: 0.003, look: 0.04 },
    brow: { col: 0xa8381a, th: 0.0058, arch: 0.06, tilt: -0.03, e: 0.28 },
    mouth: { w: 0.3, e: -0.55, smile: 0.16, smirk: 0.05, open: 0.06, col: 0x6a2028, lip: 0xd8645a }, nose: { r: 0.011, len: 0.01 } };
  addHead(H, F, (hb, S) => {
    const hc = (x, y) => mixHex(0xa8301a, 0xff7a3a, clamp((y + 0.03) * 6));
    hairCap(hb, F, hc, { front: 0.45, side: 0.0, back: -0.55, gx: 1.08, gy: 1.08, gz: 1.09 });
    for (const s of [-1, 1]) { const b = S(s * 1.05, 0.95, 0.04); blob(hb, [b.x, b.y, b.z], [0.06, 0.055, 0.058], hc, 12, 8); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; blob(hb, [b.x + Math.sin(a) * 0.035, b.y + Math.cos(a) * 0.03, b.z + 0.01], [0.03, 0.028, 0.03], hc, 7, 5); } }
    for (const [az, tp, r] of [[-0.5, [-0.03, -0.07, 0.04], 0.034], [-0.15, [-0.01, -0.08, 0.045], 0.036], [0.2, [0.02, -0.07, 0.045], 0.036], [0.55, [0.04, -0.06, 0.03], 0.032]]) lock(hb, S, az, 0.7, tp, r, hc, { by: 0.02, bz: 0.02, flat: 0.5, off: -0.008 });
    for (const s of [-1, 1]) lock(hb, S, s * 1.35, 0.2, [s * 0.01, -0.12, 0.02], 0.03, hc, { by: 0.0, flat: 0.5, off: -0.004 });
    // goggles pushed up on the forehead + strap
    const strap = []; for (let i = 0; i <= 24; i++) { const a = -Math.PI + i / 24 * TAU; strap.push(S(a, 0.62 - 0.12 * Math.cos(a) * 0, 0.014)); }
    hb.add(sweep(strap, 0.008, 5, 0.45), LEATH);
    for (const s of [-1, 1]) { const g = S(s * 0.3, 0.66, 0.03), n = v3(g.x * 0.3, 0.7, 1).normalize();
      const m = new M4().compose(g, new Q().setFromUnitVectors(v3(0, 0, 1), n), v3(1, 1, 1));
      hb.add(new THREE.TorusGeometry(0.03, 0.009, 6, 16), BRASS, { m });
      hb.add(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 18), (x, y) => mixHex(CYAN, 0xffffff, 0.3), { m: m.clone().multiply(new M4().makeRotationX(Math.PI / 2)) }); }
  });
  stdPoses(H, {
    idle: { hips: [0.014, -0.012, 0], hipsR: [0, 0.12, -0.05], chest: [-0.04, -0.1, 0.04], head: [0.04, 0.15, 0.12],
      handL: { t: [0.2, 0.99, 0.0], pole: [1.0, 1.25, -0.5], rot: [0, 0.5, 0.25] }, handR: { t: [-0.2, 1.0, 0.05], pole: [-1.0, 1.2, -0.6], rot: [0, -0.5, -0.25] },
      footL: { t: [0.15, 0.088, 0.0], rot: [0, 0.25, 0] }, footR: { t: [-0.08, 0.088, 0.1], rot: [0, -0.55, 0] } },
    fly: { spine: [-0.06, 0, 0], chest: [-0.1, 0, 0], neck: [-0.3, 0, 0], head: [-0.42, 0, 0],
      handL: { t: [0.1, 2.02, 0.24], pole: [0.8, 1.6, -0.6], rot: [0, 0, 0] }, handR: { t: [-0.1, 2.02, 0.24], pole: [-0.8, 1.6, -0.6], rot: [0, 0, 0] },
      footL: { t: [0.07, 0.12, -0.12], rot: [1.1, 0, 0] }, footR: { t: [-0.07, 0.3, -0.26], rot: [1.0, 0, 0] } },
    cast: { chest: [0, 0.25, 0], head: [0, -0.18, 0],
      handR: { t: [-0.08, 1.36, 0.6], pole: [-0.9, 1.0, -0.2], rot: [0, 0, 0] }, handL: { t: [-0.04, 1.27, 0.4], pole: [0.8, 0.9, -0.3], rot: [0, 0, -1.3] },
      footL: { t: [0.15, 0.088, 0.12], rot: [0, 0.2, 0] }, footR: { t: [-0.15, 0.088, -0.1], rot: [0, -0.4, 0] } },
    castFly: { spine: [-0.06, 0, 0], chest: [-0.1, 0, 0], neck: [-0.3, 0, 0], head: [-0.42, 0, 0],
      handR: { t: [-0.06, 2.18, 0.12], pole: [-0.8, 1.6, -0.6] }, handL: { t: [0.06, 2.0, 0.2], pole: [0.8, 1.6, -0.6] },
      footL: { t: [0.07, 0.12, -0.12], rot: [1.1, 0, 0] }, footR: { t: [-0.07, 0.3, -0.26], rot: [1.0, 0, 0] } },
  });
  return assemble(H, {
    glow: CYAN, glowBase: 0.9, gloveColor: 0xffb13b, suitRough: 0.58, trimMetal: 0.5, trimRough: 0.38,
    update(dt, t, st, k) {
      const thr = Math.max(st.air * 0.55, st.fly) + 0.5 * k;
      flM.visible = thr > 0.03; flM.scale.set(1 + 0.15 * Math.sin(t * 31), thr * (0.85 + 0.25 * Math.sin(t * 23) + 0.6 * st.fly), 1 + 0.15 * Math.sin(t * 27));
      flMat.opacity = 0.55 + 0.3 * Math.sin(t * 17);
    },
  });
}

// ================================================================= 7. STARLING
function buildStarling() {
  const NAVY = 0x1c1850, NAVY2 = 0x100d36, VIO = 0x3a2e96, VIO2 = 0x6a58d8, GOLD = 0xffc83d, GOLD2 = 0xffe9a8, GLOW = 0xffd56a, SUN1 = 0xff7a3a, SUN2 = 0xd8408a;
  const SK = 0xe2aa84, SK2 = 0xc07d58;
  const H = makeHero({ build: 'f', scale: 0.96, sw: 0.172, hw: 0.09 });
  buildBody(H, {
    skin: SK, glove: 0x24306e, palm: 0x161c48, sole: NAVY2, curl: 0.4,
    suit(x, y, z, part, nx, ny, nz) {
      const ax = Math.abs(x);
      if (part === 'neck') return mixHex(SK, SK2, sstep(1.56, 1.46, y) * 0.4);
      let c = mixHex(NAVY, NAVY2, clamp(-nz * 0.5 + 0.1) * 0.6);
      if (part === 'torso') { if (ax > 0.09 && y > 1.0 && y < 1.36) c = mixHex(VIO, VIO2, sstep(1.0, 1.36, y) * 0.6); }
      if (part === 'leg' && ax > 0.13 && y > 0.5) c = mixHex(VIO, VIO2, sstep(0.5, 0.9, y) * 0.5);
      if (part === 'arm' && y < 1.1) c = mixHex(VIO, NAVY, 0.3);
      return c;
    },
    boot(x, y, z) { return y > 0.4 ? GOLD : mixHex(VIO2, VIO, sstep(0.3, 0.05, y)); },
  });
  const T = H.bag('trim'); T.w = torsoW;
  T.add(torsoBand(H, 0.98, 1.015, 0.008, GOLD), GOLD, { w: torsoW });
  T.add(plate(star5(0.04), 0.012), (x, y) => mixHex(GOLD2, GOLD, 0.5), { m: onTorso(H, 0.998, 0, 0.018), w: torsoW });
  T.add(torsoBand(H, 1.445, 1.48, 0.008, GOLD), GOLD, { w: (x, y) => [['chest', 1]] });
  for (const L of ['L', 'R']) {
    const s = L === 'L' ? 1 : -1, sp = H.J['arm' + L];
    for (const [a, len] of [[-0.6, 0.09], [-1.1, 0.07], [-0.1, 0.06]]) { const d = v3(s * Math.cos(a), -Math.sin(a) * 0.4 + 0.5, 0).normalize(); T.add(new THREE.ConeGeometry(0.022, len, 5), GOLD, { m: new M4().compose(v3(sp.x + s * 0.03, sp.y + 0.03, sp.z), new Q().setFromUnitVectors(v3(0, 1, 0), d), v3(1, 1, 0.6)).multiply(new M4().makeTranslation(0, len / 2, 0)), flat: true, w: (x, y, z) => [['arm' + L, 0.7], ['clav' + L, 0.3]] }); }
    T.add(new THREE.SphereGeometry(0.078, 14, 5, 0, TAU, 0, 1.3), (x, y) => mixHex(VIO2, VIO, clamp((sp.y + 0.04 - y) * 12)), { p: [sp.x + s * 0.008, sp.y + 0.0, sp.z], s: [1.1, 0.6, 1.05], r: [0, 0, -s * 0.4], w: (x, y, z) => [['arm' + L, 0.75], ['clav' + L, 0.25]] });
    limbSleeve(H, T, 'arm' + L, 0.82, 0.99, (t) => 0.006 + 0.014 * t, GOLD, 14, 3);
    limbSleeve(H, T, 'leg' + L, 0.64, 0.67, 0.02, GOLD2, 14, 1);
  }
  const G = H.bag('glow');
  for (const L of ['L', 'R']) { limbLine(H, G, 'leg' + L, 0.08, 0.62, OUT, 0.004, GLOW, 14); limbLine(H, G, 'arm' + L, 0.12, 0.8, OUT, 0.0036, GLOW, 12); }
  for (const s of [-1, 1]) torsoLine(H, G, [[1.0, s * 0.62], [1.2, s * 0.7], [1.38, s * 0.9]], 0.0036, GLOW, 14, 0.007);
  // star-field cape: navy outer, sunset lining, emissive star points ride the cape chain
  const ck = cape(H, { top: 1.44, bot: 0.3, wTop: 0.18, wBot: 0.4, z0: -0.1, zb: -0.24, bones: 5, cols: 16, rows: 18, wrap: 0.12,
    hem: (u) => 0.06 * Math.abs(Math.sin(u * Math.PI * 3)),
    outer: (u, v) => mixHex(NAVY, VIO, v * 0.5 + 0.2 * Math.abs(u - 0.5)), inner: (u, v) => mixHex(mixHex(VIO2, SUN2, v), SUN1, sstep(0.6, 1, v)) });
  { const wfn = chainWeight(H, ck, 'chest', 0.7);
    for (let i = 0; i < 46; i++) { const u = hash2(i, 1.3), v = 0.08 + 0.85 * hash2(i, 7.7), w = lerp(0.18, 0.4, Math.pow(v, 0.75)), e = (u - 0.5) * 2;
      const p = v3(e * w, lerp(1.44, 0.3, v), lerp(-0.1, -0.24, v) + e * e * 0.12 * (1 - 0.6 * v) + 0.012 * Math.sin(e * Math.PI * 3) * v - 0.004);
      const r = 0.004 + 0.007 * hash2(i, 3.1);
      G.add(new THREE.OctahedronGeometry(1, 0), GOLD2, { p: [p.x, p.y, p.z], s: [r, r * 1.6, r * 0.4], w: wfn }); } }
  // long wavy hair on a chain
  const hp = [v3(0, 1.74, -0.1), v3(0, 1.6, -0.16), v3(0, 1.44, -0.17), v3(0, 1.28, -0.16)];
  H.addChain('hair', 'head', hp);
  const F = { rx: 0.093, ry: 0.11, rz: 0.103, jaw: 0.28, chin: 0.06, cheek: 0.07, skin: SK, skin2: SK2, blush: 0xf07a6a, blushAmt: 0.45, ear: 0.9,
    eye: { a: 0.37, e: 0.02, w: 0.0235, h: 0.024, col: 0x2442b8, col2: 0x8ab4ff, tilt: 0.1, lash: 0.0036, flick: true, look: 0.04 },
    brow: { col: 0x8a3a14, th: 0.0048, arch: 0.06, tilt: 0.0, e: 0.27 },
    mouth: { w: 0.3, e: -0.55, smile: 0.14, smirk: 0.0, open: 0.07, col: 0x6a2028, lip: 0xd8606a }, nose: { r: 0.0105, len: 0.01 } };
  addHead(H, F, (hb, S) => {
    const hc = (x, y) => mixHex(0xc04a1a, 0xff9a4a, clamp((y + 0.02) * 5));
    hairCap(hb, F, hc, { front: 0.48, side: -0.1, back: -0.6, gx: 1.09, gy: 1.08, gz: 1.1 });
    for (const [az, tp, r] of [[-0.55, [-0.07, -0.05, 0.05], 0.04], [-0.2, [-0.07, -0.03, 0.05], 0.042], [0.2, [-0.03, -0.02, 0.05], 0.036]]) lock(hb, S, az, 0.62, tp, r, hc, { by: 0.03, bz: 0.02, flat: 0.45, off: -0.008 });
    for (const s of [-1, 1]) for (const [el, dz] of [[0.2, 0.02], [-0.1, -0.01]]) lock(hb, S, s * 1.3, el, [s * 0.03, -0.24, dz - 0.04], 0.042, hc, { by: 0.0, bx: s * 0.03, flat: 0.5, off: -0.004 });
    // star tiara
    const tb = []; for (let i = 0; i <= 14; i++) { const a = lerp(-1.4, 1.4, i / 14); tb.push(S(a, 0.48 + 0.05 * Math.cos(a), 0.01)); }
    hb.add(sweep(tb, 0.0045, 5, 0.6), GOLD);
    const st = S(0, 0.56, 0.02); hb.add(plate(star5(0.026), 0.008), GOLD2, { p: [st.x, st.y, st.z], r: [-0.4, 0, 0] });
  });
  { const hb = H.bag('head'), wfn = chainWeight(H, 'hair', 'head', 0.35);
    for (const [dx, dz, r] of [[0, 0, 0.06], [0.06, 0.03, 0.045], [-0.06, 0.03, 0.045], [0.03, -0.01, 0.04], [-0.03, -0.01, 0.04]]) {
      const pts = []; for (let i = 0; i <= 14; i++) { const u = i / 14, p = curvePts(hp, 14)[i]; pts.push(v3(p.x + dx * (1 + u * 0.8) + 0.012 * Math.sin(u * 9 + dx * 40), p.y, p.z + dz - 0.01 * u)); }
      hb.add(sweep(pts, (u) => r * Math.pow(1 - u, 0.5) * (0.8 + 0.2 * Math.sin(u * 12)) + 0.004, 8, 0.6, { caps: true }), (x, y) => mixHex(0xff9a4a, 0xc8401a, sstep(1.7, 1.3, y)), { w: wfn }); } }
  // orbiting star companion
  const sb = new Bag(); sb.add(plate(star5(0.05), 0.02, 0.006), (x, y) => mixHex(GOLD2, GOLD, Math.hypot(x, y) * 15));
  const sMat = stdMat({ roughness: 0.3, metalness: 0.4, emissive: GOLD, emissiveIntensity: 0.9 }), sM = new THREE.Mesh(sb.build(), sMat); sM.userData.mat = 'neon';
  H.group.add(sM);
  stdPoses(H, {
    idle: { hips: [0.012, -0.01, 0], hipsR: [0, 0.1, -0.05], chest: [-0.04, -0.1, 0.04], head: [0.02, 0.1, -0.08],
      handL: { t: [0.2, 0.99, -0.01], pole: [1.0, 1.25, -0.5], rot: [0, 0.5, 0.25] }, handR: { t: [-0.32, 1.2, 0.22], pole: [-0.8, 0.7, -0.6], rot: [0, 0, 1.3] },
      footL: { t: [0.12, 0.088, -0.01], rot: [0, 0.2, 0] }, footR: { t: [-0.07, 0.088, 0.1], rot: [0, -0.45, 0] } },
    fly: { spine: [-0.08, 0, 0], chest: [-0.1, -0.1, 0], neck: [-0.3, 0, 0], head: [-0.42, 0, 0],
      handR: { t: [-0.08, 2.05, 0.2], pole: [-0.8, 1.6, -0.6], rot: [0, 0, 1.2] }, handL: { t: [0.26, 0.92, -0.16], pole: [0.8, 1.2, -0.2], rot: [0.3, 0, -0.2] },
      footL: { t: [0.06, 0.1, -0.1], rot: [1.2, 0, 0] }, footR: { t: [-0.06, 0.18, -0.2], rot: [1.15, 0, 0] } },
    cast: { chest: [0.08, 0, 0], head: [0.12, 0, 0],
      handL: { t: [0.12, 1.92, 0.18], pole: [0.8, 1.5, -0.6], rot: [0, 0, -1.4] }, handR: { t: [-0.12, 1.92, 0.18], pole: [-0.8, 1.5, -0.6], rot: [0, 0, 1.4] },
      footL: { t: [0.13, 0.088, 0.04], rot: [0, 0.25, 0] }, footR: { t: [-0.12, 0.088, -0.03], rot: [0, -0.25, 0] } },
    castFly: { spine: [-0.08, 0, 0], chest: [-0.1, 0, 0], neck: [-0.3, 0, 0], head: [-0.42, 0, 0],
      handL: { t: [0.14, 2.1, 0.18], pole: [0.8, 1.6, -0.6], rot: [0, 0, -1.4] }, handR: { t: [-0.14, 2.1, 0.18], pole: [-0.8, 1.6, -0.6], rot: [0, 0, 1.4] },
      footL: { t: [0.06, 0.1, -0.1], rot: [1.2, 0, 0] }, footR: { t: [-0.06, 0.18, -0.2], rot: [1.15, 0, 0] } },
  });
  const sp = new V3(), hand = new V3();
  return assemble(H, {
    glow: GLOW, glowBase: 1.0, gloveColor: 0xffc83d, suitRough: 0.45, suitMetal: 0.12, trimMetal: 0.7, trimRough: 0.26,
    extraMats: { cape: stdMat({ roughness: 0.55 }) },
    overlay(t, dt, st) {
      waveChain(H, 'cape', t, { pitch: 0.1 + 0.04 * st.fly + 0.1 * st.air, pitchFall: 0.06, amp: 0.035 + 0.13 * st.fly, speed: 1.7 + 4.5 * st.fly, lag: 0.9, side: 0.03 + 0.05 * st.fly });
      waveChain(H, 'hair', t, { pitch: 0.08 + 0.4 * st.fly + 0.1 * st.air, pitchFall: 0.08, amp: 0.04 + 0.08 * st.fly, speed: 1.5 + 3 * st.fly, lag: 0.8, side: 0.03, ph: 1 });
    },
    update(dt, t, st, k) {
      // the star rests above the raised palm on the stage and circles her while airborne
      const a = t * (1.4 + 4 * k), r = 0.55 + 0.2 * k, air = st.air;
      H.bones.handR.updateWorldMatrix(true, false); hand.setFromMatrixPosition(H.bones.handR.matrixWorld); H.group.worldToLocal(hand);
      sp.set(Math.cos(a) * r, 1.2 + 0.25 * Math.sin(a * 0.7), Math.sin(a) * r);
      hand.y += 0.14 + 0.02 * Math.sin(t * 2); sM.position.copy(hand).lerp(sp, Math.max(air, k));
      sM.rotation.y = t * 1.5; sM.rotation.z = Math.sin(t) * 0.3; sMat.emissiveIntensity = 0.9 + 1.5 * k;
    },
  });
}

export const HEROES_B = {
  fold: { name: 'Origa', tagline: 'Paper wings, folded fury: cranes and shields at your command.', build: buildFold },
  tinker: { name: 'Tinker Red', tagline: 'If you can dream it, she can build it, then blast it.', build: buildTinker },
  starling: { name: 'Starling', tagline: 'Starbursts and gravity, with a flourish.', build: buildStarling },
};
