import { useEffect, useState, useMemo, Fragment } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import { academicYears, schoolSetup, classrooms, sections as sectionsApi } from '../api';
import { BS_MONTHS_ENGLISH } from '../utils/nepaliDate';
import type { SchoolProfile } from '../types';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th,
  LoadingState, EmptyState, SearchInput, Badge, Money, themeInputCls,
} from '../components/CuteUI';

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

  if (loading) {
    return (
      <div className="animate-fadeIn space-y-3.5">
        <PageHeader dense theme={THEMES.sky} emoji="💳" title="Partial Payments"
          subtitle="Invoices with pending balance — loading…" />
        <Panel><LoadingState theme={THEMES.sky} label="Loading partial payments..." /></Panel>
      </div>
    );
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="💳" title={school?.name || 'School Name'}
        subtitle={`Partial Payments — invoices with pending balance${runningYear.name ? ` · Session: ${runningYear.name} (Running)` : ''} 💙`}
        badge={{ emoji: '👤', value: user?.full_name || '—', label: user?.role || 'Accountant' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="📋" label="Partial Invoices" value={stats.invoiceCount} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Total Due" value={`Rs. ${stats.totalDue.toLocaleString()}`} tint="bg-rose-400" />
        <StatCard dense theme={THEMES.sky} emoji="✅" label="Collected" value={`Rs. ${stats.totalPaid.toLocaleString()}`} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="📊" label="Total Invoiced" value={`Rs. ${stats.totalInvoiced.toLocaleString()}`} tint="bg-violet-400" />
        <StatCard dense theme={THEMES.sky} emoji="🙋" label="Showing" value={filtered.length} tint="bg-amber-400" />
      </div>

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="🎛️" title="Filters" sub="Session is locked to the running year on this page" />
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-7 gap-2.5 items-end">
            <div className="sm:col-span-2">
              <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search student, admission no or invoice..." />
            </div>
            <div className="flex items-center gap-1.5 px-3 py-2.5 rounded-2xl text-xs bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 whitespace-nowrap" title={`Session is always the running session on this page${runningYear.name ? `: ${runningYear.name}` : ''}`}>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <span className="font-bold text-emerald-700">{runningYear.name ? `Session: ${runningYear.name}` : 'Running Session'}</span>
              <span className="text-[8px] font-bold text-emerald-600 bg-emerald-100 px-1.5 py-0.5 rounded-full whitespace-nowrap">RUNNING</span>
            </div>
            <select value={filterMonth} onChange={e => setFilterMonth(e.target.value)}
              className={themeInputCls(THEMES.sky)}>
              <option value="all">All Months</option>
              {BS_MONTHS_ENGLISH.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <select value={filterClass} onChange={e => { setFilterClass(e.target.value); setFilterSection(''); }}
              className={themeInputCls(THEMES.sky)}>
              <option value="">All Classes</option>
              {uniqueClasses.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={filterSection} onChange={e => setFilterSection(e.target.value)}
              className={themeInputCls(THEMES.sky)}>
              <option value="">All Sections</option>
              {sections.map(s => <option key={s} value={s}>Section {s}</option>)}
            </select>
            <div className="text-[10px] text-slate-400 flex items-center justify-center bg-slate-50 rounded-2xl border border-slate-100 py-2.5">
              {filtered.length} of {allRows.length} invoices
            </div>
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 flex-wrap">
          <SectionTitle emoji="📊" title="Partial Payments by Class & Section" sub="Every invoice that is neither fully paid nor fully unpaid" />
        </div>

        {groupedByClassThenSection.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji="✅" title="No partial payments found"
            hint={runningYear.name ? `${runningYear.name} (running session) ma sabai invoice fully paid ya fully unpaid chha.` : 'All invoices are fully paid or unpaid!'} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th className="w-10">#</Th>
                  <Th className="cursor-pointer hover:text-sky-600 transition">
                    <span className="inline-flex items-center gap-1" onClick={() => toggleSort('student_name')}>
                      👤 Student <span className="text-[8px]">{getSortIcon('student_name')}</span>
                    </span>
                  </Th>
                  <Th>📋 Invoice</Th>
                  <Th align="right" className="cursor-pointer hover:text-sky-600 transition">
                    <span className="inline-flex items-center gap-1 justify-end" onClick={() => toggleSort('total_amount')}>
                      📊 Total <span className="text-[8px]">{getSortIcon('total_amount')}</span>
                    </span>
                  </Th>
                  <Th align="right">✅ Paid</Th>
                  <Th align="right" className="cursor-pointer hover:text-sky-600 transition">
                    <span className="inline-flex items-center gap-1 justify-end" onClick={() => toggleSort('due')}>
                      ⚠️ Due <span className="text-[8px]">{getSortIcon('due')}</span>
                    </span>
                  </Th>
                  <Th className="text-center">Status</Th>
                </tr>
              </thead>
              <tbody>
                {groupedByClassThenSection.map(({ className, sections: secGroups }) => {
                  const classTotalDue = secGroups.reduce((s, sg) => s + sg.rows.reduce((ss, r) => ss + (Number(r.due) || 0), 0), 0);
                  return (
                    <Fragment key={className}>
                      {/* Class header */}
                      <tr className="bg-gradient-to-r from-sky-50/80 to-indigo-50/30 border-y border-sky-100/60">
                        <td colSpan={3} className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <span className="w-7 h-7 bg-gradient-to-br from-sky-100 to-indigo-100 rounded-xl flex items-center justify-center text-xs">📚</span>
                            <span className="font-bold text-sky-700 text-[11px]">{className}</span>
                            <span className="bg-sky-50 text-sky-700 text-[9px] font-extrabold px-2 py-0.5 rounded-full border border-sky-200/70">
                              {secGroups.reduce((s, sg) => s + sg.rows.length, 0)} invoice{secGroups.reduce((s, sg) => s + sg.rows.length, 0) !== 1 ? 's' : ''}
                            </span>
                          </div>
                        </td>
                        <td className="text-right py-2.5 px-3">
                          <Money value={secGroups.reduce((s, sg) => s + sg.rows.reduce((ss, r) => ss + (Number(r.total_amount) || 0), 0), 0)} tone="slate" strong />
                        </td>
                        <td className="text-right py-2.5 px-3">
                          <Money value={secGroups.reduce((s, sg) => s + sg.rows.reduce((ss, r) => ss + (Number(r.amount_paid) || 0), 0), 0)} tone="emerald" strong />
                        </td>
                        <td className="text-right py-2.5 px-3"><Money value={classTotalDue} tone="rose" strong /></td>
                        <td />
                      </tr>
                      {secGroups.map(({ sectionName, rows: secRows }) => {
                        const secTotal = secRows.reduce((s, r) => s + (Number(r.total_amount) || 0), 0);
                        const secPaid = secRows.reduce((s, r) => s + (Number(r.amount_paid) || 0), 0);
                        const secDue = secRows.reduce((s, r) => s + (Number(r.due) || 0), 0);
                        return (
                          <Fragment key={`${className}-${sectionName}`}>
                            {/* Section sub-header */}
                            <tr className="bg-gradient-to-r from-violet-50/60 to-indigo-50/30 border-y border-violet-100/50">
                              <td colSpan={3} className="py-2 px-4">
                                <div className="flex items-center gap-2">
                                  <span className="w-5 h-5 bg-violet-100 rounded-lg flex items-center justify-center text-violet-600 text-[8px] font-bold">S</span>
                                  <span className="font-bold text-violet-700 text-[10px]">Section {sectionName}</span>
                                  <span className="text-violet-400 text-[9px]">{secRows.length} student{secRows.length !== 1 ? 's' : ''}</span>
                                </div>
                              </td>
                              <td className="text-right py-2 px-3"><Money value={secTotal} tone="slate" /></td>
                              <td className="text-right py-2 px-3"><Money value={secPaid} tone="emerald" /></td>
                              <td className="text-right py-2 px-3"><Money value={secDue} tone="rose" strong /></td>
                              <td />
                            </tr>
                            {secRows.map((row, idx) => (
                              <tr key={row.invoice_id} className="border-b border-slate-50 last:border-0 hover:bg-sky-50/40 transition-all duration-200">
                                <td className="py-2.5 px-3 text-[10px] text-slate-400 font-bold">{idx + 1}</td>
                                <td className="py-2.5 px-3">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="w-7 h-7 bg-gradient-to-br from-violet-400 to-indigo-500 rounded-xl flex items-center justify-center text-white text-[9px] font-bold shadow-sm shrink-0">
                                      {row.student_name?.charAt(0) || 'S' }
                                    </span>
                                    <div className="min-w-0">
                                      <p className="font-bold text-slate-700 text-[11px] truncate">{row.student_name}</p>
                                      <p className="text-[9px] text-slate-400 font-mono">{row.admission_no}</p>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3">
                                  <span className="font-mono text-[10px] text-slate-600">{row.invoice_no}</span>
                                  <p className="text-[9px] text-slate-400">{row.academic_year_name}</p>
                                  {(row.months || []).length > 0 && (
                                    <p className="text-[9px] text-sky-600 font-semibold mt-0.5">{row.months!.join(', ')}</p>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right"><Money value={row.total_amount} tone="slate" strong /></td>
                                <td className="py-2.5 px-3 text-right"><Money value={row.amount_paid} tone="emerald" strong /></td>
                                <td className="py-2.5 px-3 text-right"><Badge tone="rose">Rs. {Number(row.due).toLocaleString()}</Badge></td>
                                <td className="py-2.5 px-3 text-center"><Badge tone="amber">Partial</Badge></td>
                              </tr>
                            ))}
                          </Fragment>
                        );
                      })}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
