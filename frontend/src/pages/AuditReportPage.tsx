import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { auditApi } from '../api';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Badge,
  LoadingState, EmptyState,
} from '../components/CuteUI';

const theme = THEMES.sky;

interface AuditRow {
  id: number;
  user_name: string;
  user_role: string;
  action: string;
  module: string;
  model_name: string;
  object_repr: string;
  description: string;
  ip_address: string;
  http_method: string;
  created_at: string;
}

export default function AuditReportPage() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        setLoading(true);
        const collected: AuditRow[] = [];
        let page = 1;
        while (page <= 5) {
          const res = await auditApi.logs({ page, page_size: 200 });
          const data = res.data as { results?: AuditRow[] } | AuditRow[];
          const list = Array.isArray(data) ? data : (data.results || []);
          collected.push(...list);
          if (list.length < 200) break;
          page++;
        }
        if (alive) setRows(collected);
      } catch (err: any) {
        if (alive) toast.error('Failed to load audit report');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const actionCounts = rows.reduce<Record<string, number>>((acc, r) => {
    acc[r.action] = (acc[r.action] || 0) + 1;
    return acc;
  }, {});
  const createCount = actionCounts['CREATE'] || 0;
  const updateCount = actionCounts['UPDATE'] || 0;
  const deleteCount = actionCounts['DELETE'] || 0;

  const handlePrint = () => {
    const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const fmt = (v: any) => String(v ?? '');
    const actionColor = (a: string) => a === 'CREATE' ? '#2563eb' : a === 'UPDATE' ? '#4f46e5' : a === 'DELETE' ? '#dc2626' : '#6b7280';
    const html = `<!DOCTYPE html><html><head><title>Audit Report</title>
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
  .box { border: 1px solid #d1d5db; border-radius: 8px; padding: 10px 14px; min-width: 120px; }
  .box h3 { font-size: 11px; margin: 0 0 2px; color: #6b7280; text-transform: uppercase; }
  .box .val { font-size: 16px; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #d1d5db; padding: 6px 8px; font-size: 11px; }
  th { background: #f3f4f6; }
  @media print { body { padding: 0; } }
</style></head><body>
  <h1>Audit Report</h1>
  <div class="meta">Generated: ${new Date().toLocaleString()} &nbsp;·&nbsp; Entries: ${rows.length}</div>
  <div class="summary">
    <div class="box"><h3>Total</h3><div class="val">${rows.length}</div></div>
    <div class="box"><h3>Create</h3><div class="val">${createCount}</div></div>
    <div class="box"><h3>Update</h3><div class="val">${updateCount}</div></div>
    <div class="box"><h3>Delete</h3><div class="val">${deleteCount}</div></div>
  </div>
  <table class="cute-table"><thead><tr><th>Time</th><th>User</th><th>Role</th><th>Action</th><th>Module</th><th>Model</th><th>Object</th><th>Description</th><th>IP</th></tr></thead>
  <tbody>${rows.map(r => `<tr><td>${esc(r.created_at)}</td><td>${esc(r.user_name)}</td><td>${esc(r.user_role)}</td><td style="color:${actionColor(r.action)};font-weight:700">${esc(r.action)}</td><td>${esc(r.module)}</td><td>${esc(r.model_name)}</td><td>${esc(r.object_repr)}</td><td>${esc(r.description)}</td><td>${esc(r.ip_address)}</td></tr>`).join('')}</tbody></table>
  <script>window.onload = function(){ window.print(); };</script>
</body></html>`;
    const w = window.open('', '_blank');
    if (w) { w.document.write(html); w.document.close(); }
  };

  if (loading) {
    return <div className="max-w-4xl mx-auto"><Panel><LoadingState theme={theme} label="Loading audit report…" /></Panel></div>;
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader theme={theme} dense emoji="🛡️" decor={['📋', '🔍', '✨']}
        title="Audit Report"
        subtitle="System audit trail — who did what and when"
        badge={{ emoji: '🛡️', value: rows.length, label: 'Entries' }} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="📋" label="Total Entries" tint="bg-sky-400"
          value={rows.length} hint="Audit logs" />
        <StatCard dense theme={theme} emoji="➕" label="Creates" tint="bg-emerald-400"
          value={createCount} hint="CREATE actions" />
        <StatCard dense theme={theme} emoji="✏️" label="Updates" tint="bg-indigo-400"
          value={updateCount} hint="UPDATE actions" />
        <StatCard dense theme={theme} emoji="🗑️" label="Deletes" tint="bg-rose-400"
          value={deleteCount} hint="DELETE actions" />
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={handlePrint}
          className="rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2 text-xs font-bold text-white shadow-sm hover:shadow-md">
          🖨️ Print Audit Report
        </button>
      </div>

      {rows.length === 0 ? (
        <Panel>
          <EmptyState theme={theme} emoji="🛡️" title="No audit entries"
            hint="System activity will appear here." />
        </Panel>
      ) : (
        <Panel className="p-4">
          <SectionTitle emoji="🛡️" title="Audit Trail" sub={`${rows.length} entries`} />
          <div className="mt-3 overflow-x-auto max-h-[520px]">
            <table className="cute-table w-full text-left text-xs"><caption className="cute-caption">📋 Audit Report</caption>
              <thead className="sticky top-0 bg-white">
                <tr className="text-[11px] uppercase tracking-wide text-slate-400">
                  <th className="pb-2 font-bold">Time</th>
                  <th className="pb-2 font-bold">User</th>
                  <th className="pb-2 font-bold">Role</th>
                  <th className="pb-2 font-bold">Action</th>
                  <th className="pb-2 font-bold">Module</th>
                  <th className="pb-2 font-bold">Model</th>
                  <th className="pb-2 font-bold">Object</th>
                  <th className="pb-2 font-bold">Description</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="py-2 text-slate-500 whitespace-nowrap">{new Date(r.created_at).toLocaleString()}</td>
                    <td className="py-2 font-medium text-slate-700">{r.user_name}</td>
                    <td className="py-2 text-slate-600">{r.user_role}</td>
                    <td className="py-2">
                      <Badge tone={r.action === 'CREATE' ? 'sky' : r.action === 'UPDATE' ? 'indigo' : r.action === 'DELETE' ? 'rose' : 'slate'}>{r.action}</Badge>
                    </td>
                    <td className="py-2 text-slate-600">{r.module}</td>
                    <td className="py-2 text-slate-600">{r.model_name}</td>
                    <td className="py-2 text-slate-600 max-w-[160px] truncate">{r.object_repr}</td>
                    <td className="py-2 text-slate-600 max-w-[240px] truncate">{r.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}
