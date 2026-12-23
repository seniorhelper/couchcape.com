// Mirror Echo raids. Echoes hover, taunt, and lob slow "doubt orbs" you can dodge
// with a head tilt. Sealing an Echo encases it in crystal and lifts it away — never harmed.
import * as THREE from 'three';
import { bus, settings, DIFF } from './core.js';
import { SFX } from './audio.js';

let foeArt = null;
export function getFoeArt() { return foeArt; }
export async function loadFoeArt() { try { foeArt = await import('./art/foes.js'); } catch (e) { console.warn('foes art missing, using fallback', e); } return foeArt; }

function fallbackEcho() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xe8e4ff, metalness: 0.85, roughness: 0.15, emissive: 0x30225a, emissiveIntensity: 0.4 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1.0, 4, 10), mat); body.position.y = 1.1;
  const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), mat); head.position.y = 2.0;
  const block = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.6, 1.6), new THREE.MeshStandardMaterial({ color: 0xbff0ff, transparent: true, opacity: 0.5, roughness: 0.05 }));
  block.position.y = 1.2; block.visible = false; g.add(body, head, block);
  return { group: g, update() {}, setState(s) { block.visible = s === 'sealed'; }, radius: 1.1 };
}

const TAUNTS = ['Look at them, not you!', 'You\'re not special.', 'Everyone\'s watching you fail.', 'Who do you think you are?'];
const _d = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _rp = new THREE.Vector3();

// ---------- hit reactions (shared by raid machines, mini-bosses and the boss) ----------
// The lead may call setFx(ctx.sys.fx) after loading extensions; without it we find window.__ccfx or use the small built-ins below.
let FX = null;
export function setFx(fx) { FX = fx; }
export function getFx() { return FX || (typeof window !== 'undefined' && window.__ccfx) || null; }
export function kindOf(power, info) { return (info && info.kind) || (typeof power === 'string' ? power : power && power.kind) || 'shot'; }

let rx = null; // pooled built-in reactions
function makeReactions(scene) {
  const N = 6, S = 120;
  const slimeG = new THREE.IcosahedronGeometry(1, 3), p = slimeG.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + 0.16 * Math.sin(x * 7 + y * 3) * Math.sin(z * 6 - y * 4) + (y < -0.4 ? 0.25 * Math.abs(Math.sin(x * 9)) : 0); p.setXYZ(i, x * k, y * k, z * k); }
  slimeG.computeVertexNormals();
  const slimeM = new THREE.MeshStandardMaterial({ color: 0x6fe03a, emissive: 0x1f5a0c, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.72, depthWrite: false });
  const iceG = new THREE.IcosahedronGeometry(1, 1);
  const iceM = new THREE.MeshStandardMaterial({ color: 0xd8f6ff, emissive: 0x1d4a66, roughness: 0.04, metalness: 0.25, transparent: true, opacity: 0.45, flatShading: true, depthWrite: false });
  const shells = [];
  for (let i = 0; i < N * 2; i++) { const m = new THREE.Mesh(i < N ? slimeG : iceG, i < N ? slimeM : iceM); m.visible = false; m.userData = { life: 0, size: 1 }; scene.add(m); shells.push(m); }
  const pos = new Float32Array(S * 3).fill(-9999), col = new Float32Array(S * 3), vel = new Float32Array(S * 3), life = new Float32Array(S);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const sparks = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.22, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false; scene.add(sparks);
  let next = 0, live = 0; const c = new THREE.Color();
  return {
    shell(slime, at, size) { const from = slime ? 0 : N; let m = shells[from]; for (let i = from; i < from + N; i++) if (shells[i].userData.life < m.userData.life) m = shells[i]; m.position.copy(at); m.userData.life = 2.4; m.userData.size = size; m.rotation.set(Math.random(), Math.random() * 6, 0); m.visible = true; },
    burst(at, hex, n) {
      c.setHex(hex);
      for (let k = 0; k < n; k++) { const i = next; next = (next + 1) % S; pos[i * 3] = at.x; pos[i * 3 + 1] = at.y; pos[i * 3 + 2] = at.z; const a = Math.random() * 6.283, b = Math.random() * 2 - 1, s = 2 + Math.random() * 5, q = Math.sqrt(1 - b * b); vel[i * 3] = Math.cos(a) * q * s; vel[i * 3 + 1] = b * s + 2; vel[i * 3 + 2] = Math.sin(a) * q * s; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; life[i] = 0.5 + Math.random() * 0.5; }
      live = 1.2; g.attributes.color.needsUpdate = true;
    },
    update(dt) {
      for (const m of shells) { const u = m.userData; if (!m.visible) continue; u.life -= dt; const grow = Math.min(1, (2.4 - u.life) * 6); m.scale.setScalar(u.size * grow * Math.min(1, u.life * 2) + 0.001); m.position.y -= dt * 0.25; if (u.life <= 0) { m.visible = false; u.life = 0; } }
      if (live <= 0) return; live -= dt;
      for (let i = 0; i < S; i++) { if (life[i] <= 0) continue; life[i] -= dt; vel[i * 3 + 1] -= dt * 9; pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt; if (life[i] <= 0) pos[i * 3 + 1] = -9999; }
      g.attributes.position.needsUpdate = true;
    }
  };
}
export function react(kind, pos, size = 1) {
  const fx = getFx(), few = settings.reduceEffects; _rp.copy(pos);
  try {
    if (kind === 'freeze') { if (fx && fx.frost) fx.frost(_rp, size); else if (rx) rx.burst(_rp, 0xcff4ff, few ? 6 : 18); if (rx) rx.shell(false, _rp, size * 1.25); }
    else if (kind === 'slime') { if (fx && fx.slimeSplat) fx.slimeSplat(_rp, _up, size); if (rx) rx.shell(true, _rp, size * 1.15); }
    else if (kind === 'fire') { if (fx && fx.embers) { fx.embers(_rp, few ? 6 : 20); fx.smoke?.(_rp, { size: size, life: 2.5, rise: 1.5, dark: true }); } else if (rx) rx.burst(_rp, 0xff8a2a, few ? 8 : 24); }
    else if (kind === 'laser') { if (fx && fx.sparks) fx.sparks(_rp, _up, few ? 8 : 24, 0xff5a5a); else if (rx) rx.burst(_rp, 0xff7a5a, few ? 8 : 24); }
    else if (kind === 'impact' || kind === 'punch' || kind === 'quake') { if (fx && fx.sparks) { fx.sparks(_rp, _up, few ? 8 : 20, 0xffd27a); fx.dust?.(_rp, size); } else if (rx) rx.burst(_rp, 0xffd27a, few ? 8 : 24); }
    else if (rx) rx.burst(_rp, 0xbfa8ff, few ? 5 : 12);
  } catch (e) { console.warn('react failed', e); }
}

export class Raids {
  constructor(scene, heart) {
    this.scene = scene; this.heart = heart; this.list = [];
    this.orbs = [];
    const og = new THREE.IcosahedronGeometry(0.26, 1), om = new THREE.MeshStandardMaterial({ color: 0xc9b6ff, emissive: 0x5a3fb0, emissiveIntensity: 0.8, roughness: 0.2 });
    for (let i = 0; i < 30; i++) { const m = new THREE.Mesh(og, om); m.visible = false; m.userData = { v: new THREE.Vector3(), life: 0 }; scene.add(m); this.orbs.push(m); }
    this.active = null;
    rx = makeReactions(scene);
  }
  // Spawn a raid of n Echoes around a center point, facing the player.
  spawn(districtId, center, n) {
    this.clear();
    for (let i = 0; i < n; i++) {
      const variant = i % 3 === 2 ? 2 : i % 2;
      const art = foeArt ? foeArt.buildEcho(variant) : fallbackEcho();
      const a = (i / n) * Math.PI * 2;
      const home = new THREE.Vector3(center.x + Math.cos(a) * 14, center.y + 2 + (i % 3) * 3, center.z + Math.sin(a) * 14);
      art.group.position.copy(home); this.scene.add(art.group);
      const self = this;
      const t = {
        art, home, pos: art.group.position, alive: true, radius: art.radius || 1.1, slowT: 0, t: Math.random() * 9,
        fire: 3 + i * 0.7, sealedT: 0,
        // every power switches the machine off; how it goes depends on what hit it
        how: 'shot', kx: 0, kz: 0,
        hit(power, info) {
          if (!this.alive) return; this.alive = false; const k = this.how = kindOf(power, info);
          art.setState(k === 'slime' || k === 'fire' || k === 'impact' || k === 'punch' || k === 'laser' ? 'off' : 'sealed');
          if (k === 'impact' || k === 'punch' || k === 'quake') { const p = info && info.point ? info.point : null; const dx = p ? this.pos.x - p.x : Math.random() - 0.5, dz = p ? this.pos.z - p.z : Math.random() - 0.5, l = Math.hypot(dx, dz) || 1; this.kx = dx / l * 7; this.kz = dz / l * 7; }
          _rp.copy(this.pos); _rp.y += 1.2; react(k, _rp, this.radius);
          SFX.freeze(); self.heart.addSparks(10); bus.emit('sealed', this);
        }
      };
      this.list.push(t);
    }
    this.active = districtId;
  }
  clear() { for (const t of this.list) this.scene.remove(t.art.group); this.list.length = 0; this.active = null; }
  get alive() { let n = 0; for (const t of this.list) if (t.alive) n++; return n; }

  update(dt, time, head) {
    if (rx) rx.update(dt);
    const d = DIFF[settings.difficulty];
    for (const t of this.list) {
      t.art.update(dt, time);
      if (t.alive) {
        const sp = t.slowT > 0 ? 0.3 : 1; if (t.slowT > 0) t.slowT -= dt;
        t.t += dt * sp;
        t.pos.set(t.home.x + Math.sin(t.t * 0.6) * 4, t.home.y + Math.sin(t.t * 1.1) * 1.5, t.home.z + Math.cos(t.t * 0.45) * 3);
        t.art.group.lookAt(head.x, t.pos.y, head.z);
        t.fire -= dt * sp;
        if (t.fire < 0.6 && t.fire + dt * sp >= 0.6) t.art.setState('attack'); // wind-up tell before every shot
        if (t.fire <= 0) {
          t.fire = d.enemyFireEvery * (0.8 + Math.random() * 0.6); t.art.setState('idle');
          if (t.pos.distanceToSquared(head) < 75 * 75) this.lob(t.pos, head);
          if (Math.random() < 0.25) bus.emit('taunt', TAUNTS[(Math.random() * TAUNTS.length) | 0]);
        }
      } else {
        t.sealedT += dt; const g = t.art.group, k = t.how;
        if (k === 'slime' || k === 'fire') { g.position.y -= dt * Math.min(3, t.sealedT * 1.6); g.rotation.z += dt * 0.35; }          // switched off, slumps down
        else if (k === 'impact' || k === 'punch' || k === 'quake') { g.position.x += t.kx * dt; g.position.z += t.kz * dt; g.position.y += dt * (4 - t.sealedT * 5); g.rotation.x += dt * 5; } // knocked tumbling
        else { g.position.y += dt * (k === 'freeze' ? 0.4 : 2); g.rotation.y += dt * 0.5; }
        if (t.sealedT > 4 && t.art.group.parent) this.scene.remove(t.art.group);
      }
    }
    for (const o of this.orbs) {
      if (!o.visible) continue;
      o.position.addScaledVector(o.userData.v, dt); o.userData.life -= dt; o.rotation.y += dt * 3;
      if (o.userData.life <= 0) { o.visible = false; continue; }
      if (o.position.distanceToSquared(head) < 0.5 * 0.5) { o.visible = false; this.heart.damage(d.enemyDmg); SFX.hurt(); }
    }
    if (this.active && this.list.length && this.alive === 0) { const id = this.active; this.active = null; bus.emit('raidClear', id); }
  }
  lob(from, head) {
    const o = this.orbs.find(x => !x.visible); if (!o) return;
    o.position.copy(from); o.position.y += 1.5;
    _d.subVectors(head, o.position).normalize();
    o.userData.v.copy(_d).multiplyScalar(8.5); o.userData.life = 9; o.visible = true;
  }
  hideOrbs() { for (const o of this.orbs) o.visible = false; }
}
