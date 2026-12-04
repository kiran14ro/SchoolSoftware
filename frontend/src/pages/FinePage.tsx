import { useEffect, useState, useMemo, Fragment } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import { academicYears, schoolSetup, classrooms, sections as sectionsApi } from '../api';
import { BS_MONTHS_ENGLISH } from '../utils/nepaliDate';
import type { SchoolProfile } from '../types';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th,
  LoadingState, EmptyState, SearchInput, Money, themeInputCls,
} from '../components/CuteUI';

interface FineItem {
  invoice_id: number;
  invoice_no: string;
  fee_head: string;
  month: string;
  fine: number;
  fine_paid: number;
}

interface FineRow {
  student_id: number;
  student_name: string;
  admission_no: string;
  class_name: string;
  section_name: string;
  academic_year_name: string;
  items: FineItem[];
  total_fine: number;
}

const CLASS_ORDER = ['PG','Nursery','LKG','UKG','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten'];
function classSort(a: string, b: string) {
  const ia = CLASS_ORDER.indexOf(a), ib = CLASS_ORDER.indexOf(b);
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  return a.localeCompare(b);
}

export default function FinePage() {
  const { user } = useAuth();
  const { currentYear } = useActiveAcademicYear();
  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [allRows, setAllRows] = useState<FineRow[]>([]);
  const [sections, setSections] = useState<string[]>([]);
  const [allClasses, setAllClasses] = useState<string[]>([]);
  const [years, setYears] = useState<{ id: string; name: string }[]>([]);
  const [runningYear, setRunningYear] = useState<{ id: string; name: string }>({ id: '', name: '' });
  const [filterYear, setFilterYear] = useState<string>('');
  const [filterMonth, setFilterMonth] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterSection, setFilterSection] = useState('');
  const [sortField, setSortField] = useState<'total_fine' | 'student_name' | 'class_name'>('total_fine');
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
        const yearList = y.map((yy: any) => ({ id: String(yy.id), name: yy.name || '' }));
        setYears(yearList);
        const running = currentYear
          ? { id: String(currentYear.id), name: (currentYear as any).name || '' }
          : (() => {
              const f = y.find((yy: any) => yy.is_current) || y[0];
              return f ? { id: String(f.id), name: f.name || '' } : { id: '', name: '' };
            })();
        setRunningYear(running);
        setFilterYear(running.id);
        const dbCls = clsRes.status === 'fulfilled'
          ? ((clsRes.value.data.results || []).map((c: any) => c.name).filter(Boolean))
          : [];
        if (dbCls.length > 0) setAllClasses([...new Set(dbCls)].sort(classSort));
        const dbSecs = secRes.status === 'fulfilled'
          ? ((secRes.value.data.results || []).map((s: any) => s.name).filter(Boolean))
          : [];
        if (dbSecs.length > 0) setSections(dbSecs);
        await loadData(cancelled, running.id, dbSecs);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [currentYear?.id]);

  const loadData = async (cancelled?: boolean, year?: string, knownSections?: string[]) => {
    try {
      const token = localStorage.getItem('access_token') || '';
      const params = new URLSearchParams();
      const yr = year || filterYear || runningYear.id;
      if (yr) params.set('academic_year', yr);
      if (filterMonth && filterMonth !== 'all') params.set('month', filterMonth);
      if (filterClass) params.set('class_room', filterClass);
      if (filterSection) params.set('section', filterSection);
      const qs = params.toString();
      const res = await fetch(`/api/reports/applied-fines/${qs ? `?${qs}` : ''}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`${res.status}`);
      const data = await res.json();
      if (!cancelled) {
        setAllRows(data.results || []);
        const fromRows: string[] = data.sections || [];
        const merged = [...new Set([...(knownSections || sections), ...fromRows].filter(Boolean))].sort();
        if (merged.length > 0) setSections(merged);
      }
    } catch (err: any) {
      if (!cancelled) {
        toast.error('Failed to load applied fines');
        setAllRows([]);
      }
    }
  };

  const uniqueClasses = useMemo(() => {
    const names = [...new Set([...allClasses, ...allRows.map(r => r.class_name).filter(Boolean)])];
    names.sort(classSort);
    return names;
  }, [allRows, allClasses]);

  const filtered = useMemo(() => {
    let list = [...allRows];
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(r =>
        r.student_name?.toLowerCase().includes(q) ||
        r.admission_no?.toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => {
      const va = a[sortField] ?? '';
      const vb = b[sortField] ?? '';
      const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
      return sortDir === 'desc' ? -cmp : cmp;
    });
    return list;
  }, [allRows, searchQuery, sortField, sortDir]);

  const groupedByClassThenSection = useMemo(() => {
    const classMap = new Map<string, Map<string, FineRow[]>>();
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
    const totalStudents = allRows.length;
    const totalFine = allRows.reduce((s, r) => s + (Number(r.total_fine) || 0), 0);
    const totalFeeHeads = allRows.reduce((s, r) => s + (r.items?.length || 0), 0);
    return { totalStudents, totalFine, totalFeeHeads };
  }, [allRows]);

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) setSortDir(d => d === 'desc' ? 'asc' : 'desc');
    else { setSortField(field); setSortDir('desc'); }
  };

  const getSortIcon = (field: typeof sortField) => sortField === field ? (sortDir === 'desc' ? '↓' : '↑') : '↕';

  if (loading) {
    return (
      <div className="animate-fadeIn space-y-3.5">
        <PageHeader dense theme={THEMES.sky} emoji="🚨" title="Applied Fines"
          subtitle="Students with fines on invoices — loading…" />
        <Panel><LoadingState theme={THEMES.sky} label="Loading applied fines..." /></Panel>
      </div>
    );
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="🚨" title={school?.name || 'School Name'}
        subtitle={`Applied Fines — students with fines on invoices${runningYear.name ? ` · Session: ${runningYear.name} (Running)` : ''} 💙`}
        badge={{ emoji: '👤', value: user?.full_name || '—', label: user?.role || 'Accountant' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="👥" label="Students with Fines" value={stats.totalStudents} tint="bg-rose-400" />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Total Fine Amount" value={`Rs. ${stats.totalFine.toLocaleString()}`} tint="bg-amber-400" />
        <StatCard dense theme={THEMES.sky} emoji="📋" label="Fee Heads Fined" value={stats.totalFeeHeads} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="📚" label="Classes" value={uniqueClasses.length} tint="bg-indigo-400" />
        <StatCard dense theme={THEMES.sky} emoji="🗂️" label="Sections" value={sections.length} tint="bg-violet-400" />
      </div>

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="🎛️" title="Filters" sub="Narrow fines by session, month, class or section" />
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-7 gap-2.5 items-end">
            <div className="sm:col-span-2">
              <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search student, admission no..." />
            </div>
            <select value={filterYear} onChange={e => { setFilterYear(e.target.value); loadData(false, e.target.value); }}
              className={themeInputCls(THEMES.sky)}>
              {years.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}
            </select>
            <select value={filterMonth} onChange={e => { setFilterMonth(e.target.value); loadData(); }}
              className={themeInputCls(THEMES.sky)}>
              <option value="all">All Months</option>
              {BS_MONTHS_ENGLISH.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
            <select value={filterClass} onChange={e => { setFilterClass(e.target.value); setFilterSection(''); loadData(); }}
              className={themeInputCls(THEMES.sky)}>
              <option value="">All Classes</option>
              {uniqueClasses.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={filterSection} onChange={e => { setFilterSection(e.target.value); loadData(); }}
              className={themeInputCls(THEMES.sky)}>
              <option value="">All Sections</option>
              {sections.map(s => <option key={s} value={s}>Section {s}</option>)}
            </select>
            <div className="text-[10px] text-slate-400 flex items-center justify-center bg-slate-50 rounded-2xl border border-slate-100 py-2.5">
              {filtered.length} of {allRows.length} students
            </div>
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 flex-wrap">
          <SectionTitle emoji="📊" title="Fines by Class & Section" sub="Tap the eye icon to see the fee-head breakdown" />
        </div>

        {groupedByClassThenSection.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji="✅" title="No fines applied"
            hint={runningYear.name ? `${runningYear.name} ma kasailai pani fine lageko xaina.` : 'No fines applied to any student!'} />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Applied Fines</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th className="w-10">#</Th>
                  <Th className="cursor-pointer hover:text-sky-600 transition">
                    <span className="inline-flex items-center gap-1" onClick={() => toggleSort('student_name')}>
                      👤 Student <span className="text-[8px]">{getSortIcon('student_name')}</span>
                    </span>
                  </Th>
                  <Th>📋 Admission No</Th>
                  <Th align="right" className="cursor-pointer hover:text-sky-600 transition">
                    <span className="inline-flex items-center gap-1 justify-end" onClick={() => toggleSort('total_fine')}>
                      💰 Total Fine <span className="text-[8px]">{getSortIcon('total_fine')}</span>
                    </span>
                  </Th>
                  <Th className="text-center">📋 Details</Th>
                </tr>
              </thead>
              <tbody>
                {groupedByClassThenSection.map(({ className, sections: secGroups }) => {
                  const classTotalFine = secGroups.reduce((s, sg) => s + sg.rows.reduce((ss, r) => ss + (Number(r.total_fine) || 0), 0), 0);
                  return (
                    <Fragment key={className}>
                      {/* Class header */}
                      <tr className="bg-gradient-to-r from-rose-50/70 to-violet-50/30 border-y border-rose-100/60">
                        <td colSpan={2} className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <span className="w-7 h-7 bg-gradient-to-br from-rose-100 to-amber-100 rounded-xl flex items-center justify-center text-xs">📚</span>
                            <span className="font-bold text-rose-700 text-[11px]">{className}</span>
                            <span className="bg-rose-50 text-rose-700 text-[9px] font-extrabold px-2 py-0.5 rounded-full border border-rose-100">
                              {secGroups.reduce((s, sg) => s + sg.rows.length, 0)} student{secGroups.reduce((s, sg) => s + sg.rows.length, 0) !== 1 ? 's' : ''}
                            </span>
                          </div>
                        </td>
                        <td />
                        <td className="text-right py-2.5 px-3">
                          <Money value={classTotalFine} tone="rose" strong />
                        </td>
                        <td />
                      </tr>
                      {secGroups.map(({ sectionName, rows: secRows }) => {
                        const secTotal = secRows.reduce((s, r) => s + (Number(r.total_fine) || 0), 0);
                        return (
                          <Fragment key={`${className}-${sectionName}`}>
                            {/* Section sub-header */}
                            <tr className="bg-gradient-to-r from-violet-50/60 to-indigo-50/30 border-y border-violet-100/40">
                              <td colSpan={2} className="py-2 px-4">
                                <div className="flex items-center gap-2">
                                  <span className="w-5 h-5 bg-violet-100 rounded-lg flex items-center justify-center text-violet-600 text-[8px] font-bold">S</span>
                                  <span className="font-bold text-violet-700 text-[10px]">Section {sectionName}</span>
                                  <span className="text-violet-400 text-[9px]">{secRows.length} student{secRows.length !== 1 ? 's' : ''}</span>
                                </div>
                              </td>
                              <td />
                              <td className="text-right py-2 px-3"><Money value={secTotal} tone="rose" /></td>
                              <td />
                            </tr>
                            {secRows.map((row, idx) => (
                              <tr key={row.student_id} className="border-b border-slate-50 last:border-0 hover:bg-rose-50/30 transition-all duration-200">
                                <td className="py-2.5 px-3 text-[10px] text-slate-400 font-bold">{idx + 1}</td>
                                <td className="py-2.5 px-3">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="w-7 h-7 bg-gradient-to-br from-rose-400 to-amber-400 rounded-xl flex items-center justify-center text-white text-[9px] font-bold shadow-sm shrink-0">
                                      {row.student_name?.charAt(0) || 'S' }
                                    </span>
                                    <div className="min-w-0">
                                      <p className="font-bold text-slate-700 text-[11px] truncate">{row.student_name}</p>
                                      <p className="text-[9px] text-slate-400 font-mono">{row.admission_no}</p>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3">
                                  <span className="font-mono text-[10px] text-slate-600">{row.admission_no}</span>
                                  <p className="text-[9px] text-slate-400">{row.academic_year_name}</p>
                                </td>
                                <td className="py-2.5 px-3 text-right"><Money value={row.total_fine} tone="rose" strong /></td>
                                <td className="py-2.5 px-3 text-center">
                                  <div className="inline-flex items-center justify-center gap-1">
                                    <span className="px-2 py-1 rounded-full text-[9px] font-extrabold bg-rose-50 text-rose-600 border border-rose-100">
                                      {row.items.length} fee head{row.items.length !== 1 ? 's' : ''}
                                    </span>
                                    <button onClick={(e) => {
                                      e.stopPropagation();
                                      const detail = row.items.map(i => `${i.fee_head} (${i.month}): NPR ${i.fine.toLocaleString()} (Paid: ${i.fine_paid})`).join('\n');
                                      alert(detail || 'No fine details');
                                    }} className="p-1 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-rose-500 transition" title="View details">
                                      👁️
                                    </button>
                                  </div>
                                </td>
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
