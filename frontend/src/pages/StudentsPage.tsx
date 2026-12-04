import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import NepaliDateField from '../components/NepaliDateField';
import SearchableSelect from '../components/SearchableSelect';
import {
  students, classrooms, academicYears, sections as sectionsApi,
  studentTypes, studentBatches, studentGroups, studentSubtypes,
  studentCastes, studentHobbies, guardianRelations, guardianGroups,
  transportApi, hostelApi
} from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import type {
  Student, ClassRoom, AcademicYear, Section, StudentType, StudentBatch,
  StudentGroup, StudentSubtype, StudentCaste, StudentHobby,
  GuardianRelation, GuardianGroup, PaginatedResponse, Route, Stop, Vehicle,
  HostelBuilding, HostelRoom, HostelBed,
} from '../types';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import StudentImportModal from '../components/StudentImportModal';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, TabCards, Panel, SectionTitle,
  SearchInput, Chips, Th, Tr, LoadingState, EmptyState, StatusPill, Badge, Money,
  AddButton, RowActions, Field, ToggleRow, GroupLabel, Modal, NoticeBar,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);
const SOFT_CARD = 'p-4 rounded-2xl bg-gradient-to-br from-sky-50/80 to-indigo-50/50 border border-sky-100';

const EMPTY_FORM: Record<string, any> = {
  admission_no: '', roll_no: '', symbol_no: '', registration_no: '', emis_code: '',
  first_name: '', middle_name: '', last_name: '', nepali_name: '',
  date_of_birth: '', date_of_birth_bs: '', gender: 'M', blood_group: '',
  birth_place: '', nationality: 'Nepali', religion: 'Hindu', mother_tongue: 'Nepali',
  phone: '', email: '', address: '',
  perm_province: '', perm_district: '', perm_municipality: '', perm_ward_no: '',
  admission_date: '', admission_date_bs: '', academic_year: 0,
  current_class: 0, section: 0,
  previous_school: '', tc_no: '',
  father_name: '', father_occupation: '', father_phone: '',
  mother_name: '', mother_occupation: '', mother_phone: '',
  guardian_name: '', guardian_relation: '', guardian_phone: '',
  annual_income: '', is_active: true, is_scholarship: false, scholarship_percent: 0,
  is_bus_holder: false, is_hosteler: false, transport_route: 0, transport_stop: 0,
  transport_vehicle: 0,
  hostel_building: 0, hostel_room: 0, hostel_bed: 0,
  student_type: 0, batch: 0, group: 0, subtype: 0,
  caste_setting: 0, hobby: 0, guardian_group: 0, guardian_relation_setting: 0,
};

const PROVINCES = [
  { value: '1', label: 'Koshi' }, { value: '2', label: 'Madhesh' },
  { value: '3', label: 'Bagmati' }, { value: '4', label: 'Gandaki' },
  { value: '5', label: 'Lumbini' }, { value: '6', label: 'Karnali' },
  { value: '7', label: 'Sudurpashchim' },
];

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];

const AVATAR_GRADS = [
  'from-sky-600 to-teal-500', 'from-violet-500 to-indigo-500', 'from-emerald-500 to-teal-500',
  'from-amber-400 to-orange-500', 'from-rose-400 to-sky-500', 'from-cyan-500 to-sky-500',
  'from-indigo-500 to-sky-600', 'from-sky-400 to-violet-500',
];

const CLASS_EMOJI = ['🏫', '📚', '🌱', '🍎', '🧪', '🏅', '🌟', '🎈', '🚀', '🌈', '🐣', '🍀'];

const GENDER_EMOJI: Record<string, string> = { M: '👨', F: '👩', O: '🧑' };

const genderLabel = (g: string) => (g === 'M' ? '♂ Male' : g === 'F' ? '♀ Female' : 'Other');

export default function StudentsPage() {
  const navigate = useNavigate();
  const { currentYear } = useActiveAcademicYear();
  const [data, setData] = useState<PaginatedResponse<Student> | null>(null);
  const [classRooms, setClassRooms] = useState<ClassRoom[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);

  const [search, setSearch] = useState('');
  const [filterClass, setFilterClass] = useState(0);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterYear, setFilterYear] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 50;


  const [showDetail, setShowDetail] = useState(false);
  const [detailStudent, setDetailStudent] = useState<Student | null>(null);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteId, setDeleteId] = useState(0);
  const [deleteName, setDeleteName] = useState('');
  // Bulk delete: ids selected on the current page of the directory.
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [showImport, setShowImport] = useState(false);

  const [classStats, setClassStats] = useState<{ class_id: number; class_name: string; total: number; male: number; female: number }[]>([]);

  const load = (params: Record<string, any> = {}) => {
    setLoading(true);
    const p: Record<string, any> = { page: params.page || 1, page_size: pageSize };
    if (params.search) p.search = params.search;
    if (params.current_class) p.current_class = params.current_class;
    if (params.is_active !== undefined && params.is_active !== '') p.is_active = params.is_active;
    const yearId = params.academic_year ?? filterYear;
    if (yearId) p.academic_year = yearId;
    students.list(p)
      .then(res => setData(res.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (currentYear?.id) setFilterYear(currentYear.id);
  }, [currentYear]);

  useEffect(() => {
    classrooms.list().then(r => setClassRooms(r.data.results || []));
    academicYears.list().then(r => setYears(r.data.results || []));
  }, []);


  useEffect(() => {
    if (filterYear) {
      students.perClassStats({ academic_year: filterYear }).then(r => setClassStats(r.data || [])).catch(() => setClassStats([]));
    } else {
      setClassStats([]);
    }
  }, [filterYear]);

  useEffect(() => {
    setPage(1);
    if (!filterYear) return;
    const timeout = setTimeout(() => {
      load({ search, current_class: filterClass, is_active: filterStatus, academic_year: filterYear, page: 1 });
    }, 300);
    return () => clearTimeout(timeout);
  }, [search, filterClass, filterStatus, filterYear]);

  // A selection only means something for the rows currently on screen. Clear
  // it whenever the view changes so nobody deletes a student they cannot see.
  useEffect(() => {
    setSelectedIds(new Set());
  }, [search, filterClass, filterStatus, filterYear, page]);

  // Enrolment and editing share one full page: the form is long enough that a
  // modal hides half of it, and reusing it means the two can never drift apart.
  const openCreate = () => navigate('/students/add');
  const openEdit = (s: Student) => navigate(`/students/${s.id}/edit`);

  // The list row is only a summary, so the full record is fetched before the
  // detail panel opens. A failure still opens the panel with what the list has.
  const openDetail = async (id: number) => {
    try {
      const { data } = await students.get(id);
      setDetailStudent(data);
    } catch {
      setDetailStudent(data?.results?.find(s => s.id === id) || null);
    }
    setShowDetail(true);
  };

  const openDelete = (id: number, name: string) => {
    setDeleteId(id); setDeleteName(name); setShowDeleteConfirm(true);
  };

  const handleDelete = async () => {
    try {
      await students.delete(deleteId);
      toast.success(`🗑️ ${deleteName} removed`);
      setShowDeleteConfirm(false);
      load({ search, current_class: filterClass, is_active: filterStatus, page });
    } catch { toast.error('Could not delete the student'); }
  };

  // ---- bulk delete -------------------------------------------------------
  const toggleStudent = (id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const pageIds = data?.results?.map(s => s.id) || [];
  const allOnPageSelected = pageIds.length > 0 && pageIds.every(id => selectedIds.has(id));
  const toggleAllOnPage = () => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (allOnPageSelected) pageIds.forEach(id => next.delete(id));
      else pageIds.forEach(id => next.add(id));
      return next;
    });
  };

  const selectedStudents = data?.results?.filter(s => selectedIds.has(s.id)) || [];

  const handleBulkDelete = async () => {
    if (!selectedIds.size) return;
    setBulkDeleting(true);
    try {
      const res = await students.bulkDelete([...selectedIds]);
      toast.success(`🗑️ ${res.data.deleted ?? selectedIds.size} student(s) deleted`);
      setShowBulkDeleteConfirm(false);
      setSelectedIds(new Set());
      load({ search, current_class: filterClass, is_active: filterStatus, academic_year: filterYear, page });
      if (filterYear) {
        students.perClassStats({ academic_year: filterYear })
          .then(r => setClassStats(r.data || [])).catch(() => setClassStats([]));
      }
    } catch { toast.error('Could not delete the selected students'); }
    setBulkDeleting(false);
  };

  const totalStudents = data?.count || 0;
  const activeStudents = data?.results?.filter(s => s.is_active).length || 0;
  const inactiveStudents = totalStudents - activeStudents;
  const maleStudents = data?.results?.filter(s => s.gender === 'M').length || 0;
  const femaleStudents = data?.results?.filter(s => s.gender === 'F').length || 0;
  const sessionName = years.find(y => y.id === filterYear)?.name || 'All sessions';

  const yearOptions = [{ value: 0, label: 'All Sessions' },
    ...years.map(y => ({ value: y.id, label: y.name + (y.is_current ? ' (Current)' : '') }))];

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="🎓" title="Students"
        subtitle="Records, enrollment and classes — all in one happy place 💙"
        decor={['🎒', '✨', '💫']}
        badge={{ emoji: '👨‍🎓', value: loading ? '—' : totalStudents, label: 'Students' }} />

      {/* ==================== STATS ==================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="👨‍🎓" label="Total Students" value={loading ? '—' : totalStudents} tint="bg-sky-400"
          hint={sessionName} />
        <StatCard dense theme={theme} emoji="💚" label="Active" value={loading ? '—' : activeStudents} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="⭕" label="Inactive" value={loading ? '—' : inactiveStudents} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="🚻" label="Boys / Girls" tint="bg-indigo-400"
          value={loading ? '—' : `${maleStudents} / ${femaleStudents}`} hint="on this page" />
        <StatCard dense theme={theme} emoji="🏫" label="Classes" value={classStats.length || classRooms.length} tint="bg-violet-400"
          hint={filterClass ? classStats.find(c => c.class_id === filterClass)?.class_name || 'Filtered' : 'tap to filter'} />
      </div>

      {!loading && inactiveStudents > 0 && (
        <NoticeBar tone="sky" emoji="💤">
          {inactiveStudents} inactive student{inactiveStudents === 1 ? '' : 's'} hidden in the roll — review them any time.
        </NoticeBar>
      )}

      {/* ==================== PER-CLASS BREAKDOWN ==================== */}
      {classStats.length > 0 && (
        <div className="space-y-2.5">
          <SectionTitle emoji="🏫" title="Students Per Class"
            sub={`Tap a class to filter the list below · ${sessionName}`} />
          <TabCards dense theme={theme} cols="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6"
            active={String(filterClass)}
            onChange={k => setFilterClass(Number(k) || 0)}
            tabs={[
              { key: '0', label: 'All Classes', desc: `${maleStudents}♂ / ${femaleStudents}♀ on this page`, emoji: '🎒', count: totalStudents },
              ...classStats.map((cs, ci) => ({
                key: String(cs.class_id),
                label: cs.class_name,
                desc: `${cs.male}♂ / ${cs.female}♀`,
                emoji: CLASS_EMOJI[ci % CLASS_EMOJI.length],
                count: cs.total,
              })),
            ]} />
        </div>
      )}

      {/* ==================== FILTERS ==================== */}
      <Panel className="p-3.5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-auto sm:min-w-[170px]">
            <Field label="📅 Session">
              <SearchableSelect className={inp} value={filterYear} onChange={val => { setFilterYear(Number(val)); }} options={yearOptions} />
            </Field>
          </div>
          <div className="w-full sm:w-auto sm:min-w-[160px]">
            <Field label="🏫 Class">
              <SearchableSelect className={inp} value={filterClass} onChange={val => setFilterClass(Number(val))}
                options={[{ value: 0, label: 'All Classes' }, ...classRooms.map(c => ({ value: c.id, label: c.name }))]} />
            </Field>
          </div>
          <div className="flex-1 min-w-[200px] pb-0.5">
            <SearchInput value={search} onChange={setSearch} placeholder="Name, admission no, parent…" />
          </div>
          <Chips theme={theme} value={filterStatus} onChange={setFilterStatus}
            items={[{ key: '', label: '🌈 All', count: totalStudents },
              { key: 'true', label: '💚 Active', count: activeStudents },
              { key: 'false', label: '⭕ Inactive', count: inactiveStudents }]} />
          <button onClick={() => { setSearch(''); setFilterClass(0); setFilterStatus(''); setFilterYear(0); }}
            className="px-3.5 py-2 rounded-full bg-white text-slate-500 text-xs font-bold border border-slate-100 hover:bg-slate-50 hover:text-slate-700 transition-all">
            🧹 Clear
          </button>
        </div>
      </Panel>

      {/* ==================== STUDENT LIST ==================== */}
      <div className="space-y-2.5">
        <SectionTitle emoji="🎒" title="Student Directory"
          sub={`Showing ${data?.results.length || 0} of ${totalStudents} · ${activeStudents} active on this page${filterClass ? ` · ${classStats.find(c => c.class_id === filterClass)?.class_name || 'Class filter'}` : ''}`}
          right={
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button onClick={() => setShowImport(true)}
                className="px-3.5 py-2.5 bg-white/80 backdrop-blur-md border border-emerald-100 text-emerald-600 hover:bg-emerald-50 hover:border-emerald-200 text-sm font-bold rounded-2xl transition-all flex items-center gap-1.5">
                📥 Import Excel
              </button>
              <AddButton theme={theme} onClick={openCreate} label="Add Student" />
            </div>
          } />

        {selectedIds.size > 0 && (
          <NoticeBar tone="rose" emoji="🗑️">
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <span className="font-bold">
                {selectedIds.size} student{selectedIds.size === 1 ? '' : 's'} selected
              </span>
              <div className="flex items-center gap-2">
                <button onClick={() => setSelectedIds(new Set())}
                  className="px-3 py-1.5 rounded-lg bg-white text-slate-500 text-xs font-bold border border-slate-200 hover:bg-slate-50 transition-all">
                  Clear selection
                </button>
                <button onClick={() => setShowBulkDeleteConfirm(true)}
                  className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-rose-500 to-rose-400 text-white text-xs font-bold shadow-sm hover:shadow-md transition-all">
                  🗑️ Delete Selected ({selectedIds.size})
                </button>
              </div>
            </div>
          </NoticeBar>
        )}

        <Panel>
          {loading ? (
            <LoadingState theme={theme} label="Finding students…" />
          ) : !data?.results.length ? (
            search.trim() || filterClass || filterStatus ? (
              <EmptyState theme={theme} emoji="🔍" title="No matching students"
                hint="No students match the current filters — try a different search, class or status."
                actionLabel="🧹 Clear Filters"
                onAction={() => { setSearch(''); setFilterClass(0); setFilterStatus(''); }} />
            ) : (
              <EmptyState theme={theme} emoji="🎒" title="No students yet"
                hint="Add your first student to get the roll started — it only takes a minute!"
                actionLabel="Add Student" onAction={openCreate} />
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Students</caption>
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th className="w-10">
                      <input type="checkbox" aria-label="Select all students on this page"
                        checked={allOnPageSelected} onChange={toggleAllOnPage}
                        className="w-4 h-4 accent-rose-500 cursor-pointer" />
                    </Th>
                    <Th className="w-12">S.N.</Th>
                    <Th>Student</Th>
                    <Th>Class</Th>
                    <Th>Gender</Th>
                    <Th className="hidden lg:table-cell">Father</Th>
                    <Th className="hidden xl:table-cell">Phone</Th>
                    <Th>Status</Th>
                    <Th align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((s, idx) => (
                    <Tr key={s.id} theme={theme}>
                      <td className="px-3 py-2.5">
                        <input type="checkbox" aria-label={`Select ${s.full_name}`}
                          checked={selectedIds.has(s.id)} onChange={() => toggleStudent(s.id)}
                          className="w-4 h-4 accent-rose-500 cursor-pointer" />
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-400">{(page - 1) * pageSize + idx + 1}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-2xl bg-gradient-to-br ${AVATAR_GRADS[idx % AVATAR_GRADS.length]} flex items-center justify-center text-white text-xs font-bold shadow-md ring-2 ring-white flex-shrink-0`}>
                            {s.first_name?.charAt(0)?.toUpperCase()}{s.last_name?.charAt(0)?.toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-700 truncate flex items-center gap-1.5">
                              <span>{GENDER_EMOJI[s.gender] || '🧑'}</span>{s.full_name}
                              {s.is_scholarship && <span title="Scholarship student">🎓</span>}
                              {s.is_bus_holder && <span title="Bus holder">🚌</span>}
                            </p>
                            <p className="text-[11px] text-slate-400 font-mono truncate">{s.admission_no || '—'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone="sky">🏫 {s.class_room_name || '—'}</Badge>
                        {s.section_name && (
                          <p className="text-[10px] text-slate-400 font-semibold mt-1">✂️ {s.section_name}</p>
                        )}
                      </td>
                      <td className="px-3 py-2.5"><Badge tone={s.gender === 'F' ? 'rose' : s.gender === 'M' ? 'indigo' : 'slate'}>{genderLabel(s.gender)}</Badge></td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 truncate max-w-[160px] hidden lg:table-cell">{s.father_name || '—'}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 font-mono hidden xl:table-cell">{s.phone || s.father_phone || '—'}</td>
                      <td className="px-3 py-2.5"><StatusPill active={s.is_active} /></td>
                      <td className="px-3 py-2.5">
                        <RowActions
                          extra={
                            <button onClick={() => openDetail(s.id)} title="View"
                              className="px-3 py-1.5 text-xs font-bold text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors">
                              View
                            </button>
                          }
                          onEdit={() => openEdit(s)}
                          onDelete={() => openDelete(s.id, s.full_name)} />
                      </td>
                    </Tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        {/* ==================== PAGINATION ==================== */}
        {data && data.count > pageSize && (
          <Panel className="px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                📖 Showing <span className="font-bold text-slate-700">{(page - 1) * pageSize + 1}</span>
                {' - '}
                <span className="font-bold text-slate-700">{Math.min(page * pageSize, data.count)}</span>
                {' of '}
                <span className="font-bold text-slate-700">{data.count}</span> students
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={page <= 1}
                  onClick={() => { setPage(p => p - 1); load({ search, current_class: filterClass, is_active: filterStatus, page: page - 1 }); }}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                >
                  ← Prev
                </button>
                {Array.from({ length: Math.min(5, Math.ceil(data.count / pageSize)) }, (_, i) => {
                  const totalPages = Math.ceil(data.count / pageSize);
                  let startPage = Math.max(1, page - 2);
                  if (startPage + 4 > totalPages) startPage = Math.max(1, totalPages - 4);
                  const pageNum = startPage + i;
                  if (pageNum > totalPages) return null;
                  return (
                    <button
                      key={pageNum}
                      onClick={() => { setPage(pageNum); load({ search, current_class: filterClass, is_active: filterStatus, page: pageNum }); }}
                      className={`w-8 h-8 rounded-xl text-xs font-bold transition-all ${
                        pageNum === page
                          ? `bg-gradient-to-r ${theme.btn} text-white shadow-md ${theme.btnShadow}`
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-sky-50 hover:text-sky-600'
                      }`}
                    >
                      {pageNum}
                    </button>
                  );
                })}
                <button
                  disabled={page >= Math.ceil(data.count / pageSize)}
                  onClick={() => { setPage(p => p + 1); load({ search, current_class: filterClass, is_active: filterStatus, page: page + 1 }); }}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                >
                  Next →
                </button>
              </div>
            </div>
          </Panel>
        )}
      </div>


      {/* ==================== VIEW DETAIL MODAL ==================== */}
      {showDetail && detailStudent && (
        <Modal wide theme={theme} emoji="🎒" title={detailStudent.full_name}
          subtitle={`${detailStudent.admission_no || '—'} · ${detailStudent.class_room_name || 'Unassigned'}`}
          onClose={() => setShowDetail(false)}
          footer={
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowDetail(false)} className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">Close</button>
              <button onClick={() => { setShowDetail(false); openEdit(detailStudent); }}
                className={`px-5 py-2 text-sm font-bold bg-gradient-to-r ${theme.btn} text-white rounded-xl shadow-lg ${theme.btnShadow} hover:shadow-xl transition-all`}>
                ✏️ Edit
              </button>
            </div>
          }>
          <div className="space-y-3.5">
            <div className="flex items-center gap-4 p-4 rounded-2xl bg-gradient-to-r from-sky-50 to-indigo-50 border border-sky-100">
              <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${AVATAR_GRADS[0]} flex items-center justify-center text-white text-xl font-bold shadow-md ring-2 ring-white shrink-0`}>
                {detailStudent.first_name?.charAt(0)}{detailStudent.last_name?.charAt(0)}
              </div>
              <div className="min-w-0">
                <p className="text-base font-extrabold text-slate-800 font-heading truncate">
                  {GENDER_EMOJI[detailStudent.gender] || '🧑'} {detailStudent.full_name}
                </p>
                <p className="text-[11px] text-slate-400 font-mono truncate">
                  {detailStudent.symbol_no ? `Symbol ${detailStudent.symbol_no}` : detailStudent.roll_no ? `Roll ${detailStudent.roll_no}` : 'No roll number'}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  <StatusPill active={detailStudent.is_active} />
                  <Badge tone="sky">🏫 {detailStudent.class_room_name || 'Unassigned'}{detailStudent.section_name ? ` · ${detailStudent.section_name}` : ''}</Badge>
                  {detailStudent.student_type_name && <Badge tone="violet">🎫 {detailStudent.student_type_name}</Badge>}
                  {detailStudent.is_scholarship && <Badge tone="amber">🎓 {detailStudent.scholarship_percent}%</Badge>}
                </div>
              </div>
            </div>

            {/* One card for everything beyond the classroom: the bus seat and the
                bed, with what each costs. A single place answers "what does this
                family owe for services" instead of making the reader check two
                modules and work out the total. */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className={`p-3 rounded-2xl border ${detailStudent.transport_route_name
                ? 'bg-gradient-to-br from-indigo-50/70 to-sky-50/50 border-indigo-100'
                : 'bg-slate-50/70 border-slate-100'}`}>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="text-xs font-extrabold text-slate-700 font-heading">🚌 Transport</p>
                  {detailStudent.transport_route_name
                    ? <Badge tone="emerald">Active</Badge>
                    : <Badge tone="slate">Not Applicable</Badge>}
                </div>
                {detailStudent.transport_route_name ? (
                  <div className="space-y-1 text-[11px]">
                    <p className="text-slate-500">
                      Route <b className="text-slate-700">{detailStudent.transport_route_name}</b>
                    </p>
                    <p className="text-slate-500">
                      Pickup Point <b className="text-slate-700">{detailStudent.transport_stop_name || 'Whole route'}</b>
                    </p>
                    <p className="text-slate-500">
                      Bus{' '}
                      {detailStudent.transport_vehicle_no
                        ? <b className="text-slate-700">{detailStudent.transport_vehicle_no}</b>
                        : <span className="text-amber-600 font-semibold">not assigned</span>}
                      {detailStudent.transport_seat_no && ` · Seat ${detailStudent.transport_seat_no}`}
                    </p>
                    <p className="text-slate-500">
                      Monthly Fare{' '}
                      {Number(detailStudent.transport_fare) > 0
                        ? <b className="text-emerald-700 font-mono">Rs. {Number(detailStudent.transport_fare).toLocaleString()}</b>
                        : <span className="text-amber-600 font-semibold">not set</span>}
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">This student does not use the school bus.</p>
                )}
              </div>

              <div className={`p-3 rounded-2xl border ${detailStudent.hostel_room
                ? 'bg-gradient-to-br from-violet-50/70 to-indigo-50/50 border-violet-100'
                : 'bg-slate-50/70 border-slate-100'}`}>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <p className="text-xs font-extrabold text-slate-700 font-heading">🏠 Hostel</p>
                  {detailStudent.hostel_room
                    ? <Badge tone="emerald">Active</Badge>
                    : <Badge tone="slate">Not Applicable</Badge>}
                </div>
                {detailStudent.hostel_room ? (
                  <div className="space-y-1 text-[11px]">
                    <p className="text-slate-500">
                      Hostel <b className="text-slate-700">{detailStudent.hostel_name}</b>
                    </p>
                    <p className="text-slate-500">
                      Room <b className="text-slate-700">{detailStudent.hostel_room}</b>
                      {detailStudent.hostel_bed ? ` · Bed ${detailStudent.hostel_bed}` : ''}
                    </p>
                    <p className="text-slate-500">
                      Monthly Charge{' '}
                      {Number(detailStudent.hostel_charge) > 0
                        ? <b className="text-emerald-700 font-mono">Rs. {Number(detailStudent.hostel_charge).toLocaleString()}</b>
                        : <span className="text-amber-600 font-semibold">not set</span>}
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">This student is a day scholar.</p>
                )}
              </div>
            </div>

            {[
              {
                section: 'Personal', emoji: '👤', cls: 'border-sky-100 bg-sky-50/50', items: [
                  ['Gender', genderLabel(detailStudent.gender)],
                  ['DOB', detailStudent.date_of_birth_bs || detailStudent.date_of_birth],
                  ['Blood Group', detailStudent.blood_group], ['Nationality', detailStudent.nationality],
                  ['Religion', detailStudent.religion], ['Phone', detailStudent.phone], ['Email', detailStudent.email],
                ],
              },
              {
                section: 'Family', emoji: '👨‍👩‍👧', cls: 'border-sky-100 bg-sky-50/50', items: [
                  ['Father', detailStudent.father_name], ['Father Phone', detailStudent.father_phone],
                  ['Mother', detailStudent.mother_name], ['Mother Phone', detailStudent.mother_phone],
                  ['Guardian', detailStudent.guardian_name], ['Guardian Phone', detailStudent.guardian_phone],
                ],
              },
              {
                section: 'Academics', emoji: '📚', cls: 'border-violet-100 bg-violet-50/50', items: [
                  ['Class', detailStudent.class_room_name], ['Section', detailStudent.section_name],
                  ['Student Type', detailStudent.student_type_name], ['Batch', detailStudent.batch_name],
                  ['Group', detailStudent.group_name],
                  ['Scholarship', detailStudent.is_scholarship ? `${detailStudent.scholarship_percent}%` : ''],
                ],
              },
              {
                section: 'Address', emoji: '📍', cls: 'border-amber-100 bg-amber-50/50', items: [
                  ['Province', detailStudent.perm_province], ['District', detailStudent.perm_district],
                  ['Municipality', detailStudent.perm_municipality], ['Address', detailStudent.address],
                ],
              },
            ].map(group => (
              <div key={group.section} className={`rounded-2xl p-3.5 border ${group.cls}`}>
                <GroupLabel emoji={group.emoji}>{group.section}</GroupLabel>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 mt-2.5">
                  {group.items.map(([label, value]) => (
                    <div key={label as string} className="flex justify-between gap-3 border-b border-white/70 last:border-0 py-1">
                      <span className="text-xs text-slate-400 shrink-0">{label}:</span>
                      <span className="text-xs font-semibold text-slate-700 text-right truncate">{(value as string) || '-'}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {detailStudent.annual_income ? (
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-100">
                <GroupLabel emoji="💰">Annual Family Income</GroupLabel>
                <Money value={detailStudent.annual_income} tone="emerald" strong />
              </div>
            ) : null}
          </div>
        </Modal>
      )}

      {showImport && (
        <StudentImportModal
          onClose={() => setShowImport(false)}
          academicYear={filterYear || currentYear?.id || 0}
          yearLabel={filterYear ? sessionName : currentYear?.name}
          onImported={() => {
            load({ search, current_class: filterClass, is_active: filterStatus, academic_year: filterYear, page });
            if (filterYear) {
              students.perClassStats({ academic_year: filterYear })
                .then(r => setClassStats(r.data || []))
                .catch(() => setClassStats([]));
            }
          }}
        />
      )}

      <DeleteConfirmModal open={showDeleteConfirm} name={deleteName} label="Student" onConfirm={handleDelete} onCancel={() => setShowDeleteConfirm(false)} />

      {/* ==================== BULK DELETE CONFIRM ==================== */}
      {showBulkDeleteConfirm && (
        <Modal theme={theme} emoji="🗑️" title={`Delete ${selectedIds.size} student${selectedIds.size === 1 ? '' : 's'}?`}
          subtitle="This permanently removes the selected students"
          onClose={() => setShowBulkDeleteConfirm(false)}
          footer={
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowBulkDeleteConfirm(false)}
                className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">
                Cancel
              </button>
              <button onClick={handleBulkDelete} disabled={bulkDeleting}
                className="px-5 py-2 text-sm font-bold bg-gradient-to-r from-rose-500 to-rose-400 text-white rounded-xl shadow-lg shadow-rose-200/50 hover:shadow-xl transition-all disabled:opacity-50">
                {bulkDeleting ? 'Deleting…' : `Yes, Delete ${selectedIds.size}`}
              </button>
            </div>
          }>
          <div className="space-y-3 text-sm text-slate-600">
            <p>
              You are about to permanently delete <b className="font-extrabold">{selectedIds.size}</b> student
              {selectedIds.size === 1 ? '' : 's'}:
            </p>
            <div className="max-h-32 overflow-y-auto rounded-xl bg-rose-50/60 border border-rose-100 p-2.5 space-y-1">
              {selectedStudents.map(s => (
                <p key={s.id} className="text-[11px] text-rose-700 font-semibold">
                  {s.full_name} <span className="font-mono text-rose-400">({s.admission_no || '—'})</span>
                </p>
              ))}
            </div>
            <NoticeBar tone="rose" emoji="⚠️">This cannot be undone!</NoticeBar>
          </div>
        </Modal>
      )}

      {/* ==================== MOBILE FAB ==================== */}
      <button onClick={openCreate} aria-label="Add Student"
        className={`md:hidden fixed bottom-6 right-6 w-14 h-14 rounded-full bg-gradient-to-br ${theme.btn} text-white shadow-xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all z-40`}>
        <span className="text-2xl leading-none">＋</span>
      </button>
    </div>
  );
}
