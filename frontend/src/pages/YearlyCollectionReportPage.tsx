import { useEffect, useMemo, useState } from 'react';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  LoadingState, EmptyState, Badge, Money, Field, themeInputCls, SearchInput,
} from '../components/CuteUI';

const API = '/api';
const h = () => ({ Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` });
const fmt = (v: any) => `Rs. ${Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function YearlyCollectionReportPage() {
  const { currentYear } = useActiveAcademicYear();
  const [loading, setLoading] = useState(true);
  const [years, setYears] = useState<any[]>([]);
  const [data, setData] = useState<any>({ summary: {}, yearly_summary: [], students: [] });
  const [academicYear, setAcademicYear] = useState('');
  const [yearBs, setYearBs] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    fetch(`${API}/students/academic-years/`, { headers: h() }).then(r => r.json()).then(d => setYears(d.results || d || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (currentYear?.id && !academicYear) setAcademicYear(String(currentYear.id));
  }, [currentYear?.id, academicYear]);

  const load = async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (academicYear) params.set('academic_year', academicYear);
    if (yearBs) params.set('year_bs', yearBs);
    if (search.trim()) params.set('search', search.trim());
    try {
      const res = await fetch(`${API}/reports/yearly-collection/?${params}`, { headers: h() });
      const json = await res.json();
      setData(json || { summary: {}, yearly_summary: [], students: [] });
    } catch {
      setData({ summary: {}, yearly_summary: [], students: [] });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [academicYear, yearBs, search]);

  const summary = data.summary || {};
  const yearlyRows = data.yearly_summary || [];
  const students = data.students || [];

  const yearOptions = useMemo(() => {
    const vals = Array.from(new Set(yearlyRows.map((r: any) => r.year_bs).filter(Boolean)));
    return vals as string[];
  }, [yearlyRows]);

  const printReport = () => {
    const body = students.map((r: any, i: number) => `
      <tr>
        <td>${i + 1}</td><td>${r.year_bs || ''}</td><td>${r.student__admission_no || ''}</td><td>${r.student_name || ''}</td>
        <td>${r.class_name || ''} ${r.section_name ? '- ' + r.section_name : ''}</td><td>${r.academic_year__name || ''}</td>
        <td style="text-align:right">${r.receipt_count || 0}</td><td style="text-align:right">${fmt(r.cash_amount)}</td>
        <td style="text-align:right">${fmt(r.digital_amount)}</td><td style="text-align:right;font-weight:700">${fmt(r.total_amount)}</td><td>${r.last_payment_bs || ''}</td>
      </tr>`).join('');
    const html = `<!doctype html><html><head><title>Yearly Collection Report</title>
      <style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}
body{font-family:system-ui,sans-serif;margin:24px;color:#0f172a}h1{margin:0}.muted{color:#64748b;font-size:12px;margin:4px 0 16px}
      .cards{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin-bottom:16px}.card{border:1px solid #e2e8f0;border-radius:12px;padding:10px;background:#f8fafc}
      .label{font-size:11px;color:#64748b;font-weight:700;text-transform:uppercase}.value{font-size:14px;font-weight:800;margin-top:2px}
      table{width:100%;border-collapse:collapse}th,td{border:1px solid #e2e8f0;padding:8px;font-size:12px}th{background:#f1f5f9;text-align:left}
      .actions{margin-bottom:16px}@media print{.actions{display:none}body{margin:.5in}}button{padding:10px 16px;border:0;border-radius:10px;background:#0ea5e9;color:#fff;font-weight:700;cursor:pointer}</style></head><body>
      <div class="actions"><button onclick="window.print()">🖨️ Print</button></div>
      <h1>Yearly Collection Report</h1><div class="muted">Live payments only. Reversed/hidden payments excluded.</div>
      <div class="cards">
        <div class="card"><div class="label">Receipts</div><div class="value">${summary.receipt_count || 0}</div></div>
        <div class="card"><div class="label">Students</div><div class="value">${summary.student_count || 0}</div></div>
        <div class="card"><div class="label">Cash</div><div class="value">${fmt(summary.cash_amount)}</div></div>
        <div class="card"><div class="label">Digital</div><div class="value">${fmt(summary.digital_amount)}</div></div>
        <div class="card"><div class="label">Total</div><div class="value">${fmt(summary.total_amount)}</div></div>
      </div>
      <table class="cute-table"><thead><tr><th>#</th><th>Year BS</th><th>Adm No</th><th>Student</th><th>Class</th><th>Academic Year</th><th style="text-align:right">Receipts</th><th style="text-align:right">Cash</th><th style="text-align:right">Digital</th><th style="text-align:right">Total</th><th>Last Pay BS</th></tr></thead>
      <tbody>${body || '<tr><td colspan="11" style="text-align:center;color:#64748b">No records</td></tr>'}</tbody></table>
      <script>setTimeout(()=>{try{window.print()}catch(e){}},300)</script></body></html>`;
    const w = window.open('', '_blank');
    if (!w) return alert('Popup blocked. Allow popups to print.');
    w.document.write(html); w.document.close();
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="📅" title="Yearly Collection Report"
        subtitle="Year-wise collection and student-wise payment details"
        badge={{ emoji: '💰', value: fmt(summary.total_amount), label: 'Total Collected' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="🧾" label="Receipts" value={summary.receipt_count || 0} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="👨‍🎓" label="Students Paid" value={summary.student_count || 0} tint="bg-indigo-400" />
        <StatCard dense theme={THEMES.sky} emoji="💵" label="Cash" value={fmt(summary.cash_amount)} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="🏦" label="Digital" value={fmt(summary.digital_amount)} tint="bg-violet-400" />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Total Collected" value={fmt(summary.total_amount)} tint="bg-amber-400" />
      </div>

      <Panel>
        <div className="p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <Field label="Academic Year">
            <select value={academicYear} onChange={e => setAcademicYear(e.target.value)} className={themeInputCls(THEMES.sky)}>
              <option value="">All Academic Years</option>
              {years.map((y: any) => <option key={y.id} value={y.id}>{y.name}</option>)}
            </select>
          </Field>
          <Field label="Year (BS)">
            <select value={yearBs} onChange={e => setYearBs(e.target.value)} className={themeInputCls(THEMES.sky)}>
              <option value="">All Years</option>
              {yearOptions.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </Field>
          <Field label="Search Student / Receipt">
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Name, admission no, receipt..." className={themeInputCls(THEMES.sky)} />
          </Field>
          <div className="flex gap-2">
            <button onClick={load} className="px-4 py-2.5 rounded-2xl bg-sky-500 text-white text-sm font-bold">Refresh</button>
            <button onClick={printReport} className="px-4 py-2.5 rounded-2xl bg-emerald-500 text-white text-sm font-bold">🖨️ Print</button>
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60"><SectionTitle emoji="📆" title="Year-wise Summary" sub="Collection totals by BS year" /></div>
        <div className="overflow-x-auto">
          <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Yearly Collection Report</caption>
            <thead className="bg-slate-50/60 border-b border-slate-100"><tr>
              <Th>Year (BS)</Th><Th>Academic Year</Th><Th align="right">Receipts</Th><Th align="right">Students</Th><Th align="right">Cash</Th><Th align="right">Digital</Th><Th align="right">Total</Th>
            </tr></thead>
            <tbody>
              {yearlyRows.map((r: any, i: number) => (
                <Tr key={i} theme={THEMES.sky}>
                  <td className="px-3 py-2.5 font-bold text-slate-700">{r.year_bs || '-'}</td>
                  <td className="px-3 py-2.5">{r.academic_year__name || '-'}</td>
                  <td className="px-3 py-2.5 text-right">{r.receipt_count}</td>
                  <td className="px-3 py-2.5 text-right">{r.student_count}</td>
                  <td className="px-3 py-2.5 text-right"><Money value={r.cash_amount} tone="emerald" /></td>
                  <td className="px-3 py-2.5 text-right"><Money value={r.digital_amount} tone="amber" /></td>
                  <td className="px-3 py-2.5 text-right"><Money value={r.total_amount} tone="slate" strong /></td>
                </Tr>
              ))}
              {!loading && yearlyRows.length === 0 && <tr><td colSpan={7}><EmptyState theme={THEMES.sky} emoji="📅" title="No yearly collection found" hint="Try changing academic year or filters." /></td></tr>}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2 flex-wrap">
          <SectionTitle emoji="👨‍🎓" title="Student-wise Collection" sub="Who paid how much in selected year/filter" />
          <Badge tone="sky">{students.length} rows</Badge>
        </div>
        {loading ? <LoadingState theme={THEMES.sky} label="Loading yearly collection..." /> : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Yearly Collection Report</caption>
              <thead className="bg-slate-50/60 border-b border-slate-100"><tr>
                <Th>#</Th><Th>Year</Th><Th>Adm No</Th><Th>Student</Th><Th>Class</Th><Th>Academic Year</Th><Th align="right">Receipts</Th><Th align="right">Cash</Th><Th align="right">Digital</Th><Th align="right">Total</Th><Th>Last Payment (BS)</Th>
              </tr></thead>
              <tbody>
                {students.map((r: any, i: number) => (
                  <Tr key={`${r.student_id}-${r.year_bs}-${i}`} theme={THEMES.sky}>
                    <td className="px-3 py-2.5 text-slate-400 text-xs font-bold">{i + 1}</td>
                    <td className="px-3 py-2.5">{r.year_bs || '-'}</td>
                    <td className="px-3 py-2.5 font-mono text-[11px]">{r.student__admission_no || '-'}</td>
                    <td className="px-3 py-2.5 font-bold text-slate-700">{r.student_name || '-'}</td>
                    <td className="px-3 py-2.5"><Badge tone="sky">{r.class_name || '-'}{r.section_name ? ` - ${r.section_name}` : ''}</Badge></td>
                    <td className="px-3 py-2.5 text-xs">{r.academic_year__name || '-'}</td>
                    <td className="px-3 py-2.5 text-right">{r.receipt_count}</td>
                    <td className="px-3 py-2.5 text-right"><Money value={r.cash_amount} tone="emerald" /></td>
                    <td className="px-3 py-2.5 text-right"><Money value={r.digital_amount} tone="amber" /></td>
                    <td className="px-3 py-2.5 text-right"><Money value={r.total_amount} tone="slate" strong /></td>
                    <td className="px-3 py-2.5 font-mono text-[11px]">{r.last_payment_bs || '-'}</td>
                  </Tr>
                ))}
                {!loading && students.length === 0 && <tr><td colSpan={11}><EmptyState theme={THEMES.sky} emoji="🧾" title="No student payments found" hint="Change filters or select a different year." /></td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
