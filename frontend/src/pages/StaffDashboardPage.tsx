import { useEffect, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, AreaChart, Area,
} from 'recharts';
import { hrApi } from '../api';
import type { StaffDashboard } from '../types';
import {
  THEMES, type Theme, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  Badge, NoticeBar, LoadingState, EmptyState,
} from '../components/CuteUI';
import {
  ChartPanel, RankedBars, categoryInterval, headcountTip, countTip, requestTip, barFill,
} from '../components/ChartFrame';

const theme: Theme = THEMES.sky;

const COLORS = ['#075985', '#0284C7', '#14B8A6', '#10b981', '#8b5cf6', '#ec4899', '#ef4444', '#f59e0b', '#6366f1', '#14b8a6'];
/** Semantically ordered: present is green, then amber for late, then red. */
const ATT_COLORS = ['#10b981', '#f59e0b', '#ef4444', '#6366f1'];
const TD = 'px-3 py-2.5';

interface NameCount { name: string; count: number }

interface ExpiryRow {
  id: number;
  employee: string;
  employee_code?: string;
  document_type?: string;
  license_no?: string;
  end_date?: string;
  expiry_date?: string;
  days_left?: number;
}

interface PersonRow {
  id: number;
  name: string;
  employee_code?: string;
  photo?: string | null;
  designation?: string;
  date?: string;
  years?: number;
}

/** Colours a countdown: critical <=7d, warning <=15d, else calm. */
const daysTone = (d?: number): 'slate' | 'rose' | 'amber' | 'sky' => {
  if (d === undefined || d === null) return 'slate';
  if (d <= 7) return 'rose';
  if (d <= 15) return 'amber';
  return 'sky';
};

const daysLabel = (d?: number) => {
  if (d === undefined || d === null) return '—';
  if (d < 0) return `${Math.abs(d)}d overdue`;
  if (d === 0) return 'Today';
  return `${d}d left`;
};

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const nameCount = (v: unknown): NameCount[] =>
  arr<NameCount>(v).filter(r => r && r.name).map(r => ({ name: r.name, count: Number(r.count || 0) }));

/** `StatCard` takes a primitive, so money is pre-formatted. */
const rs = (v: unknown) => `Rs. ${Number(v || 0).toLocaleString()}`;

const ExpiryPanel = ({ title, sub, rows, dateKey, emptyEmoji, emptyTitle, emptyHint }: {
  title: string; sub: string; rows: ExpiryRow[]; dateKey: 'expiry_date' | 'end_date';
  emptyEmoji: string; emptyTitle: string; emptyHint: string;
}) => (
  <Panel>
    <div className="px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-sky-50/80 to-indigo-50/40">
      <SectionTitle emoji="⏳" title={title} sub={sub}
        right={<Badge tone={rows.length === 0 ? 'emerald' : 'rose'}>{rows.length} alert{rows.length === 1 ? '' : 's'}</Badge>} />
    </div>
    {rows.length === 0 ? (
      <EmptyState theme={theme} emoji={emptyEmoji} title={emptyTitle} hint={emptyHint} />
    ) : (
      <div className="overflow-x-auto">
        <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Staff Dashboard</caption>
          <thead className="border-b border-slate-100 bg-slate-50/60">
            <tr>
              <Th dense>Staff</Th>
              <Th dense className="hidden sm:table-cell">Detail</Th>
              <Th dense>Date</Th>
              <Th dense align="right">Status</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <Tr key={`${r.id}-${i}`} theme={theme}>
                <td className={TD}>
                  <p className="font-bold text-slate-700 truncate max-w-[190px]">{r.employee || '—'}</p>
                  {r.employee_code && <p className="text-[10px] font-mono text-slate-400">{r.employee_code}</p>}
                </td>
                <td className={`${TD} text-slate-500 hidden sm:table-cell truncate max-w-[170px]`}>
                  {r.document_type || r.license_no || '—'}
                </td>
                <td className={`${TD} font-mono text-slate-500`}>{r[dateKey] || '—'}</td>
                <td className={`${TD} text-right`}>
                  {r.days_left === undefined
                    ? <Badge tone="rose">❌ Expired</Badge>
                    : <Badge tone={daysTone(r.days_left)}>{daysLabel(r.days_left)}</Badge>}
                </td>
              </Tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </Panel>
);

const PersonPanel = ({ title, sub, rows, emoji, mode }: {
  title: string; sub: string; rows: PersonRow[]; emoji: string; mode: 'birthday' | 'anniversary';
}) => (
  <Panel>
    <div className="px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-rose-50/70 to-amber-50/50">
      <SectionTitle emoji={emoji} title={title} sub={sub}
        right={<Badge tone={rows.length === 0 ? 'slate' : 'rose'}>{rows.length}</Badge>} />
    </div>
    {rows.length === 0 ? (
      <EmptyState theme={theme} emoji={emoji} title="None today"
        hint={mode === 'birthday' ? 'No birthdays in this window — enjoy the quiet day.' : 'No work anniversaries today.'} />
    ) : (
      <div className="p-3 grid gap-2">
        {rows.map((p, i) => (
          <div key={`${p.id}-${i}`}
            className="flex items-center gap-2 p-2.5 rounded-2xl bg-white/80 border border-slate-100 hover:border-rose-200 hover:shadow-md transition-all">
            <div className="w-7 h-7 rounded-xl overflow-hidden bg-gradient-to-br from-rose-100 to-amber-100 flex items-center justify-center text-sm shrink-0 ring-2 ring-white shadow-sm">
              {p.photo
                ? <img src={p.photo} alt={p.name} className="w-full h-full object-cover" />
                : <span>{(p.name || '?').charAt(0).toUpperCase()}</span>}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-700 truncate">{p.name || '—'}</p>
              <p className="text-[10px] text-slate-400 truncate">
                {p.designation || p.employee_code || 'Staff'}
              </p>
            </div>
            <div className="text-right shrink-0">
              {mode === 'birthday'
                ? <span className="text-[10px] font-extrabold text-rose-500">🎂 {p.date || '—'}</span>
                : <span className="text-[10px] font-extrabold text-amber-600">🏅 {p.years ?? 0} yrs</span>}
            </div>
          </div>
        ))}
      </div>
    )}
  </Panel>
);

export default function StaffDashboardPage() {
  const [data, setData] = useState<StaffDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    hrApi.dashboard()
      .then(r => setData(r.data))
      .catch((e: any) => setError(e?.response?.data?.detail || e?.message || 'Failed to load the staff dashboard'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto">
        <Panel><LoadingState theme={theme} label="Loading staff dashboard…" /></Panel>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-3xl mx-auto">
        <Panel>
          <EmptyState theme={theme} emoji="😢" title="Failed to load dashboard"
            hint={error || 'No data available'} actionLabel="Retry" onAction={load} />
        </Panel>
      </div>
    );
  }

  const d = data as StaffDashboard & Record<string, any>;
  const n = (v: unknown) => Number(v || 0);

  const dept = nameCount(d.by_department);
  const gender = nameCount(d.by_gender);
  const empl = nameCount(d.by_employment_type);
  const attendance = nameCount(d.attendance_summary);
  const leave = nameCount(d.leave_summary);
  const designation = nameCount(d.by_designation);
  const monthly = arr<{ month: string; joined: number; left: number }>(d.monthly_joining_leaving)
    .map(m => ({ month: m.month, joined: Number(m.joined || 0), left: Number(m.left || 0) }));

  const split = [
    { name: 'Teaching', count: n(d.teaching_staff) },
    { name: 'Non-Teaching', count: n(d.non_teaching_staff) },
  ].filter(s => s.count > 0);

  const birthdaysToday = arr<PersonRow>(d.birthdays_today);
  const birthdaysWeek = arr<PersonRow>(d.birthdays_week);
  const anniversaries = arr<PersonRow>(d.anniversaries);
  const expiringDocs = arr<ExpiryRow>(d.expiring_documents);
  const expiredDocs = arr<ExpiryRow>(d.expired_documents);
  const expiringContracts = arr<ExpiryRow>(d.expiring_contracts);
  const expiringLicenses = arr<ExpiryRow>(d.expiring_licenses);

  const status = [
    { name: 'Active', count: n(d.active_staff) },
    { name: 'Inactive', count: n(d.inactive_staff) },
  ].filter(s => s.count > 0);

  const attendanceToday = [
    { name: 'Present', count: n(d.present_today) },
    { name: 'Absent', count: n(d.absent_today) },
    { name: 'Late', count: n(d.late_today) },
    { name: 'On Leave', count: n(d.on_leave_today) },
  ].filter(s => s.count > 0);

  const movementThisMonth = [
    { name: 'Joined', count: n(d.joining_this_month) },
    { name: 'Left', count: n(d.leaving_this_month) },
  ].filter(s => s.count > 0);

  /** Only the categories that actually need chasing, so a clear school shows
   *  the empty state rather than a wall of zeroes. */
  const compliance = [
    { name: 'Expired Documents', count: expiredDocs.length },
    { name: 'Expiring Documents', count: expiringDocs.length },
    { name: 'Expiring Contracts', count: expiringContracts.length },
    { name: 'Expiring Licences', count: expiringLicenses.length },
  ].filter(c => c.count > 0);

  const celebrationRows = [
    { name: 'Birthdays Today', count: birthdaysToday.length },
    { name: 'Birthdays Week', count: birthdaysWeek.length },
    { name: 'Anniversaries', count: anniversaries.length },
  ].filter(c => c.count > 0);

  // The endpoint returns {} instead of salary numbers when the user lacks the
  // sensitive-data permission. Show a notice - never a zeroed payrun.
  const salary = (d.salary_summary || {}) as Record<string, number>;
  const salaryRestricted = !salary || Object.keys(salary).length === 0;

  return (
    <div className="animate-fadeIn space-y-2.5 max-w-7xl mx-auto">
      <PageHeader dense theme={theme} emoji="🧑‍🏫" title="Staff Dashboard"
        subtitle="Headcount, attendance & compliance — every number computed by the server 🎯"
        badge={{ emoji: '👥', value: n(d.total_staff), label: 'Total Staff' }} />

      {/* ==================== HEADCOUNT ==================== */}
      <div className="space-y-2">
        <SectionTitle emoji="👥" title="Headcount" sub="Live staffing snapshot across the institution" />
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-7 gap-2">
          <StatCard dense theme={theme} emoji="🧑‍🏫" label="Total Staff" value={n(d.total_staff)} tint="bg-sky-400" />
          <StatCard dense theme={theme} emoji="💚" label="Active" value={n(d.active_staff)} tint="bg-emerald-400" />
          <StatCard dense theme={theme} emoji="⭕" label="Inactive" value={n(d.inactive_staff)} tint="bg-amber-400" />
          <StatCard dense theme={theme} emoji="📚" label="Teaching" value={n(d.teaching_staff)} tint="bg-indigo-400" />
          <StatCard dense theme={theme} emoji="🧰" label="Non-Teaching" value={n(d.non_teaching_staff)} tint="bg-violet-400" />
          <StatCard dense theme={theme} emoji="👨" label="Male" value={n(d.male_staff)} tint="bg-cyan-400" />
          <StatCard dense theme={theme} emoji="👩" label="Female" value={n(d.female_staff)} tint="bg-rose-400" />
        </div>
      </div>

      {/* ==================== ATTENDANCE ==================== */}
      <div className="space-y-2">
        <SectionTitle emoji="🗓️" title="Attendance Today" sub="Staff attendance recorded for the current day" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <StatCard dense theme={theme} emoji="✅" label="Present" value={n(d.present_today)} tint="bg-emerald-400" />
          <StatCard dense theme={theme} emoji="❌" label="Absent" value={n(d.absent_today)} tint="bg-rose-400" />
          <StatCard dense theme={theme} emoji="⏰" label="Late" value={n(d.late_today)} tint="bg-amber-400" />
          <StatCard dense theme={theme} emoji="🌴" label="On Leave" value={n(d.on_leave_today)} tint="bg-indigo-400" />
        </div>
      </div>

      {/* ==================== MOVEMENT ==================== */}
      <div className="space-y-2">
        <SectionTitle emoji="🔄" title="Staff Movement" sub="Joins and exits recorded this month" />
        <div className="grid grid-cols-2 gap-2">
          <StatCard dense theme={theme} emoji="➕" label="Joined This Month" value={n(d.joining_this_month)} tint="bg-emerald-400" />
          <StatCard dense theme={theme} emoji="➖" label="Left This Month" value={n(d.leaving_this_month)} tint="bg-rose-400" />
        </div>
      </div>

      {/* ==================== CHARTS ==================== */}
      <div className="space-y-2">
        <SectionTitle emoji="📊" title="Staff Distribution" sub="Aggregated by the server, never counted in the browser" />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          <ChartPanel theme={theme} emoji="🏢" title="Staff by Department" sub="Active staff grouped by department"
            empty={dept.length === 0}
            emptyEmoji="🏢" emptyTitle="No departments yet" emptyHint="Assign staff to a department to see the breakdown.">
            {s => (
              <BarChart data={dept} margin={s.margin} barGap={s.barGap}>
                <CartesianGrid {...s.grid} vertical={false} />
                <XAxis dataKey="name" interval={categoryInterval} axisLine={false} tickLine={false}
                  tick={s.axis.tick} stroke={s.axis.stroke} />
                <YAxis width={s.yAxisWidth} axisLine={false} tickLine={false}
                  tick={s.axis.tick} stroke={s.axis.stroke} allowDecimals={false} />
                <Tooltip formatter={headcountTip} {...s.tooltip} />
                <Bar dataKey="count" name="Staff" fill="url(#deptGrad)"
                  radius={[s.barRadius, s.barRadius, 0, 0]} maxBarSize={s.barMaxSize} />
                <defs>{barFill('deptGrad', '#38bdf8', '#4f46e5')}</defs>
              </BarChart>
            )}
          </ChartPanel>

          <ChartPanel theme={theme} emoji="📑" title="By Employment Type" sub="Active staff grouped by employment type"
            empty={empl.length === 0}
            emptyEmoji="📑" emptyTitle="No employment types" emptyHint="No employment types recorded yet.">
            {s => (
              <ResponsiveContainer width="100%" height={s.height}>
                <RankedBars s={s} data={empl} from="#14b8a6" to="#0ea5e9" />
              </ResponsiveContainer>
            )}
          </ChartPanel>

          <ChartPanel theme={theme} emoji="⚧" title="Gender Split" sub="Active staff by gender"
            empty={gender.length === 0}
            emptyEmoji="⚧" emptyTitle="No gender data yet" emptyHint="Gender has not been recorded for any staff.">
            {s => (
              <PieChart margin={s.margin}>
                <Pie data={gender} cx="50%" cy="46%" outerRadius={s.pieOuterRadius} dataKey="count" nameKey="name"
                  label={s.narrow ? undefined : s.pieLabel} labelLine={false}>
                  {gender.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={headcountTip} {...s.tooltip} />
                <Legend wrapperStyle={s.legend} />
              </PieChart>
            )}
          </ChartPanel>

          <ChartPanel theme={theme} emoji="🎓" title="Teaching vs Non-Teaching" sub="Active staff by staff category"
            empty={split.length === 0}
            emptyEmoji="🎓" emptyTitle="No staff categories" emptyHint="No staff type categories configured yet.">
            {s => (
              <PieChart margin={s.margin}>
                <Pie data={split} cx="50%" cy="46%" innerRadius={s.pieInnerRadius} outerRadius={s.pieOuterRadius}
                  dataKey="count" nameKey="name" label={s.narrow ? undefined : s.pieLabel} labelLine={false}>
                  <Cell fill="#0ea5e9" />
                  <Cell fill="#8b5cf6" />
                </Pie>
                <Tooltip formatter={headcountTip} {...s.tooltip} />
                <Legend wrapperStyle={s.legend} />
              </PieChart>
            )}
          </ChartPanel>

          <ChartPanel theme={theme} emoji="💚" title="Active vs Inactive" sub="Employment status of all staff"
            empty={status.length === 0}
            emptyEmoji="💚" emptyTitle="No staff on record" emptyHint="Add staff to see the active split.">
            {s => (
              <PieChart margin={s.margin}>
                <Pie data={status} cx="50%" cy="46%" innerRadius={s.pieInnerRadius} outerRadius={s.pieOuterRadius}
                  dataKey="count" nameKey="name" label={s.narrow ? undefined : s.pieLabel} labelLine={false}>
                  <Cell fill="#10b981" />
                  <Cell fill="#f59e0b" />
                </Pie>
                <Tooltip formatter={headcountTip} {...s.tooltip} />
                <Legend wrapperStyle={s.legend} />
              </PieChart>
            )}
          </ChartPanel>

          <ChartPanel theme={theme} emoji="🗓️" title="Attendance Breakdown" sub="Present, absent, late and on leave today"
            empty={attendanceToday.length === 0}
            emptyEmoji="🗓️" emptyTitle="No attendance yet" emptyHint="No staff attendance recorded today.">
            {s => (
              <PieChart margin={s.margin}>
                <Pie data={attendanceToday} cx="50%" cy="46%" innerRadius={s.pieInnerRadius} outerRadius={s.pieOuterRadius}
                  dataKey="count" nameKey="name" label={s.narrow ? undefined : s.pieLabel} labelLine={false}>
                  {attendanceToday.map((_, i) => <Cell key={i} fill={ATT_COLORS[i % ATT_COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={headcountTip} {...s.tooltip} />
                <Legend wrapperStyle={s.legend} />
              </PieChart>
            )}
          </ChartPanel>

          <ChartPanel theme={theme} emoji="🌴" title="Leave Pipeline" sub="All leave requests by status"
            empty={leave.length === 0}
            emptyEmoji="🌴" emptyTitle="No leave requests" emptyHint="No leave requests on record.">
            {s => (
              <PieChart margin={s.margin}>
                <Pie data={leave} cx="50%" cy="46%" outerRadius={s.pieOuterRadius} dataKey="count" nameKey="name"
                  label={s.narrow ? undefined : s.pieLabel} labelLine={false}>
                  {leave.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={requestTip} {...s.tooltip} />
                <Legend wrapperStyle={s.legend} />
              </PieChart>
            )}
          </ChartPanel>

          <ChartPanel theme={theme} emoji="🏅" title="By Designation" sub="Top designations (server aggregate)"
            empty={designation.length === 0}
            emptyEmoji="🏅" emptyTitle="No designations yet" emptyHint="No designations have been assigned to staff.">
            {s => (
              <ResponsiveContainer width="100%" height={s.height}>
                <RankedBars s={s} data={designation} from="#8b5cf6" to="#6366f1" />
              </ResponsiveContainer>
            )}
          </ChartPanel>

          <ChartPanel theme={theme} emoji="✅" title="Attendance Summary" sub="Today's status distribution"
            empty={attendance.length === 0}
            emptyEmoji="✅" emptyTitle="No attendance yet" emptyHint="No staff attendance recorded today.">
            {s => (
              <BarChart data={attendance} margin={s.margin} barGap={s.barGap}>
                <CartesianGrid {...s.grid} vertical={false} />
                <XAxis dataKey="name" interval={categoryInterval} axisLine={false} tickLine={false}
                  tick={s.axis.tick} stroke={s.axis.stroke} />
                <YAxis width={s.yAxisWidth} axisLine={false} tickLine={false}
                  tick={s.axis.tick} stroke={s.axis.stroke} allowDecimals={false} />
                <Tooltip formatter={headcountTip} {...s.tooltip} />
                <Bar dataKey="count" name="Staff" fill="url(#attGrad)"
                  radius={[s.barRadius, s.barRadius, 0, 0]} maxBarSize={s.barMaxSize} />
                <defs>{barFill('attGrad', '#34d399', '#0d9488')}</defs>
              </BarChart>
            )}
          </ChartPanel>

          <ChartPanel theme={theme} emoji="📈" title="Joining vs Leaving" sub="Rolling 12-month staff movement"
            empty={monthly.length === 0}
            emptyEmoji="📈" emptyTitle="No movement recorded" emptyHint="No movement recorded in the last 12 months.">
            {s => (
              <AreaChart data={monthly} margin={s.margin}>
                <CartesianGrid {...s.grid} vertical={false} />
                <XAxis dataKey="month" interval={categoryInterval} axisLine={false} tickLine={false}
                  tick={s.axis.tick} stroke={s.axis.stroke} />
                <YAxis width={s.yAxisWidth} axisLine={false} tickLine={false}
                  tick={s.axis.tick} stroke={s.axis.stroke} allowDecimals={false} />
                <Tooltip formatter={countTip} {...s.tooltip} />
                <Legend wrapperStyle={s.legend} />
                <Area type="monotone" dataKey="joined" name="Joined" stroke="#10b981" strokeWidth={2.5} fill="#10b981" fillOpacity={0.25} dot={{ r: s.narrow ? 0 : 2.5 }} />
                <Area type="monotone" dataKey="left" name="Left" stroke="#ef4444" strokeWidth={2.5} fill="#ef4444" fillOpacity={0.18} dot={{ r: s.narrow ? 0 : 2.5 }} />
              </AreaChart>
            )}
          </ChartPanel>

          <ChartPanel theme={theme} emoji="🔄" title="Movement This Month" sub="Joins and exits in the current month"
            empty={movementThisMonth.length === 0}
            emptyEmoji="🔄" emptyTitle="No movement yet" emptyHint="No one has joined or left this month.">
            {s => (
              <ResponsiveContainer width="100%" height={s.height}>
                <RankedBars s={s} data={movementThisMonth} from="#22d3ee" to="#6366f1" />
              </ResponsiveContainer>
            )}
          </ChartPanel>

          <ChartPanel theme={theme} emoji="⏳" title="Compliance Alerts" sub="Open expiry and renewal items"
            empty={compliance.length === 0}
            emptyEmoji="🛡️" emptyTitle="All clear" emptyHint="No document, contract or licence needs attention.">
            {s => (
              <ResponsiveContainer width="100%" height={s.height}>
                <RankedBars s={s} data={compliance} from="#fbbf24" to="#ef4444"
                  tip={(v: any) => [`${Number(v)} alert(s)`, 'Compliance']} />
              </ResponsiveContainer>
            )}
          </ChartPanel>

          <ChartPanel theme={theme} emoji="🎉" title="Celebrations Overview" sub="Birthdays and anniversaries on hand"
            empty={celebrationRows.length === 0}
            emptyEmoji="🎉" emptyTitle="Nothing to celebrate" emptyHint="No birthdays or work anniversaries in the next 7 days.">
            {s => (
              <ResponsiveContainer width="100%" height={s.height}>
                <RankedBars s={s} data={celebrationRows} from="#f472b6" to="#f59e0b"
                  tip={(v: any) => [`${Number(v)} person(s)`, 'Celebrations']} />
              </ResponsiveContainer>
            )}
          </ChartPanel>
        </div>
      </div>

      {/* ==================== SALARY ==================== */}
      <div className="space-y-2">
        <SectionTitle emoji="💰" title="Payroll Snapshot" sub="Year-to-date figures from the payroll module" />
        {salaryRestricted ? (
          <NoticeBar tone="amber" emoji="🔒">
            Salary data is restricted — your role is not permitted to view payroll totals. Ask an administrator if you need access.
          </NoticeBar>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            <StatCard dense theme={theme} emoji="🧮" label="On Salary Structure" tint="bg-sky-400"
              value={n(salary.employees_on_structure)} />
            <StatCard dense theme={theme} emoji="💵" label="Net Payroll (YTD)" tint="bg-emerald-400"
              value={rs(salary.total_payroll)} />
            <StatCard dense theme={theme} emoji="🧾" label="Payslips (YTD)" tint="bg-indigo-400"
              value={n(salary.payslips_ytd)} />
            <StatCard dense theme={theme} emoji="🏦" label="Advance Taken" tint="bg-amber-400"
              value={rs(salary.advance_taken)} />
          </div>
        )}
      </div>

      {/* ==================== CELEBRATIONS ==================== */}
      <div className="space-y-2">
        <SectionTitle emoji="🎉" title="Celebrations" sub="Birthdays and work anniversaries to acknowledge today" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          <PersonPanel title="Birthdays Today" sub="Say it before the day ends 🎂" emoji="🎂" mode="birthday" rows={birthdaysToday} />
          <PersonPanel title="Birthdays This Week" sub="Next 7 days of celebrations" emoji="📅" mode="birthday" rows={birthdaysWeek} />
          <PersonPanel title="Work Anniversaries" sub="Years of service completed today" emoji="🏅" mode="anniversary" rows={anniversaries} />
        </div>
      </div>

      {/* ==================== EXPIRY ALERTS ==================== */}
      <div className="space-y-2">
        <SectionTitle emoji="⏳" title="Compliance &amp; Expiry Alerts"
          sub="Renew documents, contracts and licences before they lapse" />
        {expiredDocs.length > 0 && (
          <NoticeBar tone="rose" emoji="🚨">
            {expiredDocs.length} staff document{expiredDocs.length === 1 ? ' has' : 's have'} already expired — renewal is overdue.
          </NoticeBar>
        )}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
          <ExpiryPanel title="Expiring Documents" sub="Identity, citizenship and other staff papers"
            rows={expiredDocs} dateKey="expiry_date"
            emptyEmoji="🛡️" emptyTitle="No expired documents" emptyHint="Every staff document on file is still valid." />
          <ExpiryPanel title="Expiring Documents (Upcoming)" sub="Expiring inside the configured alert window"
            rows={expiringDocs} dateKey="expiry_date"
            emptyEmoji="📄" emptyTitle="Nothing expiring soon" emptyHint="No staff document expires in the alert window." />
          <ExpiryPanel title="Expiring Contracts" sub="Employment contracts reaching their end date"
            rows={expiringContracts} dateKey="end_date"
            emptyEmoji="📜" emptyTitle="No contracts expiring" emptyHint="All contracts are comfortably in date." />
          <ExpiryPanel title="Expiring Licences" sub="Teaching licences with a renewal deadline"
            rows={expiringLicenses} dateKey="expiry_date"
            emptyEmoji="🎫" emptyTitle="No licences expiring" emptyHint="No teaching licence needs renewal right now." />
        </div>
      </div>
    </div>
  );
}
