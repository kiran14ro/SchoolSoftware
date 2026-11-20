import { useEffect, useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import { academicYears, schoolSetup, classrooms, sections as sectionsApi } from '../api';
import { BS_MONTHS_ENGLISH } from '../utils/nepaliDate';
import type { SchoolProfile } from '../types';

interface PartialRow {
  invoice_id: number;
  invoice_no: string;
  student_id: number;
  student_name: string;
  admission_no: string;
  class_name: string;
  section_name: string;
  academic_year_name: string;
  months?: string[];
  total_amount: number;
  amount_paid: number;
  due: number;
  discount: number;
  fine: number;
  status: string;
}

const CLASS_ORDER = ['PG','Nursery','LKG','UKG','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten'];
function classSort(a: string, b: string) {
  const ia = CLASS_ORDER.indexOf(a), ib = CLASS_ORDER.indexOf(b);
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  return a.localeCompare(b);
}

/* Cute pastel gradients, rotated by row so every card gets its own colour. */
const AVATAR_GRADIENTS = [
  'from-pink-400 to-rose-400',
  'from-violet-400 to-fuchsia-400',
  'from-sky-400 to-indigo-400',
  'from-emerald-400 to-teal-400',
  'from-amber-400 to-orange-400',
];

/* ------------------------------------------------------------------
   One adorable invoice card. Shows the same data the old table row did,
   just wrapped in a soft bubble with a progress bar.                  */
function InvoiceCard({ row, index }: { row: PartialRow; index: number }) {
  const total = Number(row.total_amount) || 0;
  const paid = Number(row.amount_paid) || 0;
  const due = Number(row.due) || 0;
  const pct = total > 0 ? Math.min(100, Math.max(0, Math.round((paid / total) * 100))) : 0;
  const avatar = AVATAR_GRADIENTS[index % AVATAR_GRADIENTS.length];
  const bar = pct >= 70 ? 'from-emerald-300 to-teal-400'
    : pct >= 40 ? 'from-amber-300 to-orange-400'
      : 'from-rose-300 to-pink-400';

  return (
    <article className="group relative overflow-hidden rounded-[1.6rem] bg-white p-4 ring-1 ring-slate-100 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg hover:ring-violet-200">
      <div className={`pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-gradient-to-br ${avatar} opacity-20 blur-xl`} />
      <div className="relative flex items-start gap-3">
        <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${avatar} text-sm font-black text-white shadow-md ring-2 ring-white transition-transform duration-200 group-hover:rotate-6 group-hover:scale-110`}>
          {row.student_name?.charAt(0) || 'S'}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-heading text-sm font-extrabold text-slate-800">{row.student_name}</p>
          <p className="font-mono text-[10px] text-slate-400">{row.admission_no} · {row.invoice_no}</p>
        </div>
        <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[9px] font-black text-amber-600 ring-1 ring-amber-100">
          Partial
        </span>
      </div>

      {(row.months || []).length > 0 && (
        <div className="relative mt-3 flex flex-wrap gap-1">
          {row.months!.map(m => (
            <span key={m} className="rounded-full bg-sky-50 px-2 py-0.5 text-[9px] font-bold text-sky-500 ring-1 ring-sky-100">{m}</span>
          ))}
        </div>
      )}

      <div className="relative mt-3">
        <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
          <span>Collected {pct}%</span>
          <span>Rs. {paid.toLocaleString()} / {total.toLocaleString()}</span>
        </div>
        <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100">
          <div className={`h-full rounded-full bg-gradient-to-r ${bar} transition-all duration-500`} style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="relative mt-3 flex items-center justify-between gap-2 border-t border-dashed border-slate-100 pt-3">
        <span className="truncate text-[10px] font-semibold text-slate-400">{row.academic_year_name}</span>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-black text-rose-500 ring-1 ring-rose-100">
          💸 Rs. {due.toLocaleString()} due
        </span>
      </div>
    </article>
  );
}

export default function PartialPaymentPage() {
  const { user } = useAuth();
  const { currentYear } = useActiveAcademicYear();
  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [allRows, setAllRows] = useState<PartialRow[]>([]);
  const [sections, setSections] = useState<string[]>([]);
  const [allClasses, setAllClasses] = useState<string[]>([]);
  // Session is ALWAYS the running session — locked, never changes on
  // loading, searching, or filtering on this page.
  const [runningYear, setRunningYear] = useState<{ id: string; name: string }>({ id: '', name: '' });
  const [filterMonth, setFilterMonth] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterSection, setFilterSection] = useState('');
  const [sortField, setSortField] = useState<'due' | 'student_name' | 'class_name' | 'total_amount'>('due');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const [schoolRes, yearsRes, secRes, clsRes] = await Promise.allSettled([
          schoolSetup.getProfile(),
          academicYears.list(),
          sectionsApi.list({ page_size: 500 }),
          classrooms.list(),
        ]);
        if (cancelled) return;
        if (schoolRes.status === 'fulfilled') setSchool(schoolRes.value.data);
        const y = (yearsRes.status === 'fulfilled' ? yearsRes.value.data.results : []) || [];
        // Running session: context first, else is_current flag, else first row.
        const running = currentYear
          ? { id: String(currentYear.id), name: (currentYear as any).name || '' }
          : (() => {
              const f = y.find((yy: any) => yy.is_current) || y[0];
              return f ? { id: String(f.id), name: f.name || '' } : { id: '', name: '' };
            })();
        setRunningYear(running);
        // All classes from master (ClassRoom) so "All Classes" always lists
        // every class — not just ones having partial invoices right now.
        const dbCls = clsRes.status === 'fulfilled'
          ? ((clsRes.value.data.results || []).map((c: any) => c.name).filter(Boolean))
          : [];
        if (dbCls.length > 0) setAllClasses([...new Set(dbCls)].sort(classSort));
        // All sections from master (not just ones in results) so the
        // "All Sections" dropdown always lists every section.
        const dbSecs = secRes.status === 'fulfilled'
          ? ((secRes.value.data.results || []).map((s: any) => s.name).filter(Boolean))
          : [];
        // Session locked to running — data always loads for it.
        if (dbSecs.length > 0) setSections(dbSecs);
        await loadData(cancelled, running.id, dbSecs);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [currentYear?.id]);

  // Session is locked to running: every fetch uses runningYear.id only.
  const loadData = async (cancelled?: boolean, year?: string, knownSections?: string[]) => {
    try {
      const token = localStorage.getItem('access_token') || '';
      const params = new URLSearchParams();
      const yr = year || runningYear.id;
      if (yr) params.set('academic_year', yr);
      const qs = params.toString();
      const res = await fetch(`/api/reports/partial-payments/${qs ? `?${qs}` : ''}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`${res.status}`);
      const data = await res.json();
      if (!cancelled) {
        setAllRows(data.results || []);
        // Merge master sections + sections present in results.
        const fromRows: string[] = data.sections || [];
        const merged = [...new Set([...(knownSections || sections), ...fromRows].filter(Boolean))].sort();
        if (merged.length > 0) setSections(merged);
      }
    } catch (err: any) {
      if (!cancelled) {
        toast.error('Failed to load partial payments');
        setAllRows([]);
      }
    }
  };

  const uniqueClasses = useMemo(() => {
    // Master class list first; merge any class names seen in rows (e.g. old
    // sessions) so nothing disappears from the dropdown.
    const names = [...new Set([...allClasses, ...allRows.map(r => r.class_name).filter(Boolean)])];
    names.sort(classSort);
    return names;
  }, [allRows, allClasses]);

  const filtered = useMemo(() => {
    let list = [...allRows];
    if (filterClass) list = list.filter(r => r.class_name === filterClass);
    if (filterSection) list = list.filter(r => r.section_name === filterSection);
    if (filterMonth && filterMonth !== 'all') list = list.filter(r => (r.months || []).includes(filterMonth));
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(r =>
        r.student_name?.toLowerCase().includes(q) ||
        r.admission_no?.toLowerCase().includes(q) ||
        r.invoice_no?.toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => {
      const va = a[sortField] ?? '';
      const vb = b[sortField] ?? '';
      const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
      return sortDir === 'desc' ? -cmp : cmp;
    });
    return list;
  }, [allRows, filterClass, filterSection, filterMonth, searchQuery, sortField, sortDir]);

  const groupedByClassThenSection = useMemo(() => {
    const classMap = new Map<string, Map<string, PartialRow[]>>();
    for (const row of filtered) {
      const cls = row.class_name || 'Unknown';
      const sec = row.section_name || 'A';
      if (!classMap.has(cls)) classMap.set(cls, new Map());
      const secMap = classMap.get(cls)!;
      if (!secMap.has(sec)) secMap.set(sec, []);
      secMap.get(sec)!.push(row);
    }
    const sortedClassKeys = [...classMap.keys()].sort(classSort);
    return sortedClassKeys.map(cls => {
      const secMap = classMap.get(cls)!;
      const sortedSecKeys = [...secMap.keys()].sort();
      return {
        className: cls,
        sections: sortedSecKeys.map(sec => ({
          sectionName: sec,
          rows: secMap.get(sec)!,
        })),
      };
    });
  }, [filtered]);

  const stats = useMemo(() => {
    const totalDue = allRows.reduce((s, r) => s + (Number(r.due) || 0), 0);
    const totalPaid = allRows.reduce((s, r) => s + (Number(r.amount_paid) || 0), 0);
    const totalInvoiced = allRows.reduce((s, r) => s + (Number(r.total_amount) || 0), 0);
    return { totalDue, totalPaid, totalInvoiced, invoiceCount: allRows.length };
  }, [allRows]);

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) setSortDir(d => d === 'desc' ? 'asc' : 'desc');
    else { setSortField(field); setSortDir('desc'); }
  };

  const getSortIcon = (field: typeof sortField) => sortField === field ? (sortDir === 'desc' ? '↓' : '↑') : '↕';

  /* Reusable pastel select so all four filters share the same bubble style. */
  const pillSelect = 'w-full appearance-none rounded-full border-2 border-violet-100 bg-violet-50/60 px-4 py-2.5 text-xs font-bold text-slate-600 outline-none transition-all focus:border-violet-300 focus:bg-white';

  const cuteStats = [
    { emoji: '🧾', label: 'Partial Invoices', value: String(stats.invoiceCount), grad: 'from-pink-100 to-rose-50', ring: 'ring-pink-100' },
    { emoji: '💰', label: 'Total Due', value: `Rs. ${stats.totalDue.toLocaleString()}`, grad: 'from-rose-100 to-orange-50', ring: 'ring-rose-100' },
    { emoji: '✅', label: 'Collected', value: `Rs. ${stats.totalPaid.toLocaleString()}`, grad: 'from-emerald-100 to-teal-50', ring: 'ring-emerald-100' },
    { emoji: '📊', label: 'Total Invoiced', value: `Rs. ${stats.totalInvoiced.toLocaleString()}`, grad: 'from-violet-100 to-indigo-50', ring: 'ring-violet-100' },
    { emoji: '🙋', label: 'Showing', value: String(filtered.length), grad: 'from-amber-100 to-yellow-50', ring: 'ring-amber-100' },
  ];

  if (loading) {
    return (
      <div className="animate-fadeIn space-y-4">
        <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-pink-200 via-violet-200 to-sky-200 p-5 shadow-[0_16px_40px_-20px_rgba(168,85,247,0.45)] ring-1 ring-white/70">
          <h1 className="font-heading text-xl font-extrabold text-slate-800">💳 Partial Payments</h1>
          <p className="mt-1 text-sm text-slate-600">Getting everything ready… ✨</p>
        </div>
        <div className="flex flex-col items-center justify-center rounded-[2rem] bg-white/80 py-16 ring-1 ring-white">
          <div className="grid h-16 w-16 place-items-center rounded-[1.5rem] bg-gradient-to-br from-pink-200 via-violet-200 to-sky-200 text-3xl shadow-lg animate-bounce">💳</div>
          <p className="mt-4 text-sm font-bold text-slate-400 animate-pulse">Loading partial payments… ✨</p>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fadeIn space-y-4 pb-6">
      {/* ------------------------------ cute hero ------------------------------ */}
      <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-pink-200 via-violet-200 to-sky-200 p-5 shadow-[0_16px_40px_-20px_rgba(168,85,247,0.45)] ring-1 ring-white/70">
        <div className="pointer-events-none absolute -left-10 -top-16 h-44 w-44 rounded-full bg-white/50 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-16 right-10 h-48 w-48 rounded-full bg-white/40 blur-3xl" />
        <span className="pointer-events-none absolute right-8 top-5 text-3xl animate-twinkle">🌸</span>
        <span className="pointer-events-none absolute right-28 top-10 text-xl opacity-70">☁️</span>
        <span className="pointer-events-none absolute bottom-4 right-16 text-2xl animate-twinkle">✨</span>
        <span className="pointer-events-none absolute bottom-8 right-44 text-lg opacity-60">💫</span>

        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="grid h-14 w-14 place-items-center rounded-[1.25rem] bg-white/70 text-3xl shadow-md ring-2 ring-white backdrop-blur-sm transition-transform duration-200 hover:rotate-6 hover:scale-105">
              💳
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-violet-500">
                Partial Payments{runningYear.name ? ` · ${runningYear.name}` : ''}
              </p>
              <h1 className="font-heading text-2xl font-extrabold text-slate-800">{school?.name || 'School Name'}</h1>
              <p className="mt-0.5 text-sm font-medium text-slate-600">
                Invoices with a little something still pending — hi there! 👋
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-2xl bg-white/70 px-4 py-2.5 shadow-sm ring-1 ring-white backdrop-blur-sm">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-pink-300 to-violet-400 text-sm font-black text-white shadow-sm">{(user?.full_name || 'U').charAt(0)}</span>
            <div>
              <p className="text-sm font-extrabold leading-none text-slate-800">{user?.full_name || '—'}</p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-wide text-violet-500">{user?.role || 'Accountant'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* ---------------------------- candy stats ----------------------------- */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cuteStats.map(s => (
          <div key={s.label} className={`group relative overflow-hidden rounded-[1.6rem] bg-gradient-to-br ${s.grad} p-4 ring-1 ${s.ring} shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lg`}>
            <div className="pointer-events-none absolute -right-5 -top-5 h-16 w-16 rounded-full bg-white/70 blur-xl" />
            <div className="relative flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/80 text-xl shadow-sm ring-1 ring-white transition-transform duration-200 group-hover:rotate-6 group-hover:scale-110">{s.emoji}</span>
              <div className="min-w-0">
                <p className="truncate font-heading text-base font-extrabold text-slate-800">{s.value}</p>
                <p className="truncate text-[11px] font-semibold text-slate-500">{s.label}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* ---------------------------- filter bubble --------------------------- */}
      <div className="rounded-[2rem] bg-white/80 p-5 ring-1 ring-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-2xl bg-pink-50 text-lg ring-1 ring-pink-100">🎀</span>
            <div>
              <h2 className="font-heading text-base font-extrabold text-slate-800">Filters</h2>
              <p className="text-[11px] text-slate-400">Session is locked to the running year on this page</p>
            </div>
          </div>
          <span className="rounded-full bg-pink-50 px-3 py-1 text-[11px] font-black text-pink-500 ring-1 ring-pink-100">
            ✨ {filtered.length} of {allRows.length} invoices
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 items-end gap-3 sm:grid-cols-2 md:grid-cols-6">
          <div className="relative sm:col-span-2">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm">🔍</span>
            <input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search student, admission no or invoice..."
              className="w-full rounded-full border-2 border-pink-100 bg-pink-50/50 py-2.5 pl-10 pr-9 text-xs font-semibold text-slate-600 outline-none transition-all placeholder:text-slate-400 focus:border-pink-300 focus:bg-white"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 hover:text-rose-400">✕</button>
            )}
          </div>

          <div className="flex items-center gap-2 rounded-full bg-gradient-to-r from-emerald-50 to-teal-50 px-3 py-2.5 ring-1 ring-emerald-200/70" title={`Session is always the running session on this page${runningYear.name ? `: ${runningYear.name}` : ''}`}>
            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-500" />
            <span className="truncate text-[11px] font-extrabold text-emerald-700">{runningYear.name ? `Session: ${runningYear.name}` : 'Running Session'}</span>
            <span className="shrink-0 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[8px] font-black text-emerald-600">RUNNING</span>
          </div>

          <select value={filterMonth} onChange={e => setFilterMonth(e.target.value)} className={pillSelect} aria-label="Filter by month">
            <option value="all">All Months</option>
            {BS_MONTHS_ENGLISH.map(m => <option key={m} value={m}>{m}</option>)}
          </select>

          <select value={filterClass} onChange={e => { setFilterClass(e.target.value); setFilterSection(''); }} className={pillSelect} aria-label="Filter by class">
            <option value="">All Classes</option>
            {uniqueClasses.map(c => <option key={c} value={c}>{c}</option>)}
          </select>

          <select value={filterSection} onChange={e => setFilterSection(e.target.value)} className={pillSelect} aria-label="Filter by section">
            <option value="">All Sections</option>
            {sections.map(s => <option key={s} value={s}>Section {s}</option>)}
          </select>
        </div>
      </div>

      {/* ----------------------------- results -------------------------------- */}
      <div className="rounded-[2rem] bg-white/80 p-5 ring-1 ring-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-2xl bg-violet-50 text-lg ring-1 ring-violet-100">📚</span>
            <div>
              <h2 className="font-heading text-base font-extrabold text-slate-800">Partial Payments by Class &amp; Section</h2>
              <p className="text-[11px] text-slate-400">Every invoice that is neither fully paid nor fully unpaid</p>
            </div>
          </div>
          <div className="flex items-center gap-1 rounded-full bg-slate-50 p-1 ring-1 ring-slate-100">
            <span className="px-2 text-[10px] font-black uppercase tracking-wide text-slate-400">Sort</span>
            {([
              ['student_name', '👤 Name'],
              ['total_amount', '📊 Total'],
              ['due', '💸 Due'],
            ] as const).map(([field, label]) => (
              <button key={field} onClick={() => toggleSort(field)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-extrabold transition-all ${
                  sortField === field
                    ? 'bg-white text-violet-600 shadow-sm ring-1 ring-violet-200'
                    : 'text-slate-400 hover:text-violet-500'
                }`}>
                {label} <span className="ml-0.5 text-[9px]">{getSortIcon(field)}</span>
              </button>
            ))}
          </div>
        </div>

        {groupedByClassThenSection.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <div className="relative mb-5">
              <span className="absolute -left-8 top-1 text-2xl animate-twinkle">✨</span>
              <div className="grid h-24 w-24 place-items-center rounded-[2rem] bg-gradient-to-br from-pink-100 via-violet-100 to-sky-100 text-5xl shadow-inner ring-4 ring-white">🧸</div>
              <span className="absolute -right-8 bottom-1 text-2xl animate-twinkle">🌟</span>
            </div>
            <p className="font-heading text-lg font-extrabold text-slate-700">No partial payments yet! 🎉</p>
            <p className="mt-1 max-w-sm text-xs text-slate-400">
              {runningYear.name
                ? `${runningYear.name} (running session) ma sabai invoice fully paid ya fully unpaid chha.`
                : 'All invoices are fully paid or unpaid!'}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <span className="rounded-full bg-pink-50 px-3 py-1 text-[10px] font-bold text-pink-500 ring-1 ring-pink-100">☁️ all clear</span>
              <span className="rounded-full bg-violet-50 px-3 py-1 text-[10px] font-bold text-violet-500 ring-1 ring-violet-100">✨ nice work</span>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {groupedByClassThenSection.map(({ className, sections: secGroups }) => {
              const classCount = secGroups.reduce((s, sg) => s + sg.rows.length, 0);
              const classTotal = secGroups.reduce((s, sg) => s + sg.rows.reduce((ss, r) => ss + (Number(r.total_amount) || 0), 0), 0);
              const classPaid = secGroups.reduce((s, sg) => s + sg.rows.reduce((ss, r) => ss + (Number(r.amount_paid) || 0), 0), 0);
              const classDue = secGroups.reduce((s, sg) => s + sg.rows.reduce((ss, r) => ss + (Number(r.due) || 0), 0), 0);
              return (
                <section key={className} className="overflow-hidden rounded-[1.75rem] ring-1 ring-violet-100">
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-violet-100 via-fuchsia-50 to-pink-50 px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="grid h-9 w-9 place-items-center rounded-2xl bg-white/80 text-lg shadow-sm ring-1 ring-white">📚</span>
                      <div>
                        <p className="font-heading text-sm font-extrabold text-violet-800">{className}</p>
                        <p className="text-[10px] font-semibold text-violet-400">{classCount} invoice{classCount !== 1 ? 's' : ''}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 text-[10px] font-bold">
                      <span className="rounded-full bg-white/70 px-3 py-1 text-slate-500 ring-1 ring-white">📊 Rs. {classTotal.toLocaleString()}</span>
                      <span className="rounded-full bg-white/70 px-3 py-1 text-emerald-600 ring-1 ring-white">✅ Rs. {classPaid.toLocaleString()}</span>
                      <span className="rounded-full bg-white/70 px-3 py-1 text-rose-500 ring-1 ring-white">💸 Rs. {classDue.toLocaleString()}</span>
                    </div>
                  </div>

                  <div className="space-y-4 bg-gradient-to-b from-white to-violet-50/40 p-4">
                    {secGroups.map(({ sectionName, rows: secRows }) => {
                      const secDue = secRows.reduce((s, r) => s + (Number(r.due) || 0), 0);
                      return (
                        <div key={`${className}-${sectionName}`}>
                          <div className="mb-2.5 flex flex-wrap items-center gap-2">
                            <span className="grid h-6 w-6 place-items-center rounded-lg bg-violet-100 text-[10px] font-black text-violet-500">✏️</span>
                            <p className="text-[11px] font-extrabold text-violet-600">Section {sectionName}</p>
                            <span className="rounded-full bg-white px-2 py-0.5 text-[9px] font-bold text-slate-400 ring-1 ring-violet-100">{secRows.length} student{secRows.length !== 1 ? 's' : ''}</span>
                            <span className="text-[10px] font-bold text-rose-500">Rs. {secDue.toLocaleString()} due</span>
                          </div>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                            {secRows.map((row, idx) => <InvoiceCard key={row.invoice_id} row={row} index={idx} />)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
