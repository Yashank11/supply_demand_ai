// The synthetic warehouse: daily demand, sales, stock and purchase orders for
// 35 SKUs × 10 hubs from 1 Dec 2024 up to yesterday (IST), run under the
// company's current ("legacy") replenishment rule so the twin has real problems to find.

import { HUBS, PRODUCTS, SUPPLIERS, supById, weekdayProfile } from './catalog.js';
import { FESTIVALS, HISTORY_START, climate, dayOf, dowOf, festivalLift } from './time.js';
import { between, normal, poisson, rngFor } from './rng.js';

export const FUTURE_DAYS = 120;

/** Supplier incidents. Orders placed inside [from, to] take `extra` days longer. */
export function incidentsFor(today) {
  return [
    { sup: 'SUP_04', from: dayOf('2025-06-10'), to: dayOf('2025-06-28'), extra: 8, label: 'Assembly-line flooding at Sriperumbudur' },
    { sup: 'SUP_10', from: dayOf('2025-09-01'), to: dayOf('2025-09-20'), extra: 6, label: 'Kandla port congestion' },
    { sup: 'SUP_06', from: dayOf('2026-06-15'), to: dayOf('2026-07-10'), extra: 5, label: 'Monsoon road closures, Western Ghats' },
    { sup: 'SUP_04', from: today - 12, to: today + 10, extra: 7, label: 'Chipset allocation shortage', ongoing: true },
  ];
}

/** Synthetic daily weather (history) per hub: AR(1) temperature anomaly + intermittent rain. */
function makeWeather(T0, D) {
  return HUBS.map((h) => {
    const r = rngFor('wx', h.code);
    const tmax = new Float32Array(D);
    const rain = new Float32Array(D);
    let a = 0;
    for (let i = 0; i < D; i++) {
      const c = climate(h.code, T0 + i);
      a = 0.72 * a + 1.5 * normal(r);
      tmax[i] = c.tmax + a;
      const p = Math.min(0.85, c.rain / (c.rain + 3));
      rain[i] = r() < p ? (-Math.log(1 - r()) * c.rain) / Math.max(p, 0.05) : 0;
    }
    return { tmax, rain };
  });
}

/** True weather effect on demand. */
export function weatherEffect(kind, tmax, rain) {
  if (kind === 'heat') return 1 + 0.03 * Math.max(0, tmax - 32);
  if (kind === 'cold') return 1 + 0.035 * Math.max(0, 25 - tmax) + 0.004 * Math.min(rain, 60);
  if (kind === 'wetdrop') return rain > 25 ? 1 - Math.min(0.3, (rain - 25) * 0.008) : 1;
  return 1;
}

// Three weeks before Diwali the legacy planners "forward-buy" at some hubs: a big one-off order.
const FORWARD_BUY = new Set(FESTIVALS.filter((f) => f.type === 'diwali').map((f) => f.day - 21));

export function generate(today) {
  const T0 = HISTORY_START;
  const D = today - T0;
  const weather = makeWeather(T0, D);
  const incidents = incidentsFor(today);
  const pos = [];
  let poSeq = 41000;
  const series = [];

  for (let pi = 0; pi < PRODUCTS.length; pi++) {
    const p = PRODUCTS[pi];
    const sup = supById[p.sup];
    const wdp = weekdayProfile(p.category);
    for (let hi = 0; hi < HUBS.length; hi++) {
      const h = HUBS[hi];
      const s = pi * HUBS.length + hi;
      const r = rngFor('series', s);
      const base = p.base * h.scale * between(r, 0.7, 1.3);
      const growth = (0.06 + 0.05 * normal(r)) / 365;
      const sigma = p.category === 'Electronics' ? 0.2 : 0.11;
      const promoLift = p.category === 'FMCG' || p.category === 'Groceries' ? 1.3 : 1.18;

      // Promotion calendar, known in advance, running into the future.
      const promo = new Uint8Array(D + FUTURE_DAYS);
      const rp = rngFor('promo', s);
      for (let t = Math.floor(between(rp, 5, 40)); t < D + FUTURE_DAYS; t += Math.floor(between(rp, 30, 52))) {
        for (let k = 0; k < 3 && t + k < D + FUTURE_DAYS; k++) promo[t + k] = 1;
      }

      const demand = new Float32Array(D);
      const sales = new Float32Array(D);
      const onhand = new Float32Array(D);
      const transit = new Float32Array(D);
      const waste = new Float32Array(D);

      let stock = Math.round(base * between(r, 14, 22));
      // FIFO batches for perishables: [qty, arrivalIndex]
      let batches = p.perishable ? [[stock, 0]] : null;
      let open = [];
      let lw = 0;
      const ring = new Float32Array(28).fill(base);
      let ringSum = base * 28;

      for (let i = 0; i < D; i++) {
        const d = T0 + i;
        // 1. receive purchase orders due today
        if (open.length) {
          const still = [];
          for (const po of open) {
            if (po.arrive <= d) {
              stock += po.recv;
              if (batches) batches.push([po.recv, i]);
            } else still.push(po);
          }
          open = still;
        }
        // 2. perishables past shelf life are written off
        if (batches) {
          let w = 0;
          while (batches.length && i - batches[0][1] >= p.shelf) w += batches.shift()[0];
          if (w > 0) {
            stock -= w;
            waste[i] = w;
          }
        }
        // 3. demand
        lw = 0.97 * lw + 0.012 * normal(r);
        const wx = weather[hi];
        let m = base * Math.exp(growth * i + lw) * wdp[dowOf(d)] * festivalLift(d, p.category) * weatherEffect(p.weather, wx.tmax[i], wx.rain[i]);
        if (promo[i]) m *= promoLift;
        const shock = Math.exp(sigma * normal(r) - (sigma * sigma) / 2);
        const dem = m * shock > 30 ? Math.max(0, Math.round(m * shock)) : poisson(r, m * shock);
        const sold = Math.min(stock, dem);
        stock -= sold;
        if (batches) {
          let left = sold;
          while (left > 0 && batches.length) {
            const take = Math.min(left, batches[0][0]);
            batches[0][0] -= take;
            left -= take;
            if (batches[0][0] <= 0) batches.shift();
          }
        }
        demand[i] = dem;
        sales[i] = sold;
        onhand[i] = stock;

        // 4. legacy replenishment: trailing-28-day mean × nominal lead time + a flat 2 days of safety,
        //    the same for every supplier, and orders of ~2.2 lead times (at least 9 days).
        ringSum += dem - ring[i % 28];
        ring[i % 28] = dem;
        const mu = ringSum / 28;
        const pipe = open.reduce((a, b) => a + b.qty, 0);
        const rop = mu * (sup.lead + 2);
        const fwd = FORWARD_BUY.has(d) && !p.perishable && rngFor('fwd', s, d)() < 0.25;
        if ((stock + pipe <= rop && open.length < 2) || fwd) {
          const qty = Math.max(1, Math.round(mu * (fwd ? between(r, 90, 140) : Math.max(9, 2.2 * sup.lead))));
          let lead = Math.max(1, Math.round(sup.lead + sup.sd * normal(r)));
          if (r() > sup.otif) lead += Math.floor(between(r, 2, 7));
          for (const inc of incidents) if (inc.sup === sup.id && d >= inc.from && d <= inc.to) lead += inc.extra;
          const arrIdx = i + lead;
          if (arrIdx < D && wx.rain[arrIdx] > 45) lead += 1;
          const shortShip = r() < (1 - sup.otif) * 0.5;
          const recv = shortShip ? Math.round(qty * between(r, 0.75, 0.95)) : qty;
          const po = { id: `PO-${poSeq++}`, s, sup: sup.id, order: d, qty, eta: d + Math.round(sup.lead), arrive: d + lead, recv };
          pos.push(po);
          open.push(po);
        }
        transit[i] = open.reduce((a, b) => a + b.qty, 0);
      }

      series.push({ s, pi, hi, p, h, sup, base, demand, sales, onhand, transit, waste, promo, open, batches });
    }
  }
  return { today, T0, D, weather, series, pos, incidents, suppliers: SUPPLIERS };
}
