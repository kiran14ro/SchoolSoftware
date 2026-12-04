import { useEffect, useMemo, useState } from 'react';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  LoadingState, EmptyState, NoticeBar, SearchInput, Badge, Money, themeInputCls,
} from '../components/CuteUI';

const theme = THEMES.sky;
const API = '/api';
const h = () => ({ Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` });
const PAGE_SIZE = 25;

/**
 * Admission-fee collections.
 *
 * A fee receipt is rarely "only admission" - it normally pays admission plus
 * exam, library, tuition, etc. The generic income ledger therefore records the
 * whole receipt under STUDENT_FEE, which left the Admission Income page empty.
 * This page reports the Admission Fee *lines* of live receipts instead, so the
 * figure is the amount actually collected for admissions and nothing else.
 */
export default function AdmissionIncomePage() {
  const { currentYear } = useActiveAcademicYear();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<any[]>([]);
  const [years, setYears] = useState<any[]>([]);
  const [session, setSession] = useState(currentYear?.id ? String(currentYear.id) : '');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (currentYear?.id) setSession(prev => (prev ? prev : String(currentYear.id)));
  }, [currentYear?.id]);

  const load = async () => {
    setLoading(true);
    try {
      const [yearRes, headRes, payRes] = await Promise.allSettled([
        fetch(`${API}/students/academic-years/`, { headers: h() }).then(r => r.json()),
        fetch(`${API}/fees/heads/?page_size=500`, { headers: h() }).then(r => r.json()),
        fetch(`${API}/payments/?page_size=500`, { headers: h() }).then(r => r.json()),
      ]);

      if (yearRes.status === 'fulfilled') setYears(yearRes.value.results || []);
      if (headRes.status !== 'fulfilled' || payRes.status !== 'fulfilled') {
        setRows([]);
        return;
      }

      // `one_time` is the account mapping for admission fee (41100). Resolving
      // it from the fee-head master avoids hard-coding an id.
      const admissionHeads = new Set<number>(
        (headRes.value.results || [])
          .filter((head: any) => head.condition === 'one_time')
          .map((head: any) => head.id),
      );

      const collected: any[] = [];
      for (const payment of (payRes.value.results || [])) {
        if (payment.is_reversed || String(payment.status || '') === 'Reversed') continue;
        const lines = (payment.items || []).filter((item: any) => admissionHeads.has(item.fee_head));
        if (!lines.length) continue;
        const amount = lines.reduce((sum: number, item: any) => sum
          + Number(item.amount || 0)
          + Number(item.advance_amount || 0)
          + Number(item.fine || 0), 0);
        if (amount <= 0) continue;
        collected.push({
          id: payment.id,
          receipt_no: payment.receipt_no || payment.payment_no,
          date_bs: payment.date_bs || '',
          date: payment.date || '',
          student: payment.student_name || '',
          admission_no: payment.student_admission || '',
          class_name: payment.class_name || '',
          section_name: payment.section_name || '',
          mode: payment.payment_mode || '',
          amount,
          academic_year: payment.academic_year,
          year_name: payment.academic_year_name || '',
        });
      }
      setRows(collected.sort((a, b) => String(b.date).localeCompare(String(a.date))));
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(r => {
      if (session && String(r.academic_year) !== session) return false;
      if (!q) return true;
      return [r.student, r.admission_no, r.receipt_no, r.class_name]
        .some(v => String(v || '').toLowerCase().includes(q));
    });
  }, [rows, session, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => { setPage(1); }, [session, search]);
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);

  const total = filtered.reduce((s, r) => s + r.amount, 0);
  const studentCount = new Set(filtered.map(r => r.admission_no || r.student)).size;

  if (loading) {
    return (
      <div className="animate-fadeIn space-y-3.5">
        <PageHeader dense theme={theme} emoji="🎓" title="Admission Income"
          subtitle="Admission fees collected through fee collection — loading…" />
        <Panel><LoadingState theme={theme} label="Reading fee receipts…" /></Panel>
      </div>
    );
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="🎓" title="Admission Income"
        subtitle="Admission fees actually collected — auto-reported from fee receipts"
        badge={{ emoji: '📆', value: years.find(y => String(y.id) === session)?.name || 'All Sessions', label: 'Session' }} />

      <NoticeBar tone="sky" emoji="💡">
        Reported from the Admission Fee line on each fee receipt. Mixed receipts are
        counted only for their admission portion, and reversed receipts are excluded.
      </NoticeBar>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={theme} emoji="💰" label="Admission Collected" value={`Rs. ${total.toLocaleString()}`} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="🧾" label="Receipts" value={filtered.length} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="👨‍🎓" label="Students" value={studentCount} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="📊" label="Session" value={session ? (years.find(y => String(y.id) === session)?.name || '—') : 'All'} tint="bg-amber-400" />
      </div>

      <Panel>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">Session</label>
            <select value={session} onChange={e => setSession(e.target.value)} className={themeInputCls(theme)}>
              <option value="">All Sessions</option>
              {years.map(y => <option key={y.id} value={String(y.id)}>{y.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wide">Search</label>
            <SearchInput value={search} onChange={setSearch} placeholder="Student, admission no or receipt…" />
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60">
          <SectionTitle emoji="📋" title="Admission Collections"
            sub={`${filtered.length} receipt${filtered.length === 1 ? '' : 's'} · Rs. ${total.toLocaleString()}`} />
        </div>
        {filtered.length === 0 ? (
          <EmptyState theme={theme} emoji="🔍" title="No admission collections"
            hint="Admission fees appear here as soon as a fee receipt that includes the Admission Fee line is collected." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Admission Income</caption>
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th className="w-10 px-2">#</Th>
                    <Th>Receipt</Th>
                    <Th>Date (BS)</Th>
                    <Th>Student</Th>
                    <Th>Adm No</Th>
                    <Th>Class</Th>
                    <Th>Mode</Th>
                    <Th className="text-right">Amount</Th>
                  </tr>
                </thead>
                <tbody>
                  {paged.map((r, i) => (
                    <Tr key={r.id} theme={theme}>
                      <td className="px-2 py-2.5 text-slate-300 font-bold text-[10px]">{(page - 1) * PAGE_SIZE + i + 1}</td>
                      <td className="px-3 py-2.5 font-bold text-slate-700 text-[11px]">{r.receipt_no}</td>
                      <td className="px-3 py-2.5 text-slate-500">{r.date_bs || '—'}</td>
                      <td className="px-3 py-2.5 font-bold text-slate-800">{r.student}</td>
                      <td className="px-3 py-2.5 text-slate-500">{r.admission_no || '—'}</td>
                      <td className="px-3 py-2.5"><Badge tone="sky">{r.class_name || '—'}{r.section_name ? `-${r.section_name}` : ''}</Badge></td>
                      <td className="px-3 py-2.5 capitalize text-slate-500">{r.mode || '—'}</td>
                      <td className="px-3 py-2.5 text-right"><Money value={r.amount} tone="emerald" strong /></td>
                    </Tr>
                  ))}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-slate-100">
                <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40">← Previous</button>
                <span className="text-[11px] font-bold text-slate-400">Page {page} of {totalPages}</span>
                <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40">Next →</button>
              </div>
            )}
          </>
        )}
      </Panel>
    </div>
  );
}
