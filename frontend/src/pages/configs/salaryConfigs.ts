import type { PageConfig } from '../../components/GenericCRUDPage';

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

const NEPAL_MONTHS = [
  { label: 'Baisakh', value: 'Baisakh' },
  { label: 'Jestha', value: 'Jestha' },
  { label: 'Ashadh', value: 'Ashadh' },
  { label: 'Shrawan', value: 'Shrawan' },
  { label: 'Bhadra', value: 'Bhadra' },
  { label: 'Ashwin', value: 'Ashwin' },
  { label: 'Kartik', value: 'Kartik' },
  { label: 'Mangsir', value: 'Mangsir' },
  { label: 'Poush', value: 'Poush' },
  { label: 'Magh', value: 'Magh' },
  { label: 'Falgun', value: 'Falgun' },
  { label: 'Chaitra', value: 'Chaitra' },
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
  { key: 'status', label: 'Status', type: 'badge' as const, badgeColors: { draft: 'bg-gray-100 text-gray-700', approved: 'bg-blue-100 text-blue-700', paid: 'bg-green-100 text-green-700', cancelled: 'bg-red-100 text-red-700' } },
];

export const salarySetupConfig: PageConfig = {
  title: 'Salary Setup',
  subtitle: 'Configure employee salary structures',
  endpoint: '/hr/salary-structures/',
  fields: [
    { name: 'employee', label: 'Employee', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/hr/employees/', labelField: 'first_name', valueField: 'id' } },
    { name: 'effective_from', label: 'Effective From', type: 'nepali-date', required: true },
    { name: 'basic_salary', label: 'Basic Salary', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'house_rent', label: 'House Rent', type: 'number', min: 0, prefix: 'Rs.' },
    { name: 'dearness_allowance', label: 'DA', type: 'number', min: 0, prefix: 'Rs.' },
    { name: 'transport_allowance', label: 'Transport', type: 'number', min: 0, prefix: 'Rs.' },
    { name: 'medical_allowance', label: 'Medical', type: 'number', min: 0, prefix: 'Rs.' },
    { name: 'education_allowance', label: 'Education', type: 'number', min: 0, prefix: 'Rs.' },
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
    { key: 'basic_salary', label: 'Basic', type: 'currency', align: 'right' },
    { key: 'gross_salary', label: 'Gross', type: 'currency', align: 'right' },
    { key: 'pf_deduct_percent', label: 'PF %', align: 'right' },
    { key: 'ssf_deduct_percent', label: 'SSF %', align: 'right' },
    { key: 'cit_deduct_percent', label: 'CIT %', align: 'right' },
    { key: 'tax_deduct_percent', label: 'Tax %', align: 'right' },
    { key: 'net_salary', label: 'Net', type: 'currency', align: 'right' },
    { key: 'is_active', label: 'Status', type: 'status' },
  ],
};

export const allowanceConfig: PageConfig = {
  title: 'Allowances',
  subtitle: 'Manage salary allowance types',
  endpoint: '/hr/allowances/',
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
    { key: 'default_amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'is_active', label: 'Status', type: 'status' },
  ],
};

export const deductionConfig: PageConfig = {
  title: 'Deductions',
  subtitle: 'Manage salary deduction types',
  endpoint: '/hr/deductions/',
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
    { key: 'default_rate', label: 'Rate', type: 'number', align: 'right' },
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
  fields: [
    { name: 'employee', label: 'Employee', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/hr/employees/', labelField: 'first_name', valueField: 'id' } },
    { name: 'month', label: 'Month', type: 'dropdown', required: true, options: NEPAL_MONTHS },
    { name: 'year', label: 'Year', type: 'number', required: true, min: 2000, max: 2100 },
  ],
  columns: payrollColumns,
};

export const paySalaryConfig: PageConfig = {
  title: 'Pay Salary',
  subtitle: 'Process salary payments',
  endpoint: '/hr/payslips/',
  fields: [
    { name: 'employee', label: 'Employee', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/hr/employees/', labelField: 'first_name', valueField: 'id' } },
    { name: 'month', label: 'Month', type: 'dropdown', required: true, options: NEPAL_MONTHS },
    { name: 'year', label: 'Year', type: 'number', required: true },
    { name: 'payment_date', label: 'Payment Date', type: 'nepali-date', required: true },
    { name: 'payment_mode', label: 'Payment Mode', type: 'dropdown', options: PAYMENT_MODES },
  ],
  columns: payrollColumns,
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
};

export const bonusConfig: PageConfig = {
  title: 'Bonus',
  subtitle: 'Manage employee bonuses',
  endpoint: '/hr/payslips/',
  fields: [
    { name: 'employee', label: 'Employee', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/hr/employees/', labelField: 'first_name', valueField: 'id' } },
    { name: 'amount', label: 'Bonus Amount', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'month', label: 'Month', type: 'dropdown', options: NEPAL_MONTHS },
    { name: 'year', label: 'Year', type: 'number' },
    { name: 'remarks', label: 'Reason', type: 'text' },
  ],
  columns: payrollColumns,
};

export const festivalAllowanceConfig: PageConfig = {
  title: 'Festival Allowance',
  subtitle: 'Process festival allowances for employees',
  endpoint: '/hr/payslips/',
  fields: [
    { name: 'employee', label: 'Employee', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/hr/employees/', labelField: 'first_name', valueField: 'id' } },
    { name: 'amount', label: 'Allowance Amount', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'festival', label: 'Festival Name', type: 'text', required: true },
    { name: 'year', label: 'Year', type: 'number' },
    { name: 'remarks', label: 'Remarks', type: 'text' },
  ],
  columns: payrollColumns,
};

export const overtimeConfig: PageConfig = {
  title: 'Overtime',
  subtitle: 'Track and manage employee overtime',
  endpoint: '/hr/payslips/',
  fields: [
    { name: 'employee', label: 'Employee', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/hr/employees/', labelField: 'first_name', valueField: 'id' } },
    { name: 'date', label: 'Date', type: 'nepali-date', required: true },
    { name: 'hours', label: 'Hours', type: 'number', required: true, min: 0, step: 0.5 },
    { name: 'rate', label: 'Rate per Hour', type: 'number', min: 0, prefix: 'Rs.' },
    { name: 'remarks', label: 'Remarks', type: 'text' },
  ],
  columns: [
    { key: 'employee_name', label: 'Employee' },
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'hours', label: 'Hours' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
  ],
};

export const advanceSalaryConfig: PageConfig = {
  title: 'Advance Salary',
  subtitle: 'Process advance salary requests',
  endpoint: '/hr/payslips/',
  fields: [
    { name: 'employee', label: 'Employee', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/hr/employees/', labelField: 'first_name', valueField: 'id' } },
    { name: 'amount', label: 'Advance Amount', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'month', label: 'Recovery Month', type: 'dropdown', options: NEPAL_MONTHS },
    { name: 'year', label: 'Year', type: 'number' },
    { name: 'remarks', label: 'Reason', type: 'text' },
  ],
  columns: payrollColumns,
};

export const payrollReportConfig: PageConfig = {
  title: 'Payroll Report',
  subtitle: 'Monthly payroll summary report',
  endpoint: '/hr/payslips/',
  fields: [
    { name: 'month', label: 'Month', type: 'dropdown', options: NEPAL_MONTHS },
    { name: 'year', label: 'Year', type: 'number' },
  ],
  columns: payrollColumns,
};
