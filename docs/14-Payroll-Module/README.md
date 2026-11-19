# Volume 14: Payroll Module

## Overview

The Payroll Module manages employee compensation. It is implemented within the `backend/apps/hr/` app alongside core HR functionality. Payroll covers configuration of allowances and deductions, per-employee salary structures (with allowances and statutory deduction percentages), and payslip generation and tracking.

The frontend exposes a `PayrollPage` with four tabs: Allowances, Deductions, Salary Structures, and Payslips. All payroll CRUD API calls are mounted under `/api/hr/`.

**Location:** `backend/apps/hr/`
**Frontend:** `frontend/src/pages/PayrollPage.tsx`
**API integration:** `frontend/src/api/index.ts` → `payrollApi`

---

## Database Models

Payroll models are defined in `backend/apps/hr/models.py`.

### Allowance

Defines a reusable allowance template (e.g. House Rent, Medical, Transport). Can be a fixed amount or a percentage of basic salary.

| Field              | Type                                | Description                                       |
|--------------------|-------------------------------------|---------------------------------------------------|
| name               | CharField(100)                      | Unique allowance name                             |
| code               | CharField(20)                       | Unique short code                                 |
| is_percentage      | BooleanField                        | If True, `default_amount` is a % of basic salary  |
| default_amount     | DecimalField(10,2)                  | Base amount or percent                            |
| is_active          | BooleanField                        | Active flag                                       |

DB Table: `allowances`
Ordering: `['name']`

---

### Deduction

Defines a reusable deduction template (e.g. PF, CIT, Tax). Supports mandatory deducations that cannot be skipped.

| Field              | Type                                | Description                                       |
|--------------------|-------------------------------------|---------------------------------------------------|
| name               | CharField(100)                      | Unique deduction name                             |
| code               | CharField(20)                       | Unique short code                                 |
| is_percentage      | BooleanField                        | If True, `default_amount` is a % of basic salary  |
| default_amount     | DecimalField(10,2)                  | Base amount or percent                            |
| is_mandatory       | BooleanField                        | Cannot be excluded from payslip                   |
| is_active          | BooleanField                        | Active flag                                       |

DB Table: `deductions`
Ordering: `['name']`

---

### SalaryStructure

Per-employee compensation configuration. One salary structure is effective per employee per period. The structure specifies base salary, multiple allowances, bonus percentage, and statutory deduction percentages.

| Field               | Type                                | Description                                       |
|---------------------|-------------------------------------|---------------------------------------------------|
| employee            | ForeignKey('hr.Employee')           | The employee                                     |
| effective_from      | DateField                           | Gregorian start date of this structure            |
| effective_from_bs   | CharField(20)                       | Bikram Sambat start date                          |
| basic_salary        | DecimalField(10,2)                  | Basic monthly salary                              |
| house_rent          | DecimalField(10,2)                  | House Rent Allowance (HRA)                        |
| dearness_allowance  | DecimalField(10,2)                  | Dearness Allowance (DA)                           |
| transport_allowance | DecimalField(10,2)                  | Transport Allowance                               |
| medical_allowance   | DecimalField(10,2)                  | Medical Allowance                                 |
| education_allowance | DecimalField(10,2)                  | Education Allowance                               |
| bonus_percent       | DecimalField(5,2)                   | Bonus as % of basic                               |
| pf_deduct_percent   | DecimalField(5,2)                   | Provident Fund deduction % (default 10)           |
| ssf_deduct_percent  | DecimalField(5,2)                   | Social Security Fund deduction %                  |
| cit_deduct_percent  | DecimalField(5,2)                   | Citizen Investment Trust deduction %              |
| tax_deduct_percent  | DecimalField(5,2)                   | Income tax deduction %                            |
| gross_salary        | DecimalField(12,2)                  | basic + all allowances + bonus (auto-computed)    |
| total_deductions    | DecimalField(12,2)                  | Sum of all statutory deductions (auto-computed)   |
| net_salary          | DecimalField(12,2)                  | gross_salary - total_deductions (auto-computed)   |
| is_active           | BooleanField                        | Active flag                                       |
| created_at          | DateTimeField                       | Auto timestamp                                    |
| updated_at          | DateTimeField                       | Auto timestamp on update                          |

Formula (as used in the frontend PayrollPage):
- `gross = basic + house_rent + dearness_allowance + transport_allowance + medical_allowance + education_allowance + (basic * bonus_percent / 100)`
- `total_deductions = basic * (pf_deduct_percent + ssf_deduct_percent + cit_deduct_percent + tax_deduct_percent) / 100`
- `net = gross - total_deductions`

DB Table: `salary_structures`
Ordering: `['-effective_from']`

---

### Payslip

Generated per employee per month. Captures a snapshot of allowances, deductions, and resulting gross/net pay for a specific Nepali month/year.

| Field               | Type                                | Description                                       |
|---------------------|-------------------------------------|---------------------------------------------------|
| employee            | ForeignKey('hr.Employee')           | Employee being paid                               |
| salary_structure    | ForeignKey(SalaryStructure, null)   | Applicable salary structure at generation time     |
| payslip_no          | CharField(30)                       | Unique payslip number (auto-generated as `PAYSLIP-000001+`) |
| month               | IntegerField                        | 1-12 (Nepali calendar month)                      |
| year                | IntegerField                        | BS year (e.g. 2080)                               |
| basic_salary        | DecimalField(10,2)                  | Basic salary snapshot                             |
| allowances          | JSONField                           | `{allowance_name: amount}` map                    |
| deductions          | JSONField                           | `{deduction_name: amount}` map                    |
| total_allowances    | DecimalField(10,2)                  | Sum of all allowances                             |
| total_deductions    | DecimalField(10,2)                  | Sum of all deductions                             |
| gross_pay           | DecimalField(12,2)                  | basic + total_allowances                          |
| net_pay             | DecimalField(12,2)                  | gross_pay - total_deductions                      |
| status              | CharField(15)                       | Choices: `Draft`, `Generated`, `Paid`, `Cancelled`|
| payment_date        | DateField (null)                    | Date payment was made                             |
| payment_date_bs     | CharField(20)                       | Bikram Sambat payment date                        |
| remarks             | TextField                           | Notes                                             |
| generated_by        | ForeignKey(settings.AUTH_USER_MODEL, null) | User who generated the payslip        |
| created_at          | DateTimeField                       | Auto timestamp                                    |
| updated_at          | DateTimeField                       | Auto timestamp on update                          |

DB Table: `payslips`
Ordering: `['-year', '-month']`

---

## API Endpoints

All endpoints are mounted under `/api/hr/` via a DRF `DefaultRouter`.

### AllowanceViewSet  —  `/api/hr/allowances/`

| Method | Path                 | Action                  |
|--------|----------------------|-------------------------|
| GET    | `/allowances/`       | List                    |
| POST   | `/allowances/`       | Create                  |
| GET    | `/allowances/{id}/`  | Retrieve                |
| PUT    | `/allowances/{id}/`  | Update                  |
| PATCH  | `/allowances/{id}/`  | Partial update          |
| DELETE | `/allowances/{id}/`  | Destroy                 |

---

### DeductionViewSet  —  `/api/hr/deductions/`

| Method | Path                 | Action                  |
|--------|----------------------|-------------------------|
| GET    | `/deductions/`       | List                    |
| POST   | `/deductions/`       | Create                  |
| GET    | `/deductions/{id}/`  | Retrieve                |
| PUT    | `/deductions/{id}/`  | Update                  |
| PATCH  | `/deductions/{id}/`  | Partial update          |
| DELETE | `/deductions/{id}/`  | Destroy                 |

---

### SalaryStructureViewSet  —  `/api/hr/salary-structures/`

| Method | Path                       | Action                  |
|--------|----------------------------|-------------------------|
| GET    | `/salary-structures/`      | List                    |
| POST   | `/salary-structures/`      | Create                  |
| GET    | `/salary-structures/{id}/` | Retrieve                |
| PUT    | `/salary-structures/{id}/` | Update                  |
| PATCH  | `/salary-structures/{id}/` | Partial update          |
| DELETE | `/salary-structures/{id}/` | Destroy                 |

`queryset` uses `select_related('employee')`; serializer exposes `employee_name` via `source='employee.full_name'`.

---

### PayslipViewSet  —  `/api/hr/payslips/`

| Method | Path                    | Action                  |
|--------|-------------------------|-------------------------|
| GET    | `/payslips/`            | List                    |
| POST   | `/payslips/`            | Create (generate payslip) |
| GET    | `/payslips/{id}/`       | Retrieve                |
| PUT    | `/payslips/{id}/`       | Update                  |
| PATCH  | `/payslips/{id}/`       | Partial update          |
| DELETE | `/payslips/{id}/`       | Destroy                 |

`queryset` uses `select_related('employee', 'salary_structure', 'generated_by')`. All viewsets require `IsAuthenticated` permission.

**payslip_no auto-generation logic** (in `models.py`):
```python
last = Payslip.objects.all().order_by('id').last()
last_no = int(last.payslip_no.split('-')[1])
self.payslip_no = f'PAYSLIP-{last_no + 1:06d}'
```

---

## Key Features

### Allowance & Deduction Configuration

Payroll administrators define reusable `Allowance` and `Deduction` objects once. Each has a `code`, `name`, `is_percentage` flag, and `default_amount`. Deductions additionally have `is_mandatory` to enforce inclusion in every payslip.

### Salary Structure Management

For each employee, a `SalaryStructure` record is created (or updated) defining:
- Six fixed allowances: basic_salary, house_rent, dearness_allowance, transport_allowance, medical_allowance, education_allowance
- A `bonus_percent` calculated on basic salary
- Four statutory deduction percentages: PF, SSF, CIT, Tax — all computed as percentages of basic salary
- Pre-computed `gross_salary`, `total_deductions`, and `net_salary`

The SalaryStructure model supports historical tracking via `effective_from` dates and `is_active` flag.

### Payslip Generation

Payslips are generated per employee per month/year. The frontend collects:
- Employee selection (dropdown of active employees)
- Month (Nepali month dropdown: Baisakh through Chaitra)
- Year (currency year, default current Gregorian year)

Upon generation, a `Payslip` record is created with auto-generated `payslip_no`.

### Computed Fields

Both salary structures and payslips compute financial values:
- **Gross pay** = basic + allowances + bonus
- **Total deductions** = sum of percentage-based statutory deductions
- **Net pay** = gross - total deductions

The frontend `PayrollPage` performs these computations in the form state before submitting to the API.

---

## Admin Configuration

Registered in `backend/apps/hr/admin.py`:

- **Allowance**: list_display `[name, code, is_percentage, default_amount, is_active]`, search `[name, code]`
- **Deduction**: list_display `[name, code, is_percentage, default_amount, is_mandatory, is_active]`, search `[name, code]`
- **SalaryStructure**: list_display `[employee, effective_from, gross_salary, net_salary, is_active]`, filters `[is_active]`, search `[employee__first_name, employee__employee_code]`, readonly_fields `[created_at, updated_at]`
- **Payslip**: list_display `[payslip_no, employee, month, year, status, net_pay, payment_date]`, filters `[status, year, month]`, search `[payslip_no, employee__first_name, employee__employee_code]`, readonly_fields `[created_at, updated_at]`

---

## Frontend Pages

### PayrollPage  (`src/pages/PayrollPage.tsx`)

A single page with four tabs, using `payrollApi` and `hrApi`:

| Tab          | Internal Component          | Purpose                                           |
|--------------|-----------------------------|---------------------------------------------------|
| allowances   | `AllowancesTab`             | CRUD table for allowances with modal form          |
| deductions   | `DeductionsTab`             | CRUD table for deductions with modal form (includes mandatory toggle) |
| structures   | `SalaryStructuresTab`       | CRUD table for salary structures with full earnings/deductions form |
| payslips     | `PayslipsTab`               | List payslips + modal to generate new payslip      |

**AllowancesTab:**
- Fetches `payrollApi.allowances.list({ page_size: 500 })`
- Modal: name, code, default_amount, is_percentage toggle, is_active toggle
- Field label "Percentage" or "Fixed" based on `is_percentage`

**DeductionsTab:**
- Fetches `payrollApi.deductions.list({ page_size: 500 })`
- Modal: name, code, default_amount, is_percentage toggle, is_mandatory toggle, is_active toggle
- Mandatory flag rendered as badge

**SalaryStructuresTab:**
- Fetches salary structures and active employees in parallel
- Modal form sections:
  - Employee + Effective From date
  - Earnings: Basic, House Rent, DA, Transport, Medical, Education, Bonus (%)
  - Deductions (%): PF, SSF, CIT, Tax
- Live computed summary: Gross, Total Deductions, Net
- Saves `gross_salary`, `total_deductions`, and `net_salary` alongside the form fields

**PayslipsTab:**
- Fetches payslips and active employees
- Generates payslip via modal: employee, month (Nepali months Baisakh–Chaitra), year
- Nepali month labels used in table display
- Status badges rendered from STATUS_CHOICES

**Payroll API client** (`frontend/src/api/index.ts`):
```typescript
export const payrollApi = {
  salaryStructures: crud<SalaryStructure>('/hr/salary-structures/'),
  payslips: crud<Payslip>('/hr/payslips/'),
  allowances: crud<Allowance>('/hr/allowances/'),
  deductions: crud<Deduction>('/hr/deductions/'),
};
```

---

## Related Modules

- **HR** (`apps/hr`) — Employee, Department, Designation management; same app, same URL namespace
- **Fees** (`apps/fees`) — If salary expenses are recorded as fee module expenses
- **Accounting** (`apps/accounting`) — Salary-related vouchers posted here
- **Students** (`apps.students`) — Shared app for `FiscalYear` model
