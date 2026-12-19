// Lateral transfers: move surplus stock of a SKU from one hub to a hub that will run
// short before its own replenishment lands, when the margin saved beats the freight.

import { roadKm } from './catalog.js';

export const FREIGHT_PER_TONNE_KM = 6; // ₹, part-truckload road freight
export const HANDLING_PER_UNIT = 4; // ₹, pick-pack at both ends
export const ROAD_KM_PER_DAY = 450;

export const transitDays = (km) => 1 + Math.ceil(km / ROAD_KM_PER_DAY);
export const unitFreight = (p, km) => HANDLING_PER_UNIT + (p.kg / 1000) * km * FREIGHT_PER_TONNE_KM;

export function planTransfers(states, today) {
  const byProduct = new Map();
  for (const st of states) {
    if (!byProduct.has(st.p.id)) byProduct.set(st.p.id, []);
    byProduct.get(st.p.id).push(st);
  }
  const moves = [];
  for (const list of byProduct.values()) {
    const p = list[0].p;
    const margin = p.price - p.cost;
    const surplus = new Map();
    const need = new Map();
    for (const st of list) {
      if (st.excessUnits >= 1 && st.status !== 'out' && st.status !== 'critical') surplus.set(st, Math.floor(st.excessUnits));
      if (st.status === 'out' || st.status === 'critical' || (st.status === 'reorder' && st.pOut > 0.25)) {
        // units short over the resupply window at P50, plus half the safety stock
        const before = st.arrivals.filter((a) => a.day - today < st.R).reduce((s, a) => s + a.po.qty, 0);
        const n = Math.ceil(st.muR + 0.5 * st.ss - st.onHand - before);
        if (n > 0) need.set(st, n);
      }
    }
    if (!surplus.size || !need.size) continue;
    const cands = [];
    for (const [src] of surplus)
      for (const [dst] of need) {
        const km = roadKm(src.h, dst.h);
        const days = transitDays(km);
        const perUnit = unitFreight(p, km);
        // a transfer only helps if it lands well before the destination's own PO
        const nextPo = dst.arrivals.length ? dst.arrivals[0].day - today : 999;
        if (days >= nextPo) continue;
        const saved = margin * Math.min(1, 0.55 + dst.pOut * 0.45);
        const net = saved - perUnit;
        if (net > 0) cands.push({ src, dst, km, days, perUnit, saved, net });
      }
    cands.sort((a, b) => b.net - a.net || a.km - b.km);
    for (const c of cands) {
      const left = Math.min(surplus.get(c.src), need.get(c.dst));
      if (left < 1) continue;
      const qty = Math.floor(left);
      const value = qty * c.saved + qty * p.cost * p.holdRate * (30 / 365);
      const cost = qty * c.perUnit;
      if (value - cost < 1500) continue;
      surplus.set(c.src, surplus.get(c.src) - qty);
      need.set(c.dst, need.get(c.dst) - qty);
      moves.push({ p, from: c.src, to: c.dst, qty, km: c.km, days: c.days, cost, value, net: value - cost, perUnit: c.perUnit });
    }
  }
  return moves.sort((a, b) => b.net - a.net);
}
