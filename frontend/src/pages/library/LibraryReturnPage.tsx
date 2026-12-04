import { useCallback, useEffect, useMemo, useState } from 'react';
import { libraryApi } from '../../api';
import type { LibraryIssue } from '../../types';
import toast from 'react-hot-toast';
import {
  ChalkCard, ChalkEmpty, ChalkHeader, ChalkLoading, ChalkModal, ChalkModalFooter,
  ChalkMonogram, ChalkNotice, ChalkPager, ChalkPill, ChalkSearch, ChalkStat,
  ChalkChips, ChalkTable, ChalkTitle, chalkBtn, chalkBtnSolid, chalkInp as inp,
  chalkRow, chalkTd, chalkTh,
} from '../../components/ChalkUI';
import { Field } from '../../components/CuteUI';

/** Where the copy physically is when it comes back. */
const COPY_STATES = [
  { value: 'available', label: '✅ Back on shelf', icon: '📗', tone: 'emerald' },
  { value: 'damaged', label: '🩹 Damaged', icon: '🩹', tone: 'amber' },
  { value: 'under_repair', label: '🔧 Needs repair', icon: '🔧', tone: 'violet' },
  { value: 'lost', label: '❌ Not returned', icon: '❌', tone: 'rose' },
];

const STATUS_TONE: Record<string, { tone: string; emoji: string }> = {
  issued: { tone: 'sky', emoji: '📤' },
  overdue: { tone: 'rose', emoji: '⏰' },
  returned: { tone: 'emerald', emoji: '✅' },
  lost: { tone: 'slate', emoji: '❓' },
  cancelled: { tone: 'slate', emoji: '🚫' },
};

interface ReturnableIssue extends LibraryIssue {
  book_title: string;
  member_name: string;
  member_class?: string;
  member_code?: string;
  copy_accession?: string;
  overdue_days?: number;
}

const PAGE_SIZE = 10;

/** Overdue days from today, or 0. The fine is worked out from this. */
const daysLate = (dueDate?: string | null) => {
  if (!dueDate) return 0;
  const diff = Math.ceil((Date.now() - new Date(dueDate).getTime()) / 86_400_000);
  return diff > 0 ? diff : 0;
};

export default function LibraryReturnPage() {
  const [issue, setIssue] = useState<ReturnableIssue | null>(null);
  const [fineAmount, setFineAmount] = useState(0);

  /* -------------------- the ledger -------------------- */
  /**
   * Opens on "Still Out".
   *
   * This page exists to answer "kaun ko book aba bhanda cha?", and the old
   * default was every issue ever written, newest first - so the returned ones
   * filled page one and the books still out with their borrowers were somewhere
   * further down the ledger.
   */
  const [view, setView] = useState('out');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [rows, setRows] = useState<ReturnableIssue[]>([]);
  const [ledgerLoading, setLedgerLoading] = useState(true);
  const [ledgerError, setLedgerError] = useState(false);
  /** Server totals per view, so the chips say how much is behind each one. */
  const [counts, setCounts] = useState({ all: 0, issued: 0, late: 0, returned: 0 });

  /** One borrower, narrowed by clicking a name in the table. */
  const [memberFilter, setMemberFilter] = useState<{ id: number; name: string } | null>(null);

  /* -------------------- the return dialog -------------------- */
  const [showFineModal, setShowFineModal] = useState(false);
  const [finePaymentMode, setFinePaymentMode] = useState('cash');
  const [fineRemarks, setFineRemarks] = useState('');
  const [processing, setProcessing] = useState(false);
  const [copyStatus, setCopyStatus] = useState('available');

  const loadCounts = useCallback(async () => {
    const one = async (status?: string) => {
      try {
        const params: Record<string, any> = { page_size: 1 };
        if (status) params.status = status;
        const r = await libraryApi.issues.list(params);
        return Number(r.data.count || 0);
      } catch {
        return 0;
      }
    };
    const [all, issued, returned] = await Promise.all([one(), one('issued'), one('returned')]);
    setCounts({ all, issued, returned, late: 0 });
  }, []);

  /**
   * The ledger, one page at a time.
   *
   * `late` is not a server status the library writes reliably, so it is the
   * issued list narrowed by the serializer's `is_overdue`. Every other view maps
   * straight onto a status the server does write.
   */
  const loadLedger = useCallback(async (pageNum: number) => {
    setLedgerLoading(true);
    try {
      const params: Record<string, any> = {
        ordering: '-issue_date', page: pageNum, page_size: PAGE_SIZE,
      };
      if (view === 'out' || view === 'late') params.status = 'issued';
      else if (view === 'returned') params.status = 'returned';
      if (search.trim()) params.search = search.trim();
      if (memberFilter) params.member = memberFilter.id;
      const res = await libraryApi.issues.list(params);
      const list = (res.data.results || []) as ReturnableIssue[];
      setRows(view === 'late' ? list.filter(r => r.is_overdue) : list);
      setTotal(view === 'late' ? list.filter(r => r.is_overdue).length : (res.data.count || 0));
      setPage(pageNum);
      setLedgerError(false);
    } catch {
      setRows([]);
      setTotal(0);
      setLedgerError(true);
    } finally {
      setLedgerLoading(false);
    }
  }, [view, search, memberFilter]);

  useEffect(() => { loadLedger(1); loadCounts(); }, [loadLedger, loadCounts]);

  /**
   * Hand the book back, then settle whatever it owed.
   *
   * The order matters and was previously backwards. The fine does not exist until
   * the book is back - `return_book` is what raises it - so paying first meant
   * posting to a fine id that belonged to somebody else, or to nothing. Now the
   * return happens first and the reply carries the fine's own id.
   */
  const handleReturn = async () => {
    if (!issue) return;
    setProcessing(true);
    try {
      const res = await libraryApi.returnBook(issue.id, {
        remarks: fineRemarks, copy_status: copyStatus,
      });
      const finePk = res.data.fine_pk;
      const amount = Number(res.data.fine_amount || 0);

      if (finePk && amount > 0) {
        if (finePaymentMode === 'waive') {
          await libraryApi.waiveFine(finePk, { amount, reason: fineRemarks || 'Waived by librarian' });
          toast.success(`📥 Book returned · Rs. ${amount} fine waived ✨`);
        } else if (finePaymentMode !== 'skip') {
          await libraryApi.payFine(finePk, { amount, payment_mode: finePaymentMode, remarks: fineRemarks });
          toast.success(`📥 Book returned · Rs. ${amount} fine collected 💰`);
        } else {
          toast.success(`📥 Book returned · Rs. ${amount} fine बाँकी छ ⏭`);
        }
      } else {
        toast.success(`📥 ${issue.member_name} ले ${issue.book_title} फिर्ता दिनुभयो ✅`);
      }

      resetForm();
      loadLedger(page);
      loadCounts();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to return book');
    } finally {
      setProcessing(false);
      setShowFineModal(false);
    }
  };

  const resetForm = () => {
    setIssue(null);
    setFineAmount(0);
    setFineRemarks('');
    setCopyStatus('available');
    setShowFineModal(false);
  };

  /**
   * Return straight from a table row.
   *
   * The row already carries the borrower, the due date and the fine, so there is
   * nothing a barcode scan would add - the row is the lookup. `fineAmount` is
   * worked out here rather than taken from the row so the dialog never disagrees
   * with the table about what is owed today.
   */
  const startReturn = (rec: ReturnableIssue) => {
    setIssue(rec);
    setFineAmount(daysLate(rec.due_date) * 5);
    setFineRemarks('');
    setCopyStatus('available');
    setFinePaymentMode('cash');
    setShowFineModal(true);
  };

  /**
   * Who is holding what, in one pass over the visible rows.
   *
   * The table is the record; this is the answer to "kaun sangh sangai le
   * book liyeko cha" without reading ten rows. Borrowers are ordered by the most
   * books held, so whoever needs chasing is at the top.
   */
  const borrowers = useMemo(() => {
    const byMember = new Map<number, { id: number; name: string; code: string; books: ReturnableIssue[] }>();
    rows.forEach(r => {
      if (!r.member) return;
      let e = byMember.get(r.member);
      if (!e) {
        e = { id: r.member, name: r.member_name || 'Unknown', code: r.member_code || '', books: [] };
        byMember.set(r.member, e);
      }
      e.books.push(r);
    });
    return [...byMember.values()].sort((a, b) => b.books.length - a.books.length
      || a.name.localeCompare(b.name));
  }, [rows]);

  const lateCount = rows.filter(r => r.is_overdue).length;
  const overdueDays = issue ? daysLate(issue.due_date) : 0;
  const viewChips = [
    { key: 'out', label: '📤 Still Out', count: counts.issued },
    { key: 'late', label: '⏰ Late', count: lateCount },
    { key: 'returned', label: '✅ Returned', count: counts.returned },
    { key: 'all', label: '🌈 Everything', count: counts.all },
  ];

  return (
    <div className="chalk-canvas animate-fadeIn space-y-4 p-4 sm:p-6">

      {/* --------------------- chalk header --------------------- */}
      <ChalkHeader dense emoji="📥" title="Return Book"
        subtitle="Kaun ko book aba bhanda cha, ani kasa aayo — सबै कसैको book एकै ठाउँमा"
        badge={{ emoji: '📤', value: loadingBadge(counts.issued), label: 'Still Out' }} />

      {/* --------------------- pastel stats --------------------- */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <ChalkStat dense emoji="📤" label="Still Out" value={counts.issued} tint="bg-amber-400" hint="books with a reader" />
        <ChalkStat dense emoji="👥" label="Borrowers" value={borrowers.length} tint="bg-indigo-400" hint="on this page" />
        <ChalkStat dense emoji="⏰" label="Late" value={lateCount} tint="bg-rose-400" hint="past the due date" />
        <ChalkStat dense emoji="✅" label="Returned" value={counts.returned} tint="bg-emerald-400" hint="back on the shelf" />
        <ChalkStat dense emoji="🗂️" label="All Time" value={counts.all} tint="bg-sky-400" hint="every issue on record" />
      </div>

      {/* ==================== CIRCULATION RECORD ==================== */}
      <ChalkCard>
        <ChalkTitle emoji="🗂️" title="Circulation Record"
          sub={`${total} issue${total === 1 ? '' : 's'}${memberFilter ? ` · ${memberFilter.name}` : ''}`}
          right={memberFilter ? (
            <button onClick={() => setMemberFilter(null)} className={chalkBtn}>✕ सबै हेर्नुहोस्</button>
          ) : null} />

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="min-w-[200px] flex-1">
            <ChalkSearch value={search} onChange={setSearch}
              placeholder="Student, staff, book, barcode वा issue no…" />
          </div>
          <ChalkChips value={view} onChange={k => { setView(k); setMemberFilter(null); }}
            items={viewChips.map(c => ({ key: c.key, label: c.label, count: c.count }))} />
        </div>

        {memberFilter && (
          <p className="mt-2.5 rounded-2xl border border-dashed border-violet-200 bg-violet-50/60 px-3 py-2 text-[10px] text-violet-600">
            👤 <b>{memberFilter.name}</b> को सबै book देखाइदै — हरेक book मा Return button छ।
          </p>
        )}

        <div className="mt-3">
          {ledgerError ? (
            <ChalkNotice tone="amber" emoji="📭">
              Circulation record load गर्न सकिएन। Page refresh गर्नुहोस्।
            </ChalkNotice>
          ) : ledgerLoading && rows.length === 0 ? (
            <ChalkLoading label="Reading the ledger…" sub="कसले कुन book लिएको छ" />
          ) : rows.length === 0 ? (
            <ChalkEmpty emoji={view === 'out' ? '🎉' : '📭'}
              title={view === 'out' ? 'सबै book फिर्ता भइसक्यो' : 'Nothing in this view'}
              hint={view === 'out'
                ? 'अहिले कसैले पनि book लिएर बसेका छैन।'
                : 'Search वा chip बदलेर हेर्नुहोस्।'} />
          ) : (
            <ChalkTable>
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Return Book</caption>
                <thead className="bg-[#f3f0fe]">
                  <tr>
                    <th className={chalkTh}>Issue</th>
                    <th className={chalkTh}>Book</th>
                    <th className={chalkTh}>Borrower</th>
                    <th className={`${chalkTh} hidden lg:table-cell`}>Went Out</th>
                    <th className={chalkTh}>Due</th>
                    <th className={`${chalkTh} hidden xl:table-cell`}>Fine</th>
                    <th className={chalkTh}>Status</th>
                    <th className={`${chalkTh} text-right`} />
                  </tr>
                </thead>
                <tbody>
                  {rows.map(rec => {
                    const st = STATUS_TONE[rec.status] || STATUS_TONE.issued;
                    const late = rec.is_overdue;
                    const canReturn = rec.status === 'issued' || rec.status === 'overdue';
                    return (
                      <tr key={rec.id} className={chalkRow}>
                        <td className={chalkTd}>
                          <span className="rounded-lg border border-dashed border-violet-200 bg-violet-50/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-violet-700">
                            {rec.issue_id}
                          </span>
                        </td>
                        <td className={chalkTd}>
                          <p className="max-w-[180px] truncate font-bold text-slate-700">{rec.book_title || '—'}</p>
                          <p className="font-mono text-[10px] text-slate-400">{rec.copy_accession || '—'}</p>
                        </td>
                        <td className={chalkTd}>
                          <button onClick={() => rec.member && setMemberFilter({ id: rec.member, name: rec.member_name || '' })}
                            className="group min-w-0 text-left">
                            <p className="max-w-[160px] truncate text-xs font-bold text-slate-700 transition-colors group-hover:text-violet-600">
                              {rec.member_name || '—'}
                            </p>
                            <p className="max-w-[160px] truncate text-[10px] text-slate-400">
                              {rec.member_code || ''}{rec.member_class ? ` · ${rec.member_class}` : ''}
                            </p>
                          </button>
                        </td>
                        <td className={`${chalkTd} hidden whitespace-nowrap text-slate-400 lg:table-cell`}>
                          {rec.issue_date?.slice(0, 10) || '—'}
                        </td>
                        <td className={chalkTd}>
                          <span className={`whitespace-nowrap ${late ? 'font-bold text-rose-600' : 'text-slate-500'}`}>
                            {rec.due_date?.slice(0, 10) || '—'}
                          </span>
                          {late && (
                            <span className="block text-[9px] font-extrabold text-rose-500">
                              {rec.overdue_days || daysLate(rec.due_date)}d late
                            </span>
                          )}
                        </td>
                        <td className={`${chalkTd} hidden xl:table-cell`}>
                          {rec.fine ? (
                            <>
                              <span className="font-mono text-[11px] font-bold text-slate-700">
                                Rs. {Number(rec.fine.original_amount || 0).toLocaleString()}
                              </span>
                              <span className="block text-[9px] font-bold uppercase text-slate-400">
                                {rec.fine.status}
                              </span>
                            </>
                          ) : late ? (
                            <span className="text-[10px] font-bold text-amber-600">
                              Rs. {((rec.overdue_days || daysLate(rec.due_date)) * 5).toLocaleString()} due
                            </span>
                          ) : <span className="text-xs text-slate-300">—</span>}
                        </td>
                        <td className={chalkTd}>
                          <ChalkPill tone={st.tone} emoji={st.emoji}>{rec.status}</ChalkPill>
                        </td>
                        <td className={`${chalkTd} text-right`}>
                          {canReturn ? (
                            <button onClick={() => startReturn(rec)}
                              title={`Return ${rec.book_title} from ${rec.member_name}`}
                              className="inline-flex items-center gap-1 rounded-full border border-dashed border-emerald-200 bg-emerald-50/80 px-3 py-1 text-[10px] font-extrabold text-emerald-700 transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-50 active:translate-y-0 active:scale-95">
                              📥 Return
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-300">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </ChalkTable>
          )}
        </div>
      </ChalkCard>

      {/* Who is holding what, from the rows already on screen. */}
      {borrowers.length > 0 && (
        <ChalkCard>
          <ChalkTitle emoji="👥" title="Who Has What"
            sub={`${borrowers.length} borrower${borrowers.length === 1 ? '' : 's'} on this page`} />
          <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {borrowers.map(b => (
              <button key={b.id} onClick={() => { setMemberFilter({ id: b.id, name: b.name }); setView('out'); }}
                className="group flex w-full items-center gap-3 rounded-[1.1rem] border border-dashed border-violet-200 bg-white/80 px-3 py-2 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-300 hover:bg-violet-50/60">
                <ChalkMonogram name={b.name} size="sm" tone={b.books.some(x => x.is_overdue) ? 'rose' : 'violet'} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-extrabold text-slate-700">{b.name}</p>
                  <p className="truncate text-[10px] text-slate-400">
                    {b.books.map(x => x.book_title || '—').slice(0, 2).join(' · ')}
                    {b.books.length > 2 ? ` +${b.books.length - 2}` : ''}
                  </p>
                </div>
                <ChalkPill tone={b.books.some(x => x.is_overdue) ? 'rose' : 'violet'} emoji="📚">
                  {b.books.length}
                </ChalkPill>
              </button>
            ))}
          </div>
        </ChalkCard>
      )}

      <ChalkPager compact page={page} pageSize={PAGE_SIZE} total={total}
        onPage={p => loadLedger(p)} unit="issues" />

      {/* ==================== FINE / COPY STATE ==================== */}
      {showFineModal && issue && (
        <ChalkModal emoji="💰" title="Return This Book"
          subtitle="Fine छुट्याउनुहोस्, र copy कुन अवस्थामा फर्कियो भन्नुहोस्"
          onClose={() => setShowFineModal(false)}
          footer={
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button onClick={() => setShowFineModal(false)} className={chalkBtn}>Cancel</button>
              <button onClick={handleReturn} disabled={processing} className={chalkBtnSolid}>
                {processing ? '⏳ हुँदै…'
                  : finePaymentMode === 'waive' ? '✨ Waive Fine & Return'
                    : finePaymentMode === 'skip' ? '⏭ Return, Fine Unpaid'
                      : '💰 Pay Fine & Return'}
              </button>
            </div>
          }>
          <div className="space-y-4">
            <div className="rounded-[1.4rem] border border-dashed border-violet-200 bg-violet-50/40 p-4">
              <p className="text-xs font-extrabold text-slate-700">{issue.member_name}</p>
              <p className="text-[11px] text-slate-500">{issue.book_title} · {issue.copy_accession}</p>
              {overdueDays > 0 ? (
                <p className="mt-2 text-center">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-amber-600">Overdue fine</span>
                  <span className="block font-heading text-3xl font-extrabold text-amber-700">Rs. {fineAmount}</span>
                  <span className="block text-[10px] text-amber-500">{overdueDays} day(s) × Rs. 5/day</span>
                </p>
              ) : (
                <p className="mt-2 rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/70 px-3 py-2 text-center text-[11px] font-bold text-emerald-700">
                  ✅ समयमै फर्कियो — कुनै fine छैन
                </p>
              )}
            </div>

            <div className="rounded-[1.4rem] border border-dashed border-sky-200 bg-sky-50/50 p-4">
              <Field label="The copy comes back as"
                hint="A damaged or missing copy is not put back on the shelf.">
                <div className="grid grid-cols-2 gap-2">
                  {COPY_STATES.map(opt => (
                    <button key={opt.value} onClick={() => setCopyStatus(opt.value)}
                      className={`flex items-center gap-2 rounded-2xl border border-dashed p-2.5 text-left transition-all duration-200 ${
                        copyStatus === opt.value
                          ? 'border-violet-300 bg-white shadow-sm'
                          : 'border-slate-200 bg-white/60 hover:border-violet-200'}`}>
                      <span className="text-base">{opt.icon}</span>
                      <span className="text-[11px] font-bold text-slate-700">{opt.label}</span>
                    </button>
                  ))}
                </div>
              </Field>
            </div>

            <div className="rounded-[1.4rem] border border-dashed border-amber-200 bg-amber-50/50 p-4">
              <Field label="Fine Action">
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { value: 'cash', label: 'Pay Now', icon: '💵' },
                    { value: 'waive', label: 'Waive', icon: '✨' },
                    { value: 'skip', label: 'Leave Unpaid', icon: '⏭' },
                  ].map(opt => (
                    <button key={opt.value} onClick={() => setFinePaymentMode(opt.value)}
                      className={`rounded-2xl border border-dashed p-3 text-center transition-all duration-200 ${
                        finePaymentMode === opt.value
                          ? 'border-violet-300 bg-white shadow-sm'
                          : 'border-slate-200 bg-white/60 hover:border-violet-200'}`}>
                      <span className="text-xl">{opt.icon}</span>
                      <p className="mt-1 text-[11px] font-bold text-slate-700">{opt.label}</p>
                    </button>
                  ))}
                </div>
              </Field>
              <div className="mt-3">
                <Field label="Remarks" hint="Saved on the issue for good — what happened at this counter.">
                  <input type="text" value={fineRemarks} onChange={e => setFineRemarks(e.target.value)}
                    placeholder={finePaymentMode === 'waive' ? 'Waiver को कारण…' : 'अर्को librarian लाई थाहा हुने कुरा…'}
                    className={inp} />
                </Field>
              </div>
            </div>
          </div>
        </ChalkModal>
      )}
    </div>
  );
}

/** The header badge wants a dash while the first count is still in flight. */
const loadingBadge = (n: number) => n || '—';
