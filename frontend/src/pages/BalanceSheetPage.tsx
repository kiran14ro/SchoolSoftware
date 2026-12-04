import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { accountingReportsApi } from '../api';
import type { BalanceSheet } from '../types';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle,
  LoadingState, EmptyState,
} from '../components/CuteUI';

const theme = THEMES.sky;

interface Group {
  name: string;
  accounts: { code: string; name: string; amount: number }[];
  total: number;
}

const toGroup = (name: string, rows: { code: string; name: string; amount: string }[], total: string): Group => ({
  name,
  accounts: rows.map(r => ({ code: r.code, name: r.name, amount: Number(r.amount || 0) })),
  total: Number(total || 0),
});

const money = (v: number) => `Rs. ${v.toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function BalanceSheetPage() {
  const [report, setReport] = useState<BalanceSheet | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const { data } = await accountingReportsApi.balanceSheet();
        if (alive) setReport(data);
      } catch (err: any) {
        if (alive) toast.error(err?.response?.data?.detail || 'Failed to load balance sheet');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const assets = report ? toGroup('Asset', report.assets, report.total_assets) : null;
  const liabilities = report ? toGroup('Liability', report.liabilities, report.total_liabilities) : null;
  const equity = report ? toGroup('Equity', report.equity, report.total_equity) : null;
  const totalAssets = Number(report?.total_assets || 0);
  const totalLiabilities = Number(report?.total_liabilities || 0);
  const totalEquity = Number(report?.total_equity || 0);
  const totalLiabEquity = Number(report?.total_liabilities_equity || 0);
  const balanced = report?.status === 'Balanced' || Math.abs(totalAssets - totalLiabEquity) < 0.01;

  const handlePrint = () => {
    if (!report) return;
    const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const fmt = (v: number) => v.toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const section = (title: string, rows: { code: string; name: string; amount: string }[], total: string) => `
      <h2>${esc(title)}</h2>
      <table class="cute-table"><thead><tr><th>Code</th><th>Account</th><th class="right">Amount</th></tr></thead>
      <tbody>${rows.map(a => `<tr><td>${esc(a.code)}</td><td>${esc(a.name)}</td><td class="right">${fmt(Number(a.amount || 0))}</td></tr>`).join('')}
      <tr class="total"><td colspan="2"><b>Total ${esc(title)}</b></td><td class="right"><b>${fmt(Number(total || 0))}</b></td></tr></tbody></table>`;
    const html = `<!DOCTYPE html><html><head><title>Balance Sheet</title>
<style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}

  body { font-family: Arial, sans-serif; padding: 20px; color: #1f2937; }
  h1 { font-size: 20px; margin: 0 0 4px; } h2 { font-size: 15px; margin: 16px 0 6px; color: #1e3a8a; }
  .meta { font-size: 12px; color: #6b7280; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
  th, td { border: 1px solid #d1d5db; padding: 6px 8px; font-size: 12px; }
  th { background: #f3f4f6; } td.right { text-align: right; }
  tr.total td { background: #f9fafb; font-weight: 700; }
  .check { margin-top: 12px; font-weight: 700; }
  .ok { color: #059669; } .bad { color: #dc2626; }
  @media print { body { padding: 0; } }
</style></head><body>
  <h1>Balance Sheet</h1>
  <div class="meta">Generated: ${new Date().toLocaleString()}</div>
  ${section('Assets', report.assets, report.total_assets)}
  ${section('Liabilities', report.liabilities, report.total_liabilities)}
  ${section('Equity', report.equity, report.total_equity)}
  <div class="check ${balanced ? 'ok' : 'bad'}">Assets (${fmt(totalAssets)}) ${balanced ? '=' : '≠'} Liabilities + Equity (${fmt(totalLiabEquity)}) ${balanced ? '✓ Balanced' : '✗ Not balanced'}</div>
  <script>window.onload = function(){ window.print(); };</script>
</body></html>`;
    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); }
  };

  if (loading) {
    return <div className="max-w-4xl mx-auto"><Panel><LoadingState theme={theme} label="Loading balance sheet…" /></Panel></div>;
  }

  const renderGroup = (group: Group) => (
    <div className="space-y-1">
      {group.accounts.map((a, i) => (
        <div key={i} className="flex items-center justify-between gap-3 text-xs py-1 border-b border-slate-100">
          <div className="min-w-0">
            <span className="font-mono text-slate-400 mr-2">{a.code}</span>
            <span className="text-slate-700">{a.name}</span>
          </div>
          <span className={`font-mono font-bold ${a.amount < 0 ? 'text-rose-600' : 'text-slate-700'}`}>{money(a.amount)}</span>
        </div>
      ))}
      <div className="flex items-center justify-between pt-1 font-bold text-sm text-slate-800">
        <span>Total {group.name}</span>
        <span className="font-mono">{money(group.total)}</span>
      </div>
    </div>
  );

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader theme={theme} dense emoji="⚖️" decor={['📊', '💼', '✨']}
        title="Balance Sheet"
        subtitle="Assets, liabilities and equity from the posted ledger"
        badge={{ emoji: balanced ? '✅' : '⚠️', value: balanced ? 'Balanced' : 'Check', label: 'Status' }} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <StatCard dense theme={theme} emoji="🏦" label="Total Assets" tint="bg-sky-400"
          value={money(totalAssets)} hint={`${report?.assets.length || 0} accounts`} />
        <StatCard dense theme={theme} emoji="💳" label="Total Liabilities" tint="bg-rose-400"
          value={money(totalLiabilities)} hint={`${report?.liabilities.length || 0} accounts`} />
        <StatCard dense theme={theme} emoji="🏛️" label="Total Equity" tint="bg-emerald-400"
          value={money(totalEquity)} hint={`${report?.equity.length || 0} accounts`} />
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={handlePrint}
          className="rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:shadow-md">
          🖨️ Print Balance Sheet
        </button>
      </div>

      {!assets || (assets.accounts.length === 0 && liabilities?.accounts.length === 0 && equity?.accounts.length === 0) ? (
        <Panel>
          <EmptyState theme={theme} emoji="⚖️" title="No balance sheet data"
            hint="Post some vouchers in the accounting module to generate a balance sheet." />
        </Panel>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <Panel className="p-4">
            <SectionTitle emoji="🏦" title="Assets" sub="What the school owns" />
            <div className="mt-3 space-y-4">
              {assets.accounts.length === 0 ? (
                <EmptyState theme={theme} emoji="🏦" title="No assets" hint="No asset accounts with balances." />
              ) : renderGroup(assets)}
            </div>
            <div className="mt-3 flex items-center justify-between rounded-xl bg-sky-50 px-3 py-2 font-bold text-sky-700">
              <span>Total Assets</span><span className="font-mono">{money(totalAssets)}</span>
            </div>
          </Panel>

          <div className="space-y-3">
            <Panel className="p-4">
              <SectionTitle emoji="💳" title="Liabilities" sub="What the school owes" />
              <div className="mt-3 space-y-4">
                {liabilities?.accounts.length === 0 ? (
                  <EmptyState theme={theme} emoji="💳" title="No liabilities" hint="No liability accounts with balances." />
                ) : liabilities && renderGroup(liabilities)}
              </div>
              <div className="mt-3 flex items-center justify-between rounded-xl bg-rose-50 px-3 py-2 font-bold text-rose-700">
                <span>Total Liabilities</span><span className="font-mono">{money(totalLiabilities)}</span>
              </div>
            </Panel>

            <Panel className="p-4">
              <SectionTitle emoji="🏛️" title="Equity" sub="Capital and current period profit" />
              <div className="mt-3 space-y-4">
                {equity?.accounts.length === 0 ? (
                  <EmptyState theme={theme} emoji="🏛️" title="No equity" hint="No equity accounts with balances." />
                ) : equity && renderGroup(equity)}
              </div>
              <div className="mt-3 flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 font-bold text-emerald-700">
                <span>Total Equity</span><span className="font-mono">{money(totalEquity)}</span>
              </div>
            </Panel>

            <Panel className="p-4">
              <div className={`flex items-center justify-between rounded-xl px-3 py-2.5 font-bold ${balanced ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                <span>Assets = Liabilities + Equity</span>
                <span className="font-mono">
                  {money(totalAssets)} {balanced ? '=' : '≠'} {money(totalLiabEquity)} {balanced ? '✓' : '✗'}
                </span>
              </div>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
