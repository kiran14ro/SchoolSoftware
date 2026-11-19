import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { invoices, students, classrooms, academicYears } from '../api';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import type { Invoice, Student, ClassRoom, AcademicYear, PaginatedResponse } from '../types';
import toast from 'react-hot-toast';
import SearchableSelect from '../components/SearchableSelect';
import {
  THEMES, PageHeader, StatCard, Panel, SectionTitle,
  LoadingState, EmptyState, AddButton, Badge, Money,
} from '../components/CuteUI';

export default function InvoicesPage() {
  const { currentYear } = useActiveAcademicYear();
  const [data, setData] = useState<PaginatedResponse<Invoice> | null>(null);
  const [allStudents, setAllStudents] = useState<Student[]>([]);
  const [classRooms, setClassRooms] = useState<ClassRoom[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [showGenerate, setShowGenerate] = useState(false);
  const [filters, setFilters] = useState<Record<string, any>>({});

  const load = (params: Record<string, any> = {}) => {
    setLoading(true);
    invoices.list(params)
      .then(res => setData(res.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const yearParams = currentYear ? { academic_year: currentYear.id } : {};
    load(yearParams);
    students.list({ page_size: 200, ...yearParams }).then(r => setAllStudents(r.data.results || []));
    classrooms.list().then(r => setClassRooms(r.data.results || []));
    academicYears.list().then(r => setYears(r.data.results || []));
  }, [currentYear?.id]);

  const handleFilter = (key: string, value: any) => {
    const f = { ...filters, [key]: value || undefined };
    if (!value) delete f[key];
    setFilters(f);
    load(f);
  };

  const totalAmount = data?.results?.reduce((sum, inv) => sum + Number(inv.total_amount || 0), 0) || 0;
  const totalPaid = data?.results?.reduce((sum, inv) => sum + Number(inv.amount_paid || 0), 0) || 0;
  const totalBalance = data?.results?.reduce((sum, inv) => sum + Number(inv.balance || 0), 0) || 0;
  const paidCount = data?.results?.filter(i => (Number(i.amount_paid) || 0) > 0).length || 0;
  const unpaidCount = data?.results?.filter(i => (Number(i.amount_paid) || 0) <= 0).length || 0;

  const getStatusTone = (status: string) => {
    const tones: Record<string, 'emerald' | 'sky' | 'amber' | 'rose'> = {
      unpaid: 'rose',
      partial: 'amber',
      paid: 'emerald',
      overdue: 'rose',
    };
    return tones[status] || 'slate' as 'emerald' | 'sky' | 'amber' | 'rose' | 'slate';
  };

  const getStatusEmoji = (status: string) => {
    const icons: Record<string, string> = {
      paid: '✅',
      partial: '✅',
      unpaid: '⚠️',
      overdue: '⏰',
    };
    return icons[status] || '📄';
  };

  const getProgressPercent = (inv: Invoice) => {
    const total = Number(inv.total_amount || 0);
    const paid = Number(inv.amount_paid || 0);
    if (total === 0) return 0;
    return Math.min(100, Math.round((paid / total) * 100));
  };

  const getStudentInitial = (name: string) => {
    return name?.charAt(0)?.toUpperCase() || '?';
  };

  const getAvatarColor = (id: number) => {
    const colors = [
      'from-sky-400 to-sky-500',
      'from-sky-400 to-indigo-500',
      'from-sky-400 to-sky-500',
      'from-amber-400 to-orange-500',
      'from-rose-400 to-sky-500',
      'from-cyan-400 to-sky-500',
      'from-sky-400 to-sky-500',
      'from-indigo-400 to-violet-500',
    ];
    return colors[id % colors.length];
  };

  return (
    <div className="animate-fadeIn space-y-3.5">

      <PageHeader dense theme={THEMES.sky} emoji="🧾" title="Invoices"
        subtitle="Generate and manage student invoices — tidy bills, happy families 💙"
        badge={{ emoji: '📄', value: data?.results?.length || 0, label: 'Invoices' }} />

      <div className="flex justify-end">
        <AddButton theme={THEMES.sky} onClick={() => setShowGenerate(true)} label="Generate Invoice" />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={THEMES.sky} emoji="🧮" label="Total" value={`Rs. ${totalAmount.toLocaleString()}`} tint="bg-sky-400" />
        <StatCard dense theme={THEMES.sky} emoji="✅" label="Paid" value={`Rs. ${totalPaid.toLocaleString()}`} tint="bg-emerald-400" hint={`${paidCount} invoice(s)`} />
        <StatCard dense theme={THEMES.sky} emoji="⚠️" label="Balance" value={`Rs. ${totalBalance.toLocaleString()}`} tint="bg-rose-400" hint={`${unpaidCount} unpaid`} />
        <StatCard dense theme={THEMES.sky} emoji="📄" label="Invoice Count" value={data?.results?.length || 0} tint="bg-indigo-400" />
        <StatCard dense theme={THEMES.sky} emoji="📅" label="Session" value={currentYear?.id || 'All'} tint="bg-amber-400" />
      </div>

      <Panel>
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between flex-wrap gap-3">
          <SectionTitle emoji="📋" title="Invoice List"
            sub={data?.results ? `${data.results.length} invoice${data.results.length === 1 ? '' : 's'} on record` : 'Fetching invoices…'} />
          <div className="flex items-center gap-2">
            <SearchableSelect className="w-[150px]" value={filters.status || ''} onChange={(val) => handleFilter('status', val)}
              placeholder="All Status"
              options={[
                { value: '', label: 'All Status' },
                { value: 'unpaid', label: 'Unpaid' },
                { value: 'paid', label: 'Paid' },
                { value: 'overdue', label: 'Overdue' }
              ]} />
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">🔍</span>
              <input
                className="w-[220px] pl-9 pr-3 py-2 rounded-2xl border border-slate-200 bg-white/80 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300 transition-all placeholder:text-slate-300"
                placeholder="Search invoice, student..."
                value={filters.search || ''}
                onChange={e => handleFilter('search', e.target.value)}
              />
            </div>
          </div>
        </div>

        {loading ? (
          <LoadingState theme={THEMES.sky} label="Loading invoices…" />
        ) : !data?.results.length ? (
          <EmptyState theme={THEMES.sky} emoji="🧾" title="No invoices yet"
            hint="Generate your first invoice to get started."
            actionLabel="＋ Generate Invoice" onAction={() => setShowGenerate(true)} />
        ) : (
          <div className="divide-y divide-slate-50">
            {data.results.map((inv) => {
              const progress = getProgressPercent(inv);
              return (
                <div key={inv.id} className="group px-4 py-3.5 hover:bg-sky-50/40 transition-all duration-200">
                  <div className="flex items-center gap-4">
                    <div className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${getAvatarColor(inv.id)} flex items-center justify-center text-white font-bold text-sm shrink-0 shadow-md group-hover:scale-110 transition-transform duration-200`}>
                      {getStudentInitial(inv.student_name)}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-3 mb-1.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="font-bold text-slate-800 text-sm truncate">{inv.student_name}</h3>
                            <span className="font-mono text-[10px] text-slate-400 bg-slate-100 px-2 py-0.5 rounded-lg shrink-0">{inv.invoice_no}</span>
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                            <Badge tone="sky">{inv.class_name}</Badge>
                            <span className="text-[10px] text-slate-400">{inv.issue_date}</span>
                            <span className="text-[10px] text-slate-300">•</span>
                            <span className="text-[10px] text-slate-400">due {inv.due_date}</span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <Money value={inv.total_amount} tone="slate" strong />
                          <div className="flex items-center gap-1.5 mt-0.5 justify-end">
                            {Number(inv.amount_paid) > 0 && (
                              <span className="text-[10px] font-semibold text-emerald-600 font-mono">Rs. {Number(inv.amount_paid).toLocaleString()} paid</span>
                            )}
                            {Number(inv.balance) > 0 && (
                              <span className="text-[10px] font-semibold text-rose-500 font-mono">Rs. {Number(inv.balance).toLocaleString()} due</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 flex-wrap">
                        <div className="flex-1 max-w-[200px] min-w-[120px]">
                          <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                progress > 0
                                  ? 'bg-gradient-to-r from-sky-400 to-indigo-400'
                                  : 'bg-gradient-to-r from-rose-300 to-amber-300'
                              }`}
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                        <Badge tone={getStatusTone(inv.status)}>
                          {getStatusEmoji(inv.status)} {inv.status === 'partial' ? 'paid' : inv.status}
                        </Badge>
                        <Link to={`/invoices/${inv.id}`}
                          className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-50 text-sky-700 hover:bg-sky-100 text-[11px] font-bold transition-all border border-sky-100 group-hover:border-sky-200 group-hover:shadow-sm">
                          View →
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}
