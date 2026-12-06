import api from './client';
import type {
  LoginResponse, User, AcademicYear, ClassRoom, Section, Student, FeeHead,
  FeeStructure, Invoice, Payment, Expense, Income, OutstandingResult, DashboardData,
  PaginatedResponse, StudentType, StudentBatch, StudentGroup, StudentSubtype,
  StudentCaste, StudentHobby, GuardianRelation, GuardianGroup,
  Faculty, Level, Program, DocumentName,
  SchoolProfile, FiscalYear, Holiday, WorkingDay, TimeSlot, Session, Routine,
  Attendance, LeaveRequest, ExamType, Exam, Subject, MarksEntry, Grade, Division, ProgressCard,
  Remark, ExtraSubjectMark, ExamRoutine, ExamPlacement, ClassRoutine, CASActivity, CASMark, LearningEvaluation,
  AcademicReportResponse,
  CASTerm, CASRubricLevel, LearningIndicator, AssessmentFramework, CASBatch, CASAssessment,
  CASMatrixResponse, CASDashboardResponse, CASProgressResponse, CASClassReportResponse, RemedialAssessment,
  ChartOfAccount, Voucher, LedgerReport, BankReconciliation,
  Department, Designation, Employee, TeacherSubjectAssignment, SalaryStructure, Payslip, Allowance, Deduction,
  StaffType, EmploymentType, Shift, StaffDocumentType, TrainingType, PerformanceCriterion,
  PayslipPreview, GenerateResult, BulkDeleteResult, RollOverResult, CreateMissingResult,
  GenerateMissingResult, PaySalaryInput, PaySalaryResult,
  OutstandingReport, PaymentBatch, PaymentBatchDetail, BatchSlipsDetail, TeacherLedger, SalaryAdvance,
  SalaryRegister, StaffDeduction, PayrollDeduction, StaffLoan, AddManualDeductionInput,
  ContractType, ExitType, HRSetting, EmployeeQualification, EmployeeDocument, EmployeeTraining,
  PerformanceEvaluation, EmployeeContract, EmployeeTransfer, ClearanceRecord, EmployeeExit,
  HRAsset, AssetAssignment, LeaveBalance, StaffProfile, StaffDashboard,
  InventoryCategory, Product, StockMovement, Purchase,
  Publisher, Author, Book, BookIssueReturn,
  BookCopy, LibraryCategory, LibrarySubject, LibraryLanguage, LibraryLocation,
  LibraryRack, LibraryShelf, MembershipRule, LibraryMember, LibraryIssue, LibraryReturnResult,
  LibraryFine, LibraryFinePayment, LibraryReservation, LibraryLostBook,
  LibraryDamageRecord, LibrarySupplier, LibraryAcquisition, LibraryDonation,
  LibraryStockVerification, LibraryStockItem, LibraryVisit, LibrarySetting,
  LibraryAuditLog,
  Vehicle, Driver, Route, Stop, Trip, TransportAllocation, FuelLog,
  TransportFeeSetup, FareRow, FareGridRoute, TransportSettings, FareSlab, FarePreview,
  HostelBuilding, HostelRoom, HostelBed, HostelAllocation, HostelFoodMenu, HostelAttendance,
  HostelFeeSetup, HostelOccupancy,
  StudentFacilities, FacilitiesOverview, Facility, StudentFacility,
  FacilitySummary, FacilityReport, BenefitReport,
  SMSLog, EmailLog, Notification, SMSTemplate, EmailTemplate,
  Certificate, CertificateTemplate, AuditLog, LoginHistory,
  Permission, Role, DatabaseBackup, TrialBalance, IncomeStatement, BalanceSheet,
  PortalStudentProfile, Guardian, StudentDocument, StudentPromotion,
  Branch, QuickAction, FeeCategory, Discount, Fine, Scholarship, AdmissionApplication,
  BankAccount, LeaveType, EmployeeLeave, Supplier,
  OutstandingItem, StudentOutstanding,
  IncomeCategory, IncomeDashboard, IncomeReportRow, IncomeJournal, IncomeReceiptData,
} from '../types';

/** Form payloads are looser than the response type: a controlled `<input>`
 *  yields strings for number/decimal fields, and the backend coerces them.
 *  `Partial<T> & Record<string, any>` keeps field autocomplete while accepting
 *  what the forms actually send. */
export type CrudInput<T> = Partial<T> & Record<string, any>;

function crud<T>(basePath: string) {
  return {
    list: (params?: Record<string, any>) =>
      api.get<PaginatedResponse<T>>(`${basePath}`, { params }),
    get: (id: number) => api.get<T>(`${basePath}${id}/`),
    create: (data: CrudInput<T>) => api.post<T>(`${basePath}`, data),
    update: (id: number, data: CrudInput<T>) => api.patch<T>(`${basePath}${id}/`, data),
    delete: (id: number) => api.delete(`${basePath}${id}/`),
    /** Alias for `delete`, so calling code can read either way. */
    remove: (id: number) => api.delete(`${basePath}${id}/`),
  };
}

export const auth = {
  login: (username: string, password: string) =>
    api.post<LoginResponse>('/auth/login/', { username, password }),
  profile: () => api.get<User>('/auth/profile/'),
};

/** One row the import could not save, carrying the sheet's own row number. */
export type StudentImportRowError = { row: number; student?: string; error: string };

export type StudentImportResult = {
  /** Rows that held any data (header excluded). */
  total_rows: number;
  /** Students created - or, under validate_only, rows that would be created. */
  created: number;
  /** Students whose details were refreshed when updateExisting was on. */
  updated: number;
  /** Rows skipped because their admission_no already exists. */
  skipped: number;
  validate_only: boolean;
  errors: StudentImportRowError[];
  /** Headers the importer did not recognise; those columns were ignored. */
  unmapped_columns: string[];
};

export const students = {
  list: (params?: Record<string, any>) =>
    api.get<PaginatedResponse<Student>>('/students/', { params }),
  get: (id: number) => api.get<Student>(`/students/${id}/`),
  create: (data: Partial<Student>) => api.post<Student>('/students/', data),
  update: (id: number, data: Partial<Student>) => api.patch<Student>(`/students/${id}/`, data),
  delete: (id: number) => api.delete(`/students/${id}/`),
  bulkDelete: (ids: number[]) => api.post<{ deleted: number; message: string }>('/students/bulk_delete/', { ids }),
  /** Renumber roll numbers to 1..n inside each class of a session. */
  renumberRolls: (academic_year: number, class_room?: number) =>
    api.post<{ detail: string; renumbered: number; classes: number }>('/students/renumber_rolls/', {
      academic_year,
      ...(class_room ? { class_room } : {}),
    }),
  perClassStats: (params?: Record<string, any>) =>
    api.get<{ class_id: number; class_name: string; total: number; male: number; female: number }[]>('/students/per_class_stats/', { params }),
  /** Preview of the admission number the next student will be given. */
  nextAdmissionNo: () => api.get<{ admission_no: string }>('/students/next_admission_no/'),
  /** One student's facilities, each with what it costs. Read-only - the modules
   *  that own a facility are where it is changed. */
  facilities: (id: number, params?: Record<string, any>) =>
    api.get<StudentFacilities>(`/students/${id}/facilities/`, { params }),
  /** Enrolment across the roll, plus the counts for the header. Enrolment only:
   *  the money is resolved per student, which only makes sense for one of them. */
  facilitiesOverview: (params?: Record<string, any>) =>
    api.get<FacilitiesOverview>('/students/facilities/', { params }),
  /** Bulk-create from an Excel sheet. `validateOnly` runs every check and
   *  saves nothing, so the dialog can show row failures before committing. */
  importExcel: (file: File, opts: { academic_year?: number; validateOnly?: boolean; updateExisting?: boolean } = {}) => {
    const fd = new FormData();
    fd.append('file', file);
    if (opts.academic_year) fd.append('academic_year', String(opts.academic_year));
    if (opts.validateOnly) fd.append('validate_only', '1');
    if (opts.updateExisting) fd.append('update_existing', '1');
    // Never set multipart's Content-Type by hand: axios has to add the
    // boundary itself (same rule as the photo uploads).
    return api.post<StudentImportResult>('/students/import_excel/', fd);
  },
  /** Blank .xlsx listing every column the import understands. */
  importTemplate: () =>
    api.get('/students/import_template/', { responseType: 'blob' }),
};

export const academicYears = {
  list: () => api.get<PaginatedResponse<AcademicYear>>('/students/academic-years/'),
  current: () => api.get<AcademicYear>('/students/academic-years/?is_current=true'),
  create: (data: Partial<AcademicYear>) => api.post<AcademicYear>('/students/academic-years/', data),
  update: (id: number, data: Partial<AcademicYear>) => api.patch<AcademicYear>(`/students/academic-years/${id}/`, data),
  delete: (id: number) => api.delete(`/students/academic-years/${id}/`),
  // Copy fee/CAS/payroll/transport configuration from the previous session.
  carryForward: (id: number, fromAcademicYear?: number) =>
    api.post<{ from: string; to: string; total: number; created: Record<string, number> }>(
      `/students/academic-years/${id}/carry-forward/`,
      fromAcademicYear ? { from_academic_year: fromAcademicYear } : {},
    ),
};

export const classrooms = {
  list: (params?: Record<string, any>) => api.get<PaginatedResponse<ClassRoom>>('/students/classrooms/', { params }),
  create: (data: Partial<ClassRoom>) => api.post<ClassRoom>('/students/classrooms/', data),
  update: (id: number, data: Partial<ClassRoom>) => api.patch<ClassRoom>(`/students/classrooms/${id}/`, data),
  delete: (id: number) => api.delete(`/students/classrooms/${id}/`),
};

export const sections = {
  list: (params?: Record<string, any>) =>
    api.get<PaginatedResponse<Section>>('/students/sections/', { params }),
  create: (data: Partial<Section>) => api.post<Section>('/students/sections/', data),
  update: (id: number, data: Partial<Section>) => api.patch<Section>(`/students/sections/${id}/`, data),
  delete: (id: number) => api.delete(`/students/sections/${id}/`),
};

export const studentTypes = {
  list: () => api.get<PaginatedResponse<StudentType>>('/students/types/'),
  create: (data: Partial<StudentType>) => api.post<StudentType>('/students/types/', data),
  delete: (id: number) => api.delete(`/students/types/${id}/`),
};

export const studentBatches = {
  list: () => api.get<PaginatedResponse<StudentBatch>>('/students/batches/'),
  create: (data: Partial<StudentBatch>) => api.post<StudentBatch>('/students/batches/', data),
  delete: (id: number) => api.delete(`/students/batches/${id}/`),
};

export const studentGroups = {
  list: () => api.get<PaginatedResponse<StudentGroup>>('/students/groups/'),
  create: (data: Partial<StudentGroup>) => api.post<StudentGroup>('/students/groups/', data),
  delete: (id: number) => api.delete(`/students/groups/${id}/`),
};

export const studentSubtypes = {
  list: () => api.get<PaginatedResponse<StudentSubtype>>('/students/subtypes/'),
  create: (data: Partial<StudentSubtype>) => api.post<StudentSubtype>('/students/subtypes/', data),
  delete: (id: number) => api.delete(`/students/subtypes/${id}/`),
};

export const studentCastes = {
  list: () => api.get<PaginatedResponse<StudentCaste>>('/students/castes/'),
  create: (data: Partial<StudentCaste>) => api.post<StudentCaste>('/students/castes/', data),
  delete: (id: number) => api.delete(`/students/castes/${id}/`),
};

export const studentHobbies = {
  list: () => api.get<PaginatedResponse<StudentHobby>>('/students/hobbies/'),
  create: (data: Partial<StudentHobby>) => api.post<StudentHobby>('/students/hobbies/', data),
  delete: (id: number) => api.delete(`/students/hobbies/${id}/`),
};

export const guardianRelations = {
  list: () => api.get<PaginatedResponse<GuardianRelation>>('/students/guardian-relations/'),
  create: (data: Partial<GuardianRelation>) => api.post<GuardianRelation>('/students/guardian-relations/', data),
  delete: (id: number) => api.delete(`/students/guardian-relations/${id}/`),
};

export const guardianGroups = {
  list: () => api.get<PaginatedResponse<GuardianGroup>>('/students/guardian-groups/'),
  create: (data: Partial<GuardianGroup>) => api.post<GuardianGroup>('/students/guardian-groups/', data),
  delete: (id: number) => api.delete(`/students/guardian-groups/${id}/`),
};

export const faculties = crud<Faculty>('/students/faculties/');
export const levels = crud<Level>('/students/levels/');
export const programs = crud<Program>('/students/programs/');

export const feeHeads = {
  list: (params?: Record<string, any>) =>
    api.get<PaginatedResponse<FeeHead>>('/fees/heads/', { params }),
  create: (data: Partial<FeeHead>) => api.post<FeeHead>('/fees/heads/', data),
  update: (id: number, data: Partial<FeeHead>) => api.patch<FeeHead>(`/fees/heads/${id}/`, data),
  syncStructures: (id: number, data: { academic_year?: number }) =>
    api.post(`/fees/heads/${id}/sync_fee_structures/`, data),
  delete: (id: number) => api.delete(`/fees/heads/${id}/`),
};

export const feeStructures = {
  list: (params?: Record<string, any>) =>
    api.get<PaginatedResponse<FeeStructure>>('/fees/structure/', { params }),
  create: (data: Partial<FeeStructure>) =>
    api.post<FeeStructure>('/fees/structure/', data),
  update: (id: number, data: Partial<FeeStructure>) =>
    api.patch<FeeStructure>(`/fees/structure/${id}/`, data),
  delete: (id: number) => api.delete<FeeStructure>(`/fees/structure/${id}/`),
  bulkCreate: (structures: Partial<FeeStructure>[]) =>
    api.post('/fees/structure/bulk_create/', { structures }),
  resetFinancials: (data: { class_room: number; academic_year: number; dry_run?: boolean }) =>
    api.post('/fees/structure/reset-financials/', data),
};

export const invoices = {
  list: (params?: Record<string, any>) =>
    api.get<PaginatedResponse<Invoice>>('/fees/invoices/', { params }),
  get: (id: number) => api.get<Invoice>(`/fees/invoices/${id}/`),
  delete: (id: number) => api.delete(`/fees/invoices/${id}/`),
  stats: (params?: Record<string, any>) =>
    api.get<{ students: Record<string, { total_fee: number; total_paid: number; total_due: number; fully_paid: boolean; total_refunded?: number; status: string }>; fee_heads: { id: number; name: string; total: number }[]; grand_total: number; monthly: { month: string; gross: number; discount: number; fine: number; paid: number; net: number; due: number }[] }>('/fees/invoices/stats/', { params }),
  generate: (data: any) => api.post('/fees/invoices/generate/', data),
  addRefund: (id: number, data: any) =>
    api.post(`/fees/invoices/${id}/add_refund/`, data),
  /**
   * Agree not to collect some or all of a line's fine. Kept apart from
   * discount: nothing was given off the fee, the penalty just is not enforced.
   * Omit `amount` to waive whatever is left of the fine.
   */
  waiveFine: (data: { invoice_id: number; item_id: number; amount?: number | string; reason: string }) =>
    api.post<{
      id: number; fine: string; fine_waived: string; remaining_fine: string;
      net_amount: string; invoice_status: string;
    }>('/fees/invoices/waive-fine/', data),
  studentOutstanding: (studentId: number, academicYearId: number, currentMonth?: string) =>
    api.get<StudentOutstanding>('/fees/invoices/student_outstanding/', { params: { student_id: studentId, academic_year: academicYearId, current_bs_month: currentMonth } }),
  feeCalculation: (studentId: number, academicYearId: number, currentBsMonth?: string) =>
    api.get<any>('/fees/invoices/fee_calculation/', { params: { student_id: studentId, academic_year: academicYearId, current_bs_month: currentBsMonth } }),
  studentBill: (studentId: number, academicYearId: number, opts?: { billing_month?: string; payment_amount?: number; discount?: number; fine?: number }) =>
    api.get<any>('/fees/invoices/student_bill/', { params: { student_id: studentId, academic_year: academicYearId, billing_month: opts?.billing_month, payment_amount: opts?.payment_amount ?? 0, discount: opts?.discount ?? 0, fine: opts?.fine ?? 0 } }),
  examMonths: (academicYearId: number) =>
    api.get<{ exam_months: string[] }>('/fees/invoices/exam_months/', { params: { academic_year: academicYearId } }),
  monthlyRegister: (params?: Record<string, any>) =>
    api.get<{ results: any[]; months: string[]; total_students: number }>('/fees/invoices/monthly_register/', { params }),
  resetStudentFinancials: (data: { student_id: number; academic_year: number; dry_run?: boolean }) =>
    api.post('/fees/invoices/reset-student-financials/', data),
  resetStudentAllSessions: (data: { student_id: number; dry_run?: boolean }) =>
    api.post('/fees/invoices/reset-student-all-sessions/', data),
  deleteItems: (data: { student_id: number; academic_year: number; items: { fee_head_id: number; month: string; invoice_id?: number }[] }) =>
    api.post('/fees/invoices/delete-items/', data),
  restoreItems: (data: { student_id: number; academic_year: number; items: { fee_head_id: number; month: string }[] }) =>
    api.post('/fees/invoices/restore-items/', data),
  studentLedger: (params: { student: number | string; academic_year?: number | string }) =>
    api.get<{ student: { id: number; full_name: string; admission_no: string; roll_no: string; class_name: string; section_name: string; guardian_name: string; guardian_relation: string; phone: string }; academic_year_id: number; academic_year_name: string; session_start: string; session_end: string; entries: { type: string; date: string; date_bs: string; ref: string; description: string; fee_head_id: number | null; fee_head_name: string; debit: string; credit: string; balance: string; payment_mode: string; payment_mode_display: string; receipt_no: string; received_by: string; transaction_id: string; remarks: string; refund_mode: string; refund_mode_display: string; reason: string; processed_by: string; reversal_remarks: string; reversed_by: string }[]; summary: Record<string, number | string> }>('/fees/invoices/student_ledger/', { params }),
};

export const carryForwardDues = {
  list: (params?: Record<string, any>) =>
    api.get('/fees/carry-forward-dues/', { params }),
  get: (id: number) => api.get(`/fees/carry-forward-dues/${id}/`),
};

export const payments = {
  list: (params?: Record<string, any>) =>
    api.get<PaginatedResponse<Payment>>('/payments/', { params }),
  get: (id: number) => api.get<Payment>(`/payments/${id}/`),
  record: (data: any) => api.post('/payments/record/', data),
  bulkRecord: (data: any) => api.post('/payments/bulk_record/', data),
  reverse: (id: number, remarks?: string) =>
    api.post(`/payments/${id}/reverse/`, { remarks: remarks || '' }),
  hide: (id: number) => api.post(`/payments/${id}/hide/`),
  receipt: (id: number) =>
    api.get(`/payments/${id}/receipt/`),
  delete: (id: number) => api.delete(`/payments/${id}/`),
  todayCollection: () =>
    api.get<{ date: string; total_collected: number; total_expenses: number; total_refunded: number; net_income: number; payment_count: number; expense_count: number; refund_count: number; payments: any[]; expenses: any[]; refunds: any[] }>('/payments/today_collection/'),
  carryForwardDues: (params: { student_id: number; academic_year_id: number }) =>
    api.get<{ carry_forward_dues: any[]; total_previous_due: number }>('/payments/carry_forward_dues/', { params }),
};

export const expenses = {
  list: (params?: Record<string, any>) =>
    api.get<PaginatedResponse<Expense>>('/fees/expenses/', { params }),
  /** Backend SQL aggregation — accurate beyond the first page of expenses. */
  categories: (params?: Record<string, any>) =>
    api.get<Array<{ id: number; name: string; count: number; total: number }>>(
      '/fees/expenses/categories/', { params }),
  create: (data: Partial<Expense>) => api.post<Expense>('/fees/expenses/', data),
  update: (id: number, data: Partial<Expense>) => api.patch<Expense>(`/fees/expenses/${id}/`, data),
  delete: (id: number) => api.delete(`/fees/expenses/${id}/`),
};

export const incomeCategories = {
  list: (params?: Record<string, any>) =>
    api.get<PaginatedResponse<IncomeCategory>>('/income/categories/', { params }),
  get: (id: number) => api.get<IncomeCategory>(`/income/categories/${id}/`),
  create: (data: Partial<IncomeCategory>) => api.post<IncomeCategory>('/income/categories/', data),
  update: (id: number, data: Partial<IncomeCategory>) => api.patch<IncomeCategory>(`/income/categories/${id}/`, data),
  delete: (id: number) => api.delete(`/income/categories/${id}/`),
};

export const incomes = {
  list: (params?: Record<string, any>) =>
    api.get<PaginatedResponse<Income>>('/income/transactions/', { params }),
  get: (id: number) => api.get<Income>(`/income/transactions/${id}/`),
  create: (data: Partial<Income>) => api.post<Income>('/income/transactions/', data),
  update: (id: number, data: Partial<Income>) => api.patch<Income>(`/income/transactions/${id}/`, data),
  delete: (id: number) => api.delete(`/income/transactions/${id}/`),
  approve: (id: number) => api.post<Income>(`/income/transactions/${id}/approve/`),
  post: (id: number) => api.post<Income>(`/income/transactions/${id}/post/`),
  cancel: (id: number, reason?: string) =>
    api.post<Income>(`/income/transactions/${id}/cancel/`, { reason: reason || '' }),
  reverse: (id: number, reason?: string) =>
    api.post<Income>(`/income/transactions/${id}/reverse/`, { reason: reason || '' }),
  updateChequeStatus: (id: number, data: Record<string, any>) =>
    api.post<Income>(`/income/transactions/${id}/update_cheque_status/`, data),
  receipt: (id: number) => api.get<IncomeReceiptData>(`/income/transactions/${id}/receipt/`),
  journal: (id: number) => api.get<IncomeJournal>(`/income/transactions/${id}/journal/`),
  dashboard: () => api.get<IncomeDashboard>('/income/dashboard/'),
  reports: (params: { group_by?: string; export?: string } & Record<string, any>) =>
    api.get<{ rows: IncomeReportRow[]; grand_total: number; count: number; group_by: string }>('/income/reports/', { params }),
  reportDownload: (params: Record<string, any>) =>
    api.get('/income/reports/', { params, responseType: 'blob' }),
};

export const refunds = {
  list: (params?: Record<string, any>) =>
    api.get<PaginatedResponse<any>>('/fees/refunds/', { params }),
  create: (data: any) => api.post('/fees/refunds/', data),
  delete: (id: number) => api.delete(`/fees/refunds/${id}/`),
};

export const reports = {
  dashboard: () => api.get<DashboardData>('/reports/dashboard/'),
  outstanding: (params?: Record<string, any>) =>
    api.get<{ results: OutstandingResult[]; summary: any }>('/reports/outstanding/', { params }),
  collection: (params?: Record<string, any>) =>
    api.get('/reports/collection/', { params }),
  carryForwardDues: (params?: Record<string, any>) =>
    api.get<{ results: any[]; summary: any }>('/reports/carry-forward-dues/', { params }),
};

// ===== SCHOOL SETUP =====
export const schoolSetup = {
  getProfile: () => api.get<SchoolProfile>('/school/school-profile/1/'),
  updateProfile: (data: Partial<SchoolProfile> | FormData) => api.patch<SchoolProfile>('/school/school-profile/1/', data),
  fiscalYears: crud<FiscalYear>('/school/fiscal-years/'),
  holidays: crud<Holiday>('/school/holidays/'),
  workingDays: crud<WorkingDay>('/school/working-days/'),
  timeSlots: crud<TimeSlot>('/school/time-slots/'),
  sessions: crud<Session>('/school/sessions/'),
  routines: (params?: Record<string, any>) => api.get<PaginatedResponse<Routine>>('/school/routines/', { params }),
  quickActions: crud<QuickAction>('/school/quick-actions/'),
  documentNames: crud<DocumentName>('/students/document-names/'),
  // Aliases for backward compatibility - use standalone exports for new code
  batches: crud<StudentBatch>('/students/batches/'),
  faculties: crud<Faculty>('/students/faculties/'),
  levels: crud<Level>('/students/levels/'),
  programs: crud<Program>('/students/programs/'),
  classrooms: crud<ClassRoom>('/students/classrooms/'),
  sections: crud<Section>('/students/sections/'),
  studentTypes: crud<StudentType>('/students/types/'),
  groups: crud<StudentGroup>('/students/groups/'),
  subtypes: crud<StudentSubtype>('/students/subtypes/'),
  castes: crud<StudentCaste>('/students/castes/'),
  hobbies: crud<StudentHobby>('/students/hobbies/'),
  guardianRelations: crud<GuardianRelation>('/students/guardian-relations/'),
  guardianGroups: crud<GuardianGroup>('/students/guardian-groups/'),
};

// ===== SIGNATURES =====
export type SignatureDesignation = 'principal' | 'vice_principal' | 'accountant';

export const signatureApi = {
  get: () => schoolSetup.getProfile(),
  update: (designation: SignatureDesignation, name: string, file?: File | null) => {
    const fd = new FormData();
    fd.append('designation', designation);
    fd.append('name', name || '');
    if (file) fd.append('signature_image', file);
    return api.patch<{ designation: SignatureDesignation; name: string; signature_image: string | null }>('/school/school-profile/signature/', fd);
  },
};

// ===== ATTENDANCE =====
export const attendanceApi = {
  list: (params?: Record<string, any>) => api.get<PaginatedResponse<Attendance>>('/attendance/attendances/', { params }),
  create: (data: Partial<Attendance>) => api.post<Attendance>('/attendance/attendances/', data),
  update: (id: number, data: Partial<Attendance>) => api.patch<Attendance>(`/attendance/attendances/${id}/`, data),
  delete: (id: number) => api.delete(`/attendance/attendances/${id}/`),
  bulkSave: (records: any[]) => api.post('/attendance/attendances/bulk_save/', { records }),
  leaves: crud<LeaveRequest>('/attendance/leaves/'),
  summaries: {
    list: (params?: Record<string, any>) => api.get('/attendance/summaries/', { params }),
    bulkSave: (records: any[]) => api.post('/attendance/summaries/bulk_save/', { records }),
    calculate: (data: { class_room: number; academic_year?: number }) => api.post('/attendance/summaries/calculate/', data),
  },
};

// ===== EXAMINATION =====
export const examApi = {
  examTypes: crud<ExamType>('/examination/exam-types/'),
  exams: crud<Exam>('/examination/exams/'),
  ensureExam: (data: { academic_year: number; class_room: number; exam_type: number }) =>
    api.post<Exam>('/examination/exams/ensure_exam/', data),
  deleteSessionData: (academic_year: number) =>
    api.post('/examination/exams/delete_session_data/', { academic_year }),
  subjects: crud<Subject>('/examination/subjects/'),
  marks: crud<MarksEntry>('/examination/marks/'),
  bulkMarks: (data: any) => api.post('/examination/marks/bulk_entry/', data),
  importExcel: (data: any) => api.post('/examination/marks/import_excel/', data),
  marksEntryData: (params: { academic_year: number; class_room: number; section?: number; exam_type: number; subject: number }) =>
    api.get<{ exam: Exam | null; students: any[]; marks: MarksEntry[]; subject: Subject }>('/examination/marks/marks_entry_data/', { params }),
  grades: crud<Grade>('/examination/grades/'),
  divisions: crud<Division>('/examination/divisions/'),
  progressCards: (params?: Record<string, any>) =>
    api.get<PaginatedResponse<ProgressCard>>('/examination/progress-cards/', { params }),
  generateProgress: (examId: number, params?: Record<string, any>) =>
    api.post(`/examination/exams/${examId}/generate_progress/`, null, { params }),
  academicReport: (params: { exam_id: number; class_room?: number; section?: number; student?: number; subject?: number; academic_year?: number }) =>
    api.get<AcademicReportResponse>(`/examination/exams/${params.exam_id}/academic_report/`, {
      params: {
        class_room: params.class_room || undefined,
        section: params.section || undefined,
        student: params.student || undefined,
        subject: params.subject || undefined,
        academic_year: params.academic_year || undefined,
      },
    }),
  remarks: crud<Remark>('/examination/remarks/'),
  extraSubjectMarks: crud<ExtraSubjectMark>('/examination/extra-subject-marks/'),
  /** Student exam register + seating: one placement row per student/session. */
  placements: crud<ExamPlacement>('/examination/exam-placements/'),
  bulkSavePlacements: (data: { academic_year: number; rows: Partial<ExamPlacement>[] }) =>
    api.post<{ saved: number; ids: number[] }>('/examination/exam-placements/bulk_save/', data),
  examRoutines: crud<ExamRoutine>('/examination/exam-routines/'),
  bulkExamRoutines: (data: { academic_year: number; rows: Partial<ExamRoutine>[] }) =>
    api.post<{ created: number; created_ids: number[]; skipped: any[]; duplicates: any[] }>(
      '/examination/exam-routines/bulk_create/',
      data,
    ),
    classRoutines: crud<ClassRoutine>('/examination/class-routines/'),
    bulkClassRoutines: (data: { academic_year: number; rows: Partial<ClassRoutine>[] }) =>
      api.post('/examination/class-routines/bulk_create/', data),
  casActivities: crud<CASActivity>('/examination/cas-activities/'),
  casMarks: crud<CASMark>('/examination/cas-marks/'),
  bulkCASMarks: (data: any) => api.post('/examination/cas-marks/bulk_entry/', data),
  learningEvaluations: crud<LearningEvaluation>('/examination/learning-evaluations/'),
  marksLedger: (data: { exam_id: number; student_ids: number[]; academic_year_id: number; class_room_id: number; section_id?: number }) =>
    api.post('/examination/marks-ledger/', data, { responseType: 'blob' }),
};

// ===== CAS (Continuous Assessment) =====
export const casApi = {
  terms: crud<CASTerm>('/cas/terms/'),
  seedDemo: (academic_year?: number) => api.post('/cas/terms/seed_demo/', { academic_year }),
  rubrics: crud<CASRubricLevel>('/cas/rubrics/'),
  seedRubrics: (academic_year?: number) => api.post<CASRubricLevel[]>('/cas/rubrics/seed_defaults/', { academic_year }),
  indicators: crud<LearningIndicator>('/cas/indicators/'),
  copyTemplate: (data: { from_class_room: number; from_subject: number; to_class_room: number; to_subject: number; academic_year?: number }) =>
    api.post<{ copied: number }>('/cas/indicators/copy_template/', data),
  frameworks: crud<AssessmentFramework>('/cas/frameworks/'),
  generateFrameworkItems: (id: number) => api.post(`/cas/frameworks/${id}/generate_items/`),
  batches: crud<CASBatch>('/cas/batches/'),
  matrix: (params: Record<string, any>) => api.get<CASMatrixResponse>('/cas/batches/matrix/', { params }),
  bulkSave: (data: any) => api.post('/cas/batches/bulk_save/', data),
  batchAction: (id: number, act: 'submit' | 'approve' | 'lock' | 'unlock') => api.post<CASBatch>(`/cas/batches/${id}/${act}/`),
  assessments: crud<CASAssessment>('/cas/assessments/'),
  remedials: crud<RemedialAssessment>('/cas/remedials/'),
  completeRemedial: (id: number, data: any) => api.post<RemedialAssessment>(`/cas/remedials/${id}/complete/`, data),
  autoDetectRemedial: (data: { academic_year?: number; term?: number; subject?: number }) =>
    api.post<{ detected: number }>('/cas/remedials/auto_detect/', data),
  dashboard: (params: Record<string, any>) => api.get<CASDashboardResponse>('/cas/dashboard/', { params }),
  progress: (params: Record<string, any>) => api.get<CASProgressResponse>('/cas/progress/', { params }),
  classReport: (params: Record<string, any>) => api.get<CASClassReportResponse>('/cas/class-report/', { params }),
};

// ===== ACCOUNTING =====
export const accountingApi = {
  accounts: crud<ChartOfAccount>('/accounting/accounts/'),
  vouchers: crud<Voucher>('/accounting/vouchers/'),
  postVoucher: (id: number) => api.post(`/accounting/vouchers/${id}/post_voucher/`),
  ledger: (params?: Record<string, any>) =>
    api.get<PaginatedResponse<LedgerReport>>('/accounting/ledger/', { params }),
  bankReconciliation: crud<BankReconciliation>('/accounting/bank-reconciliation/'),
};

// ===== HR =====
export const hrApi = {
  departments: crud<Department>('/hr/departments/'),
  designations: crud<Designation>('/hr/designations/'),
  employees: {
    ...crud<Employee>('/hr/employees/'),
    uploadPhoto: (id: number, file: File) => {
      const fd = new FormData();
      fd.append('photo', file);
      // No Content-Type header here on purpose. Setting
      // 'multipart/form-data' by hand sends it WITHOUT the boundary parameter,
      // so Django's multipart parser rejects the body with
      // 400 "Invalid boundary in multipart: None" and the photo silently never
      // lands - the record saves, the avatar does not change. Letting the XHR
      // adapter see raw FormData makes the browser write the header with its
      // own generated boundary.
      return api.patch<Employee>(`/hr/employees/${id}/`, fd);
    },
    subjects: (id: number) =>
      api.get<TeacherSubjectAssignment[]>(`/hr/employees/${id}/subjects/`),
    /** Everything the profile page needs in one round-trip. */
    profile: (id: number) => api.get<StaffProfile>(`/hr/employees/${id}/profile/`),
    deactivate: (id: number, exitDate?: string) =>
      api.post<Employee>(`/hr/employees/${id}/deactivate/`, { exit_date: exitDate }),
    reactivate: (id: number) =>
      api.post<Employee>(`/hr/employees/${id}/reactivate/`),
  },
  subjectAssignments: crud<TeacherSubjectAssignment>('/hr/subject-assignments/'),

  // --- setup tables (configurable, no hardcoded values) ---
  staffTypes: crud<StaffType>('/hr/staff-types/'),
  employmentTypes: crud<EmploymentType>('/hr/employment-types/'),
  shifts: crud<Shift>('/hr/shifts/'),
  documentTypes: crud<StaffDocumentType>('/hr/staff-document-types/'),
  trainingTypes: crud<TrainingType>('/hr/training-types/'),
  performanceCriteria: crud<PerformanceCriterion>('/hr/performance-criteria/'),
  contractTypes: crud<ContractType>('/hr/contract-types/'),
  exitTypes: crud<ExitType>('/hr/exit-types/'),

  // --- staff records ---
  qualifications: crud<EmployeeQualification>('/hr/qualifications/'),
  documents: crud<EmployeeDocument>('/hr/staff-documents/'),
  trainings: crud<EmployeeTraining>('/hr/trainings/'),
  performances: crud<PerformanceEvaluation>('/hr/performances/'),
  contracts: crud<EmployeeContract>('/hr/contracts/'),
  transfers: crud<EmployeeTransfer>('/hr/transfers/'),
  exits: {
    ...crud<EmployeeExit>('/hr/exits/'),
    saveClearance: (id: number, data: any) =>
      api.post<ClearanceRecord>(`/hr/exits/${id}/clearances/`, data),
    restore: (id: number) =>
      api.post<{ detail: string; employee: number; employee_name: string }>(`/hr/exits/${id}/restore/`),
  },
  clearances: crud<ClearanceRecord>('/hr/clearances/'),
  assets: crud<HRAsset>('/hr/assets/'),
  assetAssignments: {
    ...crud<AssetAssignment>('/hr/asset-assignments/'),
    returnAsset: (id: number, data: any) =>
      api.post<AssetAssignment>(`/hr/asset-assignments/${id}/return_asset/`, data),
  },
  leaveBalances: crud<LeaveBalance>('/hr/leave-balances/'),

  // --- aggregates (server-computed, never counted in the browser) ---
  dashboard: () => api.get<StaffDashboard>('/hr/dashboard/'),
  report: (name: string, params?: Record<string, any>) =>
    api.get<any>('/hr/reports/', { params: { report: name, ...params } }),
  settings: {
    get: () => api.get<HRSetting>('/hr/settings/'),
    update: (data: Partial<HRSetting>) => api.patch<HRSetting>('/hr/settings/', data),
  },
};

// ===== PAYROLL =====
export const payrollApi = {
  /** `force` deletes a slip that has been paid — see `bulkDelete` below. */
payslips: {
      ...crud<Payslip>('/hr/payslips/'),
      delete: (id: number, force = false) =>
        api.delete(`/hr/payslips/${id}/`, { params: force ? { force: 1 } : {} }),
      /** Correct a wrongly calculated salary. Paid slips also restate their
       *  payment line, batch totals and (when needed) post an adjustment voucher. */
      correct: (id: number, data: {
        gross_pay: number | string; total_deductions: number | string;
        net_pay?: number | string; reason: string;
      }) => api.post(`/hr/payslips/${id}/correct/`, data),
      /**
       * Count, without writing, the payslips the school owes and does not have:
       * every elapsed BS month of every staff member with a salary structure.
       * GET so the screen can say "12 slips would be created" before it does.
       */
      generateMissingCount: (year?: number, academicYearId?: number) =>
        api.get<GenerateMissingResult>('/hr/payslips/generate_missing/', {
          params: { ...(year ? { year } : {}), ...(academicYearId ? { academic_year: academicYearId } : {}) },
        }),
      /**
       * Create them. Only months with no payslip at all are written, so it is
       * safe to run at any time and safe to run twice.
       */
      generateMissing: (data?: { year?: number; academic_year?: number; employee_ids?: number[]; allow_negative_salary?: boolean }) =>
        api.post<GenerateMissingResult>('/hr/payslips/generate_missing/', data || {}),
    },
  allowances: {
    ...crud<Allowance>('/hr/allowances/'),
    /** Delete several allowance types in one transaction. */
    bulkDelete: (ids: number[]) => api.post<BulkDeleteResult>('/hr/allowances/bulk_delete/', { ids }),
  },
  deductions: {
    ...crud<Deduction>('/hr/deductions/'),
    /** Delete several deduction types in one transaction. */
    bulkDelete: (ids: number[]) => api.post<BulkDeleteResult>('/hr/deductions/bulk_delete/', { ids }),
  },
  /** Recurring deductions assigned to individual staff. */
  staffDeductions: {
    list: (params?: Record<string, any>) =>
      api.get<PaginatedResponse<StaffDeduction>>('/hr/staff-deductions/', { params }),
    create: (data: Partial<StaffDeduction>) =>
      api.post<StaffDeduction>('/hr/staff-deductions/', data),
    update: (id: number, data: Partial<StaffDeduction>) =>
      api.patch<StaffDeduction>(`/hr/staff-deductions/${id}/`, data),
    remove: (id: number) => api.delete(`/hr/staff-deductions/${id}/`),
  },
  /** The deduction lines actually written onto payslips. */
  payrollDeductions: {
    list: (params?: Record<string, any>) =>
      api.get<PaginatedResponse<PayrollDeduction>>('/hr/payroll-deductions/', { params }),
    /** Enter a one-off deduction against a month. Reason is mandatory. */
    addManual: (data: AddManualDeductionInput) =>
      api.post<PayrollDeduction>('/hr/payroll-deductions/add_manual/', data),
    /** Approve or reject pending lines; the payslip is restated to match. */
    approve: (ids: number[], decision: 'approve' | 'reject') =>
      api.post<{ approved: number; rejected: number; restated_payslips: number[]; decision: string }>(
        '/hr/payroll-deductions/approve/', { ids, decision }),
    remove: (id: number) => api.delete(`/hr/payroll-deductions/${id}/`),
  },
  /** Loans given to staff, recovered a slice at a time. */
  staffLoans: {
    list: (params?: Record<string, any>) =>
      api.get<PaginatedResponse<StaffLoan>>('/hr/staff-loans/', { params }),
    create: (data: Partial<StaffLoan>) => api.post<StaffLoan>('/hr/staff-loans/', data),
    update: (id: number, data: Partial<StaffLoan>) =>
      api.patch<StaffLoan>(`/hr/staff-loans/${id}/`, data),
    remove: (id: number) => api.delete(`/hr/staff-loans/${id}/`),
  },
  salaryStructures: {
    ...crud<SalaryStructure>('/hr/salary-structures/'),
    /** Delete several salary structures in one transaction. */
    bulkDelete: (ids: number[]) => api.post<BulkDeleteResult>('/hr/salary-structures/bulk_delete/', { ids }),
    /**
     * Carry one session's pay packages into another, same figures. Idempotent:
     * staff who already have a package in the target session are skipped
     * rather than overwritten.
     */
    rollOver: (data: {
      from_academic_year: number; to_academic_year: number;
      basic_increment_percent?: number; overwrite?: boolean;
    }) => api.post<RollOverResult>('/hr/salary-structures/roll_over/', data),
    /**
     * Give every active staff member who has no package in the session one,
     * all from the same template. Never overwrites - anyone already set up is
     * reported as skipped. Everything it writes shares one set of figures, so
     * it is a starting point to edit, not a finished set of agreements.
     */
    createMissing: (data: {
      academic_year?: number; basic_salary: number;
      house_rent?: number; dearness_allowance?: number;
      transport_allowance?: number; medical_allowance?: number;
      education_allowance?: number; bonus_percent?: number;
      pf_deduct_percent?: number; ssf_deduct_percent?: number;
      cit_deduct_percent?: number; tax_deduct_percent?: number;
      effective_from?: string; employee_ids?: number[];
    }) => api.post<CreateMissingResult>('/hr/salary-structures/create_missing/', data),
  },
  /**
   * What a payroll run would produce, without writing anything. Pass several
   * months to preview a catch-up run across a whole quarter.
   */
  paidMonths: (year: number, academicYearId?: number) =>
    api.get<{ year: number; paid_months: number[]; months: Record<string, { eligible: number; total: number; paid: number; all_paid: boolean }> }>(
      '/hr/payslips/paid_months/', {
        params: { year, ...(academicYearId ? { academic_year: academicYearId } : {}) },
      }),
  preview: (year: number, months: number | number[], academicYearId?: number) =>
    api.get<PayslipPreview>('/hr/payslips/preview/', {
      params: {
        year,
        ...(academicYearId ? { academic_year: academicYearId } : {}),
        ...(Array.isArray(months) && months.length ? { months: months.join(',') } : { month: months }),
      },
    }),
  /**
   * Run payroll for one or more months. Anyone who already has a payslip for a
   * given month is skipped, so re-running can never double-pay.
   */
  generate: (year: number, months: number | number[], markPaid: boolean, employeeIds?: number[], academicYearId?: number) =>
    api.post<GenerateResult>('/hr/payslips/generate/', {
      year,
      ...(academicYearId ? { academic_year: academicYearId } : {}),
      ...(Array.isArray(months) && months.length ? { months } : { month: months }),
      mark_paid: markPaid,
      ...(employeeIds?.length ? { employee_ids: employeeIds } : {}),
    }),
  /**
   * Pay a batch of staff in one go. The accountant ticks individual
   * staff-month cells; the server turns that into a payment batch plus one
   * transaction per month, and refuses anything already settled.
   */
  paySalary: (data: PaySalaryInput) =>
    api.post<PaySalaryResult>('/hr/payslips/bulk_pay/', data),
  /** The salary backlog as a staff-by-month matrix. */
  outstanding: (year: number, months?: number[], opts?: { allowAdvance?: boolean; uptoCurrent?: boolean }) =>
    api.get<OutstandingReport>('/hr/payslips/outstanding/', {
      params: {
        year,
        ...(months?.length ? { months: months.join(',') } : { upto_current: 'true' }),
        ...(opts?.uptoCurrent ? { upto_current: 'true' } : {}),
        ...(opts?.allowAdvance ? { allow_advance: 'true' } : {}),
      },
    }),
  /** The salary register: month by month, staff by staff, totals per month. */
  register: (year: number, months?: number[]) =>
    api.get<SalaryRegister>('/hr/payslips/register/', {
      params: { year, ...(months?.length ? { months: months.join(',') } : { upto_current: 'true' }) },
    }),
  /** One staff member's salary history: which month, how much, paid by which batch. */
  ledger: (employeeId: number) =>
    api.get<TeacherLedger>('/hr/payslips/ledger/', { params: { employee_id: employeeId } }),
  /** Money released before the month it belongs to. Not a payslip. */
  salaryAdvances: {
    list: (params?: Record<string, any>) =>
      api.get<PaginatedResponse<SalaryAdvance>>('/hr/salary-advances/', { params }),
    create: (data: any) => api.post<SalaryAdvance>('/hr/salary-advances/', data),
    remove: (id: number) => api.delete(`/hr/salary-advances/${id}/`),
  },
  /** Salary release runs - the batch report. */
  paymentBatches: {
    list: (params?: Record<string, any>) =>
      api.get<PaginatedResponse<PaymentBatch>>('/hr/payment-batches/', { params }),
    /** The individual salary months inside one batch. */
    lines: (id: number) => api.get<PaymentBatchDetail>(`/hr/payment-batches/${id}/lines/`),
    /** Full payslip figures for one batch - everything a printed slip needs. */
    slips: (id: number) => api.get<BatchSlipsDetail>(`/hr/payment-batches/${id}/slips/`),
  },
  /**
   * Delete many payslips in one request, by id. One transaction, so a failure
   * part way through cannot leave a half-cleared month behind.
   *
   * `force` is the deliberate override for slips that have already been paid.
   * The server refuses those by default because deleting one also removes the
   * `PaymentTransaction` that records the money leaving the bank; the flag says
   * the caller read that warning and wants it anyway.
   */
  bulkDelete: (ids: number[], force = false) =>
    api.post<BulkDeleteResult>('/hr/payslips/bulk_delete/', { ids, ...(force ? { force: true } : {}) }),
};

// ===== INVENTORY =====
export const inventoryApi = {
  categories: crud<InventoryCategory>('/inventory/categories/'),
  products: crud<Product>('/inventory/products/'),
  stockMovements: (params?: Record<string, any>) =>
    api.get<PaginatedResponse<StockMovement>>('/inventory/stock-movements/', { params }),
  purchases: crud<Purchase>('/inventory/purchases/'),
};

// ===== LIBRARY =====
export const libraryApi = {
  publishers: crud<Publisher>('/library/publishers/'),
  authors: crud<Author>('/library/authors/'),
  categories: crud<LibraryCategory>('/library/categories/'),
  subjects: crud<LibrarySubject>('/library/subjects/'),
  languages: crud<LibraryLanguage>('/library/languages/'),
  locations: crud<LibraryLocation>('/library/locations/'),
  racks: crud<LibraryRack>('/library/racks/'),
  shelves: crud<LibraryShelf>('/library/shelves/'),
  books: crud<Book>('/library/books/'),
  bookCopies: crud<BookCopy>('/library/copies/'),
  members: crud<LibraryMember>('/library/members/'),
  membershipRules: crud<MembershipRule>('/library/membership-rules/'),
  issues: crud<LibraryIssue>('/library/issues/'),
  fines: crud<LibraryFine>('/library/fines/'),
  finePayments: crud<LibraryFinePayment>('/library/fines/'),
  reservations: crud<LibraryReservation>('/library/reservations/'),
  lostBooks: crud<LibraryLostBook>('/library/lost-books/'),
  damageRecords: crud<LibraryDamageRecord>('/library/damage-records/'),
  suppliers: crud<LibrarySupplier>('/library/suppliers/'),
  acquisitions: crud<LibraryAcquisition>('/library/acquisitions/'),
  donations: crud<LibraryDonation>('/library/donations/'),
  stockVerifications: crud<LibraryStockVerification>('/library/stock-verifications/'),
  stockItems: crud<LibraryStockItem>('/library/stock-verifications/'),
  visits: crud<LibraryVisit>('/library/visits/'),
  settings: {
    get: () => api.get<LibrarySetting>('/library/settings/'),
    update: (data: Partial<LibrarySetting>) => api.patch<LibrarySetting>('/library/settings/', data),
  },
  dashboard: () => api.get('/library/dashboard/'),
  auditLogs: crud<LibraryAuditLog>('/library/audit-logs/'),
  // Custom actions
  /** The live serializer takes the model field names, not `book_id`/`copy_id`. */
  issueBook: (data: {
    book: number; copy: number; member: number; issue_date?: string; due_date?: string;
    issue_date_bs?: string; due_date_bs?: string; remarks?: string; academic_year?: number;
  }) => api.post<LibraryIssue>('/library/issues/', data),
  /**
   * Take a book back.
   *
   * `copy_status` records what the copy actually is now - a book that comes back
   * torn is not "available", and the only place that can be said is here.
   * `condition` is the physical state, set the same way.
   *
   * The reply carries `fine_pk` / `fine_id` because the fine is raised *by* the
   * return: there is nothing to pay before the book is back. Settle it with
   * `payFine` / `waiveFine` against that id, afterwards.
   */
  returnBook: (id: number, data?: { remarks?: string; copy_status?: string; condition?: string }) =>
    api.post<LibraryReturnResult>(`/library/issues/${id}/return_book/`, data || {}),
  renewBook: (id: number) =>
    api.post(`/library/issues/${id}/renew/`),
  /** GET works: the endpoint answers both verbs, so the scanner can just query. */
  scanBook: (barcode: string) =>
    api.get('/library/copies/scan/', { params: { barcode } }),
  /** Accepts a member_id, card number, admission no, roll no or staff code. */
  scanMember: (memberId: string) =>
    api.get('/library/members/scan/', { params: { member_id: memberId } }),
  /**
   * Settle a fine.
   *
   * `id` is the fine's own id, taken from the `return_book` reply - not the
   * issue id. Passing the issue id posted to the wrong row: it settled some
   * other member's fine, or 404'd, while the librarian believed the money was
   * taken.
   */
  payFine: (id: number, data: { amount: number; payment_mode: string; remarks?: string }) =>
    api.post(`/library/fines/${id}/pay/`, data),
  waiveFine: (id: number, data: { amount: number; reason: string }) =>
    api.post(`/library/fines/${id}/waive/`, data),
  cancelReservation: (id: number) =>
    api.post(`/library/reservations/${id}/cancel/`),
  approveAcquisition: (id: number) =>
    api.post(`/library/acquisitions/${id}/approve/`),
  receiveAcquisition: (id: number, data: { received_quantity: number }) =>
    api.post(`/library/acquisitions/${id}/receive/`, data),
  startStockVerification: (id: number) =>
    api.post(`/library/stock-verifications/${id}/start/`),
  scanStockItem: (id: number, data: { barcode?: string; accession_number?: string; scanned_status: string; notes?: string }) =>
    api.post(`/library/stock-verifications/${id}/scan_item/`, data),
  completeStockVerification: (id: number) =>
    api.post(`/library/stock-verifications/${id}/complete/`),
  checkoutVisit: (id: number) =>
    api.post(`/library/visits/${id}/checkout/`),
  todayStats: () =>
    api.get('/library/visits/today_stats/'),
  currentIssues: (params?: Record<string, any>) =>
    api.get('/library/issues/', { params: { ...params, status: 'issued' } }),
  overdueIssues: (params?: Record<string, any>) =>
    api.get('/library/issues/', { params: { ...params, status: 'overdue' } }),
};

// ===== TRANSPORT =====
export const transportApi = {
  vehicles: crud<Vehicle>('/transport/vehicles/'),
  drivers: crud<Driver>('/transport/drivers/'),
  routes: crud<Route>('/transport/routes/'),
  stops: crud<Stop>('/transport/stops/'),
  trips: crud<Trip>('/transport/trips/'),
  // The router registers this as `transport-allocations` (same hyphenated
  // shape as transport-fee-setups / transport-settings below) - calling
  // /transport/allocations/ 404'd, which silently emptied the bus-seat counts
  // on the student form and broke the whole Student Allocation screen.
  allocations: crud<TransportAllocation>('/transport/transport-allocations/'),
  fuelLogs: crud<FuelLog>('/transport/fuel-logs/'),
  /** Fares for one session. The grid and the whole-grid save are custom
   *  endpoints, not plain CRUD, so they sit alongside the generated verbs. */
  feeSetups: crud<TransportFeeSetup>('/transport/transport-fee-setups/'),
  fareGrid: (academicYear: number) =>
    api.get<{ routes: FareGridRoute[] }>('/transport/transport-fee-setups/grid/', {
      params: { academic_year: academicYear },
    }),
  saveFares: (academicYear: number, rows: FareRow[]) =>
    api.post<{ created: number; updated: number; deleted: number; errors: string[] }>(
      '/transport/transport-fee-setups/bulk_save/',
      { academic_year: academicYear, rows },
    ),
  settings: {
    get: () => api.get<TransportSettings>('/transport/transport-settings/'),
    save: (patch: Partial<TransportSettings>) =>
      api.post<TransportSettings>('/transport/transport-settings/', patch),
  },
  fareSlabs: crud<FareSlab>('/transport/fare-slabs/'),
  /** The live fare for a seat, so the allocation form can show what will be
   *  billed before anyone saves. `route`/`stop` make it a hypothetical. */
  farePreview: (params: { student: number; academic_year: number; route?: number; stop?: number }) =>
    api.get<FarePreview>('/transport/transport-fee-setups/fare_preview/', { params }),
  previewFare: (payload: { student: number; academic_year: number; route?: number | null; stop?: number | null }) =>
    api.post<FarePreview>('/transport/transport-fee-setups/fare_preview/', payload),
};

// ===== HOSTEL =====
export const hostelApi = {
  buildings: crud<HostelBuilding>('/hostel/buildings/'),
  rooms: crud<HostelRoom>('/hostel/rooms/'),
  beds: crud<HostelBed>('/hostel/beds/'),
  allocations: crud<HostelAllocation>('/hostel/allocations/'),
  foodMenu: crud<HostelFoodMenu>('/hostel/food-menu/'),
  attendance: crud<HostelAttendance>('/hostel/attendance/'),
  /** What a resident is charged, one row per component for a session. */
  feeSetups: crud<HostelFeeSetup>('/hostel/fee-setups/'),
  /** Bed occupancy per building, room and bed. Counted live rather than from
   *  stored counters, which drift when a student moves out. */
  occupancy: (academicYear: number) =>
    api.get<HostelOccupancy>('/hostel/occupancy/', { params: { academic_year: academicYear } }),
};

// ===== NOTIFICATION =====
export const notificationApi = {
  smsLogs: (params?: Record<string, any>) =>
    api.get<PaginatedResponse<SMSLog>>('/notification/sms-logs/', { params }),
  emailLogs: (params?: Record<string, any>) =>
    api.get<PaginatedResponse<EmailLog>>('/notification/email-logs/', { params }),
  notifications: crud<Notification>('/notification/notifications/'),
  smsTemplates: crud<SMSTemplate>('/notification/sms-templates/'),
  emailTemplates: crud<EmailTemplate>('/notification/email-templates/'),
};

// ===== STUDENT FACILITIES =====

/**
 * The configurable facility master and who is enrolled in what.
 *
 * Transport, Hostel and Library are NOT here: those have their own modules
 * owning the record, and a second copy of the same fact is how the two drift
 * apart. This covers canteen, sports, ECA, remedial classes, uniform, tours,
 * insurance and anything the school adds next.
 */
export const facilityApi = {
  master: crud<Facility>('/fees/facilities/'),
  listMaster: (params?: Record<string, any>) =>
    api.get<PaginatedResponse<Facility>>('/fees/facilities/', { params }),
  /** One student's assignments, newest session first. */
  history: (student: number) =>
    api.get<StudentFacility[]>('/fees/student-facilities/history/', { params: { student } }),
  enrollments: (params?: Record<string, any>) =>
    api.get<PaginatedResponse<StudentFacility>>('/fees/student-facilities/', { params }),
  enroll: (data: Partial<StudentFacility>) =>
    api.post<StudentFacility>('/fees/student-facilities/', data),
  /** One facility for every student in a class, for one session. */
  assignClass: (data: {
    class_room: number;
    facility: number;
    academic_year: number;
    start_date?: string;
    end_date?: string;
    detail?: string;
  }) => api.post<{
    class_room: string; facility: string; session: string;
    total: number; count: number; created: StudentFacility[];
    skipped: { student_id: number; student: string; reason: string }[];
  }>('/fees/student-facilities/assign-class/', data),
  updateEnrollment: (id: number, data: Partial<StudentFacility>) =>
    api.patch<StudentFacility>(`/fees/student-facilities/${id}/`, data),
  /** Ends the assignment rather than deleting it, so the history survives. */
  endEnrollment: (id: number) =>
    api.delete<StudentFacility>(`/fees/student-facilities/${id}/`),
  approve: (id: number) => api.post<StudentFacility>(`/fees/student-facilities/${id}/approve/`),
  reject: (id: number, reason: string) =>
    api.post<StudentFacility>(`/fees/student-facilities/${id}/reject/`, { reason }),
  summary: (params?: Record<string, any>) =>
    api.get<FacilitySummary>('/fees/student-facilities/summary/', { params }),
  report: (params?: Record<string, any>) =>
    api.get<FacilityReport>('/fees/student-facilities/report/', { params }),
  benefitReport: (params?: Record<string, any>) =>
    api.get<BenefitReport>('/fees/student-facilities/benefit-report/', { params }),
};

// ===== NEW: CERTIFICATES =====
export const certificateApi = {
  templates: crud<CertificateTemplate>('/certificates/templates/'),
  list: (params?: Record<string, any>) => api.get<PaginatedResponse<Certificate>>('/certificates/', { params }),
  get: (id: number) => api.get<Certificate>(`/certificates/${id}/`),
  create: (data: Partial<Certificate>) => api.post<Certificate>('/certificates/', data),
  update: (id: number, data: Partial<Certificate>) => api.patch<Certificate>(`/certificates/${id}/`, data),
  delete: (id: number) => api.delete(`/certificates/${id}/`),
  issue: (id: number) => api.post(`/certificates/${id}/issue/`),
  cancel: (id: number) => api.post(`/certificates/${id}/cancel/`),
};

// ===== NEW: AUDIT LOG =====
export const auditApi = {
  logs: (params?: Record<string, any>) => api.get<PaginatedResponse<AuditLog>>('/audit/logs/', { params }),
  loginHistory: (params?: Record<string, any>) => api.get<PaginatedResponse<LoginHistory>>('/audit/login-history/', { params }),
  sessions: (params?: Record<string, any>) => api.get<PaginatedResponse<any>>('/audit/sessions/', { params }),
  security: (params?: Record<string, any>) => api.get<PaginatedResponse<any>>('/audit/security/', { params }),
  activities: (params?: Record<string, any>) => api.get<PaginatedResponse<any>>('/audit/activities/', { params }),
  dashboard: () => api.get<any>('/audit/dashboard/'),
  forceLogoutSession: (id: number) => api.post(`/audit/sessions/${id}/force_logout/`),
  resolveSecurity: (id: number) => api.post(`/audit/security/${id}/resolve/`),
};

// ===== NEW: RBAC =====
export const rbacApi = {
  permissions: crud<Permission>('/auth/permissions/'),
  roles: crud<Role>('/auth/roles/'),
  users: crud<User>('/auth/users/'),
};

// ===== NEW: BACKUP =====
export const backupApi = {
  list: (params?: Record<string, any>) => api.get<PaginatedResponse<DatabaseBackup>>('/backup/', { params }),
  create: (data: Partial<DatabaseBackup>) => api.post<DatabaseBackup>('/backup/', data),
  restore: (id: number) => api.post(`/backup/${id}/restore/`),
  download: (id: number) => api.get(`/backup/${id}/download/`, { responseType: 'blob' }),
};

export const legacyBackupApi = {
  list: () => api.get<{ files: { name: string; size: number; modified: string; folder: string }[] }>('/backup/legacy/'),
  restore: (filename: string) => api.post<{ detail: string; output?: string }>('/backup/legacy/', { filename }),
};

// ===== NEW: ACCOUNTING REPORTS =====
export const accountingReportsApi = {
  trialBalance: (params?: Record<string, any>) => api.get<TrialBalance>('/accounting/reports/trial-balance/', { params }),
  incomeStatement: (params?: Record<string, any>) => api.get<IncomeStatement>('/accounting/reports/income-statement/', { params }),
  balanceSheet: (params?: Record<string, any>) => api.get<BalanceSheet>('/accounting/reports/balance-sheet/', { params }),
};

// ===== NEW: PORTAL =====
export const portalApi = {
  children: () => api.get('/portal/children/'),
  dashboard: () => api.get('/portal/dashboard/'),
  profile: () => api.get<PortalStudentProfile>('/portal/profile/'),
  invoices: () => api.get('/portal/invoices/'),
  attendance: () => api.get('/portal/attendance/'),
  examResults: () => api.get('/portal/exam-results/'),
  progress: () => api.get('/portal/progress/'),
  payments: () => api.get('/portal/payments/'),
  library: () => api.get('/portal/library/'),
  transport: () => api.get('/portal/transport/'),
  hostel: () => api.get('/portal/hostel/'),
  leaveRequest: (data: any) => api.post('/portal/leave-request/', data),
  teacherDashboard: () => api.get('/portal/teacher/dashboard/'),
  teacherPayslips: () => api.get('/portal/teacher/payslips/'),
  teacherStudents: (subjectId: number) => api.get(`/portal/teacher/students/?subject=${subjectId}`),
  staffDashboard: () => api.get('/portal/staff/dashboard/'),
  receptionistDashboard: () => api.get('/portal/receptionist/dashboard/'),
};

// ===== NEW: STUDENT SUB-MODELS =====
export const studentSubApi = {
  guardians: crud<Guardian>('/students/guardians/'),
  documents: crud<StudentDocument>('/students/documents/'),
  promotions: {
    ...crud<StudentPromotion>('/students/promotions/'),
    wizardPreview: (params: { from_academic_year: number; to_academic_year?: number; from_class?: number }) =>
      api.get<{ students: any[]; classrooms: { id: number; name: string }[]; sections: { id: number; name: string }[]; total_students: number }>('/students/promotions/wizard_preview/', { params }),
    startNewYear: (data: {
      from_academic_year_id: number;
      to_academic_year_id: number;
      promotions: { student_id: number; result: string; to_class_id?: number; to_section_id?: number; remarks?: string }[];
    }) => api.post('/students/promotions/start_new_year/', data),
  },
};

// ===== NEW: DASHBOARD =====
export const dashboardApi = {
  get: () => api.get<DashboardData>('/reports/dashboard/'),
  getAccountantDashboard: () => api.get('/reports/accountant-dashboard/'),
};

// ===== NEW: BRANCH =====
export const branchApi = crud<Branch>('/school/branches/');

// ===== NEW: FEE CATEGORY =====
export const feeCategoryApi = crud<FeeCategory>('/fees/categories/');

// ===== NEW: DISCOUNT =====
export const discountApi = {
  ...crud<Discount>('/fees/discounts/'),
  studentDiscounts: (params?: Record<string, any>) =>
    api.get<{
      count: number;
      results: any[];
      summary: { count: number; student_count: number; total_discount: number; total_original: number; total_discounted: number };
    }>('/fees/discounts/student_discounts/', { params }),
};

// ===== NEW: FINE =====
export const fineApi = crud<Fine>('/fees/fines/');

// ===== NEW: SCHOLARSHIP =====
export const scholarshipApi = crud<Scholarship>('/students/scholarships/');

// ===== NEW: ADMISSION APPLICATION =====
export const admissionApi = crud<AdmissionApplication>('/students/admission-applications/');

// ===== NEW: BANK ACCOUNT =====
export const bankAccountApi = crud<BankAccount>('/accounting/bank-accounts/');

// ===== NEW: LEAVE TYPE =====
export const leaveTypeApi = crud<LeaveType>('/hr/leave-types/');

// ===== NEW: EMPLOYEE LEAVE =====
export const employeeLeaveApi = crud<EmployeeLeave>('/hr/employee-leaves/');

// ===== NEW: SUPPLIER =====
export const supplierApi = crud<Supplier>('/inventory/suppliers/');

// ===== DIGITAL SCHOOL BELL =====
export const bellApi = {
  sounds: {
    list: (params?: Record<string, any>) => api.get<any>('/bell/sounds/', { params }),
    // Same rule as hrApi.employees.uploadPhoto: never set multipart's
    // Content-Type yourself or the boundary goes missing and the upload 400s.
    create: (data: FormData) => api.post('/bell/sounds/', data),
    update: (id: number, data: any) => api.patch(`/bell/sounds/${id}/`, data),
    delete: (id: number) => api.delete(`/bell/sounds/${id}/`),
  },
  schedules: {
    list: (params?: Record<string, any>) => api.get<any>('/bell/schedules/', { params }),
    create: (data: any) => api.post('/bell/schedules/', data),
    update: (id: number, data: any) => api.patch(`/bell/schedules/${id}/`, data),
    delete: (id: number) => api.delete(`/bell/schedules/${id}/`),
    test: (id: number, device_id?: string) => api.post(`/bell/schedules/${id}/test/`, { device_id }),
    ring: (id: number, device_id?: string) => api.post(`/bell/schedules/${id}/ring/`, { device_id }),
  },
  specials: {
    list: () => api.get<any>('/bell/special-schedules/'),
    create: (data: any) => api.post('/bell/special-schedules/', data),
    update: (id: number, data: any) => api.patch(`/bell/special-schedules/${id}/`, data),
    delete: (id: number) => api.delete(`/bell/special-schedules/${id}/`),
    activate: (id: number) => api.post(`/bell/special-schedules/${id}/activate/`),
    deactivate: (id: number) => api.post(`/bell/special-schedules/${id}/deactivate/`),
  },
  settings: {
    get: () => api.get('/bell/settings/'),
    update: (data: any) => api.patch('/bell/settings/settings/', data),
  },
  history: (params?: Record<string, any>) => api.get<any>('/bell/history/', { params }),
  serverTime: () => api.get('/bell/server-time/'),
  today: () => api.get('/bell/today/'),
  ring: (data: { schedule_id?: number; name?: string; device_id?: string; remarks?: string }) =>
    api.post('/bell/ring/', data),
  test: (data: { schedule_id?: number; sound_name?: string; device_id?: string }) =>
    api.post('/bell/test/', data),
  emergency: (data?: { name?: string; device_id?: string; remarks?: string }) =>
    api.post('/bell/emergency/', data || {}),
  claim: (data: { schedule_id: number; device_id?: string; trigger_type?: string }) =>
    api.post('/bell/claim/', data),
  notices: {
    list: (params?: Record<string, any>) => api.get<any>('/bell/notices/', { params }),
    active: (kiosk = false) =>
      api.get<any>('/bell/notices/active/', { params: kiosk ? { kiosk: 1 } : {} }),
    create: (data: any) => api.post('/bell/notices/', data),
    update: (id: number, data: any) => api.patch(`/bell/notices/${id}/`, data),
    delete: (id: number) => api.delete(`/bell/notices/${id}/`),
  },
  devices: {
    list: () => api.get<any>('/bell/devices/'),
    heartbeat: (data: any) => api.post('/bell/devices/heartbeat/', data),
  },
  reports: {
    summary: (from?: string, to?: string) =>
      api.get('/bell/reports/summary/', { params: { from, to } }),
    downloadCsv: async (from?: string, to?: string) => {
      const res = await api.get('/bell/reports/export/', {
        params: { from, to }, responseType: 'blob',
      });
      const cd: string = (res.headers as any)?.['content-disposition'] || '';
      const m = cd.match(/filename="?([^";]+)"?/);
      const filename = m?.[1] || `ghanti-report-${from || 'all'}-${to || 'all'}.csv`;
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 5000);
      return filename;
    },
  },
  calendar: (days = 7, start?: string) =>
    api.get('/bell/calendar/', { params: { days, start } }),
  bulkToggle: (ids: number[], is_active: boolean) =>
    api.post('/bell/schedules/bulk-toggle/', { ids, is_active }),
  duplicate: (id: number) => api.post(`/bell/schedules/${id}/duplicate/`, {}),
  copyToSpecial: (ids: number[], special_schedule: number) =>
    api.post('/bell/schedules/copy-to-special/', { ids, special_schedule }),
  clearHistory: (before?: string) =>
    api.delete('/bell/history/clear/', { params: before ? { before } : {} }),
  generateFromRoutine: () => api.post('/bell/routine/generate-bells/', {}),
};

// ===== AI AGENT API =====
export const aiAgentApi = {
  settings: () => api.get('/ai/settings/'),
  updateSettings: (data: any) => api.post('/ai/settings/', data),
  status: () => api.get('/ai/settings/status/'),
  test: (data?: any) => api.post('/ai/settings/test/', data || {}),
  agents: (params?: Record<string, any>) => api.get('/ai/agents/', { params }),
  tasks: (params?: Record<string, any>) => api.get('/ai/tasks/', { params }),
  approveTask: (id: string) => api.post(`/ai/tasks/${id}/approve/`),
  rejectTask: (id: string, reason?: string) => api.post(`/ai/tasks/${id}/reject/`, { reason }),
  taskLogs: (params?: Record<string, any>) => api.get('/ai/task-logs/', { params }),
  auditLogs: (params?: Record<string, any>) => api.get('/ai/audit-logs/', { params }),
  notifications: (params?: Record<string, any>) => api.get('/ai/notifications/', { params }),
  markRead: (id: number) => api.post(`/ai/notifications/${id}/mark_read/`),
  markAllRead: () => api.post('/ai/notifications/mark-all-read/'),
  unreadCount: () => api.get('/ai/notifications/unread-count/'),
  dashboardStats: () => api.get('/ai/dashboard-stats/'),
};
