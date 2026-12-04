import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { accountingApi } from '../api';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Badge,
  LoadingState, EmptyState,
} from '../components/CuteUI';

const theme = THEMES.sky;

interface LedgerRow {
  account_code: string;
  account_name: string;
  account_type: string;
  fiscal_year: number | null;
  opening_balance: string;
  total_debit: string;
  total_credit: string;
  closing_balance: string;
}

interface Group {
  type: string;
  rows: LedgerRow[];
  opening: number;
  debit: number;
  credit: number;
  closing: number;
}

const TYPE_ORDER = ['Asset', 'Liability', 'Equity', 'Income', 'Expense'];
const TYPE_COLOR: Record<string, string> = {
  Asset: 'sky', Liability: 'rose', Equity: 'emerald', Income: 'indigo', Expense: 'amber',
};

export default function LedgerReportPage() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const res = await accountingApi.ledger({ page_size: 500 });
        if (!alive) return;
        const data = res.data as unknown as { results?: LedgerRow[] } | LedgerRow[];
        const rows: LedgerRow[] = (Array.isArray(data) ? data : (data.results || [])) as unknown as LedgerRow[];

        // Prefer current fiscal year (fy=4) rows; dedupe by account_code
        const byCode = new Map<string, LedgerRow>();
        for (const r of rows) {
          const prev = byCode.get(r.account_code);
          const fy = r.fiscal_year;
          const prevFy = prev ? prev.fiscal_year : -1;
          if (!prev || (fy != null && (prevFy == null || fy > prevFy))) {
            byCode.set(r.account_code, r);
          }
        }
        const unique = Array.from(byCode.values());

        const grouped: Record<string, LedgerRow[]> = {};
        for (const r of unique) {
          if (!grouped[r.account_type]) grouped[r.account_type] = [];
          grouped[r.account_type].push(r);
        }
        const result: Group[] = TYPE_ORDER
          .filter(t => (grouped[t] || []).length > 0)
          .map(t => {
            const rs = grouped[t];
            return {
              type: t,
              rows: rs.sort((a, b) => a.account_code.localeCompare(b.account_code)),
              opening: rs.reduce((s, r) => s + Number(r.opening_balance || 0), 0),
              debit: rs.reduce((s, r) => s + Number(r.total_debit || 0), 0),
              credit: rs.reduce((s, r) => s + Number(r.total_credit || 0), 0),
              closing: rs.reduce((s, r) => s + Number(r.closing_balance || 0), 0),
            };
          });
        setGroups(result);
      } catch (err: any) {
        if (alive) toast.error('Failed to load ledger report');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const grandOpening = groups.reduce((s, g) => s + g.opening, 0);
  const grandDebit = groups.reduce((s, g) => s + g.debit, 0);
  const grandCredit = groups.reduce((s, g) => s + g.credit, 0);
  const grandClosing = groups.reduce((s, g) => s + g.closing, 0);
  const totalAccounts = groups.reduce((s, g) => s + g.rows.length, 0);

  const handlePrint = () => {
    const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const fmt = (v: number) => v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const section = (g: Group) => `
      <h2>${esc(g.type)}</h2>
      <table class="cute-table"><thead><tr><th>Code</th><th>Account</th><th class="right">Opening</th><th class="right">Debit</th><th class="right">Credit</th><th class="right">Closing</th></tr></thead>
      <tbody>${g.rows.map(r => `<tr><td>${esc(r.account_code)}</td><td>${esc(r.account_name)}</td><td class="right">${fmt(Number(r.opening_balance))}</td><td class="right">${fmt(Number(r.total_debit))}</td><td class="right">${fmt(Number(r.total_credit))}</td><td class="right">${fmt(Number(r.closing_balance))}</td></tr>`).join('')}
      <tr class="total"><td colspan="2"><b>Total ${esc(g.type)}</b></td><td class="right"><b>${fmt(g.opening)}</b></td><td class="right"><b>${fmt(g.debit)}</b></td><td class="right"><b>${fmt(g.credit)}</b></td><td class="right"><b>${fmt(g.closing)}</b></td></tr></tbody></table>`;
    const html = `<!DOCTYPE html><html><head><title>Ledger Report</title>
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
  .grand { margin-top: 12px; font-weight: 700; }
  @media print { body { padding: 0; } }
</style></head><body>
  <h1>General Ledger Report</h1>
  <div class="meta">Generated: ${new Date().toLocaleString()} &nbsp;·&nbsp; Accounts: ${totalAccounts}</div>
  ${groups.map(section).join('')}
  <div class="grand">Grand Total — Opening: ${fmt(grandOpening)} | Debit: ${fmt(grandDebit)} | Credit: ${fmt(grandCredit)} | Closing: ${fmt(grandClosing)}</div>
  <script>window.onload = function(){ window.print(); };</script>
</body></html>`;
    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); }
  };

  if (loading) {
    return <div className="max-w-4xl mx-auto"><Panel><LoadingState theme={theme} label="Loading ledger report…" /></Panel></div>;
  }

  const fmt = (v: number) => v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader theme={theme} dense emoji="📒" decor={['📊', '🧾', '✨']}
        title="Ledger Report"
        subtitle="General ledger — account-wise opening, debit, credit and closing"
        badge={{ emoji: '📒', value: totalAccounts, label: 'Accounts' }} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="🔓" label="Opening" tint="bg-slate-400"
          value={`Rs. ${grandOpening.toLocaleString()}`} hint="All accounts" />
        <StatCard dense theme={theme} emoji="📥" label="Total Debit" tint="bg-sky-400"
          value={`Rs. ${grandDebit.toLocaleString()}`} hint="Posted debits" />
        <StatCard dense theme={theme} emoji="📤" label="Total Credit" tint="bg-violet-400"
          value={`Rs. ${grandCredit.toLocaleString()}`} hint="Posted credits" />
        <StatCard dense theme={theme} emoji="💰" label="Closing" tint="bg-emerald-400"
          value={`Rs. ${grandClosing.toLocaleString()}`} hint="All accounts" />
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={handlePrint}
          className="rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:shadow-md">
          🖨️ Print Ledger
        </button>
      </div>

      {groups.length === 0 ? (
        <Panel>
          <EmptyState theme={theme} emoji="📒" title="No ledger data"
            hint="Post some vouchers in the accounting module to generate a ledger." />
        </Panel>
      ) : (
        <div className="space-y-3">
          {groups.map((g, gi) => (
            <Panel key={gi} className="p-4">
              <SectionTitle emoji="📊" title={g.type} sub={`${g.rows.length} accounts · Closing Rs. ${g.closing.toLocaleString()}`} />
              <div className="mt-3 overflow-x-auto">
                <table className="cute-table w-full text-left text-xs"><caption className="cute-caption">📋 Ledger Report</caption>
                  <thead>
                    <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                      <th className="pb-2 font-bold">Code</th>
                      <th className="pb-2 font-bold">Account</th>
                      <th className="pb-2 font-bold text-right">Opening</th>
                      <th className="pb-2 font-bold text-right">Debit</th>
                      <th className="pb-2 font-bold text-right">Credit</th>
                      <th className="pb-2 font-bold text-right">Closing</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.rows.map((r, i) => (
                      <tr key={i} className="border-t border-slate-100">
                        <td className="py-2 font-mono text-slate-500">{r.account_code}</td>
                        <td className="py-2 font-medium text-slate-700">{r.account_name}</td>
                        <td className="py-2 text-right font-mono text-slate-600">Rs. {Number(r.opening_balance || 0).toLocaleString()}</td>
                        <td className="py-2 text-right font-mono text-sky-600">Rs. {Number(r.total_debit || 0).toLocaleString()}</td>
                        <td className="py-2 text-right font-mono text-violet-600">Rs. {Number(r.total_credit || 0).toLocaleString()}</td>
                        <td className="py-2 text-right font-mono font-bold text-slate-700">Rs. {Number(r.closing_balance || 0).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200">
                      <td colSpan={2} className="py-2 font-bold text-slate-700">Total {g.type}</td>
                      <td className="py-2 text-right font-mono font-bold text-slate-700">Rs. {g.opening.toLocaleString()}</td>
                      <td className="py-2 text-right font-mono font-bold text-sky-600">Rs. {g.debit.toLocaleString()}</td>
                      <td className="py-2 text-right font-mono font-bold text-violet-600">Rs. {g.credit.toLocaleString()}</td>
                      <td className="py-2 text-right font-mono font-bold text-slate-700">Rs. {g.closing.toLocaleString()}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </Panel>
          ))}

          <Panel className="p-4">
            <div className="flex items-center justify-between rounded-xl bg-indigo-50 px-3 py-2.5 font-bold text-indigo-700">
              <span>Grand Total (All Accounts)</span>
              <span className="font-mono text-xs">
                Opening Rs. {grandOpening.toLocaleString()} · Debit Rs. {grandDebit.toLocaleString()} · Credit Rs. {grandCredit.toLocaleString()} · Closing Rs. {grandClosing.toLocaleString()}
              </span>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
