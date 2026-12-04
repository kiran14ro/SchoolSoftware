import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { hrApi } from '../../api';
import type { ContractType } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import CuteDataTable, { type CuteColumn } from '../../components/CuteDataTable';
import {
  THEMES, PageHeader, Panel, SearchInput, SectionTitle, AddButton, RowActions,
  Field, ToggleRow, Modal, ModalFooter, StatusPill, Badge, LoadingState, EmptyState,
  Th, Tr, themeInputCls,
} from '../../components/CuteUI';

const toRows = (res: any): ContractType[] =>
  Array.isArray(res?.data) ? res.data : (res?.data?.results || []);

type ContractDraft = Omit<ContractType, 'id' | 'duration_months'> & { duration_months: string };

const emptyForm = (): ContractDraft => ({
  name: '', code: '', duration_months: '12', description: '', is_active: true,
});

const num = (v: any, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== '' && v !== null ? n : fallback;
};

const fromItem = (i: ContractType): ContractDraft => ({
  name: i.name || '', code: i.code || '',
  duration_months: String(i.duration_months ?? 12),
  description: i.description || '', is_active: !!i.is_active,
});

const years = (months?: number | null) => {
  const m = Number(months || 0);
  if (!m) return '—';
  if (m % 12 === 0) return `${m / 12} year${m / 12 === 1 ? '' : 's'}`;
  return `${m} month${m === 1 ? '' : 's'}`;
};

export default function ContractTypeSetupPage() {
  const inp = themeInputCls(THEMES.sky);
  const [items, setItems] = useState<ContractType[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<ContractDraft>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ContractType | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    hrApi.contractTypes.list({ page_size: 500 })
      .then(res => setItems(toRows(res)))
      .catch((err: any) => toast.error(err?.response?.data?.detail || 'Failed to load contract types'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const openModal = (item?: ContractType) => {
    setEditing(item?.id ?? null);
    setForm(item ? fromItem(item) : emptyForm());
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
      duration_months: num(form.duration_months, 12),
      description: form.description || '',
      is_active: form.is_active ?? true,
    };
    try {
      if (editing) await hrApi.contractTypes.update(editing, payload as Partial<ContractType>);
      else await hrApi.contractTypes.create(payload as Partial<ContractType>);
      toast.success(editing ? 'Contract type updated' : 'Contract type created');
      setModal(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to save contract type');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await hrApi.contractTypes.delete(deleteTarget.id);
      toast.success('Contract type deleted');
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Delete failed');
    } finally { setDeleting(false); }
  };

  const columns: CuteColumn[] = [
    { key: 'name', label: 'Name', emoji: '📝' },
    { key: 'code', label: 'Code', type: 'code' },
    { key: 'duration_months', label: 'Duration (months)', type: 'number' },
    { key: 'readable', label: 'Human readable', render: (_: any, row: any) => `🗓️ ${years(row.duration_months)}` },
    { key: 'description', label: 'Description' },
    { key: 'is_active', label: 'Status', type: 'status' },
  ];

  return (
    <div className="animate-fadeIn space-y-2.5">
      <PageHeader dense theme={THEMES.sky} emoji="📝" title="Contract Types"
        subtitle="Appointment contracts and how long they run 🤝"
        badge={{ emoji: '📝', value: items.length, label: 'Types' }} />

      <CuteDataTable
        title="Contract Types"
        icon="📝"
        theme={THEMES.sky}
        rows={items}
        loading={loading}
        columns={columns}
        searchKeys={['name', 'code', 'description']}
        addLabel="Add New"
        onAdd={() => openModal()}
        onEdit={(row: any) => openModal(row)}
        onDelete={(row: any) => setDeleteTarget(row)}
        emptyHint="Add the contract types your school issues, e.g. Permanent, One Year, Six Month."
      />

      {modal && (
        <Modal theme={THEMES.sky} wide emoji={editing ? '✏️' : '📝'}
          title={editing ? 'Edit Contract Type' : 'Add Contract Type'}
          subtitle="Appointment contract categories"
          onClose={() => setModal(false)}
          footer={<ModalFooter theme={THEMES.sky} onCancel={() => setModal(false)} onSubmit={submit}
            saving={saving} submitLabel={editing ? '💾 Update Contract Type' : '✅ Create Contract Type'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Name" required>
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.name ?? ''} autoFocus
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. One Year Contract" />
              </Field>
              <Field label="Code" required hint="Short unique code, e.g. 1YR">
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.code ?? ''}
                  onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
                  placeholder="1YR" />
              </Field>
            </div>
            <Field label="Duration (months)" required hint={`e.g. 12 = ${years(12)}, 6 = ${years(6)}`}>
              <input type="number" min={0} className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.duration_months}
                onChange={e => setForm(f => ({ ...f, duration_months: e.target.value }))} />
            </Field>
            <Field label="Description" dense>
              <textarea rows={3} className={`${inp} resize-none`} value={form.description ?? ''}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Renewal terms, review conditions…" />
            </Field>
            <ToggleRow checked={form.is_active ?? true}
              onChange={v => setForm(f => ({ ...f, is_active: v }))}
              title="Active" sub="Inactive types cannot be selected for new staff" />
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={!!deleteTarget} name={deleteTarget?.name || ''}
        label="Contract Type" deleting={deleting}
        onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </div>
  );
}
