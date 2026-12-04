import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hrApi } from '../../api';
import NepaliDateField from '../../components/NepaliDateField';
import {
  THEMES, StatCard, Chips, NoticeBar, Panel, PageHeader,
  Th, Tr, LoadingState, EmptyState, Badge, Money, themeInputCls,
} from '../../components/CuteUI';
import { getLocalDateString } from '../../utils/nepaliDate';

/* ------------------------------------------------------------------
   Staff Reports — one request per report, nothing fetched up-front.
-------------------------------------------------------------------*/

type Row = Record<string, any>;

type ReportKind = 'groups' | 'rows';

interface ReportMeta {
  name: string;
  label: string;
  emoji: string;
  desc: string;
  kind: ReportKind;
  /** Endpoint honours from_date / to_date for this report. */
  dated?: boolean;
}

interface ReportCategory {
  key: string;
  label: string;
  emoji: string;
  desc: string;
  reports: ReportMeta[];
}

const CATEGORIES: ReportCategory[] = [
  {
    key: 'general', label: 'General', emoji: '📋', desc: 'Headcount snapshots',
    reports: [
      { name: 'staff_list', label: 'All Staff', emoji: '📋', desc: 'Every staff record', kind: 'rows' },
      { name: 'active_staff', label: 'Active Staff', emoji: '💚', desc: 'Currently employed', kind: 'rows' },
      { name: 'inactive_staff', label: 'Inactive Staff', emoji: '💤', desc: 'Exited / on leave', kind: 'rows' },
      { name: 'department_wise', label: 'Department Wise', emoji: '🏢', desc: 'Count per department', kind: 'groups' },
      { name: 'designation_wise', label: 'Designation Wise', emoji: '🎖️', desc: 'Count per designation', kind: 'groups' },
    ],
  },
  {
    key: 'distribution', label: 'Distribution', emoji: '⚧', desc: 'Workforce split',
    reports: [
      { name: 'gender_wise', label: 'Gender Wise', emoji: '⚧', desc: 'Gender breakdown', kind: 'groups' },
      { name: 'employment_type_wise', label: 'Employment Type', emoji: '🧾', desc: 'Full-time, part-time…', kind: 'groups' },
    ],
  },
  {
    key: 'movement', label: 'Movement', emoji: '🔄', desc: 'Joiners & leavers',
    reports: [
      { name: 'joining_report', label: 'Joining Report', emoji: '📅', desc: 'Who joined when', kind: 'rows', dated: true },
      { name: 'exit_report', label: 'Exit Report', emoji: '🚪', desc: 'Separations', kind: 'rows', dated: true },
    ],
  },
  {
    key: 'leave', label: 'Leave', emoji: '🌴', desc: 'Leave records',
    reports: [
      { name: 'leave_report', label: 'Leave Report', emoji: '🌴', desc: 'Applications & status', kind: 'rows', dated: true },
      { name: 'leave_balance_report', label: 'Leave Balance', emoji: '⚖️', desc: 'Entitled vs used', kind: 'rows' },
    ],
  },
  {
    key: 'documents', label: 'Documents', emoji: '📄', desc: 'Qualifications & expiry',
    reports: [
      { name: 'qualification_report', label: 'Qualifications', emoji: '🎓', desc: 'Degrees held', kind: 'rows' },
      { name: 'training_report', label: 'Trainings', emoji: '🎠', desc: 'Courses attended', kind: 'rows' },
      { name: 'contract_expiry_report', label: 'Contract Expiry', emoji: '⏳', desc: 'Days left on contract', kind: 'rows' },
      { name: 'document_expiry_report', label: 'Document Expiry', emoji: '📋', desc: 'Expiring & expired docs', kind: 'rows' },
    ],
  },
  {
    key: 'performance', label: 'Performance', emoji: '📈', desc: 'Reviews & assets',
    reports: [
      { name: 'performance_report', label: 'Performance', emoji: '⭐', desc: 'Evaluation scores', kind: 'rows' },
      { name: 'promotion_transfer_report', label: 'Promotion / Transfer', emoji: '⬆️', desc: 'Role movements', kind: 'rows' },
      { name: 'asset_report', label: 'Asset Register', emoji: '🧰', desc: 'Assigned equipment', kind: 'rows' },
      { name: 'attendance_report', label: 'Attendance', emoji: '🕐', desc: 'Daily punch records', kind: 'rows', dated: true },
    ],
  },
  {
    key: 'payroll', label: 'Payroll', emoji: '💰', desc: 'Salary structures',
    reports: [
      { name: 'salary_report', label: 'Salary Structure', emoji: '💰', desc: 'Basic / gross / net', kind: 'rows' },
    ],
  },
];

const ALL_REPORTS: ReportMeta[] = CATEGORIES.flatMap(c => c.reports);

/* ------------------------- column helpers ------------------------- */

const COLUMN_EMOJI: Record<string, string> = {
  employee_code: '🆔',
  name: '👤',
  gender: '⚧',
  phone: '📞',
  email: '✉️',
  department: '🏢',
  designation: '🎖️',
  joining_date: '📅',
  joining_date_bs: '🔢',
  end_date: '📅',
  start_date: '📅',
  last_working_date: '📅',
  effective_date: '📅',
  effective_from: '📅',
  expiry_date: '📅',
  date: '📅',
  status: '🟢',
  working_status: '🟢',
  leave_type: '🌴',
  training: '🎓',
  qualification: '🎓',
  document_type: '📄',
  contract_number: '📜',
  days_left: '⏳',
  expired: '⚠️',
  asset_code: '🏷️',
  asset: '🧰',
  check_in: '⏰',
  check_out: '🕐',
  period: '🗓️',
  overall_score: '⭐',
  evaluator: '🧑‍⚖️',
  reason: '📝',
  organizer: '🏛️',
  condition: '🧪',
  settlement_paid: '💵',
  transfer_type: '🔀',
  previous: '⬅️',
  new: '➡️',
  board_university: '🏫',
  division_gpa: '📊',
  duration_hours: '⏱️',
};

  const BOOLEAN_COLUMNS = new Set(['expired', 'settlement_paid', 'is_renewed', 'returned']);
  /**
   * Hidden from the report table. `status` / `working_status` just repeat the
   * row set the report was already filtered to, so the column carried no
   * information and only widened the table. The fields are still exported in
   * the CSV, and Staff Directory keeps its own Status column.
   */
  const HIDDEN_REPORT_COLUMNS = new Set(['status', 'working_status']);
const MONEY_MATCH = /(salary|pay|amount|settlement|wage)/;
const NUMERIC_MATCH = /^(count|total|entitled|used|pending|remaining|days_left|duration_hours|overall_score|experience_years|score|total_days)$/;

const titleise = (key: string) =>
  key.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\b\w/g, c => c.toUpperCase());

const isMoneyColumn = (key: string) => MONEY_MATCH.test(key);
const isNumericColumn = (key: string) => NUMERIC_MATCH.test(key);

const asText = (v: any): string => {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
};

const asCsvValue = (v: any, key: string): string => {
  if (v === null || v === undefined) return '';
  if (BOOLEAN_COLUMNS.has(key)) return v ? 'Yes' : 'No';
  if (isMoneyColumn(key) || isNumericColumn(key)) return String(v);
  return asText(v);
};

const csvEscape = (v: string) => `"${String(v).replace(/"/g, '""')}"`;

const badgeTone = (v: any) => {
  const s = String(v ?? '').toLowerCase();
  if (['active', 'present', 'paid', 'approved', 'cleared', 'yes', 'true'].includes(s)) return 'emerald';
  if (['inactive', 'absent', 'pending', 'unpaid', 'no', 'false'].includes(s)) return 'amber';
  if (['rejected', 'expired', 'cancelled', 'left', 'resigned'].includes(s)) return 'rose';
  return 'sky';
};

/* ---------------------------- print ------------------------------ */

const usePrintDoc = () => {
  const ref = useRef<HTMLIFrameElement | null>(null);
  const write = useCallback((html: string) => {
    let iframe = ref.current;
    if (!iframe) {
      iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.left = '-9999px';
      iframe.style.top = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = 'none';
      document.body.appendChild(iframe);
      ref.current = iframe;
    }
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) return;
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => iframe?.contentWindow?.print(), 500);
  }, []);
  return write;
};

/* ------------------------------------------------------------------ */

export default function StaffReportsPage() {
  const inp = themeInputCls(THEMES.sky);
  const writePrintDoc = usePrintDoc();

  const [category, setCategory] = useState<string>(CATEGORIES[0].key);
  const [reportName, setReportName] = useState<string>(ALL_REPORTS[0].name);
  const [from, setFrom] = useState<{ bs: string; ad: string }>({ bs: '', ad: '' });
  const [to, setTo] = useState<{ bs: string; ad: string }>({ bs: '', ad: '' });
  const [department, setDepartment] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [groups, setGroups] = useState<Row[]>([]);
  const [restricted, setRestricted] = useState(false);

  const meta = useMemo(
    () => ALL_REPORTS.find(r => r.name === reportName) || ALL_REPORTS[0],
    [reportName],
  );
  const cat = useMemo(
    () => CATEGORIES.find(c => c.key === category) || CATEGORIES[0],
    [category],
  );

  /* only the selected report is ever requested */
  useEffect(() => {
    let alive = true;
    const params: Record<string, any> = {};
    if (meta.dated) {
      if (from.ad) params.from_date = from.ad;
      if (to.ad) params.to_date = to.ad;
    }
    setLoading(true);
    setError('');
    setRestricted(false);
    setRows([]);
    setGroups([]);
    hrApi.report(meta.name, params)
      .then((res: any) => {
        if (!alive) return;
        const data = res?.data || {};
        setRows(Array.isArray(data.rows) ? data.rows : []);
        setGroups(Array.isArray(data.groups) ? data.groups : []);
        setRestricted(!!data.restricted);
        if (data.error) setError(String(data.error));
      })
      .catch((err: any) => {
        if (!alive) return;
        setError(err?.response?.data?.detail || err?.response?.data?.error || err?.message || 'Failed to load report');
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [meta, from.ad, to.ad]);

  const isGroups = groups.length > 0;
  const tableRows = isGroups ? groups : rows;

  /* Columns come from the first row; later rows may differ and degrade to "—" */
  const columns = useMemo(() => {
    const first = tableRows[0];
    if (!first || typeof first !== 'object') return [];
    return Object.keys(first).filter(k => k !== 'id' && !HIDDEN_REPORT_COLUMNS.has(k));
  }, [tableRows]);

  /* Department is applied on-screen: the report endpoint only accepts dates. */
  const departmentOptions = useMemo(() => {
    const key = isGroups ? 'name' : 'department';
    if (!(isGroups ? meta.name === 'department_wise' : columns.includes('department'))) return [] as string[];
    return Array.from(new Set(tableRows.map(r => String(r?.[key] ?? '').trim()).filter(Boolean))).sort();
  }, [tableRows, columns, isGroups, meta.name]);

  const deptApplies = departmentOptions.length > 0 && !!department;

  const displayRows = useMemo(() => {
    if (!deptApplies) return tableRows;
    const key = isGroups ? 'name' : 'department';
    const q = department.toLowerCase();
    return tableRows.filter(r => String(r?.[key] ?? '').trim().toLowerCase().includes(q));
  }, [tableRows, deptApplies, department, isGroups]);

  const totals = useMemo(() => {
    if (isGroups) {
      const sum = groups.reduce((a, g) => a + (Number(g?.count) || 0), 0);
      return { groups: groups.length, sum };
    }
    return { groups: 0, sum: 0 };
  }, [groups, isGroups]);

  /* Reports used to render every row at once - a 39-staff report meant ~1170px
     of table and a guaranteed page scrollbar. Paged at 10 so the whole page
     fits a laptop; the CSV and Print exports still cover every row. */
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const totalPages = Math.max(1, Math.ceil(displayRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = displayRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  // Changing report, group or filters must send the reader back to page 1.
  useEffect(() => { setPage(1); }, [reportName, category, from.ad, to.ad, department]);

  const hasData = !restricted && displayRows.length > 0;

  const headers = useMemo(() => columns.map(c => ({ key: c, label: `${COLUMN_EMOJI[c] ? COLUMN_EMOJI[c] + ' ' : ''}${titleise(c)}` })), [columns]);

  const resetFilters = () => {
    setFrom({ bs: '', ad: '' });
    setTo({ bs: '', ad: '' });
    setDepartment('');
  };

  /* ----------------------------- export --------------------------- */

  const escapeHtml = (s: string) =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const exportCsv = () => {
    if (!hasData || columns.length === 0) return;
    const lines = [headers.map(h => csvEscape(h.label)).join(',')];
    for (const r of displayRows) {
      lines.push(columns.map(c => csvEscape(asCsvValue(r?.[c], c))).join(','));
    }
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `staff-${meta.name}-${getLocalDateString()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const printReport = () => {
    if (!hasData || columns.length === 0) return;
    const head = headers.map(h => `<Th dense>${h.label}</th>`).join('');
    const body = displayRows
      .map(r => `<tr>${columns.map(c => `<td>${asText(r?.[c])}</td>`).join('')}</tr>`)
      .join('');
    const dateLine = meta.dated && (from.ad || to.ad)
      ? `${from.ad || 'start'} → ${to.ad || 'today'}`
      : 'All records';
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${meta.label}</title>
<style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}

  *{margin:0;padding:0;box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{font-family:'Segoe UI',Arial,sans-serif;color:#0f172a;padding:16px}
  .rep-head{display:flex;align-items:center;gap:12px;border-bottom:2px solid #e2e8f0;padding-bottom:10px;margin-bottom:12px}
  .rep-head h1{font-size:18px;font-weight:800}
  .rep-head p{font-size:10px;color:#64748b;margin-top:2px}
  .rep-tag{margin-left:auto;font-size:9px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:#0369a1;background:#e0f2fe;border:1px solid #bae6fd;padding:4px 10px;border-radius:999px}
  table{width:100%;border-collapse:collapse;font-size:10px}
  th{background:#f1f5f9;color:#475569;text-align:left;font-size:9px;text-transform:uppercase;letter-spacing:.5px;padding:6px 8px;border:1px solid #cbd5e1}
  td{padding:5px 8px;border:1px solid #e2e8f0}
  tr:nth-child(even) td{background:#f8fafc}
  .foot{margin-top:10px;font-size:9px;color:#94a3b8;border-top:1px dashed #cbd5e1;padding-top:6px;display:flex;justify-content:space-between}
  @media print{body{padding:0}.rep-head{page-break-after:avoid}tr{page-break-inside:avoid}}
  @page{size:A4 landscape;margin:10mm}
</style></head><body>
  <div class="rep-head">
    <div><h1>${escapeHtml(meta.label)}</h1><p>${escapeHtml(meta.desc)} · ${dateLine}</p></div>
    <div class="rep-tag">${displayRows.length} row(s)</div>
  </div>
  <table class="cute-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
  <div class="foot"><span>Generated ${new Date().toLocaleString()}</span><span>${escapeHtml(meta.name)}</span></div>
</body></html>`;
    writePrintDoc(html);
  };

  const groupMax = Math.max(1, ...groups.map(g => Number(g?.count) || 0));

  return (
    <div className="animate-fadeIn space-y-2.5 expense-cute-page">
      <PageHeader dense theme={THEMES.sky} emoji="📊" title="Staff Reports"
        subtitle={`${ALL_REPORTS.length} ready-made reports across ${CATEGORIES.length} categories — pick one and go ✨`}
        badge={{ emoji: meta.emoji, value: meta.label, label: 'Current' }} />

      {/* Everything above the table is one strip: category chips, report chips
          and filters, each on a single line. The category TabCards and the
          separate filter panel this replaced cost ~270px of chrome. */}
      <Panel className="p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            🎛️ <span className="text-slate-600">Report Builder</span>
            <span className="ml-1 font-medium normal-case tracking-normal">· category → report → filters</span>
          </p>
          <span className="rounded-full bg-gradient-to-r from-sky-100 to-indigo-100 px-2.5 py-0.5 text-[10px] font-extrabold text-sky-700 ring-1 ring-white">
            {CATEGORIES.length} groups · {ALL_REPORTS.length} reports ✨
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[9px] font-extrabold text-slate-400 uppercase tracking-wider w-14 shrink-0">Group</span>
          <div className="flex-1 min-w-0 overflow-x-auto pb-0.5">
            <Chips theme={THEMES.sky}
              items={CATEGORIES.map(c => ({ key: c.key, label: `${c.emoji} ${c.label}` }))}
              value={category}
              onChange={k => {
                setCategory(k);
                const next = CATEGORIES.find(c => c.key === k);
                if (next && !next.reports.some(r => r.name === reportName)) setReportName(next.reports[0].name);
                setDepartment('');
              }} />
          </div>
          <span className="shrink-0 px-2 py-1 rounded-full bg-sky-50 border border-sky-100 text-sky-600 text-[10px] font-extrabold">
            {cat.emoji} {cat.reports.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5 mt-1.5 pt-1.5 border-t border-slate-100">
          <span className="text-[9px] font-extrabold text-slate-400 uppercase tracking-wider w-14 shrink-0">Report</span>
          <div className="flex-1 min-w-0 overflow-x-auto pb-0.5">
            <Chips theme={THEMES.sky}
              items={cat.reports.map(r => ({ key: r.name, label: `${r.emoji} ${r.label}` }))}
              value={reportName}
              onChange={k => { setReportName(k); setDepartment(''); }} />
          </div>
        </div>

        <div className="flex items-end gap-1.5 mt-1.5 pt-1.5 border-t border-slate-100">
          <div className="w-[124px] shrink-0">
            <label className="block text-[9px] font-bold text-slate-500 mb-0.5">From BS</label>
            <NepaliDateField value={from.bs} disabled={!meta.dated}
              onChange={bs => setFrom(f => ({ ...f, bs }))}
              onAdChange={ad => setFrom(f => ({ ...f, ad }))} />
          </div>
          <div className="w-[124px] shrink-0">
            <label className="block text-[9px] font-bold text-slate-500 mb-0.5">To BS</label>
            <NepaliDateField value={to.bs} disabled={!meta.dated}
              onChange={bs => setTo(t => ({ ...t, bs }))}
              onAdChange={ad => setTo(t => ({ ...t, ad }))} />
          </div>
          <div className="w-[136px] shrink-0">
            <label className="block text-[9px] font-bold text-slate-500 mb-0.5">Department</label>
            <select className={inp + ' !min-h-[32px] !py-1 !text-[12px] !rounded-lg'} value={department}
              onChange={e => setDepartment(e.target.value)}
              disabled={departmentOptions.length === 0}>
              <option value="">
                {departmentOptions.length === 0 ? 'N/A' : 'All Departments'}
              </option>
              {departmentOptions.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <button onClick={resetFilters}
            className="mb-[1px] h-[32px] px-2.5 rounded-full bg-white border border-slate-200 text-slate-500 text-[11px] font-bold hover:bg-slate-50 transition-all shrink-0">
            ↺
          </button>
          <p className="ml-auto mb-[6px] text-[10px] text-slate-400 font-medium truncate">
            {meta.desc} · {meta.dated ? 'date range applies' : 'full dataset'}
          </p>
        </div>
      </Panel>

      {deptApplies && (
        <NoticeBar tone="amber" emoji="🔎">
          Showing {displayRows.length} of {tableRows.length} row(s) matching “{department}”.
        </NoticeBar>
      )}

      {/* ---------------------- restricted ----------------------- */}
      {restricted && (
        <NoticeBar tone="rose" emoji="🔒">
          <span>
            <strong>Restricted report.</strong> Salary figures need the payroll/HR-admin permission.
            Ask an administrator to grant it — no values are shown here.
          </span>
        </NoticeBar>
      )}

      {error && <NoticeBar tone="rose" emoji="⚠️">{error}</NoticeBar>}

      {/* ---------------------- results ------------------------- */}
      {isGroups && !restricted && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <StatCard dense theme={THEMES.sky} emoji="🧮" label="Total Staff"
            value={totals.sum} tint="bg-sky-400" />
          <StatCard dense theme={THEMES.sky} emoji="🏷️" label="Groups" value={totals.groups} tint="bg-violet-400" />
          <StatCard dense theme={THEMES.sky} emoji="🥇" label="Largest Group"
            value={groups[0]?.name || '—'} tint="bg-amber-400" />
          <StatCard dense theme={THEMES.sky} emoji="📈" label="Largest Count"
            value={Number(groups[0]?.count || 0).toLocaleString()} tint="bg-emerald-400" />
        </div>
      )}

      <Panel className="p-2.5 sm:p-3">
        <div className="mb-2 flex flex-wrap items-center gap-2 rounded-2xl bg-gradient-to-r from-sky-50/80 via-indigo-50/70 to-violet-50/60 px-3 py-2 ring-1 ring-white">
          {/* The page header was removed to save height, so the report name,
              its description and the row count all live here now. */}
          <span className="text-sm shrink-0">{meta.emoji}</span>
          <span className="text-[13px] font-extrabold text-slate-700 font-heading truncate">{meta.label}</span>
          <span className="text-[10px] text-slate-400 truncate hidden sm:inline">
            {meta.desc} · {restricted ? 'restricted' : `${displayRows.length} row${displayRows.length === 1 ? '' : 's'}`}
          </span>
          <div className="ml-auto flex items-center gap-1.5">
            {meta.dated && (from.ad || to.ad) && <Badge tone="sky">📅 {from.ad || '…'} → {to.ad || '…'}</Badge>}
            <button onClick={exportCsv} disabled={!hasData} title="Export CSV"
              className="px-2.5 py-1.5 bg-white border border-sky-200 text-sky-600 text-[11px] font-bold rounded-lg shadow-sm hover:bg-sky-50 transition-all disabled:opacity-40">
              ⬇️ CSV
            </button>
            <button onClick={printReport} disabled={!hasData} title="Print"
              className="px-2.5 py-1.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white text-[11px] font-bold rounded-lg shadow-md shadow-sky-200/50 hover:shadow-lg hover:scale-105 active:scale-95 transition-all disabled:opacity-40">
              🖨️ Print
            </button>
          </div>
        </div>

        {loading ? (
          <LoadingState theme={THEMES.sky} label={`Loading ${meta.label.toLowerCase()}…`} />
        ) : restricted ? (
          <div className="p-6">
            <EmptyState theme={THEMES.sky} emoji="🔒" title="This report is restricted"
              hint="You do not have permission to view salary data. Ask an administrator for the payroll permission." />
          </div>
        ) : !hasData ? (
          <EmptyState theme={THEMES.sky} emoji="📭" title="No rows in this report"
            hint={meta.dated
              ? 'No records fall inside the selected date range. Try widening it.'
              : 'Nothing has been recorded yet, or the filters above removed every row.'}
            actionLabel="Reset filters"
            onAction={resetFilters} />
        ) : isGroups ? (
          <div className="grid grid-cols-1 gap-2 p-1 sm:grid-cols-2 lg:grid-cols-3">
            {pagedRows.map((g, i) => {
              const count = Number(g?.count) || 0;
              const pct = Math.round((count / groupMax) * 100);
              return (
                <div key={`${g?.name}-${i}`}
                  className="rounded-2xl border border-white bg-white/85 p-3 shadow-sm ring-1 ring-sky-100/60 transition-all hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-lg">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-sky-100 via-indigo-100 to-violet-100 text-sm shadow-sm ring-2 ring-white">
                      {['🏆', '🥈', '🥉', '✨', '🌟'][i % 5]}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-extrabold text-slate-700" title={asText(g?.name)}>{asText(g?.name)}</p>
                      <p className="text-[10px] font-medium text-slate-400">{pct}% of largest group</p>
                    </div>
                    <span className="shrink-0 rounded-xl bg-gradient-to-r from-sky-50 to-indigo-50 px-2.5 py-1 font-mono text-xs font-extrabold text-sky-700 ring-1 ring-sky-100">
                      {count.toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-gradient-to-r from-sky-400 via-indigo-400 to-violet-400" style={{ width: `${Math.max(4, pct)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto px-2 py-1">
            <table className="cute-table w-full text-[10px] leading-[1.35]"><caption className="cute-caption">📋 Staff Reports</caption>
              <thead className="border-0 bg-transparent">
                <tr>
                  <Th dense className="w-12">#</Th>
                  {headers.map(h => (
                    <Th dense key={h.key} className="!text-[10px] !px-1.5 !py-1" align={isMoneyColumn(h.key) || isNumericColumn(h.key) ? 'right' : 'left'}>{h.label}</Th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pagedRows.map((r, idx) => (
                  <Tr key={idx} theme={THEMES.sky}>
                    <td className="text-center">
                      <span className="grid h-6 w-6 place-items-center rounded-lg bg-gradient-to-br from-sky-100 to-indigo-100 text-[9px] font-extrabold text-sky-700 ring-1 ring-white">
                        {(safePage - 1) * pageSize + idx + 1}
                      </span>
                    </td>
                    {columns.map(c => {
                      const v = r?.[c];
                      const right = isMoneyColumn(c) || isNumericColumn(c);
                      if (BOOLEAN_COLUMNS.has(c)) {
                        return (
                          <td key={c} className={`px-2.5 py-1.5 ${right ? 'text-right' : ''}`}>
                            <Badge tone={v ? (c === 'expired' ? 'rose' : 'emerald') : 'slate'}>
                              {v ? (c === 'expired' ? '❌ Yes' : '✅ Yes') : 'No'}
                            </Badge>
                          </td>
                        );
                      }
                      if (isMoneyColumn(c)) {
                        return <td key={c} className="px-2.5 py-1.5 text-right"><Money value={Number(v || 0)} tone="slate" /></td>;
                      }
                      if (isNumericColumn(c)) {
                        return (
                          <td key={c} className="text-right">
                            <span className="rounded-lg bg-slate-100/80 px-2 py-0.5 font-mono text-[11px] font-extrabold text-slate-600 ring-1 ring-white">{asText(v)}</span>
                          </td>
                        );
                      }
                      if (c === 'status' || c === 'working_status') {
                        return (
                          <td key={c} className="px-1.5 py-0.5">
                            <Badge tone={badgeTone(v)}>{asText(v)}</Badge>
                          </td>
                        );
                      }
                      if (c === 'employee_code') {
                        return (
                          <td key={c}>
                            <span className="rounded-lg bg-indigo-50 px-2 py-0.5 font-mono text-[9px] font-extrabold text-indigo-600 ring-1 ring-indigo-100">{asText(v)}</span>
                          </td>
                        );
                      }
                      if (c === 'name' || c === 'asset' || c === 'training') {
                        return (
                          <td key={c}>
                            <div className="flex items-center gap-2">
                              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-100 via-indigo-100 to-violet-100 text-[10px] font-extrabold text-slate-600 ring-2 ring-white">
                                {(asText(v) || '?').charAt(0)}
                              </span>
                              <span className="max-w-[220px] truncate font-extrabold text-slate-700">{asText(v)}</span>
                            </div>
                          </td>
                        );
                      }
                      return <td key={c} className="px-2.5 py-1.5 text-slate-600 max-w-[220px] truncate">{asText(v)}</td>;
                    })}
                  </Tr>
                ))}
              </tbody>
            </table>

            {displayRows.length > pageSize && (
              <div className="mt-2 flex flex-wrap items-center gap-2 rounded-2xl bg-gradient-to-r from-sky-50/70 to-indigo-50/60 px-3 py-2 ring-1 ring-white">
                <span className="text-[10px] font-bold text-slate-500">
                  📄 {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, displayRows.length)} of {displayRows.length}
                </span>
                <div className="ml-auto flex items-center gap-1.5">
                  <select value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}
                    className={inp + ' !min-h-[28px] !py-0.5 !text-[11px] !rounded-xl w-auto'}>
                    {[10, 25, 50].map(n => <option key={n} value={n}>{n} / page</option>)}
                  </select>
                  <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={safePage <= 1}
                    className="grid h-7 w-7 place-items-center rounded-xl bg-white text-slate-500 text-[11px] font-extrabold shadow-sm ring-1 ring-slate-100 transition-all hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40">
                    ←
                  </button>
                  <span className="flex h-7 items-center rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-3 text-[11px] font-extrabold text-white shadow-md shadow-sky-200/60">
                    {safePage} / {totalPages}
                  </span>
                  <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={safePage >= totalPages}
                    className="grid h-7 w-7 place-items-center rounded-xl bg-white text-slate-500 text-[11px] font-extrabold shadow-sm ring-1 ring-slate-100 transition-all hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40">
                    →
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}
