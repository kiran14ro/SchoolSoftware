import { useEffect, useState, useMemo, Fragment, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { adToBs } from '../utils/nepaliDate';
import { invoices, students, academicYears, schoolSetup, feeStructures, classrooms } from '../api';
import { useAuth } from '../context/AuthContext';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import NepaliDateField from '../components/NepaliDateField';
import { getTodayAd } from '../utils/nepaliDate';
import type { SchoolProfile, AcademicYear } from '../types';
import {
  THEMES, type Theme, PageHeader, StatCard, TabCards, SearchInput, Chips, Panel, SectionTitle,
  Th, Tr, LoadingState, EmptyState, Money, AddButton, Field, GroupLabel, Modal,
  inputCls, themeInputCls,
  ACTION_EDIT, ACTION_DELETE,
} from '../components/CuteUI';
import { getLocalDateString } from '../utils/nepaliDate';

const T: Theme = THEMES.professional;
const inp = themeInputCls(T);

interface InvoiceRow {
  id: number; invoice_no: string; student: number; student_name: string;
  issue_date: string; due_date: string; status: string;
  amount_paid: number; total_amount: number; balance: number;
  net_amount?: number; discount_total?: number; fine_total?: number;
  discount: number; fine: number;
  created_at: string;
  academic_year: number; academic_year_name: string;
  class_name: string; section_name: string; months_covered: string[];
  items?: any[];
}

// Balance: backend list API le dinchha; purano response / fallback ko lagi
// items bata nai compute (net - paid, backend model property jastai).
function invBalance(inv: InvoiceRow): number {
  if (inv.balance !== undefined && inv.balance !== null) return Number(inv.balance) || 0;
  const items = (inv as any).items || [];
  if (items.length > 0) {
    return items.reduce((s: number, it: any) =>
      s + Math.max(0, Number(it.amount || 0) - Number(it.discount || 0) + Number(it.fine || 0)
        - Number(it.fine_waived || 0) - Number(it.amount_paid || 0)), 0);
  }
  return Math.max(0, (Number(inv.total_amount) || 0) - (Number(inv.amount_paid) || 0));
}

// Per-invoice derived status: partial lai paid sanga na-misaune.
function invDisplayStatus(inv: InvoiceRow): 'paid' | 'partial' | 'unpaid' {
  const paid = Number(inv.amount_paid) || 0;
  if (invBalance(inv) <= 0 && paid > 0) return 'paid';
  if (paid > 0) return 'partial';
  return 'unpaid';
}

const CLASS_ORDER = ['PG','Nursery','LKG','UKG','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten'];
function classSort(a: string, b: string) {
  const ia = CLASS_ORDER.indexOf(a), ib = CLASS_ORDER.indexOf(b);
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  return a.localeCompare(b);
}

const selCls = 'w-full px-3 py-2.5 border border-slate-200 rounded-xl text-xs text-slate-600 bg-white/80 focus:ring-2 focus:ring-sky-400/40 focus:border-sky-300 outline-none transition-all';

export default function FeeInvoicePage() {
  const { user } = useAuth();
  const { currentYear } = useActiveAcademicYear();
  const navigate = useNavigate();
  const [school, setSchool] = useState<SchoolProfile | null>(null);
  const [allInvoices, setAllInvoices] = useState<InvoiceRow[]>([]);
  const [allStudents, setAllStudents] = useState<any[]>([]);
  const [allClasses, setAllClasses] = useState<any[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterSection, setFilterSection] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterYear, setFilterYear] = useState(() => currentYear ? String(currentYear.id) : '');
  const [filterMonth, setFilterMonth] = useState('');
  const ALL_BS_MONTHS_FILTER = ['Baisakh','Jestha','Ashadh','Shrawan','Bhadra','Ashwin','Kartik','Mangsir','Poush','Magh','Falgun','Chaitra'];
  const [sortField, setSortField] = useState<'created_at' | 'total_amount' | 'amount_paid'>('created_at');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');

  const [viewMode, setViewMode] = useState<'invoices' | 'register'>('invoices');
  const [registerData, setRegisterData] = useState<any[]>([]);
  const [registerLoading, setRegisterLoading] = useState(false);

  const [showGenerate, setShowGenerate] = useState(false);
  const [genClass, setGenClass] = useState('');
  const [genYear, setGenYear] = useState('');
  const [genDate, setGenDate] = useState(getTodayAd()); // local date, not UTC (Nepal +5:45)
  const [genDateBs, setGenDateBs] = useState('');
  const [genDueDate, setGenDueDate] = useState('');
  const [genDueDateBs, setGenDueDateBs] = useState('');
  const [generating, setGenerating] = useState(false);
  const [genMonths, setGenMonths] = useState<string[]>([]);
  const ALL_BS_MONTHS = ['Baisakh','Jestha','Ashadh','Shrawan','Bhadra','Ashwin','Kartik','Mangsir','Poush','Magh','Falgun','Chaitra'];

  // Invoices selected academic year anusar reload (backend session-scoped
  // list dinchha, so year change ma param sahit refetch chainchha).
  const invoicesYearRef = useRef<string>('__none__');
  const loadInvoices = async (yearId: string) => {
    const params: Record<string, any> = { page_size: 500 };
    if (yearId) params.academic_year = yearId;
    else params.all_years = true; // "All Years" must opt out of session scoping
    const invRes = await invoices.list(params);
    setAllInvoices((invRes.data.results || []) as unknown as InvoiceRow[]);
    invoicesYearRef.current = yearId;
  };

  useEffect(() => {
    if (filterYear !== invoicesYearRef.current) {
      loadInvoices(filterYear).catch(() => setAllInvoices([]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterYear]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
      const [schoolRes, stuRes, yrRes, clsRes] = await Promise.allSettled([
        schoolSetup.getProfile(),
        students.list({ page_size: 1000 }),
        academicYears.list(),
        classrooms.list(),
      ]);
        if (cancelled) return;
        if (schoolRes.status === 'fulfilled') setSchool(schoolRes.value.data);
        if (stuRes.status === 'fulfilled') setAllStudents(stuRes.value.data.results || []);
        if (clsRes.status === 'fulfilled') setAllClasses(clsRes.value.data.results || []);
        if (yrRes.status === 'fulfilled') {
          setYears(yrRes.value.data.results || []);
        }
        if (!filterYear && currentYear) {
          setFilterYear(String(currentYear.id));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  const loadRegister = async () => {
    setRegisterLoading(true);
    try {
      const params: Record<string, any> = {};
      if (filterYear) params.academic_year = filterYear;
      else params.all_years = true;
      if (filterClass) {
        const cls = allClasses.find((c: any) => c.name === filterClass);
        if (cls) params.class_room = cls.id;
      }
      if (filterSection) params.section = filterSection;
      if (searchQuery.trim()) params.search = searchQuery.trim();
      const res = await invoices.monthlyRegister(params);
      setRegisterData(res.data.results || []);
    } catch (err: any) {
      setRegisterData([]);
    }
    setRegisterLoading(false);
  };

  useEffect(() => {
    if (viewMode === 'register') loadRegister();
  }, [viewMode, filterYear, filterClass, filterSection, searchQuery]);

  const studentClassMap = useMemo(() => {
    const m = new Map<number, string>();
    for (const s of allStudents) m.set(s.id, s.class_room_name || '');
    for (const inv of allInvoices) if ((inv as any).class_name && inv.student) m.set(inv.student, (inv as any).class_name);
    return m;
  }, [allStudents, allInvoices]);

  const studentSectionMap = useMemo(() => {
    const m = new Map<number, string>();
    for (const s of allStudents) m.set(s.id, s.section_name || '');
    for (const inv of allInvoices) if ((inv as any).section_name && inv.student) m.set(inv.student, (inv as any).section_name);
    return m;
  }, [allStudents, allInvoices]);

  const uniqueClasses = useMemo(() => {
    const names = [...new Set(allClasses.map(c => c.name).filter(Boolean))];
    names.sort(classSort);
    return names;
  }, [allClasses]);

  const uniqueSections = useMemo(() =>
    [...new Set(allStudents.map(s => s.section_name).filter(Boolean))].sort(),
    [allStudents]
  );

  const filteredInvoices = useMemo(() => {
    let list = [...allInvoices];
    if (filterClass) list = list.filter(i => studentClassMap.get(i.student) === filterClass);
    if (filterSection) list = list.filter(i => studentSectionMap.get(i.student) === filterSection);
    if (filterStatus) list = list.filter(i => invDisplayStatus(i) === filterStatus);
    if (filterMonth) list = list.filter(i => (i as any).months_covered && (i as any).months_covered.includes(filterMonth));
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(i =>
        i.invoice_no?.toLowerCase().includes(q) ||
        i.student_name?.toLowerCase().includes(q) ||
        String(i.student).includes(q)
      );
    }
    list.sort((a, b) => {
      const va = sortField === 'created_at' ? a.created_at : (a as any)[sortField] || 0;
      const vb = sortField === 'created_at' ? b.created_at : (b as any)[sortField] || 0;
      const cmp = sortField === 'created_at' ? String(va).localeCompare(String(vb)) : Number(va) - Number(vb);
      return sortDir === 'desc' ? -cmp : cmp;
    });
    return list;
  }, [allInvoices, filterClass, filterSection, filterStatus, filterYear, filterMonth, searchQuery, sortField, sortDir, studentClassMap, studentSectionMap]);

  const groupedByClass = useMemo(() => {
    const studentMap = new Map<number, { student: number; student_name: string; invoices: InvoiceRow[]; total: number; paid: number; balance: number; months_covered: string[]; status: string; displayStatus: 'paid' | 'partial' | 'unpaid'; class_name: string; issue_date: string }>();
    for (const inv of filteredInvoices) {
      const sid = inv.student;
      if (studentMap.has(sid)) {
        const existing = studentMap.get(sid)!;
        existing.invoices.push(inv);
        existing.total += Number(inv.total_amount) || 0;
        existing.paid += Number(inv.amount_paid) || 0;
        existing.balance += invBalance(inv);
        const newMonths = (inv.months_covered || []).filter(m => !existing.months_covered.includes(m));
        existing.months_covered = [...existing.months_covered, ...newMonths].sort((a, b) => ALL_BS_MONTHS.indexOf(a) - ALL_BS_MONTHS.indexOf(b));
      } else {
        const cls = studentClassMap.get(sid) || 'Unknown';
        studentMap.set(sid, {
          student: sid,
          student_name: inv.student_name,
          invoices: [inv],
          total: Number(inv.total_amount) || 0,
          paid: Number(inv.amount_paid) || 0,
          balance: invBalance(inv),
          months_covered: [...(inv.months_covered || [])].sort((a, b) => ALL_BS_MONTHS.indexOf(a) - ALL_BS_MONTHS.indexOf(b)),
          status: inv.status,
          displayStatus: 'unpaid',
          class_name: cls,
          issue_date: inv.issue_date || '',
        });
      }
    }
    for (const row of studentMap.values()) {
      row.displayStatus = row.balance <= 0 && row.paid > 0 ? 'paid' : (row.paid > 0 ? 'partial' : 'unpaid');
    }
    const byClass = new Map<string, any[]>();
    for (const row of studentMap.values()) {
      const cls = row.class_name;
      if (!byClass.has(cls)) byClass.set(cls, []);
      byClass.get(cls)!.push(row);
    }
    const sortedKeys = [...byClass.keys()].sort(classSort);
    return sortedKeys.map(k => ({ className: k, students: byClass.get(k)! }));
  }, [filteredInvoices, studentClassMap]);

  const stats = useMemo(() => {
    const byStudent = new Map<number, { paid: number; balance: number }>();
    for (const i of filteredInvoices) {
      const e = byStudent.get(i.student) || { paid: 0, balance: 0 };
      e.paid += Number(i.amount_paid) || 0;
      e.balance += invBalance(i);
      byStudent.set(i.student, e);
    }
    let paid = 0, partial = 0, unpaid = 0;
    for (const e of byStudent.values()) {
      if (e.balance <= 0 && e.paid > 0) paid++;
      else if (e.paid > 0) partial++;
      else unpaid++;
    }
    const totalAmount = filteredInvoices.reduce((s, i) => s + (Number(i.total_amount) || 0), 0);
    const totalPaid = filteredInvoices.reduce((s, i) => s + (Number(i.amount_paid) || 0), 0);
    const totalDue = filteredInvoices.reduce((s, i) => s + invBalance(i), 0);
    const invDisc = (i: InvoiceRow): number => {
      if (i.discount_total !== undefined && i.discount_total !== null) return Number(i.discount_total) || 0;
      const items = (i as any).items || [];
      return items.reduce((s: number, it: any) => s + (Number(it.discount) || 0), 0);
    };
    const invFine = (i: InvoiceRow): number => {
      if (i.fine_total !== undefined && i.fine_total !== null) return Number(i.fine_total) || 0;
      const items = (i as any).items || [];
      // A waived fine was never charged — counting it makes the Fine KPI
      // disagree with the waiver-aware Total Due on the same screen.
      return items.reduce((s: number, it: any) => s + Math.max(0,
        Number(it.fine || 0) - Number(it.fine_waived || 0)), 0);
    };
    const totalDiscount = filteredInvoices.reduce((s, i) => s + invDisc(i), 0);
    const totalFine = filteredInvoices.reduce((s, i) => s + invFine(i), 0);
    return { total: byStudent.size, paid, partial, unpaid, totalAmount, totalPaid, totalDue, totalDiscount, totalFine };
  }, [filteredInvoices]);

  const handleDeleteInvoice = async (inv: InvoiceRow) => {
    if (!confirm(`Delete invoice ${inv.invoice_no} for ${inv.student_name}?\nTotal: NPR ${Number(inv.total_amount).toLocaleString()}\nPaid: NPR ${Number(inv.amount_paid).toLocaleString()}\n\nThis cannot be undone.`)) return;
    try {
      await invoices.delete(inv.id);
      setAllInvoices(prev => prev.filter(i => i.id !== inv.id));
      toast.success(`Invoice ${inv.invoice_no} deleted`);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to delete invoice');
    }
  };

  const handleGenerate = async () => {
    if (!genClass || !genYear) { toast.error('Select class and year'); return; }
    setGenerating(true);
    try {
      const classStudents = allStudents.filter(s =>
        s.class_room_name === genClass && (!s.academic_year || Number(s.academic_year) === Number(genYear)));
      if (classStudents.length === 0) { toast.error('No students in this class for that year'); setGenerating(false); return; }
      // Resolve the class id once — the first student's current_class may be
      // null or stale, which used to abort generation for the whole class.
      const classId = allClasses.find((c: any) => c.name === genClass)?.id
        || classStudents.find((s: any) => s.current_class)?.current_class;
      if (!classId) { toast.error('Could not resolve the class'); setGenerating(false); return; }
      const structsRes = await feeStructures.list({ class_room: classId, academic_year: Number(genYear) });
      const structList = (structsRes.data.results || []) as any[];
      const feeHeadIds = [...new Set(structsRes.data.results?.map((s: any) => s.fee_head) || [])];
      if (feeHeadIds.length === 0) { toast.error('No fee structures found for this class'); setGenerating(false); return; }
      const result = await invoices.generate({
        student_ids: classStudents.map((s: any) => s.id),
        academic_year: Number(genYear),
        fee_head_ids: feeHeadIds,
        issue_date: genDate,
        due_date: genDueDate || genDate,
        months: genMonths.length > 0 ? genMonths : [],
      });
      const skipped = (result.data as any).skipped || [];
      toast.success(`${result.data.message}${skipped.length ? ` · ${skipped.length} charge(s) skipped (already billed/waived)` : ''}`);
      // Show the year that was actually generated, not whatever filter was on.
      if (filterYear !== genYear) setFilterYear(genYear);
      invoicesYearRef.current = genYear;
      const params: Record<string, any> = { page_size: 500, academic_year: genYear };
      const invRes = await invoices.list(params);
      setAllInvoices((invRes.data.results || []) as unknown as InvoiceRow[]);
      setShowGenerate(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Generation failed');
    }
    setGenerating(false);
  };

  const exportCsv = () => {
    if (!filteredInvoices.length) { toast.error('Nothing to export'); return; }
    const head = ['Invoice No', 'Student', 'Class', 'Section', 'Months', 'Gross', 'Discount', 'Fine', 'Paid', 'Balance', 'Status'];
    const rows = filteredInvoices.map(i => [
      i.invoice_no, i.student_name, studentClassMap.get(i.student) || '',
      studentSectionMap.get(i.student) || '', (i.months_covered || []).join(' '),
      Number(i.total_amount || 0), Number(i.discount || 0), Number(i.fine || 0),
      Number(i.amount_paid || 0), invBalance(i), invDisplayStatus(i),
    ]);
    const csv = [head, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = `fee_invoices_${filterYear || 'all-years'}_${getLocalDateString()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast.success(`Exported ${rows.length} invoice(s)`);
  };

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) setSortDir(d => d === 'desc' ? 'asc' : 'desc');
    else { setSortField(field); setSortDir('desc'); }
  };

  const getStatusStyle = (s: string) => {
    if (s === 'partial') return 'bg-amber-50 text-amber-700';
    if (s === 'unpaid' || s === 'overdue') return 'bg-rose-50 text-rose-600';
    return 'bg-emerald-50 text-emerald-700';
  };

  const getSortIcon = (field: typeof sortField) => {
    if (sortField !== field) return '↕';
    return sortDir === 'desc' ? '↓' : '↑';
  };

  if (loading) {
    return (
      <div className="animate-fadeIn space-y-3.5">
        <LoadingState theme={T} label="Loading invoices…" />
      </div>
    );
  }

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* Header */}
      <PageHeader dense theme={T} emoji="🧾"
        title={school?.name || 'Fee Invoices'}
        subtitle={`View, search and generate invoices · ${user?.full_name || 'Accountant'}`}
        badge={{ emoji: '📄', value: stats.total, label: 'Students' }} />

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2.5">
        <StatCard dense theme={T} emoji="👨‍🎓" label="Students" value={stats.total} tint="bg-sky-400" />
        <StatCard dense theme={T} emoji="💚" label="Paid" value={stats.paid} tint="bg-emerald-400" />
        <StatCard dense theme={T} emoji="◐" label="Partial" value={stats.partial} tint="bg-amber-400" />
        <StatCard dense theme={T} emoji="✗" label="Unpaid" value={stats.unpaid} tint="bg-rose-400" />
        <StatCard dense theme={T} emoji="💰" label="Total Due" value={`Rs. ${stats.totalDue.toLocaleString()}`} tint="bg-rose-400" />
        <StatCard dense theme={T} emoji="🏷️" label="Discount" value={`− Rs. ${stats.totalDiscount.toLocaleString()}`} tint="bg-amber-400" />
        <StatCard dense theme={T} emoji="⚠️" label="Fine" value={`+ Rs. ${stats.totalFine.toLocaleString()}`} tint="bg-violet-400" />
      </div>

      {/* View switcher */}
      <TabCards dense theme={T} cols="grid-cols-1 sm:grid-cols-2"
        tabs={[
          { key: 'invoices', label: 'Invoice List', desc: 'Class-wise student dues', emoji: '📄', count: stats.total },
          { key: 'register', label: 'Monthly Register', desc: 'Month-by-month collection', emoji: '📊', count: viewMode === 'register' ? registerData.length : undefined },
        ]}
        active={viewMode} onChange={k => setViewMode(k as 'invoices' | 'register')} />

      {/* Filters */}
      <Panel className="p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search invoice no, student or id…" />
          <Chips theme={T} value={filterStatus} onChange={setFilterStatus} items={[
            { key: '', label: '🌈 All' },
            { key: 'paid', label: '💚 Paid' },
            { key: 'partial', label: '⏳ Partial' },
            { key: 'unpaid', label: '⭕ Unpaid' },
          ]} />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3">
          <select value={filterYear} onChange={e => setFilterYear(e.target.value)} className={inp}>
            <option value="">All Years</option>
            {years.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}
          </select>
          <select value={filterClass} onChange={e => setFilterClass(e.target.value)} className={selCls}>
            <option value="">All Classes</option>
            {uniqueClasses.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={filterSection} onChange={e => setFilterSection(e.target.value)} className={selCls}>
            <option value="">All Sections</option>
            {uniqueSections.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          {viewMode === 'invoices' && (
            <select value={filterMonth} onChange={e => setFilterMonth(e.target.value)} className={selCls}>
              <option value="">All Months</option>
              {ALL_BS_MONTHS_FILTER.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          )}
        </div>
        <p className="text-[11px] font-semibold text-slate-400 text-right mt-2">
          {new Set(filteredInvoices.map(i => i.student)).size} of {new Set(allInvoices.map(i => i.student)).size} students shown ✨
        </p>
      </Panel>

      {/* Content - Invoice List or Monthly Register */}
      {viewMode === 'invoices' ? (
        <div className="animate-fadeIn space-y-3">
          <SectionTitle emoji="📄" title="Invoice List" sub="Grouped class-wise · click a student to open the full ledger"
            right={<div className="flex items-center gap-2">
              <button onClick={exportCsv} className="px-3.5 py-2.5 bg-white border border-slate-200 text-slate-600 text-sm font-bold rounded-2xl hover:bg-slate-50 transition-all">📥 Export CSV</button>
              <button onClick={() => window.print()} className="px-3.5 py-2.5 bg-white border border-slate-200 text-slate-600 text-sm font-bold rounded-2xl hover:bg-slate-50 transition-all">🖨️ Print</button>
              <AddButton theme={T} onClick={() => setShowGenerate(true)} label="Generate Invoice" />
            </div>} />
          <Panel>
            {groupedByClass.length === 0 ? (
              <EmptyState theme={T} emoji="📄" title="No students found"
                hint="Try adjusting your search or filters, or generate invoices for a class."
                actionLabel="Generate Invoice" onAction={() => setShowGenerate(true)} />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Invoice List</caption>
                  <thead>
                    <tr className="bg-slate-50/60 border-b border-slate-100">
                      <Th className="hidden lg:table-cell w-20">Invoices</Th>
                      <Th>Student</Th>
                      <Th className="hidden sm:table-cell">Class</Th>
                      <th onClick={() => toggleSort('created_at')}
                        className="hidden xl:table-cell px-3 py-2.5 text-[11px] font-extrabold text-slate-400 uppercase tracking-wider whitespace-nowrap text-left cursor-pointer select-none hover:text-sky-600 transition-colors">
                        <span className="inline-flex items-center gap-1">Date <span className="text-[9px]">{getSortIcon('created_at')}</span></span>
                      </th>
                      <Th className="hidden 2xl:table-cell">Months</Th>
                      <th onClick={() => toggleSort('total_amount')}
                        className="px-3 py-2.5 text-[11px] font-extrabold text-slate-400 uppercase tracking-wider whitespace-nowrap text-right cursor-pointer select-none hover:text-sky-600 transition-colors">
                        <span className="inline-flex items-center gap-1 justify-end">Total <span className="text-[9px]">{getSortIcon('total_amount')}</span></span>
                      </th>
                      <th onClick={() => toggleSort('amount_paid')}
                        className="px-3 py-2.5 text-[11px] font-extrabold text-slate-400 uppercase tracking-wider whitespace-nowrap text-right cursor-pointer select-none hover:text-sky-600 transition-colors">
                        <span className="inline-flex items-center gap-1 justify-end">Paid <span className="text-[9px]">{getSortIcon('amount_paid')}</span></span>
                      </th>
                      <Th align="right">Balance</Th>
                      <Th align="right" className="w-24">Status</Th>
                      <Th align="right" className="w-12" />
                    </tr>
                  </thead>
                  <tbody>
                    {groupedByClass.map(({ className, students: classStudents }) => {
                      const classTotal = classStudents.reduce((s, r) => s + r.total, 0);
                      const classPaid = classStudents.reduce((s, r) => s + r.paid, 0);
                      const classDue = classStudents.reduce((s, r) => s + r.balance, 0);
                      return (
                        <Fragment key={className}>
                          <tr className="bg-gradient-to-r from-sky-50 to-indigo-50 border-y border-sky-100">
                            <td colSpan={5} className="px-3 py-2">
                              <div className="flex items-center gap-2">
                                <span className="w-6 h-6 rounded-lg bg-white text-sky-500 flex items-center justify-center text-[10px] shadow-sm">📚</span>
                                <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-700">{className}</span>
                                <span className="bg-white/70 text-sky-600 text-[9px] font-bold px-1.5 py-0.5 rounded-full">{classStudents.length} student{classStudents.length !== 1 ? 's' : ''}</span>
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right"><Money value={classTotal} strong /></td>
                            <td className="px-3 py-2 text-right"><Money value={classPaid} tone="emerald" /></td>
                            <td className="px-3 py-2 text-right"><Money value={classDue} tone="rose" /></td>
                            <td colSpan={2} />
                          </tr>
                          {classStudents.map((row) => {
                            const sec = studentSectionMap.get(row.student) || '';
                            return (
                              <Tr key={row.student} theme={T} onClick={() => navigate(`/finance/student-invoice-detail/${row.student}`)}>
                                <td className="px-3 py-2.5 hidden lg:table-cell">
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-slate-100 text-[11px] font-bold text-slate-500">
                                    🧾 {row.invoices.length} inv
                                  </span>
                                </td>
                                <td className="px-3 py-2.5">
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-600 flex items-center justify-center text-[11px] font-extrabold shrink-0">
                                      {row.student_name?.charAt(0) || 'S'}
                                    </div>
                                    <span className="font-bold text-slate-700 truncate max-w-[160px]">{row.student_name}</span>
                                  </div>
                                </td>
                                <td className="px-3 py-2.5 hidden sm:table-cell">
                                  <div className="flex items-center gap-1">
                                    <span className="bg-sky-50 text-sky-700 font-semibold px-1.5 py-0.5 rounded text-[10px]">{row.class_name}</span>
                                    {sec && <span className="bg-indigo-50 text-indigo-700 font-semibold px-1.5 py-0.5 rounded text-[10px]">{sec}</span>}
                                  </div>
                                </td>
                                <td className="px-3 py-2.5 text-[11px] text-slate-500 font-mono whitespace-nowrap hidden xl:table-cell" title={row.issue_date || ''}>{row.issue_date ? (adToBs(String(row.issue_date).slice(0,10)) || row.issue_date) : '—'}</td>
                                <td className="px-3 py-2.5 hidden 2xl:table-cell">
                                  {row.months_covered.length > 0 ? (
                                    <div className="flex items-center gap-1">
                                      {row.months_covered.length <= 3 ? (
                                        row.months_covered.map((m: string) => (
                                          <span key={m} className="bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded text-[10px] font-semibold">{m.slice(0, 3)}</span>
                                        ))
                                      ) : (
                                        <span className="bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded text-[10px] font-semibold" title={row.months_covered.join(', ')}>
                                          {row.months_covered[0].slice(0, 3)}–{row.months_covered[row.months_covered.length - 1].slice(0, 3)} ({row.months_covered.length})
                                        </span>
                                      )}
                                    </div>
                                  ) : <span className="text-slate-300 text-[10px]">—</span>}
                                </td>
                                <td className="px-3 py-2.5 text-right"><Money value={row.total} /></td>
                                <td className="px-3 py-2.5 text-right"><Money value={row.paid} tone="emerald" /></td>
                                <td className="px-3 py-2.5 text-right"><Money value={row.balance} tone="rose" strong /></td>
                                <td className="px-3 py-2.5 text-right">
                                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${getStatusStyle(row.displayStatus)}`}>
                                    {row.displayStatus === 'paid' ? '✓ Paid' : row.displayStatus === 'partial' ? '◐ Partial' : '✗ Unpaid' }
                                  </span>
                                </td>
                                <td className="px-3 py-2.5 text-right">
                                  <button onClick={async (e) => {
                                    e.stopPropagation();
                                    if (!confirm(`Delete ALL ${row.invoices.length} invoice(s) for ${row.student_name}?`)) return;
                                    const settled = await Promise.allSettled(row.invoices.map((inv: InvoiceRow) => invoices.delete(inv.id)));
                                    const deletedIds = row.invoices.filter((_inv: InvoiceRow, i: number) => settled[i].status === 'fulfilled').map((inv: InvoiceRow) => inv.id);
                                    const failed = settled.length - deletedIds.length;
                                    if (deletedIds.length) {
                                      setAllInvoices(prev => prev.filter(i => !deletedIds.includes(i.id)));
                                      toast.success(`Deleted ${deletedIds.length} invoice(s) for ${row.student_name}`);
                                    }
                                    if (failed) toast.error(`${failed} invoice(s) could not be deleted — paid/partial/refunded invoices are protected`);
                                  }}
                                    className={`${ACTION_DELETE} inline-flex`}
                                    title="Delete all invoices">
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                                    </svg>
                                  </button>
                                </td>
                              </Tr>
                            );
                          })}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : (
        /* Monthly Register View */
        <div className="animate-fadeIn space-y-3">
          <SectionTitle emoji="📊" title="Monthly Register" sub="Month-by-month fee collection across all classes"
            right={<AddButton theme={T} onClick={() => setShowGenerate(true)} label="Generate Invoice" />} />
          <Panel>
            {registerLoading ? (
              <LoadingState theme={T} label="Loading register…" />
            ) : registerData.length === 0 ? (
              <EmptyState theme={T} emoji="📊" title="No data found"
                hint="Pick an academic year, class or search term to load the register." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-[11px]"><caption className="cute-caption">📋 Invoice List</caption>
                  <thead>
                    <tr className="bg-slate-50/60 border-b border-slate-100">
                      <Th className="sticky left-0 bg-slate-50/95 z-10 min-w-[170px]">Student</Th>
                      <Th className="sticky left-[170px] bg-slate-50/95 z-10 w-20">Class</Th>
                      {ALL_BS_MONTHS.map(m => (
                        <Th key={m} className="w-20">{m.slice(0, 3)}</Th>
                      ))}
                      <Th align="right" className="w-24">Total</Th>
                      <Th align="right" className="w-24">Paid</Th>
                      <Th align="right" className="w-24">Balance</Th>
                      <Th align="right" className="w-24">Status</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const groups = new Map<string, any[]>();
                      for (const row of registerData) {
                        const cls = row.class_name || 'Unknown';
                        if (!groups.has(cls)) groups.set(cls, []);
                        groups.get(cls)!.push(row);
                      }
                      const sortedKeys = [...groups.keys()].sort(classSort);
                      return sortedKeys.map(className => {
                        const classRows = groups.get(className)!;
                        const classTotal = classRows.reduce((s, r) => s + r.total, 0);
                        const classPaid = classRows.reduce((s, r) => s + r.paid, 0);
                        const classDue = classRows.reduce((s, r) => s + Number(r.balance || 0), 0);
                        return (
                          <Fragment key={className}>
                            <tr className="bg-gradient-to-r from-sky-50 to-indigo-50 border-y border-sky-100">
                              <td colSpan={14} className="px-3 py-1.5">
                                <div className="flex items-center gap-2">
                                  <span className="w-6 h-6 rounded-lg bg-white text-sky-500 flex items-center justify-center text-[10px] shadow-sm">📚</span>
                                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-700">{className}</span>
                                  <span className="bg-white/70 text-sky-600 text-[9px] font-bold px-1.5 py-0.5 rounded-full">{classRows.length} students</span>
                                </div>
                              </td>
                              <td className="px-3 py-1.5 text-right"><Money value={classTotal} /></td>
                              <td className="px-3 py-1.5 text-right"><Money value={classPaid} tone="emerald" /></td>
                              <td className="px-3 py-1.5 text-right"><Money value={classDue} tone="rose" /></td>
                              <td />
                            </tr>
                            {classRows.map((row) => (
                              <Tr key={row.student_id} theme={T}>
                                <td className="px-3 py-2 sticky left-0 bg-white z-10">
                                  <div className="flex items-center gap-2">
                                    <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-violet-100 to-indigo-100 text-violet-600 flex items-center justify-center text-[9px] font-extrabold shrink-0">
                                      {row.student_name?.charAt(0) || 'S'}
                                    </div>
                                    <span className="font-bold text-slate-700 truncate max-w-[130px]">{row.student_name}</span>
                                  </div>
                                </td>
                                <td className="px-2 py-2 sticky left-[170px] bg-white z-10">
                                  <span className="bg-sky-50 text-sky-700 font-semibold px-1.5 py-0.5 rounded text-[10px]">{row.class_name}</span>
                                </td>
                                {ALL_BS_MONTHS.map(m => {
                                  const md = row.months[m];
                                  const hasFee = md && md.total > 0;
                                  const due = hasFee ? Number(md.due ?? (Number(md.total) - Number(md.paid))) : 0;
                                  const paidAmt = hasFee ? Number(md.paid) : 0;
                                  const fullPaid = hasFee && due <= 0 && paidAmt > 0;
                                  const partial = hasFee && !fullPaid && paidAmt > 0;
                                  return (
                                    <td key={m} className="px-1.5 py-2 text-center">
                                      {hasFee ? (
                                        <div className={`rounded-lg px-1 py-0.5 ${fullPaid ? 'bg-emerald-50' : partial ? 'bg-amber-50' : 'bg-rose-50' }`}>
                                          <div className={`text-[10px] font-bold ${fullPaid ? 'text-emerald-700' : partial ? 'text-amber-700' : 'text-rose-600' }`}>
                                            {Number(md.total).toLocaleString()}
                                          </div>
                                          {paidAmt > 0 && (
                                            <div className={`text-[9px] ${fullPaid ? 'text-emerald-500' : 'text-amber-600'}`}>
                                              pd: {Number(md.paid).toLocaleString()}
                                            </div>
                                          )}
                                          {partial && (
                                            <div className="text-[9px] text-rose-500 font-bold">
                                              due: {due.toLocaleString()}
                                            </div>
                                          )}
                                        </div>
                                      ) : <span className="text-slate-300">—</span>}
                                    </td>
                                  );
                                })}
                                <td className="px-3 py-2 text-right"><Money value={row.total} /></td>
                                <td className="px-3 py-2 text-right"><Money value={row.paid} tone="emerald" /></td>
                                <td className="px-3 py-2 text-right"><Money value={row.balance} tone="rose" /></td>
                                <td className="px-3 py-2 text-right">
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${getStatusStyle(row.status)}`}>
                                    {row.status === 'paid' ? '✓ Paid' : row.status === 'partial' ? '◐ Partial' : '✗ Unpaid' }
                                  </span>
                                </td>
                              </Tr>
                            ))}
                          </Fragment>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* Generate Modal */}
      {showGenerate && (
        <Modal theme={T} emoji="📄" title="Generate Invoices"
          subtitle="Create invoices for a class" onClose={() => setShowGenerate(false)}
          footer={
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowGenerate(false)}
                className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">Cancel</button>
              <button onClick={handleGenerate} disabled={generating || !genClass || !genYear}
                className="px-5 py-2 text-sm font-bold bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl shadow-lg shadow-sky-200/50 hover:shadow-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed">
                {generating ? 'Generating…' : 'Generate Invoices' }
              </button>
            </div>
          }>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Class" required>
                <select value={genClass} onChange={e => setGenClass(e.target.value)} className={inputCls}>
                  <option value="">Select Class</option>
                  {uniqueClasses.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
              <Field label="Academic Year" required>
                <select value={genYear} onChange={e => setGenYear(e.target.value)} className={inputCls}>
                  <option value="">Select Year</option>
                  {years.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <NepaliDateField label="Issue Date" value={genDateBs} onChange={v => setGenDateBs(v)} onAdChange={v => setGenDate(v)} />
              <NepaliDateField label="Due Date" value={genDueDateBs} onChange={v => setGenDueDateBs(v)} onAdChange={v => setGenDueDate(v)} />
            </div>
            <div>
              <GroupLabel emoji="📅">Months</GroupLabel>
              <div className="flex items-center gap-1.5 mb-2 mt-1.5">
                <button type="button" onClick={() => setGenMonths([...ALL_BS_MONTHS])}
                  className="px-2.5 py-1 bg-sky-50 text-sky-600 rounded-xl text-[10px] font-bold hover:bg-sky-100 transition-colors">Select All</button>
                <button type="button" onClick={() => setGenMonths([])}
                  className="px-2.5 py-1 bg-slate-100 text-slate-500 rounded-xl text-[10px] font-bold hover:bg-slate-200 transition-colors">Clear</button>
                {genMonths.length > 0 && <span className="text-[10px] text-sky-600 font-bold ml-1">{genMonths.length} selected</span>}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {ALL_BS_MONTHS.map(m => (
                  <button key={m} type="button" onClick={() => setGenMonths(prev => prev.includes(m) ? prev.filter(x => x !== m) : [...prev, m])}
                    className={`px-2 py-1.5 rounded-xl text-[11px] font-bold border transition-all ${
                      genMonths.includes(m)
                        ? 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white border-transparent shadow-md shadow-sky-200/40'
                        : 'bg-white text-slate-500 border-slate-200 hover:border-sky-300 hover:bg-sky-50' }`}>
                    {m.slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>
            {genClass && (
              <div className="bg-sky-50 rounded-2xl p-3 text-xs text-sky-700 border border-sky-100">
                👨‍🎓 Students in <b>{genClass}</b>: {allStudents.filter(s => s.class_room_name === genClass).length}
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
