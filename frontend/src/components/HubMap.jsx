import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip } from 'react-leaflet';
import { Fragment, useMemo } from 'react';
import { HUBS, SUPPLIERS } from '../engine/catalog.js';
import { inr } from '../engine/format.js';

const BOUNDS = [
  [8.2, 68.6],
  [31.6, 89.6],
];

export function hubSummary(states) {
  const m = Object.fromEntries(HUBS.map((h) => [h.id, { h, atRisk: 0, capital: 0, out: 0, critical: 0, excess: 0, expiry: 0, reorder: 0, healthy: 0, n: 0 }]));
  for (const st of states) {
    const x = m[st.h.id];
    x.atRisk += st.revAtRisk;
    x.capital += st.capital;
    x[st.status]++;
    x.n++;
  }
  return m;
}

/**
 * Two inks per hub: a blue disc for stock value, a pink disc for revenue at risk,
 * printed slightly out of register so the overlap reads violet.
 */
export function HubMap({ states, height = 380, transfers = [], supplierLinks = null, showSuppliers = false, selectedHub, onHub }) {
  const sum = useMemo(() => hubSummary(states), [states]);
  const maxCap = Math.max(...Object.values(sum).map((x) => x.capital), 1);
  const maxRisk = Math.max(...Object.values(sum).map((x) => x.atRisk), 1);
  return (
    <div className="relative border-[1.5px] border-ink rounded-[3px] overflow-hidden" style={{ height }}>
      <MapContainer bounds={BOUNDS} scrollWheelZoom={false} zoomSnap={0.25} style={{ height: '100%', width: '100%' }} attributionControl>
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          className="tiles-riso"
          maxZoom={12}
        />
        {transfers.map((t, i) => (
          <Polyline
            key={`t${i}`}
            positions={[
              [t.from.h.lat, t.from.h.lon],
              [t.to.h.lat, t.to.h.lon],
            ]}
            pathOptions={{ color: 'var(--pink)', weight: 1.5 + Math.min(5, Math.sqrt(t.net / 4000)), opacity: 0.85, dashArray: '6 5' }}
          >
            <Tooltip className="press-tip" sticky>
              <b>{t.p.name}</b>
              <br />
              {t.from.h.short} → {t.to.h.short}: {t.qty.toLocaleString('en-IN')} u · {Math.round(t.km)} km · net {inr(t.net)}
            </Tooltip>
          </Polyline>
        ))}
        {supplierLinks?.map((l, i) => (
          <Polyline key={`s${i}`} positions={[l.from, l.to]} pathOptions={{ color: 'var(--blue)', weight: 1.2 + l.w * 4, opacity: 0.75 }} />
        ))}
        {showSuppliers &&
          SUPPLIERS.map((s) => (
            <CircleMarker key={s.id} center={[s.lat, s.lon]} radius={4.5} pathOptions={{ color: 'var(--ink)', weight: 1.5, fillColor: 'var(--card)', fillOpacity: 1 }}>
              <Tooltip className="press-tip">
                <b>{s.name}</b>
                <br />
                {s.city}
              </Tooltip>
            </CircleMarker>
          ))}
        {HUBS.map((h) => {
          const x = sum[h.id];
          const rb = 7 + 15 * Math.sqrt(x.capital / maxCap);
          const rp = 3 + 17 * Math.sqrt(x.atRisk / maxRisk);
          const sel = selectedHub === h.id;
          return (
            <Fragment key={h.id}>
              <CircleMarker center={[h.lat, h.lon]} radius={rb} pathOptions={{ color: 'var(--blue)', weight: 0, fillColor: 'var(--blue)', fillOpacity: 0.55, className: 'blend-multiply' }} />
              <CircleMarker
                center={[h.lat - 0.18, h.lon + 0.2]}
                radius={rp}
                pathOptions={{ color: sel ? 'var(--ink)' : 'var(--pink)', weight: sel ? 2.5 : 0, fillColor: 'var(--pink)', fillOpacity: 0.7, className: 'blend-multiply' }}
              />
              <CircleMarker
                center={[h.lat, h.lon]}
                radius={Math.max(rb, rp) + 3}
                pathOptions={{ color: 'transparent', weight: 0, fillOpacity: 0 }}
                eventHandlers={onHub ? { click: () => onHub(h.id) } : undefined}
              >
                <Tooltip className="press-tip" direction="top">
                  <b>{h.name}</b>
                  <br />
                  Revenue at risk {inr(x.atRisk)} · stock {inr(x.capital)}
                  <br />
                  {x.out + x.critical} critical · {x.reorder} reorder · {x.excess + x.expiry} excess/expiry · {x.healthy} healthy
                </Tooltip>
              </CircleMarker>
            </Fragment>
          );
        })}
      </MapContainer>
      <div className="absolute left-2 bottom-2 z-[400] sheet flat px-2 py-1.5 text-[11px] font-mono flex flex-col gap-0.5 pointer-events-none">
        <span className="flex items-center gap-1.5">
          <i className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: 'var(--blue)', opacity: 0.7 }} /> stock value
        </span>
        <span className="flex items-center gap-1.5">
          <i className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: 'var(--pink)' }} /> revenue at risk
        </span>
        {transfers.length > 0 && <span className="flex items-center gap-1.5">┄ transfer</span>}
      </div>
    </div>
  );
}
