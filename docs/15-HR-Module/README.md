# Volume 15: HR Module

## Overview

The HR Module manages the school's human resources: organizational structure (departments, designations), complete employee records including personal, employment, and financial details, and employee leave management. Payroll functionality (allowances, deductions, salary structures, payslips) is part of the same `backend/apps/hr/` app and is covered in **Volume 14: Payroll Module**.

The module is located at `backend/apps/hr/`. It follows a conventional Django REST Framework ViewSet pattern with `select_related` optimizations and list/detail serializer splitting where appropriate.

The frontend exposes a `HRPage` with three tabs: Departments, Designations, and Employees. The `PayrollPage` provides the compensation sub-features.

---

## Database Models

### Department

Top-level organizational unit.

| Field              | Type           | Description                              |
|--------------------|----------------|------------------------------------------|
| name               | CharField(100) | Unique department name                   |
| code               | CharField(20)  | Unique short code                        |
| description        | TextField      | Optional description                     |
| is_active          | BooleanField   | Active flag                              |
| created_at         | DateTimeField  | Auto timestamp                           |

DB Table: `departments`
Ordering: `['name']`

---

### Designation

Job title/role within a department.

| Field              | Type           | Description                              |
|--------------------|----------------|------------------------------------------|
| name               | CharField(100) | Designation name                         |
| department         | ForeignKey(Department) | Parent department                   |
| grade              | CharField(20)  | e.g. `Level 1`, `Level 2`, optional      |
| is_active          | BooleanField   | Active flag                              |

DB Table: `designations`
Ordering: `['name']`

---

### Employee

Central employee record linked one-to-one with the Django `User` model (via `accounts.User`). Contains personal information, employment details, financial references, and optional photo.

| Field               | Type                                | Description                                       |
|---------------------|-------------------------------------|---------------------------------------------------|
| employee_code       | CharField(30)                       | Unique employee identifier                        |
| user                | OneToOneField(settings.AUTH_USER_MODEL, null) | Linked Django user (for login/auth)       |
| first_name          | CharField(100)                      | Required                                          |
| middle_name         | CharField(100)                      | Optional                                          |
| last_name           | CharField(100)                      | Required                                          |
| date_of_birth       | DateField (null)                    | Gregorian DOB                                     |
| date_of_birth_bs    | CharField(20)                       | Bikram Sambat DOB                                 |
| gender              | CharField(1)                        | Choices: `M`, `F`, `O`                            |
| phone               | CharField(20)                       | Contact phone                                     |
| email               | EmailField                          | Email address                                     |
| address             | TextField                           | Residential address                               |
| department          | ForeignKey(Department, null)        | Department                                        |
| designation         | ForeignKey(Designation, null)       | Designation / job title                           |
| joining_date        | DateField                           | Gregorian date of joining                         |
| joining_date_bs     | CharField(20)                       | Bikram Sambat joining date                        |
| contract_end_date   | DateField (null)                    | Contract expiry (Gregorian)                       |
| contract_end_date_bs| CharField(20)                       | Contract expiry (Bikram Sambat)                   |
| employment_type     | CharField(20)                       | Choices: `Permanent`, `Temporary`, `Contract`, `Probation`, `Intern` |
| shift               | CharField(10)                       | Choices: `Morning`, `Day`, ` Evening`, `Night`    |
| qualification       | TextField                           | Educational qualifications                         |
| experience_years    | IntegerField                        | Years of professional experience                  |
| bank_name           | CharField(100)                      | Bank name for salary disbursement                 |
| bank_account_no     | CharField(50)                       | Bank account number                               |
| pan_no              | CharField(30)                       | PAN number                                        |
| ssf_no              | CharField(30)                       | Social Security Fund number                       |
| cit_no              | CharField(30)                       | Citizen Investment Trust number                   |
| photo               | ImageField                          | Employee photograph                               |
| is_active           | BooleanField                        | Active / separated flag                           |
| created_at          | DateTimeField                       | Auto timestamp                                    |
| updated_at          | DateTimeField                       | Auto timestamp on update                          |

Properties:
- `full_name` → `first_name + middle_name (if present) + last_name`

DB Table: `employees`
Ordering: `['employee_code']`

---

### LeaveType

Configurable leave category rules.

| Field              | Type                                | Description                                       |
|--------------------|-------------------------------------|---------------------------------------------------|
| name               | CharField(100)                      | Unique leave type name                            |
| code               | CharField(20)                       | Unique short code                                 |
| days_per_year      | PositiveIntegerField                | Annual entitlement                                |
| is_paid            | BooleanField                        | Whether leave is paid                             |
| is_carry_forward   | BooleanField                        | Unused days carry forward                         |
| is_active          | BooleanField                        | Active flag                                       |
| description        | TextField                           | Details                                           |
| created_at         | DateTimeField                       | Auto timestamp                                    |

DB Table: `leave_types`
Ordering: `['name']`

---

### EmployeeLeave

Leave application record per employee.

| Field              | Type                                | Description                                       |
|--------------------|-------------------------------------|---------------------------------------------------|
| employee           | ForeignKey(Employee)                | Applying employee                                 |
| leave_type         | ForeignKey(LeaveType)               | Category of leave                                 |
| start_date         | DateField                           | Leave start date                                  |
| end_date           | DateField                           | Leave end date                                    |
| total_days         | PositiveIntegerField                | Number of days                                    |
| reason             | TextField                           | Reason for leave                                  |
| status             | CharField(20)                       | Choices: `pending`, `approved`, `rejected`, `cancelled` |
| approved_by        | ForeignKey('accounts.User', null)   | Approving user                                    |
| document           | FileField                           | Supporting document (optional)                    |
| remarks            | TextField                           | Approver / admin notes                            |
| created_at         | DateTimeField                       | Auto timestamp                                    |
| updated_at         | DateTimeField                       | Auto timestamp on update                          |

DB Table: `employee_leaves`
Ordering: `['-created_at']`

---

## API Endpoints

All HR endpoints are mounted under `/api/hr/` via a DRF `DefaultRouter`. All viewsets require `IsAuthenticated`.

### DepartmentViewSet  —  `/api/hr/departments/`

| Method | Path                  | Action                  |
|--------|-----------------------|-------------------------|
| GET    | `/departments/`       | List                    |
| POST   | `/departments/`       | Create                  |
| GET    | `/departments/{id}/`  | Retrieve                |
| PUT    | `/departments/{id}/`  | Update                  |
| PATCH  | `/departments/{id}/`  | Partial update          |
| DELETE | `/departments/{id}/`  | Destroy                 |

---

### DesignationViewSet  —  `/api/hr/designations/`

| Method | Path                  | Action                  |
|--------|-----------------------|-------------------------|
| GET    | `/designations/`      | List                    |
| POST   | `/designations/`      | Create                  |
| GET    | `/designations/{id}/` | Retrieve                |
| PUT    | `/designations/{id}/` | Update                  |
| PATCH  | `/designations/{id}/` | Partial update          |
| DELETE | `/designations/{id}/` | Destroy                 |

`queryset` uses `select_related('department')`. Serializer exposes `department_name` via `source='department.name'`.

---

### EmployeeViewSet  —  `/api/hr/employees/`

| Method | Path                  | Action                  | Notes                                  |
|--------|-----------------------|-------------------------|----------------------------------------|
| GET    | `/employees/`         | List                    | Uses `EmployeeListSerializer`          |
| POST   | `/employees/`         | Create                  | Uses `EmployeeDetailSerializer`        |
| GET    | `/employees/{id}/`    | Retrieve                | Uses `EmployeeDetailSerializer`        |
| PUT    | `/employees/{id}/`    | Update                  | Uses `EmployeeDetailSerializer`        |
| PATCH  | `/employees/{id}/`    | Partial update          | Uses `EmployeeDetailSerializer`        |
| DELETE | `/employees/{id}/`    | Destroy                 |                                        |

- List serializer fields: `id`, `employee_code`, `full_name`, `department_name`, `designation_name`, `phone`, `email`, `employment_type`, `shift`, `joining_date`, `is_active`
- Detail serializer: all fields via `fields = '__all__'`, read_only: `[created_at, updated_at]`
- `queryset` uses `select_related('department', 'designation')`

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

Serializer exposes `employee_name` via `source='employee.full_name'`, read_only: `[created_at, updated_at]`.

---

### PayslipViewSet  —  `/api/hr/payslips/`

| Method | Path                    | Action                  |
|--------|-------------------------|-------------------------|
| GET    | `/payslips/`            | List                    |
| POST   | `/payslips/`            | Create (generate)       |
| GET    | `/payslips/{id}/`       | Retrieve                |
| PUT    | `/payslips/{id}/`       | Update                  |
| PATCH  | `/payslips/{id}/`       | Partial update          |
| DELETE | `/payslips/{id}/`       | Destroy                 |

Serializer exposes `employee_name` via `source='employee.full_name'`, read_only: `[created_at, updated_at]`.

---

### AllowanceViewSet  —  `/api/hr/allowances/`

Standard CRUD for allowance configurations.

---

### DeductionViewSet  —  `/api/hr/deductions/`

Standard CRUD for deduction configurations.

---

### LeaveTypeViewSet  —  `/api/hr/leave-types/`

| Method | Path                   | Action                  | Notes                                  |
|--------|------------------------|-------------------------|----------------------------------------|
| GET    | `/leave-types/`        | List                    | Filter: `is_active`, `is_paid`; Search: `name`, `code` |
| POST   | `/leave-types/`        | Create                  |                                        |
| GET    | `/leave-types/{id}/`   | Retrieve                |                                        |
| PUT    | `/leave-types/{id}/`   | Update                  |                                        |
| PATCH  | `/leave-types/{id}/`   | Partial update          |                                        |
| DELETE | `/leave-types/{id}/`   | Destroy                 |                                        |

---

### EmployeeLeaveViewSet  —  `/api/hr/employee-leaves/`

| Method | Path                           | Action                  | Notes                                  |
|--------|--------------------------------|-------------------------|----------------------------------------|
| GET    | `/employee-leaves/`            | List                    | Filter: `status`, `leave_type`, `employee`; Search: `reason`, `employee__first_name` |
| POST   | `/employee-leaves/`            | Create                  |                                        |
| GET    | `/employee-leaves/{id}/`       | Retrieve                |                                        |
| PUT    | `/employee-leaves/{id}/`       | Update                  |                                        |
| PATCH  | `/employee-leaves/{id}/`       | Partial update          |                                        |
| DELETE | `/employee-leaves/{id}/`       | Destroy                 |                                        |

`queryset` uses `select_related('employee', 'leave_type', 'approved_by')`. Serializer exposes `employee_name` and `leave_type_name`. Read-only: `[created_at, updated_at]`.

---

## Key Features

### Employee Lifecycle Management

The `Employee` model stores the complete employee profile: personal details (name, DOB, gender, address), employment details (type, shift, joining/contract dates), and financial details (bank account, PAN, SSF, CIT numbers). An optional `photo` upload and a `user` OneToOneField enable authentication integration.

The frontend `EmployeesTab` uses a 4-section modal (Personal, Work, Finance, Other) with Next/Back navigation.

### Department & Designation Hierarchy

Designations are linked to departments, enabling structured organization. `Employee` references designation and department with `SET_NULL`, meaning records remain valid after organizational restructuring.

### Leave Management

The `EmployeeLeave` model provides a complete leave workflow:
- Leave types are separately configured with annual entitlement, paid/carry-forward rules
- Applications go through states: `pending` → `approved` or `rejected`
- Supporting documents can be uploaded
- `approved_by` links to the authorising user

### Payroll Integration

Salary structures and payslips (detailed in **Volume 14**) are part of the same app and URL namespace but accessed via separate UI in `PayrollPage`. The Employee model is linked as a ForeignKey from both `SalaryStructure` and `Payslip`.

---

## Admin Configuration

Registered in `backend/apps/hr/admin.py`:

- **Department**: list_display `[name, code, is_active]`, search `[name, code]`
- **Designation**: list_display `[name, department, grade, is_active]`, filters `[department, is_active]`, search `[name]`
- **Employee**: list_display `[employee_code, full_name, department, designation, employment_type, shift, is_active]`, filters `[department, designation, employment_type, shift, is_active]`, search `[employee_code, first_name, middle_name, last_name, phone, email]`, readonly_fields `[created_at, updated_at]`
- **SalaryStructure**: list_display `[employee, effective_from, gross_salary, net_salary, is_active]`, filters `[is_active]`, search `[employee__first_name, employee__employee_code]`
- **Payslip**: list_display `[payslip_no, employee, month, year, status, net_pay, payment_date]`, filters `[status, year, month]`, search `[payslip_no, employee__first_name, employee__employee_code]`
- **Allowance**: list_display `[name, code, is_percentage, default_amount, is_active]`, search `[name, code]`
- **Deduction**: list_display `[name, code, is_percentage, default_amount, is_mandatory, is_active]`, search `[name, code]`
- **LeaveType**: list_display `[name, code, days_per_year, is_paid, is_carry_forward, is_active]`, filters `[is_paid, is_carry_forward, is_active]`
- **EmployeeLeave**: list_display `[employee, leave_type, start_date, end_date, total_days, status]`, filters `[status, leave_type]`, search `[employee__first_name, employee__employee_code, reason]`

---

## Frontend Pages

### HRPage  (`src/pages/HRPage.tsx`)

A single page with three tabs, using `hrApi`:

| Tab           | Internal Component          | Purpose                                           |
|---------------|-----------------------------|---------------------------------------------------|
| departments   | `DepartmentsTab`            | CRUD table for departments with modal form         |
| designations  | `DesignationsTab`           | CRUD table for designations (linked to departments) |
| employees     | `EmployeesTab`              | Full employee CRUD with 4-section form             |

**DepartmentsTab:**
- Fetches `hrApi.departments.list({ page_size: 500 })`
- Modal: name (unique), code (unique), description, is_active toggle

**DesignationsTab:**
- Fetches designations and departments in parallel
- Modal: name, grade, department dropdown, is_active toggle
- Department dropdown populated from `hrApi.departments`

**EmployeesTab:**
- Fetches employees, departments, and designations in parallel
- Large modal with tabbed internal sections:
  - **Personal**: first/middle/last name, DOB (Nepali), gender, phone, email, address
  - **Work**: employee_code (unique), department (resets designation selection), designation (filtered by selected department), joining/contract dates (Nepali), employment_type (Permanent/Temporary/Contract/Probation), shift (Day/Night)
  - **Finance**: bank_name, bank_account_no, PAN, SSF, CIT numbers
  - **Other**: qualification, experience_years, is_active toggle
- Next/Back navigation between sections
- Filters out empty/null values before sending API payload

**HR API client** (`frontend/src/api/index.ts`):
```typescript
export const hrApi = {
  departments: crud<Department>('/hr/departments/'),
  designations: crud<Designation>('/hr/designations/'),
  employees: crud<Employee>('/hr/employees/'),
};
```

---

## Related Modules

- **Payroll** (`apps/hr`) — Salary structures, payslips, allowances, deductions (same app, **Volume 14**)
- **Accounting** (`apps/accounting`) — Employee-related expense vouchers
- **Auth** (`apps.accounts`) — `Employee.user` links to Django user for authentication
- **Students** (`apps.students`) — Shared `FiscalYear` model
