// Knuckle Wall: a curved wall of energy that sends doubt orbs and other shots back where they came from. 6 s of charge, refills when down.
import * as THREE from 'three';
const V3 = THREE.Vector3, _a = new V3(), _f = new V3(), _r = new V3();

export default function make(K) {
  const geo = new THREE.SphereGeometry(1.5, 40, 24, -0.95 + Math.PI / 2, 1.9, Math.PI / 2 - 0.72, 1.35); // opens toward +Z
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color() }, uK: { value: 0 }, uT: { value: 0 }, uH: { value: new THREE.Vector4(0, 0, 0, 9) }, uE: { value: 1 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vP, vN, vV; void main(){ vUv = uv; vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uC; uniform float uK, uT, uE; uniform vec4 uH; varying vec2 vUv; varying vec3 vP, vN, vV;
      float hex(vec2 p){ p.x *= 1.1547; p.y += mod(floor(p.x), 2.) * .5; p = abs(mod(p, 1.) - .5); return abs(max(p.x * 1.5 + p.y, p.y * 2.) - 1.); }
      void main(){ vec2 e = min(vUv, 1. - vUv); float edge = smoothstep(0., .10, min(e.x, e.y)); float rim = smoothstep(.12, .02, min(e.x, e.y)) * smoothstep(0., .015, min(e.x, e.y)); float h = smoothstep(.10, .02, hex(vUv * vec2(17., 12.)));
        float f = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.); float flow = .6 + .4 * sin(vUv.y * 18. - uT * 3. + sin(vUv.x * 9.)); float hit = smoothstep(.35, 0., abs(distance(vP, uH.xyz) - uH.w * 1.8)) * max(0., 1. - uH.w);
        float a = (h * .30 * flow + f * .35 + .05) * edge + rim * .8 + hit * (.5 + h); gl_FragColor = vec4(mix(uC, vec3(1.), hit * .6 + rim * .3) * a, a * uK * (.45 + .55 * uE));` + '\n#include <colorspace_fragment>\n}' });
  const m = new THREE.Mesh(geo, mat); m.visible = false; m.renderOrder = 10; K.root.add(m); let on = false, k = 0, energy = 6; const back = [];
  function bounce(o, v, pos) { // send it to the nearest foe, or straight back
    const sp = Math.max(14, v.length() * 1.8), t = K.nearest(pos, 60, null); if (t) v.subVectors(K.mid(t, _r), pos).setLength(sp); else v.copy(_f).multiplyScalar(sp); mat.uniforms.uH.value.set(0, 0, 0, 0); m.worldToLocal(_r.copy(pos)); mat.uniforms.uH.value.set(_r.x, _r.y, _r.z, 0); K.burst(pos, 10, K.hex, 3, 0.08, 0.4, 0, _f, 0.3); K.sfx('shield', pos, 0.6); K.ctx.bus.emit('deflected', { pos }); back.push({ o, v, t: 3 }); energy -= 0.3;
  }
  return {
    id: 'shield', name: 'Knuckle Wall', get on() { return on; },
    start() { if (energy < 1) { K.sfx('sizzle', null, 0.4); return false; } on = true; K.sfx('shield', K.camP, 0.9); return true; }, hold() {}, stop() { on = false; },
    update(dt) {
      if (on) { energy -= dt; if (energy <= 0) { on = false; K.toast('Shield is recharging', 15); } } else energy = Math.min(6, energy + dt * 1.5); k += ((on ? 1 : 0) - k) * Math.min(1, dt * 10); m.visible = k > 0.02;
      if (m.visible) { _f.copy(K.camD); _f.y *= 0.5; _f.normalize(); m.position.copy(K.camP).addScaledVector(_f, -0.35); m.position.y -= 0.15; m.lookAt(_a.copy(m.position).add(_f)); m.scale.setScalar(0.7 + 0.3 * k); const u = mat.uniforms; u.uC.value.copy(K.color); u.uK.value = k * 0.8; u.uT.value = K.time; u.uE.value = Math.max(0, energy / 6); u.uH.value.w += dt * 1.6; }
      if (on) {
        const O = K.ctx.raids && K.ctx.raids.orbs; if (O) for (const o of O) if (o.visible) test(o, o.position, o.userData.v);
        const b = K.ctx.getBuilt && K.ctx.getBuilt(), S = b && b.shots; if (Array.isArray(S)) for (const s of S) if (s.alive !== false && s.pos && s.vel) test(s, s.pos, s.vel);
      }
      for (let i = back.length - 1; i >= 0; i--) { const b = back[i], p = b.o.position || b.o.pos; b.t -= dt; if (b.t <= 0 || (b.o.isObject3D && !b.o.visible) || b.o.alive === false) { back.splice(i, 1); continue; } const t = K.nearest(p, 2.4, null); if (t && K.mid(t, _a).distanceTo(p) < t.radius + 0.5) { K.hit(t, 'shot', 1, p, b.v); if (b.o.isObject3D) b.o.visible = false; else b.o.alive = false; K.burst(p, 10, K.hex, 4, 0.1, 0.4, 3); back.splice(i, 1); } }
    },
    reset() { on = false; k = 0; m.visible = false; back.length = 0; energy = 6; }
  };
  function test(o, p, v) { _a.subVectors(p, K.camP); const d = _a.length(); if (d > 2.1 || d < 0.2 || v.dot(_a) > 0 || _a.dot(_f) / d < 0.35) return; bounce(o, v, p); }
}
