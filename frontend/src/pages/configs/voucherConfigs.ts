import type { PageConfig } from '../../components/GenericCRUDPage';

const VOUCHER_TYPES = [
  { label: 'Payment Voucher', value: 'Payment' },
  { label: 'Receipt Voucher', value: 'Receipt' },
  { label: 'Journal Voucher', value: 'Journal' },
  { label: 'Contra Voucher', value: 'Contra' },
  { label: 'Opening Voucher', value: 'Opening' },
];

function makeVoucherConfig(type: string, title: string, subtitle: string): PageConfig {
  return {
    title, subtitle,
    endpoint: '/accounting/vouchers/',
    fields: [
      { name: 'date', label: 'Date', type: 'nepali-date', required: true },
      { name: 'reference_no', label: 'Reference No', type: 'text' },
      { name: 'description', label: 'Description', type: 'textarea', required: true },
    ],
    columns: [
      { key: 'voucher_no', label: 'Voucher #' },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'description', label: 'Description' },
      { key: 'total_debit', label: 'Amount', type: 'currency', align: 'right' },
      { key: 'status', label: 'Status', type: 'badge', badgeColors: { draft: 'bg-gray-100 text-gray-700', posted: 'bg-green-100 text-green-700' } },
    ],
    filters: [{ name: 'voucher_type', label: 'Type', type: 'dropdown', options: VOUCHER_TYPES }],
  };
}

export const paymentVoucherConfig = makeVoucherConfig('Payment', 'Payment Voucher', 'Record payment disbursements');
export const receiptVoucherConfig = makeVoucherConfig('Receipt', 'Receipt Voucher', 'Record receipt of payments');
export const journalVoucherConfig = makeVoucherConfig('Journal', 'Journal Voucher', 'Record general journal entries');
export const contraVoucherConfig = makeVoucherConfig('Contra', 'Contra Voucher', 'Record contra entries');
export const openingVoucherConfig = makeVoucherConfig('Opening', 'Opening Voucher', 'Record opening balances');
