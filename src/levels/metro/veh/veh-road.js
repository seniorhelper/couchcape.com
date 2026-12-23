// Road vehicles: sedan, SUV, pickup, cargo van, cheap parked cars.
import { THREE, Builder, atlas, skin, finishVehicle, V3, label, draw, shade, mix, rawExtrude, rawBox } from './veh-core.js';
import { rng, canvasTexture, clamp, blobShadow, mergeGeometries } from './util.js';

const ROAD_DUST = { c: 0x7d7566, h: 0.75, k: 0.22 };
export const roadAtlas = (key = 'road', extra) => atlas(key, extra);

/** Shared details for a skinned car. cfg: see the specs below. */
export function carDetails(b, sk, cfg) {
  const { zF, zR } = sk, body = cfg.body, wF = sk.plan(zF), wR = sk.plan(zR);
  const f = cfg.front, r = cfg.rear;
  // front fascia
  if (f.grille) b.decal('+z', 0, f.grille[0], zF + 0.005, f.grille[1], f.grille[2], { r: f.grilleR || 'grille', c: f.grilleC ?? 0xffffff });
  if (f.intake) b.decal('+z', 0, f.intake[0], zF + 0.005, f.intake[1], f.intake[2], { r: 'mesh' });
  for (const s of [1, -1]) {
    if (f.lamp) {
      const [y, w, h] = f.lamp, x = wF - w / 2 - 0.02;
      b.decal('+z', s * x, y, zF + 0.006, w, h, { r: 'headlamp', uv: s > 0 ? [0, 0, 1, 1] : [1, 0, 0, 1] });
    }
    if (r.lamp) { const [y, w, h] = r.lamp, x = wR - w / 2 - 0.02; b.decal('-z', s * x, y, zR - 0.006, w, h, { r: 'tail' }); }
  }
  if (f.wrap) sk.patch(zF - 0.004, zF - f.wrap[0], f.wrap[1], f.wrap[2], { r: 'headlamp', uv: [0.55, 0.1, 0.95, 0.9], off: 0.006 });
  if (r.wrap) sk.patch(zR + r.wrap[0], zR + 0.004, r.wrap[1], r.wrap[2], { r: 'tail', uv: [0.05, 0.3, 0.6, 0.58], off: 0.006 });
  if (r.plate) b.decal('-z', 0, r.plate, zR - 0.006, 0.31, 0.155, { r: 'plate' });
  if (f.plate) b.decal('+z', 0, f.plate, zF + 0.008, 0.31, 0.155, { r: 'plate' });
  // seams, handles, mirrors
  for (const z of cfg.seams || []) sk.seam(z, 1, cfg.seamTop ?? 5.3);
  for (const z of cfg.handles || []) for (const s of [1, -1]) { const p = sk.pt(z, cfg.handleS ?? 4.35, s, 0.012); b.box(p[0], p[1], p[2], 0.03, 0.028, 0.17, { c: cfg.handleC ?? body, r: 'paint', bv: 0.008 }); }
  if (cfg.mirror) for (const s of [1, -1]) {
    const [z, y, sz] = cfg.mirror, p = sk.pt(z, 6.0, s, 0);
    b.box(p[0] + s * 0.07, y, z, 0.16, 0.035, 0.05, { c: 0x121314, r: 'semi', bv: 0.01 });
    b.box(p[0] + s * (0.13 + sz * 0.4), y + 0.02, z - 0.01, sz * 0.9, sz * 0.62, 0.09, { c: cfg.mirrorC ?? body, r: 'paint', bv: 0.022 });
    b.decal('-z', p[0] + s * (0.13 + sz * 0.4), y + 0.02, z - 0.058, sz * 0.74, sz * 0.48, { r: 'glass', uv: [0.2, 0.5, 0.8, 0.95] });
  }
  if (cfg.exhaust) b.cyl(cfg.exhaust[0], cfg.exhaust[1], zR + 0.04, 0.035, 0.16, { axis: 'z', c: 0x9a9da0, r: 'metal', seg: 8 });
  // wheels
  const wh = cfg.wheel;
  for (const a of cfg.axles) for (const s of [1, -1]) b.wheel(s * (sk.plan(a) - wh.W / 2 - (wh.inset ?? 0.035)), wh.R, a, wh.R, wh.W, s, { rim: wh.rim || 'rimCar', rr: wh.rr ?? 0.66, seg: wh.seg || 20, dish: wh.dish, rimC: wh.rimC, cheap: wh.cheap, tread: wh.tread });
}

const PAINTS = { silver: 0xa9adb1, white: 0xe6e6e1, black: 0x1a1b1d, graphite: 0x4a4e53, red: 0x8e1b1f, blue: 0x263f66, green: 0x2f4a3c, tan: 0xb5a488, navy: 0x1c2a44, maroon: 0x5a1a22, gray: 0x6d7175, beige: 0xc4b79c };
export const paintColor = c => (typeof c === 'string' ? (PAINTS[c] ?? 0xa9adb1) : (c ?? 0xa9adb1));

function sedanSpec(body) {
  return {
    size: [1.86, 1.46, 4.86], body,
    skin: {
      W: 0.93, crown: 0.05,
      top: [[2.43, 0.66], [2.38, 0.74], [2.22, 0.8], [1.7, 0.87], [1.15, 0.95], [0.3, 0.98], [-1.0, 1.0], [-1.7, 1.01], [-2.15, 0.99], [-2.35, 0.95], [-2.42, 0.86], [-2.43, 0.78]],
      bot: [[2.43, 0.27], [2.3, 0.21], [1.95, 0.185], [-1.95, 0.195], [-2.3, 0.25], [-2.43, 0.33]],
      roof: { zc: 1.15, zf: 0.12, zr: -0.82, zd: -1.78, line: [[0.12, 1.43], [-0.25, 1.46], [-0.55, 1.45], [-0.82, 1.42]], wr: 0.7, crown: 0.03 },
      arches: [{ z: 1.44, y: 0.335, r: 0.385 }, { z: -1.36, y: 0.335, r: 0.385 }],
      plan: { noseLen: 1.3, noseTaper: 0.07, tailLen: 1.2, tailTaper: 0.06, cornerF: 0.34, roundF: 0.2, cornerR: 0.24, roundR: 0.11 },
      zones: [{ z0: -0.27, z1: -0.37, kind: 'pillar' }], rearQuarter: false,
      colors: { body }, lower: { j: 1, c: 0x151617, all: true },
    },
    front: { grille: [0.53, 0.74, 0.12], intake: [0.33, 1.05, 0.12], lamp: [0.62, 0.36, 0.1], wrap: [0.3, 3.9, 5.0] },
    rear: { lamp: [0.86, 0.38, 0.11], wrap: [0.24, 3.9, 5.0], plate: 0.58 },
    seams: [0.92, -0.32, -1.16], handles: [0.02, -0.98], mirror: [0.9, 1.04, 0.2], exhaust: [-0.5, 0.25],
    wheel: { R: 0.335, W: 0.225, rr: 0.7 }, axles: [1.44, -1.36],
  };
}
function suvSpec(body) {
  return {
    size: [1.95, 1.78, 4.95], body,
    skin: {
      W: 0.975, crown: 0.05,
      top: [[2.47, 0.88], [2.42, 0.96], [2.22, 1.0], [1.6, 1.06], [1.05, 1.11], [-1.6, 1.13], [-2.3, 1.12], [-2.42, 1.06], [-2.47, 0.96]],
      bot: [[2.47, 0.4], [2.3, 0.33], [1.9, 0.3], [-1.9, 0.31], [-2.3, 0.36], [-2.47, 0.46]],
      roof: { zc: 1.05, zf: 0.22, zr: -2.08, zd: -2.36, line: [[0.28, 1.74], [-0.4, 1.77], [-1.6, 1.76], [-2.08, 1.72]], wr: 0.79, crown: 0.03, drop: 0.04 },
      arches: [{ z: 1.45, y: 0.39, r: 0.45 }, { z: -1.45, y: 0.39, r: 0.45 }],
      plan: { noseLen: 1.0, noseTaper: 0.06, tailLen: 0.8, tailTaper: 0.04, cornerF: 0.3, roundF: 0.18, cornerR: 0.2, roundR: 0.1 },
      zones: [{ z0: 0.02, z1: -0.08, kind: 'pillar' }, { z0: -1.18, z1: -1.3, kind: 'body' }], rearQuarter: true,
      colors: { body }, lower: { j: 1, c: 0x18191a, all: true },
    },
    front: { grille: [0.76, 0.9, 0.24], intake: [0.47, 1.1, 0.14], lamp: [0.92, 0.4, 0.1], wrap: [0.3, 3.8, 5.0] },
    rear: { lamp: [1.02, 0.3, 0.16], wrap: [0.24, 3.8, 5.4], plate: 0.82 },
    seams: [0.98, -0.08, -1.24], handles: [-0.02, -1.15], mirror: [0.95, 1.2, 0.23], exhaust: [-0.6, 0.33], handleS: 4.5,
    wheel: { R: 0.37, W: 0.25, rr: 0.68 }, axles: [1.45, -1.45],
    more: (b, sk) => {   // roof rails, rear wiper, lower cladding on the arches
      for (const s of [1, -1]) b.box(s * 0.62, 1.79, -0.9, 0.04, 0.035, 2.3, { c: 0x1b1c1d, r: 'semi', bv: 0.012 });
      b.rod([0, 1.48, sk.zR - 0.2], [0.3, 1.38, sk.zR - 0.17], 0.008, { c: 0x111111, r: 'semi', seg: 4 });
    },
  };
}

function buildCar(spec, o = {}) {
  const grp = new THREE.Group(), b = new Builder(o.atlas || roadAtlas(), { dust: o.dust === undefined ? ROAD_DUST : o.dust });
  const sk = skin(b, spec.skin);
  carDetails(b, sk, spec);
  if (spec.more) spec.more(b, sk, grp);
  return { grp, b, sk };
}

/** Mid-size sedan. o: { color } */
export function sedan(o = {}) {
  const spec = sedanSpec(paintColor(o.color ?? 'silver'));
  const { grp, b } = buildCar(spec, o); b.attach(grp);
  return finishVehicle(grp, 'sedan', spec.size);
}
/** Mid-size SUV / crossover. o: { color } */
export function suv(o = {}) {
  const spec = suvSpec(paintColor(o.color ?? 'graphite'));
  const { grp, b } = buildCar(spec, o); b.attach(grp);
  return finishVehicle(grp, 'suv', spec.size);
}

// ---------------------------------------------------------------------------------------------------------
// Pickup: crew cab + 1.7 m bed. Options: color, rack (ladder rack), bedLoad: 'lumber' | 'tools' | 'hay' | null, dusty
// ---------------------------------------------------------------------------------------------------------
const archPts = (zc, yc, r, sill, n = 10) => { const t0 = Math.asin(clamp((sill - yc) / r, -1, 1)), out = []; for (let k = 0; k <= n; k++) { const t = t0 + (Math.PI - 2 * t0) * k / n; out.push([zc - r * Math.cos(t), yc + r * Math.sin(t)]); } return out; };   // rear -> front

export function pickup(o = {}) {
  const body = paintColor(o.color ?? 'white'), grp = new THREE.Group();
  const b = new Builder(roadAtlas(), { dust: o.dusty ? { c: 0x8a7a60, h: 1.0, k: 0.55 } : ROAD_DUST });
  const W = 1.0, BZ = -0.86, ZR = -2.92, AF = 1.98, AR = -1.72, WR = 0.415;
  const sk = skin(b, {
    W, crown: 0.025, flat: true, shoulder: 0.04,
    top: [[2.95, 1.17], [2.92, 1.22], [2.75, 1.25], [2.2, 1.27], [1.3, 1.3], [BZ, 1.31]],
    bot: [[2.95, 0.44], [2.75, 0.4], [2.3, 0.4], [BZ, 0.47]],
    roof: { zc: 1.28, zf: 0.45, zr: -0.76, zd: BZ, line: [[0.45, 1.93], [-0.1, 1.96], [-0.76, 1.94]], wr: 0.87, crown: 0.025, drop: 0.04 },
    arches: [{ z: AF, y: 0.42, r: 0.5 }],
    plan: { noseLen: 0.5, noseTaper: 0.025, cornerF: 0.14, roundF: 0.07, cornerR: 0.04, roundR: 0.01 },
    zones: [{ z0: -0.05, z1: -0.15, kind: 'pillar' }], rearGlass: false,
    colors: { body }, lower: { j: 1, c: 0x18191a, all: true },
  });
  carDetails(b, sk, {
    body, front: { grille: [0.86, 1.22, 0.5], lamp: [0.98, 0.33, 0.2], plate: 0.53 }, rear: {},
    seams: [1.28, -0.1, -0.84], handles: [0.05, -0.7], mirror: [1.0, 1.42, 0.27], handleS: 4.6, seamTop: 5.4, mirrorC: 0x1a1b1c,
    wheel: { R: WR, W: 0.275, rr: 0.66, rim: o.old ? 'rimSteel' : 'rimTruck', rimC: o.old ? 0xc9c3b4 : undefined }, axles: [AF],
  });
  // front bumper + chrome grille surround
  b.extrude([[2.9, 0.3], [3.02, 0.32], [3.05, 0.45], [3.02, 0.62], [2.9, 0.64]], -W + 0.02, W - 0.02, { c: 0xc8cbcd, r: 'chrome', bv: 0.02, crease: 50 });
  b.box(0, 0.86, 2.95, 1.24, 0.5, 0.03, { c: 0x141516, r: 'semi' });
  b.decal('+z', 0, 0.86, 2.967, 1.2, 0.46, { r: 'grille' });
  const GC = { c: 0xc8cbcd, r: 'chrome', bv: 0.01 };
  for (const y of [0.6, 1.12]) b.box(0, y, 2.965, 1.32, 0.05, 0.05, GC);
  for (const x of [-0.64, 0.64]) b.box(x, 0.86, 2.965, 0.05, 0.56, 0.05, GC);
  b.box(0, 0.86, 2.972, 1.24, 0.06, 0.03, GC);
  b.decal('-z', 0, 1.6, BZ - 0.004, 1.38, 0.38, { r: 'glass', uv: [0.1, 0.4, 0.9, 0.95] });   // cab back window
  // running boards
  for (const s of [1, -1]) b.box(s * 0.98, 0.36, 0.2, 0.16, 0.04, 2.3, { c: 0x1d1e1f, r: 'semi', bv: 0.01 });
  if (o.flatbed) return ranchFlatbed(b, grp, o, { W, BZ, ZR, AR, WR, body });
  // ---- bed ----
  const P = { c: body, r: 'paint' }, BED = { c: 0x232425, r: 'semi', dust: 0.6 };
  const wallP = [[BZ - 0.04, 0.5], [BZ - 0.04, 1.3], [ZR, 1.3], [ZR, 0.58], ...archPts(AR, 0.42, 0.5, 0.58)];
  for (const s of [1, -1]) {
    b.extrude(wallP, s * (W - 0.05), s * W, { ...P, bv: 0.012, crease: 40 });
    b.box(s * (W - 0.045), 1.31, (BZ - 0.04 + ZR) / 2, 0.09, 0.025, (BZ - 0.04) - ZR, { c: 0x1d1e1f, r: 'semi' });   // bed rail cap
    b.decal('-z', s * (W - 0.06), 1.05, ZR - 0.006, 0.1, 0.4, { r: 'tail' });
    b.slab(s * 0.78, 0.82, AR, 0.36, 0.32, 1.0, { ...BED, bv: 0.05 });   // inner wheel tub
  }
  b.slab(0, 0.8, (BZ + ZR) / 2, 2 * W - 0.1, 0.03, BZ - ZR - 0.06, BED);                 // bed floor
  b.slab(0, 0.8, BZ - 0.07, 2 * W - 0.1, 0.5, 0.06, { ...P, bv: 0.01 });                 // bed front wall
  b.box(0, 1.04, ZR + 0.03, 2 * W - 0.1, 0.52, 0.06, { ...P, bv: 0.012 });                // tailgate
  b.box(0, 1.22, ZR - 0.004, 0.2, 0.04, 0.02, { c: 0x111111, r: 'semi' });               // tailgate handle
  b.decal('-z', 0, 0.94, ZR - 0.005, 0.31, 0.155, { r: 'plate' });
  b.box(0, 0.62, ZR - 0.06, 2 * W - 0.05, 0.16, 0.14, { c: 0xc8cbcd, r: 'chrome', bv: 0.02 });   // step bumper
  b.box(0, 0.52, ZR - 0.17, 0.08, 0.08, 0.18, { c: 0x1a1a1a, r: 'semi' });               // hitch
  b.box(0, 0.58, (BZ + ZR) / 2, 2 * W - 0.3, 0.1, BZ - ZR, { c: 0x161718, r: 'semi' });   // bed underside
  for (const s of [1, -1]) b.wheel(s * (W - 0.14 - 0.035), WR, AR, WR, 0.275, s, { rim: 'rimTruck', rr: 0.66, seg: 20 });
  for (const s of [1, -1]) { // rear arch liner
    const A = archPts(AR, 0.42, 0.5, 0.58, 6); for (let k = 0; k < A.length - 1; k++) b.quad([s * (W - 0.05), A[k][1], A[k][0]], [s * (W - 0.05), A[k + 1][1], A[k + 1][0]], [s * (W - 0.35), A[k + 1][1], A[k + 1][0]], [s * (W - 0.35), A[k][1], A[k][0]], { c: 0x0b0b0c, r: 'matte', flip: s < 0 });
  }
  // ---- rack + load ----
  if (o.rack) {
    const RK = { c: 0x26282a, r: 'semi' }, top = 2.05;
    for (const z of [BZ - 0.15, ZR + 0.12]) { for (const s of [1, -1]) b.box(s * (W - 0.05), (1.32 + top) / 2, z, 0.05, top - 1.32, 0.05, RK); b.box(0, top, z, 2 * W - 0.04, 0.05, 0.06, RK); }
    for (const s of [1, -1]) b.box(s * (W - 0.05), top - 0.25, (BZ + ZR) / 2, 0.04, 0.04, BZ - ZR - 0.2, RK);
    b.box(0, top + 0.03, BZ - 0.15, 2 * W - 0.04, 0.01, 0.04, { c: 0x111111, r: 'matte' });
  }
  const load = o.bedLoad;
  if (load === 'lumber') {
    const lb = (x, y, z, w, h, l) => { b.box(x, y, z, w, h, l, { c: 0xd2b582, r: 'woodSide', dust: 0 }); b.decal('-z', x, y, z - l / 2 - 0.002, w, h, { r: 'woodEnd', dust: 0 }); };
    const y0 = o.rack ? 2.08 : 0.84, L = o.rack ? 3.66 : 2.44, z = o.rack ? -0.5 : (BZ + ZR) / 2 - 0.35;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) lb(-0.35 + i * 0.14, y0 + j * 0.045 + 0.02, z, 0.135, 0.04, L);
    if (o.rack) for (const s of [1, -1]) b.rod([s * 0.48, y0 + 0.16, z + 0.9], [s * 0.48, y0 + 0.0, z + 0.9], 0.01, { c: 0xd8a21c, r: 'semi', seg: 4 });
  } else if (load === 'tools') {
    b.slab(0, 1.3, BZ - 0.3, 2 * W - 0.06, 0.45, 0.48, { c: 0x9a9ea1, r: 'diamond', bv: 0.02 });   // crossover toolbox
    b.slab(0.4, 0.83, -2.0, 0.6, 0.35, 0.4, { c: 0xb33f1c, r: 'semi', bv: 0.03 });                // job box
    b.cyl(-0.45, 0.83 + 0.2, -2.2, 0.2, 0.42, { axis: 'y', c: 0x2f5a8a, r: 'semi', seg: 12 });     // cooler/water jug
    b.slab(-0.3, 0.83, -1.5, 0.5, 0.12, 0.7, { c: 0x6a6f72, r: 'metal' });
  } else if (load === 'hay') {
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const x = -0.42 + i * 0.84, y = 0.84 + 0.2 + j * 0.37, z = -1.25 - (j ? 0.5 : 0); b.box(x, y, z, 0.46, 0.36, 0.92, { c: 0xffffff, r: 'hay', bv: 0.05, dust: 0 }); }
    for (let i = 0; i < 2; i++) b.box(-0.42 + i * 0.84, 1.04, -2.3, 0.46, 0.36, 0.92, { c: 0xffffff, r: 'hay', bv: 0.05, dust: 0 });
  }
  b.attach(grp);
  const ud = grp.userData;
  ud.anchors = { tailgate: V3(0, 1.1, ZR - 0.05), bed: V3(0, 0.85, -1.8), driverDoor: V3(W + 0.01, 1.1, 0.55), rack: V3(0, 2.05, -1.8) };
  ud.stands = { tailgate: V3(0, 0, ZR - 1.1), driverDoor: V3(W + 1.0, 0, 0.6) };
  return finishVehicle(grp, 'pickup', [2.05, o.rack ? 2.1 : 1.95, 5.95]);
}

/** Steel flatbed with headache rack, stake pockets and hay bales (used by ranchTruck). */
function ranchFlatbed(b, grp, o, { W, BZ, ZR, AR, WR, body }) {
  const r2 = rng(o.seed ?? 9), DY = 0.98, DW = 1.06, Z0 = BZ - 0.1, DZC = (Z0 + ZR) / 2, DL = Z0 - ZR;
  const STEEL = { c: 0x3b3a37, r: 'semi', dust: 1.2 };
  b.box(0, DY - 0.06, DZC, 2 * DW, 0.12, DL, { ...STEEL, bv: 0.015 });
  b.tile('+y', 0, DY + 0.001, DZC, 2 * DW - 0.06, DL - 0.06, 0.7, 0.7, { r: 'diamond', c: 0x8d8778, dust: 1.4 });
  for (const s of [1, -1]) {
    for (let k = 0; k < 5; k++) b.box(s * (DW + 0.02), DY - 0.05, Z0 - 0.15 - k * (DL - 0.3) / 4, 0.05, 0.12, 0.08, STEEL);   // stake pockets
    b.box(s * 0.42, 0.7, DZC, 0.1, 0.18, DL - 0.1, { c: 0x161718, r: 'semi' });   // frame rails
    b.box(s * 0.84, 0.86, AR, 0.34, 0.03, 1.15, STEEL);   // flat-top fender over each rear wheel
    b.decal('-z', s * 0.9, 0.76, ZR - 0.006, 0.12, 0.18, { r: 'tail' });
  }
  // headache rack (pipe)
  const RK = { c: 0x2c2b29, r: 'semi', dust: 1 }, top = DY + 0.95;
  for (const s of [1, -1]) b.rod([s * (DW - 0.06), DY, Z0 - 0.04], [s * (DW - 0.06), top, Z0 - 0.04], 0.035, { ...RK, seg: 8 });
  b.rod([-(DW - 0.06), top, Z0 - 0.04], [DW - 0.06, top, Z0 - 0.04], 0.035, { ...RK, seg: 8 });
  for (const x of [-0.5, 0, 0.5]) b.rod([x, DY, Z0 - 0.04], [x, top, Z0 - 0.04], 0.02, { ...RK, seg: 6 });
  b.box(0, 0.62, ZR - 0.05, 2 * W - 0.05, 0.14, 0.12, { c: 0x6f6a60, r: 'metal', bv: 0.02 });   // rear bumper
  b.box(0, 0.55, ZR - 0.17, 0.08, 0.08, 0.18, { c: 0x1a1a1a, r: 'semi' });
  b.cyl(0, 0.62, ZR - 0.27, 0.04, 0.08, { c: 0xb5b2aa, r: 'chrome', seg: 10 });   // hitch ball
  for (const s of [1, -1]) b.wheel(s * (W - 0.14 - 0.035), WR, AR, WR, 0.275, s, { rim: o.old ? 'rimSteel' : 'rimTruck', rimC: o.old ? 0xc9c3b4 : undefined, rr: 0.66, seg: 20 });
  // hay bales (small square bales, 2 layers), slightly irregular
  const bales = [];
  if (o.bedLoad !== null && o.bedLoad !== 'none') {
    const n = o.bales ?? 7, spots = [[-0.48, 0, Z0 - 0.55], [0.48, 0, Z0 - 0.55], [-0.48, 0, Z0 - 1.5], [0.48, 0, Z0 - 1.5], [0, 1, Z0 - 0.75], [0, 1, Z0 - 1.7], [-0.48, 0, ZR + 0.3]];
    for (let i = 0; i < Math.min(n, spots.length); i++) {
      const [x, layer, z] = spots[i], y = DY + 0.18 + layer * 0.36;
      if (i >= 4) b.box(x, y, z, 0.92, 0.35, 0.46, { c: 0xffffff, r: 'hay', bv: 0.05, dust: 0.2, rot: [0, (r2() - 0.5) * 0.12, 0] });
      else b.box(x, y, z, 0.46, 0.35, 0.92, { c: 0xffffff, r: 'hay', bv: 0.05, dust: 0.2, rot: [0, (r2() - 0.5) * 0.12, 0] });
      bales.push(V3(x, y + 0.18, z));
    }
  }
  b.attach(grp);
  const ud = grp.userData;
  ud.anchors = { deck: V3(0, DY, DZC), deckRear: V3(0, DY, ZR), driverDoor: V3(W + 0.01, 1.1, 0.55), hitch: V3(0, 0.62, ZR - 0.27) };
  ud.stands = { rear: V3(0, 0, ZR - 1.1), driverDoor: V3(W + 1.0, 0, 0.6), side: V3(DW + 0.9, 0, DZC) };
  ud.bales = bales;
  return finishVehicle(grp, o.name ?? 'pickup', [2.12, 1.96, 6.05]);
}
/**
 * ranchTruck(o) -> an older, dusty crew-cab pickup with a steel flatbed, pipe headache rack, steel wheels and hay bales.
 * o: { color (default faded green), bales (0..7, default 7), seed }. userData: anchors { deck, deckRear, driverDoor, hitch }, stands, bales
 */
export function ranchTruck(o = {}) {
  return pickup({ color: o.color ?? 0x6f7a5e, flatbed: true, old: true, dusty: true, bales: o.bales, seed: o.seed, name: 'ranchTruck', bedLoad: o.bales === 0 ? 'none' : 'hay' });
}

// ---------------------------------------------------------------------------------------------------------
// Cargo van (high roof): rear barn doors open onto steel shelving. o: { color, signText, signColor, seed }
// ---------------------------------------------------------------------------------------------------------
export function cargoVan(o = {}) {
  const body = paintColor(o.color ?? 'white'), grp = new THREE.Group(), b = new Builder(roadAtlas(), { dust: ROAD_DUST });
  const W = 1.01, ZF = 2.96, ZR = -2.96, RF = 0.62, RFL = 2.55;
  const sk = skin(b, {
    W, crown: 0.06, flat: true, shoulder: 0.012,
    top: [[ZF, 0.95], [2.9, 1.04], [2.7, 1.12], [2.3, 1.19], [1.95, 1.23], [ZR + 0.05, 1.24], [ZR, 1.22]],
    bot: [[ZF, 0.36], [2.75, 0.33], [2.3, 0.33], [-2.6, 0.36], [ZR, 0.42]],
    roof: { zc: 1.95, zf: 1.05, zr: ZR - 0.01, zd: ZR - 0.03, line: [[1.05, 1.98], [0.75, 2.28], [0.45, 2.48], [0.0, RFL], [ZR, RFL]], wr: W - 0.03, crown: 0.04, drop: 0.03, edge: 0.06 },
    arches: [{ z: 2.0, y: 0.37, r: 0.43 }, { z: -1.66, y: 0.37, r: 0.43 }],
    plan: { noseLen: 0.6, noseTaper: 0.05, cornerF: 0.25, roundF: 0.14, cornerR: 0.05, roundR: 0.02 },
    zones: [{ z0: 1.15, z1: ZR, kind: 'body' }], rearGlass: false, capR: null,
    colors: { body }, lower: { j: 1, c: 0x1b1c1d, all: true }, step: 0.5,
  });
  carDetails(b, sk, {
    body, front: { grille: [0.62, 0.86, 0.22], lamp: [0.86, 0.3, 0.14], plate: 0.42 }, rear: {},
    seams: [1.95, 1.05, -0.35, -1.25], handles: [1.2, -0.45], mirror: [1.85, 1.38, 0.3], handleS: 4.4, mirrorC: 0x1a1b1c,
    wheel: { R: 0.36, W: 0.23, rr: 0.62, rim: 'rimSteel' }, axles: [2.0, -1.66],
  });
  b.extrude([[2.88, 0.24], [2.99, 0.27], [3.01, 0.38], [2.99, 0.5], [2.88, 0.52]], -W + 0.03, W - 0.03, { c: 0x1d1e1f, r: 'semi', bv: 0.02, crease: 50 });
  b.box(0, 0.42, ZR - 0.06, 2 * W - 0.06, 0.12, 0.14, { c: 0x1d1e1f, r: 'semi', bv: 0.02 });   // rear bumper/step
  // ---- interior (visible with the rear doors open) ----
  const IY0 = 0.52, IY1 = RFL - 0.08, IZ0 = 0.95, IX = W - 0.09;
  const IN = { c: 0xb9bcbd, r: 'matte', dust: 0 };
  b.slab(0, IY0 - 0.02, (IZ0 + ZR) / 2, 2 * IX, 0.03, IZ0 - ZR, { c: 0x2d2e2f, r: 'semi', dust: 0.2 });
  for (const s of [1, -1]) b.quad([s * IX, IY0, ZR + 0.02], [s * IX, IY0, IZ0], [s * IX, IY1, IZ0], [s * IX, IY1, ZR + 0.02], { ...IN, flip: s > 0 });
  b.quad([-IX, IY1, ZR + 0.02], [IX, IY1, ZR + 0.02], [IX, IY1, IZ0], [-IX, IY1, IZ0], { ...IN, c: 0xd4d5d3 });
  b.quad([IX, IY0, IZ0], [-IX, IY0, IZ0], [-IX, IY1, IZ0], [IX, IY1, IZ0], { c: 0x8e9294, r: 'metal', dust: 0 });   // bulkhead
  // rear frame around the opening
  b.box(0, RFL - 0.06, ZR + 0.03, 2 * W, 0.12, 0.06, { c: body, r: 'paint' });
  for (const s of [1, -1]) b.box(s * (W - 0.03), (IY0 + RFL) / 2, ZR + 0.03, 0.06, RFL - IY0, 0.06, { c: body, r: 'paint' });
  // shelving: both sides, 4 levels, bins and parts boxes
  const SH = { c: 0x5f6467, r: 'metal', dust: 0 }, r2 = rng(o.seed ?? 5), binC = [0x2f5a8a, 0xb33f1c, 0xd8a21c, 0x3e6b3f, 0x4d4f52];
  for (const s of [1, -1]) {
    const x0 = s * (IX - 0.2);
    for (const z of [IZ0 - 0.05, -1.0, ZR + 0.4]) b.box(x0 + s * 0.17, (IY0 + 1.95) / 2, z, 0.04, 1.95 - IY0, 0.04, SH);
    for (const y of [0.62, 1.02, 1.42, 1.82]) {
      b.box(x0, y, (IZ0 + ZR + 0.4) / 2, 0.38, 0.025, IZ0 - ZR - 0.42, SH);
      b.box(x0 - s * 0.18, y + 0.035, (IZ0 + ZR + 0.4) / 2, 0.015, 0.07, IZ0 - ZR - 0.42, SH);
      for (let z = IZ0 - 0.2; z > ZR + 0.55; z -= 0.3 + r2() * 0.15) {
        const h = 0.12 + r2() * 0.18, w = 0.18 + r2() * 0.1;
        b.slab(x0 + s * 0.04, y + 0.013, z, 0.3, h, w, { c: r2.pick(binC), r: 'semi', bv: 0.01, dust: 0 });
      }
    }
    // cable spools on the floor
    b.cyl(s * 0.35, IY0 + 0.15, -2.1, 0.15, 0.16, { axis: 'x', c: s > 0 ? 0x2a2a2a : 0x8a5a2a, r: 'semi', seg: 12, dust: 0 });
  }
  b.slab(0, IY0, -0.4, 0.5, 0.3, 0.45, { c: 0xb33f1c, r: 'semi', bv: 0.03, dust: 0 });   // job box
  // ---- rear doors (hinged at the rear corners) ----
  const DW = W - 0.02, DH0 = IY0 - 0.04, DH1 = RFL - 0.12;
  for (const [name, s] of [['doorL', 1], ['doorR', -1]]) {
    b.part(name);
    b.box(-s * DW / 2, (DH0 + DH1) / 2, -0.03, DW - 0.01, DH1 - DH0, 0.05, { c: body, r: 'paint', bv: 0.012 });
    b.box(-s * DW / 2, (DH0 + DH1) / 2, 0.005, DW - 0.1, DH1 - DH0 - 0.12, 0.02, { c: 0x9a9d9e, r: 'semi', dust: 0 });   // inner panel
    b.decal('-z', -s * DW / 2, 1.85, -0.057, DW - 0.24, 0.42, { r: 'glass', uv: [0.1, 0.3, 0.9, 0.9] });
    b.decal('-z', -s * (DW - 0.08), 1.0, -0.057, 0.08, 0.5, { r: 'tail' });
    if (s < 0) b.box(-s * 0.12, 1.15, -0.07, 0.04, 0.16, 0.03, { c: 0x111111, r: 'semi' });
    for (const y of [0.75, 2.1]) b.box(0, y, -0.03, 0.05, 0.1, 0.07, { c: 0x2a2a2a, r: 'semi' });
  }
  b.attach(grp, 'main');
  const parts = {};
  parts.doorL = b.attach(grp, 'doorL', [W - 0.01, 0, ZR + 0.005]);
  parts.doorR = b.attach(grp, 'doorR', [-W + 0.01, 0, ZR + 0.005]);
  // ---- sign (own material so any text works) ----
  if (o.signText) {
    const txt = String(o.signText).slice(0, 40), sub = o.signSub ? String(o.signSub).slice(0, 48) : '';
    const tex = canvasTexture('van-sign:' + txt + '|' + sub + '|' + (o.signColor ?? ''), (c, w, h) => {
      c.clearRect(0, 0, w, h);
      label(c, txt, w / 2, sub ? h * 0.38 : h / 2, Math.round(h * 0.36), o.signColor ?? '#1d3557', { maxW: w - 30, weight: 800 });
      if (sub) label(c, sub, w / 2, h * 0.78, Math.round(h * 0.17), '#333a40', { maxW: w - 40, weight: 600 });
    }, { w: 1024, h: 256, wrap: false });
    const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, transparent: false });
    const mk = s => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), mat); m.position.set(s * (W + 0.006), 1.62, -1.05); m.rotation.y = s * Math.PI / 2; return m; };
    const g = new THREE.Group(); g.add(mk(1), mk(-1));
    // merge the two planes into one mesh
    g.updateMatrixWorld(true); const gs = g.children.map(m => m.geometry.clone().applyMatrix4(m.matrixWorld));
    const merged = new THREE.Mesh(mergeTwo(gs[0], gs[1]), mat); merged.name = 'sign'; grp.add(merged);
  }
  const ud = grp.userData; ud.parts = parts;
  /** t 0..1: both rear doors swing open (to about 100 degrees, against the van sides at 1). */
  ud.setRearDoors = t => { const a = clamp(t, 0, 1) * 1.75; parts.doorL.rotation.y = -a; parts.doorR.rotation.y = a; };
  ud.anchors = { rearDoors: V3(0, 1.3, ZR - 0.05), shelfLeft: V3(IX - 0.25, 1.2, -1.6), shelfRight: V3(-IX + 0.25, 1.2, -1.6), driverDoor: V3(W + 0.01, 1.2, 1.5), slidingDoor: V3(-W - 0.01, 1.2, 0.2) };
  ud.stands = { rearDoors: V3(0, 0, ZR - 1.2), driverDoor: V3(W + 1.0, 0, 1.6) };
  return finishVehicle(grp, 'cargoVan', [2.05, 2.58, 6.0]);
}
function mergeTwo(a, b) {
  const g = new THREE.BufferGeometry();
  for (const n of ['position', 'normal', 'uv']) { const A = a.attributes[n], B = b.attributes[n]; const arr = new Float32Array(A.array.length + B.array.length); arr.set(A.array); arr.set(B.array, A.array.length); g.setAttribute(n, new THREE.BufferAttribute(arr, A.itemSize)); }
  const ia = a.index.array, ib = b.index.array, na = a.attributes.position.count, idx = new Uint16Array(ia.length + ib.length); idx.set(ia); for (let i = 0; i < ib.length; i++) idx[ia.length + i] = ib[i] + na; g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

// ---------------------------------------------------------------------------------------------------------
// Cheap parked cars: one merged mesh for a whole row (<= 1,500 tris per car).
// ---------------------------------------------------------------------------------------------------------
const CHEAP = [
  { kind: 'sedan', W: 0.92, L: 4.8, top: [[1, 0.66], [0.92, 0.82], [0.75, 0.94], [0.1, 0.99], [-0.4, 1.0], [-0.9, 0.96], [-1, 0.8]], roof: [0.48, 0.05, -0.33, -0.72], rh: 1.45, R: 0.33 },
  { kind: 'hatch', W: 0.89, L: 4.25, top: [[1, 0.66], [0.9, 0.82], [0.7, 0.93], [0.1, 0.98], [-0.85, 1.0], [-1, 0.86]], roof: [0.45, 0.02, -0.82, -0.96], rh: 1.48, R: 0.32 },
  { kind: 'suv', W: 0.97, L: 4.85, top: [[1, 0.8], [0.92, 0.94], [0.6, 1.08], [-0.85, 1.12], [-1, 0.96]], roof: [0.45, 0.13, -0.85, -0.96], rh: 1.75, R: 0.37 },
  { kind: 'wagon', W: 0.93, L: 4.9, top: [[1, 0.68], [0.92, 0.83], [0.72, 0.95], [-0.88, 1.0], [-1, 0.86]], roof: [0.47, 0.05, -0.86, -0.97], rh: 1.5, R: 0.33 },
];
const CHEAP_COLORS = ['silver', 'white', 'black', 'graphite', 'red', 'blue', 'green', 'tan', 'navy', 'maroon', 'gray', 'beige', 'white', 'silver', 'black'];

/** One cheap car (about 1,000-1,400 tris). o: { seed, kind: 'sedan'|'hatch'|'suv'|'wagon', color } */
export function parkedCar(o = {}) {
  const grp = new THREE.Group(), b = new Builder(roadAtlas(), { dust: ROAD_DUST });
  const spec = buildCheap(b, o, 0, 0);
  b.attach(grp);
  return finishVehicle(grp, 'parkedCar', [spec.W * 2, spec.rh, spec.L]);
}
function buildCheap(b, o, ox, oz) {
  const r = rng(o.seed ?? 1), C = o.kind ? CHEAP.find(c => c.kind === o.kind) || CHEAP[0] : r.pick(CHEAP), body = paintColor(o.color ?? r.pick(CHEAP_COLORS));
  const hl = C.L / 2, zz = t => t * hl, R = C.R, ax = hl - 0.85 - (C.kind === 'hatch' ? -0.05 : 0.05);
  const sk = skin(b, {
    W: C.W, crown: 0.04, lod: true, step: 1.2, archSeg: 5,
    top: C.top.map(([t, y]) => [zz(t), y]), bot: [[hl, 0.28], [hl - 0.15, 0.2], [-hl + 0.15, 0.21], [-hl, 0.3]],
    roof: { zc: zz(C.roof[0]), zf: zz(C.roof[1]), zr: zz(C.roof[2]), zd: zz(C.roof[3]), line: [[zz(C.roof[1]), C.rh - 0.02], [zz((C.roof[1] + C.roof[2]) / 2), C.rh], [zz(C.roof[2]), C.rh - 0.03]], wr: C.W - 0.22, crown: 0.025 },
    arches: [{ z: ax, y: R, r: R + 0.05, depth: 0.25 }, { z: -ax + 0.1, y: R, r: R + 0.05, depth: 0.25 }],
    plan: { cornerF: 0.3, roundF: 0.16, cornerR: 0.22, roundR: 0.1 },
    rearQuarter: C.kind !== 'sedan', colors: { body }, lower: { j: 1, c: 0x161718, all: true },
  });
  const wF = sk.plan(sk.zF), wR = sk.plan(sk.zR);
  for (const s of [1, -1]) {
    b.decal('+z', s * (wF - 0.2), C.top[0][1] - 0.02, sk.zF + 0.005, 0.32, 0.1, { r: 'headlamp', uv: s > 0 ? [0, 0, 1, 1] : [1, 0, 0, 1] });
    b.decal('-z', s * (wR - 0.2), C.top[C.top.length - 1][1] + 0.04, sk.zR - 0.005, 0.3, 0.1, { r: 'tail' });
    for (const z of [ax, -ax + 0.1]) {   // cheap wheel: tread cylinder + rim disc
      const x = s * (C.W - 0.12);
      b.cyl(x, R, z, R, 0.22, { axis: 'x', r: 'tread', c: 0xffffff, seg: 10, caps: false, dust: 1.4 });
      b.decal(s > 0 ? '+x' : '-x', x + s * 0.111, R, z, R * 2 * 0.97, R * 2 * 0.97, { r: 'rimCar', dust: 0.8 });
    }
  }
  b.decal('+z', 0, C.top[0][1] - 0.12, sk.zF + 0.005, 0.7, 0.1, { r: 'grille' });
  b.decal('-z', 0, 0.55, sk.zR - 0.006, 0.31, 0.155, { r: 'plate' });
  return { W: C.W, rh: C.rh, L: C.L };
}
/**
 * A row of cheap parked cars, merged into one mesh. o: { count = 6, seed = 1, spacing = 2.7, gaps (0..1 chance of an empty stall) }
 * Cars sit side by side along +X, all facing +Z, centered on the group origin. userData.cars: [{ x, kind, length }]
 */
export function parkedCars(o = {}) {
  const n = o.count ?? 6, sp = o.spacing ?? 2.7, r = rng(o.seed ?? 1), grp = new THREE.Group(), cars = [];
  const b = new Builder(roadAtlas(), { dust: ROAD_DUST }), D = b.parts.main, m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  const shGeos = [];
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * sp; if (o.gaps && r() < o.gaps) continue;
    const sub = new Builder(roadAtlas(), { dust: ROAD_DUST }), spec = buildCheap(sub, { seed: (o.seed ?? 1) * 101 + i * 7919 }, 0, 0);
    const S = sub.parts.main, yaw = (r() - 0.5) * 0.06, cz = (r() - 0.5) * 0.3;
    m.compose(v.set(x, 0, cz), q.setFromAxisAngle(v.clone().set(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1)); nm.getNormalMatrix(m);
    const base = D.n;
    for (let k = 0; k < S.n; k++) {
      v.set(S.pos[k * 3], S.pos[k * 3 + 1], S.pos[k * 3 + 2]).applyMatrix4(m); D.pos.push(v.x, v.y, v.z);
      v.set(S.nor[k * 3], S.nor[k * 3 + 1], S.nor[k * 3 + 2]).applyMatrix3(nm).normalize(); D.nor.push(v.x, v.y, v.z);
      D.uv.push(S.uv[k * 2], S.uv[k * 2 + 1]); D.col.push(S.col[k * 3], S.col[k * 3 + 1], S.col[k * 3 + 2]);
    }
    for (const id of S.idx) D.idx.push(id + base); D.n += S.n;
    const pg = new THREE.PlaneGeometry(spec.W * 2 * 1.2, spec.L * 1.08); pg.rotateX(-Math.PI / 2); pg.rotateY(yaw); pg.translate(x, 0.012, cz); shGeos.push(pg);
    cars.push({ x, z: cz, yaw, length: spec.L, width: spec.W * 2 });
  }
  b.attach(grp);
  if (shGeos.length) { const sh = blobShadow(1, 1, 0.42); sh.geometry.dispose(); sh.geometry = mergeGeometries(shGeos); sh.rotation.set(0, 0, 0); sh.position.set(0, 0, 0); grp.add(sh); }
  grp.userData.cars = cars;
  return finishVehicle(grp, 'parkedCars', [n * sp, 1.75, 4.9], { shadow: false });
}
