import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { scholarshipApi, students, academicYears, classrooms } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import SearchableSelect from '../components/SearchableSelect';
import NepaliDateField from '../components/NepaliDateField';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  LoadingState, EmptyState, SearchInput, AddButton, RowActions, StatusPill,
  Badge, Field, ToggleRow, Modal, ModalFooter, themeInputCls,
} from '../components/CuteUI';

const SCHOLARSHIP_TYPES: Record<string, { label: string; emoji: string; tone: 'amber' | 'sky' | 'violet' | 'emerald' | 'slate' }> = {
  full: { label: 'Full', emoji: '🌟', tone: 'amber' },
  partial: { label: 'Partial', emoji: '🌙', tone: 'sky' },
  merit: { label: 'Merit', emoji: '🏆', tone: 'violet' },
  need: { label: 'Need Based', emoji: '💝', tone: 'sky' },
  sports: { label: 'Sports', emoji: '⚽', tone: 'emerald' },
  other: { label: 'Other', emoji: '📦', tone: 'slate' },
};

const PAGE_SIZE = 20;

const emptyForm = { student: 0, scholarship_type: 'partial', amount: 0, percentage: 0, academic_year: 0, start_date: '', end_date: '', is_active: true, remarks: '' };

export default function ScholarshipPage() {
  const { currentYear } = useActiveAcademicYear();

  const [allYears, setAllYears] = useState<any[]>([]);
  const [allClasses, setAllClasses] = useState<any[]>([]);
  const [studentList, setStudentList] = useState<any[]>([]);

  const [filterSession, setFilterSession] = useState<number | ''>('');
  const [filterClass, setFilterClass] = useState('');
  const [filterType, setFilterType] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [tablePage, setTablePage] = useState(1);

  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

  useEffect(() => {
    if (!currentYear) return;
    setFilterSession(currentYear.id);
  }, [currentYear?.id]);

  useEffect(() => {
    const loadBase = async () => {
      try {
        const [yearRes, classRes, studRes] = await Promise.allSettled([
          academicYears.list(),
          classrooms.list(),
          students.list({ page_size: 500 }),
        ]);
        if (yearRes.status === 'fulfilled') setAllYears(yearRes.value.data.results || []);
        if (classRes.status === 'fulfilled') setAllClasses(classRes.value.data.results || []);
        if (studRes.status === 'fulfilled') setStudentList(studRes.value.data.results || []);
      } catch (err: any) {}
    };
    loadBase();
  }, []);

  const load = async (year: number | '') => {
    setLoading(true);
    try {
      // The API has no `academic_year=all` value - omitting the filter means
      // "all sessions". Sending 'all' used to return a 500.
      const params: Record<string, any> = { page_size: 500 };
      if (year) params.academic_year = String(year);
      const res = await scholarshipApi.list(params);
      // Ignore a response for a session the user already changed away from.
      if (year !== filterSession) return;
      setRows(res.data?.results || []);
    } catch (err: any) {
      if (year === filterSession) {
        setRows([]);
        console.error('Failed to load scholarships:', err);
      }
    } finally {
      if (year === filterSession) setLoading(false);
    }
    setTablePage(1);
  };

  useEffect(() => { load(filterSession); }, [filterSession]);

  const yearNameMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const y of allYears) m[String(y.id)] = y.name;
    return m;
  }, [allYears]);

  const filteredRows = useMemo(() => {
    return rows.filter((r: any) => {
      if (filterClass && r.class_room_name !== filterClass) return false;
      if (filterType && r.scholarship_type !== filterType) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const match = (r.student_name || '').toLowerCase().includes(q)
          || (r.admission_no || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [rows, filterClass, filterType, searchQuery]);

  const stats = useMemo(() => {
    let value = 0;
    const studentsSet = new Set<string>();
    for (const r of filteredRows) {
      if (r.percentage && Number(r.percentage) > 0) value += Number(r.percentage) * 100;
      else value += Number(r.amount || 0);
      studentsSet.add(String(r.student));
    }
    return {
      value,
      students: studentsSet.size,
      active: filteredRows.filter(r => r.is_active).length,
    };
  }, [filteredRows]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const pagedRows = useMemo(
    () => filteredRows.slice((tablePage - 1) * PAGE_SIZE, tablePage * PAGE_SIZE),
    [filteredRows, tablePage]
  );

  const getStudentLabel = (id: number) => {
    const s = studentList.find(x => x.id === id);
    if (!s) return `Student #${id}`;
    const name = s.full_name || `${s.first_name || ''} ${s.last_name || ''}`.trim();
    return `${name}${s.admission_no ? ` (${s.admission_no})` : ''}`;
  };

  const openAdd = () => {
    setEditing(null);
    setForm({ ...emptyForm, academic_year: filterSession || currentYear?.id || 0 });
    setShow(true);
  };

  const openEdit = (r: any) => {
    setEditing(r);
    setForm({
      student: r.student,
      scholarship_type: r.scholarship_type,
      amount: Number(r.amount || 0),
      percentage: Number(r.percentage || 0),
      academic_year: r.academic_year,
      start_date: r.start_date || '',
      end_date: r.end_date || '',
      is_active: r.is_active,
      remarks: r.remarks || '',
    });
    setShow(true);
  };

  const save = async () => {
    if (!form.student) { toast.error('Select a student'); return; }
    if (!form.academic_year) { toast.error('Select an academic year'); return; }
    if (!form.start_date) { toast.error('Start date is required'); return; }
    if (!(Number(form.amount) > 0) && !(Number(form.percentage) > 0)) {
      toast.error('Enter either a fixed amount or a percentage');
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      if (editing) {
        await scholarshipApi.update(editing.id, form as any);
        toast.success('Scholarship updated');
      } else {
        await scholarshipApi.create(form as any);
        toast.success('Scholarship awarded');
      }
      setShow(false);
      load(filterSession);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || err?.response?.data?.student?.[0] || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (r: any) => {
    setDeleteTarget({ id: r.id, name: getStudentLabel(r.student) });
    setShowDeleteConfirm(true);
  };

  const remove = async (id: number) => {
    try {
      await scholarshipApi.delete(id);
      toast.success('Scholarship removed');
      load(filterSession);
      setShowDeleteConfirm(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Delete failed');
    }
  };


  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="🎓" title="Scholarships"
        subtitle={`Award per-student relief — auto-applies in fee collection${filterSession ? ` · Session: ${yearNameMap[String(filterSession)] || ''}` : ''} 💙`}
        badge={{ emoji: '👨‍🎓', value: stats.students, label: 'Students Awarded' }} />

      <div className="flex justify-end">
        <AddButton theme={THEMES.sky} onClick={openAdd} label="Award Scholarship" />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="🎓" label="Scholarships" value={filteredRows.length} tint="bg-amber-400" />
        <StatCard dense theme={THEMES.sky} emoji="✅" label="Active" value={stats.active} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="👨‍🎓" label="Students" value={stats.students} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="💝" label="Active Relief" value={stats.active} tint="bg-violet-400" />
        <StatCard dense theme={THEMES.sky} emoji="📚" label="Types" value={Object.keys(SCHOLARSHIP_TYPES).length} tint="bg-indigo-400" />
      </div>

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="🎛️" title="Filters" sub="Slice scholarships by session, class or type" />

          <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            <div>
              <Field label="Session">
                <select value={filterSession} onChange={(e) => setFilterSession(e.target.value ? Number(e.target.value) : '')}
                  className={themeInputCls(THEMES.sky)}>
                  <option value="">All Sessions</option>
                  {allYears.sort((a: any, b: any) => String(b.name).localeCompare(String(a.name))).map((y: any) => <option key={y.id} value={y.id}>{y.name}{y.is_current ? ' (Running)' : ''}</option>)}
                </select>
              </Field>
            </div>
            <div>
              <Field label="Class">
                <select value={filterClass} onChange={(e) => { setFilterClass(e.target.value); setTablePage(1); }}
                  className={themeInputCls(THEMES.sky)}>
                  <option value="">All Classes</option>
                  {allClasses.sort((a: any, b: any) => (a.order || 0) - (b.order || 0)).map((c: any) => <option key={c.id} value={c.name}>{c.name}</option>)}
                </select>
              </Field>
            </div>
            <div>
              <Field label="Search">
                <SearchInput value={searchQuery} onChange={(e) => { setSearchQuery(e); setTablePage(1); }}
                  placeholder="Student name, adm no..." />
              </Field>
            </div>
            <div className="flex items-end">
              <AddButton theme={THEMES.sky} onClick={openAdd} label="Award Scholarship" />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => { setFilterType(''); setTablePage(1); }}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                !filterType ? `${THEMES.sky.chip} text-white shadow-md ${THEMES.sky.chipShadow}` : 'bg-white text-slate-500 hover:bg-slate-50 border border-slate-100'}`}>
              ✨ All ({rows.length})
            </button>
            {Object.entries(SCHOLARSHIP_TYPES).map(([k, v]) => {
              const n = rows.filter((r: any) => r.scholarship_type === k).length;
              if (!n) return null;
              return (
                <button key={k} onClick={() => { setFilterType(filterType === k ? '' : k); setTablePage(1); }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                    filterType === k ? `${THEMES.sky.chip} text-white shadow-md ${THEMES.sky.chipShadow}` : 'bg-white text-slate-500 hover:bg-slate-50 border border-slate-100'}`}>
                  {v.emoji} {v.label} ({n})
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between gap-3 flex-wrap">
            <p className="text-xs font-bold text-slate-600">
              {loading ? 'Loading scholarships...' : `${filteredRows.length} scholarship${filteredRows.length !== 1 ? 's' : ''}`}
            </p>
            {!loading && filteredRows.length > 0 && (
              <p className="text-[10px] text-slate-400">The most recent active scholarship per student auto-applies in fee collection for its session</p>
            )}
          </div>

          <div className="mt-3">
            {loading ? (
              <LoadingState theme={THEMES.sky} label="Loading scholarships…" />
            ) : filteredRows.length === 0 ? (
              <EmptyState theme={THEMES.sky} emoji="🎓"
                title={`No scholarships found${filterSession ? ` for session ${yearNameMap[String(filterSession)] || filterSession}` : ''}`}
                hint="Award a scholarship to a student and it will automatically apply as a discount the next time you collect their fees."
                actionLabel="＋ Award Scholarship" onAction={openAdd} />
            ) : (
              <>
                <div className="overflow-x-auto -mx-4 -mb-4">
                  <table className="cute-table w-full min-w-[900px] text-left text-sm"><caption className="cute-caption">📋 Scholarships</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th className="w-12">SN</Th>
                        <Th>👨‍🎓 Student</Th>
                        <Th>Class</Th>
                        <Th>Type</Th>
                        <Th align="right">Relief</Th>
                        <Th>Session</Th>
                        <Th>Dates</Th>
                        <Th>Status</Th>
                        <Th>Remarks</Th>
                        <Th align="right">Actions</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedRows.map((r: any, idx: number) => {
                        const t = SCHOLARSHIP_TYPES[r.scholarship_type] || SCHOLARSHIP_TYPES.other;
                        return (
                          <Tr key={r.id} theme={THEMES.sky}>
                            <td className="px-3 py-2.5 text-[11px] text-slate-400 font-mono font-bold">
                              {(tablePage - 1) * PAGE_SIZE + idx + 1}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-100 to-orange-100 text-amber-600 flex items-center justify-center text-xs font-bold shrink-0">
                                  {(r.student_name || 'S').charAt(0)}
                                </span>
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-700 truncate">{r.student_name || `#${r.student}`}</p>
                                  <p className="text-[10px] text-slate-400 truncate">
                                    {r.admission_no ? `Adm: ${r.admission_no}` : ''}
                                    {(r.class_room_name || r.section_name) && ` · ${r.class_room_name || ''}${r.section_name ? `-${r.section_name}` : ''}`}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-xs text-slate-600 font-semibold">{r.class_room_name || '-'}</td>
                            <td className="px-3 py-2.5"><Badge tone={t.tone}>{t.emoji} {t.label}</Badge></td>
                            <td className="px-3 py-2.5 text-right">
                              {r.percentage && Number(r.percentage) > 0 ? (
                                <span className="font-mono text-xs font-bold text-amber-600">{Number(r.percentage)}%</span>
                              ) : (
                                <span className="font-mono text-xs font-bold text-amber-600">Rs. {Number(r.amount || 0).toLocaleString()}</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-[11px] text-slate-600 font-medium whitespace-nowrap">{r.academic_year_name || '-'}</td>
                            <td className="px-3 py-2.5">
                              <p className="text-[11px] text-slate-600 font-medium whitespace-nowrap">{r.start_date_bs || r.start_date || '-'}</p>
                              {r.end_date_bs && <p className="text-[9px] text-slate-400">to {r.end_date_bs}</p>}
                            </td>
                            <td className="px-3 py-2.5"><StatusPill active={r.is_active} /></td>
                            <td className="px-3 py-2.5 text-[10px] text-slate-500 max-w-[140px] truncate" title={r.remarks || ''}>{r.remarks || '-'}</td>
                            <td className="px-3 py-2.5">
                              <RowActions onEdit={() => openEdit(r)} onDelete={() => confirmDelete(r)} />
                            </td>
                          </Tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div className="mt-3 flex items-center justify-between">
                    <p className="text-[10px] text-slate-400">Page {tablePage} of {totalPages} · {filteredRows.length} records</p>
                    <div className="flex gap-1.5">
                      <button onClick={() => setTablePage((p) => Math.max(1, p - 1))} disabled={tablePage <= 1}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition">
                        ← Prev
                      </button>
                      <button onClick={() => setTablePage((p) => Math.min(totalPages, p + 1))} disabled={tablePage >= totalPages}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition">
                        Next →
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </Panel>

      {/* Add/Edit modal */}
      {show && (
        <Modal theme={THEMES.sky} emoji="🎓"
          title={editing ? 'Edit Scholarship' : 'Award Scholarship'}
          subtitle={editing ? getStudentLabel(form.student) : 'Select a student and the relief to grant'}
          onClose={() => setShow(false)}
          footer={
            <ModalFooter theme={THEMES.sky} onCancel={() => setShow(false)} onSubmit={save} saving={saving}
              submitLabel={editing ? 'Update Scholarship' : 'Award Scholarship'} />
          }>
          <div className="space-y-4">
            <Field label="Student" required>
              <SearchableSelect
                className="w-full"
                value={form.student}
                onChange={(val) => setForm({ ...form, student: Number(val) })}
                placeholder="-- Select Student --"
                options={[
                  { value: 0, label: '-- Select Student --' },
                  ...studentList.map((s: any) => ({
                    value: s.id,
                    label: `${s.full_name || `${s.first_name || ''} ${s.last_name || ''}`.trim()}${s.admission_no ? ` (${s.admission_no})` : ''} — ${s.class_room_name || ''}${s.section_name ? `-${s.section_name}` : ''}`,
                  })),
                ]}
              />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Scholarship Type" required>
                <select value={form.scholarship_type} onChange={(e) => setForm({ ...form, scholarship_type: e.target.value })}
                  className={themeInputCls(THEMES.sky)}>
                  {Object.entries(SCHOLARSHIP_TYPES).map(([k, v]) => <option key={k} value={k}>{v.emoji} {v.label}</option>)}
                </select>
              </Field>
              <Field label="Academic Year" required>
                <select value={form.academic_year} onChange={(e) => setForm({ ...form, academic_year: Number(e.target.value) })}
                  className={themeInputCls(THEMES.sky)}>
                  <option value={0}>-- Select Year --</option>
                  {allYears.map((y: any) => <option key={y.id} value={y.id}>{y.name}{y.is_current ? ' (Current)' : ''}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Percentage (%)">
                <input type="number" min={0} max={100} value={form.percentage || ''} onChange={(e) => setForm({ ...form, percentage: Number(e.target.value) })}
                  placeholder="e.g. 25 (off total fee)" className={themeInputCls(THEMES.sky)} />
              </Field>
              <Field label="Fixed Amount (Rs.)">
                <input type="number" min={0} value={form.amount || ''} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                  placeholder="e.g. 2000" className={themeInputCls(THEMES.sky)} />
              </Field>
            </div>
            <p className="text-[10px] text-slate-400 bg-amber-50 border border-amber-100 rounded-2xl px-3 py-2">
              Use <b>Percentage</b> (of the selected fee total) <i>or</i> a <b>Fixed Amount</b>. The percentage wins if both are set.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <p className="text-[13px] font-semibold text-slate-600 mb-1.5">Start Date <span className="text-rose-500">*</span></p>
                <NepaliDateField value={form.start_date} onChange={(v) => setForm({ ...form, start_date: v })} placeholder="Select start date" />
              </div>
              <div>
                <p className="text-[13px] font-semibold text-slate-600 mb-1.5">End Date</p>
                <NepaliDateField value={form.end_date} onChange={(v) => setForm({ ...form, end_date: v })} placeholder="Select end date (optional)" />
              </div>
            </div>
            <Field label="Remarks">
              <textarea value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} rows={2}
                placeholder="Reason / notes (e.g. merit top 10)"
                className={`${themeInputCls(THEMES.sky)} resize-none`} />
            </Field>
            <ToggleRow checked={form.is_active} onChange={(v) => setForm({ ...form, is_active: v })}
              title="Active" sub="Auto-applies in fee collection" />
          </div>
        </Modal>
      )}

      <DeleteConfirmModal
        open={showDeleteConfirm}
        name={deleteTarget?.name || ''}
        label="Scholarship"
        onConfirm={() => deleteTarget && remove(deleteTarget.id)}
        onCancel={() => setShowDeleteConfirm(false)}
      />
    </div>
  );
}