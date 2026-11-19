import type { PageConfig, ColumnConfig } from '../../components/GenericCRUDPage';
import { feeReceiptConfig, feeInvoiceConfig } from './feeConfigs';
import { journalEntryConfigPage, ledgerConfig } from './accountingConfigs';
import { salarySlipConfig } from './salaryConfigs';

function makeReportConfig(title: string, subtitle: string, endpoint: string, columns: PageConfig['columns']): PageConfig {
  return {
    title, subtitle, endpoint,
    fields: [],
    columns,
    filters: [
      { name: 'academic_year', label: 'Academic Year', type: 'search-dropdown', apiOptions: { endpoint: '/students/academic-years/', labelField: 'name', valueField: 'id' } },
      { name: 'class_room', label: 'Class', type: 'search-dropdown', apiOptions: { endpoint: '/students/classrooms/', labelField: 'name', valueField: 'id' } },
      { name: 'from_date', label: 'From', type: 'nepali-date' },
      { name: 'to_date', label: 'To', type: 'nepali-date' },
    ],
  };
}

const collectionColumns: ColumnConfig[] = [
  { key: 'date', label: 'Date', type: 'date' },
  { key: 'student_name', label: 'Student' },
  { key: 'class_name', label: 'Class' },
  { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
  { key: 'payment_mode', label: 'Mode' },
];

export const dailyCollectionReportConfig = makeReportConfig('Daily Collection Report', 'View daily fee collection summaries', '/payments/', collectionColumns);
export const monthlyCollectionConfig = makeReportConfig('Monthly Collection', 'Monthly fee collection summary', '/payments/', collectionColumns);
export const yearlyCollectionConfig = makeReportConfig('Yearly Collection', 'Yearly fee collection summary', '/payments/', collectionColumns);

const financialColumns: ColumnConfig[] = [
  { key: 'category', label: 'Category' },
  { key: 'total', label: 'Total', type: 'currency', align: 'right' },
  { key: 'count', label: 'Count', align: 'right' },
];

export const incomeReportConfig = makeReportConfig('Income Report', 'View income summary', '/fees/expenses/', [...financialColumns, { key: 'date', label: 'Date', type: 'date' }]);
export const expenseReportConfig = makeReportConfig('Expense Report', 'View expense summary', '/fees/expenses/', [...financialColumns, { key: 'date', label: 'Date', type: 'date' }]);

export const profitLossConfig: PageConfig = {
  title: 'Profit & Loss',
  subtitle: 'View profit and loss statement',
  endpoint: '/accounting/reports/income-statement/',
  fields: [],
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
  columns: [
    { key: 'account_name', label: 'Account' },
    { key: 'debit', label: 'Debit', type: 'currency', align: 'right' },
    { key: 'credit', label: 'Credit', type: 'currency', align: 'right' },
  ],
};

export const cashBookReportConfig = makeReportConfig('Cash Book Report', 'View cash book entries', '/accounting/ledger/', [
  { key: 'date', label: 'Date', type: 'date' },
  { key: 'description', label: 'Description' },
  { key: 'debit', label: 'Debit', type: 'currency', align: 'right' },
  { key: 'credit', label: 'Credit', type: 'currency', align: 'right' },
]);
export const bankBookReportConfig = makeReportConfig('Bank Book Report', 'View bank book entries', '/accounting/ledger/', [
  { key: 'date', label: 'Date', type: 'date' },
  { key: 'description', label: 'Description' },
  { key: 'debit', label: 'Debit', type: 'currency', align: 'right' },
  { key: 'credit', label: 'Credit', type: 'currency', align: 'right' },
]);
export const ledgerReportConfig = makeReportConfig('Ledger Report', 'View general ledger', '/accounting/ledger/', [
  { key: 'account_code', label: 'Code' },
  { key: 'account_name', label: 'Account' },
  { key: 'total_debit', label: 'Debit', type: 'currency', align: 'right' },
  { key: 'total_credit', label: 'Credit', type: 'currency', align: 'right' },
  { key: 'closing_balance', label: 'Balance', type: 'currency', align: 'right' },
]);
export const studentLedgerReportConfig = makeReportConfig('Student Ledger Report', 'View student-wise ledger', '/reports/outstanding/', [
  { key: 'admission_no', label: 'Admission No' },
  { key: 'student_name', label: 'Student' },
  { key: 'class_name', label: 'Class' },
  { key: 'total', label: 'Total', type: 'currency', align: 'right' },
  { key: 'paid', label: 'Paid', type: 'currency', align: 'right' },
  { key: 'outstanding', label: 'Balance', type: 'currency', align: 'right' },
]);
export const classWiseCollectionConfig = makeReportConfig('Class Wise Collection', 'View collection by class', '/payments/', [
  { key: 'class_name', label: 'Class' },
  { key: 'student_count', label: 'Students', align: 'right' },
  { key: 'total_collected', label: 'Collected', type: 'currency', align: 'right' },
  { key: 'total_outstanding', label: 'Outstanding', type: 'currency', align: 'right' },
]);
export const feeHeadReportConfig = makeReportConfig('Fee Head Report', 'View collection by fee head', '/payments/', [
  { key: 'fee_head_name', label: 'Fee Head' },
  { key: 'expected', label: 'Expected', type: 'currency', align: 'right' },
  { key: 'collected', label: 'Collected', type: 'currency', align: 'right' },
  { key: 'outstanding', label: 'Outstanding', type: 'currency', align: 'right' },
]);
export const salaryReportConfig = makeReportConfig('Salary Report', 'View salary payment summary', '/hr/payslips/', [
  { key: 'employee_name', label: 'Employee' },
  { key: 'month', label: 'Month' },
  { key: 'gross_pay', label: 'Gross', type: 'currency', align: 'right' },
  { key: 'net_pay', label: 'Net', type: 'currency', align: 'right' },
  { key: 'status', label: 'Status', type: 'badge', badgeColors: { paid: 'bg-green-100 text-green-700', pending: 'bg-amber-100 text-amber-700' } },
]);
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
export const fineReportConfig = makeReportConfig('Fine Report', 'View fine summary', '/fees/fines/', [
  { key: 'student_name', label: 'Student' },
  { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
  { key: 'reason', label: 'Reason' },
  { key: 'status', label: 'Status', type: 'badge', badgeColors: { paid: 'bg-green-100 text-green-700', pending: 'bg-amber-100 text-amber-700' } },
]);
export const refundReportConfig = makeReportConfig('Refund Report', 'View refund history', '/payments/', [
  { key: 'student_name', label: 'Student' },
  { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
  { key: 'reason', label: 'Reason' },
  { key: 'payment_date', label: 'Date', type: 'date' },
]);
export const voucherReportConfig = makeReportConfig('Voucher Report', 'View voucher summary', '/accounting/vouchers/', [
  { key: 'voucher_no', label: 'Voucher #' },
  { key: 'voucher_type', label: 'Type', type: 'badge' },
  { key: 'date', label: 'Date', type: 'date' },
  { key: 'total_debit', label: 'Amount', type: 'currency', align: 'right' },
  { key: 'status', label: 'Status', type: 'badge', badgeColors: { posted: 'bg-green-100 text-green-700', draft: 'bg-gray-100 text-gray-700' } },
]);
export const auditReportConfig = makeReportConfig('Audit Report', 'View audit trail summary', '/audit/logs/', [
  { key: 'action', label: 'Action', type: 'badge', badgeColors: { CREATE: 'bg-blue-100 text-blue-700', UPDATE: 'bg-indigo-100 text-indigo-700', DELETE: 'bg-rose-100 text-rose-700' } },
  { key: 'user_name', label: 'User' },
  { key: 'model_name', label: 'Model' },
  { key: 'object_repr', label: 'Object' },
  { key: 'created_at', label: 'Time', type: 'date' },
]);

export const printReceiptConfig: PageConfig = { ...feeReceiptConfig, title: 'Print Receipt', subtitle: 'Find and print payment receipts' };
export const printInvoiceConfig: PageConfig = { ...feeInvoiceConfig, title: 'Print Invoice', subtitle: 'Find and print fee invoices' };
export const printVoucherConfig: PageConfig = { ...journalEntryConfigPage, title: 'Print Voucher', subtitle: 'Find and print accounting vouchers' };
export const printSalarySlipConfig: PageConfig = { ...salarySlipConfig, title: 'Print Salary Slip', subtitle: 'Find and print employee salary slips' };
export const printLedgerConfig: PageConfig = { ...ledgerConfig, title: 'Print Ledger', subtitle: 'Find and print ledger reports' };
export const printReportsConfig: PageConfig = { ...dailyCollectionReportConfig, title: 'Print Reports', subtitle: 'Find and print collection reports' };
