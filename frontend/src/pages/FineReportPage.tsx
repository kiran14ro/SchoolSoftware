import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api/client';
import { academicYears } from '../api';
import { useActiveYearId } from '../context/AcademicYearContext';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Badge,
  LoadingState, EmptyState, Field, themeInputCls,
} from '../components/CuteUI';

const theme = THEMES.amber;

interface FineItem {
  student_name: string;
  admission_no: string;
  class_name: string;
  invoice_no: string;
  invoice_status: string;
  fee_head_name: string;
  month: string;
  fine: number;
  fine_waived: number;
  amount: number;
}

interface FineSummary {
  total_fine: string;
  total_waived: string;
  total_net: string;
  total_entries: number;
}

export default function FineReportPage() {
  const activeYearId = useActiveYearId();
  const [rows, setRows] = useState<FineItem[]>([]);
  const [summary, setSummary] = useState<FineSummary | null>(null);
  const [years, setYears] = useState<any[]>([]);
  const [yearId, setYearId] = useState<string>(activeYearId ? String(activeYearId) : 'all');
  const [loading, setLoading] = useState(true);
  const userChangedYear = useRef(false);

  useEffect(() => {
    if (activeYearId && !userChangedYear.current) setYearId(String(activeYearId));
  }, [activeYearId]);

  useEffect(() => {
    academicYears.list().then(r => setYears(r.data.results || [])).catch(() => setYears([]));
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const params: Record<string, string> = {};
        if (yearId && yearId !== 'all') params.academic_year = yearId;
        const { data } = await api.get('/reports/applied-fines/', { params });
        const collected: FineItem[] = [];
        for (const s of data.results || []) {
          for (const it of s.items || []) {
            const fine = Number(it.fine || 0);
            const waived = Number(it.fine_waived || 0);
            collected.push({
              student_name: s.student_name || '',
              admission_no: s.admission_no || '',
              class_name: s.class_name || '',
              invoice_no: it.invoice_no || '',
              invoice_status: it.invoice_status || '—',
              fee_head_name: it.fee_head || '',
              month: it.month || '—',
              fine,
              fine_waived: waived,
              amount: Number(it.net ?? (fine - waived)),
            });
          }
        }
        if (alive) {
          setRows(collected);
          setSummary(data.summary || null);
        }
      } catch (err: any) {
        if (alive) toast.error(err?.response?.data?.detail || 'Failed to load fine report');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [yearId]);

  const totalFine = Number(summary?.total_fine ?? rows.reduce((s, r) => s + r.fine, 0));
  const totalWaived = Number(summary?.total_waived ?? rows.reduce((s, r) => s + r.fine_waived, 0));
  const netCollectible = Number(summary?.total_net ?? (totalFine - totalWaived));

  const handlePrint = () => {
    const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const fmt = (v: any) => Number(v || 0).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const html = `<!DOCTYPE html><html><head><title>Fine Report</title>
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
  th, td { border: 1px solid #d1d5db; padding: 6px 8px; font-size: 11px; }
  th { background: #f3f4f6; } td.right { text-align: right; }
  tfoot td { font-weight: 700; background: #f9fafb; }
  @media print { body { padding: 0; } }
</style></head><body>
  <h1>Fine Report</h1>
  <div class="meta">Generated: ${new Date().toLocaleString()} &nbsp;·&nbsp; Fine entries: ${rows.length}</div>
  <div class="summary">
    <div class="box"><h3>Fine Entries</h3><div class="val">${rows.length}</div></div>
    <div class="box"><h3>Total Fine</h3><div class="val">${fmt(totalFine)}</div></div>
    <div class="box"><h3>Waived</h3><div class="val">${fmt(totalWaived)}</div></div>
    <div class="box"><h3>Net Collectible</h3><div class="val">${fmt(netCollectible)}</div></div>
  </div>
  <table class="cute-table"><thead><tr><th>Student</th><th>Invoice</th><th>Fee Head</th><th>Month</th><th>Status</th><th class="right">Fine</th><th class="right">Waived</th><th class="right">Net</th></tr></thead>
  <tbody>${rows.map(r => `<tr><td>${esc(r.student_name)}</td><td>${esc(r.invoice_no)}</td><td>${esc(r.fee_head_name)}</td><td>${esc(r.month)}</td><td>${esc(r.invoice_status)}</td><td class="right">${fmt(r.fine)}</td><td class="right">${fmt(r.fine_waived)}</td><td class="right">${fmt(r.amount)}</td></tr>`).join('')}</tbody>
  <tfoot><tr><td colspan="5"><b>Total</b></td><td class="right"><b>${fmt(totalFine)}</b></td><td class="right"><b>${fmt(totalWaived)}</b></td><td class="right"><b>${fmt(netCollectible)}</b></td></tr></tfoot></table>
  <script>window.onload = function(){ window.print(); };</script>
</body></html>`;
    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); }
  };

  if (loading) {
    return <div className="max-w-4xl mx-auto"><Panel><LoadingState theme={theme} label="Loading fine report…" /></Panel></div>;
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader theme={theme} dense emoji="⚠️" decor={['💰', '📋', '✨']}
        title="Fine Report"
        subtitle="Fines charged to students — status and waived amounts"
        badge={{ emoji: '⚠️', value: rows.length, label: 'Fines' }} />

      <Panel>
        <div className="p-4 max-w-sm">
          <Field label="Academic Year">
            <select value={yearId} onChange={e => { userChangedYear.current = true; setYearId(e.target.value); }} className={`${themeInputCls(theme)} w-full`}>
              <option value="all">All academic years</option>
              {years.map(y => <option key={y.id} value={y.id}>{y.name}{y.is_current ? ' (Running)' : ''}</option>)}
            </select>
          </Field>
        </div>
      </Panel>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="⚠️" label="Fine Entries" tint="bg-amber-400"
          value={rows.length} hint="Charged fines" />
        <StatCard dense theme={theme} emoji="💰" label="Total Fine" tint="bg-rose-400"
          value={`Rs. ${totalFine.toLocaleString()}`} hint="Gross fine" />
        <StatCard dense theme={theme} emoji="🤝" label="Waived" tint="bg-slate-400"
          value={`Rs. ${totalWaived.toLocaleString()}`} hint="Forgiven" />
        <StatCard dense theme={theme} emoji="💵" label="Net Collectible" tint="bg-emerald-400"
          value={`Rs. ${netCollectible.toLocaleString()}`} hint="Due" />
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={handlePrint}
          className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:shadow-md">
          🖨️ Print Fine Report
        </button>
      </div>

      {rows.length === 0 ? (
        <Panel>
          <EmptyState theme={theme} emoji="🎉" title="No fines charged"
            hint="No invoice items have fines for this academic year — great!" />
        </Panel>
      ) : (
        <Panel className="p-4">
          <SectionTitle emoji="⚠️" title="Fine Details" sub={`${rows.length} fine entries`} />
          <div className="mt-3 overflow-x-auto">
            <table className="cute-table w-full text-left text-xs"><caption className="cute-caption">📋 Fine Report</caption>
              <thead>
                <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                  <th className="pb-2 font-bold">Student</th>
                  <th className="pb-2 font-bold">Invoice</th>
                  <th className="pb-2 font-bold">Fee Head</th>
                  <th className="pb-2 font-bold">Month</th>
                  <th className="pb-2 font-bold">Status</th>
                  <th className="pb-2 font-bold text-right">Fine</th>
                  <th className="pb-2 font-bold text-right">Waived</th>
                  <th className="pb-2 font-bold text-right">Net</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="py-2 font-medium text-slate-700">{r.student_name}</td>
                    <td className="py-2 font-mono text-slate-500">{r.invoice_no}</td>
                    <td className="py-2 text-slate-600">{r.fee_head_name}</td>
                    <td className="py-2 text-slate-600">{r.month}</td>
                    <td className="py-2"><Badge tone={r.invoice_status === 'paid' ? 'emerald' : 'amber'}>{r.invoice_status}</Badge></td>
                    <td className="py-2 text-right font-mono text-rose-600">Rs. {r.fine.toLocaleString()}</td>
                    <td className="py-2 text-right font-mono text-slate-600">Rs. {r.fine_waived.toLocaleString()}</td>
                    <td className="py-2 text-right font-mono font-bold text-slate-700">Rs. {r.amount.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200">
                  <td colSpan={5} className="py-2 font-bold text-slate-700">Total ({rows.length})</td>
                  <td className="py-2 text-right font-mono font-bold text-rose-600">Rs. {totalFine.toLocaleString()}</td>
                  <td className="py-2 text-right font-mono font-bold text-slate-700">Rs. {totalWaived.toLocaleString()}</td>
                  <td className="py-2 text-right font-mono font-bold text-emerald-600">Rs. {netCollectible.toLocaleString()}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}
