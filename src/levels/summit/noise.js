// High Peaks: deterministic maths shared by the game and by the offline height bake (no three.js import here).
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// 2D gradient noise, about -1..1
const P = new Uint8Array(512), GX = new Float32Array(256), GY = new Float32Array(256);
{ const r = rng(90210), p = []; for (let i = 0; i < 256; i++) { p.push(i); const a = r() * Math.PI * 2; GX[i] = Math.cos(a); GY[i] = Math.sin(a); }
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0, t = p[i]; p[i] = p[j]; p[j] = t; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
export function gn(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, X = xi & 255, Y = yi & 255;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = P[P[X] + Y], b = P[P[X + 1] + Y], c = P[P[X] + ((Y + 1) & 255)], d = P[P[X + 1] + ((Y + 1) & 255)];
  const n0 = GX[a] * fx + GY[a] * fy, n1 = GX[b] * (fx - 1) + GY[b] * fy, n2 = GX[c] * fx + GY[c] * (fy - 1), n3 = GX[d] * (fx - 1) + GY[d] * (fy - 1);
  return (n0 + (n1 - n0) * u + (n2 - n0) * v + (n0 - n1 - n2 + n3) * u * v) * 1.5;
}
export function fbm(x, y, o = 4, g = 0.5) { let s = 0, a = 1, n = 0; for (let i = 0; i < o; i++) { s += gn(x, y) * a; n += a; a *= g; const t = x * 1.62 + y * 1.19; y = y * 1.62 - x * 1.19 + 7.3; x = t + 3.1; } return s / n; }
export function ridged(x, y, o = 5) { let s = 0, a = 1, n = 0, w = 1; for (let i = 0; i < o; i++) { let v = 1 - Math.abs(gn(x, y)); v *= v; s += v * a * w; n += a; w = clamp(v * 1.6); a *= 0.5; const t = x * 1.62 + y * 1.19; y = y * 1.62 - x * 1.19 + 11.7; x = t + 5.9; } return s / n; }

// ---------------------------------------------------------------- the map, in level-local metres (x right, z toward the start)
export const HALF = 864, STEP = 8, N = 217;              // baked inner heightfield
export const OHALF = 3600, OSTEP = 72, ON = 101;         // baked far ranges
export const FOREST = { x: -144, z: 144, r: 125 };
export const LAKE = { x: 318, z: -412, r: 62, y: 166 };
export const CAMP = { x: -118, z: -262, y: 104 };
export const HUT = { x: 66, z: 36 };
export const LOG = { x: -36, z: 236 };                   // robot logging clearing at the forest edge
export const CLOUD_Y = 74;                               // top of the cloud sea in the east valley
export const valleyX = (z) => -120 - 40 * Math.sin((z - 100) / 170) + ss(280, 860, z) * 130;
export const valleyFloor = (z) => 62 - (z - 140) * 0.045 + ss(-90, -330, z) * 34;
export const streamX = (z) => -150 + 26 * Math.sin(z / 31) + 13 * Math.sin(z / 13.5 + 1.2) + (z - 144) * 0.10;
