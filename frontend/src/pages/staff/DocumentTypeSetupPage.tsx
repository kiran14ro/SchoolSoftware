import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { hrApi } from '../../api';
import type { StaffDocumentType } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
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
  const [search, setSearch] = useState('');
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(i =>
      [i.name, i.code, i.description].filter(Boolean).some(v => String(v).toLowerCase().includes(q)));
  }, [items, search]);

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

  return (
    <div className="animate-fadeIn space-y-2.5">
      <PageHeader dense theme={THEMES.sky} emoji="📄" title="Document Types"
        subtitle="What staff documents you collect and which ones expire 📋"
        badge={{ emoji: '📄', value: items.length, label: 'Types' }} />

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <SectionTitle emoji="📄" title="Document Types"
          sub={`${items.length} document type${items.length === 1 ? '' : 's'} configured`} />
        <div className="flex items-center gap-2 flex-wrap">
          <SearchInput value={search} onChange={setSearch} placeholder="Search document types…" />
          <AddButton theme={THEMES.sky} onClick={() => openModal()} label="Add Document Type" />
        </div>
      </div>

      <Panel>
        {loading ? (
          <LoadingState theme={THEMES.sky} label="Loading document types…" />
        ) : filtered.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji={items.length ? '🔍' : '📄'}
            title={items.length ? 'No matching document types' : 'No document types yet'}
            hint={items.length
              ? 'Try a different search term.'
              : 'Add the documents you collect from staff, e.g. Citizenship Certificate, Teaching License.'}
            actionLabel={items.length ? undefined : 'Add Document Type'}
            onAction={items.length ? undefined : () => openModal()} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th dense className="w-12">#</Th>
                  <Th dense>Name</Th>
                  <Th dense>Code</Th>
                  <Th dense>Expiry</Th>
                  <Th dense>Sensitivity</Th>
                  <Th dense className="hidden md:table-cell">Description</Th>
                  <Th dense>Status</Th>
                  <Th dense align="right" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((d, idx) => (
                  <Tr key={d.id} theme={THEMES.sky}>
                    <td className="px-2.5 py-1.5">
                      <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold ${d.is_active ? 'bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-md' : 'bg-slate-100 text-slate-400'}`}>
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5">
                      <div className="flex items-center gap-2">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">📄</span>
                        <span className="font-bold text-slate-700 truncate">{d.name}</span>
                      </div>
                    </td>
                    <td className="px-2.5 py-1.5"><Badge tone="indigo">{d.code || '—'}</Badge></td>
                    <td className="px-2.5 py-1.5">
                      <Badge tone={d.has_expiry ? 'amber' : 'slate'}>
                        {d.has_expiry ? '⏳ Expires' : '♾️ No expiry'}
                      </Badge>
                    </td>
                    <td className="px-2.5 py-1.5">
                      <Badge tone={d.is_sensitive ? 'rose' : 'slate'}>
                        {d.is_sensitive ? '🔒 Sensitive' : '🔓 Normal'}
                      </Badge>
                    </td>
                    <td className="px-2.5 py-1.5 hidden md:table-cell text-xs text-slate-500 max-w-[220px] truncate">
                      {d.description || '—'}
                    </td>
                    <td className="px-2.5 py-1.5"><StatusPill active={!!d.is_active} /></td>
                    <td className="px-2.5 py-1.5">
                      <RowActions onEdit={() => openModal(d)} onDelete={() => setDeleteTarget(d)} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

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
