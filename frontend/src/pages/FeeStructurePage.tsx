import { useEffect, useState, useMemo } from 'react';
import { feeStructures, classrooms, feeHeads } from '../api';
import type { FeeStructure, ClassRoom, FeeHead } from '../types';
import SearchableSelect from '../components/SearchableSelect';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import toast from 'react-hot-toast';
import {
  THEMES, Theme, PageHeader, StatCard, NoticeBar, SearchInput, Badge,
  Panel, SectionTitle, LoadingState, EmptyState, Field, themeInputCls,
} from '../components/CuteUI';
import {
  GraduationCap, Wallet, PiggyBank, CalendarDays, School, Printer, Download,
} from 'lucide-react';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

type CondTone = 'slate' | 'sky' | 'emerald' | 'amber' | 'rose' | 'violet' | 'indigo';

const CONDITION_META: Record<string, { label: string; emoji: string; tone: CondTone }> = {
  monthly: { label: 'Monthly', emoji: '📆', tone: 'sky' },
  one_time: { label: 'One Time', emoji: '💎', tone: 'emerald' },
  exam: { label: 'Exam', emoji: '📝', tone: 'amber' },
  transport: { label: 'Transport', emoji: '🚌', tone: 'sky' },
  computer_lab: { label: 'Computer Lab', emoji: '💻', tone: 'indigo' },
  library: { label: 'Library', emoji: '📚', tone: 'violet' },
  late_fee: { label: 'Late Fee', emoji: '⏰', tone: 'rose' },
};

const condMeta = (c?: string) =>
  CONDITION_META[c || 'monthly'] || { label: c || 'monthly', emoji: '🏷️', tone: 'slate' as CondTone };

/** One fixed palette so every class keeps the SAME colour everywhere on this
 *  screen (card header, dots, amounts, chips) - "colour matching". */
const TINTS = [
  { grad: 'from-sky-400 to-indigo-500', soft: 'from-sky-50 to-white', border: 'border-sky-100', text: 'text-sky-700', dot: 'bg-sky-500' },
  { grad: 'from-amber-400 to-orange-500', soft: 'from-amber-50 to-white', border: 'border-amber-100', text: 'text-amber-700', dot: 'bg-amber-500' },
  { grad: 'from-emerald-400 to-teal-500', soft: 'from-emerald-50 to-white', border: 'border-emerald-100', text: 'text-emerald-700', dot: 'bg-emerald-500' },
  { grad: 'from-violet-400 to-purple-500', soft: 'from-violet-50 to-white', border: 'border-violet-100', text: 'text-violet-700', dot: 'bg-violet-500' },
  { grad: 'from-rose-400 to-pink-500', soft: 'from-rose-50 to-white', border: 'border-rose-100', text: 'text-rose-700', dot: 'bg-rose-500' },
  { grad: 'from-teal-400 to-cyan-500', soft: 'from-teal-50 to-white', border: 'border-teal-100', text: 'text-teal-700', dot: 'bg-teal-500' },
  { grad: 'from-indigo-400 to-blue-500', soft: 'from-indigo-50 to-white', border: 'border-indigo-100', text: 'text-indigo-700', dot: 'bg-indigo-500' },
  { grad: 'from-orange-400 to-red-500', soft: 'from-orange-50 to-white', border: 'border-orange-100', text: 'text-orange-700', dot: 'bg-orange-500' },
];

/** Same palette as TINTS, as hex pairs, for the printable report. */
const PRINT_TINT = [
  ['#38bdf8', '#6366f1'], ['#fbbf24', '#f97316'], ['#34d399', '#14b8a6'], ['#a78bfa', '#a855f7'],
  ['#fb7185', '#ec4899'], ['#2dd4bf', '#06b6d4'], ['#818cf8', '#3b82f6'], ['#fb923c', '#ef4444'],
];

interface HeadRow { id: number; name: string; condition: string; amount: number; }

interface ClassCardData {
  id: number;
  name: string;
  order: number;
  headRows: HeadRow[];
  total: number;
  setHeads: number;
  configured: boolean;
}

/**
 * Fee Structure - VIEW ONLY.
 *
 * This screen reports what the fee structures are; it never writes. Adding,
 * editing or deleting amounts happens on the Class Fee screen (the matrix) and
 * on the Fee Head screen (master amount for every class). Here we simply show
 * every class with its full head-by-head breakdown, colour-coded per class.
 */
export default function FeeStructurePage() {
  const { currentYear } = useActiveAcademicYear();
  const [classRooms, setClassRooms] = useState<ClassRoom[]>([]);
  const [heads, setHeads] = useState<FeeHead[]>([]);
  const [allStructures, setAllStructures] = useState<FeeStructure[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedClass, setSelectedClass] = useState(0);
  const [headQuery, setHeadQuery] = useState('');
  const [classQuery, setClassQuery] = useState('');

  useEffect(() => {
    let alive = true;
    const loadAllData = async () => {
      setLoading(true);
      try {
        const [c, h, s] = await Promise.allSettled([
          classrooms.list(),
          feeHeads.list({ is_active: true }),
          feeStructures.list({ page_size: 1000 }),
        ]);
        if (!alive) return;
        if (c.status === 'fulfilled') setClassRooms(c.value.data.results || []);
        if (h.status === 'fulfilled') setHeads(h.value.data.results || []);
        if (s.status === 'fulfilled') setAllStructures(s.value.data.results || []);
      } finally {
        if (alive) setLoading(false);
      }
    };
    loadAllData();
    return () => { alive = false; };
  }, []);

  const classCards = useMemo<ClassCardData[]>(() => {
    const yearId = currentYear?.id;
    const byClass = new Map<number, Map<number, number>>();
    for (const s of allStructures) {
      if (yearId == null || s.academic_year !== yearId) continue;
      let m = byClass.get(s.class_room);
      if (!m) { m = new Map(); byClass.set(s.class_room, m); }
      m.set(s.fee_head, Number(s.amount) || 0);
    }
    return [...classRooms]
      .sort((a, b) => (a.order || 0) - (b.order || 0))
      .map(c => {
        const m = byClass.get(c.id) || new Map<number, number>();
        const headRows: HeadRow[] = heads.map(h => ({
          id: h.id, name: h.name, condition: h.condition, amount: m.get(h.id) ?? 0,
        }));
        const total = headRows.reduce((sum, r) => sum + r.amount, 0);
        const setHeads = headRows.filter(r => r.amount > 0).length;
        return { id: c.id, name: c.name, order: c.order || 0, headRows, total, setHeads, configured: m.size > 0 };
      });
  }, [allStructures, classRooms, heads, currentYear]);

  const totalMonthly = useMemo(() => classCards.reduce((s, c) => s + c.total, 0), [classCards]);
  const configuredClasses = useMemo(() => classCards.filter(c => c.configured).length, [classCards]);

  const visibleCards = useMemo(() => {
    let list = classCards;
    if (selectedClass) list = list.filter(c => c.id === selectedClass);
    if (classQuery.trim()) {
      const q = classQuery.trim().toLowerCase();
      list = list.filter(c => c.name.toLowerCase().includes(q));
    }
    return list;
  }, [classCards, selectedClass, classQuery]);

  const headMatches = (name: string) =>
    !headQuery.trim() || name.toLowerCase().includes(headQuery.trim().toLowerCase());

  const yearLabel = currentYear?.name || 'no session';

  const handleExport = () => {
    const q = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows: string[][] = [['Class', 'Fee Head', 'Type', 'Amount (Rs.)', 'Academic Year']];
    for (const c of visibleCards) {
      for (const h of c.headRows.filter(r => headMatches(r.name))) {
        rows.push([q(c.name), q(h.name), q(condMeta(h.condition).label), String(h.amount), q(yearLabel)]);
      }
    }
    const csv = '\ufeff' + rows.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fee-structure-${yearLabel.replace(/\s+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${visibleCards.length} class(es)`);
  };

  const handlePrint = () => {
    const today = new Date().toLocaleDateString('en-GB');
    const esc = (s: string) => String(s).replace(/[&<>"]/g, ch =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch] as string));
    const shownTotal = visibleCards.reduce((s, c) => s + c.total, 0);
    const sections = visibleCards.map((c, idx) => {
      const [g1, g2] = PRINT_TINT[idx % PRINT_TINT.length];
      const rows = c.headRows.filter(r => headMatches(r.name));
      return `
      <div class="card">
        <div class="chead" style="background:linear-gradient(120deg,${g1},${g2})">
          <div class="cavatar">${esc(c.name.charAt(0))}</div>
          <div class="cmeta">
            <div class="cname">${esc(c.name)}</div>
            <div class="csub">${c.setHeads}/${c.headRows.length} heads · ${c.configured ? 'configured' : 'not set'}</div>
          </div>
          <div class="ctotal"><span>Monthly</span><b>Rs. ${c.total.toLocaleString()}</b></div>
        </div>
        <table class="cute-table">
          <thead><tr><th class="num">#</th><th>Fee Head</th><th>Type</th><th class="r">Amount</th></tr></thead>
          <tbody>
            ${rows.length === 0 ? `<tr><td colspan="4" class="none">No matching fee heads</td></tr>`
              : rows.map((h, i) => `
              <tr class="${h.amount > 0 ? '' : 'zero'}">
                <td class="num">${i + 1}</td>
                <td><span class="hemoji">${condMeta(h.condition).emoji}</span>${esc(h.name)}</td>
                <td><span class="badge">${condMeta(h.condition).label}</span></td>
                <td class="r b">${h.amount > 0 ? 'Rs. ' + h.amount.toLocaleString() : '—'}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
    }).join('');
    const w = window.open('', '_blank');
    if (!w) { toast.error('Popup blocked — allow popups to print'); return; }
    w.document.write(`
      <html><head><title>Fee Structure — ${yearLabel}</title>
      <style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}

        *{box-sizing:border-box}
        body{font-family:'Segoe UI',system-ui,-apple-system,sans-serif;margin:0;padding:24px;background:#eef2ff;color:#334155;-webkit-print-color-adjust:exact;print-color-adjust:exact}
        .sheet{max-width:900px;margin:0 auto;background:#fff;border-radius:22px;padding:26px 26px 18px;box-shadow:0 10px 40px -12px rgba(99,102,241,.35)}
        .brand{background:linear-gradient(120deg,#0ea5e9,#6366f1);border-radius:18px;padding:16px 20px;color:#fff;display:flex;align-items:center;gap:14px;justify-content:space-between;flex-wrap:wrap}
        .brand h1{font-size:20px;margin:0;font-weight:800;letter-spacing:.2px}
        .brand .sub{font-size:11px;opacity:.92;margin-top:3px;font-weight:600}
        .brand .chips{display:flex;gap:8px;flex-wrap:wrap}
        .chip{background:rgba(255,255,255,.22);border-radius:999px;padding:5px 12px;font-size:11px;font-weight:700}
        .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:18px}
        @media(max-width:680px){.grid{grid-template-columns:1fr}}
        .card{border:1px solid #eef2f7;border-radius:16px;overflow:hidden;page-break-inside:avoid;background:#fff;box-shadow:0 2px 10px -6px rgba(15,23,42,.15)}
        .chead{display:flex;align-items:center;gap:10px;padding:10px 12px;color:#fff}
        .cavatar{width:32px;height:32px;border-radius:11px;background:rgba(255,255,255,.25);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:14px;flex:0 0 auto}
        .cmeta{flex:1;min-width:0}
        .cname{font-weight:800;font-size:14px;line-height:1.15}
        .csub{font-size:10px;opacity:.9;font-weight:600}
        .ctotal{text-align:right;flex:0 0 auto}
        .ctotal span{display:block;font-size:8px;text-transform:uppercase;letter-spacing:.08em;opacity:.85;font-weight:800}
        .ctotal b{font-size:13px}
        table{width:100%;border-collapse:collapse}
        th{background:#f8fafc;text-align:left;font-size:9px;text-transform:uppercase;letter-spacing:.05em;padding:6px 10px;color:#94a3b8;font-weight:800}
        td{padding:6px 10px;font-size:11.5px;border-top:1px solid #f1f5f9;color:#475569}
        tbody tr:nth-child(even){background:#fafbff}
        tbody tr.zero td{color:#cbd5e1}
        .num{width:26px;color:#cbd5e1;font-weight:700}
        .r{text-align:right}
        .b{font-weight:800;font-family:'Consolas',monospace;color:#0f172a}
        .zero .b{color:#cbd5e1}
        .hemoji{margin-right:5px}
        .badge{display:inline-block;background:#eef2ff;color:#4f46e5;border-radius:999px;padding:2px 8px;font-size:9px;font-weight:800;text-transform:capitalize}
        .none{text-align:center;color:#cbd5e1;font-style:italic}
        .foot{margin-top:16px;text-align:center;font-size:10px;color:#94a3b8}
        .foot b{color:#6366f1}
      </style></head><body>
      <div class="sheet">
        <div class="brand">
          <div>
            <h1>🏫 Fee Structure Report</h1>
            <div class="sub">Academic Year: ${yearLabel} · Printed: ${today}</div>
          </div>
          <div class="chips">
            <div class="chip">🏫 ${visibleCards.length} classes</div>
            <div class="chip">💰 Rs. ${shownTotal.toLocaleString()} / month</div>
          </div>
        </div>
        <div class="grid">${sections || '<p style="color:#94a3b8">No data.</p>'}</div>
        <div class="foot">💙 Read-only report · Amounts are <b>per month</b> unless the type says otherwise.</div>
      </div>
      </body></html>
    `);
    w.document.close();
    w.focus();
    w.print();
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="💳" title="Fee Structure"
        subtitle={`Class-wise fee overview — view only 🔒${currentYear ? ` · ${currentYear.name}` : ''}`}
        badge={{ emoji: '🔒', value: 'View only', label: 'read-only' }} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="🏫" label="Classes" value={loading ? '—' : classRooms.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="🏷️" label="Active Heads" value={loading ? '—' : heads.length} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="✅" label="Classes Set Up" tint="bg-violet-400"
          value={loading ? '—' : `${configuredClasses}/${classCards.length || '-'}`} hint="with a saved structure" />
        <StatCard dense theme={theme} emoji="💰" label="Total Monthly" tint="bg-amber-400"
          value={loading ? '—' : `Rs. ${totalMonthly.toLocaleString()}`} hint="all classes combined" />
      </div>

      <NoticeBar tone="amber" emoji="🔒">
        यो स्क्रिन <strong>हेर्न मात्र</strong> हो — यहाँ save, delete वा update गर्न मिल्दैन। Amount edit गर्न
        <strong> Class Fee</strong> (matrix) वा <strong>Fee Head</strong> पेज प्रयोग गर्नुहोस्; गरिएको परिवर्तन यहाँ आफै देखिन्छ।
      </NoticeBar>

      <Panel className="p-3.5">
        <div className="flex items-end gap-3 flex-wrap">
          <div className="w-10 h-10 mb-6 rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center text-white shadow-md shadow-sky-200/60 shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="w-full sm:w-56">
            <Field label="Filter by Class">
              <SearchableSelect className={inp} value={selectedClass}
                onChange={(val) => setSelectedClass(Number(val))}
                placeholder="All classes"
                options={[
                  { value: 0, label: '🏫 All Classes' },
                  ...classRooms
                    .slice().sort((a, b) => (a.order || 0) - (b.order || 0))
                    .map(c => ({ value: c.id, label: c.name })),
                ]} />
            </Field>
          </div>
          <div className="w-full sm:w-56">
            <Field label="Academic Year">
              <div className={`${inp} flex items-center gap-2 bg-sky-50/70 border-sky-100`}>
                <CalendarDays className="w-4 h-4 text-sky-400 shrink-0" />
                <span className="text-sm font-bold text-sky-700 truncate">{currentYear?.name || 'N/A'}</span>
                {currentYear?.is_current && (
                  <span className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-extrabold shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />RUNNING
                  </span>
                )}
              </div>
            </Field>
          </div>
          <div className="flex-1 min-w-[180px]">
            <Field label="Search">
              <SearchInput value={headQuery} onChange={setHeadQuery} placeholder="Search fee heads…" />
            </Field>
          </div>
          <div className="w-full sm:w-48">
            <Field label="Find Class">
              <SearchInput value={classQuery} onChange={setClassQuery} placeholder="Class name…" />
            </Field>
          </div>
          <div className="flex items-center gap-2 mb-0.5">
            <button onClick={handlePrint}
              className="h-9 px-3 bg-white border border-slate-200 text-slate-600 text-[11px] font-bold rounded-xl hover:bg-sky-50 hover:text-sky-600 hover:border-sky-200 transition-all flex items-center gap-1.5 shadow-sm">
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
            <button onClick={handleExport}
              className="h-9 px-3 bg-white border border-slate-200 text-slate-600 text-[11px] font-bold rounded-xl hover:bg-sky-50 hover:text-sky-600 hover:border-sky-200 transition-all flex items-center gap-1.5 shadow-sm">
              <Download className="w-3.5 h-3.5" /> Export
            </button>
          </div>
        </div>
      </Panel>

      <div className="flex items-center gap-3">
        <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center text-white shadow-md shadow-sky-200/60 shrink-0">
          <School className="w-5 h-5" />
        </span>
        <SectionTitle emoji="🏫" title={`All Classes — ${yearLabel}`}
          sub={`${configuredClasses} of ${classCards.length} classes have a fee structure · ${visibleCards.length} shown`} />
        <span className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-[11px] font-bold">
          <PiggyBank className="w-3.5 h-3.5" /> Rs. {totalMonthly.toLocaleString()} / month
        </span>
      </div>

      <Panel className="p-3.5">
        {loading ? (
          <LoadingState theme={theme} label="Loading class structures…" />
        ) : visibleCards.length === 0 ? (
          <EmptyState theme={theme} emoji="🗂️" title={classQuery || selectedClass ? 'No matching class' : `No classes for ${yearLabel}`}
            hint="Class haru Students module ma add garnus." />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {visibleCards.map((c, idx) => {
              const tint = TINTS[idx % TINTS.length];
              const rows = c.headRows.filter(r => headMatches(r.name));
              return (
                <div key={c.id}
                  className={`rounded-2xl border ${tint.border} bg-white shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 overflow-hidden`}>
                  <div className={`bg-gradient-to-r ${tint.grad} px-3.5 py-2.5 text-white`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-xl bg-white/20 backdrop-blur flex items-center justify-center text-[13px] font-extrabold shrink-0">
                          {c.name.charAt(0)}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-sm truncate">{c.name}</p>
                          <p className="text-[10px] opacity-90 font-semibold">
                            {c.setHeads}/{c.headRows.length} heads · {c.configured ? 'configured' : 'not set'}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[9px] uppercase tracking-wider opacity-80 font-bold">Monthly</p>
                        <p className="font-extrabold text-sm">Rs. {c.total.toLocaleString()}</p>
                      </div>
                    </div>
                    <div className="h-1.5 mt-2 bg-white/25 rounded-full overflow-hidden">
                      <div className="h-full rounded-full bg-white/90"
                        style={{ width: `${c.headRows.length ? Math.max(4, (c.setHeads / c.headRows.length) * 100) : 0}%` }} />
                    </div>
                  </div>

                  <div className={`px-2.5 py-2 space-y-1 bg-gradient-to-b ${tint.soft}`}>
                    {rows.length === 0 && (
                      <p className="text-[11px] text-slate-400 text-center py-3">No matching fee heads</p>
                    )}
                    {rows.map(r => (
                      <div key={r.id}
                        className={`flex items-center justify-between rounded-lg px-2 py-1 ${r.amount > 0 ? 'bg-white/90 border border-white' : 'bg-white/40'}`}>
                        <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 truncate min-w-0">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${r.amount > 0 ? tint.dot : 'bg-slate-300'}`} />
                          <span className="truncate">
                            <span className="mr-1">{condMeta(r.condition).emoji}</span>{r.name}
                          </span>
                        </span>
                        <span className={`text-[11px] font-bold font-mono shrink-0 ml-2 ${r.amount > 0 ? tint.text : 'text-slate-300'}`}>
                          {r.amount > 0 ? `Rs. ${r.amount.toLocaleString()}` : '—'}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className={`flex items-center justify-between px-3 py-2 border-t ${tint.border} bg-white`}>
                    <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <Wallet className="w-3 h-3" /> Class total
                    </span>
                    <Badge tone="emerald">Rs. {c.total.toLocaleString()}</Badge>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}
