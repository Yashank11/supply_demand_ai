import { useMemo, useState } from 'react';
import { Plot, Halftone, areaPath, linePath } from './charts.jsx';
import { Seg, SeriesPicker, Sheet, Stat, Tag } from './ui.jsx';
import { DOW, FESTIVALS, dowOf } from '../engine/time.js';
import { GROUPS, MODELS, backtest, bandsFor, calibrate, explain, forecastAt, metrics, modelById } from '../engine/forecast.js';
import { dayLabel, num, pct, shortDate, signedPct } from '../engine/format.js';

const HORIZONS = [14, 28, 60, 90];

export default function ForecastView({ ctx }) {
  const { base, fc, sel, setSel, selS, today } = ctx;
  const [model, setModel] = useState('ridge');
  const [H, setH] = useState(28);
  const ser = fc.world.series[selS];
  const D = fc.world.D;
  const cat = ser.p.category;

  // bands calibrated on this model's own held-out errors within the category
  const calib = useMemo(() => {
    if (model === 'ridge') return base.calib[cat];
    const list = fc.world.series.filter((s) => s.p.category === cat);
    return calibrate(backtest(model, fc.world, base.cal, list, base.origins, base.back))[cat];
  }, [model, cat, base, fc]);

  const f = useMemo(() => (model === 'ridge' ? fc.f[selS].slice(0, H) : forecastAt(model, fc.world, base.cal, ser, D, H, base.live, 'live')), [model, fc, selS, H, base, ser, D]);
  const { p10, p90 } = useMemo(() => bandsFor(f, calib), [f, calib]);
  const series = useMemo(() => {
    const recs = backtest(model, fc.world, base.cal, [ser], base.origins, base.back);
    const ma = backtest('ma7', fc.world, base.cal, [ser], base.origins, base.back);
    return { m: metrics(recs, { [cat]: calib }), base: metrics(ma), recs };
  }, [model, fc, base, ser, calib, cat]);
  const why = useMemo(() => explain(fc.world, base.cal, ser, base.live[ser.p.sub], D, D + Math.min(H, 28), fc.levels[selS]), [fc, base, ser, D, H, selS]);

  const HIST = Math.round(Math.min(180, Math.max(56, 2.5 * H)));
  const x0 = -HIST;
  const x1 = H;
  const hist = [];
  const lostPts = [];
  for (let k = -HIST; k < 0; k++) {
    const i = D + k;
    hist.push([k, ser.demand[i]]);
    if (ser.sales[i] < ser.demand[i] - 0.5) lostPts.push([k, ser.demand[i], ser.sales[i]]);
  }
  let ymax = 1;
  for (const [, v] of hist) ymax = Math.max(ymax, v);
  for (let k = 0; k < H; k++) ymax = Math.max(ymax, p90[k]);
  ymax *= 1.08;
  const xs = Array.from({ length: H }, (_, k) => k);
  const fests = FESTIVALS.filter((x) => x.day - today >= x0 && x.day - today < x1);
  const tickEvery = H + HIST > 200 ? 30 : H + HIST > 110 ? 21 : 14;
  const xTicks = [];
  for (let k = 0; k >= x0; k -= tickEvery) xTicks.unshift({ v: k, label: shortDate(today + k) });
  for (let k = tickEvery; k < x1; k += tickEvery) xTicks.push({ v: k, label: shortDate(today + k) });
  const liveDays = fc.world.future[ser.hi].live.reduce((a, b) => a + b, 0);

  const tot = (a, n) => {
    let s = 0;
    for (let k = 0; k < Math.min(n, a.length); k++) s += a[k];
    return s;
  };
  // band for a total: shared level error + independent daily noise (lognormal approximation)
  const sumBand = (n) => {
    const c = base.calib[cat];
    let mu = 0;
    let f2 = 0;
    for (let k = 0; k < Math.min(n, f.length); k++) {
      mu += f[k];
      f2 += f[k] * f[k];
    }
    const cv = mu > 0 ? Math.sqrt((c.sigmaLevel * mu) ** 2 + c.sigmaDaily ** 2 * f2) / mu : 0;
    return [mu * Math.exp(-1.2816 * cv), mu * Math.exp(1.2816 * cv)];
  };
  const b7 = sumBand(7);
  const b28 = sumBand(28);
  let lastYear = 0;
  for (let k = 0; k < Math.min(28, H); k++) lastYear += ser.demand[D - 364 + k] ?? 0;
  const next28 = tot(f, 28);
  const whyTotal = Object.values(why).reduce((a, b) => a + b, 0);

  // weekday profile learned for this sub-category
  const beta = base.live[ser.p.sub];
  const wk = DOW.map((d, i) => ({ d, v: (beta[0] + (i > 0 ? beta[i] : 0)) / beta[0] }));

  return (
    <div className="grid gap-6 grid-cols-[minmax(0,1fr)]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="kicker">Forecast studio</div>
          <h2 className="riso-title-sm text-[30px] sm:text-[38px] leading-none mt-1">{ser.p.name}</h2>
          <div className="text-ink-2 mt-1">
            {ser.h.name} · {ser.p.category} / {ser.p.sub} · supplied by {ser.sup.name}
          </div>
        </div>
        <SeriesPicker sel={sel} setSel={setSel} />
      </div>

      <Sheet
        kicker={`${modelById[model].label} · ${modelById[model].note}`}
        title={`Next ${H} days, with the 80% band`}
        right={
          <>
            <Seg value={model} onChange={setModel} options={MODELS.map((m) => ({ v: m.id, l: m.label }))} />
            <Seg value={H} onChange={setH} options={HORIZONS.map((h) => ({ v: h, l: `${h}d` }))} />
          </>
        }
      >
        <Plot
          height={300}
          x={[x0, x1]}
          y={[0, ymax]}
          xTicks={xTicks}
          yLabel="units / day"
          label={`Demand history and forecast for ${ser.p.name} at ${ser.h.short}`}
          defs={
            <>
              <Halftone id="ht-pink" color="var(--pink)" size={5} r={1.25} />
              <pattern id="hatch-live" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="6" stroke="var(--blue)" strokeWidth="1" opacity="0.35" />
              </pattern>
            </>
          }
        >
          {({ sx, sy, ih, pad }) => (
            <g>
              {liveDays > 0 && <rect x={sx(0)} y={pad.t} width={Math.max(0, sx(Math.min(liveDays, H)) - sx(0))} height={ih} fill="url(#hatch-live)" />}
              {(() => {
                const ends = [-1e9, -1e9];
                return fests.map((fe) => {
                  const px = sx(fe.day - today);
                  const label = fe.name.split(' ')[0];
                  const row = ends.findIndex((e) => px > e + 6);
                  const show = row >= 0;
                  if (show) ends[row] = px + 3 + label.length * 6.2;
                  return (
                    <g key={fe.iso}>
                      <line x1={px} x2={px} y1={pad.t} y2={pad.t + ih} stroke="var(--yellow-ink)" strokeDasharray="2 3" />
                      {show && (
                        <text x={px + 3} y={pad.t + 10 + row * 13} fontSize="10" fontFamily="var(--font-mono)" fill="var(--yellow-ink)">
                          {label}
                        </text>
                      )}
                    </g>
                  );
                });
              })()}
              {Array.from({ length: H }, (_, k) => (ser.promo[D + k] ? <rect key={k} x={sx(k) - 2} y={pad.t + ih - 5} width="4" height="5" fill="var(--blue)" /> : null))}
              <path d={areaPath(xs, Array.from(p10), Array.from(p90), sx, sy)} fill="url(#ht-pink)" stroke="none" />
              <path d={linePath(xs.map((k) => [k, p10[k]]), sx, sy)} fill="none" stroke="var(--pink)" strokeWidth="1" opacity="0.6" />
              <path d={linePath(xs.map((k) => [k, p90[k]]), sx, sy)} fill="none" stroke="var(--pink)" strokeWidth="1" opacity="0.6" />
              <path d={linePath(hist, sx, sy)} fill="none" stroke="var(--ink)" strokeWidth="1.4" />
              {lostPts.map(([k, d, s]) => (
                <line key={k} x1={sx(k)} x2={sx(k)} y1={sy(d)} y2={sy(s)} stroke="var(--red)" strokeWidth="2.2" />
              ))}
              <path d={linePath(xs.map((k) => [k, f[k]]), sx, sy)} fill="none" stroke="var(--pink-ink)" strokeWidth="2.4" />
              <line x1={sx(0)} x2={sx(0)} y1={pad.t} y2={pad.t + ih} stroke="var(--ink)" strokeWidth="1.5" />
              <text x={sx(0) + 4} y={pad.t + ih - 8} fontSize="10" fontFamily="var(--font-mono)" fill="var(--ink)">
                today
              </text>
            </g>
          )}
        </Plot>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-2">
          <span><b className="text-ink">━</b> actual demand</span>
          <span><b className="text-red">┃</b> lost sales (stock-out)</span>
          <span><b className="text-pink-ink">━</b> forecast P50 · <span className="halftone-pink px-2">&nbsp;</span> P10–P90</span>
          <span><b className="text-blue">▪</b> planned promotion</span>
          <span><b className="text-yellow-ink">┊</b> festival</span>
          {liveDays > 0 && <span><span className="px-2" style={{ background: 'repeating-linear-gradient(45deg, transparent 0 3px, color-mix(in oklab, var(--blue) 35%, transparent) 3px 4px)' }}>&nbsp;</span> live weather ({liveDays} d), climatology after</span>}
        </div>
      </Sheet>

      <section className="grid gap-6 lg:grid-cols-3">
        <Sheet kicker="The numbers" title="What to expect">
          <div className="grid grid-cols-2 gap-4">
            <Stat label="Next 7 days" value={num(tot(f, 7))} sub={`80% range ${num(b7[0])}–${num(b7[1])}`} />
            <Stat label="Next 28 days" value={num(next28)} sub={`80% range ${num(b28[0])}–${num(b28[1])}${lastYear ? ` · ${signedPct(next28 / lastYear - 1)} vs last year` : ''}`} />
            <Stat label="Daily level" value={num(fc.levels[selS], 1)} sub="deseasonalised, last 28 d" />
            <Stat label="Peak day" value={num(Math.max(...f))} sub={dayLabel(today + f.indexOf(Math.max(...f)))} />
          </div>
        </Sheet>
        <Sheet kicker="Why this forecast · next 28 days" title="Where the units come from">
          <div className="space-y-2">
            {GROUPS.map((g) => {
              const v = why[g.id];
              const w = Math.min(100, (Math.abs(v) / Math.max(1, whyTotal)) * 100);
              return (
                <div key={g.id} className="grid grid-cols-[7.5rem_1fr_4.5rem] items-center gap-2 text-[13px]">
                  <span>{g.label}</span>
                  <span className="h-3.5 border-[1.2px] border-ink rounded-sm bg-card overflow-hidden">
                    <span className="block h-full" style={{ width: `${w}%`, background: v >= 0 ? 'var(--pink)' : 'var(--blue)' }} />
                  </span>
                  <span className="font-mono text-[11.5px] text-right tnum">
                    {v >= 0 ? '+' : '−'}
                    {num(Math.abs(v))}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="mt-3 text-[12px] text-ink-2 rule-dash pt-2">Exact additive split of the pooled ridge forecast (level × shape). Pink adds units, blue removes them.</div>
        </Sheet>
        <Sheet kicker="Honesty check · this SKU at this hub" title={`${modelById[model].label} on 6 held-out windows`}>
          <div className="grid grid-cols-2 gap-4">
            <Stat label="WAPE" value={pct(series.m.wape)} sub={`moving average: ${pct(series.base.wape)}`} tone={series.m.wape <= series.base.wape ? 'var(--green)' : 'var(--red)'} />
            <Stat label="Bias" value={signedPct(series.m.bias)} sub={series.m.bias > 0 ? 'over-forecasts' : 'under-forecasts'} />
            <Stat label="Band coverage" value={pct(series.m.coverage, 0)} sub="target 80%" />
            <Stat label="MASE" value={series.m.mase.toFixed(2)} sub="< 1 beats seasonal naive" />
          </div>
          <div className="mt-3 text-[12px] text-ink-2 rule-dash pt-2">Each window forecasts 28 days ahead from data before it — no same-day sales, no future lags.</div>
        </Sheet>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <Sheet kicker={`Learned for ${ser.p.sub}`} title="Weekday rhythm">
          <div className="flex items-end gap-2 h-36">
            {wk.map((x) => (
              <div key={x.d} className="flex-1 flex flex-col items-center justify-end h-full">
                <div className="font-mono text-[10.5px] mb-1 tnum">×{x.v.toFixed(2)}</div>
                <div className="w-full border-[1.2px] border-ink rounded-t-sm" style={{ height: `${Math.max(6, (x.v - 0.4) * 80)}%`, background: dowOf(today) === DOW.indexOf(x.d) ? 'var(--yellow)' : 'var(--blue)' }} />
                <div className="kicker mt-1">{x.d}</div>
              </div>
            ))}
          </div>
        </Sheet>
        <Sheet kicker="Held-out windows" title="Forecast vs actual, per window">
          <div className="scroll-x">
            <table className="press-table">
              <thead>
                <tr>
                  <th>Window from</th>
                  <th className="r">Actual</th>
                  <th className="r">Forecast</th>
                  <th className="r">Error</th>
                </tr>
              </thead>
              <tbody>
                {series.recs.map((r) => {
                  const a = r.a.reduce((x, y) => x + y, 0);
                  const fsum = r.f.reduce((x, y) => x + y, 0);
                  return (
                    <tr key={r.o}>
                      <td className="font-mono text-[12px]">{shortDate(fc.world.T0 + r.o)}</td>
                      <td className="r">{num(a)}</td>
                      <td className="r">{num(fsum)}</td>
                      <td className="r">
                        <Tag color={Math.abs(fsum / a - 1) < 0.1 ? 'var(--green)' : 'var(--orange)'}>{signedPct(fsum / Math.max(1, a) - 1)}</Tag>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="text-[11.5px] text-ink-2 mt-2">Unit totals over each 28-day window; the band check is per day.</div>
        </Sheet>
      </section>
    </div>
  );
}
