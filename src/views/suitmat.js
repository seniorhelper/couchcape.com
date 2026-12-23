// Suit surface shader: one patch for gauntlets, body and cape. Adds real-scale cloth weave, leather grain, metal scratches,
// panel grooves and edge wear in BIND space (so detail never swims when a limb bends), plus the per-hero skins:
// slime (gloop), smoulder (kindle), frost (frostbyte). Cost: 3 small texture reads per pixel. Everything is generated in code, once.
import * as THREE from 'three';

let _det = null;
/** 256px tile, RGBA = weave height, leather height, soft noise, scratches. One tile = 3.2 cm of cloth. */
export function detailTex() {
  if (_det) return _det;
  const S = 256, N = S * S, d = new Uint8Array(N * 4);
  let a = 77; const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  const lat = (n) => { const L = new Float32Array(n * n); for (let i = 0; i < L.length; i++) L[i] = r(); return (x, y) => { const u = x / S * n, v = y / S * n, i = Math.floor(u), j = Math.floor(v); let f = u - i, g = v - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const p = (I, J) => L[(J % n) * n + (I % n)]; return (p(i, j) * (1 - f) + p(i + 1, j) * f) * (1 - g) + (p(i, j + 1) * (1 - f) + p(i + 1, j + 1) * f) * g; }; };
  const n1 = lat(4), n2 = lat(9), n3 = lat(21), n4 = lat(64);
  const C = 26, px = [], py = []; for (let i = 0; i < C * C; i++) { px.push(r()); py.push(r()); } // leather pebbles
  const scr = new Float32Array(N);
  for (let s = 0; s < 70; s++) { let x = r() * S, y = r() * S; const an = r() * 6.283, L = 14 + r() * 70, dx = Math.cos(an), dy = Math.sin(an), v = 0.35 + r() * 0.65; for (let t = 0; t < L; t++) { const xi = ((x + dx * t) | 0) + S * 2 & 255, yi = ((y + dy * t) | 0) + S * 2 & 255; scr[yi * S + xi] = Math.max(scr[yi * S + xi], v * Math.sin(t / L * Math.PI)); } }
  const cell = S / 24;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    // 2x2 twill weave: diagonal ribs, the look of real stretch suit cloth
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), fx = x / cell - cx, fy = y / cell - cy, on = ((cx + cy) & 3) < 2;
    const we = Math.pow(Math.sin(Math.PI * (on ? fy : fx)), 0.55) * (on ? 1 : 0.72) + (n4(x, y) - 0.5) * 0.14;
    const u = x / S * C, v = y / S * C, gx = Math.floor(u), gy = Math.floor(v); let d1 = 9, d2 = 9;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const k = ((gy + q + C) % C) * C + ((gx + p + C) % C), ex = gx + p + px[k] - u, ey = gy + q + py[k] - v, e = Math.sqrt(ex * ex + ey * ey); if (e < d1) { d2 = d1; d1 = e; } else if (e < d2) d2 = e; }
    const le = Math.min(1, (d2 - d1) * 2.2);
    d[i * 4] = Math.max(0, Math.min(1, we)) * 255; d[i * 4 + 1] = (le * 0.85 + n3(x, y) * 0.15) * 255;
    d[i * 4 + 2] = (n1(x, y) * 0.45 + n2(x, y) * 0.3 + n3(x, y) * 0.17 + n4(x, y) * 0.08) * 255; d[i * 4 + 3] = scr[i] * 255;
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return (_det = t);
}

/** shared clock for every suit material: the views system (or the gauntlets) advances it once per frame */
export const SUIT_TIME = { value: 0 };
/** 0..1: how melted a slime suit is right now (Gloop's liquid body) */
export const SUIT_MELT = { value: 0 };

const VERT_HEAD = 'varying vec3 vBP; varying vec3 vBN;\nuniform float uSuitT, uMelt;\n';
const FRAG_HEAD = `varying vec3 vBP; varying vec3 vBN;
uniform sampler2D uDet; uniform vec4 uSuit; uniform vec3 uRimC, uGlowC, uInnerC, uTrimC; uniform float uGlowK, uSuitT, uMelt;
vec3 suitBump(vec3 N, float h) {
  vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp);
  vec3 r1 = cross(sy, N), r2 = cross(N, sx); float det = dot(sx, r1) * faceDirectionS;
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * N - g);
}
float grv(float d, float w) { return 1.0 - smoothstep(0.0, w, abs(d)); }
`;

/**
 * mat: MeshStandardMaterial. o: { kind:'atlas'|'glove'|'armor'|'cape', fx:'none'|'slime'|'frost'|'ember', sel (0 weave .. 0.5 leather .. 1 hard),
 *   bump (metres), wear 0..1, rim: hex, rimK, glow: hex, inner: hex, trim: hex, panels:boolean }
 */
export function patchSuit(mat, o = {}) {
  const kind = o.kind || 'glove', fx = o.fx || 'none';
  const U = mat.userData.suit = {
    uDet: { value: detailTex() }, uSuit: { value: new THREE.Vector4(o.sel ?? 0, o.bump ?? 0.00022, o.wear ?? 0.4, 1) },
    uRimC: { value: new THREE.Color(o.rim ?? 0xbfe0ff).multiplyScalar(o.rimK ?? 0.12) }, uGlowC: { value: new THREE.Color(o.glow ?? 0x7cf4ff) },
    uInnerC: { value: new THREE.Color(o.inner ?? 0x401020) }, uTrimC: { value: new THREE.Color(o.trim ?? 0xffd84d) }, uGlowK: { value: 1 }, uSuitT: SUIT_TIME, uMelt: SUIT_MELT
  };
  mat.customProgramCacheKey = () => `suit3|${kind}|${fx}|${o.panels ? 1 : 0}`;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    let vs = sh.vertexShader, fs = sh.fragmentShader;
    vs = VERT_HEAD + (kind === 'cape' ? 'attribute vec3 aBind;\n' : '') + vs.replace('#include <begin_vertex>', `#include <begin_vertex>
      ${kind === 'cape' ? 'vBP = aBind; vBN = vec3(0.0, 0.0, 1.0);' : 'vBP = position; vBN = normal;'}
      ${fx === 'slime' ? 'transformed += normal * (sin(position.z * 46.0 + uSuitT * 3.1) * 0.0016 + sin(position.x * 61.0 - uSuitT * 2.3 + position.y * 40.0) * 0.0012) * (1.0 + 2.6 * uMelt);\n      { float dr = pow(0.5 + 0.5 * sin(position.x * 88.0 + position.z * 37.0), 3.0), fl = fract(uSuitT * 0.8 + sin(position.x * 40.0) * 0.5); transformed.y -= uMelt * (0.004 + 0.02 * dr * fl) * step(normal.y, 0.35); }' : ''}`);
    fs = fs.replace('#include <common>', '#include <common>\n#define faceDirectionS 1.0\n').replace('void main() {', FRAG_HEAD + 'void main() {');
    // selector: which micro surface this pixel is made of
    const sel = kind === 'atlas' ? 'texelRoughness.r' : 'uSuit.x';
    fs = fs.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    {
      vec3 bw = pow(abs(normalize(vBN)) + 1e-4, vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
      vec3 bp = vBP * 31.0;
      vec4 dT = ${kind === 'cape' ? 'texture2D(uDet, bp.xy)' : 'texture2D(uDet, bp.zy) * bw.x + texture2D(uDet, bp.xz) * bw.y + texture2D(uDet, bp.xy) * bw.z'};
      float sSel = ${sel}, hard = smoothstep(0.62, 0.9, sSel), lea = smoothstep(0.2, 0.45, sSel);
      float hh = mix(mix(dT.r, dT.g, lea), dT.a * -0.22, hard) * uSuit.y;
      float cavity = mix(mix(0.80 + 0.24 * dT.r, 0.86 + 0.16 * dT.g, lea), 1.0, hard);
      ${o.panels ? `{ // machined panel lines on the bracer: three rings, two rails, worn paint along their edges
        float z = vBP.z, an = atan(vBP.x, vBP.y + 0.003); float on = smoothstep(0.034, 0.04, z);
        float r1 = min(min(abs(z - 0.066), abs(z - 0.122)), abs(z - 0.178)), r2 = abs(abs(an) - 1.02) * 0.036;
        r2 = mix(r2, 1.0, step(0.178, z)); float gd = min(r1, r2);
        float fw = fwidth(z) + fwidth(vBP.x), soft = 1.0 / (1.0 + fw * 1400.0); float gv = (1.0 - smoothstep(0.0003, 0.0011 + fw, gd)) * on * min(1.0, 0.0022 / (fw + 0.0011)); hh -= gv * 0.0007 * soft; cavity *= 1.0 - 0.62 * gv;
        float wr = (1.0 - smoothstep(0.0012, 0.0042, gd)) * on * (1.0 - gv); wr = smoothstep(0.62, 0.86, dT.b + wr * 0.34) * uSuit.z;
        vec2 bc = vec2(fract((z - 0.038) / 0.028) - 0.5, (abs(an) - 1.02) * 1.25 - 0.17); float bolt = 1.0 - smoothstep(0.07, 0.1 + fw * 30.0, length(bc)); bolt *= on * step(z, 0.176) * (1.0 - smoothstep(0.0009, 0.0022, fw));
        hh += bolt * 0.0009 * soft; diffuseColor.rgb = mix(diffuseColor.rgb, uTrimC, bolt * 0.8);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.5 + 0.22, wr * 0.4); roughnessFactor = mix(roughnessFactor, 0.34, wr); metalnessFactor = mix(metalnessFactor, 0.95, wr); }` : ''}
      float chips = smoothstep(0.70, 0.80, dT.b) * hard * uSuit.z;
      diffuseColor.rgb *= cavity * (0.93 + 0.14 * dT.b);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55 + vec3(0.2), max(chips * 0.10, dT.a * hard * 0.3 * uSuit.z));
      roughnessFactor = clamp(roughnessFactor * mix(1.0, 0.78 + 0.5 * dT.b, hard) + (1.0 - hard) * (0.5 - dT.r) * 0.12, 0.04, 1.0);
      normal = suitBump(normal, hh);
      vec3 V = normalize(vViewPosition); float ndv = clamp(dot(normal, V), 0.0, 1.0), fr = pow(1.0 - ndv, 3.0);
      ${kind === 'cape' ? `if (!gl_FrontFacing) { diffuseColor.rgb = uInnerC * cavity; roughnessFactor = 0.42; }
      else { float hem = max(1.0 - smoothstep(0.0205, 0.022, min(vBP.x, vBP.z - vBP.x)), 1.0 - smoothstep(0.028, 0.03, 1.02 - vBP.y)); diffuseColor.rgb = mix(diffuseColor.rgb, uTrimC * cavity, hem); metalnessFactor = mix(metalnessFactor, 0.55, hem); roughnessFactor = mix(roughnessFactor, 0.38, hem); }` : ''}
      ${kind === 'atlas' ? 'totalEmissiveRadiance += uGlowC * sampledDiffuseColor.a * uGlowK;' : ''}
      ${fx === 'frost' ? `{ float n = texture2D(uDet, vBP.xz * 7.0 + 0.3).b * 0.6 + dT.b * 0.4, up = clamp(vBN.y * 0.5 + 0.5, 0.0, 1.0);
        float f = smoothstep(${kind === 'atlas' ? '0.50, 0.74' : '0.44, 0.64'}, n + (up - 0.5) * 0.18); float fern = texture2D(uDet, vBP.zx * 15.0).a;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.92, 1.0) * (0.86 + 0.25 * dT.g), f * 0.78); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.98, 1.0), fern * 0.5);
        roughnessFactor = mix(roughnessFactor, 0.52, f); metalnessFactor *= 1.0 - f; normal = suitBump(normal, f * 0.0007 + dT.g * f * 0.0002);
        float sp = texture2D(uDet, vBP.zy * 83.0 + vBP.x * 40.0).g; sp = pow(fract(sp * 7.0 + ndv * 5.0), 34.0) * f; totalEmissiveRadiance += vec3(0.75, 0.92, 1.0) * sp * 0.8; }` : ''}
      ${fx === 'ember' ? `{ float n = texture2D(uDet, vBP.xz * 5.5 + vBP.y * 3.0).b, n2 = texture2D(uDet, vBP.zy * 11.0).b;
        float heat = smoothstep(0.30, 0.62, texture2D(uDet, vBP.xz * 2.3 + vec2(0.0, uSuitT * 0.035)).b + ${kind === 'atlas' ? '0.0' : '0.1'});
        float cr = 1.0 - smoothstep(0.004, 0.03, abs(n * 0.65 + n2 * 0.35 - 0.5)); float ch = 1.0 - smoothstep(0.42, 0.62, n);
        diffuseColor.rgb *= mix(1.0, 0.42, ch * 0.8); roughnessFactor = mix(roughnessFactor, 0.92, ch * 0.7);
        totalEmissiveRadiance += mix(vec3(1.0, 0.16, 0.01), vec3(1.0, 0.62, 0.16), cr * heat) * cr * heat * 1.9 * uGlowK; }` : ''}
      ${fx === 'slime' ? `{ vec2 bu = fract(vBP.zy * 52.0 + vec2(0.0, -uSuitT * 0.05)) - 0.5; float cellr = texture2D(uDet, floor(vBP.zy * 52.0) * 0.137).b;
        float bub = (1.0 - smoothstep(0.0, 0.03, abs(length(bu) - (cellr - 0.3) * 0.7))) * step(0.45, cellr);
        float thick = 0.5 + 0.5 * texture2D(uDet, vBP.xz * 3.0 + uSuitT * 0.02).b; diffuseColor.rgb *= 0.62 + 0.55 * thick; diffuseColor.rgb += bub * 0.10; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.15 + vec3(0.03, 0.07, 0.0), uMelt);
        totalEmissiveRadiance += diffuseColor.rgb * (0.05 + 0.28 * fr); roughnessFactor = 0.06; metalnessFactor = 0.0; diffuseColor.a = mix(0.72, 0.97, clamp(fr * 1.6 + 0.35 * (1.0 - thick), 0.0, 1.0)) * mix(1.0, 0.74, uMelt); }` : ''}
      totalEmissiveRadiance += uRimC * fr;
    }`);
    sh.vertexShader = vs; sh.fragmentShader = fs;
  };
  if (fx === 'slime') { mat.transparent = true; mat.depthWrite = true; }
  mat.needsUpdate = true; return mat;
}
/** which special skin a hero wears */
export const SKIN_FX = { gloop: 'slime', kindle: 'ember', frostbyte: 'frost' };
