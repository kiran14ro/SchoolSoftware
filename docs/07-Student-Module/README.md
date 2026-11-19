# Volume 7: Student Module

## Overview

The Student Module is the core module of the SchoolSoftware ERP system. It manages the complete lifecycle of students from admission through graduation, including personal information, guardian details, academic records, medical information, documents, history tracking, promotions, and scholarships.

This module is implemented in `backend/apps/students/` and provides a comprehensive REST API via Django REST Framework, along with a full-featured frontend interface at `frontend/src/pages/StudentsPage.tsx`.

## Database Models

### AcademicYear

Represents an academic/fiscal year for the school.

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(20) | Unique name of the academic year |
| `start_date` | DateField | Start date (AD) |
| `start_date_bs` | CharField(20) | Start date in Nepali BS calendar |
| `end_date` | DateField | End date (AD) |
| `end_date_bs` | CharField(20) | End date in Nepali BS calendar |
| `is_current` | BooleanField | Marks this as the current active academic year (only one can be true at a time) |
| `fiscal_year` | CharField(20) | Associated fiscal year |
| `created_at` | DateTimeField | Auto-set on creation |

**Special behavior:** The `save()` method ensures that only one `AcademicYear` can have `is_current=True` at any time. Setting a new one as current automatically deactivates the previous one.

### ClassRoom

Represents a class/grade level (e.g., "Class 1", "Class 10").

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(50) | Unique class name |
| `order` | IntegerField | Display sort order |
| `created_at` | DateTimeField | Auto-set on creation |

### Section

Represents a section within a class (e.g., "A", "B", "C" in Class 10).

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(20) | Section name |
| `class_room` | ForeignKey(ClassRoom) | Associated classroom |
| `created_at` | DateTimeField | Auto-set on creation |

**Constraint:** `unique_together = ['name', 'class_room']` — a section name can only exist once per classroom.

### Student

The central model storing all student information. Linked one-to-one with the Django `User` model (optional).

**Identity & Admission:**
| Field | Type | Description |
|-------|------|-------------|
| `user` | OneToOneField(User) | Optional linked user account |
| `admission_no` | CharField(30) | Unique admission number |
| `roll_no` | CharField(20) | Roll number |
| `symbol_no` | CharField(30) | NEB symbol number |
| `registration_no` | CharField(30) | NEB registration number |
| `emis_code` | CharField(30) | EMIS (Education Management Information System) number |

**Personal Details:**
| Field | Type | Description |
|-------|------|-------------|
| `first_name` | CharField(80) | Required |
| `middle_name` | CharField(80) | Optional |
| `last_name` | CharField(80) | Required |
| `nepali_name` | CharField(120) | Name in Nepali script |
| `date_of_birth` | DateField | Birth date (AD) |
| `date_of_birth_bs` | CharField(20) | Birth date in BS format (e.g., 2065/05/12) |
| `gender` | CharField(1) | Choices: M=Male, F=Female, O=Other |
| `blood_group` | CharField(4) | Choices: A+, A-, B+, B-, O+, O-, AB+, AB- |
| `birth_place` | CharField(100) | Place of birth |
| `nationality` | CharField(50) | Default: "Nepali" |
| `religion` | CharField(50) | Default: "Hindu" |
| `caste` | CharField(50) | Ethnic caste |
| `mother_tongue` | CharField(50) | Default: "Nepali" |

**Contact & Address:**
| Field | Type | Description |
|-------|------|-------------|
| `phone` | CharField(20) | Contact phone |
| `email` | EmailField | Email address |
| `address` | CharField(200) | Local address |
| `perm_province` | CharField(20) | Nepal province (1-7) |
| `perm_district` | CharField(50) | District |
| `perm_municipality` | CharField(100) | Municipality |
| `perm_ward_no` | CharField(10) | Ward number |

**Academic:**
| Field | Type | Description |
|-------|------|-------------|
| `admission_date` | DateField | Admission date (AD) |
| `admission_date_bs` | CharField(20) | Admission date (BS) |
| `academic_year` | ForeignKey(AcademicYear) | Current academic year |
| `current_class` | ForeignKey(ClassRoom) | Currently enrolled class |
| `section` | ForeignKey(Section) | Current section |
| `previous_school` | CharField(200) | Previous school name |
| `tc_no` | CharField(50) | Transfer certificate number |

**Family:**
| Field | Type | Description |
|-------|------|-------------|
| `father_name` | CharField(120) | Father's full name |
| `father_occupation` | CharField(80) | Father's occupation |
| `father_phone` | CharField(20) | Father's contact |
| `mother_name` | CharField(120) | Mother's full name |
| `mother_occupation` | CharField(80) | Mother's occupation |
| `mother_phone` | CharField(20) | Mother's contact |
| `guardian_name` | CharField(120) | Guardian name (if different from parents) |
| `guardian_relation` | CharField(50) | Guardian relationship |
| `guardian_phone` | CharField(20) | Guardian contact |
| `annual_income` | DecimalField(12,2) | Family annual income |
| `student_type` | ForeignKey(StudentType) | Type of student |
| `batch` | ForeignKey(StudentBatch) | Student batch |
| `group` | ForeignKey(StudentGroup) | Student group |
| `subtype` | ForeignKey(StudentSubtype) | Student subtype |
| `caste_setting` | ForeignKey(StudentCaste) | Caste category |
| `hobby` | ForeignKey(StudentHobby) | Hobby/interest |
| `guardian_group` | ForeignKey(GuardianGroup) | Guardian group |
| `guardian_relation_setting` | ForeignKey(GuardianRelation) | Guardian relation setting |

**Documents & Status:**
| Field | Type | Description |
|-------|------|-------------|
| `photo` | ImageField | Student photograph (upload_to='students/') |
| `citizenship_copy` | FileField | Citizenship document (upload_to='students/docs/') |
| `birth_cert` | FileField | Birth certificate (upload_to='students/docs/') |
| `is_active` | BooleanField | Active/inactive status |
| `is_scholarship` | BooleanField | Scholarship holder flag |
| `scholarship_percent` | DecimalField(5,2) | Scholarship percentage |
| `is_bus_holder` | BooleanField | Uses school bus transport |
| `created_at` | DateTimeField | Auto-set on creation |
| `updated_at` | DateTimeField | Auto-updated on save |

**Property:** `full_name` — computed as `first_name + middle_name + last_name` (skipping blanks).

### Guardian

Stores detailed guardian information linked to a student.

| Field | Type | Description |
|-------|------|-------------|
| `student` | ForeignKey(Student) | Related student |
| `name` | CharField(120) | Guardian name |
| `relation` | CharField(50) | Choices: Father, Mother, Grandfather, Grandmother, Uncle, Aunt, Brother, Sister, Other |
| `occupation` | CharField(80) | Occupation |
| `phone` | CharField(20) | Contact phone |
| `email` | EmailField | Email |
| `address` | CharField(200) | Address |
| `is_primary` | BooleanField | Primary guardian flag |
| `photo` | ImageField | Guardian photo (upload_to='guardians/') |
| `created_at` | DateTimeField | Auto-set on creation |

**Ordering:** Ordered by `['-is_primary', 'name']` — primary guardians appear first.

### StudentDocument

Generic document tracking for each student.

| Field | Type | Description |
|-------|------|-------------|
| `student` | ForeignKey(Student) | Related student |
| `document_type` | CharField(20) | Choices: birth_cert, citizenship, transcript, tc, photo, medical, other |
| `title` | CharField(100) | Document title |
| `file` | FileField | Uploaded file (upload_to='students/documents/') |
| `verified` | BooleanField | Verification status |
| `remarks` | CharField(200) | Remarks |
| `uploaded_at` | DateTimeField | Auto-set on upload |

### StudentMedical

Health/medical record for a student (one-to-one with Student).

| Field | Type | Description |
|-------|------|-------------|
| `student` | OneToOneField(Student) | Related student |
| `blood_group` | CharField(4) | Blood group |
| `height` | DecimalField(5,2) | Height in cm |
| `weight` | DecimalField(5,2) | Weight in kg |
| `allergies` | TextField | Known allergies |
| `medical_conditions` | TextField | Ongoing medical conditions |
| `medications` | TextField | Current medications |
| `emergency_contact` | CharField(100) | Emergency contact |
| `emergency_phone` | CharField(20) | Emergency phone |
| `doctor_name` | CharField(100) | Doctor name |
| `doctor_phone` | CharField(20) | Doctor phone |
| `updated_at` | DateTimeField | Auto-updated |
| `created_at` | DateTimeField | Auto-set on creation |

### StudentHistory

Audit trail tracking significant events in a student's academic life.

**Event Types:** admission, promotion, fee_change, class_change, section_change, tc_issued, scholarship, conduct, achievement, incident, other

| Field | Type | Description |
|-------|------|-------------|
| `student` | ForeignKey(Student) | Related student |
| `event_type` | CharField(30) | Type of event from choices above |
| `description` | TextField | Event description |
| `reference_date` | DateField | Date when event occurred |
| `reference_date_bs` | CharField(20) | Date in BS calendar |
| `created_by` | ForeignKey(User) | User who recorded this |
| `created_at` | DateTimeField | Auto-set on creation |

**Ordering:** Ordered by `['-reference_date', '-created_at']`.

### StudentPromotion

Records student promotion/demotion between classes and academic years.

| Field | Type | Description |
|-------|------|-------------|
| `student` | ForeignKey(Student) | Related student |
| `from_academic_year` | ForeignKey(AcademicYear) | Origin academic year |
| `to_academic_year` | ForeignKey(AcademicYear) | Destination academic year |
| `from_class` | ForeignKey(ClassRoom) | Origin class |
| `to_class` | ForeignKey(ClassRoom) | Destination class |
| `from_section` | ForeignKey(Section) | Origin section (optional) |
| `to_section` | ForeignKey(Section) | Destination section (optional) |
| `result` | CharField(20) | Choices: promoted, demoted, repeated, graduated, transferred, dropped |
| `remarks` | TextField | Remarks |
| `promoted_by` | ForeignKey(User) | User who performed promotion |
| `promoted_date` | DateField | Auto-set on creation |

### TeacherSubject

Assigns a teacher to a subject for a specific academic year.

| Field | Type | Description |
|-------|------|-------------|
| `teacher` | ForeignKey(User) | Teacher user |
| `subject` | ForeignKey('examination.Subject') | Subject assigned |
| `academic_year` | ForeignKey(AcademicYear) | Academic year |
| `created_at` | DateTimeField | Auto-set on creation |

**Constraint:** `unique_together = ['teacher', 'subject', 'academic_year']`

### Scholarship

Tracks scholarship awards given to students.

| Field | Type | Description |
|-------|------|-------------|
| `student` | ForeignKey(Student) | Related student |
| `scholarship_type` | CharField(20) | Choices: full, partial, merit, need, sports, other |
| `amount` | DecimalField(10,2) | Scholarship amount (Rs.) |
| `percentage` | DecimalField(5,2) | Alternative: percentage of fees |
| `academic_year` | ForeignKey(AcademicYear) | Academic year |
| `start_date` | DateField | Start date |
| `start_date_bs` | CharField(20) | Start date (BS) |
| `end_date` | DateField | End date (optional) |
| `end_date_bs` | CharField(20) | End date (BS) |
| `is_active` | BooleanField | Currently active scholarship |
| `remarks` | TextField | Remarks |
| `created_at` | DateTimeField | Auto-set on creation |

### StudentType, StudentBatch, StudentGroup, StudentSubtype, StudentCaste, StudentHobby

Simple reference/lookup models used for categorizing and grouping students. Each has:
- `name` — CharField, unique
- `created_at` — DateTimeField, auto-set

### GuardianRelation, GuardianGroup

Simple reference models for guardian details. `GuardianGroup` additionally has a `remarks` TextField.

---

## API Endpoints

All endpoints are registered under the `students` app namespace in `backend/apps/students/urls.py`.

### Base URL
```
/api/students/
```

### Students
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/students/` | List students (paginated) |
| GET | `/students/{id}/` | Retrieve single student |
| POST | `/students/` | Create new student |
| PUT | `/students/{id}/` | Update student |
| DELETE | `/students/{id}/` | Delete student |

**Query parameters (filters):** `current_class`, `section`, `academic_year`, `is_active`, `gender`, `student_type`, `batch`, `group`, `is_scholarship`, `is_bus_holder`

**Search fields:** `admission_no`, `first_name`, `middle_name`, `last_name`, `father_name`, `father_phone`, `mother_name`, `phone`, `emis_code`

**Ordering:** `admission_no`, `first_name`, `created_at`, `date_of_birth`

**Serializers:**
- List → `StudentListSerializer` (subset fields for table rows)
- Retrieve → `StudentDetailSerializer` (includes guardians, documents)
- Create/Update → `StudentSerializer` (all fields)

### Academic-Year
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/students/academic-years/?is_current=true` | Get current academic year |
| POST | `/students/academic-years/` | Create academic year |
| GET | `/students/academic-years/` | List |
| PUT/PATCH | `/students/academic-years/{id}/` | Update |
| DELETE | `/students/academic-years/{id}/` | Delete |

### ClassRoom
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/students/classrooms/` | List all classrooms |
| POST | `/students/classrooms/` | Create |
| PUT/PATCH | `/students/classrooms/{id}/` | Update |
| DELETE | `/students/classrooms/{id}/` | Delete |

### Section
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/students/sections/?class_room={id}` | List sections for a class |
| POST | `/students/sections/` | Create |
| PUT/PATCH | `/students/sections/{id}/` | Update |
| DELETE | `/students/sections/{id}/` | Delete |

### Lookup/Tag Models (Types, Batches, Groups, Subtypes, Castes, Hobbies)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/students/types/` | List student types |
| POST | `/students/types/` | Create type |
| DELETE | `/students/types/{id}/` | Delete type |
| GET | `/students/batches/` | List student batches |
| POST | `/students/batches/` | Create batch |
| DELETE | `/students/batches/{id}/` | Delete batch |
| GET | `/students/groups/` | List student groups |
| POST | `/students/groups/` | Create group |
| DELETE | `/students/groups/{id}/` | Delete group |
| GET | `/students/subtypes/` | List student subtypes |
| POST | `/students/subtypes/` | Create subtype |
| DELETE | `/students/subtypes/{id}/` | Delete subtype |
| GET | `/students/castes/` | List student castes |
| POST | `/students/castes/` | Create caste |
| DELETE | `/students/castes/{id}/` | Delete caste |
| GET | `/students/hobbies/` | List student hobbies |
| POST | `/students/hobbies/` | Create hobby |
| DELETE | `/students/hobbies/{id}/` | Delete hobby |

### Guardian Relations & Groups
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/students/guardian-relations/` | List guardan relations |
| POST | `/students/guardian-relations/` | Create |
| DELETE | `/students/guardian-relations/{id}/` | Delete |
| GET | `/students/guardian-groups/` | List guardian groups |
| POST | `/students/guardian-groups/` | Create |
| DELETE | `/students/guardian-groups/{id}/` | Delete |

### Guardians
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/students/guardians/?student={id}` | List guardians for student |
| GET | `/students/guardians/` | List all |
| POST | `/students/guardians/` | Create guardian |
| PUT/PATCH | `/students/guardians/{id}/` | Update |
| DELETE | `/students/guardians/{id}/` | Delete |

**Search:** `name`, `phone`

### Student Documents
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/students/documents/?student={id}` | List documents |
| GET | `/students/documents/` | List all |
| POST | `/students/documents/` | Upload document |
| PUT/PATCH | `/students/documents/{id}/` | Update |
| DELETE | `/students/documents/{id}/` | Delete |

### Student Medical
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/students/medical/?student={id}` | Get/update health record |
| GET | `/students/medical/` | List all |
| POST | `/students/medical/` | Create |
| PUT/PATCH | `/students/medical/{id}/` | Update |
| DELETE | `/students/medical/{id}/` | Delete |

### Student History
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/students/history/?student={id}` | List history for student |
| POST | `/students/history/` | Add history entry |
| GET | `/students/history/` | List all |

**Ordering:** `-reference_date`

### Student Promotions
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/students/promotions/?student={id}&from_class={id}&to_class={id}` | List promotions |
| POST | `/students/promotions/` | Record promotion |
| GET | `/students/promotions/` | List all |

### Teacher Subjects
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/students/teacher-subjects/?teacher={id}` | List teacher's subjects |
| POST | `/students/teacher-subjects/` | Assign subject |
| GET | `/students/teacher-subjects/` | List all |
| PUT/PATCH | `/students/teacher-subjects/{id}/` | Update |
| DELETE | `/students/teacher-subjects/{id}/` | Delete |
| DELETE | `/students/teacher-subjects/{id}/` | Delete |

**Filters:** `teacher`, `subject`, `academic_year`

### Scholarships
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/students/scholarships/?student={id}` | List student scholarships |
| GET | `/students/scholarships/?is_active=true` | Active scholarships |
| POST | `/students/scholarships/` | Create scholarship |
| GET | `/students/scholarships/` | List all |
| PUT/PATCH | `/students/scholarships/{id}/` | Update |
| DELETE | `/students/scholarships/{id}/` | Delete |

### StudentSubApi (Additionalfrontend helper)
The frontend uses `studentSubApi` defined in `frontend/src/api/index.ts` which wraps:
- `guardians` → `/students/guardians/`
- `documents` → `/students/documents/`
- `promotions` → `/students/promotions/`

---

## Key Features Implemented

1. **Full CRUD Operations:** All student models support complete create, read, update, delete operations via ModelViewSet.
2. **Nepali Calendar Support:** BS (Bikram Sambat) date fields are available for date_of_birth, admission_date, enabling Nepali calendar integration.
3. **Guardian Management:** Multi-guardian support with primary guardian designation, relationships, and contact details.
4. **Document Management:** Upload and track student documents (birth certificate, citizenship, transcripts, etc.) with verification flags.
5. **Medical Records:** Dedicated health records with blood group, height/weight, allergies, emergency contacts.
6. **Student History Audit:** Event-based history tracking (admissions, promotions, discipline, etc.) with user attribution.
7. **Promotion Tracking:** Record student transitions between classes with result tracking (promoted, demoted, repeated, graduated, transferred, dropped out).
8. **Teacher Subject Assignment:** Map teachers to subjects per academic year.
9. **Scholarship Management:** Track scholarship awards by type, amount/percentage, and academic year with active/inactive status.
10. **Advanced Filtering & Search:** Filterable fields for class, section, academic year, status, gender, type, batch, group, scholarship status. Search across admission number, names, parent names, phones, EMIS code.
11. **Paginated Responses:** All list endpoints return paginated data with `count`, `next`, `previous`, `results`.
12. **Optimized Queries:** Views use `select_related()` and `prefetch_related()` to avoid N+1 query problems.
13. **Admin Interface:** All models registered with Django admin for direct database management.

---

## Frontend

### Main Page: `frontend/src/pages/StudentsPage.tsx`

A tabbed modal-based interface for managing students.

**Features:**
- **Search & Filter:** Search by name, admission no, parent name/phone. Filter by class and active status.
- **Student List Table:** Displays serial number, admission no, full name, class, gender, father, phone, type, status with action buttons.
- **5-Tab Create/Edit Form:**
  - **Personal Info:** Identity (admission no, roll no, symbol no, EMIS code, Nepali name), dates (BS calendar integration), gender, blood group, nationality, religion, student type/batch/group/subtype, scholarship, bus holder status.
  - **Family & Guardian:** Father/mother details, guardian info, annual income.
  - **Academic:** Class & section selection (section dynamically filtered by selected class), previous school, TC number.
  - **Address:** Nepal province selector, district, municipality, ward, local address.
  - **Documents & Settings:** Photo upload, citizenship copy, birth certificate upload, active status toggle.
- **Student Detail View:** Read-only modal showing all stored student information.
- **Delete Confirmation:** Confirmation dialog before deletion.
- **Client-side Validation:** Validates required fields (admission no, first/last name, DOB BS, gender, class, academic year) and shows inline errors.

**Dependencies:** React, `NepaliDateField` component (custom), toast notifications.

---

## Admin Configuration

All models registered in `backend/apps/students/admin.py`:

| Model | Registered As | List Display |
|-------|---------------|--------------|
| AcademicYear | Admin | name, start_date, end_date, is_current |
| ClassRoom | Admin | name, order |
| Section | Admin | name, class_room |
| Student | Admin | admission_no, full_name, current_class, section, is_active |
| StudentType | Admin | name |
| StudentBatch | Admin | name |
| StudentGroup | Admin | name |
| StudentSubtype | Admin | name |
| StudentCaste | Admin | name |
| StudentHobby | Admin | name |
| GuardianRelation | Admin | name |
| GuardianGroup | Admin | name |
| Guardian | Admin | name, relation, student, phone, is_primary |
| StudentDocument | Admin | student, title, document_type, verified, uploaded_at |
| StudentMedical | Admin | student, blood_group, height, weight |
| StudentHistory | Admin | student, event_type, description, reference_date |
| StudentPromotion | Admin | student, from_class, to_class, result, promoted_date |
| TeacherSubject | Admin | teacher, subject, academic_year |
| Scholarship | Admin | student, scholarship_type, amount, percentage, academic_year, is_active |
| AdmissionApplication | Admin | application_no, first_name, last_name, applying_for_class, status, applied_date |
