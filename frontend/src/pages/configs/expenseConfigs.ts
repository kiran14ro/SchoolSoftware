import type { PageConfig } from '../../components/GenericCRUDPage';

const EXPENSE_CATEGORIES = [
  { label: 'Salary', value: 'salary' },
  { label: 'Electricity', value: 'electricity' },
  { label: 'Water', value: 'water' },
  { label: 'Internet', value: 'internet' },
  { label: 'Maintenance', value: 'maintenance' },
  { label: 'Stationery', value: 'stationery' },
  { label: 'Transport', value: 'transport' },
  { label: 'Food', value: 'food' },
  { label: 'Other', value: 'other' },
];

export const expenseCategoryConfig: PageConfig = {
  title: 'Expense Categories',
  subtitle: 'Manage expense categories',
  endpoint: '/fees/expenses/',
  fields: [
    { name: 'category', label: 'Category Name', type: 'text', required: true },
    { name: 'description', label: 'Description', type: 'textarea' },
  ],
  columns: [
    { key: 'category', label: 'Category' },
    { key: 'count', label: 'Transactions', align: 'right' },
    { key: 'total', label: 'Total Spent', type: 'currency', align: 'right' },
  ],
};

function makeExpenseConfig(type: string, title: string, subtitle: string): PageConfig {
  return {
    title, subtitle,
    endpoint: '/fees/expenses/',
    fields: [
      { name: 'date', label: 'Date', type: 'nepali-date', required: true },
      { name: 'category', label: 'Category', type: 'dropdown', required: true, options: EXPENSE_CATEGORIES, defaultValue: type },
      { name: 'title', label: 'Description', type: 'text', required: true },
      { name: 'amount', label: 'Amount (Rs.)', type: 'number', required: true, min: 0, prefix: 'Rs.' },
      { name: 'payment_mode', label: 'Payment Method', type: 'dropdown', required: true, options: [{ label: 'Cash', value: 'Cash' }, { label: 'Bank', value: 'Bank' }, { label: 'Card', value: 'Card' }] },
      { name: 'bill_no', label: 'Reference / Bill No', type: 'text' },
      { name: 'remarks', label: 'Remarks', type: 'textarea' },
    ],
    columns: [
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'category', label: 'Category', type: 'badge', badgeColors: { salary: 'bg-blue-100 text-blue-700', electricity: 'bg-amber-100 text-amber-700', water: 'bg-cyan-100 text-cyan-700', maintenance: 'bg-rose-100 text-rose-700', stationery: 'bg-purple-100 text-purple-700', transport: 'bg-green-100 text-green-700', food: 'bg-orange-100 text-orange-700', other: 'bg-gray-100 text-gray-700' } },
      { key: 'title', label: 'Description' },
      { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
      { key: 'payment_mode', label: 'Payment' },
      { key: 'bill_no', label: 'Reference' },
    ],
    filters: [{ name: 'category', label: 'Category', type: 'dropdown', options: EXPENSE_CATEGORIES }],
  };
}

export const addExpenseConfig = makeExpenseConfig('', 'Add Expense', 'Record a new expense');
export const recurringExpenseConfig = makeExpenseConfig('maintenance', 'Recurring Expenses', 'Manage recurring expense entries');
export const vendorPaymentConfigExpense = makeExpenseConfig('other', 'Vendor Payment', 'Record vendor payments');
export const utilityBillsConfig = makeExpenseConfig('electricity', 'Utility Bills', 'Record utility bill payments');
export const purchasePaymentConfig = makeExpenseConfig('stationery', 'Purchase Payment', 'Record purchase payments');
export const maintenanceConfig = makeExpenseConfig('maintenance', 'Maintenance Expenses', 'Track maintenance costs');
export const pettyCashConfig = makeExpenseConfig('other', 'Petty Cash', 'Manage petty cash expenses');
