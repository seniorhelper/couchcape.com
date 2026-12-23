// CouchCape metro kit (from the owner's MyLifeVR kit) utilities shared by every builder (kit, people, lives).
// Pure three.js r160. No network, no external assets. Works in WebGL1 and WebGL2.
import * as THREE from 'three';

/** Deterministic random generator (mulberry32). Use this, never Math.random, when building scenes. */
export function rng(seed = 1) {
  let a = (seed >>> 0) || 1;
  const f = () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * f());
  f.pick = arr => arr[Math.floor(f() * arr.length)];
  f.sign = () => (f() < 0.5 ? -1 : 1);
  return f;
}

/** Stable string hash to seed rng(). */
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Create a 2D canvas (power-of-two sizes please). */
export function makeCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

const texCache = new Map();
let anisoCap = 8;
/** Upper limit for texture anisotropy (a quality setting: 2 on the lowest tier, 8 normally). Applies to textures made after the call. */
export function setAnisoCap(n) { anisoCap = Math.max(1, n | 0); }
/**
 * Cached canvas texture. `draw(ctx2d, w, h)` paints it once per key.
 * opts: { size=512, w, h, repeat=[1,1], srgb=true, aniso=4, wrap=true }
 */
export function canvasTexture(key, draw, opts = {}) {
  if (key && texCache.has(key)) return texCache.get(key);
  const w = opts.w || opts.size || 512, h = opts.h || opts.size || 512;
  const c = makeCanvas(w, h);
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  if (opts.wrap !== false) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  if (opts.repeat) t.repeat.set(opts.repeat[0], opts.repeat[1]);
  t.anisotropy = Math.min(anisoCap, opts.aniso ?? 4);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  if (key) texCache.set(key, t);
  return t;
}

/** Merge BufferGeometries that share the same attribute set (position/normal/uv[/color]). Non-indexed output is avoided: indices are kept. */
export function mergeGeometries(geos) {
  if (!geos.length) return new THREE.BufferGeometry();
  const names = Object.keys(geos[0].attributes).filter(n => geos.every(g => g.attributes[n]));
  let vCount = 0, iCount = 0;
  for (const g of geos) { vCount += g.attributes.position.count; iCount += g.index ? g.index.count : g.attributes.position.count; }
  const out = new THREE.BufferGeometry();
  const arrays = {};
  for (const n of names) arrays[n] = new Float32Array(vCount * geos[0].attributes[n].itemSize);
  const index = vCount > 65535 ? new Uint32Array(iCount) : new Uint16Array(iCount);
  let vo = 0, io = 0;
  for (const g of geos) {
    const count = g.attributes.position.count;
    for (const n of names) {
      const a = g.attributes[n], size = a.itemSize, dst = arrays[n];
      if (a.isInterleavedBufferAttribute || a.normalized || !(a.array instanceof Float32Array)) {
        for (let i = 0; i < count; i++) for (let k = 0; k < size; k++) dst[(vo + i) * size + k] = a.getComponent(i, k);
      } else dst.set(a.array.subarray(0, count * size), vo * size);
    }
    if (g.index) { const src = g.index.array; for (let i = 0; i < src.length; i++) index[io + i] = src[i] + vo; io += src.length; }
    else { for (let i = 0; i < count; i++) index[io + i] = vo + i; io += count; }
    vo += count;
  }
  for (const n of names) out.setAttribute(n, new THREE.BufferAttribute(arrays[n], geos[0].attributes[n].itemSize));
  out.setIndex(new THREE.BufferAttribute(index, 1));
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}

/**
 * Collapse every static Mesh under `root` into one Mesh per material (bakes world transforms).
 * Skips InstancedMesh, anything with userData.dynamic === true (and its children), Lines, Points, Sprites.
 * Returns a new Group. The source is left untouched (dispose it or drop it yourself).
 * Use for scenery: it is the main tool for staying under the draw-call budget.
 */
export function mergeByMaterial(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const out = new THREE.Group();
  out.name = (root.name || 'merged') + '-merged';
  const m4 = new THREE.Matrix4();
  const moved = [];
  const walk = (o, dyn) => {
    if (o.userData && o.userData.dynamic) dyn = true;
    if (o.visible === false) return;
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !dyn && !Array.isArray(o.material)) {
      const g = o.geometry.clone();
      m4.multiplyMatrices(inv, o.matrixWorld);
      g.applyMatrix4(m4);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'uv' && n !== 'color') g.deleteAttribute(n);
      const hasColor = !!g.attributes.color;
      const key = o.material.uuid + (hasColor ? ':c' : '') + ':' + (o.renderOrder || 0);
      if (!buckets.has(key)) buckets.set(key, { mat: o.material, geos: [], ro: o.renderOrder || 0 });
      buckets.get(key).geos.push(g);
    } else if (o !== root && (dyn || o.isInstancedMesh || o.isLine || o.isPoints || o.isSprite || o.isLight)) {
      // dynamic / special objects are moved as they are (references stay valid), transform baked relative to root
      m4.multiplyMatrices(inv, o.matrixWorld);
      moved.push([o, m4.clone()]);
      return;
    }
    for (const c of o.children) walk(c, dyn);
  };
  walk(root, false);
  for (const { mat, geos, ro } of buckets.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
    mesh.renderOrder = ro;
    for (const g of geos) g.dispose();
    out.add(mesh);
  }
  for (const [obj, mat] of moved) { mat.decompose(obj.position, obj.quaternion, obj.scale); out.add(obj); }
  return out;
}

/** Soft round "blob" contact shadow (a flat decal). Cheap stand-in for real-time shadows. */
export function blobShadow(radiusX = 0.5, radiusZ = radiusX, opacity = 0.35) {
  const tex = canvasTexture('blob-shadow', (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.55, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  }, { size: 128, wrap: false, srgb: false });
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity, depthWrite: false, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  );
  m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.renderOrder = 1;
  m.name = 'blob-shadow';
  return m;
}

/** Count triangles + meshes under an object (for budgets). */
export function stats(root) {
  let tris = 0, meshes = 0;
  root.traverse(o => {
    if (!o.isMesh || o.visible === false) return;
    meshes++;
    const g = o.geometry; const n = g.index ? g.index.count : g.attributes.position.count;
    tris += (n / 3) * (o.isInstancedMesh ? o.count : 1);
  });
  return { tris: Math.round(tris), meshes };
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => t * t * (3 - 2 * t);
