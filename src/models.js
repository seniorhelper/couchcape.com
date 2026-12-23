/* CouchCape models: the small .glb files in assets/models/ (made from scratch by our own Blender scripts).
   Use:   import { models } from '../models.js';            (from src/levels/*)
          models.preload(['car_sedan', 'fern']);              // optional, never rejects
          const car = await models.get('car_sedan');          // Object3D, or null if the file or loader is missing
          if (car) { models.tint(car, 'paint', 0x8e1b1f); root.add(car); } else { ...procedural fallback... }
   get() returns a fresh deep clone each time; geometry and materials are SHARED, so never dispose or edit them.
   Models are in metres, Y up, origin at the base centre, front = +Z. Node names: see assets/models/index.json.
   Every clone has userData.model, .half (Vector3), .center (Vector3) and .radius from its bounding box.
   For many copies (forests, ferns, rocks) read the child meshes' geometry + material and build InstancedMeshes. */
import * as THREE from 'three';

const BASE = '../assets/models/';
const NAMES = [
  'car_sedan', 'car_taxi', 'car_van', 'car_truck',
  'tree_conifer_a', 'tree_conifer_a_far', 'tree_conifer_b', 'tree_conifer_b_far', 'tree_broadleaf', 'tree_broadleaf_far', 'fern', 'rock_a', 'rock_b', 'log_fallen', 'stump',
  'street_light', 'traffic_light', 'hydrant', 'bench', 'bin', 'mailbox', 'bus_stop', 'tram',
  'vault_door', 'teller_desk', 'brass_rail',
  'satellite', 'astronaut',
  'fishing_boat', 'lighthouse', 'buoy', 'cargo_container'
];

const cache = new Map();   // name -> Promise<source Object3D | null>
const failed = new Set();
const sources = new WeakMap(); // tinted material -> the material it was made from
const tints = new Map();       // source uuid + colour -> tinted material
let loaderPromise = null;

/* Leaf cards carry hand-set "outward" normals. three.js flips normals on back faces, which turns half of every tree
   black, so foliage materials keep the same normal on both sides. */
const FOLIAGE = ['needles', 'leaves', 'fronds', 'impostor'];
function sameNormalBothSides(m) {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
  };
  m.customProgramCacheKey = () => 'cc-foliage';
}

function loader() {
  if (!loaderPromise) {
    loaderPromise = import('../vendor/three/addons/loaders/GLTFLoader.js')
      .then((m) => new m.GLTFLoader())
      .catch((e) => { console.warn('models: loader unavailable', e && e.message); return null; });
  }
  return loaderPromise;
}

async function load(name) {
  try {
    const gl = await loader();
    if (!gl) return null;
    const gltf = await gl.loadAsync(new URL(BASE + name + '.glb', import.meta.url).href);
    const src = gltf.scene;
    src.name = name;
    src.traverse((o) => { if (o.isMesh && FOLIAGE.includes(o.material.name)) sameNormalBothSides(o.material); });
    src.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(src);
    src.userData.box = { min: box.min.toArray(), max: box.max.toArray() };
    return src;
  } catch (e) {
    failed.add(name);
    console.warn('models: could not load', name, e && e.message);
    return null;
  }
}

function source(name) {
  if (!NAMES.includes(name)) return Promise.resolve(null);
  if (!cache.has(name)) cache.set(name, load(name));
  return cache.get(name);
}

export const models = {
  list: NAMES,
  has(name) { return NAMES.includes(name) && !failed.has(name); },
  async get(name) {
    const src = await source(name);
    if (!src) return null;
    try {
      const obj = src.clone(true);
      const { min, max } = src.userData.box;
      const half = new THREE.Vector3((max[0] - min[0]) / 2, (max[1] - min[1]) / 2, (max[2] - min[2]) / 2);
      const center = new THREE.Vector3((max[0] + min[0]) / 2, (max[1] + min[1]) / 2, (max[2] + min[2]) / 2);
      obj.userData = { model: name, half, center, radius: Math.max(half.x, half.y, half.z) };
      return obj;
    } catch (e) {
      console.warn('models: clone failed', name, e && e.message);
      return null;
    }
  },
  async preload(names = NAMES) {
    await Promise.all([].concat(names).map(source));
  },
  /* Colour every material called materialName inside obj (e.g. 'paint'). Affects only this object; returns how many meshes changed.
     Tinted materials are cached per colour, so many cars of one colour share one material. */
  tint(obj, materialName, color) {
    let n = 0;
    try {
      if (!obj) return 0;
      const c = new THREE.Color(color);
      const swap = (m) => {
        if (!m || m.name !== materialName) return m;
        const base = sources.get(m) || m;
        const key = base.uuid + ':' + c.getHexString();
        let t = tints.get(key);
        if (!t) {
          t = base.clone();
          t.color.copy(c);
          sources.set(t, base);
          tints.set(key, t);
        }
        n++;
        return t;
      };
      obj.traverse((o) => {
        if (!o.isMesh) return;
        o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
      });
    } catch (e) {
      console.warn('models: tint failed', e && e.message);
    }
    return n;
  }
};

export default models;
