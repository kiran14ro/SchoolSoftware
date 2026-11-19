import { useEffect, useState } from 'react';
import { reports, classrooms, academicYears, invoices } from '../api';
import type { OutstandingResult, ClassRoom, AcademicYear } from '../types';
import SearchableSelect from '../components/SearchableSelect';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import toast from 'react-hot-toast';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, LoadingState,
  EmptyState, Badge, Money, Field, themeInputCls,
} from '../components/CuteUI';

export default function CollectionPage() {
  const { currentYear } = useActiveAcademicYear();
  const [selectedStudent, setSelectedStudent] = useState<number>(0);
  const [students, setStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedYear, setSelectedYear] = useState<number>(0);
  const [years, setYears] = useState<AcademicYear[]>([]);

  useEffect(() => {
    academicYears.list().then(r => {
      setYears(r.data.results || []);
    });
  }, []);

  useEffect(() => {
    if (currentYear && !selectedYear) {
      setSelectedYear(currentYear.id);
    }
  }, [currentYear?.id]);

  useEffect(() => {
    setLoading(true);
    const params: Record<string, any> = {};
    if (selectedYear) params.academic_year = selectedYear;
    if (selectedStudent) params.student_id = selectedStudent;

    reports.collection(params)
      .then(res => {
        setMonthlyFeeSummary(res.data.monthwise_fee_summary || []);
        setCollectionSummary(res.data.summary || {});
      })
      .finally(() => setLoading(false));
  }, [selectedYear, selectedStudent]);

  const [monthlyFeeSummary, setMonthlyFeeSummary] = useState<any[]>([]);
  const [collectionSummary, setCollectionSummary] = useState<any>({});

  const handleExport = () => {
    const params = new URLSearchParams();
    if (selectedYear) params.set('academic_year', String(selectedYear));
    if (selectedStudent) params.set('student_id', String(selectedStudent));
    window.open(`/api/reports/collection/?${params}&format=xlsx`, '_blank');
  };

  const BS_MONTHS = ['Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];

  const totalCollected = monthlyFeeSummary.reduce((s: number, m: any) => s + (Number(m.total_paid) || 0), 0);
  const totalOutstanding = monthlyFeeSummary.reduce((s: number, m: any) => s + (Number(m.total_due) || 0), 0);
  const overdueCount = monthlyFeeSummary.filter((m: any) => m.status === 'overdue').length;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="📅" title="Monthly Fee Summary"
        subtitle="Track overdue fees and monthly payment status — month by month 🌈"
        badge={{ emoji: '🧾', value: monthlyFeeSummary.length, label: 'Students' }} />

      <div className="flex justify-end">
        <button onClick={handleExport}
          className="px-4 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all flex items-center gap-2">
          <span>⬇️</span> Export Excel
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="👥" label="Students" value={monthlyFeeSummary.length} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Collected" value={`Rs. ${totalCollected.toLocaleString()}`} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="⏰" label="Overdue" value={overdueCount} tint="bg-rose-400" />
        <StatCard dense theme={THEMES.sky} emoji="⚠️" label="Outstanding" value={`Rs. ${totalOutstanding.toLocaleString()}`} tint="bg-amber-400" />
        <StatCard dense theme={THEMES.sky} emoji="📆" label="Session" value={selectedYear || 'All'} tint="bg-violet-400" />
      </div>

      {(students.length > 0 || years.length > 0) && (
        <Panel>
          <div className="p-4">
            <SectionTitle emoji="🎛️" title="Filters" sub="Narrow the summary by student or session" />
            <div className="mt-3 flex flex-wrap gap-3 items-end">
              {students.length > 0 && (
                <div className="min-w-[200px] flex-1">
                  <Field label="Select Student">
                    <SearchableSelect
                      placeholder="All Students"
                      value={selectedStudent}
                      onChange={(val) => setSelectedStudent(Number(val))}
                      options={[
                        { value: 0, label: 'All Students' },
                        ...students.map(s => ({ value: s.id, label: `${s.admission_no} - ${s.full_name} - ${s.class_room_name}` }))
                      ]}
                    />
                  </Field>
                </div>
              )}

              <div className="min-w-[160px] flex-1">
                <Field label="Academic Year">
                  <SearchableSelect
                    placeholder="All Years"
                    value={selectedYear}
                    onChange={(val) => setSelectedYear(Number(val))}
                    options={[{ value: 0, label: 'All Years' }, ...years.map(y => ({ value: y.id, label: y.name }))]}
                  />
                </Field>
              </div>
            </div>
          </div>
        </Panel>
      )}

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="📊" title="Monthly Fee Summary by Month"
            sub="Each card shows a student's fee, paid and due amount per B.S. month" />
          <div className="mt-3">
            {loading ? (
              <LoadingState theme={THEMES.sky} label="Crunching the numbers…" />
            ) : !monthlyFeeSummary.length ? (
              <EmptyState theme={THEMES.sky} emoji="📅" title="No fee data found"
                hint="No collections recorded for the selected filters." />
            ) : (
              <div className="space-y-2.5">
                {monthlyFeeSummary.map((invoice, idx) => (
                  <div key={invoice.invoice_id}
                    className={`relative overflow-hidden rounded-2xl border transition-all duration-200 ${
                      invoice.status === 'unpaid' || invoice.status === 'overdue' || invoice.total_due === invoice.total_invoice
                        ? 'bg-rose-50/50 border-rose-100'
                        : 'bg-white/70 border-slate-100 hover:border-sky-200 hover:shadow-md'}`}>
                    <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${invoice.status === 'paid' || invoice.status === 'partial' ? 'bg-emerald-400' : invoice.status === 'overdue' ? 'bg-rose-500' : 'bg-amber-400'}`} />
                    <div className="p-4 pl-5">
                      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-3">
                            <span className="w-10 h-10 bg-gradient-to-br from-sky-500 to-indigo-500 rounded-2xl flex items-center justify-center text-white font-bold text-sm shadow-md shrink-0">
                              {invoice.admission_no.charAt(0)}
                            </span>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-800 text-sm truncate">{invoice.full_name}</p>
                              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                🆔 {invoice.admission_no} · 📚 {invoice.class_name}
                              </p>
                            </div>
                            <div className="hidden lg:block shrink-0">
                              <Badge tone={invoice.status === 'paid' || invoice.status === 'partial' ? 'emerald' : invoice.status === 'overdue' ? 'rose' : 'amber'}>
                                {(invoice.status === 'partial' ? 'paid' : invoice.status) as string}
                              </Badge>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 lg:min-w-fit">
                          {invoice.items_by_month && invoice.items_by_month.map((item: any, i: number) => {
                            const isOverdue = BS_MONTHS.indexOf(item.month) < BS_MONTHS.indexOf(BS_MONTHS[6]);
                            return (
                              <div key={i}
                                className={`text-center p-2.5 rounded-2xl border transition-all ${
                                  item.due > 0
                                    ? isOverdue ? 'bg-rose-50 border-rose-200' : 'bg-amber-50 border-amber-200'
                                    : 'bg-emerald-50 border-emerald-200'}`}>
                                <p className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wide mb-1.5">{item.month}</p>
                                <p className="text-[11px] font-semibold text-slate-700 mb-1 truncate">{item.fee_head_name}</p>
                                <div className="flex flex-col items-center gap-0.5">
                                  <Money value={item.amount} tone="slate" />
                                  <Money value={item.paid} tone="emerald" strong />
                                  {item.due > 0 && <Money value={item.due} tone="rose" strong />}
                                </div>
                                {isOverdue && item.due > 0 && (
                                  <div className="mt-1.5">
                                    <Badge tone="rose">⚠️ Overdue</Badge>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <div className="min-w-[150px] shrink-0">
                          <p className="text-[10px] text-slate-400 uppercase font-extrabold tracking-wider mb-1.5">Totals</p>
                          <div className="flex flex-col items-start gap-0.5">
                            <span className="text-[11px] text-slate-500">Fee: <Money value={invoice.total_invoice} tone="slate" /></span>
                            <span className="text-[11px] text-slate-500">Paid: <Money value={invoice.total_paid} tone="emerald" strong /></span>
                            {invoice.total_due > 0 && (
                              <span className="text-[11px] text-slate-500">Due: <Money value={invoice.total_due} tone="rose" strong /></span>
                            )}
                          </div>
                          <div className="mt-1.5">
                            <Badge tone={invoice.status === 'paid' || invoice.status === 'partial' ? 'emerald' : 'rose'}>
                              {(invoice.status === 'partial' ? 'paid' : invoice.status) as string}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </Panel>
    </div>
  );
}
