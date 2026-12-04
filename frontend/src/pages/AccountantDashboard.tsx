import { useEffect, useState, useMemo, useCallback, memo } from 'react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { dashboardApi } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr, Badge, NoticeBar,
  SearchInput, LoadingState, EmptyState, themeInputCls,
} from '../components/CuteUI';
import { DashSection } from '../components/DashUI';

const CLASS_ORDER = ['PG','Nursery','LKG','UKG','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten'];
function classSort(a: string, b: string) {
  const ia = CLASS_ORDER.indexOf(a), ib = CLASS_ORDER.indexOf(b);
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  return a.localeCompare(b);
}

const AnimatedNumber = memo(({ value, prefix = '' }: { value: number; prefix?: string }) => {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (value === 0) { setDisplay(0); return; }
    let start = 0;
    let rafId: number;
    const duration = 800;
    const step = (timestamp: number) => {
      if (!start) start = timestamp;
      const progress = Math.min((timestamp - start) / duration, 1);
      setDisplay(Math.floor(progress * value));
      if (progress < 1) rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [value]);
  return <>{prefix}{display.toLocaleString()}</>;
});

const statValue = (node: ReactNode) => node as unknown as string;

const TH_SORT = 'px-3 py-2.5 text-[11px] font-extrabold text-slate-400 uppercase tracking-wider whitespace-nowrap cursor-pointer hover:text-sky-500 select-none transition-colors text-left';
const TD = 'px-3 py-2.5';

export default function AccountantDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [studentSearch, setStudentSearch] = useState('');
  const [studentClassFilter, setStudentClassFilter] = useState('');
  const [studentSort, setStudentSort] = useState<{ key: string; dir: 'asc' | 'desc' }>({ key: 'full_name', dir: 'asc' });

  useEffect(() => {
    dashboardApi.getAccountantDashboard()
      .then(r => setData(r.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) return (
    <div className="max-w-3xl mx-auto">
      <Panel><LoadingState theme={THEMES.sky} label="Loading dashboard…" /></Panel>
    </div>
  );

  const { total_students, paid_invoices, partial_invoices, unpaid_invoices, total_paid, total_due, total_expenses, today_collection, today_expenses, total_cash_balance, total_bank_balance, total_staff, recent_payments, students_per_class, expense_categories, students: studentList, payroll, payroll_teaching, payroll_non_teaching, monthly_liability, salary_by_department, this_month_payroll, top_salary, recent_payslips } = data;

  // Payroll is absent on an older backend response, so fall back rather than
  // rendering NaN across the whole section.
  const npr = (v: any) => `NPR ${Math.round(Number(v || 0)).toLocaleString()}`;
  const payrollAll = payroll || { count: 0, gross: 0, deductions: 0, net: 0 };
  const payTeach = payroll_teaching || { count: 0, headcount: 0, gross: 0, net: 0 };
  const payNonTeach = payroll_non_teaching || { count: 0, headcount: 0, gross: 0, net: 0 };
  const liability = monthly_liability || { all: 0, teaching: 0, non_teaching: 0, staff_without_structure: 0 };
  const deptSalaries: any[] = salary_by_department || [];
  const monthPay = this_month_payroll || { year: '', month: '', count: 0, net: 0 };
  const topSalaries: any[] = top_salary || [];
  const recentSlips: any[] = recent_payslips || [];

  const totalStudents = total_students;
  const paidStudents = paid_invoices + partial_invoices;
  const partialStudents = 0;
  const unpaidStudents = unpaid_invoices;
  const totalPaid = total_paid;
  const totalDue = total_due;
  const totalExpenses = total_expenses;
  const totalCashBalance = total_cash_balance;
  const recentPayments = recent_payments;
  const studentsPerClass = students_per_class;

  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening';

  const expenseCatList = expense_categories.map((e: any, i: number) => ({
    ...e,
    color: ['bg-sky-500', 'bg-violet-500', 'bg-indigo-500', 'bg-amber-500', 'bg-emerald-500', 'bg-cyan-500', 'bg-rose-500'][i % 7],
    bg: ['bg-sky-50', 'bg-violet-50', 'bg-indigo-50', 'bg-amber-50', 'bg-emerald-50', 'bg-cyan-50', 'bg-rose-50'][i % 7],
  }));

  const summaryCards = [
    { label: "Today's Collection", value: today_collection, prefix: 'NPR ', icon: '💰', tint: 'bg-emerald-400' },
    { label: 'Total Collection', value: total_paid, prefix: 'NPR ', icon: '📈', tint: 'bg-sky-400' },
    { label: "Today's Expenses", value: today_expenses, prefix: 'NPR ', icon: '💸', tint: 'bg-rose-400' },
    { label: 'Outstanding Due', value: total_due, prefix: 'NPR ', icon: '⚠️', tint: 'bg-amber-400' },
  ];

  const statCards = [
    { label: 'Students', value: total_students, icon: '👥', tint: 'bg-sky-400' },
    { label: 'Staff', value: total_staff, icon: '👨‍💼', tint: 'bg-violet-400' },
    { label: 'Paid', value: paid_invoices + partial_invoices, icon: '✅', tint: 'bg-emerald-400' },
    { label: 'Unpaid', value: unpaid_invoices, icon: '❌', tint: 'bg-rose-400' },
    { label: 'Cash Balance', value: total_cash_balance, prefix: 'NPR ', icon: '💵', tint: 'bg-indigo-400' },
    { label: 'Monthly Payroll', value: Number(liability.all || 0), prefix: 'NPR ', icon: '👨‍🏫', tint: 'bg-violet-400' },
  ];

  /* ---------------- payroll cards ---------------- */
  // Salary is the second-biggest cost after fees, so it gets its own row rather
  // than being buried under the fee totals.
  const payrollCards = [
    { label: 'Payroll Paid (all time)', value: Number(payrollAll.net || 0), icon: '💰', tint: 'bg-emerald-400',
      hint: `${payrollAll.count || 0} payslip${payrollAll.count === 1 ? '' : 's'}` },
    { label: 'Teaching Staff', value: Number(payTeach.net || 0), icon: '🍎', tint: 'bg-sky-400',
      hint: `${payTeach.headcount || 0} teacher${payTeach.headcount === 1 ? '' : 's'}` },
    { label: 'Non-Teaching Staff', value: Number(payNonTeach.net || 0), icon: '🧰', tint: 'bg-amber-400',
      hint: `${payNonTeach.headcount || 0} staff` },
    { label: 'Deductions Held', value: Number(payrollAll.deductions || 0), icon: '🏦', tint: 'bg-indigo-400',
      hint: 'PF + SSF + CIT' },
  ];

  const totalDeptSalary = deptSalaries.reduce((a, b) => a + Number(b.net || 0), 0);
  const totalSalaryBill = Number(liability.all || 0) + Number(total_expenses || 0);
  const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  const quickActions = [
    { to: '/finance/fee-collection', label: 'Collect Fee', icon: '💰', color: 'from-[#0c2a4a] to-[#14497c]' },
    { to: '/finance/fee-invoice', label: 'Invoice', icon: '📄', color: 'from-[#113a63] to-[#1d5b96]' },
    { to: '/finance/add-expense', label: 'Add Expense', icon: '➕', color: 'from-rose-500 to-rose-600' },
    { to: '/finance/bank-accounts', label: 'Bank', icon: '🏦', color: 'from-[#14497c] to-[#2563a8]' },
    { to: '/finance/pay-salary', label: 'Pay Salary', icon: '👨‍💼', color: 'from-[#0e3a63] to-[#17518a]' },
    { to: '/reports/ledger-report', label: 'Reports', icon: '📊', color: 'from-[#1d5b96] to-[#2f7bb8]' },
  ];

  const totalExpCat = expenseCatList.reduce((a: number, b: any) => a + b.amount, 0);

  const notifications: { text: string; type: string; icon: string }[] = [];
  if (unpaid_invoices > 0) notifications.push({ text: `${unpaid_invoices} students with unpaid fees`, type: 'warning', icon: '⚠️' });
  if (total_due > 0) notifications.push({ text: `NPR ${total_due.toLocaleString()} outstanding`, type: 'danger', icon: '🔴' });
  if (Number(liability.staff_without_structure || 0) > 0)
    notifications.push({ text: `${liability.staff_without_structure} staff have no salary structure`, type: 'warning', icon: '👨‍🏫' });
  if (Number(monthPay.count || 0) === 0 && Number(monthPay.year || 0) > 0)
    notifications.push({ text: `No salary paid yet for ${MONTH_NAMES[Number(monthPay.month) - 1] || 'this'} ${monthPay.year}`, type: 'danger', icon: '⏳' });
  if (notifications.length === 0) notifications.push({ text: 'All clear! No pending items.', type: 'success', icon: '✅' });

  return (
    <div className="fin-dash animate-fadeIn max-w-7xl mx-auto">
      <PageHeader theme={THEMES.sky} dense emoji="🧮" decor={['☁️', '✨', '💫']}
        title={`${greeting}, ${user?.full_name || 'Accountant'}! 👋`}
        subtitle="Little Angel School — Complete financial overview 💙"
        badge={{ emoji: '🎒', value: total_students, label: 'Students' }} />

      <div className="flex items-center justify-end flex-wrap gap-2">
        <Link to="/finance/fee-collection"
          className="px-4 py-2 bg-white/80 backdrop-blur-md border border-white text-sky-700 text-xs font-bold rounded-full shadow-md shadow-sky-100/50 hover:shadow-lg hover:-translate-y-0.5 active:scale-95 transition-all">
          💰 Collect Fee
        </Link>
      </div>

      <DashSection emoji="💰" title="Money Today" sub="Cash in, cash out and what's still pending" tone="emerald">
        <div className="fin-stat-grid">
          {summaryCards.map(card => (
            <StatCard key={card.label} dense theme={THEMES.sky} emoji={card.icon} label={card.label} tint={card.tint}
              value={statValue(<AnimatedNumber value={card.value} prefix={card.prefix} />)} />
          ))}
        </div>
      </DashSection>

      <DashSection emoji="🧸" title="At a Glance" sub="People, invoices and balances" tone="violet">
        <div className="fin-stat-grid">
          {statCards.map(s => (
            <StatCard key={s.label} dense theme={THEMES.sky} emoji={s.icon} label={s.label} tint={s.tint}
              value={statValue(<AnimatedNumber value={s.value} prefix={s.prefix || ''} />)} />
          ))}
        </div>
      </DashSection>

      {/* ==================== PAYROLL ==================== */}
      <Panel className="p-4">
        <SectionTitle emoji="👨‍🏫" title="Staff Salary & Payroll"
          sub="What the teachers and support staff cost the school"
          right={
            <Link to="/payroll"
              className="text-[11px] font-bold text-sky-600 hover:text-indigo-600 hover:underline transition-colors">
              Open Payroll →
            </Link>
          } />

        {liability.staff_without_structure > 0 && (
          <NoticeBar tone="amber" emoji="⚠️">
            <b>{liability.staff_without_structure}</b> staff member(s) have no active salary structure, so
            they are missing from the monthly total. Set their structure in Payroll.
          </NoticeBar>
        )}

        <div className="fin-stat-grid mt-3">
          {payrollCards.map(c => (
            <StatCard key={c.label} dense theme={THEMES.sky} emoji={c.icon} label={c.label} tint={c.tint}
              hint={c.hint}
              value={statValue(<AnimatedNumber value={c.value} prefix="NPR " />)} />
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 mt-3.5">
          <Panel className="p-3.5 bg-gradient-to-br from-violet-50/70 to-sky-50/50 border-violet-100">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Monthly Salary Bill</p>
            <p className="text-2xl font-extrabold text-violet-700 font-heading mt-0.5">{npr(liability.all)}</p>
            <p className="text-[10px] text-slate-500 mt-1">
              🍎 Teaching {npr(liability.teaching)} · 🧰 Non-teaching {npr(liability.non_teaching)}
            </p>
            {monthPay.count > 0 ? (
              <p className="text-[10px] text-emerald-600 font-semibold mt-1.5">
                ✅ {monthPay.count} payslip(s) paid for {MONTH_NAMES[Number(monthPay.month) - 1] || ''} {monthPay.year} — {npr(monthPay.net)}
              </p>
            ) : (
              <p className="text-[10px] text-amber-600 font-semibold mt-1.5">
                    ⏳ No payslips marked paid for {MONTH_NAMES[Number(monthPay.month) - 1] || 'this'} {monthPay.year} yet
              </p>
            )}
          </Panel>

          <Panel className="p-3.5">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Salary by Department</p>
            {deptSalaries.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">No salary structures yet 🌱</p>
            ) : (
              <div className="space-y-2 mt-2.5">
                {deptSalaries.slice(0, 6).map(d => (
                  <div key={d.name}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] text-slate-600 font-medium truncate">{d.name}</span>
                      <span className="text-[11px] font-bold text-slate-700 ml-2 shrink-0">{npr(d.net)}</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-violet-500 to-sky-500 rounded-full transition-all"
                        style={{ width: `${totalDeptSalary > 0 ? (Number(d.net) / totalDeptSalary) * 100 : 0}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel className="p-3.5">
            <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Top Paid Staff</p>
            {topSalaries.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">No salary structures yet 🌱</p>
            ) : (
              <div className="space-y-1.5 mt-2.5">
                {topSalaries.slice(0, 6).map(s => (
                  <div key={s.id} className="flex items-center gap-2.5">
                    <span className={`w-7 h-7 rounded-xl flex items-center justify-center text-[10px] shrink-0 ${
                      s.category === 'Teaching'
                        ? 'bg-gradient-to-br from-sky-100 to-indigo-100'
                        : 'bg-gradient-to-br from-amber-100 to-rose-100'}`}>
                      {s.category === 'Teaching' ? '🍎' : '🧰'}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-bold text-slate-700 truncate">{s.name}</p>
                      <p className="text-[9px] text-slate-400 font-medium truncate">{s.staff_type}</p>
                    </div>
                    <span className="text-[11px] font-extrabold text-violet-700 shrink-0">{npr(s.net)}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>

        {recentSlips.length > 0 && (
          <div className="mt-3.5 overflow-x-auto">
            <table className="cute-table fin-table"><caption className="cute-caption">📋 Money Today</caption>
              <thead className="border-b border-slate-100">
                <tr>
                  <Th dense>Payslip No</Th>
                  <Th dense>Staff</Th>
                  <Th dense className="hidden lg:table-cell">Type</Th>
                  <Th dense>Period</Th>
                  <Th dense align="right" className="num">Gross</Th>
                  <Th dense align="right" className="num">Deductions</Th>
                  <Th dense align="right" className="num">Net Paid</Th>
                  <Th dense>Status</Th>
                </tr>
              </thead>
              <tbody>
                {recentSlips.map(p => (
                  <tr key={p.id} className="border-b border-slate-50 hover:bg-sky-50/40 transition-colors">
                    <td className={`${TD} font-mono text-[10px] text-slate-500 whitespace-nowrap`}>{p.payslip_no}</td>
                    <td className={`${TD} name-cell font-semibold text-slate-700`}>{p.name}</td>
                    <td className={`${TD} text-slate-500 hidden lg:table-cell`}>{p.employee_code}</td>
                    <td className={`${TD} text-slate-500 whitespace-nowrap`}>
                      {MONTH_NAMES[Number(p.month) - 1] || p.month} {p.year}
                    </td>
                    <td className={`${TD} num font-semibold`}>{npr(p.gross)}</td>
                    <td className={`${TD} num text-rose-500`}>{npr(Number(p.gross) - Number(p.net))}</td>
                    <td className={`${TD} num font-extrabold text-emerald-600`}>{npr(p.net)}</td>
                    <td className={TD}>
                      <Badge tone={p.status === 'Paid' ? 'emerald' : p.status === 'Cancelled' ? 'rose' : 'slate'}>
                        {p.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-3 bg-slate-50 rounded-2xl p-3 border border-slate-100">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Where the money goes</span>
            <span className="text-[11px] font-extrabold text-violet-700">
              Salary {totalSalaryBill > 0 ? Math.round((Number(liability.all) / totalSalaryBill) * 100) : 0}%
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-violet-500 to-sky-500 rounded-full transition-all"
              style={{ width: `${totalSalaryBill > 0 ? (Number(liability.all) / totalSalaryBill) * 100 : 0}%` }} />
          </div>
          <div className="flex items-center justify-between mt-2">
            <span className="text-[10px] text-violet-600 font-semibold">Salaries {npr(liability.all)}</span>
            <span className="text-[10px] text-rose-500 font-semibold">Other expenses {npr(total_expenses)}</span>
          </div>
        </div>
      </Panel>

      <Panel className="p-4">
        <SectionTitle emoji="⚡" title="Quick Actions" sub="Jump straight into the finance desk" />
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 mt-3">
          {quickActions.map(action => (
            <Link key={action.to} to={action.to}
              className={`flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-gradient-to-r ${action.color} text-white shadow-md hover:shadow-lg hover:scale-[1.03] active:scale-95 transition-all duration-200`}>
              <span className="text-xl">{action.icon}</span>
              <span className="text-[9px] font-bold text-center leading-tight">{action.label}</span>
            </Link>
          ))}
        </div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        <Panel className="lg:col-span-2 p-4">
          <SectionTitle emoji="📊" title="Fee Overview" sub="Who has paid, and who still owes" />
          <div className="grid grid-cols-3 gap-2.5 mt-3">
            <div className="rounded-2xl p-3 text-center bg-gradient-to-br from-sky-50 to-indigo-50 border border-sky-100">
              <div className="w-8 h-8 mx-auto rounded-xl bg-gradient-to-br from-sky-400 to-indigo-400 flex items-center justify-center text-sm shadow-md">👥</div>
              <p className="text-xl font-extrabold text-slate-800 mt-1 font-heading">{total_students}</p>
              <p className="text-[10px] font-semibold text-sky-600 uppercase tracking-wider">Total Students</p>
            </div>
            <div className="rounded-2xl p-3 text-center bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-100">
              <div className="w-8 h-8 mx-auto rounded-xl bg-gradient-to-br from-emerald-400 to-teal-400 flex items-center justify-center text-sm shadow-md">✅</div>
              <p className="text-xl font-extrabold text-emerald-700 mt-1 font-heading">{paid_invoices + partial_invoices}</p>
              <p className="text-[10px] font-semibold text-emerald-600 uppercase tracking-wider">Paid</p>
            </div>
            <div className="rounded-2xl p-3 text-center bg-gradient-to-br from-rose-50 to-orange-50 border border-rose-100">
              <div className="w-8 h-8 mx-auto rounded-xl bg-gradient-to-br from-rose-400 to-rose-500 flex items-center justify-center text-sm shadow-md">❌</div>
              <p className="text-xl font-extrabold text-rose-700 mt-1 font-heading">{unpaid_invoices}</p>
              <p className="text-[10px] font-semibold text-rose-500 uppercase tracking-wider">Unpaid</p>
            </div>
          </div>

          <div className="mt-3 bg-slate-50 rounded-2xl p-3 border border-slate-100">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Collection Progress</span>
              <span className="text-[11px] font-extrabold text-sky-700">{total_paid > 0 ? Math.round((total_paid / (total_paid + total_due)) * 100) : 0}%</span>
            </div>
            <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-sky-500 to-indigo-500 rounded-full transition-all" style={{ width: `${total_paid + total_due > 0 ? (total_paid / (total_paid + total_due)) * 100 : 0}%` }} />
            </div>
            <div className="flex items-center justify-between mt-2">
              <span className="text-[10px] text-emerald-600 font-semibold">NPR {total_paid.toLocaleString()}</span>
              <span className="text-[10px] text-rose-500 font-semibold">NPR {total_due.toLocaleString()}</span>
            </div>
          </div>
        </Panel>

        <Panel className="p-4">
          <SectionTitle emoji="💸" title="Expenses" sub="Spend by category"
            right={
              <Link to="/finance/add-expense"
                className="text-[11px] font-bold text-sky-600 hover:text-indigo-600 hover:underline transition-colors">
                View All →
              </Link>
            } />
          <div className="mt-3 text-center pb-3 border-b border-slate-100">
            <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Total Spent</p>
            <p className="text-xl font-extrabold text-rose-600 font-heading">NPR {total_expenses.toLocaleString()}</p>
          </div>
          {expenseCatList.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">No expenses yet 🌱</p>
          ) : (
            <div className="space-y-2.5 mt-3">
              {expenseCatList.slice(0, 5).map((cat: any, i: number) => (
                <div key={i}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] text-slate-600 font-medium truncate">{cat.name}</span>
                    <span className="text-[11px] font-bold text-slate-700 ml-2 shrink-0">NPR {cat.amount.toLocaleString()}</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full ${cat.color} rounded-full transition-all`} style={{ width: `${totalExpCat > 0 ? (cat.amount / totalExpCat) * 100 : 0}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        <Panel className="p-4">
          <SectionTitle emoji="🎓" title="By Class" sub="Strongest classes first" />
          {Object.entries(students_per_class).length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">No class data yet 🌱</p>
          ) : (
            <div className="space-y-2.5 mt-3">
              {Object.entries(students_per_class as Record<string, number>).sort(([, a], [, b]) => b - a).slice(0, 8).map(([cls, count], i) => (
                <div key={i} className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-[10px] shrink-0">🎒</span>
                  <span className="text-[11px] text-slate-600 font-semibold w-16 truncate">{cls}</span>
                  <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-sky-500 to-violet-500 rounded-full transition-all" style={{ width: `${(count as number / total_students) * 100}%` }} />
                  </div>
                  <span className="text-[11px] font-extrabold text-sky-700 w-6 text-right">{count as number}</span>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel className="p-4">
          <SectionTitle emoji="🏦" title="Cash & Bank" sub="Available balances" />
          <div className="space-y-2.5 mt-3">
            <div className="flex items-center gap-3 bg-gradient-to-br from-emerald-50 to-teal-50 rounded-2xl p-3 border border-emerald-100">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-400 flex items-center justify-center text-sm shadow-md">💵</span>
              <div className="min-w-0">
                <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Cash Balance</p>
                <p className="text-base font-extrabold text-emerald-700 font-heading">NPR {total_cash_balance.toLocaleString()}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 bg-gradient-to-br from-sky-50 to-indigo-50 rounded-2xl p-3 border border-sky-100">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-400 flex items-center justify-center text-sm shadow-md">🏦</span>
              <div className="min-w-0">
                <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Bank Balance</p>
                <p className="text-base font-extrabold text-sky-700 font-heading">NPR {(total_bank_balance || 0).toLocaleString()}</p>
              </div>
            </div>
          </div>
        </Panel>

        <Panel className="p-4">
          <SectionTitle emoji="📜" title="Recent Payments" sub="Latest fee receipts"
            right={
              <Link to="/finance/fee-collection"
                className="text-[11px] font-bold text-sky-600 hover:text-indigo-600 hover:underline transition-colors">
                Collect Fee →
              </Link>
            } />
          {recent_payments.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">No payments yet 🌱</p>
          ) : (
            <div className="space-y-1 mt-3">
              {recent_payments.map((p: any, i: number) => (
                <div key={i} className="flex items-center gap-2.5 p-2 rounded-xl hover:bg-sky-50/60 transition-colors">
                  <div className="w-8 h-8 bg-gradient-to-br from-sky-400 to-indigo-400 rounded-xl flex items-center justify-center text-sm shrink-0 shadow-sm">💰</div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-semibold text-slate-700 truncate">{p.student_name}</p>
                    <p className="text-[10px] text-slate-400">{p.date}</p>
                  </div>
                  <span className="text-[11px] font-bold text-emerald-600 shrink-0">NPR {p.amount.toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {notifications.map((n, i) => (
          <NoticeBar key={i} tone={n.type === 'danger' ? 'rose' : n.type === 'warning' ? 'amber' : 'emerald'} emoji={n.icon}>
            {n.text}
          </NoticeBar>
        ))}
      </div>

      <Panel className="p-4">
        <SectionTitle emoji="🤖" title="AI Financial Insights" sub="Smart reads on today's numbers"
          right={
            <Link to="/ai-chat"
              className="text-[11px] font-bold text-violet-600 hover:text-indigo-600 hover:underline transition-colors">
              Open AI Chat →
            </Link>
          } />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-3">
          <div className="bg-white rounded-2xl p-3 border border-violet-100 shadow-sm">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="w-8 h-8 bg-gradient-to-br from-violet-400 to-indigo-400 rounded-xl flex items-center justify-center text-sm shadow-sm">🔮</span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-700 truncate">Fee Prediction</p>
                <p className="text-[10px] text-slate-400 truncate">AI-powered analysis</p>
              </div>
            </div>
            <p className="text-lg font-extrabold text-slate-800 font-heading">{unpaid_invoices}</p>
            <p className="text-[10px] text-violet-600 font-semibold mt-0.5">Students need reminders</p>
            {total_due > 0 && <p className="text-[10px] text-amber-600 font-semibold">NPR {total_due.toLocaleString()} at risk</p>}
          </div>
          <div className="bg-white rounded-2xl p-3 border border-emerald-100 shadow-sm">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="w-8 h-8 bg-gradient-to-br from-emerald-400 to-teal-400 rounded-xl flex items-center justify-center text-sm shadow-sm">📊</span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-700 truncate">Collection Trend</p>
                <p className="text-[10px] text-slate-400 truncate">This month's pattern</p>
              </div>
            </div>
            <p className="text-lg font-extrabold text-emerald-700 font-heading">{totalPaid > 0 ? Math.round((today_collection / Math.max(totalPaid, 1)) * 100) : 0}%</p>
            <p className="text-[10px] text-slate-500 font-semibold mt-0.5">of monthly target collected today</p>
            {today_collection > 0 && <p className="text-[10px] text-emerald-600 font-semibold">NPR {today_collection.toLocaleString()} today</p>}
          </div>
          <div className="bg-white rounded-2xl p-3 border border-amber-100 shadow-sm">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="w-8 h-8 bg-gradient-to-br from-amber-400 to-orange-400 rounded-xl flex items-center justify-center text-sm shadow-sm">⚡</span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-slate-700 truncate">AI Suggestions</p>
                <p className="text-[10px] text-slate-400 truncate">Smart recommendations</p>
              </div>
            </div>
            <div className="space-y-1.5">
              {unpaid_invoices > 0 && <p className="text-[10px] text-amber-700 bg-amber-50 rounded-lg px-2 py-1">Send reminders to {unpaid_invoices} unpaid students</p>}
              {total_due > totalPaid * 0.3 && <p className="text-[10px] text-rose-700 bg-rose-50 rounded-lg px-2 py-1">Outstanding exceeds 30% — escalate collection</p>}
              {unpaid_invoices === 0 && <p className="text-[10px] text-emerald-700 bg-emerald-50 rounded-lg px-2 py-1">All fees up to date — great job!</p>}
            </div>
          </div>
        </div>
      </Panel>

      {(() => {
        const uniqueClasses = [...new Map(studentList.filter((s: any) => s.class_room_name || s.current_class_name).map((s: any) => [String(s.current_class ?? ''), String(s.class_room_name || s.current_class_name)])).entries()]
          .sort((a: any, b: any) => classSort(a[1], b[1])) as [string, string][];

        const filtered = studentList.filter((s: any) => {
          if (studentClassFilter && String(s.current_class) !== studentClassFilter) return false;
          if (studentSearch) {
            const q = studentSearch.toLowerCase();
            const match = s.full_name?.toLowerCase().includes(q) || s.first_name?.toLowerCase().includes(q)
              || s.admission_no?.toLowerCase().includes(q) || s.roll_no?.toLowerCase().includes(q);
            if (!match) return false;
          }
          return true;
        }).sort((a: any, b: any) => {
          const k = studentSort.key;
          const av = a[k] || '';
          const bv = b[k] || '';
          if (typeof av === 'number') return studentSort.dir === 'asc' ? av - bv : bv - av;
          return studentSort.dir === 'asc' ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
        });

        const toggleSort = (key: string) => {
          setStudentSort(prev => prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' });
        };
        const sortIcon = (key: string) => studentSort.key === key ? (studentSort.dir === 'asc' ? ' ↑' : ' ↓') : '';

        return (
          <Panel>
            <div className="px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-sky-50/80 to-indigo-50/40">
              <SectionTitle emoji="👥" title="Students" sub={`${studentList.length} total`}
                right={
                  <div className="flex items-center gap-2 flex-wrap">
                    <SearchInput value={studentSearch} onChange={setStudentSearch} placeholder="Search name, adm no..." />
                    <select value={studentClassFilter} onChange={e => setStudentClassFilter(e.target.value)}
                      className={`${themeInputCls(THEMES.sky)} !py-2 !w-40 !text-xs`}>
                      <option value="">All Classes</option>
                      {uniqueClasses.map(([id, name]) => <option key={id} value={id}>{String(name)}</option>)}
                    </select>
                    <Link to="/students"
                      className="px-3 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white text-[11px] font-bold rounded-2xl shadow-md shadow-sky-200/50 hover:shadow-lg transition-all">
                      View All →
                    </Link>
                  </div>
                } />
            </div>

            {filtered.length === 0 ? (
              <EmptyState theme={THEMES.sky} emoji="📭" title="No students found"
                hint="Try a different search term or pick another class." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table fin-table"><caption className="cute-caption">📋 Money Today</caption>
                  <thead className="border-b border-slate-100">
                    <tr>
                      <Th className="w-10">#</Th>
                      {[
                        { key: 'full_name', label: 'Student', w: '' },
                        { key: 'admission_no', label: 'Adm No', w: '' },
                        { key: 'class_room_name', label: 'Class', w: '' },
                        { key: 'roll_no', label: 'Roll', w: 'hidden lg:table-cell' },
                        { key: 'father_name', label: 'Father', w: 'hidden xl:table-cell' },
                        { key: 'phone', label: 'Phone', w: 'hidden xl:table-cell' },
                      ].map(col => (
                        <th key={col.key} onClick={() => toggleSort(col.key === 'class_room_name' ? 'current_class_name' : col.key)}
                          className={`${TH_SORT} ${col.w}`}>
                          {col.label}{sortIcon(col.key === 'class_room_name' ? 'current_class_name' : col.key)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.slice(0, 20).map((s: any, idx: number) => (
                      <Tr key={s.id} theme={THEMES.sky} onClick={() => navigate(`/students/${s.id}/profile`)}>
                        <td className={`${TD} text-slate-400`}>{idx + 1}</td>
                        <td className={TD}>
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 bg-gradient-to-br from-sky-400 to-indigo-400 rounded-xl flex items-center justify-center text-sm shrink-0 shadow-sm">
                              {s.gender === 'M' ? '👦' : s.gender === 'F' ? '👧' : '🧑'}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-700 truncate">{s.full_name}</p>
                              {s.gender && <p className="text-[10px] text-slate-400">{s.gender === 'M' ? 'Male' : 'Female'}</p>}
                            </div>
                          </div>
                        </td>
                        <td className={TD}>
                          <span className="font-mono text-[10px] px-2 py-0.5 bg-sky-50 text-sky-700 font-bold rounded-md">{s.admission_no}</span>
                        </td>
                        <td className={TD}>
                          <Badge tone="violet">{s.class_room_name || s.current_class_name || '-'}</Badge>
                        </td>
                        <td className={`${TD} text-slate-500 hidden lg:table-cell`}>{s.roll_no || '-'}</td>
                        <td className={`${TD} text-slate-500 hidden xl:table-cell max-w-[140px] truncate`}>{s.father_name || '-'}</td>
                        <td className={`${TD} text-slate-500 hidden xl:table-cell`}>{s.phone || s.father_phone || '-'}</td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {filtered.length > 20 && (
              <div className="px-4 py-2.5 border-t border-slate-100 text-center text-[11px] text-slate-400">
                Showing 20 of {filtered.length} students. <Link to="/students" className="text-sky-600 font-bold hover:underline">View All →</Link>
              </div>
            )}
          </Panel>
        );
      })()}
    </div>
  );
}
