import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { payrollApi, schoolSetup } from '../api';
import type { PaymentBatch, PaymentBatchDetail, PaymentMode, SchoolProfile } from '../types';
import { printPayslips } from '../utils/printPayslip';
import {
  THEMES, Theme, PageHeader, StatCard, Panel, SectionTitle, SearchInput, Chips,
  LoadingState, EmptyState, Money, StatusPill, Badge, Th, Tr,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;

const MONTHS = [
  { value: 1, label: 'Baisakh' }, { value: 2, label: 'Jestha' }, { value: 3, label: 'Ashad' },
  { value: 4, label: 'Shrawan' }, { value: 5, label: 'Bhadra' }, { value: 6, label: 'Ashwin' },
  { value: 7, label: 'Kartik' }, { value: 8, label: 'Mangsir' }, { value: 9, label: 'Poush' },
  { value: 10, label: 'Magh' }, { value: 11, label: 'Falgun' }, { value: 12, label: 'Chaitra' },
];
const monthLabel = (m: number) => MONTHS.find(x => x.value === Number(m))?.label || String(m);

const MODE_LABEL: Record<string, string> = {
  cash: '💵 Cash', cheque: '📄 Cheque', bank_transfer: '🏦 Bank',
  mobile_wallet: '📱 Wallet', other: '🧾 Other',
};

const npr = (v: unknown) => `Rs. ${Math.round(Number(v || 0)).toLocaleString()}`;

const AVATAR_GRADS = [
  'from-sky-600 to-teal-500', 'from-violet-500 to-indigo-500', 'from-emerald-500 to-teal-500',
  'from-amber-400 to-orange-500', 'from-rose-400 to-sky-500', 'from-cyan-500 to-sky-500',
];

/** "Rabindranath Tagore" -> "RT", "Plato" -> "P". */
const initialsOf = (name?: string) => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
};

/**
 * Salary payment batch report.
 *
 * A batch is the accountant's single action, but the audit question is always
 * "who actually got paid, for which month". So this lists the runs and drills
 * into the individual teacher-months inside each one, rather than showing a
 * lone total that nobody can trace back.
 */
export default function SalaryBatchesPage() {
  const navigate = useNavigate();
  const [batches, setBatches] = useState<PaymentBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modeFilter, setModeFilter] = useState('');
  const [open, setOpen] = useState<PaymentBatchDetail | null>(null);
  const [openBusy, setOpenBusy] = useState(false);
  const [printBusy, setPrintBusy] = useState(false);
  // Letterhead for the printed slips, fetched on the first reprint and kept
  // for the rest of the session.
  const schoolRef = useRef<SchoolProfile | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await payrollApi.paymentBatches.list({ page_size: 200 });
      setBatches(r.data.results || []);
    } catch {
      toast.error('Could not load payment batches');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return batches.filter(b => {
      if (modeFilter && b.payment_mode !== modeFilter) return false;
      if (!q) return true;
      return (
        b.batch_no.toLowerCase().includes(q) ||
        (b.transaction_id || '').toLowerCase().includes(q) ||
        (b.months || '').toLowerCase().includes(q) ||
        (b.created_by_name || '').toLowerCase().includes(q) ||
        // The name of anybody the batch paid, so "who got Ram's salary" and
        // "who got this month" are both findable from one box.
        (b.employees || []).some(e =>
          e.name.toLowerCase().includes(q) || e.code.toLowerCase().includes(q))
      );
    });
  }, [batches, search, modeFilter]);

  const totals = useMemo(() => ({
    amount: batches.reduce((s, b) => s + Number(b.total_amount || 0), 0),
    staff: batches.reduce((s, b) => s + (b.employee_count || 0), 0),
    items: batches.reduce((s, b) => s + (b.item_count || 0), 0),
  }), [batches]);

  const modes = useMemo(() => {
    const used = new Map<string, number>();
    batches.forEach(b => used.set(b.payment_mode, (used.get(b.payment_mode) || 0) + 1));
    return [...used.entries()];
  }, [batches]);

  const openBatch = async (b: PaymentBatch) => {
    setOpenBusy(true);
    try {
      const r = await payrollApi.paymentBatches.lines(b.id);
      setOpen(r.data);
    } catch {
      toast.error('Could not open that batch');
    } finally { setOpenBusy(false); }
  };

  /**
   * Print the real payslips for a run.
   *
   * This used to build a three column listing - period, slip number, amount -
   * which showed that money had moved but handed nobody anything they could
   * take home. It now pulls the batch's full breakdown and prints one proper
   * payslip per month, which also makes this page the manual route to the slips
   * when the pay page's automatic print was blocked by the browser.
   */
  const printBatch = async (b: PaymentBatch) => {
    // The modal's print button hands this the detail payload from `lines`, not a
    // row from the list, so a missing id has to be caught here rather than
    // becoming a request to /payment-batches/undefined/slips/.
    if (!b?.id) return toast.error('That batch has no id — reopen the batch and try again.');
    setPrintBusy(true);
    // Opened on the click, before the await: a popup requested after the fetch
    // has finished is no longer part of a user gesture, so the blocker takes it.
    const win = window.open('', '_blank', 'width=950,height=850');
    let filled = false;
    try {
      const [slipsRes, schoolRes] = await Promise.allSettled([
        payrollApi.paymentBatches.slips(b.id),
        schoolRef.current
          ? Promise.resolve({ data: schoolRef.current })
          : schoolSetup.getProfile(),
      ]);

      const school = schoolRes.status === 'fulfilled' ? schoolRes.value.data : null;
      if (school) schoolRef.current = school;

      if (slipsRes.status === 'rejected') {
        const r = slipsRes.reason;
        const detail = r?.response?.data?.detail || r?.message || `HTTP ${r?.response?.status ?? '?'}`;
        toast.error(`Could not load the payslips for this run (${detail})`);
        return;
      }
      const printed = printPayslips(slipsRes.value.data, school ? {
        name: school.name,
        address: school.address,
        phone: school.phone,
        email: school.email,
        logo: (school as any).logo,
        accountant_signature: (school as any).accountant_signature,
        accountant_name: (school as any).accountant_name,
      } : null, win);
      filled = printed;
      if (!printed) toast.error('Allow popups to print the payslips');
    } catch (e: any) {
      toast.error(`Could not build the print view (${e?.message || 'unknown error'})`);
    } finally {
      // Do not leave a blank tab behind when nothing was ever written to it.
      if (!filled && win && !win.closed) win.close();
      setPrintBusy(false);
    }
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="🧾" title="Salary Payment Batches"
        subtitle="Every salary release as one record — and exactly who it paid 💙"
        badge={{ emoji: '💸', value: loading ? '—' : batches.length, label: 'Batches' }} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="💸" label="Total Disbursed" value={loading ? '—' : npr(totals.amount)} tint="bg-emerald-400" hint="all batches" />
        <StatCard dense theme={theme} emoji="🧾" label="Batches" value={loading ? '—' : batches.length} tint="bg-sky-400" hint="on record" />
        <StatCard dense theme={theme} emoji="👨‍🏫" label="Staff Paid" value={loading ? '—' : totals.staff} tint="bg-violet-400" hint="across all runs" />
        <StatCard dense theme={theme} emoji="📆" label="Salary Months" value={loading ? '—' : totals.items} tint="bg-amber-400" hint="teacher-months" />
      </div>

      {/* One row, never wraps — narrow screens scroll instead of stacking. */}
      <Panel className="px-3 py-2.5">
        <div className="flex items-center gap-2 flex-nowrap overflow-x-auto">
          <div className="flex-1 min-w-[210px] max-w-sm shrink">
            <SearchInput value={search} onChange={setSearch} placeholder="Batch no, ref, month or staff name…" />
          </div>
          <div className="shrink-0">
            <Chips theme={theme} value={modeFilter} onChange={setModeFilter}
              items={[{ key: '', label: '🌈 All modes' },
                ...modes.map(([m, c]) => ({ key: m, label: MODE_LABEL[m] || m, count: c }))]} />
          </div>
          <button onClick={() => { setSearch(''); setModeFilter(''); }}
            className="shrink-0 px-3.5 py-2 rounded-2xl bg-slate-100 text-slate-600 text-sm font-bold hover:bg-slate-200 transition-colors">
            🧹 Clear
          </button>
        </div>
      </Panel>

      <div className="animate-fadeIn space-y-3">
        <SectionTitle emoji="📋" title="Payment runs"
          sub={`${rows.length} of ${batches.length} batches · newest first`}
          right={
            <button onClick={() => navigate('/payroll/pay')}
              className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-sky-600 text-white text-sm font-bold shadow-lg shadow-emerald-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all">
              💸 Pay Salary
            </button>
          } />

        <Panel className="p-3 sm:p-4">
          {loading ? (
            <LoadingState theme={theme} label="Loading batches…" />
          ) : rows.length === 0 ? (
            <EmptyState theme={theme} emoji="🧾"
              title={batches.length ? 'No batches match those filters' : 'No salary has been paid yet'}
              hint={batches.length
                ? 'Try a different batch number, staff name or payment mode.'
                : 'Pay a salary run and it will show up here as a permanent record.'}
              actionLabel={batches.length ? '🧹 Clear Filters' : '💸 Pay Salary'}
              onAction={() => batches.length
                ? (setSearch(''), setModeFilter(''))
                : navigate('/payroll/pay')} />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-3">
              {rows.map((b, idx) => (
                <BatchCard key={b.id} batch={b}
                  style={{ animationDelay: `${Math.min(idx, 11) * 45}ms`, animationFillMode: 'both' }}
                  busy={printBusy || openBusy}
                  onOpen={() => openBatch(b)}
                  onPrint={() => printBatch(b)} />
              ))}
            </div>
          )}
        </Panel>
      </div>

      {open && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setOpen(null)}>
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={e => e.stopPropagation()}>
            <div className="px-6 py-5 bg-gradient-to-r from-emerald-500 to-sky-600 text-white shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-extrabold font-heading">{open.batch_no}</h3>
                  <p className="text-xs text-white/80 mt-0.5">
                    {open.payment_date} ({open.payment_date_bs} BS) · {MODE_LABEL[open.payment_mode] || open.payment_mode}
                    {open.transaction_id ? ` · ref ${open.transaction_id}` : ''}
                  </p>
                </div>
                <button onClick={() => setOpen(null)} className="text-white/70 hover:text-white text-xl leading-none">×</button>
              </div>
              <div className="flex flex-wrap gap-4 mt-3 text-xs">
                <span>👨‍🏫 <b>{open.employee_count}</b> staff</span>
                <span>📆 <b>{open.item_count}</b> months</span>
                <span>💸 <b>{npr(open.total_amount)}</b></span>
                {open.created_by_name && <span>👤 {open.created_by_name}</span>}
              </div>
              {open.remarks && <p className="text-[11px] text-white/80 mt-2 italic">"{open.remarks}"</p>}
            </div>

            <div className="flex-1 overflow-y-auto">
              {/* Who this batch paid, up front - the header figure says how
                  many, this says which. */}
              <div className="px-5 pt-4">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                  Paid to · {open.employee_count} {open.employee_count === 1 ? 'person' : 'people'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[...new Set(open.rows.map(r => r.employee_name))].map((name, i) => (
                    <span key={name} className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 border border-sky-200 pl-1 pr-2.5 py-1">
                      <span className={`w-5 h-5 rounded-full bg-gradient-to-br ${AVATAR_GRADS[i % AVATAR_GRADS.length]} text-white text-[9px] font-extrabold flex items-center justify-center`}>
                        {initialsOf(name)}
                      </span>
                      <span className="text-[11px] font-bold text-sky-700">{name}</span>
                    </span>
                  ))}
                </div>
              </div>

              <table className="cute-table w-full text-sm mt-3"><caption className="cute-caption">📋 Salary Payment Batches</caption>
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200">
                  <tr>
                    <Th>Staff</Th><Th>Slip No</Th><Th>Period</Th><Th align="right">Amount</Th>
                  </tr>
                </thead>
                <tbody>
                  {open.rows.map((r, i) => (
                    <Tr key={r.id} theme={theme}>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className={`w-7 h-7 shrink-0 rounded-xl bg-gradient-to-br ${AVATAR_GRADS[i % AVATAR_GRADS.length]} text-white text-[10px] font-extrabold flex items-center justify-center shadow-sm`}>
                            {initialsOf(r.employee_name)}
                          </span>
                          <div className="min-w-0">
                            <span className="font-bold text-slate-700 text-xs block truncate">{r.employee_name}</span>
                            <div className="text-[10px] text-slate-400">{r.employee_code}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">{r.payslip_no}</span>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">{monthLabel(r.month)} {r.year}</td>
                      <td className="px-4 py-2.5 text-right"><Money value={r.amount} tone="emerald" strong /></td>
                    </Tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/60 flex items-center gap-2 flex-wrap shrink-0">
              <span className="text-sm text-slate-500">
                Total <b className="text-emerald-600">{npr(open.rows.reduce((s, r) => s + Number(r.amount || 0), 0))}</b>
                <span className="text-xs text-slate-400"> · {open.employee_count} staff · {open.item_count} months</span>
              </span>
              <button onClick={() => printBatch({ ...open } as PaymentBatch)} disabled={printBusy}
                className="ml-auto px-4 py-2 rounded-full bg-violet-600 hover:bg-violet-700 text-white text-xs font-extrabold transition-all disabled:opacity-50">
                {printBusy ? 'Building…' : '🖨️ Print all payslips'}
              </button>
              <button onClick={() => setOpen(null)}
                className="px-4 py-2 rounded-full bg-white border border-slate-200 text-slate-500 text-xs font-extrabold hover:bg-slate-50 transition-all">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------
   BatchCard — one salary release.

   The names are the point. A batch that only says "5 staff, Rs 213,400"
   cannot be checked against a bank statement, so every person it paid is
   listed on the card itself with what they were paid and for which months.
-------------------------------------------------------------------*/

const PREVIEW_NAMES = 5;

function BatchCard({ batch: b, style, busy, onOpen, onPrint }: {
  batch: PaymentBatch; style?: CSSProperties; busy: boolean;
  onOpen: () => void; onPrint: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const people = b.employees || [];
  /* The rows below are the batch's actual contents; `employee_count` is a
     snapshot cached when the batch was written. Trusting the snapshot beside
     the rows produced "PAID TO 2 OF 1" the moment anything touched a batch
     afterwards, so the rows win. The snapshot is only used to fill in for a
     batch whose rows came back empty. */
  const count = people.length || Number(b.employee_count || 0);
  const lone = people.length === 1;
  const shown = lone || expanded ? people : people.slice(0, PREVIEW_NAMES);
  const hidden = count - shown.length;

  return (
    <article style={style}
      className="group animate-fadeIn relative flex flex-col overflow-hidden rounded-2xl bg-white/85 backdrop-blur-md border border-white shadow-[0_6px_20px_-8px_rgba(56,189,248,0.35)] hover:-translate-y-1 hover:shadow-[0_20px_42px_-14px_rgba(56,189,248,0.5)] transition-all duration-300">

      <div className="flex items-start justify-between gap-3 p-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-[11px] px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 font-bold">{b.batch_no}</span>
            <StatusPill active={b.status !== 'Cancelled'} />
          </div>
          <p className="mt-1.5 text-xs font-semibold text-slate-600">
            📅 {b.payment_date_bs || b.payment_date} <span className="text-slate-300">|</span> {b.payment_date}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">
            {MODE_LABEL[b.payment_mode] || b.payment_mode}
            {b.transaction_id ? ` · ref ${b.transaction_id}` : ''}
            {b.created_by_name ? ` · by ${b.created_by_name}` : ''}
          </p>
        </div>
        <div className="text-right shrink-0">
          <Money value={b.total_amount} tone="emerald" strong />
          <p className="text-[10px] text-slate-400 mt-0.5 whitespace-nowrap">
            {count} staff · {b.item_count} month{b.item_count === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {b.months && (
        <div className="px-3.5">
          <Badge tone="sky">📆 {b.months}</Badge>
        </div>
      )}

      {/* ---- who got paid ---- */}
      <div className="flex-1 px-3.5 pt-3">
        <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
          {people.length === 0
            ? `Paid to ${count} (rows unavailable)`
            : lone ? 'Paid to one teacher' : `Paid to ${count} teachers`}
        </p>

        {people.length === 0 ? (
          <p className="text-[11px] italic text-slate-300 py-2">
            This batch says {count} staff but carries no rows, so the names cannot be listed.
            Open Details, or re-run the payment if the batch should still be paying someone.
          </p>
        ) : lone ? (
          /* One teacher is a different shape of fact from twenty. A list header,
             a single row and a "show more" button for zero extra people is all
             furniture, so this says it in one line instead. */
          <div className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-50 to-indigo-50 border border-sky-100 px-2.5 py-2">
            <span className={`h-8 w-8 shrink-0 rounded-xl bg-gradient-to-br ${AVATAR_GRADS[0]} text-white text-[11px] font-extrabold flex items-center justify-center shadow-sm`}>
              {initialsOf(people[0].name)}
            </span>
            <div className="min-w-0 flex-1">
              <span className="block text-[12px] font-extrabold text-slate-700 truncate">{people[0].name}</span>
              <span className="block text-[9px] text-slate-400 truncate">
                {people[0].code} · {people[0].months.map(monthLabel).join(', ') || 'no month'}
              </span>
            </div>
            <Money value={people[0].amount} tone="emerald" strong />
          </div>
        ) : (
          <>
            <ul className="space-y-1">
              {shown.map((e, i) => (
                <li key={e.id} className="flex items-center gap-2 rounded-xl px-1.5 py-1 hover:bg-sky-50/70 transition-colors">
                  <span className={`w-6 h-6 shrink-0 rounded-lg bg-gradient-to-br ${AVATAR_GRADS[i % AVATAR_GRADS.length]} text-white text-[9px] font-extrabold flex items-center justify-center shadow-sm`}>
                    {initialsOf(e.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-bold text-slate-700 truncate">{e.name}</span>
                    <span className="block text-[9px] text-slate-400 truncate">
                      {e.code} · {e.months.map(monthLabel).join(', ') || 'no month'}
                    </span>
                  </span>
                  <Money value={e.amount} tone="slate" strong />
                </li>
              ))}
            </ul>
            {hidden > 0 && (
              <button onClick={() => setExpanded(true)}
                className="mt-1 text-[11px] font-extrabold text-sky-600 hover:text-sky-700 hover:underline">
                + {hidden} more {hidden === 1 ? 'teacher' : 'teachers'}
              </button>
            )}
            {expanded && hidden > 0 && (
              <button onClick={() => setExpanded(false)}
                className="mt-1 text-[11px] font-extrabold text-slate-400 hover:text-slate-600">
                Show less
              </button>
            )}
          </>
        )}
      </div>

      {b.remarks && (
        <p className="px-3.5 pt-2 text-[10px] italic text-slate-400 line-clamp-2">"{b.remarks}"</p>
      )}

      <div className="mt-3 flex items-center gap-2 border-t border-slate-100 bg-slate-50/50 px-3 py-2">
        <button onClick={onOpen}
          className="flex-1 px-3 py-2 rounded-2xl bg-white border border-sky-200 text-sky-700 text-xs font-bold hover:bg-sky-50 hover:scale-[1.02] active:scale-95 transition-all">
          Details
        </button>
        <button onClick={onPrint} disabled={busy}
          className="flex-1 px-3 py-2 rounded-2xl bg-gradient-to-r from-violet-500 to-sky-600 text-white text-xs font-bold shadow-md shadow-violet-200/50 hover:shadow-lg hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50">
          🖨️ Payslips
        </button>
      </div>
    </article>
  );
}
