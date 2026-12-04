import { apiError } from '../../utils/apiError';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { libraryApi } from '../../api';
import type { LibrarySupplier, PaginatedResponse } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  SearchInput, Th, Tr, LoadingState, EmptyState, Badge,
  AddButton, RowActions, Field, Modal, ModalFooter,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const EMPTY_FORM = { name: '', contact_person: '', phone: '', email: '', address: '', pan_vat: '', notes: '' };

const AVATAR_GRADS = [
  'from-sky-600 to-teal-500', 'from-violet-500 to-indigo-500', 'from-emerald-500 to-teal-500',
  'from-amber-400 to-orange-500', 'from-rose-400 to-sky-500', 'from-cyan-500 to-sky-500',
];

export default function LibrarySuppliersPage() {
  const [data, setData] = useState<PaginatedResponse<LibrarySupplier> | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<LibrarySupplier | null>(null);
  const [form, setForm] = useState<any>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [purchaseCounts, setPurchaseCounts] = useState<Record<number, number>>({});

  const suppliers = data?.results || [];
  const totalCount = data?.count || 0;

  const fetchData = (params: Record<string, any> = {}) => {
    setLoading(true);
    const p: Record<string, any> = { page: params.page || 1, page_size: pageSize };
    if (params.search) p.search = params.search;
    libraryApi.suppliers.list(p)
      .then(res => {
        setData(res.data);
        const results = res.data.results || [];
        results.forEach((s: LibrarySupplier) => {
          libraryApi.acquisitions.list({ supplier: s.id, page_size: 1 })
            .then(r => setPurchaseCounts(prev => ({ ...prev, [s.id]: r.data.count || 0 })))
            .catch(() => {});
        });
      })
      .catch(() => toast.error('Failed to load suppliers'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setPage(1);
    const timeout = setTimeout(() => {
      fetchData({ search, page: 1 });
    }, 300);
    return () => clearTimeout(timeout);
  }, [search]);

  const openCreate = () => { setEditing(null); setForm({ ...EMPTY_FORM }); setShowForm(true); };

  const openEdit = (s: LibrarySupplier) => {
    setEditing(s);
    setForm({ name: s.name, contact_person: s.contact_person || '', phone: s.phone || '', email: s.email || '', address: s.address || '', pan_vat: s.pan_vat || '', notes: s.notes || '' });
    setShowForm(true);
  };

  const handleSubmit = async () => {
    if (!form.name?.trim()) { toast.error('Supplier name is required'); return; }
    setSaving(true);
    try {
      if (editing) await libraryApi.suppliers.update(editing.id, form);
      else await libraryApi.suppliers.create(form);
      toast.success(editing ? 'Supplier updated' : 'Supplier added');
      setShowForm(false);
      fetchData({ search, page });
    } catch (err: any) {
      toast.error(apiError(err, 'Failed to save'));
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await libraryApi.suppliers.delete(deleteTarget.id);
      toast.success('Supplier deleted');
      fetchData({ search, page });
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to delete'); }
    setShowDelete(false);
  };

  const filtered = suppliers;
  const withPhone = suppliers.filter(s => s.phone).length;
  const withPan = suppliers.filter(s => s.pan_vat).length;
  const totalPurchases = Object.values(purchaseCounts).reduce((a, b) => a + b, 0);

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="🚚" title="Suppliers"
        subtitle="Friends who keep the shelves full of new stories 💙"
        decor={['🚚', '✨', '💫']}
        badge={{ emoji: '🏪', value: loading ? '—' : totalCount, label: 'Suppliers' }} />

      {/* ==================== STATS ==================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="🚚" label="Total Suppliers" value={loading ? '—' : totalCount} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="🧾" label="Purchases" value={loading ? '—' : totalPurchases} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="📞" label="With Phone" value={loading ? '—' : withPhone} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="🧿" label="PAN / VAT on file" value={loading ? '—' : withPan} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="👀" label="On this page" value={loading ? '—' : filtered.length} tint="bg-amber-400" />
      </div>

      {/* ==================== FILTERS ==================== */}
      <Panel className="p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[220px] pb-0.5">
            <SearchInput value={search} onChange={setSearch} placeholder="Search suppliers…" />
          </div>
          <button onClick={() => setSearch('')}
            className="px-3.5 py-2 rounded-full bg-white text-slate-500 text-xs font-bold border border-slate-100 hover:bg-slate-50 hover:text-slate-700 transition-all">
            🧹 Clear
          </button>
        </div>
      </Panel>

      {/* ==================== SUPPLIER LIST ==================== */}
      <div className="space-y-2.5">
        <SectionTitle emoji="🏪" title="Supplier Directory"
          sub={`Showing ${filtered.length} of ${totalCount} suppliers`}
          right={<AddButton theme={theme} onClick={openCreate} label="Add Supplier" />} />

        <Panel>
          {loading ? (
            <LoadingState theme={theme} label="Finding suppliers…" />
          ) : filtered.length === 0 ? (
            search.trim() ? (
              <EmptyState theme={theme} emoji="🔍" title="No suppliers found"
                hint="Try a different search — try a vendor name or contact."
                actionLabel="🧹 Clear Search" onAction={() => setSearch('')} />
            ) : (
              <EmptyState theme={theme} emoji="🚚" title="No suppliers yet"
                hint="Add your first supplier to start tracking purchases."
                actionLabel="Add Supplier" onAction={openCreate} />
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Suppliers</caption>
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th className="w-12">S.N.</Th>
                    <Th>Name</Th>
                    <Th>Contact Person</Th>
                    <Th className="hidden lg:table-cell">Phone</Th>
                    <Th className="hidden xl:table-cell">Email</Th>
                    <Th>Purchases</Th>
                    <Th align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((s, idx) => (
                    <Tr key={s.id} theme={theme}>
                      <td className="px-3 py-2.5 text-xs text-slate-400">{idx + 1}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-2xl bg-gradient-to-br ${AVATAR_GRADS[idx % AVATAR_GRADS.length]} flex items-center justify-center text-white text-xs font-bold shadow-md ring-2 ring-white flex-shrink-0`}>
                            {s.name?.charAt(0)?.toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-700 truncate">{s.name}</p>
                            {s.pan_vat && <p className="text-[11px] text-slate-400 font-mono truncate">PAN: {s.pan_vat}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-500">{s.contact_person || '—'}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 font-mono hidden lg:table-cell">{s.phone || '—'}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 truncate max-w-[180px] hidden xl:table-cell">{s.email || '—'}</td>
                      <td className="px-3 py-2.5">
                        <Badge tone="sky">🧾 {purchaseCounts[s.id] ?? 0}</Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <RowActions onEdit={() => openEdit(s)}
                          onDelete={() => { setDeleteTarget({ id: s.id, name: s.name }); setShowDelete(true); }} />
                      </td>
                    </Tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        {/* ==================== PAGINATION ==================== */}
        {totalCount > pageSize && (
          <Panel className="px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                📖 Showing <span className="font-bold text-slate-700">{(page - 1) * pageSize + 1}</span>
                {' - '}
                <span className="font-bold text-slate-700">{Math.min(page * pageSize, totalCount)}</span>
                {' of '}
                <span className="font-bold text-slate-700">{totalCount}</span> suppliers
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={page <= 1}
                  onClick={() => { setPage(p => p - 1); fetchData({ search, page: page - 1 }); }}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                >
                  ← Prev
                </button>
                {Array.from({ length: Math.min(5, Math.ceil(totalCount / pageSize)) }, (_, i) => {
                  const totalPages = Math.ceil(totalCount / pageSize);
                  let startPage = Math.max(1, page - 2);
                  const pageNum = startPage + i;
                  if (pageNum > totalPages) return null;
                  return (
                    <button
                      key={pageNum}
                      onClick={() => { setPage(pageNum); fetchData({ search, page: pageNum }); }}
                      className={`w-8 h-8 rounded-xl text-xs font-bold transition-all ${
                        pageNum === page
                          ? `bg-gradient-to-r ${theme.btn} text-white shadow-md ${theme.btnShadow}`
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-sky-50 hover:text-sky-600'
                      }`}
                    >
                      {pageNum}
                    </button>
                  );
                })}
                <button
                  disabled={page >= Math.ceil(totalCount / pageSize)}
                  onClick={() => { setPage(p => p + 1); fetchData({ search, page: page + 1 }); }}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                >
                  Next →
                </button>
              </div>
            </div>
          </Panel>
        )}
      </div>

      {/* ==================== CREATE / EDIT MODAL ==================== */}
      {showForm && (
        <Modal theme={theme} emoji={editing ? '✏️' : '🚚'}
          title={editing ? 'Edit Supplier' : 'Add New Supplier'}
          subtitle="Contact details for your book vendors"
          onClose={() => setShowForm(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowForm(false)} onSubmit={handleSubmit} saving={saving}
            submitLabel={editing ? '✅ Update' : '✅ Create'} />}>
          <div className="space-y-4">
            {[
              { label: 'Supplier Name', key: 'name', placeholder: 'Enter supplier name', required: true },
              { label: 'Contact Person', key: 'contact_person', placeholder: 'Contact person name' },
              { label: 'Phone', key: 'phone', placeholder: 'Phone number' },
              { label: 'Email', key: 'email', placeholder: 'Email address', type: 'email' },
              { label: 'Address', key: 'address', placeholder: 'Full address' },
              { label: 'PAN/VAT', key: 'pan_vat', placeholder: 'PAN or VAT number' },
            ].map(f => (
              <Field key={f.key} label={f.label} required={f.required}>
                <input type={f.type || 'text'} value={form[f.key] || ''} onChange={e => setForm({ ...form, [f.key]: e.target.value })}
                  placeholder={f.placeholder} className={inp} />
              </Field>
            ))}
            <Field label="Notes">
              <textarea value={form.notes || ''} onChange={e => setForm({ ...form, notes: e.target.value })} rows={2}
                className={`${inp} resize-none`} placeholder="Any additional notes" />
            </Field>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={showDelete} name={deleteTarget?.name || ''} label="supplier" onConfirm={handleDelete} onCancel={() => setShowDelete(false)} />

      {/* ==================== MOBILE FAB ==================== */}
      <button onClick={openCreate} aria-label="Add Supplier"
        className={`md:hidden fixed bottom-6 right-6 w-14 h-14 rounded-full bg-gradient-to-br ${theme.btn} text-white shadow-xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all z-40`}>
        <span className="text-2xl leading-none">＋</span>
      </button>
    </div>
  );
}
