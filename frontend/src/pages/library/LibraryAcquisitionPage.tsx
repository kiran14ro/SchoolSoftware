import { apiError } from '../../utils/apiError';
import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { libraryApi } from '../../api';
import type { LibraryAcquisition, LibrarySupplier, PaginatedResponse } from '../../types';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  SearchInput, Chips, Th, Tr, LoadingState, EmptyState, Badge,
  AddButton, RowActions, Field, GroupLabel, Modal, ModalFooter, Money,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);
const SOFT_CARD = 'p-4 rounded-2xl bg-gradient-to-br from-sky-50/80 to-indigo-50/50 border border-sky-100';

const STATUS_OPTIONS = [
  { label: 'All Statuses', value: '' },
  { label: 'Requested', value: 'requested' },
  { label: 'Approved', value: 'approved' },
  { label: 'Ordered', value: 'ordered' },
  { label: 'Received', value: 'received' },
  { label: 'Cancelled', value: 'cancelled' },
];

const STATUS_TONES: Record<string, 'amber' | 'sky' | 'violet' | 'emerald' | 'slate'> = {
  requested: 'amber',
  approved: 'sky',
  ordered: 'violet',
  received: 'emerald',
  cancelled: 'slate',
};

const STATUS_STYLES: Record<string, string> = {
  requested: 'bg-amber-50 text-amber-700 border border-amber-100',
  approved: 'bg-sky-50 text-[#0284C7] border border-sky-100',
  ordered: 'bg-purple-50 text-purple-700 border border-purple-100',
  received: 'bg-emerald-50 text-emerald-700 border border-emerald-100',
  cancelled: 'bg-gray-100 text-gray-600 border border-gray-200',
};

const fmt = (n: number) => 'Rs. ' + Number(n || 0).toLocaleString('en-IN');

export default function LibraryAcquisitionPage() {
  const [acquisitions, setAcquisitions] = useState<LibraryAcquisition[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 10;

  const [suppliers, setSuppliers] = useState<LibrarySupplier[]>([]);

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<LibraryAcquisition | null>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);

  const [showReceive, setShowReceive] = useState<LibraryAcquisition | null>(null);
  const [receiveQty, setReceiveQty] = useState('');
  const [receiving, setReceiving] = useState(false);

  const fetchData = useCallback(() => {
    setLoading(true);
    const params: Record<string, any> = { page, page_size: pageSize };
    if (search) params.search = search;
    if (statusFilter) params.status = statusFilter;
    libraryApi.acquisitions.list(params)
      .then(res => { setAcquisitions(res.data.results || []); setTotalCount(res.data.count || 0); })
      .catch(() => toast.error('Failed to load acquisitions'))
      .finally(() => setLoading(false));
  }, [page, search, statusFilter]);

  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => {
    libraryApi.suppliers.list({ page_size: 200, is_active: true })
      .then(r => setSuppliers(r.data.results || []))
      .catch(() => {});
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({ title: '', author: '', isbn: '', publisher: '', supplier: '', quantity: 1, unit_price: 0, discount: 0, tax: 0, remarks: '' });
    setShowForm(true);
  };

  const openEdit = (a: LibraryAcquisition) => {
    setEditing(a);
    setForm({
      title: a.title, author: a.author || '', isbn: a.isbn || '', publisher: a.publisher || '',
      supplier: a.supplier || '', quantity: a.quantity, unit_price: a.unit_price,
      discount: a.discount || 0, tax: a.tax || 0, remarks: a.remarks || '',
    });
    setShowForm(true);
  };

  const handleSubmit = async () => {
    if (!form.title?.trim()) { toast.error('Title is required'); return; }
    setSaving(true);
    try {
      const payload = {
        ...form,
        supplier: form.supplier || null,
        quantity: Number(form.quantity) || 1,
        unit_price: Number(form.unit_price) || 0,
        discount: Number(form.discount) || 0,
        tax: Number(form.tax) || 0,
        total_cost: (Number(form.quantity) || 1) * (Number(form.unit_price) || 0),
        net_cost: ((Number(form.quantity) || 1) * (Number(form.unit_price) || 0)) - (Number(form.discount) || 0) + (Number(form.tax) || 0),
      };
      if (editing) await libraryApi.acquisitions.update(editing.id, payload);
      else await libraryApi.acquisitions.create(payload);
      toast.success(editing ? 'Acquisition updated' : 'Acquisition request submitted');
      setShowForm(false);
      fetchData();
    } catch (err: any) {
      toast.error(apiError(err, 'Failed to save'));
    } finally { setSaving(false); }
  };

  const approveAcquisition = async (id: number) => {
    try {
      await libraryApi.approveAcquisition(id);
      toast.success('Acquisition approved');
      fetchData();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to approve'); }
  };

  const handleReceive = async () => {
    if (!showReceive || !receiveQty) return;
    const qty = parseInt(receiveQty);
    if (isNaN(qty) || qty <= 0) { toast.error('Enter valid quantity'); return; }
    setReceiving(true);
    try {
      await libraryApi.receiveAcquisition(showReceive.id, { received_quantity: qty });
      toast.success('Books received and copies created');
      setShowReceive(null);
      setReceiveQty('');
      fetchData();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to receive'); }
    finally { setReceiving(false); }
  };

  const totalRequested = acquisitions.filter(a => a.status === 'requested').length;
  const totalApproved = acquisitions.filter(a => a.status === 'approved').length;
  const totalOrdered = acquisitions.filter(a => a.status === 'ordered').length;
  const totalReceived = acquisitions.filter(a => a.status === 'received').length;

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="🛒" title="Acquisitions"
        subtitle="Request, approve and track every new book arrival 💙"
        decor={['🛒', '✨', '💫']}
        badge={{ emoji: '📦', value: loading ? '—' : totalCount, label: 'Requests' }} />

      {/* ==================== STATS ==================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="📋" label="Requested" value={loading ? '—' : totalRequested} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="✅" label="Approved" value={loading ? '—' : totalApproved} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="🛍️" label="Ordered" value={loading ? '—' : totalOrdered} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="📦" label="Received" value={loading ? '—' : totalReceived} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="🏪" label="Suppliers" value={suppliers.length} tint="bg-indigo-400" />
      </div>

      {/* ==================== FILTERS ==================== */}
      <Panel className="p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[220px] pb-0.5">
            <SearchInput value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Search by title, author…" />
          </div>
          <Chips theme={theme} value={statusFilter} onChange={k => { setStatusFilter(k); setPage(1); }}
            items={STATUS_OPTIONS.map(o => ({ key: o.value, label: o.value ? `🎀 ${o.label}` : '🌈 All' }))} />
          <button onClick={() => { setSearch(''); setStatusFilter(''); setPage(1); }}
            className="px-3.5 py-2 rounded-full bg-white text-slate-500 text-xs font-bold border border-slate-100 hover:bg-slate-50 hover:text-slate-700 transition-all">
            🧹 Clear
          </button>
        </div>
      </Panel>

      {/* ==================== ACQUISITION LIST ==================== */}
      <div className="space-y-2.5">
        <SectionTitle emoji="📦" title="Acquisition Requests"
          sub={`Showing ${acquisitions.length} of ${totalCount} requests`}
          right={<AddButton theme={theme} onClick={openCreate} label="New Acquisition" />} />

        <Panel>
          {loading ? (
            <LoadingState theme={theme} label="Loading acquisitions…" />
          ) : acquisitions.length === 0 ? (
            search.trim() || statusFilter ? (
              <EmptyState theme={theme} emoji="🔍" title="No acquisitions found"
                hint="No requests match the current filters — try another search or status."
                actionLabel="🧹 Clear Filters"
                onAction={() => { setSearch(''); setStatusFilter(''); setPage(1); }} />
            ) : (
              <EmptyState theme={theme} emoji="🛒" title="No acquisitions yet"
                hint="Start your first acquisition request to bring new books home."
                actionLabel="New Acquisition" onAction={openCreate} />
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Acquisitions</caption>
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th>ID</Th>
                    <Th>Title</Th>
                    <Th className="hidden lg:table-cell">Author</Th>
                    <Th className="hidden xl:table-cell">Supplier</Th>
                    <Th align="right">Qty</Th>
                    <Th align="right">Cost</Th>
                    <Th>Status</Th>
                    <Th align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {acquisitions.map(a => (
                    <Tr key={a.id} theme={theme}>
                      <td className="px-3 py-2.5">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-500 text-white flex items-center justify-center text-[10px] font-extrabold shadow-md">
                          #{String(a.id).slice(-2).padStart(2, '0')}
                        </span>
                        <p className="font-mono text-[10px] text-slate-400 font-semibold mt-1">{a.acquisition_id}</p>
                      </td>
                      <td className="px-3 py-2.5 font-bold text-slate-700 max-w-[200px] truncate">{a.title}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell">{a.author || '—'}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">{a.supplier_name || '—'}</td>
                      <td className="px-3 py-2.5 text-right"><Badge tone="slate">×{a.quantity}</Badge></td>
                      <td className="px-3 py-2.5 text-right"><Money value={a.net_cost} tone="emerald" strong /></td>
                      <td className="px-3 py-2.5">
                        <Badge tone={STATUS_TONES[a.status] || 'slate'}>{a.status}</Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <RowActions
                          extra={
                            <>
                              {a.status === 'requested' && (
                                <button onClick={() => approveAcquisition(a.id)}
                                  className="px-3 py-1.5 text-xs font-bold text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors">
                                  Approve
                                </button>
                              )}
                              {(a.status === 'approved' || a.status === 'ordered') && (
                                <button onClick={() => { setShowReceive(a); setReceiveQty(String(a.quantity - a.received_quantity)); }}
                                  className="px-3 py-1.5 text-xs font-bold text-violet-600 hover:bg-violet-50 rounded-xl transition-colors">
                                  Receive
                                </button>
                              )}
                            </>
                          }
                          onEdit={() => openEdit(a)} />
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
                <span className="font-bold text-slate-700">{totalCount}</span> requests
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage(p => p - 1)}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                >
                  ← Prev
                </button>
                <button
                  disabled={page >= Math.ceil(totalCount / pageSize)}
                  onClick={() => setPage(p => p + 1)}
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
        <Modal wide theme={theme} emoji={editing ? '✏️' : '🛒'}
          title={editing ? 'Edit Acquisition' : 'New Acquisition Request'}
          subtitle="Tell us which books to bring home next"
          onClose={() => setShowForm(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowForm(false)} onSubmit={handleSubmit} saving={saving}
            submitLabel={editing ? '✅ Update' : '✅ Submit Request'} />}>
          <div className="space-y-3.5">
            <div className={SOFT_CARD}>
              <GroupLabel emoji="📖">Book Details</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="Title" required>
                  <input type="text" value={form.title || ''} onChange={e => setForm({ ...form, title: e.target.value })} className={inp} />
                </Field>
                <Field label="Author">
                  <input type="text" value={form.author || ''} onChange={e => setForm({ ...form, author: e.target.value })} className={inp} />
                </Field>
                <Field label="ISBN">
                  <input type="text" value={form.isbn || ''} onChange={e => setForm({ ...form, isbn: e.target.value })} className={inp} />
                </Field>
                <Field label="Publisher">
                  <input type="text" value={form.publisher || ''} onChange={e => setForm({ ...form, publisher: e.target.value })} className={inp} />
                </Field>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/80 to-teal-50/50 border border-emerald-100">
              <GroupLabel emoji="🧾">Order Details</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="Supplier">
                  <select value={form.supplier || ''} onChange={e => setForm({ ...form, supplier: e.target.value ? Number(e.target.value) : '' })} className={inp}>
                    <option value="">Select supplier</option>
                    {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </Field>
                <Field label="Quantity">
                  <input type="number" min={1} value={form.quantity || 1} onChange={e => setForm({ ...form, quantity: e.target.value })} className={inp} />
                </Field>
                <Field label="Unit Price">
                  <input type="number" min={0} step={0.01} value={form.unit_price || 0} onChange={e => setForm({ ...form, unit_price: e.target.value })} className={inp} />
                </Field>
                <Field label="Discount">
                  <input type="number" min={0} step={0.01} value={form.discount || 0} onChange={e => setForm({ ...form, discount: e.target.value })} className={inp} />
                </Field>
                <Field label="Tax">
                  <input type="number" min={0} step={0.01} value={form.tax || 0} onChange={e => setForm({ ...form, tax: e.target.value })} className={inp} />
                </Field>
                <Field label="Remarks">
                  <input type="text" value={form.remarks || ''} onChange={e => setForm({ ...form, remarks: e.target.value })} className={inp} placeholder="Optional" />
                </Field>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* ==================== RECEIVE MODAL ==================== */}
      {showReceive && (
        <Modal theme={theme} emoji="📦" title="Receive Books"
          subtitle="Copies are created automatically with accession numbers"
          onClose={() => setShowReceive(null)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowReceive(null)} onSubmit={handleReceive} saving={receiving}
            submitLabel="✅ Confirm Receipt" />}>
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-sky-50 to-indigo-50 border border-sky-100 space-y-2">
              <div className="flex justify-between text-sm gap-3">
                <span className="text-slate-500 shrink-0">Title</span>
                <span className="font-bold text-slate-800 text-right truncate">{showReceive.title}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Ordered</span>
                <span className="font-bold text-slate-800">{showReceive.quantity}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Already Received</span>
                <span className="font-bold text-slate-800">{showReceive.received_quantity}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Remaining</span>
                <span className="font-extrabold text-sky-700">{showReceive.quantity - showReceive.received_quantity}</span>
              </div>
            </div>
            <Field label="Received Quantity" required hint="Book copies will be auto-created with accession numbers">
              <input type="number" min={1} max={showReceive.quantity - showReceive.received_quantity}
                value={receiveQty} onChange={e => setReceiveQty(e.target.value)} className={inp} />
            </Field>
          </div>
        </Modal>
      )}

      {/* ==================== MOBILE FAB ==================== */}
      <button onClick={openCreate} aria-label="New Acquisition"
        className={`md:hidden fixed bottom-6 right-6 w-14 h-14 rounded-full bg-gradient-to-br ${theme.btn} text-white shadow-xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all z-40`}>
        <span className="text-2xl leading-none">＋</span>
      </button>
    </div>
  );
}
