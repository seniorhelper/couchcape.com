// A few finely modelled pieces along the forest trail and stream: cut stumps, mossy logs and big ferns, where you walk close
// to them. The forest's own trees stay (they looked better side by side). Drawn only within a short walk.
import * as THREE from 'three';
import { compact, compactMaterial } from '../onedraw.js';
import { models } from '../../models.js';

export function dressForest(root, forest, land, spots) {
  const own = [], sets = []; let gone = false, fr = 0; const M = new THREE.Object3D(), U = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3(), Q = new THREE.Quaternion();
  const inst = (geo, mat, list, far) => { const m = new THREE.InstancedMesh(geo, mat, list.length), all = new Float32Array(list.length * 16); list.forEach(([x, z, ry, s, sink], i) => { const h = land.height, y = h(x, z); N.set(h(x - 0.5, z) - h(x + 0.5, z), 1, h(x, z - 0.5) - h(x, z + 0.5)).normalize(); M.position.set(x, y - sink, z); M.quaternion.setFromUnitVectors(U, N).multiply(Q.setFromAxisAngle(U, ry)); M.scale.setScalar(s); M.updateMatrix(); M.matrix.toArray(all, i * 16); }); m.count = 0; m.visible = false; m.frustumCulled = false; root.add(m); own.push(m); sets.push({ m, all, n: list.length, far: far * far }); };
  (async () => { try {
    for (const [n, far] of [['stump', 45], ['log_fallen', 55]]) { const c = await compact(n); if (gone) return; if (!c || !spots[n].length) continue; const m = compactMaterial(c, { env: 0.8 }); own.push(m); inst(c.geo, m, spots[n], far); }
    const f = await models.get('fern'); if (f && !gone) f.traverse(o => { if (o.isMesh) { const m = o.material.clone(); m.color.multiplyScalar(0.62); own.push(m); f.updateMatrixWorld(true); const g = o.geometry.clone().applyMatrix4(o.matrixWorld); own.push(g); inst(g, m, spots.fern, 28); } });
  } catch (e) { console.warn('forest models', e && e.message); } })();
  return { update(p) { if ((fr++ & 7) || !sets.length) return; for (const s of sets) { const B = s.m.instanceMatrix.array; let k = 0; for (let i = 0; i < s.n; i++) { const o = i * 16, dx = s.all[o + 12] - p.x, dy = s.all[o + 13] - p.y, dz = s.all[o + 14] - p.z; if (dx * dx + dy * dy + dz * dz > s.far) continue; for (let j = 0; j < 16; j++) B[k + j] = s.all[o + j]; k += 16; } s.m.count = k / 16; s.m.visible = k > 0; if (k) s.m.instanceMatrix.needsUpdate = true; } }, dispose() { gone = true; for (const o of own) { if (o.removeFromParent) o.removeFromParent(); if (o.dispose) o.dispose(); } } };
}
