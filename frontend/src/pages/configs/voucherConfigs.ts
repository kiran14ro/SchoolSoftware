import type { PageConfig } from '../../components/GenericCRUDPage';

const ACCOUNT_OPTIONS = { endpoint: '/accounting/accounts/', labelField: 'name', valueField: 'id' };
const FISCAL_OPTIONS = { endpoint: '/school/fiscal-years/', labelField: 'name', valueField: 'id' };

/**
 * Vouchers are double-entry: the backend requires at least one debit line and
 * one credit line. The old form posted a flat {reference_no, ...} object that
 * DRF ignored/rejected. These configs build a real VoucherWriteSerializer
 * payload instead. Editing is disabled because the read serializer does not
 * return the line accounts needed to rebuild the payload.
 */
function makeVoucherConfig(type: string, title: string, subtitle: string): PageConfig {
  // 'Opening' is not a Voucher.voucher_type choice; opening balances are
  // journal vouchers in this project.
  const voucherType = type === 'Opening' ? 'Journal' : type;
  return {
    title, subtitle,
    endpoint: '/accounting/vouchers/',
    noEdit: true,
    noDelete: true,
    defaultParams: { voucher_type: voucherType },
    fields: [
      { name: 'date', adField: 'date', label: 'Date', type: 'nepali-date', required: true },
      { name: 'fiscal_year', label: 'Fiscal Year', type: 'search-dropdown', apiOptions: FISCAL_OPTIONS },
      { name: 'ref_no', label: 'Reference No', type: 'text' },
      { name: 'description', label: 'Description', type: 'textarea', required: true },
      { name: 'debit_account', label: 'Debit Account', type: 'search-dropdown', required: true, apiOptions: ACCOUNT_OPTIONS },
      { name: 'credit_account', label: 'Credit Account', type: 'search-dropdown', required: true, apiOptions: ACCOUNT_OPTIONS },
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

export const paymentVoucherConfig = makeVoucherConfig('Payment', 'Payment Voucher', 'Record payment disbursements');
export const receiptVoucherConfig = makeVoucherConfig('Receipt', 'Receipt Voucher', 'Record receipt of payments');
export const journalVoucherConfig = makeVoucherConfig('Journal', 'Journal Voucher', 'Record general journal entries');
export const contraVoucherConfig = makeVoucherConfig('Contra', 'Contra Voucher', 'Record contra entries');
export const openingVoucherConfig = makeVoucherConfig('Opening', 'Opening Voucher', 'Record opening balances');
