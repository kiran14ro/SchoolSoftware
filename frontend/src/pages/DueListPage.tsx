import { useEffect, useState, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import { academicYears, schoolSetup, sections as sectionsApi, classrooms } from '../api';
import type { SchoolProfile, AcademicYear } from '../types';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, SearchInput,
  LoadingState, EmptyState, Badge, Money, themeInputCls,
} from '../components/CuteUI';

interface DueRow {
  student_id: number; class_room_id?: number | null;
  admission_no: string; student_name: string; class_name: string;
  section_name: string;
  total_invoice: number; total_paid: number; discount: number; fine: number;
  outstanding: number; credit: number;
}

const CLASS_ORDER = ['PG','Nursery','LKG','UKG','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten'];
function classSort(a: string, b: string) {
  const ia = CLASS_ORDER.indexOf(a), ib = CLASS_ORDER.indexOf(b);
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  return a.localeCompare(b);
}

const API_BASE = '/api';
const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` });

export default function DueListPage() {
  const { user } = useAuth();
  const { currentYear } = useActiveAcademicYear();
  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [rows, setRows] = useState<DueRow[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [yearList, setYearList] = useState<AcademicYear[]>([]);
  const [sectionList, setSectionList] = useState<string[]>([]);
  const [classList, setClassList] = useState<{ id: number; name: string }[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterYear, setFilterYear] = useState<string>(currentYear ? String(currentYear.id) : '');
  const [filterClass, setFilterClass] = useState('');
  const [filterSection, setFilterSection] = useState('');
  const [sortField, setSortField] = useState<'outstanding' | 'student_name' | 'total_invoice'>('outstanding');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');

  // Load reference data on mount
  useEffect(() => {
    const loadRef = async () => {
      try {
        const [yrRes, secRes, clsRes] = await Promise.allSettled([
          academicYears.list(),
          sectionsApi.list({ page_size: 500 }),
          classrooms.list(),
        ]);
        if (yrRes.status === 'fulfilled') setYearList(yrRes.value.data.results || []);
        if (secRes.status === 'fulfilled') setSectionList([...new Set(secRes.value.data.results?.map((s: any) => s.name).filter(Boolean) || [])].sort());
        if (clsRes.status === 'fulfilled') {
          const seen = new Set<string>();
          const classes = (clsRes.value.data.results || [])
            .filter((c: any) => c?.id && c?.name && !seen.has(String(c.name)) && seen.add(String(c.name)))
            .map((c: any) => ({ id: c.id, name: c.name }))
            .sort((a: any, b: any) => classSort(a.name, b.name));
          setClassList(classes);
        }
      } catch (e) {}
    };
    loadRef();
  }, []);

  // Sync filterYear with currentYear from context
  useEffect(() => {
    if (currentYear) {
      setFilterYear(String(currentYear.id));
    }
  }, [currentYear?.id]);

  useEffect(() => { loadData(); }, [filterYear, filterClass, filterSection]);

  const loadData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterYear) params.set('academic_year', filterYear);
      else params.set('all_sessions', 'true');
      // The backend filters by class_room ID, not by class name.
      if (filterClass && /^\d+$/.test(filterClass)) params.set('class_room', filterClass);
      if (filterSection) params.set('section', filterSection);
      params.set('page_size', '500');

      const [schoolRes, dataRes] = await Promise.allSettled([
        fetch(`${API_BASE}/school/school-profile/1/`, { headers: headers() }).then(r => r.json()),
        fetch(`${API_BASE}/reports/outstanding/?${params}`, { headers: headers() }).then(r => r.json()),
      ]);
      if (schoolRes.status === 'fulfilled') setSchool(schoolRes.value);
      if (dataRes.status === 'fulfilled') {
        setRows(dataRes.value.results || []);
        setSummary(dataRes.value.summary || {});
      }
    } catch (err: any) {}
    setLoading(false);
  };

  const filtered = useMemo(() => {
    let list = rows.filter(r => (Number(r.outstanding) || 0) > 0);
    if (filterClass) {
      list = list.filter(r =>
        r.class_room_id ? String(r.class_room_id) === filterClass : r.class_name === filterClass,
      );
    }
    if (filterSection) list = list.filter(r => r.section_name === filterSection);
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(r => r.student_name?.toLowerCase().includes(q) || r.admission_no?.toLowerCase().includes(q));
    }
    list.sort((a, b) => {
      const va = sortField === 'student_name' ? a.student_name : Number(a[sortField] || 0);
      const vb = sortField === 'student_name' ? b.student_name : Number(b[sortField] || 0);
      const cmp = sortField === 'student_name' ? String(va).localeCompare(String(vb)) : (va as number) - (vb as number);
      return sortDir === 'desc' ? -cmp : cmp;
    });
    return list;
  }, [rows, filterClass, filterSection, searchQuery, sortField, sortDir]);

  // Use classList from the API; fall back to names present in the report rows.
  const uniqueClasses: { id: number | string; name: string }[] = classList.length > 0
    ? classList
    : [...new Set(rows.map(r => r.class_name).filter(Boolean) as string[])].sort(classSort).map(n => ({ id: n, name: n }));

  const totalDue = filtered.reduce((s, r) => s + (Number(r.outstanding) || 0), 0);
  const totalPaid = filtered.reduce((s, r) => s + (Number(r.total_paid) || 0), 0);
  const totalInvoice = filtered.reduce((s, r) => s + (Number(r.total_invoice) || 0), 0);

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) setSortDir(d => d === 'desc' ? 'asc' : 'desc');
    else { setSortField(field); setSortDir('desc'); }
  };

  const getSortIcon = (field: typeof sortField) => sortField === field ? (sortDir === 'desc' ? '↓' : '↑') : '↕';

  const getDueLevel = (outstanding: number) => {
    if (outstanding > 50000) return { border: 'border-rose-200', bar: 'bg-rose-500', tone: 'rose' as const, label: 'Critical', emoji: '🔴' };
    if (outstanding > 20000) return { border: 'border-sky-200', bar: 'bg-sky-500', tone: 'sky' as const, label: 'High', emoji: '🟠' };
    if (outstanding > 5000) return { border: 'border-amber-200', bar: 'bg-amber-500', tone: 'amber' as const, label: 'Medium', emoji: '🟡' };
    return { border: 'border-emerald-200', bar: 'bg-emerald-500', tone: 'emerald' as const, label: 'Low', emoji: '🟢' };
  };

  if (loading) {
    return (
      <div className="animate-fadeIn space-y-3.5">
        <PageHeader dense theme={THEMES.sky} emoji="📋" title="Due List"
          subtitle="Students with outstanding fee balances — fetching…" />
        <Panel><LoadingState theme={THEMES.sky} label="Loading due list..." /></Panel>
      </div>
    );
  }

  const yearName = filterYear && yearList.find(y => String(y.id) === filterYear) ? yearList.find(y => String(y.id) === filterYear)?.name : '';

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="📋" title={school?.name || 'School Name'}
        subtitle={`Due List — students with outstanding fee balances${yearName ? ` · ${yearName}` : ''} 💙`}
        badge={{ emoji: '👤', value: user?.full_name || '—', label: user?.role || 'User' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="🙋" label="Students with Dues" value={filtered.length} tint="bg-rose-400" />
        <StatCard dense theme={THEMES.sky} emoji="⚠️" label="Total Due" value={`Rs. ${totalDue.toLocaleString()}`} tint="bg-amber-400" />
        <StatCard dense theme={THEMES.sky} emoji="✅" label="Total Collected" value={`Rs. ${totalPaid.toLocaleString()}`} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="📈" label="Collection Rate" value={`${totalInvoice > 0 ? Math.round((totalPaid / totalInvoice) * 100) : 0}%`} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="🧾" label="Total Invoiced" value={`Rs. ${totalInvoice.toLocaleString()}`} tint="bg-violet-400" />
      </div>

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="🎛️" title="Filters" sub="Slice the due list by session, class or section" />
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3 items-end">
            <div className="xl:col-span-2">
              <p className="text-[10px] font-bold text-slate-500 mb-1">Search</p>
              <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search student or adm no..." />
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-500 mb-1">Session</p>
              <select value={filterYear} onChange={e => setFilterYear(e.target.value)} className={`w-full ${themeInputCls(THEMES.sky)}`}>
                <option value="">All Sessions</option>
                {yearList.map(y => <option key={y.id} value={String(y.id)}>{y.name}{y.is_current ? ' (Current)' : ''}</option>)}
              </select>
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-500 mb-1">Class</p>
              <select value={filterClass} onChange={e => setFilterClass(e.target.value)} className={`w-full ${themeInputCls(THEMES.sky)}`}>
                <option value="">All Classes</option>
                {uniqueClasses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-500 mb-1">Section</p>
              <select value={filterSection} onChange={e => setFilterSection(e.target.value)} className={`w-full ${themeInputCls(THEMES.sky)}`}>
                <option value="">All Sections</option>
                {sectionList.map(s => <option key={s} value={s}>Section {s}</option>)}
              </select>
            </div>
          </div>
          <div className="mt-3 text-[11px] font-semibold text-slate-500">{filtered.length} students with dues</div>
        </div>
      </Panel>

      {filtered.length === 0 ? (
        <Panel>
          <EmptyState theme={THEMES.sky} emoji="🎉" title="All Clear!"
            hint="No students with outstanding dues." />
        </Panel>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((row, idx) => {
            const level = getDueLevel(Number(row.outstanding));
            const paidPct = Number(row.total_invoice) > 0 ? Math.round((Number(row.total_paid) / Number(row.total_invoice)) * 100) : 0;
            return (
              <div key={row.student_id || idx}
                className={`relative overflow-hidden bg-white/70 backdrop-blur-md rounded-2xl border shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 ${level.border}`}>
                <div className="flex items-center gap-4 p-3">
                  <div className="w-10 h-10 bg-gradient-to-br from-violet-400 to-indigo-500 rounded-2xl text-white text-[11px] font-bold flex items-center justify-center shrink-0 shadow-md">
                    {row.student_name?.charAt(0) || 'S' }
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-slate-800 text-xs truncate">{row.student_name}</p>
                      <Badge tone="sky">{row.class_name}{row.section_name ? ` / ${row.section_name}` : ''}</Badge>
                      <span className="text-[9px] text-slate-400 font-mono">{row.admission_no}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full ${level.bar}`} style={{ width: `${Math.min(paidPct, 100)}%` }}></div>
                      </div>
                      <span className="text-[9px] text-slate-400 shrink-0">{paidPct}% paid</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <Money value={row.outstanding} tone="rose" strong />
                    <p className="text-[9px] text-slate-400">of Rs. {Number(row.total_invoice).toLocaleString()}</p>
                  </div>
                  <div className="shrink-0">
                    <Badge tone={level.tone}>{level.emoji} {level.label}</Badge>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
