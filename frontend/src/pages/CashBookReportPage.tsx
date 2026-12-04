import { useEffect, useMemo, useState } from 'react';
import NepaliDateField from '../components/NepaliDateField';
import { THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr, LoadingState, EmptyState, Badge, Money, Field, themeInputCls } from '../components/CuteUI';

const API = '/api';
const h = () => ({ Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` });
const fmt = (v: any) => `Rs. ${Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function CashBookReportPage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>({ summary: {}, accounts: [], rows: [] });
  const [account, setAccount] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [fromBs, setFromBs] = useState('');
  const [toBs, setToBs] = useState('');
  const [search, setSearch] = useState('');

  const load = async () => {
    setLoading(true);
    const p = new URLSearchParams();
    if (account) p.set('account', account);
    if (fromDate) p.set('date_from', fromDate);
    if (toDate) p.set('date_to', toDate);
    if (search.trim()) p.set('search', search.trim());
    try {
      const r = await fetch(`${API}/accounting/reports/cash-book/?${p}`, { headers: h() });
      const j = await r.json();
      setData(j || { summary: {}, accounts: [], rows: [] });
    } catch {
      setData({ summary: {}, accounts: [], rows: [] });
    } finally { setLoading(false); }
  };

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [account, fromDate, toDate, search]);

  const summary = data.summary || {};
  const rows = data.rows || [];
  const accounts = data.accounts || [];

  const printReport = () => {
    const body = rows.map((r: any, i: number) => `<tr>
      <td>${i + 1}</td><td>${r.date_bs || r.date || ''}</td><td>${r.voucher_no || ''}</td><td>${r.voucher_type || ''}</td>
      <td>${r.contra_accounts || r.description || ''}</td><td style="text-align:right">${Number(r.cash_in||0)>0?fmt(r.cash_in):''}</td>
      <td style="text-align:right">${Number(r.cash_out||0)>0?fmt(r.cash_out):''}</td><td style="text-align:right;font-weight:700">${fmt(r.running_balance)}</td>
    </tr>`).join('');
    const html = `<!doctype html><html><head><title>Cash Book Report</title><style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}

      body{font-family:system-ui,sans-serif;margin:24px;color:#0f172a}h1{margin:0}.muted{color:#64748b;font-size:12px;margin:4px 0 16px}
      .cards{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:16px}.card{border:1px solid #e2e8f0;border-radius:12px;padding:10px;background:#f8fafc}
      .label{font-size:11px;color:#64748b;font-weight:700;text-transform:uppercase}.value{font-size:14px;font-weight:800;margin-top:2px}
      table{width:100%;border-collapse:collapse}th,td{border:1px solid #e2e8f0;padding:8px;font-size:12px}th{background:#f1f5f9;text-align:left}
      .actions{margin-bottom:16px}@media print{.actions{display:none}body{margin:.5in}}button{padding:10px 16px;border:0;border-radius:10px;background:#0ea5e9;color:#fff;font-weight:700}
    </style></head><body><div class="actions"><button onclick="window.print()">🖨️ Print</button></div>
      <h1>Cash Book Report</h1><div class="muted">Live cash ledger entries from posted vouchers. Opening/closing based on selected filters.</div>
      <div class="cards">
        <div class="card"><div class="label">Opening</div><div class="value">${fmt(summary.opening_balance)}</div></div>
        <div class="card"><div class="label">Cash In</div><div class="value">${fmt(summary.total_cash_in)}</div></div>
        <div class="card"><div class="label">Cash Out</div><div class="value">${fmt(summary.total_cash_out)}</div></div>
        <div class="card"><div class="label">Closing</div><div class="value">${fmt(summary.closing_balance)}</div></div>
      </div>
      <table class="cute-table"><thead><tr><th>#</th><th>Date</th><th>Voucher</th><th>Type</th><th>Particulars</th><th style="text-align:right">Cash In</th><th style="text-align:right">Cash Out</th><th style="text-align:right">Balance</th></tr></thead>
      <tbody>${body || '<tr><td colspan="8" style="text-align:center;color:#64748b">No records</td></tr>'}</tbody></table>
      <script>setTimeout(()=>{try{window.print()}catch(e){}},300)</script></body></html>`;
    const w = window.open('', '_blank'); if (!w) return alert('Popup blocked.'); w.document.write(html); w.document.close();
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="📒" title="Cash Book Report" subtitle="Real cash receipts, payments and running balance"
        badge={{ emoji: '💰', value: fmt(summary.closing_balance), label: 'Closing Balance' }} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="📂" label="Opening Balance" value={fmt(summary.opening_balance)} tint="bg-slate-400" />
        <StatCard dense theme={THEMES.sky} emoji="⬇️" label="Total Cash In" value={fmt(summary.total_cash_in)} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="⬆️" label="Total Cash Out" value={fmt(summary.total_cash_out)} tint="bg-rose-400" />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Closing Balance" value={fmt(summary.closing_balance)} tint="bg-sky-400" />
      </div>

      <Panel>
        <div className="p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <Field label="Cash Account">
            <select value={account} onChange={e => setAccount(e.target.value)} className={themeInputCls(THEMES.sky)}>
              <option value="">All Cash Accounts</option>
              {accounts.map((a: any) => <option key={a.id} value={a.id}>{a.code ? `${a.code} - ` : ''}{a.name}</option>)}
            </select>
          </Field>
          <Field label="From Date (BS)"><NepaliDateField value={fromBs} onChange={setFromBs} onAdChange={setFromDate} placeholder="YYYY-MM-DD" className="w-full" /></Field>
          <Field label="To Date (BS)"><NepaliDateField value={toBs} onChange={setToBs} onAdChange={setToDate} placeholder="YYYY-MM-DD" className="w-full" /></Field>
          <Field label="Search"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Voucher, ref, description..." className={themeInputCls(THEMES.sky)} /></Field>
          <div className="flex gap-2">
            <button onClick={load} className="px-4 py-2.5 rounded-2xl bg-sky-500 text-white text-sm font-bold">Refresh</button>
            <button onClick={printReport} className="px-4 py-2.5 rounded-2xl bg-emerald-500 text-white text-sm font-bold">🖨️ Print</button>
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2 flex-wrap">
          <SectionTitle emoji="📒" title="Cash Book Entries" sub="Posted voucher cash movements with running balance" />
          <Badge tone="sky">{rows.length} entries</Badge>
        </div>
        {loading ? <LoadingState theme={THEMES.sky} label="Loading cash book..." /> : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Cash Book Report</caption>
              <thead className="bg-slate-50/60 border-b border-slate-100"><tr>
                <Th>#</Th><Th>Date (BS)</Th><Th>Voucher</Th><Th>Type</Th><Th>Particulars / Contra</Th><Th align="right">Cash In</Th><Th align="right">Cash Out</Th><Th align="right">Balance</Th>
              </tr></thead>
              <tbody>
                <Tr theme={THEMES.sky}>
                  <td className="px-3 py-2.5 text-slate-400 text-xs font-bold">-</td>
                  <td className="px-3 py-2.5 font-mono text-[11px]">-</td>
                  <td className="px-3 py-2.5 font-bold text-slate-600" colSpan={3}>Opening Balance</td>
                  <td className="px-3 py-2.5 text-right">-</td><td className="px-3 py-2.5 text-right">-</td>
                  <td className="px-3 py-2.5 text-right"><Money value={summary.opening_balance} tone="slate" strong /></td>
                </Tr>
                {rows.map((r: any, i: number) => (
                  <Tr key={r.id || i} theme={THEMES.sky}>
                    <td className="px-3 py-2.5 text-slate-400 text-xs font-bold">{i + 1}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px]">{r.date_bs || r.date || '-'}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px] font-bold text-slate-700">{r.voucher_no || '-'}</td>
                    <td className="px-3 py-2.5"><Badge tone={r.voucher_type === 'Receipt' ? 'emerald' : r.voucher_type === 'Payment' ? 'rose' : 'slate'}>{r.voucher_type || '-'}</Badge></td>
                    <td className="px-3 py-2.5"><div className="font-medium text-slate-700">{r.contra_accounts || r.description || '-'}</div>{r.narration ? <div className="text-[11px] text-slate-400">{r.narration}</div> : null}</td>
                    <td className="px-3 py-2.5 text-right">{Number(r.cash_in) > 0 ? <Money value={r.cash_in} tone="emerald" strong /> : <span className="text-slate-300">-</span>}</td>
                    <td className="px-3 py-2.5 text-right">{Number(r.cash_out) > 0 ? <Money value={r.cash_out} tone="rose" strong /> : <span className="text-slate-300">-</span>}</td>
                    <td className="px-3 py-2.5 text-right"><Money value={r.running_balance} tone="slate" strong /></td>
                  </Tr>
                ))}
                {!rows.length && <tr><td colSpan={8}><EmptyState theme={THEMES.sky} emoji="📒" title="No cash book entries found" hint="Adjust filters or select a cash account." /></td></tr>}
                <Tr theme={THEMES.sky}>
                  <td className="px-3 py-2.5 font-bold text-slate-700" colSpan={5}>Closing Balance</td>
                  <td className="px-3 py-2.5 text-right"><Money value={summary.total_cash_in} tone="emerald" strong /></td>
                  <td className="px-3 py-2.5 text-right"><Money value={summary.total_cash_out} tone="rose" strong /></td>
                  <td className="px-3 py-2.5 text-right"><Money value={summary.closing_balance} tone="slate" strong /></td>
                </Tr>
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
