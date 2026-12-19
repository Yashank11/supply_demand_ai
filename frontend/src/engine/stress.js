// Stress test: a 30-day forward run of every SKU × hub under shocks, compared with
// the same run without them. Fixes the old simulator, where hub disruption was computed
// but never applied and every lead time was assumed to be 7 days.

import { CATEGORIES, HUBS, SUPPLIERS } from './catalog.js';

export const BLANK = {
  sup: 'NONE',
  supDays: 0,
  surgeCat: 'NONE',
  surgePct: 0,
  surgeHubs: 'ALL',
  hub: 'NONE',
  hubLoss: 0,
  hubDays: 0,
  horizon: 30,
  expedite: false,
  prebuild: false,
};

export const PRESETS = [
  { id: 'chip', label: 'Chipset shortage deepens', note: 'Coromandel Electronics +10 days on every open and new order', sc: { sup: 'SUP_04', supDays: 10 } },
  { id: 'port', label: 'Port congestion', note: 'All four port-dependent suppliers +8 days', sc: { sup: 'PORT', supDays: 8 } },
  { id: 'flood', label: 'Mumbai monsoon flood', note: 'Mumbai hub loses 60% throughput for 7 days; Thane bottler +3 days', sc: { hub: 'WH_MUM', hubLoss: 60, hubDays: 7, sup: 'SUP_01', supDays: 3 } },
  { id: 'surge', label: 'Festive demand surge', note: 'Every category +40% for the whole horizon', sc: { surgeCat: 'ALL', surgePct: 40 } },
  { id: 'heat', label: 'North-India heatwave', note: 'Heat-sensitive SKUs +45% at Delhi, Jaipur, Lucknow, Ahmedabad', sc: { surgeCat: 'heat', surgePct: 45, surgeHubs: 'NORTH' } },
  { id: 'flu', label: 'Flu wave', note: 'Pharmaceuticals +55% everywhere', sc: { surgeCat: 'Pharmaceuticals', surgePct: 55 } },
];

const NORTH = new Set(['WH_DEL', 'WH_JAI', 'WH_LKO', 'WH_AMD']);
const PORT = new Set(SUPPLIERS.filter((s) => s.port).map((s) => s.id));

export const supHit = (sc, supId) => sc.sup === 'ALL' || sc.sup === supId || (sc.sup === 'PORT' && PORT.has(supId));
function surgeHit(sc, st) {
  if (sc.surgeCat === 'NONE' || !sc.surgePct) return false;
  if (sc.surgeHubs === 'NORTH' && !NORTH.has(st.h.id)) return false;
  if (sc.surgeCat === 'ALL') return true;
  if (sc.surgeCat === 'heat') return st.p.weather === 'heat';
  return st.p.category === sc.surgeCat;
}
const hubHit = (sc, hubId) => sc.hub === 'ALL' || sc.hub === hubId;

export const expeditePremium = (p, qty) => qty * Math.max(3, 0.04 * p.cost) + 3000;

function runOne(st, f, sc, today) {
  const H = sc.horizon;
  const delay = supHit(sc, st.ser.sup.id) ? sc.supDays : 0;
  const mult = surgeHit(sc, st) ? 1 + sc.surgePct / 100 : 1;
  const hubOut = hubHit(sc, st.h.id) && sc.hubLoss > 0;
  const arr = new Float64Array(H + 60);
  let cost = 0;
  for (const a of st.arrivals) {
    let k = a.day - today + delay;
    if (sc.expedite) {
      const faster = Math.max(1, Math.round(k * 0.6));
      if (faster < k) {
        cost += expeditePremium(st.p, a.po.qty);
        k = faster;
      }
    }
    if (k < arr.length) arr[Math.max(0, k)] += a.po.qty;
  }
  let oh = st.onHand;
  let pipe = st.inTransit;
  let lost = 0;
  let dem = 0;
  const lostDay = new Float64Array(H);
  const demDay = new Float64Array(H);
  const lead = Math.round(st.L) + delay;
  // pre-build: if the shocked run would stock out, place an express order today
  if (sc.prebuild) {
    let x = oh;
    let firstShort = -1;
    for (let k = 0; k < H; k++) {
      x += arr[k];
      x -= f[k] * mult;
      if (x < 0) {
        firstShort = k;
        break;
      }
    }
    if (firstShort >= 0) {
      const ex = Math.max(1, Math.round(lead * 0.6));
      const q = Math.max(st.q, Math.ceil(st.daily * mult * Math.min(H, 21)));
      arr[ex] += q;
      pipe += q;
      cost += expeditePremium(st.p, q);
    }
  }
  const cap = hubOut ? (1 - sc.hubLoss / 100) * 1.25 * Math.max(st.daily, 0.1) : Infinity;
  let openCount = st.arrivals.length;
  for (let k = 0; k < H; k++) {
    if (arr[k]) {
      oh += arr[k];
      pipe -= arr[k];
      openCount = Math.max(0, openCount - 1);
    }
    const d = f[k] * mult;
    const limit = hubOut && k < sc.hubDays ? cap : Infinity;
    const served = Math.min(oh, d, limit);
    lost += d - served;
    lostDay[k] = d - served;
    demDay[k] = d;
    dem += d;
    oh -= served;
    if (oh + pipe <= st.rop * mult && openCount < 3) {
      const at = k + lead;
      if (at < arr.length) arr[at] += st.q;
      pipe += st.q;
      openCount++;
    }
  }
  return { lost, dem, lostDay, demDay, cost, delay, mult, hubOut };
}

export function runStress(states, fc, sc0) {
  const sc = { ...BLANK, ...sc0 };
  const base = { ...BLANK, horizon: sc.horizon };
  const today = fc.world.today;
  const H = sc.horizon;
  const rows = [];
  const byCat = Object.fromEntries(CATEGORIES.map((c) => [c, { base: 0, shock: 0, series: 0 }]));
  const byHub = Object.fromEntries(HUBS.map((h) => [h.id, { base: 0, shock: 0, series: 0 }]));
  const fillBase = new Float64Array(H);
  const fillShock = new Float64Array(H);
  const demBase = new Float64Array(H);
  const demShock = new Float64Array(H);
  const tot = { baseLost: 0, shockLost: 0, baseRev: 0, shockRev: 0, baseMargin: 0, shockMargin: 0, cost: 0, baseOut: 0, shockOut: 0, dem: 0, demBase: 0 };
  for (const st of states) {
    const f = fc.f[st.s];
    const b = runOne(st, f, base, today);
    const raw = { ...sc, expedite: false, prebuild: false };
    let x = runOne(st, f, raw, today);
    // responses are targeted: only where the shock itself causes extra lost sales
    if ((sc.expedite || sc.prebuild) && x.lost - b.lost > 0.5) {
      const y = runOne(st, f, sc, today);
      if (y.lost < x.lost) x = y;
    }
    const price = st.p.price;
    const margin = st.p.price - st.p.cost;
    tot.baseLost += b.lost;
    tot.shockLost += x.lost;
    tot.baseRev += b.lost * price;
    tot.shockRev += x.lost * price;
    tot.baseMargin += b.lost * margin;
    tot.shockMargin += x.lost * margin;
    tot.cost += x.cost;
    tot.dem += x.dem;
    tot.demBase += b.dem;
    if (b.lost > 0.5) tot.baseOut++;
    if (x.lost > 0.5) tot.shockOut++;
    byCat[st.p.category].base += b.lost * price;
    byCat[st.p.category].shock += x.lost * price;
    if (x.lost > 0.5) byCat[st.p.category].series++;
    byHub[st.h.id].base += b.lost * price;
    byHub[st.h.id].shock += x.lost * price;
    if (x.lost > 0.5) byHub[st.h.id].series++;
    for (let k = 0; k < H; k++) {
      fillBase[k] += b.lostDay[k];
      fillShock[k] += x.lostDay[k];
      demBase[k] += b.demDay[k];
      demShock[k] += x.demDay[k];
    }
    if (x.lost - b.lost > 0.5 || x.lost > 0.5)
      rows.push({ st, baseLost: b.lost, lost: x.lost, extraRev: (x.lost - b.lost) * price, rev: x.lost * price, delay: x.delay, mult: x.mult, hubOut: x.hubOut });
  }
  rows.sort((a, b) => b.extraRev - a.extraRev || b.rev - a.rev);
  const fillCurve = Array.from({ length: H }, (_, k) => ({
    k,
    base: 1 - fillBase[k] / Math.max(1, demBase[k]),
    shock: 1 - fillShock[k] / Math.max(1, demShock[k]),
  }));
  return {
    sc,
    tot: { ...tot, baseFill: 1 - tot.baseLost / Math.max(1, tot.demBase), shockFill: 1 - tot.shockLost / Math.max(1, tot.dem) },
    rows,
    byCat,
    byHub,
    fillCurve,
  };
}
