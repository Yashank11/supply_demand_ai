import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { Plot } from './charts.jsx';
import { Chip, Meter, Sheet, Stat, Tag } from './ui.jsx';
import { HubMap } from './HubMap.jsx';
import { SUPPLIERS, hubById } from '../engine/catalog.js';
import { runStress } from '../engine/stress.js';
import { dayLabel, inr, num, pct, shortDate } from '../engine/format.js';

const tierColor = (t) => (t === 'high' ? 'var(--red)' : t === 'moderate' ? 'var(--orange)' : 'var(--green)');

export default function SuppliersView({ ctx }) {
  const { base, fc, states, open, today } = ctx;
  const ranked = useMemo(() => Object.values(base.sst).sort((a, b) => b.risk - a.risk), [base]);
  const [supId, setSupId] = useState(ranked[0].sup.id);
  const [delay, setDelay] = useState(7);
  const s = base.sst[supId];
  const ripple = useMemo(() => runStress(states, fc, { sup: supId, supDays: delay }), [states, fc, supId, delay]);
  const hits = useMemo(() => ripple.rows.filter((r) => r.st.ser.sup.id === supId), [ripple, supId]);
  const extra = hits.reduce((a, r) => a + Math.max(0, r.extraRev), 0);
  const links = useMemo(() => {
    const byHub = {};
    for (const r of hits) byHub[r.st.h.id] = (byHub[r.st.h.id] || 0) + Math.max(0, r.extraRev);
    const max = Math.max(1, ...Object.values(byHub));
    return Object.entries(byHub).map(([h, v]) => ({ from: [s.sup.lat, s.sup.lon], to: [hubById[h].lat, hubById[h].lon], w: v / max }));
  }, [hits, s]);

  // lead-time histogram
  const maxLead = Math.max(...s.leads, 1);
  const bins = new Array(maxLead + 1).fill(0);
  for (const l of s.leads) bins[l]++;
  const bmax = Math.max(...bins, 1);
  const incidents = fc.world.incidents.filter((i) => i.sup === supId);

  return (
    <div className="grid gap-6 grid-cols-[minmax(0,1fr)]">
      <Sheet kicker={`Scorecards from ${base.world.pos.length.toLocaleString('en-IN')} purchase orders · on time = within 1 day of promise`} title="Twelve suppliers, measured">
        <div className="scroll-x">
          <table className="press-table">
            <thead>
              <tr>
                <th>Supplier</th>
                <th className="r">POs</th>
                <th className="r">Lead (d)</th>
                <th className="r">P90</th>
                <th className="r">On time</th>
                <th className="r">In full</th>
                <th className="r">OTIF · contract</th>
                <th>120-day trend</th>
                <th className="r">Late open</th>
                <th>Risk</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((x) => {
                const tr = x.otRecent - x.otPrior;
                return (
                  <tr key={x.sup.id} className="clickable" onClick={() => setSupId(x.sup.id)} style={x.sup.id === supId ? { background: 'color-mix(in oklab, var(--yellow) 30%, transparent)' } : undefined}>
                    <td>
                      <div className="font-semibold">{x.sup.name}</div>
                      <div className="text-[11.5px] text-ink-2">
                        {x.sup.city}
                        {x.sup.port ? ' · port-dependent' : ''}
                      </div>
                    </td>
                    <td className="r">{num(x.n)}</td>
                    <td className="r">
                      {x.meanLead.toFixed(1)} ± {x.sdLead.toFixed(1)}
                    </td>
                    <td className="r">{x.p90Lead.toFixed(0)}</td>
                    <td className="r">{pct(x.onTime, 0)}</td>
                    <td className="r">{pct(x.inFull, 0)}</td>
                    <td className="r">
                      <b>{pct(x.otif, 0)}</b> <span className="text-ink-2">· {pct(x.sup.otif, 0)}</span>
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-1 text-[12.5px]" style={{ color: tr > 0.02 ? 'var(--green)' : tr < -0.02 ? 'var(--red)' : 'var(--ink-2)' }}>
                        {tr > 0.02 ? <ArrowUpRight size={14} /> : tr < -0.02 ? <ArrowDownRight size={14} /> : <Minus size={14} />}
                        {(tr * 100).toFixed(1)} pts
                      </span>
                    </td>
                    <td className="r">{x.lateOpen.length || '—'}</td>
                    <td className="min-w-[110px]">
                      <div className="flex items-center gap-2">
                        <span className="font-display font-extrabold tnum w-7" style={{ color: tierColor(x.tier) }}>
                          {x.risk.toFixed(0)}
                        </span>
                        <Meter value={x.risk} max={60} color={tierColor(x.tier)} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-2 text-[11.5px] text-ink-2">Risk weights (from the original engine, now fed measured inputs): OTIF 35% · late-delivery rate 25% · delay size 20% · lead-time volatility 10% · quality 10%, plus a penalty for POs late right now.</div>
      </Sheet>

      <div>
        <div className="kicker">Selected supplier</div>
        <h2 className="riso-title-sm text-[28px] sm:text-[36px] leading-none mt-1">{s.sup.name}</h2>
        <div className="text-ink-2 mt-1">
          {s.sup.city} · supplies {s.products.length} SKUs to {s.seriesCount} SKU-hub pairs · {inr(s.rev90)} of sales in the last 90 days
        </div>
      </div>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="grid gap-6 content-start">
          <Sheet kicker="Delivered lead times" title={`${num(s.n)} POs · contract says ${s.sup.lead} days`}>
            <Plot height={180} x={[0, maxLead + 1]} y={[0, bmax * 1.1]} xTicks={[0, 5, 10, 15, 20, 25, 30].filter((v) => v <= maxLead + 1).map((v) => ({ v: v + 0.5, label: `${v}d` }))} yLabel="POs" yTickCount={3}>
              {({ sx, sy }) => (
                <g>
                  {bins.map((c, i) =>
                    c ? <rect key={i} x={sx(i) + 1} y={sy(c)} width={Math.max(1, sx(i + 1) - sx(i) - 2)} height={sy(0) - sy(c)} fill={i <= Math.round(s.sup.lead) + 1 ? 'var(--blue)' : 'var(--pink)'} stroke="var(--ink)" strokeWidth="0.8" /> : null,
                  )}
                  <line x1={sx(s.sup.lead + 0.5)} x2={sx(s.sup.lead + 0.5)} y1={sy(bmax * 1.1)} y2={sy(0)} stroke="var(--ink)" strokeDasharray="4 3" />
                  <text x={sx(s.sup.lead + 0.5) + 4} y={sy(bmax) } fontSize="10" fontFamily="var(--font-mono)" fill="var(--ink)">
                    promised
                  </text>
                </g>
              )}
            </Plot>
            <div className="text-[12px] text-ink-2">Blue = within the 1-day grace; pink = late. Long right tails are what safety stock has to cover.</div>
          </Sheet>
          <Sheet kicker="Open purchase orders" title={`${s.open.length} in flight · ${s.lateOpen.length} late`}>
            {s.open.length === 0 ? (
              <div className="text-sm text-ink-2">Nothing in flight.</div>
            ) : (
              <div className="scroll-x max-h-64 overflow-y-auto">
                <table className="press-table">
                  <thead>
                    <tr>
                      <th>PO</th>
                      <th>For</th>
                      <th className="r">Qty</th>
                      <th>Promised</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...s.open].sort((a, b) => a.eta - b.eta).map((po) => {
                      const ser = fc.world.series[po.s];
                      return (
                        <tr key={po.id} className="clickable" onClick={() => open(po.s, 'runway')}>
                          <td className="font-mono text-[12px]">{po.id}</td>
                          <td>
                            {ser.p.name} · {ser.h.short}
                          </td>
                          <td className="r">{num(po.qty)}</td>
                          <td>{po.eta + 1 < today ? <Tag color="var(--red)">{today - po.eta} d late</Tag> : <span className="font-mono text-[12px]">{dayLabel(po.eta)}</span>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Sheet>
          {incidents.length > 0 && (
            <Sheet kicker="Incident log" title="Known disruptions">
              <ul className="space-y-2 text-[13.5px]">
                {incidents.map((i, k) => (
                  <li key={k} className="flex gap-2 items-start">
                    <Tag color={i.ongoing ? 'var(--red)' : 'var(--ink-2)'}>{i.ongoing ? 'ongoing' : 'closed'}</Tag>
                    <span>
                      <b>{i.label}</b> · orders {shortDate(i.from)}–{shortDate(i.to)} took +{i.extra} d
                    </span>
                  </li>
                ))}
              </ul>
            </Sheet>
          )}
        </div>
        <Sheet
          kicker="Ripple · what a delay does downstream"
          title={`If every ${s.sup.name.split(' ')[0]} order slips ${delay} days`}
          tone="pink"
          right={
            <label className="flex items-center gap-2 text-[13px]">
              <input type="range" min="0" max="21" value={delay} onChange={(e) => setDelay(+e.target.value)} aria-label="Delay in days" />
              <span className="font-mono w-10">+{delay} d</span>
            </label>
          }
        >
          <div className="grid grid-cols-3 gap-4 mb-3">
            <Stat label="Extra lost sales" value={inr(extra)} tone="var(--pink-ink)" sub="next 30 days" />
            <Stat label="Pairs hit" value={hits.filter((r) => r.extraRev > 0).length} sub={`of ${s.seriesCount}`} />
            <Stat label="Hubs hit" value={new Set(hits.filter((r) => r.extraRev > 0).map((r) => r.st.h.id)).size} sub="of 10" />
          </div>
          <HubMap states={states} supplierLinks={links} showSuppliers height={300} />
          <div className="scroll-x mt-3 max-h-64 overflow-y-auto">
            <table className="press-table">
              <thead>
                <tr>
                  <th>SKU · hub</th>
                  <th>Now</th>
                  <th className="r">Lost units</th>
                  <th className="r">Extra lost sales</th>
                </tr>
              </thead>
              <tbody>
                {hits
                  .filter((r) => r.extraRev > 0)
                  .slice(0, 20)
                  .map((r) => (
                    <tr key={r.st.s} className="clickable" onClick={() => open(r.st.s, 'runway')}>
                      <td>
                        {r.st.p.name} · {r.st.h.short}
                      </td>
                      <td>
                        <Chip status={r.st.status} />
                      </td>
                      <td className="r">
                        {num(r.baseLost)} → {num(r.lost)}
                      </td>
                      <td className="r">{inr(r.extraRev)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {hits.every((r) => r.extraRev <= 0) && <div className="text-sm text-ink-2 py-3">Current stock and pipelines absorb this delay.</div>}
          </div>
          <div className="mt-2 text-[11.5px] text-ink-2">
            Forward run of every pair this supplier serves: open POs and new orders shift by the delay; demand follows the live forecast. Fixes the old propagation, which assumed a 7-day lead time for every SKU.
          </div>
        </Sheet>
      </section>
      <div className="text-[11.5px] text-ink-2">Supplier names are invented for this demo: {SUPPLIERS.length} fictional firms with plausible Indian origins.</div>
    </div>
  );
}
