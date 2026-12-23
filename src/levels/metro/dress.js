// Swaps the city's stand-in shapes for the detailed models once they have loaded: cars, tram, street furniture, and the
// bank's vault door, teller desks and rope rails. Anything that fails to load simply keeps its stand-in.
// Detail rule: full model close to you, a lighter copy of the same model further off, so nothing changes shape on approach.
import * as THREE from 'three';
import { compact, compactMaterial, clearMaterial, painted } from '../onedraw.js';
import { citify } from './shade.js';
import { Prop } from './props.js';

const PAINT = [0x8e9499, 0x14171b, 0x17294a, 0xd9d8d2, 0x7c1518, 0x3c4146, 0x1f4a6b, 0x24453a, 0x5d3a26];
const STREET = { key: 'model', refl: true, pars: 'uniform vec3 uSunC;\n', body: `
  { float dirt = smoothstep(.6, .05, vCP.y) * .3; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16,.145,.125), dirt); roughnessFactor = mix(roughnessFactor, .85, dirt);
    vec3 R = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix); float b = 1.0 - smoothstep(.12, .4, R.y + .05 * sin(atan(R.z, R.x) * 9.0)); vec3 st = R.y < 0.0 ? vec3(.1,.1,.105) : mix(vec3(.16,.17,.2), vec3(.75,.56,.38), max(0.0, -dot(normalize(R.xz + 1e-4), normalize(uSunC.xz)))); cRefl = vec4(st, b * .88); }` };

export async function dressCity(k) {
  const { U, cars, tramG, tramMesh, fields, inst, drop, lampP, signalP, benchP, binP, hydP, stopP, mailP, bank, alive, disposers } = k;
  const own = new Set(), street = (c, local, o = {}) => { const m = citify(compactMaterial(c, o), U, { ...STREET, local, uniforms: { uSunC: U.uSun } }); own.add(m); return m; }, glass = (c, local) => { const m = citify(clearMaterial(c), U, { key: 'mglass', local }); own.add(m); return m; };
  disposers.push(() => own.forEach(m => m.dispose())); const step = async f => { if (!alive()) return; try { await f(); } catch (e) { console.warn('city model', e && e.message); } };

  await step(async () => { // cars
    const M = {}; for (const n of ['car_sedan', 'car_taxi', 'car_van', 'car_truck']) { const c = await compact(n); if (c) M[n] = { c, mat: street(c, false), clear: c.clearGeo ? glass(c, false) : null, tint: new Map() }; } if (!alive()) return;
    cars.forEach((car, i) => { const n = car.kind === 'van' ? 'car_van' : car.kind === 'truck' ? 'car_truck' : i % 3 === 1 ? 'car_taxi' : 'car_sedan', m = M[n]; if (!m) return; const hex = n === 'car_taxi' ? 0xd98e06 : PAINT[(i * 4 + 1) % PAINT.length];
      let g = m.tint.get(hex); if (!g) { const p = x => (hex === null ? x : painted(x, hex)), r = m.c.geo.boundingSphere.radius; g = [p(m.c.geo), p(m.c.lod(r * 0.03)), p(m.c.lod(r * 0.07))]; m.tint.set(hex, g); }
      k.carReady(car, { geos: g, mat: m.mat, clearGeo: m.c.clearGeo, clear: m.clear, half: m.c.half, center: m.c.center, kind: n.slice(4) }); (m.list || (m.list = [])).push(car); car.tint = new THREE.Color(hex); });
    // parked cars further off: one batch per model. A car leaves the batch the moment it is close, lifted or dented.
    const R0 = 38 * 38, R1 = 90 * 90, far = Object.values(M).filter(m => m.list).map(m => ({ list: m.list, ims: [0.07, 0.12].map(q => { const im = new THREE.InstancedMesh(m.c.lod(m.c.geo.boundingSphere.radius * q), m.mat, m.list.length); im.setColorAt(0, m.list[0].tint); im.name = 'cars-far'; im.frustumCulled = false; im.count = 0; k.root.add(im); return im; }), n: [0, 0] }));
    k.lods.push(h => { for (const { ims, list, n } of far) { n[0] = n[1] = 0; for (const c of list) { const d2 = c.group.position.distanceToSquared(h), on = !c.lifted && c.group.parent === k.root && !c.dented() && d2 > R0; if (!on && !c.mesh.visible) c.lod(d2); c.mesh.visible = !on; if (!on) continue; const q = d2 > R1 ? 1 : 0; c.group.updateMatrix(); ims[q].setMatrixAt(n[q], c.group.matrix); ims[q].setColorAt(n[q]++, c.tint); } for (let q = 0; q < 2; q++) { const im = ims[q]; im.count = n[q]; im.visible = n[q] > 0; if (n[q]) im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true; } } });
  });
  await step(async () => {
    const c = await compact('tram'); if (!c || !alive()) return; const r = c.geo.boundingSphere.radius, near = c.geo, far = c.lod(r * 0.03), mesh = new THREE.Mesh(near, street(c, false)); mesh.name = 'tram'; const pane = c.clearGeo && new THREE.Mesh(c.clearGeo, glass(c, false)); if (pane) mesh.add(pane);
    tramG.add(mesh); tramG.remove(tramMesh); tramMesh.geometry.dispose(); k.lods.push(h => { const f = tramG.position.distanceToSquared(h) > 45 * 45; mesh.geometry = f ? far : near; if (pane) pane.visible = !f; });
  });
  /** near + far lists for one model. turn: quarter turns so its arm or front matches the old stand-in. */
  const place = async (name, list, old, f, { near = 24, far = 90, cell = 0.03, turn = 0, size = 1, pick = null, key = '', parent, mat, at } = {}) => {
    const c = await compact(name, pick, key, at); if (!c || !alive()) return null; const fix = g => { if (!turn && size === 1) return g; const x = g.clone(); x.rotateY(turn).scale(size, size, size); x.computeBoundingSphere(); return x; }, m = mat ? mat(c) : street(c, true); if (mat) own.add(m);
    const hi = fix(c.geo), lo = fix(c.lod(c.geo.boundingSphere.radius * cell)); if (old) drop(old); const a = inst(hi, m, list, name + key, f, near, { parent }), b = inst(lo, m, list, name + key + '-far', f, far, { min: near, parent }); let pane = null; if (c.clearGeo) pane = inst(fix(c.clearGeo), mat ? clearMaterial(c) : glass(c, true), list, name + '-glass', f, near * 1.5, { parent }); return { c, a, b, pane, hi, lo };
  };
  const gen = (o, p) => { o.position.set(p[0], p[1], p[2]); o.rotation.y = p[3] || 0; }, post = (o, p) => { o.position.set(p[0], 0.15, p[1]); o.rotation.y = p[2]; }, Q = Math.PI / 2;
  await step(() => place('street_light', lampP, 'lamps', post, { near: 26, far: 130, turn: Q, size: 1.12 }));
  await step(async () => { // the two streets of a crossing take turns: green, amber, red
    const at = [signalP.filter(p => Math.abs(Math.sin(p[2])) < 0.5), signalP.filter(p => Math.abs(Math.sin(p[2])) > 0.5)], sets = {}; for (const s of ['green', 'amber', 'red']) { const c = await compact('traffic_light', m => { const t = /light_(red|amber|green)/.exec(m.material.name + ' ' + m.name); return !t || t[1] === s; }, '-' + s); if (!c) return; sets[s] = [c.geo, c.lod(c.geo.boundingSphere.radius * 0.03)]; } if (!alive()) return;
    const mat = street(await compact('traffic_light', null, '-green'), true, { glow: 1.4 }); drop('signals'); const fs = at.map((l, i) => [inst(sets.red[0], mat, l, 'signals' + i, post, 26), inst(sets.red[1], mat, l, 'signals-far' + i, post, 115, { min: 26 })]);
    let last = ''; k.lods.push((h, t) => { const u = t % 30, s = [u < 12 ? 'green' : u < 15 ? 'amber' : 'red', u < 15 ? 'red' : u < 27 ? 'green' : 'amber']; if (s.join() === last) return; last = s.join(); fs.forEach((f, i) => f.forEach((m, j) => { m.geometry = sets[s[i]][j]; })); });
  });
  await step(() => place('bench', benchP, 'benches', gen, { near: 12, far: 75 })); await step(() => place('bin', binP, 'bins', gen, { near: 10, far: 65, cell: 0.045 })); await step(() => place('hydrant', hydP, 'hydrants', gen, { near: 12, far: 60, cell: 0.07 }));
  await step(() => place('mailbox', mailP, null, gen, { near: 14, far: 70, cell: 0.05 })); await step(() => place('bus_stop', stopP, null, gen, { near: 22, far: 130 }));

  /* ---- the bank ---- */
  const room = o => c => bank.light(compactMaterial(c, o), c.name);
  await step(async () => { const d = await place('teller_desk', bank.desks, null, gen, { near: 7, far: 70, cell: 0.015, parent: bank.inside, mat: room() }); if (!d) return; bank.counters.forEach(m => { m.visible = false; });
    const m = new THREE.InstancedMesh(d.c.lod(d.c.geo.boundingSphere.radius * 0.03), d.a.material, bank.desks.length), o = new THREE.Object3D(); bank.desks.forEach((p, i) => { gen(o, p); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.name = 'desk-mirror'; m.frustumCulled = false; bank.mirror.add(m); });
  await step(async () => { const d = await place('brass_rail', bank.rails, null, gen, { near: 8, far: 60, cell: 0.03, parent: bank.inside, mat: room() }); if (d) bank.ropes.forEach(m => { m.visible = false; }); });
  await step(async () => {
    const under = n => o => { for (let a = o; a; a = a.parent) if (a.name === n) return true; return false; }, isD = under('door'), isW = under('wheel_handle'); const F = await compact('vault_door', m => !isD(m), '-frame'), D = await compact('vault_door', m => isD(m) && !isW(m), '-door', 'door'), W = await compact('vault_door', isW, '-wheel', 'wheel_handle'); if (!F || !D || !W || !alive()) return;
    const mat = bank.light(compactMaterial(F), F.name + 'free', false), matB = bank.plain(); own.add(mat); own.add(matB); const S = 1.64, g = new THREE.Group(), frame = new THREE.Mesh(F.geo, mat), door = new THREE.Mesh(D.geo, mat), wheel = new THREE.Mesh(W.geo, mat); g.name = 'vault-door'; g.scale.setScalar(S); g.rotation.y = -Q; g.position.set(bank.V - 0.02, bank.vy - 1.62 * S, -50); door.position.set(-1.44, 0, 0.30); wheel.position.set(1.44, 1.62, 0.14); door.add(wheel); g.add(frame, door);
    if (D.clearGeo) door.add(new THREE.Mesh(D.clearGeo, glass(D, false)));
    // the inner face, seen once the door stands open: stepped plate, bolt ring and bolt-work
    const b = new Prop(), z0 = D.geo.boundingBox.min.z, cx = 1.44, cy = 1.62, ring = (r, n, fn) => { for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 6.28318; fn(cx + Math.cos(a) * r, cy + Math.sin(a) * r, a); } };
    b.set(0x8d949a, 0.34, 0.9).rod(cx, cy, z0 + 0.01, cx, cy, z0 - 0.05, 1.06, 1.0, 48, true).set(0x5a6066, 0.4, 0.9).rod(cx, cy, z0 - 0.05, cx, cy, z0 - 0.075, 0.8, 0.78, 48, true); ring(1.15, 20, (x, y) => b.set(0xb9c0c6, 0.25, 0.95).rod(x, y, z0 + 0.01, x, y, z0 - 0.03, 0.035, 0.03, 10, true));
    ring(0.62, 8, (x, y, a) => { b.set(0xb9c0c6, 0.22, 0.95).rod(cx + Math.cos(a) * 0.22, cy + Math.sin(a) * 0.22, z0 - 0.11, cx + Math.cos(a) * 0.96, cy + Math.sin(a) * 0.96, z0 - 0.11, 0.035, 0.035, 10, true).set(0xa8772e, 0.3, 0.9).cbox(cx + Math.cos(a) * 0.7, cy + Math.sin(a) * 0.7, z0 - 0.1, 0.1, 0.16, 0.09, 0, 0, a); }); b.set(0xa8772e, 0.28, 0.9).rod(cx, cy, z0 - 0.07, cx, cy, z0 - 0.17, 0.26, 0.22, 28, true);
    door.add(new THREE.Mesh(b.build(), matB));
    bank.inside.add(g); bank.oldDoor.forEach(m => { m.visible = false; }); const twin = g.clone(); bank.mirror.add(twin); const d2 = twin.children[1], w2 = d2.children.find(x => x.geometry === W.geo); k.vault({ open(u) { const spin = Math.min(1, u / 0.35), sw = Math.max(0, (u - 0.3) / 0.7), e = sw * sw * (3 - 2 * sw); wheel.rotation.z = w2.rotation.z = spin * spin * (3 - 2 * spin) * 7; door.rotation.y = d2.rotation.y = -1.95 * e; } });
  });
}
