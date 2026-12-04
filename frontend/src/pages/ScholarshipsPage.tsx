import { useEffect, useState, useMemo } from 'react';
import { scholarshipApi, students, academicYears } from '../api';
import toast from 'react-hot-toast';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import type { Scholarship, Student, AcademicYear } from '../types';
import NepaliDateField from '../components/NepaliDateField';
import SearchableSelect from '../components/SearchableSelect';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, Theme, themeInputCls, PageHeader, StatCard, TabCards, NoticeBar, SearchInput, Chips,
  Panel, SectionTitle, Th, Tr, LoadingState, EmptyState, StatusPill, Badge, Money,
  AddButton, RowActions, Field, GroupLabel, Modal, ModalFooter,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const types = ['full', 'partial', 'merit', 'need', 'sports', 'other'];
const typeLabels: Record<string, string> = { full: 'Full', partial: 'Partial', merit: 'Merit', need: 'Need Based', sports: 'Sports', other: 'Other' };
const typeColors: Record<string, string> = {
  full: 'bg-violet-100 text-violet-700', partial: 'bg-sky-100 text-sky-700',
  merit: 'bg-amber-100 text-amber-700', need: 'bg-emerald-100 text-emerald-700',
  sports: 'bg-cyan-100 text-cyan-700', other: 'bg-slate-100 text-slate-600',
};
const typeEmoji: Record<string, string> = {
  full: '💎', partial: '🌗', merit: '⭐', need: '🤝', sports: '🏅', other: '🎁',
};

const empty = { student: 0, scholarship_type: 'partial', amount: 0, percentage: 0, academic_year: 0, start_date: '', end_date: '', is_active: true, remarks: '' };

interface StudentScholarshipSummary {
  student_id: number;
  student_name: string;
  admission_no: string;
  class_section: string;
  nepali_name?: string;
  scholarships: Scholarship[];
  total_amount: number;
  total_percentage: number;
  types: string[];
}

export default function ScholarshipsPage() {
  const { currentYear } = useActiveAcademicYear();
  const [data, setData] = useState<Scholarship[]>([]);
  const [studentList, setStudentList] = useState<Student[]>([]);
  const [yearList, setYearList] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState<Scholarship | null>(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'records' | 'summary'>('records');
  const [search, setSearch] = useState('');
  const [filterYear, setFilterYear] = useState<string>(currentYear?.id ? String(currentYear.id) : '');
  const [filterType, setFilterType] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');

  const confirmDelete = (id: number, name: string) => {
    setDeleteTarget({ id, name });
    setShowDeleteConfirm(true);
  };

  const load = async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (filterYear) params.academic_year = filterYear;
      if (filterType) params.scholarship_type = filterType;
      if (filterStatus) params.is_active = filterStatus;

      // Load scholarships first
      const sr = await scholarshipApi.list(params);
      console.log('Scholarships response:', sr.data);
      setData(sr.data.results || sr.data || []);

      // Then load students and years (non-blocking)
      try {
        const [st, yr] = await Promise.all([
          students.list({ page_size: 500 }),
          academicYears.list(),
        ]);
        setStudentList(st.data.results || []);
        setYearList(yr.data.results || []);
      } catch (e) {
        console.warn('Failed to load students/years:', e);
      }
    } catch (err: any) {
      console.error('Scholarships API error:', err);
      console.error('Response status:', err?.response?.status);
      console.error('Response data:', err?.response?.data);
      // toast.error removed - check console for details
    }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [filterYear, filterType, filterStatus]);

  useEffect(() => {
    if (currentYear?.id) setFilterYear(prev => (prev ? prev : String(currentYear.id)));
  }, [currentYear?.id]);

  useEffect(() => {
    if (currentYear && !form.academic_year) {
      setForm(p => ({ ...p, academic_year: currentYear.id }));
    }
  }, [currentYear?.id]);

  const openAdd = () => { setEditing(null); setForm(empty); setShow(true); };
  const openEdit = (s: Scholarship) => {
    setEditing(s);
    setForm({ student: s.student, scholarship_type: s.scholarship_type, amount: s.amount, percentage: s.percentage || 0, academic_year: s.academic_year, start_date: s.start_date, end_date: s.end_date || '', is_active: s.is_active, remarks: s.remarks || '' });
    setShow(true);
  };

  const save = async () => {
    if (!form.student) { toast.error('Select a student'); return; }
    setSaving(true);
    try {
      if (editing) { await scholarshipApi.update(editing.id, form as any); toast.success('Updated'); }
      else { await scholarshipApi.create(form as any); toast.success('Created'); }
      setShow(false); load();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Save failed'); }
    finally { setSaving(false); }
  };

  const remove = async (id: number) => {
    try { await scholarshipApi.delete(id); toast.success('Deleted'); load(); setShowDeleteConfirm(false); } catch (err: any) { toast.error(err?.response?.data?.detail || 'Delete failed'); }
  };

  const getStudentName = (id: number) => {
    const s = studentList.find(s => s.id === id);
    return s ? `${s.first_name} ${s.last_name} — ${s.nepali_name || ''}` : `Student #${id}`;
  };

  // Build summary grouped by student
  const summary = useMemo((): StudentScholarshipSummary[] => {
    const map = new Map<number, StudentScholarshipSummary>();
    for (const s of data) {
      const sid = s.student;
      if (!map.has(sid)) {
        const st = studentList.find(st => st.id === sid);
        map.set(sid, {
          student_id: sid,
          student_name: st ? `${st.first_name} ${st.last_name}` : `Student #${sid}`,
          admission_no: st?.admission_no || '',
          class_section: st ? `${st.class_room_name || ''}${st.section_name ? ` / ${st.section_name}` : ''}` : '',
          nepali_name: st?.nepali_name,
          scholarships: [],
          total_amount: 0,
          total_percentage: 0,
          types: [],
        });
      }
      const entry = map.get(sid)!;
      entry.scholarships.push(s);
      entry.total_amount += Number(s.amount || 0);
      entry.total_percentage = Math.max(entry.total_percentage, Number(s.percentage || 0));
      if (s.scholarship_type && !entry.types.includes(s.scholarship_type)) entry.types.push(s.scholarship_type);
    }
    return Array.from(map.values()).sort((a, b) => a.student_name.localeCompare(b.student_name));
  }, [data, studentList]);

  const stats = useMemo(() => {
    const active = data.filter(d => d.is_active).length;
    const totalAmount = data.reduce((s, d) => s + Number(d.amount || 0), 0);
    const byType = data.reduce((acc, d) => {
      acc[d.scholarship_type] = (acc[d.scholarship_type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    return { total: data.length, active, totalAmount, byType, studentsWithScholarship: summary.length };
  }, [data, summary]);

  /* ---------------- client-side quick search ---------------- */
  const q = search.trim().toLowerCase();
  const rows = useMemo(() => data.filter(s => {
    if (!q) return true;
    const year = yearList.find(y => y.id === s.academic_year)?.name || '';
    return `${getStudentName(s.student)} ${typeLabels[s.scholarship_type] || s.scholarship_type} ${year} ${s.start_date} ${s.amount} ${s.remarks || ''}`
      .toLowerCase().includes(q);
  }), [data, q, studentList, yearList]);

  const summaryRows = useMemo(() => summary.filter(s => {
    if (!q) return true;
    return `${s.student_name} ${s.admission_no} ${s.nepali_name || ''} ${s.class_section} ${s.types.map(t => typeLabels[t] || t).join(' ')}`
      .toLowerCase().includes(q);
  }), [summary, q]);

  const filtersOn = Boolean(search || filterYear || filterType || filterStatus);
  const clearFilters = () => { setSearch(''); setFilterYear(currentYear?.id ? String(currentYear.id) : ''); setFilterType(''); setFilterStatus(''); };
  const countType = (t: string) => data.filter(d => d.scholarship_type === t).length;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="🏅" title="Scholarships"
        subtitle="Scholarship programs & student allocations — celebrating every winner 🎉"
        badge={{ emoji: '🏆', value: loading ? '—' : data.length, label: 'Records' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="🏅" label="Total Records" value={loading ? '—' : stats.total} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="💚" label="Active" value={loading ? '—' : stats.active} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="💰" label="Total Amount" value={loading ? '—' : `Rs. ${Math.round(stats.totalAmount).toLocaleString()}`} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="🎓" label="Students Covered" value={loading ? '—' : stats.studentsWithScholarship} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="🌈" label="Types In Use" value={loading ? '—' : Object.keys(stats.byType).length} tint="bg-violet-400" />
      </div>

      <TabCards dense theme={theme} cols="grid-cols-1 sm:grid-cols-2"
        tabs={[
          { key: 'records', label: 'All Records', desc: 'Every scholarship entry', emoji: '📋', count: data.length },
          { key: 'summary', label: 'Student Summary', desc: 'Grouped by student', emoji: '👥', count: summary.length },
        ]}
        active={activeTab} onChange={k => setActiveTab(k as 'records' | 'summary')} />

      {filtersOn && !loading && (
        <NoticeBar tone="sky" emoji="🔎">
          Filters are on — showing <b className="font-extrabold">{activeTab === 'summary' ? summaryRows.length : rows.length}</b> of{' '}
          <b className="font-extrabold">{activeTab === 'summary' ? summary.length : data.length}</b> entries.{' '}
          <button onClick={clearFilters} className="underline font-extrabold hover:text-indigo-700">Clear all</button> ✨
        </NoticeBar>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <SearchInput value={search} onChange={setSearch} placeholder="Search student, type, amount…" />
        <select value={filterYear} onChange={e => setFilterYear(e.target.value)}
          className="w-auto min-w-[190px] px-3 py-2 border border-slate-200 rounded-2xl text-sm bg-white/80 text-slate-600 focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300 outline-none transition-all">
          <option value="">📅 All Academic Years</option>
          {yearList.map(y => <option key={y.id} value={String(y.id)}>{y.name}{y.is_current ? ' (Current)' : ''}</option>)}
        </select>
        <Chips theme={theme} value={filterType || 'all'} onChange={k => setFilterType(k === 'all' ? '' : k)}
          items={[{ key: 'all', label: '🌈 All Types', count: data.length },
            ...types.map(t => ({ key: t, label: `${typeEmoji[t]} ${typeLabels[t]}`, count: countType(t) }))]} />
        <Chips theme={theme} value={filterStatus || 'all'} onChange={k => setFilterStatus(k === 'all' ? '' : k)}
          items={[{ key: 'all', label: '✨ All Status' },
            { key: 'true', label: '💚 Active', count: data.filter(d => d.is_active).length },
            { key: 'false', label: '🛌 Inactive', count: data.filter(d => !d.is_active).length }]} />
      </div>

      {activeTab === 'summary' ? (
        <div className="animate-fadeIn space-y-3">
          <SectionTitle emoji="👥" title="Students with Scholarships"
            sub={`${summary.length} students · ${summaryRows.length} shown`} />

          <Panel>
            {loading ? (
              <LoadingState theme={theme} label="Rolling up student totals…" />
            ) : summary.length === 0 ? (
              <EmptyState theme={theme} emoji="🏆" title="No students with scholarships"
                hint="Add scholarships to see them rolled up here." actionLabel="Add Scholarship" onAction={openAdd} />
            ) : summaryRows.length === 0 ? (
              <EmptyState theme={theme} emoji="🔍" title="No matches found"
                hint="Try a different search term or clear the filters." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Scholarships</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th>Student</Th>
                      <Th className="hidden lg:table-cell">Class / Section</Th>
                      <Th>Scholarship Types</Th>
                      <Th align="right">Total Amount</Th>
                      <Th align="right" className="hidden xl:table-cell">Max %</Th>
                      <Th align="right">Records</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {summaryRows.map(s => (
                      <Tr key={s.student_id} theme={theme}>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">🎓</span>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-700 truncate">{s.student_name}</p>
                              <p className="text-[11px] text-slate-400 truncate">
                                {s.admission_no ? `ADM ${s.admission_no}` : '—'}{s.nepali_name ? ` • ${s.nepali_name}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-500 truncate max-w-[160px] hidden lg:table-cell">{s.class_section || '—'}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {s.types.map(t => (
                              <span key={t} className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${typeColors[t] || 'bg-slate-100 text-slate-600'}`}>
                                {typeEmoji[t] || '•'} {typeLabels[t] || t}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right"><Money value={s.total_amount} tone="emerald" strong /></td>
                        <td className="px-3 py-2.5 text-right text-xs font-bold text-sky-600 hidden xl:table-cell">
                          {s.total_percentage > 0 ? `${s.total_percentage}%` : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right"><Badge tone="sky">🧾 {s.scholarships.length}</Badge></td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : (
        <div className="animate-fadeIn space-y-3">
          <SectionTitle emoji="🏆" title="All Scholarships"
            sub={`${rows.length} of ${data.length} shown · ${stats.active} active`}
            right={<AddButton theme={theme} onClick={openAdd} label="Add Scholarship" />} />

          <Panel>
            {loading ? (
              <LoadingState theme={theme} label="Fetching scholarship records…" />
            ) : data.length === 0 ? (
              <EmptyState theme={theme} emoji="🏆" title="No scholarships yet"
                hint="Add your first scholarship to start celebrating bright students."
                actionLabel="Add Scholarship" onAction={openAdd} />
            ) : rows.length === 0 ? (
              <EmptyState theme={theme} emoji="🔍" title="No matches found"
                hint="Try a different search term or clear the filters." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Scholarships</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th>Student</Th>
                      <Th>Type</Th>
                      <Th align="right">Amount</Th>
                      <Th align="right">Percentage</Th>
                      <Th className="hidden lg:table-cell">Academic Year</Th>
                      <Th className="hidden xl:table-cell">Start Date</Th>
                      <Th>Status</Th>
                      <Th align="right">Actions</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(s => (
                      <Tr key={s.id} theme={theme}>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-100 to-orange-100 flex items-center justify-center text-sm shrink-0">🏅</span>
                            <span className="font-bold text-slate-700 truncate max-w-[220px]">{getStudentName(s.student)}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${typeColors[s.scholarship_type] || 'bg-slate-100 text-slate-600'}`}>
                            {typeEmoji[s.scholarship_type] || '•'} {typeLabels[s.scholarship_type] || s.scholarship_type}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right"><Money value={s.amount} /></td>
                        <td className="px-3 py-2.5 text-right text-xs font-bold text-sky-600">
                          {s.percentage ? `${s.percentage}%` : <span className="text-slate-300">—</span>}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell">
                          {yearList.find(y => y.id === s.academic_year)?.name || s.academic_year}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">{s.start_date || '—'}</td>
                        <td className="px-3 py-2.5"><StatusPill active={s.is_active} /></td>
                        <td className="px-3 py-2.5">
                          <RowActions onEdit={() => openEdit(s)}
                            onDelete={() => confirmDelete(s.id, getStudentName(s.student))} />
                        </td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {show && (
        <Modal theme={theme} emoji={editing ? '✏️' : '✨'}
          title={editing ? 'Edit Scholarship' : 'New Scholarship'}
          subtitle={editing ? 'Update the allocation details' : 'Award a scholarship to a student'}
          onClose={() => setShow(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShow(false)} onSubmit={save} saving={saving}
            submitLabel={editing ? 'Update' : 'Create'} />}>
          <div className="space-y-4">
            <GroupLabel emoji="👤">Who is this scholarship for?</GroupLabel>
            <Field label="Student" required>
              <SearchableSelect className={inp} value={form.student} onChange={(val) => setForm({...form, student: Number(val)})}
                placeholder="-- Select Student --"
                options={[
                  { value: 0, label: '-- Select Student --' },
                  ...studentList.map(s => ({ value: s.id, label: `${s.first_name} ${s.last_name} — ${s.nepali_name || ''} (${s.admission_no})` }))
                ]} />
            </Field>

            <GroupLabel emoji="🏷️">Type & session</GroupLabel>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Type" required>
                <SearchableSelect className={inp} value={form.scholarship_type} onChange={(val) => setForm({...form, scholarship_type: val})}
                  placeholder="Select"
                  options={types.map(t => ({ value: t, label: `${typeEmoji[t]} ${typeLabels[t]}` }))} />
              </Field>
              <Field label="Academic Year">
                <SearchableSelect className={inp} value={form.academic_year} onChange={(val) => setForm({...form, academic_year: Number(val)})}
                  placeholder="-- Select Year --"
                  options={[
                    { value: 0, label: '-- Select Year --' },
                    ...yearList.map(y => ({ value: y.id, label: y.name + (y.is_current ? ' (Current)' : '')}))
                  ]} />
              </Field>
            </div>

            <GroupLabel emoji="💰">Award value</GroupLabel>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Amount (Rs.)" hint="Cash value of the scholarship">
                <input type="number" className={inp} value={form.amount} onChange={e => setForm({...form, amount: Number(e.target.value)})} />
              </Field>
              <Field label="Percentage (%)" hint="Used when the award is fee-based">
                <input type="number" className={inp} value={form.percentage} onChange={e => setForm({...form, percentage: Number(e.target.value)})} />
              </Field>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-gradient-to-r from-sky-50 to-indigo-50 border border-sky-200/70">
              <div>
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Amount</p>
                <Money value={form.amount} tone="emerald" strong />
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Percentage</p>
                <p className="font-mono text-xs font-bold text-sky-600">{Number(form.percentage || 0)}%</p>
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Status</p>
                <p className="font-mono text-xs font-bold text-violet-600">{form.is_active ? 'Active' : 'Inactive'}</p>
              </div>
            </div>

            <GroupLabel emoji="📅">Validity</GroupLabel>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <NepaliDateField label="Start Date" value={form.start_date} onChange={v => setForm({...form, start_date: v})} />
              <NepaliDateField label="End Date" value={form.end_date} onChange={v => setForm({...form, end_date: v})} />
            </div>

            <Field label="Remarks" hint="Anything the office should know">
              <textarea rows={3} className={inp} value={form.remarks} placeholder="e.g. Approved by the scholarship committee"
                onChange={e => setForm({...form, remarks: e.target.value})} />
            </Field>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Scholarship"
        onConfirm={() => remove(deleteTarget!.id)} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}
