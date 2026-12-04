import { printCompactReceipt } from "../utils/printCompactReceipt";
import React, { useEffect, useState, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import NepaliDateField from '../components/NepaliDateField';
import toast from 'react-hot-toast';
import { payments, students, invoices, feeStructures, schoolSetup, scholarshipApi, classrooms as classroomsApi, sections as sectionsApi, refunds } from '../api';
import { useAuth } from '../context/AuthContext';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import { getCurrentBsFormatted, getCurrentAdFormatted, getCurrentBsDateObject, BS_MONTHS_ENGLISH, adToBs, formatBsDisplayShort } from '../utils/nepaliDate';
import { amountInWords } from '../utils/numberToWords';
import { percentOf, discountLabel, concessionParts } from '../utils/money';
import { buildSignatureHtml } from '../utils/signatures';
import SignatureBlock from '../components/SignatureBlock';
import type { Student, SchoolProfile, Scholarship } from '../types';
import { BENEFIT_TYPES } from '../types';

/** Benefit code -> the wording a parent should see on a receipt. */
const BENEFIT_LABEL: Record<string, string> = Object.fromEntries(
  BENEFIT_TYPES.map(b => [b.value, b.label]),
);
/** Escape API/user text before injecting it into a generated print window. */
const escapeHtml = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[ch] as string));
import {
  THEMES, type Theme, PageHeader, StatCard, NoticeBar, SearchInput, Chips, Panel,
  SectionTitle, Th, Tr, LoadingState, EmptyState, Badge, Money, Field,
  GroupLabel, Modal, ModalFooter, inputCls, themeInputCls,
} from '../components/CuteUI';

const T: Theme = THEMES.sky;
const inp = themeInputCls(T);

interface FeeLine {
  fee_head_id: number; fee_head_name: string; fee_head_frequency: string; fee_head_condition: string;
  fee_head_collection_months?: string; amount: number;
  discount: number; fine: number; fine_waived?: number; paid: number; due: number; selected: boolean; month: string; invoice_id: number;
  exam_label?: string;
  backend_status?: string;
}
interface InvoiceRow {
  id: number; invoice_no: string; status: string; total: number;
  paid: number; due: number; items: FeeLine[]; expanded: boolean;
  amount_paid?: number;
}
interface FeeStructureFlat {
  fee_head_id: number; fee_head_name: string; fee_head_frequency: string;
  fee_head_condition: string;
  amount: number; collection_months?: string;
}
type Step = 'search' | 'collect' | 'receipt';

function PaymentHistoryRow({ payment, getModeLabel, onDelete, onPrint }: { payment: any; getModeLabel: (m: string) => string; onDelete: (id: number, no: string) => void; onPrint: (p: any) => void }) {
  const [open, setOpen] = useState(false);
  const items = payment.items || [];
  const isReversed = payment.is_reversed || payment.status === 'Reversed';
  return (
    <div className="relative bg-white/80 backdrop-blur-lg border border-sky-100/70 rounded-2xl shadow-sm overflow-hidden group hover:-translate-y-0.5 hover:shadow-md hover:border-sky-200 transition-all duration-200">
      <div className="flex items-center gap-2 px-3 py-2.5 hover:bg-sky-50/50 cursor-pointer transition-colors" onClick={() => setOpen(!open)}>
        <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-emerald-100 to-teal-100 text-emerald-600 flex items-center justify-center shrink-0">
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75" /></svg>
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-mono text-[10px] bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded-lg font-extrabold border border-emerald-100">{payment.payment_no}</span>
            <span className="text-[9px] text-slate-400 font-semibold">{formatBsDisplayShort(payment.date_bs) || payment.date_bs || payment.date}</span>
            <Badge tone="sky">{getModeLabel(payment.payment_mode)}</Badge>
          </div>
        </div>
        <span className="text-[10px] font-extrabold text-emerald-600 tabular-nums">Rs. {Number(payment.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
        <button onClick={(e) => { e.stopPropagation(); onPrint(payment); }}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-sky-50 to-indigo-50 text-sky-700 hover:from-sky-100 hover:to-indigo-100 border border-sky-200 hover:border-sky-300 text-[11px] font-bold transition-all shadow-sm hover:shadow-md shrink-0"
          title="Print invoice">
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a32.175 32.175 0 013.456 0m3.456 0a32.175 32.175 0 013.456 0m3.456 0a32.175 32.175 0 01-3.456 0m3.456 0a32.175 32.175 0 00-3.456 0m-12.96 0a32.175 32.175 0 013.456 0m3.456 0a32.175 32.175 0 013.456 0M3.6 13.829V19a2 2 0 002 2h.72m-.72 0h-.72m.72 0h.72m0 0h12.48m-12.48 0v-5.172m12.48 5.172v-5.172m0 0a2 2 0 012 2v3.036m0 0a2 2 0 01-2 2v-3.036m0 0h-.72m.72 0h.72m0 0h.72m0 0h-.72m12.48 0h.72m-.72 0h-.72m.72 0h.72m0 0h.72m0 0h-.72M3.6 8.657V4a2 2 0 012-2h.72m-.72 0h-.72m.72 0h.72m0 0h12.48m-12.48 0v4.657m12.48-4.657V4a2 2 0 00-2-2h-.72m.72 0h-.72m.72 0h.72m0 0h.72m0 0h-.72M3.6 8.657V4a2 2 0 012-2h.72" /></svg>
          <span>Print</span>
        </button>
        {!isReversed && <button onClick={(e) => { e.stopPropagation(); onDelete(payment.id, payment.payment_no); }}
          className="w-7 h-7 rounded-xl text-slate-300 hover:text-rose-500 hover:bg-rose-50 border border-transparent hover:border-rose-100 transition shrink-0 flex items-center justify-center"
          title="Reverse payment">
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
        </button>}
        {isReversed && <Badge tone="rose">Reversed</Badge>}
        <span className={`text-sky-300 text-[10px] transition-transform ${open ? 'rotate-180' : ''}`}>▾</span>
      </div>
      {open && items.length > 0 && (
        <div className="border-t border-sky-100 bg-sky-50/30">
          <div className="overflow-x-auto">
          <table className="cute-table w-full text-[10px]"><caption className="cute-caption">📋 Fee Collection</caption>
            <thead>
              <tr className="border-b border-sky-100">
                <Th align="left" className="py-1.5 px-3">Fee Head</Th>
                <Th align="left" className="py-1.5 px-3">Invoice</Th>
                <Th align="left" className="py-1.5 px-3">Month</Th>
                <Th align="right" className="py-1.5 px-3">Amount</Th>
              </tr>
            </thead>
            <tbody>
              {items.map((item: any, idx: number) => (
                <Tr key={idx} theme={T}>
                  <td className="py-1.5 px-3 font-semibold text-slate-700">{item.fee_head_name}</td>
                  <td className="py-1.5 px-3 text-slate-500 font-mono">{item.invoice_no || '-' }</td>
                  <td className="py-1.5 px-3 text-slate-500">{item.month || '-'}{item.exam_label ? ` (${item.exam_label})` : ''}</td>
                  <td className="py-1.5 px-3 text-right font-extrabold text-slate-800 font-mono">Rs. {Number(item.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                </Tr>
              ))}
            </tbody>
          </table>
          </div>
          {payment.discount > 0 && <div className="px-3 py-1.5 text-[9px] text-emerald-600 font-bold">Discount: -Rs. {Number(payment.discount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>}
          {payment.remarks && <div className="px-3 pb-2 pt-1 text-[9px] text-slate-400 font-semibold">Remarks: {payment.remarks}</div>}
        </div>
      )}
    </div>
  );
}

export default function FeeCollectionPage() {
  const { user } = useAuth();
  const { currentYear } = useActiveAcademicYear();
  const [step, setStep] = useState<Step>('search');
  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [allStudents, setAllStudents] = useState<any[]>([]);
  const [studentFeeMap, setStudentFeeMap] = useState<Record<string, {
    total_fee: number; total_paid: number; total_due: number; fully_paid: boolean;
    total_refunded?: number; status: string; total_discount?: number;
    is_scholarship?: boolean; scholarship_percent?: number; scholarship_amount?: number;
  }>>({});
  // Session-wide month view: one row per BS month with billed/paid/remaining.
  // Feeds the "Ashwin Remaining" stat and the Monthly Fee Summary panel so the
  // collection screen shows the whole roll's month money without selecting a
  // single student.
  const [monthlyData, setMonthlyData] = useState<{ month: string; gross: number; discount: number; fine: number; paid: number; net: number; due: number }[]>([]);
  const [loading, setLoading] = useState(false);
  // Set when an authoritative money source cannot be read. Submission is
  // blocked while this is non-empty — zero-on-error would hide real dues.
  const [feesLoadError, setFeesLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // React does not flush setState between two same-tick clicks — lock
  // synchronously so a double-click cannot create two payments.
  const submittingRef = useRef(false);
  // One idempotency key per LOGICAL payment attempt. A random key was generated
  // on every click, so a retry after a lost response became a second real
  // payment. Keep the key until the form is reset/changed; a confirmed replay
  // (pd.duplicate) is handled as a successful receipt.
  const idempotencyKeyRef = useRef<string | null>(null);
  // Rapid student clicks used to let an older slow load overwrite a newer one.
  const selectStudentRequestRef = useRef(0);
  const [generating, setGenerating] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetPrompt, setResetPrompt] = useState<null | {
    mode: 'student' | 'allSessions';
    stage: 1 | 2;
    parts: string[];
    invoices: number;
    payments: number;
    advances: number;
  }>(null);
  const [allClasses, setAllClasses] = useState<{ id: number; name: string; order: number }[]>([]);
  const [allSections, setAllSections] = useState<{ id: number; name: string }[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterSection, setFilterSection] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterScholarship, setFilterScholarship] = useState('');
  const [tablePage, setTablePage] = useState(1);
  const PAGE_SIZE = 20;

  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [studentInvoices, setStudentInvoices] = useState<InvoiceRow[]>([]);
  const [studentFeeStructures, setStudentFeeStructures] = useState<FeeStructureFlat[]>([]);
  const [allFeeItems, setAllFeeItems] = useState<FeeLine[]>([]);
  const [examMonths, setExamMonths] = useState<string[]>([]);
  const [loadingFees, setLoadingFees] = useState(false);
  const [outstandingData, setOutstandingData] = useState<any>(null);
  const [feeCalculationData, setFeeCalculationData] = useState<any>(null);
  // Authoritative consolidated bill (backend single source of truth).
  // Applicable -> Gross -> Discount -> Fine -> Previous Due -> TOTAL PAYABLE.
  const [billData, setBillData] = useState<any>(null);
  const [todayData, setTodayData] = useState<any>(null);
  const [monthRemaining, setMonthRemaining] = useState(0);
  const [remainingMonthName, setRemainingMonthName] = useState<string>('');

  const [discount, setDiscount] = useState(0);
  const [fixedDiscount, setFixedDiscount] = useState(0);
  const [scholarshipHint, setScholarshipHint] = useState('');
  const [fine, setFine] = useState(0);
  const [paymentMode, setPaymentMode] = useState('cash');
  const [remarks, setRemarks] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [dateBs, setDateBs] = useState(() => getCurrentBsFormatted());
  const [dateAd, setDateAd] = useState(() => getCurrentAdFormatted());
  const [receivedAmount, setReceivedAmount] = useState(0);
  const [receiptData, setReceiptData] = useState<any>(null);
  const [paymentHistory, setPaymentHistory] = useState<any[]>([]);
  const [refundHistory, setRefundHistory] = useState<any[]>([]);
  const [carryForwardDues, setCarryForwardDues] = useState<any[]>([]);
  const [carryForwardTotal, setCarryForwardTotal] = useState(0);

  // Collapsible UI sections (Fee Collection page) — each box + each fee-head
  // heading can be hidden/shown. Default = everything expanded so advance
  // months (Ashwin–Chaitra) are always visible for advance payment.
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());
  const [collapsedBreakdownHeads, setCollapsedBreakdownHeads] = useState<Set<string>>(new Set());
  const [collapsedHeadCards, setCollapsedHeadCards] = useState<Set<string>>(new Set());
  const toggleSection = (key: string) => {
    setCollapsedSections(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const toggleSetKey = (setter: React.Dispatch<React.SetStateAction<Set<string>>>, key: string) => {
    setter(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const eyeBtn = "px-2 py-1 bg-white/80 hover:bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-xl text-[12px] text-slate-400 hover:text-slate-600 transition shadow-sm";

  // --- Selective fee-charge delete (easy delete) ---
  // Delete mode reuses the month cards as delete checkboxes so the user can
  // tick any billed-but-unpaid charges and delete them in one go. Paid items
  // and unbilled (invoice_id=0) projections can never be deleted.
  const [deleteMode, setDeleteMode] = useState(false);
  const [deleteSel, setDeleteSel] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const deleteKey = (feeHeadId: number, month: string, invoiceId: number) =>
    `${feeHeadId}|${(month || '').trim()}|${invoiceId || 0}`;
  // Billed-unpaid AND unbilled-projection (virtual) rows can be deleted.
  // Billed ones are removed from storage; virtual ones are waived so they
  // never project/bill again until restored. Paid rows can never be deleted.
  const isDeletableItem = (item: FeeLine) =>
    Number(item.paid || 0) <= 0 && Number(item.amount || 0) > 0;
  const toggleDeleteItem = (item: FeeLine) => {
    if (!isDeletableItem(item)) return;
    const k = deleteKey(item.fee_head_id, item.month, item.invoice_id);
    setDeleteSel(prev => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  };
  const handleDeleteSelected = async () => {
    if (!selectedStudent || !currentYear?.id || deleteSel.size === 0 || deleting) return;
    const targets = allFeeItems.filter(i => deleteSel.has(deleteKey(i.fee_head_id, i.month, i.invoice_id)));
    const names = targets.map(t => `${t.fee_head_name}${t.month ? ` (${t.month})` : ''}`).join(', ');
    if (!window.confirm(`Delete ${targets.length} selected charge${targets.length > 1 ? 's' : ''}?\n\n${names}\n\nDelete bhayeko charge feri project/bill HUNE CHHAINA (restore nagaresamma). Paid item bhaye skip hunchha. Continue?`)) return;
    setDeleting(true);
    try {
      const res = await invoices.deleteItems({
        student_id: selectedStudent.id,
        academic_year: currentYear.id,
        items: targets.map(t => ({ fee_head_id: t.fee_head_id, month: (t.month || '').trim(), invoice_id: t.invoice_id })),
      });
      const d: any = res.data || {};
      const skipped = d.skipped || [];
      const gone = Number(d.deleted_items || 0) + Number(d.waived_items || 0);
      if (gone > 0) {
        toast.success(`Deleted ${gone} charge${gone === 1 ? '' : 's'} (won't bill again until restored)`);
      }
      if (skipped.length > 0) {
        toast(`Skipped ${skipped.length}: ${skipped.map((s: any) => `${s.fee_head_id}${s.month ? ` (${s.month})` : ''} — ${s.reason}`).join(', ')}`, { icon: '⚠️' });
      }
      if (gone === 0 && skipped.length === 0) toast.success('Nothing to delete');
      setDeleteSel(new Set());
      setDeleteMode(false);
      await selectStudent(selectedStudent);
      // Deleted charges affect dues/stats — refresh collection summaries too
      // so Today's Collection never shows stale numbers.
      try {
        const [statsRes, todayRes] = await Promise.allSettled([
          invoices.stats({ academic_year: currentYear?.id }),
          payments.todayCollection(),
        ]);
        if (statsRes.status === 'fulfilled') {
          const d = statsRes.value.data;
          setStudentFeeMap(d.students || {});
          setMonthlyData(d.monthly || []);
        }
        if (todayRes.status === 'fulfilled') setTodayData(todayRes.value.data);
      } catch (err: any) {}
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Delete failed');
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => {
    // Wait for the academic year. This effect used to run once with
    // `currentYear` still null and then again the moment it resolved, so every
    // one of these seven requests - including the per-student fee scan behind
    // `invoices.stats` - was issued twice and the first answer was thrown away.
    if (!currentYear?.id) return;

    const loadData = async () => {
      setLoading(true);
      try {
        const currentYearId = currentYear.id;

        const [schoolRes, studentsRes, statsRes, classRes, secRes, todayRes] = await Promise.allSettled([
          schoolSetup.getProfile(),
          students.list({ page_size: 500, academic_year: currentYearId }),
          invoices.stats({ academic_year: currentYearId, current_bs_month: BS_MONTHS_ENGLISH[bsMonthIdx] || 'Baisakh' }),
          classroomsApi.list(),
          sectionsApi.list({ page_size: 500 }),
          payments.todayCollection(),
        ]);
        if (schoolRes.status === 'fulfilled') setSchool(schoolRes.value.data);
        if (studentsRes.status === 'fulfilled') setAllStudents((studentsRes.value.data.results || []).filter((s: any) => s.is_active));
        if (statsRes.status === 'fulfilled') {
          const d = statsRes.value.data;
          setStudentFeeMap(d.students || {});
          setMonthlyData(d.monthly || []);
        }
        if (classRes.status === 'fulfilled') setAllClasses(classRes.value.data.results || []);
        if (secRes.status === 'fulfilled') setAllSections(secRes.value.data.results || []);
        if (todayRes.status === 'fulfilled') setTodayData(todayRes.value.data);
      } catch (err: any) {}
      setLoading(false);
    };
    loadData();
  }, [currentYear?.id]);

  const uniqueClasses = [...allClasses].sort((a, b) => a.order - b.order).map(c => [String(c.id), c.name] as [string, string]);

  const uniqueSections = allSections.map(s => s.name).filter(Boolean).sort();

  const studentFeeStats = useMemo(() => {
    const all = allStudents.map(s => studentFeeMap[String(s.id)]);
    const totalFee = all.reduce((sum, f) => sum + (f?.total_fee || 0), 0);
    const totalPaid = all.reduce((sum, f) => sum + (f?.total_paid || 0), 0);
    const totalDue = all.reduce((sum, f) => sum + (f?.total_due || 0), 0);
    // The summary API already sorts every student into paid / partial / unpaid.
    // The old counts treated "has paid at least one rupee" as Fully Paid and
    // hard-coded partial to 0, so the header claimed 20 settled students and
    // 179 unpaid while every single one of them still owes money. Students
    // missing from the map only count as unpaid once stats have answered —
    // otherwise the chips flash "179 unpaid" for the second before they load.
    const statsLoaded = Object.keys(studentFeeMap).length > 0;
    const statusOf = (f: any): 'paid' | 'partial' | 'unpaid' =>
      f?.status || ((f?.total_paid || 0) <= 0 ? 'unpaid' : ((f?.total_due || 0) > 0 ? 'partial' : 'paid'));
    const paid = all.filter(f => f && statusOf(f) === 'paid').length;
    const partial = all.filter(f => f && statusOf(f) === 'partial').length;
    const unpaid = all.filter(f => (f ? statusOf(f) === 'unpaid' : statsLoaded)).length;
    return { total: allStudents.length, paid, partial, unpaid, totalFee, totalPaid, totalDue };
  }, [allStudents, studentFeeMap]);

  /**
   * Who holds a scholarship, and what it has actually saved them this session.
   *
   * Two figures, because they answer two different questions. The percentage is
   * the promise on the student's record; `scholarship_amount` is the money the
   * engine has actually waived on charges raised so far. Reading only the first
   * would let a scholarship look granted while no invoice reflected it - which is
   * exactly what happened before the concession was wired into the engine.
   */
  const scholarshipStats = useMemo(() => {
    const holders = allStudents
      .map(s => studentFeeMap[String(s.id)])
      .filter(f => f?.is_scholarship);
    return {
      count: holders.length,
      waived: holders.reduce((sum, f) => sum + (f?.scholarship_amount || 0), 0),
    };
  }, [allStudents, studentFeeMap]);

  const filteredStudents = useMemo(() => allStudents.filter(s => {
    if (filterClass && String(s.current_class) !== filterClass) return false;
    if (filterSection && s.section_name !== filterSection) return false;
    if (filterStatus) {
      const fee = studentFeeMap[String(s.id)];
      // Same classification the summary API sends, so the chip counts, the row
      // badges and this filter can never disagree with each other.
      const st = fee?.status
        || ((fee?.total_paid || 0) <= 0 ? 'unpaid' : ((fee?.total_due || 0) > 0 ? 'partial' : 'paid'));
      if (st !== filterStatus) return false;
    }
    if (filterScholarship) {
      // Read the flag off the fee record first, then the student row: the fee
      // screens are the authority on money, and they are also what a Scholarship
      // record writes through to.
      const isScholar = !!studentFeeMap[String(s.id)]?.is_scholarship || !!s.is_scholarship;
      if (filterScholarship === 'yes' && !isScholar) return false;
      if (filterScholarship === 'no' && isScholar) return false;
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const match = s.full_name?.toLowerCase().includes(q)
        || s.first_name?.toLowerCase().includes(q)
        || s.admission_no?.toLowerCase().includes(q)
        || s.roll_no?.toLowerCase().includes(q)
        || s.father_name?.toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  }).sort((a, b) => {
    const ga = a.class_order || 0;
    const gb = b.class_order || 0;
    if (ga !== gb) return ga - gb;
    const ra = Number(a.roll_no || 0);
    const rb = Number(b.roll_no || 0);
    return ra - rb;
  }), [allStudents, filterClass, filterSection, filterStatus, filterScholarship, searchQuery, studentFeeMap]);

  const totalPages = Math.ceil(filteredStudents.length / PAGE_SIZE);
  // Deleting/filtering students can leave the page index past the end, which
  // rendered an empty table with "Showing 41-20 of 20".
  useEffect(() => {
    const maxPage = Math.max(1, totalPages);
    if (tablePage > maxPage) setTablePage(maxPage);
  }, [tablePage, totalPages]);
  const pagedStudents = useMemo(() => filteredStudents.slice((tablePage - 1) * PAGE_SIZE, tablePage * PAGE_SIZE), [filteredStudents, tablePage]);

  const feeStats = studentFeeStats;

  // The list of students arrives in ~200ms, but the per-student fee summary
  // behind `invoices.stats` takes 1-3s. The whole page used to wait for it
  // before rendering anything - leaving a lone "Loading student fee data…"
  // card on every reload. Now the form, panels and student rows render
  // immediately and only the money columns flash a placeholder until the
  // summary lands. A non-empty map means stats has answered at least once, so
  // a later Refresh keeps showing the last good numbers while it re-fetches.
  const feeReady = !loading || Object.keys(studentFeeMap).length > 0;

  const getMonthIndex = (month: string): number => {
    const trimmed = (month || '').trim();
    const idx = BS_MONTHS_ENGLISH.indexOf(trimmed);
    return idx >= 0 ? idx + 1 : 0;
  };

  const getCurrentBSInfo = () => {
    try {
      const today = getCurrentBsDateObject();
      const bsDate = `${today.year}-${String(today.month + 1).padStart(2, '0')}-${String(today.day).padStart(2, '0')}`;
      const bsMonthName = BS_MONTHS_ENGLISH[today.month] || BS_MONTHS_ENGLISH[0];
      return { bsYear: today.year, bsMonthIdx: today.month, bsMonthName, bsDate };
    } catch (err: any) {
      return { bsYear: 2083, bsMonthIdx: 0, bsMonthName: 'Baisakh', bsDate: '' };
    }
  };

   const currentBS = getCurrentBSInfo();
   const bsMonthIdx = currentBS.bsMonthIdx;

  // Current BS month's whole-roll remaining, straight from the backend's
  // monthly roll-up (not the selected student's allFeeItems).
  const curMonthName = BS_MONTHS_ENGLISH[bsMonthIdx] || 'Baisakh';
  const curMonthRow = monthlyData.find(r => r.month === curMonthName);
  const curMonthRemaining = Number(curMonthRow?.due || 0);

  // Whole-roll month view for the Monthly Fee Summary panel. `monthly` only
  // covers the twelve named months, while the session totals also carry
  // one-time charges (admission, form fill-up …) that belong to no month — so
  // the gap between the two is shown as its own row instead of silently
  // making the table foot short of the Total Billed card above it.
  const curMonthIdx = getMonthIndex(curMonthName);
  const monthSums = useMemo(() => ({
    billed: monthlyData.reduce((s, r) => s + Number(r.net || 0), 0),
    paid: monthlyData.reduce((s, r) => s + Number(r.paid || 0), 0),
    due: monthlyData.reduce((s, r) => s + Number(r.due || 0), 0),
  }), [monthlyData]);
  const oneTimeBilled = (feeStats.totalFee || 0) - monthSums.billed;
  const oneTimePaid = (feeStats.totalPaid || 0) - monthSums.paid;
  const oneTimeDue = (feeStats.totalDue || 0) - monthSums.due;

  // Address-bar shows the system's own URL for each screen: the collect form
  // lives at /finance/fee-collection/final, the search screen at
  // /finance/fee-collection. history.pushState only swaps the URL — it does not
  // re-run React Router (whose <Routes key=pathname> would remount the page and
  // wipe the in-progress collection form).
  useEffect(() => {
    const target = step === 'collect' && selectedStudent
      ? '/finance/fee-collection/final'
      : '/finance/fee-collection';
    if (window.location.pathname !== target) {
      window.history.replaceState(null, '', target);
    }
  }, [step, selectedStudent]);

    useEffect(() => {
      const currentMonthName = BS_MONTHS_ENGLISH[bsMonthIdx];
      let total = 0;
      let paid = 0;
      for (const item of allFeeItems) {
        if ((item.month || '').trim() === currentMonthName) {
          total += item.amount;
          paid += item.paid;
        }
      }
      setMonthRemaining(Math.max(0, total - paid));
      setRemainingMonthName(currentMonthName);
    }, [allFeeItems, bsMonthIdx]);

    useEffect(() => {
      if (outstandingData) {
        const monthName = outstandingData.current_month || '';
        setRemainingMonthName(monthName);
        setMonthRemaining(outstandingData.total_due || 0);
      }
    }, [outstandingData]);

   const getMonthsForFrequency = (frequency: string): string[] => {
    switch (frequency) {
      case 'monthly':
        return [...BS_MONTHS_ENGLISH];
      case 'quarterly':
        return BS_MONTHS_ENGLISH.filter((_, i) => i % 3 === 0);
      case 'half_yearly':
        return BS_MONTHS_ENGLISH.filter((_, i) => i % 6 === 0);
      case 'one_time':
        return ['Baisakh'];
      default:
        return [...BS_MONTHS_ENGLISH];
    }
  };

  const parseCollectionMonths = (collectionMonths: string, condition?: string, examMonths?: string[]): string[] => {
    if (condition === 'exam') {
      // Respect the fee structure's configured collection months (e.g. quarterly
      // calendar) so the collect screen follows the structure; fall back to
      // exam-schedule months only when none are configured.
      if (collectionMonths && collectionMonths.trim()) {
        return collectionMonths.split(',').map(m => m.trim()).filter(Boolean);
      }
      if (examMonths && examMonths.length > 0) {
        return [...examMonths];
      }
      return [];
    }
    if (!collectionMonths || !collectionMonths.trim()) {
      return [...BS_MONTHS_ENGLISH];
    }
    const months = collectionMonths.split(',').map(m => m.trim()).filter(Boolean);
    return months.length > 0 ? months : [...BS_MONTHS_ENGLISH];
  };

   const getConditionBadge = (condition: string) => {
    const map: Record<string, { label: string; color: string }> = {
      exam: { label: 'Exam Fee', color: 'bg-amber-100 text-amber-700' },
      transport: { label: 'Transport', color: 'bg-sky-100 text-sky-700' },
      computer_lab: { label: 'Computer Lab', color: 'bg-purple-100 text-purple-700' },
      library: { label: 'Library', color: 'bg-teal-100 text-teal-700' },
      late_fee: { label: 'Late Fee', color: 'bg-red-100 text-red-700' },
      monthly: { label: 'Monthly', color: 'bg-sky-100 text-sky-800' },
      one_time: { label: 'One Time', color: 'bg-gray-100 text-gray-600' },
    };
    return map[condition] || map.monthly;
  };

   const getFrequencyBadge = (frequency: string) => {
    const map: Record<string, { label: string; color: string }> = {
      monthly: { label: 'Monthly', color: 'bg-sky-100 text-sky-800' },
      quarterly: { label: 'Quarterly', color: 'bg-purple-100 text-purple-700' },
      half_yearly: { label: 'Half Year', color: 'bg-amber-100 text-amber-700' },
      one_time: { label: 'One Time', color: 'bg-gray-100 text-gray-600' },
    };
    return map[frequency] || map.monthly;
  };

  // goCollect:false => data matra refresh (payment pachi receipt mai basne,
  // collect form stale hudaina — next bill preview fresh dues ma banchha).
  const selectStudent = async (s: any, opts?: { goCollect?: boolean }) => {
    const requestId = ++selectStudentRequestRef.current;
    const isCurrent = () => requestId === selectStudentRequestRef.current;
    // Switching students must never leave the previous student's receipt
    // printable, nor reuse that student's idempotency key for a new payment.
    // A same-student refresh (after a payment) keeps both intact.
    if (selectedStudent?.id !== s.id) {
      setReceiptData(null);
      idempotencyKeyRef.current = null;
    }
    setSelectedStudent(s);
    setSearchQuery('');
    setDeleteMode(false);
    setDeleteSel(new Set());
    setFeesLoadError('');
    setLoadingFees(true);
    try {
      const invRes = await invoices.list({ student: s.id, academic_year: currentYear?.id, page_size: 100 });
      if (!isCurrent()) return;
      const allInv = invRes.data.results || [];
      const processed: InvoiceRow[] = [];
      const realItems: FeeLine[] = [];

      for (const inv of allInv) {
        if (inv.has_refund && Number(inv.amount_paid || 0) <= 0) {
          continue;
        }
        const items: FeeLine[] = (inv.items || []).map((item: any) => {
          const monthName = (item.month || '').trim();
          const itemPaid = Number(item.amount_paid || 0);
          const itemAmount = Number(item.amount);
          const fl: FeeLine = {
            fee_head_id: item.fee_head, fee_head_name: item.fee_head_name || `Fee #${item.fee_head}`,
            fee_head_frequency: item.fee_head_frequency || 'monthly',
            fee_head_condition: item.fee_head_condition || 'monthly',
            fee_head_collection_months: item.fee_head_collection_months || '',
            exam_label: item.description || '',
            amount: itemAmount, discount: Number(item.discount || 0), fine: Number(item.fine || 0),
            fine_waived: Number((item as any).fine_waived || 0), paid: itemPaid,
            due: itemAmount - Number(item.discount || 0) + Number(item.fine || 0)
              - Number((item as any).fine_waived || 0) - itemPaid,
            selected: false,
            month: monthName, invoice_id: inv.id,
          };
          return fl;
        });
        const total = items.reduce((s, i) => s + i.amount, 0);
        const paid = items.reduce((s, i) => s + i.paid, 0);
        processed.push({ id: inv.id, invoice_no: inv.invoice_no, status: inv.status, total, paid, due: total - paid, items, expanded: inv.status !== 'paid' });
        realItems.push(...items);
      }

      const currentMonthName = BS_MONTHS_ENGLISH[bsMonthIdx];
      if (currentYear) {
        try {
          const [structsRes, examMonthsRes] = await Promise.allSettled([
            feeStructures.list({ class_room: s.current_class, academic_year: currentYear.id }),
            invoices.examMonths(currentYear.id),
          ]);
          const structList = (structsRes.status === 'fulfilled' ? structsRes.value.data.results || [] : []) as any[];
          if (!isCurrent()) return;
          const fetchedExamMonths = examMonthsRes.status === 'fulfilled' ? (examMonthsRes.value.data.exam_months || []) : [];
          setExamMonths(fetchedExamMonths);
          const flatStructs: FeeStructureFlat[] = structList
            .filter((fs: any) => fs.fee_head_condition !== 'late_fee')
            .filter((fs: any) => fs.fee_head_condition !== 'transport' || s.is_bus_holder)
            .map((fs: any) => ({
              fee_head_id: fs.fee_head, fee_head_name: fs.fee_head_name || `Fee #${fs.fee_head}`,
              fee_head_frequency: fs.fee_head_frequency || 'monthly',
              fee_head_condition: fs.fee_head_condition || '',
              amount: Number(fs.amount || 0),
              collection_months: (fs.fee_head_collection_months || ''),
            }));
          setStudentFeeStructures(flatStructs);

           setStudentInvoices([...processed]);

           const currentMonthName = BS_MONTHS_ENGLISH[bsMonthIdx];

           try {
              const outstandingRes = await invoices.studentOutstanding(s.id, currentYear.id, currentMonthName);
              setOutstandingData(outstandingRes.data);
            } catch (err: any) {
              setOutstandingData(null);
              setFeesLoadError('Outstanding dues could not be loaded. Payment is paused until refresh succeeds.');
            }

            let feeCalcData: any = null;
            try {
              const feeCalcRes = await invoices.feeCalculation(s.id, currentYear.id, currentMonthName);
              feeCalcData = feeCalcRes.data;
              setFeeCalculationData(feeCalcData);
            } catch (err: any) {
              setFeeCalculationData(null);
              setFeesLoadError('Fee calculation could not be loaded. Payment is paused until refresh succeeds.');
            }

            try {
              const billRes = await invoices.studentBill(s.id, currentYear.id, { billing_month: currentMonthName });
              setBillData(billRes.data);
            } catch (err: any) {
              setBillData(null);
              setFeesLoadError('Authoritative bill could not be loaded. Payment is paused until refresh succeeds.');
            }
            if (!isCurrent()) return;

           const expandedItems: FeeLine[] = [];
           const calcHeads = feeCalcData?.fee_heads && feeCalcData.fee_heads.length > 0 ? feeCalcData.fee_heads : null;
           if (calcHeads) {
             // Authoritative rows come from the backend fee calculation engine
              for (const head of calcHeads) {
                if (head.condition === 'late_fee') continue;
                const headMonths: any[] = head.months || [];
                for (const m of headMonths) {
                  const amount = Number(m.amount || 0);
                  const paid = Number(m.paid || 0);
                  if (amount <= 0 && paid <= 0) continue;
                    expandedItems.push({
                     fee_head_id: head.id,
                     fee_head_name: head.name || `Fee #${head.id}`,
                     exam_label: m.label || '',
                    fee_head_frequency: head.frequency || 'monthly',
                    fee_head_condition: head.condition || 'monthly',
                    fee_head_collection_months: headMonths.map((x: any) => x.month).join(','),
                    amount,
                    discount: Number(m.discount || 0),
                    fine: Number(m.fine || 0),
                    fine_waived: Number((m as any).fine_waived || 0),
                    paid,
                    due: Number(m.due || 0),
                    selected: false,
                    month: (m.month || '').trim(),
                    invoice_id: Number(m.invoice_id || 0),
                    backend_status: m.status || '',
                  });
               }
             }
           } else {
             // Fallback: merge structures + invoice items (kept for API failure resilience)
             for (const fs of flatStructs) {
                const freqMonths = parseCollectionMonths(fs.collection_months || '', fs.fee_head_condition, examMonths);
               const realForHead = realItems.filter(ri => ri.fee_head_id === fs.fee_head_id);

                for (const m of freqMonths) {
                  const existing = realForHead.find(ri => ri.month === m || (fs.fee_head_condition === 'one_time' && !ri.month && m === 'Baisakh'));
                  if (existing) {
                    // Historical truth: use the STORED charge values. Never
                    // recalculate an existing charge from the fee structure.
                    const storedDue = Number(existing.amount || 0) - Number(existing.discount || 0)
                      + Number(existing.fine || 0) - Number((existing as any).fine_waived || 0)
                      - Number(existing.paid || 0);
                    expandedItems.push({ ...existing, due: Math.max(0, storedDue), selected: false });
                  } else {
                      expandedItems.push({
                        fee_head_id: fs.fee_head_id, fee_head_name: fs.fee_head_name,
                        fee_head_frequency: fs.fee_head_frequency,
                        fee_head_condition: fs.fee_head_condition,
                        amount: Math.round(fs.amount), discount: 0, fine: 0, paid: 0, due: Math.round(fs.amount),
                        selected: false, month: m, invoice_id: 0,
                      });
                 }
               }

               for (const ri of realForHead) {
                 const alreadyAdded = expandedItems.find(ei => ei.fee_head_id === ri.fee_head_id && ei.month === ri.month);
                 if (!alreadyAdded) {
                   if (fs.fee_head_condition === 'exam' || fs.fee_head_condition === 'one_time') continue;
                   expandedItems.push({ ...ri });
                 }
               }
             }

             const lateFeeHeadIds = new Set(structList.filter((fs: any) => fs.fee_head_condition === 'late_fee').map((fs: any) => fs.fee_head));
             for (const ri of realItems) {
               if (lateFeeHeadIds.has(ri.fee_head_id)) continue;
               if (!flatStructs.find(fs => fs.fee_head_id === ri.fee_head_id)) {
                 const alreadyAdded = expandedItems.find(ei => ei.fee_head_id === ri.fee_head_id && ei.month === ri.month);
                 if (!alreadyAdded) {
                    const collMonths = parseCollectionMonths(ri.fee_head_collection_months || '', ri.fee_head_condition, examMonths);
                   if (collMonths.length > 0 && ri.month && !collMonths.includes(ri.month)) continue;
                   expandedItems.push({ ...ri });
                 }
               }
              }
           }

             setAllFeeItems(expandedItems.map(item => ({ ...item, selected: item.due > 0 && isMonthCurrentOrPast(item.month) })));
        } catch (err: any) { setStudentInvoices(processed); setStudentFeeStructures([]); setAllFeeItems(realItems.map(ri => ({ ...ri, selected: ri.due > 0 && isMonthCurrentOrPast(ri.month) }))); }
      } else {
        setStudentInvoices(processed);
        setStudentFeeStructures([]);
        setAllFeeItems(realItems.map(ri => ({ ...ri, selected: ri.due > 0 && isMonthCurrentOrPast(ri.month) })));
      }

      if (!isCurrent()) return;
      try { const hr = await payments.list({ student: s.id, academic_year: currentYear?.id, page_size: 50 }); setPaymentHistory(hr.data.results || []); } catch (err: any) { setPaymentHistory([]); }
      try { const rf = await refunds.list({ invoice__student: s.id, invoice__academic_year: currentYear?.id, page_size: 100 }); setRefundHistory(rf.data.results || []); } catch (err: any) { setRefundHistory([]); }
      let scholarshipDiscount = 0;
      let scholarshipFixed = 0;
      try { const scholRes = await scholarshipApi.list({ student: s.id }); const schols = scholRes.data.results || []; if (schols.length > 0) { const a = schols[0]; if (a.percentage && Number(a.percentage) > 0) { scholarshipDiscount = Number(a.percentage); } else if (a.amount && Number(a.amount) > 0) { scholarshipFixed = Number(a.amount); } } } catch (err: any) {}
      // A Scholarship record wins over the flag on the student, because it was
      // granted most recently and the engine reads it. Falling back to the flag is
      // what makes a student who was ticked as a scholar on the admission form show
      // up here at all.
      const feeRow = studentFeeMap[String(s.id)];
      if (!scholarshipDiscount && (feeRow?.is_scholarship || s.is_scholarship)) {
        scholarshipDiscount = Number(feeRow?.scholarship_percent ?? s.scholarship_percent ?? 0);
      }
      // Already applied by the fee engine to every charge, so this is a note, not
      // a prompt: typing the same percentage into the discount box below would
      // waive it twice.
      const alreadyWaived = Number(feeRow?.scholarship_amount || 0);
      if (scholarshipDiscount > 0) {
        setScholarshipHint(`${scholarshipDiscount}% concession applied`
          + (alreadyWaived > 0 ? ` — Rs. ${alreadyWaived.toLocaleString()} waived so far` : ''));
      } else if (scholarshipFixed > 0) {
        setScholarshipHint(`Rs. ${Number(scholarshipFixed).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} concession available`);
      } else setScholarshipHint('');

      // Fetch carry-forward dues
      try {
        if (currentYear) {
          const cfRes = await payments.carryForwardDues({ student_id: s.id, academic_year_id: currentYear.id });
          setCarryForwardDues(cfRes.data.carry_forward_dues || []);
          setCarryForwardTotal(cfRes.data.total_previous_due || 0);
        } else {
          setCarryForwardDues([]);
          setCarryForwardTotal(0);
        }
      } catch (err: any) {
        // Zeroing arrears on a failed fetch could silently drop real old
        // dues from the bill. Keep them unavailable and block submission.
        setCarryForwardDues([]); setCarryForwardTotal(0);
        setFeesLoadError('Previous-session dues could not be loaded. Payment is paused until refresh succeeds.');
      }
      if (!isCurrent()) return;

      if (opts?.goCollect !== false) setStep('collect');
      setDiscount(0); setFixedDiscount(0); setFine(0); setPaymentMode('cash'); setRemarks(''); setTransactionId('');
      setDateBs(getCurrentBsFormatted());
      setDateAd(getCurrentAdFormatted());
      setReceivedTouched(false);
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to load student data'); } finally { if (isCurrent()) setLoadingFees(false); }
  };

  const isMonthCurrentOrPast = (_month: string) => {
    if (!_month || !_month.trim()) return true;
    const monthIdx = getMonthIndex(_month);
    if (monthIdx <= 0) return true;
    return monthIdx <= bsMonthIdx + 1;
  };

  // Previous-month dues (strictly before the current collection month) are optional:
  // the backend's golden rule lets a family pay the current month and leaves the
  // older debt untouched. Force-selecting them here made that valid payment
  // impossible from the main fee screen.
  const collectionMonthIdx0 = remainingMonthName ? getMonthIndex(remainingMonthName) - 1 : bsMonthIdx;
  // Fee Due box: strictly dues up to the running month (oldest first).
  // Blank-month rows (carry-forward) are always past dues, future months never.
  const feeDueBoxItems = useMemo(() => {
    const list: any[] = outstandingData?.items || [];
    return list
      .filter((it: any) => {
        const m = (it.month || '').trim();
        if (!m) return Number(it.due || 0) > 0;
        const idx0 = getMonthIndex(m) - 1;
        return idx0 >= 0 ? idx0 <= collectionMonthIdx0 : true;
      })
      .sort((a: any, b: any) => {
        const ai = a.month ? getMonthIndex(a.month) : 0;
        const bi = b.month ? getMonthIndex(b.month) : 0;
        if (ai !== bi) return ai - bi;
        return String(a.fee_head_name || '').localeCompare(String(b.fee_head_name || ''));
      });
  }, [outstandingData, collectionMonthIdx0]);
  const feeDueBoxTotal = useMemo(
    () => feeDueBoxItems.reduce((s: number, it: any) => s + Number(it.due || 0), 0),
    [feeDueBoxItems]
  );
  // Future months (after the running month) are NEVER part of dues.
  // They live in a separate Advance section and are excluded from every
  // total / select-all so the main view is always Baisakh → current month.
  const isFutureMonthItem = (month: string) => {
    const m = (month || '').trim();
    if (!m) return false;
    const idx0 = getMonthIndex(m) - 1;
    if (idx0 < 0) return false;
    return idx0 > collectionMonthIdx0;
  };
  const isPreviousDueItem = (item: FeeLine) => {
    if (item.due <= 0) return false;
    if (isFutureMonthItem(item.month)) return false;
    const monthIdx = getMonthIndex(item.month);
    const idx0 = monthIdx > 0 ? monthIdx - 1 : -1;
    return idx0 < collectionMonthIdx0;
  };
  // Dues up to running month (previous + current). Future excluded.
  const currentMonthItems = useMemo(
    () => allFeeItems.filter(i => !isFutureMonthItem(i.month)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allFeeItems, collectionMonthIdx0]
  );
  const futureMonthItems = useMemo(
    () => allFeeItems.filter(i => isFutureMonthItem(i.month) && i.due > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allFeeItems, collectionMonthIdx0]
  );
  // Future months ALREADY PAID (advance payment record). These have due == 0
  // so they are in neither currentMonthItems nor futureMonthItems — without
  // this list their record is invisible anywhere on the page.
  const futurePaidItems = useMemo(
    () => allFeeItems.filter(i => isFutureMonthItem(i.month) && i.due <= 0 && (Number(i.paid || 0) > 0 || Number(i.amount || 0) > 0)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allFeeItems, collectionMonthIdx0]
  );
  const futurePaidTotal = useMemo(
    () => futurePaidItems.reduce((s, i) => s + (Number(i.paid || 0) || 0), 0),
    [futurePaidItems]
  );

  const getItemStatus = (item: FeeLine): 'paid' | 'partial' | 'due' | 'future' | 'not_included' | 'refunded' => {
    if (item.backend_status === 'refunded') return 'refunded';
    if (item.amount <= 0 && item.paid <= 0) return 'not_included';
    if (item.due <= 0) return 'paid';
    if (!isMonthCurrentOrPast(item.month)) return 'future';
    if (item.paid > 0) return 'partial';
    return 'due';
  };

  const toggleFeeHeadAll = (feeHeadName: string) => {
    setAllFeeItems(prev => {
      const headItems = prev.filter(i => i.fee_head_name === feeHeadName && i.due > 0 && !isFutureMonthItem(i.month));
      const allSel = headItems.length > 0 && headItems.every(i => i.selected);
      return prev.map(item => {
        if (item.fee_head_name !== feeHeadName || item.due <= 0 || isFutureMonthItem(item.month)) return item;
        return { ...item, selected: !allSel };
      });
    });
  };
  const toggleItem = (feeHeadName: string, month: string) => {
    const trimmedMonth = month.trim();
    if (isFutureMonthItem(trimmedMonth)) return;
    setAllFeeItems(prev => prev.map(item =>
      item.fee_head_name === feeHeadName && item.month === trimmedMonth && item.due > 0
        ? { ...item, selected: !item.selected }
        : item
    ));
  };
  const toggleAdvanceItem = (feeHeadName: string, month: string) => {
    const trimmedMonth = (month || '').trim();
    setAllFeeItems(prev => prev.map(item =>
      item.fee_head_name === feeHeadName && (item.month || '').trim() === trimmedMonth && item.due > 0
        ? { ...item, selected: !item.selected }
        : item
    ));
  };
  const toggleAdvanceAll = () => {
    const adv = allFeeItems.filter(i => i.due > 0 && isFutureMonthItem(i.month));
    const allSel = adv.length > 0 && adv.every(i => i.selected);
    setAllFeeItems(prev => prev.map(i => {
      if (i.due <= 0 || !isFutureMonthItem(i.month)) return i;
      return { ...i, selected: !allSel };
    }));
  };
  const toggleAll = () => {
    const toggleable = allFeeItems.filter(i => i.due > 0 && !isFutureMonthItem(i.month));
    const allSel = toggleable.length > 0 && toggleable.every(i => i.selected);
    setAllFeeItems(prev => prev.map(i => {
      if (i.due <= 0 || isFutureMonthItem(i.month)) return i;
      return { ...i, selected: !allSel };
    }));
  };

  // Group fee lines: same fee head + consecutive BS months → ONE row
  // (e.g. "Ashwin – Chaitra (7)"). All money fields summed, totals exact.
  const groupFeeLines = (lines: FeeLine[]) => {
    const byHead = new Map<string, FeeLine[]>();
    for (const l of lines) {
      const key = l.fee_head_name;
      if (!byHead.has(key)) byHead.set(key, []);
      byHead.get(key)!.push(l);
    }
    const out: (FeeLine & { monthLabel: string; count: number })[] = [];
    for (const [, items] of byHead) {
      const sorted = [...items].sort((a, b) => (getMonthIndex(a.month) || 99) - (getMonthIndex(b.month) || 99));
      let run: FeeLine[] = [];
      const flush = () => {
        if (run.length === 0) return;
        if (run.length === 1) {
          out.push({ ...run[0], monthLabel: (run[0].month || '').trim() || '-', count: 1 });
        } else {
          const first = (run[0].month || '').trim();
          const last = (run[run.length - 1].month || '').trim();
          const sum = (fn: (x: FeeLine) => number) => run.reduce((s, x) => s + fn(x), 0);
          out.push({
            ...run[0],
            monthLabel: `${first} – ${last} (${run.length})`,
            count: run.length,
            amount: sum(x => Number(x.amount || 0)),
            discount: sum(x => Number(x.discount || 0)),
            fine: sum(x => Number(x.fine || 0)),
            fine_waived: sum(x => Number(x.fine_waived || 0)),
            paid: sum(x => Number(x.paid || 0)),
            due: sum(x => Number(x.due || 0)),
          });
        }
        run = [];
      };
      for (const it of sorted) {
        const mi = getMonthIndex(it.month);
        if (run.length === 0) { run.push(it); continue; }
        const prevMi = getMonthIndex(run[run.length - 1].month);
        const bothBlank = !(it.month || '').trim() && !(run[run.length - 1].month || '').trim();
        if (bothBlank || (mi > 0 && prevMi > 0 && mi === prevMi + 1)) run.push(it);
        else { flush(); run.push(it); }
      }
      flush();
    }
    return out.sort((a, b) => {
      const ma = getMonthIndex(a.monthLabel.split(' – ')[0]);
      const mb = getMonthIndex(b.monthLabel.split(' – ')[0]);
      return (ma || 99) - (mb || 99);
    });
  };

  const selectedItems = allFeeItems.filter(i => i.selected && i.due > 0);
  const totalSelected = selectedItems.reduce((s, i) => s + i.due, 0);
  // All old dues are shown for context, but only the SELECTED ones enter this
  // transaction. Older charges the cashier leaves unchecked stay due.
  const prevDueItems = allFeeItems.filter(isPreviousDueItem);
  const prevDueSelectedItems = selectedItems.filter(isPreviousDueItem);
  const prevDueSelectedTotal = prevDueSelectedItems.reduce((s, i) => s + i.due, 0);
  const advanceSelItems = selectedItems.filter(i => isFutureMonthItem(i.month));
  const advanceSelTotal = advanceSelItems.reduce((s, i) => s + i.due, 0);
  const currentSelTotal = totalSelected - prevDueSelectedTotal - advanceSelTotal;
  const discountPctClamped = Math.min(100, Math.max(0, Number(discount) || 0));
  const fixedDiscountClamped = Math.max(0, Number(fixedDiscount) || 0);
  // Preview only — the backend recomputes authoritatively on submit.
  // Use aggregate rounding (% of total, not sum of per-line shares) so the
  // preview matches user expectation (e.g. 50% of 484 = 242, not 245).
  const discountPctAmt = totalSelected > 0
    ? percentOf(totalSelected, discountPctClamped)
    : 0;
  // Fixed discount may never exceed the billable (total fee left after %
  // discount). Backend rejects it too — this is the upfront check. Clamp the
  // PREVIEW to be consistent with what the backend will actually allow, so a
  // typo can no longer print a 100% discount beside a positive "net payable".
  const billableForFixed = Math.max(totalSelected - discountPctAmt, 0);
  const fixedExceedsBillable = fixedDiscountClamped > billableForFixed;
  const discountAmt = Math.min(totalSelected, discountPctAmt + Math.min(fixedDiscountClamped, billableForFixed));
  const fineClamped = Math.max(0, Math.round(Number(fine) || 0));
  // Cross-session arrears are paid FIRST by the backend, so they must be part
  // of what the cashier is asked to collect — otherwise the bill says 1500 but
  // the button collects 1000 and current-month dues stay open.
  const netPayable = Math.max(0, totalSelected - discountAmt + fineClamped + carryForwardTotal);
  // Prior advance is auto-applied by the backend (oldest dues first), so the
  // cash to collect defaults to net payable minus available advance.
  const advanceBalance = Number((billData as any)?.advance_balance ?? (feeCalculationData as any)?.advance?.balance ?? 0);
  // The backend never lets old advance pay a NEW fine (services.py: adv_cap =
  // net_due - fine). Mirror that here, otherwise a Rs 100 fine on a student
  // with Rs 1,000 advance shows "pay Rs 0" and the submit button is disabled.
  const basePayable = Math.max(0, totalSelected - discountAmt + carryForwardTotal);
  const advanceApplicable = Math.min(advanceBalance, basePayable);
  const amountToCollect = Math.max(0, basePayable - advanceApplicable) + fineClamped;
  // Advance is applied by the backend, so include it when showing the change.
  const balance = receivedAmount + advanceApplicable - (basePayable + fineClamped);
  // A blocked cashier input must disable the button too. Previously the page
  // showed "Max billable ... exceeds total fee!" beside a positive Net Payable
  // and still let the cashier submit/print a contradictory receipt.
  const paymentInputInvalid = fixedExceedsBillable
    // A fixed discount is allocated to selected invoice lines; the backend has
    // nothing to reduce when only cross-session arrears are being settled.
    || (fixedDiscountClamped > 0 && totalSelected === 0)
    // A fine attaches to a selected invoice line; the backend rejects a fine
    // on a carry-forward-only payment, so block it before opening the receipt.
    || (fineClamped > 0 && totalSelected === 0)
    || !Number.isFinite(discountPctClamped) || discountPctClamped < 0 || discountPctClamped > 100
    || !Number.isFinite(fineClamped) || fineClamped < 0;
  // ---- Authoritative consolidated bill (backend single source of truth) ----
  // Gross -> Discount -> Fine -> Previous Due -> TOTAL PAYABLE -> Remaining.
  // Fee heads stay tracked separately inside billData.fee_breakdown; the
  // payment itself is one consolidated bill. Frontend never recalculates
  // fees — it only previews cashier discount/fine/payment on top of backend.
  const authBill = useMemo(() => {
    const b: any = billData || null;
    if (!b) {
      // Fallback only when /student_bill/ is unreachable: derive the SAME
      // up-to-current-month sums from fee_calculation fee_heads (summary
      // totals span the whole year and include future months — never use).
      const fc: any = feeCalculationData || null;
      if (!fc?.fee_heads) return null;
      let gross = 0, disc = 0, fn = 0, paid = 0, sessDue = 0, futExcluded = 0;
      const breakdown: any[] = [];
      for (const h of (fc.fee_heads || [])) {
        let hg = 0, hd = 0, hf = 0, hp = 0;
        const months: string[] = [];
        for (const ln of (h.months || [])) {
          const waived = Number((ln as any).fine_waived || 0);
          const netFine = Math.max(Number(ln.fine || 0) - waived, 0);
          const net = Number(ln.amount || 0) - Number(ln.discount || 0) + netFine;
          if (ln.is_future) { if (net > 0) futExcluded += net; continue; }
          hg += Number(ln.amount || 0); hd += Number(ln.discount || 0); hf += netFine; hp += Number(ln.paid || 0);
          sessDue += Math.max(net - Number(ln.paid || 0), 0);
          months.push(ln.month);
        }
        if (hg > 0) {
          gross += hg; disc += hd; fn += hf; paid += hp;
          breakdown.push({ fee_head_name: h.name, gross: hg, months });
        }
      }
      const cf = Number(fc.carry_forward?.remaining || 0);
      const adv = Number(fc.advance?.balance || 0);
      const prev = Number(fc.previous_due_total || 0);
      const curDue = Number(fc.current_month_due || 0);
      const billTotal = gross - (disc + discountAmt) + (fn + fineClamped);
      const unpaid = Math.max(billTotal - paid, 0);
      // Prior advance settles existing dues only — never the NEW cashier fine,
      // which the backend always collects in cash (adv_cap = net_due - fine).
      const basePayable = Math.max(sessDue + cf - discountAmt, 0);
      const usableAdvance = Math.min(adv, basePayable);
      const totalPayable = Math.max(basePayable - usableAdvance, 0) + fineClamped;
      const cashIn = Number(receivedAmount) || 0;
      return {
        gross_fee: gross, discount: disc + discountAmt, fine: fn + fineClamped,
        after_discount: gross - (disc + discountAmt),
        current_bill_total: billTotal,
        session_paid: paid, unpaid_current: unpaid,
        previous_due_total: prev, current_month_due: curDue,
        carry_forward_remaining: cf, advance_balance: adv,
        total_payable: totalPayable,
        remaining_due: Math.max(totalPayable - cashIn, 0),
        advance_after: Math.max(cashIn - totalPayable, 0),
        fee_breakdown: breakdown,
        future_excluded_total: futExcluded, balanced: true, fallback: true,
      };
    }
    const gross = Number(b.gross_fee || 0);
    const baseDisc = Number(b.base_discount ?? b.discount ?? 0);
    const baseFine = Number(b.base_fine ?? b.fine ?? 0);
    const disc = baseDisc + discountAmt;
    const fn = baseFine + fineClamped;
    const prev = Number(b.previous_due_total || 0);
    const sessDue = Number(b.session_due || 0);
    const cf = Number(b.carry_forward_remaining || 0);
    const adv = Number(b.advance_balance || 0);
    const currentBill = gross - disc + fn;
    const sessPaid = Number(b.session_paid || 0);
    const unpaid = (b.unpaid_current !== undefined && b.unpaid_current !== null)
      ? Number(b.unpaid_current) : Math.max(currentBill - sessPaid, 0);
    const basePayable = Math.max(sessDue + cf - discountAmt, 0);
    const usableAdvance = Math.min(adv, basePayable);
    const totalPayable = Math.max(basePayable - usableAdvance, 0) + fineClamped;
    const received = Number(receivedAmount) || 0;
    return {
      gross_fee: gross, discount: disc, fine: fn,
      after_discount: gross - disc,
      current_bill_total: currentBill,
      session_paid: sessPaid, unpaid_current: unpaid,
      previous_due_total: prev,
      current_month_due: Number(b.current_month_due || 0),
      current_month_name: b.billing_month || '',
      carry_forward_remaining: cf, advance_balance: adv,
      total_payable: totalPayable,
      remaining_due: Math.max(totalPayable - received, 0),
      advance_after: Math.max(received - totalPayable, 0),
      fee_breakdown: b.fee_breakdown || [],
      future_excluded_total: Number(b.future_excluded_total || 0),
      balanced: true, fallback: false,
    };
  }, [billData, feeCalculationData, discountAmt, fineClamped, receivedAmount]);
  // Auto-fill received only until the user manually types a value
  const [receivedTouched, setReceivedTouched] = useState(false);
  useEffect(() => {
    // Prior advance cannot pay a newly added fine, so default to the amount
    // that is actually collectible as cash — not netPayable minus the whole
    // advance balance.
    if (!receivedTouched) setReceivedAmount(amountToCollect);
  }, [amountToCollect, receivedTouched]);



  const handleReceivePayment = async () => {
    if (!selectedStudent) { toast.error('Select a student'); return; }
    if (feesLoadError) { toast.error(`${feesLoadError} Click Refresh below and try again.`); return; }
    // Carry-forward-only dues are real money the backend settles even with an
    // empty invoice_items list (services._settle_carry_forward). Blocking them
    // here used to make a valid old-session collection impossible.
    const carryForwardOnly = selectedItems.length === 0 && carryForwardTotal > 0;
    if (selectedItems.length === 0 && !carryForwardOnly) { toast.error('Select at least one fee'); return; }
    if (receivedAmount <= 0) { toast.error('Enter received amount'); return; }
    if (!dateBs) { toast.error('Payment date required'); return; }
    if (!dateAd) { toast.error('Payment date required'); return; }
    if (!currentYear) { toast.error('No active academic year'); return; }
    if (paymentMode !== 'cash' && !transactionId.trim()) {
      toast.error('Enter the reference / transaction ID for this payment mode'); return;
    }
    if (submittingRef.current) return;
    // Lock SYNCHRONOUSLY, before window.open and any await. React does not
    // flush setState between two same-tick clicks, so the state flag alone let
    // a fast double-click reach the API twice with two different keys.
    submittingRef.current = true;
    setSubmitting(true);
    const releaseSubmitLock = () => { setSubmitting(false); submittingRef.current = false; };

    // Hard discount/fine rules (backend enforces these too):
    // % never above 100, fixed never above the total billable fee.
    if (!Number.isFinite(discountPctClamped) || discountPctClamped < 0 || discountPctClamped > 100) {
      toast.error('Discount % must be between 0 and 100'); releaseSubmitLock(); return;
    }
    if (fixedExceedsBillable) {
      toast.error(`Fixed discount Rs. ${fixedDiscountClamped.toLocaleString()} exceeds the total billable fee Rs. ${billableForFixed.toLocaleString()}`); releaseSubmitLock(); return;
    }
    if (fixedDiscountClamped > 0 && totalSelected === 0) {
      toast.error('Fixed discount needs at least one selected invoice charge.'); releaseSubmitLock(); return;
    }
    if (fineClamped > 0 && totalSelected === 0) {
      toast.error('Fine needs at least one selected invoice charge.'); releaseSubmitLock(); return;
    }
    if (!Number.isFinite(fineClamped) || fineClamped < 0) {
      toast.error('Fine must be 0 or more'); releaseSubmitLock(); return;
    }

    // Cashier typo guardrail: fine/discount yati thulo chha bhane confirm gara.
    // (System le discount > billable lai backend ma reject garchha, tara
    //  15-rupee line ma 200 fine jasto typo rokna yo confirm chahinchha.)
    if (totalSelected > 0 && fineClamped > 0.25 * totalSelected) {
      if (!window.confirm(`Fine Rs. ${fineClamped.toLocaleString()} selected dues Rs. ${totalSelected.toLocaleString()} ko 25% bhanda dherai chha. Sure continue?`)) { releaseSubmitLock(); return; }
    }
    if (totalSelected > 0 && discountAmt > 0.5 * totalSelected) {
      if (!window.confirm(`Discount Rs. ${discountAmt.toLocaleString()} selected dues Rs. ${totalSelected.toLocaleString()} ko 50% bhanda dherai chha. Sure continue?`)) { releaseSubmitLock(); return; }
    }

    // Opened HERE, while the click handler is still synchronous. A popup opened
    // after an `await`, or from a setTimeout, is outside the user gesture and
    // Chrome blocks it - which is why the receipt used to arrive as an error
    // telling the cashier to allow popups, on every single payment. The window
    // sits blank for the second or two the round trip takes, then gets filled in.
    const printWindow = window.open('', '_blank', 'width=950,height=850');
    if (!printWindow) {
      toast.error('Browser le popup block garyo — address bar bata popup allow garun, aile print garna sakincha.');
    }

    // Re-check exactly the lines this payment will touch against FRESH backend
    // data. The backend permits paying only the current month, so unselected
    // older dues are intentionally left out; they remain outstanding and are
    // shown again after the payment. A second cashier changing one of the
    // SELECTED lines still fails closed.
    let freshCheckPassed = false;
    try {
      const freshRes = await invoices.studentOutstanding(selectedStudent.id, currentYear.id, BS_MONTHS_ENGLISH[bsMonthIdx]);
      const fresh = freshRes.data;
      setOutstandingData(fresh);
      const freshDueByKey = new Map<string, number>();
      for (const it of (fresh?.items || [])) {
        const m = String(it.month || '').trim();
        freshDueByKey.set(`${Number(it.fee_head_id || 0)}|${m}`, Number(it.due || 0));
      }
      let staleSelection = false;
      for (const item of selectedItems) {
        const key = `${Number(item.fee_head_id || 0)}|${String(item.month || '').trim()}`;
        const freshDue = freshDueByKey.has(key) ? Number(freshDueByKey.get(key) || 0) : 0;
        if (Math.abs(freshDue - Number(item.due || 0)) > 0.005) { staleSelection = true; break; }
      }
      if (staleSelection) {
        toast.error('Selected dues changed since this screen was opened. Refresh garera feri try gara.');
        await selectStudent(selectedStudent, { goCollect: false });
        printWindow?.close();
        releaseSubmitLock();
        return;
      }
      freshCheckPassed = true;
    } catch (err: any) {
      // Fail CLOSED: if the authoritative refresh cannot be read, do not
      // submit against a stale selection.
      toast.error('Could not re-check dues with the server. Refresh garera feri try gara.');
      printWindow?.close();
      releaseSubmitLock();
      return;
    }
    if (!freshCheckPassed) { printWindow?.close(); releaseSubmitLock(); return; }

    try {
      const virtualItems = selectedItems.filter(i => i.invoice_id === 0);
      const realSelectedItems = selectedItems.filter(i => i.invoice_id > 0);

      if (virtualItems.length > 0) {
        const feeHeadIds = [...new Set(virtualItems.map(i => i.fee_head_id))];
        const virtualMonths = [...new Set(virtualItems.map(i => i.month).filter(Boolean))] as string[];
        toast('Generating invoices for selected fees...');
        let genSkipped: any[] = [];
        try {
          const genRes = await invoices.generate({
            student_ids: [selectedStudent.id], academic_year: currentYear!.id,
            fee_head_ids: feeHeadIds,
            months: virtualMonths.length > 0 ? virtualMonths : undefined,
            issue_date: dateAd, due_date: dateAd,
          });
          genSkipped = genRes.data.skipped || [];
          for (const inv of (genRes.data.invoices || [])) {
            for (const item of (inv.items || [])) {
              const vi = virtualItems.find(v => v.fee_head_id === Number(item.fee_head) && (v.month || '') === (item.month || ''));
              if (vi && !realSelectedItems.some(r => r.fee_head_id === vi.fee_head_id && (r.month || '') === (vi.month || ''))) {
                realSelectedItems.push({ ...vi, invoice_id: inv.id, amount: Number(item.amount), due: Number(item.amount) });
              }
            }
          }
        const invRes = await invoices.list({ student: selectedStudent.id, academic_year: currentYear?.id, page_size: 100 });
        const allInv = invRes.data.results || [];
        // Charges the backend skipped (already billed / zero amount / not
        // applicable) were NOT created — but "already billed" ones DO exist
        // in the refreshed list, so resolve the selection against it instead
        // of failing with "No valid invoice items".
        for (const vi of virtualItems) {
          if (realSelectedItems.some(r => r.fee_head_id === vi.fee_head_id && (r.month || '') === (vi.month || ''))) continue;
          let found: any = null;
          for (const inv of allInv) {
            const item = (inv.items || []).find((it: any) =>
              Number(it.fee_head) === Number(vi.fee_head_id) && ((it.month || '') === (vi.month || '')));
            if (item) { found = { inv, item }; break; }
          }
          if (found) {
            realSelectedItems.push({ ...vi, invoice_id: found.inv.id, amount: Number(found.item.amount), due: Number(found.item.amount) });
          }
        }
        const stillMissing = virtualItems.filter(vi =>
          !realSelectedItems.some(r => r.fee_head_id === vi.fee_head_id && (r.month || '') === (vi.month || '')));
        if (stillMissing.length > 0) {
          const reasonOf = (vi: any) => {
            const s = genSkipped.find((x: any) =>
              Number(x.fee_head_id) === Number(vi.fee_head_id) && ((x.month || '') === (vi.month || '')));
            if (!s) return null;
            if (s.reason === 'already_billed') return 'already billed';
            if (s.reason === 'zero_amount') return 'fee amount is zero for this student';
            return s.detail || 'not applicable';
          };
          const names = stillMissing.map(vi => {
            const r = reasonOf(vi);
            return `${vi.fee_head_name}${vi.month ? ` (${vi.month})` : ''}${r ? ` — ${r}` : ''}`;
          }).join(', ');
          if (realSelectedItems.length === 0) {
            toast.error(`Bill banauna milena: ${names}`);
            releaseSubmitLock();
            printWindow?.close();
            return;
          }
          toast(`Skipped (bill banauna milena): ${names}`, { icon: '⚠️' });
        }
          const processed: InvoiceRow[] = [];
          for (const inv of allInv) {
            const items: FeeLine[] = (inv.items || []).map((item: any) => {
              const monthName = (item.month || '').trim();
              const itemPaid = Number(item.amount_paid || 0);
              const itemAmount = Number(item.amount);
              const itemDiscount = Number(item.discount || 0);
              const itemFine = Number(item.fine || 0);
              return {
                fee_head_id: item.fee_head, fee_head_name: item.fee_head_name || `Fee #${item.fee_head}`,
                fee_head_frequency: item.fee_head_frequency || 'monthly',
                fee_head_condition: item.fee_head_condition || 'monthly',
                fee_head_collection_months: item.fee_head_collection_months || '',
                amount: itemAmount, discount: itemDiscount, fine: itemFine, paid: itemPaid, due: itemAmount - itemDiscount + itemFine - itemPaid,
                selected: false,
                month: monthName, invoice_id: inv.id,
              };
            });
            const total = items.reduce((s, i) => s + i.amount, 0);
            const paid = items.reduce((s, i) => s + i.paid, 0);
            processed.push({ id: inv.id, invoice_no: inv.invoice_no, status: inv.status, total, paid, due: total - paid, items, expanded: inv.status !== 'paid' });
          }
          setStudentInvoices(processed);
        } catch (e) { toast.error('Failed to generate invoices for virtual items'); releaseSubmitLock(); printWindow?.close(); return; }
      }

      const priorityOrder: Record<string, number> = {
        'one_time': 0,
        'exam': 1,
        'late_fee': 2,
        'transport': 3,
        'computer_lab': 4,
        'library': 5,
        'monthly': 6,
      };

      const sortedItems = [...realSelectedItems].sort((a, b) => {
        const pa = priorityOrder[a.fee_head_condition] ?? 5;
        const pb = priorityOrder[b.fee_head_condition] ?? 5;
        if (pa !== pb) return pa - pb;
        return (getMonthIndex(a.month) || 99) - (getMonthIndex(b.month) || 99);
      });

      let remainingPayment = receivedAmount;
      const invoiceItems = sortedItems.map(i => {
        // net payable per charge: base - discount + fine; only the unpaid
        // remainder of THAT charge can be allocated (backend re-validates).
        const owedBefore = Math.max(0, Number(i.amount || 0) - Number(i.discount || 0)
          + Number(i.fine || 0) - Number((i as any).fine_waived || 0) - Number(i.paid || 0));
        const paidNow = remainingPayment > 0 ? Math.min(owedBefore, remainingPayment) : 0;
        remainingPayment -= paidNow;
        return {
          invoice_id: i.invoice_id,
          fee_head_id: i.fee_head_id,
          amount: paidNow,
          month: i.month,
        };
      }).filter(i => i.invoice_id > 0);

      // Carry-forward-only payments legitimately have no invoice items; the
      // backend settles old-session dues from a cash-only payment.
      if (invoiceItems.length === 0 && !carryForwardOnly) {
        toast.error('No valid invoice items to pay'); releaseSubmitLock(); printWindow?.close(); return;
      }

      // Idempotency: generate ONE key per logical attempt and reuse it on
      // retry. A fresh key on every click meant a lost response + retry could
      // create a second real payment; the backend can only replay when it sees
      // the same key again. The key is cleared on Reset / student change.
      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current = (typeof crypto !== 'undefined' && (crypto as any).randomUUID)
          ? (crypto as any).randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      }
      const idempotencyKey = idempotencyKeyRef.current;
      // Backend authority: send WHAT was chosen (lines + discount BASIS +
      // fine). The backend recomputes every rupee from database state;
      // the frontend-computed discountAmt below is preview only.
      const result = await payments.record({
        student_id: selectedStudent.id, academic_year_id: currentYear.id,
        date: dateAd, date_bs: dateBs, amount: receivedAmount, payment_mode: paymentMode,
        transaction_id: transactionId, discount: 0,
        discount_pct: discountPctClamped, discount_fixed: fixedDiscountClamped,
        fine: fineClamped, remarks, invoice_items: invoiceItems,
        idempotency_key: idempotencyKey,
      });

      const pd = result.data;
      // Backend replay of a previously committed payment (same idempotency key)
      // already carries its authoritative receipt. Treat it as success — do
      // not record it twice or show a misleading "failed" toast.
      const wasDuplicateReplay = Boolean((pd as any).duplicate);
      if (wasDuplicateReplay) toast.success('Y payment before nai record bhayeko thiyo — receipt dekhairako chu.');
      idempotencyKeyRef.current = null;
      let freshHistory: any[] = [];
      try { const hr = await payments.list({ student: selectedStudent.id, academic_year: currentYear?.id, page_size: 50 }); freshHistory = (hr.data.results || []).filter((p: any) => p.status !== 'Reversed' && !p.is_reversed); } catch (err: any) {}

      // --- Authoritative receipt (backend snapshots + validated equations).
      // Items come from the transaction's immutable snapshots — never from
      // mixed frontend scopes — so Total/Received/Advance/Due always agree.
      const rz = pd.receipt || null;
      const mapPrevRow = (r: any) => ({
        is_cf: true,
        fee_head: r.from_session ? `${r.fee_head || 'Fee'} (${r.from_session})` : (r.fee_head || 'Fee'),
        amount: Number(r.due_before || 0),
        discount: 0,
        discount_type: 'none',
        discount_value: 0,
        fine: 0,
        fine_waived: 0,
        net: Number(r.due_before || 0),
        total: Number(r.due_before || 0),
        paid: Number(r.settled_before || 0) + Number(r.paid_now || 0),
        paid_now: Number(r.paid_now || 0),
        remaining: Number(r.due_after || 0),
        month: r.month || '',
        raw_month: r.month || '',
        invoice_no: '',
      });
      const mapCurRow = (r: any) => ({
        fee_head: r.fee_head || 'Fee',
        amount: Number(r.gross || 0),
        discount: Number(r.discount || 0),
        discount_type: r.discount_type || 'fixed',
        discount_value: Number(r.discount_value || 0),
        benefit_type: r.benefit_type || 'plain',
        benefit_label: r.benefit_label || '',
        counter_discount: Number(r.discount_applied_this_payment || 0),
        fine: Number(r.fine || 0),
        fine_added: Number(r.fine_added || 0),
        fine_waived: Number((r as any).fine_waived || 0),
        fine_covered_this_payment: Number((r as any).fine_covered_this_payment || 0),
        // Prefer the backend's immutable net snapshot: it already carries the
        // line's fine minus waiver exactly as recorded. Re-deriving it from
        // gross used to disagree with the server on older/estimated rows,
        // making the receipt table contradict its own Total Payable.
        net: Number(r.net ?? (Number(r.gross || 0) - Number(r.discount || 0) + Number(r.fine || 0)
          - Number((r as any).fine_waived || 0))),
        total: Number(r.gross || 0),
        paid: Number(r.paid_before || 0) + Number(r.paid_now || 0),
        paid_now: Number(r.paid_now || 0),
        remaining: Number(r.due_after || 0),
        month: r.month || '',
        raw_month: r.month || '',
        invoice_no: r.invoice_no || '',
      });
      let receiptItems: any[];
      let receivedCash = receivedAmount;
      let newAdvance = Number(pd.advance || 0);
      let consumedAdvance = Number(pd.advance_consumed || 0);
      let receiptNo: string = pd.receipt_no || pd.payment_no;
      if (rz) {
        receiptItems = [
          ...(rz.previous_dues || []).map(mapPrevRow),
          ...(rz.current_items || []).map(mapCurRow),
        ];
        receivedCash = Number(rz.summary?.cash_received ?? receivedAmount);
        newAdvance = Number(rz.summary?.new_advance ?? newAdvance);
        consumedAdvance = Number(rz.summary?.advance_consumed ?? consumedAdvance);
        receiptNo = rz.receipt_no || receiptNo;
      } else {
        const allocItems: any[] = (pd.allocation || []).map((a: any) => ({
          fee_head: a.label ? `${a.fee_head_name || 'Fee'} (${a.label})` : (a.fee_head_name || 'Fee'),
          amount: Number(a.amount || 0),
          discount: Number(a.discount || 0),
          discount_type: a.discount_type || 'fixed',
          discount_value: Number(a.discount_value || 0),
          counter_discount: Number(a.discount_applied_this_payment || 0),
          fine: Number(a.fine || 0),
          fine_waived: Number(a.fine_waived || 0),
          net: Number(a.net || 0),
          total: Number(a.gross || a.amount || 0),
          paid: Number(a.amount || 0) + Number(a.fine || 0),
          paid_now: Number(a.amount || 0) + Number(a.fine || 0) + Number(a.advance_amount || 0),
          remaining: Number(a.due_after || 0),
          month: a.month || '',
          raw_month: a.month || '',
          invoice_no: a.invoice_no || '',
        }));
        receiptItems = allocItems.length > 0 ? allocItems : (() => {
          let remainingPayment2 = receivedAmount;
          const results: any[] = [];
          for (let idx = 0; idx < sortedItems.length; idx++) {
            const i = sortedItems[idx];
            const inv = studentInvoices.find(inv => inv.id === i.invoice_id);
            const itemDisc = Number(i.discount || 0);
            const itemFine = Number(i.fine || 0);
            const netPayable = Number(i.amount || 0) - itemDisc + itemFine;
            const owedBefore = netPayable - Number(i.paid || 0);
            const paidNow = remainingPayment2 > 0 ? Math.min(owedBefore, remainingPayment2) : 0;
            remainingPayment2 -= paidNow;
            const remaining = owedBefore - paidNow;
            results.push({ fee_head: i.fee_head_name, amount: Number(i.amount || 0), discount: itemDisc, fine: itemFine, total: Number(i.amount || 0), paid: Number(i.paid || 0) + paidNow, paid_now: paidNow, remaining: remaining > 0 ? remaining : 0, month: i.month, raw_month: i.month, invoice_no: inv?.invoice_no || '' });
          }
          return results;
        })();
      }

      // The backend receipt is authoritative. Keep three DIFFERENT discount
      // meanings apart: `summary.discount` is what the counter keyed in for
      // this transaction; the lines carry every concession on the charge, and
      // the receipt table must add up to `summary.total_payable`.
      const counterDiscount = rz ? Number(rz.summary?.discount || 0) : Number(pd.discount || 0);
      const receiptDiscountTotal = receiptItems.reduce((s: number, i: any) => s + Number(i.discount || 0), 0);
      const receiptFineTotal = receiptItems.reduce((s: number, i: any) => s + Number(i.fine || 0), 0);
      const receiptFineWaivedTotal = receiptItems.reduce((s: number, i: any) => s + Number(i.fine_waived || 0), 0);
      const receiptPayableTotal = rz?.summary?.total_payable != null
        ? Number(rz.summary.total_payable)
        : receiptItems.reduce((s: number, i: any) => s + Math.max(Number(i.net || 0), 0), 0);

      // Allocation split for the receipt: past-month dues vs current-month
      // vs advance months, from the authoritative rows (paid_now = total
      // applied incl. consumed advance). Bill remaining due comes from the
      // validated backend equation, not from re-added frontend scopes.
      let outstandingAfter: any = null;
      try {
        const oa = await invoices.studentOutstanding(selectedStudent.id, currentYear.id, BS_MONTHS_ENGLISH[bsMonthIdx]);
        outstandingAfter = oa.data;
      } catch (err: any) {}
      const curBsMonthName = (outstandingAfter?.current_month) || feeCalculationData?.current_month || BS_MONTHS_ENGLISH[bsMonthIdx];
      const curIdx = BS_MONTHS_ENGLISH.indexOf(curBsMonthName);
      const monthOf = (m: string) => BS_MONTHS_ENGLISH.indexOf((m || '').trim());
      const sumApplied = (list: any[]) => list.reduce((s: number, a: any) => s + Number(a.paid_now ?? 0), 0);
      const pastPaid = sumApplied(receiptItems.filter(a => { const mi = monthOf(a.raw_month || a.month); return mi >= 0 ? mi < curIdx : true; }));
      const currentPaid = sumApplied(receiptItems.filter(a => monthOf(a.raw_month || a.month) === curIdx));
      const advancePaid = sumApplied(receiptItems.filter(a => monthOf(a.raw_month || a.month) > curIdx));
      const billRemainingDue = rz
        ? Number(rz.summary?.remaining_due || 0)
        : receiptItems.reduce((s: number, i: any) => s + Math.max(Number(i.remaining || 0), 0), 0);
      const outstandingAfterTotal = Number(outstandingAfter?.total_due || 0);
      const otherUnpaidDues = Math.max(outstandingAfterTotal - billRemainingDue, 0);

      setReceiptData({
        payment_no: pd.payment_no, receipt_no: receiptNo,
        status: pd.status || (pd.is_reversed ? 'Reversed' : 'Active'), date: dateAd, date_bs: dateBs,
        student_name: selectedStudent.full_name, admission_no: selectedStudent.admission_no,
        roll_no: selectedStudent.roll_no || '', class_name: selectedStudent.class_room_name || '',
        section_name: selectedStudent.section_name || '', father_name: selectedStudent.father_name || '',
        phone: selectedStudent.phone || selectedStudent.father_phone || '',
        academic_year_name: currentYear?.name || '',
        payment_time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        items: receiptItems,
        total_due: receiptItems.reduce((s, i) => s + (Number(i.total) || 0), 0),
        discount: receiptDiscountTotal,
        counter_discount: counterDiscount,
        fine: receiptFineTotal,
        fine_waived: receiptFineWaivedTotal,
        total_payable: receiptPayableTotal,
        net_payable: receiptPayableTotal,
        received: receivedCash, balance,
        advance: newAdvance,
        advance_consumed: consumedAdvance,
        carry_forward_settled: Number(pd.carry_forward_settled || 0),
        past_paid: pastPaid,
        current_month_paid: currentPaid,
        advance_paid: advancePaid,
        bill_remaining_due: Math.max(billRemainingDue, 0),
        other_unpaid_dues: otherUnpaidDues,
        current_bs_month: curBsMonthName,
        outstanding_after_total: outstandingAfterTotal,
        payment_mode: paymentMode, transaction_id: transactionId, remarks,
        school_name: school?.name || 'School', school_address: school?.address || '', school_phone: school?.phone || '',
        receipt_footer: school?.receipt_footer || 'Thank you for your payment!',
        accountant_name: user?.full_name || user?.username || '',
        payment_history: freshHistory,
      });
      toast.success(`Rs. ${receivedAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} payment recorded!`);
      setStep('receipt');
      try { const hr = await payments.list({ student: selectedStudent.id, academic_year: currentYear?.id, page_size: 10 }); setPaymentHistory(hr.data.results || []); } catch (err: any) {}
      // Refresh stats and today's collection
      try {
        const [statsRes, todayRes] = await Promise.allSettled([invoices.stats({ academic_year: currentYear?.id }), payments.todayCollection()]);
        if (statsRes.status === 'fulfilled') {
          const d = statsRes.value.data;
          setStudentFeeMap(d.students || {});
        }
        if (todayRes.status === 'fulfilled') setTodayData(todayRes.value.data);
      } catch (err: any) {}
      // Collect form ko data fresh gara (stale paid/due le next preview bigardaina).
      // Receipt view mai basne — step change hudaina, receiptData pani safe.
      try { await selectStudent(selectedStudent, { goCollect: false }); } catch (err: any) {}
      // Print receipt using standardized format
      // NOTE: receiptData is stale here (setReceiptData hasn't re-rendered yet),
      // so we use local variables directly for items and other fresh values.
      const printData = {
          school_name: school?.name || 'School',
          school_address: school?.address || '',
          school_phone: school?.phone || '',
          receipt_no: receiptNo,
          payment_no: pd.payment_no,
          // Use THIS payment's own status. Reading stale `receiptData.status`
          // printed a fresh, active payment with the previous receipt's VOID
          // badge (or vice versa).
          status: pd.status || (pd.is_reversed ? 'Reversed' : 'Active'),
          receipt_footer: school?.receipt_footer || '',
          date_bs: dateBs,
          payment_time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
          payment_mode: paymentMode,
          student_name: selectedStudent?.full_name,
          class_name: selectedStudent?.class_room_name,
          section_name: selectedStudent?.section_name,
          admission_no: selectedStudent?.admission_no,
          roll_no: selectedStudent?.roll_no,
          items: receiptItems,
          total_fee: receiptItems.reduce((s: number, i: any) => s + (Number(i.total || 0)), 0),
          // Full line-level figures from the backend receipt. The payment
          // header only describes what THIS transaction keyed in; a part
          // payment or an older fine would otherwise make the summary rows
          // disagree with their own item table.
          fine: receiptFineTotal,
          discount: receiptDiscountTotal,
          fine_waived: receiptFineWaivedTotal,
          total_payable: receiptPayableTotal,
          received: receivedCash,
          amount: receivedCash,
          amount_in_words: rz?.amount_in_words,
          bill_remaining_due: Math.max(billRemainingDue, 0),
          received_by_name: user?.full_name || user?.username,
          remarks,
        };
      // The window was opened synchronously on click, so this only fills it in -
      // no second popup attempt, and therefore nothing for the browser to block.
      setTimeout(() => {
        if (!printWindow) return;
        const printed = printCompactReceipt(printData, school ? {
          name: school.name,
          address: school.address,
          phone: school.phone,
          email: school.email,
          logo: (school as any).logo,
          accountant_signature: (school as any).accountant_signature,
          accountant_name: (school as any).accountant_name,
          receipt_footer: school.receipt_footer,
        } : null, printWindow);
        // A blocked popup looks exactly like a successful print until the
        // cashier reaches for a receipt that was never rendered.
        if (!printed) {
          toast.error('Receipt render bhayena — Receipts bata print garne gunus.');
        }
      }, 300);
    } catch (err: any) {
      const data = err?.response?.data;
      // DRF field errors ({ date: ['...'], ... }) have no `detail`; collapsing
      // them to "Payment failed" hides why the cashier's input was rejected.
      let message = data?.detail || 'Payment failed';
      if (!message && data && typeof data === 'object') {
        message = Object.entries(data)
          .map(([field, val]) => `${field}: ${Array.isArray(val) ? val.join(' ') : String(val)}`)
          .join(' · ');
      }
      toast.error(message);
      // The payment never happened, so there is no receipt to show. Close the tab
      // we opened on click rather than leaving a blank one behind.
      printWindow?.close();
    } finally { setSubmitting(false); submittingRef.current = false; }
  };

  const resetAll = async () => {
    setStep('search'); setSelectedStudent(null); setStudentInvoices([]); setAllFeeItems([]); setStudentFeeStructures([]); setReceiptData(null); setPaymentHistory([]); setRefundHistory([]); setCarryForwardDues([]); setCarryForwardTotal(0); setFeeCalculationData(null); setBillData(null); setOutstandingData(null); setDiscount(0); setFixedDiscount(0); setScholarshipHint(''); setFine(0); setReceivedTouched(false); setReceivedAmount(0); setFeesLoadError('');
    // A reset is a new logical payment; an old idempotency key must not follow
    // the cashier into the next student's collection.
    idempotencyKeyRef.current = null;
    selectStudentRequestRef.current += 1;
    try {
      const [studentsRes, statsRes] = await Promise.allSettled([
        students.list({ page_size: 500, academic_year: currentYear?.id }),
        invoices.stats({ academic_year: currentYear?.id }),
      ]);
      if (studentsRes.status === 'fulfilled') setAllStudents((studentsRes.value.data.results || []).filter((s: any) => s.is_active));
      else setFeesLoadError('Student list could not be refreshed.');
      if (statsRes.status === 'fulfilled') {
        const d = statsRes.value.data;
        setStudentFeeMap(d.students || {});
        setMonthlyData(d.monthly || []);
      } else setFeesLoadError('Fee summary could not be refreshed — money totals may be stale.');
    } catch (err: any) { setFeesLoadError('Fee data could not be refreshed — money totals may be stale.'); }
  };

  // Full wipe of ONE student's financial records (invoices, payments,
  // advances, refunds, ledger) so every paid/previously-paid box goes empty.
  const runResetDelete = async (mode: 'student' | 'allSessions') => {
    if (!selectedStudent) return;
    if (mode === 'student' && !currentYear?.id) return;
    try {
      const res = mode === 'student'
        ? await invoices.resetStudentFinancials({ student_id: selectedStudent.id, academic_year: currentYear!.id })
        : await invoices.resetStudentAllSessions({ student_id: selectedStudent.id });
      const d: any = res.data || {};
      toast.success(mode === 'student'
        ? `Deleted: ${d.invoices || 0} bills, ${d.payments || 0} payments, ${d.advances || 0} advances. Student is now empty.`
        : `Deleted: ${d.invoices || 0} bills, ${d.payments || 0} payments, ${d.advances || 0} advances across ALL sessions.`);
      await selectStudent(selectedStudent);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Reset failed.');
    } finally {
      setResetting(false);
      setResetPrompt(null);
    }
  };

  const handleResetStudentFinancials = async () => {
    if (!selectedStudent || !currentYear?.id || resetting) return;
    setResetting(true);
    let prompted = false;
    try {
      const dryRes = await invoices.resetStudentFinancials({
        student_id: selectedStudent.id, academic_year: currentYear.id, dry_run: true,
      });
      const c: any = dryRes.data || {};
      const parts = [
        ['invoices', 'bill'], ['payments', 'payment'], ['advances', 'advance'],
        ['refunds', 'refund'], ['ledger_entries', 'ledger entry'],
      ].filter(([k]) => Number(c[k] || 0) > 0)
       .map(([k, label]) => `${c[k]} ${label}${Number(c[k]) === 1 ? '' : 's'}`);
      if (parts.length === 0) {
        toast.success('No financial records to delete — already empty.');
        return;
      }
      prompted = true;
      setResetPrompt({ mode: 'student', stage: 1, parts, invoices: Number(c.invoices || 0), payments: Number(c.payments || 0), advances: Number(c.advances || 0) });
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Reset failed.');
    } finally {
      if (!prompted) setResetting(false);
    }
  };

  const handleResetAllSessions = async () => {
    if (!selectedStudent || resetting) return;
    setResetting(true);
    let prompted = false;
    try {
      const dryRes = await invoices.resetStudentAllSessions({
        student_id: selectedStudent.id, dry_run: true,
      });
      const c: any = dryRes.data || {};
      const parts = [
        ['invoices', 'bill'], ['payments', 'payment'], ['advances', 'advance'],
        ['refunds', 'refund'], ['ledger_entries', 'ledger entry'],
      ].filter(([k]) => Number(c[k] || 0) > 0)
       .map(([k, label]) => `${c[k]} ${label}${Number(c[k]) === 1 ? '' : 's'}`);
      if (parts.length === 0) {
        toast.success('No financial records to delete — already empty.');
        return;
      }
      prompted = true;
      setResetPrompt({ mode: 'allSessions', stage: 1, parts, invoices: Number(c.invoices || 0), payments: Number(c.payments || 0), advances: Number(c.advances || 0) });
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Reset failed.');
    } finally {
      if (!prompted) setResetting(false);
    }
  };

  const printStudentFees = async (s: any) => {
    // Opened before the awaits: a popup created after the API round trip is
    // blocked by Chrome as unsolicited, so the summary silently never printed.
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) {
      toast.error('Browser le popup block garyo — popup allow garera feri print gara.');
      return;
    }
    const sch = school;
    const yearId = currentYear?.id;

    let invoiceItems: any[] = [];
    let paymentList: any[] = [];
    let structList: any[] = [];
    let printExamMonths: string[] = [];
    let printExamMonthsSet: Set<string> = new Set();
    // Backend fee engine — the only source that knows a student's charges when
    // no invoice has been generated yet (see the note above the row builder).
    let calcHeads: any[] = [];
    let calcCurrentMonth = '';
    let futureTotal = 0;
    try {
      const [invRes, payRes, structRes, examMonthsRes, calcRes] = await Promise.allSettled([
        invoices.list({ student: s.id, academic_year: yearId, page_size: 100 }),
        payments.list({ student: s.id, academic_year: yearId, page_size: 100 }),
        feeStructures.list({ class_room: s.current_class, academic_year: yearId }),
        yearId ? invoices.examMonths(yearId) : Promise.resolve(null),
        yearId ? invoices.feeCalculation(s.id, yearId, BS_MONTHS_ENGLISH[bsMonthIdx]) : Promise.resolve(null),
      ]);
      if (invRes.status === 'fulfilled') invoiceItems = invRes.value.data.results || [];
      if (payRes.status === 'fulfilled') paymentList = payRes.value.data.results || [];
      if (structRes.status === 'fulfilled') structList = structRes.value.data.results || [];
      if (examMonthsRes.status === 'fulfilled' && examMonthsRes.value) printExamMonths = examMonthsRes.value.data.exam_months || [];
      if (calcRes.status === 'fulfilled' && calcRes.value) {
        calcHeads = calcRes.value.data?.fee_heads || [];
        calcCurrentMonth = calcRes.value.data?.current_month || '';
      }
      printExamMonthsSet = new Set(printExamMonths);
      for (const _h of calcHeads) {
        if (/exam/i.test(_h.name || '') || String(_h.condition || '').toLowerCase() === 'exam') {
          for (const _m of (_h.months || [])) printExamMonthsSet.add(_m.month);
        }
      }
    } catch (err: any) {}

    const structHeads = (structList || [])
      .filter((fs: any) => fs.fee_head_condition !== 'late_fee')
      .filter((fs: any) => fs.fee_head_condition !== 'transport' || s.is_bus_holder)
      .map((fs: any) => ({
        fee_head_id: fs.fee_head,
        fee_head_name: fs.fee_head_name || `Fee #${fs.fee_head}`,
        fee_head_condition: fs.fee_head_condition || '',
        amount: Math.round(Number(fs.amount || 0)),
        months: parseCollectionMonths(fs.fee_head_collection_months || '', fs.fee_head_condition, printExamMonths),
      }));

    const headMap: Record<string, { months: Record<string, { amount: number; discount: number; fine: number; fineWaived: number; paid: number; due: number }>; total: number; totalDiscount: number; totalFine: number; totalFineWaived: number; totalPaid: number; totalDue: number }> = {};
    const ensureMonth = (headName: string, month: string) => {
      if (!headMap[headName]) headMap[headName] = { months: {}, total: 0, totalDiscount: 0, totalFine: 0, totalFineWaived: 0, totalPaid: 0, totalDue: 0 };
      if (!headMap[headName].months[month]) headMap[headName].months[month] = { amount: 0, discount: 0, fine: 0, fineWaived: 0, paid: 0, due: 0 };
    };

    // ---- Row builder -----------------------------------------------------
    // The backend fee engine goes FIRST: it projects a student's charges even
    // when NO invoice has been generated yet, which is exactly the student who
    // has never paid (zero invoices, full dues). Building this table from
    // invoices alone — and then dropping every month with paid <= 0 — printed an
    // empty "No fee records found" page wearing a green PAID badge while the
    // collect screen beside it showed Rs. 42,250 due.
    const addRow = (headName: string, month: string, amount: number, discount: number, fineAmt: number, paid: number, fineWaived = 0) => {
      ensureMonth(headName, month);
      const md = headMap[headName].months[month];
      md.amount += amount;
      md.discount += discount;
      md.fine += fineAmt;
      md.fineWaived += fineWaived;
      md.paid += paid;
    };

    let engineUsed = false;
    for (const head of calcHeads) {
      const headName = head.name || `Fee #${head.id}`;
      for (const m of (head.months || [])) {
        const amount = Number(m.amount || 0);
        const paid = Number(m.paid || 0);
        if (amount <= 0 && paid <= 0) continue;
        // Advance months are not payable yet — same scope as every other box
        // on the collect screen (Baisakh → running month). Counted separately
        // so the summary can say they exist instead of silently omitting them.
        if (m.is_future) { futureTotal += Number(m.due || 0); continue; }
        engineUsed = true;
        addRow(headName, (m.month || '').trim(), amount, Number(m.discount || 0), Number(m.fine || 0), paid, Number((m as any).fine_waived || 0));
      }
    }

    // Invoice items fill in whatever the engine did not return (a charge raised
    // outside the structure, a late fee, an old head that was since removed).
    for (const inv of invoiceItems) {
      for (const item of (inv.items || [])) {
        const headName = item.fee_head_name || `Fee #${item.fee_head}`;
        let month = (item.month || '').trim();
        const struct = structHeads.find(fs => fs.fee_head_id === item.fee_head);
        if (!month && struct && struct.months.length === 1) month = struct.months[0];
        if (!month) month = 'N/A';
        const condition = item.fee_head_condition || struct?.fee_head_condition || '';
        if (condition === 'transport' && !s.is_bus_holder) continue;
        if (condition === 'exam' && printExamMonthsSet.size > 0 && month && !printExamMonthsSet.has(month)) continue;
        // Engine already owns this head+month — never count a charge twice.
        if (engineUsed && headMap[headName]?.months?.[month]) continue;
        addRow(headName, month, Number(item.amount || 0), Number(item.discount || 0), Number(item.fine || 0), Number(item.amount_paid || 0), Number((item as any).fine_waived || 0));
      }
    }

    // Recompute totals from the table itself so every figure is internally consistent
    let totalFee = 0;
    let totalDiscount = 0;
    let totalFine = 0;
    let totalFineWaived = 0;
    let totalPaid = 0;
    for (const headName of Object.keys(headMap)) {
      const hd = headMap[headName];
      let ht = 0, hdisc = 0, hfine = 0, hwaived = 0, hp = 0;
      for (const m of Object.keys(hd.months)) {
        const md = hd.months[m];
        // A waived fine was written off by the school; charging it here would
        // show a due amount the backend will never collect.
        md.due = Math.max(0, md.amount - md.discount + md.fine - md.fineWaived - md.paid);
        ht += md.amount; hdisc += md.discount; hfine += md.fine; hwaived += md.fineWaived; hp += md.paid;
      }
      hd.total = ht; hd.totalDiscount = hdisc; hd.totalFine = hfine; hd.totalFineWaived = hwaived; hd.totalPaid = hp;
      hd.totalDue = Math.max(0, ht - hdisc + hfine - hwaived - hp);
      totalFee += ht; totalDiscount += hdisc; totalFine += hfine; totalFineWaived += hwaived; totalPaid += hp;
    }
    const totalDue = Math.max(0, totalFee - totalDiscount + totalFine - totalFineWaived - totalPaid);
    // An empty table used to fall through to "PAID" (totalDue is 0 when there
    // are no rows at all) — a student who owes everything wore a green badge.
    const hasRows = Object.keys(headMap).length > 0;
    const statusLabel = !hasRows ? 'NO FEE DATA' : totalDue <= 0 ? 'PAID' : (totalPaid > 0 ? 'PARTIAL' : 'UNPAID');
    const statusColor = !hasRows ? '#64748b' : totalDue <= 0 ? '#059669' : (totalPaid > 0 ? '#d97706' : '#dc2626');

    const BS_MONTHS_LOCAL = BS_MONTHS_ENGLISH;
    const feeHeadOrder = ['Admission Fee', 'Tuition Fee'];
    const sortedHeads = Object.entries(headMap).sort((a, b) => {
      const ai = feeHeadOrder.indexOf(a[0]);
      const bi = feeHeadOrder.indexOf(b[0]);
      const aOrd = ai >= 0 ? ai : 100 + a[0].localeCompare(b[0]);
      const bOrd = bi >= 0 ? bi : 100 + b[0].localeCompare(a[0]);
      return aOrd - bOrd;
    });

    win.document.write(`<!DOCTYPE html><html><head><title>Fee Summary - ${escapeHtml(s.full_name)}</title><style>
  .cute-table{border-collapse:separate;border-spacing:0 6px}
  .cute-table th{background:transparent!important;border:0!important;padding:3px 6px!important;color:#fb7185;font-size:9px;letter-spacing:.08em;text-transform:uppercase}
  .cute-table td{background:rgba(255,255,255,.92);border:1px solid rgba(251,113,133,.18);padding:3px 6px!important}
  .cute-table tbody td:first-child{border-radius:9px 0 0 9px}
  .cute-table tbody td:last-child{border-radius:0 9px 9px 0}

      @page { size: A4 portrait; margin: 0 !important; }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0 !important; padding: 0 !important; width: 100%; }
      body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 8px; color: #1e1b4b; background: #fff; padding: 4mm 5mm !important; line-height: 1.3; }
      @media print { html, body { margin: 0 !important; padding: 0 !important; } }

      .header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 6px; border-bottom: 2.5px solid #4338ca; margin-bottom: 6px; }
      .school-left { display: flex; align-items: center; gap: 8px; }
      .school-logo { width: 32px; height: 32px; background: linear-gradient(135deg, #312e81, #6366f1); border-radius: 6px; display: flex; align-items: center; justify-content: center; color: #fff; font-size: 15px; font-weight: 900; box-shadow: 0 2px 6px rgba(99,102,241,0.3); }
      .school-name { font-size: 14px; font-weight: 900; color: #312e81; line-height: 1.1; }
      .school-sub { font-size: 8px; color: #6366f1; margin-top: 1px; }
      .header-right { text-align: right; }
      .status-badge { display: inline-block; padding: 2px 10px; border-radius: 12px; font-size: 9px; font-weight: 900; color: #fff; background: ${statusColor}; letter-spacing: 1px; box-shadow: 0 2px 6px ${statusColor}40; }
      .print-date { font-size: 7px; color: #6366f1; margin-top: 2px; font-weight: 600; }

      .title-bar { background: linear-gradient(135deg, #eef2ff, #e0e7ff); border: 1px solid #a5b4fc; border-radius: 5px; padding: 4px 10px; text-align: center; margin-bottom: 6px; }
      .title-bar h2 { font-size: 11px; font-weight: 900; color: #312e81; letter-spacing: 1.5px; text-transform: uppercase; }
      .title-bar .sub { font-size: 8px; color: #6366f1; margin-top: 1px; font-weight: 600; }

      .student-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; margin-bottom: 6px; }
      .info-card { background: #f5f3ff; border: 1px solid #c7d2fe; border-radius: 4px; padding: 4px 6px; border-left: 2.5px solid #6366f1; }
      .info-card .label { font-size: 6px; font-weight: 800; color: #6366f1; text-transform: uppercase; letter-spacing: 0.4px; margin-bottom: 1px; }
      .info-card .value { font-size: 9px; font-weight: 800; color: #1e1b4b; }

      .section-title { font-size: 9px; font-weight: 900; color: #312e81; margin: 6px 0 4px; padding-bottom: 2px; border-bottom: 1.5px solid #c7d2fe; display: flex; align-items: center; gap: 4px; }
      .section-title .icon { width: 14px; height: 14px; background: linear-gradient(135deg, #312e81, #6366f1); border-radius: 3px; display: flex; align-items: center; justify-content: center; color: #fff; font-size: 8px; }

      .fee-table { width: 100%; border-collapse: collapse; margin-bottom: 6px; font-size: 7.5px; }
      .fee-table thead th { background: linear-gradient(135deg, #312e81, #4338ca); color: #fff; font-size: 6.5px; text-transform: uppercase; letter-spacing: 0.4px; padding: 3px 5px; text-align: center; font-weight: 800; }
      .fee-table thead th:first-child { text-align: left; border-radius: 3px 0 0 0; }
      .fee-table thead th:last-child { border-radius: 0 3px 0 0; }
      .fee-table thead th.text-left { text-align: left; }
      .fee-table thead th.text-right { text-align: right; }
      .fee-table tbody td { padding: 2.5px 5px; border-bottom: 0.5px solid #e0e7ff; text-align: center; font-size: 7.5px; }
      .fee-table tbody td:first-child { text-align: left; font-weight: 700; color: #1e1b4b; }
      .fee-table tbody td.text-right { text-align: right; font-weight: 700; }
      .fee-table tbody tr:nth-child(even) { background: #f5f3ff; }
      .fee-table tbody tr:nth-child(odd) { background: #ffffff; }
      .fee-table tfoot td { padding: 3px 5px; font-weight: 900; font-size: 8px; background: linear-gradient(135deg, #eef2ff, #e0e7ff); border-top: 1.5px solid #4338ca; color: #312e81; }

      .head-row td { background: linear-gradient(135deg, #e0e7ff, #c7d2fe) !important; font-weight: 800 !important; color: #312e81 !important; font-size: 8px !important; }
      .head-row td .head-badge { display: inline-block; background: linear-gradient(135deg, #312e81, #4338ca); color: #fff; font-size: 6px; padding: 0.5px 4px; border-radius: 2px; margin-left: 3px; font-weight: 700; }

      .paid { color: #059669; font-weight: 800; }
      .due { color: #dc2626; font-weight: 800; }
      .partial { color: #d97706; font-weight: 800; }

      .summary-grid { display: grid; grid-template-columns: 1fr 220px; gap: 8px; margin-top: 8px; }
      .summary-box { background: #f5f3ff; border: 1px solid #a5b4fc; border-radius: 5px; padding: 6px 8px; }
      .summary-box h4 { font-size: 7px; font-weight: 800; color: #6366f1; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px; border-bottom: 1px solid #c7d2fe; padding-bottom: 2px; }
      .sum-row { display: flex; justify-content: space-between; padding: 2px 0; font-size: 8px; color: #334155; }
      .sum-row.total { border-top: 1.5px solid #4338ca; margin-top: 2px; padding-top: 3px; font-size: 9px; font-weight: 900; color: #312e81; }
      .sum-row.green { color: #059669; font-weight: 700; }
      .sum-row.red { color: #dc2626; font-weight: 700; }

      .payment-table { width: 100%; border-collapse: collapse; font-size: 7.5px; margin-top: 4px; }
      .payment-table thead th { background: linear-gradient(135deg, #065f46, #059669); color: #fff; font-size: 6px; text-transform: uppercase; padding: 2.5px 4px; text-align: left; font-weight: 800; }
      .payment-table thead th:last-child { text-align: right; }
      .payment-table tbody td { padding: 2px 4px; border-bottom: 0.5px solid #d1fae5; font-size: 7.5px; }
      .payment-table tbody tr:nth-child(even) { background: #ecfdf5; }
      .payment-table tbody tr:nth-child(odd) { background: #ffffff; }
      .payment-table tbody td:last-child { text-align: right; font-weight: 800; color: #059669; }

      .footer { margin-top: 8px; text-align: center; font-size: 6px; color: #6366f1; border-top: 1px solid #c7d2fe; padding-top: 4px; font-weight: 600; }
      .footer .line { height: 1.5px; background: linear-gradient(90deg, transparent, #6366f1, transparent); margin-bottom: 3px; }

      @media print {
        body { padding: 0 !important; font-size: 7.5px; }
      }
        .fee-table, .payment-table { font-size: 8px; }
        .no-break { page-break-inside: avoid; }
      }
    </style></head><body>
      <div class="header">
        <div class="school-left">
          <div class="school-logo">${escapeHtml((sch?.name || 'S').charAt(0))}</div>
          <div>
            <div class="school-name">${escapeHtml(sch?.name || 'School Name')}</div>
            <div class="school-sub">${escapeHtml(sch?.address || '')}${sch?.phone ? ' | ' + escapeHtml(sch.phone) : ''}</div>
          </div>
        </div>
        <div class="header-right">
          <div class="status-badge">${statusLabel}</div>
          <div class="print-date">${formatBsDisplayShort(adToBs(new Date().toISOString().slice(0, 10)))} | ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</div>
        </div>
      </div>

      <div class="title-bar">
        <h2>Student Fee Summary</h2>
        <div class="sub">Fee breakdown by head &amp; month${calcCurrentMonth ? ` · Baisakh – ${calcCurrentMonth}` : ''}${futureTotal > 0 ? ` · advance months (Rs. ${futureTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}) not included` : ''}</div>
      </div>

      <div class="student-grid">
        <div class="info-card"><div class="label">Student Name</div><div class="value">${escapeHtml(s.full_name || '-')}</div></div>
        <div class="info-card"><div class="label">Class / Section</div><div class="value">${escapeHtml(s.class_room_name || '-')}${s.section_name ? ' - ' + escapeHtml(s.section_name) : ''}</div></div>
        <div class="info-card"><div class="label">Admission No</div><div class="value">${escapeHtml(s.admission_no || '-')}</div></div>
        <div class="info-card"><div class="label">Roll No</div><div class="value">${escapeHtml(s.roll_no || '-')}</div></div>
      </div>

      <div class="section-title"><div class="icon">📋</div> Fee Breakdown by Head & Month</div>

          ${sortedHeads.filter(([,hd]) => hd.total > 0 || hd.totalPaid > 0).length > 0 ? `
      <table class="cute-table fee-table">
        <thead>
          <tr>
            <th class="text-left" style="width:22%;">Fee Head</th>
            <th style="width:12%;">Month</th>
            <th class="text-right" style="width:12%;">Amount</th>
            <th class="text-right" style="width:12%;">Discount</th>
            <th class="text-right" style="width:10%;">Fine</th>
            <th class="text-right" style="width:12%;">Net</th>
            <th class="text-right" style="width:10%;">Paid</th>
            <th class="text-right" style="width:10%;">Due</th>
            <th style="width:10%;">Status</th>
          </tr>
        </thead>
        <tbody>
          ${sortedHeads.map(([headName, headData]) => {
            const months = Object.entries(headData.months).sort((a, b) => {
              const ai = BS_MONTHS_LOCAL.indexOf(a[0]);
              const bi = BS_MONTHS_LOCAL.indexOf(b[0]);
              return (ai >= 0 ? ai : 99) - (bi >= 0 ? bi : 99);
            });
            const headStatus = headData.totalDue <= 0 && headData.totalPaid > 0 ? 'paid' : (headData.totalPaid > 0 ? 'partial' : 'due');
            const headStatusColor = headStatus === 'paid' ? '#059669' : (headStatus === 'partial' ? '#d97706' : '#dc2626');
            let rows = `<tr class="head-row">
              <td colspan="9">${escapeHtml(headName)} <span class="head-badge">${months.length} month${months.length > 1 ? 's' : ''} · ${months.filter(([,md]) => md.paid > 0).length} paid</span></td>
            </tr>`;
            for (const [month, mData] of months) {
              if (mData.amount <= 0 && mData.paid <= 0) continue;
              const net = mData.amount - mData.discount + mData.fine - mData.fineWaived;
              const mStatus = mData.due <= 0 && mData.paid > 0 ? 'paid' : (mData.paid > 0 ? 'partial' : (mData.amount > 0 ? 'unpaid' : 'none'));
              const mStatusText = mStatus === 'paid' ? '✓ Paid' : (mStatus === 'partial' ? '◐ Partial' : (mStatus === 'unpaid' ? '✗ Unpaid' : '-'));
              const mStatusClass = mStatus === 'paid' ? 'paid' : (mStatus === 'partial' ? 'partial' : 'due');
              rows += `<tr>
                <td style="padding-left:16px; color:#64748b; font-weight:400;">${escapeHtml(headName)}</td>
                <td>${escapeHtml(month)}</td>
                <td class="text-right">Rs. ${mData.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td class="text-right" style="color:${mData.discount > 0 ? '#059669' : '#94a3b8'};">${mData.discount > 0 ? '- Rs. ' + mData.discount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}</td>
                <td class="text-right" style="color:${mData.fine > 0 ? '#dc2626' : '#94a3b8'};">${mData.fine > 0 ? '+ Rs. ' + mData.fine.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}${mData.fineWaived > 0 ? `<div style="color:#059669; font-size:7px;">- Rs. ${mData.fineWaived.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} waived</div>` : ''}</td>
                <td class="text-right" style="font-weight:600;">Rs. ${net.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td class="text-right paid">Rs. ${mData.paid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td class="text-right due">Rs. ${mData.due.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td class="${mStatusClass}" style="font-weight:700; font-size:8px;">${mStatusText}</td>
              </tr>`;
            }
            rows += `<tr style="background:linear-gradient(135deg, #e0e7ff, #c7d2fe) !important;">
              <td style="padding-left:16px; font-weight:900; color:#312e81;" colspan="2">Subtotal: ${escapeHtml(headName)}</td>
              <td class="text-right" style="font-weight:900; color:#1e1b4b;">Rs. ${headData.total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              <td class="text-right" style="font-weight:900; color:#059669;">${headData.totalDiscount > 0 ? '- Rs. ' + headData.totalDiscount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}</td>
              <td class="text-right" style="font-weight:900; color:#dc2626;">${headData.totalFine > 0 ? '+ Rs. ' + headData.totalFine.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}${headData.totalFineWaived > 0 ? `<div style="color:#059669; font-size:7px;">- Rs. ${headData.totalFineWaived.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} waived</div>` : ''}</td>
              <td class="text-right" style="font-weight:900; color:#4338ca;">Rs. ${(headData.total - headData.totalDiscount + headData.totalFine - headData.totalFineWaived).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              <td class="text-right" style="font-weight:900; color:#059669;">Rs. ${headData.totalPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              <td class="text-right" style="font-weight:900; color:#dc2626;">Rs. ${headData.totalDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              <td style="font-weight:900; color:${headStatusColor}; font-size:8px;">${headStatus === 'paid' ? '✓ PAID' : (headStatus === 'partial' ? '◐ PARTIAL' : '✗ DUE') }</td>
            </tr>`;
            return rows;
          }).join('') }
        </tbody>
        <tfoot>
          <tr>
            <td colspan="2" style="font-weight:900; color:#312e81;">GRAND TOTAL</td>
            <td class="text-right" style="color:#312e81; font-weight:900;">Rs. ${totalFee.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            <td class="text-right" style="color:#059669; font-weight:900;">${totalDiscount > 0 ? '- Rs. ' + totalDiscount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}</td>
            <td class="text-right" style="color:#dc2626; font-weight:900;">${totalFine > 0 ? '+ Rs. ' + totalFine.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}${totalFineWaived > 0 ? `<div style="color:#059669; font-size:7px;">- Rs. ${totalFineWaived.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} waived</div>` : ''}</td>
            <td class="text-right" style="color:#4338ca; font-weight:900;">Rs. ${(totalFee - totalDiscount + totalFine - totalFineWaived).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            <td class="text-right paid" style="font-weight:900;">Rs. ${totalPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            <td class="text-right due" style="font-weight:900;">Rs. ${totalDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
            <td style="font-weight:900; color:${statusColor};">${statusLabel}</td>
          </tr>
        </tfoot>
      </table>
      ` : '<div style="text-align:center; padding:20px; color:#94a3b8; font-size:11px; border:1px dashed #e2e8f0; border-radius:6px;">No fee records found for this student — fee structure ya bill add garera print garnus.</div>' }

      <div class="summary-grid">
        <div class="summary-box">
          <h4>Fee Summary</h4>
          <div class="sum-row"><span>Base Fee Total</span><span>Rs. ${totalFee.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
          ${totalDiscount > 0 ? `<div class="sum-row" style="color:#059669;"><span>Total Discount</span><span>- Rs. ${totalDiscount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>` : ''}
          ${totalFine > 0 ? `<div class="sum-row" style="color:#dc2626;"><span>Total Fine</span><span>+ Rs. ${totalFine.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>` : ''}
          ${totalFineWaived > 0 ? `<div class="sum-row" style="color:#059669;"><span>Fine Waiver</span><span>- Rs. ${totalFineWaived.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>` : ''}
          <div class="sum-row" style="font-weight:700; border-top:1px solid #e2e8f0; padding-top:4px; margin-top:4px;"><span>Net Payable</span><span>Rs. ${(totalFee - totalDiscount + totalFine - totalFineWaived).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
          <div class="sum-row green"><span>Total Paid</span><span>- Rs. ${totalPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
          <div class="sum-row red"><span>Outstanding Due</span><span>Rs. ${totalDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
          <div class="sum-row total"><span>Payment Status</span><span style="color:${statusColor};">${statusLabel}</span></div>
        </div>

        <div class="summary-box">
          <h4>Payment History (${paymentList.length} payment${paymentList.length !== 1 ? 's' : ''})</h4>
          ${paymentList.length > 0 ? `
          <table class="cute-table payment-table">
            <thead><tr><th>Receipt No</th><th>Date</th><th>Mode</th><th style="text-align:right;">Amount</th></tr></thead>
            <tbody>
              ${paymentList.filter((p: any) => p.status !== 'Reversed' && !p.is_reversed).slice(0, 10).map((p: any) => `<tr>
                <td style="font-weight:600; font-family:monospace;">${escapeHtml(p.payment_no || '-')}</td>
                <td>${escapeHtml(formatBsDisplayShort(p.date_bs || adToBs(p.date)) || p.date_bs || p.date || '-')}</td>
                <td>${escapeHtml(({cash:'Cash',bank:'Bank',esewa:'eSewa',khalti:'Khalti',fonepay:'FonePay',cheque:'Cheque' } as Record<string,string>)[p.payment_mode] || p.payment_mode)}</td>
                <td>Rs. ${Number(p.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              </tr>`).join('') }
            </tbody>
          </table>
          ${paymentList.filter((p: any) => p.status !== 'Reversed' && !p.is_reversed).length > 10 ? `<div style="text-align:center; font-size:8px; color:#94a3b8; margin-top:4px;">... and ${paymentList.filter((p: any) => p.status !== 'Reversed' && !p.is_reversed).length - 10} more payments</div>` : ''}
          ` : '<div style="text-align:center; padding:12px; color:#94a3b8; font-size:9px;">No payments recorded yet</div>' }
        </div>
      </div>

      <div class="footer">
        <div class="line"></div>
        This is a computer-generated document. Please retain for your records.
      </div>
    </body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => { win.print(); }, 500);
  };

  const handleDeletePayment = async (payId: number, payNo: string) => {
    if (!confirm(`Reverse payment ${payNo}? All allocated invoice amounts, carry-forward settlements, any advance and ALL refunds drawn from this payment will be undone/deleted.`)) return;
    try {
      const res: any = await payments.reverse(payId);
      const n = res?.data?.refunds_deleted || 0;
      toast.success(`Payment ${payNo} reversed${n ? ` (${n} refund${n > 1 ? 's' : ''} deleted)` : ''}`);
      setPaymentHistory(prev => prev.filter((p: any) => p.id !== payId));
      // If the on-screen receipt is this payment, mark it VOID immediately.
      setReceiptData((prev: any) => prev?.payment_no === payNo ? { ...prev, status: 'Reversed' } : prev);
      // Reversed money must drop out of Today's Collection immediately.
      try { const tr = await payments.todayCollection(); setTodayData(tr.data); } catch (err: any) {}
      if (selectedStudent) {
        // Reload authoritative dues and let the auto-fill recompute from them.
        // Restoring the old discount/fine/received fields here used to leave
        // stale cashier inputs beside fresh post-reversal dues.
        try { const hr = await payments.list({ student: selectedStudent.id, academic_year: currentYear?.id, page_size: 50 }); setPaymentHistory(hr.data.results || []); } catch (err: any) {}
        await selectStudent(selectedStudent, { goCollect: false });
      }
    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Failed to reverse'); }
  };

  const handleAutoGenerateAll = async () => {
    if (!currentYear) { toast.error('No active academic year'); return; }
    setGenerating(true);
    try {
      let generated = 0;
      let skipped = 0;
      for (const student of allStudents) {
        const feeInfo = studentFeeMap[String(student.id)];
        if (feeInfo && (feeInfo.total_fee > 0)) { skipped++; continue; }
        try {
          const structs = await feeStructures.list({ class_room: student.current_class, academic_year: currentYear.id });
          const structList = ((structs.data.results || []) as any[]).filter((fs: any) => fs.fee_head_condition !== 'late_fee');
          if (structList.length === 0) { skipped++; continue; }
          await invoices.generate({
            student_ids: [student.id], academic_year: currentYear.id,
            fee_head_ids: structList.map((fs: any) => fs.fee_head),
            issue_date: dateAd, due_date: dateAd,
          });
          generated++;
        } catch (err: any) { skipped++; }
      }
      toast.success(`Generated ${generated} invoices, skipped ${skipped} (already have invoices or no fee structure)`);
      const statsRes = await invoices.stats({ academic_year: currentYear?.id });
      const d = statsRes.data;
      setStudentFeeMap(d.students || {});
    } catch (err: any) {
      toast.error(err?.message || 'Generation failed');
    }
    setGenerating(false);
  };

  const getModeLabel = (m: string) => ({ cash: 'Cash', bank: 'Bank', cheque: 'Cheque', esewa: 'eSewa', khalti: 'Khalti', fonepay: 'FonePay', ime_pay: 'IME Pay', connect_ips: 'ConnectIPS', other: 'Other' }[m] || m);
  const getStatusBadge = (s: string) => ({ paid: 'Paid', partial: 'Partial', unpaid: 'Unpaid' }[s] || 'Unpaid');
  const getStatusColor = (s: string) => ({ paid: 'bg-emerald-100 text-emerald-700', partial: 'bg-amber-100 text-amber-700', unpaid: 'bg-red-100 text-red-700' }[s] || 'bg-red-100 text-red-700');

  // Pending = dues up to the running month only. Future/advance excluded.
  const pendingDues = currentMonthItems.filter(i => i.due > 0).reduce((s, i) => s + i.due, 0);
  const advanceDuesTotal = futureMonthItems.reduce((s, i) => s + (Number(i.due || 0) || 0), 0);
  const now = new Date();
  const greet = now.getHours() < 12 ? 'Good Morning' : now.getHours() < 17 ? 'Good Afternoon' : 'Good Evening';

  // Amount-in-words: single shared util (../utils/numberToWords), always
  // generated from the cash amount RECEIVED — never from Total/Net/Due.

  const renderReceiptCopy = (copyLabel: string, forPrint = false) => {
    if (!receiptData) return null;
    const currentBSMonthIdx = bsMonthIdx;
    const currentMonthName = BS_MONTHS_ENGLISH[currentBSMonthIdx] || 'Baisakh';
    const sortedItems = [...receiptData.items].sort((a: any, b: any) => (getMonthIndex(a.month) || 99) - (getMonthIndex(b.month) || 99));
    const totalItemAmount = sortedItems.reduce((s: number, i: any) => s + (Number(i.total || i.amount) || 0), 0);
    const totalItemDiscount = sortedItems.reduce((s: number, i: any) => s + (Number(i.discount) || 0), 0);
    const totalItemFine = sortedItems.reduce((s: number, i: any) => s + (Number(i.fine) || 0), 0);
    const totalItemNet = totalItemAmount - totalItemDiscount + totalItemFine;
    const totalItemPaid = sortedItems.reduce((s: number, i: any) => s + (Number(i.paid || i.amount) || 0), 0);
    const totalItemDue = Math.max(0, totalItemNet - totalItemPaid);

    const prevDueItems = sortedItems.filter((i: any) => i.month && getMonthIndex(i.month) > 0 && getMonthIndex(i.month) <= currentBSMonthIdx && (i.remaining || 0) > 0);
    const curDueItems = sortedItems.filter((i: any) => i.month && getMonthIndex(i.month) === currentBSMonthIdx + 1 && (i.remaining || 0) > 0);
    const prevDueTotal = prevDueItems.reduce((s: number, i: any) => s + (i.remaining || 0), 0);
    const curDueTotal = curDueItems.reduce((s: number, i: any) => s + (i.remaining || 0), 0);
    const unpaidMonths = [...new Set(prevDueItems.map((i: any) => i.month))].sort((a: string, b: string) => (getMonthIndex(a) || 0) - (getMonthIndex(b) || 0));

    // --- Sectioned receipt data: previous dues vs current/selected month ----
    const curIdx1 = getMonthIndex(currentMonthName);
    const mIdxOf = (m: any) => getMonthIndex(String(m || ''));
    const lineNet = (i: any) => {
      // Use the backend's per-line net snapshot when present. It already
      // includes the charge's fine minus any waiver, so the item table sums to
      // summary.total_payable. Re-deriving gross - discount here used to make
      // the table disagree with its own Total Payable row whenever a fine was
      // charged (or waived) on the line.
      if (i.net !== undefined && i.net !== null) return Math.max(Number(i.net) || 0, 0);
      const gross = Number(i.total || i.amount) || 0;
      const discount = Number(i.discount || 0) || 0;
      const netFine = Math.max(Number(i.fine || 0) - Number(i.fine_waived || 0), 0);
      return Math.max(gross - discount + netFine, 0);
    };
    const rowPaidNow = (i: any) => Number(i.paid_now ?? i.paid ?? i.amount ?? 0);
    // "Paid This Time" is the FULL amount applied by this transaction, including
    // any fine cash. Stripping the fine out used to understate the collection
    // and left prior fines looking like unpaid base fees.
    const linePaidDisp = (i: any) => Math.max(rowPaidNow(i), 0);
    const rowDueLeft = (i: any) => {
      if (i.remaining !== undefined && i.remaining !== null) return Math.max(Number(i.remaining) || 0, 0);
      return Math.max(lineNet(i) - rowPaidNow(i), 0);
    };
    // "Billed" totals = what was actually owed ENTERING this payment:
    // previous dues show their full outstanding (due_before), current
    // charges show net minus already-paid-before. So when paying dues,
    // Total Payable == due being settled (e.g. 11, not the full 16).
    const rowBilledDue = (i: any) => rowDueLeft(i) + rowPaidNow(i);
    const prevSectionRows = sortedItems.filter((i: any) => { const mi = mIdxOf(i.month); return mi > 0 ? mi < curIdx1 : true; });
    const curSectionRows = sortedItems.filter((i: any) => { const mi = mIdxOf(i.month); return mi >= curIdx1; });
    const hasAdvanceRows = curSectionRows.some((i: any) => mIdxOf(i.month) > curIdx1);
    const prevBilledTotal = prevSectionRows.reduce((s: number, i: any) => s + lineNet(i), 0);
    const curBilledTotal = curSectionRows.reduce((s: number, i: any) => s + rowBilledDue(i), 0);

    // --- Group rows: same fee head + consecutive BS months merge into ONE
    // line (e.g. "Tuition Fee — Baisakh – Bhadra (5 mos)"). Every money field
    // is summed so billed / paid / due math stays exact, bill gets shorter.
    const groupReceiptRows = (rows: any[]) => {
      const byHead = new Map<string, any[]>();
      for (const r of rows) {
        const key = String(r.fee_head ?? r.fee_head_name ?? 'Fee');
        if (!byHead.has(key)) byHead.set(key, []);
        byHead.get(key)!.push(r);
      }
      const out: any[] = [];
      for (const [, items] of byHead) {
        const sorted = [...items].sort((a, b) => (mIdxOf(a.month) || 99) - (mIdxOf(b.month) || 99));
        let run: any[] = [];
        const flush = () => {
          if (run.length === 0) return;
          if (run.length === 1) { out.push(run[0]); run = []; return; }
          const first = run[0]; const last = run[run.length - 1];
          const gross = (x: any) => Number(x.total ?? x.amount ?? 0);
          // Merged rows keep the % basis only when every discounted row
          // shares one percentage rate; otherwise amount-only (fixed).
          const discRows = run.filter((x: any) => Number(x.discount || 0) > 0);
          const pctRates = [...new Set(discRows
            .filter((x: any) => String(x.discount_type || '').toLowerCase() === 'percentage')
            .map((x: any) => String(Number(x.discount_value || 0))))];
          const mergedIsPct = discRows.length > 0 && pctRates.length === 1
            && discRows.every((x: any) => String(x.discount_type || '').toLowerCase() === 'percentage');
          out.push({
            ...first,
            month: `${first.month} – ${last.month} (${run.length} mos)`,
            total: run.reduce((s, x) => s + gross(x), 0),
            amount: run.reduce((s, x) => s + gross(x), 0),
            discount: run.reduce((s, x) => s + Number(x.discount || 0), 0),
            counter_discount: run.reduce((s, x) => s + Number(x.counter_discount || 0), 0),
            discount_type: mergedIsPct ? 'percentage' : (run.reduce((s, x) => s + Number(x.discount || 0), 0) > 0 ? 'fixed' : 'none'),
            discount_value: mergedIsPct ? Number(pctRates[0]) : 0,
            fine: run.reduce((s, x) => s + Number(x.fine || 0), 0),
            fine_added: run.reduce((s, x) => s + Number(x.fine_added || 0), 0),
            paid: run.reduce((s, x) => s + Number(x.paid ?? x.amount ?? 0), 0),
            paid_now: run.reduce((s, x) => s + rowPaidNow(x), 0),
            remaining: run.reduce((s, x) => s + rowDueLeft(x), 0),
            net: run.reduce((s, x) => s + lineNet(x), 0),
          });
          run = [];
        };
        for (const it of sorted) {
          const mi = mIdxOf(it.month);
          if (run.length === 0) { run.push(it); continue; }
          const prevMi = mIdxOf(run[run.length - 1].month);
          const bothBlank = !it.month && !run[run.length - 1].month;
          if (bothBlank || (mi > 0 && prevMi > 0 && mi === prevMi + 1)) run.push(it);
          else { flush(); run.push(it); }
        }
        flush();
      }
      // chronological feel: earliest month first
      return out.sort((a, b) => {
        const ma = mIdxOf(String(a.month || '').split(' – ')[0]);
        const mb = mIdxOf(String(b.month || '').split(' – ')[0]);
        return (ma || 99) - (mb || 99);
      });
    };
    const prevGrouped = groupReceiptRows(prevSectionRows);
    const curGrouped = groupReceiptRows(curSectionRows);
    // Merge all fees into ONE combined table (no separate prev/cur sections)
    const allGrouped = groupReceiptRows([...prevSectionRows, ...curSectionRows]);
    // Fine lai fee table bhitra rakhdaina — chhuttai
    // "3. FINE" section ma. Spec: fine row ma Month hudaina, Due hudaina.
    // Due sirf tuition/base row ma matrai (full due sahit). Fine row sirf
    // informative: Fine Amount + Paid Now matra, totals ma double-count hudaina.
    const splitFineRows = (rows: any[]) => {
      const base: any[] = [];
      const fines: any[] = [];
      for (const item of rows) {
        if ((item as any)._split) { base.push(item); continue; }
        const FA = Number(item.fine_added || 0);
        if (!(FA > 0)) { base.push(item); continue; }
        const Fp = Number(item.fine || 0);
        base.push({ ...item, _split: true });
        fines.push({
          _split: true,
          _isFine: true,
          fee_head: `${item.fee_head}`,
          fineBilled: FA,
          finePaid: Fp,
        });
      }
      return { base, fines };
    };
    const allSplit = splitFineRows(allGrouped);
    const allSectionRowsGrouped = allSplit.base;
    const fineSectionRows = allSplit.fines;
    // Entering outstanding (yo payment ko discount/fine AGHI ko baki):
    // per-line (Paid + Due) - freshFine + freshDiscount. CF rows ko lagi
    // amount (due_before) nai entering ho. Summary model:
    // Entering - Discount + Fine = Total Payable (exact).
    const enteringOf = (rows: any[]) => rows.reduce((s: number, i: any) => s + (
      (i as any).is_cf
        ? (Number(i.amount) || 0)
        : (rowPaidNow(i) + rowDueLeft(i)) - (Number(i.fine_added) || 0) + (Number(i.discount) || 0)
    ), 0);
    const enterAll = enteringOf(allGrouped);
    // Per-section NET (gross - discount + fine) — paid amounts compare garne
    // basis. Gross sanga paid compare garda (e.g. paid 537 vs gross 384)
    // receipt corrupt dekhinchha, kinaki paid ma fine/disc sahit hunchha.
    // Net basis ma paid <= net ALWAYS (e.g. 537 of net 548, due 11 left).
    const sectionNet = (rows: any[]) => {
      const d = rows.reduce((s: number, i: any) => s + Number(i.discount || 0), 0);
      const f = rows.reduce((s: number, i: any) => s + (Number(i.fine_added || 0) > 0 ? Number(i.fine_added) : Number(i.fine || 0)), 0);
      return { disc: d, fine: f };
    };
    const allNF = sectionNet(allGrouped);
    const allNet = enterAll - allNF.disc + allNF.fine;
    const allPaidSum = allSectionRowsGrouped.reduce((s: number, i: any) => s + rowPaidNow(i), 0);
    const showHistory = !forPrint && receiptData.payment_history && receiptData.payment_history.length > 0;
    const historyForPrint = forPrint && receiptData.payment_history && receiptData.payment_history.length > 0 ? receiptData.payment_history.slice(-3) : null;
    // Reversed payment ko receipt stale state ma pani VOID dekhaunu parchha:
    // receiptData.status, else paymentHistory bata match gara.
    const matchedHist = (paymentHistory || []).find((p: any) => p.payment_no === receiptData.payment_no);
    const receiptStatus: string = String((receiptData as any).status || (matchedHist ? (((matchedHist as any).status) || ((matchedHist as any).is_reversed ? 'Reversed' : 'Active')) : 'Active'));
    const isReversedRcp = /revers/i.test(receiptStatus);

    return (
      <div className="rcp">
        <div className="rcp-watermark">{copyLabel}</div>

        <div className="rcp-header">
          <div className="rcp-header-inner">
            <div className="rcp-school-icon">
              {school?.logo ? (
                <img src={typeof school.logo === 'string' ? school.logo : ''} alt="Logo" style={{width:'100%',height:'100%',objectFit:'cover' }} />
              ) : (
                <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4.26 10.147a60.436 60.436 0 00-.491 6.347A48.627 48.627 0 0112 20.904a48.627 48.627 0 018.232-4.41 60.46 60.46 0 00-.491-6.347m-15.482 0a50.57 50.57 0 00-2.658-.813A59.905 59.905 0 0112 3.493a59.902 59.902 0 0110.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.697 50.697 0 0112 13.489a50.702 50.702 0 017.74-3.342M6.75 15a.75.75 0 100-1.5.75.75 0 000 1.5zm0 0v-3.675A55.378 55.378 0 0112 8.443m-7.007 11.55A5.981 5.981 0 006.75 15.75v-1.5" /></svg>
              )}
            </div>
            <div className="rcp-header-text">
              <div className="rcp-school-name">{receiptData.school_name}</div>
              <div className="rcp-school-sub">{receiptData.school_address}</div>
              <div className="rcp-school-contact">
                {receiptData.school_phone ? `📞 ${receiptData.school_phone}` : ''}
                {receiptData.school_phone && school?.email ? ' | ' : ''}
                {school?.email ? `✉️ ${school.email}` : ''}
                {school?.email && school?.website ? ' | ' : ''}
                {school?.website ? `🌐 ${school.website}` : ''}
              </div>
            </div>
            {isReversedRcp
              ? <div className="rcp-paid-stamp" style={{ background: '#dc2626' }}>REVERSED — VOID</div>
              : <div className="rcp-paid-stamp">PAID</div>}
          </div>
        </div>
        {isReversedRcp && (
          <div style={{ background: '#fef2f2', borderBottom: '1px solid #fecaca', padding: '6px 14px', fontSize: 10, fontWeight: 800, color: '#b91c1c', textAlign: 'center' }}>
            ⚠️ Yo payment reverse bhaisakyo — yo receipt VOID ho. Current dues fee collection screen ma herne.
          </div>
        )}

        <div className="rcp-title-bar">
          <span className="rcp-title-text">Student Fee Receipt</span>
        </div>

        <div className="rcp-meta">
          <div className="rcp-meta-item">
            <span className="rcp-meta-label">Receipt No</span>
            <span className="rcp-meta-value rcp-mono">{receiptData.receipt_no || receiptData.payment_no}</span>
          </div>
          <div className="rcp-meta-item">
            <span className="rcp-meta-label">Date (BS)</span>
            <span className="rcp-meta-value rcp-mono">{formatBsDisplayShort(receiptData.date_bs) || receiptData.date_bs}</span>
          </div>
          <div className="rcp-meta-item">
            <span className="rcp-meta-label">Payment Time</span>
            <span className="rcp-meta-value rcp-mono">{receiptData.payment_time || new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
        </div>

        <div className="rcp-student-info">
          <div className="rcp-student-row-4">
            <div className="rcp-field"><span className="rcp-fld-label">Name</span><span className="rcp-fld-value">{receiptData.student_name}</span></div>
            <div className="rcp-field"><span className="rcp-fld-label">Class</span><span className="rcp-fld-value">{receiptData.class_name}{receiptData.section_name ? ` - ${receiptData.section_name}` : ''}</span></div>
            <div className="rcp-field"><span className="rcp-fld-label">Adm No</span><span className="rcp-fld-value rcp-mono">{receiptData.admission_no}</span></div>
            <div className="rcp-field"><span className="rcp-fld-label">Roll</span><span className="rcp-fld-value rcp-mono">{receiptData.roll_no || '-' }</span></div>
          </div>
          <div className="rcp-student-row-4" style={{ marginTop: 6 }}>
            <div className="rcp-field"><span className="rcp-fld-label">Guardian</span><span className="rcp-fld-value">{receiptData.father_name || '-' }</span></div>
            <div className="rcp-field"><span className="rcp-fld-label">Mobile</span><span className="rcp-fld-value rcp-mono">{receiptData.phone || '-' }</span></div>
            <div className="rcp-field"><span className="rcp-fld-label">Academic Year</span><span className="rcp-fld-value">{receiptData.academic_year_name || '-' }</span></div>
            <div className="rcp-field"><span className="rcp-fld-label">Payment Mode</span><span className="rcp-fld-value">{getModeLabel(receiptData.payment_mode)}</span></div>
          </div>
        </div>

        <div className="rcp-table-wrap">
          {allSectionRowsGrouped.length > 0 && (
            <>
              <div className="rcp-section-title" style={{ background:'#fef2f2', color:'#b91c1c', borderLeft:'4px solid #dc2626', padding:'4px 8px', fontWeight:800, fontSize: forPrint ? '8px' : '10px', letterSpacing:'0.5px', marginTop: 6 }}>FEE DETAILS</div>
              <table className="cute-table rcp-table"><caption className="cute-caption">📋 Fee Collection</caption>
                <thead>
                  <tr>
                    <th className="rcp-th-center">#</th>
                    <th>Fee Head</th>
                    <th>Month</th>
                    <th className="rcp-th-right">Gross</th>
                    <th className="rcp-th-right">Net</th>
                    <th className="rcp-th-right">Paid This Time</th>
                    <th className="rcp-th-right">Due Left</th>
                  </tr>
                </thead>
                <tbody>
                  {allSectionRowsGrouped.map((item: any, i: number) => {
                    const gross = Number(item.total ?? item.amount ?? 0);
                    const net = lineNet(item);
                    const pn = linePaidDisp(item);
                    const dl = rowDueLeft(item);
                    return (
                      <tr key={`a-${i}`} className={i % 2 === 0 ? 'rcp-tr-even' : 'rcp-tr-odd' }>
                        <td className="rcp-td-center">{i + 1}</td>
                        <td className="rcp-td-fee">{item.fee_head}</td>
                        <td className="rcp-td-month">{item.month || '-'}</td>
                        <td className="rcp-td-right rcp-mono">{gross.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className="rcp-td-right rcp-mono">{net.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className="rcp-td-right rcp-mono rcp-text-green">{pn.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className={`rcp-td-right rcp-mono ${dl > 0 ? 'rcp-text-red' : 'rcp-text-green'}`}>{dl > 0 ? dl.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="rcp-tfoot-row">
                    <td colSpan={3} className="rcp-tfoot-label">Total</td>
                    <td className="rcp-td-right rcp-mono rcp-tfoot-val">{allSectionRowsGrouped.reduce((s: number, i: any) => s + Number(i.total ?? i.amount ?? 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="rcp-td-right rcp-mono rcp-tfoot-val">{allSectionRowsGrouped.reduce((s: number, i: any) => s + lineNet(i), 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="rcp-td-right rcp-mono rcp-tfoot-val rcp-text-green">{allSectionRowsGrouped.reduce((s: number, i: any) => s + linePaidDisp(i), 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="rcp-td-right rcp-mono rcp-tfoot-val rcp-text-red">{allSectionRowsGrouped.reduce((s: number, i: any) => s + rowDueLeft(i), 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  </tr>
                </tfoot>
              </table>
            </>
          )}
        </div>

        <div className="rcp-summary">
          <div className="rcp-summary-left">
            <div className="rcp-amount-words">
              <span className="rcp-aw-label">Amount in Words</span>
              <span className="rcp-aw-value">{amountInWords(receiptData.received)}</span>
            </div>
            {receiptData.remarks && (
              <div className="rcp-remarks">
                <span className="rcp-remarks-label">Remarks:</span> {receiptData.remarks}
        </div>
      )}

          </div>
          <div className="rcp-summary-right">
            {(() => {
              const totalFee = allSectionRowsGrouped.reduce((s: number, i: any) => s + Number(i.total ?? i.amount ?? 0), 0);
              // Discount and fine are summed from the lines rather than read off the
              // payment header. `payment.discount` is what THIS transaction keyed in,
              // while the lines carry the concession each charge was raised with - on
              // a part payment those differ, and mixing them produced a Total Payable
              // that had nothing to do with the table printed beside it.
              // Full line-level fine (including a fine charged by an earlier
              // payment), with waived fine shown separately. `fine_added` is
              // only the NEW fine from this transaction and hid prior fines.
              const billFine = allSectionRowsGrouped.reduce((s: number, i: any) => s + Number(i.fine || 0), 0);
              const fineWaived = allSectionRowsGrouped.reduce((s: number, i: any) => s + Number(i.fine_waived || 0), 0);
              // The backend's validated total is authoritative. Net column now
              // carries the same fine-minus-waiver, so the item table sums to it
              // and the explanatory Fine row is not added a second time.
              const lineNetTotal = allSectionRowsGrouped.reduce((s: number, i: any) => s + lineNet(i), 0);
              const totalPayable = receiptData.total_payable != null
                ? Number(receiptData.total_payable)
                : lineNetTotal;
              const received = Number(receiptData.received || 0);
              /**
               * The reductions, one row each, grouped by WHY.
               *
               * Grouped on the client's own lines rather than by benefit type from
               * the response, because the receipt must stay internally consistent
               * even when a line has no benefit stamped on it (an old charge, or a
               * discount keyed in by hand at the counter) - those fall into
               * "Discount" rather than disappearing.
               */
              // Discount ra Scholarship xuttai cheez hun — Discount sadhai aba
              // aaphnai row ma dekhaucha (Scholarship jastai). "Named" benefits
              // (scholarship, sibling, merit, ...) ko aaphno label chha; baki
              // sabai (plain / counter ma hand-le naleko) "Discount" bhitra.
              const namedBenefit = (row: any) => {
                const custom = (row.benefit_label || '').trim();
                const t = String(row.benefit_type || '');
                return Boolean(custom) || (Boolean(BENEFIT_LABEL[t] && t !== 'plain'));
              };
              // A line's discount can be a named benefit AND a counter discount at
              // once; the backend snapshots the counter share separately, so each
              // goes to its own row instead of all collapsing into the benefit.
              const counterShare = (row: any) => Number(row.counter_discount ?? row.discount_applied_this_payment ?? 0) || 0;
              const plainDiscount = allSectionRowsGrouped.reduce((s: number, row: any) => {
                const { base, counter } = concessionParts(row.discount, counterShare(row));
                return s + (namedBenefit(row) ? 0 : base) + counter;
              }, 0);
              const reductionRows = (() => {
                const byType = new Map<string, { label: string; total: number; labels: string[] }>();
                for (const row of allSectionRowsGrouped) {
                  const { base } = concessionParts(row.discount, counterShare(row));
                  if (base <= 0) continue;
                  if (!namedBenefit(row)) continue;
                  const type = row.benefit_type || 'plain';
                  const custom = (row.benefit_label || '').trim();
                  const key = custom ? `${type}:${custom}` : type;
                  const entry = byType.get(key) || {
                    label: custom || BENEFIT_LABEL[type] || 'Discount',
                    total: 0, labels: [] as string[],
                  };
                  entry.total += base;
                  if (custom && !entry.labels.includes(custom)) entry.labels.push(custom);
                  byType.set(key, entry);
                }
                return [...byType.values()]
                  .map(e => ({ ...e, total: e.total }))
                  .sort((a, b) => b.total - a.total);
              })();
              // Discount ekai line ma — pura concession (plain + named). Named
              // benefits tala "of which" note ko roop ma matra (feri ghatdaina).
              const totalDiscount = plainDiscount + reductionRows.reduce((s, r) => s + r.total, 0);
              const showAlloc = Number(receiptData.past_paid || 0) > 0 || Number(receiptData.current_month_paid || 0) > 0 || Number(receiptData.advance_paid || 0) > 0;
              return <>
                <div className="rcp-sum-row"><span>Total Fee</span><span className="rcp-mono">NPR {totalFee.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
                {/* Discount ra Scholarship dui alag line: Discount = counter/plain
                    concession, Scholarship = fee setup ko benefit. Jod = kula. */}
                <div className="rcp-sum-row"><span>Discount</span><span className="rcp-mono rcp-text-green">- NPR {plainDiscount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
                {reductionRows.map(r => (
                  <div key={r.label} className="rcp-sum-row">
                    <span>{r.label}</span>
                    <span className="rcp-mono rcp-text-green">- NPR {r.total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  </div>
                ))}
                <div className="rcp-sum-row"><span>Fine</span><span className="rcp-mono rcp-text-red">+ NPR {billFine.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
                {fineWaived > 0 && (
                  <div className="rcp-sum-row"><span>Fine Waiver</span><span className="rcp-mono rcp-text-green">- NPR {fineWaived.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
                )}
                <div className="rcp-sum-row rcp-sum-payable" style={{borderTop:'2px solid #1e40af',paddingTop:'6px',marginTop:'4px',fontWeight:800}}><span>Total Payable</span><span className="rcp-mono">NPR {totalPayable.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
                <div className="rcp-sum-row rcp-sum-total"><span>Payment Received</span><span className="rcp-mono">NPR {received.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
                {showAlloc && (
                  <>
                    <div style={{fontSize:'8px',fontWeight:800,color:'#475569',textTransform:'uppercase',letterSpacing:'0.5px',margin:'5px 0 1px'}}>Payment Allocation</div>
                    {Number(receiptData.advance_paid || 0) > 0 && <div className="rcp-sum-row"><span>↳ Advance Months Paid</span><span className="rcp-mono">NPR {Number(receiptData.advance_paid).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>}
                    {Number(receiptData.carry_forward_settled || 0) > 0 && <div className="rcp-sum-row"><span>↳ Old Session Dues Settled</span><span className="rcp-mono">NPR {Number(receiptData.carry_forward_settled).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>}
                    {Number(receiptData.advance_consumed || 0) > 0 && <div className="rcp-sum-row"><span>↳ Advance Adjusted (prior balance)</span><span className="rcp-mono">NPR {Number(receiptData.advance_consumed).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>}
                    {Number(receiptData.advance || 0) > 0 && <div className="rcp-sum-row"><span>↳ Advance Kept (future dues)</span><span className="rcp-mono">NPR {Number(receiptData.advance).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>}
                  </>
                )}
                {Number(receiptData.bill_remaining_due || 0) > 0 && (
                  <div className="rcp-sum-row rcp-sum-red">
                    <span>This Bill Remaining Due{receiptData.current_bs_month ? ` (${receiptData.current_bs_month})` : ''}</span>
                    <span className="rcp-mono">NPR {Number(receiptData.bill_remaining_due).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  </div>
                )}
                {Number(receiptData.other_unpaid_dues || 0) > 0 && (
                  <div className="rcp-sum-row rcp-sum-red"><span>Other Unpaid Charges (not in this bill)</span><span className="rcp-mono">NPR {Number(receiptData.other_unpaid_dues).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
                )}
              </>;
            })()}
          </div>
        </div>

        {/* Payment History - screen: full, print: last 3 only */}
        {(showHistory || historyForPrint) && (
          <div className="rcp-history">
            <div className="rcp-history-title">PAYMENT HISTORY</div>
            <table className="cute-table rcp-table rcp-history-table"><caption className="cute-caption">📋 Fee Collection</caption>
              <thead>
                <tr>
                  <th className="rcp-th-center">#</th>
                  <th>Receipt No</th>
                  <th>Date</th>
                  <th>Fee Head</th>
                  <th>Mode</th>
                  <th className="rcp-th-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {(showHistory ? receiptData.payment_history : historyForPrint)!.map((ph: any, i: number) => {
                  const feeHeadNames = (ph.items || []).map((it: any) => it.fee_head_name).filter(Boolean);
                  const uniqueHeads = [...new Set(feeHeadNames)];
                  return (
                  <tr key={i} className={i % 2 === 0 ? 'rcp-tr-even' : 'rcp-tr-odd' }>
                    <td className="rcp-td-center">{i + 1}</td>
                    <td className="rcp-mono">{ph.payment_no}</td>
                    <td>{formatBsDisplayShort(ph.date_bs || adToBs(ph.date)) || ph.date_bs || ph.date}</td>
                    <td style={{ fontSize: 9, color: '#6366f1', fontWeight: 500 }}>{uniqueHeads.length > 0 ? uniqueHeads.join(', ') : '-' }</td>
                    <td>{getModeLabel(ph.payment_mode).replace(/^.+\s/, '')}</td>
                    <td className="rcp-td-right rcp-mono rcp-text-green">NPR {Number(ph.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="rcp-sigs">
          <div className="rcp-sig">
            <div className="rcp-sig-line"></div>
            <div className="rcp-sig-label">Received By</div>
            <div className="rcp-sig-name">{receiptData.accountant_name || ''}</div>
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
          <div className="rcp-footer-text">{receiptData.receipt_footer || 'Thank you for your payment!' }</div>
          <div className="rcp-footer-small">This is a computer-generated receipt. Please retain for your records.</div>
        </div>
        </div>
    );
  };

const handlePrintCurrentReceipt = () => {
  if (!printCompactReceipt(receiptData, school)) {
    toast.error('Popup block bhayeko huna sakchha — popup allow garera feri print gara.');
  }
};

const printPaymentReceipt = async (payment: any) => {
    if (!payment) return;
    // Opened synchronously inside the click handler. A popup first opened after
    // the receipt API await is treated as unsolicited and blocked by Chrome.
    const printWindow = window.open('', '_blank', 'width=950,height=850');
    if (!printWindow) {
      toast.error('Browser le popup block garyo — address bar bata popup allow garun.');
      return;
    }
    const student = selectedStudent;
    const sch = school;
    let rz: any = null;
    try {
      const rr = await payments.receipt(payment.id);
      rz = rr.data;
    } catch { rz = null; }
    const allItems: any[] = [];
    if (rz) {
      for (const r of (rz.previous_dues || [])) {
allItems.push({
          fee_head: r.fee_head || 'Fee',
          month: r.month || '',
          gross: Number(r.due_before || 0),
          net: Number(r.due_before || 0),
          paid_now: Number(r.paid_now || 0),
          remaining: Number(r.due_after || 0),
          discount: 0,
          benefit_type: 'plain',
          benefit_label: '',
          fine: 0,
          fine_waived: 0,
        });
      }
      for (const r of (rz.current_items || [])) {
        const g = Number(r.gross || 0);
        const d = Number(r.discount || 0);
        const f = Number(r.fine || 0);
        allItems.push({
          fee_head: r.fee_head || 'Fee',
          month: r.month || '',
          gross: g,
          // Prefer the snapshot: it carries the line's fine (and waiver) exactly
          // as it stood at payment time, even if the invoice has since changed.
          net: Number(r.net ?? (g - d + f - Number(r.fine_waived || 0))),
          paid_now: Number(r.paid_now || 0),
          remaining: Number(r.due_after || 0),
          discount: d,
          benefit_type: r.benefit_type || 'plain',
          benefit_label: r.benefit_label || '',
          counter_discount: Number(r.discount_applied_this_payment || 0),
          fine: f,
          fine_added: Number(r.fine_added || 0),
          fine_covered_this_payment: Number(r.fine_covered_this_payment || 0),
          fine_waived: Number(r.fine_waived || 0),
        });
      }
    } else {
      for (const r of (payment.items || [])) {
        const g = Number(r.invoice_amount ?? r.amount ?? 0);
        allItems.push({
          fee_head: r.fee_head_name || 'Fee',
          month: r.month || '',
          gross: g,
          net: Number(r.net_payable ?? (g - Number(r.discount || 0) + Number(r.fine || 0) - Number(r.fine_waived || 0))),
          // Same basis as the backend receipt: cash + consumed advance + fine.
          paid_now: Number(r.amount || 0) + Number(r.advance_amount || 0) + Number(r.fine || 0),
          remaining: Number(r.due_after ?? 0),
          discount: Number(r.discount || 0),
          // The payment list endpoint does not carry the benefit identity, so a
          // reprint from here shows these as a plain "Discount". That is a
          // faithful reading of what this endpoint knows, not a guess.
          benefit_type: 'plain',
          benefit_label: '',
          fine: Number(r.fine || 0),
          fine_waived: Number(r.fine_waived || 0),
        });
      }
    }
    const sum = rz?.summary || {};
    const printed = printCompactReceipt({
      school_name: sch?.name || 'School',
      school_address: sch?.address || '',
      school_phone: sch?.phone || '',
      receipt_no: rz?.receipt_no || payment.receipt_no || payment.payment_no,
      payment_no: payment.payment_no,
      // Reprints must show the payment's own status. Using the logged-in
      // user's current name here used to misattribute the cashier too.
      status: rz?.status || payment.status || (payment.is_reversed ? 'Reversed' : 'Active'),
      date_bs: formatBsDisplayShort(payment.date_bs || adToBs(payment.date)) || payment.date_bs || payment.date || '',
      payment_time: payment.created_at ? new Date(payment.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '',
      payment_mode: getModeLabel(payment.payment_mode),
      student_name: student?.full_name || payment.student_name || '',
      class_name: student?.class_room_name || payment.class_name || '',
      section_name: student?.section_name || payment.section_name || '',
      admission_no: student?.admission_no || payment.student_admission || '',
      roll_no: student?.roll_no || payment.roll_no || '',
      items: allItems,
      total_fee: allItems.reduce((s, i) => s + Number(i.gross || 0), 0),
      // Summed from the lines, not from the payment header. `summary.discount` is
      // what this one transaction keyed in, while the lines carry the concession
      // each charge was raised with - on a part payment the two differ, and the
      // printed receipt would then show a Total Payable its own line table
      // contradicts.
      discount: allItems.reduce((s, i) => s + Number(i.discount || 0), 0),
      fine: allItems.reduce((s, i) => s + Number(i.fine || 0), 0),
      fine_waived: Number(sum.fine_waived ?? allItems.reduce((s, i) => s + Number(i.fine_waived || 0), 0)),
      total_payable: Number(sum.total_payable ?? allItems.reduce((s, i) => s + Number(i.net || 0), 0)),
      received: Number(sum.cash_received ?? payment.amount ?? 0),
      amount: Number(sum.cash_received ?? payment.amount ?? 0),
      amount_in_words: rz?.amount_in_words,
      bill_remaining_due: Number(sum.remaining_due || 0),
      received_by_name: rz?.received_by || payment.received_by_name || '',
      remarks: rz?.remarks || payment.remarks || '',
    }, sch ? {
      name: sch.name,
      address: sch.address,
      phone: sch.phone,
      email: sch.email,
      logo: (sch as any).logo,
      accountant_signature: (sch as any).accountant_signature,
      accountant_name: (sch as any).accountant_name,
      receipt_footer: sch.receipt_footer,
    } : null, printWindow);
    if (!printed) toast.error('Receipt render bhayena — popup close bhayeko huna sakchha.');
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ===== SCREEN-ONLY CONTENT ===== */}
      <div className="no-print space-y-3.5">

        <PageHeader
          dense
          theme={T}
          emoji="💰"
          title={step === 'collect' ? 'Fee Collection Collect' : 'Fee Collection'}
          subtitle={`${greet}${user?.full_name ? ', ' + user.full_name : ''} · ${school?.name || 'School Name'}${school?.address ? ' · ' + school.address : ''}${school?.phone ? ' · ' + school.phone : ''}`}
          badge={{ emoji: '🧾', value: loading ? '—' : String(todayData?.payment_count || 0), label: 'Payments Today' }}
          decor={['✨', '💫', '🌸']}
        />

        {feesLoadError && (
          <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[11px] font-bold text-rose-700 shadow-sm">
            <span>⚠️ {feesLoadError}</span>
            <button
              onClick={() => (selectedStudent ? selectStudent(selectedStudent, { goCollect: false }) : resetAll())}
              className="rounded-xl bg-white px-2.5 py-1.5 text-[10px] font-extrabold text-rose-700 border border-rose-200 hover:bg-rose-100"
            >
              🔄 Refresh dues
            </button>
          </div>
        )}

<div className="flex flex-wrap items-center justify-between gap-2.5">
          {step !== 'search' ? (
            <div className="inline-flex items-center gap-1.5 select-none bg-white/70 backdrop-blur-md border border-white/80 rounded-full pl-2 pr-3 py-1.5 shadow-sm">
              {(['search', 'collect', 'receipt'] as Step[]).map((s, i) => {
                const isCurrent = step === s;
                const isDone = (['search','collect','receipt'] as Step[]).indexOf(step) > i;
                const label = s === 'search' ? '🔍 Search' : s === 'collect' ? '💳 Collect' : '🧾 Receipt';
                const stepEmoji = s === 'search' ? '🔍' : s === 'collect' ? '💳' : '🧾';
                return (
                  <React.Fragment key={s}>
                    {i > 0 && <span className={`w-6 h-0.5 rounded-full ${isDone ? 'bg-emerald-300' : 'bg-slate-100'}`} />}
                    <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold transition-all duration-200 ${isCurrent
                      ? 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-md shadow-sky-200/50 scale-105'
                      : isDone ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                      : 'bg-white text-slate-400 border border-slate-200'}`}>
                      <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-extrabold shrink-0 ${isCurrent ? 'bg-white/25 text-white' : isDone ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-400'}`}>
                        {isDone ? '✓' : stepEmoji}
                      </span>
                      {label}
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Badge tone="slate">🔍 Find Student</Badge>
              <span className="text-[11px] text-slate-400">Search, review dues & collect payment.</span>
            </div>
          )}
          <div className="flex items-center gap-2">
            <button onClick={resetAll} className="px-3 py-1.5 bg-white/80 hover:bg-white border border-sky-100 text-sky-600 rounded-xl text-[11px] font-bold transition min-h-[32px] whitespace-nowrap shadow-sm">
              🔄 Refresh
            </button>
          </div>
        </div>

        {step === 'search' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <StatCard dense theme={T} emoji="💰" label="Collected Today" value={`NPR ${((todayData?.total_collected || 0) - (todayData?.total_refunded || 0)).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} tint="bg-emerald-400" />
          <StatCard dense theme={T} emoji="⏳" label={`${remainingMonthName || curMonthName} Remaining`}
            value={feeReady
              ? `NPR ${curMonthRemaining.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
              : '—'}
            tint="bg-amber-400" />
          <StatCard dense theme={T} emoji="🎒" label="Total Students" value={feeStats.total}
            hint={feeReady ? `${feeStats.paid} paid · ${feeStats.partial} partial · ${feeStats.unpaid} unpaid` : 'fee summary loading…'}
            tint="bg-sky-400" />
          <StatCard dense theme={T} emoji="💚" label="Fully Paid" value={feeReady ? feeStats.paid : '—'} tint="bg-emerald-400" />
          <StatCard dense theme={T} emoji="🧾" label="Total Due" value={feeReady ? `NPR ${(feeStats.totalDue || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'} hint={feeReady ? 'billed, not yet received' : 'fee summary loading…'} tint="bg-rose-400" />
          <StatCard dense theme={T} emoji="🧮" label="Total Billed" value={feeReady ? `NPR ${(feeStats.totalFee || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'} tint="bg-indigo-400" />
          <StatCard dense theme={T} emoji="🎓" label="Scholarships"
            value={feeReady ? scholarshipStats.count : '—'}
            hint={feeReady
              ? (scholarshipStats.count
                ? `NPR ${scholarshipStats.waived.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} waived`
                : 'nobody on a concession')
              : 'fee summary loading…'}
            tint="bg-violet-400" />
        </div>
        )}

        {/* ====== STEP 1: SEARCH ====== */}
      {step === 'search' && (
        <div className="space-y-4">

          {/* Today's Collection Detail */}
          {todayData && (todayData.payment_count > 0 || todayData.expense_count > 0 || todayData.refund_count > 0) && (
            <Panel className="p-4">
              <SectionTitle emoji="💰" title="Today's Collection" sub={todayData.date} />

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                <StatCard dense theme={T} emoji="✅" label="Collected" value={`NPR ${todayData.total_collected.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} hint={`${todayData.payment_count} payments`} tint="bg-emerald-400" />
                <StatCard dense theme={T} emoji="🧾" label="Expenses" value={`NPR ${todayData.total_expenses.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} hint={`${todayData.expense_count} items`} tint="bg-slate-400" />
                <StatCard dense theme={T} emoji="↩️" label="Refunds" value={`NPR ${(todayData.total_refunded || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} hint={`${todayData.refund_count || 0} refunds`} tint="bg-amber-400" />
                <StatCard dense theme={T} emoji="📈" label="Net Income" value={`NPR ${todayData.net_income.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} tint={todayData.net_income >= 0 ? "bg-emerald-400" : "bg-slate-400"} />
              </div>

              {todayData.payments.length > 0 && (
                <div className="mb-3">
                  <GroupLabel emoji="💸">Payments Received</GroupLabel>
                  <div className="space-y-1">
                    {todayData.payments.map((p: any) => (
                      <div key={p.id} className="flex items-center justify-between bg-emerald-50/50 rounded-xl px-2.5 py-1.5 border border-emerald-100">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[10px] font-bold text-slate-700 truncate">{p.student_name}</span>
                          {p.class_name && <span className="text-[9px] text-slate-400">{p.class_name}</span>}
                          <span className="text-[9px] text-slate-400 hidden sm:inline">({p.fee_heads.join(', ')})</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[9px] text-slate-400 uppercase">{p.payment_mode}</span>
                          <Money value={p.amount} tone="emerald" strong />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {todayData.expenses.length > 0 && (
                <div>
                  <GroupLabel emoji="🧾">Expenses</GroupLabel>
                  <div className="space-y-1">
                    {todayData.expenses.map((e: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between bg-white rounded-xl px-2.5 py-1.5 border border-slate-100 shadow-sm">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[10px] font-bold text-slate-700 truncate">{e.title}</span>
                          <span className="text-[9px] text-slate-400">{e.category}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[9px] text-slate-400 uppercase">{e.payment_mode}</span>
                          <Money value={e.amount} tone="slate" strong />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(todayData.refunds || []).length > 0 && (
                <div>
                  <GroupLabel emoji="↩️">Refunds Issued</GroupLabel>
                  <div className="space-y-1">
                    {todayData.refunds.map((r: any) => (
                      <div key={r.id} className="flex items-center justify-between bg-slate-50/60 rounded-xl px-2.5 py-1.5 border border-slate-200">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[10px] font-bold text-slate-700 truncate">{r.student_name}</span>
                          <span className="text-[9px] text-slate-400">{r.invoice_no}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[9px] text-slate-400 uppercase">{r.refund_mode}</span>
                          <span className="text-[10px] font-bold text-slate-600">- NPR {r.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Panel>
          )}

          {/* Month-wise view of the whole roll. The summary call has always
              returned these twelve rows; only the current month's figure used
              to be read out of them, so "which month still owes how much"
              could not be answered without opening student after student. */}
          {feeReady && monthlyData.length > 0 && (
            <Panel className="p-4">
              <SectionTitle emoji="📅" title="Monthly Fee Summary"
                sub={`Baisakh – ${curMonthName} · greyed months are not due yet`}
                right={
                  <button onClick={() => toggleSection('monthlySummary')} className={eyeBtn} title={collapsedSections.has('monthlySummary') ? 'Show' : 'Hide'}>
                    {collapsedSections.has('monthlySummary') ? '👁️' : '🙈'}
                  </button>
                } />
              {!collapsedSections.has('monthlySummary') && (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-[11px] border-collapse"><caption className="cute-caption">📋 Fee Collection</caption>
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="text-left py-1.5 px-2 text-[9px] font-extrabold uppercase tracking-wide">Month</th>
                      <th className="text-right py-1.5 px-2 text-[9px] font-extrabold uppercase tracking-wide">Billed</th>
                      <th className="text-right py-1.5 px-2 text-[9px] font-extrabold uppercase tracking-wide">Paid</th>
                      <th className="text-right py-1.5 px-2 text-[9px] font-extrabold uppercase tracking-wide">Due</th>
                      <th className="text-center py-1.5 px-2 text-[9px] font-extrabold uppercase tracking-wide">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthlyData.map(row => {
                      const isFuture = getMonthIndex(row.month) > curMonthIdx;
                      const billed = Number(row.net || 0);
                      const paid = Number(row.paid || 0);
                      const due = Number(row.due || 0);
                      const st = due <= 0 && paid > 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
                      const tone = isFuture ? 'text-slate-400'
                        : st === 'paid' ? 'text-emerald-600'
                        : st === 'partial' ? 'text-amber-600' : 'text-rose-600';
                      return (
                        <tr key={row.month} className={`border-b border-slate-100 ${isFuture ? 'opacity-60' : ''}`}>
                          <td className="py-1.5 px-2 font-bold text-slate-700">{row.month}</td>
                          <td className="py-1.5 px-2 text-right text-slate-600">{billed.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                          <td className="py-1.5 px-2 text-right text-emerald-600 font-semibold">{paid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                          <td className={`py-1.5 px-2 text-right font-extrabold ${due > 0 ? 'text-rose-600' : 'text-slate-400'}`}>{due.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                          <td className={`py-1.5 px-2 text-center text-[9px] font-extrabold ${tone}`}>
                            {isFuture ? '⏳ future' : st === 'paid' ? '✓ paid' : st === 'partial' ? '◐ partial' : '✗ unpaid'}
                          </td>
                        </tr>
                      );
                    })}
                    {Math.abs(oneTimeBilled) > 0.5 && (
                      <tr className="border-b border-slate-100 bg-slate-50/60">
                        <td className="py-1.5 px-2 font-bold text-slate-700" title="Charges with no month attached — admission, form fill-up and friends">One-time charges</td>
                        <td className="py-1.5 px-2 text-right text-slate-600">{oneTimeBilled.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className="py-1.5 px-2 text-right text-emerald-600 font-semibold">{oneTimePaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className={`py-1.5 px-2 text-right font-extrabold ${oneTimeDue > 0 ? 'text-rose-600' : 'text-slate-400'}`}>{oneTimeDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className="py-1.5 px-2 text-center text-[9px] font-extrabold text-slate-500">no month</td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 bg-slate-50/80">
                      <td className="py-2 px-2 font-extrabold text-slate-800">TOTAL (session)</td>
                      <td className="py-2 px-2 text-right font-extrabold text-slate-800">{(feeStats.totalFee || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="py-2 px-2 text-right font-extrabold text-emerald-600">{(feeStats.totalPaid || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="py-2 px-2 text-right font-extrabold text-rose-600">{(feeStats.totalDue || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="py-2 px-2 text-center text-[9px] font-extrabold text-slate-500">{(feeStats.totalDue || 0) > 0 ? '◐ due' : '✓ clear'}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              )}
            </Panel>
          )}

          {/* Auto-Generate Invoices Banner */}
          {feeStats.unpaid > 0 && feeStats.totalFee === 0 && (
            <NoticeBar tone="amber" emoji="🧾">
              <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-amber-800">No invoices generated yet</p>
                  <p className="text-[10px] text-amber-600">Click below to auto-generate invoices from fee structures for all students</p>
                </div>
                <button onClick={handleAutoGenerateAll} disabled={generating}
                  className="px-3.5 py-1.5 bg-gradient-to-r from-slate-700 via-slate-800 to-slate-900 text-white rounded-xl text-[11px] font-bold shadow-md hover:shadow-lg transition disabled:opacity-50 whitespace-nowrap min-h-[32px]">
                  {generating ? 'Generating...' : '⚡ Generate All Invoices' }
                </button>
              </div>
            </NoticeBar>
          )}

          {/* Filters + Table */}
          <Panel className="relative">
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-slate-300 via-slate-400 to-slate-500" />
            <div className="px-4 pt-4">
              <SectionTitle emoji="🎒" title="Student Fee Summary" sub={`${filteredStudents.length} students match your filters`} />
            </div>
            <div className="px-4 pb-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-start mb-3">
                <Field label="Search" hint="Name, admission no, roll, father">
                  <SearchInput value={searchQuery} onChange={v => { setSearchQuery(v); setTablePage(1); }} placeholder="Name, Adm No, Roll…" />
                </Field>
                <Field label="Class">
                  <select value={filterClass} onChange={e => { setFilterClass(e.target.value); setFilterSection(''); setTablePage(1); }}
                    className={`${inp} text-xs min-h-[40px]`}>
                    <option value="">All Classes</option>
                    {uniqueClasses.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                  </select>
                </Field>
                <Field label="Section">
                  <select value={filterSection} onChange={e => { setFilterSection(e.target.value); setTablePage(1); }}
                    className={`${inp} text-xs min-h-[40px]`}>
                    <option value="">All Sections</option>
                    {uniqueSections.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </Field>
              </div>
              
              {/* Beautiful unified filter chips */}
              <div className="space-y-3">
                <div className="bg-gradient-to-r from-slate-50/80 via-slate-100/60 to-slate-50/80 rounded-2xl p-4 border border-slate-200/50">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-lg">🎯</span>
                    <span className="text-sm font-bold text-slate-700">Quick Filters</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">Payment Status</label>
                      <Chips
                        theme={T}
                        value={filterStatus || 'all'}
                        onChange={k => { setFilterStatus(k === 'all' ? '' : k); setTablePage(1); }}
                        items={[
                          { key: 'all', label: '🌈 All', count: feeStats.total },
                          { key: 'paid', label: '💚 Paid', count: feeStats.paid },
                          { key: 'partial', label: '🟡 Partial', count: feeStats.partial },
                          { key: 'unpaid', label: '🔴 Unpaid', count: feeStats.unpaid },
                        ]}
                        
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">Scholarship</label>
<Chips
                        theme={T}
                        value={filterScholarship || 'all'}
                        onChange={k => { setFilterScholarship(k === 'all' ? '' : k); setTablePage(1); }}
                        items={[
                          { key: 'all', label: '🌈 All', count: feeStats.total },
                          { key: 'yes', label: '🎓 Scholars', count: scholarshipStats.count },
                          { key: 'no', label: '💼 No Scholarship', count: feeStats.total - scholarshipStats.count },
                        ]}
                        
                      />
                    </div>
                    <div className="lg:col-span-2">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">Filter by Amount</label>
                      <div className="flex flex-wrap gap-2">
                        <button onClick={() => { setFilterStatus(''); setFilterScholarship(''); setSearchQuery(''); setTablePage(1); }} className="px-3 py-1.5 bg-white/80 hover:bg-slate-50 border border-slate-200 text-slate-700 rounded-xl text-[11px] font-bold transition-all min-h-[32px] whitespace-nowrap shadow-sm">🔄 Clear All Filters</button>
                        <span className="flex items-center text-[11px] text-slate-400 font-medium self-center">
                          {feeStats.paid} paid · {feeStats.partial} partial · {feeStats.unpaid} unpaid · {scholarshipStats.count} scholars
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Datatable */}
            <div className="mx-4 overflow-x-auto rounded-2xl border border-slate-100 bg-white/60">
              <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Fee Collection</caption>
                <thead className="bg-gradient-to-r from-slate-50/80 to-slate-100/60">
                  <tr>
                    <Th className="w-8 px-2" />
                    <Th className="w-10 px-2">#</Th>
                    <Th>Student</Th>
                    <Th className="hidden xl:table-cell">Adm No</Th>
                    <Th>Class</Th>
                    <Th className="text-center">Scholarship</Th>
                    <Th align="right" className="hidden lg:table-cell">Total Fee</Th>
                    <Th align="right" className="hidden lg:table-cell">Paid</Th>
                    <Th align="right">Due</Th>
                    <Th className="text-center">Status</Th>
                    <Th className="text-center w-32">Action</Th>
                  </tr>
                </thead>
                <tbody>
                  {pagedStudents.length === 0 ? (
                    <tr><td colSpan={11} className="py-4">
                      {loading && allStudents.length === 0
                        ? <LoadingState theme={T} label="Loading student fee data…" />
                        : <EmptyState theme={T} emoji="🔍" title="No students found" hint="Try a different search, class or status filter." />}
                    </td></tr>
                  ) : pagedStudents.map((s, idx) => {
                    const fee = studentFeeMap[String(s.id)];
                    const totalFee = fee?.total_fee || 0;
                    const totalPaid = fee?.total_paid || 0;
                    const totalDue = fee?.total_due || 0;
                    const totalRefunded = fee?.total_refunded || 0;
                    const isPaid = feeReady ? (fee?.fully_paid ?? (totalDue <= 0)) : false;
                    // paid / partial / unpaid, taken from the summary API. The
                    // badge used to ask only "has this student paid anything?",
                    // so everybody who had paid a single rupee wore a green
                    // ✓ PAID while still owing thousands.
                    const rawStatus = fee?.status;
                    const rowStatus: 'paid' | 'partial' | 'unpaid' =
                      rawStatus === 'paid' || rawStatus === 'partial' || rawStatus === 'unpaid'
                        ? rawStatus
                        : ((totalPaid > 0) ? (totalDue > 0 ? 'partial' : 'paid') : 'unpaid');
                    // The flag on the fee record wins over the student row: a
                    // Scholarship record applied from the Students side writes
                    // through to the fee engine, and that is the one that has
                    // actually moved the money.
                    const isScholar = !!(fee?.is_scholarship || s.is_scholarship);
                    const scholarPct = Number(fee?.scholarship_percent ?? s.scholarship_percent ?? 0);
                    const scholarWaived = Number(fee?.scholarship_amount || 0);
                    return (
                      <Tr key={s.id} theme={T} onClick={isPaid ? undefined : () => selectStudent(s)}>
                        <td className={`px-2 py-2.5 ${selectedStudent?.id === s.id ? 'bg-slate-50/70' : ''}`}>
                          <input type="radio" name="fee-student" checked={selectedStudent?.id === s.id} readOnly
                            className="w-3.5 h-3.5 text-slate-600 border-slate-300 focus:ring-slate-500/30 cursor-pointer" />
                        </td>
                        <td className={`px-2 py-2.5 text-slate-300 font-bold text-[10px] ${selectedStudent?.id === s.id ? 'bg-slate-50/70' : ''}`}>{(tablePage - 1) * PAGE_SIZE + idx + 1}</td>
                        <td className={`px-3 py-2.5 ${selectedStudent?.id === s.id ? 'bg-slate-50/70' : ''}`}>
                          <div className={`flex items-center gap-2 ${isPaid ? 'opacity-70' : ''}`}>
                            <div className={`w-7 h-7 rounded-xl flex items-center justify-center text-[10px] font-extrabold text-white shrink-0 shadow-sm ${isPaid ? 'bg-emerald-400' : 'bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900'} ${selectedStudent?.id === s.id ? 'ring-2 ring-slate-300 ring-offset-1' : ''}`}>{s.full_name?.charAt(0)?.toUpperCase() || '?' }</div>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-800 text-[11px] truncate">{s.full_name}</p>
                              {s.roll_no && <p className="text-[9px] text-slate-400">Roll: {s.roll_no}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 hidden xl:table-cell"><span className="bg-sky-50 text-sky-700 font-bold px-2 py-0.5 rounded-lg text-[10px] border border-sky-100">{s.admission_no}</span></td>
                        <td className="px-3 py-2.5 font-semibold text-slate-600 text-[11px]">{s.class_room_name || '-' }</td>
                        <td className="px-3 py-2.5 text-center">
                          {isScholar ? (
                            <span
                              title={scholarWaived > 0
                                ? `${scholarPct}% off — Rs. ${scholarWaived.toLocaleString()} waived on charges raised`
                                : `${scholarPct}% off — no charge raised yet this session`}
                              className="inline-flex items-center gap-1 bg-violet-50 text-violet-700 border border-violet-200 font-extrabold px-1.5 py-0.5 rounded-lg text-[10px]">
                              🎓 {scholarPct > 0 ? `${scholarPct}%` : 'Yes'}
                              {scholarWaived > 0 && (
                                <span className="text-violet-500 font-bold">−{scholarWaived.toLocaleString()}</span>
                              )}
                            </span>
                          ) : (
                            <span className="text-slate-300 text-[11px]">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right hidden lg:table-cell">{feeReady ? <Money value={totalFee} /> : <span className="text-slate-300">…</span>}</td>
                        <td className="px-3 py-2.5 text-right hidden lg:table-cell">
                          {feeReady ? (
                          <div className="flex flex-col items-end gap-1">
                            <Money value={totalPaid} tone="emerald" strong />
                            {totalRefunded > 0 && (
                              <span className="bg-slate-50 text-slate-600 font-bold px-1.5 py-0.5 rounded-md text-[9px] border border-slate-200" title="Refunded this session">
                                ↩ Refunded {totalRefunded.toLocaleString()}
                              </span>
                            )}
                          </div>
                          ) : <span className="text-slate-300">…</span>}
                        </td>
                        <td className="px-3 py-2.5 text-right">{feeReady ? <Money value={totalDue} tone={totalDue > 0 ? 'rose' : 'emerald'} strong /> : <span className="text-slate-300">…</span>}</td>
                        <td className="px-3 py-2.5 text-center">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[9px] font-extrabold border ${rowStatus === 'paid' ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : rowStatus === 'partial' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-slate-50 text-slate-600 border-slate-200' }`}>
                            {feeReady ? (rowStatus === 'paid' ? '✓ PAID' : rowStatus === 'partial' ? '◐ PARTIAL' : '✗ UNPAID') : '…' }
                          </span>
                        </td>
                        <td className={`px-3 py-2.5 ${selectedStudent?.id === s.id ? 'bg-slate-50/70' : ''}`}>
                            {isPaid ? (
                              <div className="flex items-center gap-1.5 justify-center">
                                <Badge tone="emerald">✓ Paid</Badge>
                                <button onClick={(e) => { e.stopPropagation(); printStudentFees(s); }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 whitespace-nowrap rounded-xl bg-white/80 border border-slate-200 text-slate-600 text-[10px] font-bold hover:bg-slate-50 shadow-sm transition-all"
                                  title="Print fee summary">
                                  🖨️ Print
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 justify-center">
                                <button onClick={(e) => { e.stopPropagation(); selectStudent(s); }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-slate-700 via-slate-800 to-slate-900 border border-transparent text-white text-[10px] font-bold hover:from-slate-800 hover:via-slate-900 hover:to-slate-900 shadow-md shadow-slate-300/30 hover:shadow-lg transition-all duration-200">
                                  💳 Collect
                                </button>
                                <button onClick={(e) => { e.stopPropagation(); printStudentFees(s); }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 whitespace-nowrap rounded-xl bg-white/80 border border-slate-200 text-slate-600 text-[10px] font-bold hover:bg-slate-50 shadow-sm transition-all"
                                  title="Print fee summary">
                                  🖨️ Print
                                </button>
                              </div>
                            )}
                        </td>
                      </Tr>

                    );
                  })}
                </tbody>
              </table>
             </div>
{totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 mt-3 border-t border-slate-100 bg-gradient-to-r from-slate-50/60 to-slate-100/40">
                  <span className="text-[10px] text-slate-500 font-bold bg-white px-3 py-1.5 rounded-full border border-slate-200">Showing {(tablePage - 1) * PAGE_SIZE + 1}-{Math.min(tablePage * PAGE_SIZE, filteredStudents.length)} of {filteredStudents.length}</span>
                   <div className="flex items-center gap-1">
                    <button onClick={() => setTablePage(p => Math.max(1, p - 1))} disabled={tablePage === 1}
                      className="px-3 py-1.5 text-[11px] font-bold rounded-xl border border-slate-200 disabled:opacity-40 hover:bg-white transition min-h-[32px] bg-white/70 text-slate-600 shadow-sm">← Prev</button>
                    {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                      const startPage = Math.max(1, Math.min(tablePage - 2, totalPages - 4));
                      const pg = startPage + i;
                      if (pg > totalPages) return null;
                      return (
                        <button key={pg} onClick={() => setTablePage(pg)}
                          className={`w-8 h-8 text-[11px] font-bold rounded-xl transition min-w-[32px] shadow-sm ${pg === tablePage ? 'bg-gradient-to-r from-slate-700 via-slate-800 to-slate-900 text-white border border-transparent shadow-md shadow-slate-300/30' : 'border border-slate-200 hover:bg-white bg-white/70 text-slate-500' }`}>{pg}</button>
                      );
                    })}
                    <button onClick={() => setTablePage(p => Math.min(totalPages, p + 1))} disabled={tablePage === totalPages}
                      className="px-3 py-1.5 text-[11px] font-bold rounded-xl border border-slate-200 disabled:opacity-40 hover:bg-white transition min-h-[32px] bg-white/70 text-slate-600 shadow-sm">Next →</button>
                </div>
                </div>
              )}
{totalPages <= 1 && filteredStudents.length > 0 && (
                  <div className="text-center py-2.5 text-[10px] text-slate-400 font-bold bg-gradient-to-r from-slate-50/60 to-slate-100/40">{filteredStudents.length} students</div>
                )}
            </Panel>
          </div>
        )}

        {/* ====== STEP 2: COLLECT ====== */}
{step === 'collect' && selectedStudent && (
          <div className="space-y-3">
             {/* Student bar */}
<div className="bg-gradient-to-r from-sky-50 via-white to-indigo-50 rounded-3xl shadow-xl border border-sky-100 p-5 flex flex-wrap items-center gap-4 text-slate-800 relative overflow-hidden">
                <div className="absolute -top-10 -right-10 w-32 h-32 bg-sky-200/40 rounded-full blur-2xl" />
                <div className="absolute -bottom-10 -left-10 w-24 h-24 bg-indigo-200/30 rounded-full blur-2xl" />
                <div className="relative w-14 h-14 bg-white border border-sky-200 rounded-2xl flex items-center justify-center text-2xl font-bold shadow-lg shadow-sky-100 shrink-0">{selectedStudent.gender === 'M' ? '👦' : selectedStudent.gender === 'F' ? '👧' : '🧑' }</div>
                <div className="relative flex-1 min-w-0">
                  <p className="text-lg font-bold text-slate-800 truncate">{selectedStudent.full_name}</p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className="text-[10px] bg-white text-sky-700 px-2.5 py-1 rounded-xl font-bold border border-sky-200 shadow-sm">{selectedStudent.admission_no}</span>
                    {selectedStudent.roll_no && <span className="text-[10px] bg-white text-slate-600 px-2.5 py-1 rounded-xl font-bold border border-slate-200 shadow-sm">#{selectedStudent.roll_no}</span>}
                    <span className="text-[10px] bg-white text-sky-700 px-2.5 py-1 rounded-xl font-bold border border-sky-200 shadow-sm">{selectedStudent.class_room_name}{selectedStudent.section_name ? `-${selectedStudent.section_name}` : ''}</span>
                  </div>
                </div>
                <div className="relative hidden sm:block text-right text-[10px] text-slate-500">
                  <p className="font-medium">Father: {selectedStudent.father_name || '-' }</p>
                  <p className="font-medium">Phone: {selectedStudent.phone || selectedStudent.father_phone || '-' }</p>
                </div>
                          <button onClick={() => { setStep('search'); setSelectedStudent(null); setStudentInvoices([]); setDiscount(0); setFixedDiscount(0); setScholarshipHint(''); setFine(0); }} className="relative px-4 py-2 bg-white hover:bg-sky-50 text-slate-600 text-xs font-bold rounded-2xl transition-all min-h-[40px] border border-slate-200 shadow-sm">← Back</button>
{(user?.role === 'ADMIN' || user?.role === 'ACCOUNTANT') && (
                            <>
                            <button onClick={handleResetStudentFinancials} disabled={resetting} className="relative px-4 py-2 bg-red-500/85 hover:bg-red-600 backdrop-blur-md text-white text-xs font-bold rounded-2xl transition-all min-h-[40px] border border-red-300/40 shadow-sm disabled:opacity-50" title="Delete ALL financial records of this student (bills, payments, advances, refunds) — everything goes empty">🗑️ {resetting ? 'Deleting...' : 'Reset'}</button>
                            <button onClick={handleResetAllSessions} disabled={resetting} className="relative px-4 py-2 bg-red-700/85 hover:bg-red-800 backdrop-blur-md text-white text-xs font-bold rounded-2xl transition-all min-h-[40px] border border-red-400/40 shadow-sm disabled:opacity-50" title="Delete ALL financial records across ALL sessions/years">⚠️ {resetting ? 'Deleting...' : 'Reset All Sessions'}</button>
                            </>
                          )}
             </div>

{loadingFees ? (
              <Panel className="py-2"><LoadingState theme={T} label="Loading student fees…" /></Panel>
            ) : (
              <div className="space-y-3">

                 {/* Fee Head Totals Summary — Baisakh → running month only */}
                 {currentMonthItems.length > 0 && (() => {
                   const headMap: Record<string, { total: number; paid: number; due: number; freq: string }> = {};
                   for (const item of currentMonthItems) {
                    if (!headMap[item.fee_head_name]) headMap[item.fee_head_name] = { total: 0, paid: 0, due: 0, freq: item.fee_head_frequency };
                     headMap[item.fee_head_name].total += item.amount;
                     headMap[item.fee_head_name].paid += item.paid;
                     headMap[item.fee_head_name].due += item.due;
                  }
                  const heads = Object.entries(headMap);
                  const totalAll = heads.reduce((s, [, v]) => s + v.total, 0);
                  const paidAll = heads.reduce((s, [, v]) => s + v.paid, 0);
                  const dueAll = heads.reduce((s, [, v]) => s + v.due, 0);
                   return (
                    <Panel className="p-5">
                      <SectionTitle
                        emoji="📊"
                        title="Fee Totals by Head"
                        sub={`Baisakh – ${remainingMonthName || BS_MONTHS_ENGLISH[bsMonthIdx]}`}
                        right={
                          <button onClick={() => toggleSection('feeTotals')} className={`${eyeBtn}`} title={collapsedSections.has('feeTotals') ? 'Show' : 'Hide'}>
                            {collapsedSections.has('feeTotals') ? '👁️' : '🙈'}
                          </button>
                        }
                      />
                      {!collapsedSections.has('feeTotals') && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 mt-3">
                        {heads.map(([name, v]) => {
                          const freqBadge = getFrequencyBadge(v.freq);
                          return (
                            <div key={name} className="bg-gradient-to-br from-slate-50/70 to-slate-100/50 rounded-2xl px-3 py-2.5 border border-slate-200 hover:border-slate-300 hover:shadow-md transition-all duration-200 group">
                              <div className="flex items-center gap-1 mb-1.5">
                               <span className="text-[10px] font-bold text-slate-700 truncate group-hover:text-slate-700 transition-colors">{name}</span>
                               <span className={`text-[7px] font-bold px-1.5 py-0.5 rounded-full ${freqBadge.color}`}>{freqBadge.label}</span>
                             </div>
                             <div className="flex justify-between items-center">
                               <span className="text-[9px] text-slate-500 font-medium">Total</span>
                               <Money value={v.total} strong />
                             </div>
                             {v.paid > 0 && <div className="flex justify-between items-center mt-0.5"><span className="text-[9px] text-slate-500 font-medium">Paid</span><Money value={v.paid} tone="emerald" strong /></div>}
                             {v.due > 0 && <div className="flex justify-between items-center mt-0.5"><span className="text-[9px] text-slate-500 font-medium">Due</span><Money value={v.due} tone="rose" strong /></div>}
                           </div>
                          );
                        })}
<div className="bg-gradient-to-br from-sky-500 via-indigo-500 to-violet-500 rounded-2xl px-3 py-2.5 border border-transparent shadow-lg shadow-sky-200/40">
                          <div className="flex items-center gap-1 mb-1.5">
                            <span className="text-[10px] font-bold text-white">Grand Total</span>
                          </div>
                          <div className="flex justify-between items-center"><span className="text-[9px] text-sky-100 font-medium">Total</span><span className="text-[10px] font-bold text-white">Rs. {totalAll.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>
                          {paidAll > 0 && <div className="flex justify-between items-center mt-0.5"><span className="text-[9px] text-sky-100 font-medium">Paid</span><span className="text-[10px] font-bold text-emerald-100">Rs. {paidAll.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>}
                            {dueAll > 0 && <div className="flex justify-between items-center mt-0.5"><span className="text-[9px] text-sky-100 font-medium">Due</span><span className="text-[10px] font-bold text-rose-100">Rs. {dueAll.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></div>}
                          </div>
                           </div>
                            )}
                       </Panel>
                       );
                     })()}


                {/* Previously Paid Summary from Payments */}
                {paymentHistory.length > 0 && (() => {
                  // Reversed/cancelled payments must not count anywhere —
                  // not in the badge, not in the totals, not per head.
                  const activePayments = paymentHistory.filter(
                    (p: any) => p.status !== 'Reversed' && !p.is_reversed
                  );
                  if (activePayments.length === 0) return null;
                  const paidByHead: Record<string, number> = {};
                  let totalPaidAll = 0;
                  let totalDiscount = 0;
                  for (const p of activePayments) {
                    totalPaidAll += Number(p.amount || 0);
                    totalDiscount += Number(p.discount || 0);
                    for (const item of (p.items || [])) {
                      const name = item.fee_head_name || 'Other';
                      paidByHead[name] = (paidByHead[name] || 0) + Number(item.amount || 0);
                    }
                  }
const entries = Object.entries(paidByHead).sort((a, b) => b[1] - a[1]);
                 const totalRefunded = refundHistory.reduce((s, r) => s + Number(r.amount || 0), 0);
                 const netPaid = Math.max(0, totalPaidAll - totalRefunded);
                  return (
                    <Panel className="p-5">
                      <SectionTitle
                        emoji="✅"
                        title="Previously Paid"
                        sub={`${activePayments.length} payments`}
                        right={
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold text-emerald-600">NPR {netPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            <button onClick={() => toggleSection('prevPaid')} className={eyeBtn} title={collapsedSections.has('prevPaid') ? 'Show' : 'Hide'}>
                              {collapsedSections.has('prevPaid') ? '👁️' : '🙈'}
                            </button>
                          </div>
                        }
                      />
                        {!collapsedSections.has('prevPaid') && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 mt-3">
                         {entries.map(([name, amt]) => (
                          <div key={name} className="bg-gradient-to-br from-emerald-50 to-teal-50 rounded-2xl px-3 py-2.5 border border-emerald-100 hover:shadow-md transition-all">
                           <p className="text-[9px] text-emerald-600 truncate font-bold">{name}</p>
                           <Money value={amt} tone="emerald" strong />
                         </div>
                       ))}
                       {totalDiscount > 0 && (
                         <div className="bg-gradient-to-br from-amber-50 to-orange-50 rounded-2xl px-3 py-2.5 border border-amber-100">
                           <p className="text-[9px] text-amber-600 font-bold">Total Discount</p>
                           <p className="text-[10px] font-bold text-amber-700">- Rs. {totalDiscount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                         </div>
                       )}
{totalRefunded > 0 && (
                          <div className="bg-gradient-to-br from-slate-50 to-slate-100 rounded-2xl px-3 py-2.5 border border-slate-200">
                            <p className="text-[9px] text-slate-600 font-bold">Refunded</p>
                            <p className="text-[10px] font-bold text-slate-600">- Rs. {totalRefunded.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                          </div>
                        )}
                        {netPaid >= 0 && totalRefunded > 0 && (
                         <div className="bg-gradient-to-br from-emerald-500 to-teal-600 rounded-2xl px-3 py-2.5 border border-transparent shadow-lg shadow-emerald-200">
                           <p className="text-[9px] text-emerald-50 font-bold">Net Paid (After Refund)</p>
                           <p className="text-[10px] font-bold text-white">Rs. {netPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                         </div>
                       )}
 </div>
                        )}
                    </Panel>
                  );
                })()}

               {/* Refunds Issued */}
               {refundHistory.length > 0 && (
<Panel className="p-5">
                    <SectionTitle
                      emoji="↩️"
                      title="Refunds Issued"
                      sub={`${refundHistory.length} refund${refundHistory.length !== 1 ? 's' : ''}`}
                      right={
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-600">- NPR {refundHistory.reduce((s, r) => s + Number(r.amount || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                         <button onClick={() => toggleSection('refunds')} className={eyeBtn} title={collapsedSections.has('refunds') ? 'Show' : 'Hide'}>
                           {collapsedSections.has('refunds') ? '👁️' : '🙈'}
                         </button>
                       </div>
                     }
                   />
                   {!collapsedSections.has('refunds') && (
                  <div className="space-y-2 mt-3">
                    {refundHistory.map((r: any, i: number) => (
                       <div key={r.id || i} className="bg-gradient-to-r from-slate-50/70 to-slate-100/70 rounded-2xl px-3 py-2.5 border border-slate-200 flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono text-[10px] font-extrabold text-slate-700 bg-white/70 px-1.5 py-0.5 rounded-lg border border-slate-200">{r.invoice_no || `Invoice #${r.invoice}`}</span>
                            <span className="text-[9px] text-slate-400 font-semibold">{formatBsDisplayShort(r.date_bs || adToBs(r.date)) || r.date_bs || r.date || '-'}</span>
                            <Badge tone="slate">{getModeLabel(r.refund_mode)}</Badge>
                          </div>
                          {r.reason && <p className="text-[10px] text-slate-500 mt-0.5 italic truncate">{r.reason}</p>}
                        </div>
                          <span className="text-[11px] font-extrabold text-slate-600 shrink-0">- Rs. {Number(r.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          <button onClick={() => {
                            if (!confirm(`Delete refund of Rs. ${Number(r.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${r.invoice_no || `Invoice #${r.invoice}`})? The amount will be added back to the invoice.`)) return;
                            refunds.delete(r.id).then(async () => {
                              toast.success('Refund deleted');
                              if (selectedStudent) await selectStudent(selectedStudent);
                              try { const tr = await payments.todayCollection(); setTodayData(tr.data); } catch (err: any) {}
                            }).catch((e: any) => toast.error(e?.response?.data?.detail || 'Delete failed'));
                          }}
                            className="w-7 h-7 rounded-xl text-slate-300 hover:text-slate-500 hover:bg-slate-50 border border-transparent hover:border-slate-200 transition shrink-0 flex items-center justify-center"
                            title="Delete refund">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                          </button>
                        </div>

                     ))}
                   </div>
                   )}
                 </Panel>
               )}

                   <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
                     {/* LEFT: Fee Details (7 cols) */}
                     <div className="lg:col-span-7 space-y-4 min-w-0">
                         {/* Dues Up To Running Month */}
                         {feeDueBoxItems.length > 0 && (
                           <Panel>
                             <div className="flex items-center gap-2.5 px-4 sm:px-5 py-3.5 border-b border-amber-100 bg-gradient-to-r from-amber-50/70 to-white">
                               <span className="w-8 h-8 bg-gradient-to-br from-amber-400 to-orange-500 rounded-xl flex items-center justify-center text-white shadow-md shadow-amber-200 shrink-0">⚠️</span>
                               <div className="min-w-0">
                                 <h3 className="font-heading font-bold text-slate-900 text-sm truncate">Fee Due (Baisakh – {outstandingData.current_month})</h3>
                                 <p className="text-[10px] text-amber-600 font-medium">{feeDueBoxItems.filter((it: any) => Number(it.due || 0) > 0).length} unpaid items · {feeDueBoxItems.length} total</p>
                               </div>
                               <span className="ml-auto text-[10px] font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-xl border border-amber-100 whitespace-nowrap shrink-0">Total: Rs. {feeDueBoxTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                               <button onClick={() => toggleSection('feeDue')} className={eyeBtn} title={collapsedSections.has('feeDue') ? 'Show' : 'Hide'}>
                                 {collapsedSections.has('feeDue') ? '👁️' : '🙈'}
                               </button>
                             </div>
                             {!collapsedSections.has('feeDue') && (
                             <div className="p-3 sm:p-4">
                            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1 rounded-2xl border border-amber-100/70 bg-amber-50/30 p-2.5">
                              {feeDueBoxItems.map((item: any, idx: number) => (
                                <div key={idx} className="bg-white rounded-2xl px-3 py-2.5 border border-amber-100 flex items-center justify-between hover:shadow-md hover:border-amber-200 transition-all">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="text-[9px] font-bold bg-amber-50 text-amber-700 px-2 py-0.5 rounded-lg border border-amber-100 whitespace-nowrap shrink-0">{item.month}</span>
                                    <span className="text-[10px] font-bold text-slate-700 truncate">{item.fee_head_name}</span>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className="text-[9px] text-slate-500 font-medium whitespace-nowrap">Rs. {item.paid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} paid</span>
                                    <Money value={item.due} tone="rose" strong />
                                  </div>
                                </div>
                              ))}
                             </div>
                             </div>
                             )}
                           </Panel>
                         )}


                     {/* Dynamic Fee Breakdown by Head & Month */}
                    {feeCalculationData?.fee_heads?.length > 0 && (() => {
                      const fc = feeCalculationData;
                      // NOTE: backend summary.total_paid sums ALL months (including
                      // future advance payments), while total_required/total_due
                      // only cover Baisakh → current month. For this box (which
                      // lists only Baisakh → current month rows) we must use
                      // non-future sums, otherwise Paid > Required looks like a bug.
                      const nonFutureMonthsAll = (fc.fee_heads || []).flatMap((h: any) => (h.months || []).filter((m: any) => !m.is_future));
                      const bdRequired = nonFutureMonthsAll.reduce((s: number, m: any) => s + Number(m.required || m.net || 0), 0);
                      const bdPaid = nonFutureMonthsAll.reduce((s: number, m: any) => s + Number(m.paid || 0), 0);
                      const bdDue = nonFutureMonthsAll.reduce((s: number, m: any) => s + Number(m.due || 0), 0);
                      return (
                        <Panel>
                          <div className="px-4 py-3.5 border-b border-slate-100/80 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-sky-50/60 to-indigo-50/40">
                            <SectionTitle emoji="📊" title="Fee Breakdown" sub={`Baisakh – ${fc.current_month} samma`} />
                              <div className="flex flex-wrap items-center gap-3">
                               <div className="text-right">
                                 <p className="text-[9px] text-slate-400 font-semibold">Total Required</p>
                                 <p className="text-[11px] font-bold text-slate-700">Rs. {bdRequired.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                               </div>
                               {fc.summary.total_discount > 0 && <div className="text-right">
                                 <p className="text-[9px] text-amber-500 font-semibold">Discount</p>
                                 <p className="text-[11px] font-bold text-amber-600">- Rs. {fc.summary.total_discount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                               </div>}
{fc.summary.total_fine > 0 && <div className="text-right">
                                  <p className="text-[9px] text-red-400 font-semibold">Fine</p>
                                  <p className="text-[11px] font-bold text-red-600">+ Rs. {fc.summary.total_fine.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                </div>}
                               <div className="text-right">
                                 <p className="text-[9px] text-emerald-500 font-semibold">Paid</p>
                                 <p className="text-[11px] font-bold text-emerald-600">Rs. {bdPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                               </div>
<div className="text-right">
                                  <p className="text-[9px] text-red-400 font-semibold">Due</p>
                                  <p className="text-[11px] font-bold text-red-600">Rs. {bdDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                </div>
                               <button onClick={() => toggleSection('feeBreakdown')} className={eyeBtn} title={collapsedSections.has('feeBreakdown') ? 'Show' : 'Hide'}>
                                 {collapsedSections.has('feeBreakdown') ? '👁️' : '🙈'}
                               </button>
                              </div>
                          </div>
                           {!collapsedSections.has('feeBreakdown') && (
                           <div className="overflow-auto max-h-[420px]">
                            <table className="cute-table w-full text-[10px] min-w-[560px]"><caption className="cute-caption">📋 Fee Collection</caption>
                              <thead className="sticky top-0 z-10 bg-sky-50/90 backdrop-blur">
                                 <tr>
                                   <Th>Fee Head</Th>
                                   <Th>Month</Th>
                                   <Th align="right">Required</Th>
                                   <Th align="right">Paid</Th>
                                   <Th align="right">Due</Th>
                                   <Th className="text-center">Status</Th>
                                 </tr>
                             </thead>

                             <tbody>
                                {fc.fee_heads.map((head: any) => {
                                  const bdKey = `bd-${head.id}`;
                                  const bdCollapsed = collapsedBreakdownHeads.has(bdKey);
                                  // Per-head too: total_paid from backend includes future
                                  // advance, so recompute from non-future months only.
                                  const headCur = (head.months || []).filter((m: any) => !m.is_future);
                                  const headReq = headCur.reduce((s: number, m: any) => s + Number(m.required || m.net || 0), 0);
                                  const headPaid = headCur.reduce((s: number, m: any) => s + Number(m.paid || 0), 0);
                                  const headDue = headCur.reduce((s: number, m: any) => s + Number(m.due || 0), 0);
                                  return (
                                  <React.Fragment key={head.id}>
                                     <tr className="bg-gradient-to-r from-sky-50 to-indigo-50 border-t border-sky-100 cursor-pointer hover:from-sky-100 hover:to-indigo-100 transition-colors"
                                       onClick={() => toggleSetKey(setCollapsedBreakdownHeads, bdKey)} title={bdCollapsed ? 'Show months' : 'Hide months'}>
                                       <td colSpan={6} className="py-2.5 px-3">
                                         <div className="flex items-center justify-between">
                                           <div className="flex items-center gap-2">
                                             <span className="text-sky-500 text-[10px] transition-transform inline-block" style={{ transform: bdCollapsed ? 'rotate(-90deg)' : 'none' }}>🔽</span>
                                             <span className="font-bold text-slate-800 text-[11px]">{head.name}</span>
                                             <span className={`text-[7px] font-bold px-1.5 py-0.5 rounded-full ${getFrequencyBadge(head.frequency).color}`}>{getFrequencyBadge(head.frequency).label}</span>
                                           </div>
                                             <div className="flex items-center gap-3">
                                              <span className="text-[9px] text-slate-500">Total: <span className="font-bold text-slate-700">Rs. {headReq.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></span>
                                              {headPaid > 0 && <span className="text-[9px] text-emerald-600">Paid: <span className="font-bold">Rs. {headPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></span>}
                                              {headDue > 0 && <span className="text-[9px] text-rose-600">Due: <span className="font-bold">Rs. {headDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span></span>}
                                             <span className="text-[11px]">{bdCollapsed ? '👁️' : '🙈'}</span>
                                           </div>
                                         </div>
                                       </td>
                                     </tr>
                                     {!bdCollapsed && head.months.filter((m: any) => !m.is_future).map((m: any) => {
                                      const statusBadge = m.paid > 0
                                        ? { label: 'PAID', cls: 'bg-emerald-100 text-emerald-600' }
                                        : m.status === 'future'
                                        ? { label: 'FUTURE', cls: 'bg-slate-100 text-slate-500' }
                                        : { label: 'DUE', cls: 'bg-red-100 text-red-600' };
                                       return (
                                         <Tr key={`${head.id}-${m.month}`} theme={T}>
                                           <td className="py-2.5 px-3 text-slate-500 pl-6">{head.name}</td>
                                           <td className="py-2.5 px-3 font-semibold text-slate-700">{m.month}</td>
                                           <td className="py-2.5 px-3 text-right font-semibold text-slate-700">{m.required > 0 ? `Rs. ${m.required.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '-'}</td>
                                           <td className="py-2.5 px-3 text-right font-semibold text-emerald-600">{m.paid > 0 ? `Rs. ${m.paid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '-'}</td>
                                           <td className="py-2.5 px-3 text-right font-semibold text-rose-600">{m.due > 0 ? `Rs. ${m.due.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '-'}</td>
                                           <td className="py-2.5 px-3 text-center">
                                             <Badge tone={m.paid > 0 ? 'emerald' : m.status === 'future' ? 'slate' : 'rose'}>{statusBadge.label}</Badge>
                                           </td>
                                         </Tr>
                                      );
                                    })}

                                  </React.Fragment>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                           )}
                        </Panel>
                      );
                    })()}

                   {/* Fee Head Cards with Month Selector */}
                  <Panel>
                    <div className="px-4 py-3.5 border-b border-slate-100/80 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-sky-50/60 to-indigo-50/40">
                      <div className="flex items-center gap-2.5">
                        <SectionTitle emoji="🗂" title="Fee Heads & Months" sub={`Baisakh – ${remainingMonthName || BS_MONTHS_ENGLISH[bsMonthIdx]} samma`} />
                        <button onClick={() => toggleSection('feeHeadsMonths')} className={eyeBtn} title={collapsedSections.has('feeHeadsMonths') ? 'Show' : 'Hide'}>
                          {collapsedSections.has('feeHeadsMonths') ? '👁️' : '🙈'}
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                      {currentMonthItems.length > 0 && !collapsedSections.has('feeHeadsMonths') && !deleteMode && <button onClick={toggleAll} className="text-[11px] font-bold text-white bg-gradient-to-r from-sky-500 to-indigo-500 px-3.5 py-1.5 rounded-xl hover:from-sky-600 hover:to-indigo-600 transition-all min-h-[32px] shadow-md hover:shadow-lg">{currentMonthItems.every(i => i.selected || i.due <= 0) ? 'Deselect All' : 'Select All' }</button>}
                      {currentMonthItems.length > 0 && (
                        <button
                          onClick={() => {
                            const groups = currentMonthItems.reduce<Record<string, true>>((acc, i) => { acc[i.fee_head_name] = true; return acc; }, {});
                            const keys = Object.keys(groups);
                            const allCollapsed = keys.length > 0 && keys.every(k => collapsedHeadCards.has(k));
                            setCollapsedHeadCards(allCollapsed ? new Set() : new Set(keys));
                          }}
                          className="text-[11px] font-bold text-sky-700 bg-sky-50 border border-sky-200 px-3.5 py-1.5 rounded-xl hover:bg-sky-100 transition-all min-h-[32px]"
                          title="Collapse / expand every fee head"
                        >
                          {allFeeItems.length > 0 && (() => {
                            const groups = currentMonthItems.reduce<Record<string, true>>((acc, i) => { acc[i.fee_head_name] = true; return acc; }, {});
                            const keys = Object.keys(groups);
                            return keys.length > 0 && keys.every(k => collapsedHeadCards.has(k)) ? '👁️ Expand Heads' : '🙈 Collapse Heads';
                          })()}
                        </button>
                      )}
                      {!collapsedSections.has('feeHeadsMonths') && (
                        <button
                          onClick={() => { setDeleteMode(v => !v); setDeleteSel(new Set()); }}
                          className={`text-[11px] font-bold px-3.5 py-1.5 rounded-xl transition-all min-h-[32px] border ${deleteMode ? 'text-white bg-rose-500 border-rose-500 hover:bg-rose-600' : 'text-rose-600 bg-rose-50 border-rose-200 hover:bg-rose-100'}`}
                          title="Tick gareko fee charges select garera delete garne"
                        >
                          {deleteMode ? '✕ Cancel Delete' : '🗑 Delete…'}
                        </button>
                      )}
                      </div>
                    </div>
                    {!collapsedSections.has('feeHeadsMonths') && deleteMode && (
                      <div className="px-5 py-2.5 bg-rose-50/70 border-b border-rose-100 flex items-center gap-3">
                        <span className="text-[11px] font-extrabold text-rose-700">
                          {deleteSel.size === 0
                            ? 'Delete garna charges tick gara (unpaid billed matra; paid / unbilled delete hudaina)'
                            : `${deleteSel.size} selected`}
                        </span>
                        <span className="flex-1" />
                        {deleteSel.size > 0 && (
                          <button onClick={() => setDeleteSel(new Set())} className="text-[11px] font-extrabold text-rose-600 hover:text-rose-700 hover:underline">Clear</button>
                        )}
                        <button
                          onClick={handleDeleteSelected}
                          disabled={deleteSel.size === 0 || deleting}
                          className="text-[11px] font-extrabold text-white bg-gradient-to-r from-rose-500 to-red-500 hover:from-rose-600 hover:to-red-600 px-4 py-1.5 rounded-xl transition disabled:opacity-50 min-h-[32px] shadow-sm shadow-rose-200"
                        >
                          {deleting ? 'Deleting…' : `Delete Selected${deleteSel.size > 0 ? ` (${deleteSel.size})` : ''}`}
                        </button>
                      </div>
                    )}
                    {!collapsedSections.has('feeHeadsMonths') && (
                    <div className="p-3 sm:p-4">
                    {currentMonthItems.length === 0 ? (
                      <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                        <svg className="w-10 h-10 mx-auto mb-2 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5m6 4.125l2.25 2.25m0 0l2.25 2.25M12 13.875l2.25-2.25M12 13.875l-2.25 2.25M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" /></svg>
                        <p className="font-semibold text-sm">No fee items found</p>
                      </div>
                     ) : (
                        <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
                         {examMonths.length === 0 && studentFeeStructures.some(fs => fs.fee_head_condition === 'exam') && (
                           <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-3">
                             <p className="text-xs font-semibold text-amber-700">⚠ No exam months configured</p>
                             <p className="text-[10px] text-amber-600 mt-1">Exam fees will not appear until exam months are set in the Examination module for the current academic year.</p>
                           </div>
                         )}
                          {(() => {
                           const feeHeadGroups = currentMonthItems.reduce<Record<string, FeeLine[]>>((acc, item) => {
                            const key = item.fee_head_name;
                            if (!acc[key]) acc[key] = [];
                            acc[key].push(item);
                            return acc;
                          }, {});
                           return Object.entries(feeHeadGroups).map(([headName, headItems]) => {
                                const headTotal = headItems.reduce((s, i) => s + i.amount, 0);
                                const headPaid = headItems.reduce((s, i) => s + i.paid, 0);
                              const headAllNotIncluded = headItems.every(i => i.amount <= 0 && i.paid <= 0);
                               const headDue = headItems.filter(i => !(i.amount <= 0 && i.paid <= 0)).reduce((s, i) => s + i.due, 0);
                               const selectableItems = headItems.filter(i => i.due > 0 && !(i.amount <= 0 && i.paid <= 0));
                               const headAllSel = selectableItems.length > 0 && selectableItems.every(i => i.selected);
                              const headSomeSel = selectableItems.some(i => i.selected);
                              const itemFreq = headItems[0]?.fee_head_frequency || 'monthly';
                              const itemCondition = headItems[0]?.fee_head_condition || '';
                              const isSpecialCondition = ['exam', 'transport', 'computer_lab', 'library', 'late_fee'].includes(itemCondition);
                              const freqBadge = getFrequencyBadge(itemFreq);
                              const conditionBadge = getConditionBadge(itemCondition);
                              const badge = isSpecialCondition ? conditionBadge : freqBadge;
                            return (
                                <div key={headName} className={`border rounded-xl overflow-hidden transition-all bg-white ${deleteMode ? (headItems.some(i => deleteSel.has(deleteKey(i.fee_head_id, i.month, i.invoice_id))) ? 'border-red-300 shadow-md' : 'border-slate-200 shadow-sm') : headSomeSel ? 'border-sky-300 shadow-md' : 'border-slate-200 shadow-sm' }`}>
                                  {/* Fee Head Header */}
                                  <div className={`flex items-center gap-2 px-3 py-2.5 cursor-pointer transition-colors ${deleteMode ? 'bg-rose-50/50 hover:bg-rose-50' : headSomeSel ? 'bg-gradient-to-r from-sky-50 to-indigo-50' : 'bg-slate-50/70 hover:bg-sky-50/60' }`}
                                    onClick={() => {
                                      if (deleteMode) {
                                        const delItems = headItems.filter(isDeletableItem);
                                        const keys = delItems.map(i => deleteKey(i.fee_head_id, i.month, i.invoice_id));
                                        const allOn = keys.length > 0 && keys.every(k => deleteSel.has(k));
                                        setDeleteSel(prev => {
                                          const next = new Set(prev);
                                          if (allOn) keys.forEach(k => next.delete(k));
                                          else keys.forEach(k => next.add(k));
                                          return next;
                                        });
                                      } else {
                                        toggleFeeHeadAll(headName);
                                      }
                                    }}>
                                    {(() => {
                                      if (deleteMode) {
                                        const dk = headItems.filter(isDeletableItem).map(i => deleteKey(i.fee_head_id, i.month, i.invoice_id));
                                        const allOn = dk.length > 0 && dk.every(k => deleteSel.has(k));
                                        const someOn = dk.some(k => deleteSel.has(k));
                                        return (
                                          <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all shrink-0 ${allOn ? 'bg-red-500 border-red-500' : someOn ? 'bg-red-200 border-red-400' : 'border-slate-300 bg-white'}`}>
                                            {allOn && <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>}
                                            {someOn && !allOn && <div className="w-2 h-2 bg-red-600 rounded-sm" />}
                                          </div>
                                        );
                                      }
                                      return (
                                      <div className={`w-4 h-4 rounded-lg border flex items-center justify-center transition-all shrink-0 ${headAllSel ? 'bg-gradient-to-br from-sky-500 to-indigo-500 border-transparent' : headSomeSel ? 'bg-sky-200 border-sky-400' : 'border-slate-300 bg-white' }`}>
                                        {headAllSel && <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>}
                                        {headSomeSel && !headAllSel && <div className="w-2 h-2 bg-sky-600 rounded-sm" />}
                                      </div>
                                      );
                                    })()}
                                    <span className="text-sm">📌</span>
                                    <span className="font-bold text-slate-800 text-[11px]">{headName}</span>
                                    <span className={`text-[8px] font-bold px-2 py-0.5 rounded-full ${freqBadge.color}`}>{freqBadge.label}</span>
                                    {headItems.some(i => isPreviousDueItem(i)) && <span className="text-[8px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-600 border border-rose-200" title="Previous month dues are optional — select only what this payment should cover">prev due (optional)</span>}
                                    <span className="text-[9px] text-slate-400 bg-white px-2 py-0.5 rounded-full border border-slate-200">{headItems.filter(i => i.due > 0 && !(i.amount <= 0 && i.paid <= 0)).length} due</span>
                                   <span className="flex-1" />
                                    {headPaid > 0 && <span className="text-[10px] text-emerald-600 font-semibold">Paid: Rs. {headPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>}
                                   {headDue > 0 && <span className="text-[10px] font-bold text-red-600">Due: Rs. {headDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>}
                                   {!headAllNotIncluded && headDue <= 0 && <span className="text-[10px] font-bold text-emerald-600">✓ Paid</span>}
                                   {headAllNotIncluded && <span className="text-[10px] font-bold text-slate-400">Not Included</span>}
                                   <button
                                     type="button"
                                     onClick={(e) => { e.stopPropagation(); toggleSetKey(setCollapsedHeadCards, headName); }}
                                     className="px-1.5 py-1 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-[12px] transition shadow-sm shrink-0"
                                     title={collapsedHeadCards.has(headName) ? 'Show months' : 'Hide months'}
                                   >
                                     {collapsedHeadCards.has(headName) ? '👁️' : '🙈'}
                                   </button>
                                 </div>
                                    {/* Month Grid */}
                                  {!collapsedHeadCards.has(headName) && (
                                  <div className="border-t border-slate-100 p-2.5 sm:p-3 bg-white">
                                     <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2">
                                            {headItems.map((item, mIdx) => {
                                             const itemMonth = (item.month || '').trim();
                                             const status = getItemStatus(item);
                                              const isRefunded = status === 'refunded';
                                              const isPaid = status === 'paid';
                                              const isFuture = status === 'future';
                                              const isPartial = status === 'partial';
                                              const isNotIncluded = status === 'not_included';
                                              const isSelected = item.selected && !isPaid && !isNotIncluded && !isRefunded;
                                             const isPrevDue = !deleteMode && !isPaid && !isNotIncluded && isPreviousDueItem(item);
                                             const currentMonthForBadge = remainingMonthName ? getMonthIndex(remainingMonthName) : bsMonthIdx + 1;
                                             const isCur = getMonthIndex(itemMonth) === currentMonthForBadge && !isPaid && !isFuture;
                                             // Delete mode: red checkboxes, only unpaid billed rows tickable
                                             const delKey = deleteKey(item.fee_head_id, item.month, item.invoice_id);
                                             const delChecked = deleteSel.has(delKey);
                                             const delBlocked = !isDeletableItem(item);
                                              const badge = deleteMode
                                                ? (delBlocked
                                                  ? { label: item.invoice_id === 0 ? 'NO INVOICE' : 'PAID — LOCKED', cls: 'bg-slate-100 text-slate-400' }
                                                  : delChecked
                                                  ? { label: 'DELETE ✓', cls: 'bg-red-500 text-white' }
                                                  : { label: 'TICK TO DELETE', cls: 'bg-red-100 text-red-600' })
                                                : isRefunded
                                                ? { label: 'REFUNDED', cls: 'bg-violet-100 text-violet-600' }
                                                : isNotIncluded
                                               ? { label: 'NOT INCLUDED', cls: 'bg-slate-100 text-slate-400' }
                                               : isPaid
                                               ? { label: 'PAID', cls: 'bg-emerald-100 text-emerald-600' }
                                               : isPrevDue
                                               ? { label: isSelected ? 'PREV ✓' : 'PREV DUE', cls: isSelected ? 'bg-sky-100 text-sky-800' : 'bg-rose-100 text-rose-600' }
                                               : isSelected && isFuture
                                               ? { label: 'ADVANCE', cls: 'bg-sky-100 text-sky-800' }
                                               : isFuture
                                               ? { label: 'FUTURE', cls: 'bg-slate-100 text-slate-500' }
                                               : isPartial
                                               ? { label: 'PARTIAL', cls: 'bg-amber-100 text-amber-700' }
                                               : isSelected
                                               ? { label: 'SELECTED', cls: 'bg-sky-100 text-sky-800' }
                                               : isCur
                                               ? { label: 'CUR', cls: 'bg-gradient-to-r from-teal-600 to-teal-700 text-white' }
                                               : { label: 'DUE', cls: 'bg-red-100 text-red-600' };
                                             if (deleteMode) {
                                               return (
                                                 <button key={`${item.fee_head_id}-${item.month}-${mIdx}`} type="button"
                                                   disabled={delBlocked}
                                                   title={delBlocked ? (item.invoice_id === 0 ? 'Not billed yet — nothing to delete' : 'Paid item — reverse payment first') : 'Tick to mark for delete'}
                                                   onClick={() => toggleDeleteItem(item)}
                                                   className={`relative p-3 rounded-lg border-2 text-center transition-all min-h-[52px] ${delBlocked ? 'bg-slate-50 border-slate-200 cursor-not-allowed opacity-50' : delChecked ? 'bg-gradient-to-br from-red-50 to-rose-50 border-red-400 shadow-md ring-2 ring-red-200 cursor-pointer' : 'bg-white border-slate-200 hover:border-red-300 cursor-pointer'}`}>
                                                   <div className="flex items-center justify-between mb-1">
                                                     <span className={`text-[7px] font-bold px-1 py-0.5 rounded ${badge.cls}`}>{badge.label}</span>
                                                     <div className={`w-4 h-4 rounded flex items-center justify-center transition-all shrink-0 ${delChecked ? 'bg-red-500' : 'border-2 border-slate-300 bg-white'}`}>
                                                       {delChecked && <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>}
                                                     </div>
                                                   </div>
                                                   <p className="text-[10px] font-bold text-slate-700">{itemMonth || `Item ${mIdx + 1}`}{item.exam_label ? ` (${item.exam_label})` : ''}</p>
                                                   <p className="text-[11px] font-bold mt-0.5 text-slate-700">Rs. {item.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                   {!delBlocked && <p className="text-[8px] text-red-500 mt-0.5">Due: Rs. {item.due.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>}
                                                 </button>
                                               );
                                             }
                                             return (
                                               <button key={`${item.fee_head_id}-${item.month}-${mIdx}`} type="button"
                                                disabled={isPaid || isNotIncluded || isRefunded}
                                                title={isRefunded ? 'This fee was refunded' : isPrevDue ? 'Previous month due — optional: click to include in this payment' : undefined}
                                                onClick={() => toggleItem(headName, itemMonth)}
                                                className={`relative p-3 rounded-2xl border-2 text-center transition-all min-h-[52px] ${isRefunded ? 'bg-violet-50 border-violet-200 cursor-not-allowed opacity-60' : isNotIncluded ? 'bg-slate-50 border-slate-200 cursor-not-allowed opacity-50' : isPaid ? 'bg-emerald-50 border-emerald-200 cursor-not-allowed opacity-60' : isPrevDue && !isSelected ? 'bg-gradient-to-br from-rose-50 to-amber-50 border-rose-200 hover:border-sky-300 cursor-pointer' : isSelected ? 'bg-gradient-to-br from-sky-50 to-indigo-50 border-sky-400 shadow-md ring-2 ring-sky-200 cursor-pointer' : isFuture ? 'bg-slate-50 border-slate-200 cursor-pointer opacity-70' : 'bg-white border-slate-200 hover:border-sky-300 cursor-pointer' }`}>
                                                <div className="flex items-center justify-between mb-1">
                                                  <span className={`text-[7px] font-bold px-1 py-0.5 rounded ${badge.cls}`}>{badge.label}</span>
                                                  <div className={`w-4 h-4 rounded-lg flex items-center justify-center transition-all shrink-0 ${isPaid ? 'bg-emerald-500' : isRefunded ? 'bg-violet-400' : isSelected ? 'bg-gradient-to-br from-sky-500 to-indigo-500' : 'border-2 border-slate-300 bg-white' }`}>
                                                    {(isPaid || isSelected || isRefunded) && <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>}
                                                  </div>
                                                </div>
                                                 <p className={`text-[10px] font-bold ${isRefunded ? 'text-violet-500' : isNotIncluded ? 'text-slate-400' : isSelected ? 'text-sky-800' : isFuture ? 'text-slate-500' : isPaid ? 'text-emerald-700' : 'text-slate-700' }`}>{itemMonth || `Item ${mIdx + 1}`}{item.exam_label ? ` (${item.exam_label})` : ''}</p>
                                                 <p className={`text-[11px] font-bold mt-0.5 ${isRefunded ? 'text-violet-500' : isNotIncluded ? 'text-slate-400' : isSelected ? 'text-sky-800' : isFuture ? 'text-slate-500' : isPaid ? 'text-emerald-600' : 'text-slate-700' }`}>Rs. {item.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                                {isRefunded && <p className="text-[8px] text-violet-400 mt-0.5">Refunded</p>}
                                                {isNotIncluded && <p className="text-[8px] text-slate-400 mt-0.5">Not configured</p>}
                                               {isFuture && !isSelected && <p className="text-[8px] text-slate-400 mt-0.5">Upcoming</p>}
                                               {isFuture && isSelected && <p className="text-[8px] text-[#0284C7] mt-0.5">Advance payment</p>}
                                               {!isFuture && !isPaid && !isNotIncluded && item.paid > 0 && <p className="text-[8px] text-amber-600 mt-0.5">Rs. {item.paid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} paid</p>}
                                                {!isFuture && !isPaid && !isNotIncluded && item.due > 0 && <p className="text-[8px] text-red-500 mt-0.5">Due: Rs. {item.due.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>}
                                                {isPrevDue && !isSelected && <p className="text-[8px] font-bold text-rose-500 mt-0.5">Click to include</p>}
                                              {!isFuture && !isPaid && !isNotIncluded && item.invoice_id === 0 && <p className="text-[8px] text-slate-400 mt-0.5">No invoice</p>}
                                           </button>
                                         );
                                       })}
                                   </div>
                                 </div>
                                 )}
                               </div>
                             );
                           });
                          })()}
                        </div>
                      )}
                      {/* Advance PAID record (future months already paid) — answers
                          "future ko fee tireko record kata?" This list was previously
                          invisible because paid future items are in neither
                          currentMonthItems nor futureMonthItems. */}
                      {!collapsedSections.has('feeHeadsMonths') && futurePaidItems.length > 0 && (
                        <div className="p-3 sm:p-4 pt-0">
                          <div className="border border-emerald-200 rounded-xl overflow-hidden bg-emerald-50/40">
                            <div className="flex items-center gap-2 px-3 py-2.5">
                              <span className="text-[8px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200">ADVANCE PAID ✓</span>
                              <span className="text-[11px] font-bold text-emerald-700">
                                {(() => {
                                  const ms = [...new Set(futurePaidItems.map(i => (i.month || '').trim()))].sort((a, b) => (getMonthIndex(a) || 99) - (getMonthIndex(b) || 99));
                                  return ms.length > 1 ? `${ms[0]} – ${ms[ms.length - 1]} (${ms.length} months)` : (ms[0] || 'Future');
                                })()} · {futurePaidItems.length} charges paid in advance
                              </span>
                              <span className="text-[10px] font-bold text-emerald-600 ml-auto">Rs. {futurePaidTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            </div>
                            <div className="border-t border-emerald-100 p-2.5 bg-white">
                              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2">
                                {futurePaidItems.map((item, mIdx) => (
                                  <div key={`advpaid-${item.fee_head_id}-${item.month}-${mIdx}`}
                                    className="relative p-3 rounded-lg border-2 text-center bg-emerald-50 border-emerald-200 opacity-90">
                                    <div className="flex items-center justify-between mb-1">
                                      <span className="text-[7px] font-bold px-1 py-0.5 rounded bg-emerald-100 text-emerald-700">PAID ✓</span>
                                      <div className="w-4 h-4 rounded flex items-center justify-center bg-emerald-500 shrink-0">
                                        <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>
                                      </div>
                                    </div>
                                    <p className="text-[10px] font-bold text-emerald-700">{item.fee_head_name}</p>
                                    <p className="text-[10px] font-bold text-emerald-700">{(item.month || '').trim()}</p>
                                    <p className="text-[11px] font-bold mt-0.5 text-emerald-600">Rs. {Number(item.paid || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} paid</p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                      {/* Advance always visible (even if current months all paid) */}
                      {!collapsedSections.has('feeHeadsMonths') && futureMonthItems.length > 0 && (
                        <div className="p-3 sm:p-4 pt-0">
                          <div className="border border-sky-200 rounded-xl overflow-hidden bg-sky-50/40">
                            <div className="flex items-center gap-2 px-3 py-2.5 cursor-pointer" onClick={() => toggleSection('advanceMonths2')}>
                              <span className="text-[8px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200">ADVANCE PAYMENT</span>
                              <span className="text-[11px] font-bold text-sky-800">
                                {(() => {
                                  const ms = [...new Set(futureMonthItems.map(i => (i.month || '').trim()))].sort((a, b) => (getMonthIndex(a) || 99) - (getMonthIndex(b) || 99));
                                  return ms.length > 1 ? `${ms[0]} – ${ms[ms.length - 1]} (${ms.length} months)` : (ms[0] || 'Future');
                                })()} · {futureMonthItems.length} charges
                              </span>
                              <span className="text-[10px] font-bold text-sky-800 ml-auto">Rs. {advanceDuesTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                              <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); toggleAdvanceAll(); }}
                                className="text-[10px] font-bold text-white bg-sky-500 hover:bg-indigo-600 px-2.5 py-1 rounded-lg transition"
                              >
                                {futureMonthItems.every(i => i.selected) ? 'Clear' : 'Select All'}
                              </button>
                              <span className="text-[12px]">{collapsedSections.has('advanceMonths2') ? '👁️' : '🙈'}</span>
                            </div>
                            {!collapsedSections.has('advanceMonths2') && (
                              <div className="border-t border-indigo-100 p-2.5 bg-white">
                                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2">
                                  {futureMonthItems.map((item, mIdx) => {
                                    const advDelKey = deleteKey(item.fee_head_id, item.month, item.invoice_id);
                                    const advDelChecked = deleteSel.has(advDelKey);
                                    const advDelBlocked = !isDeletableItem(item);
                                    if (deleteMode) {
                                      return (
                                      <button key={`adv2-${item.fee_head_id}-${item.month}-${mIdx}`} type="button"
                                        disabled={advDelBlocked}
                                        title={advDelBlocked ? (item.invoice_id === 0 ? 'Not billed yet' : 'Paid item — cannot delete') : 'Tick to mark for delete'}
                                        onClick={() => toggleDeleteItem(item)}
                                        className={`relative p-3 rounded-lg border-2 text-center transition-all min-h-[52px] ${advDelBlocked ? 'bg-slate-50 border-slate-200 opacity-50 cursor-not-allowed' : advDelChecked ? 'bg-gradient-to-br from-red-50 to-rose-50 border-red-400 shadow-md ring-2 ring-red-200' : 'bg-slate-50 border-slate-200 hover:border-red-300 opacity-80'}`}>
                                        <div className="flex items-center justify-between mb-1">
                                          <span className={`text-[7px] font-bold px-1 py-0.5 rounded ${advDelChecked ? 'bg-red-500 text-white' : 'bg-red-100 text-red-600'}`}>{advDelChecked ? 'DELETE ✓' : 'TICK TO DELETE'}</span>
                                          <div className={`w-4 h-4 rounded flex items-center justify-center transition-all shrink-0 ${advDelChecked ? 'bg-red-500' : 'border-2 border-slate-300 bg-white'}`}>
                                            {advDelChecked && <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>}
                                          </div>
                                        </div>
                                        <p className="text-[10px] font-bold text-slate-500">{item.fee_head_name}</p>
                                        <p className="text-[10px] font-bold text-slate-600">{(item.month || '').trim()}</p>
                                        <p className="text-[11px] font-bold mt-0.5 text-slate-600">Rs. {Number(item.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                      </button>
                                      );
                                    }
                                    return (
                                    <button key={`adv2-${item.fee_head_id}-${item.month}-${mIdx}`} type="button"
                                      onClick={() => toggleAdvanceItem(item.fee_head_name, item.month)}
                                      className={`relative p-3 rounded-2xl border-2 text-center transition-all min-h-[52px] ${item.selected ? 'bg-gradient-to-br from-sky-50 to-indigo-50 border-sky-400 shadow-md ring-2 ring-sky-200' : 'bg-slate-50 border-slate-200 hover:border-sky-300 opacity-80'}`}>
                                        <div className="flex items-center justify-between mb-1">
                                          <span className={`text-[7px] font-bold px-1 py-0.5 rounded ${item.selected ? 'bg-sky-100 text-sky-800' : 'bg-slate-100 text-slate-500'}`}>{item.selected ? 'ADVANCE ✓' : 'FUTURE'}</span>
                                          <div className={`w-4 h-4 rounded-lg flex items-center justify-center transition-all shrink-0 ${item.selected ? 'bg-gradient-to-br from-sky-500 to-indigo-500' : 'border-2 border-slate-300 bg-white'}`}>
                                            {item.selected && <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>}
                                          </div>
                                        </div>
                                        <p className="text-[10px] font-bold text-slate-500">{item.fee_head_name}</p>
                                        <p className="text-[10px] font-bold text-slate-600">{(item.month || '').trim()}</p>
                                        <p className="text-[11px] font-bold mt-0.5 text-slate-600">Rs. {Number(item.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                      )}
                  </Panel>

                    {/* Pending Dues */}
                   {pendingDues > 0 && (() => {
                      const curMonthName = remainingMonthName || BS_MONTHS_ENGLISH[bsMonthIdx];
                     const curMonthIdx = remainingMonthName ? getMonthIndex(remainingMonthName) - 1 : bsMonthIdx;
                     const prevDues: Record<string, number> = {};
                     let curDue = 0;
                      for (const item of currentMonthItems) {
                        if (item.due <= 0) continue;
                        const mIdx0 = getMonthIndex(item.month) - 1;
                        if (mIdx0 >= 0 && mIdx0 < curMonthIdx) { prevDues[item.month] = (prevDues[item.month] || 0) + item.due; }
                        else if (mIdx0 === curMonthIdx) { curDue += item.due; }
                      }
                     const prevMonths = Object.keys(prevDues).sort((a, b) => getMonthIndex(a) - getMonthIndex(b));
                    const prevTotal = Object.values(prevDues).reduce((s, v) => s + v, 0);
                     return (
                        <div className="bg-gradient-to-r from-amber-400 to-orange-500 rounded-2xl shadow-md shadow-amber-200 border border-amber-400/40 py-3 px-4 text-white relative overflow-hidden">
                          <div className="absolute -top-6 -right-6 w-20 h-20 bg-white/10 rounded-full blur-xl pointer-events-none" />
                          <div className="relative flex items-center justify-between">
                            <span className="text-xs font-bold flex items-center gap-1.5">⚠️ Pending Dues</span>
                            <div className="flex items-center gap-2">
                            <span className="text-base font-extrabold text-white drop-shadow-sm">NPR {pendingDues.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            <button onClick={() => toggleSection('pendingDues')} className="px-1.5 py-0.5 bg-white/20 hover:bg-white/30 rounded-lg text-[12px] transition" title={collapsedSections.has('pendingDues') ? 'Show' : 'Hide'}>
                              {collapsedSections.has('pendingDues') ? '👁️' : '🙈'}
                            </button>
                            </div>
                         </div>
                         {!collapsedSections.has('pendingDues') && (
                         <>
                         {prevTotal > 0 && (
                          <div className="flex items-center gap-1.5 text-[10px] mt-1.5">
                            <span className="px-2 py-0.5 rounded bg-white/20 text-white font-bold">Previous</span>
                            <span className="text-white/90 font-semibold">{prevMonths.join(', ')}: Rs. {prevTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          </div>
                        )}
                         {curDue > 0 && (
                           <div className="flex items-center gap-1.5 text-[10px] mt-1">
                             <span className="px-2 py-0.5 rounded bg-white/20 text-white font-bold">Current</span>
                             <span className="text-white/90 font-semibold">{curMonthName}: Rs. {curDue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                           </div>
                         )}
                         </>
                         )}
                       </div>
                    );
                  })()}

                    {/* Transaction History */}
                    {paymentHistory.length > 0 && (
                      <Panel className="p-5">
                        <SectionTitle
                          emoji="🕒"
                          title="Recent Payments"
                          right={
                            <button onClick={() => toggleSection('recentPayments')} className={eyeBtn} title={collapsedSections.has('recentPayments') ? 'Show' : 'Hide'}>
                              {collapsedSections.has('recentPayments') ? '👁️' : '🙈'}
                            </button>
                          }
                        />
                        {!collapsedSections.has('recentPayments') && (() => {
                          // Reversed payments stay visible (greyed + "Reversed"
                          // badge) — hiding them entirely left an empty panel and
                          // the family could not see that a payment had been made
                          // and undone. They still count nowhere: totals come from
                          // active payments only (see "Previously Paid" above).
                          const active = paymentHistory.filter((p: any) => p.status !== 'Reversed' && !p.is_reversed);
                          const reversed = paymentHistory.filter((p: any) => p.status === 'Reversed' || p.is_reversed);
                          if (active.length === 0 && reversed.length === 0) return null;
                          return (
                            <div className="space-y-2 mt-3">
                              {active.map((p: any, i: number) => (
                                <PaymentHistoryRow key={p.id || i} payment={p} getModeLabel={getModeLabel} onDelete={handleDeletePayment} onPrint={printPaymentReceipt} />
                              ))}
                              {reversed.length > 0 && (
                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider pt-1">↩ Reversed (money not collected)</p>
                              )}
                              <div className={active.length > 0 ? 'opacity-60 grayscale saturate-50 space-y-2' : 'space-y-2'}>
                                {reversed.map((p: any, i: number) => (
                                  <PaymentHistoryRow key={p.id || `r${i}`} payment={p} getModeLabel={getModeLabel} onDelete={handleDeletePayment} onPrint={printPaymentReceipt} />
                                ))}
                              </div>
                            </div>
                          );
                        })()}
                     </Panel>
                    )}
              </div>


                {/* RIGHT: Payment (5 cols) */}
                <div className="lg:col-span-5 min-w-0">
                  <Panel className="lg:sticky lg:top-4">
                    <div className="px-4 py-3.5 border-b border-slate-100/80 bg-gradient-to-r from-sky-50/70 to-indigo-50/50">
                      <SectionTitle emoji="💳" title="Payment" sub="Process fee payment" />
                    </div>

                    {/* Summary */}
                    <div className="space-y-2.5 mb-4 px-5 pt-4">
                      {carryForwardDues.length > 0 && (
                        <div className="bg-gradient-to-r from-amber-50 to-orange-50 rounded-2xl p-3.5 border border-amber-200 relative overflow-hidden">
                          <div className="absolute -top-4 -right-4 w-16 h-16 bg-amber-100/50 rounded-full blur-xl" />
                          <div className="relative flex items-center justify-between mb-2">
                              <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider">Previous Session Dues</span>
                              <span className="text-[9px] font-bold text-amber-600 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200 whitespace-nowrap">Carried Forward</span>
                            </div>
                          <div className="relative space-y-1">
                            {carryForwardDues.map((cf: any, idx: number) => (
                              <div key={idx} className="flex items-center justify-between text-[10px]">
                                <span className="text-amber-800 font-medium">{cf.fee_head}{cf.month ? ` (${cf.month})` : ''}</span>
                                <span className="font-bold text-amber-700">Rs. {cf.remaining_due.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                              </div>
                            ))}
                          </div>
                          <div className="relative flex items-center justify-between mt-2 pt-2 border-t border-amber-200">
                            <span className="text-[10px] font-bold text-amber-700">Total Previous Due</span>
                            <span className="text-sm font-bold text-amber-800">Rs. {carryForwardTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          </div>
                        </div>
                      )}
                      {outstandingData?.total_due > 0 && (
                        <NoticeBar tone="amber" emoji="💰">
                          <div className="flex w-full items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider">Total Due (Baisakh – {outstandingData.current_month})</span>
                            <span className="text-sm font-extrabold text-amber-700">Rs. {outstandingData.total_due.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          </div>
                        </NoticeBar>
                      )}
                      {prevDueItems.length > 0 && (() => {
                        const prevGrouped = groupFeeLines(prevDueItems);
                        const prevAvailableTotal = prevDueItems.reduce((s, i) => s + Number(i.due || 0), 0);
                        return (
                          <div className="bg-gradient-to-r from-rose-50 to-orange-50 rounded-2xl p-3 border border-rose-200 relative overflow-hidden">
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-[10px] font-bold text-rose-600 uppercase tracking-wider">Previous Outstanding Dues</span>
                              <Badge tone="rose">Optional — select to pay</Badge>
                            </div>
                            {remainingMonthName && (
                              <p className="text-[9px] text-red-500/80 font-medium mb-1">
                                Baisakh – {BS_MONTHS_ENGLISH[Math.max(0, getMonthIndex(remainingMonthName) - 2)]} samma ko baki · unselected dues remain payable
                              </p>
                            )}
                            <div className="overflow-x-auto rounded-xl border border-rose-100 bg-white/80">
                            <table className="cute-table w-full text-[10px] mb-1 min-w-[300px] tabular-nums"><caption className="cute-caption">📋 Fee Collection</caption>
                              <thead className="bg-rose-50/60">
                                <tr>
                                  <Th className="px-2">Fee Head</Th>
                                  <Th className="px-2">Month</Th>
                                  <Th align="right" className="px-2">Net</Th>
                                  <Th align="right" className="px-2">Paid</Th>
                                  <Th align="right" className="px-2">Due</Th>
                                </tr>
                              </thead>
                              <tbody>
                                {prevGrouped.map((it, idx) => {
                                  const net = Number(it.amount || 0) - Number(it.discount || 0) + Number(it.fine || 0) - Number(it.fine_waived || 0);
                                  return (
                                    <Tr key={idx} theme={T}>
                                      <td className="py-2 px-2 text-rose-900 font-semibold whitespace-nowrap">{it.fee_head_name}</td>
                                      <td className="py-2 px-2 text-rose-700 font-medium whitespace-nowrap">{it.monthLabel}</td>
                                      <td className="py-2 px-2 text-right text-rose-800 font-mono whitespace-nowrap">{net.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                      <td className="py-2 px-2 text-right text-emerald-600 font-mono whitespace-nowrap">{Number(it.paid || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                      <td className="py-2 px-2 text-right font-extrabold text-rose-700 font-mono whitespace-nowrap">{Number(it.due || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                    </Tr>
                                  );
                                })}
                              </tbody>
                            </table>
                            </div>
                            <div className="flex items-center justify-between pt-2 mt-0.5 border-t border-rose-200">
                              <span className="text-[10px] font-bold text-rose-700">Previous Due Available</span>
                              <span className="text-sm font-extrabold text-rose-700">Rs. {prevAvailableTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            </div>
                          </div>
                        );
                      })()}
                      {(() => {
                        const curItems = selectedItems.filter(i => !isPreviousDueItem(i) && !isFutureMonthItem(i.month));
                        if (curItems.length === 0) return null;
                        const curGrouped = groupFeeLines(curItems);
                        const curBase = curItems.reduce((s, i) => s + Number(i.amount || 0), 0);
                        const curDisc = curItems.reduce((s, i) => s + Number(i.discount || 0), 0);
                        const curFine = curItems.reduce((s, i) => s + Number(i.fine || 0) - Number((i as any).fine_waived || 0), 0);
                        const curNet = curBase - curDisc + curFine;
                        return (
                          <Panel className="p-3">
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Current / Selected Charges</span>
                              <Badge tone="sky">{curGrouped.length} line{curGrouped.length > 1 ? 's' : ''} · {curItems.length} mos</Badge>
                            </div>
                            <div className="overflow-x-auto rounded-xl border border-slate-100 bg-white/80">
                            <table className="cute-table w-full text-[10px] min-w-[300px] tabular-nums"><caption className="cute-caption">📋 Fee Collection</caption>
                              <thead className="bg-sky-50/60">
                                <tr>
                                  <Th className="px-2">Fee Head</Th>
                                  <Th className="px-2">Month</Th>
                                  <Th align="right" className="px-2">Base</Th>
                                  <Th align="right" className="px-2">Disc.</Th>
                                  <Th align="right" className="px-2 hidden xl:table-cell">Fine</Th>
                                  <Th align="right" className="px-2">Net</Th>
                                </tr>
                              </thead>
                              <tbody>
                                {curGrouped.map((it, idx) => {
                                  const net = Number(it.amount || 0) - Number(it.discount || 0) + Number(it.fine || 0) - Number(it.fine_waived || 0);
                                  return (
                                    <Tr key={idx} theme={T}>
                                      <td className="py-2 px-2 text-slate-700 font-semibold whitespace-nowrap">{it.fee_head_name}</td>
                                      <td className="py-2 px-2 text-sky-700 font-semibold whitespace-nowrap">{it.monthLabel}</td>
                                      <td className="py-2 px-2 text-right text-slate-600 font-mono whitespace-nowrap">{Number(it.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                      <td className="py-2 px-2 text-right text-emerald-600 font-mono whitespace-nowrap">{Number(it.discount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                      <td className="py-2 px-2 text-right text-rose-500 font-mono whitespace-nowrap hidden xl:table-cell">{Number(it.fine || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                      <td className="py-2 px-2 text-right font-extrabold text-slate-800 font-mono whitespace-nowrap">{net.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                    </Tr>
                                  );
                                })}
                              </tbody>
                            </table>
                            </div>
                            <div className="flex items-center justify-between mt-1.5 pt-1.5 border-t border-slate-200">
                              <span className="text-[10px] font-bold text-slate-600">Current Charges Total (due)</span>
                              <span className="text-xs font-extrabold text-slate-800">Rs. {currentSelTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            </div>
                          </Panel>
                        );
                      })()}
                      {advanceSelItems.length > 0 && (() => {
                        const advGrouped = groupFeeLines(advanceSelItems);
                        return (
                          <Panel className="p-3 opacity-90">
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Advance (Future Months)</span>
                              <Badge tone="slate">{advGrouped.length} lines · dues ma count hundaina</Badge>
                            </div>
                            <div className="overflow-x-auto rounded-xl border border-slate-100 bg-white/80">
                            <table className="cute-table w-full text-[10px] min-w-[300px] tabular-nums"><caption className="cute-caption">📋 Fee Collection</caption>
                              <tbody>
                                {advGrouped.map((it, idx) => (
                                  <Tr key={idx} theme={T}>
                                    <td className="py-2 px-2 text-slate-500 font-semibold whitespace-nowrap">{it.fee_head_name}</td>
                                    <td className="py-2 px-2 text-slate-400 font-medium whitespace-nowrap">{it.monthLabel}</td>
                                    <td className="py-2 px-2 text-right font-extrabold text-slate-500 font-mono whitespace-nowrap">Rs. {Number(it.due || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                                  </Tr>
                                ))}
                              </tbody>
                            </table>
                            </div>
                          </Panel>
                        );
                      })()}
                      <div className="bg-gradient-to-r from-sky-50 to-indigo-50 rounded-2xl p-3.5 border border-sky-200 space-y-1.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-bold text-slate-600">Previous Due (selected)</span>
                          <span className="font-mono font-bold text-red-600">+ Rs. {prevDueSelectedTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-bold text-slate-600">Current Charges ({remainingMonthName || BS_MONTHS_ENGLISH[bsMonthIdx]})</span>
                          <span className="font-mono font-bold text-slate-800">+ Rs. {currentSelTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                        {advanceSelTotal > 0 && (
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-bold text-slate-400">Advance (Future)</span>
                            <span className="font-mono font-bold text-slate-500">+ Rs. {advanceSelTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          </div>
                        )}
                      </div>
                      {authBill && (
                        <div className="rounded-2xl border-2 border-sky-200 overflow-hidden shadow-sm">
                          <div className="bg-gradient-to-r from-sky-500 to-indigo-500 px-3.5 py-2">
                            <p className="text-[10px] font-bold text-sky-50 uppercase tracking-widest">Billing Summary — backend single source (consolidated bill)</p>
                          </div>
                          <div className="bg-white/90 px-3.5 py-2.5 space-y-1 text-[11px]">
                            {(authBill.fee_breakdown || []).map((r: any, i: number) => (
                              <div key={i} className="flex items-center justify-between">
                                <span className="font-semibold text-slate-600">{r.fee_head_name}</span>
                                <span className="font-mono font-bold text-slate-800">Rs. {Number(r.gross || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                              </div>
                            ))}
                            <div className="flex items-center justify-between border-t border-slate-100 pt-1">
                              <span className="font-bold text-slate-700">Gross Total (Baisakh–{authBill.current_month_name || remainingMonthName || BS_MONTHS_ENGLISH[bsMonthIdx]} only)</span>
                              <span className="font-mono font-bold text-slate-900">Rs. {Number(authBill.gross_fee || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-emerald-600">Less Discount</span>
                              <span className="font-mono font-bold text-emerald-600">- Rs. {Number(authBill.discount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-600">After Discount</span>
                              <span className="font-mono font-bold text-slate-800">Rs. {Number(authBill.after_discount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-rose-600">Add Fine</span>
                              <span className="font-mono font-bold text-rose-600">+ Rs. {Number(authBill.fine || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-600">Current Bill Total (billed net)</span>
                              <span className="font-mono font-bold text-slate-800">Rs. {Number(authBill.current_bill_total || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-600">Less Already Paid</span>
                              <span className="font-mono font-bold text-emerald-600">- Rs. {Number(authBill.session_paid || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            </div>
                            <div className="bg-sky-50/60 rounded-xl px-2.5 py-1.5 space-y-0.5 border border-sky-100">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-slate-500 text-[10px]">↳ Previous Due (past months + carry-forward)</span>
                                <span className="font-mono font-bold text-red-600">Rs. {Number(authBill.previous_due_total || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                              </div>
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-slate-500 text-[10px]">↳ Current Month ({authBill.current_month_name || remainingMonthName || BS_MONTHS_ENGLISH[bsMonthIdx]}) dues</span>
                                <span className="font-mono font-bold text-slate-700">Rs. {Number(authBill.current_month_due || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                              </div>
                              <div className="flex items-center justify-between border-t border-sky-200 pt-1 mt-1">
                                <span className="font-bold text-slate-600 text-[10px]">= Unpaid (previous + current)</span>
                                <span className="font-mono font-extrabold text-slate-800">Rs. {Number((authBill.unpaid_current ?? authBill.total_payable) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                              </div>
                            </div>
                            {Number(authBill.advance_balance || 0) > 0 && (
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-sky-700">Less Advance Balance</span>
                                <span className="font-mono font-bold text-sky-700">- Rs. {Number(authBill.advance_balance || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                              </div>
                            )}
                          </div>
                          <div className="bg-gradient-to-r from-sky-500 via-indigo-500 to-violet-500 px-3.5 py-3 text-center">
                            <p className="text-[10px] font-bold text-sky-50 uppercase tracking-widest">Total Payable</p>
                            <p className="text-2xl font-black text-white drop-shadow">NPR {Number(authBill.total_payable || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                            <p className="text-[10px] text-sky-50 mt-0.5">Payment Rs. {(Number(receivedAmount) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} → Remaining Due Rs. {Number(authBill.remaining_due || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                          </div>
                          {Number(authBill.future_excluded_total || 0) > 0 && (
                            <div className="bg-slate-50 px-3.5 py-1.5 text-[10px] text-slate-500 border-t border-slate-200">Future months excluded from this bill: Rs. {Number(authBill.future_excluded_total || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (advance only)</div>
                          )}
                        </div>
                      )}
                      {((feeCalculationData as any)?.waived || (billData as any)?.waived || []).length > 0 && (
                        <Panel className="p-3 opacity-95">
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Waived / Deleted Charges ({((feeCalculationData as any)?.waived || (billData as any)?.waived || []).length}) — bill ma count hundaina</span>
                          </div>
                          <div className="space-y-1">
                            {((feeCalculationData as any)?.waived || (billData as any)?.waived || []).map((w: any, i: number) => (
                              <div key={i} className="flex items-center gap-2 bg-white/80 rounded-xl px-2.5 py-1.5 border border-slate-100">
                                <div className="flex-1 min-w-0">
                                  <span className="text-[11px] font-bold text-slate-600">{w.fee_head_name}{w.month ? ` (${w.month})` : ''}</span>
                                  <span className="block text-[9px] text-slate-400">was Rs. {Number(w.waived_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} · {w.waived_at || ''}{w.reason ? ` · ${w.reason}` : ''}</span>
                                </div>
                                <button
                                  onClick={async () => {
                                    if (!selectedStudent || !currentYear?.id) return;
                                    if (!window.confirm(`Restore ${w.fee_head_name}${w.month ? ` (${w.month})` : ''}? Yo charge feri normal due jasto project/bill hunchha.`)) return;
                                    try {
                                      await invoices.restoreItems({ student_id: selectedStudent.id, academic_year: currentYear.id, items: [{ fee_head_id: w.fee_head_id, month: w.month || '' }] });
                                      toast.success('Charge restored');
                                      await selectStudent(selectedStudent, { goCollect: false });
                                    } catch (err: any) { toast.error(err?.response?.data?.detail || 'Restore failed'); }
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-bold transition-all shrink-0"
                                >
                                  ↩ Restore
                                </button>
                              </div>
                            ))}
                          </div>
                        </Panel>
                      )}
                      <div className="bg-gradient-to-r from-slate-50 to-white rounded-2xl p-3.5 flex items-center justify-between border border-slate-200">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Total Payable</span>
                        <span className="text-sm font-extrabold text-slate-900">Rs. {(authBill?.total_payable ?? outstandingData?.total_due ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="bg-gradient-to-br from-sky-50 to-indigo-50 rounded-2xl p-3.5 text-center border border-sky-100">
                          <p className="text-[9px] text-sky-500 font-bold uppercase mb-0.5">Selected</p>
                          <p className="text-sm font-extrabold text-slate-900">Rs. {totalSelected.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                        </div>
                        <div className="bg-gradient-to-br from-emerald-50 to-teal-50 rounded-2xl p-3.5 text-center border border-emerald-100">
                          <p className="text-[9px] text-emerald-500 font-bold uppercase mb-0.5">Discount</p>
                          <p className="text-sm font-extrabold text-emerald-600">- Rs. {discountAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                        </div>
                        {fineClamped > 0 && <div className="bg-gradient-to-br from-rose-50 to-amber-50 rounded-2xl p-3.5 text-center border border-rose-100 col-span-2">
                          <p className="text-[9px] text-rose-500 font-bold uppercase mb-0.5">Fine</p>
                          <p className="text-sm font-extrabold text-rose-600">+ Rs. {fineClamped.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                        </div>}
                        <div className={`rounded-2xl p-3.5 text-center col-span-2 shadow-lg ${paymentInputInvalid ? 'bg-gradient-to-r from-rose-500 to-red-500 shadow-rose-200' : 'bg-gradient-to-r from-sky-500 to-indigo-500 shadow-sky-200'}`}>
                          <p className="text-[9px] text-white/90 font-bold uppercase mb-0.5">Net Payable (cash to collect)</p>
                          <p className="text-lg font-extrabold text-white drop-shadow-sm">NPR {amountToCollect.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                        </div>
                        <div className={`rounded-2xl p-3 text-center col-span-2 border ${Math.max(amountToCollect - receivedAmount, 0) > 0 ? 'bg-gradient-to-r from-rose-50 to-amber-50 border-rose-200' : 'bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-200'}`}>
                          <p className="text-[9px] font-bold uppercase mb-0.5 text-slate-500">{remainingMonthName || BS_MONTHS_ENGLISH[bsMonthIdx]} Month Due After Payment</p>
                          <p className={`text-sm font-extrabold ${Math.max(amountToCollect - receivedAmount, 0) > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                            NPR {Math.max(amountToCollect - receivedAmount, 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            {advanceApplicable > 0 && <span className="text-sky-600"> (Advance applied: NPR {advanceApplicable.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})</span>}
                            {Math.max(receivedAmount - amountToCollect, 0) > 0 && <span className="text-emerald-600"> (New advance: NPR {Math.max(receivedAmount - amountToCollect, 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})</span>}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3 mb-3 px-4">
                      <NepaliDateField label="Date (BS)" value={dateBs} onChange={v => setDateBs(v)} onAdChange={v => setDateAd(v)} required />

                      <div>
                        <GroupLabel emoji="💳">Payment Method</GroupLabel>
                        <div className="grid grid-cols-3 gap-1.5">
                           {[['cash','💵 Cash'],['bank','🏦 Bank'],['esewa','📱 eSewa'],['khalti','📱 Khalti'],['fonepay','📱 FonePay'],['cheque','📄 Cheque']].map(([v,l]) => (
                            <button key={v} onClick={() => setPaymentMode(v)}
                              className={`px-2.5 py-2 text-[11px] font-bold rounded-xl border transition-all min-h-[38px] ${paymentMode === v ? 'border-sky-300 bg-gradient-to-br from-sky-50 to-indigo-50 text-sky-700 shadow-sm' : 'border-slate-200 text-slate-500 hover:border-sky-200 hover:text-sky-600 bg-white/70' }`}>{l}</button>
                          ))}
                        </div>
                      </div>

                      {paymentMode !== 'cash' && (
                        <Field label="Reference / Transaction ID" required
                          hint="Cheque no., bank ref or wallet transaction ID — kept on the receipt">
                          <input type="text" className={`${inp} text-xs min-h-[40px]`}
                            value={transactionId}
                            onChange={e => setTransactionId(e.target.value)}
                            placeholder="e.g. CHQ-1042 / TXN-98765" />
                        </Field>
                      )}

                      <div className="grid grid-cols-2 gap-2.5">
                        <Field label="Discount %" hint={`0–100% only · ${discountPctClamped}% of selected dues`}>
                          <input type="number" step="0.01" className={`${inp} text-xs min-h-[40px]`} value={discount || ''} onChange={e => {
                            const raw = Number(e.target.value);
                            if (!Number.isFinite(raw) || raw <= 0) { setDiscount(0); return; }
                            if (raw > 100) { toast.error('Discount % cannot exceed 100%'); setDiscount(100); return; }
                            // Keep two decimals: 7.5% used to be silently rounded
                            // to 8%, changing the concession by a whole rupee.
                            setDiscount(Math.round(raw * 100) / 100);
                          }} min={0} max={100} placeholder="0 (max 100%)" />
                          {scholarshipHint && (
                            <div className="mt-1.5 flex items-center justify-between gap-2 rounded-xl border border-violet-100 bg-violet-50/70 px-2.5 py-1.5">
                              <span className="text-[9px] font-bold text-violet-700 uppercase">🎓 {scholarshipHint} — already on the charges</span>
                            </div>
                          )}
                        </Field>
                        <Field
                          label="Discount Rs. (fixed)"
                          hint={`Max billable: Rs. ${billableForFixed.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${fixedExceedsBillable ? ' — exceeds total fee!' : ''}`}
                        >
                          <input type="number" step="1" className={`${inp} text-xs min-h-[40px] ${fixedExceedsBillable ? '!border-rose-300 focus:!ring-rose-400/40' : ''}`} value={fixedDiscount || ''} onChange={e => setFixedDiscount(Math.max(0, Math.round(Number(e.target.value) || 0)))} min={0} placeholder="0" />
                          {discountPctAmt > 0 || fixedDiscountClamped > 0 ? (
                            <div className="mt-1.5 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5">
                              <span className="text-[9px] font-bold text-emerald-700 uppercase">Discount payo</span>
                              <span className="text-[10px] font-bold text-emerald-700">- Rs. {discountAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{discountPctClamped > 0 && fixedDiscountClamped > 0 ? ` (${discountPctClamped}% = ${discountPctAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + Rs. ${fixedDiscountClamped.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})` : ''}</span>
                            </div>
                          ) : null}
                        </Field>
                      </div>
                      <Field label="Fine (Rs.)" hint="Fine has no upper limit · attaches to the monthly line">
                          <input type="number" step="1" className={`${inp} text-xs min-h-[40px]`} value={fine || ''} onChange={e => setFine(Math.max(0, Math.round(Number(e.target.value) || 0)))} min={0} placeholder="0 (any amount ≥ 0)" />
                        {fineClamped > 0 && (
                          <div className="mt-1.5 flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5">
                            <span className="text-[9px] font-bold text-rose-700 uppercase">Fine lagyo</span>
                            <span className="text-[10px] font-bold text-rose-700">+ Rs. {fineClamped.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          </div>
                        )}
                      </Field>
                      <Field label="Received (NPR)" required>
                        <input type="number" step="1" className={`${inp} text-xs font-extrabold min-h-[40px]`}
                          value={receivedAmount || ''} min={0}
                          onChange={e => {
                            setReceivedTouched(true);
                            setReceivedAmount(Math.max(0, Number(e.target.value) || 0));
                          }} />
                        {advanceBalance > 0 && (
                          <div className="mt-1.5 flex items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-1.5">
                            <span className="text-[9px] font-bold text-sky-700 uppercase">Prior advance (auto-applied)</span>
                            <span className="text-[10px] font-bold text-sky-700">Rs. {advanceBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          </div>
                        )}
                      </Field>
                      <div className="flex justify-between items-center py-2.5 px-3.5 bg-gradient-to-r from-slate-50 to-white rounded-2xl border border-slate-200">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Balance</span>
                        <span className={`text-xs font-extrabold ${balance >= 0 ? 'text-emerald-600' : 'text-rose-600' }`}>NPR {balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                      </div>
                      <Field label="Remarks">
                        <input type="text" className={`${inp} text-xs min-h-[40px]`} placeholder="Optional" value={remarks} onChange={e => setRemarks(e.target.value)} />
                      </Field>
                    </div>

                    <div className="space-y-2.5 px-4 pb-4">
                      <button onClick={handleReceivePayment} disabled={submitting || paymentInputInvalid || !!feesLoadError || amountToCollect <= 0 || (selectedItems.length === 0 && carryForwardTotal <= 0) || receivedAmount <= 0}
                        className="w-full py-3.5 bg-gradient-to-r from-sky-500 via-indigo-500 to-violet-500 text-white text-sm font-extrabold rounded-2xl hover:from-sky-600 hover:via-indigo-600 hover:to-violet-600 transition-all shadow-xl shadow-sky-200 disabled:opacity-50 flex items-center justify-center gap-2 min-h-[50px]">
                        {submitting ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Processing...</> : '💰 Receive Payment' }
                      </button>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button onClick={handlePrintCurrentReceipt} disabled={!receiptData} title={!receiptData ? 'Record a payment first' : 'Print receipt'}
  className="py-2.5 bg-white/80 hover:bg-sky-50 border border-sky-100 text-sky-700 text-[11px] font-bold rounded-xl transition-all min-h-[40px] shadow-sm disabled:opacity-40 disabled:cursor-not-allowed">🖨️ Print</button>
<button onClick={resetAll} className="py-2.5 bg-white/80 hover:bg-slate-50 border border-slate-200 text-slate-600 text-[11px] font-bold rounded-xl transition-all min-h-[40px] shadow-sm">🔄 Reset</button>
                      </div>
                    </div>
                  </Panel>
              </div>
            </div>
            </div>
            )}
          </div>
         )}
       </div>{/* end no-print screen-only */}


      {/* ====== STEP 3: RECEIPT ====== */}
      {step === 'receipt' && receiptData && (
        <div className="max-w-2xl mx-auto space-y-3">
          {/* Success Banner (screen only) */}
          <div className="no-print bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-500 rounded-3xl p-5 text-center shadow-xl shadow-emerald-200/50 relative overflow-hidden">
            <div className="absolute -top-12 -right-10 w-40 h-40 bg-white/10 rounded-full blur-2xl" />
            <div className="absolute -bottom-12 -left-10 w-32 h-32 bg-white/10 rounded-full blur-2xl" />
            <div className="relative w-14 h-14 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center mx-auto mb-2 border border-white/30">
              <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            </div>
            <h1 className="relative text-xl font-black text-white font-heading drop-shadow-sm">Payment Successful!</h1>
            <p className="relative text-[11px] text-emerald-50 mt-1">Receipt <span className="font-mono font-extrabold bg-white/20 px-2 py-0.5 rounded-lg border border-white/20">{receiptData.payment_no}</span> generated</p>
            <p className="relative text-[11px] text-emerald-50 mt-1.5 font-bold">NPR {Number(receiptData.received).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} received via {getModeLabel(receiptData.payment_mode)}</p>
          </div>

          {/* Screen preview: single receipt */}
          <div className="no-print" id="receipt-preview">
            {renderReceiptCopy('ORIGINAL - Student Copy')}
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2.5 no-print">
            <button onClick={handlePrintCurrentReceipt} disabled={!receiptData}
  className="flex-1 py-3 bg-gradient-to-r from-sky-500 to-indigo-500 hover:from-sky-600 hover:to-indigo-600 text-white text-xs font-extrabold rounded-2xl transition-all shadow-lg shadow-sky-200 flex items-center justify-center gap-2 min-h-[44px] disabled:opacity-40 disabled:cursor-not-allowed">
               🖨️ Print Receipt (A4)
            </button>
            <button onClick={resetAll} className="flex-1 py-3 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white text-xs font-extrabold rounded-2xl transition-all shadow-lg shadow-emerald-200 flex items-center justify-center gap-2 min-h-[44px]">
               ✨ New Collection
            </button>
          </div>
        </div>
      )}

      {/* Print: 2 copies on A4 — portaled directly to body so @media print can find it */}
      {step === 'receipt' && receiptData && createPortal(
        <div id="receipt-print">
          <div className={`rcp-page ${(receiptData.items?.length || 0) > 5 ? 'rcp-multi-page' : ''}`}>
            {renderReceiptCopy('ORIGINAL - Student Copy', true)}
          </div>
          <div className="rcp-page">
            {renderReceiptCopy('DUPLICATE - Office Copy', true)}
          </div>
        </div>,
        document.body
      )}

      <style>{`
        /* ===== RECEIPT COMPONENT STYLES ===== */
        .rcp { position: relative; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; background: #fff; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; color: #1f2937; }
        .rcp-watermark { position: absolute; top: 8px; right: 10px; font-size: 9px; font-weight: 700; color: #9ca3af; letter-spacing: 0.5px; z-index: 2; text-transform: uppercase; }

        .rcp-header { background: linear-gradient(135deg, #1e40af 0%, #3b82f6 50%, #06b6d4 100%); padding: 14px 16px; }
        .rcp-header-inner { display: flex; align-items: center; gap: 12px; }
        .rcp-school-icon { width: 42px; height: 42px; background: rgba(255,255,255,0.2); border-radius: 10px; display: flex; align-items: center; justify-content: center; font-size: 22px; flex-shrink: 0; }
        .rcp-header-text { flex: 1; min-width: 0; }
        .rcp-school-name { font-size: 16px; font-weight: 800; color: #fff; line-height: 1.2; }
        .rcp-school-sub { font-size: 10px; color: rgba(255,255,255,0.8); margin-top: 2px; }
        .rcp-school-contact { font-size: 9px; color: rgba(255,255,255,0.65); margin-top: 1px; }
        .rcp-paid-stamp { background: #10b981; color: #fff; font-size: 10px; font-weight: 800; padding: 4px 12px; border-radius: 20px; letter-spacing: 1.5px; box-shadow: 0 2px 8px rgba(16,185,129,0.4); flex-shrink: 0; }

        .rcp-title-bar { background: #f0f9ff; border-top: 1px solid #bfdbfe; border-bottom: 1px solid #bfdbfe; padding: 6px 16px; text-align: center; }
        .rcp-title-text { font-size: 12px; font-weight: 800; color: #1e40af; letter-spacing: 3px; text-transform: uppercase; }

        .rcp-meta { display: grid; grid-template-columns: 1fr 1.2fr 0.8fr; gap: 0; border-bottom: 1px solid #e5e7eb; }
        .rcp-meta-item { padding: 8px 12px; border-right: 1px solid #e5e7eb; }
        .rcp-meta-item:last-child { border-right: none; }
        .rcp-meta-label { display: block; font-size: 9px; font-weight: 600; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 2px; }
        .rcp-meta-value { display: block; font-size: 12px; font-weight: 700; color: #1f2937; white-space: nowrap; }
        .rcp-mono { font-family: 'SF Mono', 'Consolas', 'Monaco', monospace; }

        .rcp-student-info { padding: 6px 10px; border-bottom: 1px solid #e5e7eb; }
        .rcp-student-row { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 4px; }
        .rcp-student-row:last-child { margin-bottom: 0; }
        .rcp-student-row-4 { display: grid; grid-template-columns: 2fr 1fr 1fr 0.7fr; gap: 8px; }
        .rcp-field { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
        .rcp-fld-label { font-size: 8px; font-weight: 600; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.3px; }
        .rcp-fld-value { font-size: 11px; font-weight: 600; color: #1f2937; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

        .rcp-table-wrap { padding: 0; }
        .rcp-table { width: 100%; border-collapse: collapse; font-size: 11px; }
        .rcp-table thead { background: #f8fafc; }
        .rcp-table th { padding: 7px 12px; font-size: 9px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #e2e8f0; text-align: left; }
        .rcp-th-center { text-align: center; }
        .rcp-table td { padding: 6px 12px; border-bottom: 1px solid #f1f5f9; }
        .rcp-td-center { text-align: center; color: #94a3b8; font-size: 10px; }
        .rcp-td-fee { font-weight: 600; color: #334155; }
        .rcp-fee-sub { margin-top: 2px; font-size: 8px; font-weight: 600; color: #6366f1; letter-spacing: 0.1px; }
        .rcp-fee-sub-scholar { color: #059669; }
        .rcp-td-month { color: #6366f1; font-weight: 500; }
        .rcp-months-rtl { direction: ltr; text-align: left; font-size: 8px; letter-spacing: -0.2px; }
        .rcp-tr-even { background: #fff; }
        .rcp-tr-odd { background: #f8fafc; }
        .rcp-text-green { color: #059669; }
        .rcp-text-red { color: #dc2626; }
        .rcp-tfoot-row { border-top: 2px solid #1e40af !important; }
        .rcp-tfoot-row td { padding: 7px 12px; border-bottom: none; }
        .rcp-tfoot-label { font-size: 10px; font-weight: 700; color: #1e40af; text-align: right; text-transform: uppercase; letter-spacing: 0.5px; }
        .rcp-tfoot-val { font-weight: 800; font-size: 12px; color: #1e40af; }

        .rcp-summary { display: grid; grid-template-columns: 1fr 260px; gap: 0; border-top: 1px solid #e5e7eb; }
        .rcp-summary-left { padding: 10px 14px; border-right: 1px solid #e5e7eb; }
        .rcp-summary-right { padding: 8px 14px; background: #f8fafc; }
        .rcp-amount-words { margin-bottom: 4px; }
        .rcp-aw-label { display: block; font-size: 8px; font-weight: 700; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 2px; }
        .rcp-aw-value { display: block; font-size: 10px; font-style: italic; color: #475569; line-height: 1.3; }
        .rcp-remarks { font-size: 9px; color: #64748b; margin-top: 4px; }
        .rcp-remarks-label { font-weight: 700; color: #94a3b8; }
        .rcp-sum-row { display: flex; justify-content: space-between; align-items: center; padding: 3px 0; font-size: 11px; border-bottom: 1px solid #e2e8f0; }
        .rcp-sum-row:last-child { border-bottom: none; }
        .rcp-sum-green { color: #059669; }
        .rcp-sum-red { color: #dc2626; }
        .rcp-sum-blue { color: #2563eb; }
        .rcp-sum-total { border-top: 2px solid #1e40af !important; border-bottom: none !important; padding-top: 6px; margin-top: 2px; font-size: 13px; font-weight: 800; color: #1e40af; }
        .rcp-sum-note { font-size: 10px; color: #64748b; font-style: italic; padding-left: 12px; border-bottom: none; }
        .rcp-sum-note span:last-child { font-weight: 700; font-style: normal; color: #059669; }

        .rcp-sigs { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 20px; padding: 14px 16px 10px; }
        .rcp-sig { text-align: center; }
        .rcp-sig-line { border-bottom: 1.5px solid #94a3b8; height: 28px; margin-bottom: 4px; }
        .rcp-sig-img { max-width: 130px; }
        .rcp-sig-label { font-size: 9px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.3px; }
        .rcp-sig-name { font-size: 10px; font-weight: 600; color: #1e40af; margin-top: 2px; }

        .rcp-footer { padding: 8px 16px 12px; text-align: center; }
        .rcp-footer-line { height: 1px; background: linear-gradient(90deg, transparent, #3b82f6, transparent); margin-bottom: 8px; }
        .rcp-footer-text { font-size: 11px; font-weight: 700; color: #1e40af; }
        .rcp-footer-small { font-size: 8px; color: #9ca3af; margin-top: 3px; }

        .rcp-history { border-top: 1px solid #e5e7eb; padding: 8px 0 0; }
        .rcp-history-title { font-size: 9px; font-weight: 800; color: #1e40af; letter-spacing: 1.5px; text-transform: uppercase; padding: 0 12px 6px; border-bottom: 2px solid #bfdbfe; margin-bottom: 0; }
        .rcp-history-table { font-size: 10px; }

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

      {/* Destructive reset confirmation must be a TOP-LEVEL modal. It used to
          live inside renderReceiptCopy(), so on the collect step the confirm
          button had no mounted modal to drive and the page got stuck on
          "Deleting…". */}
      {resetPrompt && selectedStudent && (
        <Modal
          theme={T}
          emoji={resetPrompt.stage === 1 ? '⚠️' : '🛑'}
          title={resetPrompt.stage === 1
            ? (resetPrompt.mode === 'student' ? 'Delete all financial records?' : 'Delete ALL sessions?')
            : 'Last confirmation'}
          subtitle={`${selectedStudent.full_name} (${selectedStudent.admission_no})`}
          onClose={() => { setResetPrompt(null); setResetting(false); }}
          footer={
            <ModalFooter
              theme={T}
              saving={resetting}
              onCancel={() => { setResetPrompt(null); setResetting(false); }}
              onSubmit={() => {
                if (resetPrompt.stage === 1) setResetPrompt({ ...resetPrompt, stage: 2 });
                else runResetDelete(resetPrompt.mode);
              }}
              submitLabel={resetPrompt.stage === 1 ? 'Continue' : 'Yes, delete permanently'}
            />
          }
        >
          {resetPrompt.stage === 1 ? (
            <div className="space-y-3">
              <NoticeBar tone="red" emoji="🗑️">
                {resetPrompt.mode === 'student'
                  ? 'Yo action le sabai financial record (bills, payments, advances, refunds, ledger) permanent delete garcha.'
                  : 'Yo action le SABAI SESSION ko financial record (bills, payments, advances, refunds, ledger) permanent delete garcha.'}
              </NoticeBar>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <StatCard dense theme={T} emoji="🧾" label="Bills" value={String(resetPrompt.invoices)} tint="bg-sky-400" />
                <StatCard dense theme={T} emoji="💰" label="Payments" value={String(resetPrompt.payments)} tint="bg-emerald-400" />
                <StatCard dense theme={T} emoji="⏩" label="Advances" value={String(resetPrompt.advances)} tint="bg-amber-400" />
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                <span className="font-extrabold text-slate-700">Records to delete:</span> {resetPrompt.parts.join(', ')}.
                {' '}Previously Paid, Receipts ra Advance sabai empty huncha. Yo action undo hune chhaina.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <NoticeBar tone="red" emoji="🛑">
                {resetPrompt.mode === 'student'
                  ? `LAST CONFIRM: ${resetPrompt.payments} payment ra ${resetPrompt.invoices} bill sahit sabai record udaune? Yo action undo hune chhaina!`
                  : `LAST CONFIRM: ALL SESSIONS — ${resetPrompt.payments} payment ra ${resetPrompt.invoices} bill sahit sabai record udaune? Yo action undo hune chhaina!`}
              </NoticeBar>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                <span className="font-extrabold text-red-600">Yo last step ho.</span> Button thappechha bhane {selectedStudent.full_name} ko sabai financial history permanently uddhauchha — undo garna milchhaina.
              </p>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
