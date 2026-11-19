# Volume 10: Attendance Module

## Overview

The Attendance Module tracks daily student and employee attendance, manages leave requests with approval workflows, and supports holiday assignments by class. This module is implemented in `backend/apps/attendance/` with a dedicated React frontend page at `frontend/src/pages/AttendancePage.tsx`.

## Database Models

### Attendance

The core attendance record for both students and teachers/employees.

| Field | Type | Description |
|-------|------|-------------|
| `student` | ForeignKey('students.Student') | Student (null for teacher attendance) |
| `teacher` | ForeignKey(User) | Teacher/employee (null for student attendance) |
| `date` | DateField | Date of attendance record |
| `date_bs` | CharField(20) | Date in Nepal BS calendar |
| `status` | CharField(10) | Choices: Present, Absent, Late, Holiday, Leave |
| `check_in` | TimeField | In-time (optional) |
| `check_out` | TimeField | Out-time (optional) |
| `is_student` | BooleanField | True=student attendance, False=teacher attendance |
| `remarks` | CharField(200) | Remarks |
| `marked_by` | ForeignKey(User) | Admin/teacher who recorded attendance |
| `created_at` | DateTimeField | Auto-set on creation |

**Constraints:**
- `unique_student_attendance`: One record per student per date.
- `unique_teacher_attendance`: One record per teacher per date.

**Ordering:** Ordered by `['-date', 'id']` (newest first).

**Dynamic dispatch:** The `is_student` flag determines whether `student` or `teacher` is populated. The `__str__` method shows whoever is applicable: `f"{self.student or self.teacher} - {self.date} - {self.status}"`.

### LeaveRequest

Manages leave requests with approval workflow. Supports both students and employees.

| Field | Type | Description |
|-------|------|-------------|
| `student` | ForeignKey('students.Student') | Student (null for employee leave) |
| `employee` | ForeignKey(User) | Employee (null for student leave) |
| `leave_type` | CharField(20) | Choices: Sick, Casual, Annual, Emergency, Other |
| `start_date` | DateField | Leave start (AD) |
| `start_date_bs` | CharField(20) | Leave start (BS) |
| `end_date` | DateField | Leave end (AD) |
| `end_date_bs` | CharField(20) | Leave end (BS) |
| `reason` | TextField | Reason for leave |
| `status` | CharField(10) | Choices: Pending, Approved, Rejected. Default: Pending |
| `approved_by` | ForeignKey(User) | Admin who approved/rejected |
| `document` | FileField | Supporting document (upload_to='leaves/') |
| `created_at` | DateTimeField | Auto-set on creation |
| `updated_at` | DateTimeField | Auto-updated on save |

**Ordering:** Ordered by `['-created_at']` (newest first).

### HolidayAssignment

Assigns specific holidays to individual classrooms.

| Field | Type | Description |
|-------|------|-------------|
| `class_room` | ForeignKey('students.ClassRoom') | Target classroom |
| `date` | DateField | Holiday date |
| `date_bs` | CharField(20) | Holiday date (BS) |
| `reason` | CharField(200) | Reason for holiday |
| `created_at` | DateTimeField | Auto-set on creation |

**Constraint:** `unique_together = ['class_room', 'date']` — a class can have only one holiday assignment per date.

**Ordering:** Ordered by `-created_at`.

---

## API Endpoints

All attendance endpoints are registered under the `attendance` app namespace.

### Base URL
```
/api/attendance/
```

### Attendance Records
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/attendance/attendances/?is_student=true` | List student attendance |
| GET | `/attendance/attendances/?is_student=false` | List teacher attendance |
| GET | `/attendance/attendances/` | List all attendance |
| GET | `/attendance/attendances/{id}/` | Retrieve record |
| POST | `/attendance/attendances/` | Create attendance record |
| PUT/PATCH | `/attendance/attendances/{id}/` | Update |
| DELETE | `/attendance/attendances/{id}/` | Delete |

**Filters:** `student`, `teacher`, `date`, `status`, `is_student`, `marked_by`

**Search:** `student__first_name`, `student__last_name`, `remarks`

**Ordering:** `date`, `created_at`

**API (frontend):** `attendanceApi.list(params)`, `attendanceApi.create(data)`, `attendanceApi.update(id, data)`, `attendanceApi.delete(id)`

### Leave Requests
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/attendance/leaves/?student={id}` | List student leave requests |
| GET | `/attendance/leaves/?employee={id}` | List employee leave requests |
| GET | `/attendance/leaves/?status=Pending` | Filter by status |
| GET | `/attendance/leaves/` | List all |
| GET | `/attendance/leaves/{id}/` | Retrieve |
| POST | `/attendance/leaves/` | Submit leave |
| PUT/PATCH | `/attendance/leaves/{id}/` | Update leave |
| DELETE | `/attendance/leaves/{id}/` | Delete |

**Filters:** `student`, `employee`, `leave_type`, `status`, `approved_by`

**Search:** `reason`, `student__first_name`, `student__last_name`

**Ordering:** `created_at`, `start_date`, `end_date`

**API (frontend):** `attendanceApi.leaves.list()`, `attendanceApi.leaves.create(data)`, `attendanceApi.leaves.update(id, data)`, `attendanceApi.leaves.delete(id)`

### Holiday Assignments
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/attendance/holidays/?class_room={id}` | List holidays for class |
| GET | `/attendance/holidays/` | List all |
| GET | `/attendance/holidays/{id}/` | Retrieve |
| POST | `/attendance/holidays/` | Create holiday assignment |
| PUT/PATCH | `/attendance/holidays/{id}/` | Update |
| DELETE | `/attendance/holidays/{id}/` | Delete |

**Filters:** `class_room`, `date`

**Search:** `reason`, `class_room__name`

**Ordering:** `date`, `created_at`

---

## Key Features Implemented

1. **Unified Attendance Tracking:** Single model handles both student and teacher attendance via `is_student` boolean flag with `student`/`teacher` foreign keys.
2. **Attendance Statuses:** Present, Absent, Late, Holiday, Leave — covers all common attendance states.
3. **Check-in/Check-out:** Optional time tracking for attendance records.
4. **Date Integrity:** `UniqueConstraint` ensures one attendance record per person per date.
5. **Leave Workflow:** Leave requests with Pending → Approved/Rejected status flow. Supports both students and employees.
6. **Leave Types:** Sick, Casual, Annual, Emergency, Other — with supporting document upload.
7. **Holiday Assignments:** Class-specific holiday declarations with unique constraint per class/date.
8. **BS Calendar:** AD and BS date fields for Nepali calendar support.
9. **Admin Attribution:** `marked_by` tracks who marked attendance; `created_by` tracks entry author.
10. **Optimized Queries:** All viewsets use `select_related()` for related user/student lookups.

---

## Frontend

### Page: `frontend/src/pages/AttendancePage.tsx`

A tabbed interface with three sections:

#### Tab 1: Mark Attendance
- Select date (Nepali date picker)
- Select student from paginated list (loads all 500 students into state)
- Choose status from pill buttons: Present, Absent, Late, Half-Day, Leave
- Optional check-in and check-out time inputs
- **"Mark Attendance"** button creates a new attendance record

**API calls:** `attendanceApi.create({ date, student, is_student: true, status, check_in, check_out })`

#### Tab 2: Leave Requests
- Table listing leave requests with type, applicant, date range, and status
- **"New Leave"** button opens modal for creating leave requests
- Modal fields: Leave type (Sick, Casual, Annual, Maternity, Other), Start/End dates (Nepali picker), Reason textarea
- **Status actions:** Pending leaves show Approve/Reject buttons. Approved/rejected show Edit/Delete.
- Edit pre-fills the modal with existing data.

**API calls:** `attendanceApi.leaves.list()`, `attendanceApi.leaves.create(data)`, `attendanceApi.leaves.update(id, data)`, `attendanceApi.leaves.delete(id)`

#### Tab 3: Attendance Log
- Displays all attendance records in a table
- Columns: Date, Name, Status, Check In, Check Out, Remarks
- Refresh button reloads the log

**API calls:** `attendanceApi.list()`

**Status badges:** Color-coded pill badges — Present (teal), Absent (red), Late (amber), Half-Day (orange), Leave (purple), Approved (teal), Rejected (red), Pending (amber).

### API Abstraction

```typescript
// frontend/src/api/index.ts
export const attendanceApi = {
  list: (params?) => api.get<PaginatedResponse<Attendance>>('/attendance/attendances/', { params }),
  create: (data) => api.post<Attendance>('/attendance/attendances/', data),
  update: (id, data) => api.put<Attendance>(`/attendance/attendances/${id}/`, data),
  delete: (id) => api.delete(`/attendance/attendances/${id}/`),
  leaves: crud<LeaveRequest>('/attendance/leaves/'),
};
```

### TypeScript Interfaces

```typescript
export interface Attendance {
  id: number; student: number | null; student_name?: string; teacher: number | null;
  date: string; date_bs: string; status: string; check_in: string; check_out: string;
  is_student: boolean; remarks: string;
}

export interface LeaveRequest {
  id: number; student: number | null; employee: number | null;
  leave_type: string; start_date: string; start_date_bs: string;
  end_date: string; end_date_bs: string; reason: string;
  status: string; approved_by: number | null; document: string | null;
}
```

---

## Admin Configuration

Registered in `backend/apps/attendance/admin.py`:

| Model | Admin List Display | List Filters |
|-------|--------------------|-------------|
| Attendance | student, teacher, date, status, check_in, check_out, is_student | status, is_student, date |
| LeaveRequest | student, employee, leave_type, start_date, end_date, status | leave_type, status |
| HolidayAssignment | class_room, date, reason | date |

Search fields enabled for: student names, remarks, reason.
