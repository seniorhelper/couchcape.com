// CouchCape fx: laser beams, fireball cores and flares, surface marks (scorch / slime / frost / cut) and motion trails.
// Every group is one instanced or merged draw with a fixed pool. No post-processing, no per-frame allocation.
import * as THREE from 'three';
import { FIRE_GLSL } from './particles.js';

const V = THREE.Vector3, _a = new V(), _b = new V();
const PRE = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
function quadGeo(pts, max, names) { // names: { attr: itemSize }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const A = {};
  for (const n in names) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * names[n]), names[n]); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); A[n] = a; }
  g.instanceCount = 0; return [g, A];
}
const SQ = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
function add(parent, g, m, order, name) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; o.name = name; o.visible = false; o.userData.matLocked = true; o.matrixAutoUpdate = false; parent.add(o); return o; }

// ================================================================== beams
export class Beams {
  constructor(parent, shared, max = 10) {
    this.max = max; this.slots = []; const [g, A] = quadGeo([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], max, { iF: 4, iE: 4, iC: 4 }); this.g = g; this.A = A;
    const m = new THREE.ShaderMaterial({ ...PRE, uniforms: shared,
      vertexShader: `attribute vec4 iF, iE, iC; varying vec2 vQ; varying vec4 vC; varying vec3 vL; uniform float uT;
void main(){ vec3 ax = iE.xyz - iF.xyz; float L = max(length(ax), 1e-3); ax /= L; float w = iF.w; float y = mix(-w * 1.5, L + w * 1.5, position.y);
  vec3 p = iF.xyz + ax * y; vec3 toC = cameraPosition - p; float d = length(toC); vec3 sd = cross(ax, toC); sd /= max(length(sd), 1e-4); float hw = max(w * 5., d * .0045);
  p += sd * position.x * hw; vQ = vec2(position.x, y); vC = iC; vL = vec3(L, w / hw, iE.w); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: `uniform sampler2D uNoise; uniform float uT; varying vec2 vQ; varying vec4 vC; varying vec3 vL;
void main(){ float x = abs(vQ.x), y = vQ.y, s = vC.w; float w = vL.y;                                          // w = core half width as a share of the ribbon
  float ends = smoothstep(-w * .5, .06, y) * smoothstep(vL.x + .02, vL.x - .06, y);
  float n = texture2D(uNoise, vec2(y * .22 - uT * 2.6, s + vQ.x * .10)).r, n2 = texture2D(uNoise, vec2(y * .9 - uT * 5.3, s * 3.1 + vQ.x * .2)).g;
  float wob = (n - .5) * w * .7; float cx = abs(vQ.x + wob); float fl = .90 + .10 * sin(uT * 31. + s * 9.) * n2;   // texture motion, not strobing
  float core = smoothstep(w * 1.05, w * .28, cx); float sheath = smoothstep(w * 2.6, w * .5, cx) * (.55 + .7 * n2);
  float glow = pow(max(0., 1. - x), 3.2) * (.30 + .35 * n); float wisps = smoothstep(.62, .92, n2) * smoothstep(w * 4.6, w, x) * .55;
  vec3 c = vC.rgb; vec3 o = c * (glow + sheath * .95 + wisps) + mix(c, vec3(1.), .9) * core * 1.25; float a = clamp(core * .9 + sheath * .5 + glow * .35, 0., 1.);
  float k = vL.z * ends * fl; if (k * a < .003) discard; gl_FragColor = vec4(o * k, a * k * .75); }` });
    this.mesh = add(parent, g, m, 7, 'fx-beams');
  }
  get(color, width) { let s = this.slots.find(q => !q.used); if (!s) { if (this.slots.length >= this.max) return null; s = { id: this.slots.length, used: false }; this.slots.push(s); } s.used = true; s.seed = Math.random() * 7; this.g.instanceCount = this.slots.length; this.color(s, color); s.w = width; return s; }
  color(s, c) { s.r = c.r; s.g = c.g; s.b = c.b; }
  put(s, f, t, k) { const i = s.id, A = this.A; A.iF.setXYZW(i, f.x, f.y, f.z, s.w); A.iE.setXYZW(i, t.x, t.y, t.z, k); A.iC.setXYZW(i, s.r, s.g, s.b, s.seed); s.k = k; A.iF.needsUpdate = A.iE.needsUpdate = A.iC.needsUpdate = true; if (k > 0) this.mesh.visible = true; }
  off(s) { if (s.k !== 0) { this.A.iE.setW(s.id, 0); this.A.iE.needsUpdate = true; s.k = 0; } }
  flush() { let v = false; for (let i = 0; i < this.slots.length; i++) if (this.slots[i].k > 0) v = true; this.mesh.visible = v; }
}

// ================================================================== fireball cores + flares (rewritten every frame: begin, add, end)
export class Cores {
  constructor(parent, shared, max = 40) {
    this.max = max; this.n = 0; const [g, A] = quadGeo(SQ, max, { iP: 4, iC: 4, iM: 2 }); this.g = g; this.A = A;
    const m = new THREE.ShaderMaterial({ ...PRE, uniforms: shared,
      vertexShader: `attribute vec4 iP, iC; attribute vec2 iM; varying vec2 vQ; varying vec4 vC; varying vec2 vM;
void main(){ vec3 n = cameraPosition - iP.xyz; float d = length(n); n /= max(d, 1e-3); vec3 rt = normalize(cross(vec3(0., 1., 0.), n) + vec3(1e-4, 0., 0.)), up = cross(n, rt);
  vQ = position.xy * (iM.x < .5 ? 2.3 : 1.); vC = iC; vM = iM; vec3 p = iP.xyz + (rt * vQ.x + up * (vQ.y + (iM.x < .5 ? .35 : 0.))) * iP.w; p += n * min(iP.w * .5, d * .25); if (iM.x < .5) vQ.y += .35;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: `uniform sampler2D uNoise; uniform float uT; varying vec2 vQ; varying vec4 vC; varying vec2 vM;
${FIRE_GLSL}
void main(){ vec3 c = vC.rgb; float s = vC.w, r = length(vQ);
  if (vM.x < .5) {                                                                        // fireball: turbulent hot core with licking flames
    vec2 q = vQ; q.y *= q.y > 0. ? .66 : 1.12; float R = length(q); float z = sqrt(max(0., 1. - min(R, 1.) * min(R, 1.)));
    vec2 sp = q * mix(.42, .30, z); vec2 fl = vec2(s, s * .7);
    float n1 = texture2D(uNoise, sp * .62 + fl + vec2(.03 * sin(uT * .9), -uT * .42)).r; vec2 w = vec2(n1 - .5, .5 - n1) * .22;
    float n2 = texture2D(uNoise, sp * 1.35 + w + fl.yx + vec2(uT * .06, -uT * .75)).g; float n3 = texture2D(uNoise, sp * 2.7 + w * 1.6 + vec2(-uT * .11, -uT * 1.25)).a;
    float body = 1.20 - R * .96 + (n1 - .5) * 1.0 * smoothstep(.05, 1.1, R) + (n2 - .5) * .62 + (n3 - .45) * .34 * smoothstep(0., .8, R);
    float T = clamp(body * 1.05 - .12, 0., 1.1); float e = smoothstep(.10, .40, body - max(0., R - 1.55) * 1.2); T -= (1. - n3) * .22 * smoothstep(.25, .95, R);
    vec3 f = fireRamp(clamp(T, 0., 1.1), c) * e; float halo = pow(max(0., 1. - r / 2.25), 2.4) * .50;
    float k = vM.y * smoothstep(2.3, 1.9, max(abs(vQ.x), abs(vQ.y - .35))); vec4 o = vec4(f * 1.12 + c * halo, e * .62 + halo * .10) * k; if (o.a + o.r < .004) discard; gl_FragColor = o;
  } else {                                                                                // flare: hot point, soft bloom, faint rays
    if (r > 1.) discard; float a = atan(vQ.y, vQ.x) * .3183; float ray = texture2D(uNoise, vec2(a * 1.5 + s, uT * .35)).r;
    float g = pow(1. - r, 3.) * (.65 + .5 * ray), h = pow(max(0., 1. - r * 3.2), 1.5); float k = vM.y; vec3 o = c * g + mix(c, vec3(1.), .85) * h; gl_FragColor = vec4(o * k, (g * .15 + h * .6) * k); }
}` });
    this.mesh = add(parent, g, m, 8, 'fx-cores');
  }
  begin() { this.n = 0; }
  add(mode, p, size, r, g, b, seed, k) { const i = this.n; if (i >= this.max || k <= 0 || size <= 0) return; this.n++; this.A.iP.setXYZW(i, p.x, p.y, p.z, size); this.A.iC.setXYZW(i, r, g, b, seed); this.A.iM.setXY(i, mode, k); }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) this.A.iP.needsUpdate = this.A.iC.needsUpdate = this.A.iM.needsUpdate = true; }
}

// ================================================================== marks on surfaces
export const M = { SCORCH: 0, SLIME: 1, FROST: 2, CUT: 3, WET: 4 };
export class Marks {
  constructor(parent, shared, max = 96) {
    this.max = max; this.i = 0; this.count = 0; this.until = 0; const [g, A] = quadGeo(SQ, max, { iP: 4, iN: 4, iC: 4, iL: 2 }); this.g = g; this.A = A; this.t = 0;
    const m = new THREE.ShaderMaterial({ ...PRE, uniforms: shared, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader: `attribute vec4 iP, iN, iC; attribute vec2 iL; uniform float uT; uniform vec3 uFogP; varying vec2 vQ; varying vec4 vC; varying vec3 vI; varying float vFog; varying vec3 vN, vV, vR, vU;
void main(){ float a = uT - iN.w; vI = vec3(iL.y, a, iL.x); vC = iC; vQ = position.xy; if (a < 0. || a > iL.x) { gl_Position = vec4(2., 2., 2., 1.); vFog = 0.; vN = vV = vR = vU = vec3(0.); return; }
  vec3 n = iN.xyz, h = abs(n.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.); vec3 rt = normalize(cross(h, n)), up = cross(n, rt); float r = iC.w * 6.283; vec2 q = mat2(cos(r), sin(r), -sin(r), cos(r)) * position.xy;
  float grow = iL.y < .5 || iL.y > 2.5 ? 1. : (iL.y < 1.5 ? 1. - .75 * exp(-a * 9.) : 1. - .8 * exp(-a * 3.)); vec3 p = iP.xyz + (rt * q.x + up * q.y) * iP.w * grow + n * (.008 + iP.w * .004);
  vN = n; vV = cameraPosition - p; vR = rt * cos(r) + up * sin(r); vU = -rt * sin(r) + up * cos(r); vec4 mv = viewMatrix * vec4(p, 1.); vFog = uFogP.z * smoothstep(uFogP.x, uFogP.y, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uNoise; uniform vec3 uAmb, uSun, uFogC; varying vec2 vQ; varying vec4 vC; varying vec3 vI; varying float vFog; varying vec3 vN, vV, vR, vU;
${FIRE_GLSL}
void main(){ float r = length(vQ); if (r > 1.) discard; float a = vI.y, fade = 1. - smoothstep(vI.z * .75, vI.z, a), s = vC.w; vec2 o2 = vec2(s * 5.3, s * 2.7); vec4 n = texture2D(uNoise, vQ * .30 + o2), m = texture2D(uNoise, vQ * .95 + o2.yx); vec4 o; vec3 L = uAmb + uSun * .7;
  if (vI.x < .5 || (vI.x > 2.5 && vI.x < 3.5)) {                                          // char, with a rim that glows and cools
    bool cut = vI.x > 2.5; float born = cut ? 1. : smoothstep(0., .45, a); float e = 1. - r + (n.r - .5) * .75 + (m.g - .5) * .30; float ch = smoothstep(.10, cut ? .30 : .62, e); float soot = smoothstep(-.08, .55, e) * .42;
    float cool = exp(-a * (cut ? 1.5 : 1.25)); float q = cut ? smoothstep(.25, .85, e) : smoothstep(.55, .92, m.a) * smoothstep(.15, .6, e) * born * .8; float T = q * cool * 1.15; vec3 hot = fireRamp(T, vec3(1., .33, .05)) * smoothstep(.03, .3, T);
    float cr = smoothstep(.70, .9, m.a) * ch; vec3 base = mix(vec3(.030, .026, .024), vec3(.13, .12, .11), cr * .6 + n.b * .25) * L; float al = max(ch * .92, soot) * born; o = vec4(base * al * (1. - T * .5) + hot * 1.1, al); }
  else if (vI.x < 1.5) {                                                                  // slime: thick wet film with bulges and highlights
    float ang = atan(vQ.y, vQ.x) * .3183; float arm = texture2D(uNoise, vec2(ang * 1.5 + s, .3)).r; float R = .48 + arm * .55; float h = smoothstep(R, R - .34, r + (m.r - .5) * .12); vec2 gr = vec2(texture2D(uNoise, vQ * .30 + o2 + vec2(.02, 0.)).r - n.r, texture2D(uNoise, vQ * .30 + o2 + vec2(0., .02)).r - n.r) * 7. + vQ / max(r, .1) * (1. - h) * 1.1;
    vec3 N = normalize(vN + (vR * gr.x + vU * gr.y)); vec3 vv = normalize(vV); float fr = pow(1. - max(dot(N, vv), 0.), 3.); vec3 hv = normalize(vv + normalize(vec3(-.4, .8, .3))); float sp = pow(max(dot(N, hv), 0.), 60.);
    vec3 cc = vC.rgb * mix(.55, 1.15, n.g) * L; float al = smoothstep(.0, .25, h) * .93; o = vec4((cc + vC.rgb * fr * .5 + vec3(1.) * sp * .9) * al, al); }
  else if (vI.x < 2.5) {                                                                  // frost: feathered crystals
    float ang = atan(vQ.y, vQ.x); float f = texture2D(uNoise, vec2(ang * .95 + s, r * .22)).a, f2 = m.a; float e = 1. - r * 1.02 + (f - .5) * .8; float al = smoothstep(.05, .40, e) * (.62 + .36 * f2); float vein = smoothstep(.62, .86, n.a) * smoothstep(.02, .3, e), edge = smoothstep(.40, .10, e);
    vec3 cc = mix(vec3(.30, .60, .86), vec3(.86, .97, 1.), smoothstep(.30, .85, f2)) * L * 1.1; cc = mix(cc, vec3(1.06, 1.1, 1.12) * max(L, .75), vein * .8); cc *= mix(vec3(1.), vec3(.42, .70, .92), edge * .75); float tw = smoothstep(.86, .96, m.b) * .7; o = vec4((cc + tw) * al, al * .96); }   // blue ice body with white veins and a deeper rim, so it shows on snow too
  else { float e = 1. - r + (n.r - .5) * .7; float al = smoothstep(.1, .5, e) * .5; o = vec4(vec3(.05, .06, .07) * L * al, al); }
  o.rgb = mix(o.rgb, uFogC * o.a, vFog); gl_FragColor = o * fade; }` });
    this.mesh = add(parent, g, m, 2, 'fx-marks');
  }
  add(kind, p, n, size, r = 1, g = 1, b = 1, life = 45) {
    const i = this.i, A = this.A; this.i = (i + 1) % this.max; if (this.count < this.max) this.count++; this.g.instanceCount = this.count;
    let nx = n ? n.x : 0, ny = n ? n.y : 1, nz = n ? n.z : 0; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    A.iP.setXYZW(i, p.x, p.y, p.z, size); A.iN.setXYZW(i, nx, ny, nz, this.t); A.iC.setXYZW(i, r, g, b, Math.random()); A.iL.setXY(i, life, kind);
    A.iP.needsUpdate = A.iN.needsUpdate = A.iC.needsUpdate = A.iL.needsUpdate = true; this.until = Math.max(this.until, this.t + life); this.mesh.visible = true;
  }
  flush() { this.mesh.visible = this.until > this.t; }
  clear() { for (let i = 0; i < this.max; i++) this.A.iN.setW(i, -999); this.A.iN.needsUpdate = true; this.until = 0; }
}

// ================================================================== trails (camera-facing ribbons, one merged draw)
export class Trails {
  constructor(parent, max = 12, len = 22) {
    this.max = max; this.len = len; this.slots = Array.from({ length: max }, (_, id) => ({ id, used: false, on: false, k: 0, acc: 0, P: new Float32Array(len * 3), obj: null, w: 0.1, life: 0.5, r: 1, g: 1, b: 1, dirty: false }));
    const vn = max * len * 2, g = new THREE.BufferGeometry(), idx = []; const at = (n, s) => { const a = new THREE.BufferAttribute(new Float32Array(vn * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.P = at('position', 3); this.T = at('aT', 3); this.K = at('aK', 4); this.C = at('aC', 3);
    for (let i = 0; i < max; i++) for (let j = 0; j + 1 < len; j++) { const a = (i * len + j) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ ...PRE, vertexShader: `attribute vec3 aT, aC; attribute vec4 aK; varying vec3 vC, vK; void main(){ vec3 sd = cross(aT, cameraPosition - position); sd /= max(length(sd), 1e-4); vC = aC; vK = vec3(aK.x, aK.y, aK.w); gl_Position = projectionMatrix * viewMatrix * vec4(position + sd * aK.x * aK.z * (1. - aK.y * .7), 1.); }`,
      fragmentShader: `varying vec3 vC, vK; void main(){ float e = 1. - abs(vK.x), u = vK.y; float a = (1. - u) * (1. - u) * vK.z; if (a * e < .004) discard; vec3 o = vC * e * e * a + mix(vC, vec3(1.), .8) * pow(e, 7.) * pow(1. - u, 4.) * vK.z; gl_FragColor = vec4(o, e * e * a * .25); }` });
    this.mesh = add(parent, g, m, 5, 'fx-trails');
  }
  get(obj, w, life, c) { const s = this.slots.find(q => !q.used); if (!s) return null; s.used = true; s.on = true; s.obj = obj; s.w = w; s.life = life; s.r = c.r; s.g = c.g; s.b = c.b; s.k = 0; s.fresh = true; return s; }
  sync(dt) {
    let any = false; const L = this.len;
    for (let i = 0; i < this.max; i++) {
      const s = this.slots[i]; const want = s.used && s.on && s.obj ? 1 : 0; if (!want && s.k <= 0) { if (s.dirty) { s.dirty = false; for (let j = 0; j < L * 2; j++) this.K.setW(i * L * 2 + j, 0); this.K.needsUpdate = true; } continue; }
      s.k = want ? 1 : s.k - dt / Math.max(0.05, s.life); any = true; s.dirty = true; const P = s.P;
      if (s.obj) { if (s.obj.isObject3D) s.obj.getWorldPosition(_a); else if (s.obj.pos) _a.copy(s.obj.pos); else if (s.obj.isVector3) _a.copy(s.obj); }
      if (s.fresh) { s.fresh = false; for (let j = 0; j < L; j++) { P[j * 3] = _a.x; P[j * 3 + 1] = _a.y; P[j * 3 + 2] = _a.z; } }
      s.acc += dt; if (s.acc > s.life / L) { s.acc = 0; P.copyWithin(3, 0, (L - 1) * 3); } if (want) { P[0] = _a.x; P[1] = _a.y; P[2] = _a.z; }
      for (let j = 0; j < L; j++) { const o = Math.max(0, j - 1) * 3, q = Math.min(L - 1, j + 1) * 3, v = (i * L + j) * 2, u = j / (L - 1), k = Math.max(0, s.k); _b.set(P[o] - P[q], P[o + 1] - P[q + 1], P[o + 2] - P[q + 2]);
        for (let e = 0; e < 2; e++) { this.P.setXYZ(v + e, P[j * 3], P[j * 3 + 1], P[j * 3 + 2]); this.T.setXYZ(v + e, _b.x, _b.y, _b.z); this.K.setXYZW(v + e, e ? -1 : 1, u, s.w, k); this.C.setXYZ(v + e, s.r, s.g, s.b); } }
    }
    this.mesh.visible = any; if (any) this.P.needsUpdate = this.T.needsUpdate = this.K.needsUpdate = this.C.needsUpdate = true;
  }
}
