import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { hrApi } from '../../api';
import type { EmploymentType } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import CuteDataTable, { type CuteColumn } from '../../components/CuteDataTable';
import {
  THEMES, PageHeader, Panel, SearchInput, SectionTitle, AddButton, RowActions,
  Field, ToggleRow, Modal, ModalFooter, StatusPill, Badge, LoadingState, EmptyState,
  Th, Tr, themeInputCls,
} from '../../components/CuteUI';

const toRows = (res: any): EmploymentType[] =>
  Array.isArray(res?.data) ? res.data : (res?.data?.results || []);

const emptyForm = (): Partial<EmploymentType> => ({
  name: '', code: '', is_paid: true, is_contractual: false, description: '', is_active: true,
});

export default function EmploymentTypeSetupPage() {
  const inp = themeInputCls(THEMES.sky);
  const [items, setItems] = useState<EmploymentType[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<Partial<EmploymentType>>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<EmploymentType | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    hrApi.employmentTypes.list({ page_size: 500 })
      .then(res => setItems(toRows(res)))
      .catch((err: any) => toast.error(err?.response?.data?.detail || 'Failed to load employment types'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const openModal = (item?: EmploymentType) => {
    setEditing(item?.id ?? null);
    setForm(item ? {
      name: item.name || '', code: item.code || '',
      is_paid: !!item.is_paid, is_contractual: !!item.is_contractual,
      description: item.description || '', is_active: !!item.is_active,
    } : emptyForm());
    setModal(true);
  };

  const submit = async () => {
    if (!form.name?.trim()) { toast.error('Name is required'); return; }
    if (!form.code?.trim()) { toast.error('Code is required'); return; }
    if (saving) return;
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      code: form.code.trim().toUpperCase(),
      is_paid: form.is_paid ?? true,
      is_contractual: form.is_contractual ?? false,
      description: form.description || '',
      is_active: form.is_active ?? true,
    };
    try {
      if (editing) await hrApi.employmentTypes.update(editing, payload as Partial<EmploymentType>);
      else await hrApi.employmentTypes.create(payload as Partial<EmploymentType>);
      toast.success(editing ? 'Employment type updated' : 'Employment type created');
      setModal(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to save employment type');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await hrApi.employmentTypes.delete(deleteTarget.id);
      toast.success('Employment type deleted');
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Delete failed');
    } finally { setDeleting(false); }
  };

  const columns: CuteColumn[] = [
    { key: 'name', label: 'Name', emoji: '📑' },
    { key: 'code', label: 'Code', type: 'code' },
    { key: 'is_paid', label: 'Paid', render: (v: any) => v ? '💰 Paid' : '🚫 Unpaid' },
    { key: 'is_contractual', label: 'Contractual', render: (v: any) => v ? '📜 Contract' : '♾️ Regular' },
    { key: 'description', label: 'Description' },
    { key: 'is_active', label: 'Status', type: 'status' },
  ];

  return (
    <div className="animate-fadeIn space-y-2.5">
      <PageHeader dense theme={THEMES.sky} emoji="📑" title="Employment Types"
        subtitle="Permanent, contractual, part-time and more 🕒"
        badge={{ emoji: '📑', value: items.length, label: 'Types' }} />

      <CuteDataTable
        title="Employment Types"
        icon="📑"
        theme={THEMES.sky}
        rows={items}
        loading={loading}
        columns={columns}
        searchKeys={['name', 'code', 'description']}
        addLabel="Add New"
        onAdd={() => openModal()}
        onEdit={(row: any) => openModal(row)}
        onDelete={(row: any) => setDeleteTarget(row)}
        emptyHint="Define how your staff are engaged — full time, part time, contractual, internship…"
      />

      {modal && (
        <Modal theme={THEMES.sky} wide emoji={editing ? '✏️' : '📑'}
          title={editing ? 'Edit Employment Type' : 'Add Employment Type'}
          subtitle="How staff are engaged and paid"
          onClose={() => setModal(false)}
          footer={<ModalFooter theme={THEMES.sky} onCancel={() => setModal(false)} onSubmit={submit}
            saving={saving} submitLabel={editing ? '💾 Update Employment Type' : '✅ Create Employment Type'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Name" required>
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.name ?? ''} autoFocus
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Full Time" />
              </Field>
              <Field label="Code" required hint="Short unique code, e.g. FT">
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.code ?? ''}
                  onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
                  placeholder="FT" />
              </Field>
            </div>
            <Field label="Description" dense>
              <textarea rows={2} className={`${inp} resize-none`} value={form.description ?? ''}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Full-time, 40 hours per week…" />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ToggleRow checked={form.is_paid ?? true}
                onChange={v => setForm(f => ({ ...f, is_paid: v }))}
                title="Paid" sub="Included in payroll processing" />
              <ToggleRow checked={form.is_contractual ?? false}
                onChange={v => setForm(f => ({ ...f, is_contractual: v }))}
                title="Contractual" sub="Requires a contract with an end date" />
            </div>
            <ToggleRow checked={form.is_active ?? true}
              onChange={v => setForm(f => ({ ...f, is_active: v }))}
              title="Active" sub="Inactive types are hidden when creating staff" />
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={!!deleteTarget} name={deleteTarget?.name || ''}
        label="Employment Type" deleting={deleting}
        onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </div>
  );
}
