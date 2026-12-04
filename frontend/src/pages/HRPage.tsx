import { useEffect, useMemo, useState } from 'react';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import { hrApi, examApi, classrooms, academicYears } from '../api';
import type {
  Department, Designation, Employee, TeacherSubjectAssignment,
  Subject, ClassRoom, AcademicYear,
} from '../types';
import NepaliDateField from '../components/NepaliDateField';
import SearchableSelect from '../components/SearchableSelect';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  inputCls, THEMES, StatCard, PageHeader, TabCards, NoticeBar, SearchInput, Chips,
  Panel, SectionTitle, EmptyState, LoadingState, AddButton, RowActions,
  Field, Modal, StatusPill, Th, Tr, GroupLabel, ToggleRow,
} from '../components/CuteUI';
import { mediaUrl } from '../utils/constants';
import toast from 'react-hot-toast';

const PROVINCES = [
  { value: '', label: 'Select Province' },
  { value: '1', label: 'Koshi' }, { value: '2', label: 'Madhesh' },
  { value: '3', label: 'Bagmati' }, { value: '4', label: 'Gandaki' },
  { value: '5', label: 'Lumbini' }, { value: '6', label: 'Karnali' },
  { value: '7', label: 'Sudurpashchim' },
];

const GENDER_EMOJI: Record<string, string> = { M: '👨', F: '👩', O: '🧑' };
const TYPE_EMOJI: Record<string, string> = {
  Permanent: '💎', Temporary: '⏳', Contract: '📝', Probation: '🌱', Intern: '🎓',
};

const TAB_META = [
  { key: 'departments', label: 'Departments', desc: 'Organisational units', emoji: '🏢' },
  { key: 'designations', label: 'Designations', desc: 'Job titles & grades', emoji: '🏷️' },
  { key: 'employees', label: 'Staff', desc: 'Teachers & employees', emoji: '👨‍🏫' },
] as const;

type TabKey = typeof TAB_META[number]['key'];

/* ---------------- shared bits ---------------- */

function Avatar({ employee, size = 'md' }: { employee: Employee; size?: 'sm' | 'md' | 'lg' }) {
  const dim = size === 'lg' ? 'w-20 h-20 text-2xl' : size === 'sm' ? 'w-8 h-8 text-xs' : 'w-10 h-10 text-sm';
  const name = employee.full_name || `${employee.first_name || ''} ${employee.last_name || ''}`.trim() || '?';
  const initials = `${employee.first_name?.[0] || ''}${employee.last_name?.[0] || ''}`.toUpperCase() || '?';

  if (employee.photo) {
    return (
      <img
        src={mediaUrl(employee.photo)}
        alt={name}
        className={`${dim} rounded-2xl object-cover ring-2 ring-white shadow-md shrink-0`}
      />
    );
  }
  const hues = ['from-rose-400 to-orange-300', 'from-sky-400 to-indigo-300', 'from-emerald-400 to-teal-300',
    'from-violet-400 to-indigo-300', 'from-amber-400 to-rose-300', 'from-cyan-400 to-sky-300'];
  const hue = hues[name.charCodeAt(0) % hues.length];
  return (
    <div className={`${dim} bg-gradient-to-br ${hue} rounded-2xl flex items-center justify-center text-white font-bold shadow-md shrink-0`}>
      {initials}
    </div>
  );
}
/* ============================ PAGE ============================ */

export default function HRPage() {
  const [tab, setTab] = useState<TabKey>('employees');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [d, g, e] = await Promise.all([
        hrApi.departments.list({ page_size: 500 }),
        hrApi.designations.list({ page_size: 500 }),
        hrApi.employees.list({ page_size: 500 }),
      ]);
      setDepartments(d.data.results || []);
      setDesignations(g.data.results || []);
      setEmployees(e.data.results || []);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not load HR records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadAll(); }, []);

  const activeEmployees = employees.filter(e => e.is_active);
  const teaching = employees.filter(e => (e.subject_count || 0) > 0);
  const newJoiners = employees.filter(e => e.joining_date &&
    (new Date().getTime() - new Date(e.joining_date).getTime()) < 1000 * 60 * 60 * 24 * 90);

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader theme={THEMES.sky} dense emoji="🏫" title="Staff &amp; Teachers" decor={['☁️', '✨', '💫']}
        subtitle="Your people, all in one happy place 💙"
        badge={{ emoji: '👨‍🏫', value: loading ? '—' : employees.length, label: 'Team Members' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="👨‍🏫" label="Total Staff" value={loading ? '—' : employees.length} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="💚" label="Active" value={loading ? '—' : activeEmployees.length} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="🏢" label="Departments" value={loading ? '—' : departments.length} tint="bg-indigo-400" />
        <StatCard dense theme={THEMES.sky} emoji="🏷️" label="Designations" value={loading ? '—' : designations.length} tint="bg-amber-400" />
        <StatCard dense theme={THEMES.sky} emoji="📚" label="Teachers Teaching" value={loading ? '—' : teaching.length} tint="bg-violet-400" />
      </div>

      <TabCards dense theme={THEMES.sky} cols="grid-cols-1 sm:grid-cols-3"
        tabs={TAB_META.map(t => ({ ...t, count: t.key === 'departments' ? departments.length
          : t.key === 'designations' ? designations.length : employees.length }))}
        active={tab} onChange={k => setTab(k as TabKey)} />

      {newJoiners.length > 0 && !loading && tab === 'employees' && (
        <NoticeBar tone="amber" emoji="🎉">
          {newJoiners.length} new {newJoiners.length === 1 ? 'joiner' : 'joiners'} in the last 90 days — say namaste! 🙏
        </NoticeBar>
      )}

      {tab === 'departments' && <DepartmentsTab departments={departments} reload={loadAll} />}
      {tab === 'designations' && <DesignationsTab designations={designations} departments={departments} reload={loadAll} />}
      {tab === 'employees' && (
        <EmployeesTab
          employees={employees} departments={departments} designations={designations}
          loading={loading} reload={loadAll}
        />
      )}
    </div>
  );
}

/* ======================== DEPARTMENTS ======================== */

function DepartmentsTab({ departments, reload }: { departments: Department[]; reload: () => void }) {
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Department | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', code: '', description: '', is_active: true });
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Department | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', code: '', description: '', is_active: true });
    setShowModal(true);
  };
  const openEdit = (d: Department) => {
    setEditing(d);
    setForm({ name: d.name, code: d.code, description: d.description || '', is_active: d.is_active });
    setShowModal(true);
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) { toast.error('Name is required'); return; }
    if (!form.code.trim()) { toast.error('Code is required'); return; }
    setSaving(true);
    try {
      if (editing) await hrApi.departments.update(editing.id, form);
      else await hrApi.departments.create(form);
      setShowModal(false);
      reload();
      toast.success(editing ? 'Department updated 🎉' : 'Department created 🎉');
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Error saving department');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await hrApi.departments.delete(deleteTarget.id);
      reload();
      toast.success('Department deleted 🗑️');
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Error deleting department');
    } finally {
      setDeleting(false); setShowDeleteConfirm(false); setDeleteTarget(null);
    }
  };

  const activeCount = departments.filter(d => d.is_active).length;

  return (
    <div className="animate-fadeIn space-y-4">
      <SectionTitle emoji="🏢" title="Departments"
        sub={`${activeCount} active of ${departments.length} total`}
        right={<AddButton theme={THEMES.sky} onClick={openCreate} label="Add Department" />} />

      <Panel>
        {!departments.length ? (
          <EmptyState theme={THEMES.sky} emoji="🏢" title="No departments yet"
            hint="Departments group your team — add your first one to get started."
            actionLabel="Add Department" onAction={openCreate} />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Staff & Teachers</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th>Department</Th>
                  <Th>Code</Th>
                  <Th>Members</Th>
                  <Th>Description</Th>
                  <Th>Status</Th>
                  <Th align="right" />
                </tr>
              </thead>
              <tbody>
                {departments.map(d => (
                  <Tr key={d.id} theme={THEMES.sky}>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-100 to-sky-100 flex items-center justify-center text-sm">🏢</span>
                        <span className="font-bold text-slate-700">{d.name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5"><span className="font-mono text-[11px] px-2 py-0.5 bg-slate-100 rounded-md text-slate-600">{d.code}</span></td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-sky-600">👥 {d.employee_count ?? 0}</span>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-400 max-w-xs truncate">{d.description || '—'}</td>
                    <td className="px-3 py-2.5"><StatusPill active={d.is_active} /></td>
                    <td className="px-3 py-2.5">
                      <RowActions onEdit={() => openEdit(d)} onDelete={() => { setDeleteTarget(d); setShowDeleteConfirm(true); }} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {showModal && (
        <Modal theme={THEMES.sky} emoji="🏢" title={editing ? 'Edit Department' : 'New Department'}
          subtitle={editing ? 'Update the department details' : 'Create a new organisational unit'}
          onClose={() => setShowModal(false)}
          footer={
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">Cancel</button>
              <button onClick={handleSubmit} disabled={saving}
                className="px-5 py-2 text-sm font-bold bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl shadow-lg shadow-sky-200/50 hover:shadow-xl transition-all disabled:opacity-50">
                {saving ? 'Saving…' : editing ? 'Save Changes' : 'Create'}
              </button>
            </div>
          }>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Name" required><input className={inputCls} value={form.name} placeholder="e.g. Science" onChange={e => setForm({ ...form, name: e.target.value })} /></Field>
              <Field label="Code" required><input className={inputCls} value={form.code} placeholder="e.g. SCI" onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} /></Field>
            </div>
            <Field label="Description">
              <textarea rows={3} className={inputCls} value={form.description} placeholder="What is this department about?" onChange={e => setForm({ ...form, description: e.target.value })} />
            </Field>
            <ToggleRow checked={form.is_active} onChange={v => setForm({ ...form, is_active: v })}
              title="Active" sub="This department is currently operational" />
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Department"
        deleting={deleting} onConfirm={handleDelete} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}

/* ======================== DESIGNATIONS ======================== */

function DesignationsTab({ designations, departments, reload }: {
  designations: Designation[]; departments: Department[]; reload: () => void;
}) {
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Designation | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', department: 0, grade: '', is_active: true });
  const [deptFilter, setDeptFilter] = useState<number | 'all'>('all');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Designation | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', department: deptFilter === 'all' ? 0 : deptFilter, grade: '', is_active: true });
    setShowModal(true);
  };
  const openEdit = (d: Designation) => {
    setEditing(d);
    setForm({ name: d.name, department: d.department || 0, grade: d.grade || '', is_active: d.is_active });
    setShowModal(true);
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) { toast.error('Name is required'); return; }
    if (!form.department) { toast.error('Department is required'); return; }
    setSaving(true);
    try {
      const payload: Record<string, any> = { ...form };
      if (editing) await hrApi.designations.update(editing.id, payload);
      else await hrApi.designations.create(payload);
      setShowModal(false);
      reload();
      toast.success(editing ? 'Designation updated 🎉' : 'Designation created 🎉');
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Error saving designation');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await hrApi.designations.delete(deleteTarget.id);
      reload();
      toast.success('Designation deleted 🗑️');
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Error deleting designation');
    } finally {
      setDeleting(false); setShowDeleteConfirm(false); setDeleteTarget(null);
    }
  };

  const rows = deptFilter === 'all' ? designations : designations.filter(d => d.department === deptFilter);

  return (
    <div className="animate-fadeIn space-y-4">
      <SectionTitle emoji="🏷️" title="Designations"
        sub={`${designations.length} job titles defined`}
        right={<AddButton theme={THEMES.sky} onClick={openCreate} label="Add Designation" />} />

      <Chips theme={THEMES.sky} value={String(deptFilter)} onChange={k => setDeptFilter(k === 'all' ? 'all' : Number(k))}
        items={[{ key: 'all', label: '🌈 All', count: designations.length },
          ...departments.map(d => ({ key: String(d.id), label: `🏢 ${d.name}`, count: designations.filter(x => x.department === d.id).length }))]} />

      <Panel>
        {!rows.length ? (
          <EmptyState theme={THEMES.sky} emoji="🏷️" title="No designations found"
            hint="Designations define job titles like Teacher, Manager or Officer."
            actionLabel="Add Designation" onAction={openCreate} />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Staff & Teachers</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th>Designation</Th>
                  <Th>Department</Th>
                  <Th>Grade</Th>
                  <Th>Members</Th>
                  <Th>Status</Th>
                  <Th align="right" />
                </tr>
              </thead>
              <tbody>
                {rows.map(d => (
                  <Tr key={d.id} theme={THEMES.sky}>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-100 to-orange-100 flex items-center justify-center text-sm">🏷️</span>
                        <span className="font-bold text-slate-700">{d.name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-500">{d.department_name || '—'}</td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700">⭐ {d.grade || '—'}</span>
                    </td>
                    <td className="px-3 py-2.5"><span className="text-xs font-bold text-sky-600">👥 {d.employee_count ?? 0}</span></td>
                    <td className="px-3 py-2.5"><StatusPill active={d.is_active} /></td>
                    <td className="px-3 py-2.5">
                      <RowActions onEdit={() => openEdit(d)} onDelete={() => { setDeleteTarget(d); setShowDeleteConfirm(true); }} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {showModal && (
        <Modal theme={THEMES.sky} emoji="🏷️" title={editing ? 'Edit Designation' : 'New Designation'}
          subtitle="Job title linked to a department" onClose={() => setShowModal(false)}
          footer={
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">Cancel</button>
              <button onClick={handleSubmit} disabled={saving}
                className="px-5 py-2 text-sm font-bold bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl shadow-lg shadow-sky-200/50 hover:shadow-xl transition-all disabled:opacity-50">
                {saving ? 'Saving…' : editing ? 'Save Changes' : 'Create'}
              </button>
            </div>
          }>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Name" required><input className={inputCls} value={form.name} placeholder="e.g. Senior Teacher" onChange={e => setForm({ ...form, name: e.target.value })} /></Field>
              <Field label="Grade"><input className={inputCls} value={form.grade} placeholder="e.g. L3" onChange={e => setForm({ ...form, grade: e.target.value })} /></Field>
            </div>
            <Field label="Department" required>
              <SearchableSelect className={inputCls} value={form.department} onChange={v => setForm({ ...form, department: Number(v) })}
                options={[{ value: 0, label: 'Select Department' }, ...departments.map(d => ({ value: d.id, label: d.name }))]} />
            </Field>
            <ToggleRow checked={form.is_active} onChange={v => setForm({ ...form, is_active: v })}
              title="Active" sub="This designation is currently in use" />
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Designation"
        deleting={deleting} onConfirm={handleDelete} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}

/* ======================== EMPLOYEES ======================== */

const BLANK_EMPLOYEE = {
  employee_code: '', first_name: '', middle_name: '', last_name: '',
  date_of_birth: '', gender: 'M', phone: '', email: '', address: '',
  perm_province: '', perm_district: '', perm_municipality: '', perm_ward_no: '',
  department: 0, designation: 0, joining_date: '', contract_end_date: '',
  employment_type: 'Permanent', shift: 'Day',
  bank_name: '', bank_account_no: '', pan_no: '', ssf_no: '', cit_no: '',
  qualification: '', experience_years: 0, is_active: true,
};

function EmployeesTab({ employees, departments, designations, loading, reload }: {
  employees: Employee[]; departments: Department[]; designations: Designation[];
  loading: boolean; reload: () => void;
}) {
  const { currentYear } = useActiveAcademicYear();
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form, setForm] = useState<any>(BLANK_EMPLOYEE);
  const [section, setSection] = useState('personal');
  const [saving, setSaving] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [deleting, setDeleting] = useState(false);

  // subject assignment state
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [classRooms, setClassRooms] = useState<ClassRoom[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [assignments, setAssignments] = useState<TeacherSubjectAssignment[]>([]);
  const [assignLoading, setAssignLoading] = useState(false);
  const [newAssign, setNewAssign] = useState({ subject: 0, academic_year: currentYear?.id || 0, class_name: '' });

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter(e => {
      if (deptFilter !== 'all' && e.department !== deptFilter) return false;
      if (statusFilter === 'active' && !e.is_active) return false;
      if (statusFilter === 'inactive' && e.is_active) return false;
      if (!q) return true;
      const hay = `${e.full_name || ''} ${e.first_name || ''} ${e.middle_name || ''} ${e.last_name || ''} ${e.employee_code || ''} ${e.phone || ''} ${e.email || ''} ${e.designation_name || ''} ${e.department_name || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [employees, search, deptFilter, statusFilter]);

  useEffect(() => {
    if (currentYear?.id) setNewAssign(prev => (prev.academic_year ? prev : { ...prev, academic_year: currentYear.id }));
  }, [currentYear?.id]);

  useEffect(() => {
    if (section !== 'teaching') return;
    Promise.all([
      examApi.subjects.list({ page_size: 500 }),
      classrooms.list({ page_size: 500 }),
      academicYears.list(),
    ]).then(([s, c, y]) => {
      setSubjects(s.data.results || []);
      setClassRooms(c.data.results || []);
      setYears(y.data.results || []);
    }).catch(() => { /* non-blocking */ });
  }, [section]);

  const nextCode = useMemo(() => {
    const nums = employees
      .map(e => Number((e.employee_code || '').match(/(\d+)\s*$/)?.[1] || 0))
      .filter(n => n > 0);
    const n = (nums.length ? Math.max(...nums) : employees.length) + 1;
    return `EMP-${String(n).padStart(3, '0')}`;
  }, [employees]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...BLANK_EMPLOYEE, employee_code: nextCode });
    setAssignments([]);
    setPhotoFile(null); setPhotoPreview(null);
    setSection('personal');
    setShowModal(true);
  };

  const openEdit = (item: Employee) => {
    setEditing(item);
    setForm({
      employee_code: item.employee_code || '', first_name: item.first_name || '', middle_name: item.middle_name || '',
      last_name: item.last_name || '', date_of_birth: item.date_of_birth || '', gender: item.gender || 'M',
      phone: item.phone || '', email: item.email || '', address: item.address || '',
      perm_province: item.perm_province || '', perm_district: item.perm_district || '',
      perm_municipality: item.perm_municipality || '', perm_ward_no: item.perm_ward_no || '',
      department: item.department || 0, designation: item.designation || 0,
      joining_date: item.joining_date || '', contract_end_date: item.contract_end_date || '',
      employment_type: item.employment_type || 'Permanent', shift: item.shift || 'Day',
      bank_name: item.bank_name || '', bank_account_no: item.bank_account_no || '',
      pan_no: item.pan_no || '', ssf_no: item.ssf_no || '', cit_no: item.cit_no || '',
      qualification: item.qualification || '', experience_years: item.experience_years || 0,
      is_active: item.is_active,
    });
    setPhotoFile(null);
    setPhotoPreview(item.photo ? mediaUrl(item.photo) : null);
    setSection('personal');
    setShowModal(true);
  };

  const loadAssignments = async (id: number) => {
    setAssignLoading(true);
    try { const res = await hrApi.employees.subjects(id); setAssignments(res.data || []); }
    catch { setAssignments([]); }
    finally { setAssignLoading(false); }
  };

  const onPickPhoto = (file: File | null) => {
    setPhotoFile(file);
    if (file) setPhotoPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async () => {
    if (!form.first_name.trim()) { toast.error('First name is required'); return; }
    if (!form.last_name.trim()) { toast.error('Last name is required'); return; }
    if (!form.department) { toast.error('Department is required'); return; }
    if (!form.designation) { toast.error('Designation is required'); return; }
    if (!form.joining_date) { toast.error('Joining date is required'); return; }

    setSaving(true);
    try {
      const payload: Record<string, any> = { ...form };
      Object.keys(payload).forEach(k => {
        if (payload[k] === '' || payload[k] === 0 || payload[k] === null) delete payload[k];
      });

      let savedId: number;
      if (editing) {
        await hrApi.employees.update(editing.id, payload);
        savedId = editing.id;
      } else {
        const created = await hrApi.employees.create(payload as any);
        savedId = created.data?.id;
      }

      if (photoFile && savedId) {
        try { await hrApi.employees.uploadPhoto(savedId, photoFile); }
        catch { toast.error('Photo could not be uploaded, but the record was saved'); }
      }

      setShowModal(false);
      reload();
      toast.success(editing ? 'Employee updated 🎉' : 'Employee created 🎉');
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Error saving employee');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await hrApi.employees.delete(deleteTarget.id);
      reload();
      toast.success('Employee deleted 🗑️');
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Error deleting employee');
    } finally {
      setDeleting(false); setShowDeleteConfirm(false); setDeleteTarget(null);
    }
  };

  const addAssignment = async () => {
    if (!editing) { toast('Save the employee first, then add subjects 📝'); return; }
    if (!newAssign.subject) { toast.error('Pick a subject'); return; }
    try {
      // Classes are free text: comma (or newline) separated names each become
      // their own assignment. Existing classes are reused, new ones created.
      const pool = [...classRooms];
      const names = (newAssign.class_name || '')
        .split(/[,\n]+/)
        .map(n => n.trim())
        .filter(Boolean)
        .filter((n, i, all) => all.findIndex(x => x.toLowerCase() === n.toLowerCase()) === i);

      const classIds: (number | null)[] = [];
      if (names.length === 0) classIds.push(null); // blank = all classes
      else {
        for (const name of names) {
          let hit = pool.find(c => c.name.trim().toLowerCase() === name.toLowerCase());
          if (!hit) {
            const created = await classrooms.create({ name, order: pool.length + 1 });
            if (created.data?.id) {
              hit = created.data;
              pool.push(created.data);
              setClassRooms(prev => [...prev, created.data]);
            }
          }
          classIds.push(hit?.id ?? null);
        }
      }

      const already = new Set(
        assignments
          .filter(a => a.subject === newAssign.subject && a.academic_year === (newAssign.academic_year || null))
          .map(a => a.class_room),
      );

      let added = 0, skipped = 0, failed = 0;
      for (const classId of classIds) {
        if (already.has(classId)) { skipped++; continue; }
        try {
          await hrApi.subjectAssignments.create({
            employee: editing.id, subject: newAssign.subject,
            class_room: classId, academic_year: newAssign.academic_year || null,
            is_active: true,
          });
          added++;
        } catch { failed++; }
      }
      setNewAssign({ subject: 0, academic_year: currentYear?.id || 0, class_name: '' });
      await loadAssignments(editing.id);
      const parts = [`${added} assignment${added === 1 ? '' : 's'} added 📚`];
      if (skipped) parts.push(`${skipped} already assigned`);
      if (failed) parts.push(`${failed} failed`);
      toast.success(parts.join(' · '));
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not assign subject');
    }
  };

  const removeAssignment = async (id: number) => {
    try {
      await hrApi.subjectAssignments.delete(id);
      if (editing) await loadAssignments(editing.id);
      reload();
      toast.success('Assignment removed');
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Could not remove assignment');
    }
  };

  const filteredDesignations = designations.filter(d => (form.department ? d.department === form.department : true));
  const activeCount = employees.filter(e => e.is_active).length;

  const sections = [
    { key: 'personal', label: 'Personal', emoji: '👤' },
    { key: 'work', label: 'Work', emoji: '💼' },
    { key: 'address', label: 'Address', emoji: '🏡' },
    { key: 'teaching', label: 'Teaching', emoji: '📚' },
    { key: 'finance', label: 'Finance', emoji: '💰' },
  ];
  const sectionIdx = sections.findIndex(s => s.key === section);

  return (
    <div className="animate-fadeIn space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <SectionTitle emoji="👨‍🏫" title="Staff Directory"
          sub={`Showing ${rows.length} of ${employees.length} · ${activeCount} active`} />
        <AddButton theme={THEMES.sky} onClick={openCreate} label="Add Employee" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex-1 min-w-[220px]">
          <SearchInput value={search} onChange={setSearch}
            placeholder="Search by name, code, phone, designation…" />
        </div>
        <Chips theme={THEMES.emerald} value={statusFilter} onChange={k => setStatusFilter(k as 'all' | 'active' | 'inactive')}
          items={[{ key: 'all', label: 'All' }, { key: 'active', label: '💚 Active' }, { key: 'inactive', label: '⭕ Inactive' }]} />
      </div>

      <Chips theme={THEMES.sky} value={String(deptFilter)} onChange={k => setDeptFilter(k === 'all' ? 'all' : Number(k))}
        items={[{ key: 'all', label: '🌈 All departments', count: employees.length },
          ...departments.map(d => ({ key: String(d.id), label: `🏢 ${d.name}`, count: employees.filter(x => x.department === d.id).length }))]} />

      <Panel>
        {loading ? (
          <LoadingState theme={THEMES.sky} label="Loading your team…" />
        ) : !employees.length ? (
          <EmptyState theme={THEMES.sky} emoji="👨‍🏫" title="No employees yet"
            hint="Add your first team member to start building your staff directory."
            actionLabel="Add Employee" onAction={openCreate} />
        ) : !rows.length ? (
          <EmptyState theme={THEMES.sky} emoji="🔍" title="No matches found"
            hint="Try a different search term or clear the filters." />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Staff & Teachers</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th>Employee</Th>
                  <Th className="hidden md:table-cell">Code</Th>
                  <Th>Department</Th>
                  <Th className="hidden xl:table-cell">Designation</Th>
                  <Th>Subjects</Th>
                  <Th className="hidden lg:table-cell">Type</Th>
                  <Th className="hidden 2xl:table-cell">Phone</Th>
                  <Th>Status</Th>
                  <Th align="right" />
                </tr>
              </thead>
              <tbody>
                {rows.map(e => {
                  const name = e.full_name || `${e.first_name} ${e.last_name}`;
                  const sc = e.subject_count || 0;
                  return (
                    <Tr key={e.id} theme={THEMES.sky}>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-3">
                          <Avatar employee={e} />
                          <div className="min-w-0">
                            <p className="font-bold text-slate-700 truncate flex items-center gap-1.5">
                              <span>{GENDER_EMOJI[e.gender] || '🧑'}</span>{name}
                            </p>
                            <p className="text-[11px] text-slate-400 truncate">{e.email || e.phone || '—'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 hidden md:table-cell"><span className="font-mono text-[11px] px-2 py-0.5 bg-slate-100 rounded-md text-slate-600">{e.employee_code || '—'}</span></td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 truncate max-w-[160px]">{e.department_name || '—'}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">{e.designation_name || '—'}</td>
                      <td className="px-3 py-2.5">
                        {sc > 0
                          ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-violet-50 text-violet-700">📚 {sc}</span>
                          : <span className="text-xs text-slate-300">—</span>}
                      </td>
                      <td className="px-3 py-2.5 hidden lg:table-cell">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600">
                          {TYPE_EMOJI[e.employment_type] || '💼'} {e.employment_type || '—'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 hidden 2xl:table-cell">{e.phone || '—'}</td>
                      <td className="px-3 py-2.5"><StatusPill active={e.is_active} /></td>
                      <td className="px-3 py-2.5">
                        <RowActions onEdit={() => openEdit(e)} onDelete={() => { setDeleteTarget(e); setShowDeleteConfirm(true); }} />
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
        <Modal theme={THEMES.sky} wide emoji={editing ? '✏️' : '✨'}
          title={editing ? `Edit ${editing.full_name || 'Employee'}` : 'New Employee'}
          subtitle={`Step ${sectionIdx + 1} of ${sections.length} · ${sections[sectionIdx].emoji} ${sections[sectionIdx].label}`}
          onClose={() => setShowModal(false)}
          footer={
            <div className="flex items-center justify-between gap-3">
              <div className="flex gap-1">
                {sections.map((s, i) => (
                  <button key={s.key} onClick={() => {
                    setSection(s.key);
                    if (editing && s.key === 'teaching' && assignments.length === 0) loadAssignments(editing.id);
                  }}
                    title={s.label}
                    className={`w-2.5 h-2.5 rounded-full transition-all ${i === sectionIdx ? 'w-6 bg-sky-500' : 'bg-slate-200 hover:bg-slate-300'}`} />
                ))}
              </div>
              <div className="flex gap-2">
                <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">Cancel</button>
                {sectionIdx < sections.length - 1 && (
                  <button onClick={() => setSection(sections[sectionIdx + 1].key)}
                    className="px-4 py-2 text-sm font-bold text-sky-600 bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors">Next →</button>
                )}
                <button onClick={handleSubmit} disabled={saving}
                  className="px-5 py-2 text-sm font-bold bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl shadow-lg shadow-sky-200/50 hover:shadow-xl transition-all disabled:opacity-50">
                  {saving ? 'Saving…' : editing ? 'Save Changes' : 'Create Employee'}
                </button>
              </div>
            </div>
          }>
          {/* section pills */}
          <div className="flex gap-1.5 mb-5 pb-3 border-b border-slate-100 overflow-x-auto">
            {sections.map(s => (
              <button key={s.key} onClick={() => {
                setSection(s.key);
                if (editing && s.key === 'teaching' && assignments.length === 0) loadAssignments(editing.id);
              }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                  section === s.key
                    ? 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-md shadow-sky-200/40'
                    : 'bg-slate-50 text-slate-500 hover:bg-slate-100'}`}>
                {s.emoji} {s.label}
              </button>
            ))}
          </div>

          {section === 'personal' && (
            <div className="space-y-4">
              <div className="flex items-center gap-4 p-4 rounded-2xl bg-gradient-to-r from-sky-50 to-indigo-50 border border-sky-100">
                {photoPreview ? (
                  <img src={photoPreview} alt="preview" className="w-20 h-20 rounded-2xl object-cover ring-2 ring-white shadow-md" />
                ) : (
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200 flex items-center justify-center text-3xl">🙂</div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-slate-700 mb-1">Profile Photo</p>
                  <p className="text-[11px] text-slate-400 mb-2">A friendly face helps the team recognise colleagues.</p>
                  <div className="flex gap-2">
                    <label className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer transition-colors">
                      📷 Choose Photo
                      <input type="file" accept="image/*" className="hidden"
                        onChange={e => onPickPhoto(e.target.files?.[0] || null)} />
                    </label>
                    {(photoFile || photoPreview) && (
                      <button onClick={() => { setPhotoFile(null); setPhotoPreview(editing?.photo ? mediaUrl(editing.photo) : null); }}
                        className="px-3 py-1.5 text-xs font-bold text-rose-500 hover:bg-rose-50 rounded-xl transition-colors">Remove</button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Field label="First Name" required><input className={inputCls} value={form.first_name} onChange={e => setForm({ ...form, first_name: e.target.value })} /></Field>
                <Field label="Middle Name"><input className={inputCls} value={form.middle_name} onChange={e => setForm({ ...form, middle_name: e.target.value })} /></Field>
                <Field label="Last Name" required><input className={inputCls} value={form.last_name} onChange={e => setForm({ ...form, last_name: e.target.value })} /></Field>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <NepaliDateField label="Date of Birth" value={form.date_of_birth || ''} onChange={v => setForm({ ...form, date_of_birth: v })} />
                <Field label="Gender" required>
                  <SearchableSelect className={inputCls} value={form.gender} onChange={v => setForm({ ...form, gender: v })}
                    options={[{ value: 'M', label: '👨 Male' }, { value: 'F', label: '👩 Female' }, { value: 'O', label: '🧑 Other' }]} />
                </Field>
                <Field label="Phone"><input className={inputCls} value={form.phone} placeholder="98XXXXXXXX" onChange={e => setForm({ ...form, phone: e.target.value })} /></Field>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Email"><input type="email" className={inputCls} value={form.email} placeholder="name@school.edu.np" onChange={e => setForm({ ...form, email: e.target.value })} /></Field>
                <Field label="Current Address"><input className={inputCls} value={form.address} placeholder="Street / locality" onChange={e => setForm({ ...form, address: e.target.value })} /></Field>
              </div>
            </div>
          )}

          {section === 'work' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Field label="Employee Code" hint="Auto-generated · cannot be edited">
                  <div className="relative">
                    <input readOnly tabIndex={-1}
                      className={`${inputCls} pr-9 font-mono font-bold text-sky-700 bg-slate-50 cursor-not-allowed`}
                      value={form.employee_code || nextCode} />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">🔒</span>
                  </div>
                </Field>
                <Field label="Department" required>
                  <SearchableSelect className={inputCls} value={form.department} onChange={v => setForm({ ...form, department: Number(v), designation: 0 })}
                    options={[{ value: 0, label: 'Select' }, ...departments.map(d => ({ value: d.id, label: d.name }))]} />
                </Field>
                <Field label="Designation" required>
                  <SearchableSelect className={inputCls} value={form.designation} onChange={v => setForm({ ...form, designation: Number(v) })}
                    options={[{ value: 0, label: 'Select' }, ...filteredDesignations.map(d => ({ value: d.id, label: d.name }))]} />
                </Field>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <NepaliDateField label="Joining Date" value={form.joining_date || ''} onChange={v => setForm({ ...form, joining_date: v })} />
                <NepaliDateField label="Contract End" value={form.contract_end_date || ''} onChange={v => setForm({ ...form, contract_end_date: v })} />
                <Field label="Employment Type">
                  <SearchableSelect className={inputCls} value={form.employment_type} onChange={v => setForm({ ...form, employment_type: v })}
                    options={[{ value: 'Permanent', label: '💎 Permanent' }, { value: 'Temporary', label: '⏳ Temporary' },
                      { value: 'Contract', label: '📝 Contract' }, { value: 'Probation', label: '🌱 Probation' },
                      { value: 'Intern', label: '🎓 Intern' }]} />
                </Field>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Field label="Shift">
                  <SearchableSelect className={inputCls} value={form.shift} onChange={v => setForm({ ...form, shift: v })}
                    options={[{ value: 'Morning', label: '🌅 Morning' }, { value: 'Day', label: '☀️ Day' },
                      { value: 'Evening', label: '🌆 Evening' }, { value: 'Night', label: '🌙 Night' }]} />
                </Field>
                <Field label="Qualification"><input className={inputCls} value={form.qualification} placeholder="e.g. M.Ed" onChange={e => setForm({ ...form, qualification: e.target.value })} /></Field>
                <Field label="Experience (Years)"><input type="number" min={0} className={inputCls} value={form.experience_years} onChange={e => setForm({ ...form, experience_years: Number(e.target.value) })} /></Field>
              </div>
              <ToggleRow checked={form.is_active} onChange={v => setForm({ ...form, is_active: v })}
                title="Active Employee" sub="Currently working at the school" />
            </div>
          )}

          {section === 'address' && (
            <div className="space-y-4">
              <GroupLabel emoji="🏡">Permanent address used on official documents and letters.</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Province">
                  <SearchableSelect className={inputCls} value={form.perm_province} onChange={v => setForm({ ...form, perm_province: String(v) })}
                    options={PROVINCES} />
                </Field>
                <Field label="District"><input className={inputCls} value={form.perm_district} placeholder="e.g. Kaski" onChange={e => setForm({ ...form, perm_district: e.target.value })} /></Field>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Municipality / Rural Municipality"><input className={inputCls} value={form.perm_municipality} placeholder="e.g. Pokhara Metropolitan" onChange={e => setForm({ ...form, perm_municipality: e.target.value })} /></Field>
                <Field label="Ward No."><input className={inputCls} value={form.perm_ward_no} placeholder="e.g. 08" onChange={e => setForm({ ...form, perm_ward_no: e.target.value })} /></Field>
              </div>
            </div>
          )}

          {section === 'teaching' && (
            <div className="space-y-4">
              <GroupLabel emoji="📚">Assign the subjects and classes this staff member teaches.</GroupLabel>

              {!editing ? (
                <EmptyState theme={THEMES.sky} emoji="💾" title="Save first" hint="Save this employee record, then reopen it to assign subjects and classes." />
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
                    <Field label="Subject">
                      <SearchableSelect className={inputCls} value={newAssign.subject} onChange={v => setNewAssign({ ...newAssign, subject: Number(v) })}
                        options={[{ value: 0, label: 'Select Subject' }, ...subjects.map(s => ({ value: s.id, label: s.name }))]} />
                    </Field>
                    <Field label="Class">
                      <input className={inputCls} type="text" value={newAssign.class_name}
                        placeholder="e.g. One, Two, Class 11…"
                        onChange={e => setNewAssign({ ...newAssign, class_name: e.target.value })} />
                    </Field>
                    <Field label="Academic Year">
                      <SearchableSelect className={inputCls} value={newAssign.academic_year} onChange={v => setNewAssign({ ...newAssign, academic_year: Number(v) })}
                        options={[{ value: 0, label: 'Any Year' }, ...years.map(y => ({ value: y.id, label: y.name }))]} />
                    </Field>
                    <button onClick={addAssignment}
                      className="h-[42px] shrink-0 self-end whitespace-nowrap rounded-2xl bg-gradient-to-r from-violet-500 to-purple-500 px-4 text-sm font-bold text-white shadow-lg shadow-violet-200/50 transition-all hover:scale-105 hover:shadow-xl">
                      ＋ Assign
                    </button>
                  </div>
                  <p className="-mt-1 text-[11px] text-slate-400">
                    💡 Class मा comma ले अलग गरी धेरै क्लास लेख्नुहोस् · खाली छोड्यो भने All classes मानिन्छ।
                  </p>

                  {assignLoading ? <LoadingState theme={THEMES.sky} label="Loading subjects…" /> : !assignments.length ? (
                    <p className="text-sm text-slate-400 text-center py-6">No subjects assigned yet 🌱</p>
                  ) : (
                    <div className="space-y-2">
                      {assignments.map(a => (
                        <div key={a.id} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white p-3 transition-all hover:border-violet-200 hover:shadow-md">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-violet-100 to-purple-100 text-sm">📖</span>
                            <div className="flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap">
                              <span className="truncate text-sm font-extrabold text-slate-700" title={a.subject_name || 'Subject'}>
                                {a.subject_name || 'Subject'}
                              </span>
                              <span className="shrink-0 text-slate-200">|</span>
                              <span className="shrink-0 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700 ring-1 ring-sky-100">
                                🏛️ {a.class_room_name || 'All classes'}
                              </span>
                              <span className="shrink-0 text-slate-200">|</span>
                              <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 ring-1 ring-amber-100">
                                🗓️ {a.academic_year_name || 'Any year'}
                              </span>
                            </div>
                          </div>
                          <button onClick={() => removeAssignment(a.id)}
                            className="p-1.5 rounded-xl bg-rose-50 text-rose-500 hover:bg-rose-100 shrink-0 transition-colors" title="Remove">
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                            </svg>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {section === 'finance' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Bank Name"><input className={inputCls} value={form.bank_name} placeholder="e.g. Nabil Bank" onChange={e => setForm({ ...form, bank_name: e.target.value })} /></Field>
                <Field label="Bank Account No"><input className={inputCls} value={form.bank_account_no} onChange={e => setForm({ ...form, bank_account_no: e.target.value })} /></Field>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Field label="PAN No"><input className={inputCls} value={form.pan_no} onChange={e => setForm({ ...form, pan_no: e.target.value })} /></Field>
                <Field label="SSF No"><input className={inputCls} value={form.ssf_no} onChange={e => setForm({ ...form, ssf_no: e.target.value })} /></Field>
                <Field label="CIT No"><input className={inputCls} value={form.cit_no} onChange={e => setForm({ ...form, cit_no: e.target.value })} /></Field>
              </div>
            </div>
          )}
        </Modal>
      )}

      <DeleteConfirmModal open={showDeleteConfirm}
        name={deleteTarget ? (deleteTarget.full_name || `${deleteTarget.first_name} ${deleteTarget.last_name}`) : ''}
        label="Employee" deleting={deleting} onConfirm={handleDelete} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}
