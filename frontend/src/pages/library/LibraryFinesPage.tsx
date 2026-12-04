import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { libraryApi } from '../../api';
import type { LibraryFine, PaginatedResponse } from '../../types';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  SearchInput, Chips, Th, Tr, LoadingState, EmptyState, Badge, Money,
  Field, Modal, ModalFooter,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const STATUS_OPTIONS = [
  { label: 'All Statuses', value: '' },
  { label: 'Pending', value: 'pending' },
  { label: 'Partial', value: 'partial' },
  { label: 'Paid', value: 'paid' },
  { label: 'Waived', value: 'waived' },
];

const PAYMENT_MODES = [
  { label: 'Cash', value: 'cash' },
  { label: 'Online', value: 'online' },
  { label: 'Card', value: 'card' },
  { label: 'Other', value: 'other' },
];

const STATUS_TONES: Record<string, 'amber' | 'sky' | 'emerald' | 'violet' | 'slate'> = {
  pending: 'amber',
  partial: 'sky',
  paid: 'emerald',
  waived: 'violet',
};

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-700 border border-amber-100',
  partial: 'bg-sky-50 text-[#0284C7] border border-sky-100',
  paid: 'bg-emerald-50 text-emerald-700 border border-emerald-100',
  waived: 'bg-purple-50 text-purple-700 border border-purple-100',
};

const fmt = (n: number) => 'Rs. ' + Number(n || 0).toLocaleString('en-IN');

const AVATAR_GRADS = [
  'from-sky-600 to-teal-500', 'from-violet-500 to-indigo-500', 'from-emerald-500 to-teal-500',
  'from-amber-400 to-orange-500', 'from-rose-400 to-sky-500',
];

export default function LibraryFinesPage() {
  const [fines, setFines] = useState<LibraryFine[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 10;

  const [showPayModal, setShowPayModal] = useState<LibraryFine | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('cash');
  const [payRemarks, setPayRemarks] = useState('');
  const [paying, setPaying] = useState(false);

  const [showWaiveModal, setShowWaiveModal] = useState<LibraryFine | null>(null);
  const [waiveAmount, setWaiveAmount] = useState('');
  const [waiveReason, setWaiveReason] = useState('');
  const [waiving, setWaiving] = useState(false);

  const fetchData = useCallback(() => {
    setLoading(true);
    const params: Record<string, any> = { page, page_size: pageSize };
    if (search) params.search = search;
    if (statusFilter) params.status = statusFilter;
    libraryApi.fines.list(params)
      .then(res => { setFines(res.data.results || []); setTotalCount(res.data.count || 0); })
      .catch(() => toast.error('Failed to load fines'))
      .finally(() => setLoading(false));
  }, [page, search, statusFilter]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handlePay = async () => {
    if (!showPayModal || !payAmount) return;
    const amount = parseFloat(payAmount);
    if (isNaN(amount) || amount <= 0) { toast.error('Enter a valid amount'); return; }
    if (amount > showPayModal.remaining_amount) { toast.error('Amount exceeds remaining balance'); return; }
    setPaying(true);
    try {
      await libraryApi.payFine(showPayModal.id, { amount, payment_mode: payMode, remarks: payRemarks });
      toast.success('Payment recorded');
      setShowPayModal(null);
      setPayAmount(''); setPayRemarks('');
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to record payment');
    } finally { setPaying(false); }
  };

  const handleWaive = async () => {
    if (!showWaiveModal || !waiveReason) { toast.error('Waive reason is required'); return; }
    const amount = waiveAmount ? parseFloat(waiveAmount) : showWaiveModal.remaining_amount;
    if (isNaN(amount) || amount <= 0) { toast.error('Enter a valid amount'); return; }
    setWaiving(true);
    try {
      await libraryApi.waiveFine(showWaiveModal.id, { amount, reason: waiveReason });
      toast.success('Fine waived');
      setShowWaiveModal(null);
      setWaiveAmount(''); setWaiveReason('');
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to waive fine');
    } finally { setWaiving(false); }
  };

  const totalPending = fines.filter(f => f.status === 'pending' || f.status === 'partial').reduce((s, f) => s + (f.remaining_amount || 0), 0);
  const totalCollected = fines.reduce((s, f) => s + (f.paid_amount || 0), 0);
  const totalWaived = fines.reduce((s, f) => s + (f.waived_amount || 0), 0);
  const avgFine = fines.length > 0 ? fines.reduce((s, f) => s + (f.original_amount || 0), 0) / fines.length : 0;

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="💰" title="Fine Management"
        subtitle="Collect, waive and track every little library fine 💙"
        decor={['💸', '✨', '💫']}
        badge={{ emoji: '🧾', value: loading ? '—' : totalCount, label: 'Fines' }} />

      {/* ==================== STATS ==================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="⏳" label="Total Pending" value={fmt(totalPending)} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="💰" label="Total Collected" value={fmt(totalCollected)} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="🎁" label="Total Waived" value={fmt(totalWaived)} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="📊" label="Average Fine" value={fmt(avgFine)} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="📖" label="Total Fines" value={loading ? '—' : totalCount} tint="bg-indigo-400" />
      </div>

      {/* ==================== FILTERS ==================== */}
      <Panel className="p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[220px] pb-0.5">
            <SearchInput value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Search by fine ID, member name…" />
          </div>
          <Chips theme={theme} value={statusFilter} onChange={k => { setStatusFilter(k); setPage(1); }}
            items={STATUS_OPTIONS.map(o => ({ key: o.value, label: o.value ? `🎀 ${o.label}` : '🌈 All' }))} />
          <button onClick={() => { setSearch(''); setStatusFilter(''); setPage(1); }}
            className="px-3.5 py-2 rounded-full bg-white text-slate-500 text-xs font-bold border border-slate-100 hover:bg-slate-50 hover:text-slate-700 transition-all">
            🧹 Clear
          </button>
        </div>
      </Panel>

      {/* ==================== FINE LIST ==================== */}
      <div className="space-y-2.5">
        <SectionTitle emoji="🧾" title="Fine Records"
          sub={`Showing ${fines.length} of ${totalCount} fines`} />

        <Panel>
          {loading ? (
            <LoadingState theme={theme} label="Loading fines…" />
          ) : fines.length === 0 ? (
            search.trim() || statusFilter ? (
              <EmptyState theme={theme} emoji="🔍" title="No matching fines"
                hint="No fines match the current filters — try a different search or status."
                actionLabel="🧹 Clear Filters"
                onAction={() => { setSearch(''); setStatusFilter(''); setPage(1); }} />
            ) : (
              <EmptyState theme={theme} emoji="🎉" title="No fines found"
                hint="Nothing to collect right now — every reader is on good behaviour!" />
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Fine Management</caption>
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th className="w-12">S.N.</Th>
                    <Th>Fine ID</Th>
                    <Th>Member</Th>
                    <Th className="hidden xl:table-cell">Book/Issue</Th>
                    <Th align="right">Original</Th>
                    <Th align="right">Paid</Th>
                    <Th className="hidden lg:table-cell" align="right">Waived</Th>
                    <Th align="right">Remaining</Th>
                    <Th>Status</Th>
                    <Th align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {fines.map((f, idx) => (
                    <Tr key={f.id} theme={theme}>
                      <td className="px-3 py-2.5 text-xs text-slate-400">{(page - 1) * pageSize + idx + 1}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-sky-600 font-bold">{f.fine_id}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-8 h-8 rounded-2xl bg-gradient-to-br ${AVATAR_GRADS[idx % AVATAR_GRADS.length]} flex items-center justify-center text-white text-[10px] font-bold shadow-md ring-2 ring-white flex-shrink-0`}>
                            {(f.member_name || '?').charAt(0).toUpperCase()}
                          </div>
                          <span className="font-bold text-slate-700 truncate">{f.member_name || '—'}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">{f.issue_id_display || `Issue #${f.issue}`}</td>
                      <td className="px-3 py-2.5 text-right"><Money value={f.original_amount} tone="slate" /></td>
                      <td className="px-3 py-2.5 text-right"><Money value={f.paid_amount} tone="emerald" /></td>
                      <td className="px-3 py-2.5 text-right hidden lg:table-cell"><Money value={f.waived_amount} tone="amber" /></td>
                      <td className="px-3 py-2.5 text-right"><Money value={f.remaining_amount} tone="rose" strong /></td>
                      <td className="px-3 py-2.5"><Badge tone={STATUS_TONES[f.status] || 'slate'}>{f.status}</Badge></td>
                      <td className="px-3 py-2.5">
                        {(f.status === 'pending' || f.status === 'partial') ? (
                          <div className="flex items-center gap-1.5 justify-end">
                            <button onClick={() => { setShowPayModal(f); setPayAmount(String(f.remaining_amount)); setPayMode('cash'); setPayRemarks(''); }}
                              className="px-3 py-1.5 text-xs font-bold text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors">
                              Pay
                            </button>
                            <button onClick={() => { setShowWaiveModal(f); setWaiveAmount(''); setWaiveReason(''); }}
                              className="px-3 py-1.5 text-xs font-bold text-violet-600 hover:bg-violet-50 rounded-xl transition-colors">
                              Waive
                            </button>
                          </div>
                        ) : <span className="text-xs text-slate-300">—</span>}
                      </td>
                    </Tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        {/* ==================== PAGINATION ==================== */}
        {totalCount > pageSize && (
          <Panel className="px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                📖 Showing <span className="font-bold text-slate-700">{(page - 1) * pageSize + 1}</span>
                {' - '}
                <span className="font-bold text-slate-700">{Math.min(page * pageSize, totalCount)}</span>
                {' of '}
                <span className="font-bold text-slate-700">{totalCount}</span> fines
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage(p => p - 1)}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                >
                  ← Prev
                </button>
                <button
                  disabled={page >= Math.ceil(totalCount / pageSize)}
                  onClick={() => setPage(p => p + 1)}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                >
                  Next →
                </button>
              </div>
            </div>
          </Panel>
        )}
      </div>

      {/* ==================== PAY FINE MODAL ==================== */}
      {showPayModal && (
        <Modal theme={theme} emoji="💰" title="Collect Fine Payment"
          subtitle="Record how the fine was settled"
          onClose={() => setShowPayModal(null)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowPayModal(null)} onSubmit={handlePay} saving={paying}
            submitLabel="✅ Record Payment" />}>
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-sky-50 to-indigo-50 border border-sky-100 space-y-2">
              <div className="flex justify-between text-sm gap-3">
                <span className="text-slate-500 shrink-0">Fine ID</span>
                <span className="font-bold text-sky-700 font-mono">{showPayModal.fine_id}</span>
              </div>
              <div className="flex justify-between text-sm gap-3">
                <span className="text-slate-500 shrink-0">Member</span>
                <span className="font-bold text-slate-800 text-right truncate">{showPayModal.member_name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Remaining</span>
                <Money value={showPayModal.remaining_amount} tone="rose" strong />
              </div>
            </div>
            <Field label="Payment Amount" required>
              <input type="number" min={0} step={0.01} value={payAmount} onChange={e => setPayAmount(e.target.value)} className={inp} />
            </Field>
            <Field label="Payment Mode">
              <select value={payMode} onChange={e => setPayMode(e.target.value)} className={inp}>
                {PAYMENT_MODES.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </Field>
            <Field label="Remarks">
              <input type="text" value={payRemarks} onChange={e => setPayRemarks(e.target.value)} placeholder="Optional remarks" className={inp} />
            </Field>
          </div>
        </Modal>
      )}

      {/* ==================== WAIVE FINE MODAL ==================== */}
      {showWaiveModal && (
        <Modal theme={theme} emoji="🎁" title="Waive Fine"
          subtitle="Let it go with a kind reason"
          onClose={() => setShowWaiveModal(null)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowWaiveModal(null)} onSubmit={handleWaive} saving={waiving}
            submitLabel="✅ Waive Fine" />}>
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-violet-50 to-indigo-50 border border-violet-100 space-y-2">
              <div className="flex justify-between text-sm gap-3">
                <span className="text-slate-500 shrink-0">Fine ID</span>
                <span className="font-bold text-violet-700 font-mono">{showWaiveModal.fine_id}</span>
              </div>
              <div className="flex justify-between text-sm gap-3">
                <span className="text-slate-500 shrink-0">Member</span>
                <span className="font-bold text-slate-800 text-right truncate">{showWaiveModal.member_name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Remaining</span>
                <Money value={showWaiveModal.remaining_amount} tone="rose" strong />
              </div>
            </div>
            <Field label="Waive Amount" hint="Leave blank to waive the full remaining balance">
              <input type="number" min={0} step={0.01} value={waiveAmount} onChange={e => setWaiveAmount(e.target.value)}
                placeholder={String(showWaiveModal.remaining_amount)} className={inp} />
            </Field>
            <Field label="Reason" required>
              <textarea value={waiveReason} onChange={e => setWaiveReason(e.target.value)} rows={3}
                placeholder="Explain why this fine is being waived" className={`${inp} resize-none`} />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
