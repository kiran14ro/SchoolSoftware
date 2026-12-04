import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { payrollApi, academicYears } from '../api';
import type { GenerateResult, Payslip, PayslipPreview } from '../types';
import SearchableSelect from '../components/SearchableSelect';
import {
  cuteTheme, cuteInput, cuteBtn, cuteBtnAlt, cuteGhostBtn,
  CutePanel, CuteTitle, CuteHeader, CuteStat, CuteNotice, CuteSearch,
  CuteChips, CuteEmpty, CuteLoading, CuteWell, CuteField, CuteIconTile,
  CuteModal, CuteModalFooter,
} from '../components/CuteKit';
import { getBsYearMonth, bsYearOptions } from '../utils/nepaliDate';
import { npr } from '../utils/money';
import {
  Zap, CalendarDays, Users, ReceiptIndianRupee, TrendingUp, Wallet,
  Calculator, Search as SearchIcon, AlertTriangle, CircleCheck, Hourglass,
  Sparkles, ArrowLeft, Ban, Lock, Info, Check, Pencil, Trash2, RotateCcw,
} from 'lucide-react';
import toast from 'react-hot-toast';

const MONTHS = [
  { value: 1, label: 'Baisakh' }, { value: 2, label: 'Jestha' }, { value: 3, label: 'Ashad' },
  { value: 4, label: 'Shrawan' }, { value: 5, label: 'Bhadra' }, { value: 6, label: 'Ashwin' },
  { value: 7, label: 'Kartik' }, { value: 8, label: 'Mangsir' }, { value: 9, label: 'Poush' },
  { value: 10, label: 'Magh' }, { value: 11, label: 'Falgun' }, { value: 12, label: 'Chaitra' },
];
const monthLabel = (m: number) => MONTHS.find(x => x.value === Number(m))?.label || String(m);

/**
 * Payroll periods are stored and filtered by BS year, so the dropdown value and
 * the server value are the same number - no conversion on either side.
 */
const bsYearLabel = (bsYear: number): string => `BS ${bsYear}`;

type Scope = 'all' | 'Teaching' | 'Non-Teaching';
type RowFilter = 'all' | 'create' | 'partial' | 'done' | 'blocked';

const TH_BASE = 'px-3 py-2.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400 whitespace-nowrap text-left';
const TD = 'px-3 py-2.5';

const TH = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <th className={`${TH_BASE} ${className}`}>{children}</th>
);
const THR = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <th className={`${TH_BASE} text-right ${className}`}>{children}</th>
);

/** Neater than `Rs. 1,234,567` on a dense bill - no decimals, thin separators. */
const money = (v: number | string | null | undefined) => npr(Number(v || 0)).toLocaleString('en-IN');

/**
 * Bulk payroll run, as its own page.
 *
 * This used to be a dialog on the payslips tab, but a run can span twelve
 * months and dozens of staff, and a dialog cannot hold that. As a page there is
 * room for the full bill, the per-staff breakdown and the result all at once.
 */
export default function BulkPayrollPage() {
  const navigate = useNavigate();
  // Payroll runs on the BS calendar, so the default month is the current BS
  // month and the default year the current BS year - not the gregorian ones.
  const { month: bsMonth, year: bsYear } = getBsYearMonth();

  const [months, setMonths] = useState<number[]>([bsMonth]);
  const [paidMonths, setPaidMonths] = useState<number[]>([]);
  const [year, setYear] = useState(bsYear);
  const [academicYearId, setAcademicYearId] = useState<number>(0);
  const [yearOptions, setYearOptions] = useState<{ id: number; name: string }[]>([]);
  const [scope, setScope] = useState<Scope>('all');
  const [markPaid, setMarkPaid] = useState(false);
  const [preview, setPreview] = useState<PayslipPreview | null>(null);
  const [previewBusy, setPreviewBusy] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [history, setHistory] = useState<{ label: string; count: number; net: number }[]>([]);

  /* Salary corrections — a wrong calculation stays wrong until somebody can
     actually fix it. Paid slips are listed here with an audited amount edit
     and an explicit, force-delete escape hatch. */
  const [corrections, setCorrections] = useState<Payslip[]>([]);
  const [corrLoading, setCorrLoading] = useState(false);
  const [corrSearch, setCorrSearch] = useState('');
  const [editing, setEditing] = useState<Payslip | null>(null);
  const [editForm, setEditForm] = useState({ gross: '', deductions: '', reason: '' });
  const [deleting, setDeleting] = useState<Payslip | null>(null);
  const [savingCorrection, setSavingCorrection] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  /* The bill is dozens of rows long, so it needs its own search and filters
     rather than dumping the whole staff list on screen. */
  const [search, setSearch] = useState('');
  const [rowFilter, setRowFilter] = useState<RowFilter>('all');

  useEffect(() => {
    academicYears.list().then(r => setYearOptions((r.data.results || []) as any)).catch(() => {});
  }, []);

  const loadCorrections = useCallback(async (y: number, search: string) => {
    setCorrLoading(true);
    try {
      const r = await payrollApi.payslips.list({
        status: 'Paid', year: y, page_size: 100,
        ...(search.trim() ? { search: search.trim() } : {}),
      } as any);
      setCorrections((r.data.results || []) as Payslip[]);
    } catch { setCorrections([]); }
    finally { setCorrLoading(false); }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { loadCorrections(year, corrSearch); }, 300);
    return () => clearTimeout(t);
  }, [year, corrSearch, loadCorrections]);

  const load = useCallback(async (y: number, m: number[], ay?: number) => {
    setPreviewBusy(true);
    try {
      const r = await payrollApi.preview(y, m, ay);
      setPreview(r.data);
    } catch {
      setPreview(null);
    } finally {
      setPreviewBusy(false);
    }
  }, []);

  // A month every eligible teacher has already been paid for is closed: it must
  // not be selectable for another run. Partly paid months stay open.
  useEffect(() => {
    let live = true;
    payrollApi.paidMonths(year, academicYearId || undefined)
      .then(r => {
        if (!live) return;
        const paid = r.data.paid_months || [];
        setPaidMonths(paid);
        setMonths(prev => {
          const open = prev.filter(m => !paid.includes(m));
          if (open.length) return open;
          const next = Array.from({ length: 12 }, (_, i) => i + 1).find(m => !paid.includes(m));
          return next ? [next] : prev;
        });
      })
      .catch(() => { if (live) setPaidMonths([]); });
    return () => { live = false; };
  }, [year, academicYearId, reloadKey]);

  const firstOpen = () => Array.from({ length: 12 }, (_, i) => i + 1).find(m => !paidMonths.includes(m)) || bsMonth;

  // Reload whenever the period or session changes so the bill matches the picker.
  useEffect(() => { setResult(null); load(year, months, academicYearId || undefined); }, [year, months, academicYearId, load]);

  const toggleMonth = (m: number) => {
    if (paidMonths.includes(m)) return;
    const has = months.includes(m);
    const next = has ? months.filter(x => x !== m) : [...months, m].sort((a, b) => a - b);
    if (!next.length) return toast.error('Keep at least one month 👀');
    setMonths(next);
  };

  /** Catch-up shortcuts: the last N months including the current one, minus closed ones. */
  const pickRange = (n: number) => {
    const cur = bsMonth;
    const set = new Set<number>();
    for (let i = 0; i < n; i++) {
      const m = ((cur - 1 - i) % 12 + 12) % 12 + 1;
      if (!paidMonths.includes(m)) set.add(m);
    }
    const next = [...set].sort((a, b) => a - b);
    setMonths(next.length ? next : [firstOpen()]);
  };

  const run = async () => {
    const closed = months.filter(m => paidMonths.includes(m));
    if (closed.length) {
      toast.error(`Already paid: ${closed.map(monthLabel).join(', ')} — pick another month.`);
      return;
    }
    setBusy(true);
    try {
      // Scoped runs pass the ids, so a Teaching-only run does not quietly pay
      // the support staff as well.
      const ids = scope === 'all' || !preview
        ? undefined
        : preview.rows
          .filter(r => (scope === 'Teaching' ? r.category === 'Teaching' : r.category !== 'Teaching'))
          .map(r => r.employee_id);

      // An empty explicit scope must never fall back to "everyone".
      if (ids && ids.length === 0) {
        toast.error(`No ${scope} staff to generate for.`);
        setBusy(false);
        return;
      }
      const r = await payrollApi.generate(year, months, markPaid, ids, academicYearId || undefined);
      setResult(r.data);
      load(year, months, academicYearId || undefined);

      if (r.data.created_count === 0) {
        toast.success('Everyone already has a payslip for those months — nothing was created.');
      } else {
        setHistory(h => [{
          label: months.map(monthLabel).join(', '),
          count: r.data.created_count,
          net: Number(r.data.total_net),
        }, ...h].slice(0, 6));
        toast.success(`${r.data.created_count} payslip(s) ${markPaid ? 'paid 💸' : 'generated 🧾'} — Rs. ${Math.round(r.data.total_net).toLocaleString()}`);
      }
    } catch (err: any) {
      const d = err?.response?.data;
      toast.error(d?.months?.[0] || d?.month?.[0] || d?.year?.[0] || d?.detail || 'The bulk run did not go through');
    } finally {
      setBusy(false);
    }
  };

  const refreshAll = () => {
    setReloadKey(k => k + 1);
    load(year, months, academicYearId || undefined);
    loadCorrections(year, corrSearch);
  };

  const openCorrection = (slip: Payslip) => {
    setEditing(slip);
    setEditForm({
      gross: String(Number(slip.gross_pay || 0)),
      deductions: String(Number(slip.total_deductions || 0)),
      reason: '',
    });
  };

  const saveCorrection = async () => {
    if (!editing) return;
    const gross = Number(editForm.gross);
    const deductions = Number(editForm.deductions);
    if (!Number.isFinite(gross) || gross < 0) return toast.error('Enter a valid gross amount');
    if (!Number.isFinite(deductions) || deductions < 0) return toast.error('Enter valid deductions');
    if (deductions > gross) return toast.error('Deductions cannot be more than gross pay');
    if (!editForm.reason.trim()) return toast.error('Give a reason — the change is audited');
    setSavingCorrection(true);
    try {
      const r = await payrollApi.payslips.correct(editing.id, {
        gross_pay: gross, total_deductions: deductions, reason: editForm.reason.trim(),
      });
      const v = (r.data as any).voucher;
      toast.success(`Salary corrected — net Rs. ${money((r.data as any).payslip.net_pay)}${v ? ` · voucher ${v.voucher_no}` : ''}`);
      setEditing(null);
      refreshAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not correct this salary');
    } finally { setSavingCorrection(false); }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setSavingCorrection(true);
    try {
      await payrollApi.payslips.delete(deleting.id, true);
      toast.success(`${deleting.payslip_no} deleted — the bank line and batch row are gone; re-check the month before paying again.`);
      setDeleting(null);
      refreshAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not delete this payslip');
    } finally { setSavingCorrection(false); }
  };

  const monthNames = useMemo(() => months.map(monthLabel).join(', '), [months]);

  const blocked = useMemo(
    () => (preview ? preview.rows.filter(r => (r.blocked_months?.length || 0) > 0) : []),
    [preview],
  );
  const held = useMemo(
    () => (preview ? preview.rows.filter(r => (r.pending_deductions?.length || 0) > 0) : []),
    [preview],
  );

  /* Paid months come from the server (every eligible slip status=Paid), not from
     "a slip exists" — a generated-but-unpaid month is still open. */

  /* The whole-school preview is the raw material; the bill, totals and button
     must all follow the scope the accountant picked, not the full staff list. */
  const scopedRows = useMemo(
    () => (preview?.rows ?? []).filter(r =>
      scope === 'all' || (scope === 'Teaching' ? r.category === 'Teaching' : r.category !== 'Teaching')),
    [preview, scope],
  );
  const scopedNet = useMemo(
    () => scopedRows.reduce((s, r) => s + Number(r.net || 0), 0), [scopedRows]);
  const scopedGross = useMemo(
    () => scopedRows.reduce((s, r) => s + Number(r.gross || 0), 0), [scopedRows]);
  const scopedDeductions = useMemo(
    () => scopedRows.reduce((s, r) => s + Number(r.deductions || 0), 0), [scopedRows]);
  const scopedToGenerate = useMemo(
    () => scopedRows.reduce((s, r) =>
      s + Math.max(0, (preview?.month_count || 1) - (r.done_months?.length || 0)), 0),
    [scopedRows, preview],
  );

  const rows = useMemo(() => {
    const all = scopedRows;
    let list = all.filter(r => {
      if (rowFilter === 'create') return !r.already_generated && !(r.done_months?.length > 0) && !(r.blocked_months?.length > 0);
      if (rowFilter === 'partial') return !r.already_generated && (r.done_months?.length || 0) > 0;
      if (rowFilter === 'done') return r.already_generated;
      if (rowFilter === 'blocked') return (r.blocked_months?.length || 0) > 0;
      return true;
    });
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(r =>
        r.name.toLowerCase().includes(q) ||
        r.employee_code.toLowerCase().includes(q) ||
        (r.department || '').toLowerCase().includes(q) ||
        (r.staff_type || '').toLowerCase().includes(q),
      );
    }
    return list;
  }, [scopedRows, rowFilter, search]);

  const filterCounts = useMemo(() => {
    const all = scopedRows;
    return {
      all: all.length,
      create: all.filter(r => !r.already_generated && !(r.done_months?.length > 0) && !(r.blocked_months?.length > 0)).length,
      partial: all.filter(r => !r.already_generated && (r.done_months?.length || 0) > 0).length,
      done: all.filter(r => r.already_generated).length,
      blocked: all.filter(r => (r.blocked_months?.length || 0) > 0).length,
    };
  }, [scopedRows]);

  // Alias kept so the rest of the page reads the same as before.
  const rowNet = scopedNet;
  /* `row.net` is what the person will be paid *over the whole run*, not for one
     month - the engine figures out each requested month and the row carries the
     total. Labelling that "per month" was only ever right for a single-month
     run; over a quarter it overstates the bill by up to twelve times. The
     per-month figure is the average, which is what the reader actually wants
     next to a monthly comparison. */
  const perMonth = useMemo(
    () => (preview && preview.month_count > 0 ? rowNet / preview.month_count : 0),
    [preview, rowNet],
  );
  const billSub = useMemo(() => {
    if (!preview) return '';
    const total = `Rs. ${money(rowNet)}`;
    return preview.month_count > 1
      ? `${scopedRows.length} staff · ${total} for the run · about Rs. ${money(perMonth)} a month`
      : `${scopedRows.length} staff · ${total} net for the month`;
  }, [preview, rowNet, perMonth, scopedRows.length]);

  const canRun = !busy && !previewBusy && !!preview && scopedToGenerate > 0;

  return (
    <div className="animate-fadeIn space-y-4">
      <CuteHeader icon={Zap} title="Bulk Generate Payslips"
        subtitle="Run payroll for one month, a quarter, or a whole year in a single pass"
        badge={{
          icon: ReceiptIndianRupee,
          value: preview ? scopedToGenerate : '—',
          label: 'To create',
          tone: 'emerald',
        }} />

      {/* ---------------- period picker ---------------- */}
      <CutePanel>
        <CuteTitle icon={CalendarDays} title="Which months?"
          sub="Tick everything you need — already-paid staff are skipped, so it is safe to re-run" />

        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {MONTHS.map(m => {
            const paid = paidMonths.includes(m.value);
            const on = months.includes(m.value);
            return (
              <button key={m.value} type="button" onClick={() => toggleMonth(m.value)}
                disabled={paid} aria-pressed={on}
                title={paid ? 'Salary already paid for this month — closed' : `Run ${m.label}`}
                className={`group relative flex flex-col items-center gap-0.5 overflow-hidden rounded-2xl border py-2.5 transition-all duration-200 ${
                  paid
                    ? 'cursor-not-allowed border-emerald-100 bg-emerald-50/70 text-emerald-600/70 opacity-70'
                    : on
                      ? 'border-transparent bg-gradient-to-br from-sky-400 to-indigo-500 text-white shadow-lg shadow-sky-200/70 hover:-translate-y-0.5'
                      : 'border-slate-100 bg-white/80 text-slate-500 hover:-translate-y-0.5 hover:border-sky-200 hover:bg-sky-50/70 hover:shadow-md'}`}>
                {on && (
                  <span className="absolute -right-3 -top-3 h-9 w-9 rounded-full bg-white/20 blur-md" />
                )}
                {paid && (
                  <span title="All staff already paid for this month"
                    className={`absolute right-1 top-1 z-10 flex h-4 w-4 items-center justify-center rounded-full ${
                      on ? 'bg-white text-emerald-600' : 'bg-emerald-100 text-emerald-700'
                    }`}>
                    <Check className="h-2.5 w-2.5" strokeWidth={3.6} />
                  </span>
                )}
                <span className="relative text-[9px] font-extrabold uppercase tracking-wider opacity-70">
                  {String(m.value).padStart(2, '0')}
                </span>
                <span className="relative text-[12px] font-extrabold">{m.label}</span>
                {on ? (
                  <span className="relative mt-0.5 inline-flex items-center gap-0.5 rounded-full bg-white/25 px-1.5 py-px text-[9px] font-extrabold">
                    <Check className="h-2.5 w-2.5" strokeWidth={3.4} /> on
                  </span>
                ) : paid ? (
                  <span className="relative mt-0.5 rounded-full bg-emerald-50 px-1.5 py-px text-[9px] font-extrabold text-emerald-600">
                    paid
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Quick</span>
          {[
            { n: 1, label: 'This month' },
            { n: 3, label: 'Last 3' },
            { n: 6, label: 'Last 6' },
            { n: 12, label: 'Full year' },
          ].map(r => (
            <button key={r.n} type="button" onClick={() => pickRange(r.n)}
              className={`${cuteGhostBtn} px-3 py-1`}>
              {r.label}
            </button>
          ))}
          {months.length > 1 && (
            <button type="button" onClick={() => setMonths([bsMonth])}
              className={`${cuteGhostBtn} px-3 py-1`}>
              Reset
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <CuteField label="Year" required>
            <SearchableSelect className={cuteInput} value={year}
              onChange={v => setYear(Number(v))}
              options={bsYearOptions().map(y => ({ value: y, label: bsYearLabel(y) }))} />
          </CuteField>
          <CuteField label="Session" hint="Empty = current session">
            <SearchableSelect className={cuteInput} value={academicYearId}
              onChange={v => setAcademicYearId(Number(v) || 0)}
              options={[{ value: 0, label: 'Current session' }, ...yearOptions.map(y => ({ value: y.id, label: y.name }))]} />
          </CuteField>
          <CuteField label="Who">
            <SearchableSelect className={cuteInput} value={scope}
              onChange={v => setScope(v as Scope)}
              options={[
                { value: 'all', label: '👥 Everyone' },
                { value: 'Teaching', label: '🍎 Teaching only' },
                { value: 'Non-Teaching', label: '🧰 Non-Teaching only' },
              ]} />
          </CuteField>
        </div>
      </CutePanel>

      {/* ---------------- numbers ---------------- */}
      {previewBusy ? (
        <CutePanel><CuteLoading label="Working out the bill…" /></CutePanel>
      ) : !preview ? (
        <CuteNotice tone="rose" icon={AlertTriangle}>Could not load the preview. Try again.</CuteNotice>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            <CuteStat icon={CalendarDays} tone="violet" label="Months" value={preview.month_count}
              hint={monthNames.slice(0, 24)} />
            <CuteStat icon={Users} tone="sky" label="Staff" value={scopedRows.length}
              hint={scope === 'all' ? 'all categories' : scope} />
            <CuteStat icon={ReceiptIndianRupee} tone="rose" label="To Create" value={scopedToGenerate}
              hint={`${scopedRows.filter(r => r.already_generated).length} fully done`} />
            <CuteStat icon={TrendingUp} tone="amber" label="Gross" value={`Rs. ${money(scopedGross)}`} />
            <CuteStat icon={Wallet} tone="emerald" label="Net" value={`Rs. ${money(scopedNet)}`}
              hint={`deduct Rs. ${money(scopedDeductions)}`} />
          </div>

          {/* The one thing that silently eats a payroll run: a member of staff
              with no salary structure. Say so before the run, not after. */}
          {preview.missing_structure.length > 0 && (
            <div className="rounded-3xl border border-amber-100 bg-gradient-to-br from-amber-50/90 to-orange-50/70 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <CuteIconTile icon={AlertTriangle} tone="amber" />
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-amber-800">
                      {preview.missing_structure.length} staff
                      {preview.missing_structure.length === 1 ? ' has' : ' have'} no salary
                      structure {preview.missing_structure.length === 1 ? 'and' : 'and'} will be skipped
                    </p>
                    <p className="mt-1 text-xs text-amber-700/90">
                      {preview.missing_structure.slice(0, 4).map(m => m.name).join(', ')}
                      {preview.missing_structure.length > 4 && ` +${preview.missing_structure.length - 4} more`}
                    </p>
                  </div>
                </div>
                {/* Naming the problem without saying where to fix it sends people
                    hunting through menus. The button goes straight to the Salary
                    Structures tab, which is the only place a structure is made. */}
                <button onClick={() => navigate('/payroll?tab=structures')} className={cuteBtnAlt}>
                  <Calculator className="h-3.5 w-3.5" strokeWidth={2.6} /> Set them up
                </button>
              </div>
            </div>
          )}

          {blocked.length > 0 && (
            <CuteNotice tone="rose" icon={Ban}>
              <b>{blocked.length}</b> staff would go negative on{' '}
              {blocked.reduce((s, r) => s + (r.blocked_months?.length || 0), 0)} month(s) and
              {blocked.length === 1 ? ' is' : ' are'} held back from this run — see the
              {' '}<b>Blocked</b> filter below.
            </CuteNotice>
          )}

          {held.length > 0 && (
            <CuteNotice tone="sky" icon={Lock}>
              Deductions held for <b>{held.length}</b> staff are not being taken in this
              run, so their net is higher than it will be once those are approved.
            </CuteNotice>
          )}
        </>
      )}

      {/* ---------------- the bill ---------------- */}
      <CutePanel className="!p-0">
        <div className="border-b border-slate-100 px-4 py-3.5 sm:px-5">
          <CuteTitle icon={Users} title="The bill" sub={billSub}
            right={preview && !previewBusy ? (
              <span className="shrink-0 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-extrabold text-emerald-700">
                Rs. {money(rowNet)}
              </span>
            ) : undefined} />

          {preview && !previewBusy && (
            <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
              <CuteSearch value={search} onChange={setSearch} placeholder="Search name, code or department…" />
              <CuteChips value={rowFilter} onChange={k => setRowFilter(k as RowFilter)}
                items={[
                  { key: 'all', label: 'All', count: filterCounts.all },
                  { key: 'create', label: 'Will create', count: filterCounts.create },
                  { key: 'partial', label: 'Partial', count: filterCounts.partial },
                  { key: 'done', label: 'Done', count: filterCounts.done },
                  ...(filterCounts.blocked > 0
                    ? [{ key: 'blocked', label: 'Blocked', count: filterCounts.blocked }]
                    : []),
                ]} />
            </div>
          )}
        </div>

        {previewBusy ? <CuteLoading label="Working out the bill…" />
          : !preview ? <p className="px-5 py-6 text-sm text-slate-400">No preview.</p>
            : scopedToGenerate === 0 ? (
              <div className="p-5">
                <CuteNotice tone="emerald" icon={CircleCheck}>
                  Everyone already has a payslip for {monthNames} {year}. Nothing will be created.
                </CuteNotice>
              </div>
            ) : rows.length === 0 ? (
              <CuteEmpty icon={SearchIcon} title="Nobody matches that filter"
                hint="Try a different search term, or switch back to All." />
            ) : (
              <div className="max-h-[26rem] overflow-y-auto">
                <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Bulk Generate Payslips</caption>
                  <thead className="sticky top-0 z-10 border-b border-slate-100 bg-slate-50/95 backdrop-blur">
                    <tr>
                      <TH className="w-10">#</TH>
                      <TH>Staff</TH>
                      <TH>Role</TH>
                      <TH>Department</TH>
                      <THR>Gross</THR>
                      <THR>Deductions</THR>
                      <THR>Net</THR>
                      <TH>Action</TH>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => {
                      const isBlocked = (r.blocked_months?.length || 0) > 0;
                      const heldAmt = (r.pending_deductions || []).reduce(
                        (s, d) => s + Number(d.amount || 0), 0,
                      );
                      return (
                        <tr key={r.employee_id}
                          className={`border-b border-slate-50 transition-colors last:border-0 hover:bg-sky-50/60 ${
                            isBlocked ? 'bg-rose-50/40' : r.already_generated ? 'bg-emerald-50/30' : ''}`}>
                          <td className={`${TD} font-mono text-[10px] text-slate-400`}>{i + 1}</td>
                          <td className={TD}>
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-[11px] font-extrabold text-white ${
                                r.category === 'Teaching'
                                  ? 'from-sky-400 to-indigo-500'
                                  : 'from-amber-300 to-orange-400'}`}>
                                {r.name?.charAt(0)?.toUpperCase() || '?'}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-extrabold text-slate-700">{r.name}</p>
                                <p className="font-mono text-[10px] text-slate-400">{r.employee_code}</p>
                              </div>
                            </div>
                          </td>
                          <td className={`${TD} whitespace-nowrap text-slate-500`}>
                            {r.category === 'Teaching' ? '🍎' : '🧰'} {r.staff_type || '—'}
                          </td>
                          <td className={`${TD} whitespace-nowrap text-slate-400`}>{r.department || '—'}</td>
                          <td className={`${TD} whitespace-nowrap text-right font-mono`}>
                            Rs. {money(r.gross)}
                          </td>
                          <td className={`${TD} whitespace-nowrap text-right font-mono text-rose-500`}>
                            Rs. {money(r.deductions)}
                            {heldAmt > 0 && (
                              <span title={`Rs. ${money(heldAmt)} of deductions held for approval`}>
                                {' '}<Lock className="inline h-3 w-3 text-slate-300 align-[-1px]" strokeWidth={2.4} />
                              </span>
                            )}
                          </td>
                          <td className={`${TD} whitespace-nowrap text-right font-mono font-extrabold text-emerald-600`}>
                            Rs. {money(r.net)}
                          </td>
                          <td className={TD}>
                            <div className="flex flex-wrap items-center gap-1">
                              {isBlocked ? (
                                <span title={r.blocked_months!.map(b => `${monthLabel(b.month)}: ${b.reason}`).join(' · ')}
                                  className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-600">
                                  <Ban className="h-3 w-3" strokeWidth={2.6} />
                                  {r.blocked_months!.length} blocked
                                </span>
                              ) : r.already_generated ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                                  <CircleCheck className="h-3 w-3" strokeWidth={2.6} />
                                  All {preview.month_count}
                                </span>
                              ) : (r.done_months?.length || 0) > 0 ? (
                                /* Partial runs are the normal case when catching a
                                   backlog up, so show the tally rather than a
                                   flat "will create" that hides the progress. */
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-700">
                                  <Hourglass className="h-3 w-3" strokeWidth={2.6} />
                                  {r.done_months!.length}/{preview.month_count}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-extrabold text-sky-600">
                                  <Zap className="h-3 w-3" strokeWidth={2.6} /> will create
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

        {preview && !previewBusy && rows.length > 0 && rows.length !== scopedRows.length && (
          <p className="border-t border-slate-100 px-5 py-2.5 text-[10px] text-slate-400">
            📖 Showing <span className="font-extrabold text-slate-600">{rows.length}</span> of {scopedRows.length}
          </p>
        )}

        {preview && !previewBusy && (
          <p className="border-t border-slate-100 px-5 py-2.5 text-[10px] text-slate-400">
            🔁 Safe to re-run — anyone who already has a payslip for {monthNames} {year} is skipped.
          </p>
        )}
      </CutePanel>

      {/* ---------------- pay / run ---------------- */}
      <CutePanel>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => setMarkPaid(!markPaid)}
            aria-pressed={markPaid}
            className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 transition-all duration-200 ${
              markPaid
                ? 'border-emerald-200 bg-emerald-50 shadow-[0_8px_20px_-16px_rgba(16,185,129,0.9)]'
                : 'border-slate-100 bg-slate-50 hover:border-slate-200'}`}>
            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition-colors ${
              markPaid ? 'border-emerald-500 bg-emerald-500' : 'border-slate-300 bg-white'}`}>
              {markPaid && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3.4} />}
            </span>
            <span className="text-left">
              <span className={`block text-xs font-extrabold ${markPaid ? 'text-emerald-700' : 'text-slate-600'}`}>
                {markPaid ? 'Mark as Paid straight away' : 'Generate only (pay later)'}
              </span>
              <span className="block text-[10px] text-slate-400">
                {markPaid ? 'Payslips go out as settled' : 'Create slips, pay them later'}
              </span>
            </span>
          </button>

          {preview && !previewBusy && scopedToGenerate > 0 && (
            <CuteWell className="!py-2 !px-3.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">This run</span>
              <p className="font-heading text-base font-extrabold leading-tight text-slate-700">
                Rs. {money(rowNet)}
                {preview.month_count > 1 && (
                  <span className="ml-1 text-[10px] font-semibold text-slate-400">
                    ≈ Rs. {money(perMonth)}/month
                  </span>
                )}
              </p>
            </CuteWell>
          )}

          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => navigate('/payroll')} className={cuteGhostBtn + ' px-4 py-2.5'}>
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2.6} /> Back to Payroll
            </button>
            <button onClick={run} disabled={!canRun} className={`${cuteBtn} px-5 py-2.5`}>
              {busy
                ? <><span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" /> Running…</>
                : preview && scopedToGenerate > 0
                  ? <><Zap className="h-3.5 w-3.5" strokeWidth={2.6} />
                    {markPaid ? 'Generate & Pay' : 'Generate'} {scopedToGenerate}
                  </>
                  : <><CircleCheck className="h-3.5 w-3.5" strokeWidth={2.6} /> Nothing to create</>}
            </button>
          </div>
        </div>

        {preview && !previewBusy && preview.missing_structure.length > 0 && (
          <p className="mt-3 flex items-start gap-1.5 text-[10px] text-amber-600">
            <Info className="mt-px h-3 w-3 shrink-0" strokeWidth={2.4} />
            {preview.missing_structure.length} staff without a salary structure will not be
            included. Everything else in {monthNames} {year} will be.
          </p>
        )}
      </CutePanel>

      {result && (
        <div className="rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-50/90 to-teal-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <CuteIconTile icon={Sparkles} tone="emerald" />
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-emerald-800">
                  {result.created_count} payslip{result.created_count === 1 ? '' : 's'}{' '}
                  {result.mark_paid ? 'paid' : 'generated'} for {monthNames} {year}
                </p>
                <p className="mt-0.5 text-xs text-emerald-700/90">
                  Rs. {money(result.total_net)} net
                  {result.skipped?.length > 0 && ` · ${result.skipped.length} already had one`}
                  {result.no_structure?.length > 0 && ` · ${result.no_structure.length} with no structure`}
                </p>
              </div>
            </div>
            <button onClick={() => navigate('/payroll')} className={cuteBtn}>
              View payslips
            </button>
          </div>

          {/* Who got what — the run response already carries per-employee
             figures, so no extra request is needed to verify the bill. */}
          {result.created?.length > 0 && (
            <div className="mt-3 overflow-hidden rounded-2xl bg-white/85 ring-1 ring-emerald-100">
              <table className="cute-table w-full text-[11px]"><caption className="cute-caption">📋 Bulk Generate Payslips</caption>
                <thead className="bg-emerald-50/80 text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left font-extrabold">Staff</th>
                    <th className="px-3 py-2 text-left font-extrabold">Month</th>
                    <th className="px-3 py-2 text-right font-extrabold">Gross</th>
                    <th className="px-3 py-2 text-right font-extrabold">Deductions</th>
                    <th className="px-3 py-2 text-right font-extrabold">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {result.created.map(s => (
                    <tr key={s.id} className="border-t border-emerald-50">
                      <td className="px-3 py-1.5">
                        <span className="font-extrabold text-slate-700">{s.name}</span>
                        <span className="ml-1.5 font-mono text-[10px] text-slate-400">{s.employee_code}</span>
                      </td>
                      <td className="px-3 py-1.5 text-slate-500">{monthLabel(s.month)}</td>
                      <td className="px-3 py-1.5 text-right font-mono text-slate-600">Rs. {money(s.gross)}</td>
                      <td className="px-3 py-1.5 text-right font-mono text-rose-500">Rs. {money(s.deductions)}</td>
                      <td className="px-3 py-1.5 text-right font-mono font-extrabold text-emerald-700">Rs. {money(s.net)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {history.length > 0 && (
        <CutePanel>
          <CuteTitle icon={CalendarDays} title="Runs this session"
            sub="Only the current browser visit — nothing is stored" />
          <div className="mt-3 space-y-1.5">
            {history.map((h, i) => (
              <div key={i}
                className="flex items-center gap-3 rounded-2xl bg-slate-50/80 px-3.5 py-2.5 text-xs transition-colors hover:bg-sky-50/60">
                <span className="font-extrabold text-slate-600">{h.label} {year}</span>
                <span className="text-slate-400">{h.count} slips</span>
                <span className="ml-auto font-mono font-extrabold text-emerald-600">Rs. {money(h.net)}</span>
              </div>
            ))}
          </div>
        </CutePanel>
      )}

      {/* ---------------- Salary corrections ---------------- */}
      <CutePanel>
        <CuteTitle icon={RotateCcw} tone="rose" title="Salary corrections"
          sub={`Fix a wrong calculation or remove a paid slip · BS ${year}`}
          right={<div className="w-56"><CuteSearch value={corrSearch} onChange={setCorrSearch}
            placeholder="Search staff / slip no…" /></div>} />
        <CuteNotice tone="amber" icon={AlertTriangle}>
          Editing a paid salary restates its payment line, rebuilds the batch total, writes an audit
          note and posts an adjustment voucher when the net changes. Deleting removes the bank line
          too — the month becomes unpaid again, so check before paying it a second time.
        </CuteNotice>
        {corrLoading ? <div className="mt-3"><CuteLoading label="Loading paid salaries…" /></div>
          : corrections.length === 0 ? (
            <div className="mt-3"><CuteEmpty icon={Wallet} title="No paid slips found"
              hint="Paid salary months show up here as soon as a batch is released." /></div>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-2xl ring-1 ring-slate-100">
              <table className="cute-table w-full text-[11px]"><caption className="cute-caption">📋 Bulk Generate Payslips</caption>
                <thead className="bg-slate-50/80 text-slate-400">
                  <tr>
                    <th className={TH_BASE}>Staff / slip</th>
                    <th className={TH_BASE}>Month</th>
                    <th className={`${TH_BASE} text-right`}>Gross</th>
                    <th className={`${TH_BASE} text-right`}>Deducted</th>
                    <th className={`${TH_BASE} text-right`}>Net paid</th>
                    <th className={`${TH_BASE} text-right`}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {corrections.map(s => (
                    <tr key={s.id} className="border-t border-slate-50 hover:bg-rose-50/40">
                      <td className={TD}>
                        <span className="font-extrabold text-slate-700">{s.employee_name || `Staff #${s.employee}`}</span>
                        <span className="ml-1.5 font-mono text-[10px] text-slate-400">{s.payslip_no}</span>
                      </td>
                      <td className={`${TD} text-slate-500`}>{monthLabel(s.month)} {s.year}</td>
                      <td className={`${TD} text-right font-mono text-slate-600`}>Rs. {money(s.gross_pay)}</td>
                      <td className={`${TD} text-right font-mono text-rose-500`}>− Rs. {money(s.total_deductions)}</td>
                      <td className={`${TD} text-right font-mono font-extrabold text-emerald-700`}>Rs. {money(s.net_pay)}</td>
                      <td className={`${TD} text-right whitespace-nowrap`}>
                        <button onClick={() => openCorrection(s)} className={`${cuteBtnAlt} !px-2.5 !py-1.5`}>
                          <Pencil className="h-3 w-3" /> Edit
                        </button>
                        <button onClick={() => setDeleting(s)} className={`${cuteGhostBtn} !px-2.5 !py-1.5 !text-rose-500`}>
                          <Trash2 className="h-3 w-3" /> Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </CutePanel>

      {editing && (
        <CuteModal icon={Pencil} title={`Correct ${editing.payslip_no}`}
          subtitle={`${editing.employee_name || ''} · ${monthLabel(editing.month)} ${editing.year} · paid Rs. ${money(editing.net_pay)}`}
          onClose={() => setEditing(null)}
          footer={<CuteModalFooter onCancel={() => setEditing(null)} onSubmit={saveCorrection}
            saving={savingCorrection} submitLabel="Save correction" />}>
          <div className="space-y-3">
            <CuteField label="Gross pay" required>
              <input type="number" min="0" value={editForm.gross}
                onChange={e => setEditForm(f => ({ ...f, gross: e.target.value }))} className={cuteInput} />
            </CuteField>
            <CuteField label="Deductions (PF, SSF, CIT…)" required>
              <input type="number" min="0" value={editForm.deductions}
                onChange={e => setEditForm(f => ({ ...f, deductions: e.target.value }))} className={cuteInput} />
            </CuteField>
            <CuteWell>
              Corrected net: <b className="font-mono text-emerald-700">Rs. {money(
                Math.max(0, Number(editForm.gross || 0) - Number(editForm.deductions || 0)))}</b>
              <span className="ml-2 text-slate-400">was Rs. {money(editing.net_pay)}</span>
            </CuteWell>
            <CuteField label="Reason (kept in the audit trail)" required>
              <textarea rows={3} value={editForm.reason} placeholder="e.g. wrong allowance entered in the salary structure"
                onChange={e => setEditForm(f => ({ ...f, reason: e.target.value }))} className={cuteInput} />
            </CuteField>
          </div>
        </CuteModal>
      )}

      {deleting && (
        <CuteModal icon={Trash2} title="Delete this paid salary?"
          subtitle={`${deleting.payslip_no} · ${deleting.employee_name || ''} · Rs. ${money(deleting.net_pay)}`}
          onClose={() => setDeleting(null)}
          footer={<div className="flex justify-end gap-2">
            <button className={cuteGhostBtn} onClick={() => setDeleting(null)}>Cancel</button>
            <button className={cuteBtn} disabled={savingCorrection} onClick={confirmDelete}>
              Yes, delete salary
            </button>
          </div>}>
          <CuteNotice tone="rose" icon={AlertTriangle}>
            This deletes the payslip <b>and</b> its bank/payment line. The batch total is rebuilt and
            that month reads as unpaid again. Posted accounting vouchers are <b>not</b> reversed
            automatically — your accountant must adjust them. Prefer <b>Edit</b> for a wrong amount.
          </CuteNotice>
        </CuteModal>
      )}
    </div>
  );
}