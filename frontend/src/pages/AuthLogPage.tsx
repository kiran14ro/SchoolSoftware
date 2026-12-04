import { useState, useEffect, useCallback } from 'react';
import NepaliDateField from '../components/NepaliDateField';
import toast from 'react-hot-toast';
import { auditApi } from '../api';
import { adToBs } from '../utils/nepaliDate';
import type { AuditDashboard, LoginHistory, AuditLog, UserActivityLog, SecurityLog, UserSession } from '../types';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, TabCards, Panel, SectionTitle,
  SearchInput, Th, Tr, EmptyState, Badge,
} from '../components/CuteUI';
import { getLocalDateString } from '../utils/nepaliDate';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

type Tab = 'dashboard' | 'login-history' | 'activity' | 'sessions' | 'security' | 'audit';

const TABS: { key: Tab; label: string; emoji: string; desc: string }[] = [
  { key: 'dashboard', label: 'Dashboard', emoji: '📊', desc: 'Login & activity trends' },
  { key: 'login-history', label: 'Login History', emoji: '🔑', desc: 'Who logged in and when' },
  { key: 'activity', label: 'Activity Log', emoji: '🕐', desc: 'Everything users did' },
  { key: 'sessions', label: 'Sessions', emoji: '💻', desc: 'Live & idle sessions' },
  { key: 'security', label: 'Security', emoji: '🛡️', desc: 'Alerts & incidents' },
  { key: 'audit', label: 'Audit Logs', emoji: '📝', desc: 'Record-by-record trail' },
];

type Tone = 'slate' | 'sky' | 'emerald' | 'amber' | 'rose' | 'violet' | 'indigo';

const STATUS_TONES: Record<string, Tone> = {
  SUCCESS: 'emerald', success: 'emerald',
  FAILED: 'rose', failed: 'rose',
  BLOCKED: 'amber', LOCKED: 'rose',
  EXPIRED: 'slate', FORCE_LOGOUT: 'sky',
  ACTIVE: 'emerald', IDLE: 'amber',
  TERMINATED: 'slate',
};

const SEVERITY_TONES: Record<string, Tone> = {
  LOW: 'sky', MEDIUM: 'amber', HIGH: 'violet', CRITICAL: 'rose',
};

const ACTION_TONES: Record<string, Tone> = {
  CREATE: 'emerald', UPDATE: 'sky',
  DELETE: 'rose', LOGIN: 'sky',
  LOGOUT: 'slate', VIEW: 'violet',
};

const DEVICE_TONES: Record<string, Tone> = {
  mobile: 'sky', tablet: 'violet', desktop: 'slate',
};

const MODULE_ICONS: Record<string, string> = {
  AUTH: '\u{1F510}', STUDENT: '\u{1F393}', TEACHER: '\u{1F469}\u{200D}\u{1F3EB}', ATTENDANCE: '\u{1F4CB}', EXAMINATION: '\u{1F4DD}',
  FINANCE: '\u{1F4B0}', LIBRARY: '\u{1F4DA}', TRANSPORT: '\u{1F68C}', HOSTEL: '\u{1F3E0}', INVENTORY: '\u{1F4E6}',
  HR: '\u{1F465}', SETTINGS: '\u{2699}\u{FE0F}', NOTIFICATION: '\u{1F514}', REPORTS: '\u{1F4CA}', CERTIFICATES: '\u{1F4DC}',
  SYSTEM: '\u{1F5A5}\u{FE0F}', PORTAL: '\u{1F310}', AI: '\u{1F916}',
};

function formatDuration(seconds: number | null): string {
  if (!seconds || seconds < 0) return '-';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return h + 'h ' + m + 'm';
  if (m > 0) return m + 'm';
  return Math.floor(seconds) + 's';
}

function formatNepaliDate(dateStr: string): string {
  if (!dateStr) return '-';
  try {
    const bs = adToBs(dateStr.split('T')[0]);
    const ad = new Date(dateStr);
    const time = ad.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
    return bs + ' ' + time;
  } catch (err: any) { return dateStr; }
}

function formatNepaliDateOnly(dateStr: string): string {
  if (!dateStr) return '-';
  try {
    return adToBs(dateStr.split('T')[0]);
  } catch (err: any) { return dateStr; }
}

function formatTimeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return s + 's ago';
  const m = Math.floor(s / 60);
  if (m < 60) return m + 'm ago';
  const h = Math.floor(m / 60);
  if (h < 24) return h + 'h ago';
  return Math.floor(h / 24) + 'd ago';
}

function Skeleton({ className = '' }: { className?: string }) {
  return <div className={'animate-pulse bg-slate-200/70 rounded-2xl ' + className} />;
}

function BarChart({ data, maxVal, colorClass }: { data: { label: string; value: number }[]; maxVal: number; colorClass: string }) {
  return (
    <div className="space-y-2">
      {data.map((d, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="text-[10px] text-slate-500 w-14 text-right truncate">{d.label}</span>
          <div className="flex-1 h-5 bg-slate-100 rounded-full overflow-hidden">
            <div className={'h-full rounded-full ' + colorClass + ' transition-all duration-700' }
              style={{ width: (maxVal > 0 ? (d.value / maxVal) * 100 : 0) + '%' }} />
          </div>
          <span className="text-[11px] font-semibold text-slate-600 w-8">{d.value}</span>
        </div>
      ))}
    </div>
  );
}

function DashboardTab({ dashboard, loading, error }: { dashboard: AuditDashboard | null; loading: boolean; error: boolean }) {
  if (loading) return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">{Array(9).fill(0).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">{Array(2).fill(0).map((_, i) => <Skeleton key={i} className="h-48" />)}</div>
    </div>
  );
  if (error) return (
    <Panel>
      <EmptyState theme={theme} emoji="😿" title="Failed to load dashboard data"
        hint="Please check your connection and try again." />
    </Panel>
  );
  if (!dashboard) return null;
  const maxLogin = Math.max(...dashboard.login_trend.map(d => d.total), 1);
  const maxHourly = Math.max(...dashboard.hourly_activity.map(d => d.count), 1);
  const maxDevice = Math.max(...dashboard.device_distribution.map(d => d.count), 1);
  const maxBrowser = Math.max(...dashboard.browser_distribution.map(d => d.count), 1);
  const maxOs = Math.max(...dashboard.os_distribution.map(d => d.count), 1);

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="👥" label="Total Users" value={dashboard.total_users} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="💚" label="Active Today" value={dashboard.active_users_today} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="🔑" label="Logged In Now" value={dashboard.logged_in_now} tint="bg-indigo-400" hint="Real-time" />
        <StatCard dense theme={theme} emoji="⚡" label="Failed Today" value={dashboard.failed_logins_today} tint="bg-rose-400" />
        <StatCard dense theme={theme} emoji="✅" label="Success Today" value={dashboard.successful_logins_today} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="⭕" label="Disabled" value={dashboard.disabled_accounts} tint="bg-slate-300" />
        <StatCard dense theme={theme} emoji="🆕" label="New This Month" value={dashboard.new_users_this_month} tint="bg-cyan-400" />
        <StatCard dense theme={theme} emoji="🛡️" label="Security Events" value={dashboard.total_security_events} tint="bg-amber-400" hint={dashboard.unresolved_security + ' unresolved'} />
        <StatCard dense theme={theme} emoji="⚡" label="Total Activities" value={dashboard.total_activities} tint="bg-violet-400" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <Panel>
          <div className="p-4">
            <SectionTitle emoji="📈" title="Login Trend (7 Days)" sub="Success vs failed sign-ins" />
            <div className="flex items-end gap-1.5 h-40 mt-3">
              {dashboard.login_trend.map((d, i) => (
                <div key={i} className="flex-1 flex flex-col items-center gap-1">
                  <div className="w-full flex flex-col items-center gap-0.5">
                    <div className="w-full bg-emerald-400 rounded-t" style={{ height: (maxLogin > 0 ? (d.success / maxLogin) * 120 : 0) + 'px' }} />
                    <div className="w-full bg-rose-400 rounded-b" style={{ height: (maxLogin > 0 ? (d.failed / maxLogin) * 120 : 0) + 'px' }} />
                  </div>
                  <span className="text-[9px] text-slate-400">{d.label}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-4 mt-2">
              <span className="flex items-center gap-1 text-[10px] text-slate-500"><span className="w-2 h-2 rounded bg-emerald-400" /> Success</span>
              <span className="flex items-center gap-1 text-[10px] text-slate-500"><span className="w-2 h-2 rounded bg-rose-400" /> Failed</span>
            </div>
          </div>
        </Panel>
        <Panel>
          <div className="p-4">
            <SectionTitle emoji="⏰" title="Hourly Login Activity" sub="When your school busines is busiest" />
            <div className="flex items-end gap-0.5 h-40 mt-3">
              {dashboard.hourly_activity.map((d, i) => (
                <div key={i} className="flex-1 flex flex-col items-center justify-end h-full" title={d.label + ': ' + d.count}>
                  <div className="w-full bg-indigo-400 rounded-t hover:bg-sky-500 transition-colors" style={{ height: (maxHourly > 0 ? (d.count / maxHourly) * 120 : 0) + 'px' }} />
                  {i % 3 === 0 && <span className="text-[8px] text-slate-400 mt-1">{d.hour}</span>}
                </div>
              ))}
            </div>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <Panel>
          <div className="p-4">
            <SectionTitle emoji="📱" title="Device Distribution" />
            <div className="mt-3"><BarChart data={dashboard.device_distribution.map(d => ({ label: d.device_type || 'Unknown', value: d.count }))} maxVal={maxDevice} colorClass="bg-gradient-to-r from-cyan-400 to-blue-500" /></div>
          </div>
        </Panel>
        <Panel>
          <div className="p-4">
            <SectionTitle emoji="🌐" title="Browser Distribution" />
            <div className="mt-3"><BarChart data={dashboard.browser_distribution.map(d => ({ label: d.browser || 'Unknown', value: d.count }))} maxVal={maxBrowser} colorClass="bg-gradient-to-r from-violet-400 to-purple-500" /></div>
          </div>
        </Panel>
        <Panel>
          <div className="p-4">
            <SectionTitle emoji="🖥️" title="OS Distribution" />
            <div className="mt-3"><BarChart data={dashboard.os_distribution.map(d => ({ label: d.os || 'Unknown', value: d.count }))} maxVal={maxOs} colorClass="bg-gradient-to-r from-amber-400 to-orange-500" /></div>
          </div>
        </Panel>
      </div>

      {dashboard.top_users.length > 0 && (
        <Panel>
          <div className="p-4">
            <SectionTitle emoji="🏆" title="Top Users by Login Count" sub="Your most active team members" />
            <div className="mt-3 grid grid-cols-2 md:grid-cols-3 gap-2">
              {dashboard.top_users.map((u, i) => (
                <div key={i} className="flex items-center gap-2 p-2.5 rounded-2xl bg-sky-50/70 border border-sky-100">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center text-white text-[10px] font-bold shrink-0">{(u.username || '?').charAt(0).toUpperCase()}</div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-semibold text-slate-700 truncate">{u.username}</p>
                    <p className="text-[9px] text-slate-400">{u.role} · {u.login_count} logins</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}

function LoginHistoryTab() {
  const [data, setData] = useState<LoginHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [deviceFilter, setDeviceFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = { page, ordering: '-login_at' };
      if (search) params.search = search;
      if (statusFilter) params.login_status = statusFilter;
      if (deviceFilter) params.device_type = deviceFilter;
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      const res = await auditApi.loginHistory(params);
      setData(res.data.results || []);
      setTotalCount(res.data.count || 0);
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to load'); }
    finally { setLoading(false); }
  }, [page, search, statusFilter, deviceFilter, dateFrom, dateTo]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-3.5">
      <Panel className="p-3.5">
        <div className="flex flex-col md:flex-row gap-3">
          <SearchInput value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Search name, username, IP, device…" />
          <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1); }} className={`${inp} md:w-44`}>
            <option value="">All Status</option>
            <option value="SUCCESS">Success</option>
            <option value="FAILED">Failed</option>
            <option value="BLOCKED">Blocked</option>
            <option value="LOCKED">Locked</option>
            <option value="FORCE_LOGOUT">Force Logout</option>
          </select>
          <select value={deviceFilter} onChange={e => { setDeviceFilter(e.target.value); setPage(1); }} className={`${inp} md:w-40`}>
            <option value="">All Devices</option>
            <option value="desktop">Desktop</option>
            <option value="mobile">Mobile</option>
            <option value="tablet">Tablet</option>
          </select>
          <div className="md:w-44"><NepaliDateField value={dateFrom} onChange={(v) => { setDateFrom(v); setPage(1); }} placeholder="From (BS)" compact /></div>
          <div className="md:w-44"><NepaliDateField value={dateTo} onChange={(v) => { setDateTo(v); setPage(1); }} placeholder="To (BS)" compact /></div>
        </div>
        <div className="flex items-center justify-between mt-2.5 gap-3 flex-wrap">
          <span className="text-[11px] text-slate-400">📖 {totalCount} records found</span>
          <button onClick={() => { setSearch(''); setStatusFilter(''); setDeviceFilter(''); setDateFrom(''); setDateTo(''); setPage(1); }}
            className="px-3.5 py-1.5 rounded-full bg-white text-slate-500 text-xs font-bold border border-slate-100 hover:bg-slate-50 hover:text-slate-700 transition-all">
            🧹 Clear Filters
          </button>
        </div>
      </Panel>

      <Panel>
        {loading ? (
          <div className="p-4 space-y-2.5">{Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : data.length === 0 ? (
          <EmptyState theme={theme} emoji="🔑" title="No login records found"
            hint="Try clearing the filters — or enjoy the calm, it means nobody is sneaking in!" />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Auth Log</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th>User</Th><Th>Login</Th><Th>Logout</Th><Th>Duration</Th><Th>Status</Th>
                  <Th>Browser</Th><Th>OS</Th><Th>IP</Th><Th>Device</Th>
                </tr>
              </thead>
              <tbody>
                {data.map(h => (
                  <Tr key={h.id} theme={theme}>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0">
                          {(h.user_full_name || h.user_name || '?').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[12px] font-semibold text-slate-700 truncate">{h.user_full_name || h.user_name || 'Unknown' }</p>
                          <p className="text-[10px] text-slate-400">{h.user_role || '-' }</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-600 whitespace-nowrap">{formatNepaliDate(h.login_at)}</td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-600 whitespace-nowrap">{h.logout_at ? formatNepaliDate(h.logout_at) : <Badge tone="emerald">● Active</Badge>}</td>
                    <td className="px-3 py-2.5"><span className="text-[11px] px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 font-semibold">{formatDuration(h.session_duration)}</span></td>
                    <td className="px-3 py-2.5"><Badge tone={STATUS_TONES[h.login_status] || 'slate'}>{h.login_status || (h.is_success ? 'SUCCESS' : 'FAILED')}</Badge></td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-600">{h.browser || '-' }</td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-600">{h.os || '-' }</td>
                    <td className="px-3 py-2.5 text-[11px] font-mono text-slate-500">{h.ip_address || '-' }</td>
                    <td className="px-3 py-2.5"><Badge tone={DEVICE_TONES[h.device_type || 'desktop']}>{h.device_type || 'N/A' }</Badge></td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {totalCount > 50 && (
        <Panel className="px-4 py-3 flex items-center justify-center gap-2">
          <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}
            className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all">← Prev</button>
          <span className="text-xs text-slate-500">📖 Page {page} of {Math.ceil(totalCount / 50)}</span>
          <button disabled={page >= Math.ceil(totalCount / 50)} onClick={() => setPage(p => p + 1)}
            className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all">Next →</button>
        </Panel>
      )}
    </div>
  );
}

function ActivityTab() {
  const [data, setData] = useState<UserActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = { page, ordering: '-created_at' };
      if (search) params.search = search;
      if (moduleFilter) params.module = moduleFilter;
      const res = await auditApi.activities(params);
      setData(res.data.results || []);
      setTotalCount(res.data.count || 0);
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to load'); }
    finally { setLoading(false); }
  }, [page, search, moduleFilter]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-3.5">
      <Panel className="p-3.5">
        <div className="flex flex-col md:flex-row gap-3">
          <SearchInput value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Search activities…" />
          <select value={moduleFilter} onChange={e => { setModuleFilter(e.target.value); setPage(1); }} className={`${inp} md:w-56`}>
            <option value="">All Modules</option>
            {Object.entries(MODULE_ICONS).map(([k, v]) => <option key={k} value={k}>{v} {k}</option>)}
          </select>
        </div>
        <span className="text-[11px] text-slate-400 mt-2.5 block">⚡ {totalCount} activities found</span>
      </Panel>

      <Panel>
        {loading ? (
          <div className="p-4 space-y-2.5">{Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : data.length === 0 ? (
          <EmptyState theme={theme} emoji="🕐" title="No activities recorded"
            hint="Every click across the school will land here as a friendly timeline." />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Auth Log</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th>Time</Th><Th>User</Th><Th>Module</Th><Th>Action</Th><Th>Description</Th><Th>IP</Th>
                </tr>
              </thead>
              <tbody>
                {data.map(a => (
                  <Tr key={a.id} theme={theme}>
                    <td className="px-3 py-2.5 text-[11px] text-slate-500 whitespace-nowrap">{formatTimeAgo(a.created_at)}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <div className="w-6 h-6 rounded-full bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center text-white text-[9px] font-bold shrink-0">{(a.user_name || '?').charAt(0).toUpperCase()}</div>
                        <span className="text-[11px] font-medium text-slate-700">{a.user_full_name || a.user_name || 'System' }</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5"><span className="text-[11px]">{MODULE_ICONS[a.module] || '\u{1F4CC}' } {a.module}</span></td>
                    <td className="px-3 py-2.5"><Badge tone={ACTION_TONES[a.action_type?.split('_')[0]] || 'slate'}>{a.action_type}</Badge></td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-600 max-w-[250px] truncate">{a.description || '-' }</td>
                    <td className="px-3 py-2.5 text-[11px] font-mono text-slate-500">{a.ip_address || '-' }</td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>


    </div>
  );
}

function SessionsTab() {
  const [data, setData] = useState<UserSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = { ordering: '-last_activity' };
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;
      const res = await auditApi.sessions(params);
      setData(res.data.results || []);
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to load'); }
    finally { setLoading(false); }
  }, [search, statusFilter]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);

  const handleForceLogout = async (id: number) => {
    if (!confirm('Force logout this session?')) return;
    try { await auditApi.forceLogoutSession(id); toast.success('Session terminated'); load(); } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed'); }
  };

  return (
    <div className="space-y-3.5">
      <Panel className="p-3.5">
        <div className="flex flex-col md:flex-row gap-3">
          <SearchInput value={search} onChange={setSearch} placeholder="Search sessions…" />
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={`${inp} md:w-48`}>
            <option value="">All Status</option>
            <option value="ACTIVE">Active</option>
            <option value="IDLE">Idle</option>
            <option value="EXPIRED">Expired</option>
            <option value="TERMINATED">Terminated</option>
          </select>
          <div className="flex items-center gap-2 px-3.5 py-2.5 bg-emerald-50 rounded-2xl border border-emerald-100 self-start">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[11px] font-semibold text-emerald-700">{data.filter(s => s.status === 'ACTIVE').length} Active</span>
          </div>
        </div>
      </Panel>

      <Panel>
        {loading ? (
          <div className="p-4 space-y-2.5">{Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : data.length === 0 ? (
          <EmptyState theme={theme} emoji="💻" title="No active sessions"
            hint="Sessions refresh every 30 seconds — check back in a moment." />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Auth Log</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th>User</Th><Th>Status</Th><Th>Module</Th><Th>Page</Th><Th>Browser</Th>
                  <Th>OS</Th><Th>IP</Th><Th>Last Activity</Th><Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {data.map(s => (
                  <Tr key={s.id} theme={theme}>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center text-white text-[9px] font-bold shrink-0">{(s.user_name || '?').charAt(0).toUpperCase()}</div>
                        <div><p className="text-[11px] font-semibold text-slate-700">{s.user_full_name || s.user_name}</p><p className="text-[9px] text-slate-400">{s.user_role}</p></div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5"><Badge tone={STATUS_TONES[s.status] || 'slate'}>{s.status}</Badge></td>
                    <td className="px-3 py-2.5 text-[11px]">{MODULE_ICONS[s.current_module] || '\u{1F4CC}' } {s.current_module || '-' }</td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-600 max-w-[120px] truncate">{s.current_page || '-' }</td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-600">{s.browser || '-' }</td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-600">{s.os || '-' }</td>
                    <td className="px-3 py-2.5 text-[11px] font-mono text-slate-500">{s.ip_address || '-' }</td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-500">{formatTimeAgo(s.last_activity)}</td>
                    <td className="px-3 py-2.5 text-right">
                      {s.status === 'ACTIVE' && (
                        <button onClick={() => handleForceLogout(s.id)}
                          className="px-3 py-1.5 text-[10px] rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 font-bold transition-colors">
                          🚪 Force Logout
                        </button>
                      )}
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function SecurityTab() {
  const [data, setData] = useState<SecurityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [resolvedFilter, setResolvedFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = { page, ordering: '-created_at' };
      if (search) params.search = search;
      if (severityFilter) params.severity = severityFilter;
      if (resolvedFilter) params.is_resolved = resolvedFilter;
      const res = await auditApi.security(params);
      setData(res.data.results || []);
      setTotalCount(res.data.count || 0);
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to load'); }
    finally { setLoading(false); }
  }, [page, search, severityFilter, resolvedFilter]);

  useEffect(() => { load(); }, [load]);

  const handleResolve = async (id: number) => {
    try { await auditApi.resolveSecurity(id); toast.success('Resolved'); load(); } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed'); }
  };

  return (
    <div className="space-y-3.5">
      <Panel className="p-3.5">
        <div className="flex flex-col md:flex-row gap-3">
          <SearchInput value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Search security events…" />
          <select value={severityFilter} onChange={e => { setSeverityFilter(e.target.value); setPage(1); }} className={`${inp} md:w-44`}>
            <option value="">All Severity</option>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="CRITICAL">Critical</option>
          </select>
          <select value={resolvedFilter} onChange={e => { setResolvedFilter(e.target.value); setPage(1); }} className={`${inp} md:w-44`}>
            <option value="">All Status</option>
            <option value="false">Unresolved</option>
            <option value="true">Resolved</option>
          </select>
        </div>
        <span className="text-[11px] text-slate-400 mt-2.5 block">🛡️ {totalCount} events found</span>
      </Panel>

      <Panel>
        {loading ? (
          <div className="p-4 space-y-2.5">{Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : data.length === 0 ? (
          <EmptyState theme={theme} emoji="🛡️" title="No security events — all clear!"
            hint="Nothing suspicious so far. That's a very good sign." />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Auth Log</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th>Time</Th><Th>Severity</Th><Th>Event</Th><Th>User</Th>
                  <Th>Description</Th><Th>IP</Th><Th>Status</Th><Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {data.map(s => (
                  <Tr key={s.id} theme={theme}>
                    <td className="px-3 py-2.5 text-[11px] text-slate-500 whitespace-nowrap">{formatTimeAgo(s.created_at)}</td>
                    <td className="px-3 py-2.5"><Badge tone={SEVERITY_TONES[s.severity] || 'slate'}>{s.severity}</Badge></td>
                    <td className="px-3 py-2.5 text-[11px] font-medium text-slate-700">{(s.event_type || '').replace(/_/g, '') }</td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-600">{s.user_name || 'Unknown' }</td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-600 max-w-[200px] truncate">{s.description}</td>
                    <td className="px-3 py-2.5 text-[11px] font-mono text-slate-500">{s.ip_address || '-' }</td>
                    <td className="px-3 py-2.5">
                      <Badge tone={s.is_resolved ? 'emerald' : 'amber'}>{s.is_resolved ? '✅ Resolved' : '⏳ Open' }</Badge>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {!s.is_resolved && (
                        <button onClick={() => handleResolve(s.id)}
                          className="px-3 py-1.5 text-[10px] rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 font-bold transition-colors">
                          ✅ Resolve
                        </button>
                      )}
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>


    </div>
  );
}

function AuditTab() {
  const [data, setData] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = { page, ordering: '-created_at' };
      if (search) params.search = search;
      if (actionFilter) params.action = actionFilter;
      if (moduleFilter) params.module = moduleFilter;
      const res = await auditApi.logs(params);
      setData(res.data.results || []);
      setTotalCount(res.data.count || 0);
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to load'); }
    finally { setLoading(false); }
  }, [page, search, actionFilter, moduleFilter]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-3.5">
      <Panel className="p-3.5">
        <div className="flex flex-col md:flex-row gap-3">
          <SearchInput value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Search audit logs…" />
          <select value={actionFilter} onChange={e => { setActionFilter(e.target.value); setPage(1); }} className={`${inp} md:w-44`}>
            <option value="">All Actions</option>
            {Object.keys(ACTION_TONES).map(a => <option key={a} value={a}>{a}</option>)}
          </select>
          <select value={moduleFilter} onChange={e => { setModuleFilter(e.target.value); setPage(1); }} className={`${inp} md:w-56`}>
            <option value="">All Modules</option>
            {Object.entries(MODULE_ICONS).map(([k, v]) => <option key={k} value={k}>{v} {k}</option>)}
          </select>
        </div>
        <span className="text-[11px] text-slate-400 mt-2.5 block">🗂️ {totalCount} audit entries</span>
      </Panel>

      <Panel>
        {loading ? (
          <div className="p-4 space-y-2.5">{Array(5).fill(0).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : data.length === 0 ? (
          <EmptyState theme={theme} emoji="📝" title="No audit logs found"
            hint="Record changes and admin actions will be listed right here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Auth Log</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th>Time</Th><Th>User</Th><Th>Action</Th><Th>Module</Th><Th>Model</Th><Th>Record</Th><Th>IP</Th>
                </tr>
              </thead>
              <tbody>
                {data.map(a => (
                  <Tr key={a.id} theme={theme}>
                    <td className="px-3 py-2.5 text-[11px] text-slate-500 whitespace-nowrap">{formatTimeAgo(a.created_at)}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <div className="w-6 h-6 rounded-full bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center text-white text-[9px] font-bold shrink-0">{(a.user_name || '?').charAt(0).toUpperCase()}</div>
                        <span className="text-[11px] font-medium text-slate-700">{a.user_name || 'System' }</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5"><Badge tone={ACTION_TONES[a.action] || 'slate'}>{a.action}</Badge></td>
                    <td className="px-3 py-2.5 text-[11px]">{MODULE_ICONS[a.module] || '\u{1F4CC}' } {a.module || a.model_name}</td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-600">{a.model_name}</td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-600 max-w-[120px] truncate">{a.object_repr || a.object_id || '-' }</td>
                    <td className="px-3 py-2.5 text-[11px] font-mono text-slate-500">{a.ip_address || '-' }</td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>


    </div>
  );
}

export default function AuthLogPage() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [dashboard, setDashboard] = useState<AuditDashboard | null>(null);
  const [dashLoading, setDashLoading] = useState(true);
  const [dashError, setDashError] = useState(false);
  const todayBS = adToBs(getLocalDateString());

  useEffect(() => {
    if (tab === 'dashboard') {
      setDashLoading(true);
      setDashError(false);
      auditApi.dashboard()
        .then(r => { setDashboard(r.data); setDashLoading(false); })
        .catch(() => { toast.error('Failed to load dashboard'); setDashError(true); setDashLoading(false); });
    }
  }, [tab]);

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="🛡️" title="Security & Activity Center"
        subtitle="Complete visibility into system authentication and user activity 💙"
        decor={['🔐', '✨', '💫']}
        badge={{ emoji: '👥', value: dashboard?.total_users || '—', label: 'Total Users' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="📅" label="Today" value={todayBS} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="👥" label="Total Users" value={dashLoading ? '—' : (dashboard?.total_users || 0)} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="💚" label="Online Now" value={dashLoading ? '—' : (dashboard?.logged_in_now || 0)} tint="bg-emerald-400" hint="Real-time" />
        <StatCard dense theme={theme} emoji="⚡" label="Failed Today" value={dashLoading ? '—' : (dashboard?.failed_logins_today || 0)} tint="bg-rose-400" />
        <StatCard dense theme={theme} emoji="🛡️" label="Security Events" value={dashLoading ? '—' : (dashboard?.total_security_events || 0)} tint="bg-amber-400" hint={`${dashboard?.unresolved_security || 0} unresolved`} />
      </div>

      <TabCards dense theme={theme} cols="grid-cols-2 sm:grid-cols-3 xl:grid-cols-6"
        tabs={TABS.map(t => ({ key: t.key, label: t.label, desc: t.desc, emoji: t.emoji }))}
        active={tab} onChange={k => setTab(k as Tab)} />

      {/* Tab Content */}
      {tab === 'dashboard' && <DashboardTab dashboard={dashLoading ? null : dashboard} loading={dashLoading} error={dashError} />}
      {tab === 'login-history' && <LoginHistoryTab />}
      {tab === 'activity' && <ActivityTab />}
      {tab === 'sessions' && <SessionsTab />}
      {tab === 'security' && <SecurityTab />}
      {tab === 'audit' && <AuditTab />}
    </div>
  );
}
