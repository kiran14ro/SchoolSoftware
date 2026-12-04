import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { payrollApi } from '../api';
import { Field } from '../components/CuteUI';
import {
  ChalkCard, ChalkHeader, ChalkNotice, ChalkSearch, ChalkStat, ChalkTitle,
  chalkBtn, chalkBtnSolid, chalkInp as inp,
} from '../components/ChalkUI';
import { getBsYearMonth, bsYearOptions } from '../utils/nepaliDate';
import type { PayrollDeductionLine } from '../types';

const MONTHS = [
  { value: 1, label: 'Baisakh' }, { value: 2, label: 'Jestha' }, { value: 3, label: 'Ashad' },
  { value: 4, label: 'Shrawan' }, { value: 5, label: 'Bhadra' }, { value: 6, label: 'Ashwin' },
  { value: 7, label: 'Kartik' }, { value: 8, label: 'Mangsir' }, { value: 9, label: 'Poush' },
  { value: 10, label: 'Magh' }, { value: 11, label: 'Falgun' }, { value: 12, label: 'Chaitra' },
];
const monthLabel = (m: number) => MONTHS.find(x => x.value === Number(m))?.label || String(m);

const npr = (v: unknown) => `Rs. ${Math.round(Number(v || 0)).toLocaleString()}`;

const nprCell = (v: unknown) => Number(v || 0).toLocaleString();

/**
 * Escape a value going into the printed page's HTML.
 *
 * Staff names, designations and deduction labels are all free text typed by a
 * human, and the register is hand-written into a new window - a name carrying
 * `<` or `&` would break the markup, and a deduction label can be anything the
 * accountant typed into a manual deduction.
 */
const esc = (s: unknown) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Sum one money column of a set of rows.
 *
 * The backend hands back the gross / deduction / net totals per month block but
 * not the basic and allowance subtotals, and those two are exactly the columns
 * the total row used to leave blank.
 */
const sumCol = (rows: any[], key: string) =>
  (rows || []).reduce((s, r) => s + Number(r[key] || 0), 0);

const STATUS: Record<string, { cls: string; emoji: string }> = {
  Paid: { cls: 'border-emerald-200 bg-emerald-50/80 text-emerald-700', emoji: '💰' },
  Generated: { cls: 'border-amber-200 bg-amber-50/80 text-amber-700', emoji: '⏳' },
  Draft: { cls: 'border-slate-200 bg-slate-50/80 text-slate-500', emoji: '📝' },
  Cancelled: { cls: 'border-rose-200 bg-rose-50/70 text-rose-500', emoji: '🚫' },
};

/** A little pastel pill — dashed edge, soft fill, the chip the whole page wears. */
const pill = 'inline-flex items-center gap-1 rounded-full border border-dashed px-2.5 py-0.5 text-[10px] font-extrabold';

/**
 * Fold a staff member's deduction lines into one list per label.
 *
 * Every month carries its own lines, so a staff member who was deducted PF
 * six times would otherwise print the same heading six times. Grouping here
 * means the staff total row reads like a statement, not a diary.
 */
const foldHeadings = (rows: any[]) => {
  const map = new Map<string, number>();
  rows.forEach(r => (r.deduction_lines || []).forEach((ln: PayrollDeductionLine) => {
    map.set(ln.label, (map.get(ln.label) || 0) + Number(ln.amount || 0));
  }));
  return [...map.entries()].map(([label, amount]) => ({ label, amount }))
    .sort((a, b) => b.amount - a.amount);
};

/**
 * The salary register: staff by staff, every month inside one person.
 *
 * A month-by-month register repeats the same thirty names six times and forces
 * the reader to hunt down one person's six lines across six separated blocks -
 * which is exactly what happens when someone asks "how much did this teacher
 * actually get this year, and what was taken off?". So the document is grouped
 * the other way round: one block per staff member carrying their name, role and
 * department once, a line per month underneath it, and a staff total that closes
 * the block. Month blocks stay the thing the backend sends and the summary is
 * still the whole-year figure; only the reading order changed.
 */
export default function SalaryRegisterPage() {
  const navigate = useNavigate();
  const { year: bsYear } = getBsYearMonth();
  const [year, setYear] = useState(bsYear);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  /** Staff blocks the reader has folded away — one at a time, not a setting. */
  const [folded, setFolded] = useState<Record<string, boolean>>({});

  const load = useCallback(async (y: number) => {
    setLoading(true);
    try {
      const r = await payrollApi.register(y);
      setData(r.data);
    } catch {
      setData(null);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(year); }, [year, load]);

  /**
   * Staff-by-staff, rebuilt from the month blocks the backend sends.
   *
   * Re-grouping client-side keeps one round trip and one set of totals: the
   * month totals already agree with the year totals, and folding the rows the
   * other way round cannot make them disagree.
   */
  const staff = useMemo(() => {
    const out: any[] = [];
    const byCode = new Map<string, any>();
    (data?.blocks || []).forEach((b: any) => {
      (b.rows || []).forEach((r: any) => {
        let g = byCode.get(r.employee_code);
        if (!g) {
          g = {
            employee_code: r.employee_code, name: r.name,
            department: r.department, staff_type: r.staff_type, months: [],
          };
          byCode.set(r.employee_code, g);
          out.push(g);
        }
        g.months.push({ ...r, month: b.month, block_year: b.year || data?.year });
      });
    });

    out.forEach(g => {
      g.months.sort((a: any, b: any) => a.month - b.month);
      g.total_basic = sumCol(g.months, 'basic');
      g.total_allowances = sumCol(g.months, 'allowances');
      g.total_gross = sumCol(g.months, 'gross');
      g.total_deductions = sumCol(g.months, 'deductions');
      g.total_net = sumCol(g.months, 'net');
      g.paid_months = g.months.filter((m: any) => m.status === 'Paid');
      g.total_paid = sumCol(g.paid_months, 'net');
      g.total_unpaid = g.total_net - g.total_paid;
      g.deduction_headings = foldHeadings(g.months);
      g.pending_total = g.months.reduce(
        (s: number, m: any) => s + (m.pending_deductions || [])
          .reduce((t: number, p: any) => t + Number(p.amount || 0), 0), 0);
      // A staff member is only "settled" if every one of their months is. One
      // unpaid month among six means six months of dues, not a clean record.
      g.settled = g.months.length > 0 && g.paid_months.length === g.months.length;
    });

    out.sort((a: any, b: any) =>
      a.name.localeCompare(b.name) || a.employee_code.localeCompare(b.employee_code));

    const q = search.trim().toLowerCase();
    if (!q) return out;
    return out.filter(g =>
      g.name.toLowerCase().includes(q) ||
      g.employee_code.toLowerCase().includes(q) ||
      (g.department || '').toLowerCase().includes(q) ||
      (g.staff_type || '').toLowerCase().includes(q));
  }, [data, search]);

  /** The months actually printed, so the heading can name them. */
  const regMonths: number[] = useMemo(
    () => (data?.blocks || []).map((b: any) => b.month), [data]);

  const print = () => {
    const w = window.open('', '_blank', 'width=1000,height=1000');
    if (!w) return;
    /* Pastel chips, the same language the on-screen rows wear, so a printed
       page and the screen it came from are recognisably the same register. */
    const chip = (status: string) => {
      const s = STATUS[status] || STATUS.Draft;
      return `<span class="chip ${s.cls}">${s.emoji} ${status}</span>`;
    };
    const settledChip = (g: any) => g.settled
      ? '<span class="chip border-emerald-200 bg-emerald-50/80 text-emerald-700">&#10004; Settled</span>'
      : '<span class="chip border-amber-200 bg-amber-50/80 text-amber-700">&#9203; Part unpaid</span>';

    const staffHtml = staff.map((g: any) => `
      <div class="emp">
        <div class="eh">
          <div class="eh-l">
            <span class="av">${esc(g.name.trim().charAt(0))}</span>
            <div>
              <b>${esc(g.name)}</b>
              <span class="code">${esc(g.employee_code)}</span>
              <span class="role">${esc(g.staff_type || '—')}${g.department ? ' &middot; ' + esc(g.department) : ''}</span>
            </div>
          </div>
          <div class="eh-r">
            ${settledChip(g)}
            <span class="esm">${g.months.length} month${g.months.length === 1 ? '' : 's'} &middot; paid ${g.paid_months.length}</span>
            <span class="esm net">net ${npr(g.total_net)}</span>
            ${g.total_unpaid ? `<span class="esm due">unpaid ${npr(g.total_unpaid)}</span>` : ''}
          </div>
        </div>
        <table class="cute-table"><thead><tr>
          <th>Month</th>
          <th class="r">Basic</th><th class="r">Allow</th><th class="r">Gross</th>
          <th class="r">Deduct</th><th>Deductions</th><th class="r">Net</th><th>Status</th>
        </tr></thead><tbody>
        ${g.months.map((m: any) => `<tr>
          <td>${monthLabel(m.month)} ${m.block_year || year}</td>
          <td class="r">${nprCell(m.basic)}</td><td class="r">${nprCell(m.allowances)}</td>
          <td class="r">${nprCell(m.gross)}</td><td class="r red">${nprCell(m.deductions)}</td>
          <td class="ded">${(m.deduction_lines || []).map((ln: PayrollDeductionLine, i: number) =>
            `<div class="dl"><span>${esc(ln.label)}</span><b>${nprCell(ln.amount)}</b></div>`).join('')
            || '<i>not itemised</i>'}${(m.pending_deductions || []).length
            ? `<div class="dl pend"><span>&#9203; ${m.pending_deductions.map((p: { label: string }) => esc(p.label)).join(', ')} — awaiting approval</span></div>`
            : ''}</td>
          <td class="r"><b>${nprCell(m.net)}</b></td><td>${chip(m.status)}</td>
        </tr>`).join('')}
        <tr class="tot">
          <td>${esc(g.name.split(' ')[0])} total &middot; ${g.months.length} month${g.months.length === 1 ? '' : 's'}</td>
          <td class="r">${nprCell(g.total_basic)}</td><td class="r">${nprCell(g.total_allowances)}</td>
          <td class="r">${nprCell(g.total_gross)}</td><td class="r red">${nprCell(g.total_deductions)}</td>
          <td class="ded">${g.deduction_headings.map((h: { label: string; amount: number }) =>
            `<div class="dl"><span>${esc(h.label)}</span><b>${nprCell(h.amount)}</b></div>`).join('')
            || '<i>not itemised</i>'}${g.pending_total
            ? `<div class="dl pend"><span>awaiting approval</span><b>${nprCell(g.pending_total)}</b></div>`
            : ''}</td>
          <td class="r">${nprCell(g.total_net)}</td>
          <td>${settledChip(g)}</td>
        </tr>
        </tbody></table>
      </div>`).join('');

    const sumTile = (label: string, value: unknown, tone: string, hint: string) => `
      <div class="sum-tile ${tone}">
        <span>${label}</span>
        <b>${npr(value)}</b>
        <i>${hint}</i>
      </div>`;

    w.document.write(`<!doctype html><html><head><title>Salary Register ${year}</title><style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}

      *{box-sizing:border-box}
      body{
        font-family:system-ui,-apple-system,'Segoe UI',sans-serif;padding:18px;color:#1e293b;font-size:12px;
        background:#f8fafc;
        -webkit-print-color-adjust:exact;print-color-adjust:exact;
      }

      /* ---- letterhead, matching the printed payslip ---- */
      .letterhead{
        display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:10px;color:#fff;
        background:linear-gradient(135deg,#312e81 0%,#4338ca 55%,#6366f1 100%);
        box-shadow:0 3px 10px rgba(67,56,202,.3);
      }
      .lh-text{flex:1;min-width:0}
      .lh-title{font-size:19pt;font-weight:900;letter-spacing:.3pt;line-height:1.05}
      .lh-sub{font-size:7.5pt;color:#c7d2fe;margin-top:2px}
      .lh-right{text-align:right;flex-shrink:0}
      .lh-badge{
        display:inline-block;background:rgba(255,255,255,.22);border:1px solid rgba(255,255,255,.45);
        color:#fff;padding:3px 10px;border-radius:9px;font-weight:900;font-size:8pt;letter-spacing:.7pt;
      }
      .lh-badge.alt{background:linear-gradient(135deg,#059669,#10b981);border-color:transparent}

      /* ---- year summary tiles ---- */
      .sum{display:grid;grid-template-columns:repeat(5,1fr);gap:7px;margin:12px 0 16px}
      .sum-tile{
        background:#fff;border:1px solid #e0e7ff;border-radius:8px;padding:7px 9px;
        border-left:3px solid #6366f1;
      }
      .sum-tile span{display:block;font-size:5.5pt;font-weight:800;letter-spacing:.5pt;text-transform:uppercase;color:#6366f1}
      .sum-tile b{display:block;font-family:Consolas,Monaco,monospace;font-size:9.5pt;font-weight:900;color:#1e293b;margin-top:2px}
      .sum-tile i{display:block;font-size:5.5pt;color:#94a3b8;font-style:normal;margin-top:1px}
      .sum-tile.gross{border-left-color:#f59e0b}.sum-tile.gross span{color:#d97706}
      .sum-tile.deduct{border-left-color:#f43f5e}.sum-tile.deduct span{color:#e11d48}
      .sum-tile.net{border-left-color:#10b981}.sum-tile.net span{color:#059669}
      .sum-tile.unpaid{border-left-color:#f97316}.sum-tile.unpaid span{color:#ea580c}

      /* ---- one card per staff member ---- */
      .emp{
        break-inside:avoid;page-break-inside:avoid;margin-bottom:13px;
        background:#fff;border:1px solid #e0e7ff;border-radius:9px;overflow:hidden;
        box-shadow:0 1px 3px rgba(0,0,0,.06);
      }
      .eh{
        display:flex;justify-content:space-between;align-items:center;gap:10px;
        padding:6px 10px;background:linear-gradient(135deg,#eef2ff,#e0e7ff);
        border-bottom:1px solid #c7d2fe;
      }
      .eh-l{display:flex;align-items:center;gap:8px;min-width:0}
      .av{
        width:22pt;height:22pt;border-radius:6pt;flex-shrink:0;
        display:inline-flex;align-items:center;justify-content:center;
        background:linear-gradient(135deg,#4338ca,#6366f1);color:#fff;font-weight:900;font-size:10pt;
      }
      .eh-l b{font-size:11.5pt;color:#312e81}
      .eh .code{font-family:Consolas,Monaco,monospace;font-size:8pt;color:#6366f1;margin-left:5px}
      .eh .role{font-size:8.5pt;color:#64748b;margin-left:5px}
      .eh-r{display:flex;align-items:center;gap:8px;flex-shrink:0}
      .esm{font-size:8.5pt;color:#64748b;white-space:nowrap}
      .esm.net{font-family:Consolas,Monaco,monospace;font-weight:900;color:#1e293b}
      .esm.due{color:#b45309;font-weight:800}

      .chip{
        display:inline-block;padding:1.5px 7px;border-radius:999px;border:1px solid;
        font-size:7.5pt;font-weight:800;white-space:nowrap;
      }

      table{width:100%;border-collapse:collapse;font-size:10px}
      th{
        text-align:left;padding:5px 7px;background:#eef2ff;color:#312e81;
        font-size:7pt;font-weight:900;letter-spacing:.4pt;text-transform:uppercase;
        border-bottom:1px solid #c7d2fe;
      }
      td{padding:4px 7px;border-bottom:1px solid #f1f5f9}
      tbody tr:nth-child(even){background:#fafbff}
      .r{text-align:right;font-family:Consolas,Monaco,monospace}
      td.r{font-size:9.5pt}
      .red{color:#e11d48}
      .ded{width:150px;font-size:8px;line-height:1.4}
      .ded .dl{display:flex;justify-content:space-between;gap:6px}
      .ded .dl span{color:#475569}
      .ded .dl b{font-family:Consolas,Monaco,monospace;color:#e11d48;font-weight:700}
      .ded .dl.pend{border-top:1px dashed #fcd34d;margin-top:2px;padding-top:2px}
      .ded .dl.pend span,.ded .dl.pend b{color:#b45309}
      .ded i{color:#cbd5e1}
      .tot td{
        font-weight:900;background:#f1f5ff;border-top:1.6pt solid #6366f1;
        border-bottom:none;font-size:10.5pt;
      }

      .foot{
        margin-top:14px;padding-top:7px;border-top:1px solid #e0e7ff;
        display:flex;justify-content:space-between;gap:14px;font-size:8pt;color:#94a3b8;
      }
      .foot b{color:#64748b}

      @media print{
        body{padding:0;background:#fff}
        .noprint{display:none}
        .emp{box-shadow:none}
      }
    </style></head><body>
      <div class="noprint" style="margin-bottom:14px">
        <button onclick="window.print()" style="padding:9px 20px;border-radius:999px;border:0;background:linear-gradient(135deg,#4338ca,#6366f1);color:#fff;font-weight:800;cursor:pointer;box-shadow:0 3px 10px rgba(67,56,202,.35)">Print register</button>
      </div>

      <div class="letterhead">
        <div class="lh-text">
          <div class="lh-title">Salary Register &middot; BS ${year}</div>
          <div class="lh-sub">${monthLabel(regMonths[0])} to ${monthLabel(regMonths[regMonths.length - 1])} &middot; staff by staff &middot; generated from live payslips</div>
        </div>
        <div class="lh-right">
          <div class="lh-badge">${staff.length} STAFF</div><br>
          <div class="lh-badge alt" style="margin-top:4px">${regMonths.length} MONTHS</div>
        </div>
      </div>

      <div class="sum">
        ${sumTile('Gross', data?.year_total_gross, 'gross', 'before deductions')}
        ${sumTile('Deducted', data?.year_total_deductions, 'deduct', 'PF &middot; SSF &middot; CIT &middot; tax')}
        ${sumTile('Net', data?.year_total_net, 'net', 'payable')}
        ${sumTile('Paid', data?.year_total_paid, '', 'settled so far')}
        ${sumTile('Unpaid', data?.year_total_unpaid, 'unpaid', 'still owed')}
      </div>

      ${staffHtml}

      <div class="foot">
        <span><b>${staff.length}</b> staff &middot; <b>${regMonths.length}</b> months &middot; BS ${year}</span>
        <span>Generated from live payslips &middot; computer generated salary register</span>
      </div>
    </body></html>`);
    w.document.close();
  };

  const hasPayslips = (data?.blocks || []).some((b: any) => b.count > 0);

  const statCards = [
    { emoji: '📈', label: 'Gross', value: loading ? '-' : npr(data?.year_total_gross), tint: 'bg-sky-400', hint: 'before deductions' },
    { emoji: '➖', label: 'Deducted', value: loading ? '-' : npr(data?.year_total_deductions), tint: 'bg-rose-400', hint: 'PF, tax, advance' },
    { emoji: '💰', label: 'Net', value: loading ? '-' : npr(data?.year_total_net), tint: 'bg-emerald-400', hint: 'what was payable' },
    { emoji: '✅', label: 'Paid', value: loading ? '-' : npr(data?.year_total_paid), tint: 'bg-teal-400', hint: 'settled so far' },
    { emoji: '⏳', label: 'Unpaid', value: loading ? '-' : npr(data?.year_total_unpaid), tint: 'bg-amber-400', hint: 'still owed' },
    { emoji: '📆', label: 'Year', value: loading ? '-' : year, tint: 'bg-violet-400', hint: `${regMonths.length} month block${regMonths.length === 1 ? '' : 's'}` },
  ];

  return (
    <div className="chalk-canvas animate-fadeIn space-y-4 p-4 sm:p-6">

      {/* --------------------- chalk header --------------------- */}
      <ChalkHeader emoji="📚" title="Salary Register"
        subtitle="Staff by staff, every month under one name — the print-ready record of what everyone was paid"
        badge={{ emoji: '👥', value: loading ? '-' : staff.length, label: 'Staff' }} />

      {/* --------------------- pastel stats --------------------- */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {statCards.map(s => (
          <ChalkStat key={s.label} emoji={s.emoji} label={s.label} value={s.value}
            tint={s.tint} hint={s.hint} />
        ))}
      </div>

      {/* --------------------- filter bar --------------------- */}
      <ChalkCard>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-40">
            <Field label="Year (BS)">
              <select className={inp} value={year} onChange={e => setYear(Number(e.target.value))}>
                {bsYearOptions().map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </Field>
          </div>
          <ChalkSearch value={search} onChange={setSearch}
            placeholder="Filter staff, code or department…" />
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button onClick={() => navigate('/payroll/pay')} className={chalkBtn}>
              💸 Pay salary
            </button>
            <button onClick={() => navigate('/payroll/bulk')} className={chalkBtn}>
              ✨ Generate payslips
            </button>
            <button onClick={print} disabled={!data} className={chalkBtnSolid}>
              🖨️ Print register
            </button>
          </div>
        </div>
      </ChalkCard>

      {/* --------------------- the register --------------------- */}
      {loading ? (
        <ChalkCard>
          <div className="flex flex-col items-center justify-center py-14">
            <div className="h-14 w-14 animate-spin rounded-full bg-[conic-gradient(from_0deg,#c4b5fd,#bae6fd,#fbcfe8,#fde68a,#c4b5fd)] p-[6px]">
              <div className="h-full w-full rounded-full bg-[#fffdf7]" />
            </div>
            <p className="mt-4 animate-pulse text-sm font-bold text-slate-500">Building the register…</p>
            <p className="mt-1 text-xs text-slate-400">Counting every payslip of {year} 🧮</p>
          </div>
        </ChalkCard>
      ) : !data ? (
        <ChalkNotice tone="rose" emoji="⚠️">Could not load the register.</ChalkNotice>
      ) : !hasPayslips ? (
        <ChalkCard>
          <div className="py-10 text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[1.75rem] border border-white bg-gradient-to-br from-sky-100 via-violet-100 to-rose-100 text-4xl shadow-inner">🐣</div>
            <p className="mt-3 text-sm font-bold text-slate-600">No payslips for {year} yet 👀</p>
            <p className="mt-1 text-xs text-slate-400">
              Run a payroll pass and every month will land here, one staff block at a time.
            </p>
            <button onClick={() => navigate('/payroll/bulk')} className={`${chalkBtn} mt-4`}>
              ✨ Generate payslips
            </button>
          </div>
        </ChalkCard>
      ) : staff.length === 0 ? (
        <ChalkCard>
          <div className="py-10 text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[1.75rem] border border-white bg-gradient-to-br from-amber-100 via-rose-100 to-violet-100 text-4xl shadow-inner">🔍</div>
            <p className="mt-3 text-sm font-bold text-slate-600">Nobody matches “{search}”</p>
            <p className="mt-1 text-xs text-slate-400">Try a name, an employee code or a department.</p>
            <button onClick={() => setSearch('')} className={`${chalkBtn} mt-4`}>🧹 Clear filter</button>
          </div>
        </ChalkCard>
      ) : (
        <>
          {staff.map((g: any) => {
            const open = !folded[g.employee_code];
            const initials = (g.name || '?').trim().split(/\s+/).slice(0, 2)
              .map((w: string) => w[0]).join('').toUpperCase();
            const miniCards = [
              { emoji: '💼', label: 'Gross', value: npr(g.total_gross),
                card: 'border-sky-200/80 bg-sky-50/80', ink: 'text-sky-600' },
              { emoji: '➖', label: 'Deducted', value: npr(g.total_deductions),
                card: 'border-rose-200/80 bg-rose-50/70', ink: 'text-rose-500' },
              { emoji: '💰', label: 'Net', value: npr(g.total_net),
                card: 'border-emerald-200/80 bg-emerald-50/80', ink: 'text-emerald-600' },
              { emoji: g.settled ? '🎉' : '⏳', label: 'Standing',
                value: g.settled ? 'Settled' : `${g.months.length - g.paid_months.length} unpaid`,
                card: g.settled ? 'border-emerald-200/80 bg-emerald-50/80' : 'border-amber-200/80 bg-amber-50/80',
                ink: g.settled ? 'text-emerald-600' : 'text-amber-600' },
            ];
            return (
              <ChalkCard key={g.employee_code}>
                <div className="flex items-start gap-3">
                  {/* A pastel monogram tile, so a long list of names still reads
                      as faces rather than as a wall of tables. */}
                  <span className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white text-sm font-extrabold shadow-[0_10px_22px_-16px_rgba(129,116,178,0.95)] ${
                    g.settled
                      ? 'bg-gradient-to-br from-emerald-100 to-teal-100 text-emerald-600'
                      : 'bg-gradient-to-br from-violet-100 to-rose-100 text-violet-600'}`}>
                    {initials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <ChalkTitle
                      emoji={g.settled ? '✅' : '⏳'}
                      title={g.name}
                      sub={`${g.employee_code} · ${g.staff_type || '—'}${g.department ? ' · ' + g.department : ''} · ${g.months.length} month${g.months.length === 1 ? '' : 's'} · gross ${npr(g.total_gross)} · net ${npr(g.total_net)}${g.total_unpaid ? ` · unpaid ${npr(g.total_unpaid)}` : ''}`}
                      right={
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`${pill} border-violet-200 bg-white/80 text-slate-500`}>
                            🗓️ {g.months.length} month{g.months.length === 1 ? '' : 's'}
                          </span>
                          <span className={`${pill} border-emerald-200 bg-emerald-50/70 text-emerald-600`}>
                            ✅ paid {g.paid_months.length}
                          </span>
                          {g.total_unpaid > 0 && (
                            <span className={`${pill} border-amber-300 bg-amber-50/80 text-amber-600`}>
                              ⏳ {npr(g.total_unpaid)} due
                            </span>
                          )}
                          <button onClick={() => setFolded(f => ({ ...f, [g.employee_code]: open }))}
                            className={chalkBtn}>
                            {open ? '🙈 Fold' : '👀 Unfold'}
                          </button>
                        </div>
                      }
                    />
                  </div>
                </div>

                {!open ? null : (
                  <>
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {miniCards.map(m => (
                        <div key={m.label}
                          className={`group flex items-center gap-2 rounded-[1.2rem] border p-2.5 ${m.card} shadow-[0_10px_22px_-20px_rgba(129,116,178,0.95)] transition-all duration-200 hover:-translate-y-0.5`}>
                          <span className="flex h-7 w-7 items-center justify-center rounded-xl border border-white/90 bg-white/70 text-sm shadow-sm transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-110">
                            {m.emoji}
                          </span>
                          <div className="min-w-0">
                            <p className={`font-heading truncate text-sm font-extrabold leading-none ${m.ink}`}>
                              {m.value}
                            </p>
                            <p className="mt-0.5 truncate text-[10px] font-semibold text-slate-500">{m.label}</p>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 max-h-96 overflow-auto rounded-[1.5rem] border border-dashed border-violet-200/80 bg-white/70 shadow-inner">
                      <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Salary Register</caption>
                        <thead>
                          <tr className="bg-[#f3f0fe]">
                            <th className="px-3 py-2 text-left text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Month</th>
                            <th className="px-3 py-2 text-right text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Basic</th>
                            <th className="px-3 py-2 text-right text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Allow</th>
                            <th className="px-3 py-2 text-right text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Gross</th>
                            <th className="px-3 py-2 text-right text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Deduct</th>
                            <th className="px-3 py-2 text-left text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Deductions</th>
                            <th className="px-3 py-2 text-right text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Net</th>
                            <th className="px-3 py-2 text-left text-[10px] font-extrabold uppercase tracking-wider text-slate-500">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {g.months.map((m: any) => (
                            <tr key={m.payslip_id}
                              className="border-b border-dashed border-violet-100 transition-colors duration-150 hover:bg-violet-50/40">
                              <td className="px-3 py-1.5">
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-sky-200 bg-sky-50/70 px-2 py-0.5 text-[10px] font-extrabold text-slate-600">
                                  🗓️ {monthLabel(m.month)}
                                  <span className="font-normal text-slate-400">{m.block_year || year}</span>
                                </span>
                              </td>
                              <td className="px-3 py-1.5 text-right text-slate-500">{nprCell(m.basic)}</td>
                              <td className="px-3 py-1.5 text-right text-slate-500">{nprCell(m.allowances)}</td>
                              <td className="px-3 py-1.5 text-right">{nprCell(m.gross)}</td>
                              <td className="px-3 py-1.5 text-right text-rose-500">−{nprCell(m.deductions)}</td>
                              <td className="px-3 py-1.5">
                                {/* Which headings make up the total above. A single
                                    "4,998" tells nobody what was taken off; this is
                                    what an auditor asks for. */}
                                {m.deduction_lines.length ? (
                                  <div className="space-y-0.5">
                                    {m.deduction_lines.map((ln: PayrollDeductionLine, i: number) => (
                                      <div key={`${ln.label}-${i}`} className="flex items-center gap-1.5 text-[10px]">
                                        <span className="text-rose-300">−</span>
                                        <span className="max-w-[110px] truncate text-slate-600"
                                          title={ln.label}>{ln.label}</span>
                                        <span className="font-mono font-bold text-rose-500">{nprCell(ln.amount)}</span>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-[10px] italic text-slate-300">
                                    not itemised
                                  </span>
                                )}
                                {/* Held lines sit outside the total on purpose, so
                                    say so here rather than letting the figure move
                                    later with no explanation. */}
                                {m.pending_deductions?.length ? (
                                  <div className="mt-1 space-y-0.5 border-t border-dashed border-amber-200 pt-1">
                                    {m.pending_deductions.map((p: { label: string; amount: number }, i: number) => (
                                      <div key={`pending-${p.label}-${i}`} className="flex items-center gap-1.5 text-[10px]">
                                        <span title="Waiting for approval">⏳</span>
                                        <span className="max-w-[110px] truncate text-amber-700"
                                          title={p.label}>{p.label}</span>
                                        <span className="font-mono font-bold text-amber-600">{nprCell(p.amount)}</span>
                                      </div>
                                    ))}
                                  </div>
                                ) : null}
                              </td>
                              <td className="px-3 py-1.5 text-right font-extrabold text-emerald-600">{nprCell(m.net)}</td>
                              <td className="px-3 py-1.5">
                                <span className={`${pill} border-dashed ${(STATUS[m.status] || STATUS.Draft).cls}`}>
                                  {(STATUS[m.status] || STATUS.Draft).emoji} {m.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                          <tr className="border-t-2 border-dashed border-emerald-200 bg-emerald-50/70 font-extrabold">
                            <td className="px-3 py-2 text-[10px] uppercase tracking-wider text-emerald-600">
                              Total · {g.months.length} month{g.months.length === 1 ? '' : 's'}
                            </td>
                            <td className="px-3 py-2 text-right text-slate-600">{nprCell(g.total_basic)}</td>
                            <td className="px-3 py-2 text-right text-slate-600">{nprCell(g.total_allowances)}</td>
                            <td className="px-3 py-2 text-right text-slate-600">{nprCell(g.total_gross)}</td>
                            <td className="px-3 py-2 text-right text-rose-500">−{nprCell(g.total_deductions)}</td>
                            <td className="px-3 py-2">
                              {g.deduction_headings.length ? (
                                <div className="space-y-0.5">
                                  {g.deduction_headings.map((h: { label: string; amount: number }) => (
                                    <div key={h.label} className="flex items-center gap-1.5 text-[10px]">
                                      <span className="text-rose-300">−</span>
                                      <span className="text-slate-600">{h.label}</span>
                                      <span className="font-mono font-bold text-rose-500">{nprCell(h.amount)}</span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-[10px] italic text-slate-300">not itemised</span>
                              )}
                              {g.pending_total ? (
                                <div className="mt-1 border-t border-dashed border-amber-200 pt-1 text-[10px] font-bold text-amber-700">
                                  ⏳ +{nprCell(g.pending_total)} awaiting approval
                                </div>
                              ) : null}
                            </td>
                            <td className="px-3 py-2 text-right text-emerald-600">{nprCell(g.total_net)}</td>
                            <td className="px-3 py-2">
                              <span className={`${pill} border-dashed ${g.settled ? STATUS.Paid.cls : STATUS.Generated.cls}`}>
                                {g.settled ? STATUS.Paid.emoji : STATUS.Generated.emoji} {g.settled ? 'Paid' : 'Part unpaid'}
                              </span>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </ChalkCard>
            );
          })}

          <p className="rounded-2xl border border-dashed border-sky-200 bg-sky-50/50 px-3.5 py-2.5 text-[10px] text-slate-400">
            📒 One block per staff member, every month inside it — so a single year&rsquo;s story can be read without
            hunting across six tables.
            <br />
            💰 <b>Paid</b> means the month was settled, not merely generated; <b>Part unpaid</b> means at least one month
            is still a bill.
            ⏳ Lines marked <i>awaiting approval</i> sit outside the deducted total on purpose, so they cannot change the
            net figure later without anyone noticing.
          </p>
        </>
      )}
    </div>
  );
}
