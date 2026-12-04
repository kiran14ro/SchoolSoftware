import { useEffect, useState, useMemo, Fragment } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { schoolSetup, classrooms, academicYears, sections as sectionsApi } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import type { SchoolProfile, AcademicYear, ClassRoom, Section } from '../types';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th,
  LoadingState, EmptyState, SearchInput, Badge, Money, themeInputCls,
} from '../components/CuteUI';

interface OutstandingRow {
  student_id: number;
  admission_no: string;
  student_name: string;
  class_name: string;
  section_name: string;
  total_invoice: number;
  total_paid: number;
  discount: number;
  fine: number;
  outstanding: number;
  credit: number;
}

const CLASS_ORDER = ['PG','Nursery','LKG','UKG','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten'];
function classSort(a: string, b: string) {
  const ia = CLASS_ORDER.indexOf(a), ib = CLASS_ORDER.indexOf(b);
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  return a.localeCompare(b);
}

export default function PendingFeesPage() {
  const { user } = useAuth();
  const { currentYear } = useActiveAcademicYear();
  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [allRows, setAllRows] = useState<OutstandingRow[]>([]);
  const [allClasses, setAllClasses] = useState<ClassRoom[]>([]);
  const [dbSections, setDbSections] = useState<Section[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterSection, setFilterSection] = useState('');
  const [filterYear, setFilterYear] = useState('');
  const [sortField, setSortField] = useState<'outstanding' | 'student_name' | 'class_name' | 'total_invoice'>('outstanding');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const [schoolRes, clsRes, yrRes, secRes] = await Promise.allSettled([
          schoolSetup.getProfile(),
          classrooms.list(),
          academicYears.list(),
          sectionsApi.list({ page_size: 500 }),
        ]);
        if (cancelled) return;
        if (schoolRes.status === 'fulfilled') setSchool(schoolRes.value.data);
        if (clsRes.status === 'fulfilled') setAllClasses(clsRes.value.data.results || []);
        if (secRes.status === 'fulfilled') setDbSections(secRes.value.data.results || []);
        let curYearId = '';
        if (yrRes.status === 'fulfilled') {
          setYears(yrRes.value.data.results || []);
        }
        if (currentYear) {
          curYearId = String(currentYear.id);
          setFilterYear(curYearId);
        }
        await loadData(cancelled, curYearId);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const loadData = async (cancelled?: boolean, yearId?: string) => {
    try {
      const token = localStorage.getItem('access_token') || '';
      const params = new URLSearchParams();
      if (yearId) params.set('academic_year', yearId);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await fetch(`/api/reports/outstanding/${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`${res.status}`);
      const data = await res.json();
      if (!cancelled) {
        setAllRows(data.results || []);
      }
    } catch (err: any) {
      if (!cancelled) {
        toast.error('Failed to load outstanding fees');
        setAllRows([]);
      }
    }
  };

  const handleYearChange = async (yearId: string) => {
    setFilterYear(yearId);
    setFilterSection('');
    setLoading(true);
    try {
      await loadData(false, yearId);
    } finally {
      setLoading(false);
    }
  };

  const filtered = useMemo(() => {
    let list = allRows.filter(r => (Number(r.outstanding) || 0) > 0);
    if (filterClass) {
      const selectedClass = allClasses.find(c => String(c.id) === String(filterClass));
      const className = selectedClass?.name || '';
      if (className) list = list.filter(r => r.class_name === className);
    }
    if (filterSection) list = list.filter(r => r.section_name === filterSection);
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(r =>
        r.student_name?.toLowerCase().includes(q) ||
        r.admission_no?.toLowerCase().includes(q) ||
        r.class_name?.toLowerCase().includes(q) ||
        r.section_name?.toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => {
      const va = a[sortField] ?? '';
      const vb = b[sortField] ?? '';
      const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
      return sortDir === 'desc' ? -cmp : cmp;
    });
    return list;
  }, [allRows, allClasses, filterClass, filterSection, searchQuery, sortField, sortDir]);

  const groupedByClassThenSection = useMemo(() => {
    const classMap = new Map<string, Map<string, OutstandingRow[]>>();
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
    const totalDue = allRows.reduce((s, r) => s + (Number(r.outstanding) || 0), 0);
    const totalPaid = allRows.reduce((s, r) => s + (Number(r.total_paid) || 0), 0);
    const totalInvoiced = allRows.reduce((s, r) => s + (Number(r.total_invoice) || 0), 0);
    const studentsWithDues = allRows.filter(r => (Number(r.outstanding) || 0) > 0).length;
    return { totalDue, totalPaid, totalInvoiced, studentsWithDues };
  }, [allRows]);

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) setSortDir(d => d === 'desc' ? 'asc' : 'desc');
    else { setSortField(field); setSortDir('desc'); }
  };

  const getSortIcon = (field: typeof sortField) => sortField === field ? (sortDir === 'desc' ? '↓' : '↑') : '↕';

  if (loading) {
    return (
      <div className="animate-fadeIn space-y-3.5">
        <PageHeader dense theme={THEMES.sky} emoji="⏳" title="Pending Fees"
          subtitle="Students with outstanding balances — loading…" />
        <Panel><LoadingState theme={THEMES.sky} label="Loading pending fees..." /></Panel>
      </div>
    );
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="⏳" title={school?.name || 'School Name'}
        subtitle="Pending Fees — students with outstanding balances 💙"
        badge={{ emoji: '👤', value: user?.full_name || '—', label: user?.role || 'Accountant' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="⏳" label="Students with Dues" value={stats.studentsWithDues} tint="bg-amber-400" />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Total Outstanding" value={`Rs. ${stats.totalDue.toLocaleString()}`} tint="bg-rose-400" />
        <StatCard dense theme={THEMES.sky} emoji="✅" label="Total Collected" value={`Rs. ${stats.totalPaid.toLocaleString()}`} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="📊" label="Total Invoiced" value={`Rs. ${stats.totalInvoiced.toLocaleString()}`} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="🙋" label="Showing" value={filtered.length} tint="bg-violet-400" />
      </div>

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="🎛️" title="Filters" sub="Search, then narrow by session, class or section" />
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
            <div className="sm:col-span-2">
              <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search student, admission no, class or section..." />
            </div>
            <select value={filterYear} onChange={e => handleYearChange(e.target.value)}
              className={themeInputCls(THEMES.sky)}>
              <option value="">All Years</option>
              {years.map(y => <option key={y.id} value={y.id}>{y.name}{y.is_current ? ' (Current)' : ''}</option>)}
            </select>
            <select value={filterClass} onChange={e => { setFilterClass(e.target.value); setFilterSection(''); }}
              className={themeInputCls(THEMES.sky)}>
              <option value="">All Classes</option>
              {allClasses.sort((a, b) => a.order - b.order).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={filterSection} onChange={e => setFilterSection(e.target.value)}
              className={themeInputCls(THEMES.sky)}>
              <option value="">All Sections</option>
              {dbSections
                .filter(s => !filterClass || (s.class_rooms || []).includes(Number(filterClass)))
                .map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
            </select>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between">
            <div className="text-[10px] text-slate-400">
              {filtered.length} of {allRows.length} students
            </div>
            {(filterClass || filterSection || filterYear) && (
              <button onClick={() => { setFilterClass(''); setFilterSection(''); }}
                className="text-[10px] text-rose-500 hover:text-rose-600 font-bold transition">
                Clear filters
              </button>
            )}
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 flex-wrap">
          <SectionTitle emoji="📋" title="Pending Fees by Class & Section" sub="Grouped totals so you can spot the big gaps fast" />
        </div>

        {groupedByClassThenSection.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji="📋" title="No pending fees found"
            hint="All students are up to date!" />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Pending Fees</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th className="w-10">#</Th>
                  <Th className="cursor-pointer hover:text-sky-600 transition">
                    <span className="inline-flex items-center gap-1" onClick={() => toggleSort('student_name')}>
                      👤 Student <span className="text-[8px]">{getSortIcon('student_name')}</span>
                    </span>
                  </Th>
                  <Th className="cursor-pointer hover:text-sky-600 transition">
                    <span className="inline-flex items-center gap-1" onClick={() => toggleSort('class_name')}>
                      🏫 Class <span className="text-[8px]">{getSortIcon('class_name')}</span>
                    </span>
                  </Th>
                  <Th>📋 Section</Th>
                  <Th align="right" className="cursor-pointer hover:text-sky-600 transition">
                    <span className="inline-flex items-center gap-1 justify-end" onClick={() => toggleSort('total_invoice')}>
                      📊 Total <span className="text-[8px]">{getSortIcon('total_invoice')}</span>
                    </span>
                  </Th>
                  <Th align="right">✅ Paid</Th>
                  <Th align="right">🎁 Discount</Th>
                  <Th align="right">⚠️ Fine</Th>
                  <Th align="right" className="cursor-pointer hover:text-sky-600 transition">
                    <span className="inline-flex items-center gap-1 justify-end" onClick={() => toggleSort('outstanding')}>
                      💸 Outstanding <span className="text-[8px]">{getSortIcon('outstanding')}</span>
                    </span>
                  </Th>
                </tr>
              </thead>
              <tbody>
                {groupedByClassThenSection.map(({ className, sections: secGroups }) => {
                  const classTotal = secGroups.reduce((s, sg) => s + sg.rows.reduce((ss, r) => ss + (Number(r.total_invoice) || 0), 0), 0);
                  const classPaid = secGroups.reduce((s, sg) => s + sg.rows.reduce((ss, r) => ss + (Number(r.total_paid) || 0), 0), 0);
                  const classDue = secGroups.reduce((s, sg) => s + sg.rows.reduce((ss, r) => ss + (Number(r.outstanding) || 0), 0), 0);
                  const classStudents = secGroups.reduce((s, sg) => s + sg.rows.length, 0);
                  return (
                    <Fragment key={className}>
                      {/* Class Header */}
                      <tr className="bg-gradient-to-r from-amber-50/80 to-orange-50/30 border-y border-amber-100/60">
                        <td colSpan={4} className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <span className="w-7 h-7 bg-gradient-to-br from-amber-100 to-orange-100 rounded-xl flex items-center justify-center text-xs">📚</span>
                            <span className="font-bold text-amber-700 text-[11px]">{className}</span>
                            <span className="bg-amber-50 text-amber-700 text-[9px] font-extrabold px-2 py-0.5 rounded-full border border-amber-200/60">
                              {classStudents} student{classStudents !== 1 ? 's' : ''}
                            </span>
                          </div>
                        </td>
                        <td className="text-right py-2.5 px-3"><Money value={classTotal} tone="slate" strong /></td>
                        <td className="text-right py-2.5 px-3"><Money value={classPaid} tone="emerald" strong /></td>
                        <td className="text-right py-2.5 px-3 text-[10px] text-slate-300 font-bold">-</td>
                        <td className="text-right py-2.5 px-3 text-[10px] text-slate-300 font-bold">-</td>
                        <td className="text-right py-2.5 px-3"><Money value={classDue} tone="rose" strong /></td>
                      </tr>
                      {secGroups.map(({ sectionName, rows: secRows }) => {
                        const secTotal = secRows.reduce((s, r) => s + (Number(r.total_invoice) || 0), 0);
                        const secPaid = secRows.reduce((s, r) => s + (Number(r.total_paid) || 0), 0);
                        const secDue = secRows.reduce((s, r) => s + (Number(r.outstanding) || 0), 0);
                        return (
                          <Fragment key={`${className}-${sectionName}`}>
                            {/* Section sub-header */}
                            <tr className="bg-gradient-to-r from-violet-50/60 to-indigo-50/30 border-y border-violet-100/50">
                              <td colSpan={4} className="py-2 px-4">
                                <div className="flex items-center gap-2">
                                  <span className="w-5 h-5 bg-violet-100 rounded-lg flex items-center justify-center text-violet-600 text-[8px] font-bold">S</span>
                                  <span className="font-bold text-violet-700 text-[10px]">Section {sectionName}</span>
                                  <span className="text-violet-400 text-[9px]">{secRows.length} student{secRows.length !== 1 ? 's' : ''}</span>
                                </div>
                              </td>
                              <td className="text-right py-2 px-3"><Money value={secTotal} tone="slate" /></td>
                              <td className="text-right py-2 px-3"><Money value={secPaid} tone="emerald" /></td>
                              <td className="text-right py-2 px-3 text-[9px] text-slate-300 font-bold">-</td>
                              <td className="text-right py-2 px-3 text-[9px] text-slate-300 font-bold">-</td>
                              <td className="text-right py-2 px-3"><Money value={secDue} tone="rose" strong /></td>
                            </tr>
                            {secRows.map((row, idx) => (
                              <tr key={row.student_id} className="border-b border-slate-50 last:border-0 hover:bg-sky-50/40 transition-all duration-200 group">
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
                                <td className="py-2.5 px-3"><Badge tone="sky">{row.class_name}</Badge></td>
                                <td className="py-2.5 px-3"><Badge tone="violet">{row.section_name || '-' }</Badge></td>
                                <td className="py-2.5 px-3 text-right"><Money value={Number(row.total_invoice) || 0} tone="slate" strong /></td>
                                <td className="py-2.5 px-3 text-right"><Money value={Number(row.total_paid) || 0} tone="emerald" strong /></td>
                                <td className="py-2.5 px-3 text-right">
                                  {(Number(row.discount) || 0) > 0
                                    ? <span className="font-mono text-[10px] font-bold text-violet-600">Rs. {Number(row.discount).toLocaleString()}</span>
                                    : <span className="text-slate-300">-</span>}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  {(Number(row.fine) || 0) > 0
                                    ? <span className="font-mono text-[10px] font-bold text-amber-600">Rs. {Number(row.fine).toLocaleString()}</span>
                                    : <span className="text-slate-300">-</span>}
                                </td>
                                <td className="py-2.5 px-3 text-right">
                                  {(Number(row.outstanding) || 0) > 0 ? (
                                    <Badge tone="rose">Rs. {Number(row.outstanding).toLocaleString()}</Badge>
                                  ) : (Number(row.credit) || 0) > 0 ? (
                                    <Badge tone="emerald">Rs. {Number(row.credit).toLocaleString()} credit</Badge>
                                  ) : (
                                    <Badge tone="slate">Settled</Badge>
                                  )}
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
