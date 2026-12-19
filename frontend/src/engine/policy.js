// Policy replay: re-run the last 364 days of real demand under a replenishment rule,
// with the same sequence of supplier lead times for every rule (common random numbers),
// and count what each rule would have cost: holding, ordering, lost margin and waste.

import { ORDER_COST } from './catalog.js';
import { invPhi } from './stats.js';
import { rngFor } from './rng.js';
import { eoq, sigmaOver } from './inventory.js';

export const SERVICE_GRID = [0.7, 0.75, 0.8, 0.85, 0.9, 0.93, 0.95, 0.97, 0.98, 0.99, 0.995];
export const REPLAY_DAYS = 364;

function leadSequence(ser, st) {
  const r = rngFor('replay-leads', ser.s);
  const L = st.leads.length ? st.leads : [Math.round(ser.sup.lead)];
  return Array.from({ length: 300 }, () => L[Math.floor(r() * L.length)]);
}

/**
 * policy: { kind: 'legacy' } or { kind: 'scout', service }
 * shape: in-sample + future demand shape for the series (Float32Array over all day indices).
 */
export function replay(world, ser, st, cal, shape, policy, days = REPLAY_DAYS, leads = leadSequence(ser, st)) {
  const { D } = world;
  const p = ser.p;
  const d = ser.demand;
  const start = D - days;
  let stock = ser.onhand[start - 1] + ser.transit[start - 1];
  let batches = p.perishable ? [[stock, start]] : null;
  let open = [];
  let orders = 0;
  let lost = 0;
  let held = 0;
  let waste = 0;
  let dem = 0;
  let sumD = 0;
  let sumS = 0;
  for (let i = start - 28; i < start; i++) {
    sumD += d[i];
    sumS += shape[i];
  }
  const z = policy.kind === 'scout' ? invPhi(policy.service) : 0;
  const R = Math.ceil(Math.max(1, st.meanLead)) + 1;
  const fwin = new Float64Array(R);
  const trace = policy.trace ? { stock: new Float32Array(days), orders: [] } : null;

  for (let i = start; i < D; i++) {
    if (open.length) {
      const still = [];
      for (const o of open) {
        if (o.arr <= i) {
          stock += o.qty;
          if (batches) batches.push([o.qty, i]);
        } else still.push(o);
      }
      open = still;
    }
    if (batches) {
      while (batches.length && i - batches[0][1] >= p.shelf) {
        const w = batches.shift()[0];
        waste += w;
        stock -= w;
      }
    }
    const x = d[i];
    dem += x;
    const sold = Math.min(stock, x);
    lost += x - sold;
    stock -= sold;
    if (batches) {
      let left = sold;
      while (left > 0 && batches.length) {
        const t = Math.min(left, batches[0][0]);
        batches[0][0] -= t;
        left -= t;
        if (batches[0][0] <= 0) batches.shift();
      }
    }
    held += stock;
    if (trace) trace.stock[i - start] = stock;
    // update the trailing window with today's (now known) demand
    sumD += x - d[i - 28];
    sumS += shape[i] - shape[i - 28];
    const pipe = open.reduce((a, o) => a + o.qty, 0);
    const position = stock + pipe;
    let rop;
    let qty;
    let maxOpen;
    if (policy.kind === 'legacy') {
      const mu = sumD / 28;
      rop = mu * (ser.sup.lead + 2);
      qty = Math.round(mu * Math.max(9, 2.2 * ser.sup.lead));
      maxOpen = 2;
    } else {
      const level = sumS > 0 ? sumD / sumS : 0;
      for (let k = 0; k < R; k++) fwin[k] = level * shape[i + 1 + k];
      const { mu, sigma, fbar } = sigmaOver(fwin, R, cal, st.sdLead);
      rop = mu + z * sigma;
      qty = eoq(fbar, p);
      maxOpen = 3;
    }
    if (position <= rop && open.length < maxOpen && qty > 0) {
      const lead = leads[orders % leads.length];
      open.push({ arr: i + lead, qty });
      if (trace) trace.orders.push({ day: i - start, qty, lead });
      orders++;
    }
  }
  const holding = held * p.cost * (p.holdRate / 365);
  const ordering = orders * ORDER_COST;
  const lostMargin = lost * (p.price - p.cost);
  const wasteCost = waste * p.cost;
  return {
    holding,
    ordering,
    lostMargin,
    wasteCost,
    total: holding + ordering + lostMargin + wasteCost,
    fill: 1 - lost / Math.max(1, dem),
    avgStock: held / days,
    avgStockValue: (held / days) * p.cost,
    orders,
    lost,
    waste,
    demand: dem,
    trace,
  };
}

/** Legacy vs every service level for one series; picks the cheapest. */
export function sweep(world, ser, st, cal, shape) {
  const leads = leadSequence(ser, st);
  const legacy = replay(world, ser, st, cal, shape, { kind: 'legacy' }, REPLAY_DAYS, leads);
  const grid = SERVICE_GRID.map((service) => ({ service, ...replay(world, ser, st, cal, shape, { kind: 'scout', service }, REPLAY_DAYS, leads) }));
  const best = grid.reduce((a, b) => (b.total < a.total ? b : a));
  // critical-fractile service level, for comparison with the replay optimum
  const p = ser.p;
  const under = p.price - p.cost;
  const over = p.cost * p.holdRate * (Math.max(1, st.meanLead) / 365) + (p.perishable ? p.cost * 0.15 : 0);
  return { legacy, grid, best, fractile: under / (under + over), leads };
}

export function networkSweep(world, sst, calib, shapes) {
  const rows = world.series.map((ser) => {
    const r = sweep(world, ser, sst[ser.sup.id], calib[ser.p.category], shapes[ser.s]);
    return { s: ser.s, ser, legacy: r.legacy, best: r.best, at95: r.grid.find((g) => g.service === 0.95) };
  });
  const agg = (k) => {
    const o = { holding: 0, ordering: 0, lostMargin: 0, wasteCost: 0, total: 0, demand: 0, lost: 0, stockValue: 0, waste: 0 };
    for (const r of rows) {
      const x = r[k];
      o.holding += x.holding;
      o.ordering += x.ordering;
      o.lostMargin += x.lostMargin;
      o.wasteCost += x.wasteCost;
      o.total += x.total;
      o.demand += x.demand;
      o.lost += x.lost;
      o.stockValue += x.avgStockValue;
      o.waste += x.waste;
    }
    o.fill = 1 - o.lost / Math.max(1, o.demand);
    return o;
  };
  return { rows, legacy: agg('legacy'), best: agg('best'), at95: agg('at95') };
}
