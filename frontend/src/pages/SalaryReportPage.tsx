import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { payrollApi } from '../api';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Badge,
  LoadingState, EmptyState,
} from '../components/CuteUI';

const theme = THEMES.emerald;

const MONTHS = ['Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];

interface PayslipRow {
  id: number;
  employee_name: string;
  payslip_no: string;
  month: number;
  year: number;
  basic_salary: string;
  total_allowances: string;
  total_deductions: string;
  gross_pay: string;
  net_pay: string;
  status: string;
  payment_date: string | null;
  payment_date_bs: string;
  payment_mode: string;
}

export default function SalaryReportPage() {
  const [rows, setRows] = useState<PayslipRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const collected: PayslipRow[] = [];
        let page = 1;
        // fetch all pages (up to 5)
        while (page <= 5) {
          const res = await payrollApi.payslips.list({ page, page_size: 200 });
          const data = res.data as unknown as { results?: PayslipRow[] } | PayslipRow[];
          const list = Array.isArray(data) ? data : (data.results || []);
          collected.push(...list);
          if (list.length < 200) break;
          page++;
        }
        if (alive) setRows(collected);
      } catch (err: any) {
        if (alive) toast.error('Failed to load salary report');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const totalGross = rows.reduce((s, r) => s + (Number(r.gross_pay) || 0), 0);
  const totalNet = rows.reduce((s, r) => s + (Number(r.net_pay) || 0), 0);
  const totalDed = rows.reduce((s, r) => s + (Number(r.total_deductions) || 0), 0);
  const paidCount = rows.filter(r => r.status === 'Paid').length;
  const pendingCount = rows.filter(r => r.status !== 'Paid').length;

  const handlePrint = () => {
    const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const fmt = (v: any) => Number(v || 0).toLocaleString();
    const monthName = (m: number) => MONTHS[m - 1] || String(m);
    const html = `<!DOCTYPE html><html><head><title>Salary Report</title>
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
  <h1>Salary Report</h1>
  <div class="meta">Generated: ${new Date().toLocaleString()} &nbsp;·&nbsp; Payslips: ${rows.length}</div>
  <div class="summary">
    <div class="box"><h3>Payslips</h3><div class="val">${rows.length}</div></div>
    <div class="box"><h3>Total Gross</h3><div class="val">${fmt(totalGross)}</div></div>
    <div class="box"><h3>Total Deductions</h3><div class="val">${fmt(totalDed)}</div></div>
    <div class="box"><h3>Total Net</h3><div class="val">${fmt(totalNet)}</div></div>
    <div class="box"><h3>Paid / Pending</h3><div class="val">${paidCount} / ${pendingCount}</div></div>
  </div>
  <table class="cute-table"><thead><tr><th>Employee</th><th>Payslip No</th><th>Period</th><th class="right">Gross</th><th class="right">Deductions</th><th class="right">Net</th><th>Status</th><th>Payment Date</th></tr></thead>
  <tbody>${rows.map(r => `<tr><td>${esc(r.employee_name)}</td><td>${esc(r.payslip_no)}</td><td>${esc(monthName(r.month))} ${r.year}</td><td class="right">${fmt(r.gross_pay)}</td><td class="right">${fmt(r.total_deductions)}</td><td class="right">${fmt(r.net_pay)}</td><td>${esc(r.status)}</td><td>${esc(r.payment_date_bs || r.payment_date || '')}</td></tr>`).join('')}</tbody>
  <tfoot><tr><td colspan="3"><b>Total</b></td><td class="right"><b>${fmt(totalGross)}</b></td><td class="right"><b>${fmt(totalDed)}</b></td><td class="right"><b>${fmt(totalNet)}</b></td><td colspan="2"></td></tr></tfoot></table>
  <script>window.onload = function(){ window.print(); };</script>
</body></html>`;
    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); }
  };

  if (loading) {
    return <div className="max-w-4xl mx-auto"><Panel><LoadingState theme={theme} label="Loading salary report…" /></Panel></div>;
  }

  const monthName = (m: number) => MONTHS[m - 1] || String(m);

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader theme={theme} dense emoji="💰" decor={['🧾', '📊', '✨']}
        title="Salary Report"
        subtitle="Salary payment summary across employees"
        badge={{ emoji: '🧾', value: rows.length, label: 'Payslips' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="🧾" label="Payslips" tint="bg-emerald-400"
          value={rows.length} hint="Total generated" />
        <StatCard dense theme={theme} emoji="💵" label="Total Gross" tint="bg-sky-400"
          value={`Rs. ${totalGross.toLocaleString()}`} hint="Gross pay" />
        <StatCard dense theme={theme} emoji="➖" label="Deductions" tint="bg-rose-400"
          value={`Rs. ${totalDed.toLocaleString()}`} hint="Total deductions" />
        <StatCard dense theme={theme} emoji="💰" label="Total Net" tint="bg-indigo-400"
          value={`Rs. ${totalNet.toLocaleString()}`} hint="Net pay" />
        <StatCard dense theme={theme} emoji="✅" label="Paid / Pending" tint="bg-amber-400"
          value={`${paidCount} / ${pendingCount}`} hint="Status" />
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={handlePrint}
          className="rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:shadow-md">
          🖨️ Print Salary Report
        </button>
      </div>

      {rows.length === 0 ? (
        <Panel>
          <EmptyState theme={theme} emoji="🧾" title="No salary records"
            hint="Generate payslips in the payroll module to see them here." />
        </Panel>
      ) : (
        <Panel className="p-4">
          <SectionTitle emoji="💰" title="Salary Payments" sub={`${rows.length} payslips`} />
          <div className="mt-3 overflow-x-auto max-h-[520px]">
            <table className="cute-table w-full text-left text-xs"><caption className="cute-caption">📋 Salary Report</caption>
              <thead className="sticky top-0 bg-white">
                <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                  <th className="pb-2 font-bold">Employee</th>
                  <th className="pb-2 font-bold">Payslip No</th>
                  <th className="pb-2 font-bold">Period</th>
                  <th className="pb-2 font-bold text-right">Gross</th>
                  <th className="pb-2 font-bold text-right">Deductions</th>
                  <th className="pb-2 font-bold text-right">Net</th>
                  <th className="pb-2 font-bold">Status</th>
                  <th className="pb-2 font-bold">Payment Date</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="py-2 font-medium text-slate-700">{r.employee_name}</td>
                    <td className="py-2 font-mono text-slate-500">{r.payslip_no}</td>
                    <td className="py-2 text-slate-600">{monthName(r.month)} {r.year}</td>
                    <td className="py-2 text-right font-mono text-slate-700">Rs. {Number(r.gross_pay || 0).toLocaleString()}</td>
                    <td className="py-2 text-right font-mono text-rose-600">Rs. {Number(r.total_deductions || 0).toLocaleString()}</td>
                    <td className="py-2 text-right font-mono font-bold text-emerald-600">Rs. {Number(r.net_pay || 0).toLocaleString()}</td>
                    <td className="py-2">
                      <Badge tone={r.status === 'Paid' ? 'emerald' : 'amber'}>{r.status}</Badge>
                    </td>
                    <td className="py-2 text-slate-500">{r.payment_date_bs || r.payment_date || '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200">
                  <td colSpan={3} className="py-2 font-bold text-slate-700">Total ({rows.length})</td>
                  <td className="py-2 text-right font-mono font-bold text-slate-700">Rs. {totalGross.toLocaleString()}</td>
                  <td className="py-2 text-right font-mono font-bold text-rose-600">Rs. {totalDed.toLocaleString()}</td>
                  <td className="py-2 text-right font-mono font-bold text-emerald-600">Rs. {totalNet.toLocaleString()}</td>
                  <td colSpan={2}></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}
