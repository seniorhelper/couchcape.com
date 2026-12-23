// How each hero's own body looks when you wear it. Colours extend the gauntlet table (herohands.js STYLES) so hands and suit always match.
//   m = muscle (0.6 slim .. 1.75 huge), w = shoulder/torso width, f = female build, base/side/yoke/pants/boot = cloth colours,
//   pattern = what is pressed into the cloth, badge = chest plate outline, emblem = drawing in emblems.js of suitatlas.js,
//   pads = pauldron style, abs = armoured ab pads, cape = [outside, lining] or null, sel = cloth (0 weave, 0.42 leather, 1 hard/wet)
import { STYLES } from '../herohands.js';

export const BODY = {
  ribbon:    { m: 1.0, w: 1.0, base: 0x2a49c8, side: 0x141c58, yoke: 0xf2f7ff, pants: 0x1b2f96, boot: 0xe6efff, pattern: 'ribbon', badge: 'shield', emblem: 'chevron', pads: 'layer', cape: [0x2f5cf0, 0xbfe0ff], cape2: 0xf2f7ff },
  chrona:    { m: 0.82, w: 0.9, f: true, base: 0xa8622e, side: 0x5a3018, yoke: 0xf4ecda, pants: 0x6e3c1c, boot: 0xd98e4e, pattern: 'gear', badge: 'circle', emblem: 'clock', pads: 'round', cape: [0x8a3d1c, 0xf2b23c], cape2: 0xf6a030, sel: 0.42 },
  prism:     { m: 0.8, w: 0.88, f: true, base: 0x5a3fc0, side: 0x2c2078, yoke: 0xc9a8ff, pants: 0x3a2c98, boot: 0xeadcff, pattern: 'facet', badge: 'diamond', emblem: 'gem', pads: 'spike', cape: [0x7a4fe0, 0x9ff4ff], cape2: 0xf5c04a },
  verdant:   { m: 1.05, w: 1.02, base: 0x35663c, side: 0x1f3a26, yoke: 0x55703c, pants: 0x2c4a2c, boot: 0x5a4028, pattern: 'vine', badge: 'shield', emblem: 'leaf', pads: 'layer', cape: [0x2f7a34, 0x9ad24a], cape2: 0x8fe03c, sel: 0.42 },
  fold:      { m: 0.85, w: 0.92, f: true, base: 0xefe6d8, side: 0x806660, yoke: 0xff9a7c, pants: 0x6a5650, boot: 0xf7f1e6, pattern: 'fold', badge: 'diamond', emblem: 'crane', pads: 'spike', cape: [0xf7f1e6, 0xff8a6b], cape2: 0xff8a6b },
  tinker:    { m: 1.0, w: 1.0, base: 0x7a2230, side: 0x4a2a1a, yoke: 0xc08434, pants: 0x4a3020, boot: 0x5b3320, pattern: 'rivet', badge: 'circle', emblem: 'gear', pads: 'round', cape: [0x7e1526, 0xd99a3c], cape2: 0xf6cc6a, sel: 0.42 },
  starling:  { m: 0.92, w: 0.96, base: 0x28246e, side: 0x120f38, yoke: 0x3a4598, pants: 0x1c1850, boot: 0xffc83d, pattern: 'stars', badge: 'circle', emblem: 'star', pads: 'layer', cape: [0x1c1850, 0xffc83d], cape2: 0xffd56a },
  zman:      { m: 1.7, w: 1.17, base: 0x1a49d0, side: 0x0b1f6e, yoke: 0x1238a8, pants: 0x0f2c92, boot: 0xe0a21c, pattern: 'hex', badge: 'shield', emblem: 'z', pads: 'champ', abs: true, cape: [0xd8960f, 0x1640b4], cape2: 0xffe08a },
  gloop:     { m: 1.1, w: 1.04, base: 0x55d41e, side: 0x36a814, yoke: 0x86f23c, pants: 0x46c01a, boot: 0x36a814, pattern: 'slime', badge: 'blob', emblem: 'drop', pads: 'blob', cape: [0x55d41e, 0xb8ff6a], cape2: 0xd8ff8a, sel: 1 },
  kindle:    { m: 1.12, w: 1.04, base: 0x5c1a12, side: 0x1e0f0e, yoke: 0xa8310f, pants: 0x2a1512, boot: 0x7c1c10, pattern: 'flame', badge: 'shield', emblem: 'flame', pads: 'spike', cape: [0x8c1f0c, 0xff9a2a], cape2: 0xf08a24, sel: 0.42 },
  frostbyte: { m: 0.95, w: 0.97, base: 0x2f78b4, side: 0x153c66, yoke: 0xcfeefc, pants: 0x1d5488, boot: 0xe6f7ff, pattern: 'ice', badge: 'hex', emblem: 'flake', pads: 'spike', cape: [0x9fd8f2, 0x2f78b4], cape2: 0xffffff },
  boing:     { m: 0.9, w: 0.95, base: 0xf04a9c, side: 0x8c1a5c, yoke: 0x25d0c8, pants: 0xc22c7c, boot: 0x25d0c8, pattern: 'rubber', badge: 'circle', emblem: 'ring', pads: 'round', cape: [0x25d0c8, 0xfff06a], cape2: 0xff5fa8, sel: 0.42 },
  zipp:      { m: 0.95, w: 0.95, base: 0x22242e, side: 0xf5c814, yoke: 0xf5c814, pants: 0x1b1c24, boot: 0xf5c814, pattern: 'bolt', badge: 'diamond', emblem: 'bolt', pads: 'spike', cape: [0xf5c814, 0x17181f], cape2: 0x7fe9ff }
};
/** full style for any hero id; ids the table does not know get a clean blue suit instead of a crash */
export function bodyStyle(id) {
  const g = STYLES[id] || STYLES.ribbon, b = BODY[id] || { m: 1, w: 1, base: g.suit2, side: g.suit, yoke: g.armor, pants: g.suit, boot: g.armor, pattern: 'hex', badge: 'shield', emblem: 'star', pads: 'layer', cape: [g.armor, g.glow], cape2: g.trim };
  return { id, sel: 0, abs: false, f: false, ...g, ...b, g };
}
