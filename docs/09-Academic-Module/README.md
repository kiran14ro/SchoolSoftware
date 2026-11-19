# Volume 9: Academic Module

## Overview

The Academic Module provides the foundational infrastructure for organizing the school's instructional structure. It defines **academic years**, **classrooms/grade levels**, and **sections** — the three building blocks that virtually every other module (Student, Attendance, Examination, Fees) depends on.

This module is split across two Django apps:
- **Academic catalogs** (academic years, classes, sections, student classification categories): Lives in `backend/apps/students/models.py` because it directly relates to student enrollment cycles and population.
- **School operational structures** (routines, time slots, working days, holidays): Lives in `backend/apps/school/models.py` because these are school-wide configurations.

## Database Models

### AcademicYear

Represents a school academic/fiscal year (e.g., "2026/27").

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(20) | Unique name for the academic year (e.g., "2082/83") |
| `start_date` | DateField | Start date in AD (Gregorian calendar) |
| `start_date_bs` | CharField(20) | Start date in BS (Bikram Sambat calendar) |
| `end_date` | DateField | End date in AD |
| `end_date_bs` | CharField(20) | End date in BS |
| `is_current` | BooleanField | Indicates the currently active academic year |
| `fiscal_year` | CharField(20) | Linked fiscal year identifier |
| `created_at` | DateTimeField | Auto-set on creation |

**Special Behavior:**
- Exactly **one** academic year can be marked as `is_current=True` at a time. The `save()` method automatically deactivates any other current year before saving: `AcademicYear.objects.filter(is_current=True).exclude(pk=self.pk).update(is_current=False)`.
- **Ordering:** `['-start_date']` — most recent academic years appear first.

### ClassRoom

Represents a class/grade level in the school (e.g., "Nursery", "LKG", "UKG", "1", "2", ..., "10", "11", "12").

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(50) | Unique class name identifier |
| `order` | IntegerField | Numeric display/ordering index (default: 0). Lower = earlier/pre-school grades. |
| `created_at` | DateTimeField | Auto-set on creation |

**Ordering:** `['order', 'name']` — classes display in configured order.

### Section

A named subdivision of a classroom (e.g., "A", "B", "C" in Class 10; or "Rose", "Lotus" for lower grades).

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(20) | Section display name |
| `class_room` | ForeignKey(ClassRoom) | Parent classroom |
| `created_at` | DateTimeField | Auto-set on creation |

**Constraint:** `unique_together = ['name', 'class_room']` — a section name can only exist once per classroom. Section "A" in Class 5 and "A" in Class 10 are distinct entities.

### StudentType

Categorizes students into types.

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(80) | Unique type name (e.g., "Regular", "Private", "Scholarship") |
| `created_at` | DateTimeField | Auto-set on creation |

### StudentBatch

Groups students into batches/cohorts.

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(50) | Unique batch name (e.g., "2026 Batch") |
| `created_at` | DateTimeField | Auto-set on creation |

### StudentGroup

Groups students (e.g., "Science", "Management", "Humanities").

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(80) | Unique group name |
| `created_at` | DateTimeField | Auto-set on creation |

### StudentSubtype

Subcategorization of students within a type.

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(80) | Unique subtype name |
| `created_at` | DateTimeField | Auto-set on creation |

### StudentCaste

Reference list for caste categories.

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(80) | Unique caste name |
| `created_at` | DateTimeField | Auto-set on creation |

### StudentHobby

Reference list for hobbies/interests.

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(80) | Unique hobby name |
| `created_at` | DateTimeField | Auto-set on creation |

### GuardianRelation

Defines relationships between guardians and students.

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(80) | Unique relation name |
| `created_at` | DateTimeField | Auto-set on creation |

---

## School Foundation Models (`backend/apps/school/models.py`)

These models support the daily operational structure of the school.

### FiscalYear

Similar to AcademicYear but for financial/fiscal purposes.

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(20) | Unique fiscal year name |
| `start_date` | DateField | Start date (AD) |
| `start_date_bs` | CharField(20) | Start date (BS) |
| `end_date` | DateField | End date (AD) |
| `end_date_bs` | CharField(20) | End date (BS) |
| `is_current` | BooleanField | Current fiscal year flag |
| `created_at` | DateTimeField | Auto-set on creation |

**Special Behavior:** Same single-current enforcement as AcademicYear.

### Holiday

Calendar holiday entries.

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(100) | Holiday name |
| `date` | DateField | Holiday date (AD) |
| `date_bs` | CharField(20) | Holiday date (BS) |
| `is_optional` | BooleanField | Whether this is an optional holiday |
| `description` | TextField | Notes |
| `created_at` | DateTimeField | Auto-set on creation |

**Ordering:** `['date']`

### WorkingDay

Defines which days of the week are working days, and their hours.

| Field | Type | Description |
|-------|------|-------------|
| `day_name` | CharField(20) | Day name (e.g., "Sunday", "Monday") |
| `day_number` | IntegerField | 0=Sunday, 1=Monday, ..., 6=Saturday (unique) |
| `is_working` | BooleanField | Whether this is a working day |
| `start_time` | TimeField | Working day start time |
| `end_time` | TimeField | Working day end time |

**Ordering:** `['day_number']`

### TimeSlot

A time period within a school day for scheduling.

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(50) | Slot label (e.g., "Period 1", "Break") |
| `start_time` | TimeField | Start time |
| `end_time` | TimeField | End time |
| `is_break` | BooleanField | Break vs. class period flag |
| `order` | IntegerField | Display/sequence order (default: 0) |
| `created_at` | DateTimeField | Auto-set on creation |

**Ordering:** `['order']`

### Session

Named time sessions (e.g., "Morning Session", "Day Session").

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(50) | Session name |
| `start_time` | TimeField | Session start |
| `end_time` | TimeField | Session end |
| `is_active` | BooleanField | Currently active session |

### Routine

A timetable/class schedule entry linking class, section, day, time, subject, and teacher.

| Field | Type | Description |
|-------|------|-------------|
| `class_room` | ForeignKey('students.ClassRoom') | Target class |
| `section` | ForeignKey('students.Section') | Target section (optional) |
| `day` | CharField(3) | Day: Sun, Mon, Tue, Wed, Thu, Fri, Sat |
| `time_slot` | ForeignKey(TimeSlot) | Time slot |
| `subject` | CharField(100) | Subject name/identifier |
| `teacher` | ForeignKey(User) | Assigned teacher |
| `room` | CharField(50) | Classroom/room identifier |

**Constraint:** `unique_together = ['class_room', 'section', 'day', 'time_slot']` — prevents double-booking a time slot.

**Ordering:** `['class_room', 'section', 'day', 'time_slot__order']`

### Branch

Multi-branch/campus support for schools with multiple locations.

| Field | Type | Description |
|-------|------|-------------|
| `name` | CharField(200) | Branch name |
| `address` | CharField(500) | Branch address |
| `phone` | CharField(20) | Contact phone |
| `email` | EmailField | Email address |
| `is_main` | BooleanField | Head campus flag |
| `is_active` | BooleanField | Active state |
| `created_at` | DateTimeField | Auto-set on creation |

**Ordering:** `['name']`

---

## API Endpoints

The academic catalog endpoints are registered under the `students` app namespace.

### Base URL
```
/api/students/
```

### Academic Years
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/students/academic-years/?is_current=true` | Get the current academic year |
| POST | `/students/academic-years/` | Create academic year |
| GET | `/students/academic-years/` | List all |
| PUT/PATCH | `/students/academic-years/{id}/` | Update |
| DELETE | `/students/academic-years/{id}/` | Delete |

**Search:** `name`

**Filter:** `is_current`

### Classrooms
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/students/classrooms/` | Create classroom |
| GET | `/students/classrooms/` | List all |
| GET | `/students/classrooms/{id}/` | Retrieve |
| PUT/PATCH | `/students/classrooms/{id}/` | Update |
| DELETE | `/students/classrooms/{id}/` | Delete |

**Search:** `name`

### Sections
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/students/sections/` | Create section |
| GET | `/students/sections/` | List sections (with `select_related('class_room')` optimized query) |
| GET | `/students/sections/{id}/` | Retrieve |
| PUT/PATCH | `/students/sections/{id}/` | Update |
| DELETE | `/students/sections/{id}/` | Delete |

**Filter:** `class_room` — filter sections by classroom ID

### Student Classification Models

All classification models use the same CRUD pattern:

| Model | Endpoint | Descriptions |
|-------|----------|--------------|
| StudentType | `/students/types/` | Student type categories |
| StudentBatch | `/students/batches/` | Student batches/cohorts |
| StudentGroup | `/students/groups/` | Student groups (Science/Commerce/etc.) |
| StudentSubtype | `/students/subtypes/` | Student subtypes |
| StudentCaste | `/students/castes/` | Caste/category list |
| StudentHobby | `/students/hobbies/` | Hobby/interest list |
| GuardianRelation | `/students/guardian-relations/` | Guardian relationship types |
| GuardianGroup | `/students/guardian-groups/` | Guardian grouping |

Each supports: GET (list), POST (create), GET {id} (retrieve), PUT/PATCH (update), DELETE.

### School Foundation API (`/api/school/`)

Managed via the `schoolSetup` frontend helper for convenience:

```typescript
export const schoolSetup = {
  fiscalYears: crud<FiscalYear>('/school/fiscal-years/'),
  holidays: crud<Holiday>('/school/holidays/'),
  workingDays: crud<WorkingDay>('/school/working-days/'),
  timeSlots: crud<TimeSlot>('/school/time-slots/'),
  sessions: crud<Session>('/school/sessions/'),
  routines: (params?) => api.get<PaginatedResponse<Routine>>('/school/routines/', { params }),
};
```

| Endpoint | Methods | Description |
|----------|---------|-------------|
| `/school/fiscal-years/?is_current=true` | GET | Get current fiscal year |
| `/school/fiscal-years/` | CRUD | Fiscal year management |
| `/school/holidays/` | CRUD | Holiday management |
| `/school/working-days/` | CRUD | Working day definitions |
| `/school/time-slots/` | CRUD | Class period time slots |
| `/school/sessions/` | CRUD | School sessions (Morning/Day) |
| `/school/routines/` | GET | Class timetables (paginated) |
| `/school/branches/` | CRUD | Branch/campus management |
| `/school/profile/` | GET/PUT | School profile configuration |

---

## Key Features Implemented

1. **Academic Year Management:** Create academic years with AD and BS dates. Exactly one year can be current at a time (auto-enforced in model `save()`).
2. **Classroom Hierarchy:** Define classes in configurable numeric order for grade progression (Nursery → 12).
3. **Section Management:** Create named sections per classroom with uniqueness enforcement per classroom.
4. **Student Classification Categories:** Extensive lookup/tag system for student types, batches, groups, subtypes, castes, and hobbies — supporting diverse Nepali school categorization needs.
5. **Nepali Calendar Integration:** All date fields have parallel BS (Bikram Sambat) text fields for Nepali date support.
6. **Routine/Timetable:** Full class timetable model with teacher and room assignments, preventing double-booking via database constraints.
7. **School Setup Page:** `frontend/src/pages/SchoolSetupPage.tsx` provides UI for managing school profile, fiscal years, holidays, working days, time slots, sessions, routines, and branches.
8. **Branch/Campus Management:** Support for multi-branch school networks with main branch flagging.
9. **Working Days & Time Slots:** Flexible configuration of which days are working days, and time slots for periods/breaks.
10. **Django Admin:** All models registered with list display, search fields, list filters, and ordering.

---

## Serializers

### AcademicYearSerializer
```python
class AcademicYearSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicYear
        fields = '__all__'
```

### ClassRoomSerializer
```python
class ClassRoomSerializer(serializers.ModelSerializer):
    class Meta:
        model = ClassRoom
        fields = '__all__'
```

### SectionSerializer
```python
class SectionSerializer(serializers.ModelSerializer):
    class_room_name = serializers.CharField(source='class_room.name', read_only=True)
    class Meta:
        model = Section
        fields = '__all__'
```

## Admin Configuration

All models registered in `backend/apps/students/admin.py`:

| Model | Admin List Display | List Filters |
|-------|--------------------|-------------|
| AcademicYear | name, start_date, end_date, is_current | is_current |
| ClassRoom | name, order | — (ordering by order) |
| Section | name, class_room | — |
| StudentType | name | — |
| StudentBatch | name | — |
| StudentGroup | name | — |
| StudentSubtype | name | — |
| StudentCaste | name | — |
| StudentHobby | name | — |
| GuardianRelation | name | — |
| GuardianGroup | name | — |

School models registered in `backend/apps/school/admin.py`: SchoolProfile, FiscalYear, Holiday, WorkingDay, TimeSlot, Session, Routine, Branch.

---

## Frontend Integration

### TypeScript Interfaces

```typescript
export interface AcademicYear {
  id: number; name: string; start_date: string; start_date_bs: string;
  end_date: string; end_date_bs: string; is_current: boolean; fiscal_year: string;
}

export interface ClassRoom {
  id: number; name: string; order: number;
}

export interface Section {
  id: number; name: string; class_room: number; class_room_name: string;
}

// Student classification categories
export interface StudentType { id: number; name: string; }
export interface StudentBatch { id: number; name: string; }
export interface StudentGroup { id: number; name: string; }
export interface StudentSubtype { id: number; name: string; }
export interface StudentCaste { id: number; name: string; }
export interface StudentHobby { id: number; name: string; }
export interface GuardianRelation { id: number; name: string; }
export interface GuardianGroup {
  id: number; name: string; remarks: string;
}
```

### API Helpers

```typescript
export const academicYears = {
  list: () => api.get<PaginatedResponse<AcademicYear>>('/students/academic-years/'),
  current: () => api.get<AcademicYear>('/students/academic-years/?is_current=true'),
};

export const classrooms = {
  list: () => api.get<PaginatedResponse<ClassRoom>>('/students/classrooms/'),
};

export const sections = {
  list: (params?) => api.get<PaginatedResponse<Section>>('/students/sections/', { params }),
};

// Student classification APIs (all CRUD pattern)
export const studentTypes = crud<StudentType>('/students/types/');
export const studentBatches = crud<StudentBatch>('/students/batches/');
export const studentGroups = crud<StudentGroup>('/students/groups/');
export const studentSubtypes = crud<StudentSubtype>('/students/subtypes/');
export const studentCastes = crud<StudentCaste>('/students/castes/');
export const studentHobbies = crud<StudentHobby>('/students/hobbies/');
export const guardianRelations = crud<GuardianRelation>('/students/guardian-relations/');
export const guardianGroups = crud<GuardianGroup>('/students/guardian-groups/');
```

### Usage in Student & Admission Forms

The academic module data is fetched on page load and used for form dropdowns throughout the system. In `StudentsPage.tsx`:

```typescript
useEffect(() => {
  load();
  classrooms.list().then(r => setClassRooms(r.data.results || []));
  academicYears.list().then(r => {
    setYears(r.data.results || []);
    const current = r.data.results?.find((y: AcademicYear) => y.is_current);
    if (current) setForm(f => ({ ...f, academic_year: current.id }));
  });
  sectionsApi.list().then(r => setAllSections(r.data.results || []));
  studentTypes.list().then(r => setTypes(r.data.results || []));
  // ... other classification models
}, []);
```

Sections are dynamically filtered when a specific class is selected in the student form:
```typescript
const filteredSections = allSections.filter(s => s.class_room === form.current_class);
```
