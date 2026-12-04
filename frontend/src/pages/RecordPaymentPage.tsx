import { useEffect, useState, useRef } from 'react';
import { apiError } from '../utils/apiError';
import { useNavigate } from 'react-router-dom';
import NepaliDateField from '../components/NepaliDateField';
import SearchableSelect from '../components/SearchableSelect';
import toast from 'react-hot-toast';
import { payments, students, invoices, academicYears } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import type { Student, Invoice, AcademicYear } from '../types';
import {
  THEMES, PageHeader, Panel, SectionTitle, Th, Tr,
  LoadingState, EmptyState, Badge, Money, Field, themeInputCls,
} from '../components/CuteUI';

export default function RecordPaymentPage() {
  const navigate = useNavigate();
  const { currentYear } = useActiveAcademicYear();
  const [allStudents, setAllStudents] = useState<Student[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<number>(0);
  const [studentInvoices, setStudentInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(false);

  // Student search state
  const [searchQuery, setSearchQuery] = useState('');
  const [showStudentDropdown, setShowStudentDropdown] = useState(false);
  const [selectedStudentObj, setSelectedStudentObj] = useState<Student | null>(null);
  const studentDropdownRef = useRef<HTMLDivElement>(null);

  const [form, setForm] = useState({
    student_id: 0,
    academic_year_id: 0,
    date: '',
    date_bs: '',
    amount: 0,
    payment_mode: 'cash',
    transaction_id: '',
    discount: 0,
    remarks: '',
  });

  const [selectedItems, setSelectedItems] = useState<Record<string, number>>({});

  useEffect(() => {
    students.list({ page_size: 500 }).then(r => setAllStudents(r.data.results || []));
    academicYears.list().then(r => setYears(r.data.results || []));
  }, []);

  useEffect(() => {
    if (currentYear) {
      setForm(f => ({ ...f, academic_year_id: currentYear.id }));
    }
  }, [currentYear?.id]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (studentDropdownRef.current && !studentDropdownRef.current.contains(e.target as Node)) {
        setShowStudentDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getFilteredStudents = () => {
    if (!searchQuery.trim()) return allStudents.slice(0, 20);
    const q = searchQuery.toLowerCase();
    return allStudents.filter(s =>
      s.full_name?.toLowerCase().includes(q) ||
      s.admission_no?.toLowerCase().includes(q) ||
      s.first_name?.toLowerCase().includes(q) ||
      s.last_name?.toLowerCase().includes(q)
    ).slice(0, 30);
  };

  const selectStudent = (s: Student) => {
    setSelectedStudentObj(s);
    setSelectedStudent(s.id);
    setSearchQuery('');
    setShowStudentDropdown(false);
  };

  const clearStudent = () => {
    setSelectedStudentObj(null);
    setSelectedStudent(0);
    setSearchQuery('');
    setStudentInvoices([]);
    setSelectedItems({});
  };

  useEffect(() => {
    if (selectedStudent) {
      setLoading(true);
      invoices.list({ student: selectedStudent, status: 'unpaid' })
        .then(res => setStudentInvoices(res.data.results || []))
        .finally(() => setLoading(false));
    }
  }, [selectedStudent]);

  const totalAllocated = Object.values(selectedItems).reduce((sum, v) => sum + v, 0);

  const handleSubmit = async () => {
    if (!selectedStudent) { toast.error('Student is required'); return; }
    if (form.amount <= 0) { toast.error('Amount must be greater than 0'); return; }
    if (!form.date_bs) { toast.error('Payment date is required'); return; }
    if (!form.payment_mode) { toast.error('Payment method is required'); return; }

    const invoiceItems = Object.entries(selectedItems)
      .filter(([, amt]) => amt > 0)
      .map(([key, amount]) => {
        const [invId, fhId, ...monthParts] = key.split('-');
        return { invoice_id: Number(invId), fee_head_id: Number(fhId), amount, month: monthParts.join('-') || '' };
      });

    if (invoiceItems.length === 0) {
      toast.error('Please allocate payment to at least one item');
      return;
    }

    try {
      const idempotencyKey = (typeof crypto !== 'undefined' && (crypto as any).randomUUID)
        ? (crypto as any).randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      await payments.record({
        ...form,
        student_id: selectedStudent,
        invoice_items: invoiceItems,
        idempotency_key: idempotencyKey,
      });
      toast.success('Payment recorded successfully');
      navigate('/payments');
    } catch (err: any) {
      const msg = apiError(err, 'Payment failed');
      toast.error(msg);
    }
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="💵" title="Record Payment"
        subtitle="Record a new payment against student invoices — one happy receipt at a time 💙"
        badge={{ emoji: '🧾', value: selectedStudentObj?.admission_no || '—', label: 'Student' }} />

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="👤" title="Search Student" sub="Find the student this payment belongs to" />

          <div className="mt-3" ref={studentDropdownRef}>
            {selectedStudentObj ? (
              <div className="flex items-center gap-3 p-3 bg-sky-50/80 border border-sky-200 rounded-2xl">
                <div className="w-10 h-10 bg-gradient-to-br from-sky-400 to-indigo-500 rounded-2xl flex items-center justify-center text-white font-bold text-sm shadow-md">
                  {selectedStudentObj.full_name?.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-slate-800 text-sm truncate">{selectedStudentObj.full_name}</p>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    <Badge tone="sky">{selectedStudentObj.admission_no}</Badge>
                    <span className="text-[10px] text-slate-500">{selectedStudentObj.class_room_name}{selectedStudentObj.section_name ? ` - ${selectedStudentObj.section_name}` : ''}</span>
                    {selectedStudentObj.student_type_name && <span className="text-[10px] text-slate-400">({selectedStudentObj.student_type_name})</span>}
                  </div>
                </div>
                <button onClick={clearStudent} className="p-1.5 rounded-xl bg-white text-slate-400 hover:text-rose-500 hover:bg-rose-50 border border-slate-200 transition-all" title="Clear selection">
                  ✕
                </button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <span className="text-sky-500">🔍</span>
                  </div>
                  <input
                    type="text"
                    className={`${themeInputCls(THEMES.sky)} pl-12 pr-10`}
                    placeholder="Search by student name or admission number..."
                    value={searchQuery}
                    onChange={e => { setSearchQuery(e.target.value); setShowStudentDropdown(true); }}
                    onFocus={() => setShowStudentDropdown(true)}
                  />
                  {searchQuery && (
                    <button onClick={() => { setSearchQuery(''); setShowStudentDropdown(false); }} className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-400 hover:text-slate-600">
                      ✕
                    </button>
                  )}
                </div>
                {showStudentDropdown && (
                  <div className="absolute z-50 w-full mt-1 bg-white border border-sky-200 rounded-2xl shadow-xl max-h-64 overflow-y-auto">
                    {getFilteredStudents().length === 0 ? (
                      <div className="px-4 py-6 text-center">
                        <div className="w-12 h-12 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-2 text-2xl">👤</div>
                        <p className="text-sm text-slate-500 font-medium">No students found</p>
                        <p className="text-xs text-slate-400 mt-0.5">Try a different name or admission number</p>
                      </div>
                    ) : (
                      getFilteredStudents().map(s => (
                        <button
                          key={s.id}
                          className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-sky-50/70 transition-colors text-left border-b border-slate-50 last:border-0"
                          onClick={() => selectStudent(s)}
                        >
                          <div className="w-9 h-9 bg-gradient-to-br from-sky-400 to-indigo-500 rounded-xl flex items-center justify-center text-white font-bold text-xs shrink-0">
                            {s.full_name?.charAt(0)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-slate-800 text-sm truncate">{s.full_name}</p>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[10px] bg-sky-50 text-sky-700 font-semibold px-1.5 py-0.5 rounded-lg border border-sky-100">{s.admission_no}</span>
                              <span className="text-[10px] text-slate-500">{s.class_room_name}{s.section_name ? ` - ${s.section_name}` : ''}</span>
                            </div>
                          </div>
                          <span className="w-4 h-4 text-sky-500 shrink-0">→</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <NepaliDateField label="Payment Date (BS) *" value={form.date_bs || ''} onChange={v => setForm({...form, date_bs: v})} onAdChange={v => setForm({...form, date: v})} required />
              {form.date && <span className="text-[10px] text-slate-400 mt-0.5 block">AD: {form.date}</span>}
            </div>
            <div>
              <Field label="Payment Mode">
                <SearchableSelect value={form.payment_mode} onChange={(val) => setForm({...form, payment_mode: val})}
                  placeholder="Select"
                  options={[
                    { value: 'cash', label: 'Cash' },
                    { value: 'bank', label: 'Bank Transfer' },
                    { value: 'cheque', label: 'Cheque' },
                    { value: 'esewa', label: 'eSewa' },
                    { value: 'khalti', label: 'Khalti' },
                    { value: 'ime_pay', label: 'IME Pay' },
                    { value: 'connect_ips', label: 'ConnectIPS' },
                    { value: 'other', label: 'Other' }
                  ]} />
              </Field>
            </div>
            <div>
              <Field label="Total Amount (Rs.)">
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm font-semibold pointer-events-none">Rs.</span>
                  <input type="number" className={`${themeInputCls(THEMES.sky)} pl-10`} value={form.amount || ''} onChange={e => setForm({...form, amount: Number(e.target.value)})} />
                </div>
              </Field>
            </div>
            <div>
              <Field label="Transaction ID (optional)">
                <input className={themeInputCls(THEMES.sky)} value={form.transaction_id} onChange={e => setForm({...form, transaction_id: e.target.value})} placeholder="e.g. TXN123456" />
              </Field>
            </div>
            <div className="col-span-2">
              <Field label="Remarks">
                <input className={themeInputCls(THEMES.sky)} value={form.remarks} onChange={e => setForm({...form, remarks: e.target.value})} placeholder="Optional notes" />
              </Field>
            </div>
          </div>
        </div>
      </Panel>

      {selectedStudent > 0 && (
        <Panel>
          <div className="p-4">
            <SectionTitle emoji="🧮" title="Allocate to Invoices"
              sub="Spread the received amount across the open fee items" />

            <div className="mt-3">
              {loading ? (
                <LoadingState theme={THEMES.sky} label="Loading invoices..." />
              ) : studentInvoices.length === 0 ? (
                <EmptyState theme={THEMES.sky} emoji="📭" title="No unpaid invoices for this student"
                  hint="All invoices are already settled." />
              ) : (
                <div className="overflow-x-auto -mx-4 -mb-4">
                  <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Record Payment</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th>Invoice</Th>
                        <Th>Fee Head</Th>
                        <Th>Month</Th>
                        <Th align="right">Amount</Th>
                        <Th align="right">Allocate (Rs.)</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {studentInvoices.map(inv =>
                        inv.items.map(item => {
                          const key = `${inv.id}-${item.fee_head}-${item.month || ''}`;
                          return (
                            <Tr key={key} theme={THEMES.sky}>
                              <td className="px-3 py-2.5">
                                <span className="font-mono text-[11px] font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-lg">{inv.invoice_no}</span>
                              </td>
                              <td className="px-3 py-2.5 font-bold text-slate-700">{item.fee_head_name}</td>
                              <td className="px-3 py-2.5 text-xs text-slate-500">{item.month || '-' }</td>
                              <td className="px-3 py-2.5 text-right"><Money value={item.amount} tone="slate" strong /></td>
                              <td className="px-3 py-2.5 text-right">
                                <input
                                  type="number"
                                  className="w-28 px-2.5 py-1.5 border border-slate-200 rounded-xl text-sm text-right focus:outline-none focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300 transition-all"
                                  value={selectedItems[key] || ''}
                                  onChange={e => setSelectedItems({...selectedItems, [key]: Number(e.target.value)})}
                                  placeholder="0"
                                />
                              </td>
                            </Tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="mt-4 flex justify-between items-center gap-3 flex-wrap p-4 bg-gradient-to-r from-sky-50 to-indigo-50 rounded-2xl border border-sky-100">
              <div>
                <span className="text-[10px] text-slate-400 uppercase tracking-wider font-extrabold">Total Allocated</span>
                <div className="mt-0.5">
                  <Money value={totalAllocated} tone="emerald" strong />
                </div>
              </div>
              <div className="flex gap-2">
                <button className="px-4 py-2.5 text-sm font-bold text-slate-500 hover:text-slate-700 rounded-2xl hover:bg-white transition-colors" onClick={() => navigate('/payments')}>
                  Cancel
                </button>
                <button onClick={handleSubmit}
                  className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all">
                  <span>✅</span> Save Payment
                </button>
              </div>
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}
