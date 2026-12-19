import { useMemo, useState } from 'react';
import { Chip, Sheet, Stat, Tag } from './ui.jsx';
import { HubMap } from './HubMap.jsx';
import { CATEGORIES } from '../engine/catalog.js';
import { FREIGHT_PER_TONNE_KM, HANDLING_PER_UNIT, ROAD_KM_PER_DAY } from '../engine/rebalance.js';
import { days, inr, num } from '../engine/format.js';

export default function TransfersView({ ctx }) {
  const { transfers, states, open, kpis } = ctx;
  const [cat, setCat] = useState('ALL');
  const list = useMemo(() => transfers.filter((t) => cat === 'ALL' || t.p.category === cat), [transfers, cat]);
  const net = list.reduce((a, t) => a + t.net, 0);
  const cost = list.reduce((a, t) => a + t.cost, 0);
  const units = list.reduce((a, t) => a + t.qty, 0);
  const capital = list.reduce((a, t) => a + t.qty * t.p.cost, 0);
  const rescued = new Set(list.map((t) => t.to.s)).size;
  const excessLeft = kpis.excessValue - capital;

  return (
    <div className="grid gap-6 grid-cols-[minmax(0,1fr)]">
      <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-start">
        <div>
          <div className="kicker">Lateral transfers · same SKU, hub to hub</div>
          <h2 className="font-display font-extrabold text-[32px] sm:text-[42px] leading-[0.95] tracking-[-0.03em] mt-2">
            Move <span className="text-blue-ink">{num(units)}</span> units that are sitting idle to <span className="text-pink-ink">{rescued}</span> shelves about to empty
          </h2>
          <p className="mt-3 text-ink-2 max-w-xl">
            A hub gives only what it holds beyond its own forecast over its resupply window plus three weeks and its safety stock. A hub receives only if it will run short before its own purchase order lands, and only when the truck arrives first. Every move pays for its freight.
          </p>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Stat label="Net value" value={inr(net)} tone="var(--green)" />
            <Stat label="Freight + handling" value={inr(cost)} />
            <Stat label="Moves" value={list.length} />
            <Stat label="Excess left over" value={inr(Math.max(0, excessLeft))} sub="no taker nearby" />
          </div>
          <div className="mt-4">
            <select className="field" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
              <option value="ALL">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
        <Sheet kicker="Transfer map" title="Pink dashes = trucks to send" pad={false}>
          <div className="p-3">
            <HubMap states={states} transfers={list} height={400} />
          </div>
        </Sheet>
      </section>

      <Sheet kicker="Transfer plan" title={`${list.length} moves, best first`}>
        {list.length === 0 ? (
          <div className="text-sm text-ink-2">No transfer pays for itself in this category today.</div>
        ) : (
          <div className="scroll-x">
            <table className="press-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>From</th>
                  <th>To</th>
                  <th className="r">Units</th>
                  <th className="r">Road</th>
                  <th className="r">Transit</th>
                  <th className="r">Freight / unit</th>
                  <th className="r">Value</th>
                  <th className="r">Net</th>
                </tr>
              </thead>
              <tbody>
                {list.map((t, i) => (
                  <tr key={i} className="clickable" onClick={() => open(t.to.s, 'runway')}>
                    <td>
                      <div>{t.p.name}</div>
                      <div className="text-[11.5px] text-ink-2">{t.p.category}</div>
                    </td>
                    <td>
                      <div>{t.from.h.short}</div>
                      <Chip status={t.from.status} label={`${t.from.cover.toFixed(0)} d cover`} />
                    </td>
                    <td>
                      <div>{t.to.h.short}</div>
                      <Chip status={t.to.status} label={t.to.runway == null ? 'ok' : `dry in ${days(t.to.runway)}`} />
                    </td>
                    <td className="r">{num(t.qty)}</td>
                    <td className="r">{num(t.km)} km</td>
                    <td className="r">{t.days} d</td>
                    <td className="r">{inr(t.perUnit)}</td>
                    <td className="r">{inr(t.value)}</td>
                    <td className="r">
                      <Tag color="var(--green)">{inr(t.net)}</Tag>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-2 text-[11.5px] text-ink-2">
          Road distance = great-circle × 1.28; transit = 1 day + {ROAD_KM_PER_DAY} km/day; freight ₹{FREIGHT_PER_TONNE_KM}/tonne-km part-load plus ₹{HANDLING_PER_UNIT}/unit handling. Value = margin on sales the receiving hub would otherwise lose (weighted by its stock-out probability) + 30 days of holding cost avoided at the sender.
        </div>
      </Sheet>
    </div>
  );
}
