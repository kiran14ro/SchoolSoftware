import { useEffect, useState } from 'react';
import NepaliDateField from '../components/NepaliDateField';
import { THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr, LoadingState, EmptyState, Badge, Money, Field, themeInputCls } from '../components/CuteUI';

const API = '/api';
const h = () => ({ Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` });
const fmt = (v: any) => `Rs. ${Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function ClassWiseCollectionReportPage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>({ summary: {}, rows: [] });
  const [classes, setClasses] = useState<any[]>([]);
  const [classRoom, setClassRoom] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [fromBs, setFromBs] = useState('');
  const [toBs, setToBs] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => { fetch(`${API}/students/classrooms/?page_size=500`, { headers: h() }).then(r => r.json()).then(d => setClasses(Array.isArray(d) ? d : (d.results || []))).catch(() => setClasses([])); }, []);

  const load = async () => {
    setLoading(true);
    const p = new URLSearchParams();
    if (classRoom) p.set('class_room', classRoom);
    if (fromDate) p.set('date_from', fromDate);
    if (toDate) p.set('date_to', toDate);
    if (search.trim()) p.set('search', search.trim());
    try {
      const r = await fetch(`${API}/reports/class-wise-collection/?${p}`, { headers: h() });
      const j = await r.json();
      setData(j || { summary: {}, rows: [] });
    } catch { setData({ summary: {}, rows: [] }); }
    finally { setLoading(false); }
  };

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [classRoom, fromDate, toDate, search]);

  const summary = data.summary || {};
  const rows = data.rows || [];

  const printReport = () => {
    const body = rows.map((r: any, i: number) => `<tr><td>${i + 1}</td><td>${r.class_name || ''}</td><td style="text-align:right">${r.student_count || 0}</td><td style="text-align:right">${r.receipt_count || 0}</td><td style="text-align:right">${fmt(r.cash_amount)}</td><td style="text-align:right">${fmt(r.digital_amount)}</td><td style="text-align:right;font-weight:700">${fmt(r.total_collected)}</td><td style="text-align:right">${fmt(r.total_due)}</td></tr>`).join('');
    const html = `<!doctype html><html><head><title>Class Wise Collection Report</title><style>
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
      <h1>Class Wise Collection Report</h1><div class="muted">Live payments by class. Reversed/hidden payments excluded. Due shown from invoices.</div>
      <div class="cards">
        <div class="card"><div class="label">Classes</div><div class="value">${summary.class_count || 0}</div></div>
        <div class="card"><div class="label">Collected</div><div class="value">${fmt(summary.total_collected)}</div></div>
        <div class="card"><div class="label">Cash / Digital</div><div class="value">${fmt(summary.cash_amount)} / ${fmt(summary.digital_amount)}</div></div>
        <div class="card"><div class="label">Outstanding Due</div><div class="value">${fmt(summary.total_due)}</div></div>
      </div>
      <table class="cute-table"><thead><tr><th>#</th><th>Class</th><th style="text-align:right">Students Paid</th><th style="text-align:right">Receipts</th><th style="text-align:right">Cash</th><th style="text-align:right">Digital</th><th style="text-align:right">Collected</th><th style="text-align:right">Due</th></tr></thead>
      <tbody>${body || '<tr><td colspan="8" style="text-align:center;color:#64748b">No records</td></tr>'}</tbody></table>
      <script>setTimeout(()=>{try{window.print()}catch(e){}},300)</script></body></html>`;
    const w = window.open('', '_blank'); if (!w) return alert('Popup blocked.'); w.document.write(html); w.document.close();
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="🏫" title="Class Wise Collection Report" subtitle="Live collection totals by class"
        badge={{ emoji: '💰', value: fmt(summary.total_collected), label: 'Total Collected' }} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="🏫" label="Classes" value={summary.class_count || 0} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Collected" value={fmt(summary.total_collected)} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="🏦" label="Cash / Digital" value={`${fmt(summary.cash_amount)} / ${fmt(summary.digital_amount)}`} tint="bg-indigo-400" />
        <StatCard dense theme={THEMES.sky} emoji="⚠️" label="Outstanding Due" value={fmt(summary.total_due)} tint="bg-amber-400" />
      </div>

      <Panel>
        <div className="p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <Field label="Class"><select value={classRoom} onChange={e=>setClassRoom(e.target.value)} className={themeInputCls(THEMES.sky)}><option value="">All Classes</option>{classes.map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="From Date (BS)"><NepaliDateField value={fromBs} onChange={setFromBs} onAdChange={setFromDate} placeholder="YYYY-MM-DD" className="w-full" /></Field>
          <Field label="To Date (BS)"><NepaliDateField value={toBs} onChange={setToBs} onAdChange={setToDate} placeholder="YYYY-MM-DD" className="w-full" /></Field>
          <Field label="Search"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Class name..." className={themeInputCls(THEMES.sky)} /></Field>
          <div className="flex gap-2"><button onClick={load} className="px-4 py-2.5 rounded-2xl bg-sky-500 text-white text-sm font-bold">Refresh</button><button onClick={printReport} className="px-4 py-2.5 rounded-2xl bg-emerald-500 text-white text-sm font-bold">🖨️ Print</button></div>
        </div>
      </Panel>

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2 flex-wrap">
          <SectionTitle emoji="🏫" title="Class-wise Collection" sub="Collected from live payments, due from invoices" />
          <Badge tone="sky">{rows.length} classes</Badge>
        </div>
        {loading ? <LoadingState theme={THEMES.sky} label="Loading class-wise collection..." /> : (
          <div className="overflow-x-auto"><table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Class Wise Collection Report</caption>
            <thead className="bg-slate-50/60 border-b border-slate-100"><tr><Th>#</Th><Th>Class</Th><Th align="right">Students Paid</Th><Th align="right">Receipts</Th><Th align="right">Cash</Th><Th align="right">Digital</Th><Th align="right">Collected</Th><Th align="right">Outstanding Due</Th></tr></thead>
            <tbody>
              {rows.map((r:any,i:number)=>(<Tr key={r.class_id||i} theme={THEMES.sky}>
                <td className="px-3 py-2.5 text-slate-400 text-xs font-bold">{i+1}</td>
                <td className="px-3 py-2.5 font-bold text-slate-700">{r.class_name || 'Unassigned'}</td>
                <td className="px-3 py-2.5 text-right">{r.student_count || 0}</td>
                <td className="px-3 py-2.5 text-right">{r.receipt_count || 0}</td>
                <td className="px-3 py-2.5 text-right"><Money value={r.cash_amount} tone="emerald" /></td>
                <td className="px-3 py-2.5 text-right"><Money value={r.digital_amount} tone="amber" /></td>
                <td className="px-3 py-2.5 text-right"><Money value={r.total_collected} tone="slate" strong /></td>
                <td className="px-3 py-2.5 text-right"><Money value={r.total_due} tone={Number(r.total_due)>0?'rose':'slate'} strong={Number(r.total_due)>0} /></td>
              </Tr>))}
              {!rows.length && <tr><td colSpan={8}><EmptyState theme={THEMES.sky} emoji="🏫" title="No class-wise collection found" hint="Adjust filters or check payment data." /></td></tr>}
            </tbody>
          </table></div>
        )}
      </Panel>
    </div>
  );
}
