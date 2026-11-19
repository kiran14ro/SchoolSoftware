import type { PageConfig } from '../../components/GenericCRUDPage';

const BANK_ACCOUNT_TYPES = [
  { label: 'Savings', value: 'savings' },
  { label: 'Current', value: 'current' },
  { label: 'Fixed Deposit', value: 'fixed_deposit' },
  { label: 'Loan', value: 'loan' },
];

export const bankAccountsConfigPage: PageConfig = {
  title: 'Bank Accounts',
  subtitle: 'Manage school bank accounts',
  endpoint: '/accounting/bank-accounts/',
  fields: [
    { name: 'bank_name', label: 'Bank Name', type: 'text', required: true },
    { name: 'account_name', label: 'Account Name', type: 'text', required: true },
    { name: 'account_no', label: 'Account Number', type: 'text', required: true },
    { name: 'account_type', label: 'Type', type: 'dropdown', required: true, options: BANK_ACCOUNT_TYPES },
    { name: 'branch', label: 'Branch', type: 'text' },
    { name: 'opening_balance', label: 'Opening Balance', type: 'number', min: 0, prefix: 'Rs.' },
  ],
  columns: [
    { key: 'bank_name', label: 'Bank' },
    { key: 'account_name', label: 'Account Name' },
    { key: 'account_no', label: 'Account No' },
    { key: 'account_type', label: 'Type', type: 'badge', badgeColors: { savings: 'bg-blue-100 text-blue-700', current: 'bg-green-100 text-green-700', fixed_deposit: 'bg-purple-100 text-purple-700' } },
    { key: 'branch', label: 'Branch' },
    { key: 'current_balance', label: 'Balance', type: 'currency', align: 'right' },
  ],
};

export const cashTransferConfig: PageConfig = {
  title: 'Cash Transfer',
  subtitle: 'Transfer cash to bank accounts',
  endpoint: '/accounting/vouchers/',
  fields: [
    { name: 'date', label: 'Date', type: 'nepali-date', required: true },
    { name: 'from_account', label: 'From (Cash)', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'to_account', label: 'To (Bank)', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/bank-accounts/', labelField: 'bank_name', valueField: 'id' } },
    { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'reference', label: 'Reference', type: 'text', placeholder: 'Cheque #, Transaction ID' },
    { name: 'description', label: 'Description', type: 'textarea' },
  ],
  columns: [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'from_account_name', label: 'From' },
    { key: 'to_account_name', label: 'To' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'reference_no', label: 'Reference' },
  ],
};

export const bankDepositConfig: PageConfig = {
  title: 'Bank Deposit',
  subtitle: 'Deposit cash into bank accounts',
  endpoint: '/accounting/vouchers/',
  fields: [
    { name: 'date', label: 'Date', type: 'nepali-date', required: true },
    { name: 'bank_account', label: 'Bank Account', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/bank-accounts/', labelField: 'bank_name', valueField: 'id' } },
    { name: 'amount', label: 'Deposit Amount', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'reference', label: 'Deposit Slip #', type: 'text' },
    { name: 'description', label: 'Description', type: 'textarea' },
  ],
  columns: [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'bank_account_name', label: 'Bank Account' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'reference_no', label: 'Slip #' },
  ],
};

export const withdrawConfig: PageConfig = {
  title: 'Withdraw',
  subtitle: 'Withdraw cash from bank accounts',
  endpoint: '/accounting/vouchers/',
  fields: [
    { name: 'date', label: 'Date', type: 'nepali-date', required: true },
    { name: 'bank_account', label: 'Bank Account', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/bank-accounts/', labelField: 'bank_name', valueField: 'id' } },
    { name: 'amount', label: 'Withdrawal Amount', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'reference', label: 'Cheque #', type: 'text' },
    { name: 'description', label: 'Description', type: 'textarea' },
  ],
  columns: [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'bank_account_name', label: 'Bank Account' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'reference_no', label: 'Cheque #' },
  ],
};

export const chequeEntryConfig: PageConfig = {
  title: 'Cheque Entry',
  subtitle: 'Record cheque transactions',
  endpoint: '/accounting/vouchers/',
  fields: [
    { name: 'date', label: 'Date', type: 'nepali-date', required: true },
    { name: 'cheque_no', label: 'Cheque Number', type: 'text', required: true },
    { name: 'bank_account', label: 'Bank Account', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/bank-accounts/', labelField: 'bank_name', valueField: 'id' } },
    { name: 'payee', label: 'Payee', type: 'text' },
    { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'description', label: 'Description', type: 'textarea' },
  ],
  columns: [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'cheque_no', label: 'Cheque #' },
    { key: 'bank_account_name', label: 'Bank' },
    { key: 'payee', label: 'Payee' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'status', label: 'Status', type: 'badge', badgeColors: { pending: 'bg-amber-100 text-amber-700', cleared: 'bg-green-100 text-green-700', bounced: 'bg-red-100 text-red-700' } },
  ],
};

export const chequeClearanceConfig: PageConfig = {
  title: 'Cheque Clearance',
  subtitle: 'Mark cheques as cleared',
  endpoint: '/accounting/vouchers/',
  fields: [
    { name: 'cheque_no', label: 'Cheque Number', type: 'text', required: true },
    { name: 'clearance_date', label: 'Clearance Date', type: 'nepali-date', required: true },
    { name: 'remarks', label: 'Remarks', type: 'text' },
  ],
  columns: [
    { key: 'cheque_no', label: 'Cheque #' },
    { key: 'bank_account_name', label: 'Bank' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'status', label: 'Status', type: 'badge', badgeColors: { pending: 'bg-amber-100 text-amber-700', cleared: 'bg-green-100 text-green-700' } },
  ],
};

export const bankReconciliationConfig: PageConfig = {
  title: 'Bank Reconciliation',
  subtitle: 'Reconcile bank statements with book records',
  endpoint: '/accounting/bank-reconciliation/',
  fields: [
    { name: 'account', label: 'Bank Account', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'statement_date', label: 'Statement Date', type: 'nepali-date', required: true },
    { name: 'bank_balance', label: 'Bank Balance', type: 'number', required: true, prefix: 'Rs.' },
    { name: 'book_balance', label: 'Book Balance', type: 'number', required: true, prefix: 'Rs.' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  columns: [
    { key: 'account_name', label: 'Account' },
    { key: 'statement_date', label: 'Date', type: 'date' },
    { key: 'bank_balance', label: 'Bank Balance', type: 'currency', align: 'right' },
    { key: 'book_balance', label: 'Book Balance', type: 'currency', align: 'right' },
    { key: 'difference', label: 'Difference', type: 'currency', align: 'right' },
    { key: 'is_reconciled', label: 'Reconciled', render: (v: boolean) => v ? 'Yes' : 'No' },
  ],
};
