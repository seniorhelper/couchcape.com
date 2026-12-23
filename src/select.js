// Hero select: a two-row reveal stage. Look at a hero and the house lights dim, a beam finds them, they strike
// their signature pose and their card opens. Pinch, or hold your gaze, to choose.
import * as THREE from 'three';
import { POWERS } from './powers.js';

export const HERO_ORDER = ['ribbon', 'chrona', 'prism', 'verdant', 'fold', 'tinker', 'starling', 'zman', 'gloop', 'kindle', 'frostbyte', 'boing', 'zipp'];
export const HERO_FALLBACK_NAMES = { ribbon: 'Rally', chrona: 'Chrona', prism: 'Prisma', verdant: 'Verdant', fold: 'Origa', tinker: 'Tinker Red', starling: 'Starling', zman: 'Z-Man', gloop: 'Gloop', kindle: 'Kindle', frostbyte: 'Frostbyte', boing: 'Boing', zipp: 'Zipp' };
const I = (name, tagline, primary, secondary, accent, glow, build, strength, icons) => ({ name, tagline, colors: { primary, secondary, accent, glow }, build, strength, icons });
/** Data card per hero. build: 'm' | 'f' | 'slime'. strength 1..5. icons: small power glyphs drawn on the card. */
export const HERO_INFO = {
  ribbon: I('Rally', 'Turns strangers into a team in ten seconds flat.', 0x2a5cf4, 0x141c58, 0xff3a5e, 0x7fdcff, 'm', 3, ['ribbon', 'heart']),
  chrona: I('Chrona', 'Never late. Has, in fact, already been here.', 0x0f4a52, 0xf6eedc, 0xffb82e, 0xffc85a, 'f', 3, ['clock', 'shield']),
  prism: I('Prisma', 'Splits one bright idea into six.', 0x2a1c80, 0xb48aff, 0xffc24a, 0x7ff0ff, 'f', 3, ['prism', 'beam']),
  verdant: I('Verdant', 'Speaks softly. The trees do the shouting.', 0x24502c, 0x7a5230, 0x4fae34, 0xb8ff3c, 'm', 4, ['leaf', 'shield']),
  fold: I('Origa', 'Folds once, thinks twice, flies like a crane.', 0xfffaf0, 0x23222e, 0xff5a42, 0xff8a70, 'f', 2, ['crane', 'wind']),
  tinker: I('Tinker Red', 'Built that arm from a kettle and a dare.', 0xc8242e, 0x6a3d22, 0xe0a03a, 0x6af0ff, 'f', 3, ['gear', 'rocket']),
  starling: I('Starling', 'Wears the night sky. Returns it by morning.', 0x17134e, 0x4a38c0, 0xffc43a, 0xffe9a0, 'f', 4, ['star', 'orbit']),
  zman: I('Z-Man', 'Can lift a truck. Will carry your groceries.', 0x1450c8, 0xffb91e, 0xd8201c, 0x6fd0ff, 'm', 5, ['fist', 'beam', 'flame', 'quake']),
  gloop: I('Gloop', 'All slime, no bones. Please return his duck.', 0x2fc41e, 0x0b8a2a, 0xffcf1a, 0x86f03a, 'slime', 3, ['drop', 'puddle']),
  kindle: I('Kindle', 'Warm heart. Extremely warm hands.', 0x24191a, 0x4a3838, 0xb8552a, 0xff5a10, 'f', 4, ['flame', 'heart']),
  frostbyte: I('Frostbyte', 'Stays cool so everyone else can chill.', 0x2a6fb8, 0xe8f7ff, 0x6accf8, 0x9ff0ff, 'm', 4, ['flake', 'shield']),
  boing: I('Boing', 'Falls down seven times. Bounces back eight.', 0xff5a1e, 0xff3d96, 0xffc21a, 0x10c4c0, 'm', 3, ['spring', 'ball']),
  zipp: I('Zipp', 'Already back before you finish reading this.', 0x16181f, 0xe4ff1c, 0xb8c4d0, 0x3ae8ff, 'm', 2, ['bolt', 'wind']),
};

export let HERO_DEFS = {};
let KIT = null;
export async function loadHeroes() {
  const mods = await Promise.allSettled([import('./art/heroes-a.js'), import('./art/heroes-b.js'), import('./art/heroes-c.js'), import('./art/hero-kit.js')]);
  for (const m of mods) if (m.status === 'fulfilled') { Object.assign(HERO_DEFS, m.value.HEROES_A, m.value.HEROES_B, m.value.HEROES_C); if (m.value.BUILD) KIT = m.value; } else console.warn('hero art module failed', m.reason);
  return HERO_DEFS;
}
function fallbackHero(id) {
  const g = new THREE.Group(), c = (HERO_INFO[id] && HERO_INFO[id].colors.primary) || (POWERS[id] && POWERS[id].color) || 0x6fa8ff;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.0, 4, 12), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 })); body.position.y = 0.85;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshStandardMaterial({ color: 0xf1c7a0 })); head.position.y = 1.62;
  g.add(body, head);
  return { group: g, update() {}, cast() {}, signature() {}, gloveColor: c };
}
const MOBILE = typeof navigator !== 'undefined' && /android|mobile/i.test(navigator.userAgent);
/** opts.lod 0 full | 1 light (far row). opts.mini: 18 cm desk heroes (light mesh, small painted suit). */
export function buildHero(id, opts = {}) {
  const d = HERO_DEFS[id], B = KIT && KIT.BUILD, o = B && { lod: B.lod, size: B.size };
  if (B) { B.lod = opts.mini ? 1 : opts.lod || 0; B.size = opts.size || (opts.mini ? 512 : opts.lod ? (MOBILE ? 512 : 768) : 0); }
  try { if (d) return d.build(); } catch (e) { console.warn('hero build failed', id, e); } finally { if (B) Object.assign(B, o); }
  return fallbackHero(id);
}
export function heroName(id) { return (HERO_DEFS[id] && HERO_DEFS[id].name) || HERO_FALLBACK_NAMES[id]; }
const locked = (id) => !!(typeof window !== 'undefined' && window.VRPass && window.VRPass.ok && !window.VRPass.ok(id));

// ------------------------------------------------------------------ card art
const hex = (h) => '#' + (h >>> 0).toString(16).padStart(6, '0');
function glyph(g, k, x, y, s, col) { // small line icons, one stroke weight
  g.save(); g.translate(x, y); g.scale(s / 24, s / 24); g.strokeStyle = g.fillStyle = col; g.lineWidth = 2.4; g.lineCap = g.lineJoin = 'round';
  const L = (...p) => { g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); }, st = () => g.stroke(), O = (a, b, r) => { g.beginPath(); g.arc(a, b, r, 0, 7); }, star = (n, R, r) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI, q = i % 2 ? r : R; g.lineTo(Math.sin(a) * q, -Math.cos(a) * q); } g.closePath(); };
  switch (k) {
    case 'ribbon': g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-14, -14, -14, 10, 0, 0); g.bezierCurveTo(14, -14, 14, 10, 0, 0); st(); L([0, 0], [-6, 10]); st(); L([0, 0], [6, 10]); st(); break;
    case 'heart': g.beginPath(); g.moveTo(0, 9); g.bezierCurveTo(-16, -2, -7, -14, 0, -5); g.bezierCurveTo(7, -14, 16, -2, 0, 9); g.fill(); break;
    case 'clock': O(0, 0, 10); st(); L([0, -6], [0, 0], [5, 3]); st(); break;
    case 'shield': L([0, -10], [9, -7], [8, 3], [0, 10], [-8, 3], [-9, -7]); g.closePath(); st(); break;
    case 'prism': L([0, -9], [10, 8], [-10, 8]); g.closePath(); st(); L([-11, -4], [-4, -1]); st(); L([4, 0], [11, 3]); st(); break;
    case 'beam': L([-10, 0], [10, 0]); st(); L([2, -6], [10, 0], [2, 6]); st(); L([-9, -6], [-4, -6]); st(); L([-9, 6], [-4, 6]); st(); break;
    case 'leaf': g.beginPath(); g.moveTo(-8, 9); g.quadraticCurveTo(-10, -8, 9, -9); g.quadraticCurveTo(9, 9, -8, 9); st(); L([-8, 9], [4, -4]); st(); break;
    case 'crane': L([-11, -5], [0, 6], [11, -7], [2, -1], [0, 6]); st(); L([0, 6], [-5, 9]); st(); break;
    case 'wind': for (const [a, b] of [[-6, 8], [0, 11], [6, 5]]) { L([-10, a], [b, a]); st(); } break;
    case 'gear': star(8, 11, 8); st(); O(0, 0, 3.5); st(); break;
    case 'rocket': L([0, -11], [5, -3], [5, 5], [-5, 5], [-5, -3]); g.closePath(); st(); L([-2, 9], [0, 12], [2, 9]); st(); break;
    case 'star': star(5, 11, 4.8); g.fill(); break;
    case 'orbit': O(0, 0, 4); g.fill(); g.beginPath(); g.ellipse(0, 0, 11, 4.5, -0.5, 0, 7); st(); break;
    case 'fist': g.beginPath(); g.roundRect(-8, -7, 16, 14, 4); st(); for (const q of [-3.5, 0, 3.5]) { L([q, -7], [q, 0]); st(); } break;
    case 'flame': g.beginPath(); g.moveTo(0, -11); g.bezierCurveTo(12, 0, 8, 11, 0, 11); g.bezierCurveTo(-8, 11, -10, 2, -3, -2); g.quadraticCurveTo(0, -4, 0, -11); g.fill(); break;
    case 'quake': L([-11, 2], [-6, 2], [-3, -8], [1, 9], [4, -3], [6, 2], [11, 2]); st(); break;
    case 'drop': g.beginPath(); g.moveTo(0, -11); g.bezierCurveTo(14, 6, 7, 11, 0, 11); g.bezierCurveTo(-7, 11, -14, 6, 0, -11); g.fill(); break;
    case 'puddle': g.beginPath(); g.ellipse(0, 4, 11, 4.5, 0, 0, 7); st(); O(0, -6, 2.4); g.fill(); break;
    case 'flake': for (let i = 0; i < 3; i++) { g.rotate(Math.PI / 3); L([0, -11], [0, 11]); st(); L([-3, -9], [0, -6], [3, -9]); st(); L([-3, 9], [0, 6], [3, 9]); st(); } break;
    case 'spring': L([-6, 10], [6, 7], [-6, 3], [6, 0], [-6, -4], [6, -7], [-6, -10]); st(); break;
    case 'ball': O(0, 0, 7); g.fill(); break;
    case 'lock': g.beginPath(); g.roundRect(-8, -2, 16, 12, 3); g.fill(); g.beginPath(); g.arc(0, -3, 5.5, Math.PI, 0); st(); break;
    default: L([3, -11], [-6, 2], [0, 2], [-3, 11], [6, -2], [0, -2]); g.closePath(); g.fill();
  }
  g.restore();
}
const FONT = 'Inter, system-ui, sans-serif';
const bright = (h) => { const c = new THREE.Color(h), k = {}; c.getHSL(k); return '#' + c.setHSL(k.h, k.s, Math.max(0.66, k.l)).getHexString(); };
function drawCard(g, id) {
  const W = 1024, H = 512, n = HERO_INFO[id], P = POWERS[id] || {}, c = bright(n.colors.glow), lk = locked(id);
  g.clearRect(0, 0, W, H); const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, 'rgba(10,14,30,.94)'); bg.addColorStop(1, 'rgba(18,22,44,.9)'); g.fillStyle = bg; g.beginPath(); g.roundRect(8, 8, W - 16, H - 16, 44); g.fill(); g.lineWidth = 4; g.strokeStyle = c; g.globalAlpha = 0.8; g.stroke(); g.globalAlpha = 1;
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; g.font = `800 116px ${FONT}`; g.fillText(n.name, 60, 138);
  g.fillStyle = 'rgba(255,255,255,.88)'; g.font = `500 44px ${FONT}`; const w = n.tagline.split(' '); let l = '', y = 212; for (const q of w) { if (g.measureText(l + q).width > W - 120) { g.fillText(l, 60, y); y += 54; l = ''; } l += q + ' '; } g.fillText(l, 60, y);
  g.fillStyle = c; g.font = `700 50px ${FONT}`; g.fillText(P.name || '', 60, 366);
  n.icons.forEach((k, i) => glyph(g, k, W - 92 - (n.icons.length - 1 - i) * 88, 346, 66, c));
  g.font = `600 36px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText('Strength', 60, 446); for (let i = 0; i < 5; i++) { g.fillStyle = i < n.strength ? c : 'rgba(255,255,255,.18)'; g.beginPath(); g.roundRect(232 + i * 56, 420, 44, 26, 8); g.fill(); }
  g.textAlign = 'right'; g.fillStyle = '#fff'; g.font = `600 36px ${FONT}`; if (lk) { g.fillText('Needs the All-Access Pass', W - 60, 446); glyph(g, 'lock', W - 86, 92, 60, '#fff'); } else g.fillText('Pinch, or keep looking', W - 60, 446);
}

// ------------------------------------------------------------------ stage
const FRONT = ['prism', 'gloop', 'ribbon', 'zman', 'boing', 'zipp', 'starling'], BACK = ['chrona', 'verdant', 'kindle', 'frostbyte', 'tinker', 'fold'];
const EYE_R = 6.5, BACK_R = 8.9, RISE = 1.05, STEP = 0.265;
const BEAM_V = 'varying vec2 v; varying vec3 n, e; void main(){ v = uv; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); e = normalize(-p.xyz); gl_Position = projectionMatrix * p; }';

export class Lineup {
  constructor(scene, center, facingTo) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    this.group.position.copy(center); this.group.lookAt(facingTo.x, center.y, facingTo.z); // +Z of the group faces the player
    this.items = []; this.hover = null; this.cardId = null; this.time = 0; this.lockSig = '';
    const metal = new THREE.MeshStandardMaterial({ color: 0x2a3048, roughness: 0.32, metalness: 0.75 }), padGeo = new THREE.CylinderGeometry(0.6, 0.66, 0.16, 36);
    this._deck(metal);
    const place = (ids, back) => ids.forEach((id, i) => {
      const a = (i - (ids.length - 1) / 2) * STEP, r = back ? BACK_R : EYE_R, y = back ? RISE : 0, info = HERO_INFO[id], slot = new THREE.Group();
      slot.position.set(Math.sin(a) * r, y, EYE_R - Math.cos(a) * r); slot.rotation.y = -a;
      const pad = new THREE.Mesh(padGeo, metal); pad.position.y = 0.08; slot.add(pad);
      // an empty holder first; the real hero is built a moment later so loading never stalls on thirteen sculpts
      const hero = { group: new THREE.Group(), gloveColor: info.colors.glow, update() {}, cast() {}, signature() {}, setLit() {}, ready: false }; hero.group.position.y = 0.16; slot.add(hero.group);
      const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 2.2, 8), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.y = 1.2; hit.userData = { gazeable: true, dwell: true, dwellTime: 1.8, heroId: id }; slot.add(hit); // longer hold so browsing never auto-picks
      this.group.add(slot); this.items.push({ id, slot, hero, hit, back, a, r, y, lit: 1, on: false });
    });
    place(FRONT, false); place(BACK, true);
    this._rims(); this._labels(); this._beam(); this._card();
    this.queue = ['ribbon', 'zman', ...HERO_ORDER.filter((q) => q !== 'ribbon' && q !== 'zman')];
    this._fill(); const step = () => { if (!this.queue.length || this.dead) return; this._fill(); this.timer = setTimeout(step, MOBILE ? 140 : 40); }; this.timer = setTimeout(step, 60);
  }
  _fill() { // sculpt the next hero in the queue
    const id = this.queue.shift(), it = this.items.find((x) => x.id === id); if (!it) return;
    const h = buildHero(id, { lod: it.back || MOBILE ? 1 : 0 }), g = it.hero.group; g.add(h.group);
    h.group.traverse((o) => { if (o.isSkinnedMesh && !o.material.transparent && !(MOBILE && it.back)) o.castShadow = true; });
    it.hero = Object.assign(Object.create(h), { group: g, ready: true, update: (dt, t) => h.update(dt, t), cast: () => h.cast(), signature: (v) => h.signature && h.signature(v), setLit: (v) => h.setLit && h.setLit(v), gloveColor: h.gloveColor }); it.pop = 0;
  }
  _deck(metal) { // raised second tier: a curved step with a lit nose, and the back wall of light
    const seg = (r0, r1, y, a, m) => { const g = new THREE.RingGeometry(r0, r1, 48, 1, Math.PI / 2 - a, a * 2); g.rotateX(-Math.PI / 2); const o = new THREE.Mesh(g, m); o.position.set(0, y, EYE_R); this.group.add(o); return o; }, A = 0.98;
    const wall = (r, y0, h, m) => { const g = new THREE.CylinderGeometry(r, r, h, 48, 1, true, Math.PI - A, A * 2), o = new THREE.Mesh(g, m); o.position.set(0, y0 + h / 2, EYE_R); this.group.add(o); return o; };
    const face = metal.clone(); face.side = THREE.BackSide; face.color.setHex(0x1c2136); const top = metal.clone(); top.roughness = 0.4; top.color.setHex(0x222840);
    seg(BACK_R - 0.95, BACK_R + 0.95, RISE, A, top); wall(BACK_R - 0.95, 0, RISE, face);
    const led = new THREE.MeshBasicMaterial({ color: 0x8fd8ff, side: THREE.DoubleSide }); wall(BACK_R - 0.955, RISE - 0.05, 0.03, led); wall(BACK_R - 0.955, RISE * 0.48, 0.012, led); this.led = led;
  }
  _rims() { // one instanced glow ring per plinth, in the hero's own colour
    const g = new THREE.TorusGeometry(0.61, 0.014, 6, 48); g.rotateX(Math.PI / 2); const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff }), this.items.length), M = new THREE.Matrix4(), c = new THREE.Color();
    this.items.forEach((it, i) => { M.makeTranslation(it.slot.position.x, it.y + 0.155, it.slot.position.z); m.setMatrixAt(i, M); m.setColorAt(i, c.setHex(HERO_INFO[it.id].colors.glow)); }); m.frustumCulled = false; this.group.add(m);
  }
  _labels() { // every name in one texture and one draw call, standing on the plinth edge
    const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; this.lg = c.getContext('2d'); this.lt = new THREE.CanvasTexture(c); this.lt.colorSpace = THREE.SRGBColorSpace; this.lt.anisotropy = 4;
    const p = [], uv = [], ix = [], v = new THREE.Vector3(); this.items.forEach((it, i) => { const u0 = (i % 2) / 2, v1 = 1 - Math.floor(i / 2) / 7, b = p.length / 3; for (const [x, y, u, w] of [[-0.44, -0.12, 0, 0], [0.44, -0.12, 1, 0], [-0.44, 0.12, 0, 1], [0.44, 0.12, 1, 1]]) { v.set(x, y, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), -0.5).add(new THREE.Vector3(0, 0.2, 0.74)).applyAxisAngle(new THREE.Vector3(0, 1, 0), -it.a).add(it.slot.position); p.push(v.x, v.y, v.z); uv.push(u0 + u * 0.5, v1 - (1 - w) / 7); } ix.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.lt, transparent: true, fog: false, toneMapped: false })); m.frustumCulled = false; m.renderOrder = 6; this.group.add(m); this._drawLabels();
  }
  _drawLabels() {
    const sig = HERO_ORDER.map((q) => (locked(q) ? 1 : 0)).join(''); if (sig === this.lockSig) return; this.lockSig = sig; const g = this.lg; g.clearRect(0, 0, 1024, 1024); g.textAlign = 'center'; g.textBaseline = 'middle';
    this.items.forEach((it, i) => { const x = (i % 2) * 512, y = Math.floor(i / 2) * 1024 / 7, h = 1024 / 7, c = bright(HERO_INFO[it.id].colors.glow), lk = locked(it.id); g.fillStyle = 'rgba(10,14,30,.88)'; g.beginPath(); g.roundRect(x + 10, y + 12, 492, h - 24, 34); g.fill(); g.strokeStyle = c; g.lineWidth = 4; g.stroke(); g.fillStyle = '#fff'; g.font = `800 66px ${FONT}`; g.fillText(HERO_INFO[it.id].name, x + 256 - (lk ? 28 : 0), y + h / 2 + 3); if (lk) glyph(g, 'lock', x + 456, y + h / 2, 46, c); });
    this.lt.needsUpdate = true; if (this.cardId) this._show(this.cardId);
  }
  _beam() { // soft shader spotlight (no real light, so nothing recompiles when it swings)
    const g = new THREE.CylinderGeometry(0.16, 0.92, 5.2, 32, 1, true); g.translate(0, 2.6, 0); this.bm = new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(0xffffff) }, a: { value: 0 }, t: { value: 0 } }, vertexShader: BEAM_V, fragmentShader: 'uniform vec3 c; uniform float a, t; varying vec2 v; varying vec3 n, e; void main(){ float f = pow(abs(dot(normalize(n), normalize(e))), 2.2); float d = .85 + .15 * sin(v.x * 40. + t * .6) * sin(v.x * 17. - t * .4); gl_FragColor = vec4(c * f * d * smoothstep(0., .25, v.y) * mix(.35, 1., v.y) * a * .2, 1.); }', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
    this.beam = new THREE.Mesh(g, this.bm); this.beam.renderOrder = 4; this.beam.visible = false; this.group.add(this.beam);
    this.pm = new THREE.ShaderMaterial({ uniforms: this.bm.uniforms, vertexShader: BEAM_V, fragmentShader: 'uniform vec3 c; uniform float a, t; varying vec2 v; void main(){ float r = length(v - .5) * 2.; float w = smoothstep(.06, 0., abs(r - fract(t * .55))) * (1. - fract(t * .55)); gl_FragColor = vec4(c * (smoothstep(1., .2, r) * .28 + w * .6) * a, 1.); }', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    const p = new THREE.PlaneGeometry(2.3, 2.3); p.rotateX(-Math.PI / 2); this.pool = new THREE.Mesh(p, this.pm); this.pool.visible = false; this.pool.renderOrder = 3; this.group.add(this.pool);
  }
  _card() {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; this.cg = c.getContext('2d'); this.ct = new THREE.CanvasTexture(c); this.ct.colorSpace = THREE.SRGBColorSpace; this.ct.anisotropy = 4;
    this.card = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.95), new THREE.MeshBasicMaterial({ map: this.ct, transparent: true, fog: false, toneMapped: false, depthTest: false, opacity: 0 })); this.card.renderOrder = 990; this.card.visible = false; this.group.add(this.card);
  }
  _show(id) { this.cardId = id; drawCard(this.cg, id); this.ct.needsUpdate = true; }
  get hitTargets() { return this.items.map((i) => i.hit); }
  /** gaze or mouse says who; the arrow keys override it until the gaze moves to someone else */
  setHover(id) { if (id && id !== this.gazeId) { if (this.gazeId && this.keyId) { this.keyId = null; for (const x of this.items) x.hit.userData.dwell = true; } this.gazeId = id; } this.hover = this.keyId || id; }
  step(code) {
    const dx = code === 'ArrowRight' ? 1 : code === 'ArrowLeft' ? -1 : 0, up = code === 'ArrowUp', down = code === 'ArrowDown'; if (!dx && !up && !down) return false;
    const it = this.items.find((x) => x.id === (this.keyId || this.hover || 'zman')); let next = null;
    if (dx) { const row = this.items.filter((x) => x.back === it.back), i = row.indexOf(it) + dx; next = row[i] || this.items.find((x) => x.back !== it.back && (dx > 0 ? x.a < -0.6 : x.a > 0.6)); }
    else if (up !== it.back) next = this.items.filter((x) => x.back === up).sort((p, q) => Math.abs(p.a - it.a) - Math.abs(q.a - it.a))[0];
    if (next) this.keyId = this.hover = next.id; for (const x of this.items) x.hit.userData.dwell = false; return true; // the resting mouse must not pick someone else meanwhile
  }
  choose(id) { const it = this.items.find((x) => x.id === id); if (it) { it.hero.cast(); this.flash = 1; } }
  update(dt, t) {
    this.time += dt; const e = Math.min(1, dt * 8), hv = this.hover && this.items.find((x) => x.id === this.hover); this.flash = Math.max(0, (this.flash || 0) - dt * 1.5);
    if ((this.lt_ = (this.lt_ || 0) - dt) <= 0) { this.lt_ = 1; this._drawLabels(); }
    for (const it of this.items) {
      const on = it === hv; if (on !== it.on) { it.on = on; it.hero.signature(on); }
      const w = hv ? (on ? 1.12 : 0.42) : 1; if (Math.abs(w - it.lit) > 0.004) { it.lit += (w - it.lit) * e; it.hero.setLit(it.lit); }
      if (it.pop !== undefined && it.pop < 1) { it.pop = Math.min(1, it.pop + dt * 2.6); const q = it.pop, s = 1 + 2.2 * Math.pow(q - 1, 3) + 1.2 * Math.pow(q - 1, 2); it.hero.group.scale.setScalar(Math.max(0.01, s)); }
      it.hero.update(dt, t); const s = on ? 1.07 : 1; it.slot.scale.x += (s - it.slot.scale.x) * e; it.slot.scale.y = it.slot.scale.z = it.slot.scale.x;
    }
    const U = this.bm.uniforms, a = U.a.value; U.t.value = this.time;
    if (hv) { const p = hv.slot.position; if (this.cardId !== hv.id) { this._show(hv.id); this.card.material.opacity = 0; U.a.value = 0; } this.beam.position.set(p.x, p.y + 0.17, p.z); this.pool.position.set(p.x, p.y + 0.172, p.z); U.c.value.setHex(HERO_INFO[hv.id].colors.glow).lerp(_w, 0.45);
      const r = hv.r - 0.35; this.card.position.set(Math.sin(hv.a) * r, hv.y + 2.92, EYE_R - Math.cos(hv.a) * r); this.card.rotation.set(0.08, -hv.a, 0, 'YXZ'); }
    U.a.value += ((hv ? 1 + this.flash * 1.5 : 0) - U.a.value) * e; this.beam.visible = this.pool.visible = a > 0.01 || !!hv; this.card.material.opacity += ((hv ? 1 : 0) - this.card.material.opacity) * Math.min(1, dt * 9); this.card.visible = this.card.material.opacity > 0.02;
    this.led.color.setHex(0x8fd8ff).multiplyScalar(0.75 + 0.25 * Math.sin(this.time * 1.4));
  }
  dispose() { this.dead = true; clearTimeout(this.timer); this.scene.remove(this.group); }
}
const _w = new THREE.Color(0xffffff);
