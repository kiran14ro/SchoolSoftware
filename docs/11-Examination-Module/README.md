# Volume 11: Examination Module

## Overview

The Examination Module manages the complete exam lifecycle: defining exam types, creating exams, configuring subjects per class, recording marks (theory + practical), defining grade boundaries, and auto-generating progress cards with rankings and GPA.

This module is implemented in `backend/apps/examination/` with a dedicated React frontend page at `frontend/src/pages/ExaminationPage.tsx` featuring five tabbed sections.

## Database Models

### ExamType

Defines categories of examinations (e.g., "First Term", "Second Term", "Final", "Pre-Board").

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(80) | Display name (e.g., "Final Exam 2081") |
| `code` | CharField(20) | Unique code (e.g., "FINAL-81") |

**Ordering:** `name`

### Exam

The central exam entity — links an exam type to an academic year and optionally a specific class.

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(100) | Exam name (e.g., "Final Exam 2081 - Class 10") |
| `exam_type` | ForeignKey(ExamType) | Type of exam |
| `academic_year` | ForeignKey('students.AcademicYear') | Academic year |
| `class_room` | ForeignKey('students.ClassRoom') | Class (optional — null for school-wide exams) |
| `start_date` | DateField | Start date (AD) |
| `start_date_bs` | CharField(20) | Start date (BS) |
| `end_date` | DateField | End date (AD) |
| `end_date_bs` | CharField(20) | End date (BS) |
| `is_published` | BooleanField | Draft vs. Published flag |
| `description` | TextField | Notes/description |
| `created_at` | DateTimeField | Auto-set on creation |

**Ordering:** Ordered by `['-start_date']` (newest first).

### Subject

Defines a subject offered for a specific class with marks configuration.

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(100) | Subject name |
| `code` | CharField(20) | Subject code (optional) |
| `class_room` | ForeignKey('students.ClassRoom') | Class this subject belongs to |
| `full_marks` | IntegerField | Total marks for the subject (default: 100) |
| `pass_marks` | IntegerField | Minimum passing marks (default: 35) |
| `credit_hours` | DecimalField(4,2) | Credit hours (default: 1) |
| `is_optional` | BooleanField | Optional vs. mandatory subject |
| `has_practical` | BooleanField | Whether subject has a practical component |
| `practical_marks` | IntegerField | Marks allocated for practical (default: 0) |
| `order` | IntegerField | Sort order (default: 0) |
| `created_at` | DateTimeField | Auto-set on creation |

**Constraint:** `unique_together = ['name', 'class_room']` — subject name unique per class.

**Ordering:** Ordered by `['order', 'name']`.

### MarksEntry

A single student's score in one subject for one exam.

| Field | Type | Description |
|-------|------|-------------|
| `exam` | ForeignKey(Exam) | Exam record |
| `student` | ForeignKey('students.Student') | Student |
| `subject` | ForeignKey(Subject) | Subject |
| `theory_marks` | DecimalField(6,2) | Theory marks |
| `practical_marks` | DecimalField(6,2) | Practical marks |
| `total_marks` | DecimalField(6,2) | Auto-calculated total |
| `grade` | CharField(5) | Grade (e.g., A+, B) |
| `grade_point` | DecimalField(4,2) | Grade point (for GPA calculation) |
| `remarks` | CharField(200) | Teacher remarks |
| `entered_by` | ForeignKey(User) | Teacher who entered marks |
| `created_at` | DateTimeField | Auto-set on creation |
| `updated_at` | DateTimeField | Auto-updated on save |

**Constraint:** `unique_together = ['exam', 'student', 'subject']`

**Ordering:** Ordered by `['exam', 'student']`.

### Grade

Defines grade boundaries with name, percentage range, and grade point.

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(20) | Grade name (e.g., "A+", "B", "C") |
| `min_percentage` | DecimalField(5,2) | Minimum percentage for this grade |
| `max_percentage` | DecimalField(5,2) | Maximum percentage for this grade |
| `grade_point` | DecimalField(4,2) | Numeric grade point (e.g., 3.6, 2.8) |
| `description` | CharField(100) | Optional description |

**Ordering:** Ordered by `['-grade_point']` (highest grade point first).

### ProgressCard

Auto-generated summary card for a student for a specific exam.

| Field | Type | Description |
|-------|------|-------------|
| `exam` | ForeignKey(Exam) | Exam reference |
| `student` | ForeignKey('students.Student') | Student reference |
| `total_marks_obtained` | DecimalField(8,2) | Sum of all marks (default: 0) |
| `total_full_marks` | DecimalField(8,2) | Sum of all subject full marks (default: 0) |
| `percentage` | DecimalField(5,2) | Calculated percentage |
| `grade` | CharField(5) | Overall grade |
| `grade_point` | DecimalField(4,2) | Overall grade point |
| `rank` | IntegerField | Rank in class (calculated after all cards generated) |
| `gpa` | DecimalField(4,2) | Grade Point Average |
| `remarks` | TextField | Teacher remarks |
| `created_at` | DateTimeField | Auto-set on creation |

**Constraint:** `unique_together = ['exam', 'student']`

---

## API Endpoints

All examination endpoints are registered under the `examination` app namespace.

### Base URL
```
/api/examination/
```

### Exam Types
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/examination/exam-types/` | List all |
| GET | `/examination/exam-types/{id}/` | Retrieve |
| POST | `/examination/exam-types/` | Create |
| PUT/PATCH | `/examination/exam-types/{id}/` | Update |
| DELETE | `/examination/exam-types/{id}/` | Delete |

**Search:** `name`, `code`

### Exams
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/examination/exams/?exam_type={id}` | Filter by type |
| GET | `/examination/exams/?academic_year={id}` | Filter by year |
| GET | `/examination/exams/?class_room={id}` | Filter by class |
| GET | `/examination/exams/?is_published=true` | Filter published |
| GET | `/examination/exams/` | List all |
| GET | `/examination/exams/{id}/` | Retrieve |
| POST | `/examination/exams/` | Create |
| PUT/PATCH | `/examination/exams/{id}/` | Update |
| DELETE | `/examination/exams/{id}/` | Delete |
| POST | `/examination/exams/{id}/generate_progress/` | Generate progress cards |

**Search:** `name`

**Ordering:** Listed using `ExamListSerializer` (lighter payload: id, name, exam_type, academic_year, start_date, end_date, is_published)

### Subjects
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/examination/subjects/?class_room={id}` | Filter by class |
| GET | `/examination/subjects/?is_optional=true` | Filter optional |
| GET | `/examination/subjects/?has_practical=true` | Filter practical subjects |
| GET | `/examination/subjects/` | List all |
| GET | `/examination/subjects/{id}/` | Retrieve |
| POST | `/examination/subjects/` | Create |
| PUT/PATCH | `/examination/subjects/{id}/` | Update |
| DELETE | `/examination/subjects/{id}/` | Delete |

**Search:** `name`, `code`

### Marks Entry
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/examination/marks/?exam={id}` | Filter by exam |
| GET | `/examination/marks/?student={id}` | Filter by student |
| GET | `/examination/marks/?subject={id}` | Filter by subject |
| GET | `/examination/marks/` | List all |
| GET | `/examination/marks/{id}/` | Retrieve |
| POST | `/examination/marks/` | Create single |
| PUT/PATCH | `/examination/marks/{id}/` | Update |
| DELETE | `/examination/marks/{id}/` | Delete |
| POST | `/examination/marks/bulk_entry/` | Bulk create marks in one call |

**Bulk Entry:** The `bulk_entry` action accepts an array of mark records and uses `transaction.atomic()` + `bulk_create()` for performance.

### Grades
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/examination/grades/` | List all |
| GET | `/examination/grades/{id}/` | Retrieve |
| POST | `/examination/grades/` | Create |
| PUT/PATCH | `/examination/grades/{id}/` | Update |
| DELETE | `/examination/grades/{id}/` | Delete |

**Search:** `name`, `description`

### Progress Cards
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/examination/progress-cards/?exam={id}` | Filter by exam |
| GET | `/examination/progress-cards/?student={id}` | Filter by student |
| GET | `/examination/progress-cards/` | List all |
| GET | `/examination/progress-cards/{id}/` | Retrieve |
| POST | `/examination/progress-cards/` | Create |
| PUT/PATCH | `/examination/progress-cards/{id}/` | Update |
| DELETE | `/examination/progress-cards/{id}/` | Delete |

**Progress Cards are auto-generated** via the `generate_progress` action on an exam.

### Frontend API

```typescript
// frontend/src/api/index.ts
export const examApi = {
  examTypes: crud<ExamType>('/examination/exam-types/'),
  exams: crud<Exam>('/examination/exams/'),
  subjects: crud<Subject>('/examination/subjects/'),
  marks: crud<MarksEntry>('/examination/marks/'),
  bulkMarks: (data) => api.post('/examination/marks/bulk_entry/', data),
  grades: crud<Grade>('/examination/grades/'),
  progressCards: (params?) => api.get<PaginatedResponse<ProgressCard>>('/examination/progress-cards/', { params }),
  generateProgress: (examId) => api.post(`/examination/exams/${examId}/generate_progress/`),
};
```

---

## Key Features Implemented

1. **Exam Type Management:** Define categories of exams (Term 1, Term 2, Final, etc.).
2. **Exam Scheduling:** Create exams with start/end dates, link to academic year and class.
3. **Subject Configuration:** Define subjects per class with full marks, pass marks, credit hours, practical marks, and optional flag.
4. **Marks Entry:**
   - Individual marks entry per student per subject per exam.
   - **Bulk marks entry** via `bulk_entry` action with atomic transactions.
   - Theory and practical marks support.
5. **Grade System:** Configurable grade boundaries with min/max percentage and grade point.
6. **Auto Progress Card Generation:** The `generate_progress` action on an exam (backend):
   - Iterates all active students in the exam class
   - Sums their marks across all subjects (accounting for practical marks)
   - Calculates percentage and matches to grade boundaries
   - Creates/updates `ProgressCard` records with `update_or_create`
   - Computes ranks by ordering `ProgressCard` objects by `total_marks_obtained` descending
7. **Progress Card Fields:** Total marks obtained, total full marks, percentage, grade, grade point, rank, GPA, remarks.
8. **Serializers:**
   - `ExamListSerializer`: Lightweight serializer for list views
   - `MarksEntrySerializer`: Includes computed read-only fields: `student_name`, `subject_name`, `exam_name`
   - `ProgressCardSerializer`: Includes `student_name`, `exam_name`
9. **Teacher Attribution:** `entered_by` on MarksEntry tracks who entered marks.
10. **Nepali Calendar:** BS date fields for all date entries.

---

## Frontend

### Page: `frontend/src/pages/ExaminationPage.tsx`

A tabbed interface with five sections:

#### Tab 1: Exam Types
- Table listing all exam types (Name, Code columns)
- **"Add Exam Type"** button opens modal for creating/editing
- Modal fields: Name, Code
- Delete button with confirmation

**API calls:** `examApi.examTypes.list()`, `examApi.examTypes.create(data)`, `examApi.examTypes.update(id, data)`, `examApi.examTypes.delete(id)`

#### Tab 2: Exams
- Table listing all exams (Name, Type, Class, Start Date, End Date, Status columns)
- Status shown as **Published** (teal badge) or **Draft** (amber badge)
- **"Add Exam"** button opens modal for creating/editing
- Modal fields: Name, Exam Type (dropdown), Class (dropdown, optional for all-class exams), Start/End Dates (Nepali picker), Description textarea, Published checkbox

**API calls:** `examApi.exams.list()`, combined filtering by `exam_type`, `academic_year`, `class_room`, `is_published`

#### Tab 3: Subjects
- Table listing all subjects (Name, Code, Class, Full Marks, Pass Marks, Practical columns)
- Practical flag shown as color-coded badge
- **"Add Subject"** button opens modal for creating/editing
- Modal fields: Name, Code, Class (dropdown), Full Marks, Pass Marks, Practical Marks, Has Practical checkbox, Optional checkbox

**API calls:** `examApi.subjects.list()`, `examApi.subjects.create(data)`, `examApi.subjects.update(id, data)`, `examApi.subjects.delete(id)`

#### Tab 4: Marks Entry
- **Exam selector** and **Subject selector** dropdowns
- Marks table loads dynamically when both Exam and Subject are selected
- Columns: S.N., Student, Theory Marks (input), Practical Marks (input), Total (auto-calculated)
- **"Bulk Save Marks"** button saves all visible marks at once

**Bulk Save Logic:**
```typescript
const payload = marksList.map(m => ({
  exam: m.exam, subject: m.subject, student: m.student,
  theory_marks: m.theory_marks, practical_marks: m.practical_marks,
}));
await examApi.bulkMarks(payload);
```

**API calls:** `examApi.marks.list({ exam, subject })`, `examApi.bulkMarks(payload)`

#### Tab 5: Grades
- Table listing all grade configurations (Grade, Min %, Max %, Grade Point, Description)
- **"Add Grade"** button opens modal
- Modal fields: Grade Name, Grade Point, Min Percentage, Max Percentage, Description textarea

**API calls:** `examApi.grades.list()`, `examApi.grades.create(data)`, `examApi.grades.update(id, data)`, `examApi.grades.delete(id)`

### TypeScript Interfaces

```typescript
export interface ExamType {
  id: number; name: string; code: string;
}

export interface Exam {
  id: number; name: string; exam_type: number; exam_type_name?: string;
  academic_year: number; class_room: number | null; class_room_name?: string;
  start_date: string; start_date_bs: string; end_date: string; end_date_bs: string;
  is_published: boolean; description: string;
}

export interface Subject {
  id: number; name: string; code: string; class_room: number; class_room_name?: string;
  full_marks: number; pass_marks: number; credit_hours: number;
  is_optional: boolean; has_practical: boolean; practical_marks: number; order: number;
}

export interface MarksEntry {
  id: number; exam: number; student: number; student_name?: string;
  subject: number; subject_name?: string;
  theory_marks: number | null; practical_marks: number | null;
  total_marks: number | null; grade: string; grade_point: number | null; remarks: string;
}

export interface Grade {
  id: number; name: string; min_percentage: number; max_percentage: number;
  grade_point: number; description: string;
}

export interface ProgressCard {
  id: number; exam: number; exam_name?: string; student: number; student_name?: string;
  total_marks_obtained: number; total_full_marks: number;
  percentage: number | null; grade: string; grade_point: number | null;
  rank: number | null; gpa: number | null; remarks: string;
}
```

---

## Admin Configuration

Registered in `backend/apps/examination/admin.py`:

| Model | Admin List Display | List Filters |
|-------|--------------------|-------------|
| ExamType | name, code | — |
| Exam | name, exam_type, academic_year, start_date, end_date, is_published | exam_type, academic_year, is_published |
| Subject | name, code, class_room, full_marks, pass_marks, is_optional | class_room, is_optional |
| MarksEntry | student, exam, subject, theory_marks, practical_marks, total_marks, grade | exam, subject |
| Grade | name, min_percentage, max_percentage, grade_point, description | — |
| ProgressCard | student, exam, total_marks_obtained, total_full_marks, percentage, grade, rank | exam |

Search fields enabled for: ExamType (name, code), Exam (name), Subject (name, code), MarksEntry (student__first_name, student__last_name, student__admission_no), ProgressCard (student__first_name, student__last_name, student__admission_no).
