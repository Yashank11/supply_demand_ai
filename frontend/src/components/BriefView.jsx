import { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { Chip } from './ui.jsx';
import { CreatorLinks } from './Chrome.jsx';
import { CREATOR } from '../config/creator.js';
import { KINDS } from '../engine/actions.js';
import { STATUS, STATUS_ORDER } from '../engine/inventory.js';
import { dayLabel, inr, longDate, num, pct } from '../engine/format.js';
import { festivalDesk, headline } from '../engine/insights.js';

export default function BriefView({ ctx }) {
  const { base, states, kpis, actions, transfers, today, fc, weather } = ctx;
  const head = useMemo(() => headline(states, base.sst, today), [states, base, today]);
  const fests = useMemo(() => festivalDesk(base, today, 3), [base, today]);
  const sups = Object.values(base.sst).sort((a, b) => b.risk - a.risk).slice(0, 4);
  const [issued] = useState(() => new Date());
  const issuedStr = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false }).format(issued);

  return (
    <div className="max-w-4xl mx-auto">
      <div className="no-print flex justify-between items-center gap-3 mb-4 flex-wrap">
        <div className="text-ink-2 text-[14px]">A one-page broadsheet for the morning stand-up. Prints in two inks.</div>
        <button type="button" className="btn hot" onClick={() => window.print()}>
          <Printer size={15} className="inline -mt-0.5 mr-1" /> Print or save as PDF
        </button>
      </div>
      <article className="sheet pink bg-card p-5 sm:p-8">
        <header className="border-b-[3px] border-double border-ink pb-3">
          <div className="flex justify-between items-center kicker gap-2 flex-wrap">
            <span>Edition No. {fc.world.D} · Morning brief</span>
            <span>
              Issued {issuedStr} IST · data to {longDate(today - 1)}
            </span>
          </div>
          <div className="riso-title text-[64px] sm:text-[78px] mt-2">SCOUT</div>
          <div className="font-display font-semibold text-ink-2">The Demand &amp; Supply Press · {longDate(today)}</div>
        </header>

        <section className="mt-5 grid sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-6">
          <div>
            <h2 className="font-display font-extrabold text-[28px] leading-[1] tracking-tight">{head.head}</h2>
            <p className="mt-2 text-[14.5px] text-ink-2">{head.stand}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-[13px]">
            <div>
              <div className="kicker">Network health</div>
              <div className="font-display font-extrabold text-[26px]">{pct(kpis.health, 0)}</div>
            </div>
            <div>
              <div className="kicker">Fill rate 28 d</div>
              <div className="font-display font-extrabold text-[26px]">{pct(kpis.fill28, 1)}</div>
            </div>
            <div>
              <div className="kicker">Sales at risk</div>
              <div className="font-display font-extrabold text-[22px] text-pink-ink">{inr(kpis.atRisk)}</div>
            </div>
            <div>
              <div className="kicker">Excess stock</div>
              <div className="font-display font-extrabold text-[22px] text-blue-ink">{inr(kpis.excessValue)}</div>
            </div>
          </div>
        </section>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {STATUS_ORDER.map((k) => (
            <Chip key={k} status={k} label={`${STATUS[k].short} ${kpis.counts[k]}`} />
          ))}
        </div>

        <section className="mt-6">
          <div className="kicker border-b-[1.5px] border-ink pb-1">Today’s actions · top 10 of {actions.length} · {inr(actions.reduce((a, x) => a + x.net, 0))} net in the queue</div>
          <div className="overflow-x-auto">
            <table className="press-table mt-1">
              <tbody>
                {actions.slice(0, 10).map((a, i) => (
                  <tr key={i}>
                    <td className="font-mono text-[11px] text-ink-2 w-6">{String(i + 1).padStart(2, '0')}</td>
                    <td className="whitespace-nowrap">
                      <span className="chip" style={{ background: KINDS[a.kind].tone, color: '#1d1b26' }}>
                        {KINDS[a.kind].label}
                      </span>
                    </td>
                    <td>{a.title}</td>
                    <td className="r font-semibold">{inr(a.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-6 grid sm:grid-cols-2 gap-6">
          <div>
            <div className="kicker border-b-[1.5px] border-ink pb-1">Transfers · {transfers.length} proposed</div>
            <ul className="mt-2 space-y-1 text-[13px]">
              {transfers.slice(0, 5).map((t, i) => (
                <li key={i}>
                  {num(t.qty)} × {t.p.name}: <b>{t.from.h.short} → {t.to.h.short}</b> · {num(t.km)} km · net {inr(t.net)}
                </li>
              ))}
              {!transfers.length && <li className="text-ink-2">None pay for their freight today.</li>}
            </ul>
          </div>
          <div>
            <div className="kicker border-b-[1.5px] border-ink pb-1">Supplier watch</div>
            <ul className="mt-2 space-y-1 text-[13px]">
              {sups.map((s) => (
                <li key={s.sup.id}>
                  <b>{s.sup.name}</b> · risk {s.risk.toFixed(0)} · OTIF {pct(s.otif, 0)} vs {pct(s.sup.otif, 0)} contract · {s.lateOpen.length} late POs
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="kicker border-b-[1.5px] border-ink pb-1">Calendar</div>
            <ul className="mt-2 space-y-1 text-[13px]">
              {fests.map((f) => (
                <li key={f.iso}>
                  <b>{f.name}</b> · {dayLabel(f.day)} · {f.lifts.filter((l) => l.learned > 1.05).map((l) => `${l.c.replace('Pharmaceuticals', 'Pharma')} ×${l.learned.toFixed(2)}`).join(', ') || 'little lift'}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="kicker border-b-[1.5px] border-ink pb-1">How far to trust it</div>
            <p className="mt-2 text-[13px]">
              Held-out WAPE <b>{pct(base.heldOut.wape, 1)}</b>; P10–P90 bands cover <b>{pct(base.heldOut.coverage, 0)}</b> of actuals (target 80%). Weather: {weather?.data ? 'live Open-Meteo for 16 days, then climatology' : 'climatology'}. Supplier lead times and OTIF are measured from {base.world.pos.length.toLocaleString('en-IN')} purchase orders.
            </p>
          </div>
        </section>

        <footer className="mt-8 pt-3 border-t-[3px] border-double border-ink text-[12.5px] text-ink-2">
          <div className="flex flex-wrap justify-between gap-3">
            <div>
              <div className="font-display font-bold text-ink text-[14px]">Prepared with SCOUT · designed &amp; built by {CREATOR.name}</div>
              <div>{CREATOR.focus}</div>
              <CreatorLinks className="mt-1" />
            </div>
            <div className="max-w-xs">Seeded synthetic warehouse; supplier names are invented. Figures are reproducible from the same date.</div>
          </div>
        </footer>
      </article>
    </div>
  );
}
