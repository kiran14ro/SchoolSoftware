import { useEffect, useMemo, useState } from 'react';
import { THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr, LoadingState, EmptyState, Badge, Money, Field, themeInputCls } from '../components/CuteUI';

const API = '/api';
const h = () => ({ Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` });
const fmt = (v: any) => `Rs. ${Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function DiscountReportPage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>({ summary: {}, results: [] });
  const [classes, setClasses] = useState<any[]>([]);
  const [classRoom, setClassRoom] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'student' | 'detail'>('student');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetch(`${API}/students/classrooms/?page_size=500`, { headers: h() })
      .then(r => r.json()).then(d => setClasses(Array.isArray(d) ? d : (d.results || []))).catch(() => setClasses([]));
  }, []);

  const load = async () => {
    setLoading(true);
    const p = new URLSearchParams({ page_size: '1000' });
    if (classRoom) p.set('class_room', classRoom);
    if (status) p.set('status', status);
    if (search.trim()) p.set('search', search.trim());
    try {
      const r = await fetch(`${API}/fees/discounts/student_discounts/?${p}`, { headers: h() });
      const j = await r.json();
      setData(j || { summary: {}, results: [] });
    } catch { setData({ summary: {}, results: [] }); }
    finally { setLoading(false); }
  };

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [classRoom, status, search]);

  const rows: any[] = data.results || [];
  const summary = data.summary || {};

  const grouped = useMemo(() => {
    const map = new Map<string, any>();
    for (const r of rows) {
      const k = String(r.student_id);
      if (!map.has(k)) {
        map.set(k, {
          student_id: r.student_id, student_name: r.student_name, admission_no: r.admission_no,
          class_name: r.class_name, section_name: r.section_name, records: [],
          total_discount: 0, total_original: 0, total_net: 0, feeHeads: new Set<string>(),
          last_date_bs: r.invoice_date_bs || r.invoice_date || '', statuses: new Set<string>(),
        });
      }
      const g = map.get(k);
      g.records.push(r);
      g.total_discount += Number(r.discount_amount || 0);
      g.total_original += Number(r.original_amount || 0);
      g.total_net += Number(r.discounted_amount || 0);
      if (r.fee_head_name) g.feeHeads.add(r.fee_head_name);
      if (r.status) g.statuses.add(r.status);
      const d = r.invoice_date_bs || r.invoice_date || '';
      if (d > (g.last_date_bs || '')) g.last_date_bs = d;
    }
    return Array.from(map.values()).map(g => ({
      ...g, feeHeads: Array.from(g.feeHeads), statuses: Array.from(g.statuses),
    })).sort((a, b) => b.total_discount - a.total_discount);
  }, [rows]);

  const avgDiscount = grouped.length ? Number(summary.total_discount || 0) / grouped.length : 0;

  const printReport = () => {
    const body = view === 'student'
      ? grouped.map((g: any, i: number) => `<tr>
          <td>${i + 1}</td><td>${g.admission_no || ''}</td><td>${g.student_name || ''}</td><td>${g.class_name || ''}${g.section_name ? ' - '+g.section_name : ''}</td>
          <td>${g.records.length}</td><td>${g.feeHeads.join(', ')}</td><td style="text-align:right">${fmt(g.total_original)}</td>
          <td style="text-align:right;font-weight:700;color:#059669">${fmt(g.total_discount)}</td><td style="text-align:right">${fmt(g.total_net)}</td><td>${g.last_date_bs || ''}</td>
        </tr>`).join('')
      : rows.map((r: any, i: number) => `<tr>
          <td>${i + 1}</td><td>${r.invoice_date_bs || r.invoice_date || ''}</td><td>${r.invoice_no || ''}</td><td>${r.student_name || ''}</td><td>${r.class_name || ''}</td>
          <td>${r.fee_head_name || ''}</td><td>${r.discount_type === 'percentage' ? Number(r.discount_pct||0)+'%' : 'Fixed'}</td>
          <td style="text-align:right">${fmt(r.original_amount)}</td><td style="text-align:right;font-weight:700;color:#059669">${fmt(r.discount_amount)}</td><td>${r.status || ''}</td>
        </tr>`).join('');
    const head = view === 'student'
      ? '<tr><th>#</th><th>Adm No</th><th>Student</th><th>Class</th><th>Discount Items</th><th>Fee Heads</th><th style="text-align:right">Original</th><th style="text-align:right">Discount</th><th style="text-align:right">Net</th><th>Last Date BS</th></tr>'
      : '<tr><th>#</th><th>Date BS</th><th>Invoice</th><th>Student</th><th>Class</th><th>Fee Head</th><th>Type</th><th style="text-align:right">Original</th><th style="text-align:right">Discount</th><th>Status</th></tr>';
    const html = `<!doctype html><html><head><title>Discount Report</title><style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}

      body{font-family:system-ui,sans-serif;margin:24px;color:#0f172a}h1{margin:0}.muted{color:#64748b;font-size:12px;margin:4px 0 16px}
      .cards{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:16px}.card{border:1px solid #e2e8f0;border-radius:12px;padding:10px;background:#f8fafc}
      .label{font-size:11px;color:#64748b;font-weight:700;text-transform:uppercase}.value{font-size:14px;font-weight:800;margin-top:2px}
      table{width:100%;border-collapse:collapse}th,td{border:1px solid #e2e8f0;padding:8px;font-size:11px;vertical-align:top}th{background:#f1f5f9;text-align:left}
      .actions{margin-bottom:16px}@media print{.actions{display:none}body{margin:.5in}}button{padding:10px 16px;border:0;border-radius:10px;background:#0ea5e9;color:#fff;font-weight:700}
    </style></head><body><div class="actions"><button onclick="window.print()">🖨️ Print</button></div>
      <h1>Discount Report</h1><div class="muted">Shows only applied discounts on fee invoice items. Not all fee data.</div>
      <div class="cards">
        <div class="card"><div class="label">Students Discounted</div><div class="value">${grouped.length}</div></div>
        <div class="card"><div class="label">Discount Records</div><div class="value">${summary.count || 0}</div></div>
        <div class="card"><div class="label">Total Discount</div><div class="value">${fmt(summary.total_discount)}</div></div>
        <div class="card"><div class="label">Avg / Student</div><div class="value">${fmt(avgDiscount)}</div></div>
      </div>
      <table class="cute-table"><thead>${head}</thead><tbody>${body || '<tr><td colspan="10" style="text-align:center;color:#64748b">No records</td></tr>'}</tbody></table>
      <script>setTimeout(()=>{try{window.print()}catch(e){}},300)</script></body></html>`;
    const w = window.open('', '_blank'); if (!w) return alert('Popup blocked.'); w.document.write(html); w.document.close();
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="🏷️" title="Discount Report"
        subtitle="Only students with discount — who got discount, how much, and on which fee"
        badge={{ emoji: '💰', value: fmt(summary.total_discount), label: 'Total Discount' }} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="👨‍🎓" label="Students Discounted" value={grouped.length} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="🧾" label="Discount Records" value={summary.count || 0} tint="bg-indigo-400" />
        <StatCard dense theme={THEMES.sky} emoji="🏷️" label="Total Discount" value={fmt(summary.total_discount)} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="📊" label="Avg / Student" value={fmt(avgDiscount)} tint="bg-amber-400" />
      </div>

      <Panel>
        <div className="p-4 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <Field label="Class"><select value={classRoom} onChange={e=>setClassRoom(e.target.value)} className={themeInputCls(THEMES.sky)}><option value="">All Classes</option>{classes.map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="Status"><select value={status} onChange={e=>setStatus(e.target.value)} className={themeInputCls(THEMES.sky)}><option value="">All</option><option value="paid">Paid</option><option value="partial">Partial</option><option value="unpaid">Unpaid</option></select></Field>
          <Field label="Search"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Student, admission, invoice..." className={themeInputCls(THEMES.sky)} /></Field>
          <Field label="View">
            <div className="flex rounded-2xl border border-slate-200 overflow-hidden">
              <button onClick={()=>setView('student')} className={`flex-1 px-3 py-2.5 text-xs font-bold ${view==='student'?'bg-sky-500 text-white':'bg-white text-slate-600'}`}>By Student</button>
              <button onClick={()=>setView('detail')} className={`flex-1 px-3 py-2.5 text-xs font-bold ${view==='detail'?'bg-sky-500 text-white':'bg-white text-slate-600'}`}>Detail Rows</button>
            </div>
          </Field>
          <div className="flex gap-2"><button onClick={load} className="px-4 py-2.5 rounded-2xl bg-sky-500 text-white text-sm font-bold">Refresh</button><button onClick={printReport} className="px-4 py-2.5 rounded-2xl bg-emerald-500 text-white text-sm font-bold">🖨️ Print</button></div>
        </div>
      </Panel>

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2 flex-wrap">
          <SectionTitle emoji="🏷️" title={view==='student' ? 'Student-wise Discount Summary' : 'Discount Detail Rows'} sub={view==='student' ? 'One row per student. Click details to see fee-wise discount.' : 'Every discounted invoice fee item.'} />
          <Badge tone="sky">{view==='student' ? `${grouped.length} students` : `${rows.length} rows`}</Badge>
        </div>
        {loading ? <LoadingState theme={THEMES.sky} label="Loading discount report..." /> : view === 'student' ? (
          <div className="overflow-x-auto"><table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Discount Report</caption>
            <thead className="bg-slate-50/60 border-b border-slate-100"><tr><Th>#</Th><Th>Student</Th><Th>Class</Th><Th align="right">Discount Items</Th><Th>Fee Heads</Th><Th align="right">Original</Th><Th align="right">Discount</Th><Th align="right">Net</Th><Th>Last Date (BS)</Th><Th>Details</Th></tr></thead>
            <tbody>
              {grouped.map((g: any, i: number) => {
                const key = String(g.student_id);
                const open = !!expanded[key];
                return (
                  <FragmentRow key={key} g={g} i={i} open={open} onToggle={() => setExpanded(p => ({ ...p, [key]: !p[key] }))} />
                );
              })}
              {!grouped.length && <tr><td colSpan={10}><EmptyState theme={THEMES.sky} emoji="🏷️" title="No discount records found" hint="Only students with applied discounts appear here." /></td></tr>}
            </tbody>
          </table></div>
        ) : (
          <div className="overflow-x-auto"><table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Discount Report</caption>
            <thead className="bg-slate-50/60 border-b border-slate-100"><tr><Th>#</Th><Th>Date (BS)</Th><Th>Invoice</Th><Th>Student</Th><Th>Class</Th><Th>Fee Head</Th><Th>Type</Th><Th align="right">Original</Th><Th align="right">Discount</Th><Th>Status</Th></tr></thead>
            <tbody>
              {rows.map((r:any,i:number)=>(<Tr key={r.id||i} theme={THEMES.sky}>
                <td className="px-3 py-2.5 text-slate-400 text-xs font-bold">{i+1}</td>
                <td className="px-3 py-2.5 font-mono text-[11px]">{r.invoice_date_bs || r.invoice_date || '-'}</td>
                <td className="px-3 py-2.5 font-mono text-[11px]">{r.invoice_no || '-'}</td>
                <td className="px-3 py-2.5"><div className="font-bold text-slate-700">{r.student_name || '-'}</div><div className="text-[11px] text-slate-400">{r.admission_no || ''}</div></td>
                <td className="px-3 py-2.5">{r.class_name || '-'}</td>
                <td className="px-3 py-2.5">{r.fee_head_name || '-'}</td>
                <td className="px-3 py-2.5"><Badge tone="slate">{r.discount_type === 'percentage' ? `${Number(r.discount_pct||0)}%` : 'Fixed'}</Badge></td>
                <td className="px-3 py-2.5 text-right"><Money value={r.original_amount} tone="slate" /></td>
                <td className="px-3 py-2.5 text-right"><Money value={r.discount_amount} tone="emerald" strong /></td>
                <td className="px-3 py-2.5"><Badge tone={r.status==='paid'?'emerald':r.status==='partial'?'amber':'rose'}>{r.status || '-'}</Badge></td>
              </Tr>))}
              {!rows.length && <tr><td colSpan={10}><EmptyState theme={THEMES.sky} emoji="🏷️" title="No discount records found" hint="Adjust filters." /></td></tr>}
            </tbody>
          </table></div>
        )}
      </Panel>
    </div>
  );
}

function FragmentRow({ g, i, open, onToggle }: { g: any; i: number; open: boolean; onToggle: () => void }) {
  return (
    <>
      <Tr theme={THEMES.sky}>
        <td className="px-3 py-2.5 text-slate-400 text-xs font-bold">{i + 1}</td>
        <td className="px-3 py-2.5"><div className="font-bold text-slate-700">{g.student_name}</div><div className="text-[11px] text-slate-400">{g.admission_no || '-'}</div></td>
        <td className="px-3 py-2.5">{g.class_name || '-'}{g.section_name ? ` - ${g.section_name}` : ''}</td>
        <td className="px-3 py-2.5 text-right">{g.records.length}</td>
        <td className="px-3 py-2.5"><div className="flex flex-wrap gap-1">{g.feeHeads.slice(0,3).map((f:string)=><Badge key={f} tone="slate">{f}</Badge>)}{g.feeHeads.length>3 && <Badge tone="sky">+{g.feeHeads.length-3}</Badge>}</div></td>
        <td className="px-3 py-2.5 text-right"><Money value={g.total_original} tone="slate" /></td>
        <td className="px-3 py-2.5 text-right"><Money value={g.total_discount} tone="emerald" strong /></td>
        <td className="px-3 py-2.5 text-right"><Money value={g.total_net} tone="slate" strong /></td>
        <td className="px-3 py-2.5 font-mono text-[11px]">{g.last_date_bs || '-'}</td>
        <td className="px-3 py-2.5"><button onClick={onToggle} className="px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 text-xs font-bold border border-sky-100">{open ? 'Hide' : 'View'}</button></td>
      </Tr>
      {open && (
        <tr>
          <td colSpan={10} className="px-3 py-3 bg-slate-50/60 border-b border-slate-100">
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Discount Report</caption>
                <thead className="bg-slate-50 border-b border-slate-100"><tr><th className="px-3 py-2 text-left">Date (BS)</th><th className="px-3 py-2 text-left">Invoice</th><th className="px-3 py-2 text-left">Fee Head</th><th className="px-3 py-2 text-left">Type</th><th className="px-3 py-2 text-right">Original</th><th className="px-3 py-2 text-right">Discount</th><th className="px-3 py-2 text-right">Net</th><th className="px-3 py-2 text-left">Status</th></tr></thead>
                <tbody>
                  {g.records.map((r:any, idx:number) => (
                    <tr key={r.id||idx} className="border-b border-slate-50 last:border-0">
                      <td className="px-3 py-2 font-mono">{r.invoice_date_bs || r.invoice_date || '-'}</td>
                      <td className="px-3 py-2 font-mono">{r.invoice_no || '-'}</td>
                      <td className="px-3 py-2">{r.fee_head_name || '-'}</td>
                      <td className="px-3 py-2">{r.discount_type==='percentage' ? `${Number(r.discount_pct||0)}%` : 'Fixed'}</td>
                      <td className="px-3 py-2 text-right">{fmt(r.original_amount)}</td>
                      <td className="px-3 py-2 text-right font-bold text-emerald-600">{fmt(r.discount_amount)}</td>
                      <td className="px-3 py-2 text-right">{fmt(r.discounted_amount)}</td>
                      <td className="px-3 py-2">{r.status || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
