# Volume 5: Django Backend

## Overview

SchoolSoftware ERP is built on **Django 5.x** with **Django REST Framework (DRF)** as the API layer. The backend follows a modular app-based architecture where each business domain is isolated into its own Django app under `backend/apps/`. This document covers the project configuration, app architecture, view/serializer patterns, URL routing, middleware, REST framework configuration, Celery setup, and management commands.

---

## Project Structure

```
backend/
├── config/
│   ├── __init__.py          # Celery app exposure
│   ├── settings.py          # Django settings
│   ├── urls.py              # Root URL configuration
│   ├── wsgi.py              # WSGI entry point
│   └── celery.py            # Celery application
├── apps/
│   ├── accounts/            # Authentication, RBAC, user management
│   ├── students/            # Student profiles, guardians, admissions
│   ├── fees/                # Fee structure, invoices, refunds
│   ├── payments/            # Payment recording
│   ├── accounting/          # Chart of accounts, vouchers, ledger
│   ├── hr/                  # Employees, salary, leave management
│   ├── inventory/           # Stock management
│   ├── library/             # Library book management
│   ├── transport/           # Vehicle/routing management
│   ├── hostel/              # Hostel/room management
│   ├── attendance/          # Student & employee attendance
│   ├── examination/         # Exams, marks, progress cards
│   ├── reports/             # Aggregated analytics endpoints
│   ├── school/              # School profile, working days
│   ├── notification/        # SMS, email, templates
│   ├── certificates/        # Certificate generation
│   ├── audit_log/           # Audit trail & login history
│   ├── portal/              # Student/parent portal endpoints
│   └── backup_restore/      # Database backup/restore
├── manage.py
├── requirements.txt
├── .env
└── venv/
```

---

## Root Configuration

### manage.py

Located at `backend/manage.py`, this is the standard Django CLI entry point. It sets `DJANGO_SETTINGS_MODULE = 'config.settings'` and delegates to `execute_from_command_line(sys.argv)`.

### WSGI (config/wsgi.py)

Standard WSGI configuration for production deployment:

```python
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
application = get_wsgi_application()
```

### ASGI

No `asgi.py` file exists in this project currently; deployments use WSGI (Gunicorn).

---

## Settings Breakdown (config/settings.py)

### Security & Environment

| Setting | Value | Notes |
|---------|-------|-------|
| `SECRET_KEY` | `django-insecure-...` | Hardcoded for development; must be changed via environment in production |
| `DEBUG` | `True` | Development mode |
| `ALLOWED_HOSTS` | `['*']` | Open for development |

A `.env` file exists at the project root with `python-decouple`-style variables, but **settings.py currently hardcodes values** rather than reading from `decouple.config()`. The `.env` file contains placeholders for `SECRET_KEY`, `DATABASE_URL`, `REDIS_URL`, and JWT lifetimes.

### Installed Apps (INSTALLED_APPS)

The project registers **21 Django apps**:

- **Core**: `django.contrib.admin`, `django.contrib.auth`, `django.contrib.contenttypes`, `django.contrib.sessions`, `django.contrib.messages`, `django.contrib.staticfiles`
- **API/REST**: `rest_framework`, `rest_framework_simplejwt`
- **Middleware/Filtering**: `corsheaders`, `django_filters`
- **Business Apps**: `apps.accounts`, `apps.students`, `apps.fees`, `apps.payments`, `apps.reports`, `apps.school`, `apps.attendance`, `apps.examination`, `apps.accounting`, `apps.hr`, `apps.inventory`, `apps.library`, `apps.transport`, `apps.hostel`, `apps.notification`, `apps.certificates`, `apps.audit_log`, `apps.portal`, `apps.backup_restore`

### Middleware Stack

```python
MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',             # 1. CORS (before security)
    'django.middleware.security.SecurityMiddleware',      # 2. HTTPS redirect, HSTS
    'django.contrib.sessions.middleware.SessionMiddleware', # 3. Session support
    'django.middleware.common.CommonMiddleware',          # 4. URL normalization
    'django.middleware.csrf.CsrfViewMiddleware',          # 5. CSRF protection
    'django.contrib.auth.middleware.AuthenticationMiddleware', # 6. Auth user injection
    'django.contrib.messages.middleware.MessageMiddleware',    # 7. Flash messages
    'django.middleware.clickjacking.XFrameOptionsMiddleware',  # 8. Clickjacking protection
]
```

The `CorsMiddleware` is intentionally placed first to ensure CORS headers are added before any other middleware processing.

### Database

PostgreSQL is the sole database:

```python
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': 'schoolsoftware',
        'USER': 'postgres',
        'PASSWORD': 'postgres',
        'HOST': 'localhost',
        'PORT': '5432',
    }
}
```

- Database name: `schoolsoftware`
- Default credentials: `postgres / postgres` (local development)

### Custom User Model

```python
AUTH_USER_MODEL = 'accounts.User'
```

The project uses a custom user model extending `AbstractUser` rather than Django's default.

### Templates

Minimal template configuration (primarily for Django Admin and error pages):

```python
TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]
```

### Static & Media Files

| Setting | Path |
|---------|------|
| `STATIC_URL` | `static/` |
| `STATIC_ROOT` | `BASE_DIR / 'staticfiles'` (for `collectstatic`) |
| `MEDIA_URL` | `media/` |
| `MEDIA_ROOT` | `BASE_DIR / 'media'` |

In DEBUG mode, media files are served directly via `static()` helper.

### Cache

Redis-backed caching via `django-redis`:

```python
CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.redis.RedisCache',
        'LOCATION': 'redis://localhost:6379/1',
    }
}
```

Uses database index `1` on Redis (separate from Celery which uses index `0`).

---

## REST Framework Configuration (DRF)

Global DRF settings in `settings.py`:

```python
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
    'DEFAULT_FILTER_BACKENDS': (
        'django_filters.rest_framework.DjangoFilterBackend',
        'rest_framework.filters.SearchFilter',
        'rest_framework.filters.OrderingFilter',
    ),
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 20,
}
```

### Key Behaviors

- **Authentication**: JWT-only via `rest_framework_simplejwt`
- **Default Permission**: `IsAuthenticated` — every endpoint requires authentication unless explicitly overridden
- **Filtering**: Three filter backends enabled globally:
  - `DjangoFilterBackend` for exact-match field filtering
  - `SearchFilter` for `search_fields` pattern
  - `OrderingFilter` for `ordering_fields` pattern
- **Pagination**: `PageNumberPagination` with 20 items per page globally

### Override Pattern

Individual viewsets and views override these defaults as needed. For example:

- `LoginView` uses `permissions.AllowAny`
- `RegisterView` uses `permissions.AllowAny`
- `AuditLogViewSet` uses `[IsAuthenticated, IsAdminUser]`
- Portal views explicitly check `request.user.role`

---

## Celery Configuration

### config/celery.py

```python
from celery import Celery
import os

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')

app = Celery('schoolsoftware')
app.config_from_object('django.conf:settings', namespace='CELERY')
app.autodiscover_tasks()
```

### config/__init__.py

Exposes the Celery app so Django can discover it:

```python
from .celery import app as celery_app
__all__ = ('celery_app',)
```

### Celery Settings (from settings.py)

| Setting | Value |
|---------|-------|
| `CELERY_BROKER_URL` | `redis://localhost:6379/0` |
| `CELERY_RESULT_BACKEND` | `redis://localhost:6379/0` |
| `CELERY_ACCEPT_CONTENT` | `['json']` |
| `CELERY_TASK_SERIALIZER` | `json` |
| `CELERY_RESULT_SERIALIZER` | `json` |

Redis database `0` is used for Celery; database `1` is reserved for Django cache. The project also installs `django-celery-beat` for periodic task scheduling.

### Task Discovery

`app.autodiscover_tasks()` scans all installed Django apps for `tasks.py` modules. Each app may define its own async tasks (e.g., fee reminder SMS, report generation, backup jobs).

---

## URL Routing (config/urls.py)

All URLs are declared in `config/urls.py` with a top-level `api_root` view:

```python
def api_root(request):
    return JsonResponse({
        'message': 'SchoolSoftware ERP API',
        'version': '1.0.0',
        'endpoints': { ... },
        'frontend': 'http://localhost:3000',
    })
```

### URL Map

| Prefix | App | Namespace |
|--------|-----|-----------|
| `/admin/` | Django Admin | — |
| `/api/auth/` | `apps.accounts` | `accounts` |
| `/api/students/` | `apps.students` | `students` |
| `/api/fees/` | `apps.fees` | `fees` |
| `/api/payments/` | `apps.payments` | `payments` |
| `/api/reports/` | `apps.reports` | `reports` |
| `/api/school/` | `apps.school` | — |
| `/api/attendance/` | `apps.attendance` | — |
| `/api/examination/` | `apps.examination` | — |
| `/api/accounting/` | `apps.accounting` | — |
| `/api/hr/` | `apps.hr` | — |
| `/api/inventory/` | `apps.inventory` | — |
| `/api/library/` | `apps.library` | — |
| `/api/transport/` | `apps.transport` | — |
| `/api/hostel/` | `apps.hostel` | — |
| `/api/notification/` | `apps.notification` | — |
| `/api/certificates/` | `apps.certificates` | — |
| `/api/audit/` | `apps.audit_log` | — |
| `/api/portal/` | `apps.portal` | — |
| `/api/backup/` | `apps.backup_restore` | — |

Media files are served in DEBUG mode via `static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)`.

---

## App Architecture & Patterns

### Standard App Layout

Every app follows [Django conventions](https://docs.djangoproject.com/en/stable/releases/3.2/#app-naming-and-startapp-template-refactor) with code-based structure. The critical pattern is **no app templates directory** — this is a pure JSON API backend.

Each app typically contains:

- `models.py` — Django ORM models
- `views.py` (or rarely multiple view modules) — DRF viewsets/views
- `serializers.py` — DRF serializers
- `urls.py` — App router configuration
- `admin.py` — Django Admin registrations
- `management/commands/` — Custom management commands (appearing in `accounts` only)

### View Patterns

The codebase uses three primary view patterns:

#### 1. ViewSet (most common)

Used for standard CRUD resources. Extends `viewsets.ModelViewSet` or `viewsets.ReadOnlyModelViewSet`.

Example (`apps/students/views.py`):

```python
class StudentViewSet(viewsets.ModelViewSet):
    queryset = Student.objects.select_related(...).prefetch_related(...).all()
    serializer_class = StudentSerializer
    filterset_fields = ['current_class', 'section', ...]
    search_fields = ['admission_no', 'first_name', ...]
    ordering_fields = ['admission_no', 'created_at', ...]
```

**Key conventions:**
- Optimized querysets use `select_related` and `prefetch_related` for N+1 prevention
- `filterset_fields` enables `?field=value` filtering via `django-filter`
- `search_fields` enables `?search=` keyword search via DRF `SearchFilter`
- `ordering_fields` enables `?ordering=` sorting via DRF `OrderingFilter`
- `get_serializer_class()` differentiates list/detail/create serializers when needed

#### 2. APIView (typed actions, reports)

Used for custom endpoints and report aggregations.

Example (`apps/accounting/views.py`):

```python
class TrialBalanceView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        fiscal_year_id = request.query_params.get('fiscal_year')
        # ... heavy aggregation logic
        return Response({...})
```

Example (`apps/accounts/views.py`):

```python
class LoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        # Manual authentication + token generation
```

#### 3. @api_view (functional style, portal)

Used in `apps/portal/views.py` for simpler endpoints:

```python
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def portal_profile(request):
    ...
```

Portals use `get_student_for_user()` helper to resolve the student record based on `request.user.role` (STUDENT or PARENT).

### Serializer Patterns

The codebase uses four serializer patterns:

#### 1. ModelSerializer (standard)

```python
class AcademicYearSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicYear
        fields = '__all__'
```

Fields are often explicitly listed to control `read_only_fields`.

#### 2. ModelSerializer with `source` fields

Extends models with read-only computed/related fields:

```python
class StudentSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    class_room_name = serializers.CharField(source='current_class.name', read_only=True)
    ...
```

`source` points to a model attribute or dotted relationship path.

#### 3. List vs Detail serializers

Separate serializers for list (lighter) and detail (richer) outputs:

```python
class StudentListSerializer(serializers.ModelSerializer):
    class Meta:
        model = Student
        fields = ['id', 'admission_no', 'full_name', ...]

class StudentDetailSerializer(serializers.ModelSerializer):
    guardians = GuardianSerializer(many=True, read_only=True)
    documents = StudentDocumentSerializer(many=True, read_only=True)
    class Meta:
        model = Student
        fields = '__all__'
```

`get_serializer_class()` on the ViewSet routes actions to the correct serializer.

#### 4. Nested write serializers (with custom create/update)

Used in complex resources with child items (Vouchers, Invoices):

```python
class VoucherWriteSerializer(serializers.ModelSerializer):
    items = VoucherItemSerializer(many=True)

    @transaction.atomic
    def create(self, validated_data):
        items_data = validated_data.pop('items')
        voucher = Voucher.objects.create(**validated_data)
        for item_data in items_data:
            VoucherItem.objects.create(voucher=voucher, **item_data)
        return voucher
```

The `@transaction.atomic` decorator ensures atomicity of parent + child creation.

#### 5. Plain Serializer (non-model)

```python
class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True)

class GenerateInvoiceSerializer(serializers.Serializer):
    student_ids = serializers.ListField(...)
    ...
```

Used for form-like validation without model binding.

---

## URL Routing Patterns

All apps use `DefaultRouter` with `include(router.urls)`:

```python
router = DefaultRouter()
router.register('academic-years', views.AcademicYearViewSet)
...
urlpatterns = [
    path('', include(router.urls)),
]
```

**Conventions:**
- Resources use **kebab-case** in URLs (e.g., `academic-years`, `teacher-subjects`)
- Singular nouns for endpoints that return a single resource (e.g., `trial-balance/`, `balance-sheet/`)
- Some apps use URL aliases for frontend compatibility (see `apps/accounting/urls.py` which provides `accounts/`, `ledger/`, `bank-reconciliation/` alongside the router URLs)

---

## Management Commands

### Accounts: `seed_data`

Located at `apps/accounts/management/commands/seed_data.py`.

Invoked via:

```bash
python manage.py seed_data
```

Seeds the following initial data in transaction batches:

1. **Admin User** — creates `admin / admin123` superuser if missing
2. **Chart of Accounts** — 48 hierarchical accounts (Assets, Liabilities, Income, Expenses, Equity) with parent-child relationships
3. **Permissions** — 28 CRUD permissions across modules (students, fees, payments, accounts, hr, reports, settings, backup, audit)
4. **Roles** — Three system roles with seeded permissions:
   - `Admin` — all permissions
   - `Accountant` — fees, payments, accounts, reports
   - `Teacher` — students.view, reports.view
5. **Working Days** — 7 day entries (Sun-Sat) with Nepal school timings (Sat half-day, Sun off)
6. **School Profile** — Default `My School` record
7. **Sample Users** — 8 demo users across all roles

The command uses `get_or_create` extensively and guards against re-seeding via `AccountSeed` tracker and `User.objects.filter(username=...)` checks.

---

## Requirements & Dependencies (requirements.txt)

```
django>=5.0,<6.0
djangorestframework>=3.15
djangorestframework-simplejwt>=5.3
django-cors-headers>=4.3
django-filter>=24.0
psycopg2-binary>=2.9
django-redis>=5.4
redis>=5.0
celery>=5.3
django-celery-beat>=2.5
weasyprint>=61
openpyxl>=3.1
python-decouple>=3.8
gunicorn>=21.2
```

### Key Libraries

| Package | Purpose |
|---------|---------|
| `django` | Core web framework |
| `djangorestframework` | REST API toolkit |
| `djangorestframework-simplejwt` | JWT authentication |
| `django-cors-headers` | Cross-origin resource sharing |
| `django-filter` | Advanced filtering |
| `psycopg2-binary` | PostgreSQL driver |
| `django-redis` | Redis cache backend |
| `redis` | Redis client |
| `celery` | Distributed task queue |
| `django-celery-beat` | Periodic task scheduler |
| `weasyprint` | PDF report generation |
| `openpyxl` | Excel export (reports) |
| `python-decouple` | Environment variable management |
| `gunicorn` | WSGI production server |

---

## Deployment Configuration

### Environment Variables (planned via .env)

While `python-decouple` is installed, the current `settings.py` does **not** use it. The `.env` file contains:

```env
SECRET_KEY=django-insecure-schoolsoftware-2083-change-in-production
DEBUG=True
ALLOWED_HOSTS=*
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/schoolsoftware
REDIS_URL=redis://localhost:6379/0
JWT_ACCESS_LIFETIME_HOURS=12
JWT_REFRESH_LIFETIME_DAYS=7
```

For production, `settings.py` should be refactored to use `decouple.config()` for these values.

### Static Files

`STATIC_ROOT = BASE_DIR / 'staticfiles'` — use `python manage.py collectstatic` before deployment.

### Media Files

`MEDIA_ROOT = BASE_DIR / 'media'` — serve via Nginx or cloud storage (S3) in production.

---

## Summary

The SchoolSoftware ERP backend is a well-structured Django monolith with 19 business apps sharing a common REST API layer. It uses:

- **PostgreSQL** for relational data
- **Redis** (dual-purpose: cache + Celery broker)
- **JWT** for stateless authentication
- **DRF ViewSets** as the dominant view pattern with consistent filter/search/ordering
- **Nested serializers** for complex write operations
- **Celery + Redis** for async task execution
- **Django Admin** for administrative data management

The architecture is designed for scalability: each module is independently manageable, models are deeply relational, and the API follows RESTful conventions with global filtering and pagination.
