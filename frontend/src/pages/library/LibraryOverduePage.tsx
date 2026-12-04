import { useCallback, useEffect, useMemo, useState } from 'react';
import { libraryApi } from '../../api';
import type { LibraryIssue } from '../../types';
import toast from 'react-hot-toast';
import {
  ChalkCard, ChalkChips, ChalkEmpty, ChalkHeader, ChalkLoading, ChalkNotice,
  ChalkPager, ChalkPill, ChalkSearch, ChalkStat, ChalkTable, ChalkTitle,
  chalkBtn, chalkBtnSolid, chalkInp as inp, chalkRow, chalkTd, chalkTh,
} from '../../components/ChalkUI';
import { getLocalDateString } from '../../utils/nepaliDate';

const CLASS_ORDER = ['PG', 'Nursery', 'LKG', 'UKG', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const classSort = (a: string, b: string) => {
  const ia = CLASS_ORDER.indexOf(a), ib = CLASS_ORDER.indexOf(b);
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  return a.localeCompare(b);
};

/** How late is late. Drives both the chip colour and the reminder wording. */
const SEVERITY = [
  { key: '1-3', label: '⏳ 1–3 days', tone: 'amber', emoji: '⏳' },
  { key: '4-7', label: '📆 4–7 days', tone: 'amber', emoji: '📆' },
  { key: '8-14', label: '🔥 8–14 days', tone: 'rose', emoji: '🔥' },
  { key: '14+', label: '🚨 15+ days', tone: 'rose', emoji: '🚨' },
];
const inRange = (days: number, key: string) => {
  if (key === '1-3') return days >= 1 && days <= 3;
  if (key === '4-7') return days >= 4 && days <= 7;
  if (key === '8-14') return days >= 8 && days <= 14;
  if (key === '14+') return days >= 15;
  return true;
};
const toneFor = (days: number) => (days >= 8 ? 'rose' : days >= 4 ? 'amber' : 'sky');
const emojiFor = (days: number) => (days >= 15 ? '🚨' : days >= 8 ? '🔥' : days >= 4 ? '📆' : '⏳');

type SortField = 'overdue_days' | 'member_name' | 'book_title' | 'fine';

interface OverdueIssue extends LibraryIssue {
  book_title: string;
  member_name: string;
  member_class?: string;
  member_type?: string;
  member_code?: string;
  copy_accession?: string;
  is_overdue?: boolean;
  overdue_days: number;
  /**
   * What is still owed, estimated at Rs. 5/day.
   *
   * An estimate, not a bill: the book has not come back, so no fine exists yet -
   * `return_book` is what raises one. Named `fine_pending` because `fine` on the
   * base type is the fine the server actually recorded.
   */
  fine_pending: number;
}

const PAGE_SIZE = 10;
const FETCH_ALL = 200;
const FINE_PER_DAY = 5;

/**
 * Copy text to the clipboard, with a fallback for browsers that refuse the async
 * API. A reminder that silently fails to copy is the same as a reminder that was
 * never sent, so this falls back rather than swallowing the error.
 */
const copyText = async (text: string) => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the textarea route
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
};

/** A message the librarian can paste straight into WhatsApp or SMS. */
const reminderText = (i: OverdueIssue) => [
  '📚 Library — book reminder',
  '',
  `Namaste ${i.member_name || ''},`,
  `"${i.book_title || ''}" (${i.copy_accession || 'no accession no.'}) is ${i.overdue_days} day(s) overdue.`,
  `It was due on ${i.due_date?.slice(0, 10) || '—'}.`,
  `Estimated fine so far: Rs. ${i.fine_pending.toLocaleString()} (Rs. ${FINE_PER_DAY}/day).`,
  '',
  'Please return or renew it at your earliest convenience. Thank you.',
  '— Library',
].join('\n');

export default function LibraryOverduePage() {
  const [issues, setIssues] = useState<OverdueIssue[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [search, setSearch] = useState('');
  const [filterClass, setFilterClass] = useState('all');
  const [filterMemberType, setFilterMemberType] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [sortField, setSortField] = useState<SortField>('overdue_days');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<number | null>(null);

  /**
   * Every book that is out past its due date.
   *
   * The old call asked for `status=overdue`, which only matched the rows the
   * server had already flipped - and it flips almost none, so a book that ran out
   * of time stayed `issued` and simply never appeared on the chase list. The
   * serializer's `is_overdue` is computed from the due date on every issued row,
   * so the issued list narrowed by that is the real answer.
   */
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await libraryApi.issues.list({
        status: 'issued', ordering: '-due_date', page_size: FETCH_ALL,
      });
      const rows = (res.data.results || []) as OverdueIssue[];
      const today = new Date();
      setIssues(rows
        .map(i => {
          const days = Math.ceil((today.getTime() - new Date(i.due_date).getTime()) / 86_400_000);
          return {
            ...i,
            overdue_days: days > 0 ? days : 0,
            fine_pending: days > 0 ? days * FINE_PER_DAY : 0,
          };
        })
        .filter(i => i.overdue_days > 0)
        .sort((a, b) => b.overdue_days - a.overdue_days));
      setLoadError(false);
    } catch {
      setIssues([]);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const uniqueClasses = useMemo(
    () => Array.from(new Set(issues.map(i => i.member_class).filter(Boolean) as string[])).sort(classSort),
    [issues]);

  const severityCounts = useMemo(() => {
    const out: Record<string, number> = { all: issues.length, '1-3': 0, '4-7': 0, '8-14': 0, '14+': 0 };
    issues.forEach(i => { SEVERITY.forEach(s => { if (inRange(i.overdue_days, s.key)) out[s.key] += 1; }); });
    return out;
  }, [issues]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let rows = issues.filter(i => {
      if (q && !`${i.member_name} ${i.book_title} ${i.copy_accession} ${i.issue_id} ${i.member_code}`
        .toLowerCase().includes(q)) return false;
      if (filterClass !== 'all' && i.member_class !== filterClass) return false;
      if (filterMemberType !== 'all' && i.member_type !== filterMemberType) return false;
      if (severity !== 'all' && !inRange(i.overdue_days, severity)) return false;
      return true;
    });
    rows = [...rows].sort((a, b) => {
      const cmp = sortField === 'overdue_days' ? a.overdue_days - b.overdue_days
        : sortField === 'fine' ? a.fine_pending - b.fine_pending
          : sortField === 'book_title' ? (a.book_title || '').localeCompare(b.book_title || '')
            : (a.member_name || '').localeCompare(b.member_name || '');
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return rows;
  }, [issues, search, filterClass, filterMemberType, severity, sortField, sortDir]);

  /* One page of the filtered set, so the pager and the rows agree. */
  const pageRows = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page]);

  // A filter that leaves fewer pages than the one being shown must not strand
  // the reader on an empty page.
  useEffect(() => {
    const last = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (page > last) setPage(last);
  }, [filtered.length, page]);

  const stats = useMemo(() => {
    const members = new Set(issues.map(i => i.member).filter(Boolean));
    const totalFine = issues.reduce((s, i) => s + i.fine_pending, 0);
    const avg = issues.length
      ? Math.round(issues.reduce((s, i) => s + i.overdue_days, 0) / issues.length) : 0;
    const worst = issues.reduce((m, i) => Math.max(m, i.overdue_days), 0);
    return { totalFine, avg, worst, members: members.size };
  }, [issues]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortField(field); setSortDir('desc'); }
  };
  const SortIcon = ({ field }: { field: SortField }) => (
    <span className={`text-[10px] ${sortField === field ? 'text-violet-600' : 'text-slate-300'}`}>
      {sortField === field ? (sortDir === 'asc' ? '▲' : '▼') : '↕'}
    </span>
  );

  const togglePick = (id: number) => setPicked(prev => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });
  const togglePickAll = () => setPicked(prev => (
    pageRows.length > 0 && pageRows.every(r => prev.has(r.id)) ? new Set() : new Set(pageRows.map(r => r.id))));

  const clearAll = () => { setSearch(''); setFilterClass('all'); setFilterMemberType('all'); setSeverity('all'); };

  /**
   * Put the reminder on the clipboard.
   *
   * This used to say "Reminder sent" and send nothing - there is no SMS gateway
   * wired up, only a log table - so a librarian walked away believing a parent
   * had been told. Copying the message is a real action they can finish in one
   * paste, and it says only what it did.
   */
  const copyReminder = async (i: OverdueIssue) => {
    const ok = await copyText(reminderText(i));
    if (ok) toast.success(`📋 ${i.member_name} को reminder copy भयो — WhatsApp/SMS मा paste गर्नुहोस्`);
    else toast.error('Clipboard खुलेन — browser लाई अनुमति दिनुहोस्');
  };

  const copyAllReminders = async () => {
    const chosen = issues.filter(i => picked.has(i.id));
    if (!chosen.length) return toast.error('पहिले कुनै row छान्नुहोस् 👀');
    const ok = await copyText(chosen.map(reminderText).join('\n\n───────────────\n\n'));
    if (ok) toast.success(`📋 ${chosen.length} reminder copy भयो`);
    else toast.error('Clipboard खुलेन — browser लाई अनुमति दिनुहोस्');
    setPicked(new Set());
  };

  const markReturned = async (i: OverdueIssue) => {
    setBusyId(i.id);
    try {
      await libraryApi.returnBook(i.id);
      toast.success(`✅ ${i.member_name} ले ${i.book_title} फिर्ता दिनुभयो`);
      await load();
      setPicked(new Set());
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to return');
    } finally {
      setBusyId(null);
    }
  };

  const exportCsv = () => {
    const headers = ['Member', 'Member ID', 'Class', 'Type', 'Book', 'Accession', 'Issue Date', 'Due Date', 'Overdue Days', 'Fine Estimate'];
    const rows = filtered.map(i => [
      i.member_name, i.member_code || '', i.member_class || '', i.member_type || '',
      i.book_title, i.copy_accession || '', i.issue_date?.slice(0, 10) || '',
      i.due_date?.slice(0, 10) || '', String(i.overdue_days), String(i.fine_pending),
    ]);
    const csv = [headers, ...rows]
      .map(r => r.map(c => `"${(c || '').toString().replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `overdue-books-${getLocalDateString()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`⬇️ ${filtered.length} row export भयो`);
  };

  const pickedCount = picked.size;
  const isFiltered = !!(search.trim() || filterClass !== 'all' || filterMemberType !== 'all' || severity !== 'all');

  return (
    <div className="chalk-canvas animate-fadeIn space-y-4 p-4 sm:p-6">

      {/* --------------------- chalk header --------------------- */}
      <ChalkHeader dense emoji="⏰" title="Overdue Books"
        subtitle="ढिलो हुन गएका सबै book, कति दिन ढिलो र कति fine — reminder copy गरेर पठाउनुहोस्"
        badge={{ emoji: '📚', value: loading ? '—' : issues.length, label: 'Overdue' }} />

      {/* --------------------- pastel stats --------------------- */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <ChalkStat dense emoji="📚" label="Overdue Books" value={loading ? '—' : issues.length} tint="bg-rose-400" hint="out past due date" />
        <ChalkStat dense emoji="👥" label="Members Affected" value={loading ? '—' : stats.members} tint="bg-indigo-400" hint="holding a late book" />
        <ChalkStat dense emoji="💰" label="Fine Pending" value={`Rs. ${stats.totalFine.toLocaleString()}`} tint="bg-amber-400" hint={`at Rs. ${FINE_PER_DAY}/day`} />
        <ChalkStat dense emoji="📅" label="Avg Days Late" value={loading ? '—' : stats.avg} tint="bg-orange-400" hint="across the list" />
        <ChalkStat dense emoji="🚨" label="Worst Case" value={loading ? '—' : stats.worst} tint="bg-slate-400" hint="days late" />
      </div>

      {/* --------------------- filters --------------------- */}
      <ChalkCard>
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-[220px] flex-1">
            <ChalkSearch value={search} onChange={setSearch}
              placeholder="Member, book, accession वा issue no…" />
          </div>
          <button onClick={exportCsv} className={chalkBtn}>⬇️ Export CSV</button>
          {pickedCount > 0 && (
            <button onClick={copyAllReminders} className={chalkBtnSolid}>
              📋 {pickedCount} reminder copy
            </button>
          )}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <ChalkChips value={severity} onChange={setSeverity}
            items={SEVERITY.map(s => ({ key: s.key, label: s.label, count: severityCounts[s.key] }))} />
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <select value={filterClass} onChange={e => setFilterClass(e.target.value)} className={`${inp} w-auto min-w-[140px]`}>
            <option value="all">🏫 सबै कक्षा</option>
            {uniqueClasses.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={filterMemberType} onChange={e => setFilterMemberType(e.target.value)} className={`${inp} w-auto min-w-[150px]`}>
            <option value="all">👥 सबै member</option>
            <option value="student">🎒 Students</option>
            <option value="teacher">👩‍🏫 Teachers</option>
            <option value="staff">🧑‍💼 Staff</option>
            <option value="external">🤝 External</option>
          </select>
          <button onClick={clearAll} className={chalkBtn}>🧹 Clear</button>
          <p className="ml-auto text-[10px] text-slate-400">
            {loading ? 'Loading…' : `${filtered.length} of ${issues.length} overdue`}
          </p>
        </div>

        {pickedCount > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-violet-300 bg-violet-50/70 px-3 py-2">
            <span className="text-xs font-extrabold text-violet-700">☑️ {pickedCount} छानियो</span>
            <span className="text-[10px] text-slate-500">
              एउटैपटक reminder copy गर्नुहोस् — WhatsApp/SMS मा paste गर्न मिल्छ।
            </span>
            <button onClick={() => setPicked(new Set())} className={`${chalkBtn} ml-auto !py-1`}>✕</button>
          </div>
        )}
      </ChalkCard>

      {/* --------------------- register --------------------- */}
      <ChalkCard>
        <ChalkTitle emoji="📚" title="Overdue Register"
          sub={`${filtered.length} row${filtered.length === 1 ? '' : 's'}${isFiltered ? ' · filter लागू' : ''}`} />

        <div className="mt-3">
          {loadError ? (
            <ChalkNotice tone="amber" emoji="📭">
              Overdue list load गर्न सकिएन। Page refresh गर्नुहोस्।
            </ChalkNotice>
          ) : loading && issues.length === 0 ? (
            <ChalkLoading label="Checking the due dates…" sub="कसको book ढिलो भयो" />
          ) : filtered.length === 0 ? (
            <ChalkEmpty
              emoji={isFiltered ? '🔍' : '🎉'}
              title={isFiltered ? 'यस filter मा केही भेटिएन' : 'ढिलो भएको book छैन'}
              hint={isFiltered
                ? 'Filter हटाएर हेर्नुहोस्।'
                : 'सबै book समयमै फर्किएका छन् — library आज खुशी छ!'} />
          ) : (
            <ChalkTable>
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Overdue Books</caption>
                <thead className="bg-[#f3f0fe]">
                  <tr>
                    <th className={`${chalkTh} w-9`}>
                      <input type="checkbox" checked={pageRows.length > 0 && pageRows.every(r => picked.has(r.id))}
                        ref={el => { if (el) el.indeterminate = !pageRows.every(r => picked.has(r.id)) && pageRows.some(r => picked.has(r.id)); }}
                        onChange={togglePickAll} className="w-4 h-4 accent-violet-500" />
                    </th>
                    <th className={chalkTh}>
                      <button onClick={() => toggleSort('member_name')} className="inline-flex items-center gap-1 transition-colors hover:text-violet-600">
                        Member <SortIcon field="member_name" />
                      </button>
                    </th>
                    <th className={`${chalkTh} hidden md:table-cell`}>Class</th>
                    <th className={chalkTh}>
                      <button onClick={() => toggleSort('book_title')} className="inline-flex items-center gap-1 transition-colors hover:text-violet-600">
                        Book <SortIcon field="book_title" />
                      </button>
                    </th>
                    <th className={`${chalkTh} hidden lg:table-cell`}>Due Date</th>
                    <th className={chalkTh}>
                      <button onClick={() => toggleSort('overdue_days')} className="inline-flex items-center gap-1 transition-colors hover:text-violet-600">
                        Late <SortIcon field="overdue_days" />
                      </button>
                    </th>
                    <th className={`${chalkTh} text-right`}>
                      <button onClick={() => toggleSort('fine')} className="inline-flex items-center gap-1 transition-colors hover:text-violet-600">
                        Fine <SortIcon field="fine" />
                      </button>
                    </th>
                    <th className={`${chalkTh} text-right`}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map(i => (
                    <tr key={i.id} className={`${chalkRow} ${picked.has(i.id) ? 'bg-violet-50/50' : ''}`}>
                      <td className={chalkTd}>
                        <input type="checkbox" checked={picked.has(i.id)} onChange={() => togglePick(i.id)}
                          className="w-4 h-4 accent-violet-500" />
                      </td>
                      <td className={chalkTd}>
                        <p className="max-w-[170px] truncate font-extrabold text-slate-700">{i.member_name || '—'}</p>
                        <p className="font-mono text-[10px] text-slate-400">{i.member_code || ''}</p>
                      </td>
                      <td className={`${chalkTd} hidden md:table-cell`}>
                        {i.member_class
                          ? <ChalkPill tone="sky">{i.member_class}</ChalkPill>
                          : <span className="text-[10px] text-slate-400">{i.member_type || '—'}</span>}
                      </td>
                      <td className={chalkTd}>
                        <p className="max-w-[190px] truncate font-bold text-slate-700">{i.book_title || '—'}</p>
                        <p className="font-mono text-[10px] text-slate-400">{i.copy_accession || '—'}</p>
                      </td>
                      <td className={`${chalkTd} hidden whitespace-nowrap text-slate-500 lg:table-cell`}>
                        {i.due_date?.slice(0, 10) || '—'}
                      </td>
                      <td className={chalkTd}>
                        <div className="flex items-center gap-2">
                          <ChalkPill tone={toneFor(i.overdue_days)} emoji={emojiFor(i.overdue_days)}>
                            {i.overdue_days}d
                          </ChalkPill>
                          {/* A bar beside the number so the worst rows are
                              findable without reading every cell. */}
                          <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-slate-100 sm:block">
                            <span
                              className={`block h-full rounded-full ${i.overdue_days >= 8 ? 'bg-rose-400' : i.overdue_days >= 4 ? 'bg-amber-400' : 'bg-sky-400'}`}
                              style={{ width: `${Math.min(100, (i.overdue_days / Math.max(stats.worst, 1)) * 100)}%` }} />
                          </span>
                        </div>
                      </td>
                      <td className={`${chalkTd} text-right font-mono text-[11px] font-extrabold text-amber-600`}>
                        {i.fine_pending.toLocaleString()}
                      </td>
                      <td className={`${chalkTd} text-right`}>
                        <div className="flex items-center justify-end gap-1.5">
                          <button onClick={() => copyReminder(i)} title="Copy a reminder message"
                            className="inline-flex items-center gap-1 rounded-full border border-dashed border-violet-200 bg-white/80 px-2.5 py-1 text-[10px] font-extrabold text-violet-600 transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-300 hover:bg-violet-50 active:translate-y-0 active:scale-95">
                            📋 Remind
                          </button>
                          <button onClick={() => markReturned(i)} disabled={busyId === i.id} title="Mark this book returned"
                            className="inline-flex items-center gap-1 rounded-full border border-dashed border-emerald-200 bg-emerald-50/80 px-2.5 py-1 text-[10px] font-extrabold text-emerald-700 transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-50 active:translate-y-0 active:scale-95 disabled:opacity-40">
                            {busyId === i.id ? '⏳' : '✅'} Returned
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-dashed border-violet-200 bg-violet-50/70 font-extrabold">
                    <td className={chalkTd} />
                    <td className={`${chalkTd} text-violet-700`}>
                      {filtered.length} book{filtered.length === 1 ? '' : ''}
                    </td>
                    <td className={`${chalkTd} hidden md:table-cell`} />
                    <td className={`${chalkTd} text-violet-700`}>
                      {stats.members} member{stats.members === 1 ? '' : 's'} सँग
                    </td>
                    <td className={`${chalkTd} hidden lg:table-cell`} />
                    <td className={`${chalkTd} text-violet-700`}>avg {stats.avg}d</td>
                    <td className={`${chalkTd} text-right font-mono text-amber-700`}>
                      {filtered.reduce((s, i) => s + i.fine_pending, 0).toLocaleString()}
                    </td>
                    <td className={`${chalkTd} text-right text-violet-500`}>total fine</td>
                  </tr>
                </tfoot>
              </table>
            </ChalkTable>
          )}
        </div>
      </ChalkCard>

      {/* --------------------- pager --------------------- */}
      <ChalkPager page={page} pageSize={PAGE_SIZE} total={filtered.length}
        onPage={setPage} unit="overdue books" />

      <p className="rounded-2xl border border-dashed border-sky-200 bg-sky-50/50 px-3.5 py-2.5 text-[10px] text-slate-400">
        💰 Fine here is an <b>estimate</b> at Rs. {FINE_PER_DAY}/day — the book has not come back yet, so no fine record
        exists. The real fine is raised when the book is returned.
        <br />
        📋 Reminder copies the message to your clipboard so you can paste it into WhatsApp or SMS — nothing is sent
        automatically from this screen.
      </p>
    </div>
  );
}
