import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { hrApi } from '../../api';
import type { PerformanceCriterion } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import CuteDataTable, { type CuteColumn } from '../../components/CuteDataTable';
import {
  THEMES, PageHeader, Panel, SearchInput, SectionTitle, AddButton, RowActions,
  Field, ToggleRow, Modal, ModalFooter, StatusPill, Badge, NoticeBar, LoadingState,
  EmptyState, Th, Tr, themeInputCls,
} from '../../components/CuteUI';

const APPLIES_TO = ['All', 'Teaching', 'Non-Teaching'];

const toRows = (res: any): PerformanceCriterion[] =>
  Array.isArray(res?.data) ? res.data : (res?.data?.results || []);

type CriterionDraft = Omit<PerformanceCriterion, 'id' | 'weight' | 'max_score'> & {
  weight: string; max_score: string;
};

const emptyForm = (): CriterionDraft => ({
  name: '', code: '', weight: '0', max_score: '100', applies_to: 'All',
  description: '', is_active: true,
});

const num = (v: any, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== '' && v !== null ? n : fallback;
};

const fromItem = (i: PerformanceCriterion): CriterionDraft => ({
  name: i.name || '', code: i.code || '',
  weight: String(i.weight ?? 0),
  max_score: String(i.max_score ?? 100),
  applies_to: i.applies_to || 'All',
  description: i.description || '', is_active: !!i.is_active,
});

const clamp = (n: number) => Math.max(0, Math.min(100, n));

type BadgeTone = 'slate' | 'sky' | 'emerald' | 'amber' | 'rose' | 'violet' | 'indigo';

const appliesTone = (v?: string): BadgeTone =>
  v === 'Teaching' ? 'sky' : v === 'Non-Teaching' ? 'amber' : 'slate';

export default function PerformanceCriteriaSetupPage() {
  const inp = themeInputCls(THEMES.sky);
  const [items, setItems] = useState<PerformanceCriterion[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<CriterionDraft>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PerformanceCriterion | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    hrApi.performanceCriteria.list({ page_size: 500 })
      .then(res => setItems(toRows(res)))
      .catch((err: any) => toast.error(err?.response?.data?.detail || 'Failed to load performance criteria'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const openModal = (item?: PerformanceCriterion) => {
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
      weight: clamp(num(form.weight, 0)),
      max_score: num(form.max_score, 100),
      applies_to: form.applies_to || 'All',
      description: form.description || '',
      is_active: form.is_active ?? true,
    };
    try {
      if (editing) await hrApi.performanceCriteria.update(editing, payload as Partial<PerformanceCriterion>);
      else await hrApi.performanceCriteria.create(payload as Partial<PerformanceCriterion>);
      toast.success(editing ? 'Criterion updated' : 'Criterion created');
      setModal(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to save criterion');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await hrApi.performanceCriteria.delete(deleteTarget.id);
      toast.success('Criterion deleted');
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Delete failed');
    } finally { setDeleting(false); }
  };

  // weights of active criteria, per audience, so the school can see gaps at a glance
  const weightTotals = useMemo(() => {
    const acc: Record<string, number> = { All: 0, Teaching: 0, 'Non-Teaching': 0 };
    items.filter(i => i.is_active).forEach(i => {
      const key = APPLIES_TO.includes(i.applies_to || '') ? (i.applies_to as string) : 'All';
      acc[key] += num(i.weight, 0);
    });
    return acc;
  }, [items]);

  const unbalanced = weightTotals.Teaching !== 100 || weightTotals['Non-Teaching'] !== 100;

  const columns: CuteColumn[] = [
    { key: 'name', label: 'Name', emoji: '🎯' },
    { key: 'code', label: 'Code', type: 'code' },
    { key: 'max_score', label: 'Max score', type: 'number' },
    { key: 'weight', label: 'Weight', align: 'right', render: (v: any) => `${clamp(num(v, 0))}%` },
    { key: 'applies_to', label: 'Applies to', render: (v: any) => v === 'Teaching' ? '📖 Teaching' : v === 'Non-Teaching' ? '🗂️ Non-Teaching' : '🌐 All' },
    { key: 'description', label: 'Description' },
    { key: 'is_active', label: 'Status', type: 'status' },
  ];

  return (
    <div className="animate-fadeIn space-y-2.5">
      <PageHeader dense theme={THEMES.sky} emoji="📊" title="Performance Criteria"
        subtitle="Weighted criteria used to score staff performance 🎯"
        badge={{ emoji: '📊', value: items.length, label: 'Criteria' }} />

      <CuteDataTable
        title="Performance Criteria"
        icon="📊"
        theme={THEMES.sky}
        rows={items}
        loading={loading}
        columns={columns}
        searchKeys={['name', 'code', 'applies_to', 'description']}
        addLabel="Add New"
        onAdd={() => openModal()}
        onEdit={(row: any) => openModal(row)}
        onDelete={(row: any) => setDeleteTarget(row)}
        emptyHint="Add weighted criteria, e.g. Teaching Quality 40%, Punctuality 10%."
        filtersAbove={
          <>
            {items.length > 0 && (
              <div className="flex flex-wrap gap-2 px-3 pt-3">
                <Badge tone={weightTotals.Teaching === 100 ? 'emerald' : 'amber'}>⚖️ Teaching: {weightTotals.Teaching}%</Badge>
                <Badge tone={weightTotals['Non-Teaching'] === 100 ? 'emerald' : 'amber'}>⚖️ Non-Teaching: {weightTotals['Non-Teaching']}%</Badge>
                <Badge tone="slate">🌐 All staff: {weightTotals.All}%</Badge>
              </div>
            )}
            {unbalanced && (
              <div className="px-3 pt-3 text-[11px] font-bold text-amber-600">
                ⚖️ Active criteria should total 100% for each staff category.
              </div>
            )}
          </>
        }
      />

      {modal && (
        <Modal theme={THEMES.sky} wide emoji={editing ? '✏️' : '📊'}
          title={editing ? 'Edit Criterion' : 'Add Criterion'}
          subtitle="Weighted performance scoring"
          onClose={() => setModal(false)}
          footer={<ModalFooter theme={THEMES.sky} onCancel={() => setModal(false)} onSubmit={submit}
            saving={saving} submitLabel={editing ? '💾 Update Criterion' : '✅ Create Criterion'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Name" required>
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.name ?? ''} autoFocus
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Teaching Quality" />
              </Field>
              <Field label="Code" required hint="Short unique code, e.g. TQ">
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.code ?? ''}
                  onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
                  placeholder="TQ" />
              </Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Weight (%)" required hint="Share of the total score, 0–100">
                <input type="number" min={0} max={100} className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.weight}
                  onChange={e => setForm(f => ({ ...f, weight: e.target.value }))} />
              </Field>
              <Field label="Max score" required hint="Highest score obtainable">
                <input type="number" min={0} className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.max_score}
                  onChange={e => setForm(f => ({ ...f, max_score: e.target.value }))} />
              </Field>
            </div>
            <Field label="Applies to" required hint="Which staff category is scored with this criterion">
              <select className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.applies_to ?? 'All'}
                onChange={e => setForm(f => ({ ...f, applies_to: e.target.value }))}>
                {APPLIES_TO.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </Field>
            <Field label="Description" dense>
              <textarea rows={3} className={`${inp} resize-none`} value={form.description ?? ''}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                placeholder="How this criterion is assessed…" />
            </Field>
            <ToggleRow checked={form.is_active ?? true}
              onChange={v => setForm(f => ({ ...f, is_active: v }))}
              title="Active" sub="Inactive criteria are excluded from evaluations" />
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={!!deleteTarget} name={deleteTarget?.name || ''}
        label="Criterion" deleting={deleting}
        onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </div>
  );
}
