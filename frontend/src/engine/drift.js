// Data drift measured, not printed: Population Stability Index of the model's
// residual ratio (actual ÷ level × shape) and of raw normalised demand, last 28 days
// against the 180 days before, per category. Plus the backtest error trend.

import { CATEGORIES } from './catalog.js';
import { metrics } from './forecast.js';
import { median, quantile } from './stats.js';

function psi(ref, cur, bins = 10) {
  const edges = [];
  for (let b = 1; b < bins; b++) edges.push(quantile(ref, b / bins));
  const count = (arr) => {
    const c = new Array(bins).fill(0);
    for (const x of arr) {
      let k = 0;
      while (k < edges.length && x > edges[k]) k++;
      c[k]++;
    }
    return c.map((v) => Math.max(v / arr.length, 1e-4));
  };
  const r = count(ref);
  const c = count(cur);
  let s = 0;
  for (let k = 0; k < bins; k++) s += (c[k] - r[k]) * Math.log(c[k] / r[k]);
  return s;
}

export const psiBand = (v) => (v < 0.1 ? 'stable' : v < 0.25 ? 'moderate' : 'significant');

export function driftReport(base, fc) {
  const { world } = fc;
  const D = world.D;
  const out = [];
  for (const cat of CATEGORIES) {
    const refR = [];
    const curR = [];
    const refD = [];
    const curD = [];
    for (const ser of world.series) {
      if (ser.p.category !== cat) continue;
      const S = fc.shapes[ser.s];
      const d = ser.demand;
      let mean = 0;
      for (let i = D - 208; i < D - 28; i++) mean += d[i];
      mean /= 180;
      let sumD = 0;
      let sumS = 0;
      for (let i = D - 236; i < D - 208; i++) {
        sumD += d[i];
        sumS += S[i];
      }
      for (let i = D - 208; i < D; i++) {
        const level = sumS > 0 ? sumD / sumS : 0;
        const fit = level * S[i];
        const r = Math.log((d[i] + 1) / (fit + 1));
        const n = d[i] / Math.max(mean, 0.5);
        if (i < D - 28) {
          refR.push(r);
          refD.push(n);
        } else {
          curR.push(r);
          curD.push(n);
        }
        sumD += d[i] - d[i - 28];
        sumS += S[i] - S[i - 28];
      }
    }
    out.push({ cat, residual: psi(refR, curR), raw: psi(refD, curD) });
  }
  const perOrigin = base.origins.map((o) => ({ o, ...metrics(base.recs.filter((r) => r.o === o)) }));
  const prior = median(perOrigin.slice(0, -1).map((x) => x.wape));
  const last = perOrigin[perOrigin.length - 1].wape;
  return { cats: out, perOrigin, retrain: last > prior * 1.3 || out.some((c) => c.residual >= 0.25), last, prior };
}
