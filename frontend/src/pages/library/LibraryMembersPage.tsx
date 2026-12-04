import NepaliDateField from '../../components/NepaliDateField';
import { apiError } from '../../utils/apiError';
import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { libraryApi, students, hrApi } from '../../api';
import type {
  LibraryMember, LibraryIssue, LibraryFine, Student, Employee,
  MembershipRule, PaginatedResponse,
} from '../../types';
import SearchableSelect from '../../components/SearchableSelect';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import {
  THEMES, Theme, themeInputCls, PageHeader, StatCard, Chips, Panel, SectionTitle,
  SearchInput, Th, Tr, LoadingState, EmptyState, AddButton, RowActions, Field,
  GroupLabel, Modal, ModalFooter, Badge,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const MEMBER_TYPES = [
  { label: 'Student', value: 'student' },
  { label: 'Teacher', value: 'teacher' },
  { label: 'Staff', value: 'staff' },
  { label: 'External', value: 'external' },
];

const STATUS_OPTIONS = [
  { label: 'All Statuses', value: '' },
  { label: 'Active', value: 'active' },
  { label: 'Suspended', value: 'suspended' },
  { label: 'Blocked', value: 'blocked' },
  { label: 'Expired', value: 'expired' },
];

const STATUS_STYLES: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700',
  suspended: 'bg-amber-50 text-amber-700',
  blocked: 'bg-rose-50 text-rose-700',
  expired: 'bg-slate-100 text-slate-600',
};
const STATUS_EMOJI: Record<string, string> = {
  active: '✅', suspended: '⏸️', blocked: '🚫', expired: '⌛',
};

const MEMBER_TYPE_TONE: Record<string, 'sky' | 'violet' | 'emerald' | 'amber'> = {
  student: 'sky', teacher: 'violet', staff: 'emerald', external: 'amber',
};
const MEMBER_TYPE_EMOJI: Record<string, string> = {
  student: '🎒', teacher: '👩‍🏫', staff: '🧑‍💼', external: '🌍',
};

const fmt = (n: number) => 'Rs. ' + Number(n || 0).toLocaleString('en-IN');

export default function LibraryMembersPage() {
  const [members, setMembers] = useState<LibraryMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 10;

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<LibraryMember | null>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

  const [viewMember, setViewMember] = useState<LibraryMember | null>(null);
  const [viewIssues, setViewIssues] = useState<LibraryIssue[]>([]);
  const [viewFines, setViewFines] = useState<LibraryFine[]>([]);
  const [viewLoading, setViewLoading] = useState(false);

  const [showCardModal, setShowCardModal] = useState<LibraryMember | null>(null);

  const [studentSearchResults, setStudentSearchResults] = useState<Student[]>([]);
  const [employeeSearchResults, setEmployeeSearchResults] = useState<Employee[]>([]);
  const [memberSearchQuery, setMemberSearchQuery] = useState('');

  const [membershipRules, setMembershipRules] = useState<MembershipRule[]>([]);

  const fetchMembers = useCallback(() => {
    setLoading(true);
    const params: Record<string, any> = { page, page_size: pageSize };
    if (search) params.search = search;
    if (statusFilter) params.status = statusFilter;
    if (typeFilter) params.member_type = typeFilter;
    libraryApi.members.list(params)
      .then(res => { setMembers(res.data.results || []); setTotalCount(res.data.count || 0); })
      .catch(() => toast.error('Failed to load members'))
      .finally(() => setLoading(false));
  }, [page, search, statusFilter, typeFilter]);

  useEffect(() => { fetchMembers(); }, [fetchMembers]);

  useEffect(() => {
    libraryApi.membershipRules.list({ page_size: 100 })
      .then(res => setMembershipRules(res.data.results || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!memberSearchQuery || form.member_type === 'external') {
      setStudentSearchResults([]);
      setEmployeeSearchResults([]);
      return;
    }
    const timeout = setTimeout(() => {
      if (form.member_type === 'student') {
        students.list({ search: memberSearchQuery, is_active: true, page_size: 10 })
          .then(res => setStudentSearchResults(res.data.results || []))
          .catch(() => {});
      } else if (form.member_type === 'teacher' || form.member_type === 'staff') {
        hrApi.employees.list({ search: memberSearchQuery, is_active: true, page_size: 10 })
          .then(res => setEmployeeSearchResults(res.data.results || []))
          .catch(() => {});
      }
    }, 300);
    return () => clearTimeout(timeout);
  }, [memberSearchQuery, form.member_type]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      member_type: 'student', student: null, employee: null,
      external_name: '', external_contact: '', max_books: 5,
      status: 'active', valid_until: '',
    });
    setMemberSearchQuery('');
    setStudentSearchResults([]);
    setEmployeeSearchResults([]);
    setShowForm(true);
  };

  const openEdit = (m: LibraryMember) => {
    setEditing(m);
    setForm({
      member_type: m.member_type, student: m.student, employee: m.employee,
      external_name: m.external_name || '', external_contact: m.external_contact || '',
      max_books: m.max_books, status: m.status, valid_until: m.valid_until || '',
    });
    setShowForm(true);
  };

  const handleSubmit = async () => {
    if (!form.member_type) { toast.error('Member type is required'); return; }
    if (form.member_type === 'external' && !form.external_name) { toast.error('External name is required'); return; }
    if ((form.member_type === 'teacher' || form.member_type === 'staff') && !form.employee) { toast.error('Please select an employee'); return; }
    setSaving(true);
    try {
      const payload: any = {
        member_type: form.member_type,
        max_books: Number(form.max_books) || 5,
        status: form.status || 'active',
        valid_until: form.valid_until || null,
        external_name: form.external_name || '',
        external_contact: form.external_contact || '',
        student: form.member_type === 'student' ? form.student : null,
        employee: (form.member_type === 'teacher' || form.member_type === 'staff') ? form.employee : null,
      };
      if (editing) await libraryApi.members.update(editing.id, payload);
      else await libraryApi.members.create(payload);
      toast.success(editing ? 'Member updated' : 'Member added');
      setShowForm(false);
      fetchMembers();
    } catch (err: any) {
      const msg = apiError(err, 'Failed to save');
      toast.error(msg);
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await libraryApi.members.delete(deleteTarget.id);
      toast.success('Member removed');
      fetchMembers();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to delete'); }
    setShowDelete(false);
  };

  const openView = async (m: LibraryMember) => {
    setViewMember(m);
    setViewLoading(true);
    try {
      const [issuesRes, finesRes] = await Promise.all([
        libraryApi.issues.list({ member: m.id, page_size: 100 }),
        libraryApi.fines.list({ member: m.id, page_size: 100 }),
      ]);
      setViewIssues(issuesRes.data.results || []);
      setViewFines(finesRes.data.results || []);
    } catch { toast.error('Failed to load member details'); }
    setViewLoading(false);
  };

  const suspendMember = async (m: LibraryMember) => {
    try {
      await libraryApi.members.update(m.id, { status: 'suspended' });
      toast.success('Member suspended');
      fetchMembers();
      if (viewMember?.id === m.id) setViewMember({ ...m, status: 'suspended' });
    } catch { toast.error('Failed to suspend member'); }
  };

  const blockMember = async (m: LibraryMember) => {
    try {
      await libraryApi.members.update(m.id, { status: 'blocked' });
      toast.success('Member blocked');
      fetchMembers();
      if (viewMember?.id === m.id) setViewMember({ ...m, status: 'blocked' });
    } catch { toast.error('Failed to block member'); }
  };

  const activateMember = async (m: LibraryMember) => {
    try {
      await libraryApi.members.update(m.id, { status: 'active' });
      toast.success('Member activated');
      fetchMembers();
      if (viewMember?.id === m.id) setViewMember({ ...m, status: 'active' });
    } catch { toast.error('Failed to activate member'); }
  };

  const filtered = members;

  const activeMembers = filtered.filter(m => m.status === 'active').length;
  const suspendedMembers = filtered.filter(m => m.status === 'suspended').length;
  const totalFines = filtered.reduce((s, m) => s + (m.pending_fines_total || 0), 0);

  const totalPages = Math.ceil(totalCount / pageSize);
  let pageStart = Math.max(1, page - 2);
  if (pageStart + 4 > totalPages) pageStart = Math.max(1, totalPages - 4);

  const activeIssues = viewIssues.filter(i => i.status === 'issued' || i.status === 'overdue');

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="👤" title="Library Members"
        subtitle="Registrations, cards and borrowing history"
        badge={{ emoji: '👥', value: loading ? '—' : totalCount, label: 'Members' }} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="👥" label="Total Members" value={loading ? '—' : totalCount} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="✅" label="Active" value={loading ? '—' : activeMembers} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="⏸️" label="Suspended" value={loading ? '—' : suspendedMembers} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="💰" label="Pending Fines" value={loading ? '—' : fmt(totalFines)} tint="bg-rose-400" />
      </div>

      <Panel className="p-3.5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3 items-center">
          <SearchInput value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Member ID, name, class…" />
          <div className="flex gap-2 w-full sm:w-auto">
            <SearchableSelect className="flex-1 sm:flex-none sm:w-40" value={statusFilter} onChange={v => { setStatusFilter(String(v)); setPage(1); }} options={STATUS_OPTIONS} />
            <SearchableSelect className="flex-1 sm:flex-none sm:w-40" value={typeFilter} onChange={v => { setTypeFilter(String(v)); setPage(1); }} options={[{ label: 'All Types', value: '' }, ...MEMBER_TYPES]} />
          </div>
        </div>
        <div className="space-y-1.5">
          <GroupLabel emoji="🧭">Member Type</GroupLabel>
          <Chips theme={theme} value={typeFilter} onChange={v => { setTypeFilter(v); setPage(1); }}
            items={[
              { key: '', label: 'All' },
              ...MEMBER_TYPES.map(t => ({ key: t.value, label: `${MEMBER_TYPE_EMOJI[t.value]} ${t.label}`, count: members.filter(m => m.member_type === t.value).length })),
            ]} />
        </div>
      </Panel>

      <div className="animate-fadeIn space-y-3">
        <SectionTitle emoji="👥" title="Member Directory" sub={`${totalCount} ${totalCount === 1 ? 'member' : 'members'} registered`}
          right={<AddButton theme={theme} onClick={openCreate} label="Add Member" />} />

        <Panel>
          {loading ? (
            <LoadingState theme={theme} label="Loading members…" />
          ) : filtered.length === 0 ? (
            <EmptyState theme={theme} emoji="👥" title="No members found"
              hint={search ? 'Try a different search.' : 'Add your first member to get started.'}
              actionLabel={search ? undefined : 'Add Member'} onAction={search ? undefined : openCreate} />
          ) : (
            <div className="overflow-x-auto">
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Library Members</caption>
                <thead className="border-b border-slate-100 bg-slate-50/60"><tr>
                  <Th className="hidden sm:table-cell">#</Th>
                  <Th>Member ID</Th>
                  <Th>Name</Th>
                  <Th>Type</Th>
                  <Th className="hidden xl:table-cell">Class/Dept</Th>
                  <Th align="right">Borrowed</Th>
                  <Th align="right">Fines</Th>
                  <Th>Status</Th>
                  <Th align="right" />
                </tr></thead>
                <tbody>{filtered.map((m, idx) => (
                  <Tr key={m.id} theme={theme}>
                    <td className="px-3 py-2.5 hidden sm:table-cell text-xs text-slate-400">{(page - 1) * pageSize + idx + 1}</td>
                    <td className="px-3 py-2.5"><span className="font-mono text-[11px] px-2 py-0.5 bg-sky-50 text-sky-700 rounded-md font-semibold">{m.member_id}</span></td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-xs font-bold text-sky-700 shrink-0">
                          {(m.member_name || '?').charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-700 truncate max-w-[180px]">{m.member_name || '—'}</p>
                          {m.card_number && <p className="text-[10px] text-slate-400">Card: {m.card_number}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone={MEMBER_TYPE_TONE[m.member_type] || 'sky'}>{MEMBER_TYPE_EMOJI[m.member_type] || '👤'} {m.member_type}</Badge>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-500 truncate max-w-[140px] hidden xl:table-cell">{m.member_class || '—'}</td>
                    <td className="px-3 py-2.5 text-right">
                      <span className={`text-xs font-bold ${(m.current_issues_count || 0) >= m.max_books ? 'text-amber-600' : 'text-slate-600'}`}>
                        {m.current_issues_count || 0} <span className="text-slate-300">/</span> {m.max_books}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {(m.pending_fines_total || 0) > 0
                        ? <span className="text-xs font-bold text-rose-600">{fmt(m.pending_fines_total || 0)}</span>
                        : <span className="text-xs text-slate-300">—</span>}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${STATUS_STYLES[m.status] || 'bg-slate-100 text-slate-600'}`}>
                        {STATUS_EMOJI[m.status] || '●'} {m.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <RowActions
                        extra={
                          <>
                            <button onClick={() => openView(m)} title="View"
                              className="p-1.5 rounded-xl bg-sky-50 text-sky-600 hover:bg-sky-100 hover:scale-110 transition-all">
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" /></svg>
                            </button>
                            <button onClick={() => setShowCardModal(m)} title="Library Card"
                              className="p-1.5 rounded-xl bg-violet-50 text-violet-600 hover:bg-violet-100 hover:scale-110 transition-all">
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" /></svg>
                            </button>
                            {m.status === 'active' ? (
                              <button onClick={() => suspendMember(m)} title="Suspend"
                                className="p-1.5 rounded-xl bg-amber-50 text-amber-600 hover:bg-amber-100 hover:scale-110 transition-all">
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25v13.5m-7.5-13.5v13.5" /></svg>
                              </button>
                            ) : (
                              <button onClick={() => activateMember(m)} title="Activate"
                                className="p-1.5 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 hover:scale-110 transition-all">
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.347a1.125 1.125 0 0 1 0 1.972l-11.54 6.347a1.125 1.125 0 0 1-1.667-.986V5.653Z" /></svg>
                              </button>
                            )}
                          </>
                        }
                        onEdit={() => openEdit(m)}
                        onDelete={() => { setDeleteTarget({ id: m.id, name: m.member_name || m.member_id }); setShowDelete(true); }} />
                    </td>
                  </Tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Panel>

        {totalCount > pageSize && (
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Showing <span className="font-bold text-slate-700">{(page - 1) * pageSize + 1}</span>
              {' - '}
              <span className="font-bold text-slate-700">{Math.min(page * pageSize, totalCount)}</span>
              {' of '}
              <span className="font-bold text-slate-700">{totalCount}</span> members
            </p>
            <div className="flex items-center gap-1.5">
              <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-colors">← Prev</button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                const pageNum = pageStart + i;
                if (pageNum > totalPages) return null;
                return (
                  <button key={pageNum} onClick={() => setPage(pageNum)}
                    className={`w-8 h-8 rounded-xl text-xs font-bold transition-all ${pageNum === page ? `bg-gradient-to-r ${theme.btn} text-white shadow-md ${theme.btnShadow}` : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                    {pageNum}
                  </button>
                );
              })}
              <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-colors">Next →</button>
            </div>
          </div>
        )}
      </div>

      {showForm && (
        <Modal wide theme={theme} emoji={editing ? '✏️' : '✨'}
          title={editing ? 'Edit Member' : 'Add New Member'}
          subtitle="Fill in the member details below"
          onClose={() => setShowForm(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowForm(false)} onSubmit={handleSubmit} saving={saving} submitLabel={editing ? 'Update Member' : 'Add Member'} />}>
          <div className="space-y-4">
            <GroupLabel emoji="🪪">Member Information</GroupLabel>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Member Type" required>
                <select value={form.member_type || 'student'} disabled={!!editing}
                  onChange={e => setForm({ ...form, member_type: e.target.value, student: null, employee: null })}
                  className={`${inp} ${editing ? 'bg-slate-100 text-slate-500 cursor-not-allowed' : ''}`}>
                  {MEMBER_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </Field>
              <Field label="Max Books">
                <input type="number" min={1} value={form.max_books || 5} onChange={e => setForm({ ...form, max_books: e.target.value })} className={inp} />
              </Field>
              <Field label="Valid Until">
                <NepaliDateField value={form.valid_until || ''} onChange={(v) => setForm({ ...form, valid_until: v })} />
              </Field>
              <Field label="Status">
                <select value={form.status || 'active'} onChange={e => setForm({ ...form, status: e.target.value })} className={inp}>
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                  <option value="blocked">Blocked</option>
                </select>
              </Field>
            </div>

            {form.member_type === 'student' && (
              <div className="space-y-2">
                <GroupLabel emoji="🎒">Select Student</GroupLabel>
                <input type="text" placeholder="Search student by name or admission no..." value={memberSearchQuery}
                  onChange={e => setMemberSearchQuery(e.target.value)} className={inp} />
                {form.student && (
                  <div className="p-2.5 bg-emerald-50 rounded-2xl border border-emerald-200 text-sm text-emerald-700 font-semibold flex items-center gap-2">
                    <span>✅</span>
                    Selected: {studentSearchResults.find(s => s.id === form.student)?.full_name || `Student #${form.student}`}
                  </div>
                )}
                {studentSearchResults.length > 0 && !form.student && (
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-lg max-h-48 overflow-y-auto">
                    {studentSearchResults.map(s => (
                      <button key={s.id} onClick={() => { setForm({ ...form, student: s.id }); setMemberSearchQuery(s.full_name); setStudentSearchResults([]); }}
                        className="w-full text-left px-3 py-2.5 hover:bg-sky-50 transition-colors border-b border-slate-50 last:border-0 text-sm">
                        <p className="font-semibold text-slate-800">{s.full_name}</p>
                        <p className="text-[10px] text-slate-400">{s.admission_no} | {s.class_room_name}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(form.member_type === 'teacher' || form.member_type === 'staff') && (
              <div className="space-y-2">
                <GroupLabel emoji="🧑‍💼">Select Employee</GroupLabel>
                <input type="text" placeholder="Search employee by name..." value={memberSearchQuery}
                  onChange={e => setMemberSearchQuery(e.target.value)} className={inp} />
                {form.employee && (
                  <div className="p-2.5 bg-emerald-50 rounded-2xl border border-emerald-200 text-sm text-emerald-700 font-semibold flex items-center gap-2">
                    <span>✅</span>
                    Selected: {employeeSearchResults.find(e => e.id === form.employee)?.full_name || `Employee #${form.employee}`}
                  </div>
                )}
                {employeeSearchResults.length > 0 && !form.employee && (
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-lg max-h-48 overflow-y-auto">
                    {employeeSearchResults.map(e => (
                      <button key={e.id} onClick={() => { setForm({ ...form, employee: e.id }); setMemberSearchQuery(e.full_name || e.first_name); setEmployeeSearchResults([]); }}
                        className="w-full text-left px-3 py-2.5 hover:bg-sky-50 transition-colors border-b border-slate-50 last:border-0 text-sm">
                        <p className="font-semibold text-slate-800">{e.full_name || `${e.first_name} ${e.last_name}`}</p>
                        <p className="text-[10px] text-slate-400">{e.employee_code} | {e.designation_name || e.department_name}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {form.member_type === 'external' && (
              <div className="space-y-2">
                <GroupLabel emoji="🌍">External Member Details</GroupLabel>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label="Full Name" required>
                    <input type="text" value={form.external_name || ''} onChange={e => setForm({ ...form, external_name: e.target.value })} className={inp} placeholder="Enter full name" />
                  </Field>
                  <Field label="Contact">
                    <input type="text" value={form.external_contact || ''} onChange={e => setForm({ ...form, external_contact: e.target.value })} className={inp} placeholder="Phone or email" />
                  </Field>
                </div>
              </div>
            )}

            {membershipRules.length > 0 && (
              <div className="bg-sky-50/60 rounded-2xl p-3 border border-sky-100">
                <p className="text-[11px] font-bold text-sky-700 uppercase tracking-wider mb-1.5">📋 Membership Rules</p>
                <div className="flex flex-wrap gap-1.5">
                  {membershipRules.map(r => (
                    <Badge key={r.id} tone="sky">{r.member_type}: {r.max_books} books · {r.loan_days}d</Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}

      {viewMember && (
        <Modal wide theme={theme} emoji="👤" title={viewMember.member_name || viewMember.member_id}
          subtitle={`${viewMember.member_type} | ${viewMember.member_id} | Card: ${viewMember.card_number || '—'}`}
          onClose={() => setViewMember(null)}
          footer={
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowCardModal(viewMember)} className={`px-4 py-2 text-sm font-bold bg-violet-50 text-violet-600 rounded-xl hover:bg-violet-100 transition-colors`}>🪪 Show Card</button>
              <ModalFooter onCancel={() => setViewMember(null)} onSubmit={() => setViewMember(null)} submitLabel="Close" theme={theme} />
            </div>
          }>
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <StatCard theme={theme} emoji="🎯" label="Status" value={viewMember.status} tint="bg-sky-400" />
              <StatCard theme={theme} emoji="📚" label="Max Books" value={viewMember.max_books} tint="bg-indigo-400" />
              <StatCard theme={theme} emoji="📤" label="Borrowed" value={viewMember.current_issues_count || 0} tint="bg-amber-400" />
              <StatCard theme={theme} emoji="💰" label="Pending Fines" value={fmt(viewMember.pending_fines_total || 0)} tint="bg-rose-400" />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {viewMember.status !== 'active' && <button onClick={() => activateMember(viewMember)} className="px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold hover:bg-emerald-100 transition-colors">✅ Activate</button>}
              {viewMember.status === 'active' && <button onClick={() => suspendMember(viewMember)} className="px-3.5 py-2 rounded-xl bg-amber-50 text-amber-700 text-xs font-bold hover:bg-amber-100 transition-colors">⏸️ Suspend</button>}
              {viewMember.status !== 'blocked' && <button onClick={() => blockMember(viewMember)} className="px-3.5 py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold hover:bg-rose-100 transition-colors">🚫 Block</button>}
            </div>

            {viewLoading ? (
              <LoadingState theme={theme} label="Loading member activity…" />
            ) : (
              <>
                <div>
                  <SectionTitle emoji="📖" title="Current Borrowed Books" sub={`${activeIssues.length} currently out`} />
                  <div className="mt-2.5 space-y-2">
                    {activeIssues.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">No books currently borrowed</p>
                    ) : activeIssues.map(i => (
                      <div key={i.id} className="flex items-center justify-between bg-white/70 border border-slate-100 rounded-2xl px-3 py-2.5">
                        <div>
                          <p className="font-semibold text-slate-800 text-sm">{i.book_title || `Copy #${i.copy}`}</p>
                          <p className="text-[10px] text-slate-400">Issued: {i.issue_date?.slice(0, 10)} · Due: {i.due_date?.slice(0, 10)}</p>
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${i.status === 'overdue' ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-700'}`}>
                          {i.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <SectionTitle emoji="💰" title="Fine History" sub={`${viewFines.length} ${viewFines.length === 1 ? 'record' : 'records'}`} />
                  <div className="mt-2.5">
                    {viewFines.length === 0 ? (
                      <p className="text-xs text-slate-400 italic">No fines recorded</p>
                    ) : (
                      <div className="overflow-x-auto rounded-2xl border border-slate-100">
                        <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Library Members</caption>
                          <thead className="border-b border-slate-100 bg-slate-50/60"><tr>
                            <Th>Fine ID</Th>
                            <Th align="right">Original</Th>
                            <Th align="right">Paid</Th>
                            <Th align="right">Remaining</Th>
                            <Th>Status</Th>
                          </tr></thead>
                          <tbody>{viewFines.map(f => (
                            <Tr key={f.id} theme={theme}>
                              <td className="px-3 py-2 font-mono text-sky-700">{f.fine_id}</td>
                              <td className="px-3 py-2 text-right text-slate-600">{fmt(f.original_amount)}</td>
                              <td className="px-3 py-2 text-right text-emerald-600">{fmt(f.paid_amount)}</td>
                              <td className="px-3 py-2 text-right text-rose-600">{fmt(f.remaining_amount)}</td>
                              <td className="px-3 py-2"><Badge tone="slate" >{f.status}</Badge></td>
                            </Tr>
                          ))}</tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}

      {showCardModal && (
        <Modal theme={theme} emoji="🪪" title="Library Card" subtitle={`${showCardModal.member_type} member`}
          onClose={() => setShowCardModal(null)}>
          <div className="space-y-3">
            <div className={`rounded-3xl bg-gradient-to-r ${theme.grad} p-6 text-center ${theme.glow}`}>
              <p className="text-white/70 text-xs uppercase tracking-widest font-bold mb-1.5">Library Card</p>
              <h3 className="text-white text-xl font-extrabold font-heading">{showCardModal.member_name || showCardModal.member_id}</h3>
              <p className="text-white/80 text-sm mt-1 capitalize">{MEMBER_TYPE_EMOJI[showCardModal.member_type] || '👤'} {showCardModal.member_type}</p>
            </div>
            <div className="space-y-2.5">
              {[
                { label: 'Member ID', value: showCardModal.member_id },
                { label: 'Card Number', value: showCardModal.card_number || '—' },
                { label: 'Class/Dept', value: showCardModal.member_class || '—' },
                { label: 'Valid Until', value: showCardModal.valid_until?.slice(0, 10) || 'N/A' },
                { label: 'Max Books', value: showCardModal.max_books },
              ].map(r => (
                <div key={r.label} className="flex justify-between text-sm px-3 py-2 rounded-xl bg-slate-50/70">
                  <span className="text-slate-500">{r.label}</span>
                  <span className="font-bold text-slate-800">{r.value}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <button onClick={() => setShowCardModal(null)} className="flex-1 px-4 py-2.5 rounded-xl bg-slate-100 text-slate-600 text-sm font-semibold hover:bg-slate-200 transition-colors">Close</button>
              <button onClick={() => { window.print(); toast.success('Printing card...'); }}
                className={`flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r ${theme.btn} text-white text-sm font-bold shadow-md ${theme.btnShadow} hover:shadow-lg transition-all`}>🖨️ Print Card</button>
            </div>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={showDelete} name={deleteTarget?.name || ''} label="member" onConfirm={handleDelete} onCancel={() => setShowDelete(false)} />
    </div>
  );
}
