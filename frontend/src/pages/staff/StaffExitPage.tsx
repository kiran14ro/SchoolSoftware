import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { hrApi } from '../../api';
import type { EmployeeExit, ExitType, Employee, ClearanceRecord } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import SearchableSelect from '../../components/SearchableSelect';
import NepaliDateField from '../../components/NepaliDateField';
import { adToBs, bsToAd, getTodayAd } from '../../utils/nepaliDate';
import {
  THEMES, type Theme, themeInputCls, StatCard, Chips, SectionTitle,
  Panel, Th, Tr, Badge, LoadingState, EmptyState,
  Money, RowActions, Field, ToggleRow, GroupLabel,
} from '../../components/CuteUI';
import {
  ChalkModal, ChalkModalFooter, ChalkNotice, ChalkPill, chalkInp as chalkInpCls,
} from '../../components/ChalkUI';

const theme: Theme = THEMES.amber;
const inp = themeInputCls(theme);
/** Tighter input for the filter strip, page-size select and pagination bar. */
const cinp = `${inp} !min-h-[32px] !py-1 !text-[12px] !rounded-lg`;
const TD = 'px-3 py-2.5';

/** The backend seeds exactly these four departments for a clearance run. */
const CLEARANCE_DEPARTMENTS = ['Library', 'Finance', 'Administration', 'IT'] as const;
const CLEARANCE_STATUSES = ['Pending', 'Cleared', 'Not Required'] as const;

const DEPT_EMOJI: Record<string, string> = {
  Library: '📚', Finance: '💰', Administration: '🏛️', IT: '💻',
};

type View = 'list' | 'clearance';

/** Both response shapes in play: a DRF page object, or a bare array. */
const rowsOf = <T,>(res: any): T[] => {
  const d = res?.data;
  if (Array.isArray(d)) return d as T[];
  if (Array.isArray(d?.results)) return d.results as T[];
  return [];
};

const EMPTY_FORM = {
  employee: 0,
  exit_type: 0,
  last_working_date: '',
  last_working_date_bs: '',
  notice_date: '',
  reason: '',
  final_settlement: 0,
  settlement_paid: false,
  remarks: '',
};

/** Today, in the two calendars the form and the API each need. */
const todayPair = () => {
  const ad = getTodayAd();
  return { ad, bs: adToBs(ad) };
};

/** Whole days from today to a date, negative when it has already passed. */
const daysUntil = (adDate: string) => {
  if (!adDate) return 0;
  const d = new Date(`${adDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return 0;
  return Math.round((d.getTime() - new Date().setHours(0, 0, 0, 0)) / 86_400_000);
};

export default function StaffExitPage() {
  const [exits, setExits] = useState<EmployeeExit[]>([]);
  const [types, setTypes] = useState<ExitType[]>([]);
  const [staff, setStaff] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState(0);
  const [paidFilter, setPaidFilter] = useState('');

  const [view, setView] = useState<View>('list');
  const [clearanceExit, setClearanceExit] = useState<EmployeeExit | null>(null);
  const [clearanceRows, setClearanceRows] = useState<Record<string, { status: string; remarks: string }>>({});
  const [savingClearance, setSavingClearance] = useState(false);

  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);

  const [showDelete, setShowDelete] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<EmployeeExit | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [showRestore, setShowRestore] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<EmployeeExit | null>(null);
  const [restoring, setRestoring] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    const p: Record<string, any> = { page_size: 200, ordering: '-last_working_date' };
    if (filterType) p.exit_type = filterType;
    if (paidFilter) p.settlement_paid = paidFilter;
    hrApi.exits.list(p)
      .then(r => setExits(rowsOf<EmployeeExit>(r)))
      .catch(() => setExits([]))
      .finally(() => setLoading(false));
  }, [filterType, paidFilter]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    hrApi.exitTypes.list().then(r => setTypes(rowsOf<ExitType>(r))).catch(() => setTypes([]));
    hrApi.employees.list({ page_size: 200, ordering: 'first_name' })
      .then(r => setStaff(rowsOf<Employee>(r)))
      .catch(() => setStaff([]));
  }, []);

  const staffOptions = useMemo(
    () => staff.map(s => ({ value: s.id, label: `${s.full_name || `${s.first_name} ${s.last_name}`} (${s.employee_code})` })),
    [staff]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return exits;
    return exits.filter(x =>
      [x.employee_name, x.employee_code, x.exit_type_name, x.reason]
        .some(v => String(v || '').toLowerCase().includes(q)));
  }, [exits, search]);

  /* ----------------------------- clearance ----------------------------- */

  const openClearance = (x: EmployeeExit) => {
    setClearanceExit(x);
    setView('clearance');
    const seed: Record<string, { status: string; remarks: string }> = {};
    const existing = (x.clearances || []) as ClearanceRecord[];
    CLEARANCE_DEPARTMENTS.forEach(d => {
      const found = existing.find(c => c.department === d);
      seed[d] = { status: found?.status || 'Pending', remarks: found?.remarks || '' };
    });
    setClearanceRows(seed);
  };

  const clearedCount = useMemo(() => {
    if (!clearanceExit) return 0;
    const existing = (clearanceExit.clearances || []) as ClearanceRecord[];
    return CLEARANCE_DEPARTMENTS.filter(d => {
      const s = clearanceRows[d]?.status
        || existing.find(c => c.department === d)?.status;
      return s === 'Cleared' || s === 'Not Required';
    }).length;
  }, [clearanceExit, clearanceRows]);

  const progressOf = (x: EmployeeExit) => {
    const existing = (x.clearances || []) as ClearanceRecord[];
    if (!x.requires_clearance) return { done: 0, total: 0 };
    const done = CLEARANCE_DEPARTMENTS.filter(d => {
      const s = existing.find(c => c.department === d)?.status;
      return s === 'Cleared' || s === 'Not Required';
    }).length;
    return { done, total: CLEARANCE_DEPARTMENTS.length };
  };

  const saveClearance = async () => {
    if (!clearanceExit) return;
    setSavingClearance(true);
    try {
      // The endpoint upserts a single department record per call.
      for (const dept of CLEARANCE_DEPARTMENTS) {
        const row = clearanceRows[dept];
        if (!row) continue;
        await hrApi.exits.saveClearance(clearanceExit.id, {
          department: dept,
          status: row.status,
          remarks: row.remarks,
          responsible_person: '',
          cleared_date: row.status === 'Cleared' ? new Date().toISOString().slice(0, 10) : null,
        });
      }
      toast.success('Clearance saved ✅');
      load();
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || 'Failed to save clearance');
    } finally {
      setSavingClearance(false);
    }
  };

  /* ------------------------------- exits ------------------------------- */

  const openCreate = () => {
    setEditing(null);
    // Recording an exit almost always happens on the day it happens, so the last
    // working date opens on today. The notice date is left blank on purpose:
    // it records when someone actually gave notice, and a dismissal has none -
    // filling it with today would assert a fact about someone's resignation.
    const today = todayPair();
    setForm({ ...EMPTY_FORM, last_working_date: today.ad, last_working_date_bs: today.bs });
    setModal(true);
  };

  const openEdit = (x: EmployeeExit) => {
    setEditing(x.id);
    setForm({
      employee: x.employee || 0,
      exit_type: x.exit_type || 0,
      last_working_date: x.last_working_date || '',
      last_working_date_bs: x.last_working_date_bs || (x.last_working_date ? adToBs(x.last_working_date) : ''),
      notice_date: x.notice_date || '',
      reason: x.reason || '',
      final_settlement: Number(x.final_settlement || 0),
      settlement_paid: !!x.settlement_paid,
      remarks: x.remarks || '',
    });
    setModal(true);
  };

  const setF = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }));

  /**
   * The notice date is stored as AD and has no column of its own for BS, so the
   * picker is driven from the AD twin and this converts back for display.
   */
  const noticeBs = form.notice_date ? adToBs(form.notice_date) : '';

  const submit = async () => {
    if (!form.employee) { toast.error('Select a staff member'); return; }
    if (!form.exit_type) { toast.error('Select an exit type'); return; }
    if (!form.last_working_date) { toast.error('Last working date is required'); return; }
    if (form.notice_date && form.notice_date > form.last_working_date) {
      toast.error('Notice date अन्तिम काम दिनभन्दा पछि हुन सक्दैन');
      return;
    }
    setSaving(true);
    try {
      const payload: any = { ...form };
      // The model has a `last_working_date_bs` column that the form used to
      // leave empty, so the Nepali date a librarian typed was thrown away and
      // every exit record read as a bare Gregorian date.
      payload.last_working_date_bs = form.last_working_date_bs || adToBs(form.last_working_date);
      Object.keys(payload).forEach(k => { if (payload[k] === '' || payload[k] === undefined) delete payload[k]; });
      if (editing) await hrApi.exits.update(editing, payload);
      else await hrApi.exits.create(payload);
      toast.success(editing ? 'Exit record updated 🎉' : 'Exit recorded — the staff member is now inactive 👋'
        , { icon: '📝', duration: 4000 });
      setModal(false);
      load();
    } catch (e: any) {
      const d = e?.response?.data;
      toast.error(d && typeof d === 'object'
        ? Object.entries(d).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join('; ')
        : 'Failed to save exit record');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await hrApi.exits.delete(deleteTarget.id);
      toast.success('Exit record deleted 🗑️');
      setShowDelete(false);
      setDeleteTarget(null);
      load();
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || 'Failed to delete');
    } finally { setDeleting(false); }
  };

  const handleRestore = async () => {
    if (!restoreTarget) return;
    setRestoring(true);
    try {
      const res = await hrApi.exits.restore(restoreTarget.id);
      toast.success(res.data?.detail || `${restoreTarget.employee_name || 'Staff member'} is back in the staff unit ↩️`);
      setShowRestore(false);
      setRestoreTarget(null);
      load();
      // Refresh the local staff list too, so the restored person shows as active.
      hrApi.employees.list({ page_size: 200, ordering: 'first_name' })
        .then(r => setStaff(rowsOf<Employee>(r)))
        .catch(() => {});
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || 'Could not restore this exit');
    } finally {
      setRestoring(false);
    }
  };

  /* ------------------------------ metrics ------------------------------ */

  const total = exits.length;
  const pendingClearance = exits.filter(x => {
    const { done, total: t } = progressOf(x);
    return x.requires_clearance && t > 0 && done < t;
  }).length;
  const unpaid = exits.filter(x => !x.settlement_paid).length;
  const settlementValue = exits
    .filter(x => !x.settlement_paid)
    .reduce((s, x) => s + Number(x.final_settlement || 0), 0);

  /* Exits used to render every row, so a school with a few years of turnover
     would grow an unbounded table. Paged at 10 like the directory. */
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedExits = visible.slice((safePage - 1) * pageSize, safePage * pageSize);
  useEffect(() => { setPage(1); }, [search, filterType, paidFilter]);

  const filterPanel = (
    <Panel className="p-2">
      <div className="flex items-end gap-1.5">
        <div className="flex-1 min-w-[160px]">
          <Field label="🔍 Search" dense hint={loading ? 'Loading…' : `${visible.length} of ${total}`}>
            <SearchableSelect className={cinp} value={search} onChange={setSearch}
              options={[{ value: '', label: 'All exits…' }, ...exits.map(x => ({
                value: x.employee_name || x.employee_code || '', label: `${x.employee_name || '—'} · ${x.exit_type_name || ''}` }))]}
              placeholder="Search staff, type or reason…" />
          </Field>
        </div>
        <div className="w-[140px] shrink-0">
          <Field label="🚪 Type" dense>
            <SearchableSelect className={cinp} value={filterType} onChange={v => setFilterType(Number(v) || 0)}
              options={[{ value: 0, label: 'All' }, ...types.map(t => ({ value: t.id, label: t.name }))]} />
          </Field>
        </div>
        <div className="w-[124px] shrink-0">
          <Field label="💵 Settle" dense>
            <select className={cinp} value={paidFilter} onChange={e => setPaidFilter(e.target.value)}>
              <option value="">All</option>
              <option value="true">✅ Paid</option>
              <option value="false">⏳ Unpaid</option>
            </select>
          </Field>
        </div>
        <button onClick={() => { setSearch(''); setFilterType(0); setPaidFilter(''); }}
          className="mb-[1px] h-[32px] px-2.5 rounded-full bg-white text-slate-500 text-[11px] font-bold border border-slate-200 hover:bg-slate-50 transition-all shrink-0">
          🧹
        </button>
      </div>
    </Panel>
  );

  return (
    <div className="animate-fadeIn space-y-2 max-w-7xl mx-auto">
      {filterPanel}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        <StatCard dense theme={theme} emoji="🚪" label="Total Exits" value={total} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="🧾" label="Clearance Pending" value={pendingClearance} tint="bg-rose-400"
          hint={pendingClearance > 0 ? 'needs department sign-off' : 'all cleared'} />
        <StatCard dense theme={theme} emoji="💸" label="Unpaid Settlements" value={unpaid} tint="bg-orange-400"
          hint={unpaid > 0 ? 'settlement outstanding' : 'nothing pending'} />
        <StatCard dense theme={theme} emoji="💰" label="Outstanding Dues" tint="bg-amber-400"
          value={`Rs. ${settlementValue.toLocaleString()}`}
          hint={settlementValue > 0 ? 'to be settled on exit' : 'no dues recorded'} />
        <StatCard dense theme={theme} emoji="🏛️" label="Departments" value={CLEARANCE_DEPARTMENTS.length} tint="bg-sky-400"
          hint="in the clearance checklist" />
      </div>

      {/* Two tabs, so a compact chip row replaces two full TabCards. The notice
          is a one-line hint rather than a full-width bar. */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <Chips theme={theme}
          items={[
            { key: 'list', label: `📋 Exit Records (${total})` },
            { key: 'clearance', label: `🧹 Clearance Desk${pendingClearance ? ` (${pendingClearance})` : ''}` },
          ]}
          value={view} onChange={k => setView(k as View)} />
        <p className="ml-auto text-[10px] text-slate-400 font-medium truncate">
          🔒 Recording an exit <b>deactivates</b> the staff member — attendance, payroll, leave and documents are all kept.
        </p>
      </div>

      {/* ==================== LIST ==================== */}
      {view === 'list' && (
        <div className="space-y-2">
          <Panel>
            {loading ? <LoadingState theme={theme} label="Loading exit records…" />
              : visible.length === 0 ? (
                <EmptyState theme={theme} emoji="🚪" title={total === 0 ? 'No exits recorded' : 'No matching exits'}
                  hint={total === 0
                    ? 'When someone leaves, record it here to start clearance and settlement.'
                    : 'No exit records match the current filters — try clearing them.'}
                  actionLabel={total === 0 ? 'Record Exit' : 'Clear Filters'}
                  onAction={total === 0 ? openCreate : () => { setSearch(''); setFilterType(0); setPaidFilter(''); }} />
              ) : (
                <div>
                  <div className="px-2.5 py-1.5 border-b border-slate-100 bg-slate-50/60 flex items-center gap-2">
                    <span className="text-sm">📋</span>
                    <span className="text-[13px] font-extrabold text-slate-700 font-heading">Exit Records</span>
                    <span className="text-[10px] text-slate-400 truncate">
                      {visible.length} of {total} record{total === 1 ? '' : 's'}
                    </span>
                    <button onClick={openCreate} title="Record Exit"
                      className="ml-auto px-2.5 py-1.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white text-[11px] font-bold rounded-lg shadow-md shadow-sky-200/50 hover:shadow-lg hover:scale-105 active:scale-95 transition-all">
                      ＋ Record Exit
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Record Exit</caption>
                      <thead className="border-b border-slate-100 bg-slate-50/60">
                        <tr>
                          <Th dense>Staff</Th><Th dense className="hidden sm:table-cell">Exit Type</Th>
                          <Th dense>Last Working</Th><Th dense className="hidden lg:table-cell">Notice</Th>
                          <Th dense className="hidden md:table-cell">Reason</Th>
                          <Th dense align="right">Settlement</Th><Th dense>Clearance</Th>
                          <Th dense align="right">Actions</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedExits.map(x => {
                        const { done, total: t } = progressOf(x);
                        const left = daysUntil(x.last_working_date);
                        return (
                          <Tr key={x.id} theme={theme}>
                            <td className={TD}>
                              <div className="flex items-center gap-2">
                                <span className="w-8 h-8 rounded-2xl bg-gradient-to-br from-amber-100 to-rose-100 flex items-center justify-center text-sm shrink-0">🚪</span>
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-700 truncate max-w-[170px]">{x.employee_name || '—'}</p>
                                  <p className="text-[10px] font-mono text-slate-400">{x.employee_code || '—'}</p>
                                </div>
                              </div>
                            </td>
                            <td className={`${TD} hidden sm:table-cell`}>
                              <Badge tone={x.requires_clearance ? 'amber' : 'slate'}>
                                {x.exit_type_name || '—'}{x.requires_clearance ? ' · clearance' : ''}
                              </Badge>
                            </td>
                            {/* Nepali first: this column is what a Nepali office
                                actually reads, and the Gregorian twin sits under
                                it for the rare cross-check. */}
                            <td className={`${TD} whitespace-nowrap`}>
                              <p className="text-[11px] font-bold text-slate-700">
                                {x.last_working_date_bs || (x.last_working_date ? adToBs(x.last_working_date) : '') || '—'}
                              </p>
                              <p className="font-mono text-[10px] text-slate-400">{x.last_working_date || ''}</p>
                              {x.last_working_date && left !== 0 && (
                                <p className={`text-[9px] font-extrabold ${left < 0 ? 'text-rose-500' : 'text-emerald-600'}`}>
                                  {left < 0 ? `${Math.abs(left)}d ago` : `in ${left}d`}
                                </p>
                              )}
                            </td>
                            <td className={`${TD} text-slate-600 text-[11px] whitespace-nowrap hidden lg:table-cell`}>
                              {x.notice_date ? adToBs(x.notice_date) || x.notice_date : '—'}
                            </td>
                            <td className={`${TD} text-slate-500 truncate max-w-[150px] hidden md:table-cell`}>{x.reason || '—'}</td>
                            <td className={`${TD} text-right`}>
                              <div className="flex flex-col items-end gap-1">
                                <Money value={x.final_settlement} strong={!x.settlement_paid} />
                                {x.settlement_paid
                                  ? <Badge tone="emerald">✅ Paid</Badge>
                                  : <Badge tone="rose">⏳ Unpaid</Badge>}
                              </div>
                            </td>
                            <td className={TD}>
                              {!x.requires_clearance ? <Badge tone="slate">— Not required</Badge> : (
                                <div className="min-w-[110px]">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[10px] font-extrabold text-slate-600">{done} of {t} cleared</span>
                                    {done >= t && <span className="text-[10px]">✅</span>}
                                  </div>
                                  <div className="w-full h-1.5 bg-slate-100 rounded-full mt-1 overflow-hidden">
                                    <div className={`h-1.5 rounded-full transition-all ${done >= t ? 'bg-gradient-to-r from-emerald-500 to-teal-500' : 'bg-gradient-to-r from-amber-500 to-rose-500'}`}
                                      style={{ width: `${t ? (done / t) * 100 : 0}%` }} />
                                  </div>
                                </div>
                              )}
                            </td>
                            <td className={TD}>
                              <RowActions
                                extra={
                                  <>
                                    <button title="Undo this exit and bring the staff member back" onClick={() => { setRestoreTarget(x); setShowRestore(true); }}
                                      className="px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 transition-colors shrink-0">
                                      ↩️ Restore
                                    </button>
                                    {x.requires_clearance && (
                                      <button title="Clearance desk" onClick={() => openClearance(x)}
                                        className="px-3 py-1.5 text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl hover:bg-amber-100 transition-colors shrink-0">
                                        🧹 Clearance
                                      </button>
                                    )}
                                  </>
                                }
                                onEdit={() => openEdit(x)}
                                onDelete={() => { setDeleteTarget(x); setShowDelete(true); }} />
                            </td>
                          </Tr>
                        );
                      })}
                      </tbody>
                    </table>

                    {visible.length > pageSize && (
                      <div className="flex items-center gap-2 px-2.5 py-1.5 border-t border-slate-100 bg-slate-50/60">
                        <span className="text-[10px] text-slate-500 font-semibold">
                          {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, visible.length)} of {visible.length}
                        </span>
                        <div className="ml-auto flex items-center gap-1">
                          <select value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}
                            className={cinp + ' !min-h-[26px] !py-0.5 !text-[11px] !rounded-lg w-auto'}>
                            {[10, 25, 50].map(n => <option key={n} value={n}>{n} / page</option>)}
                          </select>
                          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={safePage <= 1}
                            className="px-2 h-[26px] rounded-lg bg-white border border-slate-200 text-slate-500 text-[11px] font-bold hover:bg-slate-50 disabled:opacity-40 transition-all">←</button>
                          <span className="px-2 h-[26px] flex items-center rounded-lg bg-sky-50 border border-sky-100 text-sky-700 text-[11px] font-extrabold">
                            {safePage} / {totalPages}
                          </span>
                          <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={safePage >= totalPages}
                            className="px-2 h-[26px] rounded-lg bg-white border border-slate-200 text-slate-500 text-[11px] font-bold hover:bg-slate-50 disabled:opacity-40 transition-all">→</button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
          </Panel>
        </div>
      )}

      {/* ==================== CLEARANCE DESK ==================== */}
      {view === 'clearance' && (
        <div className="space-y-2.5">
          {exits.filter(x => x.requires_clearance).length === 0 ? (
            <Panel>
              <EmptyState theme={theme} emoji="🧹" title="Nothing to clear"
                hint="Clearance is created automatically for exit types that require it. Record such an exit first." />
            </Panel>
          ) : (
            <SectionTitle emoji="🧹" title="Clearance Desk"
              sub="Pick an exit, then tick off Library, Finance, Administration and IT" />
          )}

          {view === 'clearance' && exits.filter(x => x.requires_clearance).length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-2">
              <Panel>
                <div className="px-2.5 py-1.5 border-b border-slate-100 bg-gradient-to-r from-amber-50/80 to-orange-50/50">
                  <SectionTitle emoji="🚪" title="Exits Needing Clearance" sub={`${exits.filter(x => x.requires_clearance).length} record(s)`} />
                </div>
                {loading ? <LoadingState theme={theme} label="Loading…" /> : (
                  <div className="p-1.5 space-y-1 max-h-[420px] overflow-y-auto">
                    {exits.filter(x => x.requires_clearance).map(x => {
                      const { done, total: t } = progressOf(x);
                      const on = clearanceExit?.id === x.id;
                      return (
                        <button key={x.id} onClick={() => openClearance(x)}
                          className={`w-full text-left p-2.5 rounded-2xl border transition-all ${
                            on ? 'bg-white border-amber-200 shadow-md' : 'bg-white/60 border-slate-100 hover:border-amber-200 hover:shadow-sm'}`}>
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-slate-700 truncate">{x.employee_name || '—'}</p>
                            {done >= t && <span className="text-xs">✅</span>}
                          </div>
                          <p className="text-[10px] font-mono text-slate-400 mt-0.5">{x.employee_code} · {x.last_working_date || '—'}</p>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full mt-1.5 overflow-hidden">
                            <div className={`h-1.5 rounded-full ${done >= t ? 'bg-gradient-to-r from-emerald-500 to-teal-500' : 'bg-gradient-to-r from-amber-500 to-rose-500'}`}
                              style={{ width: `${t ? (done / t) * 100 : 0}%` }} />
                          </div>
                          <p className="text-[10px] font-bold text-slate-500 mt-1">{done} of {t} cleared</p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </Panel>

              <div className="lg:col-span-3 space-y-2.5">
                {!clearanceExit ? (
                  <Panel>
                    <EmptyState theme={theme} emoji="👈" title="Select an exit"
                      hint="Choose a departure on the left to open its department clearance checklist." />
                  </Panel>
                ) : (
                  <>
                    <Panel className="p-4">
                      <div className="flex items-center gap-3 flex-wrap">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-100 to-rose-100 flex items-center justify-center text-2xl shrink-0">🚪</div>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-extrabold text-slate-800 font-heading truncate">{clearanceExit.employee_name}</h3>
                          <p className="text-[11px] text-slate-400 font-mono">
                            {clearanceExit.employee_code} · {clearanceExit.exit_type_name} · last working {clearanceExit.last_working_date || '—'}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <Badge tone={clearedCount >= CLEARANCE_DEPARTMENTS.length ? 'emerald' : 'amber'}>
                            {clearedCount} of {CLEARANCE_DEPARTMENTS.length} cleared
                          </Badge>
                          <Money value={clearanceExit.final_settlement} strong />
                        </div>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full mt-3 overflow-hidden">
                        <div className={`h-2 rounded-full transition-all duration-500 ${
                          clearedCount >= CLEARANCE_DEPARTMENTS.length
                            ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                            : 'bg-gradient-to-r from-amber-500 to-rose-500'}`}
                          style={{ width: `${(clearedCount / CLEARANCE_DEPARTMENTS.length) * 100}%` }} />
                      </div>
                    </Panel>

                    <Panel>
                      <div className="px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-amber-50/80 to-orange-50/50 flex items-center justify-between gap-3 flex-wrap">
                        <SectionTitle emoji="🏛️" title="Department Clearance"
                          sub="Each department confirms what the staff member must return or settle" />
                        <button onClick={saveClearance} disabled={savingClearance}
                          className="px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-amber-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-50">
                          {savingClearance ? 'Saving…' : '💾 Save Clearance'}
                        </button>
                      </div>
                      <div className="divide-y divide-slate-50">
                        {CLEARANCE_DEPARTMENTS.map(dept => {
                          const row = clearanceRows[dept] || { status: 'Pending', remarks: '' };
                          return (
                            <div key={dept} className="p-3.5 flex flex-col sm:flex-row sm:items-center gap-3 hover:bg-amber-50/30 transition-colors">
                              <div className="flex items-center gap-2 sm:w-[180px] shrink-0">
                                <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-amber-100 to-orange-100 flex items-center justify-center text-base shrink-0">
                                  {DEPT_EMOJI[dept] || '🏢'}
                                </span>
                                <p className="text-sm font-bold text-slate-700">{dept}</p>
                              </div>
                              <div className="sm:w-[190px] shrink-0">
                                <select className={`${inp} py-2`} value={row.status}
                                  onChange={e => setClearanceRows(s => ({ ...s, [dept]: { ...row, status: e.target.value } }))}>
                                  {CLEARANCE_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                                </select>
                              </div>
                              <div className="flex-1 min-w-[180px]">
                                <input className={`${inp} py-2`} value={row.remarks} placeholder="Remarks (optional)"
                                  onChange={e => setClearanceRows(s => ({ ...s, [dept]: { ...row, remarks: e.target.value } }))} />
                              </div>
                              <div className="sm:w-[120px] shrink-0 sm:text-right">
                                {row.status === 'Cleared' && <Badge tone="emerald">✅ Cleared</Badge>}
                                {row.status === 'Not Required' && <Badge tone="slate">➖ Not required</Badge>}
                                {row.status === 'Pending' && <Badge tone="amber">⏳ Pending</Badge>}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </Panel>

                    {clearanceExit.reason && (
                      <Panel className="p-4">
                        <GroupLabel emoji="📝">Exit Reason</GroupLabel>
                        <p className="text-sm text-slate-600 mt-2">{clearanceExit.reason}</p>
                        {clearanceExit.remarks && <p className="text-[11px] text-slate-400 mt-1">📎 {clearanceExit.remarks}</p>}
                      </Panel>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== RECORD / EDIT FORM ==================== */}
      {modal && (() => {
        /* A live read-out of who this is and when they go, so the form answers
           its own questions before anything is saved. */
        const picked = staff.find(s => s.id === form.employee);
        const exitType = types.find(t => t.id === form.exit_type);
        const left = daysUntil(form.last_working_date);
        const dateProblem = !!(form.last_working_date && form.notice_date
          && form.notice_date > form.last_working_date);

        return (
          <ChalkModal wide emoji={editing ? '✏️' : '🚪'}
            title={editing ? 'Edit Exit Record' : 'Record Staff Exit'}
            subtitle="Nepali dates, ek jhan मा — save गर्दा staff member deactivate हुन्छ"
            onClose={() => setModal(false)}
            footer={<ChalkModalFooter saving={saving} onCancel={() => setModal(false)} onSubmit={submit}
              submitLabel={editing ? '💾 Update Exit' : '🚪 Record Exit'} />}>

            <div className="space-y-3">
              <ChalkNotice tone="amber" emoji="⚠️">
                Save गर्दा यो staff member <b>तुरुन्तै inactive</b> हुन्छन्। केही पनि delete हुँदैन —
                attendance, payroll, leave र सबै past record report र audit का लागि बाँकी रहन्छ।
              </ChalkNotice>

              {picked && (
                <div className="flex flex-wrap items-center gap-3 rounded-[1.4rem] border border-dashed border-violet-200 bg-violet-50/40 p-3.5">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/90 bg-gradient-to-br from-violet-100 to-rose-100 text-base font-extrabold text-violet-600 shadow-sm">
                    {(picked.full_name || `${picked.first_name} ${picked.last_name}` || '?')
                      .trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-heading text-sm font-extrabold text-slate-700">
                      {picked.full_name || `${picked.first_name} ${picked.last_name}`}
                    </p>
                    <p className="truncate font-mono text-[10px] text-slate-400">
                      {picked.employee_code}
                      {picked.department_name ? ` · ${picked.department_name}` : ''}
                      {picked.designation_name ? ` · ${picked.designation_name}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    {exitType && (
                      <ChalkPill tone={exitType.requires_clearance ? 'amber' : 'slate'} emoji="🚪">
                        {exitType.name}
                      </ChalkPill>
                    )}
                    {exitType?.requires_clearance && (
                      <ChalkPill tone="rose" emoji="🧹">clearance लाग्छ</ChalkPill>
                    )}
                    {form.last_working_date && (
                      <ChalkPill tone={left < 0 ? 'rose' : left <= 7 ? 'amber' : 'emerald'}
                        emoji={left < 0 ? '⌛' : '📅'}>
                        {left < 0 ? `${Math.abs(left)} दिन अघि नै गए` : left === 0 ? 'आजै अन्तिम दिन' : `${left} दिन बाँकी`}
                      </ChalkPill>
                    )}
                  </div>
                </div>
              )}

              {/* ---------------- who & why ---------------- */}
              <div className="rounded-[1.4rem] border border-dashed border-violet-200 bg-violet-50/30 p-4">
                <GroupLabel emoji="👤">Who &amp; Why</GroupLabel>
                <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Staff Member" required>
                    <SearchableSelect
                      className={`${chalkInpCls} !min-h-[38px] !text-[13px]`}
                      value={form.employee}
                      onChange={v => setF('employee', Number(v) || 0)}
                      options={[{ value: 0, label: '— Select staff —' }, ...staffOptions]} />
                  </Field>
                  <Field label="Exit Type" required
                    hint={exitType?.requires_clearance
                      ? 'यो type मा department clearance चाहिन्छ।'
                      : 'Exit type छान्नुहोस्।'}>
                    <SearchableSelect
                      className={`${chalkInpCls} !min-h-[38px] !text-[13px]`}
                      value={form.exit_type}
                      onChange={v => setF('exit_type', Number(v) || 0)}
                      options={[{ value: 0, label: '— Select exit type —' },
                      ...types.map(t => ({ value: t.id, label: `${t.name}${t.requires_clearance ? ' (clearance चाहिन्छ)' : ''}` }))]} />
                  </Field>
                </div>
                <div className="mt-3">
                  <Field label="Reason" hint="किन छोडे — report र audit मा यही आधार हुन्छ।">
                    <textarea rows={2} className={`${chalkInpCls} resize-none`} value={form.reason}
                      onChange={e => setF('reason', e.target.value)}
                      placeholder="e.g. ६ वर्ष सेवा पछि विदेश जाने निर्णय…" />
                  </Field>
                </div>
              </div>

              {/* ---------------- dates ---------------- */}
              <div className="rounded-[1.4rem] border border-dashed border-sky-200 bg-sky-50/40 p-4">
                <GroupLabel emoji="📅">Dates — Nepali calendar</GroupLabel>
                <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Last Working Date (BS)" required
                    hint={form.last_working_date ? `AD: ${form.last_working_date}` : 'यो दिनबाट staff inactive'}>
                    <NepaliDateField
                      value={form.last_working_date_bs}
                      onChange={bs => {
                        const ad = adToBs(bs) ? bsToAd(bs) : '';
                        setF('last_working_date_bs', bs);
                        setF('last_working_date', ad);
                      }}
                      placeholder="आज (default)" />
                  </Field>
                  <Field label="Notice / Resignation Date (BS)"
                    hint={form.notice_date ? `AD: ${form.notice_date}` : 'खाली भएको भन्दा notice दिइएको छैन (बर्दास्तीमा हुन्छ)।'}>
                    <NepaliDateField
                      value={noticeBs}
                      onChange={bs => { setF('notice_date', bsToAd(bs)); }}
                      maxDate={form.last_working_date_bs || undefined}
                      placeholder="होइन भए खाली छोड्नुहोस्" />
                  </Field>
                </div>
                {dateProblem && (
                  <p className="mt-2.5 rounded-2xl border border-dashed border-rose-300 bg-rose-50/80 px-3 py-2 text-[10px] font-bold text-rose-600">
                    ⚠️ Notice date अन्तिम काम दिनभन्दा पछि छ — सम्भव छैन।
                  </p>
                )}
              </div>

              {/* ---------------- settlement ---------------- */}
              <div className="rounded-[1.4rem] border border-dashed border-amber-200 bg-amber-50/40 p-4">
                <GroupLabel emoji="💰">Final Settlement</GroupLabel>
                <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Final Settlement (Rs.)" hint="छुट्टाको सबै रकम — खाली भए ०">
                    <input type="number" min={0} value={form.final_settlement}
                      onChange={e => setF('final_settlement', Number(e.target.value) || 0)}
                      className={`${chalkInpCls} !min-h-[38px] !text-[13px]`} />
                  </Field>
                  <Field label="Remarks" dense>
                    <input value={form.remarks} onChange={e => setF('remarks', e.target.value)}
                      placeholder="अर्को staff लाई थाहा हुने कुरा…"
                      className={`${chalkInpCls} !min-h-[38px] !text-[13px]`} />
                  </Field>
                </div>
                <div className="mt-3">
                  <ToggleRow checked={form.settlement_paid} onChange={v => setF('settlement_paid', v)}
                    title="💵 Settlement paid" sub="अन्तिम भुक्तानी भइसकेपछि मात्र tick गर्नुहोस्" />
                </div>
              </div>
            </div>
          </ChalkModal>
        );
      })()}

      {/* Restore = undo an accidental exit. Employee goes back to Active and the
          exit record (plus its clearance checklist) is removed. */}
      {showRestore && restoreTarget && (
        <ChalkModal size="sm" emoji="↩️" title="Bring back to staff unit?"
          subtitle={`${restoreTarget.employee_name || 'Staff member'} · ${restoreTarget.exit_type_name || 'Exit'}`}
          onClose={() => { setShowRestore(false); setRestoreTarget(null); }}
          footer={<ChalkModalFooter saving={restoring} submitLabel="↩️ Yes, Restore"
            onCancel={() => { setShowRestore(false); setRestoreTarget(null); }}
            onSubmit={handleRestore} />}>
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              यो exit record हटेर उनीहरूलाई फेरि <b>Active staff</b> बनाइनेछ — teacher unit मा फर्किनेछन्।
            </p>
            <ChalkNotice tone="emerald" emoji="✅">
             Attendance, payroll, leave, documents र सबै past record सुरक्षित रहन्छन्। केवल गल्तीले राखेको exit मात्र हट्छ।
            </ChalkNotice>
            <p className="text-[11px] text-slate-400">
              {restoreTarget.last_working_date
                ? `Exit date: ${restoreTarget.last_working_date_bs || restoreTarget.last_working_date}`
                : 'Exit date not recorded'}
            </p>
          </div>
        </ChalkModal>
      )}

      <DeleteConfirmModal open={showDelete} name={deleteTarget?.employee_name || ''} label="exit record"
        deleting={deleting} onConfirm={handleDelete} onCancel={() => { setShowDelete(false); setDeleteTarget(null); }} />
    </div>
  );
}
