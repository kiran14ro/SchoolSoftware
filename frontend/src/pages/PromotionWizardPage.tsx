import { getLocalDateString } from '../utils/nepaliDate';
import { useEffect, useState, useMemo, Fragment, useRef } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { academicYears as academicYearsApi, studentSubApi } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import type { AcademicYear } from '../types';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  SearchInput, Th, Tr, EmptyState, Badge, GroupLabel,
} from '../components/CuteUI';

interface StudentPreview {
  id: number; admission_no: string; full_name: string;
  current_class_id: number; current_class_name: string;
  section_id: number; section_name: string; roll_no: string;
  suggested_class_id: number | null; suggested_class_name: string;
  suggested_result: string;
  already_promoted?: boolean;
}

interface PromotionEdit {
  student_id: number;
  result: string;
  to_class_id: number | null;
  to_section_id: number | null;
  remarks: string;
}

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const RESULT_OPTIONS = [
  { value: 'promoted', label: 'Promoted', emoji: '✅', gradient: 'from-emerald-50 to-green-50', border: 'border-emerald-200', text: 'text-emerald-700', dot: 'bg-emerald-500' },
  { value: 'repeated', label: 'Repeated', emoji: '🔄', gradient: 'from-amber-50 to-sky-50', border: 'border-amber-200', text: 'text-amber-700', dot: 'bg-amber-500' },
  { value: 'graduated', label: 'Graduated', emoji: '🎓', gradient: 'from-sky-50 to-[#075985]', border: 'border-sky-200', text: 'text-[#075985]', dot: 'bg-sky-500' },
  { value: 'transferred', label: 'Transferred', emoji: '🏫', gradient: 'from-purple-50 to-violet-50', border: 'border-purple-200', text: 'text-purple-700', dot: 'bg-purple-500' },
  { value: 'dropped', label: 'Dropped Out', emoji: '❌', gradient: 'from-red-50 to-rose-50', border: 'border-red-200', text: 'text-red-700', dot: 'bg-red-500' },
];

const RESULT_TINTS: Record<string, string> = {
  promoted: 'bg-emerald-400',
  repeated: 'bg-amber-400',
  graduated: 'bg-sky-400',
  transferred: 'bg-violet-400',
  dropped: 'bg-rose-400',
};

const CLASS_ORDER = ['PG','Nursery','LKG','UKG','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten'];
function classSort(a: string, b: string) {
  const ia = CLASS_ORDER.indexOf(a), ib = CLASS_ORDER.indexOf(b);
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  return a.localeCompare(b);
}

const STEPS = [
    { num: 1, label: 'Select Class', icon: '📅' },
    { num: 2, label: 'Review Students', icon: '👥' },
    { num: 3, label: 'Confirm', icon: '✅' },
    { num: 4, label: 'Result', icon: '🎉' },
  ];

export default function PromotionWizardPage() {
  const { user } = useAuth();
  const { currentYear } = useActiveAcademicYear();
  const [step, setStep] = useState(1);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [fromYear, setFromYear] = useState<number>(0);
  const [toYear, setToYear] = useState<number>(0);
  const [students, setStudents] = useState<StudentPreview[]>([]);
  const [classrooms, setClassrooms] = useState<{ id: number; name: string }[]>([]);
  const [sections, setSections] = useState<{ id: number; name: string }[]>([]);
  const [edits, setEdits] = useState<Record<number, PromotionEdit>>({});
  const [loading, setLoading] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterClass, setFilterClass] = useState<string>('');
  const [classSearch, setClassSearch] = useState('');
  const [classOpen, setClassOpen] = useState(false);
  const [filterSection, setFilterSection] = useState('');
  const [sectionSearch, setSectionSearch] = useState('');
  const [sectionOpen, setSectionOpen] = useState(false);
  const loadedRef = useRef<string | null>(null);
  const classDropdownRef = useRef<HTMLDivElement>(null);
  const sectionDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    academicYearsApi.list().then(r => {
      setYears(r.data.results || []);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (currentYear) {
      setFromYear(currentYear.id);
    }
  }, [currentYear?.id]);

  // Auto-select next year (1 year ahead) when fromYear changes
  useEffect(() => {
    if (!fromYear || years.length === 0) return;
    const current = years.find(y => y.id === fromYear);
    if (!current) return;

    // Sort years by start_date to ensure correct order
    const sorted = [...years].sort((a, b) => {
      const da = a.start_date || '';
      const db = b.start_date || '';
      return da.localeCompare(db);
    });

    // Method 1: Find next year in sorted list
    const currentIdx = sorted.findIndex(y => y.id === fromYear);
    if (currentIdx >= 0 && currentIdx < sorted.length - 1) {
      setToYear(sorted[currentIdx + 1].id);
      return;
    }

    // Method 2: Calculate 1 year ahead from start_date and find matching year
    if (current.start_date) {
      const currentDate = new Date(current.start_date);
      const nextYearDate = new Date(currentDate);
      nextYearDate.setFullYear(nextYearDate.getFullYear() + 1);
      const nextYearStr = getLocalDateString(nextYearDate); // YYYY-MM-DD

      const nextYear = years.find(y => {
        if (!y.start_date || y.id === fromYear) return false;
        // Match by year part
        return y.start_date.startsWith(nextYearStr.substring(0, 4));
      });
      if (nextYear) {
        setToYear(nextYear.id);
        return;
      }
    }

    // Method 3: Match by name pattern (YYYY/YYYY)
    const match = current.name.match(/(\d{4})\/(\d{4})/);
    if (match) {
      const nextStart = parseInt(match[1]) + 1;
      const nextEnd = parseInt(match[2]) + 1;
      const nextYear = years.find(y => y.name.includes(nextStart + '/' + nextEnd));
      if (nextYear) {
        setToYear(nextYear.id);
        return;
      }
    }

    // Method 4: Match by start_date_bs (1 year ahead)
    if (current.start_date_bs) {
      const bsMatch = current.start_date_bs.match(/^(\d{4})/);
      if (bsMatch) {
        const nextBsYear = parseInt(bsMatch[1]) + 1;
        const nextYear = years.find(y => y.start_date_bs && y.start_date_bs.startsWith(String(nextBsYear)));
        if (nextYear) {
          setToYear(nextYear.id);
          return;
        }
      }
    }
  }, [fromYear, years]);

  // Reload when either session changes so "already promoted" flags stay accurate.
  useEffect(() => {
    const key = fromYear && toYear ? `${fromYear}:${toYear}` : '';
    if (key && loadedRef.current !== key) {
      loadedRef.current = key;
      setFilterClass('');
      setFilterSection('');
      setSearchQuery('');
      loadPreview(fromYear, toYear);
    }
  }, [fromYear, toYear]);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (classDropdownRef.current && !classDropdownRef.current.contains(e.target as Node)) {
        setClassOpen(false);
      }
      if (sectionDropdownRef.current && !sectionDropdownRef.current.contains(e.target as Node)) {
        setSectionOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const errorMessage = (err: any, fallback: string) =>
    err?.response?.data?.detail || err?.response?.data?.error || err?.message || fallback;

  const loadPreview = async (sourceYear: number, targetYear: number) => {
    if (!sourceYear || !targetYear) return;
    setLoading(true);
    try {
      const res = await studentSubApi.promotions.wizardPreview({
        from_academic_year: sourceYear,
        to_academic_year: targetYear,
      });
      const data = res.data;
      setStudents(data.students);
      setClassrooms(data.classrooms);
      setSections(data.sections || []);
      const initialEdits: Record<number, PromotionEdit> = {};
      data.students.forEach((s: StudentPreview) => {
        initialEdits[s.id] = {
          student_id: s.id,
          result: s.suggested_result,
          to_class_id: s.suggested_class_id,
          to_section_id: null, // null = keep the student's current section
          remarks: '',
        };
      });
      setEdits(initialEdits);
    } catch (err: any) { toast.error(errorMessage(err, 'Failed to load students'));
    }
    setLoading(false);
  };

  const filteredStudents = useMemo(() => {
    let result = students;
    if (filterClass) {
      result = result.filter(s => s.current_class_name === filterClass);
    }
    if (filterSection) {
      result = result.filter(s => s.section_name === filterSection);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(s =>
        s.full_name?.toLowerCase().includes(q) ||
        s.admission_no?.toLowerCase().includes(q)
      );
    }
    return result;
  }, [students, searchQuery, filterClass, filterSection]);

  const stats = useMemo(() => {
    // Counts and execution must agree: only students visible under the current
    // filters are included. With no filters this is every student in the session.
    const vals = filteredStudents.map(s => edits[s.id]).filter(Boolean);
    return {
      total: vals.length,
      promoted: vals.filter(e => e.result === 'promoted').length,
      repeated: vals.filter(e => e.result === 'repeated').length,
      graduated: vals.filter(e => e.result === 'graduated').length,
      transferred: vals.filter(e => e.result === 'transferred').length,
      dropped: vals.filter(e => e.result === 'dropped').length,
    };
  }, [filteredStudents, edits]);

  // Changing the outcome also resets the destination. "Repeated" must never
  // keep the suggested next-class value from the preview.
  const resultDefaults = (student: StudentPreview, result: string) => {
    if (result === 'repeated') {
      return { to_class_id: student.current_class_id, to_section_id: null };
    }
    if (result === 'promoted') {
      return { to_class_id: student.suggested_class_id, to_section_id: null };
    }
    return { to_class_id: null, to_section_id: null };
  };

  const updateEdit = (studentId: number, field: keyof PromotionEdit, value: any) => {
    setEdits(prev => {
      const current = prev[studentId];
      if (!current) return prev;
      const next = { ...current, [field]: value };
      if (field === 'result') {
        const student = students.find(s => s.id === studentId);
        if (student) Object.assign(next, resultDefaults(student, String(value)));
      }
      return { ...prev, [studentId]: next };
    });
  };

  const applyBulkAction = (field: keyof PromotionEdit, value: any) => {
    // Apply only to the students visible under the current class/section/search filters
    setEdits(prev => {
      const next = { ...prev };
      filteredStudents.forEach(s => {
        if (!next[s.id]) return;
        const updated = { ...next[s.id], [field]: value };
        if (field === 'result') Object.assign(updated, resultDefaults(s, String(value)));
        next[s.id] = updated;
      });
      return next;
    });
  };

  const uniqueFilterClasses = useMemo(() => {
    return [...new Set(students.map(s => s.current_class_name).filter(Boolean))].sort(classSort);
  }, [students]);

  const uniqueFilterSections = useMemo(() => {
    let pool = students;
    if (filterClass) pool = pool.filter(s => s.current_class_name === filterClass);
    return [...new Set(pool.map(s => s.section_name).filter(Boolean))].sort();
  }, [students, filterClass]);

  const groupedByClass = useMemo(() => {
    const groups = new Map<string, { student: StudentPreview; edit: PromotionEdit }[]>();
    for (const s of filteredStudents) {
      const edit = edits[s.id];
      if (!edit) continue;
      const cls = s.current_class_name || 'Unknown';
      if (!groups.has(cls)) groups.set(cls, []);
      groups.get(cls)!.push({ student: s, edit });
    }
    const sortedKeys = [...groups.keys()].sort(classSort);
    return sortedKeys.map(k => ({ className: k, items: groups.get(k)! }));
  }, [filteredStudents, edits]);

  const executePromotion = async () => {
    if (!fromYear || !toYear) { toast.error('Select both academic years'); return; }
    const selectedStudents = filteredStudents.filter(s => !s.already_promoted);
    const selected = selectedStudents.map(s => edits[s.id]).filter(Boolean) as PromotionEdit[];
    if (selected.length === 0) {
      toast.error(filteredStudents.length ? 'All visible students are already promoted to this session.' : 'No students selected. Clear the filters first.');
      return;
    }
    setExecuting(true);
    try {
      const promotions = selected.map(e => ({
        student_id: e.student_id,
        result: e.result,
        to_class_id: e.to_class_id || undefined,
        to_section_id: e.to_section_id || undefined,
        remarks: e.remarks,
      }));
      const res = await studentSubApi.promotions.startNewYear({
        from_academic_year_id: fromYear,
        to_academic_year_id: toYear,
        promotions,
      });
      setResult(res.data);
      setStep(4);
      const skipped = (res.data.errors?.length || 0) + (res.data.skipped_already_promoted || 0)
        + (res.data.skipped_not_in_source || 0) + (res.data.skipped_invalid || 0);
      if (skipped > 0) toast.success(`Completed with ${skipped} skipped item${skipped === 1 ? '' : 's'}. See the result below.`);
      else toast.success(res.data.message || 'Promotion completed!');
    } catch (err: any) { toast.error(errorMessage(err, 'Promotion failed'));
    }
    setExecuting(false);
  };

  const fromYearName = years.find(y => y.id === fromYear)?.name || '';
  const toYearName = years.find(y => y.id === toYear)?.name || '';
  const sourceYear = years.find(y => y.id === fromYear);
  const targetYears = useMemo(() => {
    return years
      .filter(y => y.id !== fromYear)
      .filter(y => !sourceYear?.start_date || !y.start_date || y.start_date > sourceYear.start_date)
      .sort((a, b) => (a.start_date || '').localeCompare(b.start_date || ''));
  }, [years, fromYear, sourceYear?.start_date]);

  return (
    <div className="animate-fadeIn space-y-3.5 max-w-6xl mx-auto">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="🎓" title="Promotion Wizard"
        subtitle="Promote students to next class for new academic year"
        decor={['🎓', '✨', '💫']}
        badge={{ emoji: '📌', value: fromYearName && toYearName ? `${fromYearName} → ${toYearName}` : (toYearName || '—'), label: 'Promotion' }} />

      {fromYearName && toYearName && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <Badge tone="sky">📅 {fromYearName}</Badge>
          <span className="text-slate-300 text-xs">→</span>
          <Badge tone="emerald">🎯 {toYearName}</Badge>
          {user?.full_name && <Badge tone="violet">👤 {user.full_name} · {user?.role || 'Admin'}</Badge>}
        </div>
      )}

      {/* ==================== STEP INDICATOR ==================== */}
      <Panel className="p-3.5">
        <div className="flex items-center justify-between">
          {STEPS.map((s, i) => (
            <Fragment key={s.num}>
              <div className="flex flex-col items-center gap-1.5">
                <div className={`relative w-11 h-11 rounded-2xl flex items-center justify-center text-lg transition-all duration-300 ring-4 ${
                  step > s.num ? 'bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-md shadow-emerald-200 ring-emerald-50' :
                  step === s.num ? `bg-gradient-to-br ${theme.btn} text-white shadow-lg ${theme.btnShadow} ring-sky-100 scale-110` :
                  'bg-slate-100 text-slate-400 ring-slate-50'
                }`}>
                  {step > s.num ? '✓' : s.icon}
                  {step === s.num && <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 bg-gradient-to-br from-sky-400 to-rose-400 rounded-full ring-2 ring-white animate-pulse flex items-center justify-center"><span className="text-[7px] text-white">●</span></span>}
                </div>
                <Badge tone={step === s.num ? 'sky' : step > s.num ? 'emerald' : 'slate'}>
                  {step > s.num ? '✓ ' : ''}{s.label}
                </Badge>
              </div>
              {i < STEPS.length - 1 && (
                <div className={`flex-1 h-1 mx-2 rounded-full transition-all duration-500 ${
                  step > s.num ? `bg-gradient-to-r ${theme.bar}` : 'bg-slate-200'
                }`} />
              )}
            </Fragment>
          ))}
        </div>
      </Panel>

      {/* Steps 1–2: Select class & review students (hidden on Confirm/Result) */}
      {(step === 1 || step === 2) && (
      <div className="space-y-3.5">
        {/* Toolbar: Session + Class/Section filters */}
        <Panel className="p-3.5 relative z-50" clip={false}>
          <div className="flex items-center gap-3 flex-wrap">
            <div>
              <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider mb-1.5 block">📅 Session (From)</label>
              <select
                value={fromYear || ''}
                onChange={e => setFromYear(Number(e.target.value))}
                className={inp}
              >
                {years.length === 0 && <option value="">Loading...</option>}
                {years.map(y => (
                  <option key={y.id} value={y.id}>{y.name}{y.is_current ? ' (Active)' : ''}</option>
                ))}
              </select>
            </div>
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-500 flex items-center justify-center self-end shadow-md shadow-sky-200 text-white text-sm shrink-0">→</div>
            <div className="flex items-center gap-2 bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-2xl px-3.5 py-2 self-end shadow-sm">
              <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shadow-md shadow-emerald-200 text-base shrink-0">
                <span className="text-sm">➡️</span>
              </div>
              <div>
                <label className="text-[9px] font-extrabold text-emerald-500 uppercase tracking-wider mb-1 block">Promoting To</label>
                <select value={toYear || ''} onChange={e => setToYear(Number(e.target.value))}
                  className={`${inp} !py-1.5 !text-[11px] min-w-[8rem] border-emerald-200`}>
                  {targetYears.length === 0 && <option value="">No later session</option>}
                  {targetYears.map(y => (
                    <option key={y.id} value={y.id}>{y.name}</option>
                  ))}
                  {toYear && !targetYears.some(y => y.id === toYear) && years.find(y => y.id === toYear) && (
                    <option value={toYear}>{years.find(y => y.id === toYear)!.name}</option>
                  )}
                </select>
                {(() => {
                  const ty = years.find(y => y.id === toYear);
                  if (!ty) return null;
                  const dates = ty.start_date_bs ? `${ty.start_date_bs} — ${ty.end_date_bs}` :
                    (ty.start_date ? `${ty.start_date} — ${ty.end_date}` : '');
                  return dates ? <p className="text-[9px] text-emerald-400 mt-1">{dates}</p> : null;
                })()}
              </div>
            </div>
            <div className="w-48 relative" ref={classDropdownRef}>
              <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider mb-1.5 block">🏫 Filter Class</label>
              <div onClick={() => setClassOpen(!classOpen)}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-xs bg-white focus:bg-white focus:border-sky-300 cursor-pointer flex items-center justify-between transition-all">
                <span className={filterClass === '' ? 'text-slate-300' : 'text-slate-700 font-semibold' }>
                  {filterClass || 'All Classes'}
                </span>
                <span className="text-slate-400 text-[10px]">{classOpen ? '▲' : '▼' }</span>
              </div>
              {classOpen && (
                <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-slate-100 rounded-2xl shadow-xl overflow-hidden">
                  <div className="p-2 border-b border-slate-100">
                    <input type="text" placeholder="Search..." value={classSearch} onChange={e => setClassSearch(e.target.value)}
                      onClick={e => e.stopPropagation()}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-[11px] focus:outline-none focus:ring-1 focus:ring-sky-300" autoFocus />
                  </div>
                  <div className="max-h-48 overflow-y-auto">
                    <div onClick={() => { setFilterClass(''); setFilterSection(''); setClassOpen(false); setClassSearch(''); }}
                      className={`px-4 py-2.5 text-[11px] cursor-pointer hover:bg-sky-50 transition-colors ${filterClass === '' ? 'bg-sky-50 text-sky-700 font-bold' : 'text-slate-600' }`}>
                      All Classes
                    </div>
                    {uniqueFilterClasses
                      .filter(name => !classSearch || name.toLowerCase().includes(classSearch.toLowerCase()))
                      .map(name => (
                        <div key={name} onClick={() => { setFilterClass(name); setFilterSection(''); setClassOpen(false); setClassSearch(''); }}
                          className={`px-4 py-2.5 text-[11px] cursor-pointer hover:bg-sky-50 transition-colors ${filterClass === name ? 'bg-sky-50 text-sky-700 font-bold' : 'text-slate-600' }`}>
                          {name}
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
            <div className="w-48 relative" ref={sectionDropdownRef}>
              <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider mb-1.5 block">✂️ Filter Section</label>
              <div onClick={() => setSectionOpen(!sectionOpen)}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-xs bg-white focus:bg-white focus:border-sky-300 cursor-pointer flex items-center justify-between transition-all">
                <span className={filterSection === '' ? 'text-slate-300' : 'text-slate-700 font-semibold' }>
                  {filterSection === '' ? 'All Sections' : filterSection}
                </span>
                <span className="text-slate-400 text-[10px]">{sectionOpen ? '▲' : '▼' }</span>
              </div>
              {sectionOpen && (
                <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-slate-100 rounded-2xl shadow-xl overflow-hidden">
                  <div className="p-2 border-b border-slate-100">
                    <input type="text" placeholder="Search..." value={sectionSearch} onChange={e => setSectionSearch(e.target.value)}
                      onClick={e => e.stopPropagation()}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-[11px] focus:outline-none focus:ring-1 focus:ring-sky-300" autoFocus />
                  </div>
                  <div className="max-h-48 overflow-y-auto">
                    <div onClick={() => { setFilterSection(''); setSectionOpen(false); setSectionSearch(''); }}
                      className={`px-4 py-2.5 text-[11px] cursor-pointer hover:bg-sky-50 transition-colors ${filterSection === '' ? 'bg-sky-50 text-sky-700 font-bold' : 'text-slate-600' }`}>
                      All Sections
                    </div>
                    {uniqueFilterSections
                      .filter(s => !sectionSearch || s.toLowerCase().includes(sectionSearch.toLowerCase()))
                      .map(s => (
                        <div key={s} onClick={() => { setFilterSection(s); setSectionOpen(false); setSectionSearch(''); }}
                          className={`px-4 py-2.5 text-[11px] cursor-pointer hover:bg-sky-50 transition-colors ${filterSection === s ? 'bg-sky-50 text-sky-700 font-bold' : 'text-slate-600' }`}>
                          {s}
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
            {loading && (
              <div className="flex items-center gap-2 text-sky-600 mt-4">
                <span className="animate-spin w-4 h-4 border-2 border-sky-600 border-t-transparent rounded-full"></span>
                <span className="text-xs font-semibold">Loading...</span>
              </div>
            )}
          </div>
        </Panel>

        {/* Stats */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
          <StatCard dense theme={theme} emoji="🧮" label="Total" value={stats.total} tint="bg-sky-400" />
          {RESULT_OPTIONS.map(opt => (
            <StatCard key={opt.value} dense theme={theme} emoji={opt.emoji} label={opt.label}
              value={stats[opt.value as keyof typeof stats]} tint={RESULT_TINTS[opt.value] || 'bg-sky-400'} />
          ))}
        </div>

        {/* Bulk Actions */}
        <Panel className="p-3.5">
          <GroupLabel emoji="⚡">Bulk Actions</GroupLabel>
          <p className="text-[10px] text-slate-400 mt-1">
            Applies only to the {stats.total} student{stats.total === 1 ? '' : 's'} currently visible. Leave the filters empty to update the whole session at once.
          </p>
          <div className="flex items-center gap-2 flex-wrap mt-2.5">
            <button onClick={() => applyBulkAction('result', 'promoted')}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-bold rounded-full border border-sky-200 text-sky-700 bg-gradient-to-r from-sky-50 to-indigo-50 transition-all hover:scale-105 active:scale-95 shadow-sm">
              🚀 Promote All to Next Class
            </button>
            {RESULT_OPTIONS.filter(opt => opt.value !== 'promoted').map(opt => (
              <button key={opt.value} onClick={() => applyBulkAction('result', opt.value)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-bold rounded-full border transition-all hover:scale-105 active:scale-95 shadow-sm ${opt.border} ${opt.text} bg-gradient-to-r ${opt.gradient}`}>
                <span>{opt.emoji}</span> {opt.label}
              </button>
            ))}
          </div>
        </Panel>

        {/* Search */}
        <Panel className="p-3.5">
          <div className="relative">
            <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search student name or admission no…" />
          </div>
        </Panel>

        {/* Student Table */}
        <Panel>
          {groupedByClass.length === 0 ? (
            <EmptyState theme={theme} emoji="👥" title="No students found"
              hint="Try a different session, class or section filter." />
          ) : (
            <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
              <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Promotion Wizard</caption>
                <thead className="sticky top-0 z-10">
                  <tr className="border-b border-slate-100 bg-slate-50/95">
                    <Th className="w-10">#</Th>
                    <Th>Student</Th>
                    <Th>Current Class</Th>
                    <Th>Result</Th>
                    <Th>To Class</Th>
                    <Th>To Section</Th>
                    <Th>Remarks</Th>
                  </tr>
                </thead>
                <tbody>
                  {groupedByClass.map(({ className, items }) => (
                    <Fragment key={className}>
                      {/* Class Header */}
                      <tr className="bg-gradient-to-r from-sky-50/80 to-indigo-50/40 border-b border-sky-100/50">
                        <td colSpan={2} className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center text-white text-[10px] shadow-sm">📚</span>
                            <span className="font-bold text-sky-700 text-[11px]">{className}</span>
                            <Badge tone="sky">{items.length}</Badge>
                          </div>
                        </td>
                        <td colSpan={5}></td>
                      </tr>
                      {/* Student Rows */}
                      {items.map(({ student: s, edit }, idx) => {
                        const resultOpt = RESULT_OPTIONS.find(o => o.value === edit.result);
                        return (
                          <Tr key={s.id} theme={theme}>
                            <td className="px-3 py-2.5 text-[10px] text-slate-400 font-medium">{idx + 1}</td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2">
                                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center text-white text-[10px] font-bold shadow-md shrink-0">
                                  {s.full_name?.charAt(0) || 'S' }
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <p className="font-semibold text-slate-800 text-[11px] truncate">{s.full_name}</p>
                                    {s.already_promoted && <Badge tone="amber">Already promoted</Badge>}
                                  </div>
                                  <p className="text-[9px] text-slate-400 font-mono">{s.admission_no}{s.section_name ? ` · ${s.section_name}` : ''}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-1">
                                <Badge tone="sky">{s.current_class_name}</Badge>
                                {s.section_name && <Badge tone="violet">{s.section_name}</Badge>}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <select value={edit.result} disabled={s.already_promoted} onChange={e => updateEdit(s.id, 'result', e.target.value)}
                                className={`px-2.5 py-1.5 border-2 rounded-full text-[10px] font-bold focus:outline-none focus:ring-2 focus:ring-sky-500/20 transition-all cursor-pointer ${resultOpt?.border || 'border-slate-200' } ${resultOpt?.text || ''} bg-gradient-to-r ${resultOpt?.gradient || 'from-white to-white' }`}>
                                {RESULT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.emoji} {o.label}</option>)}
                              </select>
                            </td>
                            <td className="px-3 py-2.5">
                              {(edit.result === 'promoted' || edit.result === 'repeated') && (
                                <select value={edit.to_class_id || ''} disabled={s.already_promoted} onChange={e => updateEdit(s.id, 'to_class_id', Number(e.target.value) || null)}
                                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-full text-[10px] focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-300 transition-all bg-white">
                                  {[...classrooms].sort((a, b) => classSort(a.name, b.name)).map(c => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                  ))}
                                </select>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              {(edit.result === 'promoted' || edit.result === 'repeated') && (
                                <select value={edit.to_section_id || ''} disabled={s.already_promoted} onChange={e => updateEdit(s.id, 'to_section_id', Number(e.target.value) || null)}
                                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-full text-[10px] focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-300 transition-all bg-white">
                                  <option value="">Keep {s.section_name || 'current'}</option>
                                  {sections.map(sec => (
                                    <option key={sec.id} value={sec.id}>{sec.name}</option>
                                  ))}
                                </select>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <input type="text" value={edit.remarks} onChange={e => updateEdit(s.id, 'remarks', e.target.value)}
                                placeholder="Optional"
                                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-full text-[10px] focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-300 transition-all bg-white" />
                            </td>
                          </Tr>
                        );
                      })}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        {/* Actions */}
        <div className="flex gap-2.5">
          <button onClick={() => setStep(1)}
            className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold rounded-2xl transition-all hover:scale-105 active:scale-95">
            ← Back
          </button>
          <button onClick={() => setStep(3)}
            className={`px-5 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white text-xs font-bold rounded-2xl transition-all shadow-lg shadow-sky-200 hover:shadow-xl hover:scale-105 active:scale-95`}>
            Review &amp; Confirm →
          </button>
        </div>
      </div>
      )}

      {/* Step 3: Confirm */}
      {step === 3 && (
        <div className="space-y-3.5">
          <Panel className="p-4 space-y-4">
            <SectionTitle emoji="✅" title="Confirm Promotion" sub="One last look before we go 💙" />

            <div className="relative bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-2xl p-3.5 overflow-hidden">
              <div className="absolute -top-3 -right-2 text-5xl opacity-10 select-none">⚠️</div>
              <div className="flex items-start gap-3 relative">
                <span className="text-xl mt-0.5">⚠️</span>
                <div>
                  <p className="text-xs font-bold text-amber-800">This action will permanently update student records!</p>
                  <p className="text-[10px] text-amber-600 mt-1">
                    Only the {stats.total} student{stats.total === 1 ? '' : 's'} currently visible under the filters will be processed. Leave the filters empty to update the whole session. Students already promoted to this target year are skipped automatically. Scholarships, transport and hostel allocations are carried over safely.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {RESULT_OPTIONS.map(opt => (
                <StatCard key={opt.value} dense theme={theme} emoji={opt.emoji} label={opt.label}
                  value={stats[opt.value as keyof typeof stats]} tint={RESULT_TINTS[opt.value] || 'bg-sky-400'} />
              ))}
            </div>

            <div className="bg-gradient-to-br from-slate-50 to-sky-50/60 rounded-2xl p-3.5 border border-slate-100">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div>
                  <p className="text-[9px] text-slate-400 font-bold uppercase">From Year</p>
                  <p className="text-xs font-bold text-slate-700">{fromYearName}</p>
                  {years.find(y => y.id === fromYear)?.start_date_bs ? (
                    <p className="text-[9px] text-slate-400">{years.find(y => y.id === fromYear)?.start_date_bs} — {years.find(y => y.id === fromYear)?.end_date_bs}</p>
                  ) : years.find(y => y.id === fromYear)?.start_date ? (
                    <p className="text-[9px] text-slate-400">{years.find(y => y.id === fromYear)?.start_date} — {years.find(y => y.id === fromYear)?.end_date}</p>
                  ) : null}
                </div>
                <div>
                  <p className="text-[9px] text-slate-400 font-bold uppercase">To Year</p>
                  <p className="text-xs font-bold text-slate-700">{toYearName}</p>
                  {years.find(y => y.id === toYear)?.start_date_bs ? (
                    <p className="text-[9px] text-slate-400">{years.find(y => y.id === toYear)?.start_date_bs} — {years.find(y => y.id === toYear)?.end_date_bs}</p>
                  ) : years.find(y => y.id === toYear)?.start_date ? (
                    <p className="text-[9px] text-slate-400">{years.find(y => y.id === toYear)?.start_date} — {years.find(y => y.id === toYear)?.end_date}</p>
                  ) : null}
                </div>
                <div>
                  <p className="text-[9px] text-slate-400 font-bold uppercase">Total Students</p>
                  <p className="text-xs font-bold text-slate-700">{stats.total}</p>
                </div>
                <div>
                  <p className="text-[9px] text-slate-400 font-bold uppercase">Action</p>
                  <p className="text-xs font-bold text-sky-600">Bulk Promotion</p>
                </div>
              </div>
            </div>
          </Panel>

          <div className="flex gap-2.5">
            <button onClick={() => setStep(2)}
              className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold rounded-2xl transition-all hover:scale-105 active:scale-95">
              ← Back
            </button>
            <button onClick={executePromotion} disabled={executing}
              className={`px-5 py-2.5 bg-gradient-to-r from-sky-500 via-indigo-500 to-violet-500 disabled:from-slate-300 disabled:via-slate-300 disabled:to-slate-300 text-white text-xs font-bold rounded-2xl transition-all shadow-lg shadow-sky-200 hover:shadow-xl hover:scale-105 active:scale-95 disabled:scale-100 disabled:shadow-none disabled:cursor-not-allowed`}>
              {executing ? (
                <span className="flex items-center gap-2">
                  <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full"></span>
                  Processing...
                </span>
              ) : '✅ Confirm & Execute Promotion' }
            </button>
          </div>
        </div>
      )}

      {/* Step 4: Result */}
      {step === 4 && result && (
        <div className="space-y-3.5">
          <Panel className="p-6 text-center space-y-4">
            <div className="w-20 h-20 bg-gradient-to-br from-emerald-400 to-teal-500 rounded-3xl flex items-center justify-center text-4xl mx-auto shadow-lg shadow-emerald-200 ring-8 ring-emerald-50 relative">
              <span className="absolute -top-1 -right-1 text-base animate-pulse">✨</span>
              🎉
            </div>
            <div>
              <h2 className="font-heading font-bold text-slate-800 text-xl">Promotion Completed!</h2>
              <p className="text-xs text-slate-500 mt-1">{result.message}</p>
              {result.active_year && (
                <Badge tone="emerald">Active session: {result.active_year}</Badge>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 max-w-lg mx-auto">
              <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200 p-3.5 text-center">
                <span className="text-2xl">🎉</span>
                <p className="text-2xl font-bold text-emerald-600">{result.promotions_created}</p>
                <p className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider mt-0.5">Records Created</p>
              </div>
              <div className="rounded-2xl bg-gradient-to-br from-sky-50 to-indigo-50 border border-sky-200 p-3.5 text-center">
                <span className="text-2xl">👨‍🎓</span>
                <p className="text-2xl font-bold text-sky-600">{result.students_updated}</p>
                <p className="text-[10px] font-bold text-sky-700 uppercase tracking-wider mt-0.5">Students Updated</p>
              </div>
              {(result.skipped_already_promoted > 0 || result.skipped_not_in_source > 0 || result.skipped_invalid > 0) && (
                <div className="rounded-2xl bg-gradient-to-br from-slate-50 to-amber-50 border border-amber-200 p-3.5 text-center">
                  <span className="text-2xl">⏭️</span>
                  <p className="text-2xl font-bold text-amber-600">
                    {(result.skipped_already_promoted || 0) + (result.skipped_not_in_source || 0) + (result.skipped_invalid || 0)}
                  </p>
                  <p className="text-[10px] font-bold text-amber-700 uppercase tracking-wider mt-0.5">Safely Skipped</p>
                </div>
              )}
              {result.carry_forward_dues_created > 0 && (
                <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200 p-3.5 text-center">
                  <span className="text-2xl">⚠️</span>
                  <p className="text-2xl font-bold text-amber-600">{result.carry_forward_dues_created}</p>
                  <p className="text-[10px] font-bold text-amber-700 uppercase tracking-wider mt-0.5">Dues Carried Forward</p>
                </div>
              )}
              {result.invoices_generated > 0 && (
                <div className="rounded-2xl bg-gradient-to-br from-violet-50 to-purple-50 border border-violet-200 p-3.5 text-center">
                  <span className="text-2xl">🧾</span>
                  <p className="text-2xl font-bold text-violet-600">{result.invoices_generated}</p>
                  <p className="text-[10px] font-bold text-violet-700 uppercase tracking-wider mt-0.5">New Invoices</p>
                </div>
              )}
              {(result.scholarships_copied > 0 || result.transport_copied > 0 || result.hostel_copied > 0) && (
                <div className="col-span-2 rounded-2xl bg-gradient-to-br from-cyan-50 to-sky-50 border border-cyan-200 p-3.5 text-center">
                  <div className="flex justify-center gap-6">
                    {result.scholarships_copied > 0 && (
                      <div>
                        <p className="text-xl font-bold text-cyan-600">{result.scholarships_copied}</p>
                        <p className="text-[9px] font-bold text-cyan-700 uppercase">Scholarships</p>
                      </div>
                    )}
                    {result.transport_copied > 0 && (
                      <div>
                        <p className="text-xl font-bold text-cyan-600">{result.transport_copied}</p>
                        <p className="text-[9px] font-bold text-cyan-700 uppercase">Transport</p>
                      </div>
                    )}
                    {result.hostel_copied > 0 && (
                      <div>
                        <p className="text-xl font-bold text-cyan-600">{result.hostel_copied}</p>
                        <p className="text-[9px] font-bold text-cyan-700 uppercase">Hostel</p>
                      </div>
                    )}
                  </div>
                  <p className="text-[9px] font-bold text-cyan-500 uppercase tracking-wider mt-1">Data Carried Over</p>
                </div>
              )}
            </div>

            {result.errors?.length > 0 && (
              <div className="bg-gradient-to-r from-rose-50 to-red-50 border border-rose-200 rounded-2xl p-3.5 text-left max-w-md mx-auto">
                <div className="flex items-center gap-2 mb-2">
                  <span className="w-6 h-6 bg-rose-100 rounded-full flex items-center justify-center text-[10px]">⚠️</span>
                  <p className="text-[10px] font-bold text-rose-700 uppercase">Errors ({result.errors.length})</p>
                </div>
                {result.errors.map((err: string, i: number) => (
                  <p key={i} className="text-[10px] text-rose-600 flex items-start gap-1.5">
                    <span className="text-rose-400 mt-0.5">•</span> {err}
                  </p>
                ))}
              </div>
            )}

            <button onClick={() => {
              setStep(1);
              setResult(null);
              setEdits({});
              setStudents([]);
              setSearchQuery('');
              setFilterClass('');
              setFilterSection('');
              loadedRef.current = null;
              loadPreview(fromYear, toYear);
            }}
              className="px-5 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white text-xs font-bold rounded-2xl transition-all shadow-lg shadow-sky-200 hover:shadow-xl hover:scale-105 active:scale-95">
              Start New Promotion
            </button>
          </Panel>
        </div>
      )}
    </div>
  );
}
