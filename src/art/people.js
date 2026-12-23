// CouchCape realistic people. makePerson({ seed, age:'child'|'adult'|'elder', outfit, sex }) ->
//   { group, update(dt,t), walkTo(vec3)->Promise, wave(), cheer(), setPose(name), lookAt(vec3|null), talk(on), say, height, dispose() }
// One continuous GPU-skinned mesh per person (sculpted head, real eyes that blink and follow you, painted skin, hair and
// clothes with folds). Everyone shares one shader program; each has one small painted picture. All built in code:
// the body kit is lifted from the owner's MyLifeVR people (levels/metro/people/*).
import * as THREE from 'three';
import { createPerson, OUTFITS, POSE_NAMES, ANIMATIONS } from '../levels/metro/people/people.js';

const AGES = { child: [7, 11], adult: [22, 52], elder: [70, 82] };
const WEAR = {
  child: ['school-kid', 'casual-hoodie', 'casual-tee-jeans'],
  elder: ['sweater-slacks', 'casual-shirt-chinos', 'sweater-slacks'],
  adult: ['casual-shirt-chinos', 'business-casual', 'casual-hoodie', 'casual-tee-jeans', 'sweater-slacks', 'athletic'],
};
// friendly names for poses that are really looping clips in the kit
const CLIP_POSE = { idle: 'idle', walk: 'walk', talk: 'talk', listen: 'listen', sit: 'sit-idle', type: 'type', phone: 'phone-call', read: 'read', cheer: 'cheer', wave: 'wave', point: 'point', carry: 'carry' };
export { OUTFITS };
export const POSES = [...new Set([...Object.keys(CLIP_POSE), ...POSE_NAMES])];

export function makePerson({ seed = 1, age = 'adult', outfit, sex, hair, skin, eyes, glasses, facialHair, build, detail = 'extra' } = {}) {
  const s = (seed >>> 0) || 1, band = AGES[age] || AGES.adult;
  const years = typeof age === 'number' ? age : band[0] + ((s * 2654435761) >>> 0) % (band[1] - band[0] + 1);
  const list = WEAR[age] || WEAR.adult;
  const wear = OUTFITS.includes(outfit) ? outfit : list[s % list.length];
  const p = createPerson({ seed: s, age: years, sex: sex === 'female' ? 'f' : sex === 'male' ? 'm' : sex, outfit: wear, hair, skin, eyes, glasses, facialHair, build, detail, expression: 'neutral' });
  let run = false, happy = 0;
  const api = {
    group: p.group, height: p.height, person: p, material: p.material, age, walking: false,
    update(dt, t) {
      if (happy > 0) { happy -= dt; if (happy <= 0) p.setExpression('neutral'); }
      p.update(dt, t); api.walking = !!p._walk;
    },
    /** Walk (or hurry) to a point in the parent's space. Height is left to the caller (flat pavements). */
    walkTo(v, { speed = 1.15, hurry = false } = {}) { run = hurry; return p.walkTo(v.x, v.z, { speed: run ? 2 : speed }); },
    stop() { if (p._walk) { const w = p._walk; p._walk = null; if (w.resolve) w.resolve(false); p.play('idle', { fade: 0.3 }); } },
    wave() { happy = 4; p.setExpression('smile'); if (!p._walk) p.play('wave', { loop: false, fade: 0.25 }); },
    cheer(secs = 5) { happy = secs; p.setExpression('smile'); if (!p._walk) p.play('cheer', { loop: false, fade: 0.2 }); },
    worry(on = true) { p.setExpression(on ? 'concern' : 'neutral'); },
    smile(secs = 4) { happy = secs; p.setExpression('smile'); },
    talk(on) { p.talk(on); },
    lookAt(v) { p.lookAt(v); },
    hold(obj, side) { p.hold(obj, side); },
    headPos(out = new THREE.Vector3()) { return p.headWorldPos(out); },
    setPose(name) {
      if (CLIP_POSE[name] && ANIMATIONS.includes(CLIP_POSE[name])) p.play(CLIP_POSE[name], { fade: 0.3 });
      else if (POSE_NAMES.includes(name)) p.pose(name);
      return api;
    },
    dispose() { p.dispose(); },
  };
  return api;
}
