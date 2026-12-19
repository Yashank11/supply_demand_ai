// Derived reading for the front page: learned festival lifts, weather alerts, headline.

import { CATEGORIES, HUBS, PRODUCTS, SUBCATS } from './catalog.js';
import { FEST_KEYS, FEST_TYPES, nextFestivals } from './time.js';
import { inr } from './format.js';

const FI = Object.fromEntries(FEST_KEYS.map((k, i) => [k, i]));

/** Festival-day lift learned by the pooled model, averaged over the sub-categories of a category. */
export function learnedLift(betas, category, type) {
  const subs = [...new Set(PRODUCTS.filter((p) => p.category === category).map((p) => p.sub))];
  let s = 0;
  for (const sub of subs) {
    const b = betas[sub];
    s += 1 + b[11 + FI[type]] / Math.max(0.2, b[0] + 0.05);
  }
  return s / subs.length;
}

export function festivalDesk(base, today, n = 4) {
  return nextFestivals(today, n).map((f) => ({
    ...f,
    inDays: f.day - today,
    lifts: CATEGORIES.map((c) => ({ c, learned: learnedLift(base.live, c, f.type), truth: FEST_TYPES[f.type].lift[c] })),
  }));
}

/** Weather effects in the next 16 days, expressed with the model's own coefficients. */
export function weatherAlerts(base, fc, weather) {
  if (!weather) return [];
  const out = [];
  const today = fc.world.today;
  const bev = base.live.Beverages;
  const flu = base.live['Cold & Flu'];
  for (const h of HUBS) {
    const w = weather[h.id];
    if (!w) continue;
    w.days.forEach((day, j) => {
      const k = day - today;
      if (k < 0 || k > 15) return;
      const t = w.tmax[j];
      const r = w.rain[j] ?? 0;
      if (r >= 45) {
        const inbound = fc.world.series.filter((s) => s.h.id === h.id).flatMap((s) => s.open.filter((po) => Math.abs(po.eta - day) <= 1));
        out.push({ kind: 'rain', h, day, k, value: r, text: `${Math.round(r)} mm rain at ${h.short}`, impact: `${inbound.length} inbound PO${inbound.length === 1 ? '' : 's'} due ±1 day may slip; electronics footfall dips.` });
      }
      if (t >= 37) {
        const lift = (bev[22] * ((t - 32) / 10)) / Math.max(0.2, bev[0]);
        out.push({ kind: 'heat', h, day, k, value: t, text: `${t.toFixed(0)}°C at ${h.short}`, impact: `Beverages, dairy and fans ≈ +${Math.round(lift * 100)}% vs a mild day.` });
      }
      if (t <= 21) {
        const lift = (flu[23] * ((25 - t) / 10)) / Math.max(0.2, flu[0]);
        out.push({ kind: 'cold', h, day, k, value: t, text: `${t.toFixed(0)}°C max at ${h.short}`, impact: `Cold & flu remedies ≈ +${Math.round(lift * 100)}%.` });
      }
    });
  }
  // keep the strongest alert per hub and kind
  const best = new Map();
  for (const a of out) {
    const key = `${a.h.id}-${a.kind}`;
    const cur = best.get(key);
    const stronger = a.kind === 'cold' ? !cur || a.value < cur.value : !cur || a.value > cur.value;
    if (stronger) best.set(key, a);
  }
  return [...best.values()].sort((a, b) => a.k - b.k);
}

export function headline(states, sst, today) {
  const crit = states.filter((s) => s.status === 'out' || s.status === 'critical').sort((a, b) => b.revAtRisk - a.revAtRisk);
  const worstSup = Object.values(sst).sort((a, b) => b.risk - a.risk)[0];
  if (!crit.length)
    return { head: 'Every hub has cover until its next delivery', stand: `The riskiest supplier is ${worstSup.sup.name} at ${worstSup.risk.toFixed(0)}/100.`, st: null };
  const top = crit[0];
  const head =
    top.status === 'out'
      ? `${top.h.short} is out of ${top.p.name}`
      : `${top.h.short} runs out of ${top.p.name} in ${Math.max(0, top.runway ?? 0).toFixed(0)} days`;
  const sum = crit.reduce((a, s) => a + s.revAtRisk, 0);
  const stand = `${crit.length} SKU-hub pair${crit.length === 1 ? '' : 's'} will run dry before resupply, putting ${inr(sum)} of sales at risk. ${top.arrivals.length ? `Its next PO is expected in ${Math.max(0, top.arrivals[0].day - today)} days.` : 'No purchase order is open for it.'} ${worstSup.sup.name} is the riskiest supplier (${worstSup.risk.toFixed(0)}/100, OTIF ${(worstSup.otif * 100).toFixed(0)}%).`;
  return { head, stand, st: top };
}

export const SUBCAT_COUNT = SUBCATS.length;
