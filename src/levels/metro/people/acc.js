// CouchCape people (from the owner's MyLifeVR people kit): accessory geometry built into the person's single mesh (hats, helmets, packs, belts, apron, glasses).
// Colors come from the flat swatches in the atlas; each accessory is skinned rigidly (or softly) to its bone.
import * as THREE from 'three';
import { B, lerp, sstep, clamp } from './core.js';
import { swatchUV } from './atlas.js';

const PI = Math.PI, TAU = PI * 2;
const T = [0, 0];

/**
 * Swatch slots (indices into the 10 flat colors): 0 hair, 1 skin, 2 acc A, 3 acc A dark, 4 metal, 5 black, 6 white, 7 reflective, 8 visor gold, 9 acc B
 */
export const SW = { hair: 0, skin: 1, a: 2, aDark: 3, metal: 4, black: 5, white: 6, refl: 7, gold: 8, b: 9 };

/** Generic lathe/ellipsoid helper: rings of (radius x, radius z, y) profile around a centre, skinned to one bone. */
function lathe(mb, prof, cx, cy, cz, n, sw, bone, opts = {}) {
  const mk = mb.mark(); mb.newGroup();
  const ry = opts.rotY || 0, tiltX = opts.tiltX || 0, cos = Math.cos(tiltX), sin = Math.sin(tiltX);
  const ids = mb.grid(n, prof.length - 1, (i, j) => {
    const a = TAU * i / n + ry, [rx, rz, y, shade = 1, s2] = prof[j];
    let x = Math.sin(a) * rx, z = Math.cos(a) * rz + (opts.zOff ? opts.zOff(a, j) : 0), yy = y + (opts.yOff ? opts.yOff(a, j) : 0);
    const py = opts.pivotY ?? prof[prof.length - 1][2], dy = yy - py;   // tilt about the base of the profile
    const y2 = py + dy * cos - z * sin, z2 = dy * sin + z * cos;
    swatchUV(s2 !== undefined ? s2 : sw, clamp(0.5 + 0.5 * shade - 0.3, 0, 1), T);
    return mb.v(cx + x, cy + y2, cz + z2, T[0], T[1], bone, opts.bone1 ?? bone, opts.w ?? 1, 0, shade, opts.gloss ?? 0.1);
  });
  if (opts.outside) mb.orient(mk, opts.outside[0], opts.outside[1], opts.outside[2]);
  else mb.orient(mk, cx, cy + (prof[0][2] + prof[prof.length - 1][2]) / 2, cz);
  return ids;
}

/** Box with rounded look (6 faces), rigid to a bone. */
function box(mb, cx, cy, cz, sx, sy, sz, sw, bone, shade = 1, gloss = 0.08, bone1 = bone, w = 1) {
  const mk = mb.mark(); mb.newGroup();
  const P = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
  const F = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]];
  const FS = [0.85, 1, 0.9, 0.9, 1.05, 0.7];
  for (let f = 0; f < 6; f++) {
    const ids = F[f].map(k => { swatchUV(sw, 0.5 + 0.3 * (P[k][1] > 0 ? 1 : 0), T); return mb.v(cx + P[k][0] * sx, cy + P[k][1] * sy, cz + P[k][2] * sz, T[0], T[1], bone, bone1, w, 0, shade * FS[f], gloss); });
    mb.quad(ids[0], ids[1], ids[2], ids[3]);
  }
  // each face is its own smoothing group so edges stay crisp
  mb.orient(mk, cx, cy, cz);
}

export function buildAccessories(mb, d, m, outfit, hero, lm) {
  const hs = d.hs, HY = d.headY, HZ = d.headZ, k = d.k;
  const n = hero ? 20 : 12;
  const p = [0, 0, 0];
  const headTop = HY + 0.1195 * hs;
  let visor = null;
  // hat brim needs the head radius at the hat band
  const headR = y => { m.base(0, m.tOfY(y), p); const zf = p[2]; m.base(PI, m.tOfY(y), p); const zb = p[2]; m.base(PI / 2, m.tOfY(y), p); return { w: p[0], zf, zb }; };
  for (const a of outfit.acc) {
    switch (a.type) {
      case 'cap': {
        const y0 = 0.045, r = headR(y0), add = 0.008 + (outfit.hairBulk || 0);
        const rx = (r.w + add) * hs, rzf = (r.zf + add) * hs, rzb = (-r.zb + add) * hs;
        const cz = HZ + ((r.zf + r.zb) / 2) * hs, rz = (rzf + rzb) / 2;
        const prof = [];
        for (let i = 0; i <= 6; i++) { const b = i / 6 * PI / 2, c = Math.cos(b); prof.push([rx * c + 0.0005, rz * c + 0.0005, HY + y0 * hs + Math.sin(b) * (headTop - HY - y0 * hs + 0.012), 1 - 0.15 * (1 - i / 6)]); }
        prof.reverse();
        lathe(mb, prof, 0, 0, cz, n, SW.a, B.head);
        // bill
        const bill = [[rx * 0.98, rz * 0.98, 0], [rx * 0.9, rz * 1.75, -0.006]];
        const mk = mb.mark(); mb.newGroup();
        mb.grid(n / 2, 1, (i, j) => { const ang = lerp(-1.25, 1.25, i / (n / 2)); const [bx, bz, by] = bill[j]; swatchUV(SW.aDark, 0.6, T); return mb.v(Math.sin(ang) * bx, HY + (y0 + 0.004) * hs + by - 0.008 * Math.cos(ang) * j, cz + Math.cos(ang) * bz, T[0], T[1], B.head, B.head, 1, 0, 0.9, 0.05); });
        // underside
        mb.grid(n / 2, 1, (i, j) => { const ang = lerp(-1.25, 1.25, i / (n / 2)); const [bx, bz, by] = bill[j]; swatchUV(SW.aDark, 0.2, T); return mb.v(Math.sin(ang) * bx, HY + (y0 + 0.004) * hs + by - 0.008 * Math.cos(ang) * j - 0.003, cz + Math.cos(ang) * bz, T[0], T[1], B.head, B.head, 1, 0, 0.55, 0.02); }, { flip: true });
        void mk;
        break;
      }
      case 'hard-hat': {
        const y0 = 0.032, r = headR(y0);
        const rx = (r.w + 0.028) * hs, rzf = (r.zf + 0.03) * hs, rzb = (-r.zb + 0.03) * hs, cz = HZ + ((r.zf + r.zb) / 2) * hs, rz = (rzf + rzb) / 2;
        const top = headTop + 0.035 * hs;
        const prof = [];
        for (let i = 0; i <= 7; i++) { const b = i / 7 * PI / 2; prof.push([rx * Math.cos(b) + 0.0004, rz * Math.cos(b) + 0.0004, HY + y0 * hs + Math.sin(b) * (top - HY - y0 * hs), lerp(1.08, 0.88, 1 - i / 7)]); }
        prof.reverse();
        // ridge along the top
        lathe(mb, prof, 0, 0, cz, n, SW.a, B.head, { yOff: (ang, j) => (j < 4 ? 0.006 * Math.exp(-Math.pow(Math.sin(ang) * 6, 2)) * (1 - j / 4) : 0), gloss: 0.25 });
        // brim
        lathe(mb, [[rx, rz, HY + y0 * hs, 0.95], [rx + 0.012, rz + 0.012, HY + y0 * hs - 0.004, 0.85], [rx + 0.012, rz + 0.012, HY + y0 * hs - 0.009, 0.6], [rx - 0.004, rz - 0.004, HY + y0 * hs - 0.006, 0.4]], 0, 0, cz, n, SW.a, B.head, { zOff: (ang, j) => (j > 0 ? 0.025 * Math.max(0, Math.cos(ang)) ** 2 : 0), gloss: 0.25 });
        break;
      }
      case 'fire-helmet': {
        const y0 = 0.03, r = headR(y0);
        const rx = (r.w + 0.03) * hs, rzf = (r.zf + 0.03) * hs, rzb = (-r.zb + 0.03) * hs, cz = HZ + ((r.zf + r.zb) / 2) * hs, rz = (rzf + rzb) / 2;
        const top = headTop + 0.045 * hs;
        const prof = [];
        for (let i = 0; i <= 7; i++) { const b = i / 7 * PI / 2; prof.push([rx * Math.cos(b) + 0.0004, rz * Math.cos(b) + 0.0004, HY + y0 * hs + Math.sin(b) * (top - HY - y0 * hs), lerp(1.08, 0.85, 1 - i / 7)]); }
        prof.reverse();
        lathe(mb, prof, 0, 0, cz, n, SW.a, B.head, { gloss: 0.35 });
        // long sloping brim at the back (traditional fire helmet), short at the front, with a reflective band
        lathe(mb, [[rx, rz, HY + y0 * hs, 0.9], [rx, rz, HY + y0 * hs - 0.01, 0.85, SW.refl], [rx + 0.02, rz + 0.02, HY + y0 * hs - 0.02, 0.8], [rx + 0.035, rz + 0.04, HY + y0 * hs - 0.04, 0.75], [rx + 0.03, rz + 0.035, HY + y0 * hs - 0.045, 0.45]], 0, 0, cz, n, SW.a, B.head, { zOff: (ang, j) => (j > 1 ? -0.06 * Math.max(0, -Math.cos(ang)) ** 2 * (j / 4) : 0), yOff: (ang, j) => (j > 1 ? -0.035 * Math.max(0, -Math.cos(ang)) ** 2 * (j / 4) : 0), gloss: 0.3 });
        // front shield (generic plain plate)
        box(mb, 0, HY + 0.065 * hs, cz + rzf - 0.004, 0.032, 0.035, 0.006, SW.gold, B.head, 1, 0.4);
        break;
      }
      case 'cowboy-hat': {
        const y0 = 0.05, r = headR(y0);
        const rx = (r.w + 0.012) * hs, rzf = (r.zf + 0.012) * hs, rzb = (-r.zb + 0.012) * hs, cz = HZ + ((r.zf + r.zb) / 2) * hs, rz = (rzf + rzb) / 2;
        const top = headTop + 0.05 * hs;
        const prof = [[0.001, 0.001, top - 0.012, 0.95], [rx * 0.55, rz * 0.6, top, 1.05], [rx * 0.92, rz * 0.95, top - 0.012, 1], [rx, rz, top - 0.05, 0.9], [rx, rz, HY + y0 * hs + 0.012, 0.85, SW.aDark], [rx, rz, HY + y0 * hs, 0.85, SW.aDark]];
        // crown with a crease down the middle
        lathe(mb, prof, 0, 0, cz, n, SW.a, B.head, { yOff: (ang, j) => (j < 3 ? -0.022 * Math.exp(-Math.pow(Math.sin(ang) * 3.2, 2)) * (j === 0 ? 1 : j === 1 ? 0.8 : 0.2) : 0) });
        const W = 0.075;
        lathe(mb, [[rx, rz, HY + y0 * hs, 0.85], [rx + W, rz + W, HY + y0 * hs, 0.95], [rx + W + 0.006, rz + W + 0.006, HY + y0 * hs + 0.012, 0.95], [rx + W, rz + W, HY + y0 * hs - 0.004, 0.55], [rx, rz, HY + y0 * hs - 0.004, 0.5]], 0, 0, cz, n + 4, SW.a, B.head,
          { yOff: (ang, j) => (j > 0 && j < 4 ? 0.03 * Math.pow(Math.abs(Math.sin(ang)), 2) - 0.01 * Math.max(0, Math.cos(ang)) : 0) });
        break;
      }
      case 'pilot-cap': {
        const y0 = 0.05, r = headR(y0);
        const rx = (r.w + 0.01) * hs, rzf = (r.zf + 0.01) * hs, rzb = (-r.zb + 0.01) * hs, cz = HZ + ((r.zf + r.zb) / 2) * hs, rz = (rzf + rzb) / 2;
        const top = headTop + 0.03 * hs;
        lathe(mb, [[0.001, 0.001, top + 0.004, 1.05], [rx * 1.2, rz * 1.2, top, 1], [rx * 1.22, rz * 1.22, top - 0.012, 0.85], [rx, rz, HY + y0 * hs + 0.035, 0.8, SW.aDark], [rx, rz, HY + y0 * hs, 0.8, SW.black]], 0, 0, cz, n, SW.a, B.head, { tiltX: -0.08 });
        const mk = mb.mark(); mb.newGroup();
        mb.grid(8, 1, (i, j) => { const ang = lerp(-1.1, 1.1, i / 8); const bz = j ? rz * 1.5 : rz * 0.98; swatchUV(SW.black, 0.7, T); return mb.v(Math.sin(ang) * rx * (j ? 0.85 : 1), HY + (y0 - 0.002) * hs - 0.012 * j, cz + Math.cos(ang) * bz, T[0], T[1], B.head, B.head, 1, 0, 0.8, 0.5); });
        mb.orient(mk, 0, HY + y0 * hs + 0.05, cz);
        box(mb, 0, HY + (y0 + 0.03) * hs, cz + rzf + 0.003, 0.018, 0.012, 0.003, SW.gold, B.head, 1, 0.4);
        break;
      }
      case 'scrub-cap': case 'skull-cap': {
        const y0 = a.type === 'scrub-cap' ? 0.035 : 0.045, r = headR(y0), add = a.type === 'scrub-cap' ? 0.018 : 0.006;
        const rx = (r.w + add) * hs, rzf = (r.zf + add * 0.5) * hs, rzb = (-r.zb + add * 1.5) * hs, cz = HZ + ((r.zf + r.zb) / 2) * hs - add * 0.4 * hs, rz = (rzf + rzb) / 2;
        const prof = [];
        for (let i = 0; i <= 6; i++) { const b = i / 6 * PI / 2; prof.push([rx * Math.cos(b) + 0.0005, rz * Math.cos(b) + 0.0005, HY + y0 * hs + Math.sin(b) * (headTop - HY - y0 * hs + add * 0.8), 1 - 0.1 * (1 - i / 6)]); }
        prof.reverse();
        lathe(mb, prof, 0, 0, cz, n, SW.a, B.head, { tiltX: -0.22, yOff: (ang, j) => (j === prof.length - 1 ? -0.008 * Math.max(0, -Math.cos(ang)) : 0) });
        break;
      }
      case 'toque': {
        const y0 = 0.045, r = headR(y0);
        const rx = (r.w + 0.006) * hs, rz = ((r.zf - r.zb) / 2 + 0.006) * hs, cz = HZ + ((r.zf + r.zb) / 2) * hs;
        const top = headTop + 0.20 * hs;
        lathe(mb, [[0.002, 0.002, top + 0.01, 1.05, SW.white], [rx * 1.2, rz * 1.2, top, 1, SW.white], [rx * 1.25, rz * 1.25, top - 0.05, 0.95, SW.white], [rx * 1.05, rz * 1.05, HY + y0 * hs + 0.05, 0.9, SW.white], [rx, rz, HY + y0 * hs + 0.045, 0.85, SW.white], [rx, rz, HY + y0 * hs, 0.85, SW.white]], 0, 0, cz, n, SW.white, B.head,
          { zOff: (ang, j) => (j > 0 && j < 3 ? 0.006 * Math.sin(ang * 8) : 0) });
        break;
      }
      case 'eva-helmet': {
        // clear bubble is skipped (it would need transparency); the gold visor + hard shell read as the helmet
        const cy = HY + 0.01 * hs, cz = HZ - 0.005 * hs, R = 0.17 * hs;
        const prof = [];
        for (let i = 0; i <= 8; i++) { const b = lerp(-0.95, PI / 2, i / 8); prof.push([R * Math.cos(b) + 0.0005, R * Math.cos(b) * 1.05 + 0.0005, cy + R * Math.sin(b), lerp(0.75, 1.05, i / 8)]); }
        prof.reverse();
        visor = { cy, cz, R };
        lathe(mb, prof, 0, 0, cz, n + 4, SW.white, B.head, { gloss: 0.4, zOff: (ang, j) => 0 });
        // neck ring
        lathe(mb, [[R * 0.75, R * 0.82, cy - R * 0.82, 0.8, SW.metal], [R * 0.85, R * 0.92, cy - R * 0.92, 0.7, SW.metal], [R * 0.85, R * 0.92, cy - R * 1.05, 0.5, SW.metal]], 0, 0, cz, n, SW.metal, B.chest, { gloss: 0.4 });
        break;
      }
      case 'eva-pack': {
        const y = lerp(d.secY[4], d.secY[7], 0.5), z = d.secB[5] - 0.05 * k - 0.16;
        box(mb, 0, y, z + 0.0, 0.25 * k, 0.32 * k, 0.12, SW.white, B.chest, 1, 0.15);
        box(mb, 0, y + 0.24 * k, z + 0.02, 0.18 * k, 0.07 * k, 0.09, SW.metal, B.chest, 1, 0.2);
        // chest display/control module
        box(mb, 0, lerp(d.secY[4], d.secY[5], 0.5), d.secF[4] + 0.07, 0.11 * k, 0.07 * k, 0.04, SW.metal, B.chest, 1, 0.2);
        break;
      }
      case 'air-pack': {
        const y = lerp(d.secY[4], d.secY[6], 0.45), z = d.secB[5] - 0.03 - 0.09;
        lathe(mb, [[0.001, 0.001, y + 0.30, 1], [0.07, 0.07, y + 0.29, 1], [0.075, 0.075, y + 0.25, 1], [0.075, 0.075, y - 0.25, 0.85], [0.06, 0.06, y - 0.29, 0.7], [0.001, 0.001, y - 0.30, 0.6]], 0, 0, z, n, SW.metal, B.chest, { gloss: 0.5 });
        box(mb, 0, y, d.secB[5] - 0.035, 0.13 * k, 0.26 * k, 0.012, SW.black, B.chest, 1, 0.1);
        for (const s of [-1, 1]) box(mb, s * 0.09 * k, lerp(d.secY[5], d.secY[7], 0.4), d.secF[5] + 0.025, 0.022, 0.16 * k, 0.008, SW.black, B.chest, 1, 0.1);
        break;
      }
      case 'backpack': {
        const y = lerp(d.secY[4], d.secY[6], 0.5), z = d.secB[5] - 0.035 * k - 0.075 * k;
        box(mb, 0, y, z, 0.13 * k, 0.19 * k, 0.075 * k, SW.a, B.chest, 1, 0.08);
        box(mb, 0, y - 0.06 * k, z - 0.075 * k - 0.012, 0.10 * k, 0.08 * k, 0.018, SW.aDark, B.chest, 1, 0.08);
        // shoulder straps: ribbons lying on the garment, from the chest over the shoulder to the pack
        const q = [0, 0, 0];
        const surf = (ax, y, front) => {
          let lo = front ? 0.0 : Math.PI / 2, hi = front ? Math.PI / 2 : Math.PI;
          for (let it = 0; it < 18; it++) { const mid = (lo + hi) / 2; lm.topRow(y, mid, q); const xm = Math.abs(q[0]); if ((xm < ax) === front) lo = mid; else hi = mid; }
          lm.topRow(y, (lo + hi) / 2, q); return q[2];
        };
        for (const s of [-1, 1]) {
          const xs = s * 0.066 * k, wS = 0.017 * k, path = [];
          const yLo = d.secY[5] - 0.02 * k, yTop = d.secY[8] - 0.004 * k, nF = 4;
          for (let i = 0; i <= nF; i++) { const y = lerp(yLo, yTop, i / nF); path.push([y, surf(Math.abs(xs), y, true) + 0.005]); }
          const zf = path[nF][1], zb = surf(Math.abs(xs), yTop, false) - 0.005;
          path.push([yTop + 0.010 * k, lerp(zf, zb, 0.5)]);
          for (let i = nF; i >= 2; i--) { const y = lerp(yLo + 0.05 * k, yTop, i / nF); path.push([y, surf(Math.abs(xs), y, false) - 0.005]); }
          path.push([y + 0.15 * k, z + 0.06 * k]);
          const mk = mb.mark(); mb.newGroup();
          mb.grid(1, path.length - 1, (i, j) => {
            const [py, pz] = path[j]; swatchUV(SW.aDark, 0.5, T);
            return mb.v(xs + (i - 0.5) * 2 * wS, py, pz, T[0], T[1], B.chest, B.chest, 1, 0, 0.9, 0.06);
          });
          mb.orient(mk, xs, d.secY[6], (d.secF[6] + d.secB[6]) * 0.5);
        }
        break;
      }
      case 'tool-belt': case 'tool-pouch': {
        const y = lm.yBelt - 0.06 * k;
        const W = d.secW[1] + 0.02, F = d.secF[1] + 0.02;
        const sides = a.type === 'tool-belt' ? [-1, 1] : [1];
        for (const s of sides) {
          box(mb, s * W * 0.92, y, F * 0.35, 0.03, 0.07 * k, 0.065 * k, SW.a, B.hips, 1, 0.12, s > 0 ? B.thighL : B.thighR, 0.6);
          box(mb, s * W * 0.95, y + 0.06 * k, F * 0.35 + 0.025, 0.022, 0.03, 0.012, SW.metal, B.hips, 1, 0.4);
        }
        break;
      }
      case 'apron': {
        // front panel from the waist (or chest) to the knees, softly following the thighs
        const yTop = a.long ? d.secY[6] - 0.02 * k : lm.yBelt + 0.01, yBot = a.long ? d.kneeY - 0.02 : d.kneeY + 0.12 * k;
        const wTop = a.long ? 0.11 * k : 0.20 * k;
        const mk = mb.mark(); mb.newGroup();
        const rows = 8, cols = 6;
        mb.grid(cols, rows, (i, j) => {
          const v = j / rows, y = lerp(yTop, yBot, v);
          const L = y > lm.yBelt ? 3 + (y - lm.yBelt) / (d.secY[5] - lm.yBelt) * 2 : 1;
          const wid = y > lm.yBelt + 0.02 ? lerp(wTop, 0.20 * k, sstep(yTop, lm.yBelt, y)) : lerp(0.20 * k, 0.23 * k, 1 - (y - yBot) / (lm.yBelt - yBot));
          const x = lerp(-wid, wid, i / cols);
          const pt = [0, 0, 0]; lm.topRow(Math.max(y, lm.yHem + 0.001), Math.asin(clamp(x / (lm.topRow(Math.max(y, lm.yHem + 0.001), PI / 2, pt)[0] + 1e-4), -0.95, 0.95)), pt);
          let z = y > lm.yHip ? pt[2] + 0.006 : d.secF[1] + d.secF[1] * 0.1 + 0.015 + 0.01 * v;
          if (y < lm.yHip) z = Math.max(z, 0.09 * k + 0.012);
          swatchUV(SW.a, 0.7 - 0.25 * Math.abs(Math.sin(i * 1.3 + v * 3)), T);
          let b0 = B.hips, b1 = B.spine, w = 1;
          if (y > lm.yBelt) { b0 = B.chest; b1 = B.spine; w = sstep(lm.yBelt, d.secY[5], y); }
          else if (y < lm.yHip) { b0 = x > 0 ? B.thighL : B.thighR; b1 = B.hips; w = clamp(0.5 + 0.5 * Math.abs(x) / (0.1 * k), 0, 1) * sstep(lm.yHip, lm.yHip - 0.25, y); }
          return mb.v(x, y, z, T[0], T[1], b0, b1, w, 0, 1 - 0.08 * Math.sin(i * 2.1) ** 2, 0.03);
        });
        mb.orient(mk, 0, (yTop + yBot) / 2, 0);
        // waist ties
        break;
      }
      case 'hood': {
        // the hood lying folded behind the neck
        const y = d.secY[8] - 0.01 * k, z = d.secB[8] - 0.02 * k;
        lathe(mb, [[0.001, 0.001, y + 0.07 * k, 0.9], [0.09 * k, 0.04 * k, y + 0.06 * k, 1], [0.11 * k, 0.05 * k, y + 0.01 * k, 0.95], [0.10 * k, 0.04 * k, y - 0.05 * k, 0.8], [0.001, 0.001, y - 0.07 * k, 0.6]], 0, 0, z, 10, SW.a, B.chest, { gloss: 0.03 });
        break;
      }
      case 'stethoscope': {
        // tubing around the neck, ends on the chest
        const mk = mb.mark(); mb.newGroup();
        const N = 16, r = 0.006;
        const pts = [];
        for (let i = 0; i <= N; i++) { const u = i / N, a2 = lerp(-PI * 0.95, PI * 0.95, u); const W = d.secW[8] + 0.012, zf = d.secF[7], zb = d.secB[8] - 0.01; const c = Math.cos(a2); const x = Math.sin(a2) * W; const z = c > 0 ? zf * c + 0.012 : zb * -c; const y = d.secY[8] - 0.01 - Math.pow(Math.max(0, c), 2) * 0.12 * k; pts.push([x, y, z]); }
        mb.grid(5, N, (i, j) => { const [x, y, z] = pts[j], a3 = TAU * i / 5; swatchUV(SW.black, 0.5, T); return mb.v(x + Math.cos(a3) * r, y + Math.sin(a3) * r, z, T[0], T[1], B.chest, B.chest, 1, 0, 0.9, 0.3); });
        mb.orient(mk, 0, d.secY[8] + 0.05, 0);
        box(mb, 0.02, d.secY[6] - 0.03, d.secF[6] + 0.015, 0.012, 0.012, 0.006, SW.metal, B.chest, 1, 0.5);
        break;
      }
      case 'glasses': {
        const ez = m.eyeZ + 0.031, gy = m.eyeY - 0.001;
        const fr = a.safety ? SW.refl : SW.black;
        for (const s of [-1, 1]) {
          const mk = mb.mark(); mb.newGroup();
          const rw = a.safety ? 0.023 : 0.0195, rh = a.safety ? 0.016 : 0.0125, cx = s * m.eyeX;
          // frame ring as a thin flat torus
          mb.grid(14, 1, (i, j) => { const ang = TAU * i / 14, R = j ? 1 : 0.86; swatchUV(fr, 0.5, T); return mb.v((cx + Math.cos(ang) * rw * R) * hs, HY + (gy + Math.sin(ang) * rh * R) * hs, HZ + (ez - 0.0015 * j + 0.003 * Math.cos(ang) ** 2 * s * Math.sign(Math.cos(ang)) * 0) * hs, T[0], T[1], B.head, B.head, 1, 0, 0.9, 0.4); });
          mb.grid(14, 1, (i, j) => { const ang = TAU * i / 14, R = j ? 1 : 0.86; swatchUV(fr, 0.4, T); return mb.v((cx + Math.cos(ang) * rw * R) * hs, HY + (gy + Math.sin(ang) * rh * R) * hs, HZ + (ez - 0.0015 * j - 0.001) * hs, T[0], T[1], B.head, B.head, 1, 0, 0.7, 0.4); }, { flip: true });
          // temple arm to the ear
          m.base(s * 1.55, m.tOfY(gy), p);
          { // temple arm: a thin strip from the frame's outer edge back to the top of the ear (both faces)
            const x1 = s * (m.eyeX + rw * 0.98), z1 = ez - 0.002, x2 = p[0] + s * 0.003, z2 = p[2] - 0.01, y1 = gy + 0.004, hh = 0.0016;
            for (const fl of [false, true]) mb.grid(1, 1, (i, j) => { swatchUV(fr, 0.45, T); return mb.v((i ? x2 : x1) * hs, HY + (y1 + (j ? hh : -hh) - (i ? 0.003 : 0)) * hs, HZ + (i ? z2 : z1) * hs, T[0], T[1], B.head, B.head, 1, 0, 0.8, 0.3); }, { flip: fl });
          }
          void mk;
        }
        box(mb, 0, HY + (gy + 0.004) * hs, HZ + (ez - 0.001) * hs, (m.eyeX - 0.0195) * hs, 0.0015, 0.0015, fr, B.head, 0.9, 0.3);
        break;
      }
      default: break;
    }
  }
  return { visor };
}

/** The gold EVA visor (separate glossy material, a second draw call). */
export function buildVisor(mb, info, hs) {
  const { cy, cz, R } = info;
  const mk = mb.mark(); mb.newGroup();
  const r = R * 1.015;
  mb.grid(12, 6, (i, j) => {
    const a = lerp(-1.15, 1.15, i / 12), b = lerp(0.55, -0.42, j / 6);
    swatchUV(SW.gold, 0.6, T);
    return mb.v(Math.sin(a) * Math.cos(b) * r, cy + Math.sin(b) * r, cz + Math.cos(a) * Math.cos(b) * r * 1.05, T[0], T[1], B.head, B.head, 1, 0, 1, 1.0);
  });
  mb.orient(mk, 0, cy, cz);
  void hs; void THREE;
}
