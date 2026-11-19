import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { hrApi } from '../../api';
import type { PerformanceCriterion } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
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
  const [search, setSearch] = useState('');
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(i =>
      [i.name, i.code, i.applies_to, i.description]
        .filter(Boolean).some(v => String(v).toLowerCase().includes(q)));
  }, [items, search]);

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

  return (
    <div className="animate-fadeIn space-y-2.5">
      <PageHeader dense theme={THEMES.sky} emoji="📊" title="Performance Criteria"
        subtitle="Weighted criteria used to score staff performance 🎯"
        badge={{ emoji: '📊', value: items.length, label: 'Criteria' }} />

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <SectionTitle emoji="📊" title="Performance Criteria"
          sub={`${items.length} criterion${items.length === 1 ? '' : 'ia'} configured`} />
        <div className="flex items-center gap-2 flex-wrap">
          <SearchInput value={search} onChange={setSearch} placeholder="Search criteria…" />
          <AddButton theme={THEMES.sky} onClick={() => openModal()} label="Add Criterion" />
        </div>
      </div>

      {items.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <Badge tone={weightTotals.Teaching === 100 ? 'emerald' : 'amber'}>
            ⚖️ Teaching: {weightTotals.Teaching}%
          </Badge>
          <Badge tone={weightTotals['Non-Teaching'] === 100 ? 'emerald' : 'amber'}>
            ⚖️ Non-Teaching: {weightTotals['Non-Teaching']}%
          </Badge>
          <Badge tone="slate">🌐 All staff: {weightTotals.All}%</Badge>
        </div>
      )}

      {unbalanced && (
        <NoticeBar tone="amber" emoji="⚖️">
          Active criteria should total 100% for each staff category. Adjust the weights so Teaching and
          Non-Teaching each reach 100%.
        </NoticeBar>
      )}

      <Panel>
        {loading ? (
          <LoadingState theme={THEMES.sky} label="Loading performance criteria…" />
        ) : filtered.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji={items.length ? '🔍' : '📊'}
            title={items.length ? 'No matching criteria' : 'No performance criteria yet'}
            hint={items.length
              ? 'Try a different search term.'
              : 'Add weighted criteria, e.g. Teaching Quality 40%, Punctuality 10%.'}
            actionLabel={items.length ? undefined : 'Add Criterion'}
            onAction={items.length ? undefined : () => openModal()} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th dense className="w-12">#</Th>
                  <Th dense>Name</Th>
                  <Th dense>Code</Th>
                  <Th dense align="right">Max score</Th>
                  <Th dense className="min-w-[150px]">Weight</Th>
                  <Th dense>Applies to</Th>
                  <Th dense className="hidden md:table-cell">Description</Th>
                  <Th dense>Status</Th>
                  <Th dense align="right" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((c, idx) => {
                  const w = clamp(num(c.weight, 0));
                  return (
                    <Tr key={c.id} theme={THEMES.sky}>
                      <td className="px-2.5 py-1.5">
                        <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold ${c.is_active ? 'bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-md' : 'bg-slate-100 text-slate-400'}`}>
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5">
                        <div className="flex items-center gap-2">
                          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">🎯</span>
                          <span className="font-bold text-slate-700 truncate">{c.name}</span>
                        </div>
                      </td>
                      <td className="px-2.5 py-1.5"><Badge tone="indigo">{c.code || '—'}</Badge></td>
                      <td className="px-2.5 py-1.5 text-right">
                        <span className="font-mono text-xs font-bold text-slate-700">{c.max_score ?? 0}</span>
                      </td>
                      <td className="px-2.5 py-1.5">
                        <div className="flex items-center gap-2">
                          <Badge tone={w > 0 ? 'sky' : 'slate'}>⚖️ {w}%</Badge>
                          <div className="flex-1 min-w-[70px] h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-500 transition-all duration-300"
                              style={{ width: `${w}%` }} />
                          </div>
                        </div>
                      </td>
                      <td className="px-2.5 py-1.5">
                        <Badge tone={appliesTone(c.applies_to)}>
                          {c.applies_to === 'Teaching' ? '📖 Teaching' : c.applies_to === 'Non-Teaching' ? '🗂️ Non-Teaching' : '🌐 All'}
                        </Badge>
                      </td>
                      <td className="px-2.5 py-1.5 hidden md:table-cell text-xs text-slate-500 max-w-[200px] truncate">
                        {c.description || '—'}
                      </td>
                      <td className="px-2.5 py-1.5"><StatusPill active={!!c.is_active} /></td>
                      <td className="px-2.5 py-1.5">
                        <RowActions onEdit={() => openModal(c)} onDelete={() => setDeleteTarget(c)} />
                      </td>
                    </Tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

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
