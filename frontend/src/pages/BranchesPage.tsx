import { useEffect, useState } from 'react';
import { branchApi } from '../api';
import toast from 'react-hot-toast';
import type { Branch } from '../types';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  LoadingState, EmptyState, StatusPill, Badge, AddButton, RowActions, Field,
  ToggleRow, Modal, ModalFooter,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);
const SOFT_CARD = 'p-4 rounded-2xl bg-gradient-to-br from-sky-50/80 to-indigo-50/50 border border-sky-100';

const empty = { name: '', address: '', phone: '', email: '', is_main: false, is_active: true };

export default function BranchesPage() {
  const [data, setData] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState<Branch | null>(null);
  const [form, setForm] = useState(empty);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

  const confirmDelete = (id: number, name: string) => {
    setDeleteTarget({ id, name });
    setShowDeleteConfirm(true);
  };

  const load = async () => {
    setLoading(true);
    try { const r = await branchApi.list(); setData(r.data.results || []); } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to load'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const openAdd = () => { setEditing(null); setForm(empty); setShow(true); };
  const openEdit = (b: Branch) => { setEditing(b); setForm({ name: b.name, address: b.address, phone: b.phone, email: b.email, is_main: b.is_main, is_active: b.is_active }); setShow(true); };

  const save = async () => {
    if (!form.name) { toast.error('Name is required'); return; }
    try {
      if (editing) { await branchApi.update(editing.id, form); toast.success('Updated'); }
      else { await branchApi.create(form); toast.success('Created'); }
      setShow(false); load();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Save failed'); }
  };

  const remove = async (id: number) => {
    try { await branchApi.delete(id); toast.success('Deleted'); load(); setShowDeleteConfirm(false); } catch (err: any) { toast.error(err?.response?.data?.detail || 'Delete failed'); }
  };

  const mainBranch = data.filter(b => b.is_main).length;
  const activeBranches = data.filter(b => b.is_active).length;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="🏢" title="Branches"
        subtitle="Manage school branches and locations — spread out, stay connected 💙"
        decor={['🏫', '✨', '💫']}
        badge={{ emoji: '🏢', value: loading ? '—' : data.length, label: 'Branches' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <StatCard dense theme={theme} emoji="🏢" label="Total Branches" value={loading ? '—' : data.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="⭐" label="Main Branch" value={loading ? '—' : mainBranch} tint="bg-amber-400" hint="head office" />
        <StatCard dense theme={theme} emoji="💚" label="Active" value={loading ? '—' : activeBranches} tint="bg-emerald-400" />
      </div>

      <div className="space-y-2.5">
        <SectionTitle emoji="🏬" title="Branch Directory"
          sub={`${data.length} location${data.length === 1 ? '' : 's'} in the list`}
          right={<AddButton theme={theme} onClick={openAdd} label="Add Branch" />} />

        <Panel>
          {loading ? (
            <LoadingState theme={theme} label="Finding branches…" />
          ) : data.length === 0 ? (
            <EmptyState theme={theme} emoji="🏢" title="No branches added yet"
              hint="Add your first branch to start spreading out."
              actionLabel="Add First Branch" onAction={openAdd} />
          ) : (
            <div className="p-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {data.map(b => (
                <div key={b.id}
                  className="group relative bg-white/80 backdrop-blur-md rounded-2xl border border-white shadow-[0_6px_20px_-8px_rgba(56,189,248,0.35)] p-3.5 hover:-translate-y-0.5 hover:shadow-lg transition-all duration-200">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-500 text-white flex items-center justify-center text-xs font-bold shadow-md shrink-0">
                        {b.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-800 text-sm truncate">{b.name}</p>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          {b.is_main && <Badge tone="amber">⭐ Main</Badge>}
                          <StatusPill active={b.is_active} />
                        </div>
                      </div>
                    </div>
                    <RowActions onEdit={() => openEdit(b)} onDelete={() => confirmDelete(b.id, b.name)} />
                  </div>

                  <div className="mt-2.5 space-y-1.5">
                    {b.address && (
                      <p className="flex items-start gap-1.5 text-[11px] text-slate-500 font-medium">
                        <span>📍</span><span className="truncate">{b.address}</span>
                      </p>
                    )}
                    {b.phone && (
                      <p className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
                        <span>📞</span><span className="font-mono">{b.phone}</span>
                      </p>
                    )}
                    {b.email && (
                      <p className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
                        <span>✉️</span><span className="truncate">{b.email}</span>
                      </p>
                    )}
                    {!b.address && !b.phone && !b.email && (
                      <p className="text-[11px] text-slate-300 font-medium">No contact details yet</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {show && (
        <Modal theme={theme} emoji="🏢" title={editing ? 'Edit Branch' : 'Add Branch'}
          subtitle="Keep every campus in the loop"
          onClose={() => setShow(false)}
          footer={
            <ModalFooter theme={theme} onCancel={() => setShow(false)} onSubmit={save}
              submitLabel={`✅ ${editing ? 'Update Branch' : 'Create Branch'}`} />
          }>
          <div className="space-y-3.5">
            <div className={SOFT_CARD}>
              <Field label="Name" required>
                <input className={inp} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Kathmandu Model Campus" />
              </Field>
              <div className="mt-3">
                <Field label="Address">
                  <input className={inp} value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} placeholder="Street, city" />
                </Field>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="Phone">
                  <input className={inp} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
                </Field>
                <Field label="Email">
                  <input className={inp} type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
                </Field>
              </div>
            </div>
            <ToggleRow checked={form.is_main} onChange={v => setForm({ ...form, is_main: v })}
              title="⭐ Main Branch" sub="This is the school's head office" />
          </div>
        </Modal>
      )}
      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Branch" onConfirm={() => remove(deleteTarget!.id)} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}
