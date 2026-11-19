import type { PageConfig } from '../../components/GenericCRUDPage';

const ACCOUNT_TYPES = [
  { label: 'Asset', value: 'Asset' },
  { label: 'Liability', value: 'Liability' },
  { label: 'Income', value: 'Income' },
  { label: 'Expense', value: 'Expense' },
  { label: 'Equity', value: 'Equity' },
];

const VOUCHER_TYPES = [
  { label: 'Payment Voucher', value: 'Payment' },
  { label: 'Receipt Voucher', value: 'Receipt' },
  { label: 'Journal Voucher', value: 'Journal' },
  { label: 'Contra Voucher', value: 'Contra' },
  { label: 'Opening Voucher', value: 'Opening' },
];

export const chartOfAccountsConfig: PageConfig = {
  title: 'Chart of Accounts',
  subtitle: 'Manage chart of accounts and ledger groups',
  endpoint: '/accounting/accounts/',
  fields: [
    { name: 'name', label: 'Account Name', type: 'text', required: true },
    { name: 'code', label: 'Code', type: 'text', required: true },
    { name: 'account_type', label: 'Type', type: 'dropdown', required: true, options: ACCOUNT_TYPES },
    { name: 'parent', label: 'Parent Account', type: 'search-dropdown', apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'opening_balance', label: 'Opening Balance', type: 'number', min: 0, prefix: 'Rs.' },
    { name: 'is_group', label: 'Group Account', type: 'checkbox' },
    { name: 'is_active', label: 'Active', type: 'checkbox', defaultValue: true },
    { name: 'description', label: 'Description', type: 'textarea' },
  ],
  columns: [
    { key: 'code', label: 'Code' },
    { key: 'name', label: 'Name' },
    { key: 'account_type', label: 'Type', type: 'badge', badgeColors: { Asset: 'bg-blue-100 text-blue-700', Liability: 'bg-rose-100 text-rose-700', Income: 'bg-green-100 text-green-700', Expense: 'bg-amber-100 text-amber-700', Equity: 'bg-purple-100 text-purple-700' } },
    { key: 'parent_name', label: 'Parent' },
    { key: 'is_group', label: 'Group', render: (v: boolean) => v ? 'Group' : 'Ledger' },
    { key: 'is_active', label: 'Status', type: 'status' },
  ],
};

export const journalEntryConfigPage: PageConfig = {
  title: 'Journal Entries',
  subtitle: 'Record accounting journal entries',
  endpoint: '/accounting/vouchers/',
  fields: [
    { name: 'voucher_type', label: 'Entry Type', type: 'dropdown', required: true, options: VOUCHER_TYPES },
    { name: 'date', label: 'Date', type: 'nepali-date', required: true },
    { name: 'reference_no', label: 'Reference No', type: 'text' },
    { name: 'description', label: 'Description', type: 'textarea', required: true },
  ],
  columns: [
    { key: 'voucher_no', label: 'Entry #' },
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'voucher_type', label: 'Type', type: 'badge', badgeColors: { Payment: 'bg-rose-100 text-rose-700', Receipt: 'bg-green-100 text-green-700', Journal: 'bg-blue-100 text-blue-700', Contra: 'bg-purple-100 text-purple-700' } },
    { key: 'description', label: 'Description' },
    { key: 'total_debit', label: 'Debit', type: 'currency', align: 'right' },
    { key: 'total_credit', label: 'Credit', type: 'currency', align: 'right' },
    { key: 'status', label: 'Status', type: 'badge', badgeColors: { draft: 'bg-gray-100 text-gray-700', posted: 'bg-green-100 text-green-700' } },
  ],
  filters: [{ name: 'voucher_type', label: 'Type', type: 'dropdown', options: VOUCHER_TYPES }],
};

export const ledgerConfig: PageConfig = {
  title: 'Ledger',
  subtitle: 'View account ledger balances',
  endpoint: '/accounting/ledger/',
  fields: [],
  columns: [
    { key: 'account_code', label: 'Code' },
    { key: 'account_name', label: 'Account' },
    { key: 'opening_balance', label: 'Opening', type: 'currency', align: 'right' },
    { key: 'total_debit', label: 'Debit', type: 'currency', align: 'right' },
    { key: 'total_credit', label: 'Credit', type: 'currency', align: 'right' },
    { key: 'closing_balance', label: 'Closing', type: 'currency', align: 'right' },
  ],
  filters: [{ name: 'fiscal_year', label: 'Fiscal Year', type: 'search-dropdown', apiOptions: { endpoint: '/school/fiscal-years/', labelField: 'name', valueField: 'id' } }],
};

export const cashBookConfig: PageConfig = {
  title: 'Cash Book',
  subtitle: 'View cash transactions',
  endpoint: '/accounting/ledger/',
  fields: [],
  columns: [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'voucher_no', label: 'Voucher #' },
    { key: 'description', label: 'Description' },
    { key: 'debit', label: 'Debit', type: 'currency', align: 'right' },
    { key: 'credit', label: 'Credit', type: 'currency', align: 'right' },
    { key: 'balance', label: 'Balance', type: 'currency', align: 'right' },
  ],
  filters: [{ name: 'fiscal_year', label: 'Fiscal Year', type: 'search-dropdown', apiOptions: { endpoint: '/school/fiscal-years/', labelField: 'name', valueField: 'id' } }],
};

export const bankBookConfig: PageConfig = {
  title: 'Bank Book',
  subtitle: 'View bank transactions',
  endpoint: '/accounting/ledger/',
  fields: [],
  columns: [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'voucher_no', label: 'Voucher #' },
    { key: 'description', label: 'Description' },
    { key: 'debit', label: 'Debit', type: 'currency', align: 'right' },
    { key: 'credit', label: 'Credit', type: 'currency', align: 'right' },
    { key: 'balance', label: 'Balance', type: 'currency', align: 'right' },
  ],
};

export const generalLedgerConfig: PageConfig = {
  title: 'General Ledger',
  subtitle: 'View all ledger entries',
  endpoint: '/accounting/ledger/',
  fields: [],
  columns: [
    { key: 'account_code', label: 'Code' },
    { key: 'account_name', label: 'Account' },
    { key: 'total_debit', label: 'Debit', type: 'currency', align: 'right' },
    { key: 'total_credit', label: 'Credit', type: 'currency', align: 'right' },
    { key: 'closing_balance', label: 'Balance', type: 'currency', align: 'right' },
  ],
};

export const trialBalanceConfig: PageConfig = {
  title: 'Trial Balance',
  subtitle: 'View trial balance report',
  endpoint: '/accounting/reports/trial-balance/',
  fields: [],
  columns: [
    { key: 'account_code', label: 'Code' },
    { key: 'account_name', label: 'Account' },
    { key: 'debit', label: 'Debit', type: 'currency', align: 'right' },
    { key: 'credit', label: 'Credit', type: 'currency', align: 'right' },
  ],
};

export const openingBalanceConfig: PageConfig = {
  title: 'Opening Balance',
  subtitle: 'Set opening balances for accounts',
  endpoint: '/accounting/accounts/',
  fields: [
    { name: 'account', label: 'Account', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'opening_balance', label: 'Opening Balance', type: 'number', required: true, prefix: 'Rs.' },
    { name: 'fiscal_year', label: 'Fiscal Year', type: 'search-dropdown', apiOptions: { endpoint: '/school/fiscal-years/', labelField: 'name', valueField: 'id' } },
  ],
  columns: [
    { key: 'code', label: 'Code' },
    { key: 'name', label: 'Account' },
    { key: 'opening_balance', label: 'Opening Balance', type: 'currency', align: 'right' },
    { key: 'account_type', label: 'Type' },
  ],
};

export const closingBalanceConfig: PageConfig = {
  title: 'Closing Balance',
  subtitle: 'View closing balances for accounts',
  endpoint: '/accounting/ledger/',
  fields: [],
  columns: [
    { key: 'account_code', label: 'Code' },
    { key: 'account_name', label: 'Account' },
    { key: 'closing_balance', label: 'Closing Balance', type: 'currency', align: 'right' },
    { key: 'account_type', label: 'Type' },
  ],
};

export const contraEntryConfig: PageConfig = {
  title: 'Contra Entry',
  subtitle: 'Record contra entries between cash and bank',
  endpoint: '/accounting/vouchers/',
  fields: [
    { name: 'date', label: 'Date', type: 'nepali-date', required: true },
    { name: 'from_account', label: 'From Account', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'to_account', label: 'To Account', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'description', label: 'Description', type: 'textarea' },
  ],
  columns: [
    { key: 'voucher_no', label: 'Voucher #' },
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'description', label: 'Description' },
    { key: 'total_debit', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'status', label: 'Status', type: 'badge', badgeColors: { draft: 'bg-gray-100 text-gray-700', posted: 'bg-green-100 text-green-700' } },
  ],
};

export const debitNoteConfig: PageConfig = {
  title: 'Debit Note',
  subtitle: 'Record debit notes',
  endpoint: '/accounting/vouchers/',
  fields: [
    { name: 'date', label: 'Date', type: 'nepali-date', required: true },
    { name: 'account', label: 'Account', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'description', label: 'Description', type: 'textarea' },
  ],
  columns: [
    { key: 'voucher_no', label: 'Note #' },
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'description', label: 'Description' },
    { key: 'total_debit', label: 'Amount', type: 'currency', align: 'right' },
  ],
};

export const creditNoteConfig: PageConfig = {
  title: 'Credit Note',
  subtitle: 'Record credit notes',
  endpoint: '/accounting/vouchers/',
  fields: [
    { name: 'date', label: 'Date', type: 'nepali-date', required: true },
    { name: 'account', label: 'Account', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'description', label: 'Description', type: 'textarea' },
  ],
  columns: [
    { key: 'voucher_no', label: 'Note #' },
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'description', label: 'Description' },
    { key: 'total_credit', label: 'Amount', type: 'currency', align: 'right' },
  ],
};
