import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { hrApi } from '../../api';
import type { Shift } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import {
  THEMES, PageHeader, Panel, SearchInput, SectionTitle, AddButton, RowActions,
  Field, ToggleRow, Modal, ModalFooter, StatusPill, Badge, LoadingState, EmptyState,
  Th, Tr, themeInputCls,
} from '../../components/CuteUI';

const toRows = (res: any): Shift[] =>
  Array.isArray(res?.data) ? res.data : (res?.data?.results || []);

type ShiftDraft = Omit<Shift, 'id' | 'late_after_minutes' | 'half_day_minutes'> & {
  late_after_minutes: string; half_day_minutes: string;
};

const emptyForm = (): ShiftDraft => ({
  name: '', code: '', start_time: '', end_time: '',
  late_after_minutes: '10', half_day_minutes: '240', is_active: true,
});

const num = (v: any, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && v !== '' && v !== null ? n : fallback;
};

const fromItem = (i: Shift): ShiftDraft => ({
  name: i.name || '', code: i.code || '',
  start_time: i.start_time || '', end_time: i.end_time || '',
  late_after_minutes: String(i.late_after_minutes ?? 10),
  half_day_minutes: String(i.half_day_minutes ?? 240),
  is_active: !!i.is_active,
});

/** minutes -> "7h 30m" for the table, keeps the setup screen readable */
const duration = (start?: string | null, end?: string | null) => {
  if (!start || !end) return null;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if ([sh, sm, eh, em].some(n => !Number.isFinite(n))) return null;
  let mins = (eh * 60 + em) - (sh * 60 + sm);
  if (mins < 0) mins += 24 * 60;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h${m ? ` ${m}m` : ''}`;
};

export default function ShiftSetupPage() {
  const inp = themeInputCls(THEMES.sky);
  const [items, setItems] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<ShiftDraft>(emptyForm());
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Shift | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    hrApi.shifts.list({ page_size: 500 })
      .then(res => setItems(toRows(res)))
      .catch((err: any) => toast.error(err?.response?.data?.detail || 'Failed to load shifts'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(i => [i.name, i.code].filter(Boolean).some(v => String(v).toLowerCase().includes(q)));
  }, [items, search]);

  const openModal = (item?: Shift) => {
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
      start_time: form.start_time || null,
      end_time: form.end_time || null,
      late_after_minutes: num(form.late_after_minutes, 10),
      half_day_minutes: num(form.half_day_minutes, 240),
      is_active: form.is_active ?? true,
    };
    try {
      if (editing) await hrApi.shifts.update(editing, payload as Partial<Shift>);
      else await hrApi.shifts.create(payload as Partial<Shift>);
      toast.success(editing ? 'Shift updated' : 'Shift created');
      setModal(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to save shift');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await hrApi.shifts.delete(deleteTarget.id);
      toast.success('Shift deleted');
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Delete failed');
    } finally { setDeleting(false); }
  };

  return (
    <div className="animate-fadeIn space-y-2.5">
      <PageHeader dense theme={THEMES.sky} emoji="⏰" title="Shifts"
        subtitle="Daily duty timings, grace minutes and half-day rules ⏱️"
        badge={{ emoji: '⏰', value: items.length, label: 'Shifts' }} />

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <SectionTitle emoji="⏰" title="Shifts"
          sub={`${items.length} shift${items.length === 1 ? '' : 's'} configured`} />
        <div className="flex items-center gap-2 flex-wrap">
          <SearchInput value={search} onChange={setSearch} placeholder="Search shifts…" />
          <AddButton theme={THEMES.sky} onClick={() => openModal()} label="Add Shift" />
        </div>
      </div>

      <Panel>
        {loading ? (
          <LoadingState theme={THEMES.sky} label="Loading shifts…" />
        ) : filtered.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji={items.length ? '🔍' : '⏰'}
            title={items.length ? 'No matching shifts' : 'No shifts yet'}
            hint={items.length
              ? 'Try a different search term.'
              : 'Add your duty shifts, e.g. Morning 08:00–13:00, Evening 13:00–17:00.'}
            actionLabel={items.length ? undefined : 'Add Shift'}
            onAction={items.length ? undefined : () => openModal()} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th dense className="w-12">#</Th>
                  <Th dense>Name</Th>
                  <Th dense>Code</Th>
                  <Th dense>Timings</Th>
                  <Th dense align="right">Duration</Th>
                  <Th dense align="right">Late after</Th>
                  <Th dense align="right">Half day</Th>
                  <Th dense>Status</Th>
                  <Th dense align="right" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((s, idx) => {
                  const dur = duration(s.start_time, s.end_time);
                  return (
                    <Tr key={s.id} theme={THEMES.sky}>
                      <td className="px-2.5 py-1.5">
                        <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold ${s.is_active ? 'bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-md' : 'bg-slate-100 text-slate-400'}`}>
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      </td>
                      <td className="px-2.5 py-1.5">
                        <div className="flex items-center gap-2">
                          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shrink-0">⏰</span>
                          <span className="font-bold text-slate-700 truncate">{s.name}</span>
                        </div>
                      </td>
                      <td className="px-2.5 py-1.5"><Badge tone="indigo">{s.code || '—'}</Badge></td>
                      <td className="px-2.5 py-1.5">
                        {s.start_time && s.end_time ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700">
                            🕐 {s.start_time.slice(0, 5)} <span className="text-slate-300">→</span> {s.end_time.slice(0, 5)}
                          </span>
                        ) : <span className="text-xs text-slate-300">Flexible</span>}
                      </td>
                      <td className="px-2.5 py-1.5 text-right text-xs text-slate-500">{dur || '—'}</td>
                      <td className="px-2.5 py-1.5 text-right">
                        <Badge tone={s.late_after_minutes ? 'amber' : 'slate'}>{s.late_after_minutes ?? 0} min</Badge>
                      </td>
                      <td className="px-2.5 py-1.5 text-right">
                        <Badge tone={s.half_day_minutes ? 'violet' : 'slate'}>{s.half_day_minutes ?? 0} min</Badge>
                      </td>
                      <td className="px-2.5 py-1.5"><StatusPill active={!!s.is_active} /></td>
                      <td className="px-2.5 py-1.5">
                        <RowActions onEdit={() => openModal(s)} onDelete={() => setDeleteTarget(s)} />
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
        <Modal theme={THEMES.sky} wide emoji={editing ? '✏️' : '⏰'}
          title={editing ? 'Edit Shift' : 'Add Shift'}
          subtitle="Duty timings and attendance rules"
          onClose={() => setModal(false)}
          footer={<ModalFooter theme={THEMES.sky} onCancel={() => setModal(false)} onSubmit={submit}
            saving={saving} submitLabel={editing ? '💾 Update Shift' : '✅ Create Shift'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Name" required>
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.name ?? ''} autoFocus
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Morning Shift" />
              </Field>
              <Field label="Code" required hint="Short unique code, e.g. MOR">
                <input type="text" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={form.code ?? ''}
                  onChange={e => setForm(f => ({ ...f, code: e.target.value }))}
                  placeholder="MOR" />
              </Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Start Time" dense>
                <input type="time" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={(form.start_time ?? '').slice(0, 5)}
                  onChange={e => setForm(f => ({ ...f, start_time: e.target.value }))} />
              </Field>
              <Field label="End Time" dense>
                <input type="time" className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'} value={(form.end_time ?? '').slice(0, 5)}
                  onChange={e => setForm(f => ({ ...f, end_time: e.target.value }))} />
              </Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Late After (minutes)" hint="Grace period from start time">
                <input type="number" min={0} className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'}
                  value={form.late_after_minutes}
                  onChange={e => setForm(f => ({ ...f, late_after_minutes: e.target.value }))} />
              </Field>
              <Field label="Half Day After (minutes)" hint="Worked minutes that make half a day">
                <input type="number" min={0} className={inp + ' !min-h-[36px] !py-1.5 !text-[13px]'}
                  value={form.half_day_minutes}
                  onChange={e => setForm(f => ({ ...f, half_day_minutes: e.target.value }))} />
              </Field>
            </div>
            <ToggleRow checked={form.is_active ?? true}
              onChange={v => setForm(f => ({ ...f, is_active: v }))}
              title="Active" sub="Inactive shifts are hidden from attendance" />
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={!!deleteTarget} name={deleteTarget?.name || ''}
        label="Shift" deleting={deleting}
        onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </div>
  );
}
