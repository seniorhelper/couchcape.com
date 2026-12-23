// A complete little hero (about 18 to 25 cm) that lives on a hand, in a pinch or on a card.
// Wraps buildHero(): lean, spring squash, finger-driven legs and arms, a tuck-and-roll ball, and a sidekick colour variant.
import * as THREE from 'three';

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const FULL = 1.82; // height of a hero in its own units

let blob = null;
function blobTex() {
  if (blob) return blob; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, 'rgba(255,255,255,0.95)'); r.addColorStop(0.45, 'rgba(255,255,255,0.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  blob = new THREE.CanvasTexture(c); return blob;
}

/** the partner on your left hand wears the same suit with its colours turned round; skin and hair stay as they are */
function sidekick(mat, u) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  const base = key();
  mat.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r); sh.uniforms.uSide = u;
    sh.fragmentShader = 'uniform float uSide;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{ vec3 sk = diffuseColor.rgb; float skin = step(sk.b, sk.g) * step(sk.g, sk.r) * smoothstep(0.02, 0.12, sk.b / max(sk.r, 0.01)); diffuseColor.rgb = mix(sk, sk.brg, uSide * (1.0 - skin)); }');
  };
  mat.customProgramCacheKey = () => base + '|side'; mat.needsUpdate = true;
}

export class MiniHero {
  constructor(ctx, parent, height = 0.18) {
    this.ctx = ctx; this.height = height; this.id = null; this.hero = null; this.side = { value: 0 };
    this.root = new THREE.Group(); this.root.name = 'miniHero'; this.root.visible = false; parent.add(this.root); // origin = the hero's middle
    this.squash = new THREE.Group(); this.root.add(this.squash);
    this.roll = new THREE.Group(); this.squash.add(this.roll);
    this.scale = new THREE.Group(); this.scale.scale.setScalar(height / FULL); this.roll.add(this.scale);
    this.tilt = new THREE.Group(); this.scale.add(this.tilt);
    const disc = (color, op, add) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTex(), color, transparent: true, opacity: op, depthWrite: false, fog: false, toneMapped: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending })); m.rotation.x = -Math.PI / 2; m.renderOrder = 1; return m; };
    this.shadow = disc(0x060a18, 0.42, false); this.root.add(this.shadow);
    this.halo = disc(0xffffff, 0.3, true); this.root.add(this.halo);
    this.s = 0; this.sv = 0; this.ball = 0; this.spin = 0; this.lean = 0; this.bank = 0; this.kick = 0; this.punch = 0; this.stagger = 0; this.t = Math.random() * 9;
    // pose inputs, written by the owner every frame. leg: -1 kick forward .. 0 rest .. 1 back with a bent knee. arm: 0 rest .. 1 straight up
    this.legL = 0; this.legR = 0; this.armL = 0; this.armR = 0; this.fist = 0; this.fly = 0; this.want = { legL: 0, legR: 0, armL: 0, armR: 0, fist: 0, fly: 0, lean: 0, bank: 0 };
  }
  setHero(id) {
    if (this.id === id && this.hero) return; this.dispose(); this.id = id; this.hero = this.ctx.buildHero(id, { mini: true }); const g = this.hero.group; g.position.set(0, -0.95, 0); this.tilt.add(g);
    this.mats = [];
    g.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = false; o.frustumCulled = false; const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) if (m && m.isMeshStandardMaterial && !this.mats.includes(m)) this.mats.push(m); });
    const kit = this.hero.kit, skip = kit && kit.meshes ? [kit.meshes.head, kit.meshes.hair].filter(Boolean).map(m => m.material) : [];
    for (const m of this.mats) if (!skip.includes(m)) sidekick(m, this.side);
    this.bones = kit && kit.bones ? kit.bones : null; this.halo.material.color.set(this.hero.gloveColor ?? 0x9fdcff);
  }
  dispose() { if (!this.hero) return; const g = this.hero.group; this.tilt.remove(g); g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.skeleton) o.skeleton.dispose(); if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose(); }); this.hero = null; this.bones = null; }
  setHeight(h) { this.height = h; this.scale.scale.setScalar(h / FULL); }
  bounce(v) { this.sv += v; }
  cast() { this.punch = 1; if (this.hero) { try { this.hero.cast(); } catch (e) { /* art without a cast pose */ } } }
  turn(name, axis, a) { const b = this.bones[name]; if (b && a) b.quaternion.premultiply(_q2.setFromAxisAngle(axis, a)); }
  update(dt, t, calm) {
    if (!this.hero || !this.root.visible) return; const w = this.want, k = Math.min(1, dt * 16), k2 = Math.min(1, dt * 7);
    this.legL += (w.legL - this.legL) * k; this.legR += (w.legR - this.legR) * k; this.armL += (w.armL - this.armL) * k; this.armR += (w.armR - this.armR) * k;
    this.fist += (w.fist - this.fist) * Math.min(1, dt * 12); this.fly += (w.fly - this.fly) * k2; this.lean += (w.lean - this.lean) * k2; this.bank += (w.bank - this.bank) * k2;
    this.kick = Math.max(0, this.kick - dt / 0.38); this.punch = Math.max(0, this.punch - dt / 0.5); this.stagger = Math.max(0, this.stagger - dt / 0.7);
    // squash and stretch: a damped spring, volume kept
    const h = Math.min(dt, 0.03); this.sv += (-240 * this.s - 13 * this.sv) * h; this.s = clamp(this.s + this.sv * h, -0.34, 0.34); const sy = 1 + this.s * (calm ? 0.5 : 1), sx = 1 / Math.sqrt(sy); this.squash.scale.set(sx, sy, sx);
    const b = this.fist; this.tilt.rotation.set(this.lean * (1 - b), 0, this.bank * (1 - b) + Math.sin(t * 17) * 0.25 * this.stagger);
    try { this.hero.update(dt, t + this.t); } catch (e) { if (!this.warned) { this.warned = true; console.warn('mini hero update', e); } }
    if (this.bones) {
      const f = 1 - clamp((this.lean - 0.35) / 0.6), free = 1 - b, kk = Math.sin(this.kick * Math.PI);
      for (const s of ['L', 'R']) {
        const l = (s === 'L' ? this.legL : this.legR) * free, hit = s === this.kickLeg ? kk * free : 0, fwd = Math.max(0, -l), back = Math.max(0, l);
        this.turn('thigh' + s, X, -1.35 * fwd * (0.4 + 0.6 * f) + 0.55 * back - 1.75 * hit - 1.95 * b); this.turn('shin' + s, X, 1.45 * back + 0.1 * fwd + 2.15 * b);
        const a = (s === 'L' ? this.armL : this.armR) * free * f, sg = s === 'L' ? 1 : -1;
        this.turn('arm' + s, X, -2.5 * a - 1.1 * b); this.turn('arm' + s, Z, sg * 0.35 * a); this.turn('fore' + s, X, -0.3 * a - 1.4 * b);
      }
      this.turn('chest', X, 0.55 * b - 0.18 * kk); this.turn('spine', X, 0.5 * b); this.turn('head', X, 0.45 * b);
    }
    // tucked up: roll like a ball, then unwind the short way
    if (b > 0.5) this.spin += (this.rollRate || 7) * dt; else { const T = Math.PI * 2; this.spin = ((this.spin % T) + T) % T; const to = this.spin > Math.PI ? T : 0; this.spin += (to - this.spin) * Math.min(1, dt * 9); if (Math.abs(this.spin - T) < 0.01) this.spin = 0; }
    this.roll.rotation.x = this.spin;
    const H = this.height, air = clamp(this.fly); this.shadow.scale.setScalar(H * (0.62 - 0.2 * air)); this.shadow.material.opacity = 0.42 * (1 - 0.65 * air); this.shadow.position.y = -H * 0.53; this.halo.position.y = -H * 0.535; this.halo.scale.setScalar(H * (0.95 + 0.6 * this.punch)); this.halo.material.opacity = (0.2 + 0.35 * this.punch) * (1 - 0.6 * air);
  }
}
