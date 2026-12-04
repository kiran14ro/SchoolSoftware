import type { PageConfig } from '../../components/GenericCRUDPage';

const PAYMENT_MODES = [
  { label: 'Cash', value: 'cash' },
  { label: 'Bank Transfer', value: 'bank' },
  { label: 'Cheque', value: 'cheque' },
  { label: 'eSewa', value: 'esewa' },
  { label: 'Khalti', value: 'khalti' },
  { label: 'IME Pay', value: 'ime_pay' },
  { label: 'ConnectIPS', value: 'connect_ips' },
  { label: 'FonePay', value: 'fonepay' },
  { label: 'PrabhuPay', value: 'prabhu_pay' },
  { label: 'QR Payment', value: 'qr' },
  { label: 'Other', value: 'other' },
];

export const feeCollectionConfig: PageConfig = {
  title: 'Fee Collection',
  subtitle: 'Record fee payments from students',
  endpoint: '/payments/',
  fields: [
    { name: 'student', label: 'Student', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/students/', labelField: 'first_name', valueField: 'id' } },
    { name: 'date', adField: 'date', label: 'Payment Date', type: 'nepali-date', required: true },
    { name: 'academic_year', label: 'Academic Year', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/students/academic-years/', labelField: 'name', valueField: 'id' } },
    { name: 'payment_mode', label: 'Payment Mode', type: 'dropdown', required: true, options: PAYMENT_MODES },
    { name: 'amount', label: 'Amount (Rs.)', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'transaction_id', label: 'Transaction ID', type: 'text', placeholder: 'e.g. TXN123456' },
    { name: 'remarks', label: 'Remarks', type: 'textarea', placeholder: 'Optional notes' },
  ],
  columns: [
    { key: 'payment_no', label: 'Payment No' },
    { key: 'student_name', label: 'Student' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'payment_mode', label: 'Mode', type: 'badge', badgeColors: { cash: 'bg-emerald-100 text-emerald-700', bank: 'bg-blue-100 text-blue-700', cheque: 'bg-amber-100 text-amber-700' } },
    { key: 'date', label: 'Date', type: 'nepali-date' },
    { key: 'status', label: 'Status', type: 'badge', badgeColors: { Active: 'bg-green-100 text-green-700', Reversed: 'bg-rose-100 text-rose-700' } },
  ],
  searchFields: ['payment_no', 'student_name'],
};

export const quickCollectionConfig: PageConfig = {
  title: 'Quick Fee Collection',
  subtitle: 'Quick single-student fee payment entry',
  endpoint: '/payments/',
  fields: [
    { name: 'student', label: 'Student', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/students/', labelField: 'first_name', valueField: 'id' } },
    { name: 'date', adField: 'date', label: 'Date', type: 'nepali-date', required: true },
    { name: 'academic_year', label: 'Academic Year', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/students/academic-years/', labelField: 'name', valueField: 'id' } },
    { name: 'payment_mode', label: 'Mode', type: 'dropdown', required: true, options: PAYMENT_MODES },
    { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'remarks', label: 'Note', type: 'text' },
  ],
  columns: [
    { key: 'payment_no', label: 'Receipt #' },
    { key: 'student_name', label: 'Student' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'payment_mode', label: 'Mode' },
    { key: 'date', label: 'Date', type: 'nepali-date' },
  ],
};

export const feeInvoiceConfig: PageConfig = {
  title: 'Fee Invoices',
  subtitle: 'Manage and generate student fee invoices',
  endpoint: '/fees/invoices/',
  fields: [
    { name: 'student', label: 'Student', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/students/', labelField: 'first_name', valueField: 'id' } },
    { name: 'class_room', label: 'Class', type: 'search-dropdown', apiOptions: { endpoint: '/students/classrooms/', labelField: 'name', valueField: 'id' } },
    { name: 'academic_year', label: 'Academic Year', type: 'search-dropdown', apiOptions: { endpoint: '/students/academic-years/', labelField: 'name', valueField: 'id' } },
    { name: 'due_date', label: 'Due Date', type: 'nepali-date', adField: 'due_date' },
  ],
  columns: [
    { key: 'invoice_number', label: 'Invoice #' },
    { key: 'student_name', label: 'Student' },
    { key: 'class_name', label: 'Class' },
    { key: 'grand_total', label: 'Total', type: 'currency', align: 'right' },
    { key: 'amount_paid', label: 'Paid', type: 'currency', align: 'right' },
    { key: 'balance_due', label: 'Balance', type: 'currency', align: 'right' },
    { key: 'status', label: 'Status', type: 'badge', badgeColors: { paid: 'bg-green-100 text-green-700', unpaid: 'bg-red-100 text-red-700', partial: 'bg-amber-100 text-amber-700', overdue: 'bg-rose-100 text-rose-700' } },
  ],
  filters: [
    { name: 'status', label: 'Status', type: 'dropdown', options: [{ label: 'All', value: '' }, { label: 'Unpaid', value: 'unpaid' }, { label: 'Partial', value: 'partial' }, { label: 'Paid', value: 'paid' }, { label: 'Overdue', value: 'overdue' }] },
  ],
};

export const feeReceiptConfig: PageConfig = {
  title: 'Fee Receipts',
  subtitle: 'View and manage payment receipts',
  endpoint: '/payments/',
  fields: [
    { name: 'student', label: 'Student', type: 'search-dropdown', apiOptions: { endpoint: '/students/', labelField: 'first_name', valueField: 'id' } },
    { name: 'payment_date', label: 'Date', type: 'nepali-date', adField: 'payment_date' },
    { name: 'payment_mode', label: 'Payment Mode', type: 'dropdown', options: PAYMENT_MODES },
  ],
  columns: [
    { key: 'payment_no', label: 'Receipt #' },
    { key: 'student_name', label: 'Student' },
    { key: 'class_name', label: 'Class' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'payment_mode', label: 'Mode', type: 'badge', badgeColors: { cash: 'bg-emerald-100 text-emerald-700', bank: 'bg-blue-100 text-blue-700' } },
    { key: 'date', label: 'Date', type: 'nepali-date' },
  ],
};

export const pendingFeesConfig: PageConfig = {
  title: 'Pending Fees',
  subtitle: 'View outstanding fee balances by student',
  endpoint: '/reports/outstanding/',
  fields: [
    { name: 'academic_year', label: 'Academic Year', type: 'search-dropdown', apiOptions: { endpoint: '/students/academic-years/', labelField: 'name', valueField: 'id' } },
    { name: 'class_room', label: 'Class', type: 'search-dropdown', apiOptions: { endpoint: '/students/classrooms/', labelField: 'name', valueField: 'id' } },
  ],
  columns: [
    { key: 'admission_no', label: 'Admission No' },
    { key: 'student_name', label: 'Student' },
    { key: 'class_name', label: 'Class' },
    { key: 'total', label: 'Total', type: 'currency', align: 'right' },
    { key: 'paid', label: 'Paid', type: 'currency', align: 'right' },
    { key: 'outstanding', label: 'Outstanding', type: 'currency', align: 'right' },
  ],
  filters: [
    { name: 'academic_year', label: 'Academic Year', type: 'search-dropdown', apiOptions: { endpoint: '/students/academic-years/', labelField: 'name', valueField: 'id' } },
    { name: 'class_room', label: 'Class', type: 'search-dropdown', apiOptions: { endpoint: '/students/classrooms/', labelField: 'name', valueField: 'id' } },
  ],
};

export const partialPaymentConfig: PageConfig = {
  title: 'Partial Payment',
  subtitle: 'Record partial fee payments',
  endpoint: '/payments/',
  fields: [
    { name: 'student', label: 'Student', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/students/', labelField: 'first_name', valueField: 'id' } },
    { name: 'date', adField: 'date', label: 'Date', type: 'nepali-date', required: true },
    { name: 'academic_year', label: 'Academic Year', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/students/academic-years/', labelField: 'name', valueField: 'id' } },
    { name: 'payment_mode', label: 'Mode', type: 'dropdown', required: true, options: PAYMENT_MODES },
    { name: 'amount', label: 'Partial Amount', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'remarks', label: 'Remarks', type: 'text' },
  ],
  columns: [
    { key: 'payment_no', label: 'Receipt #' },
    { key: 'student_name', label: 'Student' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'balance', label: 'Balance', type: 'currency', align: 'right' },
    { key: 'date', label: 'Date', type: 'nepali-date' },
  ],
};

export const advancePaymentConfig: PageConfig = {
  title: 'Advance Payment',
  subtitle: 'Record advance fee payments from students',
  endpoint: '/payments/',
  fields: [
    { name: 'student', label: 'Student', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/students/', labelField: 'first_name', valueField: 'id' } },
    { name: 'date', adField: 'date', label: 'Date', type: 'nepali-date', required: true },
    { name: 'academic_year', label: 'Academic Year', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/students/academic-years/', labelField: 'name', valueField: 'id' } },
    { name: 'payment_mode', label: 'Mode', type: 'dropdown', required: true, options: PAYMENT_MODES },
    { name: 'amount', label: 'Advance Amount', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'remarks', label: 'Remarks', type: 'text' },
  ],
  columns: [
    { key: 'payment_no', label: 'Receipt #' },
    { key: 'student_name', label: 'Student' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'date', label: 'Date', type: 'nepali-date' },
  ],
};

export const refundConfig: PageConfig = {
  title: 'Refunds',
  subtitle: 'Process fee refunds to students',
  endpoint: '/payments/',
  fields: [
    { name: 'student', label: 'Student', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/students/', labelField: 'first_name', valueField: 'id' } },
    { name: 'payment_date', label: 'Refund Date', type: 'nepali-date', adField: 'payment_date', required: true },
    { name: 'amount', label: 'Refund Amount', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'reason', label: 'Reason', type: 'textarea', required: true },
  ],
  columns: [
    { key: 'student_name', label: 'Student' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'reason', label: 'Reason' },
    { key: 'date', label: 'Date', type: 'nepali-date' },
  ],
};

export const discountConfig: PageConfig = {
  title: 'Discounts',
  subtitle: 'Manage student fee discounts',
  endpoint: '/fees/discounts/',
  fields: [
    { name: 'name', label: 'Name', type: 'text', required: true, placeholder: 'e.g. Merit scholarship' },
    { name: 'discount_type', label: 'Type', type: 'dropdown', required: true, options: [
      { label: 'Percentage', value: 'percentage' }, { label: 'Fixed Amount', value: 'fixed' },
    ] },
    { name: 'value', label: 'Value', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'is_active', label: 'Active', type: 'checkbox', defaultValue: true },
    { name: 'description', label: 'Description', type: 'textarea' },
  ],
  columns: [
    { key: 'name', label: 'Name' },
    { key: 'discount_type', label: 'Type', type: 'badge' },
    { key: 'value', label: 'Value', type: 'currency', align: 'right' },
    { key: 'is_active', label: 'Active', render: (v: boolean) => v ? 'Yes' : 'No' },
  ],
};

export const fineConfig: PageConfig = {
  title: 'Fines',
  subtitle: 'Manage student fines and late fees',
  endpoint: '/fees/fines/',
  fields: [
    { name: 'name', label: 'Name', type: 'text', required: true, placeholder: 'e.g. Late fee' },
    { name: 'fine_type', label: 'Type', type: 'dropdown', required: true, options: [
      { label: 'Daily', value: 'daily' }, { label: 'Weekly', value: 'weekly' },
      { label: 'Monthly', value: 'monthly' }, { label: 'Fixed', value: 'fixed' },
    ] },
    { name: 'amount', label: 'Amount', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'is_active', label: 'Active', type: 'checkbox', defaultValue: true },
    { name: 'description', label: 'Description', type: 'textarea' },
  ],
  columns: [
    { key: 'name', label: 'Name' },
    { key: 'fine_type', label: 'Type', type: 'badge' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'is_active', label: 'Active', render: (v: boolean) => v ? 'Yes' : 'No' },
  ],
};

export const dueListConfig: PageConfig = {
  title: 'Due List',
  subtitle: 'Students with outstanding fee balances',
  endpoint: '/reports/outstanding/',
  fields: [],
  columns: [
    { key: 'admission_no', label: 'Admission No' },
    { key: 'student_name', label: 'Student' },
    { key: 'class_name', label: 'Class' },
    { key: 'total', label: 'Total', type: 'currency', align: 'right' },
    { key: 'paid', label: 'Paid', type: 'currency', align: 'right' },
    { key: 'outstanding', label: 'Due', type: 'currency', align: 'right' },
  ],
  filters: [
    { name: 'class_room', label: 'Class', type: 'search-dropdown', apiOptions: { endpoint: '/students/classrooms/', labelField: 'name', valueField: 'id' } },
  ],
};

export const studentLedgerConfig: PageConfig = {
  title: 'Student Ledger',
  subtitle: 'View complete fee transaction history per student',
  endpoint: '/payments/',
  fields: [
    { name: 'student', label: 'Student', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/students/', labelField: 'first_name', valueField: 'id' } },
    { name: 'academic_year', label: 'Academic Year', type: 'search-dropdown', apiOptions: { endpoint: '/students/academic-years/', labelField: 'name', valueField: 'id' } },
  ],
  columns: [
    { key: 'date', label: 'Date', type: 'nepali-date' },
    { key: 'description', label: 'Description' },
    { key: 'debit', label: 'Debit', type: 'currency', align: 'right' },
    { key: 'credit', label: 'Credit', type: 'currency', align: 'right' },
    { key: 'balance', label: 'Balance', type: 'currency', align: 'right' },
  ],
};

export const dailyCollectionConfig: PageConfig = {
  title: 'Daily Collection',
  subtitle: 'View daily fee collection summary',
  endpoint: '/payments/',
  fields: [
    { name: 'date', label: 'Date', type: 'nepali-date', adField: 'date' },
  ],
  columns: [
    { key: 'payment_no', label: 'Receipt #' },
    { key: 'student_name', label: 'Student' },
    { key: 'class_name', label: 'Class' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'payment_mode', label: 'Mode' },
    { key: 'date', label: 'Date', type: 'nepali-date' },
  ],
};

export const cancelReceiptConfig: PageConfig = {
  title: 'Cancel Receipt',
  subtitle: 'Cancel existing payment receipts',
  endpoint: '/payments/',
  fields: [
    { name: 'payment_no', label: 'Receipt Number', type: 'text', required: true, placeholder: 'Enter receipt number' },
    { name: 'reason', label: 'Cancellation Reason', type: 'textarea', required: true },
  ],
  columns: [
    { key: 'payment_no', label: 'Receipt #' },
    { key: 'student_name', label: 'Student' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'date', label: 'Date', type: 'nepali-date' },
    { key: 'status', label: 'Status', type: 'badge', badgeColors: { Active: 'bg-green-100 text-green-700', Reversed: 'bg-rose-100 text-rose-700' } },
  ],
};

export const reprintReceiptConfig: PageConfig = {
  title: 'Reprint Receipt',
  subtitle: 'Find and reprint payment receipts',
  endpoint: '/payments/',
  fields: [
    { name: 'student', label: 'Student', type: 'search-dropdown', apiOptions: { endpoint: '/students/', labelField: 'first_name', valueField: 'id' } },
    { name: 'payment_date', label: 'Date', type: 'nepali-date', adField: 'payment_date' },
  ],
  columns: [
    { key: 'payment_no', label: 'Receipt #' },
    { key: 'student_name', label: 'Student' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'date', label: 'Date', type: 'nepali-date' },
    { key: 'payment_mode', label: 'Mode' },
  ],
};

export const feeHeadConfig: PageConfig = {
  title: 'Fee Heads',
  subtitle: 'Manage fee head categories',
  endpoint: '/fees/heads/',
  fields: [
    { name: 'name', label: 'Fee Head Name', type: 'text', required: true, placeholder: 'e.g. Tuition Fee' },
    { name: 'code', label: 'Code', type: 'text', required: true, placeholder: 'e.g. TUITION' },
    { name: 'condition', label: 'Fee Type', type: 'dropdown', required: true, options: [
      { label: 'Monthly', value: 'monthly' },
      { label: 'One Time', value: 'one_time' },
      { label: 'Exam', value: 'exam' },
      { label: 'Transport', value: 'transport' },
      { label: 'Computer Lab', value: 'computer_lab' },
      { label: 'Library', value: 'library' },
      { label: 'Late Fee', value: 'late_fee' },
    ]},
    { name: 'is_active', label: 'Active', type: 'checkbox', defaultValue: true },
  ],
  columns: [
    { key: 'code', label: 'Code' },
    { key: 'name', label: 'Name' },
    { key: 'condition', label: 'Type', type: 'badge', badgeColors: { monthly: 'bg-blue-100 text-blue-700', one_time: 'bg-purple-100 text-purple-700', exam: 'bg-amber-100 text-amber-700' } },
    { key: 'is_active', label: 'Status', type: 'status' },
  ],
};

export const feeStructureConfigPage: PageConfig = {
  title: 'Fee Structure',
  subtitle: '💖 Configure fee amounts per class & fee head',
  icon: '🎀',
  gradient: 'from-sky-500 via-rose-500 to-indigo-600',
  cute: true,
  endpoint: '/fees/structure/',
  fields: [
    { name: 'class_room', label: 'Class', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/students/classrooms/', labelField: 'name', valueField: 'id' } },
    { name: 'fee_head', label: 'Fee Head', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/fees/heads/', labelField: 'name', valueField: 'id' } },
    { name: 'amount', label: 'Amount (Rs.)', type: 'number', required: true, min: 0, prefix: 'Rs.' },
    { name: 'academic_year', label: 'Academic Year', type: 'search-dropdown', apiOptions: { endpoint: '/students/academic-years/', labelField: 'name', valueField: 'id' } },
  ],
  columns: [
    { key: 'class_room_name', label: '🎓 Class' },
    { key: 'fee_head_name', label: '🧾 Fee Head' },
    { key: 'fee_head_condition', label: '🏷️ Type', type: 'badge', badgeColors: {
      monthly: 'bg-sky-100 text-sky-600',
      one_time: 'bg-violet-100 text-violet-600',
      exam: 'bg-amber-100 text-amber-600',
      transport: 'bg-cyan-100 text-cyan-600',
      computer_lab: 'bg-indigo-100 text-indigo-600',
      library: 'bg-indigo-100 text-indigo-600',
      late_fee: 'bg-rose-100 text-rose-600',
    } },
    { key: 'fee_head_frequency', label: '🔁 Frequency' },
    { key: 'academic_year_name', label: '📅 Year' },
    { key: 'amount', label: '💰 Amount', type: 'currency', align: 'right' },
  ],
  filters: [
    { name: 'class_room', label: 'Class', type: 'search-dropdown', apiOptions: { endpoint: '/students/classrooms/', labelField: 'name', valueField: 'id' } },
    { name: 'fee_head', label: 'Fee Head', type: 'search-dropdown', apiOptions: { endpoint: '/fees/heads/', labelField: 'name', valueField: 'id' } },
    { name: 'academic_year', label: 'Academic Year', type: 'search-dropdown', apiOptions: { endpoint: '/students/academic-years/', labelField: 'name', valueField: 'id' } },
  ],
};

export const classFeeConfig: PageConfig = {
  title: 'Class Fee',
  subtitle: 'View fee structure per class',
  endpoint: '/fees/structure/',
  fields: [
    { name: 'class_room', label: 'Class', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/students/classrooms/', labelField: 'name', valueField: 'id' } },
  ],
  columns: [
    { key: 'fee_head_name', label: 'Fee Head' },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'academic_year_name', label: 'Year' },
  ],
  filters: [
    { name: 'class_room', label: 'Class', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/students/classrooms/', labelField: 'name', valueField: 'id' } },
  ],
};

export const scholarshipSetupConfig: PageConfig = {
  title: 'Scholarship Setup',
  subtitle: 'Manage student scholarships and awards',
  icon: '🏆',
  gradient: 'from-yellow-500 via-amber-500 to-orange-500',
  endpoint: '/students/scholarships/',
  fields: [
    { name: 'student', label: 'Student', type: 'search-dropdown', required: true, apiOptions: { endpoint: '/students/', labelField: 'first_name', valueField: 'id' } },
    { name: 'type', label: 'Type', type: 'dropdown', required: true, options: [{ label: 'Full', value: 'full' }, { label: 'Partial', value: 'partial' }, { label: 'Merit', value: 'merit' }, { label: 'Need', value: 'need' }, { label: 'Sports', value: 'sports' }, { label: 'Other', value: 'other' }] },
    { name: 'amount', label: 'Amount', type: 'number', min: 0, prefix: 'Rs.' },
    { name: 'percentage', label: 'Percentage (%)', type: 'number', min: 0, max: 100 },
    { name: 'start_date', label: 'Start Date', type: 'nepali-date', adField: 'start_date' },
    { name: 'end_date', label: 'End Date', type: 'nepali-date', adField: 'end_date' },
    { name: 'remarks', label: 'Remarks', type: 'textarea' },
  ],
  columns: [
    { key: 'student_name', label: 'Student' },
    { key: 'type', label: 'Type', type: 'badge', badgeColors: { full: 'bg-blue-100 text-blue-700', partial: 'bg-indigo-100 text-indigo-700', merit: 'bg-green-100 text-green-700', need: 'bg-amber-100 text-amber-700', sports: 'bg-cyan-100 text-cyan-700' } },
    { key: 'amount', label: 'Amount', type: 'currency', align: 'right' },
    { key: 'percentage', label: '%', render: (v: number) => v ? `${v}%` : '-' },
    { key: 'start_date', label: 'Start', type: 'nepali-date' },
    { key: 'is_active', label: 'Status', type: 'status' },
  ],
};
