import { useEffect, useState, useMemo } from 'react';
import { invoices, students, academicYears } from '../api';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle, Th, Tr,
  SearchInput, LoadingState, EmptyState, Badge, Money, Field, themeInputCls,
} from '../components/CuteUI';

const CLASS_ORDER = ['PG','Nursery','LKG','UKG','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten'];
function classSort(a: string, b: string) {
  const ia = CLASS_ORDER.indexOf(a), ib = CLASS_ORDER.indexOf(b);
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  return a.localeCompare(b);
}

export default function QuickCollectionPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [allInvoices, setAllInvoices] = useState<any[]>([]);
  const [allStudents, setAllStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [invRes, stuRes] = await Promise.all([
          invoices.list({ page_size: 500 }),
          students.list({ page_size: 500 }),
        ]);
        setAllInvoices(invRes.data.results || []);
        setAllStudents(stuRes.data.results || []);
      } catch (err: any) {} finally { setLoading(false); }
    };
    load();
  }, []);

  const studentMap = useMemo(() => {
    const m = new Map<number, any>();
    allStudents.forEach(s => m.set(s.id, s));
    return m;
  }, [allStudents]);

  const studentFeeData = useMemo(() => {
    const grouped = new Map<number, { student_id: number; name: string; admission_no: string; class_name: string; section_name: string; roll_no: string; phone: string; total_fee: number; total_discount: number; total_fine: number; total_paid: number; invoice_count: number; statuses: string[] }>();
    for (const inv of allInvoices) {
      const sid = inv.student;
      const stu = studentMap.get(sid);
      const existing = grouped.get(sid) || {
        student_id: sid,
        name: inv.student_name || stu?.full_name || `Student #${sid}`,
        admission_no: stu?.admission_no || '-',
        class_name: stu?.class_room_name || '-',
        section_name: stu?.section_name || '',
        roll_no: stu?.roll_no || '',
        phone: stu?.phone || stu?.father_phone || '',
        total_fee: 0, total_discount: 0, total_fine: 0, total_paid: 0, invoice_count: 0, statuses: [] as string[],
      };
      existing.total_fee += Number(inv.total_amount) || 0;
      existing.total_discount += Number(inv.discount) || 0;
      existing.total_fine += Number(inv.fine) || 0;
      existing.total_paid += Number(inv.amount_paid) || 0;
      existing.invoice_count += 1;
      existing.statuses.push(inv.status);
      grouped.set(sid, existing);
    }
    return Array.from(grouped.values()).map(s => ({
      ...s,
      total_due: Math.max(0, s.total_fee - s.total_discount + s.total_fine - s.total_paid),
      status: s.total_fee - s.total_discount + s.total_fine - s.total_paid <= 0 ? 'paid' : 'unpaid',
    }));
  }, [allInvoices, studentMap]);

  const uniqueClasses = useMemo(() => {
    return [...new Set(studentFeeData.map(s => s.class_name).filter(Boolean))].sort(classSort);
  }, [studentFeeData]);

  const filtered = studentFeeData.filter(s => {
    if (filterClass && s.class_name !== filterClass) return false;
    if (filterStatus && s.status !== filterStatus) return false;
    if (search) {
      const q = search.toLowerCase();
      if (!s.name.toLowerCase().includes(q) && !s.admission_no.toLowerCase().includes(q) && !s.roll_no.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const stats = useMemo(() => ({
    total: studentFeeData.length,
    paid: studentFeeData.filter(s => s.status === 'paid').length,
    unpaid: studentFeeData.filter(s => s.status === 'unpaid').length,
    totalFee: studentFeeData.reduce((sum, s) => sum + s.total_fee, 0),
    totalPaid: studentFeeData.reduce((sum, s) => sum + s.total_paid, 0),
    totalDue: studentFeeData.reduce((sum, s) => sum + s.total_due, 0),
  }), [studentFeeData]);

  const now = new Date();
  const greet = now.getHours() < 12 ? 'Good Morning' : now.getHours() < 17 ? 'Good Afternoon' : 'Good Evening';

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="⚡" title="Quick Fee Collection"
        subtitle={`${greet}, ${user?.full_name || 'Accountant'} — student fee overview at a glance ☀️`}
        badge={{ emoji: '📚', value: stats.total, label: 'Students' }} />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="👥" label="Total Students" value={stats.total} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="✅" label="Paid" value={stats.paid} tint="bg-emerald-400" />
        <StatCard dense theme={THEMES.sky} emoji="❌" label="Unpaid" value={stats.unpaid} tint="bg-rose-400" />
        <StatCard dense theme={THEMES.sky} emoji="💰" label="Total Fee" value={`Rs. ${stats.totalFee.toLocaleString()}`} tint="bg-violet-400" />
        <StatCard dense theme={THEMES.sky} emoji="⚠️" label="Total Outstanding" value={`Rs. ${stats.totalDue.toLocaleString()}`} tint="bg-amber-400" />
      </div>

      <Panel>
        <div className="p-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/80 border border-slate-100">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 text-sky-600 flex items-center justify-center shrink-0">💰</span>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">Total Fee</p>
              <Money value={stats.totalFee} tone="slate" strong />
            </div>
          </div>
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-emerald-50/70 border border-emerald-100">
            <span className="w-9 h-9 rounded-xl bg-white text-emerald-600 flex items-center justify-center shrink-0">💵</span>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold text-emerald-600/70 uppercase tracking-wider">Total Collected</p>
              <Money value={stats.totalPaid} tone="emerald" strong />
            </div>
          </div>
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-rose-50/70 border border-rose-100 col-span-2 sm:col-span-1">
            <span className="w-9 h-9 rounded-xl bg-white text-rose-500 flex items-center justify-center shrink-0">⚠️</span>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold text-rose-600/70 uppercase tracking-wider">Total Outstanding</p>
              <Money value={stats.totalDue} tone="rose" strong />
            </div>
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="p-4">
          <SectionTitle emoji="🔍" title="Student Fee Summary"
            sub={`${filtered.length} student${filtered.length === 1 ? '' : 's'} match your filters`} />

          <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <Field label="Search">
                <SearchInput value={search} onChange={setSearch} placeholder="Name, Admission No, Roll..." />
              </Field>
            </div>
            <div>
              <Field label="Class">
                <select value={filterClass} onChange={e => setFilterClass(e.target.value)}
                  className={themeInputCls(THEMES.sky)}>
                  <option value="">All Classes</option>
                  {uniqueClasses.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
            </div>
            <div>
              <Field label="Status">
                <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}
                  className={themeInputCls(THEMES.sky)}>
                  <option value="">All Status</option>
                  <option value="paid">✅ Paid</option>
                  <option value="unpaid">❌ Unpaid</option>
                </select>
              </Field>
            </div>
          </div>

          <div className="mt-3">
            {loading ? (
              <LoadingState theme={THEMES.sky} label="Loading students..." />
            ) : filtered.length === 0 ? (
              <EmptyState theme={THEMES.sky} emoji="⚡" title="No students found"
                hint="Try adjusting your search or filters." />
            ) : (
              <div className="overflow-x-auto -mx-4 -mb-4">
                <table className="cute-table w-full text-xs"><caption className="cute-caption">📋 Quick Fee Collection</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      <Th className="w-12">#</Th>
                      <Th>Student</Th>
                      <Th>Adm No</Th>
                      <Th>Class</Th>
                      <Th align="right">Total Fee</Th>
                      <Th align="right">Paid</Th>
                      <Th align="right">Due</Th>
                      <Th>Status</Th>
                      <Th align="right">Action</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((s, idx) => (
                      <Tr key={s.student_id} theme={THEMES.sky}>
                        <td className="px-3 py-2.5">
                          <span className="w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold bg-gradient-to-br from-sky-100 to-indigo-100 text-sky-600">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-600 flex items-center justify-center text-xs shrink-0">👤</span>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-700 truncate">{s.name}</p>
                              {s.roll_no && <p className="text-[9px] text-slate-400">Roll: {s.roll_no}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="font-mono text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-100 px-2 py-0.5 rounded-lg">{s.admission_no}</span>
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-slate-600 whitespace-nowrap">{s.class_name}{s.section_name ? ` - ${s.section_name}` : ''}</td>
                        <td className="px-3 py-2.5 text-right"><Money value={s.total_fee} tone="slate" strong /></td>
                        <td className="px-3 py-2.5 text-right"><Money value={s.total_paid} tone="emerald" strong /></td>
                        <td className="px-3 py-2.5 text-right"><Money value={s.total_due} tone="rose" strong /></td>
                        <td className="px-3 py-2.5">
                          <Badge tone={s.status === 'paid' ? 'emerald' : 'rose'}>
                            {s.status === 'paid' ? '✅ Paid' : '❌ Unpaid' }
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button onClick={() => navigate('/finance/fee-collection')}
                            className="px-3 py-1.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white font-bold rounded-xl text-[10px] shadow-md shadow-sky-200/50 hover:shadow-lg hover:-translate-y-0.5 active:scale-95 transition-all duration-200 inline-flex items-center gap-1">
                            <span>✨</span> Collect
                          </button>
                        </td>
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </Panel>
    </div>
  );
}
