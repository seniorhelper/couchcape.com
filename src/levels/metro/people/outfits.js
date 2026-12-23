// CouchCape people (from the owner's MyLifeVR people kit): outfits. Each outfit gives a garment shape (for the body mesh), fabrics and painted details,
// plus accessory geometry (hats, packs, belts, glasses) built in acc.js.
import { clamp, lerp, sstep } from './core.js';
import { hex } from './paint.js';

const H = c => (typeof c === 'string' ? hex(c) : c);
const seamD = (a, w = 0.003) => Math.exp(-(a * a) / (w * w));

/* ---------- reusable painters (u, v, c, X, Y, ctx) for the torso ---------- */
function collarCrew(u, v, c, X, Y, t, rib = 0.018) {
  const y = Y - (t.vNeck * t.torsoH);
  // rib band around the neckline: the top of the region
  const top = (1 - v) * t.torsoH;
  if (top < rib) { t.darken(c, 0.05 + 0.04 * (Math.sin(X * 900) * 0.5 + 0.5)); if (top < 0.003 || Math.abs(top - rib) < 0.0025) t.darken(c, 0.12); }
  void y;
}
function vNeck(u, v, c, X, Y, t, depth = 0.11, rib = 0.014) {
  const top = (1 - v) * t.torsoH, ax = Math.abs(X);
  const edge = depth * (1 - ax / 0.085);
  if (ax < 0.085 && top < edge) { t.skinCol(u, v, c); if (edge - top < 0.006) { c[0] *= 0.82; c[1] *= 0.80; c[2] *= 0.80; } return true; }
  if (ax < 0.095 && top < edge + rib && Math.abs(u - 0.5) < 0.2) t.darken(c, 0.07);
  return false;
}
function placket(u, v, c, X, Y, t, { from = 0, w = 0.018, btn = [235, 232, 225], spacing = 0.085, open = 0.06 } = {}) {
  const top = (1 - v) * t.torsoH, ax = Math.abs(X);
  if (v < from) return;
  if (ax < w) { t.darken(c, ax > w - 0.002 ? 0.12 : 0.0); if (ax < 0.0015) t.darken(c, 0.12); }
  // buttons
  const by = Y % spacing;
  if (ax < 0.005 && Math.abs(by - spacing * 0.5) < 0.005 && top > open) { c[0] = btn[0]; c[1] = btn[1]; c[2] = btn[2]; if (ax > 0.0035) t.darken(c, 0.2); }
}
function shirtCollar(u, v, c, X, Y, t, col = null, spread = 0.07, depth = 0.085, open = 0.0) {
  const top = (1 - v) * t.torsoH, ax = Math.abs(X);
  // collar points as painted flaps lying on the chest; neck opening shows skin
  if (open > 0 && ax < 0.03 * (1 - top / open) + 0.006 && top < open) { t.skinCol(u, v, c); return; }
  const inFlap = top < depth * (1 - Math.pow(ax / spread, 1.5)) + 0.012 && ax < spread;
  if (inFlap) {
    if (col) { c[0] = col[0]; c[1] = col[1]; c[2] = col[2]; }
    c[0] *= 1.04; c[1] *= 1.04; c[2] *= 1.04;
    const e = Math.abs(top - (depth * (1 - Math.pow(ax / spread, 1.5)) + 0.012));
    if (e < 0.004) t.darken(c, 0.25 * (1 - e / 0.004));
    if (ax < 0.003) t.darken(c, 0.2);
  }
  // collar band around the back of the neck
  if (top < 0.03) { if (top > 0.027) t.darken(c, 0.15); }
}
function chestPocket(u, v, c, X, Y, t, side = 1, w = 0.11, h = 0.125, flap = false) {
  const cx = 0.092 * side, cy = (t.vChest + 0.05) * t.torsoH;
  const dx = X - cx, dy = Y - cy;
  if (Math.abs(dx) < w / 2 && dy < h * 0.35 && dy > -h * 0.65) {
    const e = Math.min(w / 2 - Math.abs(dx), h * 0.35 - dy, dy + h * 0.65);
    if (e < 0.004) t.darken(c, 0.16); else if (e < 0.007) t.darken(c, -0.03);
    if (flap && dy > h * 0.35 - 0.035 && dy < h * 0.35 - 0.031) t.darken(c, 0.2);
  }
}
function nameTape(u, v, c, X, Y, t, side, col, txtCol, w = 0.11, h = 0.028, y0 = null) {
  const cx = 0.095 * side, cy = y0 === null ? (t.vChest + 0.10) * t.torsoH : y0;
  if (Math.abs(X - cx) < w / 2 && Math.abs(Y - cy) < h / 2) {
    c[0] = col[0]; c[1] = col[1]; c[2] = col[2];
    const e = Math.min(w / 2 - Math.abs(X - cx), h / 2 - Math.abs(Y - cy)); if (e < 0.002) t.darken(c, 0.25);
    // generic lettering: short dashes, not a real word
    const lx = (X - cx + w * 0.38) / (w * 0.76), ly = (Y - cy) / h;
    if (lx > 0 && lx < 1 && Math.abs(ly) < 0.22) { const ch = Math.floor(lx * 7), f = lx * 7 - ch; if (f > 0.15 && f < 0.85 && ((ch * 7 + 3) % 5) !== 0) { c[0] = txtCol[0]; c[1] = txtCol[1]; c[2] = txtCol[2]; } }
  }
}
function patch(u, v, c, X, Y, t, cx, cy, r, col, rim) {
  const d = Math.hypot(X - cx, Y - cy);
  if (d < r) { c[0] = col[0]; c[1] = col[1]; c[2] = col[2]; if (d > r * 0.8) { c[0] = rim[0]; c[1] = rim[1]; c[2] = rim[2]; } if (d < r * 0.45) t.darken(c, 0.15); }
}
function zipper(u, v, c, X, Y, t, from = 0) {
  const ax = Math.abs(X); if (v < from) return;
  if (ax < 0.006) { t.darken(c, 0.18); if (ax < 0.002) { c[0] = lerp(c[0], 150, 0.5); c[1] = lerp(c[1], 150, 0.5); c[2] = lerp(c[2], 150, 0.5); } }
}
function reflective(c, X, Y, y0, h = 0.05) {
  const d = Math.abs(Y - y0);
  if (d < h / 2) {
    const lime = d > h * 0.28;
    if (lime) { c[0] = 205; c[1] = 214; c[2] = 70; } else { c[0] = 196; c[1] = 198; c[2] = 196; }
  }
}
function tie(u, v, c, X, Y, t, col, len = 0.40) {
  const top = (1 - v) * t.torsoH, ax = Math.abs(X);
  const w = top < 0.03 ? 0.016 : lerp(0.018, 0.042, clamp((top - 0.03) / len, 0, 1));
  if (top > 0.012 && top < len && ax < w) { c[0] = col[0]; c[1] = col[1]; c[2] = col[2]; const s = Math.sin((X + Y) * 300) > 0.6; if (s) t.darken(c, 0.12); if (ax > w - 0.002) t.darken(c, 0.25); if (top > len - 0.03 && ax > (len - top) * 1.4) { /* point */ } }
  if (top > 0.012 && top < 0.04 && ax < 0.02) t.darken(c, 0.08);
  if (top > len - 0.045 && top < len && ax < w && ax > (len - top) * 0.95) { void 0; }
}
function vest(u, v, c, X, Y, t, col, refl = true) {
  // hi-vis vest painted over the shirt: from the armpits down to the hips, open V at the front
  const top = (1 - v) * t.torsoH, ax = Math.abs(X), side = Math.min(Math.abs(u - 0.25), Math.abs(u - 0.75));
  const armhole = side < 0.07 && Y > (t.vSh - 0.20) * t.torsoH;
  const frontOpen = Math.abs(u - 0.5) < 0.5 && ax < 0.02 + Math.max(0, (top - 0.0)) * 0 && ax < lerp(0.08, 0.015, clamp(top / 0.25, 0, 1)) && top < 0.25;
  if (v < 0.02 || armhole) return;
  if (Math.abs(u - 0.5) < 0.2 && frontOpen) return;
  c[0] = col[0]; c[1] = col[1]; c[2] = col[2];
  const mesh = (Math.sin(X * 1600) * Math.sin(Y * 1600)) > 0.3; if (mesh) t.darken(c, 0.06);
  if (refl) { const yA = (t.vBelt + 0.06) * t.torsoH, yB = (t.vChest + 0.0) * t.torsoH; if (Math.abs(Y - yA) < 0.025 || Math.abs(Y - yB) < 0.025) { c[0] = 200; c[1] = 202; c[2] = 198; } }
}

/* ---------- presets ---------- */
// colors are picked per seed from small realistic palettes
const PAL = {
  tee: ['#2f3a4a', '#5a6b5a', '#8a2f2f', '#d9d4c8', '#3d4d6b', '#6b6b6b', '#b07a3a', '#2b2b2b', '#5f7d95', '#7a3e57'],
  jeans: ['#2e3d58', '#3b4c6b', '#28324a', '#4b5f82', '#30302f'],
  hoodie: ['#5d6670', '#2f4a3a', '#6b2d2d', '#2c3340', '#8a8577', '#3d5470'],
  shirt: ['#c9d6e3', '#e8e4da', '#8fa8c4', '#d9c8b4', '#9aa89a', '#f2efe8'],
  chinos: ['#b8a585', '#7a6a52', '#4d5446', '#2f3a4d', '#8a8478'],
  dress: ['#3d4f6b', '#7a2f3a', '#2f5a4d', '#c9a26b', '#5a4a6b', '#26303d'],
  sweater: ['#6b5444', '#3a4a5a', '#7a6a5a', '#4d5a4a', '#8a3d3d', '#2f2f35'],
  slacks: ['#2b2e33', '#3b3f45', '#4d4a45', '#2a2f3d'],
  pj: ['#7d8fa8', '#a8838a', '#8a9a7a', '#5d6b85'],
  ath: ['#2b2f36', '#3b5a7a', '#5a2f3d', '#2f4d3d', '#6b6f75'],
  kidTop: ['#d1683f', '#3f7fb1', '#e0b040', '#4f9a62', '#b0466a', '#7a5ab0', '#e07a6a', '#3aa0a0'],
  kidBot: ['#2e3d58', '#4b5f82', '#5a4a3d', '#7a6a8a', '#3d3d42', '#8a6a5a'],
  scrubs: ['#3e6f9a', '#5a8a9a', '#3d5a8a', '#2f6b6b', '#6b5a8a', '#2b3a5a'],
  polo: ['#2f4d6b', '#e8e4da', '#6b2f2f', '#3d5a3d', '#5a6b7a', '#1f2a3a'],
  plaid: ['#7a2f2f', '#2f4a6b', '#4d5a3a', '#6b4a2f']
};

/**
 * Build the outfit description: { g (garment shape), top, bottom, shoes, acc: [...], paint hooks }.
 * name or object; options: colors overrides, extras flags.
 */
export function makeOutfit(spec, ctx) {
  const { rnd, male, child, old } = ctx;
  let name = typeof spec === 'string' ? spec : (spec.preset || spec.name || 'custom');
  const opt = typeof spec === 'object' ? spec : {};
  const colors = opt.colors || {};
  const extras = new Set(opt.extras || []);
  const pick = a => a[Math.floor(rnd() * a.length) % a.length];
  const col = (key, pal) => H(colors[key] || pick(pal));
  const g = {
    topThick: 0.004, loose: 0.35, hemDrop: 0.06, flare: 0.05, sleeve: 'short', sleeveLen: 0, sleeveLoose: 0.010, cuffTight: false,
    legs: 'full', legLoose: 0.012, legOpen: 0.075, pantsThick: 0.005, hemUp: 0.045,
    shoe: { high: false, bulk: 1, gloss: 0.1 }, gloves: false, bust: male ? 0 : (child ? 0 : 0.016 + rnd() * 0.01), topGloss: 0.03, pantsGloss: 0.03
  };
  const o = {
    name, g, acc: [], gloves: null, mask: null,
    top: { fabric: 'jersey', rgb: [120, 120, 120], tucked: false },
    bottom: { fabric: 'denim', rgb: [50, 60, 90], belt: null },
    shoes: { kind: 'sneaker', rgb: [220, 220, 215], sole: [235, 233, 228], fabric: 'canvas' },
    socks: null
  };
  const T = o.top, Bt = o.bottom, S = o.shoes;
  const sneakers = () => { const c = pick([['#e6e4df', '#efeeea'], ['#2b2b2e', '#e8e6e0'], ['#5a6475', '#ebe9e3'], ['#8a8f96', '#ececea']]); S.kind = 'sneaker'; S.rgb = H(colors.shoes || c[0]); S.sole = H(c[1]); S.fabric = 'canvas'; S.soleH = 0.16; g.shoe = { bulk: 1.04, gloss: 0.06 }; };
  const boots = (c = '#5a4030') => { S.kind = 'boot'; S.rgb = H(colors.shoes || c); S.sole = [38, 32, 28]; S.fabric = 'leather'; S.soleH = 0.13; g.shoe = { high: true, bulk: 1.08, gloss: 0.12 }; };
  const dressShoes = (c = '#2a2420') => { S.kind = 'dress'; S.rgb = H(colors.shoes || c); S.sole = [30, 26, 24]; S.fabric = 'leather'; S.soleH = 0.10; g.shoe = { bulk: 0.98, gloss: 0.3, pointed: true }; };
  const clogs = (c = '#3d5a7a') => { S.kind = 'clog'; S.rgb = H(colors.shoes || c); S.sole = [230, 230, 228]; S.fabric = 'nylon'; S.soleH = 0.16; g.shoe = { bulk: 1.1, gloss: 0.2 }; };
  const jeans = () => { Bt.fabric = 'denim'; Bt.rgb = col('bottom', PAL.jeans); Bt.belt = rnd() < 0.6 ? H(pick(['#3a2a20', '#2a2420', '#5a3d28'])) : null; };
  const kidYes = child > 0.5;

  switch (name) {
    case 'casual-tee-jeans': default: {
      if (!['casual-tee-jeans'].includes(name) && !opt.top) name = o.name = 'casual-tee-jeans';
      T.fabric = 'jersey'; T.rgb = col('top', PAL.tee); T.paint = (u, v, c, X, Y, t) => collarCrew(u, v, c, X, Y, t);
      if (!male && rnd() < 0.5) { T.paint = (u, v, c, X, Y, t) => vNeck(u, v, c, X, Y, t, 0.09); g.hemDrop = 0.05; }
      g.loose = male ? 0.45 : 0.25; jeans(); sneakers();
      break;
    }
    case 'casual-hoodie': {
      T.fabric = 'fleece'; T.rgb = col('top', PAL.hoodie); g.sleeve = 'long'; g.topThick = 0.010; g.sleeveLoose = 0.014; g.cuffTight = true; g.loose = 0.6; g.hemDrop = 0.07; T.cuff = true;
      T.paint = (u, v, c, X, Y, t) => {
        // kangaroo pocket and drawstrings; hem rib
        const top = (1 - v) * t.torsoH;
        if (v < 0.07) t.darken(c, 0.05 + 0.04 * (Math.sin(X * 700) * 0.5 + 0.5));
        const py = Y - 0.07, ax = Math.abs(X);
        if (Math.abs(u - 0.5) < 0.2 && py > 0 && py < 0.17 && ax < 0.13 - py * 0.25) { if (ax > 0.123 - py * 0.25 || py > 0.165) t.darken(c, 0.15); if (Math.abs(ax - (0.13 - py * 0.25 - 0.03)) < 0.003 && py > 0.03) t.darken(c, 0.2); }
        for (const s of [-1, 1]) { const dx = X - s * 0.04; if (Math.abs(dx) < 0.004 && top > 0.02 && top < 0.17 && Math.abs(u - 0.5) < 0.2) { c[0] = 225; c[1] = 222; c[2] = 215; } }
        if (top < 0.022) t.darken(c, 0.1);
      };
      o.acc.push({ type: 'hood', color: T.rgb });
      jeans(); sneakers(); break;
    }
    case 'casual-shirt-chinos': {
      T.fabric = rnd() < 0.5 ? 'poplin' : 'twill'; T.rgb = col('top', PAL.shirt);
      if (rnd() < 0.35 && !colors.top) { T.rgb = H(pick(PAL.plaid)); T.pattern = 'plaid'; T.patternRGB = [200, 190, 170]; T.fabric = 'twill'; }
      g.sleeve = rnd() < 0.5 ? 'long' : 'three'; g.sleeveLoose = 0.012; T.cuff = g.sleeve === 'long'; g.hemDrop = rnd() < 0.5 ? 0.0 : 0.07; T.tucked = g.hemDrop === 0; g.loose = 0.4;
      T.paint = (u, v, c, X, Y, t) => { shirtCollar(u, v, c, X, Y, t, null, 0.075, 0.07, 0.05); placket(u, v, c, X, Y, t, { open: 0.08 }); chestPocket(u, v, c, X, Y, t, 1, 0.10, 0.11); };
      Bt.fabric = 'twill'; Bt.rgb = col('bottom', PAL.chinos); Bt.belt = H('#3a2a20'); g.legLoose = 0.014;
      if (rnd() < 0.5) dressShoes('#5a3d2a'); else sneakers();
      break;
    }
    case 'casual-dress': {
      T.fabric = 'poplin'; T.rgb = col('top', PAL.dress); g.hemDrop = 0.36 + rnd() * 0.08; g.flare = 0.22; g.loose = 0.3; g.sleeve = rnd() < 0.5 ? 'short' : 'cap'; g.sleeveLen = -0.15;
      T.paint = (u, v, c, X, Y, t) => { vNeck(u, v, c, X, Y, t, 0.07, 0.01); if (Math.abs(Y - t.vBelt * t.torsoH) < 0.01) t.darken(c, 0.1); const fold = Math.sin(X * 45) * 0.5 + 0.5; if (v < t.vBelt - 0.05) t.darken(c, 0.10 * fold * (1 - v / t.vBelt)); };
      if (rnd() < 0.4) { T.pattern = 'pinstripe'; }
      Bt.none = true; g.legs = 'none'; g.pantsThick = 0.0;
      S.kind = 'dress'; S.rgb = H(colors.shoes || pick(['#2a2420', '#7a5a45', '#c9b8a0'])); S.sole = [40, 34, 30]; S.soleH = 0.1; g.shoe = { bulk: 0.95, gloss: 0.25, pointed: true };
      break;
    }
    case 'sweater-slacks': {
      T.fabric = 'knit'; T.rgb = col('top', PAL.sweater); g.sleeve = 'long'; g.topThick = 0.008; g.cuffTight = true; T.cuff = true; g.hemDrop = 0.05; g.loose = 0.45;
      T.paint = (u, v, c, X, Y, t) => { const r = Math.sin(X * 520) * 0.5 + 0.5; t.darken(c, 0.05 * r); if (male || rnd() < 2) { if (!vNeck(u, v, c, X, Y, t, 0.10)) { shirtCollar(u, v, c, X, Y, t, [225, 228, 232], 0.05, 0.045, 0.0); } } if (v < 0.06) t.darken(c, 0.06 * (Math.sin(X * 800) * 0.5 + 0.5)); };
      T.armPaint = (u, v, c) => { const r = Math.sin(u * 160) * 0.5 + 0.5; c[0] *= 1 - 0.05 * r; c[1] *= 1 - 0.05 * r; c[2] *= 1 - 0.05 * r; };
      Bt.fabric = 'twill'; Bt.rgb = col('bottom', PAL.slacks); Bt.belt = H('#2a2420'); dressShoes(); break;
    }
    case 'pajamas': {
      const pc = col('top', PAL.pj); T.fabric = 'poplin'; T.rgb = pc; Bt.fabric = 'poplin'; Bt.rgb = pc; Bt.fly = false; Bt.pockets = false;
      if (rnd() < 0.5) { T.pattern = 'stripe'; T.patternRGB = [235, 232, 225]; Bt.pattern = 'stripe'; Bt.patternRGB = [235, 232, 225]; }
      g.sleeve = 'long'; g.sleeveLoose = 0.016; g.loose = 0.6; g.hemDrop = 0.09; g.legLoose = 0.022; g.legOpen = 0.08;
      T.paint = (u, v, c, X, Y, t) => { shirtCollar(u, v, c, X, Y, t, null, 0.07, 0.07, 0.07); placket(u, v, c, X, Y, t, { open: 0.09 }); };
      S.kind = 'sock'; S.rgb = H(colors.shoes || '#8a8580'); S.sole = H('#7a7570'); S.fabric = 'knit'; S.soleH = 0.05; g.shoe = { bulk: 0.94, gloss: 0.02 };
      break;
    }
    case 'athletic': {
      T.fabric = 'nylon'; T.rgb = col('top', PAL.ath); g.loose = 0.2; g.hemDrop = 0.04; g.topGloss = 0.08;
      T.paint = (u, v, c, X, Y, t) => { collarCrew(u, v, c, X, Y, t, 0.012); const side = Math.min(Math.abs(u - 0.25), Math.abs(u - 0.75)); if (side < 0.02) t.darken(c, -0.12); };
      Bt.fabric = 'nylon'; Bt.rgb = H(colors.bottom || '#26292e'); Bt.fly = false; Bt.pockets = false; g.legs = rnd() < 0.5 ? 'short' : 'full'; g.shortLen = 0.62; g.legLoose = g.legs === 'short' ? 0.03 : 0.004; g.legOpen = 0.05; g.pantsGloss = 0.08;
      Bt.legPaint = (u, v, c) => { if (Math.abs(u - 0.5) < 0.02) { c[0] = lerp(c[0], 220, 0.6); c[1] = lerp(c[1], 220, 0.6); c[2] = lerp(c[2], 220, 0.6); } };
      sneakers(); o.legwear = s => (s > 1.88 ? [235, 234, 230] : null);
      break;
    }
    case 'firefighter-turnout': {
      const tan = H(colors.top || '#b59a62');
      T.fabric = 'canvas'; T.rgb = tan; g.topThick = 0.022; g.loose = 0.8; g.hemDrop = 0.17; g.flare = 0.05; g.sleeve = 'long'; g.sleeveLoose = 0.024; T.cuff = true;
      T.paint = (u, v, c, X, Y, t) => {
        const yb = 0.05, yc = (t.vChest - 0.02) * t.torsoH;
        reflective(c, X, Y, yb); reflective(c, X, Y, yc);
        const ax = Math.abs(X);
        if (Math.abs(u - 0.5) < 0.2 && ax < 0.03) { t.darken(c, 0.08); if (ax < 0.004) t.darken(c, 0.2); for (let i = 0; i < 6; i++) { const hy = 0.12 + i * 0.09; if (Math.abs(Y - hy) < 0.008 && ax > 0.008 && ax < 0.026) { c[0] = 45; c[1] = 42; c[2] = 40; } } }
        const top = (1 - v) * t.torsoH; if (top < 0.06) { t.darken(c, 0.1); if (top > 0.056) t.darken(c, 0.2); }
        if (Math.abs(u - 0.5) < 0.2) chestPocket(u, v, c, X, Y, t, -1, 0.13, 0.15, true);
        // generic patch on the back
        if (Math.min(u, 1 - u) < 0.12) { const ty = (t.vSh - 0.1) * t.torsoH; if (Math.abs(Y - ty) < 0.04 && Math.min(u, 1 - u) * t.circ < 0.17) { c[0] = 210; c[1] = 200; c[2] = 70; if (Math.abs(Y - ty) < 0.025) { c[0] = 196; c[1] = 198; c[2] = 196; } } }
      };
      T.armPaint = (u, v, c, s) => { reflective(c, 0, s, 1.62, 0.10); };
      Bt.fabric = 'canvas'; Bt.rgb = tan; g.legLoose = 0.03; g.legOpen = 0.095; g.pantsThick = 0.018; Bt.fly = false; Bt.pockets = false;
      Bt.legPaint = (u, v, c, s) => { reflective(c, 0, s, 1.72, 0.10); if (Math.abs(s - 0.75) < 0.12 && u > 0.55 && u < 0.92) { const e = Math.min(Math.abs(s - 0.63), Math.abs(s - 0.87), Math.abs(u - 0.55), Math.abs(u - 0.92)); if (e < 0.01) c[0] *= 0.8, c[1] *= 0.8, c[2] *= 0.8; } };
      Bt.pelvisPaint = (u, v, c) => { if (Math.abs(u - 0.4) < 0.02 && v > 0.5) { c[0] = 30; c[1] = 28; c[2] = 26; } if (Math.abs(u - 0.6) < 0.02 && v > 0.5) { c[0] = 30; c[1] = 28; c[2] = 26; } };
      boots('#1f1d1b'); S.sole = [30, 28, 26];
      o.gloves = extras.has('no-gloves') ? null : '#3a2e22'; g.gloves = !!o.gloves;
      if (!extras.has('no-helmet')) o.acc.push({ type: 'fire-helmet', color: H(colors.helmet || '#20232a') });
      if (extras.has('air-pack')) o.acc.push({ type: 'air-pack' });
      break;
    }
    case 'fire-station-uniform': {
      T.fabric = 'jersey'; T.rgb = H(colors.top || '#1e2a40'); g.loose = 0.35; g.hemDrop = 0.0; T.tucked = true;
      T.paint = (u, v, c, X, Y, t) => { collarCrew(u, v, c, X, Y, t); patch(u, v, c, X, Y, t, 0.10, (t.vChest + 0.06) * t.torsoH, 0.035, [180, 40, 36], [205, 180, 90]); };
      T.armPaint = (u, v, c, s) => { if (u > 0.4 && u < 0.6 && s > 0.15 && s < 0.4) { const d = Math.hypot((u - 0.5) * 0.3, (s - 0.27) * 0.17); if (d < 0.03) { c[0] = 175; c[1] = 40; c[2] = 36; if (d > 0.024) { c[0] = 200; c[1] = 178; c[2] = 90; } } } };
      Bt.fabric = 'twill'; Bt.rgb = H(colors.bottom || '#1e2433'); Bt.belt = H('#1c1a18');
      Bt.legPaint = (u, v, c, s) => { if (s > 0.35 && s < 0.6 && u > 0.42 && u < 0.62) { const e = Math.min(Math.abs(s - 0.35), Math.abs(s - 0.6), Math.abs(u - 0.42), Math.abs(u - 0.62)); if (e < 0.008) c[0] *= 0.75, c[1] *= 0.75, c[2] *= 0.75; } };
      boots('#1c1a18'); break;
    }
    case 'surgical-scrubs': case 'nurse-scrubs': case 'vet-scrubs': {
      const sc = H(colors.top || (name === 'surgical-scrubs' ? pick(['#3e6f9a', '#466e8f', '#3a7a7a']) : name === 'vet-scrubs' ? pick(['#2f6b6b', '#3d5a8a', '#6b4f7a', '#4f6b4a']) : pick(PAL.scrubs)));
      T.fabric = 'poplin'; T.rgb = sc; g.loose = 0.55; g.hemDrop = 0.08; g.sleeve = 'short'; g.sleeveLoose = 0.014;
      T.paint = (u, v, c, X, Y, t) => { vNeck(u, v, c, X, Y, t, 0.12, 0.012); if (Math.abs(u - 0.5) < 0.2) { chestPocket(u, v, c, X, Y, t, 1, 0.10, 0.10); if (name !== 'surgical-scrubs') { const py = 0.05; if (Y > py && Y < py + 0.11) for (const s of [-1, 1]) { const dx = X - s * 0.1; if (Math.abs(dx) < 0.06 && (Math.abs(Math.abs(dx) - 0.06) < 0.003 || Math.abs(Y - py - 0.11) < 0.003)) t.darken(c, 0.15); } } } };
      Bt.fabric = 'poplin'; Bt.rgb = sc; Bt.fly = false; Bt.pockets = false; g.legLoose = 0.022; g.legOpen = 0.085;
      Bt.pelvisPaint = (u, v, c) => { if (v > 0.86 && Math.abs(u - 0.5) < 0.01) { c[0] = 230; c[1] = 228; c[2] = 222; } };
      if (name === 'surgical-scrubs') clogs(pick(['#3d5a7a', '#2b2e33', '#e8e6e0'])); else sneakers();
      if (name === 'surgical-scrubs' && !extras.has('no-cap')) o.acc.push({ type: 'scrub-cap', color: H(colors.cap || pick(['#3e6f9a', '#5a7a5a', '#7a5a8a'])) });
      if (extras.has('mask')) o.mask = '#7fa9c9';
      if (extras.has('gloves')) { o.gloves = '#c9d8e8'; g.gloves = true; }
      if (extras.has('gown')) { T.rgb = H('#8fb3c9'); T.fabric = 'nylon'; g.sleeve = 'long'; g.hemDrop = 0.42; g.flare = 0.12; g.loose = 0.8; T.cuff = true; T.paint = (u, v, c, X, Y, t) => { collarCrew(u, v, c, X, Y, t, 0.01); const fold = Math.sin(X * 50 + Y * 4) * 0.5 + 0.5; t.darken(c, 0.07 * fold); }; }
      if (extras.has('stethoscope')) o.acc.push({ type: 'stethoscope' });
      break;
    }
    case 'white-coat': {
      // a scrub top or shirt under a long white lab coat
      const under = H(colors.top || pick(['#3e6f9a', '#c9d6e3', '#2f4d6b']));
      T.fabric = 'twill'; T.rgb = H('#eeedea'); g.sleeve = 'long'; g.topThick = 0.010; g.sleeveLoose = 0.016; g.hemDrop = 0.40; g.flare = 0.10; g.loose = 0.85; T.cuff = true;
      T.paint = (u, v, c, X, Y, t) => {
        const top = (1 - v) * t.torsoH, ax = Math.abs(X), fr = Math.abs(u - 0.5) < 0.2;
        // lapels: open V showing the top underneath
        const openW = top < 0.32 ? lerp(0.075, 0.012, clamp(top / 0.32, 0, 1)) : 0.008;
        if (fr && ax < openW) { c[0] = under[0]; c[1] = under[1]; c[2] = under[2]; if (top < 0.06 && ax < 0.03) { t.skinCol(u, v, c); } if (ax > openW - 0.004) t.darken(c, 0.3); return; }
        if (fr && ax < openW + 0.05 && top < 0.36) { if (Math.abs(ax - openW - 0.05 + (top - 0.2) * 0.1) < 0.002) t.darken(c, 0.12); }
        if (fr && top > 0.3) { if (ax < 0.006) t.darken(c, 0.18); for (let i = 0; i < 3; i++) if (Math.abs(Y - (t.vBelt - 0.02 - i * 0.14) * t.torsoH) < 0.006 && Math.abs(ax - 0.02) < 0.006) { c[0] = 220; c[1] = 220; c[2] = 215; t.darken(c, 0.1); } }
        if (fr) { for (const s of [-1, 1]) { const px = s * 0.11, py = (t.vBelt - 0.15) * t.torsoH; if (Math.abs(X - px) < 0.075 && Math.abs(Y - py) < 0.08 && (Math.abs(Math.abs(X - px) - 0.075) < 0.003 || Math.abs(Y - py - 0.08) < 0.003)) t.darken(c, 0.14); } chestPocket(u, v, c, X, Y, t, -1, 0.11, 0.12); if (Math.abs(X + 0.075) < 0.004 && Y > (t.vChest + 0.08) * t.torsoH && Y < (t.vChest + 0.12) * t.torsoH) { c[0] = 40; c[1] = 60; c[2] = 110; } }
        const fold = Math.sin(X * 34 + Math.sin(Y * 6) * 1.5) * 0.5 + 0.5; t.darken(c, 0.06 * fold * (v < t.vBelt ? 1 : 0.4));
        nameTape(u, v, c, X, Y, t, 1, [238, 237, 234], [40, 60, 110], 0.10, 0.024);
      };
      Bt.fabric = 'twill'; Bt.rgb = H(colors.bottom || pick(['#2b2e33', '#3e6f9a', '#4d4a45'])); dressShoes(pick(['#2a2420', '#3a2a20']));
      if (extras.has('stethoscope')) o.acc.push({ type: 'stethoscope' });
      break;
    }
    case 'pilot-uniform': {
      T.fabric = 'poplin'; T.rgb = H('#f1f0ec'); g.hemDrop = 0; T.tucked = true; g.sleeve = extras.has('jacket') ? 'long' : 'short'; g.loose = 0.35;
      const tieC = H(colors.tie || '#1d2333');
      T.paint = (u, v, c, X, Y, t) => {
        shirtCollar(u, v, c, X, Y, t, null, 0.07, 0.065, 0); placket(u, v, c, X, Y, t, { open: 0.0 }); chestPocket(u, v, c, X, Y, t, 1, 0.10, 0.11, true); chestPocket(u, v, c, X, Y, t, -1, 0.10, 0.11, true);
        tie(u, v, c, X, Y, t, tieC);
        // wings badge above the left pocket (generic shape, no logo)
        const by = (t.vChest + 0.12) * t.torsoH, bx = 0.09; const dx = X - bx, dy = Y - by;
        if (Math.abs(dy) < 0.008 - Math.abs(dx) * 0.08 && Math.abs(dx) < 0.045) { c[0] = 200; c[1] = 172; c[2] = 95; }
      };
      // epaulets on the shoulder tops
      T.armPaint = (u, v, c, s) => { if (s < 0.08 && u > 0.35 && u < 0.65) { c[0] = 25; c[1] = 28; c[2] = 38; const st = Math.floor(s / 0.08 * 4); if (((s / 0.08 * 4) % 1) < 0.35 && st > 0) { c[0] = 205; c[1] = 175; c[2] = 95; } } };
      o.overTop = (u, v, c, X, Y, t) => { const side = Math.min(Math.abs(u - 0.25), Math.abs(u - 0.75)); if (v > 0.93 && side < 0.03) { c[0] = 25; c[1] = 28; c[2] = 38; if (((1 - v) * 40) % 1 < 0.3) { c[0] = 205; c[1] = 175; c[2] = 95; } } };
      if (extras.has('jacket')) { T.rgb = H('#1d2333'); T.fabric = 'twill'; g.topThick = 0.01; g.hemDrop = 0.14; const shirtC = [241, 240, 236]; const prev = T.paint; T.paint = (u, v, c, X, Y, t) => { const top = (1 - v) * t.torsoH, ax = Math.abs(X), fr = Math.abs(u - 0.5) < 0.2; const ow = top < 0.26 ? lerp(0.07, 0.0, clamp(top / 0.26, 0, 1)) : 0; if (fr && ax < ow) { c[0] = shirtC[0]; c[1] = shirtC[1]; c[2] = shirtC[2]; tie(u, v, c, X, Y, t, tieC); if (top < 0.05) shirtCollar(u, v, c, X, Y, t, shirtC, 0.05, 0.04, 0); return; } if (fr && ax < 0.004 && top > 0.26) t.darken(c, 0.3); for (let i = 0; i < 3; i++) if (fr && Math.hypot(ax - 0.03, Y - (0.08 + i * 0.09)) < 0.008) { c[0] = 200; c[1] = 172; c[2] = 95; } void prev; }; T.armPaint = (u, v, c, s) => { if (s > 1.75 && s < 1.86) { const st = ((s - 1.75) / 0.11 * 4) % 1; if (st < 0.4) { c[0] = 205; c[1] = 175; c[2] = 95; } } }; o.overTop = null; }
      Bt.fabric = 'twill'; Bt.rgb = H(colors.bottom || '#1d2333'); Bt.belt = H('#141414'); dressShoes('#121212');
      if (extras.has('cap')) o.acc.push({ type: 'pilot-cap', color: H('#1d2333') });
      break;
    }
    case 'flight-attendant': {
      const jc = H(colors.top || '#26314a');
      T.fabric = 'twill'; T.rgb = jc; g.sleeve = 'long'; g.topThick = 0.008; g.hemDrop = 0.10; g.loose = 0.3;
      const scarf = H(colors.scarf || '#9a3a3a');
      T.paint = (u, v, c, X, Y, t) => { const top = (1 - v) * t.torsoH, ax = Math.abs(X), fr = Math.abs(u - 0.5) < 0.2; const ow = top < 0.2 ? lerp(0.06, 0, top / 0.2) : 0; if (fr && ax < ow) { c[0] = 240; c[1] = 238; c[2] = 232; if (top < 0.06) { c[0] = scarf[0]; c[1] = scarf[1]; c[2] = scarf[2]; } return; } if (fr && top > 0.2 && ax < 0.004) t.darken(c, 0.3); for (let i = 0; i < 2; i++) if (fr && Math.hypot(ax - 0.025, Y - (0.10 + i * 0.1)) < 0.007) { c[0] = 200; c[1] = 172; c[2] = 95; } nameTape(u, v, c, X, Y, t, 1, [200, 172, 95], [40, 40, 50], 0.06, 0.012); };
      if (male) { Bt.fabric = 'twill'; Bt.rgb = jc; Bt.belt = H('#141414'); dressShoes('#121212'); }
      else { Bt.none = true; g.legs = 'none'; g.pantsThick = 0; g.hemDrop = 0.36; g.flare = 0.05; o.legwear = () => [200, 160, 135]; S.kind = 'dress'; S.rgb = H('#121212'); S.sole = [30, 26, 24]; S.soleH = 0.1; g.shoe = { bulk: 0.94, gloss: 0.35, pointed: true }; T.paint2 = true; }
      break;
    }
    case 'chef-whites': {
      T.fabric = 'twill'; T.rgb = H('#f0efeb'); g.sleeve = 'long'; g.topThick = 0.009; g.hemDrop = 0.10; g.loose = 0.55; T.cuff = true;
      T.paint = (u, v, c, X, Y, t) => {
        const top = (1 - v) * t.torsoH, fr = Math.abs(u - 0.5) < 0.2;
        if (top < 0.035) { t.darken(c, 0.04); if (top > 0.031) t.darken(c, 0.15); }
        // double-breasted: two rows of buttons offset to the left side
        if (fr) { if (Math.abs(X + 0.06 - top * 0.0) < 0.003 && top > 0.035) t.darken(c, 0.14); for (let i = 0; i < 5; i++) for (const bx of [-0.06, 0.06]) if (Math.hypot(X - bx, Y - (0.12 + i * 0.075)) < 0.008) { c[0] = 225; c[1] = 222; c[2] = 215; if (Math.hypot(X - bx, Y - (0.12 + i * 0.075)) > 0.006) t.darken(c, 0.18); } }
        const fold = Math.sin(X * 36 + Y * 5) * 0.5 + 0.5; t.darken(c, 0.05 * fold);
      };
      Bt.fabric = 'twill'; Bt.rgb = H(colors.bottom || pick(['#2b2b2e', '#3a3d42'])); Bt.pattern = rnd() < 0.4 ? 'pinstripe' : null; clogs('#1e1e20');
      if (!extras.has('no-apron')) o.acc.push({ type: 'apron', color: H(colors.apron || pick(['#f2f1ed', '#2c3138', '#5a4a3a'])), long: true });
      if (extras.has('toque')) o.acc.push({ type: 'toque' }); else if (extras.has('skull-cap')) o.acc.push({ type: 'skull-cap', color: H('#2b2b2e') });
      break;
    }
    case 'server-apron': {
      T.fabric = 'poplin'; T.rgb = H(colors.top || pick(['#2b2b2e', '#f1f0ec', '#3a4a5a'])); g.hemDrop = 0; T.tucked = true; g.sleeve = 'long'; g.sleeveLoose = 0.012;
      T.paint = (u, v, c, X, Y, t) => { shirtCollar(u, v, c, X, Y, t, null, 0.065, 0.06, 0.05); placket(u, v, c, X, Y, t, { open: 0.08, btn: [60, 60, 60] }); };
      o.armRoll = true; g.sleeve = 'three';
      Bt.fabric = 'twill'; Bt.rgb = H(colors.bottom || '#232428'); dressShoes('#141414');
      o.acc.push({ type: 'apron', color: H(colors.apron || pick(['#2c3138', '#6b4a32', '#7a2f2f'])), long: false });
      break;
    }
    case 'construction': {
      const shirt = H(colors.top || pick(['#7a6a52', '#4a5a6b', '#8a4a32', '#5a5f4a', '#c9b48a']));
      T.fabric = 'canvas'; T.rgb = shirt; g.sleeve = rnd() < 0.5 ? 'short' : 'long'; g.hemDrop = 0.05; g.loose = 0.5; T.cuff = true;
      T.paint = (u, v, c, X, Y, t) => { if (g.sleeve === 'long') { shirtCollar(u, v, c, X, Y, t, null, 0.07, 0.065, 0.06); placket(u, v, c, X, Y, t, { open: 0.09, btn: [70, 60, 50] }); chestPocket(u, v, c, X, Y, t, 1, 0.11, 0.12, true); chestPocket(u, v, c, X, Y, t, -1, 0.11, 0.12, true); } else collarCrew(u, v, c, X, Y, t); };
      if (!extras.has('no-vest')) o.overTop = (u, v, c, X, Y, t) => vest(u, v, c, X, Y, t, [205, 214, 64]);
      jeans(); Bt.belt = H('#3a2a20'); boots('#6b4a2e');
      if (!extras.has('no-hardhat')) o.acc.push({ type: 'hard-hat', color: H(colors.helmet || pick(['#e8e4d8', '#e2b23a', '#e07a2a'])) });
      if (extras.has('tool-belt') || !extras.has('no-tool-belt')) o.acc.push({ type: 'tool-belt' });
      if (extras.has('safety-glasses')) o.acc.push({ type: 'glasses', safety: true });
      if (extras.has('gloves')) { o.gloves = '#c9b48a'; g.gloves = true; }
      break;
    }
    case 'electrician': {
      const shirt = H(colors.top || pick(['#3d4f6b', '#5a6470', '#2f4a5a']));
      T.fabric = 'twill'; T.rgb = shirt; g.sleeve = 'short'; g.hemDrop = 0.0; T.tucked = true;
      T.paint = (u, v, c, X, Y, t) => { shirtCollar(u, v, c, X, Y, t, null, 0.07, 0.06, 0.06); placket(u, v, c, X, Y, t, { open: 0.09, btn: [50, 50, 55] }); chestPocket(u, v, c, X, Y, t, -1, 0.10, 0.11, true); nameTape(u, v, c, X, Y, t, 1, [235, 233, 226], [50, 60, 80], 0.09, 0.03); };
      Bt.fabric = 'twill'; Bt.rgb = H(colors.bottom || pick(['#4a4f55', '#2f3540', '#6b5f4d'])); Bt.belt = H('#2a2420');
      Bt.legPaint = (u, v, c, s) => { if (u > 0.4 && u < 0.6 && s > 0.45 && s < 0.75) { const e = Math.min(Math.abs(s - 0.45), Math.abs(s - 0.75), Math.abs(u - 0.4), Math.abs(u - 0.6)); if (e < 0.008) c[0] *= 0.78, c[1] *= 0.78, c[2] *= 0.78; } };
      boots('#3d2e22');
      o.acc.push({ type: 'tool-pouch' });
      if (extras.has('hard-hat')) o.acc.push({ type: 'hard-hat', color: H('#e8e4d8') });
      if (extras.has('safety-glasses')) o.acc.push({ type: 'glasses', safety: true });
      break;
    }
    case 'teacher': {
      T.fabric = 'poplin'; T.rgb = col('top', PAL.shirt); g.sleeve = 'long'; g.hemDrop = 0.0; T.tucked = true; T.cuff = true;
      const cardigan = !extras.has('no-cardigan') && (extras.has('cardigan') || rnd() < 0.5);
      T.paint = (u, v, c, X, Y, t) => { shirtCollar(u, v, c, X, Y, t, null, 0.07, 0.065, 0.06); placket(u, v, c, X, Y, t, { open: 0.09 }); };
      if (cardigan) {
        const cc = H(colors.cardigan || pick(PAL.sweater)); const shirtC = T.rgb.slice();
        T.fabric = 'knit'; T.rgb = cc; g.topThick = 0.008; g.hemDrop = 0.07; g.cuffTight = true;
        T.paint = (u, v, c, X, Y, t) => { const top = (1 - v) * t.torsoH, ax = Math.abs(X), fr = Math.abs(u - 0.5) < 0.2; const ow = top < 0.24 ? lerp(0.07, 0.012, top / 0.24) : 0.012; if (fr && ax < ow) { c[0] = shirtC[0]; c[1] = shirtC[1]; c[2] = shirtC[2]; shirtCollar(u, v, c, X, Y, t, shirtC, 0.06, 0.05, 0.05); placket(u, v, c, X, Y, t, { open: 0.08 }); if (ax > ow - 0.004) t.darken(c, 0.25); return; } const r = Math.sin(X * 520) * 0.5 + 0.5; t.darken(c, 0.05 * r); if (fr) for (let i = 0; i < 5; i++) if (Math.hypot(ax - 0.022, Y - (0.08 + i * 0.07)) < 0.006 && top > 0.24) { c[0] = 80; c[1] = 65; c[2] = 50; } if (v < 0.06) t.darken(c, 0.06); };
      }
      Bt.fabric = 'twill'; Bt.rgb = col('bottom', PAL.chinos.concat(PAL.slacks)); Bt.belt = H('#3a2a20');
      if (!male && rnd() < 0.4) { Bt.none = true; g.legs = 'none'; g.pantsThick = 0; g.hemDrop = 0.40; g.flare = 0.08; Bt.rgb = H(pick(PAL.dress)); const tp = T.paint; const sk = Bt.rgb; T.paint = (u, v, c, X, Y, t) => { if (v < t.vBelt - 0.01) { c[0] = sk[0]; c[1] = sk[1]; c[2] = sk[2]; const f = Math.sin(X * 40) * 0.5 + 0.5; t.darken(c, 0.08 * f); return; } tp(u, v, c, X, Y, t); }; S.kind = 'dress'; S.rgb = H('#3a2a20'); S.soleH = 0.1; S.sole = [40, 34, 30]; g.shoe = { bulk: 0.95, gloss: 0.25 }; }
      else dressShoes(pick(['#3a2a20', '#2a2420']));
      break;
    }
    case 'school-kid': {
      const v = Math.floor(rnd() * 4);
      T.rgb = col('top', PAL.kidTop); Bt.rgb = col('bottom', PAL.kidBot); g.loose = 0.4; g.hemDrop = 0.05;
      if (v === 0) { T.fabric = 'jersey'; T.paint = (u, vv, c, X, Y, t) => { collarCrew(u, vv, c, X, Y, t, 0.012); if (Math.abs(Y - t.vChest * t.torsoH) < 0.03 && Math.abs(u - 0.5) < 0.2) t.darken(c, -0.2); }; jeans(); }
      else if (v === 1) { T.fabric = 'jersey'; T.pattern = 'stripe'; T.patternRGB = [235, 232, 225]; T.paint = (u, vv, c, X, Y, t) => collarCrew(u, vv, c, X, Y, t, 0.012); Bt.fabric = 'twill'; }
      else if (v === 2) { T.fabric = 'fleece'; g.sleeve = 'long'; g.cuffTight = true; T.cuff = true; g.topThick = 0.008; T.paint = (u, vv, c, X, Y, t) => { zipper(u, vv, c, X, Y, t, 0.0); if (vv > 0.9) t.darken(c, 0.05); }; jeans(); }
      else { T.fabric = 'poplin'; T.paint = (u, vv, c, X, Y, t) => { shirtCollar(u, vv, c, X, Y, t, [235, 235, 235], 0.045, 0.04, 0.0); placket(u, vv, c, X, Y, t, { open: 0.06, spacing: 0.06 }); }; Bt.fabric = 'twill'; if (rnd() < 0.5) { g.legs = 'short'; g.shortLen = 0.75; g.legLoose = 0.02; } }
      if (!male && rnd() < 0.3) { Bt.none = true; g.legs = 'none'; g.pantsThick = 0; g.hemDrop = 0.20; g.flare = 0.25; o.legwear = s => (s > 1.0 ? H(pick(['#e8e4dc', '#3a3a45', '#7a5a8a'])) : null); }
      sneakers(); S.rgb = H(colors.shoes || pick(['#e6e4df', '#3a5a8a', '#c9455a', '#2b2b2e']));
      if (g.legs !== 'full') o.legwear = o.legwear || (s => (s > 1.86 ? [236, 234, 228] : null));
      if (extras.has('backpack') || (!extras.has('no-backpack') && rnd() < 0.5)) o.acc.push({ type: 'backpack', color: H(pick(['#3a5a8a', '#c9455a', '#4f9a62', '#e0b040', '#5a4a7a'])) });
      void kidYes;
      break;
    }
    case 'astronaut-iva': {
      T.fabric = 'jersey'; T.rgb = H(colors.top || pick(['#2b3a55', '#3d4d5a', '#5a6b7a'])); g.loose = 0.3; g.hemDrop = 0.0; T.tucked = true;
      T.paint = (u, v, c, X, Y, t) => { const top = (1 - v) * t.torsoH; shirtCollar(u, v, c, X, Y, t, null, 0.06, 0.05, 0.05); if (Math.abs(u - 0.5) < 0.2 && Math.abs(X) < 0.012 && top < 0.12) t.darken(c, 0.12); patch(u, v, c, X, Y, t, 0.1, (t.vChest + 0.06) * t.torsoH, 0.03, [60, 80, 140], [210, 210, 210]); patch(u, v, c, X, Y, t, -0.1, (t.vChest + 0.06) * t.torsoH, 0.025, [210, 200, 120], [120, 40, 40]); };
      T.armPaint = (u, v, c, s) => { if (s > 0.2 && s < 0.4 && u > 0.42 && u < 0.6) { c[0] = 205; c[1] = 205; c[2] = 205; if (s > 0.26 && s < 0.34) { c[0] = 60; c[1] = 80; c[2] = 140; } } };
      Bt.fabric = 'twill'; Bt.rgb = H(colors.bottom || '#5a5f55'); g.legLoose = 0.022; Bt.belt = H('#2b2e33');
      Bt.legPaint = (u, v, c, s) => { for (const p0 of [0.45, 1.15]) if (s > p0 && s < p0 + 0.28 && u > 0.38 && u < 0.64) { const e = Math.min(Math.abs(s - p0), Math.abs(s - p0 - 0.28), Math.abs(u - 0.38), Math.abs(u - 0.64)); if (e < 0.009) c[0] *= 0.78, c[1] *= 0.78, c[2] *= 0.78; } };
      S.kind = 'sock'; S.rgb = H('#d8d6d0'); S.sole = H('#bab8b2'); S.fabric = 'knit'; S.soleH = 0.05; g.shoe = { bulk: 0.95, gloss: 0.02 };
      break;
    }
    case 'astronaut-eva': {
      const wht = H('#eceae4');
      T.fabric = 'canvas'; T.rgb = wht; g.topThick = 0.05; g.loose = 1; g.hemDrop = 0.06; g.sleeve = 'long'; g.sleeveLoose = 0.040; T.cuff = true;
      T.paint = (u, v, c, X, Y, t) => {
        const fr = Math.abs(u - 0.5) < 0.2, top = (1 - v) * t.torsoH;
        // hard upper torso edge, chest control box, joint rings
        if (Math.abs(Y - (t.vChest - 0.06) * t.torsoH) < 0.01) t.darken(c, 0.18);
        if (fr && Math.abs(X) < 0.12 && Y > (t.vChest - 0.05) * t.torsoH && Y < (t.vChest + 0.08) * t.torsoH) { c[0] = 190; c[1] = 192; c[2] = 195; const kn = Math.hypot(((X + 0.12) % 0.04) - 0.02, ((Y) % 0.04) - 0.02) < 0.008; if (kn) { c[0] = 70; c[1] = 72; c[2] = 78; } }
        if (top < 0.03) { c[0] = 150; c[1] = 152; c[2] = 156; }
        const fold = Math.sin(Y * 60) * 0.5 + 0.5; t.darken(c, 0.04 * fold * (v < t.vBelt ? 1 : 0));
        if (Math.abs(Y - 0.02) < 0.02) { c[0] = 150; c[1] = 152; c[2] = 156; }
        // stripe marking on the upper legs is on the legs; flag-style patch generic
        patch(u, v, c, X, Y, t, -0.13, (t.vChest + 0.14) * t.torsoH, 0.025, [60, 80, 140], [220, 220, 220]);
      };
      T.armPaint = (u, v, c, s) => { for (const r of [0.15, 1.0, 1.9]) if (Math.abs(s - r) < 0.04) { c[0] = 150; c[1] = 152; c[2] = 156; } const f = Math.sin(s * 40) * 0.5 + 0.5; c[0] *= 1 - 0.05 * f; c[1] *= 1 - 0.05 * f; c[2] *= 1 - 0.05 * f; };
      Bt.fabric = 'canvas'; Bt.rgb = wht; g.legLoose = 0.045; g.legOpen = 0.10; g.pantsThick = 0.04; Bt.fly = false; Bt.pockets = false;
      Bt.legPaint = (u, v, c, s) => { for (const r of [1.0, 1.85]) if (Math.abs(s - r) < 0.04) { c[0] = 150; c[1] = 152; c[2] = 156; } if (s < 0.5 && Math.abs(s - 0.3) < 0.04 && extras.has('stripe')) { c[0] = 170; c[1] = 50; c[2] = 45; } const f = Math.sin(s * 40) * 0.5 + 0.5; c[0] *= 1 - 0.05 * f; c[1] *= 1 - 0.05 * f; c[2] *= 1 - 0.05 * f; };
      boots('#d8d6d0'); S.sole = [90, 92, 96]; g.shoe = { high: true, bulk: 1.25, gloss: 0.1 };
      o.gloves = '#e4e2dc'; g.gloves = true;
      o.acc.push({ type: 'eva-pack' });
      if (!extras.has('no-helmet')) o.acc.push({ type: 'eva-helmet' });
      break;
    }
    case 'rancher': {
      T.fabric = 'twill'; T.rgb = H(colors.top || pick(['#7a2f2f', '#2f4a6b', '#6b4a2f', '#4d5a3a'])); T.pattern = rnd() < 0.7 ? 'plaid' : null; T.patternRGB = [210, 200, 175];
      g.sleeve = 'long'; g.hemDrop = 0; T.tucked = true; T.cuff = true;
      T.paint = (u, v, c, X, Y, t) => { shirtCollar(u, v, c, X, Y, t, null, 0.075, 0.07, 0.06); placket(u, v, c, X, Y, t, { open: 0.09, btn: [225, 220, 210], spacing: 0.08 }); chestPocket(u, v, c, X, Y, t, 1, 0.10, 0.11, true); chestPocket(u, v, c, X, Y, t, -1, 0.10, 0.11, true); };
      jeans(); Bt.belt = H('#5a3a24'); Bt.pelvisPaint = (u, v, c) => { if (Math.abs(u - 0.5) < 0.03 && v > 0.88 && v < 0.985) { c[0] = 185; c[1] = 175; c[2] = 160; } };
      boots('#6b4528'); g.shoe = { high: true, bulk: 1.02, gloss: 0.18, pointed: true }; S.kind = 'boot';
      if (!extras.has('no-hat')) o.acc.push({ type: 'cowboy-hat', color: H(colors.hat || pick(['#8a6a4a', '#c9b48a', '#3a2e26'])) });
      if (extras.has('vest')) o.overTop = (u, v, c, X, Y, t) => { const top = (1 - v) * t.torsoH, side = Math.min(Math.abs(u - 0.25), Math.abs(u - 0.75)), fr = Math.abs(u - 0.5) < 0.2, ax = Math.abs(X); if (side < 0.07 && Y > (t.vSh - 0.2) * t.torsoH) return; if (fr && ax < lerp(0.09, 0.02, clamp(top / 0.3, 0, 1)) && top < 0.3) return; c[0] = 70; c[1] = 60; c[2] = 52; const r = vnoiseLocal(X, Y); c[0] *= r; c[1] *= r; c[2] *= r; };
      if (extras.has('gloves')) { o.gloves = '#9a7a52'; g.gloves = true; }
      break;
    }
    case 'business-casual': {
      T.fabric = 'poplin'; T.rgb = col('top', PAL.shirt); g.sleeve = 'long'; g.hemDrop = 0; T.tucked = true; T.cuff = true;
      const blazer = extras.has('blazer');
      T.paint = (u, v, c, X, Y, t) => { shirtCollar(u, v, c, X, Y, t, null, 0.07, 0.065, 0.06); placket(u, v, c, X, Y, t, { open: 0.09 }); };
      if (blazer) { const bc = H(colors.blazer || pick(['#2b2f3a', '#4a4a4f', '#3a3027'])), sc = T.rgb.slice(); T.rgb = bc; T.fabric = 'twill'; g.topThick = 0.012; g.hemDrop = 0.14; g.loose = 0.6; T.paint = (u, v, c, X, Y, t) => { const top = (1 - v) * t.torsoH, ax = Math.abs(X), fr = Math.abs(u - 0.5) < 0.2, ow = top < 0.3 ? lerp(0.08, 0.0, top / 0.3) : 0; if (fr && ax < ow) { c[0] = sc[0]; c[1] = sc[1]; c[2] = sc[2]; shirtCollar(u, v, c, X, Y, t, sc, 0.05, 0.045, 0.05); return; } if (fr && ax < ow + 0.045 && top < 0.33 && Math.abs(ax - ow - 0.045) < 0.003) t.darken(c, 0.25); if (fr && top > 0.3 && ax < 0.003) t.darken(c, 0.3); if (fr && Math.hypot(ax - 0.01, Y - 0.11) < 0.007) { c[0] = 30; c[1] = 30; c[2] = 32; } }; }
      Bt.fabric = 'twill'; Bt.rgb = col('bottom', PAL.slacks.concat(PAL.chinos)); Bt.belt = H('#2a2420'); dressShoes(pick(['#2a2420', '#4a3020']));
      break;
    }
    case 'inspector': {
      T.fabric = 'jersey'; T.rgb = H(colors.top || pick(['#2f4d6b', '#3d5a3d', '#5a6b7a', '#1f2a3a'])); g.hemDrop = 0; T.tucked = true;
      T.paint = (u, v, c, X, Y, t) => { shirtCollar(u, v, c, X, Y, t, null, 0.06, 0.05, 0.05); placket(u, v, c, X, Y, t, { w: 0.016, open: 0.0, spacing: 0.04 }); patch(u, v, c, X, Y, t, 0.1, (t.vChest + 0.06) * t.torsoH, 0.026, [200, 172, 95], [120, 100, 60]); };
      Bt.fabric = 'twill'; Bt.rgb = H(colors.bottom || pick(['#b8a585', '#4d5446', '#2f3a4d'])); Bt.belt = H('#2a2420'); boots('#4a3424');
      if (extras.has('hard-hat')) o.acc.push({ type: 'hard-hat', color: H('#e8e4d8') });
      break;
    }
    case 'golf-polo': {
      T.fabric = 'knit'; T.rgb = col('top', PAL.polo); g.hemDrop = 0; T.tucked = true; g.loose = 0.3;
      T.paint = (u, v, c, X, Y, t) => { shirtCollar(u, v, c, X, Y, t, null, 0.065, 0.055, 0.05); placket(u, v, c, X, Y, t, { w: 0.016, from: 0, open: 0.0, spacing: 0.04 }); };
      Bt.fabric = 'twill'; Bt.rgb = col('bottom', ['#b8a585', '#d9d2c0', '#2f3a4d', '#7a7a72']); Bt.belt = H('#e8e4dc');
      if (rnd() < 0.3) { g.legs = 'short'; g.shortLen = 0.75; g.legLoose = 0.02; o.legwear = s => (s > 1.88 ? [240, 240, 236] : null); }
      sneakers(); S.rgb = H('#f0eee8'); S.kind = 'dress'; S.soleH = 0.12; S.sole = [235, 233, 228];
      if (extras.has('cap')) o.acc.push({ type: 'cap', color: H(pick(['#f0eee8', '#2f3a4d', '#1f2a3a'])) });
      if (extras.has('glove')) { o.gloveLeft = true; }
      break;
    }
  }
  // generic extras
  if (extras.has('cap') && !o.acc.find(a => a.type === 'cap' || a.type === 'pilot-cap')) o.acc.push({ type: 'cap', color: H(colors.hat || pick(['#2f3a4d', '#6b2f2f', '#3d4a3a', '#d9d4c8'])) });
  if (extras.has('backpack') && !o.acc.find(a => a.type === 'backpack')) o.acc.push({ type: 'backpack', color: H(colors.backpack || pick(['#3a5a8a', '#2b2b2e', '#5a4a3a'])) });
  if (extras.has('glasses')) o.acc.push({ type: 'glasses' });
  // custom overrides
  if (opt.top && typeof opt.top === 'object') Object.assign(T, opt.top);
  if (opt.bottom && typeof opt.bottom === 'object') Object.assign(Bt, opt.bottom);
  if (opt.shoes && typeof opt.shoes === 'object') Object.assign(S, opt.shoes);
  if (opt.g) Object.assign(g, opt.g);
  for (const k of ['rgb', 'patternRGB', 'belt']) { if (typeof T[k] === 'string') T[k] = H(T[k]); if (typeof Bt[k] === 'string') Bt[k] = H(Bt[k]); }
  if (typeof S.rgb === 'string') S.rgb = H(S.rgb);
  g.shoe.gloss = g.shoe.gloss ?? 0.1;
  if (o.gloves) g.gloves = true;
  void old; void sstep; void seamD;
  return o;
}

function vnoiseLocal(X, Y) { return 0.92 + 0.08 * Math.sin(X * 300 + Math.sin(Y * 200)); }

export const OUTFITS = ['casual-tee-jeans', 'casual-hoodie', 'casual-shirt-chinos', 'casual-dress', 'sweater-slacks', 'pajamas', 'athletic',
  'firefighter-turnout', 'fire-station-uniform', 'surgical-scrubs', 'white-coat', 'nurse-scrubs', 'vet-scrubs', 'pilot-uniform', 'flight-attendant',
  'chef-whites', 'server-apron', 'construction', 'electrician', 'teacher', 'school-kid', 'astronaut-iva', 'astronaut-eva', 'rancher',
  'business-casual', 'inspector', 'golf-polo'];
