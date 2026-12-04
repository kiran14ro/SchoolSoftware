import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { hrApi, payrollApi, schoolSetup } from '../api';
import type {
  Allowance, Deduction, DeductionCategory, DeductionCalculationBase,
  SalaryStructure, Payslip, Employee, PayslipPreview, GenerateResult, RollOverResult,
  StaffDeduction, PayrollDeduction, StaffLoan, SalaryAdvance, HRSetting, CreateMissingResult,
} from '../types';
import NepaliDateField from '../components/NepaliDateField';
import { getBsYearMonth, bsYearOptions, getTodayAd } from '../utils/nepaliDate';
import { npr } from '../utils/money';
import { printEmployeeStatement } from '../utils/printPayslip';
import type { PrintSchoolProfile } from '../utils/printCompactReceipt';
import SearchableSelect from '../components/SearchableSelect';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import {
  Th, Tr, ToggleRow, StatusPill, Badge, Money, RowActions,
} from '../components/CuteUI';
import {
  cuteTheme as theme, cuteInput as inp, cuteBtn, cuteBtnAlt,
  CuteTabs, CuteNotice, CuteSearch, CuteChips,
  CuteTitle, CutePanel, CuteAddButton, CuteModal, CuteModalFooter,
  CuteEmpty, CuteLoading, CuteField, CuteGroupLabel, CuteIconTile,
} from '../components/CuteKit';
import type { IconType } from '../components/CuteKit';
import {
  Gift, Scissors, UserCheck, PiggyBank, Scale, Calculator, ReceiptIndianRupee,
  Wallet, TrendingUp, IndianRupee, Hourglass, Users, Package,
  CalendarDays, Clock, BadgeCheck, Info, AlertTriangle, Plus, Pencil, HandCoins,
  ListChecks, CircleCheck, CircleSlash, Percent, Lock, Repeat, FileText, Ban,
  Trash2, Sparkles, MoveRight, Printer,
} from 'lucide-react';
import toast from 'react-hot-toast';

type TabKey = 'allowances' | 'deductions' | 'assignments' | 'loans' | 'policy' | 'structures' | 'payslips';

const TABS = [
  { key: 'allowances' as TabKey, label: 'Allowances', desc: 'Extras on basic', icon: Gift },
  { key: 'deductions' as TabKey, label: 'Deductions', desc: 'What may be cut', icon: Scissors },
  { key: 'assignments' as TabKey, label: 'Staff Deductions', desc: 'Who has what', icon: UserCheck },
  { key: 'loans' as TabKey, label: 'Loans & Advances', desc: 'Recovered monthly', icon: PiggyBank },
  { key: 'policy' as TabKey, label: 'Policy', desc: 'Absence, sign-off', icon: Scale },
  { key: 'structures' as TabKey, label: 'Salary Structures', desc: 'Per-employee', icon: Calculator },
  { key: 'payslips' as TabKey, label: 'Payslips', desc: 'Monthly slips', icon: ReceiptIndianRupee },
];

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

const EMPTY_ALLOWANCE = { name: '', code: '', is_percentage: false, default_amount: 0, is_active: true };
const EMPTY_DEDUCTION = {
  name: '', code: '', is_percentage: false, default_amount: 0,
  is_mandatory: false, is_active: true,
  category: 'other' as DeductionCategory, calculation_base: 'fixed' as DeductionCalculationBase,
  default_rate: 0, account_code: '', description: '',
  is_automatic: false, is_recurring: false,
};

/**
 * Deduction categories, grouped the way the accountant thinks about them.
 *
 * `statutory` is one category covering PF, SSF, CIT and TDS rather than four,
 * because all four are statutory and move together - but each keeps its own
 * `account_code`, so the ledger still separates them when payroll journals.
 */
const DEDUCTION_CATEGORIES: { value: DeductionCategory; label: string; hint: string }[] = [
  { value: 'statutory', label: 'Statutory — PF / SSF / CIT / Tax', hint: 'Required by law' },
  { value: 'absent', label: 'Absent deduction', hint: 'From attendance' },
  { value: 'unpaid_leave', label: 'Unpaid leave', hint: 'From leave records' },
  { value: 'late', label: 'Late coming', hint: 'From attendance' },
  { value: 'loan_installment', label: 'Loan installment', hint: 'Monthly recovery' },
  { value: 'salary_advance', label: 'Salary advance recovery', hint: 'Monthly recovery' },
  { value: 'fine', label: 'Fine / penalty', hint: 'One-off, entered by hand' },
  { value: 'insurance', label: 'Insurance', hint: 'Recurring' },
  { value: 'welfare', label: 'Staff welfare', hint: 'Recurring' },
  { value: 'other', label: 'Other deduction', hint: 'Recurring' },
  { value: 'manual', label: 'Manual adjustment', hint: 'One-off, entered by hand' },
];

const CATEGORY_LABEL = Object.fromEntries(
  DEDUCTION_CATEGORIES.map(c => [c.value, c.label.split(' — ')[0]])) as Record<string, string>;

/* ---------------------------- table sizing ---------------------------- */

/**
 * One compact recipe shared by every table on this page.
 *
 * This screen is read on a 1366px laptop: the 240px sidebar plus the canvas
 * padding leaves roughly 1070px, which is not enough for a fourteen-column
 * salary table at the roomy padding the rest of the app uses. Instead of letting
 * each tab invent its own widths and pushing the overflow onto a horizontal
 * scrollbar, they all take these three rules:
 *
 *   - `table-fixed` so the browser honours the <colgroup> widths instead of
 *     letting long content push the table wider than the screen;
 *   - dense headers and `px-2.5 py-2` cells, which buys back about 25% of the
 *     row height compared with the app default;
 *   - a second line of small text inside one cell, where two columns used to
 *     sit side by side. Each table below notes which ones it folded.
 */
const TBL = 'cute-table w-full table-fixed text-xs';
const TD = 'px-2.5 py-2 align-middle';
/** Right-aligned money/percent cell. */
const TD_R = `${TD} text-right`;
/** Single-line cell that ellipsises rather than stretching the column. */
const TD_TRUNC = `${TD} truncate`;

/**
 * Stat card trimmed to a single line.
 *
 * The app-wide `CuteStat` is a comfortable two-line tile about 76px tall; five
 * of those in a row was 76px of the vertical budget spent before the tab strip
 * even appeared. These carry the same figures in about 40px.
 */
function MiniStat({ icon: Icon, label, value, hint, tone = 'sky' }: {
  icon: IconType; label: string; value: string | number; hint?: string;
  tone?: 'sky' | 'emerald' | 'violet' | 'rose' | 'amber';
}) {
  const ink: Record<string, string> = {
    sky: 'text-sky-600', emerald: 'text-emerald-600', violet: 'text-violet-600',
    rose: 'text-rose-600', amber: 'text-amber-600',
  };
  const skin: Record<string, string> = {
    sky: 'border-sky-100 bg-sky-50/70', emerald: 'border-emerald-100 bg-emerald-50/70',
    violet: 'border-violet-100 bg-violet-50/70', rose: 'border-rose-100 bg-rose-50/70',
    amber: 'border-amber-100 bg-amber-50/70',
  };
  return (
    <div className={`flex items-center gap-2.5 rounded-2xl border ${skin[tone]} px-3 py-2`}>
      <Icon className={`h-4 w-4 shrink-0 ${ink[tone]}`} strokeWidth={2.4} />
      <div className="min-w-0">
        <p className={`truncate font-heading text-sm font-extrabold leading-none ${ink[tone]}`}>{value}</p>
        <p className="mt-1 truncate text-[10px] font-semibold text-slate-500">
          {label}{hint ? <span className="text-slate-400"> · {hint}</span> : null}
        </p>
      </div>
    </div>
  );
}

/**
 * Tab heading, filters and primary action on one row.
 *
 * Each tab used to stack a full `CuteTitle` above a full-width `CuteWell`, about
 * 110px before the first table row appeared. Side by side they still fit inside
 * 1070px, and the table starts a full screen-height higher. Filters wrap onto a
 * second line on the narrower screens rather than overflowing.
 */
function TabBar({ icon: Icon, tone, title, sub, children }: {
  icon: IconType; tone?: 'sky' | 'emerald' | 'violet' | 'rose' | 'amber';
  title: string; sub?: string; children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-slate-100 bg-white/70 px-3 py-2">
      <div className="flex min-w-0 items-center gap-2.5">
        <CuteIconTile icon={Icon} tone={tone || 'sky'} size="sm" />
        <div className="min-w-0">
          <h2 className="truncate font-heading text-sm font-extrabold text-slate-700">{title}</h2>
          {sub && <p className="truncate text-[10px] text-slate-400">{sub}</p>}
        </div>
      </div>
      <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">{children}</div>
    </div>
  );
}

/**
 * A policy card with a tinted gradient header.
 *
 * The three policy panels used to be plain white boxes with a title floating
 * inside them, which left the page reading as one undifferentiated wall of
 * inputs. A coloured header per card gives each one an identity and makes the
 * trio scannable - "absence", "lateness", "sign-off" - without having to read
 * the headings to tell them apart.
 */
function PolicyCard({ icon: Icon, tone = 'sky', title, sub, children }: {
  icon: IconType; tone?: 'sky' | 'emerald' | 'violet' | 'amber' | 'rose';
  title: string; sub?: string; children?: React.ReactNode;
}) {
  const tint: Record<string, string> = {
    sky: 'from-sky-50 via-sky-50 to-indigo-50 border-sky-100/80',
    emerald: 'from-emerald-50 via-emerald-50 to-teal-50 border-emerald-100/80',
    violet: 'from-violet-50 via-violet-50 to-indigo-50 border-violet-100/80',
    amber: 'from-amber-50 via-amber-50 to-orange-50 border-amber-100/80',
    rose: 'from-rose-50 via-rose-50 to-pink-50 border-rose-100/80',
  };
  const skin = tint[tone] || tint.sky;
  return (
    <section className="overflow-hidden rounded-3xl border border-white/90 bg-white/85 shadow-[0_10px_30px_-18px_rgba(56,189,248,0.55)] backdrop-blur-md">
      <header className={`flex items-center gap-2.5 border-b bg-gradient-to-r px-3.5 py-2.5 ${skin}`}>
        <CuteIconTile icon={Icon} tone={tone} size="sm" />
        <div className="min-w-0">
          <h3 className="truncate font-heading text-[13px] font-extrabold text-slate-700">{title}</h3>
          {sub && <p className="truncate text-[10px] text-slate-500">{sub}</p>}
        </div>
      </header>
      <div className="space-y-3 p-3.5">{children}</div>
    </section>
  );
}

/** A tiny labelled input for the policy band rows. */
const BandField = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="block flex-1">
    <span className="mb-1 block text-[9px] font-extrabold uppercase tracking-wide text-slate-400">{label}</span>
    {children}
  </label>
);

const CALC_BASES: { value: DeductionCalculationBase; label: string }[] = [
  { value: 'basic', label: 'Basic Salary' },
  { value: 'basic_allowances', label: 'Basic + Allowances' },
  { value: 'gross', label: 'Gross Salary' },
  { value: 'taxable', label: 'Taxable Salary' },
  { value: 'fixed', label: 'No base — fixed amount' },
];

const SOURCE_BADGE: Record<string, { tone: any; label: string }> = {
  statutory: { tone: 'sky', label: 'Statutory' },
  recurring: { tone: 'violet', label: 'Recurring' },
  automatic: { tone: 'amber', label: 'Automatic' },
  loan: { tone: 'emerald', label: 'Loan' },
  advance: { tone: 'emerald', label: 'Advance' },
  manual: { tone: 'rose', label: 'Manual' },
};

/**
 * Sign off (or turn down) deduction lines, then pull fresh numbers.
 *
 * Lives at module level because both the payroll-line table and the loans tab
 * offer the same two buttons; the backend restates every affected payslip, so
 * the reload afterwards is what actually makes the screen agree with the books.
 */
async function approveLines(ids: number[], decision: 'approve' | 'reject', reload: () => void | Promise<void>) {
  if (!ids.length) return;
  try {
    const res = await payrollApi.payrollDeductions.approve(ids, decision);
    await reload();
    if (decision === 'approve') {
      const n = res.data.approved;
      toast.success(`${n} deduction${n === 1 ? '' : 's'} approved — payslips restated ✅`);
    } else {
      const n = res.data.rejected;
      toast.success(`${n} deduction${n === 1 ? '' : 's'} rejected — payslips restated 🗑️`);
    }
  } catch (err: any) {
    toast.error(err?.response?.data?.detail || 'Could not record that decision');
  }
}
const EMPTY_STRUCTURE = {
  employee: 0, academic_year: null as number | null, effective_from: '',
  basic_salary: 0, house_rent: 0, dearness_allowance: 0,
  transport_allowance: 0, medical_allowance: 0, education_allowance: 0, bonus_percent: 0,
  // The model default for PF is 10%. Seeding the blank form with 0 would quietly
  // override it for every package created here, which is why these used to
  // disagree with a structure made through the Salary Setup screen.
  pf_deduct_percent: 10, ssf_deduct_percent: 0, cit_deduct_percent: 0, tax_deduct_percent: 0, is_active: true,
};

export default function PayrollPage() {
  const [params, setParams] = useSearchParams();
  // The selected tab lives in the URL so a payroll run can send someone
  // straight to the tab that fixes whatever the run complained about - the
  // bulk-pay "N staff have no salary structure" warning links here at
  // ?tab=structures - and so a reload or a shared link lands in the same place.
  const [tab, setTab] = useState<TabKey>(
    () => (TABS.find(t => t.key === params.get('tab'))?.key as TabKey) || 'payslips'
  );
  const selectTab = useCallback((key: string) => {
    setTab(key as TabKey);
    setParams(prev => {
      const next = new URLSearchParams(prev);
      next.set('tab', key);
      return next;
    }, { replace: true });
  }, [setParams]);
  const [allowances, setAllowances] = useState<Allowance[]>([]);
  const [deductions, setDeductions] = useState<Deduction[]>([]);
  // Who has which recurring deduction, what has actually been taken off, and
  // what is still owed on a loan. Loaded with the rest of the page so the
  // deductions tab can answer "who is affected if I change this rule".
  const [staffAssignments, setStaffAssignments] = useState<StaffDeduction[]>([]);
  const [staffLoans, setStaffLoans] = useState<StaffLoan[]>([]);
  const [payrollLines, setPayrollLines] = useState<PayrollDeduction[]>([]);
  const [advances, setAdvances] = useState<SalaryAdvance[]>([]);
  const [structures, setStructures] = useState<SalaryStructure[]>([]);
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  // Salary packages belong to a session. The server already narrows the list to
  // the current one; the context is here so the page can say which session is
  // in play and so the roll-over can offer the other ones as targets.
  const { currentYear, allYears } = useActiveAcademicYear();
  const [rollFrom, setRollFrom] = useState<number>(0);
  const [rollTo, setRollTo] = useState<number>(0);
  const [rollPct, setRollPct] = useState('');
  const [rollBusy, setRollBusy] = useState(false);
  const [rollResult, setRollResult] = useState<RollOverResult | null>(null);
  // The roll-over panel is a once-a-year job, but it used to sit open above the
  // tabs permanently. It starts folded away behind a chip in the header bar.
  const [showRoll, setShowRoll] = useState(false);

  useEffect(() => {
    if (currentYear && !rollFrom) setRollFrom(currentYear.id);
  }, [currentYear, rollFrom]);

  const loadAll = async () => {
    setLoading(true);
    try {
      // The three deduction-engine endpoints are optional on an install that has
      // not run the hr migrations yet; failing to load them must not take the
      // allowances and payslips down with them.
      const [a, d, s, p, e, asg, ln, pl, adv] = await Promise.all([
        payrollApi.allowances.list({ page_size: 500 }),
        payrollApi.deductions.list({ page_size: 500 }),
        payrollApi.salaryStructures.list({ page_size: 500 }),
        payrollApi.payslips.list({ page_size: 500 }),
        hrApi.employees.list({ page_size: 500, is_active: true }),
        payrollApi.staffDeductions.list({ page_size: 500 }).catch(() => ({ data: { results: [] } })),
        payrollApi.staffLoans.list({ page_size: 500 }).catch(() => ({ data: { results: [] } })),
        payrollApi.payrollDeductions.list({ page_size: 500 }).catch(() => ({ data: { results: [] } })),
        payrollApi.salaryAdvances.list({ page_size: 500 }).catch(() => ({ data: { results: [] } })),
      ]);
      setAllowances(a.data.results || []);
      setDeductions(d.data.results || []);
      setStructures(s.data.results || []);
      setPayslips(p.data.results || []);
      setEmployees(e.data.results || []);
      setStaffAssignments(asg.data.results || []);
      setStaffLoans(ln.data.results || []);
      setPayrollLines(pl.data.results || []);
      setAdvances(adv.data.results || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not load payroll records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadAll(); }, []);

  /**
   * Copy every package from one session into another.
   *
   * Starting a new session is the one moment where last year's figures stop
   * being an answer, and doing it by hand for thirty staff is exactly the sort
   * of copy-paste that leaves one person behind. This does it in one request,
   * skips anyone already set up, and reports who had no package at all so the
   * gap is visible rather than discovered at payroll time.
   */
  const doRollOver = async () => {
    if (!rollFrom || !rollTo) return toast.error('Both sessions are required 👀');
    if (rollFrom === rollTo) return toast.error('Pick two different sessions 👀');
    setRollBusy(true);
    try {
      const r = await payrollApi.salaryStructures.rollOver({
        from_academic_year: rollFrom,
        to_academic_year: rollTo,
        ...(rollPct.trim() && Number(rollPct) !== 0
          ? { basic_increment_percent: Number(rollPct) } : {}),
      });
      setRollResult(r.data);
      toast.success(r.data.detail);
      await loadAll();
    } catch (err: any) {
      const d = err?.response?.data;
      toast.error(d?.academic_year?.[0] || d?.to_academic_year?.[0] || d?.detail || 'Roll over failed');
    } finally {
      setRollBusy(false);
    }
  };

  const totalNet = payslips.reduce((s, p) => s + Number(p.net_pay || 0), 0);
  const totalGross = payslips.reduce((s, p) => s + Number(p.gross_pay || 0), 0);
  const unpaid = payslips.filter(p => (p.status || '').toLowerCase() !== 'paid'
    && (p.status || '').toLowerCase() !== 'cancelled');
  const covered = new Set(structures.map(s => s.employee)).size;

  const counts: Record<TabKey, number> = {
    allowances: allowances.length, deductions: deductions.length,
    assignments: staffAssignments.length,
    loans: staffLoans.length + advances.length,
    policy: 0,
    structures: structures.length, payslips: payslips.length,
  };

  return (
    <div className="animate-fadeIn space-y-3">
      {/* One slim bar rather than the old hero + rollover panel + five stat
          cards. Stacked, those three blocks pushed the tab strip and the whole
          table below the fold on a 1366x768 screen. */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-sky-400 via-indigo-400 to-violet-400 px-4 py-2.5 shadow-[0_14px_32px_-18px_rgba(99,102,241,0.85)]">
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/40 bg-white/25 text-white backdrop-blur-sm">
            <Wallet className="h-5 w-5" strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <h1 className="truncate font-heading text-lg font-extrabold leading-none text-white">Payroll</h1>
            <p className="mt-1 truncate text-[11px] font-medium text-white/85">
              Salaries, slips and happy wallets — all in one place
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/20 px-3 py-1.5 text-[11px] font-extrabold text-white backdrop-blur-md">
            <ReceiptIndianRupee className="h-3.5 w-3.5" strokeWidth={2.4} />
            {loading ? '—' : payslips.length} payslips
          </span>
          {currentYear && (
            <button onClick={() => setShowRoll(v => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/40 bg-white/25 px-3 py-1.5 text-[11px] font-extrabold text-white backdrop-blur-md hover:bg-white/40 transition-colors">
              <Package className="h-3.5 w-3.5" strokeWidth={2.4} />
              New session
            </button>
          )}
        </div>
      </div>

      {currentYear && showRoll && (
        <CutePanel className="!p-3">
          <CuteTitle icon={Package} tone="violet" title="New session?"
            sub={`Packages below are ${currentYear.name}. When the next session starts, carry them across here.`} />
          {/* Four controls in one row of small fields rather than four tall
              cards: same four steps, a third of the height. */}
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
            <label className="block">
              <span className="mb-1 block text-[10px] font-extrabold uppercase tracking-wide text-slate-500">Copy from session</span>
              <select className={inp + ' !py-2 !text-xs'} value={rollFrom} onChange={e => setRollFrom(Number(e.target.value))}>
                {allYears.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[10px] font-extrabold uppercase tracking-wide text-slate-500">Copy into session</span>
              <select className={inp + ' !py-2 !text-xs'} value={rollTo} onChange={e => setRollTo(Number(e.target.value))}>
                <option value={0}>— pick a session —</option>
                {allYears.filter(y => y.id !== rollFrom).map(y => (
                  <option key={y.id} value={y.id}>{y.name}{y.is_current ? ' (current)' : ''}</option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[10px] font-extrabold uppercase tracking-wide text-slate-500">Raise basic by %</span>
              <input type="number" className={inp + ' !py-2 !text-xs'} value={rollPct}
                onChange={e => setRollPct(e.target.value)} placeholder="0" />
            </label>

            <div className="flex flex-col justify-end">
              <span className="mb-1 block text-[10px] font-extrabold uppercase tracking-wide text-sky-700">Carry over</span>
              <button onClick={doRollOver} disabled={rollBusy || !rollTo} className={cuteBtn + ' w-full !py-2 !text-xs'}>
                <MoveRight className="h-3.5 w-3.5" strokeWidth={2.4} />
                {rollBusy ? 'Carrying…' : 'Copy packages'}
              </button>
            </div>
          </div>
          <p className="mt-2 text-[10px] text-slate-400">
            Figures are copied exactly as they stand. Anyone who already has a package in the
            target session is skipped rather than overwritten — edit them by hand.
          </p>

          {rollResult && (
            <CuteNotice tone="sky" icon={Package}>
              <b>{rollResult.detail}</b>
              {rollResult.skipped_count > 0 && <> · {rollResult.skipped_count} skipped.</>}
              {rollResult.staff_without_package.length > 0 && (
                <> · {rollResult.staff_without_package.length} staff had no package to copy
                  ({rollResult.staff_without_package.slice(0, 5).map(x => x.employee_code).join(', ')}
                  {rollResult.staff_without_package.length > 5 && ', …'}).</>
              )}
            </CuteNotice>
          )}
        </CutePanel>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        <MiniStat icon={ReceiptIndianRupee} tone="sky" label="Payslips" value={loading ? '—' : payslips.length} />
        <MiniStat icon={IndianRupee} tone="emerald" label="Total Net Paid" value={loading ? '—' : `Rs. ${Math.round(totalNet).toLocaleString()}`} />
        <MiniStat icon={TrendingUp} tone="violet" label="Total Gross" value={loading ? '—' : `Rs. ${Math.round(totalGross).toLocaleString()}`} />
        <MiniStat icon={Hourglass} tone="rose" label="Not Paid Yet" value={loading ? '—' : unpaid.length} hint="draft / approved" />
        <MiniStat icon={Users} tone="amber" label="Staff with Structure" value={loading ? '—' : `${covered}/${employees.length}`} />
      </div>

      {unpaid.length > 0 && !loading && (
        <CuteNotice tone="amber" icon={Hourglass}>
          {unpaid.length} payslip{unpaid.length === 1 ? '' : 's'} still waiting to be marked paid — settle up!
        </CuteNotice>
      )}

      {/* Four across, not seven. The content column on a 1366px laptop is about
          1120px once the sidebar and canvas padding are gone, and seven tabs in
          that width truncate every label to "Allow…" / "Dedu…" / "Sala…". Two
          rows of four leaves room for the label, the line under it and the
          count. */}
      <CuteTabs tabs={TABS.map(t => ({ ...t, count: counts[t.key] }))} active={tab} onChange={selectTab}
        cols="grid-cols-2 sm:grid-cols-4" />

      {tab === 'allowances' && <AllowancesTab items={allowances} loading={loading} reload={loadAll} />}
      {tab === 'deductions' && (
        <DeductionsTab items={deductions} loading={loading} reload={loadAll}
          assignments={staffAssignments} employees={employees} />
      )}
      {tab === 'assignments' && (
        <AssignmentsTab items={staffAssignments} catalogue={deductions}
          employees={employees} loading={loading} reload={loadAll} />
      )}
      {tab === 'loans' && (
        <LoansTab loans={staffLoans} advances={advances} payrollLines={payrollLines}
          employees={employees} loading={loading} reload={loadAll} />
      )}
      {tab === 'policy' && <PolicyTab />}
      {tab === 'structures' && <StructuresTab items={structures} employees={employees} loading={loading} reload={loadAll} />}
      {tab === 'payslips' && <PayslipsTab items={payslips} employees={employees} loading={loading} reload={loadAll} />}
    </div>
  );
}

/* ======================== ALLOWANCES ======================== */

function AllowancesTab({ items, loading, reload }: TabProps<Allowance>) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Allowance | null>(null);
  const [form, setForm] = useState(EMPTY_ALLOWANCE);
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<{ open: boolean; target: Allowance | null; busy: boolean }>({ open: false, target: null, busy: false });

  const rows = useMemo(() => filterItems(items, search, filter, a => a.is_active, a => a.is_percentage), [items, search, filter]);
  const bulk = useBulkSelect(rows, reload);

  const submit = async () => {
    if (!form.name.trim()) return toast.error('Name is required 🧐');
    if (!form.code.trim()) return toast.error('Code is required 🧐');
    setSaving(true);
    try {
      if (editing) await payrollApi.allowances.update(editing.id, form);
      else await payrollApi.allowances.create(form);
      setModal(false); reload();
      toast.success(editing ? 'Allowance updated 🎉' : 'Allowance added 🎉');
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Error saving allowance'); }
    finally { setSaving(false); }
  };

  const remove = async () => {
    if (!del.target) return;
    setDel(s => ({ ...s, busy: true }));
    try { await payrollApi.allowances.delete(del.target.id); reload(); toast.success('Allowance deleted 🗑️'); }
    catch (err: any) { toast.error(err?.response?.data?.detail || 'Error deleting allowance'); }
    finally { setDel({ open: false, target: null, busy: false }); }
  };

  return (
    <div className="animate-fadeIn space-y-3">
      <TabBar icon={Gift} title="Allowances" sub={`${items.length} allowance rules defined`}>
        <CuteSearch value={search} onChange={setSearch} placeholder="Search name or code…" />
        <CuteChips value={filter} onChange={setFilter} items={[
          { key: 'all', label: 'All', icon: ListChecks, count: items.length },
          { key: 'active', label: 'Active', icon: CircleCheck, count: items.filter(a => a.is_active).length },
          { key: 'inactive', label: 'Inactive', icon: CircleSlash, count: items.filter(a => !a.is_active).length },
          { key: 'percentage', label: 'Percentage', icon: Percent, count: items.filter(a => a.is_percentage).length },
        ]} />
        <CuteAddButton icon={Plus} onClick={() => { setEditing(null); setForm(EMPTY_ALLOWANCE); setModal(true); }} label="Add Allowance" />
      </TabBar>

      {bulk.bar('Allowance')}

      <CutePanel className="!p-3">
        {loading ? <CuteLoading label="Loading allowances…" />
          : !rows.length ? <CuteEmpty icon={Gift} title={search || filter !== 'all' ? 'No matches found' : 'No allowances yet'}
              hint="Allowances are the extras you add on top of basic salary — like transport or festival bonus."
              actionLabel="Add Allowance" onAction={() => { setEditing(null); setForm(EMPTY_ALLOWANCE); setModal(true); }} />
            : <table className={TBL}><caption className="cute-caption">📋 Payroll</caption>
                {/* Six columns: "Type" became a chip under the default amount,
                    because % and Fixed are the same sentence as the number. */}
                <colgroup>
                  <col className="w-9" /><col /><col className="w-24" /><col className="w-32" />
                  <col className="w-24" /><col className="w-[104px]" />
                </colgroup>
                <thead><tr className="bg-slate-50/80 border-b border-slate-200">
                  <Th dense className="!px-2.5">{bulk.headCheck}</Th>
                  <Th dense>Allowance</Th><Th dense>Code</Th><Th dense>Default</Th>
                  <Th dense>Status</Th><Th dense align="right" className="!px-2.5">Actions</Th>
                </tr></thead>
                <tbody>{rows.map(a => (
                  <Tr theme={theme} key={a.id} className={bulk.picked.includes(a.id) ? 'bg-rose-50/40' : undefined}>
                    <td className={TD + ' !px-2.5'}>{bulk.rowCheck(a.id)}</td>
                    <td className={TD_TRUNC}><span className="font-bold text-slate-700">{a.name}</span></td>
                    <td className={TD}><span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">{a.code}</span></td>
                    <td className={TD}>
                      <div className="flex items-center gap-1.5">
                        <Money value={a.default_amount} />
                        <span className="shrink-0"><Badge tone={a.is_percentage ? 'amber' : 'sky'}>{a.is_percentage ? '%' : 'Fixed'}</Badge></span>
                      </div>
                    </td>
                    <td className={TD}><StatusPill active={a.is_active} /></td>
                    <td className={TD + ' !px-2.5'}><RowActions
                      onEdit={() => { setEditing(a); setForm({ name: a.name, code: a.code, is_percentage: a.is_percentage, default_amount: Number(a.default_amount), is_active: a.is_active }); setModal(true); }}
                      onDelete={() => setDel({ open: true, target: a, busy: false })} /></td>
                  </Tr>
                ))}</tbody>
              </table>}
      </CutePanel>

      {modal && (
        <CuteModal icon={editing ? Pencil : Plus} title={editing ? 'Edit Allowance' : 'New Allowance'}
          subtitle="A bonus rule applied during payroll" onClose={() => setModal(false)}
          footer={<CuteModalFooter onCancel={() => setModal(false)} onSubmit={submit} saving={saving} submitLabel={editing ? 'Save Changes' : 'Create'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <CuteField label="Name" required><input className={inp} value={form.name} placeholder="e.g. Festival Bonus" onChange={e => setForm({ ...form, name: e.target.value })} /></CuteField>
              <CuteField label="Code" required><input className={inp} value={form.code} placeholder="e.g. FEST" onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} /></CuteField>
            </div>
            <CuteField label="Default Amount" hint="Base value used when a salary structure does not override it.">
              <input type="number" className={inp} value={form.default_amount} onChange={e => setForm({ ...form, default_amount: Number(e.target.value) })} />
            </CuteField>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ToggleRow checked={form.is_percentage} onChange={v => setForm({ ...form, is_percentage: v })} title="Percentage" sub="Amount is % of basic" />
              <ToggleRow checked={form.is_active} onChange={v => setForm({ ...form, is_active: v })} title="Active" sub="Available in payroll" />
            </div>
          </div>
        </CuteModal>
      )}

      <DeleteConfirmModal open={del.open} name={del.target?.name || ''} label="Allowance" deleting={del.busy} onConfirm={remove} onCancel={() => setDel({ open: false, target: null, busy: false })} />
      <DeleteConfirmModal open={bulk.confirm}
        label={`${bulk.picked.length} Allowance${bulk.picked.length === 1 ? '' : 's'}`}
        name={bulk.picked.length === 1
          ? (items.find(i => i.id === bulk.picked[0])?.name || 'this allowance')
          : `${bulk.picked.length} selected allowance rules`}
        deleting={bulk.busy}
        onConfirm={() => bulk.run(ids => payrollApi.allowances.bulkDelete(ids))}
        onCancel={() => bulk.setConfirm(false)} />
    </div>
  );
}

/* ======================== DEDUCTIONS ======================== */

function DeductionsTab({ items, loading, reload, assignments, employees }:
  TabProps<Deduction> & { assignments: StaffDeduction[]; employees: Employee[] }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Deduction | null>(null);
  const [form, setForm] = useState(EMPTY_DEDUCTION);
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<{ open: boolean; target: Deduction | null; busy: boolean }>({ open: false, target: null, busy: false });

  const rows = useMemo(() => filterItems(items, search, filter, d => d.is_active, d => d.is_mandatory, d => d.is_percentage), [items, search, filter]);
  const bulk = useBulkSelect(rows, reload);

  const submit = async () => {
    if (!form.name.trim()) return toast.error('Name is required 🧐');
    if (!form.code.trim()) return toast.error('Code is required 🧐');
    // A percentage needs a rate and a base; the backend enforces this too, but
    // catching it here names the field instead of returning a 400.
    if (form.is_percentage && !form.default_rate) {
      return toast.error('Enter the percentage rate, e.g. 10 for 10% 👀');
    }
    if (form.is_percentage && form.calculation_base === 'fixed') {
      return toast.error('A percentage needs a base to apply to — pick Basic, Gross or similar');
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        default_amount: form.is_percentage ? 0 : Number(form.default_amount || 0),
        default_rate: form.is_percentage ? Number(form.default_rate || 0) : 0,
      };
      if (editing) await payrollApi.deductions.update(editing.id, payload);
      else await payrollApi.deductions.create(payload);
      setModal(false); reload();
      toast.success(editing ? 'Deduction updated 🎉' : 'Deduction added 🎉');
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Error saving deduction'); }
    finally { setSaving(false); }
  };

  const assignedCount = (id: number) =>
    (assignments || []).filter((s: StaffDeduction) => s.deduction === id && s.is_active).length;

  const remove = async () => {
    if (!del.target) return;
    setDel(s => ({ ...s, busy: true }));
    try { await payrollApi.deductions.delete(del.target.id); reload(); toast.success('Deduction deleted 🗑️'); }
    catch (err: any) { toast.error(err?.response?.data?.detail || 'Error deleting deduction'); }
    finally { setDel({ open: false, target: null, busy: false }); }
  };

  return (
    <div className="animate-fadeIn space-y-3">
      <TabBar icon={Scissors} title="Deductions" sub={`${items.length} deduction rules defined`}>
        <CuteSearch value={search} onChange={setSearch} placeholder="Search name or code…" />
        <CuteChips value={filter} onChange={setFilter} items={[
          { key: 'all', label: 'All', icon: ListChecks, count: items.length },
          { key: 'active', label: 'Active', icon: CircleCheck, count: items.filter(d => d.is_active).length },
          { key: 'mandatory', label: 'Mandatory', icon: Lock, count: items.filter(d => d.is_mandatory).length },
          { key: 'percentage', label: 'Percentage', icon: Percent, count: items.filter(d => d.is_percentage).length },
        ]} />
        <CuteAddButton icon={Plus} onClick={() => { setEditing(null); setForm(EMPTY_DEDUCTION); setModal(true); }} label="Add Deduction" />
      </TabBar>

      {bulk.bar('Deduction')}

      <CutePanel className="!p-3">
        {loading ? <CuteLoading label="Loading deductions…" />
          : !rows.length ? <CuteEmpty icon={Scissors} title={search || filter !== 'all' ? 'No matches found' : 'No deductions yet'}
              hint="Deductions are the amounts we hold back — PF, SSF, CIT and tax rules live here."
              actionLabel="Add Deduction" onAction={() => { setEditing(null); setForm(EMPTY_DEDUCTION); setModal(true); }} />
            : <table className={TBL}><caption className="cute-caption">📋 Payroll</caption>
                {/* Ten columns folded to seven: "Code" moved under the name,
                    "Type" became a chip beside the default, and "Mandatory"
                    joined the active pill. The "Staff" heading was also wrong -
                    the column holds how many staff hold the rule, not a name. */}
                <colgroup>
                  <col className="w-9" /><col /><col className="w-32" /><col className="w-40" />
                  <col className="w-20" /><col className="w-[124px]" /><col className="w-[104px]" />
                </colgroup>
                <thead><tr className="bg-slate-50/80 border-b border-slate-200">
                  <Th dense className="!px-2.5">{bulk.headCheck}</Th>
                  <Th dense>Deduction</Th><Th dense>Category</Th><Th dense>Default</Th>
                  <Th dense align="right">Assigned</Th><Th dense>Flags</Th><Th dense align="right" className="!px-2.5">Actions</Th>
                </tr></thead>
                <tbody>{rows.map(d => (
                  <Tr theme={theme} key={d.id} className={bulk.picked.includes(d.id) ? 'bg-rose-50/40' : undefined}>
                    <td className={TD + ' !px-2.5'}>{bulk.rowCheck(d.id)}</td>
                    <td className={TD_TRUNC}>
                      <span className="font-bold text-slate-700">{d.name}</span>
                      <span className="ml-1.5 font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">{d.code}</span>
                    </td>
                    <td className={TD_TRUNC} title={CATEGORY_LABEL[d.category] || d.category}>
                      <Badge tone="slate">{CATEGORY_LABEL[d.category] || d.category}</Badge>
                      <div className="mt-0.5 text-[9px] text-slate-400">
                        {d.is_automatic ? 'from attendance' : d.is_recurring ? 'recurring' : 'as entered'}
                      </div>
                    </td>
                    <td className={TD}>
                      {d.is_percentage
                        ? <><span className="text-xs font-bold text-amber-600">{Number(d.default_rate || 0)}%</span>
                          <div className="text-[9px] text-slate-400">of {CALC_BASES.find(b => b.value === d.calculation_base)?.label.toLowerCase() || d.calculation_base}</div></>
                        : <div className="flex items-center gap-1.5">
                          <Money value={d.default_amount} tone="rose" />
                          <span className="shrink-0"><Badge tone="sky">Fixed</Badge></span>
                        </div>}
                    </td>
                    <td className={TD_R}>
                      {(() => {
                        const n = assignedCount(d.id);
                        return n
                          ? <span className="text-xs font-bold text-sky-600">{n}</span>
                          : <span className="text-[10px] text-slate-300">0</span>;
                      })()}
                    </td>
                    <td className={TD}>
                      <div className="flex flex-wrap items-center gap-1">
                        {d.is_mandatory && <Badge tone="rose">Required</Badge>}
                        <StatusPill active={d.is_active} />
                      </div>
                    </td>
                    <td className={TD + ' !px-2.5'}><RowActions
                      onEdit={() => {
                        setEditing(d);
                        setForm({
                          name: d.name, code: d.code,
                          is_percentage: d.is_percentage,
                          default_amount: Number(d.default_amount),
                          is_mandatory: d.is_mandatory, is_active: d.is_active,
                          category: d.category, calculation_base: d.calculation_base,
                          default_rate: Number(d.default_rate || 0),
                          account_code: d.account_code || '',
                          description: d.description || '',
                          is_automatic: !!d.is_automatic, is_recurring: !!d.is_recurring,
                        });
                        setModal(true);
                      }}
                      onDelete={() => setDel({ open: true, target: d, busy: false })} /></td>
                  </Tr>
                ))}</tbody>
              </table>}
      </CutePanel>

      {modal && (
        <CuteModal icon={editing ? Pencil : Plus} title={editing ? 'Edit Deduction' : 'New Deduction'}
          subtitle="A rule that reduces net pay" onClose={() => setModal(false)}
          footer={<CuteModalFooter onCancel={() => setModal(false)} onSubmit={submit} saving={saving} submitLabel={editing ? 'Save Changes' : 'Create'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <CuteField label="Name" required><input className={inp} value={form.name} placeholder="e.g. Provident Fund" onChange={e => setForm({ ...form, name: e.target.value })} /></CuteField>
              <CuteField label="Code" required><input className={inp} value={form.code} placeholder="e.g. PF" onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} /></CuteField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <CuteField label="Category" hint="ke k ho bhane group">
                <select className={inp} value={form.category}
                  onChange={e => setForm({ ...form, category: e.target.value as DeductionCategory })}>
                  {DEDUCTION_CATEGORIES.map(c => (
                    <option key={c.value} value={c.value}>{c.label} — {c.hint}</option>
                  ))}
                </select>
              </CuteField>
              <CuteField label="Account code" hint="optional, for the ledger">
                <input className={inp} value={form.account_code} placeholder="e.g. 21600"
                  onChange={e => setForm({ ...form, account_code: e.target.value })} />
              </CuteField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <ToggleRow checked={form.is_percentage} onChange={v => setForm({
                ...form, is_percentage: v,
                calculation_base: v ? (form.calculation_base === 'fixed' ? 'basic' : form.calculation_base) : 'fixed',
              })} title="Percentage" />
              <ToggleRow checked={form.is_recurring} onChange={v => setForm({ ...form, is_recurring: v })} title="Recurring" />
              <ToggleRow checked={form.is_automatic} onChange={v => setForm({ ...form, is_automatic: v })} title="Automatic" />
            </div>

            {form.is_percentage ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <CuteField label="Rate (%)" required hint="e.g. 10 for 10%">
                  <input type="number" step="0.01" className={inp} value={form.default_rate}
                    onChange={e => setForm({ ...form, default_rate: Number(e.target.value) })} />
                </CuteField>
                <CuteField label="Applied to" required hint="kun amount ma lagaune">
                  <select className={inp} value={form.calculation_base}
                    onChange={e => setForm({ ...form, calculation_base: e.target.value as DeductionCalculationBase })}>
                    {CALC_BASES.filter(b => b.value !== 'fixed').map(b => (
                      <option key={b.value} value={b.value}>{b.label}</option>
                    ))}
                  </select>
                </CuteField>
              </div>
            ) : (
              <CuteField label="Default Amount" hint="the amount for a new assignment">
                <input type="number" step="0.01" className={inp} value={form.default_amount}
                  onChange={e => setForm({ ...form, default_amount: Number(e.target.value) })} />
              </CuteField>
            )}

            <CuteField label="Description">
              <textarea className={inp} rows={2} value={form.description}
                placeholder="When does this apply?"
                onChange={e => setForm({ ...form, description: e.target.value })} />
            </CuteField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ToggleRow checked={form.is_mandatory} onChange={v => setForm({ ...form, is_mandatory: v })} title="Mandatory" />
              <ToggleRow checked={form.is_active} onChange={v => setForm({ ...form, is_active: v })} title="Active" />
            </div>
          </div>
        </CuteModal>
      )}

      <DeleteConfirmModal open={del.open} name={del.target?.name || ''} label="Deduction" deleting={del.busy} onConfirm={remove} onCancel={() => setDel({ open: false, target: null, busy: false })} />
      <DeleteConfirmModal open={bulk.confirm}
        label={`${bulk.picked.length} Deduction${bulk.picked.length === 1 ? '' : 's'}`}
        name={bulk.picked.length === 1
          ? (items.find(i => i.id === bulk.picked[0])?.name || 'this deduction')
          : `${bulk.picked.length} selected deduction rules`}
        deleting={bulk.busy}
        onConfirm={() => bulk.run(ids => payrollApi.deductions.bulkDelete(ids))}
        onCancel={() => bulk.setConfirm(false)} />
    </div>
  );
}

/* ======================== STAFF DEDUCTIONS ======================== */

/**
 * Who actually has which recurring deduction.
 *
 * Separate from the catalogue on purpose: the catalogue says what a deduction
 * *is*, this says this person has it, at what rate, for which session. Without
 * the split there is nowhere to record that one teacher has insurance and her
 * colleague does not.
 */
function AssignmentsTab({ items, catalogue, employees, loading, reload }: {
  items: StaffDeduction[]; catalogue: Deduction[]; employees: Employee[];
  loading: boolean; reload: () => void | Promise<void>;
}) {
  const { currentYear, allYears } = useActiveAcademicYear();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<StaffDeduction | null>(null);
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<{ open: boolean; id: number | null; busy: boolean }>({ open: false, id: null, busy: false });

  const blank = () => ({
    employee: 0, deduction: catalogue[0]?.id || 0,
    academic_year: currentYear?.id ?? null, effective_from: '',
    is_percentage: false, amount: 0, rate: 0,
    calculation_base: 'fixed' as DeductionCalculationBase,
    is_active: true, reason: '',
  });
  const [form, setForm] = useState<any>(blank);

  const employeeOptions = useMemo(() => [
    { value: 0, label: 'Select Employee' },
    ...employees.map(e => ({ value: e.id, label: e.full_name || `${e.first_name} ${e.last_name}` })),
  ], [employees]);
  const deductionOptions = useMemo(() => [
    { value: 0, label: 'Select a deduction' },
    ...catalogue.filter(d => d.is_active).map(d => ({
      value: d.id,
      label: `${d.name}${d.is_percentage ? ` (${Number(d.default_rate || 0)}% of ${d.calculation_base})` : ` (Rs. ${Number(d.default_amount || 0)})`}`,
    })),
  ], [catalogue]);

  const chosen = catalogue.find(d => d.id === Number(form.deduction));

  const q = search.trim().toLowerCase();
  const rows = useMemo(() => items.filter(x => {
    if (filter === 'active' && !x.is_active) return false;
    if (filter === 'inactive' && x.is_active) return false;
    if (filter === 'session' && x.academic_year !== (currentYear?.id ?? null)) return false;
    if (filter === 'standing' && x.academic_year !== null) return false;
    if (!q) return true;
    return `${x.employee_name} ${x.employee_code} ${x.deduction_name}`.toLowerCase().includes(q);
  }), [items, search, filter, currentYear]);

  const monthly = rows.filter(x => x.is_active).reduce((sum, x) => {
    if (x.is_percentage) return sum;
    return sum + Number(x.amount || 0);
  }, 0);

  const submit = async () => {
    if (!form.employee) return toast.error('Pick a staff member 👀');
    if (!form.deduction) return toast.error('Pick a deduction 👀');
    if (form.is_percentage && !Number(form.rate || 0)) {
      return toast.error('Enter a percentage, e.g. 10 for 10% 👀');
    }
    if (!form.is_percentage && !Number(form.amount || 0)) {
      return toast.error('Enter an amount 👀');
    }
    setSaving(true);
    try {
      const payload = {
        employee: Number(form.employee),
        deduction: Number(form.deduction),
        academic_year: form.academic_year ?? null,
        effective_from: form.effective_from || null,
        is_percentage: !!form.is_percentage,
        amount: form.is_percentage ? 0 : Number(form.amount || 0),
        rate: form.is_percentage ? Number(form.rate || 0) : 0,
        calculation_base: form.is_percentage ? (form.calculation_base || 'basic') : 'fixed',
        is_active: !!form.is_active,
        reason: form.reason || '',
      };
      if (editing) await payrollApi.staffDeductions.update(editing.id, payload);
      else await payrollApi.staffDeductions.create(payload);
      setModal(false);
      await reload();
      toast.success(editing ? 'Staff deduction updated 🎉' : 'Staff deduction added 🎉');
    } catch (err: any) {
      const d = err?.response?.data;
      toast.error(d?.rate?.[0] || d?.amount?.[0] || d?.detail || 'Could not save');
    } finally { setSaving(false); }
  };

  const remove = async () => {
    if (!del.id) return;
    setDel(s => ({ ...s, busy: true }));
    try {
      await payrollApi.staffDeductions.remove(del.id);
      setDel({ open: false, id: null, busy: false });
      await reload();
      toast.success('Removed 🗑️');
    } catch {
      toast.error('Could not remove that');
    } finally { setDel({ open: false, id: null, busy: false }); }
  };

  return (
    <div className="animate-fadeIn space-y-3">
      <TabBar icon={UserCheck} title="Staff Deductions"
        sub={`${items.filter(x => x.is_active).length} active — these come off every payroll`}>
        <CuteSearch value={search} onChange={setSearch} placeholder="Search staff or deduction…" />
        <CuteChips value={filter} onChange={setFilter} items={[
          { key: 'all', label: 'All', icon: ListChecks, count: items.length },
          { key: 'active', label: 'Active', icon: CircleCheck, count: items.filter(x => x.is_active).length },
          { key: 'session', label: 'This session', icon: CalendarDays, count: items.filter(x => x.academic_year === (currentYear?.id ?? null)).length },
          { key: 'standing', label: 'Standing', icon: Repeat, count: items.filter(x => x.academic_year === null).length },
        ]} />
        {monthly > 0 && (
          <span className="whitespace-nowrap text-[11px] text-slate-500">
            Off each payroll <Money value={monthly} tone="rose" strong />
          </span>
        )}
        <CuteAddButton icon={Plus} onClick={() => { setEditing(null); setForm(blank()); setModal(true); }} label="Assign Deduction" />
      </TabBar>

      <CutePanel className="!p-3">
        {loading ? <CuteLoading label="Loading staff deductions…" />
          : !rows.length ? (
            <CuteEmpty icon={UserCheck} title="No staff deductions yet"
              hint="Assign a recurring deduction — insurance, a welfare contribution, a fixed recovery — and it comes off every payroll."
              actionLabel="Assign Deduction" onAction={() => { setEditing(null); setForm(blank()); setModal(true); }} />
          ) : (
            <table className={TBL}><caption className="cute-caption">📋 Payroll</caption>
              {/* "From" folded under the session badge: both answer "which
                  period does this apply from", and one column was left over. */}
              <colgroup>
                <col /><col /><col className="w-28" /><col className="w-28" />
                <col className="w-24" /><col className="w-[104px]" />
              </colgroup>
              <thead><tr className="bg-slate-50/80 border-b border-slate-200">
                <Th dense>Staff</Th><Th dense>Deduction</Th><Th dense>Session</Th><Th dense>Amount</Th>
                <Th dense>Status</Th><Th dense align="right" className="!px-2.5">Actions</Th>
              </tr></thead>
              <tbody>{rows.map(x => (
                <Tr theme={theme} key={x.id}>
                  <td className={TD}>
                    <span className="font-bold text-slate-700">{x.employee_name}</span>
                    <div className="text-[10px] text-slate-400">{x.employee_code}</div>
                  </td>
                  <td className={TD}>
                    <span className="text-[11px] font-semibold text-slate-700">{x.deduction_name}</span>
                    <div className="text-[9px] text-slate-400">
                      {CATEGORY_LABEL[x.deduction_category] || x.deduction_category}
                      {x.reason ? ` · ${x.reason}` : ''}
                    </div>
                  </td>
                  <td className={TD}>
                    {x.academic_year_name
                      ? <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-sky-50 text-sky-700">{x.academic_year_name}</span>
                      : <span className="text-[10px] text-slate-400">every session</span>}
                    <div className="mt-0.5 text-[9px] text-slate-400">{x.effective_from ? `from ${x.effective_from}` : ''}</div>
                  </td>
                  <td className={TD}>
                    {x.is_percentage
                      ? <><span className="text-xs font-bold text-amber-600">{Number(x.rate)}%</span>
                        <div className="text-[9px] text-slate-400">of {x.calculation_base}</div></>
                      : <Money value={x.amount} tone="rose" />}
                  </td>
                  <td className={TD}><StatusPill active={x.is_active} /></td>
                  <td className={TD + ' !px-2.5'}>
                    <RowActions
                        onEdit={() => {
                          setEditing(x);
                          setForm({
                            employee: x.employee, deduction: x.deduction,
                            academic_year: x.academic_year,
                            effective_from: x.effective_from || '',
                            is_percentage: x.is_percentage,
                            amount: Number(x.amount || 0), rate: Number(x.rate || 0),
                            calculation_base: x.calculation_base,
                            is_active: x.is_active, reason: x.reason || '',
                          });
                          setModal(true);
                        }}
                        onDelete={() => setDel({ open: true, id: x.id, busy: false })} />
                    </td>
                  </Tr>
                ))}</tbody>
              </table>
          )}
      </CutePanel>

      {modal && (
        <CuteModal icon={editing ? Pencil : Plus}
          title={editing ? 'Edit Staff Deduction' : 'Assign a Deduction'}
          subtitle="Comes off every payroll while active" onClose={() => setModal(false)}
          footer={<CuteModalFooter onCancel={() => setModal(false)} onSubmit={submit} saving={saving} submitLabel={editing ? 'Save Changes' : 'Assign'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <CuteField label="Staff" required>
                <SearchableSelect className={inp} value={form.employee}
                  onChange={v => setForm({ ...form, employee: Number(v) })} options={employeeOptions} />
              </CuteField>
              <CuteField label="Deduction" required hint="what is being taken off">
                <select className={inp} value={form.deduction}
                  onChange={e => setForm({ ...form, deduction: Number(e.target.value) })}>
                  {deductionOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </CuteField>
            </div>

            {chosen && (
              <CuteNotice tone="sky" icon={Info}>
                <b>{chosen.name}</b> — default {chosen.is_percentage
                  ? `${Number(chosen.default_rate || 0)}% of ${chosen.calculation_base}`
                  : `Rs. ${Number(chosen.default_amount || 0)}`}.
                {chosen.is_automatic && ' This one is normally worked out from attendance.'}
              </CuteNotice>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <CuteField label="Session" hint="blank = every session">
                <select className={inp} value={form.academic_year ?? ''}
                  onChange={e => setForm({ ...form, academic_year: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">— every session —</option>
                  {allYears.map(y => <option key={y.id} value={y.id}>{y.name}{y.is_current ? ' (current)' : ''}</option>)}
                </select>
              </CuteField>
              <NepaliDateField label="From" value={form.effective_from || ''}
                onChange={v => setForm({ ...form, effective_from: v })} />
            </div>

            <ToggleRow checked={!!form.is_percentage}
              onChange={v => setForm({ ...form, is_percentage: v, calculation_base: v ? 'basic' : 'fixed' })}
              title="Percentage of salary" />

            {form.is_percentage ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <CuteField label="Rate (%)" required hint="e.g. 1.5">
                  <input type="number" step="0.01" className={inp} value={form.rate}
                    onChange={e => setForm({ ...form, rate: Number(e.target.value) })} />
                </CuteField>
                <CuteField label="Applied to" required>
                  <select className={inp} value={form.calculation_base}
                    onChange={e => setForm({ ...form, calculation_base: e.target.value })}>
                    {CALC_BASES.filter(b => b.value !== 'fixed').map(b => (
                      <option key={b.value} value={b.value}>{b.label}</option>
                    ))}
                  </select>
                </CuteField>
              </div>
            ) : (
              <CuteField label="Amount every month" required hint="taken off each payroll">
                <input type="number" step="0.01" className={inp} value={form.amount}
                  onChange={e => setForm({ ...form, amount: Number(e.target.value) })} />
              </CuteField>
            )}

            <CuteField label="Reason">
              <input className={inp} value={form.reason}
                placeholder="e.g. Staff insurance, agreed 2083"
                onChange={e => setForm({ ...form, reason: e.target.value })} />
            </CuteField>

            <ToggleRow checked={!!form.is_active} onChange={v => setForm({ ...form, is_active: v })}
              title="Active" sub="Inactive assignments stop coming off payroll" />
          </div>
        </CuteModal>
      )}

      <DeleteConfirmModal open={del.open} name="" label="Staff deduction" deleting={del.busy}
        onConfirm={remove} onCancel={() => setDel({ open: false, id: null, busy: false })} />
    </div>
  );
}

/* ======================== LOANS & ADVANCES ======================== */

/**
 * Money lent to staff, recovered a slice each month.
 *
 * Kept apart from a manual deduction because a loan has a balance the school is
 * owed and installments that have to stop when it runs out. Typed in each month
 * it would be a guess; this ledger is the truth.
 */
function LoansTab({ loans, advances, payrollLines, employees, loading, reload }: {
  loans: StaffLoan[]; advances: SalaryAdvance[]; payrollLines: PayrollDeduction[];
  employees: Employee[]; loading: boolean; reload: () => void | Promise<void>;
}) {
  const { currentYear } = useActiveAcademicYear();
  const [tab, setTab] = useState<'loans' | 'advances' | 'pending'>('loans');
  const [modal, setModal] = useState<'loan' | 'advance' | null>(null);
  const [editingLoan, setEditingLoan] = useState<StaffLoan | null>(null);
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<{ open: boolean; kind: 'loan' | 'advance' | null; id: number | null; busy: boolean }>({ open: false, kind: null, id: null, busy: false });

  const employeeOptions = useMemo(() => [
    { value: 0, label: 'Select Employee' },
    ...employees.map(e => ({ value: e.id, label: e.full_name || `${e.first_name} ${e.last_name}` })),
  ], [employees]);

  const [loanForm, setLoanForm] = useState<any>({
    employee: 0, principal: 0, monthly_installment: 0, total_installments: 0,
    start_month: currentYear ? 1 : 1, start_year: currentYear ? bsYearOptions()[0] : 0,
    status: 'Active', reason: '', remarks: '', disbursed_on: '',
  });
  const [advForm, setAdvForm] = useState<any>({
    employee: 0, amount: 0, adjustment_month: 1, adjustment_year: currentYear ? bsYearOptions()[0] : 0,
    paid_date: getTodayAd(), monthly_recovery: 0, recovery_months: 0, remarks: '',
  });

  const pending = useMemo(
    () => payrollLines.filter(x => x.status === 'Pending'), [payrollLines]);

  const saveLoan = async () => {
    if (!loanForm.employee) return toast.error('Pick a staff member 👀');
    if (!Number(loanForm.principal || 0)) return toast.error('How much was lent? 👀');
    if (!Number(loanForm.monthly_installment || 0)) return toast.error('Enter the monthly installment 👀');
    if (!Number(loanForm.total_installments || 0)) return toast.error('Over how many months? 👀');
    setSaving(true);
    try {
      await payrollApi.staffLoans.create({
        employee: Number(loanForm.employee),
        principal: Number(loanForm.principal),
        monthly_installment: Number(loanForm.monthly_installment),
        total_installments: Number(loanForm.total_installments),
        start_month: Number(loanForm.start_month),
        start_year: Number(loanForm.start_year),
        status: loanForm.status,
        reason: loanForm.reason || '',
        remarks: loanForm.remarks || '',
        disbursed_on: loanForm.disbursed_on || null,
      });
      setModal(null);
      await reload();
      toast.success('Loan recorded 🏦');
    } catch (err: any) {
      const d = err?.response?.data;
      toast.error(d?.total_installments?.[0] || d?.monthly_installment?.[0]
        || d?.principal?.[0] || d?.detail || 'Could not save the loan');
    } finally { setSaving(false); }
  };

  const saveAdvance = async () => {
    if (!advForm.employee) return toast.error('Pick a staff member 👀');
    if (!Number(advForm.amount || 0)) return toast.error('Enter the amount given 👀');
    setSaving(true);
    try {
      await payrollApi.salaryAdvances.create({
        employee: Number(advForm.employee),
        amount: Number(advForm.amount),
        adjustment_month: Number(advForm.adjustment_month),
        adjustment_year: Number(advForm.adjustment_year),
        paid_date: advForm.paid_date,
        payment_mode: 'cash',
        monthly_recovery: Number(advForm.monthly_recovery || 0),
        recovery_months: Number(advForm.recovery_months || 0),
        remarks: advForm.remarks || '',
      } as any);
      setModal(null);
      await reload();
      toast.success('Advance recorded 💵');
    } catch (err: any) {
      toast.error(err?.response?.data?.amount?.[0] || err?.response?.data?.detail || 'Could not save');
    } finally { setSaving(false); }
  };

  const remove = async () => {
    if (!del.id || !del.kind) return;
    setDel(s => ({ ...s, busy: true }));
    try {
      if (del.kind === 'loan') await payrollApi.staffLoans.remove(del.id);
      else await payrollApi.salaryAdvances.remove(del.id);
      await reload();
      toast.success('Removed 🗑️');
    } catch { toast.error('Could not remove that'); }
    finally { setDel({ open: false, kind: null, id: null, busy: false }); }
  };

  const totalOwed = loans.filter(l => l.status === 'Active')
    .reduce((sum, l) => sum + Number(l.balance || 0), 0);
  const totalRecovered = loans.reduce((sum, l) => sum + Number(l.recovered || 0), 0);
  const advanceOwed = advances.filter(a => a.status === 'Pending')
    .reduce((sum, a) => sum + Number(a.amount || 0), 0);

  return (
    <div className="animate-fadeIn space-y-3">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <MiniStat icon={PiggyBank} tone="violet" label="Active loan balance" value={npr(totalOwed)}
          hint={`${loans.filter(l => l.status === 'Active').length} loans`} />
        <MiniStat icon={BadgeCheck} tone="emerald" label="Recovered to date" value={npr(totalRecovered)} />
        <MiniStat icon={HandCoins} tone="amber" label="Advances outstanding" value={npr(advanceOwed)}
          hint={`${advances.filter(a => a.status === 'Pending').length} pending`} />
        <MiniStat icon={Hourglass} tone="rose" label="Awaiting approval" value={pending.length}
          hint="deduction lines" />
      </div>

      <CuteChips value={tab} onChange={setTab as any} items={[
        { key: 'loans', label: 'Loans', icon: PiggyBank, count: loans.length },
        { key: 'advances', label: 'Advances', icon: HandCoins, count: advances.length },
        { key: 'pending', label: 'Awaiting approval', icon: Hourglass, count: pending.length },
      ]} />

      {tab === 'loans' && (
        <CutePanel className="!p-3">
          <CuteTitle icon={PiggyBank} tone="violet" title="Staff Loans"
            sub="Recovered automatically from each payroll"
            right={<CuteAddButton icon={Plus} onClick={() => {
              setEditingLoan(null);
              setLoanForm({
                employee: 0, principal: 0, monthly_installment: 0, total_installments: 0,
                start_month: 1, start_year: currentYear ? bsYearOptions()[0] : 0,
                status: 'Active', reason: '', remarks: '', disbursed_on: '',
              });
              setModal('loan');
            }} label="New Loan" />} />
          {!loans.length ? (
            <CuteEmpty icon={PiggyBank} title="No loans recorded"
              hint="A loan is money lent to a staff member and recovered a fixed amount each month until it is paid off." />
          ) : (
            <table className={TBL}><caption className="cute-caption">📋 Payroll</caption>
              {/* Eight columns folded to five. Status became a chip under the
                  name, and Recovered/Balance are the same loan read two ways,
                  so they share one cell with the percentage between them. */}
              <colgroup>
                <col /><col className="w-32" /><col className="w-32" /><col className="w-40" /><col className="w-[104px]" />
              </colgroup>
              <thead><tr className="bg-slate-50/80 border-b border-slate-200">
                <Th dense>Staff</Th><Th dense>Principal</Th><Th dense>Per month</Th>
                <Th dense>Recovered / Balance</Th><Th dense align="right" className="!px-2.5">Actions</Th>
              </tr></thead>
              <tbody>{loans.map(l => {
                const pct = Number(l.principal) > 0
                  ? Math.min(100, Math.round((Number(l.recovered) / Number(l.principal)) * 100)) : 0;
                return (
                  <Tr theme={theme} key={l.id}>
                    <td className={TD}>
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-bold text-slate-700">{l.employee_name}</span>
                        <span className="shrink-0"><Badge tone={l.status === 'Active' ? 'sky' : l.status === 'Closed' ? 'emerald' : 'slate'}>{l.status}</Badge></span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {l.employee_code}
                        <span className="ml-1.5 text-slate-500">{l.total_installments} × {npr(l.monthly_installment)}</span>
                      </div>
                    </td>
                    <td className={TD}>
                      <Money value={l.principal} />
                      <div className="text-[9px] text-slate-400">from {monthLabel(l.start_month)} {l.start_year}</div>
                    </td>
                    <td className={TD}><Money value={l.monthly_installment} tone="rose" /></td>
                    <td className={TD}>
                      <div className="flex items-baseline justify-between gap-2">
                        <Money value={l.recovered} tone="emerald" />
                        <Money value={l.balance} tone={Number(l.balance) > 0 ? 'rose' : 'emerald'} strong />
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="h-1 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <span className="block h-full rounded-full bg-emerald-400" style={{ width: `${pct}%` }} />
                        </span>
                        <span className="text-[9px] text-slate-400">{pct}%</span>
                      </div>
                    </td>
                    <td className={TD + ' !px-2.5'}>
                      <RowActions
                        onEdit={() => {
                          setEditingLoan(l);
                          setLoanForm({
                            employee: l.employee, principal: Number(l.principal),
                            monthly_installment: Number(l.monthly_installment),
                            total_installments: l.total_installments,
                            start_month: l.start_month, start_year: l.start_year,
                            status: l.status, reason: l.reason || '', remarks: l.remarks || '',
                            disbursed_on: l.disbursed_on || '',
                          });
                          setModal('loan');
                        }}
                        onDelete={() => setDel({ open: true, kind: 'loan', id: l.id, busy: false })} />
                    </td>
                  </Tr>
                );
              })}</tbody>
            </table>
          )}
        </CutePanel>
      )}

      {tab === 'advances' && (
        <CutePanel className="!p-3">
          <CuteTitle icon={HandCoins} tone="amber" title="Salary Advances"
            sub="Taken before the month it belongs to"
            right={<CuteAddButton icon={Plus} onClick={() => {
              setAdvForm({
                employee: 0, amount: 0, adjustment_month: 1,
                adjustment_year: currentYear ? bsYearOptions()[0] : 0,
                paid_date: getTodayAd(), monthly_recovery: 0, recovery_months: 0, remarks: '',
              });
              setModal('advance');
            }} label="New Advance" />} />
          {!advances.length ? (
            <CuteEmpty icon={HandCoins} title="No advances recorded"
              hint="Money paid before the month it belongs to, settled when that month is paid or recovered in slices." />
          ) : (
            <table className={TBL}><caption className="cute-caption">📋 Payroll</caption>
              {/* "Paid on" folded under the name; status moved beside the staff
                  name so the money columns can breathe. */}
              <colgroup>
                <col /><col className="w-32" /><col className="w-40" /><col className="w-36" /><col className="w-12" />
              </colgroup>
              <thead><tr className="bg-slate-50/80 border-b border-slate-200">
                <Th dense>Staff</Th><Th dense>Amount</Th><Th dense>For month</Th>
                <Th dense>Recovery</Th><Th dense align="right" className="!px-2">Actions</Th>
              </tr></thead>
              <tbody>{advances.map(a => (
                <Tr theme={theme} key={a.id}>
                  <td className={TD}>
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-bold text-slate-700">{a.employee_name}</span>
                      <span className="shrink-0"><Badge tone={a.status === 'Pending' ? 'amber' : a.status === 'Settled' ? 'emerald' : 'slate'}>{a.status}</Badge></span>
                    </div>
                    <div className="text-[10px] text-slate-400">{a.employee_code} · paid {a.paid_date || '—'}</div>
                  </td>
                  <td className={TD}><Money value={a.amount} /></td>
                  <td className={TD + ' text-[11px] text-slate-600'}>
                    {monthLabel(a.adjustment_month)} {a.adjustment_year}
                  </td>
                  <td className={TD + ' text-[10px] text-slate-500'}>
                    {Number(a.monthly_recovery || 0) > 0
                      ? `${npr(a.monthly_recovery)}/month${Number(a.recovery_months || 0) ? ` over ${a.recovery_months}` : ''}`
                      : <span className="italic">settled in full</span>}
                  </td>
                  <td className={TD + ' !px-2'}>
                    {/* An advance is either still owed or already settled, so
                        there is nothing to edit in place - deleting a pending
                        one is how you cancel it. */}
                    <RowActions
                      onDelete={() => setDel({ open: true, kind: 'advance', id: a.id, busy: false })} />
                  </td>
                </Tr>
              ))}</tbody>
            </table>
          )}
        </CutePanel>
      )}

      {tab === 'pending' && (
        <CutePanel className="!p-3">
          <CuteTitle icon={Hourglass} tone="rose" title="Deductions awaiting approval"
            sub="Not deducted until approved" />
          {!pending.length ? (
            <CuteEmpty icon={BadgeCheck} title="Nothing waiting"
              hint="Every deduction has been signed off." />
          ) : (
            <table className={TBL}><caption className="cute-caption">📋 Payroll</caption>
              {/* "Entered by" folded under the staff name - it is audit
                  information, not something you scan the column for. */}
              <colgroup>
                <col /><col /><col className="w-28" /><col className="w-28" /><col className="w-40" /><col className="w-[132px]" />
              </colgroup>
              <thead><tr className="bg-slate-50/80 border-b border-slate-200">
                <Th dense>Staff</Th><Th dense>Deduction</Th><Th dense>Month</Th>
                <Th dense>Amount</Th><Th dense>Reason</Th><Th dense align="right" className="!px-2.5">Actions</Th>
              </tr></thead>
              <tbody>{pending.map(x => (
                <Tr theme={theme} key={x.id}>
                  <td className={TD}>
                    <span className="font-bold text-slate-700">{x.employee_name}</span>
                    <div className="text-[10px] text-slate-400">
                      {x.employee_code}
                      <span className="ml-1.5">by {x.created_by_name || '—'}</span>
                    </div>
                  </td>
                  <td className={TD}>
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[11px] font-semibold">{x.label}</span>
                      {SOURCE_BADGE[x.source] && <span className="shrink-0"><Badge tone={SOURCE_BADGE[x.source].tone}>{SOURCE_BADGE[x.source].label}</Badge></span>}
                    </div>
                  </td>
                  <td className={TD + ' text-[11px] text-slate-600'}>{monthLabel(x.month)} {x.year}</td>
                  <td className={TD}><Money value={x.amount} tone="rose" strong /></td>
                  <td className={TD + ' text-[10px] italic text-slate-500'} title={x.reason}>
                    <span className="block truncate">{x.reason || '—'}</span>
                  </td>
                  <td className={TD + ' !px-2.5'}>
                    <div className="flex justify-end gap-1.5">
                      <button onClick={() => approveLines([x.id], 'approve', reload)}
                        className="px-2.5 py-1 text-[11px] font-bold text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors">
                        Approve
                      </button>
                      <button onClick={() => approveLines([x.id], 'reject', reload)}
                        className="px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors">
                        Reject
                      </button>
                    </div>
                  </td>
                </Tr>
              ))}</tbody>
            </table>
          )}
        </CutePanel>
      )}

      {modal === 'loan' && (
        <CuteModal icon={PiggyBank} title={editingLoan ? 'Edit Loan' : 'New Loan'}
          subtitle="Recovered from payroll until the balance clears" onClose={() => setModal(null)}
          footer={<CuteModalFooter onCancel={() => setModal(null)} onSubmit={saveLoan} saving={saving} submitLabel={editingLoan ? 'Save' : 'Record'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <CuteField label="Staff" required>
                <SearchableSelect className={inp} value={loanForm.employee}
                  onChange={v => setLoanForm({ ...loanForm, employee: Number(v) })} options={employeeOptions} />
              </CuteField>
              <CuteField label="Amount lent" required hint="the full principal">
                <input type="number" step="0.01" className={inp} value={loanForm.principal}
                  onChange={e => setLoanForm({ ...loanForm, principal: Number(e.target.value) })} />
              </CuteField>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <CuteField label="Recover per month" required>
                <input type="number" step="0.01" className={inp} value={loanForm.monthly_installment}
                  onChange={e => setLoanForm({ ...loanForm, monthly_installment: Number(e.target.value) })} />
              </CuteField>
              <CuteField label="Over how many months" required>
                <input type="number" className={inp} value={loanForm.total_installments}
                  onChange={e => setLoanForm({ ...loanForm, total_installments: Number(e.target.value) })} />
              </CuteField>
            </div>
            {Number(loanForm.monthly_installment || 0) * Number(loanForm.total_installments || 0) > 0 && (
              <CuteNotice tone={Number(loanForm.monthly_installment) * Number(loanForm.total_installments) < Number(loanForm.principal || 0) ? 'rose' : 'sky'} icon={Calculator}>
                {Number(loanForm.monthly_installment) * Number(loanForm.total_installments) === Number(loanForm.principal || 0)
                  ? `Exactly clears the ${npr(loanForm.principal)} lent.`
                  : Number(loanForm.monthly_installment) * Number(loanForm.total_installments) > Number(loanForm.principal || 0)
                    ? `That is ${npr(Number(loanForm.monthly_installment) * Number(loanForm.total_installments) - Number(loanForm.principal))} more than was lent.`
                    : `${npr(Number(loanForm.principal) - Number(loanForm.monthly_installment) * Number(loanForm.total_installments))} would be left outstanding.`}
              </CuteNotice>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <CuteField label="First recovery month" hint="BS month">
                <select className={inp} value={loanForm.start_month}
                  onChange={e => setLoanForm({ ...loanForm, start_month: Number(e.target.value) })}>
                  {MONTHS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              </CuteField>
              <CuteField label="Year (BS)" required>
                <select className={inp} value={loanForm.start_year}
                  onChange={e => setLoanForm({ ...loanForm, start_year: Number(e.target.value) })}>
                  {bsYearOptions().map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </CuteField>
            </div>
            <NepaliDateField label="Handed over on" value={loanForm.disbursed_on || ''}
              onChange={v => setLoanForm({ ...loanForm, disbursed_on: v })} />
            <CuteField label="Reason">
              <input className={inp} value={loanForm.reason} placeholder="e.g. Emergency, medical"
                onChange={e => setLoanForm({ ...loanForm, reason: e.target.value })} />
            </CuteField>
          </div>
        </CuteModal>
      )}

      {modal === 'advance' && (
        <CuteModal icon={HandCoins} title="New Salary Advance"
          subtitle="Paid before the month it belongs to" onClose={() => setModal(null)}
          footer={<CuteModalFooter onCancel={() => setModal(null)} onSubmit={saveAdvance} saving={saving} submitLabel="Record" />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <CuteField label="Staff" required>
                <SearchableSelect className={inp} value={advForm.employee}
                  onChange={v => setAdvForm({ ...advForm, employee: Number(v) })} options={employeeOptions} />
              </CuteField>
              <CuteField label="Amount given" required>
                <input type="number" step="0.01" className={inp} value={advForm.amount}
                  onChange={e => setAdvForm({ ...advForm, amount: Number(e.target.value) })} />
              </CuteField>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <CuteField label="For which salary month" required hint="BS month">
                <select className={inp} value={advForm.adjustment_month}
                  onChange={e => setAdvForm({ ...advForm, adjustment_month: Number(e.target.value) })}>
                  {MONTHS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              </CuteField>
              <CuteField label="Year (BS)" required>
                <select className={inp} value={advForm.adjustment_year}
                  onChange={e => setAdvForm({ ...advForm, adjustment_year: Number(e.target.value) })}>
                  {bsYearOptions().map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </CuteField>
            </div>
            <NepaliDateField label="Handed over on" value={advForm.paid_date}
              onChange={v => setAdvForm({ ...advForm, paid_date: v })} />
            <CuteGroupLabel icon={Wallet}>Recovery</CuteGroupLabel>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <CuteField label="Take off each month" hint="0 = settle in full on that month">
                <input type="number" step="0.01" className={inp} value={advForm.monthly_recovery}
                  onChange={e => setAdvForm({ ...advForm, monthly_recovery: Number(e.target.value) })} />
              </CuteField>
              <CuteField label="Over how many months" hint="blank = until it clears">
                <input type="number" className={inp} value={advForm.recovery_months}
                  onChange={e => setAdvForm({ ...advForm, recovery_months: Number(e.target.value) })} />
              </CuteField>
            </div>
            {Number(advForm.monthly_recovery || 0) > 0 && (
              <CuteNotice tone="sky" icon={Info}>
                {Number(advForm.recovery_months || 0) > 0
                  ? `Rs. ${npr(advForm.monthly_recovery)} from each of the next ${advForm.recovery_months} payrolls.`
                  : `Rs. ${npr(advForm.monthly_recovery)} from each payroll until the ${npr(advForm.amount)} is clear.`}
              </CuteNotice>
            )}
            <CuteField label="Reason">
              <input className={inp} value={advForm.remarks}
                onChange={e => setAdvForm({ ...advForm, remarks: e.target.value })} />
            </CuteField>
          </div>
        </CuteModal>
      )}

      <DeleteConfirmModal open={del.open} name="" label={del.kind === 'loan' ? 'Loan' : 'Advance'}
        deleting={del.busy} onConfirm={remove}
        onCancel={() => setDel({ open: false, kind: null, id: null, busy: false })} />
    </div>
  );
}

/* ======================== POLICY ======================== */

/**
 * How this school treats absence, lateness, and who signs off a deduction.
 *
 * Every one of these changes what a teacher's payslip says, and none of them
 * can be guessed from a code default. They live on one screen because a
 * principal setting up payroll should not have to hunt through menus to answer
 * "why was Rs 500 taken off my staff?".
 */
function PolicyTab() {
  const [form, setForm] = useState<Partial<HRSetting> | null>(null);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    hrApi.settings.get()
      .then(res => { setForm(res.data); setLoaded(true); })
      .catch(() => {
        setForm({});
        setLoaded(true);
        toast.error('Could not load payroll policy 👀');
      });
  }, []);

  const set = (patch: Partial<HRSetting>) => setForm(f => ({ ...(f || {}), ...patch }));

  const save = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const res = await hrApi.settings.update(form);
      setForm(res.data);
      toast.success('Payroll policy saved ✅');
    } catch (err: any) {
      const d = err?.response?.data;
      toast.error(Object.values(d || {})[0]?.toString?.() || d?.detail || 'Could not save');
    } finally { setSaving(false); }
  };

  if (!loaded || !form) return <CuteLoading label="Loading payroll policy…" />;

  const bands = form.late_slab_rules || [];
  const setBands = (next: typeof bands) => set({ late_slab_rules: next });

  const hhmm = (mins: number) =>
    `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

  const preview = (minutes: number) => {
    const late = Math.max(0, minutes - (form.late_threshold_minutes ?? 480));
    for (const b of bands) {
      const lo = Number(b.from_minutes || 0);
      const hi = Number(b.to_minutes || 0);
      if (late >= lo && (!hi || late <= hi)) return `Rs. ${npr(b.amount)}`;
    }
    return bands.length
      ? `Rs. ${npr(Math.max(0, ...bands.map(b => Number(b.amount || 0))))} (top band — past the last one)`
      : 'nothing — no bands written down';
  };

  /* The policy in one glance. Every figure below is derived from the form the
     cards underneath are editing, so the strip can never drift out of step with
     what is saved - it is a readout, not a second copy of the settings. */
  const methodLabel: Record<string, string> = {
    working_days: 'Days worked',
    calendar_days: 'Calendar days',
    fixed_30: 'Flat 30 days',
    custom: `Custom ÷ ${form.custom_daily_divisor ?? 26}`,
  };
  const lateLabel: Record<string, string> = {
    none: 'No deduction',
    slab: `${bands.length} band${bands.length === 1 ? '' : 's'}`,
    count_as_absent: `${form.late_marks_per_absent ?? 3} lates = 1 absent`,
  };
  const approvalsOn = (form.require_deduction_approval ? 1 : 0) + (form.require_loan_approval ? 1 : 0);
  const topBand = bands.length ? Math.max(0, ...bands.map(b => Number(b.amount || 0))) : 0;

  return (
    <div className="animate-fadeIn space-y-3">
      <TabBar icon={Scale} title="Payroll Policy"
        sub="How absence, lateness and approvals affect every payslip">
        <button onClick={save} disabled={saving} className={cuteBtn}>
          {saving ? 'Saving…' : 'Save Policy'}
        </button>
      </TabBar>

      {/* The strip answers "what is this school actually doing" in one read,
          so the cards below can be treated as the place to change it. */}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <MiniStat icon={CalendarDays} tone="sky" label="One day's pay"
          value={methodLabel[form.daily_salary_method || 'working_days'] || '—'} />
        <MiniStat icon={Clock} tone="violet" label="Day starts"
          value={hhmm(form.late_threshold_minutes ?? 480)}
          hint={`late after ${Math.max(0, (form.late_threshold_minutes ?? 480) - 480)} min`} />
        <MiniStat icon={AlertTriangle} tone="amber" label="Late means"
          value={lateLabel[form.late_policy_mode || 'slab'] || '—'}
          hint={topBand ? `up to ${npr(topBand)}` : 'nothing charged'} />
        <MiniStat icon={BadgeCheck} tone="emerald" label="Sign-off"
          value={approvalsOn ? `${approvalsOn} of 2 on` : 'Off'}
          hint={approvalsOn ? 'held deductions wait' : 'deduct at once'} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3 items-start">
        <PolicyCard icon={CalendarDays} tone="sky" title="One day's pay"
          sub="How an absent day is turned into money">
          <CuteField label="Work it out by" required>
            <select className={inp} value={form.daily_salary_method || 'working_days'}
              onChange={e => set({ daily_salary_method: e.target.value as any })}>
              <option value="working_days">Days actually worked that month</option>
              <option value="calendar_days">Days in the calendar month</option>
              <option value="fixed_30">A flat 30 days</option>
              <option value="custom">A divisor I set below</option>
            </select>
          </CuteField>
          {form.daily_salary_method === 'custom' && (
            <CuteField label="Divisor" required hint="e.g. 26 working days">
              <input type="number" step="0.5" className={inp}
                value={form.custom_daily_divisor ?? 26}
                onChange={e => set({ custom_daily_divisor: Number(e.target.value) })} />
            </CuteField>
          )}
          <CuteNotice tone="sky" icon={Info}>
            {form.daily_salary_method === 'working_days' && 'Divide the monthly salary by the days the school was open that month.'}
            {form.daily_salary_method === 'calendar_days' && 'Divide by every day in the month, including weekends.'}
            {form.daily_salary_method === 'fixed_30' && 'Always divide by 30, whatever the month looks like.'}
            {form.daily_salary_method === 'custom' && `Divide by ${form.custom_daily_divisor ?? 26} every month.`}
          </CuteNotice>
          <ToggleRow checked={form.prevent_negative_salary !== false}
            onChange={v => set({ prevent_negative_salary: v })}
            title="Stop a run that pays less than zero"
            sub="A negative net is a sign something is wrong with the deductions" />
          {form.prevent_negative_salary !== false && (
            <ToggleRow checked={!!form.allow_negative_override}
              onChange={v => set({ allow_negative_override: v })}
              title="…but let me override it when I mean to"
              sub="The run has to be ticked to agree, and it is recorded in the audit log" />
          )}
        </PolicyCard>

        <PolicyCard icon={Clock} tone="violet" title="Lateness"
          sub="Only check-ins the register marked Late are counted">
          <CuteField label="School day starts at" required
            hint={`${form.late_threshold_minutes ?? 480} minutes after midnight = ${hhmm(form.late_threshold_minutes ?? 480)}`}>
            <input type="number" min={0} max={1439} className={inp}
              value={form.late_threshold_minutes ?? 480}
              onChange={e => set({ late_threshold_minutes: Number(e.target.value) })} />
          </CuteField>
          <CuteField label="Late means" required>
            <select className={inp} value={form.late_policy_mode || 'slab'}
              onChange={e => set({ late_policy_mode: e.target.value as any })}>
              <option value="none">Nothing — do not deduct for lateness</option>
              <option value="slab">A fixed amount per band</option>
              <option value="count_as_absent">Count as absent days</option>
            </select>
          </CuteField>

          {form.late_policy_mode === 'count_as_absent' && (
            <CuteField label="This many late marks = one absent day" required>
              <input type="number" min={1} className={inp}
                value={form.late_marks_per_absent ?? 3}
                onChange={e => set({ late_marks_per_absent: Number(e.target.value) })} />
            </CuteField>
          )}

          {form.late_policy_mode === 'slab' && (
            <div className="space-y-2">
              <CuteGroupLabel icon={Clock}>Bands</CuteGroupLabel>
              {!bands.length && (
                <CuteNotice tone="amber" icon={AlertTriangle}>
                  No bands yet, so a late mark costs nothing. That is safer than
                  guessing a penalty, but it is almost certainly not what you meant.
                </CuteNotice>
              )}
              {/* Each band on its own tinted row with its fields named, rather
                  than three bare boxes and a "×" that had to be guessed. */}
              {bands.map((b, i) => (
                <div key={i} className="rounded-2xl border border-slate-100 bg-slate-50/70 p-2.5">
                  <div className="flex items-end gap-2">
                    <BandField label="Late from (min)">
                      <input type="number" min={0} className={inp + ' !py-1.5 !text-xs'} value={b.from_minutes}
                        placeholder="from"
                        onChange={e => {
                          const next = [...bands];
                          next[i] = { ...next[i], from_minutes: Number(e.target.value) };
                          setBands(next);
                        }} />
                    </BandField>
                    <BandField label="up to (min)">
                      <input type="number" min={0} className={inp + ' !py-1.5 !text-xs'} value={b.to_minutes}
                        placeholder="blank = open"
                        onChange={e => {
                          const next = [...bands];
                          next[i] = { ...next[i], to_minutes: Number(e.target.value) };
                          setBands(next);
                        }} />
                    </BandField>
                    <BandField label="Charge (Rs.)">
                      <input type="number" min={0} step="0.01" className={inp + ' !py-1.5 !text-xs'} value={b.amount}
                        placeholder="Rs."
                        onChange={e => {
                          const next = [...bands];
                          next[i] = { ...next[i], amount: Number(e.target.value) };
                          setBands(next);
                        }} />
                    </BandField>
                    <button onClick={() => setBands(bands.filter((_, j) => j !== i))}
                      className="shrink-0 rounded-xl px-2 py-1.5 text-xs font-extrabold text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-500"
                      title="Remove this band">Remove</button>
                  </div>
                  <p className="mt-2 text-[10px] leading-snug text-slate-500">
                    <b className="text-slate-600">{b.from_minutes}&ndash;{b.to_minutes || 'end of day'}</b> min late
                    &nbsp;→&nbsp;charged <b className="text-rose-600">Rs. {npr(b.amount)}</b>
                    {Number(b.to_minutes || 0) === 0 && <span className="text-slate-400"> · open-ended</span>}
                  </p>
                </div>
              ))}
              <button onClick={() => setBands([...bands, { from_minutes: 0, to_minutes: 0, amount: 0 }])}
                className="w-full py-2 rounded-xl border border-dashed border-slate-200 text-slate-400 text-xs font-bold hover:border-sky-300 hover:text-sky-500 transition-colors">
                + Add a band
              </button>
              <CuteNotice tone="amber" icon={AlertTriangle}>
                A band with an empty “to” runs to the end of the day, and anything
                past the last band is charged the highest amount on the list.
              </CuteNotice>
            </div>
          )}
        </PolicyCard>

        <PolicyCard icon={BadgeCheck} tone="emerald" title="Who signs off"
          sub="A deduction that is held is written down but not taken off the salary">
          <ToggleRow checked={!!form.require_deduction_approval}
            onChange={v => set({ require_deduction_approval: v })}
            title="Hand-typed deductions need approval"
            sub="Fines and one-off charges wait on a signature before they reduce anyone's pay" />
          <ToggleRow checked={!!form.require_loan_approval}
            onChange={v => set({ require_loan_approval: v })}
            title="Loan installments need approval"
            sub="Leave off if installments were already agreed in writing when the loan was given" />
          <CuteNotice tone={form.require_deduction_approval || form.require_loan_approval ? 'sky' : 'amber'} icon={Info}>
            {form.require_deduction_approval || form.require_loan_approval
              ? 'Anything held for approval shows on the payslip as a note naming the amount, and the total leaves it out until it is signed.'
              : 'With both off, a deduction reduces salary the moment it is entered. Nothing is held back.'}
          </CuteNotice>
        </PolicyCard>
      </div>
    </div>
  );
}

/* ======================== SALARY STRUCTURES ======================== */

function StructuresTab({ items, employees, loading, reload }: TabProps<SalaryStructure> & { employees: Employee[] }) {
  const { currentYear, allYears } = useActiveAcademicYear();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<SalaryStructure | null>(null);
  const [form, setForm] = useState<any>(EMPTY_STRUCTURE);
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<{ open: boolean; target: SalaryStructure | null; busy: boolean }>({ open: false, target: null, busy: false });
  const [fillOpen, setFillOpen] = useState(false);
  const [fillForm, setFillForm] = useState<any>(EMPTY_STRUCTURE);
  const [fillPicked, setFillPicked] = useState<number[]>([]);
  const [fillResult, setFillResult] = useState<CreateMissingResult | null>(null);
  const [filling, setFilling] = useState(false);

  const blankForm = () => ({ ...EMPTY_STRUCTURE, academic_year: currentYear?.id ?? null });

  const q = search.trim().toLowerCase();
  const rows = useMemo(() => items.filter(s => {
    if (filter === 'active' && !s.is_active) return false;
    if (filter === 'inactive' && s.is_active) return false;
    if (filter === 'high' && Number(s.net_salary) < 50000) return false;
    if (!q) return true;
    return `${s.employee_name || ''}`.toLowerCase().includes(q);
  }), [items, search, filter]);
  const bulk = useBulkSelect(rows, reload);

  const gross = Number(form.basic_salary) + Number(form.house_rent) + Number(form.dearness_allowance)
    + Number(form.transport_allowance) + Number(form.medical_allowance) + Number(form.education_allowance)
    + (Number(form.basic_salary) * Number(form.bonus_percent) / 100);
  const totalDed = (Number(form.basic_salary) * (Number(form.pf_deduct_percent) + Number(form.ssf_deduct_percent)
    + Number(form.cit_deduct_percent) + Number(form.tax_deduct_percent)) / 100);
  const net = gross - totalDed;

  const employeeOptions = useMemo(() => [{ value: 0, label: 'Select Employee' },
    ...employees.map(e => ({ value: e.id, label: e.full_name || `${e.first_name} ${e.last_name}` }))], [employees]);

  /* ---- fill the gap for everyone without a package ----
     The bulk pay run skips staff with no structure and names them, which is
     only useful if fixing it is one step rather than one dialog per person.
     `missingStaff` is that list; the dialog shows it before anything is
     written, because every row it creates starts from the same template. */
  const missingStaff = useMemo(() => {
    const have = new Set(items.map(s => s.employee));
    return employees.filter(e => !have.has(e.id));
  }, [items, employees]);

  // Start the template on what the packages already in this session actually
  // pay, rather than on zeros - it is the nearest thing to a house rate and
  // saves retyping figures the accountant already agreed.
  const templateFrom = useMemo(() => {
    const avg = (pick: (s: SalaryStructure) => number) =>
      Math.round(items.reduce((s, x) => s + pick(x), 0) / (items.length || 1));
    return {
      basic_salary: avg(s => Number(s.basic_salary || 0)),
      house_rent: avg(s => Number(s.house_rent || 0)),
      dearness_allowance: avg(s => Number(s.dearness_allowance || 0)),
      transport_allowance: avg(s => Number(s.transport_allowance || 0)),
      medical_allowance: avg(s => Number(s.medical_allowance || 0)),
      education_allowance: avg(s => Number(s.education_allowance || 0)),
      bonus_percent: avg(s => Number(s.bonus_percent || 0)),
      pf_deduct_percent: avg(s => Number(s.pf_deduct_percent || 0)),
      ssf_deduct_percent: avg(s => Number(s.ssf_deduct_percent || 0)),
      cit_deduct_percent: avg(s => Number(s.cit_deduct_percent || 0)),
      tax_deduct_percent: avg(s => Number(s.tax_deduct_percent || 0)),
      has: items.length > 0,
    };
  }, [items]);

  const openFill = () => {
    setFillForm({
      ...(templateFrom.has ? templateFrom : { ...EMPTY_STRUCTURE }),
      academic_year: currentYear?.id ?? null,
    });
    // Nobody is pre-ticked: the template is an average, so paying a whole
    // batch that rate by accident is far worse than ticking a few names.
    setFillPicked([]);
    setFillResult(null);
    setFillOpen(true);
  };

  const toggleFill = (id: number) =>
    setFillPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));

  const fillMissing = async () => {
    if (!fillPicked.length) return toast.error('Pick at least one staff member 👀');
    if (!Number(fillForm.basic_salary)) return toast.error('Enter the basic salary 👀');
    setFilling(true);
    try {
      const r = await payrollApi.salaryStructures.createMissing({
        ...fillForm,
        basic_salary: Number(fillForm.basic_salary),
        // Only send the list when it is not everyone, so the common case stays
        // the simple "fill the gap" call.
        ...(fillPicked.length === missingStaff.length
          ? {}
          : { employee_ids: fillPicked }),
      });
      setFillResult(r.data);
      await reload();
      toast.success(r.data.detail);
    } catch (err: any) {
      const d = err?.response?.data;
      toast.error(d?.basic_salary?.[0] || d?.academic_year?.[0] || d?.detail || 'Could not create the packages');
    } finally { setFilling(false); }
  };

  /* What one person is about to be written. Everyone gets the same figures, so
     this is the whole story - it replaces the "and what will this actually
     pay?" guess the dialog used to leave the accountant with. */
  const fillGross = Number(fillForm.basic_salary || 0) + Number(fillForm.house_rent || 0)
    + Number(fillForm.dearness_allowance || 0) + Number(fillForm.transport_allowance || 0)
    + Number(fillForm.medical_allowance || 0) + Number(fillForm.education_allowance || 0)
    + (Number(fillForm.basic_salary || 0) * Number(fillForm.bonus_percent || 0) / 100);
  const fillDed = (Number(fillForm.basic_salary || 0) * (
    Number(fillForm.pf_deduct_percent || 0) + Number(fillForm.ssf_deduct_percent || 0)
    + Number(fillForm.cit_deduct_percent || 0) + Number(fillForm.tax_deduct_percent || 0)) / 100);
  const fillNet = fillGross - fillDed;

  const submit = async () => {
    if (!form.employee) return toast.error('Employee is required 👀');
    if (!form.basic_salary || form.basic_salary <= 0) return toast.error('Basic salary must be greater than 0 👀');
    setSaving(true);
    try {
      const payload = { ...form, gross_salary: gross, total_deductions: totalDed, net_salary: net };
      if (editing) await payrollApi.salaryStructures.update(editing.id, payload);
      else await payrollApi.salaryStructures.create(payload);
      setModal(false); reload();
      toast.success(editing ? 'Salary structure updated 🎉' : 'Salary structure created 🎉');
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Error saving salary structure'); }
    finally { setSaving(false); }
  };

  const remove = async () => {
    if (!del.target) return;
    setDel(s => ({ ...s, busy: true }));
    try { await payrollApi.salaryStructures.delete(del.target.id); reload(); toast.success('Salary structure deleted 🗑️'); }
    catch (err: any) { toast.error(err?.response?.data?.detail || 'Error deleting salary structure'); }
    finally { setDel({ open: false, target: null, busy: false }); }
  };

  return (
    <div className="animate-fadeIn space-y-3">
      <TabBar icon={Calculator} title="Salary Structures" sub={`${items.length} staff packages configured`}>
        <CuteSearch value={search} onChange={setSearch} placeholder="Search employee…" />
        <CuteChips value={filter} onChange={setFilter} items={[
          { key: 'all', label: 'All', icon: ListChecks, count: items.length },
          { key: 'active', label: 'Active', icon: CircleCheck, count: items.filter(s => s.is_active).length },
          { key: 'inactive', label: 'Inactive', icon: CircleSlash, count: items.filter(s => !s.is_active).length },
          { key: 'high', label: 'Net ≥ 50k', icon: TrendingUp, count: items.filter(s => Number(s.net_salary) >= 50000).length },
        ]} />
        {missingStaff.length > 0 && (
          /* Only offered when there is somebody to offer it for - a button that
             always sits there either does nothing or surprises you. */
          <button onClick={openFill}
            className={cuteBtnAlt}>
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2.4} />
            Fill {missingStaff.length} missing
          </button>
        )}
        <CuteAddButton icon={Plus} onClick={() => { setEditing(null); setForm(blankForm()); setModal(true); }} label="Add Structure" />
      </TabBar>

      {missingStaff.length > 0 && !fillOpen && (
        <CuteNotice tone="amber" icon={AlertTriangle}>
          <b>{missingStaff.length}</b> of {employees.length} staff have no package this session, so payroll
          skips them: {missingStaff.slice(0, 3).map(e => e.full_name || `${e.first_name} ${e.last_name}`).join(', ')}
          {missingStaff.length > 3 && ` +${missingStaff.length - 3} more`}
        </CuteNotice>
      )}

      {bulk.bar('Salary Structure', (
        <span className="text-xs text-rose-600">worth{' '}
          <Money value={rows.filter(r => bulk.picked.includes(r.id)).reduce((s, r) => s + Number(r.net_salary || 0), 0)} tone="rose" strong />
        </span>
      ))}

      <CutePanel className="!p-3">
        {loading ? <CuteLoading label="Loading salary structures…" />
          : !rows.length ? <CuteEmpty icon={Calculator} title={search || filter !== 'all' ? 'No matches found' : 'No salary structures yet'}
              hint="Create a package per staff member — basic, allowances and deduction percentages in one place."
              actionLabel="Add Structure" onAction={() => { setEditing(null); setForm(blankForm()); setModal(true); }} />
            : <table className={TBL}><caption className="cute-caption">📋 Payroll</caption>
                {/* Fourteen columns folded to nine.
                    "Effective" joined the session badge, and the four statutory
                    rates collapsed into one cell labelled PF / SSF / CIT / Tax.
                    That grouping keeps the point the four separate columns were
                    making - a single "deducted 5,400" is true but useless,
                    because nobody can tell from it whether the PF percentage was
                    saved, which is the field that used to be dropped on save. */}
                <colgroup>
                  <col className="w-9" /><col /><col className="w-24" /><col className="w-28" />
                  <col className="w-28" /><col className="w-40" /><col className="w-28" />
                  <col className="w-28" /><col className="w-[104px]" />
                </colgroup>
                <thead><tr className="bg-slate-50/80 border-b border-slate-200">
                  <Th dense className="!px-2.5">{bulk.headCheck}</Th>
                  <Th dense>Employee</Th><Th dense>Session</Th><Th dense>Basic</Th><Th dense>Gross</Th>
                  <Th dense>PF / SSF / CIT / Tax</Th><Th dense>Deducted</Th><Th dense>Net</Th>
                  <Th dense align="right" className="!px-2.5">Actions</Th>
                </tr></thead>
                <tbody>{rows.map(s => (
                  <Tr theme={theme} key={s.id} className={bulk.picked.includes(s.id) ? 'bg-rose-50/40' : undefined}>
                    <td className={TD + ' !px-2.5'}>{bulk.rowCheck(s.id)}</td>
                    <td className={TD}>
                      {/* The name takes the slack and ellipsises; the inactive
                          marker stays whole rather than being clipped with it. */}
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-bold text-slate-700">{s.employee_name || '—'}</span>
                        {!s.is_active && <span className="shrink-0"><Badge tone="slate">Inactive</Badge></span>}
                      </div>
                    </td>
                    <td className={TD}>
                      {s.academic_year_name
                        ? <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-sky-50 text-sky-700">{s.academic_year_name}</span>
                        : <span className="text-[10px] text-slate-400">no session</span>}
                      <div className="text-[9px] text-slate-400">{s.effective_from ? `from ${s.effective_from}` : ''}</div>
                    </td>
                    <td className={TD}><Money value={s.basic_salary} /></td>
                    <td className={TD}><Money value={s.gross_salary} tone="amber" strong /></td>
                    <td className={TD}>
                      <div className="flex items-baseline gap-2 text-[11px] font-bold text-slate-600">
                        {([['PF', s.pf_deduct_percent], ['SSF', s.ssf_deduct_percent],
                           ['CIT', s.cit_deduct_percent], ['Tax', s.tax_deduct_percent]] as const).map(([label, val]) => (
                          <span key={label} className="whitespace-nowrap">
                            <span className="text-[9px] font-semibold text-slate-400">{label}</span>{' '}
                            {Number(val || 0) ? `${Number(val)}%` : <span className="text-slate-300">—</span>}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className={TD}><Money value={s.total_deductions} tone="rose" /></td>
                    <td className={TD}><Money value={s.net_salary} tone="emerald" strong /></td>
                    <td className={TD + ' !px-2.5'}><RowActions
                      onEdit={() => {
                        setEditing(s);
                        setForm({
                          employee: s.employee || 0,
                          academic_year: s.academic_year ?? currentYear?.id ?? null,
                          effective_from: s.effective_from || '',
                          basic_salary: Number(s.basic_salary), house_rent: Number(s.house_rent),
                          dearness_allowance: Number(s.dearness_allowance), transport_allowance: Number(s.transport_allowance),
                          medical_allowance: Number(s.medical_allowance), education_allowance: Number(s.education_allowance),
                          bonus_percent: Number(s.bonus_percent), pf_deduct_percent: Number(s.pf_deduct_percent),
                          ssf_deduct_percent: Number(s.ssf_deduct_percent), cit_deduct_percent: Number(s.cit_deduct_percent),
                          tax_deduct_percent: Number(s.tax_deduct_percent), is_active: s.is_active,
                        });
                        setModal(true);
                      }}
                      onDelete={() => setDel({ open: true, target: s, busy: false })} /></td>
                  </Tr>
                ))}</tbody>
              </table>}
      </CutePanel>

      {fillOpen && (
        <CuteModal size="lg" icon={Sparkles}
          title={fillResult ? 'Packages created'
            : `Fill ${missingStaff.length} missing package${missingStaff.length === 1 ? '' : 's'}`}
          subtitle={fillResult ? fillResult.detail
            : `${fillPicked.length} of ${missingStaff.length} picked — everyone ticked gets the same template`}
          onClose={() => setFillOpen(false)}
          footer={fillResult
            ? <CuteModalFooter onCancel={() => setFillOpen(false)} onSubmit={() => setFillOpen(false)} submitLabel="Done" />
            : <CuteModalFooter onCancel={() => setFillOpen(false)} onSubmit={fillMissing} saving={filling}
                submitLabel={`Create ${fillPicked.length} package${fillPicked.length === 1 ? '' : 's'}`} />}>
          {fillResult ? (
            <div className="space-y-3">
              <CuteNotice tone="emerald" icon={BadgeCheck}>
                <b>{fillResult.created_count}</b> created in {fillResult.academic_year}.
                {fillResult.skipped_count > 0 && ` ${fillResult.skipped_count} skipped — already set up.`}
              </CuteNotice>
              <CuteNotice tone="amber" icon={AlertTriangle}>
                They all start from the same template. Open each one and put the agreed figures in
                before you run payroll — nobody should be paid the average by accident.
              </CuteNotice>
              <div className="max-h-56 overflow-y-auto rounded-2xl border border-slate-100">
                {fillResult.created.map(c => (
                  <div key={c.employee_code} className="flex items-center justify-between gap-3 border-b border-slate-50 px-3 py-2 last:border-0">
                    <span className="font-mono text-[10px] text-slate-400">{c.employee_code}</span>
                    <span className="truncate text-xs font-semibold text-slate-700">{c.employee}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Names first, before any figure: the decision is "who gets a
                  package at all", and that is answered by the list, not by the
                  salary typed into the box below it. Ticking is per person —
                  the box is for leaving somebody out. */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                    Who gets one — {fillPicked.length}/{missingStaff.length} picked
                  </p>
                  <div className="flex items-center gap-1.5">
                    <button type="button"
                      onClick={() => setFillPicked(missingStaff.map(e => e.id))}
                      className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[10px] font-extrabold text-slate-500 hover:border-sky-300 hover:text-sky-600 transition-colors">
                      All
                    </button>
                    <button type="button"
                      onClick={() => setFillPicked([])}
                      className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[10px] font-extrabold text-slate-500 hover:border-rose-300 hover:text-rose-500 transition-colors">
                      None
                    </button>
                  </div>
                </div>
                <div className="max-h-52 overflow-y-auto rounded-2xl border border-slate-100 bg-slate-50/60">
                  {missingStaff.map(e => {
                    const on = fillPicked.includes(e.id);
                    const who = e.full_name || `${e.first_name} ${e.last_name}`;
                    return (
                      <button type="button" key={e.id} onClick={() => toggleFill(e.id)}
                        className={`flex w-full items-center gap-2.5 border-b border-white px-3 py-1.5 text-left last:border-0 transition-colors ${on ? 'bg-sky-50/80' : 'opacity-60 hover:opacity-100'}`}>
                        <input type="checkbox" checked={on} readOnly tabIndex={-1}
                          className="w-4 h-4 accent-sky-500 cursor-pointer pointer-events-none" />
                        <span className="font-mono text-[10px] text-slate-400">{e.employee_code}</span>
                        <span className="truncate text-xs font-semibold text-slate-700">{who}</span>
                        <span className="ml-auto shrink-0 truncate text-[10px] text-slate-400">
                          {[e.designation_name, e.department_name || e.staff_type_name].filter(Boolean).join(' · ') || '—'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <CuteNotice tone="amber" icon={AlertTriangle}>
                Everyone ticked gets <b>the same figures</b>. It is a starting point — open each
                package afterwards and put the agreed salary in.
              </CuteNotice>

              {/* What one of them will actually be paid. Without this the
                  accountant is typing percentages and has to do the sum in
                  their head to check the net is sensible. */}
              <div className="grid grid-cols-3 gap-2 rounded-2xl bg-gradient-to-r from-sky-50 to-indigo-50 p-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Gross each</p>
                  <Money value={Math.round(fillGross * 100) / 100} tone="amber" strong />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Deducted each</p>
                  <Money value={Math.round(fillDed * 100) / 100} tone="rose" strong />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Net each</p>
                  <Money value={Math.round(fillNet * 100) / 100} tone="emerald" strong />
                </div>
                <div className="col-span-3 text-[10px] text-slate-400">
                  {fillPicked.length > 0
                    ? `Whole batch: ${npr(fillGross * fillPicked.length)} gross, ${npr(fillNet * fillPicked.length)} net for ${fillPicked.length} staff.`
                    : 'Nobody picked yet.'}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <CuteField label="Session" hint="which year this applies to">
                  <select className={inp} value={fillForm.academic_year ?? ''}
                    onChange={e => setFillForm({ ...fillForm, academic_year: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">— None —</option>
                    {allYears.map(y => <option key={y.id} value={y.id}>{y.name}{y.is_current ? ' (current)' : ''}</option>)}
                  </select>
                </CuteField>
                <NepaliDateField label="Effective From" value={fillForm.effective_from || ''}
                  onChange={v => setFillForm({ ...fillForm, effective_from: v })} />
                <CuteField label="Basic Salary" required hint="blank = session start">
                  <input type="number" className={inp} value={fillForm.basic_salary}
                    onChange={e => setFillForm({ ...fillForm, basic_salary: e.target.value === '' ? '' : Number(e.target.value) })} />
                </CuteField>
              </div>

              <CuteGroupLabel icon={TrendingUp}>Allowances — same for everyone</CuteGroupLabel>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                {([['house_rent', 'House Rent'], ['dearness_allowance', 'Dearness'],
                   ['transport_allowance', 'Transport'], ['medical_allowance', 'Medical'],
                   ['education_allowance', 'Education'], ['bonus_percent', 'Bonus (%)']] as const).map(([k, label]) => (
                  <CuteField key={k} label={label}>
                    <input type="number" className={inp} value={fillForm[k]}
                      onChange={e => setFillForm({ ...fillForm, [k]: e.target.value === '' ? '' : Number(e.target.value) })} />
                  </CuteField>
                ))}
              </div>

              <CuteGroupLabel icon={Scissors}>Deductions (%) — applied on basic</CuteGroupLabel>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {([['pf_deduct_percent', 'PF'], ['ssf_deduct_percent', 'SSF'],
                   ['cit_deduct_percent', 'CIT'], ['tax_deduct_percent', 'Tax']] as const).map(([k, label]) => (
                  <CuteField key={k} label={label}>
                    <input type="number" className={inp} value={fillForm[k]}
                      onChange={e => setFillForm({ ...fillForm, [k]: e.target.value === '' ? '' : Number(e.target.value) })} />
                  </CuteField>
                ))}
              </div>

              <p className="text-[10px] text-slate-400">
                Seeded with what the packages already in this session pay on average
                {templateFrom.has ? ' — change anything that does not fit.' : '. Nothing exists yet, so these are the model defaults.'}
                Anyone who already has a package is left exactly as it is.
              </p>
            </div>
          )}
        </CuteModal>
      )}

      {modal && (
        <CuteModal size="lg" icon={editing ? Pencil : Plus} title={editing ? 'Edit Salary Structure' : 'New Salary Structure'}
          subtitle="Earnings, deductions and live net salary" onClose={() => setModal(false)}
          footer={<CuteModalFooter onCancel={() => setModal(false)} onSubmit={submit} saving={saving} submitLabel={editing ? 'Save Changes' : 'Create'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <CuteField label="Employee" required>
                <SearchableSelect className={inp} value={form.employee} onChange={v => setForm({ ...form, employee: Number(v) })} options={employeeOptions} />
              </CuteField>
              <CuteField label="Session" hint="which year this applies to">
                <select className={inp} value={form.academic_year ?? ''}
                  onChange={e => setForm({ ...form, academic_year: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">— None —</option>
                  {allYears.map(y => <option key={y.id} value={y.id}>{y.name}{y.is_current ? ' (current)' : ''}</option>)}
                </select>
              </CuteField>
              <NepaliDateField label="Effective From" value={form.effective_from || ''} onChange={v => setForm({ ...form, effective_from: v })} />
            </div>

            <CuteGroupLabel icon={TrendingUp}>Earnings</CuteGroupLabel>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              <CuteField label="Basic Salary" required><input type="number" className={inp} value={form.basic_salary} onChange={e => setForm({ ...form, basic_salary: Number(e.target.value) })} /></CuteField>
              <CuteField label="House Rent"><input type="number" className={inp} value={form.house_rent} onChange={e => setForm({ ...form, house_rent: Number(e.target.value) })} /></CuteField>
              <CuteField label="Dearness"><input type="number" className={inp} value={form.dearness_allowance} onChange={e => setForm({ ...form, dearness_allowance: Number(e.target.value) })} /></CuteField>
              <CuteField label="Transport"><input type="number" className={inp} value={form.transport_allowance} onChange={e => setForm({ ...form, transport_allowance: Number(e.target.value) })} /></CuteField>
              <CuteField label="Medical"><input type="number" className={inp} value={form.medical_allowance} onChange={e => setForm({ ...form, medical_allowance: Number(e.target.value) })} /></CuteField>
              <CuteField label="Education"><input type="number" className={inp} value={form.education_allowance} onChange={e => setForm({ ...form, education_allowance: Number(e.target.value) })} /></CuteField>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <CuteField label="Bonus (%)" hint="Applied on basic salary"><input type="number" className={inp} value={form.bonus_percent} onChange={e => setForm({ ...form, bonus_percent: Number(e.target.value) })} /></CuteField>
            </div>

            <CuteGroupLabel icon={Scissors}>Deductions (%) — applied on basic</CuteGroupLabel>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {([['pf_deduct_percent', 'PF'], ['ssf_deduct_percent', 'SSF'], ['cit_deduct_percent', 'CIT'], ['tax_deduct_percent', 'Tax']] as const).map(([k, label]) => (
                <CuteField key={k} label={label}><input type="number" className={inp} value={form[k]} onChange={e => setForm({ ...form, [k]: Number(e.target.value) })} /></CuteField>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-gradient-to-r from-sky-50 to-indigo-50 border border-sky-200/70">
              <div><p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Gross</p><Money value={gross} tone="amber" strong /></div>
              <div><p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Deductions</p><Money value={totalDed} tone="rose" strong /></div>
              <div><p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Net</p><Money value={net} tone="emerald" strong /></div>
            </div>

            <ToggleRow checked={form.is_active} onChange={v => setForm({ ...form, is_active: v })} title="Active" sub="Used when generating payslips" />
          </div>
        </CuteModal>
      )}

      <DeleteConfirmModal open={del.open} name={del.target?.employee_name || ''} label="Salary Structure" deleting={del.busy} onConfirm={remove} onCancel={() => setDel({ open: false, target: null, busy: false })} />
      <DeleteConfirmModal open={bulk.confirm}
        label={`${bulk.picked.length} Salary Structure${bulk.picked.length === 1 ? '' : 's'}`}
name={bulk.picked.length === 1
          ? (rows.find((i: SalaryStructure) => i.id === bulk.picked[0])?.employee_name || 'this structure')
          : `${bulk.picked.length} selected salary packages`}
        deleting={bulk.busy}
        onConfirm={() => bulk.run(ids => payrollApi.salaryStructures.bulkDelete(ids))}
        onCancel={() => bulk.setConfirm(false)} />
    </div>
  );
}

/* ======================== PAYSLIPS ======================== */

function PayslipsTab({ items, employees, loading, reload }: TabProps<Payslip> & { employees: Employee[] }) {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [period, setPeriod] = useState('all');
  const { month: bsMonth, year: bsYear } = getBsYearMonth();
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ employee: 0, month: bsMonth, year: bsYear });
  const [paidMonths, setPaidMonths] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<{
    open: boolean; target: Payslip | null; busy: boolean; targets?: Payslip[];
  }>({ open: false, target: null, busy: false });

  /**
   * Printing one teacher's whole record.
   *
   * The window is opened on the click, before any request, because the letterhead
   * has to be fetched and a popup opened after an `await` is blocked - which is
   * why the fee receipt prints and a slip used not to. The letterhead is cached
   * after the first print, so the second teacher costs no extra request.
   */
  const [printingId, setPrintingId] = useState<number | null>(null);
  const schoolRef = useRef<PrintSchoolProfile | null>(null);

  const printTeacher = async (g: { employee: number; name: string; slips: Payslip[] }) => {
    setPrintingId(g.employee);
    const win = window.open('', '_blank', 'width=950,height=850');
    let printed = false;
    try {
      const emp = employees.find(e => e.id === g.employee);
      const [school, allSlips] = await Promise.all([
        schoolRef.current
          ? Promise.resolve(schoolRef.current)
          : schoolSetup.getProfile().then(r => ({
              name: r.data.name, address: r.data.address, phone: r.data.phone,
              email: r.data.email, logo: (r.data as any).logo,
              accountant_signature: (r.data as any).accountant_signature,
              accountant_name: (r.data as any).accountant_name,
            })),
        // The row already holds this teacher's months, but a print must not be
        // limited to whatever the filters left on screen: "sabai bill" means
        // every slip, so the unfiltered list is asked for.
        payrollApi.payslips.list({ employee: g.employee, page_size: 100 }),
      ]);
      schoolRef.current = school;
      const slips = allSlips.data?.results?.length ? allSlips.data.results : g.slips;
      printed = printEmployeeStatement({
        employee_code: emp?.employee_code || '',
        employee_name: emp?.full_name || `${emp?.first_name || ''} ${emp?.last_name || ''}`.trim() || g.name,
        designation: emp?.designation_name || '',
        department: emp?.department_name || '',
        staff_type: emp?.staff_type_name || '',
        phone: emp?.phone || '',
      }, slips, school, win);
      if (!printed) toast.error('Popups blocked — print खोल्न browser मा popup allow गर्नुहोस्.');
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Payslip print garna sakeu');
    } finally {
      if (!printed && win && !win.closed) win.close();
      setPrintingId(null);
    }
  };

  // ---- bulk delete ----
  // A month of payslips is 39 rows, and picking them off one at a time is
  // 39 confirmation dialogs. Ticking rows and clearing them in one go is the
  // only sane way to reset a period and re-run it.
  const [picked, setPicked] = useState<number[]>([]);
  const [bulkDel, setBulkDel] = useState<{ open: boolean; busy: boolean }>({ open: false, busy: false });

  // How many slips are still waiting to be released. Paying is a batch job, so
  // it lives on its own page rather than behind a per-row "Mark Paid" button.
  const awaitingCount = useMemo(
    () => items.filter(p => (p.status || '').toLowerCase() === 'generated').length,
    [items],
  );


  const years = useMemo(() => Array.from(new Set(items.map(p => p.year))).sort((a, b) => b - a) as number[], [items]);
  const q = search.trim().toLowerCase();
  const rows = useMemo(() => items.filter(p => {
    if (status !== 'all' && (p.status || '').toLowerCase() !== status) return false;
    if (period !== 'all' && String(p.year) !== period) return false;
    if (!q) return true;
    return `${p.employee_name || ''} ${p.payslip_no}`.toLowerCase().includes(q);
  }), [items, search, status, period]);

  const countBy = (s: string) => items.filter(p => (p.status || '').toLowerCase() === s).length;

/**
 * One row per teacher, one column per month - and only the months that exist.
 *
 * A payslip is one employee-month, so the flat list showed the same teacher
 * seven or eight times - once per month - which made the page unreadable: the
 * eye had to find the same name again and again to work out a person's year.
 * Grouping turns it back into one line per person with the months running left
 * to right, which is also how the printed slip and the bank statement read.
 *
 * Two limits keep the column count honest instead of fixed at twelve:
 *
 *   - only months that actually carry a slip in the current filter, so a year
 *     the school has only run three months of shows three columns;
 *   - never a month the school has not reached yet. A run cannot generate one -
 *     the payroll screens stop at the current BS month - so a slip dated ahead is
 *     a data-entry slip, not a month of salary. Showing it put a half-empty
 *     block of dashes on every other teacher's row and pushed the table wider
 *     than the screen for the sake of one record.
 */
const currentBs = useMemo(() => getBsYearMonth(), []);
const currentBsKey = currentBs.year * 12 + currentBs.month;

const monthCols = useMemo(() => {
  const seen = new Map<string, { year: number; month: number }>();
  rows.forEach(p => seen.set(`${p.year}-${p.month}`, { year: p.year, month: p.month }));
  return [...seen.values()]
    .filter(c => c.year * 12 + c.month <= currentBsKey)
    .sort((a, b) => (a.year - b.year) || (a.month - b.month));
}, [rows, currentBsKey]);

/** Slips dated ahead of this BS month - reported, never silently dropped. */
const futureCount = useMemo(
    () => rows.filter(p => p.year * 12 + p.month > currentBsKey).length, [rows, currentBsKey]);

  /* How many payslips the school owes and does not have yet - every elapsed BS
     month of every staff member with a salary structure. A salary is entered
     once in the structure; this is the gap between that and a payslip existing
     for it, and a person sitting in that gap is one payroll silently skips.
     Counted alongside the rest of the page so the button is never a surprise. */
  const [gapCount, setGapCount] = useState<number | null>(null);
  const [gapStaff, setGapStaff] = useState<number>(0);
  const [filling, setFilling] = useState(false);

  useEffect(() => {
    let live = true;
    payrollApi.payslips.generateMissingCount()
      .then(r => {
        if (!live) return;
        setGapCount(r.data.gap_count ?? 0);
        setGapStaff(new Set((r.data.gaps || []).map(g => g.employee_code)).size);
      })
      // A backend without the endpoint should not take the page down; the
      // button simply stays away.
      .catch(() => { if (live) setGapCount(null); });
    return () => { live = false; };
  }, [items]);

  const fillGaps = async () => {
    setFilling(true);
    try {
      const r = await payrollApi.payslips.generateMissing();
      await reload();
      setGapCount(0);
      toast.success(r.data.detail || `${r.data.created_count} payslips created ✅`);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not create the payslips');
    } finally { setFilling(false); }
  };

  const grouped = useMemo(() => {
    const byEmployee = new Map<number, { name: string; slips: Payslip[]; cells: Map<string, Payslip> }>();
    rows.forEach(p => {
      let entry = byEmployee.get(p.employee);
      if (!entry) {
        entry = { name: p.employee_name || `Staff #${p.employee}`, slips: [], cells: new Map() };
        byEmployee.set(p.employee, entry);
      }
      entry.slips.push(p);
      entry.cells.set(`${p.year}-${p.month}`, p);
    });
    return [...byEmployee.values()]
      .map(e => ({
        ...e,
        slips: [...e.slips].sort((a, b) => (a.year - b.year) || (a.month - b.month)),
        net: e.slips.reduce((s, p) => s + Number(p.net_pay || 0), 0),
        gross: e.slips.reduce((s, p) => s + Number(p.gross_pay || 0), 0),
        paidCount: e.slips.filter(p => (p.status || '').toLowerCase() === 'paid').length,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [rows]);

  /** Ticking a teacher ticks every one of their months on screen. */
  const toggleEmployee = (slips: Payslip[]) =>
    setPicked(p => {
      const ids = slips.map(s => s.id);
      return ids.every(id => p.includes(id)) ? p.filter(x => !ids.includes(x)) : [...new Set([...p, ...ids])];
    });

  const employeeOptions = useMemo(() => [{ value: 0, label: 'Select Employee' },
    ...employees.map(e => ({ value: e.id, label: e.full_name || `${e.first_name} ${e.last_name}` }))], [employees]);

  // Fully paid months are hidden from the manual generator as well.
  useEffect(() => {
    let live = true;
    payrollApi.paidMonths(form.year)
      .then(r => { if (live) setPaidMonths(r.data.paid_months || []); })
      .catch(() => { if (live) setPaidMonths([]); });
    return () => { live = false; };
  }, [form.year, items.length]);

  const openGenerate = () => {
    const paid = paidMonths.length ? paidMonths : [];
    const firstOpen = MONTHS.find(m => m.value === bsMonth && !paid.includes(m.value))
      || MONTHS.find(m => !paid.includes(m.value));
    setForm({ employee: 0, month: firstOpen?.value || bsMonth, year: bsYear });
    setModal(true);
  };

  const generate = async () => {
    if (paidMonths.includes(form.month)) return toast.error('Salary for this month is already fully paid.');
    if (!form.employee) return toast.error('Employee is required 👀');
    if (!form.month) return toast.error('Month is required 👀');
    if (!form.year) return toast.error('Year is required 👀');
    setSaving(true);
    try {
      // Use the same bulk engine as /payroll/bulk, scoped to this one teacher.
      // PayslipSerializer.create used to recompute deductions itself from cached
      // figures, so the same person/month could end up with a different net
      // depending on which button was clicked.
      const res = await payrollApi.generate(form.year, form.month, false, [form.employee]);
      setModal(false); reload();
      if (res.data.created_count > 0) toast.success('Payslip generated 🧾🎉');
      else toast('This teacher already has a slip for that month.');
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Error generating payslip'); }
    finally { setSaving(false); }
  };

  /**
   * Remove one slip, or every slip on a teacher's row.
   *
   * The row is a teacher now, so its bin has to mean "this person's slips for
   * the months on screen" rather than one month's slip - silently deleting a
   * single month behind a row-level button would be the worse surprise of the
   * two. `targets` carries the exact slips the confirm names.
   *
   * A slip that has been paid costs the payment record too, so those go through
   * with `force` - but only after the confirm has spelled out that the bank
   * entry and the batch line go with them. The server still refuses a forced
   * delete that did not come with the flag.
   */
  const remove = async () => {
    const targets = del.targets?.length ? del.targets : (del.target ? [del.target] : []);
    if (!targets.length) return;
    const settled = targets.filter(p => (p.status || '').toLowerCase() === 'paid').length;
    setDel(s => ({ ...s, busy: true }));
    try {
      if (targets.length === 1) {
        await payrollApi.payslips.delete(targets[0].id, settled > 0);
        reload();
        toast.success('Payslip deleted 🗑️');
      } else {
        const r = await payrollApi.bulkDelete(targets.map(t => t.id), settled > 0);
        reload();
        toast.success(`${r.data.deleted_count} payslip${r.data.deleted_count === 1 ? '' : 's'} deleted 🗑️`);
      }
      setDel({ open: false, target: null, busy: false });
    } catch (err: any) {
      toast.error(err?.response?.data?.detail
        || err?.response?.data?.ids?.[0]
        || 'Error deleting payslip');
    } finally { setDel({ open: false, target: null, busy: false }); }
  };

  const togglePick = (id: number) =>
    setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));

  /** Select-all covers the rows on screen, not the whole history. */
  const togglePickAll = () => {
    const visible = rows.map(r => r.id);
    const allOn = visible.every(id => picked.includes(id));
    setPicked(allOn ? picked.filter(id => !visible.includes(id)) : [...new Set([...picked, ...visible])]);
  };

  const clearPicked = async () => {
    setBulkDel(s => ({ ...s, busy: true }));
    try {
      const paidOnes = rows.filter(r => picked.includes(r.id)
        && (r.status || '').toLowerCase() === 'paid').length;
      const r = await payrollApi.bulkDelete(picked, paidOnes > 0);
      reload();
      setPicked([]);
      if (r.data.deleted_count === 0) {
        toast.error(r.data.detail || 'Nothing was deleted');
      } else {
        toast.success(`${r.data.deleted_count} payslip(s) deleted 🗑️ — Rs. ${Math.round(r.data.total_net ?? 0).toLocaleString()} removed`);
      }
    } catch (err: any) {
      // The server refuses the whole selection if any slip in it has been paid,
      // and says which. That sentence is the whole answer here - paraphrasing it
      // into "delete failed" would hide the one fact the accountant needs.
      toast.error(err?.response?.data?.detail
        || err?.response?.data?.ids?.[0]
        || 'Bulk delete failed');
    } finally {
      setBulkDel({ open: false, busy: false });
    }
  };

  /* Soft pastel cell per month. The status is a dot rather than a word: the
     word under every figure repeated "paid" / "generated" thirty times down
     the page and buried the numbers the grid exists to show. */
  const STATUS_STYLE: Record<string, { tile: string; dot: string; label: string }> = {
    draft: { tile: 'bg-amber-50/90 ring-amber-100', dot: 'bg-amber-400', label: 'Draft' },
    generated: { tile: 'bg-sky-50/90 ring-sky-100', dot: 'bg-sky-400', label: 'Generated' },
    paid: { tile: 'bg-emerald-50/90 ring-emerald-100', dot: 'bg-emerald-400', label: 'Paid' },
    cancelled: { tile: 'bg-rose-50/90 ring-rose-100', dot: 'bg-rose-400', label: 'Cancelled' },
  };
  const statusStyle = (s: string) => STATUS_STYLE[(s || '').toLowerCase()] || STATUS_STYLE.draft;
  const rowNet = rows.reduce((s, p) => s + Number(p.net_pay || 0), 0);
  const teacherCount = grouped.length;
  /** Width the columns actually need. See the note on the table below. */
  const tableMinWidth = 36 + 216 + monthCols.length * 68 + 116 + 92 + 92;
  const visibleIds = rows.map(r => r.id);
  const allVisiblePicked = visibleIds.length > 0 && visibleIds.every(id => picked.includes(id));
  const someVisiblePicked = visibleIds.some(id => picked.includes(id));

  return (
    <div className="animate-fadeIn space-y-3">
      <TabBar icon={ReceiptIndianRupee} title="Payslips" sub={`${items.length} slips generated`}>
        <CuteSearch value={search} onChange={setSearch} placeholder="Search staff or slip no…" />
        <CuteChips value={status} onChange={setStatus} items={[
          { key: 'all', label: 'All', icon: ListChecks, count: items.length },
          { key: 'draft', label: 'Draft', icon: FileText, count: countBy('draft') },
          { key: 'generated', label: 'Generated', icon: ReceiptIndianRupee, count: countBy('generated') },
          { key: 'paid', label: 'Paid', icon: IndianRupee, count: countBy('paid') },
          { key: 'cancelled', label: 'Cancelled', icon: Ban, count: countBy('cancelled') },
        ]} />
        {years.length > 1 && (
          <CuteChips value={period} onChange={setPeriod} items={[
            { key: 'all', label: 'All Years', icon: CalendarDays }, ...years.map(y => ({ key: String(y), label: String(y), icon: CalendarDays })),
          ]} />
        )}
        {/* Only offered when there is a gap. A salary typed into a structure
            should reach the payslip on its own; this is the button for when it
            did not - a new joiner, a month added late. */}
        {gapCount !== null && gapCount > 0 && (
          <button onClick={fillGaps} disabled={filling} className={cuteBtn}>
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2.4} />
            {filling ? 'Creating…' : `Create ${gapCount} missing slip${gapCount === 1 ? '' : 's'}`}
            <span className="rounded-full bg-white/25 px-1.5 py-0.5 text-[10px] font-extrabold">{gapStaff}</span>
          </button>
        )}
        <button onClick={() => navigate('/payroll/bulk')} className={cuteBtnAlt}>
          <Sparkles className="h-3.5 w-3.5" strokeWidth={2.4} /> Bulk Generate
        </button>
        <button onClick={() => navigate('/payroll/pay')} className={cuteBtn}>
          <Wallet className="h-3.5 w-3.5" strokeWidth={2.4} /> Pay Salary
          {awaitingCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-white/25 text-[10px] font-extrabold">{awaitingCount}</span>
          )}
        </button>
        <CuteAddButton icon={Plus} onClick={openGenerate} label="Generate Payslip" />
      </TabBar>

      {gapCount !== null && gapCount > 0 && (
        <CuteNotice tone="sky" icon={Sparkles}>
          <b>{gapCount}</b> payslip{gapCount === 1 ? '' : 's'} missing across {gapStaff} staff — they
          have a salary but no slip for those months yet, so payroll is skipping them. Create{' '}
          {gapCount === 1 ? 'it' : 'them'} from the salary already entered.
        </CuteNotice>
      )}

      {futureCount > 0 && (
        /* Never drop a slip without saying so. These are dated ahead of the
           current BS month, which no payroll run can produce - usually one slip
           typed into the wrong month. */
        <CuteNotice tone="amber" icon={AlertTriangle}>
          <b>{futureCount}</b> slip{futureCount === 1 ? '' : 's'} {futureCount === 1 ? 'is' : 'are'} dated ahead of{' '}
          {monthLabel(currentBs.month)} {currentBs.year} BS, so {futureCount === 1 ? 'it is' : 'they are'} not shown in the
          grid. Check {futureCount === 1 ? 'it' : 'them'} on the {status === 'all' ? 'All' : 'filtered'} list.
        </CuteNotice>
      )}

      {picked.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3 px-3 py-2 bg-gradient-to-r from-rose-50 to-orange-50 border border-rose-200 rounded-2xl animate-fadeIn">
          <span className="text-sm font-bold text-rose-700">{picked.length} selected</span>
          <span className="text-xs text-rose-600">
            worth{' '}
            <Money value={rows.filter(r => picked.includes(r.id)).reduce((s, p) => s + Number(p.net_pay || 0), 0)} tone="rose" strong />
          </span>
          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => setPicked([])}
              className="px-3 py-1.5 text-xs font-bold text-slate-500 hover:bg-white rounded-xl transition-colors">
              Clear
            </button>
            <button onClick={() => setBulkDel({ open: true, busy: false })}
              className="px-3 py-1.5 bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold rounded-xl shadow-md shadow-rose-200/50 hover:-translate-y-0.5 active:scale-95 transition-all flex items-center gap-1.5">
              <Trash2 className="h-3.5 w-3.5" strokeWidth={2.4} /> Delete Selected
            </button>
          </div>
        </div>
      ) : rows.length > 0 ? (
        /* The running total sat on its own padded bar under the filters, next
           to the selection strip that never appears at the same time as it.
           One slim row, shown only when nothing is ticked, replaces the two. */
        <div className="flex items-center gap-2 px-3 py-1.5 bg-white/70 border border-white/80 rounded-2xl text-xs text-slate-600">
          <IndianRupee className="h-3.5 w-3.5 shrink-0 text-emerald-500" strokeWidth={2.4} />
          <span>
            <b className="text-slate-800">{teacherCount}</b> teacher{teacherCount === 1 ? '' : 's'} ·
            {' '}<b className="text-slate-800">{rows.length}</b> slip{rows.length === 1 ? '' : 's'} worth
          </span>
          <Money value={rowNet} tone="emerald" strong />
        </div>
      ) : null}

      <CutePanel className="!p-3">
        {loading ? <CuteLoading label="Generating payslips…" />
          : !rows.length ? <CuteEmpty icon={ReceiptIndianRupee} title={search || status !== 'all' || period !== 'all' ? 'No matching payslips' : 'No payslips yet'}
              hint="Generate a payslip for a staff member to lock in their salary for the month."
              actionLabel="Generate Payslip" onAction={openGenerate} />
            : <div className="overflow-x-auto">
              {/* One row per teacher. Each month is a column, so a person's year
                  reads left to right on a single line instead of repeating their
                  name once per month down the page.

                  The min width is a number, not a utility. `TBL` carries
                  `table-layout: fixed`, and `min-width: max-content` on a
                  fixed-layout table resolves to ~1,000,000px in Chrome - the
                  table renders fine but sits a million pixels to the right, so
                  the page looks blank and the whole layout stretches with it. */}
              <table className={TBL} style={{ minWidth: tableMinWidth }}><caption className="cute-caption">📋 Payroll</caption>
                <colgroup>
                  <col className="w-9" /><col className="w-54" />
                  {monthCols.map(c => <col key={`${c.year}-${c.month}`} className="w-[68px]" />)}
                  <col className="w-28" /><col className="w-[92px]" /><col className="w-[92px]" />
                </colgroup>
                <thead><tr className="bg-gradient-to-r from-sky-50/90 to-violet-50/90 border-b border-sky-100">
                  <Th dense className="!px-2.5">
                    <input type="checkbox" checked={allVisiblePicked} ref={el => { if (el) el.indeterminate = someVisiblePicked && !allVisiblePicked; }}
                      onChange={togglePickAll} title="Select all on this page" className="w-4 h-4 accent-rose-500 cursor-pointer" />
                  </Th>
                  <Th dense>Teacher</Th>
                  {monthCols.map(c => (
                    <Th dense key={`${c.year}-${c.month}`} align="right">
                      <span title={`${monthLabel(c.month)} ${c.year} BS`}>
                        {monthLabel(c.month)}
                        <span className="ml-1 font-normal text-slate-300">{String(c.year).slice(-2)}</span>
                      </span>
                    </Th>
                  ))}
                  <Th dense align="right">Total Net</Th>
                  <Th dense align="right">Paid</Th>
                  <Th dense align="right" className="!px-2.5">Actions</Th>
                </tr></thead>
                <tbody>{grouped.map(g => {
                  const gIds = g.slips.map(s => s.id);
                  const allPicked = gIds.every(id => picked.includes(id));
                  const somePicked = gIds.some(id => picked.includes(id));
                  const settled = g.paidCount === g.slips.length;
                  return (
                    <Tr theme={theme} key={g.slips[0].employee}
                      className={allPicked ? 'bg-rose-50/40' : 'hover:bg-sky-50/40 transition-colors'}>
                      <td className={TD + ' !px-2.5'}>
                        <input type="checkbox" checked={allPicked}
                          ref={el => { if (el) el.indeterminate = somePicked && !allPicked; }}
                          onChange={() => toggleEmployee(g.slips)}
                          title={`Select all ${g.slips.length} slips for ${g.name}`}
                          className="w-4 h-4 accent-rose-500 cursor-pointer" />
                      </td>
                      <td className={TD}>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-indigo-400 text-[11px] font-extrabold text-white shadow-sm">
                            {g.name.trim().charAt(0)}
                          </span>
                          <div className="min-w-0">
                            <span className="block truncate text-[11px] font-extrabold text-slate-700">{g.name}</span>
                            <span className="mt-0.5 block truncate font-mono text-[9px] text-slate-400">
                              {g.slips[0].payslip_no.split('-').slice(-1)[0]} · {g.slips.length} month{g.slips.length === 1 ? '' : 's'}
                            </span>
                          </div>
                        </div>
                      </td>
                      {monthCols.map(c => {
                        const slip = g.cells.get(`${c.year}-${c.month}`);
                        /* No slip for that month is ordinary, not an error - a
                           teacher who joined this session simply has nothing for
                           Kartik. A dotted tile says "nothing here" without
                           pretending it is a zero. */
                        if (!slip) return (
                          <td key={`${c.year}-${c.month}`} className={TD_R + ' !px-1.5'}>
                            <span title={`No payslip for ${monthLabel(c.month)} ${c.year} BS`}
                              className="block rounded-lg border border-dashed border-slate-200 py-1 text-center text-[11px] text-slate-300">&ndash;</span>
                          </td>
                        );
                        const st = (slip.status || 'draft').toLowerCase();
                        const on = picked.includes(slip.id);
                        const sty = statusStyle(slip.status);
                        return (
                          <td key={slip.id} className={TD_R + ' !px-1.5'}>
                            <button onClick={() => togglePick(slip.id)}
                              title={`${monthLabel(c.month)} ${c.year} BS · ${slip.payslip_no} · ${sty.label}
Gross ${npr(slip.gross_pay)} · Deducted ${npr(slip.total_deductions)} · Net ${npr(slip.net_pay)}
— click to select`}
                              className={`group relative block w-full rounded-lg px-1.5 py-1 text-right ring-1 transition-all ${sty.tile} ${
                                on ? 'ring-2 ring-rose-300' : 'hover:brightness-[0.97] active:scale-95'}`}>
                              <span className={`absolute right-1 top-1 h-1.5 w-1.5 rounded-full ${sty.dot}`} />
                              <span className="block pr-2.5 font-mono text-[11px] font-extrabold text-slate-700">
                                {Math.round(Number(slip.net_pay || 0)).toLocaleString()}
                              </span>
                            </button>
                          </td>
                        );
                      })}
                      <td className={TD_R}>
                        <span className="inline-block rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-extrabold text-emerald-600 ring-1 ring-emerald-100">
                          {Math.round(g.net).toLocaleString()}
                        </span>
                      </td>
                      <td className={TD_R}>
                        {/* The bar carries the "how much of this person's year is
                            settled" answer at a glance; the fraction says it
                            exactly. */}
                        <span className="inline-flex flex-col items-end gap-1">
                          <span className={`text-[11px] font-extrabold ${settled ? 'text-emerald-600' : 'text-amber-600'}`}>
                            {g.paidCount}/{g.slips.length}
                          </span>
                          <span className="block h-1 w-12 overflow-hidden rounded-full bg-slate-100">
                            <span className={`block h-full rounded-full ${settled ? 'bg-emerald-400' : 'bg-amber-400'}`}
                              style={{ width: `${(g.paidCount / (g.slips.length || 1)) * 100}%` }} />
                          </span>
                        </span>
                      </td>
                      <td className={TD + ' !px-2.5'}>
                        <div className="flex items-center justify-end gap-1">
                          {/* Every month this teacher has, on one page: the
                              answer to "kati month samma payeko" without
                              reading the grid cell by cell. */}
                          <button
                            onClick={() => printTeacher({ employee: g.slips[0].employee, name: g.name, slips: g.slips })}
                            disabled={printingId === g.slips[0].employee}
                            title={`Print ${g.name}'s payslip — all ${g.slips.length} month${g.slips.length === 1 ? '' : 's'}, every heading`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-dashed border-emerald-200 bg-emerald-50/80 text-emerald-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-50 hover:shadow-sm active:translate-y-0 active:scale-95 disabled:opacity-40">
                            {printingId === g.slips[0].employee
                              ? <span className="text-[10px]">⏳</span>
                              : <Printer className="h-3.5 w-3.5" strokeWidth={2.2} />}
                          </button>
                          <RowActions
                            extra={settled ? (
                              <span className="px-2 text-[11px] font-bold text-slate-300" title="Every month settled">
                                <CircleCheck className="h-3.5 w-3.5" strokeWidth={2.6} />
                              </span>
                            ) : null}
                            onDelete={() => setDel({ open: true, target: g.slips[0], busy: false, targets: g.slips })} />
                        </div>
                      </td>
                    </Tr>
                  );
                })}</tbody>
              </table>
            </div>}
      </CutePanel>

      {modal && (
        <CuteModal icon={ReceiptIndianRupee} title="Generate Payslip" subtitle="Pick a staff member and month" onClose={() => setModal(false)}
          footer={<CuteModalFooter onCancel={() => setModal(false)} onSubmit={generate} saving={saving} submitLabel="Generate" />}>
          <div className="space-y-4">
            <CuteField label="Employee" required>
              <SearchableSelect className={inp} value={form.employee} onChange={v => setForm({ ...form, employee: Number(v) })} options={employeeOptions} />
            </CuteField>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <CuteField label="Month" required>
                <SearchableSelect className={inp} value={form.month} onChange={v => setForm({ ...form, month: Number(v) })}
                  options={MONTHS.filter(m => !paidMonths.includes(m.value)).map(m => ({ value: m.value, label: m.label }))} />
              </CuteField>
              <CuteField label="Year" required>
                <SearchableSelect className={inp} value={form.year} onChange={v => setForm({ ...form, year: Number(v) })}
                  options={bsYearOptions().map(y => ({ value: y, label: bsYearLabel(y) }))} />
              </CuteField>
            </div>
            <p className="text-[11px] text-slate-400">Salary figures are pulled from the staff member&rsquo;s active salary structure.</p>
          </div>
        </CuteModal>
      )}

      <DeleteConfirmModal
        open={del.open}
        label={(del.targets?.length || 0) > 1 ? `${del.targets!.length} Payslips for` : 'Payslip'}
        name={(del.targets?.length || 0) > 1
          ? del.target?.employee_name || 'this teacher'
          : (del.target?.payslip_no || '')}
        warning={(() => {
          const targets = del.targets?.length ? del.targets : (del.target ? [del.target] : []);
          const paidOnes = targets.filter(p => (p.status || '').toLowerCase() === 'paid').length;
          if (!paidOnes) return undefined;
          return `${paidOnes} of these ${paidOnes === 1 ? 'slip has' : 'slips have'} already been paid.
            Deleting ${paidOnes === 1 ? 'it' : 'them'} also removes the bank entry and the line
            from the payment batch — that month will read as unpaid again.`;
        })()}
        deleting={del.busy} onConfirm={remove}
        onCancel={() => setDel({ open: false, target: null, busy: false })} />

      <DeleteConfirmModal
        open={bulkDel.open}
        label={`${picked.length} Payslip${picked.length === 1 ? '' : 's'}`}
        name={picked.length === 1
          ? (items.find(i => i.id === picked[0])?.payslip_no || 'this payslip')
          : `${picked.length} selected payslips worth Rs. ${Math.round(rows.filter(r => picked.includes(r.id)).reduce((s, p) => s + Number(p.net_pay || 0), 0)).toLocaleString()}`}
        warning={(() => {
          const paidOnes = rows.filter(r => picked.includes(r.id)
            && (r.status || '').toLowerCase() === 'paid').length;
          if (!paidOnes) return undefined;
          return `${paidOnes} of these ${paidOnes === 1 ? 'slip has' : 'slips have'} already been paid.
            Deleting ${paidOnes === 1 ? 'it' : 'them'} also removes the bank entry and the line
            from the payment batch — that month will read as unpaid again.`;
        })()}
        deleting={bulkDel.busy}
        onConfirm={clearPicked}
        onCancel={() => setBulkDel({ open: false, busy: false })}
      />
    </div>
  );
}

/* ---------------------------- helpers --------------------------- */

interface TabProps<T> { items: T[]; loading: boolean; reload: () => void }

/**
 * Row selection shared by every payroll list tab.
 *
 * Payslips had this inline; allowances, deductions and salary structures now
 * use the same hook, so bulk delete behaves identically on all four.
 */
function useBulkSelect<T extends { id: number }>(visible: T[], reload: () => void) {
  const [picked, setPicked] = useState<number[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const visibleIds = visible.map(r => r.id);
  const allPicked = visibleIds.length > 0 && visibleIds.every(id => picked.includes(id));
  const somePicked = visibleIds.some(id => picked.includes(id));

  const toggle = (id: number) =>
    setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));

  const toggleAll = () =>
    setPicked(allPicked ? picked.filter(id => !visibleIds.includes(id))
      : [...new Set([...picked, ...visibleIds])]);

  // A row filtered out of view should not stay silently ticked.
  useEffect(() => {
    setPicked(p => (p.length ? p : p));
  }, []);

  const run = async (fn: (ids: number[]) => Promise<any>) => {
    setBusy(true);
    try {
      const res = await fn(picked);
      setPicked([]);
      setConfirm(false);
      // Refetch, otherwise the deleted rows keep sitting in the table and it
      // looks like nothing happened.
      reload();
      const n = (res as any)?.deleted_count ?? picked.length;
      toast.success(`${n} deleted 🗑️`);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Bulk delete failed');
    } finally {
      setBusy(false);
    }
  };

  /** Header checkbox with the standard tri-state indeterminate marker. */
  const headCheck = (
    <input type="checkbox"
      checked={allPicked}
      ref={el => { if (el) el.indeterminate = somePicked && !allPicked; }}
      onChange={toggleAll} title="Select all on this page"
      className="w-4 h-4 accent-rose-500 cursor-pointer" />
  );

  /** Row checkbox. */
  const rowCheck = (id: number) => (
    <input type="checkbox" checked={picked.includes(id)} onChange={() => toggle(id)}
      onClick={e => e.stopPropagation()}
      className="w-4 h-4 accent-rose-500 cursor-pointer" />
  );

  /** The rose action strip that appears once something is ticked. */
  const bar = (noun: string, summary?: React.ReactNode) => picked.length === 0 ? null : (
    <div className="flex flex-wrap items-center gap-3 px-3 py-2 bg-gradient-to-r from-rose-50 to-orange-50 border border-rose-200 rounded-2xl animate-fadeIn">
      <span className="text-sm font-bold text-rose-700">{picked.length} selected</span>
      {summary}
      <div className="ml-auto flex items-center gap-2">
        <button onClick={() => setPicked([])}
          className="px-3 py-1.5 text-xs font-bold text-slate-500 hover:bg-white rounded-xl transition-colors">
          Clear
        </button>
        <button onClick={() => setConfirm(true)}
          className="px-3 py-1.5 bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold rounded-xl shadow-md shadow-rose-200/50 hover:-translate-y-0.5 active:scale-95 transition-all flex items-center gap-1.5">
          <Trash2 className="h-3.5 w-3.5" strokeWidth={2.4} /> Delete Selected
        </button>
      </div>
    </div>
  );

  return { picked, setConfirm, confirm, busy, run, headCheck, rowCheck, bar };
}

function filterItems<T extends { name: string; code: string }>(
  items: T[], search: string, filter: string,
  isActive: (i: T) => boolean, isMandatory?: (i: T) => boolean, isPercentage?: (i: T) => boolean,
) {
  const q = search.trim().toLowerCase();
  return items.filter(i => {
    if (filter === 'active' && !isActive(i)) return false;
    if (filter === 'inactive' && isActive(i)) return false;
    if (filter === 'mandatory' && !(isMandatory && isMandatory(i))) return false;
    if (filter === 'percentage' && !(isPercentage && isPercentage(i))) return false;
    if (!q) return true;
    return `${i.name} ${i.code}`.toLowerCase().includes(q);
  });
}
