import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { libraryApi } from '../../api';
import type { LibraryVisit, LibraryMember } from '../../types';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, TabCards, Panel, SectionTitle,
  SearchInput, Th, Tr, LoadingState, EmptyState, Badge, AddButton, Field, Modal, ModalFooter,
} from '../../components/CuteUI';
import { getLocalDateString } from '../../utils/nepaliDate';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

type VisitTab = 'today' | 'all';

interface TodayStats {
  total_visitors: number;
  currently_in_library: number;
  average_duration: number;
  most_frequent_class: string;
}

const PURPOSE_OPTIONS = [
  'Study', 'Research', 'Reading', 'Borrowing', 'Returning', 'Browsing', 'Other',
];

const TABS: { key: VisitTab; label: string; emoji: string; desc: string }[] = [
  { key: 'today', label: 'Today', emoji: '📅', desc: 'Everyone who walked in today' },
  { key: 'all', label: 'All Visits', emoji: '🗂️', desc: 'The full visitor register' },
];

function formatDuration(minutes: number | null | undefined): string {
  if (!minutes && minutes !== 0) return '-';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${m}m`;
}

export default function LibraryVisitsPage() {
  const [visits, setVisits] = useState<LibraryVisit[]>([]);
  const [visitsTotal, setVisitsTotal] = useState(0);
  const [visitsPage, setVisitsPage] = useState(1);
  const visitsPageSize = 10;
  const [members, setMembers] = useState<LibraryMember[]>([]);
  const [stats, setStats] = useState<TodayStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [visitTab, setVisitTab] = useState<VisitTab>('today');
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [recordForm, setRecordForm] = useState({ member_id: '', purpose: 'Study', class_section: '' });
  const [memberSearch, setMemberSearch] = useState('');
  const [filteredMembers, setFilteredMembers] = useState<LibraryMember[]>([]);
  const [membersPage, setMembersPage] = useState(1);
  const [membersTotal, setMembersTotal] = useState(0);
  const membersPageSize = 10;
  const [scanning, setScanning] = useState(false);

  const fetchVisits = useCallback(async (pageNum: number = 1) => {
    try {
      const res = await libraryApi.visits.list({ page: pageNum, page_size: visitsPageSize });
      setVisits(res.data.results || []);
      setVisitsTotal(res.data.count || 0);
      setVisitsPage(pageNum);
    } catch {
      toast.error('Failed to load visits');
    }
  }, []);

  const fetchMembers = useCallback(async (pageNum: number = 1) => {
    try {
      const res = await libraryApi.members.list({ status: 'active', page: pageNum, page_size: membersPageSize });
      setMembers(res.data.results || []);
      setMembersTotal(res.data.count || 0);
      setMembersPage(pageNum);
    } catch {
      /* ignore */
    }
  }, []);

  const fetchStats = useCallback(async () => {
    try {
      const res = await libraryApi.todayStats();
      setStats(res.data);
    } catch {
      /* stats may not be available */
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchVisits(1), fetchMembers(1), fetchStats()]).finally(() => setLoading(false));
  }, [fetchVisits, fetchMembers, fetchStats]);

  useEffect(() => {
    if (!memberSearch.trim()) {
      setFilteredMembers([]);
      return;
    }
    const q = memberSearch.toLowerCase();
    const filtered = members.filter(
      (m) =>
        m.member_name?.toLowerCase().includes(q) ||
        m.member_id.toLowerCase().includes(q) ||
        m.card_number?.toLowerCase().includes(q)
    );
    setFilteredMembers(filtered.slice(0, 8));
  }, [memberSearch, members]);

  const selectMember = (m: LibraryMember) => {
    setRecordForm({ ...recordForm, member_id: m.member_id });
    setMemberSearch(m.member_name || m.member_id);
    setFilteredMembers([]);
  };

  const recordVisit = async () => {
    if (!recordForm.member_id) {
      toast.error('Please select a member');
      return;
    }
    setScanning(true);
    try {
      await libraryApi.visits.create({
        member: Number(recordForm.member_id),
        purpose: recordForm.purpose,
        class_section: recordForm.class_section,
      } as any);
      toast.success('Visit recorded');
      setShowRecordModal(false);
      setRecordForm({ member_id: '', purpose: 'Study', class_section: '' });
      setMemberSearch('');
      fetchVisits(1);
      fetchStats();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to record visit');
    } finally {
      setScanning(false);
    }
  };

  const checkout = async (id: number) => {
    try {
      await libraryApi.checkoutVisit(id);
      toast.success('Checkout recorded');
      fetchVisits(1);
      fetchStats();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Checkout failed');
    }
  };

  const todayStr = getLocalDateString();
  const todayVisits = visits.filter((v) => v.visit_date === todayStr);
  const filtered = todayVisits.filter((v) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      v.member_name?.toLowerCase().includes(q) ||
      v.purpose?.toLowerCase().includes(q) ||
      v.class_section?.toLowerCase().includes(q)
    );
  });

  const paginated = visitTab === 'today'
    ? filtered.slice((visitsPage - 1) * visitsPageSize, visitsPage * visitsPageSize)
    : filtered;

  const inLibrary = todayVisits.filter((v) => !v.exit_time).length;

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="🚪" title="Library Visits"
        subtitle="Track visitor entry, exit and how long they stayed 💙"
        decor={['⏱️', '✨', '💫']}
        badge={{ emoji: '👥', value: stats?.total_visitors ?? todayVisits.length, label: 'Visitors Today' }} />

      {/* ==================== STATS ==================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="👥" label="Visitors Today" value={stats?.total_visitors ?? todayVisits.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="🟢" label="In Library Now" value={stats?.currently_in_library ?? inLibrary} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="⏱️" label="Average Duration" value={formatDuration(stats?.average_duration)} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="🏫" label="Busiest Class" value={stats?.most_frequent_class || '—'} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="🗂️" label="Total Visits" value={visitsTotal} tint="bg-indigo-400" />
      </div>

      {/* ==================== TABS ==================== */}
      <TabCards dense theme={theme} cols="grid-cols-1 sm:grid-cols-2 lg:grid-cols-2"
        tabs={TABS.map(t => ({
          ...t,
          count: t.key === 'today' ? todayVisits.length : visitsTotal,
        }))}
        active={visitTab}
        onChange={k => { setVisitTab(k as VisitTab); setSearch(''); fetchVisits(1); }} />

      {/* ==================== VISIT LIST ==================== */}
      <div className="space-y-2.5">
        <SectionTitle emoji="🗂️" title="Visitor Register"
          sub={visitTab === 'today'
            ? `Showing ${filtered.length} visit${filtered.length === 1 ? '' : 's'} today`
            : `Showing ${filtered.length} of ${visitsTotal} visits`}
          right={<AddButton theme={theme} onClick={() => setShowRecordModal(true)} label="Record Visit" />} />

        <Panel className="p-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[220px] pb-0.5">
              <SearchInput value={search} onChange={setSearch} placeholder="Search by member name, purpose, class…" />
            </div>
            <button onClick={() => setSearch('')}
              className="px-3.5 py-2 rounded-full bg-white text-slate-500 text-xs font-bold border border-slate-100 hover:bg-slate-50 hover:text-slate-700 transition-all">
              🧹 Clear
            </button>
          </div>
        </Panel>

        <Panel>
          {loading ? (
            <LoadingState theme={theme} label="Loading visits…" />
          ) : filtered.length === 0 ? (
            search.trim() ? (
              <EmptyState theme={theme} emoji="🔍" title="No matching visits"
                hint="No visitors match the current search — try a different name, purpose or class."
                actionLabel="🧹 Clear Search" onAction={() => setSearch('')} />
            ) : (
              <EmptyState theme={theme} emoji="🚪" title={visitTab === 'today' ? 'No visits recorded today' : 'No visits found'}
                hint="Record a visit when a reader walks in, then check them out when they leave."
                actionLabel="＋ Record Visit"
                onAction={() => setShowRecordModal(true)} />
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Library Visits</caption>
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th>Member</Th>
                    <Th>Entry Time</Th>
                    <Th>Exit Time</Th>
                    <Th>Duration</Th>
                    <Th>Purpose</Th>
                    <Th className="hidden lg:table-cell">Class</Th>
                    <Th align="right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {paginated.map((v) => (
                    <Tr key={v.id} theme={theme}>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-2xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm shadow-sm ring-2 ring-white">🧑</span>
                          <span className="font-bold text-slate-700 truncate">{v.member_name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-500">{v.entry_time || '—'}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-500">{v.exit_time || <Badge tone="amber">🟢 In Library</Badge>}</td>
                      <td className="px-3 py-2.5 text-xs text-slate-500">{formatDuration(v.duration)}</td>
                      <td className="px-3 py-2.5"><Badge tone="sky">{v.purpose || '—'}</Badge></td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell">{v.class_section || '—'}</td>
                      <td className="px-3 py-2.5">
                        {!v.exit_time ? (
                          <div className="flex justify-end">
                            <button onClick={() => checkout(v.id)}
                              className="px-3 py-1.5 text-xs font-bold text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors">
                              ✅ Checkout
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
        {(visitTab === 'all' ? visitsTotal : filtered.length) > visitsPageSize && visitTab === 'all' && (
          <Panel className="px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                📖 Showing <span className="font-bold text-slate-700">{(visitsPage - 1) * visitsPageSize + 1}</span>
                {' - '}
                <span className="font-bold text-slate-700">{Math.min(visitsPage * visitsPageSize, visitsTotal)}</span>
                {' of '}
                <span className="font-bold text-slate-700">{visitsTotal}</span> visits
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={visitsPage <= 1}
                  onClick={() => fetchVisits(visitsPage - 1)}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                >
                  ← Prev
                </button>
                {Array.from({ length: Math.min(5, Math.ceil(visitsTotal / visitsPageSize)) }, (_, i) => {
                  const totalPages = Math.ceil(visitsTotal / visitsPageSize);
                  let startPage = Math.max(1, visitsPage - 2);
                  const pageNum = startPage + i;
                  if (pageNum > totalPages) return null;
                  return (
                    <button key={pageNum} onClick={() => fetchVisits(pageNum)}
                      className={`w-8 h-8 rounded-xl text-xs font-bold transition-all ${
                        pageNum === visitsPage
                          ? `bg-gradient-to-r ${theme.btn} text-white shadow-md ${theme.btnShadow}`
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-sky-50 hover:text-sky-600'
                      }`}>
                      {pageNum}
                    </button>
                  );
                })}
                <button
                  disabled={visitsPage >= Math.ceil(visitsTotal / visitsPageSize)}
                  onClick={() => fetchVisits(visitsPage + 1)}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                >
                  Next →
                </button>
              </div>
            </div>
          </Panel>
        )}
        {visitTab === 'today' && filtered.length > visitsPageSize && (
          <Panel className="px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                📖 Showing <span className="font-bold text-slate-700">{(visitsPage - 1) * visitsPageSize + 1}</span>
                {' - '}
                <span className="font-bold text-slate-700">{Math.min(visitsPage * visitsPageSize, filtered.length)}</span>
                {' of '}
                <span className="font-bold text-slate-700">{filtered.length}</span> visits
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={visitsPage <= 1}
                  onClick={() => setVisitsPage(p => p - 1)}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                >
                  ← Prev
                </button>
                {Array.from({ length: Math.min(5, Math.ceil(filtered.length / visitsPageSize)) }, (_, i) => {
                  const totalPages = Math.ceil(filtered.length / visitsPageSize);
                  let startPage = Math.max(1, visitsPage - 2);
                  const pageNum = startPage + i;
                  if (pageNum > totalPages) return null;
                  return (
                    <button key={pageNum} onClick={() => setVisitsPage(pageNum)}
                      className={`w-8 h-8 rounded-xl text-xs font-bold transition-all ${
                        pageNum === visitsPage
                          ? `bg-gradient-to-r ${theme.btn} text-white shadow-md ${theme.btnShadow}`
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-sky-50 hover:text-sky-600'
                      }`}>
                      {pageNum}
                    </button>
                  );
                })}
                <button
                  disabled={visitsPage >= Math.ceil(filtered.length / visitsPageSize)}
                  onClick={() => setVisitsPage(p => p + 1)}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                >
                  Next →
                </button>
              </div>
            </div>
          </Panel>
        )}
      </div>

      {/* ==================== RECORD VISIT MODAL ==================== */}
      {showRecordModal && (
        <Modal theme={theme} emoji="🚪" title="Record Library Visit"
          subtitle="Scan a card or search the member, then log the entry"
          onClose={() => { setShowRecordModal(false); setMemberSearch(''); setFilteredMembers([]); }}
          footer={<ModalFooter theme={theme}
            onCancel={() => { setShowRecordModal(false); setMemberSearch(''); setFilteredMembers([]); }}
            onSubmit={recordVisit} saving={scanning}
            submitLabel="✅ Record Entry" />}>
          <div className="space-y-4">
            <div className="relative">
              <Field label="Member ID / Card Number" required>
                <input
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Scan card or type member ID..."
                  className={inp}
                  autoFocus
                />
              </Field>
              {filteredMembers.length > 0 && (
                <div className="absolute z-10 top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-2xl shadow-lg max-h-48 overflow-y-auto animate-slideDown">
                  {filteredMembers.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => selectMember(m)}
                      className="w-full text-left px-3 py-2.5 text-sm hover:bg-sky-50 transition-colors border-b border-slate-50 last:border-0"
                    >
                      <span className="font-bold text-slate-700">{m.member_name || m.member_id}</span>
                      <span className="text-slate-400 ml-2">{m.member_id}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Field label="Purpose">
              <select
                value={recordForm.purpose}
                onChange={(e) => setRecordForm({ ...recordForm, purpose: e.target.value })}
                className={inp}
              >
                {PURPOSE_OPTIONS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </Field>
            <Field label="Class / Section">
              <input
                value={recordForm.class_section}
                onChange={(e) => setRecordForm({ ...recordForm, class_section: e.target.value })}
                placeholder="e.g. Grade 10 A"
                className={inp}
              />
            </Field>
          </div>
        </Modal>
      )}

      {/* ==================== MOBILE FAB ==================== */}
      <button onClick={() => setShowRecordModal(true)} aria-label="Record Visit"
        className={`md:hidden fixed bottom-6 right-6 w-14 h-14 rounded-full bg-gradient-to-br ${theme.btn} text-white shadow-xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all z-40`}>
        <span className="text-2xl leading-none">＋</span>
      </button>
    </div>
  );
}
