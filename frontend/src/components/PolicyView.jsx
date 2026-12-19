import { useMemo } from 'react';
import { Plot, linePath } from './charts.jsx';
import { SeriesPicker, Sheet, Stat, Tag } from './ui.jsx';
import { REPLAY_DAYS, SERVICE_GRID, networkSweep, replay, sweep } from '../engine/policy.js';
import { inr, num, pct, shortDate, signedPct } from '../engine/format.js';

const COMPONENTS = [
  { k: 'holding', label: 'Holding', color: 'var(--blue)' },
  { k: 'ordering', label: 'Ordering', color: 'var(--yellow)' },
  { k: 'lostMargin', label: 'Lost margin', color: 'var(--pink)' },
  { k: 'wasteCost', label: 'Write-off', color: 'var(--purple)' },
];

function CostStack({ rows, max }) {
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="flex items-baseline justify-between gap-2 text-[13px]">
            <span className="font-semibold">{r.label}</span>
            <span className="font-display font-extrabold tnum text-[17px]">{inr(r.x.total)}</span>
          </div>
          <div className="mt-1 h-6 flex border-[1.5px] border-ink rounded-[3px] overflow-hidden bg-card">
            {COMPONENTS.map((c) => (
              <div key={c.k} style={{ width: `${(r.x[c.k] / max) * 100}%`, background: c.color }} title={`${c.label} ${inr(r.x[c.k])}`} className="h-full border-r border-ink/40 last:border-r-0" />
            ))}
          </div>
          <div className="mt-0.5 text-[11.5px] text-ink-2 font-mono">
            fill {pct(r.x.fill, 2)} · avg stock {inr(r.x.stockValue ?? r.x.avgStockValue)}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-3 text-[11.5px]">
        {COMPONENTS.map((c) => (
          <span key={c.k} className="flex items-center gap-1.5">
            <i className="inline-block w-3 h-3 border border-ink" style={{ background: c.color }} />
            {c.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function PolicyView({ ctx }) {
  const { base, fc, sel, setSel, selS, open, today } = ctx;
  const ns = useMemo(() => networkSweep(fc.world, base.sst, base.calib, fc.shapes), [fc, base]);
  const ser = fc.world.series[selS];
  const st = base.sst[ser.sup.id];
  const cal = base.calib[ser.p.category];
  const sw = useMemo(() => sweep(fc.world, ser, st, cal, fc.shapes[selS]), [fc, ser, st, cal, selS]);
  const traces = useMemo(
    () => ({
      legacy: replay(fc.world, ser, st, cal, fc.shapes[selS], { kind: 'legacy', trace: true }, REPLAY_DAYS, sw.leads),
      scout: replay(fc.world, ser, st, cal, fc.shapes[selS], { kind: 'scout', service: sw.best.service, trace: true }, REPLAY_DAYS, sw.leads),
    }),
    [fc, ser, st, cal, selS, sw],
  );
  const save = ns.legacy.total - ns.best.total;
  const top = useMemo(() => [...ns.rows].sort((a, b) => b.legacy.total - b.best.total - (a.legacy.total - a.best.total)).slice(0, 10), [ns]);
  const maxNet = Math.max(ns.legacy.total, ns.best.total, ns.at95.total);

  // cost curve
  const g = sw.grid;
  const ymax = Math.max(...g.map((x) => x.total), sw.legacy.total) * 1.1;
  const sxv = (i) => i;
  const xTicks = g.map((x, i) => ({ v: i, label: `${(x.service * 100).toFixed(x.service >= 0.99 ? 1 : 0)}%` }));
  const bestI = g.indexOf(sw.best);
  const fracI = (() => {
    let k = 0;
    for (let i = 0; i < g.length; i++) if (g[i].service <= sw.fractile) k = i + (i < g.length - 1 ? (sw.fractile - g[i].service) / (g[i + 1].service - g[i].service) : 0);
    return Math.min(g.length - 1, k);
  })();

  // trace chart
  const N = REPLAY_DAYS;
  const tmax = Math.max(...traces.legacy.trace.stock, ...traces.scout.trace.stock, 1) * 1.08;
  const tTicks = [0, 91, 182, 273, 363].map((k) => ({ v: k, label: shortDate(today - N + k) }));
  const step = 2;
  const tl = [];
  const ts = [];
  for (let k = 0; k < N; k += step) {
    tl.push([k, traces.legacy.trace.stock[k]]);
    ts.push([k, traces.scout.trace.stock[k]]);
  }
  const outsL = [];
  const outsS = [];
  for (let k = 0; k < N; k++) {
    if (traces.legacy.trace.stock[k] <= 0) outsL.push(k);
    if (traces.scout.trace.stock[k] <= 0) outsS.push(k);
  }

  return (
    <div className="grid gap-6 grid-cols-[minmax(0,1fr)]">
      <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-start">
        <div>
          <div className="kicker">Policy replay · last {REPLAY_DAYS} days of real demand, same supplier delays</div>
          <h2 className="font-display font-extrabold text-[34px] sm:text-[44px] leading-[0.95] tracking-[-0.03em] mt-2">
            The forecast-driven policy would have cost <span className="text-pink-ink">{inr(save)}</span> less a year
          </h2>
          <p className="mt-3 text-ink-2 max-w-xl">
            Each of the 350 SKU-hub pairs is replayed under the current rule (28-day average × lead time + 2 days, orders of ~2.2 lead times) and under SCOUT’s rule: reorder point from the forecast over the measured lead time plus a safety stock from calibrated error, economic order quantities, and a service level chosen per pair to minimise holding + ordering + lost margin + write-off.
          </p>
          <div className="mt-4 grid grid-cols-3 gap-4">
            <Stat label="Fill rate" value={pct(ns.best.fill, 2)} sub={`was ${pct(ns.legacy.fill, 2)}`} tone="var(--green)" />
            <Stat label="Lost margin" value={inr(ns.best.lostMargin)} sub={`was ${inr(ns.legacy.lostMargin)}`} />
            <Stat label="Write-offs" value={inr(ns.best.wasteCost)} sub={`was ${inr(ns.legacy.wasteCost)}`} />
          </div>
        </div>
        <Sheet kicker="Annual cost of each rule, all 350 pairs" title="Where the money goes" tone="pink">
          <CostStack
            max={maxNet}
            rows={[
              { label: 'Current rule (replayed)', x: ns.legacy },
              { label: 'SCOUT · flat 95% service', x: ns.at95 },
              { label: 'SCOUT · cost-optimal service per pair', x: ns.best },
            ]}
          />
          <div className="mt-3 rule-dash pt-2 text-[12px] text-ink-2">
            Holding uses each SKU’s annual carrying rate; ordering is {inr(2500)} per PO; lost margin is unmet demand × (price − cost); write-off is perishable stock past shelf life (tracked first-in, first-out). SCOUT carries more stock ({inr(ns.best.stockValue)} vs {inr(ns.legacy.stockValue)}), and it is cheaper anyway.
          </div>
        </Sheet>
      </section>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="kicker">One pair, in detail</div>
          <h3 className="riso-title-sm text-[26px] sm:text-[32px] leading-none mt-1">
            {ser.p.name} · {ser.h.short}
          </h3>
        </div>
        <SeriesPicker sel={sel} setSel={setSel} />
      </div>

      <section className="grid gap-6 xl:grid-cols-2">
        <Sheet kicker="Annual cost vs service level" title={`Cheapest at ${(sw.best.service * 100).toFixed(1)}% · saves ${inr(sw.legacy.total - sw.best.total)} vs the current rule`}>
          <Plot height={260} x={[0, g.length - 1]} y={[0, ymax]} xTicks={xTicks} yLabel="₹ / year" label="Cost curve">
            {({ sx, sy, pad, ih }) => (
              <g>
                <line x1={sx(0)} x2={sx(g.length - 1)} y1={sy(sw.legacy.total)} y2={sy(sw.legacy.total)} stroke="var(--ink)" strokeDasharray="6 4" />
                <text x={sx(0) + 4} y={sy(sw.legacy.total) - 5} fontSize="10" fontFamily="var(--font-mono)" fill="var(--ink)">
                  current rule {inr(sw.legacy.total)}
                </text>
                {COMPONENTS.map((c) => (
                  <path key={c.k} d={linePath(g.map((x, i) => [sxv(i), x[c.k]]), sx, sy)} fill="none" stroke={c.color} strokeWidth="1.6" />
                ))}
                <path d={linePath(g.map((x, i) => [i, x.total]), sx, sy)} fill="none" stroke="var(--ink)" strokeWidth="2.6" />
                {g.map((x, i) => (
                  <circle key={i} cx={sx(i)} cy={sy(x.total)} r={i === bestI ? 6 : 3} fill={i === bestI ? 'var(--pink)' : 'var(--card)'} stroke="var(--ink)" strokeWidth="1.5" />
                ))}
                <line x1={sx(fracI)} x2={sx(fracI)} y1={pad.t} y2={pad.t + ih} stroke="var(--green)" strokeDasharray="2 3" />
                <text x={sx(fracI) + 3} y={pad.t + 10} fontSize="10" fontFamily="var(--font-mono)" fill="var(--green)">
                  newsvendor fractile {(sw.fractile * 100).toFixed(1)}%
                </text>
              </g>
            )}
          </Plot>
          <div className="mt-1 text-[12px] text-ink-2">
            Thick ink = total. The green line is the textbook critical fractile, margin ÷ (margin + holding over the lead time); the replay optimum usually sits near it.
          </div>
        </Sheet>
        <Sheet kicker="Replay trace" title="Stock on the shelf, current rule vs SCOUT">
          <Plot height={260} x={[0, N - 1]} y={[0, tmax]} xTicks={tTicks} yLabel="units on hand" label="Replay trace">
            {({ sx, sy, pad, ih }) => (
              <g>
                {outsL.map((k) => (
                  <rect key={`l${k}`} x={sx(k)} y={pad.t + ih - 8} width={Math.max(1, sx(1) - sx(0))} height="8" fill="var(--red)" />
                ))}
                {outsS.map((k) => (
                  <rect key={`s${k}`} x={sx(k)} y={pad.t + ih - 16} width={Math.max(1, sx(1) - sx(0))} height="6" fill="var(--orange)" />
                ))}
                <path d={linePath(tl, sx, sy)} fill="none" stroke="var(--ink)" strokeWidth="1.3" opacity="0.8" />
                <path d={linePath(ts, sx, sy)} fill="none" stroke="var(--blue)" strokeWidth="1.8" />
              </g>
            )}
          </Plot>
          <div className="mt-1 flex flex-wrap gap-x-4 text-[12px] text-ink-2">
            <span><b className="text-ink">━</b> current rule · {outsL.length} stock-out days · fill {pct(traces.legacy.fill, 1)}</span>
            <span><b className="text-blue">━</b> SCOUT · {outsS.length} stock-out days · fill {pct(traces.scout.fill, 1)}</span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-3">
            <Stat label="Orders / yr" value={`${traces.legacy.orders} → ${traces.scout.orders}`} />
            <Stat label="Avg stock" value={`${num(traces.legacy.avgStock)} → ${num(traces.scout.avgStock)}`} sub="units" />
            <Stat label="Cost / yr" value={signedPct(sw.best.total / Math.max(1, sw.legacy.total) - 1, 0)} sub={`${inr(sw.legacy.total)} → ${inr(sw.best.total)}`} tone="var(--green)" />
          </div>
        </Sheet>
      </section>

      <Sheet kicker="Biggest wins" title="Where changing the rule pays most">
        <div className="scroll-x">
          <table className="press-table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Hub</th>
                <th className="r">Best service</th>
                <th className="r">Fill now → SCOUT</th>
                <th className="r">Cost now</th>
                <th className="r">SCOUT</th>
                <th className="r">Saving / yr</th>
              </tr>
            </thead>
            <tbody>
              {top.map((r) => (
                <tr key={r.s} className="clickable" onClick={() => open(r.s)}>
                  <td>{r.ser.p.name}</td>
                  <td>{r.ser.h.short}</td>
                  <td className="r">{(r.best.service * 100).toFixed(1)}%</td>
                  <td className="r">
                    {pct(r.legacy.fill, 1)} → {pct(r.best.fill, 1)}
                  </td>
                  <td className="r">{inr(r.legacy.total)}</td>
                  <td className="r">{inr(r.best.total)}</td>
                  <td className="r">
                    <Tag color="var(--green)">{inr(r.legacy.total - r.best.total)}</Tag>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-2 text-[11.5px] text-ink-2">
          Service levels searched: {SERVICE_GRID.map((s) => `${(s * 100).toFixed(s >= 0.99 ? 1 : 0)}%`).join(' · ')}. SCOUT’s demand shape comes from the fitted model, so the replay is mildly optimistic about seasonality; lead times are bootstrapped from each supplier’s delivered POs.
        </div>
      </Sheet>
    </div>
  );
}
