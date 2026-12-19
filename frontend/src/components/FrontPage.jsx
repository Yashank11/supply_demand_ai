import { useMemo } from 'react';
import { ArrowRight, CloudRain, Snowflake, ThermometerSun } from 'lucide-react';
import { Chip, Sheet, Stat, Tag } from './ui.jsx';
import { HubMap } from './HubMap.jsx';
import { STATUS, STATUS_ORDER } from '../engine/inventory.js';
import { KINDS } from '../engine/actions.js';
import { dayLabel, inr, pct, signedPct } from '../engine/format.js';
import { festivalDesk, headline, weatherAlerts } from '../engine/insights.js';

export default function FrontPage({ ctx }) {
  const { base, fc, states, kpis, actions, transfers, weather, open, setView, today } = ctx;
  const head = useMemo(() => headline(states, base.sst, today), [states, base, today]);
  const fests = useMemo(() => festivalDesk(base, today, 4), [base, today]);
  const alerts = useMemo(() => weatherAlerts(base, fc, weather?.data), [base, fc, weather]);
  const sups = useMemo(() => Object.values(base.sst).sort((a, b) => b.risk - a.risk).slice(0, 4), [base]);
  const total = states.length;
  const dFill = kpis.fill28 - kpis.fillPrev;

  return (
    <div className="grid gap-6 grid-cols-[minmax(0,1fr)]">
      {/* Lead story */}
      <section className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start">
        <div className="min-w-0">
          <div className="kicker flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-pink" /> Lead story · {dayLabel(today)}
          </div>
          <h2 className="font-display font-extrabold text-[34px] sm:text-[46px] leading-[0.95] tracking-[-0.03em] mt-2 text-balance">{head.head}</h2>
          <p className="mt-3 text-[16px] text-ink-2 max-w-2xl">{head.stand}</p>
          {head.st && (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className="btn hot" onClick={() => open(head.st.s, 'runway')}>
                See its runway <ArrowRight size={14} className="inline -mt-0.5" />
              </button>
              <button type="button" className="btn" onClick={() => open(head.st.s, 'forecast')}>
                Its forecast
              </button>
              <button type="button" className="btn ghost" onClick={() => setView('transfers')}>
                {transfers.length} transfers proposed
              </button>
            </div>
          )}
        </div>
        <div className="sheet pink p-4 grid grid-cols-2 gap-4">
          <Stat big label="Network health" value={pct(kpis.health, 0)} sub="revenue-weighted status score" tone={kpis.health > 0.85 ? 'var(--green)' : 'var(--orange)'} />
          <Stat big label="Fill rate · 28 d" value={pct(kpis.fill28, 1)} sub={`${signedPct(dFill)} vs prior 28 d`} />
          <Stat label="Sales at risk" value={inr(kpis.atRisk)} sub="expected shortfall before resupply" tone="var(--pink-ink)" />
          <Stat label="Stock + pipeline" value={inr(kpis.capital)} sub={`${inr(kpis.excessValue)} is excess`} tone="var(--blue-ink)" />
        </div>
      </section>

      {/* Status ribbon */}
      <section aria-label="Status of all SKU-hub pairs">
        <div className="flex items-baseline justify-between gap-2 flex-wrap">
          <div className="kicker">All {total} SKU × hub pairs, by status</div>
          <button type="button" className="kicker underline decoration-dashed hover:text-pink-ink" onClick={() => setView('runway')}>
            open the runway matrix →
          </button>
        </div>
        <div className="mt-2 flex h-9 border-[1.5px] border-ink rounded-[3px] overflow-hidden">
          {STATUS_ORDER.map((k) =>
            kpis.counts[k] ? (
              <div key={k} className="h-full flex items-center justify-center text-[11px] font-mono text-[#1d1b26] border-r border-ink last:border-r-0 overflow-hidden" style={{ width: `${(kpis.counts[k] / total) * 100}%`, background: STATUS[k].color }} title={`${STATUS[k].label}: ${kpis.counts[k]}`}>
                {kpis.counts[k] / total > 0.05 ? `${STATUS[k].short} ${kpis.counts[k]}` : kpis.counts[k]}
              </div>
            ) : null,
          )}
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Sheet kicker="Two-ink map" title="Where stock sits, where sales are at risk" pad={false}>
          <div className="p-3">
            <HubMap states={states} transfers={transfers.slice(0, 12)} height={420} onHub={() => setView('runway')} />
          </div>
        </Sheet>
        <Sheet kicker="Action queue" title={`${actions.length} priced decisions`} tone="pink" right={<Tag color="var(--ink-2)">ranked by urgency, then net ₹</Tag>} pad={false}>
          <ol className="divide-y divide-dashed divide-rule">
            {actions.slice(0, 7).map((a, i) => (
              <li key={i}>
                <button type="button" className="w-full text-left px-4 py-2.5 hover:bg-yellow/25 grid grid-cols-[auto_minmax(0,1fr)_auto] gap-3 items-start" onClick={() => open(a.st.s, a.kind === 'transfer' ? 'transfers' : 'runway')}>
                  <span className="font-mono text-[11px] mt-1 w-5 text-ink-2">{String(i + 1).padStart(2, '0')}</span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 flex-wrap">
                      <span className="chip" style={{ background: KINDS[a.kind].tone, color: '#1d1b26' }}>
                        {KINDS[a.kind].label}
                      </span>
                      <Chip status={a.st.status} />
                    </span>
                    <span className="block font-semibold mt-1 leading-snug">{a.title}</span>
                    <span className="block text-[12.5px] text-ink-2 leading-snug mt-0.5">{a.detail}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-display font-extrabold tnum text-[17px]">{inr(a.net)}</span>
                    <span className="kicker !text-[9px]">net</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <div className="px-4 py-2.5 border-t-[1.5px] border-ink flex justify-between items-center gap-2 flex-wrap">
            <span className="text-[12.5px] text-ink-2">
              Total net value of the queue: <b className="text-ink">{inr(actions.reduce((s, a) => s + a.net, 0))}</b>
            </span>
            <button type="button" className="btn" onClick={() => setView('brief')}>
              Print the brief
            </button>
          </div>
        </Sheet>
      </section>

      <section className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        <Sheet kicker="Festival desk · learned from two years of sales" title="What the calendar will do">
          <div className="space-y-4">
            {fests.map((f) => (
              <div key={f.iso}>
                <div className="flex items-baseline justify-between gap-2">
                  <div className="font-display font-bold text-[16px]">{f.name}</div>
                  <div className="font-mono text-[11px] text-ink-2">
                    {dayLabel(f.day)} · in {f.inDays} d
                  </div>
                </div>
                <div className="mt-1.5 grid grid-cols-5 gap-1">
                  {f.lifts.map((l) => (
                    <div key={l.c} className="text-center" title={`Learned ×${l.learned.toFixed(2)} · simulator truth ×${l.truth.toFixed(2)}`}>
                      <div className="h-10 border-[1.2px] border-ink rounded-sm bg-card relative overflow-hidden">
                        <div className="absolute bottom-0 inset-x-0" style={{ height: `${Math.min(100, Math.max(4, (l.learned - 0.7) * 45))}%`, background: l.learned >= 1 ? 'var(--pink)' : 'var(--blue)' }} />
                      </div>
                      <div className="font-mono text-[10.5px] mt-0.5 tnum">×{l.learned.toFixed(2)}</div>
                      <div className="text-[10px] text-ink-2 truncate">{l.c.replace('Pharmaceuticals', 'Pharma')}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Sheet>
        <Sheet kicker={weather?.data ? 'Weather desk · Open-Meteo 16-day' : 'Weather desk · climatology'} title="Weather that moves demand">
          {!weather?.data ? (
            <div className="text-sm text-ink-2">Live weather is unavailable, so forecasts use city climatology. Retry from the chip in the masthead.</div>
          ) : alerts.length === 0 ? (
            <div className="text-sm text-ink-2">No heavy rain, heat or cold spells in the next 16 days that move demand.</div>
          ) : (
            <ul className="space-y-2.5">
              {alerts.slice(0, 7).map((a, i) => (
                <li key={i} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2.5">
                  <span className="mt-0.5" style={{ color: a.kind === 'rain' ? 'var(--blue)' : a.kind === 'heat' ? 'var(--orange)' : 'var(--purple)' }}>
                    {a.kind === 'rain' ? <CloudRain size={18} /> : a.kind === 'heat' ? <ThermometerSun size={18} /> : <Snowflake size={18} />}
                  </span>
                  <span>
                    <span className="font-semibold">{a.text}</span> <span className="font-mono text-[11px] text-ink-2">· {dayLabel(a.day)}</span>
                    <span className="block text-[12.5px] text-ink-2">{a.impact}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 text-[11.5px] text-ink-2 rule-dash pt-2">Effects are sized with the forecast model’s own fitted coefficients, then fed into every forecast for the next 16 days.</div>
        </Sheet>
        <Sheet kicker="Supplier watch · measured from POs" title="Who is slipping" right={<button type="button" className="btn ghost !text-[12px]" onClick={() => setView('suppliers')}>all 12 →</button>}>
          <div className="space-y-3">
            {sups.map((s) => (
              <div key={s.sup.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-center">
                <div className="min-w-0">
                  <div className="font-semibold truncate">{s.sup.name}</div>
                  <div className="text-[12px] text-ink-2">
                    OTIF {pct(s.otif, 0)} (contract {pct(s.sup.otif, 0)}) · lead {s.meanLead.toFixed(1)} ± {s.sdLead.toFixed(1)} d · {s.lateOpen.length} late PO{s.lateOpen.length === 1 ? '' : 's'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-display font-extrabold text-[22px] tnum" style={{ color: s.tier === 'high' ? 'var(--red)' : s.tier === 'moderate' ? 'var(--orange)' : 'var(--green)' }}>
                    {s.risk.toFixed(0)}
                  </div>
                  <div className="kicker !text-[9px]">risk</div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 rule-dash pt-2 text-[12.5px]">
            Forecast desk: global ridge holds <b>{pct(1 - base.heldOut.wape, 1)}</b> accuracy (WAPE {pct(base.heldOut.wape, 1)}) on held-out 28-day windows; bands cover <b>{pct(base.heldOut.coverage, 0)}</b> of actuals (target 80%).{' '}
            <button type="button" className="underline decoration-dashed hover:text-pink-ink" onClick={() => setView('bench')}>
              Model desk →
            </button>
          </div>
        </Sheet>
      </section>
    </div>
  );
}
