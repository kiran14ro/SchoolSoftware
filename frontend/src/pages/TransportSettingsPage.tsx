import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { transportApi, academicYears } from '../api';
import type {
  Route, FareSlab, TransportSettings, AcademicYear, TransportFrequency,
} from '../types';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, type Theme, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  Badge, LoadingState, EmptyState, RowActions, Modal, ModalFooter,
  AddButton, themeInputCls, NoticeBar, Field,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const FARE_MODES = [
  {
    value: 'pickup_point' as const,
    label: 'Pickup point wise',
    emoji: '📍',
    hint: 'Each pickup point carries its own fare. A child boarding further out pays more. The usual choice.',
  },
  {
    value: 'distance' as const,
    label: 'Distance wise (bands)',
    emoji: '📏',
    hint: 'Fares follow distance bands. A stop at 5 km matches whichever band contains 5 km.',
  },
  {
    value: 'route' as const,
    label: 'Whole route only',
    emoji: '🛣️',
    hint: 'One fare for everyone on the route, whatever their pickup point.',
  },
  {
    value: 'fixed' as const,
    label: 'Fixed rate per student',
    emoji: '💵',
    hint: 'The same amount for every bus student, ignoring route and pickup point.',
  },
];

const MID_MONTH_POLICIES = [
  {
    value: 'full' as const, label: 'Full month', emoji: '📅',
    hint: 'Charge the whole month whenever the student rode at all. The most common rule.',
  },
  {
    value: 'half' as const, label: 'Half month', emoji: '✂️',
    hint: 'Charge half when a seat starts or ends part-way through a month.',
  },
  {
    value: 'daily' as const, label: 'Daily prorata', emoji: '🧮',
    hint: 'Charge in proportion to the days actually used.',
  },
  {
    value: 'none' as const, label: 'No charge', emoji: '🚫',
    hint: 'Charge nothing for a partial month. The full month is still charged.',
  },
];

const FREQ_OPTIONS = [
  { value: 'monthly' as const, label: 'Monthly (12x)' },
  { value: 'quarterly' as const, label: 'Quarterly (4x)' },
  { value: 'half_yearly' as const, label: 'Half Yearly (2x)' },
  { value: 'annual' as const, label: 'Annual (1x)' },
];

interface SlabForm {
  id: number;
  route: number;
  from_km: string;
  to_km: string;
  amount: string;
  frequency: TransportFrequency;
}

const EMPTY_SLAB: SlabForm = {
  id: 0, route: 0, from_km: '', to_km: '', amount: '', frequency: 'monthly',
};

export default function TransportSettingsPage() {
  const { currentYear } = useActiveAcademicYear();
  const [settings, setSettings] = useState<TransportSettings | null>(null);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedYear, setSelectedYear] = useState<number | ''>('');
  const [autoPicked, setAutoPicked] = useState(false);
  const [yearNotice, setYearNotice] = useState('');
  const [slabs, setSlabs] = useState<FareSlab[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [showSlab, setShowSlab] = useState(false);
  const [slabForm, setSlabForm] = useState<SlabForm>(EMPTY_SLAB);
  const [slabSaving, setSlabSaving] = useState(false);
  const [slabErrors, setSlabErrors] = useState<Record<string, string>>({});
  const [deleteSlab, setDeleteSlab] = useState<{ id: number; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    transportApi.settings.get().then(r => setSettings(r.data)).catch(() => setSettings(null));
    transportApi.routes.list({ is_active: true }).then(r => setRoutes(r.data.results || [])).catch(() => setRoutes([]));
    academicYears.list().then(r => setYears(r.data.results || [])).catch(() => setYears([]));
  }, []);

  // Bands belong to a session. Where the active session has none, show the one
  // that does instead of an empty table that looks like the feature is broken.
  useEffect(() => {
    if (autoPicked || !years.length || !currentYear) return;
    setAutoPicked(true);
    (async () => {
      const counts = await Promise.all(years.map(y =>
        transportApi.fareSlabs.list({ academic_year: y.id, page_size: 200 })
          .then(r => r.data.results?.length || 0).catch(() => 0)));
      const withBands = years.map((y, i) => ({ year: y, count: counts[i] }))
        .filter(c => c.count > 0).sort((a, b) => b.year.id - a.year.id);
      if (!counts[years.findIndex(y => y.id === currentYear.id)] && withBands.length) {
        const best = withBands[0];
        setSelectedYear(best.year.id);
        setYearNotice(`No distance bands are set for ${currentYear.name}. Showing ${best.year.name} instead — ${best.count} band(s) are recorded there.`);
      } else {
        setSelectedYear(currentYear.id);
      }
    })();
  }, [autoPicked, years, currentYear]);

  const loadSlabs = useCallback(async (year: number) => {
    setLoading(true);
    try {
      const res = await transportApi.fareSlabs.list({ academic_year: year, page_size: 200 });
      setSlabs(res.data.results || []);
    } catch {
      setSlabs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedYear) loadSlabs(selectedYear);
  }, [selectedYear, loadSlabs]);

  const patch = (key: keyof TransportSettings, value: any) => {
    setSettings(s => (s ? { ...s, [key]: value } : s));
    setErrors(e => ({ ...e, [key]: '' }));
  };

  const saveSettings = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      const res = await transportApi.settings.save({
        fare_mode: settings.fare_mode,
        mid_month_policy: settings.mid_month_policy,
        fixed_student_rate: Number(settings.fixed_student_rate || 0),
        allow_multiple_routes: settings.allow_multiple_routes,
        allow_bus_for_hostelers: settings.allow_bus_for_hostelers !== false,
      });
      setSettings(res.data);
      toast.success('Transport policy saved 🎉');
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not save the policy');
    } finally {
      setSaving(false);
    }
  };

  const openSlab = (s?: FareSlab) => {
    if (s) {
      setSlabForm({
        id: s.id, route: s.route,
        from_km: String(s.from_km ?? 0), to_km: s.to_km === null || s.to_km === undefined ? '' : String(s.to_km),
        amount: String(s.amount ?? 0), frequency: s.frequency || 'monthly',
      });
    } else {
      setSlabForm({ ...EMPTY_SLAB });
    }
    setSlabErrors({});
    setShowSlab(true);
  };

  const saveSlab = async () => {
    const e: Record<string, string> = {};
    if (!slabForm.route) e.route = 'Choose a route';
    if (slabForm.from_km === '') e.from_km = 'Enter the starting distance';
    if (slabForm.amount === '') e.amount = 'Enter the fare';
    if (slabForm.to_km !== '') {
      const lo = Number(slabForm.from_km), hi = Number(slabForm.to_km);
      if (!(hi > lo)) e.to_km = 'Must be greater than the lower limit';
    }
    setSlabErrors(e);
    if (Object.keys(e).length || !selectedYear) return;

    setSlabSaving(true);
    try {
      const payload = {
        route: slabForm.route,
        academic_year: selectedYear,
        from_km: Number(slabForm.from_km),
        // A blank upper limit means "and beyond", so it is sent as null rather
        // than left out - otherwise the band would silently become 0.
        to_km: slabForm.to_km === '' ? null : Number(slabForm.to_km),
        amount: Number(slabForm.amount),
        frequency: slabForm.frequency,
      };
      if (slabForm.id) await transportApi.fareSlabs.update(slabForm.id, payload);
      else await transportApi.fareSlabs.create(payload);
      toast.success(slabForm.id ? 'Band updated' : 'Band added 🎉');
      setShowSlab(false);
      loadSlabs(selectedYear);
    } catch (err: any) {
      const data = err?.response?.data;
      if (data) {
        const apiErrors: Record<string, string> = {};
        Object.entries(data).forEach(([k, v]: any) => {
          apiErrors[k] = Array.isArray(v) ? v[0] : String(v);
        });
        setSlabErrors(apiErrors);
      } else {
        toast.error('Could not save the band');
      }
    } finally {
      setSlabSaving(false);
    }
  };

  const removeSlab = async () => {
    if (!deleteSlab || !selectedYear) return;
    setDeleting(true);
    try {
      await transportApi.fareSlabs.delete(deleteSlab.id);
      toast.success('Band removed 🗑️');
      setDeleteSlab(null);
      loadSlabs(selectedYear);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not remove the band');
    } finally {
      setDeleting(false);
    }
  };

  const slabsByRoute = useMemo(() => {
    const map = new Map<number, FareSlab[]>();
    for (const s of slabs) {
      if (!map.has(s.route)) map.set(s.route, []);
      map.get(s.route)!.push(s);
    }
    for (const list of map.values()) list.sort((a, b) => Number(a.from_km) - Number(b.from_km));
    return map;
  }, [slabs]);

  const distanceMode = settings?.fare_mode === 'distance';

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="⚙️" title="Transport Settings"
        subtitle="How fares are worked out, and what happens when a seat starts mid-month 🎯" />

      {!settings ? (
        <Panel><LoadingState theme={theme} label="Loading transport policy…" /></Panel>
      ) : (
        <>
          <Panel>
            <div className="px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-sky-50/80 to-indigo-50/40">
              <SectionTitle emoji="💵" title="How the fare is worked out"
                sub="Pick the rule that matches how your school charges" />
            </div>
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
              {FARE_MODES.map(m => {
                const active = settings.fare_mode === m.value;
                return (
                  <button key={m.value} onClick={() => patch('fare_mode', m.value)}
                    className={`text-left p-4 rounded-2xl border-2 transition-all
                      ${active
                        ? 'border-emerald-400 bg-emerald-50/70 shadow-md'
                        : 'border-slate-200 bg-white hover:border-sky-300 hover:bg-sky-50/40'}`}>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-lg">{m.emoji}</span>
                      <span className={`text-sm font-extrabold ${active ? 'text-emerald-700' : 'text-slate-700'}`}>
                        {m.label}
                      </span>
                      {active && <Badge tone="emerald">● In use</Badge>}
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">{m.hint}</p>
                  </button>
                );
              })}
            </div>
            {settings.fare_mode === 'fixed' && (
              <div className="px-4 pb-4">
                <div className="max-w-xs">
                  <Field label="Flat fare per student (Rs.)">
                    <input type="number" min={0} className={inp}
                      value={settings.fixed_student_rate}
                      onChange={e => patch('fixed_student_rate', e.target.value)}
                      placeholder="e.g. 1500" />
                  </Field>
                  <p className="text-[10px] text-slate-400 mt-1">
                    Applied to every bus student, whatever their route.
                  </p>
                </div>
              </div>
            )}
          </Panel>

          <Panel>
            <div className="px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-amber-50/70 to-rose-50/40">
              <SectionTitle emoji="📅" title="Mid-month transport policy"
                sub="What to charge when a seat starts or ends part-way through a month" />
            </div>
            <div className="p-4">
              <p className="text-[11px] text-slate-500 mb-3">
                A student who takes a seat on 10 Bhadra rode for part of that month. This
                decides what appears on their bill — schools differ, so it is a deliberate
                choice rather than a guess.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                {MID_MONTH_POLICIES.map(p => {
                  const active = settings.mid_month_policy === p.value;
                  return (
                    <button key={p.value} onClick={() => patch('mid_month_policy', p.value)}
                      className={`text-left p-3 rounded-2xl border-2 transition-all
                        ${active
                          ? 'border-amber-400 bg-amber-50/70 shadow-md'
                          : 'border-slate-200 bg-white hover:border-amber-300 hover:bg-amber-50/40'}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span>{p.emoji}</span>
                        <span className={`text-xs font-extrabold ${active ? 'text-amber-700' : 'text-slate-700'}`}>
                          {p.label}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 leading-relaxed">{p.hint}</p>
                    </button>
                  );
                })}
              </div>
              <div className="space-y-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" className="w-4 h-4 rounded accent-sky-500"
                    checked={settings.allow_multiple_routes}
                    onChange={e => patch('allow_multiple_routes', e.target.checked)} />
                  <span className="text-[11px] font-semibold text-slate-600">
                    Allow a student to hold seats on more than one route at once
                  </span>
                </label>
                <label className="flex items-start gap-2 cursor-pointer">
                  <input type="checkbox" className="w-4 h-4 rounded accent-sky-500 mt-0.5"
                    checked={settings.allow_bus_for_hostelers !== false}
                    onChange={e => patch('allow_bus_for_hostelers', e.target.checked)} />
                  <span className="text-[11px] font-semibold text-slate-600">
                    Allow a student who lives in the hostel also to hold a bus seat
                    <span className="block text-[10px] text-slate-400 font-normal mt-0.5">
                      Turn this off for schools that do not run buses for boarders. A
                      resident is already on site, so a bus fare for them is usually a mistake.
                    </span>
                  </span>
                </label>
              </div>
            </div>
            <div className="px-4 pb-4 flex justify-end">
              <button onClick={saveSettings} disabled={saving}
                className="px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-bold rounded-2xl shadow-lg shadow-emerald-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-50 flex items-center gap-2">
                {saving ? <>💾 Saving…</> : <>💾 Save Policy</>}
              </button>
            </div>
          </Panel>

          {yearNotice && <NoticeBar tone="sky" emoji="📆">{yearNotice}</NoticeBar>}

          <Panel>
            <div className="px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-violet-50/70 to-indigo-50/40
              flex items-center justify-between gap-3 flex-wrap">
              <SectionTitle emoji="📏" title="Fare Slabs"
                sub="Distance bands, used only when the mode above is Distance wise" />
              <div className="flex items-center gap-2">
                <select value={selectedYear} className={`${inp} !w-auto`}
                  onChange={e => { setYearNotice(''); setSelectedYear(e.target.value ? Number(e.target.value) : 0); }}>
                  <option value="">Select session</option>
                  {years.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}
                </select>
                <AddButton theme={theme} onClick={() => selectedYear ? openSlab() : toast.error('Select a session first')} label="Add Band" />
              </div>
            </div>

            {!distanceMode ? (
              <div className="p-4">
                <NoticeBar tone="sky" emoji="ℹ️">
                  Fare slabs are only used when the fare mode is <b>Distance wise</b>. You can
                  set them up now and switch the mode later — the bands will be waiting.
                </NoticeBar>
              </div>
            ) : routes.length === 0 ? (
              <EmptyState theme={theme} emoji="🛣️" title="No routes yet"
                hint="Create routes on the Transport page before setting distance bands." />
            ) : (
              <div className="p-4 space-y-3">
                {routes.map(route => {
                  const bands = slabsByRoute.get(route.id) || [];
                  return (
                    <div key={route.id} className="border border-slate-100 rounded-2xl overflow-hidden">
                      <div className="px-4 py-2.5 bg-slate-50/70 flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-slate-700">
                          🛣️ {route.code ? `${route.code} · ` : ''}{route.name}
                        </span>
                        <button onClick={() => openSlab({ id: 0, route: route.id, academic_year: selectedYear as number,
                          from_km: 0, to_km: null, amount: 0, frequency: 'monthly' } as FareSlab)}
                          className="px-2.5 py-1 text-[10px] font-bold text-violet-700 bg-white border border-violet-200 hover:bg-violet-50 rounded-lg transition-colors">
                          ＋ Band
                        </button>
                      </div>
                      {bands.length === 0 ? (
                        <p className="px-4 py-3 text-[11px] text-slate-400">
                          No bands for this route — students on it will not be charged.
                        </p>
                      ) : (
                        <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Transport Settings</caption>
                          <thead className="border-b border-slate-100">
                            <tr>
                              <Th>Distance</Th><Th align="right">Monthly Fare</Th>
                              <Th>Frequency</Th><Th align="right">Actions</Th>
                            </tr>
                          </thead>
                          <tbody>
                            {bands.map(s => (
                              <Tr key={s.id} theme={theme}>
                                <td className="px-3 py-2 font-mono font-bold text-slate-700">
                                  {s.band || `${s.from_km} to ${s.to_km ?? '+'}`}
                                </td>
                                <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700">
                                  Rs. {Number(s.amount).toLocaleString()}
                                </td>
                                <td className="px-3 py-2 text-slate-500">
                                  {FREQ_OPTIONS.find(f => f.value === s.frequency)?.label || s.frequency}
                                </td>
                                <td className="px-3 py-2">
                                  <RowActions onEdit={() => openSlab(s)}
                                    onDelete={() => setDeleteSlab({ id: s.id, name: s.band || String(s.from_km) })} />
                                </td>
                              </Tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {loading && <LoadingState theme={theme} label="Loading bands…" />}
          </Panel>
        </>
      )}

      {showSlab && (
        <Modal emoji="📏" title={slabForm.id ? 'Edit Fare Band' : 'Add Fare Band'}
          subtitle="A distance range and what a student riding that far pays"
          size="md" theme={theme} onClose={() => setShowSlab(false)}
          footer={<ModalFooter onCancel={() => setShowSlab(false)} onSubmit={saveSlab}
            saving={slabSaving} submitLabel={slabForm.id ? 'Save Band' : 'Add Band'} theme={theme} />}>
          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Route</label>
              <select className={`${inp} ${slabErrors.route ? 'border-rose-300' : ''}`}
                value={slabForm.route || 0} onChange={e => setSlabForm(f => ({ ...f, route: Number(e.target.value) }))}>
                <option value={0}>Select route</option>
                {routes.map(r => <option key={r.id} value={r.id}>{r.code ? `${r.code} · ${r.name}` : r.name}</option>)}
              </select>
              {slabErrors.route && <p className="text-[10px] text-rose-500 mt-1 font-semibold">⚠️ {slabErrors.route}</p>}
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">From (km)</label>
                <input type="number" step="0.5" min={0} className={`${inp} ${slabErrors.from_km ? 'border-rose-300' : ''}`}
                  value={slabForm.from_km} onChange={e => setSlabForm(f => ({ ...f, from_km: e.target.value }))} placeholder="0" />
                {slabErrors.from_km && <p className="text-[10px] text-rose-500 mt-1">⚠️ {slabErrors.from_km}</p>}
              </div>
              <div>
                <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">To (km)</label>
                <input type="number" step="0.5" min={0} className={`${inp} ${slabErrors.to_km ? 'border-rose-300' : ''}`}
                  value={slabForm.to_km} onChange={e => setSlabForm(f => ({ ...f, to_km: e.target.value }))} placeholder="blank = ∞" />
                {slabErrors.to_km && <p className="text-[10px] text-rose-500 mt-1">⚠️ {slabErrors.to_km}</p>}
              </div>
              <div>
                <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Fare (Rs.)</label>
                <input type="number" min={0} className={`${inp} ${slabErrors.amount ? 'border-rose-300' : ''}`}
                  value={slabForm.amount} onChange={e => setSlabForm(f => ({ ...f, amount: e.target.value }))} placeholder="1500" />
                {slabErrors.amount && <p className="text-[10px] text-rose-500 mt-1">⚠️ {slabErrors.amount}</p>}
              </div>
            </div>
            <div>
              <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Collected</label>
              <select className={inp} value={slabForm.frequency}
                onChange={e => setSlabForm(f => ({ ...f, frequency: e.target.value as TransportFrequency }))}>
                {FREQ_OPTIONS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
            </div>
            <NoticeBar tone="sky" emoji="ℹ️">
              A stop's distance matches the first band that contains it. Leave the upper limit
              blank for the last band — "8 km and beyond".
            </NoticeBar>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={!!deleteSlab} name={deleteSlab?.name || ''} label="fare band"
        deleting={deleting} onConfirm={removeSlab} onCancel={() => setDeleteSlab(null)} />
    </div>
  );
}
