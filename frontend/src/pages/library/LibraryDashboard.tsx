import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { libraryApi } from '../../api';
import type { LibraryIssue } from '../../types';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import {
  THEMES, type Theme, PageHeader, StatCard, Panel, SectionTitle, Badge, LoadingState, EmptyState,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;

interface DashboardData {
  total_book_titles: number;
  total_physical_copies: number;
  available_books: number;
  issued_books: number;
  overdue_books: number;
  total_members: number;
  today_issues: number;
  pending_fines: number;
  monthly_trend: { month: string; issues: number; returns: number }[];
  category_distribution: { name: string; value: number }[];
  member_type_distribution: { name: string; value: number }[];
  recent_activity: {
    id: number;
    type: 'issue' | 'return';
    member_name: string;
    book_title: string;
    date: string;
    status: string;
  }[];
}

const PIE_COLORS = ['#0284C7', '#14B8A6', '#075985', '#0ea5e9', '#06b6d4', '#0891b2'];

export default function LibraryDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    libraryApi.dashboard()
      .then(res => {
        const d = res.data as any;
        setData({
          total_book_titles: d?.catalogue?.total_books || 0,
          total_physical_copies: d?.catalogue?.total_copies || 0,
          available_books: d?.catalogue?.available_copies || 0,
          issued_books: d?.catalogue?.issued_copies || 0,
          overdue_books: d?.catalogue?.overdue_copies || 0,
          total_members: d?.members?.total_active_members || 0,
          today_issues: d?.circulation?.today_issues || 0,
          pending_fines: d?.fines?.pending_fines_count || 0,
          monthly_trend: [],
          category_distribution: (d?.books_by_category || []).map((c: any) => ({ name: c.category__name || 'Uncategorized', value: c.count })),
          member_type_distribution: [],
          recent_activity: (d?.recent_issues || []).map((i: any) => ({
            id: i.id, type: 'issue' as const, member_name: i.member_name || '',
            book_title: i.book_title || '', date: i.issue_date || '', status: i.status || '',
          })),
        });
      })
      .catch(() => {
        setData({
          total_book_titles: 0, total_physical_copies: 0, available_books: 0,
          issued_books: 0, overdue_books: 0, total_members: 0, today_issues: 0,
          pending_fines: 0, monthly_trend: [], category_distribution: [],
          member_type_distribution: [], recent_activity: [],
        });
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="animate-fadeIn space-y-3.5">
        <PageHeader dense theme={theme} emoji="📚" title="Library Dashboard"
          subtitle="Overview of library operations and statistics 💙"
          decor={['📊', '✨', '💫']}
          badge={{ emoji: '⏳', value: '—', label: 'Loading' }} />
        <Panel><LoadingState theme={theme} label="Loading dashboard…" /></Panel>
      </div>
    );
  }

  const stats = data || {
    total_book_titles: 0, total_physical_copies: 0, available_books: 0,
    issued_books: 0, overdue_books: 0, total_members: 0, today_issues: 0,
    pending_fines: 0, monthly_trend: [], category_distribution: [],
    member_type_distribution: [], recent_activity: [],
  };

  const statCards = [
    { label: 'Total Book Titles', value: stats.total_book_titles, emoji: '📚', tint: 'bg-sky-400' },
    { label: 'Total Copies', value: stats.total_physical_copies, emoji: '📖', tint: 'bg-indigo-400' },
    { label: 'Available', value: stats.available_books, emoji: '✅', tint: 'bg-emerald-400' },
    { label: 'Issued', value: stats.issued_books, emoji: '📤', tint: 'bg-amber-400' },
    { label: 'Overdue', value: stats.overdue_books, emoji: '⏰', tint: 'bg-rose-400' },
    { label: 'Total Members', value: stats.total_members, emoji: '👥', tint: 'bg-teal-400' },
    { label: 'Today\'s Issues', value: stats.today_issues, emoji: '📋', tint: 'bg-violet-400' },
    { label: 'Pending Fines', value: stats.pending_fines, emoji: '💰', tint: 'bg-rose-400' },
  ];

  const quickActions = [
    { label: 'Issue Book', emoji: '📤', tint: 'from-sky-500 to-indigo-500', route: '/library/issue' },
    { label: 'Return Book', emoji: '📥', tint: 'from-emerald-400 to-teal-500', route: '/library/return' },
    { label: 'Add Book', emoji: '📚', tint: 'from-amber-400 to-orange-500', route: '/library/books' },
    { label: 'View Members', emoji: '👥', tint: 'from-violet-400 to-purple-500', route: '/library/members' },
    { label: 'Overdue List', emoji: '⏰', tint: 'from-rose-400 to-sky-500', route: '/library/overdue' },
    { label: 'Reports', emoji: '📊', tint: 'from-sky-400 to-indigo-500', route: '/library/reports' },
  ];

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="📚" title="Library Dashboard"
        subtitle="Overview of library operations and statistics 💙"
        decor={['📊', '✨', '💫']}
        badge={{ emoji: '📚', value: stats.total_book_titles, label: 'Titles' }} />

      {/* ==================== STATS ==================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {statCards.map((s, i) => (
          <StatCard key={i} dense theme={theme} emoji={s.emoji} label={s.label} value={s.value} tint={s.tint} />
        ))}
      </div>

      {/* ==================== CHARTS ==================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {/* Monthly Issue/Return Trend */}
        <Panel className="p-4">
          <SectionTitle emoji="📈" title="Monthly Issue/Return Trend" sub="Last few months at a glance" />
          <div className="mt-3">
            {stats.monthly_trend.length === 0 ? (
              <EmptyState theme={theme} emoji="📈" title="No trend data available"
                hint="Issue and return history will show up here once circulation starts." />
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={stats.monthly_trend} margin={{ top: 5, right: 10, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e0f2fe" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#6b7280' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} />
                  <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e0f2fe', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }} />
                  <Legend />
                  <Bar dataKey="issues" name="Issues" fill="#0284C7" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="returns" name="Returns" fill="#14B8A6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>

        {/* Most Borrowed Categories */}
        <Panel className="p-4">
          <SectionTitle emoji="📊" title="Most Borrowed Categories" sub="Which shelves get the most love" />
          <div className="mt-3">
            {stats.category_distribution.length === 0 ? (
              <EmptyState theme={theme} emoji="📊" title="No category data available"
                hint="Add a few books and their categories will appear right here." />
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={stats.category_distribution} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={3} dataKey="value" label={({ name, percent }: any) => `${name} (${((percent ?? 0) * 100).toFixed(0)}%)`} labelLine={false}>
                    {stats.category_distribution.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e0f2fe', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>

        {/* Member Type Distribution */}
        <Panel className="p-4">
          <SectionTitle emoji="👥" title="Member Type Distribution" sub="Who's borrowing the most" />
          <div className="mt-3">
            {stats.member_type_distribution.length === 0 ? (
              <EmptyState theme={theme} emoji="👥" title="No member data available"
                hint="Member types will appear once readers are registered." />
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={stats.member_type_distribution} cx="50%" cy="50%" outerRadius={100} paddingAngle={3} dataKey="value" label={({ name, percent }: any) => `${name} (${((percent ?? 0) * 100).toFixed(0)}%)`}>
                    {stats.member_type_distribution.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e0f2fe', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </Panel>

        {/* Quick Actions */}
        <Panel className="p-4">
          <SectionTitle emoji="⚡" title="Quick Actions" sub="Jump straight into the busy stuff" />
          <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {quickActions.map((a, i) => (
              <Link key={i} to={a.route}
                className="flex flex-col items-center gap-2 p-3.5 rounded-2xl bg-white/70 backdrop-blur-md border border-slate-100 hover:bg-white hover:border-sky-200 hover:shadow-md transition-all duration-200 group">
                <div className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${a.tint} flex items-center justify-center text-lg shadow-md group-hover:scale-110 transition-all`}>
                  {a.emoji}
                </div>
                <span className="text-xs font-bold text-slate-600 group-hover:text-sky-700">{a.label}</span>
              </Link>
            ))}
          </div>
        </Panel>
      </div>

      {/* ==================== RECENT ACTIVITY ==================== */}
      <div className="space-y-2.5">
        <SectionTitle emoji="📋" title="Recent Activity" sub="Latest issues and returns" />
        <Panel>
          {stats.recent_activity.length === 0 ? (
            <EmptyState theme={theme} emoji="📋" title="No recent activity"
              hint="Once books start moving, the latest activity will appear here." />
          ) : (
            <div className="divide-y divide-slate-50">
              {stats.recent_activity.map((a, i) => (
                <div key={a.id || i} className="px-4 py-3 flex items-center gap-3.5 hover:bg-sky-50/40 transition-colors">
                  <div className={`w-9 h-9 rounded-2xl flex items-center justify-center text-sm flex-shrink-0 shadow-md ${
                    a.type === 'issue'
                      ? 'bg-gradient-to-br from-amber-400 to-orange-500'
                      : 'bg-gradient-to-br from-emerald-400 to-teal-500'
                  }`}>
                    {a.type === 'issue' ? '📤' : '📥'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-700 truncate">
                      <span className="font-bold">{a.member_name}</span>
                      <span className="text-slate-400 mx-1">{a.type === 'issue' ? 'borrowed' : 'returned'}</span>
                      <span className="font-bold text-sky-700">{a.book_title}</span>
                    </p>
                    <p className="text-[11px] text-slate-400 font-medium mt-0.5">{a.date}</p>
                  </div>
                  <Badge tone={a.status === 'issued' ? 'amber' : a.status === 'returned' ? 'emerald' : a.status === 'overdue' ? 'rose' : 'sky'}>
                    {a.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
