import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { hrApi, payrollApi } from '../api';
import type { SalaryAdvance, TeacherLedger } from '../types';
import NepaliDateField from './NepaliDateField';
import { adToBs, bsToAd, bsYearOptions, getBsYearMonth, getTodayAd } from '../utils/nepaliDate';
import { Field } from './CuteUI';
import {
  ChalkEmpty, ChalkLoading, ChalkModal, ChalkModalFooter, ChalkNotice, ChalkPill,
  ChalkStat, ChalkTable, chalkBtn, chalkBtnAmber, chalkBtnDanger, chalkBtnSolid,
  chalkInp as inp, chalkRow, chalkTd, chalkTh,
} from './ChalkUI';

const MONTHS = [
  { value: 1, label: 'Baisakh' }, { value: 2, label: 'Jestha' }, { value: 3, label: 'Ashad' },
  { value: 4, label: 'Shrawan' }, { value: 5, label: 'Bhadra' }, { value: 6, label: 'Ashwin' },
  { value: 7, label: 'Kartik' }, { value: 8, label: 'Mangsir' }, { value: 9, label: 'Poush' },
  { value: 10, label: 'Magh' }, { value: 11, label: 'Falgun' }, { value: 12, label: 'Chaitra' },
];
const monthBs = (m: number) => MONTHS.find(x => x.value === Number(m))?.label || String(m);

const MODE_LABEL: Record<string, string> = {
  cash: '💵 Cash', cheque: '📄 Cheque', bank_transfer: '🏦 Bank',
  mobile_wallet: '📱 Wallet', other: '🧾 Other',
};

const npr = (v: unknown) => `Rs. ${Math.round(Number(v || 0)).toLocaleString()}`;

interface Props {
  employeeId: number | null;
  onClose: () => void;
  onChanged: () => void;
}

/**
 * One staff member's salary ledger — the screen behind "View Bill".
 *
 * The grid on the pay page answers "who is owed". This answers the question a
 * teacher actually asks: which month was this, how much was it, and has it been
 * paid. Every month on record, the batch that settled it, and any advance given
 * against a future month.
 *
 * It is painted with the same chalk kit as the page it opens from, and it uses
 * that kit's button set rather than a set written inline — a dialog with three
 * differently-sized buttons in it reads as three unrelated controls.
 */
export default function TeacherLedgerModal({ employeeId, onClose, onChanged }: Props) {
  const [data, setData] = useState<TeacherLedger | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<'months' | 'advances'>('months');
  const [advOpen, setAdvOpen] = useState(false);

  const load = useCallback(async (id: number) => {
    setLoading(true);
    try {
      const r = await payrollApi.ledger(id);
      setData(r.data);
      setFailed(false);
    } catch {
      setData(null);
      setFailed(true);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (employeeId) { setTab('months'); load(employeeId); }
  }, [employeeId, load]);

  if (!employeeId) return null;

  const owed = Number(data?.total_unpaid || 0);
  const stats = data ? [
    { emoji: '📅', label: 'Months', value: String(data.rows.length), tint: 'bg-sky-400',
      hint: data.rows.length ? `avg ${npr(data.total_gross / data.rows.length)}` : undefined },
    { emoji: '💼', label: 'Gross total', value: npr(data.total_gross), tint: 'bg-indigo-400', hint: 'before deductions' },
    { emoji: '➖', label: 'Deducted', value: npr(data.total_deductions), tint: 'bg-rose-400', hint: 'PF, SSF, CIT…' },
    { emoji: '💰', label: 'Net paid', value: npr(data.total_paid), tint: 'bg-emerald-400', hint: 'in the bank' },
    { emoji: '⏳', label: 'Still owed', value: npr(data.total_unpaid), tint: owed > 0 ? 'bg-amber-400' : 'bg-teal-400',
      hint: owed > 0 ? 'not released yet' : 'all settled' },
  ] : [];

  return (
    <ChalkModal
      size="xl" emoji="📒" title={data ? data.employee.name : 'Salary ledger'}
      subtitle={data ? [data.employee.employee_code, data.employee.designation, data.employee.department]
        .filter(Boolean).join(' · ') : ''}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center gap-2">
          {data && (
            /* The bill's own answer, in the footer rather than only at the top -
               a teacher signing this reads the bottom of the page first. */
            <div className={`mr-auto flex items-center gap-2 rounded-full border border-dashed px-3.5 py-1.5 ${
              owed > 0 ? 'border-amber-300 bg-amber-50/80' : 'border-emerald-300 bg-emerald-50/80'}`}>
              <span className="text-[11px] font-extrabold text-slate-500">Net paid</span>
              <span className="font-mono text-sm font-extrabold text-emerald-600">{npr(data.total_paid)}</span>
              <span className="text-[11px] text-slate-300">|</span>
              <span className="text-[11px] font-extrabold text-slate-500">Owed</span>
              <span className={`font-mono text-sm font-extrabold ${owed > 0 ? 'text-amber-600' : 'text-slate-400'}`}>
                {npr(data.total_unpaid)}
              </span>
            </div>
          )}
          <button onClick={onClose} className={chalkBtn}>✕ Close</button>
          {tab === 'advances' && data && (
            <button onClick={() => setAdvOpen(true)} className={chalkBtnAmber}>💵 Give advance</button>
          )}
        </div>
      }
    >
      {loading && !data ? <ChalkLoading label="Loading ledger…" sub="हरेक महिनाको हिसाब" />
        : failed ? (
          <ChalkNotice tone="rose" emoji="📭">
            यो staff member को ledger load गर्न सकिएन। Page refresh गरेर पुनः प्रयास गर्नुहोस्।
          </ChalkNotice>
        ) : !data ? null : (
          <>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {stats.map(s => (
                <ChalkStat key={s.label} dense emoji={s.emoji} label={s.label} value={s.value}
                  tint={s.tint} hint={s.hint} />
              ))}
            </div>

            {/* The same dashed chip the page behind uses, so the dialog reads as
                part of that family rather than a different app in a frame. */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {([
                { k: 'months' as const, label: '📅 Salary months', count: data.rows.length },
                { k: 'advances' as const, label: '💵 Advances', count: data.advances.length },
              ]).map(t => (
                <button key={t.k} onClick={() => setTab(t.k)}
                  className={`inline-flex items-center gap-1.5 rounded-full border border-dashed px-3.5 py-1.5 text-[11px] font-extrabold transition-all duration-200 ${
                    tab === t.k
                      ? 'border-violet-300 bg-violet-300 text-white shadow-[0_10px_18px_-12px_rgba(139,92,246,0.95)]'
                      : 'border-violet-200 bg-white/80 text-slate-500 hover:-translate-y-0.5 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700 active:translate-y-0 active:scale-95'}`}>
                  {t.label}
                  <span className={`rounded-full px-1.5 text-[10px] ${tab === t.k ? 'bg-white/25' : 'bg-violet-50 text-violet-600'}`}>
                    {t.count}
                  </span>
                </button>
              ))}
            </div>

            {tab === 'months' && (
              <div className="mt-3">
                {data.rows.length === 0 ? (
                  <ChalkEmpty emoji="📭" title="No salary months yet"
                    hint="यो staff member को अहिलेसम्म कुनै payslip generate भएको छैन।" />
                ) : (
                  <ChalkTable className="max-h-[44vh] overflow-y-auto">
                    <table className="cute-table w-full table-fixed text-sm"><caption className="cute-caption">📋 Teacher Ledger Modal</caption>
                      {/* Proportional columns rather than auto-even: the month cell
                          is a two-line stack (chip + payslip no) while the money
                          cells are single lines, so an even split starves the
                          month and pads the amounts. The colgroup has to sit
                          *inside* the table - ChalkTable renders a wrapping div,
                          so anything outside <table class="cute-table"> is dropped by the parser. */}
                      <colgroup>
                        <col style={{ width: '17%' }} />
                        <col style={{ width: '13%' }} />
                        <col style={{ width: '13%' }} />
                        <col style={{ width: '14%' }} />
                        <col style={{ width: '12%' }} />
                        <col style={{ width: '15%' }} />
                        <col style={{ width: '16%' }} />
                      </colgroup>
                      <thead className="sticky top-0 z-10 bg-[#f3f0fe]">
                        <tr>
                          <th className={`${chalkTh} py-3`}>Month (BS)</th>
                          <th className={`${chalkTh} py-3 text-right`}>Gross</th>
                          <th className={`${chalkTh} py-3 text-right`}>Deducted</th>
                          <th className={`${chalkTh} py-3 text-right`}>Net Paid</th>
                          <th className={`${chalkTh} py-3`}>Status</th>
                          <th className={`${chalkTh} py-3`}>Paid On (BS)</th>
                          <th className={`${chalkTh} py-3`}>Reference</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.rows.map(r => {
                          const sty = STATUS_STYLE[r.status] || STATUS_STYLE.Draft;
                          return (
                            <tr key={r.payslip_id} className={chalkRow}>
                              <td className={`${chalkTd} px-2.5`}>
                                <MonthChip month={r.month} year={r.year} />
                                <div className="mt-0.5 truncate font-mono text-[9px] text-slate-400">{r.payslip_no}</div>
                              </td>
                              <td className={`${chalkTd} whitespace-nowrap px-2.5 text-right font-mono text-[11px] text-slate-600`}>{npr(r.gross)}</td>
                              <td className={`${chalkTd} whitespace-nowrap px-2.5 text-right font-mono text-[11px] text-rose-500`}>−{npr(r.deductions)}</td>
                              <td className={`${chalkTd} whitespace-nowrap px-2.5 text-right`}>
                                <span className="rounded-lg border border-dashed border-emerald-200 bg-emerald-50/80 px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-emerald-700">
                                  {npr(r.net)}
                                </span>
                              </td>
                              <td className={`${chalkTd} px-2.5`}>
                                <ChalkPill tone={sty.tone} emoji={sty.emoji}>{r.status}</ChalkPill>
                              </td>
                              <td className={`${chalkTd} whitespace-nowrap px-2.5 font-mono text-[10px] text-slate-500`}>
                                {r.status === 'Paid' && r.payment_date_bs
                                  ? r.payment_date_bs
                                  : <span className="text-slate-300">—</span>}
                              </td>
                              <td className={`${chalkTd} px-2.5 text-[10px] text-slate-500`}>
                                {r.batch_no
                                  ? <span className="inline-block max-w-full truncate rounded-md border border-dashed border-violet-200 bg-violet-50/70 px-1.5 py-0.5 font-mono text-violet-700">{r.batch_no}</span>
                                  : <span className="text-slate-300">—</span>}
                                {r.payment_mode && r.status === 'Paid' && (
                                  <div className="mt-0.5 truncate">{MODE_LABEL[r.payment_mode] || r.payment_mode}</div>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </ChalkTable>
                )}
              </div>
            )}

            {tab === 'advances' && (
              <AdvanceList
                advances={data.advances}
                onAdd={() => setAdvOpen(true)}
                onChanged={() => { if (employeeId) load(employeeId); onChanged(); }}
              />
            )}
          </>
        )}

      {advOpen && data && (
        <AdvanceForm
          employee={data.employee}
          onClose={() => setAdvOpen(false)}
          onSaved={() => { setAdvOpen(false); load(employeeId); onChanged(); }}
        />
      )}
    </ChalkModal>
  );
}

/* ------------------------------------------------------------------ */

/** Status as a dashed pastel pill, the same chip the page uses everywhere else. */
const STATUS_STYLE: Record<string, { emoji: string; tone: string }> = {
  Paid: { emoji: '💰', tone: 'emerald' },
  Settled: { emoji: '💰', tone: 'emerald' },
  Generated: { emoji: '📄', tone: 'sky' },
  Draft: { emoji: '📝', tone: 'amber' },
  Pending: { emoji: '⏳', tone: 'amber' },
  Cancelled: { emoji: '🚫', tone: 'slate' },
};

/** A BS month as a soft chip, so the column reads as a list of months. */
const MonthChip = ({ month, year }: { month: number; year: number }) => (
  <span className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-sky-200 bg-sky-50/70 px-2 py-0.5 text-[10px] font-extrabold text-sky-700">
    {monthBs(month)} <span className="font-normal text-sky-400">{year}</span>
  </span>
);

function AdvanceList({ advances, onAdd, onChanged }: {
  advances: TeacherLedger['advances']; onAdd: () => void; onChanged: () => void;
}) {
  const drop = async (a: { id: number; amount: number; month: number; year: number }) => {
    if (!confirm(`${monthBs(a.month)} ${a.year} को विरुद्ध राखिएको ${npr(a.amount)} advance रद्द गर्ने?`)) return;
    try {
      await payrollApi.salaryAdvances.remove(a.id);
      toast.success('Advance cancelled');
      onChanged();
    } catch { toast.error('Could not cancel that advance'); }
  };

  if (!advances.length) {
    return (
      <div className="mt-3">
        <ChalkEmpty emoji="💸" title="कुनै advance छैन"
          hint="salary month आउनुभन्दा पहिले पैसा दिइएको advance यहाँ देखिन्छ।"
          actionLabel="Record an advance" onAction={onAdd} />
      </div>
    );
  }

  return (
    <div className="mt-3">
      <ChalkTable className="max-h-[44vh] overflow-y-auto">
        <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Teacher Ledger Modal</caption>
          <thead className="sticky top-0 z-10 bg-[#f3f0fe]">
            <tr>
              <th className={chalkTh}>Settles against</th>
              <th className={`${chalkTh} text-right`}>Amount</th>
              <th className={chalkTh}>Given</th>
              <th className={chalkTh}>Status</th>
              <th className={`${chalkTh} text-right`} />
            </tr>
          </thead>
          <tbody>
            {advances.map(a => {
              const sty = STATUS_STYLE[a.status] || STATUS_STYLE.Pending;
              return (
                <tr key={a.id} className={chalkRow}>
                  <td className={chalkTd}>
                    <MonthChip month={a.month} year={a.year} />
                    <div className="mt-0.5 text-[10px] text-slate-400">salary month</div>
                    {a.remarks && <div className="mt-0.5 max-w-[180px] truncate text-[10px] italic text-slate-400">{a.remarks}</div>}
                  </td>
                  <td className={`${chalkTd} text-right`}>
                    <span className="rounded-lg border border-dashed border-amber-200 bg-amber-50/80 px-2 py-0.5 font-mono text-[11px] font-extrabold text-amber-700">
                      {npr(a.amount)}
                    </span>
                  </td>
                  <td className={`${chalkTd} text-[10px] text-slate-500`}>
                    {a.paid_date_bs || a.paid_date}
                    {a.paid_date_bs && <div className="font-mono text-slate-400">{a.paid_date}</div>}
                  </td>
                  <td className={chalkTd}>
                    <ChalkPill tone={sty.tone} emoji={sty.emoji}>{a.status}</ChalkPill>
                    {a.settled_batch_no && (
                      <div className="mt-0.5 font-mono text-[9px] text-slate-400">{a.settled_batch_no}</div>
                    )}
                  </td>
                  <td className={`${chalkTd} text-right`}>
                    {a.status === 'Pending' && (
                      <button onClick={() => drop(a)} className={chalkBtnDanger}>🚫 Cancel</button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ChalkTable>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function AdvanceForm({ employee, onClose, onSaved }: {
  employee: TeacherLedger['employee']; onClose: () => void; onSaved: () => void;
}) {
  /* The period an advance settles against is a BS month, not a Gregorian one.
     Seeding it from `new Date()` put October 2026 in a dropdown where every
     other payroll screen says Ashwin 2083, so an advance recorded from here
     settled against a month the run would never look at. */
  const bsNow = getBsYearMonth();
  const [staff, setStaff] = useState<{ value: number; label: string }[]>([]);
  const today = getTodayAd();
  const [form, setForm] = useState({
    employee: employee.id,
    amount: 0,
    adjustment_month: bsNow.month,
    adjustment_year: bsNow.year,
    paid_date: today,
    paid_date_bs: adToBs(today),
    payment_mode: 'cash',
    transaction_id: '',
    remarks: '',
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    hrApi.employees.list({ page_size: 500, is_active: true })
      .then(r => setStaff((r.data.results || [])
        .map(e => ({ value: e.id, label: `${e.full_name} (${e.employee_code})` }))))
      .catch(() => { });
  }, []);

  const save = async () => {
    if (!form.employee) return toast.error('Staff member छान्नुहोस्');
    if (!form.amount || form.amount <= 0) return toast.error('रकम शून्यभन्दा बढी हुनुपर्छ');
    if (!form.paid_date) return toast.error('दिइएको मिति आवश्यक छ');
    setBusy(true);
    try {
      await payrollApi.salaryAdvances.create({
        ...form,
        ...(form.transaction_id.trim() ? { transaction_id: form.transaction_id.trim() } : {}),
        ...(form.remarks.trim() ? { remarks: form.remarks.trim() } : {}),
      });
      toast.success('Advance recorded 💵');
      onSaved();
    } catch (err: any) {
      const d = err?.response?.data;
      toast.error(d?.adjustment_month?.[0] || d?.adjustment_year?.[0] || d?.detail || 'Could not record the advance');
    } finally { setBusy(false); }
  };

  return (
    <ChalkModal emoji="💵" title="Give salary advance"
      subtitle="जुन salary month को लागि हो, त्यसअघि दिइएको पैसा"
      onClose={onClose}
      footer={<ChalkModalFooter saving={busy} onCancel={onClose} onSubmit={save} submitLabel="💵 Record advance" />}>
      <div className="space-y-3">
        <ChalkNotice tone="sky" emoji="ℹ️">
          Advance दिँदा {monthBs(form.adjustment_month)} {form.adjustment_year} को salary
          <b> paid भएको मानिन्छ छैन</b> — त्यो month actually release भएपछि मात्र ledger ले दुवै जोड्छ।
        </ChalkNotice>

        <div className="rounded-[1.4rem] border border-dashed border-violet-200 bg-violet-50/40 p-4">
          <div className="space-y-3">
            <Field label="Staff member" required>
              <select className={inp} value={form.employee}
                onChange={e => setForm({ ...form, employee: Number(e.target.value) })}>
                <option value={0}>Select…</option>
                {staff.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </Field>

            <Field label="Amount (Rs.)" required>
              <input type="number" className={inp} value={form.amount || ''}
                onChange={e => setForm({ ...form, amount: Number(e.target.value) })}
                placeholder="e.g. 20000" />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Settles against month (BS)" required hint="यो advance कुन salary month को लागि हो">
                <select className={inp} value={form.adjustment_month}
                  onChange={e => setForm({ ...form, adjustment_month: Number(e.target.value) })}>
                  {MONTHS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              </Field>
              <Field label="Year (BS)" required>
                <select className={inp} value={form.adjustment_year}
                  onChange={e => setForm({ ...form, adjustment_year: Number(e.target.value) })}>
                  {bsYearOptions().map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </Field>
            </div>
          </div>
        </div>

        <div className="rounded-[1.4rem] border border-dashed border-sky-200 bg-sky-50/40 p-4">
          <div className="space-y-3">
            {/* The picker's value is BS; `paid_date` is a Gregorian DateField, so
                both travel together. Feeding one into the other wrote a Nepali
                string into a date column. */}
            <Field label="Given on (BS)" required hint={form.paid_date ? `AD: ${form.paid_date}` : undefined}>
              <NepaliDateField value={form.paid_date_bs}
                onChange={bs => setForm({ ...form, paid_date_bs: bs, paid_date: bs ? bsToAd(bs) : '' })} />
            </Field>

            <Field label="Payment mode">
              <select className={inp} value={form.payment_mode}
                onChange={e => setForm({ ...form, payment_mode: e.target.value })}>
                {Object.entries(MODE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>

            <Field label="Reference" hint="Optional">
              <input className={inp} value={form.transaction_id}
                onChange={e => setForm({ ...form, transaction_id: e.target.value })}
                placeholder="e.g. Cash voucher 118" />
            </Field>

            <Field label="Remarks">
              <textarea className={`${inp} min-h-[60px] resize-none`} value={form.remarks}
                onChange={e => setForm({ ...form, remarks: e.target.value })}
                placeholder="e.g. Festival loan, to recover from Kartik salary" />
            </Field>
          </div>
        </div>
      </div>
    </ChalkModal>
  );
}
