import { useEffect, useMemo, useState } from 'react';
import { leaveTypeApi, employeeLeaveApi, hrApi } from '../api';
import type { LeaveType, EmployeeLeave, Employee } from '../types';
import NepaliDateField from '../components/NepaliDateField';
import SearchableSelect from '../components/SearchableSelect';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, Theme, PageHeader, StatCard, TabCards, NoticeBar, SearchInput, Chips,
  Panel, SectionTitle, Th, Tr, LoadingState, EmptyState, StatusPill, Badge,
  AddButton, RowActions, Field, ToggleRow, GroupLabel, Modal, ModalFooter, themeInputCls,
} from '../components/CuteUI';
import toast from 'react-hot-toast';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

type TabKey = 'types' | 'requests';

const TABS = [
  { key: 'types' as TabKey, label: 'Leave Types', desc: 'Categories & entitlements', emoji: '🏷️' },
  { key: 'requests' as TabKey, label: 'Leave Requests', desc: 'Approve & track requests', emoji: '📝' },
];

const EMPTY_TYPE = { name: '', code: '', days_per_year: 20, is_paid: true, is_carry_forward: false, is_active: true, description: '' };
const EMPTY_LEAVE = { employee: 0, leave_type: 0, start_date: '', end_date: '', total_days: 1, reason: '', status: 'pending', remarks: '' };

const STATUS_META: Record<string, { label: string; emoji: string; tone: 'amber' | 'emerald' | 'rose' | 'slate' }> = {
  pending: { label: 'Pending', emoji: '⏳', tone: 'amber' },
  approved: { label: 'Approved', emoji: '✅', tone: 'emerald' },
  rejected: { label: 'Rejected', emoji: '❌', tone: 'rose' },
  cancelled: { label: 'Cancelled', emoji: '🚫', tone: 'slate' },
};

const LEADING_EMOJI = ['🌴', '🏖️', '🤒', '👶', '💒', '📚', '🧘', '✈️'];

export default function LeaveManagementPage() {
  const [tab, setTab] = useState<TabKey>('requests');
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [leaves, setLeaves] = useState<EmployeeLeave[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [t, l, e] = await Promise.all([
        leaveTypeApi.list({ page_size: 500 }),
        employeeLeaveApi.list({ page_size: 500 }),
        hrApi.employees.list({ page_size: 500 }),
      ]);
      setTypes(t.data.results || []);
      setLeaves(l.data.results || []);
      setEmployees(e.data.results || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not load leave records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadAll(); }, []);

  const byStatus = (s: string) => leaves.filter(l => l.status === s).length;
  const approvedDays = leaves.filter(l => l.status === 'approved').reduce((s, l) => s + Number(l.total_days || 0), 0);
  const activeTypes = types.filter(t => t.is_active);
  const paidDays = activeTypes.filter(t => t.is_paid).reduce((s, t) => s + Number(t.days_per_year || 0), 0);

  return (
    <div className="animate-fadeIn space-y-5">
      <PageHeader theme={theme} emoji="🌿" title="Leave Management"
        subtitle="Time off, planned and peaceful — requests and types in one place"
        badge={{ emoji: '📝', value: loading ? '—' : leaves.length, label: 'Requests' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <StatCard theme={theme} emoji="📝" label="Total Requests" value={loading ? '—' : leaves.length} tint="bg-sky-400" />
        <StatCard theme={theme} emoji="⏳" label="Pending" value={loading ? '—' : byStatus('pending')} tint="bg-amber-400" />
        <StatCard theme={theme} emoji="✅" label="Approved" value={loading ? '—' : byStatus('approved')} tint="bg-sky-400" />
        <StatCard theme={theme} emoji="🗓️" label="Approved Days" value={loading ? '—' : approvedDays} tint="bg-violet-400" />
        <StatCard theme={theme} emoji="🏖️" label="Paid Leave Days" value={loading ? '—' : paidDays} tint="bg-violet-400" hint="across active types" />
      </div>

      {byStatus('pending') > 0 && !loading && (
        <NoticeBar tone="amber" emoji="🔔">
          {byStatus('pending')} leave request{byStatus('pending') === 1 ? '' : 's'} waiting for your decision
        </NoticeBar>
      )}

      <TabCards theme={theme} cols="grid-cols-1 sm:grid-cols-2 lg:max-w-2xl"
        tabs={TABS.map(t => ({ ...t, count: t.key === 'types' ? types.length : leaves.length }))}
        active={tab} onChange={k => setTab(k as TabKey)} />

      {tab === 'types' && <LeaveTypesTab types={types} loading={loading} reload={loadAll} />}
      {tab === 'requests' && <RequestsTab leaves={leaves} types={types} employees={employees} loading={loading} reload={loadAll} />}
    </div>
  );
}

/* ======================== LEAVE TYPES ======================== */

function LeaveTypesTab({ types, loading, reload }: { types: LeaveType[]; loading: boolean; reload: () => void }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<LeaveType | null>(null);
  const [form, setForm] = useState(EMPTY_TYPE);
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<{ open: boolean; target: LeaveType | null; busy: boolean }>({ open: false, target: null, busy: false });

  const q = search.trim().toLowerCase();
  const rows = useMemo(() => types.filter(t => {
    if (filter === 'active' && !t.is_active) return false;
    if (filter === 'inactive' && t.is_active) return false;
    if (filter === 'paid' && !t.is_paid) return false;
    if (filter === 'carry' && !t.is_carry_forward) return false;
    if (!q) return true;
    return `${t.name} ${t.code}`.toLowerCase().includes(q);
  }), [types, search, filter]);

  const openCreate = () => { setEditing(null); setForm(EMPTY_TYPE); setModal(true); };
  const openEdit = (lt: LeaveType) => {
    setEditing(lt);
    setForm({ name: lt.name, code: lt.code, days_per_year: lt.days_per_year, is_paid: lt.is_paid, is_carry_forward: lt.is_carry_forward, is_active: lt.is_active, description: lt.description || '' });
    setModal(true);
  };

  const save = async () => {
    if (!form.name.trim()) return toast.error('Name is required 🧐');
    if (!form.code.trim()) return toast.error('Code is required 🧐');
    if (form.days_per_year <= 0) return toast.error('Days allowed must be greater than 0 🧐');
    setSaving(true);
    try {
      if (editing) await leaveTypeApi.update(editing.id, form);
      else await leaveTypeApi.create(form);
      setModal(false); reload();
      toast.success(editing ? 'Leave type updated 🎉' : 'Leave type created 🎉');
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Save failed'); }
    finally { setSaving(false); }
  };

  const remove = async () => {
    if (!del.target) return;
    setDel(s => ({ ...s, busy: true }));
    try { await leaveTypeApi.delete(del.target.id); reload(); toast.success('Leave type deleted 🗑️'); }
    catch (err: any) { toast.error(err?.response?.data?.detail || 'Delete failed'); }
    finally { setDel({ open: false, target: null, busy: false }); }
  };

  return (
    <div className="animate-fadeIn space-y-4">
      <SectionTitle emoji="🏷️" title="Leave Types" sub={`${types.length} categories configured`}
        right={<AddButton theme={theme} onClick={openCreate} label="Add Leave Type" />} />

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search type or code…" />
        <Chips theme={theme} value={filter} onChange={setFilter} items={[
          { key: 'all', label: '🌈 All', count: types.length },
          { key: 'active', label: '💚 Active', count: types.filter(t => t.is_active).length },
          { key: 'paid', label: '💰 Paid', count: types.filter(t => t.is_paid).length },
          { key: 'carry', label: '🔁 Carry Forward', count: types.filter(t => t.is_carry_forward).length },
        ]} />
      </div>

      {loading ? <Panel><LoadingState theme={theme} label="Loading leave types…" /></Panel>
        : !rows.length ? <Panel><EmptyState theme={theme} emoji="🏷️"
            title={search || filter !== 'all' ? 'No matches found' : 'No leave types yet'}
            hint="Create categories like Annual, Sick or Casual leave with their yearly quota."
            actionLabel="Add Leave Type" onAction={openCreate} /></Panel>
          : <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rows.map((lt, i) => (
              <div key={lt.id} className="group relative overflow-hidden bg-white/70 backdrop-blur-md rounded-2xl border border-white/80 shadow-lg p-5 hover:-translate-y-0.5 hover:shadow-xl transition-all duration-200">
                <div className={`absolute -top-8 -right-8 w-24 h-24 rounded-full ${['bg-sky-200', 'bg-indigo-200', 'bg-violet-200', 'bg-rose-200'][i % 4]} opacity-30 blur-2xl`} />
                <div className="relative">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-lg shrink-0">{LEADING_EMOJI[i % LEADING_EMOJI.length]}</span>
                      <div className="min-w-0">
                        <h3 className="font-bold text-slate-800 font-heading truncate">{lt.name}</h3>
                        <p className="text-[11px] text-slate-400 font-mono">{lt.code}</p>
                      </div>
                    </div>
                    <RowActions onEdit={() => openEdit(lt)} onDelete={() => setDel({ open: true, target: lt, busy: false })} />
                  </div>

                  <div className="flex items-end justify-between gap-2 mb-3">
                    <div>
                      <p className="text-2xl font-extrabold text-sky-600 font-heading leading-none">{lt.days_per_year}</p>
                      <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wide">days / year</p>
                    </div>
                    <StatusPill active={lt.is_active} />
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {lt.is_paid && <Badge tone="emerald">💰 Paid</Badge>}
                    {lt.is_carry_forward && <Badge tone="sky">🔁 Carry Forward</Badge>}
                    {!lt.is_paid && <Badge tone="slate">unpaid</Badge>}
                  </div>

                  {lt.description && <p className="text-[11px] text-slate-400 mt-3 line-clamp-2">{lt.description}</p>}
                </div>
              </div>
            ))}
          </div>}

      {modal && (
        <Modal theme={theme} emoji={editing ? '✏️' : '✨'} title={editing ? 'Edit Leave Type' : 'New Leave Type'}
          subtitle="Quota, paid status and carry forward" onClose={() => setModal(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setModal(false)} onSubmit={save} saving={saving} submitLabel={editing ? 'Save Changes' : 'Create'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Name" required><input className={inp} value={form.name} placeholder="e.g. Annual Leave" onChange={e => setForm({ ...form, name: e.target.value })} /></Field>
              <Field label="Code" required><input className={inp} value={form.code} placeholder="e.g. ANN" onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} /></Field>
            </div>
            <Field label="Days per Year" required hint="Total quota for one academic/calendar year.">
              <input type="number" className={inp} value={form.days_per_year} onChange={e => setForm({ ...form, days_per_year: Number(e.target.value) })} />
            </Field>
            <Field label="Description">
              <textarea rows={2} className={inp} value={form.description} placeholder="When can staff use this leave?" onChange={e => setForm({ ...form, description: e.target.value })} />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <ToggleRow checked={form.is_paid} onChange={v => setForm({ ...form, is_paid: v })} title="Paid" />
              <ToggleRow checked={form.is_carry_forward} onChange={v => setForm({ ...form, is_carry_forward: v })} title="Carry Forward" />
              <ToggleRow checked={form.is_active} onChange={v => setForm({ ...form, is_active: v })} title="Active" />
            </div>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={del.open} name={del.target?.name || ''} label="Leave Type" deleting={del.busy} onConfirm={remove} onCancel={() => setDel({ open: false, target: null, busy: false })} />
    </div>
  );
}

/* ======================== LEAVE REQUESTS ======================== */

function RequestsTab({ leaves, types, employees, loading, reload }: {
  leaves: EmployeeLeave[]; types: LeaveType[]; employees: Employee[]; loading: boolean; reload: () => void;
}) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(EMPTY_LEAVE);
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<{ open: boolean; target: EmployeeLeave | null; busy: boolean }>({ open: false, target: null, busy: false });
  const [busyId, setBusyId] = useState<number | null>(null);

  const nameOf = (id: number) => {
    const l = leaves.find(x => x.id === id);
    if ((l as any)?.employee_name) return (l as any).employee_name;
    const e = employees.find(e => e.id === id);
    return e ? (e.full_name || `${e.first_name} ${e.last_name}`) : `#${id}`;
  };
  const typeOf = (id: number) => {
    const l = leaves.find(x => x.id === id);
    if ((l as any)?.leave_type_name) return (l as any).leave_type_name;
    return types.find(t => t.id === id)?.name || `#${id}`;
  };

  const q = search.trim().toLowerCase();
  const rows = useMemo(() => leaves.filter(l => {
    if (status !== 'all' && l.status !== status) return false;
    if (typeFilter !== 'all' && String(l.leave_type) !== typeFilter) return false;
    if (!q) return true;
    const hay = `${(l as any).employee_name || ''} ${(l as any).leave_type_name || ''} ${l.reason || ''} ${l.start_date} ${l.end_date}`.toLowerCase();
    return hay.includes(q);
  }).map(l => ({ ...l, __name: nameOf(l.employee), __type: typeOf(l.leave_type) })), [leaves, types, employees, search, status, typeFilter]);

  const employeeOptions = useMemo(() => [{ value: 0, label: '-- Select --' },
    ...employees.filter(e => e.is_active).map(e => ({ value: e.id, label: e.full_name || `${e.first_name} ${e.last_name}` }))], [employees]);
  const typeOptions = useMemo(() => [{ value: 0, label: '-- Select --' },
    ...types.filter(t => t.is_active).map(t => ({ value: t.id, label: t.name }))], [types]);

  const openCreate = () => { setForm(EMPTY_LEAVE); setModal(true); };

  const save = async () => {
    if (!form.employee) return toast.error('Employee is required 👀');
    if (!form.leave_type) return toast.error('Leave type is required 👀');
    if (!form.start_date) return toast.error('Start date is required 👀');
    if (!form.end_date) return toast.error('End date is required 👀');
    if (form.end_date && form.start_date && form.end_date < form.start_date) return toast.error('End date cannot be before start date 👀');
    if (!form.reason.trim()) return toast.error('Reason is required 👀');
    setSaving(true);
    try {
      await employeeLeaveApi.create(form as any);
      setModal(false); reload();
      toast.success('Leave request submitted 📝🎉');
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Save failed'); }
    finally { setSaving(false); }
  };

  const decide = async (l: EmployeeLeave, next: string) => {
    setBusyId(l.id);
    try {
      await employeeLeaveApi.update(l.id, { status: next } as any);
      reload();
      toast.success(next === 'approved' ? 'Leave approved ✅' : next === 'rejected' ? 'Leave rejected ❌' : `Leave ${next} 🚫`);
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Update failed'); }
    finally { setBusyId(null); }
  };

  const remove = async () => {
    if (!del.target) return;
    setDel(s => ({ ...s, busy: true }));
    try { await employeeLeaveApi.delete(del.target.id); reload(); toast.success('Request deleted 🗑️'); }
    catch (err: any) { toast.error(err?.response?.data?.detail || 'Delete failed'); }
    finally { setDel({ open: false, target: null, busy: false }); }
  };

  return (
    <div className="animate-fadeIn space-y-4">
      <SectionTitle emoji="📝" title="Leave Requests" sub={`${leaves.length} requests on record`}
        right={<AddButton theme={theme} onClick={openCreate} label="Request Leave" />} />

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search staff, reason or type…" />
        <Chips theme={theme} value={status} onChange={setStatus} items={[
          { key: 'all', label: '🌈 All', count: leaves.length },
          { key: 'pending', label: '⏳ Pending', count: leaves.filter(l => l.status === 'pending').length },
          { key: 'approved', label: '✅ Approved', count: leaves.filter(l => l.status === 'approved').length },
          { key: 'rejected', label: '❌ Rejected', count: leaves.filter(l => l.status === 'rejected').length },
          { key: 'cancelled', label: '🚫 Cancelled', count: leaves.filter(l => l.status === 'cancelled').length },
        ]} />
        {types.length > 0 && (
          <Chips theme={theme} value={typeFilter} onChange={setTypeFilter} items={[
            { key: 'all', label: '🏷️ All Types' }, ...types.map(t => ({ key: String(t.id), label: t.name })),
          ]} />
        )}
      </div>

      <Panel>
        {loading ? <LoadingState theme={theme} label="Loading leave requests…" />
          : !rows.length ? <EmptyState theme={theme} emoji="🌴"
              title={search || status !== 'all' || typeFilter !== 'all' ? 'No matching requests' : 'No leave requests yet'}
              hint="Submit a leave request for your staff, then approve or reject it right here."
              actionLabel="Request Leave" onAction={openCreate} />
            : <div className="overflow-x-auto">
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Leave Management</caption>
                <thead><tr className="border-b border-slate-100 bg-slate-50/60">
                  <Th>Staff</Th><Th>Type</Th><Th>Dates</Th><Th>Days</Th><Th>Reason</Th><Th>Status</Th><Th align="right">Actions</Th>
                </tr></thead>
                <tbody>{rows.map(l => {
                  const meta = STATUS_META[l.status] || STATUS_META.pending;
                  return (
                    <Tr key={l.id} theme={theme}>
                      <td className="px-4 py-3"><div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center">🙂</span>
                        <span className="font-bold text-slate-700">{l.__name}</span>
                      </div></td>
                      <td className="px-4 py-3"><Badge tone="indigo">{l.__type}</Badge></td>
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{l.start_date} → {l.end_date}</td>
                      <td className="px-4 py-3 font-bold text-slate-700">{l.total_days}</td>
                      <td className="px-4 py-3 text-slate-500 max-w-[220px]"><span className="block truncate" title={l.reason}>{l.reason || '—'}</span></td>
                      <td className="px-4 py-3"><span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        meta.tone === 'emerald' ? 'bg-emerald-50 text-emerald-700' : meta.tone === 'amber' ? 'bg-amber-50 text-amber-700'
                          : meta.tone === 'rose' ? 'bg-rose-50 text-rose-600' : 'bg-slate-100 text-slate-500'}`}>
                        {meta.emoji} {meta.label}
                      </span></td>
                      <td className="px-4 py-3"><RowActions
                        extra={l.status === 'pending' ? (
                          <div className="flex gap-1.5">
                            <button onClick={() => decide(l, 'approved')} disabled={busyId === l.id}
                              className="px-3 py-1.5 text-xs font-bold text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors disabled:opacity-50">Approve</button>
                            <button onClick={() => decide(l, 'rejected')} disabled={busyId === l.id}
                              className="px-3 py-1.5 text-xs font-bold text-rose-500 hover:bg-rose-50 rounded-xl transition-colors disabled:opacity-50">Reject</button>
                          </div>
                        ) : l.status === 'approved' ? (
                          <button onClick={() => decide(l, 'cancelled')} disabled={busyId === l.id}
                            className="px-3 py-1.5 text-xs font-bold text-slate-400 hover:bg-slate-100 rounded-xl transition-colors disabled:opacity-50">Cancel</button>
                        ) : null}
                        onDelete={() => setDel({ open: true, target: l, busy: false })} /></td>
                    </Tr>
                  );
                })}</tbody>
              </table>
            </div>}
      </Panel>

      {modal && (
        <Modal theme={theme} emoji="📝" title="Request Leave" subtitle="For a staff member" onClose={() => setModal(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setModal(false)} onSubmit={save} saving={saving} submitLabel="Submit Request" />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Employee" required>
                <SearchableSelect className={inp} value={form.employee} onChange={v => setForm({ ...form, employee: Number(v) })} options={employeeOptions} />
              </Field>
              <Field label="Leave Type" required>
                <SearchableSelect className={inp} value={form.leave_type} onChange={v => setForm({ ...form, leave_type: Number(v) })} options={typeOptions} />
              </Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <NepaliDateField label="Start Date" value={form.start_date} onChange={v => setForm({ ...form, start_date: v, end_date: form.end_date || v })} />
              <NepaliDateField label="End Date" value={form.end_date} onChange={v => setForm({ ...form, end_date: v })} />
              <Field label="Total Days" required><input type="number" min={1} className={inp} value={form.total_days} onChange={e => setForm({ ...form, total_days: Number(e.target.value) })} /></Field>
            </div>
            <Field label="Reason" required>
              <textarea rows={3} className={inp} value={form.reason} placeholder="Why is this leave needed?" onChange={e => setForm({ ...form, reason: e.target.value })} />
            </Field>
            <GroupLabel emoji="🗒️">Extra</GroupLabel>
            <Field label="Remarks" hint="Optional note for the approver.">
              <input className={inp} value={form.remarks} onChange={e => setForm({ ...form, remarks: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={del.open} name={del.target ? `${nameOf(del.target.employee)} · ${typeOf(del.target.leave_type)}` : ''}
        label="Leave Request" deleting={del.busy} onConfirm={remove} onCancel={() => setDel({ open: false, target: null, busy: false })} />
    </div>
  );
}
