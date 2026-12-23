// The classic homing shot (powers.js), plus a charged volley and a rapid stream for the heroes built around it.
export default function make(K) {
  const orbs = [null, null, null], rate = new Float32Array(3); const P = () => K.ctx.powers;
  return {
    id: 'shot', name: 'Homing Shot',
    start(h) {
      if (h.slot === 'primary') { if (!P().shoot(h.origin, h.dir)) return false; K.recoil(h.i, h.dir); K.glow(h.i, h.origin, K.hex, 0.7); return true; }
      if (h.slot === 'charged') { K.free(orbs[h.i]); orbs[h.i] = K.orb(0, K.hex); K.sfx('fireCharge', h.origin, 0.5); }
      rate[h.i] = 0; return true;
    },
    hold(dt, h) {
      if (h.slot === 'charged') { const k = Math.min(1, h.t / 1.6), o = orbs[h.i]; if (o) { o.position.copy(h.origin); o.scale.setScalar(0.03 + k * 0.05); } K.glow(h.i, h.origin, K.hex, 0.3 + k * 0.6); K.dial(h.i, h.origin, K.hex, k); return; }
      rate[h.i] -= dt; if (rate[h.i] > 0) return; rate[h.i] = P().power.speed ? 0.26 : 0.5;
      if (P().volley(h.origin, h.dir, 1)) { K.recoil(h.i, h.dir); K.glow(h.i, h.origin, K.hex, 0.6); }
    },
    stop(h) {
      if (h.slot !== 'charged') return; orbs[h.i] = K.free(orbs[h.i]); if (h.cancel) { K.burst(h.origin, 8, K.hex, 0.8, 0.04, 0.4, 1); return; }
      const n = 2 + Math.round(5 * Math.min(1, h.t / 1.6)); P().volley(h.origin, h.dir, n, 0.16); K.recoil(h.i, h.dir); K.flash(h.origin, K.hex, 0.5); K.burst(h.origin, 14, K.hex, 3, 0.05, 0.5, 0, h.dir, 0.6);
    },
    update() {}
  };
}
