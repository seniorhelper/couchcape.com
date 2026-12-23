// The condemned tower: 13 storeys of real facade panels (instanced), slabs and core. Damage knocks panels loose where the
// hit lands, unsupported panels follow a moment later, then the whole frame pancakes from the bottom in a dust cloud.
import * as THREE from 'three';
import { Prop } from './props.js';
import { citify, textureSets, mulberry } from './shade.js';

const FLOORS = 13, FH = 3.9, BAYS = 6, BW = 3.7, HALF = BAYS * BW / 2, G = 9.8;
function panelGeo() { // centred panel, outside = +z, origin at the middle
  const p = new Prop(), w = BW / 2, h = FH / 2; p.set(0xa89f92, 0.9);
  p.box(-w, -h, -0.13, w, -h + 0.95, 0.12).box(-w, h - 0.5, -0.13, w, h, 0.12).box(-w, -h + 0.95, -0.13, -w + 0.55, h - 0.5, 0.12).box(w - 0.55, -h + 0.95, -0.13, w, h - 0.5, 0.12);
  p.set(0x8d8478, 0.9).box(-w + 0.4, -h + 0.86, 0.12, w - 0.4, -h + 0.98, 0.26); p.set(0x3c3f40, 0.55, 0.4).box(-0.04, -h + 0.95, -0.04, 0.04, h - 0.5, 0.02).box(-w + 0.55, 0.45, -0.04, w - 0.55, 0.52, 0.02);
  const o = p.n; p.set(0x0c1013, 0.12, 0.1); // broken glass: jagged left-over shards
  const sh = (pts) => { p.q.quad(...pts, [0, 0, 1], [[0, 0], [0, 0], [0, 0], [0, 0]], p.col); }; const b = -h + 0.95, t = h - 0.5, l = -w + 0.55, r = w - 0.55;
  sh([[l, b, -0.02], [-0.04, b, -0.02], [-0.3, b + 0.5, -0.02], [l, b + 1.1, -0.02]]); sh([[0.04, b, -0.02], [r, b, -0.02], [r, b + 0.45, -0.02], [0.3, b + 0.25, -0.02]]); sh([[l, 0.52, -0.02], [-0.5, 0.52, -0.02], [-0.8, t, -0.02], [l, t, -0.02]]); p._uv(o); return p.build();
}
/** root: parent (city space). at: base centre. fx(kind, pos, size): effects callback (may do nothing). */
export function makeTower(U, root, at, fx) {
  const N = FLOORS * BAYS * 4, group = new THREE.Group(); group.position.copy(at); root.add(group);
  const set = textureSets().concrete, r = mulberry(99);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  citify(mat, U, { key: 'tower', uniforms: { tM: { value: set.map }, tN: { value: set.nrm } }, vpars: 'varying vec2 vSu; varying vec3 vOb;\n', vbody: `vSu = uv; vOb = position;
#ifdef USE_INSTANCING
 vOb += vec3(instanceMatrix[3].x + instanceMatrix[3].z, instanceMatrix[3].y, 0.);
#endif`, pars: 'uniform sampler2D tM, tN; varying vec2 vSu; varying vec3 vOb;\n', body: `{ vec2 w = vOb.xy * .33; vec3 g = texture2D(tM, w).rgb; float st = texture2D(tM, vec2(vOb.x * .3, vOb.y * .02)).r; diffuseColor.rgb *= (.5 + .7 * g) * (1.0 - .45 * smoothstep(.4, .75, st)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2,.11,.06), .5 * smoothstep(.62, .8, texture2D(tM, vOb.xy * .09 + .5).r)); roughnessFactor = vSu.x; metalnessFactor = vSu.y; }` });
  const panels = new THREE.InstancedMesh(panelGeo(), mat, N); panels.frustumCulled = false; panels.name = 'tower-panels'; group.add(panels);
  const fl = new Prop(); fl.set(0x8f877b, 0.92).box(-HALF + 0.1, -0.16, -HALF + 0.1, HALF - 0.1, 0.16, HALF - 0.1); fl.set(0x79726a, 0.92).box(-3.4, 0.16, -3.4, 3.4, FH - 0.16, 3.4, 'xXzZ'); for (const x of [-7.4, 7.4]) for (const z of [-7.4, 7.4]) fl.box(x - 0.35, 0.16, z - 0.35, x + 0.35, FH - 0.16, z + 0.35, 'xXzZ');
  const slabs = new THREE.InstancedMesh(fl.build(), mat, FLOORS + 1); slabs.frustumCulled = false; slabs.name = 'tower-slabs'; group.add(slabs);
  // rubble heap (grows as it falls)
  const hp = new Prop(); for (let i = 0; i < 230; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 14.5, s = 0.5 + r() * 2.4; hp.set(i % 5 ? 0x8f877b : 0x5a4a40, 0.95).cbox(Math.cos(a) * d, 0.2 + (14.5 - d) * 0.42 * (0.55 + 0.45 * r()), Math.sin(a) * d, s * 1.5, s * 0.5, s, r() * 6, r() - 0.5, r() - 0.5); } for (let i = 0; i < 24; i++) { const a = r() * 6.283, d = r() * 11; hp.set(0x6a3a22, 0.7, 0.4).rod(Math.cos(a) * d, 0.4, Math.sin(a) * d, Math.cos(a) * d + r() * 2 - 1, 2 + r() * 2.5, Math.sin(a) * d + r() * 2 - 1, 0.03, 0.03, 5); }
  const heap = new THREE.Mesh(hp.build(), mat); heap.visible = false; group.add(heap);

  const px = new Float32Array(N), py = new Float32Array(N), pz = new Float32Array(N), ry = new Float32Array(N), vx = new Float32Array(N), vy = new Float32Array(N), vz = new Float32Array(N), ax = new Float32Array(N), av = new Float32Array(N), rest = new Float32Array(N), wait = new Float32Array(N).fill(-1), st = new Uint8Array(N); // 0 fixed, 1 waiting, 2 falling, 3 still
  const sy = new Float32Array(FLOORS + 1), sv = new Float32Array(FLOORS + 1), M = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), AX = new THREE.Vector3(1, 0, 0), W = new THREE.Vector3();
  let n = 0; for (let f = 0; f < FLOORS; f++) for (let s = 0; s < 4; s++) for (let b = 0; b < BAYS; b++, n++) { const u = (b + 0.5) * BW - HALF, a = s * Math.PI / 2; px[n] = Math.sin(a) * HALF + Math.cos(a) * u; pz[n] = Math.cos(a) * HALF - Math.sin(a) * u; py[n] = (f + 0.5) * FH; ry[n] = a; rest[n] = 0.15 + r() * 1.6; if (r() < 0.06) { st[n] = 3; py[n] = -60; } }
  for (let i = 0; i <= FLOORS; i++) sy[i] = i * FH;
  const put = i => { q.setFromAxisAngle(UP, ry[i]); if (ax[i]) q.multiply(q2.setFromAxisAngle(AX, ax[i])); M.compose(P.set(px[i], py[i], pz[i]), q, S); panels.setMatrixAt(i, M); };
  const E = new THREE.Euler(), S2 = new THREE.Vector3(), putS = i => { const k = i ? 1 - Math.min(1, sy[i] / (i * FH)) : 0, h = Math.sin(i * 12.9), h2 = Math.sin(i * 78.2), h3 = Math.sin(i * 37.7); q.setFromEuler(E.set(h * 0.13 * k, h2 * 0.5 * k, h3 * 0.13 * k)); const s = 1 - 0.3 * k * (0.5 + 0.5 * Math.abs(h2)); M.compose(P.set(h2 * 2.2 * k, sy[i], h * 2.2 * k), q, S2.set(s, 1 - 0.55 * k, s * (1 - 0.12 * k * Math.abs(h3)))); slabs.setMatrixAt(i, M); };
  for (let i = 0; i < N; i++) put(i); for (let i = 0; i <= FLOORS; i++) putS(i);
  let hpLeft = 100, stage = 0, mode = 0, ct = 0, active = 0, slabLive = false, dustT = 0;
  const loose = (i, delay, power, ox, oz) => { if (st[i] !== 0) return; st[i] = 1; wait[i] = delay; const l = Math.hypot(px[i] - ox, pz[i] - oz) || 1; vx[i] = Math.sin(ry[i]) * power * (0.4 + r()) + (px[i] - ox) / l * power * 0.3; vz[i] = Math.cos(ry[i]) * power * (0.4 + r()) + (pz[i] - oz) / l * power * 0.3; vy[i] = r() * power * 0.6; av[i] = (r() - 0.5) * 5; active++; };
  const api = {
    group, collapsed: false, radius: 15, height: FLOORS * FH, get hp() { return hpLeft; }, get stage() { return stage; }, onStage: null, onCollapse: null,
    breakAt(point, force = 1) {
      if (mode) return; W.copy(point); group.worldToLocal(W); W.y = Math.max(2, Math.min(FLOORS * FH - 2, W.y)); const R = 3.2 + Math.min(5, force * 2.2);
      for (let i = 0; i < N; i++) { const d = Math.hypot(px[i] - W.x, py[i] - W.y, pz[i] - W.z); if (d < R) loose(i, r() * 0.06, 3 + force * 2.2, W.x * 0.4, W.z * 0.4); else if (py[i] > W.y && Math.hypot(px[i] - W.x, pz[i] - W.z) < R * 0.55 && py[i] - W.y < FH * 2.6) loose(i, 0.18 + (py[i] - W.y) * 0.05 + r() * 0.2, 1, 0, 0); }
      fx('dust', point, 3 + force * 2); hpLeft -= 10 + force * 12; const s = hpLeft <= 0 ? 3 : hpLeft < 36 ? 2 : hpLeft < 70 ? 1 : 0;
      if (s > stage) { stage = s; if (api.onStage) api.onStage(s, point); if (s === 3) api.collapse(); }
    },
    collapse() { if (mode) return; mode = 1; ct = 0; slabLive = true; hpLeft = 0; if (api.onStage && stage < 3) { stage = 3; api.onStage(3, group.position); } },
    update(dt) {
      if (dt > 0.05) dt = 0.05; if (panels.count !== N) panels.count = N; if (slabs.count !== FLOORS + 1) slabs.count = FLOORS + 1; // keep every panel at any quality tier
      if (mode === 1) { // pancake: lower storeys give way first, the rest rides down
        ct += dt; dustT -= dt; const front = Math.min(FLOORS, ct * 3.4); let done = true;
        for (let i = 1; i <= FLOORS; i++) { const floorY = 0.4 + i * 0.32; if (sy[i] > floorY) { done = false; sv[i] += G * 0.62 * dt; sy[i] = Math.max(floorY, sy[i] - sv[i] * dt); if (i > 1 && sy[i] < sy[i - 1] + 0.32) sy[i] = sy[i - 1] + 0.32; } putS(i); }
        slabs.instanceMatrix.needsUpdate = true;
        for (let i = 0; i < N; i++) if (st[i] === 0) { const f = Math.floor(i / (BAYS * 4)); py[i] = Math.min(py[i], sy[f] + FH * 0.5); if (f < front || sy[f] < f * FH * 0.72) loose(i, r() * 0.25, 2 + r() * 5, 0, 0); else put(i); }
        if (dustT <= 0) { dustT = 0.22; const a = r() * 6.283; W.set(Math.cos(a) * 13, 1.5 + r() * 5, Math.sin(a) * 13); group.localToWorld(W); fx('dust', W, 12); }
        if (ct > 1.2 && !heap.visible) { heap.visible = true; heap.scale.set(0.6, 0.1, 0.6); } if (heap.visible) { const k = Math.min(1, (ct - 1.2) / 2.2); heap.scale.set(0.6 + 0.55 * k, 0.1 + 0.9 * k, 0.6 + 0.55 * k); }
        if ((done && ct > 3.6) || ct > 7) { mode = 2; api.collapsed = true; slabLive = false; if (api.onCollapse) api.onCollapse(); }
      }
      if (!active) return; let any = false;
      for (let i = 0; i < N; i++) {
        if (st[i] === 1) { any = true; wait[i] -= dt; if (wait[i] <= 0) st[i] = 2; }
        else if (st[i] === 2) {
          any = true; vy[i] -= G * dt; px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt; ax[i] += av[i] * dt; if (px[i] > 31 || px[i] < -31) { px[i] = px[i] > 0 ? 31 : -31; vx[i] *= -0.2; } if (pz[i] > 31 || pz[i] < -31) { pz[i] = pz[i] > 0 ? 31 : -31; vz[i] *= -0.2; } // nothing leaves the fenced yard
          if (py[i] < rest[i]) { py[i] = rest[i]; if (vy[i] < -3) { if (vy[i] < -14 && (i & 7) === 0) { W.set(px[i], 0.5, pz[i]); group.localToWorld(W); fx('dust', W, 3.5); } vy[i] *= -0.16; vx[i] *= 0.45; vz[i] *= 0.45; av[i] *= 0.4; } else { st[i] = 3; ax[i] = Math.round(ax[i] / Math.PI - 0.5) * Math.PI + Math.PI / 2 + (r() - 0.5) * 0.9; ry[i] += (r() - 0.5) * 2.2; const dc = Math.max(Math.abs(px[i]), Math.abs(pz[i])); if (mode && dc < 21) py[i] = 0.3 + (21 - dc) * 0.34 * (0.5 + 0.5 * r()); active--; } }
          put(i);
        }
      }
      if (any || mode === 1) panels.instanceMatrix.needsUpdate = true;
    },
  };
  void slabLive; return api;
}
