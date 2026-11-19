import { useState } from 'react';
import toast from 'react-hot-toast';
import DeleteConfirmModal from './DeleteConfirmModal';
import {
  THEMES, type Theme, Panel, SectionTitle, EmptyState, Badge,
  AddButton, RowActions, Field, Modal, ModalFooter, themeInputCls,
} from './CuteUI';

const AVATAR_GRADS = [
  'from-sky-600 to-teal-500', 'from-violet-500 to-indigo-500', 'from-emerald-500 to-teal-500',
  'from-amber-400 to-orange-500', 'from-rose-400 to-sky-500', 'from-cyan-500 to-sky-500',
  'from-indigo-500 to-sky-600', 'from-sky-400 to-violet-500',
];
const CARD_EMOJIS = ['🌟', '✨', '💖', '🎀', '🌈', '⭐', '🌸', '🍭', '🎈', '🧸', '🦋', '🌻'];

type SimpleItem = { id: number; name: string };

export default function SimpleCrudTab({ label, api, items, onRefresh, extraFields, seedData, icon = '📋', description, theme = THEMES.sky }: {
  label: string;
  api: { list: any; create: any; update: any; delete: any };
  items: SimpleItem[];
  onRefresh: () => void;
  extraFields?: { key: string; label: string; type?: string; placeholder?: string; defaultValue?: any }[];
  seedData?: { name: string; [key: string]: any }[];
  icon?: string;
  description?: string;
  theme?: Theme;
}) {
  const inp = themeInputCls(theme);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<Record<string, any>>({ name: '' });
  const [editing, setEditing] = useState<number | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [search, setSearch] = useState('');

  const confirmDelete = (id: number, name: string) => {
    setDeleteTarget({ id, name });
    setShowDeleteConfirm(true);
  };

  const openModal = (item?: any) => {
    if (item) {
      setEditing(item.id);
      const f: Record<string, any> = { name: item.name };
      extraFields?.forEach(ef => {
        if (ef.key === 'class_rooms' && Array.isArray(item.class_rooms)) {
          f[ef.key] = item.class_rooms.join(', ');
        } else {
          f[ef.key] = ef.type === 'checkbox' ? !!item[ef.key] : (item[ef.key] ?? ef.defaultValue ?? '');
        }
      });
      setForm(f);
    } else {
      setEditing(null);
      const f: Record<string, any> = { name: '' };
      extraFields?.forEach(ef => { f[ef.key] = ef.type === 'checkbox' ? (ef.defaultValue ?? false) : (ef.defaultValue ?? ''); });
      setForm(f);
    }
    setShowModal(true);
  };

  const handleSubmit = async () => {
    if (!form.name?.trim()) { toast.error('Name is required'); return; }
    setSaving(true);
    try {
      const payload = { ...form };
      if (payload.class_rooms && typeof payload.class_rooms === 'string') {
        payload.class_rooms = payload.class_rooms.split(',').map((s: string) => Number(s.trim())).filter((n: number) => n > 0);
      }
      if (editing) await api.update(editing, payload);
      else await api.create(payload);
      toast.success(editing ? 'Updated' : 'Created');
      setShowModal(false);
      onRefresh();
    } catch (err: any) {
      const msg = err?.response?.data ? JSON.stringify(err.response.data) : err.message || 'Failed';
      toast.error(msg);
    }
    finally { setSaving(false); }
  };

  const handleDelete = async (id: number) => {
    try { await api.delete(id); toast.success('Deleted'); onRefresh(); setShowDeleteConfirm(false); }
    catch (err: any) { toast.error(err?.response?.data?.detail || 'Delete failed'); }
  };

  const handleSeed = async () => {
    if (!seedData || seedData.length === 0) return;
    setSeeding(true);
    let success = 0, failed = 0;
    for (const item of seedData) {
      try { await api.create(item); success++; } catch { failed++; }
    }
    toast.success(`${success} sample(s) loaded${failed ? `, ${failed} failed` : ''}`);
    setSeeding(false);
    onRefresh();
  };

  const filtered = search.trim()
    ? items.filter(i => i.name.toLowerCase().includes(search.trim().toLowerCase()))
    : items;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <SectionTitle emoji={icon} title={label}
        sub={description || `${items.length} record${items.length === 1 ? '' : 's'} configured`}
        right={
          <div className="flex items-center gap-2">
            {seedData && seedData.length > 0 && items.length === 0 && (
              <button onClick={handleSeed} disabled={seeding}
                className="px-3.5 py-2.5 bg-white/80 backdrop-blur-md border border-white text-sky-700 text-xs font-bold rounded-2xl shadow-md shadow-sky-100/50 hover:shadow-lg hover:-translate-y-0.5 active:scale-95 transition-all">
                {seeding ? '⏳ Loading…' : '🌱 Load Sample Data'}
              </button>
            )}
            <AddButton theme={theme} onClick={() => openModal()} label={`Add ${label}`} />
          </div>
        } />

      {items.length === 0 ? (
        <Panel>
          <EmptyState theme={theme} emoji={icon} title={`No ${label.toLowerCase()} yet`}
            hint="Add your first record, or load sample data to get a head start."
            actionLabel={`Add ${label}`} onAction={() => openModal()} />
        </Panel>
      ) : (
        <>
          {items.length > 6 && (
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">🔍</span>
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder={`Search ${label.toLowerCase()}…`}
                className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-2xl text-sm bg-white/80 placeholder:text-slate-300 focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300 outline-none transition-all" />
            </div>
          )}

          <Panel className="p-4">
            {filtered.length === 0 ? (
              <EmptyState theme={theme} emoji="🔍" title="No matching records"
                hint="Try a different search term." />
            ) : (
              <>
                <div className="mb-3 flex items-center gap-2 flex-wrap">
                  <Badge tone="sky">✨ {filtered.length} record{filtered.length === 1 ? '' : 's'}</Badge>
                  {search && <Badge tone="amber">🔍 “{search}”</Badge>}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                  {filtered.map((item, idx) => {
                    const grad = AVATAR_GRADS[idx % AVATAR_GRADS.length];
                    const emoji = CARD_EMOJIS[idx % CARD_EMOJIS.length];
                    return (
                      <div key={item.id}
                        className="group relative overflow-hidden rounded-2xl border border-slate-100 bg-white/80 hover:bg-white hover:border-sky-200 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 p-3">
                        <div className="absolute -top-3 -right-2 text-4xl opacity-[0.08] group-hover:opacity-15 transition-opacity duration-200 select-none">{emoji}</div>
                        <div className="relative flex flex-col items-center gap-2">
                          <div className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${grad} flex items-center justify-center text-white text-base font-extrabold shadow-md ring-2 ring-white`}>
                            {item.name.charAt(0).toUpperCase()}
                          </div>
                          <p className="text-center font-bold text-slate-700 text-xs leading-tight line-clamp-2 w-full">{item.name}</p>
                          <RowActions onEdit={() => openModal(item)} onDelete={() => confirmDelete(item.id, item.name)} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </Panel>
        </>
      )}

      {showModal && (
        <Modal theme={theme} wide emoji={editing ? '✏️' : icon}
          title={editing ? `Edit ${label}` : `Add ${label}`}
          subtitle={description || `Create a new ${label.toLowerCase()} record`}
          onClose={() => setShowModal(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowModal(false)} onSubmit={handleSubmit}
            saving={saving} submitLabel={editing ? `💾 Update ${label}` : `✅ Create ${label}`} />}>
          <div className="space-y-4">
            <Field label="Name" required>
              <input type="text" value={form.name || ''} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                className={inp} placeholder={`e.g. ${label} name`} autoFocus />
            </Field>
            {extraFields?.map(ef => (
              ef.type === 'checkbox' ? (
                <label key={ef.key} className="flex items-center gap-3 cursor-pointer p-3.5 rounded-2xl bg-slate-50 hover:bg-slate-100 transition-colors">
                  <input type="checkbox" checked={!!form[ef.key]}
                    onChange={e => setForm(p => ({ ...p, [ef.key]: e.target.checked }))}
                    className="w-4 h-4 accent-emerald-500" />
                  <div>
                    <p className="text-sm font-semibold text-slate-700">{ef.label}</p>
                    {ef.placeholder && <p className="text-[11px] text-slate-400">{ef.placeholder}</p>}
                  </div>
                </label>
              ) : (
                <Field key={ef.key} label={ef.label} hint={ef.placeholder}>
                  <input type={ef.type || 'text'} placeholder={ef.placeholder || ''}
                    value={form[ef.key] ?? ''}
                    onChange={e => setForm(p => ({ ...p, [ef.key]: ef.type === 'number' ? Number(e.target.value) : e.target.value }))}
                    className={inp} />
                </Field>
              )
            ))}
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label={label}
        onConfirm={() => handleDelete(deleteTarget!.id)} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}
