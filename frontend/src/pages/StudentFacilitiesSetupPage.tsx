import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  LoadingState, EmptyState, Badge, SearchInput, themeInputCls,
} from '../components/CuteUI';
import NepaliDateField from '../components/NepaliDateField';
import { facilityApi, academicYears, students, feeHeads, classrooms } from '../api';
import type { Facility, StudentFacility } from '../types';
import { BENEFIT_TYPES } from '../types';
import { getLocalDateString } from '../utils/nepaliDate';

const CATEGORIES = [
  { label: 'Meal / Canteen', value: 'meal' },
  { label: 'Sports', value: 'sports' },
  { label: 'Extra-Curricular', value: 'eca' },
  { label: 'Academic Support', value: 'academic' },
  { label: 'Student Welfare', value: 'welfare' },
  { label: 'Other', value: 'other' },
];

const STATUSES = [
  { value: 'active', label: '🟢 Active', tone: 'emerald' as const },
  { value: 'pending', label: '🟡 Pending', tone: 'amber' as const },
  { value: 'rejected', label: '🔴 Rejected', tone: 'rose' as const },
  { value: 'ended', label: '⚪ Ended', tone: 'slate' as const },
];

const fmt = (v: any) =>
  Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const statusMeta = (s: string) => STATUSES.find(x => x.value === s) || { value: s, label: s, tone: 'slate' as const };

type Tab = 'enrollments' | 'master' | 'reports';

export default function StudentFacilitiesSetupPage() {
  const [tab, setTab] = useState<Tab>('enrollments');

  const [years, setYears] = useState<any[]>([]);
  const [studentList, setStudentList] = useState<any[]>([]);
  const [classList, setClassList] = useState<any[]>([]);
  const [headList, setHeadList] = useState<any[]>([]);
  const [masters, setMasters] = useState<Facility[]>([]);
  const [rows, setRows] = useState<StudentFacility[]>([]);
  const [loading, setLoading] = useState(false);

  const [session, setSession] = useState<number | ''>('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const [showEnroll, setShowEnroll] = useState(false);
  const [assignMode, setAssignMode] = useState<'student' | 'class'>('student');
  const [showMaster, setShowMaster] = useState(false);
  const [rejecting, setRejecting] = useState<StudentFacility | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [historyFor, setHistoryFor] = useState<number | null>(null);
  const [historyRows, setHistoryRows] = useState<StudentFacility[]>([]);

  const [form, setForm] = useState<any>({
    student: '', class_room: '', facility: '', start_date: '', end_date: '', detail: '',
  });
  const [masterForm, setMasterForm] = useState<any>({
    name: '', code: '', category: 'other', fee_head: '',
    is_fee_applicable: true, requires_approval: false, is_active: true,
    description: '',
  });

  useEffect(() => {
    (async () => {
      const [y, s, c, h, m] = await Promise.allSettled([
        academicYears.list(),
        students.list({ page_size: 500 }),
        classrooms.list({ page_size: 500 }),
        feeHeads.list({ page_size: 500 }),
        facilityApi.listMaster({ page_size: 500 }),
      ]);
      if (y.status === 'fulfilled') {
        const list = y.value.data.results || [];
        setYears(list);
        const cur = list.find((a: any) => a.is_current) || list[0];
        if (cur) setSession(cur.id);
      }
      if (s.status === 'fulfilled') setStudentList(s.value.data.results || []);
      if (c.status === 'fulfilled') setClassList(c.value.data.results || []);
      if (h.status === 'fulfilled') setHeadList(h.value.data.results || []);
      if (m.status === 'fulfilled') setMasters(m.value.data.results || []);
    })();
  }, []);

  const load = async () => {
    setLoading(true);
    try {
      const res = await facilityApi.enrollments({
        page_size: 500,
        ...(session ? { academic_year: session } : { all_sessions: true }),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      setRows(res.data?.results || []);
    } catch {
      setRows([]);
      toast.error('Could not load facility assignments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [session, statusFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(r =>
      (r.student_name || '').toLowerCase().includes(q)
      || (r.admission_no || '').toLowerCase().includes(q)
      || (r.facility_name || '').toLowerCase().includes(q)
      || (r.detail || '').toLowerCase().includes(q));
  }, [rows, search]);

  const stats = useMemo(() => ({
    active: rows.filter(r => r.status === 'active').length,
    pending: rows.filter(r => r.status === 'pending').length,
    ended: rows.filter(r => r.status === 'ended').length,
    students: new Set(rows.map(r => r.student)).size,
  }), [rows]);

  const yearName = (id: any) => years.find(y => String(y.id) === String(id))?.name || '';

  const submitEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.facility) {
      toast.error('Choose a facility');
      return;
    }
    if (assignMode === 'student' && !form.student) {
      toast.error('Choose a student and a facility');
      return;
    }
    if (assignMode === 'class' && (!form.class_room || !session)) {
      toast.error('Choose a class, a session and a facility');
      return;
    }
    const common = {
      facility: Number(form.facility),
      ...(session ? { academic_year: session } : {}),
      ...(form.start_date ? { start_date: form.start_date } : {}),
      ...(form.end_date ? { end_date: form.end_date } : {}),
      ...(form.detail ? { detail: form.detail } : {}),
    };
    try {
      if (assignMode === 'class') {
        const res = await facilityApi.assignClass({
          ...common,
          academic_year: session as number,
          class_room: Number(form.class_room),
        });
        const d = res.data;
        if (d.count > 0) {
          toast.success(`Assigned to ${d.count} student${d.count === 1 ? '' : 's'} in ${d.class_room}`);
        } else {
          toast.error('No new assignments were made');
        }
        if (d.skipped?.length) {
          toast(`${d.skipped.length} already assigned — skipped`, { icon: '⚠️' });
        }
      } else {
        await facilityApi.enroll({ ...common, student: Number(form.student) });
        toast.success('Assigned');
      }
      setShowEnroll(false);
      setForm({ student: '', class_room: '', facility: '', start_date: '', end_date: '', detail: '' });
      load();
    } catch (e: any) {
      const d = e?.response?.data;
      toast.error(typeof d === 'string' ? d : String(Object.values(d || {}).flat()[0] || 'Could not assign'));
    }
  };

  const submitMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!masterForm.name.trim() || !masterForm.code.trim()) {
      toast.error('Name and code are both required');
      return;
    }
    try {
      await facilityApi.master.create({
        ...masterForm,
        fee_head: masterForm.fee_head ? Number(masterForm.fee_head) : null,
      });
      toast.success('Facility type added');
      setShowMaster(false);
      setMasterForm({ name: '', code: '', category: 'other', fee_head: '', is_fee_applicable: true, requires_approval: false, is_active: true, description: '' });
      const m = await facilityApi.listMaster({ page_size: 500 });
      setMasters(m.data?.results || []);
    } catch (e: any) {
      const d = e?.response?.data;
      toast.error(typeof d === 'string' ? d : String(Object.values(d || {}).flat()[0] || 'Could not save'));
    }
  };

  const toggleMaster = async (m: Facility) => {
    try {
      await facilityApi.master.update(m.id, { is_active: !m.is_active });
      const res = await facilityApi.listMaster({ page_size: 500 });
      setMasters(res.data?.results || []);
      toast.success(m.is_active ? 'Facility type deactivated' : 'Facility type activated');
    } catch {
      toast.error('Could not update the facility type');
    }
  };

  const approve = async (row: StudentFacility) => {
    try {
      await facilityApi.approve(row.id);
      toast.success(`Approved for ${row.student_name}`);
      load();
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || 'Could not approve');
    }
  };

  const submitReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejecting) return;
    if (!rejectReason.trim()) {
      toast.error('A reason is required so the student can be told');
      return;
    }
    try {
      await facilityApi.reject(rejecting.id, rejectReason.trim());
      toast.success('Rejected');
      setRejecting(null);
      setRejectReason('');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not reject');
    }
  };

  const endAssignment = async (row: StudentFacility) => {
    if (!confirm(`End "${row.facility_name}" for ${row.student_name}? The record is kept for history.`)) return;
    try {
      await facilityApi.endEnrollment(row.id);
      toast.success('Ended — kept in history');
      load();
    } catch {
      toast.error('Could not end the assignment');
    }
  };

  const openHistory = async (row: StudentFacility) => {
    setHistoryFor(row.student);
    try {
      const res = await facilityApi.history(row.student);
      setHistoryRows(res.data || []);
    } catch {
      setHistoryRows([]);
    }
  };

  const TAB_META: Array<{ key: Tab; label: string; emoji: string }> = [
    { key: 'enrollments', label: 'Assignments', emoji: '👨‍🎓' },
    { key: 'master', label: 'Facility Types', emoji: '🏷️' },
    { key: 'reports', label: 'Reports', emoji: '📊' },
  ];

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader
        dense
        theme={THEMES.sky}
        emoji="🏷️"
        title="Student Facilities & Benefits"
        subtitle={`Assignments, approvals and history${session ? ` · ${yearName(session)}` : ''}`}
        badge={{ emoji: '🟢', value: String(stats.active), label: 'Active' }}
      />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="👨‍🎓" label="Students" value={stats.students} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="🟢" label="Active" value={stats.active} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="🟡" label="Awaiting Approval" value={stats.pending} tint="bg-amber-400" />
        <StatCard dense theme={THEMES.sky} emoji="⚪" label="Ended" value={stats.ended} tint="bg-slate-400" />
        <StatCard dense theme={THEMES.sky} emoji="🏷️" label="Facility Types" value={masters.length} tint="bg-violet-400" />
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {TAB_META.map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-3.5 py-1.5 rounded-2xl text-[11px] font-bold transition border ${
              tab === t.key
                ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-sky-50'
            }`}
          >
            {t.emoji} {t.label}
          </button>
        ))}
      </div>

      {tab === 'enrollments' && (
        <Panel>
          <div className="p-4">
            <SectionTitle
              emoji="👨‍🎓"
              title="Student Facility Assignments"
              sub="Transport, hostel and library stay in their own modules"
              right={
                <button
                  onClick={() => setShowEnroll(true)}
                  className="px-3 py-1.5 rounded-2xl text-[11px] font-bold text-white bg-sky-600 hover:bg-sky-700 transition shadow-sm"
                >
                  ➕ Assign Facility
                </button>
              }
            />

            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <p className="text-[10px] font-bold text-slate-500 mb-1">Session</p>
                <select value={session} onChange={e => setSession(e.target.value ? Number(e.target.value) : '')}
                  className={themeInputCls(THEMES.sky)}>
                  <option value="">All Sessions</option>
                  {years.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}
                </select>
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-500 mb-1">Status</p>
                <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
                  className={themeInputCls(THEMES.sky)}>
                  <option value="">All Statuses</option>
                  {STATUSES.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-500 mb-1">Search</p>
                <SearchInput value={search} onChange={setSearch} placeholder="Student, admission no, facility..." />
              </div>
            </div>

            <div className="mt-3">
              {loading ? (
                <LoadingState theme={THEMES.sky} label="Loading assignments…" />
              ) : filtered.length === 0 ? (
                <EmptyState
                  theme={THEMES.sky}
                  emoji="🏷️"
                  title="No facility assignments yet"
                  hint="Use “Assign Facility” to put a student on a meal plan, sports, ECA or anything else your school offers."
                />
              ) : (
                <div className="overflow-x-auto -mx-4">
                  <table className="cute-table w-full min-w-[900px] text-left text-sm"><caption className="cute-caption">📋 Student Facilities & Benefits</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th className="w-12">SN</Th>
                        <Th>👨‍🎓 Student</Th>
                        <Th>🏷️ Facility</Th>
                        <Th>Session</Th>
                        <Th>📅 Period</Th>
                        <Th>Status</Th>
                        <Th align="right">Actions</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((r, i) => {
                        const sm = statusMeta(r.status);
                        return (
                          <Tr key={r.id} theme={THEMES.sky}>
                            <td className="px-3 py-2.5 text-[10px] text-slate-400 font-mono font-bold">{i + 1}</td>
                            <td className="px-3 py-2.5">
                              <p className="text-[11px] font-bold text-slate-700">{r.student_name || `#${r.student}`}</p>
                              {r.admission_no && <p className="text-[9px] text-slate-400">Adm: {r.admission_no}</p>}
                            </td>
                            <td className="px-3 py-2.5">
                              <p className="text-[11px] font-semibold text-slate-700">{r.facility_name || r.facility}</p>
                              {r.detail && <p className="text-[9px] text-slate-400">{r.detail}</p>}
                            </td>
                            <td className="px-3 py-2.5 text-[11px] text-slate-600">
                              {r.academic_year_name || yearName(r.academic_year)}
                            </td>
                            <td className="px-3 py-2.5 text-[10px] text-slate-500">
                              {r.start_date || '—'} {r.end_date ? `→ ${r.end_date}` : '→ ongoing'}
                            </td>
                            <td className="px-3 py-2.5">
                              <Badge tone={sm.tone}>{sm.label}</Badge>
                              {r.rejection_reason && (
                                <p className="text-[9px] text-rose-500 mt-0.5">{r.rejection_reason}</p>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                <button onClick={() => openHistory(r)}
                                  className="px-2 py-1 rounded-lg text-[10px] font-bold text-slate-600 bg-slate-50 border border-slate-200 hover:bg-slate-100">
                                  🕘 History
                                </button>
                                {r.status === 'pending' && (
                                  <>
                                    <button onClick={() => approve(r)}
                                      className="px-2 py-1 rounded-lg text-[10px] font-bold text-white bg-emerald-600 hover:bg-emerald-700">
                                      ✅ Approve
                                    </button>
                                    <button onClick={() => { setRejecting(r); setRejectReason(''); }}
                                      className="px-2 py-1 rounded-lg text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100">
                                      ✖ Reject
                                    </button>
                                  </>
                                )}
                                {r.status === 'active' && (
                                  <button onClick={() => endAssignment(r)}
                                    className="px-2 py-1 rounded-lg text-[10px] font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50">
                                    ⏹ End
                                  </button>
                                )}
                              </div>
                            </td>
                          </Tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </Panel>
      )}

      {tab === 'master' && (
        <Panel>
          <div className="p-4">
            <SectionTitle
              emoji="🏷️"
              title="Facility Types"
              sub="What the school offers. Removing one deactivates it — assignments stay."
              right={
                <button
                  onClick={() => setShowMaster(true)}
                  className="px-3 py-1.5 rounded-2xl text-[11px] font-bold text-white bg-sky-600 hover:bg-sky-700 transition shadow-sm"
                >
                  ➕ New Type
                </button>
              }
            />
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {masters.length === 0 && (
                <p className="col-span-full text-[11px] text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-2xl px-3 py-4 text-center">
                  No facility types yet. Run <code className="font-mono">manage.py seed_facilities</code> or add one above.
                </p>
              )}
              {masters.map(m => (
                <div key={m.id}
                  className={`rounded-2xl border p-3 ${m.is_active ? 'bg-white border-slate-100' : 'bg-slate-50/70 border-slate-200'}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[12px] font-bold text-slate-700 truncate">{m.name}</p>
                      <p className="text-[9px] font-mono text-slate-400">{m.code} · {m.category_display || m.category}</p>
                    </div>
                    <Badge tone={m.is_active ? 'emerald' : 'slate'}>{m.is_active ? '🟢 Active' : '⏸️ Off'}</Badge>
                  </div>
                  <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                    {m.is_fee_applicable
                      ? <Badge tone="sky">💰 Billed</Badge>
                      : <Badge tone="violet">🎯 Non-billed</Badge>}
                    {m.requires_approval && <Badge tone="amber">🔐 Approval</Badge>}
                  </div>
                  {m.description && <p className="text-[9px] text-slate-400 mt-1.5">{m.description}</p>}
                  <div className="mt-2 flex justify-end">
                    <button onClick={() => toggleMaster(m)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
                        m.is_active
                          ? 'text-slate-600 bg-white border-slate-200 hover:bg-slate-50'
                          : 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
                      }`}>
                      {m.is_active ? '⏸️ Deactivate' : '🟢 Activate'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Panel>
      )}

      {tab === 'reports' && (
        <ReportsTab session={session} years={years} />
      )}

      {showEnroll && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <form onSubmit={submitEnroll}
            className="w-full max-w-lg bg-white rounded-3xl shadow-2xl p-5 space-y-3 animate-fadeIn">
            <h3 className="text-sm font-bold text-slate-800">Assign a Facility</h3>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold text-slate-500">Assign to</span>
              <div className="inline-flex rounded-2xl bg-slate-100 p-0.5">
                <button type="button" onClick={() => setAssignMode('student')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${
                    assignMode === 'student'
                      ? 'bg-white text-sky-700 shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}>
                  👤 One student
                </button>
                <button type="button" onClick={() => setAssignMode('class')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${
                    assignMode === 'class'
                      ? 'bg-white text-sky-700 shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}>
                  🏫 Whole class
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {assignMode === 'student' ? (
                <label className="block sm:col-span-2">
                  <span className="text-[10px] font-bold text-slate-500">Student *</span>
                  <select value={form.student} onChange={e => setForm({ ...form, student: e.target.value })}
                    className={themeInputCls(THEMES.sky)} required>
                    <option value="">Select student…</option>
                    {studentList.map((s: any) => (
                      <option key={s.id} value={s.id}>
                        {s.name || `${s.first_name || ''} ${s.last_name || ''}`} · {s.admission_no}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="block sm:col-span-2">
                  <span className="text-[10px] font-bold text-slate-500">Class *</span>
                  <select value={form.class_room} onChange={e => setForm({ ...form, class_room: e.target.value })}
                    className={themeInputCls(THEMES.sky)} required>
                    <option value="">Select class…</option>
                    {classList.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  {form.class_room && (
                    <p className="mt-1 text-[9px] text-slate-400">
                      {studentList.filter((s: any) => String(s.current_class) === String(form.class_room)).length}
                      {' '}student(s) listed in this class · session {years.find(y => y.id === session)?.name || '—'}
                    </p>
                  )}
                </label>
              )}
              <label className="block sm:col-span-2">
                <span className="text-[10px] font-bold text-slate-500">Facility *</span>
                <select value={form.facility} onChange={e => setForm({ ...form, facility: e.target.value })}
                  className={themeInputCls(THEMES.sky)} required>
                  <option value="">Select facility…</option>
                  {masters.filter(m => m.is_active).map(m => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] font-bold text-slate-500">Start date (BS)</span>
                <NepaliDateField value={form.start_date} onChange={(v) => setForm({ ...form, start_date: v })} />
              </label>
              <label className="block">
                <span className="text-[10px] font-bold text-slate-500">End date (BS)</span>
                <NepaliDateField value={form.end_date} onChange={(v) => setForm({ ...form, end_date: v })} />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-[10px] font-bold text-slate-500">Detail</span>
                <input value={form.detail} placeholder="e.g. Vegetarian, Size M, Level 2"
                  onChange={e => setForm({ ...form, detail: e.target.value })}
                  className={themeInputCls(THEMES.sky)} />
              </label>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowEnroll(false)}
                className="px-3.5 py-2 rounded-2xl text-[11px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200">
                Cancel
              </button>
              <button type="submit"
                className="px-3.5 py-2 rounded-2xl text-[11px] font-bold text-white bg-sky-600 hover:bg-sky-700">
                {assignMode === 'class' ? 'Assign to class' : 'Assign'}
              </button>
            </div>
          </form>
        </div>
      )}

      {showMaster && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <form onSubmit={submitMaster}
            className="w-full max-w-lg bg-white rounded-3xl shadow-2xl p-5 space-y-3 animate-fadeIn">
            <h3 className="text-sm font-bold text-slate-800">New Facility Type</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[10px] font-bold text-slate-500">Name *</span>
                <input value={masterForm.name} required placeholder="e.g. Music Class"
                  onChange={e => setMasterForm({ ...masterForm, name: e.target.value })}
                  className={themeInputCls(THEMES.sky)} />
              </label>
              <label className="block">
                <span className="text-[10px] font-bold text-slate-500">Code *</span>
                <input value={masterForm.code} required placeholder="MUSIC"
                  onChange={e => setMasterForm({ ...masterForm, code: e.target.value.toUpperCase() })}
                  className={themeInputCls(THEMES.sky)} />
              </label>
              <label className="block">
                <span className="text-[10px] font-bold text-slate-500">Category</span>
                <select value={masterForm.category}
                  onChange={e => setMasterForm({ ...masterForm, category: e.target.value })}
                  className={themeInputCls(THEMES.sky)}>
                  {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] font-bold text-slate-500">Fee head (optional)</span>
                <select value={masterForm.fee_head}
                  onChange={e => setMasterForm({ ...masterForm, fee_head: e.target.value })}
                  className={themeInputCls(THEMES.sky)}>
                  <option value="">None</option>
                  {headList.map((h: any) => <option key={h.id} value={h.id}>{h.name}</option>)}
                </select>
              </label>
              <label className="block sm:col-span-2">
                <span className="text-[10px] font-bold text-slate-500">Description</span>
                <textarea value={masterForm.description} rows={2}
                  onChange={e => setMasterForm({ ...masterForm, description: e.target.value })}
                  className={themeInputCls(THEMES.sky)} />
              </label>
              <label className="flex items-center gap-2 text-[11px] text-slate-600">
                <input type="checkbox" checked={masterForm.is_fee_applicable}
                  onChange={e => setMasterForm({ ...masterForm, is_fee_applicable: e.target.checked })} />
                Billed as a fee
              </label>
              <label className="flex items-center gap-2 text-[11px] text-slate-600">
                <input type="checkbox" checked={masterForm.requires_approval}
                  onChange={e => setMasterForm({ ...masterForm, requires_approval: e.target.checked })} />
                Needs approval
              </label>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowMaster(false)}
                className="px-3.5 py-2 rounded-2xl text-[11px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200">
                Cancel
              </button>
              <button type="submit"
                className="px-3.5 py-2 rounded-2xl text-[11px] font-bold text-white bg-sky-600 hover:bg-sky-700">
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {rejecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <form onSubmit={submitReject}
            className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-5 space-y-3 animate-fadeIn">
            <h3 className="text-sm font-bold text-slate-800">Reject “{rejecting.facility_name}”</h3>
            <p className="text-[11px] text-slate-500">
              {rejecting.student_name} · {rejecting.academic_year_name || yearName(rejecting.academic_year)}
            </p>
            <label className="block">
              <span className="text-[10px] font-bold text-slate-500">Reason *</span>
              <textarea value={rejectReason} rows={3} required
                placeholder="Why is this being rejected?"
                onChange={e => setRejectReason(e.target.value)}
                className={themeInputCls(THEMES.sky)} />
            </label>
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={() => setRejecting(null)}
                className="px-3.5 py-2 rounded-2xl text-[11px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200">
                Cancel
              </button>
              <button type="submit"
                className="px-3.5 py-2 rounded-2xl text-[11px] font-bold text-white bg-rose-600 hover:bg-rose-700">
                Reject
              </button>
            </div>
          </form>
        </div>
      )}

      {historyFor !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm"
          onClick={() => setHistoryFor(null)}>
          <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl p-5 animate-fadeIn"
            onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-800">🕘 Facility History — every session</h3>
              <button onClick={() => setHistoryFor(null)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200">
                Close
              </button>
            </div>
            {historyRows.length === 0 ? (
              <p className="text-[11px] text-slate-400 text-center py-6">Nothing recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full min-w-[640px] text-left text-sm"><caption className="cute-caption">📋 Student Facilities & Benefits</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th>Facility</Th><Th>Session</Th><Th>Period</Th><Th>Status</Th><Th>Detail</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyRows.map(h => {
                      const sm = statusMeta(h.status);
                      return (
                        <Tr key={h.id} theme={THEMES.sky}>
                          <td className="px-3 py-2.5 text-[11px] font-semibold text-slate-700">{h.facility_name}</td>
                          <td className="px-3 py-2.5 text-[11px] text-slate-600">{h.academic_year_name || yearName(h.academic_year)}</td>
                          <td className="px-3 py-2.5 text-[10px] text-slate-500">
                            {h.start_date || '—'} {h.end_date ? `→ ${h.end_date}` : '→ ongoing'}
                          </td>
                          <td className="px-3 py-2.5"><Badge tone={sm.tone}>{sm.label}</Badge></td>
                          <td className="px-3 py-2.5 text-[10px] text-slate-500">{h.detail || '—'}</td>
                        </Tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ReportsTab({ session, years }: { session: number | ''; years: any[] }) {
  const [data, setData] = useState<any>(null);
  const [benefits, setBenefits] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const yearName = (id: any) => years.find(y => String(y.id) === String(id))?.name || '';

  const load = async () => {
    setLoading(true);
    try {
      const params = session ? { academic_year: session } : { all_sessions: true };
      const [f, b] = await Promise.allSettled([
        facilityApi.report(params),
        facilityApi.benefitReport(params),
      ]);
      setData(f.status === 'fulfilled' ? f.value.data : null);
      setBenefits(b.status === 'fulfilled' ? b.value.data : null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [session]);

  /**
   * The report endpoint returns one row per assignment, which is what the
   * "who is on the football team" question needs. This rolls it up per facility
   * for the summary table.
   */
  const byFacility = useMemo(() => {
    const map = new Map<string, any>();
    for (const r of (data?.results || []) as any[]) {
      const key = r.facility || `#${r.facility_code}`;
      const e = map.get(key) || {
        name: r.facility, code: r.facility_code, category: r.category,
        students: 0, active: 0, pending: 0, ended: 0, live: 0, fee_applicable: r.is_fee_applicable,
      };
      e.students += 1;
      if (r.status === 'active') e.active += 1;
      if (r.status === 'pending') e.pending += 1;
      if (r.status === 'ended') e.ended += 1;
      if (r.is_live) e.live += 1;
      map.set(key, e);
    }
    return [...map.values()].sort((a, b2) => b2.students - a.students);
  }, [data]);

  const totals = useMemo(() => ({
    assignments: byFacility.reduce((s, r) => s + r.students, 0),
    active: byFacility.reduce((s, r) => s + r.active, 0),
    pending: byFacility.reduce((s, r) => s + r.pending, 0),
    live: byFacility.reduce((s, r) => s + r.live, 0),
    students: new Set(((data?.results || []) as any[]).map(r => r.student_id)).size,
  }), [byFacility, data]);

  const exportCsv = () => {
    const lines = ['Facility,Code,Category,Assignments,Active,Pending,Ended,Fee Applicable'];
    for (const r of byFacility) {
      lines.push(`"${r.name}",${r.code},${r.category},${r.students},${r.active},${r.pending},${r.ended},${r.fee_applicable ? 'yes' : 'no'}`);
    }
    // BOM so Excel reads the Nepali/unicode text correctly.
    const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `facility-report-${getLocalDateString()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3.5">
      <Panel>
        <div className="p-4">
          <SectionTitle
            emoji="📊"
            title="Facility Report"
            sub={session ? `Session: ${yearName(session)}` : 'All sessions'}
            right={
              <button onClick={exportCsv} disabled={!data}
                className="px-3 py-1.5 rounded-2xl text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-40 transition">
                ⬇ Export CSV
              </button>
            }
          />
          <div className="mt-3">
            {loading ? (
              <LoadingState theme={THEMES.sky} label="Building report…" />
            ) : byFacility.length === 0 ? (
              <EmptyState theme={THEMES.sky} emoji="📊" title="Nothing to report yet"
                hint="Once students are assigned to facilities, the counts by type appear here." />
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-3">
                  <StatCard dense theme={THEMES.sky} emoji="👨‍🎓" label="Students" value={totals.students} tint="bg-sky-400" />
                  <StatCard dense theme={THEMES.sky} emoji="🏷️" label="Assignments" value={totals.assignments} tint="bg-violet-400" />
                  <StatCard dense theme={THEMES.sky} emoji="🟢" label="Active" value={totals.active} tint="bg-emerald-400" />
                  <StatCard dense theme={THEMES.sky} emoji="🟡" label="Pending" value={totals.pending} tint="bg-amber-400" />
                </div>
                <div className="overflow-x-auto">
                  <table className="cute-table w-full min-w-[640px] text-left text-sm"><caption className="cute-caption">📋 Student Facilities & Benefits</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th>Facility</Th><Th>Category</Th><Th align="right">Assignments</Th>
                        <Th align="right">Active</Th><Th align="right">Pending</Th>
                        <Th align="right">Ended</Th><Th>Billing</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {byFacility.map(r => (
                        <Tr key={r.code || r.name} theme={THEMES.sky}>
                          <td className="px-3 py-2.5">
                            <p className="text-[11px] font-semibold text-slate-700">{r.name}</p>
                            <p className="text-[9px] font-mono text-slate-400">{r.code}</p>
                          </td>
                          <td className="px-3 py-2.5 text-[11px] text-slate-600">{r.category}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-[11px] font-bold text-slate-700">{r.students}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-[11px] text-emerald-600">{r.active}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-[11px] text-amber-600">{r.pending}</td>
                          <td className="px-3 py-2.5 text-right font-mono text-[11px] text-slate-500">{r.ended}</td>
                          <td className="px-3 py-2.5">
                            <Badge tone={r.fee_applicable ? 'sky' : 'violet'}>
                              {r.fee_applicable ? '💰 Billed' : '🎯 Non-billed'}
                            </Badge>
                          </td>
                        </Tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="💰" title="Benefits & Concessions"
            sub="What the school gave away, by kind — this is what the receipt names" />
          <div className="mt-3">
            {!benefits || (benefits.by_benefit || []).length === 0 ? (
              <p className="text-[11px] text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-2xl px-3 py-4 text-center">
                No benefits recorded for this period.
              </p>
            ) : (
              <div className="space-y-1.5">
                {(benefits.by_benefit || []).map((b: any) => {
                  const pct = Number(benefits.grand_total) > 0
                    ? Math.round((Number(b.total) / Number(benefits.grand_total)) * 100)
                    : 0;
                  const meta = BENEFIT_TYPES.find(t => t.value === b.benefit_type);
                  return (
                    <div key={b.benefit_type} className="rounded-2xl border border-slate-100 bg-white p-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold text-slate-700">{meta?.label || b.benefit_type}</p>
                          <p className="text-[9px] text-slate-400">
                            {b.students} student{(b.students || 0) === 1 ? '' : 's'}
                            {b.lines ? ` · ${b.lines} line${b.lines === 1 ? '' : 's'}` : ''} · {pct}% of total
                          </p>
                        </div>
                        <span className="font-mono text-[12px] font-bold text-rose-600">Rs. {fmt(b.total)}</span>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full rounded-full bg-gradient-to-r from-rose-400 to-pink-500"
                          style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
                {Number(benefits?.fine_waived?.total || 0) > 0 && (
                  <div className="flex items-center justify-between px-2.5 py-2 rounded-2xl bg-emerald-50 border border-emerald-200">
                    <span className="text-[11px] font-bold text-emerald-800">
                      Fine waived ({benefits.fine_waived.count} line{benefits.fine_waived.count === 1 ? '' : 's'})
                    </span>
                    <span className="font-mono text-[12px] font-bold text-emerald-700">Rs. {fmt(benefits.fine_waived.total)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between px-2.5 py-2 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-600">Total concessions</span>
                  <span className="font-mono text-[12px] font-bold text-slate-800">Rs. {fmt(benefits.grand_total)}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </Panel>
    </div>
  );
}
