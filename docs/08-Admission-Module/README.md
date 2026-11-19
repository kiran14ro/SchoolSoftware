# Volume 8: Admission Module

## Overview

The Admission Module manages the student enrollment process from initial application through acceptance. It provides a workflow-based system where prospective students submit online applications, school administrators review them, and track applicants through statuses: Pending → Reviewing → Accepted/Rejected/Waitlisted.

**Note:** The admission module is currently implemented as a single model (`AdmissionApplication`) within the `students` app (`backend/apps/students/`), rather than as a standalone Django app. It shares the same API namespace (`/api/students/`) with the student management module. The frontend API abstraction is available via `admissionApi` in `frontend/src/api/index.ts`, though no dedicated frontend page exists yet — management can be performed through the API or Django admin.

## Database Models

### AdmissionApplication

Stores a prospective student's application for admission to a class.

| Field | Type | Description |
|-------|------|-------------|
| `application_no` | CharField(50) | Unique application number (auto-generated on save) |
| `first_name` | CharField(100) | Applicant's first name |
| `middle_name` | CharField(100) | Middle name (optional) |
| `last_name` | CharField(100) | Last name |
| `date_of_birth` | DateField | Date of birth (AD) |
| `date_of_birth_bs` | CharField(20) | Date of birth in BS calendar |
| `gender` | CharField(10) | Choices: male, female, other |
| `phone` | CharField(20) | Contact phone |
| `email` | EmailField | Email address (optional) |
| `address` | CharField(500) | Full address |
| `applying_for_class` | ForeignKey(ClassRoom) | Target class for admission |
| `previous_school` | CharField(500) | Previous school name (optional) |
| `father_name` | CharField(200) | Father's name |
| `father_phone` | CharField(20) | Father's contact |
| `mother_name` | CharField(200) | Mother's name |
| `mother_phone` | CharField(20) | Mother's contact |
| `guardian_name` | CharField(200) | Guardian name (if applicable) |
| `guardian_phone` | CharField(20) | Guardian contact |
| `documents` | JSONField(default=list) | Attached document URLs/metadata (JSON) |
| `status` | CharField(20) | Status - see workflow below |
| `remarks` | TextField | Admin remarks |
| `applied_date` | DateField | Auto-set on creation |
| `applied_date_bs` | CharField(20) | Application date in BS |
| `created_by` | ForeignKey(User) | Admin who entered the record |
| `created_at` | DateTimeField | Auto-set on creation |
| `updated_at` | DateTimeField | Auto-updated on save |

### Application Status Workflow

```
pending → reviewing → accepted
                → waitlisted
                → rejected
```

**Status Choices:**
- `pending` — Application submitted, awaiting initial review
- `reviewing` — Under active review by admissions team
- `accepted` — Application approved, student can be moved to Student table
- `rejected` — Application declined
- `waitlisted` — Held for future consideration

**Default:** `pending`

---

## API Endpoints

The admission application endpoints are registered under the `students` app namespace.

### Base URL
```
/api/students/
```

### AdmissionApplications
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/students/admission-applications/` | List applications (paginated) |
| GET | `/students/admission-applications/{id}/` | Retrieve single application |
| POST | `/students/admission-applications/` | Submit new application |
| PUT/PATCH | `/students/admission-applications/{id}/` | Update application |
| DELETE | `/students/admission-applications/{id}/` | Delete application |

**Query Parameters (Filters):**
- `status` — Filter by application status (pending, reviewing, accepted, rejected, waitlisted)
- `applying_for_class` — Filter by target class
- `gender` — Filter by gender

**Search Fields:** `application_no`, `first_name`, `last_name`, `phone`

**Read-only Fields:** `application_no`, `applied_date`, `created_by`, `created_at`, `updated_at` — these are auto-generated and cannot be modified via API.

### Frontend API

The frontend exposes these methods via `admissionApi` in `frontend/src/api/index.ts`:

```typescript
export const admissionApi = crud<AdmissionApplication>('/students/admission-applications/');
```

This provides:
- `list(params?)` — GET list
- `get(id)` — GET single
- `create(data)` — POST new
- `update(id, data)` — PUT update
- `delete(id)` — DELETE

### TypeScript Interface

```typescript
export interface AdmissionApplication {
  id: number;
  application_no: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  date_of_birth: string;
  gender: string;
  phone: string;
  email: string;
  address: string;
  applying_for_class: number;
  previous_school: string;
  father_name: string;
  father_phone: string;
  mother_name: string;
  mother_phone: string;
  guardian_name: string;
  guardian_phone: string;
  status: 'pending' | 'reviewing' | 'accepted' | 'rejected' | 'waitlisted';
  remarks: string;
  applied_date: string;
}
```

---

## Key Features Implemented

1. **Application Submission:** Capture prospective student details including personal info, date of birth, parent/guardian contacts, and target class.
2. **Status-Based Workflow:** Track applications through a defined pipeline (pending → reviewing → accepted/rejected/waitlisted).
3. **BS Calendar Support:** Store both AD and BS dates for date_of_birth and applied_date.
4. **Document Attachments:** JSONField stores document references for supporting materials.
5. **Admin Remarks:** Track communication and decisions with the `remarks` field.
6. **Audit Trail:** `created_by` tracks which administrator entered the record; `created_at`/`updated_at` track timeline.
7. **Filterable & Searchable:** Filter by status, class, and gender. Search by application number, names, and phone.
8. **Admin Interface:** Registered with comprehensive list display and filters in Django admin.

---

## Admin Configuration

Registered in `backend/apps/students/admin.py`:

**Admin Display:** `application_no`, `first_name`, `last_name`, `applying_for_class`, `status`, `applied_date`

**List Filters:** `status`, `applying_for_class`, `gender`

**Search Fields:** `application_no`, `first_name`, `last_name`, `phone`

---

## Integration Points

- **Student Module:** Once an application is accepted, administrators can create a full `Student` record from the application data.
- **Classroom Module:** `applying_for_class` references `ClassRoom` from the Academic module.
- **Academic Year:** Applications are time-stamped with dates for the relevant admission cycle.
