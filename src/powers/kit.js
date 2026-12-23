// CouchCape powers: shared kit. Aiming, target search, safe hits, sound hooks, and a small set of pooled visuals that are
// used on their own when the fx system is missing and as light extra juice when it is there. Nothing here allocates per frame.
// Slime look and continuous beam idea adapted from the owner's game Attack of the AI (fx2.js); throw rules from Lap Planet (pickup.js).
import * as THREE from 'three';
import { FlashGuard } from '../photosafe.js';

const V3 = THREE.Vector3;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const ease = k => k * k * (3 - 2 * k);
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _s = new V3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _col = new THREE.Color();
const UP = new V3(0, 1, 0), Z = new V3(0, 0, 1);

const VERT = 'varying vec2 vUv; void main(){ vUv = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const TAIL = '\n#include <colorspace_fragment>\n}';
// uK overall strength, uP progress 0..1 (arc), uT time, uC colour
const FRAG = {
  target: `void main(){ float r = length(vUv), a = atan(vUv.y, vUv.x); float ring = smoothstep(.05, .0, abs(r - .84)); float seg = .35 + .65 * smoothstep(.1, .5, abs(sin(a * 2. + uT * .5)));
    float rim = smoothstep(.55, .84, r) * smoothstep(1., .84, r) * .28; float k = (ring * seg + rim) * uK; if (k < .01) discard; gl_FragColor = vec4(mix(uC, vec3(1.), ring * .35), k);` + TAIL,
  dial: `void main(){ float r = length(vUv), a = fract(atan(vUv.x, vUv.y) / 6.28318 + 1.); float ring = smoothstep(.09, .04, abs(r - .84)); float on = step(a, uP); float k = ring * mix(.22, 1., on) * uK;
    if (k < .01) discard; gl_FragColor = vec4(mix(uC, vec3(1.), .3 * on), k);` + TAIL,
  glow: `void main(){ float r = length(vUv); float g = max(0., 1. - r); float k = (pow(g, 2.4) * .8 + pow(g, 9.)) * uK; if (k < .004) discard; gl_FragColor = vec4(mix(uC, vec3(1.), pow(g, 7.) * .8), k);` + TAIL,
  shock: `void main(){ float r = length(vUv); float w = mix(.30, .06, uP); float k = smoothstep(uP - w, uP - .01, r) * smoothstep(uP + .025, uP, r) * (1. - uP * uP) * uK; float a = atan(vUv.y, vUv.x);
    k *= .75 + .25 * sin(a * 23. + r * 40.); if (k < .01) discard; gl_FragColor = vec4(mix(uC, vec3(1.), k * .5), k);` + TAIL
};
const HEAD = 'uniform float uK, uP, uT; uniform vec3 uC; varying vec2 vUv;\n';
const quad = new THREE.PlaneGeometry(1, 1);
export function card(kind, o = {}) {
  const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: o.depthTest !== false, side: THREE.DoubleSide, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uK: { value: 1 }, uP: { value: 0 }, uT: { value: 0 }, uC: { value: new THREE.Color(0xffffff) } }, vertexShader: VERT, fragmentShader: HEAD + FRAG[kind] }));
  m.visible = false; m.renderOrder = o.order ?? 12; return m;
}

// energy (0), slime (1), ice (2), rubber (3): one shader, one draw call per ball
function orbMaterial() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { uC: { value: new THREE.Color() }, uT: { value: 0 }, uA: { value: 1 }, uM: { value: 0 } },
    vertexShader: `uniform float uT, uM; varying vec3 vN, vV, vP;
      void main(){ vec3 p = position; float w = sin(p.x * 4. + uT * 3.) * sin(p.y * 5. - uT * 2.4) * sin(p.z * 4.5 + uT * 2.1); float amp = uM < .5 ? .10 : uM < 1.5 ? .2 : .0; p += normal * w * amp;
        vP = position; vec4 mv = modelViewMatrix * vec4(p, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uC; uniform float uT, uA, uM; varying vec3 vN, vV, vP;
      float n3(vec3 p){ return sin(p.x * 3.1 + uT * 2.) * sin(p.y * 3.7 - uT * 1.6) * sin(p.z * 2.9 + uT * 1.2); }
      void main(){ vec3 n = normalize(vN), v = normalize(vV); float ndv = abs(dot(n, v)), f = 1. - ndv; float spec = pow(max(dot(n, normalize(vec3(.4, .8, .55))), 0.), uM > 2.5 ? 26. : 60.); vec3 c; float a;
        if (uM < .5) { float t = .5 + .5 * n3(vP * 2.2 + n3(vP * 3.) * .8); float h = pow(ndv, 1.3) * (.55 + .75 * t); c = mix(uC * .55, uC * 1.5, h); c = mix(c, vec3(1., .97, .9), smoothstep(.75, 1.25, h)); a = smoothstep(.0, .5, ndv + t * .15); }
        else if (uM < 1.5) { float rim = pow(f, 2.2), b = .5 + .5 * sin(vP.x * 7. + uT * 1.3) * sin(vP.y * 6. - uT) * sin(vP.z * 8. + uT * .7); c = uC * (.30 + .55 * rim + .3 * b) + vec3(spec * .9); a = .74 + .24 * rim + spec * .3; }
        else if (uM < 2.5) { vec3 fn = normalize(cross(dFdx(vP), dFdy(vP))); float fac = .5 + .5 * fn.x * fn.y + .3 * fn.z; c = mix(uC * .55, vec3(.95, 1., 1.), pow(f, 1.6) * .8 + fac * .3) + vec3(spec); a = .55 + .4 * f; }
        else { float st = smoothstep(.05, .09, abs(fract(vP.y * 1.5 + .25) - .5)); float d = .35 + .65 * max(dot(n, normalize(vec3(.3, .9, .4))), 0.); c = mix(vec3(1.), uC, st) * d + vec3(spec * .6) + uC * pow(f, 3.) * .5; a = 1.; }
        gl_FragColor = vec4(c, a * uA);` + TAIL });
}

export function makeKit(ctx) {
  const root = new THREE.Group(); root.name = 'powers'; ctx.scene.add(root);
  const K = { ctx, THREE, root, time: 0, hero: null, hex: 0x4f7bff, color: new THREE.Color(0x4f7bff), strength: 1, grabs: [], held: [null, null, null], camQ: new THREE.Quaternion(), camP: new V3(), camD: new V3() };
  const fx = K.fx = () => ctx.sys.fx || null;
  const few = K.few = () => (ctx.settings.reduceEffects ? 0.35 : 1) * [1, 0.5, 0.25][ctx.qTier ? ctx.qTier() : 0];
  const warned = new Set();
  K.warn = (k, e) => { if (!warned.has(k)) { warned.add(k); console.warn('powers: ' + k + ' failed', e); } };
  // run an fx call if it exists; returns false when the caller should draw its own version
  K.tryFx = (name, a, b, c, d) => { const f = fx(); if (!f || typeof f[name] !== 'function') return false; try { const r = f[name](a, b, c, d); return r === undefined || r === null ? true : r; } catch (e) { K.warn('fx.' + name, e); return false; } };

  // ---------- sound: new names first, then whatever the audio file already has ----------
  const ALT = { fireCharge: 'spark', fireWhoosh: 'fireball', laserOn: 'laserZap', laserOff: 'sizzle', slime: 'squelch', boing: 'bounce', grab: 'select', throw: 'whoosh', flick: 'whoosh', shield: 'container', zip: 'bolt', quake: 'ko', punch: 'bolt', tick: 'uiHover', ding: 'spark', fireball: 'bolt', laserZap: 'bolt', sizzle: 'spark', squelch: 'freeze', whoosh: 'bolt', bounce: 'spark', zap: 'laserZap' };
  K.sfx = (name, pos, vol, arg) => { const S = ctx.SFX; if (!S) return; let n = name; for (let i = 0; i < 3 && n; i++) { if (S[n]) { try { S[n](pos, vol, arg); } catch (e) { K.warn('SFX.' + n, e); } return; } n = ALT[n]; } };

  // ---------- small text helpers ----------
  let sayAt = -99, toastAt = {}, toastN = 0;
  K.gentle = text => { if (K.time - sayAt < 6) return; sayAt = K.time; try { ctx.say(text, 'Odessa', 0, { urgent: true }); } catch (e) { K.warn('say', e); } };
  K.toast = (text, every = 10) => { if (K.time - (toastAt[text] ?? -99) < every) return; if (++toastN > 60) { toastAt = {}; toastN = 0; } toastAt[text] = K.time; ctx.bus.emit('toast', text); };

  // ---------- light particles (one draw call, hidden when idle) ----------
  const N = 420, P = new Float32Array(N * 3).fill(-9999), C = new Float32Array(N * 4), SZ = new Float32Array(N), VX = new Float32Array(N * 3), L = new Float32Array(N), L0 = new Float32Array(N), G = new Float32Array(N), S0 = new Float32Array(N);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(P, 3)); pg.setAttribute('aC', new THREE.BufferAttribute(C, 4)); pg.setAttribute('aS', new THREE.BufferAttribute(SZ, 1));
  const pts = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec4 aC; attribute float aS; varying vec4 vC; void main(){ vC = aC; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = min(90., aS * projectionMatrix[1][1] * 700. / max(.1, -mv.z)); }',
    fragmentShader: 'varying vec4 vC; void main(){ float r = length(gl_PointCoord * 2. - 1.); float g = max(0., 1. - r); float a = (pow(g, 1.6) + pow(g, 6.)) * vC.a; if (a < .01) discard; gl_FragColor = vec4(mix(vC.rgb, vec3(1.), pow(g, 6.) * .7), a);' + TAIL }));
  pts.frustumCulled = false; pts.visible = false; pts.renderOrder = 11; root.add(pts);
  let pi = 0, live = 0;
  K.mote = (x, y, z, vx, vy, vz, hex, size, life, grav = 0) => {
    const i = pi; pi = (pi + 1) % N; const j = i * 3; P[j] = x; P[j + 1] = y; P[j + 2] = z; VX[j] = vx; VX[j + 1] = vy; VX[j + 2] = vz; _col.setHex(hex); C[i * 4] = _col.r; C[i * 4 + 1] = _col.g; C[i * 4 + 2] = _col.b; C[i * 4 + 3] = 1; S0[i] = SZ[i] = size; L[i] = L0[i] = life; G[i] = grav; live = Math.max(live, life);
  };
  K.burst = (p, n, hex, speed = 4, size = 0.12, life = 0.7, grav = 4, dir = null, tight = 0) => {
    n = Math.ceil(n * few());
    for (let k = 0; k < n; k++) {
      const u = Math.random() * 6.283, w = Math.random() * 2 - 1, q = Math.sqrt(1 - w * w), s = speed * (0.4 + Math.random() * 0.8); let x = Math.cos(u) * q, y = w, z = Math.sin(u) * q;
      if (dir) { x = dir.x + x * (1 - tight); y = dir.y + y * (1 - tight); z = dir.z + z * (1 - tight); }
      K.mote(p.x, p.y, p.z, x * s, y * s, z * s, hex, size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.7), grav);
    }
  };
  function stepMotes(dt) {
    if (live <= 0) { pts.visible = false; return; } live -= dt; pts.visible = true;
    for (let i = 0; i < N; i++) { if (L[i] <= 0) continue; const j = i * 3; L[i] -= dt; if (L[i] <= 0) { P[j + 1] = -9999; continue; } VX[j + 1] -= G[i] * dt; P[j] += VX[j] * dt; P[j + 1] += VX[j + 1] * dt; P[j + 2] += VX[j + 2] * dt; const k = L[i] / L0[i]; C[i * 4 + 3] = Math.min(1, k * 1.6); SZ[i] = S0[i] * (0.4 + 0.6 * k); }
    pg.attributes.position.needsUpdate = pg.attributes.aC.needsUpdate = pg.attributes.aS.needsUpdate = true;
  }

  // ---------- pooled balls ----------
  const ballGeo = new THREE.IcosahedronGeometry(1, 5), orbs = [];
  for (let i = 0; i < 20; i++) { const m = new THREE.Mesh(ballGeo, orbMaterial()); m.visible = false; m.renderOrder = 9; m.userData.used = false; root.add(m); orbs.push(m); }
  K.orb = (mode, hex) => { for (const m of orbs) if (!m.userData.used) { m.userData.used = true; m.visible = true; const u = m.material.uniforms; u.uM.value = mode; u.uC.value.setHex(hex); u.uA.value = 1; m.scale.setScalar(0.01); return m; } return null; };
  K.free = m => { if (m) { m.visible = false; m.userData.used = false; } return null; };

  // ---------- shock rings ----------
  const shocks = []; for (let i = 0; i < 6; i++) { const m = card('shock', { add: true, order: 8 }); m.userData = { t: 0, dur: 1, size: 1 }; root.add(m); shocks.push(m); }
  K.shock = (pos, size, hex, dur = 0.7, normal = UP, k = 1) => {
    let m = shocks[0]; for (const s of shocks) { if (!s.visible) { m = s; break; } if (s.userData.t > m.userData.t) m = s; }
    m.position.copy(pos); m.quaternion.setFromUnitVectors(Z, normal); m.scale.setScalar(size * 2); m.material.uniforms.uC.value.setHex(hex); m.material.uniforms.uK.value = k * (ctx.settings.reduceEffects ? 0.4 : 1); m.material.uniforms.uP.value = 0; m.userData.t = 0; m.userData.dur = dur; m.visible = true;
  };
  // small bright pop, always through FlashGuard
  const pops = []; for (let i = 0; i < 4; i++) { const m = card('glow', { add: true, order: 13 }); m.userData = { t: 0, k: 0 }; root.add(m); pops.push(m); }
  K.flash = (pos, hex, size) => { _col.setHex(hex); const k = FlashGuard.request(0.35, _col); if (k <= 0) return; const m = pops.find(p => !p.visible) || pops[0]; m.position.copy(pos); m.material.uniforms.uC.value.setHex(hex); m.scale.setScalar(size); m.userData.t = 0; m.userData.k = k * 2.4; m.visible = true; };

  // ---------- jagged lightning (all bolts in one draw call) ----------
  const BN = 10, BS = 12, bp = new Float32Array(BN * (BS + 1) * 2 * 3), bc = new Float32Array(BN * (BS + 1) * 2 * 4), bi = [], bolts = [];
  for (let b = 0; b < BN; b++) { for (let s = 0; s < BS; s++) { const o = (b * (BS + 1) + s) * 2; bi.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } bolts.push({ t: 0, dur: 0, w: 0.1, a: new V3(), b: new V3(), c: new THREE.Color(), re: 0 }); }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(bp, 3)); bg.setAttribute('aC', new THREE.BufferAttribute(bc, 4)); bg.setIndex(bi);
  const boltMesh = new THREE.Mesh(bg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec4 aC; varying vec4 vC; varying float vX; void main(){ vC = aC; vX = float(gl_VertexID % 2) * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec4 vC; varying float vX; void main(){ float x = abs(vX); float g = pow(1. - x, 2.); float c = smoothstep(.35, .1, x); gl_FragColor = vec4(mix(vC.rgb, vec3(1.), c * .85), (g * .7 + c) * vC.a);' + TAIL }));
  boltMesh.frustumCulled = false; boltMesh.visible = false; boltMesh.renderOrder = 12; root.add(boltMesh);
  K.bolt = (from, to, hex, dur = 0.28, w = 0.16) => { let b = bolts[0]; for (const x of bolts) { if (x.t <= 0) { b = x; break; } if (x.t < b.t) b = x; } b.a.copy(from); b.b.copy(to); b.c.setHex(hex); b.t = b.dur = dur; b.w = w; b.re = 0; };
  function stepBolts(dt) {
    let any = false, dirty = false;
    for (let i = 0; i < BN; i++) {
      const b = bolts[i]; if (b.dur <= 0) continue; b.t -= dt; const on = b.t > 0, base = i * (BS + 1) * 2; dirty = true;
      if (!on) { for (let j = 0; j < (BS + 1) * 2; j++) bc[(base + j) * 4 + 3] = 0; b.dur = 0; continue; }
      any = true; b.re -= dt; const k = b.t / b.dur;
      if (b.re <= 0) { // new shape every 80 ms (motion, not strobing: brightness only fades)
        b.re = 0.08; _d.subVectors(b.b, b.a); const len = _d.length() || 1; _d.divideScalar(len); _a.crossVectors(_d, Math.abs(_d.y) > 0.9 ? Z : UP).normalize(); _b.crossVectors(_d, _a);
        for (let s = 0; s <= BS; s++) {
          const f = s / BS, env = Math.sin(f * Math.PI) * Math.min(1.6, len * 0.07), o1 = (Math.random() - 0.5) * 2 * env, o2 = (Math.random() - 0.5) * 2 * env;
          _c.copy(b.a).addScaledVector(_d, len * f).addScaledVector(_a, o1).addScaledVector(_b, o2); _s.subVectors(K.camP, _c); const dist = _s.length(); _s.cross(_d).normalize().multiplyScalar(Math.max(b.w * 1.7, dist * 0.007));
          const p = (base + s * 2) * 3; bp[p] = _c.x - _s.x; bp[p + 1] = _c.y - _s.y; bp[p + 2] = _c.z - _s.z; bp[p + 3] = _c.x + _s.x; bp[p + 4] = _c.y + _s.y; bp[p + 5] = _c.z + _s.z;
        }
      }
      for (let j = 0; j < (BS + 1) * 2; j++) { const p = (base + j) * 4; bc[p] = b.c.r; bc[p + 1] = b.c.g; bc[p + 2] = b.c.b; bc[p + 3] = k; }
    }
    boltMesh.visible = any; if (dirty) bg.attributes.position.needsUpdate = bg.attributes.aC.needsUpdate = true;
  }

  // ---------- beams: fx.beam when present, else a two-layer tube ----------
  const tube = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true); tube.rotateX(Math.PI / 2); tube.translate(0, 0, 0.5);
  K.makeBeam = (hex, width) => {
    const f = fx();
    if (f && f.beam) { try { const b = f.beam({ color: hex, width }); if (b) { b.on = false; return b; } } catch (e) { K.warn('fx.beam', e); } }
    const g = new THREE.Group(), mk = (r, c, o) => { const m = new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); m.scale.set(width * r, width * r, 1); m.frustumCulled = false; g.add(m); return m; };
    const core = mk(0.5, 0xffffff, 0.95), glow = mk(1.5, hex, 0.4); g.visible = false; root.add(g);
    return { set(from, to) { const len = from.distanceTo(to) || 0.01; g.position.copy(from); g.quaternion.setFromUnitVectors(Z, _d.subVectors(to, from).divideScalar(len)); core.scale.z = glow.scale.z = len; const w = 1.4 + 0.25 * Math.sin(K.time * 23); glow.scale.x = glow.scale.y = width * w; },
      get on() { return g.visible; }, set on(v) { g.visible = !!v; }, dispose() { root.remove(g); core.material.dispose(); glow.material.dispose(); } };
  };

  // ---------- stretchy slime arm (a bent tube) ----------
  const armGeo = new THREE.CylinderGeometry(1, 1, 1, 12, 28, true); armGeo.translate(0, 0.5, 0);
  K.makeArm = hex => {
    const m = new THREE.Mesh(armGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uA: { value: new V3() }, uB: { value: new V3() }, uM: { value: new V3() }, uT: { value: 0 }, uR: { value: 0.06 }, uC: { value: new THREE.Color(hex) } },
      vertexShader: `uniform vec3 uA, uB, uM; uniform float uT, uR; varying vec3 vN, vV; varying float vS;
        void main(){ float t = position.y; vS = t; vec3 p = mix(mix(uA, uM, t), mix(uM, uB, t), t); vec3 d = normalize(mix(uM - uA, uB - uM, t) + vec3(1e-4)); vec3 s = normalize(cross(d, abs(d.y) > .9 ? vec3(1., 0., 0.) : vec3(0., 1., 0.))); vec3 q = cross(s, d);
          float r = uR * (1.25 - .55 * sin(t * 3.1416)) * (1. + .18 * sin(t * 26. - uT * 9.)); vN = s * position.x + q * position.z; p += vN * r; vV = cameraPosition - p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: `uniform vec3 uC; varying vec3 vN, vV; varying float vS; void main(){ vec3 n = normalize(vN); float f = 1. - abs(dot(n, normalize(vV))); float sp = pow(max(dot(n, normalize(vec3(.4, .8, .5))), 0.), 40.); gl_FragColor = vec4(uC * (.35 + .6 * f) + sp * .8, .85);` + TAIL }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 9; root.add(m); return m;
  };

  // ---------- world helpers ----------
  K.ground = (x, z, y) => {
    const b = ctx.getBuilt && ctx.getBuilt(); let g = null;
    try { if (b && b.groundAt) g = b.groundAt(x, z, y); else { const f = fx(); if (f && f.groundAt) g = f.groundAt(x, z, y); } } catch (e) { K.warn('groundAt', e); }
    return typeof g === 'number' && Number.isFinite(g) && g > -1e5 ? g : null;
  };
  K.objOf = t => t.obj || (t.art && t.art.group) || t.group || t.mesh || null;
  const ok = K.aimable = t => !!t && t.alive && !!t.pos && !t.person && !t.grabbable && !(t.obj && t.obj.userData && t.obj.userData.person);
  // target middle: raid machines report their feet
  K.mid = (t, out) => { out.copy(t.pos); if (t.art) out.y += 1.2; return out; };

  // breakable towers and walls are boxes (testSphere), so a ray walks through their bounds in small steps
  const _w = new V3(), _wn = new V3();
  function boxHit(t, from, dir, max) {
    const f = fx(); if (!t.testSphere || !f) return -1; const b = t.box, r = t._ccR || (t._ccR = b && b.min && b.max ? b.min.distanceTo(b.max) / 2 + 1 : 0) || t.radius * 2 + 1;
    _w.copy(t.pos).sub(from); const along = _w.dot(dir), off2 = _w.lengthSq() - along * along; if (off2 > r * r) return -1; const half = Math.sqrt(r * r - off2); let a = Math.max(0, along - half); const z = Math.min(max, along + half); if (z <= a) return -1;
    const n = Math.min(30, Math.ceil((z - a) / 0.5)), h = (z - a) / n; for (let i = 0; i <= n; i++) { const d = a + h * i; if (t.testSphere(_w.copy(from).addScaledVector(dir, d), 0.05, _wn) > 0) { let lo = Math.max(0, d - h), hi = d; for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (t.testSphere(_w.copy(from).addScaledVector(dir, m), 0.05, _wn) > 0) hi = m; else lo = m; } t.testSphere(_w.copy(from).addScaledVector(dir, hi), 0.05, _wn); return hi; } }
    return -1;
  }
  // first thing along a ray: targets (with a little help) then ground. out = { target, dist, point, normal, ground }
  K.makeHit = () => ({ target: null, dist: 0, point: new V3(), normal: new V3(0, 1, 0), ground: false });
  K.trace = (from, dir, max, assist, out, skip = null) => {
    out.target = null; out.ground = false; out.dist = max; let boxed = false; const T = ctx.targets();
    for (let i = 0; i < T.length; i++) {
      const t = T[i]; if (!ok(t) || t === skip) continue; if (t.testSphere) { const d = boxHit(t, from, dir, out.dist); if (d >= 0) { out.dist = d; out.target = t; out.normal.copy(_wn); boxed = true; } continue; } K.mid(t, _a).sub(from); const along = _a.dot(dir); if (along < 0 || along - t.radius > out.dist) continue;
      const off = Math.sqrt(Math.max(0, _a.lengthSq() - along * along)); if (off > t.radius + (t.noAim ? 0 : along * assist)) continue;
      const d = Math.max(0.1, along - t.radius * 0.8); if (d < out.dist) { out.dist = d; out.target = t; boxed = false; }
    }
    let prev = 0; const lim = out.dist, y0 = K.ground(from.x, from.z, from.y);
    if (y0 !== null || dir.y < 0) for (let s = 1; s <= 28; s++) {
      const d = lim * (s / 28) * (s / 28); _b.copy(from).addScaledVector(dir, d); const g = K.ground(_b.x, _b.z, _b.y);
      if (g !== null && _b.y < g && from.y > (y0 ?? g) - 0.5) { let lo = prev, hi = d; for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; _b.copy(from).addScaledVector(dir, m); const h = K.ground(_b.x, _b.z, _b.y); if (h !== null && _b.y < h) hi = m; else lo = m; } out.dist = hi; out.target = null; out.ground = true; break; }
      prev = d;
    }
    if (out.target && boxed) out.point.copy(from).addScaledVector(dir, out.dist);
    else if (out.target) { K.mid(out.target, _a); out.point.subVectors(from, _a).normalize().multiplyScalar(out.target.radius * 0.8).add(_a); out.normal.subVectors(out.point, _a).normalize(); }
    else { out.point.copy(from).addScaledVector(dir, out.dist); if (out.ground) { const e = 0.4, p = out.point, hx = K.ground(p.x + e, p.z, p.y + 1) ?? p.y, hz = K.ground(p.x, p.z + e, p.y + 1) ?? p.y, h = K.ground(p.x, p.z, p.y + 1) ?? p.y; out.normal.set(clamp(h - hx, -2, 2), e, clamp(h - hz, -2, 2)).normalize(); } else out.normal.copy(dir).negate(); }
    return out;
  };
  // best foe in a cone, nearest first with a small pull to the middle
  K.pick = (from, dir, cosCone = 0.9, range = 120, skip = null) => {
    let best = null, bs = 1e9; const T = ctx.targets();
    for (let i = 0; i < T.length; i++) { const t = T[i]; if (!ok(t) || t === skip || t.noAim) continue; K.mid(t, _a).sub(from); const d = _a.length(); if (d > range + t.radius) continue; const c = d > 0.01 ? _a.dot(dir) / d : 1; if (c < cosCone && d > t.radius) continue; const s = d * (0.5 + (1 - c) / (1 - cosCone + 1e-4)); if (s < bs) { bs = s; best = t; } }
    return best;
  };
  K.nearest = (p, range, skip) => { let best = null, bd = range * range; const T = ctx.targets(); for (let i = 0; i < T.length; i++) { const t = T[i]; if (!ok(t) || t.noAim || t === skip || (skip && skip.has && skip.has(t))) continue; const d = K.mid(t, _a).distanceToSquared(p); if (d < bd) { bd = d; best = t; } } return best; };

  // ---------- hits ----------
  // force: for 'impact' it is mass x speed; for powers it is "strength of one hit" (1 = a normal shot, 14 = Z-Man's fist)
  K.hit = (t, kind, force, point, dir) => {
    if (!ok(t) || !t.hit) return false;
    try { t.hit(kind, { kind, force: kind === 'impact' ? force : force * 350, point: point.clone(), dir: dir ? dir.clone() : new V3(0, 1, 0), hero: K.hero }); } catch (e) { K.warn('target.hit', e); }
    return true;
  };
  const splashList = [];
  K.splash = (p, r, kind, force, skip = null) => { splashList.length = 0; const T = ctx.targets(); for (let i = 0; i < T.length; i++) { const t = T[i]; if (ok(t) && t !== skip && (t.testSphere ? t.testSphere(p, r, _b) > 0 : K.mid(t, _a).distanceTo(p) < r + t.radius)) splashList.push(t); } for (const t of splashList) K.hit(t, kind, force, p, _c.subVectors(K.mid(t, _a), p).normalize()); return splashList.length; };
  // a held stream or beam warms a target up; true each time enough has built up for one hit
  K.soak = (t, key, dt, need) => { const n = key === 'fire' ? '_ccFire' : key === 'freeze' ? '_ccFrost' : key === 'laser' ? '_ccLaser' : '_ccGoo'; t[n] = (t[n] || 0) + dt; if (t[n] < need) return false; t[n] = 0; return true; };

  // ---------- people are never targets ----------
  const people = []; let peopleT = 0, peopleB = null;
  function scanPeople(dt) {
    const b = (ctx.getBuilt && ctx.getBuilt()) || ctx.city; peopleT -= dt; if (!b || (b === peopleB && peopleT > 0)) return; peopleB = b; peopleT = 1.5; people.length = 0;
    if (Array.isArray(b.people)) for (const p of b.people) { const o = p.obj || p.root || p.group || p; if (o && o.isObject3D) people.push(o); }
    const citizen = o => { const m = o.material; return !!(m && m.userData && m.userData.u && m.userData.u.uPivL); }; // art/citizens.js bodies carry no person flag
    const walk = o => { if (people.length > 80 || !o.visible || o === root) return; if (o.userData && o.userData.person) { if (!people.includes(o)) people.push(o); return; } if (citizen(o) && o.parent) { if (!people.includes(o.parent)) people.push(o.parent); return; } const c = o.children; for (let i = 0; i < c.length; i++) walk(c[i]); };
    walk(ctx.scene); // rescued people, mission people and citizens can hang anywhere
    for (const k in ctx.sys) { const l = ctx.sys[k].people; if (Array.isArray(l)) for (const p of l) { const o = p.obj || p; if (o && o.isObject3D) people.push(o); } }
  }
  // is a person in the line of fire, nearer than what we are shooting at?
  // a wall, the ground or a foe in between stops the shot: whoever stands behind it is not in the way
  const _clear = K.makeHit();
  K.personAhead = (from, dir, range = 60, wide = 1.1) => {
    if (!people.length) return false; if (range > 20) { K.trace(from, dir, range, 0.02, _clear); if (_clear.target || _clear.ground) range = Math.min(range, _clear.dist + 1.5); }
    for (let i = 0; i < people.length; i++) { const o = people[i]; if (!o.visible || !o.parent) continue; o.getWorldPosition(_a); _a.y += 1; _a.sub(from); const along = _a.dot(dir); if (along < 0.2 || along > range) continue; if (_a.lengthSq() - along * along < wide * wide) return true; }
    return false;
  };
  K.personNear = (p, r) => { for (let i = 0; i < people.length; i++) { const o = people[i]; if (!o.visible || !o.parent) continue; o.getWorldPosition(_a); _a.y += 1; if (_a.distanceToSquared(p) < r * r) return true; } return false; };
  const LINES = ['Whoa, someone is standing there. Heroes keep people safe.', 'Not toward people. Pick a safer spot.', 'Careful, hero. Someone is right there.']; let lineI = 0;
  K.refuse = () => { K.gentle(LINES[lineI++ % LINES.length]); K.sfx('tick', null, 0.6); };
  K.safe = (from, dir, range, wide) => { if (K.personAhead(from, dir, range, wide)) { K.refuse(); return false; } return true; };

  /** 1 = normal, 0 = nothing falls here (orbit) */
  K.grav = () => { const b = ctx.getBuilt && ctx.getBuilt(); return b && b.gravity !== undefined ? b.gravity : 1; };
  // ---------- thrown bodies: fx.phys when present, else simple ballistics ----------
  const bodies = [];
  K.throwBody = (obj, o) => {
    const f = fx(); if (f && f.phys && f.phys.add) { try { let own = null; for (const t of ctx.targets()) if (t.obj === obj) own = t; o.ignore = own; return f.phys.add(obj, o); } catch (e) { K.warn('fx.phys.add', e); } }
    const b = { obj, radius: o.radius, mass: o.mass, vel: o.vel.clone(), ang: o.angVel.clone(), bounce: o.bounce, onImpact: o.onImpact, life: o.life || 12, g: o.gravity ?? 1, pos: obj.getWorldPosition(new V3()), lift: o.half ? o.half.y : 0, mine: true, last: null, y0: 0 }; b.y0 = b.pos.y; bodies.push(b); return b;
  };
  K.dropBody = b => { if (!b) return; if (b.mine) { const i = bodies.indexOf(b); if (i >= 0) bodies.splice(i, 1); } else { try { fx().phys.remove(b); } catch (e) { K.warn('fx.phys.remove', e); } } };
  K.eachBody = fn => { const f = fx(), l = f && f.phys && f.phys.bodies; if (Array.isArray(l)) for (let i = 0; i < l.length; i++) fn(l[i]); for (let i = 0; i < bodies.length; i++) fn(bodies[i]); };
  function stepBodies(dt) {
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i]; b.life -= dt; b.vel.y -= 9.8 * b.g * dt; b.pos.addScaledVector(b.vel, dt); let g = K.ground(b.pos.x, b.pos.z, b.pos.y); if (g === null) g = b.y0 - 60;
      if (b.pos.y < g + b.lift) { const v = -b.vel.y; b.pos.y = g + b.lift; b.vel.y = v > 1.5 ? v * b.bounce : 0; b.vel.x *= 0.7; b.vel.z *= 0.7; b.ang.multiplyScalar(0.6); if (v > 1 && b.onImpact) b.onImpact(v, b.pos, UP); if (b.vel.lengthSq() < 0.3) b.life = 0; }
      const T = ctx.targets(); for (let k = 0; k < T.length; k++) { const t = T[k]; if (!ok(t) || t === b.last || K.mid(t, _a).distanceTo(b.pos) > t.radius + b.radius) continue; const v = b.vel.length(); b.last = t; if (b.onImpact) b.onImpact(v, b.pos, _c.copy(b.vel).normalize().negate()); K.hit(t, 'impact', v * b.mass, b.pos, b.vel); b.vel.multiplyScalar(0.45); break; }
      K.place(b.obj, b.pos); const w = b.ang.length(); if (w > 0.01) b.obj.quaternion.premultiply(_q.setFromAxisAngle(_d.copy(b.ang).divideScalar(w), w * dt)); if (b.life <= 0) bodies.splice(i, 1);
    }
  }
  // put an object at a world position whatever its parent is
  K.place = (o, p) => { if (o.parent) { o.parent.updateWorldMatrix(true, false); _m.copy(o.parent.matrixWorld).invert(); o.position.copy(p).applyMatrix4(_m); } else o.position.copy(p); };

  // ---------- grabbable list (level + every system that offers some) ----------
  const seen = new Set();
  function addGrabs(l) { if (Array.isArray(l)) for (let i = 0; i < l.length; i++) { const g = l[i]; if (!g || !g.obj || g.alive === false || g.obj.visible === false || seen.has(g.obj)) continue; seen.add(g.obj); if (!g._wp) g._wp = new V3(); g.obj.getWorldPosition(g._wp); const c = g.obj.userData.center; if (c && c.isVector3) g._wp.y += c.y; K.grabs.push(g); } }
  function listGrabs() {
    K.grabs.length = 0; seen.clear(); const b = ctx.getBuilt && ctx.getBuilt(); if (b) addGrabs(b.grabbables); if (ctx.missions) addGrabs(ctx.missions.grabbables); if (ctx.city) addGrabs(ctx.getWorld() === 'aurelia' ? ctx.city.grabbables : null);
    for (const k in ctx.sys) if (k !== 'powers') addGrabs(ctx.sys[k].grabbables);
  }

  // ---------- comfort fade (black, 120 ms, for the zip dash) ----------
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: 0x05070d, transparent: true, opacity: 0, depthTest: false, fog: false })); veil.position.z = -0.15; veil.renderOrder = 1001; veil.visible = false; ctx.camera.add(veil);
  let veilT = -1, veilFn = null; K.fade = fn => { if (veilT >= 0) return false; veilT = 0; veilFn = fn; veil.visible = true; return true; };
  function stepVeil(dt) { if (veilT < 0) return; veilT += dt; if (veilT >= 0.05 && veilFn) { const f = veilFn; veilFn = null; f(); } veil.material.opacity = veilT < 0.05 ? veilT / 0.05 : Math.max(0, 1 - (veilT - 0.06) / 0.07); if (veilT > 0.14) { veilT = -1; veil.visible = false; } }

  // ---------- per-hand glow, dial and recoil ----------
  const glows = [], dials = []; for (let i = 0; i < 3; i++) { const g = card('glow', { add: true, order: 10 }); g.userData.k = 0; root.add(g); glows.push(g); const d = card('dial', { depthTest: false, order: 14 }); d.userData = { k: 0, want: 0 }; root.add(d); dials.push(d); }
  K.glow = (i, pos, hex, k) => { const g = glows[i]; g.position.copy(pos); g.material.uniforms.uC.value.setHex(hex); g.userData.k = Math.max(g.userData.k, k); try { ctx.sys.views?.handLight?.(i, hex, k); } catch (e) { K.warn('views.handLight', e); } };
  K.dial = (i, pos, hex, p, k = 0.9) => { const d = dials[i]; d.position.copy(pos); d.material.uniforms.uC.value.setHex(hex); d.material.uniforms.uP.value = p; d.userData.want = k; };
  K.recoil = (i, dir) => { const n = i < 2 ? i : undefined; try { ctx.hands.cast?.(n, dir); } catch (e) { K.warn('hands.cast', e); } try { const h = ctx.avatar && ctx.avatar.hero; if (h && h.cast) h.cast(); } catch (e) { K.warn('avatar.cast', e); } };

  K.begin = dt => { K.time += dt; ctx.camera.getWorldPosition(K.camP); ctx.camera.getWorldQuaternion(K.camQ); ctx.camera.getWorldDirection(K.camD); listGrabs(); scanPeople(dt); };
  K.end = dt => {
    stepBodies(dt); stepMotes(dt); stepBolts(dt); const e = Math.min(1, dt * 12);
    for (const m of orbs) if (m.visible) m.material.uniforms.uT.value = K.time;
    for (const m of shocks) if (m.visible) { m.userData.t += dt; const p = m.userData.t / m.userData.dur; m.material.uniforms.uP.value = 1 - (1 - p) * (1 - p); if (p >= 1) m.visible = false; }
    for (const m of pops) if (m.visible) { m.userData.t += dt; const p = m.userData.t / 0.22; m.quaternion.copy(K.camQ); m.material.uniforms.uK.value = m.userData.k * (1 - p); if (p >= 1) m.visible = false; }
    for (let i = 0; i < 3; i++) {
      const g = glows[i]; g.visible = g.userData.k > 0.02; if (g.visible) { g.quaternion.copy(K.camQ); g.scale.setScalar(0.1 + g.userData.k * 0.28); g.material.uniforms.uK.value = Math.min(0.85, g.userData.k); } g.userData.k *= Math.exp(-dt * 9);
      const d = dials[i], u = d.userData; u.k += (u.want - u.k) * e; u.want = 0; d.visible = u.k > 0.03; if (d.visible) { d.quaternion.copy(K.camQ); d.scale.setScalar(0.085); d.material.uniforms.uK.value = u.k; }
    }
  };
  K.always = dt => stepVeil(dt);
  return K;
}

// ---------- icons (canvas): one simple drawing per power, 64 x 64 space ----------
const ICON = {
  fire: g => { g.beginPath(); g.moveTo(32, 6); g.bezierCurveTo(46, 20, 52, 30, 48, 44); g.bezierCurveTo(44, 58, 20, 58, 16, 44); g.bezierCurveTo(13, 34, 20, 30, 23, 22); g.bezierCurveTo(28, 30, 32, 24, 32, 6); g.fill(); },
  laser: g => { g.lineWidth = 7; line(g, 8, 52, 44, 18); g.lineWidth = 3; line(g, 44, 18, 58, 14); line(g, 44, 18, 48, 4); line(g, 44, 18, 56, 28); },
  freeze: g => { g.lineWidth = 5; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; line(g, 32 - Math.cos(a) * 25, 32 - Math.sin(a) * 25, 32 + Math.cos(a) * 25, 32 + Math.sin(a) * 25); for (const s of [-1, 1]) { const x = 32 + Math.cos(a) * 16 * s, y = 32 + Math.sin(a) * 16 * s; line(g, x, y, x + Math.cos(a + 0.8) * 9 * s, y + Math.sin(a + 0.8) * 9 * s); line(g, x, y, x + Math.cos(a - 0.8) * 9 * s, y + Math.sin(a - 0.8) * 9 * s); } } },
  slime: g => { g.beginPath(); g.moveTo(8, 18); g.quadraticCurveTo(32, 2, 56, 18); g.lineTo(56, 34); g.arc(50, 34, 6, 0, Math.PI); g.lineTo(44, 28); g.lineTo(40, 48); g.arc(33, 48, 7, 0, Math.PI); g.lineTo(26, 30); g.lineTo(20, 40); g.arc(14, 40, 6, 0, Math.PI); g.closePath(); g.fill(); },
  bounce: g => { g.beginPath(); g.arc(46, 18, 10, 0, 7); g.fill(); g.lineWidth = 4; g.beginPath(); g.moveTo(6, 22); g.quadraticCurveTo(14, 26, 18, 54); g.quadraticCurveTo(24, 24, 40, 24); g.stroke(); line(g, 4, 58, 60, 58); },
  zip: g => { g.beginPath(); g.moveTo(38, 4); g.lineTo(14, 36); g.lineTo(30, 36); g.lineTo(24, 60); g.lineTo(50, 26); g.lineTo(34, 26); g.closePath(); g.fill(); },
  quake: g => { g.lineWidth = 5; g.beginPath(); g.moveTo(32, 4); g.lineTo(26, 18); g.lineTo(38, 26); g.lineTo(30, 38); g.stroke(); for (const r of [12, 22, 30]) { g.beginPath(); g.ellipse(32, 46, r, r * 0.4, 0, 0, 7); g.stroke(); } },
  lift: g => { g.fillRect(12, 6, 40, 22); g.lineWidth = 7; line(g, 18, 56, 18, 34); line(g, 46, 56, 46, 34); line(g, 10, 34, 54, 34); },
  punch: g => { g.beginPath(); g.roundRect(14, 18, 34, 28, 9); g.fill(); g.lineWidth = 4; for (const y of [12, 32, 52]) line(g, 52, y, 61, y + (32 - y) * -0.15); },
  flick: g => { g.beginPath(); g.arc(46, 16, 11, 0.6, 4.6); g.quadraticCurveTo(50, 18, 53, 24); g.fill(); g.lineWidth = 4; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(8, 58); g.quadraticCurveTo(14, 28, 34, 22); g.stroke(); g.setLineDash([]); },
  shield: g => { g.beginPath(); g.moveTo(32, 5); g.lineTo(54, 14); g.quadraticCurveTo(54, 46, 32, 60); g.quadraticCurveTo(10, 46, 10, 14); g.closePath(); g.fill(); },
  shot: g => { g.beginPath(); g.arc(46, 18, 9, 0, 7); g.fill(); g.lineWidth = 5; line(g, 8, 56, 36, 28); g.lineWidth = 3; line(g, 8, 40, 28, 24); line(g, 24, 56, 40, 36); }
};
function line(g, a, b, c, d) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
export function icon(id) { // draws into any 2D canvas: icon(ctx2d, x, y, size, cssColor)
  return (g, x = 0, y = 0, size = 64, color = '#ffffff') => { g.save(); g.translate(x, y); g.scale(size / 64, size / 64); g.fillStyle = g.strokeStyle = color; g.lineCap = g.lineJoin = 'round'; (ICON[id] || ICON.shot)(g); g.restore(); };
}
