export interface User {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  role: 'ADMIN' | 'ACCOUNTANT' | 'TEACHER' | 'STAFF' | 'STUDENT' | 'PARENT' | 'LIBRARIAN' | 'RECEPTIONIST';
  phone: string;
  is_active: boolean;
  date_joined: string;
}

export interface LoginResponse {
  access: string;
  refresh: string;
  user: User;
}

export interface AcademicYear {
  id: number;
  name: string;
  start_date: string;
  start_date_bs: string;
  end_date: string;
  end_date_bs: string;
  is_current: boolean;
  fiscal_year: string;
}

export interface ClassRoom {
  id: number;
  name: string;
  order: number;
  /** Optional academic classification used by the Class Subject filters. */
  faculty?: number | null;
  level?: number | null;
  program?: number | null;
}

export interface Section {
  id: number;
  name: string;
  class_rooms: number[];
  class_room_names: string[];
}

export interface StudentType {
  id: number;
  name: string;
}

export interface StudentBatch {
  id: number;
  name: string;
}

export interface StudentGroup {
  id: number;
  name: string;
}

export interface StudentSubtype {
  id: number;
  name: string;
}

export interface StudentCaste {
  id: number;
  name: string;
}

export interface StudentHobby {
  id: number;
  name: string;
}

export interface GuardianRelation {
  id: number;
  name: string;
}

export interface GuardianGroup {
  id: number;
  name: string;
  remarks: string;
}

export interface Faculty {
  id: number;
  name: string;
}

export interface Level {
  id: number;
  name: string;
}

export interface Program {
  id: number;
  name: string;
}

export interface DocumentName {
  id: number;
  name: string;
}

export interface Student {
  id: number;
  admission_no: string;
  roll_no: string;
  symbol_no: string;
  registration_no: string;
  emis_code: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  full_name: string;
  nepali_name: string;
  date_of_birth: string;
  date_of_birth_bs: string;
  gender: string;
  blood_group: string;
  birth_place: string;
  nationality: string;
  religion: string;
  mother_tongue: string;
  phone: string;
  email: string;
  address: string;
  perm_province: string;
  perm_district: string;
  perm_municipality: string;
  perm_ward_no: string;
  admission_date: string;
  admission_date_bs: string;
  academic_year: number;
  current_class: number;
  class_room_name: string;
  section: number | null;
  section_name: string;
  previous_school: string;
  tc_no: string;
  father_name: string;
  father_occupation: string;
  father_phone: string;
  mother_name: string;
  mother_occupation: string;
  mother_phone: string;
  guardian_name: string;
  guardian_relation: string;
  guardian_phone: string;
  annual_income: number | null;
  is_active: boolean;
  is_scholarship: boolean;
  scholarship_percent: number;
  is_bus_holder: boolean;
  /** Current transport allocation - set by the enrolment form, read back on detail. */
  transport_route?: number | null;
  transport_route_name?: string | null;
  transport_stop?: number | null;
  transport_stop_name?: string | null;
  transport_fare?: number | null;
  transport_vehicle?: number | null;
  transport_vehicle_no?: string | null;
  transport_seat_no?: string | null;
  /** Current bed, read back so the services summary card is complete. */
  is_hosteler?: boolean;
hostel_name?: string | null;
hostel_room?: string | null;
hostel_bed?: string | null;
hostel_charge?: number | null;
/** Ids behind those labels, so the edit form can repost the same bed. */
hostel_building_id?: number | null;
hostel_room_id?: number | null;
hostel_bed_id?: number | null;
  student_type: number | null;
  student_type_name: string;
  batch: number | null;
  batch_name: string;
  group: number | null;
  group_name: string;
  subtype: number | null;
  subtype_name?: string;
  caste_setting: number | null;
  caste_setting_name?: string;
  hobby: number | null;
  hobby_name?: string;
  guardian_group: number | null;
  guardian_group_name?: string;
  guardian_relation_setting: number | null;
  guardian_relation_setting_name?: string;
  user_name?: string;
  total_school_days?: number;
  days_present?: number;
  days_absent?: number;
}

export interface FeeHead {
  id: number;
  name: string;
  code: string;
  condition: string;
  frequency: string;
  collection_months: string;
  is_active: boolean;
  order?: number;
}

export interface FeeStructure {
  id: number;
  class_room: number;
  class_room_name: string;
  fee_head: number;
  fee_head_name: string;
  amount: number;
  academic_year: number;
  academic_year_name: string;
}

export interface InvoiceItem {
  id: number;
  fee_head: number;
  fee_head_name: string;
  amount: number;
  discount: number;
  fine: number;
  amount_paid: number;
  net_amount: number;
  balance: number;
  month: string;
}

export interface Invoice {
  id: number;
  invoice_no: string;
  student: number;
  student_name: string;
  student_admission: string;
  class_name: string;
  academic_year: number;
  academic_year_name: string;
  issue_date: string;
  issue_date_bs: string;
  due_date: string;
  due_date_bs: string;
  status: 'unpaid' | 'partial' | 'paid' | 'overdue';
  discount: number;
  fine: number;
  vat: number;
  amount_paid: number;
  previous_due: number;
  payment_mode: string;
  transaction_id: string;
  receipt_no: string;
  remarks: string;
  items: InvoiceItem[];
  total_amount: number;
  balance: number;
  created_at: string;
  has_refund?: boolean;
  refund_count?: number;
}

export interface Payment {
  id: number;
  payment_no: string;
  receipt_no: string;
  student: number;
  student_name: string;
  student_admission: string;
  class_name: string;
  academic_year: number;
  date: string;
  date_bs: string;
  amount: number;
  payment_mode: string;
  transaction_id: string;
  discount: number;
  remarks: string;
  items: PaymentItem[];
  created_at: string;
}

export interface PaymentItem {
  id: number;
  invoice: number;
  invoice_no: string;
  fee_head: number;
  fee_head_name: string;
  amount: number;
  month: string;
}

export interface Expense {
  id: number;
  title: string;
  category: string;
  amount: number;
  date: string;
  date_bs: string;
  paid_to: string;
  payment_mode: string;
  bill_no: string;
  remarks: string;
  created_at: string;
}

export interface IncomeCategory {
  id: number;
  name: string;
  code: string;
  parent: number | null;
  parent_name: string;
  income_account: number | null;
  income_account_name: string;
  income_account_code: string;
  default_payment_method: string;
  tax_applicable: boolean;
  tax_rate: number;
  description: string;
  is_active: boolean;
  sort_order: number;
  children_count: number;
  created_at: string;
  updated_at: string;
}

export interface IncomeAttachment {
  id: number;
  income: number;
  file: string;
  file_name: string;
  file_size: number;
  uploaded_by: number | null;
  uploaded_by_name: string;
  uploaded_at: string;
}

export interface Income {
  id: number;
  income_no: string;
  receipt_no: string;
  title: string;
  description: string;
  reference_number: string;
  date: string;
  date_bs: string;
  fiscal_year: number | null;
  fiscal_year_name: string;
  academic_year: number | null;
  academic_year_name: string;
  category: number | null;
  category_name: string;
  category_code: string;
  subcategory: number | null;
  subcategory_name: string;
  source_type: string;
  source_name: string;
  source_reference: string;
  student: number | null;
  student_admission_no: string;
  student_name: string;
  class_name: string;
  section_name: string;
  payer_name: string;
  contact_number: string;
  address: string;
  pan_vat_number: string;
  amount: number;
  discount: number;
  taxable_amount: number;
  tax_rate: number;
  tax_amount: number;
  net_amount: number;
  total_amount: number;
  payment_method: string;
  payment_method_display: string;
  bank_account: number | null;
  bank_account_name: string;
  bank_account_number: string;
  cash_account: number | null;
  cash_account_name: string;
  deposit_account: number | null;
  deposit_account_name: string;
  deposit_account_code: string;
  income_account: number | null;
  income_account_name: string;
  income_account_code: string;
  transaction_reference: string;
  cheque_number: string;
  cheque_bank_name: string;
  cheque_date: string | null;
  cheque_date_bs: string;
  cheque_status: string;
  status: string;
  status_display: string;
  source: string;
  is_system_generated: boolean;
  voucher: number | null;
  voucher_no: string;
  voucher_status: string;
  reversal_voucher: number | null;
  reversal_voucher_no: string;
  payment: number | null;
  created_by: number | null;
  created_by_name: string;
  created_at: string;
  updated_by: number | null;
  updated_by_name: string;
  updated_at: string;
  approved_by: number | null;
  approved_by_name: string;
  approved_at: string | null;
  cancelled_by: number | null;
  cancelled_by_name: string;
  cancelled_at: string | null;
  reversed_by: number | null;
  reversed_by_name: string;
  reversed_at: string | null;
  remarks: string;
  attachments: IncomeAttachment[];
}

export interface IncomeDashboard {
  today_total: number;
  week_total: number;
  month_total: number;
  fiscal_year_total: number;
  session_total: number;
  cash_total: number;
  bank_total: number;
  other_total: number;
  transaction_count: number;
  pending_count: number;
  approved_count: number;
  posted_count: number;
  draft_count: number;
  cancelled_count: number;
  reversed_count: number;
  by_payment_method: Record<string, { label: string; total: number; count: number }>;
  by_category: Record<string, { label: string; code: string; total: number; count: number }>;
  by_source: Record<string, { label: string; total: number; count: number }>;
  current_fiscal_year: { id: number; name: string } | null;
  current_academic_year: { id: number; name: string } | null;
}

export interface IncomeReportRow {
  label: string;
  value: number;
  count: number;
}

export interface IncomeJournalItem {
  id: number;
  account: number;
  account_code: string;
  account_name: string;
  account_type: string;
  debit: string;
  credit: string;
  narration: string;
  student: number | null;
  student_name: string;
}

export interface IncomeJournal {
  income_no: string;
  voucher: {
    id: number;
    voucher_no: string;
    voucher_type: string;
    date: string | null;
    date_bs: string;
    status: string;
    total_amount: string;
    fiscal_year: string;
    description: string;
    items: IncomeJournalItem[];
  };
}

export interface IncomeReceiptData {
  income: Income;
  school: SchoolProfile;
}

export interface OutstandingResult {
  student_id: number;
  admission_no: string;
  student_name: string;
  class_name: string;
  total_invoice: number;
  total_paid: number;
  discount: number;
  fine: number;
  outstanding: number;
  credit: number;
}

export interface OutstandingItem {
  invoice_id: number;
  invoice_no: string;
  month: string;
  fee_head_id: number;
  fee_head_name: string;
  total: number;
  paid: number;
  due: number;
}

export interface StudentOutstanding {
  items: OutstandingItem[];
  total_due: number;
  current_month: string;
}

export interface DashboardData {
  total_students: number;
  total_teachers?: number;
  total_employees?: number;
  today_attendance?: { present: number; total: number; percentage: number };
  today_collection?: number;
  monthly_collection?: number;
  due_amount?: number;
  total_expenses?: number;
  today_birthdays?: { name: string; type: string; id: number }[];
  recent_payments: {
    payment_no: string;
    student_name: string;
    amount: number;
    date: string;
    mode: string;
  }[];
  income_expense_data?: { month: string; income: number; expense: number }[];
  cash_balance?: number;
  bank_balance?: number;
  invoice_status_counts?: Record<string, number>;
  total_invoices?: number;
  gender_counts?: { male: number; female: number; other: number };
  class_breakdown?: { name: string; total: number; male: number; female: number }[];
  expense_categories?: { name: string; amount: number; count: number }[];
  payment_modes?: { name: string; amount: number; count: number }[];
  recent_expenses?: { id: number; title: string; amount: number; date: string; category: string; payment_mode: string }[];
  payroll_summary?: { paid_count: number; paid_net: number; this_month_count: number; this_month_net: number; monthly_liability: number };
  top_due_students?: { student: string; admission: string; class: string; due: number; status: string }[];
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// ===== SCHOOL SETUP =====
export interface SchoolProfile {
  id: number;
  name: string; address: string; phone: string; email: string;
  website: string; pan_no: string; registration_no: string;
  established_year: string; school_type: string; medium: string; shift: string;
  logo: string | null; water_mark: string; header_text: string; footer_text: string;
  receipt_footer: string; nepali_name: string; nepali_address: string;
  province: string; district: string; municipality: string; ward_no: string;
  carry_forward_dues: boolean;
  receipt_numbering: 'session' | 'global';
  motto: string;
  principal_name: string; principal_signature: string | null;
  vice_principal_name: string; vice_principal_signature: string | null;
  accountant_name: string; accountant_signature: string | null;
}

export interface FiscalYear {
  id: number; name: string; start_date: string; start_date_bs: string; end_date: string; end_date_bs: string; is_current: boolean;
}

export interface Holiday {
  id: number; name: string; date: string; date_bs: string; is_optional: boolean; description: string;
}

export interface WorkingDay {
  id: number; day_name: string; day_number: number; is_working: boolean; start_time: string; end_time: string;
}

export interface TimeSlot {
  id: number; name: string; start_time: string; end_time: string; is_break: boolean; order: number;
}

export interface Session {
  id: number; name: string; start_time: string; end_time: string; is_active: boolean;
}

export interface Routine {
  id: number; class_room: number; class_room_name?: string; section: number; section_name?: string;
  day: string; time_slot: number; time_slot_name?: string; subject: string; teacher: number | null; room: string;
}

// ===== ATTENDANCE =====
export interface Attendance {
  id: number; student: number | null; student_name?: string; teacher: number | null; teacher_name?: string;
  date: string; date_bs: string; status: string; check_in: string; check_out: string;
  is_student: boolean; remarks: string;
}

export interface LeaveRequest {
  id: number; student: number | null; employee: number | null;
  leave_type: string; start_date: string; start_date_bs: string; end_date: string; end_date_bs: string; reason: string;
  status: string; approved_by: number | null; document: string | null;
}

// ===== EXAMINATION =====
export interface ExamType {
  id: number; name: string; code: string; month?: string;
}

export interface Exam {
  id: number; name: string; exam_type: number; exam_type_name?: string;
  academic_year: number; academic_year_name?: string; class_room: number | null; class_room_name?: string;
  month?: string;
  start_date: string; start_date_bs: string; end_date: string; end_date_bs: string; is_published: boolean; description: string;
}

export interface Subject {
  id: number; name: string; code: string; class_rooms: number[]; class_room_names?: string[];
  /** Exam types this subject is sat for. Empty = not assigned to any exam yet,
   *  so it will not appear on the class-subject screen until one is picked. */
  exam_types?: number[];
  full_marks: number; pass_marks: number; practical_marks: number; practical_pass_marks: number;
  credit_hours: number; is_optional: boolean; has_practical: boolean;
  category: string; publish: boolean; order: number;
}

export interface MarksEntry {
  id: number; exam: number; student: number; student_name?: string;
  subject: number; subject_name?: string;
  theory_marks: number | null; practical_marks: number | null;
  total_marks: number | null; grade: string; grade_point: number | null; remarks: string;
}

export interface Grade {
  id: number; name: string; grade_point: number; min_percentage: number; max_percentage: number; description: string;
}

export interface Division {
  id: number; name: string; min_percentage: number; max_percentage: number; description: string;
}

export interface ProgressCard {
  id: number; exam: number; exam_name?: string; student: number; student_name?: string;
  total_marks_obtained: number; total_full_marks: number; percentage: number | null;
  grade: string; grade_point: number | null; rank: number | null; gpa: number | null; remarks: string;
  failed_subjects?: string;
}

export interface Remark {
  id: number; student: number; student_name?: string; exam: number; exam_name?: string;
  gpa: number | null; percentage: number | null; grade: string; gpa_band?: string;
  academic_performance: string; discipline: string; behaviour: string; leadership: string;
  creativity: string; communication: string; homework: string; participation: string;
  attendance_comment: string; improvement_areas: string; strengths: string; final_remark: string;
  created_by: number | null; created_at: string; updated_at: string;
}

export interface ExtraSubjectMark {
  id: number; student: number; student_name?: string; roll_no?: number; exam: number; exam_name?: string;
  subject_name: string; teacher: number | null; teacher_name?: string;
  full_marks: number; obtained_marks: number; grade: string; grade_point: number | null;
  include_in_gpa: boolean; status: string; created_at: string; updated_at: string;
}

export interface ExamRoutine {
  id: number; exam: number; class_room: number; class_room_name?: string;
  section: number | null; subject: number; subject_name?: string;
  exam_date: string; start_time: string; end_time: string;
  full_marks_theory: number; full_marks_practical: number;
  pass_marks_theory: number; pass_marks_practical: number;
  hall: string; room_no: string; invigilator: number | null; invigilator_name?: string;
  instructions: string; created_at: string;
}

/** Where a student sits for the examination, and the exam-side details kept
 *  on them for the session: hall/seat, exam roll & symbol, invigilator, note.
 *  One row per student per session; blank roll/symbol means "use the profile
 *  value", which the `*_effective` fields already resolve for display. */
export interface ExamPlacement {
  id: number;
  academic_year: number;
  student: number;
  student_name?: string;
  admission_no?: string;
  gender?: string;
  class_name?: string;
  section_name?: string;
  profile_roll_no?: string;
  profile_symbol_no?: string;
  roll_no_effective?: string;
  symbol_no_effective?: string;
  symbol_no: string;
  roll_no: string;
  hall: string;
  seat_no: string;
  invigilator: number | null;
  invigilator_name?: string;
  remarks: string;
  created_at?: string;
  updated_at?: string;
}

export interface ClassRoutine {
  id: number; class_room: number; class_room_name?: string; section: number | null;
  day: string; period_number: number; start_time: string; end_time: string;
  subject: number; subject_name?: string; teacher: number | null; teacher_name?: string;
  room_no: string; created_at: string;
}

export interface CASActivity {
  id: number; exam: number; subject: number; subject_name?: string;
  title: string; activity_type: string; max_marks: number; weight: number;
  date: string | null; order: number; created_at: string;
}

export interface CASMark {
  id: number; activity: number; student: number; student_name?: string; activity_title?: string;
  obtained_marks: number; remarks: string; created_at: string; updated_at: string;
}

export interface LearningEvaluation {
  id: number; student: number; student_name?: string; exam: number;
  subject: number; subject_name?: string; competency: string; learning_indicator: string;
  achievement_level: string; teacher_observation: string; evidence: string;
  improvement_plan: string; parent_feedback: string; follow_up_date: string | null;
  created_at: string; updated_at: string;
}

// ===== ACADEMIC REPORT (consolidated) =====
export interface AcademicReportRow {
  subject_id: number; subject_name: string; code: string; order: number;
  is_optional: boolean; credit_hours: number;
  theory_full: number; theory_obtained: number; theory_pass_marks: number;
  practical_full: number; practical_obtained: number; practical_pass_marks: number;
  internal_obtained: number;
  full_marks: number; pass_marks: number; total_obtained: number;
  percentage: number; grade: string; grade_point: number | null;
  status: 'PASS' | 'NG' | 'NO_MARKS';
}

export interface AcademicReportExtra {
  id: number; subject_name: string; grade: string; grade_point: number | null;
  include_in_gpa: boolean; status: string;
}

export interface AcademicReportData {
  student: number;
  subject_rows: AcademicReportRow[];
  obtained: number; full: number; pct: number; gpa: number; grade: string;
  status: 'PASS' | 'NG' | 'NO_MARKS';
  has_marks: boolean; has_ng: boolean;
  failed_subjects: string[];
  extras: AcademicReportExtra[];
  rank: number | null; persisted_pct: number | null;
}

export interface AcademicCasActivity {
  id: number; subject: number; subject_name: string; title: string;
  activity_type: string; max_marks: number; weight: number;
}

export interface AcademicCas {
  activities: AcademicCasActivity[];
  marks_by_student: Record<string, Record<string, number>>;
}

export interface AcademicLearningEvaluation {
  id: number; subject: number; subject_name: string; competency: string;
  learning_indicator: string; achievement_level: string;
  teacher_observation: string; improvement_plan: string;
}

export interface AcademicRemark {
  academic_performance: string; discipline: string; behaviour: string;
  leadership: string; creativity: string; communication: string;
  homework: string; participation: string; attendance_comment: string;
  improvement_areas: string; strengths: string; final_remark: string;
}

export interface AcademicAttendance {
  total_days: number; present_days: number; absent_days: number; pct: number;
}

export interface AcademicReportStudent {
  profile: Student;
  report: AcademicReportData;
  attendance: AcademicAttendance | null;
  cas: AcademicCas;
  learning_evaluations: AcademicLearningEvaluation[];
  remark: AcademicRemark | null;
}

export interface AcademicReportTotals {
  total: number; passed: number; failed: number; pass_rate: number; avg_gpa: number;
  topper: { student: number; student_name: string; roll_no: string; pct: number; grade: string; gpa: number } | null;
}

export interface AcademicReportResponse {
  exam: {
    id: number; name: string; exam_type_name: string; academic_year_name: string;
    class_room_name: string; start_date: string | null; start_date_bs: string; is_published: boolean;
  };
  school: SchoolProfile | null;
  grades: Grade[];
  divisions: Division[];
  subjects: Subject[];
  students: AcademicReportStudent[];
  totals: AcademicReportTotals;
}

// ===== ACCOUNTING =====
export interface ChartOfAccount {
  id: number; name: string; code: string; account_type: string;
  parent: number | null; parent_name?: string; is_group: boolean;
  description: string; opening_balance: number; is_active: boolean;
}

export interface VoucherItem {
  id: number; account: number; account_name?: string;
  debit: number; credit: number; narration: string; student: number | null;
}

export interface Voucher {
  id: number; voucher_no: string; voucher_type: string; date: string;
  fiscal_year: number | null; description: string; total_amount: number;
  status: string; created_by: number; approved_by: number | null;
  ref_no: string; items: VoucherItem[];
}

export interface LedgerReport {
  id: number; account: number; account_name?: string; account_code?: string;
  fiscal_year: number | null; opening_balance: number;
  total_debit: number; total_credit: number; closing_balance: number;
}

export interface BankReconciliation {
  id: number; account: number; account_name?: string;
  statement_date: string; bank_balance: number; book_balance: number;
  difference: number; is_reconciled: boolean; reconciled_date: string | null; notes: string;
}

// ===== HR =====
export interface Department {
  id: number; name: string; code: string; description: string; is_active: boolean;
  employee_count?: number;
}

export interface Designation {
  id: number; name: string; code?: string; department: number; department_name?: string;
  staff_type?: number | null; grade: string; description?: string; is_active: boolean;
  employee_count?: number;
}

export interface TeacherSubjectAssignment {
  id: number;
  employee: number; employee_name?: string;
  subject: number; subject_name?: string;
  class_room: number | null; class_room_name?: string;
  academic_year: number | null; academic_year_name?: string;
  is_active: boolean;
  created_at?: string;
}

export interface Employee {
  id: number; employee_code: string; user: number | null;
  first_name: string; middle_name: string; last_name: string;
  full_name?: string; date_of_birth: string; date_of_birth_bs?: string; gender: string;
  phone: string; email: string; address: string;
  perm_province?: string; perm_district?: string; perm_municipality?: string; perm_ward_no?: string;
  department: number | null; department_name?: string;
  designation: number | null; designation_name?: string;
  joining_date: string; joining_date_bs?: string;
  contract_end_date: string | null; contract_end_date_bs?: string;
  employment_type: string; shift: string;
  qualification: string; experience_years: number;
  bank_name: string; bank_account_no: string; pan_no: string; ssf_no: string; cit_no: string;
  photo: string | null; is_active: boolean;
  subject_count?: number;
  username?: string; user_role?: string;
  subject_assignments?: TeacherSubjectAssignment[];

  // --- Staff Management additions ---
  staff_type?: number | null; staff_type_name?: string; staff_type_category?: string;
  working_status?: string; exit_date?: string | null; branch?: number | null; branch_name?: string;
  is_teaching?: boolean; current_salary?: any; document_count?: number;
  name_bs?: string; blood_group?: string; marital_status?: string;
  nationality?: string; religion?: string;
  citizenship_no?: string; citizenship_issue_date?: string | null;
  citizenship_issue_date_bs?: string; citizenship_issue_district?: string;
  alt_phone?: string;
  emergency_contact_name?: string; emergency_contact_relation?: string; emergency_contact_phone?: string;
  temp_province?: string; temp_district?: string; temp_municipality?: string;
  temp_ward_no?: string; temp_address?: string;
  probation_start_date?: string | null; probation_end_date?: string | null;
  confirmation_date?: string | null; contract_start_date?: string | null;
  reporting_manager?: number | null; reporting_manager_name?: string;
  work_location?: string; previous_organization?: string; previous_designation?: string;
  teaching_level?: string; subject_specialization?: string;
  license_no?: string; license_issue_date?: string | null; license_expiry_date?: string | null;
  bank_branch?: string; bank_account_holder?: string; bank_account_type?: string; pf_no?: string;
}

// ===== STAFF MANAGEMENT =====
export interface StaffType {
  id: number; name: string; code: string;
  category: 'Teaching' | 'Non-Teaching' | string;
  description: string; is_active: boolean; employee_count?: number;
}

export interface EmploymentType {
  id: number; name: string; code: string;
  is_paid: boolean; is_contractual: boolean; description: string; is_active: boolean;
}

export interface Shift {
  id: number; name: string; code: string;
  start_time: string | null; end_time: string | null;
  late_after_minutes: number; half_day_minutes: number; is_active: boolean;
}

export interface StaffDocumentType {
  id: number; name: string; code: string;
  has_expiry: boolean; is_sensitive: boolean; description: string; is_active: boolean;
}

export interface TrainingType {
  id: number; name: string; code: string; description: string; is_active: boolean;
}

export interface PerformanceCriterion {
  id: number; name: string; code: string; weight: number; max_score: number;
  applies_to: 'All' | 'Teaching' | 'Non-Teaching' | string;
  description: string; is_active: boolean;
}

export interface ContractType {
  id: number; name: string; code: string; duration_months: number;
  description: string; is_active: boolean;
}

export interface ExitType {
  id: number; name: string; code: string;
  requires_clearance: boolean; description: string; is_active: boolean;
}

export interface HRSetting {
  id: number; staff_id_prefix: string; staff_id_padding: number;
  contract_expiry_alert_days: number; document_expiry_alert_days: number;
  license_expiry_alert_days: number; allow_code_reuse: boolean; updated_at?: string;

  // --- payroll deduction policy ---
  /** How one day's pay is worked out when someone is absent. */
  daily_salary_method: 'working_days' | 'calendar_days' | 'fixed_30' | 'custom';
  /** Used only when the method is `custom`; this is the divisor. */
  custom_daily_divisor: number;
  /** `none` | `slab` (fixed money per band) | `count_as_absent` (N lates = 1 absent day). */
  late_policy_mode: 'none' | 'slab' | 'count_as_absent';
  /** One band per rule: `{from_minutes, to_minutes, amount}`. */
  late_slab_rules: { from_minutes: number; to_minutes: number; amount: number }[];
  /** When the school day starts, in minutes after midnight. 480 = 08:00. */
  late_threshold_minutes: number;
  late_marks_per_absent: number;
  /** Stop a run that would leave someone with a negative net. */
  prevent_negative_salary: boolean;
  /** Allow a negative net when the run is explicitly overridden. */
  allow_negative_override: boolean;
  /** Hold hand-typed deductions until someone signs them off. */
  require_deduction_approval: boolean;
  /** Hold loan installments until someone signs them off. */
  require_loan_approval: boolean;
}

export interface EmployeeQualification {
  id: number; employee: number; employee_name?: string;
  qualification: string; board_university: string; institution: string;
  major_subject: string; passed_year: string; division_gpa: string;
  certificate_no: string; document: string | null; remarks: string; created_at?: string;
}

export interface EmployeeDocument {
  id: number; employee: number; document_type: number; document_type_name?: string;
  document_number: string; issue_date: string | null; issue_date_bs?: string;
  expiry_date: string | null; expiry_date_bs?: string; issuing_authority: string;
  file: string | null; remarks: string;
  uploaded_by?: number | null; uploaded_by_name?: string; uploaded_at?: string;
  is_expired?: boolean; is_expiring_soon?: boolean;
}

export interface EmployeeTraining {
  id: number; employee: number; employee_name?: string;
  training_type: number | null; training_type_name?: string;
  name: string; organizer: string; trainer: string; location: string;
  start_date: string | null; end_date: string | null; duration_hours: number;
  certificate: string | null; remarks: string; created_at?: string;
}

export interface PerformanceEvaluation {
  id: number; employee: number; employee_name?: string;
  academic_year: number | null; academic_year_name?: string;
  period: string; evaluator: number | null; evaluator_name?: string;
  scores: Record<string, number>; overall_score: number;
  remarks: string; recommendations: string;
  next_evaluation_date: string | null; created_at?: string;
}

export interface EmployeeContract {
  id: number; employee: number; employee_name?: string;
  contract_type: number | null; contract_type_name?: string;
  contract_number: string; start_date: string; start_date_bs?: string;
  end_date: string; end_date_bs?: string; salary: number;
  terms: string; attachment: string | null; is_renewed: boolean;
  days_to_expiry?: number; created_at?: string;
}

export interface EmployeeTransfer {
  id: number; employee: number; employee_name?: string;
  transfer_type: string;
  previous_designation: number | null; previous_designation_name?: string;
  new_designation: number | null; new_designation_name?: string;
  previous_department: number | null; previous_department_name?: string;
  new_department: number | null; new_department_name?: string;
  effective_date: string; effective_date_bs?: string;
  reason: string; remarks: string; created_at?: string;
}

export interface ClearanceRecord {
  id: number; exit_record: number; department: string; responsible_person: string;
  status: 'Pending' | 'Cleared' | 'Not Required' | string;
  cleared_date: string | null; remarks: string;
}

export interface EmployeeExit {
  id: number; employee: number; employee_name?: string; employee_code?: string;
  exit_type: number; exit_type_name?: string; requires_clearance?: boolean;
  last_working_date: string; last_working_date_bs?: string; notice_date: string | null;
  reason: string; final_settlement: number; settlement_paid: boolean;
  remarks: string; clearances?: ClearanceRecord[]; created_at?: string;
}

export interface HRAsset {
  id: number; name: string; asset_code: string; category: string;
  description: string; is_active: boolean;
  assigned_to?: string; is_assigned?: boolean; created_at?: string;
}

export interface AssetAssignment {
  id: number; asset: number; asset_name?: string; asset_code?: string;
  employee: number; employee_name?: string; employee_code?: string;
  assigned_date: string; condition_on_assign: string;
  expected_return_date: string | null; returned_date: string | null;
  condition_on_return: string; remarks: string; created_at?: string;
}

export interface LeaveBalance {
  id: number; employee: number; leave_type: number; leave_type_name?: string;
  academic_year: number | null; year: number | null;
  entitled_days: number; carried_forward: number; used_days: number;
  pending_days: number; remaining_days: number; updated_at?: string;
}

/** One round-trip payload behind the staff profile page. */
export interface StaffProfile {
  /** False when the server withheld salary/bank fields for this viewer. Do not
   *  infer this from empty arrays - "nothing recorded" looks the same. */
  can_view_salary: boolean;
  employee: Employee;
  qualifications: EmployeeQualification[];
  documents: EmployeeDocument[];
  trainings: EmployeeTraining[];
  contracts: EmployeeContract[];
  transfers: EmployeeTransfer[];
  performances: PerformanceEvaluation[];
  assets: AssetAssignment[];
  leave_balances: LeaveBalance[];
  leaves: EmployeeLeave[];
  salary_history: SalaryStructure[];
  payslips: Payslip[];
}

export interface StaffDashboard {
  total_staff: number; active_staff: number; inactive_staff: number;
  teaching_staff: number; non_teaching_staff: number;
  male_staff: number; female_staff: number;
  on_leave_today: number; present_today: number; absent_today: number; late_today: number;
  joining_this_month: number; leaving_this_month: number;
  by_department: { name: string; count: number }[];
  by_designation: { name: string; count: number }[];
  by_employment_type: { name: string; count: number }[];
  by_gender: { name: string; count: number }[];
  attendance_summary: { status: string; count: number }[];
  leave_summary: { status: string; count: number }[];
  monthly_joining_leaving: { month: string; joined: number; left: number }[];
  salary_summary: Record<string, number>;
  birthdays_today: any[]; birthdays_week: any[]; anniversaries: any[];
  expiring_documents: any[]; expiring_contracts: any[]; expired_documents?: any[]; expiring_licenses?: any[];
}

// ===== PAYROLL =====
export interface SalaryStructure {
  id: number; employee: number; employee_name?: string;
  /** Which session this package belongs to. Null only for legacy rows. */
  academic_year: number | null; academic_year_name?: string;
  effective_from: string; basic_salary: number;
  house_rent: number; dearness_allowance: number; transport_allowance: number;
  medical_allowance: number; education_allowance: number; bonus_percent: number;
  pf_deduct_percent: number; ssf_deduct_percent: number; cit_deduct_percent: number;
  tax_deduct_percent: number; gross_salary: number; total_deductions: number; net_salary: number;
  is_active: boolean;
}

export interface RollOverResult {
  from_academic_year: string;
  to_academic_year: string;
  created_count: number;
  updated_count: number;
  skipped_count: number;
  created: { employee: string; employee_code: string }[];
  updated: { employee: string; employee_code: string }[];
  skipped: { employee: string; employee_code: string; reason: string }[];
  staff_without_package: { employee: string; employee_code: string }[];
detail: string;
}

/** Result of filling the gap for staff who have no package in a session. */
export interface CreateMissingResult {
  academic_year: string;
  created_count: number;
  created: { employee: string; employee_code: string }[];
  skipped_count: number;
  skipped: { employee: string; employee_code: string; reason: string }[];
detail: string;
}

export interface Payslip {
    id: number; employee: number; employee_name?: string;
    salary_structure: number | null; payslip_no: string;
    month: number; year: number;
    basic_salary: number; allowances: any; deductions: any;
    total_allowances: number; total_deductions: number;
    gross_pay: number; net_pay: number;
    status: string; payment_date: string | null; payment_date_bs?: string;
    payment_mode?: PaymentMode | ''; transaction_id?: string; remarks: string;
    /** Itemised deductions actually taken, with why. Empty on old slips. */
    deduction_lines?: PayrollDeductionLine[];
    /** Typed but not yet approved, so the money has not left the salary. */
    pending_deductions?: { id?: number; label: string; amount: string | number; source?: string; reason?: string }[];
  }

export interface Allowance {
  id: number; name: string; code: string; is_percentage: boolean;
  default_amount: number; is_active: boolean;
}

/** One staff member's line in a payroll run preview. */
export interface PayslipPreviewRow {
  employee_id: number; employee_code: string; name: string;
  staff_type: string; category: string; department: string;
  gross: number; net: number; deductions: number;
  already_generated: boolean; done_months: number[];
  payslip_id: number | null; payslip_status: string | null;
  /** How many of the requested months this person would actually be paid for. */
  projected_months: number;
  /** Months the run refuses to touch because the net would go negative. */
  blocked_months: { month: number; reason: string; would_be_net: number; total_deductions: number }[];
  /**
   * Deductions not being taken this run, and why. `already_recorded` means the
   * line was typed in before the month and is sitting in someone's approval
   * queue, so the number will move once it is signed.
   */
  pending_deductions: { month: number; label: string; amount: number; already_recorded?: boolean }[];
}

export interface PayslipPreview {
  year: number; month: number; months: number[]; month_count: number; staff_count: number;
  rows: PayslipPreviewRow[];
  missing_structure: { employee_id: number; employee_code: string; name: string; staff_type: string; department: string }[];
  already_generated: number; to_generate: number;
  total_gross: number; total_net: number; total_deductions: number;
}

export interface GenerateResult {
  year: number; month: number; months: number[]; mark_paid: boolean;
  created: { id: number; employee_code: string; name: string; month: number; gross: number; deductions: number; net: number; status: string }[];
  skipped: { employee_code: string; name: string; month: number }[];
  no_structure: { employee_code: string; name: string }[];
  created_count: number; total_net: number;
}

/**
 * What "generate everything the school is owed" would do, or did.
 *
 * A salary is entered once, in the salary structure, and everything else is
 * derived from it. This is the gap report between the two: which staff-months
 * have a structure but no payslip behind it.
 */
export interface GenerateMissingResult {
  year: number; months: number[];
  /** A GET only counts; a POST has already written them. */
  dry_run: boolean;
  /** On a GET, the payslips that would be written. */
  gap_count?: number;
  gaps?: { employee_code: string; name: string; month: number }[];
  created?: { id: number; employee_code: string; name: string; month: number;
    gross: number; net: number; status: string }[];
  created_count?: number; blocked_count?: number;
  skipped?: { employee_code: string; name: string; month: number }[];
  no_structure?: { employee_code: string; name: string }[];
  staff_without_structure?: { employee_code: string; name: string }[];
  blocked?: { employee_code: string; name: string; month: number; reason: string }[];
  warnings?: string[];
  total_net?: number; total_deductions?: number;
  detail: string;
}

export interface BulkDeleteResult {
  deleted_count: number;
  deleted: { id: number; payslip_no?: string; net?: number; status?: string; name?: string }[];
  total_net?: number;
  detail?: string;
}

export type PaymentMode = 'cash' | 'cheque' | 'bank_transfer' | 'mobile_wallet' | 'other';

/** One staff-month cell in the outstanding salary matrix. */
export interface OutstandingCell {
  /**
   * `due` = salary payable now · `paid` = settled · `notrun` = month happened
   * but payroll was never run, so the amount is what the current structure
   * would pay · `missing` = no structure either, nothing to quote ·
   * `advance` = money already handed over for this month, no payslip to pay ·
   * `future` = month has not happened · `cancelled` = voided.
   */
  state: 'due' | 'paid' | 'missing' | 'future' | 'cancelled' | 'advance' | 'notrun';
  net: number | null;
  payslip_id: number | null;
  status: string | null;
  /** Advance still to recover against this month. */
  advance_pending?: number;
  /** Advance already recovered by a batch. */
  advance_settled?: number;
  /** Only on `notrun`: gross / deductions / net the structure would produce. */
  projected?: { gross: number; deductions: number; net: number } | null;
  /** Only on `notrun`: false means there is no structure to quote from. */
  has_structure?: boolean;
}

export interface OutstandingRow {
  employee_id: number;
  employee_code: string;
  name: string;
  staff_type: string;
  department: string;
  cells: Record<string, OutstandingCell>;
  due_total: number;
  paid_total: number;
  advance_total: number;
  /** Salary for elapsed months payroll was never run for. Not yet a bill. */
  notrun_total: number;
  notrun_gross: number;
}

export interface OutstandingReport {
  year: number;
  months: number[];
  payable_months: number[];
  future_months: number[];
  /** Months pulled into view only because an advance points at them. */
  added_for_advance: number[];
  current_month: number;
  rows: OutstandingRow[];
  total_due: number;
  total_paid: number;
  total_advance: number;
  /** Elapsed months with no payslip yet - the gap between owed and billed. */
  total_notrun: number;
  total_notrun_gross: number;
}

/** One person paid inside a batch, and what that batch settled for them. */
export interface PaymentBatchEmployee {
  id: number; name: string; code: string;
  /** BS month numbers (1-12) this batch settled for this person. */
  months: number[];
  amount: number | string;
}

export interface PaymentBatch {
  id: number; batch_no: string;
  payment_date: string; payment_date_bs: string;
  payment_mode: PaymentMode; transaction_id: string;
  remarks: string; status: string;
  total_amount: number; employee_count: number; item_count: number; months: string;
  /** Who this batch paid. A count alone cannot answer "who got paid". */
  employees?: PaymentBatchEmployee[];
  created_by_name?: string; created_at: string;
}

export interface PaymentBatchDetail extends PaymentBatch {
  rows: {
    id: number; payslip_no: string; employee_name: string; employee_code: string;
    year: number; month: number; amount: number;
  }[];
}

/** What one deduction line was, and why it was taken. */
export interface PayslipDeductionLine {
  label: string; amount: number;
  /** 'statutory' | 'absent' | 'loan_installment' | 'manual' | ... */
  category: string;
  source: string;
  /** Why the money was held back - a reason, a reference, or the basis. */
  reason: string;
  /** 'Pending' lines are printed but flagged, so nothing disappears silently. */
  status: string;
  /** Where the figure came from: engine line, the payslip's own JSON, or the
   *  structure's statutory percentages. Printed when they disagree. */
  origin: string;
}

/** A subject this staff member is allocated to. Allocation only - the salary
 *  structure carries no per-subject rate, so this is never a salary split. */
export interface StaffSubjectAllocation {
  subject: string; subject_code: string;
  class_room: string; academic_year: string;
}

/** One month's figures, without the staff a batch row repeats on every month. */
export interface BatchPayslipMonth {
  payslip_id: number; payslip_no: string;
  year: number; month: number;
  basic_salary: number;
  allowances: Record<string, number>;
  deductions: Record<string, number>;
  /** The same deductions, itemised, so the slip can print why each was taken. */
  deduction_details?: PayslipDeductionLine[];
  total_allowances: number; total_deductions: number;
  gross_pay: number; net_pay: number;
  status: string;
  payment_date: string | null; payment_date_bs: string;
  payment_mode: string; transaction_id: string; remarks: string;
}

/** One month's full earnings breakdown, as printed on a payslip. */
export interface BatchPayslip extends BatchPayslipMonth {
  employee_code: string; employee_name: string;
  designation: string; department: string; staff_type: string; phone: string;
  /** Subjects this person is allocated to. Shown on the slip for reference. */
  subjects?: StaffSubjectAllocation[];
}

/**
 * The slips one batch settles - only the months that batch pays for.
 *
 * This used to carry the staff member's whole BS year alongside, with the
 * settled months shaded. It printed months that were paid on a different run
 * onto this run's slip, so the page's total was for the year while the batch's
 * own figure covered one release.
 */
export interface BatchSlipsDetail {
  batch: PaymentBatch;
  slips: BatchPayslip[];
}

/** One deduction line on a payslip - the itemised truth behind a total. */
export interface PayrollDeductionLine {
  label: string;
  amount: number;
  source: 'statutory' | 'recurring' | 'automatic' | 'loan' | 'advance' | 'manual';
  category?: string;
  account_code?: string;
  reason?: string;
  status?: string;
}

export interface SalaryRegisterRow {
  payslip_id: number; payslip_no: string;
  employee_id: number; employee_code: string; name: string;
  staff_type: string; department: string;
  basic: number; allowances: number; gross: number; deductions: number; net: number;
  status: string; paid_date: string | null;
  /** Empty on slips generated before itemised deductions existed. */
  deduction_lines: PayrollDeductionLine[];
}

export interface SalaryRegisterBlock {
  month: number;
  rows: SalaryRegisterRow[];
  /** What the month's deductions were made of, summed across all staff. */
  deduction_headings: { label: string; amount: number; source: string }[];
  total_gross: number; total_deductions: number; total_net: number;
  total_paid: number; total_unpaid: number;
  count: number; paid_count: number; teaching: number; non_teaching: number;
}

export interface SalaryRegister {
  year: number;
  months: number[];
  blocks: SalaryRegisterBlock[];
  year_total_gross: number;
  year_total_deductions: number;
  year_total_net: number;
  year_total_paid: number;
  year_total_unpaid: number;
}

export interface TeacherLedger {
  employee: {
    id: number; employee_code: string; name: string; designation: string;
    department: string; staff_type: string; phone: string;
  };
  rows: {
    payslip_id: number; payslip_no: string; year: number; month: number;
    gross: number; deductions: number; net: number; status: string;
    payment_date: string | null; payment_date_bs: string;
    payment_mode: string; transaction_id: string; batch_no: string;
  }[];
  advances: {
    id: number; amount: number;
    adjustment_year: number; adjustment_month: number;
    year: number; month: number;
    paid_date: string; paid_date_bs: string; status: string;
    transaction_id: string; settled_batch_no: string; remarks: string;
  }[];
  total_gross: number;
  total_deductions: number;
  total_paid: number;
  total_unpaid: number;
}

export interface SalaryAdvance {
  id: number; employee: number; employee_name: string; employee_code: string;
  amount: number; adjustment_month: number; adjustment_year: number;
  paid_date: string; paid_date_bs: string;
  payment_mode: PaymentMode; transaction_id: string; remarks: string;
  /** 0 means the whole amount settles when the month it covers is paid. */
  monthly_recovery: number; recovery_months: number;
  recovered: number; balance: number;
  status: 'Pending' | 'Settled' | 'Cancelled';
  settled_batch_no?: string; settled_date?: string | null;
  created_by_name?: string; created_at: string;
}

export interface PaySalaryInput {
  ids: number[];
  payment_date: string;
  payment_date_bs?: string;
  payment_mode: PaymentMode;
  transaction_id?: string;
  remarks?: string;
  /** Set deliberately to pay a month that has not happened yet. */
  allow_advance?: boolean;
}

export interface PaySalaryResult {
  /** Set once the run actually settled something - use it to fetch the slips. */
  batch_id: number | null;
  batch_no: string | null;
  paid_count: number;
  skipped: { id: number; payslip_no: string; employee_name: string; status: string }[];
  payment_date: string;
  payment_date_bs: string;
  payment_mode: string;
  transaction_id: string;
  employee_count: number;
  item_count: number;
  total_net: number;
  paid: { id: number; payslip_no: string; employee_name: string; month: number; year: number; net: number }[];
  /**
   * Ledger entries written for this release: the cost of the month, and the
   * payment itself. Empty when the chart of accounts is not seeded.
   */
  vouchers: { voucher_no: string; description: string; status: string }[];
  /** Kept for callers that only want the first entry. */
  voucher_no?: string;
  detail?: string;
}


export type DeductionCategory =
  | 'statutory' | 'absent' | 'unpaid_leave' | 'late' | 'loan_installment'
  | 'salary_advance' | 'fine' | 'insurance' | 'welfare' | 'other' | 'manual';

export type DeductionCalculationBase =
  | 'basic' | 'basic_allowances' | 'gross' | 'taxable' | 'fixed';

/** What may be deducted, and how it is worked out. */
export interface Deduction {
  id: number; name: string; code: string; is_percentage: boolean;
  default_amount: number; is_mandatory: boolean; is_active: boolean;
  category: DeductionCategory;
  calculation_base: DeductionCalculationBase;
  is_automatic: boolean;
  is_recurring: boolean;
  default_rate: number;
  account_code: string;
  description: string;
}

/** One staff member's ongoing deduction. */
export interface StaffDeduction {
  id: number;
  employee: number; employee_name: string; employee_code: string;
  deduction: number; deduction_name: string; deduction_code: string;
  deduction_category: DeductionCategory;
  academic_year: number | null; academic_year_name: string;
  effective_from: string | null;
  is_percentage: boolean; amount: number; rate: number;
  calculation_base: DeductionCalculationBase;
  is_active: boolean; reason: string;
  created_by_name: string; created_at: string;
}

/** A deduction line actually written onto a payslip. */
export interface PayrollDeduction {
  id: number;
  payslip: number | null; payslip_no: string;
  employee: number; employee_name: string; employee_code: string;
  deduction: number | null; deduction_code: string; deduction_category: string;
  account_code: string;
  label: string; amount: number;
  source: 'statutory' | 'recurring' | 'automatic' | 'loan' | 'advance' | 'manual';
  status: 'Pending' | 'Approved' | 'Rejected' | 'Applied';
  reference: string; reason: string;
  year: number; month: number;
  approved_by_name: string; approved_at: string | null;
  created_by_name: string; created_at: string;
}

/** Money lent to staff, recovered a slice each payroll. */
export interface StaffLoan {
  id: number;
  employee: number; employee_name: string; employee_code: string;
  principal: number; monthly_installment: number;
  total_installments: number; installments_done: number;
  recovered: number; balance: number;
  start_year: number; start_month: number;
  disbursed_on: string | null; disbursed_on_bs: string;
  status: 'Active' | 'Closed' | 'Cancelled' | 'WrittenOff';
  reason: string; remarks: string; created_at: string;
}

export interface AddManualDeductionInput {
  employee: number;
  deduction?: number;
  label?: string;
  amount: number;
  year: number;
  month: number;
  reason: string;
  reference?: string;
  status?: 'Pending' | 'Approved';
}

// ===== INVENTORY =====
export interface InventoryCategory {
  id: number; name: string; description: string;
}

export interface Product {
  id: number; name: string; sku: string; category: number; category_name?: string;
  unit: string; purchase_price: number; selling_price: number;
  current_stock: number; min_stock_level: number; barcode: string;
  description: string; is_active: boolean;
}

export interface StockMovement {
  id: number; product: number; product_name?: string;
  movement_type: string; quantity: number; reference_no: string;
  unit_price: number; total_amount: number; remarks: string; created_at: string;
}

export interface Purchase {
  id: number; product: number; product_name?: string;
  quantity: number; unit_price: number; total_amount: number;
  supplier: string; invoice_no: string; purchase_date: string; remarks: string;
}

// ===== LIBRARY =====
export interface Publisher {
  id: number; name: string; nepali_name: string; address: string; phone: string;
  email: string; website: string; contact_person: string; notes: string;
  is_active: boolean; created_at: string;
}

export interface Author {
  id: number; name: string; nepali_name: string; biography: string; country: string;
  email: string; phone: string; is_active: boolean; created_at: string;
}

export interface LibraryCategory {
  id: number; name: string; nepali_name: string; description: string;
  parent: number | null; children_count?: number; is_active: boolean;
}

export interface LibrarySubject {
  id: number; name: string; nepali_name: string; code: string;
  description: string; is_active: boolean;
}

export interface LibraryLanguage {
  id: number; name: string; code: string;
}

export interface LibraryLocation {
  id: number; name: string; code: string; building: string; floor: string;
  description: string; racks_count?: number; is_active: boolean;
}

export interface LibraryRack {
  id: number; location: number; location_name?: string; code: string;
  label: string; description: string; is_active: boolean;
}

export interface LibraryShelf {
  id: number; rack: number; rack_code?: string; location_name?: string;
  code: string; label: string; capacity: number; is_active: boolean;
}

export interface BookCopy {
  id: number; book: number; book_title?: string; accession_number: string;
  barcode: string; qr_code: string; purchase_price: number; purchase_date: string;
  supplier: number | null; condition: string; status: string;
  location: number | null; rack: number | null; shelf: number | null;
  acquisition_type: string; notes: string; is_active: boolean;
}

export interface Book {
  id: number; title: string; subtitle: string; isbn: string; isbn_10: string;
  code: string; author: number | null; author_name?: string;
  co_authors?: number[];
  publisher: number | null; publisher_name?: string;
  category: number | null; category_name?: string;
  subject: number | null; subject_name?: string;
  language: number | null; language_name?: string;
  edition: string; volume: string; publication_year: string;
  pages: number | null; price: number; description: string; keywords: string;
  cover_image: string | null; dewey_decimal: string; accession_prefix: string;
  location: number | null; location_name?: string;
  rack: number | null; rack_name?: string;
  shelf: number | null; shelf_name?: string;
  total_copies: number; available_copies: number; issued_copies: number;
  lost_copies: number; damaged_copies: number; is_active: boolean;
  copies?: BookCopy[]; created_at: string;
}

export interface MembershipRule {
  id: number; member_type: string; max_books: number; loan_days: number;
  renewal_limit: number; fine_per_day: number; grace_period_days: number;
  max_fine: number; reservation_limit: number; max_overdue_allowed: number;
  allow_renewal: boolean; allow_reservation: boolean; is_active: boolean;
}

export interface LibraryMember {
  id: number; member_id: string; member_type: string;
  student: number | null; employee: number | null;
  external_name: string; external_contact: string;
  max_books: number; status: string; card_number: string;
  valid_until: string; member_name?: string; member_class?: string;
  current_issues_count?: number; pending_fines_total?: number;
  created_at: string;
}

/** One payment against a fine, kept so "what was collected, and when" survives. */
export interface LibraryFinePaymentLine {
  payment_id: string; amount: number; payment_mode: string;
  payment_date: string; received_by: string; remarks: string;
}

/** The fine an issue settled, itemised. */
export interface IssueFine {
  id: number; fine_id: string;
  original_amount: number; paid_amount: number; waived_amount: number;
  remaining_amount: number;
  status: 'pending' | 'partial' | 'paid' | 'waived';
  reason: string; collected_by: string; waived_reason: string;
  payments: LibraryFinePaymentLine[];
}

/** What the counter gets back when a book is returned. */
export interface LibraryReturnResult {
  detail: string;
  overdue_days: number;
  fine_amount: number | string;
  /** Null when the book was not late - there was nothing to collect. */
  fine_id: string | null;
  /** The fine's row id, which is what payFine/waiveFine take. */
  fine_pk: number | null;
  copy_status: string;
  return_date: string;
}

/** A book going out and coming back - kept for good, never deleted. */
export interface LibraryIssue {
  id: number; issue_id: string; book: number; book_title?: string;
  copy: number; copy_accession?: string;
  member: number; member_name?: string; member_type?: string;
  /** The member's own code (STU-0001), not the row id. */
  member_code?: string; member_class?: string;
  issue_date: string; issue_date_bs: string;
  due_date: string; due_date_bs: string;
  return_date: string | null; return_date_bs: string;
  renewal_count: number; status: string; issued_by: number | null;
  returned_to: number | null; remarks: string;
  /** Names, not user ids - a report needs a person, not a primary key. */
  issued_by_name?: string; returned_to_name?: string;
  /** Days late. Zero once the book is back. */
  overdue_days?: number;
  fine?: IssueFine | null;
  is_overdue?: boolean; created_at: string;
}

export interface LibraryFine {
  id: number; fine_id: string; member: number; member_name?: string;
  issue: number; issue_id_display?: string;
  original_amount: number; paid_amount: number; waived_amount: number;
  remaining_amount: number; reason: string; status: string;
  collected_by: number | null; waived_by: number | null;
  waived_reason: string; created_at: string;
}

export interface LibraryFinePayment {
  id: number; payment_id: string; fine: number; amount: number;
  payment_mode: string; payment_date: string; received_by: number | null;
  remarks: string;
}

export interface LibraryReservation {
  id: number; reservation_id: string; book: number; book_title?: string;
  member: number; member_name?: string; queue_position: number;
  status: string; reserved_date: string; expiry_date: string | null;
  pickup_deadline: string | null; notified: boolean;
}

export interface LibraryLostBook {
  id: number; report_id: string; copy: number; copy_accession?: string;
  member: number | null; member_name?: string;
  report_date: string; reason: string; replacement_cost: number;
  fine_amount: number; status: string; remarks: string;
}

export interface LibraryDamageRecord {
  id: number; report_id: string; copy: number; copy_accession?: string;
  member: number | null; member_name?: string;
  damage_type: string; damage_description: string; report_date: string;
  estimated_repair_cost: number; fine_amount: number; status: string;
  remarks: string;
}

export interface LibrarySupplier {
  id: number; name: string; contact_person: string; phone: string;
  email: string; address: string; pan_vat: string; notes: string;
  is_active: boolean;
}

export interface LibraryAcquisition {
  id: number; acquisition_id: string; title: string; author: string;
  isbn: string; publisher: string; category: number | null;
  category_name?: string; supplier: number | null; supplier_name?: string;
  quantity: number; unit_price: number; total_cost: number;
  discount: number; tax: number; net_cost: number;
  received_quantity: number; status: string; remarks: string;
}

export interface LibraryDonation {
  id: number; donation_id: string; donor_name: string; donor_contact: string;
  donation_date: string; book_count: number; estimated_value: number;
  reference_number: string; remarks: string;
}

export interface LibraryStockVerification {
  id: number; verification_id: string; title: string;
  location: number | null; category: number | null;
  status: string; total_expected: number; total_found: number;
  total_missing: number; total_extra: number; total_damaged: number;
  remarks: string;
}

export interface LibraryStockItem {
  id: number; verification: number; copy: number;
  copy_accession?: string; book_title?: string; copy_barcode?: string;
  expected_status: string; scanned_status: string; notes: string;
}

export interface LibraryVisit {
  id: number; member: number; member_name?: string;
  visit_date: string; entry_time: string; exit_time: string | null;
  purpose: string; class_section: string; duration?: number;
}

export interface LibrarySetting {
  id: number; library_name: string; library_code: string;
  logo: string | null; address: string; contact: string;
  default_loan_days: number; default_max_books: number;
  default_renewal_limit: number; default_grace_period: number;
  default_fine_per_day: number; default_max_fine: number;
  barcode_prefix: string; barcode_separator: string;
  enable_qr_code: boolean; barcode_label_size: string;
  enable_opac: boolean; opac_show_availability: boolean;
  opac_show_location: boolean; opac_allow_reservation: boolean;
  due_reminder_days: number; overdue_reminder_days: number;
  reservation_expiry_days: number; post_fine_to_fee_ledger: boolean;
  auto_mark_overdue: boolean;
}

export interface LibraryAuditLog {
  id: number; user: number | null; user_name?: string;
  action: string; module: string; object_id: string;
  object_repr: string; changes: Record<string, any>;
  ip_address: string; timestamp: string;
}

export interface BookIssueReturn {
  id: number; book: number; book_title?: string;
  student: number | null; student_name?: string;
  employee: number | null; employee_name?: string;
  issue_date: string; due_date: string; return_date: string | null;
  status: string; fine_amount: number; fine_paid: boolean; remarks: string;
}

// ===== TRANSPORT =====
export interface Vehicle {
  id: number; vehicle_no: string; model: string; capacity: number;
  vehicle_type: string; color: string; engine_no: string; chassis_no: string;
  insurance_expiry: string; fitness_expiry: string; tax_token_expiry: string;
  is_active: boolean; remarks: string;
}

export interface Driver {
  id: number; name: string; license_no: string; phone: string;
  alternate_phone: string; address: string; license_expiry: string;
  joining_date: string; salary: number; photo: string | null; is_active: boolean;
}

export interface Route {
  id: number; name: string; code?: string;
  start_point: string; end_point: string;
  distance_km: number; fare_amount: number; duration_minutes: number; is_active: boolean;
}

export interface Stop {
  id: number; route: number; route_name?: string; name: string;
  order: number; arrival_time: string; fare_from_start: number;
  /** How far the pickup point sits from the school, for distance-based fares. */
  distance_km?: number;
}

export interface Trip {
  id: number; route: number; route_name?: string;
  vehicle: number | null; vehicle_no?: string;
  driver: number | null; driver_name?: string;
  trip_date: string; departure_time: string; arrival_time: string;
  status: string; notes: string;
}

export interface TransportAllocation {
  id: number; student: number; student_name?: string;
  route: number; route_name?: string; stop: number | null; stop_name?: string;
  vehicle: number | null; vehicle_no?: string | null;
vehicle_model?: string | null; academic_year: number; is_active: boolean;
  seat_no?: string; effective_from?: string | null; effective_to?: string | null;
  remarks?: string;
}

export interface FuelLog {
  id: number; vehicle: number; vehicle_no?: string;
  date: string; quantity_liters: number; rate_per_liter: number;
  total_amount: number; fuel_type: string; station: string; odometer_reading: number | null; remarks: string;
}

/** A fare rule saved for one session. `id` is absent until it has been saved. */
export interface TransportFeeSetup {
  id: number; academic_year: number;
  route: number | null; route_name?: string;
  stop: number | null; stop_name?: string;
  amount: number; frequency: TransportFrequency;
  is_active: boolean; remarks: string; label?: string;
}

export type TransportFrequency = 'monthly' | 'quarterly' | 'half_yearly' | 'annual';

/** One editable cell in the fare grid, as the setup screen tracks it. */
export interface FareRow {
  id?: number;
  route?: number | null;
  stop?: number | null;
  amount: number;
  frequency: TransportFrequency;
  /** The route's own price-list fare, shown greyed behind the input. */
  suggested?: number;
}

/** What the grid endpoint returns: routes with their stops and saved fares. */
export interface FareGridStop {
  id: number; name: string; order: number; fare_from_start: number; arrival_time?: string;
  setup: { id: number; amount: number; frequency: TransportFrequency } | null;
}

export interface FareGridRoute {
  id: number; name: string;
  start_point: string; end_point: string;
  distance_km: number; fare_amount: number;
  setup: { id: number; amount: number; frequency: TransportFrequency } | null;
  stops: FareGridStop[];
}

/** School-wide transport policy. One row, so the id is always 1. */
export interface TransportSettings {
  id: number;
  mid_month_policy: 'full' | 'half' | 'daily' | 'none';
  fare_mode: 'pickup_point' | 'distance' | 'route' | 'fixed';
  fixed_student_rate: number;
  allow_multiple_routes: boolean;
  /** Some schools do not run buses for boarders - a resident is already on site. */
  allow_bus_for_hostelers?: boolean;
  updated_at: string;
}

/** A distance band, used when fare_mode is 'distance'. */
export interface FareSlab {
  id: number; route: number; route_name?: string;
  academic_year: number;
  from_km: number; to_km: number | null;
  amount: number; frequency: TransportFrequency;
  band?: string;
}

/** One month of a projected bus charge, shown on the allocation screen. */
export interface FareScheduleMonth {
  month: string;
  amount: number;
  prorated: boolean;
  days_used?: number;
  days_in_month?: number;
}

/** What a bus seat costs, live. Same resolver the fee engine uses. */
export interface FarePreview {
  has_allocation: boolean;
  route_name?: string;
  stop_name?: string | null;
  vehicle_no?: string | null;
  seat_no?: string | null;
  effective_from?: string | null;
  effective_to?: string | null;
  fare: { amount: number; frequency: TransportFrequency; source: string } | null;
  schedule: FareScheduleMonth[];
  year_total?: number;
  message?: string;
}

// ===== HOSTEL =====
export interface HostelBuilding {
  id: number; name: string; code: string; address: string;
  type: string; floored: number; warden_name: string; warden_phone: string; is_active: boolean;
  room_count?: number;
}

export interface HostelRoom {
  id: number; building: number; building_name?: string;
  room_no: string; floor: number; capacity: number; current_occupants: number;
  rent_per_bed: number; room_type: string; has_attached_bathroom: boolean; is_active: boolean;
  /** Counted from the beds that actually have a student on them, which is what
   *  the setup screen shows rather than the stored `current_occupants` counter. */
  occupied?: number;
  available?: number;
  bed_count?: number;
}

export interface HostelBed {
  id: number; room: number; room_name?: string; bed_no: string; is_occupied: boolean;
  student_name?: string | null;
  /** Read from the active allocation, not the flag, which can be left stale. */
  is_free?: boolean;
}

export interface HostelAllocation {
  id: number; student: number; student_name?: string;
  admission_no?: string; student_class?: string; section?: string;
  bed: number; bed_name?: string; room: number; building: number;
  building_name?: string; room_label?: string; bed_no?: string;
  academic_year: number; start_date: string; end_date: string | null;
  rent_amount: number; deposit_amount: number; is_active: boolean; remarks: string;
  /** What this resident owes, broken into its components. */
  charges?: { components: HostelChargeComponent[]; total: number };
}

/** One component of a resident's charge - the bed, the mess, laundry. */
export interface HostelChargeComponent {
  name: string;
  amount: number;
  frequency: TransportFrequency;
  fee_head_id: number | null;
}

/** What a resident is charged per session, one row per component. */
export interface HostelFeeSetup {
  id: number; academic_year: number;
  building: number | null; building_name?: string;
  room_type: string;
  component: string;
  amount: number; frequency: TransportFrequency;
  fee_head: number | null; fee_head_name?: string;
  is_active: boolean;
}

export interface HostelBedOccupancy {
  id: number; bed_no: string;
  student_id: number | null;
  student_name: string | null;
  admission_no: string | null;
  start_date: string | null;
  end_date: string | null;
}

export interface HostelRoomOccupancy {
  id: number; room_no: string; floor: number; room_type: string;
  beds: HostelBedOccupancy[];
  capacity: number; occupied: number; available: number;
}

export interface HostelBuildingOccupancy {
  id: number; name: string; code: string; type: string;
  rooms: HostelRoomOccupancy[];
  capacity: number; occupied: number; available: number;
}

export interface HostelOccupancy {
  buildings: HostelBuildingOccupancy[];
  capacity: number; occupied: number; available: number;
}

export interface HostelFoodMenu {
  id: number; day_of_week: string; meal_type: string; menu_item: string;
}

export interface HostelAttendance {
  id: number; student: number; student_name?: string;
  date: string; status: string; in_time: string; out_time: string; remarks: string;
}

/* ===== Student Facilities =====
 * A roll-up, not a source of truth. Every block is read from the module that
 * owns the record - the bus seat from Transport, the bed from Hostel, the
 * concession from the fee engine - so nothing here is ever edited here.
 *
 * `enrolled: false` is a normal state, not missing data: most students use no
 * facility at all, and the screens render that without treating it as an error.
 */
export interface FacilityFlag { enrolled: boolean; label?: string; }

export interface StudentTransportFacility extends FacilityFlag {
  route?: string; route_code?: string; stop?: string;
  vehicle_no?: string; vehicle_model?: string; seat_no?: string;
  effective_from?: string | null; effective_to?: string | null;
  fare_amount?: number; fare_frequency?: string; fare_source?: string;
  allocation_id?: number;
}

export interface HostelChargeLine {
  name: string; amount: number; frequency: string;
}

export interface StudentHostelFacility extends FacilityFlag {
  building?: string; warden?: string; room_no?: string; bed_no?: string;
  room_type?: string; start_date?: string | null; end_date?: string | null;
  charges?: HostelChargeLine[];
  /** Every charge spread onto a month, so it can be compared with a bus fare. */
  monthly_total?: number;
  allocation_id?: number;
}

export interface ScholarshipGrant {
  type: string; percentage: number | null; amount: number;
  start_date: string; end_date: string | null; remarks: string;
}

export interface StudentScholarshipFacility extends FacilityFlag {
  /** Where the concession came from: the admission form or a scholarship record. */
  source?: string;
  percent?: number;
  records?: ScholarshipGrant[];
}

export interface StudentDiscountFacility extends FacilityFlag {
  percent?: number; fixed?: number; fee_head_count?: number;
  scholarship_applied?: boolean;
}

export interface StudentLibraryFacility extends FacilityFlag {
  member_id?: string; card_number?: string; status?: string;
  max_books?: number; valid_until?: string | null;
  issued?: number; unpaid_fines?: number;
}

export interface StudentMedicalFacility extends FacilityFlag {
  blood_group?: string; height?: number | null; weight?: number | null;
  allergies?: string; medical_conditions?: string; medications?: string;
  emergency_contact?: string; emergency_phone?: string;
  doctor_name?: string; doctor_phone?: string;
}

/** One generic facility a student is currently on: meal plan, sports, ECA… */
export interface StudentOtherFacilityItem {
  id: number;
  name: string;
  code: string;
  category: string;
  emoji: string;
  detail: string;
  is_fee_applicable: boolean;
}

/** Optional on the interface: a deployment predating the field simply has none. */
export interface StudentOtherFacilities {
  enrolled: boolean;
  count: number;
  items: StudentOtherFacilityItem[];
  fee_head?: string;
  start_date?: string | null;
  end_date?: string | null;
  requires_approval?: boolean;
}

export interface StudentFacilities {
  academic_year: { id: number; name: string; is_current: boolean } | null;
  transport: StudentTransportFacility;
  hostel: StudentHostelFacility;
  scholarship: StudentScholarshipFacility;
  discount: StudentDiscountFacility;
  library: StudentLibraryFacility;
  medical: StudentMedicalFacility;
  other?: StudentOtherFacilities;
}

/** One row of the overview grid. Enrolment only - no money, which is per student. */
export interface FacilitiesOverviewRow {
  id: number; admission_no: string; full_name: string; roll_no: string;
  class_room_name: string; section_name: string;
  transport: { enrolled: boolean; label: string; vehicle_no: string; stop: string };
  hostel: { enrolled: boolean; label: string; building: string; room_no: string; bed_no: string };
  scholarship: { enrolled: boolean; percent: number; label: string };
  discount: { enrolled: boolean };
  library: { enrolled: boolean; member_id: string; issued: number };
  medical: { enrolled: boolean; blood_group: string };
  other?: {
    enrolled: boolean;
    count: number;
    items: Array<Pick<StudentOtherFacilityItem,
      'id' | 'name' | 'code' | 'category' | 'emoji' | 'detail' | 'is_fee_applicable'>>;
  };
}

export interface FacilitiesOverview {
  academic_year: { id: number; name: string };
  summary: {
    total: number; transport: number; hostel: number; scholarship: number;
    discount: number; library: number; medical: number; other?: number;
  };
  students: FacilitiesOverviewRow[];
}

/* ===== Facility master & assignment =====
 * The configurable half of Student Facilities. Transport, Hostel and Library are
 * NOT modelled here - their own modules own those records, and duplicating them
 * would let the same fact be changed in two places.
 */
export const FACILITY_CATEGORIES = [
  { value: 'transport', label: 'Transport', emoji: '🚌' },
  { value: 'hostel', label: 'Hostel', emoji: '🏠' },
  { value: 'library', label: 'Library', emoji: '📚' },
  { value: 'meal', label: 'Meal / Canteen', emoji: '🍱' },
  { value: 'medical', label: 'Medical', emoji: '🏥' },
  { value: 'sports', label: 'Sports', emoji: '⚽' },
  { value: 'eca', label: 'Extra-Curricular', emoji: '🎨' },
  { value: 'academic_support', label: 'Academic Support', emoji: '📖' },
  { value: 'welfare', label: 'Student Welfare', emoji: '🤝' },
  { value: 'other', label: 'Other', emoji: '🎒' },
] as const;

/** Why a fee line was reduced. Drives the separate lines on a receipt. */
export const BENEFIT_TYPES = [
  { value: 'plain', label: 'Discount' },
  { value: 'scholarship', label: 'Scholarship' },
  { value: 'sibling', label: 'Sibling Discount' },
  { value: 'merit', label: 'Merit / Academic Scholarship' },
  { value: 'staff_child', label: 'Staff Child Concession' },
  { value: 'early_payment', label: 'Early Payment Discount' },
  { value: 'annual_payment', label: 'Annual Payment Discount' },
  { value: 'transport', label: 'Transport Concession' },
  { value: 'hostel', label: 'Hostel Concession' },
  { value: 'concession', label: 'Special Concession' },
  { value: 'waiver', label: 'Fee Waiver' },
  { value: 'fine_waiver', label: 'Fine Waiver' },
] as const;

export interface Facility {
  id: number; name: string; code: string;
  category: string; category_display: string; description: string;
  is_fee_applicable: boolean; fee_head: number | null; fee_head_name: string;
  requires_approval: boolean; is_active: boolean; sort_order: number;
  enrolled_count: number; created_at: string; updated_at: string;
}

export interface StudentFacility {
  id: number; student: number; student_name: string; admission_no: string; class_name: string;
  facility: number; facility_name: string; facility_code: string;
  facility_category: string; facility_emoji: string; fee_head_name: string;
  academic_year: number; academic_year_name: string;
  start_date: string | null; end_date: string | null;
  status: 'pending' | 'active' | 'rejected' | 'ended';
  status_display: string; is_live: boolean;
  detail: string; remarks: string; created_by_name: string;
  approved_by: number | null; approved_at: string | null; rejection_reason: string;
  created_at: string; updated_at: string;
}

export interface FacilitySummary {
  total: number; pending: number;
  by_facility: { facility_id: number; name: string; category: string; count: number }[];
  by_category: { category: string; count: number }[];
}

export interface FacilityReportRow {
  student_id: number; admission_no: string; student_name: string;
  class_name: string; section_name: string;
  facility: string; facility_code: string; category: string; detail: string;
  status: string; start_date: string | null; end_date: string | null; is_live: boolean;
  fee_head: string; is_fee_applicable: boolean;
}

export interface FacilityReport {
  count: number; results: FacilityReportRow[];
  summary: { live: number; pending: number; fee_applicable: number };
}

export interface BenefitReport {
  by_benefit: { benefit_type: string; total: number; lines: number; students: number }[];
  by_fee_head: { fee_head_name: string; total: number; lines: number }[];
  fine_waived: { total: number; count: number };
  grand_total: number;
}

// ===== NOTIFICATION =====
export interface SMSLog {
  id: number; recipient: string; message: string;
  gateway: string; status: string; response: string; created_at: string;
}

export interface EmailLog {
  id: number; recipient: string; subject: string; body: string;
  status: string; response: string; created_at: string;
}

export interface Notification {
  id: number; title: string; message: string;
  recipient_user: number | null; recipient_role: string;
  is_read: boolean; read_at: string | null;
  notification_type: string; link: string; created_at: string;
}

export interface SMSTemplate {
  id: number; name: string; content: string; is_active: boolean;
}

export interface EmailTemplate {
  id: number; name: string; subject: string; body: string; is_active: boolean;
}

// ===== NEW: CERTIFICATES =====
export interface CertificateTemplate {
  id: number; name: string; certificate_type: string; content: string; is_active: boolean;
}

export interface Certificate {
  id: number; certificate_no: string; student: number; student_name: string;
  certificate_type: string; certificate_type_display: string; template: number | null;
  issue_date: string; issue_date_bs: string; academic_year: number | null;
  status: string; status_display: string; remarks: string; generated_pdf: string | null;
}

// ===== NEW: AUDIT LOG =====
export interface AuditLog {
  id: number; user: number | null; user_name: string; user_role: string;
  action: string; module: string; model_name: string; record_type: string;
  object_id: string; object_repr: string; changes: any;
  before_data: any; after_data: any;
  ip_address: string; user_agent: string; browser: string; os: string;
  device: string; device_type: string; session_id: string;
  request_url: string; http_method: string; response_status: number | null;
  execution_time: number | null; page: string; description: string;
  remarks: string; created_at: string;
}

export interface LoginHistory {
  id: number; user: number | null; user_name: string; user_role: string;
  user_full_name: string; user_email: string;
  ip_address: string; user_agent: string;
  browser: string; browser_version: string;
  os: string; os_version: string;
  device: string; device_type: string;
  location: string; country: string; city: string;
  network_type: string;
  is_success: boolean; login_status: string;
  failure_reason: string; auth_method: string;
  session_id: string; session_key: string;
  remember_me: boolean;
  login_at: string; logout_at: string | null;
  session_duration: number; is_active_session: boolean;
}

export interface UserSession {
  id: number; user: number; user_name: string; user_role: string; user_full_name: string;
  session_id: string; ip_address: string; user_agent: string;
  browser: string; os: string; device: string; device_type: string;
  current_module: string; current_page: string;
  status: string; login_at: string; last_activity: string;
  idle_time: number; created_at: string;
}

export interface SecurityLog {
  id: number; user: number | null; user_name: string; user_role: string;
  event_type: string; severity: string; description: string;
  ip_address: string; user_agent: string;
  browser: string; os: string; device: string;
  location: string; session_id: string;
  request_url: string; http_method: string;
  details: any; is_resolved: boolean;
  resolved_by: number | null; resolved_at: string | null;
  created_at: string;
}

export interface UserActivityLog {
  id: number; user: number | null; user_name: string; user_role: string;
  user_full_name: string; module: string; page: string;
  action_type: string; description: string;
  previous_value: any; new_value: any;
  record_id: string; ip_address: string;
  browser: string; os: string; device: string; device_type: string;
  session_id: string; created_at: string;
}

export interface AuditDashboard {
  total_users: number; active_users_today: number; logged_in_now: number;
  failed_logins_today: number; successful_logins_today: number;
  locked_accounts: number; disabled_accounts: number;
  new_users_this_month: number;
  total_activities: number; total_security_events: number; unresolved_security: number;
  login_trend: { date: string; label: string; success: number; failed: number; total: number }[];
  hourly_activity: { hour: number; label: string; count: number }[];
  device_distribution: { device_type: string; count: number }[];
  browser_distribution: { browser: string; count: number }[];
  os_distribution: { os: string; count: number }[];
  recent_activities: AuditLog[];
  top_users: { username: string; role: string; login_count: number }[];
}

// ===== NEW: RBAC =====
export interface Permission {
  id: number; codename: string; name: string; module: string;
}

export interface Role {
  id: number; name: string; is_system: boolean; permission_ids?: number[];
}

// ===== NEW: BACKUP =====
export interface DatabaseBackup {
  id: number; name: string; backup_type: string; file: string | null;
  file_size: number; file_size_display: string; status: string;
  notes: string; created_by_name: string; created_at: string;
}

// ===== NEW: STUDENT SUB-MODELS =====
export interface Guardian {
  id: number; student: number; name: string; relation: string;
  occupation: string; phone: string; email: string; address: string;
  is_primary: boolean; photo: string | null;
}

export interface StudentDocument {
  id: number; student: number; document_type: string; title: string;
  file: string; verified: boolean; remarks: string; uploaded_at: string;
}

export interface StudentMedical {
  id: number; student: number; blood_group: string; height: number | null;
  weight: number | null; allergies: string; medical_conditions: string;
  emergency_contact: string; emergency_phone: string;
}

export interface StudentPromotion {
  id: number; student: number; from_class: number; from_class_name: string;
  to_class: number; to_class_name: string; result: string; remarks: string;
}

// ===== NEW: ACCOUNTING REPORTS =====
export interface TrialBalance {
  accounts: { account_code: string; account_name: string; account_type: string; debit: string; credit: string }[];
  total_debit: string; total_credit: string;
}

export interface IncomeStatement {
  income: { code: string; name: string; total: string }[];
  expenses: { code: string; name: string; total: string }[];
  total_income: string; total_expense: string; gross_profit: string; net_profit: string; status: string;
}

export interface BalanceSheet {
  assets: { code: string; name: string; amount: string }[];
  liabilities: { code: string; name: string; amount: string }[];
  equity: { code: string; name: string; amount: string }[];
  current_profit: string;
  total_assets: string; total_liabilities: string; total_equity: string; total_liabilities_equity: string;
  status: string;
}

// ===== NEW: PORTAL =====
export interface PortalStudentProfile {
  id: number; admission_no: string; roll_no: string;
  first_name: string; middle_name: string; last_name: string; full_name: string;
  date_of_birth: string; gender: string; blood_group: string;
  phone: string; email: string; address: string; photo: string | null;
  current_class_name: string; section_name: string; academic_year_name: string;
  father_name: string; mother_name: string; guardian_name: string; guardian_phone: string;
  is_bus_holder: boolean; is_scholarship: boolean;
}

// ===== NEW: BRANCH =====
export interface Branch {
  id: number;
  name: string;
  address: string;
  phone: string;
  email: string;
  is_main: boolean;
  is_active: boolean;
}

// ===== NEW: QUICK ACTION =====
export interface QuickAction {
  id: number;
  label: string;
  icon: string;
  route: string;
  color: string;
  order: number;
  is_active: boolean;
}

// ===== NEW: FEE CATEGORY =====
export interface FeeCategory {
  id: number;
  name: string;
  description: string;
  is_active: boolean;
}

// ===== NEW: DISCOUNT =====
export interface Discount {
  id: number;
  name: string;
  discount_type: 'percentage' | 'fixed';
  value: number;
  is_active: boolean;
  description: string;
}

// ===== NEW: FINE =====
export interface Fine {
  id: number;
  name: string;
  fine_type: 'daily' | 'weekly' | 'monthly' | 'fixed';
  amount: number;
  is_active: boolean;
  description: string;
}

// ===== NEW: SCHOLARSHIP =====
export interface Scholarship {
  id: number;
  student: number;
  scholarship_type: 'full' | 'partial' | 'merit' | 'need' | 'sports' | 'other';
  amount: number;
  percentage: number | null;
  academic_year: number;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
  remarks: string;
}

// ===== NEW: ADMISSION APPLICATION =====
export interface AdmissionApplication {
  id: number;
  application_no: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  date_of_birth: string;
  gender: string;
  phone: string;
  email: string;
  address: string;
  applying_for_class: number;
  previous_school: string;
  father_name: string;
  father_phone: string;
  mother_name: string;
  mother_phone: string;
  guardian_name: string;
  guardian_phone: string;
  status: 'pending' | 'reviewing' | 'accepted' | 'rejected' | 'waitlisted';
  remarks: string;
  applied_date: string;
}

// ===== NEW: BANK ACCOUNT =====
export interface BankAccount {
  id: number;
  bank_name: string;
  account_name: string;
  account_no: string;
  account_type: 'savings' | 'current' | 'fixed_deposit' | 'loan';
  branch: string;
  opening_balance: number;
  current_balance: number;
  is_active: boolean;
}

// ===== NEW: LEAVE TYPE =====
export interface LeaveType {
  id: number;
  name: string;
  code: string;
  days_per_year: number;
  is_paid: boolean;
  is_carry_forward: boolean;
  is_active: boolean;
  description: string;
}

// ===== NEW: EMPLOYEE LEAVE =====
export interface EmployeeLeave {
  id: number;
  employee: number;
  leave_type: number;
  start_date: string;
  end_date: string;
  total_days: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  document: string | null;
  remarks: string;
}

// ===== NEW: SUPPLIER =====
export interface Supplier {
  id: number;
  name: string;
  company: string;
  phone: string;
  email: string;
  address: string;
  pan_no: string;
  is_active: boolean;
}

export interface CASTerm { id: number; name: string; code: string; academic_year: number; academic_year_name?: string; order: number; start_date: string | null; start_date_bs: string; end_date: string | null; end_date_bs: string; is_current: boolean; status: string; }
export interface CASRubricLevel { id: number; score: number; label: string; label_ne: string; min_avg: number; max_avg: number; color: string; description: string; academic_year: number | null; }
export interface LearningIndicator { id: number; academic_year: number | null; class_room: number; class_room_name?: string; subject: number; subject_name?: string; indicator_code: string; indicator_name: string; description: string; category: string; weight: number; order: number; is_active: boolean; }
export interface AssessmentFramework { id: number; name: string; academic_year: number; class_room: number; class_room_name?: string; subject: number; subject_name?: string; term: number; term_name?: string; status: string; calculation_note: string; items?: { id: number; indicator: number; indicator_code?: string; indicator_name?: string; effective_weight?: number; weight_override: number | null; order: number }[]; }
export interface CASBatch { id: number; academic_year: number; class_room: number; class_room_name?: string; section: number | null; section_name?: string; subject: number; subject_name?: string; term: number; term_name?: string; assessment_type: string; assessment_date: string; assessment_date_bs: string; status: string; remarks: string; assessments_count?: number; }
export interface CASMatrixScore { id?: number; student: number; indicator: number; score: number; remarks?: string; }
export interface CASMatrixResponse { academic_year: number; batch: CASBatch | null; students: Student[]; indicators: LearningIndicator[]; scores: CASMatrixScore[]; rubric: CASRubricLevel[]; }
export interface CASNeedsAttention { student_id: number; full_name: string; roll_no: string; band: string; average: number | null; level: string; weak_subjects: string[]; }
export interface CASDashboardResponse { academic_year: number; counts: { total: number; excellent: number; good: number; attention: number; remedial: number; pending: number }; needs_attention: CASNeedsAttention[]; rubric: CASRubricLevel[]; }
export interface CASSubjectProgress { subject_id: number; subject_name: string; average: number | null; percent: number | null; level: string; level_ne: string; count: number; needs_support: boolean; remedial_used?: boolean; }
export interface CASProgressResponse { student_id: number; admission_no: string; full_name: string; roll_no: string; band: string; overall: { average: number | null; percent: number | null; level: string; level_ne: string; count: number; needs_support: boolean }; subjects: CASSubjectProgress[]; attendance: { total_days: number; present_days: number; absent_days: number; pct: number } | null; remedials?: RemedialAssessment[]; rank?: number | null; }
export interface CASClassReportResponse { academic_year: number; total: number; passed: number; pass_rate: number; students: CASProgressResponse[]; }
export interface RemedialAssessment { id: number; student: number; student_name?: string; original_assessment: number | null; subject: number; subject_name?: string; indicator: number; indicator_code?: string; indicator_name?: string; term: number; term_name?: string; academic_year: number; original_score: number; remedial_score: number | null; remedial_date: string | null; remedial_date_bs: string; activity: string; remarks: string; status: string; final_score?: number; }

export interface CASAssessment { id: number; batch: number; student: number; student_name?: string; roll_no?: string; admission_no?: string; indicator: number; indicator_code?: string; indicator_name?: string; score: number; remarks: string; }

// ===== DIGITAL SCHOOL BELL =====
export interface BellSound {
  id: number; name: string;
  sound_type: 'NORMAL' | 'PERIOD' | 'BREAK' | 'START' | 'END' | 'EMERGENCY' | 'EXAM' | 'CUSTOM';
  file: string | null; file_url?: string | null;
  is_default: boolean; is_active: boolean; default_duration: number;
}
export interface SpecialSchedule {
  id: number; name: string; description: string; is_active: boolean;
  priority: number; start_date: string | null; end_date: string | null;
}
export interface BellSchedule {
  id: number; name: string;
  bell_type: 'START' | 'PERIOD' | 'BREAK' | 'END' | 'EMERGENCY' | 'EXAM_START' | 'EXAM_END' | 'WARNING' | 'CUSTOM';
  start_time: string; end_time: string | null;
  days: number[]; sound: number | null;
  sound_name?: string; sound_file_url?: string | null; special_name?: string;
  duration: number; is_active: boolean; priority: number; remarks: string;
  special_schedule: number | null;
}
export interface BellSettings {
  id?: number; is_enabled: boolean; master_volume: number;
  default_sound: number | null; default_duration: number; auto_start: boolean;
  timezone: string; allow_duplicate_time: boolean;
  require_bell_device: boolean; exam_mode: boolean;
}
export interface BellTodayResponse {
  date: string; weekday: number; server_time: string;
  is_holiday: boolean; holiday_name: string; is_working_day: boolean;
  bell_enabled: boolean; special_schedule: SpecialSchedule | null;
  bells: BellSchedule[]; played_ids: number[]; next: BellSchedule | null;
  suppressed: boolean; suppress_reason: string;
}
export interface BellExecutionLog {
  id: number; bell_schedule: number | null; bell_name: string;
  scheduled_time: string | null; triggered_at: string; execution_date: string;
  trigger_type: 'AUTOMATIC' | 'MANUAL' | 'TEST' | 'EMERGENCY';
  status: string; sound_name: string; device_id: string; remarks: string;
}
export interface BellNotice {
  id: number; title: string; message: string;
  notice_type: string; is_active: boolean; show_on_kiosk: boolean;
  start_date: string | null; end_date: string | null; is_live?: boolean;
}
export interface BellDevice {
  device_id: string; name: string; location: string;
  is_bell_device: boolean; is_online: boolean; last_seen: string | null;
}
export interface BellReportSummary {
  from: string; to: string; total: number;
  by_trigger: { trigger_type: string; count: number }[];
  by_status: { status: string; count: number }[];
  per_day: { execution_date: string; total: number }[];
}
export interface BellCalendarDay {
  date: string; weekday: number; day_name: string;
  is_holiday: boolean; holiday_name: string;
  is_working_day: boolean; bell_off: boolean;
  bells: BellSchedule[];
}
