import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/client';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr, Badge, Money,
  LoadingState, EmptyState, Field, themeInputCls,
} from '../components/CuteUI';

const theme = THEMES.sky;

type Gateway = {
  id: number; gateway: string; gateway_display: string; is_active: boolean;
  is_test_mode: boolean; commission_pct: string;
};
type Txn = {
  id: number; gateway: string; gateway_display: string; status: string;
  status_display: string; student_name: string; amount: string; net_amount?: string;
  created_at: string; transaction_id: string;
};

const STATUS_TONE: Record<string, 'emerald' | 'amber' | 'rose' | 'slate'> = {
  success: 'emerald', pending: 'amber', failed: 'rose', cancelled: 'slate', refunded: 'slate',
};

export default function OnlinePaymentsPage() {
  const [gateways, setGateways] = useState<Gateway[]>([]);
  const [txns, setTxns] = useState<Txn[]>([]);
  const [loading, setLoading] = useState(true);
  const [gatewayFilter, setGatewayFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = { page_size: '1000' };
      if (gatewayFilter) params.gateway = gatewayFilter;
      if (statusFilter) params.status = statusFilter;
      const [g, t] = await Promise.all([
        api.get('/payments/gateway-configs/', { params: { page_size: '1000' } }),
        api.get('/payments/online-transactions/', { params }),
      ]);
      setGateways(g.data.results || []);
      setTxns(t.data.results || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to load online payments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [gatewayFilter, statusFilter]);

  const toggleGateway = async (g: Gateway) => {
    try {
      await api.patch(`/payments/gateway-configs/${g.id}/`, { is_active: !g.is_active });
      setGateways(prev => prev.map(x => x.id === g.id ? { ...x, is_active: !x.is_active } : x));
      toast.success(`${g.gateway_display} ${g.is_active ? 'disabled' : 'enabled'}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to update gateway');
    }
  };

  const stats = useMemo(() => {
    const net = (t: Txn) => Number(t.net_amount ?? t.amount ?? 0);
    const live = txns.filter(t => !['failed', 'cancelled', 'refunded'].includes(t.status));
    const success = txns.filter(t => t.status === 'success');
    const pending = txns.filter(t => t.status === 'pending');
    return {
      total: live.reduce((s, t) => s + net(t), 0),
      successAmount: success.reduce((s, t) => s + net(t), 0),
      pendingAmount: pending.reduce((s, t) => s + net(t), 0),
      successRate: txns.length ? Math.round((success.length / txns.length) * 1000) / 10 : 0,
      activeGateways: gateways.filter(g => g.is_active).length,
    };
  }, [txns, gateways]);

  const money = (v: number) => `Rs. ${v.toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="💳" title="Online Payments"
        subtitle="Payment gateways & transactions — quick, clean and happy 💙"
        badge={{ emoji: '🔌', value: stats.activeGateways, label: 'Active Gateways' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="💳" label="Total Online Payments" value={money(stats.total)} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="✅" label="Successful" value={money(stats.successAmount)} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="🎯" label="Success Rate" value={`${stats.successRate}%`} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="⏳" label="Pending" value={money(stats.pendingAmount)} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="🧾" label="Transactions" value={txns.length} tint="bg-violet-400" />
      </div>

      <SectionTitle emoji="🏦" title="Payment Gateways"
        sub="Configured gateways — click to enable or disable a collection channel" />

      <Panel>
        {loading ? <LoadingState label="Loading gateways..." /> : gateways.length === 0 ? (
          <EmptyState theme={theme} emoji="🏦" title="No gateways configured" hint="Add a payment gateway configuration to start accepting online payments." />
        ) : (
          <div className="p-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {gateways.map(g => (
              <button key={g.id} onClick={() => toggleGateway(g)}
                className={`rounded-2xl border p-4 text-center transition-all ${
                  g.is_active ? 'bg-emerald-50 border-emerald-200 shadow-sm' : 'bg-white/60 border-transparent hover:border-slate-200'}`}>
                <p className="font-bold text-slate-700 text-sm truncate">{g.gateway_display}</p>
                <p className={`text-[11px] mt-1 font-semibold ${g.is_active ? 'text-emerald-600' : 'text-slate-400'}`}>
                  {g.is_active ? '● Active' : '○ Inactive'}
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">{g.is_test_mode ? 'Test mode' : 'Live'} · {g.commission_pct}% fee</p>
              </button>
            ))}
          </div>
        )}
      </Panel>

      <Panel>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Gateway">
            <select value={gatewayFilter} onChange={e => setGatewayFilter(e.target.value)} className={`${themeInputCls(theme)} w-full`}>
              <option value="">All gateways</option>
              {gateways.map(g => <option key={g.id} value={g.gateway}>{g.gateway_display}</option>)}
            </select>
          </Field>
          <Field label="Status">
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={`${themeInputCls(theme)} w-full`}>
              <option value="">All statuses</option>
              <option value="success">Success</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
              <option value="cancelled">Cancelled</option>
              <option value="refunded">Refunded</option>
            </select>
          </Field>
        </div>
      </Panel>

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 flex-wrap">
          <SectionTitle emoji="🧾" title="Recent Transactions"
            sub={`${txns.length} gateway transactions`} />
          <Badge tone="sky">Live feed</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Online Payments</caption>
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr>
                <Th>#</Th>
                <Th>Method</Th>
                <Th>Student</Th>
                <Th align="right">Amount</Th>
                <Th>Date</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {txns.length === 0 ? (
                <tr><td colSpan={6} className="px-3 py-8 text-center text-slate-400 text-xs">No online transactions recorded yet.</td></tr>
              ) : txns.map((t, idx) => (
                <Tr key={t.id} theme={theme}>
                  <td className="px-3 py-2.5 text-xs font-mono text-slate-400">{String(idx + 1).padStart(2, '0')}</td>
                  <td className="px-3 py-2.5 font-bold text-slate-700">{t.gateway_display || t.gateway}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-600">{t.student_name || '—'}</td>
                  <td className="px-3 py-2.5 text-right"><Money value={Number(t.net_amount ?? t.amount ?? 0)} tone="emerald" strong /></td>
                  <td className="px-3 py-2.5 text-xs text-slate-500 font-mono whitespace-nowrap">{t.created_at?.slice(0, 10)}</td>
                  <td className="px-3 py-2.5"><Badge tone={STATUS_TONE[t.status] || 'slate'}>{t.status_display || t.status}</Badge></td>
                </Tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
