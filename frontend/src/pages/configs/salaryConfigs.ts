import type { PageConfig } from '../../components/GenericCRUDPage';

// Salary packages belong to an academic session. Without this field a package
// created here had no session, so the API's current-session scope hid it from
// this very page after saving.
const ACADEMIC_YEAR_OPTIONS = {
  endpoint: '/students/academic-years/', labelField: 'name', valueField: 'id',
};
const SESSION_FILTER = {
  name: 'academic_year', label: 'Session', type: 'search-dropdown' as const,
  apiOptions: ACADEMIC_YEAR_OPTIONS,
};

const PAYMENT_MODES = [
  { label: 'Cash', value: 'cash' },
  { label: 'Bank Transfer', value: 'bank' },
  { label: 'Cheque', value: 'cheque' },
  { label: 'eSewa', value: 'esewa' },
  { label: 'Khalti', value: 'khalti' },
  { label: 'IME Pay', value: 'ime_pay' },
  { label: 'ConnectIPS', value: 'connect_ips' },
  { label: 'Other', value: 'other' },
];

// Payslip.month is an integer 1-12 in the database. The old string values
// were rejected by the generate endpoint ("Month must be between 1 and 12").
const NEPAL_MONTHS = [
  { label: 'Baisakh', value: 1 }, { label: 'Jestha', value: 2 },
  { label: 'Ashadh', value: 3 }, { label: 'Shrawan', value: 4 },
  { label: 'Bhadra', value: 5 }, { label: 'Ashwin', value: 6 },
  { label: 'Kartik', value: 7 }, { label: 'Mangsir', value: 8 },
  { label: 'Poush', value: 9 }, { label: 'Magh', value: 10 },
  { label: 'Falgun', value: 11 }, { label: 'Chaitra', value: 12 },
];

// Must match Deduction.CATEGORY_CHOICES and Deduction.CALCULATION_BASE_CHOICES
// on the model. Kept as plain options rather than imported from a component so
// this config file stays declarative.
const DEDUCTION_CATEGORY_OPTIONS = [
  { label: 'Statutory (PF / SSF / CIT / Tax)', value: 'statutory' },
  { label: 'Absent', value: 'absent' },
  { label: 'Unpaid Leave', value: 'unpaid_leave' },
  { label: 'Late Coming', value: 'late' },
  { label: 'Loan Installment', value: 'loan_installment' },
  { label: 'Salary Advance', value: 'salary_advance' },
  { label: 'Fine / Penalty', value: 'fine' },
  { label: 'Insurance', value: 'insurance' },
  { label: 'Welfare', value: 'welfare' },
  { label: 'Other', value: 'other' },
  { label: 'Manual', value: 'manual' },
];

const DEDUCTION_BASE_OPTIONS = [
  { label: 'Basic Salary', value: 'basic' },
  { label: 'Basic + Allowances', value: 'basic_allowances' },
  { label: 'Gross Salary', value: 'gross' },
  { label: 'Taxable Salary', value: 'taxable' },
  { label: 'No base — fixed amount', value: 'fixed' },
];

const payrollColumns = [
  { key: 'employee_name', label: 'Employee' },
  { key: 'month', label: 'Month' },
  { key: 'year', label: 'Year' },
  { key: 'gross_pay', label: 'Gross', type: 'currency' as const, align: 'right' as const },
  { key: 'net_pay', label: 'Net', type: 'currency' as const, align: 'right' as const },
  // PayslipViewSet returns Draft / Generated / Paid / Cancelled. The old
  // lowercase keys (and the nonexistent "Approved") left most slips unstyled.
  { key: 'status', label: 'Status', type: 'badge' as const, badgeColors: {
    Draft: 'bg-gray-100 text-gray-700', Generated: 'bg-blue-100 text-blue-700',
    Paid: 'bg-green-100 text-green-700', Cancelled: 'bg-red-100 text-red-700',
  } },
];
// The payslip API filters on these four fields; the pages used to add form
// inputs that were never sent as query params, so every slip was always shown.
export const payrollFilters = [
  { name: 'employee', label: 'Employee', type: 'search-dropdown' as const, apiOptions: { endpoint: '/hr/employees/', labelField: 'first_name', valueField: 'id' } },
  { name: 'status', label: 'Status', type: 'dropdown' as const, options: [
    { label: 'Draft', value: 'Draft' }, { label: 'Generated', value: 'Generated' },
    { label: 'Paid', value: 'Paid' }, { label: 'Cancelled', value: 'Cancelled' },
  ] },
  { name: 'month', label: 'Month', type: 'dropdown' as const, options: NEPAL_MONTHS },
  { name: 'year', label: 'Year', type: 'number' as const },
];

export const salarySetupConfig: PageConfig = {
  title: 'Salary Setup',
  subtitle: 'Configure employee salary structures',
  endpoint: '/hr/salary-structures/',
  // Same opt-in cute datatable as /finance/allowance. The wrapper page adds
  // the HR-only buttons (fill missing, roll over, bulk delete) on top.
  cute: true,
  icon: '💼',
  cuteLabel: 'Salary packages',
  cuteTotalKey: 'net_salary',
  selectable: true,
  fields: [
    { name: 'academic_year', label: 'Academic Year', type: 'search-dropdown', required: true, apiOptions: ACADEMIC_YEAR_OPTIONS },
    { name: 'employee', label: 'Employee', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/hr/employees/', labelField: 'first_name', valueField: 'id' } },
    // adField is essential: without it the BS string was also posted into the
    // AD column, which is exactly the stale-date bug fixed in the live data.
    { name: 'effective_from', label: 'Effective From', type: 'nepali-date', required: true, adField: 'effective_from' },
    { name: 'basic_salary', label: 'Basic Salary', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'house_rent', label: 'House Rent', type: 'number', min: 0, prefix: 'Rs.' },
    { name: 'dearness_allowance', label: 'DA', type: 'number', min: 0, prefix: 'Rs.' },
    { name: 'transport_allowance', label: 'Transport', type: 'number', min: 0, prefix: 'Rs.' },
    { name: 'medical_allowance', label: 'Medical', type: 'number', min: 0, prefix: 'Rs.' },
    { name: 'education_allowance', label: 'Education', type: 'number', min: 0, prefix: 'Rs.' },
    { name: 'bonus_percent', label: 'Bonus %', type: 'number', min: 0, max: 100, suffix: '%' },
    // These must match the model field names exactly. The older `pf` / `ssf` /
    // `tax` keys were silently dropped by the serializer, so a school setting
    // 10% PF here was storing nothing at all and the payslip came out with no
    // provident fund on it. The columns below are how you spot that happening.
    { name: 'pf_deduct_percent', label: 'PF %', type: 'number', min: 0, max: 100 },
    { name: 'ssf_deduct_percent', label: 'SSF %', type: 'number', min: 0, max: 100 },
    { name: 'cit_deduct_percent', label: 'CIT %', type: 'number', min: 0, max: 100 },
    { name: 'tax_deduct_percent', label: 'Tax %', type: 'number', min: 0, max: 100 },
    { name: 'is_active', label: 'Active', type: 'checkbox', defaultValue: true },
  ],
  columns: [
    { key: 'employee_name', label: 'Employee' },
    { key: 'academic_year_name', label: 'Session' },
    { key: 'effective_from', label: 'Effective From', type: 'nepali-date' },
    { key: 'basic_salary', label: 'Basic', type: 'currency', align: 'right' },
    { key: 'gross_salary', label: 'Gross', type: 'currency', align: 'right' },
    { key: 'pf_deduct_percent', label: 'PF %', align: 'right' },
    { key: 'ssf_deduct_percent', label: 'SSF %', align: 'right' },
    { key: 'cit_deduct_percent', label: 'CIT %', align: 'right' },
    { key: 'tax_deduct_percent', label: 'Tax %', align: 'right' },
    { key: 'net_salary', label: 'Net', type: 'currency', align: 'right' },
    { key: 'is_active', label: 'Status', type: 'status' },
  ],
  filters: [
    SESSION_FILTER,
    { name: 'is_active', label: 'Status', type: 'dropdown', options: [
      { label: 'Active', value: 'true' }, { label: 'Inactive', value: 'false' },
    ] },
  ],
};

export const allowanceConfig: PageConfig = {
  title: 'Allowances',
  subtitle: 'Manage salary allowance types',
  endpoint: '/hr/allowances/',
  cute: true,
  // HRA/Medical are percentages, Transport is a fixed Rs. amount — adding
  // them into one "Total shown" figure would be nonsense.
  cuteHideTotal: true,
  fields: [
    { name: 'name', label: 'Name', type: 'text', required: true },
    { name: 'code', label: 'Code', type: 'text', required: true },
    { name: 'default_amount', label: 'Default Amount', type: 'number', min: 0, prefix: 'Rs.' },
    { name: 'is_percentage', label: 'Percentage Based', type: 'checkbox' },
    { name: 'is_active', label: 'Active', type: 'checkbox', defaultValue: true },
  ],
  columns: [
    { key: 'name', label: 'Name' },
    { key: 'code', label: 'Code' },
    { key: 'is_percentage', label: 'Type', render: (v: boolean) => v ? 'Percentage' : 'Fixed' },
    { key: 'default_amount', label: 'Amount / Rate', type: 'currency', align: 'right',
      render: (v, row) => row.is_percentage
        ? `${Number(v)}% of basic`
        : `Rs. ${Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
    { key: 'is_active', label: 'Status', type: 'status' },
  ],
};

export const deductionConfig: PageConfig = {
  title: 'Deductions',
  subtitle: 'Manage salary deduction types',
  endpoint: '/hr/deductions/',
  cute: true,
  icon: '✂️',
  cuteLabel: 'Payroll rules',
  cuteHideTotal: true,
  fields: [
    { name: 'name', label: 'Name', type: 'text', required: true },
    { name: 'code', label: 'Code', type: 'text', required: true },
    { name: 'category', label: 'Category', type: 'dropdown', required: true, options: DEDUCTION_CATEGORY_OPTIONS },
    { name: 'calculation_base', label: 'Applied To', type: 'dropdown', required: true, options: DEDUCTION_BASE_OPTIONS },
    { name: 'is_percentage', label: 'Percentage Based', type: 'checkbox' },
    { name: 'default_rate', label: 'Default Rate (%)', type: 'number', min: 0, max: 100, step: 0.01 },
    { name: 'default_amount', label: 'Default Amount', type: 'number', min: 0, prefix: 'Rs.' },
    { name: 'account_code', label: 'Account Code', type: 'text', placeholder: 'e.g. 21600' },
    { name: 'is_recurring', label: 'Recurring', type: 'checkbox' },
    { name: 'is_automatic', label: 'Worked Out From Attendance', type: 'checkbox' },
    { name: 'is_mandatory', label: 'Mandatory', type: 'checkbox' },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'is_active', label: 'Active', type: 'checkbox', defaultValue: true },
  ],
  columns: [
    { key: 'name', label: 'Name' },
    { key: 'code', label: 'Code' },
    { key: 'category', label: 'Category' },
    { key: 'calculation_base', label: 'Applied To' },
    { key: 'is_percentage', label: 'Type', render: (v: boolean) => v ? 'Percentage' : 'Fixed' },
    { key: 'default_rate', label: 'Rate (%)', type: 'number', align: 'right' },
    { key: 'default_amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'account_code', label: 'Account' },
    { key: 'is_mandatory', label: 'Mandatory', render: (v: boolean) => v ? 'Yes' : 'No' },
    { key: 'is_active', label: 'Status', type: 'status' },
  ],
};

export const generateSalaryConfig: PageConfig = {
  title: 'Generate Salary',
  subtitle: 'Generate monthly salary slips for employees',
  endpoint: '/hr/payslips/',
  noEdit: true,
  noDelete: true,
  saveEndpoint: '/hr/payslips/generate/',
  saveMethod: 'post',
  buildPayload: (f) => ({
    employee_ids: f.employee ? [Number(f.employee)] : [],
    month: Number(f.month),
    year: Number(f.year),
  }),
  fields: [
    { name: 'employee', label: 'Employee', type: 'search-dropdown', apiOptions: { endpoint: '/hr/employees/', labelField: 'first_name', valueField: 'id' } },
    { name: 'month', label: 'Month', type: 'dropdown', required: true, options: NEPAL_MONTHS },
    { name: 'year', label: 'Year', type: 'number', required: true, min: 2000, max: 2100 },
  ],
  columns: payrollColumns,
  filters: payrollFilters,
};

export const paySalaryConfig: PageConfig = {
  title: 'Pay Salary',
  subtitle: 'View salary slips — payment is recorded in Finance after approval',
  endpoint: '/hr/payslips/',
  readOnly: true,
  fields: [
    { name: 'employee', label: 'Employee', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/hr/employees/', labelField: 'first_name', valueField: 'id' } },
    { name: 'month', label: 'Month', type: 'dropdown', required: true, options: NEPAL_MONTHS },
    { name: 'year', label: 'Year', type: 'number', required: true },
    { name: 'payment_date', label: 'Payment Date', type: 'nepali-date', adField: 'payment_date', required: true },
    { name: 'payment_mode', label: 'Payment Mode', type: 'dropdown', options: PAYMENT_MODES },
  ],
  columns: payrollColumns,
  filters: payrollFilters,
};

export const salarySlipConfig: PageConfig = {
  title: 'Salary Slips',
  subtitle: 'View and print employee salary slips',
  endpoint: '/hr/payslips/',
  fields: [
    { name: 'employee', label: 'Employee', type: 'search-dropdown', apiOptions: { endpoint: '/hr/employees/', labelField: 'first_name', valueField: 'id' } },
    { name: 'month', label: 'Month', type: 'dropdown', options: NEPAL_MONTHS },
    { name: 'year', label: 'Year', type: 'number' },
  ],
  columns: payrollColumns,
  filters: payrollFilters,
};

export const salaryHistoryConfig: PageConfig = {
  title: 'Salary History',
  subtitle: 'Historical salary payment records',
  endpoint: '/hr/payslips/',
  fields: [
    { name: 'employee', label: 'Employee', type: 'search-dropdown', apiOptions: { endpoint: '/hr/employees/', labelField: 'first_name', valueField: 'id' } },
    { name: 'year', label: 'Year', type: 'number' },
  ],
  columns: payrollColumns,
  filters: payrollFilters,
};

// Bonus / festival / overtime are paid through payroll allowances, not a
// separate backend entity. Show the real payslips read-only instead of posting
// flat fields that PayslpSerializer ignores.
export const bonusConfig: PageConfig = {
  title: 'Bonus',
  subtitle: 'Bonus is a payslip allowance — filter the payroll slips here',
  endpoint: '/hr/payslips/',
  readOnly: true,
  fields: [],
  columns: payrollColumns,
  filters: payrollFilters,
};

export const festivalAllowanceConfig: PageConfig = {
  title: 'Festival Allowance',
  subtitle: 'Festival pay is a payslip allowance — filter the payroll slips here',
  endpoint: '/hr/payslips/',
  readOnly: true,
  fields: [],
  columns: payrollColumns,
  filters: payrollFilters,
};

export const overtimeConfig: PageConfig = {
  title: 'Overtime',
  subtitle: 'Overtime is paid through payslip allowances — filter the slips here',
  endpoint: '/hr/payslips/',
  readOnly: true,
  fields: [],
  columns: payrollColumns,
  filters: payrollFilters,
};

export const advanceSalaryConfig: PageConfig = {
  title: 'Advance Salary',
  subtitle: 'Process advance salary requests',
  endpoint: '/hr/salary-advances/',
  fields: [
    { name: 'employee', label: 'Employee', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/hr/employees/', labelField: 'first_name', valueField: 'id' } },
    { name: 'amount', label: 'Advance Amount', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'adjustment_month', label: 'Recovery Month', type: 'dropdown', required: true, options: NEPAL_MONTHS },
    { name: 'adjustment_year', label: 'Year', type: 'number', required: true },
    { name: 'paid_date', label: 'Paid Date', type: 'nepali-date', adField: 'paid_date', required: true },
    { name: 'payment_mode', label: 'Payment Mode', type: 'dropdown', options: [{ label: 'Cash', value: 'cash' }, { label: 'Cheque', value: 'cheque' }, { label: 'Bank Transfer', value: 'bank_transfer' }] },
    { name: 'remarks', label: 'Reason', type: 'text' },
  ],
  columns: [
    { key: 'employee_name', label: 'Employee' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'adjustment_month', label: 'Recovery Month' },
    { key: 'adjustment_year', label: 'Year' },
    { key: 'paid_date', label: 'Paid Date', type: 'nepali-date' },
    { key: 'status', label: 'Status', type: 'badge', badgeColors: { Pending: 'bg-amber-100 text-amber-700', Settled: 'bg-green-100 text-green-700', Cancelled: 'bg-rose-100 text-rose-700' } },
  ],
};

export const payrollReportConfig: PageConfig = {
  title: 'Payroll Report',
  subtitle: 'Monthly payroll summary report',
  endpoint: '/hr/payslips/',
  fields: [],
  columns: payrollColumns,
  filters: payrollFilters,
};
