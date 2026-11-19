# Volume 21: Reports

## Overview

The Reports module provides analytical views, summaries, and dashboard statistics for the SchoolSoftware ERP system. It aggregates data across multiple modules (fees, payments, students, attendance, HR, accounting) to give administrators insight into school operations.

## Directory Structure

```
backend/apps/reports/
├── __init__.py
├── models.py
├── views.py
├── urls.py
├── pdf_utils.py
└── excel_utils.py
```

## Features

### 1. Dashboard Statistics
- Total active students count
- Today's attendance summary (present/total/percentage)
- Today's payment collection
- Monthly collection summary
- Outstanding dues amount
- Teacher and employee counts
- Today's birthdays (students and staff)
- Recent payments list (latest 10)
- Month-wise income vs expense chart data
- Cash and bank balances

### 2. Outstanding Report
- Student-wise outstanding fee report
- Filters: academic year, class room
- Columns: admission number, student name, class, total invoice, total paid, discount, fine, outstanding, credit
- Summary: total students with outstanding, total outstanding amount, total credit

### 3. Collection Summary
- Overall collection statistics
- Breakdown by invoice status
- Breakdown by class room
- Breakdown by fee head
- Filters: academic year

## Database Models

Reports module has minimal model dependencies—it primarily reuses models from other apps:
- `Invoice`, `FeeHead`, `Expense` (from fees)
- `Student`, `ClassRoom`, `AcademicYear` (from students)
- `Payment` (from payments)
- `Attendance` (from attendance)
- `User`, `Employee` (from accounts, hr)
- `ChartOfAccount`, `BankAccount` (from accounting)

## API Endpoints

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/api/reports/dashboard/` | Dashboard statistics | Yes |
| GET | `/api/reports/outstanding/` | Outstanding fee report | Yes |
| GET | `/api/reports/collection/` | Collection summary | Yes |

### Query Parameters

**Outstanding Report**
- `academic_year` (int, optional): Filter by academic year ID
- `class_room` (int, optional): Filter by class room ID

**Collection Summary**
- `academic_year` (int, optional): Filter by academic year ID

## Frontend Integration

### Reports Page
- Location: `frontend/src/pages/ReportsPage.tsx`
- Fetches data from `/api/reports/outstanding/` and `/api/reports/collection/`
- Displays tables, charts, and summary cards

### API Client
```typescript
export const reports = {
  dashboard: () => api.get<DashboardData>('/reports/dashboard/'),
  outstanding: (params?: Record<string, any>) =>
    api.get<{ results: OutstandingResult[]; summary: any }>('/reports/outstanding/', { params }),
  collection: (params?: Record<string, any>) =>
    api.get('/reports/collection/', { params }),
};
```

## Implementation Details

### DashboardView
Aggregates data from 8+ models to provide a comprehensive overview:
- Uses `Coalesce` for safe null handling in aggregates
- Calculates attendance percentage safely (avoids division by zero)
- Filters birthdays by current month and day
- Generates month-wise Nepali calendar income/expense data

### OutstandingReportView
- Uses `values().annotate()` pattern for efficient grouped aggregation
- Computes outstanding as: `total_invoice - discount + fine - total_paid`
- Distinguishes between outstanding (positive) and credit (negative)
- Results ordered by admission number

### CollectionSummaryView
- Aggregates total invoices, amounts, collections
- Groups results by status, class, and fee head
- Currency conversions handled via `float()` for JSON serialization

## Excel/PDF Export

The module includes utility files for export functionality:
- `pdf_utils.py`: PDF generation utilities (uses ReportLab/WeasyPrint)
- `excel_utils.py`: Excel export utilities (uses openpyxl)

## Future Enhancements

- Date-range filtering for all reports
- PDF/Excel export endpoints
- Comparative reports (year-over-year, month-over-month)
- Custom report builder
- Scheduled report generation and email delivery
