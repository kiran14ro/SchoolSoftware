import { createRoot } from 'react-dom/client';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, AreaChart, Area,
} from 'recharts';
import './index.css';
import { THEMES, type Theme, SectionTitle } from './components/CuteUI';
import {
  ChartPanel, RankedBars, categoryInterval, headcountTip, countTip, requestTip, barFill,
} from './components/ChartFrame';

const theme: Theme = THEMES.sky;
const COLORS = ['#075985', '#0284C7', '#14B8A6', '#10b981', '#8b5cf6', '#ec4899', '#ef4444', '#f59e0b'];

const nc = (a: [string, number][]) => a.map(([name, count]) => ({ name, count }));
const dept = nc([['Administration', 14], ['Academic', 62], ['Accounts', 6], ['Support', 9], ['Library', 4], ['Transport', 7], ['Examination', 5], ['Sports', 3]]);
const gender = nc([['Male', 52], ['Female', 58]]);
const empl = nc([['Full Time', 84], ['Part Time', 9], ['Contract', 12], ['Guest', 5]]);
const attendance = nc([['Present', 88], ['Absent', 6], ['Late', 11], ['On Leave', 4], ['Holiday', 1]]);
const leave = nc([['Pending', 9], ['Approved', 21], ['Rejected', 3], ['Cancelled', 2]]);
const monthly = ['Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul']
  .map(m => ({ month: m, joined: (m.charCodeAt(0) % 5) + 1, left: (m.charCodeAt(1) % 3) + 1 }));

const NO_ANIM = { isAnimationActive: false } as const;

function Harness() {
  return (
    <div className="max-w-7xl mx-auto p-6 space-y-3">
      <SectionTitle emoji="📊" title="Staff Distribution" sub="responsive probe" />
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        <ChartPanel theme={theme} emoji="🏢" title="Staff by Department" sub="Active staff grouped by department" empty={false}>
          {s => (
            <BarChart data={dept} margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="name" interval={categoryInterval}
                tick={{ fontSize: s.fontSize }} stroke="#94a3b8" />
              <YAxis width={s.yAxisWidth} tick={{ fontSize: s.fontSize }} stroke="#94a3b8" allowDecimals={false} />
              <Tooltip formatter={headcountTip} cursor={{ fill: '#f1f5f9' }} />
              <Bar {...NO_ANIM} dataKey="count" name="Staff" fill="#0ea5e9" radius={[6, 6, 0, 0]} maxBarSize={s.barMaxSize} />
            </BarChart>
          )}
        </ChartPanel>

        <ChartPanel theme={theme} emoji="⚧" title="Gender Split" sub="Active staff by gender" empty={false}>
          {s => (
            <PieChart>
              <Pie {...NO_ANIM} data={gender} cx="50%" cy="46%" outerRadius={s.pieOuterRadius} dataKey="count" nameKey="name"
                  label={s.narrow ? undefined : s.pieLabel} labelLine={false}>
                  {gender.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={headcountTip} {...s.tooltip} />
                <Legend wrapperStyle={s.legend} />
              </PieChart>
          )}
        </ChartPanel>

        <ChartPanel theme={theme} emoji="📑" title="By Employment Type" sub="Active staff grouped by employment type" empty={false}>
          {s => (
            <ResponsiveContainer width="100%" height={s.height}>
              <RankedBars s={s} data={empl} from="#14b8a6" to="#0ea5e9" />
            </ResponsiveContainer>
          )}
        </ChartPanel>

        <ChartPanel theme={theme} emoji="✅" title="Attendance Summary" sub="Today's status distribution" empty={false}>
          {s => (
            <BarChart data={attendance} margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="name" interval={categoryInterval}
                tick={{ fontSize: s.fontSize }} stroke="#94a3b8" />
              <YAxis width={s.yAxisWidth} tick={{ fontSize: s.fontSize }} stroke="#94a3b8" allowDecimals={false} />
              <Tooltip formatter={headcountTip} cursor={{ fill: '#f1f5f9' }} />
              <Bar {...NO_ANIM} dataKey="count" name="Staff" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={s.barMaxSize} />
            </BarChart>
          )}
        </ChartPanel>

        <ChartPanel theme={theme} emoji="📈" title="Joining vs Leaving" sub="Rolling 12-month staff movement" empty={false}>
          {s => (
            <AreaChart data={monthly} margin={{ top: 4, right: 8, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="month" interval={categoryInterval} tick={{ fontSize: s.fontSize }} stroke="#94a3b8" />
              <YAxis width={s.yAxisWidth} tick={{ fontSize: s.fontSize }} stroke="#94a3b8" allowDecimals={false} />
              <Tooltip formatter={countTip} />
              <Legend wrapperStyle={{ fontSize: s.fontSize }} />
              <Area {...NO_ANIM} type="monotone" dataKey="joined" name="Joined" stroke="#10b981" strokeWidth={2.5} fill="#10b981" fillOpacity={0.25} dot={{ r: s.narrow ? 0 : 2.5 }} />
              <Area {...NO_ANIM} type="monotone" dataKey="left" name="Left" stroke="#ef4444" strokeWidth={2.5} fill="#ef4444" fillOpacity={0.18} dot={{ r: s.narrow ? 0 : 2.5 }} />
            </AreaChart>
          )}
        </ChartPanel>

        <ChartPanel theme={theme} emoji="🌴" title="Leave Pipeline" sub="All leave requests by status" empty={false}>
          {s => (
            <PieChart>
              <Pie {...NO_ANIM} data={leave} cx="50%" cy="46%" outerRadius={s.pieOuterRadius} dataKey="count" nameKey="name"
                  label={s.narrow ? undefined : s.pieLabel} labelLine={false}>
                  {leave.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={requestTip} {...s.tooltip} />
                <Legend wrapperStyle={s.legend} />
              </PieChart>
          )}
        </ChartPanel>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Harness />);
