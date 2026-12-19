import { useWidth } from '../engine/hooks.js';

export function niceTicks(lo, hi, n = 4) {
  if (!(hi > lo)) return [lo];
  const span = hi - lo;
  const step0 = span / n;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0) || mag * 10;
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}

export const compactNum = (v) => {
  const a = Math.abs(v);
  if (a >= 1e7) return `${(v / 1e7).toFixed(1)}Cr`;
  if (a >= 1e5) return `${(v / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(a >= 1e4 ? 0 : 1)}k`;
  return `${Math.round(v * 10) / 10}`;
};

export function linePath(pts, sx, sy) {
  let d = '';
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (y == null || Number.isNaN(y)) continue;
    d += `${d ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`;
  }
  return d;
}
export function areaPath(xs, lo, hi, sx, sy) {
  if (!xs.length) return '';
  let d = `M${sx(xs[0]).toFixed(1)},${sy(hi[0]).toFixed(1)}`;
  for (let i = 1; i < xs.length; i++) d += `L${sx(xs[i]).toFixed(1)},${sy(hi[i]).toFixed(1)}`;
  for (let i = xs.length - 1; i >= 0; i--) d += `L${sx(xs[i]).toFixed(1)},${sy(lo[i]).toFixed(1)}`;
  return `${d}Z`;
}
export function stepPath(pts, sx, sy) {
  let d = '';
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (!d) d = `M${sx(x).toFixed(1)},${sy(y).toFixed(1)}`;
    else d += `H${sx(x).toFixed(1)}V${sy(y).toFixed(1)}`;
  }
  return d;
}

/**
 * Responsive SVG plot frame. children(scales) draws the marks.
 * xTicks: [{ v, label }]; yFmt formats y tick labels.
 */
export function Plot({ height = 240, x, y, xTicks = [], yTickCount = 4, yFmt = compactNum, children, pad: padIn, label, yLabel, defs }) {
  const [ref, w] = useWidth();
  const pad = { l: 44, r: 14, t: 12, b: 26, ...padIn };
  const iw = Math.max(10, w - pad.l - pad.r);
  const ih = Math.max(10, height - pad.t - pad.b);
  const [x0, x1] = x;
  const [y0, y1] = y;
  const sx = (v) => pad.l + ((v - x0) / (x1 - x0 || 1)) * iw;
  const sy = (v) => pad.t + ih - ((v - y0) / (y1 - y0 || 1)) * ih;
  const yt = niceTicks(y0, y1, yTickCount);
  const xt = [];
  for (const t of xTicks) {
    const px = sx(t.v);
    if (!xt.length || px - sx(xt[xt.length - 1].v) >= 46) xt.push(t);
  }
  return (
    <div ref={ref} className="w-full min-w-0">
      <svg width={w} height={height} role="img" aria-label={label} className="block overflow-visible">
        {defs && <defs>{defs}</defs>}
        {yt.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={pad.l + iw} y1={sy(v)} y2={sy(v)} stroke="var(--rule)" strokeDasharray="3 4" />
            <text x={pad.l - 6} y={sy(v) + 3.5} textAnchor="end" fontSize="10" fontFamily="var(--font-mono)" fill="var(--ink-2)">
              {yFmt(v)}
            </text>
          </g>
        ))}
        <line x1={pad.l} x2={pad.l + iw} y1={pad.t + ih} y2={pad.t + ih} stroke="var(--ink)" strokeWidth="1.5" />
        {xt.map((t, i) => (
          <g key={`${t.v}-${i}`}>
            <line x1={sx(t.v)} x2={sx(t.v)} y1={pad.t + ih} y2={pad.t + ih + 4} stroke="var(--ink)" />
            <text x={sx(t.v)} y={pad.t + ih + 16} textAnchor="middle" fontSize="10" fontFamily="var(--font-mono)" fill="var(--ink-2)">
              {t.label}
            </text>
          </g>
        ))}
        {yLabel && (
          <text x={pad.l} y={pad.t - 3} fontSize="10" fontFamily="var(--font-mono)" fill="var(--ink-2)">
            {yLabel}
          </text>
        )}
        {children({ sx, sy, w, iw, ih, pad, x0, x1, y0, y1 })}
      </svg>
    </div>
  );
}

/** Halftone pattern defs for bands. */
export function Halftone({ id, color, size = 5, r = 1.1 }) {
  return (
    <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse">
      <circle cx={size / 2} cy={size / 2} r={r} fill={color} />
    </pattern>
  );
}

export function Spark({ values, w = 90, h = 24, color = 'var(--pink)', fill = false }) {
  if (!values?.length) return null;
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  if (hi === lo) hi = lo + 1;
  const sx = (i) => (i / (values.length - 1)) * (w - 2) + 1;
  const sy = (v) => h - 2 - ((v - lo) / (hi - lo)) * (h - 4);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join('');
  return (
    <svg width={w} height={h} aria-hidden="true" className="block">
      {fill && <path d={`${d}L${w - 1},${h}L1,${h}Z`} fill={color} opacity="0.18" />}
      <path d={d} fill="none" stroke={color} strokeWidth="1.6" />
    </svg>
  );
}

/** Horizontal bars as HTML (wraps labels nicely on mobile). */
export function HBars({ rows, fmt = compactNum, max: maxIn, color = 'var(--pink)' }) {
  const max = maxIn ?? Math.max(1e-9, ...rows.map((r) => Math.abs(r.v)));
  return (
    <div className="space-y-1.5">
      {rows.map((r) => (
        <div key={r.k} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-2 text-[13px]">
          <div className="truncate" title={r.k}>
            {r.label ?? r.k}
          </div>
          <div className="h-3.5 border-[1.2px] border-ink rounded-sm bg-card overflow-hidden relative">
            {r.v2 != null && <div className="absolute inset-y-0 left-0 halftone-blue" style={{ width: `${(Math.abs(r.v2) / max) * 100}%` }} />}
            <div className="absolute inset-y-0 left-0" style={{ width: `${(Math.abs(r.v) / max) * 100}%`, background: r.color || color, opacity: r.v2 != null ? 0.85 : 1 }} />
          </div>
          <div className="font-mono text-[11.5px] tnum text-right min-w-[4.5rem]">{fmt(r.v)}</div>
        </div>
      ))}
    </div>
  );
}
