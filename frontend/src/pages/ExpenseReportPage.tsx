import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { incomes, expenses } from '../api';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Badge,
  LoadingState, EmptyState,
} from '../components/CuteUI';

const theme = THEMES.emerald;

interface IncomeRow {
  income_no: string;
  date: string;
  date_bs: string;
  category: string;
  source: string;
  payer: string;
  payment_method: string;
  amount: string;
  status: string;
}

interface ExpenseRow {
  id: number;
  title: string;
  category: string;
  amount: string;
  date: string;
  date_bs: string;
  paid_to: string;
  payment_mode: string;
}

export default function ExpenseReportPage() {
  const [earnings, setEarnings] = useState<IncomeRow[]>([]);
  const [expenseList, setExpenseList] = useState<ExpenseRow[]>([]);
  const [earningsTotal, setEarningsTotal] = useState(0);
  const [expensesTotal, setExpensesTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const [incRes, expRes] = await Promise.allSettled([
          incomes.reports({}),
          expenses.list({ page_size: 500 }),
        ]);
        if (!alive) return;
        if (incRes.status === 'fulfilled') {
          const data = incRes.value.data as unknown as { rows?: IncomeRow[]; grand_total?: string | number };
          setEarnings(data.rows || []);
          setEarningsTotal(Number(data.grand_total || 0));
        }
        if (expRes.status === 'fulfilled') {
          const data = expRes.value.data as unknown as { results?: ExpenseRow[] } | ExpenseRow[];
          const list = Array.isArray(data) ? data : (data.results || []);
          setExpenseList(list);
          setExpensesTotal(list.reduce((s, e) => s + (Number(e.amount) || 0), 0));
        }
      } catch (err: any) {
        if (alive) toast.error('Failed to load report');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const net = earningsTotal - expensesTotal;
  const isProfit = net >= 0;

  const handlePrint = () => {
    const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const fmt = (v: any) => Number(v || 0).toLocaleString();
    const html = `<!DOCTYPE html><html><head><title>Earnings vs Expenses</title>
<style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}

  body { font-family: Arial, sans-serif; padding: 20px; color: #1f2937; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .meta { font-size: 12px; color: #6b7280; margin-bottom: 14px; }
  .summary { display: flex; gap: 24px; margin-bottom: 18px; }
  .box { flex: 1; border: 1px solid #d1d5db; border-radius: 8px; padding: 12px; }
  .box h2 { font-size: 13px; margin: 0 0 4px; color: #6b7280; text-transform: uppercase; }
  .box .val { font-size: 20px; font-weight: 700; }
  .green { color: #059669; } .red { color: #dc2626; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { border: 1px solid #d1d5db; padding: 6px 8px; font-size: 12px; }
  th { background: #f3f4f6; }
  td.right { text-align: right; }
  h2.sec { font-size: 15px; margin: 16px 0 6px; }
  @media print { body { padding: 0; } }
</style></head><body>
  <h1>Earnings vs Expenses Report</h1>
  <div class="meta">Generated: ${new Date().toLocaleString()}</div>
  <div class="summary">
    <div class="box"><h2>Total Earnings</h2><div class="val green">${fmt(earningsTotal)}</div></div>
    <div class="box"><h2>Total Expenses</h2><div class="val red">${fmt(expensesTotal)}</div></div>
    <div class="box"><h2>Net ${isProfit ? 'Profit' : 'Loss'}</h2><div class="val ${isProfit ? 'green' : 'red'}">${fmt(Math.abs(net))}</div></div>
  </div>
  <h2 class="sec">Earnings (${earnings.length})</h2>
  <table class="cute-table"><thead><tr><th>Date</th><th>Income No</th><th>Category</th><th>Source</th><th class="right">Amount</th></tr></thead>
  <tbody>${earnings.map(r => `<tr><td>${esc(r.date_bs || r.date)}</td><td>${esc(r.income_no)}</td><td>${esc(r.category)}</td><td>${esc(r.source)}</td><td class="right">${fmt(r.amount)}</td></tr>`).join('')}</tbody>
  <tfoot><tr><td colspan="4"><b>Total</b></td><td class="right"><b>${fmt(earningsTotal)}</b></td></tr></tfoot></table>
  <h2 class="sec">Expenses (${expenseList.length})</h2>
  <table class="cute-table"><thead><tr><th>Date</th><th>Title</th><th>Category</th><th>Paid To</th><th class="right">Amount</th></tr></thead>
  <tbody>${expenseList.map(r => `<tr><td>${esc(r.date_bs || r.date)}</td><td>${esc(r.title)}</td><td>${esc(r.category)}</td><td>${esc(r.paid_to)}</td><td class="right">${fmt(r.amount)}</td></tr>`).join('')}</tbody>
  <tfoot><tr><td colspan="4"><b>Total</b></td><td class="right"><b>${fmt(expensesTotal)}</b></td></tr></tfoot></table>
  <script>window.onload = function(){ window.print(); };</script>
</body></html>`;
    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); }
  };

  if (loading) {
    return <div className="max-w-4xl mx-auto"><Panel><LoadingState theme={theme} label="Loading earnings vs expenses…" /></Panel></div>;
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader theme={theme} dense emoji="📊" decor={['💰', '📉', '✨']}
        title="Earnings vs Expenses"
        subtitle="Real income vs real expenses — side by side"
        badge={{ emoji: isProfit ? '📈' : '📉', value: `Rs. ${Math.abs(net).toLocaleString()}`, label: isProfit ? 'Profit' : 'Loss' }} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <StatCard dense theme={theme} emoji="💰" label="Total Earnings" tint="bg-emerald-400"
          value={`Rs. ${earningsTotal.toLocaleString()}`} hint={`${earnings.length} income records`} />
        <StatCard dense theme={theme} emoji="💸" label="Total Expenses" tint="bg-rose-400"
          value={`Rs. ${expensesTotal.toLocaleString()}`} hint={`${expenseList.length} expense records`} />
        <StatCard dense theme={theme} emoji={isProfit ? '📈' : '📉'} label={isProfit ? 'Net Profit' : 'Net Loss'} tint={isProfit ? 'bg-sky-400' : 'bg-amber-400'}
          value={`Rs. ${Math.abs(net).toLocaleString()}`} hint={isProfit ? 'Surplus' : 'Deficit'} />
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={handlePrint}
          className="rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:shadow-md">
          🖨️ Print Report
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Panel className="p-4">
          <SectionTitle emoji="💰" title="Earnings" sub={`${earnings.length} income records · Total Rs. ${earningsTotal.toLocaleString()}`} />
          {earnings.length === 0 ? (
            <EmptyState theme={theme} emoji="💵" title="No earnings recorded" hint="Posted income will appear here." />
          ) : (
            <div className="mt-3 overflow-x-auto max-h-96">
              <table className="cute-table w-full text-left text-xs"><caption className="cute-caption">📋 Earnings vs Expenses</caption>
                <thead className="sticky top-0 bg-white">
                  <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                    <th className="pb-2 font-bold">Date</th>
                    <th className="pb-2 font-bold">Category</th>
                    <th className="pb-2 font-bold">Source</th>
                    <th className="pb-2 font-bold text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {earnings.map((row, i) => (
                    <tr key={i} className="border-t border-slate-100">
                      <td className="py-2 text-slate-500">{row.date_bs || row.date}</td>
                      <td className="py-2 font-medium text-slate-700">{row.category}</td>
                      <td className="py-2 text-slate-600">{row.source}</td>
                      <td className="py-2 text-right font-mono font-bold text-emerald-600">Rs. {Number(row.amount || 0).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200">
                    <td colSpan={3} className="py-2 font-bold text-slate-700">Total Earnings</td>
                    <td className="py-2 text-right font-mono font-bold text-emerald-600">Rs. {earningsTotal.toLocaleString()}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Panel>

        <Panel className="p-4">
          <SectionTitle emoji="💸" title="Expenses" sub={`${expenseList.length} expense records · Total Rs. ${expensesTotal.toLocaleString()}`} />
          {expenseList.length === 0 ? (
            <EmptyState theme={theme} emoji="🧾" title="No expenses recorded" hint="Expenses added will appear here." />
          ) : (
            <div className="mt-3 overflow-x-auto max-h-96">
              <table className="cute-table w-full text-left text-xs"><caption className="cute-caption">📋 Earnings vs Expenses</caption>
                <thead className="sticky top-0 bg-white">
                  <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                    <th className="pb-2 font-bold">Date</th>
                    <th className="pb-2 font-bold">Title</th>
                    <th className="pb-2 font-bold">Category</th>
                    <th className="pb-2 font-bold text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {expenseList.map((row) => (
                    <tr key={row.id} className="border-t border-slate-100">
                      <td className="py-2 text-slate-500">{row.date_bs || row.date}</td>
                      <td className="py-2 font-medium text-slate-700">{row.title}</td>
                      <td className="py-2 text-slate-600">{row.category}</td>
                      <td className="py-2 text-right font-mono font-bold text-rose-600">Rs. {Number(row.amount || 0).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200">
                    <td colSpan={3} className="py-2 font-bold text-slate-700">Total Expenses</td>
                    <td className="py-2 text-right font-mono font-bold text-rose-600">Rs. {expensesTotal.toLocaleString()}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
