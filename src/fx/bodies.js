// CouchCape fx: the shared "vertex PBR" surface, a small geometry builder, instanced rubble, and simple rigid bodies.
//  surfaceMaterial(): ONE MeshStandardMaterial for cars, buildings, crates and rubble. Colour comes from vertex colours,
//  roughness / metalness / glow / dirt amount from the vec4 attribute aM, so a whole car is a single draw call.
import * as THREE from 'three';
import { noiseTexture } from './particles.js';

const V = THREE.Vector3;
const _a = new V(), _b = new V(), _c = new V(), _n = new V(), _p = new V(), _r = new V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m3 = new THREE.Matrix4(), _s = new V(), _col = new THREE.Color();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ------------------------------------------------------------------ material
let _surf = null;
export function surfaceMaterial() {
  if (_surf) return _surf;
  const m = _surf = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.FrontSide }); m.name = 'fx-surface';
  const U = { uDet: { value: noiseTexture() } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aM; attribute vec2 aD; varying vec4 vMt; varying vec2 vDt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMt = aM; vDt = aD;\n#ifdef USE_INSTANCING\n vDt += fract(vec2(instanceMatrix[3].x + instanceMatrix[3].z, instanceMatrix[3].y) * .173);\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vMt; varying vec2 vDt; uniform sampler2D uDet;')
      .replace('#include <color_fragment>', `#include <color_fragment>
vec4 dA = texture2D(uDet, vDt * .23), dB = texture2D(uDet, vDt * 1.7);
float stain = smoothstep(.45, .85, dA.r) * .34 + (dB.g - .5) * .30 + (dA.b - .5) * .28; diffuseColor.rgb *= 1. - stain * vMt.w;`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vMt.y; roughnessFactor = clamp(vMt.x + (dA.g - .5) * .30 * (.25 + vMt.w) + (dB.r - .5) * .14 * vMt.w, .045, 1.);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vMt.z;');
  };
  m.customProgramCacheKey = () => 'fx-surface-1';
  return m;
}

// ------------------------------------------------------------------ geometry builder (flat quads, or smooth lofts)
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.d = []; this.x = []; this.mt([0.8, 0, 0, 1], 0x888888); this.T = new THREE.Matrix4(); }
  /** set material for what follows: [rough, metal, glow, dirt], colour */
  mt(m, color) { this.M = m; if (color !== undefined) { _col.set(color); this.C = [_col.r, _col.g, _col.b]; } return this; }
  v(x, y, z, nx, ny, nz, du, dv, shade = 1) { _a.set(x, y, z).applyMatrix4(this.T); _n.set(nx, ny, nz).transformDirection(this.T); this.p.push(_a.x, _a.y, _a.z); this.n.push(_n.x, _n.y, _n.z); this.c.push(this.C[0] * shade, this.C[1] * shade, this.C[2] * shade); this.m.push(...this.M); this.d.push(du, dv); return this.p.length / 3 - 1; }
  quad(a, b, c, d, shade = 1) { // counter-clockwise from the outside; shade: number or per-corner array
    _b.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); _c.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]); const L = _b.length(), H = _c.length(); _b.cross(_c).normalize(); const nx = _b.x, ny = _b.y, nz = _b.z, S = Array.isArray(shade) ? shade : [shade, shade, shade, shade], o = (a[0] + a[2]) * 0.7;
    const i = this.v(...a, nx, ny, nz, o, a[1], S[0]); this.v(...b, nx, ny, nz, o + L, b[1], S[1]); this.v(...c, nx, ny, nz, o + L, a[1] + H, S[2]); this.v(...d, nx, ny, nz, o, a[1] + H, S[3]); this.x.push(i, i + 1, i + 2, i, i + 2, i + 3); return this; }
  box(cx, cy, cz, w, h, d, { top = 1, bottom = 0.7, skip = '' } = {}) {
    const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, z0 = cz - d / 2, z1 = cz + d / 2, s = [bottom, bottom, top, top];
    if (!skip.includes('f')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], s); if (!skip.includes('b')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], s);
    if (!skip.includes('r')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], s); if (!skip.includes('l')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], s);
    if (!skip.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top); if (!skip.includes('u')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], bottom); return this; }
  /** lathe around the X axis: prof = [[x, r], ...] from the inner side to the outer side */
  wheel(cx, cy, cz, side, prof, seg = 20) {
    for (let k = 0; k + 1 < prof.length; k++) { const [xa, ra, mt, col] = prof[k], [xb, rb] = prof[k + 1]; if (mt) this.mt(mt, col); let dx = xb - xa, dr = rb - ra; const l = Math.hypot(dx, dr) || 1, nx = -dr / l * side, nr = dx / l; const base = this.p.length / 3;
      for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); this.v(cx + side * xa, cy + ra * s, cz + ra * c, nx, nr * s, nr * c, i * 0.2, 0); this.v(cx + side * xb, cy + rb * s, cz + rb * c, nx, nr * s, nr * c, i * 0.2, 0.2); }
      for (let i = 0; i < seg; i++) { const o = base + i * 2; if (side < 0) this.x.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); else this.x.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } } return this; }
  /** smooth surface over a grid of points G[i][j]; pick(i,j) -> [mt, colour] | null per cell; flip reverses the facing */
  loft(G, pick, flip = false) {
    const I = G.length, J = G[0].length, N = []; const at = (i, j) => G[clamp(i, 0, I - 1)][clamp(j, 0, J - 1)];
    for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) { const u0 = at(i - 1, j), u1 = at(i + 1, j), w0 = at(i, j - 1), w1 = at(i, j + 1); _b.set(u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]); _c.set(w1[0] - w0[0], w1[1] - w0[1], w1[2] - w0[2]); _b.cross(_c); if (_b.lengthSq() < 1e-12) _b.set(0, 1, 0); _b.normalize(); if (flip) _b.negate(); N.push([_b.x, _b.y, _b.z]); }
    for (let i = 0; i + 1 < I; i++) for (let j = 0; j + 1 < J; j++) { const pk = pick(i, j); if (!pk) continue; this.mt(pk[0], pk[1]); const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], id = q.map(([a, b]) => { const P = G[a][b], n = N[a * J + b]; return this.v(P[0], P[1], P[2], n[0], n[1], n[2], P[2] * 0.7 + P[0] * 0.3, P[1], pk[2] ? pk[2](P) : 1); }); if (flip) this.x.push(id[0], id[2], id[1], id[0], id[3], id[2]); else this.x.push(id[0], id[1], id[2], id[0], id[2], id[3]); } return this; }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(this.m, 4)); g.setAttribute('aD', new THREE.Float32BufferAttribute(this.d, 2)); g.setIndex(this.x); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
}

// ------------------------------------------------------------------ rubble: one instanced draw, simple bounce, no chunk-to-chunk collisions
export class Rubble {
  constructor(parent, max = 200) {
    this.max = max; this.i = 0; this.hi = 0; this.liveN = 0; const F = (n) => new Float32Array(max * n); this.P = F(3); this.Ve = F(3); this.W = F(3); this.Q = F(4); this.S = F(3); this.L = F(1); this.G = F(1); this.D = F(1);
    const g = new Geo().mt([0.86, 0, 0, 1], 0xffffff); let sd = 5; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); // a chipped, irregular block
    const ico = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), ps = ico.attributes.position, K = new Map(), jit = (x, y, z) => { const k = `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`; if (!K.has(k)) { K.set(k, [x * (0.52 + rnd() * 0.58), y * (0.6 + rnd() * 0.45), z * (0.52 + rnd() * 0.58)]); } return K.get(k); };
    for (let t = 0; t < ps.count; t += 3) { const q = [0, 1, 2].map((k) => jit(ps.getX(t + k), ps.getY(t + k), ps.getZ(t + k))); _b.set(q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]); _c.set(q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]); _b.cross(_c); if (_b.lengthSq() < 1e-9) continue; _b.normalize(); const sh = 0.8 + rnd() * 0.3, nx = _b.x, ny = _b.y, nz = _b.z, i = g.p.length / 3; for (const e of q) g.v(e[0], e[1], e[2], nx, ny, nz, e[0] + e[2], e[1], sh); g.x.push(i, i + 1, i + 2); }
    ico.dispose(); this.mesh = new THREE.InstancedMesh(g.build(), surfaceMaterial(), max); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.visible = false; this.mesh.name = 'fx-rubble'; this.mesh.userData.matLocked = true; parent.add(this.mesh);
  }
  add(x, y, z, vx, vy, vz, sx, sy, sz, r, g, b, life, ground, delay = 0) {
    const i = this.i, k = i * 3; this.i = (i + 1) % this.max; if (i >= this.hi) this.hi = i + 1; this.P[k] = x; this.P[k + 1] = y; this.P[k + 2] = z; this.Ve[k] = vx; this.Ve[k + 1] = vy; this.Ve[k + 2] = vz; const w = 5 / (0.3 + Math.max(sx, sy, sz)); this.W[k] = (Math.random() - 0.5) * w; this.W[k + 1] = (Math.random() - 0.5) * w; this.W[k + 2] = (Math.random() - 0.5) * w;
    this.S[k] = sx; this.S[k + 1] = sy; this.S[k + 2] = sz; this.L[i] = life; this.G[i] = ground; this.D[i] = delay; _q.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); this.Q[i * 4] = _q.x; this.Q[i * 4 + 1] = _q.y; this.Q[i * 4 + 2] = _q.z; this.Q[i * 4 + 3] = _q.w; const s = 0.42 + Math.random() * 0.45; this.mesh.instanceColor.setXYZ(i, r * s, g * s, b * s); this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt) {
    let live = 0; const { P, Ve, W, Q, S, L, G, D } = this;
    for (let i = 0; i < this.hi; i++) {
      const k = i * 3; if (L[i] <= 0) { if (L[i] > -1) { L[i] = -2; _m.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, _m); } continue; } live = i + 1; L[i] -= dt; if (D[i] > 0) D[i] -= dt;
      const half = Math.min(S[k], S[k + 1], S[k + 2]) * 0.42; let rest = false;
      if (D[i] <= 0) { Ve[k + 1] -= 9.8 * dt; P[k] += Ve[k] * dt; P[k + 1] += Ve[k + 1] * dt; P[k + 2] += Ve[k + 2] * dt;
        if (P[k + 1] < G[i] + half) { P[k + 1] = G[i] + half; if (Ve[k + 1] < 0) Ve[k + 1] *= -0.28; if (Ve[k + 1] < 0.5) Ve[k + 1] = 0; const f = Math.exp(-5 * dt); Ve[k] *= f; Ve[k + 2] *= f; W[k] *= f; W[k + 1] *= f; W[k + 2] *= f; rest = Math.abs(Ve[k]) + Math.abs(Ve[k + 2]) < 0.05; } }
      _q.set(Q[i * 4], Q[i * 4 + 1], Q[i * 4 + 2], Q[i * 4 + 3]); if (!rest && D[i] <= 0) { const w = Math.hypot(W[k], W[k + 1], W[k + 2]); if (w > 1e-3) { _q2.setFromAxisAngle(_a.set(W[k] / w, W[k + 1] / w, W[k + 2] / w), w * dt); _q.premultiply(_q2).normalize(); Q[i * 4] = _q.x; Q[i * 4 + 1] = _q.y; Q[i * 4 + 2] = _q.z; Q[i * 4 + 3] = _q.w; } }
      const f = Math.min(1, Math.max(0, L[i]) / 0.7); _m.compose(_a.set(P[k], P[k + 1], P[k + 2]), _q, _s.set(S[k] * f, S[k + 1] * f, S[k + 2] * f)); this.mesh.setMatrixAt(i, _m);
    }
    this.hi = live; if (!live) this.i = 0; this.mesh.count = live; this.mesh.visible = live > 0; if (live) this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { this.L.fill(0); }
}

// ------------------------------------------------------------------ rigid bodies
const obj3dShadow = (o) => o.userData && o.userData.shadow;
// Every body is a sphere for hits on targets, and (when half extents are known) a box for resting on the ground, so
// thrown cars tumble and settle on their wheels, side or roof instead of sinking in at an angle.
export class Phys {
  constructor(ctx, fx) { this.ctx = ctx; this.fx = fx; this.bodies = []; this.gravity = 9.8; }
  add(obj, o = {}) {
    const old = this.find(obj); if (old) this.remove(old); const u = obj.userData || {};
    const b = { obj, radius: o.radius ?? u.radius ?? 0.5, mass: o.mass ?? u.mass ?? 10, vel: o.vel ? o.vel.clone() : new V(), angVel: o.angVel ? o.angVel.clone() : new V(), bounce: o.bounce ?? 0.25, drag: o.drag ?? 0.05, groundAt: o.groundAt || null, onImpact: o.onImpact || null, onRest: o.onRest || null, life: o.life ?? Infinity, gravity: o.gravity ?? 1, half: o.half ?? u.half ?? null, center: o.center ?? u.center ?? null, ignore: o.ignore ?? u.target ?? null, hitTargets: o.hitTargets !== false, pos: new V(), q: new THREE.Quaternion(), asleep: false, alive: true, still: 0, lastT: null, cool: 0 };
    obj.updateWorldMatrix(true, false); obj.getWorldQuaternion(b.q); obj.getWorldPosition(b.pos); if (b.center) b.pos.add(_a.copy(b.center).applyQuaternion(b.q)); this.bodies.push(b); if (u.shadow) u.shadow.visible = false; return b;
  }
  find(obj) { for (let i = 0; i < this.bodies.length; i++) if (this.bodies[i].obj === obj) return this.bodies[i]; return null; }
  remove(b) { if (!b) return; if (b.isObject3D) b = this.find(b); const i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1); if (b) b.alive = false; }
  ground(b, x, z, y) { let g = null; try { g = b.groundAt ? b.groundAt(x, z, y) : this.fx.groundAt(x, z, y); } catch (e) { b.groundAt = null; } return g === null || g === undefined || !isFinite(g) ? -1e6 : g; }
  rest(b) { // support height of the oriented box (or the sphere)
    if (!b.half) return b.radius; _m3.makeRotationFromQuaternion(b.q); const e = _m3.elements; return Math.abs(e[1]) * b.half.x + Math.abs(e[5]) * b.half.y + Math.abs(e[9]) * b.half.z; }
  impact(b, speed, p, n) { if (b.onImpact && speed > 1) { try { b.onImpact(speed, p, n); } catch (e) { console.warn('phys onImpact', e); b.onImpact = null; } } }
  update(dt) {
    const T = this.ctx.targets ? this.ctx.targets() : null;
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i]; b.life -= dt; if (b.life <= 0) { this.remove(b); continue; } if (b.cool > 0) b.cool -= dt; if (b.asleep) { if (b.vel.lengthSq() > 0.05) b.asleep = false; else continue; }
      const sp = b.vel.length(), steps = Math.min(8, Math.max(1, Math.ceil(sp * dt / (b.radius * 0.7)))), h = dt / steps; let onG = false;
      for (let s = 0; s < steps; s++) {
        b.vel.y -= this.gravity * b.gravity * h; b.vel.multiplyScalar(Math.exp(-b.drag * h)); b.pos.addScaledVector(b.vel, h); const w = b.angVel.length(); if (w > 1e-3) { _q.setFromAxisAngle(_a.copy(b.angVel).divideScalar(w), w * h); b.q.premultiply(_q).normalize(); }
        const g = this.ground(b, b.pos.x, b.pos.z, b.pos.y), rh = this.rest(b);
        if (b.pos.y < g + rh) { // ground: bounce, slide, tumble in the direction of travel
          const vn = -b.vel.y; b.pos.y = g + rh; onG = true;
          if (vn > 0) { b.vel.y = vn > 0.9 ? vn * b.bounce : 0; if (vn > 1.6) { _p.set(b.pos.x, g, b.pos.z); this.impact(b, vn, _p, _n.set(0, 1, 0)); const k = 0.5 / Math.max(0.3, b.radius); b.angVel.x += (b.vel.z * k - b.angVel.x) * 0.45; b.angVel.z += (-b.vel.x * k - b.angVel.z) * 0.45; } }
          const f = Math.exp(-(b.half ? 1.9 : 0.9) * h); b.vel.x *= f; b.vel.z *= f; b.angVel.multiplyScalar(Math.exp(-2.4 * h));
        }
        if (T && b.hitTargets && sp > 1.2) for (let k = 0; k < T.length; k++) {
          const t = T[k]; if (!t || !t.alive || t === b.ignore || (t === b.lastT && b.cool > 0)) continue; const pen = this.fx.touch(t, b.pos, b.radius * 0.8, _n); if (pen <= 0) continue;
          const vn = -b.vel.dot(_n); if (vn < 0.8) continue; _p.copy(b.pos).addScaledVector(_n, -b.radius * 0.8 + pen); b.lastT = t; b.cool = t.static ? 2.5 : 0.35; this.impact(b, vn, _p, _n);
          let through = false; if (t.hit) { try { t.hit('impact', { kind: 'impact', force: vn * b.mass, speed: vn, point: _p.clone(), dir: _r.copy(b.vel).normalize().clone(), body: b }); } catch (e) { console.warn('target hit failed', e); } } through = !t.alive || (t.solid && vn * b.mass > 6000);
          if (through) b.vel.multiplyScalar(0.45); else { b.pos.addScaledVector(_n, pen); b.vel.addScaledVector(_n, vn * (1 + b.bounce)); b.vel.multiplyScalar(0.7); } b.angVel.set((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3); break;
        }
      }
      if (onG && b.vel.lengthSq() < 5 && b.half) { // roll over onto the nearest flat side
        _m3.makeRotationFromQuaternion(b.q); const e = _m3.elements; const ay = Math.abs(e[5]) * 1.25, ax = Math.abs(e[1]), az = Math.abs(e[9]) * 0.55; const c = ay >= ax && ay >= az ? 4 : ax >= az ? 0 : 8; _a.set(e[c], e[c + 1], e[c + 2]); if (_a.y < 0) _a.negate(); _b.set(0, 1, 0); _q.setFromUnitVectors(_a, _b); _q2.identity().slerp(_q, 1 - Math.exp(-7 * dt)); b.q.premultiply(_q2).normalize(); b.angVel.multiplyScalar(Math.exp(-6 * dt)); if (_a.y < 0.9995) b.still = 0; }
      if (onG && b.vel.lengthSq() < 0.06 && b.angVel.lengthSq() < 0.1) { b.still += dt; if (b.still > 0.5) { b.asleep = true; b.vel.set(0, 0, 0); b.angVel.set(0, 0, 0); if (obj3dShadow(b.obj)) { _a.set(0, 1, 0).applyQuaternion(b.q); b.obj.userData.shadow.visible = _a.y > 0.98; } if (b.onRest) { try { b.onRest(b); } catch (e) { b.onRest = null; } } } } else b.still = 0;
      this.place(b); if (b.pos.y < -4000) this.remove(b);
    }
  }
  place(b) { const o = b.obj; _p.copy(b.pos); if (b.center) _p.sub(_a.copy(b.center).applyQuaternion(b.q)); if (o.parent) { o.parent.updateWorldMatrix(true, false); _m.copy(o.parent.matrixWorld).invert(); o.position.copy(_p).applyMatrix4(_m); o.parent.getWorldQuaternion(_q2).invert(); o.quaternion.copy(b.q).premultiply(_q2); } else { o.position.copy(_p); o.quaternion.copy(b.q); } }
}
