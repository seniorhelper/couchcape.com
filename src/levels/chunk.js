// Cost savers shared by the levels: cut big merged meshes and instance lists into pieces the camera can skip. Nothing is
// thinned or simplified here, so the picture is identical; only what is out of view stops being drawn.
import * as THREE from 'three';

const sphereOf = (g, P, n, at) => {
  const b = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 0; i < n; i++) b.expandByPoint(v.fromBufferAttribute(P, at(i)));
  const s = new THREE.Sphere(); b.getCenter(s.center); let r = 0; for (let i = 0; i < n; i++) r = Math.max(r, s.center.distanceToSquared(v.fromBufferAttribute(P, at(i)))); s.radius = Math.sqrt(r); g.boundingSphere = s; g.boundingBox = b; return g;
};

/** Cut one geometry by triangle: key(x, y, z of the triangle centre) -> any value. Indexed pieces share their vertex buffers. */
export function splitGeometry(geo, key) {
  const P = geo.attributes.position, I = geo.index, n = (I ? I.count : P.count) / 3, lists = new Map(), at = i => (I ? I.getX(i) : i);
  for (let t = 0; t < n; t++) { const a = at(t * 3), b = at(t * 3 + 1), c = at(t * 3 + 2), k = key((P.getX(a) + P.getX(b) + P.getX(c)) / 3, (P.getY(a) + P.getY(b) + P.getY(c)) / 3, (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3); let l = lists.get(k); if (!l) lists.set(k, l = []); l.push(t); }
  if (lists.size < 2) { if (!geo.boundingSphere) geo.computeBoundingSphere(); return [geo]; }
  const out = [];
  for (const l of lists.values()) {
    const g = new THREE.BufferGeometry();
    if (I) { const ix = new (P.count > 65535 ? Uint32Array : Uint16Array)(l.length * 3); l.forEach((t, i) => { for (let k = 0; k < 3; k++) ix[i * 3 + k] = I.getX(t * 3 + k); }); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(new THREE.BufferAttribute(ix, 1)); sphereOf(g, P, ix.length, i => ix[i]); }
    else { for (const k in geo.attributes) { const A = geo.attributes[k], s = A.itemSize * 3, a = new A.array.constructor(l.length * s); l.forEach((t, i) => a.set(A.array.subarray(t * s, t * s + s), i * s)); g.setAttribute(k, new THREE.BufferAttribute(a, A.itemSize, A.normalized)); } sphereOf(g, g.attributes.position, l.length * 3, i => i); }
    out.push(g);
  }
  return out;
}
const like = (m, o) => { m.name = o.name; m.renderOrder = o.renderOrder; m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.matrixAutoUpdate = o.matrixAutoUpdate; m.updateMatrix(); m.userData = { ...o.userData }; m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.frustumCulled = true; return m; };
/** Mesh -> several meshes with the same material and transform, each culled on its own. */
export const splitMesh = (mesh, key) => splitGeometry(mesh.geometry, key).map(g => like(new THREE.Mesh(g, mesh.material), mesh));
/** InstancedMesh -> several, by instance position. pad = extra metres of bounds for shader sway. */
export function splitInstanced(im, key, pad = 1) {
  const lists = new Map(), A = im.instanceMatrix.array, C = im.instanceColor && im.instanceColor.array; for (let i = 0; i < im.count; i++) { const o = i * 16, k = key(A[o + 12], A[o + 13], A[o + 14]); if (!lists.has(k)) lists.set(k, []); lists.get(k).push(i); }
  return [...lists.values()].map(l => { const m = new THREE.InstancedMesh(im.geometry, im.material, l.length); l.forEach((s, i) => m.instanceMatrix.array.set(A.subarray(s * 16, s * 16 + 16), i * 16)); if (C) { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(l.length * 3), 3); l.forEach((s, i) => m.instanceColor.array.set(C.subarray(s * 3, s * 3 + 3), i * 3)); } like(m, im); m.computeBoundingSphere(); m.boundingSphere.radius += pad; return m; });
}
/** Ready-made keys: pie slices round a centre (with an inner disc), or square cells. */
export const slices = (n, r0 = 0, x = 0, z = 0) => (px, py, pz) => (Math.hypot(px - x, pz - z) < r0 ? -1 : Math.floor((Math.atan2(pz - z, px - x) / 6.28319 + 1) * n) % n);
export const cells = (size, x = 0, z = 0) => (px, py, pz) => Math.floor((px - x) / size) * 1000 + Math.floor((pz - z) / size);
const _c = new THREE.Vector3(), _w = new THREE.Vector3();
/** Two versions of the same piece: the light one takes over once the camera is more than `far` metres from its edge. */
export class Cell extends THREE.Object3D {
  constructor(hi, lo, far = 80, sphere = hi.boundingSphere || hi.geometry.boundingSphere) { super(); this.isLOD = true; this.autoUpdate = true; this.hi = hi; this.lo = lo; this.far = far; this.sphere = sphere.clone(); lo.visible = false; this.add(hi, lo); this.matrixAutoUpdate = false; }
  update(camera) { const d = _c.setFromMatrixPosition(camera.matrixWorld).distanceTo(_w.copy(this.sphere.center).applyMatrix4(this.matrixWorld)) - this.sphere.radius, low = d > this.far + (this.lo.visible ? -8 : 0); this.lo.visible = low; this.hi.visible = !low; }
}
