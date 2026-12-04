import { useEffect, useState, useMemo } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { dashboardApi, schoolSetup } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import { useAuth } from '../context/AuthContext';
import type { DashboardData, QuickAction } from '../types';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, AreaChart, Area,
} from 'recharts';
import {
  THEMES, Panel, SectionTitle, Th, Tr, Badge,
  LoadingState, EmptyState, Field, Modal, GroupLabel, NoticeBar,
} from '../components/CuteUI';
import { DashSection, DashStat } from '../components/DashUI';

const COLORS = ['#38bdf8', '#34d399', '#a78bfa', '#fbbf24', '#fb7185', '#2dd4bf', '#818cf8', '#f472b6'];
const inputCls = 'w-full px-3 py-2.5 border border-sky-100 rounded-2xl text-sm bg-white/90 focus:outline-none focus:ring-2 focus:ring-sky-200 focus:border-sky-300';
const npr = (v: any) => `NPR ${Math.round(Number(v || 0)).toLocaleString()}`;
const TD = 'px-3 py-2.5';
const statValue = (node: ReactNode) => node as unknown as string;

const AnimatedNumber = ({ value, prefix = '' }: { value: number; prefix?: string }) => {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    let start = 0;
    const target = Number(value) || 0;
    const duration = 700;
    const step = (ts: number) => {
      if (!start) start = ts;
      const p = Math.min((ts - start) / duration, 1);
      setDisplay(Math.floor(p * target));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [value]);
  return <>{prefix}{display.toLocaleString()}</>;
};

function MiniBar({ value, max, color = 'from-sky-400 to-indigo-400' }: { value: number; max: number; color?: string }) {
  const w = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return <div className="w-full bg-white/70 rounded-full h-2.5 shadow-inner"><div className={`bg-gradient-to-r ${color} h-2.5 rounded-full transition-all duration-700`} style={{ width: `${w}%` }} /></div>;
}

function DashPanel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`relative overflow-hidden rounded-3xl border border-white/70 bg-white/80 backdrop-blur-sm shadow-[0_8px_30px_rgba(56,189,248,0.08)] ${className}`}>{children}</div>;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { currentYear } = useActiveAcademicYear();
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [quickActions, setQuickActions] = useState<QuickAction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showManageModal, setShowManageModal] = useState(false);
  const [editingAction, setEditingAction] = useState<QuickAction | null>(null);
  const [actionForm, setActionForm] = useState({ label: '', icon: '⭐', route: '', color: 'bg-gradient-to-r from-sky-400 to-indigo-400', order: 0, is_active: true });

  useEffect(() => {
    setLoading(true);
    Promise.allSettled([dashboardApi.get(), schoolSetup.quickActions.list()]).then(([dRes, qRes]) => {
      if (dRes.status === 'fulfilled') setDashboard(dRes.value.data);
      else setError((dRes.reason as any)?.message || 'Failed to load dashboard');
      if (qRes.status === 'fulfilled') {
        const rows = (qRes.value.data.results || qRes.value.data || []) as QuickAction[];
        setQuickActions(rows.filter(a => a.is_active));
      }
      setLoading(false);
    });
  }, [currentYear?.id]);

  const d = dashboard;
  const totalStudents = Number(d?.total_students || 0);
  const totalTeachers = Number(d?.total_teachers || 0);
  const totalEmployees = Number(d?.total_employees || 0);
  const todayCollection = Number(d?.today_collection || 0);
  const monthlyCollection = Number(d?.monthly_collection || 0);
  const dueAmount = Number(d?.due_amount || 0);
  const totalExpenses = Number(d?.total_expenses || 0);
  const netIncome = monthlyCollection - totalExpenses;
  const cashBalance = Number(d?.cash_balance || 0);
  const bankBalance = Number(d?.bank_balance || 0);
  const attendance = d?.today_attendance || { present: 0, total: 0, percentage: 0 };
  const birthdays = d?.today_birthdays || [];
  const recentPayments = d?.recent_payments || [];
  const recentExpenses = d?.recent_expenses || [];
  const expenseCategories = d?.expense_categories || [];
  const paymentModes = d?.payment_modes || [];
  const classBreakdown = d?.class_breakdown || [];
  const gender = d?.gender_counts || { male: 0, female: 0, other: 0 };
  const invCounts = d?.invoice_status_counts || {};
  const payroll = d?.payroll_summary || { paid_count: 0, paid_net: 0, this_month_count: 0, this_month_net: 0, monthly_liability: 0 };
  const topDue = d?.top_due_students || [];
  const incomeExpenseData = useMemo(() => (d?.income_expense_data || []).map((r: any) => ({ ...r, month: String(r.month).slice(0, 3) })), [d]);
  const maxExp = Math.max(1, ...expenseCategories.map((c: any) => Number(c.amount || 0)));
  const now = new Date();
  const greeting = now.getHours() < 12 ? 'Good Morning' : now.getHours() < 17 ? 'Good Afternoon' : 'Good Evening';
  const dateLabel = now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  if (loading) return <div className="max-w-6xl mx-auto"><Panel><LoadingState theme={THEMES.sky} label="Sprinkling dashboard magic…" /></Panel></div>;
  if (error || !d) return <div className="max-w-6xl mx-auto"><Panel><EmptyState theme={THEMES.sky} emoji="😢" title="Dashboard couldn't wake up" hint={error || 'No data'} actionLabel="Try Again" onAction={() => window.location.reload()} /></Panel></div>;

  const invoicePie = [
    { name: 'Paid', value: Number(invCounts.paid || 0) },
    { name: 'Partial', value: Number(invCounts.partial || 0) },
    { name: 'Unpaid', value: Number(invCounts.unpaid || 0) },
  ].filter(x => x.value > 0);

  const moneyStats = [
    { emoji: '🪙', label: "Today's Collection", value: <AnimatedNumber value={todayCollection} prefix="NPR " />, hint: 'Collected today', gradient: 'from-emerald-50 to-teal-100', ring: 'border-emerald-100' },
    { emoji: '🌈', label: 'Monthly Collection', value: <AnimatedNumber value={monthlyCollection} prefix="NPR " />, hint: 'This session month', gradient: 'from-sky-50 to-cyan-100', ring: 'border-sky-100' },
    { emoji: '🎈', label: 'Outstanding Dues', value: <AnimatedNumber value={dueAmount} prefix="NPR " />, hint: 'Needs gentle reminder', gradient: 'from-amber-50 to-orange-100', ring: 'border-amber-100' },
    { emoji: '🍰', label: 'Total Expenses', value: <AnimatedNumber value={totalExpenses} prefix="NPR " />, hint: 'Spent so far', gradient: 'from-rose-50 to-pink-100', ring: 'border-rose-100' },
    { emoji: netIncome >= 0 ? '✨' : '🌧️', label: 'Net Income', value: <AnimatedNumber value={Math.abs(netIncome)} prefix={netIncome < 0 ? '-NPR ' : 'NPR '} />, hint: netIncome >= 0 ? 'Yay, surplus!' : 'Spending more', gradient: netIncome >= 0 ? 'from-indigo-50 to-violet-100' : 'from-red-50 to-rose-100', ring: netIncome >= 0 ? 'border-indigo-100' : 'border-red-100' },
    { emoji: '🐷', label: 'Cash Balance', value: <AnimatedNumber value={cashBalance} prefix="NPR " />, hint: 'Pocket cash', gradient: 'from-teal-50 to-emerald-100', ring: 'border-teal-100' },
    { emoji: '🏦', label: 'Bank Balance', value: <AnimatedNumber value={bankBalance} prefix="NPR " />, hint: 'In bank accounts', gradient: 'from-cyan-50 to-sky-100', ring: 'border-cyan-100' },
  ];

  const schoolStats = [
    { emoji: '🧸', label: 'Active Students', value: <AnimatedNumber value={totalStudents} />, hint: `${totalTeachers} teachers`, gradient: 'from-violet-50 to-fuchsia-100', ring: 'border-violet-100' },
    { emoji: '🧑‍🏫', label: 'Teachers', value: String(totalTeachers), gradient: 'from-sky-50 to-blue-100', ring: 'border-sky-100' },
    { emoji: '👩‍💼', label: 'Employees', value: String(totalEmployees), gradient: 'from-indigo-50 to-violet-100', ring: 'border-indigo-100' },
    { emoji: '🧾', label: 'Invoices', value: String(d.total_invoices || 0), hint: `${invCounts.paid||0} paid`, gradient: 'from-fuchsia-50 to-pink-100', ring: 'border-fuchsia-100' },
    { emoji: '✅', label: 'Paid/Partial', value: String((invCounts.paid||0)+(invCounts.partial||0)), hint: `${invCounts.partial||0} partial`, gradient: 'from-emerald-50 to-green-100', ring: 'border-emerald-100' },
    { emoji: '📮', label: 'Unpaid', value: String(invCounts.unpaid||0), hint: 'Follow up needed', gradient: 'from-rose-50 to-red-100', ring: 'border-rose-100' },
    { emoji: '📅', label: 'Attendance Today', value: `${Number(attendance.percentage||0).toFixed(0)}%`, hint: `${attendance.present}/${attendance.total} present`, gradient: Number(attendance.percentage)>=75?'from-emerald-50 to-teal-100':'from-amber-50 to-yellow-100', ring: Number(attendance.percentage)>=75?'border-emerald-100':'border-amber-100' },
  ];

  return (
    <div className="fin-dash animate-fadeIn max-w-[1600px] mx-auto relative">
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[2rem]">
        <div className="absolute -top-16 -left-10 w-52 h-52 bg-sky-200/30 rounded-full blur-3xl" />
        <div className="absolute top-40 right-0 w-56 h-56 bg-pink-200/25 rounded-full blur-3xl" />
        <div className="absolute bottom-20 left-1/3 w-56 h-56 bg-violet-200/20 rounded-full blur-3xl" />
      </div>

      <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-r from-sky-500 via-indigo-500 to-pink-400 p-5 sm:p-6 text-white shadow-xl shadow-sky-200/50">
        <div className="absolute top-2 right-4 text-3xl opacity-30 animate-pulse">✨</div>
        <div className="absolute bottom-2 right-28 text-3xl opacity-20">☁️</div>
        <div className="absolute -top-10 -left-8 w-40 h-40 bg-white/15 rounded-full blur-2xl" />
        <div className="absolute -bottom-10 right-20 w-40 h-40 bg-yellow-200/20 rounded-full blur-2xl" />
        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 border border-white/20 text-xs font-bold mb-2">
              <span>🌸</span><span>{greeting}, {user?.full_name || 'Admin'}!</span><span>🌟</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold font-heading tracking-tight">Admin Dashboard</h1>
            <p className="text-white/90 text-sm mt-1.5">{dateLabel}{currentYear ? ` · Session ${currentYear.name}` : ''}</p>
            <p className="text-white/75 text-xs mt-1">Everything your school needs, all in one happy place 💙</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[['/finance/fee-collection','💰 Collect Fee','bg-white text-sky-700'],['/finance/add-expense','🍰 Add Expense','bg-white/20 border border-white/25 text-white'],['/students','🧸 Students','bg-white/20 border border-white/25 text-white'],['/reports/daily-collection-report','📊 Reports','bg-white/20 border border-white/25 text-white'],['/system/settings','⚙️ Settings','bg-white/20 border border-white/25 text-white']].map(([to,label,cls]) => (
              <Link key={String(to)} to={String(to)} className={`px-4 py-2 text-xs font-bold rounded-full hover:shadow-lg hover:-translate-y-1 active:scale-95 transition-all ${cls}`}>{label}</Link>
            ))}
          </div>
        </div>
      </div>

      <div className="relative z-10">
        <DashSection emoji="💰" title="Money Box" sub="Collections, dues and balances — all in one place" tone="emerald">
          <div className="fin-stat-grid">
            {moneyStats.map(s => <DashStat key={s.label} {...s} />)}
          </div>
        </DashSection>
      </div>

      <div className="relative z-10">
        <DashSection emoji="🧸" title="School Corner" sub="Students, invoices and today's attendance" tone="violet">
          <div className="fin-stat-grid">
            {schoolStats.map(s => <DashStat key={s.label} {...s} />)}
          </div>
        </DashSection>
      </div>

      {(birthdays.length > 0 || dueAmount > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 relative z-10">
          {birthdays.length > 0 && <NoticeBar emoji="🎂" tone="amber"><span className="font-bold">Birthday sparkle today:</span> {birthdays.map((b:any)=>b.name).join(', ')} 🎉</NoticeBar>}
          {dueAmount > 0 && <NoticeBar emoji="💌" tone="rose"><span className="font-bold">Friendly reminder:</span> {npr(dueAmount)} dues pending. <Link to="/reports/outstanding-due" className="underline font-bold ml-1">Open due report</Link></NoticeBar>}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3.5 relative z-10">
        <DashPanel className="xl:col-span-2 p-4">
          <div className="flex items-center gap-2 mb-1"><span className="text-xl">🌤️</span><div><h3 className="text-sm font-extrabold text-slate-700">Money Weather</h3><p className="text-[11px] text-slate-400">Income vs expense through the year</p></div></div>
          <div className="h-72 mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={incomeExpenseData}>
                <defs>
                  <linearGradient id="incG" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#34d399" stopOpacity={0.35}/><stop offset="95%" stopColor="#34d399" stopOpacity={0}/></linearGradient>
                  <linearGradient id="expG" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#fb7185" stopOpacity={0.25}/><stop offset="95%" stopColor="#fb7185" stopOpacity={0}/></linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e0f2fe" />
                <XAxis dataKey="month" tick={{fontSize:10}} stroke="#94a3b8" />
                <YAxis tick={{fontSize:10}} stroke="#94a3b8" tickFormatter={(v)=>`${Math.round(Number(v)/1000)}k`} />
                <Tooltip formatter={(v:any)=>npr(v)} />
                <Legend wrapperStyle={{fontSize:11}} />
                <Area type="monotone" dataKey="income" stroke="#10b981" fill="url(#incG)" strokeWidth={3} name="Income" />
                <Area type="monotone" dataKey="expense" stroke="#fb7185" fill="url(#expG)" strokeWidth={3} name="Expense" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </DashPanel>
        <DashPanel className="p-4">
          <div className="flex items-center gap-2 mb-1"><span className="text-xl">🍩</span><div><h3 className="text-sm font-extrabold text-slate-700">Invoice Donut</h3><p className="text-[11px] text-slate-400">Paid, partial, unpaid</p></div></div>
          <div className="h-52 mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={invoicePie.length?invoicePie:[{name:'No data',value:1}]} innerRadius={52} outerRadius={82} dataKey="value" paddingAngle={4}>
                  {(invoicePie.length?invoicePie:[{name:'No data',value:1}]).map((_,i)=><Cell key={i} fill={['#34d399','#fbbf24','#fb7185','#cbd5e1'][i]} />)}
                </Pie>
                <Tooltip formatter={(v:any)=>Number(v).toLocaleString()} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1.5">
            {[['Paid',invCounts.paid||0,'bg-emerald-400'],['Partial',invCounts.partial||0,'bg-amber-400'],['Unpaid',invCounts.unpaid||0,'bg-rose-400']].map(([name,val,color])=> (
              <div key={String(name)} className="flex items-center justify-between text-xs bg-slate-50/80 rounded-xl px-3 py-2"><div className="flex items-center gap-2"><span className={`w-2.5 h-2.5 rounded-full ${color}`} /><span className="text-slate-600 font-semibold">{name}</span></div><span className="font-extrabold text-slate-700">{String(val)}</span></div>
            ))}
          </div>
        </DashPanel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3.5 relative z-10">
        <DashPanel className="p-4">
          <div className="flex items-center gap-2 mb-3"><span className="text-xl">💳</span><div><h3 className="text-sm font-extrabold text-slate-700">Payment Modes</h3><p className="text-[11px] text-slate-400">How money came in</p></div></div>
          <div className="space-y-3">
            {paymentModes.length===0 ? <p className="text-xs text-slate-400">No payment data yet.</p> : paymentModes.slice(0,7).map((m:any,i:number)=> (
              <div key={m.name+i}>
                <div className="flex justify-between text-[11px] mb-1"><span className="font-bold text-slate-600">{m.name}</span><span className="font-extrabold text-slate-700">{npr(m.amount)}</span></div>
                <MiniBar value={Number(m.amount||0)} max={Number(paymentModes[0]?.amount||1)} color={['from-sky-400 to-indigo-400','from-emerald-400 to-teal-400','from-violet-400 to-fuchsia-400','from-amber-400 to-orange-400'][i%4]} />
              </div>
            ))}
          </div>
        </DashPanel>
        <DashPanel className="p-4">
          <div className="flex items-center gap-2 mb-3"><span className="text-xl">🛍️</span><div><h3 className="text-sm font-extrabold text-slate-700">Expense Baskets</h3><p className="text-[11px] text-slate-400">Where money went</p></div></div>
          <div className="space-y-3">
            {expenseCategories.length===0 ? <p className="text-xs text-slate-400">No expense data yet.</p> : expenseCategories.slice(0,7).map((c:any,i:number)=> (
              <div key={c.name+i}>
                <div className="flex justify-between text-[11px] mb-1"><span className="font-bold text-slate-600 truncate max-w-[170px]">{c.name}</span><span className="font-extrabold text-rose-500">{npr(c.amount)}</span></div>
                <MiniBar value={Number(c.amount||0)} max={maxExp} color="from-rose-400 to-orange-300" />
              </div>
            ))}
          </div>
        </DashPanel>
        <DashPanel className="p-4">
          <div className="flex items-center gap-2 mb-3"><span className="text-xl">🧑‍🏫</span><div><h3 className="text-sm font-extrabold text-slate-700">Payroll Pocket</h3><p className="text-[11px] text-slate-400">Salary & liability</p></div></div>
          <div className="space-y-2.5">
            {[['Monthly Liability', npr(payroll.monthly_liability), 'from-violet-50 to-fuchsia-50 border-violet-100 text-violet-700','🫶'],['Paid This Month', npr(payroll.this_month_net), 'from-emerald-50 to-teal-50 border-emerald-100 text-emerald-700','💚'],['Payslips This Month', String(payroll.this_month_count), 'from-sky-50 to-cyan-50 border-sky-100 text-sky-700','📄'],['Total Paid (All Time)', npr(payroll.paid_net), 'from-amber-50 to-orange-50 border-amber-100 text-amber-700','🏆']].map(([l,v,cls,em])=> (
              <div key={String(l)} className={`p-3 rounded-2xl border bg-gradient-to-r ${cls}`}><div className="flex items-center justify-between"><p className="text-[10px] font-extrabold uppercase tracking-wider opacity-70">{l}</p><span>{em}</span></div><p className="text-base font-extrabold mt-1">{v}</p></div>
            ))}
          </div>
        </DashPanel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3.5 relative z-10">
        <DashPanel className="xl:col-span-2 p-4">
          <div className="flex items-center gap-2 mb-1"><span className="text-xl">🏫</span><div><h3 className="text-sm font-extrabold text-slate-700">Classroom Family</h3><p className="text-[11px] text-slate-400">Students by class · Total {totalStudents} · Boys {gender.male} · Girls {gender.female}</p></div></div>
          <div className="h-72 mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={classBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e0f2fe" />
                <XAxis dataKey="name" tick={{fontSize:10}} stroke="#94a3b8" interval={0} angle={-20} textAnchor="end" height={55} />
                <YAxis tick={{fontSize:10}} stroke="#94a3b8" />
                <Tooltip />
                <Legend wrapperStyle={{fontSize:11}} />
                <Bar dataKey="male" stackId="a" fill="#60a5fa" name="Boys" radius={[0,0,0,0]} />
                <Bar dataKey="female" stackId="a" fill="#f472b6" name="Girls" radius={[8,8,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </DashPanel>
        <DashPanel className="p-4">
          <div className="flex items-center justify-between mb-3"><div className="flex items-center gap-2"><span className="text-xl">⚡</span><div><h3 className="text-sm font-extrabold text-slate-700">Magic Buttons</h3><p className="text-[11px] text-slate-400">Quick actions</p></div></div><button onClick={()=>setShowManageModal(true)} className="text-[11px] font-bold text-sky-600 hover:underline">⚙️ Manage</button></div>
          <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
            {(quickActions.length?quickActions:[
              {id:-1,label:'Collect Fee',icon:'💰',route:'/finance/fee-collection',color:'bg-gradient-to-r from-emerald-400 to-teal-400',is_active:true,order:0},
              {id:-2,label:'Add Expense',icon:'🍰',route:'/finance/add-expense',color:'bg-gradient-to-r from-rose-400 to-orange-400',is_active:true,order:1},
              {id:-3,label:'Students',icon:'🧸',route:'/students',color:'bg-gradient-to-r from-sky-400 to-indigo-400',is_active:true,order:2},
              {id:-4,label:'Due Report',icon:'💌',route:'/reports/outstanding-due',color:'bg-gradient-to-r from-amber-400 to-orange-400',is_active:true,order:3},
            ] as any[]).map((a:any)=> (
              <Link key={a.id} to={a.route} className={`flex items-center gap-3 p-3 rounded-2xl text-white text-xs font-extrabold shadow-md hover:shadow-xl hover:scale-[1.02] active:scale-95 transition-all ${a.color}`}>
                <span className="w-8 h-8 rounded-2xl bg-white/25 flex items-center justify-center text-base">{a.icon}</span><span className="truncate">{a.label}</span>
              </Link>
            ))}
          </div>
        </DashPanel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5 relative z-10">
        <DashPanel>
          <div className="px-4 py-3 border-b border-sky-100/70 bg-gradient-to-r from-rose-50/80 to-amber-50/60">
            <SectionTitle emoji="💌" title="Fee Friends Needing Reminder" sub="Highest pending balances" right={<Link to="/reports/outstanding-due" className="text-[11px] font-bold text-sky-600 hover:underline">View All →</Link>} />
          </div>
          <div className="overflow-x-auto">
            <table className="cute-table fin-table"><caption className="cute-caption">📋 Dashboard</caption><thead className="border-b border-sky-100/70"><tr><Th>Student</Th><Th className="hidden lg:table-cell">Class</Th><Th align="right" className="num">Due</Th><Th align="right" className="num">Status</Th></tr></thead>
              <tbody>
                {topDue.length===0 ? <tr><td colSpan={4}><EmptyState theme={THEMES.sky} emoji="🎉" title="All clear!" hint="No pending dues found." /></td></tr> : topDue.map((r:any,i:number)=> (
                  <Tr key={i} theme={THEMES.sky}>
                    <td className={`${TD} name-cell`}><div><p className="font-bold text-slate-700">{r.student}</p><p className="text-[10px] text-slate-400">{r.admission||'—'}</p></div></td>
                    <td className={`${TD} hidden lg:table-cell text-slate-500`}>{r.class||'—'}</td>
                    <td className={`${TD} num font-mono font-extrabold text-rose-500`}>{npr(r.due)}</td>
                    <td className={`${TD} num`}><Badge tone={r.status==='partial'?'amber':'rose'}>{String(r.status||'').toUpperCase()}</Badge></td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        </DashPanel>
        <DashPanel>
          <div className="px-4 py-3 border-b border-sky-100/70 bg-gradient-to-r from-sky-50/80 to-indigo-50/60">
            <SectionTitle emoji="🧾" title="Recent Happy Payments" sub="Latest fee receipts" right={<Link to="/finance/fee-receipt" className="text-[11px] font-bold text-sky-600 hover:underline">View All →</Link>} />
          </div>
          <div className="overflow-x-auto">
            <table className="cute-table fin-table"><caption className="cute-caption">📋 Dashboard</caption><thead className="border-b border-sky-100/70"><tr><Th>Receipt</Th><Th>Student</Th><Th className="hidden lg:table-cell">Date</Th><Th align="right" className="num">Amount</Th></tr></thead>
              <tbody>
                {recentPayments.length===0 ? <tr><td colSpan={4}><EmptyState theme={THEMES.sky} emoji="🧾" title="No payments yet" hint="Recent payments appear here." /></td></tr> : recentPayments.slice(0,8).map((p:any,i:number)=> (
                  <Tr key={i} theme={THEMES.sky}>
                    <td className={`${TD} font-mono text-[10px] text-slate-500 whitespace-nowrap`}>{p.payment_no||'—'}</td>
                    <td className={`${TD} name-cell font-semibold text-slate-700`}>{p.student_name||'—'}</td>
                    <td className={`${TD} hidden lg:table-cell text-slate-500`}>{String(p.date||'').slice(0,10)}</td>
                    <td className={`${TD} num font-mono font-extrabold text-emerald-600`}>{npr(p.amount)}</td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        </DashPanel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5 relative z-10">
        <DashPanel>
          <div className="px-4 py-3 border-b border-sky-100/70 bg-gradient-to-r from-rose-50/80 to-orange-50/60">
            <SectionTitle emoji="🍰" title="Recent Expenses" sub="Latest spending" right={<Link to="/finance/expense-list" className="text-[11px] font-bold text-sky-600 hover:underline">View All →</Link>} />
          </div>
          <div className="overflow-x-auto">
            <table className="cute-table fin-table"><caption className="cute-caption">📋 Dashboard</caption><thead className="border-b border-sky-100/70"><tr><Th>Title</Th><Th className="hidden lg:table-cell">Category</Th><Th className="hidden xl:table-cell">Date</Th><Th align="right" className="num">Amount</Th></tr></thead>
              <tbody>
                {recentExpenses.length===0 ? <tr><td colSpan={4}><EmptyState theme={THEMES.sky} emoji="💸" title="No expenses yet" hint="Recent expenses appear here." /></td></tr> : recentExpenses.slice(0,8).map((e:any,i:number)=> (
                  <Tr key={i} theme={THEMES.sky}>
                    <td className={`${TD} name-cell font-semibold text-slate-700`}>{e.title}</td>
                    <td className={`${TD} hidden lg:table-cell`}><Badge tone="slate">{e.category||'Other'}</Badge></td>
                    <td className={`${TD} hidden xl:table-cell text-slate-500`}>{String(e.date||'').slice(0,10)}</td>
                    <td className={`${TD} num font-mono font-extrabold text-rose-500`}>{npr(e.amount)}</td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        </DashPanel>
        <DashPanel className="p-4">
          <div className="flex items-center gap-2 mb-3"><span className="text-xl">🧭</span><div><h3 className="text-sm font-extrabold text-slate-700">Explore Everything</h3><p className="text-[11px] text-slate-400">Reports & modules</p></div></div>
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
            {[
              ['/reports/daily-collection-report','Daily Collection','💰'],['/reports/expense-report','Expense Report','💸'],['/reports/income-report','Income Report','📈'],
              ['/reports/outstanding-due','Outstanding Dues','💌'],['/reports/salary-report','Salary Report','👨‍💼'],['/reports/profit-loss','Profit/Loss','📊'],
              ['/finance/fee-invoice','Fee Invoices','🧾'],['/finance/fee-receipt','Receipts','🧾'],['/finance/discount','Discounts','🏷️'],
              ['/students','Students','🧸'],['/staff/employees','Staff','🧑‍🏫'],['/system/audit-log','Audit Log','🔍'],
            ].map(([to,label,icon])=> (
              <Link key={String(to)} to={String(to)} className="group flex items-center gap-2 p-2.5 rounded-2xl border border-sky-100 bg-white/80 hover:border-sky-200 hover:bg-sky-50 hover:-translate-y-0.5 hover:shadow-md transition-all">
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-pink-100 group-hover:scale-110 flex items-center justify-center text-sm transition-transform">{icon}</span>
                <span className="text-[11px] font-extrabold text-slate-600 group-hover:text-sky-700 leading-tight">{label}</span>
              </Link>
            ))}
          </div>
        </DashPanel>
      </div>

      {showManageModal && (
        <Modal theme={THEMES.sky} emoji="⚙️" title="Manage Quick Actions" subtitle="Add or edit dashboard shortcuts"
          onClose={() => { setShowManageModal(false); setEditingAction(null); }}
          footer={<div className="flex gap-2">
            <button onClick={async () => {
              try {
                if (editingAction) await schoolSetup.quickActions.update(editingAction.id, actionForm);
                else await schoolSetup.quickActions.create(actionForm);
                const res = await schoolSetup.quickActions.list();
                setQuickActions(((res.data.results || res.data || []) as QuickAction[]).filter(a => a.is_active));
                setActionForm({ label: '', icon: '⭐', route: '', color: 'bg-gradient-to-r from-sky-400 to-indigo-400', order: 0, is_active: true });
                setEditingAction(null);
              } catch (err) { console.error(err); }
            }} className="px-5 py-2 bg-gradient-to-r from-sky-400 to-indigo-400 text-white rounded-xl text-xs font-bold shadow-lg">{editingAction ? 'Update' : 'Add'}</button>
            {editingAction && <button onClick={async () => {
              await schoolSetup.quickActions.delete(editingAction.id);
              const res = await schoolSetup.quickActions.list();
              setQuickActions(((res.data.results || res.data || []) as QuickAction[]).filter(a => a.is_active));
              setEditingAction(null);
            }} className="px-5 py-2 bg-gradient-to-r from-rose-400 to-rose-500 text-white rounded-xl text-xs font-bold shadow-lg">Delete</button>}
          </div>}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Label"><input className={inputCls} value={actionForm.label} onChange={e=>setActionForm({...actionForm,label:e.target.value})} /></Field>
            <Field label="Icon"><input className={inputCls} value={actionForm.icon} onChange={e=>setActionForm({...actionForm,icon:e.target.value})} /></Field>
            <Field label="Route"><input className={inputCls} value={actionForm.route} onChange={e=>setActionForm({...actionForm,route:e.target.value})} /></Field>
            <Field label="Color"><input className={inputCls} value={actionForm.color} onChange={e=>setActionForm({...actionForm,color:e.target.value})} /></Field>
            <Field label="Order"><input type="number" className={inputCls} value={actionForm.order} onChange={e=>setActionForm({...actionForm,order:parseInt(e.target.value)||0})} /></Field>
          </div>
          <div className="mt-5 pt-4 border-t border-slate-100">
            <GroupLabel emoji="🗂️">Existing Actions</GroupLabel>
            <div className="space-y-2 mt-2.5">{quickActions.map(a => (
              <div key={a.id} className="flex items-center justify-between gap-3 p-2.5 bg-sky-50/60 rounded-2xl border border-sky-100">
                <div className="min-w-0"><p className="text-xs font-bold text-slate-700 truncate">{a.icon} {a.label}</p><p className="text-[10px] text-slate-400 truncate">{a.route}</p></div>
                <button onClick={()=>{setEditingAction(a); setActionForm({label:a.label,icon:a.icon,route:a.route,color:a.color,order:a.order,is_active:a.is_active});}} className="px-3 py-1.5 text-[11px] font-bold text-sky-600 bg-white hover:bg-sky-100 rounded-xl">Edit</button>
              </div>
            ))}</div>
          </div>
        </Modal>
      )}
    </div>
  );
}
