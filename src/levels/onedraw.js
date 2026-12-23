// Turns one of our .glb models (assets/models) into a single draw call: textured parts, painted parts and lamps all in
// one geometry with one material (see-through panes come separately). Also makes lighter copies for the distance. The
// shared model itself is never touched. Geometry made here is kept between visits, materials are per visit.
//   color = tint of the vertex, aK = (roughness, metalness, glow, 0 plain | 1 textured | 2 textured paint, tintable)
import * as THREE from 'three';
import { models } from '../models.js';
import { Cell } from './chunk.js';

const cache = new Map(), V = new THREE.Vector3(), N = new THREE.Vector3(), M4 = new THREE.Matrix4(), N3 = new THREE.Matrix3();
const f32 = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);

function collect(src, pick, at) {
  const o = { p: [], n: [], u: [], c: [], k: [], i: [] }, g = { p: [], n: [], i: [] }; let atlas = null, glass = null; src.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(((at && src.getObjectByName(at)) || src).matrixWorld).invert(), fl = src.getObjectByName('wheel_fl');
  src.traverse(m => {
    if (!m.isMesh || (pick && !pick(m))) return; const mat = m.material; let geo = m.geometry; M4.multiplyMatrices(inv, m.matrixWorld);
    // three of the wheels carry no texture places: use the front left one, turned round for the right-hand side
    if (fl && m !== fl && /^wheel_(fr|rl|rr)$/.test(m.name) && !geo.attributes.uv) { geo = fl.geometry; if (m.name.endsWith('r')) M4.multiply(new THREE.Matrix4().makeRotationY(Math.PI)); }
    N3.getNormalMatrix(M4); const P = geo.attributes.position, Q = geo.attributes.normal, U = geo.attributes.uv, clear = mat.transparent && mat.opacity < 0.9, d = clear ? g : o, base = d.p.length / 3, tex = !!mat.map && !!U, paint = mat.name === 'paint', glow = Math.max(mat.emissive.r, mat.emissive.g, mat.emissive.b) > 0.02 ? mat.emissiveIntensity : 0;
    if (mat.map && !atlas) atlas = mat; if (clear) glass = mat;
    for (let i = 0; i < P.count; i++) {
      V.fromBufferAttribute(P, i).applyMatrix4(M4); N.fromBufferAttribute(Q, i).applyMatrix3(N3).normalize(); d.p.push(V.x, V.y, V.z); d.n.push(N.x, N.y, N.z); if (clear) continue;
      d.u.push(tex ? U.getX(i) : 0, tex ? U.getY(i) : 0); d.c.push(mat.color.r, mat.color.g, mat.color.b); d.k.push(tex ? 1 : mat.roughness, tex ? 1 : mat.metalness, glow, tex ? (paint ? 2 : 1) : 0);
    }
    const I = geo.index, n = I ? I.count : P.count; for (let i = 0; i < n; i++) d.i.push(base + (I ? I.getX(i) : i));
  });
  const mk = (d, full) => { const x = new THREE.BufferGeometry(); x.setAttribute('position', f32(d.p, 3)); x.setAttribute('normal', f32(d.n, 3)); if (full) { x.setAttribute('uv', f32(d.u, 2)); x.setAttribute('color', f32(d.c, 3)); x.setAttribute('aK', f32(d.k, 4)); } x.setIndex(d.i); x.computeBoundingSphere(); x.computeBoundingBox(); return x; };
  return { geo: mk(o, true), atlas, clearGeo: g.i.length ? mk(g, false) : null, clearMat: glass };
}

/** Lighter copy: points closer than `cell` metres melt together. Flat areas, colours and texture places are respected. */
export function lighter(geo, cell) {
  const P = geo.attributes.position, Q = geo.attributes.normal, U = geo.attributes.uv, C = geo.attributes.color, K = geo.attributes.aK, I = geo.index, n = P.count;
  const cells = new Map(), corner = new Map(), cid = new Int32Array(n), vid = new Int32Array(n), sum = [], o = { p: [], n: [], u: [], c: [], k: [], i: [] }, from = [];
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = Math.round(x / cell) + ',' + Math.round(y / cell) + ',' + Math.round(z / cell); let a = cells.get(k);
    if (a === undefined) { a = sum.length; cells.set(k, a); sum.push([0, 0, 0, 0]); } const s = sum[a]; s[0] += x; s[1] += y; s[2] += z; s[3]++; cid[i] = a;
    const q = a + '|' + Math.round(Q.getX(i) * 1.3) + Math.round(Q.getY(i) * 1.3) + Math.round(Q.getZ(i) * 1.3) + '|' + (K.getW(i) ? 't' + Math.round(U.getX(i) * 14) + ',' + Math.round(U.getY(i) * 14) : 'c' + C.getX(i).toFixed(2) + C.getY(i).toFixed(2)) + K.getW(i);
    let b = corner.get(q); if (b === undefined) { b = from.length; corner.set(q, b); from.push(i); o.n.push(0, 0, 0); } vid[i] = b; o.n[b * 3] += Q.getX(i); o.n[b * 3 + 1] += Q.getY(i); o.n[b * 3 + 2] += Q.getZ(i);
  }
  from.forEach((i, b) => { const s = sum[cid[i]]; o.p.push(s[0] / s[3], s[1] / s[3], s[2] / s[3]); const l = Math.hypot(o.n[b * 3], o.n[b * 3 + 1], o.n[b * 3 + 2]) || 1; for (let k = 0; k < 3; k++) o.n[b * 3 + k] /= l; o.u.push(U.getX(i), U.getY(i)); o.c.push(C.getX(i), C.getY(i), C.getZ(i)); o.k.push(K.getX(i), K.getY(i), K.getZ(i), K.getW(i)); });
  const seen = new Set();
  for (let t = 0; t < I.count; t += 3) {
    const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2), x = cid[a], y = cid[b], z = cid[c]; if (x === y || y === z || z === x) continue;
    const lo = Math.min(x, y, z), rot = lo === x ? x + ',' + y + ',' + z : lo === y ? y + ',' + z + ',' + x : z + ',' + x + ',' + y; if (seen.has(rot)) continue; seen.add(rot); o.i.push(vid[a], vid[b], vid[c]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', f32(o.p, 3)); g.setAttribute('normal', f32(o.n, 3)); g.setAttribute('uv', f32(o.u, 2)); g.setAttribute('color', f32(o.c, 3)); g.setAttribute('aK', f32(o.k, 4)); g.setIndex(o.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
/** Same geometry with the paint in another colour (all other buffers shared). */
export function painted(geo, hex) {
  const g = new THREE.BufferGeometry(), C = geo.attributes.color, K = geo.attributes.aK, a = C.array.slice(), c = new THREE.Color(hex); for (const k in geo.attributes) if (k !== 'color') g.setAttribute(k, geo.attributes[k]);
  for (let i = 0; i < C.count; i++) if (K.getW(i) > 1.5) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setIndex(geo.index); g.boundingSphere = geo.boundingSphere; g.boundingBox = geo.boundingBox; return g;
}

/** pick(mesh) keeps only some parts (give a key with it); at = name of the part whose own origin to use.
 *  name -> { geo, lod(cell), clearGeo, clearMat, atlas, half, center, radius } or null when the model is missing. */
export async function compact(name, pick = null, key = '', at = '') {
  const id = name + key; if (cache.has(id)) return cache.get(id); const src = await models.get(name); if (!src || cache.has(id)) return cache.get(id) || null;
  const { half, center, radius } = src.userData, r = collect(src, pick, at), lods = new Map(); if (!r.atlas) return null;
  const c = { name, ...r, half, center, radius, lod(cell) { if (!lods.has(cell)) lods.set(cell, lighter(r.geo, cell)); return lods.get(cell); } }; cache.set(id, c); return c;
}

/** One material for a compact model. More shader work (city shadows and so on) can be patched on top afterwards. */
export function compactMaterial(c, { env = 1, glow = 1 } = {}) {
  const a = c.atlas, orm = !!a.roughnessMap, m = new THREE.MeshStandardMaterial({ map: a.map, roughnessMap: a.roughnessMap, metalnessMap: a.metalnessMap, normalMap: a.normalMap, vertexColors: true, roughness: orm ? 1 : a.roughness, metalness: a.metalnessMap ? 1 : a.metalness, envMapIntensity: env });
  m.name = 'model-' + c.name; if (a.normalMap) m.normalScale.copy(a.normalScale); m.userData.envBase = env; m.customProgramCacheKey = () => 'onedraw' + (orm ? 1 : 0);
  m.onBeforeCompile = sh => {
    sh.uniforms.uGlowK = { value: glow };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aK; varying vec4 vK;').replace('#include <color_vertex>', '#include <color_vertex>\nvK = aK;\n#ifdef USE_INSTANCING_COLOR\n vColor.rgb = color.rgb * (aK.w > 1.5 ? instanceColor.rgb : vec3(1.0));\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vK; uniform float uGlowK;')
      .replace('#include <normal_fragment_maps>', 'if (vK.w < .5) { diffuseColor.rgb = vColor.rgb; roughnessFactor = vK.x; metalnessFactor = vK.y; }\n#include <normal_fragment_maps>')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vK.z * uGlowK;')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>' + (orm ? '\n{ float ao = vK.w > .5 ? texture2D(roughnessMap, vRoughnessMapUv).r : 1.0; reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= mix(ao, 1.0, .4); }' : ''));
  };
  return m;
}
export function clearMaterial(c) { const s = c.clearMat, m = new THREE.MeshStandardMaterial({ color: s.color, roughness: s.roughness, metalness: s.metalness, transparent: true, opacity: s.opacity, side: THREE.DoubleSide, depthWrite: false }); m.name = 'model-glass'; return m; }

/** Ready-made object: full model near, lighter copy beyond `far` metres, glass only near. turn/lift/size place the model on the
 *  origin its stand-in used. All meshes are ours to dispose. null when the model is missing. */
export async function modelObject(name, { far = 40, cell = 0.03, turn = 0, lift = 0, size = 1, hex = null, pick, key, at, env = 1, glow = 1, mat = null } = {}) {
  const c = await compact(name, pick, key, at); if (!c) return null; const p = g => (hex === null ? g : painted(g, hex)), m = mat || compactMaterial(c, { env, glow });
  const hi = new THREE.Mesh(p(c.geo), m), lo = new THREE.Mesh(p(c.lod(c.geo.boundingSphere.radius * cell)), m), g = new THREE.Group(); if (c.clearGeo) hi.add(new THREE.Mesh(c.clearGeo, clearMaterial(c)));
  g.add(new Cell(hi, lo, far)); g.rotation.y = turn; g.position.y = lift; g.scale.setScalar(size); g.name = 'model-' + name; g.userData.mat = m; g.userData.c = c; return g;
}
