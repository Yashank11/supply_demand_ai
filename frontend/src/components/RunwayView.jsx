import { useMemo, useState } from 'react';
import { Halftone, Plot, areaPath, linePath, stepPath } from './charts.jsx';
import { Chip, Seg, SeriesPicker, Sheet, Stat, Tag } from './ui.jsx';
import { CATEGORIES, HUBS, PRODUCTS } from '../engine/catalog.js';
import { STATUS, STATUS_ORDER, monteCarlo } from '../engine/inventory.js';
import { dayLabel, days, inr, num, pct, shortDate } from '../engine/format.js';

function cellColor(st, metric) {
  if (metric === 'status') return STATUS[st.status].color;
  if (metric === 'cover') {
    const c = Math.min(60, st.cover);
    if (c < st.L) return 'var(--red)';
    const t = c / 60;
    return `color-mix(in oklab, var(--blue) ${Math.round(15 + t * 85)}%, var(--card))`;
  }
  return `color-mix(in oklab, var(--pink) ${Math.round(st.pOut * 100)}%, var(--card))`;
}

export default function RunwayView({ ctx }) {
  const { base, fc, states, sel, setSel, selS, open, today } = ctx;
  const [cat, setCat] = useState('ALL');
  const [metric, setMetric] = useState('status');
  const [orderNow, setOrderNow] = useState(false);
  const st = states[selS];
  const sst = base.sst[st.ser.sup.id];
  const cal = base.calib[st.p.category];
  const mc = useMemo(() => monteCarlo(fc.world, st, sst, cal, fc.f[selS], { orderNow: orderNow ? st.q : 0 }), [fc, st, sst, cal, selS, orderNow]);
  const mc0 = useMemo(() => (orderNow ? monteCarlo(fc.world, st, sst, cal, fc.f[selS]) : null), [fc, st, sst, cal, selS, orderNow]);
  const prods = PRODUCTS.filter((p) => cat === 'ALL' || p.category === cat);
  const worst = useMemo(() => [...states].filter((s) => s.status === 'out' || s.status === 'critical' || s.status === 'reorder').sort((a, b) => b.pOut - a.pOut || b.revAtRisk - a.revAtRisk).slice(0, 12), [states]);

  const H = mc.H;
  const xs = Array.from({ length: H }, (_, k) => k);
  let ymax = Math.max(st.rop * 1.15, 1);
  for (let k = 0; k < H; k++) ymax = Math.max(ymax, mc.p90[k]);
  const arrivals = st.arrivals.map((a) => ({ ...a, k: a.day - today })).filter((a) => a.k < H);
  const xTicks = [0, 7, 14, 21, 28, 35, 42].filter((k) => k < H).map((k) => ({ v: k, label: k === 0 ? 'today' : shortDate(today + k) }));
  const p7 = mc.cum[Math.min(6, H - 1)];
  const pR = mc.cum[Math.min(st.R - 1, H - 1)];

  return (
    <div className="grid gap-6 grid-cols-[minmax(0,1fr)]">
      <Sheet
        kicker="Runway matrix · 35 SKUs × 10 hubs"
        title="How long each shelf lasts"
        right={
          <>
            <Seg value={metric} onChange={setMetric} options={[{ v: 'status', l: 'Status' }, { v: 'cover', l: 'Days of cover' }, { v: 'risk', l: 'P(run out)' }]} />
            <select className="field" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
              <option value="ALL">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </>
        }
      >
        <div className="scroll-x">
          <table className="border-separate" style={{ borderSpacing: 3 }}>
            <thead>
              <tr>
                <th />
                {HUBS.map((h) => (
                  <th key={h.id} className="kicker !text-[9.5px] font-normal px-0.5 text-center" title={h.name}>
                    {h.code}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {prods.map((p) => (
                <tr key={p.id}>
                  <td className="pr-2 text-[12.5px] whitespace-nowrap max-w-[14rem] truncate" title={p.name}>
                    {p.name}
                  </td>
                  {HUBS.map((h, hi) => {
                    const x = states[p.i * HUBS.length + hi];
                    const isSel = x.s === selS;
                    return (
                      <td key={h.id} className="p-0">
                        <button
                          type="button"
                          className="cell block w-[38px] h-[22px] text-[9.5px] font-mono tnum relative"
                          style={{ background: cellColor(x, metric), color: '#1d1b26', outline: isSel ? '2.5px solid var(--ink)' : undefined, outlineOffset: 1 }}
                          title={`${p.name} · ${h.short}\n${STATUS[x.status].label}\ncover ${x.cover.toFixed(1)} d · P(out) ${(x.pOut * 100).toFixed(0)}%`}
                          onClick={() => setSel({ p: p.id, h: h.id })}
                        >
                          {metric === 'cover' ? Math.min(99, Math.round(x.cover)) : metric === 'risk' ? Math.round(x.pOut * 100) : ''}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {STATUS_ORDER.map((k) => (
            <Chip key={k} status={k} label={`${STATUS[k].label}`} />
          ))}
        </div>
      </Sheet>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="kicker">Runway · Monte Carlo of {mc.N} futures</div>
          <h2 className="riso-title-sm text-[28px] sm:text-[34px] leading-none mt-1">
            {st.p.name} · {st.h.short}
          </h2>
          <div className="mt-2 flex gap-2 flex-wrap items-center">
            <Chip status={st.status} label={STATUS[st.status].label} />
            <span className="text-ink-2 text-[13px]">
              supplier {st.ser.sup.name} · lead {st.L.toFixed(1)} ± {st.sdL.toFixed(1)} d (measured)
            </span>
          </div>
        </div>
        <SeriesPicker sel={sel} setSel={setSel} />
      </div>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Sheet
          kicker="On-hand stock, next 45 days"
          title="Where the shelf goes"
          right={
            <label className="flex items-center gap-2 text-[13px] cursor-pointer select-none">
              <input type="checkbox" checked={orderNow} onChange={(e) => setOrderNow(e.target.checked)} />
              What if we order {num(st.q)} today?
            </label>
          }
        >
          <Plot height={270} x={[0, H - 1]} y={[0, ymax * 1.05]} xTicks={xTicks} yLabel="units on hand" defs={<Halftone id="ht-blue" color="var(--blue)" size={5} r={1.2} />} label="Projected on-hand stock">
            {({ sx, sy, ih, pad }) => (
              <g>
                <path d={areaPath(xs, Array.from(mc.p10), Array.from(mc.p90), sx, sy)} fill="url(#ht-blue)" />
                {mc0 && <path d={linePath(xs.map((k) => [k, mc0.p50[k]]), sx, sy)} fill="none" stroke="var(--mute)" strokeWidth="1.4" strokeDasharray="4 3" />}
                <path d={linePath(xs.map((k) => [k, mc.p50[k]]), sx, sy)} fill="none" stroke="var(--blue-ink)" strokeWidth="2.4" />
                <line x1={sx(0)} x2={sx(H - 1)} y1={sy(st.rop)} y2={sy(st.rop)} stroke="var(--orange)" strokeDasharray="6 4" strokeWidth="1.4" />
                <text x={sx(H - 1)} y={sy(st.rop) - 4} textAnchor="end" fontSize="10" fontFamily="var(--font-mono)" fill="var(--orange)">
                  reorder point {num(st.rop)}
                </text>
                <line x1={sx(0)} x2={sx(H - 1)} y1={sy(st.ss)} y2={sy(st.ss)} stroke="var(--purple)" strokeDasharray="2 3" />
                <text x={sx(H - 1)} y={sy(st.ss) - 4} textAnchor="end" fontSize="10" fontFamily="var(--font-mono)" fill="var(--purple)">
                  safety stock {num(st.ss)}
                </text>
                {arrivals.map((a) => (
                  <g key={a.po.id}>
                    <line x1={sx(Math.max(0, a.k))} x2={sx(Math.max(0, a.k))} y1={pad.t} y2={pad.t + ih} stroke="var(--blue)" strokeWidth="1.2" />
                    <text x={sx(Math.max(0, a.k)) + 3} y={pad.t + 10} fontSize="10" fontFamily="var(--font-mono)" fill="var(--blue-ink)">
                      {a.po.id} +{num(a.po.qty)}
                      {a.late ? ' (late)' : ''}
                    </text>
                  </g>
                ))}
                {st.runway != null && st.runway < H && (
                  <g>
                    <circle cx={sx(st.runway)} cy={sy(0)} r="5" fill="var(--red)" stroke="var(--ink)" />
                    <text x={sx(st.runway)} y={sy(0) - 9} textAnchor="middle" fontSize="10" fontFamily="var(--font-mono)" fill="var(--red)">
                      P50 runs dry
                    </text>
                  </g>
                )}
              </g>
            )}
          </Plot>
          <div className="mt-1 flex flex-wrap gap-x-4 text-[12px] text-ink-2">
            <span><b className="text-blue-ink">━</b> median path</span>
            <span><span className="halftone-blue px-2">&nbsp;</span> 10th–90th percentile</span>
            {mc0 && <span><b className="text-mute">┅</b> without the new order</span>}
            <span>Paths share a level error, add daily noise, and sample each PO’s delay from the supplier’s record.</span>
          </div>
          <div className="mt-4">
            <div className="kicker mb-1">Chance of having run out by each day</div>
            <Plot height={110} x={[0, H - 1]} y={[0, 1]} xTicks={xTicks} yTickCount={2} yFmt={(v) => `${Math.round(v * 100)}%`} pad={{ b: 22, t: 6 }}>
              {({ sx, sy }) => (
                <g>
                  {mc0 && <path d={stepPath(xs.map((k) => [k, mc0.cum[k]]), sx, sy)} fill="none" stroke="var(--mute)" strokeDasharray="4 3" />}
                  <path d={`${stepPath(xs.map((k) => [k, mc.cum[k]]), sx, sy)}V${sy(0)}H${sx(0)}Z`} fill="var(--pink)" opacity="0.28" />
                  <path d={stepPath(xs.map((k) => [k, mc.cum[k]]), sx, sy)} fill="none" stroke="var(--pink-ink)" strokeWidth="2" />
                </g>
              )}
            </Plot>
          </div>
        </Sheet>
        <div className="grid gap-6 content-start">
          <Sheet kicker="Position" title="Today’s numbers" tone="pink">
            <div className="grid grid-cols-2 gap-4">
              <Stat label="On hand" value={num(st.onHand)} sub={`${days(st.cover)} of cover`} />
              <Stat label="In transit" value={num(st.inTransit)} sub={`${st.arrivals.length} open PO${st.arrivals.length === 1 ? '' : 's'}`} />
              <Stat label="Out by day 7" value={pct(p7, 0)} tone={p7 > 0.3 ? 'var(--red)' : undefined} sub={mc0 ? `was ${pct(mc0.cum[Math.min(6, H - 1)], 0)}` : 'Monte Carlo'} />
              <Stat label={`Out within ${st.R} d`} value={pct(pR, 0)} tone={pR > 0.5 ? 'var(--red)' : undefined} sub={`analytic ${pct(st.pOut, 0)}`} />
              <Stat label="Safety stock" value={num(st.ss)} sub="95% cycle service" />
              <Stat label="Reorder point" value={num(st.rop)} sub={`EOQ ${num(st.q)}`} />
              <Stat label="Expected lost sales" value={inr(mc.lostRevenue)} sub={`next ${H} d${mc0 ? `, was ${inr(mc0.lostRevenue)}` : ''}`} tone="var(--pink-ink)" />
              <Stat label="Capital tied up" value={inr(st.capital)} sub={`unit cost ${inr(st.p.cost)}`} />
            </div>
          </Sheet>
          <Sheet kicker="Inbound" title="Open purchase orders">
            {st.arrivals.length === 0 ? (
              <div className="text-sm text-ink-2">No purchase orders are open. The old rule waits for stock to fall to {`28-day mean × (lead + 2 days)`}.</div>
            ) : (
              <div className="scroll-x">
                <table className="press-table">
                  <thead>
                    <tr>
                      <th>PO</th>
                      <th className="r">Qty</th>
                      <th>Promised</th>
                      <th>Expected</th>
                    </tr>
                  </thead>
                  <tbody>
                    {st.arrivals.map((a) => (
                      <tr key={a.po.id}>
                        <td className="font-mono text-[12px]">{a.po.id}</td>
                        <td className="r">{num(a.po.qty)}</td>
                        <td className="font-mono text-[12px]">{shortDate(a.po.eta)}</td>
                        <td>{a.late ? <Tag color="var(--red)">late · {dayLabel(a.day)}</Tag> : <span className="font-mono text-[12px]">{dayLabel(a.day)}</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Sheet>
        </div>
      </section>

      <Sheet kicker="Watch list" title="Most likely to run out before resupply">
        <div className="scroll-x">
          <table className="press-table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Hub</th>
                <th>Status</th>
                <th className="r">On hand</th>
                <th className="r">Runway</th>
                <th className="r">Lead</th>
                <th className="r">P(out)</th>
                <th className="r">Sales at risk</th>
              </tr>
            </thead>
            <tbody>
              {worst.map((x) => (
                <tr key={x.s} className="clickable" onClick={() => open(x.s)}>
                  <td>{x.p.name}</td>
                  <td>{x.h.short}</td>
                  <td>
                    <Chip status={x.status} />
                  </td>
                  <td className="r">{num(x.onHand)}</td>
                  <td className="r">{x.runway == null ? '60+ d' : days(x.runway)}</td>
                  <td className="r">{days(x.L)}</td>
                  <td className="r">{pct(x.pOut, 0)}</td>
                  <td className="r">{inr(x.revAtRisk)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Sheet>
    </div>
  );
}
