import { apiError } from '../../utils/apiError';
import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { libraryApi } from '../../api';
import type { LibraryReservation, Book, LibraryMember, PaginatedResponse } from '../../types';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  SearchInput, Chips, Th, Tr, LoadingState, EmptyState, Badge,
  AddButton, Field, Modal, ModalFooter,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

const STATUS_OPTIONS = [
  { label: 'All Statuses', value: '' },
  { label: 'Pending', value: 'pending' },
  { label: 'Notified', value: 'notified' },
  { label: 'Fulfilled', value: 'fulfilled' },
  { label: 'Cancelled', value: 'cancelled' },
  { label: 'Expired', value: 'expired' },
];

const STATUS_TONES: Record<string, 'amber' | 'sky' | 'emerald' | 'slate' | 'rose'> = {
  pending: 'amber',
  notified: 'sky',
  fulfilled: 'emerald',
  cancelled: 'slate',
  expired: 'rose',
};

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-700 border border-amber-100',
  notified: 'bg-sky-50 text-[#0284C7] border border-sky-100',
  fulfilled: 'bg-emerald-50 text-emerald-700 border border-emerald-100',
  cancelled: 'bg-gray-100 text-gray-600 border border-gray-200',
  expired: 'bg-rose-50 text-rose-700 border border-rose-100',
};

const AVATAR_GRADS = [
  'from-sky-600 to-teal-500', 'from-violet-500 to-indigo-500', 'from-emerald-500 to-teal-500',
  'from-amber-400 to-orange-500', 'from-rose-400 to-sky-500',
];

export default function LibraryReservationsPage() {
  const [reservations, setReservations] = useState<LibraryReservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 10;

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<any>({ book: '', member: '' });
  const [saving, setSaving] = useState(false);
  const [bookQuery, setBookQuery] = useState('');
  const [bookResults, setBookResults] = useState<Book[]>([]);
  const [memberQuery, setMemberQuery] = useState('');
  const [memberResults, setMemberResults] = useState<LibraryMember[]>([]);

  const fetchData = useCallback(() => {
    setLoading(true);
    const params: Record<string, any> = { page, page_size: pageSize };
    if (search) params.search = search;
    if (statusFilter) params.status = statusFilter;
    libraryApi.reservations.list(params)
      .then(res => { setReservations(res.data.results || []); setTotalCount(res.data.count || 0); })
      .catch(() => toast.error('Failed to load reservations'))
      .finally(() => setLoading(false));
  }, [page, search, statusFilter]);

  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => {
    if (!bookQuery) { setBookResults([]); return; }
    const t = setTimeout(() => {
      libraryApi.books.list({ search: bookQuery, page_size: 10 })
        .then(res => setBookResults(res.data.results || []))
        .catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [bookQuery]);

  useEffect(() => {
    if (!memberQuery) { setMemberResults([]); return; }
    const t = setTimeout(() => {
      libraryApi.members.list({ search: memberQuery, page_size: 10 })
        .then(res => setMemberResults(res.data.results || []))
        .catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [memberQuery]);

  const handleCreate = async () => {
    if (!form.book || !form.member) { toast.error('Please select both book and member'); return; }
    setSaving(true);
    try {
      await libraryApi.reservations.create({ book: form.book, member: form.member });
      toast.success('Reservation placed');
      setShowCreate(false);
      setForm({ book: '', member: '' });
      setBookQuery(''); setMemberQuery('');
      fetchData();
    } catch (err: any) {
      const msg = apiError(err, 'Failed to create reservation');
      toast.error(msg);
    } finally { setSaving(false); }
  };

  const cancelReservation = async (id: number) => {
    if (!confirm('Cancel this reservation?')) return;
    try {
      await libraryApi.cancelReservation(id);
      toast.success('Reservation cancelled');
      fetchData();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to cancel reservation');
    }
  };

  const activeRes = reservations.filter(r => r.status === 'pending' || r.status === 'notified').length;
  const fulfilledToday = reservations.filter(r => r.status === 'fulfilled').length;
  const expiredCount = reservations.filter(r => r.status === 'expired').length;

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="🔖" title="Reservations"
        subtitle="Hold a place in the queue for the books everyone wants 💙"
        decor={['⏳', '✨', '💫']}
        badge={{ emoji: '📋', value: loading ? '—' : totalCount, label: 'Reservations' }} />

      {/* ==================== STATS ==================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="⏳" label="Total Active" value={loading ? '—' : activeRes} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="📢" label="Notified/Pickup" value={loading ? '—' : reservations.filter(r => r.status === 'notified').length} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="⏰" label="Expired" value={loading ? '—' : expiredCount} tint="bg-rose-400" />
        <StatCard dense theme={theme} emoji="✅" label="Fulfilled" value={loading ? '—' : fulfilledToday} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="👀" label="On this page" value={loading ? '—' : reservations.length} tint="bg-indigo-400" />
      </div>

      {/* ==================== FILTERS ==================== */}
      <Panel className="p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[220px] pb-0.5">
            <SearchInput value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Search reservations…" />
          </div>
          <Chips theme={theme} value={statusFilter} onChange={k => { setStatusFilter(k); setPage(1); }}
            items={STATUS_OPTIONS.map(o => ({ key: o.value, label: o.value ? `🎀 ${o.label}` : '🌈 All' }))} />
          <button onClick={() => { setSearch(''); setStatusFilter(''); setPage(1); }}
            className="px-3.5 py-2 rounded-full bg-white text-slate-500 text-xs font-bold border border-slate-100 hover:bg-slate-50 hover:text-slate-700 transition-all">
            🧹 Clear
          </button>
        </div>
      </Panel>

      {/* ==================== RESERVATION LIST ==================== */}
      <div className="space-y-2.5">
        <SectionTitle emoji="📋" title="Reservation Queue"
          sub={`Showing ${reservations.length} of ${totalCount} reservations`}
          right={<AddButton theme={theme}
            onClick={() => { setShowCreate(true); setForm({ book: '', member: '' }); setBookQuery(''); setMemberQuery(''); }}
            label="New Reservation" />} />

        <Panel>
          {loading ? (
            <LoadingState theme={theme} label="Loading reservations…" />
          ) : reservations.length === 0 ? (
            search.trim() || statusFilter ? (
              <EmptyState theme={theme} emoji="🔍" title="No matching reservations"
                hint="No reservations match the current filters — try another search or status."
                actionLabel="🧹 Clear Filters"
                onAction={() => { setSearch(''); setStatusFilter(''); setPage(1); }} />
            ) : (
              <EmptyState theme={theme} emoji="🔖" title="No reservations found"
                hint="No reservations have been made yet — place the first one!"
                actionLabel="New Reservation"
                onAction={() => { setShowCreate(true); setForm({ book: '', member: '' }); setBookQuery(''); setMemberQuery(''); }} />
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Reservations</caption>
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th className="w-12">S.N.</Th>
                    <Th>Reservation ID</Th>
                    <Th>Member</Th>
                    <Th>Book</Th>
                    <Th align="right">Queue Pos</Th>
                    <Th className="hidden lg:table-cell">Reserved</Th>
                    <Th className="hidden lg:table-cell">Expiry</Th>
                    <Th>Status</Th>
                    <Th align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {reservations.map((r, idx) => (
                    <Tr key={r.id} theme={theme}>
                      <td className="px-3 py-2.5 text-xs text-slate-400">{(page - 1) * pageSize + idx + 1}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-sky-600 font-bold">{r.reservation_id}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-8 h-8 rounded-2xl bg-gradient-to-br ${AVATAR_GRADS[idx % AVATAR_GRADS.length]} flex items-center justify-center text-white text-[10px] font-bold shadow-md ring-2 ring-white flex-shrink-0`}>
                            {(r.member_name || '?').charAt(0).toUpperCase()}
                          </div>
                          <span className="font-bold text-slate-700 truncate">{r.member_name || '—'}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-slate-700">{r.book_title || '—'}</td>
                      <td className="px-3 py-2.5 text-right">
                        <span className="w-7 h-7 inline-flex items-center justify-center rounded-xl bg-sky-50 text-sky-700 text-xs font-bold border border-sky-100">
                          {r.queue_position}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell">{r.reserved_date?.slice(0, 10)}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell">{r.expiry_date?.slice(0, 10) || '—'}</td>
                      <td className="px-3 py-2.5"><Badge tone={STATUS_TONES[r.status] || 'slate'}>{r.status}</Badge></td>
                      <td className="px-3 py-2.5">
                        {(r.status === 'pending' || r.status === 'notified') ? (
                          <div className="flex justify-end">
                            <button onClick={() => cancelReservation(r.id)}
                              className="px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors">
                              Cancel
                            </button>
                          </div>
                        ) : <span className="text-xs text-slate-300">—</span>}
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
                <span className="font-bold text-slate-700">{totalCount}</span> reservations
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

      {/* ==================== CREATE RESERVATION MODAL ==================== */}
      {showCreate && (
        <Modal theme={theme} emoji="🔖" title="New Reservation"
          subtitle="Pick a book and a member to hold it"
          onClose={() => setShowCreate(false)}
          footer={<ModalFooter theme={theme} onCancel={() => setShowCreate(false)} onSubmit={handleCreate} saving={saving}
            submitLabel="✅ Reserve Book" />}>
          <div className="space-y-4">
            {/* Book Search */}
            <Field label="Book" required>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">🔍</span>
                <input type="text" placeholder="Search book by title or ISBN..." value={bookQuery}
                  onChange={e => { setBookQuery(e.target.value); setForm({ ...form, book: '' }); }}
                  className={`${inp} pl-9`} />
              </div>
              {form.book && bookResults.find(b => b.id === form.book) && (
                <div className="mt-2 p-2.5 bg-emerald-50 rounded-xl border border-emerald-200 text-sm text-emerald-700 font-bold flex items-center gap-2">
                  <span>✅</span>
                  {bookResults.find(b => b.id === form.book)?.title}
                </div>
              )}
              {bookResults.length > 0 && !form.book && (
                <div className="mt-1.5 bg-white rounded-xl border border-slate-200 shadow-lg max-h-40 overflow-y-auto">
                  {bookResults.map(b => (
                    <button key={b.id} onClick={() => { setForm({ ...form, book: b.id }); setBookQuery(b.title); setBookResults([]); }}
                      className="w-full text-left px-3 py-2.5 hover:bg-sky-50 transition-colors border-b border-slate-50 last:border-0 text-sm">
                      <p className="font-bold text-slate-700">{b.title}</p>
                      <p className="text-[10px] text-slate-400">{b.author_name || 'Unknown author'} | Available: {b.available_copies}</p>
                    </button>
                  ))}
                </div>
              )}
            </Field>

            {/* Member Search */}
            <Field label="Member" required>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">🔍</span>
                <input type="text" placeholder="Search member by name or ID..." value={memberQuery}
                  onChange={e => { setMemberQuery(e.target.value); setForm({ ...form, member: '' }); }}
                  className={`${inp} pl-9`} />
              </div>
              {form.member && memberResults.find(m => m.id === form.member) && (
                <div className="mt-2 p-2.5 bg-emerald-50 rounded-xl border border-emerald-200 text-sm text-emerald-700 font-bold flex items-center gap-2">
                  <span>✅</span>
                  {memberResults.find(m => m.id === form.member)?.member_name} ({memberResults.find(m => m.id === form.member)?.member_id})
                </div>
              )}
              {memberResults.length > 0 && !form.member && (
                <div className="mt-1.5 bg-white rounded-xl border border-slate-200 shadow-lg max-h-40 overflow-y-auto">
                  {memberResults.map(m => (
                    <button key={m.id} onClick={() => { setForm({ ...form, member: m.id }); setMemberQuery(m.member_name || m.member_id); setMemberResults([]); }}
                      className="w-full text-left px-3 py-2.5 hover:bg-sky-50 transition-colors border-b border-slate-50 last:border-0 text-sm">
                      <p className="font-bold text-slate-700">{m.member_name || m.member_id}</p>
                      <p className="text-[10px] text-slate-400">{m.member_id} | {m.member_type} | {m.member_class || '-'}</p>
                    </button>
                  ))}
                </div>
              )}
            </Field>
          </div>
        </Modal>
      )}

      {/* ==================== MOBILE FAB ==================== */}
      <button onClick={() => { setShowCreate(true); setForm({ book: '', member: '' }); setBookQuery(''); setMemberQuery(''); }}
        aria-label="New Reservation"
        className={`md:hidden fixed bottom-6 right-6 w-14 h-14 rounded-full bg-gradient-to-br ${theme.btn} text-white shadow-xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all z-40`}>
        <span className="text-2xl leading-none">＋</span>
      </button>
    </div>
  );
}
