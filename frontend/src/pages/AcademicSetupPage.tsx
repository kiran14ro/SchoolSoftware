import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { academicYears as academicYearsApi, classrooms as classroomsApi, sections as sectionsApi, schoolSetup, examApi } from '../api';
import type { AcademicYear, ClassRoom, Section, StudentType, StudentGroup, StudentSubtype, StudentCaste, StudentHobby, GuardianRelation, GuardianGroup, Faculty, Level, Program, DocumentName, Grade, Division } from '../types';
import toast from 'react-hot-toast';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import { adToBs, bsToAd } from '../utils/nepaliDate';
import {
  THEMES, Theme, themeInputCls, PageHeader, NoticeBar, SearchInput, Chips,
  Panel, SectionTitle, Th, Tr, LoadingState, EmptyState, Badge,
  AddButton, RowActions, Field, ToggleRow, GroupLabel, Modal, ModalFooter,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

type Tab = 'academic-years' | 'classrooms' | 'sections'
  | 'faculty' | 'level' | 'program'
  | 'student-type' | 'group' | 'subtype' | 'caste' | 'hobby'
  | 'guardian-relation' | 'guardian-group' | 'document-name'
  | 'grade' | 'division';

const TABS: { key: Tab; label: string; icon: string; desc: string }[] = [
  { key: 'academic-years', label: 'Academic Years', icon: '📅', desc: 'Manage academic year periods' },
  { key: 'classrooms', label: 'Classrooms', icon: '🏛️', desc: 'Configure classes & grades' },
  { key: 'sections', label: 'Sections', icon: '📋', desc: 'Manage class sections' },
  { key: 'grade', label: 'Grades', icon: '🏅', desc: 'Letter grades (A+, A, B+)' },
  { key: 'division', label: 'Divisions', icon: '🏆', desc: 'Result divisions (Distinction, First)' },
  { key: 'faculty', label: 'Faculty', icon: '👨‍🏫', desc: 'Faculty types' },
  { key: 'level', label: 'Levels', icon: '📊', desc: 'Education levels' },
  { key: 'program', label: 'Programs', icon: '📚', desc: 'Academic programs' },
  { key: 'student-type', label: 'Student Type', icon: '🧑‍🎓', desc: 'Student categories' },
  { key: 'group', label: 'Groups', icon: '👥', desc: 'Student groups' },
  { key: 'subtype', label: 'Subtypes', icon: '🔖', desc: 'Student subtypes' },
  { key: 'caste', label: 'Castes', icon: '🏳️', desc: 'Caste categories' },
  { key: 'hobby', label: 'Hobbies', icon: '🎯', desc: 'Student hobbies' },
  { key: 'guardian-relation', label: 'Guardian Rel.', icon: '👪', desc: 'Guardian relations' },
  { key: 'guardian-group', label: 'Guardian Group', icon: '🏘️', desc: 'Guardian grouping' },
  { key: 'document-name', label: 'Documents', icon: '📄', desc: 'Document types' },
];

const simpleConfigs: { key: Tab; label: string; icon: string; desc: string }[] = [
  { key: 'faculty', label: 'Faculty', icon: '👨‍🏫', desc: 'Faculty types' },
  { key: 'level', label: 'Levels', icon: '📊', desc: 'Education levels' },
  { key: 'program', label: 'Programs', icon: '📚', desc: 'Academic programs' },
  { key: 'student-type', label: 'Student Type', icon: '🧑‍🎓', desc: 'Student categories' },
  { key: 'group', label: 'Groups', icon: '👥', desc: 'Student groups' },
  { key: 'subtype', label: 'Subtypes', icon: '🔖', desc: 'Student subtypes' },
  { key: 'caste', label: 'Castes', icon: '🏳️', desc: 'Caste categories' },
  { key: 'hobby', label: 'Hobbies', icon: '🎯', desc: 'Student hobbies' },
  { key: 'guardian-relation', label: 'Guardian Relation', icon: '🔗', desc: 'Relation to guardian' },
  { key: 'document-name', label: 'Document Name', icon: '📄', desc: 'Document types' },
];

const NAV_GROUPS: { label: string; keys: Tab[] }[] = [
  { label: 'Core Setup', keys: ['academic-years', 'classrooms', 'sections'] },
  { label: 'Results', keys: ['grade', 'division'] },
  {
    label: 'References',
    keys: ['faculty', 'level', 'program', 'student-type', 'group', 'subtype', 'caste', 'hobby', 'guardian-relation', 'guardian-group', 'document-name'],
  },
];

/* Sample rows for the tabs that don't use SimpleRefTab. Every row is posted
   through the normal REST endpoint, so a seeded record is indistinguishable
   from one typed in by hand — it lives in the database and survives reloads. */
const ACADEMIC_YEAR_SEED = [
  // Match the school's existing "YYYY/YYYY" session names so a click never
  // creates a near-duplicate of a year that is already configured.
  { name: '2083/2084', start_date: '2026-04-14', end_date: '2027-04-13', start_date_bs: '2083-01-01', end_date_bs: '2083-12-30', is_current: true },
  { name: '2082/2083', start_date: '2025-04-14', end_date: '2026-04-13', start_date_bs: '2082-01-01', end_date_bs: '2082-12-30', is_current: false },
  { name: '2081/2082', start_date: '2024-04-13', end_date: '2025-04-13', start_date_bs: '2081-01-01', end_date_bs: '2081-12-30', is_current: false },
  { name: '2080/2081', start_date: '2023-04-14', end_date: '2024-04-12', start_date_bs: '2080-01-01', end_date_bs: '2080-12-30', is_current: false },
  { name: '2079/2080', start_date: '2022-04-14', end_date: '2023-04-13', start_date_bs: '2079-01-01', end_date_bs: '2079-12-30', is_current: false },
];
const CLASSROOM_SEED = [
  { name: 'Nursery' }, { name: 'LKG' }, { name: 'UKG' },
  { name: 'One' }, { name: 'Two' }, { name: 'Three' }, { name: 'Four' }, { name: 'Five' },
  { name: 'Six' }, { name: 'Seven' }, { name: 'Eight' }, { name: 'Nine' }, { name: 'Ten' },
  { name: 'Eleven' }, { name: 'Twelve' },
];
const SECTION_LETTERS = ['A', 'B', 'C', 'D'];
const GRADE_SEED = [
  { name: 'A+', min_percentage: 80, max_percentage: 100, grade_point: 4.0, description: 'Outstanding' },
  { name: 'A', min_percentage: 70, max_percentage: 79, grade_point: 3.6, description: 'Excellent' },
  { name: 'B+', min_percentage: 60, max_percentage: 69, grade_point: 3.2, description: 'Very Good' },
  { name: 'B', min_percentage: 50, max_percentage: 59, grade_point: 2.8, description: 'Good' },
  { name: 'C+', min_percentage: 40, max_percentage: 49, grade_point: 2.4, description: 'Above Average' },
  { name: 'C', min_percentage: 35, max_percentage: 39, grade_point: 2.0, description: 'Average' },
  { name: 'D', min_percentage: 25, max_percentage: 34, grade_point: 1.6, description: 'Marginal Pass' },
  { name: 'E', min_percentage: 10, max_percentage: 24, grade_point: 0.8, description: 'Needs Improvement' },
  { name: 'F', min_percentage: 0, max_percentage: 9, grade_point: 0.0, description: 'Fail' },
];
const DIVISION_SEED = [
  { name: 'Distinction', min_percentage: 80, max_percentage: 100, description: '80% and above' },
  { name: 'First Division', min_percentage: 60, max_percentage: 79, description: '60% – 79%' },
  { name: 'Second Division', min_percentage: 45, max_percentage: 59, description: '45% – 59%' },
  { name: 'Third Division', min_percentage: 32, max_percentage: 44, description: '32% – 44%' },
  { name: 'Pass Division', min_percentage: 20, max_percentage: 31, description: '20% – 31%' },
];
const GUARDIAN_GROUP_SEED = [
  { name: 'Local Guardian', remarks: 'Guardians living in the local area' },
  { name: 'NRN Guardian', remarks: 'Guardians living abroad' },
  { name: 'Relative Guardian', remarks: 'A relative acting as guardian' },
  { name: 'Community Guardian', remarks: 'Community-based guardian' },
  { name: 'Emergency Contact', remarks: 'Primary emergency contact' },
];

export default function AcademicSetupPage() {
  const { currentYear, refresh: refreshContext } = useActiveAcademicYear();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>(
    () => (TABS.find(t => t.key === params.get('tab'))?.key as Tab) || 'academic-years'
  );

  // Keep the selected tab in the URL so a reload, a shared link or the back
  // button all land on the same tab.
  const selectTab = useCallback((key: string) => {
    setTab(key as Tab);
    setParams(prev => {
      const next = new URLSearchParams(prev);
      next.set('tab', key);
      return next;
    }, { replace: true });
  }, [setParams]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [classRoomList, setClassRoomList] = useState<ClassRoom[]>([]);
  const [sectionList, setSectionList] = useState<Section[]>([]);
  const [allClassRooms, setAllClassRooms] = useState<ClassRoom[]>([]);
  const [loading, setLoading] = useState(true);

  const [faculties, setFaculties] = useState<Faculty[]>([]);
  const [levels, setLevels] = useState<Level[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [studentTypes, setStudentTypes] = useState<StudentType[]>([]);
  const [groups, setGroups] = useState<StudentGroup[]>([]);
  const [subtypes, setSubtypes] = useState<StudentSubtype[]>([]);
  const [castes, setCastes] = useState<StudentCaste[]>([]);
  const [hobbies, setHobbies] = useState<StudentHobby[]>([]);
  const [guardianRelations, setGuardianRelations] = useState<GuardianRelation[]>([]);
  const [guardianGroups, setGuardianGroups] = useState<GuardianGroup[]>([]);
  const [documentNames, setDocumentNames] = useState<DocumentName[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [divisions, setDivisions] = useState<Division[]>([]);

  const loadList = useCallback((setter: React.Dispatch<React.SetStateAction<any[]>>, apiMethod: any) => {
    apiMethod.list().then((r: any) => setter(r.data.results || [])).catch(() => {});
  }, []);

  useEffect(() => { loadData(); }, []);

  const loadData = () => {
    setLoading(true);
    Promise.all([
      academicYearsApi.list().catch(() => ({ data: { results: [] } })),
      classroomsApi.list().catch(() => ({ data: { results: [] } })),
      sectionsApi.list({ page_size: 500 }).catch(() => ({ data: { results: [] } })),
    ]).then(([yr, cl, sec]) => {
      setYears(yr.data.results || []);
      setClassRoomList(cl.data.results || []);
      setAllClassRooms(cl.data.results || []);
      setSectionList(sec.data.results || []);
      refreshContext();
    }).finally(() => setLoading(false));

    loadList(setFaculties, schoolSetup.faculties);
    loadList(setLevels, schoolSetup.levels);
    loadList(setPrograms, schoolSetup.programs);
    loadList(setStudentTypes, schoolSetup.studentTypes);
    loadList(setGroups, schoolSetup.groups);
    loadList(setSubtypes, schoolSetup.subtypes);
    loadList(setCastes, schoolSetup.castes);
    loadList(setHobbies, schoolSetup.hobbies);
    loadList(setGuardianRelations, schoolSetup.guardianRelations);
    loadList(setGuardianGroups, schoolSetup.guardianGroups);
    loadList(setDocumentNames, schoolSetup.documentNames);
    loadList(setGrades, examApi.grades);
    loadList(setDivisions, examApi.divisions);
  };

  const simpleApis: Record<string, { list: any; create: any; update: any; delete: any }> = {
    'faculty': schoolSetup.faculties,
    'level': schoolSetup.levels,
    'program': schoolSetup.programs,
    'student-type': schoolSetup.studentTypes,
    'group': schoolSetup.groups,
    'subtype': schoolSetup.subtypes,
    'caste': schoolSetup.castes,
    'hobby': schoolSetup.hobbies,
    'guardian-relation': schoolSetup.guardianRelations,
    'document-name': schoolSetup.documentNames,
  };

  const refreshers: Record<string, () => void> = {
    'faculty': () => loadList(setFaculties, schoolSetup.faculties),
    'level': () => loadList(setLevels, schoolSetup.levels),
    'program': () => loadList(setPrograms, schoolSetup.programs),
    'student-type': () => loadList(setStudentTypes, schoolSetup.studentTypes),
    'group': () => loadList(setGroups, schoolSetup.groups),
    'subtype': () => loadList(setSubtypes, schoolSetup.subtypes),
    'caste': () => loadList(setCastes, schoolSetup.castes),
    'hobby': () => loadList(setHobbies, schoolSetup.hobbies),
    'guardian-relation': () => loadList(setGuardianRelations, schoolSetup.guardianRelations),
    'document-name': () => loadList(setDocumentNames, schoolSetup.documentNames),
  };

  const listMap: Record<string, { id: number; name: string }[]> = {
    'faculty': faculties,
    'level': levels,
    'program': programs,
    'student-type': studentTypes,
    'group': groups,
    'subtype': subtypes,
    'caste': castes,
    'hobby': hobbies,
    'guardian-relation': guardianRelations,
    'document-name': documentNames,
  };

  const seedDataMap: Record<string, { name: string }[]> = {
    'faculty': [
      { name: 'Science' }, { name: 'Management' }, { name: 'Humanities' }, { name: 'Education' }, { name: 'Law' },
    ],
    'level': [
      { name: 'Primary (1-5)' }, { name: 'Lower Secondary (6-8)' }, { name: 'Secondary (9-10)' }, { name: 'Higher Secondary (11-12)' },
    ],
    'program': [
      { name: 'NEB' }, { name: 'CTEVT' }, { name: 'TU' }, { name: 'KU' }, { name: 'PU' },
    ],
    'student-type': [
      { name: 'Day Scholar' }, { name: 'Hostel Boarder' }, { name: 'Scholarship' }, { name: 'Partial Scholarship' },
    ],
    'group': [
      { name: 'General' }, { name: 'STEM' }, { name: 'Commerce' }, { name: 'Arts' },
    ],
    'subtype': [
      { name: 'Regular' }, { name: 'Management Quota' }, { name: 'Migration' }, { name: 'Re-admission' },
    ],
    'caste': [
      { name: 'Brahmin' }, { name: 'Chhetri' }, { name: 'Newar' }, { name: 'Tharu' }, { name: 'Gurung' }, { name: 'Tamang' }, { name: 'Magar' }, { name: 'Dalit' }, { name: 'Others' },
    ],
    'hobby': [
      { name: 'Sports' }, { name: 'Music' }, { name: 'Dance' }, { name: 'Painting' }, { name: 'Photography' }, { name: 'Debate' }, { name: 'Reading' }, { name: 'Coding' },
    ],
    'guardian-relation': [
      { name: 'Father' }, { name: 'Mother' }, { name: 'Grandfather' }, { name: 'Grandmother' }, { name: 'Uncle' }, { name: 'Aunt' }, { name: 'Brother' }, { name: 'Sister' }, { name: 'Guardian' },
    ],
    'document-name': [
      { name: 'Birth Certificate' }, { name: 'Citizenship' }, { name: 'Migration Certificate' }, { name: 'Character Certificate' }, { name: 'Transcript' }, { name: 'Photos' },
    ],
  };

  const getCounts = () => ({
    years: years.length,
    currentYears: years.filter(y => y.is_current).length,
    classrooms: classRoomList.length,
    sections: sectionList.length,
  });
  const counts = getCounts();
  const configuredSimple = simpleConfigs.filter(c => (listMap[c.key] || []).length > 0).length;
  const configured = counts.years > 0 && counts.classrooms > 0 && counts.sections > 0;

  const tabCounts: Record<string, number> = {
    'academic-years': years.length,
    'classrooms': classRoomList.length,
    'sections': sectionList.length,
    'grade': grades.length,
    'division': divisions.length,
    'faculty': faculties.length,
    'level': levels.length,
    'program': programs.length,
    'student-type': studentTypes.length,
    'group': groups.length,
    'subtype': subtypes.length,
    'caste': castes.length,
    'hobby': hobbies.length,
    'guardian-relation': guardianRelations.length,
    'guardian-group': guardianGroups.length,
    'document-name': documentNames.length,
  };

  return (
    <div className="animate-fadeIn space-y-3.5 academic-setup-page">
      <PageHeader theme={theme} dense emoji="🎓" title="Academic Setup"
        subtitle={currentYear
          ? `Academic Year ${currentYear.name} · classes, sections, grades & references`
          : 'Classes, sections, grades & academic references — all in one happy place 💙'}
        badge={{ emoji: '👑', value: currentYear?.name || 'No session', label: 'Session' }} />

      {!configured && (
        <NoticeBar tone="amber" emoji="🛠️">
          Setup pending — add at least one academic year, classroom and section to finish the basics 🛠️
        </NoticeBar>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[250px_minmax(0,1fr)] gap-3.5 items-start">
        {/* Settings sidebar navigation */}
        <nav className="bg-white rounded-3xl border border-slate-100 shadow-sm p-2.5 lg:sticky lg:top-20">
          <div className="mb-2 p-3 rounded-2xl bg-gradient-to-br from-sky-500 via-indigo-500 to-violet-500 text-white shadow-lg shadow-sky-200/40">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center text-lg shrink-0">🎓</span>
              <div className="min-w-0">
                <p className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-white/70">Current Session</p>
                <p className="text-sm font-bold truncate">{currentYear?.name || 'No session yet'}</p>
              </div>
            </div>
          </div>

          {NAV_GROUPS.map(g => (
            <div key={g.label} className="mb-1.5 last:mb-0">
              <p className="flex items-center justify-between px-3 pt-2.5 pb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                <span>{g.label}</span>
                {g.label === 'References' && (
                  <span className="text-sky-500">{configuredSimple}/{simpleConfigs.length}</span>
                )}
              </p>
              <div className="flex flex-wrap gap-1.5 lg:flex-col lg:gap-1">
                {g.keys.map(key => {
                  const t = TABS.find(x => x.key === key)!;
                  const on = tab === key;
                  return (
                    <button key={key} onClick={() => selectTab(key)} title={t.desc}
                      className={`grow min-w-[45%] sm:min-w-[30%] lg:w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-bold transition-all text-left ${
                        on ? 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-md shadow-sky-200/40'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-800'}`}>
                      <span className="text-sm leading-none">{t.icon}</span>
                      <span className="flex-1 truncate">{t.label}</span>
                      <span className={`text-[10px] font-black px-1.5 py-0.5 rounded-md leading-none ${
                        on ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-500'}`}>
                        {tabCounts[key]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Tab content */}
        <div className="min-w-0">
          {loading ? (
            <Panel><LoadingState theme={theme} label="Loading academic data…" /></Panel>
          ) : (
            <>
              {tab === 'academic-years' && <AcademicYearsTab years={years} onRefresh={loadData} />}
              {tab === 'classrooms' && <ClassroomsTab classrooms={classRoomList} onRefresh={loadData} />}
              {tab === 'sections' && <SectionsTab sections={sectionList} allClassRooms={allClassRooms} onRefresh={loadData} />}
              {tab === 'grade' && <GradeTab grades={grades} onRefresh={() => loadList(setGrades, examApi.grades)} />}
              {tab === 'division' && <DivisionTab divisions={divisions} onRefresh={() => loadList(setDivisions, examApi.divisions)} />}

              {simpleConfigs.map(c => tab === c.key && (
                <SimpleRefTab
                  key={c.key}
                  label={c.label}
                  icon={c.icon}
                  description={c.desc}
                  api={simpleApis[c.key]}
                  items={listMap[c.key] || []}
                  onRefresh={refreshers[c.key]}
                  seedData={seedDataMap[c.key]}
                />
              ))}

              {tab === 'guardian-group' && <GuardianGroupCrudTab items={guardianGroups} onRefresh={() => loadList(setGuardianGroups, schoolSetup.guardianGroups)} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ==============================
   ACADEMIC YEARS TAB
   ============================== */
function AcademicYearsTab({ years, onRefresh }: { years: AcademicYear[]; onRefresh: () => void }) {
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', start_date: '', start_date_bs: '', end_date: '', end_date_bs: '', is_current: false });
  const [editing, setEditing] = useState<number | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', start_date: '', start_date_bs: '', end_date: '', end_date_bs: '', is_current: false });
    setShowModal(true);
  };

  const openEdit = (yr: AcademicYear) => {
    const startAd = yr.start_date || (yr.start_date_bs ? bsToAd(yr.start_date_bs) : '');
    const endAd = yr.end_date || (yr.end_date_bs ? bsToAd(yr.end_date_bs) : '');
    setEditing(yr.id);
    setForm({
      name: yr.name,
      start_date: startAd,
      start_date_bs: startAd ? adToBs(startAd) : '',
      end_date: endAd,
      end_date_bs: endAd ? adToBs(endAd) : '',
      is_current: yr.is_current,
    });
    setShowModal(true);
  };

  const updateAdDate = (field: 'start_date' | 'end_date', value: string) => {
    const bsField = field === 'start_date' ? 'start_date_bs' : 'end_date_bs';
    setForm(f => ({ ...f, [field]: value, [bsField]: value ? adToBs(value) : '' }));
  };

  const confirmDelete = (id: number, name: string) => {
    setDeleteTarget({ id, name });
    setShowDeleteConfirm(true);
  };

  const handleDelete = async (id: number) => {
    await academicYearsApi.delete(id);
    toast.success('Deleted');
    onRefresh();
    setShowDeleteConfirm(false);
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) { toast.error('Name is required'); return; }
    if (!form.start_date || !form.end_date) { toast.error('Both dates are required'); return; }
    setSaving(true);
    try {
      // The AD dates are the source of truth. The BS values shown below them
      // are derived automatically for preview, and the API keeps both sides in
      // sync when the year is saved.
      const payload = {
        name: form.name.trim(),
        start_date: form.start_date,
        end_date: form.end_date,
        start_date_bs: form.start_date_bs,
        end_date_bs: form.end_date_bs,
        is_current: form.is_current,
      };
      if (editing) {
        await academicYearsApi.update(editing, payload);
        toast.success('Academic year updated');
      } else {
        await academicYearsApi.create(payload);
        toast.success('Academic year created');
      }
      setShowModal(false);
      setEditing(null);
      setForm({ name: '', start_date: '', start_date_bs: '', end_date: '', end_date_bs: '', is_current: false });
      onRefresh();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to save'); }
    finally { setSaving(false); }
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <SectionTitle emoji="📅" title="Academic Years"
        sub={`${years.length} year(s) — set the active session`}
        right={
          <div className="flex items-center gap-2">
            <SeedButton seedData={ACADEMIC_YEAR_SEED} existing={years} api={academicYearsApi}
              onRefresh={onRefresh} label="academic year" />
            <AddButton theme={theme} onClick={openCreate} label="Add Academic Year" />
          </div>
        } />

      <Panel>
        {years.length === 0 ? (
          <EmptyState theme={theme} emoji="📅" title="No academic years yet"
            hint="Create your first academic year to begin the school session."
            actionLabel="Add Academic Year" onAction={openCreate} />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Academic Setup</caption>
              <thead>
                <tr className="cute-thead border-b border-slate-100 bg-slate-50/60">
                  <Th>🎓 Session</Th>
                  <Th>📅 Period</Th>
                  <Th align="right">⚙️ Actions</Th>
                </tr>
              </thead>
              <tbody>
                {years.map((yr) => (
                  <Tr key={yr.id} theme={theme}>
                    <td className="px-3 py-3.5">
                      <div className="flex items-center gap-3">
                        <span className={`w-10 h-10 rounded-2xl flex items-center justify-center text-sm font-bold text-white shadow-md ring-2 ring-white shrink-0 ${yr.is_current ? 'bg-gradient-to-br from-amber-400 to-orange-500' : 'bg-gradient-to-br from-sky-500 to-indigo-500'}`}>
                          {yr.name.charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-700 truncate flex items-center gap-1.5">
                            {yr.name}
                            {yr.is_current && <span title="Active session">👑</span>}
                          </p>
                          <p className={`text-[11px] font-semibold truncate ${yr.is_current ? 'text-amber-600' : 'text-slate-400'}`}>
                            {yr.is_current ? 'Active session' : 'Archived session'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="flex flex-col gap-1 items-start">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-100 whitespace-nowrap">
                          📅 {yr.start_date_bs || yr.start_date} → {yr.end_date_bs || yr.end_date}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400 whitespace-nowrap">
                          🗓️ {yr.start_date} → {yr.end_date}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <RowActions
                        onEdit={() => openEdit(yr)}
                        onDelete={() => confirmDelete(yr.id, yr.name)} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {showModal && (
        <Modal theme={theme} wide emoji={editing ? '✏️' : '📅'}
          title={editing ? 'Edit Academic Year' : 'Add Academic Year'}
          subtitle={editing ? 'Update the session dates' : 'Create a new academic session'}
          onClose={() => { setShowModal(false); setEditing(null); }}
          footer={
            <ModalFooter theme={theme} onCancel={() => { setShowModal(false); setEditing(null); }}
              onSubmit={handleSubmit} saving={saving} submitLabel={editing ? 'Update' : 'Create'} />
          }>
          <div className="space-y-4">
            <Field label="Year Name" required hint="e.g. 2082-2083">
              <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                className={inp} placeholder="e.g. 2082-2083" />
            </Field>
            <div className="space-y-2">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Date Range (AD)</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Start Date (AD)" required hint="Gregorian calendar">
                  <input type="date" value={form.start_date}
                    onChange={e => updateAdDate('start_date', e.target.value)}
                    className={inp} required />
                </Field>
                <Field label="End Date (AD)" required hint="Gregorian calendar">
                  <input type="date" value={form.end_date}
                    onChange={e => updateAdDate('end_date', e.target.value)}
                    className={inp} required />
                </Field>
              </div>
            </div>
            <div className="rounded-2xl bg-sky-50/60 border border-sky-100 p-3 space-y-2">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-500 flex items-center gap-1.5">
                <span>🗓️</span> Auto-converted BS dates
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Start Date (BS)" hint="Converted automatically from AD">
                  <input value={form.start_date_bs || ''} readOnly placeholder="—"
                    className={`${inp} bg-white/70 cursor-default`} />
                </Field>
                <Field label="End Date (BS)" hint="Converted automatically from AD">
                  <input value={form.end_date_bs || ''} readOnly placeholder="—"
                    className={`${inp} bg-white/70 cursor-default`} />
                </Field>
              </div>
            </div>
            <ToggleRow checked={form.is_current} onChange={v => setForm(f => ({ ...f, is_current: v }))}
              title="Set as current year" sub="This session becomes the active academic year" />
          </div>
        </Modal>
      )}
      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Academic Year" onConfirm={() => handleDelete(deleteTarget!.id)} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}

/* ==============================
   CLASSROOMS TAB
   ============================== */
function ClassroomsTab({ classrooms: classRoomData, onRefresh }: { classrooms: ClassRoom[]; onRefresh: () => void }) {
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', order: 0 });
  const [addMode, setAddMode] = useState<'single' | 'multiple'>('single');
  const [bulkNames, setBulkNames] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [showBulkDelete, setShowBulkDelete] = useState(false);

  const nextOrder = () => classRoomData.length > 0 ? Math.max(...classRoomData.map(c => c.order || 0)) + 1 : 1;
  const openCreate = () => { setEditing(null); setAddMode('single'); setForm({ name: '', order: nextOrder() }); setBulkNames(''); setShowModal(true); };
  const openEdit = (cl: ClassRoom) => { setEditing(cl.id); setAddMode('single'); setForm({ name: cl.name, order: cl.order || 0 }); setBulkNames(''); setShowModal(true); };

  const confirmDelete = (id: number, name: string) => {
    setDeleteTarget({ id, name });
    setShowDeleteConfirm(true);
  };

  const handleDelete = async (id: number) => {
    await classroomsApi.delete(id);
    toast.success('Deleted');
    onRefresh();
    setShowDeleteConfirm(false);
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const toggleAll = () => {
    if (selectedIds.length === classRoomData.length) setSelectedIds([]);
    else setSelectedIds(classRoomData.map(c => c.id));
  };

  const handleBulkDelete = async () => {
    try {
      await Promise.all(selectedIds.map(id => classroomsApi.delete(id)));
      toast.success(`${selectedIds.length} class(es) deleted`);
      setSelectedIds([]);
      setShowBulkDelete(false);
      onRefresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to delete');
    }
  };

  const handleSubmit = async () => {
    if (editing) {
      if (!form.name.trim()) { toast.error('Name is required'); return; }
      setSaving(true);
      try {
        await classroomsApi.update(editing, form);
        toast.success('Classroom updated');
        setShowModal(false);
        setEditing(null);
        setForm({ name: '', order: nextOrder() });
        onRefresh();
      } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to save'); }
      finally { setSaving(false); }
      return;
    }

    const names = addMode === 'multiple'
      ? bulkNames.split(/[\n,]+/).map(n => n.trim()).filter(Boolean)
      : [form.name.trim()];
    if (names.length === 0) { toast.error('Enter at least one class name'); return; }
    setSaving(true);
    try {
      let order = nextOrder();
      const results = await Promise.all(names.map(name => classroomsApi.create({ name, order: order++ })));
      if (results.length === 1) { toast.success('Classroom created'); }
      else { toast.success(`${results.length} classrooms created`); }
      setShowModal(false);
      setEditing(null);
      setForm({ name: '', order: nextOrder() });
      setBulkNames('');
      onRefresh();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to save'); }
    finally { setSaving(false); }
  };

  const allSelected = classRoomData.length > 0 && selectedIds.length === classRoomData.length;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <SectionTitle emoji="🏛️" title="Classrooms"
        sub={`${classRoomData.length} class(es) — configure classes & grades`}
        right={
          <div className="flex items-center gap-2">
            {selectedIds.length > 0 && (
              <button onClick={() => setShowBulkDelete(true)}
                className="px-4 py-2.5 bg-rose-500 hover:bg-rose-600 text-white rounded-2xl text-sm font-bold shadow-lg shadow-rose-200/50 hover:shadow-xl active:scale-95 transition-all flex items-center gap-2">
                🗑️ Delete ({selectedIds.length})
              </button>
            )}
            <SeedButton seedData={CLASSROOM_SEED} existing={classRoomData} api={classroomsApi}
              onRefresh={onRefresh} label="classroom" />
            <AddButton theme={theme} onClick={openCreate} label="Add Classroom" />
          </div>
        } />

      {classRoomData.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={toggleAll}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold transition-all border ${
              allSelected ? 'bg-sky-500 text-white border-transparent shadow-md shadow-sky-200/50'
                : 'bg-white text-slate-500 border-slate-100 hover:bg-slate-50'}`}>
            <span className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[10px] font-black ${allSelected ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-500'}`}>
              {allSelected ? '✓' : ''}
            </span>
            Select All
          </button>
          {selectedIds.length > 0 && <Badge tone="sky">✔️ {selectedIds.length} selected</Badge>}
        </div>
      )}

      <Panel>
        {classRoomData.length === 0 ? (
          <EmptyState theme={theme} emoji="🏛️" title="No classrooms yet"
            hint="Add classes like Nursery, LKG, UKG, Class 1, etc."
            actionLabel="Add Classroom" onAction={openCreate} />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Academic Setup</caption>
              <thead>
                <tr className="cute-thead border-b border-slate-100 bg-slate-50/60">
                  <Th className="w-10" />
                  <Th>🏫 Classroom</Th>
                  <Th className="hidden sm:table-cell">🔢 Sort Order</Th>
                  <Th align="right">⚙️ Actions</Th>
                </tr>
              </thead>
              <tbody>
                {classRoomData.sort((a, b) => a.order - b.order).map((cl) => (
                  <Tr key={cl.id} theme={theme} onClick={() => toggleSelect(cl.id)}>
                    <td className="px-3 py-2.5" onClick={e => e.stopPropagation()}>
                      <input type="checkbox" checked={selectedIds.includes(cl.id)}
                        onChange={() => toggleSelect(cl.id)}
                        className="w-4 h-4 accent-sky-500 cursor-pointer" />
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-500 text-white flex items-center justify-center text-sm font-bold shadow-md ring-2 ring-white shrink-0">
                          {cl.name.charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-700 truncate">{cl.name}</p>
                          <p className="text-[11px] text-slate-400 truncate">🏫 Classroom</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 hidden sm:table-cell">
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">#{cl.order || 0}</span>
                    </td>
                    <td className="px-3 py-2.5" onClick={e => e.stopPropagation()}>
                      <RowActions onEdit={() => openEdit(cl)} onDelete={() => confirmDelete(cl.id, cl.name)} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {showModal && (
        <Modal theme={theme} wide emoji={editing ? '✏️' : '🏛️'}
          title={editing ? 'Edit Classroom' : 'Add Classroom'}
          subtitle={editing ? 'Rename or re-order this class' : 'Create one class or a whole batch'}
          onClose={() => { setShowModal(false); setEditing(null); }}
          footer={
            <ModalFooter theme={theme} onCancel={() => { setShowModal(false); setEditing(null); }}
              onSubmit={handleSubmit} saving={saving}
              submitLabel={editing ? 'Update' : (addMode === 'multiple' ? 'Create All' : 'Create')} />
          }>
          <div className="space-y-4">
            {!editing && (
              <div className="flex gap-1.5 p-1 bg-slate-100 rounded-2xl">
                <button type="button" onClick={() => setAddMode('single')}
                  className={`flex-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    addMode === 'single' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                  🧩 Single
                </button>
                <button type="button" onClick={() => setAddMode('multiple')}
                  className={`flex-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    addMode === 'multiple' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                  ✨ Multiple at once
                </button>
              </div>
            )}
            {addMode === 'multiple' && !editing ? (
              <Field label="Class Names" required
                hint={`Sort order is assigned automatically in the order you type · ${bulkNames.split(/[\n,]+/).map(n => n.trim()).filter(Boolean).length} class(es) detected`}>
                <textarea value={bulkNames} onChange={e => setBulkNames(e.target.value)} rows={5}
                  className={`${inp} resize-none`}
                  placeholder={'One class per line (or comma separated)\ne.g.\nNursery\nLKG\nUKG\nClass 1, Class 2'} />
              </Field>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Class Name" required>
                  <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    className={inp} placeholder="e.g. Class 1, Nursery" />
                </Field>
                <Field label="Sort Order" hint="Lower numbers come first">
                  <input type="number" value={form.order} onChange={e => setForm(f => ({ ...f, order: Number(e.target.value) }))}
                    className={inp} placeholder="e.g. 1, 2, 3..." />
                </Field>
              </div>
            )}
          </div>
        </Modal>
      )}
      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Class" onConfirm={() => handleDelete(deleteTarget!.id)} onCancel={() => setShowDeleteConfirm(false)} />

      {/* Bulk Delete Confirmation */}
      {showBulkDelete && (
        <Modal theme={theme} emoji="🗑️" title={`Delete ${selectedIds.length} class(es)?`}
          subtitle="This cannot be undone" onClose={() => setShowBulkDelete(false)}
          footer={
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowBulkDelete(false)}
                className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">Cancel</button>
              <button onClick={handleBulkDelete}
                className="px-5 py-2 text-sm font-bold bg-gradient-to-r from-rose-500 to-rose-600 text-white rounded-xl shadow-lg shadow-rose-200/50 hover:shadow-xl transition-all">
                Delete All
              </button>
            </div>
          }>
          <div className="flex items-start gap-3 p-4 rounded-2xl bg-gradient-to-r from-rose-50 to-orange-50 border border-rose-100">
            <span className="text-xl leading-none shrink-0">⚠️</span>
            <p className="text-sm text-rose-800 leading-relaxed">
              You are about to permanently remove <b className="font-extrabold">{selectedIds.length}</b> classroom{selectedIds.length === 1 ? '' : 's'}.
              Any student or section linked to them may be affected.
            </p>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ==============================
   SECTIONS TAB
   ============================== */
function SectionsTab({ sections: sectionData, allClassRooms, onRefresh }: { sections: Section[]; allClassRooms: ClassRoom[]; onRefresh: () => void }) {
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<{ name: string; class_rooms: number[] }>({ name: '', class_rooms: [] });
  const [addMode, setAddMode] = useState<'single' | 'multiple'>('single');
  const [bulkNames, setBulkNames] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [search, setSearch] = useState('');
  const [filterClass, setFilterClass] = useState<number>(0);

  const openCreate = () => { setEditing(null); setAddMode('single'); setForm({ name: '', class_rooms: [] }); setBulkNames(''); setShowModal(true); };
  const openEdit = (sec: Section) => { setEditing(sec.id); setAddMode('single'); setForm({ name: sec.name, class_rooms: sec.class_rooms || [] }); setBulkNames(''); setShowModal(true); };
  const toggleClass = (id: number) => setForm(f => ({ ...f, class_rooms: f.class_rooms.includes(id) ? f.class_rooms.filter(x => x !== id) : [...f.class_rooms, id] }));
  const confirmDelete = (id: number, name: string) => { setDeleteTarget({ id, name }); setShowDeleteConfirm(true); };
  const handleDelete = async (id: number) => { await sectionsApi.delete(id); toast.success('Deleted'); onRefresh(); setShowDeleteConfirm(false); };

  const handleSubmit = async () => {
    if (form.class_rooms.length === 0) { toast.error('Select at least one class'); return; }
    const names = editing
      ? [form.name.trim()]
      : addMode === 'multiple'
        ? bulkNames.split(/[\n,]+/).map(n => n.trim()).filter(Boolean)
        : [form.name.trim()];
    if (editing && !names[0]) { toast.error('Name is required'); return; }
    if (!editing && names.length === 0) { toast.error('Enter at least one section name'); return; }
    setSaving(true);
    try {
      if (editing) { await sectionsApi.update(editing, form); toast.success('Section updated'); }
      else {
        await Promise.all(names.map(name => sectionsApi.create({ name, class_rooms: form.class_rooms })));
        toast.success(names.length === 1 ? 'Section created' : `${names.length} sections created`);
      }
      setShowModal(false); setEditing(null); setForm({ name: '', class_rooms: [] }); setBulkNames(''); onRefresh();
    } catch (err: any) {
      const msg = err?.response?.data?.name?.[0] || err?.response?.data?.class_rooms?.[0] || err?.response?.data?.detail || 'Failed to save';
      toast.error(msg);
    } finally { setSaving(false); }
  };

  const filtered = sectionData.filter(s => {
    if (search && !s.name.toLowerCase().includes(search.toLowerCase())) return false;
    if (filterClass && !(s.class_rooms || []).includes(filterClass)) return false;
    return true;
  });

  // One A/B/C/D set per existing class. The key includes the class ids so the
  // same letter can be seeded again for a different class without a clash.
  const sectionSeed = allClassRooms.flatMap(cl =>
    SECTION_LETTERS.map(name => ({ name, class_rooms: [cl.id] }))
  );
  const sectionKey = (x: any) =>
    `${String(x?.name ?? '').trim().toLowerCase()}|${(x?.class_rooms || []).join(',')}`;

  const classChips = [
    { key: '0', label: '🌈 All classes', count: sectionData.length },
    ...allClassRooms.map(cl => ({
      key: String(cl.id),
      label: `🏫 ${cl.name}`,
      count: sectionData.filter(s => (s.class_rooms || []).includes(cl.id)).length,
    })).filter(c => c.count > 0),
  ];

  return (
    <div className="animate-fadeIn space-y-3.5">
      <SectionTitle emoji="📋" title="Section Setup"
        sub={`${sectionData.length} section${sectionData.length !== 1 ? 's' : ''} across ${allClassRooms.length} class${allClassRooms.length !== 1 ? 'es' : ''}`}
        right={
          <div className="flex items-center gap-2">
            <SeedButton seedData={sectionSeed} existing={sectionData} api={sectionsApi}
              onRefresh={onRefresh} keyOf={sectionKey} label="section"
              disabled={allClassRooms.length === 0}
              title={allClassRooms.length === 0 ? 'Add a classroom first, then load sections' : 'Load sample sections into the database'} />
            <AddButton theme={theme} onClick={openCreate} label="Add Section" />
          </div>
        } />

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search sections…" />
        <Chips theme={theme} value={String(filterClass)} onChange={k => setFilterClass(Number(k))} items={classChips} />
      </div>

      <Panel>
        {sectionData.length === 0 ? (
          <EmptyState theme={theme} emoji="📋" title="No sections yet"
            hint="Create sections like A, B, C for your classes."
            actionLabel="Add Section" onAction={openCreate} />
        ) : filtered.length === 0 ? (
          <EmptyState theme={theme} emoji="🔍" title="No sections match your search"
            hint="Try a different search term or clear the class filter." />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Academic Setup</caption>
              <thead>
                <tr className="cute-thead border-b border-slate-100 bg-slate-50/60">
                  <Th>✂️ Section</Th>
                  <Th>🏫 Assigned Classes</Th>
                  <Th align="right">⚙️ Actions</Th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((sec) => (
                  <Tr key={sec.id} theme={theme}>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-500 text-white flex items-center justify-center text-sm font-bold shadow-md ring-2 ring-white shrink-0">
                          {String(sec.name).charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-700 truncate">Section {sec.name}</p>
                          <p className="text-[11px] text-slate-400 truncate">
                            🎓 {(sec.class_rooms || []).length} class{(sec.class_rooms || []).length !== 1 ? 'es' : ''} assigned
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {(sec.class_room_names || []).length > 0 ? (
                          (sec.class_room_names || []).map((cn, ci) => (
                            <span key={ci} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-100">
                              <span>🏫</span> {cn}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-slate-300 italic">No classes assigned 🙈</span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <RowActions onEdit={() => openEdit(sec)} onDelete={() => confirmDelete(sec.id, sec.name)} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {showModal && (
        <Modal theme={theme} wide emoji={editing ? '✏️' : '📋'}
          title={editing ? 'Edit Section' : 'Add New Section'}
          subtitle="Name the section and link it to classes"
          onClose={() => { setShowModal(false); setEditing(null); }}
          footer={
            <ModalFooter theme={theme} onCancel={() => { setShowModal(false); setEditing(null); }}
              onSubmit={handleSubmit} saving={saving}
              submitLabel={editing ? 'Update Section' : (addMode === 'multiple' ? 'Create All' : 'Create Section')} />
          }>
          <div className="space-y-4">
            {!editing && (
              <div className="flex gap-1.5 p-1 bg-slate-100 rounded-2xl">
                <button type="button" onClick={() => setAddMode('single')}
                  className={`flex-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    addMode === 'single' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                  🧩 Single
                </button>
                <button type="button" onClick={() => setAddMode('multiple')}
                  className={`flex-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    addMode === 'multiple' ? 'bg-white text-sky-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
                  ✨ Multiple at once
                </button>
              </div>
            )}
            {addMode === 'multiple' && !editing ? (
              <Field label="Section Names" required
                hint={`All created sections will use the classes selected below · ${bulkNames.split(/[\n,]+/).map(n => n.trim()).filter(Boolean).length} section(s) detected`}>
                <textarea value={bulkNames} onChange={e => setBulkNames(e.target.value)} rows={3}
                  className={`${inp} resize-none`}
                  placeholder={'One per line (or comma separated)\ne.g.\nA\nB\nC'} />
              </Field>
            ) : (
              <Field label="Section Name" required>
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className={inp} placeholder="e.g. A, B, C" />
              </Field>
            )}

            <div>
              <GroupLabel emoji="🏫">Assign to Classes * · {form.class_rooms.length} selected</GroupLabel>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2 max-h-48 overflow-y-auto p-2 rounded-2xl border border-slate-200 bg-slate-50/60">
                {allClassRooms.map(cl => {
                  const checked = form.class_rooms.includes(cl.id);
                  return (
                    <label key={cl.id} onClick={() => toggleClass(cl.id)}
                      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border cursor-pointer transition-all text-sm ${
                        checked ? 'border-sky-300 bg-sky-50 text-sky-800 font-semibold shadow-sm'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-sky-200 hover:bg-sky-50/50'}`}>
                      <span className={`w-5 h-5 rounded-md flex items-center justify-center border-2 transition-all shrink-0 ${
                        checked ? 'border-sky-500 bg-sky-500 text-white' : 'border-slate-300 bg-white'}`}>
                        {checked && '✓'}
                      </span>
                      <span className="truncate">{cl.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </Modal>
      )}
      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Section" onConfirm={() => handleDelete(deleteTarget!.id)} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}

/* ==============================
   GRADE TAB
   ============================== */
function GradeTab({ grades, onRefresh }: { grades: Grade[]; onRefresh: () => void }) {
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', grade_point: 0, description: '' });
  const [editing, setEditing] = useState<number | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

  const openCreate = () => { setEditing(null); setForm({ name: '', grade_point: 0, description: '' }); setShowModal(true); };
  const openEdit = (g: Grade) => { setEditing(g.id); setForm({ name: g.name, grade_point: g.grade_point, description: g.description || '' }); setShowModal(true); };
  const confirmDelete = (id: number, name: string) => { setDeleteTarget({ id, name }); setShowDeleteConfirm(true); };
  const handleDelete = async (id: number) => { await examApi.grades.delete(id); toast.success('Deleted'); onRefresh(); setShowDeleteConfirm(false); };

  const handleSubmit = async () => {
    if (!form.name.trim()) { toast.error('Name is required'); return; }
    setSaving(true);
    try {
      if (editing) { await examApi.grades.update(editing, form); toast.success('Grade updated'); }
      else { await examApi.grades.create(form); toast.success('Grade created'); }
      setShowModal(false); setEditing(null); setForm({ name: '', grade_point: 0, description: '' }); onRefresh();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to save'); }
    finally { setSaving(false); }
  };

  const GRADE_MEDAL = (name: string) => {
    const g = String(name || '').trim().toUpperCase();
    if (g.startsWith('A+')) return '🥇';
    if (g.startsWith('A'))  return '🥈';
    if (g.startsWith('B+')) return '🥉';
    if (g.startsWith('B'))  return '🏅';
    if (g.startsWith('C'))  return '🎖️';
    return '✨';
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <SectionTitle emoji="🏅" title="Grades"
        sub={`${grades.length} grade(s) — letter grades for results`}
        right={
          <div className="flex items-center gap-2">
            <SeedButton seedData={GRADE_SEED} existing={grades} api={examApi.grades}
              onRefresh={onRefresh} label="grade" />
            <AddButton theme={theme} onClick={openCreate} label="Add Grade" />
          </div>
        } />

      <Panel>
        {grades.length === 0 ? (
          <EmptyState theme={theme} emoji="🏅" title="No grades yet"
            hint="Add grades like A+, A, B+, B, C, D, F so results can be classified."
            actionLabel="Add Grade" onAction={openCreate} />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Academic Setup</caption>
              <thead>
                <tr className="cute-thead border-b border-slate-100 bg-slate-50/60">
                  <Th>🏅 Grade</Th>
                  <Th>⭐ Grade Point</Th>
                  <Th className="hidden lg:table-cell">📝 Description</Th>
                  <Th align="right">⚙️ Actions</Th>
                </tr>
              </thead>
              <tbody>
                {grades.map((g) => (
                  <Tr key={g.id} theme={theme}>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center text-base shadow-md ring-2 ring-white shrink-0">
                          {GRADE_MEDAL(g.name)}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-700 truncate">Grade {g.name}</p>
                          <p className="text-[11px] text-slate-400 truncate">Letter grade</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone="amber">⭐ GPA {Number(g.grade_point).toFixed(1)}</Badge>
                    </td>
                    <td className="px-3 py-2.5 hidden lg:table-cell text-xs text-slate-500 max-w-xs truncate">
                      {g.description || '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      <RowActions onEdit={() => openEdit(g)} onDelete={() => confirmDelete(g.id, g.name)} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {showModal && (
        <Modal theme={theme} emoji={editing ? '✏️' : '🏅'}
          title={editing ? 'Edit Grade' : 'Add Grade'}
          subtitle="Letter grade with its GPA value"
          onClose={() => { setShowModal(false); setEditing(null); }}
          footer={
            <ModalFooter theme={theme} onCancel={() => { setShowModal(false); setEditing(null); }}
              onSubmit={handleSubmit} saving={saving} submitLabel={editing ? 'Update' : 'Create'} />
          }>
          <div className="space-y-4">
            <Field label="Grade Name" required>
              <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                className={inp} placeholder="e.g. A+, A, B+, B, C, D, F" />
            </Field>
            <Field label="Grade Point" hint="e.g. 4.0, 3.7, 3.3">
              <input type="number" step="0.1" value={form.grade_point}
                onChange={e => setForm(f => ({ ...f, grade_point: Number(e.target.value) }))}
                className={inp} placeholder="e.g. 4.0, 3.7, 3.3" />
            </Field>
            <Field label="Description">
              <input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                className={inp} placeholder="Optional description" />
            </Field>
          </div>
        </Modal>
      )}
      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Grade" onConfirm={() => handleDelete(deleteTarget!.id)} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}

/* ==============================
   DIVISION TAB
   ============================== */
function DivisionTab({ divisions, onRefresh }: { divisions: Division[]; onRefresh: () => void }) {
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', min_percentage: 0, max_percentage: 100, description: '' });
  const [editing, setEditing] = useState<number | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

  const openCreate = () => { setEditing(null); setForm({ name: '', min_percentage: 0, max_percentage: 100, description: '' }); setShowModal(true); };
  const openEdit = (d: Division) => { setEditing(d.id); setForm({ name: d.name, min_percentage: d.min_percentage, max_percentage: d.max_percentage, description: d.description || '' }); setShowModal(true); };
  const confirmDelete = (id: number, name: string) => { setDeleteTarget({ id, name }); setShowDeleteConfirm(true); };
  const handleDelete = async (id: number) => { await examApi.divisions.delete(id); toast.success('Deleted'); onRefresh(); setShowDeleteConfirm(false); };

  const handleSubmit = async () => {
    if (!form.name.trim()) { toast.error('Name is required'); return; }
    setSaving(true);
    try {
      if (editing) { await examApi.divisions.update(editing, form); toast.success('Division updated'); }
      else { await examApi.divisions.create(form); toast.success('Division created'); }
      setShowModal(false); setEditing(null); setForm({ name: '', min_percentage: 0, max_percentage: 100, description: '' }); onRefresh();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to save'); }
    finally { setSaving(false); }
  };

  const MEDALS = ['🥇', '🥈', '🥉', '🏅', '🎖️', '🌟'];

  return (
    <div className="animate-fadeIn space-y-3.5">
      <SectionTitle emoji="🏆" title="Divisions"
        sub={`${divisions.length} division(s) — result classification`}
        right={
          <div className="flex items-center gap-2">
            <SeedButton seedData={DIVISION_SEED} existing={divisions} api={examApi.divisions}
              onRefresh={onRefresh} label="division" />
            <AddButton theme={theme} onClick={openCreate} label="Add Division" />
          </div>
        } />

      <Panel>
        {divisions.length === 0 ? (
          <EmptyState theme={theme} emoji="🏆" title="No divisions yet"
            hint="Add divisions like Distinction, First Division, Pass to classify results."
            actionLabel="Add Division" onAction={openCreate} />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Academic Setup</caption>
              <thead>
                <tr className="cute-thead border-b border-slate-100 bg-slate-50/60">
                  <Th>🏆 Division</Th>
                  <Th>📊 Score Range</Th>
                  <Th className="hidden xl:table-cell">📏 Coverage</Th>
                  <Th className="hidden lg:table-cell">📝 Description</Th>
                  <Th align="right">⚙️ Actions</Th>
                </tr>
              </thead>
              <tbody>
                {divisions.sort((a, b) => b.min_percentage - a.min_percentage).map((d, idx) => {
                  const medal = MEDALS[idx % MEDALS.length];
                  const width = Math.max(10, Math.min(100, d.max_percentage - d.min_percentage));
                  return (
                    <Tr key={d.id} theme={theme}>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-amber-400 to-rose-500 text-white flex items-center justify-center text-base shadow-md ring-2 ring-white shrink-0">{medal}</span>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-700 truncate">{d.name}</p>
                            <p className="text-[11px] text-slate-400 truncate"><span>🏆</span> Division Award</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone="sky">📊 {d.min_percentage}% – {d.max_percentage}%</Badge>
                      </td>
                      <td className="px-3 py-2.5 hidden xl:table-cell">
                        <div className="flex items-center gap-2">
                          <div className="relative w-28 h-2.5 rounded-full bg-slate-100">
                            <div className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-500" style={{ width: `${width}%` }} />
                            <span className="absolute -top-[9px] text-[11px]" style={{ left: `calc(${Math.min(width, 92)}% - 6px)` }}>⭐</span>
                          </div>
                          <span className="text-[10px] font-bold text-slate-400">{width}%</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 hidden lg:table-cell text-xs text-slate-500 max-w-xs truncate">
                        {d.description || '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        <RowActions onEdit={() => openEdit(d)} onDelete={() => confirmDelete(d.id, d.name)} />
                      </td>
                    </Tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {showModal && (
        <Modal theme={theme} emoji={editing ? '✏️' : '🏆'}
          title={editing ? 'Edit Division' : 'Add Division'}
          subtitle="Percentage band used to classify results"
          onClose={() => { setShowModal(false); setEditing(null); }}
          footer={
            <ModalFooter theme={theme} onCancel={() => { setShowModal(false); setEditing(null); }}
              onSubmit={handleSubmit} saving={saving} submitLabel={editing ? 'Update' : 'Create'} />
          }>
          <div className="space-y-4">
            <Field label="Division Name" required>
              <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                className={inp} placeholder="e.g. Distinction, First Division, Pass" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Min %" required>
                <input type="number" min={0} max={100} value={form.min_percentage}
                  onChange={e => setForm(f => ({ ...f, min_percentage: Number(e.target.value) }))}
                  className={inp} placeholder="0" />
              </Field>
              <Field label="Max %" required>
                <input type="number" min={0} max={100} value={form.max_percentage}
                  onChange={e => setForm(f => ({ ...f, max_percentage: Number(e.target.value) }))}
                  className={inp} placeholder="100" />
              </Field>
            </div>
            <Field label="Description">
              <input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                className={inp} placeholder="Optional description" />
            </Field>
          </div>
        </Modal>
      )}
      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Division" onConfirm={() => handleDelete(deleteTarget!.id)} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}

/* ==============================
   GUARDIAN GROUP TAB
   ============================== */
function GuardianGroupCrudTab({ items, onRefresh }: { items: GuardianGroup[]; onRefresh: () => void }) {
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', remarks: '' });
  const [editing, setEditing] = useState<number | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

  const openModal = (item?: GuardianGroup) => {
    setEditing(item?.id ?? null);
    setForm(item ? { name: item.name, remarks: item.remarks } : { name: '', remarks: '' });
    setShowModal(true);
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) { toast.error('Name is required'); return; }
    setSaving(true);
    try {
      if (editing) await schoolSetup.guardianGroups.update(editing, form);
      else await schoolSetup.guardianGroups.create(form);
      toast.success(editing ? 'Updated' : 'Created');
      setShowModal(false);
      onRefresh();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to save'); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try { await schoolSetup.guardianGroups.delete(deleteTarget.id); toast.success('Deleted'); onRefresh(); setShowDeleteConfirm(false); } catch (err: any) { toast.error(err?.response?.data?.detail || 'Delete failed'); }
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <SectionTitle emoji="🏘️" title="Guardian Group"
        sub={`${items.length} group(s) — grouping for parent / guardian records`}
        right={
          <div className="flex items-center gap-2">
            <SeedButton seedData={GUARDIAN_GROUP_SEED} existing={items} api={schoolSetup.guardianGroups}
              onRefresh={onRefresh} label="guardian group" />
            <AddButton theme={theme} onClick={() => openModal()} label="Add Guardian Group" />
          </div>
        } />

      <Panel>
        {items.length === 0 ? (
          <EmptyState theme={theme} emoji="🏘️" title="No guardian groups yet"
            hint="Group guardians for easier management."
            actionLabel="Add Guardian Group" onAction={() => openModal()} />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Academic Setup</caption>
              <thead>
                <tr className="cute-thead border-b border-slate-100 bg-slate-50/60">
                  <Th>👪 Group</Th>
                  <Th className="hidden lg:table-cell">📝 Remarks</Th>
                  <Th align="right">⚙️ Actions</Th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <Tr key={item.id} theme={theme}>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-9 h-9 rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-500 text-white flex items-center justify-center text-sm font-bold shadow-md ring-2 ring-white shrink-0">
                          {item.name.charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-700 truncate">{item.name}</p>
                          <p className="text-[11px] text-slate-400 truncate"><span>👪</span> Guardian group</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 hidden lg:table-cell text-xs text-slate-500 max-w-sm truncate">
                      {item.remarks || '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      <RowActions
                        onEdit={() => openModal(item)}
                        onDelete={() => { setDeleteTarget({ id: item.id, name: item.name }); setShowDeleteConfirm(true); }} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {showModal && (
        <Modal theme={theme} emoji={editing ? '✏️' : '🏘️'}
          title={editing ? 'Edit Guardian Group' : 'Add Guardian Group'}
          subtitle="Grouping for parent / guardian records"
          onClose={() => { setShowModal(false); setEditing(null); }}
          footer={
            <ModalFooter theme={theme} onCancel={() => { setShowModal(false); setEditing(null); }}
              onSubmit={handleSubmit} saving={saving} submitLabel={editing ? 'Update' : 'Create'} />
          }>
          <div className="space-y-4">
            <Field label="Group Name" required>
              <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                className={inp} placeholder="e.g. Local Guardian" />
            </Field>
            <Field label="Remarks">
              <textarea value={form.remarks} onChange={e => setForm(f => ({ ...f, remarks: e.target.value }))}
                className={inp} rows={2} placeholder="Optional notes..." />
            </Field>
          </div>
        </Modal>
      )}
      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Guardian Group" onConfirm={handleDelete} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}

/* ==============================
   SHARED "LOAD SAMPLE DATA" BUTTON
   ============================== */
/**
 * Posts sample rows through the page's own create endpoint, so the records are
 * real database rows (same as hand-entered ones). Rows whose key already
 * exists are skipped, making repeated clicks safe.
 */
function SeedButton({ seedData, existing, api, onRefresh, keyOf, label = 'record', disabled, title }: {
  seedData: Record<string, any>[];
  existing: any[];
  api: { create: (data: any) => Promise<any> };
  onRefresh: () => void;
  keyOf?: (x: any) => string;
  label?: string;
  disabled?: boolean;
  title?: string;
}) {
  const [seeding, setSeeding] = useState(false);
  const key = keyOf || ((x: any) => String(x?.name ?? '').trim().toLowerCase());

  const handleSeed = async () => {
    if (disabled || seeding || seedData.length === 0) return;
    const have = new Set(existing.map(key));
    const todo = seedData.filter(row => !have.has(key(row)));
    if (todo.length === 0) {
      toast.success('Sample data is already loaded ✅');
      return;
    }
    setSeeding(true);
    let ok = 0, failed = 0;
    for (const row of todo) {
      try { await api.create(row); ok++; } catch { failed++; }
    }
    setSeeding(false);
    toast.success(`${ok} sample ${label}${ok === 1 ? '' : 's'} loaded${failed ? `, ${failed} failed` : ''} 🌱`);
    onRefresh();
  };

  return (
    <button onClick={handleSeed} disabled={seeding || disabled}
      title={title || 'Load sample data into the database'}
      className="px-4 py-2.5 bg-white text-sky-700 border border-sky-200 rounded-2xl text-sm font-bold hover:bg-sky-50 transition-all active:scale-95 flex items-center gap-2 disabled:opacity-50 shadow-sm">
      {seeding ? '⏳' : '🌱'} {seeding ? 'Loading…' : 'Load Sample Data'}
    </button>
  );
}

/* ==============================
   SIMPLE REFERENCE TAB
   ============================== */
const REF_GRADS = [
  'from-sky-600 to-teal-500', 'from-violet-500 to-indigo-500', 'from-emerald-500 to-teal-500',
  'from-amber-400 to-orange-500', 'from-rose-400 to-sky-500', 'from-cyan-500 to-sky-500',
  'from-indigo-500 to-sky-600', 'from-sky-400 to-violet-500',
];

function SimpleRefTab({ label, icon, description, api, items, onRefresh, seedData }: {
  label: string;
  icon: string;
  description: string;
  api: { list: any; create: any; update: any; delete: any };
  items: { id: number; name: string }[];
  onRefresh: () => void;
  seedData?: { name: string; [key: string]: any }[];
}) {
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<Record<string, any>>({ name: '' });
  const [editing, setEditing] = useState<number | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [seeding, setSeeding] = useState(false);

  const confirmDelete = (id: number, name: string) => {
    setDeleteTarget({ id, name });
    setShowDeleteConfirm(true);
  };

  const openModal = (item?: any) => {
    setEditing(item ? item.id : null);
    setForm({ name: item ? item.name : '' });
    setShowModal(true);
  };

  const handleSubmit = async () => {
    if (!form.name?.trim()) { toast.error('Name is required'); return; }
    setSaving(true);
    try {
      const payload = { ...form };
      if (editing) await api.update(editing, payload);
      else await api.create(payload);
      toast.success(editing ? 'Updated' : 'Created');
      setShowModal(false);
      onRefresh();
    } catch (err: any) {
      const msg = err?.response?.data ? JSON.stringify(err.response.data) : err.message || 'Failed';
      toast.error(msg);
    } finally { setSaving(false); }
  };

  const handleDelete = async (id: number) => {
    try { await api.delete(id); toast.success('Deleted'); onRefresh(); setShowDeleteConfirm(false); }
    catch (err: any) { toast.error(err?.response?.data?.detail || 'Delete failed'); }
  };

  const handleSeed = async () => {
    if (!seedData || seedData.length === 0) return;
    setSeeding(true);
    let success = 0, failed = 0;
    for (const item of seedData) {
      try { await api.create(item); success++; } catch { failed++; }
    }
    toast.success(`${success} sample(s) loaded${failed ? `, ${failed} failed` : ''}`);
    setSeeding(false);
    onRefresh();
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <SectionTitle emoji={icon} title={label} sub={description}
        right={
          <div className="flex items-center gap-2">
            {seedData && seedData.length > 0 && (
              <button onClick={handleSeed} disabled={seeding}
                className="px-4 py-2.5 bg-white text-sky-700 border border-sky-200 rounded-2xl text-sm font-bold hover:bg-sky-50 transition-all active:scale-95 flex items-center gap-2 disabled:opacity-50 shadow-sm">
                {seeding ? '⏳' : '🌱'} {seeding ? 'Loading…' : 'Load Sample Data'}
              </button>
            )}
            <AddButton theme={theme} onClick={() => openModal()} label={`Add ${label}`} />
          </div>
        } />

      {items.length > 0 && (
        <div className="flex items-center gap-3 px-3.5 py-2 bg-white/70 backdrop-blur-md rounded-2xl border border-white/80 shadow-sm">
          <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">✨</span>
          <p className="text-xs font-semibold text-slate-600">
            <span className="font-extrabold text-slate-800">{items.length}</span>{' '}
            {items.length === 1 ? 'record' : 'records'} loaded
          </p>
          <span className="hidden sm:inline text-[11px] font-medium text-slate-400">· {description}</span>
        </div>
      )}

      <Panel>
        {items.length === 0 ? (
          <EmptyState theme={theme} emoji={icon} title={`No ${label.toLowerCase()} yet`}
            hint="Add your first record or load sample data to get started."
            actionLabel={`Add ${label}`} onAction={() => openModal()} />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Academic Setup</caption>
              <thead>
                <tr className="cute-thead border-b border-slate-100 bg-slate-50/60">
                  <Th><span className="text-sm mr-1">{icon}</span>{label}</Th>
                  <Th align="right">⚙️ Actions</Th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, idx) => (
                  <Tr key={item.id} theme={theme}>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className={`w-9 h-9 rounded-2xl bg-gradient-to-br ${REF_GRADS[idx % REF_GRADS.length]} text-white flex items-center justify-center text-sm font-bold shadow-md ring-2 ring-white shrink-0`}>
                          {item.name.charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-700 truncate">{item.name}</p>
                          <p className="text-[11px] text-slate-400 truncate flex items-center gap-1">
                            <span>{icon}</span> {label}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <RowActions
                        onEdit={() => openModal(item)}
                        onDelete={() => confirmDelete(item.id, item.name)} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {showModal && (
        <Modal theme={theme} emoji={editing ? '✏️' : '✨'}
          title={editing ? `Edit ${label}` : `Add ${label}`}
          subtitle={description}
          onClose={() => setShowModal(false)}
          footer={
            <ModalFooter theme={theme} onCancel={() => setShowModal(false)}
              onSubmit={handleSubmit} saving={saving} submitLabel={editing ? 'Save Changes' : 'Create'} />
          }>
          <div className="space-y-4">
            <Field label="Name" required>
              <input type="text" value={form.name || ''} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                className={inp} placeholder={`e.g. ${label}`} />
            </Field>
          </div>
        </Modal>
      )}
      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label={label} onConfirm={() => handleDelete(deleteTarget!.id)} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}
