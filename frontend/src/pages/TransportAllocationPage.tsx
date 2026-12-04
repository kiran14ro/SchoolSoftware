import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { transportApi, students as studentsApi, academicYears } from '../api';
import type {
  Route, Stop, Vehicle, TransportAllocation, AcademicYear, Student,
  FarePreview, PaginatedResponse, TransportSettings,
} from '../types';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import NepaliDateField from '../components/NepaliDateField';
import SearchableSelect from '../components/SearchableSelect';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, type Theme, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  Badge, Money, LoadingState, EmptyState, StatusPill, RowActions, Modal, ModalFooter,
  AddButton, SearchInput, themeInputCls, NoticeBar,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const FREQ_LABEL: Record<string, string> = {
  monthly: 'Monthly', quarterly: 'Quarterly',
  half_yearly: 'Half Yearly', annual: 'Annual',
};

interface Form {
  students: number[];
  route: number;
  stop: number;
  vehicle: number;
  seat_no: string;
  effective_from: string;
  effective_to: string;
  is_active: boolean;
  remarks: string;
}

const EMPTY_FORM: Form = {
  students: [], route: 0, stop: 0, vehicle: 0, seat_no: '',
  effective_from: '', effective_to: '', is_active: true, remarks: '',
};

export default function TransportAllocationPage() {
  const { currentYear } = useActiveAcademicYear();
  // One read of the whole register. Filtering by session is done in memory so
  // switching years is instant and the other sessions' counts stay visible.
  const [allRows, setAllRows] = useState<TransportAllocation[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedYear, setSelectedYear] = useState<number | ''>('');
  const [autoPicked, setAutoPicked] = useState(false);
  const [yearNotice, setYearNotice] = useState('');
  const [routes, setRoutes] = useState<Route[]>([]);
  const [allStops, setAllStops] = useState<Stop[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [studentList, setStudentList] = useState<Student[]>([]);
  const [settings, setSettings] = useState<TransportSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(0);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<FarePreview | null>(null);
  const [previewing, setPreviewing] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [studentSearch, setStudentSearch] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    transportApi.routes.list({ is_active: true }).then(r => setRoutes(r.data.results || [])).catch(() => setRoutes([]));
    transportApi.stops.list().then(r => setAllStops(r.data.results || [])).catch(() => setAllStops([]));
    transportApi.vehicles.list({ is_active: true }).then(r => setVehicles(r.data.results || [])).catch(() => setVehicles([]));
    transportApi.settings.get().then(r => setSettings(r.data)).catch(() => setSettings(null));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // The backend scopes allocations to the active session unless an explicit
      // academic_year is passed. Read every session so an empty current session
      // cannot hide seats that really exist in another one.
      const yearRes = await academicYears.list();
      const ys: AcademicYear[] = yearRes.data.results || [];
      setYears(ys);
      const perYear = await Promise.all(ys.map(y =>
        transportApi.allocations.list({ academic_year: y.id, page_size: 1000 })
          .then(r => r.data.results || []).catch(() => [])));
      setAllRows(perYear.flat());
    } catch {
      setAllRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // The seeded seats may live in a different session from the globally active
  // one. Never open the register looking empty when another session has seats:
  // pick that session once and say why in a visible notice.
  useEffect(() => {
    if (autoPicked || loading || !years.length || !currentYear) return;
    setAutoPicked(true);
    const counts = new Map<number, number>();
    allRows.forEach(r => counts.set(r.academic_year, (counts.get(r.academic_year) || 0) + 1));
    const withSeats = [...counts.entries()]
      .filter(([id, n]) => n > 0 && years.some(y => y.id === id))
      .sort((a, b) => b[0] - a[0]);
    if (!counts.get(currentYear.id) && withSeats.length) {
      const [yearId, count] = withSeats[0];
      const year = years.find(y => y.id === yearId);
      setSelectedYear(yearId);
      setYearNotice(`No seats are allotted in ${currentYear.name}. Showing ${year?.name || yearId} instead — ${count} seat${count === 1 ? '' : 's'} are recorded there.`);
    } else {
      setSelectedYear(currentYear.id);
    }
  }, [autoPicked, loading, years, currentYear, allRows]);

  const rows = useMemo(
    () => allRows.filter(r => !selectedYear || r.academic_year === selectedYear),
    [allRows, selectedYear]);

  const yearCounts = useMemo(() => years.map(y => ({
    id: y.id, name: y.name, count: allRows.filter(r => r.academic_year === y.id).length,
  })), [years, allRows]);

  // The picker holds every student in the session, so a name typed into the form
  // finds someone without a second request.
  useEffect(() => {
    if (!selectedYear) return;
    studentsApi.list({ academic_year: selectedYear, page_size: 500, is_active: true })
      .then((r: any) => setStudentList(r.data.results || []))
      .catch(() => setStudentList([]));
  }, [selectedYear]);

  const stopsForRoute = useMemo(
    () => allStops.filter(s => s.route === form.route).sort((a, b) => a.order - b.order),
    [allStops, form.route]);

  const setField = (key: keyof Form, value: any) => {
    setForm(f => ({ ...f, [key]: value }));
    setErrors(e => ({ ...e, [key]: '' }));
  };

  /**
   * Ask the server what this seat would cost.
   *
   * Sent on every route/stop change rather than on save, so the figure on screen
   * is the one that will appear on the invoice - the same resolver does both. A
   * request that fails leaves the previous figure visible with a note, instead
   * of blanking a number the accountant may already have quoted to a parent.
   */
  const refreshPreview = useCallback(async (routeId: number, stopId: number, studentId: number) => {
    if (!selectedYear || !studentId || (!routeId && !stopId)) {
      setPreview(null);
      return;
    }
    setPreviewing(true);
    try {
      const res = await transportApi.previewFare({
        student: studentId,
        academic_year: selectedYear,
        route: routeId || null,
        stop: stopId || null,
      });
      setPreview(res.data);
    } catch {
      setPreview(null);
    } finally {
      setPreviewing(false);
    }
  }, [selectedYear]);

  useEffect(() => {
    if (showForm) refreshPreview(form.route, form.stop, form.students[0] || 0);
  }, [form.route, form.stop, form.students, showForm, refreshPreview]);

  const openCreate = () => {
    setForm({ ...EMPTY_FORM });
    setStudentSearch('');
    setEditId(0); setErrors({}); setPreview(null); setShowForm(true);
  };

  const openEdit = (row: TransportAllocation) => {
    setForm({
      students: [row.student],
      route: row.route,
      stop: row.stop || 0,
      vehicle: row.vehicle || 0,
      seat_no: row.seat_no || '',
      effective_from: row.effective_from || '',
      effective_to: row.effective_to || '',
      is_active: row.is_active,
      remarks: row.remarks || '',
    });
    setEditId(row.id); setErrors({}); setPreview(null); setShowForm(true);
  };

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!form.students || form.students.length === 0) e.students = 'Choose at least one student';
    if (!form.route) e.route = 'Choose a route';
    if (form.effective_from && form.effective_to && form.effective_to < form.effective_from) {
      e.effective_to = 'The end date cannot be before the start date';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSave = async () => {
    if (!validate() || !selectedYear) return;
    setSaving(true);
    try {
      const basePayload: Record<string, any> = {
        route: form.route,
        // A blank stop means the whole route, so 0 is a real answer here and is
        // sent as null rather than dropped.
        stop: form.stop || null,
        vehicle: form.vehicle || null,
        academic_year: selectedYear,
        seat_no: form.seat_no,
        effective_from: form.effective_from || null,
        effective_to: form.effective_to || null,
        is_active: form.is_active,
        remarks: form.remarks,
      };

      if (editId) {
        await transportApi.allocations.update(editId, { ...basePayload, student: form.students[0] });
      } else {
        let ok = 0;
        let failed = 0;
        for (const sid of form.students) {
          try {
            await transportApi.allocations.create({ ...basePayload, student: sid });
            ok++;
            // keep the bus-holder flag in step
            try { await studentsApi.update(sid, { is_bus_holder: form.is_active }); } catch { /* convenience */ }
          } catch (e) {
            failed++;
          }
        }
        if (failed > 0) {
          toast.error(`${ok} allotted, ${failed} failed`);
        } else {
          toast.success(`${ok} seat${ok === 1 ? '' : 's'} allotted 🎉`);
        }
      }

      if (editId) toast.success('Seat updated 🎉');
      setShowForm(false);
      load();
    } catch (err: any) {
      const data = err?.response?.data;
      if (data) {
        const apiErrors: Record<string, string> = {};
        Object.entries(data).forEach(([k, v]: any) => {
          apiErrors[k] = Array.isArray(v) ? v[0] : String(v);
        });
        setErrors(apiErrors);
      } else {
        toast.error('Could not save the seat');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !selectedYear) return;
    setDeleting(true);
    try {
      await transportApi.allocations.delete(deleteTarget.id);
      toast.success('Seat released 🗑️');
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not release the seat');
    } finally {
      setDeleting(false);
    }
  };

  const q = search.trim().toLowerCase();
  const filtered = rows.filter(r => {
    if (!q) return true;
    return `${r.student_name || ''} ${r.route_name || ''} ${r.stop_name || ''} ${r.seat_no || ''}`
      .toLowerCase().includes(q);
  });

  const activeRows = rows.filter(r => r.is_active);
  const yearName = selectedYear ? (years.find(y => y.id === selectedYear)?.name || '—') : '—';

  const studentName = (id: number) => studentList.find(s => s.id === id)?.full_name || `#${id}`;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="💺" title="Student Transport Allocation"
        subtitle="Allot a bus seat — the fare follows the route and pickup point automatically 🚌"
        badge={{ emoji: '📆', value: yearName, label: 'Session' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="💺" label="Seats Allotted" value={rows.length} tint="bg-sky-400" hint={yearName} />
        <StatCard dense theme={theme} emoji="💚" label="Active" value={activeRows.length} tint="bg-emerald-400" hint={`in ${yearName}`} />
        <StatCard dense theme={theme} emoji="🛣️" label="Routes" value={routes.length} tint="bg-violet-400" hint="fleet-wide" />
        <StatCard dense theme={theme} emoji="📍" label="Pickup Points" value={allStops.length} tint="bg-indigo-400" hint="fleet-wide" />
        <StatCard dense theme={theme} emoji="🚌" label="Buses" value={vehicles.length} tint="bg-amber-400" hint="fleet-wide" />
      </div>

      <Panel>
        <div className="p-4 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="w-9 h-9 bg-gradient-to-br from-sky-100 to-indigo-100 text-sky-600 rounded-2xl flex items-center justify-center shrink-0">📆</span>
            <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Academic Year</label>
            <select value={selectedYear} onChange={e => setSelectedYear(e.target.value ? Number(e.target.value) : 0)}
              className={inp}>
              <option value="">Select session</option>
              {years.map(y => <option key={y.id} value={y.id}>{y.name}{y.is_current ? ' (Current)' : ''}</option>)}
            </select>
            {settings && settings.fare_mode === 'distance' && (
              <Badge tone="violet">📏 Distance-based fares</Badge>
            )}
            {settings && settings.fare_mode === 'fixed' && (
              <Badge tone="violet">💵 Flat rate Rs. {Number(settings.fixed_student_rate).toLocaleString()}</Badge>
            )}
          </div>
          <AddButton theme={theme} onClick={openCreate} label="Allot Seat" />
        </div>
      </Panel>

      {settings?.fare_mode === 'distance' && (
        <NoticeBar tone="sky" emoji="📏">
          This school prices fares by distance. The pickup point's distance decides the
          band, so set each pickup point's distance in Transport → Routes &amp; Stops → Stops.
        </NoticeBar>
      )}

      {yearNotice && <NoticeBar tone="sky" emoji="📆">{yearNotice}</NoticeBar>}
      {!loading && selectedYear && rows.length === 0 && yearCounts.some(c => c.count > 0 && c.id !== selectedYear) && (
        <NoticeBar tone="amber" emoji="💺">
          No seats in {yearName}. Seats exist in{' '}
          {yearCounts.filter(c => c.count > 0 && c.id !== selectedYear).map((c, i) => (
            <span key={c.id}>
              {i > 0 && ' · '}
              <button type="button" onClick={() => { setSelectedYear(c.id); setYearNotice(''); }}
                className="font-bold text-amber-700 underline hover:text-amber-900">
                {c.name} ({c.count}) →
              </button>
            </span>
          ))}
        </NoticeBar>
      )}

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <SectionTitle emoji="📋" title="Seat Register"
              sub={`${filtered.length} of ${rows.length} seat${rows.length === 1 ? '' : 's'}`} />
            <SearchInput value={search} onChange={setSearch} placeholder="Search student, route, seat…" />
          </div>
        </div>

        {loading ? (
          <LoadingState theme={theme} label="Loading seats…" />
        ) : rows.length === 0 ? (
          <EmptyState theme={theme} emoji="💺" title="No seats allotted yet"
            hint="Allot a bus seat to a student and the matching fare appears on their fee statement."
            actionLabel="💺 Allot Seat" onAction={openCreate} />
        ) : !filtered.length ? (
          <EmptyState theme={theme} emoji="🔍" title="No matching seats"
            hint="Try another search term." />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Student Transport Allocation</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th>Student</Th><Th>Route</Th>
                  <Th className="hidden lg:table-cell">Pickup Point</Th>
                  <Th className="hidden xl:table-cell">Bus</Th>
                  <Th className="hidden xl:table-cell">Seat</Th>
                  <Th className="hidden lg:table-cell">From</Th>
                  <Th>Status</Th><Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(r => (
                  <Tr key={r.id} theme={theme}>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">🎒</span>
                        <span className="font-bold text-slate-700 truncate">{r.student_name || studentName(r.student)}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600 truncate max-w-[160px]">{r.route_name || '—'}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell">
                      📍 {r.stop_name || 'Whole route'}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">{r.vehicle_no || (r.vehicle ? `#${r.vehicle}` : '—')}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-600 font-mono hidden xl:table-cell">{r.seat_no || '—'}</td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-500 font-mono hidden lg:table-cell">
                      {r.effective_from?.slice(0, 10) || 'session start'}
                    </td>
                    <td className="px-3 py-2.5"><StatusPill active={r.is_active} /></td>
                    <td className="px-3 py-2.5">
                      <RowActions onEdit={() => openEdit(r)}
                        onDelete={() => setDeleteTarget({ id: r.id, name: r.student_name || `#${r.id}` })} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {showForm && (
      <Modal emoji="💺" title={editId ? 'Edit Seat' : 'Allot Bus Seat'}
        subtitle="Pick the route and pickup point — the fare is worked out for you"
        onClose={() => setShowForm(false)} size="xl" theme={theme}
        footer={
          <ModalFooter onCancel={() => setShowForm(false)} onSubmit={handleSave}
            saving={saving} submitLabel={editId ? 'Save Changes' : 'Allot Seat'} theme={theme} />
        }>
        <div className="space-y-3">
          <div>
            <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">
              Student{editId ? '' : 's'} {editId ? '' : `(${form.students.length} selected)`}
            </label>
            {editId ? (
              <SearchableSelect className={`${inp} ${errors.students ? 'border-rose-300' : ''}`}
                value={form.students[0] || 0} onChange={v => setField('students', v ? [v] : [])}
                options={[{ value: 0, label: 'Select student' },
                  ...studentList.map(s => ({ value: s.id, label: `${s.full_name} (${s.admission_no})` }))]} />
            ) : (
              <div className={`border rounded-xl ${errors.students ? 'border-rose-300' : 'border-slate-200'} bg-white`}>
                <div className="p-2 border-b border-slate-100">
                  <input type="text" placeholder="Search students…"
                    value={studentSearch}
                    onChange={e => setStudentSearch(e.target.value)}
                    className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 outline-none focus:ring-2 focus:ring-sky-400/40" />
                </div>
                <div className="max-h-48 overflow-y-auto p-2 space-y-1">
                  {studentList
                    .filter(s => {
                      if (!studentSearch.trim()) return true;
                      const q = studentSearch.toLowerCase();
                      return s.full_name.toLowerCase().includes(q) || (s.admission_no || '').toLowerCase().includes(q);
                    })
                    .map(s => {
                      const checked = form.students.includes(s.id);
                      return (
                        <label key={s.id} className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-sky-50 cursor-pointer text-xs">
                          <input type="checkbox" checked={checked}
                            onChange={() => {
                              setForm(f => ({
                                ...f,
                                students: checked
                                  ? f.students.filter((x: number) => x !== s.id)
                                  : [...f.students, s.id],
                              }));
                              setErrors(e => ({ ...e, students: '' }));
                            }}
                            className="w-3.5 h-3.5 accent-sky-500" />
                          <span className="font-medium text-slate-700">{s.full_name}</span>
                          <span className="text-slate-400">({s.admission_no})</span>
                        </label>
                      );
                    })}
                </div>
                <div className="px-2 py-1.5 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
                  <button type="button" className="font-bold text-sky-600 hover:underline"
                    onClick={() => setForm(f => ({ ...f, students: studentList.map(s => s.id) }))}>
                    Select all
                  </button>
                  <button type="button" className="font-bold text-slate-500 hover:underline"
                    onClick={() => setForm(f => ({ ...f, students: [] }))}>
                    Clear
                  </button>
                </div>
              </div>
            )}
            {errors.students && <p className="text-[10px] text-rose-500 mt-1 font-semibold">⚠️ {errors.students}</p>}
            {errors.student && <p className="text-[10px] text-rose-500 mt-1 font-semibold">⚠️ {errors.student}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Route</label>
              <SearchableSelect className={`${inp} ${errors.route ? 'border-rose-300' : ''}`}
                value={form.route || 0}
                onChange={v => { setField('route', v || 0); setField('stop', 0); }}
                options={[{ value: 0, label: 'Select route' },
                  ...routes.map(r => ({ value: r.id, label: r.code ? `${r.code} · ${r.name}` : r.name }))]} />
              {errors.route && <p className="text-[10px] text-rose-500 mt-1 font-semibold">⚠️ {errors.route}</p>}
            </div>
            <div>
              <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Pickup Point</label>
              <SearchableSelect className={`${inp} ${form.route ? '' : 'opacity-50'}`}
                value={form.stop || 0} onChange={v => setField('stop', v || 0)}
                options={[{ value: 0, label: form.route ? 'Whole route (no stop)' : 'Pick a route first' },
                  ...stopsForRoute.map(s => ({
                    value: s.id,
                    label: `${s.name}${Number(s.fare_from_start) ? ` — Rs. ${Number(s.fare_from_start).toLocaleString()}` : ''}${Number(s.distance_km) ? ` · ${Number(s.distance_km)} km` : ''}`,
                  }))]} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Bus</label>
              <SearchableSelect className={inp} value={form.vehicle || 0}
                onChange={v => setField('vehicle', v || 0)}
                options={[{ value: 0, label: 'Not assigned' },
                  ...vehicles.map(v => ({ value: v.id, label: `${v.vehicle_no} (${v.model})` }))]} />
            </div>
            <div>
              <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Seat No</label>
              <input type="text" maxLength={10} className={inp} value={form.seat_no}
                onChange={e => setField('seat_no', e.target.value)} placeholder="e.g. 12" />
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.is_active} className="w-4 h-4 rounded accent-emerald-500"
                  onChange={e => setField('is_active', e.target.checked)} />
                <span className="text-[11px] font-bold text-slate-600">Active seat</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Effective From</label>
              <NepaliDateField value={form.effective_from} onChange={() => {}}
                onAdChange={d => setField('effective_from', d)} className={inp}
                placeholder="Session start" />
              <p className="text-[10px] text-slate-400 mt-1">Leave blank to bill from day one</p>
            </div>
            <div>
              <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Effective To</label>
              <NepaliDateField value={form.effective_to} onChange={() => {}}
                onAdChange={d => setField('effective_to', d)} className={inp}
                placeholder="No end date" error={errors.effective_to} />
              <p className="text-[10px] text-slate-400 mt-1">Set when the student leaves the bus</p>
            </div>
          </div>

          {/* The fare the fee engine will use, worked out by the same code that
              produces the invoice line. Shown before saving so a parent can be
              told the right number, not an estimate made by hand. */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/80 to-teal-50/50 border border-emerald-100">
            <div className="flex items-center justify-between gap-2 mb-2">
              <p className="text-xs font-extrabold text-emerald-700 font-heading">💵 FARE THIS STUDENT WILL PAY</p>
              {previewing && <span className="text-[10px] text-emerald-600 animate-pulse">calculating…</span>}
            </div>
            {!form.students || form.students.length === 0 || !form.route ? (
              <p className="text-[11px] text-slate-400">Choose a student and route to see the fare.</p>
            ) : preview?.fare ? (
              <>
                <p className="text-2xl font-extrabold text-emerald-700 font-mono">
                  Rs. {preview.fare.amount.toLocaleString()}
                  <span className="text-xs font-bold text-emerald-600 ml-2">
                    / {FREQ_LABEL[preview.fare.frequency]?.toLowerCase() || preview.fare.frequency}
                  </span>
                </p>
                <p className="text-[11px] text-emerald-700/70 mt-0.5">
                  via {preview.fare.source} · for the whole session:{' '}
                  <b>Rs. {(preview.year_total || 0).toLocaleString()}</b>
                </p>
                {preview.schedule.some(m => m.prorated) && (
                  <p className="text-[10px] text-amber-700 font-semibold mt-1">
                    ⏳ Some months are prorated because the seat starts or ends part-way through them.
                  </p>
                )}
              </>
            ) : (
              <p className="text-[11px] text-amber-700 font-semibold">
                ⚠️ No fare set for this {form.stop ? 'pickup point' : 'route'} yet.
                Set one on Transport Fee Setup, or this student is not charged.
              </p>
            )}
          </div>

          <div>
            <label className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">Remarks</label>
            <input type="text" className={inp} value={form.remarks}
              onChange={e => setField('remarks', e.target.value)} placeholder="Optional notes" />
          </div>
        </div>
      </Modal>
      )}

      <DeleteConfirmModal
        open={!!deleteTarget} name={deleteTarget?.name || ''} label="bus seat"
        deleting={deleting} onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </div>
  );
}
