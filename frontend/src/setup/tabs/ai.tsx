import { useState, useEffect, useCallback } from 'react';
import { aiAgentApi } from '../../api';
import toast from 'react-hot-toast';
import {
  THEMES, type Theme, themeInputCls, Panel, SectionTitle, StatCard, Chips,
  NoticeBar, LoadingState, Badge,
} from '../../components/CuteUI';
import CuteDataTable, { type CuteColumn } from '../../components/CuteDataTable';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

/* ======================== AI AUTO PROVIDER SETUP ======================== */
export function AIProviderAutoSetup() {
  const [settings, setSettings] = useState<any>(null);
  const [status, setStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const providers = [
    { id: 'auto', name: 'Auto (Free)', icon: '✨', color: 'from-sky-400 to-indigo-500', model: 'openai', keyRequired: false, free: true, desc: 'Automatic free AI. No API key, no payment. Best default.' },
    { id: 'pollinations', name: 'Pollinations', icon: '🌼', color: 'from-emerald-400 to-teal-500', model: 'openai', keyRequired: false, free: true, desc: 'Free cloud AI fallback. No key required.' },
    { id: 'ollama', name: 'Ollama (Local)', icon: '🦙', color: 'from-amber-400 to-orange-500', model: 'llama3.1', keyRequired: false, free: true, desc: 'Local free AI on your Mac/PC. Private and offline-capable.' },
    { id: 'gemini', name: 'Google Gemini', icon: '🔷', color: 'from-blue-400 to-cyan-500', model: 'gemini-2.0-flash', keyRequired: true, free: false, desc: 'Use your own Gemini API key (optional).' },
    { id: 'groq', name: 'Groq', icon: '⚡', color: 'from-violet-400 to-purple-500', model: 'llama-3.3-70b-versatile', keyRequired: true, free: false, desc: 'Fast inference with your own Groq key (optional).' },
    { id: 'openai', name: 'OpenAI', icon: '🤖', color: 'from-slate-500 to-slate-700', model: 'gpt-4o-mini', keyRequired: true, free: false, desc: 'Use your own OpenAI key (optional).' },
  ];

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, stRes] = await Promise.all([
        aiAgentApi.settings(),
        fetch('/api/ai/settings/status/', { headers: { Authorization: `Bearer ${localStorage.getItem('access_token')}` } }).then(r => r.ok ? r.json() : null).catch(() => null),
      ]);
      setSettings(sRes.data);
      setStatus(stRes);
    } catch (e) {
      console.error(e);
      toast.error('Failed to load AI settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const selectProvider = (providerId: string) => {
    const p = providers.find(x => x.id === providerId);
    if (!p) return;
    setSettings((prev: any) => ({ ...prev, provider: providerId, model: p.model, is_enabled: true }));
    setTestResult(null);
  };

  const save = async (nextSettings?: any) => {
    const payload = nextSettings || settings;
    if (!payload) return;
    setSaving(true);
    try {
      const res = await aiAgentApi.updateSettings(payload);
      setSettings(res.data);
      const st = await fetch('/api/ai/settings/status/', { headers: { Authorization: `Bearer ${localStorage.getItem('access_token')}` } }).then(r => r.ok ? r.json() : null).catch(() => null);
      setStatus(st);
      toast.success('AI setup saved');
    } catch (e: any) {
      toast.error(e?.message || 'Failed to save AI setup');
    } finally {
      setSaving(false);
    }
  };

  const autoConfigure = async () => {
    const next = { ...(settings || {}), provider: 'auto', model: 'openai', is_enabled: true };
    setSettings(next);
    await save(next);
    await testConnection(next);
  };

  const testConnection = async (nextSettings?: any) => {
    const payload = nextSettings || settings;
    if (!payload) return;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/ai/settings/test/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('access_token')}` },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.ok) {
        setTestResult({ ok: true, msg: `Connected: ${data.model || payload.model}. ${(data.response || '').slice(0, 120)}` });
        toast.success('AI connection successful');
      } else {
        setTestResult({ ok: false, msg: data.response || 'Connection failed' });
      }
    } catch (e: any) {
      setTestResult({ ok: false, msg: e?.message || 'Connection failed' });
    } finally {
      setTesting(false);
    }
  };

  if (loading) return <Panel><LoadingState theme={theme} label="Loading AI setup…" /></Panel>;

  const activeProvider = settings?.provider || 'auto';
  const activeMeta = providers.find(p => p.id === activeProvider) || providers[0];
  const freeMode = ['auto', 'pollinations', 'ollama'].includes(activeProvider);

  return (
    <div className="space-y-3.5">
      <Panel>
        <div className="p-4 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3.5">
            <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${theme.icon} flex items-center justify-center text-2xl shadow-sm`}>🤖</div>
            <div>
              <h3 className="text-base font-bold text-slate-800 font-heading">✨ Automatic Free AI Setup</h3>
              <p className="text-xs text-slate-400 mt-0.5">No payment required. Default mode uses free AI automatically and can answer software-related questions.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={autoConfigure} disabled={saving || testing}
              className={`flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r ${theme.btn} text-white rounded-2xl text-sm font-bold shadow-lg ${theme.btnShadow} hover:shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:scale-100`}>
              {(saving || testing) ? <><span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Working...</> : <>⚡ Auto-Configure Free AI</>}
            </button>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="💚" label="Status" value={settings?.is_enabled ? 'Enabled' : 'Disabled'} tint={settings?.is_enabled ? 'bg-emerald-400' : 'bg-slate-300'} />
        <StatCard dense theme={theme} emoji="🧠" label="Provider" value={activeMeta.name} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="🆓" label="Cost" value={freeMode ? 'Free' : 'Key-based'} tint={freeMode ? 'bg-emerald-400' : 'bg-amber-400'} />
        <StatCard dense theme={theme} emoji="🔑" label="API Key" value={status?.has_api_key ? 'Configured' : 'Not needed'} tint={status?.has_api_key ? 'bg-indigo-400' : 'bg-slate-300'} />
      </div>

      {testResult && <NoticeBar tone={testResult.ok ? 'emerald' : 'rose'} emoji={testResult.ok ? '✅' : '❌'}>{testResult.msg}</NoticeBar>}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {providers.map(p => {
          const active = activeProvider === p.id;
          return (
            <div key={p.id} onClick={() => selectProvider(p.id)}
              className={`relative rounded-2xl border-2 overflow-hidden transition-all duration-300 cursor-pointer ${active ? 'border-sky-300 shadow-lg shadow-sky-100/60 ring-2 ring-sky-100' : 'border-slate-100 bg-white/80 hover:border-sky-200 hover:shadow-md'}`}>
              <div className={`bg-gradient-to-r ${p.color} px-4 py-3 relative overflow-hidden`}>
                <div className="absolute -top-4 -right-4 w-16 h-16 bg-white/10 rounded-full blur-xl" />
                <div className="relative z-10 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xl">{p.icon}</span>
                    <div>
                      <h4 className="font-bold text-white text-sm">{p.name}</h4>
                      <p className="text-white/75 text-[10px]">{p.model}</p>
                    </div>
                  </div>
                  {p.free ? <span className="px-2 py-0.5 bg-white/20 text-white text-[9px] font-bold rounded-full border border-white/30 uppercase">Free</span>
                    : <span className="px-2 py-0.5 bg-white/20 text-white text-[9px] font-bold rounded-full border border-white/30 uppercase">Optional</span>}
                </div>
              </div>
              <div className="bg-white/80 p-4">
                <p className="text-xs text-slate-500 mb-3">{p.desc}</p>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone={p.free ? 'emerald' : 'slate'}>{p.free ? 'No payment' : 'Needs key'}</Badge>
                  {active && <Badge tone="sky">✅ Selected</Badge>}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <Panel>
        <div className="p-4 space-y-3">
          <SectionTitle emoji="⚙️" title="Provider Settings" sub="Auto (Free) is recommended. Paid keys are optional." />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">Model</label>
              <input className={inp} value={settings?.model || ''} onChange={e => setSettings({ ...settings, model: e.target.value })} placeholder="Model name" />
            </div>
            {!freeMode && (
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">API Key (optional for free modes)</label>
                <input className={inp} type="password" value={settings?.api_key || ''} onChange={e => setSettings({ ...settings, api_key: e.target.value })} placeholder="Enter provider API key" />
              </div>
            )}
            {(activeProvider === 'ollama' || activeProvider === 'custom') && (
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-slate-500 mb-1">Custom Endpoint</label>
                <input className={inp} value={settings?.custom_endpoint || ''} onChange={e => setSettings({ ...settings, custom_endpoint: e.target.value })} placeholder={activeProvider === 'ollama' ? 'http://localhost:11434/api/chat' : 'https://...'} />
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => save()} disabled={saving} className={`px-5 py-2.5 rounded-2xl text-sm font-bold text-white bg-gradient-to-r ${theme.btn} shadow-lg ${theme.btnShadow} disabled:opacity-50`}>{saving ? 'Saving...' : '💾 Save AI Setup'}</button>
            <button onClick={() => testConnection()} disabled={testing} className="px-5 py-2.5 rounded-2xl text-sm font-bold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50">{testing ? 'Testing...' : '🔌 Test Connection'}</button>
            <button onClick={autoConfigure} disabled={saving || testing} className="px-5 py-2.5 rounded-2xl text-sm font-bold bg-sky-50 border border-sky-200 text-sky-700 hover:bg-sky-100 disabled:opacity-50">✨ Auto Free AI</button>
          </div>
          <p className="text-[11px] text-slate-400">Auto (Free) uses free providers automatically. If internet is unavailable, install Ollama for local free AI.</p>
        </div>
      </Panel>
    </div>
  );
}

/* ======================== AI FEATURE CATALOG ======================== */
/** Maps to the `enable_*_ai` flags on the backend AISettings model. */
export const AI_FEATURE_GROUPS = [
  {
    label: 'Academic AI',
    icon: '🎓',
    desc: 'Learning & assessment',
    features: [
      { key: 'enable_homework_ai', label: 'Homework AI', desc: 'Generate & check homework', icon: '📝' },
      { key: 'enable_exam_ai', label: 'Exam AI', desc: 'Question papers & analysis', icon: '📊' },
      { key: 'enable_lesson_plan_ai', label: 'Lesson Plan AI', desc: 'Auto lesson planning', icon: '📋' },
      { key: 'enable_report_card_ai', label: 'Report Card AI', desc: 'Generate report cards', icon: '📈' },
      { key: 'enable_performance_ai', label: 'Performance AI', desc: 'Student performance analytics', icon: '🎯' },
    ],
  },
  {
    label: 'Operations AI',
    icon: '⚙️',
    desc: 'Daily operations',
    features: [
      { key: 'enable_attendance_ai', label: 'Attendance AI', desc: 'Track & analyze attendance', icon: '📅' },
      { key: 'enable_timetable_ai', label: 'Timetable AI', desc: 'Smart timetable generation', icon: '🗓️' },
      { key: 'enable_substitute_ai', label: 'Substitute AI', desc: 'Auto substitute teacher allocation', icon: '🔄' },
      { key: 'enable_discipline_ai', label: 'Discipline AI', desc: 'Behavior tracking & alerts', icon: '🛡️' },
    ],
  },
  {
    label: 'Finance AI',
    icon: '💰',
    desc: 'Fee & financial',
    features: [
      { key: 'enable_fee_ai', label: 'Fee AI', desc: 'Fee collection assistance', icon: '💵' },
      { key: 'enable_fee_collection_ai', label: 'Fee Collection AI', desc: 'Smart payment reminders', icon: '🔔' },
    ],
  },
  {
    label: 'Communication AI',
    icon: '📡',
    desc: 'Parent & student comms',
    features: [
      { key: 'enable_parent_comm_ai', label: 'Parent Communication AI', desc: 'Auto-draft parent messages', icon: '👨‍👩‍👧' },
      { key: 'enable_report_ai', label: 'Report AI', desc: 'Generate reports', icon: '📄' },
    ],
  },
  {
    label: 'Resource AI',
    icon: '📦',
    desc: 'Inventory & resources',
    features: [
      { key: 'enable_document_ai', label: 'Document AI', desc: 'Document analysis (RAG)', icon: '📄' },
      { key: 'enable_library_ai', label: 'Library AI', desc: 'Library management assistance', icon: '📚' },
      { key: 'enable_inventory_ai', label: 'Inventory AI', desc: 'Stock & inventory tracking', icon: '📦' },
      { key: 'enable_admission_ai', label: 'Admission AI', desc: 'Smart admission assistance', icon: '🎓' },
      { key: 'enable_transport_ai', label: 'Transport AI', desc: 'Route & transport optimization', icon: '🚌' },
      { key: 'enable_hostel_ai', label: 'Hostel AI', desc: 'Hostel management assistance', icon: '🏫' },
    ],
  },
];

/* ======================== AI FEATURES TAB ======================== */
export function AIFeaturesTab() {
  const [settings, setSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    aiAgentApi.settings()
      .then(r => setSettings(r.data))
      .catch(err => {
        console.error('Failed to load AI settings:', err);
        toast.error('Failed to load AI settings');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const allKeys = AI_FEATURE_GROUPS.flatMap(g => g.features.map(f => f.key));
  const enabledCount = allKeys.filter(k => settings?.[k]).length;

  const toggle = async (key: string) => {
    if (!settings || savingKey) return;
    const next = !settings[key];
    setSettings((prev: any) => ({ ...prev, [key]: next }));
    setSavingKey(key);
    try {
      const res = await aiAgentApi.updateSettings({ [key]: next });
      const saved = res?.data?.[key];
      setSettings((prev: any) => ({ ...prev, [key]: typeof saved === 'boolean' ? saved : next }));
    } catch (err) {
      console.error('Failed to save AI feature:', err);
      setSettings((prev: any) => ({ ...prev, [key]: !next }));
      toast.error('Failed to save feature');
    } finally {
      setSavingKey(null);
    }
  };

  if (loading) return (
    <Panel><LoadingState theme={theme} label="Loading AI features…" /></Panel>
  );

  return (
    <div className="space-y-3.5">
      <Panel>
        <div className="p-4 flex items-center gap-3.5 flex-wrap">
          <div className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${theme.icon} flex items-center justify-center text-xl shadow-sm`}>
            ⚡
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-base font-bold text-slate-800 font-heading">AI Features</h3>
            <p className="text-xs text-slate-400 mt-0.5">{enabledCount}/{allKeys.length} features on · saved to the server instantly</p>
          </div>
          <Badge tone="sky">{Math.round((enabledCount / Math.max(allKeys.length, 1)) * 100)}% on</Badge>
        </div>
      </Panel>

      {AI_FEATURE_GROUPS.map(group => (
        <Panel key={group.label}>
          <div className="px-4 py-3 flex items-center gap-3 bg-gradient-to-r from-sky-50 to-indigo-50/50 border-b border-sky-100/60">
            <div className={`w-9 h-9 rounded-2xl bg-gradient-to-br ${theme.icon} flex items-center justify-center text-base shrink-0`}>
              {group.icon}
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-bold text-slate-700">{group.label}</h4>
              <p className="text-[10px] text-slate-400">{group.desc}</p>
            </div>
            <span className="ml-auto"><Badge tone={group.features.filter(f => settings?.[f.key]).length === group.features.length ? 'emerald' : 'sky'}>
              {group.features.filter(f => settings?.[f.key]).length}/{group.features.length}
            </Badge></span>
          </div>
          <div className="divide-y divide-slate-50">
            {group.features.map(f => {
              const on = !!settings?.[f.key];
              const busy = savingKey === f.key;
              return (
                <div key={f.key} className="flex items-center justify-between px-4 py-3.5 hover:bg-sky-50/40 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shadow-sm ${on ? `bg-gradient-to-br ${theme.btn} shadow-sky-200/60` : 'bg-slate-100'}`}>
                      <span className={`text-lg ${on ? '' : 'opacity-60'}`}>{f.icon}</span>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-800">{f.label}</p>
                      <p className="text-[11px] text-slate-400">{f.desc}</p>
                    </div>
                  </div>
                  <button onClick={() => toggle(f.key)} disabled={busy}
                    className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors disabled:opacity-60 ${on ? `bg-gradient-to-r ${theme.btn}` : 'bg-slate-300'}`}>
                    <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${on ? 'translate-x-6' : 'translate-x-1'}`} />
                  </button>
                </div>
              );
            })}
          </div>
        </Panel>
      ))}
    </div>
  );
}

/* ======================== AI PERMISSIONS TAB ======================== */
export function AIPermissionsTab() {
  const [settings, setSettings] = useState<any>(null);
  const [agents, setAgents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [agentTab, setAgentTab] = useState<'features' | 'agents'>('features');

  useEffect(() => {
    Promise.all([
      aiAgentApi.settings().catch(() => ({ data: null })),
      aiAgentApi.agents().catch(() => ({ data: { results: [] } })),
    ]).then(([sRes, aRes]) => {
      setSettings(sRes.data);
      setAgents(aRes.data?.results || []);
    }).finally(() => setLoading(false));
  }, []);

  const toggleFeature = (key: string) => {
    if (!settings) return;
    setSettings((prev: any) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleAgent = (id: number, field: string) => {
    setAgents(prev => prev.map(a => a.id === id ? { ...a, [field]: !a[field] } : a));
  };

  const saveSettings = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      await aiAgentApi.updateSettings(settings);
      for (const agent of agents) {
        await fetch(`/api/ai/agents/${agent.id}/`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('access_token')}` },
          body: JSON.stringify({ is_enabled: agent.is_enabled, requires_approval: agent.requires_approval }),
        });
      }
      toast.success('AI permissions saved!');
    } catch { toast.error('Failed to save'); }
    setSaving(false);
  };

  const allFeatureKeys = AI_FEATURE_GROUPS.flatMap(g => g.features.map(f => f.key));
  const enabledCount = allFeatureKeys.filter(k => settings?.[k]).length;

  const agentColumns: CuteColumn[] = [
    { key: 'name', label: 'Agent', emoji: '🤖' },
    { key: 'agent_type', label: 'Type', render: (v: any) => v ? String(v).replace(/_/g, ' ') : '—' },
    { key: 'description', label: 'Description' },
    { key: 'is_enabled', label: 'Status', type: 'status' },
  ];

  if (loading) return (
    <Panel><LoadingState theme={theme} label="Loading permissions…" /></Panel>
  );

  return (
    <div className="space-y-3.5">
      {/* Header */}
      <Panel>
        <div className="p-4 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${theme.icon} flex items-center justify-center text-xl shadow-sm`}>
              🔐
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800 font-heading">AI Permissions</h3>
              <p className="text-xs text-slate-400 mt-0.5">{enabledCount}/{allFeatureKeys.length} features enabled</p>
            </div>
          </div>
          <button onClick={saveSettings} disabled={saving}
            className={`flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r ${theme.btn} text-white rounded-2xl text-sm font-bold shadow-lg ${theme.btnShadow} hover:shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-50`}>
            {saving ? <><span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Saving...</> : <>💾 Save All</>}
          </button>
        </div>
      </Panel>

      {/* Sub-tabs */}
      <Chips theme={theme} value={agentTab} onChange={k => setAgentTab(k as 'features' | 'agents')}
        items={[
          { key: 'features', label: '⚡ Feature Permissions', count: enabledCount },
          { key: 'agents', label: '🤖 Agent Permissions', count: agents.filter(a => a.is_enabled).length },
        ]} />

      {/* Feature Permissions */}
      {agentTab === 'features' && (
        <div className="space-y-3.5">
          {AI_FEATURE_GROUPS.map(group => (
            <Panel key={group.label}>
              <div className="px-4 py-3 flex items-center gap-3 bg-gradient-to-r from-sky-50 to-indigo-50/50 border-b border-sky-100/60">
                <div className={`w-9 h-9 rounded-2xl bg-gradient-to-br ${theme.icon} flex items-center justify-center text-base shrink-0`}>
                  {group.icon}
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-slate-700">{group.label}</h4>
                  <p className="text-[10px] text-slate-400">{group.desc}</p>
                </div>
                <span className="ml-auto"><Badge tone={group.features.filter(f => settings?.[f.key]).length === group.features.length ? 'emerald' : 'sky'}>
                  {group.features.filter(f => settings?.[f.key]).length}/{group.features.length}
                </Badge></span>
              </div>
              <div className="divide-y divide-slate-50">
                {group.features.map(f => (
                  <div key={f.key} className="flex items-center justify-between px-4 py-3 hover:bg-sky-50/40 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-2xl flex items-center justify-center shadow-sm ${settings?.[f.key] ? `bg-gradient-to-br ${theme.btn} shadow-sky-200/60` : 'bg-slate-100'}`}>
                        <span className={`text-base ${settings?.[f.key] ? '' : 'opacity-60'}`}>{f.icon}</span>
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-700">{f.label}</p>
                        <p className="text-[10px] text-slate-400">{f.desc}</p>
                      </div>
                    </div>
                    <button onClick={() => toggleFeature(f.key)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${settings?.[f.key] ? `bg-gradient-to-r ${theme.btn}` : 'bg-slate-300'}`}>
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${settings?.[f.key] ? 'translate-x-6' : 'translate-x-1'}`} />
                    </button>
                  </div>
                ))}
              </div>
            </Panel>
          ))}
        </div>
      )}

      {/* Agent Permissions */}
      {agentTab === 'agents' && (
        <CuteDataTable
          title="Agent Permissions"
          subtitle="Enable agents and decide which ones need approval"
          icon="🤖"
          theme={theme}
          rows={agents}
          columns={agentColumns}
          searchKeys={['name', 'agent_type', 'description']}
          searchPlaceholder="Search agents…"
          loading={loading}
          emptyHint="Agents will appear here once the AI agent system is fully set up."
          extraActions={(agent: any) => (
            <>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-slate-400 font-medium">Enabled</span>
                <button onClick={() => toggleAgent(agent.id, 'is_enabled')}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${agent.is_enabled ? `bg-gradient-to-r ${theme.btn}` : 'bg-slate-300'}`}>
                  <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${agent.is_enabled ? 'translate-x-[18px]' : 'translate-x-1'}`} />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-slate-400 font-medium">Needs Approval</span>
                <button onClick={() => toggleAgent(agent.id, 'requires_approval')}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${agent.requires_approval ? 'bg-gradient-to-r from-amber-400 to-orange-400' : 'bg-slate-300'}`}>
                  <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${agent.requires_approval ? 'translate-x-[18px]' : 'translate-x-1'}`} />
                </button>
              </div>
            </>
          )}
        />
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="⚡" label="Features On" value={enabledCount} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="🤖" label="Agents Active" value={agents.filter(a => a.is_enabled).length} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="✋" label="Need Approval" value={agents.filter(a => a.requires_approval).length} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="⭕" label="Disabled" value={agents.filter(a => !a.is_enabled).length} tint="bg-rose-400" />
      </div>
    </div>
  );
}
