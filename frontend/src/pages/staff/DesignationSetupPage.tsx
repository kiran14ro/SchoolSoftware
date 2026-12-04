import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { hrApi } from '../../api';
import type { Designation, Department, StaffType } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import CuteDataTable, { type CuteColumn } from '../../components/CuteDataTable';
import {
  THEMES, PageHeader, Panel, SearchInput, SectionTitle, AddButton, RowActions,
  Field, ToggleRow, Modal, ModalFooter, StatusPill, Badge, LoadingState, EmptyState,
  Th, Tr, themeInputCls,
} from '../../components/CuteUI';

const toRows = (res: any): any[] =>
  Array.isArray(res?.data) ? res.data : (res?.data?.results || []);

const emptyForm = (): Partial<Designation> => ({
  name: '', code: '', department: undefined, staff_type: null, grade: '',
  description: '', is_active: true,
});

export default function DesignationSetupPage() {
  const inp = themeInputCls(THEMES.sky);
  const [items, setItems] = useState<Designation[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [staffTypes, setStaffTypes] = useState<StaffType[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<Partial<Designation>>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Designation | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      hrApi.designations.list({ page_size: 500 }),
      hrApi.departments.list({ page_size: 500 }),
      hrApi.staffTypes.list({ page_size: 500 }),
    ])
      .then(([des, dep, st]) => {
        setItems(toRows(des) as Designation[]);
        setDepartments(toRows(dep) as Department[]);
        setStaffTypes(toRows(st) as StaffType[]);
      })
      .catch((err: any) => toast.error(err?.response?.data?.detail || 'Failed to load designations'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const typeName = (id?: number | null) =>
    staffTypes.find(t => t.id === Number(id))?.name;

  const openModal = (item?: Designation) => {
    setEditing(item?.id ?? null);
    setForm(item ? {
      name: item.name || '', code: item.code || '',
      department: item.department ?? undefined,
      staff_type: item.staff_type ?? null,
      grade: item.grade || '', description: item.description || '',
      is_active: !!item.is_active,
    } : emptyForm());
    setModal(true);
  };

  const submit = async () => {
    if (!form.name?.trim()) { toast.error('Name is required'); return; }
    if (!form.department) { toast.error('Department is required'); return; }
    if (saving) return;
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      code: (form.code || '').trim().toUpperCase(),
      department: Number(form.department),
      staff_type: form.staff_type ? Number(form.staff_type) : null,
      grade: form.grade || '',
      description: form.description || '',
      is_active: form.is_active ?? true,
    };
    try {
      if (editing) await hrApi.designations.update(editing, payload as Partial<Designation>);
      else await hrApi.designations.create(payload as Partial<Designation>);
      toast.success(editing ? 'Designation updated' : 'Designation created');
      setModal(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to save designation');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await hrApi.designations.delete(deleteTarget.id);
      toast.success('Designation deleted');
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Delete failed');
    } finally { setDeleting(false); }
  };

  const columns: CuteColumn[] = [
    { key: 'name', label: 'Name', emoji: '🏷️' },
    { key: 'code', label: 'Code', type: 'code' },
    { key: 'department_name', label: 'Department' },
    { key: 'staff_type', label: 'Staff type', render: (v: any) => typeName(v) || '—' },
    { key: 'grade', label: 'Grade' },
    { key: 'employee_count', label: 'Staff', type: 'number' },
    { key: 'is_active', label: 'Status', type: 'status' },
  ];

  return (
    <div className="animate-fadeIn space-y-2.5">
      <PageHeader dense theme={THEMES.sky} emoji="🏷️" title="Designations"
        subtitle="Job titles staff are appointed to 🧑‍💼"
        badge={{ emoji: '🏷️', value: items.length, label: 'Designations' }} />

      <CuteDataTable
        title="Designations"
        icon="🏷️"
        theme={THEMES.sky}
        rows={items}
        loading={loading}
        columns={columns}
        searchKeys={['name', 'code', 'grade', 'department_name', 'description']}
        addLabel="Add New"
        onAdd={() => openModal()}
        onEdit={(row: any) => openModal(row)}
        onDelete={(row: any) => setDeleteTarget(row)}
        emptyHint="Add job titles such as Head Teacher, Assistant Teacher, Accountant…"
      />

      {modal && (
        <Modal theme={THEMES.sky} wide emoji={editing ? '✏️' : '🏷️'}
          title={editing ? 'Edit Designation' : 'Add Designation'}
          subtitle="Job titles and where they belong"
          onClose={() => setModal(false)}
          footer={<ModalFooter theme={THEMES.sky} onCancel={() => setModal(false)} onSubmit={submit}
            saving={saving} submitLabel={editing ? '💾 Update Designation' : '✅ Create Designation'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Name" required>
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.name ?? ''} autoFocus
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Head Teacher" />
              </Field>
              <Field label="Code" hint="Short unique code, e.g. HT">
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.code ?? ''}
                  onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
                  placeholder="HT" />
              </Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Department" required hint="Set up departments first">
                <select className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.department ?? ''}
                  onChange={e => setForm(f => ({ ...f, department: e.target.value ? Number(e.target.value) : undefined }))}>
                  <option value="">-- Select department --</option>
                  {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </Field>
              <Field label="Staff type" hint="Optional — restrict to one category">
                <select className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.staff_type ?? ''}
                  onChange={e => setForm(f => ({ ...f, staff_type: e.target.value ? Number(e.target.value) : null }))}>
                  <option value="">-- Any --</option>
                  {staffTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Grade" hint="e.g. A, B, Senior, Junior">
              <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.grade ?? ''}
                onChange={e => setForm(f => ({ ...f, grade: e.target.value }))}
                placeholder="A" />
            </Field>
            <Field label="Description" dense>
              <textarea rows={2} className={`${inp} resize-none`} value={form.description ?? ''}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Scope of responsibility…" />
            </Field>
            <ToggleRow checked={form.is_active ?? true}
              onChange={v => setForm(f => ({ ...f, is_active: v }))}
              title="Active" sub="Inactive designations are hidden when creating staff" />
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={!!deleteTarget} name={deleteTarget?.name || ''}
        label="Designation" deleting={deleting}
        onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </div>
  );
}
