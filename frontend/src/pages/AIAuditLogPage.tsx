import React, { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  THEMES, type Theme, PageHeader, StatCard, TabCards, Panel, SectionTitle,
  Chips, Th, Tr, EmptyState, LoadingState, Badge,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;

const API_BASE = '/api/ai';

interface ToolLog {
  id: number;
  user: number;
  user_name?: string;
  conversation: number;
  tool_name: string;
  arguments: Record<string, any>;
  result: { success: boolean; message: string; data: any };
  tokens_used: number;
  execution_time_ms: number;
  requires_human_approval: boolean;
  approved_by?: number;
  created_at: string;
}

interface UsageLog {
  id: number;
  user: number;
  provider: string;
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  cost_estimate: number;
  created_at: string;
}

interface Stats {
  total_conversations: number;
  conversations_today: number;
  total_messages: number;
  total_tool_calls: number;
  tool_calls_today: number;
  total_tokens_used: number;
  admin?: {
    total_conversations_all: number;
    total_tool_calls_all: number;
    total_tokens_all: number;
    active_users: number;
  };
}

export default function AIAuditLogPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'tool' | 'usage' | 'stats'>('stats');
  const [toolLogs, setToolLogs] = useState<ToolLog[]>([]);
  const [usageLogs, setUsageLogs] = useState<UsageLog[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [toolFilter, setToolFilter] = useState('all');
  const token = localStorage.getItem('access_token');

  const apiCall = async (url: string) => {
    const res = await fetch(`${API_BASE}${url}`, {
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(`API error: ${res.status}`);
    return res.json();
  };

  const loadStats = useCallback(async () => {
    try {
      // Backend route is `dashboard-stats/` (hyphen); the underscore URL 404s.
      const data = await apiCall('/dashboard-stats/');
      setStats(data);
    } catch (e) { console.error(e); }
  }, []);

  const loadToolLogs = useCallback(async () => {
    try {
      const data = await apiCall('/tool-logs/');
      setToolLogs(data.results || data || []);
    } catch (e) { console.error(e); }
  }, []);

  const loadUsageLogs = useCallback(async () => {
    try {
      const data = await apiCall('/usage-logs/');
      setUsageLogs(data.results || data || []);
    } catch (e) { console.error(e); }
  }, []);

  useEffect(() => {
    Promise.all([loadStats(), loadToolLogs(), loadUsageLogs()]).then(() => setLoading(false));
  }, []);

  const uniqueTools = [...new Set(toolLogs.map(l => l.tool_name))];
  const filteredLogs = toolFilter === 'all' ? toolLogs : toolLogs.filter(l => l.tool_name === toolFilter);

  const statCards = stats ? [
    { label: 'Total Conversations', value: stats.total_conversations, icon: '💬', color: 'bg-sky-400' },
    { label: 'Conversations Today', value: stats.conversations_today, icon: '📅', color: 'bg-emerald-400' },
    { label: 'Total Tool Calls', value: stats.total_tool_calls, icon: '🔧', color: 'bg-amber-400' },
    { label: 'Tool Calls Today', value: stats.tool_calls_today, icon: '⚡', color: 'bg-violet-400' },
    { label: 'Total Tokens Used', value: stats.total_tokens_used?.toLocaleString(), icon: '🔤', color: 'bg-rose-400' },
    { label: 'Total Messages', value: stats.total_messages, icon: '✉️', color: 'bg-indigo-400' },
  ] : [];

  if (loading) {
    return (
      <div className="animate-fadeIn space-y-3.5">
        <PageHeader dense theme={theme} emoji="🤖" title="AI Activity & Audit Log"
          subtitle="Monitor AI usage, tool calls, and token consumption 💙"
          decor={['🤖', '✨', '💫']}
          badge={{ emoji: '⏳', value: '—', label: 'Loading' }} />
        <Panel><LoadingState theme={theme} label="Waking up the AI logs…" /></Panel>
      </div>
    );
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="🤖" title="AI Activity & Audit Log"
        subtitle="Monitor AI usage, tool calls, and token consumption 💙"
        decor={['🤖', '✨', '💫']}
        badge={{ emoji: '🔧', value: loading ? '—' : toolLogs.length, label: 'Tool Calls' }} />

      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {statCards.slice(0, 5).map((s, i) => (
            <StatCard key={i} dense theme={theme} emoji={s.icon} label={s.label} value={s.value} tint={s.color} />
          ))}
        </div>
      )}

      <TabCards dense theme={theme} cols="grid-cols-1 sm:grid-cols-3"
        tabs={[
          { key: 'stats', label: 'Overview', desc: 'Usage snapshot', emoji: '📊', count: stats ? stats.total_conversations : undefined },
          { key: 'tool', label: 'Tool Logs', desc: 'Every AI tool call', emoji: '🔧', count: toolLogs.length },
          { key: 'usage', label: 'Token Usage', desc: 'Tokens & cost per run', emoji: '🔤', count: usageLogs.length },
        ]}
        active={activeTab} onChange={k => setActiveTab(k as 'tool' | 'usage' | 'stats')} />

      {/* Stats Tab */}
      {activeTab === 'stats' && stats && (
        <div className="animate-fadeIn space-y-3.5">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {statCards.map((s, i) => (
              <StatCard key={i} dense theme={theme} emoji={s.icon} label={s.label} value={s.value} tint={s.color} />
            ))}
          </div>

          {stats.admin && (
            <Panel>
              <div className="p-4">
                <SectionTitle emoji="🛡️" title="Admin Overview (All Users)"
                  sub="School-wide AI activity across every account" />
                <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-2.5">
                  {[
                    { label: 'Total Conversations', value: stats.admin.total_conversations_all, emoji: '💬', tint: 'bg-sky-400' },
                    { label: 'Total Tool Calls', value: stats.admin.total_tool_calls_all, emoji: '🔧', tint: 'bg-violet-400' },
                    { label: 'Total Tokens Used', value: stats.admin.total_tokens_all?.toLocaleString(), emoji: '🔤', tint: 'bg-indigo-400' },
                    { label: 'Active Users Today', value: stats.admin.active_users, emoji: '👥', tint: 'bg-emerald-400' },
                  ].map((a, i) => (
                    <StatCard key={i} dense theme={theme} emoji={a.emoji} label={a.label} value={a.value} tint={a.tint} />
                  ))}
                </div>
              </div>
            </Panel>
          )}
        </div>
      )}

      {/* Tool Logs Tab */}
      {activeTab === 'tool' && (
        <div className="animate-fadeIn space-y-3.5">
          <SectionTitle emoji="🔧" title="Tool Logs"
            sub={`${filteredLogs.length} of ${toolLogs.length} tool call${toolLogs.length === 1 ? '' : 's'} · tap a chip to filter`} />

          <Panel className="p-3.5">
            <Chips theme={theme} value={toolFilter} onChange={setToolFilter}
              items={[
                { key: 'all', label: '🌈 All', count: toolLogs.length },
                ...uniqueTools.map(t => ({ key: t, label: t, count: toolLogs.filter(l => l.tool_name === t).length })),
              ]} />
          </Panel>

          <Panel>
            {filteredLogs.length === 0 ? (
              <EmptyState theme={theme} emoji="🔧" title="No tool logs found"
                hint="When the AI agent runs a tool, it will show up right here." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 AI Activity & Audit Log</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th className="w-12">S.N.</Th>
                      <Th>Time</Th>
                      <Th>User</Th>
                      <Th>Tool</Th>
                      <Th>Result</Th>
                      <Th>Message</Th>
                      <Th>Tokens</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLogs.map((log, idx) => (
                      <Tr key={log.id} theme={theme}>
                        <td className="px-3 py-2.5 text-xs text-slate-400">{idx + 1}</td>
                        <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap text-xs">
                          {new Date(log.created_at).toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-700">{log.user_name || log.user}</td>
                        <td className="px-3 py-2.5"><Badge tone="sky">🔧 {log.tool_name}</Badge></td>
                        <td className="px-3 py-2.5">
                          <Badge tone={log.result?.success ? 'emerald' : 'rose'}>
                            {log.result?.success ? '✅ Success' : '❌ Failed'}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 text-slate-600 max-w-xs truncate">{log.result?.message}</td>
                        <td className="px-3 py-2.5 text-slate-500 font-mono">{log.tokens_used}</td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* Usage Logs Tab */}
      {activeTab === 'usage' && (
        <div className="animate-fadeIn space-y-3.5">
          <SectionTitle emoji="🔤" title="Token Usage"
            sub={`${usageLogs.length} run${usageLogs.length === 1 ? '' : 's'} · tokens & estimated cost`} />
          <Panel>
            {usageLogs.length === 0 ? (
              <EmptyState theme={theme} emoji="🔤" title="No usage logs found"
                hint="Token consumption appears here after the AI agent answers a question." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 AI Activity & Audit Log</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th className="w-12">S.N.</Th>
                      <Th>Time</Th>
                      <Th>Provider</Th>
                      <Th>Model</Th>
                      <Th align="right">Prompt</Th>
                      <Th align="right">Completion</Th>
                      <Th align="right">Total</Th>
                      <Th align="right">Est. Cost</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {usageLogs.map((log, idx) => (
                      <Tr key={log.id} theme={theme}>
                        <td className="px-3 py-2.5 text-xs text-slate-400">{idx + 1}</td>
                        <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap text-xs">{new Date(log.created_at).toLocaleString()}</td>
                        <td className="px-3 py-2.5 font-semibold text-slate-700">{log.provider}</td>
                        <td className="px-3 py-2.5 text-slate-600 font-mono text-[11px]">{log.model}</td>
                        <td className="px-3 py-2.5 text-slate-600">{log.prompt_tokens}</td>
                        <td className="px-3 py-2.5 text-slate-600">{log.completion_tokens}</td>
                        <td className="px-3 py-2.5 font-bold text-slate-800">{log.total_tokens}</td>
                        <td className="px-3 py-2.5 text-amber-600 font-mono">${log.cost_estimate?.toFixed(4) || '0.0000' }</td>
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
