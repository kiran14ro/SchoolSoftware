# Volume 12: Fee Module

## Overview

The Fee Module manages the complete fee lifecycle for the school ERP: from defining fee heads and structures, through generating invoices and recording payments, to refunds and expense tracking. The module is located at `backend/apps/fees/` and integrates tightly with the `students`, `payments`, and `accounting` apps. All monetary amounts use `DecimalField(max_digits=12, decimal_places=2)` with Nepali calendar (Bikram Sambat) date support alongside Gregorian dates.

The frontend exposes three pages: `FeeHeadsPage`, `FeeStructurePage`, and `InvoicesPage`, all powered by the `/api/fees/` REST endpoints.

---

## Database Models

### FeeCategory

Groups fee heads into logical categories.

| Field              | Type           | Description                                    |
|--------------------|----------------|------------------------------------------------|
| name               | CharField(200) | Category name                                  |
| description        | TextField      | Optional description                           |
| is_active          | BooleanField   | Whether the category is currently active       |
| created_at         | DateTimeField  | Auto timestamp                                 |

DB Table: `fee_categories`

---

### Discount

Shell discount/scholarship scheme definition.

| Field              | Type                      | Description                              |
|--------------------|---------------------------|------------------------------------------|
| name               | CharField(200)            | Discount name                            |
| discount_type      | CharField(20)             | Choices: `percentage`, `fixed`           |
| value              | DecimalField(10,2)        | Percentage value or fixed rupee amount   |
| is_active          | BooleanField              | Active flag                              |
| description        | TextField                 | Details                                  |
| created_at         | DateTimeField             | Auto timestamp                           |

---

### Fine

Configurable fine schema for late payments or violations.

| Field              | Type                      | Description                              |
|--------------------|---------------------------|------------------------------------------|
| name               | CharField(200)            | Fine name                                |
| fine_type          | CharField(20)             | Choices: `daily`, `weekly`, `monthly`, `fixed` |
| amount             | DecimalField(10,2)        | Fine amount                              |
| is_active          | BooleanField              | Active flag                              |
| description        | TextField                 | Details                                  |
| created_at         | DateTimeField             | Auto timestamp                           |

---

### FeeHead

Defines an individual line item that can appear on invoices. Each fee head belongs to a category and has a condition type.

| Field           | Type                               | Description                                       |
|-----------------|------------------------------------|---------------------------------------------------|
| name            | CharField(80)                      | Human-readable name                               |
| fee_category    | ForeignKey(FeeCategory)            | Optional category link                            |
| code            | CharField(20)                      | Unique short code (e.g. `TUIT`, `EXAM`)           |
| condition       | CharField(20)                      | Choices: `monthly`, `one_time`, `exam`, `transport`, `computer_lab`, `library`, `late_fee` |
| is_active       | BooleanField                       | Active flag                                       |
| order           | IntegerField                       | Display ordering                                  |
| created_at      | DateTimeField                      | Auto timestamp                                    |

Properties:
- `is_monthly` → True when `condition == 'monthly'`
- `is_one_time` → True when `condition == 'one_time'`

DB Table: `fee_heads`

---

### FeeStructure

Maps a fee head to a specific class room with a configured amount for an academic year. One row per (class_room, fee_head, academic_year).

| Field           | Type                               | Description                                       |
|-----------------|------------------------------------|---------------------------------------------------|
| class_room      | ForeignKey(students.ClassRoom)     | Target class                                     |
| fee_head        | ForeignKey(FeeHead)                | Which fee head                                   |
| amount          | DecimalField(10,2)                 | Configured amount                                |
| academic_year   | ForeignKey(students.AcademicYear)  | Academic year this applies to                    |
| created_at      | DateTimeField                      | Auto timestamp                                    |

Constraints: `unique_together = ['class_room', 'fee_head', 'academic_year']`

DB Table: `fee_structures`

---

### StudentFeeSetup

Per-student custom rate override for a fee head, including a percentage or fixed discount applied on top.

| Field           | Type                               | Description                                       |
|-----------------|------------------------------------|---------------------------------------------------|
| student         | ForeignKey(students.Student)       | Target student                                   |
| fee_head        | ForeignKey(FeeHead)                | Which fee head                                   |
| academic_year   | ForeignKey(students.AcademicYear)  | Applicable academic year                         |
| rate            | DecimalField(10,2)                 | Standard rate                                    |
| discount        | DecimalField(10,2)                 | Absolute discount                                |
| discount_pct    | DecimalField(5,2)                  | Percentage discount                              |
| student_rate    | DecimalField(10,2)                 | Final custom rate for the student                |
| scholarship     | CharField(20)                      | Optional scholarship tag                         |
| remarks         | CharField(200)                     | Notes                                            |
| created_at      | DateTimeField                      | Auto timestamp                                    |

Constraints: `unique_together = ['student', 'fee_head', 'academic_year']`

DB Table: `student_fee_setups`

---

### Invoice

The central billing document. Each invoice has a unique auto-generated `invoice_no` prefixed with `INV-`, and a status that tracks its lifecycle.

| Field           | Type                               | Description                                       |
|-----------------|------------------------------------|---------------------------------------------------|
| invoice_no      | CharField(30)                      | Unique invoice number (auto-generated as `INV-000001+`) |
| student         | ForeignKey(students.Student)       | Student billed                                   |
| academic_year   | ForeignKey(students.AcademicYear)  | Academic year                                   |
| issue_date      | DateField                          | Gregorian date issued                             |
| issue_date_bs   | CharField(20)                      | Bikram Sambat issue date                          |
| due_date        | DateField                          | Gregorian payment deadline                        |
| due_date_bs     | CharField(20)                      | Bikram Sambat due date                            |
| status          | CharField(10)                      | Choices: `unpaid`, `partial`, `paid`, `overdue`   |
| is_paid         | BooleanField                       | Legacy flag                                      |
| paid_date       | DateField                          | Date fully paid (nullable)                       |
| paid_date_bs    | CharField(20)                      | Bikram Sambat paid date                           |
| payment_mode    | CharField(20)                      | Mode used for payment                            |
| transaction_id  | CharField(80)                      | Gateway or bank transaction ref                   |
| discount        | DecimalField(10,2)                 | Total invoice discount                           |
| fine            | DecimalField(10,2)                 | Late fee or other fine                           |
| vat             | DecimalField(10,2)                 | Applicable VAT                                   |
| amount_paid     | DecimalField(10,2)                 | Cumulative amount paid                           |
| previous_due    | DecimalField(10,2)                 | Outstanding due brought forward                  |
| receipt_no      | CharField(30)                      | Receipt number                                   |
| remarks         | CharField(200)                     | Free-form notes                                  |
| created_by      | ForeignKey(settings.AUTH_USER_MODEL) | User who created it                            |
| created_at      | DateTimeField                      | Auto timestamp                                    |
| updated_at      | DateTimeField                      | Auto timestamp on update                          |

Properties:
- `total` → Sum of all `InvoiceItem.amount`
- `grand_total` → `total - discount + fine + vat`
- `balance` → `grand_total - amount_paid + previous_due`
- `is_fully_paid` → `balance <= 0`

DB Table: `invoices`

---

### InvoiceItem

Line item within an Invoice. Monthly fee heads may spawn multiple items (one per month).

| Field           | Type                               | Description                                       |
|-----------------|------------------------------------|---------------------------------------------------|
| invoice         | ForeignKey(Invoice)                | Parent invoice                                   |
| fee_head        | ForeignKey(FeeHead)                | Which fee head                                   |
| amount          | DecimalField(10,2)                 | Line amount                                      |
| month           | CharField(20)                      | Nepali month name (for monthly fees) or blank    |
| description     | CharField(200)                     | Line description                                 |

DB Table: `invoice_items`

---

### Refund

Records a refund issued against an invoice upon full or partial return of payment.

| Field           | Type                               | Description                                       |
|-----------------|------------------------------------|---------------------------------------------------|
| invoice         | ForeignKey(Invoice)                | Refunded invoice                                 |
| amount          | DecimalField(10,2)                 | Refund amount                                    |
| reason          | CharField(200)                     | Reason for refund                                |
| refund_mode     | CharField(20)                      | Payment mode used for refund                     |
| date            | DateField                          | Gregorian refund date                            |
| date_bs         | CharField(20)                      | Bikram Sambat refund date                        |
| created_by      | ForeignKey(settings.AUTH_USER_MODEL) | Authorised user                               |
| created_at      | DateTimeField                      | Auto timestamp                                    |

DB Table: `refunds`

---

### Expense

Operational expenses (not student-facing) such as stationery, maintenance, electricity, etc.

| Field           | Type                               | Description                                       |
|-----------------|------------------------------------|---------------------------------------------------|
| title           | CharField(200)                     | Expense description                              |
| category        | CharField(20)                      | Choices: `Salary`, `Stationery`, `Maintenance`, `Electricity`, `Transport`, `Event`, `Furniture`, `Other` |
| amount          | DecimalField(10,2)                 | Expense amount                                   |
| date            | DateField                          | Gregorian date                                   |
| date_bs         | CharField(20)                      | Bikram Sambat date                               |
| paid_to         | CharField(120)                     | Vendor / payee                                   |
| payment_mode    | CharField(20)                      | Mode of payment                                  |
| bill_no         | CharField(50)                      | Reference bill number                            |
| remarks         | CharField(200)                     | Additional notes                                 |
| receipt         | FileField                          | Uploaded receipt document                        |
| created_by      | ForeignKey(settings.AUTH_USER_MODEL) | Recording user                                |
| created_at      | DateTimeField                      | Auto timestamp                                    |

DB Table: `expenses`

---

### AdvancePayment

Pre-payments made by a student against future fee obligations.

| Field           | Type                               | Description                                       |
|-----------------|------------------------------------|---------------------------------------------------|
| student         | ForeignKey(students.Student)       | Paying student                                   |
| academic_year   | ForeignKey(students.AcademicYear)  | Academic year                                   |
| date            | DateField                          | Gregorian date                                   |
| date_bs         | CharField(20)                      | Bikram Sambat date                               |
| advance_month   | CharField(20)                      | Month being paid in advance                      |
| payment_method  | CharField(20)                      | e.g. `Cash`, `Bank Transfer`                     |
| total_amount    | DecimalField(10,2)                 | Total advance amount                             |
| created_at      | DateTimeField                      | Auto timestamp                                    |

DB Table: `advance_payments`

#### AdvancePaymentItem

| Field           | Type                               | Description                                       |
|-----------------|------------------------------------|---------------------------------------------------|
| advance         | ForeignKey(AdvancePayment)         | Parent advance                                   |
| fee_head        | ForeignKey(FeeHead)                | Which fee head being prepaid                     |
| rate            | DecimalField(10,2)                 | Standard rate                                    |
| amount          | DecimalField(10,2)                 | Advance amount for this head                     |

DB Table: `advance_payment_items`

---

### DebitNote

Used to raise additional charges or adjustments against a student's account.

| Field           | Type                               | Description                                       |
|-----------------|------------------------------------|---------------------------------------------------|
| student         | ForeignKey(students.Student)       | Target student                                   |
| academic_year   | ForeignKey(students.AcademicYear)  | Academic year                                   |
| date            | DateField                          | Gregorian date                                   |
| date_bs         | CharField(20)                      | Bikram Sambat date                               |
| total_amount    | DecimalField(10,2)                 | Total debit note value                           |
| created_at      | DateTimeField                      | Auto timestamp                                    |

DB Table: `debit_notes`

#### DebitNoteItem

| Field           | Type                               | Description                                       |
|-----------------|------------------------------------|---------------------------------------------------|
| debit_note      | ForeignKey(DebitNote)              | Parent debit note                                |
| fee_head        | ForeignKey(FeeHead)                | Fee head charged                                 |
| rate            | DecimalField(10,2)                 | Standard rate                                    |
| amount          | DecimalField(10,2)                 | Charged amount                                   |
| reason          | CharField(200)                     | Reason for debit                                 |
| remarks         | CharField(200)                     | Additional notes                                 |

DB Table: `debit_note_items`

---

### CreditNote

Counterpart to DebitNote – issued when value needs to be credited back to a student.

| Field           | Type                               | Description                                       |
|-----------------|------------------------------------|---------------------------------------------------|
| student         | ForeignKey(students.Student)       | Target student                                   |
| academic_year   | ForeignKey(students.AcademicYear)  | Academic year                                   |
| date            | DateField                          | Gregorian date                                   |
| date_bs         | CharField(20)                      | Bikram Sambat date                               |
| total_amount    | DecimalField(10,2)                 | Total credit note value                          |
| created_at      | DateTimeField                      | Auto timestamp                                    |

DB Table: `credit_notes`

#### CreditNoteItem

| Field           | Type                               | Description                                       |
|-----------------|------------------------------------|---------------------------------------------------|
| credit_note     | ForeignKey(CreditNote)             | Parent credit note                               |
| fee_head        | ForeignKey(FeeHead)                | Fee head being credited                          |
| rate            | DecimalField(10,2)                 | Standard rate                                    |
| amount          | DecimalField(10,2)                 | Credited amount                                  |
| reason          | CharField(200)                     | Reason for credit                                |
| remarks         | CharField(200)                     | Additional notes                                 |

DB Table: `credit_note_items`

---

### StudentLedger

Transaction-level ledger for every fee-related event per student per academic year.

| Field           | Type                               | Description                                       |
|-----------------|------------------------------------|---------------------------------------------------|
| student         | ForeignKey(students.Student)       | Ledger owner                                     |
| academic_year   | ForeignKey(students.AcademicYear)  | Academic year                                   |
| transaction_type| CharField(20)                      | Choices: `invoice`, `payment`, `refund`, `discount`, `fine`, `advance`, `opening` |
| ref_no          | CharField(50)                      | External reference                               |
| date            | DateField                          | Transaction date                                 |
| date_bs         | CharField(20)                      | Bikram Sambat date                               |
| description     | CharField(200)                     | Transaction description                          |
| debit           | DecimalField(12,2)                 | Charged to student                               |
| credit          | DecimalField(12,2)                 | Applied to student (e.g. payment)                |
| balance         | DecimalField(12,2)                 | Running balance                                  |
| invoice         | ForeignKey(Invoice,null)           | Linked invoice                                   |
| payment         | ForeignKey(payments.Payment,null)  | Linked payment                                   |
| created_at      | DateTimeField                      | Auto timestamp                                    |

Properties:
- `amount` → `debit - credit`

DB Table: `student_ledger`

---

## API Endpoints

All fee endpoints are mounted under `/api/fees/` via Django REST Framework routers.

### FeeHeadViewSet  —  `/api/fees/heads/`

| Method | Path                  | Action                  | Notes                                  |
|--------|-----------------------|-------------------------|----------------------------------------|
| GET    | `/heads/`             | List                    | Filter: `condition`, `is_active`; Search: `name`, `code` |
| POST   | `/heads/`             | Create                  |                                        |
| GET    | `/heads/{id}/`        | Retrieve                |                                        |
| PUT    | `/heads/{id}/`        | Update                  |                                        |
| PATCH  | `/heads/{id}/`        | Partial update          |                                        |
| DELETE | `/heads/{id}/`        | Destroy                 |                                        |

### FeeStructureViewSet  —  `/api/fees/structure/`

| Method | Path                  | Action                  | Notes                                  |
|--------|-----------------------|-------------------------|----------------------------------------|
| GET    | `/structure/`         | List                    | Filter: `class_room`, `academic_year`, `fee_head`; Search: `class_room__name`, `fee_head__name` |
| POST   | `/structure/`         | Create                  |                                        |
| PUT    | `/structure/{id}/`    | Update                  |                                        |
| PATCH  | `/structure/{id}/`    | Partial update          |                                        |
| DELETE | `/structure/{id}/`    | Destroy                 |                                        |
| POST   | `/structure/bulk_create/` | Custom action       | Body: `{ structures: [{class_room, fee_head, academic_year, amount}, ...] }`; Upserts via `update_or_create` |

### InvoiceViewSet  —  `/api/fees/invoices/`

| Method | Path                       | Action                  | Notes                                  |
|--------|----------------------------|-------------------------|----------------------------------------|
| GET    | `/invoices/`               | List                    | Uses `InvoiceListSerializer`; Filters: `student`, `status`, `academic_year`; Search: `invoice_no`, student name/admission; Ordering: `created_at`, `due_date`, `status` |
| POST   | `/invoices/`               | Create                  | Uses `InvoiceSerializer`               |
| GET    | `/invoices/{id}/`          | Retrieve                | Includes nested `items` and `refunds`  |
| PUT    | `/invoices/{id}/`          | Update                  |                                        |
| PATCH  | `/invoices/{id}/`          | Partial update          |                                        |
| DELETE | `/invoices/{id}/`          | Destroy                 |                                        |
| POST   | `/invoices/{id}/add_refund/`| Custom action           | Body: `RefundSerializer` payload; Updates invoice `amount_paid` and `status` |
| POST   | `/invoices/generate/`      | Custom action (bulk)    | `GenerateInvoiceSerializer`: `student_ids[]`, `academic_year`, `fee_head_ids[]`, `months[]`, `issue_date`, `due_date`, `discount`, `fine`, `remarks`. Spawns Invoice + invoice items per student atomically. |

### RefundViewSet  —  `/api/fees/refunds/`

| Method | Path                  | Action                  | Notes                                  |
|--------|-----------------------|-------------------------|----------------------------------------|
| GET    | `/refunds/`           | List                    | Filter: `invoice`, `refund_mode`       |
| POST   | `/refunds/`           | Create                  |                                        |
| GET/PUT/PATCH/DELETE | `/refunds/{id}/` | CRUD                 |                                        |

### ExpenseViewSet  —  `/api/fees/expenses/`

| Method | Path                  | Action                  | Notes                                  |
|--------|-----------------------|-------------------------|----------------------------------------|
| GET    | `/expenses/`          | List                    | Filter: `category`, `payment_mode`; Search: `title`, `paid_to`, `bill_no`; Ordering: `date`, `amount`, `created_at` |
| POST   | `/expenses/`          | Create                  |                                        |
| GET/PUT/PATCH/DELETE | `/expenses/{id}/` | CRUD               |                                        |

### FeeCategoryViewSet  —  `/api/fees/categories/`

Standard CRUD. Filter: `is_active`; Search: `name`.

### DiscountViewSet  —  `/api/fees/discounts/`

Standard CRUD. Filter: `discount_type`, `is_active`; Search: `name`.

### FineViewSet  —  `/api/fees/fines/`

Standard CRUD. Filter: `fine_type`, `is_active`; Search: `name`.

---

## Key Features

### Invoice Generation

The `POST /api/fees/invoices/generate/` endpoint accepts a list of student IDs, fee head IDs, an academic year, and optional month list. It iterates each student, fetches the `FeeStructure` for their class room, and creates `Invoice` + `InvoiceItem` records in bulk. Monthly fee heads produce one item per month in the provided list.

### Student Ledger

Every financial event — invoice creation, payment, refund, discount, fine, advance, opening balance — is posted to the `StudentLedger` table as a debit or credit entry, maintaining a running `balance` per student per academic year.

### Payment Integration

When payments are recorded through the `payments` app (`POST /api/payments/record/`), the payment logic updates `Invoice.amount_paid`, transitions `status` to `partial` or `paid`, and the ledger entries are expected to be created downstream.

### Advance & Note Management

`AdvancePayment`, `DebitNote`, and `CreditNote` all support multi-line item detail tables (`*_item`). These models are serialized and registered in `serializers.py` and admin, so they are fully CRUD-capable even though no dedicated viewsets are exposed beyond the primary entities listed above.

### Expense Tracking

Non-student operational expenses are managed through the `Expense` model with category choices spanning salary, stationery, maintenance, electricity, transport, events, furniture, and other. Receipt files can be uploaded via the `FileField`.

---

## Admin Configuration

Registered in `backend/apps/fees/admin.py`:

- **FeeHead**: list_display `[name, code, condition, is_active]`, filters `[condition, is_active]`
- **FeeStructure**: list_display `[class_room, fee_head, amount, academic_year]`, filters `[class_room, academic_year]`
- **Invoice**: inlines `[InvoiceItemInline, RefundInline]`, list_display `[invoice_no, student, status, amount_paid, issue_date, due_date]`, search `[invoice_no, student__first_name, student__admission_no]`
- **Refund**: list_display `[invoice, amount, refund_mode, date]`
- **Expense**: list_display `[title, category, amount, date, payment_mode]`, search `[title, paid_to]`
- **StudentFeeSetup**: list_display `[student, fee_head, rate, discount, student_rate, academic_year]`
- **FeeCategory, Discount, Fine**: search + is_active filters

---

## Frontend Pages

### FeeHeadsPage  (`src/pages/FeeHeadsPage.tsx`)

- Displays paginated list of fee heads via `feeHeads.list()`
- Form for creating new fee heads: name, code, condition (monthly, one_time, exam, transport, computer_lab, library, late_fee)
- Condition rendered as colored badges
- Delete action per row

### FeeStructurePage  (`src/pages/FeeStructurePage.tsx`)

- Selects a class room from a dropdown; loads existing fee structure rates for that class filtered by `is_active`
- Renders a table of all active fee heads with amount input fields
- Calls `feeStructures.bulkCreate(items)` to upsert all rates at once
- Academic year is auto-locked to the current year

### InvoicesPage  (`src/pages/InvoicesPage.tsx`)

- Lists invoices with paginated data; columns: invoice_no, student name, class, issue/due dates, total, paid, balance, status
- Status badges: unpaid=red, partial=warning, paid=green, overdue=red
- Filters by status and free-text search (invoice no, student name)
- "+Generate Invoices" button opens the generate flow
- Row links to detail view (`/invoices/{id}/`)

---

## Related Modules

- **Payments** (`apps/payments`) — Payment recording logic and online gateway transaction tracking
- **Accounting** (`apps/accounting`) — Voucher posting and ledger reports
- **Students** (`apps/students`) — Source for Student, ClassRoom, AcademicYear, Section foreign keys
- **Accounts** (`apps.accounts`) — User model for `created_by`
