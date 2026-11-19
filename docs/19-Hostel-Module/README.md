# Volume 19: Hostel Module

## Overview

The Hostel module manages on-campus accommodation including buildings, rooms, beds, student allocations, food menus, and hostel attendance. It is fully implemented on the backend with DRF ViewSets and on the frontend with a multi-tab interface.

**Backend app:** `backend/apps/hostel/`
**Frontend page:** `frontend/src/pages/HostelPage.tsx`
**API prefix:** `/api/hostel/`

---

## Data Model

### HostelBuilding (`hostel_buildings`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | Auto | PK |
| `name` | CharField(100) | |
| `code` | CharField(20) | `unique=True` |
| `address` | CharField(200) | `blank=True` |
| `type` | CharField(10) | Choices: `Boys`, `Girls`, `Co-ed` |
| `floored` | IntegerField | default `1` |
| `warden_name` | CharField(100) | `blank=True` |
| `warden_phone` | CharField(20) | `blank=True` |
| `is_active` | BooleanField | default `True` |
| `created_at` | DateTimeField | `auto_now_add=True` |

Ordered by `name`.

### HostelRoom (`hostel_rooms`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | Auto | PK |
| `building` | FK → HostelBuilding | `CASCADE`, `related_name='rooms'` |
| `room_no` | CharField(20) | |
| `floor` | IntegerField | default `1` |
| `capacity` | IntegerField | default `2` |
| `current_occupants` | IntegerField | default `0` |
| `rent_per_bed` | DecimalField(8,2) | default `0` |
| `room_type` | CharField(20) | Choices: `Single`, `Shared`, `Dormitory`; default `Shared` |
| `has_attached_bathroom` | BooleanField | default `False` |
| `is_active` | BooleanField | default `True` |
| `created_at` | DateTimeField | `auto_now_add=True` |

Ordered by `building`, `room_no`. `unique_together = ['building', 'room_no']`.

### HostelBed (`hostel_beds`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | Auto | PK |
| `room` | FK → HostelRoom | `CASCADE`, `related_name='beds'` |
| `bed_no` | CharField(20) | |
| `is_occupied` | BooleanField | default `False` |

Ordered by `room`, `bed_no`. `unique_together = ['room', 'bed_no']`.

### HostelAllocation (`hostel_allocations`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | Auto | PK |
| `student` | FK → `students.Student` | `CASCADE`, `related_name='hostel_allocations'` |
| `bed` | FK → HostelBed | `CASCADE`, `related_name='allocations'` |
| `room` | FK → HostelRoom | `CASCADE`, `related_name='allocations'` |
| `building` | FK → HostelBuilding | `CASCADE`, `related_name='allocations'` |
| `academic_year` | FK → `students.AcademicYear` | `CASCADE` |
| `start_date` | DateField | |
| `start_date_bs` | CharField(20) | `blank=True` |
| `end_date` | DateField | `null=True`, `blank=True` |
| `end_date_bs` | CharField(20) | `blank=True` |
| `rent_amount` | DecimalField(8,2) | default `0` |
| `deposit_amount` | DecimalField(8,2) | default `0` |
| `is_active` | BooleanField | default `True` |
| `remarks` | TextField | `blank=True` |
| `created_at` | DateTimeField | `auto_now_add=True` |

Ordered by `-start_date`.

### HostelFoodMenu (`hostel_food_menus`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | Auto | PK |
| `day_of_week` | CharField(15) | Choices: Sunday-Saturday |
| `meal_type` | CharField(15) | Choices: Breakfast, Lunch, Dinner, Snacks |
| `menu_item` | CharField(200) | |

`unique_together = ['day_of_week', 'meal_type']`.

### HostelAttendance (`hostel_attendances`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | Auto | PK |
| `student` | FK → `students.Student` | `CASCADE`, `related_name='hostel_attendances'` |
| `date` | DateField | |
| `date_bs` | CharField(20) | `blank=True` |
| `status` | CharField(10) | Choices: `Present`, `Absent`, `Leave`, `Outing`; default `Present` |
| `in_time` | TimeField | `null=True`, `blank=True` |
| `out_time` | TimeField | `null=True`, `blank=True` |
| `remarks` | CharField(200) | `blank=True` |

Ordered by `-start_date` (via HostelAllocation Meta, attendance inherits no explicit ordering). `unique_together = ['student', 'date']`.

---

## Backend Views & Serializers

**Views (`views.py`):**

All viewsets use `IsAuthenticated`.

Querysets:
- `HostelRoomViewSet`: `select_related('building')`
- `HostelBedViewSet`: `select_related('room')`
- `HostelAllocationViewSet`: `select_related('student', 'bed', 'room', 'building', 'academic_year')`
- `HostelAttendanceViewSet`: `select_related('student')`

**Serializers (`serializers.py`):**

| Serializer | Model | Read-only fields |
|------------|-------|------------------|
| `HostelBuildingSerializer` | HostelBuilding | `created_at` |
| `HostelRoomSerializer` | HostelRoom | `created_at` |
| `HostelBedSerializer` | HostelBed | — |
| `HostelAllocationSerializer` | HostelAllocation | `created_at` |
| `HostelFoodMenuSerializer` | HostelFoodMenu | — |
| `HostelAttendanceSerializer` | HostelAttendance | — |

---

## API Endpoints

Registered via DRF `DefaultRouter` in `urls.py`.

| Method | Endpoint | ViewSet |
|--------|----------|---------|
| GET/POST | `/api/hostel/buildings/` | HostelBuildingViewSet |
| GET/PUT/PATCH/DELETE | `/api/hostel/buildings/{id}/` | HostelBuildingViewSet |
| GET/POST | `/api/hostel/rooms/` | HostelRoomViewSet |
| GET/PUT/PATCH/DELETE | `/api/hostel/rooms/{id}/` | HostelRoomViewSet |
| GET/POST | `/api/hostel/beds/` | HostelBedViewSet |
| GET/PUT/PATCH/DELETE | `/api/hostel/beds/{id}/` | HostelBedViewSet |
| GET/POST | `/api/hostel/allocations/` | HostelAllocationViewSet |
| GET/PUT/PATCH/DELETE | `/api/hostel/allocations/{id}/` | HostelAllocationViewSet |
| GET/POST | `/api/hostel/food-menus/` | HostelFoodMenuViewSet |
| GET/PUT/PATCH/DELETE | `/api/hostel/food-menus/{id}/` | HostelFoodMenuViewSet |
| GET/POST | `/api/hostel/attendances/` | HostelAttendanceViewSet |
| GET/PUT/PATCH/DELETE | `/api/hostel/attendances/{id}/` | HostelAttendanceViewSet |

---

## Frontend — HostelPage

**File:** `frontend/src/pages/HostelPage.tsx`

Six tabs managed by a numeric `tab` state (0-5):
```
0: Buildings
1: Rooms
2: Beds
3: Allocations
4: Food Menu
5: Attendance
```

**State:** Each tab has its own loading, list, form visibility, and form state. A shared `deleteId` / `showDelete` state handles deletions across all tabs.

**Data loading:** Each tab uses an independent `useEffect` to load its data. Allocations and Attendance also load the student list for dropdowns.

**Tabs & Tables:**

- **Buildings:** Name, Code, Address, Type badge, Floors, Warden, Warden Phone, Status badge, Actions
- **Rooms:** Building, Room No, Floor, Capacity, Occupants, Occupancy progress bar (visual width calculated from `current_occupants / capacity`), Rent/Bed, Type badge, Attached Bath badge, Status, Actions
- **Beds:** Room, Bed No, Occupied/Vacant badge, Actions
- **Allocations:** Student, Building, Room, Bed, Start Date, End Date, Rent, Deposit, Status, Actions
- **Food Menu:** Day of Week, Meal Type badge, Menu Item, Actions
- **Attendance:** Date, Student, Status badge (Present/Absent/Late with color mapping), In Time, Out Time, Remarks, Actions

**Forms (per-tab modals):**

- **Building:** Name (required), Code (required), Address, Type (select: Boys/Girls/Co-ed), Floors, Warden Name, Warden Phone, Active checkbox
- **Room:** Building (select), Room No (required), Floor, Capacity, Rent per Bed, Room Type (select: Dormitory/Single/Double/Triple/VIP — note: extra options like `Double`, `Triple`, `VIP` exist in frontend but not in backend model choices), Attached Bathroom, Active
- **Bed:** Room (select), Bed No (required)
- **Allocation:** Student (select), Bed (select, filtered to unoccupied or current), Academic Year (text input — not a FK select), Start Date (Nepali), End Date (Nepali), Rent Amount, Deposit Amount, Remarks, Active
- **Food Menu:** Day of Week (select), Meal Type (select), Menu Item (required)
- **Attendance:** Student (select), Date (Nepali), Status (select: Present/Absent/Late — frontend offers `Late` but backend model has `Leave` and `Outing`), In Time, Out Time, Remarks

**Room type mismatch:** Frontend offers `Dormitory`, `Single`, `Double`, `Triple`, `VIP` but backend only has `Single`, `Shared`, `Dormitory`.

**Delete:** Confirmation modal with "Delete Buildings?" etc. tab name in heading.

---

## Implementation Notes

- **Bed occupancy filtering:** The allocation form filters the bed dropdown to show only unoccupied beds, or the currently allocated bed if editing.
- **Occupancy visualization:** Rooms display a progress bar showing `current_occupants / capacity` percentage.
- **Frontend-only status options:** The attendance status options and room type options in the frontend don't match backend model choices — alignment is needed.
- **No bulk allocation:** Allocations are created one student at a time via the modal form.
- **No room/bed auto-generation:** Rooms and beds must be created manually; there is no logic to auto-generate beds from room capacity.
