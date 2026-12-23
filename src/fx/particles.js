// CouchCape fx: particle core.
//  - One flipbook atlas (8 x 8 frames) painted once on the graphics chip at load: rows 0-3 rolling fireball, rows 4-5
//    flame tongue, rows 6-7 smoke puff. R = density, G = heat (smoke: how deep the fold is), BA = surface slope, so every puff is
//    lit from where the sun really is in this world. Original art, nothing downloaded.
//  - Particles are written ONCE into one interleaved buffer when born, then move entirely in the vertex shader
//    (drag, gravity / lift, turbulence), so a live burst costs no script time per frame. Idea from the owner's Recliner
//    Command fire.js, rewritten with flipbooks, soft ground fade, near fade, scene light and fog.
//  - Premultiplied alpha: glowing fire (adds light) and dark smoke (covers) share one material.
//  - Two pools = two draws: soft (smoke, dust, mist) then hot (fire, sparks, glows, rings).
import * as THREE from 'three';
import { noiseTexture } from '../gfx/noise.js';

export const K = { FIREBALL: 0, SMOKE: 1, FLAME: 2, SPARK: 3, GLOW: 4, RING: 5, RINGFLAT: 6, DROP: 7, SHARD: 8 };
const STRIDE = 16;

export { noiseTexture };

// ------------------------------------------------------------------ flipbook bake
const BAKE_FS = `precision highp float; uniform float uSize;
uniform sampler2D uN;
// all noise comes from the shared tiling texture (sliced along z), so this shader compiles and runs fast everywhere
vec4 nz(vec3 p){ float i = floor(p.z), f = p.z - i; f = f * f * (3. - 2. * f); vec2 o = vec2(.37, .71); return mix(textureLod(uN, p.xy * .25 + o * i, 0.), textureLod(uN, p.xy * .25 + o * (i + 1.), 0.), f); }
float fbm(vec3 p){ return .5 + (nz(p).r - .5) * .78; }
float billow(vec3 p){ return clamp((1. - nz(p * .5).a) * 1.05 - .08, 0., 1.); }
// a cauliflower ball: returns density before the edge step; crust = depth of the folds
float ball(vec2 p, float t, float seed, float grow, out float fold){
  float r = length(p), z = sqrt(max(0., 1.1 - r * r)); vec3 q = vec3(p, z) * 1.55 + vec3(seed, seed * .37, seed * 1.7);
  q -= vec3(p, z) * t * .55; q.y -= t * .9;                                       // the cloud boils outward and rolls up
  vec3 w = (nz(q * 1.2 + 3.1).rgb - .5) * .78;
  float b = billow(q * 1.35 + w * 1.5) * .74 + billow(q * 3.3 + w * 2.2 + 5.) * .26; fold = b;
  float R = mix(.42, .74, 1. - exp(-t * grow)); return (R - r) * 2.6 + (.42 - b) * 1.35 * (.45 + .55 * r) + .35;
}
void main(){
  vec2 px = gl_FragCoord.xy / uSize * 8.; vec2 cell = floor(px); vec2 p = (fract(px) * 2. - 1.) * 1.06; float f = cell.y * 8. + cell.x;
  float rim = 1. - smoothstep(.80, .98, length(p)); float D = 0., H = 0.; vec2 N = vec2(0.), ex = vec2(.05, 0.); float fo, fx, fy, fo2;
  if (f < 32.) {                                                                   // rolling fireball
    float t = f / 31.; float d = ball(p, t, 4.2, 5., fo); fo2 = ball(p + ex, t, 4.2, 5., fx) + ball(p + ex.yx, t, 4.2, 5., fy);
    float er = fbm(vec3(p * 2.6, t * 1.4 + 20.)); D = smoothstep(0., .42, d - smoothstep(.45, 1., t) * er * 1.5);
    float core = 1. - length(p) * .75;
    H = clamp(1.04 - t * .80 + (core - .5) * .62 - pow(fo, .85) * (.95 + .55 * t) + (fbm(vec3(p * 5., t + 60.)) - .5) * .35, 0., 1.);  // hot cracks in a cooling crust
    N = p * .8 + (vec2(fx, fy) - fo) / ex.x * .26;
  } else if (f < 48.) {                                                            // flame tongue, base at the bottom
    float t = (f - 32.) / 15.; float y = p.y * .5 + .5;
    vec3 q = vec3(p.x * 1.5, y * 1.5 - t * 2.4, t * .8 + 31.);
    float w1 = fbm(q * 1.35) - .5, w2 = fbm(q * 2.9 + 9.) - .5;
    float x = p.x + w1 * 1.7 * y * (0.35 + y) + w2 * .7 * y;
    float top = mix(.72, 1.04, smoothstep(0., .3, t)), wd = 1.05 * pow(max(0., 1. - y / top), .85) * smoothstep(-.02, .30, y + .02) * (.75 + .25 * smoothstep(0., .2, t));
    float body = 1. - abs(x) / max(wd, .001); float n = fbm(q * vec3(2.6, 1.7, 1.) + w1 * 1.6);
    float cut = smoothstep(.35, 1., t); body -= cut * (1.5 - y * 1.1) * .72 + (n - .42) * (1.0 + 1.6 * y);
    D = smoothstep(0., .75, body) * smoothstep(1., .48, y) * smoothstep(0., .22, y + .02);
    H = clamp(body * (1.0 - y * .62) * (1.0 - .5 * t) + .1, 0., 1.) * D;
  } else {                                                                         // smoke puff
    float t = (f - 48.) / 15.; float d = ball(p, .35 + t * .8, 11.7, 9., fo); fo2 = ball(p + ex, .35 + t * .8, 11.7, 9., fx) + ball(p + ex.yx, .35 + t * .8, 11.7, 9., fy);
    float er = fbm(vec3(p * 2.2, t * 1.1 + 40.)); D = smoothstep(-.02, .72, d - t * er * 1.15);
    H = clamp(fo * 1.15, 0., 1.); N = p * .85 + (vec2(fx, fy) - fo) / ex.x * .30;
  }
  D *= rim; H *= rim; N /= max(1., length(N)); gl_FragColor = vec4(D, H, N * smoothstep(0., .15, D) * .5 + .5);
}`;
export function bakeFlipbook(renderer, size = 2048) {
  const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uSize: { value: size }, uN: { value: noiseTexture() } }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: BAKE_FS });
  const sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), cam = new THREE.Camera(); q.frustumCulled = false; sc.add(q);
  const xr = renderer.xr.enabled, prev = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.xr.enabled = false; renderer.autoClear = false;
  try {
    rt.scissorTest = true;                                                         // one row at a time, so no single long draw
    for (let i = 0; i < 8; i++) { rt.scissor.set(0, i * size / 8, size, size / 8); renderer.setRenderTarget(rt); renderer.render(sc, cam); }
  } finally { rt.scissorTest = false; renderer.setRenderTarget(prev); renderer.xr.enabled = xr; renderer.autoClear = ac; }
  mat.dispose(); q.geometry.dispose();
  return rt.texture;
}

// ------------------------------------------------------------------ material
export const FIRE_GLSL = `
vec3 fireRamp(float T, vec3 c){                                                     // dark ember -> flame colour -> yellow -> near white
  vec3 k = max(c, vec3(.004)); vec3 o = mix(k * k * .22, k, smoothstep(.04, .42, T));
  o = mix(o, pow(k, vec3(.46)), smoothstep(.38, .82, T)); return mix(o, mix(pow(k, vec3(.12)), vec3(1.), .5), smoothstep(.80, 1.05, T)); }`;
const VS = `attribute vec4 iA, iB, iC, iD; uniform float uT; uniform vec3 uFogP, uSunD;
varying vec3 vS; varying vec2 vUp; varying vec2 vQ; varying vec4 vC; varying vec4 vP; varying vec4 vF; varying float vFog;
void main(){
  float a = uT - iA.w, life = iC.x; vQ = position.xy; vFog = 0.; vS = vec3(0., 0., 1.); vUp = vec2(0., 1.);
  if (a < 0. || a > life) { gl_Position = vec4(2., 2., 2., 1.); vC = vP = vF = vec4(0.); return; }
  float u = a / life, kind = floor(iC.w), seed = fract(iC.w), d = max(.02, iB.w), e = exp(-d * a);
  vec3 p = iA.xyz + iB.xyz * (1. - e) / d; float ay = iD.y; p.y += ay * (a / d - (1. - e) / (d * d));      // drag + lift / gravity
  vec3 vel = iB.xyz * e; vel.y += ay * (1. - e) / d;
  float s = mix(iC.y, iC.z, 1. - (1. - u) * (1. - u));
  float turb = kind < 2.5 ? (kind > 1.5 ? .10 : .16) * s : (kind < 3.5 && ay > 0. ? .22 : 0.);
  p += turb * vec3(sin(a * 2.3 + seed * 43.), .5 * sin(a * 1.7 + seed * 91.), cos(a * 2.0 + seed * 67.)) * min(1., a * 2.);
  vec3 toC = cameraPosition - p; float dist = length(toC); vec3 n = toC / max(dist, 1e-3);
  vec3 rt = normalize(cross(vec3(0., 1., 0.), n) + vec3(1e-4, 0., 0.)), up = cross(n, rt); vec2 q = position.xy; vec3 w = p;
  if (kind > 1.5 && kind < 2.5) {                                                   // flame: long axis follows its travel
    vec3 ax = normalize(vel + vec3(0., .35, 0.) * length(vel) + vec3(0., .001, 0.)); vec3 sd = normalize(cross(ax, n) + rt * .02);
    float fs = length(cross(ax, n)); q.x *= seed > .5 ? 1. : -1.;
    vec3 upx = normalize(mix(up, ax, smoothstep(.15, .5, fs)));
    w += (sd * position.x * .92 + upx * (position.y + .55) * mix(1., 1.35, fs)) * s; vQ.x = q.x;
  } else if (kind > 2.5 && kind < 3.5 || kind > 6.5) {                              // spark, drop, shard: streak along travel
    float sp = length(vel); vec3 ax = sp > 1e-3 ? vel / sp : up; vec3 sd = normalize(cross(ax, n) + rt * 1e-3); float mn = dist * .0011;
    float wd = max(s, mn), ln = kind > 7.5 ? s * 2.2 : wd + min(sp * .028, s * 22.); w += sd * position.x * wd + ax * position.y * ln;
  } else if (kind > 5.5 && kind < 6.5) { w += vec3(position.x, 0., position.y) * s; }
  else { float r = kind > 1.5 ? 0. : (kind < .5 ? (seed - .5) * 5. : (seed - .5) * .9) + (seed * 17. - floor(seed * 17.) - .5) * a * (kind < .5 ? .5 : .16); float c = cos(r), sn = sin(r);
    q = vec2(c * q.x - sn * q.y, sn * q.x + c * q.y); w += (rt * q.x + up * q.y) * s; float mx = seed > .5 ? -1. : 1.; vQ.x *= mx;
    vec2 l = vec2(dot(rt, uSunD), dot(up, uSunD)); vS = vec3((c * l.x + sn * l.y) * mx, c * l.y - sn * l.x, dot(n, uSunD)); vUp = vec2(sn * mx, c); }   // sun and sky direction as the sprite sees them
  float near = kind < 5. ? smoothstep(.10 + s * .22, .22 + s * 1.05, dist) : 1.;     // never a wall of smoke in the face
  if (near < .012) { gl_Position = vec4(2., 2., 2., 1.); vC = vP = vF = vec4(0.); return; }                   // too close to show: do not pay for it
  float g = iD.z < -9e5 ? 1. : smoothstep(0., max(.03, s * .42), w.y - iD.z);        // soft where it meets the ground
  vec3 pc = vec3(floor(iD.x / 65536.), floor(mod(iD.x, 65536.) / 256.), mod(iD.x, 256.)) / 255.;
  vC = vec4(pc, iD.w); vP = vec4(kind, u, seed, near * g);
  float fr; if (kind < .5) { fr = pow(u, .8) * 31.; vF.x = 0.; } else if (kind < 1.5) { fr = u * 15.; vF.x = 48.; } else { fr = u * 15.; vF.x = 32.; }
  vF.y = vF.x + floor(fr); vF.z = vF.x + min(floor(fr) + 1., kind < .5 ? 31. : 15.); vF.w = fract(fr);
  vec4 mv = viewMatrix * vec4(w, 1.); vFog = uFogP.z * smoothstep(uFogP.x, uFogP.y, -mv.z); gl_Position = projectionMatrix * mv;
}`;
const FS = `uniform sampler2D uAtlas, uNoise; uniform vec3 uAmb, uSun, uFogC; varying vec3 vS; varying vec2 vUp; varying vec2 vQ; varying vec4 vC; varying vec4 vP; varying vec4 vF; varying float vFog;
${FIRE_GLSL}
vec2 cellUv(float f, vec2 q){ return (vec2(mod(f, 8.), floor(f / 8.)) + clamp(q * .5 + .5, .012, .988)) / 8.; }
void main(){
  float k = vP.x, u = vP.y, r = length(vQ); vec3 c = vC.rgb; vec4 o;
  if (k < 2.5) {
    if (r > 1.15) discard; vec4 t = mix(texture2D(uAtlas, cellUv(vF.y, vQ)), texture2D(uAtlas, cellUv(vF.z, vQ)), vF.w);
    vec2 nn = t.ba * 2. - 1.; float nz = sqrt(max(0., 1. - dot(nn, nn))), dl = dot(nn, vS.xy) + nz * vS.z, up = dot(nn, vUp);
    float back = max(0., -vS.z) * (1. - smoothstep(.15, .85, t.r));                  // low sun behind thin smoke makes its edge glow
    vec3 lit = uAmb * (.52 + .62 * up) + uSun * (1.7 * smoothstep(-.15, 1., dl) + 1.1 * back); lit += (uAmb * .3 + uSun * .22) * c.g * c.b * (1. - .5 * dl);
    if (k < .5) { float hh = clamp(t.g / max(.35, smoothstep(0., .25, t.r)), 0., 1.) * (1. - .35 * smoothstep(.1, .6, u)); float e = smoothstep(.03, .42, hh); vec3 f = fireRamp(hh * .98, c) * e * (1.05 - .15 * u); float fd = 1. - smoothstep(.72, 1., u);
      float a = t.r * fd; vec3 sm = vec3(.115, .10, .09) * lit * 1.3; float sa = (.62 + .15 * u) * vC.a; o = vec4((sm * sa * (1. - e) + f) * a, a * mix(sa, .74, e)); }
    else if (k < 1.5) { float a = t.r * smoothstep(0., .1, u) * (1. - smoothstep(.45, 1., u)) * min(1., vC.a > 1. ? vC.a - 1. : vC.a); lit *= 1.12 - .62 * t.g; vec3 hot = vC.a > 1. ? vec3(1., .36, .07) * smoothstep(.30, .02, u) * smoothstep(.30, .75, t.g + .25 * (.5 - .5 * up)) * 1.1 : vec3(0.); o = vec4((c * lit + hot) * a, a); }
    else { float T = t.g * (1. - u * .25); float a = t.r * smoothstep(0., .07, u); vec3 f = fireRamp(T * 1.15, c) * smoothstep(.01, .22, T); o = vec4(f * a * vC.a, a * .52 * smoothstep(.0, .3, T)); }
  } else if (k < 3.5) { float x = abs(vQ.x), y = abs(vQ.y); float g = pow(max(0., 1. - x), 2.) * pow(max(0., 1. - y), .8); float hot = (1. - u) ;
    float tw = .75 + .25 * sin(vP.z * 90. + u * 40.); o = vec4((mix(c * c, c, hot) * g * 1.6 + vec3(1., .93, .78) * pow(g, 3.) * 1.3 * hot) * (1. - u * u) * tw * vC.a, 0.); o.a = min(1., g * 1.1) * .55 * (1. - u * u) * vC.a; }
  else if (k < 4.5) { if (r > 1.) discard; float g = pow(1. - r, 2.2) * smoothstep(0., .12, u) * (1. - u) * (1. - u); o = vec4((c * g + (vec3(1.) - c) * g * g * .6) * vC.a, g * .62 * min(1., vC.a)); }
  else if (k < 6.5) { if (r > 1.) discard; float w = mix(.10, .035, u); float q = (r - .86) / w; float n = texture2D(uNoise, vec2(atan(vQ.y, vQ.x) * .3183 * 1.5, vP.z + r * .2)).r;
    float g = (exp(-q * q) + .14 * smoothstep(.2, .86, r) * step(r, .86)) * (1. - u) * (1. - u) * (.3 + n * 1.1); o = vec4(c * g * vC.a, g * .10); }
  else if (k < 7.5) { float g = max(0., 1. - r); g = smoothstep(0., .5, g) * (1. - u * u) * vC.a; vec3 l = c * (uAmb + uSun * .8) + vec3(.22) * smoothstep(.12, .0, length(vQ - vec2(.25, .3)) - .12); o = vec4(l * g, g * .75); }
  else { float x = abs(vQ.x) + abs(vQ.y); if (x > 1.) discard; float g = (1. - smoothstep(.75, 1., x)) * (1. - smoothstep(.6, 1., u)); float gl = .6 + .7 * step(0., vQ.x * sin(vP.z * 60. + u * 25.)); o = vec4(c * (uAmb + uSun * .7) * gl * g, g * .8) * vC.a; }
  o *= vP.w; bool soft = k > .5 && k < 1.5 || k > 6.5; o.rgb = soft ? mix(o.rgb, uFogC * o.a, vFog) : o.rgb * (1. - vFog * .85); if (o.a + o.r + o.g + o.b < .004) discard; gl_FragColor = o;
}`;

export function makeShared(renderer, size) {
  return { uT: { value: 0 }, uAtlas: { value: bakeFlipbook(renderer, size) }, uNoise: { value: noiseTexture() }, uAmb: { value: new THREE.Vector3(0.6, 0.62, 0.68) }, uSun: { value: new THREE.Vector3(0.55, 0.5, 0.42) }, uSunD: { value: new THREE.Vector3(-0.4, 0.7, 0.5).normalize() }, uFogC: { value: new THREE.Vector3(0.7, 0.8, 0.9) }, uFogP: { value: new THREE.Vector3(1e6, 2e6, 0) } };
}
const _oct = (() => { const p = [], k = Math.tan(Math.PI / 8); for (const [x, y] of [[-k, -1], [k, -1], [1, -k], [1, k], [k, 1], [-k, 1], [-1, k], [-1, -k]]) p.push(x, y, 0); return { p, i: [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7] }; })();

export class Pool {
  constructor(parent, shared, max, order, name) {
    this.max = max; this.i = 0; this.t = 0; this.last = -1; const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(_oct.p, 3)); g.setIndex(_oct.i);
    this.arr = new Float32Array(max * STRIDE); this.buf = new THREE.InstancedInterleavedBuffer(this.arr, STRIDE, 1); this.buf.setUsage(THREE.DynamicDrawUsage);
    ['iA', 'iB', 'iC', 'iD'].forEach((n, k) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, k * 4)));
    for (let i = 0; i < max; i++) { this.arr[i * STRIDE + 3] = -99; this.arr[i * STRIDE + 8] = 0.01; }
    g.instanceCount = max; this.range = { start: 0, count: 0 }; this.lo = 1e9; this.hi = -1; this.until = -1;
    this.cam = null; this.cap = 1e9; this.load = 0; this.skipped = 0; this.bk = new Float32Array(64); this.bt = 0; // see add(): overdraw budget
    this.mat = new THREE.ShaderMaterial({ uniforms: shared, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.name = name; this.mesh.visible = false; this.mesh.userData.matLocked = true; this.mesh.matrixAutoUpdate = false; parent.add(this.mesh);
  }
  /** Write one particle. ay = vertical acceleration (+ lifts, - falls), ground = world height it fades into (or -1e6), a = strength (smoke: 1 + strength
   *  makes it glow from inside while young). An estimate of the screen area all live particles cover is kept, in full screens of
   *  overdraw; once it nears `cap` new large sprites are thinned out, so a pile-up of blasts can never stall a headset. */
  add(kind, x, y, z, vx, vy, vz, life, s0, s1, drag, ay, rgb, a = 1, ground = -1e6, delay = 0) {
    if (this.cam) { const c = this.cam, m = (1 - Math.exp(-drag * life * 0.5)) / Math.max(0.02, drag), dx = x + vx * m - c.x, dy = y + vy * m - c.y, dz = z + vz * m - c.z, r = s1 > s0 ? s1 : s0, cov = Math.min(1, 0.5 * r * r / (dx * dx + dy * dy + dz * dz + 0.01));
      if (cov > 0.004) { if (this.load > this.cap * 0.6 && Math.random() < (this.load - this.cap * 0.6) / (this.cap * 0.4)) { this.skipped++; return; } this.load += cov; this.bk[(this.bt + Math.min(63, 1 + Math.ceil((life + delay) * 8))) & 63] += cov; } }
    const i = this.i, o = i * STRIDE, A = this.arr; this.i = i + 1 === this.max ? 0 : i + 1; const b = this.t + delay;
    A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = b; A[o + 4] = vx; A[o + 5] = vy; A[o + 6] = vz; A[o + 7] = drag;
    A[o + 8] = life; A[o + 9] = s0; A[o + 10] = s1; A[o + 11] = kind + 0.02 + Math.random() * 0.96; A[o + 12] = rgb; A[o + 13] = ay; A[o + 14] = ground; A[o + 15] = a;
    if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i; if (b + life > this.until) this.until = b + life;
  }
  flush() { // safe to call more than once a frame; allocation-free
    const n = Math.floor(this.t * 8); let g = 0; while (this.bt < n) { if (++g > 64) { this.bk.fill(0); this.load = 0; this.bt = n; break; } this.bt++; const k = this.bt & 63; this.load = Math.max(0, this.load - this.bk[k]); this.bk[k] = 0; }
    this.mesh.visible = this.until > this.t; if (this.hi < 0) return; const R = this.buf.updateRanges, r = this.range; let lo = this.lo * STRIDE, hi = (this.hi + 1) * STRIDE;
    if (R.length) { lo = Math.min(lo, r.start); hi = Math.max(hi, r.start + r.count); } else R.push(r);
    r.start = lo; r.count = hi - lo; this.buf.needsUpdate = true; this.lo = 1e9; this.hi = -1;
  }
  clear() { for (let i = 0; i < this.max; i++) this.arr[i * STRIDE + 3] = -99; this.lo = 0; this.hi = this.max - 1; this.until = -1; this.load = 0; this.bk.fill(0); }
}
const _c = new THREE.Color();
/** Any colour -> one packed display-space number for Pool.add. */
export function pack(c) { if (typeof c === 'number') return c & 0xffffff; _c.set(c); return _c.getHex(); }
