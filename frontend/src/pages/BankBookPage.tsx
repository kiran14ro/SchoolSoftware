import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { accountingApi, schoolSetup } from '../api';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Badge,
  LoadingState, EmptyState,
} from '../components/CuteUI';

const theme = THEMES.sky;

interface VoucherItem {
  id: number;
  voucher: number;
  account: number;
  account_name: string;
  account_code: string;
  debit: string;
  credit: string;
  narration: string;
}

interface Voucher {
  id: number;
  voucher_no: string;
  voucher_type: string;
  date: string;
  date_bs: string;
  fiscal_year: number | null;
  description: string;
  total_amount: string;
  status: string;
  items: VoucherItem[];
}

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

interface BankTxn {
  date: string;
  date_bs: string;
  voucher_no: string;
  voucher_type: string;
  narration: string;
  debit: number;
  credit: number;
  balance: number;
}

function isBankAccount(name: string, code: string): boolean {
  const n = (name || '').toLowerCase();
  const c = (code || '').toLowerCase();
  return n.includes('bank') || c.includes('bank');
}

export default function BankBookPage() {
  const [bankAccounts, setBankAccounts] = useState<LedgerRow[]>([]);
  const [txns, setTxns] = useState<BankTxn[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const [ledgerRes, voucherRes, fyRes] = await Promise.allSettled([
          accountingApi.ledger({ page_size: 500 }),
          accountingApi.vouchers.list({ page_size: 500 }),
          schoolSetup.fiscalYears.list({ page_size: 200 }),
        ]);
        if (!alive) return;

        // Bank accounts from ledger
        const ledgerData = ledgerRes.status === 'fulfilled' ? ledgerRes.value.data : null;
        const ledgerRows: LedgerRow[] = (ledgerData?.results || ledgerData || []) as unknown as LedgerRow[];
        // Dedupe by account_code, preferring the current fiscal year (fy=4) row.
        const byCode = new Map<string, LedgerRow>();
        for (const r of ledgerRows) {
          if (!isBankAccount(r.account_name, r.account_code)) continue;
          const prev = byCode.get(r.account_code);
          const fy = r.fiscal_year as any;
          const prevFy = prev ? (prev.fiscal_year as any) : -1;
          if (!prev || (fy != null && (prevFy == null || fy > prevFy))) {
            byCode.set(r.account_code, r);
          }
        }
        const banks = Array.from(byCode.values());
        setBankAccounts(banks);

        // Bank transactions from voucher items (current fiscal year only)
        const voucherData = voucherRes.status === 'fulfilled' ? voucherRes.value.data : null;
        const vouchers: Voucher[] = (voucherData?.results || voucherData || []) as unknown as Voucher[];
        // Never hardcode the fiscal year - the running one changes every session.
        const fyList = fyRes.status === 'fulfilled' ? (fyRes.value.data.results || []) : [];
        const currentFy = (fyList.find((f: any) => f.is_current) || {})?.id;
        const list: BankTxn[] = [];
        for (const v of vouchers) {
          if (v.status !== 'Posted') continue;
          if (currentFy && v.fiscal_year != null && v.fiscal_year !== currentFy) continue;
          for (const it of v.items || []) {
            if (!isBankAccount(it.account_name, it.account_code)) continue;
            const debit = Number(it.debit || 0);
            const credit = Number(it.credit || 0);
            if (debit === 0 && credit === 0) continue;
            list.push({
              date: v.date,
              date_bs: v.date_bs,
              voucher_no: v.voucher_no,
              voucher_type: v.voucher_type,
              narration: it.narration || v.description || '',
              debit,
              credit,
              balance: 0,
            });
          }
        }
        list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
        // running balance
        let bal = banks.reduce((s, b) => s + (Number(b.opening_balance) || 0), 0);
        for (const t of list) {
          bal += t.debit - t.credit;
          t.balance = bal;
        }
        setTxns(list);
      } catch (err: any) {
        if (alive) toast.error('Failed to load bank book');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const totalDeposits = txns.reduce((s, t) => s + t.debit, 0);
  const totalWithdrawals = txns.reduce((s, t) => s + t.credit, 0);
  const openingBalance = bankAccounts.reduce((s, b) => s + (Number(b.opening_balance) || 0), 0);
  const closingBalance = openingBalance + totalDeposits - totalWithdrawals;

  const handlePrint = () => {
    const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const fmt = (v: number) => v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const html = `<!DOCTYPE html><html><head><title>Bank Book</title>
<style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}

  body { font-family: Arial, sans-serif; padding: 20px; color: #1f2937; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .meta { font-size: 12px; color: #6b7280; margin-bottom: 14px; }
  .summary { display: flex; gap: 16px; margin-bottom: 16px; flex-wrap: wrap; }
  .box { border: 1px solid #d1d5db; border-radius: 8px; padding: 10px 14px; min-width: 150px; }
  .box h3 { font-size: 11px; margin: 0 0 2px; color: #6b7280; text-transform: uppercase; }
  .box .val { font-size: 16px; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #d1d5db; padding: 6px 8px; font-size: 12px; }
  th { background: #f3f4f6; } td.right { text-align: right; }
  tfoot td { font-weight: 700; background: #f9fafb; }
  @media print { body { padding: 0; } }
</style></head><body>
  <h1>Bank Book</h1>
  <div class="meta">Generated: ${new Date().toLocaleString()}</div>
  <div class="summary">
    <div class="box"><h3>Opening Balance</h3><div class="val">${fmt(openingBalance)}</div></div>
    <div class="box"><h3>Total Deposits</h3><div class="val">${fmt(totalDeposits)}</div></div>
    <div class="box"><h3>Total Withdrawals</h3><div class="val">${fmt(totalWithdrawals)}</div></div>
    <div class="box"><h3>Closing Balance</h3><div class="val">${fmt(closingBalance)}</div></div>
  </div>
  <table class="cute-table"><thead><tr><th>Date</th><th>Voucher</th><th>Type</th><th>Narration</th><th class="right">Deposit</th><th class="right">Withdrawal</th><th class="right">Balance</th></tr></thead>
  <tbody>${txns.map(t => `<tr><td>${esc(t.date_bs || t.date)}</td><td>${esc(t.voucher_no)}</td><td>${esc(t.voucher_type)}</td><td>${esc(t.narration)}</td><td class="right">${t.debit ? fmt(t.debit) : ''}</td><td class="right">${t.credit ? fmt(t.credit) : ''}</td><td class="right">${fmt(t.balance)}</td></tr>`).join('')}</tbody>
  <tfoot><tr><td colspan="4"><b>Total</b></td><td class="right"><b>${fmt(totalDeposits)}</b></td><td class="right"><b>${fmt(totalWithdrawals)}</b></td><td class="right"><b>${fmt(closingBalance)}</b></td></tr></tfoot></table>
  <script>window.onload = function(){ window.print(); };</script>
</body></html>`;
    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); }
  };

  if (loading) {
    return <div className="max-w-4xl mx-auto"><Panel><LoadingState theme={theme} label="Loading bank book…" /></Panel></div>;
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader theme={theme} dense emoji="🏦" decor={['💳', '💵', '✨']}
        title="Bank Book"
        subtitle="All bank transactions — deposits, withdrawals and running balance"
        badge={{ emoji: '🏦', value: bankAccounts.length, label: 'Bank A/Cs' }} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="🔓" label="Opening Balance" tint="bg-slate-400"
          value={`Rs. ${openingBalance.toLocaleString()}`} hint="All bank accounts" />
        <StatCard dense theme={theme} emoji="📥" label="Total Deposits" tint="bg-emerald-400"
          value={`Rs. ${totalDeposits.toLocaleString()}`} hint={`${txns.filter(t => t.debit > 0).length} deposits`} />
        <StatCard dense theme={theme} emoji="📤" label="Total Withdrawals" tint="bg-rose-400"
          value={`Rs. ${totalWithdrawals.toLocaleString()}`} hint={`${txns.filter(t => t.credit > 0).length} withdrawals`} />
        <StatCard dense theme={theme} emoji="💰" label="Closing Balance" tint="bg-sky-400"
          value={`Rs. ${closingBalance.toLocaleString()}`} hint="Current balance" />
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={handlePrint}
          className="rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:shadow-md">
          🖨️ Print Bank Book
        </button>
      </div>

      {bankAccounts.length > 0 && (
        <Panel className="p-4">
          <SectionTitle emoji="🏦" title="Bank Accounts" sub="Accounts identified as bank accounts" />
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {bankAccounts.map((b, i) => (
              <div key={i} className="rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
                <p className="text-xs font-mono text-slate-400">{b.account_code}</p>
                <p className="text-sm font-bold text-slate-700">{b.account_name}</p>
                <p className="text-xs font-mono text-sky-700 mt-1">Rs. {Number(b.closing_balance || 0).toLocaleString()}</p>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <Panel className="p-4">
        <SectionTitle emoji="📒" title="Bank Transactions" sub={`${txns.length} bank movements, sorted by date`} />
        {txns.length === 0 ? (
          <EmptyState theme={theme} emoji="🏦" title="No bank transactions"
            hint="Posted vouchers affecting bank accounts will appear here." />
        ) : (
          <div className="mt-3 overflow-x-auto max-h-[480px]">
            <table className="cute-table w-full text-left text-xs"><caption className="cute-caption">📋 Bank Book</caption>
              <thead className="sticky top-0 bg-white">
                <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                  <th className="pb-2 font-bold">Date</th>
                  <th className="pb-2 font-bold">Voucher</th>
                  <th className="pb-2 font-bold">Type</th>
                  <th className="pb-2 font-bold">Narration</th>
                  <th className="pb-2 font-bold text-right">Deposit</th>
                  <th className="pb-2 font-bold text-right">Withdrawal</th>
                  <th className="pb-2 font-bold text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                {txns.map((t, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="py-2 text-slate-500">{t.date_bs || t.date}</td>
                    <td className="py-2 font-mono text-slate-600">{t.voucher_no}</td>
                    <td className="py-2"><Badge tone={t.voucher_type === 'Receipt' ? 'emerald' : t.voucher_type === 'Payment' ? 'rose' : 'sky'}>{t.voucher_type}</Badge></td>
                    <td className="py-2 text-slate-600 max-w-[200px] truncate">{t.narration}</td>
                    <td className="py-2 text-right font-mono text-emerald-600">{t.debit ? `Rs. ${t.debit.toLocaleString()}` : '—'}</td>
                    <td className="py-2 text-right font-mono text-rose-600">{t.credit ? `Rs. ${t.credit.toLocaleString()}` : '—'}</td>
                    <td className="py-2 text-right font-mono font-bold text-slate-700">Rs. {t.balance.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200">
                  <td colSpan={4} className="py-2 font-bold text-slate-700">Total</td>
                  <td className="py-2 text-right font-mono font-bold text-emerald-600">Rs. {totalDeposits.toLocaleString()}</td>
                  <td className="py-2 text-right font-mono font-bold text-rose-600">Rs. {totalWithdrawals.toLocaleString()}</td>
                  <td className="py-2 text-right font-mono font-bold text-slate-700">Rs. {closingBalance.toLocaleString()}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
