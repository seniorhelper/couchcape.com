// CouchCape creatures: original species that live in Aurelia and the Seam worlds.
// 100% procedural. Each species is ONE merged, vertex-colored geometry; flocks and herds are
// InstancedMesh (1 draw call per species). Wings, fins, tails, legs, heads and bells animate in the
// vertex shader from a per-vertex "part" id, so update paths never allocate.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI, TAU = PI * 2;
const _c = new THREE.Color();
const C = (hex, k = 1) => { _c.setHex(hex); return [_c.r * k, _c.g * k, _c.b * k]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function hash3(x, y, z) { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y, z) { // cheap smooth-ish value noise for vertex coloring
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), u), L(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), u), v),
           L(L(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), u), L(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), u), v), w);
}

// ---------------------------------------------------------------- geometry kit
// parts: 0 static · 1/2 wings or fins (flap by |x|) · 3 tail along -z · 4/5 leg pairs · 6 head · 7 pulsing bell · 8 dangling strands (-y)
class Kit {
  constructor() { this.list = []; }
  add(geo, color, part, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, glow = 0) {
    const g = geo;
    if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz);
    if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    if (g.attributes.uv) g.deleteAttribute('uv'); if (g.attributes.uv1) g.deleteAttribute('uv1');
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    const n = g.attributes.position.count, pos = g.attributes.position.array, nor = g.attributes.normal.array;
    const c = new Float32Array(n * 3), p = new Float32Array(n), gl = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const rgb = typeof color === 'function' ? color(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) : color;
      const k = 0.84 + 0.16 * nor[i * 3 + 1];
      c[i * 3] = rgb[0] * k; c[i * 3 + 1] = rgb[1] * k; c[i * 3 + 2] = rgb[2] * k; p[i] = part; gl[i] = typeof glow === 'function' ? glow(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) : glow;
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setAttribute('part', new THREE.BufferAttribute(p, 1));
    g.setAttribute('glow', new THREE.BufferAttribute(gl, 1));
    this.list.push(g); return g;
  }
  mirrorX(fn) { // build one side with fn(kit, side) for side = 1 and -1
    fn(this, 1); fn(this, -1);
  }
  merge() { const g = mergeGeometries(this.list, false); for (const x of this.list) x.dispose(); g.computeBoundingSphere(); return g; }
}
const sph = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const cap = (r, len, rs = 8) => new THREE.CapsuleGeometry(r, len, 3, rs);
const cyl = (rt, rb, h, s = 10, open = false) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open);
const cone = (r, h, s = 10) => new THREE.ConeGeometry(r, h, s);
const tor = (r, t, rs = 6, ts = 16, arc = TAU) => new THREE.TorusGeometry(r, t, rs, ts, arc);
const lathe = (pts, segs = 16) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), segs);
// flat-ish shape extruded and laid in the XZ plane; shape coords (x, y) -> (x, -z)
function flatShape(pts, depth = 0.05, bevel = 0.03, side = 1) {
  const s = new THREE.Shape(); s.moveTo(pts[0][0] * side, pts[0][1]);
  for (let i = 1; i < pts.length; i += 3) s.bezierCurveTo(pts[i][0] * side, pts[i][1], pts[i + 1][0] * side, pts[i + 1][1], pts[i + 2][0] * side, pts[i + 2][1]);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, 0, -depth / 2); g.rotateX(-PI / 2); return g.toNonIndexed ? g : g;
}
// cute eye: white ball, dark pupil, catch-light — glancing slightly forward
function eye(K, part, x, y, z, r, iris = 0x221a2a, turn = 0.35) {
  const s = Math.sign(x) || 1, lo = r < 0.1;
  K.add(sph(r, lo ? 8 : 12, lo ? 6 : 10), [1, 1, 1], part, x, y, z);
  K.add(sph(r * 0.62, lo ? 7 : 10, lo ? 5 : 8), C(iris), part, x + s * r * 0.08 * turn, y + r * 0.02, z + r * 0.5, 1, 1.12, 1);
  K.add(sph(r * 0.2, 4, 3), [1, 1, 1], part, x + s * r * 0.08 * turn + r * 0.16, y + r * 0.22, z + r * 1.04, 1, 1, 0.6, 0, 0, 0, 0.6);
}

// ---------------------------------------------------------------- material
const HEAD_V = `
attribute float part; attribute float glow; varying float vGlow;
uniform float uT; uniform float uPhase;
uniform vec4 uFlap; uniform vec4 uTail; uniform vec4 uLeg; uniform vec4 uHead; uniform vec4 uPulse; uniform vec4 uDangle;
`;
const BODY_V = `
vec3 transformed = vec3(position); vGlow = glow;
float ph = uPhase;
#ifdef USE_INSTANCING
  ph += instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.17;
#endif
if (part > 0.5 && part < 2.5) { float ax = abs(transformed.x); transformed.y += uFlap.x * ax * sin(uFlap.y * 6.2832 * uT + ph - ax * uFlap.z) + uFlap.w * ax; }
else if (part > 2.5 && part < 3.5) { float d = max(0.0, uTail.z - transformed.z); transformed.x += uTail.x * d * sin(uTail.y * 6.2832 * uT + ph - d * uTail.w); }
else if (part > 3.5 && part < 5.5) { float sg = part < 4.5 ? 1.0 : -1.0; float d = max(0.0, uLeg.z - transformed.y); transformed.z += sg * uLeg.x * d * sin(uLeg.y * 6.2832 * uT + ph); }
else if (part > 5.5 && part < 6.5) { transformed.y += uHead.x * sin(uHead.y * 6.2832 * uT + ph); transformed.z += uHead.z; transformed.x += uHead.w * sin(uHead.y * 3.1416 * uT + ph); }
else if (part > 6.5 && part < 7.5) { float s = 1.0 + uPulse.x * sin(uPulse.y * 6.2832 * uT + ph); transformed.x *= s; transformed.z *= s; transformed.y *= 1.0 + (1.0 - s) * 0.8; }
else if (part > 7.5) { float d = max(0.0, uDangle.z - transformed.y); float w = uDangle.y * 6.2832 * uT + ph - d * uDangle.w; transformed.x += uDangle.x * d * sin(w); transformed.z += uDangle.x * d * cos(w * 0.8); }
`;
export function creatureMaterial(o = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough ?? 0.62, metalness: o.metal ?? 0.0 });
  const v4 = a => ({ value: new THREE.Vector4(...(a || [0, 0, 0, 0])) });
  const u = { uT: { value: 0 }, uPhase: { value: o.phase || 0 }, uGlow: { value: o.glow ?? 1 },
    uFlap: v4(o.flap), uTail: v4(o.tail), uLeg: v4(o.leg), uHead: v4(o.head), uPulse: v4(o.pulse), uDangle: v4(o.dangle) };
  mat.userData.u = u;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = HEAD_V + sh.vertexShader.replace('#include <begin_vertex>', BODY_V);
    sh.fragmentShader = 'varying float vGlow; uniform float uGlow;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * vGlow * uGlow;');
  };
  mat.customProgramCacheKey = () => 'cc-creature-1';
  return mat;
}

// ---------------------------------------------------------------- species builders
const geoCache = {};
function G(id) { if (!geoCache[id]) geoCache[id] = SPECIES[id].build(); return geoCache[id]; }

function buildLumbra() { // gentle sky-swimmer with petal-edged wings and a lantern tail
  const K = new Kit(); const cream = C(0xfff3e4), lilac = C(0xc9b2ff), blush = C(0xffa8c8), gold = C(0xffd56b), teal = C(0x7fe3d4);
  K.add(sph(0.7, 18, 12), cream, 0, 0, 0, 0.1, 1.0, 0.42, 1.55);
  K.add(sph(0.66, 14, 8), lilac, 0, 0, -0.07, 0.05, 1.0, 0.3, 1.45);
  for (const s of [1, -1]) {
    const w = flatShape([[0.35, 0.9], [1.2, 1.1], [2.4, 0.6], [2.6, -0.1], [2.75, -0.55], [1.9, -0.55], [1.5, -0.9], [1.0, -1.25], [0.5, -0.95], [0.3, -0.8]], 0.05, 0.05, s);
    K.add(w, (x, y, z) => mix(cream, lilac, Math.min(1, Math.abs(x) / 2.7) * 0.85), s > 0 ? 1 : 2, 0, 0.02, 0);
    // wing freckles that glow softly
    for (let i = 0; i < 4; i++) K.add(sph(0.12 - i * 0.015, 8, 6), i % 2 ? teal : blush, s > 0 ? 1 : 2, s * (0.9 + i * 0.42), 0.075, -0.2 + i * 0.1, 1, 0.25, 1, 0, 0, 0, 0.8);
  }
  // face
  eye(K, 6, 0.32, 0.14, 0.88, 0.14, 0x2a2050);
  eye(K, 6, -0.32, 0.14, 0.88, 0.14, 0x2a2050);
  K.add(tor(0.12, 0.022, 6, 12, PI), C(0x8a4060), 6, 0, -0.05, 1.04, 1, 1, 1, 0.3, 0, PI);
  for (const s of [1, -1]) K.add(sph(0.08, 8, 6), blush, 6, s * 0.46, -0.02, 0.86, 1, 0.6, 0.4);
  // feelers with glowing bulbs
  for (const s of [1, -1]) { K.add(cyl(0.02, 0.03, 0.7, 6), cream, 6, s * 0.22, 0.45, 0.82, 1, 1, 1, 0.5, 0, s * -0.35); K.add(sph(0.08, 10, 8), gold, 6, s * 0.36, 0.76, 1.0, 1, 1, 1, 0, 0, 0, 1.2); }
  // back freckles
  for (let i = 0; i < 5; i++) K.add(sph(0.07, 8, 6), gold, 0, 0, 0.29 - i * 0.012, 0.5 - i * 0.28, 1, 0.4, 1, 0, 0, 0, 1.0);
  // ribbon tail + lantern tip
  K.add(cyl(0.02, 0.16, 3.6, 8), cream, 3, 0, 0, -2.6, 1, 0.5, 1, PI / 2);
  K.add(sph(0.14, 12, 10), gold, 3, 0, 0, -4.45, 1, 1, 1.3, 0, 0, 0, 1.4);
  return K.merge();
}
function buildPuffwing() { // round, fluffy flocking bird with a three-puff crest
  const K = new Kit(); const body = C(0xffffff), belly = C(0xfff6e8), beak = C(0xffa64d);
  K.add(sph(0.26, 12, 8), body, 0, 0, 0, 0, 1, 0.92, 1.12);
  K.add(sph(0.2, 8, 6), belly, 0, 0, -0.08, 0.08, 1, 0.8, 1);
  for (let i = 0; i < 3; i++) K.add(sph(0.07 - i * 0.012, 6, 4), body, 6, (i - 1) * 0.05, 0.27 - Math.abs(i - 1) * 0.03, 0.08 - i * 0.04);
  K.add(cone(0.05, 0.12, 8), beak, 6, 0, 0.0, 0.3, 1, 1, 1, PI / 2);
  eye(K, 6, 0.1, 0.07, 0.21, 0.055);
  eye(K, 6, -0.1, 0.07, 0.21, 0.055);
  for (const s of [1, -1]) { K.add(sph(0.22, 9, 5), body, s > 0 ? 1 : 2, s * 0.36, 0.05, -0.08, 1.5, 0.14, 0.85, 0, s * 0.35, s * 0.1); K.add(sph(0.1, 6, 4), C(0xdfe8ff), s > 0 ? 1 : 2, s * 0.6, 0.06, -0.22, 1.4, 0.18, 0.7, 0, s * 0.5, 0); }
  for (let i = -1; i <= 1; i += 2) K.add(sph(0.08, 6, 4), body, 3, i * 0.05, 0.06, -0.3, 0.7, 0.25, 1.4, 0, i * 0.3, 0);
  return K.merge();
}
function buildCloudcalf() { // floating cloud-sheep with curly gold horns and dangling legs
  const K = new Kit(); const cloud = C(0xffffff), face = C(0x8f8cc4), hoof = C(0x5d5a8c), gold = C(0xffd56b), pink = C(0xff9ebd);
  const puffs = [[0, 0.05, 0, 0.5], [0.32, 0.12, 0.15, 0.36], [-0.32, 0.12, 0.15, 0.36], [0.28, 0.1, -0.28, 0.38], [-0.28, 0.1, -0.28, 0.38], [0, 0.36, 0, 0.36], [0, 0.2, -0.45, 0.34], [0.0, 0.3, 0.3, 0.3]];
  for (const p of puffs) K.add(sph(p[3], 9, 6), cloud, 0, p[0], p[1], p[2]);
  K.add(sph(0.27, 12, 9), face, 6, 0, 0.14, 0.58, 0.95, 1.0, 0.95);
  K.add(sph(0.16, 12, 8), mix(face, [1, 1, 1], 0.25), 6, 0, 0.05, 0.76, 1.1, 0.75, 0.8);
  eye(K, 6, 0.12, 0.22, 0.76, 0.07, 0x1d1838);
  eye(K, 6, -0.12, 0.22, 0.76, 0.07, 0x1d1838);
  K.add(sph(0.035, 8, 6), pink, 6, 0, 0.07, 0.89);
  K.add(tor(0.045, 0.012, 6, 10, PI), C(0x3a2850), 6, 0, 0.0, 0.88, 1, 1, 1, 0.2, 0, PI);
  K.add(sph(0.14, 10, 8), cloud, 6, 0, 0.42, 0.55); // forelock puff
  for (const s of [1, -1]) {
    K.add(tor(0.11, 0.035, 8, 16, PI * 1.4), gold, 6, s * 0.2, 0.36, 0.5, 1, 1, 1, 0, s * 0.9, s > 0 ? 0.3 : PI - 0.3, 0.25);
    K.add(sph(0.08, 8, 6), face, 6, s * 0.27, 0.18, 0.5, 1.4, 0.5, 0.8, 0, 0, s * -0.4);
  }
  for (const [x, z, pt] of [[0.22, 0.28, 4], [-0.22, 0.28, 5], [0.22, -0.3, 5], [-0.22, -0.3, 4]]) {
    K.add(cap(0.06, 0.22, 6), face, pt, x, -0.42, z); K.add(sph(0.07, 8, 6), hoof, pt, x, -0.58, z, 1, 0.7, 1);
  }
  K.add(sph(0.14, 10, 8), cloud, 3, 0, 0.25, -0.72);
  return K.merge();
}
function buildMoonshell() { // giant space turtle carrying a tiny mossy moon with crystal gardens
  const K = new Kit(); const rock = C(0x9a8f86), moss = C(0x7fbf6a), skin = C(0x6fa5a8), belly = C(0xe8d8b8), crystal = C(0x8ff0ff);
  const shell = new THREE.IcosahedronGeometry(1.4, 4); const p = shell.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = 1 + 0.12 * (vnoise(x * 2.2, y * 2.2, z * 2.2) - 0.5) - (Math.abs(vnoise(x * 4 + 5, y * 4, z * 4) - 0.5) < 0.06 ? 0.05 : 0); p.setXYZ(i, x * n, Math.max(y * n, -0.2) * 0.62, z * n * 1.12); }
  shell.computeVertexNormals();
  K.add(shell, (x, y, z, nx, ny) => { const m = vnoise(x * 1.6 + 3, y * 1.6, z * 1.6); const cr = vnoise(x * 5, y * 5, z * 5) > 0.72 ? 0.75 : 1; return ny > 0.35 && m > 0.5 ? mix(moss, rock, (0.62 - m) * 2) : [rock[0] * cr, rock[1] * cr, rock[2] * cr]; }, 0, 0, 0.35, 0);
  K.add(sph(1.42, 24, 10), belly, 0, 0, 0.18, 0, 1, 0.22, 1.12);
  // crystal garden on top (glowing)
  [[0.3, 0.55, 0.2, 0.32], [-0.4, 0.5, -0.2, 0.26], [0.1, 0.6, -0.5, 0.22], [0.6, 0.38, -0.3, 0.18], [-0.15, 0.62, 0.45, 0.2]].forEach(([x, z, w, h]) => K.add(cone(h * 0.35, h * 1.6, 6), crystal, 0, x, 1.12 + h * 0.6, z * 1.2, 1, 1, 1, w, 0, -w, 0.9));
  // head
  K.add(sph(0.42, 18, 14), skin, 6, 0, 0.3, 1.72, 1, 0.9, 1.1);
  K.add(cyl(0.3, 0.38, 0.5, 14), skin, 6, 0, 0.28, 1.38, 1, 1, 1, PI / 2);
  eye(K, 6, 0.21, 0.42, 1.98, 0.12, 0x1c2c3a);
  eye(K, 6, -0.21, 0.42, 1.98, 0.12, 0x1c2c3a);
  K.add(tor(0.13, 0.025, 6, 12, PI), C(0x2c4a4a), 6, 0, 0.2, 2.08, 1, 1, 1, 0.3, 0, PI);
  for (const s of [1, -1]) K.add(sph(0.07, 8, 6), C(0xffa8b8), 6, s * 0.3, 0.25, 2.0, 1, 0.6, 0.4);
  // flippers: big front, small back
  for (const s of [1, -1]) {
    K.add(sph(0.5, 14, 8), (x, y, z) => mix(skin, belly, Math.min(1, Math.abs(x) - 1.2) * 0.6), s > 0 ? 1 : 2, s * 1.65, 0.12, 0.9, 1.9, 0.16, 0.8, 0, s * -0.5, 0);
    K.add(sph(0.32, 12, 8), skin, s > 0 ? 1 : 2, s * 1.35, 0.12, -1.25, 1.6, 0.14, 0.8, 0, s * 0.6, 0);
    for (let i = 0; i < 3; i++) K.add(sph(0.08, 8, 6), C(0x4f8a8c), s > 0 ? 1 : 2, s * (1.4 + i * 0.32), 0.2, 0.95 - i * 0.18, 1, 0.4, 1);
  }
  K.add(cone(0.18, 0.6, 8), skin, 3, 0, 0.2, -1.78, 1, 1, 1, -PI / 2);
  return K.merge();
}
function buildKoi() { // comet koi: a glowing space fish with silk-ribbon fins
  const K = new Kit(); const base = C(0xffffff), patch = C(0xff8a4d), fin = C(0x9fd8ff);
  const body = lathe([[0, -0.62], [0.1, -0.5], [0.2, -0.2], [0.22, 0.05], [0.18, 0.3], [0.1, 0.48], [0, 0.55]], 14); body.rotateX(PI / 2);
  K.add(body, (x, y, z) => vnoise(x * 6 + 1, y * 6, z * 6) > 0.55 ? patch : base, 3, 0, 0, 0, 1, 0.92, 1);
  eye(K, 6, 0.12, 0.06, 0.38, 0.05, 0x1a1a2a);
  eye(K, 6, -0.12, 0.06, 0.38, 0.05, 0x1a1a2a);
  for (const s of [1, -1]) K.add(sph(0.16, 8, 5), fin, s > 0 ? 1 : 2, s * 0.26, -0.08, 0.14, 1.2, 0.08, 0.6, 0, s * -0.6, 0, 0.5);
  K.add(sph(0.22, 10, 6), fin, 3, 0, 0.22, -0.05, 0.12, 0.7, 1.4, 0, 0, 0, 0.4);
  for (const s of [1, -1]) K.add(sph(0.36, 12, 6), fin, 3, s * 0.12, 0, -0.92, 0.35, 0.08, 1.4, 0, s * 0.45, PI / 2, (x, y, z) => Math.max(0, (-z - 0.6) * 2));
  return K.merge();
}
function buildGlowjelly() { // neon jelly with a friendly face and swaying tendrils
  const K = new Kit(); const bell = C(0xffffff), rim = C(0xe9f7ff), face = C(0x1b2440);
  K.add(lathe([[0.0, 0.62], [0.24, 0.58], [0.42, 0.42], [0.5, 0.18], [0.52, 0.0], [0.44, 0.02], [0.3, 0.08], [0.0, 0.1]], 14), (x, y) => mix(rim, bell, Math.min(1, y * 2)), 7, 0, 0, 0, 1, 1, 1, 0, 0, 0, (x, y) => 0.35 + (y < 0.12 ? 0.8 : 0));
  K.add(tor(0.5, 0.035, 4, 20), rim, 7, 0, 0.02, 0, 1, 1, 1, PI / 2, 0, 0, 1.2);
  for (const s of [1, -1]) { K.add(sph(0.07, 10, 8), face, 7, s * 0.14, 0.32, 0.4, 0.9, 1.2, 0.5); K.add(sph(0.022, 6, 4), [1, 1, 1], 7, s * 0.14 + 0.025, 0.36, 0.44, 1, 1, 1, 0, 0, 0, 1); }
  K.add(tor(0.06, 0.014, 6, 10, PI), face, 7, 0, 0.22, 0.44, 1, 1, 1, 0.5, 0, PI);
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; K.add(cyl(0.012, 0.028, 1.3, 5), rim, 8, Math.cos(a) * 0.36, -0.62, Math.sin(a) * 0.36, 1, 1, 1, 0, 0, 0, 0.9); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; for (let j = 0; j < 3; j++) K.add(sph(0.07 - j * 0.012, 6, 4), bell, 8, Math.cos(a) * 0.12, -0.08 - j * 0.15, Math.sin(a) * 0.12, 1, 1, 1, 0, 0, 0, 0.6); }
  return K.merge();
}
function buildZipmoth() { // neon moth with eye-spot wings and feather antennae
  const K = new Kit(); const fur = C(0xf3f0ff), wing = C(0x8a7cff), ring1 = C(0x2de2ff), ring2 = C(0xff4fd8), dot = C(0xfff6a0);
  K.add(cap(0.07, 0.22, 8), fur, 0, 0, 0, -0.05, 1, 1, 1, PI / 2);
  K.add(sph(0.08, 10, 8), fur, 6, 0, 0.02, 0.15);
  eye(K, 6, 0.045, 0.04, 0.2, 0.03, 0x10102a);
  eye(K, 6, -0.045, 0.04, 0.2, 0.03, 0x10102a);
  for (const s of [1, -1]) {
    const pt = s > 0 ? 1 : 2;
    K.add(sph(0.26, 10, 5), wing, pt, s * 0.3, 0.0, 0.04, 1.15, 0.05, 0.85, 0, s * -0.25, 0, 0.6);
    K.add(sph(0.18, 8, 5), wing, pt, s * 0.22, 0.0, -0.24, 1.0, 0.05, 0.9, 0, s * 0.35, 0, 0.6);
    K.add(sph(0.12, 8, 3), ring1, pt, s * 0.34, 0.016, 0.05, 1, 0.08, 1, 0, 0, 0, 1.2);
    K.add(sph(0.07, 6, 3), ring2, pt, s * 0.34, 0.024, 0.05, 1, 0.08, 1, 0, 0, 0, 1.2);
    K.add(sph(0.03, 6, 4), dot, pt, s * 0.34, 0.03, 0.05, 1, 0.2, 1, 0, 0, 0, 1.5);
    K.add(sph(0.05, 8, 4), ring1, pt, s * 0.24, 0.016, -0.27, 1, 0.1, 1, 0, 0, 0, 1.2);
    K.add(cyl(0.006, 0.006, 0.22, 4), fur, 6, s * 0.06, 0.12, 0.26, 1, 1, 1, 0.9, 0, s * -0.4);
    for (let j = 0; j < 3; j++) K.add(sph(0.018, 4, 3), fur, 6, s * (0.08 + j * 0.02), 0.13 + j * 0.03, 0.29 + j * 0.035);
  }
  return K.merge();
}
function buildBurrowbean() { // shy clay bean with a sprout on its head
  const K = new Kit(); const clay = C(0xd9773e), belly = C(0xf1d2a8), leaf = C(0x7fbf4a), pink = C(0xff9a8a);
  K.add(cap(0.3, 0.32, 12), (x, y, z) => z > 0.12 && y < 0.3 ? belly : clay, 0, 0, 0.46, 0, 1, 1, 0.92);
  eye(K, 6, 0.12, 0.66, 0.25, 0.075, 0x2a1810);
  eye(K, 6, -0.12, 0.66, 0.25, 0.075, 0x2a1810);
  for (const s of [1, -1]) K.add(sph(0.05, 8, 6), pink, 6, s * 0.2, 0.56, 0.22, 1, 0.6, 0.4);
  K.add(tor(0.04, 0.012, 6, 10, PI), C(0x5a2a18), 6, 0, 0.55, 0.285, 1, 1, 1, 0.3, 0, PI);
  K.add(cyl(0.02, 0.025, 0.18, 6), leaf, 6, 0, 0.98, 0);
  for (const s of [1, -1]) K.add(sph(0.11, 10, 6), leaf, 6, s * 0.1, 1.08, 0, 1.3, 0.3, 0.6, 0, 0, s * 0.5);
  for (const s of [1, -1]) K.add(sph(0.07, 8, 6), clay, s > 0 ? 4 : 5, s * 0.17, 0.32, 0.22, 1, 0.8, 1);
  return K.merge();
}
function buildMound() {
  const K = new Kit(); const dirt = C(0x8a5a3a);
  const g = new THREE.SphereGeometry(0.62, 16, 6, 0, TAU, 0, PI / 2); g.scale(1, 0.35, 1);
  K.add(g, (x, y) => mix(C(0x5a3a26), dirt, Math.min(1, y * 5)), 0);
  K.add(new THREE.CircleGeometry(0.3, 14), C(0x2a1a10), 0, 0, 0.215, 0, 1, 1, 1, -PI / 2);
  return K.merge();
}
function buildClayhorn() { // big gentle clay grazer with leafy antler-horns
  const K = new Kit(); const clay = C(0xc9a25a), belly = C(0xf1e1c2), dark = C(0x6a4a35), leaf = C(0x7d9f45), flower = C(0xff9ec2);
  const body = lathe([[0, -0.85], [0.42, -0.72], [0.58, -0.3], [0.6, 0.2], [0.5, 0.6], [0, 0.75]], 18); body.rotateX(PI / 2);
  K.add(body, (x, y) => y < -0.25 ? belly : clay, 0, 0, 1.15, 0, 1, 0.92, 1);
  for (const [x, z, pt] of [[0.33, 0.45, 4], [-0.33, 0.45, 5], [0.33, -0.5, 5], [-0.33, -0.5, 4]]) { K.add(cap(0.15, 0.55, 8), clay, pt, x, 0.45, z); K.add(cyl(0.17, 0.19, 0.12, 10), dark, pt, x, 0.06, z); }
  // head + snout
  K.add(sph(0.36, 16, 12), clay, 6, 0, 1.45, 0.95, 1, 0.95, 1.05);
  K.add(sph(0.24, 12, 10), belly, 6, 0, 1.33, 1.24, 1.1, 0.85, 0.9);
  for (const s of [1, -1]) K.add(sph(0.035, 6, 4), dark, 6, s * 0.08, 1.36, 1.45);
  eye(K, 6, 0.2, 1.56, 1.18, 0.08, 0x2a1810);
  eye(K, 6, -0.2, 1.56, 1.18, 0.08, 0x2a1810);
  for (const s of [1, -1]) {
    K.add(sph(0.11, 8, 6), clay, 6, s * 0.36, 1.6, 0.85, 1.4, 0.5, 0.8, 0, 0, s * -0.4);
    // leafy antler: trunk + two branches + leaves + a flower
    K.add(cyl(0.035, 0.05, 0.5, 6), dark, 6, s * 0.2, 1.95, 0.85, 1, 1, 1, 0, 0, s * -0.35);
    K.add(cyl(0.025, 0.03, 0.3, 6), dark, 6, s * 0.38, 2.15, 0.9, 1, 1, 1, 0.3, 0, s * -1.0);
    K.add(cyl(0.025, 0.03, 0.26, 6), dark, 6, s * 0.3, 2.25, 0.75, 1, 1, 1, -0.5, 0, s * -0.2);
    [[0.5, 2.25, 0.95], [0.33, 2.4, 0.66], [0.22, 2.2, 0.95], [0.45, 2.05, 0.8]].forEach(([x, y, z], i) => K.add(sph(0.09, 8, 6), leaf, 6, s * x, y, z, 1.4, 0.45, 0.8, 0.3 * i, 0, s * 0.6));
    K.add(sph(0.06, 8, 6), flower, 6, s * 0.36, 2.34, 0.62, 1, 1, 1, 0, 0, 0, 0.3);
  }
  K.add(cap(0.05, 0.4, 6), clay, 3, 0, 1.2, -0.95, 1, 1, 1, -1.1);
  K.add(sph(0.11, 8, 6), leaf, 3, 0, 1.0, -1.18);
  return K.merge();
}
function buildTwistail() { // two-toned sitting fox-cat with an impossible looping tail
  const K = new Kit(); const mint = C(0x8fe3c8), pink = C(0xff9ec2), cream = C(0xfff4e8), dark = C(0x2b2258);
  const split = (x) => x >= 0 ? mint : pink;
  K.add(lathe([[0, 0], [0.32, 0.04], [0.36, 0.25], [0.28, 0.55], [0.16, 0.72], [0, 0.76]], 18), (x, y, z) => z > 0.18 && y < 0.55 ? cream : split(x), 0, 0, 0, 0, 1, 1, 0.9);
  for (const s of [1, -1]) K.add(cap(0.07, 0.28, 6), split(s), s > 0 ? 4 : 5, s * 0.13, 0.18, 0.26);
  K.add(sph(0.3, 18, 14), (x, y, z) => z > 0.16 && y < 0.96 ? cream : split(x), 6, 0, 0.98, 0.05, 1.08, 0.94, 1);
  for (const s of [1, -1]) {
    K.add(cone(0.12, 0.3, 8), split(s), 6, s * 0.18, 1.32, 0.0, 1, 1, 0.6, 0, 0, s * -0.35);
    K.add(cone(0.06, 0.16, 6), cream, 6, s * 0.175, 1.3, 0.04, 1, 1, 0.5, 0, 0, s * -0.35);
  }
  eye(K, 6, 0.12, 1.02, 0.28, 0.08, 0x2b2258);
  eye(K, 6, -0.12, 1.02, 0.28, 0.08, 0x2b2258);
  K.add(sph(0.035, 6, 5), dark, 6, 0, 0.93, 0.35);
  K.add(tor(0.035, 0.01, 6, 10, PI), dark, 6, 0.035, 0.88, 0.33, 1, 1, 1, 0.3, 0, PI);
  K.add(tor(0.035, 0.01, 6, 10, PI), dark, 6, -0.035, 0.88, 0.33, 1, 1, 1, 0.3, 0, PI);
  const tail = new THREE.TorusKnotGeometry(0.26, 0.06, 80, 8, 2, 3);
  K.add(tail, (x, y, z) => mix(mint, pink, 0.5 + 0.5 * Math.sin(x * 9 + y * 7)), 3, 0, 0.42, -0.5, 1, 1, 1, 0, PI / 2, 0, 0.15);
  return K.merge();
}
function buildKaleidomoth() { // butterfly whose wings are living kaleidoscopes
  const K = new Kit(); const body = C(0x2b2258);
  const pal = [C(0xc8a2ff), C(0x8fe3c8), C(0xff9ec2), C(0xf2c14e), C(0x6c8cff)];
  const pat = (cx, cz) => (x, y, z) => { const dx = Math.abs(x) - cx, dz = z - cz, r = Math.hypot(dx, dz), a = Math.atan2(dz, dx); const k = Math.floor((r * 22 + Math.abs(Math.sin(a * 3)) * 2)) % pal.length; return pal[k]; };
  K.add(cap(0.035, 0.32, 6), body, 0, 0, 0, 0, 1, 1, 1, PI / 2);
  K.add(sph(0.05, 8, 6), body, 6, 0, 0, 0.2);
  for (const s of [1, -1]) {
    const pt = s > 0 ? 1 : 2;
    K.add(sph(0.3, 18, 6), pat(0.28, 0.1), pt, s * 0.3, 0.0, 0.12, 1.1, 0.04, 0.9, 0, s * -0.5, 0, 0.35);
    K.add(sph(0.22, 16, 6), pat(0.2, -0.2), pt, s * 0.2, -0.01, -0.2, 1.0, 0.04, 1.1, 0, s * 0.4, 0, 0.35);
    K.add(cyl(0.005, 0.005, 0.26, 4), body, 6, s * 0.05, 0.08, 0.32, 1, 1, 1, 1.0, 0, s * -0.3);
    K.add(sph(0.022, 6, 4), pal[3], 6, s * 0.09, 0.12, 0.43, 1, 1, 1, 0, 0, 0, 1);
  }
  return K.merge();
}

// name, world, blurb (shown on the creature sheet / Wayfinder), scale used in the world, animation defaults
export const SPECIES = {
  lumbra:      { name: 'Lumbra',      world: 'aurelia',     blurb: 'Huge, gentle sky-swimmers that glide loops around Aurelia, humming low.', build: buildLumbra, scale: 7, sheetScale: 0.45, anim: { flap: [0.16, 0.16, 0.9, 0], tail: [0.18, 0.2, -1.2, 0.6], head: [0.04, 0.2, 0, 0] } },
  puffwing:    { name: 'Puffwing',    world: 'aurelia',     blurb: 'Round, curious birds that love to fly in a flock right beside heroes.', build: buildPuffwing, scale: 1.4, sheetScale: 2.2, anim: { flap: [0.55, 2.4, 0, 0.06], tail: [0.2, 1.2, -0.2, 0], head: [0.02, 1.3, 0, 0] } },
  cloudcalf:   { name: 'Cloudcalf',   world: 'aurelia',     blurb: 'Floating cloud-sheep that graze on mist. Babies wander; herds always wait.', build: buildCloudcalf, scale: 2.2, sheetScale: 1.3, anim: { leg: [0.5, 0.8, -0.35, 0], tail: [0.4, 0.9, -0.6, 0], head: [0.03, 0.5, 0, 0.03] } },
  moonshell:   { name: 'Moonshell',   world: 'shatterbelt', blurb: 'Giant space turtles that carry tiny mossy moons. Shy, ancient and kind.', build: buildMoonshell, scale: 9, sheetScale: 0.6, anim: { flap: [0.22, 0.18, 0.3, 0], tail: [0.2, 0.25, -1.6, 0], head: [0.05, 0.22, 0, 0] } },
  cometkoi:    { name: 'Comet Koi',   world: 'shatterbelt', blurb: 'Glowing fish that school between asteroids, trailing silk-ribbon fins.', build: buildKoi, scale: 2.2, sheetScale: 1.6, anim: { flap: [0.35, 1.2, 0, 0], tail: [0.55, 0.9, 0.3, 2.2], head: [0.0, 0.5, 0, 0] } },
  glowjelly:   { name: 'Glowjelly',   world: 'lumen',       blurb: 'Neon jellies that drift up through the Lumen Grid, pulsing like slow hearts.', build: buildGlowjelly, scale: 3.2, sheetScale: 1.1, anim: { pulse: [0.09, 0.55, 0, 0], dangle: [0.12, 0.45, 0.05, 1.4] }, glow: 0.65 },
  zipmoth:     { name: 'Zipmoth',     world: 'lumen',       blurb: 'Quick neon moths with eye-spot wings that swirl around anyone carrying light.', build: buildZipmoth, scale: 1.5, sheetScale: 2.6, anim: { flap: [1.3, 3.2, 0, 0.1], head: [0.01, 2, 0, 0] }, glow: 0.8 },
  burrowbean:  { name: 'Burrowbean',  world: 'mudlark',     blurb: 'Shy clay beans that pop up to look around, and know where every lost thing is.', build: buildBurrowbean, scale: 1.3, sheetScale: 1.8, anim: { head: [0.02, 1.1, 0, 0.02], leg: [0.3, 1.5, 0.4, 0] } },
  clayhorn:    { name: 'Clayhorn',    world: 'mudlark',     blurb: 'Big, slow, gentle grazers whose leafy antlers bloom when they feel safe.', build: buildClayhorn, scale: 2.2, sheetScale: 1.0, anim: { leg: [0.35, 0.6, 0.85, 0], tail: [0.5, 0.7, -0.8, 0], head: [0.05, 0.35, 0, 0.04] } },
  twistail:    { name: 'Twistail',    world: 'paradox',     blurb: 'Two-toned garden cats whose tails loop forever. They love a gentle pat.', build: buildTwistail, scale: 1.6, sheetScale: 1.6, anim: { tail: [0.12, 0.4, -0.2, 0.5], head: [0.02, 0.4, 0, 0.04] } },
  kaleidomoth: { name: 'Kaleidomoth', world: 'paradox',     blurb: 'Butterflies whose wings turn every pattern into a kaleidoscope.', build: buildKaleidomoth, scale: 1.4, sheetScale: 2.6, anim: { flap: [1.4, 1.6, 0, 0.15], head: [0.01, 1.6, 0, 0] } },
};
export const SPECIES_IDS = Object.keys(SPECIES);

// ---------------------------------------------------------------- single creature
// returns { root, mesh, mat, update(dt, t), dispose() }
export function makeCreature(id, o = {}) {
  const sp = SPECIES[id];
  const mat = creatureMaterial({ ...sp.anim, glow: sp.glow ?? 1, phase: o.phase || Math.random() * 6 });
  const mesh = new THREE.Mesh(G(id), mat);
  const root = new THREE.Group(); root.add(mesh); root.scale.setScalar(o.scale ?? sp.scale);
  const u = mat.userData.u;
  return { id, root, mesh, mat, u, t: 0, speed: 1, update(dt) { this.t += dt * this.speed; u.uT.value = this.t; }, dispose() { if (root.parent) root.parent.remove(root); mat.dispose(); } };
}
export function burrowMoundGeometry() { if (!geoCache._mound) geoCache._mound = buildMound(); return geoCache._mound; }

// ---------------------------------------------------------------- instanced groups
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _v = new THREE.Vector3(), _e = new THREE.Euler(), _up = new THREE.Vector3(0, 1, 0);
const _dummy = new THREE.Object3D();
function instanced(id, n, colors) {
  const sp = SPECIES[id];
  const mat = creatureMaterial({ ...sp.anim, glow: sp.glow ?? 1 });
  const im = new THREE.InstancedMesh(G(id), mat, n); im.frustumCulled = false;
  if (colors) { for (let i = 0; i < n; i++) im.setColorAt(i, _c.setHex(colors[i % colors.length])); im.instanceColor.needsUpdate = true; }
  return im;
}
function place(im, i, x, y, z, yaw, pitch, s) {
  _dummy.position.set(x, y, z); _dummy.rotation.set(pitch, yaw, 0, 'YXZ'); _dummy.scale.setScalar(s); _dummy.updateMatrix();
  im.setMatrixAt(i, _dummy.matrix);
}

// A flock that loosely follows a moving target (the player), each member on its own lazy orbit.
class Flock {
  constructor(id, n, colors, o = {}) {
    this.im = instanced(id, n, colors); this.n = n; this.s = SPECIES[id].scale * (o.scale || 1);
    this.center = new THREE.Vector3(); this.has = false; this.R = o.R || 7; this.lift = o.lift ?? 3; this.ahead = o.ahead ?? 6; this.speed = o.speed || 0.5;
    this.seed = []; for (let i = 0; i < n; i++) this.seed.push([Math.random() * TAU, 0.6 + Math.random() * 0.8, 0.5 + Math.random(), Math.random() * TAU, (Math.random() - 0.5) * 2]);
    this.prev = new Float32Array(n * 3); this.mat = this.im.material;
  }
  pos(i, t, out) {
    const [a, rk, wk, pv, yo] = this.seed[i], w = this.speed * wk;
    const r = this.R * rk;
    return out.set(this.center.x + Math.cos(t * w + a) * r, this.center.y + yo * 1.6 + Math.sin(t * w * 1.7 + pv) * 1.2, this.center.z + Math.sin(t * w + a) * r);
  }
  update(dt, t, target, fwd) {
    this.mat.userData.u.uT.value = t;
    if (target) {
      _v.copy(target); if (fwd) _v.addScaledVector(fwd, this.ahead); _v.y += this.lift;
      if (!this.has) { this.center.copy(_v); this.has = true; } else this.center.lerp(_v, Math.min(1, dt * 0.6));
    }
    for (let i = 0; i < this.n; i++) {
      this.pos(i, t, _p); this.pos(i, t + 0.15, _s);
      if (target) { _v.subVectors(_p, target); const dd = _v.length(); if (dd < 10) { _p.addScaledVector(_v, (10 - dd) / Math.max(0.01, dd)); _s.addScaledVector(_v, (10 - dd) / Math.max(0.01, dd)); } }
      _dummy.position.copy(_p); _dummy.lookAt(_s); _dummy.scale.setScalar(this.s); _dummy.updateMatrix();
      this.im.setMatrixAt(i, _dummy.matrix);
    }
    this.im.instanceMatrix.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- ambient life per world
// anchor: { pos, look } (arrival), ground(x, z, fallbackY) -> y. Returns { group, update(dt, t, head, fwd), pettables, herd, dispose }
export function buildAmbient(world, anchor, ground) {
  const group = new THREE.Group(); group.name = 'ambient-' + world;
  const F = new THREE.Vector3().subVectors(anchor.look, anchor.pos).setY(0).normalize(), R = new THREE.Vector3(-F.z, 0, F.x);
  const L = (x, y, z) => new THREE.Vector3().copy(anchor.pos).addScaledVector(R, x).addScaledVector(F, z).add(_v.set(0, y, 0));
  const updaters = [], pettables = [], amb = { group, pettables, herd: null, update: null, world };
  const addU = f => updaters.push(f);
  if (world === 'aurelia') {
    // Lumbras: two gentle giants on big slow loops around the city
    const im = instanced('lumbra', 2, [0xffffff, 0xfff0f6]); group.add(im);
    const loops = [{ c: new THREE.Vector3(0, 95, -150), r: 230, w: 0.018, a: 0 }, { c: new THREE.Vector3(40, 140, -120), r: 300, w: -0.013, a: 2.4 }];
    addU((dt, t) => { im.material.userData.u.uT.value = t;
      for (let i = 0; i < 2; i++) { const L2 = loops[i], a = L2.a + t * L2.w; const x = L2.c.x + Math.cos(a) * L2.r, z = L2.c.z + Math.sin(a) * L2.r, y = L2.c.y + Math.sin(t * 0.05 + i) * 12;
        const yaw = Math.atan2(-Math.sin(a) * Math.sign(L2.w), Math.cos(a) * Math.sign(L2.w)); place(im, i, x, y, z, yaw, Math.cos(t * 0.05 + i) * 0.06, SPECIES.lumbra.scale * (i ? 1.25 : 1)); }
      im.instanceMatrix.needsUpdate = true; });
    const fl = new Flock('puffwing', 10, [0xffffff, 0xffd6e8, 0xd6f0ff, 0xfff2b8, 0xe2d6ff], { R: 9, lift: 5, ahead: 20, speed: 0.45 }); group.add(fl.im);
    addU((dt, t, head, fwd) => fl.update(dt, t, head, fwd));
    // Cloudcalf herd (the escort mission brings a lost baby here)
    const herdC = anchor.herd ? anchor.herd.clone() : L(20, 10, 60);
    const herd = instanced('cloudcalf', 4, [0xffffff, 0xfff6fb, 0xf6fbff]); group.add(herd); herd.userData = { gazeable: true, dwell: true, dwellTime: 1.4, pet: 'cloudcalf' };
    const hs = []; for (let i = 0; i < 4; i++) hs.push([Math.cos(i * 1.3) * 7, Math.sin(i * 2.1) * 2, Math.sin(i * 1.3) * 7, i * 1.7, i === 0 ? 1.35 : 0.9 + (i % 3) * 0.1]);
    amb.herd = { center: herdC, im: herd, spin: 0 };
    addU((dt, t, head) => { herd.material.userData.u.uT.value = t; const sp = amb.herd.spin > 0 ? (amb.herd.spin -= dt, amb.herd.spin) : 0;
      for (let i = 0; i < 4; i++) { const h = hs[i], x = herdC.x + h[0] + Math.sin(t * 0.13 + h[3]) * 2, y = herdC.y + h[1] + Math.sin(t * 0.7 + h[3]) * 0.5, z = herdC.z + h[2] + Math.cos(t * 0.11 + h[3]) * 2;
        const yaw = Math.atan2(head.x - x, head.z - z) + Math.sin(t * 0.2 + h[3]) * 0.5 + sp * 6; place(herd, i, x, y, z, yaw, 0, SPECIES.cloudcalf.scale * h[4]); }
      herd.instanceMatrix.needsUpdate = true; });
    pettables.push(herd);
  } else if (world === 'shatterbelt') {
    const big = makeCreature('moonshell', { scale: 16 }); group.add(big.root);
    const c0 = L(-160, -30, 260);
    addU((dt, t) => { big.update(dt); const a = t * 0.012; big.root.position.set(c0.x + Math.cos(a) * 140, c0.y + Math.sin(t * 0.07) * 10, c0.z + Math.sin(a) * 140); big.root.rotation.set(0.1, -a, 0); });
    const fl = new Flock('cometkoi', 12, [0xffffff, 0xffe0c8, 0xd8f4ff, 0xfff0a8], { R: 11, lift: -3, ahead: 24, speed: 0.3 }); group.add(fl.im);
    addU((dt, t, head, fwd) => fl.update(dt, t, head, fwd));
  } else if (world === 'lumen') {
    const n = 7, im = instanced('glowjelly', n, [0x2de2ff, 0xff4fd8, 0x9b7bff, 0x3cffb0, 0xffe066]); group.add(im);
    const js = []; for (let i = 0; i < n; i++) js.push([(i % 3 - 1) * 28 + Math.sin(i * 7) * 9, Math.random() * 60, 30 + Math.floor(i / 3) * 26 + Math.cos(i * 3) * 8, 0.8 + (i % 4) * 0.25]);
    addU((dt, t) => { im.material.userData.u.uT.value = t;
      for (let i = 0; i < n; i++) { const j = js[i], y = ((j[1] + t * 1.1) % 70) - 5; const p = L(j[0] + Math.sin(t * 0.2 + i) * 3, y, j[2]); place(im, i, p.x, p.y, p.z, t * 0.1 + i, 0, SPECIES.glowjelly.scale * j[3]); }
      im.instanceMatrix.needsUpdate = true; });
    const fl = new Flock('zipmoth', 10, [0xffffff, 0xe0fbff, 0xffe0f8], { R: 7, lift: 3, ahead: 15, speed: 0.7 }); group.add(fl.im);
    addU((dt, t, head, fwd) => fl.update(dt, t, head, fwd));
  } else if (world === 'mudlark') {
    // shy Burrowbeans: pop up, look around, duck when you come close
    const spots = [[-14, 22], [12, 30], [-6, 44], [20, 52], [-22, 60], [6, 70]];
    const mounds = new THREE.InstancedMesh(burrowMoundGeometry(), creatureMaterial({ glow: 0 }), spots.length); mounds.frustumCulled = false;
    const beans = instanced('burrowbean', spots.length); group.add(mounds, beans);
    const st = spots.map(([x, z], i) => { const p = L(x, 0, z); p.y = ground ? ground(p.x, p.z, anchor.pos.y - 1.3) : anchor.pos.y - 1.3; place(mounds, i, p.x, p.y, p.z, i, 0, 1.6); return { p, up: 0, t: i * 2.3 }; });
    mounds.instanceMatrix.needsUpdate = true;
    amb.beans = st; amb.hint = -1; // missions can point a bean at a spot via amb.hintAt(Vector3)
    amb.hintAt = (v) => { amb.hintPos = v; };
    const hb = { p: new THREE.Vector3(), up: 0, on: false };
    addU((dt, t, head) => { beans.material.userData.u.uT.value = t;
      for (let i = 0; i < st.length; i++) { const s = st[i], near = s.p.distanceToSquared(head) < 100; const want = near ? 0 : (Math.sin(t * 0.5 + s.t) > -0.2 ? 1 : 0); s.up += (want - s.up) * Math.min(1, dt * (near ? 8 : 2));
        place(beans, i, s.p.x, s.p.y - 1.1 + s.up * 1.15, s.p.z, Math.atan2(head.x - s.p.x, head.z - s.p.z) + Math.sin(t * 0.9 + s.t) * 0.6, 0, SPECIES.burrowbean.scale * (s.up > 0.05 ? 1 : 0.001)); }
      beans.instanceMatrix.needsUpdate = true; });
    // Clayhorn herd grazing (calf escort goes here)
    const herdC = anchor.herd ? anchor.herd.clone() : L(-40, 0, 95);
    const herd = instanced('clayhorn', 4, [0xffffff, 0xffe6cc, 0xf0f0dc]); group.add(herd); herd.userData = { gazeable: true, dwell: true, dwellTime: 1.4, pet: 'clayhorn' };
    const hs = [[0, 0, 1.0, 0], [6, 4, 1.15, 1.2], [-5, 6, 0.95, 2.4], [2, 10, 1.1, 3.1]].map(([x, z, s, a]) => { const p = herdC.clone().addScaledVector(R, x).addScaledVector(F, z); p.y = ground ? ground(p.x, p.z, herdC.y) : herdC.y; return [p, s, a]; });
    amb.herd = { center: herdC, im: herd, spin: 0 };
    addU((dt, t, head) => { herd.material.userData.u.uT.value = t; const sp = amb.herd.spin > 0 ? (amb.herd.spin -= dt, amb.herd.spin) : 0;
      for (let i = 0; i < 4; i++) { const [p, s, a] = hs[i]; place(herd, i, p.x, p.y, p.z, a + Math.sin(t * 0.08 + a) * 0.8 + sp * 3, 0, SPECIES.clayhorn.scale * s); }
      herd.instanceMatrix.needsUpdate = true; });
    pettables.push(herd);
  } else if (world === 'paradox') {
    const n = 3, im = instanced('twistail', n, [0xffffff, 0xfff0ff, 0xf0fff8]); group.add(im); im.userData = { gazeable: true, dwell: true, dwellTime: 1.4, pet: 'twistail' };
    const ts = [[-5, 9, 0.6], [4.5, 11, -0.5], [-1.5, 15, 0.2]].map(([x, z, a]) => { const p = L(x, 0, z); p.y = ground ? ground(p.x, p.z, anchor.pos.y - 1.2) : anchor.pos.y - 1.2; return [p, a]; });
    amb.herd = { center: ts[0][0], im, spin: 0 };
    addU((dt, t, head) => { im.material.userData.u.uT.value = t; const sp = amb.herd.spin > 0 ? (amb.herd.spin -= dt, amb.herd.spin) : 0;
      for (let i = 0; i < n; i++) { const [p, a] = ts[i]; place(im, i, p.x, p.y + (sp > 0 ? Math.abs(Math.sin(sp * 8)) * 0.4 : 0), p.z, Math.atan2(head.x - p.x, head.z - p.z) + a * 0.3, 0, SPECIES.twistail.scale); }
      im.instanceMatrix.needsUpdate = true; });
    pettables.push(im);
    const fl = new Flock('kaleidomoth', 14, [0xffffff, 0xfff4e0, 0xf0e8ff], { R: 7, lift: 3, ahead: 14, speed: 0.5 }); group.add(fl.im);
    addU((dt, t, head, fwd) => fl.update(dt, t, head, fwd));
  }
  amb.pet = () => { if (amb.herd) amb.herd.spin = 1.2; };
  amb.update = (dt, t, head, fwd) => { for (let i = 0; i < updaters.length; i++) updaters[i](dt, t, head, fwd); };
  amb.dispose = () => { if (group.parent) group.parent.remove(group); group.traverse(o => { if (o.material && o.material.dispose) o.material.dispose(); }); };
  return amb;
}

// ---------------------------------------------------------------- shared kit for mission props (same shader, part 0 = static)
export { Kit, vnoise };
export function propMaterial(o = {}) { return creatureMaterial({ glow: 1, ...o }); }
