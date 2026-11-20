import React, { useEffect, useMemo, useState } from 'react';
import NepaliDateField from '../components/NepaliDateField';
import toast from 'react-hot-toast';
import { students, invoices, refunds, payments, academicYears, classrooms, sections } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import { getCurrentBsFormatted, getCurrentAdFormatted, getCurrentBsDateObject, BS_MONTHS_ENGLISH } from '../utils/nepaliDate';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle,
  LoadingState, EmptyState, SearchInput, Badge, Money, Field, themeInputCls,
} from '../components/CuteUI';

const REFUND_MODES = [
  { label: 'Cash', value: 'Cash' },
  { label: 'Bank Transfer', value: 'Bank' },
  { label: 'Cheque', value: 'Cheque' },
];

const getModeLabel = (m: string) => ({ Cash: 'Cash', Bank: 'Bank Transfer', Cheque: 'Cheque' }[m] || m || '-');

const STATUS_OPTIONS = [
  { label: 'All Statuses', value: '' },
  { label: 'Paid', value: 'paid' },
  { label: 'Partial', value: 'partial' },
  { label: 'Unpaid', value: 'unpaid' },
];

const PAGE_SIZE = 20;

export default function RefundPage() {
  const { currentYear } = useActiveAcademicYear();

  const [allYears, setAllYears] = useState<any[]>([]);
  const [allClasses, setAllClasses] = useState<any[]>([]);
  const [allSections, setAllSections] = useState<any[]>([]);

  const [filterSession, setFilterSession] = useState<number | ''>('');
  const [filterClass, setFilterClass] = useState('');
  const [filterSection, setFilterSection] = useState('');
  const [filterMonth, setFilterMonth] = useState(() => BS_MONTHS_ENGLISH[getCurrentBsDateObject().month] || BS_MONTHS_ENGLISH[0]);
  const [filterStatus, setFilterStatus] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [tablePage, setTablePage] = useState(1);

  const [allStudents, setAllStudents] = useState<any[]>([]);
  const [studentFeeMap, setStudentFeeMap] = useState<Record<string, any>>({});
  const [loadingStudents, setLoadingStudents] = useState(false);

  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [studentInvoices, setStudentInvoices] = useState<any[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(false);

  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number | null>(null);
  const [feeHeadId, setFeeHeadId] = useState<number | ''>('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [dateBs, setDateBs] = useState(() => getCurrentBsFormatted());
  const [dateAd, setDateAd] = useState(() => getCurrentAdFormatted());
  const [refundMode, setRefundMode] = useState('Cash');
  const [submitting, setSubmitting] = useState(false);

  const [refundHistory, setRefundHistory] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  useEffect(() => {
    if (!currentYear) return;
    setFilterSession(currentYear.id);
  }, [currentYear?.id]);

  useEffect(() => {
    const loadBase = async () => {
      try {
        const [yearRes, classRes, secRes] = await Promise.allSettled([
          academicYears.list(),
          classrooms.list(),
          sections.list({ page_size: 500 }),
        ]);
        if (yearRes.status === 'fulfilled') setAllYears(yearRes.value.data.results || []);
        if (classRes.status === 'fulfilled') setAllClasses(classRes.value.data.results || []);
        if (secRes.status === 'fulfilled') setAllSections(secRes.value.data.results || []);
      } catch (err: any) {}
    };
    loadBase();
  }, []);

  const fetchAllStudents = async () => {
    const all: any[] = [];
    let page = 1;
    let fetched: any = null;
    do {
      const res = await students.list({ page_size: 500, page, academic_year: filterSession || undefined, has_refund: true });
      fetched = res.data;
      all.push(...(fetched.results || []));
      page += 1;
    } while (fetched.next && page <= 10);
    return all;
  };

  const loadStudents = async () => {
    setLoadingStudents(true);
    try {
      const [studRes, statsRes] = await Promise.allSettled([
        fetchAllStudents(),
        invoices.stats({ academic_year: filterSession || undefined, current_bs_month: filterMonth || undefined }),
      ]);
      if (studRes.status === 'fulfilled') setAllStudents(studRes.value);
      if (statsRes.status === 'fulfilled') {
        const d = statsRes.value.data;
        setStudentFeeMap(d.students || {});
      }
    } catch (err: any) {
      setAllStudents([]);
      setStudentFeeMap({});
    } finally {
      setLoadingStudents(false);
    }
    setTablePage(1);
  };

  useEffect(() => {
    loadStudents();
  }, [filterSession, filterMonth]);

  const yearNameMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const y of allYears) m[String(y.id)] = y.name;
    return m;
  }, [allYears]);

  // The invoice balance is what a refund is actually against. `total_due` from
  // the stats endpoint is a full-session projection and would mark every not-yet
  // invoiced student as "partial" even when all their invoices are settled.
  function invoiceDue(fee: any): number {
    if (!fee) return 0;
    return fee.invoice_balance !== undefined && fee.invoice_balance !== null
      ? Number(fee.invoice_balance)
      : Number(fee.total_due || 0);
  }
  function refundStatus(fee: any): string {
    if (!fee) return 'unpaid';
    const paid = Number(fee.total_paid || 0);
    if (invoiceDue(fee) > 0) return paid > 0 ? 'partial' : 'unpaid';
    return paid > 0 ? 'paid' : 'unpaid';
  }

  const filteredStudents = useMemo(() => {
    return allStudents.filter((s: any) => {
      if (filterClass && String(s.current_class) !== filterClass) return false;
      if (filterSection && s.section_name !== filterSection) return false;
      if (filterStatus) {
        const fee = studentFeeMap[String(s.id)];
        if (refundStatus(fee) !== filterStatus) return false;
      }
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const match = (s.full_name || '').toLowerCase().includes(q)
          || (s.first_name || '').toLowerCase().includes(q)
          || (s.last_name || '').toLowerCase().includes(q)
          || (s.admission_no || '').toLowerCase().includes(q)
          || (s.roll_no || '').toLowerCase().includes(q)
          || (s.father_name || '').toLowerCase().includes(q)
          || (s.nepali_name || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    }).sort((a: any, b: any) => {
      const ga = a.class_order || 0;
      const gb = b.class_order || 0;
      if (ga !== gb) return ga - gb;
      const ra = Number(a.roll_no || 0);
      const rb = Number(b.roll_no || 0);
      return ra - rb;
    });
  }, [allStudents, studentFeeMap, filterClass, filterSection, filterStatus, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const pagedStudents = useMemo(
    () => filteredStudents.slice((tablePage - 1) * PAGE_SIZE, tablePage * PAGE_SIZE),
    [filteredStudents, tablePage]
  );

  const getStatusTone = (s: string) => {
    const map: Record<string, 'emerald' | 'amber' | 'rose' | 'slate'> = { paid: 'emerald', partial: 'amber', unpaid: 'rose' };
    return map[s] || 'slate';
  };

  const getStatusLabel = (s: string) => {
    const map: Record<string, string> = { paid: 'Paid', partial: 'Partial', unpaid: 'Unpaid' };
    return map[s] || s || 'No Fee';
  };

  const getRefundStatusTone = (s: string) => {
    const map: Record<string, 'rose' | 'amber' | 'slate'> = { full: 'rose', partial: 'amber' };
    return map[s] || 'slate';
  };

  const getRefundStatusLabel = (s: string) => {
    const map: Record<string, string> = { full: 'Full Refund', partial: 'Partial' };
    return map[s] || s || 'Refund';
  };

  const loadStudentData = async (s: any, sessionId?: number | '') => {
    const invYear = sessionId || currentYear?.id;
    setLoadingInvoices(true);
    setLoadingHistory(true);
    try {
      const invRes = await invoices.list({ student: s.id, academic_year: invYear, page_size: 100 });
      const refundable = (invRes.data.results || []).filter((inv: any) => Number(inv.amount_paid || 0) > 0);
      setStudentInvoices(refundable);
      setSelectedInvoiceId(refundable.length > 0 ? refundable[0].id : null);
    } catch (err: any) {
      setStudentInvoices([]);
      setSelectedInvoiceId(null);
    } finally {
      setLoadingInvoices(false);
    }
    try {
      const histRes = await refunds.list({ invoice__student: s.id, invoice__academic_year: invYear, page_size: 100 });
      setRefundHistory(histRes.data.results || []);
    } catch (err: any) {
      setRefundHistory([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  const selectStudent = (s: any) => {
    setSelectedStudent(s);
    setAmount('');
    setReason('');
    setDateBs(getCurrentBsFormatted());
    setDateAd(getCurrentAdFormatted());
    setRefundMode('Cash');
    setFeeHeadId('');
    loadStudentData(s, filterSession);
  };

  const resetStudent = () => {
    setSelectedStudent(null);
    setStudentInvoices([]);
    setRefundHistory([]);
    setSelectedInvoiceId(null);
    setFeeHeadId('');
    setAmount('');
    setReason('');
  };

  const selectedInvoice = studentInvoices.find((inv: any) => inv.id === selectedInvoiceId) || null;
  const refundable = Number(selectedInvoice?.amount_paid || 0);
  const amountNum = Number(amount || 0);

  const invoiceFeeHeads = useMemo(() => {
    if (!selectedInvoice) return [];
    const seen = new Map<number, string>();
    for (const it of (selectedInvoice.items || [])) {
      if (it.fee_head && !seen.has(Number(it.fee_head))) seen.set(Number(it.fee_head), it.fee_head_name || `Fee #${it.fee_head}`);
    }
    return Array.from(seen.entries()).map(([id, name]) => ({ id, name }));
  }, [selectedInvoice]);

  useEffect(() => {
    setFeeHeadId('');
  }, [selectedInvoiceId]);

  const handleAmountChange = (v: string) => {
    const clean = v.replace(/[^\d.]/g, '');
    setAmount(clean);
  };

  const submitRefund = async () => {
    if (!selectedStudent) { toast.error('Select a student'); return; }
    if (!selectedInvoice) { toast.error('Select an invoice to refund'); return; }
    if (!amountNum || amountNum <= 0) { toast.error('Enter a valid refund amount'); return; }
    if (amountNum > refundable) { toast.error(`Refund amount exceeds the refundable amount (Rs. ${refundable.toLocaleString()})`); return; }
    if (!reason || !reason.trim()) { toast.error('Reason is required'); return; }
    if (!dateBs) { toast.error('Refund date is required'); return; }
    if (submitting) return;

    setSubmitting(true);
    try {
      const res = await invoices.addRefund(selectedInvoice.id, {
        amount: amountNum,
        reason: reason.trim(),
        refund_mode: refundMode,
        date: dateAd,
        date_bs: dateBs,
        fee_head_id: feeHeadId || undefined,
      });
      const refNo = res.data?.refund_no || '';
      const deletedHeads = ((res.data?.refunded_items || []) as any[])
        .map((it: any) => it.fee_head_name)
        .filter(Boolean)
        .join(', ');
      const msg = deletedHeads
        ? `Refund Rs. ${amountNum.toLocaleString()} recorded${refNo ? ` (${refNo})` : ''} — removed from bill: ${deletedHeads}`
        : `Refund Rs. ${amountNum.toLocaleString()} recorded${refNo ? ` (${refNo})` : ''} for ${res.data?.invoice_no || selectedInvoice.invoice_no}`;
      toast.success(msg);

      // Auto-hide the payment receipt(s) linked to this invoice
      // (refund already corrected invoice balances; no reversal needed)
      let hiddenCount = 0;
      try {
        const payRes = await payments.list({
          student: selectedStudent.id,
          academic_year: filterSession || currentYear?.id,
          page_size: 50,
        });
        const payList = (payRes.data.results || []).filter(
          (p: any) => p.status !== 'Reversed' && !p.is_reversed && !p.hidden
        );
        for (const p of payList) {
          const touchesInvoice = (p.items || []).some(
            (it: any) => it.invoice === selectedInvoice.id
          );
          if (touchesInvoice) {
            await payments.hide(p.id);
            hiddenCount++;
          }
        }
      } catch (hideErr: any) {
        // Hide is best-effort — don't fail the whole operation
      }

      if (hiddenCount > 0) {
        toast.success(`Removed ${hiddenCount} receipt${hiddenCount > 1 ? 's' : ''} from view`, { icon: '🧾' });
      }

      setAmount('');
      setReason('');
      setDateBs(getCurrentBsFormatted());
      setDateAd(getCurrentAdFormatted());
      loadStudentData(selectedStudent, filterSession);
      loadStudents();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || err?.response?.data?.amount?.[0] || 'Refund failed');
    } finally {
      setSubmitting(false);
    }
  };

  const historyTotal = refundHistory.reduce((s: number, r: any) => s + (Number(r.amount) || 0), 0);

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="↩️" title="Process Refunds"
        subtitle="Search any student, pick a paid invoice, and refund up to the collected amount 💙"
        badge={{ emoji: '💸', value: `Rs. ${historyTotal.toLocaleString()}`, label: selectedStudent ? 'This Student' : 'Select a Student' }} />

      <div className="flex flex-wrap items-center justify-end gap-2">
        {selectedStudent && (
          <button onClick={resetStudent}
            className="px-4 py-2.5 bg-white/80 border border-sky-200 text-sky-700 text-sm font-bold rounded-2xl shadow-sm hover:bg-sky-50 transition-all flex items-center gap-2">
            <span>↩️</span> New Refund
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="👨‍🎓" label="Students" value={filteredStudents.length} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="🧾" label="Refundable Invoices" value={studentInvoices.length} tint="bg-indigo-400" />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Max Refundable" value={`Rs. ${refundable.toLocaleString()}`} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="💸" label="Refund History" value={refundHistory.length} tint="bg-rose-400" />
        <StatCard dense theme={THEMES.sky} emoji="📆" label="Session" value={filterSession ? (yearNameMap[String(filterSession)] || filterSession) : 'All'} tint="bg-amber-400" />
      </div>

      {!selectedStudent ? (
        <Panel>
          <div className="p-4">
            <SectionTitle emoji="🎛️" title="Find a Student" sub="Filter by session, class, section, month or status" />

            <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <div>
                <Field label="Session">
                  <select value={filterSession} onChange={(e) => setFilterSession(e.target.value ? Number(e.target.value) : '')}
                    className={themeInputCls(THEMES.sky)}>
                    <option value="">All Sessions</option>
                    {allYears.map((y: any) => <option key={y.id} value={y.id}>{y.name}</option>)}
                  </select>
                </Field>
              </div>
              <div>
                <Field label="Class">
                  <select value={filterClass} onChange={(e) => { setFilterClass(e.target.value); setTablePage(1); }}
                    className={themeInputCls(THEMES.sky)}>
                    <option value="">All Classes</option>
                    {allClasses.sort((a: any, b: any) => (a.order || 0) - (b.order || 0)).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </Field>
              </div>
              <div>
                <Field label="Section">
                  <select value={filterSection} onChange={(e) => { setFilterSection(e.target.value); setTablePage(1); }}
                    className={themeInputCls(THEMES.sky)}>
                    <option value="">All Sections</option>
                    {allSections.filter((s: any) => s.name).map((s: any) => <option key={s.id} value={s.name}>{s.name}</option>)}
                  </select>
                </Field>
              </div>
              <div>
                <Field label="Month">
                  <select value={filterMonth} onChange={(e) => setFilterMonth(e.target.value)}
                    className={themeInputCls(THEMES.sky)}>
                    {BS_MONTHS_ENGLISH.map((m: string) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </Field>
              </div>
              <div>
                <Field label="Status">
                  <select value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setTablePage(1); }}
                    className={themeInputCls(THEMES.sky)}>
                    {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </Field>
              </div>
              <div>
                <Field label="Search">
                  <SearchInput value={searchQuery} onChange={(v) => { setSearchQuery(v); setTablePage(1); }}
                    placeholder="Name, adm no, roll..." />
                </Field>
              </div>
            </div>

            <div className="mt-3">
              <p className="text-xs font-bold text-slate-600">
                {loadingStudents ? 'Loading students...' : `${filteredStudents.length} student${filteredStudents.length !== 1 ? 's' : ''} found`}
              </p>

              <div className="mt-2">
                {loadingStudents ? (
                  <LoadingState theme={THEMES.sky} label="Loading students…" />
                ) : filteredStudents.length === 0 ? (
                  <EmptyState theme={THEMES.sky} emoji="🔍" title="No students found"
                    hint="Adjust the filters or search query." />
                ) : (
                  <div className="space-y-2">
                    {pagedStudents.map((s: any) => {
                      const fee = studentFeeMap[String(s.id)];
                      const stStatus = refundStatus(fee);
                      const due = invoiceDue(fee);
                      return (
                        <button key={s.id} onClick={() => selectStudent(s)}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl border border-slate-100 bg-white/80 hover:border-sky-200 hover:bg-sky-50/40 transition text-left group">
                          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-rose-100 to-amber-100 text-rose-600 flex items-center justify-center text-sm font-bold shrink-0">
                            {(s.full_name || s.first_name || '?').charAt(0)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-slate-700 truncate">{s.full_name || `${s.first_name} ${s.last_name}`}</p>
                            <p className="text-[10px] text-slate-500 truncate">
                              {s.admission_no ? `Adm: ${s.admission_no}` : ''}
                              {s.roll_no ? ` · Roll: ${s.roll_no}` : ''}
                              {s.class_room_name ? ` · ${s.class_room_name}` : ''}
                              {s.section_name ? ` - ${s.section_name}` : ''}
                              {yearNameMap[String(s.academic_year)] ? ` · ${yearNameMap[String(s.academic_year)]}` : ''}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="flex items-center justify-end gap-2">
                              <Badge tone={getStatusTone(stStatus)}>{getStatusLabel(stStatus)}</Badge>
                              {fee && (fee.total_paid || 0) > 0 && (
                                <Money value={fee.total_paid} tone="emerald" strong />
                              )}
                            </div>
                            {due > 0 && (
                              <p className="text-[9px] text-rose-500 font-bold mt-0.5">Due Rs. {due.toLocaleString()}</p>
                            )}
                          </div>
                          <span className="text-[10px] text-sky-500 font-bold opacity-0 group-hover:opacity-100 transition shrink-0">Refund →</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {totalPages > 1 && (
                <div className="mt-3 flex items-center justify-between">
                  <p className="text-[10px] text-slate-400">Page {tablePage} of {totalPages}</p>
                  <div className="flex gap-1.5">
                    <button onClick={() => setTablePage((p) => Math.max(1, p - 1))} disabled={tablePage <= 1}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition">
                      ← Prev
                    </button>
                    <button onClick={() => setTablePage((p) => Math.min(totalPages, p + 1))} disabled={tablePage >= totalPages}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition">
                      Next →
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </Panel>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          <div className="lg:col-span-2 space-y-3.5">
            <Panel>
              <div className="p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-rose-100 to-amber-100 text-rose-600 flex items-center justify-center text-base font-bold shrink-0">
                  {(selectedStudent.full_name || selectedStudent.first_name || '?').charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-slate-800 truncate">{selectedStudent.full_name || `${selectedStudent.first_name} ${selectedStudent.last_name}`}</p>
                  <p className="text-[10px] text-slate-500 truncate">
                    {selectedStudent.admission_no ? `Adm: ${selectedStudent.admission_no}` : ''}
                    {selectedStudent.class_room_name ? ` · ${selectedStudent.class_room_name}` : ''}
                    {selectedStudent.section_name ? ` - ${selectedStudent.section_name}` : ''}
                    {yearNameMap[String(selectedStudent.academic_year)] ? ` · ${yearNameMap[String(selectedStudent.academic_year)]}` : ''}
                  </p>
                </div>
                <Badge tone="rose">Refund</Badge>
              </div>
            </Panel>

            <Panel>
              <div className="p-4">
                <SectionTitle emoji="🧾" title="Paid Invoices" sub="Pick the invoice you want to refund from" />

                <div className="mt-3">
                  {loadingInvoices ? (
                    <LoadingState theme={THEMES.sky} label="Loading invoices…" />
                  ) : studentInvoices.length === 0 ? (
                    <EmptyState theme={THEMES.sky} emoji="💸" title="No paid invoices found"
                      hint={`No paid invoices found for this student${filterSession ? ` in ${yearNameMap[String(filterSession)] || filterSession}` : ''}`} />
                  ) : (
                    <div className="space-y-2">
                      {studentInvoices.map((inv: any) => {
                        const isSelected = selectedInvoiceId === inv.id;
                        return (
                          <button key={inv.id} onClick={() => setSelectedInvoiceId(inv.id)}
                            className={`w-full flex items-center gap-3 px-3 py-3 rounded-2xl border transition text-left ${
                              isSelected
                                ? 'border-sky-300 bg-sky-50/60 ring-2 ring-sky-400/20'
                                : 'border-slate-100 bg-white/80 hover:border-sky-200 hover:bg-sky-50/30'}`}>
                            <div className={`w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${isSelected ? 'border-sky-500' : 'border-slate-300'}`}>
                              {isSelected && <div className="w-2 h-2 rounded-full bg-sky-500" />}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono text-[11px] font-extrabold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-lg">{inv.invoice_no}</span>
                                <Badge tone={getStatusTone(inv.status)}>{getStatusLabel(inv.status)}</Badge>
                                <span className="text-[9px] text-slate-400">{inv.issue_date_bs || inv.issue_date || '-'}</span>
                              </div>
                              <p className="text-[10px] text-slate-500 mt-0.5">
                                {(inv.items || []).length > 0 ? `${inv.items.length} fee item(s)` : ''}
                                {(inv.months_covered && inv.months_covered.length > 0) ? ` · ${inv.months_covered.join(', ')}` : ''}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-[9px] text-slate-400 font-extrabold uppercase tracking-wide">Refundable</p>
                              <Money value={inv.amount_paid || 0} tone="emerald" strong />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </Panel>

            <Panel>
              <div className="p-4">
                <SectionTitle emoji="💸" title="Refund Details" sub="Amount, mode, B.S. date and reason" />

                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Field label="Refund Amount" required
                      hint={selectedInvoice ? `Max refundable: Rs. ${refundable.toLocaleString()}${amountNum > refundable ? ' — exceeds refundable amount!' : ''}` : undefined}>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 pointer-events-none">Rs.</span>
                        <input
                          type="text" inputMode="decimal"
                          value={amount}
                          onChange={(e) => handleAmountChange(e.target.value)}
                          placeholder="0"
                          className={`${themeInputCls(THEMES.sky)} pl-10`}
                        />
                      </div>
                    </Field>
                  </div>
                  <div>
                    <Field label="Refund Mode" required>
                      <select value={refundMode} onChange={(e) => setRefundMode(e.target.value)} className={themeInputCls(THEMES.sky)}>
                        {REFUND_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                      </select>
                    </Field>
                  </div>
                  <div>
                    <Field label="Refund Date (BS)" required>
                      <NepaliDateField
                        value={dateBs}
                        onChange={(bs: string) => setDateBs(bs)}
                        onAdChange={(ad: string) => setDateAd(ad)}
                        placeholder="Select refund date"
                      />
                    </Field>
                  </div>
                  {invoiceFeeHeads.length > 1 && (
                    <div>
                      <Field label="Fee Head (optional)">
                        <select value={feeHeadId} onChange={(e) => setFeeHeadId(e.target.value ? Number(e.target.value) : '')}
                          className={themeInputCls(THEMES.sky)}>
                          <option value="">All heads (any fee item)</option>
                          {invoiceFeeHeads.map((fh: any) => <option key={fh.id} value={fh.id}>{fh.name}</option>)}
                        </select>
                      </Field>
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <Field label="Reason" required>
                      <textarea
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder="Reason for refund (e.g. student left school, fee overpayment)"
                        rows={3}
                        className={`${themeInputCls(THEMES.sky)} resize-none`}
                      />
                    </Field>
                  </div>
                </div>

                <button onClick={submitRefund} disabled={submitting}
                  className="mt-4 w-full flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-[1.01] transition-all disabled:opacity-50 disabled:cursor-not-allowed">
                  {submitting ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                      Processing refund...
                    </>
                  ) : (
                    <>↩️ Process Refund{amountNum > 0 ? ` — Rs. ${amountNum.toLocaleString()}` : ''}</>
                  )}
                </button>
              </div>
            </Panel>
          </div>

          <Panel className="self-start">
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2">
              <SectionTitle emoji="📜" title="Refund History" />
              <Badge tone="rose">{refundHistory.length} total</Badge>
            </div>
            {loadingHistory ? (
              <LoadingState theme={THEMES.sky} label="Loading history…" />
            ) : refundHistory.length === 0 ? (
              <EmptyState theme={THEMES.sky} emoji="💸" title="No refunds yet"
                hint="No refunds recorded for this student yet." />
            ) : (
              <div className="divide-y divide-slate-50 max-h-[420px] overflow-y-auto">
                {refundHistory.map((r: any) => (
                  <div key={r.id} className="px-4 py-3 hover:bg-sky-50/40 transition">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono text-[10px] font-bold text-slate-600 truncate">{r.refund_no || `Refund #${r.id}`}</span>
                        <Badge tone={getRefundStatusTone(r.status)}>{getRefundStatusLabel(r.status)}</Badge>
                      </div>
                      <div className="text-right shrink-0">
                        <Money value={r.amount} tone="rose" strong />
                        {r.net_paid !== undefined && Number(r.net_paid) > 0 && (
                          <p className="text-[8px] text-slate-400 font-semibold">Net paid: Rs. {Number(r.net_paid).toLocaleString()}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="text-[9px] text-slate-400">{r.invoice_no || `Invoice #${r.invoice}`}</span>
                      <span className="text-[9px] text-slate-300">·</span>
                      <span className="text-[9px] text-slate-400">{r.date_bs || r.date || '-'}</span>
                      <span className="text-[9px] text-slate-300">·</span>
                      <span className="text-[9px] text-slate-400">{getModeLabel(r.refund_mode)}</span>
                    </div>
                    {(r.fee_heads && r.fee_heads.length > 0) && (
                      <p className="text-[9px] text-slate-400 mt-0.5 truncate">Heads: {r.fee_heads.join(', ')}</p>
                    )}
                    {(r.refunded_items || []).length > 0 && (
                      <p className="text-[9px] font-bold text-rose-600 mt-0.5 truncate">
                        ⚠️ Fully refunded & removed from bill: {(r.refunded_items as any[]).map((it: any) => it.fee_head_name).filter(Boolean).join(', ')}
                      </p>
                    )}
                    {r.reason && <p className="text-[10px] text-slate-500 mt-1 italic truncate">{r.reason}</p>}
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
