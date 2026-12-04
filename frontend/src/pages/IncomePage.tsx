import { apiError } from '../utils/apiError';
import { useEffect, useState, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useActiveAcademicYear } from '../context/AcademicYearContext';
import NepaliDateField from '../components/NepaliDateField';
import SignatureBlock from '../components/SignatureBlock';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import {
  incomes, incomeCategories, schoolSetup, bankAccountApi,
  accountingApi, academicYears, students,
} from '../api';
import type {
  Income, IncomeCategory, IncomeDashboard, IncomeJournal, IncomeReceiptData,
  IncomeAttachment, PaginatedResponse, SchoolProfile, BankAccount, ChartOfAccount,
} from '../types';
import {
  inputCls, themeInputCls, THEMES, PageHeader, StatCard, TabCards, NoticeBar,
  SearchInput, Chips, Panel, SectionTitle, Th, Tr, EmptyState, LoadingState,
  Badge, Money, AddButton, RowActions, Field, ToggleRow, GroupLabel, Modal, ModalFooter,
} from '../components/CuteUI';
import { getLocalDateString } from '../utils/nepaliDate';

const PAYMENT_METHODS = ['Cash', 'Bank', 'Cheque', 'Online Transfer', 'QR', 'Mobile Banking', 'Card', 'eSewa', 'Khalti', 'IME Pay', 'Other'];
const SOURCE_TYPES = ['Student', 'Parent', 'Government', 'Organization', 'Donor', 'Sponsor', 'Bank', 'Tenant', 'Customer', 'Other'];
const GROUP_BY_OPTIONS = [
  { value: 'detail', label: 'Detail' },
  { value: 'daily', label: 'Daily' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'category', label: 'Category' },
  { value: 'account', label: 'Account' },
  { value: 'payment_method', label: 'Payment Method' },
  { value: 'source', label: 'Source' },
  { value: 'fiscal_year', label: 'Fiscal Year' },
  { value: 'session', label: 'Session' },
  { value: 'student', label: 'Student' },
];

type BadgeTone = 'slate' | 'sky' | 'emerald' | 'amber' | 'rose' | 'indigo' | 'violet';

const STATUS_TONES: Record<string, BadgeTone> = {
  Draft: 'slate',
  Pending: 'amber',
  Approved: 'sky',
  Posted: 'emerald',
  Cancelled: 'rose',
  Reversed: 'indigo',
};

const STATUS_EMOJI: Record<string, string> = {
  Draft: '📝', Pending: '⏳', Approved: '✅', Posted: '📮', Cancelled: '🚫', Reversed: '↩️',
};

const METHOD_BADGES: Record<string, { emoji: string; bg: string; text: string }> = {
  Cash: { emoji: '💵', bg: 'bg-emerald-50', text: 'text-emerald-600' },
  Bank: { emoji: '🏦', bg: 'bg-sky-50', text: 'text-sky-600' },
  Cheque: { emoji: '📄', bg: 'bg-amber-50', text: 'text-amber-600' },
  'Online Transfer': { emoji: '🌐', bg: 'bg-cyan-50', text: 'text-cyan-600' },
  QR: { emoji: '🔳', bg: 'bg-slate-50', text: 'text-slate-500' },
  'Mobile Banking': { emoji: '📱', bg: 'bg-green-50', text: 'text-green-600' },
  Card: { emoji: '💳', bg: 'bg-sky-50', text: 'text-sky-700' },
  eSewa: { emoji: '📱', bg: 'bg-purple-50', text: 'text-purple-500' },
  Khalti: { emoji: '📱', bg: 'bg-indigo-50', text: 'text-indigo-500' },
  'IME Pay': { emoji: '📱', bg: 'bg-violet-50', text: 'text-violet-500' },
  Other: { emoji: '💳', bg: 'bg-slate-50', text: 'text-slate-500' },
};

const MINI_TONES: Record<BadgeTone, string> = {
  slate: 'bg-slate-100 text-slate-600 hover:bg-slate-200',
  sky: 'bg-sky-50 text-sky-600 hover:bg-sky-100',
  emerald: 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100',
  amber: 'bg-amber-50 text-amber-600 hover:bg-amber-100',
  rose: 'bg-rose-50 text-rose-600 hover:bg-rose-100',
  indigo: 'bg-indigo-50 text-indigo-600 hover:bg-indigo-100',
  violet: 'bg-violet-50 text-violet-600 hover:bg-violet-100',
};

function MiniAction({ label, title, tone = 'slate', onClick }: {
  label: string; title?: string; tone?: BadgeTone; onClick: () => void;
}) {
  return (
    <button onClick={onClick} title={title}
      className={`px-2 py-1 rounded-xl text-[10px] font-bold whitespace-nowrap transition-colors ${MINI_TONES[tone]}`}>
      {label}
    </button>
  );
}

function amountInWords(num: number): string {
  if (!num || num <= 0) return 'Zero Rupees Only';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const convert = (n: number): string => {
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
    if (n < 1000) return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' and ' + convert(n % 100) : '');
    if (n < 100000) return convert(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 ? ' ' + convert(n % 1000) : '');
    if (n < 10000000) return convert(Math.floor(n / 100000)) + ' Lakh' + (n % 100000 ? ' ' + convert(n % 100000) : '');
    return convert(Math.floor(n / 10000000)) + ' Crore' + (n % 10000000 ? ' ' + convert(n % 10000000) : '');
  };
  const rupees = Math.floor(num);
  const paise = Math.round((num - rupees) * 100);
  let result = 'NPR ' + convert(rupees) + ' Rupees';
  if (paise > 0) result += ' and ' + convert(paise) + ' Paisa';
  return result + ' Only';
}

const fmt = (n: number | string | undefined | null) => (Number(n || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Income pages are fully automatic: every record is auto-posted from fee
// collection, so all manual entry/action buttons are hidden (read-only view).
const INCOME_READ_ONLY = true;

const fetchPagedAll = async <T,>(fn: (params: Record<string, any>) => Promise<{ data: PaginatedResponse<T> }>, params: Record<string, any> = {}): Promise<T[]> => {
  const out: T[] = [];
  let next: string | null = null;
  let page = 1;
  do {
    const res = await fn({ ...params, page, page_size: 200 });
    out.push(...(res.data.results || []));
    next = res.data.next;
    page += 1;
  } while (next);
  return out;
};

interface ReceiptDataState {
  income: Income;
  school: SchoolProfile;
}

export default function IncomePage() {
  const { user } = useAuth();
  const { currentYear } = useActiveAcademicYear();
  const [tab, setTab] = useState<'income' | 'categories'>('income');

  // Data
  const [data, setData] = useState<Income[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [dashboard, setDashboard] = useState<IncomeDashboard | null>(null);
  const [categories, setCategories] = useState<IncomeCategory[]>([]);

  // Filters
  const [filters, setFilters] = useState<Record<string, any>>(() => currentYear?.id ? { academic_year: currentYear.id } : {});
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');

  // Modals
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Income | null>(null);
  const [viewing, setViewing] = useState<Income | null>(null);
  const [journal, setJournal] = useState<IncomeJournal | null>(null);
  const [journalLoading, setJournalLoading] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptDataState | null>(null);
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmAction, setConfirmAction] = useState<null | { type: string; income: Income }>(null);
  const [actionReason, setActionReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [incomeAccounts, setIncomeAccounts] = useState<ChartOfAccount[]>([]);
  const [depositAccounts, setDepositAccounts] = useState<ChartOfAccount[]>([]);
  const [fiscalYears, setFiscalYears] = useState<any[]>([]);
  const [allYears, setAllYears] = useState<any[]>([]);
  const [reportGroupBy, setReportGroupBy] = useState('detail');
  const [exporting, setExporting] = useState(false);

  const isAdmin = user?.role === 'ADMIN';

  const buildParams = useCallback((p: Record<string, any> = {}) => {
    const params: Record<string, any> = { page: p.page ?? 1, page_size: 50, ordering: '-date,-created_at' };
    if (filters.search || search) params.search = search || filters.search;
    if (filters.category) params.category = filters.category;
    if (filters.status) params.status = filters.status;
    if (filters.payment_method) params.payment_method = filters.payment_method;
    if (filters.fiscal_year) params.fiscal_year = filters.fiscal_year;
    if (filters.academic_year) params.academic_year = filters.academic_year;
    if (filters.account) params.account = filters.account;
    if (filters.source) params.source = filters.source;
    if (filters.received_by) params.received_by = filters.received_by;
    if (dateFrom) params.date_bs_from = dateFrom;
    if (dateTo) params.date_bs_to = dateTo;
    return params;
  }, [filters, search, dateFrom, dateTo]);

  const loadData = useCallback(async (p = page) => {
    setLoading(true);
    try {
      const res = await incomes.list(buildParams({ page: p }));
      setData(res.data.results || []);
      setTotal(res.data.count);
      setPage(p);
    } catch {
      toast.error('Failed to load income records');
    } finally {
      setLoading(false);
    }
  }, [buildParams]);

  useEffect(() => { loadData(page); }, [loadData, page]);

  // The context may still be loading on first render; apply the running
  // session as soon as it is known, without overwriting a user's choice.
  useEffect(() => {
    if (currentYear?.id) {
      setFilters(prev => (prev.academic_year ? prev : { ...prev, academic_year: currentYear.id }));
    }
  }, [currentYear?.id]);

  useEffect(() => {
    Promise.all([
      incomes.dashboard(),
      incomeCategories.list({ is_active: true, page_size: 200 }),
      bankAccountApi.list({ is_active: true, page_size: 200 }),
      schoolSetup.fiscalYears.list({ page_size: 200 }),
      academicYears.list(),
      accountingApi.accounts.list({ account_type: 'Income', is_active: true, page_size: 1000 }),
      accountingApi.accounts.list({ account_type: 'Asset', is_active: true, page_size: 1000 }),
    ]).then(([d, c, b, f, y, inc, ast]) => {
      setDashboard(d.data);
      setCategories((c.data.results || []) as IncomeCategory[]);
      setBankAccounts((b.data.results || []) as BankAccount[]);
      setFiscalYears((f.data.results || []) as any[]);
      setAllYears((y.data.results || []) as any[]);
      setIncomeAccounts(((inc.data.results || []) as ChartOfAccount[]).filter(a => !a.is_group));
      setDepositAccounts(((ast.data.results || []) as ChartOfAccount[]).filter(a => !a.is_group && a.is_active !== false));
    }).catch(() => {});
  }, []);

  const incomeRows = data.filter(x => x.status !== 'Reversed');
  const totalIncome = incomeRows.reduce((s, x) => s + Number(x.total_amount || x.net_amount || x.amount || 0), 0);

  const openCreate = () => { setEditing(null); setShowForm(true); };
  const openEdit = (e: Income) => { setEditing(e); setShowForm(true); };
  const openView = (e: Income) => setViewing(e);

  const openJournal = async (e: Income) => {
    setJournalLoading(true);
    try {
      const res = await incomes.journal(e.id);
      setJournal(res.data);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to load journal');
    } finally {
      setJournalLoading(false);
    }
  };

  const openReceipt = async (e: Income) => {
    try {
      const res = await incomes.receipt(e.id);
      setReceipt(res.data);
      setTimeout(() => window.print(), 500);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Receipt not available');
    }
  };

  const openPrint = async (e: Income) => {
    try {
      const res = await incomes.receipt(e.id);
      setReceipt(res.data);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Receipt not available');
    }
  };

  const runAction = async () => {
    if (!confirmAction) return;
    setActionBusy(true);
    try {
      const { type, income } = confirmAction;
      if (type === 'cancel') await incomes.cancel(income.id, actionReason);
      else if (type === 'reverse') await incomes.reverse(income.id, actionReason);
      else if (type === 'approve') await incomes.approve(income.id);
      else if (type === 'post') await incomes.post(income.id);
      const labels: Record<string, string> = {
        cancel: 'Income cancelled', reverse: 'Income reversed',
        approve: 'Income approved', post: 'Income posted to accounting',
      };
      toast.success(labels[type] || 'Done');
      setConfirmAction(null);
      setActionReason('');
      loadData();
      incomes.dashboard().then(d => setDashboard(d.data)).catch(() => {});
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Action failed');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!viewing) return;
    setDeleting(true);
    try {
      await incomes.delete(viewing.id);
      toast.success('Income deleted');
      setShowDelete(false);
      setViewing(null);
      loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Only draft income can be deleted');
    } finally {
      setDeleting(false);
    }
  };

  const clearFilters = () => {
    setFilters(currentYear?.id ? { academic_year: currentYear.id } : {});
    setSearch('');
    setDateFrom('');
    setDateTo('');
  };

  const exportData = async (format: 'xlsx' | 'csv' | 'pdf') => {
    setExporting(true);
    try {
      const params: Record<string, any> = {
        group_by: reportGroupBy,
        page_size: 1000,
      };
      if (search) params.search = search;
      if (filters.category) params.category = filters.category;
      if (filters.status) params.status = filters.status;
      if (filters.payment_method) params.payment_method = filters.payment_method;
      if (filters.fiscal_year) params.fiscal_year = filters.fiscal_year;
      if (filters.academic_year) params.academic_year = filters.academic_year;
      if (filters.account) params.account = filters.account;
      if (filters.source) params.source = filters.source;
      if (dateFrom) params.date_bs_from = dateFrom;
      if (dateTo) params.date_bs_to = dateTo;

      if (format === 'pdf') {
        const res = await incomes.reportDownload({ ...params, export: 'pdf' });
        const blob = res.data as Blob;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `income-report-${reportGroupBy}-${getLocalDateString()}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success('PDF report downloaded');
        return;
      }

      const all = await fetchPagedAll<Income>(incomes.list, params);
      const rows: Record<string, any>[] = all.map(x => ({
        'Income No': x.income_no,
        'Receipt No': x.receipt_no,
        'Date': x.date,
        'Date BS': x.date_bs,
        'Category': x.category_name,
        'Source': x.source_name || x.payer_name,
        'Received From': x.payer_name,
        'Student': x.student_name,
        'Description': x.title,
        'Payment Method': x.payment_method,
        'Bank Account': x.bank_account_name,
        'Reference': x.reference_number,
        'Cheque No': x.cheque_number,
        'Amount': Number(x.amount || 0),
        'Discount': Number(x.discount || 0),
        'Tax': Number(x.tax_amount || 0),
        'Net Amount': Number(x.net_amount || 0),
        'Total': Number(x.total_amount || 0),
        'Status': x.status,
        'Received By': x.created_by_name,
        'Voucher No': x.voucher_no,
      }));
      if (format === 'xlsx') {
        const XLSX = await import('xlsx');
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Income');
        XLSX.writeFile(wb, `income-${getLocalDateString()}.xlsx`);
      } else {
        const header = Object.keys(rows[0] || {});
        const csv = [header.join(','), ...rows.map(r => header.map(h => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
        const blob = new Blob(["\uFEFF" + csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `income-${getLocalDateString()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      }
      toast.success(`${format.toUpperCase()} exported`);
    } catch (err: any) {
      toast.error('Export failed');
    } finally {
      setExporting(false);
    }
  };

  const stats = [
    { label: 'Today', value: dashboard?.today_total || 0, emoji: '🎯', tint: 'bg-sky-400' },
    { label: 'This Week', value: dashboard?.week_total || 0, emoji: '📅', tint: 'bg-indigo-400' },
    { label: 'This Month', value: dashboard?.month_total || 0, emoji: '📆', tint: 'bg-violet-400' },
    { label: 'Fiscal Year', value: dashboard?.fiscal_year_total || 0, emoji: '🗓️', tint: 'bg-emerald-400' },
    { label: 'Cash', value: dashboard?.cash_total || 0, emoji: '💵', tint: 'bg-amber-400' },
    { label: 'Bank', value: dashboard?.bank_total || 0, emoji: '🏦', tint: 'bg-sky-400' },
    { label: 'Pending', value: dashboard?.pending_count || 0, emoji: '⏳', tint: 'bg-amber-400' },
    { label: 'Cancelled / Reversed', value: (dashboard?.cancelled_count || 0) + (dashboard?.reversed_count || 0), emoji: '🚫', tint: 'bg-rose-400' },
  ];

  return (
    <div className="animate-fadeIn space-y-3.5">
      <PageHeader dense theme={THEMES.sky} emoji="💵" title="Income Management" decor={['💰', '✨', '🌈']}
        subtitle="Record, approve, post and reconcile school income with full double-entry accounting"
        badge={{ emoji: '🧾', value: dashboard?.transaction_count ?? total, label: 'Records' }} />

      {(dashboard?.current_fiscal_year || dashboard?.current_academic_year) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {dashboard?.current_fiscal_year && <Badge tone="sky">📅 FY: {dashboard.current_fiscal_year.name}</Badge>}
          {dashboard?.current_academic_year && <Badge tone="indigo">🎓 Session: {dashboard.current_academic_year.name}</Badge>}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
        {stats.map(s => (
          <StatCard key={s.label} dense theme={THEMES.sky} emoji={s.emoji} label={s.label}
            value={`Rs. ${Number(s.value).toLocaleString('en-IN')}`} tint={s.tint} />
        ))}
      </div>

      <TabCards dense theme={THEMES.sky} cols="grid-cols-2"
        tabs={[
          { key: 'income', label: 'Income Records', desc: 'Receipts, journals & receipts', emoji: '💰', count: total },
          { key: 'categories', label: 'Income Categories', desc: 'Map categories to accounts', emoji: '🏷️', count: categories.length },
        ]}
        active={tab} onChange={k => setTab(k as 'income' | 'categories')} />

      {tab === 'income' && (
        <>
          <Panel className="p-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput value={search} onChange={setSearch} placeholder="Search income no, title, payer…" />

              <select value={filters.category || ''} onChange={e => setFilters({ ...filters, category: e.target.value })}
                className={`${themeInputCls(THEMES.sky)} !w-auto !py-1.5 !text-xs`}>
                <option value="">All Categories</option>
                {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={filters.payment_method || ''} onChange={e => setFilters({ ...filters, payment_method: e.target.value })}
                className={`${themeInputCls(THEMES.sky)} !w-auto !py-1.5 !text-xs`}>
                <option value="">All Methods</option>
                {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
              <select value={filters.fiscal_year || ''} onChange={e => setFilters({ ...filters, fiscal_year: e.target.value })}
                className={`${themeInputCls(THEMES.sky)} !w-auto !py-1.5 !text-xs`}>
                <option value="">All Fiscal Years</option>
                {fiscalYears.map(f => <option key={f.id} value={f.id}>{f.name}{f.is_closed ? ' (Closed)' : ''}</option>)}
              </select>
              <select value={filters.academic_year || ''} onChange={e => setFilters({ ...filters, academic_year: e.target.value })}
                className={`${themeInputCls(THEMES.sky)} !w-auto !py-1.5 !text-xs`}>
                <option value="">All Sessions</option>
                {allYears.map(y => <option key={y.id} value={y.id}>{y.name}</option>)}
              </select>
              <select value={filters.account || ''} onChange={e => setFilters({ ...filters, account: e.target.value })}
                className={`${themeInputCls(THEMES.sky)} !w-auto !max-w-[170px] !py-1.5 !text-xs`}>
                <option value="">All Accounts</option>
                <optgroup label="Income (Credit)">
                  {incomeAccounts.map(a => <option key={a.id} value={a.id}>{a.code} - {a.name}</option>)}
                </optgroup>
                <optgroup label="Cash/Bank (Debit)">
                  {depositAccounts.map(a => <option key={a.id} value={a.id}>{a.code} - {a.name}</option>)}
                </optgroup>
              </select>
              <select value={filters.source || ''} onChange={e => setFilters({ ...filters, source: e.target.value })}
                className={`${themeInputCls(THEMES.sky)} !w-auto !py-1.5 !text-xs`}>
                <option value="">All Sources</option>
                <option value="manual">Manual Income</option>
                <option value="system">System Generated (Fee)</option>
              </select>

              <NepaliDateField label="From" compact value={dateFrom} onChange={setDateFrom} />
              <NepaliDateField label="To" compact value={dateTo} onChange={setDateTo} />

              <button onClick={() => loadData(1)}
                className="px-3 py-1.5 bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-full text-[11px] font-bold shadow-md shadow-sky-200/50 hover:shadow-lg transition-all">
                ✅ Apply
              </button>
              <button onClick={clearFilters}
                className="px-3 py-1.5 bg-white border border-slate-100 text-slate-500 rounded-full text-[11px] font-bold hover:bg-slate-50 transition-colors">
                ✕ Clear
              </button>

              <div className="flex-1" />

              <select value={reportGroupBy} onChange={e => setReportGroupBy(e.target.value)}
                className={`${themeInputCls(THEMES.sky)} !w-auto !py-1.5 !text-xs`}>
                {GROUP_BY_OPTIONS.map(g => <option key={g.value} value={g.value}>{g.label}</option>)}
              </select>
              <MiniAction label="📊 Excel" title="Export Excel" tone="emerald" onClick={() => exportData('xlsx')} />
              <MiniAction label="📄 CSV" title="Export CSV" tone="sky" onClick={() => exportData('csv')} />
              <MiniAction label="📕 PDF" title="Export PDF" tone="rose" onClick={() => exportData('pdf')} />
              {!INCOME_READ_ONLY && <AddButton theme={THEMES.sky} onClick={openCreate} label="Add Income" />}
            </div>

            <div className="mt-2">
              <Chips theme={THEMES.sky} value={filters.status || 'all'}
                onChange={k => setFilters({ ...filters, status: k === 'all' ? undefined : k })}
                items={[
                  { key: 'all', label: '🌈 All Status' },
                  { key: 'Draft', label: '📝 Draft' },
                  { key: 'Pending', label: '⏳ Pending' },
                  { key: 'Approved', label: '✅ Approved' },
                  { key: 'Posted', label: '📮 Posted' },
                  { key: 'Cancelled', label: '🚫 Cancelled' },
                  { key: 'Reversed', label: '↩️ Reversed' },
                ]} />
            </div>
          </Panel>

          {INCOME_READ_ONLY && (
            <NoticeBar tone="sky" emoji="ℹ️">
              Income records are auto-posted from fee collections, so this view is read-only 🧾
            </NoticeBar>
          )}

          <SectionTitle emoji="💰" title="Income Records"
            sub={`${data.length} shown of ${total} total · this page ${fmt(totalIncome)}`}
            right={!INCOME_READ_ONLY ? <AddButton theme={THEMES.sky} onClick={openCreate} label="Add Income" /> : undefined} />

          <Panel>
            {loading ? (
              <LoadingState theme={THEMES.sky} label="Loading income records…" />
            ) : data.length === 0 ? (
              <EmptyState theme={THEMES.sky} emoji="💰" title="No income records found"
                hint="Income records appear automatically from fee collections" />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Income Management</caption>
                    <thead className="border-b border-slate-100 bg-slate-50/60">
                      <tr>
                        <Th className="w-10">#</Th>
                        <Th>🧾 Receipt</Th>
                        <Th>📅 Date</Th>
                        <Th>🏷️ Category</Th>
                        <Th>👤 From</Th>
                        <Th>📝 Detail</Th>
                        <Th>💳 Method</Th>
                        <Th className="hidden xl:table-cell">🏦 Account</Th>
                        <Th align="right">💰 Amount</Th>
                        <Th>⭐ Status</Th>
                        <Th className="hidden 2xl:table-cell">🧑‍💼 By</Th>
                        <Th align="right" />
                      </tr>
                    </thead>
                    <tbody>
                      {data.map((item, i) => {
                        const methodBadge = METHOD_BADGES[item.payment_method] || METHOD_BADGES.Other;
                        return (
                          <Tr key={item.id} theme={THEMES.sky}>
                            <td className="px-3 py-2.5 text-xs text-slate-300 font-bold">{(page - 1) * 50 + i + 1}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              <span className="font-mono text-[11px] px-2 py-0.5 bg-slate-100 rounded-md text-slate-600">{item.income_no || '-'}</span>
                            </td>
                            <td className="px-3 py-2.5 text-xs text-slate-500 whitespace-nowrap">{item.date_bs || item.date}</td>
                            <td className="px-3 py-2.5">
                              <Badge tone="sky">{item.category_name || '-'}</Badge>
                            </td>
                            <td className="px-3 py-2.5 text-xs text-slate-600 max-w-[120px] truncate" title={item.source_name || item.payer_name}>{item.source_name || item.payer_name || '-'}</td>
                            <td className="px-3 py-2.5 text-xs text-slate-500 max-w-[160px] truncate" title={item.title}>{item.title || item.description || '-'}</td>
                            <td className="px-3 py-2.5">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${methodBadge.bg} ${methodBadge.text}`}>
                                {methodBadge.emoji} {item.payment_method}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-xs text-slate-500 max-w-[120px] truncate hidden xl:table-cell" title={item.deposit_account_name}>{item.deposit_account_name || '-'}</td>
                            <td className="px-3 py-2.5 text-right"><Money value={item.total_amount} tone="emerald" strong /></td>
                            <td className="px-3 py-2.5">
                              <Badge tone={STATUS_TONES[item.status] || 'slate'}>
                                {STATUS_EMOJI[item.status] || '•'} {item.status_display || item.status}
                              </Badge>
                            </td>
                            <td className="px-3 py-2.5 text-xs text-slate-500 max-w-[90px] truncate hidden 2xl:table-cell" title={item.created_by_name}>{item.created_by_name || '-'}</td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center justify-end gap-1 flex-wrap">
                                <MiniAction label="👁️ View" title="View" tone="sky" onClick={() => openView(item)} />
                                {!INCOME_READ_ONLY && (item.status === 'Draft' || item.status === 'Pending') && (
                                  <MiniAction label="✏️ Edit" title="Edit" tone="indigo" onClick={() => openEdit(item)} />
                                )}
                                {item.voucher_no && (
                                  <MiniAction label="📒 Journal" title="Journal" tone="amber" onClick={() => openJournal(item)} />
                                )}
                                <MiniAction label="🖨️ Print" title="Print receipt" tone="emerald" onClick={() => openPrint(item)} />
                                {!INCOME_READ_ONLY && item.status === 'Pending' && isAdmin && (
                                  <MiniAction label="Approve" title="Approve" tone="emerald" onClick={() => setConfirmAction({ type: 'approve', income: item })} />
                                )}
                                {!INCOME_READ_ONLY && item.status === 'Approved' && isAdmin && (
                                  <MiniAction label="Post" title="Post to accounting" tone="indigo" onClick={() => setConfirmAction({ type: 'post', income: item })} />
                                )}
                                {!INCOME_READ_ONLY && (item.status === 'Pending' || item.status === 'Approved') && isAdmin && (
                                  <MiniAction label="Cancel" title="Cancel" tone="rose" onClick={() => setConfirmAction({ type: 'cancel', income: item })} />
                                )}
                                {!INCOME_READ_ONLY && item.status === 'Posted' && isAdmin && (
                                  <MiniAction label="Reverse" title="Reverse" tone="violet" onClick={() => setConfirmAction({ type: 'reverse', income: item })} />
                                )}
                                {!INCOME_READ_ONLY && item.status === 'Draft' && (
                                  <MiniAction label="🗑️ Delete" title="Delete" tone="rose" onClick={() => { setShowDelete(true); setViewing(item); }} />
                                )}
                              </div>
                            </td>
                          </Tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {total > 50 && (
                  <div className="flex items-center justify-between px-3 py-2 border-t border-slate-100 bg-slate-50/60">
                    <p className="text-[11px] text-slate-400 font-semibold">{total} records</p>
                    <div className="flex items-center gap-2">
                      <button onClick={() => loadData(page - 1)} disabled={page <= 1}
                        className="text-[11px] px-2.5 py-1 bg-white border border-sky-100 text-sky-600 rounded-full hover:bg-sky-50 disabled:opacity-40 font-bold transition-colors">← Prev</button>
                      <span className="text-[11px] text-slate-500 font-bold">Page {page}</span>
                      <button onClick={() => loadData(page + 1)} disabled={page * 50 >= total}
                        className="text-[11px] px-2.5 py-1 bg-white border border-sky-100 text-sky-600 rounded-full hover:bg-sky-50 disabled:opacity-40 font-bold transition-colors">Next →</button>
                    </div>
                  </div>
                )}
              </>
            )}
          </Panel>
        </>
      )}

      {tab === 'categories' && (
        <CategoriesTab categories={categories} onChanged={setCategories} />
      )}

      {showForm && !INCOME_READ_ONLY && (
        <IncomeFormModal
          editing={editing}
          categories={categories}
          bankAccounts={bankAccounts}
          fiscalYears={fiscalYears}
          onClose={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); loadData(); incomes.dashboard().then(d => setDashboard(d.data)).catch(() => {}); }}
        />
      )}

      {viewing && (
        <ViewModal income={viewing} onClose={() => setViewing(null)}
          onEdit={() => { const v = viewing; setViewing(null); openEdit(v); }}
          onDelete={() => setShowDelete(true)} />
      )}

      {journalLoading && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white/80 rounded-3xl p-8 shadow-2xl animate-fadeIn">
            <LoadingState theme={THEMES.sky} label="Loading journal voucher…" />
          </div>
        </div>
      )}

      {journal && !journalLoading && (
        <JournalModal journal={journal} onClose={() => setJournal(null)} />
      )}

      {confirmAction && (
        <ConfirmModal
          action={confirmAction}
          reason={actionReason}
          setReason={setActionReason}
          busy={actionBusy}
          onConfirm={runAction}
          onClose={() => setConfirmAction(null)}
        />
      )}

      <DeleteConfirmModal
        open={showDelete}
        onCancel={() => setShowDelete(false)}
        onConfirm={handleDelete}
        deleting={deleting}
        name={`Income ${viewing?.income_no || ''}`}
      />

      {receipt && (
        <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} onPrint={() => { setTimeout(() => window.print(), 300); }} />
      )}
    </div>
  );
}

/* ============ Categories Tab ============ */

function CategoriesTab({ categories, onChanged }: { categories: IncomeCategory[]; onChanged: (c: IncomeCategory[]) => void }) {
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<IncomeCategory | null>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);

  const reload = useCallback(async () => {
    try {
      const res = await incomeCategories.list({ page_size: 200 });
      onChanged((res.data.results || []) as IncomeCategory[]);
    } catch { }
  }, [onChanged]);

  useEffect(() => { reload(); }, [reload]);

  const openCreate = () => { setEditing(null); setForm({ is_active: true, tax_rate: 0, tax_applicable: false }); setShowForm(true); };
  const openEdit = (c: IncomeCategory) => { setEditing(c); setForm({ ...c }); setShowForm(true); };

  const save = async () => {
    if (!form.name || !form.code) { toast.error('Name and code are required'); return; }
    setSaving(true);
    try {
      if (editing) await incomeCategories.update(editing.id, form);
      else await incomeCategories.create(form);
      toast.success(editing ? 'Category updated' : 'Category created');
      setShowForm(false);
      reload();
    } catch (err: any) {
      const msg = apiError(err, 'Failed to save category');
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (c: IncomeCategory) => {
    if (!window.confirm(`Delete category "${c.name}"?`)) return;
    try {
      await incomeCategories.delete(c.id);
      toast.success('Category deleted');
      reload();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Cannot delete category');
    }
  };

  const activeCount = categories.filter(c => c.is_active).length;

  return (
    <div className="animate-fadeIn space-y-3.5">
      <SectionTitle emoji="🏷️" title="Income Categories"
        sub={`${activeCount} active of ${categories.length} · mapped to the chart of accounts`}
        right={!INCOME_READ_ONLY ? <AddButton theme={THEMES.sky} onClick={openCreate} label="New Category" /> : undefined} />

      <Panel>
        {!categories.length ? (
          <EmptyState theme={THEMES.sky} emoji="🏷️" title="No income categories yet"
            hint="Categories group your income streams and map them to ledger accounts." />
        ) : (
          <div className="overflow-x-auto">
            <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Income Management</caption>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <Th>Category</Th>
                  <Th>Code</Th>
                  <Th className="hidden md:table-cell">Income Account</Th>
                  <Th>Default Method</Th>
                  <Th align="right">Tax</Th>
                  <Th>Status</Th>
                  <Th align="right" />
                </tr>
              </thead>
              <tbody>
                {categories.map(c => (
                  <Tr key={c.id} theme={THEMES.sky}>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-100 to-indigo-100 flex items-center justify-center text-sm">🏷️</span>
                        <span className="font-bold text-slate-700">{c.name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5"><span className="font-mono text-[11px] px-2 py-0.5 bg-slate-100 rounded-md text-slate-600">{c.code}</span></td>
                    <td className="px-3 py-2.5 text-xs text-slate-500 hidden md:table-cell">{c.income_account_name ? `${c.income_account_code} - ${c.income_account_name}` : '-'}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-500">{c.default_payment_method || '-'}</td>
                    <td className="px-3 py-2.5 text-right text-xs text-slate-600">
                      {c.tax_applicable ? <Badge tone="amber">🏷️ {Number(c.tax_rate)}%</Badge> : <span className="text-slate-300">No</span>}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone={c.is_active ? 'emerald' : 'slate'}>{c.is_active ? '● Active' : '○ Inactive'}</Badge>
                    </td>
                    <td className="px-3 py-2.5">
                      {!INCOME_READ_ONLY && (
                        <RowActions onEdit={() => openEdit(c)} onDelete={() => remove(c)} />
                      )}
                    </td>
                  </Tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {showForm && !INCOME_READ_ONLY && (
        <Modal theme={THEMES.sky} emoji="🏷️"
          title={editing ? 'Edit Income Category' : 'New Income Category'}
          subtitle="Categories map to income accounts in the chart of accounts"
          onClose={() => setShowForm(false)}
          footer={<ModalFooter theme={THEMES.sky} onCancel={() => setShowForm(false)} onSubmit={save} saving={saving} submitLabel={editing ? 'Update' : 'Create'} />}>
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Name" required>
                <input className={inputCls} value={form.name || ''} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Library Income" />
              </Field>
              <Field label="Code" required>
                <input className={inputCls} value={form.code || ''} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase().replace(/\s+/g, '_') })} placeholder="e.g. LIBRARY_INCOME" />
              </Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Parent Category">
                <select className={inputCls} value={form.parent || ''} onChange={e => setForm({ ...form, parent: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">None (Top Level)</option>
                  {categories.filter(c => c.parent === null).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Default Payment Method">
                <select className={inputCls} value={form.default_payment_method || 'Cash'} onChange={e => setForm({ ...form, default_payment_method: e.target.value })}>
                  {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Tax Applicable">
                <select className={inputCls} value={form.tax_applicable ? '1' : '0'} onChange={e => setForm({ ...form, tax_applicable: e.target.value === '1' })}>
                  <option value="0">No</option><option value="1">Yes</option>
                </select>
              </Field>
              <Field label="Default Tax Rate (%)">
                <input type="number" className={inputCls} value={form.tax_rate || 0} onChange={e => setForm({ ...form, tax_rate: e.target.value })} />
              </Field>
            </div>
            <Field label="Description">
              <textarea className={inputCls} rows={2} value={form.description || ''} onChange={e => setForm({ ...form, description: e.target.value })} />
            </Field>
            <ToggleRow checked={!!form.is_active} onChange={v => setForm({ ...form, is_active: v })}
              title="Active" sub="This category is available for new income records" />
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ============ Income Form Modal ============ */

function IncomeFormModal({ editing, categories, bankAccounts, fiscalYears, onClose, onSaved }: {
  editing: Income | null;
  categories: IncomeCategory[];
  bankAccounts: BankAccount[];
  fiscalYears: any[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { currentYear } = useActiveAcademicYear();
  const [form, setForm] = useState<any>(() => ({
    academic_year: !editing && currentYear?.id ? currentYear.id : undefined,
    payment_method: editing?.payment_method || 'Cash',
    source_type: editing?.source_type || 'Other',
    status: editing?.status || 'Pending',
    tax_applicable: editing ? Number(editing.tax_rate) > 0 : false,
    ...(editing || {}),
  }));
  const [saving, setSaving] = useState(false);
  const [studentOptions, setStudentOptions] = useState<any[]>([]);
  const [studentSearch, setStudentSearch] = useState('');

  useEffect(() => {
    if (studentSearch.trim().length < 2) { setStudentOptions([]); return; }
    const t = setTimeout(() => {
      students.list({ search: studentSearch, page_size: 8 })
        .then(res => setStudentOptions((res.data.results || []).slice(0, 8)))
        .catch(() => setStudentOptions([]));
    }, 350);
    return () => clearTimeout(t);
  }, [studentSearch]);

  const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));

  const needsBank = ['Bank', 'Cheque', 'Online Transfer', 'QR', 'Mobile Banking', 'Card', 'eSewa', 'Khalti', 'IME Pay'].includes(form.payment_method);
  const isCheque = form.payment_method === 'Cheque';

  const submit = async () => {
    if (!form.date_bs && !form.date) { toast.error('Date is required'); return; }
    if (!form.category) { toast.error('Income category is required'); return; }
    if (!form.title) { toast.error('Title is required'); return; }
    if (!form.amount || Number(form.amount) <= 0) { toast.error('Amount must be greater than 0'); return; }
    if (needsBank && !form.bank_account) { toast.error('Select a bank account for this payment method'); return; }
    if (isCheque && !form.cheque_number) { toast.error('Cheque number is required'); return; }

    const payload: any = {
      title: form.title,
      description: form.description,
      reference_number: form.reference_number,
      date: form.date,
      date_bs: form.date_bs,
      fiscal_year: form.fiscal_year || undefined,
      academic_year: form.academic_year || undefined,
      category: form.category,
      source_type: form.source_type,
      source_name: form.source_name,
      source_reference: form.source_reference,
      student: form.student || undefined,
      payer_name: form.payer_name,
      contact_number: form.contact_number,
      address: form.address,
      pan_vat_number: form.pan_vat_number,
      amount: form.amount,
      discount: form.discount || 0,
      tax_applicable: !!form.tax_applicable,
      tax_rate: form.tax_rate || 0,
      payment_method: form.payment_method,
      bank_account: needsBank ? form.bank_account : undefined,
      deposit_account: form.deposit_account || undefined,
      transaction_reference: form.transaction_reference,
      cheque_number: form.cheque_number,
      cheque_bank_name: form.cheque_bank_name,
      cheque_date: form.cheque_date,
      cheque_date_bs: form.cheque_date_bs,
      remarks: form.remarks,
      status: form.status,
    };
    if (editing) delete (payload as any).status;

    setSaving(true);
    try {
      if (editing) await incomes.update(editing.id, payload);
      else await incomes.create(payload);
      toast.success(editing ? 'Income updated' : 'Income recorded');
      onSaved();
    } catch (err: any) {
      const d = err?.response?.data;
      const msg = apiError({ response: { data: d } }, 'Failed to save income');
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const selectedStudent = studentOptions.find(s => s.id === form.student);

  return (
    <Modal wide theme={THEMES.sky} emoji={editing ? '✏️' : '💵'}
      title={editing ? `Edit Income ${editing.income_no}` : 'Record Income'}
      subtitle={`Saved as a ${form.status || 'Pending'} income record`}
      onClose={onClose}
      footer={<ModalFooter theme={THEMES.sky} onCancel={onClose} onSubmit={submit} saving={saving} submitLabel={editing ? 'Update Income' : 'Record Income'} />}>
      <div className="space-y-4">
        <GroupLabel emoji="🗓️">When is this income happening?</GroupLabel>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <NepaliDateField label="Date *" value={form.date_bs || ''} onChange={v => set('date_bs', v)} onAdChange={v => set('date', v)} required />
          <Field label="Fiscal Year">
            <select className={inputCls} value={form.fiscal_year || ''} onChange={e => set('fiscal_year', e.target.value ? Number(e.target.value) : undefined)}>
              <option value="">Auto</option>
              {fiscalYears.map(f => <option key={f.id} value={f.id}>{f.name}{f.is_closed ? ' (Closed)' : ''}</option>)}
            </select>
          </Field>
          <Field label="Initial Status">
            <select className={inputCls} value={form.status || 'Pending'} onChange={e => set('status', e.target.value)} disabled={!!editing}>
              <option value="Draft">Draft</option>
              <option value="Pending">Pending</option>
            </select>
          </Field>
        </div>

        <GroupLabel emoji="🏷️">What is this income for?</GroupLabel>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Income Category" required
            hint={form.income_account ? `Income account: ${form.income_account_name || ''}` : undefined}>
            <select className={inputCls} value={form.category || ''} onChange={e => { const c = categories.find(x => x.id === Number(e.target.value)); set('category', Number(e.target.value)); set('income_account', c?.income_account || undefined); if (c?.tax_applicable) { set('tax_applicable', true); set('tax_rate', c.tax_rate || 0); } }}>
              <option value="">Select category</option>
              {categories.filter(c => !c.parent).map(c => (
                <optgroup key={c.id} label={c.name}>
                  {[c, ...categories.filter(x => x.parent === c.id)].map(x => <option key={x.id} value={x.id}>{x.id === c.id ? c.name : `  ${x.name}`}</option>)}
                </optgroup>
              ))}
            </select>
          </Field>
          <Field label="Title / Purpose" required>
            <input className={inputCls} value={form.title || ''} onChange={e => set('title', e.target.value)} placeholder="e.g. Donation from Mr. Sharma" />
          </Field>
        </div>

        <Field label="Description">
          <textarea className={inputCls} rows={2} value={form.description || ''} onChange={e => set('description', e.target.value)} placeholder="Optional description" />
        </Field>

        <GroupLabel emoji="👤">Who is paying?</GroupLabel>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="Source Type">
            <select className={inputCls} value={form.source_type || 'Other'} onChange={e => set('source_type', e.target.value)}>
              {SOURCE_TYPES.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </Field>
          <Field label="Source / Received From">
            <input className={inputCls} value={form.source_name || ''} onChange={e => set('source_name', e.target.value)} placeholder="Name of person/org" />
          </Field>
          <Field label="Source Reference">
            <input className={inputCls} value={form.source_reference || ''} onChange={e => set('source_reference', e.target.value)} placeholder="Optional ref" />
          </Field>
        </div>

        <Field label="Linked Student (optional)"
          hint={selectedStudent ? `Linked: ${selectedStudent.full_name} (${selectedStudent.admission_no})`
            : (form.student ? `Student ID ${form.student}` : undefined)}>
          <div className="relative">
            <input className={inputCls} value={studentSearch}
              onChange={e => { setStudentSearch(e.target.value); if (!e.target.value) set('student', undefined); }}
              placeholder="Type student name or admission no to search…" />
            {studentOptions.length > 0 && (
              <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-2xl shadow-xl max-h-48 overflow-y-auto">
                {studentOptions.map(s => (
                  <button key={s.id} type="button" onClick={() => { set('student', s.id); set('source_name', s.full_name || ''); setStudentSearch(`${s.full_name} (${s.admission_no || ''})`); setStudentOptions([]); }}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-sky-50 flex items-center justify-between transition-colors">
                    <span className="font-semibold text-slate-700">{s.full_name} <span className="text-slate-400 font-normal">({s.admission_no})</span></span>
                    <span className="text-sky-500 text-[10px] font-bold">{s.current_class_name}{s.section_name ? `-${s.section_name}` : ''}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="Payer Name"><input className={inputCls} value={form.payer_name || ''} onChange={e => set('payer_name', e.target.value)} /></Field>
          <Field label="Contact Number"><input className={inputCls} value={form.contact_number || ''} onChange={e => set('contact_number', e.target.value)} /></Field>
          <Field label="PAN/VAT No"><input className={inputCls} value={form.pan_vat_number || ''} onChange={e => set('pan_vat_number', e.target.value)} /></Field>
        </div>
        <Field label="Address"><input className={inputCls} value={form.address || ''} onChange={e => set('address', e.target.value)} /></Field>

        <GroupLabel emoji="💰">How much is coming in?</GroupLabel>
        <div className="p-3 rounded-2xl bg-sky-50/60 border border-sky-100 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Field label="Amount (Rs.)" required><input type="number" className={inputCls} value={form.amount || ''} onChange={e => set('amount', e.target.value)} placeholder="0.00" /></Field>
          <Field label="Discount"><input type="number" className={inputCls} value={form.discount || ''} onChange={e => set('discount', e.target.value)} placeholder="0.00" /></Field>
          <Field label="Tax (VAT)">
            <select className={inputCls} value={form.tax_applicable ? '1' : '0'} onChange={e => set('tax_applicable', e.target.value === '1')}>
              <option value="0">No</option><option value="1">Yes</option>
            </select>
          </Field>
          <Field label="Tax Rate (%)"><input type="number" className={inputCls} value={form.tax_rate || 0} onChange={e => set('tax_rate', e.target.value)} /></Field>
        </div>

        <GroupLabel emoji="💳">How was it paid?</GroupLabel>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Payment Method" required>
            <select className={inputCls} value={form.payment_method || 'Cash'} onChange={e => set('payment_method', e.target.value)}>
              {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </Field>
          {needsBank ? (
            <Field label="Bank Account" required
              hint={bankAccounts.length === 0 ? 'No bank accounts configured. Add one under Accounting → Bank Accounts.' : undefined}>
              <select className={inputCls} value={form.bank_account || ''} onChange={e => set('bank_account', e.target.value ? Number(e.target.value) : undefined)}>
                <option value="">Select bank account</option>
                {bankAccounts.map(b => <option key={b.id} value={b.id}>{b.bank_name} - {b.account_name} ({b.account_no})</option>)}
              </select>
            </Field>
          ) : (
            <Field label="Transaction Reference">
              <input className={inputCls} value={form.transaction_reference || ''} onChange={e => set('transaction_reference', e.target.value)} placeholder="Txn/ref id" />
            </Field>
          )}
        </div>

        {isCheque && (
          <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Cheque Number" required><input className={inputCls} value={form.cheque_number || ''} onChange={e => set('cheque_number', e.target.value)} /></Field>
            <Field label="Bank Name (Cheque)"><input className={inputCls} value={form.cheque_bank_name || ''} onChange={e => set('cheque_bank_name', e.target.value)} /></Field>
            <NepaliDateField label="Cheque Date" value={form.cheque_date_bs || ''} onChange={v => set('cheque_date_bs', v)} onAdChange={v => set('cheque_date', v)} />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Reference Number" hint="Duplicate numbers prevented">
            <input className={inputCls} value={form.reference_number || ''} onChange={e => set('reference_number', e.target.value)} />
          </Field>
          <Field label="Remarks"><input className={inputCls} value={form.remarks || ''} onChange={e => set('remarks', e.target.value)} /></Field>
        </div>
      </div>
    </Modal>
  );
}

/* ============ View Modal ============ */

function ViewModal({ income, onClose, onEdit, onDelete }: {
  income: Income; onClose: () => void; onEdit: () => void; onDelete: () => void;
}) {
  const [chequeStatus, setChequeStatus] = useState(income.cheque_status || '');
  const [chequeSaving, setChequeSaving] = useState(false);
  const [chequeMsg, setChequeMsg] = useState('');
  const isCheque = income.payment_method === 'Cheque';
  const CHEQUE_STATUSES = ['Received', 'Deposited', 'Cleared', 'Bounced', 'Cancelled'];

  const saveChequeStatus = async () => {
    setChequeSaving(true);
    setChequeMsg('');
    try {
      const res = await incomes.updateChequeStatus(income.id, { cheque_status: chequeStatus });
      income.cheque_status = res.data.cheque_status;
      setChequeMsg('Cheque status updated');
      setTimeout(() => setChequeMsg(''), 2500);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to update cheque status');
    } finally {
      setChequeSaving(false);
    }
  };

  const rows: [string, string | number | null][] = [
    ['Income No', income.income_no],
    ['Receipt No', income.receipt_no],
    ['Date (AD)', income.date],
    ['Date (BS)', income.date_bs],
    ['Category', income.category_name],
    ['Fiscal Year', income.fiscal_year_name],
    ['Session', income.academic_year_name],
    ['Source Type', income.source_type],
    ['Source', income.source_name || income.payer_name],
    ['Student', income.student_name],
    ['Payer', income.payer_name],
    ['Contact', income.contact_number],
    ['Address', income.address],
    ['PAN/VAT', income.pan_vat_number],
    ['Amount', fmt(income.amount)],
    ['Discount', fmt(income.discount)],
    ['Taxable Amount', fmt(income.taxable_amount)],
    ['Tax Rate', `${income.tax_rate}%`],
    ['Tax Amount', fmt(income.tax_amount)],
    ['Net Amount', fmt(income.net_amount)],
    ['Total Amount', fmt(income.total_amount)],
    ['Payment Method', income.payment_method_display],
    ['Bank Account', income.bank_account_name],
    ['Deposit Account', `${income.deposit_account_code} ${income.deposit_account_name}`],
    ['Income Account', `${income.income_account_code} ${income.income_account_name}`],
    ['Reference', income.reference_number],
    ['Transaction Ref', income.transaction_reference],
    ['Cheque No', income.cheque_number],
    ['Cheque Status', income.cheque_status],
    ['Voucher No', income.voucher_no],
    ['Voucher Status', income.voucher_status],
    ['Status', income.status_display],
    ['Received By', income.created_by_name],
    ['Created At', income.created_at],
    ['Approved By', income.approved_by_name],
    ['Approved At', income.approved_at],
    ['Cancelled By', income.cancelled_by_name],
    ['Reversed By', income.reversed_by_name],
    ['Remarks', income.remarks],
  ];

  return (
    <Modal wide theme={THEMES.sky} emoji="👀" title={`Income Detail — ${income.income_no}`}
      subtitle={`${STATUS_EMOJI[income.status] || '•'} ${income.status_display || income.status}`}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          {!INCOME_READ_ONLY && (income.status === 'Draft' || income.status === 'Pending') && (
            <button onClick={onEdit} className="px-4 py-2 text-sm font-bold text-sky-600 bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors">✏️ Edit</button>
          )}
          {!INCOME_READ_ONLY && income.status === 'Draft' && (
            <button onClick={onDelete} className="px-4 py-2 text-sm font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-xl transition-colors">🗑️ Delete</button>
          )}
          <button onClick={onClose} className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">Close</button>
        </div>
      }>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
        {rows.map(([k, v]) => (
          <div key={k}>
            <p className="text-[10px] font-semibold text-slate-400 uppercase">{k}</p>
            <p className="text-xs text-slate-700 font-medium break-words">{v || '-'}</p>
          </div>
        ))}
      </div>

      {isCheque && !INCOME_READ_ONLY && (
        <div className="mt-4 bg-amber-50 border border-amber-200 rounded-2xl p-3">
          <GroupLabel emoji="📄">Cheque Management</GroupLabel>
          <div className="flex items-center gap-2 mt-2">
            <select className={inputCls} value={chequeStatus || ''} onChange={e => setChequeStatus(e.target.value)}>
              {CHEQUE_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <button onClick={saveChequeStatus} disabled={chequeSaving}
              className="px-4 py-2.5 text-sm font-bold bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-xl shadow-lg shadow-amber-200/50 hover:shadow-xl transition-all disabled:opacity-50 whitespace-nowrap">
              {chequeSaving ? 'Saving…' : 'Update Status'}
            </button>
          </div>
          {chequeMsg && <p className="text-[11px] text-emerald-600 mt-1 font-semibold">{chequeMsg}</p>}
        </div>
      )}

      {income.attachments && income.attachments.length > 0 && (
        <div className="mt-4">
          <GroupLabel emoji="📎">Attachments</GroupLabel>
          <div className="flex flex-wrap gap-2 mt-2">
            {income.attachments.map((a: IncomeAttachment) => (
              <a key={a.id} href={a.file} target="_blank" rel="noreferrer"
                className="text-[11px] px-3 py-1.5 bg-sky-50 border border-sky-200 rounded-xl text-sky-700 font-bold hover:bg-sky-100 transition-colors">{a.file_name}</a>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ============ Journal Modal ============ */

function JournalModal({ journal, onClose }: { journal: IncomeJournal; onClose: () => void }) {
  const items = journal.voucher.items;
  const totalDr = items.reduce((s, i) => s + Number(i.debit || 0), 0);
  const totalCr = items.reduce((s, i) => s + Number(i.credit || 0), 0);
  return (
    <Modal wide theme={THEMES.amber} emoji="📒" title={`Journal — ${journal.voucher.voucher_no}`}
      subtitle={`${journal.income_no} | ${journal.voucher.date_bs} (${journal.voucher.fiscal_year}) | ${journal.voucher.status}`}
      onClose={onClose}
      footer={
        <div className="flex justify-end">
          <button onClick={onClose} className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">Close</button>
        </div>
      }>
      <div className="-mx-6 -my-4 overflow-auto">
        <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Income Management</caption>
          <thead className="border-b border-slate-100 bg-slate-50/60">
            <tr>
              <Th>Account</Th>
              <Th>Narration</Th>
              <Th align="right">Debit</Th>
              <Th align="right">Credit</Th>
            </tr>
          </thead>
          <tbody>
            {items.map(item => (
              <Tr key={item.id} theme={THEMES.amber}>
                <td className="px-3 py-2.5">
                  <p className="font-bold text-slate-700">{item.account_name}</p>
                  <p className="text-[10px] text-slate-400">{item.account_code} · {item.account_type}</p>
                </td>
                <td className="px-3 py-2.5 text-xs text-slate-500">{item.narration || '-'}{item.student_name ? ` (${item.student_name})` : ''}</td>
                <td className="px-3 py-2.5 text-right">{Number(item.debit) ? <Money value={item.debit} tone="emerald" strong /> : <span className="text-xs text-slate-300">-</span>}</td>
                <td className="px-3 py-2.5 text-right">{Number(item.credit) ? <Money value={item.credit} tone="rose" strong /> : <span className="text-xs text-slate-300">-</span>}</td>
              </Tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50/80">
              <td colSpan={2} className="px-3 py-2.5 text-right font-bold text-slate-600 text-xs uppercase tracking-wider">Total</td>
              <td className="px-3 py-2.5 text-right"><Money value={totalDr} tone="emerald" strong /></td>
              <td className="px-3 py-2.5 text-right"><Money value={totalCr} tone="rose" strong /></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Modal>
  );
}

/* ============ Confirm (Cancel/Reverse) Modal ============ */

function ConfirmModal({ action, reason, setReason, busy, onConfirm, onClose }: {
  action: { type: string; income: Income };
  reason: string;
  setReason: (v: string) => void;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const isReverse = action.type === 'reverse';
  const isCancel = action.type === 'cancel';
  const needsReason = isReverse || isCancel;
  const titles: Record<string, string> = {
    approve: 'Approve Income', post: 'Post Income to Accounting',
    cancel: 'Cancel Income', reverse: 'Reverse Income',
  };
  const copy: Record<string, string> = {
    approve: `Income ${action.income.income_no} (${fmt(action.income.total_amount)}) will move to Approved status. It still needs to be posted to appear in the accounting ledgers.`,
    post: `This posts the Receipt voucher (${action.income.voucher_no}) as a double-entry journal: Dr Cash/Bank, Cr Income account. This updates the Cash/Bank book and General Ledger.`,
    cancel: `Income ${action.income.income_no} (${fmt(action.income.total_amount)}) will be cancelled and its draft voucher removed.`,
    reverse: `This will post a reversal journal (${action.income.voucher_no}) and mark income ${action.income.income_no} as Reversed.`,
  };
  const palette: Record<string, string> = {
    approve: 'from-emerald-500 to-teal-500 shadow-emerald-200/50',
    post: 'from-sky-500 to-indigo-500 shadow-sky-200/50',
    cancel: 'from-rose-500 to-red-500 shadow-rose-200/50',
    reverse: 'from-violet-500 to-indigo-500 shadow-violet-200/50',
  };
  const emoji: Record<string, string> = { approve: '✅', post: '📮', cancel: '🚫', reverse: '↩️' };

  return (
    <Modal theme={THEMES.sky} emoji={emoji[action.type] || '❓'}
      title={titles[action.type] || 'Confirm'}
      subtitle={`Income ${action.income.income_no || ''}`}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button onClick={onClose} disabled={busy} className="px-4 py-2 text-sm font-semibold text-slate-500 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors">Close</button>
          <button onClick={onConfirm} disabled={busy || (needsReason && !reason.trim())}
            className={`px-5 py-2 text-sm font-bold bg-gradient-to-r ${palette[action.type] || 'from-slate-500 to-slate-600'} text-white rounded-xl shadow-lg hover:shadow-xl transition-all disabled:opacity-50`}>
            {busy ? 'Processing…' : titles[action.type] || 'Confirm'}
          </button>
        </div>
      }>
      <p className="text-sm text-slate-500 leading-relaxed">{copy[action.type] || ''}</p>
      {needsReason && (
        <div className="mt-4">
          <Field label="Reason" required>
            <textarea className={inputCls} rows={2} value={reason} onChange={e => setReason(e.target.value)} placeholder="Provide a reason" />
          </Field>
        </div>
      )}
    </Modal>
  );
}

/* ============ Receipt Modal + Print ============ */

function ReceiptModal({ receipt, onClose, onPrint }: {
  receipt: ReceiptDataState; onClose: () => void; onPrint: () => void;
}) {
  return (
    <>
      <Modal wide theme={THEMES.sky} emoji="🧾" title={`Income Receipt — ${receipt.income.income_no}`}
        subtitle={`${receipt.income.date_bs} (${receipt.income.date}) | ${receipt.income.category_name || ''}`}
        onClose={onClose}
        footer={
          <div className="flex justify-end gap-2">
            <button onClick={onPrint} className="px-5 py-2.5 text-sm font-bold bg-gradient-to-r from-sky-500 to-indigo-500 text-white rounded-xl shadow-lg shadow-sky-200/50 hover:shadow-xl transition-all">
              🖨️ Print Receipt
            </button>
            <button onClick={onClose} className="px-4 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-100 rounded-xl transition-colors">Close</button>
          </div>
        }>
        <div className="-mx-6 -my-4 px-6 py-4 bg-slate-50/40">
          <IncomeReceiptView income={receipt.income} school={receipt.school} copyLabel="INCOME RECEIPT" />
        </div>
      </Modal>

      {createPortal(
        <div id="income-receipt-print">
          <div className="icp-page"><IncomeReceiptView income={receipt.income} school={receipt.school} copyLabel="ORIGINAL - School Copy" forPrint /></div>
          <div className="icp-page"><IncomeReceiptView income={receipt.income} school={receipt.school} copyLabel="DUPLICATE - Payer Copy" forPrint /></div>
        </div>,
        document.body
      )}
      <style>{`
        .icp-page { page-break-inside: avoid; padding: 0; margin: 0 0 3mm 0; }
        .icp { position: relative; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; background: #fff; font-family: 'Segoe UI', system-ui, sans-serif; color: #1f2937; }
        .icp-header { background: linear-gradient(135deg, #0ea5e9 0%, #4f46e5 55%, #7c3aed 100%); padding: 14px 16px; }
        .icp-header-inner { display: flex; align-items: center; gap: 12px; }
        .icp-school-icon { width: 42px; height: 42px; background: rgba(255,255,255,0.2); border-radius: 10px; display: flex; align-items: center; justify-content: center; font-size: 22px; overflow: hidden; flex-shrink: 0; }
        .icp-school-icon img { width: 100%; height: 100%; object-fit: cover; }
        .icp-school-name { font-size: 16px; font-weight: 800; color: #fff; line-height: 1.2; }
        .icp-school-sub { font-size: 10px; color: rgba(255,255,255,0.85); margin-top: 2px; }
        .icp-school-contact { font-size: 9px; color: rgba(255,255,255,0.65); margin-top: 1px; }
        .icp-title-bar { background: #f0f9ff; border-top: 1px solid #bae6fd; border-bottom: 1px solid #bae6fd; padding: 6px 16px; text-align: center; }
        .icp-title-text { font-size: 12px; font-weight: 800; color: #0369a1; letter-spacing: 3px; text-transform: uppercase; }
        .icp-meta { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 0; border-bottom: 1px solid #e5e7eb; }
        .icp-meta-item { padding: 8px 12px; border-right: 1px solid #e5e7eb; }
        .icp-meta-item:last-child { border-right: none; }
        .icp-meta-label { display: block; font-size: 8px; font-weight: 600; color: #9ca3af; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 2px; }
        .icp-meta-value { display: block; font-size: 11px; font-weight: 700; color: #1f2937; }
        .icp-body { padding: 12px 16px; }
        .icp-table { width: 100%; border-collapse: collapse; font-size: 11px; }
        .icp-table th { background: #f8fafc; color: #475569; text-align: left; font-size: 9px; text-transform: uppercase; letter-spacing: 0.5px; padding: 6px 8px; border: 1px solid #e2e8f0; }
        .icp-table td { padding: 6px 8px; border: 1px solid #e2e8f0; color: #334155; }
        .icp-amount-box { margin-top: 10px; border: 2px solid #4f46e5; border-radius: 10px; padding: 10px 12px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
        .icp-words { font-size: 10px; color: #475569; font-style: italic; }
        .icp-amount { font-size: 15px; font-weight: 800; color: #3730a3; white-space: nowrap; }
        .icp-sigs { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; margin-top: 22px; text-align: center; }
        .icp-sig-line { border-top: 1px solid #cbd5e1; height: 34px; margin: 0 8px; }
        .icp-sig-name { font-size: 11px; font-weight: 700; color: #1f2937; }
        .icp-sig-label { font-size: 9px; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; }
        .icp-sig-img { height: 34px; max-width: 130px; object-fit: contain; display: block; margin: 0 auto 4px; }
        .icp-footer { padding: 8px 16px; border-top: 1px solid #e5e7eb; text-align: center; font-size: 9px; color: #94a3b8; }
        @media print {
          body * { visibility: hidden !important; }
          #income-receipt-print, #income-receipt-print * { visibility: visible !important; }
          #income-receipt-print { position: absolute; left: 0; top: 0; width: 100%; }
        }
      `}</style>
    </>
  );
}

function IncomeReceiptView({ income, school, copyLabel, forPrint }: {
  income: Income; school: SchoolProfile; copyLabel?: string; forPrint?: boolean;
}) {
  const words = amountInWords(Number(income.total_amount || income.net_amount || income.amount || 0));
  return (
    <div className="icp">
      <div className="icp-header">
        <div className="icp-header-inner">
          {school?.logo && (
            <div className="icp-school-icon"><img src={school.logo} alt="logo" /></div>
          )}
          <div className="flex-1">
            <div className="icp-school-name">{school?.name || 'School Name'}</div>
            <div className="icp-school-sub">{school?.nepali_name || school?.address || ''}</div>
            <div className="icp-school-contact">{[school?.address, school?.phone, school?.email].filter(Boolean).join(' | ')}</div>
          </div>
          {forPrint && <div className="text-right"><span className="icp-title-text">{copyLabel}</span></div>}
        </div>
      </div>
      <div className="icp-title-bar"><span className="icp-title-text">Income Receipt</span></div>
      <div className="icp-meta">
        <div className="icp-meta-item"><span className="icp-meta-label">Receipt No</span><span className="icp-meta-value">{income.receipt_no || '-'}</span></div>
        <div className="icp-meta-item"><span className="icp-meta-label">Income No</span><span className="icp-meta-value">{income.income_no || '-'}</span></div>
        <div className="icp-meta-item"><span className="icp-meta-label">Date</span><span className="icp-meta-value">{income.date_bs || '-'} ({income.date || '-'})</span></div>
      </div>
      <div className="icp-body">
        <table className="cute-table icp-table"><caption className="cute-caption">📋 Income Management</caption>
          <thead>
            <tr><th>Category</th><th>Description</th><th>Payment Method</th></tr>
          </thead>
          <tbody>
            <tr>
              <td>{income.category_name || '-'}</td>
              <td>{income.title || income.description || '-'}</td>
              <td>{income.payment_method_display || income.payment_method}</td>
            </tr>
          </tbody>
        </table>
        <table className="cute-table icp-table" style={{ marginTop: 8 }}><caption className="cute-caption">📋 Income Management</caption>
          <thead>
            <tr><th>Received From</th><th>Reference</th><th>Account</th></tr>
          </thead>
          <tbody>
            <tr>
              <td>{income.source_name || income.payer_name || '-'}</td>
              <td>{income.reference_number || income.transaction_reference || '-'}</td>
              <td>{income.deposit_account_name || '-'}</td>
            </tr>
          </tbody>
        </table>
        <div className="icp-amount-box">
          <div className="icp-words">{words}</div>
          <div className="icp-amount">Rs. {fmt(income.total_amount || income.net_amount || income.amount)}</div>
        </div>
        {Number(income.tax_amount) > 0 && (
          <p className="text-[10px] text-slate-500 mt-2">Taxable {fmt(income.taxable_amount)} + VAT {Number(income.tax_rate)}% ({fmt(income.tax_amount)}) = Total {fmt(income.total_amount)}</p>
        )}
        <div className="icp-sigs">
          <div><div className="icp-sig-line" />{school?.accountant_name && <div className="icp-sig-name">{school.accountant_name}</div>}<div className="icp-sig-label">Accountant</div></div>
          <div><div className="icp-sig-line" />{school?.principal_name && <div className="icp-sig-name">{school.principal_name}</div>}<div className="icp-sig-label">Principal</div></div>
          <div><div className="icp-sig-line" />{school?.vice_principal_name && <div className="icp-sig-name">{school.vice_principal_name}</div>}<div className="icp-sig-label">Vice Principal</div></div>
        </div>
      </div>
      <div className="icp-footer">{school?.receipt_footer || school?.footer_text || 'Thank you for your contribution.'}</div>
    </div>
  );
}
