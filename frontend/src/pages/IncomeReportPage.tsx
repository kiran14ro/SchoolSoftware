import { useEffect, useMemo, useState } from 'react';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import NepaliDateField from '../components/NepaliDateField';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  LoadingState, EmptyState, Badge, Money, Field, themeInputCls,
} from '../components/CuteUI';

const API = '/api';
const h = () => ({ Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` });
const fmt = (v: any) => `Rs. ${Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const GROUPS = [
  { value: 'category', label: 'Category-wise' },
  { value: 'daily', label: 'Daily' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'account', label: 'Account-wise' },
  { value: 'payment_method', label: 'Payment Method' },
  { value: 'source', label: 'Source-wise' },
  { value: 'session', label: 'Academic Session' },
  { value: 'fiscal_year', label: 'Fiscal Year' },
  { value: 'student', label: 'Student-wise' },
  { value: 'date', label: 'Transaction Detail' },
];

function rowLabel(row: any, groupBy: string) {
  switch (groupBy) {
    case 'category': return row.category__name || row.category__code || '-';
    case 'daily': return row.day || '-';
    case 'monthly': return row.month ? String(row.month).slice(0, 7) : '-';
    case 'account': return row.income_account__name || row.income_account__code || '-';
    case 'payment_method': return row.payment_method || '-';
    case 'source': return row.source_name ? `${row.source_type || 'Source'}: ${row.source_name}` : (row.source_type || '-');
    case 'session': return row.academic_year__name || '-';
    case 'fiscal_year': return row.fiscal_year__name || '-';
    case 'student': return row.student__full_name || row.student__admission_no || `Student #${row.student_id || ''}`;
    default: return row.income_no || row.receipt_no || '-';
  }
}

export default function IncomeReportPage() {
  const { currentYear } = useActiveAcademicYear();
  const [loading, setLoading] = useState(true);
  const [years, setYears] = useState<any[]>([]);
  const [groupBy, setGroupBy] = useState('category');
  const [academicYear, setAcademicYear] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [fromDateBs, setFromDateBs] = useState('');
  const [toDateBs, setToDateBs] = useState('');
  const [report, setReport] = useState<any>({ title: 'Income Report', rows: [], grand_total: '0', count: 0 });

  useEffect(() => {
    fetch(`${API}/students/academic-years/`, { headers: h() }).then(r => r.json()).then(d => setYears(d.results || d || [])).catch(() => {});
  }, []);
  useEffect(() => { if (currentYear?.id && !academicYear) setAcademicYear(String(currentYear.id)); }, [currentYear?.id, academicYear]);

  const load = async () => {
    setLoading(true);
    const params = new URLSearchParams({ group_by: groupBy });
    if (academicYear) params.set('academic_year', academicYear);
    if (fromDate) params.set('from_date', fromDate);
    if (toDate) params.set('to_date', toDate);
    try {
      const res = await fetch(`${API}/income/reports/?${params}`, { headers: h() });
      const data = await res.json();
      setReport(data || { title: 'Income Report', rows: [], grand_total: '0', count: 0 });
    } catch {
      setReport({ title: 'Income Report', rows: [], grand_total: '0', count: 0, error: true });
    } finally { setLoading(false); }
  };

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [groupBy, academicYear, fromDate, toDate]);

  const rows = report.rows || [];
  const grandTotal = Number(report.grand_total || 0);
  const count = Number(report.count || 0);

  const printReport = () => {
    const isDetail = groupBy === 'date';
    const head = isDetail
      ? '<tr><th>Date</th><th>Income No</th><th>Category</th><th>Source/Payer</th><th>Method</th><th style="text-align:right">Amount</th><th>Status</th></tr>'
      : '<tr><th>Group</th><th style="text-align:right">Count</th><th style="text-align:right">Total</th></tr>';
    const body = rows.map((r: any) => isDetail
      ? `<tr><td>${r.date_bs || r.date || ''}</td><td>${r.income_no || ''}</td><td>${r.category || ''}</td><td>${r.payer || r.source || ''}</td><td>${r.payment_method || ''}</td><td style="text-align:right">${fmt(r.amount)}</td><td>${r.status || ''}</td></tr>`
      : `<tr><td>${rowLabel(r, groupBy)}</td><td style="text-align:right">${r.count || 0}</td><td style="text-align:right;font-weight:700">${fmt(r.total)}</td></tr>`
    ).join('');
    const html = `<!doctype html><html><head><title>${report.title || 'Income Report'}</title><style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}

      body{font-family:system-ui,sans-serif;margin:24px;color:#0f172a}h1{margin:0}.muted{color:#64748b;font-size:12px;margin:4px 0 16px}
      .cards{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px}.card{border:1px solid #e2e8f0;border-radius:12px;padding:10px;background:#f8fafc}
      .label{font-size:11px;color:#64748b;font-weight:700;text-transform:uppercase}.value{font-size:14px;font-weight:800;margin-top:2px}
      table{width:100%;border-collapse:collapse}th,td{border:1px solid #e2e8f0;padding:8px;font-size:12px}th{background:#f1f5f9;text-align:left}
      .actions{margin-bottom:16px}@media print{.actions{display:none}body{margin:.5in}}button{padding:10px 16px;border:0;border-radius:10px;background:#0ea5e9;color:#fff;font-weight:700}
    </style></head><body><div class="actions"><button onclick="window.print()">🖨️ Print</button></div>
      <h1>${report.title || 'Income Report'}</h1><div class="muted">Live data from Income module. Cancelled/Reversed excluded from totals.</div>
      <div class="cards"><div class="card"><div class="label">Rows</div><div class="value">${rows.length}</div></div><div class="card"><div class="label">Transactions</div><div class="value">${count}</div></div><div class="card"><div class="label">Grand Total</div><div class="value">${fmt(grandTotal)}</div></div></div>
      <table class="cute-table"><thead>${head}</thead><tbody>${body || '<tr><td colspan="7" style="text-align:center;color:#64748b">No records</td></tr>'}</tbody></table>
      <script>setTimeout(()=>{try{window.print()}catch(e){}},300)</script></body></html>`;
    const w = window.open('', '_blank'); if (!w) return alert('Popup blocked.'); w.document.write(html); w.document.close();
  };

  const isDetail = groupBy === 'date';

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="📈" title="Income Report" subtitle="Live income summary from Income module"
        badge={{ emoji: '💰', value: fmt(grandTotal), label: 'Grand Total' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="📋" label="Rows" value={rows.length} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="🧾" label="Transactions" value={count} tint="bg-indigo-400" />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Grand Total" value={fmt(grandTotal)} tint="bg-emerald-400" />
      </div>

      <Panel>
        <div className="p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <Field label="Group By"><select value={groupBy} onChange={e => setGroupBy(e.target.value)} className={themeInputCls(THEMES.sky)}>{GROUPS.map(g => <option key={g.value} value={g.value}>{g.label}</option>)}</select></Field>
          <Field label="Academic Year"><select value={academicYear} onChange={e => setAcademicYear(e.target.value)} className={themeInputCls(THEMES.sky)}><option value="">All</option>{years.map((y:any)=><option key={y.id} value={y.id}>{y.name}</option>)}</select></Field>
          <Field label="From Date (BS)">
            <NepaliDateField value={fromDateBs} onChange={setFromDateBs} onAdChange={setFromDate} placeholder="YYYY-MM-DD" className="w-full" />
          </Field>
          <Field label="To Date (BS)">
            <NepaliDateField value={toDateBs} onChange={setToDateBs} onAdChange={setToDate} placeholder="YYYY-MM-DD" className="w-full" />
          </Field>
          <div className="flex gap-2"><button onClick={load} className="px-4 py-2.5 rounded-2xl bg-sky-500 text-white text-sm font-bold">Refresh</button><button onClick={printReport} className="px-4 py-2.5 rounded-2xl bg-emerald-500 text-white text-sm font-bold">🖨️ Print</button></div>
        </div>
      </Panel>

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2 flex-wrap">
          <SectionTitle emoji="📈" title={report.title || 'Income Report'} sub="Cancelled/Reversed incomes are excluded from totals" />
          <Badge tone="sky">{rows.length} rows</Badge>
        </div>
        {loading ? <LoadingState theme={THEMES.sky} label="Loading income report..." /> : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Income Report</caption>
              <thead className="bg-slate-50/60 border-b border-slate-100"><tr>
                {isDetail ? (<><Th>Date</Th><Th>Income No</Th><Th>Category</Th><Th>Source/Payer</Th><Th>Method</Th><Th align="right">Amount</Th><Th>Status</Th></>) : (<><Th>Group</Th><Th align="right">Transactions</Th><Th align="right">Total</Th></>)}
              </tr></thead>
              <tbody>
                {rows.map((r: any, i: number) => (
                  <Tr key={i} theme={THEMES.sky}>
                    {isDetail ? (<>
                      <td className="px-3 py-2.5 font-mono text-[11px]">{r.date_bs || r.date || '-'}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px]">{r.income_no || '-'}</td>
                      <td className="px-3 py-2.5">{r.category || '-'}</td>
                      <td className="px-3 py-2.5">{r.payer || r.source || '-'}</td>
                      <td className="px-3 py-2.5"><Badge tone="slate">{r.payment_method || '-'}</Badge></td>
                      <td className="px-3 py-2.5 text-right"><Money value={r.amount} tone="emerald" strong /></td>
                      <td className="px-3 py-2.5"><Badge tone={r.status === 'Posted' ? 'emerald' : r.status === 'Cancelled' ? 'rose' : 'amber'}>{r.status || '-'}</Badge></td>
                    </>) : (<>
                      <td className="px-3 py-2.5 font-bold text-slate-700">{rowLabel(r, groupBy)}</td>
                      <td className="px-3 py-2.5 text-right">{r.count || 0}</td>
                      <td className="px-3 py-2.5 text-right"><Money value={r.total} tone="emerald" strong /></td>
                    </>)}
                  </Tr>
                ))}
                {!loading && rows.length === 0 && <tr><td colSpan={isDetail ? 7 : 3}><EmptyState theme={THEMES.sky} emoji="📈" title="No income records found" hint="Adjust filters or add income transactions." /></td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
