import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { hrApi } from '../../api';
import type { ContractType } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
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
  const [search, setSearch] = useState('');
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(i =>
      [i.name, i.code, i.description].filter(Boolean).some(v => String(v).toLowerCase().includes(q)));
  }, [items, search]);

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

  return (
    <div className="animate-fadeIn space-y-2.5">
      <PageHeader dense theme={THEMES.sky} emoji="📝" title="Contract Types"
        subtitle="Appointment contracts and how long they run 🤝"
        badge={{ emoji: '📝', value: items.length, label: 'Types' }} />

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <SectionTitle emoji="📝" title="Contract Types"
          sub={`${items.length} contract type${items.length === 1 ? '' : 's'} configured`} />
        <div className="flex items-center gap-2 flex-wrap">
          <SearchInput value={search} onChange={setSearch} placeholder="Search contract types…" />
          <AddButton theme={THEMES.sky} onClick={() => openModal()} label="Add Contract Type" />
        </div>
      </div>

      <Panel>
        {loading ? (
          <LoadingState theme={THEMES.sky} label="Loading contract types…" />
        ) : filtered.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji={items.length ? '🔍' : '📝'}
            title={items.length ? 'No matching contract types' : 'No contract types yet'}
            hint={items.length
              ? 'Try a different search term.'
              : 'Add the contract types your school issues, e.g. Permanent, One Year, Six Month.'}
            actionLabel={items.length ? undefined : 'Add Contract Type'}
            onAction={items.length ? undefined : () => openModal()} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th dense className="w-12">#</Th>
                  <Th dense>Name</Th>
                  <Th dense>Code</Th>
                  <Th dense align="right">Duration (months)</Th>
                  <Th dense align="right">Human readable</Th>
                  <Th dense className="hidden md:table-cell">Description</Th>
                  <Th dense>Status</Th>
                  <Th dense align="right" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((c, idx) => (
                  <Tr key={c.id} theme={THEMES.sky}>
                    <td className="px-2.5 py-1.5">
                      <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold ${c.is_active ? 'bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-md' : 'bg-slate-100 text-slate-400'}`}>
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5">
                      <div className="flex items-center gap-2">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">📝</span>
                        <span className="font-bold text-slate-700 truncate">{c.name}</span>
                      </div>
                    </td>
                    <td className="px-2.5 py-1.5"><Badge tone="indigo">{c.code || '—'}</Badge></td>
                    <td className="px-2.5 py-1.5 text-right">
                      <span className="font-mono text-xs font-bold text-slate-700">{c.duration_months ?? 0}</span>
                    </td>
                    <td className="px-2.5 py-1.5 text-right">
                      <Badge tone="violet">🗓️ {years(c.duration_months)}</Badge>
                    </td>
                    <td className="px-2.5 py-1.5 hidden md:table-cell text-xs text-slate-500 max-w-[220px] truncate">
                      {c.description || '—'}
                    </td>
                    <td className="px-2.5 py-1.5"><StatusPill active={!!c.is_active} /></td>
                    <td className="px-2.5 py-1.5">
                      <RowActions onEdit={() => openModal(c)} onDelete={() => setDeleteTarget(c)} />
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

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
