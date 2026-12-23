// Hand School: a 3-minute lesson with see-through ghost hands. Five core moves first, later moves one at a time as powers unlock.
// No static imports: gestures.js calls createSchool(ctx, api) and forwards every gesture to school.event().
// poseJoints() and MOVES are plain data and math, also used by the Hand Signs cards and by tools/gestures.test.mjs.

const F = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'];
const JN = ['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip', ...F.flatMap(f => [f + '-metacarpal', f + '-phalanx-proximal', f + '-phalanx-intermediate', f + '-phalanx-distal', f + '-tip'])];
// canonical right hand: wrist at 0, fingers along -Z, palm down, thumb on the left (metres)
const KX = [-0.026, -0.004, 0.016, 0.034], KZ = [-0.090, -0.095, -0.088, -0.078], SEG = [[0.045, 0.027, 0.022], [0.050, 0.031, 0.023], [0.045, 0.029, 0.023], [0.035, 0.021, 0.021]];
const BEND = [85, 105, 65].map(a => a * Math.PI / 180);
const T_OPEN = [[-0.022, -0.006, -0.028], [-0.046, -0.010, -0.052], [-0.060, -0.012, -0.078], [-0.068, -0.012, -0.102]], T_FIST = [[-0.022, -0.008, -0.028], [-0.038, -0.024, -0.054], [-0.026, -0.050, -0.066], [-0.006, -0.056, -0.066]];
export const newPose = () => ({ show: true, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, c: [0, 0, 0, 0, 0], pinch: 0 });
export const newJoints = () => { const o = {}; for (const n of JN) o[n] = { x: 0, y: 0, z: 0 }; return o; };
/** Fill `out` with 25 joint positions. p.c = curl 0..1 of thumb, index, middle, ring, pinky. p.pinch 0..1 brings the thumb to the index tip.
 *  Always described as a RIGHT hand; left = true mirrors the whole pose (x becomes -x). */
export function poseJoints(out, p, left) {
  const cx = Math.cos(p.rx), sx = Math.sin(p.rx), cy = Math.cos(p.ry), sy = Math.sin(p.ry), cz = Math.cos(p.rz), sz = Math.sin(p.rz), m = left ? -1 : 1;
  const set = (n, x, y, z) => { // roll, then pitch, then yaw
    const x1 = x * cz - y * sz, y1 = x * sz + y * cz, y2 = y1 * cx - z * sx, z2 = y1 * sx + z * cx, o = out[n];
    o.x = (p.x + x1 * cy + z2 * sy) * m; o.y = p.y + y2; o.z = p.z - x1 * sy + z2 * cy;
  };
  set('wrist', 0, 0, 0); let ix = 0, iy = 0, iz = 0;
  for (let f = 0; f < 4; f++) {
    let y = 0, z = KZ[f], a = 0; const x = KX[f], c = p.c[f + 1], b = 1 + f * 5;
    set(JN[b + 4], x * 0.6, 0, -0.03); set(JN[b + 5], x, y, z);
    for (let s = 0; s < 3; s++) { a += BEND[s] * c; y -= Math.sin(a) * SEG[f][s]; z -= Math.cos(a) * SEG[f][s]; set(JN[b + 6 + s], x, y, z); }
    if (f === 0) { ix = x; iy = y; iz = z; }
  }
  for (let k = 0; k < 4; k++) { const A = T_OPEN[k], B = T_FIST[k], c = p.c[0], q = p.pinch * (k / 3); let x = A[0] + (B[0] - A[0]) * c, y = A[1] + (B[1] - A[1]) * c, z = A[2] + (B[2] - A[2]) * c; x += (ix - 0.004 - x) * q; y += (iy - 0.008 - y) * q; z += (iz + 0.004 - z) * q; set(JN[1 + k], x, y, z); }
  return out;
}

// ---------- the moves ----------
const PI = Math.PI, ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x), ramp = (u, a, b) => ease((u - a) / (b - a)), bump = (u, a, b, c, d) => ramp(u, a, b) * (1 - ramp(u, c, d));
const at = (p, x, y, z, rx = 0, ry = 0, rz = 0) => { p.show = true; p.x = x; p.y = y; p.z = z; p.rx = rx; p.ry = ry; p.rz = rz; p.pinch = 0; };
const curl = (p, t, i, m, r, k) => { const c = p.c; c[0] = t; c[1] = i; c[2] = m; c[3] = r; c[4] = k; };
const flat = p => curl(p, 0, 0.03, 0.02, 0.03, 0.05), fist = p => curl(p, 1, 1, 1, 1, 1), relax = p => curl(p, 0.15, 0.22, 0.25, 0.28, 0.3), mix = (p, k) => curl(p, k, 0.03 + 0.97 * k, 0.02 + 0.98 * k, 0.03 + 0.97 * k, 0.05 + 0.95 * k);
// ghost(u, R, L): u runs 0..1 each loop; metres from the eyes, x right, y up, -z ahead. icon: see drawHand in menu.js
export const MOVES = {
  watch: { name: 'Watch Tap', hint: 'Tap your wrist: menu', need: 2, secs: 2.2, title: 'Tap your watch', text: 'Touch your other wrist with one finger, then lift it.', say: 'See the little watch on your wrist? Tap it. That opens the menu, any time.', icon: { c: [0.8, 0, 1, 1, 1], rot: 60, mark: 'watch' },
    ghost(u, R, L) { at(L, 0.09, -0.36, -0.30, 0.15, 0.5); relax(L); const d = bump(u, 0.2, 0.45, 0.62, 0.85); at(R, 0.065 - 0.02 * d, -0.196 - 0.055 * d, -0.206 - 0.005 * d, -0.45, 0.95, 0.2); curl(R, 0.7, 0.02, 0.95, 1, 1); } },
  pinch: { name: 'Spark Pinch', hint: 'Look, then pinch: choose or shoot', need: 3, secs: 1.8, title: 'Pinch to pick', text: 'Look at a bubble and touch your thumb to your pointer finger.', say: 'Look at a bubble, then pinch thumb and finger together. Pop!', icon: { c: [0.2, 0.45, 0.2, 0.15, 0.1], pinch: 1, rot: 0, mark: 'spark' },
    ghost(u, R, L) { L.show = false; const k = bump(u, 0.25, 0.42, 0.55, 0.72); at(R, 0.17, -0.27, -0.36, 0.35, 0.15, 0); curl(R, 0.1, 0.2 + 0.26 * k, 0.22, 0.2, 0.18); R.pinch = k; } },
  wing: { name: 'Wing Hand', hint: 'Flat hand low: tilt to fly', need: 3, secs: 5, title: 'Your hand is a wing', text: 'Rest your elbow. Flat hand, palm down, in front of your belly. Tilt to turn, tip up to climb.', say: 'Rest your elbow and hold one hand flat, palm down. Now you are flying. Tilt it like a wing, and go through the rings.', icon: { c: [0, 0, 0, 0, 0], rot: 0, mark: 'tilt' },
    ghost(u, R, L) { L.show = false; const r = Math.sin(u * PI * 2) * 0.45, p = Math.sin(u * PI * 4) * 0.22 * (u > 0.5 ? 1 : 0); at(R, 0.2, -0.36, -0.26, p, 0, r); flat(R); } },
  fold: { name: 'Wing Fold', hint: 'Close your wing hand: stop', need: 1, secs: 2.6, title: 'Fold to stop', text: 'While you fly, close your wing hand. You hover. Open it to go on.', say: 'Want to stop? Just close your wing hand.', icon: { c: [1, 1, 1, 1, 1], rot: 0, mark: 'stop' },
    ghost(u, R, L) { L.show = false; at(R, 0.2, -0.36, -0.26); mix(R, bump(u, 0.35, 0.5, 0.8, 0.95)); } },
  heart: { name: "Hero's Heart", hint: 'Hand on heart 2 s: exit', need: 1, secs: 3.2, title: 'Hand on your heart', text: 'Rest a flat hand on your chest until the ring is half full, then lift it.', say: 'Last one. Rest your hand on your heart. Hold it there any time you want to leave.', icon: { c: [0, 0, 0, 0, 0], rot: -90, mark: 'heart' },
    ghost(u, R, L) { L.show = false; const k = bump(u, 0.05, 0.25, 0.62, 0.8); at(R, 0.18 - 0.1 * k, -0.34 + 0.03 * k, -0.3 + 0.17 * k, 0, PI / 2, -PI / 2); flat(R); } },
  cruise: { name: 'Cruise Lock', hint: 'Hold the wing still 2 s, then rest', need: 1, secs: 4, title: 'Lock your speed', text: 'Hold your wing hand level and still for two seconds. Then drop it and rest. You keep flying.', say: 'Hold your wing still until the ring is full. Then rest your arm and enjoy the ride.', icon: { c: [0, 0, 0, 0, 0], rot: 0, mark: 'ring' },
    ghost(u, R, L) { L.show = false; const d = bump(u, 0.65, 0.8, 0.95, 1); at(R, 0.2 + 0.04 * d, -0.36 - 0.12 * d, -0.26 + 0.06 * d); flat(R); } },
  boost: { name: 'Hero Boost', hint: 'Both palms forward: top speed', need: 1, secs: 2.6, title: 'Boost!', text: 'Push both open palms forward for top speed. Five seconds at most, so your arms can rest.', say: 'Both palms forward. Whoosh!', icon: { c: [0, 0, 0, 0, 0], rot: 0, two: true, mark: 'fwd' },
    ghost(u, R, L) { const k = bump(u, 0.15, 0.4, 0.8, 0.95); for (const p of [R, L]) { at(p, 0.15, -0.24 + 0.04 * k, -0.24 - 0.18 * k, PI / 2); flat(p); } } },
  cup: { name: 'Comet Cup', hint: 'Palm up to charge, push to throw', need: 2, secs: 3.6, target: true, title: 'Grow a comet', text: 'Turn your palm up. A ball grows in your hand. Push it at the target.', say: 'Turn your palm up and watch it grow. Then push it away!', icon: { c: [0.2, 0.25, 0.25, 0.25, 0.25], rot: 180, mark: 'ball' },
    ghost(u, R, L) { L.show = false; const k = ramp(u, 0.62, 0.74) * (1 - ramp(u, 0.9, 1)); at(R, 0.16, -0.3 + 0.08 * k, -0.3 - 0.2 * k, 0.1 + 1.45 * k, 0, PI * (1 - k)); curl(R, 0.2, 0.2 * (1 - k), 0.2 * (1 - k), 0.2 * (1 - k), 0.2 * (1 - k)); } },
  beam: { name: 'Beam Finger', hint: 'Point: aimed beam', need: 1, secs: 2.6, target: true, title: 'Point and beam', text: 'Point your finger at the target. Keep the other fingers closed.', say: 'Point at it. That is all it takes.', icon: { c: [0.8, 0, 1, 1, 1], rot: 0, mark: 'beam' },
    ghost(u, R, L) { L.show = false; const k = bump(u, 0.15, 0.3, 0.85, 1); at(R, 0.17, -0.25, -0.36, 0.08); curl(R, 0.8, 0.3 - 0.28 * k, 0.3 + 0.68 * k, 0.3 + 0.7 * k, 0.3 + 0.7 * k); } },
  push: { name: 'Palm Blast', hint: 'One palm forward, hold: stream', need: 1, secs: 2.6, target: true, title: 'Palm Blast', text: 'Push one open palm forward and hold it.', say: 'One open palm forward, and hold.', icon: { c: [0, 0, 0, 0, 0], rot: 0, mark: 'fwd' },
    ghost(u, R, L) { L.show = false; const k = bump(u, 0.15, 0.35, 0.85, 1); at(R, 0.15, -0.24, -0.26 - 0.16 * k, PI / 2 * (0.4 + 0.6 * k)); flat(R); } },
  grab: { name: 'Grab and Throw', hint: 'Fist to grab, swing and open to throw', need: 2, secs: 3, title: 'Grab and throw', text: 'Close your hand to grab. Swing it forward and open it to throw.', say: 'Close your hand to grab. Swing, and let go.', icon: { c: [1, 0.8, 0.8, 0.8, 0.8], rot: 0, mark: 'arc' },
    ghost(u, R, L) { L.show = false; const k = ramp(u, 0.45, 0.62) * (1 - ramp(u, 0.88, 1)); at(R, 0.17, -0.2 + 0.06 * k, -0.28 - 0.22 * k, 0.5 * k); mix(R, 0.25 + 0.75 * bump(u, 0.12, 0.26, 0.56, 0.62)); } },
  punch: { name: 'Power Punch', hint: 'Short straight jab', need: 2, secs: 1.8, target: true, title: 'Power Punch', text: 'Make a fist and give a short, straight jab.', say: 'Short and straight. Pow!', icon: { c: [1, 1, 1, 1, 1], rot: 0, mark: 'fwd' },
    ghost(u, R, L) { L.show = false; const k = bump(u, 0.4, 0.5, 0.6, 0.85); at(R, 0.15, -0.25 + 0.03 * k, -0.24 - 0.2 * k); fist(R); } },
  flick: { name: 'Moon Flick', hint: 'Finger flick: send it flying', need: 2, secs: 2, target: true, title: 'Moon Flick', text: 'Hold your pointer finger back with your thumb, then snap it out.', say: 'Load it with your thumb. Now flick it to the moon!', icon: { c: [0.3, 0.1, 0.7, 0.8, 0.8], rot: 0, mark: 'spark' },
    ghost(u, R, L) { L.show = false; const k = bump(u, 0.1, 0.25, 0.55, 0.6); at(R, 0.17, -0.26, -0.36, 0.25); curl(R, 0.2, 0.02 + 0.56 * k, 0.5, 0.55, 0.6); R.pinch = k; } },
  shield: { name: 'Knuckle Wall', hint: 'Two still fists: shield', need: 1, secs: 2.6, title: 'Knuckle Wall', text: 'Hold two fists up, side by side, and keep them still.', say: 'Two fists, side by side. Nothing gets through.', icon: { c: [1, 1, 1, 1, 1], rot: 0, two: true, mark: 'shield' },
    ghost(u, R, L) { const k = bump(u, 0.1, 0.3, 0.85, 1); for (const p of [R, L]) { at(p, 0.17 - 0.1 * k, -0.3 + 0.1 * k, -0.33, 0.9); fist(p); } } },
  slam: { name: 'Ground Slam', hint: 'Both fists drop: quake', need: 1, secs: 2.4, title: 'Ground Slam', text: 'Lift both fists to your chest, then drop them together.', say: 'Both fists down together. Feel that?', icon: { c: [1, 1, 1, 1, 1], rot: 0, two: true, mark: 'down' },
    ghost(u, R, L) { const k = bump(u, 0.45, 0.55, 0.75, 0.95); for (const p of [R, L]) { at(p, 0.14, -0.2 - 0.24 * k, -0.33); fist(p); } } },
  'sig:fire': { name: 'Flower Burst', hint: 'Fist palm up, snap it open', need: 1, secs: 2.4, title: 'Flower Burst', text: 'Hold a fist with your palm up. Then snap it open.', say: 'Squeeze. Then bloom!', icon: { c: [0.1, 0, 0, 0, 0], rot: 180, mark: 'burst' }, ghost(u, R, L) { L.show = false; at(R, 0.16, -0.29, -0.32, 0.1, 0, PI); mix(R, 1 - bump(u, 0.55, 0.6, 0.85, 1)); } },
  'sig:ice': { name: 'Frost Fan', hint: 'Open palm, sweep sideways', need: 1, secs: 2.4, title: 'Frost Fan', text: 'Palm forward, then sweep your hand sideways.', say: 'Sweep a wall of ice.', icon: { c: [0, 0, 0, 0, 0], rot: 0, mark: 'side' }, ghost(u, R, L) { L.show = false; at(R, 0.28 - 0.32 * bump(u, 0.3, 0.55, 0.8, 1), -0.23, -0.38, PI / 2); flat(R); } },
  'sig:slime': { name: 'Jelly Wiggle', hint: 'Palm forward, wiggle fingers', need: 1, secs: 2.4, title: 'Jelly Wiggle', text: 'Palm forward and wiggle all your fingers.', say: 'Wiggle like jelly!', icon: { c: [0.1, 0.3, 0, 0.3, 0], rot: 0, mark: 'wave' }, ghost(u, R, L) { L.show = false; at(R, 0.16, -0.23, -0.36, PI / 2); for (let i = 0; i < 5; i++) R.c[i] = 0.25 + 0.22 * Math.sin(u * PI * 8 + i * 1.3); } },
  'sig:bounce': { name: 'Trampoline Pat', hint: 'Pat the air in the middle', need: 1, secs: 1.8, title: 'Trampoline Pat', text: 'Flat hand in the middle, palm down. Pat the air.', say: 'Pat the air, and boing!', icon: { c: [0, 0, 0, 0, 0], rot: 0, mark: 'down' }, ghost(u, R, L) { L.show = false; at(R, 0.02, -0.24 - 0.12 * bump(u, 0.35, 0.5, 0.55, 0.75), -0.34); flat(R); } },
  'sig:zip': { name: 'Twin Finger Zip', hint: 'Two fingers, flick forward', need: 1, secs: 1.8, title: 'Twin Finger Zip', text: 'Two fingers out, then flick your hand forward.', say: 'Two fingers, and zip!', icon: { c: [0.8, 0, 0, 1, 1], rot: 0, mark: 'fwd' }, ghost(u, R, L) { L.show = false; const k = bump(u, 0.4, 0.5, 0.65, 0.9); at(R, 0.16, -0.25, -0.28 - 0.14 * k, 0.35 - 0.4 * k); curl(R, 0.8, 0.02, 0.02, 1, 1); } },
  'sig:strength': { name: 'Knuckle Bump', hint: 'Bump your fists: power up', need: 1, secs: 2, title: 'Knuckle Bump', text: 'Bring your two fists together, knuckle to knuckle.', say: 'Bump them together. Power up!', icon: { c: [1, 1, 1, 1, 1], rot: 0, two: true, mark: 'spark' }, ghost(u, R, L) { const k = bump(u, 0.4, 0.55, 0.65, 0.9); for (const p of [R, L]) { at(p, 0.24 - 0.12 * k, -0.26, -0.34, 0, PI / 3); fist(p); } } }
};
const CORE = ['watch', 'pinch', 'wing', 'fold', 'heart'];
const DONE = { pinch: ['pinch'], fold: ['brake'], cruise: ['cruise', d => d.on], boost: ['boost', d => d.on], cup: ['cupEnd', d => d.thrown], beam: ['beam'], push: ['palmPush'], grab: ['fistEnd', d => d.vel && Math.hypot(d.vel.x, d.vel.y, d.vel.z) > 0.6], punch: ['punch'], flick: ['flick'], shield: ['shield', d => d.on], slam: ['quake'] };
const SIG_FOR = { kindle: 'fire', frostbyte: 'ice', gloop: 'slime', boing: 'bounce', zipp: 'zip', zman: 'strength' };
// spoken line of each move (assets/vo/manifest.json); a move without one is explained by its card alone
const VOICE = { watch: 'hand.wrist', pinch: 'hand.point', wing: 'hand.fly', fold: 'hand.fist', heart: 'hand.exit', cruise: 'hand.cruise', cup: 'hand.fire', beam: 'hand.point', push: 'hand.palm', grab: 'hand.grab', punch: 'hand.punch', flick: 'hand.flick', slam: 'hand.quake' };
const LEARN = { 'zman:fire': 'cup', 'zman:laser': 'beam', 'zman:freeze': 'push', 'zman:quake': 'slam', 'zman:zip': 'sig:zip', 'zman:bounce': 'sig:bounce' };

// ---------- the classroom ----------
const BONES = []; // [from, to, radius]
BONES.push(['wrist', JN[1], 0.0125], [JN[1], JN[2], 0.0115], [JN[2], JN[3], 0.0098], [JN[3], JN[4], 0.0085]);
for (let f = 0; f < 4; f++) { const b = 5 + f * 5, r = f === 3 ? 0.0074 : 0.0084; BONES.push(['wrist', JN[b], 0.013], [JN[b], JN[b + 1], 0.0125], [JN[b + 1], JN[b + 2], r + 0.0008], [JN[b + 2], JN[b + 3], r], [JN[b + 3], JN[b + 4], r - 0.0008]); }
for (let f = 0; f < 3; f++) BONES.push([JN[6 + f * 5], JN[11 + f * 5], 0.011]);

export function createSchool(ctx, api) {
  const { THREE, seat, scene, camera, settings, hands, bus } = ctx, V = THREE.Vector3;
  const poseR = newPose(), poseL = newPose(), jR = newJoints(), jL = newJoints();
  let built = null, list = [], idx = -1, id = null, move = null, got = 0, stepT = 0, playT = 0, doneT = 0, loop = 0, armed = false, wingT = 0, cardDirty = true, tip = '', tipT = 0, lostT = 0, core = false, startWait = 0, resume = 0, good = 0;
  const queue = []; let quietT = 0;
  // the school's own lines replace each other, so Odessa always talks about the move on the card
  const line = (key, keep) => { try { if (key) ctx.sys.vo?.line?.(key, 0, { tag: 'school', replace: !keep }); } catch (e) {} };

  function build() {
    if (built) return built;
    const g = new THREE.Group(); g.name = 'handSchool'; seat.add(g);
    const rim = extra => new THREE.ShaderMaterial(Object.assign({ transparent: true, depthWrite: false, uniforms: { uCol: { value: new THREE.Color(0x7cf4ff) }, uA: { value: 1 } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 p=vec4(position,1.0); vec3 n=normal;\n#ifdef USE_INSTANCING\n p=instanceMatrix*p; n=mat3(instanceMatrix)*n;\n#endif\n vec4 mv=modelViewMatrix*p; vN=normalize(normalMatrix*n); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform vec3 uCol; uniform float uA; varying vec3 vN; varying vec3 vV; void main(){ float f=pow(1.0-abs(dot(normalize(vN),normalize(vV))),1.8); gl_FragColor=vec4(mix(uCol*0.75,vec3(1.0),f*0.55),(0.5+0.5*f)*uA); }' }, extra));
    // ghost hands: rounded bones as instances, first into depth only so the inside never shows through
    const N = BONES.length * 2, cyl = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true), sph = new THREE.SphereGeometry(1, 14, 10), mat = rim({}), pre = rim({ colorWrite: false, depthWrite: true });
    const mk = (geo, m, n, order) => { const x = new THREE.InstancedMesh(geo, m, n); x.frustumCulled = false; x.renderOrder = order; x.position.set(0, 0.1, -0.34); g.add(x); return x; }; // the demo floats a little ahead of your own hands, where you can see it without looking down
    const cols = [mk(cyl, pre, N, 20), mk(cyl, mat, N, 21)], balls = [mk(sph, pre, N * 2, 20), mk(sph, mat, N * 2, 21)]; cols[0].instanceMatrix = cols[1].instanceMatrix; balls[0].instanceMatrix = balls[1].instanceMatrix;
    // card
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 420; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.32), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, fog: false, toneMapped: false })); card.renderOrder = 990; g.add(card);
    const btn = (label, gesture, x) => {
      const c = document.createElement('canvas'); c.width = 384; c.height = 96; const k = c.getContext('2d'); k.fillStyle = 'rgba(16,28,54,0.92)'; k.strokeStyle = 'rgba(124,244,255,0.7)'; k.lineWidth = 5; k.beginPath(); k.roundRect(4, 4, 376, 88, 44); k.fill(); k.stroke(); k.fillStyle = '#fff'; k.font = '700 38px Inter, system-ui, sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(label, 192, 50);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.06), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, fog: false, toneMapped: false })); m.renderOrder = 991; m.position.set(x, -0.205, 0.01); m.userData = { gazeable: true, dwell: true, dwellTime: 1.6, sys: 'gestures', gesture, lift: true }; card.add(m); return m;
    };
    const btns = [btn('Skip this move', 'skip', -0.14), btn('End lesson', 'end', 0.14)];
    // practice things
    const bubbles = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.075, 28, 20), rim({})); m.material.uniforms.uCol.value.setHex([0xff7fc0, 0xffd45a, 0x7dffb0][i]); m.visible = false; m.renderOrder = 22; g.add(m); return m; });
    const bull = new THREE.Group(); [[0.34, 0x20304f], [0.27, 0xffffff], [0.19, 0xff5f95], [0.1, 0xffffff]].forEach(([r, c], i) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.05 + i * 0.012, 40).rotateX(PI / 2), new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.05, emissive: c, emissiveIntensity: 0.18 })); bull.add(m); }); bull.visible = false; g.add(bull);
    const ring = new THREE.Group(), tm = new THREE.MeshBasicMaterial({ color: 0xffe07a, fog: false, toneMapped: false }), hm = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    ring.add(new THREE.Mesh(new THREE.TorusGeometry(5, 0.16, 12, 72), tm), new THREE.Mesh(new THREE.TorusGeometry(5, 0.5, 12, 72), hm)); ring.visible = false; scene.add(ring);
    return (built = { g, mat, pre, cols, balls, cv, tex, card, btns, bubbles, bull, ring });
  }

  const _a = new V(), _b = new V(), _d = new V(), _y = new V(0, 1, 0), _s = new V(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _w = new V();
  const O = p => _a.set(p.x, p.y, p.z);
  function drawGhost() {
    const B = built; let n = 0, k = 0;
    for (let h = 0; h < 2; h++) {
      const p = h ? poseL : poseR, J = h ? jL : jR; if (!p.show) continue; poseJoints(J, p, h === 1);
      for (let i = 0; i < BONES.length; i++) {
        const e = BONES[i], a = J[e[0]], b = J[e[1]], r = e[2]; O(a); _b.set(b.x, b.y, b.z); _d.subVectors(_b, _a); const l = _d.length() || 1e-4; _d.divideScalar(l); _q.setFromUnitVectors(_y, _d); _a.add(_b).multiplyScalar(0.5);
        B.cols[1].setMatrixAt(n++, _m.compose(_a, _q, _s.set(r, l, r))); _q.identity(); B.balls[1].setMatrixAt(k++, _m.compose(_b, _q, _s.set(r, r, r)));
      }
      const w = J.wrist; _q.identity(); B.balls[1].setMatrixAt(k++, _m.compose(O(w), _q, _s.set(0.0165, 0.0165, 0.0165)));
    }
    for (const m of B.cols) m.count = n; for (const m of B.balls) m.count = k; B.cols[1].instanceMatrix.needsUpdate = B.balls[1].instanceMatrix.needsUpdate = true;
  }
  function wrap(g, text, x, y, w, lh) { let line = ''; for (const t of text.split(' ')) { const s = line ? line + ' ' + t : t; if (g.measureText(s).width > w && line) { g.fillText(line, x, y); line = t; y += lh; } else line = s; } g.fillText(line, x, y); return y; }
  function drawCard() {
    const B = built, g = B.cv.getContext('2d'), W = 1024, H = 420, won = doneT > 0; g.clearRect(0, 0, W, H);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, won ? 'rgba(18,74,58,0.95)' : 'rgba(26,42,78,0.94)'); bg.addColorStop(1, 'rgba(9,15,32,0.94)'); g.fillStyle = bg; g.beginPath(); g.roundRect(8, 8, W - 16, H - 16, 52); g.fill(); g.lineWidth = 6; g.strokeStyle = won ? '#6dffb0' : 'rgba(124,244,255,0.75)'; g.stroke();
    g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = '#9fdcff'; g.font = '700 30px Inter, system-ui, sans-serif'; g.fillText(core ? `HAND SCHOOL   ${idx + 1} of ${list.length}` : 'HAND SCHOOL', 56, 72);
    g.fillStyle = '#fff'; g.font = '800 66px Inter, system-ui, sans-serif'; g.fillText(won ? 'Got it!' : move.title, 56, 150);
    g.font = '500 38px Inter, system-ui, sans-serif'; g.fillStyle = '#dbe8ff'; const y = won ? 0 : wrap(g, move.text, 56, 212, 910, 48);
    if (!won && tip) { g.fillStyle = '#ffd97a'; g.font = '700 36px Inter, system-ui, sans-serif'; g.fillText(tip, 56, Math.max(y + 56, 330)); }
    for (let i = 0; i < move.need; i++) { const x = W - 60 - (move.need - 1 - i) * 52; g.beginPath(); g.arc(x, 62, 17, 0, 7); g.fillStyle = i < got ? '#6dffb0' : 'rgba(255,255,255,0.16)'; g.fill(); }
    if (won) { g.strokeStyle = '#6dffb0'; g.lineWidth = 26; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(420, 290); g.lineTo(490, 350); g.lineTo(620, 220); g.stroke(); }
    B.tex.needsUpdate = true; cardDirty = false;
  }

  function begin(i) {
    idx = i; id = list[i]; move = MOVES[id]; got = 0; stepT = playT = doneT = wingT = loop = 0; armed = false; tip = ''; cardDirty = true; if (core) resume = i;
    const B = built; B.g.visible = true; B.bull.visible = !!move.target; B.bull.scale.setScalar(1); B.ring.visible = false; B.bubbles.forEach(b => { b.visible = id === 'pinch'; b.scale.setScalar(1); b.userData.pop = 0; });
    const first = core && i === 0; if (first) line('hand.start'); line(VOICE[id], first);
  }
  function hit() { // one success
    if (doneT > 0 || !move) return; got++; good = 1; cardDirty = true; api.sfx('spark', 'select');
    if (got >= move.need) { doneT = 1.6; api.sfx('container', 'select'); settings.moves = settings.moves || {}; settings.moves[id] = 1; ctx.saveSettings(); if (!core || id === 'pinch' || id === 'fold') line('hand.good'); sparkle(0xffe07a, 26); }
  }
  function sparkle(color, n) { try { built.card.getWorldPosition(_w); ctx.sys.fx?.sparks?.(_w, _d.set(0, 1, 0), n, color); } catch (e) {} }
  function next() { if (idx + 1 < list.length) begin(idx + 1); else finish(true); }
  function finish(all) {
    const was = core; S.active = false; list = []; id = null; move = null; if (built) { built.g.visible = false; built.ring.visible = false; }
    if (was) { settings.schoolDone = true; resume = 0; ctx.saveSettings(); if (all) { line('hand.done'); bus.emit('toast', 'More moves: Hand Signs in your menu'); } }
  }
  function placeRing() {
    const R = built.ring, r = ctx.rig, a = r.rotation.y + ctx.flight.yawBias + (got === 2 ? 0.55 : 0), d = got === 2 ? 34 : 26; camera.getWorldPosition(_w);
    R.position.set(_w.x - Math.sin(a) * d, Math.max((ctx.flight.minY ?? 2) + 4, Math.min((ctx.flight.maxY ?? 160) - 4, _w.y + (got === 2 ? 5 : 0))), _w.z - Math.cos(a) * d); R.rotation.set(0, a, 0); R.scale.setScalar(1); R.visible = true; R.userData.pop = 0;
  }
  function help() { // one fix at a time
    const E = api.engine, s0 = hands.shapes[0], s1 = hands.shapes[1]; if (!s0.tracked && !s1.tracked) return ctx.isDesk() ? '' : 'Raise your hand a little so I can see it';
    const s = s1.tracked ? s1 : s0, H = E.h[s === s1 ? 1 : 0];
    if (id === 'wing' || id === 'cruise') { if (hands.wing.active) return id === 'cruise' ? 'Level and still...' : got < 2 ? 'Fly through the ring' : 'Tilt left, tip up'; if (!s.open) return 'Open your hand flat'; if (s.palm.y > -0.88) return 'Turn your palm down'; if (H.ahead < 0.14) return 'A little further forward'; if (H.below < 0.18) return 'Lower, near your belly'; if (Math.abs(H.side) < 0.05) return 'A little to the side'; return 'Hold it still'; }
    if (id === 'heart') return s.fist ? 'Open your hand flat' : ''; if (id === 'cup') return s.palm.y < 0.6 && !H.cup ? 'Turn your palm up' : H.cup ? 'Now push it away!' : 'Hold it in front of you';
    if (id === 'push' || id === 'boost') return !s.open ? 'Open your hand' : H.pf < 0.78 ? 'Turn your palm forward' : H.ahead < 0.3 ? 'Push a little further' : ''; return '';
  }

  const S = {
    active: false, loose: false, gazeTargets: [], get step() { return id; },
    wants: n => S.active && id === n,
    start(what = 'core') {
      build(); core = what === 'core'; list = core ? CORE.slice() : MOVES[what] ? [what] : CORE.slice(); S.active = true; S.gazeTargets = built.btns; bus.emit('panelOpen'); begin(core && resume < CORE.length && !settings.schoolDone ? resume : 0);
    },
    stop(byPlayer = false) { if (S.active) { if (byPlayer) finish(false); else { const c = core; core = false; finish(false); core = c; } } S.gazeTargets = []; },
    skip() { if (S.active && doneT <= 0) { api.sfx('select'); next(); if (!S.active) S.gazeTargets = []; } },
    /** every gesture passes through here first; true = the lesson used it, the game does not see it */
    event(name, d) {
      if (!S.active || !built.g.visible) return false;
      if (name === 'menu' || name === 'back') { if (id === 'watch') hit(); else S.skip(); return true; }
      if (id === 'heart') { if (name === 'exitProgress') { if (d.p >= 0.45) armed = true; else if (d.p === 0 && armed) { armed = false; hit(); } return false; } if (name === 'exitHold') { armed = false; hit(); return true; } }
      if (name === 'pinch' || name === 'pinchEnd') { const h = ctx.gaze.hit; if (id !== 'pinch' || (h && h.userData.sys === 'gestures')) return false; if (name === 'pinch' && doneT <= 0) { const b = built.bubbles.find(x => x.visible && !x.userData.pop); if (b) b.userData.pop = 0.001; hit(); } return true; }
      if (id && id.startsWith('sig:')) { if (name === 'sig' && 'sig:' + d.kind === id) hit(); return false; }
      const D = DONE[id]; if (D && D[0] === name && (!D[1] || D[1](d || {}))) hit(); return false;
    },
    unlocked(d) { // a new power: teach its move once
      if (!d || !d.id) return; const h = d.heroId; let m = LEARN[d.id]; if (!m && d.id === h + ':stream') m = 'push'; if (!m && d.id === h + ':special' && SIG_FOR[h]) m = 'sig:' + SIG_FOR[h];
      if (m && !(settings.moves && settings.moves[m]) && !queue.includes(m)) { queue.push(m); quietT = 0; }
    },
    update(dt, t, panel, playing) {
      const ready = playing && !panel && !ctx.isPaused(); if (ctx.hud) ctx.hud.quiet = S.active && ready;
      if (!S.active) {
        if (!ready || !hands.anyTracked()) { startWait = 0; return; }
        if (!settings.schoolDone) { startWait += dt; if (startWait > 4) { startWait = 0; S.start('core'); } return; }
        if (queue.length && !(ctx.raids && ctx.raids.alive > 0)) { quietT += dt; if (quietT > 7) { quietT = 0; S.start(queue.shift()); } }
        return;
      }
      const B = built; if (B.g.visible && !ready) ctx.sys.vo?.drop?.('school'); B.g.visible = ready; if (id !== 'wing' || !ready) B.ring.visible = false; if (!ready) return;
      stepT += dt; good = Math.max(0, good - dt * 1.4);
      S.loose = stepT > 12; loop += dt / (move.secs * (S.loose ? 1.6 : 1)); if (loop > 1) loop -= 1;
      // the class sits in front of the chair, never glued to your head
      const yaw = api.engine.bodyYaw || 0, e = Math.min(1, dt * 5); B.g.position.lerp(camera.position, playT === 0 ? 1 : e); let dy = yaw - B.g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); B.g.rotation.y += dy * (playT === 0 ? 1 : Math.min(1, dt * 3)); playT += dt;
      B.card.position.set(0, 0.09, -1.35); B.card.rotation.set(0.05, 0, 0);
      move.ghost(loop, poseR, poseL); if (id === 'wing' && hands.wing.active) poseR.show = poseL.show = false; // you have it: the guide steps aside
      drawGhost(); const u = B.mat.uniforms; u.uA.value += ((doneT > 0 ? 0.25 : 0.85) - u.uA.value) * e; u.uCol.value.setRGB(0.2 + 0.05 * (1 - good), 0.9, 1 - good * 0.55);
      if (id === 'pinch') B.bubbles.forEach((b, i) => { const p = b.userData.pop; if (p) { b.userData.pop = p + dt * 5; b.scale.setScalar(1 + p); b.material.uniforms.uA.value = Math.max(0, 1 - p); if (p > 1) b.visible = false; } else b.material.uniforms.uA.value = 1; b.position.set((i - 1) * 0.26, -0.36 + Math.sin(t * 1.4 + i * 2) * 0.015, -1.2); });
      if (B.bull.visible) { B.bull.position.set(-0.6, -0.95, -3.2); B.bull.rotation.y = Math.sin(t * 0.9) * 0.25 + good * 6; B.bull.scale.setScalar(1 + good * 0.35); }
      if (id === 'wing' && doneT <= 0) {
        if (hands.wing.active && !hands.wing.folded) wingT += dt;
        if (got === 0 && wingT > 0.3) { hit(); placeRing(); }
        else if (got > 0) {
          const R = B.ring; if (!R.visible) placeRing(); camera.getWorldPosition(_w); const d = R.position.distanceTo(_w); R.children[1].material.opacity = 0.22 + 0.1 * Math.sin(t * 3);
          if (d < 6.5 || wingT > got * 16) { try { ctx.sys.fx?.sparks?.(R.position, _d.set(0, 1, 0), 40, 0xffe07a); } catch (x) {} hit(); if (doneT <= 0) placeRing(); else R.visible = false; }
          else if (d > 60) placeRing();
          else { _d.subVectors(R.position, _w); const f = ctx.flight.vel; if (d > 12 && _d.dot(f) < -d * 2) placeRing(); } // flew past it: put it in front again
        }
      }
      if ((tipT -= dt) <= 0) { tipT = 0.4; const h = stepT > 3 && doneT <= 0 ? help() : ''; if (h !== tip) { tip = h; cardDirty = true; } }
      if (doneT > 0) { doneT -= dt; if (doneT <= 0) { doneT = 0; next(); if (!S.active) { S.gazeTargets = []; return; } } }
      if (cardDirty) drawCard();
    }
  };
  return S;
}
