import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { auditApi } from '../api';
import {
  THEMES, type Theme, PageHeader, StatCard, TabCards, Panel, SectionTitle,
  Th, Tr, EmptyState, LoadingState, Badge,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;

type Tab = 'logs' | 'login-history';

const TAB_CONFIG: { key: Tab; label: string; emoji: string; desc: string }[] = [
  { key: 'logs', label: 'Activity Logs', emoji: '📝', desc: 'Track user actions' },
  { key: 'login-history', label: 'Login History', emoji: '🔑', desc: 'Login/logout records' },
];

const ACTION_TONES: Record<string, 'sky' | 'emerald' | 'rose' | 'violet' | 'slate' | 'indigo' | 'amber'> = {
  CREATE: 'emerald',
  UPDATE: 'sky',
  DELETE: 'rose',
  VIEW: 'violet',
};

const ACTION_EMOJI: Record<string, string> = {
  CREATE: '✨',
  UPDATE: '✏️',
  DELETE: '🗑️',
  VIEW: '👀',
};

export default function AuditLogPage() {
  const [tab, setTab] = useState<Tab>('logs');
  const [logs, setLogs] = useState<any[]>([]);
  const [loginHistory, setLoginHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState<any>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        if (tab === 'logs') {
          const res = await auditApi.logs();
          setLogs(res.data.results);
        } else {
          const res = await auditApi.loginHistory();
          setLoginHistory(res.data.results);
        }
      } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to load'); }
      finally { setLoading(false); }
    };
    load();
  }, [tab]);

  const successLogins = loginHistory.filter((h: any) => h.is_success).length;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="🕵️" title="Audit Log"
        subtitle="Track system activity and user actions — every click, safely kept 💙"
        decor={['🔍', '✨', '💫']}
        badge={{ emoji: '🗂️', value: logs.length + loginHistory.length, label: 'Records' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="📝" label="Activity Logs" value={loading ? '—' : logs.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="🔑" label="Login Records" value={loading ? '—' : loginHistory.length} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="✅" label="Successful Logins" value={loading ? '—' : successLogins} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="❌" label="Failed Logins" value={loading ? '—' : loginHistory.length - successLogins} tint="bg-rose-400" />
        <StatCard dense theme={theme} emoji="🗂️" label="Total Records" value={logs.length + loginHistory.length} tint="bg-indigo-400" />
      </div>

      <TabCards dense theme={theme} cols="grid-cols-1 sm:grid-cols-2"
        tabs={[
          { key: 'logs', label: 'Activity Logs', desc: 'Track user actions', emoji: '📝', count: logs.length },
          { key: 'login-history', label: 'Login History', desc: 'Login/logout records', emoji: '🔑', count: loginHistory.length },
        ]}
        active={tab} onChange={k => setTab(k as Tab)} />

      {/* Tab 0: Activity Logs */}
      {tab === 'logs' && (
        <div className="animate-fadeIn space-y-3.5">
          <SectionTitle emoji="📝" title="Activity Logs"
            sub={`${logs.length} activit${logs.length === 1 ? 'y' : 'ies'} recorded · tap a row to see the details`} />

          <Panel>
            {loading ? (
              <LoadingState theme={theme} label="Loading audit logs…" />
            ) : logs.length === 0 ? (
              <EmptyState theme={theme} emoji="📝" title="No activity logs found"
                hint="Once staff start using the school system, their actions will appear right here." />
            ) : (
              <div className="p-3 grid gap-2.5">
                {logs.map((log: any) => {
                  const tone = ACTION_TONES[log.action] || 'slate';
                  const emoji = ACTION_EMOJI[log.action] || '📌';
                  return (
                    <div key={log.id}
                      onClick={() => setSelectedLog(selectedLog?.id === log.id ? null : log)}
                      className={`rounded-2xl border p-3.5 cursor-pointer transition-all duration-200 ${
                        selectedLog?.id === log.id
                          ? 'bg-sky-50/70 border-sky-200 shadow-md'
                          : 'bg-white/80 border-slate-100 hover:border-sky-200 hover:shadow-md'
                      }`}>
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <Badge tone={tone}>{emoji} {log.action}</Badge>
                        <span className="text-sm font-bold text-slate-700">{log.user_name || 'System' }</span>
                        <span className="text-xs text-slate-400 font-medium">{log.model_name}</span>
                        {log.object_repr && <span className="text-[11px] text-slate-400">#{log.object_repr}</span>}
                        <span className="text-[11px] text-slate-400 ml-auto whitespace-nowrap">🕐 {new Date(log.created_at).toLocaleString()}</span>
                      </div>
                      {selectedLog?.id === log.id && (
                        <div className="mt-3 pt-3 border-t border-slate-100 text-xs space-y-1.5 text-slate-600">
                          {log.object_repr && <p><span className="font-semibold text-slate-500">Object:</span> {log.object_repr}</p>}
                          {log.ip_address && <p><span className="font-semibold text-slate-500">IP:</span> {log.ip_address}</p>}
                          {log.user_agent && <p><span className="font-semibold text-slate-500">User Agent:</span> <span className="text-slate-400 break-all">{log.user_agent}</span></p>}
                          {log.remarks && <p><span className="font-semibold text-slate-500">Remarks:</span> {log.remarks}</p>}
                          {log.changes && (
                            <div>
                              <span className="font-semibold text-slate-500">Changes:</span>
                              <pre className="mt-1 bg-slate-50 p-2.5 rounded-xl text-[11px] overflow-x-auto border border-slate-100 text-slate-600">{JSON.stringify(log.changes, null, 2)}</pre>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* Tab 1: Login History */}
      {tab === 'login-history' && (
        <div className="animate-fadeIn space-y-3.5">
          <SectionTitle emoji="🔑" title="Login History"
            sub={`${loginHistory.length} login record${loginHistory.length === 1 ? '' : 's'} · who came in and when`} />

          <Panel>
            {loading ? (
              <LoadingState theme={theme} label="Loading login history…" />
            ) : loginHistory.length === 0 ? (
              <EmptyState theme={theme} emoji="🔑" title="No login history found"
                hint="Sign-ins and sign-outs will be listed here as soon as they happen." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Audit Log</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th>User</Th>
                      <Th>Login At</Th>
                      <Th>Logout At</Th>
                      <Th>Status</Th>
                      <Th>IP Address</Th>
                      <Th>Device</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {loginHistory.map((h: any) => (
                      <Tr key={h.id} theme={theme}>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-[10px] font-bold text-sky-700 shrink-0">
                              {(h.user_name || '?').charAt(0).toUpperCase()}
                            </span>
                            <span className="font-bold text-slate-700 truncate">{h.user_name}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-600 text-xs whitespace-nowrap">{new Date(h.login_at).toLocaleString()}</td>
                        <td className="px-3 py-2.5 text-slate-600 text-xs whitespace-nowrap">{h.logout_at ? new Date(h.logout_at).toLocaleString() : <span className="text-emerald-600 font-semibold">● Still in</span> }</td>
                        <td className="px-3 py-2.5">
                          <Badge tone={h.is_success ? 'emerald' : 'rose'}>{h.is_success ? '✅ Success' : '❌ Failed' }</Badge>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-xs text-slate-500">{h.ip_address || '-' }</td>
                        <td className="px-3 py-2.5 text-xs text-slate-500 max-w-[200px] truncate">{h.user_agent?.slice(0, 50) || '-' }</td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
