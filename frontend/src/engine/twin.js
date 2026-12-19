// Orchestration: build the warehouse, fit the models, calibrate uncertainty,
// then (re)compute forecasts and stock states whenever live weather arrives.

import { HUBS } from './catalog.js';
import { FUTURE_DAYS, generate } from './generate.js';
import { backOrigins, backtest, calibrate, fitAll, levelAt, makeCalendar, metrics, shapeRange } from './forecast.js';
import { supplierStats } from './suppliers.js';
import { networkKpis, seriesState } from './inventory.js';
import { todayIST } from './time.js';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function buildTwin(today = todayIST()) {
  const t = { start: now() };
  const world = generate(today);
  t.generate = now() - t.start;
  const cal = makeCalendar(world.T0, world.D + FUTURE_DAYS);
  const climFuture = HUBS.map((_, hi) => ({
    tmax: cal.climT[hi].slice(world.D),
    rain: cal.climR[hi].slice(world.D),
    live: new Uint8Array(FUTURE_DAYS),
  }));
  world.future = climFuture;
  let t1 = now();
  const live = fitAll(world, cal, world.D - 450, world.D, 3);
  const origins = backOrigins(world.D, 6);
  const back = fitAll(world, cal, origins[0] - 450, origins[0], 3);
  t.fit = now() - t1;
  t1 = now();
  const recs = backtest('ridge', world, cal, world.series, origins, back);
  const half = calibrate(recs.filter((r) => r.o < origins[3]));
  const heldOut = metrics(
    recs.filter((r) => r.o >= origins[3]),
    half,
  );
  const calib = calibrate(recs);
  const sst = supplierStats(world);
  t.calibrate = now() - t1;
  return { world, cal, live, back, origins, recs, calib, heldOut, sst, timings: t, climFuture };
}

/** weather: { [hubId]: { days: [dayNumber], tmax: [], rain: [] } } from Open-Meteo, or null. */
export function forecastAll(base, weather) {
  const { cal, live } = base;
  const D = base.world.D;
  const today = base.world.today;
  const future = HUBS.map((h, hi) => {
    const tmax = cal.climT[hi].slice(D);
    const rain = cal.climR[hi].slice(D);
    const isLive = new Uint8Array(FUTURE_DAYS);
    const w = weather?.[h.id];
    if (w)
      w.days.forEach((day, j) => {
        const k = day - today;
        if (k >= 0 && k < FUTURE_DAYS && w.tmax[j] != null) {
          tmax[k] = w.tmax[j];
          rain[k] = w.rain[j] ?? 0;
          isLive[k] = 1;
        }
      });
    return { tmax, rain, live: isLive };
  });
  const world = { ...base.world, future };
  const shapes = [];
  const f = [];
  const levels = [];
  for (const ser of world.series) {
    const S = new Float32Array(D + FUTURE_DAYS);
    shapeRange(world, cal, ser, live[ser.p.sub], 0, D + FUTURE_DAYS, 'live', S);
    const L = levelAt(ser.demand, S, D);
    const fc = new Float64Array(FUTURE_DAYS);
    for (let k = 0; k < FUTURE_DAYS; k++) fc[k] = L * S[D + k];
    shapes.push(S);
    f.push(fc);
    levels.push(L);
  }
  return { world, shapes, f, levels, liveWeather: !!weather };
}

export function statesAll(base, fc) {
  const states = fc.world.series.map((ser) => seriesState(fc.world, ser, base.sst[ser.sup.id], base.calib[ser.p.category], fc.f[ser.s]));
  return { states, kpis: networkKpis(fc.world, states) };
}
