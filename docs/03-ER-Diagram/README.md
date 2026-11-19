# Volume 3: ER Diagram

## 3.1 Entity Relationship Overview

This volume provides text-based ER diagrams for all major modules. For visual diagrams, use tools like dbdiagram.io, draw.io, or pgAdmin.

## 3.2 Core Entity Map

```
┌─────────────────────────────────────────────────────────────────────┐
│                        AUTHENTICATION                                │
│                                                                     │
│  ┌──────────┐    ┌──────────────┐    ┌──────────────┐              │
│  │   User   │───O2O───│   Student   │───FK───│  ClassRoom  │              │
│  │          │───O2O───│             │───FK───│  Section    │              │
│  │  role    │         │  academic   │───FK───│AcademicYear │              │
│  │  phone   │         │  _year      │        └──────────────┘              │
│  └────┬─────┘         └──────┬──────┘                                      │
│       │                      │                                             │
│  ┌────▼─────┐         ┌──────▼──────┐                                      │
│  │UserRole  │         │  Guardian   │                                      │
│  └────┬─────┘         │  Document   │                                      │
│       │               │  Medical    │                                      │
│  ┌────▼─────┐         │  History    │                                      │
│  │Role      │         │  Promotion  │                                      │
│  └────┬─────┘         │  Scholarship│                                      │
│       │               └─────────────┘                                      │
│  ┌────▼──────────┐                                                         │
│  │RolePermission │                                                         │
│  └────┬──────────┘                                                         │
│       │                                                                    │
│  ┌────▼─────┐                                                              │
│  │Permission│                                                              │
│  └──────────┘                                                              │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                          FEE MODULE                                  │
│                                                                     │
│  ┌──────────┐    ┌──────────────┐    ┌──────────────┐              │
│  │FeeCategory│───FK──│   FeeHead    │───FK───│FeeStructure  │              │
│  └──────────┘         │  condition  │        │  amount      │              │
│                       │  code       │        └──────┬──────┘              │
│                       └──────┬──────┘               │                     │
│                              │                      │                     │
│  ┌──────────┐    ┌──────────▼──────┐    ┌──────────▼──────┐              │
│  │Student   │───FK──│StudentFeeSetup │    │  ClassRoom     │              │
│  │          │───FK──│  rate/discount │    └────────────────┘              │
│  └────┬─────┘         └──────────────┘                                     │
│       │                                                                    │
│  ┌────▼────────┐    ┌──────────────┐    ┌──────────────┐                  │
│  │  Invoice    │───FK──│ InvoiceItem  │    │  Student     │                  │
│  │  invoice_no │        │  amount      │    │  Ledger      │                  │
│  │  status     │        │  month       │    │  debit/credit│                  │
│  │  discount   │        └──────────────┘    └──────────────┘                  │
│  │  fine       │                                                              │
│  └────┬────────┘                                                              │
│       │                                                                      │
│  ┌────▼────────┐    ┌──────────────┐                                         │
│  │  Payment    │───FK──│ PaymentItem  │                                         │
│  │  payment_no │        │  amount      │                                         │
│  │  amount     │        │  month       │                                         │
│  └─────────────┘        └──────────────┘                                         │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                       ACCOUNTING MODULE                              │
│                                                                     │
│  ┌──────────────┐                                                   │
│  │ChartOfAccount │                                                   │
│  │  code         │                                                   │
│  │  account_type │  (Asset/Liability/Income/Expense/Equity)         │
│  │  parent (self)│                                                   │
│  └──────┬───────┘                                                   │
│         │                                                           │
│  ┌──────▼───────┐    ┌──────────────┐    ┌──────────────┐          │
│  │   Voucher    │───FK──│ VoucherItem  │    │FiscalYear    │          │
│  │  voucher_no  │        │  debit       │    │  name         │          │
│  │  type        │        │  credit      │    │  start/end    │          │
│  │  status      │        │  account FK  │    └──────────────┘          │
│  └──────────────┘        └──────────────┘                              │
│                                                                     │
│  ┌──────────────┐    ┌──────────────┐                                │
│  │ LedgerReport  │    │BankReconcil. │                                │
│  │  opening_bal  │    │  bank_bal    │                                │
│  │  total_debit  │    │  book_bal    │                                │
│  │  total_credit │    └──────────────┘                                │
│  └──────────────┘                                                      │
│                                                                     │
│  ┌──────────────┐                                                     │
│  │ BankAccount   │                                                     │
│  │  bank_name    │                                                     │
│  │  account_no   │                                                     │
│  │  balance      │                                                     │
│  └──────────────┘                                                     │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                        HR & PAYROLL                                  │
│                                                                     │
│  ┌──────────┐    ┌──────────────┐    ┌──────────────┐              │
│  │Department │───FK──│ Designation  │───FK───│  Employee    │              │
│  └──────────┘         └──────────────┘        │  O2O→ User   │              │
│                                               │  emp_code    │              │
│  ┌──────────┐    ┌──────────────┐             └──────┬──────┘              │
│  │Allowance │    │  Deduction   │                    │                     │
│  └──────────┘    └──────────────┘                    │                     │
│                                                      │                     │
│  ┌──────────────┐    ┌──────────────┐               │                     │
│  │SalaryStructure│───FK──│   Payslip     │───FK──────────┘                     │
│  │  basic_salary │        │  net_pay      │                                     │
│  │  allowances   │        │  month/year   │                                     │
│  └──────────────┘        └──────────────┘                                     │
│                                                                     │
│  ┌──────────────┐    ┌──────────────┐                               │
│  │  LeaveType    │───FK──│ EmployeeLeave │                               │
│  │  days_per_year│        │  status       │                               │
│  └──────────────┘        └──────────────┘                               │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                      TRANSPORT & HOSTEL                              │
│                                                                     │
│  ┌──────────┐    ┌──────────┐    ┌──────────┐                      │
│  │ Vehicle  │    │  Driver  │    │  Route   │                      │
│  │  bus_no  │    │  license │    │  name    │                      │
│  └────┬─────┘    └──────────┘    └────┬─────┘                      │
│       │                               │                              │
│  ┌────▼────────┐    ┌──────────┐    ┌─▼──────────┐                  │
│  │   Trip      │    │   Stop   │    │Transport   │                  │
│  │  trip_date  │    │  name    │    │Allocation  │                  │
│  └─────────────┘    └──────────┘    │  student FK│                  │
│                                     └────────────┘                  │
│  ┌──────────┐    ┌──────────┐    ┌──────────┐                      │
│  │ Hostel   │───FK──│HostelRoom│───FK───│ HostelBed│                      │
│  │ Building │        │  room_no │        │  bed_no  │                      │
│  └──────────┘        └────┬─────┘        └────┬─────┘                      │
│                           │                   │                            │
│                     ┌─────▼───────────┐  ┌────▼──────────┐                 │
│                     │HostelAllocation │  │HostelAttendanc│                 │
│                     │  student FK     │  │  status       │                 │
│                     └─────────────────┘  └───────────────┘                 │
└─────────────────────────────────────────────────────────────────────┘
```

## 3.3 Foreign Key Relationships Summary

| From Table | To Table | FK Field | On Delete |
|-----------|----------|----------|-----------|
| Student | User | user | SET_NULL |
| Student | ClassRoom | current_class | SET_NULL |
| Student | Section | section | SET_NULL |
| Student | AcademicYear | academic_year | SET_NULL |
| Guardian | Student | student | CASCADE |
| Invoice | Student | student | CASCADE |
| Invoice | AcademicYear | academic_year | PROTECT |
| InvoiceItem | Invoice | invoice | CASCADE |
| InvoiceItem | FeeHead | fee_head | PROTECT |
| Payment | Student | student | CASCADE |
| PaymentItem | Payment | payment | CASCADE |
| PaymentItem | Invoice | invoice | PROTECT |
| VoucherItem | Voucher | voucher | CASCADE |
| VoucherItem | ChartOfAccount | account | CASCADE |
| MarksEntry | Exam | exam | CASCADE |
| MarksEntry | Student | student | CASCADE |
| MarksEntry | Subject | subject | CASCADE |
| Attendance | Student | student | CASCADE |
| BookIssueReturn | Book | book | CASCADE |
| BookIssueReturn | Student | student | CASCADE |
| TransportAllocation | Student | student | CASCADE |
| HostelAllocation | Student | student | CASCADE |
| Payslip | Employee | employee | CASCADE |

## 3.4 Many-to-Many Relationships

| Table A | Table B | Through Model | On Delete |
|---------|---------|---------------|-----------|
| Role | Permission | RolePermission | CASCADE |
| User | Role | UserRole | CASCADE |

## 3.5 One-to-One Relationships

| Table A | Table B | Field | On Delete |
|---------|---------|-------|-----------|
| User | Student | user | SET_NULL |
| User | Employee | user | SET_NULL |
| Student | StudentMedical | student | CASCADE |
