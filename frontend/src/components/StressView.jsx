import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { HBars, Plot, linePath } from './charts.jsx';
import { Chip, Seg, Sheet, Stat } from './ui.jsx';
import { CATEGORIES, HUBS, SUPPLIERS, hubById } from '../engine/catalog.js';
import { BLANK, PRESETS, runStress } from '../engine/stress.js';
import { inr, num, pct } from '../engine/format.js';

function Slider({ label, value, onChange, min, max, step = 1, fmt = (v) => v, disabled }) {
  return (
    <label className={`block ${disabled ? 'opacity-40' : ''}`}>
      <span className="flex justify-between text-[12.5px]">
        <span>{label}</span>
        <span className="font-mono">{fmt(value)}</span>
      </span>
      <input type="range" className="w-full" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(+e.target.value)} />
    </label>
  );
}

export default function StressView({ ctx }) {
  const { fc, states, open } = ctx;
  const [sc, setSc] = useState({ ...BLANK, ...PRESETS[0].sc });
  const [preset, setPreset] = useState(PRESETS[0].id);
  const set = (k, v) => {
    setPreset(null);
    setSc((x) => ({ ...x, [k]: v }));
  };
  const raw = useMemo(() => runStress(states, fc, { ...sc, expedite: false, prebuild: false }), [states, fc, sc]);
  const res = useMemo(() => (sc.expedite || sc.prebuild ? runStress(states, fc, sc) : raw), [states, fc, sc, raw]);
  const t = res.tot;
  const extra = raw.tot.shockRev - raw.tot.baseRev;
  const recovered = raw.tot.shockRev - t.shockRev;
  const H = sc.horizon;
  const xs = res.fillCurve;
  const ymin = Math.max(0, Math.min(...xs.map((x) => Math.min(x.base, x.shock))) - 0.02);
  const catRows = CATEGORIES.map((c) => ({ k: c, v: res.byCat[c].shock, v2: res.byCat[c].base })).sort((a, b) => b.v - a.v);
  const hubRows = HUBS.map((h) => ({ k: h.id, label: h.short, v: res.byHub[h.id].shock, v2: res.byHub[h.id].base })).sort((a, b) => b.v - a.v);
  const catMax = Math.max(1, ...catRows.map((r) => Math.max(r.v, r.v2)));
  const hubMax = Math.max(1, ...hubRows.map((r) => Math.max(r.v, r.v2)));

  return (
    <div className="grid gap-6 grid-cols-[minmax(0,1fr)]">
      <div>
        <div className="kicker">Stress test · every SKU × hub run forward {H} days, shocked vs not</div>
        <h2 className="font-display font-extrabold text-[32px] sm:text-[42px] leading-[0.95] tracking-[-0.03em] mt-2">
          This shock costs <span className="text-pink-ink">{inr(extra)}</span> in lost sales
          {recovered > 0 ? (
            <>
              ; the responses claw back <span className="text-blue-ink">{inr(recovered)}</span> for {inr(t.cost)}
            </>
          ) : null}
        </h2>
      </div>

      <div className="scroll-x">
        <div className="flex gap-3 pb-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`sheet ${preset === p.id ? 'pink' : 'flat'} text-left px-3 py-2.5 min-w-[190px] max-w-[220px] hover:-translate-y-0.5 transition-transform`}
              onClick={() => {
                setPreset(p.id);
                setSc((x) => ({ ...BLANK, horizon: x.horizon, expedite: x.expedite, prebuild: x.prebuild, ...p.sc }));
              }}
            >
              <div className="font-display font-bold leading-tight">{p.label}</div>
              <div className="text-[12px] text-ink-2 mt-0.5 leading-snug">{p.note}</div>
            </button>
          ))}
        </div>
      </div>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <Sheet
          kicker="Scenario builder"
          title="Turn the dials"
          right={
            <button type="button" className="btn ghost !px-2" onClick={() => { setPreset(null); setSc({ ...BLANK }); }} title="Reset">
              <RotateCcw size={14} />
            </button>
          }
        >
          <div className="space-y-4">
            <div>
              <div className="kicker mb-1">Supplier delay</div>
              <select className="field w-full" value={sc.sup} onChange={(e) => set('sup', e.target.value)}>
                <option value="NONE">No supplier shock</option>
                <option value="ALL">Every supplier</option>
                <option value="PORT">Port-dependent suppliers (4)</option>
                {SUPPLIERS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <Slider label="Extra days on open and new orders" value={sc.supDays} onChange={(v) => set('supDays', v)} min={0} max={21} fmt={(v) => `+${v} d`} disabled={sc.sup === 'NONE'} />
            </div>
            <div className="rule-dash pt-3">
              <div className="kicker mb-1">Demand surge</div>
              <select className="field w-full" value={sc.surgeCat} onChange={(e) => set('surgeCat', e.target.value)}>
                <option value="NONE">No demand shock</option>
                <option value="ALL">All categories</option>
                <option value="heat">Heat-sensitive SKUs</option>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <Slider label="Change in demand" value={sc.surgePct} onChange={(v) => set('surgePct', v)} min={-30} max={100} step={5} fmt={(v) => `${v > 0 ? '+' : ''}${v}%`} disabled={sc.surgeCat === 'NONE'} />
              <div className="mt-1">
                <Seg value={sc.surgeHubs} onChange={(v) => set('surgeHubs', v)} options={[{ v: 'ALL', l: 'All hubs' }, { v: 'NORTH', l: 'North only' }]} />
              </div>
            </div>
            <div className="rule-dash pt-3">
              <div className="kicker mb-1">Hub throughput loss</div>
              <select className="field w-full" value={sc.hub} onChange={(e) => set('hub', e.target.value)}>
                <option value="NONE">No hub disruption</option>
                <option value="ALL">Every hub</option>
                {HUBS.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
              <Slider label="Dispatch capacity lost" value={sc.hubLoss} onChange={(v) => set('hubLoss', v)} min={0} max={90} step={5} fmt={(v) => `${v}%`} disabled={sc.hub === 'NONE'} />
              <Slider label="For how long" value={sc.hubDays} onChange={(v) => set('hubDays', v)} min={1} max={30} fmt={(v) => `${v} d`} disabled={sc.hub === 'NONE'} />
            </div>
            <div className="rule-dash pt-3 space-y-2">
              <div className="kicker">Horizon and responses</div>
              <Seg value={sc.horizon} onChange={(v) => set('horizon', v)} options={[14, 30, 45].map((h) => ({ v: h, l: `${h} days` }))} />
              <label className="flex items-start gap-2 text-[13.5px]">
                <input type="checkbox" className="mt-1" checked={sc.expedite} onChange={(e) => set('expedite', e.target.checked)} />
                <span>
                  <b>Expedite</b> open POs for pairs the shock hurts (40% faster, premium freight)
                </span>
              </label>
              <label className="flex items-start gap-2 text-[13.5px]">
                <input type="checkbox" className="mt-1" checked={sc.prebuild} onChange={(e) => set('prebuild', e.target.checked)} />
                <span>
                  <b>Pre-build</b>: place an express order today where the shocked run stocks out
                </span>
              </label>
            </div>
          </div>
        </Sheet>

        <div className="grid gap-6 content-start min-w-0">
          <Sheet kicker="Outcome" title="Baseline vs shocked" tone="pink">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Stat label="Lost sales" value={inr(t.shockRev)} sub={`baseline ${inr(t.baseRev)}`} tone="var(--pink-ink)" />
              <Stat label="Pairs with stock-outs" value={`${t.baseOut} → ${t.shockOut}`} sub={`of ${states.length}`} />
              <Stat label="Fill rate" value={pct(t.shockFill, 1)} sub={`baseline ${pct(t.baseFill, 1)}`} />
              <Stat label="Response cost" value={inr(t.cost)} sub={recovered > 0 ? `recovers ${inr(recovered)}` : sc.expedite || sc.prebuild ? 'nothing to recover' : 'no responses on'} tone="var(--blue-ink)" />
            </div>
            <div className="mt-4">
              <div className="kicker mb-1">Network fill rate by day</div>
              <Plot height={170} x={[0, H - 1]} y={[ymin, 1]} xTicks={[0, 7, 14, 21, 28, 35, 42].filter((k) => k < H).map((k) => ({ v: k, label: `d${k}` }))} yTickCount={3} yFmt={(v) => `${(v * 100).toFixed(0)}%`} pad={{ l: 40 }}>
                {({ sx, sy }) => (
                  <g>
                    <path d={linePath(xs.map((x) => [x.k, x.base]), sx, sy)} fill="none" stroke="var(--blue)" strokeWidth="2" />
                    <path d={linePath(xs.map((x) => [x.k, x.shock]), sx, sy)} fill="none" stroke="var(--pink-ink)" strokeWidth="2.4" />
                  </g>
                )}
              </Plot>
              <div className="flex gap-4 text-[12px] text-ink-2">
                <span><b className="text-blue">━</b> baseline</span>
                <span><b className="text-pink-ink">━</b> shocked{sc.expedite || sc.prebuild ? ' + responses' : ''}</span>
              </div>
            </div>
          </Sheet>
          <section className="grid gap-6 md:grid-cols-2">
            <Sheet kicker="Lost sales by category" title="Pink = shocked · dots = baseline">
              <HBars rows={catRows} max={catMax} fmt={inr} />
            </Sheet>
            <Sheet kicker="Lost sales by hub" title="Pink = shocked · dots = baseline">
              <HBars rows={hubRows} max={hubMax} fmt={inr} />
            </Sheet>
          </section>
        </div>
      </section>

      <Sheet kicker="Hardest hit" title="Pairs that lose the most to this shock">
        <div className="scroll-x">
          <table className="press-table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Hub</th>
                <th>Today</th>
                <th>Why</th>
                <th className="r">Lost units</th>
                <th className="r">Extra lost sales</th>
              </tr>
            </thead>
            <tbody>
              {res.rows.slice(0, 15).map((r) => (
                <tr key={r.st.s} className="clickable" onClick={() => open(r.st.s, 'runway')}>
                  <td>{r.st.p.name}</td>
                  <td>{r.st.h.short}</td>
                  <td>
                    <Chip status={r.st.status} />
                  </td>
                  <td className="text-[12.5px] text-ink-2">
                    {[r.delay ? `+${r.delay} d supply` : null, r.mult !== 1 ? `${r.mult > 1 ? '+' : ''}${Math.round((r.mult - 1) * 100)}% demand` : null, r.hubOut ? `${hubById[r.st.h.id].short} capacity` : null].filter(Boolean).join(' · ') || 'already short'}
                  </td>
                  <td className="r">
                    {num(r.baseLost)} → {num(r.lost)}
                  </td>
                  <td className="r">{inr(r.extraRev)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-2 text-[11.5px] text-ink-2">
          Each pair replenishes with SCOUT’s 95% reorder point during the run. Hub throughput loss caps daily dispatch at (1 − loss) × 125% of normal demand; freight cannot buy that capacity back, so expediting helps supply shocks far more than hub outages.
        </div>
      </Sheet>
    </div>
  );
}
