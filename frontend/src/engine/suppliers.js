// Supplier scorecards measured from purchase-order history, not from the contract sheet.

import { SUPPLIERS } from './catalog.js';
import { mean, quantile, sd } from './stats.js';

/** A delivery counts as on time up to one day after the promised date (a common OTIF window). */
export const GRACE = 1;
const onTimeOf = (p) => p.arrive <= p.eta + GRACE;

export function supplierStats(world) {
  const { today, pos, series } = world;
  const by = Object.fromEntries(SUPPLIERS.map((s) => [s.id, { done: [], open: [] }]));
  for (const po of pos) (po.arrive < today ? by[po.sup].done : by[po.sup].open).push(po);
  const out = {};
  for (const sup of SUPPLIERS) {
    const { done, open } = by[sup.id];
    const leads = done.map((p) => p.arrive - p.order);
    const delays = done.map((p) => Math.max(0, p.arrive - p.eta));
    const onTime = done.filter(onTimeOf).length / Math.max(1, done.length);
    const inFull = done.filter((p) => p.recv >= 0.98 * p.qty).length / Math.max(1, done.length);
    const otif = done.filter((p) => onTimeOf(p) && p.recv >= 0.98 * p.qty).length / Math.max(1, done.length);
    const recent = done.filter((p) => p.order >= today - 120);
    const prior = done.filter((p) => p.order < today - 120);
    const otRecent = recent.filter(onTimeOf).length / Math.max(1, recent.length);
    const otPrior = prior.filter(onTimeOf).length / Math.max(1, prior.length);
    const late = delays.filter((x) => x > GRACE);
    const lateOpen = open.filter((p) => p.eta + GRACE < today);
    const meanLead = mean(leads);
    const sdLead = sd(leads);
    const avgDelay = mean(delays);
    // Composite 0-100 risk (weights from the original engine, inputs now measured)
    const risk = Math.min(
      100,
      (1 - otif) * 100 * 0.35 +
        (late.length / Math.max(1, done.length)) * 100 * 0.25 +
        Math.min(100, (avgDelay / Math.max(1, sup.lead)) * 100) * 0.2 +
        Math.min(100, (sdLead / Math.max(1, meanLead)) * 100) * 0.1 +
        ((5 - sup.quality) / 5) * 100 * 0.1 +
        Math.min(15, lateOpen.length * 2.5),
    );
    const skus = series.filter((s) => s.sup.id === sup.id);
    let rev90 = 0;
    for (const s of skus) for (let i = world.D - 90; i < world.D; i++) rev90 += s.sales[i] * s.p.price;
    out[sup.id] = {
      sup,
      n: done.length,
      leads,
      delays,
      meanLead,
      sdLead,
      p90Lead: quantile(leads, 0.9),
      onTime,
      inFull,
      otif,
      otRecent,
      otPrior,
      avgDelay,
      lateRate: late.length / Math.max(1, done.length),
      meanLateDelay: late.length ? mean(late) : 2,
      lateSorted: Float64Array.from(late).sort(),
      open,
      lateOpen,
      risk,
      tier: risk >= 40 ? 'high' : risk >= 22 ? 'moderate' : 'low',
      products: [...new Set(skus.map((s) => s.p.id))],
      seriesCount: skus.length,
      rev90,
    };
  }
  return out;
}

/** Expected arrival day of an open PO as the planner would estimate it. */
export function expectedArrival(po, st, today) {
  if (po.eta >= today) return po.eta + Math.round(st.avgDelay);
  // already late: expected remaining delay given it has slipped this far
  const already = today - po.eta;
  const tail = Array.from(st.lateSorted).filter((x) => x > already);
  const rem = tail.length ? mean(tail) - already : 2;
  return today + Math.max(1, Math.round(rem));
}

/** Sample the delay of an open PO (Monte Carlo), conditional on lateness already observed. */
export function sampleArrival(po, st, today, r) {
  const already = Math.max(0, today - po.eta);
  const pool = st.delays.filter((x) => x >= already);
  const del = pool.length ? pool[Math.floor(r() * pool.length)] : already + 1 + Math.floor(r() * 3);
  return Math.max(today, po.eta + del + (po.eta < today && del === already ? 1 : 0));
}
