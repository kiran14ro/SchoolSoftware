import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { reports } from '../api';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Badge,
  LoadingState, EmptyState,
} from '../components/CuteUI';

const theme = THEMES.amber;

interface OutstandingRow {
  student_id: number;
  class_room_id: number;
  admission_no: string;
  student_name: string;
  class_name: string;
  section_name: string;
  total_invoice: string | number;
  total_paid: string | number;
  discount: string | number;
  fine: string | number;
  outstanding: string | number;
  credit: string | number;
}

export default function StudentLedgerPage() {
  const [rows, setRows] = useState<OutstandingRow[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [sections, setSections] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const res = await reports.outstanding({});
        if (!alive) return;
        const data = res.data as { results?: OutstandingRow[]; summary?: any; sections?: string[] };
        setRows(data.results || []);
        setSummary(data.summary || null);
        setSections(data.sections || []);
      } catch (err: any) {
        if (alive) toast.error('Failed to load student ledger');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const totalInvoiced = rows.reduce((s, r) => s + Number(r.total_invoice || 0), 0);
  const totalPaid = rows.reduce((s, r) => s + Number(r.total_paid || 0), 0);
  const totalOutstanding = rows.reduce((s, r) => s + Number(r.outstanding || 0), 0);
  const totalCredit = rows.reduce((s, r) => s + Number(r.credit || 0), 0);

  const handlePrint = () => {
    const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const fmt = (v: any) => Number(v || 0).toLocaleString();
    const html = `<!DOCTYPE html><html><head><title>Student Ledger</title>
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
  <h1>Student Ledger Report</h1>
  <div class="meta">Generated: ${new Date().toLocaleString()} &nbsp;·&nbsp; Students: ${rows.length}</div>
  <div class="summary">
    <div class="box"><h3>Students</h3><div class="val">${rows.length}</div></div>
    <div class="box"><h3>Total Invoiced</h3><div class="val">${fmt(totalInvoiced)}</div></div>
    <div class="box"><h3>Total Paid</h3><div class="val">${fmt(totalPaid)}</div></div>
    <div class="box"><h3>Outstanding</h3><div class="val">${fmt(totalOutstanding)}</div></div>
    <div class="box"><h3>Credit</h3><div class="val">${fmt(totalCredit)}</div></div>
  </div>
  <table class="cute-table"><thead><tr><th>Admission No</th><th>Student</th><th>Class</th><th>Section</th><th class="right">Invoiced</th><th class="right">Paid</th><th class="right">Discount</th><th class="right">Fine</th><th class="right">Outstanding</th><th class="right">Credit</th></tr></thead>
  <tbody>${rows.map(r => `<tr><td>${esc(r.admission_no)}</td><td>${esc(r.student_name)}</td><td>${esc(r.class_name)}</td><td>${esc(r.section_name)}</td><td class="right">${fmt(r.total_invoice)}</td><td class="right">${fmt(r.total_paid)}</td><td class="right">${fmt(r.discount)}</td><td class="right">${fmt(r.fine)}</td><td class="right">${fmt(r.outstanding)}</td><td class="right">${fmt(r.credit)}</td></tr>`).join('')}</tbody>
  <tfoot><tr><td colspan="4"><b>Total</b></td><td class="right"><b>${fmt(totalInvoiced)}</b></td><td class="right"><b>${fmt(totalPaid)}</b></td><td class="right"><b>${fmt(rows.reduce((s,r)=>s+Number(r.discount||0),0))}</b></td><td class="right"><b>${fmt(rows.reduce((s,r)=>s+Number(r.fine||0),0))}</b></td><td class="right"><b>${fmt(totalOutstanding)}</b></td><td class="right"><b>${fmt(totalCredit)}</b></td></tr></tfoot></table>
  <script>window.onload = function(){ window.print(); };</script>
</body></html>`;
    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); }
  };

  if (loading) {
    return <div className="max-w-4xl mx-auto"><Panel><LoadingState theme={theme} label="Loading student ledger…" /></Panel></div>;
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader theme={theme} dense emoji="🎓" decor={['📚', '💰', '✨']}
        title="Student Ledger"
        subtitle="Student-wise fees, payments and outstanding balance"
        badge={{ emoji: '🎓', value: rows.length, label: 'Students' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="👥" label="Students with Dues" tint="bg-violet-400"
          value={rows.length} hint="Outstanding > 0" />
        <StatCard dense theme={theme} emoji="🧾" label="Total Invoiced" tint="bg-sky-400"
          value={`Rs. ${totalInvoiced.toLocaleString()}`} hint="Billed amount" />
        <StatCard dense theme={theme} emoji="💵" label="Total Paid" tint="bg-emerald-400"
          value={`Rs. ${totalPaid.toLocaleString()}`} hint="Collected" />
        <StatCard dense theme={theme} emoji="⏳" label="Outstanding" tint="bg-rose-400"
          value={`Rs. ${totalOutstanding.toLocaleString()}`} hint="Due amount" />
        <StatCard dense theme={theme} emoji="💳" label="Credit" tint="bg-amber-400"
          value={`Rs. ${totalCredit.toLocaleString()}`} hint="Advance" />
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={handlePrint}
          className="rounded-xl bg-gradient-to-r from-violet-500 to-indigo-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:shadow-md">
          🖨️ Print Student Ledger
        </button>
      </div>

      {rows.length === 0 ? (
        <Panel>
          <EmptyState theme={theme} emoji="🎓" title="No outstanding dues"
            hint="All students are settled for this academic year." />
        </Panel>
      ) : (
        <Panel className="p-4">
          <SectionTitle emoji="🎓" title="Student Ledger" sub={`${rows.length} students with outstanding balance`} />
          <div className="mt-3 overflow-x-auto max-h-[520px]">
            <table className="cute-table w-full text-left text-xs"><caption className="cute-caption">📋 Student Ledger</caption>
              <thead className="sticky top-0 bg-white">
                <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                  <th className="pb-2 font-bold">Admission</th>
                  <th className="pb-2 font-bold">Student</th>
                  <th className="pb-2 font-bold">Class</th>
                  <th className="pb-2 font-bold">Section</th>
                  <th className="pb-2 font-bold text-right">Invoiced</th>
                  <th className="pb-2 font-bold text-right">Paid</th>
                  <th className="pb-2 font-bold text-right">Discount</th>
                  <th className="pb-2 font-bold text-right">Fine</th>
                  <th className="pb-2 font-bold text-right">Outstanding</th>
                  <th className="pb-2 font-bold text-right">Credit</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="py-2 font-mono text-slate-500">{r.admission_no}</td>
                    <td className="py-2 font-medium text-slate-700">{r.student_name}</td>
                    <td className="py-2 text-slate-600">{r.class_name}</td>
                    <td className="py-2 text-slate-600">{r.section_name}</td>
                    <td className="py-2 text-right font-mono text-slate-600">Rs. {Number(r.total_invoice || 0).toLocaleString()}</td>
                    <td className="py-2 text-right font-mono text-emerald-600">Rs. {Number(r.total_paid || 0).toLocaleString()}</td>
                    <td className="py-2 text-right font-mono text-slate-600">Rs. {Number(r.discount || 0).toLocaleString()}</td>
                    <td className="py-2 text-right font-mono text-amber-600">Rs. {Number(r.fine || 0).toLocaleString()}</td>
                    <td className="py-2 text-right font-mono font-bold text-rose-600">Rs. {Number(r.outstanding || 0).toLocaleString()}</td>
                    <td className="py-2 text-right font-mono text-slate-600">Rs. {Number(r.credit || 0).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200">
                  <td colSpan={4} className="py-2 font-bold text-slate-700">Total ({rows.length} students)</td>
                  <td className="py-2 text-right font-mono font-bold text-slate-700">Rs. {totalInvoiced.toLocaleString()}</td>
                  <td className="py-2 text-right font-mono font-bold text-emerald-600">Rs. {totalPaid.toLocaleString()}</td>
                  <td className="py-2 text-right font-mono font-bold text-slate-700">Rs. {rows.reduce((s, r) => s + Number(r.discount || 0), 0).toLocaleString()}</td>
                  <td className="py-2 text-right font-mono font-bold text-amber-600">Rs. {rows.reduce((s, r) => s + Number(r.fine || 0), 0).toLocaleString()}</td>
                  <td className="py-2 text-right font-mono font-bold text-rose-600">Rs. {totalOutstanding.toLocaleString()}</td>
                  <td className="py-2 text-right font-mono font-bold text-slate-700">Rs. {totalCredit.toLocaleString()}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}
