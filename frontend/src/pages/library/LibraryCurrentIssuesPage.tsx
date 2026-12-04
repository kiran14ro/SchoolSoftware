import { useState, useEffect, useMemo } from 'react';
import { libraryApi } from '../../api';
import type { LibraryIssue, PaginatedResponse } from '../../types';
import toast from 'react-hot-toast';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle,
  SearchInput, Chips, Th, Tr, LoadingState, EmptyState, Badge, Modal, ModalFooter,
  ACTION_EDIT, ACTION_DELETE,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

type SortField = 'due_date' | 'issue_date' | 'member_name' | 'book_title';
type SortDir = 'asc' | 'desc';

const MEMBER_TYPE_ITEMS = [
  { key: 'all', label: '👥 All Members' },
  { key: 'student', label: '🎒 Students' },
  { key: 'employee', label: '👔 Employees' },
  { key: 'external', label: '🌍 External' },
];

const DUE_ITEMS = [
  { key: 'all', label: '🌈 All Due Dates' },
  { key: 'overdue', label: '⏰ Overdue' },
  { key: 'today', label: '📅 Due Today' },
  { key: '1-3', label: '⏳ 1-3 days' },
  { key: '4-7', label: '🗓️ 4-7 days' },
  { key: '7+', label: '🌟 7+ days' },
];

export default function LibraryCurrentIssuesPage() {
  const [issues, setIssues] = useState<LibraryIssue[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterMemberType, setFilterMemberType] = useState('all');
  const [filterDaysUntilDue, setFilterDaysUntilDue] = useState('all');
  const [sortField, setSortField] = useState<SortField>('due_date');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 10;

  const [showReturnModal, setShowReturnModal] = useState<number | null>(null);
  const [showRenewModal, setShowRenewModal] = useState<number | null>(null);

  useEffect(() => {
    fetchIssues();
  }, []);

  const fetchIssues = async () => {
    setLoading(true);
    try {
      const res = await libraryApi.currentIssues({ page_size: pageSize, ordering: '-created_at', page });
      setIssues(res.data.results || []);
      setTotalCount(res.data.count || 0);
    } catch {
      toast.error('Failed to load issues');
    } finally {
      setLoading(false);
    }
  };

  const getDaysUntilDue = (dueDate: string) => {
    const now = new Date();
    const due = new Date(dueDate);
    return Math.ceil((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  };

  const filtered = useMemo(() => {
    let result = [...issues];

    if (search) {
      const q = search.toLowerCase();
      result = result.filter(i =>
        i.member_name?.toLowerCase().includes(q) ||
        i.book_title?.toLowerCase().includes(q) ||
        i.issue_id?.toLowerCase().includes(q) ||
        i.copy_accession?.toLowerCase().includes(q)
      );
    }

    if (filterMemberType !== 'all') {
      result = result.filter(i => i.member_type === filterMemberType);
    }

    if (filterDaysUntilDue !== 'all') {
      result = result.filter(i => {
        const days = getDaysUntilDue(i.due_date);
        if (filterDaysUntilDue === 'today') return days === 0;
        if (filterDaysUntilDue === 'overdue') return days < 0;
        if (filterDaysUntilDue === '1-3') return days >= 1 && days <= 3;
        if (filterDaysUntilDue === '4-7') return days >= 4 && days <= 7;
        if (filterDaysUntilDue === '7+') return days > 7;
        return true;
      });
    }

    result.sort((a, b) => {
      let comparison = 0;
      if (sortField === 'due_date') comparison = new Date(a.due_date).getTime() - new Date(b.due_date).getTime();
      else if (sortField === 'issue_date') comparison = new Date(a.issue_date).getTime() - new Date(b.issue_date).getTime();
      else if (sortField === 'member_name') comparison = (a.member_name || '').localeCompare(b.member_name || '');
      else if (sortField === 'book_title') comparison = (a.book_title || '').localeCompare(b.book_title || '');
      return sortDir === 'asc' ? comparison : -comparison;
    });

    return result;
  }, [issues, search, filterMemberType, filterDaysUntilDue, sortField, sortDir]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir('asc'); }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filtered.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(filtered.map(i => i.id)));
  };

  const handleReturn = async (id: number) => {
    try {
      await libraryApi.returnBook(id);
      toast.success('Book returned');
      setShowReturnModal(null);
      fetchIssues();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to return');
    }
  };

  const handleRenew = async (id: number) => {
    try {
      await libraryApi.renewBook(id);
      toast.success('Book renewed');
      setShowRenewModal(null);
      fetchIssues();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to renew');
    }
  };

  const handleBulkReminder = async () => {
    if (selectedIds.size === 0) {
      toast.error('Select issues first');
      return;
    }
    toast.success(`Reminders queued for ${selectedIds.size} member(s)`);
    setSelectedIds(new Set());
  };

  const exportToCSV = () => {
    const headers = ['Issue ID', 'Member', 'Type', 'Book', 'Accession', 'Issue Date', 'Due Date', 'Days Left', 'Status'];
    const rows = filtered.map(i => [
      i.issue_id, i.member_name, i.member_type, i.book_title, i.copy_accession,
      i.issue_date?.slice(0, 10), i.due_date?.slice(0, 10),
      String(getDaysUntilDue(i.due_date)), i.status,
    ]);
    const csv = [headers, ...rows].map(r => r.map(c => `"${(c || '').toString().replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'current-issues.csv'; a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported to CSV');
  };

  const getDueBadge = (dueDate: string) => {
    const days = getDaysUntilDue(dueDate);
    if (days < 0) return { tone: 'rose' as const, label: `${Math.abs(days)}d overdue` };
    if (days === 0) return { tone: 'amber' as const, label: 'Due today' };
    if (days <= 3) return { tone: 'amber' as const, label: `${days}d left` };
    return { tone: 'emerald' as const, label: `${days}d left` };
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <span className="text-slate-300 text-[10px]">↕</span>;
    return <span className="text-sky-600 text-[10px]">{sortDir === 'asc' ? '▲' : '▼'}</span>;
  };

  const overdueCount = issues.filter(i => getDaysUntilDue(i.due_date) < 0).length;
  const dueTodayCount = issues.filter(i => getDaysUntilDue(i.due_date) === 0).length;
  const studentCount = issues.filter(i => i.member_type === 'student').length;
  const selectedIssue = issues.find(i => i.id === showReturnModal);
  const renewingIssue = issues.find(i => i.id === showRenewModal);

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="📤" title="Current Issues"
        subtitle="Every book out on loan, with renewals in one tap 💙"
        decor={['📚', '✨', '💫']}
        badge={{ emoji: '📖', value: loading ? '—' : totalCount, label: 'On Loan' }} />

      {/* ==================== STATS ==================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="📖" label="Total Issues" value={loading ? '—' : totalCount} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="🎒" label="Students" value={loading ? '—' : studentCount} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="⏰" label="Overdue" value={loading ? '—' : overdueCount} tint="bg-rose-400" />
        <StatCard dense theme={theme} emoji="📅" label="Due Today" value={loading ? '—' : dueTodayCount} tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="✅" label="Selected" value={selectedIds.size} tint="bg-emerald-400" />
      </div>

      {/* ==================== FILTERS ==================== */}
      <Panel className="p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[220px] pb-0.5">
            <SearchInput value={search} onChange={setSearch} placeholder="Search by member, book, issue ID…" />
          </div>
          <button onClick={exportToCSV}
            className="px-3.5 py-2.5 bg-white/80 backdrop-blur-md border border-sky-100 text-sky-600 hover:bg-sky-50 hover:border-sky-200 text-xs font-bold rounded-2xl transition-all flex items-center gap-1.5">
            ⬇️ Export CSV
          </button>
          {selectedIds.size > 0 && (
            <button onClick={handleBulkReminder}
              className="px-3.5 py-2.5 bg-gradient-to-r from-amber-400 to-orange-400 text-white text-xs font-bold rounded-2xl shadow-md shadow-amber-200/50 hover:shadow-lg hover:scale-105 transition-all flex items-center gap-1.5">
              🔔 Send Reminders ({selectedIds.size})
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Chips theme={theme} value={filterMemberType} onChange={setFilterMemberType} items={MEMBER_TYPE_ITEMS} />
          <span className="w-px h-6 bg-slate-200 hidden sm:block" />
          <Chips theme={theme} value={filterDaysUntilDue} onChange={setFilterDaysUntilDue} items={DUE_ITEMS} />
          <button onClick={() => { setSearch(''); setFilterMemberType('all'); setFilterDaysUntilDue('all'); }}
            className="px-3.5 py-2 rounded-full bg-white text-slate-500 text-xs font-bold border border-slate-100 hover:bg-slate-50 hover:text-slate-700 transition-all">
            🧹 Clear
          </button>
        </div>
      </Panel>

      {/* ==================== ISSUE LIST ==================== */}
      <div className="space-y-2.5">
        <SectionTitle emoji="📚" title="Books On Loan"
          sub={`Showing ${filtered.length} issue${filtered.length === 1 ? '' : 's'} · ${selectedIds.size} selected`} />

        <Panel>
          {loading ? (
            <LoadingState theme={theme} label="Loading current issues…" />
          ) : filtered.length === 0 ? (
            search.trim() || filterMemberType !== 'all' || filterDaysUntilDue !== 'all' ? (
              <EmptyState theme={theme} emoji="🔍" title="No matching issues"
                hint="No books match the current filters — try a different search or filter."
                actionLabel="🧹 Clear Filters"
                onAction={() => { setSearch(''); setFilterMemberType('all'); setFilterDaysUntilDue('all'); }} />
            ) : (
              <EmptyState theme={theme} emoji="📚" title="No current issues"
                hint="Every book is back on the shelf — nothing is out on loan right now." />
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Current Issues</caption>
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th className="w-10">
                      <input type="checkbox" checked={selectedIds.size === filtered.length && filtered.length > 0}
                        onChange={toggleSelectAll} className="w-4 h-4 accent-sky-500 rounded" />
                    </Th>
                    {[
                      { key: 'issue_id' as const, label: 'Issue ID' },
                      { key: 'member_name' as const, label: 'Member' },
                      { key: 'member_type' as const, label: 'Type' },
                      { key: 'book_title' as const, label: 'Book' },
                      { key: 'copy_accession' as const, label: 'Accession #' },
                      { key: 'issue_date' as const, label: 'Issue Date' },
                      { key: 'due_date' as const, label: 'Due Date' },
                      { key: 'days_left' as const, label: 'Days Left' },
                      { key: 'status' as const, label: 'Status' },
                      { key: 'actions' as const, label: 'Actions' },
                    ].map(col => (
                      <Th key={col.key}>
                        {['issue_id', 'member_name', 'book_title', 'issue_date', 'due_date'].includes(col.key) ? (
                          <button onClick={() => toggleSort(col.key as SortField)}
                            className="flex items-center gap-1 hover:text-sky-600 transition-colors">
                            {col.label} <SortIcon field={col.key as SortField} />
                          </button>
                        ) : col.label}
                      </Th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(issue => {
                    const badge = getDueBadge(issue.due_date);
                    return (
                      <Tr key={issue.id} theme={theme}>
                        <td className="px-3 py-2.5">
                          <input type="checkbox" checked={selectedIds.has(issue.id)} onChange={() => toggleSelect(issue.id)}
                            className="w-4 h-4 accent-sky-500 rounded" />
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500 font-semibold">{issue.issue_id}</td>
                        <td className="px-3 py-2.5">
                          <p className="font-bold text-slate-700 truncate">{issue.member_name || '—'}</p>
                        </td>
                        <td className="px-3 py-2.5"><Badge tone="indigo">{issue.member_type || '—'}</Badge></td>
                        <td className="px-3 py-2.5 font-semibold text-slate-700 max-w-[200px] truncate">{issue.book_title || '—'}</td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500">{issue.copy_accession || '—'}</td>
                        <td className="px-3 py-2.5 text-xs text-slate-500">{issue.issue_date?.slice(0, 10)}</td>
                        <td className="px-3 py-2.5 text-xs text-slate-500">{issue.due_date?.slice(0, 10)}</td>
                        <td className="px-3 py-2.5"><Badge tone={badge.tone}>{badge.label}</Badge></td>
                        <td className="px-3 py-2.5"><Badge tone="slate">{issue.status}</Badge></td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1.5 justify-end">
                            <button onClick={() => setShowRenewModal(issue.id)}
                              className={ACTION_EDIT}>
                              🔄 Renew
                            </button>
                            <button onClick={() => setShowReturnModal(issue.id)}
                              className="px-3 py-1.5 text-xs font-bold text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors">
                              📥 Return
                            </button>
                          </div>
                        </td>
                      </Tr>
                    );
                  })}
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
                <span className="font-bold text-slate-700">{totalCount}</span> issues
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={page <= 1}
                  onClick={() => { setPage(p => p - 1); fetchIssues(); }}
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
                    <button key={pageNum} onClick={() => { setPage(pageNum); fetchIssues(); }}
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
                  onClick={() => { setPage(p => p + 1); fetchIssues(); }}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                >
                  Next →
                </button>
              </div>
            </div>
          </Panel>
        )}
      </div>

      {/* ==================== RETURN CONFIRM ==================== */}
      {showReturnModal && (
        <Modal theme={theme} emoji="📥" title="Return Book?"
          subtitle={selectedIssue?.book_title || 'Mark this book as returned?'}
          onClose={() => setShowReturnModal(null)}
          footer={
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowReturnModal(null)} className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">Cancel</button>
              <button onClick={() => showReturnModal && handleReturn(showReturnModal)}
                className="px-5 py-2 text-sm font-bold bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-xl shadow-lg shadow-emerald-200/50 hover:shadow-xl transition-all">
                ✅ Confirm Return
              </button>
            </div>
          }>
          <div className="text-center py-2">
            <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-emerald-100 to-teal-100 flex items-center justify-center text-3xl mb-3">📥</div>
            <p className="text-sm text-slate-500">Mark this book as returned?</p>
          </div>
        </Modal>
      )}

      {/* ==================== RENEW CONFIRM ==================== */}
      {showRenewModal && (
        <Modal theme={theme} emoji="🔄" title="Renew Book?"
          subtitle={renewingIssue?.book_title || 'Extend the due date by the standard loan period?'}
          onClose={() => setShowRenewModal(null)}
          footer={
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowRenewModal(null)} className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">Cancel</button>
              <button onClick={() => showRenewModal && handleRenew(showRenewModal)}
                className={`px-5 py-2 text-sm font-bold bg-gradient-to-r ${theme.btn} text-white rounded-xl shadow-lg ${theme.btnShadow} hover:shadow-xl transition-all`}>
                🔄 Confirm Renew
              </button>
            </div>
          }>
          <div className="text-center py-2">
            <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-3xl mb-3">🔄</div>
            <p className="text-sm text-slate-500">Extend the due date by the standard loan period?</p>
          </div>
        </Modal>
      )}
    </div>
  );
}
