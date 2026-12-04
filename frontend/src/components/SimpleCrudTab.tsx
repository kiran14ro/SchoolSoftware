import { useState } from 'react';
import toast from 'react-hot-toast';
import DeleteConfirmModal from './DeleteConfirmModal';
import {
  THEMES, type Theme, Field, Modal, ModalFooter, themeInputCls,
} from './CuteUI';
import CuteDataTable, { type CuteColumn } from './CuteDataTable';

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

  // The same column shapes as /finance/allowance: first column gets an avatar,
  // codes get a soft mono chip, booleans a status chip, numbers a soft pill.
  const columns: CuteColumn[] = [
    { key: 'name', label: 'Name', emoji: icon },
    ...(extraFields || []).map(ef => ({
      key: ef.key,
      label: ef.label,
      type: (ef.key === 'code' ? 'code'
        : ef.type === 'number' ? 'number'
        : ef.type === 'checkbox' && /active|enabled/i.test(ef.key) ? 'status'
        : 'text') as CuteColumn['type'],
      render: ef.type === 'checkbox' && !/active|enabled/i.test(ef.key)
        ? (v: any) => (v ? 'Yes' : 'No') : undefined,
    })),
  ];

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

  return (
    <div className="space-y-3.5">
      <CuteDataTable
        title={label}
        subtitle={description || `${items.length} record${items.length === 1 ? '' : 's'} configured`}
        icon={icon}
        theme={theme}
        rows={items}
        columns={columns}
        addLabel="Add New"
        onAdd={() => openModal()}
        onEdit={(item: any) => openModal(item)}
        onDelete={(item: any) => confirmDelete(item.id, item.name)}
        emptyHint="Add your first record, or load sample data to get a head start."
        toolbarExtra={seedData && seedData.length > 0 && items.length === 0 ? (
          <button onClick={handleSeed} disabled={seeding}
            className="px-3.5 py-2.5 bg-white/80 backdrop-blur-md border border-white text-sky-700 text-xs font-bold rounded-2xl shadow-md shadow-sky-100/50 hover:shadow-lg hover:-translate-y-0.5 active:scale-95 transition-all">
            {seeding ? '⏳ Loading…' : '🌱 Load Sample Data'}
          </button>
        ) : undefined}
      />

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
