import { useEffect, useState } from 'react';
import { supplierApi } from '../api';
import toast from 'react-hot-toast';
import type { Supplier } from '../types';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  SearchInput, LoadingState, EmptyState, StatusPill, Badge, AddButton, RowActions,
  Field, ToggleRow, Modal, ModalFooter, GroupLabel,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);
const SOFT_CARD = 'p-4 rounded-2xl bg-gradient-to-br from-sky-50/80 to-indigo-50/50 border border-sky-100';

const empty = { name: '', company: '', phone: '', email: '', address: '', pan_no: '', is_active: true, notes: '' };

const AVATAR_GRADS = [
  'from-sky-500 to-indigo-500', 'from-emerald-500 to-teal-500',
  'from-amber-400 to-orange-500', 'from-rose-400 to-pink-500',
  'from-violet-500 to-purple-500', 'from-cyan-500 to-sky-500',
];

export default function SuppliersPage() {
  const [data, setData] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState(empty);
  const [search, setSearch] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

  const confirmDelete = (id: number, name: string) => {
    setDeleteTarget({ id, name });
    setShowDeleteConfirm(true);
  };

  const load = async () => {
    setLoading(true);
    try { const r = await supplierApi.list(); setData(r.data.results || []); } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to load'); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const filtered = data.filter(s => s.name.toLowerCase().includes(search.toLowerCase()) || s.company?.toLowerCase().includes(search.toLowerCase()));

  const openAdd = () => { setEditing(null); setForm(empty); setShow(true); };
  const openEdit = (s: Supplier) => {
    setEditing(s);
    setForm({ name: s.name, company: s.company || '', phone: s.phone, email: s.email || '', address: s.address || '', pan_no: s.pan_no || '', is_active: s.is_active, notes: '' });
    setShow(true);
  };

  const save = async () => {
    if (!form.name || !form.phone) { toast.error('Name and phone required'); return; }
    try {
      if (editing) { await supplierApi.update(editing.id, form); toast.success('Updated'); }
      else { await supplierApi.create(form); toast.success('Created'); }
      setShow(false); load();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Save failed'); }
  };

  const remove = async (id: number) => {
    try { await supplierApi.delete(id); toast.success('Deleted'); load(); setShowDeleteConfirm(false); } catch (err: any) { toast.error(err?.response?.data?.detail || 'Delete failed'); }
  };

  const activeSuppliers = data.filter(s => s.is_active).length;
  const withPan = data.filter(s => !!s.pan_no).length;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="🤝" title="Suppliers"
        subtitle="Manage vendors and suppliers — friendly faces for every delivery 💙"
        decor={['📦', '✨', '💫']}
        badge={{ emoji: '🤝', value: loading ? '—' : data.length, label: 'Suppliers' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <StatCard dense theme={theme} emoji="🤝" label="Total Suppliers" value={loading ? '—' : data.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="💚" label="Active" value={loading ? '—' : activeSuppliers} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="🧾" label="PAN Registered" value={loading ? '—' : withPan} tint="bg-amber-400" hint="tax ready" />
      </div>

      <Panel className="p-3.5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[200px] pb-0.5">
            <SearchInput value={search} onChange={setSearch} placeholder="Search suppliers…" />
          </div>
          <Badge tone="sky">👀 Showing {filtered.length} of {data.length}</Badge>
        </div>
      </Panel>

      <div className="space-y-2.5">
        <SectionTitle emoji="🏪" title="Supplier List"
          sub={`${filtered.length} supplier${filtered.length === 1 ? '' : 's'} ready to help`}
          right={<AddButton theme={theme} onClick={openAdd} label="Add Supplier" />} />

        <Panel>
          {loading ? (
            <LoadingState theme={theme} label="Finding suppliers…" />
          ) : filtered.length === 0 ? (
            <EmptyState theme={theme} emoji="🤝" title="No suppliers found"
              hint="Add your first supplier to get started."
              actionLabel="Add Supplier" onAction={openAdd} />
          ) : (
            <div className="p-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {filtered.map((s, i) => (
                <div key={s.id}
                  className="group relative bg-white/80 backdrop-blur-md rounded-2xl border border-white shadow-[0_6px_20px_-8px_rgba(56,189,248,0.35)] p-3.5 hover:-translate-y-0.5 hover:shadow-lg transition-all duration-200">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${AVATAR_GRADS[i % AVATAR_GRADS.length]} text-white flex items-center justify-center text-xs font-bold shadow-md shrink-0`}>
                        {s.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-800 text-sm truncate">{s.name}</p>
                        {s.company ? (
                          <p className="text-[11px] text-slate-400 truncate">{s.company}</p>
                        ) : (
                          <Badge tone="slate">🏢 No company</Badge>
                        )}
                      </div>
                    </div>
                    <RowActions onEdit={() => openEdit(s)} onDelete={() => confirmDelete(s.id, s.name)} />
                  </div>

                  <div className="mt-2.5 space-y-1.5">
                    {s.phone && (
                      <p className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
                        <span>📞</span><span className="font-mono">{s.phone}</span>
                      </p>
                    )}
                    {s.email && (
                      <p className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
                        <span>✉️</span><span className="truncate">{s.email}</span>
                      </p>
                    )}
                    {s.address && (
                      <p className="flex items-start gap-1.5 text-[11px] text-slate-500 font-medium">
                        <span>📍</span><span className="truncate">{s.address}</span>
                      </p>
                    )}
                    {s.pan_no && (
                      <p className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
                        <span>🧾</span><span className="font-mono">PAN {s.pan_no}</span>
                      </p>
                    )}
                    {!s.phone && !s.email && !s.address && !s.pan_no && (
                      <p className="text-[11px] text-slate-300 font-medium">No contact details yet</p>
                    )}
                  </div>

                  <div className="mt-2.5">
                    <StatusPill active={s.is_active} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {show && (
        <Modal wide theme={theme} emoji="🤝" title={editing ? 'Edit Supplier' : 'Add Supplier'}
          subtitle="Vendor details for smooth procurement"
          onClose={() => setShow(false)}
          footer={
            <ModalFooter theme={theme} onCancel={() => setShow(false)} onSubmit={save}
              submitLabel={`✅ ${editing ? 'Update Supplier' : 'Create Supplier'}`} />
          }>
          <div className="space-y-3.5">
            <div className={SOFT_CARD}>
              <GroupLabel emoji="🏪">Business Details</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="Name" required>
                  <input className={inp} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Himalayan Traders" />
                </Field>
                <Field label="Company">
                  <input className={inp} value={form.company} onChange={e => setForm({ ...form, company: e.target.value })} placeholder="Registered company name" />
                </Field>
              </div>
              <div className="mt-3">
                <Field label="Address">
                  <input className={inp} value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} placeholder="Street, city" />
                </Field>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/80 to-teal-50/50 border border-emerald-100">
              <GroupLabel emoji="📞">Contact &amp; Tax</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="Phone" required>
                  <input className={inp} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
                </Field>
                <Field label="Email">
                  <input className={inp} type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
                </Field>
              </div>
              <div className="mt-3 w-full sm:w-1/2">
                <Field label="PAN No.">
                  <input className={inp} value={form.pan_no} onChange={e => setForm({ ...form, pan_no: e.target.value })} />
                </Field>
              </div>
            </div>

            <div className={SOFT_CARD}>
              <Field label="Notes">
                <textarea className={`${inp} resize-none`} rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="Anything the team should know…" />
              </Field>
            </div>

            <ToggleRow checked={form.is_active} onChange={v => setForm({ ...form, is_active: v })}
              title="💚 Active supplier" sub="Available for new purchases" />
          </div>
        </Modal>
      )}
      <DeleteConfirmModal open={showDeleteConfirm} name={deleteTarget?.name || ''} label="Supplier" onConfirm={() => remove(deleteTarget!.id)} onCancel={() => setShowDeleteConfirm(false)} />
    </div>
  );
}
