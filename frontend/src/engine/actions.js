// The action queue: concrete, priced decisions ranked by net value.

import { expeditePremium } from './stress.js';
import { inr } from './format.js';

export const KINDS = {
  expedite: { label: 'Expedite PO', tone: 'var(--orange)' },
  emergency: { label: 'Order now', tone: 'var(--red)' },
  transfer: { label: 'Transfer stock', tone: 'var(--blue)' },
  markdown: { label: 'Clear before expiry', tone: 'var(--purple)' },
  reorder: { label: 'Place PO', tone: 'var(--yellow)' },
  defer: { label: 'Defer PO', tone: 'var(--green)' },
};

export function buildActions(states, transfers, sst, today) {
  const out = [];
  const transferTo = new Set(transfers.map((t) => t.to.s));
  for (const st of states) {
    const p = st.p;
    const margin = p.price - p.cost;
    const sup = st.ser.sup;
    if (st.status === 'out' || st.status === 'critical') {
      const first = st.arrivals[0];
      const runway = st.runway ?? 0;
      if (first && first.day - today > runway) {
        const wait = first.day - today;
        const cut = Math.max(1, Math.ceil(wait * 0.4));
        const gapDays = Math.min(cut, wait - runway);
        const saved = Math.max(0, gapDays) * st.daily * margin;
        const cost = expeditePremium(p, first.po.qty);
        out.push({
          kind: 'expedite',
          st,
          urgency: 3,
          title: `Expedite ${first.po.id} · ${p.name} → ${st.h.short}`,
          detail: `Stock runs out in ${runway.toFixed(1)} d but ${first.po.id} (${first.po.qty.toLocaleString('en-IN')} u from ${sup.name}) is expected in ${wait} d${first.late ? ', already late' : ''}. Pulling it in by ${cut} d saves about ${Math.round(gapDays * st.daily)} lost sales.`,
          value: saved,
          cost,
        });
      } else if (!first) {
        // No PO open: ordering today at normal lead time is the baseline decision.
        const qty = Math.max(st.q, Math.ceil(st.rop + st.q - st.position));
        const H = 30;
        const runwayD = Math.max(0, runway);
        const lead = Math.round(st.L);
        const express = Math.max(1, Math.round(st.L * 0.6));
        const lostIfWait = Math.max(0, H - runwayD) * st.daily;
        const lostIfOrder = Math.max(0, lead - runwayD) * st.daily;
        const lostIfExpress = Math.max(0, express - runwayD) * st.daily;
        const premium = expeditePremium(p, qty);
        const expressGain = (lostIfOrder - lostIfExpress) * margin - premium;
        out.push({
          kind: 'emergency',
          st,
          urgency: 3,
          title: `Order now · ${qty.toLocaleString('en-IN')} × ${p.name} → ${st.h.short}`,
          detail:
            `No purchase order is open and stock lasts ${runwayD.toFixed(1)} d; ${sup.name} needs ~${st.L.toFixed(1)} d.` +
            (expressGain > 0
              ? ` Paying for express (~${express} d, ${inr(premium)}) recovers a further ${inr(expressGain)} of margin.`
              : ' Express freight would cost more than the margin it recovers; use the normal lane.') +
            (transferTo.has(st.s) ? ' A lateral transfer is also queued.' : ''),
          value: (lostIfWait - lostIfOrder) * margin + Math.max(0, expressGain),
          cost: 0,
        });
      }
    } else if (st.status === 'expiry') {
      const atRisk = Math.max(0, st.onHand - st.daily * p.shelf * 0.7);
      if (atRisk >= 1)
        out.push({
          kind: 'markdown',
          st,
          urgency: 2,
          title: `Clear ${Math.round(atRisk)} × ${p.name} at ${st.h.short}`,
          detail: `${st.cover.toFixed(1)} days of cover against a ${p.shelf}-day shelf life. Promote or transfer before write-off.`,
          value: atRisk * p.cost * 0.6,
          cost: atRisk * p.price * 0.1,
        });
    } else if (st.status === 'excess') {
      const notDue = st.arrivals.filter((a) => a.day - today > 2);
      for (const a of notDue)
        out.push({
          kind: 'defer',
          st,
          urgency: 1,
          title: `Defer ${a.po.id} · ${p.name} → ${st.h.short}`,
          detail: `${st.cover.toFixed(0)} days of cover already on hand. Pushing this PO back 30 days keeps ${inr(a.po.qty * p.cost)} of working capital free.`,
          value: a.po.qty * p.cost * p.holdRate * (30 / 365),
          cost: 0,
          capital: a.po.qty * p.cost,
        });
    } else if (st.status === 'reorder' && !st.arrivals.length) {
      out.push({
        kind: 'reorder',
        st,
        urgency: 1,
        title: `Place PO · ${st.q.toLocaleString('en-IN')} × ${p.name} → ${st.h.short}`,
        detail: `Stock position ${Math.round(st.position)} is at or below the reorder point ${Math.round(st.rop)} (95% service, ${st.L.toFixed(1)} d lead). Economic order quantity ${st.q}.`,
        value: st.marginAtRisk + st.daily * margin * 0.5,
        cost: 0,
      });
    }
  }
  for (const t of transfers)
    out.push({
      kind: 'transfer',
      st: t.to,
      t,
      urgency: 2,
      title: `Move ${t.qty.toLocaleString('en-IN')} × ${t.p.name} · ${t.from.h.short} → ${t.to.h.short}`,
      detail: `${Math.round(t.km)} km by road, ~${t.days} d. ${t.from.h.short} holds ${t.from.cover.toFixed(0)} d of cover; ${t.to.h.short} runs dry in ${(t.to.runway ?? 0).toFixed(1)} d.`,
      value: t.value,
      cost: t.cost,
    });
  for (const a of out) a.net = a.value - a.cost;
  // keep only actions that pay for themselves
  return out.filter((a) => a.net > 0).sort((a, b) => b.urgency - a.urgency || b.net - a.net);
}
