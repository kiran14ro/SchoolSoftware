# Volume 17: Library Module

## Overview

The Library module manages book catalogs, publisher and author references, and book issue/return transactions for both students and employees. It is fully implemented backend-to-frontend.

**Backend app:** `backend/apps/library/`
**Frontend page:** `frontend/src/pages/LibraryPage.tsx`
**API prefix:** `/api/library/`

---

## Data Model

### Publisher (`publishers`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | Auto | PK |
| `name` | CharField(200) | `unique=True` |
| `address` | CharField(200) | `blank=True` |
| `phone` | CharField(20) | `blank=True` |
| `created_at` | DateTimeField | `auto_now_add=True` |

Ordered by `name`.

### Author (`authors`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | Auto | PK |
| `name` | CharField(200) | |
| `email` | EmailField | `blank=True` |
| `phone` | CharField(20) | `blank=True` |
| `created_at` | DateTimeField | `auto_now_add=True` |

Ordered by `name`.

### Book (`books`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | Auto | PK |
| `title` | CharField(300) | |
| `isbn` | CharField(20) | `unique=True`, `blank=True` |
| `code` | CharField(30) | `unique=True`, library shelf code |
| `author` | FK → Author | `SET_NULL`, `null=True`, `blank=True`, `related_name='books'` |
| `publisher` | FK → Publisher | `SET_NULL`, `null=True`, `blank=True`, `related_name='books'` |
| `category` | CharField(100) | `blank=True`, free-text category |
| `edition` | CharField(50) | `blank=True` |
| `publication_year` | CharField(10) | `blank=True` |
| `total_copies` | IntegerField | default `1` |
| `available_copies` | IntegerField | default `1` |
| `rack_no` | CharField(20) | `blank=True` |
| `price` | DecimalField(10,2) | default `0` |
| `description` | TextField | `blank=True` |
| `is_active` | BooleanField | default `True` |
| `created_at` | DateTimeField | `auto_now_add=True` |

Ordered by `title`.

### BookIssueReturn (`book_issues`)

| Field | Type | Notes |
|-------|------|-------|
| `id` | Auto | PK |
| `book` | FK → Book | `CASCADE`, `related_name='issues'` |
| `student` | FK → `students.Student` | `SET_NULL`, `null=True`, `blank=True`, `related_name='library_issues'` |
| `employee` | FK → `hr.Employee` | `SET_NULL`, `null=True`, `blank=True`, `related_name='library_issues'` |
| `issue_date` | DateField | |
| `issue_date_bs` | CharField(20) | `blank=True` |
| `due_date` | DateField | |
| `due_date_bs` | CharField(20) | `blank=True` |
| `return_date` | DateField | `null=True`, `blank=True` |
| `return_date_bs` | CharField(20) | `blank=True` |
| `status` | CharField(10) | Choices: `Issued`, `Returned`, `Overdue`, `Lost`; default `Issued` |
| `fine_amount` | DecimalField(8,2) | default `0` |
| `fine_paid` | BooleanField | default `False` |
| `remarks` | TextField | `blank=True` |
| `issued_by` | FK → User | `SET_NULL`, `null=True`, `blank=True`, `related_name='issued_books'` |
| `created_at` | DateTimeField | `auto_now_add=True` |
| `updated_at` | DateTimeField | `auto_now=True` |

Ordered by `-issue_date`. Cross-app foreign keys to `students.Student` and `hr.Employee`.

---

## Backend Views & Serializers

**Views (`views.py`):**

All viewsets use `IsAuthenticated`. `BookViewSet` switches serializer on `list` action (`BookListSerializer`) vs detail (`BookDetailSerializer`).

Querysets:
- `Book`: `select_related('author', 'publisher')`
- `BookIssueReturn`: `select_related('book', 'student', 'employee', 'issued_by')`

**Serializers (`serializers.py`):**

| Serializer | Model | Fields | Notes |
|------------|-------|--------|-------|
| `PublisherSerializer` | Publisher | `__all__` | |
| `AuthorSerializer` | Author | `__all__` | |
| `BookListSerializer` | Book | `id, title, isbn, code, author_name, publisher_name, category, total_copies, available_copies, is_active` | Computed names from FKs |
| `BookDetailSerializer` | Book | `__all__` | `read_only_fields = created_at` |
| `BookIssueReturnSerializer` | BookIssueReturn | `__all__` | `book_title` computed; `borrower_name` via `get_borrower_name()` method; `read_only_fields = created_at, updated_at` |

`borrower_name` logic:
```py
def get_borrower_name(self, obj):
    if obj.student:
        return str(obj.student)
    if obj.employee:
        return obj.employee.full_name
    return ''
```

---

## API Endpoints

Registered via DRF `DefaultRouter` in `urls.py`.

| Method | Endpoint | ViewSet | Action |
|--------|----------|---------|--------|
| GET | `/api/library/publishers/` | PublisherViewSet | list |
| POST | `/api/library/publishers/` | PublisherViewSet | create |
| GET/PUT/PATCH/DELETE | `/api/library/publishers/{id}/` | PublisherViewSet | standard |
| GET | `/api/library/authors/` | AuthorViewSet | list |
| POST | `/api/library/authors/` | AuthorViewSet | create |
| GET/PUT/PATCH/DELETE | `/api/library/authors/{id}/` | AuthorViewSet | standard |
| GET | `/api/library/books/` | BookViewSet | list (BookListSerializer) |
| POST | `/api/library/books/` | BookViewSet | create |
| GET/PUT/PATCH/DELETE | `/api/library/books/{id}/` | BookViewSet | standard (BookDetailSerializer) |
| GET | `/api/library/book-issues/` | BookIssueReturnViewSet | list |
| POST | `/api/library/book-issues/` | BookIssueReturnViewSet | create |
| GET/PUT/PATCH/DELETE | `/api/library/book-issues/{id}/` | BookIssueReturnViewSet | standard |
| POST | `/api/library/book-issues/{id}/return/` | *(not in views.py)* | **frontend calls this but the viewset does not define it** |

**Important:** The frontend calls `POST /api/library/book-issues/{id}/return/` for returning books, but `BookIssueReturnViewSet` does not define a `return` action. This endpoint does not exist in the current backend code and will return 404.

---

## Frontend — LibraryPage

**File:** `frontend/src/pages/LibraryPage.tsx`

Four tabs: `publishers`, `authors`, `books`, `bookIssues`.

**Data loading:**
- `Promise.all` loads publishers, authors, books, issues, active students (for borrower selects), and employees (for borrower selects)

**Tabs & Tables:**

- **Publishers:** Name, Address, Phone, Edit/Delete
- **Authors:** Name, Email, Phone, Edit/Delete
- **Books:** ISBN, Code, Title, Author (`author_name`), Publisher (`publisher_name`), Category badge, Total Copies, Available Copies (red if 0), Rack No, Price, Edit/Delete
- **Book Issuance:** Book (`book_title`), Issued To (`student_name` or `employee_name`), Issue Date, Due Date, Return Date, Status badge (`returned`/`overdue`/`issued`), Fine, Actions (Edit, Return, Delete)

**Book Return Flow:**
1. Click "Return" on an active issue
2. Opens modal to input fine amount
3. Calls `POST /api/library/book-issues/{id}/return/` with `{ fine_amount }`
4. Refreshes issues list

**Forms:**
- Publisher: Name, Address, Phone
- Author: Name, Email, Phone
- Book: Title, ISBN, Code, Author (select), Publisher (select), Category, Edition, Publication Year, Rack No, Total Copies, Available Copies, Price, Description, Active checkbox
- Book Issue: Book (select, filtered to active), Student (select, mutually exclusive with Employee), Employee (select, mutually exclusive), Issue Date (Nepali), Due Date (Nepali)

---

## Implementation Notes

- **Borrower polymorphism:** A book issue can be assigned to either a student or an employee. The frontend enforces mutual exclusion by clearing the other field when one is selected.
- **Return endpoint gap:** The frontend expects a custom `return` action on the ViewSet that doesn't exist. The backend would need:
  ```py
  @action(detail=True, methods=['post'])
  def return(self, request, pk=None):
      ...
  ```
- **No overdue automation:** The `Overdue` status choice exists but there is no scheduled task or view logic to automatically mark overdue issues.
- **No barcode scanning:** The `barcode` field is absent on Book; the `code` field serves as the library code but no scanning UI is implemented.
