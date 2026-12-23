// High Peaks: paints and light-bakes every picture the level uses (see art.js). Runs on the developer's machine to make
// ./art, and in the game only if those pictures cannot be loaded.
import * as THREE from 'three';
import { HALF, FOREST, LAKE } from './noise.js';
import { NOISE } from './light.js';
import { HFN, TX, TZ, TS } from './terrain.js';
import { plantMat, instGeo } from './forest.js';
import { groundArrays, plantArrays, waterTex, puffTex } from './tex.js';
import { arrayTex, flatTex } from './art.js';

const LITF = `${NOISE}${HFN} uniform vec4 uRect; uniform vec3 uSun; uniform float uKind, uDet; uniform sampler2D uW; uniform highp sampler2D uSh; uniform mat4 uShM; uniform float uHasSh;
float H(vec2 p){ float h = hS(p); vec2 e = vec2(uStep, 0.0); float s = length(vec2(hL(p + e.xy) - hL(p - e.xy), hL(p + e.yx) - hL(p - e.yx))) / (2.0 * uStep); float rk = smoothstep(0.45, 1.1, s);
  float a = fb(p / (uDet * 9.0)), b = 1.0 - abs(fb(p / (uDet * 5.0) + 7.0) * 2.0 - 1.0); return h + uDet * ((a - 0.5) * (0.35 + 3.6 * rk) + b * b * 2.4 * rk); }
void main(){ vec2 p = uRect.xy + vUv * uRect.z; float e = uRect.z / 1024.0; float h = H(p);
  vec3 n = normalize(vec3(H(p - vec2(e, 0.0)) - H(p + vec2(e, 0.0)), 2.0 * e, H(p - vec2(0.0, e)) - H(p + vec2(0.0, e))));
  float sun = 1.0, t = uStep * 1.4; vec3 q = vec3(p.x, hL(p) + uStep * 0.12, p.y);
  for (int i = 0; i < 64; i++) { vec3 r = q + uSun * t; float d = r.y - hL(r.xz); sun = min(sun, 0.5 + 0.5 * d / (t * 0.02 + 0.25)); t *= 1.085; if (sun < 0.0 || r.y > 1400.0) break; }
  sun = smoothstep(0.0, 1.0, clamp(sun, 0.0, 1.0));
  float ao = 0.0; for (int k = 0; k < 10; k++) { float a = float(k) * 0.6283 + h21(p) * 0.6; vec2 d = vec2(cos(a), sin(a)); float m = 0.0; for (int i = 1; i <= 6; i++) { float l = uStep * float(i * i) * 0.75; m = max(m, (hL(p + d * l) - q.y) / length(vec2(l, hL(p + d * l) - q.y))); } ao += 1.0 - clamp(m, 0.0, 1.0); } ao /= 10.0; ao = pow(ao, 1.25);
  if (uKind > 0.5) { vec4 w = texture2D(uW, (p + ${HALF}.0) / ${HALF * 2}.0); sun = w.b; ao = w.a * mix(0.75, 1.0, ao);
    if (uHasSh > 0.5) { vec4 c = uShM * vec4(p.x, h + 0.12, p.y, 1.0); vec3 s = c.xyz / c.w * 0.5 + 0.5; float o = 0.0, wd = 0.0; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) o += step(s.z - 0.0009, texture2D(uSh, s.xy + vec2(x, y) * 0.0005).r); for (int k = 0; k < 24; k++) { float a = float(k) * 2.4, r = sqrt(float(k) / 24.0) * 0.018; wd += step(s.z - 0.0012, texture2D(uSh, s.xy + vec2(cos(a), sin(a)) * r).r); } vec2 ed = min(p - uRect.xy, uRect.xy + uRect.z - p); float ef = smoothstep(1.0, 26.0, min(ed.x, ed.y)); sun *= mix(1.0, o / 25.0, ef); ao *= mix(1.0, mix(0.55, 1.0, wd / 24.0), ef); } }
  gl_FragColor = vec4(n.xz * 0.5 + 0.5, sun, ao); }`;
const SPLF = `${NOISE}${HFN} uniform vec4 uRect; uniform sampler2D uA; uniform float uKind;
float sx(float z){ return -150.0 + 26.0 * sin(z / 31.0) + 13.0 * sin(z / 13.5 + 1.2) + (z - 144.0) * 0.10; }
void main(){ vec2 p = uRect.xy + vUv * uRect.z; vec4 a = texture2D(uA, vUv); vec2 nx = a.xy * 2.0 - 1.0; float ny = sqrt(max(0.0, 1.0 - dot(nx, nx))), h = hS(p), l = uStep * 3.0;
  float cv = (hL(p + vec2(l, 0.0)) + hL(p - vec2(l, 0.0)) + hL(p + vec2(0.0, l)) + hL(p - vec2(0.0, l))) * 0.25 - h, n = fb(p / 70.0), n2 = fb(p / 19.0 + 4.0);
  float line = 160.0 + (n - 0.5) * 80.0 + (n2 - 0.5) * 36.0 + a.b * 22.0;
  float snow = smoothstep(-26.0, 30.0, h - line + clamp(cv * (44.0 / uStep), -30.0, 60.0)) * smoothstep(0.44, 0.68, ny + (n2 - 0.5) * 0.16);
  float dl = distance(p, vec2(${LAKE.x}.0, ${LAKE.z}.0)); snow = max(snow, (1.0 - smoothstep(${LAKE.r}.0, ${LAKE.r + 46}.0, dl + (n2 - 0.5) * 50.0)) * smoothstep(0.55, 0.75, ny));
  vec2 A = vec2(-250.0, -560.0), B = vec2(-110.0, -300.0); float t = clamp(dot(p - A, B - A) / dot(B - A, B - A), 0.0, 1.0), da = distance(p, mix(A, B, t)); snow = max(snow, (1.0 - smoothstep(52.0, 88.0, da + (n2 - 0.5) * 46.0)) * smoothstep(0.42, 0.62, ny));
  float fd = distance(p, vec2(${FOREST.x}.0, ${FOREST.z}.0)) + (n2 - 0.5) * 34.0, lit = 1.0 - smoothstep(${FOREST.r - 6}.0, ${FOREST.r + 14}.0, fd);
  float ds = abs(p.x - sx(p.y)), on = step(-170.0, p.y) * step(p.y, 400.0); float gr = (1.0 - smoothstep(1.6, 4.2, ds + (n2 - 0.5) * 3.0)) * on;
  gr = max(gr, smoothstep(0.4, 1.3, cv * (4.0 / uStep)) * smoothstep(0.9, 0.7, ny) * smoothstep(0.5, 0.62, n2) * 0.9);
  float turf = smoothstep(0.62, 0.8, ny + (n2 - 0.5) * 0.2) * (1.0 - smoothstep(170.0, 235.0, h + (n - 0.5) * 60.0));
  gl_FragColor = vec4(gr, lit, snow, turf); }`;
const QV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** Fills `art` with freshly made textures. Returns raw RGBA bytes per picture when `raw` is set. */
export function generate(R, U, art, land, forest, raw = false) {
  const out = {}, G = groundArrays(), P = plantArrays(), W = waterTex(), Q = puffTex(), off = U.uOff.value; Object.assign(out, { groundA: G.alb, groundN: G.nrm, plantA: P.alb, plantN: P.nrm, water: W, puff: Q });
  art.set('groundA', arrayTex(G.alb, 6, true)); art.set('groundN', arrayTex(G.nrm, 6, false)); art.set('plantA', arrayTex(P.alb, 8, true)); art.set('plantN', arrayTex(P.nrm, 3, false)); art.set('water', flatTex(W, 256, 256, true)); art.set('puff', flatTex(Q, 256, 256, false));
  const prevT = R.getRenderTarget(), xr = R.xr.enabled, auto = R.autoClear, cc = new THREE.Color(), ca = R.getClearAlpha(); R.getClearColor(cc); R.xr.enabled = false; R.autoClear = true;
  const g = land.grids, ft = (d, n) => { const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; return t; }, tC = ft(g.C, g.CN), tF = ft(g.F, g.FN), tO = ft(g.far, g.ON);
  const rt = (n, m = n, o = {}) => new THREE.WebGLRenderTarget(n, m, { depthBuffer: false, ...o }), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); qs.add(quad); quad.frustumCulled = false;
  const pass = (t, frag, uni) => { const m = new THREE.ShaderMaterial({ vertexShader: QV, fragmentShader: `precision highp float; varying vec2 vUv;\n${frag}`, uniforms: uni, depthTest: false, depthWrite: false }); quad.material = m; R.setRenderTarget(t); R.render(qs, qc); m.dispose(); };
  const keep = (k, t, w, h) => { const d = new Uint8Array(w * h * 4); R.readRenderTargetPixels(t, 0, 0, w, h, d); out[k] = d; art.set(k, flatTex(d, w, h, false)); t.dispose(); };
  const mk = (ka, kb, r, H, n, st, o, kind, det, ex = {}) => { const a = rt(1024), sb = kind === 2 ? 512 : 1024, b = rt(sb), com = { uH: { value: H }, uN: { value: n }, uStep: { value: st }, uO: { value: new THREE.Vector2(...o) }, uRect: { value: new THREE.Vector4(...r, 0) } };
    pass(a, LITF, { ...com, uSun: U.uSun, uKind: { value: kind === 1 ? 1 : 0 }, uDet: { value: det }, uW: art.u.wA, uSh: { value: ex.sh || null }, uShM: { value: ex.m || new THREE.Matrix4() }, uHasSh: { value: ex.sh ? 1 : 0 } }); keep(ka, a, 1024, 1024);
    pass(b, SPLF, { ...com, uA: art.u[ka], uKind: { value: kind } }); keep(kb, b, sb, sb); };
  mk('wA', 'wB', [-HALF, -HALF, HALF * 2], tC, g.CN, g.CS, [-HALF, -HALF], 0, 1.0); mk('oA', 'oB', [-g.OHALF, -g.OHALF, g.OHALF * 2], tO, g.ON, g.OSTEP, [-g.OHALF, -g.OHALF], 2, 9.0);
  { // canopy shadow: every tree near the forest drawn once from the sun
    const sc = new THREE.Scene(), hold = new THREE.Group(), bm = plantMat(U, art, { bake: true }), cx = FOREST.x + off.x, cz = FOREST.z + off.z, cam = new THREE.OrthographicCamera(-172, 172, 172, -172, 1, 900); hold.position.copy(off); sc.add(hold); cam.position.set(cx, 70, cz).addScaledVector(U.uSun.value, 450); cam.lookAt(cx, 70, cz); cam.updateMatrixWorld();
    const gs = forest.g0.map((q0, k) => { const l = forest.trees.filter(t => t.k === k && Math.hypot(t.x - FOREST.x, t.z - FOREST.z) < 250), q = instGeo(q0, Math.max(1, l.length)); l.forEach((t, i) => { q.attributes.iA.array.set([t.x, t.y, t.z, t.s], i * 4); q.attributes.iB.array.set([t.yaw, t.tint, t.lx, t.lz], i * 4); }); q.instanceCount = l.length; const o = new THREE.Mesh(q, bm); o.frustumCulled = false; hold.add(o); return q; });
    const t = rt(4096, 4096, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); t.depthTexture = new THREE.DepthTexture(4096, 4096, THREE.UnsignedIntType); hold.position.set(0, 0, 0); R.setRenderTarget(t); R.setClearColor(0, 0); R.render(sc, cam);
    mk('fA', 'fB', [TX, TZ, TS], tF, g.FN, g.FS, [TX, TZ], 1, 0.22, { sh: t.depthTexture, m: new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(new THREE.Matrix4().makeTranslation(off.x, off.y, off.z)) }); t.depthTexture.dispose(); t.dispose(); gs.forEach(x => x.dispose()); bm.dispose(); }
  { // tree impostors: 4 trees x 4 sides, unlit colour (square-root coded) with baked bough shading; drawn at 2x and averaged
    const sc = new THREE.Scene(), bm = plantMat(U, art, { bake: true, inst: false }), cam = new THREE.OrthographicCamera(-1, 1, 1, 0, -60, 60), sv = off.clone(), K2 = 4, w0 = 1024 * K2, h0 = 512 * K2; off.set(0, 0, 0); const acc = new Uint8Array(1024 * 2048 * 4), buf = new Uint8Array(w0 * h0 * 4), a = rt(w0, h0, { depthBuffer: true }); R.setClearColor(new THREE.Color(0.2, 0.26, 0.13), 0);
    forest.KINDS.forEach((K, k) => { const o = new THREE.Mesh(forest.g0[k], bm); o.frustumCulled = false; sc.add(o); const w = forest.TWm[k] / 2; cam.left = -w; cam.right = w; cam.bottom = -0.3; cam.top = K.H * 1.03; cam.updateProjectionMatrix(); a.scissorTest = true; for (let i = 0; i < 4; i++) { const t = i / 4 * Math.PI * 2; cam.position.set(Math.sin(t), 0, Math.cos(t)); cam.lookAt(0, 0, 0); a.viewport.set(i * 256 * K2, 0, 256 * K2, h0); a.scissor.set(i * 256 * K2, 0, 256 * K2, h0); R.setRenderTarget(a); R.render(sc, cam); } sc.remove(o); R.readRenderTargetPixels(a, 0, 0, w0, h0, buf);
      for (let y = 0; y < 512; y++) for (let x = 0; x < 1024; x++) { let r = 0, g2 = 0, b = 0, n = 0; for (let v = 0; v < K2; v++) for (let u = 0; u < K2; u++) { const q = ((y * K2 + v) * w0 + x * K2 + u) * 4; if (buf[q + 3] > 127) { r += buf[q]; g2 += buf[q + 1]; b += buf[q + 2]; n++; } } const e = ((k * 512 + y) * 1024 + x) * 4; if (n) { acc[e] = r / n; acc[e + 1] = g2 / n; acc[e + 2] = b / n; acc[e + 3] = n / (K2 * K2) * 255; } else { acc[e] = 62; acc[e + 1] = 72; acc[e + 2] = 42; } } });
    off.copy(sv); a.dispose(); bm.dispose(); out.atlas = acc; art.set('atlas', flatTex(acc, 1024, 2048, false)); }
  [tC, tF, tO].forEach(t => t.dispose()); quad.geometry.dispose(); R.setRenderTarget(prevT); R.xr.enabled = xr; R.autoClear = auto; R.setClearColor(cc, ca); art.ready = true; return raw ? out : null;
}
