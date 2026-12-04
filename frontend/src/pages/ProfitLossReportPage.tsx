import { useEffect, useState } from 'react';
import NepaliDateField from '../components/NepaliDateField';
import { accountingReportsApi } from '../api';
import type { IncomeStatement } from '../types';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  LoadingState, EmptyState, Money, Field,
} from '../components/CuteUI';

const fmt = (v: any) => `Rs. ${Number(v || 0).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function ProfitLossReportPage() {
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<IncomeStatement | null>(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [fromBs, setFromBs] = useState('');
  const [toBs, setToBs] = useState('');

  const load = async () => {
    setLoading(true);
    const params: Record<string, string> = {};
    if (fromDate) params.from_date = fromDate;
    if (toDate) params.to_date = toDate;
    try {
      const { data } = await accountingReportsApi.incomeStatement(params);
      setReport(data);
    } catch {
      setReport(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [fromDate, toDate]);

  const incomeRows = report?.income || [];
  const expenseRows = report?.expenses || [];
  const totalIncome = Number(report?.total_income || 0);
  const totalExpense = Number(report?.total_expense || 0);
  const net = Number(report?.net_profit || 0);
  const isProfit = net >= 0;

  const printReport = () => {
    if (!report) return;
    const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const incomeBody = incomeRows.map(r => `<tr><td>${esc(r.name)}</td><td style="text-align:right">${fmt(r.total)}</td></tr>`).join('');
    const expenseBody = expenseRows.map(r => `<tr><td>${esc(r.name)}</td><td style="text-align:right">${fmt(r.total)}</td></tr>`).join('');
    const html = `<!doctype html><html><head><title>Profit & Loss Report</title><style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}

      body{font-family:system-ui,sans-serif;margin:24px;color:#0f172a}h1{margin:0}.muted{color:#64748b;font-size:12px;margin:4px 0 16px}
      .cards{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:16px}.card{border:1px solid #e2e8f0;border-radius:12px;padding:10px;background:#f8fafc}
      .label{font-size:11px;color:#64748b;font-weight:700;text-transform:uppercase}.value{font-size:15px;font-weight:800;margin-top:2px}
      .profit{color:#059669}.loss{color:#dc2626}
      table{width:100%;border-collapse:collapse;margin-bottom:16px}th,td{border:1px solid #e2e8f0;padding:8px;font-size:12px}th{background:#f1f5f9;text-align:left}
      .section{font-size:14px;font-weight:800;margin:16px 0 8px}.actions{margin-bottom:16px}@media print{.actions{display:none}body{margin:.5in}}
      button{padding:10px 16px;border:0;border-radius:10px;background:#0ea5e9;color:#fff;font-weight:700}
    </style></head><body><div class="actions"><button onclick="window.print()">🖨️ Print</button></div>
      <h1>Profit & Loss Report</h1><div class="muted">From posted accounting vouchers for the running fiscal year. Cancelled vouchers are excluded.</div>
      <div class="cards">
        <div class="card"><div class="label">Total Income</div><div class="value profit">${fmt(totalIncome)}</div></div>
        <div class="card"><div class="label">Total Expense</div><div class="value loss">${fmt(totalExpense)}</div></div>
        <div class="card"><div class="label">Net ${isProfit ? 'Profit' : 'Loss'}</div><div class="value ${isProfit ? 'profit' : 'loss'}">${fmt(Math.abs(net))}</div></div>
        <div class="card"><div class="label">Status</div><div class="value ${isProfit ? 'profit' : 'loss'}">${isProfit ? 'PROFIT' : 'LOSS'}</div></div>
      </div>
      <div class="section">Income Breakdown</div>
      <table class="cute-table"><thead><tr><th>Account</th><th style="text-align:right">Amount</th></tr></thead><tbody>${incomeBody || '<tr><td colspan="2">No income accounts with balances</td></tr>'}<tr><th>Total Income</th><th style="text-align:right">${fmt(totalIncome)}</th></tr></tbody></table>
      <div class="section">Expense Breakdown</div>
      <table class="cute-table"><thead><tr><th>Account</th><th style="text-align:right">Amount</th></tr></thead><tbody>${expenseBody || '<tr><td colspan="2">No expense accounts with balances</td></tr>'}<tr><th>Total Expense</th><th style="text-align:right">${fmt(totalExpense)}</th></tr></tbody></table>
      <script>setTimeout(()=>{try{window.print()}catch(e){}},300)</script></body></html>`;
    const w = window.open('', '_blank'); if (!w) return alert('Popup blocked.'); w.document.write(html); w.document.close();
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji={isProfit ? '📈' : '📉'} title="Profit & Loss Report"
        subtitle="Live income vs expense from posted vouchers"
        badge={{ emoji: isProfit ? '✅' : '⚠️', value: fmt(Math.abs(net)), label: isProfit ? 'Net Profit' : 'Net Loss' }} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Total Income" value={fmt(totalIncome)} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="💸" label="Total Expense" value={fmt(totalExpense)} tint="bg-rose-400" />
        <StatCard dense theme={THEMES.sky} emoji={isProfit ? '📈' : '📉'} label={isProfit ? 'Net Profit' : 'Net Loss'} value={fmt(Math.abs(net))} tint={isProfit ? 'bg-sky-400' : 'bg-amber-400'} />
        <StatCard dense theme={THEMES.sky} emoji={isProfit ? '✅' : '⚠️'} label="Status" value={isProfit ? 'Profit' : 'Loss'} tint={isProfit ? 'bg-indigo-400' : 'bg-orange-400'} />
      </div>

      <Panel>
        <div className="p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <Field label="From Date (BS)"><NepaliDateField value={fromBs} onChange={setFromBs} onAdChange={setFromDate} placeholder="YYYY-MM-DD" className="w-full" /></Field>
          <Field label="To Date (BS)"><NepaliDateField value={toBs} onChange={setToBs} onAdChange={setToDate} placeholder="YYYY-MM-DD" className="w-full" /></Field>
          <div className="flex gap-2 md:col-span-2">
            <button onClick={load} className="px-4 py-2.5 rounded-2xl bg-sky-500 text-white text-sm font-bold">Refresh</button>
            <button onClick={printReport} className="px-4 py-2.5 rounded-2xl bg-emerald-500 text-white text-sm font-bold">🖨️ Print</button>
          </div>
        </div>
      </Panel>

      {loading ? <LoadingState theme={THEMES.sky} label="Calculating profit/loss..." /> : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          <Panel>
            <div className="px-4 py-3 border-b border-slate-100 bg-emerald-50/50"><SectionTitle emoji="💰" title="Income" sub="By posted income account" /></div>
            <div className="overflow-x-auto"><table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Profit & Loss Report</caption><thead className="bg-slate-50/60 border-b border-slate-100"><tr><Th>Account</Th><Th align="right">Amount</Th></tr></thead><tbody>
              {incomeRows.map((r, i) => (<Tr key={i} theme={THEMES.sky}><td className="px-3 py-2.5 font-bold text-slate-700">{r.name}</td><td className="px-3 py-2.5 text-right"><Money value={r.total} tone="emerald" strong /></td></Tr>))}
              {!incomeRows.length && <tr><td colSpan={2}><EmptyState theme={THEMES.sky} emoji="💰" title="No income" hint="No posted income accounts in the selected period." /></td></tr>}
              <tr className="bg-emerald-50/60 font-bold"><td className="px-3 py-2.5">Total Income</td><td className="px-3 py-2.5 text-right"><Money value={totalIncome} tone="emerald" strong /></td></tr>
            </tbody></table></div>
          </Panel>
          <Panel>
            <div className="px-4 py-3 border-b border-slate-100 bg-rose-50/50"><SectionTitle emoji="💸" title="Expenses" sub="By posted expense account" /></div>
            <div className="overflow-x-auto"><table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Profit & Loss Report</caption><thead className="bg-slate-50/60 border-b border-slate-100"><tr><Th>Account</Th><Th align="right">Amount</Th></tr></thead><tbody>
              {expenseRows.map((r, i) => (<Tr key={i} theme={THEMES.sky}><td className="px-3 py-2.5 font-bold text-slate-700">{r.name}</td><td className="px-3 py-2.5 text-right"><Money value={r.total} tone="rose" strong /></td></Tr>))}
              {!expenseRows.length && <tr><td colSpan={2}><EmptyState theme={THEMES.sky} emoji="💸" title="No expenses" hint="No posted expense accounts in the selected period." /></td></tr>}
              <tr className="bg-rose-50/60 font-bold"><td className="px-3 py-2.5">Total Expense</td><td className="px-3 py-2.5 text-right"><Money value={totalExpense} tone="rose" strong /></td></tr>
            </tbody></table></div>
          </Panel>
        </div>
      )}

      {!loading && <Panel><div className={`p-5 text-center ${isProfit ? 'bg-emerald-50/60' : 'bg-rose-50/60'}`}>
        <div className="text-sm font-bold text-slate-500 uppercase tracking-wide">Net Result</div>
        <div className={`text-3xl font-extrabold mt-1 ${isProfit ? 'text-emerald-600' : 'text-rose-600'}`}>{isProfit ? 'Profit' : 'Loss'}: {fmt(Math.abs(net))}</div>
        <div className="text-xs text-slate-500 mt-2">Total Income ({fmt(totalIncome)}) - Total Expense ({fmt(totalExpense)}) = {isProfit ? 'Profit' : 'Loss'} ({fmt(Math.abs(net))})</div>
      </div></Panel>}
    </div>
  );
}
