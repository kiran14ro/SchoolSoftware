import { apiError } from '../../utils/apiError';
import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { libraryApi } from '../../api';
import type { LibraryDonation, PaginatedResponse } from '../../types';
import DeleteConfirmModal from '../../components/DeleteConfirmModal';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  SearchInput, Th, Tr, LoadingState, EmptyState, Money,
  AddButton, RowActions, Field, GroupLabel, Modal, ModalFooter,
} from '../../components/CuteUI';
import { getLocalDateString } from '../../utils/nepaliDate';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const EMPTY_FORM = { donor_name: '', donor_contact: '', book_count: 1, estimated_value: 0, reference_number: '', remarks: '' };

const fmt = (n: number) => 'Rs. ' + Number(n || 0).toLocaleString('en-IN');

const AVATAR_GRADS = [
  'from-amber-400 to-orange-500', 'from-rose-400 to-sky-500', 'from-emerald-400 to-teal-500',
  'from-violet-500 to-indigo-500', 'from-sky-500 to-indigo-500',
];

export default function LibraryDonationsPage() {
  const [donations, setDonations] = useState<LibraryDonation[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 10;

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<LibraryDonation | null>(null);
  const [form, setForm] = useState<any>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

  const fetchData = useCallback(() => {
    setLoading(true);
    const params: Record<string, any> = { page, page_size: pageSize };
    if (search) params.search = search;
    libraryApi.donations.list(params)
      .then(res => { setDonations(res.data.results || []); setTotalCount(res.data.count || 0); })
      .catch(() => toast.error('Failed to load donations'))
      .finally(() => setLoading(false));
  }, [page, search]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, donation_date: getLocalDateString() });
    setShowForm(true);
  };

  const openEdit = (d: LibraryDonation) => {
    setEditing(d);
    setForm({
      donor_name: d.donor_name, donor_contact: d.donor_contact || '',
      book_count: d.book_count, estimated_value: d.estimated_value || 0,
      reference_number: d.reference_number || '', remarks: d.remarks || '',
      donation_date: d.donation_date?.slice(0, 10) || '',
    });
    setShowForm(true);
  };

  const handleSubmit = async () => {
    if (!form.donor_name?.trim()) { toast.error('Donor name is required'); return; }
    setSaving(true);
    try {
      const payload = {
        ...form,
        book_count: Number(form.book_count) || 1,
        estimated_value: Number(form.estimated_value) || 0,
      };
      if (editing) await libraryApi.donations.update(editing.id, payload);
      else await libraryApi.donations.create(payload);
      toast.success(editing ? 'Donation updated' : 'Donation recorded');
      setShowForm(false);
      fetchData();
    } catch (err: any) {
      toast.error(apiError(err, 'Failed to save'));
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await libraryApi.donations.delete(deleteTarget.id);
      toast.success('Donation record deleted');
      fetchData();
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to delete'); }
    setShowDelete(false);
  };

  const totalBooks = donations.reduce((s, d) => s + (d.book_count || 0), 0);
  const totalValue = donations.reduce((s, d) => s + (d.estimated_value || 0), 0);

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="🎁" title="Donations"
        subtitle="Kind hearts that keep the shelves growing 💙"
        decor={['🎁', '✨', '💫']}
        badge={{ emoji: '🎀', value: loading ? '—' : totalCount, label: 'Donations' }} />

      {/* ==================== STATS ==================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="🎁" label="Total Donations" value={loading ? '—' : totalCount} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="📚" label="Books Donated" value={loading ? '—' : totalBooks} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="💰" label="Total Value" value={fmt(totalValue)} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="👀" label="On this page" value={loading ? '—' : donations.length} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="📅" label="Latest" value={donations[0]?.donation_date?.slice(0, 10) || '—'} tint="bg-violet-400" />
      </div>

      {/* ==================== FILTERS ==================== */}
      <Panel className="p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[220px] pb-0.5">
            <SearchInput value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Search by donor name, reference…" />
          </div>
          <button onClick={() => { setSearch(''); setPage(1); }}
            className="px-3.5 py-2 rounded-full bg-white text-slate-500 text-xs font-bold border border-slate-100 hover:bg-slate-50 hover:text-slate-700 transition-all">
            🧹 Clear
          </button>
        </div>
      </Panel>

      {/* ==================== DONATION LIST ==================== */}
      <div className="space-y-2.5">
        <SectionTitle emoji="🎀" title="Donation Records"
          sub={`Showing ${donations.length} of ${totalCount} donations`}
          right={<AddButton theme={theme} onClick={openCreate} label="Record Donation" />} />

        <Panel>
          {loading ? (
            <LoadingState theme={theme} label="Loading donations…" />
          ) : donations.length === 0 ? (
            search.trim() ? (
              <EmptyState theme={theme} emoji="🔍" title="No donations found"
                hint="Try a different donor name or reference number."
                actionLabel="🧹 Clear Search" onAction={() => { setSearch(''); setPage(1); }} />
            ) : (
              <EmptyState theme={theme} emoji="🎁" title="No donations yet"
                hint="Record your first donation and give it a warm welcome."
                actionLabel="Record Donation" onAction={openCreate} />
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Donations</caption>
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th className="w-12">S.N.</Th>
                    <Th>Donation ID</Th>
                    <Th>Donor</Th>
                    <Th className="hidden lg:table-cell">Contact</Th>
                    <Th className="hidden xl:table-cell">Date</Th>
                    <Th align="right">Books</Th>
                    <Th align="right">Value</Th>
                    <Th className="hidden xl:table-cell">Reference</Th>
                    <Th align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {donations.map((d, idx) => (
                    <Tr key={d.id} theme={theme}>
                      <td className="px-3 py-2.5 text-xs text-slate-400">{(page - 1) * pageSize + idx + 1}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-sky-600 font-bold">{d.donation_id}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-2xl bg-gradient-to-br ${AVATAR_GRADS[idx % AVATAR_GRADS.length]} flex items-center justify-center text-white text-xs font-bold shadow-md ring-2 ring-white flex-shrink-0`}>
                            {d.donor_name?.charAt(0)?.toUpperCase()}
                          </div>
                          <span className="font-bold text-slate-700 truncate">{d.donor_name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell">{d.donor_contact || '—'}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">{d.donation_date?.slice(0, 10)}</td>
                      <td className="px-3 py-2.5 text-right"><span className="text-xs font-bold text-slate-700">{d.book_count}</span></td>
                      <td className="px-3 py-2.5 text-right"><Money value={d.estimated_value} tone="amber" strong /></td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">{d.reference_number || '—'}</td>
                      <td className="px-3 py-2.5">
                        <RowActions onEdit={() => openEdit(d)}
                          onDelete={() => { setDeleteTarget({ id: d.id, name: d.donor_name }); setShowDelete(true); }} />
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
                <span className="font-bold text-slate-700">{totalCount}</span> donations
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage(p => p - 1)}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                >
                  ← Prev
                </button>
                {Array.from({ length: Math.min(5, Math.ceil(totalCount / pageSize)) }, (_, i) => {
                  const totalPages = Math.ceil(totalCount / pageSize);
                  let startPage = Math.max(1, page - 2);
                  if (startPage + 4 > totalPages) startPage = Math.max(1, totalPages - 4);
                  const pageNum = startPage + i;
                  if (pageNum > totalPages) return null;
                  return (
                    <button key={pageNum} onClick={() => setPage(pageNum)}
                      className={`w-8 h-8 rounded-xl text-xs font-bold transition-all ${
                        pageNum === page
                          ? `bg-gradient-to-r ${theme.btn} text-white shadow-md ${theme.btnShadow}`
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-sky-50 hover:text-sky-600'
                      }`}>
                      {pageNum}
                    </button>
                  );
                })}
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
        <Modal wide theme={theme} emoji={editing ? '✏️' : '🎁'}
          title={editing ? 'Edit Donation' : 'Record Donation'}
          subtitle="Who gave, what and how much"
          onClose={() => setShowForm(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowForm(false)} onSubmit={handleSubmit} saving={saving}
            submitLabel={editing ? '✅ Update' : '✅ Record Donation'} />}>
          <div className="space-y-3.5">
            <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-50/80 to-orange-50/50 border border-amber-100">
              <GroupLabel emoji="🙋">Donor Information</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="Donor Name" required>
                  <input type="text" value={form.donor_name || ''} onChange={e => setForm({ ...form, donor_name: e.target.value })}
                    className={inp} placeholder="Full name of donor" />
                </Field>
                <Field label="Contact">
                  <input type="text" value={form.donor_contact || ''} onChange={e => setForm({ ...form, donor_contact: e.target.value })}
                    className={inp} placeholder="Phone or email" />
                </Field>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/80 to-teal-50/50 border border-emerald-100">
              <GroupLabel emoji="📦">Donation Details</GroupLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                <Field label="Number of Books" required>
                  <input type="number" min={1} value={form.book_count || 1} onChange={e => setForm({ ...form, book_count: e.target.value })} className={inp} />
                </Field>
                <Field label="Estimated Value">
                  <input type="number" min={0} step={0.01} value={form.estimated_value || 0} onChange={e => setForm({ ...form, estimated_value: e.target.value })}
                    className={inp} placeholder="0.00" />
                </Field>
                <Field label="Reference Number">
                  <input type="text" value={form.reference_number || ''} onChange={e => setForm({ ...form, reference_number: e.target.value })}
                    className={inp} placeholder="Receipt or reference" />
                </Field>
              </div>
              <div className="mt-3">
                <Field label="Remarks">
                  <textarea value={form.remarks || ''} onChange={e => setForm({ ...form, remarks: e.target.value })} rows={2}
                    className={`${inp} resize-none`} placeholder="Optional remarks about the donation" />
                </Field>
              </div>
              <p className="text-[10px] text-slate-400 italic mt-3">Note: Donations auto-create accession numbers for books. You can add book details after recording the donation.</p>
            </div>
          </div>
        </Modal>
      )}

      <DeleteConfirmModal open={showDelete} name={deleteTarget?.name || ''} label="donation" onConfirm={handleDelete} onCancel={() => setShowDelete(false)} />

      {/* ==================== MOBILE FAB ==================== */}
      <button onClick={openCreate} aria-label="Record Donation"
        className={`md:hidden fixed bottom-6 right-6 w-14 h-14 rounded-full bg-gradient-to-br ${theme.btn} text-white shadow-xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all z-40`}>
        <span className="text-2xl leading-none">＋</span>
      </button>
    </div>
  );
}
