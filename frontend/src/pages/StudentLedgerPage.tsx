import { useEffect, useState, useMemo, Fragment } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { academicYears, students, invoices, classrooms, feeStructures } from '../api';
import { adToBs, formatBsDisplayShort, getCurrentBsDateObject, BS_MONTHS_ENGLISH } from '../utils/nepaliDate';
import NepaliDateField from '../components/NepaliDateField';
import type { SchoolProfile } from '../types';
import {
  THEMES, Theme, themeInputCls, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  Chips, SearchInput, Field, Modal, EmptyState, LoadingState, Badge, Money, NoticeBar,
} from '../components/CuteUI';

const theme: Theme = THEMES.sky;
const inputCls = themeInputCls(theme);

const API = '/api';
const h = () => ({ Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` });

const TYPE_META: Record<string, { label: string; emoji: string; cls: string }> = {
  opening: { label: 'Opening', emoji: '🌱', cls: 'bg-slate-100 text-slate-600' },
  invoice: { label: 'Fee', emoji: '🧾', cls: 'bg-sky-50 text-sky-700' },
  discount: { label: 'Discount', emoji: '🎁', cls: 'bg-emerald-50 text-emerald-700' },
  fine: { label: 'Fine', emoji: '⚠️', cls: 'bg-amber-50 text-amber-700' },
  payment: { label: 'Payment', emoji: '💰', cls: 'bg-emerald-50 text-emerald-700' },
  advance: { label: 'Advance', emoji: '⏩', cls: 'bg-teal-50 text-teal-700' },
  refund: { label: 'Refund', emoji: '↩️', cls: 'bg-rose-50 text-rose-600' },
  reversal: { label: 'Reversal', emoji: '🔄', cls: 'bg-indigo-50 text-indigo-700' },
};

const fmt = (n: number | string) => 'Rs. ' + Number(n || 0).toLocaleString('en-IN');

const DEBIT_TYPES = ['invoice', 'fine', 'opening', 'reversal'];
const CREDIT_TYPES = ['payment', 'advance'];

function InfoCell({ icon, label, value, sub }: { icon: string; label: string; value: any; sub?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-extrabold text-sky-700/70 uppercase tracking-wide flex items-center gap-1">{icon} {label}</p>
      <p className="text-xs font-bold text-slate-800 mt-0.5 truncate">{value || '-'}</p>
      {sub && <p className="text-[10px] text-slate-400 truncate">{sub}</p>}
    </div>
  );
}

export default function StudentLedgerPage() {
  const { user } = useAuth();
  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [years, setYears] = useState<any[]>([]);
  const [session, setSession] = useState<number | 'all' | ''>('');
  const [classes, setClasses] = useState<any[]>([]);
  const [filterClass, setFilterClass] = useState('');
  const [filterSection, setFilterSection] = useState('');
  const [allStudents, setAllStudents] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<number | ''>('');
  const [showModal, setShowModal] = useState(false);
  const [ledger, setLedger] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Per-student invoice coverage for this session: which students actually
  // have invoice data (ledger will be non-empty) vs "No invoices" yet.
  const [invStats, setInvStats] = useState<Record<number, { count: number; total: number; paid: number; due: number }>>({});
  const [generating, setGenerating] = useState(false);

  const [fType, setFType] = useState('');
  const [fHead, setFHead] = useState('');
  const [fMethod, setFMethod] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [dateFromBs, setDateFromBs] = useState('');
  const [dateToBs, setDateToBs] = useState('');
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [yearsRes, classesRes, schoolRes] = await Promise.all([
          academicYears.list(),
          classrooms.list({ page_size: 500 }).catch(() => ({ data: { results: [] } })),
          fetch(`${API}/school/school-profile/1/`, { headers: h() }).then(r => r.json()).catch(() => null),
        ]);
        const y = yearsRes.data.results || [];
        setYears(y);
        const current = y.find((yy: any) => yy.is_current);
        setSession(current?.id ?? (y[0]?.id ?? ''));
        setClasses(classesRes.data.results || []);
        setSchool(schoolRes);
      } catch {
        setSchool(null);
      }
    })();
  }, []);

  useEffect(() => {
    if (!session) return;
    students.list({ page_size: 500, academic_year: session === 'all' ? undefined : session })
      .then(r => setAllStudents(r.data.results || []))
      .catch(() => setAllStudents([]));
    // Invoice coverage map for the session (skip when "All Sessions").
    if (session === 'all') { setInvStats({}); return; }
    invoices.list({ academic_year: session, page_size: 500 })
      .then(r => {
        const map: Record<number, { count: number; total: number; paid: number; due: number }> = {};
        for (const inv of (r.data.results || [])) {
          const sid = Number((inv as any).student);
          if (!sid) continue;
          const total = Number((inv as any).total_amount || 0);
          const paid = Number((inv as any).amount_paid || 0);
          // `balance` is the invoice's authoritative due after discount, fine
          // and refunds. total - paid would report a fake dues for a paid
          // invoice that had a concession or a late fine.
          const due = (inv as any).balance !== undefined && (inv as any).balance !== null
            ? Math.max(Number((inv as any).balance), 0)
            : Math.max(total - paid, 0);
          const cur = map[sid] || { count: 0, total: 0, paid: 0, due: 0 };
          cur.count += 1; cur.total += total; cur.paid += paid; cur.due += due;
          map[sid] = cur;
        }
        setInvStats(map);
      })
      .catch(() => setInvStats({}));
  }, [session]);

  const sections = useMemo(() => {
    const set = new Set<string>();
    allStudents.forEach((s: any) => { if (s.section_name) set.add(s.section_name); });
    return [...set].sort();
  }, [allStudents]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allStudents.filter((s: any) => {
      if (filterClass && String(s.current_class) !== filterClass) return false;
      if (filterSection && s.section_name !== filterSection) return false;
      if (q) {
        const hay = `${s.full_name || ''} ${s.admission_no || ''} ${s.roll_no || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allStudents, filterClass, filterSection, search]);

  useEffect(() => {
    if (!selectedStudentId || !session) { setLedger(null); return; }
    let cancelled = false;
    setLoading(true);
    setError('');
    invoices.studentLedger({ student: selectedStudentId, academic_year: session })
      .then((res: any) => { if (!cancelled) setLedger(res.data ?? res); })
      .catch(() => { if (!cancelled) { setLedger(null); setError('Could not load the ledger. Try again.'); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [selectedStudentId, session]);

  const entries: any[] = ledger?.entries || [];
  const summary: any = ledger?.summary || {};
  const student = ledger?.student || null;
  const bsDate = (e: any) => (e?.date_bs || adToBs(e?.date)) || '';
  const bsDisplay = (e: any) => formatBsDisplayShort(bsDate(e));

  const headOptions = useMemo(() => [...new Set(entries.map(e => e.fee_head_name).filter(Boolean))] as string[], [entries]);
  const methodOptions = useMemo(() => [...new Set(entries.map(e => e.payment_mode_display).filter(Boolean))] as string[], [entries]);

  const filteredEntries = useMemo(() => {
    return entries.filter(e => {
      if (fType && e.type !== fType) return false;
      if (fHead && e.fee_head_name !== fHead) return false;
      if (fMethod && e.payment_mode_display !== fMethod) return false;
      if (dateFrom && e.date && e.date < dateFrom) return false;
      if (dateTo && e.date && e.date > dateTo) return false;
      return true;
    });
  }, [entries, fType, fHead, fMethod, dateFrom, dateTo]);

  const totals = useMemo(() => {
    const t = { debit: 0, discount: 0, credit: 0, refund: 0 };
    for (const e of filteredEntries) {
      if (DEBIT_TYPES.includes(e.type)) t.debit += Number(e.debit) || 0;
      if (e.type === 'discount') t.discount += Number(e.credit) || 0;
      if (CREDIT_TYPES.includes(e.type)) t.credit += Number(e.credit) || 0;
      if (e.type === 'refund') t.refund += Number(e.debit) || 0;
    }
    return t;
  }, [filteredEntries]);

  const resetFilters = () => { setFType(''); setFHead(''); setFMethod(''); setDateFrom(''); setDateTo(''); setDateFromBs(''); setDateToBs(''); setExpandedIdx(null); };

  // Students in the current list with no invoices yet (empty ledger).
  const missingStudents = useMemo(
    () => filteredStudents.filter((s: any) => !invStats[s.id]),
    [filteredStudents, invStats]
  );

  // Session-wide money coverage (drives the header stat cards).
  const coverage = useMemo(() => {
    const rows = Object.values(invStats);
    return {
      covered: rows.length,
      total: rows.reduce((s, r) => s + r.total, 0),
      paid: rows.reduce((s, r) => s + r.paid, 0),
      due: rows.reduce((s, r) => s + r.due, 0),
    };
  }, [invStats]);

  // Generate invoices (Baisakh → running month, class fee structure) for
  // students that have none yet, so their ledger gets data.
  const generateMissing = async (onlyIds?: number[]) => {
    if (session === 'all' || !session) { toast.error('Select a session first'); return; }
    const targets = onlyIds && onlyIds.length > 0
      ? allStudents.filter((s: any) => onlyIds.includes(s.id))
      : missingStudents;
    if (targets.length === 0) { toast.success('All listed students already have invoices'); return; }
    let bsMonthIdx = 4;
    try { bsMonthIdx = getCurrentBsDateObject().month; } catch {}
    const months = BS_MONTHS_ENGLISH.slice(0, bsMonthIdx + 1);
    const monthLabel = `${BS_MONTHS_ENGLISH[0]}–${BS_MONTHS_ENGLISH[bsMonthIdx]}`;
    if (!confirm(`${targets.length} student(s) lai invoice generate garne?\nMonths: ${monthLabel}\nClass fee structure anusar. Continue?`)) return;
    setGenerating(true);
    try {
      const byClass = new Map<number, any[]>();
      for (const s of targets) {
        const cid = Number(s.current_class);
        if (!cid) continue;
        if (!byClass.has(cid)) byClass.set(cid, []);
        byClass.get(cid)!.push(s);
      }
      const today = new Date();
      const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      let done = 0;
      const skipped: string[] = [];
      for (const [cid, list] of byClass) {
        const structsRes = await feeStructures.list({ class_room: cid, academic_year: session });
        const feeHeadIds = [...new Set(((structsRes.data.results || []) as any[]).map((s: any) => s.fee_head))];
        if (feeHeadIds.length === 0) { skipped.push(list[0]?.class_room_name || `Class ${cid}`); continue; }
        await invoices.generate({
          student_ids: list.map((s: any) => s.id),
          academic_year: session,
          fee_head_ids: feeHeadIds,
          issue_date: iso,
          due_date: iso,
          months,
        });
        done += list.length;
      }
      toast.success(done > 0 ? `${done} student(s) ko invoice generate bhayo` : 'No invoices generated');
      if (skipped.length > 0) toast.error(`Fee structure nabhako class: ${skipped.join(', ')}`);
      // Refresh coverage + open ledger if one was selected.
      const invRes = await invoices.list({ academic_year: session, page_size: 500 });
      const map: Record<number, { count: number; total: number; paid: number; due: number }> = {};
      for (const inv of (invRes.data.results || [])) {
        const sid = Number((inv as any).student);
        if (!sid) continue;
        const total = Number((inv as any).total_amount || 0);
        const paid = Number((inv as any).amount_paid || 0);
        const cur = map[sid] || { count: 0, total: 0, paid: 0, due: 0 };
        cur.count += 1; cur.total += total; cur.paid += paid; cur.due += Math.max(total - paid, 0);
        map[sid] = cur;
      }
      setInvStats(map);
      if (selectedStudentId) {
        try {
          const res: any = await invoices.studentLedger({ student: selectedStudentId, academic_year: session });
          setLedger(res.data ?? res);
        } catch {}
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const exportRows = () => {
    const rows: any[][] = [
      [school?.name || 'School'],
      ['Student Fee Ledger'],
      [],
      ['Student', student?.full_name, 'Admission No', student?.admission_no],
      ['Class', `${student?.class_name || ''} ${student?.section_name || ''}`.trim(), 'Roll No', student?.roll_no],
      ['Guardian', student?.guardian_name, 'Phone', student?.phone],
      ['Session', ledger?.academic_year_name, 'Period (BS)', `${ledger?.session_start_bs || ''} - ${ledger?.session_end_bs || ''}`],
      [],
      ['SN', 'Date (BS)', 'Date (AD)', 'Fee Head', 'Type', 'Particulars', 'Reference', 'Debit', 'Discount', 'Credit', 'Refund', 'Balance'],
      ...filteredEntries.map((e, i) => [
        i + 1, bsDate(e), e.date, e.fee_head_name, TYPE_META[e.type]?.label || e.type, e.description, e.ref,
        DEBIT_TYPES.includes(e.type) ? Number(e.debit) || '' : '',
        e.type === 'discount' ? Number(e.credit) || '' : '',
        CREDIT_TYPES.includes(e.type) ? Number(e.credit) || '' : '',
        e.type === 'refund' ? Number(e.debit) || '' : '',
        Number(e.balance),
      ]),
      [],
      ['Total Fee (Year)', Number(summary.charged) || 0],
      ['Discount', Number(summary.discount) || 0],
      ['Net Payable', Number(summary.net_payable) || 0],
      ['Total Paid', Number(summary.paid) || 0],
      ['Refund', Number(summary.refunded) || 0],
      ['Balance Due (as of ' + (summary.current_bs_month || '') + ')', Number(summary.grand_due) || 0],
    ];
    return rows;
  };

  const handleExportExcel = () => {
    if (!student) return;
    import('xlsx').then(XLSX => {
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet(exportRows());
      XLSX.utils.book_append_sheet(wb, ws, 'Student Ledger');
      XLSX.writeFile(wb, `student_ledger_${student.full_name.replace(/\s+/g, '_')}_${new Date().toLocaleDateString('en-CA')}.xlsx`);
    });
  };

  const handleExportCSV = () => {
    if (!student) return;
    const esc = (v: any) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const lines = exportRows().map(r => r.map(esc).join(','));
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `student_ledger_${student.full_name.replace(/\s+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    if (!student || entries.length === 0) return;
    const rows = filteredEntries.map((e, i) =>
      `<tr>
        <td style="padding:4px 6px;border-bottom:1px solid #e5e7eb;font-size:10px;color:#6b7280;">${i + 1}</td>
        <td style="padding:4px 6px;border-bottom:1px solid #e5e7eb;font-size:10px;color:#1f2937;white-space:nowrap;">${bsDisplay(e) || '-'}</td>
        <td style="padding:4px 6px;border-bottom:1px solid #e5e7eb;font-size:10px;color:#374151;">${e.fee_head_name || '-'}</td>
        <td style="padding:4px 6px;border-bottom:1px solid #e5e7eb;font-size:10px;color:#6b7280;">${TYPE_META[e.type]?.label || e.type} · ${e.description || ''}</td>
        <td style="padding:4px 6px;border-bottom:1px solid #e5e7eb;font-size:10px;color:#6b7280;">${e.ref || '-'}</td>
        <td style="padding:4px 6px;border-bottom:1px solid #e5e7eb;text-align:right;font-size:10px;color:#1f2937;">${DEBIT_TYPES.includes(e.type) && Number(e.debit) ? Number(e.debit).toLocaleString('en-IN') : ''}</td>
        <td style="padding:4px 6px;border-bottom:1px solid #e5e7eb;text-align:right;font-size:10px;color:#047857;">${e.type === 'discount' && Number(e.credit) ? Number(e.credit).toLocaleString('en-IN') : ''}</td>
        <td style="padding:4px 6px;border-bottom:1px solid #e5e7eb;text-align:right;font-size:10px;color:#047857;">${CREDIT_TYPES.includes(e.type) && Number(e.credit) ? Number(e.credit).toLocaleString('en-IN') : ''}</td>
        <td style="padding:4px 6px;border-bottom:1px solid #e5e7eb;text-align:right;font-size:10px;color:#b91c1c;">${e.type === 'refund' && Number(e.debit) ? Number(e.debit).toLocaleString('en-IN') : ''}</td>
        <td style="padding:4px 6px;border-bottom:1px solid #e5e7eb;text-align:right;font-size:10px;font-weight:700;color:#1e3a8a;">${Number(e.balance).toLocaleString('en-IN')}</td>
      </tr>`
    ).join('');
    const html = `<!DOCTYPE html><html><head><title>Ledger - ${student.full_name}</title>
      <style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Segoe UI',Arial,sans-serif;background:#f8fafc;padding:16px}
      .c{max-width:1150px;margin:0 auto;background:white;border:2px solid #1e3a8a;border-radius:8px;overflow:hidden}
      .hd{background:linear-gradient(135deg,#1e3a8a,#2563eb);color:white;padding:14px 16px;text-align:center}
      .hd h1{font-size:16px;font-weight:800}.hd p{font-size:10px;opacity:0.85}
      .info{padding:10px 16px;border-bottom:1px solid #e5e7eb;display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
      .info .l{font-size:8px;color:#9ca3af;text-transform:uppercase;font-weight:600}.info .v{font-size:11px;font-weight:700;color:#1f2937}
      table{width:100%;border-collapse:collapse}
      th{background:#f8fafc;padding:5px 6px;text-align:left;font-size:9px;font-weight:700;color:#9ca3af;text-transform:uppercase;border-bottom:2px solid #e5e7eb}
      th.r{text-align:right}
      .sum{padding:10px 16px;background:#f8fafc;display:flex;justify-content:space-between;border-top:2px solid #e5e7eb}
      .sum .n{font-size:15px;font-weight:800;color:#1e3a8a}.sum .lb{font-size:8px;color:#9ca3af;text-transform:uppercase}
      @media print{body{background:white;padding:0}.c{border:2px solid #000}}</style></head><body>
      <div class="c">
        <div class="hd"><h1>${school?.name || 'School'}</h1><p>Student Fee Ledger · ${ledger.academic_year_name || ''}</p></div>
        <div class="info">
          <div><div class="l">Student</div><div class="v">${student.full_name}</div></div>
          <div><div class="l">Class / Section</div><div class="v">${student.class_name || '-'} ${student.section_name || ''}</div></div>
          <div><div class="l">Admission No</div><div class="v">${student.admission_no || '-'}</div></div>
          <div><div class="l">Roll No</div><div class="v">${student.roll_no || '-'}</div></div>
          <div><div class="l">Guardian</div><div class="v">${student.guardian_name || '-'}</div></div>
          <div><div class="l">Phone</div><div class="v">${student.phone || '-'}</div></div>
          <div><div class="l">Session</div><div class="v">${ledger.academic_year_name || '-'}</div></div>
          <div><div class="l">Period (BS)</div><div class="v">${ledger.session_start_bs || ''} - ${ledger.session_end_bs || ''}</div></div>
        </div>
        <table><thead><tr><th>#</th><th>Date</th><th>Fee Head</th><th>Particulars</th><th>Ref</th><th class="r">Debit</th><th class="r">Disc</th><th class="r">Credit</th><th class="r">Refund</th><th class="r">Balance</th></tr></thead>
        <tbody>${rows}</tbody></table>
        <div class="sum">
          <div><div class="n">${filteredEntries.length}</div><div class="lb">Transactions</div></div>
          <div><div class="n" style="color:#1f2937">${Number(summary.charged || 0).toLocaleString('en-IN')}</div><div class="lb">Total Fee</div></div>
          <div><div class="n" style="color:#047857">${Number(summary.paid || 0).toLocaleString('en-IN')}</div><div class="lb">Total Paid</div></div>
          <div><div class="n" style="color:#1e3a8a">${Number(summary.grand_due || 0).toLocaleString('en-IN')}</div><div class="lb">Due Now (${summary.current_bs_month || ''})</div></div>
        </div>
      </div></body></html>`;
    const w = window.open('', '_blank', 'width=1200,height=700');
    if (w) { w.document.write(html); w.document.close(); }
  };

  if (!session) return (
    <div className="animate-fadeIn">
      <LoadingState theme={theme} label="Loading ledger sessions…" />
    </div>
  );

  const sortedClasses = [...classes].sort((a: any, b: any) => (a.order || 0) - (b.order || 0));
  const typeChips = [
    { key: '', label: '🌈 All Types' },
    ...Object.keys(TYPE_META).map(t => ({ key: t, label: `${TYPE_META[t].emoji} ${TYPE_META[t].label}` })),
  ];
  const canGenerateForStudent = entries.length === 0 && session !== 'all' && !!selectedStudentId;

  // ============ JSX ============
  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={theme} emoji="📒" title={school?.name || 'Student Fee Ledger'}
        subtitle="Complete fee statement — fee, discount, payment, refund & running balance"
        badge={{ emoji: '🧑‍💼', value: user?.full_name || 'Accountant', label: 'Accountant' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="👨‍🎓" label="Students In View" value={filteredStudents.length}
          tint="bg-sky-400" hint={`${allStudents.length} in session`} />
        <StatCard dense theme={theme} emoji="🧾" label="With Invoices" value={session === 'all' ? '—' : coverage.covered}
          tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="🌱" label="No Invoices Yet" value={session === 'all' ? '—' : missingStudents.length}
          tint="bg-amber-400" />
        <StatCard dense theme={theme} emoji="💰" label="Invoiced" value={session === 'all' ? '—' : fmt(coverage.total)} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="⚠️" label="Total Due" value={session === 'all' ? '—' : fmt(coverage.due)} tint="bg-rose-400" />
      </div>

      {session !== 'all' && missingStudents.length > 0 && (
        <NoticeBar tone="amber" emoji="📄">
          {missingStudents.length} student{missingStudents.length === 1 ? '' : 's'} in view {missingStudents.length === 1 ? 'has' : 'have'} no invoices for this session yet — generate to open {missingStudents.length === 1 ? 'its' : 'their'} ledger 🌱
        </NoticeBar>
      )}

      {/* Filters */}
      <Panel className="p-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Field label="📅 Session">
            <select value={session} onChange={e => { const v = e.target.value; setSession(v === 'all' ? 'all' : Number(v)); setSelectedStudentId(''); setLedger(null); setShowModal(false); resetFilters(); }}
              className={inputCls}>
              <option value="all">All Sessions</option>
              {years.map((y: any) => (
                <option key={y.id} value={y.id}>{y.name}{y.is_current ? ' (Current)' : ''}</option>
              ))}
            </select>
          </Field>
          <Field label="🏫 Class">
            <select value={filterClass} onChange={e => setFilterClass(e.target.value)} className={inputCls}>
              <option value="">All Classes</option>
              {sortedClasses.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="🧩 Section">
            <select value={filterSection} onChange={e => setFilterSection(e.target.value)} className={inputCls}>
              <option value="">All Sections</option>
              {sections.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="🔍 Search Student">
            <SearchInput value={search} onChange={setSearch} placeholder="Name, admission no or roll…" />
          </Field>
        </div>
      </Panel>

      {/* Students list */}
      <div className="space-y-3">
        <SectionTitle emoji="👨‍🎓" title="Students"
          sub={`${filteredStudents.length} of ${allStudents.length} in view${session !== 'all' ? ` · ${coverage.covered} with invoices · ${missingStudents.length} missing` : ''}`}
          right={session !== 'all' && missingStudents.length > 0 ? (
            <button onClick={() => generateMissing()} disabled={generating}
              className="px-4 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all duration-200 flex items-center gap-2 disabled:opacity-50 disabled:hover:scale-100">
              <span className="text-base leading-none">{generating ? '⏳' : '📄'}</span>
              {generating ? 'Generating…' : `Generate ${missingStudents.length} missing invoice${missingStudents.length !== 1 ? 's' : ''}`}
            </button>
          ) : undefined} />

        <Panel>
          {!filteredStudents.length ? (
            <EmptyState theme={theme} emoji="👨‍🎓" title="No students found"
              hint="Try another session, class or section — or clear the search box to see everyone again." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <Th className="w-10">#</Th>
                    <Th>Adm No</Th>
                    <Th className="hidden xl:table-cell">Roll</Th>
                    <Th>Student</Th>
                    <Th>Class</Th>
                    <Th className="hidden lg:table-cell">Section</Th>
                    <Th align="right">Due</Th>
                    <Th align="right">Ledger</Th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.map((s: any, i) => (
                    <Tr key={s.id} theme={theme}
                      onClick={() => { setSelectedStudentId(s.id); setShowModal(true); setExpandedIdx(null); }}>
                      <td className="px-3 py-2.5 text-[11px] text-slate-400">{i + 1}</td>
                      <td className="px-3 py-2.5">
                        <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600">{s.admission_no || '-'}</span>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 hidden xl:table-cell">{s.roll_no || '-'}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 text-sky-700 flex items-center justify-center text-xs font-bold shrink-0">{s.full_name?.charAt(0)}</span>
                          <span className="text-xs font-bold text-slate-700 truncate">{s.full_name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5"><Badge tone="indigo">🏫 {s.class_room_name || '-'}</Badge></td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 hidden lg:table-cell">{s.section_name || '-'}</td>
                      <td className="px-3 py-2.5 text-right">
                        {session === 'all' ? (
                          <span className="text-xs text-slate-300">—</span>
                        ) : invStats[s.id] ? (
                          <Money value={invStats[s.id].due} tone={invStats[s.id].due > 0 ? 'rose' : 'emerald'} strong />
                        ) : (
                          <Badge tone="slate">No invoices</Badge>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <span className={`inline-block text-[11px] font-bold px-2.5 py-1 rounded-xl transition ${selectedStudentId === s.id
                          ? 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-md shadow-sky-200/50'
                          : 'bg-sky-50 text-sky-600'}`}>
                          {selectedStudentId === s.id ? 'Viewing…' : '👁 View Ledger'}
                        </span>
                      </td>
                    </Tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      {/* Ledger Modal */}
      {showModal && selectedStudentId && (
        <Modal wide theme={theme} emoji="📒"
          title={`${student?.full_name || 'Student'} — Fee Ledger`}
          subtitle={`${student?.admission_no || '-'} · ${student?.class_name || '-'} ${student?.section_name ? `- ${student.section_name}` : ''} · ${ledger?.academic_year_name || ''}`}
          onClose={() => setShowModal(false)}
          footer={
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {student && entries.length > 0 && (
                  <>
                    <button onClick={handlePrint}
                      className="px-3 py-2 text-xs font-bold bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl shadow-md shadow-sky-200/50 hover:shadow-lg hover:scale-105 transition-all flex items-center gap-1.5">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>
                      🖨️ Print
                    </button>
                    <button onClick={handleExportExcel}
                      className="px-3 py-2 text-xs font-bold bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-xl shadow-md shadow-emerald-200/50 hover:shadow-lg hover:scale-105 transition-all">📗 Excel</button>
                    <button onClick={handleExportCSV}
                      className="px-3 py-2 text-xs font-bold bg-gradient-to-r from-cyan-500 to-sky-500 text-white rounded-xl shadow-md shadow-cyan-200/50 hover:shadow-lg hover:scale-105 transition-all">📄 CSV</button>
                  </>
                )}
              </div>
              <button onClick={() => setShowModal(false)}
                className="px-5 py-2 text-sm font-bold bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl shadow-lg shadow-sky-200/50 hover:shadow-xl transition-all">Close</button>
            </div>
          }>
          {loading && <LoadingState theme={theme} label="Loading ledger…" />}

          {!loading && error && (
            <NoticeBar tone="rose" emoji="⚠️">{error}</NoticeBar>
          )}

          {!loading && !error && ledger && (
            <div className="space-y-3.5">
              {/* Student info */}
              <div className="rounded-2xl bg-gradient-to-r from-sky-50 to-indigo-50 border border-sky-100 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <InfoCell icon="👨‍🎓" label="Student" value={student?.full_name} sub={`Roll ${student?.roll_no || '-'}`} />
                <InfoCell icon="🏫" label="Class / Section" value={`${student?.class_name || '-'} ${student?.section_name ? `- ${student.section_name}` : ''}`} sub={`Adm: ${student?.admission_no || '-'}`} />
                <InfoCell icon="👨‍👩‍👧" label="Guardian" value={student?.guardian_name} sub={student?.phone || undefined} />
                <InfoCell icon="📅" label="Session / Period" value={ledger?.academic_year_name} sub={`${ledger?.session_start_bs || ''} → ${ledger?.session_end_bs || ''}`} />
              </div>

              {/* Summary cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <StatCard dense theme={theme} emoji="🧾" label="Total Fee (Year)" value={fmt(summary.charged)} tint="bg-sky-400" />
                <StatCard dense theme={theme} emoji="🎁" label="Discount" value={fmt(summary.discount)} tint="bg-emerald-400" />
                <StatCard dense theme={theme} emoji="💵" label="Net Payable" value={fmt(summary.net_payable)} tint="bg-indigo-400" />
                <StatCard dense theme={theme} emoji="💰" label="Total Paid" value={fmt(summary.paid)} tint="bg-emerald-400" />
                <StatCard dense theme={theme} emoji="↩️" label="Refund" value={fmt(summary.refunded)} tint="bg-rose-400" />
                <StatCard dense theme={theme} emoji="⚠️" label="Balance Due" value={fmt(summary.grand_due)} tint="bg-rose-400"
                  hint={summary.current_bs_month ? `as of ${summary.current_bs_month}` : undefined} />
                <StatCard dense theme={theme} emoji="🌱" label="Opening Balance" value={fmt(summary.opening)} tint="bg-indigo-400" />
                <StatCard dense theme={theme} emoji="⚠️" label="Fine" value={fmt(summary.fine)} tint="bg-amber-400" />
                <StatCard dense theme={theme} emoji="📉" label="Outstanding (Year)" value={fmt(summary.closing_balance)} tint="bg-rose-400" />
                <StatCard dense theme={theme} emoji="🔄" label="Reversed" value={fmt(summary.reversed)} tint="bg-violet-400" />
              </div>

              {/* Ledger filters */}
              <div className="rounded-2xl bg-white/80 border border-slate-100 p-3 space-y-2.5">
                <Chips theme={theme} value={fType} onChange={setFType} items={typeChips} />
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 items-end">
                  <Field label="Fee Head">
                    <select value={fHead} onChange={e => setFHead(e.target.value)} className={inputCls}>
                      <option value="">All Fee Heads</option>
                      {headOptions.map(hd => <option key={hd} value={hd}>{hd}</option>)}
                    </select>
                  </Field>
                  <Field label="Payment Method">
                    <select value={fMethod} onChange={e => setFMethod(e.target.value)} className={inputCls}>
                      <option value="">All Methods</option>
                      {methodOptions.map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </Field>
                  <NepaliDateField label="From" value={dateFromBs} onChange={v => setDateFromBs(v)} onAdChange={v => setDateFrom(v)} />
                  <NepaliDateField label="To" value={dateToBs} onChange={v => setDateToBs(v)} onAdChange={v => setDateTo(v)} />
                  <button onClick={resetFilters}
                    className="px-3 py-2.5 rounded-xl text-[11px] font-bold text-slate-500 bg-slate-100 hover:bg-slate-200 transition">✖ Clear Filters</button>
                </div>
              </div>

              {/* Ledger table */}
              <Panel>
                <div className="flex items-center justify-between flex-wrap gap-2 px-4 py-2.5 border-b border-slate-100 bg-slate-50/60">
                  <h3 className="text-xs font-bold text-slate-700 font-heading flex items-center gap-2">
                    📒 Transaction History
                    <span className="text-[10px] font-bold text-sky-600 bg-sky-50 px-2 py-0.5 rounded-full">{filteredEntries.length} of {entries.length}</span>
                  </h3>
                  <span className="text-[10px] text-slate-400">
                    Debit: {fmt(totals.debit)} · Disc: {fmt(totals.discount)} · Credit: {fmt(totals.credit)} · Refund: {fmt(totals.refund)}
                  </span>
                </div>
                {filteredEntries.length === 0 ? (
                  <>
                    <EmptyState theme={theme} emoji="📒"
                      title={entries.length === 0 ? 'No ledger data for this student yet' : 'No transactions match the filters'}
                      hint={entries.length === 0
                        ? 'Invoices generate bhayeko chhaina — generate garepachi fee, payment, balance sabai dekhincha.'
                        : 'Try clearing a filter or widening the date range to see the entries again.'} />
                    {canGenerateForStudent && (
                      <div className="flex justify-center pb-5">
                        <button onClick={() => generateMissing([Number(selectedStudentId)])} disabled={generating}
                          className="px-4 py-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-xs font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 transition-all disabled:opacity-50">
                          {generating ? '⏳ Generating…' : '📄 Generate invoices for this student'}
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="border-b border-slate-100 bg-slate-50/60">
                        <tr>
                          <Th className="w-8 px-2">#</Th>
                          <Th className="px-2">Date</Th>
                          <Th className="px-2 hidden xl:table-cell">Fee Head</Th>
                          <Th className="px-2">Particulars</Th>
                          <Th className="px-2 hidden 2xl:table-cell">Ref</Th>
                          <Th className="px-2" align="right">Debit</Th>
                          <Th className="px-2 hidden 2xl:table-cell" align="right">Discount</Th>
                          <Th className="px-2" align="right">Credit</Th>
                          <Th className="px-2 hidden 2xl:table-cell" align="right">Refund</Th>
                          <Th className="px-2" align="right">Balance</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredEntries.map((e, i) => {
                          const meta = TYPE_META[e.type] || { label: e.type, emoji: '•', cls: 'bg-slate-100 text-slate-600' };
                          const expanded = expandedIdx === i;
                          return (
                            <Fragment key={i}>
                              <Tr theme={theme} onClick={() => setExpandedIdx(expanded ? null : i)}>
                                <td className="px-2 py-2 text-[10px] text-slate-400">{i + 1}</td>
                                <td className="px-2 py-2 text-[11px] text-slate-600 whitespace-nowrap font-semibold">{bsDisplay(e)}</td>
                                <td className="px-2 py-2 hidden xl:table-cell">
                                  {e.fee_head_name
                                    ? <span className="text-[10px] font-semibold text-slate-600">{e.fee_head_name}</span>
                                    : <span className="text-[10px] text-slate-300">—</span>}
                                </td>
                                <td className="px-2 py-2">
                                  <div className="flex items-center gap-2">
                                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${meta.cls}`}>{meta.emoji} {meta.label}</span>
                                    <span className="text-[11px] text-slate-700 truncate">{e.description}</span>
                                  </div>
                                </td>
                                <td className="px-2 py-2 hidden 2xl:table-cell">
                                  {e.ref
                                    ? <span className="font-mono text-[10px] font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-lg whitespace-nowrap">{e.ref}</span>
                                    : <span className="text-[10px] text-slate-300">—</span>}
                                </td>
                                <td className="px-2 py-2 text-right">
                                  {DEBIT_TYPES.includes(e.type) && Number(e.debit)
                                    ? <Money value={e.debit} strong />
                                    : <span className="text-[10px] text-slate-300">—</span>}
                                </td>
                                <td className="px-2 py-2 text-right hidden 2xl:table-cell">
                                  {e.type === 'discount' && Number(e.credit)
                                    ? <Money value={e.credit} tone="emerald" />
                                    : <span className="text-[10px] text-slate-300">—</span>}
                                </td>
                                <td className="px-2 py-2 text-right">
                                  {CREDIT_TYPES.includes(e.type) && Number(e.credit)
                                    ? <Money value={e.credit} tone="emerald" strong />
                                    : <span className="text-[10px] text-slate-300">—</span>}
                                </td>
                                <td className="px-2 py-2 text-right hidden 2xl:table-cell">
                                  {e.type === 'refund' && Number(e.debit)
                                    ? <Money value={e.debit} tone="rose" />
                                    : <span className="text-[10px] text-slate-300">—</span>}
                                </td>
                                <td className="px-2 py-2 text-right"><Money value={e.balance} tone="slate" strong /></td>
                              </Tr>
                              {expanded && (
                                <tr className="bg-sky-50/40 border-b border-slate-100">
                                  <td colSpan={10} className="px-4 py-3">
                                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-[11px]">
                                      {e.payment_mode_display && <InfoCell icon="💳" label="Method" value={e.payment_mode_display} />}
                                      {e.receipt_no && <InfoCell icon="🧾" label="Receipt No" value={e.receipt_no} />}
                                      {e.received_by && <InfoCell icon="👤" label="Collected By" value={e.received_by} />}
                                      {e.transaction_id && <InfoCell icon="🔗" label="Transaction ID" value={e.transaction_id} />}
                                      {e.remarks && <InfoCell icon="📝" label="Remarks" value={e.remarks} />}
                                      {e.refund_mode_display && <InfoCell icon="↩️" label="Refund Mode" value={e.refund_mode_display} />}
                                      {e.reason && <InfoCell icon="❓" label="Reason" value={e.reason} />}
                                      {e.processed_by && <InfoCell icon="🛡️" label="Processed By" value={e.processed_by} />}
                                      {e.reversal_remarks && <InfoCell icon="🔄" label="Reversal Remarks" value={e.reversal_remarks} />}
                                      {e.reversed_by && <InfoCell icon="↩️" label="Reversed By" value={e.reversed_by} />}
                                      {!e.payment_mode_display && !e.receipt_no && !e.refund_mode_display && !e.reason && !e.reversal_remarks && (
                                        <p className="text-slate-400 col-span-2 sm:col-span-3 lg:col-span-5">
                                          Invoice charge — fee head {e.fee_head_name || '-'}{e.ref ? `, ref ${e.ref}` : ''}
                                        </p>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
