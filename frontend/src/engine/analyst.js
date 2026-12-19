// "Ask SCOUT": a local analyst that answers from the live twin. No API key, no network.

import { HUBS, PRODUCTS, SUPPLIERS } from './catalog.js';
import { STATUS } from './inventory.js';
import { runStress } from './stress.js';
import { festivalDesk, weatherAlerts } from './insights.js';
import { networkSweep } from './policy.js';
import { days, dayLabel, inr, num, pct } from './format.js';

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ');

export function findProduct(q) {
  const t = norm(q);
  let best = null;
  let score = 0;
  for (const p of PRODUCTS) {
    const words = norm(p.name).split(' ').filter((w) => w.length >= 4);
    let s = 0;
    for (const w of words) if (t.includes(w)) s += w.length;
    if (t.includes(p.id.toLowerCase())) s += 50;
    if (s > score) {
      score = s;
      best = p;
    }
  }
  return score >= 4 ? best : null;
}
export function findHub(q) {
  const t = ` ${norm(q)} `;
  return HUBS.find((h) => t.includes(` ${h.short.toLowerCase().split(' ')[0]} `) || t.includes(` ${h.code.toLowerCase()} `) || (h.code === 'DEL' && /\b(delhi|ncr)\b/.test(t)) || (h.code === 'BLR' && /\bbangalore\b/.test(t))) || null;
}
export function findSupplier(q) {
  const t = norm(q);
  return SUPPLIERS.find((s) => t.includes(s.name.toLowerCase().split(' ')[0]) || t.includes(s.city.toLowerCase())) || null;
}

const line = (st, today) => {
  const next = st.arrivals[0];
  const po = next ? `next PO ${next.late ? '(late) ' : ''}in ${Math.max(0, next.day - today)} d` : 'no PO open';
  return `**${st.p.name} · ${st.h.short}**: ${STATUS[st.status].label.toLowerCase()}, ${num(st.onHand)} on hand, runway ${st.runway == null ? '60+ d' : days(st.runway)}, ${po}, ${inr(st.revAtRisk)} at risk`;
};

export const SUGGESTIONS = [
  'What runs out first?',
  'What if Coromandel slips 10 days?',
  'Where should I move stock?',
  'Forecast Nova 5G Phone in Delhi',
  'Which supplier is worst?',
  'How much excess stock do we hold?',
  'What will Christmas do?',
  'Is the forecast accurate?',
  'How much would a better policy save?',
  'Any weather risks?',
];

export function answer(q, ctx) {
  const { base, fc, states, kpis, transfers, actions, weather, today } = ctx;
  const t = norm(q);
  const p = findProduct(q);
  const h = findHub(q);
  const sup = findSupplier(q);
  const n = +(t.match(/(\d+)\s*(d|day|days)\b/)?.[1] ?? t.match(/\b(\d{1,2})\b/)?.[1] ?? 7);

  if (/\b(help|what can you)\b/.test(t) || !t.trim())
    return { text: `I read the live twin: ${states.length} SKU-hub pairs, ${Object.keys(base.sst).length} suppliers, the forecast, stock and purchase orders. Try asking about stock-outs, a supplier delay ("what if Kaveri slips 8 days"), transfers, a forecast ("forecast basmati in Pune"), festivals, excess stock, policy savings, weather or accuracy.` };

  if (/what if|slip|delay/.test(t) && (sup || /\ball suppliers?\b|\bport\b/.test(t))) {
    const id = sup ? sup.id : /\bport\b/.test(t) ? 'PORT' : 'ALL';
    const r = runStress(states, fc, { sup: id, supDays: n });
    const extra = r.tot.shockRev - r.tot.baseRev;
    const top = r.rows.filter((x) => x.extraRev > 0).slice(0, 4);
    return {
      text: `If ${sup ? sup.name : id === 'PORT' ? 'the port-dependent suppliers' : 'every supplier'} slips **${n} days**, the next 30 days lose **${inr(extra)}** more in sales (${inr(r.tot.baseRev)} → ${inr(r.tot.shockRev)}), and pairs with stock-outs go from ${r.tot.baseOut} to ${r.tot.shockOut}.\n\n${top.map((x) => `- ${x.st.p.name} · ${x.st.h.short}: +${inr(x.extraRev)}`).join('\n') || '- Current stock absorbs it.'}\n\nOpen **Stress test** to add expediting or pre-build and see what comes back.`,
      view: 'stress',
    };
  }

  if (/forecast|demand|expect|sell/.test(t) && p) {
    const hub = h || HUBS[0];
    const st = states.find((x) => x.p.id === p.id && x.h.id === hub.id);
    const f = fc.f[st.s];
    let w1 = 0;
    let w4 = 0;
    for (let k = 0; k < 28; k++) {
      if (k < 7) w1 += f[k];
      w4 += f[k];
    }
    const peak = Math.max(...Array.from(f).slice(0, 28));
    return {
      text: `**${p.name} at ${hub.short}**: about **${num(w1)} units** next week and **${num(w4)}** over 28 days (level ${num(fc.levels[st.s], 1)}/day). Peak day ${dayLabel(today + Array.from(f).indexOf(peak))} at ${num(peak)}.\n\nStock: ${num(st.onHand)} on hand + ${num(st.inTransit)} inbound, cover ${days(st.cover)}, status **${STATUS[st.status].label.toLowerCase()}**.${h ? '' : ' (No hub named, so I used Mumbai.)'}`,
      s: st.s,
      view: 'forecast',
    };
  }

  if (/run(s)? (out|dry)|stock ?out|critical|shortage|at risk|first/.test(t)) {
    const list = states.filter((x) => (x.status === 'out' || x.status === 'critical') && (!h || x.h.id === h.id) && (!p || x.p.id === p.id)).sort((a, b) => (a.runway ?? 99) - (b.runway ?? 99));
    if (!list.length) return { text: `Nothing ${h ? `at ${h.short} ` : ''}is projected to run dry before its next delivery.` };
    return {
      text: `${list.length} pair${list.length === 1 ? '' : 's'} ${h ? `at ${h.short} ` : ''}will run dry before resupply, ${inr(list.reduce((a, x) => a + x.revAtRisk, 0))} of sales at risk. Soonest first:\n\n${list.slice(0, 6).map((x) => `- ${line(x, today)}`).join('\n')}`,
      s: list[0].s,
      view: 'runway',
    };
  }

  if (/transfer|move|rebalanc|lateral/.test(t)) {
    const list = transfers.filter((x) => (!p || x.p.id === p.id) && (!h || x.to.h.id === h.id || x.from.h.id === h.id));
    if (!list.length) return { text: 'No transfer pays for its freight right now.' };
    return {
      text: `${list.length} transfer${list.length === 1 ? '' : 's'} worth **${inr(list.reduce((a, x) => a + x.net, 0))}** net:\n\n${list.slice(0, 6).map((x) => `- ${num(x.qty)} × ${x.p.name}: ${x.from.h.short} → ${x.to.h.short}, ${num(x.km)} km, ${x.days} d, net ${inr(x.net)}`).join('\n')}`,
      view: 'transfers',
    };
  }

  if (/supplier|vendor|otif|late|worst|reliab/.test(t)) {
    if (sup) {
      const s = base.sst[sup.id];
      return {
        text: `**${sup.name}** (${sup.city}): risk **${s.risk.toFixed(0)}/100**. Measured OTIF ${pct(s.otif, 0)} against a contract of ${pct(sup.otif, 0)}; lead time ${s.meanLead.toFixed(1)} ± ${s.sdLead.toFixed(1)} days (P90 ${s.p90Lead.toFixed(0)}) vs ${sup.lead} promised. ${s.open.length} POs in flight, ${s.lateOpen.length} late. Serves ${s.seriesCount} pairs, ${inr(s.rev90)} of sales in 90 days.`,
        view: 'suppliers',
      };
    }
    const r = Object.values(base.sst).sort((a, b) => b.risk - a.risk);
    return { text: `Riskiest suppliers, from purchase-order history:\n\n${r.slice(0, 5).map((s) => `- **${s.sup.name}**: ${s.risk.toFixed(0)}/100 · OTIF ${pct(s.otif, 0)} (contract ${pct(s.sup.otif, 0)}) · ${s.lateOpen.length} late POs`).join('\n')}`, view: 'suppliers' };
  }

  if (/excess|overstock|capital|idle|too much/.test(t)) {
    const list = states.filter((x) => x.status === 'excess' || x.status === 'expiry').sort((a, b) => b.excessUnits * b.p.cost - a.excessUnits * a.p.cost);
    return {
      text: `**${inr(kpis.excessValue)}** of stock sits beyond what the forecast needs over each resupply window plus three weeks (${list.length} pairs flagged). Biggest:\n\n${list.slice(0, 5).map((x) => `- ${x.p.name} · ${x.h.short}: ${num(x.excessUnits)} surplus units (${inr(x.excessUnits * x.p.cost)}), ${x.cover.toFixed(0)} d of cover`).join('\n')}\n\nSome of it can feed the ${transfers.length} transfers proposed.`,
      view: 'runway',
    };
  }

  if (/festival|diwali|christmas|xmas|new year|holi|eid|republic|sankranti|pongal/.test(t)) {
    const fd = festivalDesk(base, today, 5);
    return {
      text: `Coming up, with lifts the model learned from two years of sales:\n\n${fd.map((f) => `- **${f.name}** · ${dayLabel(f.day)} (in ${f.inDays} d): ${f.lifts.map((l) => `${l.c.replace('Pharmaceuticals', 'Pharma')} ×${l.learned.toFixed(2)}`).join(', ')}`).join('\n')}`,
      view: 'forecast',
    };
  }

  if (/policy|service level|safety stock|reorder|save|saving|cheaper/.test(t)) {
    const ns = networkSweep(fc.world, base.sst, base.calib, fc.shapes);
    return {
      text: `Replaying the last 364 days of demand: the current rule costs **${inr(ns.legacy.total)}/yr** (fill ${pct(ns.legacy.fill, 2)}); SCOUT’s forecast-driven reorder points with a cost-optimal service level per pair cost **${inr(ns.best.total)}/yr** (fill ${pct(ns.best.fill, 2)}). That is **${inr(ns.legacy.total - ns.best.total)}** a year, mostly lost margin (${inr(ns.legacy.lostMargin)} → ${inr(ns.best.lostMargin)}) and ordering cost.`,
      view: 'policy',
    };
  }

  if (/weather|rain|heat|monsoon|cold|temperature/.test(t)) {
    const a = weatherAlerts(base, fc, weather?.data);
    if (!weather?.data) return { text: 'Live weather is not loaded, so forecasts use climatology for now.' };
    if (!a.length) return { text: 'No heavy rain, heat or cold spells in the next 16 days that move demand.' };
    return { text: `Weather in the next 16 days that changes demand:\n\n${a.slice(0, 6).map((x) => `- **${x.text}** on ${dayLabel(x.day)}: ${x.impact}`).join('\n')}` };
  }

  if (/accura|wape|error|leak|benchmark|model|trust/.test(t)) {
    return {
      text: `On six held-out 28-day windows the global ridge scores **WAPE ${pct(base.heldOut.wape, 1)}**, and its P10–P90 band holds **${pct(base.heldOut.coverage, 0)}** of actuals (target 80%). The old app’s 0.95% came from feeding XGBoost same-day sales and revenue, which leak the target. The **Model desk** shows the leak next to the honest number.`,
      view: 'bench',
    };
  }

  if (h) {
    const list = states.filter((x) => x.h.id === h.id);
    const c = (k) => list.filter((x) => x.status === k).length;
    return {
      text: `**${h.name}**: ${c('out') + c('critical')} critical, ${c('reorder')} reorder due, ${c('excess') + c('expiry')} excess/expiry, ${c('healthy')} healthy. Sales at risk ${inr(list.reduce((a, x) => a + x.revAtRisk, 0))}; stock and pipeline ${inr(list.reduce((a, x) => a + x.capital, 0))}.`,
    };
  }

  if (p) {
    const list = states.filter((x) => x.p.id === p.id).sort((a, b) => b.pOut - a.pOut);
    return { text: `**${p.name}** across hubs, riskiest first:\n\n${list.slice(0, 5).map((x) => `- ${line(x, today)}`).join('\n')}`, s: list[0].s };
  }

  return {
    text: `Network health **${pct(kpis.health, 0)}**, fill rate ${pct(kpis.fill28, 1)} over 28 days, ${kpis.counts.out + kpis.counts.critical} pairs critical, ${inr(kpis.atRisk)} of sales at risk, ${actions.length} priced actions queued. Ask me about stock-outs, a supplier delay, transfers, a forecast, festivals, excess, policy or weather.`,
  };
}
