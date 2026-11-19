import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { hrApi } from '../../api';
import type { StaffType } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import {
  THEMES, PageHeader, Panel, SearchInput, SectionTitle, AddButton, RowActions,
  Field, ToggleRow, Modal, ModalFooter, StatusPill, Badge, LoadingState, EmptyState,
  Th, Tr, themeInputCls,
} from '../../components/CuteUI';

const CATEGORIES = ['Teaching', 'Non-Teaching'];

const toRows = (res: any): StaffType[] =>
  Array.isArray(res?.data) ? res.data : (res?.data?.results || []);

const emptyForm = (): Partial<StaffType> => ({
  name: '', code: '', category: 'Teaching', description: '', is_active: true,
});

export default function StaffTypeSetupPage() {
  const inp = themeInputCls(THEMES.sky);
  const [items, setItems] = useState<StaffType[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<Partial<StaffType>>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<StaffType | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    hrApi.staffTypes.list({ page_size: 500 })
      .then(res => setItems(toRows(res)))
      .catch((err: any) => toast.error(err?.response?.data?.detail || 'Failed to load staff types'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(i =>
      [i.name, i.code, i.category, i.description]
        .filter(Boolean).some(v => String(v).toLowerCase().includes(q)));
  }, [items, search]);

  const openModal = (item?: StaffType) => {
    setEditing(item?.id ?? null);
    setForm(item ? {
      name: item.name || '', code: item.code || '', category: item.category || 'Teaching',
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
      category: form.category || 'Teaching',
      description: form.description || '',
      is_active: form.is_active ?? true,
    };
    try {
      if (editing) await hrApi.staffTypes.update(editing, payload as Partial<StaffType>);
      else await hrApi.staffTypes.create(payload as Partial<StaffType>);
      toast.success(editing ? 'Staff type updated' : 'Staff type created');
      setModal(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to save staff type');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await hrApi.staffTypes.delete(deleteTarget.id);
      toast.success('Staff type deleted');
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Delete failed');
    } finally { setDeleting(false); }
  };

  const activeCount = items.filter(i => i.is_active).length;

  return (
    <div className="animate-fadeIn space-y-2.5">
      <PageHeader dense theme={THEMES.sky} emoji="🧑‍🏫" title="Staff Types"
        subtitle="Teaching and non-teaching categories for your staff 👥"
        badge={{ emoji: '🏷️', value: items.length, label: 'Types' }} />

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <SectionTitle emoji="🏷️" title="Staff Types"
          sub={`${items.length} type${items.length === 1 ? '' : 's'} · ${activeCount} active`} />
        <div className="flex items-center gap-2 flex-wrap">
          <SearchInput value={search} onChange={setSearch} placeholder="Search staff types…" />
          <AddButton theme={THEMES.sky} onClick={() => openModal()} label="Add Staff Type" />
        </div>
      </div>

      <Panel>
        {loading ? (
          <LoadingState theme={THEMES.sky} label="Loading staff types…" />
        ) : filtered.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji={items.length ? '🔍' : '🏷️'}
            title={items.length ? 'No matching staff types' : 'No staff types yet'}
            hint={items.length
              ? 'Try a different search term.'
              : 'Create the staff categories your school uses, e.g. Teacher, Office Staff, Support Staff.'}
            actionLabel={items.length ? undefined : 'Add Staff Type'}
            onAction={items.length ? undefined : () => openModal()} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th dense className="w-12">#</Th>
                  <Th dense>Name</Th>
                  <Th dense>Code</Th>
                  <Th dense>Category</Th>
                  <Th dense align="right">Staff</Th>
                  <Th dense className="hidden md:table-cell">Description</Th>
                  <Th dense>Status</Th>
                  <Th dense align="right" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((s, idx) => (
                  <Tr key={s.id} theme={THEMES.sky}>
                    <td className="px-2.5 py-1.5">
                      <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold ${s.is_active ? 'bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-md' : 'bg-slate-100 text-slate-400'}`}>
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5">
                      <div className="flex items-center gap-2">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">
                          {s.category === 'Non-Teaching' ? '🗂️' : '📖'}
                        </span>
                        <span className="font-bold text-slate-700 truncate">{s.name}</span>
                      </div>
                    </td>
                    <td className="px-2.5 py-1.5"><Badge tone="indigo">{s.code || '—'}</Badge></td>
                    <td className="px-2.5 py-1.5">
                      <Badge tone={s.category === 'Teaching' ? 'sky' : 'amber'}>
                        {s.category === 'Teaching' ? '📖 Teaching' : '🗂️ Non-Teaching'}
                      </Badge>
                    </td>
                    <td className="px-2.5 py-1.5 text-right">
                      <span className="font-mono text-xs font-bold text-slate-600">{s.employee_count ?? 0}</span>
                    </td>
                    <td className="px-2.5 py-1.5 hidden md:table-cell text-xs text-slate-500 max-w-[220px] truncate">
                      {s.description || '—'}
                    </td>
                    <td className="px-2.5 py-1.5"><StatusPill active={!!s.is_active} /></td>
                    <td className="px-2.5 py-1.5">
                      <RowActions
                        onEdit={() => openModal(s)}
                        onDelete={() => setDeleteTarget(s)} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {modal && (
        <Modal theme={THEMES.sky} wide emoji={editing ? '✏️' : '🏷️'}
          title={editing ? 'Edit Staff Type' : 'Add Staff Type'}
          subtitle="Categories used when creating staff records"
          onClose={() => setModal(false)}
          footer={<ModalFooter theme={THEMES.sky} onCancel={() => setModal(false)} onSubmit={submit}
            saving={saving} submitLabel={editing ? '💾 Update Staff Type' : '✅ Create Staff Type'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Name" required>
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.name ?? ''} autoFocus
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Senior Teacher" />
              </Field>
              <Field label="Code" required hint="Short unique code, e.g. TCH">
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.code ?? ''}
                  onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
                  placeholder="TCH" />
              </Field>
            </div>
            <Field label="Category" required hint="Teaching types are eligible for subject assignment">
              <select className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.category ?? 'Teaching'}
                onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Description" dense>
              <textarea rows={2} className={`${inp} resize-none`} value={form.description ?? ''}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="What this category is used for…" />
            </Field>
            <ToggleRow checked={form.is_active ?? true}
              onChange={v => setForm(f => ({ ...f, is_active: v }))}
              title="Active" sub="Inactive types are hidden when creating staff" />
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={!!deleteTarget} name={deleteTarget?.name || ''}
        label="Staff Type" deleting={deleting}
        onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </div>
  );
}
