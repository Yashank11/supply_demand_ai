import { Info, Moon, RefreshCw, Sun, X } from 'lucide-react';
import { useEffect } from 'react';
import { CREATOR, PROJECT } from '../config/creator.js';
import { longDate } from '../engine/format.js';
import { GithubIcon, LinkedinIcon } from './ui.jsx';

export const VIEWS = [
  { id: 'front', n: '1', label: 'Front page' },
  { id: 'forecast', n: '2', label: 'Forecast' },
  { id: 'runway', n: '3', label: 'Runway' },
  { id: 'policy', n: '4', label: 'Policy replay' },
  { id: 'suppliers', n: '5', label: 'Suppliers' },
  { id: 'stress', n: '6', label: 'Stress test' },
  { id: 'transfers', n: '7', label: 'Transfers' },
  { id: 'bench', n: '8', label: 'Model desk' },
  { id: 'ask', n: '9', label: 'Ask SCOUT' },
  { id: 'brief', n: '0', label: 'Brief' },
];

export function Masthead({ today, edition, weather, night, setNight, onAbout, onRefreshWeather }) {
  const wxLabel =
    weather?.source === 'live' || weather?.source === 'cache'
      ? 'Live weather · Open-Meteo'
      : weather?.source === 'stale'
        ? 'Weather · cached copy'
        : weather?.source === 'climatology'
          ? 'Weather · climatology'
          : 'Weather · loading';
  const wxColor = weather?.source === 'live' || weather?.source === 'cache' ? 'var(--green)' : weather?.source ? 'var(--orange)' : 'var(--mute)';
  return (
    <header className="no-print px-4 sm:px-6 pt-4">
      <div className="flex items-center justify-between gap-3 kicker">
        <div className="flex items-center gap-2 min-w-0">
          <span className="reg" aria-hidden="true" />
          <span className="truncate">Edition No. {edition} · {longDate(today)}</span>
        </div>
        <div className="hidden md:block truncate">Books closed {longDate(today - 1)} · 23:59 IST</div>
        <span className="reg" aria-hidden="true" />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 mt-3 pb-3 border-b-[3px] border-double border-ink">
        <div className="min-w-0">
          <h1 className="riso-title text-[64px] sm:text-[88px]">SCOUT</h1>
          <div className="font-display font-semibold text-[15px] sm:text-[17px] mt-1.5 text-ink-2 tracking-tight">
            The Demand &amp; Supply Press · <span className="text-pink-ink">demand in pink</span>, <span className="text-blue-ink">supply in blue</span>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" className="chip" onClick={onRefreshWeather} title="Refresh the 16-day weather forecast">
            <i style={{ background: wxColor }} />
            {wxLabel}
            <RefreshCw size={11} />
          </button>
          <button type="button" className="btn ghost !px-2.5" onClick={() => setNight(!night)} aria-label={night ? 'Day edition' : 'Night edition'} title={night ? 'Day edition' : 'Night edition'}>
            {night ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button type="button" className="btn ghost !px-2.5" onClick={onAbout} aria-label="About SCOUT" title="About">
            <Info size={16} />
          </button>
        </div>
      </div>
    </header>
  );
}

export function Nav({ view, setView, badges = {} }) {
  return (
    <nav className="no-print sticky top-0 z-[500] bg-paper/95 backdrop-blur-[2px] border-b-[1.5px] border-ink" aria-label="Sections">
      <div className="scroll-x px-3 sm:px-5 py-2 flex gap-1">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" className="tab" aria-current={view === v.id ? 'page' : undefined} onClick={() => setView(v.id)} title={`${v.label} (key ${v.n})`}>
            <span className="n">{v.n}</span>
            {v.label}
            {badges[v.id] ? <span className="ml-1.5 font-mono text-[10px] px-1.5 py-[1px] rounded-full bg-pink text-[#1d1b26] border border-ink">{badges[v.id]}</span> : null}
          </button>
        ))}
      </div>
    </nav>
  );
}

export function CreatorLinks({ className = '' }) {
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 ${className}`}>
      <a className="inline-flex items-center gap-1.5 hover:text-pink-ink" href={`mailto:${CREATOR.email}`}>
        {CREATOR.email}
      </a>
      <a className="inline-flex items-center gap-1.5 hover:text-pink-ink" href={CREATOR.github} target="_blank" rel="noreferrer">
        <GithubIcon size={14} /> GitHub
      </a>
      <a className="inline-flex items-center gap-1.5 hover:text-pink-ink" href={CREATOR.linkedin} target="_blank" rel="noreferrer">
        <LinkedinIcon size={14} /> LinkedIn
      </a>
      <a className="inline-flex items-center gap-1.5 hover:text-pink-ink" href={CREATOR.repo} target="_blank" rel="noreferrer">
        Source code
      </a>
    </div>
  );
}

export function Footer() {
  return (
    <footer className="no-print mt-10 border-t-[3px] border-double border-ink px-4 sm:px-6 py-5 text-[13px] text-ink-2">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="font-display font-bold text-ink text-[15px]">
            Designed &amp; built by {CREATOR.name}
          </div>
          <div>{CREATOR.focus}</div>
          <CreatorLinks className="mt-2" />
        </div>
        <div className="max-w-md">
          The warehouse is synthetic and seeded, so every number here is reproducible. Weather is live from Open-Meteo; map tiles © OpenStreetMap contributors. Supplier names are invented.
        </div>
      </div>
    </footer>
  );
}

export function About({ open, onClose, base }) {
  useEffect(() => {
    if (!open) return undefined;
    const on = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [open, onClose]);
  if (!open) return null;
  const t = base?.timings;
  return (
    <div className="fixed inset-0 z-[1000] bg-ink/40 flex items-start sm:items-center justify-center p-3 overflow-y-auto" onClick={onClose} role="dialog" aria-modal="true" aria-label="About SCOUT">
      <div className="sheet pink max-w-2xl w-full bg-card press-in" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 px-5 pt-4">
          <div>
            <div className="kicker">About this edition</div>
            <div className="riso-title text-[44px] mt-1">SCOUT</div>
          </div>
          <button type="button" className="btn ghost !px-2" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="px-5 pb-5 space-y-3 text-[14.5px]">
          <p>{PROJECT.thesis}</p>
          <div className="grid sm:grid-cols-2 gap-3 text-[13.5px]">
            <div className="sheet flat p-3">
              <div className="kicker mb-1">What is measured, not asserted</div>
              <ul className="list-[square] pl-4 space-y-0.5">
                <li>Forecast error on held-out 28-day windows</li>
                <li>Band coverage (P10–P90 should hold 80%)</li>
                <li>Supplier OTIF from every purchase order</li>
                <li>Policy cost by replaying last year’s demand</li>
                <li>Drift as PSI, not a hard-coded “normal”</li>
              </ul>
            </div>
            <div className="sheet flat p-3">
              <div className="kicker mb-1">Under the hood</div>
              <div>{PROJECT.stack}</div>
              {t && (
                <div className="font-mono text-[11.5px] mt-2 text-ink-2">
                  generate {Math.round(t.generate)} ms · fit {Math.round(t.fit)} ms · calibrate {Math.round(t.calibrate)} ms
                </div>
              )}
            </div>
          </div>
          <div className="rule-dash pt-3">
            <div className="kicker">Created by</div>
            <div className="font-display font-extrabold text-[22px] leading-tight mt-0.5">{CREATOR.name}</div>
            <div className="text-ink-2">{CREATOR.focus}</div>
            <CreatorLinks className="mt-2 text-[13.5px]" />
          </div>
          <div className="text-[12px] text-ink-2">Keys: 1–9 and 0 switch sections · N toggles the night edition · Esc closes this panel.</div>
        </div>
      </div>
    </div>
  );
}

export function Loading({ msg }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-5 px-6 text-center">
      <div className="riso-title text-[72px]">SCOUT</div>
      <svg width="54" height="54" viewBox="0 0 54 54" className="roller" aria-hidden="true">
        <circle cx="27" cy="27" r="22" fill="none" stroke="var(--pink)" strokeWidth="6" strokeDasharray="40 100" />
        <circle cx="27" cy="27" r="22" fill="none" stroke="var(--blue)" strokeWidth="6" strokeDasharray="40 100" strokeDashoffset="-70" />
      </svg>
      <div className="kicker">{msg}</div>
    </div>
  );
}
