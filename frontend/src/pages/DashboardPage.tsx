import { useEffect, useState, useMemo } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { dashboardApi, payments, expenses, invoices, students, schoolSetup } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import type { DashboardData, Payment, Expense, Invoice, QuickAction } from '../types';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, LineChart, Line,
} from 'recharts';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr, Badge,
  LoadingState, EmptyState, inputCls, Field, Modal, GroupLabel,
} from '../components/CuteUI';

const COLORS = ['#075985', '#0284C7', '#14B8A6', '#10b981', '#8b5cf6', '#ec4899', '#ef4444'];

const AnimatedNumber = ({ value, prefix = '', suffix = '' }: { value: number; prefix?: string; suffix?: string }) => {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    let start = 0;
    const duration = 800;
    const step = (timestamp: number) => {
      if (!start) start = timestamp;
      const progress = Math.min((timestamp - start) / duration, 1);
      setDisplay(Math.floor(progress * value));
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [value]);
  return <>{prefix}{display.toLocaleString()}{suffix}</>;
};

const statValue = (node: ReactNode) => node as unknown as string;

const TD = 'px-3 py-2.5';

export default function DashboardPage() {
  const { currentYear } = useActiveAcademicYear();
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [paymentList, setPaymentList] = useState<Payment[]>([]);
  const [expenseList, setExpenseList] = useState<Expense[]>([]);
  const [invoiceList, setInvoiceList] = useState<Invoice[]>([]);
  const [studentList, setStudentList] = useState<any[]>([]);
  const [studentCount, setStudentCount] = useState(0);
  const [studentLoading, setStudentLoading] = useState(false);
  const [quickActions, setQuickActions] = useState<QuickAction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showManageModal, setShowManageModal] = useState(false);
  const [editingAction, setEditingAction] = useState<QuickAction | null>(null);
  const [actionForm, setActionForm] = useState({ label: '', icon: '⭐', route: '', color: 'bg-gradient-to-r from-[#0284C7] to-[#14B8A6]', order: 0, is_active: true });

  useEffect(() => {
    const yearParams = currentYear ? { academic_year: currentYear.id } : {};
    Promise.allSettled([
      dashboardApi.get(),
      // Only the rows the widgets actually render. Every total/sum on this page
      // comes from the aggregate endpoint above - fetching whole tables here to
      // `reduce()` them in the browser was what made the dashboard crawl.
      payments.list({ page_size: 60, ordering: '-date', ...yearParams })
        .then(r => setPaymentList(r.data.results || r.data || [])),
      expenses.list({ page_size: 60, ordering: '-date', ...yearParams })
        .then(r => setExpenseList(r.data.results || r.data || [])),
      invoices.list({ page_size: 50, ordering: '-balance', ...yearParams })
        .then(r => setInvoiceList(r.data.results || r.data || [])),
      schoolSetup.quickActions.list().then(r => setQuickActions((r.data.results || r.data || []).filter((a: QuickAction) => a.is_active))),
    ]).then((results) => {
      const dashResult = results[0];
      if (dashResult.status === 'fulfilled') setDashboard(dashResult.value.data);
      if (dashResult.status === 'rejected') setError(dashResult.reason?.message || 'Failed to load dashboard');
      setLoading(false);
    });
  }, [currentYear?.id]);

  useEffect(() => {
    const yearParams = currentYear ? { academic_year: currentYear.id } : {};
    setStudentLoading(true);
    students.list({ page_size: 200, ...yearParams })
      .then(r => { setStudentList(r.data.results || []); setStudentCount(r.data.count || 0); })
      .catch(() => { setStudentList([]); setStudentCount(0); })
      .finally(() => setStudentLoading(false));
  }, [currentYear?.id]);

  // Headline numbers come from the server-side aggregate endpoint so they stay
  // correct no matter how many rows exist. The fetched lists only back the
  // small tables and charts below.
  const totalStudents = dashboard?.total_students ?? studentCount;
  const totalFeeCollected = Number(dashboard?.monthly_collection ?? 0);
  const pendingFees = Number(dashboard?.due_amount ?? 0);
  const totalExpenses = Number((dashboard as any)?.total_expenses ?? 0);
  const netIncome = totalFeeCollected - totalExpenses;

  const incomeExpenseData = useMemo(() => {
    const months = ['Baisakh','Jestha','Ashadh','Shrawan','Bhadra','Ashwin','Kartik','Mangsir','Poush','Magh','Falgun','Chaitra'];
    const rows = (dashboard as any)?.income_expense_data as { month: any; income: number; expense: number }[] | undefined;
    if (Array.isArray(rows) && rows.length) {
      return months.map((m, i) => ({
        month: m,
        income: Number(rows[i]?.income ?? 0),
        expense: Number(rows[i]?.expense ?? 0),
      }));
    }
    const today = new Date();
    const year = today.getFullYear();
    return months.map((m, i) => ({
      month: m,
      income: paymentList
        .filter(p => new Date(p.date).getFullYear() === year && new Date(p.date).getMonth() === i)
        .reduce((s, p) => s + Number(p.amount || 0), 0),
      expense: expenseList
        .filter(e => new Date(e.date).getFullYear() === year && new Date(e.date).getMonth() === i)
        .reduce((s, e) => s + Number(e.amount || 0), 0),
    }));
  }, [dashboard, paymentList, expenseList]);

  const dailyTrend = useMemo(() => {
    const days: { date: string; collection: number; expense: number }[] = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const ds = d.toISOString().split('T')[0];
      const dayCollection = paymentList
        .filter(p => p.date === ds)
        .reduce((s, p) => s + Number(p.amount || 0), 0);
      const dayExpense = expenseList
        .filter(e => e.date === ds)
        .reduce((s, e) => s + Number(e.amount || 0), 0);
      days.push({ date: ds, collection: dayCollection, expense: dayExpense });
    }
    return days;
  }, [paymentList, expenseList]);

  const paymentModeData = useMemo(() => {
    const modes: Record<string, number> = {};
    for (const p of paymentList) {
      const m = p.payment_mode || 'Cash';
      modes[m] = (modes[m] || 0) + Number(p.amount || 0);
    }
    return Object.entries(modes).map(([name, value]) => ({ name, value }));
  }, [paymentList]);

  const recentTransactions = useMemo(() => {
    const txns: any[] = [];
    for (const p of paymentList.slice(0, 10)) {
      txns.push({ id: p.payment_no, date: p.date, amount: Number(p.amount || 0), type: 'income', mode: p.payment_mode, desc: `Fee payment - ${p.student_name}` });
    }
    for (const e of expenseList.slice(0, 10)) {
      txns.push({ id: e.id, date: e.date, amount: Number(e.amount || 0), type: 'expense', mode: e.payment_mode, desc: e.title });
    }
    return txns.sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 15);
  }, [paymentList, expenseList]);

  const pendingFeeStudents = useMemo(() => {
    return invoiceList
      .filter(i => i.status !== 'paid')
      .map(i => ({
        student: i.student_name,
        admission: i.student_admission,
        class: i.class_name,
        total: Number(i.total_amount || 0),
        paid: Number(i.amount_paid || 0),
        due: Number(i.balance) || 0,
        status: i.status,
        dueDate: i.due_date,
      }))
      .sort((a, b) => b.due - a.due)
      .slice(0, 8);
  }, [invoiceList]);

  if (loading) return (
    <div className="max-w-3xl mx-auto">
      <Panel><LoadingState theme={THEMES.sky} label="Loading dashboard…" /></Panel>
    </div>
  );

  if (error || !dashboard) return (
    <div className="max-w-3xl mx-auto">
      <Panel>
        <EmptyState theme={THEMES.sky} emoji="😢" title="Failed to load dashboard"
          hint={error || 'No data available'}
          actionLabel="Retry" onAction={() => window.location.reload()} />
      </Panel>
    </div>
  );

  return (
    <div className="animate-fadeIn space-y-3.5 max-w-7xl mx-auto">
      <PageHeader theme={THEMES.sky} dense emoji="🏫" title="Dashboard Overview" decor={['☁️', '✨', '💫']}
        subtitle="Little Angel School — Complete financial overview 💙"
        badge={{ emoji: '🎒', value: studentLoading ? '—' : totalStudents, label: 'Students' }} />

      <div className="flex items-center justify-end flex-wrap gap-2">
        <Link to="/finance/fee-collection"
          className="px-4 py-2 bg-white/80 backdrop-blur-md border border-white text-sky-700 text-xs font-bold rounded-full shadow-md shadow-sky-100/50 hover:shadow-lg hover:-translate-y-0.5 active:scale-95 transition-all">
          💰 Collect Fee
        </Link>
        <Link to="/finance/add-expense"
          className="px-4 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white text-xs font-bold rounded-full shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all">
          ➕ Add Expense
        </Link>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="👥" label="Total Students" tint="bg-sky-400"
          value={statValue(<AnimatedNumber value={totalStudents} />)} />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Total Fee Collected" tint="bg-emerald-400"
          value={statValue(<AnimatedNumber value={totalFeeCollected} prefix="NPR " />)} />
        <StatCard dense theme={THEMES.sky} emoji="⚠️" label="Pending Fees" tint="bg-amber-400"
          value={statValue(<AnimatedNumber value={pendingFees} prefix="NPR " />)} />
        <StatCard dense theme={THEMES.sky} emoji="💸" label="Total Expenses" tint="bg-rose-400"
          value={statValue(<AnimatedNumber value={totalExpenses} prefix="NPR " />)} />
        <StatCard dense theme={THEMES.sky} emoji="📈" label="Net Income"
          tint={netIncome >= 0 ? 'bg-indigo-400' : 'bg-rose-400'}
          hint={netIncome >= 0 ? 'Healthy surplus' : 'Spending over income'}
          value={statValue(<AnimatedNumber value={netIncome} prefix="NPR " />)} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        <Panel className="lg:col-span-2 p-4">
          <SectionTitle emoji="💰" title="Income vs Expense" sub="Month by month across the year" />
          <div className="h-64 mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={incomeExpenseData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="month" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                <YAxis tick={{ fontSize: 10 }} stroke="#94a3b8" />
                <Tooltip formatter={(value: any) => [`NPR ${Number(value).toLocaleString()}`, '']} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Bar dataKey="income" fill="url(#incomeGradient)" radius={[6, 6, 0, 0]} name="Income" />
                <Bar dataKey="expense" fill="url(#expenseGradient)" radius={[6, 6, 0, 0]} name="Expense" />
                <defs>
                  <linearGradient id="incomeGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" />
                    <stop offset="100%" stopColor="#059669" />
                  </linearGradient>
                  <linearGradient id="expenseGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ef4444" />
                    <stop offset="100%" stopColor="#dc2626" />
                  </linearGradient>
                </defs>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="p-4">
          <SectionTitle emoji="💳" title="Payment Methods" sub="Share of collection" />
          <div className="h-64 mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={paymentModeData} cx="50%" cy="50%" outerRadius={90} dataKey="value" label={({ name, percent }) => `${name} ${((percent || 0) * 100).toFixed(0)}%`} labelLine={false} fontSize={9}>
                  {paymentModeData.map((entry, index) => (
                    <Cell key={index} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value: any) => `NPR ${Number(value).toLocaleString()}`} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel className="p-4">
        <SectionTitle emoji="📈" title="Last 7 Days Collection & Expense Trend" sub="Rolling week snapshot" />
        <div className="h-52 mt-2">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={dailyTrend}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="#94a3b8" />
              <YAxis tick={{ fontSize: 10 }} stroke="#94a3b8" />
              <Tooltip formatter={(value: any) => `NPR ${Number(value).toLocaleString()}`} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              <Line type="monotone" dataKey="collection" stroke="#10b981" strokeWidth={3} name="Collection" dot={{ r: 4, fill: '#10b981' }} activeDot={{ r: 6 }} />
              <Line type="monotone" dataKey="expense" stroke="#ef4444" strokeWidth={3} name="Expense" dot={{ r: 4, fill: '#ef4444' }} activeDot={{ r: 6 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        <Panel className="lg:col-span-2">
          <div className="px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-sky-50/80 to-indigo-50/40">
            <SectionTitle emoji="⏰" title="Pending Fees"
              sub={`${pendingFeeStudents.length} student${pendingFeeStudents.length === 1 ? '' : 's'} with a balance`}
              right={
                <Link to="/reports/outstanding-due"
                  className="text-[11px] font-bold text-sky-600 hover:text-indigo-600 hover:underline transition-colors">
                  View All →
                </Link>
              } />
          </div>
          {pendingFeeStudents.length === 0 ? (
            <EmptyState theme={THEMES.sky} emoji="🎉" title="No pending fees"
              hint="Every invoice is settled — nothing to chase today." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th>Student</Th>
                    <Th>Admission</Th>
                    <Th className="hidden md:table-cell">Class</Th>
                    <Th align="right">Total</Th>
                    <Th align="right" className="hidden sm:table-cell">Paid</Th>
                    <Th align="right">Due</Th>
                    <Th align="right">Status</Th>
                    <Th align="right">Action</Th>
                  </tr>
                </thead>
                <tbody>
                  {pendingFeeStudents.map((s, i) => (
                    <Tr key={i} theme={THEMES.sky}>
                      <td className={TD}>
                        <div className="flex items-center gap-2.5">
                          <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-xs">🎒</span>
                          <span className="font-bold text-slate-700 truncate max-w-[140px]">{s.student}</span>
                        </div>
                      </td>
                      <td className={TD}>
                        <span className="font-mono text-[10px] px-2 py-0.5 bg-slate-100 rounded-md text-slate-600">{s.admission || '—'}</span>
                      </td>
                      <td className={`${TD} hidden md:table-cell text-slate-500`}>{s.class || '—'}</td>
                      <td className={`${TD} text-right font-mono text-slate-600`}>NPR {s.total.toLocaleString()}</td>
                      <td className={`${TD} text-right font-mono text-emerald-600 hidden sm:table-cell`}>NPR {s.paid.toLocaleString()}</td>
                      <td className={`${TD} text-right font-mono font-bold text-rose-600`}>NPR {s.due.toLocaleString()}</td>
                      <td className={`${TD} text-right`}>
                        <Badge tone={s.status === 'partial' || s.status === 'paid' ? 'emerald' : 'rose'}>
                          {(s.status === 'partial' ? 'paid' : s.status).toUpperCase()}
                        </Badge>
                      </td>
                      <td className={`${TD} text-right`}>
                        <Link to={`/finance/fee-collection`}
                          className="text-[11px] font-bold text-sky-600 hover:text-indigo-600 hover:underline transition-colors">Collect</Link>
                      </td>
                    </Tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel className="p-4">
          <SectionTitle emoji="⚡" title="Quick Actions" sub="Your saved shortcuts"
            right={
              <button onClick={() => setShowManageModal(true)}
                className="text-[11px] font-bold text-sky-600 hover:text-indigo-600 hover:underline transition-colors">
                ⚙️ Manage
              </button>
            } />
          <div className="space-y-2 mt-3">
            {quickActions.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">No quick actions yet — tap Manage to add some 🌟</p>
            ) : quickActions.map(action => (
              <Link key={action.id} to={action.route}
                className={`group flex items-center gap-3 p-2.5 rounded-2xl text-white text-xs font-bold transition-all duration-200 shadow-md hover:shadow-lg hover:scale-[1.02] active:scale-95 ring-1 ring-white/30 ${action.color}`}>
                <span className="w-7 h-7 rounded-xl bg-white/25 backdrop-blur-sm flex items-center justify-center group-hover:scale-110 transition-transform shrink-0">{action.icon}</span>
                <span className="truncate">{action.label}</span>
              </Link>
            ))}
          </div>
        </Panel>
      </div>

      {showManageModal && (
        <Modal theme={THEMES.sky} emoji="⚙️" title="Manage Quick Actions"
          subtitle="Add or edit your shortcut buttons"
          onClose={() => { setShowManageModal(false); setEditingAction(null); }}
          footer={
            <div className="flex gap-2">
              <button onClick={async () => {
                try {
                  if (editingAction) {
                    await schoolSetup.quickActions.update(editingAction.id, actionForm);
                  } else {
                    await schoolSetup.quickActions.create(actionForm);
                  }
                  const res = await schoolSetup.quickActions.list();
                  setQuickActions((res.data.results || res.data || []).filter((a: QuickAction) => a.is_active));
                  setActionForm({ label: '', icon: '⭐', route: '', color: 'bg-gradient-to-r from-indigo-400 to-indigo-600', order: 0, is_active: true });
                  setEditingAction(null);
                } catch (err) {
                  console.error(err);
                }
              }} className="px-5 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all">
                {editingAction ? 'Update' : 'Add'}
              </button>
              {editingAction && (
                <button onClick={async () => {
                  await schoolSetup.quickActions.delete(editingAction.id);
                  const res = await schoolSetup.quickActions.list();
                  setQuickActions((res.data.results || res.data || []).filter((a: QuickAction) => a.is_active));
                  setEditingAction(null);
                  setActionForm({ label: '', icon: '⭐', route: '', color: 'bg-gradient-to-r from-indigo-400 to-indigo-600', order: 0, is_active: true });
                }} className="px-5 py-2 bg-gradient-to-r from-rose-500 to-rose-600 text-white rounded-xl text-xs font-bold shadow-lg shadow-rose-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all">
                  Delete
                </button>
              )}
            </div>
          }>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Label"><input type="text" className={inputCls} value={actionForm.label} onChange={e => setActionForm({ ...actionForm, label: e.target.value })} /></Field>
            <Field label="Icon (emoji)"><input type="text" className={inputCls} value={actionForm.icon} onChange={e => setActionForm({ ...actionForm, icon: e.target.value })} /></Field>
            <Field label="Route"><input type="text" className={inputCls} value={actionForm.route} onChange={e => setActionForm({ ...actionForm, route: e.target.value })} /></Field>
            <Field label="Color Classes"><input type="text" className={inputCls} value={actionForm.color} onChange={e => setActionForm({ ...actionForm, color: e.target.value })} /></Field>
            <Field label="Order"><input type="number" className={inputCls} value={actionForm.order} onChange={e => setActionForm({ ...actionForm, order: parseInt(e.target.value) || 0 })} /></Field>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100">
            <GroupLabel emoji="🗂️">Existing Actions</GroupLabel>
            <div className="space-y-2 mt-2.5">
              {quickActions.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-3">Nothing saved yet 🌱</p>
              ) : quickActions.map(a => (
                <div key={a.id} className="flex items-center justify-between gap-3 p-2.5 bg-sky-50/60 rounded-2xl border border-sky-100">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-700 truncate">{a.icon} {a.label}</p>
                    <p className="text-[10px] text-slate-400 truncate">{a.route}</p>
                  </div>
                  <button onClick={() => { setEditingAction(a); setActionForm({ label: a.label, icon: a.icon, route: a.route, color: a.color, order: a.order, is_active: a.is_active }); }}
                    className="shrink-0 px-3 py-1.5 text-[11px] font-bold text-sky-600 bg-white hover:bg-sky-100 rounded-xl transition-colors">Edit</button>
                </div>
              ))}
            </div>
          </div>
        </Modal>
      )}

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-sky-50/80 to-indigo-50/40">
          <SectionTitle emoji="📜" title="Recent Transactions" sub="Latest income and expenses"
            right={
              <Link to="/payments"
                className="text-[11px] font-bold text-sky-600 hover:text-indigo-600 hover:underline transition-colors">
                View All →
              </Link>
            } />
        </div>
        {recentTransactions.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji="🧾" title="No transactions yet"
            hint="Payments and expenses will appear here as soon as they are recorded." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th>ID</Th>
                  <Th className="hidden sm:table-cell">Date</Th>
                  <Th>Description</Th>
                  <Th className="hidden md:table-cell">Method</Th>
                  <Th align="right">Amount</Th>
                  <Th align="right">Type</Th>
                </tr>
              </thead>
              <tbody>
                {recentTransactions.map((txn, i) => (
                  <Tr key={i} theme={THEMES.sky}>
                    <td className={`${TD} font-mono text-[10px] text-slate-400`}>{txn.id}</td>
                    <td className={`${TD} text-slate-500 hidden sm:table-cell`}>{txn.date}</td>
                    <td className={`${TD} font-semibold text-slate-700 max-w-[220px] truncate`}>{txn.desc}</td>
                    <td className={`${TD} text-slate-500 capitalize hidden md:table-cell`}>{txn.mode || '-'}</td>
                    <td className={`${TD} text-right font-mono font-bold ${txn.type === 'income' ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {txn.type === 'income' ? '+' : '-'}NPR {txn.amount.toLocaleString()}
                    </td>
                    <td className={`${TD} text-right`}>
                      <Badge tone={txn.type === 'income' ? 'emerald' : 'rose'}>{txn.type === 'income' ? 'IN' : 'OUT'}</Badge>
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-sky-50/80 to-indigo-50/40">
          <SectionTitle emoji="👥" title="Students by Class (PG — Ten)"
            right={
              <div className="flex items-center gap-2">
                <Badge tone="sky">🎒 {studentCount} total</Badge>
                <Link to="/students"
                  className="text-[11px] font-bold text-sky-600 hover:text-indigo-600 hover:underline transition-colors">
                  View All →
                </Link>
              </div>
            } />
        </div>
        {studentLoading ? (
          <LoadingState theme={THEMES.sky} label="Loading students…" />
        ) : (
          <div className="p-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {(() => {
                const classOrder = ['PG', 'Nursery', 'LKG', 'UKG', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
                const classCounts: Record<string, { total: number; male: number; female: number }> = {};
                classOrder.forEach(c => { classCounts[c] = { total: 0, male: 0, female: 0 }; });
                studentList.forEach((s: any) => {
                  const cn = s.class_room_name;
                  if (classCounts[cn]) {
                    classCounts[cn].total++;
                    if (s.gender === 'M') classCounts[cn].male++;
                    else if (s.gender === 'F') classCounts[cn].female++;
                  }
                });
                const colors = [
                  'from-sky-500 to-indigo-500', 'from-indigo-500 to-violet-500', 'from-violet-500 to-indigo-400',
                  'from-sky-400 to-cyan-400', 'from-indigo-400 to-sky-400', 'from-violet-400 to-indigo-500',
                  'from-cyan-400 to-indigo-400', 'from-sky-500 to-violet-400', 'from-indigo-500 to-cyan-400',
                  'from-violet-500 to-sky-400', 'from-cyan-500 to-sky-500', 'from-sky-300 to-indigo-400',
                  'from-indigo-300 to-violet-400', 'from-violet-300 to-sky-500',
                ];
                return classOrder.map((cls, i) => {
                  const c = classCounts[cls];
                  return (
                    <Link key={cls} to={`/students?current_class=${cls}`}
                      className="group relative rounded-2xl border border-slate-100 hover:border-sky-200 bg-white/80 hover:bg-white hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 overflow-hidden">
                      <div className="absolute -top-3 -right-2 text-4xl opacity-[0.08] group-hover:opacity-15 transition-opacity duration-200 select-none">{['🎒','📚','✏️','🎨','🧮','🔬','📖','🌍','⚗️','🎭','🎵','🏆','💡','🚀'][i]}</div>
                      <p className={`absolute top-2 left-2 w-2 h-2 rounded-full bg-gradient-to-r ${colors[i]} shadow-sm`} />
                      <div className="p-2.5 text-center relative">
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{cls}</p>
                        <p className="text-xl font-extrabold text-slate-800 mt-0.5 font-heading">{c.total}</p>
                        <div className="flex items-center justify-center gap-2 mt-0.5">
                          <span className="text-[9px] font-bold text-sky-600">♂ {c.male}</span>
                          <span className="text-[9px] font-bold text-violet-500">♀ {c.female}</span>
                        </div>
                      </div>
                    </Link>
                  );
                });
              })()}
            </div>

            <div className="mt-3.5 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th>Class</Th>
                    <Th align="right">Total</Th>
                    <Th align="right">Male</Th>
                    <Th align="right">Female</Th>
                    <Th align="right">% Share</Th>
                    <Th>Bar</Th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const classOrder = ['PG', 'Nursery', 'LKG', 'UKG', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
                    const classCounts: Record<string, { total: number; male: number; female: number }> = {};
                    classOrder.forEach(c => { classCounts[c] = { total: 0, male: 0, female: 0 }; });
                    studentList.forEach((s: any) => {
                      const cn = s.class_room_name;
                      if (classCounts[cn]) {
                        classCounts[cn].total++;
                        if (s.gender === 'M') classCounts[cn].male++;
                        else if (s.gender === 'F') classCounts[cn].female++;
                      }
                    });
                    const maxCount = Math.max(...classOrder.map(c => classCounts[c].total), 1);
                    return classOrder.map(cls => {
                      const c = classCounts[cls];
                      const pct = studentCount > 0 ? ((c.total / studentCount) * 100).toFixed(1) : '0';
                      const barW = maxCount > 0 ? (c.total / maxCount) * 100 : 0;
                      return (
                        <Tr key={cls} theme={THEMES.sky}>
                          <td className={`${TD} font-bold text-slate-700`}>{cls}</td>
                          <td className={`${TD} text-right font-extrabold text-slate-800`}>{c.total}</td>
                          <td className={`${TD} text-right font-bold text-sky-600`}>{c.male}</td>
                          <td className={`${TD} text-right font-bold text-violet-600`}>{c.female}</td>
                          <td className={`${TD} text-right font-mono text-slate-500`}>{pct}%</td>
                          <td className={TD}>
                            <div className="w-full min-w-[80px] bg-slate-100 rounded-full h-2">
                              <div className="bg-gradient-to-r from-sky-500 to-indigo-500 h-2 rounded-full transition-all duration-500" style={{ width: `${barW}%` }} />
                            </div>
                          </td>
                        </Tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Panel>

      <Panel className="p-4">
        <SectionTitle emoji="📊" title="Reports" sub="One-tap financial summaries" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mt-3">
          {[
            { to: '/reports/daily-collection-report', label: 'Fee Collection Report', icon: '💰' },
            { to: '/reports/expense-report', label: 'Expense Report', icon: '💸' },
            { to: '/reports/income-report', label: 'Income Report', icon: '📈' },
            { to: '/reports/outstanding-due', label: 'Student Due Report', icon: '⚠️' },
            { to: '/reports/salary-report', label: 'Salary Report', icon: '👨‍💼' },
            { to: '/reports/profit-loss', label: 'Financial Summary', icon: '📊' },
          ].map((r, i) => (
            <Link key={i} to={r.to}
              className="group flex flex-col items-center gap-2 p-3 rounded-2xl border border-slate-100 bg-white/70 hover:border-sky-200 hover:bg-white hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200">
              <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-lg group-hover:scale-110 group-hover:bg-gradient-to-br group-hover:from-sky-400 group-hover:to-indigo-400 transition-all duration-200">{r.icon}</span>
              <span className="text-[10px] font-bold text-slate-600 text-center leading-tight group-hover:text-sky-700 transition-colors">{r.label}</span>
            </Link>
          ))}
        </div>
      </Panel>
    </div>
  );
}
