// Calendar: integer day numbers (UTC days since 1970-01-01), the Indian festival
// calendar with category-specific lifts, and per-hub monthly climatology.

const MS_DAY = 86400000;

export const dayOf = (iso) => Math.floor(Date.parse(iso + 'T00:00:00Z') / MS_DAY);
export const isoOf = (d) => new Date(d * MS_DAY).toISOString().slice(0, 10);
export const dateOf = (d) => new Date(d * MS_DAY);
/** Monday = 0 … Sunday = 6 */
export const dowOf = (d) => (((d + 3) % 7) + 7) % 7;
export const monthOf = (d) => dateOf(d).getUTCMonth(); // 0..11
export function doyOf(d) {
  const dt = dateOf(d);
  return Math.floor((dt - Date.UTC(dt.getUTCFullYear(), 0, 1)) / MS_DAY);
}

/** Today's calendar date in India (the warehouse closes its books at midnight IST). */
export function todayIST() {
  const iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  return dayOf(iso);
}

export const HISTORY_START = dayOf('2024-12-01');
export const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Category lifts on the festival day. "pre" = shopping ramp in days before it.
export const FEST_TYPES = {
  diwali: { pre: 10, lift: { FMCG: 1.85, Electronics: 2.6, Groceries: 1.75, Pharmaceuticals: 1.05, Industrial: 0.8 } },
  dussehra: { pre: 5, lift: { FMCG: 1.35, Electronics: 1.7, Groceries: 1.35, Pharmaceuticals: 1.0, Industrial: 0.9 } },
  xmas: { pre: 4, lift: { FMCG: 1.35, Electronics: 1.5, Groceries: 1.3, Pharmaceuticals: 1.0, Industrial: 0.8 } },
  newyear: { pre: 3, lift: { FMCG: 1.45, Electronics: 1.4, Groceries: 1.25, Pharmaceuticals: 1.0, Industrial: 0.85 } },
  holi: { pre: 3, lift: { FMCG: 1.5, Electronics: 1.1, Groceries: 1.4, Pharmaceuticals: 1.05, Industrial: 0.9 } },
  eid: { pre: 4, lift: { FMCG: 1.4, Electronics: 1.15, Groceries: 1.7, Pharmaceuticals: 1.0, Industrial: 0.95 } },
  national: { pre: 3, lift: { FMCG: 1.2, Electronics: 1.6, Groceries: 1.1, Pharmaceuticals: 1.0, Industrial: 0.9 } },
  harvest: { pre: 3, lift: { FMCG: 1.2, Electronics: 1.1, Groceries: 1.45, Pharmaceuticals: 1.0, Industrial: 0.95 } },
  rakhi: { pre: 4, lift: { FMCG: 1.35, Electronics: 1.2, Groceries: 1.3, Pharmaceuticals: 1.0, Industrial: 0.95 } },
  ganesh: { pre: 4, lift: { FMCG: 1.3, Electronics: 1.15, Groceries: 1.35, Pharmaceuticals: 1.0, Industrial: 0.9 } },
};
export const FEST_KEYS = Object.keys(FEST_TYPES);

// Lunar-calendar dates are the commonly published ones and may shift by a day.
export const FESTIVALS = [
  ['2024-12-25', 'Christmas', 'xmas'],
  ['2025-01-01', 'New Year sale', 'newyear'],
  ['2025-01-14', 'Makar Sankranti · Pongal', 'harvest'],
  ['2025-01-26', 'Republic Day sale', 'national'],
  ['2025-03-14', 'Holi', 'holi'],
  ['2025-03-31', 'Eid al-Fitr', 'eid'],
  ['2025-08-09', 'Raksha Bandhan', 'rakhi'],
  ['2025-08-15', 'Independence Day sale', 'national'],
  ['2025-08-27', 'Ganesh Chaturthi', 'ganesh'],
  ['2025-10-02', 'Dussehra', 'dussehra'],
  ['2025-10-20', 'Diwali', 'diwali'],
  ['2025-12-25', 'Christmas', 'xmas'],
  ['2026-01-01', 'New Year sale', 'newyear'],
  ['2026-01-14', 'Makar Sankranti · Pongal', 'harvest'],
  ['2026-01-26', 'Republic Day sale', 'national'],
  ['2026-03-04', 'Holi', 'holi'],
  ['2026-03-20', 'Eid al-Fitr', 'eid'],
  ['2026-08-15', 'Independence Day sale', 'national'],
  ['2026-08-28', 'Raksha Bandhan', 'rakhi'],
  ['2026-09-14', 'Ganesh Chaturthi', 'ganesh'],
  ['2026-10-20', 'Dussehra', 'dussehra'],
  ['2026-11-08', 'Diwali', 'diwali'],
  ['2026-12-25', 'Christmas', 'xmas'],
  ['2027-01-01', 'New Year sale', 'newyear'],
  ['2027-01-14', 'Makar Sankranti · Pongal', 'harvest'],
  ['2027-01-26', 'Republic Day sale', 'national'],
  ['2027-03-10', 'Eid al-Fitr', 'eid'],
  ['2027-03-22', 'Holi', 'holi'],
  ['2027-08-15', 'Independence Day sale', 'national'],
].map(([iso, name, type]) => ({ day: dayOf(iso), iso, name, type }));

/** Ramp intensity 0..1 of a festival of `type` at `offset` days relative to it. */
function kernel(type, offset) {
  const { pre } = FEST_TYPES[type];
  if (offset === 0) return 1;
  if (offset === 1) return 0.3;
  if (offset < 0 && -offset <= pre) return 0.55 * (1 - (-offset - 1) / pre);
  return 0;
}

const festCache = new Map();
/** Map festival type -> kernel intensity on day d (max over overlapping events). */
export function festivalIntensity(d) {
  let v = festCache.get(d);
  if (v) return v;
  v = {};
  for (const f of FESTIVALS) {
    const off = d - f.day;
    if (off < -12 || off > 1) continue;
    const k = kernel(f.type, off);
    if (k > (v[f.type] || 0)) v[f.type] = k;
  }
  festCache.set(d, v);
  return v;
}

/** True multiplicative festival lift for a category on day d. */
export function festivalLift(d, category) {
  const iv = festivalIntensity(d);
  let up = 1;
  let down = 1; // industrial demand slows during the big festivals
  for (const t in iv) {
    const L = FEST_TYPES[t].lift[category];
    const m = 1 + (L - 1) * iv[t];
    if (L >= 1) up = Math.max(up, m);
    else down *= m;
  }
  return up * down;
}

export const festivalOn = (d) => FESTIVALS.find((f) => f.day === d);
export const nextFestivals = (from, n = 4) => FESTIVALS.filter((f) => f.day >= from).slice(0, n);

// Monthly mean daily max temperature (°C) and rainfall (mm/day), plus the typical
// max–min spread, approximated from published city normals.
export const CLIMATE = {
  MUM: { t: [30, 31, 32, 33, 33, 32, 30, 29, 30, 32, 33, 31], r: [0, 0, 0, 0, 0.6, 17, 28, 18, 11, 2.5, 0.4, 0.1], spread: 8 },
  DEL: { t: [20, 24, 30, 36, 40, 39, 35, 34, 34, 33, 28, 22], r: [0.6, 0.6, 0.5, 0.4, 1, 2.5, 7, 8, 4, 0.5, 0.2, 0.3], spread: 13 },
  BLR: { t: [27, 30, 32, 34, 33, 29, 28, 28, 28, 28, 27, 26], r: [0.1, 0.2, 0.5, 1.5, 4, 3.5, 4, 4.5, 6, 5.5, 2, 0.6], spread: 11 },
  CHE: { t: [29, 31, 33, 35, 38, 37, 35, 35, 34, 32, 29, 28], r: [0.8, 0.3, 0.1, 0.5, 1.5, 1.7, 3, 4, 4, 9, 12, 6], spread: 8 },
  KOL: { t: [26, 29, 34, 36, 36, 34, 32, 32, 32, 32, 29, 26], r: [0.4, 0.8, 1, 1.6, 4, 9, 12, 11, 10, 5, 0.9, 0.2], spread: 10 },
  HYD: { t: [29, 32, 36, 38, 39, 34, 30, 30, 30, 30, 29, 28], r: [0.3, 0.3, 0.4, 0.6, 1, 3.5, 5.5, 6, 5.5, 3, 0.8, 0.2], spread: 11 },
  PUN: { t: [30, 32, 35, 37, 37, 32, 28, 27, 29, 31, 30, 29], r: [0, 0, 0.1, 0.2, 1, 6, 6.5, 4.5, 4.5, 2.5, 0.7, 0.1], spread: 14 },
  AMD: { t: [28, 31, 36, 40, 42, 38, 33, 32, 33, 36, 33, 29], r: [0, 0, 0, 0, 0.2, 3, 9, 7.5, 3.5, 0.4, 0.1, 0], spread: 13 },
  JAI: { t: [22, 25, 31, 37, 40, 39, 34, 32, 33, 33, 29, 24], r: [0.2, 0.2, 0.2, 0.2, 0.5, 2, 6.5, 6.5, 2.5, 0.3, 0.1, 0.1], spread: 14 },
  LKO: { t: [22, 26, 32, 38, 40, 38, 34, 33, 33, 32, 28, 23], r: [0.6, 0.5, 0.3, 0.2, 0.6, 3.5, 9, 9, 6, 1, 0.1, 0.2], spread: 12 },
};

/** Climatological (tmax, rain) for hub code on day d, smoothly interpolated between months. */
export function climate(code, d) {
  const c = CLIMATE[code];
  const dt = dateOf(d);
  const m = dt.getUTCMonth();
  const frac = (dt.getUTCDate() - 15) / 30;
  const m2 = (m + (frac >= 0 ? 1 : 11)) % 12;
  const w = Math.abs(frac);
  return {
    tmax: c.t[m] * (1 - w) + c.t[m2] * w,
    rain: c.r[m] * (1 - w) + c.r[m2] * w,
    spread: c.spread,
  };
}
