import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { payrollApi } from '../api';
import type { PayslipPreview, PayslipPreviewRow } from '../types';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  Th, Tr, Badge, LoadingState, EmptyState, NoticeBar, SearchInput, Field, Modal, ModalFooter,
} from '../components/CuteUI';
import { getCurrentBsDateObject, BS_MONTHS_NE, toNpDigits, getBsYearMonth, bsYearOptions } from '../utils/nepaliDate';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const MONTHS = [
  { value: 1, label: 'January', bs: 'पौष–माघ' },
  { value: 2, label: 'February', bs: 'माघ–फागुन' },
  { value: 3, label: 'March', bs: 'फागुन–चैत्र' },
  { value: 4, label: 'April', bs: 'चैत्र–बैशाख' },
  { value: 5, label: 'May', bs: 'बैशाख–जेठ' },
  { value: 6, label: 'June', bs: 'जेठ–असार' },
  { value: 7, label: 'July', bs: 'असार–श्रावण' },
  { value: 8, label: 'August', bs: 'श्रावण–भाद्र' },
  { value: 9, label: 'September', bs: 'भाद्र–आश्विन' },
  { value: 10, label: 'October', bs: 'आश्विन–कार्तिक' },
  { value: 11, label: 'November', bs: 'कार्तिक–मंसिर' },
  { value: 12, label: 'December', bs: 'मंसिर–पौष' },
];

const npr = (v: unknown) => `Rs. ${Math.round(Number(v || 0)).toLocaleString()}`;

const YEARS = bsYearOptions();

export default function PaySalaryPage() {
  const navigate = useNavigate();
  // Salary periods follow the BS calendar, so today is the current BS month
  // rather than the gregorian one - otherwise the page opens on a period the
  // school is not actually in.
  const { month: bsMonth, year: bsYear } = getBsYearMonth();
  const [year, setYear] = useState(bsYear);
  const [month, setMonth] = useState(bsMonth);
  const [paidMonths, setPaidMonths] = useState<number[]>([]);
  const [preview, setPreview] = useState<PayslipPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [onlyCategory, setOnlyCategory] = useState<'all' | 'Teaching' | 'Non-Teaching'>('all');
  const [confirm, setConfirm] = useState<null | 'draft' | 'paid'>(null);
  const [result, setResult] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await payrollApi.preview(year, month);
      setPreview(r.data);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not load the payroll preview');
      setPreview(null);
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => { load(); }, [load]);

  // Months already settled for everyone are closed — don't offer them again.
  useEffect(() => {
    let live = true;
    payrollApi.paidMonths(year)
      .then(r => {
        if (!live) return;
        const paid = r.data.paid_months || [];
        setPaidMonths(paid);
        if (paid.includes(month)) {
          const next = MONTHS.find(m => !paid.includes(m.value));
          if (next) setMonth(next.value);
        }
      })
      .catch(() => { if (live) setPaidMonths([]); });
    return () => { live = false; };
  }, [year, month]);

  const rows = useMemo(() => {
    const all = preview?.rows || [];
    const q = search.trim().toLowerCase();
    return all.filter(r => {
      if (onlyCategory !== 'all' && r.category !== onlyCategory) return false;
      if (!q) return true;
      return `${r.name} ${r.employee_code} ${r.staff_type} ${r.department}`.toLowerCase().includes(q);
    });
  }, [preview, search, onlyCategory]);

  const totals = useMemo(() => {
    const src = preview?.rows || [];
    const pick = (pred: (r: PayslipPreviewRow) => boolean) => src.filter(pred);
    return {
      teaching: pick(r => r.category === 'Teaching'),
      nonTeaching: pick(r => r.category !== 'Teaching'),
    };
  }, [preview]);

  const sumNet = (list: PayslipPreviewRow[]) => list.reduce((a, r) => a + Number(r.net || 0), 0);
  const pending = (preview?.rows || []).filter(r => !r.already_generated);
  const unpaidGenerated = (preview?.rows || []).filter(
    r => r.already_generated && (r.payslip_status || '') !== 'Paid');

  const runPayroll = async (markPaid: boolean) => {
    if (paidMonths.includes(month)) {
      toast.error('Salary for this month is already fully paid.');
      return;
    }
    setBusy(true);
    try {
      // A category filter is a real scope, not just a display option: send the
      // matching ids so a Teaching-only run never pays support staff too.
      const ids = onlyCategory === 'all'
        ? undefined
        : (preview?.rows || [])
            .filter(r => r.category === onlyCategory)
            .map(r => r.employee_id);
      if (ids && ids.length === 0) {
        toast.error(`No ${onlyCategory} staff to pay for this month.`);
        setBusy(false);
        return;
      }
      const r = await payrollApi.generate(year, month, markPaid, ids);
      setResult(r.data);
      setConfirm(null);
      if (r.data.created_count === 0) {
        toast.success('Everyone already has a payslip for this month — nothing to do.');
      } else {
        toast.success(
          `${r.data.created_count} payslip(s) ${markPaid ? 'paid 💸' : 'generated 🧾'} — ${npr(r.data.total_net)}`);
      }
      await load();
    } catch (err: any) {
      const d = err?.response?.data;
      toast.error(d?.month?.[0] || d?.year?.[0] || d?.detail || 'The payroll run did not go through');
    } finally {
      setBusy(false);
    }
  };

  const bs = getCurrentBsDateObject();

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader theme={theme} dense emoji="💸" title="Pay Staff Salary"
        subtitle="Pick a month, check the bill, and pay everyone in one go"
        decor={['🧾', '💰', '✨']}
        badge={{ emoji: '👨‍🏫', value: loading ? '—' : preview?.staff_count ?? 0, label: 'Staff' }} />

      {/* ---- period picker ---- */}
      <Panel className="p-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
          <Field label="📅 Month" dense>
            <select className={inp} value={month} onChange={e => setMonth(Number(e.target.value))}>
              {MONTHS.map(m => (
                <option key={m.value} value={m.value} disabled={paidMonths.includes(m.value)}>
                  {m.label} ({m.bs}){paidMonths.includes(m.value) ? ' — ✅ paid' : ''}
                </option>
              ))}
            </select>
          </Field>
          <Field label="🗓️ Year" dense>
            <select className={inp} value={year} onChange={e => setYear(Number(e.target.value))}>
              {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </Field>
          <div className="flex gap-1.5">
            <button onClick={load}
              className="flex-1 h-[38px] rounded-xl bg-white border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 transition-colors">
              🔄 Refresh
            </button>
            <button onClick={() => { if (!paidMonths.includes(bs.month + 1)) setMonth(bs.month + 1); }}
              disabled={paidMonths.includes(bs.month + 1)}
              title={paidMonths.includes(bs.month + 1) ? 'Current month already paid' : 'Jump to the current Nepali month'}
              className="flex-1 h-[38px] rounded-xl bg-white border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50 transition-colors">
              📍 Today
            </button>
          </div>
        </div>
        <p className="text-[10px] text-slate-400 font-medium mt-1.5">
          🇳🇵 आज {toNpDigits(bs.day)} {BS_MONTHS_NE[bs.month]} {toNpDigits(bs.year)} — nepali months straddle two
          gregorian months, so double-check the period before you pay.
        </p>
      </Panel>

      {loading ? (
        <Panel><LoadingState theme={theme} label="Working out the bill…" /></Panel>
      ) : !preview ? (
        <Panel><EmptyState theme={theme} emoji="😕" title="Could not load payroll" hint="Try refreshing." /></Panel>
      ) : (
        <>
          {/* ---- bills ---- */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            <StatCard dense theme={theme} emoji="👨‍🏫" label="Staff on Payroll" value={preview.staff_count} tint="bg-sky-400" />
            <StatCard dense theme={theme} emoji="🍎" label="Teaching (net/mo)" value={npr(sumNet(totals.teaching))} tint="bg-emerald-400"
              hint={`${totals.teaching.length} staff`} />
            <StatCard dense theme={theme} emoji="🧰" label="Non-Teaching (net/mo)" value={npr(sumNet(totals.nonTeaching))} tint="bg-amber-400"
              hint={`${totals.nonTeaching.length} staff`} />
            <StatCard dense theme={theme} emoji="💰" label="Total Net" value={npr(preview.total_net)} tint="bg-violet-400"
              hint={`gross ${npr(preview.total_gross)}`} />
            <StatCard dense theme={theme} emoji="🧾" label="To Generate" value={preview.to_generate} tint="bg-rose-400"
              hint={`${preview.already_generated} done`} />
          </div>

          {preview.missing_structure.length > 0 && (
            <NoticeBar tone="amber" emoji="⚠️">
              <b>{preview.missing_structure.length}</b> staff member(s) have no active salary structure, so they
              are left out of this run:{' '}
              {preview.missing_structure.slice(0, 4).map((m, i) => (
                <span key={m.employee_id}>{i > 0 && ', '}<b>{m.name}</b></span>
              ))}
              {preview.missing_structure.length > 4 && ` +${preview.missing_structure.length - 4} more`}
              {' — '}
              {/* Straight to the tab that fixes it. A plain /payroll link landed
                  on Payslips, which is the default tab and does nothing here. */}
              <Link to="/payroll?tab=structures" className="underline font-bold">set their structure</Link>
            </NoticeBar>
          )}

          {(() => {
            /* Two things the run screen used to hide. A month the engine will
               refuse because the net would go negative is not the same as a
               month already paid, and a deduction sitting in someone's approval
               queue will change this figure the day it is signed. Both are
               visible here so the number on screen is understood before anyone
               clicks Generate. */
            const blocked = (preview.rows || []).filter(r => r.blocked_months?.length);
            const held = (preview.rows || []).filter(r => r.pending_deductions?.length);
            if (!blocked.length && !held.length) return null;
            return (
              <>
                {blocked.length > 0 && (
                  <NoticeBar tone="rose" emoji="⛔">
                    <b>{blocked.length}</b> staff member(s) have a month where the deductions exceed
                    their salary, so those months will be skipped rather than paid negative:{' '}
                    {blocked.slice(0, 4).map((r, i) => (
                      <span key={r.employee_id}>
                        {i > 0 && ', '}<b>{r.name}</b>
                        {' '}({MONTHS[(r.blocked_months[0].month - 1)]?.label || '?'})
                      </span>
                    ))}
                    {blocked.length > 4 && ` +${blocked.length - 4} more`}
                    {' — '}
                    <Link to="/payroll" className="underline font-bold">review their deductions</Link>
                  </NoticeBar>
                )}
                {held.length > 0 && (
                  <NoticeBar tone="amber" emoji="⏳">
                    <b>{held.length}</b> staff member(s) have deductions waiting for approval. These
                    are <b>not</b> in the totals above; approving them will change the figures:{' '}
                    {held.slice(0, 4).map((r, i) => (
                      <span key={r.employee_id}>
                        {i > 0 && ', '}
                        {r.name} ({r.pending_deductions.map(p => p.label).join(', ')})
                      </span>
                    ))}
                    {held.length > 4 && ` +${held.length - 4} more`}
                    {' — '}
                    <Link to="/payroll" className="underline font-bold">approve them</Link>
                  </NoticeBar>
                )}
              </>
            );
          })()}

          {preview.to_generate === 0 && (
            <NoticeBar tone="emerald" emoji="✅">
              Everyone on the payroll already has a payslip for {MONTHS[month - 1]?.label} {year}.{' '}
              {unpaidGenerated.length > 0
                ? `${unpaidGenerated.length} of them are still not marked Paid.`
                : 'All are marked Paid.'}
            </NoticeBar>
          )}

          {/* ---- run controls ---- */}
          <Panel className="p-3">
            <div className="flex flex-wrap items-center gap-2 justify-between">
              <div>
                <p className="text-[13px] font-bold text-slate-700 font-heading">
                  Run payroll for {MONTHS[month - 1]?.label} {year}
                </p>
                <p className="text-[11px] text-slate-500">
                  {preview.to_generate} payslip(s) to create · {npr(pending.reduce((a, r) => a + Number(r.net || 0), 0))} net
                </p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setConfirm('draft')} disabled={busy || preview.to_generate === 0}
                  className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 disabled:opacity-40 transition-all">
                  🧾 Generate Only
                </button>
                <button onClick={() => setConfirm('paid')} disabled={busy || preview.to_generate === 0}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-sky-600 text-white text-xs font-bold shadow-lg shadow-violet-200/50 hover:shadow-xl disabled:opacity-40 transition-all">
                  💸 Generate &amp; Pay
                </button>
              </div>
            </div>
            <p className="text-[10px] text-slate-400 mt-1.5">
              🔁 Safe to re-run — anyone who already has a payslip for this month is skipped, so you
              cannot double-pay by accident.
            </p>
          </Panel>

          {/* ---- staff table ---- */}
          <Panel>
            <SectionTitle emoji="👨‍🏫" title={`Staff — ${MONTHS[month - 1]?.label} ${year}`}
              sub={`${rows.length} shown · ${npr(preview.total_net)} total net`}
              right={
                <div className="flex gap-1.5">
                  <SearchInput value={search} onChange={setSearch} placeholder="Name, code, role…" />
                  <select value={onlyCategory} onChange={e => setOnlyCategory(e.target.value as any)}
                    className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px] font-bold text-slate-600">
                    <option value="all">All</option>
                    <option value="Teaching">🍎 Teaching</option>
                    <option value="Non-Teaching">🧰 Non-Teaching</option>
                  </select>
                </div>
              } />
            <div className="overflow-x-auto">
              <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Pay Staff Salary</caption>
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th dense>S.N.</Th>
                    <Th dense>Code</Th>
                    <Th dense>Staff</Th>
                    <Th dense>Role</Th>
                    <Th dense>Department</Th>
                    <Th dense align="right">Gross</Th>
                    <Th dense align="right">Deductions</Th>
                    <Th dense align="right">Net Pay</Th>
                    <Th dense>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <Tr key={r.employee_id} theme={theme}>
                      <td className="px-2.5 py-2 text-slate-400">{i + 1}</td>
                      <td className="px-2.5 py-2 font-mono text-[10px] text-slate-500">{r.employee_code}</td>
                      <td className="px-2.5 py-2 font-semibold text-slate-700 whitespace-nowrap">{r.name}</td>
                      <td className="px-2.5 py-2">
                        <Badge tone={r.category === 'Teaching' ? 'violet' : 'slate'}>
                          {r.category === 'Teaching' ? '🍎' : '🧰'} {r.staff_type || '—'}
                        </Badge>
                      </td>
                      <td className="px-2.5 py-2 text-slate-500">{r.department || '—'}</td>
                      <td className="px-2.5 py-2 text-right font-semibold">{npr(r.gross)}</td>
                      <td className="px-2.5 py-2 text-right text-rose-500">{npr(r.deductions)}</td>
                      <td className="px-2.5 py-2 text-right font-extrabold text-emerald-600">{npr(r.net)}</td>
                      <td className="px-2.5 py-2">
                        {!r.already_generated
                          ? <Badge tone="slate">Pending</Badge>
                          : r.payslip_status === 'Paid'
                            ? <Badge tone="emerald">Paid</Badge>
                            : <Badge tone="amber">{r.payslip_status}</Badge>}
                      </td>
                    </Tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-100 bg-slate-50/60 font-extrabold">
                    <td className="px-2.5 py-2.5" colSpan={5}>Total ({rows.length} staff)</td>
                    <td className="px-2.5 py-2.5 text-right">{npr(rows.reduce((a, r) => a + Number(r.gross || 0), 0))}</td>
                    <td className="px-2.5 py-2.5 text-right text-rose-500">{npr(rows.reduce((a, r) => a + Number(r.deductions || 0), 0))}</td>
                    <td className="px-2.5 py-2.5 text-right text-emerald-600">{npr(sumNet(rows))}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          </Panel>

          {result && (
            <Panel className="p-3">
              <SectionTitle emoji="🎉" title="Payroll run finished"
                sub={`${MONTHS[result.month - 1]?.label} ${result.year}`} />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
                <StatCard dense theme={theme} emoji="✅" label="Created" value={result.created_count} tint="bg-emerald-400" />
                <StatCard dense theme={theme} emoji="💰" label="Net Paid" value={npr(result.total_net)} tint="bg-violet-400" />
                <StatCard dense theme={theme} emoji="⏭️" label="Skipped (already had)" value={result.skipped?.length || 0} tint="bg-slate-400" />
                <StatCard dense theme={theme} emoji="⚠️" label="No Structure" value={result.no_structure?.length || 0} tint="bg-amber-400" />
              </div>
              {result.no_structure?.length > 0 && (
                <p className="text-[11px] text-amber-600 font-semibold mt-2">
                  ⚠️ Skipped (no salary structure): {result.no_structure.map((n: any) => n.name).join(', ')}
                </p>
              )}
              <div className="flex gap-2 mt-2.5">
                <button onClick={() => navigate('/payroll')}
                  className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50 transition-all">
                  🧾 View all payslips
                </button>
                <button onClick={() => navigate('/accounting')}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 text-white text-xs font-bold shadow-lg shadow-sky-200/50 transition-all">
                  📒 Record in accounts
                </button>
              </div>
            </Panel>
          )}
        </>
      )}

      {/* ---- confirm ---- */}
      {confirm && preview && (
        <Modal theme={theme} size="md" emoji={confirm === 'paid' ? '💸' : '🧾'}
          title={confirm === 'paid' ? 'Pay everyone now?' : 'Generate payslips without paying?'}
          subtitle={`${MONTHS[month - 1]?.label} ${year} · ${preview.to_generate} staff`}
          onClose={() => setConfirm(null)}
          footer={
            <ModalFooter theme={theme} onCancel={() => setConfirm(null)} onSubmit={() => runPayroll(confirm === 'paid')}
              saving={busy} submitLabel={confirm === 'paid' ? 'Yes, pay now' : 'Generate payslips'} />
          }>
          <div className="space-y-3 text-sm text-slate-600">
            <div className="rounded-2xl bg-gradient-to-br from-violet-50 to-sky-50 border border-violet-100 p-3">
              <div className="flex justify-between py-0.5">
                <span className="text-[11px] text-slate-500 font-semibold">🍎 Teaching ({totals.teaching.length})</span>
                <span className="text-[11px] font-bold text-slate-700">{npr(sumNet(totals.teaching))}</span>
              </div>
              <div className="flex justify-between py-0.5">
                <span className="text-[11px] text-slate-500 font-semibold">🧰 Non-Teaching ({totals.nonTeaching.length})</span>
                <span className="text-[11px] font-bold text-slate-700">{npr(sumNet(totals.nonTeaching))}</span>
              </div>
              <div className="flex justify-between pt-1.5 mt-1.5 border-t border-violet-200">
                <span className="text-[12px] text-violet-700 font-extrabold">Total net to disburse</span>
                <span className="text-[13px] font-extrabold text-violet-700">
                  {npr(pending.reduce((a, r) => a + Number(r.net || 0), 0))}
                </span>
              </div>
            </div>
            {confirm === 'paid' ? (
              <NoticeBar tone="amber" emoji="🏦">
                This marks all {preview.to_generate} payslip(s) as <b>Paid</b> and stamps today's date.
                The money still has to leave the bank — record the transfer in Accounting afterwards.
              </NoticeBar>
            ) : (
              <NoticeBar tone="sky" emoji="🧾">
                Payslips are created as <b>Generated</b>. You can review them and mark them Paid later
                from the Payroll page.
              </NoticeBar>
            )}
            {preview.missing_structure.length > 0 && (
              <NoticeBar tone="rose" emoji="⚠️">
                {preview.missing_structure.length} staff without a salary structure will be left out.{' '}
                <Link to="/payroll?tab=structures" className="underline font-bold">Set them up</Link>
              </NoticeBar>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
