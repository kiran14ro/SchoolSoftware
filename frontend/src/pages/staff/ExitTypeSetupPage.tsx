import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { hrApi } from '../../api';
import type { ExitType } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import {
  THEMES, PageHeader, Panel, SearchInput, SectionTitle, AddButton, RowActions,
  Field, ToggleRow, Modal, ModalFooter, StatusPill, Badge, LoadingState, EmptyState,
  Th, Tr, themeInputCls,
} from '../../components/CuteUI';

const toRows = (res: any): ExitType[] =>
  Array.isArray(res?.data) ? res.data : (res?.data?.results || []);

const emptyForm = (): Partial<ExitType> => ({
  name: '', code: '', requires_clearance: true, description: '', is_active: true,
});

export default function ExitTypeSetupPage() {
  const inp = themeInputCls(THEMES.sky);
  const [items, setItems] = useState<ExitType[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<Partial<ExitType>>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ExitType | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    hrApi.exitTypes.list({ page_size: 500 })
      .then(res => setItems(toRows(res)))
      .catch((err: any) => toast.error(err?.response?.data?.detail || 'Failed to load exit types'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(i =>
      [i.name, i.code, i.description].filter(Boolean).some(v => String(v).toLowerCase().includes(q)));
  }, [items, search]);

  const openModal = (item?: ExitType) => {
    setEditing(item?.id ?? null);
    setForm(item ? {
      name: item.name || '', code: item.code || '',
      requires_clearance: !!item.requires_clearance,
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
      requires_clearance: form.requires_clearance ?? true,
      description: form.description || '',
      is_active: form.is_active ?? true,
    };
    try {
      if (editing) await hrApi.exitTypes.update(editing, payload as Partial<ExitType>);
      else await hrApi.exitTypes.create(payload as Partial<ExitType>);
      toast.success(editing ? 'Exit type updated' : 'Exit type created');
      setModal(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to save exit type');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await hrApi.exitTypes.delete(deleteTarget.id);
      toast.success('Exit type deleted');
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Delete failed');
    } finally { setDeleting(false); }
  };

  return (
    <div className="animate-fadeIn space-y-2.5">
      <PageHeader dense theme={THEMES.sky} emoji="🚪" title="Exit Types"
        subtitle="Resignation, retirement, dismissal and clearance rules 🚶"
        badge={{ emoji: '🚪', value: items.length, label: 'Types' }} />

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <SectionTitle emoji="🚪" title="Exit Types"
          sub={`${items.length} exit type${items.length === 1 ? '' : 's'} configured`} />
        <div className="flex items-center gap-2 flex-wrap">
          <SearchInput value={search} onChange={setSearch} placeholder="Search exit types…" />
          <AddButton theme={THEMES.sky} onClick={() => openModal()} label="Add Exit Type" />
        </div>
      </div>

      <Panel>
        {loading ? (
          <LoadingState theme={THEMES.sky} label="Loading exit types…" />
        ) : filtered.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji={items.length ? '🔍' : '🚪'}
            title={items.length ? 'No matching exit types' : 'No exit types yet'}
            hint={items.length
              ? 'Try a different search term.'
              : 'Add how staff can leave, e.g. Resignation, End of Contract, Retirement.'}
            actionLabel={items.length ? undefined : 'Add Exit Type'}
            onAction={items.length ? undefined : () => openModal()} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th dense className="w-12">#</Th>
                  <Th dense>Name</Th>
                  <Th dense>Code</Th>
                  <Th dense>Clearance</Th>
                  <Th dense className="hidden md:table-cell">Description</Th>
                  <Th dense>Status</Th>
                  <Th dense align="right" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((x, idx) => (
                  <Tr key={x.id} theme={THEMES.sky}>
                    <td className="px-2.5 py-1.5">
                      <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold ${x.is_active ? 'bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-md' : 'bg-slate-100 text-slate-400'}`}>
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5">
                      <div className="flex items-center gap-2">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">🚪</span>
                        <span className="font-bold text-slate-700 truncate">{x.name}</span>
                      </div>
                    </td>
                    <td className="px-2.5 py-1.5"><Badge tone="indigo">{x.code || '—'}</Badge></td>
                    <td className="px-2.5 py-1.5">
                      <Badge tone={x.requires_clearance ? 'rose' : 'slate'}>
                        {x.requires_clearance ? '🧾 Clearance needed' : '⚡ No clearance'}
                      </Badge>
                    </td>
                    <td className="px-2.5 py-1.5 hidden md:table-cell text-xs text-slate-500 max-w-[240px] truncate">
                      {x.description || '—'}
                    </td>
                    <td className="px-2.5 py-1.5"><StatusPill active={!!x.is_active} /></td>
                    <td className="px-2.5 py-1.5">
                      <RowActions onEdit={() => openModal(x)} onDelete={() => setDeleteTarget(x)} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {modal && (
        <Modal theme={THEMES.sky} wide emoji={editing ? '✏️' : '🚪'}
          title={editing ? 'Edit Exit Type' : 'Add Exit Type'}
          subtitle="How staff leave the school"
          onClose={() => setModal(false)}
          footer={<ModalFooter theme={THEMES.sky} onCancel={() => setModal(false)} onSubmit={submit}
            saving={saving} submitLabel={editing ? '💾 Update Exit Type' : '✅ Create Exit Type'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Name" required>
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.name ?? ''} autoFocus
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Resignation" />
              </Field>
              <Field label="Code" required hint="Short unique code, e.g. RES">
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.code ?? ''}
                  onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
                  placeholder="RES" />
              </Field>
            </div>
            <Field label="Description" dense>
              <textarea rows={3} className={`${inp} resize-none`} value={form.description ?? ''}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Notice period, documentation required…" />
            </Field>
            <ToggleRow checked={form.requires_clearance ?? true}
              onChange={v => setForm(f => ({ ...f, requires_clearance: v }))}
              title="Requires clearance" sub="Assets and dues must be cleared before exit" />
            <ToggleRow checked={form.is_active ?? true}
              onChange={v => setForm(f => ({ ...f, is_active: v }))}
              title="Active" sub="Inactive types cannot be selected during an exit" />
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={!!deleteTarget} name={deleteTarget?.name || ''}
        label="Exit Type" deleting={deleting}
        onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </div>
  );
}
