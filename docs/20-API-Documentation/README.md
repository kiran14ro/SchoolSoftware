# Volume 20: API Documentation

## 20.1 Base URL

```
Development: http://localhost:8000/api/
Production: https://school.example.com/api/
```

## 20.2 Authentication

All endpoints require JWT authentication:
```
Authorization: Bearer <access_token>
```

### Login
```
POST /api/auth/login/
Content-Type: application/json

{
  "username": "admin",
  "password": "admin123"
}

Response:
{
  "access": "eyJ0eXAi...",
  "refresh": "eyJ0eXAi...",
  "user": {
    "id": 1,
    "username": "admin",
    "role": "ADMIN",
    "full_name": "Admin User"
  }
}
```

### Refresh Token
```
POST /api/auth/refresh/
Content-Type: application/json

{
  "refresh": "<refresh_token>"
}

Response:
{
  "access": "<new_access_token>"
}
```

## 20.3 Common Headers

```
Content-Type: application/json
Authorization: Bearer <token>
Accept: application/json
```

## 20.4 Response Format

### Success (List)
```json
{
  "count": 100,
  "next": "http://api/students/?page=2",
  "previous": null,
  "results": [...]
}
```

### Success (Detail)
```json
{
  "id": 1,
  "field": "value",
  ...
}
```

### Error
```json
{
  "detail": "Not found."
}
```

### Validation Error
```json
{
  "field_name": ["This field is required."]
}
```

## 20.5 Pagination

```
GET /api/students/students/?page=2&page_size=50
```

Default page size: 20

## 20.6 Filtering

```
GET /api/students/students/?current_class=1&is_active=true
GET /api/students/students/?search=ram
GET /api/students/students/?ordering=-created_at
```

## 20.7 Endpoint Summary

### Authentication (3 endpoints)
- POST `/api/auth/login/`
- POST `/api/auth/refresh/`
- GET `/api/auth/profile/`

### Students (10 endpoints)
- CRUD: `/api/students/students/`
- CRUD: `/api/students/guardians/`
- CRUD: `/api/students/documents/`
- CRUD: `/api/students/promotions/`
- CRUD: `/api/students/scholarships/`
- CRUD: `/api/students/admission-applications/`
- List: `/api/students/academic-years/`
- List: `/api/students/classrooms/`
- List: `/api/students/sections/`
- CRUD: `/api/students/teacher-subjects/`

### Fees (10 endpoints)
- CRUD: `/api/fees/fee-heads/`
- CRUD: `/api/fees/categories/`
- CRUD: `/api/fees/structures/`
- CRUD: `/api/fees/invoices/`
- CRUD: `/api/fees/student-fee-setups/`
- CRUD: `/api/fees/discounts/`
- CRUD: `/api/fees/fines/`
- CRUD: `/api/fees/refunds/`
- CRUD: `/api/fees/expenses/`
- CRUD: `/api/fees/advance-payments/`

### Payments (4 endpoints)
- CRUD: `/api/payments/payments/`
- List: `/api/payments/online-transactions/`
- CRUD: `/api/payments/gateway-configs/`

### Accounting (10 endpoints)
- CRUD: `/api/accounting/accounts/`
- CRUD: `/api/accounting/vouchers/`
- POST: `/api/accounting/vouchers/{id}/post_voucher/`
- List: `/api/accounting/ledger/`
- CRUD: `/api/accounting/bank-reconciliation/`
- CRUD: `/api/accounting/bank-accounts/`
- GET: `/api/accounting/reports/trial-balance/`
- GET: `/api/accounting/reports/income-statement/`
- GET: `/api/accounting/reports/balance-sheet/`

### HR (8 endpoints)
- CRUD: `/api/hr/departments/`
- CRUD: `/api/hr/designations/`
- CRUD: `/api/hr/employees/`
- CRUD: `/api/hr/salary-structures/`
- CRUD: `/api/hr/payslips/`
- CRUD: `/api/hr/allowances/`
- CRUD: `/api/hr/deductions/`
- CRUD: `/api/hr/leave-types/`
- CRUD: `/api/hr/employee-leaves/`

### School (8 endpoints)
- GET/PUT: `/api/school/profile/`
- CRUD: `/api/school/fiscal-years/`
- CRUD: `/api/school/holidays/`
- CRUD: `/api/school/working-days/`
- CRUD: `/api/school/time-slots/`
- CRUD: `/api/school/sessions/`
- CRUD: `/api/school/routines/`
- CRUD: `/api/school/branches/`

### Attendance (4 endpoints)
- CRUD: `/api/attendance/attendances/`
- CRUD: `/api/attendance/leaves/`
- CRUD: `/api/attendance/holiday-assignments/`

### Examination (7 endpoints)
- CRUD: `/api/examination/exam-types/`
- CRUD: `/api/examination/exams/`
- CRUD: `/api/examination/subjects/`
- CRUD: `/api/examination/marks/`
- POST: `/api/examination/marks/bulk_entry/`
- CRUD: `/api/examination/grades/`
- GET: `/api/examination/progress-cards/`
- POST: `/api/examination/exams/{id}/generate_progress/`

### Inventory (5 endpoints)
- CRUD: `/api/inventory/categories/`
- CRUD: `/api/inventory/products/`
- CRUD: `/api/inventory/stock-movements/`
- CRUD: `/api/inventory/purchases/`
- CRUD: `/api/inventory/suppliers/`

### Library (5 endpoints)
- CRUD: `/api/library/publishers/`
- CRUD: `/api/library/authors/`
- CRUD: `/api/library/books/`
- CRUD: `/api/library/book-issues/`

### Transport (7 endpoints)
- CRUD: `/api/transport/vehicles/`
- CRUD: `/api/transport/drivers/`
- CRUD: `/api/transport/routes/`
- CRUD: `/api/transport/stops/`
- CRUD: `/api/transport/trips/`
- CRUD: `/api/transport/transport-allocations/` (session-scoped; pass `academic_year` explicitly)
- CRUD: `/api/transport/fuel-logs/`

### Hostel (6 endpoints)
- CRUD: `/api/hostel/buildings/`
- CRUD: `/api/hostel/rooms/`
- CRUD: `/api/hostel/beds/`
- CRUD: `/api/hostel/allocations/`
- CRUD: `/api/hostel/food-menu/`
- CRUD: `/api/hostel/attendance/`

### Notifications (5 endpoints)
- CRUD: `/api/notification/sms-logs/`
- CRUD: `/api/notification/email-logs/`
- CRUD: `/api/notification/notifications/`
- CRUD: `/api/notification/sms-templates/`
- CRUD: `/api/notification/email-templates/`

### Reports (3 endpoints)
- GET: `/api/reports/dashboard/`
- GET: `/api/reports/outstanding/`
- GET: `/api/reports/collection/`

### Certificates (4 endpoints)
- CRUD: `/api/certificates/templates/`
- CRUD: `/api/certificates/`
- POST: `/api/certificates/{id}/issue/`
- POST: `/api/certificates/{id}/cancel/`

### Audit (2 endpoints)
- GET: `/api/audit/logs/`
- GET: `/api/audit/login-history/`

### Backup (3 endpoints)
- GET/POST: `/api/backup/`
- POST: `/api/backup/{id}/restore/`
- GET: `/api/backup/{id}/download/`

### RBAC (3 endpoints)
- CRUD: `/api/auth/permissions/`
- CRUD: `/api/auth/roles/`
- CRUD: `/api/auth/users/`

### Portal (10 endpoints)
- GET: `/api/portal/profile/`
- GET: `/api/portal/invoices/`
- GET: `/api/portal/attendance/`
- GET: `/api/portal/exam-results/`
- GET: `/api/portal/payments/`
- GET: `/api/portal/library/`
- GET: `/api/portal/transport/`
- GET: `/api/portal/hostel/`
- POST: `/api/portal/leave-request/`
- GET: `/api/portal/teacher/dashboard/`

**Total: ~100+ API endpoints**
