import { useEffect, useMemo, useRef, useState } from 'react';
import { casApi, examApi, classrooms, sections, students } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import type {
  CASTerm, CASRubricLevel, LearningIndicator, AssessmentFramework, CASBatch,
  CASMatrixResponse, CASDashboardResponse, CASProgressResponse, CASClassReportResponse,
  RemedialAssessment, ClassRoom, Section as SectionType, Subject, Student,
} from '../types';
import toast from 'react-hot-toast';
import SearchableSelect from '../components/SearchableSelect';
import NepaliDateField from '../components/NepaliDateField';
import { getTodayBs, bsToAd, formatBsDisplay } from '../utils/nepaliDate';
import {
  Search, Settings2, ClipboardEdit, TrendingUp, HeartPulse, FileText, LayoutDashboard,
  CalendarDays, CalendarRange, Hash, ListOrdered, CheckCircle2, Pencil, Trash2, Star, Plus,
  Ruler, BookOpen, LayoutTemplate, Link2, Users, Save, Send, CheckCheck, Lock, Unlock, Zap,
  RotateCw, GraduationCap, AlertTriangle, Sparkles, Printer, FileDown, Award, Clock, Tag,
  Wand2, BadgeCheck, School, XCircle,
} from 'lucide-react';
import {
  THEMES, PageHeader, StatCard, TabCards, NoticeBar, SearchInput, Chips, Panel,
  SectionTitle, Th, Tr, EmptyState, LoadingState, AddButton, RowActions, Field,
  GroupLabel, ToggleRow, StatusPill, Badge, themeInputCls,
  ACTION_EDIT, ACTION_DELETE,
} from '../components/CuteUI';
import type { ComponentType } from 'react';

type Tab = 'dashboard' | 'setup' | 'entry' | 'progress' | 'remedial' | 'reports';

interface WorkflowStep {
  key: Tab;
  label: string;
  labelNp: string;
  icon: ComponentType<{ className?: string }>;
  emoji: string;
  roles: string[];
  requires?: (lookups: ReturnType<typeof useLookups>) => boolean;
}

const WORKFLOW_STEPS: WorkflowStep[] = [
  { key: 'setup', label: 'Setup', labelNp: 'सेटअप', icon: Settings2, emoji: '⚙️', roles: ['ADMIN', 'ACCOUNTANT'] },
  { key: 'entry', label: 'CAS Entry', labelNp: 'मूल्याङ्कन', icon: ClipboardEdit, emoji: '🧑‍🏫', roles: ['ADMIN', 'ACCOUNTANT', 'TEACHER'] },
  { key: 'progress', label: 'Progress', labelNp: 'प्रगति', icon: TrendingUp, emoji: '📈', roles: ['ADMIN', 'ACCOUNTANT', 'TEACHER', 'STUDENT', 'PARENT'] },
  { key: 'remedial', label: 'Remedial', labelNp: 'उपचार', icon: HeartPulse, emoji: '💗', roles: ['ADMIN', 'ACCOUNTANT', 'TEACHER'] },
  { key: 'reports', label: 'Reports', labelNp: 'प्रतिवेदन', icon: FileText, emoji: '🖨️', roles: ['ADMIN', 'ACCOUNTANT', 'TEACHER'] },
  { key: 'dashboard', label: 'Dashboard', labelNp: 'ड्यासबोर्ड', icon: LayoutDashboard, emoji: '📋', roles: ['ADMIN', 'ACCOUNTANT', 'TEACHER', 'STUDENT', 'PARENT'] },
];

const SCORE_LABEL: Record<number, string> = { 1: '1-Below Basic', 2: '2-Basic', 3: '3-Proficient', 4: '4-Advanced' };
const SCORE_BG: Record<number, string> = {
  1: 'bg-rose-50 border-rose-300 text-rose-700',
  2: 'bg-amber-50 border-amber-300 text-amber-700',
  3: 'bg-sky-50 border-sky-300 text-sky-700',
  4: 'bg-emerald-50 border-emerald-300 text-emerald-700',
};

const BAND_STYLE: Record<string, string> = {
  excellent: 'bg-emerald-100 text-emerald-700',
  good: 'bg-sky-100 text-sky-700',
  attention: 'bg-amber-100 text-amber-700',
  remedial: 'bg-rose-100 text-rose-700',
  pending: 'bg-slate-100 text-slate-500',
};

const INPUT = 'w-full px-3 py-2 border border-slate-200 rounded-xl text-xs text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300 transition-all';
const LABEL = 'block text-[10px] font-extrabold text-slate-400 uppercase tracking-wider mb-1';
const GHOST_BTN = 'px-3 py-2 bg-white border border-slate-200 text-slate-600 rounded-xl text-[11px] font-bold hover:bg-slate-50 transition-all flex items-center gap-1.5';
const SOFT_BTN = 'px-3 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl text-[11px] font-bold shadow-md shadow-sky-200/50 hover:shadow-lg transition-all flex items-center gap-1.5 disabled:opacity-50';

function useLookups(academicYearId: number | undefined) {
  const [classRooms, setClassRooms] = useState<ClassRoom[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [terms, setTerms] = useState<CASTerm[]>([]);
  useEffect(() => {
    classrooms.list().then(r => setClassRooms(r.data.results || [])).catch(() => {});
  }, []);
  useEffect(() => {
    if (!academicYearId) return;
    examApi.subjects.list({ academic_year: academicYearId }).then(r => setSubjects(r.data.results || [])).catch(() => {});
    casApi.terms.list({ academic_year: academicYearId } as any).then(r => setTerms(r.data.results || [])).catch(() => {});
  }, [academicYearId]);
  return { classRooms, subjects, terms, setTerms };
}

export default function CASPage() {
  const { currentYear } = useActiveAcademicYear();
  const [tab, setTab] = useState<Tab>('dashboard');
  const ayId = currentYear?.id;
  const lookups = useLookups(ayId);
  const [filters, setFilters] = useState({ class_room: 0, section: 0, subject: 0, term: 0 });
  const [sectionList, setSectionList] = useState<SectionType[]>([]);
  const [userRole] = useState(() => {
    try { const u = JSON.parse(localStorage.getItem('user') || '{}'); return u.role || u.groups?.[0]?.name || ''; } catch { return ''; }
  });

  useEffect(() => {
    if (!filters.class_room) { setSectionList([]); return; }
    sections.list({ class_rooms: filters.class_room }).then(r => setSectionList(r.data.results || [])).catch(() => {});
  }, [filters.class_room]);

  // Sensible defaults so the dashboard is not empty on first load.
  useEffect(() => {
    if (!filters.class_room && lookups.classRooms.length) {
      setFilters(p => ({ ...p, class_room: lookups.classRooms[0].id }));
    }
  }, [lookups.classRooms]);
  useEffect(() => {
    if (!filters.term && lookups.terms.length) {
      const cur = lookups.terms.find(t => t.is_current) || lookups.terms[0];
      setFilters(p => ({ ...p, term: cur.id }));
    }
  }, [lookups.terms]);

  const fSet = (k: string, v: number) => setFilters(p => ({ ...p, [k]: v }));

  const visibleSteps = useMemo(() =>
    WORKFLOW_STEPS.filter(s => s.roles.includes(userRole) || !userRole),
    [userRole]
  );

  const setupDone = lookups.terms.length > 0;
  const stepIndex = visibleSteps.findIndex(s => s.key === tab);
  const activeStep = visibleSteps.find(s => s.key === tab);

  const TAB_SUBTITLE: Record<Tab, string> = {
    dashboard: 'Overview & quick actions',
    setup: 'Configure terms, rubric, indicators',
    entry: 'Assess students (1–4 scale)',
    progress: 'Track individual progress',
    remedial: 'Support students who need help',
    reports: 'Class reports & exports',
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="📋" title="Continuous Assessment"
        subtitle={`${currentYear ? `${currentYear.name} · ` : ''}${activeStep?.labelNp || 'CAS'} — ${TAB_SUBTITLE[tab]} 💙`}
        badge={{ emoji: '🗓️', value: lookups.terms.length, label: 'CAS Terms' }} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="🏫" label="Classes" value={lookups.classRooms.length} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="📚" label="Subjects" value={lookups.subjects.length} tint="bg-indigo-400" />
        <StatCard dense theme={THEMES.sky} emoji="🗓️" label="CAS Terms" value={lookups.terms.length} tint="bg-violet-400" />
        <StatCard dense theme={THEMES.sky} emoji="👥" label="Sections Picked" value={sectionList.length} tint="bg-emerald-400" />
      </div>

      <TabCards dense theme={THEMES.sky} cols="grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"
        tabs={visibleSteps.map((s, i) => ({
          key: s.key, label: s.label, desc: s.labelNp, emoji: s.emoji,
          count: s.key === 'setup' && setupDone ? lookups.terms.length : undefined,
        }))}
        active={tab} onChange={k => setTab(k as Tab)} />

      {!setupDone && (
        <NoticeBar tone="sky" emoji="✨">
          <span className="font-bold">Get started:</span>{' '}
          <button onClick={() => setTab('setup')} className="font-extrabold text-sky-700 underline underline-offset-2 hover:text-indigo-700 transition-colors">
            configure terms, rubric & indicators →
          </button>
        </NoticeBar>
      )}

      {/* Global Filters — hidden for Entry (it has its own) */}
      {tab !== 'entry' && (
        <Panel>
          <div className="p-3 flex items-end gap-3 flex-wrap">
            <FilterSelects filters={filters} fSet={fSet} lookups={lookups} sectionList={sectionList} compact />
            {stepIndex >= 0 && (
              <span className="ml-auto text-[10px] font-extrabold text-sky-700 bg-sky-50 border border-sky-200 px-3 py-1.5 rounded-full">
                Step {stepIndex + 1} / {visibleSteps.length}
              </span>
            )}
          </div>
        </Panel>
      )}

      {/* Tab Content */}
      {tab === 'dashboard' && <DashboardTab ayId={ayId} filters={filters} lookups={lookups} />}
      {tab === 'setup' && <SetupTab ayId={ayId} lookups={lookups} />}
      {tab === 'entry' && <EntryTab ayId={ayId} lookups={lookups} />}
      {tab === 'progress' && <ProgressTab ayId={ayId} filters={filters} />}
      {tab === 'remedial' && <RemedialTab ayId={ayId} filters={filters} lookups={lookups} />}
      {tab === 'reports' && <ReportsTab ayId={ayId} filters={filters} lookups={lookups} />}
    </div>
  );
}

function FilterSelects({ filters, fSet, lookups, sectionList, compact }: any) {
  const subjectsForClass = useMemo(() => {
    if (!filters.class_room) return lookups.subjects;
    return lookups.subjects.filter((s: Subject) => !s.class_rooms?.length || s.class_rooms.includes(filters.class_room));
  }, [lookups.subjects, filters.class_room]);
  const w = compact ? 'w-40' : 'w-48';
  const selCls = 'w-full px-3 py-2 border border-slate-200 rounded-xl text-xs text-slate-700 bg-white flex items-center justify-between text-left transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed hover:border-sky-300';
  return (
    <>
      <div className={w}>
        <label className={LABEL}>🏫 Class</label>
        <SearchableSelect className={selCls} value={filters.class_room} onChange={v => { fSet('class_room', Number(v)); fSet('section', 0); }}
          options={lookups.classRooms.map((c: ClassRoom) => ({ value: c.id, label: c.name }))} />
      </div>
      <div className="w-32">
        <label className={LABEL}>👥 Section</label>
        <SearchableSelect className={selCls} value={filters.section} onChange={v => fSet('section', Number(v))}
          options={[{ value: 0, label: 'All' }, ...sectionList.map((s: SectionType) => ({ value: s.id, label: s.name }))]} disabled={!filters.class_room} />
      </div>
      <div className={w}>
        <label className={LABEL}>📚 Subject</label>
        <SearchableSelect className={selCls} value={filters.subject} onChange={v => fSet('subject', Number(v))}
          options={[{ value: 0, label: 'All Subjects' }, ...subjectsForClass.map((s: Subject) => ({ value: s.id, label: s.name }))]} />
      </div>
      <div className="w-40">
        <label className={LABEL}>🗓️ Term</label>
        <SearchableSelect className={selCls} value={filters.term} onChange={v => fSet('term', Number(v))}
          options={[{ value: 0, label: 'All Terms' }, ...lookups.terms.map((t: CASTerm) => ({ value: t.id, label: t.name }))]} />
      </div>
    </>
  );
}

/* ---------------- Dashboard ---------------- */
function DashboardTab({ ayId, filters, lookups }: { ayId?: number; filters: any; lookups: ReturnType<typeof useLookups> }) {
  const [data, setData] = useState<CASDashboardResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [setupCounts, setSetupCounts] = useState({ rubrics: 0, indicators: 0 });
  // Class + Term are the essential dimensions. Section/Subject are refinements.
  const hasSelection = filters.class_room > 0 && filters.term > 0;

  useEffect(() => {
    if (!ayId) return;
    Promise.all([
      casApi.rubrics.list({ academic_year: ayId } as any),
      casApi.indicators.list({ academic_year: ayId, page_size: 1 } as any),
    ]).then(([r, i]) => setSetupCounts({
      rubrics: (r.data.results || []).length,
      indicators: (i.data as any).count ?? (i.data.results || []).length,
    })).catch(() => {});
  }, [ayId]);

  useEffect(() => {
    if (!ayId || !hasSelection) { setData(null); return; }
    setLoading(true);
    const params: Record<string, any> = {
      academic_year: ayId,
      class_room: filters.class_room,
      term: filters.term,
    };
    if (filters.section) params.section = filters.section;
    if (filters.subject) params.subject = filters.subject;
    casApi.dashboard(params).then(r => setData(r.data)).catch((e: any) => toast.error(e?.response?.data?.detail || 'Dashboard failed')).finally(() => setLoading(false));
  }, [ayId, filters.class_room, filters.section, filters.subject, filters.term, hasSelection]);

  const cards = [
    { k: 'excellent', label: 'Excellent', labelNp: 'उत्कृष्ट', icon: Award, emoji: '🏆', tint: 'bg-emerald-400' },
    { k: 'good', label: 'Good Progress', labelNp: 'राम्रो', icon: CheckCircle2, emoji: '👍', tint: 'bg-sky-400' },
    { k: 'attention', label: 'Needs Attention', labelNp: 'ध्यान दिनुपर्ने', icon: AlertTriangle, emoji: '⚠️', tint: 'bg-amber-400' },
    { k: 'remedial', label: 'Needs Remedial', labelNp: 'उपचार आवश्यक', icon: HeartPulse, emoji: '💗', tint: 'bg-rose-400' },
    { k: 'pending', label: 'Pending', labelNp: 'बाँकी', icon: Clock, emoji: '⏳', tint: 'bg-violet-400' },
  ];

  if (!hasSelection) {
    return (
      <Panel>
        <EmptyState theme={THEMES.sky} emoji="📋" title="Select a Class and a Term"
          hint="Class र Term छानेपछि dashboard देखिन्छ — Section र Subject ले data लाई further narrow गर्छन्।" />
      </Panel>
    );
  }

  const setupItems = [
    { label: 'Terms', done: lookups.terms.length > 0, count: lookups.terms.length, icon: CalendarDays },
    { label: 'Rubric', done: setupCounts.rubrics > 0, count: setupCounts.rubrics, icon: Ruler },
    { label: 'Indicators', done: setupCounts.indicators > 0, count: setupCounts.indicators, icon: BookOpen },
  ];

  return (
    <div className="animate-fadeIn space-y-3 expense-cute-page">
      {/* Setup Checklist */}
      {lookups.terms.length === 0 && (
        <div className="relative overflow-hidden bg-gradient-to-br from-sky-400 via-indigo-500 to-violet-500 rounded-2xl p-4 text-white shadow-[0_10px_40px_-10px_rgba(99,102,241,0.5)]">
          <div className="absolute -top-10 -right-6 w-36 h-36 bg-white/10 rounded-full blur-2xl" />
          <div className="relative z-10 flex items-start gap-3">
            <div className="w-10 h-10 bg-white/20 border border-white/30 rounded-2xl flex items-center justify-center shrink-0 text-xl">🎓</div>
            <div className="flex-1">
              <h3 className="font-extrabold text-sm">CAS सुरु गर्न तयार हुनुहोस्</h3>
              <p className="text-white/85 text-[11px] mt-0.5">पहिले Terms बनाउनुहोस् — त्यसपछि Rubric र Indicators सेट हुन्छ</p>
              <div className="flex gap-2 mt-2 flex-wrap">
                {setupItems.map((s, i) => (
                  <span key={s.label} title={`${s.label}: ${s.count}`}
                    className={`text-[10px] px-2 py-0.5 rounded-full flex items-center gap-1 ${s.done ? 'bg-white text-sky-700 font-bold' : 'bg-white/15 text-white/90'}`}>
                    {s.done ? '✅' : `${i + 1}.`} {s.label} {s.count > 0 ? `(${s.count})` : ''}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {cards.map(c => (
          <StatCard key={c.k} dense theme={THEMES.sky} emoji={c.emoji} label={c.label}
            value={loading ? '…' : ((data?.counts as any)?.[c.k] ?? 0)} tint={c.tint} hint={c.labelNp} />
        ))}
      </div>

      {/* Students needing support */}
      <Panel>
        <div className="px-4 py-2.5 border-b border-slate-100 flex items-center gap-2">
          <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-amber-100 to-orange-100 flex items-center justify-center text-xs">⚠️</span>
          <h3 className="text-sm font-bold text-slate-700">Students needing support</h3>
          <span className="text-[10px] text-slate-400">· ध्यान दिनुपर्ने विद्यार्थी</span>
        </div>
        {!data || data.needs_attention.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji="✅" title="All assessed students are on track"
            hint="No student needs support for the selected class, subject & term." />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Continuous Assessment</caption>
              <thead className="border-0 bg-transparent">
                <tr>
                  <Th className="w-12">#</Th>
                  <Th>Student</Th>
                  <Th>Avg</Th>
                  <Th>Level</Th>
                  <Th className="hidden md:table-cell">Weak areas</Th>
                </tr>
              </thead>
              <tbody>
                {data.needs_attention.map((n, i) => (
                  <Tr key={n.student_id} theme={THEMES.sky}>
                    <td className="px-3 py-2.5 text-slate-400 text-xs font-bold">{i + 1}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-xs font-extrabold text-sky-700 shrink-0">
                          {(n.full_name || '?')[0]}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-700 truncate text-[13px]">{n.full_name}</p>
                          <p className="text-[11px] text-slate-400">Roll {n.roll_no || '—'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5"><span className="text-sm font-extrabold text-sky-700">{n.average ?? '—'}</span></td>
                    <td className="px-3 py-2.5"><span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold capitalize ${BAND_STYLE[n.band] || ''}`}>{n.level || n.band}</span></td>
                    <td className="px-3 py-2.5 text-xs text-slate-500 hidden md:table-cell max-w-xs truncate">{n.weak_subjects.join(', ') || '—'}</td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Rubric Legend */}
      {data?.rubric?.length ? (
        <div className="bg-white/70 backdrop-blur-md rounded-2xl border border-white/80 shadow-lg px-4 py-2.5 flex gap-2 flex-wrap items-center">
          <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider mr-1">📏 Rubric</span>
          {data.rubric.map(r => (
            <span key={r.id} className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white border"
              style={{ borderColor: r.color, color: r.color }}>
              <span className="w-2 h-2 rounded-full" style={{ background: r.color }} />{r.score} = {r.label}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* ---------------- Setup ---------------- */
function SetupTab({ ayId, lookups }: { ayId?: number; lookups: ReturnType<typeof useLookups> }) {
  const [sub, setSub] = useState<'terms' | 'rubric' | 'indicators' | 'frameworks'>('terms');
  const [seeding, setSeeding] = useState(false);
  const seedDemo = async () => {
    if (!ayId) { toast.error('Academic year loading...'); return; }
    setSeeding(true);
    try {
      const r = await casApi.seedDemo(ayId);
      const s = r.data as Record<string, number>;
      const r0 = await casApi.terms.list({ academic_year: ayId } as any);
      lookups.setTerms(r0.data.results || []);
      toast.success(`CAS ready — ${s.terms} terms, ${s.indicators} indicators, ${s.assessments} marks, ${s.remedials} remedials`);
    } catch (e: any) { toast.error(e?.response?.data?.detail || 'Seed failed'); }
    setSeeding(false);
  };
  const subs: { k: typeof sub; label: string; desc: string; emoji: string; icon: ComponentType<{ className?: string }> }[] = [
    { k: 'terms', label: 'Terms', desc: 'Assessment periods', emoji: '🗓️', icon: CalendarRange },
    { k: 'rubric', label: 'Rubric Scale', desc: 'Level mapping 1–4', emoji: '📏', icon: Ruler },
    { k: 'indicators', label: 'Learning Indicators', desc: 'What to assess', emoji: '📚', icon: BookOpen },
    { k: 'frameworks', label: 'Templates / Frameworks', desc: 'Bulk link indicators', emoji: '🧩', icon: LayoutTemplate },
  ];
  return (
    <div className="animate-fadeIn space-y-3 expense-cute-page">
      <TabCards dense theme={THEMES.sky} cols="grid-cols-2 sm:grid-cols-4"
        tabs={subs.map(s => ({
          key: s.k, label: s.label, desc: s.desc, emoji: s.emoji,
          count: s.k === 'terms' ? lookups.terms.length : undefined,
        }))}
        active={sub} onChange={k => setSub(k as typeof sub)} />
      <div className="flex items-center gap-2 flex-wrap px-1">
        <button onClick={seedDemo} disabled={seeding} className={SOFT_BTN}>
          <Sparkles className="w-3.5 h-3.5" /> {seeding ? 'Preparing…' : '✨ Seed demo CAS data'}
        </button>
        <span className="text-[10px] text-slate-400">
          One click: terms, 1–4 rubric, indicators, frameworks, batches, marks &amp; remedials (re-run safely).
        </span>
      </div>
      {sub === 'terms' && <TermsSetup ayId={ayId} terms={lookups.terms} reload={lookups.setTerms} />}
      {sub === 'rubric' && <RubricSetup ayId={ayId} />}
      {sub === 'indicators' && <IndicatorsSetup ayId={ayId} lookups={lookups} />}
      {sub === 'frameworks' && <FrameworksSetup ayId={ayId} lookups={lookups} />}
    </div>
  );
}

function TermsSetup({ ayId, terms, reload }: { ayId?: number; terms: CASTerm[]; reload: (t: CASTerm[]) => void }) {
  const blank = { name: '', code: '', order: 0, start_bs: '', end_bs: '', status: 'active', is_current: false };
  const [form, setForm] = useState(blank);
  const [editingId, setEditingId] = useState<number | null>(null);
  const refresh = () => { if (ayId) casApi.terms.list({ academic_year: ayId } as any).then(r => reload(r.data.results || [])).catch(() => {}); };
  useEffect(refresh, [ayId]);

  const save = async () => {
    if (!ayId || !form.name.trim()) { toast.error('Term name required (e.g. First Term)'); return; }
    const payload: any = {
      academic_year: ayId, name: form.name.trim(), code: form.code.trim(),
      order: Number(form.order) || 0, status: form.status, is_current: form.is_current,
      start_date: form.start_bs ? bsToAd(form.start_bs) : null,
      start_date_bs: form.start_bs || '',
      end_date: form.end_bs ? bsToAd(form.end_bs) : null,
      end_date_bs: form.end_bs || '',
    };
    if (form.start_bs && !payload.start_date) { toast.error('Invalid start date (BS)'); return; }
    if (form.end_bs && !payload.end_date) { toast.error('Invalid end date (BS)'); return; }
    try {
      if (editingId) { await casApi.terms.update(editingId, payload); toast.success('Term updated'); }
      else { await casApi.terms.create({ ...payload, order: payload.order || terms.length } as any); toast.success('Term created'); }
      setForm(blank); setEditingId(null); refresh();
    } catch (e: any) { toast.error(e?.response?.data?.detail || JSON.stringify(e?.response?.data) || 'Failed'); }
  };
  const edit = (t: CASTerm) => {
    setEditingId(t.id);
    setForm({ name: t.name, code: t.code || '', order: t.order || 0, start_bs: t.start_date_bs || '', end_bs: t.end_date_bs || '', status: t.status, is_current: t.is_current });
  };
  return (
    <Panel>
      <div className="p-4 space-y-3">
        <SectionTitle emoji="🗓️" title="Assessment Terms"
          sub={`${terms.length} term${terms.length === 1 ? '' : 's'} defined for this academic year`} />

        <NoticeBar tone="sky" emoji="ℹ️">
          <span>
            Term भनेको मूल्याङ्कन अवधि हो — <b>नाम</b> (First/Second/Third Term), <b>कोड</b> (T1), <b>क्रम</b>, <b>सुरु–अन्त्य मिति (BS)</b>, <b>status</b> र <b>current term</b> यहाँ सेट हुन्छ। Entry/Reports मा यही term छानिन्छ।
          </span>
        </NoticeBar>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 items-end">
          <Field label="Term name" required><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. First Term" className={INPUT} /></Field>
          <Field label="Code"><input value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} placeholder="T1" className={INPUT} /></Field>
          <Field label="Order"><input type="number" value={form.order} onChange={e => setForm({ ...form, order: Number(e.target.value) })} className={INPUT} /></Field>
          <Field label="Status">
            <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} className={INPUT}>
              <option value="active">Active</option><option value="locked">Locked</option><option value="archived">Archived</option>
            </select></Field>
          <NepaliDateField value={form.start_bs} onChange={v => setForm({ ...form, start_bs: v })} label="सुरु मिति (BS)" placeholder="सुरु" />
          <NepaliDateField value={form.end_bs} onChange={v => setForm({ ...form, end_bs: v })} label="अन्त्य मिति (BS)" placeholder="अन्त्य" />
          <div className="col-span-2">
            <ToggleRow checked={form.is_current} onChange={v => setForm({ ...form, is_current: v })}
              title="Current term" sub="Entry र Reports मा यही term डिफल्ट हुन्छ" />
          </div>
          <div className="flex gap-2 items-end">
            <button onClick={save} className={SOFT_BTN}>
              <Plus className="w-3.5 h-3.5" /> {editingId ? 'Update' : 'Add Term'}
            </button>
            {editingId && <button onClick={() => { setForm(blank); setEditingId(null); }} className={GHOST_BTN}>Cancel</button>}
          </div>
        </div>

        <div className="space-y-2">
          {terms.length === 0 ? (
            <EmptyState theme={THEMES.sky} emoji="🗓️" title="No terms yet"
              hint="Add First / Second / Third Term with a BS date range to unlock marks entry." />
          ) : (
            terms.map(t => (
              <div key={t.id}
                className="flex items-center justify-between gap-2 flex-wrap p-2.5 rounded-2xl bg-white/80 border border-slate-100 hover:border-sky-200 hover:shadow-md transition-all">
                <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                  <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold shrink-0 ${t.is_current ? 'bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-md' : 'bg-slate-100 text-slate-500'}`}>
                    {t.order ?? terms.indexOf(t) + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <b className="text-[13px] text-slate-700">{t.name}</b>
                      {t.code && <span className="font-mono text-[10px] px-1.5 py-0.5 bg-slate-100 rounded-md text-slate-500">({t.code})</span>}
                      {t.is_current && <Badge tone="sky">⭐ CURRENT</Badge>}
                    </span>
                    <span className="block text-[10px] text-slate-500 mt-0.5">📅 {t.start_date_bs ? formatBsDisplay(t.start_date_bs) : '—'} → {t.end_date_bs ? formatBsDisplay(t.end_date_bs) : '—'}</span>
                  </span>
                </div>
                <div className="flex gap-1.5 items-center">
                  <Badge tone={t.status === 'active' ? 'emerald' : t.status === 'locked' ? 'sky' : 'slate'}>{t.status}</Badge>
                  <button onClick={() => edit(t)} title="Edit" className={ACTION_EDIT}>✏️ Edit</button>
                  {!t.is_current && (
                    <button onClick={async () => {
                      try { await casApi.terms.update(t.id, { is_current: true } as any); refresh(); toast.success(`${t.name} set as current`); }
                      catch (e: any) { toast.error(e?.response?.data?.detail || 'Failed'); }
                    }} title="Set as current"
                      className="px-2.5 py-1.5 text-xs font-bold text-amber-600 hover:bg-amber-50 rounded-xl transition-colors">⭐ Current</button>
                  )}
                  <button onClick={async () => {
                    if (!confirm(`Delete ${t.name}? This also deletes all CAS marks/rows linked to this term.`)) return;
                    try { await casApi.terms.delete(t.id); refresh(); toast.success('Term deleted'); }
                    catch (e: any) { toast.error(e?.response?.data?.detail || 'Failed'); }
                  }} title="Delete" className={ACTION_DELETE}>🗑️</button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </Panel>
  );
}

function RubricSetup({ ayId }: { ayId?: number }) {
  const [levels, setLevels] = useState<CASRubricLevel[]>([]);
  const refresh = () => { if (ayId) casApi.rubrics.list({ academic_year: ayId } as any).then(r => setLevels(r.data.results || [])).catch(() => {}); };
  useEffect(refresh, [ayId]);
  return (
    <Panel>
      <div className="p-4 space-y-3">
        <SectionTitle emoji="📏" title="Rubric Scale"
          sub="Configurable per session — average ranges map to levels. Default 1–4."
          right={
            <button onClick={async () => { await casApi.seedRubrics(ayId); refresh(); toast.success('Default 1–4 rubric ensured'); }}
              className={SOFT_BTN}>✨ Seed 1–4 defaults</button>
          } />

        {levels.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji="📏" title="No rubric yet"
            hint="Press “Seed 1–4 defaults” to create the standard four assessment levels." />
        ) : (
          <div className="overflow-x-auto -mx-4 -mb-4">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Continuous Assessment</caption>
              <thead className="border-0 bg-transparent">
                <tr>
                  <Th>Score</Th>
                  <Th>Label</Th>
                  <Th className="hidden md:table-cell">नेपाली</Th>
                  <Th>Avg range</Th>
                  <Th align="right">Color</Th>
                </tr>
              </thead>
              <tbody>
                {levels.map(l => (
                  <Tr key={l.id} theme={THEMES.sky}>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-xs font-extrabold text-sky-700">{l.score}</span>
                        <span className="font-bold text-slate-700 text-[13px]">Level {l.score}</span>
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-[13px] text-slate-700 font-semibold">{l.label}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-500 hidden md:table-cell">{l.label_ne}</td>
                    <td className="px-3 py-2.5"><span className="font-mono text-xs px-2 py-0.5 bg-slate-100 rounded-md text-slate-600">{l.min_avg}–{l.max_avg}</span></td>
                    <td className="px-3 py-2.5 text-right">
                      <span className="inline-block w-5 h-5 rounded-full border border-slate-200 align-middle" style={{ background: l.color }} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Panel>
  );
}

function IndicatorsSetup({ ayId, lookups }: { ayId?: number; lookups: ReturnType<typeof useLookups> }) {
  const [classId, setClassId] = useState(0);
  const [subjectId, setSubjectId] = useState(0);
  const [rows, setRows] = useState<LearningIndicator[]>([]);
  const [form, setForm] = useState({ indicator_code: '', indicator_name: '', category: 'academic', weight: 1 });
  const refresh = () => {
    if (!ayId || !classId || !subjectId) { setRows([]); return; }
    casApi.indicators.list({ academic_year: ayId, class_room: classId, subject: subjectId } as any)
      .then(r => setRows(r.data.results || [])).catch(() => {});
  };
  useEffect(refresh, [ayId, classId, subjectId]);
  const create = async () => {
    if (!classId || !subjectId || !form.indicator_code.trim() || !form.indicator_name.trim()) { toast.error('Class, subject, code and name required'); return; }
    try {
      await casApi.indicators.create({ academic_year: ayId, class_room: classId, subject: subjectId, ...form, order: rows.length } as any);
      setForm({ indicator_code: '', indicator_name: '', category: 'academic', weight: 1 }); refresh(); toast.success('Indicator added');
    } catch (e: any) { toast.error(JSON.stringify(e?.response?.data) || 'Failed'); }
  };
  return (
    <Panel>
      <div className="p-4 space-y-3">
        <SectionTitle emoji="📚" title="Learning Indicators"
          sub="Pick a class & subject, then add what you want to assess (e.g. ENG-R-01)." />

        <div className="flex gap-2 flex-wrap items-end">
          <div className="w-44"><label className={LABEL}>🏫 Class</label>
            <SearchableSelect className={INPUT} value={classId} onChange={v => setClassId(Number(v))} options={[{ value: 0, label: 'Select Class' }, ...lookups.classRooms.map(c => ({ value: c.id, label: c.name }))]} /></div>
          <div className="w-52"><label className={LABEL}>📖 Subject</label>
            <SearchableSelect className={INPUT} value={subjectId} onChange={v => setSubjectId(Number(v))} options={[{ value: 0, label: 'Select Subject' }, ...lookups.subjects.map(s => ({ value: s.id, label: s.name }))]} /></div>
        </div>

        {classId > 0 && subjectId > 0 && (
          <>
            <div className="bg-sky-50/60 border border-sky-100 rounded-2xl p-3 grid grid-cols-2 md:grid-cols-5 gap-2.5 items-end">
              <Field label="Code" required><input value={form.indicator_code} onChange={e => setForm({ ...form, indicator_code: e.target.value })} placeholder="e.g. ENG-R-01" className={INPUT} /></Field>
              <div className="col-span-2"><Field label="Indicator name" required><input value={form.indicator_name} onChange={e => setForm({ ...form, indicator_name: e.target.value })} placeholder="e.g. Can read simple sentences" className={INPUT} /></Field></div>
              <Field label="Category">
                <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} className={INPUT}>
                  <option value="academic">Academic</option><option value="behaviour">Behaviour</option><option value="skill">Skill</option>
                </select>
              </Field>
              <AddButton theme={THEMES.sky} onClick={create} label="Add Indicator" />
            </div>

            {rows.length === 0 ? (
              <EmptyState theme={THEMES.sky} emoji="📚" title="No indicators yet"
                hint="Add e.g. ENG-R-01 (reading), ENG-W-01 (writing), ENG-S-01 (speaking)." />
            ) : (
              <div className="overflow-x-auto -mx-4 -mb-4">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Continuous Assessment</caption>
                  <thead className="border-0 bg-transparent">
                    <tr>
                      <Th>Code</Th>
                      <Th>Indicator</Th>
                      <Th>Category</Th>
                      <Th align="right">Wt</Th>
                      <Th align="right" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(r => (
                      <Tr key={r.id} theme={THEMES.sky}>
                        <td className="px-3 py-2.5"><span className="font-mono text-[11px] px-2 py-0.5 bg-sky-50 rounded-md text-sky-700 font-bold">{r.indicator_code}</span></td>
                        <td className="px-3 py-2.5 text-[13px] text-slate-700 font-semibold">{r.indicator_name}</td>
                        <td className="px-3 py-2.5"><Badge tone={r.category === 'skill' ? 'violet' : r.category === 'behaviour' ? 'amber' : 'sky'}>{r.category}</Badge></td>
                        <td className="px-3 py-2.5 text-right text-xs font-bold text-slate-600">{r.weight}</td>
                        <td className="px-3 py-2.5">
                          <RowActions onDelete={async () => { if (confirm('Delete?')) { await casApi.indicators.delete(r.id); refresh(); } }} />
                        </td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </Panel>
  );
}

function FrameworksSetup({ ayId, lookups }: { ayId?: number; lookups: ReturnType<typeof useLookups> }) {
  const [rows, setRows] = useState<AssessmentFramework[]>([]);
  const [form, setForm] = useState({ class_room: 0, subject: 0, term: 0, name: '' });
  const refresh = () => { if (ayId) casApi.frameworks.list({ academic_year: ayId } as any).then(r => setRows(r.data.results || [])).catch(() => {}); };
  useEffect(refresh, [ayId]);
  const create = async () => {
    if (!ayId || !form.class_room || !form.subject || !form.term || !form.name.trim()) { toast.error('All fields required'); return; }
    try {
      const res = await casApi.frameworks.create({ academic_year: ayId, ...form } as any);
      await casApi.generateFrameworkItems(res.data.id);
      setForm({ class_room: 0, subject: 0, term: 0, name: '' }); refresh(); toast.success('Template created + indicators linked');
    } catch (e: any) { toast.error(JSON.stringify(e?.response?.data) || 'Failed'); }
  };
  return (
    <Panel>
      <div className="p-4 space-y-3">
        <SectionTitle emoji="🧩" title="Templates / Frameworks"
          sub="Create an assessment template and auto-link every indicator of a class + subject + term." />

        <div className="bg-sky-50/60 border border-sky-100 rounded-2xl p-3 flex gap-2 flex-wrap items-end">
          <div className="w-40"><label className={LABEL}>🏫 Class</label>
            <SearchableSelect className={INPUT} value={form.class_room} onChange={v => setForm({ ...form, class_room: Number(v) })} options={[{ value: 0, label: 'Class' }, ...lookups.classRooms.map(c => ({ value: c.id, label: c.name }))]} /></div>
          <div className="w-48"><label className={LABEL}>📖 Subject</label>
            <SearchableSelect className={INPUT} value={form.subject} onChange={v => setForm({ ...form, subject: Number(v) })} options={[{ value: 0, label: 'Subject' }, ...lookups.subjects.map(s => ({ value: s.id, label: s.name }))]} /></div>
          <div className="w-40"><label className={LABEL}>🗓️ Term</label>
            <SearchableSelect className={INPUT} value={form.term} onChange={v => setForm({ ...form, term: Number(v) })} options={[{ value: 0, label: 'Term' }, ...lookups.terms.map(t => ({ value: t.id, label: t.name }))]} /></div>
          <div className="flex-1 min-w-[160px]"><Field label="Template name" required><input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Monthly Assessment" className={INPUT} /></Field></div>
          <AddButton theme={THEMES.sky} onClick={create} label="Create Template" />
        </div>

        {rows.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji="🧩" title="No templates yet"
            hint="Pick a class, subject and term above, then create your first assessment template." />
        ) : (
          <div className="space-y-2">
            {rows.map(f => (
              <div key={f.id}
                className="flex items-center justify-between gap-2 flex-wrap p-2.5 rounded-2xl bg-white/80 border border-slate-100 hover:border-sky-200 hover:shadow-md transition-all">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">🧩</span>
                  <div className="min-w-0">
                    <p className="font-bold text-slate-700 text-[13px] truncate">{f.name}</p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {f.class_room_name} · {f.subject_name} · {f.term_name} · {f.items?.length ?? 0} indicators
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone="slate"><span className="capitalize">{f.status}</span></Badge>
                  <button onClick={async () => { await casApi.generateFrameworkItems(f.id); refresh(); toast.success('Indicators re-linked'); }}
                    title="Re-link indicators"
                    className="px-3 py-2 bg-white border border-sky-200 text-sky-600 text-[11px] font-bold rounded-xl hover:bg-sky-50 transition-all flex items-center gap-1.5">
                    🔗 Re-link indicators
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}

/* ---------------- Entry (automatic matrix — class/section अनुसार auto load) ---------------- */
function EntryTab({ ayId, lookups }: { ayId?: number; lookups: ReturnType<typeof useLookups> }) {
  // Share the single lookup state with the rest of the page so terms created
  // here immediately update the header badge, stats and global Term filter.
  const { classRooms, subjects, terms, setTerms } = lookups;
  const [sel, setSel] = useState({ class_room: 0, section: 0, subject: 0, term: 0, assessment_type: 'term', assessment_date_bs: getTodayBs() });
  const [sectionList, setSectionList] = useState<SectionType[]>([]);
  const [matrix, setMatrix] = useState<CASMatrixResponse | null>(null);
  const [scores, setScores] = useState<Record<string, number | undefined>>({});
  const [initialScores, setInitialScores] = useState<Record<string, number | undefined>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<Record<string, any>>({});
  const [studentPreview, setStudentPreview] = useState<Student[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [quickInd, setQuickInd] = useState({ indicator_code: '', indicator_name: '', category: 'academic' });
  const [quickSaving, setQuickSaving] = useState(false);
  const [quickTerm, setQuickTerm] = useState({ name: '', code: '' });
  const [termSaving, setTermSaving] = useState(false);
  const [indCount, setIndCount] = useState<number | null>(null);
  const loadSeq = useRef(0);

  // Class अनुसार section list
  useEffect(() => {
    if (!sel.class_room) { setSectionList([]); return; }
    sections.list({ class_rooms: sel.class_room }).then(r => setSectionList(r.data.results || [])).catch(() => {});
  }, [sel.class_room]);

  // Class का subject मात्र देखाउने (filter)
  const subjectsForClass = useMemo(() => {
    if (!sel.class_room) return subjects;
    return subjects.filter(s => !s.class_rooms?.length || s.class_rooms.includes(sel.class_room));
  }, [subjects, sel.class_room]);

  // Current term auto-select (पहिलो पटक मात्र)
  useEffect(() => {
    if (sel.term === 0 && terms.length > 0) {
      const cur = terms.find(t => t.is_current) || terms[0];
      if (cur) setSel(p => ({ ...p, term: cur.id }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terms]);

  const canLoad = sel.class_room > 0 && sel.subject > 0 && sel.term > 0 && !!ayId && !!sel.assessment_date_bs;
  const adDate = sel.assessment_date_bs ? bsToAd(sel.assessment_date_bs) : '';

  const doLoad = async (manual: boolean) => {
    if (!canLoad) {
      if (manual) toast.error('Class, subject, term and date (BS) required');
      return;
    }
    if (!adDate) {
      if (manual) toast.error('Invalid BS date');
      return;
    }
    const seq = ++loadSeq.current;
    setLoading(true);
    try {
      const params: Record<string, any> = {
        academic_year: ayId, class_room: sel.class_room, subject: sel.subject, term: sel.term,
        assessment_type: sel.assessment_type, assessment_date: adDate, assessment_date_bs: sel.assessment_date_bs,
      };
      if (sel.section) params.section = sel.section;
      const res = await casApi.matrix(params);
      if (seq !== loadSeq.current) return; // stale response ignore
      setMatrix(res.data);
      const map: Record<string, number> = {};
      res.data.scores.forEach(s => { map[`${s.student}-${s.indicator}`] = s.score; });
      setScores(map);
      setInitialScores({ ...map });
      setSummary({});
      if (res.data.indicators.length === 0 && manual) toast.error('No indicators for this class/subject — तल Quick Add बाट बनाउनुहोस्।');
    } catch (e: any) {
      if (manual) toast.error(e?.response?.data?.detail || 'Matrix load failed');
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  };
  const load = () => doLoad(true);

  // ✅ Class/Section/Subject/Term/Date change हुनेबित्तिकै AUTOMATIC load (debounced)
  useEffect(() => {
    if (!canLoad || !adDate) { setMatrix(null); return; }
    const t = setTimeout(() => { doLoad(false); }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ayId, sel.class_room, sel.section, sel.subject, sel.term, sel.assessment_type, sel.assessment_date_bs]);

  // ✅ Class + Section छान्नेबित्तिकै student preview auto-load (subject/term नछानीकनै)
  useEffect(() => {
    if (!ayId || !sel.class_room || canLoad) { setStudentPreview([]); setPreviewLoading(false); return; }
    setPreviewLoading(true);
    const params: Record<string, any> = { academic_year: ayId, current_class: sel.class_room, is_active: true, page_size: 200, ordering: 'roll_no' };
    if (sel.section) params.section = sel.section;
    const t = setTimeout(() => {
      students.list(params).then(r => setStudentPreview(r.data.results || [])).catch(() => {}).finally(() => setPreviewLoading(false));
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ayId, sel.class_room, sel.section, canLoad]);

  const save = async () => {
    if (!matrix) return;
    if (matrix.batch && ['approved', 'locked'].includes(matrix.batch.status)) { toast.error(`Batch is ${matrix.batch.status} — unlock first`); return; }
    const payload = Object.entries(scores)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => { const [student, indicator] = k.split('-').map(Number); return { student, indicator, score: v as number }; });
    if (payload.length === 0) { toast.error('पहिले marks हाल्नुहोस् (1-4 थिच्नुहोस्)'); return; }
    setSaving(true);
    try {
      const res = await casApi.bulkSave({
        academic_year: ayId, class_room: sel.class_room, section: sel.section || null,
        subject: sel.subject, term: sel.term, assessment_type: sel.assessment_type,
        assessment_date: adDate, assessment_date_bs: sel.assessment_date_bs,
        batch_id: matrix.batch?.id, scores: payload,
      });
      setSummary(res.data.summary || {});
      if (res.data.batch) setMatrix(m => (m ? { ...m, batch: res.data.batch } : m));
      setInitialScores({ ...scores });
      toast.success(`Saved! ${payload.length} marks — averages calculated`);
    } catch (e: any) { toast.error(e?.response?.data?.detail || JSON.stringify(e?.response?.data) || 'Save failed'); }
    setSaving(false);
  };

  // ---------- Fast marks-entry helpers ----------
  const toggleCell = (sid: number, iid: number, val: number) =>
    setScores(p => ({ ...p, [`${sid}-${iid}`]: p[`${sid}-${iid}`] === val ? undefined : val }));
  const fillAll = (val: number) => {
    if (!matrix) return;
    const next: Record<string, number> = {};
    matrix.students.forEach(s => matrix.indicators.forEach(i => { next[`${s.id}-${i.id}`] = val; }));
    setScores(next);
  };
  const clearAll = () => setScores({});
  const fillRow = (sid: number, val: number) => {
    if (!matrix) return;
    setScores(p => { const n = { ...p }; matrix.indicators.forEach(i => { n[`${sid}-${i.id}`] = val; }); return n; });
  };
  const clearRow = (sid: number) => {
    if (!matrix) return;
    setScores(p => { const n = { ...p }; matrix.indicators.forEach(i => { delete n[`${sid}-${i.id}`]; }); return n; });
  };
  const totalCells = (matrix?.students.length || 0) * (matrix?.indicators.length || 0);
  const filledCount = Object.values(scores).filter(v => v !== undefined).length;
  const dirtyCount = Object.keys(scores).filter(k => scores[k] !== initialScores[k]).length
    + Object.keys(initialScores).filter(k => scores[k] === undefined && initialScores[k] !== undefined).length;
  const isLocked = !!(matrix?.batch && ['approved', 'locked'].includes(matrix.batch.status));
  const batchStatus = matrix?.batch?.status;
  const canSubmit = !batchStatus || batchStatus === 'draft';
  const canApprove = !batchStatus || batchStatus === 'draft' || batchStatus === 'submitted';
  const canLock = batchStatus === 'submitted' || batchStatus === 'approved';
  const canUnlock = !!batchStatus && batchStatus !== 'draft';

  // Class+Subject छान्नेबित्तिकै indicator count (term/matrix नचाहिने)
  useEffect(() => {
    if (!ayId || !sel.class_room || !sel.subject) { setIndCount(null); return; }
    casApi.indicators.list({ academic_year: ayId, class_room: sel.class_room, subject: sel.subject, page_size: 1 } as any)
      .then(r => setIndCount(r.data.count ?? (r.data.results || []).length))
      .catch(() => setIndCount(null));
  }, [ayId, sel.class_room, sel.subject]);

  const refreshTerms = async () => {
    if (!ayId) return;
    try {
      const r = await casApi.terms.list({ academic_year: ayId } as any);
      setTerms(r.data.results || []);
    } catch { /* ignore */ }
  };

  // Term नहुँदा Entry बाटै Quick Add (नत्र grid कहिल्यै खुल्दैन)
  const quickAddTerm = async (preset?: { name: string; code: string; order: number; is_current: boolean }) => {
    if (!ayId) return;
    const name = preset?.name || quickTerm.name.trim();
    const code = preset?.code || quickTerm.code.trim();
    if (!name) { toast.error('Term name चाहिन्छ (e.g. First Term)'); return; }
    setTermSaving(true);
    try {
      await casApi.terms.create({ academic_year: ayId, name, code, order: preset?.order ?? terms.length, status: 'active', is_current: preset?.is_current ?? terms.length === 0 } as any);
      setQuickTerm({ name: '', code: '' });
      await refreshTerms();
      toast.success(`Term "${name}" बन्यो ✅ — अब Subject छानेर marks हाल्नुहोस्`);
    } catch (e: any) { toast.error(e?.response?.data?.detail || JSON.stringify(e?.response?.data) || 'Failed'); }
    setTermSaving(false);
  };
  const seedTerms = async () => {
    if (!ayId) return;
    setTermSaving(true);
    try {
      const defs = [
        { name: 'First Term', code: 'T1', order: 0, is_current: true },
        { name: 'Second Term', code: 'T2', order: 1, is_current: false },
        { name: 'Third Term', code: 'T3', order: 2, is_current: false },
      ];
      for (const d of defs) {
        await casApi.terms.create({ academic_year: ayId, ...d, status: 'active' } as any);
      }
      await refreshTerms();
      toast.success('First/Second/Third Term बन्यो ✅ (First Term current)');
    } catch (e: any) { toast.error(e?.response?.data?.detail || JSON.stringify(e?.response?.data) || 'Failed'); }
    setTermSaving(false);
  };

  // Indicators नहुँदा Entry बाटै Quick Add (matrix नखुल्दै पनि)
  const quickAddIndicator = async () => {
    if (!ayId || !sel.class_room || !sel.subject) return;
    if (!quickInd.indicator_code.trim() || !quickInd.indicator_name.trim()) { toast.error('Code र Name दुवै चाहिन्छ (e.g. ENG-R-01)'); return; }
    setQuickSaving(true);
    try {
      await casApi.indicators.create({
        academic_year: ayId, class_room: sel.class_room, subject: sel.subject,
        indicator_code: quickInd.indicator_code.trim(), indicator_name: quickInd.indicator_name.trim(),
        category: quickInd.category, weight: 1, order: matrix?.indicators.length || 0,
      } as any);
      setQuickInd({ indicator_code: '', indicator_name: '', category: 'academic' });
      toast.success('Indicator थपियो ✅');
      // count refresh + matrix reload (खुलेको भए)
      casApi.indicators.list({ academic_year: ayId, class_room: sel.class_room, subject: sel.subject, page_size: 1 } as any)
        .then(r => setIndCount(r.data.count ?? (r.data.results || []).length)).catch(() => {});
      if (canLoad) doLoad(false);
    } catch (e: any) { toast.error(e?.response?.data?.indicator_code?.[0] || JSON.stringify(e?.response?.data) || 'Failed'); }
    setQuickSaving(false);
  };

  const batchAction = async (act: 'submit' | 'approve' | 'lock' | 'unlock') => {
    if (!matrix?.batch) { toast.error('Save first to create a batch'); return; }
    try { const res = await casApi.batchAction(matrix.batch.id, act); setMatrix({ ...matrix, batch: res.data }); toast.success(`Batch ${act}ed`); }
    catch (e: any) { toast.error(e?.response?.data?.detail || 'Action failed'); }
  };

  return (
    <div className="animate-fadeIn space-y-3 expense-cute-page">
      <Panel>
        <div className="p-3 flex items-end gap-2 flex-wrap">
          <div className="w-36"><label className={LABEL}>🏫 Class *</label>
            <SearchableSelect className={INPUT} value={sel.class_room} onChange={v => setSel({ ...sel, class_room: Number(v), section: 0, subject: 0, term: 0 })} options={[{ value: 0, label: 'Select' }, ...classRooms.map(c => ({ value: c.id, label: c.name }))]} /></div>
          <div className="w-28"><label className={LABEL}>👥 Section</label>
            <SearchableSelect className={INPUT} value={sel.section} onChange={v => setSel({ ...sel, section: Number(v) })} options={[{ value: 0, label: 'All' }, ...sectionList.map(s => ({ value: s.id, label: s.name }))]} disabled={!sel.class_room} /></div>
          <div className="w-44"><label className={LABEL}>📖 Subject *</label>
            <SearchableSelect className={INPUT} value={sel.subject} onChange={v => setSel({ ...sel, subject: Number(v) })} options={[{ value: 0, label: 'Select' }, ...subjectsForClass.map(s => ({ value: s.id, label: s.name }))]} /></div>
          <div className="w-36"><label className={LABEL}>🗓️ Term *</label>
            <SearchableSelect className={INPUT} value={sel.term} onChange={v => setSel({ ...sel, term: Number(v) })} options={[{ value: 0, label: 'Select' }, ...terms.map(t => ({ value: t.id, label: `${t.name}${t.is_current ? ' ★' : ''}` }))]} /></div>
          <div className="w-32"><label className={LABEL}>⚡ Type</label>
            <select value={sel.assessment_type} onChange={e => setSel({ ...sel, assessment_type: e.target.value })} className={INPUT}>
              <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="term">Term</option><option value="final">Final</option>
            </select></div>
          <div className="w-44"><NepaliDateField value={sel.assessment_date_bs} onChange={v => setSel({ ...sel, assessment_date_bs: v })} label="📅 मिति (BS) *" placeholder="मिति छान्नुहोस्" /></div>
          <button onClick={load} disabled={!canLoad || loading} title="Manual reload" className={GHOST_BTN}>
            <RotateCw className="w-3.5 h-3.5" /> {loading ? 'Loading…' : 'Reload'}
          </button>
        </div>
      </Panel>

      {sel.assessment_date_bs ? (
        <NoticeBar tone="sky" emoji="⚡">
          Auto-load ON — Class/Section छान्नेबित्तिकै students आउँछन् ·{' '}
          <b>{formatBsDisplay(sel.assessment_date_bs)}</b>
          {adDate ? <span className="text-sky-700/80"> (AD {adDate})</span> : ''}
          {loading && <span className="ml-1 font-extrabold">· auto-loading…</span>}
        </NoticeBar>
      ) : null}

      {/* Class+Section मात्र छान्दा — subject/term बाँकी छ भने student preview देखाउने */}
      {!canLoad && sel.class_room > 0 && (
        <Panel>
          <div className="px-3 py-2.5 border-b border-slate-100 flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-xs">👥</span>
              <p className="text-[13px] font-bold text-slate-700">
                {previewLoading ? 'Students loading…' : `${studentPreview.length} students`}
              </p>
            </div>
            <span className="text-[10px] text-slate-400 font-semibold">· Class/Section अनुसार auto-loaded — Subject + Term छान्नुहोस्, full matrix आफैं खुल्छ</span>
          </div>
          {studentPreview.length > 0 ? (
            <div className="max-h-64 overflow-y-auto">
              {studentPreview.map((s, i) => (
                <div key={s.id} className="px-3 py-2 flex items-center gap-2 border-b border-slate-50 last:border-0 hover:bg-sky-50/50 transition-colors">
                  <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-400 text-[10px] font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                  <b className="text-[13px] text-slate-700">{s.full_name}</b>
                  <span className="text-[11px] text-slate-400 truncate">· {s.admission_no} · Roll {s.roll_no || '—'} · {s.section_name || ''}</span>
                </div>
              ))}
            </div>
          ) : !previewLoading ? (
            <EmptyState theme={THEMES.sky} emoji="👥" title="यो Class/Section मा active student छैनन्।"
              hint="Add students to this class to start entering marks." />
          ) : null}
        </Panel>
      )}
      {!canLoad && !sel.class_room && (
        <Panel className="p-1">
          <EmptyState theme={THEMES.sky} emoji="👆" title="Class छान्नुहोस्"
            hint="Students + matrix automatically load हुन्छ — reload बटन थिच्नु पर्दैन।" />
        </Panel>
      )}

      {canLoad && loading && !matrix && (
        <Panel><LoadingState theme={THEMES.sky} label="Class/Section अनुसार students auto-loading…" /></Panel>
      )}

      {/* STEP 1 — Term नै छैन भने grid कहिल्यै खुल्दैन: यहींबाट बनाउने */}
      {ayId && terms.length === 0 && (
        <Panel>
          <div className="p-4 space-y-3">
            <NoticeBar tone="amber" emoji="⚠️">
              <span><b>Term छैन</b> — marks entry खोल्न पहिले Term बनाउनुहोस् (एकपटक मात्र)। T1/T2/T3 एकैपटक बनाउन Seed थिच्नुहोस्, वा आफ्नै नाम हालेर Add गर्नुहोस्।</span>
            </NoticeBar>
            <div className="flex gap-2 flex-wrap items-end">
              <div className="w-44"><label className={LABEL}>Term name *</label>
                <input value={quickTerm.name} onChange={e => setQuickTerm({ ...quickTerm, name: e.target.value })} placeholder="e.g. First Term" className={INPUT} /></div>
              <div className="w-24"><label className={LABEL}>Code</label>
                <input value={quickTerm.code} onChange={e => setQuickTerm({ ...quickTerm, code: e.target.value })} placeholder="T1" className={INPUT} /></div>
              <button onClick={() => quickAddTerm()} disabled={termSaving} className={SOFT_BTN}>
                <Plus className="w-3.5 h-3.5" /> {termSaving ? 'Adding…' : 'Add Term'}
              </button>
              <button onClick={seedTerms} disabled={termSaving}
                className="px-4 py-2 bg-gradient-to-r from-violet-500 to-indigo-500 text-white rounded-xl text-[11px] font-extrabold disabled:opacity-50 shadow-md shadow-violet-200/50 hover:shadow-lg transition-all flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Seed First/Second/Third Term
              </button>
            </div>
          </div>
        </Panel>
      )}
      {/* STEP 2 — Class+Subject को indicator छैन भने: term नछानीकनै यहींबाट बनाउने */}
      {terms.length > 0 && sel.class_room > 0 && sel.subject > 0 && indCount === 0 && (
        <Panel>
          <div className="p-4 space-y-3">
            <NoticeBar tone="amber" emoji="⚠️">
              <span><b>यो Class/Subject का indicators छैनन्</b> — marks हाल्न मिल्दैन। यहाँबाटै बनाउनुहोस् 👇</span>
            </NoticeBar>
            <div className="flex gap-2 flex-wrap items-end">
              <div className="w-40"><label className={LABEL}>Code *</label>
                <input value={quickInd.indicator_code} onChange={e => setQuickInd({ ...quickInd, indicator_code: e.target.value })} placeholder="e.g. ENG-R-01" className={INPUT} /></div>
              <div className="flex-1 min-w-[200px]"><label className={LABEL}>Indicator name *</label>
                <input value={quickInd.indicator_name} onChange={e => setQuickInd({ ...quickInd, indicator_name: e.target.value })} placeholder="e.g. Can read simple sentences" className={INPUT} /></div>
              <div className="w-40"><label className={LABEL}>Category</label>
                <select value={quickInd.category} onChange={e => setQuickInd({ ...quickInd, category: e.target.value })} className={INPUT}>
                  <option value="academic">Academic</option><option value="behaviour">Behaviour</option><option value="skill">Skill</option>
                </select></div>
              <button onClick={quickAddIndicator} disabled={quickSaving}
                className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-xl text-[11px] font-bold disabled:opacity-50 shadow-md shadow-amber-200/50 hover:shadow-lg transition-all flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5" /> {quickSaving ? 'Adding…' : 'Add Indicator'}
              </button>
            </div>
            <p className="text-[10px] text-amber-600 font-semibold">एउटा थपेपछि Term छानेर marks grid खुल्छ। धेरै चाहिए Setup → Learning Indicators मा थप्नुहोस्।</p>
          </div>
        </Panel>
      )}
      {matrix && matrix.indicators.length === 0 && (
        <Panel>
          <div className="p-4 space-y-3">
            <NoticeBar tone="amber" emoji="⚠️">
              <span><b>यो Class/Subject का indicators छैनन्</b> — marks हाल्न मिल्दैन। यहाँबाटै तुरुन्तै बनाउनुहोस् 👇 Students ({matrix.students.length} जना) auto-load भइसके ✅</span>
            </NoticeBar>
            <div className="flex gap-2 flex-wrap items-end">
              <div className="w-40"><label className={LABEL}>Code *</label>
                <input value={quickInd.indicator_code} onChange={e => setQuickInd({ ...quickInd, indicator_code: e.target.value })} placeholder="e.g. ENG-R-01" className={INPUT} /></div>
              <div className="flex-1 min-w-[200px]"><label className={LABEL}>Indicator name *</label>
                <input value={quickInd.indicator_name} onChange={e => setQuickInd({ ...quickInd, indicator_name: e.target.value })} placeholder="e.g. Can read simple sentences" className={INPUT} /></div>
              <div className="w-40"><label className={LABEL}>Category</label>
                <select value={quickInd.category} onChange={e => setQuickInd({ ...quickInd, category: e.target.value })} className={INPUT}>
                  <option value="academic">Academic</option><option value="behaviour">Behaviour</option><option value="skill">Skill</option>
                </select></div>
              <button onClick={quickAddIndicator} disabled={quickSaving}
                className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-xl text-[11px] font-bold disabled:opacity-50 shadow-md shadow-amber-200/50 hover:shadow-lg transition-all flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5" /> {quickSaving ? 'Adding…' : 'Add Indicator'}
              </button>
            </div>
          </div>
        </Panel>
      )}
      {matrix && matrix.indicators.length > 0 && (
        <Panel>
          <div className="px-3 py-2.5 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2">
            <div className="flex gap-2 items-center flex-wrap text-[11px] font-bold text-slate-600">
              <Badge tone="sky">👥 {matrix.students.length} students</Badge>
              <Badge tone="indigo">📖 {matrix.indicators.length} indicators</Badge>
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${filledCount === totalCells && totalCells > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-sky-50 text-sky-700'}`}>
                ✅ {filledCount}/{totalCells} filled
              </span>
              {dirtyCount > 0 && <Badge tone="amber">● {dirtyCount} unsaved</Badge>}
              {matrix.batch
                ? <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-white text-[10px] font-bold flex items-center gap-1.5">🗂️ Batch #{matrix.batch.id} · {matrix.batch.status} · 📅 {matrix.batch.assessment_date_bs ? formatBsDisplay(matrix.batch.assessment_date_bs) : '—'}</span>
                : <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold flex items-center gap-1.5">⏳ New batch · 📅 {formatBsDisplay(sel.assessment_date_bs)} (not saved yet)</span>}
            </div>
            <div className="flex gap-1.5 flex-wrap">
              <button onClick={save} disabled={saving || isLocked || dirtyCount === 0} title={isLocked ? 'Batch locked — unlock first' : 'Save marks'}
                className="px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-xl text-[12px] font-extrabold disabled:opacity-40 shadow-md shadow-emerald-200/50 hover:shadow-lg transition-all flex items-center gap-1.5">
                <Save className="w-3.5 h-3.5" /> {saving ? 'Saving…' : `Save Marks${dirtyCount > 0 ? ` (${dirtyCount})` : ''}`}
              </button>
              <button onClick={() => batchAction('submit')} disabled={!canSubmit} title={canSubmit ? 'Submit for verification' : 'Only a draft batch can be submitted'}
                className="px-3 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl text-[11px] font-bold shadow-md shadow-sky-200/40 hover:shadow-lg transition-all flex items-center gap-1 disabled:opacity-40"><Send className="w-3 h-3" /> Submit</button>
              <button onClick={() => batchAction('approve')} disabled={!canApprove} title={canApprove ? 'Approve this batch' : 'Submit (or draft) first'}
                className="px-3 py-2 bg-gradient-to-r from-violet-500 to-purple-500 text-white rounded-xl text-[11px] font-bold shadow-md shadow-violet-200/50 hover:shadow-lg transition-all flex items-center gap-1 disabled:opacity-40"><CheckCheck className="w-3 h-3" /> Approve</button>
              <button onClick={() => batchAction('lock')} disabled={!canLock} title={canLock ? 'Lock marks' : 'Approve or submit first'}
                className="px-3 py-2 bg-slate-800 text-white rounded-xl text-[11px] font-bold hover:bg-slate-900 transition-all flex items-center gap-1 disabled:opacity-40"><Lock className="w-3 h-3" /> Lock</button>
              <button onClick={() => batchAction('unlock')} disabled={!canUnlock} title={canUnlock ? 'Return to draft' : 'Nothing to unlock'}
                className={`${GHOST_BTN} disabled:opacity-40`}><Unlock className="w-3 h-3" /> Unlock</button>
            </div>
          </div>
          {isLocked && <NoticeBar tone="rose" emoji="🔒">Batch {matrix.batch?.status} छ — marks edit गर्न Unlock थिच्नुहोस्।</NoticeBar>}
          {/* Bulk fill bar — सबै student लाई एकैपटक */}
          <div className="px-3 py-2 bg-sky-50/70 border-b border-sky-100 flex gap-2 items-center flex-wrap text-[11px]">
            <span className="font-extrabold text-sky-700">⚡ सबैलाई एकैपटक:</span>
            {[1, 2, 3, 4].map(n => (
              <button key={n} onClick={() => fillAll(n)} disabled={isLocked} className={`w-8 h-8 rounded-xl text-[13px] font-extrabold border-2 transition-transform hover:scale-110 disabled:opacity-40 ${SCORE_BG[n]}`}>{n}</button>
            ))}
            <button onClick={clearAll} disabled={isLocked} className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl text-[10px] font-bold text-slate-500 disabled:opacity-40 flex items-center gap-1">✖ Clear all</button>
            <span className="text-slate-400 text-[10px]">Tip: cell मा number थिचे बस्छ, फेरि थिचे हट्छ · row मा 1-4 = पूरै row भर्ने</span>
          </div>
          {matrix.students.length === 0 ? (
            <EmptyState theme={THEMES.sky} emoji="👥" title="यो Class/Section मा active student छैनन्।"
              hint="Enrol students in this class to record their marks." />
          ) : (
          <div className="overflow-x-auto max-h-[60vh] overflow-y-auto">
            <table className="cute-table w-full text-[11px] min-w-[720px] border-collapse"><caption className="cute-caption">📋 Continuous Assessment</caption>
              <thead className="sticky top-0 z-10"><tr className="bg-gradient-to-r from-sky-500 via-indigo-500 to-violet-500 text-white">
                <th className="px-2 py-1.5 text-left text-[9px] uppercase tracking-wide sticky left-0 bg-sky-500 min-w-[170px]"># Student</th>
                {matrix.indicators.map(i => <th key={i.id} title={`${i.indicator_code} — ${i.indicator_name}`} className="px-1 py-1.5 text-center text-[9px] uppercase tracking-wide min-w-[132px]">{i.indicator_code}<span className="block font-normal normal-case opacity-85 max-w-[128px] truncate">{i.indicator_name}</span></th>)}
                <th className="px-2 py-1.5 text-center text-[9px] uppercase tracking-wide min-w-[90px]">Avg · Row</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {matrix.students.map((s: Student, idx: number) => {
                  const vals = matrix.indicators.map(i => scores[`${s.id}-${i.id}`]).filter(v => v !== undefined) as number[];
                  const avg = vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2) : '—';
                  const saved = (summary as any)[String(s.id)];
                  const rowDone = vals.length === matrix.indicators.length && matrix.indicators.length > 0;
                  return (
                    <tr key={s.id} className={`hover:bg-sky-50/50 ${rowDone ? 'bg-emerald-50/40' : ''}`}>
                      <td className="px-2 py-1.5 sticky left-0 bg-white border-r border-slate-200">
                        <span className="text-slate-300 text-[10px] w-5 inline-block">{idx + 1}</span>{' '}
                        <span className="font-semibold text-slate-700">{s.full_name}</span>{' '}
                        <span className="text-slate-400 text-[10px]">({s.roll_no || s.admission_no})</span>
                        {rowDone && <span className="ml-1 text-emerald-500 inline-block">✅</span>}
                      </td>
                      {matrix.indicators.map(i => {
                        const k = `${s.id}-${i.id}`;
                        const v = scores[k];
                        return (
                          <td key={i.id} className="px-1 py-1 text-center">
                            <div className="flex gap-0.5 justify-center">
                              {[1, 2, 3, 4].map(n => (
                                <button key={n} onClick={() => toggleCell(s.id, i.id, n)} disabled={isLocked}
                                  title={`${SCORE_LABEL[n]} — ${i.indicator_code}`}
                                  className={`w-7 h-7 rounded-lg text-[12px] font-extrabold border transition-all hover:scale-110 active:scale-95 disabled:opacity-40 disabled:hover:scale-100 ${v === n ? SCORE_BG[n] + ' ring-2 ring-offset-1 ring-slate-300 scale-105' : 'bg-white border-slate-200 text-slate-400 hover:border-slate-400'}`}>{n}</button>
                              ))}
                            </div>
                          </td>
                        );
                      })}
                      <td className="px-2 py-1 text-center">
                        <span className="font-extrabold text-[13px] text-sky-700">{saved?.average ?? avg}</span>
                        {saved?.level ? <span className="block text-[9px] font-semibold text-slate-500">{saved.level}</span> : null}
                        <span className="flex gap-0.5 justify-center mt-0.5">
                          {[3, 4].map(n => <button key={n} onClick={() => fillRow(s.id, n)} disabled={isLocked} title={`Row लाई ${n} भर्ने`} className="px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg text-[9px] font-bold text-slate-500 disabled:opacity-40">{n}⭢</button>)}
                          <button onClick={() => clearRow(s.id)} disabled={isLocked} title="Row खाली गर्ने" className="px-1.5 py-0.5 bg-white hover:bg-rose-50 border border-slate-200 rounded-lg text-[9px] font-bold text-slate-400 disabled:opacity-40">✖</button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          )}
          <div className="px-3 py-2 bg-slate-50/80 text-[10px] text-slate-500 flex gap-3 flex-wrap items-center border-t border-slate-100">
            {matrix.rubric.map(r => <span key={r.id} className="flex items-center gap-1"><span className="w-2 h-2 rounded-full inline-block" style={{ background: r.color }} /><b style={{ color: r.color }}>{r.score}</b> = {r.label}</span>)}
            <span className="flex-1" />
            <span className="font-bold text-slate-400">💾 Save थिचेपछि मात्र marks save हुन्छ</span>
          </div>
        </Panel>
      )}
    </div>
  );
}

/* ---------------- Progress (class/section अनुसार auto search) ---------------- */
function ProgressTab({ ayId, filters }: { ayId?: number; filters: any }) {
  const [q, setQ] = useState('');
  const [options, setOptions] = useState<Student[]>([]);
  const [studentId, setStudentId] = useState(0);
  const [data, setData] = useState<CASProgressResponse | null>(null);
  const [autoLoading, setAutoLoading] = useState(false);

  const search = async (override?: { q?: string; class_room?: number; section?: number }) => {
    if (!ayId) return;
    const qq = override?.q ?? q;
    const cls = override?.class_room ?? filters.class_room;
    const sec = override?.section ?? filters.section;
    const params: Record<string, any> = { academic_year: ayId, page_size: 50, is_active: true };
    if (qq) params.search = qq;
    if (cls) params.current_class = cls;
    if (sec) params.section = sec;
    setAutoLoading(true);
    try {
      const res = await students.list(params);
      setOptions(res.data.results || []);
      const list = res.data.results || [];
      if (list.length > 0 && !qq) {
        const first = studentId && list.some((s: Student) => s.id === studentId) ? studentId : list[0].id;
        load(first);
      }
    } finally { setAutoLoading(false); }
  };
  const load = async (id: number) => {
    setStudentId(id);
    const params: Record<string, any> = { student: id, academic_year: ayId };
    if (filters.term) params.term = filters.term;
    if (filters.subject) params.subject = filters.subject;
    try { const res = await casApi.progress(params); setData(res.data); }
    catch (e: any) { setData(null); }
  };
  useEffect(() => {
    if (!ayId) { setOptions([]); setData(null); setStudentId(0); return; }
    const t = setTimeout(() => { search({ q, class_room: filters.class_room, section: filters.section }); }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ayId, filters.class_room, filters.section, filters.term, filters.subject]);
  useEffect(() => {
    if (!ayId || !q) return;
    const t = setTimeout(() => { search(); }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <div className="animate-fadeIn space-y-3 expense-cute-page">
      <Panel>
        <div className="p-3 flex gap-2 items-center flex-wrap">
          <SearchInput value={q} onChange={setQ}
            placeholder="Search student… (Class/Section छान्नेबित्तिकै auto-list हुन्छ)" />
          <button onClick={() => search()} className={SOFT_BTN}><Search className="w-3.5 h-3.5" /> Search</button>
          {autoLoading && <span className="text-[10px] text-sky-600 font-extrabold flex items-center gap-1">⚡ auto…</span>}
        </div>
      </Panel>
      {options.length > 0 && (
        <Panel>
          <div className="px-3 py-2 bg-slate-50/60 border-b border-slate-100 flex items-center gap-1.5">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">👥 {options.length} students</span>
          </div>
          <div className="max-h-56 overflow-y-auto">
            {options.map(s => (
              <button key={s.id} onClick={() => load(s.id)}
                className={`w-full text-left px-3 py-2 text-[12px] border-b border-slate-50 last:border-0 flex items-center gap-2.5 transition-colors ${studentId === s.id ? 'bg-sky-50/80' : 'hover:bg-sky-50/40'}`}>
                <span className={`w-7 h-7 rounded-xl flex items-center justify-center text-[10px] font-bold text-white shrink-0 ${studentId === s.id ? 'bg-gradient-to-br from-sky-500 to-indigo-500' : 'bg-slate-200 text-slate-500'}`}>{(s.full_name || '?')[0]}</span>
                <b className="text-slate-700">{s.full_name}</b>
                <span className="text-[11px] text-slate-400">· {s.admission_no} · {s.roll_no}</span>
                {studentId === s.id && <span className="ml-auto text-sky-600">✅</span>}
              </button>
            ))}
          </div>
        </Panel>
      )}
      {data && (
        <Panel>
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-500 flex items-center justify-center text-white text-base font-extrabold shadow-md">{(data.full_name || '?')[0]}</span>
                <div>
                  <h3 className="font-extrabold text-[15px] text-slate-800">{data.full_name}</h3>
                  <p className="text-[11px] text-slate-500">Overall {data.overall.average ?? '—'} ({data.overall.percent ?? '—'}%) · {data.overall.level || '—'}</p>
                </div>
              </div>
              <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold capitalize flex items-center gap-1.5 ${BAND_STYLE[data.band]}`}>📈 {data.band || '—'}</span>
            </div>
            <div className="grid md:grid-cols-2 gap-2.5">
              {data.subjects.map(s => (
                <div key={s.subject_id} className={`border rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2 ${s.needs_support ? 'border-rose-200 bg-rose-50/50' : 'border-slate-100 bg-white/70'}`}>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${s.needs_support ? 'bg-rose-100' : 'bg-gradient-to-br from-sky-100 to-indigo-100'}`}>📖</span>
                    <div className="min-w-0">
                      <p className="font-bold text-[12px] text-slate-700 truncate">{s.subject_name}{s.needs_support && ' 💗'}</p>
                      <p className="text-[10px] text-slate-500">{s.level || '—'} · {s.percent ?? '—'}% · {s.count} indicators {s.remedial_used && <span className="text-rose-500 font-semibold">· remedial</span>}</p>
                    </div>
                  </div>
                  <span className="text-[13px] font-extrabold text-sky-700">{s.average ?? '—'}</span>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 flex items-center gap-1.5">📅 Attendance (display only, not converted to marks): {data.attendance ? `${data.attendance.present_days}/${data.attendance.total_days} (${data.attendance.pct}%)` : '—'}</p>
          </div>
        </Panel>
      )}
    </div>
  );
}

/* ---------------- Remedial ---------------- */
function RemedialTab({ ayId, filters, lookups }: { ayId?: number; filters: any; lookups: ReturnType<typeof useLookups> }) {
  const [rows, setRows] = useState<RemedialAssessment[]>([]);
  const [statusF, setStatusF] = useState('');
  const refresh = () => {
    if (!ayId) { setRows([]); return; }
    const params: Record<string, any> = { academic_year: ayId };
    if (filters.subject) params.subject = filters.subject;
    if (filters.term) params.term = filters.term;
    if (statusF) params.status = statusF;
    casApi.remedials.list(params).then(r => setRows(r.data.results || [])).catch(() => {});
  };
  useEffect(refresh, [ayId, filters.subject, filters.term, statusF]);
  const autoDetect = async () => {
    try {
      const payload: Record<string, any> = { academic_year: ayId };
      if (filters.term) payload.term = filters.term;
      if (filters.subject) payload.subject = filters.subject;
      const res = await casApi.autoDetectRemedial(payload);
      toast.success(`${res.data.detected} remedial case(s) detected (score = 1)`);
      refresh();
    } catch (e: any) { toast.error(e?.response?.data?.detail || 'Failed'); }
  };

  return (
    <div className="animate-fadeIn space-y-3 expense-cute-page">
      <Panel>
        <div className="p-3 flex gap-2 items-center flex-wrap">
          <div className="w-44">
            <label className={LABEL}>📌 Status</label>
            <select value={statusF} onChange={e => setStatusF(e.target.value)} className={INPUT}>
              <option value="">All status</option><option value="planned">Planned</option><option value="completed">Completed</option>
            </select>
          </div>
          <button onClick={autoDetect}
            className="px-4 py-2 bg-gradient-to-r from-rose-500 to-red-500 text-white rounded-xl text-[11px] font-bold shadow-md shadow-rose-200/50 hover:shadow-lg transition-all flex items-center gap-1.5">
            <Wand2 className="w-3.5 h-3.5" /> Auto-detect score = 1
          </button>
          <span className="text-[10px] text-slate-400 font-semibold">Original 1 → remedial activity → re-assess → final score auto-updates everywhere.</span>
        </div>
      </Panel>

      <Panel>
        {rows.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji="💗" title="No remedial cases found"
            hint="Run “Auto-detect score = 1” to find students who need remedial support." />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Continuous Assessment</caption>
              <thead className="border-0 bg-transparent">
                <tr>
                  <Th>Student</Th>
                  <Th>Indicator</Th>
                  <Th>Orig</Th>
                  <Th className="hidden lg:table-cell">Activity</Th>
                  <Th className="hidden sm:table-cell">मिति (BS)</Th>
                  <Th>Final</Th>
                  <Th>Status</Th>
                  <Th align="right" />
                </tr>
              </thead>
              <tbody>
                {rows.map(r => <RemedialRow key={r.id} row={r} refresh={refresh} />)}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function RemedialRow({ row, refresh }: { row: RemedialAssessment; refresh: () => void }) {
  const [open, setOpen] = useState(false);
  const [score, setScore] = useState(row.remedial_score ?? 3);
  const [activity, setActivity] = useState(row.activity || '');
  const [remDateBs, setRemDateBs] = useState(row.remedial_date_bs || getTodayBs());
  const complete = async () => {
    const ad = remDateBs ? bsToAd(remDateBs) : '';
    if (!ad) { toast.error('Remedial मिति (BS) छान्नुहोस्'); return; }
    try { await casApi.completeRemedial(row.id, { remedial_score: score, activity, remedial_date: ad, remedial_date_bs: remDateBs }); toast.success('Remedial completed'); setOpen(false); refresh(); }
    catch (e: any) { toast.error(e?.response?.data?.detail || 'Failed'); }
  };
  return (
    <>
      <Tr theme={THEMES.sky}>
        <td className="px-3 py-2.5">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-100 to-amber-100 flex items-center justify-center text-xs font-extrabold text-rose-600 shrink-0">
              {(row.student_name || '?')[0]}
            </span>
            <span className="font-bold text-slate-700 text-[13px] truncate">{row.student_name}</span>
          </div>
        </td>
        <td className="px-3 py-2.5">
          <span className="font-mono text-[11px] px-2 py-0.5 bg-sky-50 rounded-md text-sky-700 font-bold">{row.indicator_code}</span>
          <span className="text-xs text-slate-500 ml-1.5">{row.indicator_name}</span>
        </td>
        <td className="px-3 py-2.5"><span className="inline-flex px-2 py-0.5 rounded-lg bg-rose-50 text-rose-600 text-[11px] font-bold">{row.original_score}</span></td>
        <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell max-w-xs truncate">{row.activity || '—'}</td>
        <td className="px-3 py-2.5 text-xs text-slate-500 hidden sm:table-cell">{row.remedial_date_bs ? formatBsDisplay(row.remedial_date_bs) : '—'}</td>
        <td className="px-3 py-2.5 text-sm font-extrabold text-sky-700">{row.final_score ?? '—'}</td>
        <td className="px-3 py-2.5">
          <Badge tone={row.status === 'completed' ? 'emerald' : 'amber'}>
            {row.status === 'completed' ? '✅' : '⏳'} {row.status}
          </Badge>
        </td>
        <td className="px-3 py-2.5">
          {row.status !== 'completed' && (
            <button onClick={() => setOpen(!open)}
              className="px-3 py-1.5 text-[11px] font-bold text-sky-600 hover:bg-sky-50 rounded-xl transition-colors">✅ Complete</button>
          )}
        </td>
      </Tr>
      {open && (
        <tr><td colSpan={8} className="bg-sky-50/60 px-3 py-3">
          <div className="flex gap-2 items-end flex-wrap">
            <div className="w-56"><Field label="Activity"><input value={activity} onChange={e => setActivity(e.target.value)} placeholder="e.g. Addition Practice" className={INPUT} /></Field></div>
            <div className="w-44"><NepaliDateField value={remDateBs} onChange={setRemDateBs} label="Remedial मिति (BS)" /></div>
            <div className="w-52"><Field label="New score">
              <select value={score} onChange={e => setScore(Number(e.target.value))} className={INPUT}>
                {[1, 2, 3, 4].map(n => <option key={n} value={n}>{SCORE_LABEL[n]}</option>)}
              </select></Field></div>
            <button onClick={complete}
              className="px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-xl text-[11px] font-bold shadow-md shadow-emerald-200/50 hover:shadow-lg transition-all flex items-center gap-1.5">
              <Save className="w-3.5 h-3.5" /> Save final score
            </button>
          </div>
        </td></tr>
      )}
    </>
  );
}

/* ---------------- Reports (class/section अनुसार auto report) ---------------- */
function ReportsTab({ ayId, filters, lookups }: { ayId?: number; filters: any; lookups: ReturnType<typeof useLookups> }) {
  const [data, setData] = useState<CASClassReportResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const hasSelection = filters.class_room > 0;

  const load = async (manual = true) => {
    if (!ayId || !hasSelection) { if (manual) toast.error('Class छान्नुहोस्'); return; }
    setLoading(true);
    try {
      const params: Record<string, any> = { academic_year: ayId, class_room: filters.class_room };
      if (filters.section) params.section = filters.section;
      if (filters.term) params.term = filters.term;
      if (filters.subject) params.subject = filters.subject;
      const res = await casApi.classReport(params);
      setData(res.data);
    } catch (e: any) { if (manual) toast.error(e?.response?.data?.detail || 'Report failed'); }
    setLoading(false);
  };
  useEffect(() => {
    if (!ayId || !hasSelection) { setData(null); return; }
    const t = setTimeout(() => { load(false); }, 500);
    return () => clearTimeout(t);
  }, [ayId, filters.class_room, filters.section, filters.term, filters.subject, hasSelection]);

  const exportCsv = () => {
    if (!data) return;
    const head = ['Rank', 'Student', 'Admission', 'Roll', 'Average', 'Percent', 'Level'];
    const lines = data.students.map(s => [s.rank ?? '', s.full_name, s.admission_no, s.roll_no, s.overall.average ?? '', s.overall.percent ?? '', s.overall.level]);
    const csv = [head, ...lines].map(r => r.map(c => `"${c}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const tn = (lookups.terms.find(t => t.id === filters.term)?.name || 'all-terms').replace(/\s+/g, '-');
    const cn = (lookups.classRooms.find(c => c.id === filters.class_room)?.name || 'class').replace(/\s+/g, '-');
    a.download = `cas_report_${cn}_${tn}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    toast.success('CSV exported');
  };

  if (!hasSelection) {
    return (
      <Panel>
        <EmptyState theme={THEMES.sky} emoji="🗒️" title="Select a Class"
          hint="माथिको Class फिल्टर छानेपछि report auto-generate हुन्छ — Section, Subject र Term optional हुन्।" />
      </Panel>
    );
  }

  const className = lookups.classRooms.find(c => c.id === filters.class_room)?.name || '';
  const termObj = lookups.terms.find(t => t.id === filters.term);
  const termName = termObj?.name || '';
  const termRange = termObj && (termObj.start_date_bs || termObj.end_date_bs)
    ? `${termObj.start_date_bs ? formatBsDisplay(termObj.start_date_bs) : '—'} → ${termObj.end_date_bs ? formatBsDisplay(termObj.end_date_bs) : '—'}`
    : '';

  return (
    <div className="animate-fadeIn space-y-3 expense-cute-page">
      <Panel>
        <div className="p-3 flex gap-2 items-center flex-wrap">
          <button onClick={() => load(true)} disabled={loading}
            className="px-4 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl text-[11px] font-bold shadow-md shadow-sky-200/50 hover:shadow-lg transition-all disabled:opacity-50 flex items-center gap-1.5">
            <RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> {loading ? 'Generating…' : '↻ Refresh'}
          </button>
          <Badge tone="sky">⚡ Auto-report ON</Badge>
          {data && <>
            <span className="text-[11px] text-slate-500 flex items-center gap-1.5">👥 {data.total} students · pass rate <b className="text-emerald-600">{data.pass_rate}%</b></span>
            <span className="flex-1" />
            <button onClick={exportCsv} className={GHOST_BTN}><FileDown className="w-3.5 h-3.5" /> Export CSV</button>
            <button onClick={() => window.print()} className="px-3 py-2 bg-slate-800 text-white rounded-xl text-[11px] font-bold hover:bg-slate-900 transition-all flex items-center gap-1.5"><Printer className="w-3.5 h-3.5" /> Print</button>
          </>}
        </div>
      </Panel>
      {data && (
        <Panel>
          <div className="text-center py-4 border-b-2 border-double border-slate-300 bg-gradient-to-r from-sky-50/60 to-indigo-50/40 print:bg-white">
            <div className="flex items-center justify-center gap-2.5">
              <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center text-white shadow-md">🗒️</span>
              <div className="text-left">
                <h2 className="font-extrabold text-[15px] text-slate-800 leading-tight">CONTINUOUS ASSESSMENT REPORT</h2>
                <p className="text-[11px] text-slate-500">{className} · {termName}{termRange ? ` · 📅 ${termRange}` : ''}</p>
              </div>
            </div>
          </div>
          {loading && <LoadingState label="Report generate हुँदैछ…" />}
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-[11px]"><caption className="cute-caption">📋 Continuous Assessment</caption>
              <thead><tr className="bg-gradient-to-r from-sky-500 via-indigo-500 to-violet-500 text-white text-[9px] uppercase tracking-wide">
                <th className="px-2 py-1.5">#</th><th className="px-2 py-1.5 text-left">Student</th>
                <th className="px-2 py-1.5 text-center">Avg</th><th className="px-2 py-1.5 text-center">%</th>
                <th className="px-2 py-1.5 text-center">Level</th><th className="px-2 py-1.5 text-left">Subjects</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.students.map(s => (
                  <tr key={s.student_id} className="hover:bg-sky-50/50">
                    <td className="px-2 py-1.5 text-center text-slate-400">{s.rank ?? '—'}</td>
                    <td className="px-2 py-1.5 font-semibold text-slate-700">{s.full_name} <span className="text-slate-400 font-normal">({s.roll_no || s.admission_no})</span></td>
                    <td className="px-2 py-1.5 text-center font-extrabold text-sky-700">{s.overall.average ?? '—'}</td>
                    <td className="px-2 py-1.5 text-center">{s.overall.percent ?? '—'}</td>
                    <td className="px-2 py-1.5 text-center"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${BAND_STYLE[s.band]}`}>{s.overall.level || '—'}</span></td>
                    <td className="px-2 py-1.5 text-slate-500 text-[10px]">{s.subjects.map(x => `${x.subject_name}: ${x.average ?? '—'}`).join(' · ') || '—'}</td>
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
