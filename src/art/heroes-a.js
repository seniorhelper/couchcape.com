// CouchCape heroes A: ribbon (Rally), chrona, prism (Prisma), verdant.
// Built on hero-kit.js: one skeleton per hero, smooth skinned body, stylized face, idle / hover / fly / cast poses.
// 100% procedural three.js (r160). build() -> { group, update(dt, t), cast(), gloveColor }
import * as THREE from 'three';
import {
  TAU, clamp, lerp, sstep, mixHex, shade, v3, sphG, sboxG, blob, limb, sweep, curvePts, plate, basis,
  makeHero, buildBody, buildFace, hairCap, lock, headSurf, torsoBand, torsoLine, torsoPt, torsoW, limbLine, limbSleeve, limbPt, limbAxis,
  armW, legW, chainWeight, definePose, waveChain, assemble, stdMat, Thick, Bag, cape, addHead, stdPoses,
} from './hero-kit.js';

const { Vector3: V3, Matrix4: M4, Quaternion: Q, Euler: E } = THREE;
const FRONT = -Math.PI / 2, BACK = Math.PI / 2, OUT = 0, IN = Math.PI; // limb-surface angles
// ================================================================= 1. RIBBON (Rally)
function buildRibbon() {
  const NAVY = 0x141b52, NAVY2 = 0x0d1238, ROYAL = 0x2f5cf0, ROYAL2 = 0x2446c4, SKY = 0x9cc0ff, WHITE = 0xf2f7ff, GLOW = 0x8fdcff;
  const SK = 0xf1b48a, SK2 = 0xcf8862;
  const H = makeHero({ build: 'm', mus: 1.03, sw: 0.192 });
  const chev = (x, y, z) => z > 0 && y > 1.1 && Math.abs(x) < 0.035 + (y - 1.1) * 0.55;
  buildBody(H, {
    skin: SK, glove: ROYAL, palm: ROYAL2, sole: 0x161a3a, curl: 0.9,
    suit(x, y, z, part, nx, ny, nz) {
      const ax = Math.abs(x);
      if (part === 'neck') return mixHex(SK, SK2, sstep(1.56, 1.46, y) * 0.5);
      let c = mixHex(NAVY, NAVY2, clamp(-nz * 0.5 + 0.1) * 0.5 + sstep(0.9, 0.6, y) * 0.2);
      if (part === 'torso') {
        if (y > 1.36 - 0.25 * Math.max(0, ax - 0.06) && !(z > 0 && ax < 0.03 + (y - 1.1) * 0.55)) c = mixHex(WHITE, SKY, sstep(1.47, 1.36, y) * 0.5); // white yoke
        if (chev(x, y, z)) c = mixHex(ROYAL, ROYAL2, sstep(1.4, 1.15, y) * 0.5);
        if (z < 0 && y > 1.2 && ax < 0.03 + (y - 1.2) * 0.6) c = mixHex(ROYAL, ROYAL2, 0.4); // back chevron
        if (ax > 0.12 && y > 0.86 && y < 1.2) c = mixHex(c, NAVY2, 0.55); // side shadow panels
        if (y < 0.98 && y > 0.84) c = mixHex(ROYAL2, NAVY, 0.25); // trunks
      }
      if (part === 'shoulder') c = mixHex(WHITE, SKY, clamp(-ny) * 0.8);
      if (part === 'arm' && y > 1.22) c = mixHex(ROYAL, ROYAL2, clamp(-ny));
      if (part === 'leg' && ax > 0.15 && nz < 0.6 && nz > -0.6 && y > 0.5) c = ROYAL2; // outer leg stripe
      return c;
    },
    boot(x, y, z, side, nx, ny, nz) { return y > 0.3 ? WHITE : (z > 0.11 && y < 0.09 ? WHITE : mixHex(ROYAL, ROYAL2, sstep(0.2, 0.05, y))); },
  });
  // ---- trim (satin-metal ribbon motif, belt, guards)
  const T = H.bag('trim'); T.w = torsoW;
  T.add(torsoBand(H, 0.965, 1.015, 0.008, WHITE), (x, y) => mixHex(WHITE, SKY, sstep(1.015, 0.965, y) * 0.6), { w: torsoW });
  // ribbon wrap across the chest (left shoulder -> right hip), front and back
  const wrapF = [[1.4, 0.95], [1.3, 0.45], [1.18, -0.05], [1.06, -0.55], [0.99, -1.0]], wrapB = [[1.4, 2.2], [1.28, 2.65], [1.16, 3.1], [1.05, 3.6], [0.99, 4.2]];
  for (const W of [wrapF, wrapB]) torsoLine(H, T, W, 0.013, WHITE, 26, 0.008);
  { const k = torsoPt(H, 1.41, 1.15, 0.02); blob(T, [k.x, k.y, k.z], [0.03, 0.03, 0.022], WHITE, 10, 8, { w: 'chest' });
    const bk = torsoPt(H, 1.33, Math.PI, 0.016); blob(T, [bk.x, bk.y, bk.z], [0.04, 0.034, 0.024], WHITE, 12, 8, { w: 'chest' });
    for (const s of [-1, 1]) T.add(new THREE.TorusGeometry(0.03, 0.009, 6, 14), SKY, { p: [bk.x + s * 0.035, bk.y + 0.004, bk.z - 0.006], s: [1, 0.7, 0.5], r: [0, 0, s * 0.4], w: 'chest' });
    const bu = torsoPt(H, 0.99, 0, 0.016); T.add(new THREE.TorusGeometry(0.024, 0.008, 6, 16), SKY, { p: [bu.x, bu.y, bu.z], s: [1.3, 1, 0.8], w: torsoW });
    blob(T, [bu.x, bu.y, bu.z + 0.004], [0.012, 0.012, 0.008], WHITE, 8, 6, { w: torsoW }); }
  // collar
  T.add(torsoBand(H, 1.45, 1.49, 0.006, WHITE), WHITE, { w: (x, y) => [['chest', 1]] });
  for (const L of ['L', 'R']) {
    limbSleeve(H, T, 'arm' + L, 0.86, 0.99, (t) => 0.006 + 0.012 * t, (x, y) => mixHex(ROYAL, SKY, 0.15), 14, 4);
    limbSleeve(H, T, 'arm' + L, 0.84, 0.865, 0.014, WHITE, 14, 1);
    limbSleeve(H, T, 'leg' + L, 0.47, 0.57, 0.01, (x, y, z) => (z > 0 ? mixHex(ROYAL, SKY, 0.2) : ROYAL2), 14, 3);
    limbSleeve(H, T, 'leg' + L, 0.66, 0.69, 0.02, WHITE, 14, 1);
  }
  // ---- glow piping
  const G = H.bag('glow');
  for (const s of [-1, 1]) torsoLine(H, G, [[0.9, s * 1.45], [1.1, s * 1.6], [1.34, s * 1.55]], 0.0045, GLOW, 18, 0.006);
  torsoLine(H, G, [[1.43, -0.75], [1.28, -0.28], [1.12, 0.0], [1.28, 0.28], [1.43, 0.75]], 0.004, GLOW, 22, 0.007);
  for (const L of ['L', 'R']) { limbLine(H, G, 'arm' + L, 0.1, 0.82, OUT, 0.0042, GLOW, 14); limbLine(H, G, 'leg' + L, 0.08, 0.62, (t) => lerp(0.35, 0.0, t), 0.0045, GLOW, 16); }
  // ---- head
  const F = { rx: 0.102, ry: 0.12, rz: 0.113, jaw: 0.22, chin: 0.2, cheek: 0.05, skin: SK, skin2: SK2, blush: 0xf08a72, blushAmt: 0.35, ear: 1.0,
    eye: { a: 0.37, e: 0.02, w: 0.0225, h: 0.026, col: 0x1f47c8, col2: 0x8fc4ff, tilt: 0.06, lash: 0.0024, look: 0.05 },
    brow: { col: 0x1a1f4a, th: 0.0075, arch: 0.05, tilt: -0.04, e: 0.25 },
    mouth: { w: 0.33, e: -0.55, smile: 0.12, smirk: 0.05, open: 0.05, col: 0x6a2a2a, lip: 0xc9706a }, nose: { r: 0.012, len: 0.014 } };
  addHead(H, F, (hb, S) => {
    const hc = (x, y, z) => mixHex(0x10143a, 0x2a44c0, clamp((y - 0.02) * 6));
    hairCap(hb, F, hc, { front: 0.36, side: 0.0, back: -0.75, gx: 1.1, gy: 1.12, gz: 1.1 });
    const tipC = (x, y, z) => mixHex(0x161c52, 0x4f7cff, clamp((y - 0.06) * 7));
    // swept-back crown spikes (thick roots so they read as one mass)
    const L = [[0, 1.05, [0, 0.1, -0.13], 0.06], [0.55, 0.95, [0.06, 0.08, -0.13], 0.055], [-0.55, 0.95, [-0.06, 0.08, -0.13], 0.055], [1.1, 0.7, [0.1, 0.04, -0.12], 0.05], [-1.1, 0.7, [-0.1, 0.04, -0.12], 0.05],
      [0.3, 1.3, [0.03, 0.06, -0.17], 0.06], [-0.3, 1.3, [-0.03, 0.06, -0.17], 0.06], [1.9, 0.55, [0.07, 0.0, -0.13], 0.05], [-1.9, 0.55, [-0.07, 0.0, -0.13], 0.05], [3.14, 0.6, [0, -0.01, -0.13], 0.055], [2.5, 0.3, [0.04, -0.04, -0.1], 0.045], [-2.5, 0.3, [-0.04, -0.04, -0.1], 0.045]];
    for (const [az, el, tp, r] of L) lock(hb, S, az, el, tp, r, tipC, { by: 0.03, flat: 0.6, off: -0.012 });
    // front quiff: lifts up and sweeps to his left
    for (const [az, tp, r] of [[-0.4, [0.0, 0.08, 0.05], 0.042], [-0.05, [0.04, 0.1, 0.04], 0.048], [0.32, [0.07, 0.07, 0.01], 0.042], [0.7, [0.06, 0.02, -0.02], 0.036]]) lock(hb, S, az, 0.5, tp, r, tipC, { by: 0.04, bz: 0.03, flat: 0.5, off: -0.01 });
  });
  // ---- ribbon streamers from the back knot (dynamic, parented to the chest bone)
  const rMat = stdMat({ roughness: 0.32, metalness: 0.1, emissive: 0x1a3a9a, emissiveIntensity: 0.35, side: THREE.DoubleSide });
  const ribs = [new Thick(38, 6, rMat), new Thick(34, 6, rMat)];
  ribs[0].setColors((u, c) => mixHex(mixHex(ROYAL, SKY, u * 0.7), WHITE, (c * 0.5 + 0.5) * 0.3));
  ribs[1].setColors((u, c) => mixHex(mixHex(ROYAL2, ROYAL, u), SKY, (c * 0.5 + 0.5) * 0.35));
  const knot = torsoPt(H, 1.33, Math.PI, 0.03).sub(H.rest.chest);
  const st = { f: 0, k: 0 };
  const ribPath = (side, len) => (u, t, out) => {
    const f = st.f, s = side, L = len * (1 + 0.25 * st.k), w1 = Math.sin(t * 1.3 + u * 5.5 + s), w2 = Math.sin(t * 1.05 + u * 4.2 + s * 2);
    // idle: drift down and out in lively S-curves; fly: stream back along the legs, lifted off the body
    const ix = s * (0.04 + u * 0.2) + 0.06 * w1 * u, iy = -u * L * 0.85 + 0.05 * w2 * u, iz = -0.05 - u * 0.22 + 0.08 * w2 * u;
    const fx = s * (0.04 + u * 0.16) + 0.08 * Math.sin(t * 4.5 + u * 7 + s) * u, fy = -u * L * 1.3, fz = -0.08 - u * 0.22 + 0.1 * Math.sin(t * 5 + u * 8 + s * 1.7) * u;
    out.set(knot.x + lerp(ix, fx, f), knot.y + lerp(iy, fy, f), knot.z + lerp(iz, fz, f));
  };
  const paths = [ribPath(1, 0.95), ribPath(-1, 0.8)];
  const rw = (u) => 0.055 * Math.min(1, u * 6 + 0.25) * (1 - 0.2 * u), rt = (u) => 0.006, tw = (side) => (u, t) => side * (0.8 + u * 3.6 + 0.8 * Math.sin(t * 1.4 + u * 4));
  const tws = [tw(1), tw(-1)];
  for (const r of ribs) { r.mesh.userData.mat = 'cloth'; H.bones.chest.add(r.mesh); }
  // ---- poses
  stdPoses(H, {
    idle: { hips: [0.014, -0.012, 0], hipsR: [0, 0.06, -0.035], spine: [-0.03, 0, 0.02], chest: [-0.05, -0.08, 0.03], head: [-0.04, 0.1, -0.04],
      handL: { t: [0.215, 0.985, 0.0], pole: [1.0, 1.25, -0.5], rot: [0, 0.5, 0.25] }, handR: { t: [-0.215, 0.975, 0.0], pole: [-1.0, 1.25, -0.5], rot: [0, -0.5, -0.25] },
      footL: { t: [0.17, 0.088, 0.03], rot: [0, 0.3, 0] }, footR: { t: [-0.15, 0.088, -0.02], rot: [0, -0.22, 0] } },
    fly: { hips: [0, 0, 0], spine: [-0.08, 0, 0], chest: [-0.1, 0.12, 0], neck: [-0.3, 0, 0], head: [-0.45, -0.05, 0],
      handR: { t: [-0.07, 2.06, 0.22], pole: [-0.8, 1.6, -0.6], rot: [0, -0.3, 0] }, handL: { t: [0.25, 0.92, -0.12], pole: [0.8, 1.2, -0.2], rot: [0.3, 0, -0.2] },
      footL: { t: [0.07, 0.11, -0.12], pole: [0.05, 0.5, 1.5], rot: [1.1, 0.05, 0] }, footR: { t: [-0.07, 0.22, -0.24], pole: [-0.05, 0.5, 1.5], rot: [1.2, -0.05, 0] } },
    cast: { hips: [0, -0.01, 0], chest: [0, 0.32, 0], head: [0, -0.2, 0],
      handR: { t: [-0.1, 1.38, 0.62], pole: [-0.9, 1.0, -0.2], rot: [0, 0, 1.4] }, handL: { t: [0.22, 1.12, 0.12], pole: [0.8, 1.0, -0.6] },
      footL: { t: [0.15, 0.088, 0.12], rot: [0, 0.2, 0] }, footR: { t: [-0.16, 0.088, -0.12], rot: [0, -0.4, 0] } },
    castFly: { spine: [-0.08, 0, 0], chest: [-0.1, 0.1, 0], neck: [-0.3, 0, 0], head: [-0.45, 0, 0],
      handR: { t: [-0.04, 2.2, 0.12], pole: [-0.8, 1.6, -0.6], rot: [0, 0, 1.3] }, handL: { t: [0.12, 2.12, 0.16], pole: [0.8, 1.6, -0.6], rot: [0, 0, -1.3] },
      footL: { t: [0.07, 0.11, -0.12], rot: [1.1, 0, 0] }, footR: { t: [-0.07, 0.2, -0.22], rot: [1.2, 0, 0] } },
  });
  return assemble(H, {
    glow: GLOW, glowBase: 0.9, gloveColor: 0x2f55e8, suitRough: 0.5,
    update(dt, t, s, k) { st.f = s.fly; st.k = k; for (let i = 0; i < 2; i++) ribs[i].update(paths[i], rw, rt, tws[i], t + i * 1.7); },
  });
}

// ================================================================= 2. CHRONA
function buildChrona() {
  const BR = 0xb06a34, BRD = 0x6e3c1c, BRL = 0xd98e4e, IV = 0xf4ecda, IV2 = 0xd9cba8, GOLD = 0xf2b23c, GOLD2 = 0xffdf8a, GLOW = 0xffc85a;
  const SK = 0x8a5634, SK2 = 0x5c331d;
  const H = makeHero({ build: 'f', scale: 0.97, sw: 0.172, hw: 0.09 });
  buildBody(H, {
    skin: SK, glove: 0xe8952c, palm: 0xa8641e, sole: 0x3a2412, curl: 0.45,
    suit(x, y, z, part, nx, ny, nz) {
      const ax = Math.abs(x);
      if (part === 'neck') return y > 1.5 ? mixHex(SK, SK2, 0.2) : IV;
      let c = mixHex(BR, BRD, clamp(-nz * 0.4 + 0.15) * 0.6 + sstep(1.0, 0.7, y) * 0.15);
      if (part === 'torso') {
        if (z > 0 && ax < 0.045 + Math.max(0, 1.2 - y) * 0.05 && y > 1.0) c = mixHex(IV, IV2, sstep(1.4, 1.05, y) * 0.5); // ivory placket
        if (y > 1.38) c = mixHex(IV, IV2, clamp(-ny) * 0.6); // ivory yoke
        if (ax > 0.1 && y < 1.3 && y > 1.0) c = mixHex(c, BRD, 0.35);
        if (y < 0.97) c = mixHex(BRD, BR, 0.3);
      }
      if (part === 'shoulder') c = mixHex(IV, IV2, clamp(-ny) * 0.7);
      if (part === 'arm' && y < 1.08) c = mixHex(BRL, BR, 0.4);
      return c;
    },
    boot(x, y, z) { return y > 0.4 ? GOLD : mixHex(IV, IV2, sstep(0.3, 0.05, y) * 0.6); },
  });
  const T = H.bag('trim'); T.w = torsoW;
  T.add(torsoBand(H, 0.985, 1.03, 0.007, GOLD), (x, y) => mixHex(GOLD, GOLD2, sstep(0.985, 1.03, y) * 0.6), { w: torsoW });
  { const b = torsoPt(H, 1.005, 0, 0.012);
    T.add(new THREE.CylinderGeometry(0.034, 0.034, 0.012, 20), (x, y, z) => (z > b.z + 0.004 ? IV : GOLD), { p: [b.x, b.y, b.z], r: [Math.PI / 2, 0, 0], w: torsoW });
    T.add(new THREE.TorusGeometry(0.034, 0.005, 6, 20), GOLD, { p: [b.x, b.y, b.z + 0.006], w: torsoW });
    T.add(new THREE.BoxGeometry(0.004, 0.024, 0.004), 0x5a3410, { p: [b.x, b.y + 0.009, b.z + 0.01], w: torsoW });
    T.add(new THREE.BoxGeometry(0.018, 0.004, 0.004), 0x5a3410, { p: [b.x + 0.007, b.y, b.z + 0.01], w: torsoW }); }
  T.add(torsoBand(H, 1.44, 1.52, (0.012), IV), (x, y) => mixHex(IV, GOLD, sstep(1.5, 1.52, y)), { w: (x, y) => [['chest', 1]] }); // high collar
  for (const L of ['L', 'R']) {
    const s = L === 'L' ? 1 : -1;
    // layered ivory pauldron with gold rim
    const sp = H.J['arm' + L];
    for (const [r, dy, cc] of [[0.082, 0.02, IV], [0.074, -0.012, GOLD], [0.066, -0.04, IV2]]) T.add(new THREE.SphereGeometry(r, 14, 5, 0, TAU, 0, 1.35), cc, { p: [sp.x + s * 0.01, sp.y + dy, sp.z], s: [1.15, 0.6, 1.1], r: [0, 0, -s * 0.5], w: (x, y, z) => [['arm' + L, 0.75], ['clav' + L, 0.25]] });
    limbSleeve(H, T, 'arm' + L, 0.7, 0.99, (t) => 0.006 + 0.01 * t, (x, y) => mixHex(IV, IV2, 0.3), 14, 4);
    for (const u of [0.72, 0.86]) limbSleeve(H, T, 'arm' + L, u, u + 0.025, 0.017 + (u - 0.7) * 0.06, GOLD, 14, 1);
    limbSleeve(H, T, 'leg' + L, 0.62, 0.65, 0.021, GOLD, 14, 1);
    limbSleeve(H, T, 'leg' + L, 0.49, 0.545, 0.009, IV, 14, 2);
  }
  const G = H.bag('glow');
  for (const s of [-1, 1]) torsoLine(H, G, [[1.02, s * 0.32], [1.2, s * 0.24], [1.4, s * 0.5]], 0.0035, GLOW, 16, 0.006);
  for (const L of ['L', 'R']) { limbLine(H, G, 'leg' + L, 0.06, 0.6, OUT, 0.004, GLOW, 14); limbLine(H, G, 'arm' + L, 0.12, 0.68, OUT, 0.0036, GLOW, 12); }
  // coat tails (two chains from the back of the belt)
  for (const s of [1, -1]) cape(H, { key: 'tail' + (s > 0 ? 'L' : 'R'), parent: 'hips', x: s * 0.075, xb: s * 0.07, top: 1.0, bot: 0.3, wTop: 0.07, wBot: 0.11, z0: -0.1, zb: -0.2, bones: 4, cols: 6, rows: 12, wrap: 0.03, folds: 0.6,
    hem: (u) => 0.08 * (s > 0 ? u : 1 - u), outer: (u, v) => (u < 0.08 || u > 0.92 || v > 0.94 ? GOLD : mixHex(IV, IV2, v * 0.5)), inner: (u, v) => mixHex(BRL, BR, v) });
  const F = { rx: 0.094, ry: 0.112, rz: 0.104, jaw: 0.3, chin: 0.06, cheek: 0.06, skin: SK, skin2: SK2, blush: 0xb0503a, blushAmt: 0.3, ear: 0.9,
    eye: { a: 0.38, e: 0.03, w: 0.021, h: 0.023, col: 0x4a2408, col2: 0xd8963c, tilt: 0.14, lash: 0.0036, flick: true, look: 0.03, lashCol: 0x140a06 },
    brow: { col: 0xe8e4dc, th: 0.0048, arch: 0.07, tilt: 0.02, e: 0.27 },
    mouth: { w: 0.28, e: -0.56, smile: 0.08, smirk: 0.02, open: 0, col: 0x4a1a1c, lip: 0x8e3c44 }, nose: { r: 0.0115, len: 0.011 } };
  addHead(H, F, (hb, S) => {
    const hc = (x, y) => mixHex(0xcfcbc2, 0xffffff, clamp((y + 0.02) * 6));
    hairCap(hb, F, hc, { front: 0.5, side: 0.15, back: -0.35, gx: 1.06, gy: 1.06, gz: 1.07 });
    // sculpted swept-up crest curling back
    for (const [az, el, tp, r] of [[0, 0.62, [0.02, 0.07, -0.05], 0.045], [0.32, 0.6, [0.04, 0.06, -0.06], 0.04], [-0.32, 0.6, [0.0, 0.065, -0.06], 0.04], [0, 1.0, [0.01, 0.05, -0.1], 0.05], [0.4, 1.0, [0.03, 0.04, -0.1], 0.04], [-0.4, 1.0, [-0.02, 0.04, -0.1], 0.04], [0, 1.35, [0, 0.0, -0.1], 0.045]])
      lock(hb, S, az, el, tp, r, (x, y) => mixHex(0xe2ded6, 0xffffff, clamp((y - 0.05) * 8)), { by: 0.05, bz: -0.02, flat: 0.75, off: -0.01 });
    for (const s of [-1, 1]) { const e = S(s * 1.55, -0.32, 0.004); blob(hb, [e.x, e.y, e.z], [0.008, 0.008, 0.008], GOLD, 8, 6); hb.add(new THREE.TorusGeometry(0.014, 0.0025, 5, 14), GOLD, { p: [e.x, e.y - 0.02, e.z], r: [0, s * 1.2, 0] }); }
    const cl = S(0.75, 0.75, 0.01); hb.add(new THREE.TorusGeometry(0.018, 0.005, 6, 14), GOLD, { p: [cl.x, cl.y, cl.z], r: [0.4, 0.8, 0] });
  });
  // gold clock ring floating behind the shoulders (rigid, on the chest bone)
  const ring = new Bag(), RC = 0.27;
  ring.add(new THREE.TorusGeometry(RC, 0.011, 6, 40), (x, y) => mixHex(GOLD, GOLD2, (y / RC + 1) * 0.5));
  ring.add(new THREE.TorusGeometry(RC * 0.84, 0.005, 4, 36), GOLD);
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, big = i % 3 === 0; ring.add(new THREE.BoxGeometry(big ? 0.014 : 0.007, big ? 0.05 : 0.03, 0.008), big ? IV : GOLD2, { p: [Math.sin(a) * RC * 0.92, Math.cos(a) * RC * 0.92, 0], r: [0, 0, -a] }); }
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU; ring.add(new THREE.OctahedronGeometry(0.012), GOLD2, { p: [Math.sin(a) * RC * 1.07, Math.cos(a) * RC * 1.07, 0], s: [0.8, 1.4, 0.5], r: [0, 0, -a], flat: true }); }
  const hands = new Bag();
  hands.add(new THREE.BoxGeometry(0.012, RC * 0.62, 0.006), IV, { p: [0, RC * 0.31, 0.006] });
  hands.add(new THREE.BoxGeometry(0.018, RC * 0.42, 0.006), GOLD, { p: [0, RC * 0.21, 0.01], r: [0, 0, 0] });
  hands.add(new THREE.CylinderGeometry(0.02, 0.02, 0.014, 16), GOLD2, { r: [Math.PI / 2, 0, 0], p: [0, 0, 0.012] });
  const rMat = stdMat({ roughness: 0.28, metalness: 0.75, emissive: 0xffb84a, emissiveIntensity: 0.35 });
  const ringM = new THREE.Mesh(ring.build(), rMat), handM = new THREE.Mesh(hands.build(), rMat);
  const rp = torsoPt(H, 1.36, Math.PI, 0.13).sub(H.rest.chest);
  const rg = new THREE.Group(); rg.position.copy(rp); rg.rotation.x = 0.08; rg.add(ringM); ringM.add(handM); H.bones.chest.add(rg);
  ringM.userData.mat = handM.userData.mat = 'brass';
  stdPoses(H, {
    idle: { hips: [-0.014, -0.01, 0], hipsR: [0, -0.1, 0.05], spine: [0.02, 0, -0.03], chest: [-0.04, 0.1, -0.04], head: [-0.06, -0.15, 0.08],
      handL: { t: [0.27, 0.98, 0.1], pole: [0.8, 1.0, -0.8], rot: [0, 0, 0.2] }, handR: { t: [-0.2, 1.0, -0.01], pole: [-1.0, 1.25, -0.5], rot: [0, -0.5, -0.2] },
      footL: { t: [0.1, 0.088, 0.06], rot: [0, 0.35, 0] }, footR: { t: [-0.09, 0.088, -0.02], rot: [0, -0.1, 0] } },
    fly: { spine: [-0.1, 0, 0], chest: [-0.12, 0, 0], neck: [-0.3, 0, 0], head: [-0.42, 0, 0],
      handL: { t: [0.27, 0.92, -0.2], pole: [0.6, 1.3, 0.3], rot: [0.4, 0, -0.3] }, handR: { t: [-0.27, 0.92, -0.2], pole: [-0.6, 1.3, 0.3], rot: [0.4, 0, 0.3] },
      footL: { t: [0.05, 0.1, -0.1], rot: [1.15, 0, 0] }, footR: { t: [-0.05, 0.14, -0.16], rot: [1.15, 0, 0] } },
    cast: { chest: [0.05, 0, 0], head: [0.06, 0, 0],
      handL: { t: [0.09, 1.3, 0.42], pole: [0.8, 1.0, -0.4], rot: [0, 0, -1.2] }, handR: { t: [-0.09, 1.3, 0.42], pole: [-0.8, 1.0, -0.4], rot: [0, 0, 1.2] },
      footL: { t: [0.11, 0.088, 0.05], rot: [0, 0.3, 0] }, footR: { t: [-0.1, 0.088, -0.03], rot: [0, -0.2, 0] } },
    castFly: { spine: [-0.1, 0, 0], chest: [-0.12, 0, 0], neck: [-0.3, 0, 0], head: [-0.42, 0, 0],
      handL: { t: [0.12, 2.05, 0.2], pole: [0.8, 1.5, -0.6], rot: [0, 0, -1.2] }, handR: { t: [-0.12, 2.05, 0.2], pole: [-0.8, 1.5, -0.6], rot: [0, 0, 1.2] },
      footL: { t: [0.05, 0.1, -0.1], rot: [1.15, 0, 0] }, footR: { t: [-0.05, 0.14, -0.16], rot: [1.15, 0, 0] } },
  });
  let spin = 0;
  return assemble(H, {
    glow: GLOW, glowBase: 0.8, gloveColor: 0xc07a3a, suitRough: 0.42, suitMetal: 0.18, trimMetal: 0.7, trimRough: 0.28,
    extraMats: { cape: stdMat({ roughness: 0.55 }) },
    overlay(t, dt, st) {
      for (const k of ['tailL', 'tailR']) waveChain(H, k, t, { pitch: 0.06 + 0.12 * st.fly + 0.1 * st.air, pitchFall: 0.12, amp: 0.05 + 0.12 * st.fly, speed: 2 + 4 * st.fly, lag: 0.9, side: 0.03 + 0.05 * st.fly, ph: k === 'tailL' ? 0 : 1.7 });
    },
    update(dt, t, st, k) { spin += dt * (0.35 + 3 * k); ringM.rotation.z = -spin * 0.3; handM.rotation.z = -spin * 2.2; rMat.emissiveIntensity = 0.35 + 1.2 * k; rg.scale.setScalar(1 + 0.25 * k); rg.position.y = rp.y + 0.03 * st.fly; },
  });
}

// ================================================================= 3. PRISM (Prisma)
function buildPrism() {
  const IND = 0x221a68, IND2 = 0x140f44, LIL = 0xa87aff, LIL2 = 0xe2d4ff, GOLD = 0xf5c04a, GLOW = 0xd890ff, CY = 0x7ff0ff;
  const SPEC = [0xff5aa8, 0xffa040, 0xffe45a, 0x5dffa8, 0x4ad8ff, 0x8a6cff];
  const SK = 0xf3caa5, SK2 = 0xd69e78;
  const H = makeHero({ build: 'f', scale: 0.96, sw: 0.17, hw: 0.088 });
  const spec = (x, y) => { const d = (y - 1.02) * 0.9 - x * 0.75; if (d < 0 || d > 0.2) return -1; return Math.min(5, Math.floor(d / 0.2 * 6)); };
  buildBody(H, {
    skin: SK, glove: LIL, palm: 0x6a4ac8, sole: 0x1a1240, curl: 0.4,
    suit(x, y, z, part, nx, ny, nz) {
      const ax = Math.abs(x);
      if (part === 'neck') return mixHex(SK, SK2, sstep(1.56, 1.46, y) * 0.4);
      let c = mixHex(IND, IND2, clamp(-nz * 0.5 + 0.1) * 0.6);
      if (part === 'torso') {
        const k = z > -0.02 ? spec(x, y) : -1;
        if (k >= 0) c = SPEC[k];
        if (y > 1.4) c = mixHex(LIL, LIL2, clamp(ny) * 0.5);
        if (y < 0.98) c = mixHex(IND2, IND, 0.3);
      }
      if (part === 'shoulder') c = mixHex(LIL, LIL2, clamp(ny) * 0.6);
      if (part === 'leg' && ax < 0.13 && nz > 0.4 && y > 0.55 && y < 0.85) c = mixHex(IND, LIL, 0.25);
      return c;
    },
    boot(x, y, z) { return y > 0.36 ? LIL2 : mixHex(LIL, 0x6a4ac8, sstep(0.3, 0.04, y)); },
  });
  const T = H.bag('trim'); T.w = torsoW;
  T.add(torsoBand(H, 0.975, 1.005, 0.007, GOLD), GOLD, { w: torsoW });
  { const b = torsoPt(H, 0.99, 0, 0.016); T.add(new THREE.OctahedronGeometry(0.026), (x, y) => mixHex(CY, LIL2, (y - b.y) * 30 + 0.5), { p: [b.x, b.y, b.z], s: [0.8, 1.2, 0.6], flat: true, w: torsoW }); }
  // spectrum band edged with gold (left shoulder light entering the prism)
  for (const off of [0, 0.2]) { const pts = []; for (let i = 0; i <= 6; i++) { const y = lerp(1.03, 1.42, i / 6); const xx = ((y - 1.02) * 0.9 - off) / 0.75; pts.push([y, Math.atan2(xx, 0.1)]); } }
  T.add(torsoBand(H, 1.445, 1.47, 0.006, GOLD), GOLD, { w: (x, y) => [['chest', 1]] });
  for (const L of ['L', 'R']) {
    const s = L === 'L' ? 1 : -1, sp = H.J['arm' + L];
    T.add(new THREE.OctahedronGeometry(0.06), (x, y, z) => mixHex(LIL2, LIL, clamp((sp.y + 0.05 - y) * 10)), { p: [sp.x + s * 0.02, sp.y + 0.03, sp.z], s: [1.0, 0.55, 0.9], r: [0, 0.4, -s * 0.35], flat: true, w: (x, y, z) => [['arm' + L, 0.75], ['clav' + L, 0.25]] });
    T.add(new THREE.OctahedronGeometry(0.03), CY, { p: [sp.x + s * 0.055, sp.y + 0.075, sp.z], s: [0.6, 1.5, 0.6], r: [0, 0, -s * 0.5], flat: true, w: (x, y, z) => [['arm' + L, 0.75], ['clav' + L, 0.25]] });
    limbSleeve(H, T, 'arm' + L, 0.78, 0.99, (t) => 0.005 + 0.012 * t, LIL, 6, 3, 0.9);
    limbSleeve(H, T, 'leg' + L, 0.62, 0.65, 0.022, GOLD, 14, 1);
    limbSleeve(H, T, 'leg' + L, 0.48, 0.56, 0.008, LIL, 6, 2, 0.9);
  }
  const G = H.bag('glow');
  for (const L of ['L', 'R']) { limbLine(H, G, 'leg' + L, 0.08, 0.6, (t) => lerp(-0.5, -1.2, t), 0.004, CY, 14); limbLine(H, G, 'arm' + L, 0.15, 0.76, OUT, 0.0035, GLOW, 12); }
  for (const s of [-1, 1]) torsoLine(H, G, [[0.98, s * 1.5], [1.2, s * 1.62], [1.4, s * 1.4]], 0.0038, GLOW, 16, 0.006);
  // ponytail on a hair chain
  const tp = [v3(0, 1.8, -0.06), v3(0, 1.72, -0.16), v3(0, 1.55, -0.2), v3(0, 1.36, -0.2), v3(0, 1.18, -0.17)];
  H.addChain('hair', 'head', tp);
  const F = { rx: 0.093, ry: 0.11, rz: 0.102, jaw: 0.32, chin: 0.06, cheek: 0.07, skin: SK, skin2: SK2, blush: 0xf28a8a, blushAmt: 0.45, ear: 0.9,
    eye: { a: 0.37, e: 0.02, w: 0.0225, h: 0.022, col: 0x5a2cc8, col2: 0xc8a0ff, tilt: 0.16, lash: 0.0034, flick: true, look: 0.05 },
    brow: { col: 0x2a1a4a, th: 0.0045, arch: 0.06, tilt: 0.0, e: 0.27 },
    mouth: { w: 0.28, e: -0.56, smile: 0.12, smirk: -0.03, open: 0.04, col: 0x6a2a3a, lip: 0xd8708a }, nose: { r: 0.0105, len: 0.01 } };
  addHead(H, F, (hb, S) => {
    const hc = (x, y, z) => mixHex(0x3a1a9a, 0x7a4cf0, clamp((y + 0.05) * 5));
    hairCap(hb, F, hc, { front: 0.42, side: -0.05, back: -0.45, gx: 1.07, gy: 1.08, gz: 1.08, fp: 1.0 });
    // side-swept fringe
    for (const [az, tp2, r] of [[-0.55, [-0.06, -0.07, 0.04], 0.04], [-0.2, [-0.06, -0.06, 0.05], 0.042], [0.15, [-0.05, -0.04, 0.05], 0.04], [0.55, [0.02, -0.08, 0.03], 0.03], [-1.0, [-0.02, -0.1, 0.01], 0.032], [1.0, [0.02, -0.1, 0.0], 0.03]])
      lock(hb, S, az, 0.62, tp2, r, (x, y) => mixHex(0x5a2ae0, 0x9a6cff, clamp((y + 0.02) * 6)), { by: 0.02, bz: 0.02, flat: 0.45, off: -0.008 });
  });
  { // ponytail geometry (world rest coords) weighted along the hair chain
    const hb = H.bag('head'), pts = curvePts(tp.map((p) => p.clone()), 18);
    hb.add(sweep(pts, (u) => 0.05 * Math.pow(1 - u, 0.6) * (0.75 + 0.35 * Math.sin(Math.min(1, u * 3) * Math.PI)) + 0.004, 10, 0.75, { caps: true }), (x, y) => mixHex(0x7a4cf0, 0x5ae0ff, sstep(1.6, 1.15, y)), { w: chainWeight(H, 'hair', 'head', 0.4) });
    hb.add(new THREE.TorusGeometry(0.03, 0.009, 6, 16), GOLD, { p: [0, 1.77, -0.12], r: [1.0, 0, 0], w: 'head' });
    hb.add(new THREE.OctahedronGeometry(0.018), CY, { p: [0, 1.79, -0.1], s: [0.7, 1.4, 0.6], flat: true, w: 'head' });
  }
  // crystal fan behind the shoulders (glass, on the chest bone)
  const fan = new Bag();
  for (let i = 0; i < 7; i++) { const a = lerp(-1.25, 1.25, i / 6), len = 0.34 - Math.abs(a) * 0.07, c = SPEC[i % 6];
    fan.add(new THREE.OctahedronGeometry(1, 0), (x, y, z) => mixHex(0xffffff, c, 0.55 + 0.35 * clamp(-y)), { m: new M4().compose(v3(Math.sin(a) * 0.17, Math.cos(a) * 0.17 + 0.02, 0), new Q().setFromEuler(new E(0, 0, -a)), v3(0.032, len * 0.5, 0.018)).premultiply(new M4().makeTranslation(Math.sin(a) * len * 0.35, Math.cos(a) * len * 0.35, 0)), flat: true }); }
  fan.add(new THREE.OctahedronGeometry(0.045, 0), (x, y) => mixHex(0xffffff, CY, 0.4), { s: [1, 1.2, 0.7], flat: true });
  const gMat = stdMat({ roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.82, emissive: 0x6a3cff, emissiveIntensity: 0.45 });
  const fanM = new THREE.Mesh(fan.build(), gMat); fanM.userData.mat = 'crystal';
  const fp = torsoPt(H, 1.3, Math.PI, 0.07).sub(H.rest.chest), fg = new THREE.Group(); fg.position.copy(fp); fg.add(fanM); H.bones.chest.add(fg);
  stdPoses(H, {
    idle: { hips: [0.012, -0.01, 0], hipsR: [0, 0.12, -0.05], spine: [0.0, 0, 0.03], chest: [-0.03, -0.12, 0.04], head: [0.02, 0.12, -0.1],
      handL: { t: [0.2, 0.99, -0.02], pole: [1.0, 1.25, -0.5], rot: [0, 0.5, 0.25] }, handR: { t: [-0.26, 1.2, 0.2], pole: [-0.8, 0.7, -0.6], rot: [0, -0.6, 0.6] },
      footL: { t: [0.09, 0.088, 0.0], rot: [0, 0.15, 0] }, footR: { t: [-0.06, 0.088, 0.1], rot: [0, -0.5, 0] } },
    fly: { spine: [-0.06, 0, 0], chest: [-0.08, 0, 0], neck: [-0.32, 0, 0], head: [-0.4, 0, 0],
      handL: { t: [0.05, 2.08, 0.2], pole: [0.8, 1.6, -0.6], rot: [0, 0, -1.4] }, handR: { t: [-0.05, 2.08, 0.2], pole: [-0.8, 1.6, -0.6], rot: [0, 0, 1.4] },
      footL: { t: [0.05, 0.1, -0.1], rot: [1.2, 0, 0] }, footR: { t: [-0.06, 0.26, -0.26], rot: [1.1, 0, 0] } },
    cast: { chest: [0, 0.3, 0], head: [0, -0.22, 0],
      handR: { t: [-0.12, 1.42, 0.62], pole: [-0.9, 1.0, -0.2], rot: [0, 0, 1.4] }, handL: { t: [0.22, 1.0, 0.0], pole: [1.0, 1.2, -0.5] },
      footL: { t: [0.12, 0.088, 0.1], rot: [0, 0.2, 0] }, footR: { t: [-0.12, 0.088, -0.1], rot: [0, -0.4, 0] } },
    castFly: { spine: [-0.06, 0, 0], chest: [-0.08, 0, 0], neck: [-0.32, 0, 0], head: [-0.4, 0, 0],
      handR: { t: [-0.03, 2.2, 0.1], pole: [-0.8, 1.6, -0.6], rot: [0, 0, 1.4] }, handL: { t: [0.25, 0.95, -0.1], pole: [0.8, 1.2, -0.2] },
      footL: { t: [0.05, 0.1, -0.1], rot: [1.2, 0, 0] }, footR: { t: [-0.06, 0.26, -0.26], rot: [1.1, 0, 0] } },
  });
  return assemble(H, {
    glow: GLOW, glowBase: 1.0, gloveColor: 0xb35cff, suitRough: 0.38, suitMetal: 0.12, trimMetal: 0.55, trimRough: 0.2,
    overlay(t, dt, st) { waveChain(H, 'hair', t, { pitch: 0.1 + 0.3 * st.fly + 0.15 * st.air, pitchFall: 0.08, amp: 0.05 + 0.1 * st.fly, speed: 1.8 + 3 * st.fly, lag: 0.8, side: 0.04 + 0.04 * st.fly }); },
    update(dt, t, st, k) { fanM.rotation.z = 0.06 * Math.sin(t * 0.7); fg.scale.setScalar(1 + 0.05 * Math.sin(t * 1.3) + 0.35 * k); fg.rotation.x = -0.25 * st.fly; gMat.emissiveIntensity = 0.45 + 1.4 * k; },
  });
}

// ================================================================= 4. VERDANT
function leafShape(w, h) { const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10, a = t * Math.PI; pts.push([Math.sin(a) * w * (1 - 0.3 * t), -t * h]); } for (let i = 9; i >= 1; i--) { const t = i / 10, a = t * Math.PI; pts.push([-Math.sin(a) * w * (1 - 0.3 * t), -t * h]); } return pts; }
function buildVerdant() {
  const GR = 0x2c5a34, GR2 = 0x1a3a22, MOSS = 0x4f8a44, BARK = 0x5e3c22, BARK2 = 0x3c2614, LIME = 0xb9ff3c, LEAF = 0x5fae3a, LEAF2 = 0x2f6e2a;
  const SK = 0x6f4329, SK2 = 0x4a2a17;
  const H = makeHero({ build: 'm', scale: 1.04, mus: 1.12, sw: 0.2, hw: 0.096 });
  buildBody(H, {
    skin: SK, glove: 0x3e4a44, palm: 0x2a322e, sole: 0x22160c, curl: 0.7, handScale: 1.06,
    suit(x, y, z, part, nx, ny, nz) {
      const ax = Math.abs(x);
      if (part === 'neck') return mixHex(SK, SK2, sstep(1.56, 1.46, y) * 0.4);
      let c = mixHex(GR, GR2, clamp(-nz * 0.5 + 0.1) * 0.6 + sstep(1.0, 0.6, y) * 0.2);
      if (part === 'torso') {
        if (z > 0 && y > 1.14 && y < 1.42) c = mixHex(MOSS, GR, sstep(1.42, 1.16, y) * 0.6 + 0.3 * sstep(0.1, 0.16, ax)); // living-moss chest
        if (y < 1.0) c = mixHex(BARK2, BARK, 0.3);
      }
      if (part === 'arm' && y < 1.15) c = mixHex(BARK, BARK2, clamp(-nz) * 0.6);
      return c;
    },
    boot(x, y, z) { return mixHex(BARK, BARK2, sstep(0.4, 0.05, y) * 0.7 + (z > 0.1 ? 0.2 : 0)); },
  });
  const T = H.bag('trim'); T.w = torsoW;
  T.add(torsoBand(H, 0.97, 1.03, 0.01, BARK), (x, y, z) => mixHex(BARK, BARK2, 0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 9)), { w: torsoW });
  { const b = torsoPt(H, 1.0, 0, 0.016); T.add(plate(leafShape(0.024, 0.06), 0.008), LIME, { p: [b.x, b.y + 0.03, b.z], w: torsoW }); }
  // crossed bark harness straps
  for (const s of [-1, 1]) torsoLine(H, T, [[1.43, s * 0.85], [1.3, s * 0.45], [1.15, -s * 0.05], [1.02, -s * 0.4]], 0.014, BARK, 22, 0.01);
  for (const s of [-1, 1]) torsoLine(H, T, [[1.43, s * 2.3], [1.3, s * 2.7], [1.15, s * 3.14 + s * 0.02], [1.02, -s * 2.75]], 0.014, BARK, 22, 0.01);
  for (const L of ['L', 'R']) {
    const s = L === 'L' ? 1 : -1, sp = H.J['arm' + L];
    // layered leaf pauldron
    [[0.0, 0.05, 0.075, 0.13, LEAF2], [0.03, 0.02, 0.07, 0.12, LEAF], [0.06, -0.01, 0.06, 0.1, MOSS]].forEach(([dx, dy, w, h, c], i) => {
      const m = new M4().compose(v3(sp.x + s * (0.02 + dx), sp.y + 0.06 + dy, sp.z + (i - 1) * 0.03), new Q().setFromEuler(new E(-0.5 + i * 0.4, s * 1.4, s * 0.9, 'YXZ')), v3(1, 1, 1));
      T.add(plate(leafShape(w, h), 0.01, 0.004), (x, y, z) => mixHex(c, LIME, 0.0), { m, w: (x, y, z) => [['arm' + L, 0.7], ['clav' + L, 0.3]] }); });
    limbSleeve(H, T, 'arm' + L, 0.66, 0.99, (t) => 0.008 + 0.012 * t, (x, y, z) => mixHex(BARK, BARK2, 0.5 + 0.5 * Math.sin(y * 120)), 12, 4);
    limbSleeve(H, T, 'leg' + L, 0.46, 0.57, 0.012, (x, y, z) => (z > 0 ? BARK : BARK2), 12, 3);
    limbSleeve(H, T, 'leg' + L, 0.64, 0.68, 0.024, BARK2, 12, 1);
  }
  const G = H.bag('glow');
  for (const L of ['L', 'R']) { const sp = L === 'L' ? 1 : -1; limbLine(H, G, 'arm' + L, 0.08, 0.66, (t) => t * 4 * Math.PI * sp, 0.005, LIME, 22); limbLine(H, G, 'leg' + L, 0.08, 0.46, (t) => t * 3 * Math.PI * sp, 0.005, LIME, 18); }
  torsoLine(H, G, [[1.16, -0.9], [1.24, -0.4], [1.3, 0], [1.24, 0.4], [1.16, 0.9]], 0.0045, LIME, 20, 0.008);
  // leaf mantle
  cape(H, { top: 1.44, bot: 0.42, wTop: 0.2, wBot: 0.36, z0: -0.1, zb: -0.22, bones: 5, cols: 14, rows: 14, wrap: 0.14,
    hem: (u) => 0.07 * Math.pow(Math.abs(Math.sin(u * Math.PI * 4.5)), 0.7),
    outer: (u, v) => { const lu = frac2(u * 4.5), vein = Math.exp(-((lu - 0.5) ** 2) / 0.004); return mixHex(mixHex(LEAF2, LEAF, v * 0.7), MOSS, vein * 0.6 * v); },
    inner: (u, v) => mixHex(GR2, BARK2, v * 0.5) });
  const F = { rx: 0.104, ry: 0.122, rz: 0.114, jaw: 0.14, chin: 0.12, cheek: 0.04, skin: SK, skin2: SK2, blush: 0x8a4430, blushAmt: 0.25, ear: 1.05,
    eye: { a: 0.37, e: 0.03, w: 0.021, h: 0.022, col: 0x2a7a2a, col2: 0x9aff6a, tilt: -0.04, lash: 0.0022, look: 0.04, lashCol: 0x120a06 },
    brow: { col: 0x1a120c, th: 0.009, arch: 0.03, tilt: -0.05, e: 0.24 },
    mouth: { w: 0.3, e: -0.56, smile: 0.1, smirk: 0.0, open: 0, col: 0x3a1a12, lip: 0x7a4030 }, nose: { r: 0.015, len: 0.012 } };
  addHead(H, F, (hb, S) => {
    const hc = (x, y) => mixHex(0x120c08, 0x2e2014, clamp((y + 0.05) * 5));
    hairCap(hb, F, hc, { front: 0.5, side: 0.12, back: -0.5, gx: 1.06, gy: 1.07, gz: 1.07 });
    // top knot of locs
    const kn = S(3.14, 1.1, 0.02); blob(hb, [kn.x, kn.y + 0.03, kn.z - 0.01], [0.05, 0.045, 0.05], 0x1e140c, 12, 8);
    hb.add(new THREE.TorusGeometry(0.032, 0.008, 6, 14), LIME, { p: [kn.x, kn.y + 0.005, kn.z - 0.01], r: [Math.PI / 2 - 0.3, 0, 0] });
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; lock(hb, S, 3.14 + Math.sin(a) * 0.4, 1.05 + Math.cos(a) * 0.15, [Math.sin(a) * 0.05, -0.08, -0.07 + Math.cos(a) * 0.02], 0.014, 0x221810, { by: 0.05, flat: 1, rs: 6, pow: 0.15, off: 0.02 }); }
    // trimmed beard + moustache
    const bc = (x, y) => mixHex(0x2a1c10, 0x4a3420, clamp((y + 0.05) * 4));
    const bp = []; for (let i = 0; i <= 14; i++) { const u = i / 14 * 2 - 1; bp.push(S(u * 1.3, -0.3 - 0.58 * Math.pow(Math.cos(u * Math.PI / 2), 1.2), 0.004)); }
    hb.add(sweep(curvePts(bp, 28), (u) => 0.008 + 0.014 * Math.pow(Math.sin(u * Math.PI), 1.5), 8, 0.55), bc);
    const ms = []; for (let i = 0; i <= 8; i++) { const u = i / 8 * 2 - 1; ms.push(S(u * 0.36, -0.4 + 0.08 * u * u, 0.005)); }
    hb.add(sweep(ms, (u) => 0.0065 * Math.pow(Math.sin(u * Math.PI), 0.6) + 0.002, 6, 0.6), bc);
  });
  stdPoses(H, {
    idle: { hips: [0.0, -0.012, 0], hipsR: [0, 0.04, 0], chest: [-0.06, -0.05, 0], head: [-0.02, 0.06, 0],
      handL: { t: [0.3, 0.95, 0.08], pole: [0.9, 1.1, -0.6], rot: [0, 0, -0.1] }, handR: { t: [-0.3, 0.95, 0.08], pole: [-0.9, 1.1, -0.6], rot: [0, 0, 0.1] },
      footL: { t: [0.19, 0.088, 0.02], rot: [0, 0.3, 0] }, footR: { t: [-0.19, 0.088, 0.0], rot: [0, -0.3, 0] } },
    fly: { spine: [-0.06, 0, 0], chest: [-0.1, 0, 0], neck: [-0.3, 0, 0], head: [-0.42, 0, 0],
      handL: { t: [0.72, 1.42, -0.02], pole: [0.5, 1.4, -0.8], rot: [0, 0, -0.3] }, handR: { t: [-0.72, 1.42, -0.02], pole: [-0.5, 1.4, -0.8], rot: [0, 0, 0.3] },
      footL: { t: [0.09, 0.1, -0.1], rot: [1.1, 0.1, 0] }, footR: { t: [-0.09, 0.14, -0.14], rot: [1.1, -0.1, 0] } },
    cast: { hips: [0, -0.04, 0], spine: [0.1, 0, 0], chest: [0.1, 0, 0],
      handL: { t: [0.16, 1.15, 0.5], pole: [0.9, 1.0, -0.2], rot: [0, 0, -1.4] }, handR: { t: [-0.16, 1.15, 0.5], pole: [-0.9, 1.0, -0.2], rot: [0, 0, 1.4] },
      footL: { t: [0.2, 0.088, 0.1], rot: [0, 0.3, 0] }, footR: { t: [-0.2, 0.088, -0.08], rot: [0, -0.3, 0] } },
    castFly: { spine: [-0.06, 0, 0], chest: [-0.1, 0, 0], neck: [-0.3, 0, 0], head: [-0.42, 0, 0],
      handL: { t: [0.12, 2.12, 0.18], pole: [0.8, 1.6, -0.6], rot: [0, 0, -1.4] }, handR: { t: [-0.12, 2.12, 0.18], pole: [-0.8, 1.6, -0.6], rot: [0, 0, 1.4] },
      footL: { t: [0.09, 0.1, -0.1], rot: [1.1, 0, 0] }, footR: { t: [-0.09, 0.14, -0.14], rot: [1.1, 0, 0] } },
  });
  return assemble(H, {
    glow: LIME, glowBase: 0.9, gloveColor: 0x8fe03c, suitRough: 0.62, trimMetal: 0.15, trimRough: 0.6,
    extraMats: { cape: stdMat({ roughness: 0.6 }) },
    overlay(t, dt, st) { waveChain(H, 'cape', t, { pitch: 0.1 + 0.02 * st.fly + 0.1 * st.air, pitchFall: 0.06, amp: 0.035 + 0.12 * st.fly, speed: 1.6 + 4 * st.fly, lag: 0.9, side: 0.03 + 0.04 * st.fly }); },
  });
}
const frac2 = (x) => x - Math.floor(x);

export const HEROES_A = {
  ribbon: { name: 'Rally', tagline: 'Tie the world together.', build: buildRibbon },
  chrona: { name: 'Chrona', tagline: 'Take all the time you need.', build: buildChrona },
  prism: { name: 'Prisma', tagline: 'Every light has a story.', build: buildPrism },
  verdant: { name: 'Verdant', tagline: 'Where I walk, it grows.', build: buildVerdant },
};
