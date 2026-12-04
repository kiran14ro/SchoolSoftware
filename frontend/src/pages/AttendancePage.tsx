import { useEffect, useState, useMemo } from 'react';
import { attendanceApi, students, classrooms, hrApi } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import type { Attendance, LeaveRequest, Student, Employee, ClassRoom } from '../types';
import toast from 'react-hot-toast';
import NepaliDateField from '../components/NepaliDateField';
import SearchableSelect from '../components/SearchableSelect';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import { getTodayBs, getLocalDateString, formatAdStrBs } from '../utils/nepaliDate';
import {
  THEMES, Theme, PageHeader, StatCard, TabCards, NoticeBar, SearchInput, Chips,
  Panel, SectionTitle, Th, Tr, LoadingState, EmptyState, AddButton, RowActions,
  Field, GroupLabel, Modal, ModalFooter, themeInputCls,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

type Section = 'mark' | 'leaves' | 'log';
type Entity = 'student' | 'teacher';

const STATUS_OPTIONS = ['Present', 'Absent', 'Late', 'Half-Day', 'Leave'];

const ENTITY_TABS = [
  { key: 'student' as Entity, label: 'Students', desc: 'Mark student attendance', emoji: '👨‍🎓' },
  { key: 'teacher' as Entity, label: 'Teachers', desc: 'Mark teacher attendance', emoji: '👩‍🏫' },
];

const SECTION_TABS = [
  { key: 'mark' as Section, label: 'Mark Attendance', desc: 'Roster + save', emoji: '🧑‍🏫' },
  { key: 'leaves' as Section, label: 'Leave Requests', desc: 'Approve or reject', emoji: '📝' },
  { key: 'log' as Section, label: 'Attendance Log', desc: 'Review past records', emoji: '📈' },
];

const STATUS_STYLES: Record<string, { fill: string; ring: string; dot: string; emoji: string; head: string }> = {
  Present: { fill: 'bg-gradient-to-br from-emerald-400 to-teal-500', ring: 'border-emerald-200', dot: 'bg-emerald-500', emoji: '✅', head: 'from-emerald-400 to-teal-500' },
  Absent: { fill: 'bg-gradient-to-br from-rose-400 to-rose-500', ring: 'border-rose-200', dot: 'bg-rose-500', emoji: '❌', head: 'from-rose-400 to-rose-500' },
  Late: { fill: 'bg-gradient-to-br from-amber-400 to-orange-500', ring: 'border-amber-200', dot: 'bg-amber-500', emoji: '⏰', head: 'from-amber-400 to-orange-500' },
  'Half-Day': { fill: 'bg-gradient-to-br from-sky-400 to-indigo-500', ring: 'border-sky-200', dot: 'bg-sky-500', emoji: '🕐', head: 'from-sky-400 to-indigo-500' },
  Leave: { fill: 'bg-gradient-to-br from-violet-400 to-indigo-500', ring: 'border-indigo-200', dot: 'bg-indigo-500', emoji: '🏖️', head: 'from-violet-400 to-indigo-500' },
};

export default function AttendancePage() {
  const { currentYear } = useActiveAcademicYear();
  const [entity, setEntity] = useState<Entity>('student');
  const [section, setSection] = useState<Section>('mark');

  const [date, setDate] = useState(getLocalDateString());
  const [dateBs, setDateBs] = useState(getTodayBs());
  const [classRooms, setClassRooms] = useState<ClassRoom[]>([]);
  const [selectedClass, setSelectedClass] = useState<number>(0);
  const [studentList, setStudentList] = useState<Student[]>([]);
  const [rosterStatus, setRosterStatus] = useState<Record<number, string>>({});

  const [teacherList, setTeacherList] = useState<Employee[]>([]);
  const [teacherRoster, setTeacherRoster] = useState<Record<number, { status: string; check_in: string; check_out: string }>>({});
  const [saving, setSaving] = useState(false);

  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [log, setLog] = useState<Attendance[]>([]);
  const [teacherLog, setTeacherLog] = useState<Attendance[]>([]);
  const [logLoading, setLogLoading] = useState(false);
  const [logDateBs, setLogDateBs] = useState(getTodayBs());
  const [logDateAd, setLogDateAd] = useState(getLocalDateString());
  const [logCounts, setLogCounts] = useState({ student: 0, teacher: 0 });

  const [leaveFilter, setLeaveFilter] = useState('all');
  const [logSearch, setLogSearch] = useState('');
  const [logFilter, setLogFilter] = useState('all');

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

  const confirmDelete = (id: number, name: string) => { setDeleteTarget({ id, name }); setShowDeleteConfirm(true); };
  const handleDelete = async (id: number) => { try { await attendanceApi.leaves.delete(id); toast.success('Deleted'); loadLeaves(); setShowDeleteConfirm(false); } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed'); } };

  useEffect(() => {
    students.list({ page_size: 1000, academic_year: currentYear?.id }).then(r => setStudentList(r.data.results || [])).catch(() => {});
    classrooms.list().then(r => setClassRooms(r.data.results || [])).catch(() => {});
    hrApi.employees.list({ page_size: 100 }).then(r => setTeacherList(r.data.results.filter((e: Employee) => e.is_active))).catch(() => {});
    loadLeaves(); loadLog(); loadTeacherLog();
  }, [currentYear?.id]);

  const loadLeaves = () => attendanceApi.leaves.list().then(r => setLeaves(r.data.results || [])).catch(() => {});
  const loadLog = () => {
    setLogLoading(true);
    attendanceApi.list({ date: logDateAd || undefined, page_size: 500 })
      .then(r => { setLog(r.data.results || []); setLogCounts(p => ({ ...p, student: r.data.count ?? (r.data.results || []).length })); })
      .catch(() => {}).finally(() => setLogLoading(false));
  };
  const loadTeacherLog = () => {
    setLogLoading(true);
    attendanceApi.list({ is_student: false, date: logDateAd || undefined, page_size: 500 })
      .then(r => { setTeacherLog(r.data.results || []); setLogCounts(p => ({ ...p, teacher: r.data.count ?? (r.data.results || []).length })); })
      .catch(() => {}).finally(() => setLogLoading(false));
  };
  const reloadActiveLog = () => (entity === 'student' ? loadLog() : loadTeacherLog());
  const clearLogDate = () => { setLogDateBs(''); setLogDateAd(''); };

  useEffect(() => {
    if (section !== 'log') return;
    reloadActiveLog();
  }, [logDateAd, entity, section]);

  const rosterList = useMemo(() => {
    if (!selectedClass) return [];
    return studentList.filter(s => s.current_class === selectedClass).sort((a, b) => String(a.roll_no).localeCompare(String(b.roll_no), undefined, { numeric: true }));
  }, [selectedClass, studentList]);

  const selectRosterClass = (id: number) => {
    setSelectedClass(Number(id));
    setRosterStatus({});
  };

  const setAllPresent = () => {
    const next: Record<number, string> = {};
    rosterList.forEach(s => { next[s.id] = 'Present'; });
    setRosterStatus(next);
  };

  const handleRosterSave = async () => {
    if (!date || !selectedClass) { toast.error('Select date and class'); return; }
    if (rosterList.length === 0) { toast.error('No students found in this class'); return; }
    setSaving(true);
    try {
      const records = rosterList.map(s => ({
        student: s.id,
        date,
        date_bs: dateBs,
        status: rosterStatus[s.id] || 'Present',
        is_student: true,
        remarks: '',
      }));
      const res = await attendanceApi.bulkSave(records);
      toast.success(`Saved ${res.data.total} records — ${res.data.created} new, ${res.data.updated} updated`);
      loadLog();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to save attendance'); }
    setSaving(false);
  };

  const updateTeacherEntry = (id: number, field: 'status' | 'check_in' | 'check_out', value: string) => {
    setTeacherRoster(prev => ({ ...prev, [id]: { ...(prev[id] || { status: 'Present', check_in: '', check_out: '' }), [field]: value } }));
  };

  const setAllTeachersPresent = () => {
    const next: Record<number, { status: string; check_in: string; check_out: string }> = {};
    teacherList.forEach(t => { next[t.id] = { status: 'Present', check_in: '', check_out: '' }; });
    setTeacherRoster(next);
  };

  const handleTeacherRosterSave = async () => {
    if (!date) { toast.error('Select a date'); return; }
    if (teacherList.length === 0) { toast.error('No teachers found'); return; }
    setSaving(true);
    try {
      const records = teacherList.map(t => {
        const entry = teacherRoster[t.id] || { status: 'Present', check_in: '', check_out: '' };
        return { teacher: t.id, date, date_bs: dateBs, is_student: false, status: entry.status, check_in: entry.check_in, check_out: entry.check_out, remarks: '' };
      });
      const res = await attendanceApi.bulkSave(records);
      toast.success(`Saved ${res.data.total} records — ${res.data.created} new, ${res.data.updated} updated`);
      loadTeacherLog();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to save attendance'); }
    setSaving(false);
  };

  const [leaveModal, setLeaveModal] = useState(false);
  const [leaveForm, setLeaveForm] = useState<Partial<LeaveRequest>>({});
  const [leaveEditing, setLeaveEditing] = useState<number | null>(null);

  const openLeaveModal = (l?: LeaveRequest) => {
    setLeaveEditing(l?.id ?? null);
    setLeaveForm(l ? { leave_type: l.leave_type, start_date: l.start_date, end_date: l.end_date, reason: l.reason, student: l.student, employee: l.employee } : { leave_type: '', start_date: '', end_date: '', reason: '', student: null, employee: null });
    setLeaveModal(true);
  };

  const handleLeaveSubmit = async () => {
    try {
      if (leaveEditing) await attendanceApi.leaves.update(leaveEditing, leaveForm);
      else await attendanceApi.leaves.create(leaveForm);
      toast.success(leaveEditing ? 'Leave updated' : 'Leave created');
      setLeaveModal(false); loadLeaves();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to save leave'); }
  };

  const handleLeaveStatus = async (id: number, status: string) => {
    try { await attendanceApi.leaves.update(id, { status } as any); toast.success(`Leave ${status}`); loadLeaves(); }
    catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to update leave'); }
  };

  const entityLeaves = useMemo(() => leaves.filter(l => entity === 'student' ? l.student : l.employee), [leaves, entity]);
  const pendingCount = entityLeaves.filter(l => l.status === 'Pending').length;
  const activeLog = entity === 'student' ? log : teacherLog;
  const activeLogCount = entity === 'student' ? logCounts.student : logCounts.teacher;

  const who = entity === 'student' ? 'Student' : 'Teacher';
  const whoLower = entity;

  const marksToday = () => activeLog.filter(a => a.date === date).length;

  /* ----------------------------- filters ----------------------------- */

  const leaveRows = useMemo(
    () => (leaveFilter === 'all' ? entityLeaves : entityLeaves.filter(l => l.status === leaveFilter)),
    [entityLeaves, leaveFilter],
  );

  const logRows = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return activeLog.filter(a => {
      if (logFilter !== 'all' && a.status !== logFilter) return false;
      if (!q) return true;
      return `${a.student_name || ''} ${a.teacher_name || ''} ${a.date} ${a.date_bs || ''} ${a.status} ${a.remarks || ''} ${a.check_in || ''} ${a.check_out || ''}`.toLowerCase().includes(q);
    });
  }, [activeLog, logSearch, logFilter]);

  const countByStatus = (list: Attendance[], s: string) => list.filter(a => a.status === s).length;
  const countLeave = (s: string) => entityLeaves.filter(l => l.status === s).length;

  const entityTabs = ENTITY_TABS.map(t => ({
    ...t,
    count: t.key === 'student' ? studentList.length : teacherList.length,
  }));

  const sectionTabs = SECTION_TABS.map(t => ({
    ...t,
    desc: t.key === 'mark' ? `${who} roster`
      : t.key === 'leaves' ? `${who} leave applications`
        : `${who} records`,
    count: t.key === 'mark' ? (entity === 'student' ? rosterList.length : teacherList.length)
      : t.key === 'leaves' ? entityLeaves.length
        : activeLogCount,
  }));

  /* ----------------------------- helpers ----------------------------- */

  const statusBadge = (s: string) => {
    const styles: Record<string, string> = {
      Present: 'bg-emerald-50 text-emerald-700',
      Absent: 'bg-rose-50 text-rose-600',
      Late: 'bg-amber-50 text-amber-700',
      'Half-Day': 'bg-sky-50 text-sky-700',
      Leave: 'bg-indigo-50 text-indigo-700',
      Approved: 'bg-emerald-50 text-emerald-700',
      Rejected: 'bg-rose-50 text-rose-600',
      Pending: 'bg-amber-50 text-amber-700',
    };
    const icons: Record<string, string> = { Present: '✅', Absent: '❌', Late: '⏰', 'Half-Day': '🕐', Leave: '🏖️', Approved: '✅', Rejected: '❌', Pending: '⏳' };
    const st = STATUS_STYLES[s];
    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${styles[s] || 'bg-slate-100 text-slate-600'}`}>
        {st && <span className={`w-1.5 h-1.5 rounded-full ${st.dot} animate-pulse`} />}
        <span className="text-xs">{icons[s]}</span> {s}
      </span>
    );
  };

  const rowStatusPills = (value: string, onChange: (v: string) => void, align: 'center' | 'left' = 'center') => (
    <div className={`flex items-center gap-1 whitespace-nowrap ${align === 'center' ? 'justify-center' : 'justify-start'}`}>
      {STATUS_OPTIONS.map(st => {
        const active = value === st;
        const stl = STATUS_STYLES[st];
        const label = st === 'Half-Day' ? 'Half Day' : st;
        return (
          <button key={st} type="button"
            onClick={() => onChange(st)}
            className={`px-2 py-1 rounded-full text-[10px] font-bold border transition-all duration-200 active:scale-90 flex items-center gap-1 whitespace-nowrap ${
              active ? `${stl.fill} text-white border-transparent shadow-md`
                : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300 hover:text-slate-700'
            }`}>
            <span>{stl.emoji}</span>
            {label}
          </button>
        );
      })}
    </div>
  );

  const saveBtnCls = "px-4 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all disabled:opacity-50 disabled:scale-100 flex items-center gap-2";
  const markAllCls = "px-3.5 py-2 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full hover:bg-emerald-100 transition-all hover:scale-105 active:scale-95";

  /* ============================== PAGE ============================== */

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="📅" title="Attendance"
        subtitle="Mark attendance, approve leaves & track daily logs"
        badge={{ emoji: '✅', value: marksToday(), label: 'Marked Today' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="👨‍🎓" label="Students" value={studentList.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="👩‍🏫" label="Teachers" value={teacherList.length} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="🏫" label="Classes" value={classRooms.length} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="✅" label="Marked Today" value={marksToday()} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="⏳" label="Pending Leaves" value={pendingCount} tint="bg-amber-400" />
      </div>

      <TabCards dense theme={theme} cols="grid-cols-1 sm:grid-cols-2"
        tabs={entityTabs} active={entity} onChange={k => setEntity(k as Entity)} />

      <TabCards dense theme={theme} cols="grid-cols-1 sm:grid-cols-3"
        tabs={sectionTabs} active={section} onChange={k => setSection(k as Section)} />

      {pendingCount > 0 && section === 'leaves' && (
        <NoticeBar tone="amber" emoji="⏳">
          {pendingCount} {whoLower} leave request{pendingCount === 1 ? '' : 's'} waiting for a thumbs up — approve or reject below 👀
        </NoticeBar>
      )}

      {/* ===== MARK ATTENDANCE ===== */}
      {section === 'mark' && (
        <div className="animate-fadeIn space-y-3.5">
          {entity === 'student' ? (
            <Panel>
              <div className="p-4 space-y-3.5">
                <SectionTitle emoji="👨‍🎓" title="Student Roster"
                  sub={`Pick date & class, tap a status, then save · ${rosterList.length} loaded`}
                  right={rosterList.length > 0
                    ? <button onClick={setAllPresent} className={markAllCls}>✅ Mark all present</button>
                    : undefined} />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <NepaliDateField label="Date" value={dateBs} onChange={v => setDateBs(v)} onAdChange={v => setDate(v)} />
                  <Field label="Class">
                    <SearchableSelect className={inp} value={selectedClass} onChange={selectRosterClass}
                      options={[{ value: 0, label: 'Select Class' }, ...classRooms.map(c => ({ value: c.id, label: `${c.name} (${studentList.filter(s => s.current_class === c.id).length})` }))]} />
                  </Field>
                </div>
              </div>

              {rosterList.length === 0 ? (
                <EmptyState theme={theme} emoji="📚"
                  title={selectedClass ? 'No students in this class yet' : 'Select a class to load the roster'}
                  hint={selectedClass ? 'Add students to this class first.' : 'Students will appear in a grid for quick marking.'} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Attendance</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th>Student</Th>
                        <Th className="hidden sm:table-cell">Roll / Section</Th>
                        <Th align="right">Status</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {rosterList.map(s => (
                        <Tr key={s.id} theme={theme}>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center text-white text-[11px] font-bold shadow-md ring-2 ring-white shrink-0">
                                {s.full_name?.charAt(0)?.toUpperCase() || 'S'}
                              </span>
                              <div className="min-w-0">
                                <p className="font-bold text-slate-700 truncate">{s.full_name}</p>
                                <p className="text-[11px] text-slate-400 truncate">{s.admission_no}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 hidden sm:table-cell">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600">{s.roll_no || '-'}</span>
                              {s.section_name && <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700">{s.section_name}</span>}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            {rowStatusPills(rosterStatus[s.id] || 'Present', v => setRosterStatus(prev => ({ ...prev, [s.id]: v })))}
                          </td>
                        </Tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {rosterList.length > 0 && (
                <div className="flex justify-end p-4 border-t border-slate-100 bg-slate-50/60">
                  <button onClick={handleRosterSave} disabled={saving} className={saveBtnCls}>
                    {saving
                      ? <><span className="animate-spin w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full" /> Saving…</>
                      : <>💾 Save {rosterList.length} Records</>}
                  </button>
                </div>
              )}
            </Panel>
          ) : (
            <Panel>
              <div className="p-4 space-y-3.5">
                <SectionTitle emoji="👩‍🏫" title="Teacher Roster"
                  sub={`Mark attendance for all ${teacherList.length} teachers`}
                  right={teacherList.length > 0
                    ? <button onClick={setAllTeachersPresent} className={markAllCls}>✅ Mark all present</button>
                    : undefined} />

                <div className="max-w-xs">
                  <NepaliDateField label="Date" value={dateBs} onChange={v => setDateBs(v)} onAdChange={v => setDate(v)} />
                </div>
              </div>

              {teacherList.length === 0 ? (
                <EmptyState theme={theme} emoji="👩‍🏫" title="No teachers found" hint="Add staff under HR first." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Attendance</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th>Teacher</Th>
                        <Th className="hidden xl:table-cell">Department</Th>
                        <Th>Status</Th>
                        <Th align="right">Check In</Th>
                        <Th align="right">Check Out</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {teacherList.map(t => {
                        const entry = teacherRoster[t.id] || { status: 'Present', check_in: '', check_out: '' };
                        return (
                          <Tr key={t.id} theme={theme}>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2.5">
                                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-400 to-indigo-500 flex items-center justify-center text-white text-[11px] font-bold shadow-md ring-2 ring-white shrink-0">
                                  {(t.full_name || t.first_name)?.charAt(0)?.toUpperCase() || 'T'}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-700 truncate">{t.full_name || `${t.first_name} ${t.last_name}`}</p>
                                  <p className="text-[11px] text-slate-400 font-mono">{t.employee_code}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 hidden xl:table-cell">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700">
                                {t.designation_name || t.department_name || '-'}
                              </span>
                            </td>
                            <td className="px-3 py-2.5">
                              {rowStatusPills(entry.status, v => updateTeacherEntry(t.id, 'status', v), 'left')}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <input type="time" value={entry.check_in} onChange={e => updateTeacherEntry(t.id, 'check_in', e.target.value)}
                                className="inline-block w-24 px-2.5 py-1.5 border border-slate-200 rounded-xl text-[11px] text-slate-600 bg-white focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300 outline-none transition-all" />
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <input type="time" value={entry.check_out} onChange={e => updateTeacherEntry(t.id, 'check_out', e.target.value)}
                                className="inline-block w-24 px-2.5 py-1.5 border border-slate-200 rounded-xl text-[11px] text-slate-600 bg-white focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300 outline-none transition-all" />
                            </td>
                          </Tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {teacherList.length > 0 && (
                <div className="flex justify-end p-4 border-t border-slate-100 bg-slate-50/60">
                  <button onClick={handleTeacherRosterSave} disabled={saving} className={saveBtnCls}>
                    {saving
                      ? <><span className="animate-spin w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full" /> Saving…</>
                      : <>💾 Save {teacherList.length} Records</>}
                  </button>
                </div>
              )}
            </Panel>
          )}
        </div>
      )}

      {/* ===== LEAVE REQUESTS ===== */}
      {section === 'leaves' && (
        <div className="animate-fadeIn space-y-3.5">
          <SectionTitle emoji="🏖️" title="Leave Requests"
            sub={`${entityLeaves.length} ${whoLower} application${entityLeaves.length === 1 ? '' : 's'} · ${pendingCount} pending`}
            right={<AddButton theme={theme} onClick={() => openLeaveModal()} label="New Leave" />} />

          <Chips theme={theme} value={leaveFilter} onChange={setLeaveFilter} items={[
            { key: 'all', label: '🌈 All', count: entityLeaves.length },
            { key: 'Pending', label: '⏳ Pending', count: countLeave('Pending') },
            { key: 'Approved', label: '✅ Approved', count: countLeave('Approved') },
            { key: 'Rejected', label: '❌ Rejected', count: countLeave('Rejected') },
          ]} />

          <Panel>
            {leaveRows.length === 0 ? (
              <EmptyState theme={theme} emoji="🏖️"
                title={entityLeaves.length === 0 ? `No ${whoLower} leave requests` : 'No matching requests'}
                hint={entityLeaves.length === 0 ? 'All clear! No pending requests.' : 'Try a different status chip.'}
                actionLabel="New Leave Request" onAction={() => openLeaveModal()} />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Attendance</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th>Applicant</Th>
                      <Th>Type</Th>
                      <Th>Dates</Th>
                      <Th className="hidden xl:table-cell">Reason</Th>
                      <Th>Status</Th>
                      <Th align="right">Actions</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaveRows.map(l => (
                      <Tr key={l.id} theme={theme}>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-sm font-bold text-white shadow-md shrink-0 ${
                              l.status === 'Pending' ? 'bg-gradient-to-br from-amber-400 to-orange-500'
                                : l.status === 'Approved' ? 'bg-gradient-to-br from-emerald-400 to-teal-500'
                                  : 'bg-gradient-to-br from-rose-400 to-rose-500'}`}>
                              {l.leave_type?.charAt(0) || 'L'}
                            </span>
                            <span className="font-bold text-slate-700 truncate">
                              {(l as any).student_name || (l as any).employee_name || `${l.student || l.employee || '-'}`}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-violet-50 text-violet-700">🏖️ {l.leave_type}</span>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-500 whitespace-nowrap">
                          {formatAdStrBs(l.start_date)} <span className="text-slate-300">→</span> {formatAdStrBs(l.end_date)}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-400 max-w-[220px] truncate hidden xl:table-cell">
                          {l.reason ? `“${l.reason}”` : '—'}
                        </td>
                        <td className="px-3 py-2.5">{statusBadge(l.status)}</td>
                        <td className="px-3 py-2.5">
                          <RowActions
                            extra={l.status === 'Pending' ? (
                              <>
                                <button onClick={() => handleLeaveStatus(l.id, 'Approved')} title="Approve"
                                  className="px-3 py-1.5 text-xs font-bold text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors">Approve</button>
                                <button onClick={() => handleLeaveStatus(l.id, 'Rejected')} title="Reject"
                                  className="px-3 py-1.5 text-xs font-bold text-rose-500 hover:bg-rose-50 rounded-xl transition-colors">Reject</button>
                              </>
                            ) : null}
                            onEdit={l.status !== 'Pending' ? () => openLeaveModal(l) : undefined}
                            onDelete={l.status !== 'Pending' ? () => confirmDelete(l.id, `Leave request #${l.id}`) : undefined} />
                        </td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* ===== ATTENDANCE LOG ===== */}
      {section === 'log' && (
        <div className="animate-fadeIn space-y-3.5">
          <SectionTitle emoji="📈" title={`${who} Attendance Log`}
            sub={`${activeLogCount} record${activeLogCount === 1 ? '' : 's'}${activeLogCount > activeLog.length ? ` (latest ${activeLog.length})` : ''}${logDateAd ? ` · ${formatAdStrBs(logDateAd)}` : ' · all dates'}`}
            right={
              <div className="flex items-center gap-2 flex-wrap">
                <button onClick={reloadActiveLog}
                  className="px-3.5 py-2 text-xs font-bold text-sky-600 bg-sky-50 border border-sky-100 rounded-full hover:bg-sky-100 transition-all flex items-center gap-1.5">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182" /></svg>
                  Refresh
                </button>
                {logDateBs && (
                  <button onClick={clearLogDate}
                    className="px-3.5 py-2 text-xs font-bold text-indigo-600 bg-indigo-50 border border-indigo-100 rounded-full hover:bg-indigo-100 transition-all">
                    🌈 All dates
                  </button>
                )}
              </div>
            } />

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-48">
              <NepaliDateField value={logDateBs} onChange={v => setLogDateBs(v)} onAdChange={v => setLogDateAd(v)} />
            </div>
            <SearchInput value={logSearch} onChange={setLogSearch} placeholder="Search name, date, remarks…" />
          </div>

          <Chips theme={theme} value={logFilter} onChange={setLogFilter} items={[
            { key: 'all', label: '🌈 All', count: activeLog.length },
            { key: 'Present', label: '✅ Present', count: countByStatus(activeLog, 'Present') },
            { key: 'Absent', label: '❌ Absent', count: countByStatus(activeLog, 'Absent') },
            { key: 'Late', label: '⏰ Late', count: countByStatus(activeLog, 'Late') },
            { key: 'Half-Day', label: '🕐 Half Day', count: countByStatus(activeLog, 'Half-Day') },
            { key: 'Leave', label: '🏖️ Leave', count: countByStatus(activeLog, 'Leave') },
          ]} />

          <Panel>
            {logLoading ? (
              <LoadingState theme={theme} label="Loading attendance records…" />
            ) : activeLog.length === 0 ? (
              <EmptyState theme={theme} emoji="📭"
                title={`No ${whoLower} attendance records${logDateAd ? ` on ${formatAdStrBs(logDateAd)}` : ''}`}
                hint="Records will appear here once attendance is marked." />
            ) : logRows.length === 0 ? (
              <EmptyState theme={theme} emoji="🔍" title="No matching records"
                hint="Try a different search term or clear the status chips." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Attendance</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th>Date</Th>
                      <Th>{who}</Th>
                      <Th>Status</Th>
                      <Th>Check In</Th>
                      <Th>Check Out</Th>
                      <Th className="hidden xl:table-cell">Remarks</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {logRows.map(a => (
                      <Tr key={a.id} theme={theme}>
                        <td className="px-3 py-2.5">
                          <span title={a.date} className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 whitespace-nowrap">
                            📅 {formatAdStrBs(a.date)}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <span className={`w-8 h-8 rounded-xl bg-gradient-to-br ${entity === 'student' ? 'from-sky-400 to-indigo-500' : 'from-violet-400 to-indigo-500'} flex items-center justify-center text-white text-[11px] font-bold shadow-md ring-2 ring-white shrink-0`}>
                              {((a.student_name || a.teacher_name || 'X')).slice(0, 1).toUpperCase()}
                            </span>
                            <span className="font-bold text-slate-700 truncate">
                              {entity === 'student' ? (a.student_name || a.student || '-') : ((a as any).teacher_name || a.teacher || '-')}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">{statusBadge(a.status)}</td>
                        <td className="px-3 py-2.5">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-emerald-50 text-emerald-700">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> {a.check_in || '-'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-rose-50 text-rose-600">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" /> {a.check_out || '-'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-400 max-w-[200px] truncate hidden xl:table-cell">{a.remarks || '—'}</td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* ===== LEAVE MODAL ===== */}
      {leaveModal && (
        <Modal theme={theme} emoji={leaveEditing ? '✏️' : '🏖️'}
          title={leaveEditing ? 'Edit Leave' : 'New Leave Request'}
          subtitle={`${who} leave application`}
          onClose={() => setLeaveModal(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setLeaveModal(false)} onSubmit={handleLeaveSubmit} submitLabel={leaveEditing ? 'Save Changes' : 'Save Leave'} />}>
          <div className="space-y-4">
            <GroupLabel emoji="🙋">Who is taking leave?</GroupLabel>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label={entity === 'student' ? 'Student' : 'Teacher'} required>
                <SearchableSelect className={inp} value={(entity === 'student' ? leaveForm.student : leaveForm.employee) || 0}
                  onChange={val => setLeaveForm(p => ({ ...p, [entity === 'student' ? 'student' : 'employee']: Number(val) || null }))}
                  placeholder={entity === 'student' ? 'Select Student' : 'Select Teacher'}
                  options={[{ value: 0, label: entity === 'student' ? 'Select Student' : 'Select Teacher' },
                    ...((entity === 'student' ? studentList : teacherList) as any[]).map(x => ({ value: x.id, label: `${x.full_name || x.first_name}${x.admission_no ? ` (${x.admission_no})` : ''}` }))]} />
              </Field>
              <Field label="Leave Type" required>
                <SearchableSelect className={inp} value={leaveForm.leave_type || ''} onChange={(val) => setLeaveForm(p => ({ ...p, leave_type: val }))}
                  options={[{ value: '', label: 'Select' }, { value: 'Sick', label: '🤒 Sick' }, { value: 'Casual', label: '🏖️ Casual' },
                    { value: 'Annual', label: '📅 Annual' }, { value: 'Maternity', label: '👶 Maternity' }, { value: 'Other', label: '📌 Other' }]} />
              </Field>
            </div>

            <GroupLabel emoji="🗓️">How long is the leave?</GroupLabel>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <NepaliDateField label="Start Date" value={leaveForm.start_date || ''} onChange={v => setLeaveForm(p => ({ ...p, start_date: v }))} />
              <NepaliDateField label="End Date" value={leaveForm.end_date || ''} onChange={v => setLeaveForm(p => ({ ...p, end_date: v }))} />
            </div>

            <Field label="Reason" hint="A short note helps approvers decide quickly.">
              <textarea rows={2} value={leaveForm.reason || ''} onChange={e => setLeaveForm(p => ({ ...p, reason: e.target.value }))}
                placeholder="Enter reason for leave…" className={`${inp} resize-none`} />
            </Field>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Leave Request"
        onConfirm={() => handleDelete(deleteTarget!.id)} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}
