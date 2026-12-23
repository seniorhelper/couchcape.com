// High Peaks: one sun, one sky, one haze for every material in the level.
// The haze formula is the same one the game's sky dome uses at its rim, so far ridges melt into the sky.
import * as THREE from 'three';
import { PRESETS } from '../../gfx/lighting.js';

// the lighting preset this level asks for (only added when the graphics engine does not ship one)
const FALLBACK = {
  sky: 'atmo', pal: { top: 0x1b4fae, mid: 0x5b9ae4, hor: 0xd3e5f4, low: 0xbfd4ea, nadir: 0x9db8d6, sun: 0xfff3da, fog: 0xb3cbe6, fogSun: 0xffe0b4, fogSunAmt: 0.38, haze: 0.6, sunSize: 0.02 },
  sunDir: [0.72, 0.5, 0.27], sunColor: 0xfff0d8, sunI: 3.3, hemiSky: 0xa8c9f4, hemiGround: 0x8b9088, hemiI: 0.6,
  fog: { color: 0xb3cbe6, near: 160, far: 4600 }, bg: 0xb3cbe6, tone: THREE.ACESFilmicToneMapping, exposure: 1.05, env: 0.75,
};
if (!PRESETS.summit) PRESETS.summit = FALLBACK;
// low side light: every buttress and gully reads, and the baked shadows in ./art match it
PRESETS.summit.sunDir = [0.76, 0.52, -0.1];

export function makeEnv(offset) {
  const p = PRESETS.summit, pal = p.pal || {}, fc = pal.fog ?? (p.fog && p.fog.color) ?? 0xb3cbe6, fs = pal.fogSun ?? p.fogSun ?? 0xffe0b4, fa = pal.fogSunAmt ?? p.fogSunAmt ?? 0.3, k = 1 / Math.PI, c = (h, m) => new THREE.Color(h).multiplyScalar(m);
  const sun = new THREE.Vector3().fromArray(p.sunDir).normalize();
  return {
    uTime: { value: 0 }, uOff: { value: offset.clone() }, uSun: { value: sun }, uSunC: { value: c(p.sunColor, p.sunI * k * 1.12) },
    uSkyC: { value: c(p.hemiSky, 0.82) }, uGndC: { value: c(0x8b8a74, 0.34) },
    uFogC: { value: new THREE.Color(fc) }, uFogS: { value: new THREE.Color(fs).multiplyScalar(fa) }, uFogK: { value: 0.00046 },
    uWind: { value: 1 }, uMist: { value: 0 }, uExpo: { value: 1 }, uVeil: { value: 1 },
  };
}
export const HEAD = `
uniform float uTime, uFogK, uWind, uMist, uVeil, uExpo; uniform vec3 uOff, uSun, uSunC, uSkyC, uGndC, uFogC, uFogS;
vec3 aerial(vec3 c, vec3 wp){
  vec3 v = wp - cameraPosition; float d = length(v); vec3 r = v / max(d, 1e-3);
  float b = 0.0022, t = r.y * b * d, q = abs(t) < 1e-3 ? 1.0 : (1.0 - exp(-t)) / t;
  float od = uFogK * exp(-b * max(cameraPosition.y - 60.0, 0.0)) * d * clamp(q, 0.0, 6.0);
  vec3 f = uFogC + uFogS * pow(max(dot(r, uSun), 0.0), 6.0);
  c *= uExpo; float ml = 1.0 - exp(-uMist * max(d - 9.0, 0.0)); c = mix(c, vec3(0.25, 0.31, 0.25) + uSunC * 0.36 * pow(max(dot(r, uSun), 0.0), 4.0), ml);          // soft air under the trees
  return mix(c * exp(-od * vec3(0.75, 0.95, 1.25)) + f * (1.0 - exp(-od * vec3(0.8, 1.0, 1.3))), f, uVeil);
}
vec3 amb(vec3 n){ return mix(uGndC, uSkyC, n.y * 0.5 + 0.5); }
vec3 skyAt(vec3 r){ float y = max(r.y, 0.0); vec3 c = mix(vec3(0.66,0.78,0.9), vec3(0.11,0.32,0.75), smoothstep(0.0, 0.5, y)); return c + uSunC * 0.25 * pow(max(dot(r, uSun), 0.0), 40.0); }
`;
export const TAIL = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;
export const NOISE = `
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }
float fb(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.62, 1.19, -1.19, 1.62) * p + 5.3; a *= 0.5; } return s / 0.969; }
`;
