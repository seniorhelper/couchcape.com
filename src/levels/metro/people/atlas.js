// CouchCape people (from the owner's MyLifeVR people kit): texture atlas layout shared by geometry (UVs) and painters. Units are 1/1024 of the atlas.
export const REG = {
  head:   [0, 0, 512, 512],
  eye:    [512, 0, 128, 128],
  ear:    [640, 0, 64, 64],
  mouth:  [640, 64, 32, 32],
  swatch: [704, 0, 320, 64],     // 10 flat colors for accessories, 32 px each
  hair:   [512, 128, 256, 128],
  hand:   [768, 64, 128, 192],
  shoe:   [896, 64, 128, 128],
  arm:    [512, 256, 192, 384],
  leg:    [704, 256, 192, 512],
  acc:    [896, 256, 128, 512],  // hats, packs, panels
  torso:  [0, 512, 512, 384],
  pelvis: [0, 896, 256, 128],
  misc:   [256, 896, 256, 128],
  extra:  [512, 640, 192, 384]   // apron / gown panels
};
const S = 1024;
/** Atlas uv for region-local (u, v), v = 0 at the bottom of the region. Writes into out[0..1]. */
export function ruv(name, u, v, out) {
  const r = REG[name];
  const pad = 1.5;
  const x = r[0] + pad + u * (r[2] - 2 * pad), y = r[1] + pad + (1 - v) * (r[3] - 2 * pad);
  out[0] = x / S; out[1] = 1 - y / S;
  return out;
}
/** uv for the middle of flat color swatch k (0..9); t (0..1) picks a slightly lighter/darker shade vertically. */
export function swatchUV(k, t, out) {
  const r = REG.swatch;
  out[0] = (r[0] + k * 32 + 16) / S; out[1] = 1 - (r[1] + 8 + (1 - t) * 48) / S;
  return out;
}
/** Canvas rectangle of a region at atlas size `size`. */
export function rect(name, size) {
  const r = REG[name], k = size / S;
  return { x: r[0] * k, y: r[1] * k, w: r[2] * k, h: r[3] * k };
}
