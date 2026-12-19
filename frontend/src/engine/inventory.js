// Stock position, runway and stockout risk per SKU × hub, driven by the forecast
// (not a flat average) and by when open purchase orders are actually expected.

import { ORDER_COST } from './catalog.js';
import { Phi, invPhi, lossFn, quantile } from './stats.js';
import { expectedArrival, sampleArrival } from './suppliers.js';
import { normal, rngFor } from './rng.js';

export const SERVICE = 0.95;
export const STATUS = {
  out: { label: 'Stocked out', short: 'Out', color: 'var(--red)', score: 0 },
  critical: { label: 'Runs dry before resupply', short: 'Critical', color: 'var(--orange)', score: 25 },
  expiry: { label: 'Expiry risk', short: 'Expiry', color: 'var(--purple)', score: 55 },
  excess: { label: 'Excess stock', short: 'Excess', color: 'var(--blue)', score: 70 },
  reorder: { label: 'Reorder due', short: 'Reorder', color: 'var(--yellow)', score: 80 },
  healthy: { label: 'Healthy', short: 'Healthy', color: 'var(--green)', score: 100 },
};
export const STATUS_ORDER = ['out', 'critical', 'expiry', 'excess', 'reorder', 'healthy'];

/** Lead-time demand uncertainty: level error (correlated), daily noise and lead-time spread. */
export function sigmaOver(f, R, cal, sdL) {
  let mu = 0;
  let f2 = 0;
  for (let k = 0; k < R; k++) {
    mu += f[k];
    f2 += f[k] * f[k];
  }
  const fbar = mu / R;
  return { mu, sigma: Math.sqrt((cal.sigmaLevel * mu) ** 2 + cal.sigmaDaily ** 2 * f2 + (fbar * sdL) ** 2), fbar };
}

export function eoq(dailyMean, p) {
  const annual = dailyMean * 365;
  let q = Math.sqrt((2 * annual * ORDER_COST) / Math.max(1, p.cost * p.holdRate));
  if (p.perishable) q = Math.min(q, dailyMean * p.shelf * 0.6);
  return Math.max(Math.ceil(dailyMean * 3), Math.round(q));
}

export function seriesState(world, ser, st, cal, f) {
  const { today, D } = world;
  const p = ser.p;
  const onHand = ser.onhand[D - 1];
  const arrivals = ser.open
    .map((po) => ({ po, day: expectedArrival(po, st, today), late: po.eta < today }))
    .sort((a, b) => a.day - b.day);
  const inTransit = arrivals.reduce((a, x) => a + x.po.qty, 0);
  const L = Math.max(1, st.meanLead);
  const R = Math.ceil(L) + 1;
  const H = Math.min(60, f.length);

  // P50 projection with expected arrivals
  const proj = new Float64Array(H);
  let oh = onHand;
  let runway = null;
  for (let k = 0; k < H; k++) {
    for (const a of arrivals) if (a.day - today === k) oh += a.po.qty;
    const dem = f[k];
    if (runway === null && oh < dem) runway = k + (dem > 0 ? oh / dem : 0);
    oh = Math.max(0, oh - dem);
    proj[k] = oh;
  }

  const { mu: muR, sigma: sigR, fbar } = sigmaOver(f, R, cal, st.sdLead);
  const IR = onHand + arrivals.filter((a) => a.day - today < R).reduce((s, a) => s + a.po.qty, 0);
  const z = sigR > 0 ? (IR - muR) / sigR : 10;
  const pOut = 1 - Phi(z);
  const shortfall = sigR * lossFn(z);
  const ss = invPhi(SERVICE) * sigR;
  const rop = muR + ss;
  const position = onHand + inTransit;
  let f14 = 0;
  for (let k = 0; k < 14; k++) f14 += f[k];
  const daily = f14 / 14;
  const cover = daily > 0 ? onHand / daily : 999;
  const q = eoq(daily, p);
  let keep = ss;
  for (let k = 0; k < Math.min(H, R + 21); k++) keep += f[k];
  const excessUnits = Math.max(0, onHand - keep);

  let status = 'healthy';
  if (onHand < 1 && f[0] > 0) status = 'out';
  else if (pOut >= 0.5) status = 'critical';
  else if (p.perishable && cover > 0.7 * p.shelf) status = 'expiry';
  else if (cover > Math.max(45, 2 * L + 30)) status = 'excess';
  else if (position <= rop) status = 'reorder';

  let rev90 = 0;
  for (let i = D - 90; i < D; i++) rev90 += ser.sales[i] * p.price;

  return {
    s: ser.s,
    ser,
    p,
    h: ser.h,
    onHand,
    inTransit,
    arrivals,
    position,
    L,
    R,
    sdL: st.sdLead,
    muR,
    sigR,
    fbar,
    pOut,
    shortfall,
    ss,
    rop,
    q,
    daily,
    cover,
    runway,
    proj,
    status,
    excessUnits,
    capital: position * p.cost,
    revAtRisk: shortfall * p.price,
    marginAtRisk: shortfall * (p.price - p.cost),
    rev90,
  };
}

/** Monte Carlo of the next H days: shared level error, daily noise, sampled PO delays. */
export function monteCarlo(world, state, st, cal, f, { N = 400, H = 45, orderNow = 0 } = {}) {
  const { today } = world;
  const H2 = Math.min(H, f.length);
  const oh = new Float32Array(N * H2);
  const firstOut = new Int16Array(N).fill(-1);
  let lostU = 0;
  for (let n = 0; n < N; n++) {
    const r = rngFor('mc', state.s, n);
    const eL = Math.exp(cal.sigmaLevel * normal(r) - cal.sigmaLevel ** 2 / 2);
    const arr = new Float64Array(H2);
    for (const a of state.arrivals) {
      const k = sampleArrival(a.po, st, today, r) - today;
      if (k < H2) arr[Math.max(0, k)] += a.po.qty;
    }
    if (orderNow > 0) {
      const lead = st.leads.length ? st.leads[Math.floor(r() * st.leads.length)] : Math.round(state.L);
      if (lead < H2) arr[lead] += orderNow;
    }
    let x = state.onHand;
    for (let k = 0; k < H2; k++) {
      x += arr[k];
      const dem = f[k] * eL * Math.exp(cal.sigmaDaily * normal(r) - cal.sigmaDaily ** 2 / 2);
      if (dem > x + 1e-9) {
        if (firstOut[n] < 0) firstOut[n] = k;
        lostU += dem - x;
        x = 0;
      } else x -= dem;
      oh[n * H2 + k] = x;
    }
  }
  const p10 = new Float64Array(H2);
  const p50 = new Float64Array(H2);
  const p90 = new Float64Array(H2);
  const col = new Float64Array(N);
  for (let k = 0; k < H2; k++) {
    for (let n = 0; n < N; n++) col[n] = oh[n * H2 + k];
    p10[k] = quantile(col, 0.1);
    p50[k] = quantile(col, 0.5);
    p90[k] = quantile(col, 0.9);
  }
  const hist = new Array(H2).fill(0);
  let never = 0;
  for (let n = 0; n < N; n++) {
    if (firstOut[n] >= 0) hist[firstOut[n]]++;
    else never++;
  }
  const cum = [];
  let c = 0;
  for (let k = 0; k < H2; k++) {
    c += hist[k];
    cum.push(c / N);
  }
  return { N, H: H2, p10, p50, p90, hist, never, cum, lostUnits: lostU / N, lostRevenue: (lostU / N) * state.p.price };
}

export function networkKpis(world, states) {
  const counts = Object.fromEntries(STATUS_ORDER.map((k) => [k, 0]));
  let rev = 0;
  let score = 0;
  let atRisk = 0;
  let capital = 0;
  let excessValue = 0;
  for (const x of states) {
    counts[x.status]++;
    rev += x.rev90;
    score += STATUS[x.status].score * x.rev90;
    atRisk += x.revAtRisk;
    capital += x.capital;
    excessValue += x.excessUnits * x.p.cost;
  }
  const fill = (a, b) => {
    let d = 0;
    let s = 0;
    for (const ser of world.series)
      for (let i = world.D - a; i < world.D - b; i++) {
        d += ser.demand[i];
        s += ser.sales[i];
      }
    return s / Math.max(1, d);
  };
  return {
    counts,
    health: score / Math.max(1, rev) / 100,
    atRisk,
    capital,
    excessValue,
    fill28: fill(28, 0),
    fillPrev: fill(56, 28),
    rev90: rev,
  };
}
