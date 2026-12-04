import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { reports } from '../api';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Badge,
  LoadingState, EmptyState,
} from '../components/CuteUI';

const theme = THEMES.amber;

interface FeeHeadRow {
  'items__fee_head__name': string;
  total: number;
  collected: number;
  discount: number;
  fine: number;
  count: number;
}

export default function FeeHeadReportPage() {
  const [rows, setRows] = useState<FeeHeadRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const res = await reports.collection({});
        if (!alive) return;
        const data = res.data as { by_fee_head?: FeeHeadRow[] };
        setRows(data.by_fee_head || []);
      } catch (err: any) {
        if (alive) toast.error('Failed to load fee head report');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const totalBilled = rows.reduce((s, r) => s + (Number(r.total) || 0), 0);
  const totalCollected = rows.reduce((s, r) => s + (Number(r.collected) || 0), 0);
  const totalOutstanding = rows.reduce((s, r) => s + (Number(r.total) - Number(r.discount || 0) + Number(r.fine || 0) - Number(r.collected || 0)), 0);
  const totalDiscount = rows.reduce((s, r) => s + (Number(r.discount) || 0), 0);
  const totalFine = rows.reduce((s, r) => s + (Number(r.fine) || 0), 0);

  const handlePrint = () => {
    const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const fmt = (v: any) => Number(v || 0).toLocaleString();
    const html = `<!DOCTYPE html><html><head><title>Fee Head Report</title>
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
  <h1>Fee Head Report</h1>
  <div class="meta">Generated: ${new Date().toLocaleString()} &nbsp;·&nbsp; Fee Heads: ${rows.length}</div>
  <div class="summary">
    <div class="box"><h3>Fee Heads</h3><div class="val">${rows.length}</div></div>
    <div class="box"><h3>Total Billed</h3><div class="val">${fmt(totalBilled)}</div></div>
    <div class="box"><h3>Collected</h3><div class="val">${fmt(totalCollected)}</div></div>
    <div class="box"><h3>Outstanding</h3><div class="val">${fmt(totalOutstanding)}</div></div>
  </div>
  <table class="cute-table"><thead><tr><th>Fee Head</th><th class="right">Items</th><th class="right">Billed</th><th class="right">Discount</th><th class="right">Fine</th><th class="right">Collected</th><th class="right">Outstanding</th></tr></thead>
  <tbody>${rows.map(r => {
    const out = Number(r.total) - Number(r.discount || 0) + Number(r.fine || 0) - Number(r.collected || 0);
    return `<tr><td>${esc(r['items__fee_head__name'])}</td><td class="right">${r.count}</td><td class="right">${fmt(r.total)}</td><td class="right">${fmt(r.discount)}</td><td class="right">${fmt(r.fine)}</td><td class="right">${fmt(r.collected)}</td><td class="right">${fmt(out)}</td></tr>`;
  }).join('')}</tbody>
  <tfoot><tr><td><b>Total</b></td><td class="right"><b>${rows.reduce((s,r)=>s+r.count,0)}</b></td><td class="right"><b>${fmt(totalBilled)}</b></td><td class="right"><b>${fmt(totalDiscount)}</b></td><td class="right"><b>${fmt(totalFine)}</b></td><td class="right"><b>${fmt(totalCollected)}</b></td><td class="right"><b>${fmt(totalOutstanding)}</b></td></tr></tfoot></table>
  <script>window.onload = function(){ window.print(); };</script>
</body></html>`;
    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); }
  };

  if (loading) {
    return <div className="max-w-4xl mx-auto"><Panel><LoadingState theme={theme} label="Loading fee head report…" /></Panel></div>;
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader theme={theme} dense emoji="🏷️" decor={['💰', '📊', '✨']}
        title="Fee Head Report"
        subtitle="Collection breakdown by fee head"
        badge={{ emoji: '🏷️', value: rows.length, label: 'Fee Heads' }} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="🏷️" label="Fee Heads" tint="bg-amber-400"
          value={rows.length} hint="Distinct fee heads" />
        <StatCard dense theme={theme} emoji="🧾" label="Total Billed" tint="bg-sky-400"
          value={`Rs. ${totalBilled.toLocaleString()}`} hint="All fee heads" />
        <StatCard dense theme={theme} emoji="💵" label="Collected" tint="bg-emerald-400"
          value={`Rs. ${totalCollected.toLocaleString()}`} hint="Received" />
        <StatCard dense theme={theme} emoji="⏳" label="Outstanding" tint="bg-rose-400"
          value={`Rs. ${totalOutstanding.toLocaleString()}`} hint="Due" />
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={handlePrint}
          className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:shadow-md">
          🖨️ Print Fee Head Report
        </button>
      </div>

      {rows.length === 0 ? (
        <Panel>
          <EmptyState theme={theme} emoji="🏷️" title="No fee head data"
            hint="Generate invoices to see fee head breakdown." />
        </Panel>
      ) : (
        <Panel className="p-4">
          <SectionTitle emoji="🏷️" title="Fee Head Breakdown" sub={`${rows.length} fee heads`} />
          <div className="mt-3 overflow-x-auto">
            <table className="cute-table w-full text-left text-xs"><caption className="cute-caption">📋 Fee Head Report</caption>
              <thead>
                <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                  <th className="pb-2 font-bold">Fee Head</th>
                  <th className="pb-2 font-bold text-right">Items</th>
                  <th className="pb-2 font-bold text-right">Billed</th>
                  <th className="pb-2 font-bold text-right">Discount</th>
                  <th className="pb-2 font-bold text-right">Fine</th>
                  <th className="pb-2 font-bold text-right">Collected</th>
                  <th className="pb-2 font-bold text-right">Outstanding</th>
                  <th className="pb-2 font-bold text-right">Collection %</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const out = Number(r.total) - Number(r.discount || 0) + Number(r.fine || 0) - Number(r.collected || 0);
                  const pct = Number(r.total) > 0 ? Math.round((Number(r.collected || 0) / Number(r.total)) * 100) : 0;
                  return (
                    <tr key={i} className="border-t border-slate-100">
                      <td className="py-2 font-medium text-slate-700">{r['items__fee_head__name']}</td>
                      <td className="py-2 text-right font-mono text-slate-600">{r.count}</td>
                      <td className="py-2 text-right font-mono text-slate-700">Rs. {Number(r.total).toLocaleString()}</td>
                      <td className="py-2 text-right font-mono text-slate-600">Rs. {Number(r.discount || 0).toLocaleString()}</td>
                      <td className="py-2 text-right font-mono text-amber-600">Rs. {Number(r.fine || 0).toLocaleString()}</td>
                      <td className="py-2 text-right font-mono text-emerald-600">Rs. {Number(r.collected || 0).toLocaleString()}</td>
                      <td className="py-2 text-right font-mono font-bold text-rose-600">Rs. {out.toLocaleString()}</td>
                      <td className="py-2 text-right">
                        <Badge tone={pct >= 80 ? 'emerald' : pct >= 50 ? 'amber' : 'rose'}>{pct}%</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200">
                  <td className="py-2 font-bold text-slate-700">Total</td>
                  <td className="py-2 text-right font-mono font-bold text-slate-700">{rows.reduce((s, r) => s + r.count, 0)}</td>
                  <td className="py-2 text-right font-mono font-bold text-slate-700">Rs. {totalBilled.toLocaleString()}</td>
                  <td className="py-2 text-right font-mono font-bold text-slate-700">Rs. {totalDiscount.toLocaleString()}</td>
                  <td className="py-2 text-right font-mono font-bold text-amber-600">Rs. {totalFine.toLocaleString()}</td>
                  <td className="py-2 text-right font-mono font-bold text-emerald-600">Rs. {totalCollected.toLocaleString()}</td>
                  <td className="py-2 text-right font-mono font-bold text-rose-600">Rs. {totalOutstanding.toLocaleString()}</td>
                  <td className="py-2 text-right font-mono font-bold text-slate-700">{totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0}%</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}
