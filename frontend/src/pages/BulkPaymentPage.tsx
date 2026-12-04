import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import NepaliDateField from '../components/NepaliDateField';
import SearchableSelect from '../components/SearchableSelect';
import { payments, students, classrooms, academicYears, invoices, feeStructures } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import type { Student, Invoice, ClassRoom, AcademicYear, FeeStructure } from '../types';
import toast from 'react-hot-toast';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  LoadingState, EmptyState, SearchInput, Badge, Money, Field, themeInputCls,
} from '../components/CuteUI';

interface StudentRow {
  student: Student;
  invoices: Invoice[];
  totalBalance: number;
  totalPaid: number;
  totalDue: number;
  payAmount: number;
  selected: boolean;
  isPaid: boolean;
}

export default function BulkPaymentPage() {
  const navigate = useNavigate();
  const { currentYear } = useActiveAcademicYear();
  const [classRooms, setClassRooms] = useState<ClassRoom[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [studentRows, setStudentRows] = useState<StudentRow[]>([]);
  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'unpaid' | 'paid'>('all');

  const [form, setForm] = useState({
    class_room_id: 0,
    academic_year_id: 0,
    date: '',
    date_bs: '',
    payment_mode: 'cash',
    transaction_id: '',
    remarks: 'Bulk fee payment',
  });

  useEffect(() => {
    classrooms.list().then(r => setClassRooms(r.data.results || []));
    academicYears.list().then(r => setYears(r.data.results || []));
  }, []);

  useEffect(() => {
    if (currentYear) {
      setForm(f => ({ ...f, academic_year_id: currentYear.id }));
    }
  }, [currentYear?.id]);

  const loadStudents = async (classId: number) => {
    if (!classId) return;
    setLoading(true);
    setStudentRows([]);
    setStructures([]);
    try {
      const [studentsRes, structRes] = await Promise.all([
        students.list({ current_class: classId, page_size: 500 }),
        feeStructures.list({ class_room: classId }).catch(() => ({ data: { results: [] } })),
      ]);
      const classStudents = studentsRes.data.results || [];
      setStructures(structRes.data.results || []);

      if (classStudents.length === 0) {
        toast.error('No students found in this class');
        setLoading(false);
        return;
      }

      const invoicePromises = classStudents.map(s =>
        invoices.list({ student: s.id }).catch(() => ({ data: { results: [] } }))
      );
      const invoiceResults = await Promise.all(invoicePromises);

      const rows: StudentRow[] = classStudents.map((student, idx) => {
        const invs = (invoiceResults[idx].data.results || []) as Invoice[];
        const unpaidInvs = invs.filter(i => i.status !== 'paid');
        const totalBal = invs.reduce((sum, inv) => sum + Number(inv.balance || 0), 0);
        const totalPaid = invs.reduce((sum, inv) => sum + Number(inv.amount_paid || 0), 0);
        const totalDue = Math.max(0, totalBal);
        return {
          student,
          invoices: unpaidInvs,
          totalBalance: totalBal,
          totalPaid,
          totalDue,
          payAmount: totalDue,
          selected: totalDue > 0,
          isPaid: totalDue === 0 && invs.length > 0,
        };
      });

      setStudentRows(rows);
      toast.success(`Loaded ${rows.length} students`);
    } catch (err) {
      toast.error('Failed to load student data');
    } finally {
      setLoading(false);
    }
  };

  const handleClassSelect = (classId: number) => {
    setForm(f => ({ ...f, class_room_id: classId }));
    if (classId) loadStudents(classId);
  };

  const toggleStudent = (idx: number) => {
    setStudentRows(prev => prev.map((d, i) => i === idx ? { ...d, selected: !d.selected } : d));
  };

  const toggleAll = () => {
    const anyUnselected = filteredRows.some(d => !d.selected && d.totalDue > 0);
    setStudentRows(prev => prev.map(d => ({ ...d, selected: anyUnselected ? d.totalDue > 0 : false })));
  };

  const updatePayAmount = (idx: number, amount: number) => {
    setStudentRows(prev => prev.map((d, i) => i === idx ? { ...d, payAmount: amount } : d));
  };

  const filteredRows = studentRows.filter(d => {
    if (activeTab === 'unpaid' && d.totalDue <= 0) return false;
    if (activeTab === 'paid' && !d.isPaid) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return d.student.full_name?.toLowerCase().includes(q) ||
             d.student.admission_no?.toLowerCase().includes(q);
    }
    return true;
  });

  const selectedRows = studentRows.filter(d => d.selected && d.totalDue > 0);
  const totalAmount = selectedRows.reduce((sum, d) => sum + d.payAmount, 0);
  const unpaidCount = studentRows.filter(d => d.totalDue > 0).length;
  const paidCount = studentRows.filter(d => d.isPaid).length;

  const handleSubmit = async () => {
    if (!form.class_room_id) { toast.error('Class is required'); return; }
    if (!form.date) { toast.error('Payment date is required'); return; }
    if (!form.payment_mode) { toast.error('Payment method is required'); return; }
    if (selectedRows.length === 0) {
      toast.error('Please select at least one student');
      return;
    }

    setSubmitting(true);
    try {
      const paymentsPayload = selectedRows.map(d => {
        // Send ALL unpaid items (not just up to payAmount) so the backend
        // allocation engine can settle non-monthly fees first and keep any
        // shortfall due ONLY in the monthly fee. Backend ignores per-item
        // `amount` and allocates the total `amount` monthly-last.
        const invoiceItems: any[] = [];
        for (const inv of d.invoices) {
          for (const item of inv.items) {
            const itemBal = Math.max(0, (Number(item.amount) || 0) - (Number(item.discount) || 0) + (Number(item.fine) || 0) - (Number(item.amount_paid) || 0));
            if (itemBal <= 0) continue;
            invoiceItems.push({
              invoice_id: inv.id,
              fee_head_id: item.fee_head,
              amount: itemBal,
              month: item.month || '',
            });
          }
        }
        return { student_id: d.student.id, amount: d.payAmount, discount: 0, invoice_items: invoiceItems };
      });

      await payments.bulkRecord({
        academic_year_id: form.academic_year_id,
        date: form.date,
        payment_mode: form.payment_mode,
        transaction_id: form.transaction_id,
        remarks: form.remarks,
        payments: paymentsPayload,
      });

      toast.success(`${selectedRows.length} payments recorded!`);
      navigate('/payments');
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to record payments');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedClassName = classRooms.find(c => c.id === form.class_room_id)?.name || '';

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="💸" title="Bulk Fee Payment"
        subtitle="Select a class, pay fees for all students at once — one big happy tap 💙"
        badge={{ emoji: '👥', value: studentRows.length > 0 ? studentRows.length : '---', label: 'Students' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="👥" label="Students" value={studentRows.length > 0 ? studentRows.length : '---'} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="⚠️" label="Unpaid" value={unpaidCount} tint="bg-rose-400" />
        <StatCard dense theme={THEMES.sky} emoji="✅" label="Paid" value={paidCount} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Total Pay" value={`Rs. ${totalAmount.toLocaleString()}`} tint="bg-amber-400" />
        <StatCard dense theme={THEMES.sky} emoji="📚" label="Selected" value={selectedRows.length} tint="bg-violet-400" />
      </div>

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="🧾" title="Payment Details" sub="Set the date and mode, then pick a class" />
          <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <NepaliDateField label="Payment Date (BS) *" value={form.date_bs || ''} onChange={v => setForm({...form, date_bs: v})} onAdChange={v => setForm({...form, date: v})} required />
              {form.date && <p className="text-[10px] text-slate-400 mt-1 font-medium">AD: {form.date}</p>}
            </div>
            <div>
              <Field label="Payment Mode">
                <SearchableSelect
                  value={form.payment_mode}
                  onChange={(val) => setForm({...form, payment_mode: val})}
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
                  ]}
                />
              </Field>
            </div>
            <div>
              <Field label="Remarks">
                <input className={themeInputCls(THEMES.sky)} value={form.remarks} onChange={e => setForm({...form, remarks: e.target.value})} placeholder="Optional notes" />
              </Field>
            </div>
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="🏫" title="Select Class" sub="Click a class to load its students" />
          <div className="mt-3 grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-2">
            {classRooms.map(c => {
              const isSelected = form.class_room_id === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => handleClassSelect(c.id)}
                  disabled={loading}
                  className={`group relative flex flex-col items-center justify-center p-2 rounded-2xl border transition-all duration-200 ${
                    isSelected
                      ? `bg-gradient-to-br from-sky-400 to-indigo-500 text-white shadow-lg shadow-sky-200/50 border-transparent scale-105`
                      : 'bg-white border-slate-100 text-slate-600 hover:border-sky-200 hover:bg-sky-50 hover:shadow-md hover:-translate-y-0.5'}`}>
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center mb-1 ${isSelected ? 'bg-white/20' : 'bg-sky-50 group-hover:bg-sky-100'}`}>
                    <span className="text-sm">💗</span>
                  </div>
                  <span className={`text-[10px] font-bold leading-tight truncate max-w-full ${isSelected ? 'text-white' : 'text-slate-600'}`}>{c.name}</span>
                  {isSelected && <span className="absolute -top-1 -right-1 w-4 h-4 bg-white rounded-full flex items-center justify-center shadow-sm text-[9px] text-emerald-500">✓</span>}
                </button>
              );
            })}
          </div>
        </div>
      </Panel>

      {structures.length > 0 && (
        <Panel>
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 flex-wrap">
            <SectionTitle emoji="📚" title={`Fee Structure — ${selectedClassName}`} sub={`${structures.length} fee head${structures.length === 1 ? '' : 's'}`} />
          </div>
          <div className="p-4">
            <div className="flex flex-wrap gap-2">
              {structures.map(s => (
                <div key={s.id} className="group relative overflow-hidden bg-white/80 border border-slate-100 rounded-2xl px-3 py-2 flex items-center gap-2.5 hover:shadow-md hover:border-sky-200 transition-all">
                  <div className="absolute -top-4 -right-4 w-10 h-10 rounded-full bg-sky-200/40 blur-xl" />
                  <div className="relative w-7 h-7 bg-gradient-to-br from-sky-400 to-indigo-500 rounded-xl flex items-center justify-center shrink-0">
                    <span className="text-[10px] text-white">💰</span>
                  </div>
                  <div className="relative">
                    <p className="text-[11px] font-bold text-slate-700 leading-tight">{s.fee_head_name}</p>
                    <p className="font-mono text-[11px] font-extrabold text-sky-600">Rs. {Number(s.amount).toLocaleString()}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Panel>
      )}

      {loading && (
        <Panel>
          <LoadingState theme={THEMES.sky} label="Loading students..." />
        </Panel>
      )}

      {!loading && studentRows.length > 0 && (
        <Panel>
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3 flex-wrap">
              <SectionTitle emoji="👨‍🎓" title={`${selectedClassName} Students`} sub={`${studentRows.length} student${studentRows.length === 1 ? '' : 's'}`} />
              <div className="flex gap-1.5">
                {(['all', 'unpaid', 'paid'] as const).map(tab => (
                  <button key={tab} onClick={() => setActiveTab(tab)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-all ${
                      activeTab === tab
                        ? `${THEMES.sky.chip} text-white shadow-md ${THEMES.sky.chipShadow}`
                        : 'bg-white text-slate-500 border border-slate-100 hover:bg-slate-50'}`}>
                    {tab === 'all' && `✨ All (${studentRows.length})`}
                    {tab === 'unpaid' && `⚠️ Unpaid (${unpaidCount})`}
                    {tab === 'paid' && `✅ Paid (${paidCount})`}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search name or ID..." />
              <button onClick={toggleAll}
                className="px-3 py-2.5 rounded-2xl text-[11px] font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 transition-colors border border-sky-100">
                ↔️ Toggle All
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[52vh] overflow-y-auto">
            <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Bulk Fee Payment</caption>
              <thead className="sticky top-0 z-10 border-b border-slate-100 bg-slate-50/95 backdrop-blur">
                <tr>
                  <Th className="w-10">
                    <button onClick={toggleAll}
                      className="w-5 h-5 rounded-lg border-2 border-sky-200 flex items-center justify-center hover:bg-sky-100 transition-colors">
                      <span className="text-[9px] text-sky-500">✓</span>
                    </button>
                  </Th>
                  <Th className="w-8">#</Th>
                  <Th>Student</Th>
                  <Th align="right">Total</Th>
                  <Th align="right">Paid</Th>
                  <Th align="right">Due</Th>
                  <Th className="text-center">Status</Th>
                  <Th align="right">Pay</Th>
                  <Th className="text-center" />
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((d, idx) => {
                  const originalIdx = studentRows.indexOf(d);
                  return (
                    <Tr key={d.student.id} theme={THEMES.sky}>
                      <td className="px-3 py-2.5">
                        <button onClick={() => toggleStudent(originalIdx)}
                          className={`w-4 h-4 rounded-lg border-2 flex items-center justify-center transition-all ${
                            d.selected ? 'bg-sky-500 border-sky-500 text-white' : 'border-slate-300 hover:border-sky-400 bg-white'}`}>
                          {d.selected && <span className="text-[8px]">✓</span>}
                        </button>
                      </td>
                      <td className="px-3 py-2.5 text-slate-400 font-mono text-[10px]">{idx + 1}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`w-8 h-8 rounded-xl bg-gradient-to-br ${d.isPaid ? 'from-emerald-400 to-teal-500' : d.totalDue > 0 ? 'from-rose-400 to-amber-400' : 'from-slate-300 to-slate-400'} flex items-center justify-center text-white font-bold text-xs shrink-0`}>
                            {d.student.full_name?.charAt(0)}
                          </span>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-700 text-xs leading-tight truncate">{d.student.full_name}</p>
                            <p className="text-[10px] text-slate-400 font-mono">{d.student.admission_no}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right"><Money value={d.totalPaid + d.totalDue} tone="slate" /></td>
                      <td className="px-3 py-2.5 text-right"><Money value={d.totalPaid} tone="emerald" /></td>
                      <td className="px-3 py-2.5 text-right">
                        {d.totalDue > 0
                          ? <Money value={d.totalDue} tone="rose" strong />
                          : <span className="text-xs text-slate-300 font-bold">—</span>}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {d.isPaid ? (
                          <Badge tone="emerald">✅ PAID</Badge>
                        ) : d.totalDue > 0 ? (
                          <Badge tone="rose">⚠️ DUE</Badge>
                        ) : (
                          <span className="text-slate-300 text-[10px]">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {d.totalDue > 0 ? (
                          <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl px-2 py-1 focus-within:ring-2 focus-within:ring-sky-400/30 focus-within:border-sky-300">
                            <span className="text-slate-400 text-[10px]">Rs.</span>
                            <input type="number" className="w-16 bg-transparent text-right text-xs font-bold text-slate-800 focus:outline-none font-mono"
                              value={d.payAmount || ''} onChange={e => updatePayAmount(originalIdx, Number(e.target.value))} placeholder="0" />
                          </div>
                        ) : <span className="text-slate-300">—</span>}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {d.totalDue > 0 && (
                          <button onClick={() => updatePayAmount(originalIdx, d.totalDue)}
                            className="px-2.5 py-1 rounded-xl text-[9px] font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 transition-colors">
                            FULL
                          </button>
                        )}
                      </td>
                    </Tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {selectedRows.length > 0 && (
            <div className="px-4 py-3 border-t border-slate-100 bg-gradient-to-r from-sky-50 to-indigo-50 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3 flex-wrap">
                <Badge tone="sky">{selectedRows.length} students selected</Badge>
                <Money value={totalAmount} tone="emerald" strong />
              </div>
              <button onClick={handleSubmit} disabled={submitting || !form.date}
                className="inline-flex items-center gap-2 bg-gradient-to-r from-sky-500 to-indigo-500 text-white px-5 py-2.5 rounded-2xl font-bold text-xs transition-all shadow-lg shadow-sky-200/50 disabled:opacity-50">
                {submitting ? <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <span>✓</span>}
                {submitting ? 'Processing...' : 'Submit Payment' }
              </button>
            </div>
          )}
        </Panel>
      )}

      {!loading && !form.class_room_id && (
        <Panel>
          <EmptyState theme={THEMES.sky} emoji="🏫" title="Select a class above to load students"
            hint="Tap any class chip to pull in its students and their balances." />
        </Panel>
      )}

      {!loading && studentRows.length === 0 && form.class_room_id > 0 && (
        <Panel>
          <EmptyState theme={THEMES.sky} emoji="📄" title="No invoices found in this class"
            hint="Students will appear once they have invoices." />
        </Panel>
      )}
    </div>
  );
}