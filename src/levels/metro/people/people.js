// CouchCape people (from the owner's MyLifeVR people kit): entry point. createPerson(opts) builds one continuous, skinned, procedurally sculpted and painted
// person (one mesh, one material; an EVA visor adds a second). Skinning runs in the vertex shader (two bones per vertex,
// uniform array, GLSL1) so it works in WebGL1 and WebGL2 without SkinnedMesh. See docs/API-people.md.
import * as THREE from 'three';
import { rng, hash, makeCanvas } from '../veh/util.js';
import { B, Pose, Rig, MeshBuilder, skinnedMaterial, clamp, lerp, sstep } from './core.js';
import { makeDims, buildBody } from './body.js';
import { makeHeadModel, buildHead } from './head.js';
import { HAIR_STYLES, buildHair } from './hair.js';
import { paintAtlas, SKIN_TONES, HAIR_COLORS, hex } from './paint.js';
import { makeOutfit, OUTFITS } from './outfits.js';
import { buildAccessories, buildVisor, SW } from './acc.js';
import { CLIPS, POSES, CLIP_BASE, sn } from './anim.js';

export { OUTFITS, HAIR_STYLES, SKIN_TONES, HAIR_COLORS };
export const ANIMATIONS = Object.keys(CLIPS);
export const POSE_NAMES = Object.keys(POSES);
export const EXPRESSIONS = ['neutral', 'smile', 'concern', 'focus'];

const EXPR = { neutral: [0.14, 0.0, 0.0], smile: [0.85, 0.1, 0.05], concern: [-0.25, 0.85, 0.0], focus: [0.0, -0.55, 0.12] };
const ease = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const STEP = 1 / 30;

const MALE_HAIR = ['short', 'crew', 'side-part', 'short-curls', 'buzz', 'short', 'side-part'];
const MALE_HAIR_COILY = ['afro-short', 'buzz', 'crew', 'afro-short'];
const FEMALE_HAIR = ['bob', 'shoulder', 'long-straight', 'long-wavy', 'ponytail', 'bun', 'pixie', 'long-curls', 'shoulder'];
const FEMALE_HAIR_COILY = ['afro', 'braids', 'bun', 'long-curls', 'afro-short', 'braids'];
const BOY_HAIR = ['child-short', 'child-mop', 'short-curls', 'buzz', 'child-short'];
const GIRL_HAIR = ['ponytail', 'pigtails', 'long-straight', 'braids', 'bob-bangs', 'long-wavy'];

function pickHair(r, male, child, old, skinIdx) {
  const coily = skinIdx >= 5 && r() < 0.7;
  if (child) return (male ? (coily ? ['afro-short', 'buzz', 'short-curls'] : BOY_HAIR) : (coily ? ['braids', 'afro', 'pigtails', 'bun'] : GIRL_HAIR))[Math.floor(r() * 5) % (male ? (coily ? 3 : 5) : (coily ? 4 : 6))];
  if (male && old > 0.4 && r() < 0.45) return r() < 0.6 ? 'balding' : 'bald';
  const list = male ? (coily ? MALE_HAIR_COILY : MALE_HAIR) : (coily ? FEMALE_HAIR_COILY : FEMALE_HAIR);
  return list[Math.floor(r() * list.length)];
}

function pickHairColor(r, skinIdx, age) {
  const dark = ['black', 'dark-brown', 'dark-brown', 'brown'], light = ['brown', 'light-brown', 'blonde', 'dark-brown', 'auburn', 'light-blonde', 'red'];
  const base = skinIdx >= 4 ? dark[Math.floor(r() * dark.length)] : light[Math.floor(r() * light.length)];
  return base;
}

class Person {
  constructor(o = {}) {
    const seed = (o.seed ?? hash(o.name || 'person')) >>> 0;
    const r = rng(seed * 7 + 13);
    this.name = o.name || '';
    this.seed = seed;
    const age = clamp(o.age ?? (20 + Math.floor(r() * 45)), 5, 95);
    const sex = o.sex === 'm' || o.sex === 'f' ? o.sex : (r() < 0.5 ? 'm' : 'f');
    const male = sex === 'm' ? 1 : 0;
    const child = clamp((15 - age) / 6, 0, 1);
    const old = clamp((age - 45) / 30, 0, 1);
    const hero = (o.detail || 'hero') !== 'extra';
    this.detail = hero ? 'hero' : 'extra';
    const build = o.build || ['slim', 'average', 'average', 'sturdy', 'heavy'][Math.floor(r() * 5)];
    const bulk = { slim: 0.92, average: 1.0, sturdy: 1.07, heavy: 1.16 }[build] || 1;
    const belly = ({ slim: 0, average: 0.004, sturdy: 0.012, heavy: 0.035 }[build] || 0) * (child ? 0.3 : 1) * lerp(1, 1.3, old);
    const childH = 1.10 + (age - 5) * 0.058;
    const height = clamp(o.height || (child > 0 ? lerp(male ? 1.76 : 1.63, childH, child) : (male ? 1.70 + r() * 0.14 : 1.57 + r() * 0.13)) * (old > 0.6 ? 0.985 : 1), 0.9, 2.1);
    // skin
    let skinRGB, skinIdx = 3;
    if (typeof o.skin === 'string' && /^#[0-9a-fA-F]{6}$/.test(o.skin)) { skinRGB = hex(o.skin); const l = (skinRGB[0] + skinRGB[1] + skinRGB[2]) / 765; skinIdx = Math.round((1 - l) * 9); }
    else { const s = clamp(Math.round(o.skin ?? (1 + Math.floor(r() * 8))), 1, 8); skinIdx = s; skinRGB = hex(SKIN_TONES[s - 1]); }
    // undertone variation, deterministic
    const ut = (r() - 0.5) * 0.06; skinRGB = [skinRGB[0] * (1 + ut * 0.5), skinRGB[1], skinRGB[2] * (1 - ut)];
    // face shape
    const rv = (a) => 1 + (r() - 0.5) * 2 * a;
    const f = {
      male, child, old, heavy: build === 'heavy' ? 1 : build === 'sturdy' ? 0.35 : 0,
      faceLen: rv(0.035) * lerp(0.985, 1.02, male), faceW: rv(0.035) * lerp(0.985, 1.0, male), jawW: rv(0.05), chinW: rv(0.08), chinProj: rv(0.25),
      cheek: lerp(0.0, 0.75, child) + (build === 'heavy' ? 0.6 : build === 'slim' ? -0.25 : 0) + (r() - 0.5) * 0.3 - old * 0.15,
      cheekbone: rv(0.3) * lerp(1, 0.4, child), brow: rv(0.25), foreSlope: lerp(1, 0.97, child) * rv(0.02) * lerp(1.0, 0.985, male),
      eyeGap: rv(0.03), eyeSize: rv(0.04) * 1.05 * lerp(1, 1.06, child), eyeOpen: rv(0.06) * 1.08 * lerp(1, 0.92, old), eyeTilt: (r() - 0.4) * 1.2,
      noseLen: rv(0.05) * lerp(1, 0.88, child) * lerp(0.97, 1.02, male), noseW: rv(0.08) * lerp(0.96, 1.04, male) * lerp(1, 0.9, child) * (1 + 0.012 * (skinIdx - 4)), noseProj: rv(0.08) * lerp(0.96, 1.05, male), noseBridge: (r() - 0.35) * 0.9 * (1 - child),
      mouthW: rv(0.06) * lerp(1, 0.9, child), lipFull: rv(0.12) * lerp(1.03, 0.95, male) * lerp(1, 0.9, old) * (1 + 0.02 * (skinIdx - 4)), earSize: rv(0.06) * lerp(1, 1.04, old),
      foreH: rv(0.03), recede: male ? old * 0.6 + (r() < 0.2 ? 0.4 : 0) : 0
    };
    const m = makeHeadModel(f);
    const d = makeDims({ height, male, child, bulk, belly, old, fy: m.fy });
    this.dims = d; this.head = m;
    this.height = height; this.eyeHeight = d.headY;
    // hair
    let hairStyle = (o.hair && o.hair.style) || pickHair(r, male, child > 0.5, old, skinIdx);
    if (!HAIR_STYLES[hairStyle]) hairStyle = male ? 'short' : 'bob';
    let hairColorName = (o.hair && o.hair.color) || pickHairColor(r, skinIdx, age);
    let hairRGB = HAIR_COLORS[hairColorName] ? hex(HAIR_COLORS[hairColorName]) : (/^#[0-9a-fA-F]{6}$/.test(hairColorName) ? hex(hairColorName) : hex(HAIR_COLORS.brown));
    let gray = 0;
    if (hairColorName === 'gray' || hairColorName === 'white') gray = 0.2; else if (hairColorName === 'salt-pepper') gray = 0.5;
    else if (!(o.hair && o.hair.color)) gray = clamp((age - 42) / 30, 0, 0.9) * (0.7 + 0.6 * r());
    const st = HAIR_STYLES[hairStyle];
    // outfit
    const outfit = makeOutfit(o.outfit || (child > 0.5 ? 'school-kid' : 'casual-tee-jeans'), { rnd: r, male, child, old });
    if (o.glasses && !outfit.acc.some(a => a.type === 'glasses')) outfit.acc.push({ type: 'glasses', tint: typeof o.glasses === 'string' ? o.glasses : undefined });
    const hat = outfit.acc.some(a => /hat|cap|helmet|toque/.test(a.type));
    // geometry
    const mb = new MeshBuilder();
    const lm = buildBody(mb, d, outfit.g, hero);
    const headInfo = buildHead(mb, d, m, hero);
    const hairOpts = { rnd: r, hat, partSide: r() < 0.5 ? 1 : -1, noTail: false };
    buildHair(mb, d, m, st, hero, hairOpts);
    const accInfo = buildAccessories(mb, d, m, outfit, hero, lm);
    // beard volume: push the lower face out a little under a full beard
    const fh = o.facialHair || 'none';
    const geo = mb.build();
    // one-off materials (texture unique per person)
    const S = hero ? 1024 : 512;
    const browRGB = hairStyle === 'bald' || st.none ? [hairRGB[0] * 0.9, hairRGB[1] * 0.9, hairRGB[2] * 0.9] : hairRGB.map(c => c * 0.85);
    // natural lips: a little darker and rosier than the skin (deeper tones: a little darker and cooler)
    const dk = clamp((skinIdx - 4) / 4, 0, 1);
    const lipRGB = o.lipColor ? hex(o.lipColor) : [skinRGB[0] * lerp(0.88, 0.80, dk), skinRGB[1] * lerp(male ? 0.71 : 0.66, 0.66, dk), skinRGB[2] * lerp(male ? 0.80 : 0.82, 0.80, dk)];
    const swatches = new Array(10);
    swatches[SW.hair] = hairRGB; swatches[SW.skin] = skinRGB;
    const acc0 = outfit.acc.find(a => a.color) || {};
    const aCol = acc0.color || [80, 80, 80];
    swatches[SW.a] = aCol; swatches[SW.aDark] = aCol.map(c => c * 0.7);
    swatches[SW.metal] = [150, 152, 156]; swatches[SW.black] = [28, 28, 30]; swatches[SW.white] = [236, 235, 230]; swatches[SW.refl] = [205, 207, 205]; swatches[SW.gold] = [196, 150, 60]; swatches[SW.b] = [90, 90, 95];
    const P = {
      seed, hero, skinRGB, hairRGB, hairStyle: st, gray: st.none ? 0 : gray, eyes: o.eyes || (skinIdx >= 4 ? (r() < 0.7 ? 'dark-brown' : 'brown') : ['brown', 'hazel', 'blue', 'green', 'gray', 'brown', 'blue'][Math.floor(r() * 7)]),
      head: m, lidPts: headInfo.lidPts, browRGB, browThick: lerp(lerp(0.9, 1.25, male), 0.8, child) * (0.85 + 0.3 * r()), lashRGB: [30, 22, 20],
      lipRGB, facialHair: fh, beardRGB: hairRGB, freckles: skinIdx <= 2 && r() < 0.4 ? r() : 0, outfit, dims: d, lm, swatches, male, child: child > 0.5, hatHide: false
    };
    const paint = () => { const c = makeCanvas(S, S); paintAtlas(c.getContext('2d'), S, P); return c; };
    const tex = new THREE.Texture(paint()); tex.needsUpdate = true;
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.flipY = true;
    this.texture = tex;
    // rig
    const rig = new Rig(d.rest, d);
    this.rig = rig;
    this.uExpr = new THREE.Vector3(EXPR.neutral[0], EXPR.neutral[1], 0);
    const mat = skinnedMaterial(tex, rig.uB, this.uExpr);
    this.material = mat;
    const mesh = new THREE.Mesh(geo, mat);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, height * 0.55, 0), Math.max(2.0, height * 1.3));
    mesh.name = 'person-body';
    const group = new THREE.Group();
    group.name = 'person' + (this.name ? ':' + this.name : '');
    group.userData.dynamic = true;
    group.userData.person = this;
    group.add(mesh);
    this.mesh = mesh;
    this.meshes = [mesh];
    if (accInfo.visor) {
      const vb = new MeshBuilder(); buildVisor(vb, accInfo.visor, d.hs);
      const vg = vb.build();
      const vm = skinnedMaterial(tex, rig.uB, this.uExpr);
      vm.specular = new THREE.Color(0xffe0a0); vm.shininess = 90; vm.color = new THREE.Color(0xffffff);
      vg.boundingSphere = geo.boundingSphere.clone();
      const vmesh = new THREE.Mesh(vg, vm); vmesh.name = 'person-visor';
      group.add(vmesh); this.meshes.push(vmesh); this.visorMaterial = vm;
    }
    this.group = group;
    // animation state
    this.pose_ = new Pose(); this.pose_.dims = d;
    this.from = new Pose(); this.from.dims = d;
    this.cur = new Pose(); this.cur.dims = d;
    this.out = new Pose(); this.out.dims = d;
    this.v = (seed % 1000) * 0.0137;
    this.clip = 'idle'; this.clipT = 0; this.clipSpeed = 1; this.loop = true; this.fade = 0; this.fadeDur = 0.0;
    this.prevLoop = 'idle'; this._base = 'stand';
    this.static = null;           // name of a static pose, or null
    this._opts = {};
    this._acc = 0; this._t = 0; this._dirty = true;
    // gaze
    this._look = null; this._lookV = new THREE.Vector3();
    this.gYaw = 0; this.gPitch = 0; this.gYawV = 0; this.gPitchV = 0;
    this.sacc = [0, 0]; this.saccT = 0; this.avertT = 6 + r() * 6;
    // blink
    this.blinkT = 1 + r() * 3; this.blinkPh = -1;
    // talk
    this.talking = false; this.talkW = 0;
    // expression (smoothed)
    this.exprName = o.expression || 'neutral';
    this.exprTarget = (EXPR[this.exprName] || EXPR.neutral).slice(); this.exprCur = this.exprTarget.slice();
    // walking
    this._walk = null; this._walkSpeed = 1.2; this.yaw = 0;
    // held props
    this.sockets = [null, null];
    this._m4 = new THREE.Matrix4(); this._m4b = new THREE.Matrix4(); this._v = new THREE.Vector3(); this._v2 = new THREE.Vector3(); this._q = new THREE.Quaternion();
    this.r = r;
    this.update(0, 0); this._evaluate(0);
  }

  /* ---------------- public API ---------------- */
  pose(name) {
    if (!POSES[name]) return this;
    this.static = name; this._base = name === 'sit' ? 'sit' : name === 'lie' ? 'lie' : name;
    this.clip = null; this.fade = 0; this._dirty = true;
    this._evaluate(0);
    return this;
  }
  play(name, { loop, speed = 1, fade = 0.25, saddle } = {}) {
    const clip = CLIPS[name];
    if (!clip) return this;
    this.from.copy(this.pose_);
    this.fade = 0; this.fadeDur = Math.max(0.0001, fade);
    this.static = null;
    if (saddle !== undefined) this._opts.saddle = saddle;
    const once = !!clip.dur;
    this.loop = loop === undefined ? !once : !!loop;
    if (this.loop && this.clip && CLIPS[this.clip] && !CLIPS[this.clip].dur) this.prevLoop = name;
    if (!once || this.loop) this.prevLoop = name;
    if (CLIP_BASE[name]) this._base = CLIP_BASE[name]; else if (!once && name !== 'raise-hand') this._base = 'stand';
    this.clip = name; this.clipT = 0; this.clipSpeed = speed;
    this._dirty = true;
    return this;
  }
  lookAt(v) { if (v && v.isVector3) { this._look = this._lookV.copy(v); } else this._look = null; return this; }
  talk(on) { this.talking = !!on; return this; }
  setExpression(name) { const e = EXPR[name]; if (e) { this.exprName = name; this.exprTarget[0] = e[0]; this.exprTarget[1] = e[1]; this.exprTarget[2] = e[2]; } return this; }
  walkTo(x, z, { speed = 1.2 } = {}) {
    if (this._walk && this._walk.resolve) this._walk.resolve(false);
    return new Promise(resolve => {
      const g = this.group.position;
      const dx = x - g.x, dz = z - g.z, dist = Math.hypot(dx, dz);
      if (dist < 0.05) { resolve(true); return; }
      this._walk = { x0: g.x, z0: g.z, tx: x, tz: z, dist, s: 0, speed: clamp(speed, 0.4, 2.0), v: 0, resolve, ret: this.prevLoop && this.prevLoop !== 'walk' ? this.prevLoop : 'idle' };
      this._walkSpeed = this._walk.speed;
      this.play('walk', { fade: 0.35 });
    });
  }
  hold(obj, side = 'right') {
    const i = side === 'left' ? 0 : 1;
    if (this.sockets[i]) { this.group.remove(this.sockets[i].node); this.sockets[i] = null; }
    if (!obj) return this;
    const node = new THREE.Object3D(); node.matrixAutoUpdate = false; node.name = 'hand-socket-' + side;
    node.add(obj);
    this.group.add(node);
    const d = this.dims, mx = i === 0 ? 1 : -1;
    // grip point: inside the curled fingers, rest pose (hanging arm, palm toward the thigh)
    const gx = d.shX * mx - mx * 0.006, gy = d.shY - d.upper - d.fore - d.palm * 0.85, gz = d.shZ + 0.012;
    const rest = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(gx, gy, gz);
    this.sockets[i] = { node, rest, bone: i === 0 ? B.handL : B.handR };
    this._updateSockets();
    return this;
  }
  headWorldPos(out = new THREE.Vector3()) {
    const d = this.dims;
    this.rig.point(B.head, 0, d.headY, d.headZ + 0.02 * d.hs, out);
    this.group.updateWorldMatrix(true, false);
    return out.applyMatrix4(this.group.matrixWorld);
  }
  update(dt, t) {
    dt = Math.min(dt || 0, 0.1);
    this._t += dt;
    // walking moves the root continuously (smooth), the pose updates at 30 Hz
    if (this._walk) this._stepWalk(dt);
    this._acc += dt;
    if (this._acc < STEP && !this._dirty) return;
    const step = Math.min(this._acc, 0.1);
    this._acc = 0; this._dirty = false;
    this._evaluate(step);
    void t;
  }
  dispose() {
    for (const m of this.meshes) { m.geometry.dispose(); }
    this.material.dispose(); if (this.visorMaterial) this.visorMaterial.dispose();
    this.texture.dispose();
    if (this.group.parent) this.group.parent.remove(this.group);
  }
  get animation() { return this.clip; }

  /* ---------------- internals ---------------- */
  _stepWalk(dt) {
    const w = this._walk, g = this.group.position;
    const left = w.dist - w.s;
    const target = left < 0.6 ? w.speed * Math.max(0.25, left / 0.6) : w.speed;
    w.v += clamp(target - w.v, -2.0 * dt, 1.6 * dt);
    w.s = Math.min(w.dist, w.s + w.v * dt);
    const u = w.s / w.dist;
    g.x = lerp(w.x0, w.tx, u); g.z = lerp(w.z0, w.tz, u);
    this._walkSpeed = Math.max(0.35, w.v);
    // turn toward the direction of travel
    const want = Math.atan2(w.tx - w.x0, w.tz - w.z0);
    let dy = want - this.group.rotation.y; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    this.group.rotation.y += dy * Math.min(1, dt * 6);
    if (w.s >= w.dist - 0.002) {
      const res = w.resolve; this._walk = null;
      this.play(w.ret === 'walk' ? 'idle' : w.ret, { fade: 0.45 });
      if (res) res(true);
    }
  }
  _evaluate(dt) {
    const p = this.cur, d = this.dims;
    p.dims = d;
    const t = this._t + this.v * 10;
    if (this.static) { POSES[this.static](p, t, this.v); if (this.static === 'stand' || this.static === 'lean') this._idleLayers(p, t, 0.5); else this._idleLayers(p, t, 0.5); }
    else if (this.clip) {
      const clip = CLIPS[this.clip];
      this.clipT += dt * this.clipSpeed;
      let ct = this.clipT;
      if (clip.dur && !this.loop && ct >= clip.dur) {
        // a one-shot clip finished: blend back to the loop that was playing before
        const back = this.prevLoop && this.prevLoop !== this.clip ? this.prevLoop : 'idle';
        clip(p, clip.dur, this.v, this);
        this.pose_.copy(p);
        this.play(back, { fade: 0.35 });
        CLIPS[this.clip](p, 0, this.v, this);
      } else {
        if (clip.dur && this.loop) ct = ct % clip.dur;
        clip(p, this.clip === 'walk' || clip.dur ? ct : t, this.v, this);
      }
      this._idleLayers(p, t, this.clip === 'walk' ? 0.3 : 1);
    }
    // cross-fade
    const o = this.pose_;
    if (this.fade < this.fadeDur && this.clip) {
      this.fade += dt;
      o.mix(this.from, p, ease(this.fade / this.fadeDur));
    } else o.copy(p);
    this._faceLayers(o, dt);
    this.rig.solve(o);
    // expression uniform
    const e = this.exprCur, k = Math.min(1, dt * 5 || 1);
    for (let i = 0; i < 3; i++) e[i] += (this.exprTarget[i] - e[i]) * k;
    this.uExpr.set(e[0] + 0.15 * this.talkW * Math.max(0, Math.sin(this._t * 1.3)), e[1], 0);
    this._updateSockets();
  }
  // breathing and micro-motion layered on top of any clip
  _idleLayers(p, t, k) {
    const br = Math.sin(t * 2 * Math.PI / 4.2);
    p.add(B.chest, 0, -0.9 * br * k);
    p.add(B.spine, 0, 0.4 * br * k);
    p.add(B.clavL, 2, 0.8 * br * k); p.add(B.clavR, 2, -0.8 * br * k);
  }
  _faceLayers(p, dt) {
    const d = this.dims;
    // ---- gaze: head and eyes toward the target, within natural limits, with saccades and brief look-aways
    let yaw = 0, pitch = 0;
    this.saccT -= dt;
    if (this.static === 'neutral') { this.sacc[0] = this.sacc[1] = 0; this.saccT = 1; this.avertT = 9; }
    if (this.saccT <= 0) { this.saccT = 0.6 + this.r() * 2.4; this.sacc[0] = (this.r() - 0.5) * 7; this.sacc[1] = (this.r() - 0.5) * 4; }
    this.avertT -= dt;
    let avert = 0;
    if (this.avertT < 0) { avert = 1; if (this.avertT < -1.2) this.avertT = 5 + this.r() * 8; }
    if (this._look) {
      const g = this.group;
      g.updateWorldMatrix(true, false);
      const hp = this.rig.point(B.neck, 0, d.headY, d.headZ, this._v2);
      hp.applyMatrix4(g.matrixWorld);
      const dir = this._v.copy(this._look).sub(hp);
      // into the person's local frame (yaw only)
      const ry = g.rotation.y, c = Math.cos(-ry), s = Math.sin(-ry);
      const lx = dir.x * c + dir.z * s, lz = -dir.x * s + dir.z * c;
      yaw = Math.atan2(lx, lz) * 57.3;
      pitch = -Math.atan2(dir.y, Math.hypot(lx, lz)) * 57.3;
      if (Math.abs(yaw) > 115) { yaw = 0; pitch = 0; }      // behind: do not twist around
      yaw = clamp(yaw, -75, 75); pitch = clamp(pitch, -30, 40);
      if (avert) { yaw += 12 * Math.sign(this.sacc[0] || 1); pitch += 5; }
    } else { yaw = this.sacc[0] * 0.4; pitch = this.sacc[1] * 0.3; }
    // critically damped follow
    const w = 7.0, dtt = Math.min(dt, 0.1);
    const ay = w * w * (yaw - this.gYaw) - 2 * w * this.gYawV; this.gYawV += ay * dtt; this.gYaw += this.gYawV * dtt;
    const ap = w * w * (pitch - this.gPitch) - 2 * w * this.gPitchV; this.gPitchV += ap * dtt; this.gPitch += this.gPitchV * dtt;
    const hy = this.gYaw * 0.78, hp2 = this.gPitch * 0.7;
    p.add(B.neck, 1, hy * 0.4); p.add(B.head, 1, hy * 0.6);
    p.add(B.neck, 0, hp2 * 0.4); p.add(B.head, 0, hp2 * 0.6);
    const ey = clamp(yaw - this.gYaw * 0.78 + this.sacc[0] * 0.5, -28, 28), ep = clamp(pitch - this.gPitch * 0.7 + this.sacc[1] * 0.5, -18, 18);
    p.eyes(ey, ep);
    // ---- blink: irregular 3-6 s
    let lid = this.exprCur[2] + Math.max(0, ep) * 0.012;
    if (this.blinkPh >= 0) {
      this.blinkPh += dt;
      const b = this.blinkPh < 0.07 ? this.blinkPh / 0.07 : 1 - (this.blinkPh - 0.07) / 0.11;
      lid = Math.max(lid, clamp(b, 0, 1));
      if (this.blinkPh > 0.18) this.blinkPh = -1;
    } else { this.blinkT -= dt; if (this.blinkT <= 0) { this.blinkPh = 0; this.blinkT = 2.8 + this.r() * 3.4; if (this.r() < 0.12) this.blinkT = 0.3; } }
    if (this.static === 'lie' || this.clip === 'sleep') lid = 1;
    p.lids(clamp(lid, 0, 1) * 0.92);
    // ---- talking jaw
    this.talkW += ((this.talking ? 1 : 0) - this.talkW) * Math.min(1, dt * 6);
    if (this.talkW > 0.001) {
      const t = this._t;
      const syl = Math.max(0, Math.sin(t * 13.0) * 0.6 + Math.sin(t * 7.3 + 1) * 0.4) * (0.55 + 0.45 * Math.max(0, sn(t * 1.7, 3)));
      p.jaw(syl * 9 * this.talkW);
    }
  }
  _updateSockets() {
    for (const s of this.sockets) {
      if (!s) continue;
      this.rig.matrix(s.bone, this._m4);
      s.node.matrix.multiplyMatrices(this._m4, s.rest);
      s.node.matrixWorldNeedsUpdate = true;
    }
  }
}


/** Create one person. See docs/API-people.md for every option. */
export function createPerson(opts = {}) { return new Person(opts); }
export { Person };
void sstep;
