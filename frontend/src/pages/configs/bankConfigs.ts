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
  defaultParams: { voucher_type: 'Contra' },
  noEdit: true,
  noDelete: true,
  fields: [
    { name: 'date', adField: 'date', label: 'Date', type: 'nepali-date', required: true },
    { name: 'debit_account', label: 'From (Cash)', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'credit_account', label: 'To (Bank)', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0.01, prefix: 'Rs.' },
    { name: 'ref_no', label: 'Reference', type: 'text' },
    { name: 'description', label: 'Description', type: 'textarea' },
  ],
  buildPayload: (f) => {
    if (!f.debit_account || !f.credit_account) throw new Error('Select both accounts');
    if (String(f.debit_account) === String(f.credit_account)) throw new Error('Accounts must be different');
    const amount = Number(f.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter an amount greater than zero');
    return {
      date: f.date, date_bs: f.date_bs || '', voucher_type: 'Contra',
      ref_no: f.ref_no || '', description: f.description || '',
      items: [
        { account: Number(f.debit_account), debit: amount, credit: 0 },
        { account: Number(f.credit_account), debit: 0, credit: amount },
      ],
    };
  },
  columns: [
    { key: 'voucher_no', label: 'Voucher #' },
    { key: 'date', label: 'Date', type: 'nepali-date' },
    { key: 'description', label: 'Description' },
    { key: 'total_amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'ref_no', label: 'Reference' },
  ],
};

export const bankDepositConfig: PageConfig = {
  title: 'Bank Deposit',
  subtitle: 'Deposit cash into bank accounts',
  endpoint: '/accounting/vouchers/',
  defaultParams: { voucher_type: 'Contra' },
  noEdit: true,
  noDelete: true,
  fields: [
    { name: 'date', adField: 'date', label: 'Date', type: 'nepali-date', required: true },
    { name: 'debit_account', label: 'Bank Account (Dr)', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'credit_account', label: 'Cash Account (Cr)', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0.01, prefix: 'Rs.' },
    { name: 'ref_no', label: 'Reference', type: 'text' },
    { name: 'description', label: 'Description', type: 'textarea' },
  ],
  buildPayload: (f) => {
    if (!f.debit_account || !f.credit_account) throw new Error('Select both accounts');
    if (String(f.debit_account) === String(f.credit_account)) throw new Error('Accounts must be different');
    const amount = Number(f.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter an amount greater than zero');
    return {
      date: f.date, date_bs: f.date_bs || '', voucher_type: 'Contra',
      ref_no: f.ref_no || '', description: f.description || '',
      items: [
        { account: Number(f.debit_account), debit: amount, credit: 0 },
        { account: Number(f.credit_account), debit: 0, credit: amount },
      ],
    };
  },
  columns: [
    { key: 'voucher_no', label: 'Voucher #' },
    { key: 'date', label: 'Date', type: 'nepali-date' },
    { key: 'description', label: 'Description' },
    { key: 'total_amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'ref_no', label: 'Reference' },
  ],
};

export const withdrawConfig: PageConfig = {
  title: 'Withdraw',
  subtitle: 'Withdraw cash from bank accounts',
  endpoint: '/accounting/vouchers/',
  defaultParams: { voucher_type: 'Contra' },
  noEdit: true,
  noDelete: true,
  fields: [
    { name: 'date', adField: 'date', label: 'Date', type: 'nepali-date', required: true },
    { name: 'debit_account', label: 'Cash Account (Dr)', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'credit_account', label: 'Bank Account (Cr)', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0.01, prefix: 'Rs.' },
    { name: 'ref_no', label: 'Reference', type: 'text' },
    { name: 'description', label: 'Description', type: 'textarea' },
  ],
  buildPayload: (f) => {
    if (!f.debit_account || !f.credit_account) throw new Error('Select both accounts');
    if (String(f.debit_account) === String(f.credit_account)) throw new Error('Accounts must be different');
    const amount = Number(f.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter an amount greater than zero');
    return {
      date: f.date, date_bs: f.date_bs || '', voucher_type: 'Contra',
      ref_no: f.ref_no || '', description: f.description || '',
      items: [
        { account: Number(f.debit_account), debit: amount, credit: 0 },
        { account: Number(f.credit_account), debit: 0, credit: amount },
      ],
    };
  },
  columns: [
    { key: 'voucher_no', label: 'Voucher #' },
    { key: 'date', label: 'Date', type: 'nepali-date' },
    { key: 'description', label: 'Description' },
    { key: 'total_amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'ref_no', label: 'Reference' },
  ],
};

export const chequeEntryConfig: PageConfig = {
  title: 'Cheque Entry',
  subtitle: 'Record cheque transactions',
  endpoint: '/accounting/vouchers/',
  defaultParams: { voucher_type: 'Payment' },
  noEdit: true,
  noDelete: true,
  fields: [
    { name: 'date', adField: 'date', label: 'Date', type: 'nepali-date', required: true },
    { name: 'debit_account', label: 'Bank Account (Dr)', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'credit_account', label: 'Payee Account (Cr)', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0.01, prefix: 'Rs.' },
    { name: 'ref_no', label: 'Reference', type: 'text' },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'cheque_no', label: 'Cheque Number', type: 'text', required: true },
    { name: 'payee', label: 'Payee', type: 'text' },
  ],
  buildPayload: (f) => {
    if (!f.debit_account || !f.credit_account) throw new Error('Select both accounts');
    if (String(f.debit_account) === String(f.credit_account)) throw new Error('Accounts must be different');
    const amount = Number(f.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter an amount greater than zero');
    return {
      date: f.date, date_bs: f.date_bs || '', voucher_type: 'Payment',
      items: [
        { account: Number(f.debit_account), debit: amount, credit: 0 },
        { account: Number(f.credit_account), debit: 0, credit: amount },
      ],
      ref_no: f.cheque_no || f.ref_no || '',
      description: f.payee ? `${f.description || ''} — ${f.payee}` : (f.description || ''),
    };
  },
  columns: [
    { key: 'voucher_no', label: 'Voucher #' },
    { key: 'date', label: 'Date', type: 'nepali-date' },
    { key: 'description', label: 'Description' },
    { key: 'total_amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'ref_no', label: 'Reference' },
  ],
};

export const chequeClearanceConfig: PageConfig = {
  title: 'Cheque Clearance',
  subtitle: 'View cheque-related vouchers (clearing is done by posting a voucher)',
  endpoint: '/accounting/vouchers/',
  readOnly: true,
  fields: [],
  columns: [
    { key: 'voucher_no', label: 'Voucher #' },
    { key: 'ref_no', label: 'Cheque #' },
    { key: 'date', label: 'Date', type: 'nepali-date' },
    { key: 'description', label: 'Description' },
    { key: 'total_amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'status', label: 'Status', type: 'badge' },
  ],
};

export const bankReconciliationConfig: PageConfig = {
  title: 'Bank Reconciliation',
  subtitle: 'Reconcile bank statements with book records',
  endpoint: '/accounting/bank-reconciliation/',
  fields: [
    { name: 'account', label: 'Bank Account', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'statement_date', adField: 'statement_date', label: 'Statement Date', type: 'nepali-date', required: true },
    { name: 'bank_balance', label: 'Bank Balance', type: 'number', required: true, prefix: 'Rs.' },
    { name: 'book_balance', label: 'Book Balance', type: 'number', required: true, prefix: 'Rs.' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ],
  columns: [
    { key: 'account_name', label: 'Account' },
    { key: 'statement_date', label: 'Date', type: 'nepali-date' },
    { key: 'bank_balance', label: 'Bank Balance', type: 'currency', align: 'right' },
    { key: 'book_balance', label: 'Book Balance', type: 'currency', align: 'right' },
    { key: 'difference', label: 'Difference', type: 'currency', align: 'right' },
    { key: 'is_reconciled', label: 'Reconciled', render: (v: boolean) => v ? 'Yes' : 'No' },
  ],
};
