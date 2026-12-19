import { Component, useCallback, useEffect, useMemo, useState } from 'react';
import { About, Footer, Loading, Masthead, Nav, VIEWS } from './components/Chrome.jsx';
import FrontPage from './components/FrontPage.jsx';
import ForecastView from './components/ForecastView.jsx';
import RunwayView from './components/RunwayView.jsx';
import PolicyView from './components/PolicyView.jsx';
import SuppliersView from './components/SuppliersView.jsx';
import StressView from './components/StressView.jsx';
import TransfersView from './components/TransfersView.jsx';
import BenchView from './components/BenchView.jsx';
import AskView from './components/AskView.jsx';
import BriefView from './components/BriefView.jsx';
import { buildTwin, forecastAll, statesAll } from './engine/twin.js';
import { cachedWeather, loadWeather } from './engine/weather.js';
import { planTransfers } from './engine/rebalance.js';
import { buildActions } from './engine/actions.js';
import { HUBS, hubById, prodById } from './engine/catalog.js';
import { useLocal } from './engine/hooks.js';

class Boundary extends Component {
  constructor(props) {
    super(props);
    this.state = { err: null };
  }
  static getDerivedStateFromError(err) {
    return { err };
  }
  componentDidCatch(err) {
    console.error(err);
  }
  render() {
    if (this.state.err)
      return (
        <div className="sheet pink p-5 max-w-xl">
          <div className="kicker">Press jam on this page</div>
          <div className="font-display font-bold text-xl">This section failed to render</div>
          <pre className="text-sm mt-2 whitespace-pre-wrap">{String(this.state.err?.message || this.state.err)}</pre>
        </div>
      );
    return this.props.children;
  }
}

export default function App() {
  const [night, setNight] = useLocal('scout.night', false);
  const [view, setView] = useLocal('scout.view', 'front');
  const [sel, setSel] = useLocal('scout.sel', null);
  const [about, setAbout] = useState(false);
  const [base, setBase] = useState(null);
  const [err, setErr] = useState(null);
  const [weather, setWeather] = useState(() => {
    const c = cachedWeather();
    return c?.data ? { data: c.data, at: c.at, source: c.fresh ? 'cache' : 'stale' } : null;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('night', !!night);
  }, [night]);

  // Build the twin after first paint so the loading plate shows.
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        setBase(buildTwin());
      } catch (e) {
        console.error(e);
        setErr(String(e?.message || e));
      }
    }, 30);
    return () => clearTimeout(t);
  }, []);

  const refreshWeather = useCallback((force = false) => {
    loadWeather({ force }).then((w) => setWeather((prev) => (w.data || !prev?.data ? w : { ...prev, source: 'stale', error: w.error })));
  }, []);
  useEffect(() => {
    refreshWeather(false);
  }, [refreshWeather]);

  const wx = weather?.data ?? null;
  const fc = useMemo(() => (base ? forecastAll(base, wx) : null), [base, wx]);
  const net = useMemo(() => (base && fc ? statesAll(base, fc) : null), [base, fc]);
  const transfers = useMemo(() => (net ? planTransfers(net.states, fc.world.today) : []), [net, fc]);
  const actions = useMemo(() => (net ? buildActions(net.states, transfers, base.sst, fc.world.today) : []), [net, transfers, base, fc]);

  const selection = useMemo(() => {
    if (sel && prodById[sel.p] && hubById[sel.h]) return sel;
    if (!net) return { p: 'SKU-2001', h: 'WH_DEL' };
    const top = [...net.states].sort((a, b) => b.revAtRisk - a.revAtRisk)[0];
    return { p: top.p.id, h: top.h.id };
  }, [sel, net]);
  const selS = prodById[selection.p].i * HUBS.length + HUBS.findIndex((h) => h.id === selection.h);

  const open = useCallback(
    (s, v) => {
      const p = Math.floor(s / HUBS.length);
      const h = s % HUBS.length;
      setSel({ p: Object.values(prodById).find((x) => x.i === p).id, h: HUBS[h].id });
      if (v) setView(v);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [setSel, setView],
  );

  useEffect(() => {
    const on = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
      const v = VIEWS.find((x) => x.n === e.key);
      if (v) {
        setView(v.id);
        return;
      }
      if (e.key === 'n' || e.key === 'N') setNight((x) => !x);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [setView, setNight]);

  if (err)
    return (
      <div className="p-8">
        <div className="sheet pink p-5 max-w-xl">
          <div className="kicker">Press jam</div>
          <div className="font-display font-bold text-xl">The twin failed to build</div>
          <pre className="text-sm mt-2 whitespace-pre-wrap">{err}</pre>
        </div>
      </div>
    );
  if (!base || !fc || !net) return <Loading msg="Inking 261,800 daily records · fitting 20 pooled models" />;

  const ctx = {
    base,
    fc,
    states: net.states,
    kpis: net.kpis,
    transfers,
    actions,
    weather,
    sel: selection,
    setSel,
    selS,
    open,
    setView,
    today: fc.world.today,
  };
  const badges = {
    front: net.kpis.counts.out + net.kpis.counts.critical || null,
    transfers: transfers.length || null,
  };
  const View = { front: FrontPage, forecast: ForecastView, runway: RunwayView, policy: PolicyView, suppliers: SuppliersView, stress: StressView, transfers: TransfersView, bench: BenchView, ask: AskView, brief: BriefView }[view] || FrontPage;

  return (
    <div className="min-h-screen flex flex-col">
      <Masthead today={fc.world.today} edition={fc.world.D} weather={weather} night={night} setNight={setNight} onAbout={() => setAbout(true)} onRefreshWeather={() => refreshWeather(true)} />
      <Nav view={view} setView={setView} badges={badges} />
      <main className="flex-1 px-3 sm:px-6 py-5 grid grid-cols-[minmax(0,1fr)]" key={view}>
        <div className="press-in min-w-0">
          <Boundary>
            <View ctx={ctx} />
          </Boundary>
        </div>
      </main>
      <Footer />
      <About open={about} onClose={() => setAbout(false)} base={base} />
    </div>
  );
}
