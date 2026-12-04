import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { libraryApi, academicYears } from '../../api';
import type { BookCopy, LibraryMember, LibraryIssue } from '../../types';
import toast from 'react-hot-toast';
import NepaliDateField from '../../components/NepaliDateField';
import { adToBs, bsToAd, formatBsDisplayShort, getCurrentBsFormatted } from '../../utils/nepaliDate';
import NepaliDate from 'nepali-date-converter';
import { Field, GroupLabel } from '../../components/CuteUI';
import {
  ChalkAddButton, ChalkCard, ChalkEmpty, ChalkHeader, ChalkModal,
  ChalkModalFooter, ChalkMonogram, ChalkNotice, ChalkPager, ChalkPill,
  ChalkStat, ChalkTable, ChalkTitle, chalkBtn, chalkBtnSolid, chalkInp as inp,
  chalkRow, chalkTd, chalkTh, chalkTileSm,
} from '../../components/ChalkUI';
import { getLocalDateString } from '../../utils/nepaliDate';

interface MemberWithDetails extends LibraryMember {
  member_name: string;
  member_class: string;
  current_issues_count: number;
  overdue_count?: number;
  remaining_quota?: number;
  pending_fines_total: number;
}

interface CopyWithDetails extends BookCopy {
  book_title: string;
  author_name?: string;
  publisher_name?: string;
  category_name?: string;
  location_name?: string;
  location_display?: string;
}

const TYPE_EMOJI: Record<string, string> = {
  student: '🎒', teacher: '👩‍🏫', staff: '🧑‍💼', external: '🤝',
};

/** The member-type chips above the roll. `all` first, then the model choices. */
const MEMBER_TYPES = [
  { key: 'all', label: '🌈 Everyone' },
  { key: 'student', label: '🎒 Students' },
  { key: 'teacher', label: '👩‍🏫 Teachers' },
  { key: 'staff', label: '🧑‍💼 Staff' },
  { key: 'external', label: '🤝 External' },
];

/** Ten at a time, both lists: enough to scan down, short enough to page through. */
const MEMBER_PAGE = 10;
const COPY_PAGE = 10;

/** Mini-card edges and inks, so the counters match the pill palette. */
const MINI_EDGE: Record<string, string> = {
  sky: 'border-sky-200 bg-sky-50/80',
  emerald: 'border-emerald-200 bg-emerald-50/80',
  amber: 'border-amber-200 bg-amber-50/80',
  rose: 'border-rose-200 bg-rose-50/70',
  violet: 'border-violet-200 bg-violet-50/80',
  slate: 'border-slate-200 bg-slate-50/80',
};
const MINI_INK: Record<string, string> = {
  sky: 'text-sky-600', emerald: 'text-emerald-600', amber: 'text-amber-600',
  rose: 'text-rose-500', violet: 'text-violet-600', slate: 'text-slate-500',
};

const addDays = (adDate: string, days: number) => {
  const d = new Date(adDate);
  d.setDate(d.getDate() + days);
  return getLocalDateString(d);
};

const todayAd = () => getLocalDateString();

/**
 * A result row in the member picker.
 *
 * The list is the point of this screen: scanning is the fast path, but a
 * librarian who only has a name, a surname or an admission number needs to see
 * the candidates rather than be told "not found".
 */
function MemberPickRow({ m, onPick }: { m: MemberWithDetails; onPick: (m: MemberWithDetails) => void }) {
  const blocked = m.status !== 'active';
  const overdue = m.overdue_count || 0;
  const quota = m.remaining_quota ?? 0;
  return (
    <button type="button" onClick={() => onPick(m)}
      className={`group flex w-full items-center gap-3 rounded-[1.1rem] border border-dashed px-3 py-2 text-left transition-all duration-200 hover:-translate-y-0.5 ${
        blocked ? 'border-slate-200 bg-slate-50/60' : 'border-violet-200 bg-white/80 hover:border-violet-300 hover:bg-violet-50/60'}`}>
      <ChalkMonogram name={m.member_name} tone={blocked ? 'slate' : 'violet'} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-extrabold text-slate-700">{m.member_name}</p>
        <p className="truncate text-[10px] text-slate-400">
          {m.member_id} · {m.member_class || TYPE_EMOJI[m.member_type] || m.member_type}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
        {overdue > 0 && <ChalkPill tone="rose" emoji="⏰">{overdue} overdue</ChalkPill>}
        {Number(m.pending_fines_total) > 0 && (
          <ChalkPill tone="amber" emoji="💰">Rs. {Math.round(Number(m.pending_fines_total))}</ChalkPill>
        )}
        {blocked
          ? <ChalkPill tone="slate" emoji="⭕">{m.status}</ChalkPill>
          : <ChalkPill tone={quota > 0 ? 'emerald' : 'amber'} emoji="📚">{quota} left</ChalkPill>}
      </div>
    </button>
  );
}

/** One available copy in the book picker. */
function CopyPickRow({ c, onPick }: { c: CopyWithDetails; onPick: (c: CopyWithDetails) => void }) {
  const available = c.status === 'available';
  return (
    <button type="button" disabled={!available} onClick={() => onPick(c)}
      className={`group flex w-full items-center gap-3 rounded-[1.1rem] border border-dashed px-3 py-2 text-left transition-all duration-200 ${
        available
          ? 'border-sky-200 bg-white/80 hover:-translate-y-0.5 hover:border-sky-300 hover:bg-sky-50/60'
          : 'cursor-not-allowed border-slate-200 bg-slate-50/60'}`}>
      <span className={`${chalkTileSm} h-8 w-8 bg-gradient-to-br from-sky-100 to-violet-100 text-sm`}>📕</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-extrabold text-slate-700">{c.book_title || '—'}</p>
        <p className="truncate font-mono text-[10px] text-slate-400">
          {c.accession_number || '—'}{c.barcode ? ` · ${c.barcode}` : ''}
        </p>
      </div>
      <ChalkPill tone={available ? 'emerald' : 'amber'} emoji={available ? '✅' : '⏳'}>{c.status}</ChalkPill>
    </button>
  );
}

export default function LibraryIssuePage() {
  const navigate = useNavigate();
  const memberInputRef = useRef<HTMLInputElement>(null);

  const [memberQuery, setMemberQuery] = useState('');
  const [bookQuery, setBookQuery] = useState('');

  const [member, setMember] = useState<MemberWithDetails | null>(null);
  const [bookCopy, setBookCopy] = useState<CopyWithDetails | null>(null);

  /**
   * Both pickers are browsable lists, not empty boxes that wait for a keystroke.
   *
   * A librarian at the counter often has the person standing in front of them
   * and no card to scan, so the roll is already on screen when the page opens
   * and typing only narrows it.
   */
  const [memberList, setMemberList] = useState<MemberWithDetails[]>([]);
  const [memberTotal, setMemberTotal] = useState(0);
  const [memberType, setMemberType] = useState('all');
  const [memberPage, setMemberPage] = useState(1);
  const [copyList, setCopyList] = useState<CopyWithDetails[]>([]);
  const [copyTotal, setCopyTotal] = useState(0);
  const [copyPage, setCopyPage] = useState(1);
  const [searchingMember, setSearchingMember] = useState(false);
  const [searchingBook, setSearchingBook] = useState(false);

  const [recentIssues, setRecentIssues] = useState<LibraryIssue[]>([]);
  const [issuesPage, setIssuesPage] = useState(1);
  const [issuesTotal, setIssuesTotal] = useState(0);
  /** A failed history load is a footnote, not a toast - it used to greet the
   *  librarian every time the page opened. */
  const [historyError, setHistoryError] = useState(false);
  const issuesPageSize = 10;

  const [academicYearId, setAcademicYearId] = useState<number | ''>('');
  const [allAcademicYears, setAllAcademicYears] = useState<{ id: number; name: string }[]>([]);
  const [issueDateBs, setIssueDateBs] = useState('');
  const [dueDateBs, setDueDateBs] = useState('');
  const [loanDays, setLoanDays] = useState(14);
  const [membershipRule, setMembershipRule] = useState<any>(null);

  const [showDueDateModal, setShowDueDateModal] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [issueRemarks, setIssueRemarks] = useState('');
  const [issuing, setIssuing] = useState(false);
  const [lastIssueId, setLastIssueId] = useState<string | null>(null);

  useEffect(() => {
    memberInputRef.current?.focus();
    fetchRecentIssues(1);
    const todayBs = new NepaliDate().format('YYYY-MM-DD') || getCurrentBsFormatted();
    setIssueDateBs(todayBs);
    academicYears.list().then(res => {
      const years = (res.data.results || []) as any[];
      setAllAcademicYears(years.map((y: any) => ({ id: y.id, name: y.name })));
      // Keep is_current so the running session is selected, not just the
      // first row returned by the API (years are ordered by -start_date).
      const current = years.find((y: any) => y.is_current) || years[0];
      if (current) setAcademicYearId(current.id);
    }).catch(() => {});
  }, []);

  const fetchRecentIssues = async (pageNum: number = 1) => {
    try {
      const res = await libraryApi.issues.list({ ordering: '-created_at', page: pageNum, page_size: issuesPageSize });
      setRecentIssues(res.data.results || []);
      setIssuesTotal(res.data.count || 0);
      setIssuesPage(pageNum);
      setHistoryError(false);
    } catch {
      setRecentIssues([]);
      setIssuesTotal(0);
      setHistoryError(true);
    }
  };

  /** One shape for a member, whichever endpoint produced it. */
  const normaliseMember = (m: any): MemberWithDetails => ({
    ...m,
    member_name: m.member_name || m.external_name || 'Unnamed member',
    member_class: m.member_class || '',
    current_issues_count: m.current_issues_count ?? 0,
    overdue_count: m.overdue_count ?? 0,
    remaining_quota: m.remaining_quota ?? Math.max((m.max_books || 0) - (m.current_issues_count ?? 0), 0),
    pending_fines_total: m.pending_fines_total ?? 0,
  });

  /**
   * Load the member roll - all of it on open, narrowed by whatever is typed.
   *
   * The list endpoint searches member_id, card number, admission no, roll no and
   * every part of a student's or staff member's name, so one call covers
   * "browse the roll", "find the register" and "pick the person in front of me".
   */
  useEffect(() => {
    const q = memberQuery.trim();
    const timer = setTimeout(async () => {
      setSearchingMember(true);
      try {
        const params: Record<string, any> = { page: memberPage, page_size: MEMBER_PAGE };
        if (q) params.search = q;
        if (memberType !== 'all') params.member_type = memberType;
        const res = await libraryApi.members.list(params);
        setMemberList((res.data.results || []).map(normaliseMember));
        setMemberTotal(res.data.count || 0);
        // A filter that shrinks the roll can strand the reader past the last
        // page; step back rather than showing an empty box.
        const last = Math.max(1, Math.ceil((res.data.count || 0) / MEMBER_PAGE));
        if (memberPage > last) setMemberPage(last);
      } catch (err: any) {
        // DRF answers a page past the end with 404 "Invalid page", so step back
        // and let the effect retry on the last real page.
        if (err?.response?.status === 404 && memberPage > 1) {
          setMemberPage(memberPage - 1);
        } else {
          setMemberList([]);
          setMemberTotal(0);
        }
      } finally {
        setSearchingMember(false);
      }
    }, q ? 300 : 0);
    return () => clearTimeout(timer);
  }, [memberQuery, memberType, memberPage]);

  /** Load every copy - available or not - narrowed by title, accession or barcode. */
  useEffect(() => {
    const q = bookQuery.trim();
    const timer = setTimeout(async () => {
      setSearchingBook(true);
      try {
        const params: Record<string, any> = { page: copyPage, page_size: COPY_PAGE };
        if (q) params.search = q;
        const res = await libraryApi.bookCopies.list(params);
        setCopyList((res.data.results || []).map(c => ({ ...c, book_title: c.book_title || 'Untitled' })));
        setCopyTotal(res.data.count || 0);
        const last = Math.max(1, Math.ceil((res.data.count || 0) / COPY_PAGE));
        if (copyPage > last) setCopyPage(last);
      } catch (err: any) {
        if (err?.response?.status === 404 && copyPage > 1) {
          setCopyPage(copyPage - 1);
        } else {
          setCopyList([]);
          setCopyTotal(0);
        }
      } finally {
        setSearchingBook(false);
      }
    }, q ? 300 : 0);
    return () => clearTimeout(timer);
  }, [bookQuery, copyPage]);

  /**
   * The scanner path: an exact member_id / card number / admission number.
   *
   * A miss is not an error here - it falls back to the roll, which the debounced
   * search above has already reloaded for that same text.
   */
  const scanMember = async () => {
    const q = memberQuery.trim();
    if (!q || member) return;
    setSearchingMember(true);
    try {
      const res = await libraryApi.scanMember(q);
      pickMember(normaliseMember(res.data));
      setMemberQuery('');
    } catch {
      // Not an exact hit - the list below already shows whoever does match.
    } finally {
      setSearchingMember(false);
    }
  };

  /** Same idea for the book: exact barcode/accession first, list otherwise. */
  const scanBook = async () => {
    const q = bookQuery.trim();
    if (!q || bookCopy) return;
    setSearchingBook(true);
    try {
      const res = await libraryApi.scanBook(q);
      pickCopy(res.data as CopyWithDetails);
      setBookQuery('');
    } catch {
      // Not an exact hit - the list below already shows whoever does match.
    } finally {
      setSearchingBook(false);
    }
  };

  /** Settle on a member, and set the due date their rule implies. */
  const pickMember = (m: MemberWithDetails) => {
    const data = normaliseMember(m);
    setMember(data);
    setMemberQuery('');

    if (data.member_type) {
      libraryApi.membershipRules.list({ member_type: data.member_type, page_size: 1 })
        .then(ruleRes => {
          const rule = ruleRes.data.results?.[0] || null;
          setMembershipRule(rule);
          const days = rule?.loan_days || 14;
          setLoanDays(days);
          // Measured from the issue date on the card, not from today - those
          // can differ when a librarian backdates an issue.
          const start = bsToAd(issueDateBs) || todayAd();
          const due = addDays(start, days);
          setDueDate(due);
          setDueDateBs(adToBs(due));
        })
        .catch(() => {
          setMembershipRule(null);
          setLoanDays(14);
          const due = addDays(bsToAd(issueDateBs) || todayAd(), 14);
          setDueDate(due);
          setDueDateBs(adToBs(due));
        });
    }
  };

  const pickCopy = (c: CopyWithDetails) => {
    setBookCopy(c);
    setBookQuery('');
  };

  const clearMember = () => {
    setMember(null);
    setMemberQuery('');
    setTimeout(() => memberInputRef.current?.focus(), 50);
  };

  const clearBook = () => {
    setBookCopy(null);
    setBookQuery('');
  };

  const canIssue = !!(member && bookCopy && bookCopy.status === 'available' &&
    (member.remaining_quota ?? 0) > 0 && member.status === 'active');

  const handleIssueClick = () => {
    if (!canIssue) return;
    setIssueRemarks('');
    setShowDueDateModal(true);
  };

  const confirmIssue = async () => {
    if (!member || !bookCopy) return;
    setIssuing(true);
    try {
      // The serializer wants the model field names; `book_id`/`member_id` were
      // silently dropped, so this request could never create an issue.
      const payload: any = {
        book: bookCopy.book,
        copy: bookCopy.id,
        member: member.id,
        issue_date: bsToAd(issueDateBs) || todayAd(),
        due_date: bsToAd(dueDateBs) || dueDate,
        issue_date_bs: issueDateBs,
        due_date_bs: dueDateBs,
        remarks: issueRemarks,
      };
      if (academicYearId) payload.academic_year = Number(academicYearId);
      const res = await libraryApi.issueBook(payload);
      const issueId = res.data?.issue_id || '';
      setLastIssueId(issueId);
      toast.success(`Book issued${issueId ? ` (${issueId})` : ''} to ${member.member_name}`);
      clearMember();
      clearBook();
      setShowDueDateModal(false);
      fetchRecentIssues(1);
    } catch (err: any) {
      const d = err?.response?.data;
      const first = d && typeof d === 'object'
        ? d.detail || d.copy || d.member || d.non_field_errors?.[0] || Object.values(d).flat()[0]
        : null;
      toast.error(first || 'Failed to issue book');
    } finally {
      setIssuing(false);
    }
  };

  /** Everything standing between this member and this book. */
  const getValidationErrors = useMemo(() => {
    if (!member || !bookCopy) return [];
    const errors: string[] = [];
    if (member.status !== 'active') errors.push(`${member.member_name} is ${member.status}`);
    if (bookCopy.status !== 'available') errors.push(`Copy ${bookCopy.accession_number} is ${bookCopy.status}`);
    if ((member.remaining_quota ?? 0) <= 0) errors.push('Borrowing limit reached');
    if (member.overdue_count && member.overdue_count > 0) errors.push(`${member.overdue_count} overdue book(s) still out`);
    if (member.pending_fines_total && member.pending_fines_total > 0) errors.push(`Pending fines: Rs. ${member.pending_fines_total}`);
    return errors;
  }, [member, bookCopy]);

  /** 1 = member, 2 = book, 3 = confirm. Drives the step rail at the top. */
  const step = !member ? 1 : !bookCopy ? 2 : 3;

  return (
    <div className="chalk-canvas animate-fadeIn space-y-4 p-4 sm:p-6">

      {/* --------------------- chalk header --------------------- */}
      <ChalkHeader dense emoji="📤" title="Issue Book"
        subtitle="Pick a member, pick a book, send it home — two taps and a scan"
        badge={{ emoji: lastIssueId || '📖', value: issuesTotal || '—', label: 'Total Issues' }} />

      {/* --------------------- pastel stats --------------------- */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <ChalkStat dense emoji="📖" label="Total Issues" value={issuesTotal} tint="bg-sky-400" hint="all time" />
        <ChalkStat dense emoji="👤" label="Member" value={member ? member.member_name : 'Not picked'} tint="bg-indigo-400" hint="step 1" />
        <ChalkStat dense emoji="📚" label="Book" value={bookCopy ? bookCopy.book_title : 'Not picked'} tint="bg-violet-400" hint="step 2" />
        <ChalkStat dense emoji="⏳" label="Loan Period" value={`${membershipRule?.loan_days || loanDays}d`} tint="bg-emerald-400" hint="from the rule" />
        <ChalkStat dense emoji="✅" label="Ready to Issue" value={canIssue ? 'Yes' : 'No'} tint={canIssue ? 'bg-emerald-400' : 'bg-amber-400'} hint={canIssue ? 'go ahead' : 'pick both'} />
      </div>

      {/* --------------------- step rail --------------------- */}
      <ChalkCard>
        <div className="flex flex-wrap items-center gap-2">
          {[
            { n: 1, emoji: '🎫', label: 'Member', done: !!member },
            { n: 2, emoji: '📕', label: 'Book', done: !!bookCopy },
            { n: 3, emoji: '📤', label: 'Confirm', done: false },
          ].map(s => (
            <div key={s.n} className="flex items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 rounded-full border border-dashed px-3 py-1.5 text-[11px] font-extrabold transition-all duration-200 ${
                step === s.n
                  ? 'border-violet-300 bg-violet-300 text-white shadow-[0_10px_18px_-12px_rgba(139,92,246,0.95)]'
                  : s.done
                    ? 'border-emerald-200 bg-emerald-50/80 text-emerald-700'
                    : 'border-violet-200 bg-white/70 text-slate-400'}`}>
                {s.done && step !== s.n ? '✅' : s.emoji} {s.label}
              </span>
              {s.n < 3 && <span className="text-slate-300">›</span>}
            </div>
          ))}
          {(member || bookCopy) && (
            <button onClick={() => { clearMember(); clearBook(); }} className={`${chalkBtn} ml-auto`}>
              🧹 Start over
            </button>
          )}
        </div>
      </ChalkCard>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        {/* ==================== MEMBER ==================== */}
        <div className="space-y-4 lg:col-span-2">
          <ChalkCard>
            <ChalkTitle emoji="🎫" title="Member"
              sub={member ? member.member_id : 'Search a name, admission no, card no or scan'} />

            {member ? (
              <div className="mt-3 rounded-[1.4rem] border border-dashed border-violet-200 bg-violet-50/40 p-3.5">
                <div className="flex items-start gap-3">
                  <ChalkMonogram name={member.member_name} tone="violet" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-heading text-sm font-extrabold text-slate-700">{member.member_name}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {TYPE_EMOJI[member.member_type] || '👤'} {member.member_class || member.member_type}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-slate-400">{member.member_id}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <ChalkPill tone={member.status === 'active' ? 'emerald' : 'slate'} emoji={member.status === 'active' ? '💚' : '⭕'}>
                      {member.status}
                    </ChalkPill>
                    <button onClick={clearMember} className={`${chalkBtn} !px-2.5 !py-1`}>✕</button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    { emoji: '📤', value: member.current_issues_count, label: 'Issued', tone: 'sky' },
                    { emoji: '⏰', value: member.overdue_count ?? 0, label: 'Overdue', tone: (member.overdue_count ?? 0) > 0 ? 'rose' : 'emerald' },
                    { emoji: '💰', value: `Rs. ${Math.round(Number(member.pending_fines_total) || 0)}`, label: 'Fines', tone: Number(member.pending_fines_total) > 0 ? 'amber' : 'emerald' },
                    { emoji: '📚', value: member.remaining_quota ?? 0, label: 'Remaining', tone: (member.remaining_quota ?? 0) > 0 ? 'violet' : 'amber' },
                  ].map(s => (
                    <div key={s.label}
                      className={`rounded-[1.1rem] border border-dashed bg-white/80 p-2 text-center ${MINI_EDGE[s.tone]}`}>
                      <p className={`font-heading text-base font-extrabold leading-none ${MINI_INK[s.tone]}`}>{s.value}</p>
                      <p className="mt-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-400">{s.label}</p>
                    </div>
                  ))}
                </div>

                {membershipRule && (
                  <div className="mt-3 rounded-2xl border border-dashed border-sky-200 bg-sky-50/60 p-2.5">
                    <p className="mb-1 text-[9px] font-extrabold uppercase tracking-wider text-sky-600">📜 Membership rule</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-500">
                      <span>Loan: <b className="text-slate-700">{membershipRule.loan_days || loanDays}d</b></span>
                      <span>Grace: <b className="text-slate-700">{membershipRule.grace_period_days || 0}d</b></span>
                      <span>Fine/day: <b className="text-slate-700">Rs. {membershipRule.fine_per_day || 5}</b></span>
                    </div>
                  </div>
                )}

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Academic Year">
                    <select value={academicYearId} onChange={e => setAcademicYearId(e.target.value ? Number(e.target.value) : '')} className={inp}>
                      {allAcademicYears.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Issue Date (BS)">
                    <NepaliDateField value={issueDateBs} onChange={setIssueDateBs} showTodayButton={false} />
                  </Field>
                </div>
              </div>
            ) : (
              <>
                <div className="relative mt-3">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-300">🔍</span>
                  <input
                    ref={memberInputRef}
                    value={memberQuery}
                    onChange={e => { setMemberQuery(e.target.value); setMemberPage(1); }}
                    onKeyDown={e => e.key === 'Enter' && scanMember()}
                    placeholder="Scan a card, or type a name / admission no…"
                    className={`${inp} pl-9 font-mono text-sm`}
                  />
                  {searchingMember ? (
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-300">⏳</span>
                  ) : memberQuery ? (
                    <button onClick={() => { setMemberQuery(''); setMemberPage(1); }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs leading-none text-slate-300 transition-colors hover:text-rose-400">
                      ✕
                    </button>
                  ) : null}
                </div>

                {/* Everyone in the library, filterable by who they are. */}
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {MEMBER_TYPES.map(t => (
                    <button key={t.key} onClick={() => { setMemberType(t.key); setMemberPage(1); }}
                      className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold transition-all duration-200 ${
                        memberType === t.key
                          ? 'bg-violet-300 text-white shadow-[0_10px_18px_-12px_rgba(139,92,246,0.95)]'
                          : 'border border-dashed border-violet-200 bg-white/80 text-slate-500 hover:-translate-y-0.5 hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700'}`}>
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="mt-2 flex items-center justify-between">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {searchingMember ? 'Loading…' : `${memberTotal} member${memberTotal === 1 ? '' : 's'} on file`}
                  </p>
                  <p className="text-[10px] text-slate-400">Press <b>Enter</b> to scan exactly</p>
                </div>

                <div className="mt-2 space-y-1.5 rounded-[1.4rem] border border-dashed border-violet-200/80 bg-white/50 p-2">
                  {!searchingMember && memberList.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-amber-200 bg-amber-50/70 px-3 py-2.5 text-[10px] text-amber-700">
                      🔍 Nobody matches “{memberQuery}”. A student or staff member has to be{' '}
                      <button onClick={() => navigate('/library/members')} className="underline font-extrabold">
                        registered as a library member
                      </button>{' '}
                      before a book can be issued — an issue record points at a membership, not at the student.
                    </p>
                  ) : (
                    memberList.map(m => <MemberPickRow key={m.id} m={m} onPick={pickMember} />)
                  )}
                </div>

                <ChalkPager compact page={memberPage} pageSize={MEMBER_PAGE} total={memberTotal}
                  onPage={setMemberPage} unit="members" />
              </>
            )}
          </ChalkCard>

          {getValidationErrors.length > 0 && (
            <ChalkNotice tone="rose" emoji="⚠️">
              <span>
                <b className="font-heading">Cannot issue yet</b>
                <ul className="mt-1 space-y-0.5">
                  {getValidationErrors.map(e => <li key={e}>· {e}</li>)}
                </ul>
              </span>
            </ChalkNotice>
          )}
        </div>

        {/* ==================== BOOK ==================== */}
        <div className="space-y-4 lg:col-span-3">
          <ChalkCard>
            <ChalkTitle emoji="📕" title="Book"
              sub={bookCopy ? bookCopy.accession_number || '—' : 'Search a title, scan a barcode or type the accession no'} />

            {bookCopy ? (
              <div className="mt-3 rounded-[1.4rem] border border-dashed border-sky-200 bg-sky-50/50 p-3.5">
                <div className="flex items-start gap-3">
                  <span className="flex h-14 w-11 shrink-0 items-center justify-center rounded-xl border border-white/90 bg-gradient-to-br from-sky-100 to-violet-100 text-2xl shadow-sm">
                    📕
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-heading text-sm font-extrabold text-slate-700">{bookCopy.book_title || 'Unknown title'}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {bookCopy.author_name || bookCopy.publisher_name || '—'}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <ChalkPill tone={bookCopy.status === 'available' ? 'emerald' : 'amber'} emoji={bookCopy.status === 'available' ? '✅' : '⏳'}>
                      {bookCopy.status}
                    </ChalkPill>
                    <button onClick={clearBook} className={`${chalkBtn} !px-2.5 !py-1`}>✕</button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    { label: 'Accession #', value: bookCopy.accession_number, mono: true },
                    { label: 'Barcode', value: bookCopy.barcode, mono: true },
                    { label: 'Category', value: bookCopy.category_name, mono: false },
                    { label: 'Location', value: bookCopy.location_name || bookCopy.location_display, mono: false },
                  ].map(f => (
                    <div key={f.label}
                      className={`rounded-[1.1rem] border border-dashed bg-white/80 p-2 ${MINI_EDGE.slate}`}>
                      <p className="text-[9px] font-bold uppercase tracking-wide text-slate-400">{f.label}</p>
                      <p className={`truncate text-[11px] font-extrabold text-slate-700 ${f.mono ? 'font-mono' : ''}`}>{f.value || '—'}</p>
                    </div>
                  ))}
                </div>

                <button onClick={handleIssueClick} disabled={!canIssue} className={`${chalkBtnSolid} mt-3 w-full justify-center !py-3 !text-sm`}>
                  {canIssue ? '📤 Issue This Book' : '🔒 Pick a member first'}
                </button>
                {!canIssue && member && (
                  <p className="mt-2 text-center text-[10px] text-slate-400">
                    {bookCopy.status !== 'available'
                      ? `This copy is ${bookCopy.status} — pick an available one.`
                      : (member.remaining_quota ?? 0) <= 0
                        ? `${member.member_name} has used the full borrowing limit.`
                        : `${member.member_name} is ${member.status}.`}
                  </p>
                )}
              </div>
            ) : (
              <>
                <div className="relative mt-3">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-300">🔍</span>
                  <input
                    value={bookQuery}
                    onChange={e => { setBookQuery(e.target.value); setCopyPage(1); }}
                    onKeyDown={e => e.key === 'Enter' && scanBook()}
                    placeholder="Scan the barcode, or type a title / accession no…"
                    className={`${inp} pl-9 font-mono text-sm`}
                  />
                  {searchingBook ? (
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-300">⏳</span>
                  ) : bookQuery ? (
                    <button onClick={() => { setBookQuery(''); setCopyPage(1); }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs leading-none text-slate-300 transition-colors hover:text-rose-400">
                      ✕
                    </button>
                  ) : null}
                </div>

                <div className="mt-2 flex items-center justify-between">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {searchingBook ? 'Loading…' : `${copyTotal} cop${copyTotal === 1 ? 'y' : 'ies'} in the library`}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    <b>{copyList.filter(c => c.status === 'available').length}</b> free on this page · press <b>Enter</b> to scan
                  </p>
                </div>

                {/* The whole shelf, not just the free half: a greyed-out copy is
                    the answer to "why can't I issue this one?". */}
                <div className="mt-2 space-y-1.5 rounded-[1.4rem] border border-dashed border-sky-200/80 bg-white/50 p-2">
                  {!searchingBook && copyList.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-amber-200 bg-amber-50/70 px-3 py-2.5 text-[10px] text-amber-700">
                      🔍 No copy matches “{bookQuery}”. Copies live under{' '}
                      <button onClick={() => navigate('/library/copies')} className="underline font-extrabold">
                        Book Copies
                      </button>{' '}
                      — a book on the catalogue with no copy cannot be issued.
                    </p>
                  ) : (
                    copyList.map(c => <CopyPickRow key={c.id} c={c} onPick={pickCopy} />)
                  )}
                </div>

                <ChalkPager compact page={copyPage} pageSize={COPY_PAGE} total={copyTotal}
                  onPage={setCopyPage} unit="copies" />
              </>
            )}
          </ChalkCard>
        </div>
      </div>

      {/* ==================== RECENT ISSUES ==================== */}
      <ChalkCard>
        <ChalkTitle emoji="🗂️" title="Recent Issues"
          sub={`Showing ${recentIssues.length} of ${issuesTotal} issues`}
          right={<ChalkAddButton onClick={() => navigate('/library/return')} label="Go to Returns" />} />

        <div className="mt-3">
          {historyError ? (
            <ChalkNotice tone="amber" emoji="📭">
              Recent issues could not be loaded right now. Issuing a book still works — the list will fill
              in on the next page load.
            </ChalkNotice>
          ) : recentIssues.length === 0 ? (
            <ChalkEmpty emoji="📭" title="No issues on record yet"
              hint="Issued books appear here the moment one goes out." />
          ) : (
            <ChalkTable>
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Issue Book</caption>
                <thead className="bg-[#f3f0fe]">
                  <tr>
                    <th className={chalkTh}>Issue ID</th>
                    <th className={chalkTh}>Member</th>
                    <th className={chalkTh}>Book</th>
                    <th className={chalkTh}>Issue Date</th>
                    <th className={chalkTh}>Due Date</th>
                    <th className={chalkTh}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentIssues.map(issue => {
                    const tone = issue.status === 'returned' ? 'emerald'
                      : issue.status === 'overdue' ? 'rose'
                        : issue.status === 'lost' ? 'slate' : 'amber';
                    const emoji = issue.status === 'returned' ? '✅'
                      : issue.status === 'overdue' ? '⏰'
                        : issue.status === 'lost' ? '❓' : '📤';
                    return (
                      <tr key={issue.id} className={chalkRow}>
                        <td className={chalkTd}>
                          <span className="rounded-lg border border-dashed border-violet-200 bg-violet-50/70 px-2 py-0.5 font-mono text-[10px] font-bold text-violet-700">
                            {issue.issue_id || '—'}
                          </span>
                        </td>
                        <td className={`${chalkTd} font-extrabold text-slate-700`}>{issue.member_name || '—'}</td>
                        <td className={`${chalkTd} text-slate-500`}>{issue.book_title || '—'}</td>
                        <td className={`${chalkTd} text-slate-400`}>
                          {formatBsDisplayShort(adToBs(issue.issue_date)) || issue.issue_date?.slice(0, 10) || '—'}
                        </td>
                        <td className={`${chalkTd} text-slate-400`}>
                          {formatBsDisplayShort(adToBs(issue.due_date)) || issue.due_date?.slice(0, 10) || '—'}
                        </td>
                        <td className={chalkTd}>
                          <ChalkPill tone={tone} emoji={emoji}>{issue.status}</ChalkPill>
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

      {/* --------------------- pagination --------------------- */}
      <ChalkPager page={issuesPage} pageSize={issuesPageSize} total={issuesTotal}
        onPage={p => fetchRecentIssues(p)} unit="issues" />

      {/* ==================== CONFIRM ==================== */}
      {showDueDateModal && (
        <ChalkModal emoji="📤" title="Confirm Issue"
          subtitle="One last look before the book goes home"
          onClose={() => setShowDueDateModal(false)}
          footer={<ChalkModalFooter onCancel={() => setShowDueDateModal(false)} onSubmit={confirmIssue} saving={issuing}
            submitLabel="✅ Confirm Issue" />}>
          <div className="space-y-4">
            <div className="rounded-[1.4rem] border border-dashed border-violet-200 bg-violet-50/40 p-4">
              <GroupLabel emoji="📋">What is going out</GroupLabel>
              <div className="mt-2 space-y-1.5 text-xs">
                {[
                  { label: 'Member', value: member?.member_name },
                  { label: 'Book', value: bookCopy?.book_title },
                  { label: 'Accession #', value: bookCopy?.accession_number, mono: true },
                  { label: 'Academic Year', value: academicYearId ? allAcademicYears.find(y => y.id === academicYearId)?.name : null },
                  { label: 'Issue Date', value: formatBsDisplayShort(issueDateBs) || issueDateBs || '—' },
                  { label: 'Loan Period', value: `${membershipRule?.loan_days || loanDays} days` },
                ].filter(r => r.value).map(r => (
                  <div key={r.label} className="flex items-baseline justify-between gap-3">
                    <span className="shrink-0 text-slate-400">{r.label}</span>
                    <span className={`truncate text-right font-extrabold text-slate-700 ${r.mono ? 'font-mono' : ''}`}>{r.value}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-[1.4rem] border border-dashed border-sky-200 bg-sky-50/50 p-4">
              <GroupLabel emoji="📅">When it is due back</GroupLabel>
              <div className="mt-2.5">
                <Field label="Due Date (BS)">
                  <NepaliDateField value={dueDateBs || ''} onChange={v => { setDueDateBs(v); setDueDate(bsToAd(v)); }} />
                </Field>
              </div>
              <p className="mt-2 text-[10px] text-slate-400">
                The rule says {membershipRule?.loan_days || loanDays} days from the issue date — change it here if
                this reader needs longer, and this is the date that gets saved.
              </p>
            </div>

            <div className="rounded-[1.4rem] border border-dashed border-amber-200 bg-amber-50/50 p-4">
              <Field label="Remarks (optional)">
                <input type="text" value={issueRemarks} onChange={e => setIssueRemarks(e.target.value)}
                  placeholder="Any notes…" className={inp} />
              </Field>
            </div>
          </div>
        </ChalkModal>
      )}
    </div>
  );
}
