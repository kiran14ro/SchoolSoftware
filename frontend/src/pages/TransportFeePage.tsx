import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { transportApi, academicYears } from '../api';
import type {
  AcademicYear, FareGridRoute, FareRow, TransportFrequency,
} from '../types';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import {
  THEMES, type Theme, PageHeader, StatCard, Panel, SectionTitle, Th,
  LoadingState, EmptyState, Badge, NoticeBar, themeInputCls,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const FREQUENCIES: { value: TransportFrequency; label: string; short: string; perYear: string }[] = [
  { value: 'monthly', label: 'Monthly', short: 'M', perYear: '12 ×' },
  { value: 'quarterly', label: 'Quarterly', short: 'Q', perYear: '4 ×' },
  { value: 'half_yearly', label: 'Half Yearly', short: 'H', perYear: '2 ×' },
  { value: 'annual', label: 'Annual', short: 'A', perYear: '1 ×' },
];

const freqLabel = (f: string) =>
  FREQUENCIES.find(x => x.value === f)?.label || f;

/** How many times a year a frequency bills. */
const timesPerYear = (f: string) =>
  f === 'monthly' ? 12 : f === 'quarterly' ? 4 : f === 'half_yearly' ? 2 : 1;

interface Cell {
  key: string;
  /** Set when the cell is a whole-route fare, null when it is one stop. */
  route?: number;
  stop?: number;
  amount: number;
  frequency: TransportFrequency;
  /** The saved row id, so an unchanged cell is never rewritten. */
  savedId?: number;
  /** The route or stop price-list fare, shown as a hint under the input. */
  suggested: number;
  /** True while the typed amount differs from what is saved. */
  dirty: boolean;
}

const money = (n: number) => n.toLocaleString('en-IN');

export default function TransportFeePage() {
  const { currentYear } = useActiveAcademicYear();
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedYear, setSelectedYear] = useState<number | ''>('');
  const [autoPicked, setAutoPicked] = useState(false);
  const [yearNotice, setYearNotice] = useState('');
  const [grid, setGrid] = useState<FareGridRoute[]>([]);
  const [cells, setCells] = useState<Record<string, Cell>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editMode, setEditMode] = useState(false);

  useEffect(() => {
    academicYears.list().then(r => setYears(r.data.results || [])).catch(() => setYears([]));
  }, []);

  // Fares are stored per session. If the globally current session has none but
  // another one does, open that one with a visible explanation rather than an
  // empty grid that looks like data loss.
  useEffect(() => {
    if (autoPicked || !years.length || !currentYear) return;
    setAutoPicked(true);
    (async () => {
      const counts = await Promise.all(years.map(y =>
        transportApi.fareGrid(y.id).then(res => {
          const routes = res.data.routes || [];
          return routes.reduce((n, r: any) =>
            n + (r.setup ? 1 : 0) + r.stops.filter((s: any) => s.setup).length, 0);
        }).catch(() => 0)));
      const withFares = years.map((y, i) => ({ year: y, count: counts[i] }))
        .filter(c => c.count > 0).sort((a, b) => b.year.id - a.year.id);
      if (!counts[years.findIndex(y => y.id === currentYear.id)] && withFares.length) {
        const best = withFares[0];
        setSelectedYear(best.year.id);
        setYearNotice(`No fares are set for ${currentYear.name}. Showing ${best.year.name} instead — ${best.count} fare(s) are recorded there.`);
      } else {
        setSelectedYear(currentYear.id);
      }
    })();
  }, [autoPicked, years, currentYear]);

  /** Loads the saved fares for the session and seeds the editable grid. */
  const load = useCallback(async (year: number) => {
    setLoading(true);
    try {
      const res = await transportApi.fareGrid(year);
      const routes = res.data.routes || [];
      setGrid(routes);

      const next: Record<string, Cell> = {};
      for (const r of routes) {
        next[`r${r.id}`] = {
          key: `r${r.id}`, route: r.id,
          amount: r.setup ? Number(r.setup.amount) : 0,
          frequency: (r.setup?.frequency as TransportFrequency) || 'monthly',
          savedId: r.setup?.id, suggested: Number(r.fare_amount || 0), dirty: false,
        };
        for (const st of r.stops) {
          next[`s${st.id}`] = {
            key: `s${st.id}`, stop: st.id,
            amount: st.setup ? Number(st.setup.amount) : 0,
            frequency: (st.setup?.frequency as TransportFrequency) || 'monthly',
            savedId: st.setup?.id, suggested: Number(st.fare_from_start || 0), dirty: false,
          };
        }
      }
      setCells(next);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not load fares');
      setGrid([]);
      setCells({});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedYear) load(selectedYear);
  }, [selectedYear, load]);

  const setAmount = (key: string, value: string) => {
    const n = value === '' ? 0 : Number(value);
    setCells(c => ({ ...c, [key]: { ...c[key], amount: Number.isFinite(n) ? n : 0, dirty: true } }));
  };

  const setFrequency = (key: string, f: TransportFrequency) => {
    setCells(c => ({ ...c, [key]: { ...c[key], frequency: f, dirty: true } }));
  };

  /** Copies the route's price-list fare onto the cell. A starting point to edit,
   *  not a save - the cell still has to be saved like any other change. */
  const useSuggested = (key: string) => {
    setCells(c => ({ ...c, [key]: { ...c[key], amount: c[key].suggested, dirty: true } }));
  };

  /** Restores one cell to the route's price-list fare. */
  const useSuggestedFor = (cell: Cell) => {
    if (cell.route) setRouteAmount(cell.route, String(cell.suggested));
    else useSuggested(cell.key);
  };

  /** Fills a route and every one of its stops from the route's price list, at
   *  the given multiplier. Stops usually cost a little less the earlier a
   *  student boards, so a flat copy would overcharge them. */
  /**
   * A whole-route fare is the ceiling for that route, not a separate price.
   * Typing one therefore pushes the same amount onto every stop that has no
   * price of its own, so the accountant types a number once instead of once per
   * stop. A stop that already carries its own amount is left alone - that is a
   * deliberate per-stop price, and overwriting it silently would lose work.
   */
  const setRouteAmount = (routeId: number, value: string) => {
    const n = value === '' ? 0 : Number(value);
    const amount = Number.isFinite(n) ? n : 0;
    const route = grid.find(r => r.id === routeId);
    if (!route) return;

    setCells(c => {
      const next = { ...c, [`r${routeId}`]: { ...c[`r${routeId}`], amount, dirty: true } };
      if (amount <= 0) return next;  // clearing the route keeps stops as they are
      for (const st of route.stops) {
        const cell = next[`s${st.id}`];
        if (!cell) continue;
        const own = cell.amount > 0 && cell.dirty;
        if (own) continue;
        next[`s${st.id}`] = { ...cell, amount, dirty: true };
      }
      return next;
    });
  };

  const applyRouteToStops = (routeId: number) => {
    const route = grid.find(r => r.id === routeId);
    if (!route) return;
    const base = cells[`r${routeId}`]?.suggested || 0;
    if (base <= 0) {
      toast.error('Set the route fare first, then copy it down to the stops');
      return;
    }
    setCells(c => {
      const next = { ...c };
      for (const st of route.stops) {
        const existing = next[`s${st.id}`]?.amount || 0;
        const proposed = existing > 0 ? existing : base;
        next[`s${st.id}`] = { ...next[`s${st.id}`], amount: proposed, dirty: true };
      }
      return next;
    });
    toast.success(`Fares filled for ${route.name} — edit any stop that differs`);
  };

  const dirtyCells = useMemo(() => Object.values(cells).filter(c => c.dirty), [cells]);

  /**
   * A stop fare must never exceed the whole-route fare: the route price is the
   * ceiling for everyone on that bus. A stop can be cheaper because that child
   * boards later, but a higher stop price would charge them more than someone
   * riding the full route. Caught here, not only at save, so the cell is on screen.
   */
  const violations = useMemo(() => {
    const out: { routeId: number; routeName: string; stopId: number; stopName: string; amount: number; routeAmount: number }[] = [];
    for (const r of grid) {
      const routeCell = cells[`r${r.id}`];
      const routeAmount = routeCell?.amount || 0;
      if (routeAmount <= 0) continue;
      for (const st of r.stops) {
        const stopAmount = cells[`s${st.id}`]?.amount || 0;
        if (stopAmount > routeAmount) {
          out.push({
            routeId: r.id, routeName: r.name, stopId: st.id, stopName: st.name,
            amount: stopAmount, routeAmount,
          });
        }
      }
    }
    return out;
  }, [grid, cells]);

  const hasChanges = dirtyCells.length > 0;

  const stats = useMemo(() => {
    const routeCells = Object.values(cells).filter(c => c.route && c.amount > 0);
    const stopCells = Object.values(cells).filter(c => c.stop && c.amount > 0);
    // A student is charged for the route OR their stop, never both, so adding
    // every cell would double-count the same ride. Show the highest single
    // annualised rate instead — the number of riders is not on this page, so a
    // real collection total cannot be worked out here.
    const topRate = [...routeCells, ...stopCells]
      .reduce((max, c) => Math.max(max, c.amount * timesPerYear(c.frequency)), 0);
    return {
      priced: routeCells.length + stopCells.length,
      routes: routeCells.length,
      stops: stopCells.length,
      topRate,
    };
  }, [cells]);

  const handleSave = async () => {
    if (!selectedYear) { toast.error('Select a session'); return; }
    // Refuse rather than silently correcting: the two numbers may both be
    // deliberate, and only the accountant knows which one is wrong.
    if (violations.length) {
      const first = violations[0];
      toast.error(
        `${first.stopName} is priced at Rs. ${money(first.amount)}, above its whole-route fare of Rs. ${money(first.routeAmount)}. Lower the stop fare or raise the route fare.`,
        { duration: 6000 });
      return;
    }
    setSaving(true);
    try {
      const rows: FareRow[] = dirtyCells.map(c => ({
        id: c.savedId,
        route: c.route ?? null,
        stop: c.stop ?? null,
        amount: c.amount,
        frequency: c.frequency,
      }));

      const res = await transportApi.saveFares(selectedYear, rows);
      const { created = 0, updated = 0, deleted = 0, errors = [] } = res.data;

      if (errors.length) {
        toast.error(`${errors.length} row(s) could not be saved: ${errors[0]}`);
      } else if (created + updated + deleted > 0) {
        const bits = [
          created && `${created} added`,
          updated && `${updated} updated`,
          deleted && `${deleted} removed`,
        ].filter(Boolean).join(', ');
        toast.success(`Transport fares saved — ${bits}`);
      } else {
        toast.error('No changes to save');
      }
      await load(selectedYear);
      setEditMode(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const cancelEdit = () => {
    if (hasChanges && !confirm('Discard the unsaved fare changes?')) return;
    if (selectedYear) load(selectedYear);
    setEditMode(false);
  };

  const yearName = selectedYear
    ? (years.find(y => y.id === selectedYear)?.name || '—')
    : 'No session';

  const cellInput = (cell: Cell, indent: boolean) => {
    const bad = cell.amount > 0 && violations.some(v =>
      cell.route ? v.routeId === cell.route && v.routeAmount !== cell.amount : v.stopId === cell.stop);
    // A whole-route amount is copied onto its stops, so typing there goes
    // through setRouteAmount; a stop keeps its own figure.
    const onAmount = (v: string) =>
      cell.route ? setRouteAmount(cell.route, v) : setAmount(cell.key, v);

    if (!editMode) {
      const val = cell.amount > 0 ? `Rs. ${money(cell.amount)}` : '—';
      const freq = cell.amount > 0 ? freqLabel(cell.frequency) : '';
      return (
        <td className={`py-2 px-3 text-right whitespace-nowrap ${indent ? 'pl-8' : ''}`}>
          {cell.amount > 0 ? (
            <span className="inline-flex flex-col items-end leading-tight">
              <span className={`text-[11px] font-extrabold font-mono ${bad ? 'text-rose-600' : 'text-emerald-700'}`}>Rs. {money(cell.amount)}</span>
              <span className="text-[9px] font-bold text-slate-400 uppercase">{freq}</span>
            </span>
          ) : (
            <span className="text-[11px] text-slate-300 font-semibold">not billed</span>
          )}
        </td>
      );
    }
    return (
      <td className={`py-2 px-3 ${indent ? 'pl-8' : ''}`}>
        <div className="flex items-center justify-end gap-1.5">
          <input
            type="number" min={0} placeholder={cell.suggested ? String(cell.suggested) : '0'}
            value={cell.amount || ''}
            onChange={e => onAmount(e.target.value)}
            className={`w-24 px-2 py-1.5 border rounded-xl text-[11px] font-bold text-right font-mono focus:outline-none focus:ring-2 transition-colors
              ${bad
                ? 'border-rose-400 bg-rose-50 focus:ring-rose-300 text-rose-700'
                : cell.dirty
                  ? 'border-amber-400 bg-amber-50 focus:ring-amber-300 text-amber-800'
                  : 'border-slate-200 bg-white focus:ring-sky-400/40 focus:border-sky-300'}`}
          />
          <select
            value={cell.frequency}
            onChange={e => setFrequency(cell.key, e.target.value as TransportFrequency)}
            disabled={cell.amount <= 0}
            title={cell.amount <= 0 ? 'Set an amount before choosing how often to bill' : 'How often this fare is collected'}
            className={`px-1.5 py-1.5 border rounded-xl text-[10px] font-bold focus:outline-none focus:ring-2 transition-colors
              ${cell.amount > 0
                ? 'border-slate-200 bg-white text-slate-600 focus:ring-sky-400/40'
                : 'border-slate-100 bg-slate-50 text-slate-300 cursor-not-allowed'}`}>
            {FREQUENCIES.map(f => <option key={f.value} value={f.value}>{f.short}</option>)}
          </select>
        </div>
        {cell.dirty && cell.amount > 0 && cell.suggested > 0 && cell.amount !== cell.suggested && (
          <button onClick={() => useSuggestedFor(cell)}
            className="text-[9px] font-bold text-slate-400 hover:text-sky-600 underline decoration-dotted ml-auto mt-0.5 block">
            route list: {money(cell.suggested)}
          </button>
        )}
        {bad && (
          <p className="text-[9px] font-bold text-rose-600 ml-auto mt-0.5 block">
            ⛔ above route fare
          </p>
        )}
      </td>
    );
  };

  if (loading && !grid.length) {
    return (
      <div className="animate-fadeIn space-y-3.5">
        <PageHeader dense theme={theme} emoji="🚌" title="Transport Fee Setup"
          subtitle="Route and stop fares for the session" />
        <Panel><LoadingState theme={theme} label="Loading fare setup…" /></Panel>
      </div>
    );
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="💵" title="Transport Fee Setup"
        subtitle="What each route and stop charges this session — the fare a bus student is billed 🚌"
        badge={{ emoji: '📆', value: yearName, label: 'Session' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="🛣️" label="Routes" value={grid.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="💰" label="Fares Set" value={stats.priced} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="📍" label="Stop Fares" value={stats.stops} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="🛣️" label="Route Fares" value={stats.routes} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="📈" label="Top Rate / Year"
          value={`Rs. ${money(stats.topRate)}`} tint="bg-amber-400" hint="highest single fare, not a collection total" />
      </div>

      {yearNotice && <NoticeBar tone="sky" emoji="📆">{yearNotice}</NoticeBar>}

      <Panel>
        <div className="p-4 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="w-9 h-9 bg-gradient-to-br from-emerald-100 to-teal-100 text-emerald-600 rounded-2xl flex items-center justify-center shrink-0">📆</span>
            <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Academic Year</label>
            <select value={selectedYear} onChange={e => setSelectedYear(e.target.value ? Number(e.target.value) : 0)}
              className={inp}>
              <option value="">Select session</option>
              {years.map(y => <option key={y.id} value={y.id}>{y.name}{y.is_current ? ' (Current)' : ''}</option>)}
            </select>
            <Badge tone="sky">{grid.length} routes</Badge>
            {stats.priced === 0 && <Badge tone="amber">⚠️ no fares set</Badge>}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {editMode ? (
              <>
                {hasChanges && (
                  <span className="bg-amber-50 text-amber-700 px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border border-amber-100">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                    {dirtyCells.length} unsaved
                  </span>
                )}
                <button onClick={handleSave} disabled={saving || !hasChanges || violations.length > 0}
                  className="px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-bold rounded-2xl shadow-lg shadow-emerald-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2">
                  {saving ? <>💾 Saving…</> : violations.length > 0
                    ? <>⛔ Fix {violations.length} pricing issue{violations.length === 1 ? '' : 's'}</>
                    : <>💾 Save Fares</>}
                </button>
                <button onClick={cancelEdit}
                  className="px-3.5 py-2.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-bold rounded-2xl transition-all">
                  ✕ Cancel
                </button>
              </>
            ) : (
              <button onClick={() => setEditMode(true)} disabled={!grid.length}
                className="px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-bold rounded-2xl shadow-lg shadow-emerald-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-50 flex items-center gap-2">
                <span>✏️</span> Set Fares
              </button>
            )}
          </div>
        </div>
      </Panel>

      {violations.length > 0 && (
        <div className="rounded-2xl border-2 border-rose-200 bg-rose-50/70 p-4 animate-fadeIn">
        <div className="mb-2">
          <p className="text-sm font-extrabold text-rose-700 font-heading">
            ⛔ {violations.length} stop fare{violations.length === 1 ? '' : 's'} cannot be saved
          </p>
          <p className="text-[11px] text-rose-600 mt-0.5">
            A stop fare cannot be more than its whole-route fare — the stop is part of
            that route, so charging extra for it makes no sense.
          </p>
        </div>
          <div className="space-y-1.5 max-h-52 overflow-y-auto">
            {violations.map(v => (
              <div key={`${v.routeId}-${v.stopId}`}
                className="flex items-center justify-between gap-3 bg-white border border-rose-100 rounded-xl px-3 py-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-slate-700 truncate">
                    🛣️ {v.routeName} <span className="text-slate-300">·</span> 📍 {v.stopName}
                  </p>
                  <p className="text-[10px] text-rose-600 mt-0.5">
                    stop Rs. {money(v.amount)} · whole route Rs. {money(v.routeAmount)} ·
                    needs to be {v.routeAmount ? 'Rs. ' + money(v.routeAmount) : 'cleared'} or less
                  </p>
                </div>
                <button
                  onClick={() => setAmount(`s${v.stopId}`, String(v.routeAmount))}
                  className="px-2.5 py-1 text-[10px] font-bold text-white bg-rose-500 hover:bg-rose-600 rounded-lg transition-colors shrink-0">
                  Set to Rs. {money(v.routeAmount)}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {stats.priced === 0 && !loading && (
        <NoticeBar tone="amber" emoji="💡">
          No fare is set for this session, so bus students are not charged transport. Set a
          route fare, then fill its stops — a stop fare overrides its route for anyone
          boarding there.
        </NoticeBar>
      )}

      {loading ? (
        <Panel><LoadingState theme={theme} label="Loading routes…" /></Panel>
      ) : grid.length === 0 ? (
        <Panel>
          <EmptyState theme={theme} emoji="🛣️" title="No active routes"
            hint="Create routes and stops on the Transport page first, then come back to set their fares here."
            actionLabel="↩ Go to Transport" onAction={() => { window.location.href = '/transport'; }} />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {grid.map(route => {
            const routeCell = cells[`r${route.id}`];
            const stopTotal = route.stops.reduce(
              (sum, st) => sum + (cells[`s${st.id}`]?.amount || 0), 0);
            const unpricedStops = route.stops.filter(st => !(cells[`s${st.id}`]?.amount > 0)).length;

            return (
              <Panel key={route.id}>
                <div className="px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-emerald-50/70 to-teal-50/40
                  flex items-start justify-between gap-2 flex-wrap">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-800 font-heading flex items-center gap-1.5">
                      <span>🛣️</span><span className="truncate">{route.name}</span>
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                      🟢 {route.start_point || '—'} → 🔴 {route.end_point || '—'} · 📍 {route.distance_km} km
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {unpricedStops > 0 && route.stops.length > 0 && (
                      <Badge tone="slate">{route.stops.length - unpricedStops}/{route.stops.length} stops</Badge>
                    )}
                    {editMode && routeCell && routeCell.suggested > 0 && (
                      <button onClick={() => applyRouteToStops(route.id)}
                        title="Copy the route's listed fare onto every stop on this route, then fine-tune"
                        className="px-2 py-1 text-[10px] font-bold text-emerald-700 bg-white border border-emerald-200 hover:bg-emerald-50 rounded-lg transition-colors">
                        ↓ Fill stops
                    </button>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Transport Fee Setup</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th>Applies to</Th>
                        <Th align="right">Fare</Th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-slate-50 bg-white">
                        <td className="py-2 px-3">
                          <span className="flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                            <span className="font-bold text-slate-700">Whole route</span>
                            <span className="text-[9px] text-slate-400 font-medium">
                              (no stop chosen)
                            </span>
                          </span>
                        </td>
                        {routeCell && cellInput(routeCell, false)}
                      </tr>

                      {route.stops.map(st => {
                        const cell = cells[`s${st.id}`];
                        return (
                          <tr key={st.id} className="border-b border-slate-50 last:border-0 hover:bg-emerald-50/30 transition-colors">
                            <td className="py-2 px-3 pl-8">
                              <span className="flex items-center gap-1.5">
                                <span className="text-[10px] text-slate-300 font-bold shrink-0">#{st.order}</span>
                                <span className="text-slate-600 font-medium truncate">{st.name}</span>
                                {st.arrival_time && (
                                  <span className="text-[9px] text-slate-400 font-mono shrink-0">🕒 {st.arrival_time.slice(0, 5)}</span>
                                )}
                              </span>
                            </td>
                            {cell && cellInput(cell, true)}
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-slate-100 bg-slate-50/60">
                        <td className="py-2 px-3 text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                          Stops subtotal
                        </td>
                        <td className="py-2 px-3 text-right text-[11px] font-extrabold font-mono text-emerald-700">
                          Rs. {money(stopTotal)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
}
