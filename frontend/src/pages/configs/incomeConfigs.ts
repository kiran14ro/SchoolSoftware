import type { PageConfig } from '../../components/GenericCRUDPage';

const PAYMENT_METHODS = [
  { label: 'Cash', value: 'Cash' },
  { label: 'Bank', value: 'Bank' },
  { label: 'Cheque', value: 'Cheque' },
  { label: 'Online Transfer', value: 'Online Transfer' },
  { label: 'QR', value: 'QR' },
  { label: 'Mobile Banking', value: 'Mobile Banking' },
  { label: 'Card', value: 'Card' },
  { label: 'eSewa', value: 'eSewa' },
  { label: 'Khalti', value: 'Khalti' },
  { label: 'IME Pay', value: 'IME Pay' },
  { label: 'Other', value: 'Other' },
];

const SOURCE_TYPES = [
  { label: 'Student', value: 'Student' },
  { label: 'Parent', value: 'Parent' },
  { label: 'Government', value: 'Government' },
  { label: 'Organization', value: 'Organization' },
  { label: 'Donor', value: 'Donor' },
  { label: 'Sponsor', value: 'Sponsor' },
  { label: 'Bank', value: 'Bank' },
  { label: 'Tenant', value: 'Tenant' },
  { label: 'Customer', value: 'Customer' },
  { label: 'Other', value: 'Other' },
];

const STATUS_OPTIONS = [
  { label: 'Draft', value: 'Draft' },
  { label: 'Pending', value: 'Pending' },
  { label: 'Approved', value: 'Approved' },
  { label: 'Posted', value: 'Posted' },
  { label: 'Cancelled', value: 'Cancelled' },
  { label: 'Reversed', value: 'Reversed' },
];

const STATUS_BADGES: Record<string, string> = {
  Draft: 'bg-gray-100 text-gray-600',
  Pending: 'bg-amber-100 text-amber-700',
  Approved: 'bg-blue-100 text-blue-700',
  Posted: 'bg-emerald-100 text-emerald-700',
  Cancelled: 'bg-rose-100 text-rose-700',
  Reversed: 'bg-purple-100 text-purple-700',
};

const CATEGORY_OPTIONS = { endpoint: '/income/categories/', labelField: 'name', valueField: 'id' };

const incomeColumns = [
  { key: 'income_no', label: 'Receipt No' },
  { key: 'date_bs', label: 'Date (BS)' },
  { key: 'category_name', label: 'Category' },
  { key: 'title', label: 'Title' },
  { key: 'payer_name', label: 'Received From' },
  { key: 'payment_method', label: 'Method' },
  { key: 'total_amount', label: 'Amount', type: 'currency' as const, align: 'right' as const },
  { key: 'status', label: 'Status', type: 'badge' as const, badgeColors: STATUS_BADGES },
];

function makeIncomeConfig(title: string, subtitle: string, opts?: { defaultParams?: Record<string, any>; readOnly?: boolean }): PageConfig {
  return {
    title, subtitle,
    cute: true,
    defaultParams: opts?.defaultParams,
    readOnly: opts?.readOnly,
    endpoint: '/income/transactions/',
    searchFields: ['income_no', 'title', 'payer_name', 'source_name', 'reference_number'],
    fields: [
      { name: 'date_bs', label: 'Date', type: 'nepali-date', required: true, adField: 'date' },
      { name: 'category', label: 'Category', type: 'search-dropdown', required: true, apiOptions: CATEGORY_OPTIONS },
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'amount', label: 'Amount (Rs.)', type: 'number', required: true, min: 0, prefix: 'Rs.' },
      { name: 'payment_method', label: 'Payment Method', type: 'dropdown', options: PAYMENT_METHODS, defaultValue: 'Cash' },
      { name: 'source_type', label: 'Source Type', type: 'dropdown', options: SOURCE_TYPES, defaultValue: 'Other' },
      { name: 'source_name', label: 'Source Name', type: 'text' },
      { name: 'payer_name', label: 'Received From', type: 'text' },
      { name: 'contact_number', label: 'Contact Number', type: 'text' },
      { name: 'reference_number', label: 'Reference No', type: 'text' },
      { name: 'remarks', label: 'Remarks', type: 'textarea' },
    ],
    columns: incomeColumns,
    filters: [
      { name: 'category', label: 'Category', type: 'search-dropdown', apiOptions: CATEGORY_OPTIONS },
      { name: 'status', label: 'Status', type: 'dropdown', options: STATUS_OPTIONS },
      { name: 'payment_method', label: 'Payment Method', type: 'dropdown', options: PAYMENT_METHODS },
    ],
  };
}

// Keep in sync with Income.SOURCE_TYPE_CHOICES in backend/apps/income/models.py.
const DONATION_SOURCE_TYPES = [
  { label: '🤝 Donor', value: 'Donor' },
  { label: '👨‍👩‍👧 Parent', value: 'Parent' },
  { label: '🏢 Organization', value: 'Organization' },
  { label: '🎗️ Sponsor', value: 'Sponsor' },
  { label: '🏛️ Government', value: 'Government' },
  { label: '🎓 Student', value: 'Student' },
  { label: '🏦 Bank', value: 'Bank' },
  { label: '🏠 Tenant', value: 'Tenant' },
  { label: '🧾 Customer', value: 'Customer' },
  { label: 'Other', value: 'Other' },
];

export const donationConfig: PageConfig = {
  title: 'Donations',
  subtitle: 'Track every generous donation your school receives 💝',
  icon: '🎁',
  gradient: 'from-rose-400 via-sky-500 to-indigo-500',
  cute: true,
  endpoint: '/income/transactions/',
  searchFields: ['income_no', 'title', 'payer_name', 'source_name', 'reference_number'],
  fields: [
    { name: 'date_bs', label: 'Date', type: 'nepali-date', required: true, adField: 'date' },
    { name: 'category', label: 'Donation Category', type: 'search-dropdown', required: true, apiOptions: CATEGORY_OPTIONS },
    { name: 'source_type', label: 'Donor Type', type: 'dropdown', options: DONATION_SOURCE_TYPES, defaultValue: 'Donor' },
    { name: 'source_name', label: 'Donor Name', type: 'text', required: true, placeholder: 'e.g. Mr. Hari Sharma' },
    { name: 'title', label: 'Purpose / Donation For', type: 'text', required: true, placeholder: 'e.g. Library books, scholarship fund...' },
    { name: 'amount', label: 'Donation Amount (Rs.)', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'payment_method', label: 'Payment Method', type: 'dropdown', options: PAYMENT_METHODS, defaultValue: 'Cash' },
    { name: 'payer_name', label: 'Received From', type: 'text' },
    { name: 'contact_number', label: 'Contact Number', type: 'text' },
    { name: 'address', label: 'Address', type: 'text' },
    { name: 'reference_number', label: 'Reference No', type: 'text' },
    { name: 'remarks', label: 'Remarks / Note', type: 'textarea' },
  ],
  columns: [
    { key: 'income_no', label: 'Receipt No' },
    { key: 'date_bs', label: 'Date (BS)' },
    { key: 'source_name', label: 'Donor' },
    { key: 'source_type', label: 'Donor Type', type: 'badge', badgeColors: {
      Donor: 'bg-rose-100 text-rose-700',
      Parent: 'bg-emerald-100 text-emerald-700',
      Organization: 'bg-violet-100 text-violet-700',
      Sponsor: 'bg-amber-100 text-amber-700',
      Government: 'bg-blue-100 text-blue-700',
      Student: 'bg-sky-100 text-sky-700',
      Bank: 'bg-indigo-100 text-indigo-700',
      Tenant: 'bg-teal-100 text-teal-700',
      Customer: 'bg-cyan-100 text-cyan-700',
      Other: 'bg-gray-100 text-gray-600',
    } },
    { key: 'title', label: 'Purpose' },
    { key: 'payment_method', label: 'Method' },
    { key: 'total_amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'status', label: 'Status', type: 'badge', badgeColors: STATUS_BADGES },
  ],
  filters: [
    { name: 'source_type', label: 'Donor Type', type: 'dropdown', options: DONATION_SOURCE_TYPES },
    { name: 'status', label: 'Status', type: 'dropdown', options: STATUS_OPTIONS },
    { name: 'payment_method', label: 'Payment Method', type: 'dropdown', options: PAYMENT_METHODS },
  ],
};

export const otherIncomeConfig = makeIncomeConfig('Other Income', 'Auto-posted miscellaneous income from system collections — no manual entry needed', { readOnly: true });

export const admissionIncomeConfig = makeIncomeConfig('Admission Income', 'Auto-posted from fee collection when students pay admission fees — no manual entry needed', { defaultParams: { category__code: ['ADMISSION_FEE', 'APPLICATION_FEE', 'REGISTRATION_FEE', 'SALE_FORMS'] }, readOnly: true });
export const transportIncomeConfig: PageConfig = {
  title: 'Transport Income',
  subtitle: 'Auto-posted transport fee collections — no manual entry needed',
  icon: '🚌',
  gradient: 'from-cyan-500 via-sky-500 to-blue-600',
  cute: true,
  readOnly: true,
  endpoint: '/income/transactions/',
  defaultParams: { category__code: 'TRANSPORT_FEE' },
  searchFields: ['income_no', 'title', 'payer_name', 'source_name', 'student_name', 'reference_number'],
  fields: [
    { name: 'date_bs', label: 'Date', type: 'nepali-date', required: true, adField: 'date' },
    { name: 'source_type', label: 'Source Type', type: 'dropdown', options: SOURCE_TYPES, defaultValue: 'Student' },
    { name: 'source_name', label: 'Student / Source Name', type: 'text', required: true, placeholder: 'e.g. Ramesh Thapa' },
    { name: 'title', label: 'Purpose / Route', type: 'text', required: true, placeholder: 'e.g. Monthly transport fee, Kalimati route' },
    { name: 'amount', label: 'Amount (Rs.)', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'payment_method', label: 'Payment Method', type: 'dropdown', options: PAYMENT_METHODS, defaultValue: 'Cash' },
    { name: 'payer_name', label: 'Received From', type: 'text' },
    { name: 'contact_number', label: 'Contact Number', type: 'text' },
    { name: 'reference_number', label: 'Reference No', type: 'text' },
    { name: 'remarks', label: 'Remarks', type: 'textarea' },
  ],
  columns: [
    { key: 'income_no', label: '🧾 Receipt' },
    { key: 'date_bs', label: '📅 Date' },
    { key: 'student_name', label: '👤 Student' },
    { key: 'class_name', label: '🎓 Class' },
    { key: 'title', label: '📝 Purpose / Route' },
    { key: 'payment_method', label: '💳 Method' },
    { key: 'total_amount', label: '💰 Amount', type: 'currency', align: 'right' },
    { key: 'status', label: '⭐ Status', type: 'badge', badgeColors: STATUS_BADGES },
  ],
  filters: [
    { name: 'status', label: 'Status', type: 'dropdown', options: STATUS_OPTIONS },
    { name: 'payment_method', label: 'Payment Method', type: 'dropdown', options: PAYMENT_METHODS },
  ],
};
export const hostelIncomeConfig: PageConfig = {
  title: 'Hostel Income',
  subtitle: 'Auto-posted hostel fee collections — no manual entry needed',
  icon: '🏠',
  gradient: 'from-violet-500 via-purple-500 to-indigo-500',
  cute: true,
  readOnly: true,
  endpoint: '/income/transactions/',
  defaultParams: { category__code: 'HOSTEL_FEE' },
  searchFields: ['income_no', 'title', 'payer_name', 'source_name', 'student_name', 'reference_number'],
  fields: [
    { name: 'date_bs', label: 'Date', type: 'nepali-date', required: true, adField: 'date' },
    { name: 'source_type', label: 'Source Type', type: 'dropdown', options: [
      { label: 'Student', value: 'Student' },
      { label: 'Parent', value: 'Parent' },
      { label: 'Tenant', value: 'Tenant' },
      { label: 'Guardian', value: 'Guardian' },
      { label: 'Other', value: 'Other' },
    ], defaultValue: 'Student' },
    { name: 'source_name', label: 'Student / Source Name', type: 'text', required: true, placeholder: 'e.g. Ramesh Thapa' },
    { name: 'title', label: 'Purpose', type: 'text', required: true, placeholder: 'e.g. Hostel rent (monthly), hostel deposit' },
    { name: 'amount', label: 'Amount (Rs.)', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'payment_method', label: 'Payment Method', type: 'dropdown', options: PAYMENT_METHODS, defaultValue: 'Cash' },
    { name: 'payer_name', label: 'Received From', type: 'text' },
    { name: 'contact_number', label: 'Contact Number', type: 'text' },
    { name: 'reference_number', label: 'Reference No', type: 'text' },
    { name: 'remarks', label: 'Remarks', type: 'textarea' },
  ],
  columns: [
    { key: 'income_no', label: '🧾 Receipt' },
    { key: 'date_bs', label: '📅 Date' },
    { key: 'student_name', label: '👤 Student' },
    { key: 'class_name', label: '🎓 Class' },
    { key: 'title', label: '📝 Purpose' },
    { key: 'payment_method', label: '💳 Method' },
    { key: 'total_amount', label: '💰 Amount', type: 'currency', align: 'right' },
    { key: 'status', label: '⭐ Status', type: 'badge', badgeColors: STATUS_BADGES },
  ],
  filters: [
    { name: 'status', label: 'Status', type: 'dropdown', options: STATUS_OPTIONS },
    { name: 'payment_method', label: 'Payment Method', type: 'dropdown', options: PAYMENT_METHODS },
  ],
};
// Backend custom fallback reads `category_code` (single underscore). Sending
// `category__code[]` is silently ignored by django-filter, so these pages used
// to show every income transaction instead of only their own category.
export const libraryIncomeConfig = makeIncomeConfig('Library Income', 'Auto-posted library fee and fine collections — no manual entry needed', { defaultParams: { category_code: ['LIBRARY_FEE', 'LIBRARY_FINE'] }, readOnly: true });
export const certificateChargeConfig = makeIncomeConfig('Certificate Charges', 'Auto-posted certificate issuance collections — no manual entry needed', { defaultParams: { category__code: 'CERTIFICATE_CHARGE' }, readOnly: true });
export const fineCollectionConfig = makeIncomeConfig('Fine Collection', 'Auto-posted fine collections (late fee, library fine, etc.) — no manual entry needed', { defaultParams: { category_code: ['LATE_FEE', 'LIBRARY_FINE'] }, readOnly: true });
export const miscIncomeConfig = makeIncomeConfig('Miscellaneous Income', 'Auto-posted other income from system collections — no manual entry needed', { defaultParams: { category_code: ['MISC', 'OTHER', 'INTEREST', 'RENTAL', 'EVENT'] }, readOnly: true });