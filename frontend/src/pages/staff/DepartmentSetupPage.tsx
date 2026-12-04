import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { hrApi } from '../../api';
import type { Department } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import CuteDataTable, { type CuteColumn } from '../../components/CuteDataTable';
import {
  THEMES, PageHeader, Panel, SearchInput, SectionTitle, AddButton, RowActions,
  Field, ToggleRow, Modal, ModalFooter, StatusPill, Badge, LoadingState, EmptyState,
  Th, Tr, themeInputCls,
} from '../../components/CuteUI';

const toRows = (res: any): Department[] =>
  Array.isArray(res?.data) ? res.data : (res?.data?.results || []);

const emptyForm = (): Partial<Department> => ({
  name: '', code: '', description: '', is_active: true,
});

export default function DepartmentSetupPage() {
  const inp = themeInputCls(THEMES.sky);
  const [items, setItems] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<Partial<Department>>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Department | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    hrApi.departments.list({ page_size: 500 })
      .then(res => setItems(toRows(res)))
      .catch((err: any) => toast.error(err?.response?.data?.detail || 'Failed to load departments'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const openModal = (item?: Department) => {
    setEditing(item?.id ?? null);
    setForm(item ? {
      name: item.name || '', code: item.code || '',
      description: item.description || '', is_active: !!item.is_active,
    } : emptyForm());
    setModal(true);
  };

  const submit = async () => {
    if (!form.name?.trim()) { toast.error('Name is required'); return; }
    if (saving) return;
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      code: (form.code || '').trim().toUpperCase(),
      description: form.description || '',
      is_active: form.is_active ?? true,
    };
    try {
      if (editing) await hrApi.departments.update(editing, payload as Partial<Department>);
      else await hrApi.departments.create(payload as Partial<Department>);
      toast.success(editing ? 'Department updated' : 'Department created');
      setModal(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to save department');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await hrApi.departments.delete(deleteTarget.id);
      toast.success('Department deleted');
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Delete failed');
    } finally { setDeleting(false); }
  };

  const columns: CuteColumn[] = [
    { key: 'name', label: 'Name', emoji: '🏢' },
    { key: 'code', label: 'Code', type: 'code' },
    { key: 'employee_count', label: 'Staff', type: 'number' },
    { key: 'description', label: 'Description' },
    { key: 'is_active', label: 'Status', type: 'status' },
  ];

  return (
    <div className="animate-fadeIn space-y-2.5">
      <PageHeader dense theme={THEMES.sky} emoji="🏢" title="Departments"
        subtitle="Organise staff into academic and administrative departments 🏫"
        badge={{ emoji: '🏢', value: items.length, label: 'Departments' }} />

      <CuteDataTable
        title="Departments"
        icon="🏢"
        theme={THEMES.sky}
        rows={items}
        loading={loading}
        columns={columns}
        searchKeys={['name', 'code', 'description']}
        addLabel="Add New"
        onAdd={() => openModal()}
        onEdit={(row: any) => openModal(row)}
        onDelete={(row: any) => setDeleteTarget(row)}
        emptyHint="Create departments like Science, Administration, Accountancy…"
      />

      {modal && (
        <Modal theme={THEMES.sky} wide emoji={editing ? '✏️' : '🏢'}
          title={editing ? 'Edit Department' : 'Add Department'}
          subtitle="Groups that staff belong to"
          onClose={() => setModal(false)}
          footer={<ModalFooter theme={THEMES.sky} onCancel={() => setModal(false)} onSubmit={submit}
            saving={saving} submitLabel={editing ? '💾 Update Department' : '✅ Create Department'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Name" required>
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.name ?? ''} autoFocus
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Science Department" />
              </Field>
              <Field label="Code" hint="Short unique code, e.g. SCI">
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.code ?? ''}
                  onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
                  placeholder="SCI" />
              </Field>
            </div>
            <Field label="Description" dense>
              <textarea rows={3} className={`${inp} resize-none`} value={form.description ?? ''}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Subjects and responsibilities covered…" />
            </Field>
            <ToggleRow checked={form.is_active ?? true}
              onChange={v => setForm(f => ({ ...f, is_active: v }))}
              title="Active" sub="Inactive departments are hidden when creating staff" />
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={!!deleteTarget} name={deleteTarget?.name || ''}
        label="Department" deleting={deleting}
        onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </div>
  );
}
