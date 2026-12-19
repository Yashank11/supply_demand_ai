import { dateOf } from './time.js';

/** Indian rupees with lakh / crore for large values. */
export function inr(x, { compact = true, sign = false } = {}) {
  if (x == null || Number.isNaN(x)) return '—';
  const s = sign && x > 0 ? '+' : x < 0 ? '−' : '';
  const a = Math.abs(x);
  if (compact && a >= 1e7) return `${s}₹${(a / 1e7).toFixed(a >= 1e8 ? 1 : 2)} Cr`;
  if (compact && a >= 1e5) return `${s}₹${(a / 1e5).toFixed(a >= 1e6 ? 1 : 2)} L`;
  return `${s}₹${Math.round(a).toLocaleString('en-IN')}`;
}
export const num = (x, d = 0) => (x == null || Number.isNaN(x) ? '—' : Number(x).toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: d }));
export const pct = (x, d = 1) => (x == null || Number.isNaN(x) ? '—' : `${(x * 100).toFixed(d)}%`);
export const signedPct = (x, d = 1) => (x == null ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x * 100).toFixed(d)}%`);

const fmt = (opts) => new Intl.DateTimeFormat('en-IN', { timeZone: 'UTC', ...opts });
const fDay = fmt({ weekday: 'short', day: 'numeric', month: 'short' });
const fShort = fmt({ day: 'numeric', month: 'short' });
const fLong = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const dayLabel = (d) => fDay.format(dateOf(d));
export const shortDate = (d) => fShort.format(dateOf(d));
export const longDate = (d) => fLong.format(dateOf(d));
export const days = (x, d = 1) => (x == null ? '—' : `${Number(x).toFixed(d)} d`);
