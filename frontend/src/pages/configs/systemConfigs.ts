import type { PageConfig } from '../../components/GenericCRUDPage';

export const financialYearConfig: PageConfig = {
  title: 'Financial Year',
  subtitle: 'Manage fiscal years',
  endpoint: '/school/fiscal-years/',
  fields: [
    { name: 'name', label: 'Year Name', type: 'text', required: true, placeholder: 'e.g. 2082/83' },
    { name: 'start_date', adField: 'start_date', label: 'Start Date', type: 'nepali-date', required: true },
    { name: 'end_date', adField: 'end_date', label: 'End Date', type: 'nepali-date', required: true },
    { name: 'is_current', label: 'Current Year', type: 'checkbox' },
  ],
  columns: [
    { key: 'name', label: 'Name' },
    { key: 'start_date', label: 'Start', type: 'nepali-date' },
    { key: 'end_date', label: 'End', type: 'nepali-date' },
    { key: 'is_current', label: 'Current', render: (v: boolean) => v ? 'Yes' : 'No' },
  ],
};

export const receiptNumberFormatConfig: PageConfig = {
  title: 'Receipt Number Format',
  subtitle: 'Configure receipt number format',
  endpoint: '/school/school-profile/1/',
  singleRecord: true,
  fields: [
    { name: 'receipt_prefix', label: 'Prefix', type: 'text', placeholder: 'e.g. RCP' },
    { name: 'receipt_format', label: 'Format', type: 'text', placeholder: 'e.g. {prefix}-{year}-{seq}' },
    { name: 'receipt_next_number', label: 'Next Number', type: 'number', min: 1 },
  ],
  columns: [
    { key: 'receipt_prefix', label: 'Prefix' },
    { key: 'receipt_format', label: 'Format' },
    { key: 'receipt_next_number', label: 'Next Number' },
  ],
};

export const invoiceNumberConfig: PageConfig = {
  title: 'Invoice Number',
  subtitle: 'Configure invoice number format',
  endpoint: '/school/school-profile/1/',
  singleRecord: true,
  fields: [
    { name: 'invoice_prefix', label: 'Prefix', type: 'text', placeholder: 'e.g. INV' },
    { name: 'invoice_format', label: 'Format', type: 'text', placeholder: 'e.g. {prefix}-{year}-{seq}' },
    { name: 'invoice_next_number', label: 'Next Number', type: 'number', min: 1 },
  ],
  columns: [
    { key: 'invoice_prefix', label: 'Prefix' },
    { key: 'invoice_format', label: 'Format' },
    { key: 'invoice_next_number', label: 'Next Number' },
  ],
};

export const taxSetupConfig: PageConfig = {
  title: 'Tax Setup',
  subtitle: 'Configure tax settings',
  endpoint: '/school/school-profile/1/',
  singleRecord: true,
  fields: [
    { name: 'tax_name', label: 'Tax Name', type: 'text', placeholder: 'e.g. VAT' },
    { name: 'tax_rate', label: 'Tax Rate (%)', type: 'number', min: 0, max: 100 },
    { name: 'tax_enabled', label: 'Enable Tax', type: 'checkbox' },
  ],
  columns: [
    { key: 'tax_name', label: 'Tax Name' },
    { key: 'tax_rate', label: 'Rate', render: (v: number) => v ? `${v}%` : '-' },
    { key: 'tax_enabled', label: 'Enabled', render: (v: boolean) => v ? 'Yes' : 'No' },
  ],
};

export const schoolBankDetailsConfig: PageConfig = {
  title: 'School Bank Details',
  subtitle: 'Configure school bank information',
  endpoint: '/school/school-profile/1/',
  singleRecord: true,
  fields: [
    { name: 'school_bank_name', label: 'Bank Name', type: 'text' },
    { name: 'school_account_name', label: 'Account Name', type: 'text' },
    { name: 'school_account_no', label: 'Account Number', type: 'text' },
    { name: 'school_branch', label: 'Branch', type: 'text' },
    { name: 'school_swift_code', label: 'SWIFT Code', type: 'text' },
  ],
  columns: [
    { key: 'school_bank_name', label: 'Bank' },
    { key: 'school_account_no', label: 'Account No' },
    { key: 'school_branch', label: 'Branch' },
  ],
};

export const receiptFooterConfig: PageConfig = {
  title: 'Receipt Footer',
  subtitle: 'Configure receipt footer message',
  endpoint: '/school/school-profile/1/',
  singleRecord: true,
  fields: [
    { name: 'receipt_footer', label: 'Footer Text', type: 'textarea', placeholder: 'Thank you for your payment!' },
  ],
  columns: [
    { key: 'receipt_footer', label: 'Footer Text' },
  ],
};

export const printSettingsConfig: PageConfig = {
  title: 'Print Settings',
  subtitle: 'Configure print options',
  endpoint: '/school/school-profile/1/',
  singleRecord: true,
  fields: [
    { name: 'print_header', label: 'Print Header', type: 'textarea' },
    { name: 'print_footer', label: 'Print Footer', type: 'textarea' },
    { name: 'paper_size', label: 'Paper Size', type: 'dropdown', options: [{ label: 'A4', value: 'A4' }, { label: 'Letter', value: 'Letter' }, { label: 'Legal', value: 'Legal' }] },
  ],
  columns: [
    { key: 'paper_size', label: 'Paper Size' },
  ],
};

export const myProfileConfig: PageConfig = {
  title: 'My Profile',
  subtitle: 'View and update your profile',
  endpoint: '/auth/profile/',
  singleRecord: true,
  fields: [
    { name: 'first_name', label: 'First Name', type: 'text', required: true },
    { name: 'last_name', label: 'Last Name', type: 'text', required: true },
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'phone', label: 'Phone', type: 'text' },
    { name: 'address', label: 'Address', type: 'text' },
  ],
  columns: [
    { key: 'username', label: 'Username' },
    { key: 'full_name', label: 'Name' },
    { key: 'email', label: 'Email' },
    { key: 'phone', label: 'Phone' },
  ],
};

export const changePasswordConfig: PageConfig = {
  title: 'Change Password',
  subtitle: 'Update your account password',
  endpoint: '/auth/change-password/',
  saveEndpoint: '/auth/change-password/',
  saveMethod: 'post',
  skipFetch: true,
  fields: [
    { name: 'old_password', label: 'Current Password', type: 'password', required: true },
    { name: 'new_password', label: 'New Password', type: 'password', required: true },
    { name: 'confirm_password', label: 'Confirm Password', type: 'password', required: true },
  ],
  buildPayload: (form) => {
    if (form.new_password !== form.confirm_password) throw new Error('New passwords do not match');
    return { old_password: form.old_password, new_password: form.new_password };
  },
  columns: [],
};

export const activityLogConfig: PageConfig = {
  readOnly: true,
  title: 'Activity Log',
  subtitle: 'View system activity logs',
  endpoint: '/audit/logs/',
  fields: [],
  columns: [
    { key: 'action', label: 'Action', type: 'badge', badgeColors: { CREATE: 'bg-blue-100 text-blue-700', UPDATE: 'bg-indigo-100 text-indigo-700', DELETE: 'bg-rose-100 text-rose-700' } },
    { key: 'user_name', label: 'User' },
    { key: 'model_name', label: 'Model' },
    { key: 'object_repr', label: 'Object' },
    { key: 'created_at', label: 'Time', type: 'nepali-date' },
  ],
};
