import { useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import * as XLSX from 'xlsx';
import { libraryApi } from '../../api';
import NepaliDateField from '../../components/NepaliDateField';
import { adToBs, formatBsDisplayShort } from '../../utils/nepaliDate';
import type {
  Book, Author, LibraryCategory, LibraryLanguage, LibraryLocation,
  LibraryIssue, LibraryMember, BookCopy, LibraryStockVerification,
} from '../../types';
import {
  THEMES, type Theme, themeInputCls, PageHeader, StatCard, TabCards, Panel, SectionTitle,
  Th, Tr, EmptyState, Field,
} from '../../components/CuteUI';

const theme: Theme = THEMES.sky;
const inp = themeInputCls(theme);

type ReportTab = 'catalogue' | 'circulation' | 'student' | 'financial' | 'inventory';

const REPORT_TABS: { key: ReportTab; label: string; emoji: string; desc: string }[] = [
  { key: 'catalogue', label: 'Catalogue', emoji: '📚', desc: 'Every title on the shelves' },
  { key: 'circulation', label: 'Circulation', emoji: '🔄', desc: 'Issues, returns and overdue' },
  { key: 'student', label: 'Student', emoji: '🎒', desc: 'Who borrowed what and how much' },
  { key: 'financial', label: 'Financial', emoji: '💰', desc: 'Fines and acquisition costs' },
  { key: 'inventory', label: 'Inventory', emoji: '📦', desc: 'Stock, loss and verification' },
];

function toExcel(data: any[], filename: string) {
  if (!data.length) { toast.error('No data to export'); return; }
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Report');
  XLSX.writeFile(wb, `${filename}.xlsx`);
  toast.success('Exported successfully');
}

export default function LibraryReportsPage() {
  const [tab, setTab] = useState<ReportTab>('catalogue');
  const [reportType, setReportType] = useState('');
  /**
   * The range is picked in Nepali and sent to the API in AD.
   *
   * Two values per end, not one. The library keeps its dates in Nepali, so a
   * `<input type="date">` asked the accountant to think in a calendar the rest of
   * the app never shows; and the API's date fields are Gregorian, so the picker
   * hands over the AD twin it already computed. Sending the BS string would have
   * silently matched nothing.
   */
  const [dateFrom, setDateFrom] = useState('');       // BS, for the picker
  const [dateTo, setDateTo] = useState('');
  const [dateFromAd, setDateFromAd] = useState('');   // AD, for the API
  const [dateToAd, setDateToAd] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [reportData, setReportData] = useState<any[]>([]);
  const [reportColumns, setReportColumns] = useState<{ key: string; label: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [generated, setGenerated] = useState(false);
  const [reportTotal, setReportTotal] = useState(0);
  const [reportPage, setReportPage] = useState(1);
  const reportPageSize = 10;

  const resetFilters = () => {
    setReportType('');
    setDateFrom('');
    setDateTo('');
    setDateFromAd('');
    setDateToAd('');
    setClassFilter('');
    setReportData([]);
    setReportColumns([]);
    setReportTotal(0);
    setReportPage(1);
    setGenerated(false);
  };

  /** Clear one end of the range; the AD twin has to go with it. */
  const clearFrom = () => { setDateFrom(''); setDateFromAd(''); };
  const clearTo = () => { setDateTo(''); setDateToAd(''); };

  /** A reversed range matches nothing, which reads as a broken report. */
  const rangeReversed = !!(dateFromAd && dateToAd && dateFromAd > dateToAd);

  const handleTabChange = (newTab: ReportTab) => {
    setTab(newTab);
    resetFilters();
  };

  const generateReport = async () => {
    if (!reportType) {
      toast.error('Select a report type');
      return;
    }
    if (rangeReversed) {
      toast.error('Date From डिने Date To भन्दा पछि हुनु हुँदैन');
      return;
    }
    setLoading(true);
    setGenerated(false);
    setReportData([]);
    setReportColumns([]);
    setReportPage(1);
    try {
      await fetchReportData(1);
      setGenerated(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || 'Failed to generate report');
    } finally {
      setLoading(false);
    }
  };

  const fetchReportData = async (pageNum: number = 1) => {
    const params: Record<string, any> = { page: pageNum, page_size: reportPageSize };
    // The AD twins, never the BS strings: these land on Django DateFields.
    if (dateFromAd) params.date_from = dateFromAd;
    if (dateToAd) params.date_to = dateToAd;
    if (classFilter) params.class = classFilter;

    switch (`${tab}_${reportType}`) {
      case 'catalogue_books': {
        const res = await libraryApi.books.list(params);
        const data = res.data.results || [];
        setReportColumns([
          { key: 'title', label: 'Title' },
          { key: 'author_name', label: 'Author' },
          { key: 'isbn', label: 'ISBN' },
          { key: 'category_name', label: 'Category' },
          { key: 'language_name', label: 'Language' },
          { key: 'total_copies', label: 'Total Copies' },
          { key: 'available_copies', label: 'Available' },
          { key: 'issued_copies', label: 'Issued' },
        ]);
        setReportData(data);
        setReportTotal(res.data.count || 0);
        setReportPage(pageNum);
        break;
      }
      case 'catalogue_author': {
        const res = await libraryApi.authors.list(params);
        const data = res.data.results || [];
        setReportColumns([
          { key: 'name', label: 'Author' },
          { key: 'country', label: 'Country' },
          { key: 'is_active', label: 'Active' },
        ]);
        setReportData(data);
        setReportTotal(res.data.count || 0);
        setReportPage(pageNum);
        break;
      }
      case 'catalogue_category': {
        const res = await libraryApi.categories.list(params);
        setReportColumns([
          { key: 'name', label: 'Category' },
          { key: 'nepali_name', label: 'Nepali Name' },
          { key: 'description', label: 'Description' },
        ]);
        setReportData(res.data.results || []);
        setReportTotal(res.data.count || 0);
        setReportPage(pageNum);
        break;
      }
      case 'catalogue_language': {
        const res = await libraryApi.languages.list(params);
        setReportColumns([
          { key: 'name', label: 'Language' },
          { key: 'code', label: 'Code' },
        ]);
        setReportData(res.data.results || []);
        setReportTotal(res.data.count || 0);
        setReportPage(pageNum);
        break;
      }
      case 'catalogue_location': {
        const res = await libraryApi.locations.list(params);
        setReportColumns([
          { key: 'name', label: 'Location' },
          { key: 'code', label: 'Code' },
          { key: 'building', label: 'Building' },
          { key: 'floor', label: 'Floor' },
          { key: 'racks_count', label: 'Racks' },
        ]);
        setReportData(res.data.results || []);
        setReportTotal(res.data.count || 0);
        setReportPage(pageNum);
        break;
      }
      case 'circulation_daily':
      case 'circulation_current': {
        const statusParam = reportType === 'circulation_current' ? 'issued' : undefined;
        const res = await libraryApi.issues.list({ ...params, status: statusParam });
        const data = res.data.results || [];
        setReportColumns([
          { key: 'issue_id', label: 'Issue ID' },
          { key: 'book_title', label: 'Book' },
          { key: 'member_name', label: 'Member' },
          { key: 'issue_date', label: 'Issue Date' },
          { key: 'due_date', label: 'Due Date' },
          { key: 'return_date', label: 'Return Date' },
          { key: 'status', label: 'Status' },
        ]);
        setReportData(data);
        setReportTotal(res.data.count || 0);
        setReportPage(pageNum);
        break;
      }
      case 'circulation_monthly': {
        /**
         * One row per month, not one row per issue.
         *
         * This shared a case block with the daily report, so "Monthly" returned
         * the identical flat list wearing a different name - the one report on
         * this screen that had to be summarised rather than listed. Fetched in
         * one go and rolled up here, because a month summary computed from one
         * page of issues would be a summary of the wrong thing.
         */
        const res = await libraryApi.issues.list({ ...params, page_size: 500, page: 1 });
        const rows = res.data.results || [];
        const months = new Map<string, any>();
        rows.forEach(i => {
          const key = String(i.issue_date || '').slice(0, 7);
          if (!key) return;
          let m = months.get(key);
          if (!m) {
            m = { month: key, issued: 0, returned: 0, still_out: 0, members: new Set<string>() };
            months.set(key, m);
          }
          m.issued += 1;
          if (i.status === 'returned') m.returned += 1;
          else m.still_out += 1;
          if (i.member_name) m.members.add(i.member_name);
        });
        const rolled = [...months.values()]
          .sort((a, b) => b.month.localeCompare(a.month))
          .map(m => ({
            month: m.month,
            issued: m.issued,
            returned: m.returned,
            still_out: m.still_out,
            members: m.members.size,
          }));
        setReportColumns([
          { key: 'month', label: 'Month (YYYY-MM)' },
          { key: 'issued', label: 'Issued' },
          { key: 'returned', label: 'Returned' },
          { key: 'still_out', label: 'Still Out' },
          { key: 'members', label: 'Members Involved' },
        ]);
        setReportData(rolled);
        setReportTotal(rolled.length);
        setReportPage(1);
        break;
      }
      case 'circulation_overdue': {
        const res = await libraryApi.overdueIssues(params);
        const data = res.data.results || [];
        setReportColumns([
          { key: 'issue_id', label: 'Issue ID' },
          { key: 'book_title', label: 'Book' },
          { key: 'member_name', label: 'Member' },
          { key: 'issue_date', label: 'Issue Date' },
          { key: 'due_date', label: 'Due Date' },
          { key: 'status', label: 'Status' },
        ]);
        setReportData(data);
        setReportTotal(res.data.count || 0);
        setReportPage(pageNum);
        break;
      }
      case 'circulation_borrowed': {
        const res = await libraryApi.books.list({ ...params, ordering: '-issued_copies' });
        const data = (res.data.results || []).filter((b: Book) => b.issued_copies > 0).slice(0, 20);
        setReportColumns([
          { key: 'title', label: 'Title' },
          { key: 'author_name', label: 'Author' },
          { key: 'issued_copies', label: 'Times Issued' },
          { key: 'total_copies', label: 'Total Copies' },
        ]);
        setReportData(data);
        setReportTotal(res.data.count || 0);
        setReportPage(pageNum);
        break;
      }
      case 'student_borrowing': {
        const res = await libraryApi.members.list(params);
        const data = res.data.results || [];
        setReportColumns([
          { key: 'member_name', label: 'Member' },
          { key: 'member_id', label: 'Member ID' },
          { key: 'member_type', label: 'Type' },
          { key: 'current_issues_count', label: 'Current Issues' },
          { key: 'pending_fines_total', label: 'Pending Fines' },
        ]);
        setReportData(data);
        setReportTotal(res.data.count || 0);
        setReportPage(pageNum);
        break;
      }
      case 'student_class':
      case 'student_top': {
        const res = await libraryApi.members.list(params);
        const data = res.data.results || [];
        setReportColumns([
          { key: 'member_name', label: 'Member' },
          { key: 'member_class', label: 'Class' },
          { key: 'current_issues_count', label: 'Issues' },
          { key: 'pending_fines_total', label: 'Fines' },
        ]);
        setReportData(data);
        setReportTotal(res.data.count || 0);
        setReportPage(pageNum);
        break;
      }
      case 'financial_fine': {
        const res = await libraryApi.fines.list(params);
        const data = res.data.results || [];
        setReportColumns([
          { key: 'fine_id', label: 'Fine ID' },
          { key: 'member_name', label: 'Member' },
          { key: 'original_amount', label: 'Original' },
          { key: 'paid_amount', label: 'Paid' },
          { key: 'waived_amount', label: 'Waived' },
          { key: 'remaining_amount', label: 'Remaining' },
          { key: 'status', label: 'Status' },
        ]);
        setReportData(data);
        setReportTotal(res.data.count || 0);
        setReportPage(pageNum);
        break;
      }
      case 'financial_acquisition': {
        const res = await libraryApi.acquisitions.list(params);
        const data = res.data.results || [];
        setReportColumns([
          { key: 'acquisition_id', label: 'ID' },
          { key: 'title', label: 'Title' },
          { key: 'quantity', label: 'Qty' },
          { key: 'unit_price', label: 'Unit Price' },
          { key: 'total_cost', label: 'Total Cost' },
          { key: 'supplier_name', label: 'Supplier' },
          { key: 'status', label: 'Status' },
        ]);
        setReportData(data);
        setReportTotal(res.data.count || 0);
        setReportPage(pageNum);
        break;
      }
      case 'inventory_stock': {
        const res = await libraryApi.bookCopies.list(params);
        const data = res.data.results || [];
        setReportColumns([
          { key: 'accession_number', label: 'Accession' },
          { key: 'book_title', label: 'Book' },
          { key: 'condition', label: 'Condition' },
          { key: 'status', label: 'Status' },
          { key: 'purchase_price', label: 'Price' },
        ]);
        setReportData(data);
        setReportTotal(res.data.count || 0);
        setReportPage(pageNum);
        break;
      }
      case 'inventory_lost_damaged': {
        const res = await libraryApi.lostBooks.list(params);
        const data = res.data.results || [];
        setReportColumns([
          { key: 'report_id', label: 'Report ID' },
          { key: 'copy_accession', label: 'Accession' },
          { key: 'member_name', label: 'Member' },
          { key: 'replacement_cost', label: 'Cost' },
          { key: 'fine_amount', label: 'Fine' },
          { key: 'status', label: 'Status' },
        ]);
        setReportData(data);
        setReportTotal(res.data.count || 0);
        setReportPage(pageNum);
        break;
      }
      case 'inventory_verification': {
        const res = await libraryApi.stockVerifications.list(params);
        const data = res.data.results || [];
        setReportColumns([
          { key: 'verification_id', label: 'ID' },
          { key: 'title', label: 'Title' },
          { key: 'status', label: 'Status' },
          { key: 'total_expected', label: 'Expected' },
          { key: 'total_found', label: 'Found' },
          { key: 'total_missing', label: 'Missing' },
          { key: 'total_extra', label: 'Extra' },
          { key: 'total_damaged', label: 'Damaged' },
        ]);
        setReportData(data);
        setReportTotal(res.data.count || 0);
        setReportPage(pageNum);
        break;
      }
      default:
        toast.error('Invalid report type');
    }
  };

  const getReportTypes = () => {
    switch (tab) {
      case 'catalogue':
        return [
          { value: 'books', label: 'Complete Book Catalogue' },
          { value: 'author', label: 'Author-wise Books' },
          { value: 'category', label: 'Category-wise Books' },
          { value: 'language', label: 'Language-wise Books' },
          { value: 'location', label: 'Location-wise Stock' },
        ];
      case 'circulation':
        return [
          { value: 'daily', label: 'Daily Issue/Return' },
          { value: 'monthly', label: 'Monthly Issue/Return' },
          { value: 'current', label: 'Currently Issued Books' },
          { value: 'overdue', label: 'Overdue Books' },
          { value: 'borrowed', label: 'Most Borrowed Books' },
        ];
      case 'student':
        return [
          { value: 'borrowing', label: 'Student-wise Borrowing' },
          { value: 'class', label: 'Class-wise Borrowing' },
          { value: 'top', label: 'Top Borrowers' },
        ];
      case 'financial':
        return [
          { value: 'fine', label: 'Fine Generated/Collected/Pending' },
          { value: 'acquisition', label: 'Acquisition Cost Summary' },
        ];
      case 'inventory':
        return [
          { value: 'stock', label: 'Total Stock by Status' },
          { value: 'lost_damaged', label: 'Lost/Damaged Books' },
          { value: 'verification', label: 'Stock Verification History' },
        ];
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const currentReportLabel = getReportTypes()?.find((r) => r.value === reportType)?.label;

  /** The range as the user set it, in Nepali, so the result names its own window. */
  const rangeLabel = (dateFrom || dateTo)
    ? `${dateFrom ? formatBsDisplayShort(dateFrom) : 'सुरु'} – ${dateTo ? formatBsDisplayShort(dateTo) : 'आज'}`
    : 'पूरा अवधि';

  return (
    <div className="animate-fadeIn space-y-3.5">
      {/* ==================== HEADER ==================== */}
      <PageHeader dense theme={theme} emoji="📊" title="Library Reports"
        subtitle="Generate, print and export every library report you need 💙"
        decor={['📈', '✨', '💫']}
        badge={{ emoji: '🧾', value: generated ? reportTotal : '—', label: 'Records' }} />

      {/* ==================== STATS ==================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        <StatCard dense theme={theme} emoji="📚" label="Report Types" value={getReportTypes()?.length || 0} tint="bg-sky-400" />
        <StatCard dense theme={theme} emoji="🗂️" label="Tab" value={REPORT_TABS.find(t => t.key === tab)?.label || '—'} tint="bg-indigo-400" />
        <StatCard dense theme={theme} emoji="🧾" label="Records" value={generated ? reportTotal : '—'} tint="bg-emerald-400" />
        <StatCard dense theme={theme} emoji="👀" label="On this page" value={generated ? reportData.length : '—'} tint="bg-violet-400" />
        <StatCard dense theme={theme} emoji="📄" label="Page" value={generated ? reportPage : '—'} tint="bg-amber-400" />
      </div>

      {rangeReversed && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          ⚠️ Date From डिने Date To भन्दा पछि छ — यो अवधिमा केही रेकर्ड फेल्दैन।
        </div>
      )}

      {/* ==================== TABS ==================== */}
      <TabCards dense theme={theme} cols="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
        tabs={REPORT_TABS}
        active={tab}
        onChange={k => handleTabChange(k as ReportTab)} />

      {/* ==================== FILTERS ==================== */}
      <Panel className="p-3.5">
        <SectionTitle emoji="🎛️" title="Report Builder"
          sub="Pick a report type, set the range, then generate" />
        <div className="mt-3 grid grid-cols-1 md:grid-cols-4 gap-3">
          <Field label="Report Type" required>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className={inp}
            >
              <option value="">Select report...</option>
              {getReportTypes()?.map((rt) => (
                <option key={rt.value} value={rt.value}>{rt.label}</option>
              ))}
            </select>
          </Field>
          <div>
            <Field label="Date From (BS)" hint={dateFromAd ? `(${dateFromAd})` : undefined}>
              <NepaliDateField
                value={dateFrom}
                onChange={v => { setDateFrom(v); setDateFromAd(adToBs(v) ? adToBs(v) : ''); }}
                onAdChange={setDateFromAd}
                maxDate={dateTo || undefined}
                placeholder="Start date"
              />
            </Field>
            {dateFrom && (
              <button onClick={clearFrom} className="mt-1 text-[10px] text-slate-400 transition-colors hover:text-rose-400">
                ✕ मेटाउनुहोस्
              </button>
            )}
          </div>
          <div>
            <Field label="Date To (BS)" hint={dateToAd ? `(${dateToAd})` : undefined}>
              <NepaliDateField
                value={dateTo}
                onChange={v => { setDateTo(v); setDateToAd(adToBs(v) ? adToBs(v) : ''); }}
                onAdChange={setDateToAd}
                minDate={dateFrom || undefined}
                placeholder="End date"
              />
            </Field>
            {dateTo && (
              <button onClick={clearTo} className="mt-1 text-[10px] text-slate-400 transition-colors hover:text-rose-400">
                ✕ मेटाउनुहोस्
              </button>
            )}
          </div>
          <div className="flex items-end gap-2">
            <button
              onClick={generateReport}
              disabled={loading || !reportType}
              className={`px-5 py-2.5 bg-gradient-to-r ${theme.btn} text-white rounded-2xl text-sm font-bold shadow-lg ${theme.btnShadow} hover:shadow-xl hover:scale-105 transition-all disabled:opacity-50`}
            >
              {loading ? 'Generating...' : '✨ Generate'}
            </button>
            {generated && (
              <>
                <button
                  onClick={() => toExcel(reportData, `${tab}-${reportType}`)}
                  className="px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-2xl text-xs font-bold shadow-md shadow-emerald-200/50 hover:shadow-lg transition-all"
                >
                  ⬇️ Excel
                </button>
                <button
                  onClick={handlePrint}
                  className="px-4 py-2.5 bg-gradient-to-r from-slate-500 to-slate-400 text-white rounded-2xl text-xs font-bold shadow-md hover:shadow-lg transition-all"
                >
                  🖨️ Print
                </button>
              </>
            )}
          </div>
        </div>
      </Panel>

      {/* ==================== RESULTS ==================== */}
      {generated && (
        <div className="space-y-2.5">
          <SectionTitle emoji="📋" title={currentReportLabel || 'Report'}
            sub={`${reportTotal} record${reportTotal === 1 ? '' : 's'} found · ${rangeLabel}`} />
          <Panel>
            {reportData.length === 0 ? (
              <EmptyState theme={theme} emoji="📭" title="No data found"
                hint="No data found for the selected filters — try widening the date range." />
            ) : (
              <div className="overflow-x-auto">
                <table className="cute-table w-full text-sm"><caption className="cute-caption">📋 Library Reports</caption>
                  <thead className="border-b border-slate-100 bg-slate-50/60">
                    <tr>
                      {reportColumns.map((col) => (
                        <Th key={col.key}>{col.label}</Th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.map((row, idx) => (
                      <Tr key={idx} theme={theme}>
                        {reportColumns.map((col) => (
                          <td key={col.key} className="px-3 py-2 text-slate-700">
                            {typeof row[col.key] === 'boolean' ? (row[col.key] ? 'Yes' : 'No') : row[col.key] ?? '-'}
                          </td>
                        ))}
                      </Tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          {reportTotal > reportPageSize && (
            <Panel className="px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  📖 Showing <span className="font-bold text-slate-700">{(reportPage - 1) * reportPageSize + 1}</span>
                  {' - '}
                  <span className="font-bold text-slate-700">{Math.min(reportPage * reportPageSize, reportTotal)}</span>
                  {' of '}
                  <span className="font-bold text-slate-700">{reportTotal}</span> records
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    disabled={reportPage <= 1}
                    onClick={() => fetchReportData(reportPage - 1)}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                  >
                    ← Prev
                  </button>
                  {Array.from({ length: Math.min(5, Math.ceil(reportTotal / reportPageSize)) }, (_, i) => {
                    const totalPages = Math.ceil(reportTotal / reportPageSize);
                    let startPage = Math.max(1, reportPage - 2);
                    const pageNum = startPage + i;
                    if (pageNum > totalPages) return null;
                    return (
                      <button key={pageNum} onClick={() => fetchReportData(pageNum)}
                        className={`w-8 h-8 rounded-xl text-xs font-bold transition-all ${
                          pageNum === reportPage
                            ? `bg-gradient-to-r ${theme.btn} text-white shadow-md ${theme.btnShadow}`
                            : 'bg-white border border-slate-200 text-slate-600 hover:bg-sky-50 hover:text-sky-600'
                        }`}>
                        {pageNum}
                      </button>
                    );
                  })}
                  <button
                    disabled={reportPage >= Math.ceil(reportTotal / reportPageSize)}
                    onClick={() => fetchReportData(reportPage + 1)}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 hover:bg-sky-50 hover:text-sky-600 disabled:opacity-40 transition-all"
                  >
                    Next →
                  </button>
                </div>
              </div>
            </Panel>
          )}
        </div>
      )}
    </div>
  );
}
