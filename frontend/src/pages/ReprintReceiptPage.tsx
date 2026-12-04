import { printCompactReceipt, type PrintReceiptData } from "../utils/printCompactReceipt";
import toast from 'react-hot-toast';
import { Fragment, useEffect, useRef, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../context/AuthContext';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import SignatureBlock from '../components/SignatureBlock';
import type { SchoolProfile } from '../types';
import { BENEFIT_TYPES } from '../types';

const BENEFIT_LABEL: Record<string, string> = Object.fromEntries(
  BENEFIT_TYPES.map(b => [b.value, b.label]),
);
import { adToBs, BS_MONTHS_ENGLISH, formatBsDisplayShort } from '../utils/nepaliDate';
import { amountInWords } from '../utils/numberToWords';
import { discountLabel, concessionParts } from '../utils/money';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  LoadingState, EmptyState, SearchInput, Badge, Money, themeInputCls,
} from '../components/CuteUI';

const API = '/api';
const h = () => ({ Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` });
const MODE_LABELS: Record<string, string> = { cash: 'Cash', bank: 'Bank Transfer', cheque: 'Cheque', esewa: 'eSewa', khalti: 'Khalti', fonepay: 'FonePay', ime_pay: 'IME Pay', connect_ips: 'ConnectIPS', other: 'Other' };
const isReversedPayment = (p: any) => String(p?.status || '') === 'Reversed' || p?.is_reversed === true;
const MODE_TONES: Record<string, { emoji: string; tone: 'emerald' | 'sky' | 'amber' | 'violet' | 'slate' }> = {
  cash: { emoji: '💵', tone: 'emerald' },
  bank: { emoji: '🏦', tone: 'sky' },
  cheque: { emoji: '📄', tone: 'amber' },
  esewa: { emoji: '📱', tone: 'emerald' },
  khalti: { emoji: '📱', tone: 'violet' },
  default: { emoji: '💳', tone: 'slate' },
};

/** Use the authoritative receipt snapshot for printing, so preview and paper match. */
function receiptToPrintData(payment: any, school: SchoolProfile | null, receipt: any | null): PrintReceiptData {
  const s = receipt?.summary || {};
  const stu = receipt?.student || {};
  const cashReceived = Number(s.cash_received ?? payment?.amount ?? 0) || 0;

  const items: any[] = [];
  for (const r of receipt?.previous_dues || []) {
    items.push({
      fee_head: r.from_session ? `${r.fee_head || 'Fee'} (${r.from_session})` : (r.fee_head || 'Fee'),
      month: r.month || '-',
      gross: Number(r.due_before || 0),
      net: Number(r.due_before || 0),
      paid_now: Number(r.paid_now || 0),
      due: Number(r.due_after || 0),
    });
  }
  for (const r of receipt?.current_items || []) {
    items.push({
      fee_head: r.fee_head || 'Fee',
      month: r.month || '-',
      gross: Number(r.gross || 0),
      net: Number(r.net ?? r.gross ?? 0),
      discount: Number(r.discount || 0),
      discount_type: r.discount_type || 'fixed',
      discount_value: Number(r.discount_value || 0),
      benefit_type: r.benefit_type || 'plain',
      benefit_label: r.benefit_label || '',
      counter_discount: Number(r.discount_applied_this_payment || 0),
      fine: Number(r.fine || 0),
      fine_waived: Number(r.fine_waived || 0),
      fine_covered_this_payment: Number(r.fine_covered_this_payment || 0),
      paid_now: Number(r.paid_now || 0),
      due: Number(r.due_after || 0),
    });
  }

  return {
    school_name: school?.name || undefined,
    school_address: school?.address || undefined,
    school_phone: school?.phone || undefined,
    school_email: school?.email || undefined,
    receipt_no: receipt?.receipt_no || payment?.receipt_no || payment?.payment_no,
    payment_no: payment?.payment_no,
    date_bs: receipt?.date_bs || payment?.date_bs || adToBs(payment?.date) || '',
    payment_time: receipt?.payment_time || payment?.created_at_time || '',
    payment_mode: receipt?.payment_mode_display || MODE_LABELS[receipt?.payment_mode || payment?.payment_mode] || payment?.payment_mode || 'Cash',
    student_name: stu.name || payment?.student_name || '-',
    class_name: stu.class_name || payment?.class_name || '-',
    section_name: stu.section_name || payment?.section_name || '',
    admission_no: stu.admission_no || payment?.student_admission || '',
    roll_no: stu.roll_no || '',
    items,
    total_fee: Number(s.total_payable ?? payment?.amount ?? 0),
    discount: Number(s.discount ?? payment?.discount ?? 0),
    fine: Number(s.fine ?? payment?.fine ?? 0),
    fine_waived: Number(s.fine_waived ?? 0),
    benefit_lines: s.discount_by_benefit || receipt?.benefit_lines || [],
    total_payable: Number(s.total_payable ?? payment?.amount ?? 0),
    received: cashReceived,
    amount: cashReceived,
    amount_in_words: amountInWords(cashReceived),
    bill_remaining_due: Number(s.remaining_due ?? 0),
    received_by_name: receipt?.received_by || payment?.received_by_name || 'admin',
    remarks: receipt?.remarks || payment?.remarks || '',
    status: receipt?.status || payment?.status || 'Active',
    receipt_footer: school?.receipt_footer || undefined,
  };
}

type ReprintReceiptPageProps = {
  title?: string;
  subtitle?: string;
};

export default function ReprintReceiptPage({
  title = 'Reprint Receipt',
  subtitle = 'Reprint Receipt — find and reprint payment receipts 💙',
}: ReprintReceiptPageProps) {
  const { user } = useAuth();
  const { currentYear, loading: yearLoading } = useActiveAcademicYear();
  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [allPayments, setAllPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState('');
  const [filterAcademicYear, setFilterAcademicYear] = useState('');
  const [yearList, setYearList] = useState<any[]>([]);
  const [previewPayment, setPreviewPayment] = useState<any | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<any | null>(null);

  useEffect(() => {
    if (!previewPayment) { setPreviewReceipt(null); return; }
    let alive = true;
    fetch(`${API}/payments/${previewPayment.id}/receipt/`, { headers: h() })
      .then(r => r.json())
      .then(d => { if (alive) setPreviewReceipt(d); })
      .catch(() => { if (alive) setPreviewReceipt(null); });
    return () => { alive = false; };
  }, [previewPayment?.id]);

  const initialYearApplied = useRef(false);
  const reqId = useRef(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [yrRes, schoolRes] = await Promise.allSettled([
        fetch(`${API}/students/academic-years/`, { headers: h() }).then(r => r.json()),
        fetch(`${API}/school/school-profile/1/`, { headers: h() }).then(r => r.json()),
      ]);
      if (!alive) return;
      if (yrRes.status === 'fulfilled') setYearList(yrRes.value.results || yrRes.value || []);
      if (schoolRes.status === 'fulfilled') setSchool(schoolRes.value);
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!initialYearApplied.current && currentYear?.id) {
      initialYearApplied.current = true;
      setFilterAcademicYear(String(currentYear.id));
    }
  }, [currentYear?.id]);

  useEffect(() => {
    const timer = setTimeout(async () => {
      const myReq = ++reqId.current;
      setLoading(true);
      const params = new URLSearchParams({ page_size: '500' });
      if (filterAcademicYear) params.set('academic_year', filterAcademicYear);
      if (filterMode) params.set('payment_mode', filterMode);
      if (searchQuery) params.set('search', searchQuery);
      try {
        const res = await fetch(`${API}/payments/?${params}`, { headers: h() }).then(r => r.json());
        if (myReq === reqId.current) setAllPayments(res.results || []);
      } catch (err: any) {
        if (myReq === reqId.current) setAllPayments([]);
      } finally {
        if (myReq === reqId.current) setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [filterAcademicYear, filterMode, searchQuery]);

  const filtered = allPayments.filter((p: any) => !isReversedPayment(p));

  const handlePrint = () => {
    if (!previewPayment || isReversedPayment(previewPayment)) return;
    const data = receiptToPrintData(previewPayment, school, previewReceipt);
    if (!printCompactReceipt(data, school)) {
      toast.error('Allow popups to print the receipt 👀');
    }
  };

  if (loading) {
    return (
      <div className="animate-fadeIn space-y-3.5">
        <PageHeader dense theme={THEMES.sky} emoji="🖨️" title={title}
          subtitle="Find and print payment receipts — loading…" />
        <Panel><LoadingState theme={THEMES.sky} label="Loading..." /></Panel>
      </div>
    );
  }

  const totalAmount = filtered.reduce((s: number, p: any) => s + (Number(p.amount) || 0), 0);

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="🖨️" title={school?.name || 'School Name'}
        subtitle={subtitle}
        badge={{ emoji: '👤', value: user?.full_name || '—', label: 'Accountant' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="🧾" label="Receipts Found" value={filtered.length} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Total Amount" value={`Rs. ${totalAmount.toLocaleString()}`} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="📆" label="Sessions" value={yearList.length} tint="bg-indigo-400" />
        <StatCard dense theme={THEMES.sky} emoji="💳" label="Payment Modes" value={Object.keys(MODE_LABELS).length} tint="bg-amber-400" />
        <StatCard dense theme={THEMES.sky} emoji="✅" label="Reversed Hidden" value={allPayments.length - filtered.length} tint="bg-rose-400" />
      </div>

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="🎛️" title="Find Receipts" sub="Search by receipt, student or admission number" />
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
            <div>
              <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search receipt, student, admission..." />
            </div>
            <select value={filterAcademicYear} onChange={e => setFilterAcademicYear(e.target.value)}
              className={themeInputCls(THEMES.sky)}>
              <option value="">All Sessions</option>
              {yearList.map((y: any) => <option key={y.id} value={y.id}>{y.name}</option>)}
            </select>
            <select value={filterMode} onChange={e => setFilterMode(e.target.value)}
              className={themeInputCls(THEMES.sky)}>
              <option value="">All Modes</option>
              <option value="cash">💵 Cash</option><option value="bank">🏦 Bank</option><option value="cheque">📄 Cheque</option>
              <option value="esewa">📱 eSewa</option><option value="khalti">📱 Khalti</option>
            </select>
            <div className="text-[10px] text-slate-400 flex items-center justify-center">{filtered.length} receipts found</div>
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 flex-wrap">
          <SectionTitle emoji="🧾" title="Receipts" sub="Tap a row to preview, then print a fresh copy" />
          <Badge tone="sky">{filtered.length} receipts</Badge>
        </div>
        {filtered.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji="🖨️" title="No receipts found"
            hint="Try clearing the search or changing the filters." />
        ) : (
          <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
            <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Reprint Receipt</caption>
              <thead className="sticky top-0 z-10 border-b border-slate-100 bg-slate-50/95 backdrop-blur">
                <tr>
                  <Th className="w-10">#</Th>
                  <Th>Receipt</Th>
                  <Th>Student</Th>
                  <Th>Class</Th>
                  <Th align="right">Amount</Th>
                  <Th className="text-center">Mode</Th>
                  <Th>Date</Th>
                  <Th align="right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p, i) => {
                  const badge = MODE_TONES[p.payment_mode] || MODE_TONES.default;
                  return (
                    <Tr key={p.id} theme={THEMES.sky} onClick={() => setPreviewPayment(p)}>
                      <td className="px-3 py-2.5">
                        <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold ${
                          previewPayment?.id === p.id
                            ? 'bg-gradient-to-br from-sky-500 to-indigo-500 text-white shadow-md'
                            : 'bg-gradient-to-br from-sky-100 to-indigo-100 text-sky-600'}`}>
                          {String(i + 1).padStart(2, '0')}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="font-mono text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-100 px-2 py-0.5 rounded-lg">{p.receipt_no || p.payment_no}</span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-600 flex items-center justify-center text-xs font-bold shrink-0">
                            {p.student_name?.charAt(0)}
                          </span>
                          <div className="min-w-0">
                            <span className="font-bold text-slate-700 text-[11px] truncate block">{p.student_name}</span>
                            <span className="block text-[9px] text-slate-400 font-mono">{p.student_admission}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5"><Badge tone="sky">{p.class_name || '-' }{p.section_name ? `-${p.section_name}` : ''}</Badge></td>
                      <td className="px-3 py-2.5 text-right"><Money value={p.amount} tone="emerald" strong /></td>
                      <td className="px-3 py-2.5 text-center">
                        <Badge tone={badge.tone}>{badge.emoji} {MODE_LABELS[p.payment_mode] || p.payment_mode}</Badge>
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-slate-500 whitespace-nowrap">
                        {formatBsDisplayShort(p.date_bs || adToBs(p.date)) || p.date_bs || p.date || '-'}
                      </td>
                      <td className="px-3 py-2.5">
                        {isReversedPayment(p) ? (
                          <div className="flex justify-end">
                            <Badge tone="rose">⛔ Void</Badge>
                          </div>
                        ) : (
                          <div className="flex justify-end">
                            <button onClick={(e) => { e.stopPropagation(); setPreviewPayment(p); }}
                              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 text-white text-[10px] font-bold transition shadow-md shadow-sky-200/50 hover:shadow-lg">
                              👁️ Preview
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
        )}
      </Panel>

      {/* RECEIPT PREVIEW MODAL */}
      {previewPayment && createPortal(
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 backdrop-blur-sm overflow-y-auto py-4 animate-fadeIn" onClick={() => setPreviewPayment(null)}>
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl mx-4 my-4 overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className={`relative overflow-hidden bg-gradient-to-r ${THEMES.sky.modalGrad} px-6 py-5`}>
              <div className="absolute -top-8 -right-6 w-28 h-28 bg-white/10 rounded-full blur-xl" />
              <div className="relative z-10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-2xl">🧾</span>
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold text-white font-heading truncate">Receipt Preview</h3>
                    <p className="text-white/75 text-xs truncate">{previewPayment.payment_no} — {previewPayment.student_name}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => setPreviewPayment(null)} className="text-white/70 hover:text-white hover:bg-white/10 text-2xl leading-none w-8 h-8 rounded-xl transition-colors">&times;</button>
                </div>
              </div>
            </div>
            <div className="p-4">
              <ReprintReceiptContent payment={previewPayment} school={school} receipt={previewReceipt} />
            </div>
            <div className="px-4 pb-4 flex gap-2">
              {isReversedPayment(previewPayment) ? (
                <div className="flex-1 py-2.5 bg-rose-50 text-rose-600 text-[10px] font-bold rounded-2xl border border-rose-200 flex items-center justify-center gap-2 min-h-[40px]">⛔ This receipt was reversed (void) and cannot be reprinted.</div>
              ) : (
                <button onClick={handlePrint}
                  className="flex-1 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white text-xs font-bold rounded-2xl shadow-lg shadow-sky-200/50 hover:shadow-xl transition-all flex items-center justify-center gap-2 min-h-[40px]">🖨️ Print Receipt</button>
              )}
              <button onClick={() => setPreviewPayment(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-2xl transition-all min-h-[40px]">Close</button>
            </div>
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
        @media screen { #receipt-print { display: none !important; } }
      `}</style>
    </div>
  );
}

function ReprintReceiptContent({ payment, school, copyLabel, forPrint, receipt }: { payment: any; school: SchoolProfile | null; copyLabel?: string; forPrint?: boolean; receipt?: any }) {
  // Authoritative receipt (immutable snapshots + validated equations);
  // legacy item math only as fallback.
  const rz = receipt || null;
  const items = payment.items || [];
  let prevRows: any[] = [];
  let rows: any[];
  let received: number; let discount = 0; let billDue = 0; let billPayable = 0;
  let prevPaid = 0; let curPaid = 0; let consumed = 0; let kept = 0;
  if (rz) {
    prevRows = (rz.previous_dues || []).map((r: any) => ({
      head: r.from_session ? `${r.fee_head || 'Fee'} (${r.from_session})` : (r.fee_head || 'Fee'),
      month: r.month || '-', inv: '',
      gross: Number(r.due_before || 0), paid: Number(r.paid_now || 0), due: Number(r.due_after || 0),
    }));
    rows = (rz.current_items || []).map((r: any) => ({
      head: r.fee_head || 'Fee', month: r.month || '-', inv: r.invoice_no || '',
      gross: Number(r.gross || 0), discount: Number(r.discount || 0),
      discount_type: r.discount_type || 'fixed', discount_value: Number(r.discount_value || 0),
      benefit_type: r.benefit_type || 'plain',
      benefit_label: r.benefit_label || '',
      counter_discount: Number(r.discount_applied_this_payment || 0),
      paid: Number(r.paid_now || 0), due: Number(r.due_after || 0),
    }));
    received = Number(rz.summary?.cash_received ?? payment.amount ?? 0);
    discount = Number(rz.summary?.discount || 0);
    billDue = Number(rz.summary?.remaining_due || 0);
    billPayable = Number(rz.summary?.total_payable || 0);
    prevPaid = Number(rz.summary?.prev_paid || 0);
    curPaid = Number(rz.summary?.current_paid || 0);
    consumed = Number(rz.summary?.advance_consumed || 0);
    kept = Number(rz.summary?.new_advance || 0);
  } else {
    rows = items.map((item: any) => {
      const invAmt = Number(item.invoice_amount) || Number(item.amount) || 0;
      return {
        head: item.fee_head_name || 'Fee', month: item.month || '-', inv: item.invoice_no || '-',
        gross: invAmt, paid: (Number(item.amount) || 0) + (Number(item.fine) || 0) + (Number(item.advance_amount) || 0),
        due: item.due_after !== undefined && item.due_after !== null
          ? Number(item.due_after) : Math.max(0, invAmt - (Number(item.invoice_paid) || 0)),
      };
    });
    received = Number(payment.amount) || 0;
    discount = Number(payment.discount) || 0;
    kept = Number(payment.advance) || 0;
    billDue = rows.reduce((s: number, r: any) => s + r.due, 0);
    billPayable = rows.reduce((s: number, r: any) => s + r.gross, 0);
    curPaid = rows.reduce((s: number, r: any) => s + r.paid, 0);
  }
  const totalItemAmount = prevRows.reduce((s: number, r: any) => s + r.gross, 0) + rows.reduce((s: number, r: any) => s + r.gross, 0);
  const totalItemDisc = rows.reduce((s: number, r: any) => s + (Number(r.discount) || 0), 0);
  const totalItemPaid = prevRows.reduce((s: number, r: any) => s + r.paid, 0) + rows.reduce((s: number, r: any) => s + r.paid, 0);
  const totalItemDue = prevRows.reduce((s: number, r: any) => s + r.due, 0) + rows.reduce((s: number, r: any) => s + r.due, 0);
  // Reductions grouped by WHY, so a reprint names Scholarship vs Sibling vs
  // Discount instead of lumping every concession into one "Discount" line.
  // A line can carry a named benefit AND a counter discount for this payment;
  // the counter share is snapshotted separately so each gets its own row.
  const counterOf = (r: any) => Number(r.counter_discount ?? r.discount_applied_this_payment ?? 0) || 0;
  const namedBenefitRow = (r: any) => {
    const custom = (r.benefit_label || '').trim();
    const t = String(r.benefit_type || '');
    return Boolean(custom) || (Boolean(BENEFIT_LABEL[t]) && t !== 'plain');
  };
  const plainDiscount = rows.reduce((s: number, r: any) => {
    const { base, counter } = concessionParts(r.discount, counterOf(r));
    return s + (namedBenefitRow(r) ? 0 : base) + counter;
  }, 0);
  const reductionRows = (() => {
    const byType = new Map<string, { label: string; total: number }>();
    for (const r of rows) {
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
  const paymentTime = payment.created_at_time || (payment.created_at ? new Date(payment.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '');
  const receiptNo = rz?.receipt_no || payment.receipt_no || payment.payment_no;

  const MONTH_ORDER = ['Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];
  const FEE_HEAD_ORDER = ['Tuition Fee', 'Exam Fee', 'Computer Lab Fee', 'Library Fee', 'Admission Fee'];
  const collapsedRows = (() => {
    const allRows = [...prevRows, ...rows];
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
        const monthText = uniqueMonths.join(', ');
        const invs = rows.map(r => r.inv).filter(Boolean);
        const uniqueInvs = Array.from(new Set(invs));
        return {
          head,
          month: monthText,
          inv: uniqueInvs.join(', '),
          gross: rows.reduce((s, r) => s + (Number(r.gross) || 0), 0),
          discount: rows.reduce((s, r) => s + (Number(r.discount) || 0), 0),
          discount_type: rows[0]?.discount_type || 'fixed',
          // Discount rate is a % per month, not an amount: summing it across
          // months would print "60%" for a six-month 10% charge. Keep the rate
          // from the first discounted row; fixed discounts total as amounts.
          discount_value: (() => {
            const pctRow = rows.find(r => String(r.discount_type || '').toLowerCase() === 'percentage' && Number(r.discount_value || 0) > 0);
            if (pctRow) return Number(pctRow.discount_value);
            return rows.reduce((s, r) => s + (Number(r.discount_value) || 0), 0);
          })(),
          benefitType: String(discRows[0]?.benefit_type || 'plain'),
          benefitName: (discRows[0]?.benefit_label || '').trim() || BENEFIT_LABEL[String(discRows[0]?.benefit_type || 'plain')] || (rows.some(r => Number(r.discount) > 0) ? 'Discount' : ''),
          paid: rows.reduce((s, r) => s + (Number(r.paid) || 0), 0),
          due: rows.reduce((s, r) => s + (Number(r.due) || 0), 0),
        };
      });
  })();

  return (
    <div className="rcp">
      {copyLabel && <div className="rcp-watermark">{copyLabel}</div>}
      <div className="rcp-header">
        <div className="rcp-header-inner">
          <div className="rcp-school-icon">
            {(school as any)?.logo ? <img src={(school as any).logo} alt="Logo" /> : (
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
      <div className="rcp-title-bar"><span className="rcp-title-text">Student Fee Receipt</span></div>
      <div className="rcp-meta">
        <div className="rcp-meta-item"><span className="rcp-meta-label">Receipt No</span><span className="rcp-meta-value rcp-mono">{receiptNo}</span></div>
        <div className="rcp-meta-item"><span className="rcp-meta-label">Date (BS)</span><span className="rcp-meta-value rcp-mono">{payment.date_bs || '-' }</span></div>
        <div className="rcp-meta-item"><span className="rcp-meta-label">Payment Time</span><span className="rcp-meta-value rcp-mono">{paymentTime}</span></div>
      </div>
      <div className="rcp-student-info">
        <div className="rcp-student-row">
          <div className="rcp-field"><span className="rcp-fld-label">Student Name</span><span className="rcp-fld-value">{payment.student_name}</span></div>
          <div className="rcp-field"><span className="rcp-fld-label">Admission No</span><span className="rcp-fld-value rcp-mono">{payment.student_admission || '-' }</span></div>
          <div className="rcp-field"><span className="rcp-fld-label">Class / Section</span><span className="rcp-fld-value">{payment.class_name || '-' }{payment.section_name ? ` - ${payment.section_name}` : ''}</span></div>
          <div className="rcp-field"><span className="rcp-fld-label">Roll No</span><span className="rcp-fld-value rcp-mono">{payment.roll_no || '-' }</span></div>
        </div>
        <div className="rcp-student-row" style={{ marginTop: 6 }}>
          <div className="rcp-field"><span className="rcp-fld-label">Guardian Name</span><span className="rcp-fld-value">{payment.father_name || '-' }</span></div>
          <div className="rcp-field"><span className="rcp-fld-label">Mobile</span><span className="rcp-fld-value rcp-mono">{payment.guardian_phone || '-' }</span></div>
          <div className="rcp-field"><span className="rcp-fld-label">Academic Session</span><span className="rcp-fld-value" style={{ color: '#1e40af', fontWeight: 700 }}>{payment.academic_year_name || '-' }</span></div>
          <div className="rcp-field"><span className="rcp-fld-label">Payment Mode</span><span className="rcp-fld-value">{MODE_LABELS[payment.payment_mode] || payment.payment_mode}</span></div>
        </div>
      </div>
      <div className="rcp-table-wrap">
        {prevRows.length > 0 && (
          <>
            <div className="rcp-section-title" style={{ background: '#fef2f2', color: '#b91c1c', borderLeft: '4px solid #dc2626', padding: '4px 8px', fontWeight: 800, fontSize: 10, letterSpacing: '0.5px', marginTop: 6 }}>1. PREVIOUS OUTSTANDING DUES</div>
            <table className="cute-table rcp-table"><caption className="cute-caption">📋 Reprint Receipt</caption>
              <thead>
                <tr>
                  <th className="rcp-th-center" style={{ width: 24 }}>#</th>
                  <th>Fee Heading</th><th>Month</th>
                  <th style={{ textAlign: 'right' }}>Due Before</th>
                  <th style={{ textAlign: 'right' }}>Paid Now</th>
                  <th style={{ textAlign: 'right' }}>Due After</th>
                </tr>
              </thead>
              <tbody>
                {prevRows.map((item: any, i: number) => (
                  <tr key={`p-${i}`} className={i % 2 === 0 ? 'rcp-tr-even' : 'rcp-tr-odd'}>
                    <td className="rcp-td-center">{i + 1}</td>
                    <td className="rcp-td-fee">{item.head}</td>
                    <td className="rcp-td-month">{item.month}</td>
                    <td style={{ textAlign: 'right' }} className="rcp-mono">NPR {item.gross.toLocaleString()}</td>
                    <td style={{ textAlign: 'right' }} className="rcp-mono rcp-text-green">NPR {item.paid.toLocaleString()}</td>
                    <td style={{ textAlign: 'right' }} className={`rcp-mono ${item.due > 0 ? 'rcp-text-red' : 'rcp-text-green'}`}>NPR {item.due.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        <div className="rcp-section-title" style={{ background: '#eff6ff', color: '#1d4ed8', borderLeft: '4px solid #2563eb', padding: '4px 8px', fontWeight: 800, fontSize: 10, letterSpacing: '0.5px', marginTop: 6 }}>2. CURRENT MONTH FEES</div>
        <table className="cute-table rcp-table"><caption className="cute-caption">📋 Reprint Receipt</caption>
          <thead>
            <tr>
              <th className="rcp-th-center" style={{ width: 24 }}>#</th>
                <th>Fee Heading</th><th>Month</th><th>Invoice</th>
                <th style={{ textAlign: 'right' }}>Gross</th>
                <th style={{ textAlign: 'right' }}>Paid Now</th>
                <th style={{ textAlign: 'right' }}>Due After</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && prevRows.length === 0 && (
              <tr><td colSpan={7} style={{ padding: 8, textAlign: 'center', color: '#94a3b8', fontSize: 9 }}>Advance only — no dues settled with this payment.</td></tr>
            )}
            {collapsedRows.map((item, i) => {
              return (
                <tr key={item.head + '-' + i} className={i % 2 === 0 ? 'rcp-tr-even' : 'rcp-tr-odd'}>
                  <td className="rcp-td-center">{i + 1}</td>
                  <td className="rcp-td-fee">
                    {item.head}
                  </td>
                  <td className="rcp-td-month">{item.month}</td>
                  <td className="rcp-mono" style={{ fontSize: 9, color: '#6366f1' }}>{item.inv || '-'}</td>
                  <td style={{ textAlign: 'right' }} className="rcp-mono">NPR {item.gross.toLocaleString()}</td>
                  <td style={{ textAlign: 'right' }} className="rcp-mono rcp-text-green">NPR {item.paid.toLocaleString()}</td>
                  <td style={{ textAlign: 'right' }} className={`rcp-mono ${item.due > 0 ? 'rcp-text-red' : 'rcp-text-green'}`}>NPR {item.due.toLocaleString()}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="rcp-tfoot-row">
              <td colSpan={4} style={{ textAlign: 'right', fontWeight: 700, color: '#1e40af', textTransform: 'uppercase', letterSpacing: '0.5px', fontSize: 8 }}>Totals</td>
              <td style={{ textAlign: 'right' }} className="rcp-mono">NPR {totalItemAmount.toLocaleString()}</td>
              <td style={{ textAlign: 'right' }} className="rcp-mono rcp-text-green">NPR {totalItemPaid.toLocaleString()}</td>
              <td style={{ textAlign: 'right' }} className="rcp-mono rcp-text-red">NPR {totalItemDue.toLocaleString()}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="rcp-summary">
        <div className="rcp-summary-left">
          <div className="rcp-amount-words"><span className="rcp-aw-label">Amount in Words</span><span className="rcp-aw-value">{amountInWords(received)}</span></div>
          {payment.remarks && <div className="rcp-remarks"><span className="rcp-remarks-label">Remarks:</span> {payment.remarks}</div>}
        </div>
        <div className="rcp-summary-right">
          {prevPaid > 0 && <div className="rcp-sum-row"><span>Previous Due Paid</span><span className="rcp-mono">NPR {prevPaid.toLocaleString()}</span></div>}
          {curPaid > 0 && <div className="rcp-sum-row"><span>Current Fee Paid</span><span className="rcp-mono">NPR {curPaid.toLocaleString()}</span></div>}
          {consumed > 0 && <div className="rcp-sum-row"><span>Advance Adjusted (prior balance)</span><span className="rcp-mono">NPR {consumed.toLocaleString()}</span></div>}
          <div className="rcp-sum-row rcp-sum-total"><span>Total Payable (this bill)</span><span className="rcp-mono">NPR {billPayable.toLocaleString()}</span></div>
          {plainDiscount > 0 && <div className="rcp-sum-row"><span>Discount</span><span className="rcp-mono rcp-text-green">- NPR {plainDiscount.toLocaleString()}</span></div>}
          {reductionRows.length > 0 && reductionRows.map(r => (
            <div key={r.label} className="rcp-sum-row"><span>{r.label}</span><span className="rcp-mono rcp-text-green">- NPR {r.total.toLocaleString()}</span></div>
          ))}
          <div className="rcp-sum-row"><span>Amount Received</span><span className="rcp-mono">NPR {received.toLocaleString()}</span></div>
          {kept > 0 && <div className="rcp-sum-row"><span>Advance Kept (future dues)</span><span className="rcp-mono">NPR {kept.toLocaleString()}</span></div>}
          {billDue > 0 && <div className="rcp-sum-row rcp-sum-red"><span>Remaining Due</span><span className="rcp-mono">NPR {billDue.toLocaleString()}</span></div>}
        </div>
      </div>
      <div className="rcp-sigs">
        <div className="rcp-sig"><div className="rcp-sig-line"></div><div className="rcp-sig-label">Received By</div><div className="rcp-sig-name">{payment.received_by_name || ''}</div></div>
        <div className="rcp-sig"><div className="rcp-sig-line"></div><div className="rcp-sig-label">Cashier</div></div>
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
      {forPrint && <div className="rcp-qr"><span>QR<br/>Code</span></div>}
    </div>
  );
}
