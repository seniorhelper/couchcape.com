// The cape: an 8 x 10 verlet cloth pinned to the cowl, drawn at twice that resolution with smooth folds.
// Lives in the player's seat space, so flight speed arrives as wind and turning swings it. No allocation after construction.
import * as THREE from 'three';
import { patchSuit } from './suitmat.js';

const C = 8, R = 10, N = C * R, CX = C * 2 - 1, RX = R * 2 - 1, NX = CX * RX, LEN = 1.02;
const _t = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion();

export class Cape {
  constructor(S) {
    this.p = new Float32Array(N * 3); this.o = new Float32Array(N * 3); this.pins = new Float32Array(C * 3); this.acc = 0; this.fresh = true; this.t = 0;
    this.wTop = 0.34 * S.w; this.wBot = 1.02 * S.w; this.w = S.w * (1 + 0.05 * (S.m - 1)); this.mid = new Float32Array(CX * R * 3);
    this.rx = new Float32Array(R); for (let j = 0; j < R; j++) this.rx[j] = (this.wTop + (this.wBot - this.wTop) * Math.pow(j / (R - 1), 0.7)) / (C - 1);
    this.ry = LEN / (R - 1);
    const g = this.geo = new THREE.BufferGeometry(); this.pos = new Float32Array(NX * 3); this.nor = new Float32Array(NX * 3); const bind = new Float32Array(NX * 3), idx = [];
    for (let j = 0; j < RX; j++) for (let i = 0; i < CX; i++) { const k = (j * CX + i) * 3, W = this.wTop + (this.wBot - this.wTop) * Math.pow(j / (RX - 1), 0.7); bind[k] = i / (CX - 1) * W; bind[k + 1] = j / (RX - 1) * LEN; bind[k + 2] = W; if (j < RX - 1 && i < CX - 1) { const a = j * CX + i, b = a + 1, c = a + CX, d = c + 1; idx.push(a, c, b, b, c, d); } }
    this.pa = new THREE.BufferAttribute(this.pos, 3); this.na = new THREE.BufferAttribute(this.nor, 3); this.pa.setUsage(THREE.DynamicDrawUsage); this.na.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pa); g.setAttribute('normal', this.na); g.setAttribute('aBind', new THREE.BufferAttribute(bind, 3)); g.setIndex(idx);
    const slime = S.pattern === 'slime';
    this.mat = patchSuit(new THREE.MeshStandardMaterial({ color: S.cape[0], roughness: slime ? 0.08 : 0.68, metalness: 0.02, side: THREE.DoubleSide, envMapIntensity: slime ? 1.3 : 0.7 }), { kind: 'cape', fx: slime ? 'slime' : 'none', sel: slime ? 1 : 0, bump: slime ? 0 : 0.0003, inner: S.cape[1], trim: S.cape2, rim: S.cape[1], rimK: 0.16 });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.name = 'heroCape'; this.mesh.renderOrder = slime ? 2 : 0;
    this.shadow = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x0a0818, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, toneMapped: false }));
    this.shadow.frustumCulled = false; this.shadow.matrixAutoUpdate = false; this.shadow.visible = false; this.shadow.renderOrder = 1; this.shadow.name = 'heroCapeShadow';
  }
  /** T: torso matrix (seat space), w: body width factor, wind: air speed in seat space (m/s), turn: rad/s */
  update(dt, T, w, wind, turn, calm) {
    const p = this.p, o = this.o; this.t += dt;
    for (let i = 0; i < C; i++) { // pins follow the back of the cowl
      const u = i / (C - 1), a = (u - 0.5) * 2.5, k = i * 3; _t.set(Math.sin(a) * 0.125 * w, -0.012 - 0.016 * Math.abs(a), (0.128 - 0.03 * Math.abs(a * 0.8) ** 3) * (0.6 + 0.4 * this.w)).applyMatrix4(T); this.pins[k] = _t.x; this.pins[k + 1] = _t.y; this.pins[k + 2] = _t.z;
    }
    if (this.fresh) { this.fresh = false; for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const k = (j * C + i) * 3, f = this.rx[j] / this.rx[0]; const cx = this.pins[((C >> 1) - 1) * 3]; p[k] = o[k] = cx + (this.pins[i * 3] - cx) * f; p[k + 1] = o[k + 1] = this.pins[i * 3 + 1] - j * this.ry; p[k + 2] = o[k + 2] = this.pins[i * 3 + 2] + j * 0.012; } }
    // a jump (teleport, recenter) must not whip the cloth
    if (Math.hypot(p[0] - this.pins[0], p[1] - this.pins[1], p[2] - this.pins[2]) > 0.7) { this.fresh = true; return this.update(dt, T, w, wind, turn, calm); }
    _m.copy(T).invert(); const e = _m.elements, f = T.elements;
    this.acc = Math.min(this.acc + dt, 0.05); const h = 1 / 60, sp = Math.min(1, wind.length() / 10);
    while (this.acc >= h) {
      this.acc -= h; const t = this.t, h2 = h * h, damp = 0.985;
      for (let j = 1; j < R; j++) for (let i = 0; i < C; i++) {
        const k = (j * C + i) * 3, x = p[k], y = p[k + 1], z = p[k + 2], vx = (x - o[k]) * damp, vy = (y - o[k + 1]) * damp, vz = (z - o[k + 2]) * damp, q = j / (R - 1);
        const fl = (0.5 + sp * (calm ? 5 : 13)) * q, n1 = Math.sin(t * (2 + sp * 7) - j * 0.85 + i * 0.5), n2 = Math.sin(t * (1.4 + sp * 5.3) - j * 0.6 - i * 0.9);
        const drag = 1.9, ax = drag * (wind.x - vx / h) + fl * n2 * 0.6 - turn * z * 2.2, ay = -5.6 + drag * (wind.y - vy / h) + fl * n1 * (0.25 + sp), az = drag * (wind.z - vz / h) + fl * n1 * 0.5 + turn * x * 2.2 + 0.5;
        o[k] = x; o[k + 1] = y; o[k + 2] = z; p[k] = x + vx + ax * h2; p[k + 1] = y + vy + ay * h2; p[k + 2] = z + vz + az * h2;
      }
      for (let it = 0; it < 4; it++) {
        for (let i = 0; i < C * 3; i++) p[i] = this.pins[i];
        for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const a = j * C + i; if (i < C - 1) this.link(a, a + 1, this.rx[j], j === 0); if (j < R - 1) this.link(a, a + C, this.ry, j === 0, true); }
      }
      for (let j = 1; j < R; j++) for (let i = 0; i < C; i++) { // stay behind the back: plane in torso space
        const k = (j * C + i) * 3, x = p[k], y = p[k + 1], z = p[k + 2], lz = e[2] * x + e[6] * y + e[10] * z + e[14], lx = e[0] * x + e[4] * y + e[8] * z + e[12], min = 0.152 * (0.5 + 0.5 * this.w) - Math.max(0, Math.abs(lx) - 0.17) * 0.4;
        if (lz < min) { const d = min - lz; p[k] += f[8] * d; p[k + 1] += f[9] * d; p[k + 2] += f[10] * d; }
      }
    }
    this.surface();
  }
  link(a, b, rest, topRow, vertical) {
    const p = this.p; a *= 3; b *= 3; const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; if (!vertical && d < rest && d > rest * 0.82) return; // cloth folds sideways, it only resists stretching
    const s = (d - rest) / d, A = topRow ? 0 : 0.5, B = topRow ? (vertical ? 1 : 0) : 0.5; p[a] += dx * s * A; p[a + 1] += dy * s * A; p[a + 2] += dz * s * A; p[b] -= dx * s * B; p[b + 1] -= dy * s * B; p[b + 2] -= dz * s * B;
  }
  surface() { // midpoint Catmull-Rom subdivision, first along rows, then down columns
    const p = this.p, m = this.mid, P = this.pos, Nn = this.nor, c = (v, n) => (v < 0 ? 0 : v >= n ? n - 1 : v);
    for (let j = 0; j < R; j++) for (let i = 0; i < CX; i++) { const k = (j * CX + i) * 3, i1 = i >> 1; if (!(i & 1)) { const s = (j * C + i1) * 3; m[k] = p[s]; m[k + 1] = p[s + 1]; m[k + 2] = p[s + 2]; } else { const a = (j * C + c(i1 - 1, C)) * 3, b = (j * C + i1) * 3, d = (j * C + i1 + 1) * 3, g = (j * C + c(i1 + 2, C)) * 3; for (let q = 0; q < 3; q++) m[k + q] = (p[b + q] + p[d + q]) * 0.5625 - (p[a + q] + p[g + q]) * 0.0625; } }
    for (let j = 0; j < RX; j++) { const j1 = j >> 1; for (let i = 0; i < CX; i++) { const k = (j * CX + i) * 3; if (!(j & 1)) { const s = (j1 * CX + i) * 3; P[k] = m[s]; P[k + 1] = m[s + 1]; P[k + 2] = m[s + 2]; } else { const a = (c(j1 - 1, R) * CX + i) * 3, b = (j1 * CX + i) * 3, d = ((j1 + 1) * CX + i) * 3, g = (c(j1 + 2, R) * CX + i) * 3; for (let q = 0; q < 3; q++) P[k + q] = (m[b + q] + m[d + q]) * 0.5625 - (m[a + q] + m[g + q]) * 0.0625; } } }
    for (let j = 0; j < RX; j++) for (let i = 0; i < CX; i++) { const l = (j * CX + c(i - 1, CX)) * 3, r = (j * CX + c(i + 1, CX)) * 3, u = (c(j - 1, RX) * CX + i) * 3, d = (c(j + 1, RX) * CX + i) * 3, k = (j * CX + i) * 3; const ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[u] - P[d], by = P[u + 1] - P[d + 1], bz = P[u + 2] - P[d + 2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const n = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); Nn[k] = x * n; Nn[k + 1] = y * n; Nn[k + 2] = z * n; }
    this.pa.needsUpdate = this.na.needsUpdate = true;
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); this.shadow.material.dispose(); if (this.mesh.parent) this.mesh.parent.remove(this.mesh); if (this.shadow.parent) this.shadow.parent.remove(this.shadow); }
}
