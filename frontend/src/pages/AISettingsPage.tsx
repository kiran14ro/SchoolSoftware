import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle, GroupLabel,
  NoticeBar, Field, ToggleRow, LoadingState, Badge,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const API_BASE = '/api/ai';

interface AISettings {
  id: number;
  provider: string;
  api_key: string;
  api_key_masked?: string;
  model: string;
  temperature: number;
  max_tokens: number;
  is_enabled: boolean;
  system_prompt: string;
  custom_endpoint: string;
  rate_limit_per_minute: number;
  enable_homework_ai: boolean;
  enable_exam_ai: boolean;
  enable_attendance_ai: boolean;
  enable_fee_ai: boolean;
  enable_report_ai: boolean;
  enable_document_ai: boolean;
}

const PROVIDERS = [
  { value: 'openai', label: 'OpenAI', hint: 'Paid · needs an API key', models: ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'gpt-3.5-turbo'] },
  { value: 'groq', label: 'Groq', hint: 'Free tier available', models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'mixtral-8x7b-32768'] },
  { value: 'anthropic', label: 'Anthropic', hint: 'Paid · needs an API key', models: ['claude-sonnet-4-20250514', 'claude-3-5-haiku-20241022'] },
  { value: 'ollama', label: 'Ollama (Local)', hint: 'Runs locally · no key needed', models: ['llama3.1', 'mistral', 'codellama'] },
  { value: 'custom', label: 'Custom Provider', hint: 'OpenAI-compatible endpoint', models: [] },
];

const FEATURES = [
  { key: 'enable_homework_ai', label: 'Homework AI', desc: 'Generate & check homework', icon: '📝' },
  { key: 'enable_exam_ai', label: 'Exam AI', desc: 'Question papers & analysis', icon: '📊' },
  { key: 'enable_attendance_ai', label: 'Attendance AI', desc: 'Track & analyze attendance', icon: '📋' },
  { key: 'enable_fee_ai', label: 'Fee AI', desc: 'Fee collection assistance', icon: '💰' },
  { key: 'enable_report_ai', label: 'Report AI', desc: 'Generate reports', icon: '📈' },
  { key: 'enable_document_ai', label: 'Document AI', desc: 'Document analysis (RAG)', icon: '📄' },
];

export default function AISettingsPage() {
  const [settings, setSettings] = useState<AISettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [showApiKey, setShowApiKey] = useState(false);
  const token = localStorage.getItem('access_token');

  const apiCall = async (url: string, options: RequestInit = {}) => {
    const res = await fetch(`${API_BASE}${url}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}`, ...options.headers },
    });
    if (!res.ok) throw new Error(`API error: ${res.status}`);
    return res.json();
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const data = await apiCall('/settings/');
      setSettings(data);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  const saveSettings = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      const data = await apiCall('/settings/', {
        method: 'POST',
        body: JSON.stringify(settings),
      });
      setSettings(data);
      toast.success('AI settings saved!');
    } catch (e: any) { toast.error(e?.message || 'Failed to save settings'); }
    setSaving(false);
  };

  const testConnection = async () => {
    if (!settings) return;
    setTesting(true);
    setTestResult(null);
    try {
      await apiCall('/settings/', {
        method: 'POST',
        body: JSON.stringify(settings),
      });

      const data = await apiCall('/settings/test/', {
        method: 'POST',
        body: JSON.stringify(settings),
      });

      if (data.ok) {
        setTestResult({ success: true, message: `Connected successfully! Model: ${data.model || settings.model}. Response: ${(data.response || '').substring(0, 160)}` });
      } else {
        setTestResult({ success: false, message: data.response || 'Connection failed. Please check provider settings.' });
      }
    } catch (e: any) {
      setTestResult({ success: false, message: e?.message || 'Failed to connect. Check your settings and network.' });
    }
    setTesting(false);
  };

  const autoSetupFreeAI = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      const next = { ...settings, provider: 'auto', model: 'openai', is_enabled: true };
      const data = await apiCall('/settings/', { method: 'POST', body: JSON.stringify(next) });
      setSettings(data);
      toast.success('Automatic Free AI enabled!');
      setTestResult({ success: true, message: 'Auto (Free) AI selected. No API key or payment required.' });
    } catch (e: any) {
      toast.error(e?.message || 'Failed to enable Auto AI');
    }
    setSaving(false);
  };

  if (loading) {
    return (
      <div className="animate-fadeIn space-y-3.5">
        <PageHeader dense theme={theme} emoji="🤖" title="AI Agent Settings"
          subtitle="Configure the AI provider and agent capabilities 💙"
          badge={{ emoji: '⏳', value: '—', label: 'Loading' }} />
        <Panel><LoadingState theme={theme} label="Fetching AI settings…" /></Panel>
      </div>
    );
  }

  if (!settings) return null;

  const selectedProvider = PROVIDERS.find(p => p.value === settings.provider);
  const enabledFeatures = FEATURES.filter(f => (settings as any)[f.key]).length;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="🤖" title="AI Agent Settings"
        subtitle="Configure the AI provider and agent capabilities 💙"
        decor={['✨', '💫', '☁️']}
        badge={{ emoji: settings.is_enabled ? '💚' : '⭕', value: settings.is_enabled ? 'On' : 'Off', label: 'Agent' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="💚" label="AI Agent" value={settings.is_enabled ? 'Active' : 'Disabled'} tint={settings.is_enabled ? 'bg-emerald-400' : 'bg-slate-300'} />
        <StatCard dense theme={theme} emoji="🏢" label="Provider" value={settings.provider || '—'} tint="bg-sky-400" hint={settings.model || 'no model'} />
        <StatCard dense theme={theme} emoji="🌡️" label="Temperature" value={settings.temperature} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="🔢" label="Max Tokens" value={settings.max_tokens} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="⚡" label="Features On" value={`${enabledFeatures}/${FEATURES.length}`} tint="bg-violet-400" />
      </div>

      {!settings.is_enabled && (
        <NoticeBar tone="amber" emoji="⚠️">
          AI Agent is Disabled — enable the toggle below and configure an API key to start using AI features.
        </NoticeBar>
      )}
      {settings.is_enabled && !settings.api_key && (
        <NoticeBar tone="rose" emoji="🔑">
          No API Key Configured — AI is enabled but no API key is set. Add your API key below or set the OPENAI_API_KEY environment variable.
        </NoticeBar>
      )}
      {settings.is_enabled && settings.api_key && (
        <NoticeBar tone="emerald" emoji="✅">
          AI Agent is Active — Provider: {settings.provider} | Model: {settings.model} | Key: {settings.api_key_masked || '****' }
        </NoticeBar>
      )}

      {/* Provider Config */}
      <Panel>
        <div className="p-4">
          <SectionTitle emoji="🔧" title="AI Provider Configuration"
            sub="Pick the brain that powers your school assistant"
            right={
              <div className="flex items-center gap-2">
                <button onClick={autoSetupFreeAI} className={`px-3.5 py-2 rounded-2xl text-[13px] font-bold text-white bg-gradient-to-r ${theme.btn} shadow-sm hover:shadow-md transition-all`}>
                  ✨ Auto Setup Free AI
                </button>
                <label className="flex items-center gap-2 cursor-pointer px-3.5 py-2 bg-white border border-sky-100 rounded-2xl shadow-sm hover:bg-sky-50 transition-colors">
                  <input type="checkbox" checked={settings.is_enabled}
                    onChange={(e) => setSettings({ ...settings, is_enabled: e.target.checked })}
                    className="w-4 h-4 accent-sky-500" />
                  <span className="text-[13px] font-semibold text-slate-600">Enable AI Agent</span>
                </label>
              </div>
            } />
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field label="🏢 Provider" hint={selectedProvider?.hint}>
              <select value={settings.provider}
                onChange={(e) => {
                  const provider = e.target.value;
                  const p = PROVIDERS.find(pr => pr.value === provider);
                  setSettings({ ...settings, provider, model: p?.models[0] || settings.model || '' });
                }}
                className={inp}>
                {PROVIDERS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </Field>
            <Field label="🧠 Model" hint={selectedProvider?.label}>
              <select value={settings.model}
                onChange={(e) => setSettings({ ...settings, model: e.target.value })}
                className={inp}>
                {selectedProvider?.models.map(m => <option key={m} value={m}>{m}</option>)}
                {selectedProvider?.models.length === 0 && <option value={settings.model}>{settings.model}</option>}
              </select>
            </Field>
            {!['auto','pollinations','ollama'].includes(settings.provider) && (
            <div className="md:col-span-2">
              <Field label="🔑 API Key" hint={settings.api_key_masked ? `Current: ${settings.api_key_masked}` : 'Optional for Auto/Free modes. Required for paid providers.'}>
                <div className="relative">
                  <input type={showApiKey ? 'text' : 'password'} value={settings.api_key}
                    onChange={(e) => setSettings({ ...settings, api_key: e.target.value })}
                    placeholder="Enter your API key (leave blank for Auto/Free)"
                    className={`${inp} pr-16`} />
                  <button onClick={() => setShowApiKey(!showApiKey)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 hover:text-sky-600 px-2 py-1 rounded-xl hover:bg-sky-50 transition-colors">
                    {showApiKey ? 'Hide' : 'Show'}
                  </button>
                </div>
              </Field>
            </div>
            )}
            {(settings.provider === 'ollama' || settings.provider === 'custom') && (
              <div className="md:col-span-2">
                <Field label="🔗 Custom Endpoint">
                  <input type="url" value={settings.custom_endpoint}
                    onChange={(e) => setSettings({ ...settings, custom_endpoint: e.target.value })}
                    placeholder="http://localhost:11434/api/chat"
                    className={inp} />
                </Field>
              </div>
            )}
            <Field label={`🌡️ Temperature (${settings.temperature})`} hint="0 = focused · 2 = creative">
              <input type="range" min="0" max="2" step="0.1" value={settings.temperature}
                onChange={(e) => setSettings({ ...settings, temperature: parseFloat(e.target.value) })}
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-sky-500" />
            </Field>
            <Field label="🔢 Max Tokens">
              <input type="number" value={settings.max_tokens}
                onChange={(e) => setSettings({ ...settings, max_tokens: parseInt(e.target.value) })}
                className={inp} />
            </Field>
            <Field label="🚦 Rate Limit (per minute)">
              <input type="number" value={settings.rate_limit_per_minute}
                onChange={(e) => setSettings({ ...settings, rate_limit_per_minute: parseInt(e.target.value) })}
                className={inp} />
            </Field>
          </div>
        </div>
      </Panel>

      {/* Feature Toggles */}
      <Panel>
        <div className="p-4">
          <SectionTitle emoji="⚡" title="AI Features"
            sub={`${enabledFeatures} of ${FEATURES.length} helpers switched on`}
            right={<Badge tone={enabledFeatures === FEATURES.length ? 'emerald' : 'sky'}>{enabledFeatures}/{FEATURES.length} on</Badge>} />
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {FEATURES.map(feat => (
              <div key={feat.key} className={`p-3.5 rounded-2xl border transition-all ${
                (settings as any)[feat.key] ? 'bg-sky-50 border-sky-200' : 'bg-white border-slate-100 hover:border-sky-100'
              }`}>
                <ToggleRow
                  checked={!!(settings as any)[feat.key]}
                  onChange={v => setSettings({ ...settings, [feat.key]: v })}
                  title={`${feat.icon} ${feat.label}`}
                  sub={feat.desc} />
              </div>
            ))}
          </div>
        </div>
      </Panel>

      {/* Save */}
      <div className="flex flex-col gap-3">
        {testResult && (
          <div className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-semibold ${
            testResult.success
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              : 'bg-rose-50 text-rose-700 border border-rose-200'
          }`}>
            <span>{testResult.success ? '✅' : '❌'}</span>
            {testResult.message}
          </div>
        )}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 justify-end">
          <button onClick={autoSetupFreeAI} disabled={saving}
            className="px-5 py-2.5 bg-sky-50 border border-sky-200 text-sky-700 rounded-2xl text-sm font-bold hover:bg-sky-100 transition-all disabled:opacity-50">
            ✨ Use Auto Free AI
          </button>
          <button onClick={testConnection} disabled={testing}
            className="px-5 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-2xl text-sm font-bold hover:bg-slate-50 hover:border-sky-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">
            {testing ? (
              <>
                <span className="w-4 h-4 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
                Testing...
              </>
            ) : <>🔌 Test Connection</> }
          </button>
          <button onClick={saveSettings} disabled={saving}
            className={`px-6 py-2.5 bg-gradient-to-r ${theme.btn} text-white rounded-2xl text-sm font-bold shadow-lg ${theme.btnShadow} hover:shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed`}>
            {saving ? 'Saving...' : '💾 Save Settings' }
          </button>
        </div>
      </div>

      <div className="text-[11px] text-slate-400 text-center">
        <GroupLabel emoji="🧠">Tip: temperature below 1 keeps factual school answers crisp and predictable.</GroupLabel>
      </div>
    </div>
  );
}
