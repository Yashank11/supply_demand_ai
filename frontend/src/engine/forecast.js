// Forecasting with honest, multi-step evaluation.
//
// "Global ridge": one pooled model per sub-category learns a demand *shape* (weekday,
// annual season, ten festival kinds, promotions, heat/cold/rain) relative to each
// series' own recent level. Forecast = level at the origin × shape on the future day.
// Only information known at the origin is used: the level from the last 28 days, the
// calendar, the promotion plan, and weather — real weather for the first 16 days
// (the Open-Meteo horizon) and climatology after that.

import { FEST_KEYS, climate, dowOf, doyOf, festivalIntensity } from './time.js';
import { CATEGORIES, HUBS, SUBCATS } from './catalog.js';
import { quantile, ridgeSolve, sd } from './stats.js';

export const NF = 26;
const FI = Object.fromEntries(FEST_KEYS.map((k, i) => [k, i]));
export const FEATURE_NAMES = [
  'base', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'annual sin', 'annual cos', 'semiannual sin', 'semiannual cos',
  ...FEST_KEYS.map((k) => `festival: ${k}`), 'promotion', 'heat (>32°C)', 'cool (<25°C)', 'rain', 'heavy rain',
];
export const WEATHER_HORIZON = 16;

export const MODELS = [
  { id: 'ridge', label: 'Global ridge', note: 'Pooled per sub-category; knows festivals, promotions and weather.' },
  { id: 'ens', label: 'Ensemble', note: 'Average of global ridge and Holt-Winters.' },
  { id: 'hw', label: 'Holt-Winters', note: 'Local exponential smoothing with a weekly season; blind to festivals.' },
  { id: 'snaive', label: 'Seasonal naive', note: 'Same weekday last week, repeated.' },
  { id: 'ma7', label: 'Moving average', note: '7-day mean, flat. The old app’s baseline.' },
];
export const modelById = Object.fromEntries(MODELS.map((m) => [m.id, m]));

/** Calendar features for every day index 0..N-1 (relative to T0). */
export function makeCalendar(T0, N) {
  const dow = new Uint8Array(N);
  const four = new Float64Array(N * 4);
  const fest = new Float64Array(N * 10);
  for (let i = 0; i < N; i++) {
    const d = T0 + i;
    dow[i] = dowOf(d);
    const w = (2 * Math.PI * doyOf(d)) / 365.25;
    four[i * 4] = Math.sin(w);
    four[i * 4 + 1] = Math.cos(w);
    four[i * 4 + 2] = Math.sin(2 * w);
    four[i * 4 + 3] = Math.cos(2 * w);
    const iv = festivalIntensity(d);
    for (const t in iv) fest[i * 10 + FI[t]] = iv[t];
  }
  const climT = HUBS.map(() => new Float32Array(N));
  const climR = HUBS.map(() => new Float32Array(N));
  HUBS.forEach((h, hi) => {
    for (let i = 0; i < N; i++) {
      const c = climate(h.code, T0 + i);
      climT[hi][i] = c.tmax;
      climR[hi][i] = c.rain;
    }
  });
  return { T0, N, dow, four, fest, climT, climR };
}

export function fillX(x, cal, i, promo, tmax, rain) {
  x[0] = 1;
  for (let k = 1; k <= 6; k++) x[k] = 0;
  const dw = cal.dow[i];
  if (dw > 0) x[dw] = 1;
  for (let k = 0; k < 4; k++) x[7 + k] = cal.four[i * 4 + k];
  for (let k = 0; k < 10; k++) x[11 + k] = cal.fest[i * 10 + k];
  x[21] = promo;
  x[22] = Math.max(0, tmax - 32) / 10;
  x[23] = Math.max(0, 25 - tmax) / 10;
  x[24] = Math.min(rain, 60) / 30;
  x[25] = rain > 25 ? (Math.min(rain, 85) - 25) / 30 : 0;
}

/**
 * Weather lookup. mode 'live': history, then the future arrays (live forecast or climatology).
 * mode = origin index (backtest): actual weather until origin+16, climatology after.
 */
export function weatherAt(world, cal, hi, i, mode) {
  if (mode === 'live') {
    if (i < world.D) return [world.weather[hi].tmax[i], world.weather[hi].rain[i]];
    const k = i - world.D;
    return [world.future[hi].tmax[k], world.future[hi].rain[k]];
  }
  if (i < world.D && i < mode + WEATHER_HORIZON) return [world.weather[hi].tmax[i], world.weather[hi].rain[i]];
  return [cal.climT[hi][i], cal.climR[hi][i]];
}

/** Shape (x·β) for one series on days [from, to). */
export function shapeRange(world, cal, ser, beta, from, to, mode, out) {
  const x = new Float64Array(NF);
  for (let i = from; i < to; i++) {
    const [t, r] = weatherAt(world, cal, ser.hi, i, mode);
    fillX(x, cal, i, ser.promo[i], t, r);
    let v = 0;
    for (let k = 0; k < NF; k++) v += x[k] * beta[k];
    out[i] = Math.max(0.05, v);
  }
  return out;
}

/**
 * Fit one pooled ridge model on members over training days [i0, i1).
 * Backfitting: level and shape are refined together for `iters` rounds.
 */
export function fitGroup(world, cal, members, i0, i1, iters = 3, lambda = 2) {
  const A = new Float64Array(NF * NF);
  const b = new Float64Array(NF);
  const x = new Float64Array(NF);
  let beta = null;
  const start = i0 - 28;
  const shapes = members.map(() => new Float32Array(i1));
  for (let it = 0; it < iters; it++) {
    A.fill(0);
    b.fill(0);
    members.forEach((m, mi) => {
      const S = shapes[mi];
      if (beta) shapeRange(world, cal, m, beta, start, i1, i1, S);
      else S.fill(1, start, i1);
      const d = m.demand;
      let sumD = 0;
      let sumS = 0;
      for (let i = start; i < i1; i++) {
        if (i >= i0) {
          const level = sumS > 0 ? sumD / sumS : 0;
          if (level > 0.3) {
            fillX(x, cal, i, m.promo[i], world.weather[m.hi].tmax[i], world.weather[m.hi].rain[i]);
            const y = d[i] / level;
            const w = Math.sqrt(level);
            for (let p = 0; p < NF; p++) {
              const wx = w * x[p];
              if (wx === 0) continue;
              b[p] += wx * y;
              for (let q = p; q < NF; q++) A[p * NF + q] += wx * x[q];
            }
          }
        }
        sumD += d[i];
        sumS += S[i];
        if (i - 28 >= start) {
          sumD -= d[i - 28];
          sumS -= S[i - 28];
        }
      }
    });
    for (let p = 0; p < NF; p++) for (let q = 0; q < p; q++) A[p * NF + q] = A[q * NF + p];
    beta = ridgeSolve(A, b, NF, lambda);
  }
  return beta;
}

/** Fit one model per sub-category. */
export function fitAll(world, cal, i0, i1, iters = 3) {
  const out = {};
  for (const sub of SUBCATS) {
    const members = world.series.filter((s) => s.p.sub === sub);
    out[sub] = fitGroup(world, cal, members, i0, i1, iters);
  }
  return out;
}

/** Deseasonalised level from the 28 days before origin: Σ demand / Σ shape. */
export function levelAt(d, S, o) {
  let a = 0;
  let b = 0;
  for (let i = o - 28; i < o; i++) {
    a += d[i];
    b += S[i];
  }
  return b > 0 ? a / b : 0;
}

function hwForecast(d, o, H) {
  const start = Math.max(0, o - 364);
  let best = null;
  for (const alpha of [0.05, 0.12, 0.25, 0.4]) {
    for (const gamma of [0.05, 0.15, 0.3]) {
      let L = 0;
      for (let i = start; i < start + 14; i++) L += d[i];
      L = Math.max(0.5, L / 14);
      const S = new Float64Array(7);
      for (let i = start; i < start + 14; i++) S[i % 7] += d[i] / L / 2;
      for (let k = 0; k < 7; k++) S[k] = Math.max(0.05, S[k]);
      let sse = 0;
      for (let i = start + 14; i < o; i++) {
        const k = i % 7;
        const e = d[i] - L * S[k];
        sse += e * e;
        const Ln = Math.max(0.3, (alpha * d[i]) / S[k] + (1 - alpha) * L);
        S[k] = Math.max(0.05, (gamma * d[i]) / Ln + (1 - gamma) * S[k]);
        L = Ln;
      }
      if (!best || sse < best.sse) best = { sse, L, S: S.slice() };
    }
  }
  const f = new Float64Array(H);
  for (let k = 0; k < H; k++) f[k] = best.L * best.S[(o + k) % 7];
  return f;
}

/**
 * Point forecast for series `ser` from origin index o for H days.
 * betas: per-sub coefficients valid at this origin. mode: 'live' or o.
 */
export function forecastAt(model, world, cal, ser, o, H, betas, mode) {
  const d = ser.demand;
  if (model === 'snaive') {
    const f = new Float64Array(H);
    for (let k = 0; k < H; k++) f[k] = d[o - 7 + (k % 7)];
    return f;
  }
  if (model === 'ma7') {
    let m = 0;
    for (let i = o - 7; i < o; i++) m += d[i];
    return new Float64Array(H).fill(m / 7);
  }
  if (model === 'hw') return hwForecast(d, o, H);
  const S = new Float32Array(o + H);
  shapeRange(world, cal, ser, betas[ser.p.sub], o - 28, o + H, mode, S);
  const L = levelAt(d, S, o);
  const f = new Float64Array(H);
  for (let k = 0; k < H; k++) f[k] = L * S[o + k];
  if (model === 'ens') {
    const h = hwForecast(d, o, H);
    for (let k = 0; k < H; k++) f[k] = (f[k] + h[k]) / 2;
  }
  return f;
}

export const BUCKETS = [
  [0, 7],
  [7, 14],
  [14, 28],
  [28, 9999],
];
export const bucketOf = (k) => (k < 7 ? 0 : k < 14 ? 1 : k < 28 ? 2 : 3);

/** Backtest origins: every 28 days going back from today, oldest first. */
export const backOrigins = (D, n = 6) => Array.from({ length: n }, (_, j) => D - (n - j) * 28);

/** Run one model on a set of series and origins (H = 28). Records hold actuals, forecasts and the MASE scale. */
export function backtest(model, world, cal, list, origins, betas, H = 28) {
  const recs = [];
  for (const ser of list) {
    for (const o of origins) {
      const f = forecastAt(model, world, cal, ser, o, H, betas, o);
      const a = ser.demand.subarray(o, o + H);
      let sc = 0;
      for (let i = o - 364; i < o; i++) sc += Math.abs(ser.demand[i] - ser.demand[i - 7]);
      recs.push({ s: ser.s, ser, o, f, a, scale: sc / 364 });
    }
  }
  return recs;
}

/** Empirical log-ratio quantiles per category and horizon bucket (conformal-style bands). */
export function calibrate(recs) {
  const cats = {};
  for (const c of CATEGORIES) cats[c] = { lr: BUCKETS.map(() => []), sums: [] };
  for (const r of recs) {
    const c = cats[r.ser.p.category];
    let sa = 0;
    let sf = 0;
    for (let k = 0; k < r.f.length; k++) {
      c.lr[bucketOf(k)].push(Math.log((r.a[k] + 1) / (r.f[k] + 1)));
      sa += r.a[k];
      sf += r.f[k];
    }
    c.sums.push(Math.log((sa + 1) / (sf + 1)));
  }
  const out = {};
  for (const [cat, c] of Object.entries(cats)) {
    const q = c.lr.map((arr, b) => {
      if (!arr.length) {
        const prev = c.lr[b - 1] || [];
        return { q10: quantile(prev, 0.1) * 1.15, q50: quantile(prev, 0.5), q90: quantile(prev, 0.9) * 1.15 };
      }
      return { q10: quantile(arr, 0.1), q50: quantile(arr, 0.5), q90: quantile(arr, 0.9) };
    });
    const all = c.lr.flat();
    const sigmaLevel = sd(c.sums);
    const sigmaDaily = Math.sqrt(Math.max(0.003, sd(all) ** 2 - sigmaLevel ** 2));
    out[cat] = { q, sigmaLevel, sigmaDaily };
  }
  return out;
}

export function bandsFor(f, cal) {
  const p10 = new Float64Array(f.length);
  const p90 = new Float64Array(f.length);
  for (let k = 0; k < f.length; k++) {
    const q = cal.q[bucketOf(k)];
    p10[k] = Math.max(0, (f[k] + 1) * Math.exp(q.q10) - 1);
    p90[k] = (f[k] + 1) * Math.exp(q.q90) - 1;
  }
  return { p10, p90 };
}

export function metrics(recs, calib) {
  let ae = 0;
  let se = 0;
  let sa = 0;
  let bias = 0;
  let n = 0;
  let mase = 0;
  let cover = 0;
  let nc = 0;
  let pin = 0;
  let cost = 0;
  for (const r of recs) {
    const p = r.ser.p;
    const b = calib ? bandsFor(r.f, calib[p.category]) : null;
    let ra = 0;
    for (let k = 0; k < r.f.length; k++) {
      const e = r.f[k] - r.a[k];
      ae += Math.abs(e);
      ra += Math.abs(e);
      se += e * e;
      sa += r.a[k];
      bias += e;
      n++;
      cost += e < 0 ? -e * (p.price - p.cost) : e * p.cost * p.holdRate * (14 / 365);
      if (b) {
        nc++;
        if (r.a[k] >= b.p10[k] && r.a[k] <= b.p90[k]) cover++;
        const y = r.a[k];
        pin += (y < b.p10[k] ? 0.9 * (b.p10[k] - y) : 0.1 * (y - b.p10[k])) + (y < b.p90[k] ? 0.1 * (b.p90[k] - y) : 0.9 * (y - b.p90[k]));
      }
    }
    mase += ra / r.f.length / Math.max(r.scale, 0.5);
  }
  return {
    wape: ae / Math.max(sa, 1),
    bias: bias / Math.max(sa, 1),
    mae: ae / Math.max(n, 1),
    rmse: Math.sqrt(se / Math.max(n, 1)),
    mase: mase / Math.max(recs.length, 1),
    coverage: nc ? cover / nc : null,
    pinball: nc ? pin / nc : null,
    cost,
  };
}

export const GROUPS = [
  { id: 'base', label: 'Level & season', idx: [0, 7, 8, 9, 10] },
  { id: 'weekday', label: 'Weekday pattern', idx: [1, 2, 3, 4, 5, 6] },
  { id: 'festival', label: 'Festivals', idx: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20] },
  { id: 'promo', label: 'Promotions', idx: [21] },
  { id: 'weather', label: 'Weather', idx: [22, 23, 24, 25] },
];

/** Additive decomposition of level × shape over future day indices [from, to). */
export function explain(world, cal, ser, beta, from, to, level) {
  const x = new Float64Array(NF);
  const out = Object.fromEntries(GROUPS.map((g) => [g.id, 0]));
  for (let i = from; i < to; i++) {
    const [t, r] = weatherAt(world, cal, ser.hi, i, 'live');
    fillX(x, cal, i, ser.promo[i], t, r);
    for (const g of GROUPS) {
      let v = 0;
      for (const k of g.idx) v += x[k] * beta[k];
      out[g.id] += level * v;
    }
  }
  return out;
}
