// Parked cars for Big City. Lofted bodies from the owner's MyLifeVR vehicle kit, re-lit with a real paint material that
// reflects the sky and the dark street. Two detail levels per car; dents are cut into a private copy on impact.
import * as THREE from 'three';
import { sedan, suv, cargoVan, pickup, parkedCar, roadAtlas } from './veh/veh-road.js';
import { citify } from './shade.js';

let MAT = null, MATU = null;
export function carMaterial(U) {
  if (MAT && MATU === U) return MAT; MATU = U;
  const ph = roadAtlas().material(), m = new THREE.MeshStandardMaterial({ map: ph.map, roughnessMap: ph.specularMap, vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 1.1 }); m.name = 'city-car';
  return (MAT = citify(m, U, { key: 'car', refl: true, uniforms: { uSunC: U.uSun }, pars: 'uniform vec3 uSunC;\n', body: `
  { float sp = texture2D(roughnessMap, vRoughnessMapUv).g; float dirt = smoothstep(.75, .1, vCP.y) * .4; sp *= 1.0 - dirt; roughnessFactor = mix(.8, .07, smoothstep(.05, .5, sp)); metalnessFactor = smoothstep(.2, .7, sp) * .3;
    vec3 R = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix); float b = 1.0 - smoothstep(.12, .4, R.y + .05 * sin(atan(R.z, R.x) * 9.0)); vec3 st = R.y < 0.0 ? vec3(.1,.1,.105) : mix(vec3(.16,.17,.2), vec3(.75,.56,.38), max(0.0, -dot(normalize(R.xz + 1e-4), normalize(uSunC.xz)))); cRefl = vec4(st, b * .88); }` }));
}
const HI = { sedan, suv, van: cargoVan, truck: pickup }, LO = { sedan: 'sedan', suv: 'suv', van: null, truck: null }, CACHE = new Map();
function geos(kind, color) {
  const key = kind + color; if (CACHE.has(key)) return CACHE.get(key);
  const main = g => { let m = null; g.traverse(o => { if (o.isMesh && o.name !== 'blob-shadow' && (!m || o.geometry.attributes.position.count > m.geometry.attributes.position.count)) m = o; }); return m.geometry; };
  const hi = main(HI[kind]({ color })), lo = LO[kind] ? main(parkedCar({ kind: LO[kind], color, seed: 3 })) : hi; const e = { hi, lo }; CACHE.set(key, e); return e;
}
/** { group, mesh, mass, radius, size, dent(worldPoint), lod(distSq) } */
export function makeParkedCar(U, kind, color) {
  const g = geos(kind, color), mesh = new THREE.Mesh(g.lo, carMaterial(U)), group = new THREE.Group(); group.add(mesh); group.name = 'car-' + kind; let own = null, up = null, pane = null;
  const v = new THREE.Vector3(), c = new THREE.Vector3();
  return {
    /** The detailed model has arrived: from here on this car is that model. */
    upgrade(m) { up = m; if (!own) { mesh.geometry = m.geos[1]; mesh.material = m.mat; } if (m.clearGeo && !own) { pane = new THREE.Mesh(m.clearGeo, m.clear); mesh.add(pane); } },
    dented: () => !!own,
    group, mesh, kind, mass: kind === 'van' ? 3 : kind === 'truck' ? 2.6 : kind === 'suv' ? 2.2 : 1.8, radius: kind === 'van' ? 2.1 : 1.8,
    lod(d2) { if (pane) pane.visible = d2 < 45 * 45; if (up) { if (!own) { const w = d2 < 16 * 16 ? up.geos[0] : d2 < 34 * 34 ? up.geos[1] : up.geos[2]; if (mesh.geometry !== w) mesh.geometry = w; } return; } if (!own) { const w = d2 < 50 * 50 ? g.hi : d2 > 60 * 60 ? g.lo : mesh.geometry; if (mesh.geometry !== w) mesh.geometry = w; } },
    dent(p, force = 1) {
      if (!own) { own = (up ? up.geos[0] : g.hi).clone(); mesh.geometry = own; }
      const P = own.attributes.position, C = own.attributes.color; mesh.worldToLocal(c.copy(p)); const R = 1.15; if (c.length() > 1.6) c.setLength(1.6);
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const d = v.distanceTo(c); if (d > R) continue; const k = (1 - d / R) * 0.34 * Math.min(1.5, force), n = Math.sin(v.x * 17 + v.y * 23) * Math.cos(v.z * 19); P.setXYZ(i, v.x - v.x * k * (0.7 + n * 0.4), v.y - (v.y - 0.45) * k * (0.6 - n * 0.3), v.z - v.z * k * 0.35); const s = 1 - k * 0.9; C.setXYZ(i, C.getX(i) * s, C.getY(i) * s, C.getZ(i) * s); }
      P.needsUpdate = C.needsUpdate = true; own.computeVertexNormals();
    },
  };
}
