# Volume 2: Database Design (180+ Tables)

## 2.1 Database Overview

- **Engine**: PostgreSQL 15+
- **Database Name**: `schoolsoftware`
- **Total Apps**: 19 Django apps
- **Total Models**: 90+ models
- **Total Tables**: 180+ (including through models, M2M tables, migration tracking)

## 2.2 Table Inventory by Module

### Authentication & Users (6 tables)
| Table | Model | Description |
|-------|-------|-------------|
| `users` | User | Custom user model (extends AbstractUser) |
| `roles` | Role | RBAC roles (Admin, Teacher, Accountant, etc.) |
| `permissions` | Permission | Granular permissions per module |
| `role_permissions` | RolePermission | M2M through: Role ↔ Permission |
| `user_roles` | UserRole | M2M through: User ↔ Role |
| `django_session` | Session | Django session tracking |

### Student Management (17 tables)
| Table | Model | Description |
|-------|-------|-------------|
| `students` | Student | Core student record (50+ fields) |
| `academic_years` | AcademicYear | Academic year (2080, 2081, etc.) |
| `classrooms` | ClassRoom | Class (Nursery, 1, 2... 12) |
| `sections` | Section | Section A, B, C per class |
| `student_types` | StudentType | Regular, Scholarship, etc. |
| `student_batches` | StudentBatch | Batch grouping |
| `student_groups` | StudentGroup | Science, Commerce, Arts |
| `student_subtypes` | StudentSubtype | Sub-classification |
| `student_castes` | StudentCaste | Caste category |
| `student_hobbies` | StudentHobby | Hobby tags |
| `guardian_relations` | GuardianRelation | Father, Mother, etc. |
| `guardian_groups` | GuardianGroup | Guardian grouping |
| `guardians` | Guardian | Multiple guardians per student |
| `student_documents` | StudentDocument | Uploaded documents |
| `student_medical` | StudentMedical | Medical records (O2O) |
| `student_history` | StudentHistory | Activity log |
| `student_promotions` | StudentPromotion | Class promotion records |
| `teacher_subjects` | TeacherSubject | Teacher-Subject assignment |
| `scholarships` | Scholarship | Scholarship records |
| `admission_applications` | AdmissionApplication | Admission form submissions |

### Fee & Invoicing (14 tables)
| Table | Model | Description |
|-------|-------|-------------|
| `fee_categories` | FeeCategory | Fee grouping |
| `fee_heads` | FeeHead | Tuition, Exam, Transport, etc. |
| `fee_structures` | FeeStructure | Amount per class per head |
| `student_fee_setups` | StudentFeeSetup | Per-student fee customization |
| `student_ledger` | StudentLedger | Double-entry student ledger |
| `invoices` | Invoice | Generated bills |
| `invoice_items` | InvoiceItem | Line items per invoice |
| `refunds` | Refund | Refund records |
| `expenses` | Expense | School expenses |
| `advance_payments` | AdvancePayment | Advance fee records |
| `advance_payment_items` | AdvancePaymentItem | Advance line items |
| `debit_notes` | DebitNote | Debit note records |
| `debit_note_items` | DebitNoteItem | Debit line items |
| `credit_notes` | CreditNote | Credit note records |
| `credit_note_items` | CreditNoteItem | Credit line items |
| `discounts` | Discount | Discount rules |
| `fines` | Fine | Fine rules |

### Payment Processing (4 tables)
| Table | Model | Description |
|-------|-------|-------------|
| `payments` | Payment | Payment transactions |
| `payment_items` | PaymentItem | Payment-to-invoice mapping |
| `payment_gateway_configs` | PaymentGatewayConfig | Gateway credentials |
| `online_payment_transactions` | OnlinePaymentTransaction | Online payment logs |

### School Configuration (8 tables)
| Table | Model | Description |
|-------|-------|-------------|
| `school_profile` | SchoolProfile | School details (singleton) |
| `fiscal_years` | FiscalYear | Financial year |
| `holidays` | Holiday | Holiday calendar |
| `working_days` | WorkingDay | Weekly schedule |
| `time_slots` | TimeSlot | Period definitions |
| `sessions` | Session | Morning/Day sessions |
| `routines` | Routine | Class timetable |
| `branches` | Branch | School branches |

### Attendance (3 tables)
| Table | Model | Description |
|-------|-------|-------------|
| `attendances` | Attendance | Daily attendance (student + teacher) |
| `leave_requests` | LeaveRequest | Leave applications |
| `holiday_assignments` | HolidayAssignment | Holiday homework |

### Examination (6 tables)
| Table | Model | Description |
|-------|-------|-------------|
| `exam_types` | ExamType | Unit Test, Midterm, Final |
| `exams` | Exam | Exam instances |
| `subjects` | Subject | Per-class subjects |
| `marks_entries` | MarksEntry | Individual marks |
| `grades` | Grade | Grading scale |
| `progress_cards` | ProgressCard | Report card data |

### Accounting (7 tables)
| Table | Model | Description |
|-------|-------|-------------|
| `chart_of_accounts` | ChartOfAccount | COA (Asset/Liability/Income/Expense/Equity) |
| `vouchers` | Voucher | Journal/Receipt/Payment/Contra |
| `voucher_items` | VoucherItem | Debit/Credit lines |
| `ledger_reports` | LedgerReport | Account-wise summaries |
| `bank_reconciliations` | BankReconciliation | Bank statement matching |
| `bank_accounts` | BankAccount | School bank accounts |
| `account_seeds` | AccountSeed | COA seeding flag |

### HR & Payroll (8 tables)
| Table | Model | Description |
|-------|-------|-------------|
| `departments` | Department | HR departments |
| `designations` | Designation | Job titles |
| `employees` | Employee | Staff records |
| `salary_structures` | SalaryStructure | Per-employee salary config |
| `payslips` | Payslip | Monthly payslips |
| `allowances` | Allowance | Allowance types |
| `deductions` | Deduction | Deduction types |
| `leave_types` | LeaveType | Leave categories |
| `employee_leaves` | EmployeeLeave | Leave records |

### Inventory (5 tables)
| Table | Model | Description |
|-------|-------|-------------|
| `categories` | Category | Product categories |
| `products` | Product | Inventory items |
| `stock_movements` | StockMovement | Stock in/out tracking |
| `purchases` | Purchase | Purchase records |
| `stock_adjustments` | StockAdjustment | Manual adjustments |
| `suppliers` | Supplier | Vendor records |

### Library (5 tables)
| Table | Model | Description |
|-------|-------|-------------|
| `publishers` | Publisher | Book publishers |
| `authors` | Author | Book authors |
| `books` | Book | Book catalog |
| `book_issue_returns` | BookIssueReturn | Issue/return tracking |

### Transport (7 tables)
| Table | Model | Description |
|-------|-------|-------------|
| `vehicles` | Vehicle | Bus/van records |
| `drivers` | Driver | Driver records |
| `routes` | Route | Route definitions |
| `stops` | Stop | Route stops |
| `trips` | Trip | Trip tracking |
| `transport_allocations` | TransportAllocation | Student-route mapping |
| `fuel_logs` | FuelLog | Fuel expenditure |

### Hostel (6 tables)
| Table | Model | Description |
|-------|-------|-------------|
| `hostel_buildings` | HostelBuilding | Building records |
| `hostel_rooms` | HostelRoom | Room records |
| `hostel_beds` | HostelBed | Bed tracking |
| `hostel_allocations` | HostelAllocation | Student-room mapping |
| `hostel_food_menus` | HostelFoodMenu | Meal planning |
| `hostel_attendances` | HostelAttendance | Hostel attendance |

### Notification (5 tables)
| Table | Model | Description |
|-------|-------|-------------|
| `sms_logs` | SMSLog | SMS sent records |
| `email_logs` | EmailLog | Email sent records |
| `notifications` | Notification | In-app notifications |
| `sms_templates` | SMSTemplate | SMS templates |
| `email_templates` | EmailTemplate | Email templates |

### Audit & Security (3 tables)
| Table | Model | Description |
|-------|-------|-------------|
| `audit_logs` | AuditLog | Action tracking |
| `login_historys` | LoginHistory | Login/logout tracking |

### Certificates (2 tables)
| Table | Model | Description |
|-------|-------|-------------|
| `certificate_templates` | CertificateTemplate | TC, CC, BC templates |
| `certificates` | Certificate | Generated certificates |

### Backup (1 table)
| Table | Model | Description |
|-------|-------|-------------|
| `database_backups` | DatabaseBackup | Backup records |

## 2.3 Key Relationships

```
User ──O2O── Student
User ──O2O── Employee
Student ──FK── ClassRoom
Student ──FK── Section
Student ──FK── AcademicYear
Student ──1:N── Guardian
Student ──1:N── Invoice
Student ──1:N── Payment
Student ──1:N── Attendance
Student ──1:N── MarksEntry
Student ──1:N── BookIssueReturn
Student ──FK── TransportAllocation ──FK── Route
Student ──FK── HostelAllocation ──FK── HostelBed
Invoice ──1:N── InvoiceItem
Invoice ──1:N── PaymentItem
Payment ──1:N── PaymentItem
ChartOfAccount ──1:N── VoucherItem
Voucher ──1:N── VoucherItem
Employee ──FK── Department
Employee ──FK── Designation
Employee ──1:N── SalaryStructure
Employee ──1:N── Payslip
```

## 2.4 Indexes & Constraints

- **Unique Constraints**: `student + date` (attendance), `exam + student + subject` (marks), `class_room + fee_head + academic_year` (fee structure)
- **Unique Together**: `role + permission`, `user + role`, `teacher + subject + academic_year`
- **Check Constraints**: Debit/Credit balance in vouchers
- **Default Ordering**: Most models ordered by `-created_at` or `name`

## 2.5 Migration History

| App | Migrations | Purpose |
|-----|-----------|---------|
| accounts | 0001, 0002 | User model, permissions |
| students | 0001, 0002, 0003 | Student models, promotions, scholarships |
| fees | 0001, 0002 | Fee/invoice models, ledger, discounts |
| payments | 0001, 0002 | Payment models, gateway config |
| school | 0001, 0002 | School config, branches |
| attendance | 0001, 0002 | Attendance, leaves |
| examination | 0001, 0002 | Exams, marks, grades |
| accounting | 0001, 0002, 0003 | COA, vouchers, bank accounts |
| hr | 0001, 0002 | Employees, payroll, leaves |
| inventory | 0001, 0002 | Products, suppliers |
| library | 0001 | Books, issues |
| transport | 0001 | Vehicles, routes, trips |
| hostel | 0001 | Buildings, rooms, allocations |
| notification | 0001 | SMS/Email logs |
| certificates | 0001 | Templates, certificates |
| audit_log | 0001 | Audit trail |
| backup_restore | 0001 | Backup records |
