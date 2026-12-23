// CouchCape people (from the owner's MyLifeVR people kit): shared core (skeleton, pose buffer, mesh builder, skinned material).
// One continuous mesh per person, skinned in the vertex shader with a small uniform array
// (two bones per vertex, GLSL1 style, so it runs in WebGL1 and WebGL2). No SkinnedMesh.
import * as THREE from 'three';

export const B = {
  hips: 0, spine: 1, chest: 2, neck: 3, head: 4,
  clavL: 5, armL: 6, foreL: 7, handL: 8,
  clavR: 9, armR: 10, foreR: 11, handR: 12,
  thighL: 13, shinL: 14, footL: 15,
  thighR: 16, shinR: 17, footR: 18,
  jaw: 19, eyeL: 20, eyeR: 21, lids: 22,
  finL: 23, fin2L: 24, thumbL: 25,
  finR: 26, fin2R: 27, thumbR: 28
};
export const NB = 29;
export const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 2, 9, 10, 11, 0, 13, 14, 0, 16, 17, 4, 4, 4, 4, 8, 23, 8, 12, 26, 12];

const D2R = Math.PI / 180;

/* ---------- small quaternion helpers on flat arrays (no allocations) ---------- */
// q = q * axisRotation(axis 0|1|2, radians)
export function qMulAxis(q, o, axis, ang) {
  const h = ang * 0.5, s = Math.sin(h), c = Math.cos(h);
  const x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
  if (axis === 0) { q[o] = x * c + w * s; q[o + 1] = y * c + z * s; q[o + 2] = z * c - y * s; q[o + 3] = w * c - x * s; }
  else if (axis === 1) { q[o] = x * c - z * s; q[o + 1] = y * c + w * s; q[o + 2] = z * c + x * s; q[o + 3] = w * c - y * s; }
  else { q[o] = x * c + y * s; q[o + 1] = y * c - x * s; q[o + 2] = z * c + w * s; q[o + 3] = w * c - z * s; }
}
export function qIdent(q, o) { q[o] = 0; q[o + 1] = 0; q[o + 2] = 0; q[o + 3] = 1; }
// out = a * b
function qMul(out, oo, a, ao, b, bo) {
  const ax = a[ao], ay = a[ao + 1], az = a[ao + 2], aw = a[ao + 3];
  const bx = b[bo], by = b[bo + 1], bz = b[bo + 2], bw = b[bo + 3];
  out[oo] = aw * bx + ax * bw + ay * bz - az * by;
  out[oo + 1] = aw * by - ax * bz + ay * bw + az * bx;
  out[oo + 2] = aw * bz + ax * by - ay * bx + az * bw;
  out[oo + 3] = aw * bw - ax * bx - ay * by - az * bz;
}

/**
 * Pose buffer: one local quaternion per bone plus a root offset (meters, relative to the standing hip position).
 * The semantic setters take DEGREES. side: 0 = the person's left (+X), 1 = right (-X).
 */
export class Pose {
  constructor() {
    this.q = new Float32Array(NB * 4);
    this.root = new Float32Array(3);
    this.ground = 1;        // 1: drop/raise the body so the lowest foot touches the floor; 0: root[1] is absolute hip offset
    this.dims = null;       // rig dimensions (set by the person) for IK helpers
    this.reset();
  }
  reset() { for (let i = 0; i < NB; i++) qIdent(this.q, i * 4); this.root[0] = this.root[1] = this.root[2] = 0; this.ground = 1; return this; }
  copy(p) { this.q.set(p.q); this.root.set(p.root); this.ground = p.ground; return this; }
  // this = lerp(a, b, t), quaternions with shortest-path nlerp
  mix(a, b, t) {
    const q = this.q, qa = a.q, qb = b.q, s = 1 - t;
    for (let i = 0; i < NB * 4; i += 4) {
      const d = qa[i] * qb[i] + qa[i + 1] * qb[i + 1] + qa[i + 2] * qb[i + 2] + qa[i + 3] * qb[i + 3];
      const tb = d < 0 ? -t : t;
      const x = qa[i] * s + qb[i] * tb, y = qa[i + 1] * s + qb[i + 1] * tb, z = qa[i + 2] * s + qb[i + 2] * tb, w = qa[i + 3] * s + qb[i + 3] * tb;
      const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
      q[i] = x * l; q[i + 1] = y * l; q[i + 2] = z * l; q[i + 3] = w * l;
    }
    for (let k = 0; k < 3; k++) this.root[k] = a.root[k] * s + b.root[k] * t;
    this.ground = a.ground * s + b.ground * t;
    return this;
  }
  // raw: set bone to Rx*Ry*Rz style sequence (axis,deg pairs applied outermost first)
  set(b, a1, d1, a2, d2, a3, d3) {
    const q = this.q, o = b * 4; qIdent(q, o);
    qMulAxis(q, o, a1, d1 * D2R);
    if (a2 !== undefined) qMulAxis(q, o, a2, d2 * D2R);
    if (a3 !== undefined) qMulAxis(q, o, a3, d3 * D2R);
  }
  // add a small rotation on top of what is there (post-multiplied, local)
  add(b, axis, deg) { qMulAxis(this.q, b * 4, axis, deg * D2R); }
  hips(x, y, z, pitch = 0, yaw = 0, roll = 0) {
    this.root[0] = x; this.root[1] = y; this.root[2] = z;
    this.set(B.hips, 1, yaw, 0, pitch, 2, roll);
  }
  // forward bend (+), twist to the person's left (+), side bend toward the person's right (+)
  spine(fwd, twist = 0, side = 0) {
    this.set(B.spine, 1, twist * 0.4, 0, fwd * 0.5, 2, side * 0.5);
    this.set(B.chest, 1, twist * 0.6, 0, fwd * 0.5, 2, side * 0.5);
  }
  // nod down (+), turn to the person's left (+), tilt toward the person's right shoulder (+)
  head(nod, turn = 0, tilt = 0) {
    this.set(B.neck, 1, turn * 0.35, 0, nod * 0.4, 2, tilt * 0.4);
    this.set(B.head, 1, turn * 0.65, 0, nod * 0.6, 2, tilt * 0.6);
  }
  // shoulder: fwd = raise forward, out = raise sideways, rot = inward rotation of the upper arm;
  // elbow flexion; pron = forearm pronation (palm turns down/back); wrist flex (toward palm) and deviation (toward thumb)
  arm(side, fwd, out, rot = 0, elbow = 0, pron = 0, wflex = 0, wdev = 0) {
    const s = side ? -1 : 1, o = side ? 4 : 0;
    this.set(B.armL + o, 0, -fwd, 2, s * out, 1, -s * rot);
    this.set(B.foreL + o, 0, -elbow, 1, -s * pron * 0.5);
    this.set(B.handL + o, 1, -s * pron * 0.5, 2, -s * wflex, 0, -wdev);
  }
  // shoulder girdle: shrug up (+), roll forward (+)
  clav(side, up, fwd = 0) {
    const s = side ? -1 : 1;
    this.set(side ? B.clavR : B.clavL, 2, s * up, 1, -s * fwd);
  }
  // fingers curl 0..1 (0 = relaxed open, 1 = fist), thumb 0..1 closes toward the palm
  hand(side, curl, thumb = curl) {
    const s = side ? -1 : 1, o = side ? 3 : 0;
    this.set(B.finL + o, 2, -s * curl * 75);
    this.set(B.fin2L + o, 2, -s * curl * 85);
    this.set(B.thumbL + o, 1, -s * thumb * 35, 2, -s * thumb * 25);
  }
  // hip: fwd = thigh forward, out = to the side, rot = toes outward; knee flexion; ankle = toes up (+)
  leg(side, fwd, out = 0, rot = 0, knee = 0, ankle = 0) {
    const s = side ? -1 : 1, o = side ? 3 : 0;
    this.set(B.thighL + o, 0, -fwd, 2, s * out, 1, s * rot);
    this.set(B.shinL + o, 0, knee);
    this.set(B.footL + o, 0, -ankle);
  }
  /**
   * Sagittal two-bone leg IK. Places the ankle at (z forward, h above the floor) for a hip that is `hipY` above the floor,
   * with the foot pitched `toeUp` degrees. `out`/`rot` as in leg().
   */
  legIK(side, hipY, z, h, toeUp = 0, out = 0, rot = 0) {
    const d = this.dims, L1 = d.thigh, L2 = d.shin;
    let dy = hipY - (h + d.ankle), dz = z;
    let dist = Math.sqrt(dy * dy + dz * dz);
    const mx = (L1 + L2) * 0.9995; if (dist > mx) { const k = mx / dist; dy *= k; dz *= k; dist = mx; }
    const mn = Math.abs(L1 - L2) + 0.02; if (dist < mn) dist = mn;
    const knee = Math.PI - Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2))));
    const fwd = Math.atan2(dz, dy) + Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist))));
    const fd = fwd / D2R, kd = knee / D2R;
    this.leg(side, fd, out, rot, kd, toeUp - (fd - kd));
  }
  jaw(open) { this.set(B.jaw, 0, open); }
  eyes(yaw, pitch) { this.set(B.eyeL, 1, yaw, 0, pitch); this.set(B.eyeR, 1, yaw, 0, pitch); }
  lids(closed) { this.set(B.lids, 0, closed * 40); }
}

/**
 * Rig: rest joint positions + forward kinematics into the packed 3x4 skin matrices the shader reads.
 */
export class Rig {
  constructor(rest, dims) {
    this.rest = rest;                           // Float32Array(NB*3), model space
    this.dims = dims;                           // { thigh, shin, ankle, hipY, ... }
    this.wq = new Float32Array(NB * 4);         // world (model-space) rotations
    this.wp = new Float32Array(NB * 3);         // world (model-space) joint positions
    this.rm = new Float32Array(NB * 9);         // rotation matrices, row-major
    this.uB = new Float32Array(NB * 12);        // rows: [r00 r01 r02 tx][r10 ...][r20 ...]
    this.lift = 0;
  }
  solve(pose) {
    const { rest, wq, wp, rm, uB } = this, q = pose.q;
    for (let b = 0; b < NB; b++) {
      const p = PARENT[b], o4 = b * 4, o3 = b * 3;
      if (p < 0) {
        wq[0] = q[0]; wq[1] = q[1]; wq[2] = q[2]; wq[3] = q[3];
        wp[0] = rest[0] + pose.root[0]; wp[1] = rest[1] + pose.root[1]; wp[2] = rest[2] + pose.root[2];
      } else {
        qMul(wq, o4, wq, p * 4, q, o4);
        const m = p * 9, dx = rest[o3] - rest[p * 3], dy = rest[o3 + 1] - rest[p * 3 + 1], dz = rest[o3 + 2] - rest[p * 3 + 2];
        wp[o3] = wp[p * 3] + rm[m] * dx + rm[m + 1] * dy + rm[m + 2] * dz;
        wp[o3 + 1] = wp[p * 3 + 1] + rm[m + 3] * dx + rm[m + 4] * dy + rm[m + 5] * dz;
        wp[o3 + 2] = wp[p * 3 + 2] + rm[m + 6] * dx + rm[m + 7] * dy + rm[m + 8] * dz;
      }
      const x = wq[o4], y = wq[o4 + 1], z = wq[o4 + 2], w = wq[o4 + 3], m = b * 9;
      const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
      rm[m] = 1 - 2 * (yy + zz); rm[m + 1] = 2 * (xy - wz); rm[m + 2] = 2 * (xz + wy);
      rm[m + 3] = 2 * (xy + wz); rm[m + 4] = 1 - 2 * (xx + zz); rm[m + 5] = 2 * (yz - wx);
      rm[m + 6] = 2 * (xz - wy); rm[m + 7] = 2 * (yz + wx); rm[m + 8] = 1 - 2 * (xx + yy);
    }
    // grounding: put the lowest sole point on the floor
    let lift = 0;
    if (pose.ground) {
      const d = this.dims; let lo = 1e9;
      for (let s = 0; s < 2; s++) {
        const b = s ? B.footR : B.footL, m = b * 9, py = wp[b * 3 + 1];
        const heel = py + rm[m + 4] * -d.ankle + rm[m + 5] * -d.heel;
        const toe = py + rm[m + 4] * -d.ankle + rm[m + 5] * d.toe;
        if (heel < lo) lo = heel; if (toe < lo) lo = toe;
      }
      lift = -lo * pose.ground;
    }
    this.lift = lift;
    for (let b = 0; b < NB; b++) {
      const m = b * 9, o = b * 12, o3 = b * 3;
      wp[o3 + 1] += lift;
      const rx = rest[o3], ry = rest[o3 + 1], rz = rest[o3 + 2];
      uB[o] = rm[m]; uB[o + 1] = rm[m + 1]; uB[o + 2] = rm[m + 2]; uB[o + 3] = wp[o3] - (rm[m] * rx + rm[m + 1] * ry + rm[m + 2] * rz);
      uB[o + 4] = rm[m + 3]; uB[o + 5] = rm[m + 4]; uB[o + 6] = rm[m + 5]; uB[o + 7] = wp[o3 + 1] - (rm[m + 3] * rx + rm[m + 4] * ry + rm[m + 5] * rz);
      uB[o + 8] = rm[m + 6]; uB[o + 9] = rm[m + 7]; uB[o + 10] = rm[m + 8]; uB[o + 11] = wp[o3 + 2] - (rm[m + 6] * rx + rm[m + 7] * ry + rm[m + 8] * rz);
    }
  }
  // model-space position of a rest-space point carried by bone b
  point(b, x, y, z, out) {
    const o = b * 12, u = this.uB;
    out.x = u[o] * x + u[o + 1] * y + u[o + 2] * z + u[o + 3];
    out.y = u[o + 4] * x + u[o + 5] * y + u[o + 6] * z + u[o + 7];
    out.z = u[o + 8] * x + u[o + 9] * y + u[o + 10] * z + u[o + 11];
    return out;
  }
  // write bone b's skin transform (rest space -> posed model space) into a Matrix4
  matrix(b, m4) {
    const o = b * 12, u = this.uB, e = m4.elements;
    e[0] = u[o]; e[4] = u[o + 1]; e[8] = u[o + 2]; e[12] = u[o + 3];
    e[1] = u[o + 4]; e[5] = u[o + 5]; e[9] = u[o + 6]; e[13] = u[o + 7];
    e[2] = u[o + 8]; e[6] = u[o + 9]; e[10] = u[o + 10]; e[14] = u[o + 11];
    e[3] = 0; e[7] = 0; e[11] = 0; e[15] = 1;
    return m4;
  }
}

/* ---------- mesh builder ---------- */
/**
 * Collects vertices with all per-vertex data, then bakes one BufferGeometry.
 * Vertex record: position, uv (atlas), color rgb (baked shading), gloss, skin (bone0, bone1, weight0, bulge radius),
 * two morph deltas (smile, brow), smoothing group.
 */
export class MeshBuilder {
  constructor() {
    this.p = []; this.uv = []; this.col = []; this.skin = []; this.mA = []; this.mB = []; this.grp = []; this.idx = [];
    this.nrm = null; this.group = 0;
  }
  get count() { return this.p.length / 3; }
  get tris() { return this.idx.length / 3; }
  newGroup() { return ++this.group; }
  mark() { return { v: this.count, t: this.idx.length }; }
  /** Flip the triangles added since `mark` if they face toward the given interior point. */
  orient(mark, cx, cy, cz) {
    const p = this.p, idx = this.idx; let sum = 0;
    for (let t = mark.t; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      sum += nx * ((p[a] + p[b] + p[c]) / 3 - cx) + ny * ((p[a + 1] + p[b + 1] + p[c + 1]) / 3 - cy) + nz * ((p[a + 2] + p[b + 2] + p[c + 2]) / 3 - cz);
    }
    if (sum < 0) for (let t = mark.t; t < idx.length; t += 3) { const k = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = k; }
  }
  // returns the vertex index
  v(x, y, z, u, v, b0 = 0, b1 = 0, w0 = 1, bulge = 0, shade = 1, gloss = 0) {
    const i = this.p.length / 3;
    this.p.push(x, y, z); this.uv.push(u, v); this.col.push(shade, shade, shade, gloss);
    this.skin.push(b0, b1, w0, bulge); this.mA.push(0, 0, 0); this.mB.push(0, 0, 0); this.grp.push(this.group);
    return i;
  }
  tri(a, b, c) { if (a !== b && b !== c && a !== c) this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  /**
   * Grid of (cols+1) x (rows+1) vertices from fn(i, j) -> vertex index (call this.v inside), quads between them.
   * flip reverses winding; skip(i, j) omits a quad.
   */
  grid(cols, rows, fn, { flip = false, skip = null } = {}) {
    const ids = new Array((cols + 1) * (rows + 1));
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) ids[j * (cols + 1) + i] = fn(i, j);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      if (skip && skip(i, j)) continue;
      const a = ids[j * (cols + 1) + i], b = ids[j * (cols + 1) + i + 1], c = ids[(j + 1) * (cols + 1) + i + 1], d = ids[(j + 1) * (cols + 1) + i];
      if (flip) this.quad(a, b, c, d); else this.quad(a, d, c, b);
    }
    return ids;
  }
  // multiply baked shade of vertex i
  shade(i, k) { this.col[i * 4] *= k; this.col[i * 4 + 1] *= k; this.col[i * 4 + 2] *= k; }
  // rigid transform of a vertex range (used by accessories built around the origin)
  transform(from, to, m4) {
    const v = new THREE.Vector3();
    for (let i = from; i < to; i++) { v.set(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]).applyMatrix4(m4); this.p[i * 3] = v.x; this.p[i * 3 + 1] = v.y; this.p[i * 3 + 2] = v.z; }
  }
  // smooth normals, welded across seams by position within a smoothing group
  computeNormals() {
    const n = this.count, p = this.p, idx = this.idx;
    const acc = new Float32Array(n * 3);
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (nl < 1e-14) continue;
      nx /= nl; ny /= nl; nz /= nl;
      // angle-weighted: the result does not depend on which way a quad was split
      const wx = p[c] - p[b], wy = p[c + 1] - p[b + 1], wz = p[c + 2] - p[b + 2];
      const lu = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1, lv = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1, lw = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1;
      const aA = Math.acos(clamp((ux * vx + uy * vy + uz * vz) / (lu * lv), -1, 1));
      const aB = Math.acos(clamp(-(ux * wx + uy * wy + uz * wz) / (lu * lw), -1, 1));
      const aC = Math.PI - aA - aB;
      acc[a] += nx * aA; acc[a + 1] += ny * aA; acc[a + 2] += nz * aA;
      acc[b] += nx * aB; acc[b + 1] += ny * aB; acc[b + 2] += nz * aB;
      acc[c] += nx * aC; acc[c + 1] += ny * aC; acc[c + 2] += nz * aC;
    }
    const map = new Map(), rep = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const key = this.grp[i] + ':' + Math.round(p[i * 3] * 20000) + ',' + Math.round(p[i * 3 + 1] * 20000) + ',' + Math.round(p[i * 3 + 2] * 20000);
      const r = map.get(key);
      if (r === undefined) { map.set(key, i); rep[i] = i; }
      else { rep[i] = r; acc[r * 3] += acc[i * 3]; acc[r * 3 + 1] += acc[i * 3 + 1]; acc[r * 3 + 2] += acc[i * 3 + 2]; }
    }
    const out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = rep[i] * 3; let x = acc[r], y = acc[r + 1], z = acc[r + 2];
      const l = Math.sqrt(x * x + y * y + z * z) || 1;
      out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
    }
    this.nrm = out;
  }
  build() {
    if (!this.nrm) this.computeNormals();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.col), 4));
    g.setAttribute('aSkin', new THREE.BufferAttribute(new Float32Array(this.skin), 4));
    g.setAttribute('aMorphA', new THREE.BufferAttribute(new Float32Array(this.mA), 3));
    g.setAttribute('aMorphB', new THREE.BufferAttribute(new Float32Array(this.mB), 3));
    g.setIndex(new THREE.BufferAttribute(this.count > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    return g;
  }
}

/* ---------- skinned material ---------- */
const VERT_HEAD = `
attribute vec4 aSkin;
attribute vec3 aMorphA;
attribute vec3 aMorphB;
uniform vec4 uB[${NB * 3}];
uniform vec3 uExpr;
varying float vGloss;
vec3 pplSkinned;
`;
const VERT_SKIN = `
int pk0 = int(aSkin.x + 0.5) * 3;
int pk1 = int(aSkin.y + 0.5) * 3;
float pw = aSkin.z;
vec4 pra = uB[pk0] * pw + uB[pk1] * (1.0 - pw);
vec4 prb = uB[pk0 + 1] * pw + uB[pk1 + 1] * (1.0 - pw);
vec4 prc = uB[pk0 + 2] * pw + uB[pk1 + 2] * (1.0 - pw);
vec4 pp4 = vec4(position + aMorphA * uExpr.x + aMorphB * uExpr.y, 1.0);
pplSkinned = vec3(dot(pra, pp4), dot(prb, pp4), dot(prc, pp4));
vec3 objectNormal = vec3(dot(pra.xyz, normal), dot(prb.xyz, normal), dot(prc.xyz, normal));
float pnl = max(length(objectNormal), 1e-4);
objectNormal /= pnl;
pplSkinned += objectNormal * aSkin.w * (1.0 - min(pnl, 1.0));
#ifdef USE_COLOR_ALPHA
vGloss = color.a;
#else
vGloss = 0.0;
#endif
`;

/**
 * Phong material that skins with `rig.uB` and applies the expression morphs. One program is shared by all people.
 * gloss (vertex color alpha) scales the specular term so skin has a soft sheen and cloth stays matte.
 */
export function skinnedMaterial(map, uBones, uExpr) {
  const m = new THREE.MeshPhongMaterial({ map, vertexColors: true, specular: 0x30302e, shininess: 22 });
  m.userData.uB = { value: uBones };
  m.userData.uExpr = { value: uExpr };
  m.onBeforeCompile = sh => {
    sh.uniforms.uB = m.userData.uB;
    sh.uniforms.uExpr = m.userData.uExpr;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_HEAD)
      .replace('#include <beginnormal_vertex>', VERT_SKIN)
      .replace('#include <begin_vertex>', 'vec3 transformed = pplSkinned;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGloss;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb;')
      .replace('#include <specularmap_fragment>', 'float specularStrength = vGloss;')
      // soft skin: a little warm light wraps into the shadow side where gloss marks skin
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * vec3(0.065, 0.036, 0.028) * smoothstep(0.3, 0.6, vGloss);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'cc-person-v1';
  return m;
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const gauss = (d, r) => Math.exp(-(d * d) / (r * r));

/** Catmull-Rom through uniformly spaced samples; t in [0, n-1]. */
export function crom(arr, t) {
  const n = arr.length; if (t <= 0) return arr[0]; if (t >= n - 1) return arr[n - 1];
  const i = Math.floor(t), f = t - i;
  const p0 = arr[Math.max(0, i - 1)], p1 = arr[i], p2 = arr[i + 1], p3 = arr[Math.min(n - 1, i + 2)];
  return 0.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f);
}
