// High Peaks: the land. Baked, eroded heightfield (height-data.js) + runtime detail, chunk LODs that share one vertex
// buffer, and light / material maps baked once on the GPU (normals, sun shadow, ambient occlusion, snow, turf, litter).
// Chunk + ring ideas follow the owner's Attack of the AI terrain; the shading here is new.
import * as THREE from 'three';
import { clamp, lerp, ss, gn, fbm, HALF, STEP, N, OHALF, OSTEP, ON, FOREST, LAKE, CLOUD_Y, streamX } from './noise.js';
import { INNER, OUTER } from './height-data.js';
import { HEAD, TAIL } from './light.js';

const CS = 4, CN = 433, FS = 1.5, FN = 193, TX = -288, TZ = 0, TS = 288;      // coarse grid, fine forest tile
const SZ0 = -190, SZ1 = 420, SD = 2;                                            // stream table along z
export const FALL_Z = 61;
export const HFN = `uniform highp sampler2D uH; uniform float uN, uStep; uniform vec2 uO;
float hF(ivec2 p){ return texelFetch(uH, clamp(p, ivec2(0), ivec2(int(uN) - 1)), 0).r; }
float hL(vec2 p){ vec2 q = clamp((p - uO) / uStep, vec2(0.0), vec2(uN - 1.001)), f = fract(q); ivec2 i = ivec2(floor(q)); return mix(mix(hF(i), hF(i + ivec2(1,0)), f.x), mix(hF(i + ivec2(0,1)), hF(i + ivec2(1,1)), f.x), f.y); }
vec4 bs(float t){ float s = 1.0 - t; return vec4(s*s*s, 3.0*t*t*t - 6.0*t*t + 4.0, 3.0*s*s*s - 6.0*s*s + 4.0, t*t*t) / 6.0; }
float hS(vec2 p){ vec2 q = (p - uO) / uStep, f = fract(q); ivec2 i = ivec2(floor(q)); vec4 a = bs(f.x), b = bs(f.y); float s = 0.0; for (int y = 0; y < 4; y++) { float r = 0.0; for (int x = 0; x < 4; x++) r += a[x] * hF(i + ivec2(x - 1, y - 1)); s += r * b[y]; } return s; }`;

function decode(b64, n, k) {
  const s = atob(b64), H = new Float32Array(n * n), Q = new Uint16Array(n * n), m = n * n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * n + i; Q[o] = (i ? Q[o - 1] : j ? Q[o - n] : 0) + (s.charCodeAt(o) | (s.charCodeAt(m + o) << 8)); H[o] = Q[o] / k; }
  return H;
}
const cub = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
function bicubic(H, n, u, v) {
  const i = clamp(Math.floor(u), 0, n - 2), j = clamp(Math.floor(v), 0, n - 2), fu = u - i, fv = v - j, g = (a, b) => H[clamp(b, 0, n - 1) * n + clamp(a, 0, n - 1)];
  if (i > 0 && j > 0 && i < n - 2 && j < n - 2) { let o = (j - 1) * n + i - 1; const a = cub(H[o], H[o + 1], H[o + 2], H[o + 3], fu); o += n; const b = cub(H[o], H[o + 1], H[o + 2], H[o + 3], fu); o += n; const c = cub(H[o], H[o + 1], H[o + 2], H[o + 3], fu); o += n; return cub(a, b, c, cub(H[o], H[o + 1], H[o + 2], H[o + 3], fu), fv); }
  const r = (b) => cub(g(i - 1, b), g(i, b), g(i + 1, b), g(i + 2, b), fu); return cub(r(j - 1), r(j), r(j + 1), r(j + 2), fv);
}

export function makeLand(U, art) {
  const base = decode(INNER, N, 64), far = decode(OUTER, ON, 16), C = new Float32Array(CN * CN), F = new Float32Array(FN * FN);
  const hb = (x, z) => bicubic(base, N, (x + HALF) / STEP, (z + HALF) / STEP);
  // ---- stream levels: monotone downhill to the south, with a rock step (waterfall)
  const SN = (SZ1 - SZ0) / SD + 1, WL = new Float32Array(SN); { let m = 1e9; const raw = new Float32Array(SN); for (let k = 0; k < SN; k++) { const z = SZ0 + k * SD; raw[k] = Math.min(hb(streamX(z), z), hb(streamX(z) + 7, z), hb(streamX(z) - 7, z)); }
    for (let k = 0; k < SN; k++) { let s = 0, w = 0; for (let q = -12; q <= 12; q++) if (raw[k + q] !== undefined) { s += raw[k + q]; w++; } m = Math.min(m - 0.004, s / w); WL[k] = m - 0.5; } }
  const ledge = (x, z) => 3.0 * ss(-26, 54, z) * (1 - ss(FALL_Z - 1.6, FALL_Z + 0.6, z)) * (1 - ss(22, 60, Math.abs(x - streamX(z))));
  const waterY = (z) => { const u = clamp((z - SZ0) / SD, 0, SN - 1.001), i = u | 0; return lerp(WL[i], WL[i + 1], u - i) + ledge(streamX(z), z); };
  const streamW = (z) => 1.7 + 0.7 * gn(z / 9, 3.3) + 3.4 * Math.exp(-(((z - FALL_Z - 6) / 5) ** 2)) + 0.9 * ss(60, 288, z);
  const shape = (x, z, h, fine) => {
    if (z > SZ0 + 10 && z < SZ1 - 10) {
      const ds = Math.abs(x - streamX(z)); h += ledge(x, z);
      if (ds < 24) { const w = streamW(z) * (fine ? 1 : 1.5), wy = waterY(z), bed = wy - 0.42 * (1 - Math.min(1, (ds / w) ** 2)) + 0.05 * gn(x * 0.9, z * 0.9) - (fine ? 0 : 0.35) - 0.5 * Math.exp(-(((z - FALL_Z - 5) / 3.6) ** 2)) * (1 - ss(w * 0.6, w, ds)); h = lerp(bed, Math.max(h, wy + 0.12), ss(w * 0.85, w + (fine ? 3.4 : 7), ds)); }
    }
    return h;
  };
  for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) C[j * CN + i] = hb(i * CS - HALF, j * CS - HALF);
  const B0 = Float32Array.from(C);
  for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) {
    const x = i * CS - HALF, z = j * CS - HALF, o = j * CN + i; let h = B0[o]; const sl = Math.hypot(B0[i < CN - 1 ? o + 1 : o] - B0[i ? o - 1 : o], B0[j < CN - 1 ? o + CN : o] - B0[j ? o - CN : o]) / 8;
    const e = ss(0, 40, HALF - Math.max(Math.abs(x), Math.abs(z))); h += e * (fbm(x / 31, z / 31, 3) * (0.5 + 9 * ss(0.45, 1.3, sl)));
    const dl = Math.hypot(x - LAKE.x, z - LAKE.z); if (dl < LAKE.r + 8) h = lerp(LAKE.y - 1.2, h, ss(LAKE.r - 6, LAKE.r + 8, dl));
    C[j * CN + i] = shape(x, z, h, false);
  }
  const cg = (x, z) => tri(C, CN, (x + HALF) / CS, (z + HALF) / CS);
  function tri(H, n, u, v) { const i = clamp(Math.floor(u), 0, n - 2), j = clamp(Math.floor(v), 0, n - 2), a = u - i, b = v - j, o = j * n + i; return a + b <= 1 ? H[o] + (H[o + 1] - H[o]) * a + (H[o + n] - H[o]) * b : H[o + n + 1] + (H[o + n] - H[o + n + 1]) * (1 - a) + (H[o + 1] - H[o + n + 1]) * (1 - b); }
  for (let j = 0; j < FN; j++) for (let i = 0; i < FN; i++) {
    const x = TX + i * FS, z = TZ + j * FS, e = ss(0, 15, Math.min(x - TX, TX + TS - x, z - TZ, TZ + TS - z));
    let h = hb(x, z) + fbm(x / 31, z / 31, 3) * 0.5; h += 0.55 * fbm(x / 13, z / 13, 3) + 0.14 * gn(x / 3.4, z / 3.4); h = shape(x, z, h, true); F[j * FN + i] = lerp(cg(x, z), h, e);
  }
  const inTile = (x, z) => x >= TX && x <= TX + TS && z >= TZ && z <= TZ + TS;
  const height = (x, z) => inTile(x, z) ? tri(F, FN, (x - TX) / FS, (z - TZ) / FS) : (x > -HALF && x < HALF && z > -HALF && z < HALF) ? cg(x, z) : bicubic(far, ON, (x + OHALF) / OSTEP, (z + OHALF) / OSTEP);

  const tC = new THREE.DataTexture(C, CN, CN, THREE.RedFormat, THREE.FloatType); tC.needsUpdate = true;
  const rW = new THREE.Vector4(-HALF, -HALF, HALF * 2, 0), rO = new THREE.Vector4(-OHALF, -OHALF, OHALF * 2, 0); U.uForR = { value: new THREE.Vector4(TX, TZ, TS, 0) }; U.uForA = art.u.fA; U.uWorA = art.u.wA;

  // ---- shading
  const FS_ = `#include <common>
${HEAD}
precision highp sampler2DArray; uniform sampler2DArray uAlb, uNrm; uniform sampler2D uA, uB, uNz; uniform vec4 uRect; uniform float uFar;
varying vec3 vP;
void main(){
  vec3 L = vP - uOff; vec2 muv = (L.xz - uRect.xy) / uRect.z; vec4 A = texture2D(uA, muv), B = texture2D(uB, muv);
  vec3 N; N.xz = A.xy * 2.0 - 1.0; N.y = sqrt(max(0.02, 1.0 - dot(N.xz, N.xz))); N = normalize(N);
  float dist = distance(cameraPosition, vP);
  vec4 z1 = texture2D(uNz, L.xz / 211.0), z2 = texture2D(uNz, L.xz / 23.0 + 0.31), z3 = texture2D(uNz, L.xz / 3.7);
  float steep = 1.0 - N.y, br = (z2.a - 0.5) * 0.24 + (z3.a - 0.5) * 0.12;
  float rock = smoothstep(0.27, 0.41, steep + br);
  float sn = smoothstep(0.42, 0.6, B.b + (z2.a - 0.5) * 0.35 + (z3.b - 0.5) * 0.16);
  // ground layers: keep the two strongest
  float w1 = max(B.r, 0.22 * (1.0 - B.a)), w4 = B.g * (1.0 - B.r) * (0.75 + br), mo = B.g * smoothstep(0.44, 0.60, z2.a * 0.6 + z3.a * 0.25 + (1.0 - A.a) * 0.1 + B.r * 0.4) * (1.0 - B.r * 0.6), w5 = mo * 1.5, w2 = B.a * (1.0 - B.g) * (1.0 - B.r) * (0.85 + br);
  vec2 top = vec2(w1, 1.0), sec = vec2(0.0, 1.0);
  if (w2 > top.x) { sec = top; top = vec2(w2, 2.0); } else if (w2 > sec.x) sec = vec2(w2, 2.0);
  if (w4 > top.x) { sec = top; top = vec2(w4, 4.0); } else if (w4 > sec.x) sec = vec2(w4, 4.0);
  if (w5 > top.x) { sec = top; top = vec2(w5, 5.0); } else if (w5 > sec.x) sec = vec2(w5, 5.0);
  if (sn > 0.5) { sec = top; top = vec2(1.0, 3.0); sec.x = (1.0 - sn) * 2.0; } else if (sn > 0.02) { sec = vec2(sn * 2.0 * top.x, 3.0); }
  vec2 uv = L.xz * (uFar > 0.5 ? 0.021 : 0.42);
  if (top.y == 2.0) uv *= 1.7; float fz = smoothstep(25.0, 170.0, dist) * (1.0 - uFar); vec4 g1 = texture(uAlb, vec3(uv, top.y)); g1 = mix(g1, texture(uAlb, vec3(uv.yx * 0.19 + 0.4, top.y)), fz * 0.75); vec4 g2 = texture(uAlb, vec3(uv, sec.y)); vec4 m1 = texture(uNrm, vec3(uv, top.y)), m2 = texture(uNrm, vec3(uv, sec.y));
  float a1 = top.x / (top.x + sec.x + 1e-4), hb = clamp((a1 - 0.5) * 3.2 + (g1.a - g2.a) * 1.1 + 0.5, 0.0, 1.0);
  vec3 gc = mix(g2.rgb, g1.rgb, hb); vec2 gn = mix(m2.xy, m1.xy, hb) * 2.0 - 1.0;
  float snowy = (top.y == 3.0 ? hb : sec.y == 3.0 ? 1.0 - hb : 0.0), isG = (top.y == 2.0 ? hb : sec.y == 2.0 ? 1.0 - hb : 0.0);
  gc = mix(gc, gc * mix(vec3(2.9, 2.3, 1.5), vec3(1.5, 1.85, 1.35), smoothstep(0.3, 0.7, z1.a + (z2.a - 0.5) * 0.5)) * vec3(0.72, 0.84, 0.86), isG);                    // dry and lush turf patches
  gc *= 1.0 + (z1.a - 0.5) * 0.5 * (1.0 - snowy) + (z2.b - 0.5) * 0.2 * (1.0 - snowy);
  // cliffs: two side projections at two scales, plus rock beds that follow warped layers
  vec3 Na = abs(N); float wx = Na.x * Na.x / (Na.x * Na.x + Na.z * Na.z + 1e-4); float rs = uFar > 0.5 ? 0.009 : 0.115; vec3 q = L * rs;
  vec4 rx = texture(uAlb, vec3(q.zy, 0.0)), rz = texture(uAlb, vec3(q.xy + 0.37, 0.0)), nx = texture(uNrm, vec3(q.zy, 0.0)), nz = texture(uNrm, vec3(q.xy + 0.37, 0.0));
  vec4 bx = texture(uAlb, vec3(q.zy * 0.137 + 0.2, 0.0)), bz = texture(uAlb, vec3(q.xy * 0.137 + 0.6, 0.0));
  vec3 rc = mix(rz.rgb, rx.rgb, wx), rb = mix(bz.rgb, bx.rgb, wx); float bed = L.y * 0.085 + L.x * 0.022 + z1.a * 4.5 + z2.a * 0.5, fr = fract(bed), idb = floor(bed);
  float tone = fract(sin(idb * 12.9898) * 43758.5); rc *= 0.62 + rb.g * 1.9; rc *= mix(vec3(0.86, 0.87, 0.93), vec3(1.16, 1.06, 0.92), tone) * (1.0 - 0.4 * smoothstep(0.86, 0.97, fr) * (1.0 - smoothstep(0.97, 1.0, fr))); rc *= vec3(1.2, 1.13, 1.02);
  rc = mix(rc, rc * vec3(0.72, 0.8, 0.6), B.g * 0.6);
  float rk = clamp(rock * (1.0 - snowy * 0.35) + (mix(rz.a, rx.a, wx) - g1.a) * rock * (1.0 - rock) * 2.0, 0.0, 1.0);
  // snow caught on ledges
  float led = B.b * smoothstep(0.52, 0.75, N.y + (mix(nz.b, nx.b, wx) - 0.5) * 0.9 + br); rk *= 1.0 - led;
  vec3 col = mix(mix(gc, vec3(0.86, 0.9, 0.95), led * rock), rc, rk); snowy = max(snowy * (1.0 - rk), led * rock * (1.0 - rk));
  col *= 1.0 + 0.4 * B.g * (1.0 - rk) * (1.0 - snowy); float wet = B.r * B.g * (1.0 - snowy); col *= 1.0 - 0.45 * wet;
  float ds = 1.0 - smoothstep(60.0, 420.0, dist) * 0.55; vec3 D = vec3(gn.x, 0.0, gn.y) * (1.0 - rk) * mix(0.95, 0.4, snowy);
  vec2 tx = nx.xy * 2.0 - 1.0, tz = nz.xy * 2.0 - 1.0; D += rk * (vec3(0.0, tx.y, tx.x) * wx + vec3(tz.x, tz.y, 0.0) * (1.0 - wx)) * 1.25; N = normalize(N + D * ds);
  // light
  float cl = smoothstep(0.40, 0.56, texture2D(uNz, (L.xz + uTime * vec2(5.0, 2.2)) / 1500.0).a + (texture2D(uNz, (L.xz + uTime * vec2(5.0, 2.2)) / 420.0).a - 0.5) * 0.25); float open = 1.0 - B.g;
  float sun = A.b * mix(1.0, 0.45 + 0.55 * cl, open), nl = dot(N, uSun); nl = mix(max(nl, 0.0), max((nl + 0.22) / 1.22, 0.0), snowy);
  float cav = mix(1.0, 0.62 + 0.55 * mix(mix(g2.a, g1.a, hb), mix(rz.a, rx.a, wx), rk), 1.0 - snowy * 0.8);
  vec3 lit = uSunC * nl * sun + amb(N) * A.a * mix(vec3(1.0), vec3(0.86, 1.0, 1.22), snowy);
  lit += uSunC * 0.10 * snowy * A.a * open + uSunC * vec3(0.27, 0.265, 0.17) * B.g * (0.25 + 0.75 * A.a);                  // light bounced by snow, light through leaves
  col *= lit * cav;
  vec3 V = normalize(cameraPosition - vP), Hh = normalize(V + uSun); float nh = max(dot(N, Hh), 0.0);
  col *= mix(1.0, 0.8, snowy); col += uSunC * sun * (snowy * 0.16 * pow(nh, 24.0) + wet * 0.5 * pow(nh, 60.0) + rk * 0.05 * pow(nh, 18.0)) + skyAt(reflect(-V, N)) * wet * 0.05 * A.a;
  gl_FragColor = vec4(aerial(col, vP), 1.0);
${TAIL}}`;
  const VS = `varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const mat = (a, b, rect, farK) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS_, uniforms: { ...U, uAlb: art.u.groundA, uNrm: art.u.groundN, uNz: art.u.water, uA: a, uB: b, uRect: { value: rect }, uFar: { value: farK } } });
  const matW = mat(art.u.wA, art.u.wB, rW, 0), matO = mat(art.u.oA, art.u.oB, rO, 1), matF = mat(art.u.fA, art.u.fB, U.uForR.value, 0);

  // ---- chunk meshes: one vertex buffer per chunk, shared index buffers per LOD (with skirts)
  const root = new THREE.Group(); root.name = 'summit-land'; const chunks = [];
  const idxCache = new Map();
  function index(q, step) { const key = q + '|' + step; if (idxCache.has(key)) return idxCache.get(key); const n = q + 1, a = [], sk = n * n, ring = []; for (let i = 0; i < q; i++) ring.push(i); for (let j = 0; j < q; j++) ring.push(j * n + q); for (let i = q; i > 0; i--) ring.push(q * n + i); for (let j = q; j > 0; j--) ring.push(j * n);
    for (let j = 0; j < q; j += step) for (let i = 0; i < q; i += step) { const o = j * n + i, b = o + step, c = o + step * n, d = c + step; a.push(o, c, b, b, c, d); }
    for (let k = 0; k < ring.length; k += step) { const k2 = (k + step) % ring.length, p = ring[k], r = ring[k2]; a.push(p, r, sk + k, r, sk + k2, sk + k); }
    const at = new THREE.BufferAttribute(new Uint16Array(a), 1); idxCache.set(key, at); return at; }
  function chunk(H, n, i0, j0, q, st, ox, oz, m, sk, lods, dists) {
    const nn = q + 1, P = new Float32Array((nn * nn + q * 4) * 3); let v = 0, lo = 1e9, hi = -1e9; const at = (i, j, d) => { const h = H[(j0 + j) * n + i0 + i]; P[v++] = ox + (i0 + i) * st; P[v++] = h - d; P[v++] = oz + (j0 + j) * st; lo = Math.min(lo, h); hi = Math.max(hi, h); };
    for (let j = 0; j <= q; j++) for (let i = 0; i <= q; i++) at(i, j, 0); for (let i = 0; i < q; i++) at(i, 0, sk); for (let j = 0; j < q; j++) at(q, j, sk); for (let i = q; i > 0; i--) at(i, q, sk); for (let j = q; j > 0; j--) at(0, j, sk);
    const pa = new THREE.BufferAttribute(P, 3), x0 = ox + i0 * st, z0 = oz + j0 * st, w = q * st, bs = new THREE.Sphere(new THREE.Vector3(x0 + w / 2, (lo + hi) / 2, z0 + w / 2), Math.hypot(w * 0.7072, (hi - lo) / 2 + sk)), bb = new THREE.Box3(new THREE.Vector3(x0, lo - sk, z0), new THREE.Vector3(x0 + w, hi, z0 + w));
    const g = lods.map(s => { const e = new THREE.BufferGeometry(); e.setAttribute('position', pa); e.setIndex(index(q, s)); e.boundingSphere = bs; e.boundingBox = bb; return e; });
    const mesh = new THREE.Mesh(g[g.length - 1], m); mesh.matrixAutoUpdate = false; root.add(mesh); chunks.push({ mesh, g, x0, z0, w, lo, hi, dists, l: g.length - 1 });
  }
  for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { if (-HALF + i * 288 === TX && -HALF + j * 288 === TZ) continue; chunk(C, CN, i * 72, j * 72, 72, CS, -HALF, -HALF, matW, 9, [1, 2, 4], [190, 620]); }
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) chunk(F, FN, i * 64, j * 64, 64, FS, TX, TZ, matF, 2.5, [1, 2, 4], [34, 170]);
  { // far ranges: 8 sectors, finer near the play area
    const hO = (x, z) => { const h = bicubic(far, ON, (x + OHALF) / OSTEP, (z + OHALF) / OSTEP); return h + 26 * ss(140, 420, h) * fbm(x / 130, z / 130, 2); }, sec = Array.from({ length: 8 }, () => ({ p: [], ix: [], m: new Map() }));
    const cell = (i, j) => { const x = i * OSTEP - OHALF + OSTEP / 2, z = j * OSTEP - OHALF + OSTEP / 2, r = Math.hypot(x, z); return Math.max(Math.abs(x), Math.abs(z)) < HALF ? 0 : r < 1900 ? 2 : r < 3420 ? 1 : 0; };
    for (let j = 0; j < ON - 1; j++) for (let i = 0; i < ON - 1; i++) { const k = cell(i, j); if (!k) continue; const x0 = i * OSTEP - OHALF, z0 = j * OSTEP - OHALF, s = sec[Math.min(7, Math.floor((Math.atan2(z0 + 36, x0 + 36) / Math.PI + 1) * 4))];
      const V = (a, b) => { const x = x0 + a * OSTEP, z = z0 + b * OSTEP, key = Math.round(x * 2) * 100003 + Math.round(z * 2); let q = s.m.get(key); if (q === undefined) { let h; const ea = a === 0.5, eb = b === 0.5; if (ea !== eb && (ea ? cell(i, j + (b ? 1 : -1)) : cell(i + (a ? 1 : -1), j)) !== 2) h = ea ? (hO(x0, z) + hO(x0 + OSTEP, z)) / 2 : (hO(x, z0) + hO(x, z0 + OSTEP)) / 2; else h = hO(x, z); q = s.p.length / 3; s.p.push(x, h, z); s.m.set(key, q); } return q; };
      const st = 1 / k; for (let b = 0; b < 1; b += st) for (let a = 0; a < 1; a += st) { const o = V(a, b), e = V(a + st, b), c = V(a, b + st), d = V(a + st, b + st); s.ix.push(o, c, e, e, c, d); } }
    for (const s of sec) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3)); g.setIndex(s.ix); g.computeBoundingSphere(); const m = new THREE.Mesh(g, matO); m.matrixAutoUpdate = false; m.renderOrder = 5; root.add(m); }
  }
  // ---- cloud sea in the east valley
  const cloud = (() => { const g = new THREE.RingGeometry(1, 520, 72, 26); g.rotateX(-Math.PI / 2); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 700);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, uNz: art.u.water, uH: { value: tC }, uN: { value: CN }, uStep: { value: CS }, uO: { value: new THREE.Vector2(-HALF, -HALF) } },
      vertexShader: `uniform sampler2D uNz; uniform float uTime; varying vec3 vP; varying float vR; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vR = length(position.xz) / 520.0; float a = texture2D(uNz, w.xz / 640.0 + uTime * 0.0009).a, b = texture2D(uNz, w.xz / 210.0 - uTime * 0.0012).b; w.y += (a - 0.5) * 46.0 + (b - 0.4) * 17.0; vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `${HEAD}${HFN} uniform sampler2D uNz; varying vec3 vP; varying float vR;
float cloudH(vec2 p){ return (texture2D(uNz, p / 640.0 + uTime * 0.0009).a - 0.5) * 46.0 + (texture2D(uNz, p / 210.0 - uTime * 0.0012).b - 0.4) * 17.0 + (texture2D(uNz, p / 61.0 + uTime * 0.002).b - 0.4) * 7.0; }
void main(){ vec2 e = vec2(3.0, 0.0); float h = cloudH(vP.xz); vec3 N = normalize(vec3(h - cloudH(vP.xz + e.xy), 3.4, h - cloudH(vP.xz + e.yx)));
  float gh = hL(vP.xz - uOff.xz), d = distance(cameraPosition, vP); float a = smoothstep(0.0, 26.0, vP.y - gh) * (1.0 - smoothstep(0.72, 1.0, vR)) * smoothstep(6.0, 40.0, d);
  float nl = clamp(dot(N, uSun) * 0.7 + 0.35, 0.0, 1.0); vec3 V = normalize(vP - cameraPosition);
  vec3 c = mix(vec3(0.42, 0.52, 0.68), vec3(1.0, 0.98, 0.94) * 0.98, nl) * (0.8 + 0.25 * clamp(h / 30.0 + 0.5, 0.0, 1.0)); c += uSunC * 0.12 * pow(max(dot(V, uSun), 0.0), 6.0);
  gl_FragColor = vec4(aerial(c, vP), a * 0.985);
${TAIL}}` });
    const o = new THREE.Mesh(g, m); o.position.set(660, CLOUD_Y, 470); o.scale.set(0.72, 1, 1); o.renderOrder = 6; o.name = 'cloud-sea'; root.add(o); return o; })();

  let acc = 1; const _c = new THREE.Vector3();
  function update(dt, cam, off) { acc += dt; if (acc < 0.2) return; acc = 0; _c.copy(cam).sub(off);
    for (let k = 0; k < chunks.length; k++) { const c = chunks[k], dx = Math.max(c.x0 - _c.x, 0, _c.x - c.x0 - c.w), dz = Math.max(c.z0 - _c.z, 0, _c.z - c.z0 - c.w), dy = Math.max(0, _c.y - c.hi, c.lo - _c.y), d = Math.sqrt(dx * dx + dy * dy + dz * dz); let l = c.g.length - 1; for (let i = 0; i < c.dists.length; i++) if (d < c.dists[i] * (c.l <= i ? 1.12 : 1)) { l = i; break; } if (l !== c.l) { c.l = l; c.mesh.geometry = c.g[l]; } } }
  return { root, height, waterY, streamW, update, cloud, grids: { C, F, far, CN, CS, FN, FS, ON, OSTEP, HALF, OHALF }, slope(x, z, e = 3) { return Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e); },
    normal(x, z, o, e = 1.5) { return o.set(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize(); },
    dispose() { for (const c of chunks) c.g.forEach(g => g.dispose()); root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); matW.dispose(); matO.dispose(); matF.dispose(); cloud.material.dispose(); tC.dispose(); } };
}
export { TX, TZ, TS };
