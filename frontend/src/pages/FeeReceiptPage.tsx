import { printCompactReceipt } from "../utils/printCompactReceipt";
import { useEffect, useState, useMemo, useRef, useCallback, Fragment } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import NepaliCalendarPicker from '../components/NepaliDateField';
import { payments as paymentsApi, schoolSetup, classrooms as classroomsApi, sections as sectionsApi, academicYears as academicYearsApi } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import SignatureBlock from '../components/SignatureBlock';
import type { SchoolProfile, AcademicYear, ClassRoom, Section } from '../types';
import { BENEFIT_TYPES } from '../types';

const BENEFIT_LABEL: Record<string, string> = Object.fromEntries(
  BENEFIT_TYPES.map(b => [b.value, b.label]),
);
import { BS_MONTHS_ENGLISH, adToBs, formatBsDisplayShort } from '../utils/nepaliDate';
import { amountInWords } from '../utils/numberToWords';
import { discountLabel, concessionParts } from '../utils/money';
import {
  THEMES, PageHeader, StatCard, SearchInput, Chips, Panel, SectionTitle,
  Th, Tr, EmptyState, LoadingState, Money, RowActions, Modal, Badge,
  ACTION_EDIT, ACTION_DELETE,
} from '../components/CuteUI';

const MODE_LABELS: Record<string, string> = { cash: 'Cash', bank: 'Bank Transfer', cheque: 'Cheque', esewa: 'eSewa', khalti: 'Khalti', fonepay: 'FonePay', ime_pay: 'IME Pay', connect_ips: 'ConnectIPS', other: 'Other' };

/* filter chips mirror the payment-mode filter exactly (same keys) */
const MODE_FILTER_CHIPS = [
  { key: '', label: '🌈 All' },
  { key: 'cash', label: '💵 Cash' },
  { key: 'bank', label: '🏦 Bank Transfer' },
  { key: 'cheque', label: '📄 Cheque' },
  { key: 'esewa', label: '📱 eSewa' },
  { key: 'khalti', label: '📱 Khalti' },
  { key: 'fonepay', label: '💳 FonePay' },
  { key: 'ime_pay', label: '💳 IME Pay' },
  { key: 'connect_ips', label: '💳 ConnectIPS' },
];

const selCls = 'w-full px-3 py-2.5 border border-slate-200 rounded-xl text-xs text-slate-600 bg-white/80 focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300 outline-none transition-all';

interface PaymentRow {
  id: number; payment_no: string; receipt_no: string; student: number; student_name: string; student_admission: string;
  class_name: string; section_name: string; father_name: string; guardian_phone: string; roll_no: string;
  academic_year: number; academic_year_name: string; date: string; date_bs: string; amount: number;
  payment_mode: string; transaction_id: string; discount: number; remarks: string;
  received_by: number | null; received_by_name: string; items: any[]; created_at: string; created_at_time: string;
  status?: string; is_reversed?: boolean; invoice_items?: any[];
}

interface StudentGroup {
  student_id: number;
  student_name: string;
  student_admission: string;
  class_name: string;
  section_name: string;
  father_name: string;
  guardian_phone: string;
  roll_no: string;
  payments: PaymentRow[];
  total_paid: number;
  payment_count: number;
  latest_date_bs: string;
  latest_payment_no: string;
}

export default function FeeReceiptPage() {
  const { user } = useAuth();
  const { currentYear } = useActiveAcademicYear();
  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [allPayments, setAllPayments] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterSection, setFilterSection] = useState('');
  const [filterAcademicYear, setFilterAcademicYear] = useState('');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [previewPayment, setPreviewPayment] = useState<PaymentRow | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<any>(null);
  const [showHistory, setShowHistory] = useState(true);
  const receiptRef = useRef<HTMLDivElement>(null);

  // Authoritative receipt for the previewed payment (immutable snapshots).
  useEffect(() => {
    if (!previewPayment) { setPreviewReceipt(null); return; }
    let alive = true;
    paymentsApi.receipt(previewPayment.id)
      .then(r => { if (alive) setPreviewReceipt(r.data); })
      .catch(() => { if (alive) setPreviewReceipt(null); });
    return () => { alive = false; };
  }, [previewPayment?.id]);

  const [classList, setClassList] = useState<ClassRoom[]>([]);
  const [sectionList, setSectionList] = useState<Section[]>([]);
  const [yearList, setYearList] = useState<AcademicYear[]>([]);

  useEffect(() => {
    loadData();
    loadDropdowns();
  }, []);

  const loadDropdowns = async () => {
    try {
      const [clsRes, secRes, yrRes] = await Promise.all([
        classroomsApi.list(),
        sectionsApi.list(),
        academicYearsApi.list(),
      ]);
      setClassList(clsRes.data.results || []);
      setSectionList(secRes.data.results || []);
      setYearList(yrRes.data.results || []);
    } catch (err: any) { }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = { page_size: 500 };
      if (currentYear?.id) params.academic_year = currentYear.id;

      const [s, p] = await Promise.all([
        schoolSetup.getProfile().catch(() => ({ data: null })),
        paymentsApi.list(params),
      ]);
      if (s.data) setSchool(s.data);
      setAllPayments((((p.data.results || []) as unknown as PaymentRow[])).filter(x => x.status !== 'Reversed' && !x.is_reversed));
      if (currentYear?.id) setFilterAcademicYear(String(currentYear.id));
    } catch (e: any) {
      toast.error('Failed to load receipts');
    }
    setLoading(false);
  };

  const handleFilter = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, any> = { page_size: 500 };
      if (searchQuery) params.search = searchQuery;
      if (filterMode) params.payment_mode = filterMode;
      if (filterClass) params.student__current_class = filterClass;
      if (filterSection) params.student__section = filterSection;
      if (filterAcademicYear) params.academic_year = filterAcademicYear;
      if (filterDateFrom) params.date_bs_from = filterDateFrom;
      if (filterDateTo) params.date_bs_to = filterDateTo;
      const res = await paymentsApi.list(params);
      setAllPayments(((res.data.results || []) as unknown as PaymentRow[]).filter(x => x.status !== 'Reversed' && !x.is_reversed));
    } catch (e: any) {
      toast.error('Failed to load receipts');
    }
    setLoading(false);
  }, [searchQuery, filterMode, filterClass, filterSection, filterAcademicYear, filterDateFrom, filterDateTo]);

  useEffect(() => {
    const timer = setTimeout(() => handleFilter(), 300);
    return () => clearTimeout(timer);
  }, [handleFilter]);

  const clearFilters = () => {
    setSearchQuery('');
    setFilterMode('');
    setFilterClass('');
    setFilterSection('');
    setFilterAcademicYear('');
    setFilterDateFrom('');
    setFilterDateTo('');
  };

  const filtered = allPayments;

  const studentGroups = useMemo(() => {
    const CLASS_ORDER: Record<string, number> = { 'PG': 0, 'Nursery': 1, 'LKG': 2, 'UKG': 3, 'One': 4, 'Two': 5, 'Three': 6, 'Four': 7, 'Five': 8, 'Six': 9, 'Seven': 10, 'Eight': 11, 'Nine': 12, 'Ten': 13 };
    const map = new Map<number, StudentGroup>();
    for (const p of filtered) {
      const sid = p.student;
      if (!map.has(sid)) {
        map.set(sid, {
          student_id: sid, student_name: p.student_name, student_admission: p.student_admission,
          class_name: p.class_name, section_name: p.section_name, father_name: p.father_name,
          guardian_phone: p.guardian_phone, roll_no: p.roll_no,
          payments: [], total_paid: 0, payment_count: 0, latest_date_bs: '', latest_payment_no: '',
        });
      }
      const g = map.get(sid)!;
      g.payments.push(p);
      g.total_paid += Number(p.amount) || 0;
      g.payment_count += 1;
      if (p.date_bs && (!g.latest_date_bs || p.date_bs > g.latest_date_bs)) {
        g.latest_date_bs = p.date_bs;
        g.latest_payment_no = p.payment_no;
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      const ca = CLASS_ORDER[a.class_name] ?? 99;
      const cb = CLASS_ORDER[b.class_name] ?? 99;
      if (ca !== cb) return ca - cb;
      return a.student_admission.localeCompare(b.student_admission);
    });
  }, [filtered]);

  const stats = useMemo(() => ({
    total: filtered.length,
    students: studentGroups.length,
    totalCollected: filtered.reduce((s, r) => s + (Number(r.amount) || 0), 0),
    cashCount: filtered.filter(r => r.payment_mode === 'cash').length,
    digitalCount: filtered.filter(r => ['esewa', 'khalti', 'bank'].includes(r.payment_mode)).length,
    discount: filtered.reduce((s, r) => s + (Number(r.discount) || 0), 0),
  }), [filtered, studentGroups]);

  const handlePrint = (payment: PaymentRow) => {
    setPreviewPayment(payment);
    if (!printCompactReceipt(payment, school)) {
      toast.error('Allow popups to print the receipt 👀');
    }
  };

  const getViewPayment = (g: StudentGroup) => {
    const withItems = g.payments.filter(p => p.invoice_items && p.invoice_items.length > 0);
    return (withItems.length ? withItems : g.payments)[0] || g.payments[0];
  };

  const getModeBadge = (_mode: string) => ({ emoji: '💳', bg: 'bg-slate-50', text: 'text-slate-600', border: 'border-slate-200' });

  const hasActiveFilters = filterMode || filterClass || filterSection || filterAcademicYear || filterDateFrom || filterDateTo;

  if (loading && allPayments.length === 0) return (
    <div className="animate-fadeIn space-y-3.5">
      <LoadingState theme={THEMES.sky} label="Loading receipts…" />
    </div>
  );

  const modeChipItems = MODE_FILTER_CHIPS.map(c => ({
    key: c.key,
    label: c.label,
    count: c.key ? filtered.filter(p => p.payment_mode === c.key).length : filtered.length,
  }));

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* Header */}
      <PageHeader dense theme={THEMES.sky} emoji="🧾"
        title={school?.name || 'Fee Receipts'}
        subtitle={`View, print and download fee receipts · ${user?.full_name || 'Accountant'}`}
        badge={{ emoji: '🧾', value: stats.total, label: 'Receipts' }} />

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="👨‍🎓" label="Students" value={stats.students} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Total Collected" value={`Rs. ${stats.totalCollected.toLocaleString()}`} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="🧾" label="Payments" value={stats.total} tint="bg-indigo-400" />
        <StatCard dense theme={THEMES.sky} emoji="💵" label="Cash / Digital" value={`${stats.cashCount} / ${stats.digitalCount}`} tint="bg-violet-400" />
      </div>

      {/* Filters */}
      <Panel className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput value={searchQuery} onChange={setSearchQuery}
            placeholder="Search receipt, student, admission…" />
          <Chips theme={THEMES.sky} value={filterMode} onChange={setFilterMode} items={modeChipItems} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mt-3">
          <select value={filterAcademicYear} onChange={e => setFilterAcademicYear(e.target.value)} className={selCls}>
            <option value="">All Academic Years</option>
            {yearList.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}
          </select>
          <select value={filterClass} onChange={e => setFilterClass(e.target.value)} className={selCls}>
            <option value="">All Classes</option>
            {classList.slice().sort((a: any, b: any) => (a.order || 0) - (b.order || 0)).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={filterSection} onChange={e => setFilterSection(e.target.value)} className={selCls}>
            <option value="">All Sections</option>
            {sectionList.filter(s => !filterClass || s.class_rooms?.includes(Number(filterClass))).map(s => (
              <option key={s.id} value={s.id}>{s.name} ({s.class_room_names?.join(', ')})</option>
            ))}
          </select>
          {hasActiveFilters && (
            <button onClick={clearFilters}
              className="px-3 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-100 rounded-xl text-xs font-bold transition-colors">
              ✕ Clear All Filters
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mt-2.5 items-end">
          <NepaliCalendarPicker label="📅 BS Date From" value={filterDateFrom} onChange={setFilterDateFrom} compact />
          <NepaliCalendarPicker label="📅 BS Date To" value={filterDateTo} onChange={setFilterDateTo} compact />
          <p className="text-[11px] font-semibold text-slate-400 sm:col-span-2 text-right">
            {filtered.length} receipt{filtered.length === 1 ? '' : 's'} found ✨
          </p>
        </div>
      </Panel>

      {/* Receipts List */}
      <div className="animate-fadeIn space-y-3">
        <SectionTitle emoji="🧾" title="Fee Receipts"
          sub={`${studentGroups.length} student${studentGroups.length === 1 ? '' : 's'} · ${filtered.length} payment${filtered.length === 1 ? '' : 's'}`} />
        <Panel>
          {studentGroups.length === 0 ? (
            <EmptyState theme={THEMES.sky} emoji="🧾" title="No receipts found"
              hint="Try adjusting your search or filters — reversed payments are always hidden." />
          ) : (
            <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
              <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Fee Receipts</caption>
                <thead className="sticky top-0 z-10">
                  <tr className="bg-slate-50/95 backdrop-blur border-b border-slate-100">
                    <Th className="w-10">#</Th>
                    <Th>Student</Th>
                    <Th className="hidden md:table-cell">Class</Th>
                    <Th align="right">Total Paid</Th>
                    <Th className="hidden lg:table-cell">Receipts</Th>
                    <Th className="hidden xl:table-cell">Last Payment</Th>
                    <Th align="right">Action</Th>
                  </tr>
                </thead>
                <tbody>
                  {studentGroups.map((g, i) => {
                    const prevClass = i > 0 ? studentGroups[i - 1].class_name : '';
                    const showClassHeader = g.class_name !== prevClass;
                    return (
                      <Fragment key={g.student_id}>
                        {showClassHeader && (
                          <tr className="bg-gradient-to-r from-sky-50 to-indigo-50 border-y border-sky-100">
                            <td colSpan={7} className="px-3 py-2">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-sky-700">
                                📚 {g.class_name}{g.section_name ? ` - ${g.section_name}` : ''}
                              </span>
                            </td>
                          </tr>
                        )}
                        <Tr theme={THEMES.sky} onClick={() => setPreviewPayment(getViewPayment(g))}>
                          <td className="px-3 py-2.5 text-[11px] text-slate-300">{i + 1}</td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-600 flex items-center justify-center text-[11px] font-extrabold shrink-0">
                                {g.student_name?.charAt(0) || 'S'}
                              </div>
                              <div className="min-w-0">
                                <p className="font-bold text-slate-700 truncate">{g.student_name}</p>
                                <p className="text-[11px] text-slate-400 font-mono">{g.student_admission}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 hidden md:table-cell">
                            <Badge tone="sky">{g.class_name || '—'}{g.section_name ? `-${g.section_name}` : ''}</Badge>
                          </td>
                          <td className="px-3 py-2.5 text-right"><Money value={g.total_paid} tone="emerald" strong /></td>
                          <td className="px-3 py-2.5 hidden lg:table-cell">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600">
                              🧾 {g.payment_count} receipt{g.payment_count > 1 ? 's' : ''}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-[11px] text-slate-500 font-mono hidden xl:table-cell">{g.latest_date_bs || '—'}</td>
                          <td className="px-3 py-2.5">
                            <RowActions extra={
                              <button onClick={(e) => { e.stopPropagation(); setPreviewPayment(getViewPayment(g)); }}
                                className="ACTION_EDIT">
                                🧾 View
                              </button>} />
                          </td>
                        </Tr>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      {/* RECEIPT PREVIEW MODAL */}
      {previewPayment && createPortal(
        <Modal theme={THEMES.sky} wide emoji="🧾" title={`Fee Receipt — ${previewPayment.student_name}`}
          subtitle={`${previewPayment.student_admission} | ${previewPayment.class_name}${previewPayment.section_name ? `-${previewPayment.section_name}` : ''} | ${studentGroups.find(g => g.student_id === previewPayment!.student)?.payment_count || 1} receipt(s)`}
          onClose={() => setPreviewPayment(null)}
          footer={
            <div className="flex gap-2">
              <button onClick={() => printCompactReceipt(previewPayment, school)}
                className="flex-1 py-2.5 px-4 text-sm font-bold bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-[1.01] transition-all flex items-center justify-center gap-2">
                🖨️ Print Receipt (A4)
              </button>
              <button onClick={() => setPreviewPayment(null)}
                className="flex-1 py-2.5 px-4 text-sm font-semibold text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors">
                Close
              </button>
            </div>
          }>
          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2 px-3 py-2.5 rounded-2xl bg-gradient-to-r from-sky-50 to-indigo-50 border border-sky-100">
              <span className="text-[11px] font-semibold text-slate-500">🧾 On-screen preview · printing produces the original &amp; office copies.</span>
              <button onClick={() => printCompactReceipt(previewPayment, school)}
                className="px-3 py-1.5 bg-white border border-sky-200 text-sky-600 hover:bg-sky-100 rounded-xl text-[11px] font-bold transition-colors">
                🖨️ Print
              </button>
            </div>
            <ReceiptContent payment={previewPayment} school={school} showHistory={showHistory} receipt={previewReceipt} allPayments={studentGroups.find(g => g.student_id === previewPayment!.student)?.payments || [previewPayment]} />
          </div>
        </Modal>,
        document.body
      )}

      {/* PRINT PORTAL */}
      {previewPayment && createPortal(
        <div id="receipt-print">
          <div className={`rcp-page ${(previewPayment?.items?.length || 0) > 5 ? 'rcp-multi-page' : ''}`}>
            <ReceiptContent payment={previewPayment} school={school} copyLabel="ORIGINAL - Student Copy" forPrint receipt={previewReceipt} allPayments={studentGroups.find(g => g.student_id === previewPayment!.student)?.payments || [previewPayment]} />
          </div>
          <div className="rcp-page">
            <ReceiptContent payment={previewPayment} school={school} copyLabel="DUPLICATE - Office Copy" forPrint receipt={previewReceipt} allPayments={studentGroups.find(g => g.student_id === previewPayment!.student)?.payments || [previewPayment]} />
          </div>
        </div>,
        document.body
      )}

      <style>{`
        .rcp-page { page-break-inside: avoid; padding: 0; margin: 0 0 3mm 0; }
        .rcp { position: relative; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; background: #fff; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; color: #1f2937; }
        .rcp-watermark { position: absolute; top: 8px; right: 10px; font-size: 9px; font-weight: 700; color: #9ca3af; letter-spacing: 0.5px; z-index: 2; text-transform: uppercase; }
        .rcp-qr { position: absolute; bottom: 8px; right: 10px; width: 40px; height: 40px; background: #f1f5f9; border: 1px dashed #cbd5e1; border-radius: 4px; display: flex; align-items: center; justify-content: center; font-size: 6px; color: #94a3b8; text-align: center; }
        .rcp-header { background: linear-gradient(135deg, #1e40af 0%, #3b82f6 50%, #06b6d4 100%); padding: 8px 12px; }
        .rcp-header-inner { display: flex; align-items: center; gap: 8px; }
        .rcp-school-icon { width: 32px; height: 32px; background: rgba(255,255,255,0.2); border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 18px; flex-shrink: 0; overflow: hidden; }
        .rcp-school-icon img { width: 100%; height: 100%; object-fit: cover; }
        .rcp-header-text { flex: 1; min-width: 0; }
        .rcp-school-name { font-size: 14px; font-weight: 800; color: #fff; line-height: 1.2; }
        .rcp-school-sub { font-size: 9px; color: rgba(255,255,255,0.8); margin-top: 1px; }
        .rcp-school-contact { font-size: 8px; color: rgba(255,255,255,0.65); margin-top: 1px; }
        .rcp-paid-stamp { background: #10b981; color: #fff; font-size: 9px; font-weight: 800; padding: 3px 10px; border-radius: 20px; letter-spacing: 1.5px; box-shadow: 0 2px 8px rgba(16,185,129,0.4); flex-shrink: 0; }
        .rcp-title-bar { background: #f0f9ff; border-top: 1px solid #bfdbfe; border-bottom: 1px solid #bfdbfe; padding: 4px 12px; text-align: center; }
        .rcp-title-text { font-size: 11px; font-weight: 800; color: #1e40af; letter-spacing: 3px; text-transform: uppercase; }
        .rcp-meta { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0; border-bottom: 1px solid #e5e7eb; }
        .rcp-meta-item { padding: 6px 10px; border-right: 1px solid #e5e7eb; }
        .rcp-meta-item:last-child { border-right: none; }
        .rcp-meta-label { display: block; font-size: 7px; font-weight: 600; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 1px; }
        .rcp-meta-value { display: block; font-size: 10px; font-weight: 700; color: #1f2937; white-space: nowrap; }
        .rcp-mono { font-family: 'SF Mono', 'Consolas', 'Monaco', monospace; }
        .rcp-student-info { padding: 6px 10px; border-bottom: 1px solid #e5e7eb; background: #f8fafc; }
        .rcp-student-row { display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap: 6px; }
        .rcp-field { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
        .rcp-fld-label { font-size: 7px; font-weight: 600; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.3px; }
        .rcp-fld-value { font-size: 10px; font-weight: 600; color: #1f2937; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .rcp-table-wrap { padding: 0; }
        .rcp-table { width: 100%; border-collapse: collapse; font-size: 9px; }
        .rcp-table thead { background: #1e40af; }
        .rcp-table th { padding: 4px 8px; font-size: 7px; font-weight: 700; color: #fff; text-transform: uppercase; letter-spacing: 0.5px; text-align: left; background: #1e40af; }
        .rcp-table td { padding: 4px 8px; border-bottom: 1px solid #f1f5f9; }
        .rcp-th-center { text-align: center; }
        .rcp-td-center { text-align: center; color: #94a3b8; font-size: 8px; }
        .rcp-td-fee { font-weight: 600; color: #334155; }
        .rcp-fee-sub { margin-top: 2px; font-size: 8px; font-weight: 600; color: #6366f1; letter-spacing: 0.1px; }
        .rcp-fee-sub-scholar { color: #059669; }
        .rcp-td-month { color: #6366f1; font-weight: 500; }
        .rcp-tr-even { background: #fff; }
        .rcp-tr-odd { background: #f8fafc; }
        .rcp-text-green { color: #059669; }
        .rcp-text-red { color: #dc2626; }
        .rcp-tfoot-row { border-top: 2px solid #1e40af !important; background: #eff6ff !important; }
        .rcp-tfoot-row td { padding: 4px 8px; border-bottom: none; font-weight: 700; color: #1e40af; }
        .rcp-summary { display: grid; grid-template-columns: 1fr 200px; gap: 0; border-top: 1px solid #e5e7eb; }
        .rcp-summary-left { padding: 8px 10px; border-right: 1px solid #e5e7eb; }
        .rcp-summary-right { padding: 6px 10px; background: #f8fafc; }
        .rcp-amount-words { margin-bottom: 4px; }
        .rcp-aw-label { display: block; font-size: 7px; font-weight: 700; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 1px; }
        .rcp-aw-value { display: block; font-size: 9px; font-style: italic; color: #475569; line-height: 1.3; }
        .rcp-remarks { font-size: 8px; color: #64748b; margin-top: 3px; padding: 3px 6px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 4px; }
        .rcp-remarks-label { font-weight: 700; color: #92400e; }
        .rcp-sum-row { display: flex; justify-content: space-between; align-items: center; padding: 2px 0; font-size: 9px; border-bottom: 1px solid #e2e8f0; }
        .rcp-sum-row:last-child { border-bottom: none; }
        .rcp-sum-green { color: #059669; }
        .rcp-sum-red { color: #dc2626; }
        .rcp-sum-total { border-top: 2px solid #1e40af !important; border-bottom: none !important; padding-top: 4px; margin-top: 1px; font-size: 11px; font-weight: 800; color: #1e40af; }
        .rcp-sum-note { font-size: 8px; color: #64748b; font-style: italic; padding-left: 10px; border-bottom: none; }
        .rcp-sum-note span:last-child { font-weight: 700; font-style: normal; color: #059669; }
        .rcp-sigs { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; padding: 10px 12px 8px; }
        .rcp-sig { text-align: center; }
        .rcp-sig-line { border-bottom: 1.5px solid #94a3b8; height: 24px; margin-bottom: 3px; }
        .rcp-sig-img { max-width: 120px; }
        .rcp-sig-label { font-size: 7px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.3px; }
        .rcp-sig-name { font-size: 8px; font-weight: 600; color: #1e40af; margin-top: 2px; }
        .rcp-footer { padding: 6px 12px 10px; text-align: center; }
        .rcp-footer-line { height: 1px; background: linear-gradient(90deg, transparent, #3b82f6, transparent); margin-bottom: 6px; }
        .rcp-footer-text { font-size: 9px; font-weight: 700; color: #1e40af; }
        .rcp-footer-small { font-size: 7px; color: #9ca3af; margin-top: 2px; }
        .rcp-history { border-top: 1px solid #e5e7eb; padding: 6px 0 0; }
        .rcp-history-title { font-size: 8px; font-weight: 800; color: #1e40af; letter-spacing: 1.5px; text-transform: uppercase; padding: 0 10px 4px; border-bottom: 2px solid #bfdbfe; margin-bottom: 0; }
        .rcp-history-table { font-size: 8px; }
        /* ===== PRINT STYLES ===== */
        @media print {
          @page { size: A4 portrait; margin: 4mm 6mm; }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif !important;
          }
          body > *:not(#receipt-print) { display: none !important; }
          #receipt-print {
            display: block !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          #receipt-print .rcp-page {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            padding: 0;
            margin: 0 0 3mm 0;
          }
          #receipt-print .rcp-page + .rcp-page {
            border-top: 1.5px dashed #64748b;
            margin-top: 3mm;
            padding-top: 3mm;
            page-break-before: auto;
          }
          #receipt-print .rcp-multi-page + .rcp-page {
            page-break-before: always !important;
            break-before: page !important;
            margin-top: 0 !important;
            padding-top: 0 !important;
            border-top: none !important;
          }
          #receipt-print .rcp {
            box-shadow: none !important;
            border: 1.5px solid #1e40af !important;
            border-radius: 4px !important;
            font-size: 8pt !important;
            line-height: 1.2 !important;
            background: #ffffff !important;
            color: #0f172a !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          #receipt-print .rcp-header {
            padding: 5px 8px !important;
            background: #1e40af !important;
            color: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #receipt-print .rcp-school-icon {
            width: 20px !important;
            height: 20px !important;
            font-size: 11px !important;
            border-radius: 3px !important;
          }
          #receipt-print .rcp-school-name {
            font-size: 10.5pt !important;
            font-weight: 800 !important;
            color: #ffffff !important;
            letter-spacing: 0.3px !important;
          }
          #receipt-print .rcp-school-sub {
            font-size: 7pt !important;
            color: #e0e7ff !important;
          }
          #receipt-print .rcp-school-contact {
            font-size: 6.5pt !important;
            color: #cbd5e1 !important;
          }
          #receipt-print .rcp-paid-stamp {
            font-size: 7pt !important;
            padding: 1.5px 6px !important;
            border-radius: 3px !important;
            font-weight: 800 !important;
          }
          #receipt-print .rcp-title-bar {
            padding: 2px 8px !important;
            background: #eff6ff !important;
            border-bottom: 1px solid #bfdbfe !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #receipt-print .rcp-title-text {
            font-size: 8pt !important;
            letter-spacing: 1.5px !important;
            font-weight: 800 !important;
            color: #1e40af !important;
          }
          #receipt-print .rcp-meta {
            border-bottom: 1px solid #e2e8f0 !important;
            background: #f8fafc !important;
          }
          #receipt-print .rcp-meta-item {
            padding: 2px 6px !important;
          }
          #receipt-print .rcp-meta-label {
            font-size: 6pt !important;
            font-weight: 700 !important;
            color: #64748b !important;
            text-transform: uppercase !important;
            letter-spacing: 0.5px !important;
            margin-bottom: 1px !important;
          }
          #receipt-print .rcp-meta-value {
            font-size: 8pt !important;
            font-weight: 700 !important;
            color: #0f172a !important;
          }
          #receipt-print .rcp-student-info {
            padding: 4px 8px !important;
            background: #ffffff !important;
          }
          #receipt-print .rcp-student-row-4,
          #receipt-print .rcp-student-row {
            gap: 6px !important;
          }
          #receipt-print .rcp-fld-label {
            font-size: 6pt !important;
            font-weight: 700 !important;
            color: #64748b !important;
            text-transform: uppercase !important;
          }
          #receipt-print .rcp-fld-value {
            font-size: 8pt !important;
            font-weight: 700 !important;
            color: #0f172a !important;
          }
          #receipt-print .rcp-section-title {
            font-size: 7.5pt !important;
            padding: 2px 6px !important;
            margin-top: 3px !important;
          }
          #receipt-print .rcp-table {
            width: 100% !important;
            border-collapse: collapse !important;
            font-size: 7.5pt !important;
          }
          #receipt-print .rcp-table th {
            padding: 2px 5px !important;
            font-size: 7pt !important;
            font-weight: 700 !important;
            background: #f1f5f9 !important;
            color: #1e293b !important;
            border-bottom: 1px solid #cbd5e1 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #receipt-print .rcp-table td {
            padding: 1.5px 5px !important;
            font-size: 7.5pt !important;
            border-bottom: 1px solid #e2e8f0 !important;
            color: #0f172a !important;
          }
          #receipt-print .rcp-td-center {
            font-size: 7.5pt !important;
          }
          #receipt-print .rcp-td-month {
            font-size: 7pt !important;
          }
          #receipt-print .rcp-tfoot-row td {
            padding: 3px 5px !important;
            border-top: 1.5px solid #1e40af !important;
            background: #f8fafc !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #receipt-print .rcp-tfoot-label {
            font-size: 7.5pt !important;
            font-weight: 800 !important;
          }
          #receipt-print .rcp-tfoot-val {
            font-size: 8pt !important;
            font-weight: 800 !important;
          }
          #receipt-print .rcp-summary {
            display: grid !important;
            grid-template-columns: 1fr 270px !important;
            border-top: 1px solid #cbd5e1 !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          #receipt-print .rcp-summary-left {
            padding: 3px 6px !important;
          }
          #receipt-print .rcp-summary-right {
            padding: 3px 8px !important;
            background: #f8fafc !important;
            min-width: 270px !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #receipt-print .rcp-aw-label {
            font-size: 6pt !important;
            font-weight: 700 !important;
            color: #64748b !important;
          }
          #receipt-print .rcp-aw-value {
            font-size: 7.5pt !important;
            font-weight: 600 !important;
            color: #1e293b !important;
          }
          #receipt-print .rcp-sum-row {
            display: flex !important;
            justify-content: space-between !important;
            align-items: center !important;
            padding: 1.5px 0 !important;
            font-size: 7.5pt !important;
          }
          #receipt-print .rcp-sum-row span:first-child {
            white-space: nowrap !important;
            padding-right: 6px !important;
          }
          #receipt-print .rcp-sum-total {
            font-size: 8.5pt !important;
            padding-top: 2px !important;
            font-weight: 800 !important;
            color: #1e40af !important;
          }
          #receipt-print .rcp-sum-note {
            font-size: 6.5pt !important;
            padding-left: 8px !important;
            color: #64748b !important;
          }
          #receipt-print .rcp-sum-payable {
            font-size: 8.5pt !important;
            font-weight: 800 !important;
            color: #1e40af !important;
          }
          #receipt-print .rcp-sigs {
            display: grid !important;
            grid-template-columns: 1fr 1fr 1fr !important;
            padding: 4px 10px 4px !important;
            gap: 12px !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          #receipt-print .rcp-sig-line {
            height: 14px !important;
            border-bottom: 1.5px solid #94a3b8 !important;
          }
          #receipt-print .rcp-sig-img {
            height: 14px !important;
            max-width: 80px !important;
          }
          #receipt-print .rcp-sig-label {
            font-size: 6.5pt !important;
            font-weight: 700 !important;
            color: #475569 !important;
          }
          #receipt-print .rcp-sig-name {
            font-size: 7.5pt !important;
            font-weight: 700 !important;
          }
          #receipt-print .rcp-footer {
            padding: 3px 8px 4px !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          #receipt-print .rcp-footer-line {
            margin-bottom: 3px !important;
          }
          #receipt-print .rcp-footer-text {
            font-size: 7.5pt !important;
            font-weight: 800 !important;
            color: #1e40af !important;
          }
          #receipt-print .rcp-footer-small {
            font-size: 6pt !important;
            color: #64748b !important;
          }
          #receipt-print .rcp-history {
            display: none !important;
          }
        }
        @media screen {
          #receipt-print { display: none !important; }
        }
      `}</style>
    </div>
  );
}

/* ========== RECEIPT CONTENT COMPONENT ========== */

function ReceiptContent({ payment, school, copyLabel, forPrint, showHistory, allPayments, receipt }: {
  payment: PaymentRow; school: SchoolProfile | null;
  copyLabel?: string; forPrint?: boolean; showHistory?: boolean; allPayments?: PaymentRow[];
  receipt?: any;
}) {
  const payments = allPayments || [payment];
  // Authoritative receipt (immutable snapshots + validated equations).
  // Falls back to the legacy invoice-state derivation only when the
  // receipt API is unreachable.
  const rz = receipt || null;
  const received = rz ? Number(rz.summary?.cash_received ?? payment.amount) : (Number(payment.amount) || 0);
  const totalReceived = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);

  let prevRows: any[] = [];
  let tableItems: any[];
  let bannerPayable: number; let bannerReceived: number; let bannerDue: number;
  let sumPrevPaid = 0; let sumCurPaid = 0; let sumConsumed = 0; let sumNewAdv = 0;
  if (rz) {
    prevRows = (rz.previous_dues || []).map((r: any) => ({
      head: r.from_session ? `${r.fee_head || 'Fee'} (${r.from_session})` : (r.fee_head || 'Fee'),
      month: r.month || '-',
      gross: Number(r.due_before || 0), discount: 0, fine: 0,
      net: Number(r.due_before || 0),
      paidNow: Number(r.paid_now || 0), dueAfter: Number(r.due_after || 0),
    }));
    tableItems = (rz.current_items || []).map((r: any) => {
      const g = Number(r.gross || 0);
      const d = Number(r.discount || 0);
      const f = Number(r.fine || 0);
      const net = g - d;
      return {
        head: r.fee_head || 'Fee', month: r.month || '-',
        gross: g, discount: d,
        discount_type: r.discount_type || 'fixed', discount_value: Number(r.discount_value || 0),
        benefit_type: r.benefit_type || 'plain',
        benefit_label: r.benefit_label || '',
        counter_discount: Number(r.discount_applied_this_payment || 0),
        fine: f,
        net,
        paidNow: Number(r.paid_now || 0), dueAfter: Math.max(0, net - Number(r.paid_now || 0)),
      };
    });
    sumPrevPaid = Number(rz.summary?.prev_paid || 0);
    sumCurPaid = Number(rz.summary?.current_paid || 0);
    sumConsumed = Number(rz.summary?.advance_consumed || 0);
    sumNewAdv = Number(rz.summary?.new_advance || 0);
    bannerPayable = Number(rz.summary?.total_payable || 0);
    bannerReceived = received;
    bannerDue = Number(rz.summary?.remaining_due || 0);
  } else {
    const allInvoiceItems = (payment as any).invoice_items || [];
    const sortedInvoiceItems = [...allInvoiceItems].sort((a: any, b: any) => {
      const ai = BS_MONTHS_ENGLISH.indexOf(a.month);
      const bi = BS_MONTHS_ENGLISH.indexOf(b.month);
      if (ai !== bi) return ai - bi;
      return (a.fee_head_name || '').localeCompare(b.fee_head_name || '');
    });
    const touched = sortedInvoiceItems.filter((i: any) => (Number(i.this_payment) || 0) > 0);
    const rows = (touched.length > 0 ? touched : sortedInvoiceItems).map((i: any) => {
      const gross = Number(i.amount) || 0;
      const disc = Number(i.discount) || 0;
      const fineAmt = Number(i.fine) || 0;
      const net = gross;
      return {
        head: i.fee_head_name || 'Fee', month: i.month || '-',
        gross, discount: disc, fine: fineAmt, net,
        paidNow: Number(i.this_payment) || 0,
        dueAfter: Math.max(0, net - (Number(i.amount_paid) || 0)),
      };
    });
    tableItems = rows;
    const tNet = rows.reduce((s: number, r: any) => s + r.net, 0);
    const tPaid = rows.reduce((s: number, r: any) => s + r.paidNow, 0);
    const tFine = rows.reduce((s: number, r: any) => s + r.fine, 0);
    bannerPayable = tNet + tFine; bannerReceived = received;
    bannerDue = Math.max(0, tNet + tFine - tPaid);
    sumCurPaid = tPaid;
  }

  const allRows = [...prevRows, ...tableItems];
  const tGross = allRows.reduce((s: number, r: any) => s + r.gross, 0);
  const tDisc = allRows.reduce((s: number, r: any) => s + r.discount, 0);
  const tFine = allRows.reduce((s: number, r: any) => s + r.fine, 0);
  const tNet = allRows.reduce((s: number, r: any) => s + r.net, 0);
  const tPaidNow = allRows.reduce((s: number, r: any) => s + r.paidNow, 0);
  const tDue = allRows.reduce((s: number, r: any) => s + r.dueAfter, 0);
  // Reductions grouped by WHY, so the receipt names Scholarship vs Sibling vs
  // Discount instead of one anonymous total. A line can carry a named benefit
  // AND a counter discount for this payment; the counter share is snapshotted
  // separately (discount_applied_this_payment) so each lands in its own row.
  const counterOf = (r: any) => Number(r.counter_discount ?? r.discount_applied_this_payment ?? 0) || 0;
  const namedBenefitRow = (r: any) => {
    const custom = (r.benefit_label || '').trim();
    const t = String(r.benefit_type || '');
    return Boolean(custom) || (Boolean(BENEFIT_LABEL[t]) && t !== 'plain');
  };
  const plainDiscount = tableItems.reduce((s: number, r: any) => {
    const { base, counter } = concessionParts(r.discount, counterOf(r));
    return s + (namedBenefitRow(r) ? 0 : base) + counter;
  }, 0);
  const reductionRows = (() => {
    const byType = new Map<string, { label: string; total: number }>();
    for (const r of tableItems) {
      const { base } = concessionParts(r.discount, counterOf(r));
      if (base <= 0) continue;
      if (!namedBenefitRow(r)) continue;
      const custom = (r.benefit_label || '').trim();
      const type = r.benefit_type || 'plain';
      const key = custom ? `${type}:${custom}` : type;
      const entry = byType.get(key) || { label: custom || BENEFIT_LABEL[type] || 'Discount', total: 0 };
      entry.total += base;
      byType.set(key, entry);
    }
    return [...byType.values()].sort((a, b) => b.total - a.total);
  })();

  const MONTH_ORDER = ['Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];
  const FEE_HEAD_ORDER = ['Tuition Fee', 'Exam Fee', 'Computer Lab Fee', 'Library Fee', 'Admission Fee'];
  const collapsedRows = useMemo(() => {
    const byHead: Record<string, any[]> = {};
    for (const row of allRows) {
      const head = row.head || 'Other';
      if (!byHead[head]) byHead[head] = [];
      byHead[head].push(row);
    }
    return Object.entries(byHead)
      .sort((a, b) => {
        const ia = FEE_HEAD_ORDER.indexOf(a[0]);
        const ib = FEE_HEAD_ORDER.indexOf(b[0]);
        if (ia >= 0 && ib >= 0) return ia - ib;
        if (ia >= 0) return -1;
        if (ib >= 0) return 1;
        return a[0].localeCompare(b[0]);
      })
      .map(([head, rows]) => {
        const discRows = rows.filter(r => Number(r.discount) > 0);
        const months = rows.map(r => r.month || '-').filter(Boolean);
        const uniqueMonths = Array.from(new Set(months));
        const dedupedMonths = uniqueMonths.filter((m, idx, arr) => arr.indexOf(m) === idx);
        const monthText = dedupedMonths.join(', ');
        const pctRate = (() => {
          const pctRow = rows.find(r => String(r.discount_type || '').toLowerCase() === 'percentage' && Number(r.discount_value || 0) > 0);
          return pctRow ? Number(pctRow.discount_value) : rows.some(r => Number(r.discount) > 0) ? rows.reduce((s, r) => s + (Number(r.discount_value) || 0), 0) : 0;
        })();
        return {
          head,
          month: monthText,
          gross: rows.reduce((s, r) => s + (Number(r.gross) || 0), 0),
          discount: rows.reduce((s, r) => s + (Number(r.discount) || 0), 0),
          discount_type: rows[0]?.discount_type || 'fixed',
          discount_value: pctRate,
          benefitType: String(discRows[0]?.benefit_type || 'plain'),
          benefitName: (discRows[0]?.benefit_label || '').trim() || BENEFIT_LABEL[String(discRows[0]?.benefit_type || 'plain')] || (rows.some(r => Number(r.discount) > 0) ? 'Discount' : ''),
          fine: rows.reduce((s, r) => s + (Number(r.fine) || 0), 0),
          net: rows.reduce((s, r) => s + (Number(r.net) || 0), 0),
          paidNow: rows.reduce((s, r) => s + (Number(r.paidNow) || 0), 0),
          dueAfter: rows.reduce((s, r) => s + (Number(r.dueAfter) || 0), 0),
        };
      });
  }, [allRows]);

  return (
    <div className="rcp">
      {copyLabel && <div className="rcp-watermark">{copyLabel}</div>}
      <div className="rcp-header">
        <div className="rcp-header-inner">
          <div className="rcp-school-icon">
            {(school as any)?.logo ? (
              <img src={(school as any).logo} alt="School Logo" />
            ) : (
              <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4.26 10.147a60.436 60.436 0 00-.491 6.347A48.627 48.627 0 0112 20.904a48.627 48.627 0 018.232-4.41 60.46 60.46 0 00-.491-6.347m-15.482 0a50.57 50.57 0 00-2.658-.813A59.905 59.905 0 0112 3.493a59.902 59.902 0 0110.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.697 50.697 0 0112 13.489a50.702 50.702 0 017.74-3.342M6.75 15a.75.75 0 100-1.5.75.75 0 000 1.5zm0 0v-3.675A55.378 55.378 0 0112 8.443m-7.007 11.55A5.981 5.981 0 006.75 15.75v-1.5" /></svg>
            )}
          </div>
          <div className="rcp-header-text">
            <div className="rcp-school-name">{school?.name || 'School Name' }</div>
            <div className="rcp-school-sub">{school?.address || ''}</div>
            <div className="rcp-school-contact">
              {school?.phone ? `📞 ${school.phone}` : ''}
              {school?.phone && school?.email ? ' | ' : ''}
              {school?.email ? `✉️ ${school.email}` : ''}
              {school?.email && school?.website ? ' | ' : ''}
              {school?.website ? `🌐 ${school.website}` : ''}
            </div>
          </div>
          {(String((payment as any)?.status || '') === 'Reversed' || (payment as any)?.is_reversed)
            ? <div className="rcp-paid-stamp" style={{ background: '#dc2626' }}>REVERSED — VOID</div>
            : <div className="rcp-paid-stamp">PAID</div>}
        </div>
      </div>
      <div className="rcp-title-bar">
        <span className="rcp-title-text">Student Fee Receipt</span>
      </div>
      <div className="rcp-meta">
        <div className="rcp-meta-item">
          <span className="rcp-meta-label">Receipt No</span>
          <span className="rcp-meta-value rcp-mono">{payment.receipt_no || payment.payment_no}</span>
        </div>
        <div className="rcp-meta-item">
          <span className="rcp-meta-label">Date (BS)</span>
          <span className="rcp-meta-value rcp-mono">{payment.date_bs || '-' }</span>
        </div>
        <div className="rcp-meta-item">
          <span className="rcp-meta-label">Payment Time</span>
          <span className="rcp-meta-value rcp-mono">{payment.created_at_time || '-' }</span>
        </div>
      </div>
      <div className="rcp-student-info">
        <div className="rcp-student-row">
          <div className="rcp-field"><span className="rcp-fld-label">Student Name</span><span className="rcp-fld-value">{payment.student_name}</span></div>
          <div className="rcp-field"><span className="rcp-fld-label">Admission No</span><span className="rcp-fld-value rcp-mono">{payment.student_admission}</span></div>
          <div className="rcp-field"><span className="rcp-fld-label">Class / Section</span><span className="rcp-fld-value">{payment.class_name}{payment.section_name ? ` - ${payment.section_name}` : ''}</span></div>
          <div className="rcp-field"><span className="rcp-fld-label">Roll No</span><span className="rcp-fld-value rcp-mono">{payment.roll_no || '-' }</span></div>
        </div>
        <div className="rcp-student-row" style={{ marginTop: 6 }}>
          <div className="rcp-field"><span className="rcp-fld-label">Guardian Name</span><span className="rcp-fld-value">{payment.father_name || '-' }</span></div>
          <div className="rcp-field"><span className="rcp-fld-label">Mobile</span><span className="rcp-fld-value rcp-mono">{payment.guardian_phone || '-' }</span></div>
          <div className="rcp-field"><span className="rcp-fld-label">Academic Session</span><span className="rcp-fld-value" style={{ color: '#1e40af', fontWeight: 700 }}>{payment.academic_year_name || '-' }</span></div>
          <div className="rcp-field"><span className="rcp-fld-label">Payment Mode</span><span className="rcp-fld-value">{MODE_LABELS[payment.payment_mode] || payment.payment_mode}</span></div>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 0, background: '#f0fdf4', borderTop: '1px solid #bbf7d0', borderBottom: '1px solid #bbf7d0' }}>
        <div style={{ padding: '6px 12px', textAlign: 'center', borderRight: '1px solid #bbf7d0' }}>
          <div style={{ fontSize: 7, fontWeight: 700, color: '#166534', textTransform: 'uppercase', letterSpacing: 0.5 }}>Total Payable (this bill)</div>
          <div style={{ fontSize: 12, fontWeight: 800, color: '#15803d' }}>NPR {bannerPayable.toLocaleString()}</div>
        </div>
        <div style={{ padding: '6px 12px', textAlign: 'center', borderRight: '1px solid #bbf7d0' }}>
          <div style={{ fontSize: 7, fontWeight: 700, color: '#166534', textTransform: 'uppercase', letterSpacing: 0.5 }}>Amount Received</div>
          <div style={{ fontSize: 12, fontWeight: 800, color: '#16a34a' }}>NPR {bannerReceived.toLocaleString()}</div>
        </div>
        <div style={{ padding: '6px 12px', textAlign: 'center' }}>
          <div style={{ fontSize: 7, fontWeight: 700, color: '#166534', textTransform: 'uppercase', letterSpacing: 0.5 }}>Remaining Due (bill)</div>
          <div style={{ fontSize: 12, fontWeight: 800, color: bannerDue > 0 ? '#dc2626' : '#16a34a' }}>NPR {bannerDue.toLocaleString()}</div>
        </div>
      </div>
      <div className="rcp-table-wrap">
        <div className="rcp-section-title" style={{ background: '#fef2f2', color: '#b91c1c', borderLeft: '4px solid #dc2626', padding: '4px 8px', fontWeight: 800, fontSize: 10, letterSpacing: '0.5px', marginTop: 6 }}>FEE DETAILS</div>
        <table className="cute-table rcp-table"><caption className="cute-caption">📋 Fee Receipts</caption>
          <thead>
            <tr>
              <th className="rcp-th-center" style={{ width: 24 }}>#</th>
              <th>Fee Heading</th>
              <th>Month</th>
              <th style={{ textAlign: 'right' }}>Fee Amount</th>
              <th style={{ textAlign: 'right' }}>Net Payable</th>
              <th style={{ textAlign: 'right' }}>Total Paid</th>
              <th style={{ textAlign: 'right' }}>Due</th>
            </tr>
          </thead>
          <tbody>
            {collapsedRows.map((item, i) => {
              const rowClass = i % 2 === 0 ? 'rcp-tr-even' : 'rcp-tr-odd';
              return (
                <tr key={item.head + '-' + i} className={rowClass}>
                  <td className="rcp-td-center">{i + 1}</td>
                  <td className="rcp-td-fee">
                    {item.head}
                  </td>
                  <td className="rcp-td-month">{item.month}</td>
                  <td style={{ textAlign: 'right' }} className="rcp-mono">NPR {item.gross.toLocaleString()}</td>
                  <td style={{ textAlign: 'right' }} className="rcp-mono">NPR {item.net.toLocaleString()}</td>
                  <td style={{ textAlign: 'right' }} className="rcp-mono rcp-text-green">NPR {item.paidNow.toLocaleString()}</td>
                  <td style={{ textAlign: 'right' }} className={`rcp-mono ${item.dueAfter > 0 ? 'rcp-text-red' : ''}`}>{item.dueAfter > 0 ? `NPR ${item.dueAfter.toLocaleString()}` : '-'}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="rcp-tfoot-row">
              <td colSpan={3} style={{ textAlign: 'right', fontWeight: 700, color: '#1e40af', textTransform: 'uppercase', letterSpacing: '0.5px', fontSize: 8 }}>Total</td>
              <td style={{ textAlign: 'right' }} className="rcp-mono">NPR {tGross.toLocaleString()}</td>
              <td style={{ textAlign: 'right' }} className="rcp-mono">NPR {tNet.toLocaleString()}</td>
              <td style={{ textAlign: 'right' }} className="rcp-mono rcp-text-green">NPR {tPaidNow.toLocaleString()}</td>
              <td style={{ textAlign: 'right' }} className="rcp-mono rcp-text-red">NPR {tDue.toLocaleString()}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="rcp-summary">
        <div className="rcp-summary-left">
          <div className="rcp-amount-words">
            <span className="rcp-aw-label">Amount in Words</span>
            <span className="rcp-aw-value">{amountInWords(received)}</span>
          </div>
          {payment.remarks && (
            <div className="rcp-remarks">
              <span className="rcp-remarks-label">Remarks:</span> {payment.remarks}
            </div>
          )}
        </div>
        <div className="rcp-summary-right">
          <div className="rcp-sum-row"><span>Total Fee</span><span className="rcp-mono">NPR {(prevRows.reduce((s: number, r: any) => s + r.gross, 0) + tableItems.reduce((s: number, r: any) => s + r.gross, 0)).toLocaleString()}</span></div>
          {plainDiscount > 0 && <div className="rcp-sum-row"><span>Discount</span><span className="rcp-mono rcp-text-green">- NPR {plainDiscount.toLocaleString()}</span></div>}
          {reductionRows.map(r => (
            <div key={r.label} className="rcp-sum-row"><span>{r.label}</span><span className="rcp-mono rcp-text-green">- NPR {r.total.toLocaleString()}</span></div>
          ))}
          <div className="rcp-sum-row"><span>Fine</span><span className="rcp-mono rcp-text-red">+ NPR {tFine.toLocaleString()}</span></div>
          {sumConsumed > 0 && <div className="rcp-sum-row"><span>Advance Adjusted (prior balance)</span><span className="rcp-mono">NPR {sumConsumed.toLocaleString()}</span></div>}
          <div className="rcp-sum-row rcp-sum-total"><span>Total Payable (this bill)</span><span className="rcp-mono">NPR {bannerPayable.toLocaleString()}</span></div>
          <div className="rcp-sum-row"><span>Amount Received</span><span className="rcp-mono">NPR {received.toLocaleString()}</span></div>
          {sumNewAdv > 0 && <div className="rcp-sum-row"><span>Advance Kept (future dues)</span><span className="rcp-mono">NPR {sumNewAdv.toLocaleString()}</span></div>}
          {bannerDue > 0 && <div className="rcp-sum-row rcp-sum-red"><span>Remaining Due</span><span className="rcp-mono">NPR {bannerDue.toLocaleString()}</span></div>}
        </div>
      </div>
      {!forPrint && showHistory && payments.length > 0 && (
        <div className="rcp-history">
          <div className="rcp-history-title">PAYMENT HISTORY ({payments.length} receipt{payments.length > 1 ? 's' : ''})</div>
          <table className="cute-table rcp-table rcp-history-table"><caption className="cute-caption">📋 Fee Receipts</caption>
            <thead>
              <tr style={{ background: '#f0f9ff' }}>
                <th className="rcp-th-center">#</th>
                <th>Receipt No</th>
                <th>Date</th>
                <th>Mode</th>
                <th style={{ textAlign: 'right' }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p, i) => (
                <tr key={p.id} className={i % 2 === 0 ? 'rcp-tr-even' : 'rcp-tr-odd' }>
                  <td className="rcp-td-center">{i + 1}</td>
                  <td className="rcp-mono">{p.receipt_no || p.payment_no}</td>
                  <td>{formatBsDisplayShort(p.date_bs || adToBs(p.date)) || p.date_bs || p.date || '-' }</td>
                  <td>{MODE_LABELS[p.payment_mode] || p.payment_mode}</td>
                  <td style={{ textAlign: 'right' }} className="rcp-mono rcp-text-green">NPR {Number(p.amount).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="rcp-tfoot-row">
                <td colSpan={4} style={{ textAlign: 'right', fontWeight: 700, color: '#1e40af', textTransform: 'uppercase', letterSpacing: '0.5px', fontSize: 7 }}>Total Paid</td>
                <td style={{ textAlign: 'right' }} className="rcp-mono rcp-text-green">NPR {totalReceived.toLocaleString()}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <div className="rcp-sigs">
        <div className="rcp-sig">
          <div className="rcp-sig-line"></div>
          <div className="rcp-sig-label">Received By</div>
          <div className="rcp-sig-name">{payment.received_by_name || ''}</div>
        </div>
        <div className="rcp-sig">
          <div className="rcp-sig-line"></div>
          <div className="rcp-sig-label">Cashier</div>
        </div>
        <SignatureBlock
          image={school?.accountant_signature}
          name={school?.accountant_name}
          label="Authorized Signature"
        />
      </div>
      <div className="rcp-footer">
        <div className="rcp-footer-line"></div>
        <div className="rcp-footer-text">{school?.receipt_footer || 'Thank you for your payment!' }</div>
        <div className="rcp-footer-small">This is a computer-generated receipt. Please retain for your records.</div>
      </div>
      {forPrint && (
        <div className="rcp-qr">
          <span>QR<br/>Code</span>
        </div>
      )}
    </div>
  );
}
