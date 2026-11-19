import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { hrApi } from '../../api';
import type { EmploymentType } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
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
  const [search, setSearch] = useState('');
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(i =>
      [i.name, i.code, i.description]
        .filter(Boolean).some(v => String(v).toLowerCase().includes(q)));
  }, [items, search]);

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

  return (
    <div className="animate-fadeIn space-y-2.5">
      <PageHeader dense theme={THEMES.sky} emoji="📑" title="Employment Types"
        subtitle="Permanent, contractual, part-time and more 🕒"
        badge={{ emoji: '📑', value: items.length, label: 'Types' }} />

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <SectionTitle emoji="📑" title="Employment Types"
          sub={`${items.length} type${items.length === 1 ? '' : 's'} configured`} />
        <div className="flex items-center gap-2 flex-wrap">
          <SearchInput value={search} onChange={setSearch} placeholder="Search employment types…" />
          <AddButton theme={THEMES.sky} onClick={() => openModal()} label="Add Employment Type" />
        </div>
      </div>

      <Panel>
        {loading ? (
          <LoadingState theme={THEMES.sky} label="Loading employment types…" />
        ) : filtered.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji={items.length ? '🔍' : '📑'}
            title={items.length ? 'No matching employment types' : 'No employment types yet'}
            hint={items.length
              ? 'Try a different search term.'
              : 'Define how your staff are engaged — full time, part time, contractual, internship…'}
            actionLabel={items.length ? undefined : 'Add Employment Type'}
            onAction={items.length ? undefined : () => openModal()} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th dense className="w-12">#</Th>
                  <Th dense>Name</Th>
                  <Th dense>Code</Th>
                  <Th dense>Paid</Th>
                  <Th dense>Contractual</Th>
                  <Th dense className="hidden md:table-cell">Description</Th>
                  <Th dense>Status</Th>
                  <Th dense align="right" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((e, idx) => (
                  <Tr key={e.id} theme={THEMES.sky}>
                    <td className="px-2.5 py-1.5">
                      <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold ${e.is_active ? 'bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-md' : 'bg-slate-100 text-slate-400'}`}>
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5">
                      <div className="flex items-center gap-2">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">📑</span>
                        <span className="font-bold text-slate-700 truncate">{e.name}</span>
                      </div>
                    </td>
                    <td className="px-2.5 py-1.5"><Badge tone="indigo">{e.code || '—'}</Badge></td>
                    <td className="px-2.5 py-1.5">
                      <Badge tone={e.is_paid ? 'emerald' : 'slate'}>
                        {e.is_paid ? '💰 Paid' : '🚫 Unpaid'}
                      </Badge>
                    </td>
                    <td className="px-2.5 py-1.5">
                      <Badge tone={e.is_contractual ? 'amber' : 'slate'}>
                        {e.is_contractual ? '📜 Contract' : '♾️ Regular'}
                      </Badge>
                    </td>
                    <td className="px-2.5 py-1.5 hidden md:table-cell text-xs text-slate-500 max-w-[220px] truncate">
                      {e.description || '—'}
                    </td>
                    <td className="px-2.5 py-1.5"><StatusPill active={!!e.is_active} /></td>
                    <td className="px-2.5 py-1.5">
                      <RowActions onEdit={() => openModal(e)} onDelete={() => setDeleteTarget(e)} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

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
