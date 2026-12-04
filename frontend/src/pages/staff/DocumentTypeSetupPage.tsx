import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { hrApi } from '../../api';
import type { StaffDocumentType } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import CuteDataTable, { type CuteColumn } from '../../components/CuteDataTable';
import {
  THEMES, PageHeader, Panel, SearchInput, SectionTitle, AddButton, RowActions,
  Field, ToggleRow, Modal, ModalFooter, StatusPill, Badge, LoadingState, EmptyState,
  Th, Tr, themeInputCls,
} from '../../components/CuteUI';

const toRows = (res: any): StaffDocumentType[] =>
  Array.isArray(res?.data) ? res.data : (res?.data?.results || []);

const emptyForm = (): Partial<StaffDocumentType> => ({
  name: '', code: '', has_expiry: false, is_sensitive: false, description: '', is_active: true,
});

export default function DocumentTypeSetupPage() {
  const inp = themeInputCls(THEMES.sky);
  const [items, setItems] = useState<StaffDocumentType[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<Partial<StaffDocumentType>>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<StaffDocumentType | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    hrApi.documentTypes.list({ page_size: 500 })
      .then(res => setItems(toRows(res)))
      .catch((err: any) => toast.error(err?.response?.data?.detail || 'Failed to load document types'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const openModal = (item?: StaffDocumentType) => {
    setEditing(item?.id ?? null);
    setForm(item ? {
      name: item.name || '', code: item.code || '',
      has_expiry: !!item.has_expiry, is_sensitive: !!item.is_sensitive,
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
      has_expiry: form.has_expiry ?? false,
      is_sensitive: form.is_sensitive ?? false,
      description: form.description || '',
      is_active: form.is_active ?? true,
    };
    try {
      if (editing) await hrApi.documentTypes.update(editing, payload as Partial<StaffDocumentType>);
      else await hrApi.documentTypes.create(payload as Partial<StaffDocumentType>);
      toast.success(editing ? 'Document type updated' : 'Document type created');
      setModal(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to save document type');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await hrApi.documentTypes.delete(deleteTarget.id);
      toast.success('Document type deleted');
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Delete failed');
    } finally { setDeleting(false); }
  };

  const columns: CuteColumn[] = [
    { key: 'name', label: 'Name', emoji: '📄' },
    { key: 'code', label: 'Code', type: 'code' },
    { key: 'has_expiry', label: 'Expiry', render: (v: any) => v ? '⏳ Expires' : '♾️ No expiry' },
    { key: 'is_sensitive', label: 'Sensitivity', render: (v: any) => v ? '🔒 Sensitive' : '🔓 Normal' },
    { key: 'description', label: 'Description' },
    { key: 'is_active', label: 'Status', type: 'status' },
  ];

  return (
    <div className="animate-fadeIn space-y-2.5">
      <PageHeader dense theme={THEMES.sky} emoji="📄" title="Document Types"
        subtitle="What staff documents you collect and which ones expire 📋"
        badge={{ emoji: '📄', value: items.length, label: 'Types' }} />

      <CuteDataTable
        title="Document Types"
        icon="📄"
        theme={THEMES.sky}
        rows={items}
        loading={loading}
        columns={columns}
        searchKeys={['name', 'code', 'description']}
        addLabel="Add New"
        onAdd={() => openModal()}
        onEdit={(row: any) => openModal(row)}
        onDelete={(row: any) => setDeleteTarget(row)}
        emptyHint="Add the documents you collect from staff, e.g. Citizenship Certificate, Teaching License."
      />

      {modal && (
        <Modal theme={THEMES.sky} wide emoji={editing ? '✏️' : '📄'}
          title={editing ? 'Edit Document Type' : 'Add Document Type'}
          subtitle="Staff document requirements"
          onClose={() => setModal(false)}
          footer={<ModalFooter theme={THEMES.sky} onCancel={() => setModal(false)} onSubmit={submit}
            saving={saving} submitLabel={editing ? '💾 Update Document Type' : '✅ Create Document Type'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Name" required>
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.name ?? ''} autoFocus
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Teaching License" />
              </Field>
              <Field label="Code" required hint="Short unique code, e.g. TLIC">
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.code ?? ''}
                  onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
                  placeholder="TLIC" />
              </Field>
            </div>
            <Field label="Description" dense>
              <textarea rows={2} className={`${inp} resize-none`} value={form.description ?? ''}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Issued by the municipality, renewed every 5 years…" />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ToggleRow checked={form.has_expiry ?? false}
                onChange={v => setForm(f => ({ ...f, has_expiry: v }))}
                title="Has expiry date" sub="Tracked in the expiry alert list" />
              <ToggleRow checked={form.is_sensitive ?? false}
                onChange={v => setForm(f => ({ ...f, is_sensitive: v }))}
                title="Sensitive" sub="Only authorised staff can view uploads" />
            </div>
            <ToggleRow checked={form.is_active ?? true}
              onChange={v => setForm(f => ({ ...f, is_active: v }))}
              title="Active" sub="Inactive types are hidden from staff forms" />
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={!!deleteTarget} name={deleteTarget?.name || ''}
        label="Document Type" deleting={deleting}
        onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </div>
  );
}
