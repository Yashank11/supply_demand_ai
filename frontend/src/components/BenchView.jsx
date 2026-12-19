import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Plot, linePath } from './charts.jsx';
import { Seg, Sheet, Stat, Tag } from './ui.jsx';
import { MODELS, NF, backtest, calibrate, fillX, metrics, modelById } from '../engine/forecast.js';
import { psiBand, driftReport } from '../engine/drift.js';
import { ridgeSolve } from '../engine/stats.js';
import { inr, pct, shortDate, signedPct } from '../engine/format.js';

/**
 * The leakage lab. The old benchmark trained XGBoost with same-day `sales` and
 * `revenue` among its features: sales = min(stock, demand), so the target leaks.
 * Here the same linear model is scored three ways on the same held-out days.
 */
function leakLab(world, cal, list, origin) {
  const H = 28;
  const n = NF + 1;
  const fit = (useSales) => {
    const A = new Float64Array(n * n);
    const b = new Float64Array(n);
    const x = new Float64Array(n);
    for (const ser of list) {
      for (let i = origin - 400; i < origin; i++) {
        let lv = 0;
        for (let j = i - 28; j < i; j++) lv += ser.demand[j];
        lv /= 28;
        if (lv < 0.3) continue;
        fillX(x, cal, i, ser.promo[i], world.weather[ser.hi].tmax[i], world.weather[ser.hi].rain[i]);
        x[NF] = useSales ? ser.sales[i] / lv : 0;
        const y = ser.demand[i] / lv;
        for (let p = 0; p < n; p++) {
          b[p] += x[p] * y;
          for (let q = 0; q < n; q++) A[p * n + q] += x[p] * x[q];
        }
      }
    }
    return ridgeSolve(A, b, n, 1);
  };
  const leak = fit(true);
  const honest = fit(false);
  const score = (beta, mode) => {
    let ae = 0;
    let sa = 0;
    for (const ser of list) {
      let lv0 = 0;
      for (let j = origin - 28; j < origin; j++) lv0 += ser.demand[j];
      lv0 /= 28;
      const x = new Float64Array(n);
      for (let i = origin; i < origin + H; i++) {
        let lv = lv0;
        if (mode !== 'multi') {
          lv = 0;
          for (let j = i - 28; j < i; j++) lv += ser.demand[j]; // yesterday's actuals are known
          lv /= 28;
        }
        fillX(x, cal, i, ser.promo[i], world.weather[ser.hi].tmax[i], world.weather[ser.hi].rain[i]);
        x[NF] = mode === 'leak' ? ser.sales[i] / Math.max(lv, 0.3) : 0;
        let v = 0;
        for (let k = 0; k < n; k++) v += x[k] * beta[k];
        const f = Math.max(0, v * lv);
        ae += Math.abs(f - ser.demand[i]);
        sa += ser.demand[i];
      }
    }
    return ae / Math.max(1, sa);
  };
  return [
    { id: 'leak', label: 'Same-day sales as a feature', note: 'what the old leaderboard measured', wape: score(leak, 'leak'), color: 'var(--red)' },
    { id: 'one', label: 'One step ahead, real lags', note: 'needs yesterday’s actuals every day', wape: score(honest, 'one'), color: 'var(--orange)' },
    { id: 'multi', label: '28 days ahead from the origin', note: 'what a buyer actually has', wape: score(honest, 'multi'), color: 'var(--green)' },
  ];
}

export default function BenchView({ ctx }) {
  const { base, fc } = ctx;
  const [sample, setSample] = useState('stride');
  const list = useMemo(() => fc.world.series.filter((s, i) => (sample === 'all' ? true : i % 7 === 0)), [fc, sample]);
  const board = useMemo(() => {
    const rows = MODELS.map((m) => {
      const recs = backtest(m.id, fc.world, base.cal, list, base.origins, base.back);
      const half = calibrate(recs.filter((r) => r.o < base.origins[3]));
      const test = recs.filter((r) => r.o >= base.origins[3]);
      return { m, all: metrics(recs), test: metrics(test, half) };
    });
    return { rows: rows.sort((a, b) => a.all.wape - b.all.wape) };
  }, [fc, base, list]);
  const leaks = useMemo(() => leakLab(fc.world, base.cal, fc.world.series.filter((s, i) => i % 5 === 0), base.origins[3]), [fc, base]);
  const drift = useMemo(() => driftReport(base, fc), [base, fc]);
  const naive = board.rows.find((r) => r.m.id === 'ma7');
  const maxW = Math.max(...board.rows.map((r) => r.all.wape)) * 1.1;
  const per = drift.perOrigin;

  return (
    <div className="grid gap-6 grid-cols-[minmax(0,1fr)]">
      <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-start">
        <div>
          <div className="kicker">Model desk · rolling-origin backtest</div>
          <h2 className="font-display font-extrabold text-[32px] sm:text-[42px] leading-[0.95] tracking-[-0.03em] mt-2">
            The old leaderboard’s <span className="text-red">0.95% WAPE</span> was a leak. The honest number is <span className="text-green">{pct(base.heldOut.wape, 1)}</span>.
          </h2>
          <p className="mt-3 text-ink-2 max-w-xl">
            The Streamlit benchmark fed XGBoost every numeric column, including same-day <code className="font-mono text-[13px]">sales</code>, <code className="font-mono text-[13px]">revenue</code> and <code className="font-mono text-[13px]">closing_inventory</code>. Sales are demand capped by stock, so the model read the answer. It was also scored one step ahead with true lags, which no buyer has 28 days out. Here every model forecasts 28 days from six origins using only what was known then; the headline figure is the global ridge on all 350 series over the newest three windows.
          </p>
        </div>
        <Sheet kicker="Leakage lab · same model, same held-out days" title="Three ways to score one forecast" tone="pink">
          <div className="space-y-3">
            {leaks.map((l) => (
              <div key={l.id}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold">{l.label}</span>
                  <span className="font-display font-extrabold tnum text-[20px]" style={{ color: l.color }}>
                    {pct(l.wape, 1)}
                  </span>
                </div>
                <div className="h-4 border-[1.2px] border-ink rounded-sm bg-card overflow-hidden mt-1">
                  <div className="h-full" style={{ width: `${Math.min(100, (l.wape / Math.max(...leaks.map((x) => x.wape))) * 100)}%`, background: l.color }} />
                </div>
                <div className="text-[12px] text-ink-2 mt-0.5">{l.note}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 rule-dash pt-2 text-[12px] text-ink-2">Linear model on the same 26 calendar, promotion and weather features; the leaky variant adds one column, sales ÷ level, on the day being forecast.</div>
        </Sheet>
      </section>

      <Sheet
        kicker={`${list.length} series × ${base.origins.length} origins × 28 days, all computed in your browser`}
        title="Leaderboard"
        right={<Seg value={sample} onChange={setSample} options={[{ v: 'stride', l: 'Every 7th series' }, { v: 'all', l: 'All 350' }]} />}
      >
        <div className="scroll-x">
          <table className="press-table">
            <thead>
              <tr>
                <th>Model</th>
                <th>WAPE</th>
                <th className="r">Bias</th>
                <th className="r">MASE</th>
                <th className="r">P10–P90 coverage</th>
                <th className="r">Pinball</th>
                <th className="r">Decision cost</th>
                <th className="r">vs moving avg</th>
              </tr>
            </thead>
            <tbody>
              {board.rows.map((r, i) => (
                <tr key={r.m.id}>
                  <td>
                    <div className="font-semibold flex items-center gap-2">
                      {i === 0 && <Tag color="var(--green)" fill>best</Tag>}
                      {r.m.label}
                    </div>
                    <div className="text-[11.5px] text-ink-2">{r.m.note}</div>
                  </td>
                  <td className="min-w-[150px]">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[12.5px] w-12 tnum">{pct(r.all.wape, 1)}</span>
                      <span className="flex-1 h-3 border-[1.2px] border-ink rounded-sm bg-card overflow-hidden">
                        <span className="block h-full" style={{ width: `${(r.all.wape / maxW) * 100}%`, background: i === 0 ? 'var(--green)' : 'var(--pink)' }} />
                      </span>
                    </div>
                  </td>
                  <td className="r">{signedPct(r.all.bias)}</td>
                  <td className="r">{r.all.mase.toFixed(2)}</td>
                  <td className="r">
                    <span style={{ color: Math.abs(r.test.coverage - 0.8) < 0.05 ? 'var(--green)' : 'var(--orange)' }}>{pct(r.test.coverage, 0)}</span>
                  </td>
                  <td className="r">{r.test.pinball.toFixed(2)}</td>
                  <td className="r">{inr(r.all.cost)}</td>
                  <td className="r">{r.m.id === 'ma7' ? '—' : signedPct(r.all.wape / naive.all.wape - 1, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-2 text-[11.5px] text-ink-2">
          WAPE = Σ|error| ÷ Σ actual. MASE scales error by a seasonal-naive forecast’s in-sample error. Coverage and pinball loss are measured on the newest three origins, with bands calibrated on the oldest three. Decision cost = under-forecast units × margin + over-forecast units × 14 days of holding. The global ridge is fitted on data before the first origin only.
        </div>
      </Sheet>

      <section className="grid gap-6 lg:grid-cols-2">
        <Sheet
          kicker="Drift monitor · computed, not printed"
          title={drift.retrain ? 'Retrain recommended' : 'No retrain needed'}
          right={drift.retrain ? <AlertTriangle size={18} className="text-orange" /> : <CheckCircle2 size={18} className="text-green" />}
        >
          <div className="scroll-x">
            <table className="press-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th className="r">PSI · residual</th>
                  <th className="r">PSI · raw demand</th>
                  <th>Verdict</th>
                </tr>
              </thead>
              <tbody>
                {drift.cats.map((c) => (
                  <tr key={c.cat}>
                    <td>{c.cat}</td>
                    <td className="r">{c.residual.toFixed(3)}</td>
                    <td className="r">{c.raw.toFixed(3)}</td>
                    <td>
                      <Tag color={psiBand(c.residual) === 'stable' ? 'var(--green)' : psiBand(c.residual) === 'moderate' ? 'var(--orange)' : 'var(--red)'}>{psiBand(c.residual)}</Tag>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-2 text-[11.5px] text-ink-2">
            Population Stability Index of the last 28 days against the 180 before, in ten bins. Residual PSI watches what the model does not explain; raw PSI moves with season and festivals and is shown for contrast. Thresholds: 0.10 moderate, 0.25 significant. The old app showed a fixed “PSI = 0.04”.
          </div>
        </Sheet>
        <Sheet kicker="Error by origin · global ridge, all 350 series" title={`Last window ${pct(drift.last, 1)} vs median ${pct(drift.prior, 1)}`}>
          <Plot height={190} x={[0, per.length - 1]} y={[0, Math.max(...per.map((p) => p.wape)) * 1.3]} xTicks={per.map((p, i) => ({ v: i, label: shortDate(fc.world.T0 + p.o) }))} yTickCount={3} yFmt={(v) => `${(v * 100).toFixed(0)}%`}>
            {({ sx, sy }) => (
              <g>
                <line x1={sx(0)} x2={sx(per.length - 1)} y1={sy(drift.prior * 1.3)} y2={sy(drift.prior * 1.3)} stroke="var(--orange)" strokeDasharray="5 4" />
                <text x={sx(per.length - 1)} y={sy(drift.prior * 1.3) - 4} textAnchor="end" fontSize="10" fontFamily="var(--font-mono)" fill="var(--orange)">
                  retrain line (1.3 × median)
                </text>
                <path d={linePath(per.map((p, i) => [i, p.wape]), sx, sy)} fill="none" stroke="var(--pink-ink)" strokeWidth="2.2" />
                {per.map((p, i) => (
                  <circle key={i} cx={sx(i)} cy={sy(p.wape)} r="4" fill="var(--card)" stroke="var(--ink)" strokeWidth="1.5" />
                ))}
              </g>
            )}
          </Plot>
          <div className="grid grid-cols-3 gap-3 mt-2">
            <Stat label="Held-out WAPE" value={pct(base.heldOut.wape, 1)} />
            <Stat label="Coverage" value={pct(base.heldOut.coverage, 0)} sub="target 80%" />
            <Stat label="Models" value="20" sub={`pooled ridge · ${modelById.ridge.label}`} />
          </div>
        </Sheet>
      </section>
    </div>
  );
}
