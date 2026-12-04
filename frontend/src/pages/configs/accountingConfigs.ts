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
  noEdit: true,
  noDelete: true,
  fields: [
    { name: 'voucher_type', label: 'Entry Type', type: 'dropdown', required: true, options: VOUCHER_TYPES },
    { name: 'date', adField: 'date', label: 'Date', type: 'nepali-date', required: true },
    { name: 'ref_no', label: 'Reference No', type: 'text' },
    { name: 'description', label: 'Description', type: 'textarea', required: true },
    { name: 'debit_account', label: 'Debit Account', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'credit_account', label: 'Credit Account', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
    { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0.01, prefix: 'Rs.' },
  ],
  buildPayload: (f) => {
    if (!f.debit_account || !f.credit_account) throw new Error('Select both a debit and a credit account');
    if (String(f.debit_account) === String(f.credit_account)) throw new Error('Debit and credit accounts must be different');
    const amount = Number(f.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter an amount greater than zero');
    return {
      date: f.date, date_bs: f.date_bs || '',
      voucher_type: f.voucher_type === 'Opening' ? 'Journal' : f.voucher_type,
      ref_no: f.ref_no || '', description: f.description,
      items: [
        { account: Number(f.debit_account), debit: amount, credit: 0 },
        { account: Number(f.credit_account), debit: 0, credit: amount },
      ],
    };
  },
  columns: [
    { key: 'voucher_no', label: 'Entry #' },
    { key: 'date', label: 'Date', type: 'nepali-date' },
    { key: 'voucher_type', label: 'Type', type: 'badge', badgeColors: { Payment: 'bg-rose-100 text-rose-700', Receipt: 'bg-green-100 text-green-700', Journal: 'bg-blue-100 text-blue-700', Contra: 'bg-purple-100 text-purple-700' } },
    { key: 'description', label: 'Description' },
    { key: 'total_debit', label: 'Debit', type: 'currency', align: 'right' },
    { key: 'total_credit', label: 'Credit', type: 'currency', align: 'right' },
    { key: 'status', label: 'Status', type: 'badge', badgeColors: { Draft: 'bg-gray-100 text-gray-700', Posted: 'bg-green-100 text-green-700', Cancelled: 'bg-rose-100 text-rose-700' } },
  ],
  filters: [{ name: 'voucher_type', label: 'Type', type: 'dropdown', options: VOUCHER_TYPES }],
};

export const ledgerConfig: PageConfig = {
  readOnly: true,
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
  readOnly: true,
  title: 'Cash Book',
  subtitle: 'View cash transactions',
  // /accounting/ledger/ is an account summary, not a cash book. The dedicated
  // report returns dated voucher rows with running balance under `rows`.
  endpoint: '/accounting/reports/cash-book/',
  responseKey: 'rows',
  fields: [],
  columns: [
    { key: 'date', label: 'Date', type: 'nepali-date' },
    { key: 'voucher_no', label: 'Voucher #' },
    { key: 'voucher_type', label: 'Type' },
    { key: 'description', label: 'Description' },
    { key: 'account_name', label: 'Account' },
    { key: 'cash_in', label: 'Cash In', type: 'currency', align: 'right' },
    { key: 'cash_out', label: 'Cash Out', type: 'currency', align: 'right' },
    { key: 'running_balance', label: 'Balance', type: 'currency', align: 'right' },
  ],
  filters: [{ name: 'fiscal_year', label: 'Fiscal Year', type: 'search-dropdown', apiOptions: { endpoint: '/school/fiscal-years/', labelField: 'name', valueField: 'id' } }],
};

export const bankBookConfig: PageConfig = {
  readOnly: true,
  title: 'Bank Book',
  subtitle: 'View bank transactions',
  endpoint: '/accounting/reports/bank-book/',
  responseKey: 'rows',
  fields: [],
  columns: [
    { key: 'date', label: 'Date', type: 'nepali-date' },
    { key: 'voucher_no', label: 'Voucher #' },
    { key: 'voucher_type', label: 'Type' },
    { key: 'description', label: 'Description' },
    { key: 'account_name', label: 'Account' },
    { key: 'bank_in', label: 'Bank In', type: 'currency', align: 'right' },
    { key: 'bank_out', label: 'Bank Out', type: 'currency', align: 'right' },
    { key: 'running_balance', label: 'Balance', type: 'currency', align: 'right' },
  ],
  filters: [{ name: 'fiscal_year', label: 'Fiscal Year', type: 'search-dropdown', apiOptions: { endpoint: '/school/fiscal-years/', labelField: 'name', valueField: 'id' } }],
};

export const generalLedgerConfig: PageConfig = {
  readOnly: true,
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
  readOnly: true,
  title: 'Trial Balance',
  subtitle: 'View trial balance report',
  endpoint: '/accounting/reports/trial-balance/',
  // This report returns { accounts: [...], totals: {...} }, not { results }.
  responseKey: 'accounts',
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
  noEdit: true,
  noDelete: true,
  saveMethod: 'patch',
  saveEndpointBuilder: (f) => `/accounting/accounts/${f.account}/`,
  buildPayload: (f) => ({ opening_balance: Number(f.opening_balance) }),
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
  readOnly: true,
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

// Vouchers are double-entry. The previous flat {from_account, to_account,
// amount} payloads were rejected by VoucherWriteSerializer (needs `items`),
// and the lists showed every voucher type instead of just this one. Reuse the
// same buildPayload / defaultParams pattern as voucherConfigs.ts.
function makeNoteConfig(voucherType: 'Contra' | 'Debit Note' | 'Credit Note', title: string, subtitle: string): PageConfig {
  return {
    title, subtitle,
    endpoint: '/accounting/vouchers/',
    noEdit: true,
    noDelete: true,
    defaultParams: { voucher_type: voucherType },
    fields: [
      { name: 'date', adField: 'date', label: 'Date', type: 'nepali-date', required: true },
      { name: 'fiscal_year', label: 'Fiscal Year', type: 'search-dropdown', apiOptions: { endpoint: '/school/fiscal-years/', labelField: 'name', valueField: 'id' } },
      { name: 'ref_no', label: 'Reference No', type: 'text' },
      { name: 'description', label: 'Description', type: 'textarea', required: true },
      { name: 'debit_account', label: 'Debit Account', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
      { name: 'credit_account', label: 'Credit Account', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' } },
      { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0.01, prefix: 'Rs.' },
    ],
    buildPayload: (f) => {
      const amount = Number(f.amount);
      if (!f.debit_account || !f.credit_account) throw new Error('Select both a debit and a credit account');
      if (String(f.debit_account) === String(f.credit_account)) throw new Error('Debit and credit accounts must be different');
      if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter an amount greater than zero');
      return {
        date: f.date,
        date_bs: f.date_bs || '',
        voucher_type: voucherType,
        fiscal_year: f.fiscal_year || undefined,
        ref_no: f.ref_no || '',
        description: f.description,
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
      { key: 'status', label: 'Status', type: 'badge', badgeColors: { Draft: 'bg-gray-100 text-gray-700', Posted: 'bg-green-100 text-green-700', Cancelled: 'bg-rose-100 text-rose-700' } },
    ],
  };
}

export const contraEntryConfig = makeNoteConfig('Contra', 'Contra Entry', 'Record contra entries between cash and bank');
export const debitNoteConfig = makeNoteConfig('Debit Note', 'Debit Note', 'Record debit notes');
export const creditNoteConfig = makeNoteConfig('Credit Note', 'Credit Note', 'Record credit notes');
