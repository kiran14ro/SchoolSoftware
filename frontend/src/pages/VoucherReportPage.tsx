import { Fragment, useEffect, useMemo, useState } from 'react';
import NepaliDateField from '../components/NepaliDateField';
import { useAuth } from '../context/AuthContext';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  LoadingState, EmptyState, Badge, Money, Field, themeInputCls,
} from '../components/CuteUI';
import { printVoucher } from './configs/reportConfigs';

const API = '/api';
const h = () => ({ Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` });
const num = (v: any) => Number(v || 0);
const fmt = (v: any) => `Rs. ${num(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

type Tone = 'slate' | 'sky' | 'emerald' | 'amber' | 'rose' | 'violet' | 'indigo' | 'teal';
const TYPE_TONE: Record<string, Tone> = {
  Receipt: 'emerald', Payment: 'rose', Journal: 'sky', Contra: 'amber',
  'Debit Note': 'violet', 'Credit Note': 'indigo', Opening: 'slate',
};
const STATUS_TONE: Record<string, Tone> = { Posted: 'emerald', Draft: 'amber', Cancelled: 'rose' };
const VOUCHER_TYPES = ['Receipt', 'Payment', 'Journal', 'Contra', 'Debit Note', 'Credit Note'];
const STATUSES = ['Posted', 'Draft', 'Cancelled'];

export default function VoucherReportPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [vouchers, setVouchers] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [fiscalYears, setFiscalYears] = useState<any[]>([]);
  const [school, setSchool] = useState<any>(null);
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [fiscalYear, setFiscalYear] = useState('');
  const [account, setAccount] = useState('');
  const [fromBs, setFromBs] = useState('');
  const [toBs, setToBs] = useState('');
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      const [v, a, f, s] = await Promise.allSettled([
        fetch(`${API}/accounting/vouchers/?page_size=1000`, { headers: h() }).then(r => r.json()),
        fetch(`${API}/accounting/accounts/?page_size=500`, { headers: h() }).then(r => r.json()),
        fetch(`${API}/school/fiscal-years/?page_size=100`, { headers: h() }).then(r => r.json()),
        fetch(`${API}/school/school-profile/1/`, { headers: h() }).then(r => r.json()),
      ]);
      if (v.status === 'fulfilled') setVouchers(v.value.results || []);
      if (a.status === 'fulfilled') setAccounts(a.value.results || []);
      if (f.status === 'fulfilled') setFiscalYears(f.value.results || []);
      if (s.status === 'fulfilled') setSchool(s.value);
      setLoading(false);
    })();
  }, []);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vouchers
      .filter(v => {
        if (type && v.voucher_type !== type) return false;
        if (status && v.status !== status) return false;
        if (fiscalYear && String(v.fiscal_year) !== String(fiscalYear)) return false;
        if (account && !(v.items || []).some((i: any) => String(i.account) === String(account))) return false;
        const d = v.date_bs || v.date || '';
        if (fromBs && d < fromBs) return false;
        if (toBs && d > toBs) return false;
        if (q) {
          const hay = [v.voucher_no, v.ref_no, v.description, v.created_by_name,
            ...(v.items || []).map((i: any) => i.account_name)].join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.id || 0) - (a.id || 0));
  }, [vouchers, type, status, fiscalYear, account, fromBs, toBs, search]);

  const totals = useMemo(() => ({
    count: rows.length,
    debit: rows.reduce((s, v) => s + num(v.total_debit), 0),
    credit: rows.reduce((s, v) => s + num(v.total_credit), 0),
    posted: rows.filter(v => v.status === 'Posted').length,
    cancelled: rows.filter(v => v.status === 'Cancelled').length,
    byType: VOUCHER_TYPES.map(t => {
      const list = rows.filter(v => v.voucher_type === t);
      return { type: t, count: list.length, debit: list.reduce((s, v) => s + num(v.total_debit), 0) };
    }).filter(t => t.count > 0),
  }), [rows]);

  const clearFilters = () => {
    setType(''); setStatus(''); setFiscalYear(''); setAccount('');
    setFromBs(''); setToBs(''); setSearch(''); setExpanded(null);
  };

  const printReport = () => {
    const body = rows.map((v, i) => `<tr>
      <td>${i + 1}</td><td>${esc(v.date_bs || v.date)}</td><td>${esc(v.voucher_no)}</td>
      <td>${esc(v.voucher_type)}</td><td>${esc(v.description || '-')}</td>
      <td>${esc((v.items || []).map((it: any) => it.account_name).join(', '))}</td>
      <td style="text-align:right">${fmt(v.total_debit)}</td>
      <td style="text-align:right">${fmt(v.total_credit)}</td><td>${esc(v.status)}</td>
    </tr>`).join('');
    const html = `<!doctype html><html><head><title>Voucher Report</title><style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}

      body{font-family:system-ui,-apple-system,sans-serif;margin:24px;color:#0f172a}
      .letterhead{text-align:center;border-bottom:3px double #0f172a;padding-bottom:10px;margin-bottom:6px}
      .letterhead h1{margin:0;font-size:20px}.letterhead div{color:#64748b;font-size:11px}
      h2{font-size:14px;margin:14px 0 8px;text-align:center}.muted{color:#64748b;font-size:11px;text-align:center;margin-bottom:14px}
      .cards{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0}
      .card{border:1px solid #e2e8f0;border-radius:10px;padding:9px;background:#f8fafc}
      .label{font-size:10px;color:#64748b;font-weight:700;text-transform:uppercase}.value{font-size:14px;font-weight:800;margin-top:2px}
      table{width:100%;border-collapse:collapse}th,td{border:1px solid #e2e8f0;padding:6px;font-size:10px;vertical-align:top}
      th{background:#f1f5f9;text-align:left}td.num{text-align:right;white-space:nowrap}
      tr.total td{font-weight:800;background:#f8fafc}
      .foot{margin-top:30px;display:grid;grid-template-columns:repeat(3,1fr);gap:24px}
      .sign{border-top:1px solid #94a3b8;padding-top:8px;font-size:11px;color:#334155;text-align:center}
      .actions{margin-bottom:14px}@media print{.actions{display:none}body{margin:.4in}}
      button{padding:9px 16px;border:0;border-radius:10px;background:#0ea5e9;color:#fff;font-weight:800;cursor:pointer}
    </style></head><body>
      <div class="actions"><button onclick="window.print()">🖨️ Print / Save as PDF</button></div>
      <div class="letterhead"><h1>${esc(school?.name || 'School')}</h1>
        <div>${esc(school?.address || '')} ${school?.phone ? '· ' + esc(school.phone) : ''}</div></div>
      <h2>Voucher Report</h2>
      <div class="muted">${esc([type && `Type: ${type}`, status && `Status: ${status}`,
        fiscalYear && `Fiscal Year: ${fiscalYears.find((f: any) => String(f.id) === String(fiscalYear))?.name || fiscalYear}`,
        account && `Account: ${accounts.find((a: any) => String(a.id) === String(account))?.name || account}`,
        fromBs && `From: ${fromBs}`, toBs && `To: ${toBs}`, search && `Search: ${search}`].filter(Boolean).join(' · ') || 'All vouchers')}</div>
      <div class="cards">
        <div class="card"><div class="label">Vouchers</div><div class="value">${totals.count}</div></div>
        <div class="card"><div class="label">Posted</div><div class="value">${totals.posted}</div></div>
        <div class="card"><div class="label">Total Debit</div><div class="value">${fmt(totals.debit)}</div></div>
        <div class="card"><div class="label">Total Credit</div><div class="value">${fmt(totals.credit)}</div></div>
      </div>
      <table class="cute-table"><thead><tr><th>#</th><th>Date (BS)</th><th>Voucher #</th><th>Type</th><th>Particulars</th><th>Accounts</th><th class="num">Debit</th><th class="num">Credit</th><th>Status</th></tr></thead>
      <tbody>${body || '<tr><td colspan="9" style="text-align:center;color:#64748b">No vouchers match these filters</td></tr>'}
        <tr class="total"><td colspan="6">TOTAL (${totals.count} vouchers)</td><td class="num">${fmt(totals.debit)}</td><td class="num">${fmt(totals.credit)}</td><td></td></tr>
      </tbody></table>
      <div class="foot"><div class="sign">Prepared By</div><div class="sign">Checked By</div><div class="sign">Approved By</div></div>
      <script>setTimeout(()=>{try{window.print()}catch(e){}},400)</script>
    </body></html>`;
    const w = window.open('', '_blank');
    if (!w) { alert('Popup blocked — allow popups to print the voucher report.'); return; }
    w.document.write(html); w.document.close();
  };

  if (loading) return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="📒" title="Voucher Report" subtitle="Loading accounting vouchers…" />
      <Panel><div className="p-4"><LoadingState theme={THEMES.sky} label="Loading vouchers…" /></div></Panel>
    </div>
  );

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="📒" title="Voucher Report"
        subtitle="Real accounting vouchers — type, accounts, debit and credit 💙"
        badge={{ emoji: '👤', value: user?.full_name || '—', label: user?.role || 'User' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="🧾" label="Vouchers" value={totals.count} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="✅" label="Posted" value={totals.posted} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="🚫" label="Cancelled" value={totals.cancelled} tint="bg-rose-400" />
        <StatCard dense theme={THEMES.sky} emoji="⬇️" label="Total Debit" value={fmt(totals.debit)} tint="bg-indigo-400" />
        <StatCard dense theme={THEMES.sky} emoji="⬆️" label="Total Credit" value={fmt(totals.credit)} tint="bg-amber-400" />
      </div>

      <Panel>
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <SectionTitle emoji="🔎" title="Filters" sub="Narrow by type, status, fiscal year, account or date" />
            <div className="flex gap-2">
              <button onClick={clearFilters} className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-500 text-xs font-bold hover:bg-slate-50">🧹 Clear</button>
              <button onClick={printReport} className="px-3 py-2 rounded-xl bg-emerald-500 text-white text-xs font-bold hover:bg-emerald-600">🖨️ Print Report</button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <Field label="Voucher Type">
              <select value={type} onChange={e => setType(e.target.value)} className={themeInputCls(THEMES.sky)}>
                <option value="">All Types</option>
                {VOUCHER_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="Status">
              <select value={status} onChange={e => setStatus(e.target.value)} className={themeInputCls(THEMES.sky)}>
                <option value="">All Statuses</option>
                {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Fiscal Year">
              <select value={fiscalYear} onChange={e => setFiscalYear(e.target.value)} className={themeInputCls(THEMES.sky)}>
                <option value="">All Fiscal Years</option>
                {fiscalYears.map((f: any) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </Field>
            <Field label="Account">
              <select value={account} onChange={e => setAccount(e.target.value)} className={themeInputCls(THEMES.sky)}>
                <option value="">All Accounts</option>
                {accounts.map((a: any) => <option key={a.id} value={a.id}>{a.code ? `${a.code} - ` : ''}{a.name}</option>)}
              </select>
            </Field>
            <Field label="From Date (BS)">
              <NepaliDateField value={fromBs} onChange={setFromBs} placeholder="YYYY-MM-DD" className="w-full" />
            </Field>
            <Field label="To Date (BS)">
              <NepaliDateField value={toBs} onChange={setToBs} placeholder="YYYY-MM-DD" className="w-full" />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Search">
                <input value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="Voucher no, ref, description, account…" className={themeInputCls(THEMES.sky)} />
              </Field>
            </div>
          </div>
        </div>
      </Panel>

      {totals.byType.length > 0 && (
        <Panel>
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60">
            <SectionTitle emoji="📊" title="Type Summary" sub="Debit totals for the current selection" />
          </div>
          <div className="p-4 flex flex-wrap gap-2">
            {totals.byType.map(t => (
              <button key={t.type} onClick={() => setType(type === t.type ? '' : t.type)}
                className={`px-3 py-2 rounded-2xl text-left border transition ${type === t.type ? 'border-sky-300 bg-sky-50 shadow-sm' : 'border-slate-100 bg-white hover:bg-slate-50'}`}>
                <div className="flex items-center gap-2">
                  <Badge tone={TYPE_TONE[t.type] || 'slate'}>{t.type}</Badge>
                  <span className="text-[11px] font-bold text-slate-500">{t.count} voucher{t.count > 1 ? 's' : ''}</span>
                </div>
                <div className="text-xs font-extrabold text-slate-700 mt-1">{fmt(t.debit)}</div>
              </button>
            ))}
          </div>
        </Panel>
      )}

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2 flex-wrap">
          <SectionTitle emoji="📒" title="Vouchers" sub="Tap a row to see its account-wise entries" />
          <Badge tone="sky">{rows.length} of {vouchers.length} vouchers</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Voucher Report</caption>
            <thead className="bg-slate-50/60 border-b border-slate-100"><tr>
              <Th>#</Th><Th>Date (BS)</Th><Th>Voucher #</Th><Th>Type</Th><Th>Particulars</Th>
              <Th>Accounts</Th><Th align="right">Debit</Th><Th align="right">Credit</Th>
              <Th>Status</Th><Th>Ref</Th><Th>By</Th><Th align="right">Print</Th>
            </tr></thead>
            <tbody>
              {rows.map((v, i) => {
                const items = v.items || [];
                const isOpen = expanded === v.id;
                return (
                  <Fragment key={v.id}>
                    <Tr theme={THEMES.sky} onClick={() => setExpanded(isOpen ? null : v.id)} className="cursor-pointer">
                      <td className="px-3 py-2.5 text-slate-400 text-xs font-bold">{i + 1}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px]">{v.date_bs || v.date || '-'}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px] font-bold text-slate-700">{v.voucher_no || '-'}</td>
                      <td className="px-3 py-2.5"><Badge tone={TYPE_TONE[v.voucher_type] || 'slate'}>{v.voucher_type || '-'}</Badge></td>
                      <td className="px-3 py-2.5 max-w-[260px]">
                        <div className="font-medium text-slate-700 truncate">{v.description || '-'}</div>
                        {v.payment_method && <div className="text-[11px] text-slate-400">{v.payment_method}</div>}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-500 max-w-[200px] truncate" title={items.map((it: any) => it.account_name).join(', ')}>
                        {items.length ? items.map((it: any) => it.account_name).join(', ') : '-'}
                      </td>
                      <td className="px-3 py-2.5 text-right"><Money value={v.total_debit} tone="slate" strong /></td>
                      <td className="px-3 py-2.5 text-right"><Money value={v.total_credit} tone="amber" strong /></td>
                      <td className="px-3 py-2.5"><Badge tone={STATUS_TONE[v.status] || 'slate'}>{v.status || '-'}</Badge></td>
                      <td className="px-3 py-2.5 font-mono text-[10px] text-slate-500">{v.ref_no || '-'}</td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-500">{v.created_by_name || '-'}</td>
                      <td className="px-3 py-2.5 text-right">
                        <button onClick={e => { e.stopPropagation(); printVoucher(v); }}
                          className="px-2 py-1 rounded-lg bg-sky-50 text-sky-700 text-[11px] font-bold hover:bg-sky-100">🖨️</button>
                      </td>
                    </Tr>
                    {isOpen && (
                      <tr>
                        <td colSpan={12} className="px-4 py-3 bg-sky-50/40 border-b border-sky-100">
                          <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                            <div className="text-[11px] font-bold text-slate-600">
                              {v.voucher_no} · {fiscalYears.find((f: any) => String(f.id) === String(v.fiscal_year))?.name || '—'}
                              {v.ref_no ? ` · Ref ${v.ref_no}` : ''}
                            </div>
                            <button onClick={() => printVoucher(v)} className="text-[11px] font-bold text-sky-700 hover:underline">🖨️ Print this voucher</button>
                          </div>
                          <table className="cute-table w-full text-[11px]"><caption className="cute-caption">📋 Voucher Report</caption>
                            <thead><tr className="text-left text-slate-400">
                              <th className="py-1">Code</th><th className="py-1">Account</th><th className="py-1">Narration</th>
                              <th className="py-1 text-right">Debit</th><th className="py-1 text-right">Credit</th>
                            </tr></thead>
                            <tbody>
                              {items.length ? items.map((it: any) => (
                                <tr key={it.id} className="border-t border-sky-100">
                                  <td className="py-1 font-mono text-slate-400">{it.account_code || '-'}</td>
                                  <td className="py-1 font-medium text-slate-700">{it.account_name || '-'}</td>
                                  <td className="py-1 text-slate-500">{it.narration || '-'}</td>
                                  <td className="py-1 text-right">{num(it.debit) > 0 ? fmt(it.debit) : '-'}</td>
                                  <td className="py-1 text-right">{num(it.credit) > 0 ? fmt(it.credit) : '-'}</td>
                                </tr>
                              )) : <tr><td colSpan={5} className="py-2 text-center text-slate-400">No line items</td></tr>}
                              <tr className="border-t border-sky-200 font-bold text-slate-700">
                                <td colSpan={3} className="py-1.5">TOTAL</td>
                                <td className="py-1.5 text-right">{fmt(v.total_debit)}</td>
                                <td className="py-1.5 text-right">{fmt(v.total_credit)}</td>
                              </tr>
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {!rows.length && (
                <tr><td colSpan={12}>
                  <EmptyState theme={THEMES.sky} emoji="🔍" title="No vouchers match these filters" hint="Clear a filter or try a different search term." />
                </td></tr>
              )}
              {rows.length > 0 && (
                <tr className="bg-slate-50 font-bold text-slate-700">
                  <td className="px-3 py-3" colSpan={6}>TOTAL · {rows.length} vouchers</td>
                  <td className="px-3 py-3 text-right"><Money value={totals.debit} tone="slate" strong /></td>
                  <td className="px-3 py-3 text-right"><Money value={totals.credit} tone="amber" strong /></td>
                  <td className="px-3 py-3" colSpan={4}>
                    {Math.abs(totals.debit - totals.credit) < 0.01 ? '✅ Balanced' : '⚠️ Out of balance'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
