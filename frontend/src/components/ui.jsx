import { STATUS } from '../engine/inventory.js';
import { HUBS, PRODUCTS, CATEGORIES } from '../engine/catalog.js';

export function Sheet({ title, kicker, right, children, className = '', tone = '', pad = true, id }) {
  return (
    <section id={id} className={`sheet ${tone} ${className} min-w-0`}>
      {(title || kicker || right) && (
        <header className="flex flex-wrap items-start justify-between gap-2 px-4 pt-3 pb-2 border-b-[1.5px] border-ink/90">
          <div className="min-w-0">
            {kicker && <div className="kicker">{kicker}</div>}
            {title && <h2 className="font-display font-extrabold text-[19px] leading-tight tracking-tight">{title}</h2>}
          </div>
          {right && <div className="flex items-center gap-2 flex-wrap min-w-0 max-w-full">{right}</div>}
        </header>
      )}
      <div className={pad ? 'p-4' : ''}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub, tone, big = false }) {
  return (
    <div className="min-w-0">
      <div className="kicker">{label}</div>
      <div className={`font-display font-extrabold tnum leading-none mt-1 ${big ? 'text-[40px]' : 'text-[28px]'}`} style={tone ? { color: tone } : undefined}>
        {value}
      </div>
      {sub && <div className="text-[12.5px] text-ink-2 mt-1">{sub}</div>}
    </div>
  );
}

export function Chip({ status, label }) {
  const s = STATUS[status];
  return (
    <span className="chip">
      <i style={{ background: s?.color || 'var(--mute)' }} />
      {label || s?.short || status}
    </span>
  );
}

export function Tag({ children, color = 'var(--ink)', fill = false }) {
  return (
    <span className="chip" style={fill ? { background: color, color: '#1d1b26' } : { borderColor: color, color }}>
      {children}
    </span>
  );
}

export function Seg({ value, onChange, options, size }) {
  return (
    <div className="seg" role="group">
      {options.map((o) => (
        <button key={o.v} type="button" aria-pressed={value === o.v} onClick={() => onChange(o.v)} style={size ? { fontSize: size } : undefined} title={o.title}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

export function Meter({ value, color = 'var(--pink)', max = 1, h = 8 }) {
  const w = Math.max(0, Math.min(1, value / max)) * 100;
  return (
    <div className="w-full rounded-full border-[1.2px] border-ink overflow-hidden bg-card" style={{ height: h }}>
      <div style={{ width: `${w}%`, height: '100%', background: color }} />
    </div>
  );
}

export function Empty({ children }) {
  return <div className="text-ink-2 text-sm italic py-6 text-center">{children}</div>;
}

export function SeriesPicker({ sel, setSel, compact = false }) {
  return (
    <div className="flex flex-wrap gap-2 items-center">
      <select className="field max-w-[260px]" value={sel.p} onChange={(e) => setSel({ ...sel, p: e.target.value })} aria-label="Product">
        {CATEGORIES.map((c) => (
          <optgroup key={c} label={c}>
            {PRODUCTS.filter((p) => p.category === c).map((p) => (
              <option key={p.id} value={p.id}>
                {compact ? p.name : `${p.name} · ${p.id}`}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <select className="field" value={sel.h} onChange={(e) => setSel({ ...sel, h: e.target.value })} aria-label="Hub">
        {HUBS.map((h) => (
          <option key={h.id} value={h.id}>
            {h.short}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Tiny markdown: **bold**, `code`, bullet lines and paragraphs. */
export function Md({ text }) {
  const blocks = String(text).split(/\n{2,}/);
  const inline = (s, k) =>
    s.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((t, i) =>
      t.startsWith('**') ? <strong key={`${k}-${i}`}>{t.slice(2, -2)}</strong> : t.startsWith('`') ? <code key={`${k}-${i}`}>{t.slice(1, -1)}</code> : t,
    );
  return (
    <div className="md">
      {blocks.map((b, i) => {
        const lines = b.split('\n');
        if (lines.every((l) => /^\s*[-•]\s/.test(l)))
          return (
            <ul key={i}>
              {lines.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\s*[-•]\s/, ''), `${i}-${j}`)}</li>
              ))}
            </ul>
          );
        return (
          <p key={i}>
            {lines.map((l, j) => (
              <span key={j}>
                {j > 0 && <br />}
                {inline(l, `${i}-${j}`)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

export function GithubIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.37-3.87-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.7 5.4-5.27 5.69.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

export function LinkedinIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.95v5.66H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z" />
    </svg>
  );
}
