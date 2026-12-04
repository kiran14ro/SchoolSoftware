import { useEffect, useState } from 'react';
import { reports, classrooms, academicYears } from '../api';
import type { OutstandingResult, ClassRoom, AcademicYear } from '../types';
import SearchableSelect from '../components/SearchableSelect';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  LoadingState, EmptyState, Badge, Money, Field,
} from '../components/CuteUI';

export default function ReportsPage() {
  const { currentYear } = useActiveAcademicYear();
  const [outstanding, setOutstanding] = useState<OutstandingResult[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [classRooms, setClassRooms] = useState<ClassRoom[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [selectedClass, setSelectedClass] = useState<number>(0);
  const [selectedYear, setSelectedYear] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    classrooms.list().then(r => setClassRooms(r.data.results || []));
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
    const params: Record<string, any> = {};
    if (selectedYear) params.academic_year = selectedYear;
    if (selectedClass) params.class_room = selectedClass;

    setLoading(true);
    reports.outstanding(params)
      .then(res => {
        setOutstanding(res.data.results || []);
        setSummary(res.data.summary || {});
      })
      .finally(() => setLoading(false));
  }, [selectedYear, selectedClass]);

  const handleExport = () => {
    const params = new URLSearchParams();
    if (selectedYear) params.set('academic_year', String(selectedYear));
    if (selectedClass) params.set('class_room', String(selectedClass));
    window.open(`/api/reports/outstanding/?${params}&format=xlsx`, '_blank');
  };

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="📈" title="Reports"
        subtitle="Generate and view system reports — clear numbers, happy teachers 📊"
        badge={{ emoji: '📄', value: outstanding.length, label: 'Rows' }} />

      <div className="flex justify-end">
        <button onClick={handleExport}
          className="px-4 py-2.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-2xl text-sm font-bold shadow-lg shadow-sky-200/50 hover:shadow-xl hover:scale-105 active:scale-95 transition-all flex items-center gap-2">
          <span>⬇️</span> Export Excel
        </button>
      </div>

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="🎛️" title="Filters" sub="Pick a session and class to slice the report" />
          <div className="mt-3 flex flex-wrap gap-3 items-end">
            <div className="min-w-[180px] flex-1">
              <Field label="Academic Year">
                <SearchableSelect className="" value={selectedYear} onChange={(val) => setSelectedYear(Number(val))}
                  placeholder="All Years"
                  options={[
                    { value: 0, label: 'All Years' },
                    ...years.map(y => ({ value: y.id, label: y.name }))
                  ]} />
              </Field>
            </div>
            <div className="min-w-[180px] flex-1">
              <Field label="Class">
                <SearchableSelect className="" value={selectedClass} onChange={(val) => setSelectedClass(Number(val))}
                  placeholder="All Classes"
                  options={[
                    { value: 0, label: 'All Classes' },
                    ...classRooms.map(c => ({ value: c.id, label: c.name }))
                  ]} />
              </Field>
            </div>
          </div>
        </div>
      </Panel>

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          <StatCard dense theme={THEMES.sky} emoji="👥" label="Total Students" value={summary.total_students} tint="bg-sky-400" />
          <StatCard dense theme={THEMES.sky} emoji="⚠️" label="Total Outstanding" value={`Rs. ${Number(summary.total_outstanding || 0).toLocaleString()}`} tint="bg-rose-400" />
          <StatCard dense theme={THEMES.sky} emoji="📓" label="Total Credit" value={`Rs. ${Number(summary.total_credit || 0).toLocaleString()}`} tint="bg-emerald-400" />
          <StatCard dense theme={THEMES.sky} emoji="🧾" label="Reported Students" value={outstanding.length} tint="bg-amber-400" />
          <StatCard dense theme={THEMES.sky} emoji="📆" label="Session" value={selectedYear || 'All'} tint="bg-violet-400" />
        </div>
      )}

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 flex-wrap">
          <SectionTitle emoji="📊" title="Outstanding Fees Report"
            sub={`${outstanding.length} student(s) with outstanding fees`} />
          <Badge tone="sky">Session {selectedYear || 'All'}</Badge>
        </div>
        {loading ? (
          <LoadingState theme={THEMES.sky} label="Loading report…" />
        ) : outstanding.length === 0 ? (
          <EmptyState theme={THEMES.sky} emoji="📊" title="No data found"
            hint="Try changing the filters above." />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Reports</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th className="w-12">#</Th>
                  <Th>Admission No</Th>
                  <Th>Student</Th>
                  <Th>Class</Th>
                  <Th align="right">Total</Th>
                  <Th align="right">Paid</Th>
                  <Th align="right">Outstanding</Th>
                  <Th align="right">Credit</Th>
                </tr>
              </thead>
              <tbody>
                {outstanding.map((r, idx) => (
                  <Tr key={r.student_id} theme={THEMES.sky}>
                    <td className="px-3 py-2.5">
                      <span className="w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold bg-gradient-to-br from-sky-100 to-indigo-100 text-sky-600">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="font-mono text-[11px] font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-lg">{r.admission_no}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-600 flex items-center justify-center text-xs font-bold shrink-0">
                          {r.student_name?.charAt(0)}
                        </span>
                        <span className="font-bold text-slate-700 truncate">{r.student_name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5"><Badge tone="sky">{r.class_name || '—'}</Badge></td>
                    <td className="px-3 py-2.5 text-right"><Money value={r.total_invoice} tone="slate" /></td>
                    <td className="px-3 py-2.5 text-right"><Money value={r.total_paid} tone="emerald" strong /></td>
                    <td className="px-3 py-2.5 text-right">
                      {r.outstanding > 0
                        ? <Money value={r.outstanding} tone="rose" strong />
                        : <span className="text-xs text-slate-300 font-bold">—</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {r.credit > 0
                        ? <span className="font-mono text-xs font-bold text-sky-600">Rs. {Number(r.credit).toLocaleString()}</span>
                        : <span className="text-xs text-slate-300 font-bold">—</span>}
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
