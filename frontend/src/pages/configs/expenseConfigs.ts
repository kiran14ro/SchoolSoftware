import type { PageConfig } from '../../components/GenericCRUDPage';

// Must match backend apps/fees/models.py Expense.CATEGORY_CHOICES exactly —
// lowercase or invented values are rejected by DRF with a 400.
const EXPENSE_CATEGORIES = [
  { label: 'Salary', value: 'Salary' },
  { label: 'Stationery', value: 'Stationery' },
  { label: 'Maintenance', value: 'Maintenance' },
  { label: 'Electricity', value: 'Electricity' },
  { label: 'Transport', value: 'Transport' },
  { label: 'Event', value: 'Event' },
  { label: 'Furniture', value: 'Furniture' },
  { label: 'Other', value: 'Other' },
];

// Same as backend PAYMENT_MODES — "Card" is NOT a valid choice.
const PAYMENT_MODES = [
  'Cash', 'Cheque', 'Bank', 'eSewa', 'Khalti', 'IME Pay',
  'ConnectIPS', 'FonePay', 'PrabhuPay',
].map(v => ({ label: v, value: v }));

// Expense categories are backend enum values, not editable records. This page
// is reporting-only; /finance/expense-category is routed to the dedicated
// ExpenseCategoriesPage which aggregates count/total from real expenses.
export const expenseCategoryConfig: PageConfig = {
  title: 'Expense Categories',
  subtitle: 'Spending by category (read-only)',
  endpoint: '/fees/expenses/',
  cute: true,
  icon: '🍰',
  cuteLabel: 'Expense diary',
  readOnly: true,
  fields: [
    { name: 'category', label: 'Category', type: 'text' },
    { name: 'title', label: 'Description', type: 'text' },
    { name: 'amount', label: 'Amount', type: 'number' },
  ],
  columns: [
    { key: 'category', label: 'Category', type: 'badge' },
    { key: 'title', label: 'Description' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'date_bs', label: 'Date (BS)' },
  ],
};

// Every page in the Expense group shares the same playful datatable design.
function makeExpenseConfig(type: string, title: string, subtitle: string): PageConfig {
  return {
    title, subtitle,
    cute: true,
    icon: '🍰',
    cuteLabel: 'Expense diary',
    endpoint: '/fees/expenses/',
    // Each derived page lists only its own category (Add Expense shows all).
    defaultParams: type ? { category: type } : undefined,
    fields: [
      // NepaliDateField writes BS into `date_bs` and AD into `date` via adField.
      // Previously BS went into the AD `date` field → every save failed.
      { name: 'date_bs', label: 'Date (BS)', type: 'nepali-date', required: true, adField: 'date' },
      // Derived pages are scoped to one category; lock it so a save cannot
      // create a record that would vanish from this page's filtered list.
      { name: 'category', label: 'Category', type: 'dropdown', required: true, options: EXPENSE_CATEGORIES, defaultValue: type, readOnly: !!type },
      { name: 'title', label: 'Description', type: 'text', required: true },
      { name: 'amount', label: 'Amount (Rs.)', type: 'number', required: true, min: 0.01, prefix: 'Rs.' },
      { name: 'payment_mode', label: 'Payment Method', type: 'dropdown', required: true, options: PAYMENT_MODES, defaultValue: 'Cash' },
      { name: 'paid_to', label: 'Paid To / Vendor', type: 'text' },
      { name: 'bill_no', label: 'Reference / Bill No', type: 'text' },
      { name: 'remarks', label: 'Remarks', type: 'textarea' },
    ],
    columns: [
      { key: 'date_bs', label: 'Date (BS)' },
      { key: 'category', label: 'Category', type: 'badge', badgeColors: {
        Salary: 'bg-blue-100 text-blue-700', Electricity: 'bg-amber-100 text-amber-700',
        Stationery: 'bg-purple-100 text-purple-700', Maintenance: 'bg-rose-100 text-rose-700',
        Transport: 'bg-green-100 text-green-700', Event: 'bg-orange-100 text-orange-700',
        Furniture: 'bg-cyan-100 text-cyan-700', Other: 'bg-slate-100 text-slate-700',
      } },
      { key: 'title', label: 'Description' },
      { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
      { key: 'payment_mode', label: 'Payment' },
      { key: 'bill_no', label: 'Reference' },
    ],
    // A scoped page (Utility Bills, Vendor Payment, …) always filters by its
    // own category, so a category dropdown would be a no-op that pretends to
    // show other records. Only the all-categories Add Expense page needs it.
    filters: type ? undefined : [{ name: 'category', label: 'Category', type: 'dropdown', options: EXPENSE_CATEGORIES }],
  };
}

export const addExpenseConfig = makeExpenseConfig('', 'Add Expense', 'Record a new expense');
export const recurringExpenseConfig = makeExpenseConfig('Maintenance', 'Recurring Expenses', 'Manage recurring expense entries');
export const vendorPaymentConfigExpense = makeExpenseConfig('Other', 'Vendor Payment', 'Record vendor payments');
export const utilityBillsConfig = makeExpenseConfig('Electricity', 'Utility Bills', 'Record utility bill payments');
export const purchasePaymentConfig = makeExpenseConfig('Stationery', 'Purchase Payment', 'Record purchase payments');
export const maintenanceConfig = makeExpenseConfig('Maintenance', 'Maintenance Expenses', 'Track maintenance costs');
export const pettyCashConfig = makeExpenseConfig('Other', 'Petty Cash', 'Manage petty cash expenses');
