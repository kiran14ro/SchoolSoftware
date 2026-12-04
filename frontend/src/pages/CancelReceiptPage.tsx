import { Fragment, useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import { classrooms, sections } from '../api';
import { adToBs, BS_MONTHS_ENGLISH, formatBsDisplayShort } from '../utils/nepaliDate';
import { amountInWords } from '../utils/numberToWords';
import SignatureBlock from '../components/SignatureBlock';
import type { SchoolProfile } from '../types';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  LoadingState, EmptyState, NoticeBar, SearchInput, Badge, Money,
  Field, Modal, ModalFooter, themeInputCls,
} from '../components/CuteUI';

const API = '/api';
const h = () => ({ Authorization: `Bearer ${localStorage.getItem('access_token') || ''}` });
const MODE_LABELS: Record<string, string> = { cash: 'Cash', bank: 'Bank Transfer', cheque: 'Cheque', esewa: 'eSewa', khalti: 'Khalti', fonepay: 'FonePay', ime_pay: 'IME Pay', connect_ips: 'ConnectIPS', other: 'Other' };
const isReversedPayment = (p: any) => String(p?.status || '') === 'Reversed' || p?.is_reversed === true;

export default function CancelReceiptPage() {
  const { user } = useAuth();
  const { currentYear } = useActiveAcademicYear();
  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [allPayments, setAllPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterAcademicYear, setFilterAcademicYear] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterSection, setFilterSection] = useState('');
  const [yearList, setYearList] = useState<any[]>([]);
  const [classList, setClassList] = useState<any[]>([]);
  const [sectionList, setSectionList] = useState<any[]>([]);
  const [cancelTarget, setCancelTarget] = useState<any | null>(null);
  const [previewPayment, setPreviewPayment] = useState<any | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<any | null>(null);
  const [reason, setReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    if (!previewPayment) { setPreviewReceipt(null); return; }
    let alive = true;
    fetch(`${API}/payments/${previewPayment.id}/receipt/`, { headers: h() })
      .then(r => r.json())
      .then(d => { if (alive) setPreviewReceipt(d); })
      .catch(() => { if (alive) setPreviewReceipt(null); });
    return () => { alive = false; };
  }, [previewPayment?.id]);

  const loadData = async () => {
    setLoading(true);
    try {
      const yrRes = await fetch(`${API}/students/academic-years/`, { headers: h() }).then(r => r.json());
      setYearList(yrRes.results || []);
    } catch (err: any) {}

    const currentYearId = currentYear?.id;
    const params = new URLSearchParams({ page_size: '500' });
    if (currentYearId) params.set('academic_year', String(currentYearId));

    const [s, p] = await Promise.allSettled([
      fetch(`${API}/school/school-profile/1/`, { headers: h() }).then(r => r.json()),
      fetch(`${API}/payments/?${params}`, { headers: h() }).then(r => r.json()),
    ]);
    if (s.status === 'fulfilled') setSchool(s.value);
    if (p.status === 'fulfilled') setAllPayments(p.value.results || []);
    if (currentYearId) setFilterAcademicYear(String(currentYearId));

    const [cr, sr] = await Promise.allSettled([
      classrooms.list({ page_size: 500 }),
      sections.list({ page_size: 500 }),
    ]);
    if (cr.status === 'fulfilled') setClassList(cr.value.data?.results || []);
    if (sr.status === 'fulfilled') setSectionList(sr.value.data?.results || []);
    setLoading(false);
  };

  const handleFilter = async () => {
    setLoading(true);
    const params = new URLSearchParams({ page_size: '500' });
    if (filterAcademicYear) params.set('academic_year', filterAcademicYear);
    if (filterClass) params.set('student__current_class', filterClass);
    if (filterSection) params.set('student__section', filterSection);
    if (searchQuery) params.set('search', searchQuery);
    try {
      const res = await fetch(`${API}/payments/?${params}`, { headers: h() }).then(r => r.json());
      setAllPayments(res.results || []);
    } catch (err: any) {}
    setLoading(false);
  };

  useEffect(() => {
    const timer = setTimeout(() => handleFilter(), 300);
    return () => clearTimeout(timer);
  }, [filterAcademicYear, searchQuery, filterClass, filterSection]);

  const classSections = useMemo(() => {
    if (!filterClass) return sectionList;
    const clsName = classList.find((c: any) => String(c.id) === String(filterClass))?.name;
    return sectionList.filter((s: any) => {
      const ids = Array.isArray(s.class_rooms) ? s.class_rooms : [];
      if (ids.length === 0) return true;
      if (ids.some((id: any) => String(id) === String(filterClass))) return true;
      return clsName && Array.isArray(s.class_room_names) && s.class_room_names.includes(clsName);
    });
  }, [sectionList, filterClass, classList]);

  const filtered = useMemo(() => {
    const cancelable = allPayments.filter((p: any) => !isReversedPayment(p));
    if (!searchQuery) return cancelable.slice(0, 50);
    const q = searchQuery.toLowerCase();
    return cancelable.filter(p => p.receipt_no?.toLowerCase().includes(q) || p.payment_no?.toLowerCase().includes(q) || p.student_name?.toLowerCase().includes(q)).slice(0, 50);
  }, [allPayments, searchQuery]);

  const handleCancel = async () => {
    if (!cancelTarget || !reason.trim()) { toast.error('Reason is required'); return; }
    setCancelling(true);
    try {
      const res = await fetch(`${API}/payments/${cancelTarget.id}/reverse/`, {
        method: 'POST',
        headers: { ...h(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ remarks: reason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.detail || 'Cannot cancel receipt');
        setCancelling(false);
        return;
      }
      toast.success(`Receipt ${cancelTarget.payment_no} reversed successfully`);
      setCancelTarget(null); setReason('');
      loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Network error');
    }
    setCancelling(false);
  };

  if (loading) {
    return (
      <div className="animate-fadeIn space-y-3.5">
        <PageHeader dense theme={THEMES.sky} emoji="🚫" title="Cancel Receipt"
          subtitle="Cancel existing payment receipts — loading…" />
        <Panel><LoadingState theme={THEMES.sky} label="Loading..." /></Panel>
      </div>
    );
  }

  const totalCancelable = filtered.reduce((s, p: any) => s + (Number(p.amount) || 0), 0);

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="🚫" title={school?.name || 'School Name'}
        subtitle="Cancel Receipt — cancel existing payment receipts 💙"
        badge={{ emoji: '👤', value: user?.full_name || '—', label: 'Accountant' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="🧾" label="Payments Found" value={filtered.length} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Cancelable Amount" value={`Rs. ${totalCancelable.toLocaleString()}`} tint="bg-rose-400" />
        <StatCard dense theme={THEMES.sky} emoji="📆" label="Sessions" value={yearList.length} tint="bg-indigo-400" />
        <StatCard dense theme={THEMES.sky} emoji="🏫" label="Classes" value={classList.length} tint="bg-amber-400" />
        <StatCard dense theme={THEMES.sky} emoji="🗂️" label="Sections" value={sectionList.length} tint="bg-violet-400" />
      </div>

      <NoticeBar tone="amber" emoji="⚠️">
        <span className="font-bold">Warning:</span>&nbsp;Cancelling a receipt will permanently remove the payment record. This action cannot be undone.
      </NoticeBar>

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="🎛️" title="Find a Receipt" sub="Search by receipt number or student name" />
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 items-end">
            <div>
              <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search by receipt number or student name..." />
            </div>
            <select value={filterAcademicYear} onChange={e => setFilterAcademicYear(e.target.value)}
              className={themeInputCls(THEMES.sky)}>
              <option value="">All Sessions</option>
              {yearList.map((y: any) => <option key={y.id} value={y.id}>{y.name}</option>)}
            </select>
            <select value={filterClass} onChange={e => { setFilterClass(e.target.value); setFilterSection(''); }}
              className={themeInputCls(THEMES.sky)}>
              <option value="">All Classes</option>
              {[...classList].sort((a: any, b: any) => (a.order || 0) - (b.order || 0)).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={filterSection} onChange={e => setFilterSection(e.target.value)}
              className={themeInputCls(THEMES.sky)}>
              <option value="">All Sections</option>
              {classSections.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <div className="text-[10px] text-slate-400 flex items-center justify-center">{filtered.length} payments found</div>
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 flex-wrap">
          <SectionTitle emoji="📋" title="Payments" sub="Reversed receipts are hidden automatically" />
          <Badge tone="rose">{filtered.length} shown</Badge>
        </div>
        {filtered.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji="🚫" title="No payments found"
            hint="No cancelable payments match your filters." />
        ) : (
          <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
            <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Cancel Receipt</caption>
              <thead className="sticky top-0 z-10 border-b border-slate-100 bg-slate-50/95 backdrop-blur">
                <tr>
                  <Th className="w-10">#</Th>
                  <Th>Receipt</Th>
                  <Th>Student</Th>
                  <Th>Class</Th>
                  <Th>Section</Th>
                  <Th align="right">Amount</Th>
                  <Th>Date</Th>
                  <Th className="text-center">Status</Th>
                  <Th align="right">Action</Th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p, i) => (
                  <Tr key={p.id} theme={THEMES.sky}>
                    <td className="px-3 py-2.5">
                      <span className="w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold bg-gradient-to-br from-sky-100 to-indigo-100 text-sky-600">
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
                        <span className="font-bold text-slate-700 text-[11px] truncate">{p.student_name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5"><Badge tone="sky">{p.class_name || '-' }</Badge></td>
                    <td className="px-3 py-2.5"><Badge tone="violet">{p.section_name || '-' }</Badge></td>
                    <td className="px-3 py-2.5 text-right"><Money value={p.amount} tone="rose" strong /></td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-500 whitespace-nowrap">
                      {formatBsDisplayShort(p.date_bs || adToBs(p.date)) || p.date || '-'}
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      {p.status === 'Reversed' || p.is_reversed
                        ? <Badge tone="rose">Reversed</Badge>
                        : <Badge tone="emerald">Active</Badge>}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button onClick={() => setPreviewPayment(p)}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-sky-600 bg-white border border-sky-100 hover:bg-sky-50">
                          View
                        </button>
                        {!isReversedPayment(p) && (
                          <button onClick={() => { setCancelTarget(p); setReason(''); }}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-rose-600 bg-white border border-rose-100 hover:bg-rose-50">
                            Cancel Receipt
                          </button>
                        )}
                      </div>
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Receipt Preview Modal */}
      {previewPayment && createPortal(
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 backdrop-blur-sm overflow-y-auto py-4 animate-fadeIn" onClick={() => setPreviewPayment(null)}>
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl mx-4 my-4 overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className={`relative overflow-hidden bg-gradient-to-r ${THEMES.sky.modalGrad} px-6 py-5`}>
              <div className="absolute -top-8 -right-6 w-28 h-28 bg-white/10 rounded-full blur-xl" />
              <div className="relative z-10 flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-2xl">🧾</span>
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold text-white font-heading truncate">Receipt Preview</h3>
                    <p className="text-white/75 text-xs truncate">{previewPayment.payment_no} — {previewPayment.student_name}</p>
                  </div>
                </div>
                <button onClick={() => setPreviewPayment(null)} className="text-white/70 hover:text-white hover:bg-white/10 text-2xl leading-none w-8 h-8 rounded-xl transition-colors shrink-0">&times;</button>
              </div>
            </div>
            <div className="p-4">
              <CancelReceiptContent payment={previewPayment} school={school} receipt={previewReceipt} />
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Cancel Modal */}
      {cancelTarget && (
        <Modal theme={THEMES.sky} emoji="🚫" title="Cancel Receipt" subtitle={cancelTarget.payment_no}
          onClose={() => setCancelTarget(null)}
          footer={
            <ModalFooter theme={THEMES.sky} onCancel={() => setCancelTarget(null)} onSubmit={handleCancel}
              saving={cancelling} submitLabel="🚫 Cancel Receipt" />
          }>
          <div className="space-y-4">
            <div className="bg-rose-50 rounded-2xl p-3 border border-rose-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-1 text-[11px]">
                <span className="text-slate-500">Receipt:</span><span className="font-bold text-slate-800">{cancelTarget.payment_no}</span>
                <span className="text-slate-500">Student:</span><span className="font-bold text-slate-800">{cancelTarget.student_name}</span>
                <span className="text-slate-500">Amount:</span><Money value={cancelTarget.amount} tone="rose" strong />
                <span className="text-slate-500">Date:</span><span className="font-bold text-slate-800">{formatBsDisplayShort(cancelTarget.date_bs || adToBs(cancelTarget.date)) || cancelTarget.date_bs || cancelTarget.date}</span>
              </div>
            </div>
            <Field label="Cancellation Reason" required>
              <textarea value={reason} onChange={e => setReason(e.target.value)} rows={3} placeholder="Enter reason for cancellation..."
                className={`${themeInputCls(THEMES.sky)} resize-none`} />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

function CancelReceiptContent({ payment, school, receipt }: { payment: any; school: SchoolProfile | null; receipt?: any }) {
  // Authoritative receipt when available; legacy item math as fallback.
  const rz = receipt || null;
  const items = payment.items || [];
  let rows: any[];
  let received: number; let billPayable: number; let billDue: number; let kept = 0; let consumed = 0;
  if (rz) {
    const prev = (rz.previous_dues || []).map((r: any) => ({
      head: r.from_session ? `${r.fee_head || 'Fee'} (${r.from_session})` : (r.fee_head || 'Fee'),
      month: r.month || '-', gross: Number(r.due_before || 0),
      paid: Number(r.paid_now || 0), due: Number(r.due_after || 0),
    }));
    const cur = (rz.current_items || []).map((r: any) => ({
      head: r.fee_head || 'Fee', month: r.month || '-', gross: Number(r.gross || 0),
      paid: Number(r.paid_now || 0), due: Number(r.due_after || 0),
    }));
    rows = [...prev, ...cur];
    received = Number(rz.summary?.cash_received ?? payment.amount ?? 0);
    billPayable = Number(rz.summary?.total_payable || 0);
    billDue = Number(rz.summary?.remaining_due || 0);
    kept = Number(rz.summary?.new_advance || 0);
    consumed = Number(rz.summary?.advance_consumed || 0);
  } else {
    rows = items.map((item: any) => ({
      head: item.fee_head_name || '-', month: item.month || '-',
      gross: Number(item.invoice_amount) || Number(item.amount) || 0,
      paid: (Number(item.amount) || 0) + (Number(item.fine) || 0) + (Number(item.advance_amount) || 0),
      due: item.due_after !== undefined && item.due_after !== null ? Number(item.due_after) : 0,
    }));
    received = Number(payment.amount) || 0;
    billPayable = rows.reduce((s: number, r: any) => s + r.gross, 0);
    billDue = rows.reduce((s: number, r: any) => s + r.due, 0);
    kept = Number(payment.advance) || 0;
  }
  const totalItemAmount = rows.reduce((s: number, r: any) => s + r.gross, 0);
  const paymentTime = payment.created_at ? new Date(payment.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '';
  const schoolContact = [school?.phone ? `📞 ${school.phone}` : '', school?.email ? `✉️ ${school.email}` : '', school?.website ? `🌐 ${school.website}` : ''].filter(Boolean).join(' | ');

  const MONTH_ORDER = ['Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];
  const FEE_HEAD_ORDER = ['Tuition Fee', 'Exam Fee', 'Computer Lab Fee', 'Library Fee', 'Admission Fee'];
  const collapsedRows = (() => {
    const byHead: Record<string, any[]> = {};
    for (const row of rows) {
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
        const months = rows.map(r => r.month || '-').filter(Boolean);
        const uniqueMonths = Array.from(new Set(months));
        const monthText = uniqueMonths.join(', ');
        return {
          head,
          month: monthText,
          gross: rows.reduce((s, r) => s + (Number(r.gross) || 0), 0),
          paid: rows.reduce((s, r) => s + (Number(r.paid) || 0), 0),
          due: rows.reduce((s, r) => s + (Number(r.due) || 0), 0),
        };
      });
  })();

  return (
    <div style={{ border: '1px solid #e5e7eb', borderRadius: 12, overflow: 'hidden', background: '#fff', fontFamily: "'Segoe UI', system-ui, sans-serif", color: '#1f2937' }}>
      <div style={{ background: 'linear-gradient(135deg, #1e40af, #3b82f6, #06b6d4)', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: '#fff' }}>{school?.name || 'School Name' }</div>
          <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.8)' }}>{school?.address || ''}</div>
          {schoolContact && <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.65)' }}>{schoolContact}</div>}
        </div>
        <div style={{ background: '#10b981', color: '#fff', fontSize: 10, fontWeight: 800, padding: '4px 12px', borderRadius: 20, letterSpacing: 1.5 }}>PAID</div>
      </div>
      <div style={{ background: '#f0f9ff', borderTop: '1px solid #bfdbfe', borderBottom: '1px solid #bfdbfe', padding: '6px 16px', textAlign: 'center' }}>
        <span style={{ fontSize: 12, fontWeight: 800, color: '#1e40af', letterSpacing: 3, textTransform: 'uppercase' }}>Student Fee Receipt</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', borderBottom: '1px solid #e5e7eb' }}>
        <div style={{ padding: '8px 12px', borderRight: '1px solid #e5e7eb' }}><span style={{ fontSize: 8, fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', display: 'block' }}>Receipt No</span><span style={{ fontSize: 11, fontWeight: 700, fontFamily: 'monospace' }}>{receipt?.receipt_no || payment.receipt_no || payment.payment_no}</span></div>
        <div style={{ padding: '8px 12px', borderRight: '1px solid #e5e7eb' }}><span style={{ fontSize: 8, fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', display: 'block' }}>Date (BS)</span><span style={{ fontSize: 11, fontWeight: 700, fontFamily: 'monospace' }}>{payment.date_bs || '-' }</span></div>
        <div style={{ padding: '8px 12px' }}><span style={{ fontSize: 8, fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', display: 'block' }}>Payment Time</span><span style={{ fontSize: 11, fontWeight: 700, fontFamily: 'monospace' }}>{paymentTime}</span></div>
      </div>
      <div style={{ padding: '8px 12px', borderBottom: '1px solid #e5e7eb', background: '#f8fafc', display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 8 }}>
        <div><span style={{ fontSize: 8, fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', display: 'block' }}>Student</span><span style={{ fontSize: 11, fontWeight: 600 }}>{payment.student_name}</span></div>
        <div><span style={{ fontSize: 8, fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', display: 'block' }}>Class</span><span style={{ fontSize: 11, fontWeight: 600 }}>{payment.class_name || '-' }</span></div>
        <div><span style={{ fontSize: 8, fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', display: 'block' }}>Adm No</span><span style={{ fontSize: 11, fontWeight: 600, fontFamily: 'monospace' }}>{payment.student_admission || '-' }</span></div>
        <div><span style={{ fontSize: 8, fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', display: 'block' }}>Roll</span><span style={{ fontSize: 11, fontWeight: 600, fontFamily: 'monospace' }}>{payment.roll_no || '-' }</span></div>
      </div>
      {rows.length > 0 && (
        <table className="cute-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10 }}>
          <thead><tr style={{ background: '#1e40af' }}>
            <th style={{ padding: '6px 10px', fontSize: 8, fontWeight: 700, color: '#fff', textTransform: 'uppercase', textAlign: 'center' }}>#</th>
            <th style={{ padding: '6px 10px', fontSize: 8, fontWeight: 700, color: '#fff', textTransform: 'uppercase', textAlign: 'left' }}>Fee Head</th>
            <th style={{ padding: '6px 10px', fontSize: 8, fontWeight: 700, color: '#fff', textTransform: 'uppercase', textAlign: 'left' }}>Month</th>
            <th style={{ padding: '6px 10px', fontSize: 8, fontWeight: 700, color: '#fff', textTransform: 'uppercase', textAlign: 'right' }}>Billed</th>
            <th style={{ padding: '6px 10px', fontSize: 8, fontWeight: 700, color: '#fff', textTransform: 'uppercase', textAlign: 'right' }}>Paid Now</th>
            <th style={{ padding: '6px 10px', fontSize: 8, fontWeight: 700, color: '#fff', textTransform: 'uppercase', textAlign: 'right' }}>Due After</th>
          </tr></thead>
          <tbody>
            {collapsedRows.map((item, i) => {
              return (
                <tr key={item.head + '-' + i} style={{ background: i % 2 === 0 ? '#fff' : '#f8fafc' }}>
                  <td style={{ padding: '5px 10px', borderBottom: '1px solid #f1f5f9', textAlign: 'center', color: '#94a3b8' }}>{i + 1}</td>
                  <td style={{ padding: '5px 10px', borderBottom: '1px solid #f1f5f9', fontWeight: 600 }}>{item.head}</td>
                  <td style={{ padding: '5px 10px', borderBottom: '1px solid #f1f5f9', color: '#6366f1' }}>{item.month}</td>
                  <td style={{ padding: '5px 10px', borderBottom: '1px solid #f1f5f9', textAlign: 'right', fontFamily: 'monospace' }}>NPR {Number(item.gross).toLocaleString()}</td>
                  <td style={{ padding: '5px 10px', borderBottom: '1px solid #f1f5f9', textAlign: 'right', fontFamily: 'monospace', color: '#059669' }}>NPR {Number(item.paid).toLocaleString()}</td>
                  <td style={{ padding: '5px 10px', borderBottom: '1px solid #f1f5f9', textAlign: 'right', fontFamily: 'monospace', color: Number(item.due) > 0 ? '#dc2626' : '#059669' }}>NPR {Number(item.due).toLocaleString()}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 180px', borderTop: '1px solid #e5e7eb' }}>
        <div style={{ padding: '10px 14px', borderRight: '1px solid #e5e7eb' }}>
          <div style={{ fontSize: 8, fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', marginBottom: 2 }}>Amount in Words</div>
          <div style={{ fontSize: 10, fontStyle: 'italic', color: '#475569' }}>{amountInWords(received)}</div>
        </div>
        <div style={{ padding: '8px 14px', background: '#f8fafc' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', fontSize: 10, borderBottom: '1px solid #e2e8f0' }}><span>Total Payable (this bill)</span><span style={{ fontFamily: 'monospace' }}>NPR {billPayable.toLocaleString()}</span></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: 12, fontWeight: 800, color: '#1e40af', borderTop: '2px solid #1e40af', marginTop: 2 }}><span>Amount Received</span><span style={{ fontFamily: 'monospace' }}>NPR {received.toLocaleString()}</span></div>
          {consumed > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', fontSize: 10, color: '#4f46e5' }}><span>Advance Adjusted</span><span style={{ fontFamily: 'monospace' }}>NPR {consumed.toLocaleString()}</span></div>}
          {kept > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', fontSize: 10, color: '#4f46e5' }}><span>Advance Kept</span><span style={{ fontFamily: 'monospace' }}>NPR {kept.toLocaleString()}</span></div>}
          {billDue > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', fontSize: 10, color: '#dc2626', fontWeight: 700 }}><span>Remaining Due</span><span style={{ fontFamily: 'monospace' }}>NPR {billDue.toLocaleString()}</span></div>}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16, padding: '14px 16px 10px' }}>
        <div style={{ textAlign: 'center' }}><div style={{ borderBottom: '1.5px solid #94a3b8', height: 28, marginBottom: 4 }}></div><div style={{ fontSize: 9, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Received By</div></div>
        <div style={{ textAlign: 'center' }}><div style={{ borderBottom: '1.5px solid #94a3b8', height: 28, marginBottom: 4 }}></div><div style={{ fontSize: 9, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Cashier</div></div>
        <SignatureBlock
          image={school?.accountant_signature}
          name={school?.accountant_name}
          label="Authorized Signature"
        />
      </div>
      <div style={{ padding: '8px 16px 12px', textAlign: 'center' }}>
        <div style={{ height: 1, background: 'linear-gradient(90deg, transparent, #3b82f6, transparent)', marginBottom: 8 }}></div>
        <div style={{ fontSize: 10, fontWeight: 700, color: '#1e40af' }}>{school?.receipt_footer || 'Thank you for your payment!' }</div>
        <div style={{ fontSize: 8, color: '#9ca3af', marginTop: 3 }}>This is a computer-generated receipt. Please retain for your records.</div>
      </div>
    </div>
  );
}
