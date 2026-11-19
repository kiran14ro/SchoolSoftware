# Volume 1: Project Architecture

## 1. Project Overview

**SchoolSoftware ERP** is a comprehensive, modular Enterprise Resource Planning system designed for educational institutions in Nepal. The system manages the complete school lifecycle — from admission applications through student academics, examinations, hostel, transport, library, HR/payroll, accounting, and certificate generation.

The project is built as a monorepo with a **Django REST Framework** backend and a **React + Vite** frontend, communicating via a REST API.

---

## 2. Technology Stack

### Backend

| Component | Technology | Details |
|-----------|-----------|---------|
| **Framework** | Django 4.x | Python web framework |
| **API Layer** | Django REST Framework (rest_framework) | REST API with JWT auth |
| **Authentication** | `rest_framework_simplejwt` | JWT access (12h) + refresh (7d) tokens; rotate refresh tokens enabled |
| **Database** | PostgreSQL | Database: `schoolsoftware`; user: `postgres`; port: `5432` |
| **Task Queue** | Celery | Async tasks via Redis broker |
| **Cache / Broker** | Redis | Port `6379` (broker db 0, cache db 1) |
| **Filtering** | `django_filters` | DJFilter backend for query params |
| **CORS** | `corsheaders` | `CORS_ALLOW_ALL_ORIGINS = True` |

### Frontend

| Component | Technology | Details |
|-----------|-----------|---------|
| **Framework** | React + TypeScript | Vite-powered SPA |
| **Dev Server** | Vite | Port `3000`, proxies `/api` → `http://localhost:8000` |
| **Styling** | CSS (`index.css`) | Project root CSS |

---

## 3. Folder Structure

```
schoolSoftware/
├── backend/
│   ├── config/
│   │   ├── settings.py          # Django settings
│   │   ├── urls.py              # Root URL config
│   │   ├── wsgi.py              # WSGI entrypoint
│   │   └── asgi.py              # ASGI entrypoint
│   ├── apps/                    # 19 Django apps
│   │   ├── accounts/
│   │   ├── students/
│   │   ├── fees/
│   │   ├── payments/
│   │   ├── reports/
│   │   ├── school/
│   │   ├── attendance/
│   │   ├── examination/
│   │   ├── accounting/
│   │   ├── hr/
│   │   ├── inventory/
│   │   ├── library/
│   │   ├── transport/
│   │   ├── hostel/
│   │   ├── notification/
│   │   ├── certificates/
│   │   ├── audit_log/
│   │   ├── portal/
│   │   └── backup_restore/
│   ├── manage.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/                 # API client utilities
│   │   ├── components/          # Reusable UI components
│   │   ├── context/             # React context providers
│   │   ├── pages/               # Route-level page components
│   │   ├── types/               # TypeScript type definitions
│   │   ├── utils/               # Helper utilities
│   │   ├── App.tsx              # Root component
│   │   ├── main.tsx             # Entry point
│   │   └── index.css            # Global styles
│   ├── vite.config.ts           # Vite configuration
│   ├── package.json
│   └── tsconfig.json
└── docs/                        # This documentation
    ├── 01-Project-Architecture/
    ├── 02-Database-Design/
    └── 03-ER-Diagram/
```

### Backend App Breakdown

| App | Purpose | Key Models |
|-----|---------|-----------|
| `accounts` | Authentication, users, roles, permissions | `User`, `Role`, `Permission`, `RolePermission`, `UserRole` |
| `students` | Student registration, guardians, academics, admissions | `Student`, `Guardian`, `AcademicYear`, `ClassRoom`, `Section`, `AdmissionApplication`, `Scholarship`, `StudentPromotion`, `TeacherSubject` |
| `fees` | Fee structure, invoices, ledgers, refunds, expenses | `Invoice`, `InvoiceItem`, `StudentLedger`, `FeeHead`, `FeeStructure`, `Refund`, `Expense`, `StudentFeeSetup`, `AdvancePayment`, `DebitNote`, `CreditNote`, `Discount`, `Fine` |
| `payments` | Online payment gateway config & transactions | `PaymentGatewayConfig`, `OnlinePaymentTransaction`, `Payment`, `PaymentItem` |
| `reports` | Analytics & reporting (no dedicated models; uses other apps' data) | — |
| `school` | School profile, academic calendar, routines | `SchoolProfile`, `FiscalYear`, `Holiday`, `WorkingDay`, `TimeSlot`, `Session`, `Routine`, `Branch` |
| `attendance` | Student & teacher attendance, leave requests | `Attendance`, `LeaveRequest`, `HolidayAssignment` |
| `examination` | Exams, subjects, marks, grade cards | `ExamType`, `Exam`, `Subject`, `MarksEntry`, `Grade`, `ProgressCard` |
| `accounting` | Chart of accounts, vouchers, bank reconciliation | `ChartOfAccount`, `Voucher`, `VoucherItem`, `LedgerReport`, `BankReconciliation`, `BankAccount`, `AccountSeed` |
| `hr` | Employees, salary, payslips, allowances/deductions, leaves | `Employee`, `Department`, `Designation`, `SalaryStructure`, `Payslip`, `Allowance`, `Deduction`, `LeaveType`, `EmployeeLeave` |
| `inventory` | Product catalog, stock movements, purchases, adjustments | `Category`, `Supplier`, `Product`, `StockMovement`, `Purchase`, `StockAdjustment` |
| `library` | Books, publishers, authors, issue/return tracking | `Publisher`, `Author`, `Book`, `BookIssueReturn` |
| `transport` | Vehicles, drivers, routes, stops, trips, fuel logs | `Vehicle`, `Driver`, `Route`, `Stop`, `Trip`, `TransportAllocation`, `FuelLog` |
| `hostel` | Buildings, rooms, beds, allocations, food menu, hostel attendance | `HostelBuilding`, `HostelRoom`, `HostelBed`, `HostelAllocation`, `HostelFoodMenu`, `HostelAttendance` |
| `notification` | SMS, email, in-app notifications, templates | `SMSLog`, `EmailLog`, `Notification`, `SMSTemplate`, `EmailTemplate` |
| `certificates` | Certificate templates, issued certificates, PDF generation | `CertificateTemplate`, `Certificate` |
| `audit_log` | System-wide audit trail and login history | `AuditLog`, `LoginHistory` |
| `portal` | API views for Student/Parent/Teacher portals (no models; views on existing models) | — |
| `backup_restore` | Database backup management | `DatabaseBackup` |

---

## 4. Architecture Patterns

### 4.1 Django URL Namespacing

All API endpoints are mounted under `/api/` in `config/urls.py`:

```
/api/auth/          → apps.accounts
/api/students/      → apps.students
/api/fees/          → apps.fees
/api/payments/      → apps.payments
/api/reports/       → apps.reports
/api/school/        → apps.school
/api/attendance/    → apps.attendance
/api/examination/   → apps.examination
/api/accounting/    → apps.accounting
/api/hr/            → apps.hr
/api/inventory/     → apps.inventory
/api/library/       → apps.library
/api/transport/     → apps.transport
/api/hostel/        → apps.hostel
/api/notification/  → apps.notification
/api/certificates/  → apps.certificates
/api/audit/         → apps.audit_log
/api/portal/        → apps.portal
/api/backup/        → apps.backup_restore
/admin/             → Django admin
```

### 4.2 Custom User Model

The project uses a **single-table inheritance** pattern for the user model:

- `accounts.User` extends `AbstractUser`
- A `role` CharField stores one of: `ADMIN`, `ACCOUNTANT`, `TEACHER`, `STAFF`, `STUDENT`, `PARENT`, `LIBRARIAN`, `RECEPTIONIST`
- A **many-to-many** relationship to `Role` is managed through `UserRole` (through model), and `Role` is linked to `Permission` via `RolePermission`
- `User.has_permission(codename)` traverses user roles → permissions for real-time checks

### 4.3 REST Framework Configuration

- **Authentication**: JWT only (`rest_framework_simplejwt.JWTAuthentication`)
- **Permissions**: Default `IsAuthenticated`
- **Pagination**: `PageNumberPagination`, page size `20`
- **Filtering/Ordering/Search**: `DjangoFilterBackend` + `SearchFilter` + `OrderingFilter` globally enabled
- **CORS**: Wide open (`CORS_ALLOW_ALL_ORIGINS = True`) for development

### 4.4 Internationalization & Localization

- Language: `en-us`
- Timezone: **`Asia/Kathmandu`**
- Most date fields have a companion `_bs` (Bikram Sambat) character field for Nepali dates
- Months in fees use **Nepali month names** (Baisakh, Jestha, ...)

### 4.5 Cross-App Relationships

The codebase follows a **domain-driven modular structure** where apps reference each other via string foreign keys (e.g., `'students.Student'`, `'fees.Invoice'`, `'hr.Employee'`, `'examination.Subject'`). This avoids circular import issues while keeping business domains isolated.

Common cross-app references:
- `fees` → `students` (Student, AcademicYear, ClassRoom, Section)
- `payments` → `students`, `fees`
- `attendance` → `students`, `accounts.User`
- `examination` → `students`, `school`
- `accounting` → `students`, `school`
- `hr` → `accounts.User`
- `library` → `students`, `hr`
- `transport` → `students`
- `hostel` → `students`
- `certificates` → `students`
- `audit_log` → `accounts.User`

---

## 5. Frontend Architecture

### 5.1 Vite Configuration

```ts
// vite.config.ts (simplified)
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      }
    }
  }
})
```

### 5.2 Frontend Modules

Based on the `src/` directory listing:

```
src/
├── api/           # Axios/fetch wrappers, API service functions per module
├── components/    # Shared UI components (tables, forms, modals, etc.)
├── context/       # React Context for auth, theme, settings state
├── pages/         # Route-level page components per ERP module
├── types/         # TypeScript interfaces for shared types (User, Student, Invoice, etc.)
├── utils/         # Helpers (date conversion, currency formatting, validation)
├── App.tsx        # Routes + layout shell
├── main.tsx       # ReactDOM.render entrypoint
└── index.css      # Global styles
```

### 5.3 API Contract

All backend responses follow the standard Django REST Framework structure. The frontend hits:
- **Auth**: POST `/api/auth/login/`, `/api/auth/refresh/`, `/api/auth/register/`
- **All other modules**: CRUD under their respective `/api/<module>/` prefix
- Pagination is applied globally (20 items/page)

---

## 6. Development Setup

### 6.1 Prerequisites

- Python 3.9+
- Node.js 18+
- PostgreSQL 13+
- Redis 6+
- (Optional) Docker & Docker Compose

### 6.2 Backend Setup

```bash
# 1. Clone and enter
cd D:\NewProjects\schoolSoftware\backend

# 2. Create virtual environment
python -m venv venv
venv\Scripts\activate   # Windows

# 3. Install dependencies
pip install -r requirements.txt

# 4. Configure database in settings.py (defaults: schoolsoftware / postgres / postgres)
#    or set env vars / use docker-compose if available

# 5. Run migrations
python manage.py makemigrations
python manage.py migrate

# 6. Create superuser
python manage.py createsuperuser

# 7. Start Redis (required for Celery broker + cache)
redis-server

# 8. Run Celery worker (in separate terminal)
celery -A config worker -l info

# 9. Run Django dev server
python manage.py runserver
```

The API will be available at `http://localhost:8000`.

### 6.3 Frontend Setup

```bash
cd D:\NewProjects\schoolSoftware\frontend

npm install
npm run dev
```

Frontend will be available at `http://localhost:3000`. API calls to `/api/*` are proxied to `localhost:8000`.

### 6.4 Environment Notes

- `SECRET_KEY` is hardcoded for development — **must be changed via env var in production**
- `DEBUG = True` in current settings
- `ALLOWED_HOSTS = ['*']` — needs tightening for production
- `CORS_ALLOW_ALL_ORIGINS = True` — restrict in production
- Media files served from `MEDIA_ROOT = BASE_DIR / 'media'` in debug mode via `static()`

---

## 7. Key Conventions

- **DB table names**: Explicitly set via `class Meta: db_table = '...'` for legacy compatibility
- **Ordering**: Consistent ordering on lists (e.g., `ordering = ['-created_at']`)
- **Soft deletes**: Not implemented — hard deletes used throughout
- **Auto-generated numbers**: Invoices (`INV-...`), Payments (`PAY-...`), Payslips (`PAYSLIP-...`), Certificates (`{TYPE}-...`), Vouchers (`VCH-...`) are auto-incremented on save
- **Decimal fields**: Standard `DecimalField(max_digits=..., decimal_places=2)` for all currency values
- **Image/File fields**: Student photos, documents, certificates, employee photos, receipts stored on filesystem under `MEDIA_ROOT`
