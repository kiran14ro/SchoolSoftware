import { getTodayBs } from '../../utils/nepaliDate';
import type { PageConfig, ColumnConfig } from '../../components/GenericCRUDPage';
import { feeReceiptConfig, feeInvoiceConfig } from './feeConfigs';
import { bankBookConfig, cashBookConfig, journalEntryConfigPage, ledgerConfig } from './accountingConfigs';
import { payrollFilters, salarySlipConfig } from './salaryConfigs';
import { printInvoicePdf } from '../../utils/printInvoicePdf';
import { printSalarySlipReport } from '../../utils/printSalarySlipReport';
import { printHtml } from '../../utils/printHtml';

function makeReportConfig(title: string, subtitle: string, endpoint: string, columns: PageConfig['columns']): PageConfig {
  return {
    title, subtitle, endpoint,
    fields: [],
    // Report endpoints are GET-only; hide Add/Edit/Delete so users never hit
    // a 405 by clicking buttons that cannot work.
    readOnly: true,
    columns,
    filters: [
      { name: 'academic_year', label: 'Academic Year', type: 'search-dropdown', apiOptions: { endpoint: '/students/academic-years/', labelField: 'name', valueField: 'id' } },
      { name: 'class_room', label: 'Class', type: 'search-dropdown', apiOptions: { endpoint: '/students/classrooms/', labelField: 'name', valueField: 'id' } },
    ],
  };
}

const collectionColumns: ColumnConfig[] = [
  { key: 'date', label: 'Date', type: 'nepali-date' },
  { key: 'student_name', label: 'Student' },
  { key: 'class_name', label: 'Class' },
  { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
  { key: 'payment_mode', label: 'Mode' },
];

export const dailyCollectionReportConfig: PageConfig = {
  ...makeReportConfig('Daily Collection Report', 'View daily fee collection', '/payments/', [
    { key: 'date_bs', label: 'Date (BS)', type: 'nepali-date' },
    { key: 'payment_no', label: 'Receipt No' },
    { key: 'student_name', label: 'Student' },
    { key: 'student_admission', label: 'Admission No' },
    { key: 'class_name', label: 'Class' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'payment_mode', label: 'Mode', type: 'badge' },
    { key: 'received_by_name', label: 'Received By' },
  ]),
  // /payments/ only understands date_bs_from / date_bs_to; a bare date_bs
  // filter was silently ignored and the report showed every day's receipts.
  defaultParams: { date_bs_from: getTodayBs(), date_bs_to: getTodayBs() },
  searchFields: ['payment_no', 'student_name', 'student_admission', 'class_name', 'payment_mode', 'received_by_name'],
  filters: [
    { name: 'date_bs_from', label: 'Date From (BS)', type: 'nepali-date' },
    { name: 'date_bs_to', label: 'Date To (BS)', type: 'nepali-date' },
    { name: 'academic_year', label: 'Academic Year', type: 'search-dropdown', apiOptions: { endpoint: '/students/academic-years/', labelField: 'name', valueField: 'id' } },
    { name: 'student__current_class', label: 'Class', type: 'search-dropdown', apiOptions: { endpoint: '/students/classrooms/', labelField: 'name', valueField: 'id' } },
    { name: 'student__section', label: 'Section', type: 'search-dropdown', apiOptions: { endpoint: '/students/sections/', labelField: 'name', valueField: 'id' } },
    { name: 'payment_mode', label: 'Payment Mode', type: 'dropdown', options: [
      { label: 'Cash', value: 'cash' },
      { label: 'Bank Transfer', value: 'bank' },
      { label: 'Cheque', value: 'cheque' },
      { label: 'eSewa', value: 'esewa' },
      { label: 'Khalti', value: 'khalti' },
      { label: 'FonePay', value: 'fonepay' },
      { label: 'IME Pay', value: 'ime_pay' },
      { label: 'ConnectIPS', value: 'connect_ips' },
      { label: 'QR Payment', value: 'qr' },
      { label: 'Other', value: 'other' },
    ]},
  ],
};
// These used to point at raw /payments/, so "Monthly"/"Yearly" showed individual
// receipts instead of totals. /reports/collection/ returns aggregated rows.
function printCollectionSummary(rows: any[]) {
  const cols = [
    { key: 'student__admission_no', label: 'Admission No', align: '' },
    { key: 'student_name', label: 'Student', align: '' },
    { key: 'student__current_class__name', label: 'Class', align: '' },
    { key: 'academic_year__name', label: 'Session', align: '' },
    { key: 'total_amount', label: 'Billed', align: 'right' },
    { key: 'total_discount', label: 'Discount', align: 'right' },
    { key: 'total_fine', label: 'Fine', align: 'right' },
    { key: 'total_collected', label: 'Collected', align: 'right' },
    { key: 'total_due', label: 'Due', align: 'right' },
  ];
  const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const fmt = (v: any) => Number(v || 0).toLocaleString();
  const totalOf = (k: string) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);
  const html = `<!DOCTYPE html><html><head><title>Collection Summary</title>
<style>
  body { font-family: Arial, sans-serif; padding: 20px; color: #1f2937; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .meta { font-size: 12px; color: #6b7280; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #d1d5db; padding: 6px 8px; font-size: 12px; }
  th { background: #f3f4f6; text-align: left; }
  td.right { text-align: right; }
  tfoot td { font-weight: 700; background: #f9fafb; }
  @media print { body { padding: 0; } }
</style></head><body>
  <h1>Collection Summary</h1>
  <div class="meta">Generated: ${new Date().toLocaleString()} &nbsp;·&nbsp; Records: ${rows.length}</div>
  <table class="cute-table">
    <thead><tr>${cols.map(c => `<th>${esc(c.label)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr>${cols.map(c => `<td class="${c.align === 'right' ? 'right' : ''}">${c.align === 'right' ? fmt(r[c.key]) : esc(r[c.key])}</td>`).join('')}</tr>`).join('')}</tbody>
    <tfoot><tr>
      <td colspan="4">Total</td>
      <td class="right">${fmt(totalOf('total_amount'))}</td>
      <td class="right">${fmt(totalOf('total_discount'))}</td>
      <td class="right">${fmt(totalOf('total_fine'))}</td>
      <td class="right">${fmt(totalOf('total_collected'))}</td>
      <td class="right">${fmt(totalOf('total_due'))}</td>
    </tr></tfoot>
  </table>
  <script>window.onload = function(){ window.print(); };</script>
</body></html>`;
  printHtml(html, 'Collection Report');
}
const collectionSummaryColumns: ColumnConfig[] = [
  { key: 'student__admission_no', label: 'Admission No' },
  { key: 'student_name', label: 'Student' },
  { key: 'student__current_class__name', label: 'Class' },
  { key: 'academic_year__name', label: 'Session' },
  { key: 'total_amount', label: 'Billed', type: 'currency', align: 'right' },
  { key: 'total_discount', label: 'Discount', type: 'currency', align: 'right' },
  { key: 'total_fine', label: 'Fine', type: 'currency', align: 'right' },
  { key: 'total_collected', label: 'Collected', type: 'currency', align: 'right' },
  { key: 'total_due', label: 'Due', type: 'currency', align: 'right' },
];
const BS_MONTH_LABELS: Record<string, string> = {
  '01': 'Baisakh', '02': 'Jestha', '03': 'Ashadh', '04': 'Shrawan', '05': 'Bhadra', '06': 'Ashwin',
  '07': 'Kartik', '08': 'Mangsir', '09': 'Poush', '10': 'Magh', '11': 'Falgun', '12': 'Chaitra',
};
const monthBsLabel = (v: any) => {
  const s = String(v || '');
  const m = s.match(/^(\d{4})-(\d{2})$/);
  if (!m) return s || '-';
  return `${BS_MONTH_LABELS[m[2]] || m[2]} ${m[1]}`;
};
const formatMoney = (v: any) => `Rs. ${Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function printMonthlyCollection(rows: any[]) {
  const total = rows.reduce((s, r) => s + Number(r.total_amount || 0), 0);
  const receipts = rows.reduce((s, r) => s + Number(r.receipt_count || 0), 0);
  const students = rows.reduce((s, r) => s + Number(r.student_count || 0), 0);
  const cash = rows.reduce((s, r) => s + Number(r.cash_amount || 0), 0);
  const digital = rows.reduce((s, r) => s + Number(r.digital_amount || 0), 0);
  const body = rows.map(r => `
    <tr>
      <td>${monthBsLabel(r.month_bs)}</td>
      <td style="text-align:right">${Number(r.receipt_count || 0)}</td>
      <td style="text-align:right">${Number(r.student_count || 0)}</td>
      <td style="text-align:right">${formatMoney(r.cash_amount)}</td>
      <td style="text-align:right">${formatMoney(r.digital_amount)}</td>
      <td style="text-align:right;font-weight:700">${formatMoney(r.total_amount)}</td>
    </tr>`).join('');
  const html = `<!doctype html><html><head><title>Monthly Collection Report</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;margin:24px;color:#0f172a}
    h1{margin:0;font-size:24px}.muted{color:#64748b;font-size:12px;margin-top:4px}
    .cards{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin:16px 0}
    .card{border:1px solid #e2e8f0;border-radius:12px;padding:10px;background:#f8fafc}
    .label{font-size:11px;color:#64748b;font-weight:700;text-transform:uppercase}.value{font-size:14px;font-weight:800;margin-top:2px}
    table{width:100%;border-collapse:collapse} th,td{border:1px solid #e2e8f0;padding:8px;font-size:12px} th{background:#f1f5f9;text-align:left}
    .actions{margin-bottom:16px}@media print{.actions{display:none} body{margin:0.5in}}
    button{padding:10px 16px;border:0;border-radius:10px;background:#0ea5e9;color:#fff;font-weight:700;cursor:pointer}
  </style></head><body>
  <div class="actions"><button onclick="window.print()">🖨️ Print Monthly Collection</button></div>
  <h1>Monthly Collection Report</h1><div class="muted">Generated from live payment records. Reversed/hidden payments excluded.</div>
  <div class="cards">
    <div class="card"><div class="label">Months</div><div class="value">${rows.length}</div></div>
    <div class="card"><div class="label">Receipts</div><div class="value">${receipts}</div></div>
    <div class="card"><div class="label">Students</div><div class="value">${students}</div></div>
    <div class="card"><div class="label">Cash / Digital</div><div class="value">${formatMoney(cash)} / ${formatMoney(digital)}</div></div>
    <div class="card"><div class="label">Total Collected</div><div class="value">${formatMoney(total)}</div></div>
  </div>
  <table class="cute-table"><thead><tr><th>Month (BS)</th><th style="text-align:right">Receipts</th><th style="text-align:right">Students</th><th style="text-align:right">Cash</th><th style="text-align:right">Digital</th><th style="text-align:right">Total</th></tr></thead>
  <tbody>${body || '<tr><td colspan="6" style="text-align:center;color:#64748b">No records found.</td></tr>'}</tbody></table>
  <script>setTimeout(()=>{try{window.print()}catch(e){}},400)</script></body></html>`;
  printHtml(html, 'Collection Report');
}

export const monthlyCollectionConfig: PageConfig = {
  ...makeReportConfig('Monthly Collection', 'Monthly fee collection summary (BS month-wise)', '/reports/collection/', [
    { key: 'month_bs', label: 'Month (BS)', render: (v: any) => monthBsLabel(v) },
    { key: 'receipt_count', label: 'Receipts', align: 'right' },
    { key: 'student_count', label: 'Students', align: 'right' },
    { key: 'cash_amount', label: 'Cash', type: 'currency', align: 'right' },
    { key: 'digital_amount', label: 'Digital', type: 'currency', align: 'right' },
    { key: 'total_amount', label: 'Total Collected', type: 'currency', align: 'right' },
  ]),
  responseKey: 'monthly_collection',
  searchFields: ['month_bs'],
  filters: [
    { name: 'academic_year', label: 'Academic Year', type: 'search-dropdown', apiOptions: { endpoint: '/students/academic-years/', labelField: 'name', valueField: 'id' } },
  ],
  onPrintAll: printMonthlyCollection,
};
function printYearlyCollection(rows: any[]) {
  const total = rows.reduce((s, r) => s + Number(r.total_amount || 0), 0);
  const receipts = rows.reduce((s, r) => s + Number(r.receipt_count || 0), 0);
  const students = rows.reduce((s, r) => s + Number(r.student_count || 0), 0);
  const cash = rows.reduce((s, r) => s + Number(r.cash_amount || 0), 0);
  const digital = rows.reduce((s, r) => s + Number(r.digital_amount || 0), 0);
  const body = rows.map(r => `
    <tr>
      <td>${r.year_bs || '-'}</td>
      <td>${r.academic_year__name || '-'}</td>
      <td style="text-align:right">${Number(r.receipt_count || 0)}</td>
      <td style="text-align:right">${Number(r.student_count || 0)}</td>
      <td style="text-align:right">${formatMoney(r.cash_amount)}</td>
      <td style="text-align:right">${formatMoney(r.digital_amount)}</td>
      <td style="text-align:right;font-weight:700">${formatMoney(r.total_amount)}</td>
    </tr>`).join('');
  const html = `<!doctype html><html><head><title>Yearly Collection Report</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;margin:24px;color:#0f172a}
    h1{margin:0;font-size:24px}.muted{color:#64748b;font-size:12px;margin-top:4px}
    .cards{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin:16px 0}
    .card{border:1px solid #e2e8f0;border-radius:12px;padding:10px;background:#f8fafc}
    .label{font-size:11px;color:#64748b;font-weight:700;text-transform:uppercase}.value{font-size:14px;font-weight:800;margin-top:2px}
    table{width:100%;border-collapse:collapse} th,td{border:1px solid #e2e8f0;padding:8px;font-size:12px} th{background:#f1f5f9;text-align:left}
    .actions{margin-bottom:16px}@media print{.actions{display:none} body{margin:0.5in}}
    button{padding:10px 16px;border:0;border-radius:10px;background:#0ea5e9;color:#fff;font-weight:700;cursor:pointer}
  </style></head><body>
  <div class="actions"><button onclick="window.print()">🖨️ Print Yearly Collection</button></div>
  <h1>Yearly Collection Report</h1><div class="muted">Generated from live payment records. Reversed/hidden payments excluded.</div>
  <div class="cards">
    <div class="card"><div class="label">Rows</div><div class="value">${rows.length}</div></div>
    <div class="card"><div class="label">Receipts</div><div class="value">${receipts}</div></div>
    <div class="card"><div class="label">Students</div><div class="value">${students}</div></div>
    <div class="card"><div class="label">Cash / Digital</div><div class="value">${formatMoney(cash)} / ${formatMoney(digital)}</div></div>
    <div class="card"><div class="label">Total Collected</div><div class="value">${formatMoney(total)}</div></div>
  </div>
  <table class="cute-table"><thead><tr><th>Year (BS)</th><th>Academic Year</th><th style="text-align:right">Receipts</th><th style="text-align:right">Students</th><th style="text-align:right">Cash</th><th style="text-align:right">Digital</th><th style="text-align:right">Total</th></tr></thead>
  <tbody>${body || '<tr><td colspan="7" style="text-align:center;color:#64748b">No records found.</td></tr>'}</tbody></table>
  <script>setTimeout(()=>{try{window.print()}catch(e){}},400)</script></body></html>`;
  printHtml(html, 'Collection Report');
}

export const yearlyCollectionConfig: PageConfig = {
  ...makeReportConfig('Yearly Collection', 'Yearly fee collection summary (BS year-wise)', '/reports/collection/', [
    { key: 'year_bs', label: 'Year (BS)' },
    { key: 'academic_year__name', label: 'Academic Year' },
    { key: 'receipt_count', label: 'Receipts', align: 'right' },
    { key: 'student_count', label: 'Students', align: 'right' },
    { key: 'cash_amount', label: 'Cash', type: 'currency', align: 'right' },
    { key: 'digital_amount', label: 'Digital', type: 'currency', align: 'right' },
    { key: 'total_amount', label: 'Total Collected', type: 'currency', align: 'right' },
  ]),
  responseKey: 'yearly_collection',
  searchFields: ['year_bs', 'academic_year__name'],
  filters: [
    { name: 'academic_year', label: 'Academic Year', type: 'search-dropdown', apiOptions: { endpoint: '/students/academic-years/', labelField: 'name', valueField: 'id' } },
  ],
  onPrintAll: printYearlyCollection,
};

const financialColumns: ColumnConfig[] = [
  { key: 'category', label: 'Category' },
  { key: 'total', label: 'Total', type: 'currency', align: 'right' },
  { key: 'count', label: 'Count', align: 'right' },
];

export const incomeReportConfig = { ...makeReportConfig('Income Report', 'View income summary', '/income/reports/', [
  { key: 'name', label: 'Category' },
  { key: 'total', label: 'Total', type: 'currency', align: 'right' },
  { key: 'count', label: 'Count', align: 'right' },
]), responseKey: 'rows' } as PageConfig;
export const expenseReportConfig = makeReportConfig('Expense Report', 'View expense summary', '/fees/expenses/', [
  { key: 'title', label: 'Title' },
  { key: 'category', label: 'Category' },
  { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
  { key: 'date', label: 'Date', type: 'nepali-date' },
  { key: 'paid_to', label: 'Paid To' },
]);

export const profitLossConfig: PageConfig = {
  title: 'Profit & Loss',
  subtitle: 'View profit and loss statement',
  endpoint: '/accounting/reports/income-statement/',
  fields: [],
  readOnly: true,
  columns: [
    { key: 'account_name', label: 'Account' },
    { key: 'debit', label: 'Debit', type: 'currency', align: 'right' },
    { key: 'credit', label: 'Credit', type: 'currency', align: 'right' },
    { key: 'net', label: 'Net', type: 'currency', align: 'right' },
  ],
};

export const balanceSheetConfig: PageConfig = {
  title: 'Balance Sheet',
  subtitle: 'View balance sheet',
  endpoint: '/accounting/reports/balance-sheet/',
  fields: [],
  readOnly: true,
  columns: [
    { key: 'account_name', label: 'Account' },
    { key: 'debit', label: 'Debit', type: 'currency', align: 'right' },
    { key: 'credit', label: 'Credit', type: 'currency', align: 'right' },
  ],
};

// Reuse the real cash/bank book configs — /accounting/ledger/ is a per-account
// summary and cannot show dated cash/bank transactions.
export const cashBookReportConfig: PageConfig = { ...cashBookConfig, title: 'Cash Book Report' };
export const bankBookReportConfig: PageConfig = { ...bankBookConfig, title: 'Bank Book Report' };
export const ledgerReportConfig: PageConfig = {
  ...makeReportConfig('Ledger Report', 'View general ledger', '/accounting/ledger/', [
    { key: 'account_code', label: 'Code' },
    { key: 'account_name', label: 'Account' },
    { key: 'total_debit', label: 'Debit', type: 'currency', align: 'right' },
    { key: 'total_credit', label: 'Credit', type: 'currency', align: 'right' },
    { key: 'closing_balance', label: 'Balance', type: 'currency', align: 'right' },
  ]),
  // The ledger endpoint accepts these, not academic_year/class_room.
  filters: [
    { name: 'fiscal_year', label: 'Fiscal Year', type: 'search-dropdown', apiOptions: { endpoint: '/school/fiscal-years/', labelField: 'name', valueField: 'id' } },
    { name: 'account', label: 'Account', type: 'search-dropdown', apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
  ],
};
export const studentLedgerReportConfig = makeReportConfig('Student Ledger Report', 'View student-wise ledger', '/reports/outstanding/', [
  { key: 'admission_no', label: 'Admission No' },
  { key: 'student_name', label: 'Student' },
  { key: 'class_name', label: 'Class' },
  { key: 'total_invoice', label: 'Total', type: 'currency', align: 'right' },
  { key: 'total_paid', label: 'Paid', type: 'currency', align: 'right' },
  { key: 'outstanding', label: 'Balance', type: 'currency', align: 'right' },
]);
// /payments/ is a receipt list, not an aggregate. /reports/collection/ already
// returns by_class and by_fee_head rows with the real keys below.
export const classWiseCollectionConfig: PageConfig = {
  ...makeReportConfig('Class Wise Collection', 'View collection by class', '/reports/collection/', [
    { key: 'student__current_class__name', label: 'Class' },
    { key: 'count', label: 'Invoices', align: 'right' },
    { key: 'total', label: 'Billed', type: 'currency', align: 'right' },
    { key: 'collected', label: 'Collected', type: 'currency', align: 'right' },
  ]),
  responseKey: 'by_class',
  filters: [
    { name: 'academic_year', label: 'Academic Year', type: 'search-dropdown', apiOptions: { endpoint: '/students/academic-years/', labelField: 'name', valueField: 'id' } },
  ],
};
export const feeHeadReportConfig: PageConfig = {
  ...makeReportConfig('Fee Head Report', 'View collection by fee head', '/reports/collection/', [
    { key: 'items__fee_head__name', label: 'Fee Head' },
    { key: 'total', label: 'Billed', type: 'currency', align: 'right' },
    { key: 'collected', label: 'Collected', type: 'currency', align: 'right' },
    { key: 'discount', label: 'Discount', type: 'currency', align: 'right' },
    { key: 'fine', label: 'Fine', type: 'currency', align: 'right' },
    { key: 'count', label: 'Items', align: 'right' },
  ]),
  responseKey: 'by_fee_head',
  filters: [
    { name: 'academic_year', label: 'Academic Year', type: 'search-dropdown', apiOptions: { endpoint: '/students/academic-years/', labelField: 'name', valueField: 'id' } },
  ],
};
export const salaryReportConfig: PageConfig = {
  ...makeReportConfig('Salary Report', 'View salary payment summary', '/hr/payslips/', [
    { key: 'employee_name', label: 'Employee' },
    { key: 'month', label: 'Month' },
    { key: 'gross_pay', label: 'Gross', type: 'currency', align: 'right' },
    { key: 'net_pay', label: 'Net', type: 'currency', align: 'right' },
    { key: 'status', label: 'Status', type: 'badge', badgeColors: {
      Draft: 'bg-gray-100 text-gray-700', Generated: 'bg-blue-100 text-blue-700',
      Paid: 'bg-green-100 text-green-700', Cancelled: 'bg-rose-100 text-rose-700',
    } },
  ]),
  // Payslips do not use academic_year/class_room; use the actual HR filters.
  filters: payrollFilters,
};
export const outstandingDueConfig = makeReportConfig('Outstanding Due', 'View outstanding fee report', '/reports/outstanding/', [
  { key: 'admission_no', label: 'Admission No' },
  { key: 'student_name', label: 'Student' },
  { key: 'class_name', label: 'Class' },
  { key: 'outstanding', label: 'Outstanding', type: 'currency', align: 'right' },
]);
export const discountReportConfig = makeReportConfig('Discount Report', 'View discount summary', '/fees/discounts/', [
  { key: 'student_name', label: 'Student' },
  { key: 'fee_head_name', label: 'Fee Head' },
  { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
  { key: 'percentage', label: '%', render: (v: number) => v ? `${v}%` : '-' },
]);
// /fees/fines/ is fine *setup*, not applied fines. The applied-fines report
// returns per-student aggregates with the keys shown below.
export const fineReportConfig = makeReportConfig('Fine Report', 'View fine summary', '/reports/applied-fines/', [
  { key: 'student_name', label: 'Student' },
  { key: 'admission_no', label: 'Admission No' },
  { key: 'class_name', label: 'Class' },
  { key: 'section_name', label: 'Section' },
  { key: 'academic_year_name', label: 'Session' },
  { key: 'total_fine', label: 'Fine', type: 'currency', align: 'right' },
]);
function printRefundReport(rows: any[]) {
  const list = Array.isArray(rows) ? rows : [];
  const total = list.reduce((s, r) => s + Number(r?.amount || 0), 0);
  const body = list.map((r, i) => `<tr>
      <td style="text-align:center">${i + 1}</td><td>${escapeHtml(r.refund_no)}</td>
      <td>${escapeHtml(r.student_name)}</td><td>${escapeHtml(r.class_name)}</td>
      <td>${escapeHtml(r.academic_year_name)}</td><td>${escapeHtml(r.source)}</td>
      <td style="text-align:right">${money(r.amount)}</td><td>${escapeHtml(r.reason)}</td>
      <td>${escapeHtml(r.refund_mode)}</td><td>${escapeHtml(r.date_bs)}</td></tr>`).join('');
  const html = `<!doctype html><html><head><title>Refund Report</title>
  <style>body{font-family:system-ui,sans-serif;margin:24px;color:#0f172a}h1{margin:0;font-size:22px}.muted{color:#64748b;font-size:12px;margin:4px 0 16px}
  table{width:100%;border-collapse:collapse}th,td{border:1px solid #e2e8f0;padding:7px;font-size:11px}th{background:#f1f5f9;text-align:left}
  tr.total td{font-weight:800;background:#f8fafc}.foot{margin-top:32px;display:grid;grid-template-columns:repeat(3,1fr);gap:24px}
  .sign{border-top:1px solid #94a3b8;padding-top:8px;font-size:12px;color:#334155;text-align:center}
  .actions{margin-bottom:16px}@media print{.actions{display:none}body{margin:.5in}}
  button{padding:10px 16px;border:0;border-radius:10px;background:#0ea5e9;color:#fff;font-weight:700;cursor:pointer}</style></head><body>
  <div class="actions"><button onclick="window.print()">🖨️ Print Refund Report</button></div>
  <h1>Refund Report</h1><div class="muted">Refund records and reversed receipts · ${escapeHtml(new Date().toLocaleString())}</div>
  <table class="cute-table"><thead><tr><th>#</th><th>Refund / Receipt #</th><th>Student</th><th>Class</th><th>Session</th><th>Type</th><th style="text-align:right">Amount</th><th>Reason</th><th>Mode</th><th>Date</th></tr></thead>
  <tbody>${body || '<tr><td colspan="10" style="text-align:center;color:#64748b">No refund records found.</td></tr>'}</tbody>
  <tfoot><tr class="total"><td colspan="6">TOTAL (${list.length})</td><td style="text-align:right">${money(total)}</td><td colspan="3"></td></tr></tfoot></table>
  <div class="foot"><div class="sign">Prepared By</div><div class="sign">Checked By</div><div class="sign">Approved By</div></div>
  <script>setTimeout(()=>{try{window.print()}catch(e){}},400)</script></body></html>`;
  printHtml(html, 'Refund Report');
}

// /payments/ is the receipt list, not refunds. /reports/refund/ returns real
// Refund records plus reversed receipts, with the fields this page displays.
export const refundReportConfig: PageConfig = {
  ...makeReportConfig('Refund Report', 'View refund history', '/reports/refund/', [
    { key: 'refund_no', label: 'Refund / Receipt #' },
    { key: 'student_name', label: 'Student' },
    { key: 'class_name', label: 'Class' },
    { key: 'academic_year_name', label: 'Session' },
    { key: 'source', label: 'Type', type: 'badge', badgeColors: { Refund: 'bg-rose-100 text-rose-700', 'Reversed Receipt': 'bg-amber-100 text-amber-700' } },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'reason', label: 'Reason' },
    { key: 'refund_mode', label: 'Mode' },
    { key: 'date_bs', label: 'Date', type: 'nepali-date' },
  ]),
  onPrintAll: printRefundReport,
};
export const voucherReportConfig = makeReportConfig('Voucher Report', 'View voucher summary', '/accounting/vouchers/', [
  { key: 'voucher_no', label: 'Voucher #' },
  { key: 'voucher_type', label: 'Type', type: 'badge' },
  { key: 'date', label: 'Date', type: 'nepali-date' },
  { key: 'total_amount', label: 'Amount', type: 'currency', align: 'right' },
  { key: 'status', label: 'Status', type: 'badge', badgeColors: { Draft: 'bg-gray-100 text-gray-700', Posted: 'bg-green-100 text-green-700', Cancelled: 'bg-rose-100 text-rose-700' } },
]);
export const auditReportConfig: PageConfig = {
  ...makeReportConfig('Audit Report', 'View audit trail summary', '/audit/logs/', [
    { key: 'action', label: 'Action', type: 'badge', badgeColors: { CREATE: 'bg-blue-100 text-blue-700', UPDATE: 'bg-indigo-100 text-indigo-700', DELETE: 'bg-rose-100 text-rose-700' } },
    { key: 'user_name', label: 'User' },
    { key: 'model_name', label: 'Model' },
    { key: 'object_repr', label: 'Object' },
    { key: 'created_at', label: 'Time', type: 'nepali-date' },
  ]),
  // /audit/logs/ has no academic_year/class_room filters.
  filters: [
    { name: 'action', label: 'Action', type: 'dropdown', options: [
      { label: 'Create', value: 'CREATE' }, { label: 'Update', value: 'UPDATE' }, { label: 'Delete', value: 'DELETE' },
    ] },
    { name: 'model_name', label: 'Model', type: 'text' },
    { name: 'module', label: 'Module', type: 'text' },
    { name: 'http_method', label: 'HTTP Method', type: 'text' },
  ],
};

export const printReceiptConfig: PageConfig = { ...feeReceiptConfig, title: 'Print Receipt', subtitle: 'Find and print payment receipts' , readOnly: true };
// The invoice list serializer sends invoice_no / total_amount / balance; the
// source feeInvoiceConfig columns were written for a different contract and
// rendered '?' and Rs. 0.00 here. Use the real keys and expose the backend PDF.
const printInvoiceColumns: ColumnConfig[] = [
  { key: 'invoice_no', label: 'Invoice #' },
  { key: 'student_name', label: 'Student' },
  { key: 'class_name', label: 'Class' },
  { key: 'total_amount', label: 'Total', type: 'currency', align: 'right' },
  { key: 'amount_paid', label: 'Paid', type: 'currency', align: 'right' },
  { key: 'balance', label: 'Balance', type: 'currency', align: 'right' },
  { key: 'status', label: 'Status', type: 'badge', badgeColors: { paid: 'bg-green-100 text-green-700', unpaid: 'bg-red-100 text-red-700', partial: 'bg-amber-100 text-amber-700', overdue: 'bg-rose-100 text-rose-700' } },
];
export const printInvoiceConfig: PageConfig = {
  ...feeInvoiceConfig,
  title: 'Print Invoice',
  subtitle: 'Find and print fee invoices',
  readOnly: true,
  columns: printInvoiceColumns,
  onPrint: (row) => { void printInvoicePdf(row); },
};
const escapeHtml = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const money = (v: any) => `Rs. ${Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Print the general ledger from the /accounting/ledger/ rows. Works for one
 *  account (row action) or the whole filtered report (toolbar button). */
function printLedger(rows: any[]) {
  const list = Array.isArray(rows) ? rows : [];
  const sum = (key: string) => list.reduce((s, r) => s + Number(r?.[key] || 0), 0);
  const fy = list[0]?.fiscal_year_name;
  const body = list.length ? list.map((r, i) => `
      <tr>
        <td style="text-align:center">${i + 1}</td>
        <td>${escapeHtml(r.account_code || r.code || '—')}</td>
        <td>${escapeHtml(r.account_name || r.account || '—')}</td>
        <td>${escapeHtml(r.account_type || '—')}</td>
        <td style="text-align:right">${money(r.opening_balance)}</td>
        <td style="text-align:right">${money(r.total_debit)}</td>
        <td style="text-align:right">${money(r.total_credit)}</td>
        <td style="text-align:right">${money(r.closing_balance)}</td>
      </tr>`).join('') : `
      <tr><td colspan="8" style="text-align:center;color:#64748b;padding:18px">No ledger records found.</td></tr>`;
  const html = `<!doctype html><html><head><title>Ledger Report</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;margin:24px;color:#0f172a}
    .head{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;border-bottom:2px solid #e2e8f0;padding-bottom:12px;margin-bottom:16px}
    h1{margin:0;font-size:22px} .muted{color:#64748b;font-size:12px}
    .meta{display:flex;gap:24px;margin-bottom:14px;font-size:12px}.meta b{font-weight:700}
    table{width:100%;border-collapse:collapse} th,td{border:1px solid #e2e8f0;padding:7px;font-size:11px}
    th{background:#f1f5f9;text-align:left} tr.total td{font-weight:800;background:#f8fafc}
    .foot{margin-top:32px;display:grid;grid-template-columns:repeat(3,1fr);gap:24px}
    .sign{border-top:1px solid #94a3b8;padding-top:8px;font-size:12px;color:#334155;text-align:center}
    .actions{margin-bottom:16px}@media print{.actions{display:none} body{margin:0.5in}}
    button{padding:10px 16px;border:0;border-radius:10px;background:#0ea5e9;color:#fff;font-weight:700;cursor:pointer}
  </style></head><body>
  <div class="actions"><button onclick="window.print()">🖨️ Print Ledger</button></div>
  <div class="head"><div><h1>General Ledger</h1><div class="muted">SchoolSoftware / MyCampusOS</div></div>
  <div style="text-align:right"><div style="font-size:16px;font-weight:800">Ledger Report</div><div class="muted">${escapeHtml(fy || 'All fiscal years')}</div></div></div>
  <div class="meta"><span><b>Accounts:</b> ${list.length}</span><span><b>Generated:</b> ${escapeHtml(new Date().toLocaleString())}</span></div>
  <table class="cute-table"><thead><tr><th style="width:36px">#</th><th>Code</th><th>Account</th><th>Type</th><th style="text-align:right">Opening</th><th style="text-align:right">Debit</th><th style="text-align:right">Credit</th><th style="text-align:right">Closing</th></tr></thead>
  <tbody>${body}</tbody>
  <tfoot><tr class="total"><td colspan="4">TOTAL</td><td style="text-align:right">${money(sum('opening_balance'))}</td><td style="text-align:right">${money(sum('total_debit'))}</td><td style="text-align:right">${money(sum('total_credit'))}</td><td style="text-align:right">${money(sum('closing_balance'))}</td></tr></tfoot></table>
  <div class="foot"><div class="sign">Prepared By</div><div class="sign">Checked By</div><div class="sign">Approved By</div></div>
  <script>setTimeout(()=>{try{window.print()}catch(e){}},400)</script>
  </body></html>`;
  printHtml(html, 'Ledger Report');
}

export function printVoucher(row: any) {
  const items = Array.isArray(row?.items) ? row.items : [];
  const rows = items.length ? items.map((it: any) => `
      <tr>
        <td>${escapeHtml(it.account_name || it.account || '')}</td>
        <td>${escapeHtml(it.description || row.description || '')}</td>
        <td style="text-align:right">${money(it.debit)}</td>
        <td style="text-align:right">${money(it.credit)}</td>
      </tr>`).join('') : `
      <tr><td colspan="4" style="text-align:center;color:#64748b">No voucher items found.</td></tr>`;
  const html = `<!doctype html><html><head><title>${escapeHtml(row?.voucher_no || 'Voucher')}</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;margin:24px;color:#0f172a}
    .head{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;border-bottom:2px solid #e2e8f0;padding-bottom:12px;margin-bottom:16px}
    h1{margin:0;font-size:24px} .muted{color:#64748b;font-size:12px}
    .meta{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:16px}
    .box{border:1px solid #e2e8f0;border-radius:12px;padding:10px;background:#f8fafc}
    .label{font-size:11px;color:#64748b;font-weight:700;text-transform:uppercase}.value{font-size:13px;font-weight:700;margin-top:2px}
    table{width:100%;border-collapse:collapse} th,td{border:1px solid #e2e8f0;padding:8px;font-size:12px} th{background:#f1f5f9;text-align:left}
    .totals{margin-top:12px;display:flex;justify-content:flex-end}.totals table{width:320px}
    .foot{margin-top:28px;display:grid;grid-template-columns:repeat(3,1fr);gap:24px}.sign{border-top:1px solid #94a3b8;padding-top:8px;font-size:12px;color:#334155;text-align:center}
    .actions{margin-bottom:16px}@media print{.actions{display:none} body{margin:0.5in}}
    button{padding:10px 16px;border:0;border-radius:10px;background:#0ea5e9;color:#fff;font-weight:700;cursor:pointer}
  </style></head><body>
  <div class="actions"><button onclick="window.print()">🖨️ Print Voucher</button></div>
  <div class="head"><div><h1>Accounting Voucher</h1><div class="muted">SchoolSoftware / MyCampusOS</div></div>
  <div style="text-align:right"><div style="font-size:20px;font-weight:800">${escapeHtml(row?.voucher_no || '')}</div><div class="muted">${escapeHtml(row?.voucher_type || '')} | ${escapeHtml(row?.status || '')}</div></div></div>
  <div class="meta">
    <div class="box"><div class="label">Date (BS)</div><div class="value">${escapeHtml(row?.date_bs || row?.date || '')}</div></div>
    <div class="box"><div class="label">Reference</div><div class="value">${escapeHtml(row?.ref_no || '-')}</div></div>
    <div class="box"><div class="label">Payment Method</div><div class="value">${escapeHtml(row?.payment_method || '-')}</div></div>
    <div class="box"><div class="label">Description</div><div class="value">${escapeHtml(row?.description || '-')}</div></div>
  </div>
  <table class="cute-table"><thead><tr><th>Account</th><th>Description</th><th style="text-align:right">Debit</th><th style="text-align:right">Credit</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="totals"><table class="cute-table"><tr><th>Total Debit</th><td style="text-align:right">${money(row?.total_debit)}</td></tr><tr><th>Total Credit</th><td style="text-align:right">${money(row?.total_credit)}</td></tr></table></div>
  <div class="foot"><div class="sign">Prepared By</div><div class="sign">Checked By</div><div class="sign">Approved By</div></div>
  <script>setTimeout(()=>{try{window.print()}catch(e){}},400)</script>
  </body></html>`;
  printHtml(html, 'Accounting Voucher');
}

export const printVoucherConfig: PageConfig = {
  ...journalEntryConfigPage,
  title: 'Print Voucher',
  subtitle: 'Find and print accounting vouchers',
  readOnly: true,
  columns: [
    { key: 'voucher_no', label: 'Voucher #' },
    { key: 'date_bs', label: 'Date (BS)', type: 'nepali-date' },
    { key: 'voucher_type', label: 'Type', type: 'badge' },
    { key: 'description', label: 'Description' },
    { key: 'total_amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'status', label: 'Status', type: 'badge', badgeColors: { Draft: 'bg-gray-100 text-gray-700', Posted: 'bg-green-100 text-green-700', Cancelled: 'bg-rose-100 text-rose-700' } },
  ],
  onPrint: (row) => printVoucher(row),
};
// The generic payslip config showed a bare month number and no payslip number.
// Show the real document number and Nepali month, and match the status casing
// the HR API actually returns.
const BS_MONTHS = ['Baisakh', 'Jestha', 'Ashadh', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];
const printSalarySlipColumns: ColumnConfig[] = [
  { key: 'payslip_no', label: 'Payslip #' },
  { key: 'employee_name', label: 'Employee' },
  { key: 'month', label: 'Month', render: (v: any) => BS_MONTHS[Number(v) - 1] || v || '—' },
  { key: 'year', label: 'Year' },
  { key: 'gross_pay', label: 'Gross', type: 'currency', align: 'right' },
  { key: 'net_pay', label: 'Net', type: 'currency', align: 'right' },
  {
    key: 'status', label: 'Status', type: 'badge',
    badgeColors: {
      draft: 'bg-gray-100 text-gray-700', Draft: 'bg-gray-100 text-gray-700',
      generated: 'bg-blue-100 text-blue-700', Generated: 'bg-blue-100 text-blue-700',
      paid: 'bg-green-100 text-green-700', Paid: 'bg-green-100 text-green-700',
      cancelled: 'bg-red-100 text-red-700', Cancelled: 'bg-red-100 text-red-700',
    },
  },
];
export const printSalarySlipConfig: PageConfig = {
  ...salarySlipConfig,
  title: 'Print Salary Slip',
  subtitle: 'Find and print employee salary slips',
  readOnly: true,
  columns: printSalarySlipColumns,
  onPrint: (row) => { void printSalarySlipReport(row); },
};
export const printLedgerConfig: PageConfig = {
  ...ledgerConfig,
  title: 'Print Ledger',
  subtitle: 'Find and print ledger reports',
  readOnly: true,
  onPrint: (row) => printLedger([row]),
  onPrintAll: (rows) => printLedger(rows),
};
export const printReportsConfig: PageConfig = {
  ...dailyCollectionReportConfig,
  title: 'Print Reports',
  subtitle: 'Find and print collection reports',
  // The daily report opens on today's date. This is the general print list, so
  // start with every receipt in the active session and let the date inputs
  // narrow it down — otherwise a quiet day looks like missing data.
  defaultParams: {},
  readOnly: true,
  onPrintAll: (rows: any[]) => {
    const cols = [
      { key: 'date_bs', label: 'Date (BS)' },
      { key: 'payment_no', label: 'Receipt No' },
      { key: 'student_name', label: 'Student' },
      { key: 'student_admission', label: 'Admission No' },
      { key: 'class_name', label: 'Class' },
      { key: 'amount', label: 'Amount' },
      { key: 'payment_mode', label: 'Mode' },
      { key: 'received_by_name', label: 'Received By' },
    ];
    const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const html = `<!DOCTYPE html><html><head><title>Print Reports</title>
<style>
  body { font-family: Arial, sans-serif; padding: 20px; color: #1f2937; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .meta { font-size: 12px; color: #6b7280; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #d1d5db; padding: 6px 8px; font-size: 12px; }
  th { background: #f3f4f6; text-align: left; }
  td.right { text-align: right; font-weight: 700; }
  tfoot td { font-weight: 700; background: #f9fafb; }
  @media print { body { padding: 0; } }
</style></head><body>
  <h1>Collection Report</h1>
  <div class="meta">Generated: ${new Date().toLocaleString()} &nbsp;·&nbsp; Records: ${rows.length}</div>
  <table class="cute-table">
    <thead><tr>${cols.map(c => `<th>${esc(c.label)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr>${cols.map(c => `<td class="${c.key === 'amount' ? 'right' : ''}">${esc(r[c.key])}</td>`).join('')}</tr>`).join('')}</tbody>
    <tfoot><tr>${cols.map((c, i) => i === 5 ? `<td class="right">${rows.reduce((s, r) => s + (Number(r.amount) || 0), 0).toLocaleString()}</td>` : i === 0 ? `<td>Total</td>` : '<td></td>').join('')}</tr></tfoot>
  </table>
  <script>window.onload = function(){ window.print(); };</script>
</body></html>`;
    printHtml(html, 'Collection Report');
  },
};
